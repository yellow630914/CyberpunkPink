"""任務文件的結構切分（IMP-38；QUESTS.md、BOND_QUESTS.md）：線、標頭欄位、任務點、結局與尾段。

只切、不解讀：每個東西都帶原檔行號。條件、效果、檢定的讀法在 q_cond.py、q_clauses.py。
兩份文件的差異：
 - QUESTS：任務點「N. **名字**（括號）｜at：…｜條件：…｜kind：…。正文」，或流竄 AI 的「N. **名字**（`id`）」加子條列「在哪：…。條件：…。kind：…。」
 - BOND：任務點「N. **名字**｜at … ｜條件：…｜kind `x`。正文」，選項是子條列；一夜情與利益交換（os_、ex_）是「- **1. 搭上**」。
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Optional

from . import md

__all__ = ['Sec', 'RawNode', 'sections', 'split_head']

_NODE = re.compile(r'^(?P<num>\d+[a-z]?)\.\s+(?P<rest>.*)$')
_BOND_NODE = re.compile(r'^-\s+\*\*(?P<num>\d+[a-z]?)\.\s+(?P<title>[^*]+?)\*\*\s*(?P<rest>.*)$')
_FIELD = re.compile(r'^-\s+\*\*(?P<label>[^*]+)\*\*\s*[：:]\s*(?P<text>.*)$')
_BOLD_HEAD = re.compile(r'^\*\*(?P<label>[^*]+?)\*\*\s*(?P<sep>[：:]?)\s*(?P<text>.*)$')


@dataclass
class RawNode:
    line: int
    num: str
    title: str
    head: str                                   # 標題之後到行尾的整段
    body: list[tuple[int, int, str]] = field(default_factory=list)   # (行號, 縮排空格數, 文字)；不含空行
    style: str = 'q'                            # q（QUESTS 一行式）、r（流竄 AI 子條列式）、b（BOND 的「- **N. 名字**」）


@dataclass
class Sec:
    heading: md.Heading
    doc: str
    fields: dict[str, tuple[int, str]] = field(default_factory=dict)   # 標頭欄位（一句話、系列 id、開頭、標籤…）
    nodes: list[RawNode] = field(default_factory=list)
    tail: list[tuple[int, str]] = field(default_factory=list)         # 任務點之後的段落（結局、可錯過、具名敵人…）：(行號, 整行)
    h4: list[md.Heading] = field(default_factory=list)                # 底下的四級標題（固定事件等）
    intro: list[tuple[int, str]] = field(default_factory=list)


def _is_node_start(l: str) -> Optional[re.Match]:
    return _NODE.match(l)


def sections(doc: md.Doc) -> list[Sec]:
    """有「**系列 id**」欄位的三級標題一節一條線。"""
    hs = md.headings(doc)
    out: list[Sec] = []
    for i, h in enumerate(hs):
        if h.level != 3:
            continue
        end = h.end or len(doc.lines)
        h4 = [x for x in hs if x.level == 4 and h.line < x.line <= end]
        stop = min([x.line for x in h4], default=end + 1) - 1
        lines = [(n, doc.lines[n - 1]) for n in range(h.line + 1, stop + 1)]
        if not any(re.match(r'^-\s+\*\*系列 id\*\*', l) for _, l in lines):
            continue
        sec = Sec(heading=h, doc=doc.path, h4=h4)
        phase = 'intro'
        cur: Optional[RawNode] = None
        for n, l in lines:
            if doc.fenced[n - 1]:
                if cur is not None:
                    cur.body.append((n, len(l) - len(l.lstrip(' ')), l.strip()))
                elif phase == 'tail':
                    sec.tail.append((n, l))
                continue
            s = l.strip()
            if phase == 'intro':
                fm = _FIELD.match(l)
                if fm:
                    sec.fields[fm.group('label').strip()] = (n, fm.group('text').strip())
                    continue
                if s.startswith('**任務點**') or s == '**任務點**':
                    phase = 'nodes'
                    continue
                if s:
                    sec.intro.append((n, l))
                continue
            if phase == 'nodes':
                if not s:
                    continue
                bm = _BOND_NODE.match(l)
                m = _is_node_start(l) if not l.startswith(' ') else None
                if bm:
                    cur = RawNode(line=n, num=bm.group('num'), title=bm.group('title').strip(), head=bm.group('rest').strip(), style='b')
                    sec.nodes.append(cur)
                    continue
                if m:
                    cur = RawNode(line=n, num=m.group('num'), title='', head=m.group('rest'), style='q')
                    tm = re.match(r'^\*\*(?P<t>.+?)\*\*(?P<r>.*)$', m.group('rest'))
                    if tm:
                        cur.title, cur.head = tm.group('t').strip(), tm.group('r').strip()
                    sec.nodes.append(cur)
                    continue
                # 短線（os_、ex_、vl_；BOND 1.8）的尾段：「- **事後**」「- **feed**」「- **結局**」是頂層條列，不是任務點的本文（IMP-46）
                if not l.startswith(' ') and (s.startswith('**') or s.startswith('---') or s.startswith('|') or re.match(r'^-\s+\*\*(?:事後|`?feed`?|結局[^*]*|反派的下場[^*]*)\*\*', s)):
                    phase = 'tail'
                    cur = None
                    sec.tail.append((n, l))
                    continue
                if cur is not None:
                    cur.body.append((n, len(l) - len(l.lstrip(' ')), s))
                else:
                    sec.tail.append((n, l))
                continue
            sec.tail.append((n, l))
        for nd in sec.nodes:
            if nd.style == 'q' and not nd.head and nd.body and nd.body[0][2].startswith('- ') is False and nd.body[0][2].startswith('在哪'):
                nd.style = 'r'
            if nd.style == 'q' and nd.body and re.match(r'^-\s*在哪[：:]', nd.body[0][2]):
                nd.style = 'r'
        out.append(sec)
    return out


# ---- 任務點的標頭 ----

_PAREN = re.compile(r'^[（(](?P<p>[^（）()]*(?:`[^`]*`[^（）()]*)*)[）)]')


def split_head(nd: RawNode) -> dict:
    """「｜」隔開的標頭欄位。回 { parens: [括號內], marks: [◌✕], at, cond, kind, key, requires_raw, prose, rest }；
    kind 之後第一個「。」之後的字是正文。讀不出來的欄位不在結果裡。"""
    h = nd.head.strip()
    out: dict = {'parens': [], 'marks': [], 'prose': ''}
    while True:
        m = _PAREN.match(h)
        if m:
            out['parens'].append(m.group('p'))
            h = h[m.end():].lstrip()
            continue
        if h and h[0] in '◌✕':
            out['marks'].append(h[0])
            h = h[1:].lstrip()
            continue
        break
    # 流竄 AI 後批的寫法：「：`net`，…；`flag`；kind。正文」——冒號開頭的一整串
    if h.startswith('：') or h.startswith(':'):
        out['colon_style'] = h[1:].strip()
        return out
    segs = [x.strip() for x in h.split('｜')]
    for i, s in enumerate(segs):
        if not s:
            continue
        if re.match(r'^(?:at\s*[：:]?|不寫\s*at)', s) and 'at' not in out:
            out['at'] = s
        elif re.match(r'^同上(?:[（(][^）)]*[）)])?$', s) and 'at' not in out:   # IMP-47：`｜同上｜` 單獨一欄＝at 同上（DOC-Q2 第 1 節、DOC-Q3 第 2 節）
            out['at'] = 'at：' + s
        elif re.match(r'^(?:條件|requires)\s*[：:]', s):
            out['cond'] = re.sub(r'^(?:條件|requires)\s*[：:]\s*', '', s)
        elif re.match(r'^kind\s*[：:]?', s):
            out['kind_raw'] = s
        elif re.match(r'^`?key\s*[：:]\s*true`?', s):
            out['key'] = True
        elif re.match(r'^`requires\s*:', s):
            out['cond'] = s
        elif i == len(segs) - 1 and s:
            out['rest'] = s
        else:
            out.setdefault('other', []).append(s)
    return out
