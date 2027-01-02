/**
 * Embedded Python module for variable inspection, DataFrame slicing/stats,
 * and zero-dependency AST + live-kernel (+ optional Jedi) LSP intelligence.
 */
export const PYTHON_DAEMON_INSPECTOR_PY = String.raw`
import ast as _ast
import inspect as _inspect
import keyword as _keyword
import math as _math
import re as _re
import sys as _sys
import types as _types

try:
    import jedi as _jedi
except Exception:
    _jedi = None

_SKIP_VAR_NAMES = {
    "__name__", "__doc__", "__package__", "__loader__", "__spec__",
    "__builtins__", "__file__", "__cached__", "__annotations__", "_",
}

def _pw_safe_repr(val, max_len=140):
    try:
        r = repr(val)
    except Exception as exc:
        return f"<repr error: {exc}>"
    r = r.replace("\r", " ").replace("\n", " ")
    if len(r) > max_len:
        return r[: max_len - 1] + "…"
    return r

def _pw_var_meta(name, val):
    t = type(val)
    type_name = f"{t.__module__}.{t.__name__}" if t.__module__ not in ("builtins", "__main__") else t.__name__
    shape = None
    dtype = None
    columns = None
    length = None
    previewable = False
    size_bytes = 0

    try:
        size_bytes = int(_sys.getsizeof(val))
    except Exception:
        size_bytes = 0

    # NumPy ndarray / PyTorch Tensor / Pandas DataFrame / Series
    if hasattr(val, "shape"):
        try:
            sh = getattr(val, "shape")
            if isinstance(sh, tuple):
                shape = " × ".join(str(x) for x in sh)
                if len(sh) in (1, 2):
                    previewable = True
        except Exception:
            pass
    if hasattr(val, "dtype"):
        try:
            dtype = str(getattr(val, "dtype"))
        except Exception:
            pass
    if hasattr(val, "columns") and hasattr(val, "iloc"):
        try:
            cols = [str(c) for c in list(val.columns)[:40]]
            columns = cols
            previewable = True
            if hasattr(val, "memory_usage"):
                size_bytes = int(val.memory_usage(deep=False).sum())
        except Exception:
            pass
    elif hasattr(val, "nbytes"):
        try:
            size_bytes = int(getattr(val, "nbytes"))
        except Exception:
            pass

    if isinstance(val, (list, tuple, dict, set, str, bytes)):
        try:
            length = len(val)
            if isinstance(val, list) and length > 0 and isinstance(val[0], dict):
                previewable = True
        except Exception:
            pass

    return {
        "name": name,
        "type": type_name,
        "repr": _pw_safe_repr(val),
        "sizeBytes": max(0, size_bytes),
        "shape": shape,
        "dtype": dtype,
        "columns": columns,
        "length": length,
        "previewable": previewable,
    }

def _pw_inspect_namespace(ns, limit=120):
    items = []
    for name, val in list(ns.items()):
        if name.startswith("_") or name in _SKIP_VAR_NAMES:
            continue
        if isinstance(val, (_types.ModuleType, _types.FunctionType, type)):
            continue
        items.append(_pw_var_meta(name, val))
        if len(items) >= limit:
            break
    items.sort(key=lambda x: x["name"].lower())
    return items

def _pw_json_cell(v):
    if v is None or isinstance(v, (bool, int, str)):
        return v
    if isinstance(v, float):
        if _math.isnan(v) or _math.isinf(v):
            return str(v)
        return round(v, 6)
    try:
        if hasattr(v, "item") and callable(v.item):
            return _pw_json_cell(v.item())
    except Exception:
        pass
    s = str(v)
    return s if len(s) <= 160 else s[:159] + "…"

def _pw_inspect_dataframe(ns, name, offset=0, limit=100, sort_col=None, sort_dir="asc", flt=None):
    if name not in ns:
        return None, f"Variable '{name}' not found."
    obj = ns[name]
    type_name = type(obj).__name__

    # Pandas DataFrame
    if hasattr(obj, "iloc") and hasattr(obj, "columns"):
        df = obj
        total_rows = int(len(df))
        cols = [str(c) for c in list(df.columns)[:60]]
        work = df
        if flt:
            needle = str(flt).lower()
            try:
                mask = work.astype(str).apply(lambda col: col.str.lower().str.contains(needle, regex=False, na=False)).any(axis=1)
                work = work[mask]
            except Exception:
                pass
        if sort_col and sort_col in cols:
            try:
                work = work.sort_values(by=sort_col, ascending=(sort_dir != "desc"), kind="mergesort")
            except Exception:
                pass
        filtered_rows = int(len(work))
        sliced = work.iloc[offset : offset + limit]
        rows = [[_pw_json_cell(v) for v in row] for row in sliced.itertuples(index=False, name=None)]
        stats = []
        for col in cols[:30]:
            try:
                s = df[col]
                nulls = int(s.isna().sum())
                non_null = total_rows - nulls
                st = {"name": col, "dtype": str(s.dtype), "nonNull": non_null, "nulls": nulls}
                if str(s.dtype).startswith(("int", "float", "uint")) and non_null > 0:
                    st["min"] = _pw_json_cell(s.min())
                    st["max"] = _pw_json_cell(s.max())
                    mean_v = s.mean()
                    st["mean"] = None if _math.isnan(float(mean_v)) else round(float(mean_v), 4)
                stats.append(st)
            except Exception:
                stats.append({"name": col, "dtype": "object", "nonNull": total_rows, "nulls": 0})
        return {
            "name": name, "type": type_name, "totalRows": total_rows, "filteredRows": filtered_rows,
            "totalCols": len(cols), "offset": offset, "limit": limit, "columns": cols, "rows": rows, "stats": stats,
        }, None

    # 1D/2D NumPy ndarray or Torch Tensor
    if hasattr(obj, "shape") and hasattr(obj, "tolist"):
        sh = obj.shape
        if len(sh) == 1:
            total_rows = int(sh[0])
            sliced = obj[offset : offset + limit].tolist()
            rows = [[_pw_json_cell(v)] for v in sliced]
            return {
                "name": name, "type": type_name, "totalRows": total_rows, "filteredRows": total_rows,
                "totalCols": 1, "offset": offset, "limit": limit, "columns": ["value"], "rows": rows, "stats": [],
            }, None
        if len(sh) == 2:
            total_rows, total_cols = int(sh[0]), min(int(sh[1]), 60)
            cols = [f"c{i}" for i in range(total_cols)]
            sliced = obj[offset : offset + limit, :total_cols].tolist()
            rows = [[_pw_json_cell(v) for v in r] for r in sliced]
            return {
                "name": name, "type": type_name, "totalRows": total_rows, "filteredRows": total_rows,
                "totalCols": total_cols, "offset": offset, "limit": limit, "columns": cols, "rows": rows, "stats": [],
            }, None

    # list[dict]
    if isinstance(obj, list) and len(obj) > 0 and isinstance(obj[0], dict):
        total_rows = len(obj)
        col_set = []
        seen = set()
        for item in obj[:50]:
            if isinstance(item, dict):
                for k in item.keys():
                    sk = str(k)
                    if sk not in seen:
                        seen.add(sk)
                        col_set.append(sk)
        cols = col_set[:60]
        records = obj
        if flt:
            needle = str(flt).lower()
            records = [r for r in records if isinstance(r, dict) and any(needle in str(r.get(c, "")).lower() for c in cols)]
        if sort_col and sort_col in cols:
            records = sorted(records, key=lambda r: str(r.get(sort_col, "")), reverse=(sort_dir == "desc"))
        filtered_rows = len(records)
        rows = [[_pw_json_cell(r.get(c)) for c in cols] for r in records[offset : offset + limit]]
        return {
            "name": name, "type": "list[dict]", "totalRows": total_rows, "filteredRows": filtered_rows,
            "totalCols": len(cols), "offset": offset, "limit": limit, "columns": cols, "rows": rows, "stats": [],
        }, None

    return None, f"Variable '{name}' ({type_name}) is not a tabular structure."

def _pw_extract_token_prefix(code, line, col):
    lines = code.splitlines()
    if line < 1 or line > len(lines):
        return "", ""
    text = lines[line - 1][:col]
    m = _re.search(r"([A-Za-z_][\w.]*)$", text)
    if not m:
        return "", ""
    expr = m.group(1)
    if "." in expr:
        base, prefix = expr.rsplit(".", 1)
        return base, prefix
    return "", expr

def _pw_resolve_dotted(ns, expr):
    parts = expr.split(".")
    cur = ns.get(parts[0])
    if cur is None and hasattr(__builtins__, parts[0]):
        cur = getattr(__builtins__, parts[0])
    for part in parts[1:]:
        if cur is None:
            return None
        cur = getattr(cur, part, None)
    return cur

def _pw_kind_of(val):
    if isinstance(val, _types.ModuleType):
        return "module"
    if isinstance(val, type):
        return "class"
    if callable(val):
        return "function"
    return "variable"

def _pw_complete(ns, code, line, col, file_path=None):
    items = []
    seen = set()

    if _jedi is not None:
        try:
            script = _jedi.Script(code=code, path=file_path or "main.py")
            for comp in script.complete(line, col)[:60]:
                lbl = comp.name
                if lbl in seen:
                    continue
                seen.add(lbl)
                kind_map = {
                    "function": "function", "class": "class", "module": "module",
                    "keyword": "keyword", "property": "property", "statement": "variable",
                    "param": "variable", "instance": "variable",
                }
                items.append({
                    "label": lbl,
                    "kind": kind_map.get(comp.type, "variable"),
                    "detail": comp.description[:80] if comp.description else comp.type,
                })
        except Exception:
            pass

    base, prefix = _pw_extract_token_prefix(code, line, col)
    prefix_low = prefix.lower()
    if base:
        target = _pw_resolve_dotted(ns, base)
        if target is not None:
            for attr in dir(target):
                if attr.startswith("__") or attr in seen:
                    continue
                if prefix_low and not attr.lower().startswith(prefix_low):
                    continue
                try:
                    val = getattr(target, attr)
                    kind = "method" if callable(val) else "property"
                    detail = type(val).__name__
                except Exception:
                    kind = "property"
                    detail = "attr"
                seen.add(attr)
                items.append({"label": attr, "kind": kind, "detail": detail})
                if len(items) >= 80:
                    break
    else:
        for name, val in ns.items():
            if name.startswith("__") or name in seen:
                continue
            if prefix_low and not name.lower().startswith(prefix_low):
                continue
            seen.add(name)
            items.append({"label": name, "kind": _pw_kind_of(val), "detail": type(val).__name__})
        try:
            tree = _ast.parse(code)
            for node in _ast.walk(tree):
                sym = None
                kind = "variable"
                if isinstance(node, _ast.FunctionDef):
                    sym, kind = node.name, "function"
                elif isinstance(node, _ast.ClassDef):
                    sym, kind = node.name, "class"
                elif isinstance(node, _ast.Name) and isinstance(node.ctx, _ast.Store):
                    sym, kind = node.id, "variable"
                elif isinstance(node, _ast.alias):
                    sym, kind = (node.asname or node.name.split(".")[0]), "module"
                if sym and sym not in seen and (not prefix_low or sym.lower().startswith(prefix_low)):
                    seen.add(sym)
                    items.append({"label": sym, "kind": kind, "detail": "local"})
        except Exception:
            pass
        for kw in _keyword.kwlist:
            if kw not in seen and (not prefix_low or kw.lower().startswith(prefix_low)):
                seen.add(kw)
                items.append({"label": kw, "kind": "keyword", "detail": "keyword"})
        builtin_dict = __builtins__ if isinstance(__builtins__, dict) else __builtins__.__dict__
        for bname, bval in builtin_dict.items():
            if bname.startswith("_") or bname in seen:
                continue
            if prefix_low and not bname.lower().startswith(prefix_low):
                continue
            seen.add(bname)
            items.append({"label": bname, "kind": _pw_kind_of(bval), "detail": "builtin"})

    return items[:80]

def _pw_hover(ns, code, line, col, file_path=None):
    if _jedi is not None:
        try:
            script = _jedi.Script(code=code, path=file_path or "main.py")
            helps = script.help(line, col)
            if helps:
                h = helps[0]
                return {
                    "found": True,
                    "signature": h.full_name or h.name,
                    "documentation": (h.docstring() or "")[:1200],
                    "type": h.type,
                }
        except Exception:
            pass

    lines = code.splitlines()
    if line < 1 or line > len(lines):
        return {"found": False}
    text = lines[line - 1]
    left = text[:col]
    right = text[col:]
    m_l = _re.search(r"([A-Za-z_][\w.]*)$", left)
    m_r = _re.match(r"(\w*)", right)
    expr = (m_l.group(1) if m_l else "") + (m_r.group(1) if m_r else "")
    if not expr:
        return {"found": False}
    val = _pw_resolve_dotted(ns, expr)
    if val is None:
        return {"found": False}
    sig = expr
    if callable(val):
        try:
            sig = f"{expr}{_inspect.signature(val)}"
        except Exception:
            sig = f"{expr}(...)"
    doc = (_inspect.getdoc(val) or _pw_safe_repr(val, 240))[:1200]
    return {"found": True, "signature": sig, "documentation": doc, "type": type(val).__name__}

def _pw_syntax_diagnostics(code, file_path="<sandbox>"):
    diags = []
    try:
        _ast.parse(code, filename=file_path or "<sandbox>")
    except SyntaxError as exc:
        ln = max(1, int(exc.lineno or 1))
        col = max(0, int((exc.offset or 1) - 1))
        end_ln = max(ln, int(getattr(exc, "end_lineno", None) or ln))
        end_col = max(col + 1, int(getattr(exc, "end_offset", None) or (col + 1)))
        diags.append({
            "line": ln,
            "col": col,
            "endLine": end_ln,
            "endCol": end_col,
            "severity": "error",
            "message": exc.msg or str(exc),
            "code": "SyntaxError",
            "source": "python",
        })
    return diags
`.trim();
