"""引用檢查：欄位表的 x-cpp.ref 指到某一種的 id；值要查得到（這一批的包裡，或引擎內建的）。

- 一般的引用從欄位表來（engine/data/schemas/<種類>.json 的 x-cpp.ref；ref 可以是種類的陣列＝其中任何一種）。
- 欄位表沒標 ref、但值是別種的 id 的欄位（例：enemy.faction 是勢力 id，沒有 ref），由轉換器用 extra 補（欄位路徑、種類、額外允許的值）。
- 內建的 id 來自 lib/builtin.py（引擎的暫定示意資料；之後換正式包）。
- 查不到的不丟錯：回清單（kind、id、欄位路徑、值、指向的種類），由呼叫端決定是 unresolved 還是等其他批補上（依賴順序：勢力→…→敵人）。
只用標準庫。
"""
from __future__ import annotations

from typing import Any, Iterable, Optional

from . import builtin, schema


def schema_refs(table: dict) -> list[tuple[str, list[str], set[str]]]:
    """欄位表裡所有 x-cpp.ref：[(路徑樣式, [種類…], x-cpp.extra 的值)]。路徑用 a.b[].c。extra 是不在內容裡也可以填的值（例：沒有勢力寫 none）。"""
    out: list[tuple[str, list[str], set[str]]] = []

    def walk(n: Any, p: str) -> None:
        if not isinstance(n, dict):
            return
        meta = n.get('x-cpp') or {}
        ref = meta.get('ref')
        if ref is not None:
            out.append((p, ref if isinstance(ref, list) else [ref], set(meta.get('extra') or {})))
        for k, v in (n.get('properties') or {}).items():
            walk(v, f'{p}.{k}' if p else k)
        if isinstance(n.get('items'), dict):
            walk(n['items'], p + '[]')
        for b in n.get('oneOf') or []:
            walk(b, p)

    walk(table, '')
    return out


def _values(entry: Any, path: str) -> Iterable[tuple[str, Any]]:
    """沿著 a.b[].c 取值，回 (實際路徑, 值)。陣列欄位本身（路徑結尾不是 []）若值是陣列，每個元素都算。"""
    def go(v: Any, parts: list[str], at: str):
        if not parts:
            if isinstance(v, list):
                for i, x in enumerate(v):
                    yield f'{at}[{i}]', x
            else:
                yield at, v
            return
        head, rest = parts[0], parts[1:]
        if head == '[]':
            if isinstance(v, list):
                for i, x in enumerate(v):
                    yield from go(x, rest, f'{at}[{i}]')
            return
        if isinstance(v, dict) and head in v:
            yield from go(v[head], rest, f'{at}.{head}' if at else head)

    toks: list[str] = []
    for seg in path.split('.'):
        if seg.endswith('[]'):
            toks.append(seg[:-2])
            toks.append('[]')
        else:
            toks.append(seg)
    return go(entry, [t for t in toks if t != ''], '')


def check_refs(kind: str, entries: list[dict], pack_ids: dict[str, set[str]], extra: Optional[list[tuple[str, list[str], set[str]]]] = None) -> list[dict]:
    """entries 是 kind 這一種的筆；pack_ids 是這一批包裡各種類的 id（含 kind 自己）。
    extra：[(欄位路徑, [種類…], 額外允許的值)]。回傳查不到的引用。"""
    table = schema.load_schema(kind)
    rules = schema_refs(table) + list(extra or [])
    bad: list[dict] = []
    for e in entries:
        for path, kinds, allow in rules:
            for at, v in _values(e, path):
                if not isinstance(v, str):
                    continue
                if v in allow:
                    continue
                if any(v in pack_ids.get(k, set()) or v in builtin.ids_of(k) for k in kinds):
                    continue
                unknown_kinds = [k for k in kinds if k not in builtin.known_kinds() and k not in pack_ids]
                bad.append({'kind': kind, 'id': e.get('id'), 'path': at, 'value': v, 'target_kinds': kinds,
                            'note': ('指向的種類在這一批與引擎內建都讀不到：' + '、'.join(unknown_kinds)) if len(unknown_kinds) == len(kinds) else ''})
    return bad
