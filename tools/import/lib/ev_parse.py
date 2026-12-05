"""事件設計書的結構讀取（IMP-25）：標題（含 id）、「**標籤**：內容」的欄位、選項（`- ` 或 `1. ` 的條列）與它底下的註記。

只切結構，不判斷意思：意思由 ev_clauses／ev_where 讀。每一塊都帶行號。只用標準庫。
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Optional

from . import md
from .ev_lang import split_top

__all__ = ['Item', 'items_of', 'RawEvent', 'raw_events', 'LEVELS', 'split_levels', 'split_option']

_ITEM = re.compile(r'^(?P<ind>\s*)(?:(?P<b>[-*+])|(?P<n>\d+)\.)\s+(?P<text>.*)$')
_LABEL = re.compile(r'^\*\*(?P<label>.+?)\*\*\s*[：:]\s*(?P<text>.*)$')


@dataclass
class Item:
    line: int
    depth: int
    num: Optional[int]
    text: str
    label: Optional[str] = None
    body: str = ''
    children: list['Item'] = field(default_factory=list)


def items_of(doc: md.Doc, start: int, end: int) -> list[Item]:
    """start～end 之間的條列（`-` 與 `1.`），依縮排成樹；續行併進上一項。圍欄裡的行不算。"""
    flat: list[Item] = []
    for i in range(max(start, 1), min(end, len(doc.lines)) + 1):
        if doc.fenced[i - 1]:
            continue
        l = doc.lines[i - 1]
        m = _ITEM.match(l)
        if m:
            depth = len(m.group('ind').replace('\t', '    ')) // 2
            text = m.group('text').strip()
            it = Item(i, depth, int(m.group('n')) if m.group('n') else None, text)
            lm = _LABEL.match(text)
            if lm:
                it.label, it.body = lm.group('label').strip(), lm.group('text').strip()
            else:
                it.body = text
            flat.append(it)
        elif flat and l.strip() and l.startswith(' ') and not l.lstrip().startswith('|'):
            flat[-1].text += ' ' + l.strip()
            flat[-1].body += ' ' + l.strip()
    roots: list[Item] = []
    stack: list[Item] = []
    for b in flat:
        while stack and stack[-1].depth >= b.depth:
            stack.pop()
        (stack[-1].children if stack else roots).append(b)
        stack.append(b)
    return roots


@dataclass
class RawEvent:
    id: str
    title: str
    line: int
    end: int
    section: str                       # 大節 / 小節（## 標題）
    fields: dict[str, Item]            # 「**標籤**：」的欄位（同名取第一個）
    others: list[Item]                 # 沒有已知標籤的頂層條列
    heading: md.Heading


def raw_events(doc: md.Doc, level: int = 3) -> list[RawEvent]:
    hs = md.headings(doc)
    out: list[RawEvent] = []
    h2 = ''
    for h in hs:
        if h.level == 2:
            h2 = h.title
        if h.level != level or not h.id:
            continue
        its = items_of(doc, h.line + 1, h.end)
        fields: dict[str, Item] = {}
        others: list[Item] = []
        for it in its:
            if it.label and it.label not in fields:
                fields[it.label] = it
            elif not it.label:
                others.append(it)
        out.append(RawEvent(h.id, h.title, h.line, h.end, h2, fields, others, h))
    return out


LEVELS = {'大成功': 'critical', '成功': 'success', '失敗': 'fail', '大失敗': 'fumble'}
_LV = r'(?:大成功|成功|失敗|大失敗)'
_LV_HEAD = re.compile(r'^(?P<lv>' + _LV + r'(?:\s*[／/]\s*' + _LV + r')*)\s*(?P<sep>[，,：:、]|(?=`)|(?=\s)|(?=不變)|(?=沒事)|$)\s*(?P<rest>.*)$', re.S)


def split_levels(s: str) -> list[tuple[list[str], str]]:
    """「大成功，A、B；成功，C」→ [(['critical'], 'A、B'), (['success'], 'C')]。沒有層級詞開頭的段併進上一組；第一段就沒有層級時是 ['any']。"""
    out: list[tuple[list[str], str]] = []
    for seg in split_top(s, '；;'):
        m = _LV_HEAD.match(seg)
        if m:
            lvs = [LEVELS[w] for w in re.split(r'\s*[／/]\s*', m.group('lv'))]
            out.append((lvs, m.group('rest').strip()))
        elif out:
            out[-1] = (out[-1][0], out[-1][1] + '；' + seg)
        else:
            out.append((['any'], seg))
    return out


_CHECK = re.compile(r'(?P<skill>[一-鿿]{2,5})\s*(?:DC\s*)?(?P<dc>\d{1,2})(?!\d)')


def split_option(text: str) -> tuple[str, str, str]:
    """一個選項的一行 → (標籤含括號, 結果的字, 分隔符)。

    - 「標籤（註）：結果」：第一個括號外的「：」
    - 「標籤（檢定）。結果」（成人事件的編號條列）：第一個括號外的「。」，後面接的是層級詞
    找不到分隔時回 (全文, '', '')。
    """
    depth, bt = 0, False
    open_, close_ = '（([「『{', '）)]」』}'
    for i, ch in enumerate(text):
        if ch == '`':
            bt = not bt
        if bt:
            continue
        if ch in open_:
            depth += 1
        elif ch in close_:
            depth = max(0, depth - 1)
        elif depth == 0 and ch in '：:':
            return text[:i].strip(), text[i + 1:].strip(), ch
        elif depth == 0 and ch == '。':
            rest = text[i + 1:].strip()
            if _LV_HEAD.match(rest) or rest == '':
                return text[:i].strip(), rest, ch
    return text.strip(), '', ''
