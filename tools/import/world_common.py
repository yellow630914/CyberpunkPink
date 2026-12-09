"""切片 C（世界與人）轉換器的共用小工具（IMP-30）：讀設計書、出處、驗欄位、寫 out/。

每支轉換器回 { entries, src, unresolved, ... }：
- entries：欄位都齊、過了欄位表（schema）的筆。
- src：{ id: { doc, section, line } }。
- unresolved：{ kind, id, class, hold, line, text, reason }（和切片 A、B 同一種格式）。
"""
from __future__ import annotations

import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md, pack, schema  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(HERE, 'out')
BATCH_NO = 'IMP-30'
DATE = '2026-12-05'

DOCS = {
    'DISTRICTS': 'docs/world/DISTRICTS.md',
    'SITES': 'docs/world/SITES.md',
    'DOWNTIME': 'docs/systems/DOWNTIME.md',
    'NPCS': 'docs/world/NPCS.md',
    'TRADE': 'docs/systems/TRADE.md',
    'FIXER': 'docs/systems/FIXER.md',
    'LAYOUTS': 'docs/content/LAYOUTS.md',
    'EVENTS_CITY': 'docs/content/EVENTS_CITY.md',
}

ID_RE = re.compile(r'^[a-z0-9][a-z0-9_.:-]{0,79}$')


def load_doc(key: str, root: str = ROOT) -> md.Doc:
    return md.load(os.path.join(root, DOCS[key]))


def load_dict(name: str) -> dict:
    with open(os.path.join(HERE, 'dict', name + '.json'), encoding='utf-8') as f:
        return json.load(f)


def read_json(name: str, out: str = OUT):
    with open(os.path.join(out, name), encoding='utf-8') as f:
        return json.load(f)


def tick(s: str) -> str | None:
    """儲存格裡第一個 `id`。"""
    m = re.search(r'`([A-Za-z0-9_.:-]+)`', s or '')
    return m.group(1) if m else None


def ticks(s: str) -> list[str]:
    return re.findall(r'`([A-Za-z0-9_.:-]+)`', s or '')


def clean(s: str) -> str:
    """去掉粗體、連結網址、反引號。"""
    return md.strip_md(s).replace('`', '').strip()


# 設計書的出處引用與開發註記（0ar）：括號裡「規格名＋第 N 節」、「暫定，工單號」、「IMP-NN」、「AUDIT-…」這幾種；玩家的說明欄不留。
_DEV_PAREN = re.compile(
    r'\s*[（(]\s*(?:'
    r'(?:[A-Z][A-Z_]{2,}|AUDIT-[\w-]+)[^（）()]*?(?:第\s*[\d.]+\s*節|[\d.]+\s*節|\bQ\d+|\bAN\d+)[^（）()]*'
    r'|暫定，[^（）()]*(?:DOC|IMP|M\d)[-\w]*[^（）()]*'
    r'|IMP-\d+[^（）()]*'
    r')[）)]')


def strip_dev_refs(s: str) -> str:
    """去掉說明文字裡的設計書出處引用與開發註記（只動括號整段；其餘照原文）。"""
    return _DEV_PAREN.sub('', s).strip()


def paren_free(s: str) -> str:
    return re.sub(r'\s*[（(].*?[）)]', '', s).strip()


def mk_src(doc_key: str, section: str, line: int) -> dict:
    return {'doc': DOCS[doc_key], 'section': section, 'line': line}


def unres(kind: str, id_, cls: str, line: int, text: str, reason: str, hold: bool = False) -> dict:
    return {'kind': kind, 'id': id_, 'class': cls, 'hold': hold, 'line': line, 'text': text, 'reason': reason}


def validate(kind: str, entries: list[dict], src: dict) -> dict:
    """過欄位表；沒過的丟進 rejected。"""
    table = schema.load_schema(kind)
    ok, rejected = [], {}
    for e in entries:
        probs = schema.check_entry(table, e)
        if probs:
            rejected[e['id']] = {'kind': 'schema', 'problems': probs}
        else:
            ok.append(e)
    keep = {e['id'] for e in ok}
    return {'entries': ok, 'src': {i: s for i, s in src.items() if i in keep}, 'rejected': rejected}


def write_out(kind: str, v: dict, unresolved: list, tool: str, out: str = OUT, skipped: dict | None = None) -> None:
    batch = {'batch': BATCH_NO, 'date': DATE, 'tool': tool, 'unresolved': len(unresolved)}
    pack.write_kind(out, kind, v['entries'], v['src'], batch)
    with open(os.path.join(out, kind + '.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': unresolved, 'skipped': skipped or {}, 'rejected': v['rejected']}, f, ensure_ascii=False, indent=2)
        f.write('\n')


def district_ids() -> dict[str, str]:
    """區名、別名 → 區 id（dict/districts.json）。"""
    d = load_dict('districts')['districts']
    return {k: v['id'] for k, v in d.items()}


def first_int(s: str) -> int | None:
    m = re.match(r'^\s*`?(\d+)`?', s or '')
    return int(m.group(1)) if m else None
