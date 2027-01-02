import { PYTHON_DAEMON_DEBUGGER_PY } from "./python-daemon-debugger";
import { PYTHON_DAEMON_INSPECTOR_PY } from "./python-daemon-inspector";

/**
 * Core Persistent Local Python Kernel Daemon script.
 * - Keeps Python + loaded C extensions (numpy, pandas, torch, matplotlib) warm in RAM
 * - Streams stdout/stderr in real-time over an isolated NDJSON protocol fd
 * - Runs a background control thread for Windows-safe Interrupt (_thread.interrupt_main),
 *   interactive stdin/input() bridging, and debugger commands
 */
const PYTHON_DAEMON_MAIN_PY = String.raw`
import ast, base64, builtins, contextlib, ctypes, importlib, io, json, os, queue, sys, threading, time, traceback, _thread

_workspace_dir = os.path.abspath(sys.argv[1])
_output_dir = os.path.join(_workspace_dir, "output")
os.makedirs(_workspace_dir, exist_ok=True)
os.makedirs(_output_dir, exist_ok=True)
os.chdir(_workspace_dir)
if _workspace_dir not in sys.path:
    sys.path.insert(0, _workspace_dir)

# Duplicate raw stdout fd for NDJSON protocol so user print()/C-writes never corrupt IPC
_proto_fd = os.dup(1)
_proto_out = os.fdopen(_proto_fd, "w", encoding="utf-8", buffering=1)
_proto_lock = threading.Lock()
_started_at = time.time()
_exec_count = 0
_last_duration_ms = 0
_is_busy = False
_is_debugging = False
_active_exec_id = ""
_main_thread_id = threading.get_ident()

_exec_queue = queue.Queue()
_stdin_queue = queue.Queue()
_debug_queue = queue.Queue()

def _emit(payload):
    line = json.dumps(payload, ensure_ascii=False)
    with _proto_lock:
        _proto_out.write(line + "\n")
        _proto_out.flush()

def _get_rss_mb():
    try:
        if os.name == "nt":
            class _PMC(ctypes.Structure):
                _fields_ = [
                    ("cb", ctypes.c_uint32),
                    ("PageFaultCount", ctypes.c_uint32),
                    ("PeakWorkingSetSize", ctypes.c_size_t),
                    ("WorkingSetSize", ctypes.c_size_t),
                    ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
                    ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                    ("PagefileUsage", ctypes.c_size_t),
                    ("PeakPagefileUsage", ctypes.c_size_t),
                ]
            pmc = _PMC()
            pmc.cb = ctypes.sizeof(_PMC)
            hproc = ctypes.windll.kernel32.GetCurrentProcess()
            if ctypes.windll.psapi.GetProcessMemoryInfo(hproc, ctypes.byref(pmc), pmc.cb):
                return round(pmc.WorkingSetSize / (1024 * 1024), 1)
        else:
            import resource
            usage = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
            denom = (1024 * 1024) if sys.platform == "darwin" else 1024
            return round(usage / denom, 1)
    except Exception:
        pass
    return 0.0

def _build_stats():
    return {
        "alive": True,
        "busy": _is_busy,
        "debugging": _is_debugging,
        "pid": os.getpid(),
        "pythonVersion": sys.version.split()[0],
        "executable": sys.executable,
        "rssMb": _get_rss_mb(),
        "executionCount": _exec_count,
        "loadedModulesCount": len(sys.modules),
        "lastDurationMs": _last_duration_ms,
        "uptimeSec": int(max(0, time.time() - _started_at)),
    }

def _pw_map_path(p):
    if isinstance(p, os.PathLike):
        p = os.fspath(p)
    if not isinstance(p, str):
        return p
    norm = p.replace("\\", "/")
    if norm == "/workspace":
        return _workspace_dir
    if norm.startswith("/workspace/"):
        return os.path.join(_workspace_dir, norm[len("/workspace/"):])
    if norm == "/output":
        return _output_dir
    if norm.startswith("/output/"):
        return os.path.join(_output_dir, norm[len("/output/"):])
    return p

_orig_open = builtins.open
def _pw_open(file, *args, **kwargs):
    mapped = _pw_map_path(file)
    if isinstance(mapped, str):
        mode = args[0] if args else kwargs.get("mode", "r")
        if any(m in str(mode) for m in ("w", "a", "x", "+")):
            parent = os.path.dirname(os.path.abspath(mapped))
            if parent:
                os.makedirs(parent, exist_ok=True)
    return _orig_open(mapped, *args, **kwargs)
builtins.open = _pw_open

def _pw_input(prompt=""):
    if prompt:
        _emit({"id": _active_exec_id, "type": "stdout", "text": str(prompt)})
    sys.stdout.flush()
    _emit({"id": _active_exec_id, "type": "stdin_request", "prompt": str(prompt)})
    val = _stdin_queue.get()
    if val is None:
        raise KeyboardInterrupt("Input cancelled")
    return str(val)
builtins.input = _pw_input

class _StreamingWriter(io.TextIOBase):
    def __init__(self, stream_type):
        self._stream_type = stream_type
        self._buf = []
        self._buffered = 0
        self._remaining = 64000
        self._first = True
        self._last_flush = time.perf_counter()

    def write(self, s):
        if not s:
            return 0
        text = str(s)
        if self._remaining <= 0:
            return len(text)
        chunk = text[:self._remaining]
        self._remaining -= len(chunk)
        self._buf.append(chunk)
        self._buffered += len(chunk)
        now = time.perf_counter()
        if (self._first and "\n" in text) or self._buffered >= 4096 or (now - self._last_flush) >= 0.03:
            self.flush()
        return len(text)

    def flush(self):
        if not self._buf:
            return
        chunk = "".join(self._buf)
        self._buf.clear()
        self._buffered = 0
        self._first = False
        self._last_flush = time.perf_counter()
        if _active_exec_id:
            _emit({"id": _active_exec_id, "type": self._stream_type, "text": chunk})

_globals = {"__name__": "__main__", "__file__": os.path.join(_workspace_dir, "main.py")}

def _invalidate_workspace_modules():
    importlib.invalidate_caches()
    to_drop = []
    for mod_name, mod in list(sys.modules.items()):
        mod_file = getattr(mod, "__file__", None)
        if not mod_file or not isinstance(mod_file, str):
            continue
        try:
            abs_m = os.path.abspath(mod_file)
            if abs_m.startswith(_workspace_dir) and ".venv" not in abs_m:
                to_drop.append(mod_name)
        except Exception:
            pass
    for mod_name in to_drop:
        sys.modules.pop(mod_name, None)

def _capture_matplotlib_images(req_id):
    plt = sys.modules.get("matplotlib.pyplot")
    if plt is None:
        return
    try:
        for idx, fig_num in enumerate(plt.get_fignums()[:6], start=1):
            fig = plt.figure(fig_num)
            bio = io.BytesIO()
            fig.savefig(bio, format="png", dpi=144, bbox_inches="tight")
            _emit({
                "id": req_id,
                "type": "image",
                "image": {
                    "name": f"chart_{idx}.png",
                    "dataUrl": "data:image/png;base64," + base64.b64encode(bio.getvalue()).decode("ascii"),
                },
            })
        plt.close("all")
    except Exception:
        pass

def _raise_main_interrupt():
    try:
        _stdin_queue.put(None)
    except Exception:
        pass
    try:
        _debug_queue.put({"command": "stop"})
    except Exception:
        pass
    try:
        _thread.interrupt_main()
    except Exception:
        pass
    try:
        ctypes.pythonapi.PyThreadState_SetAsyncExc(
            ctypes.c_ulong(_main_thread_id),
            ctypes.py_object(KeyboardInterrupt),
        )
    except Exception:
        pass

def _control_reader():
    for raw in sys.stdin:
        line = raw.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except Exception:
            continue
        cmd = msg.get("cmd")
        req_id = str(msg.get("id", ""))
        if cmd == "interrupt":
            if _is_busy:
                _raise_main_interrupt()
            _emit({"id": req_id, "type": "ack", "ok": True})
        elif cmd == "stdin_reply":
            _stdin_queue.put(str(msg.get("value", "")))
            _emit({"id": req_id, "type": "ack", "ok": True})
        elif cmd == "debug_cmd":
            _debug_queue.put(msg)
            _emit({"id": req_id, "type": "ack", "ok": True})
        elif cmd == "stats":
            _emit({"id": req_id, "type": "stats", "stats": _build_stats()})
        elif cmd == "inspect_vars" and not _is_busy:
            _emit({"id": req_id, "type": "vars", "variables": _pw_inspect_namespace(_globals)})
        elif cmd == "inspect_dataframe" and not _is_busy:
            payload, err = _pw_inspect_dataframe(
                _globals,
                str(msg.get("name", "")),
                int(msg.get("offset", 0)),
                int(msg.get("limit", 100)),
                msg.get("sortCol"),
                msg.get("sortDir", "asc"),
                msg.get("filter"),
            )
            _emit({"id": req_id, "type": "dataframe", "payload": payload, "error": err})
        elif cmd == "complete" and not _is_busy:
            items = _pw_complete(
                _globals,
                str(msg.get("code", "")),
                int(msg.get("line", 1)),
                int(msg.get("col", 0)),
                msg.get("filePath"),
            )
            _emit({"id": req_id, "type": "complete", "items": items})
        elif cmd == "hover" and not _is_busy:
            res = _pw_hover(
                _globals,
                str(msg.get("code", "")),
                int(msg.get("line", 1)),
                int(msg.get("col", 0)),
                msg.get("filePath"),
            )
            _emit({"id": req_id, "type": "hover", "result": res})
        elif cmd == "diagnostics":
            diags = _pw_syntax_diagnostics(str(msg.get("code", "")), msg.get("filePath"))
            _emit({"id": req_id, "type": "diagnostics", "diagnostics": diags})
        elif cmd == "shutdown":
            _exec_queue.put(None)
            _emit({"id": req_id, "type": "ack", "ok": True})
            break
        else:
            _exec_queue.put(msg)
    _exec_queue.put(None)

threading.Thread(target=_control_reader, daemon=True).start()

# Pre-configure matplotlib Agg lazily without forcing heavy import upfront
import warnings as _warnings
os.environ["MPLBACKEND"] = "Agg"
_warnings.filterwarnings("ignore", message=".*FigureCanvasAgg is non-interactive.*")

_emit({
    "id": "init",
    "type": "ready",
    "pid": os.getpid(),
    "pythonVersion": sys.version.split()[0],
    "executable": sys.executable,
})

while True:
    task = _exec_queue.get()
    if task is None:
        break
    cmd = task.get("cmd")
    req_id = str(task.get("id", ""))

    if cmd == "reset":
        _globals.clear()
        _globals["__name__"] = "__main__"
        _globals["__file__"] = os.path.join(_workspace_dir, "main.py")
        _invalidate_workspace_modules()
        _exec_count = 0
        _emit({"id": req_id, "type": "ack", "ok": True})
        continue

    if cmd == "inspect_vars":
        _emit({"id": req_id, "type": "vars", "variables": _pw_inspect_namespace(_globals)})
        continue

    if cmd == "inspect_dataframe":
        payload, err = _pw_inspect_dataframe(
            _globals,
            str(task.get("name", "")),
            int(task.get("offset", 0)),
            int(task.get("limit", 100)),
            task.get("sortCol"),
            task.get("sortDir", "asc"),
            task.get("filter"),
        )
        _emit({"id": req_id, "type": "dataframe", "payload": payload, "error": err})
        continue

    if cmd == "complete":
        items = _pw_complete(
            _globals,
            str(task.get("code", "")),
            int(task.get("line", 1)),
            int(task.get("col", 0)),
            task.get("filePath"),
        )
        _emit({"id": req_id, "type": "complete", "items": items})
        continue

    if cmd == "hover":
        res = _pw_hover(
            _globals,
            str(task.get("code", "")),
            int(task.get("line", 1)),
            int(task.get("col", 0)),
            task.get("filePath"),
        )
        _emit({"id": req_id, "type": "hover", "result": res})
        continue

    if cmd != "exec":
        _emit({"id": req_id, "type": "ack", "ok": False, "error": f"Unknown cmd: {cmd}"})
        continue

    # Drain any stale stdin/debug messages before starting new execution
    while not _stdin_queue.empty():
        try:
            _stdin_queue.get_nowait()
        except Exception:
            break
    while not _debug_queue.empty():
        try:
            _debug_queue.get_nowait()
        except Exception:
            break

    _is_busy = True
    _active_exec_id = req_id
    _exec_count += 1
    t0 = time.perf_counter()
    outcome = "ok"
    err_summary = None
    code_str = str(task.get("code", ""))
    entry_file = str(task.get("entryFile") or "main.py")
    mode = str(task.get("mode") or "warm")
    _globals["__file__"] = os.path.join(_workspace_dir, entry_file)
    os.chdir(_workspace_dir)
    _invalidate_workspace_modules()

    stdout_w = _StreamingWriter("stdout")
    stderr_w = _StreamingWriter("stderr")

    # Suppress blocking plt.show() if matplotlib is already loaded
    _plt_mod = sys.modules.get("matplotlib.pyplot")
    _orig_show = getattr(_plt_mod, "show", None) if _plt_mod else None
    if _plt_mod is not None:
        try:
            _plt_mod.show = lambda *a, **kw: None
        except Exception:
            pass

    try:
        with contextlib.redirect_stdout(stdout_w), contextlib.redirect_stderr(stderr_w):
            if mode == "debug":
                _is_debugging = True
                dbg = _PwStepDebugger(_workspace_dir, _emit, _debug_queue, entry_file)
                dbg._active_req_id = req_id
                dbg._apply_breakpoints(task.get("breakpoints") or {}, code_str)
                compiled = compile(code_str, "<pagewise-python>", "exec")
                try:
                    dbg.run(compiled, _globals, _globals)
                except _bdb.BdbQuit:
                    outcome = "interrupted"
                finally:
                    _is_debugging = False
            else:
                parsed = ast.parse(code_str, filename="<pagewise-python>", mode="exec")
                if parsed.body and isinstance(parsed.body[-1], ast.Expr):
                    last_expr = parsed.body.pop()
                    if parsed.body:
                        exec(compile(parsed, "<pagewise-python>", "exec"), _globals)
                    expr_mod = ast.Expression(last_expr.value)
                    ast.fix_missing_locations(expr_mod)
                    val = eval(compile(expr_mod, "<pagewise-python>", "eval"), _globals)
                    if val is not None:
                        _globals["_"] = val
                        if hasattr(val, "_repr_html_") and callable(val._repr_html_):
                            try:
                                html = val._repr_html_()
                                if isinstance(html, str) and len(html) <= 120000:
                                    _emit({"id": req_id, "type": "rich_html", "html": html})
                            except Exception:
                                pass
                        print(repr(val))
                else:
                    exec(compile(parsed, "<pagewise-python>", "exec"), _globals)
    except KeyboardInterrupt:
        outcome = "interrupted"
        stderr_w.write("\nKeyboardInterrupt: Execution interrupted by user.\n")
        err_summary = "KeyboardInterrupt"
    except SystemExit as se:
        if se.code not in (None, 0):
            outcome = "error"
            stderr_w.write(f"SystemExit: {se.code}\n")
            err_summary = f"SystemExit: {se.code}"
    except Exception as exc:
        outcome = "error"
        err_summary = f"{type(exc).__name__}: {exc}"
        exc_type, exc_val, exc_tb = sys.exc_info()
        while exc_tb is not None and exc_tb.tb_frame.f_code.co_filename != "<pagewise-python>":
            exc_tb = exc_tb.tb_next
        traceback.print_exception(exc_type, exc_val, exc_tb, file=stderr_w)
    finally:
        stdout_w.flush()
        stderr_w.flush()
        _plt_mod = sys.modules.get("matplotlib.pyplot")
        if _plt_mod is not None and _orig_show is not None:
            try:
                _plt_mod.show = _orig_show
            except Exception:
                pass
        _capture_matplotlib_images(req_id)
        _last_duration_ms = int(round((time.perf_counter() - t0) * 1000))
        _is_busy = False
        _is_debugging = False
        _active_exec_id = ""

    _emit({
        "id": req_id,
        "type": "done",
        "outcome": outcome,
        "durationMs": _last_duration_ms,
        "rssMb": _get_rss_mb(),
        "executionCount": _exec_count,
        **({"error": err_summary} if err_summary else {}),
    })
`.trim();

/**
 * Assembles the complete Persistent Local Python Kernel Daemon script.
 */
export function buildPythonDaemonScript(): string {
  return [
    PYTHON_DAEMON_INSPECTOR_PY,
    "",
    PYTHON_DAEMON_DEBUGGER_PY,
    "",
    PYTHON_DAEMON_MAIN_PY,
  ].join("\n");
}
