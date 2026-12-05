"""引擎內建資料（engine/data）有哪些 id：引用檢查用。

不重複一份種類對照：直接讀 engine/data/index.ts 的 `import x from './rules|world/<檔>.json'` 與 `CORE_CONTENT` 的「種類: 變數」，
再讀那些 JSON 檔的 id。讀不到的種類回空集合（呼叫端要分清楚「沒有」和「讀不到」：用 known_kinds()）。
engine/data 的內容是暫定示意資料（D1：之後新寫的檢查改用正式包）；這裡只當「引用查得到」的底線。
只用標準庫。
"""
from __future__ import annotations

import json
import os
import re

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
DATA = os.path.join(ROOT, 'engine', 'data')
_cache: dict | None = None


def _load() -> dict[str, set[str]]:
    with open(os.path.join(DATA, 'index.ts'), encoding='utf-8') as f:
        ts = f.read()
    files = {m.group(1): m.group(2) for m in re.finditer(r"^import (\w+) from '\./((?:rules|world)/\w+\.json)'", ts, re.M)}
    m = re.search(r'const CORE_CONTENT: Record<string, ContentEntry\[\]> = \{(.*?)^\}', ts, re.M | re.S)
    body = re.sub(r'//[^\n]*', '', m.group(1)) if m else ''
    kinds: dict[str, set[str]] = {}
    for km in re.finditer(r'\b([a-z][a-z0-9_]*):\s*(\[[^\]]*\]|\w+)', body):
        kind, rhs = km.group(1), km.group(2)
        names = re.findall(r'\w+', rhs.replace('...', ' ')) if rhs.startswith('[') else [rhs]
        ids: set[str] = set()
        ok = False
        for n in names:
            p = files.get(n)
            if not p:
                continue
            with open(os.path.join(DATA, p), encoding='utf-8') as f:
                data = json.load(f)
            ok = True
            if isinstance(data, list):
                ids.update(e['id'] for e in data if isinstance(e, dict) and isinstance(e.get('id'), str))
        if ok:
            kinds.setdefault(kind, set()).update(ids)
    return kinds


def builtin_ids() -> dict[str, set[str]]:
    global _cache
    if _cache is None:
        _cache = _load()
    return _cache


def known_kinds() -> set[str]:
    return set(builtin_ids())


def ids_of(kind: str) -> set[str]:
    return builtin_ids().get(kind, set())
