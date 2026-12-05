"""風格中文名 → 風格 id（IMP-37）。

出處：dev/work/M7-small-7.md 總指揮審定 Q1、dev/adr/0063；對照表直接讀 engine/data/rules/style_tags.json（id 與 name）。
引擎只認 id，不收中文別名；設計書寫中文名的地方由轉換器在這裡換成 id。
換不到的（不在表裡）照原樣回傳，呼叫端記進工單，不刪內容。
只用標準庫。
"""
from __future__ import annotations

import json
import os

from .ev_names import ROOT

STYLE_TAGS = os.path.join(ROOT, 'engine', 'data', 'rules', 'style_tags.json')

_cache: dict[str, str] | None = None


def name_to_id() -> dict[str, str]:
    global _cache
    if _cache is None:
        with open(STYLE_TAGS, encoding='utf-8') as f:
            _cache = {r['name']: r['id'] for r in json.load(f)}
    return _cache


def style_id(v):
    """中文名 → id；已經是 id、查不到、或不是字串的照原樣回傳。"""
    if isinstance(v, str):
        return name_to_id().get(v.strip(), v)
    return v
