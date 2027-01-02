/**
 * Embedded Python interactive Step Debugger (`bdb.Bdb` subclass) running
 * inside the persistent kernel daemon.
 */
export const PYTHON_DAEMON_DEBUGGER_PY = String.raw`
import bdb as _bdb
import linecache as _linecache
import os as _os
import queue as _queue

class _PwStepDebugger(_bdb.Bdb):
    def __init__(self, workspace_dir, emit_fn, cmd_queue, entry_file):
        super().__init__()
        self._workspace_dir = _os.path.abspath(workspace_dir)
        self._emit = emit_fn
        self._cmd_queue = cmd_queue
        self._entry_file = entry_file
        self._active_req_id = ""
        self._stopped = False
        self._has_breakpoints = False
        self._first_line_checked = False

    def _rel_path(self, filename):
        if filename == "<pagewise-python>":
            return self._entry_file or "main.py"
        try:
            abs_p = _os.path.abspath(filename)
            if abs_p.startswith(self._workspace_dir):
                return _os.path.relpath(abs_p, self._workspace_dir).replace("\\", "/")
        except Exception:
            pass
        return filename

    def _is_user_frame(self, frame):
        fn = frame.f_code.co_filename
        if fn == "<pagewise-python>":
            return True
        if self._entry_file and fn == _os.path.join(self._workspace_dir, self._entry_file):
            return True
        try:
            abs_p = _os.path.abspath(fn)
            if abs_p.startswith(self._workspace_dir) and ".pw_" not in _os.path.basename(abs_p):
                return True
        except Exception:
            pass
        return False

    def _apply_breakpoints(self, bp_map, code_str=None):
        if code_str is not None:
            _linecache.cache["<pagewise-python>"] = (
                len(code_str),
                None,
                code_str.splitlines(True),
                "<pagewise-python>",
            )
        self.clear_all_breaks()
        self._has_breakpoints = False
        if not isinstance(bp_map, dict):
            return
        for rel, lines in bp_map.items():
            if not isinstance(lines, list):
                continue
            target_fn = (
                "<pagewise-python>"
                if (rel == self._entry_file or rel == "<pagewise-python>")
                else _os.path.join(self._workspace_dir, rel)
            )
            for ln in lines:
                try:
                    err = self.set_break(target_fn, int(ln))
                    if not err:
                        self._has_breakpoints = True
                except Exception:
                    pass

    def _collect_frames(self, frame):
        frames = []
        cur = frame
        idx = 0
        while cur is not None and idx < 20:
            if self._is_user_frame(cur):
                frames.append({
                    "index": idx,
                    "file": self._rel_path(cur.f_code.co_filename),
                    "line": int(cur.f_lineno),
                    "functionName": cur.f_code.co_name,
                    "locals": _pw_inspect_namespace(cur.f_locals, limit=60),
                })
                idx += 1
            cur = cur.f_back
        return frames

    def _pause(self, frame, reason, exc_text=None):
        if self._stopped:
            self.set_quit()
            return
        state = {
            "file": self._rel_path(frame.f_code.co_filename),
            "line": int(frame.f_lineno),
            "reason": reason,
            "frames": self._collect_frames(frame),
        }
        if exc_text:
            state["exceptionText"] = exc_text
        self._emit({"id": self._active_req_id, "type": "debug_paused", "state": state})

        while True:
            msg = self._cmd_queue.get()
            if not isinstance(msg, dict):
                continue
            if "breakpoints" in msg and msg["breakpoints"] is not None:
                self._apply_breakpoints(msg["breakpoints"])
            cmd = msg.get("command")
            self._emit({"id": self._active_req_id, "type": "debug_resumed"})
            if cmd == "stop":
                self._stopped = True
                self.set_quit()
                return
            if cmd == "continue":
                self.set_continue()
                return
            if cmd == "next":
                self.set_next(frame)
                return
            if cmd == "step":
                self.set_step()
                return
            if cmd == "return":
                self.set_return(frame)
                return

    def user_line(self, frame):
        if not self._is_user_frame(frame):
            return
        is_bp = self.break_here(frame)
        if not self._first_line_checked:
            self._first_line_checked = True
            if self._has_breakpoints and not is_bp:
                self.set_continue()
                return
        reason = "breakpoint" if is_bp else "step"
        self._pause(frame, reason)

    def user_exception(self, frame, exc_info):
        if not self._is_user_frame(frame):
            return
        exc_type, exc_val, _ = exc_info
        self._pause(frame, "exception", f"{exc_type.__name__}: {exc_val}")
`.trim();
