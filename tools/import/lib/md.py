"""讀設計書的 Markdown（import-plan 3.2）：標題（含「（`id`）」）、表格、條列、JSON 圍欄。

每個回傳值都帶行號（`line`，從 1 起算，是原檔的行號），轉換器據此寫 `<種類>.src.json` 的出處（import-plan 3.6）。
只讀、不改、不猜：讀不懂的格式回在 `problems`（行號、原文、原因），由呼叫的轉換器放進 unresolved 報告。
只用標準庫。
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from typing import Any, Iterator, Optional

__all__ = ['Doc', 'Heading', 'Table', 'Row', 'Bullet', 'Fence', 'load', 'parse', 'headings', 'tables', 'bullets', 'fences',
           'split_cells', 'strip_md', 'section_of', 'block_of']

# 標題結尾的「（`id`）」：id 同引擎的內容 id（小寫英數與底線、點、冒號、減號）
_ID_TAIL = re.compile(r'^(?P<title>.*?)\s*[（(]`(?P<id>[A-Za-z0-9_.:-]+)`[）)]\s*(?P<rest>.*)$')
_FENCE = re.compile(r'^(?P<ind>\s*)(?P<mark>`{3,}|~{3,})\s*(?P<lang>[A-Za-z0-9_+-]*)\s*$')
_HEADING = re.compile(r'^(?P<hash>#{1,6})\s+(?P<text>.*?)\s*#*\s*$')
_DELIM = re.compile(r'^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$')
_BULLET = re.compile(r'^(?P<ind>\s*)[-*+]\s+(?P<text>.*)$')
_LABEL = re.compile(r'^\*\*(?P<label>.+?)\*\*\s*[：:]\s*(?P<text>.*)$')


@dataclass
class Doc:
    path: str
    lines: list[str]            # 不含換行；lines[0] 是第 1 行
    fenced: list[bool] = field(default_factory=list)   # 該行在程式碼圍欄裡（含圍欄線）
    problems: list[dict] = field(default_factory=list)

    def text(self, line: int) -> str:
        return self.lines[line - 1]

    def span(self, a: int, b: int) -> list[tuple[int, str]]:
        """(行號, 文字)，a、b 都含。"""
        return [(i, self.lines[i - 1]) for i in range(max(a, 1), min(b, len(self.lines)) + 1)]


@dataclass
class Heading:
    level: int
    text: str            # 去掉 # 的原文
    title: str           # 去掉結尾「（`id`）」與其後文字的標題
    id: Optional[str]    # 「（`id`）」裡的 id，沒有就是 None
    rest: str            # 「（`id`）」之後的文字（例：「——II～V」）
    line: int
    end: int = 0         # 這一節最後一行（到下一個同級或更高級的標題之前；parse 補上）


@dataclass
class Row:
    line: int
    cells: list[str]
    by: dict[str, str]   # 表頭 → 儲存格（欄數對不上時是 {}）
    ok: bool = True      # 欄數和表頭一樣


@dataclass
class Table:
    line: int            # 表頭那一行
    end: int             # 最後一列
    header: list[str]
    rows: list[Row]
    section: Optional[Heading] = None


@dataclass
class Bullet:
    line: int
    depth: int           # 縮排的層數（兩個空格一層，頂層 0）
    text: str            # 去掉「- 」之後的整行
    label: Optional[str] = None   # 「**標籤**：內容」的標籤（去掉 **）
    body: str = ''       # 「**標籤**：內容」的內容；沒有標籤時等於 text
    children: list['Bullet'] = field(default_factory=list)


@dataclass
class Fence:
    line: int            # 開圍欄那一行
    end: int             # 關圍欄那一行（沒關的是最後一行）
    lang: str
    text: str
    value: Any = None    # lang 是 json 且解得開時的值
    error: Optional[str] = None   # lang 是 json 但解不開
    closed: bool = True


def load(path: str) -> Doc:
    with open(path, encoding='utf-8') as f:
        return parse(f.read().replace('\r', ''), path)


def parse(text: str, path: str = '<memory>') -> Doc:
    lines = text.split('\n')
    if lines and lines[-1] == '':
        lines.pop()
    doc = Doc(path=path, lines=lines)
    fenced, mark = [], None
    for l in lines:
        m = _FENCE.match(l)
        if mark is None:
            if m:
                mark = m.group('mark')[0]
                fenced.append(True)
            else:
                fenced.append(False)
        else:
            fenced.append(True)
            if m and m.group('mark')[0] == mark and not m.group('lang'):
                mark = None
    doc.fenced = fenced
    return doc


# ---- 標題 ----

def headings(doc: Doc) -> list[Heading]:
    out: list[Heading] = []
    for i, l in enumerate(doc.lines):
        if doc.fenced[i]:
            continue
        m = _HEADING.match(l)
        if not m:
            continue
        text = m.group('text')
        t = _ID_TAIL.match(text)
        if t:
            out.append(Heading(len(m.group('hash')), text, t.group('title').strip(), t.group('id'), t.group('rest').strip(), i + 1))
        else:
            out.append(Heading(len(m.group('hash')), text, text.strip(), None, '', i + 1))
    for k, h in enumerate(out):
        h.end = len(doc.lines)
        for g in out[k + 1:]:
            if g.level <= h.level:
                h.end = g.line - 1
                break
    return out


def section_of(hs: list[Heading], line: int, level: Optional[int] = None) -> Optional[Heading]:
    """包住這一行、最近的標題（level 指定時只看那一級）。"""
    best = None
    for h in hs:
        if h.line > line:
            break
        if h.line <= line <= h.end and (level is None or h.level == level):
            best = h
    return best


def block_of(doc: Doc, h: Heading, until_level: int = 6) -> list[tuple[int, str]]:
    """標題之下、下一個 until_level 以內（含）的標題之前的行（不含標題行）。"""
    end = h.end
    for i in range(h.line, h.end):
        m = _HEADING.match(doc.lines[i]) if not doc.fenced[i] else None
        if m and len(m.group('hash')) <= until_level:
            end = i
            break
    return doc.span(h.line + 1, end)


# ---- 表格 ----

def split_cells(line: str) -> list[str]:
    """一列的儲存格：照 GFM，以沒有跳脫的 | 切；`\\|` 還原成 |；頭尾的空儲存格（行首、行尾的 |）去掉。"""
    s = line.strip()
    cells, cur, i = [], '', 0
    while i < len(s):
        ch = s[i]
        if ch == '\\' and i + 1 < len(s) and s[i + 1] == '|':
            cur += '|'
            i += 2
            continue
        if ch == '|':
            cells.append(cur)
            cur = ''
        else:
            cur += ch
        i += 1
    cells.append(cur)
    if s.startswith('|'):
        cells = cells[1:]
    if s.endswith('|') and not s.endswith('\\|') and cells:
        cells = cells[:-1]
    return [c.strip() for c in cells]


def tables(doc: Doc, start: int = 1, end: Optional[int] = None, hs: Optional[list[Heading]] = None) -> list[Table]:
    """start～end 之間所有的表。表 = 一行表頭＋一行分隔線＋連續的 | 開頭的列。分隔線沒有的不算表。"""
    end = end or len(doc.lines)
    hs = hs if hs is not None else headings(doc)
    out: list[Table] = []
    i = max(start, 1)
    while i <= end:
        l = doc.lines[i - 1]
        if (not doc.fenced[i - 1] and l.lstrip().startswith('|') and i + 1 <= end
                and _DELIM.match(doc.lines[i]) and not doc.fenced[i]):
            header = split_cells(l)
            rows: list[Row] = []
            j = i + 2
            while j <= end and doc.lines[j - 1].lstrip().startswith('|') and not doc.fenced[j - 1]:
                c = split_cells(doc.lines[j - 1])
                ok = len(c) == len(header)
                rows.append(Row(j, c, dict(zip(header, c)) if ok else {}, ok))
                j += 1
            out.append(Table(i, j - 1, header, rows, section_of(hs, i)))
            i = j
            continue
        i += 1
    return out


# ---- 條列 ----

def bullets(doc: Doc, start: int, end: int) -> list[Bullet]:
    """start～end 之間的條列，依縮排成樹（頂層回傳；子項在 children）。
    續行（縮排比上一個條列深、不是新條列的行）併進上一個條列的 text。圍欄裡的行不算。"""
    flat: list[Bullet] = []
    for i in range(max(start, 1), min(end, len(doc.lines)) + 1):
        if doc.fenced[i - 1]:
            continue
        l = doc.lines[i - 1]
        m = _BULLET.match(l)
        if m:
            depth = len(m.group('ind').replace('\t', '    ')) // 2
            text = m.group('text').strip()
            b = Bullet(i, depth, text)
            lm = _LABEL.match(text)
            if lm:
                b.label, b.body = lm.group('label').strip(), lm.group('text').strip()
            else:
                b.body = text
            flat.append(b)
        elif flat and l.strip() and l.startswith(' ') and not l.lstrip().startswith('|'):
            flat[-1].text += ' ' + l.strip()
            flat[-1].body += ' ' + l.strip()
    roots: list[Bullet] = []
    stack: list[Bullet] = []
    for b in flat:
        while stack and stack[-1].depth >= b.depth:
            stack.pop()
        (stack[-1].children if stack else roots).append(b)
        stack.append(b)
    return roots


# ---- JSON 圍欄 ----

def fences(doc: Doc, start: int = 1, end: Optional[int] = None) -> list[Fence]:
    end = end or len(doc.lines)
    out: list[Fence] = []
    i = max(start, 1)
    while i <= end:
        m = _FENCE.match(doc.lines[i - 1])
        if m and doc.fenced[i - 1]:
            mark, lang = m.group('mark')[0], m.group('lang').lower()
            j, closed = i + 1, False
            while j <= len(doc.lines):
                n = _FENCE.match(doc.lines[j - 1])
                if n and n.group('mark')[0] == mark and not n.group('lang'):
                    closed = True
                    break
                j += 1
            last = j if closed else len(doc.lines)
            body = '\n'.join(doc.lines[i:last - 1] if closed else doc.lines[i:])
            f = Fence(i, last, lang, body, closed=closed)
            if lang == 'json':
                try:
                    f.value = json.loads(body)
                except ValueError as e:
                    f.error = str(e)
            out.append(f)
            i = last + 1
            continue
        i += 1
    return out


# ---- 小工具 ----

def strip_md(s: str) -> str:
    """去掉 **粗體**、連結的網址（留連結文字）；反引號保留（轉換器自己要用 `id`）。"""
    s = re.sub(r'\*\*', '', s)
    return re.sub(r'\[([^\]]+)\]\([^)]*\)', r'\1', s).strip()
