"""逐欄比對（自測用）：轉出來的筆和引擎現有的同 id 的筆，一個欄位一個欄位比。

比對的是 JSON 值（1.0 和 1 相等；鍵的順序不算）。回報每一個有差的 (id, 欄位路徑, 轉出來的值, 引擎的值)。
只用標準庫。
"""
from __future__ import annotations

import json
from typing import Any

__all__ = ['compare_entries', 'render', 'walk_diff']


def _eq(a: Any, b: Any) -> bool:
    if isinstance(a, bool) or isinstance(b, bool):
        return isinstance(a, bool) and isinstance(b, bool) and a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return a == b
    return a == b if not isinstance(a, (dict, list)) else False


def walk_diff(a: Any, b: Any, path: str = '') -> list[tuple[str, Any, Any]]:
    """a 是轉出來的，b 是引擎的。回 [(路徑, a 的值, b 的值)]；某邊沒有該鍵時值是 MISSING 字串。"""
    out: list[tuple[str, Any, Any]] = []
    if isinstance(a, dict) and isinstance(b, dict):
        for k in list(a) + [k for k in b if k not in a]:
            p = f'{path}.{k}' if path else k
            if k not in a:
                out.append((p, '〈沒有〉', b[k]))
            elif k not in b:
                out.append((p, a[k], '〈沒有〉'))
            else:
                out += walk_diff(a[k], b[k], p)
    elif isinstance(a, list) and isinstance(b, list):
        for i in range(max(len(a), len(b))):
            p = f'{path}[{i}]'
            if i >= len(a):
                out.append((p, '〈沒有〉', b[i]))
            elif i >= len(b):
                out.append((p, a[i], '〈沒有〉'))
            else:
                out += walk_diff(a[i], b[i], p)
    elif not _eq(a, b):
        out.append((path, a, b))
    return out


def compare_entries(mine: list[dict], ref: list[dict]) -> dict:
    """mine：轉出來的筆；ref：引擎的筆。只比兩邊都有的 id；轉出來有、引擎沒有的列在 only_mine。"""
    rmap = {e['id']: e for e in ref}
    rows, only_mine, fields = [], [], 0
    for e in mine:
        r = rmap.get(e['id'])
        if r is None:
            only_mine.append(e['id'])
            continue
        d = walk_diff(e, r)
        fields += len(set(list(e) + list(r)))
        rows.append({'id': e['id'], 'diffs': d})
    total = sum(len(r['diffs']) for r in rows)
    return {'compared': len(rows), 'fields': fields, 'total_diffs': total, 'rows': rows, 'only_mine': only_mine}


def render(rep: dict) -> str:
    lines = [f'比對 {rep["compared"]} 筆（約 {rep["fields"]} 個頂層欄位）：差異 {rep["total_diffs"]} 處'
             + (f'；引擎沒有的：{", ".join(rep["only_mine"])}' if rep['only_mine'] else '')]
    for r in rep['rows']:
        for p, a, b in r['diffs']:
            lines.append(f'  {r["id"]}.{p}：轉出 {json.dumps(a, ensure_ascii=False)} ／ 引擎 {json.dumps(b, ensure_ascii=False)}')
    return '\n'.join(lines)
