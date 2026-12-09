#!/usr/bin/env python3
"""HOME_LAYOUTS → 住處的家園版面（`special_map`，kind `home`；工單 IMP-57，待修清單 0i）。

讀 docs/content/HOME_LAYOUTS.md：每個 `#### N 級（`map_home_<住處 id>_l<N>`）` 是一張版面（special_map 的一筆）。
- 版面：節裡的 ```text 圍欄（左邊 layout、右邊 zones，記法同 LAYOUTS 1.1）；第一個圍欄是 `main`，前面有「**一樓店面（`shop`）**」這種粗體行的是那一張圖（三級）。
- 大門：版面上的 `E`（恰一個，id E1、名字「大門」，和引擎內建的預設版面一樣，不帶 kind）。
- 連接：圍欄後面的條列「- 連接：(x,y) → `別張`，落在 (x,y)」→ 這一張圖的 links。
- 房間：節裡的表（區塊｜名稱｜家具位｜特性）→ 地圖的 `rooms`（`fixed_use: 浴廁`、`garage`、`store`）。
- 住處的 `layouts`：圖 id 的等級（`_l<N>`）→ { N: 圖 id }，由 world_life.py 填進 residence。

照原樣、不補：文件沒寫的欄位不寫；讀不出來的整張不進包（記 unresolved，hold）。

用法：python3 -I tools/import/home_maps.py   （只印張數；寫檔由 maps.py 一起做）
"""
from __future__ import annotations

import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DOC = 'docs/content/HOME_LAYOUTS.md'
_RULER = re.compile(r'^ {3}(\d+) {3}(\d+)\s*$')
_ID_PAT = re.compile(r'`([A-Za-z0-9_]+)`')
_LINK = re.compile(r'^\s*[-*]\s*連接：\s*\((\d+),\s*(\d+)\)\s*→\s*`([a-z0-9_]+)`[，,]\s*落在\s*\((\d+),\s*(\d+)\)')
SHOP_NAME = '一樓店面'


def _sheet(doc: md.Doc, f, sid: str, name: str, unresolved: list, mid: str):
    """一個 ```text 圍欄 → sheet 的欄位（沒有就回 None）。"""
    def bad(line, text, reason):
        unresolved.append({'kind': 'special_map', 'id': mid, 'class': 'field-mismatch', 'hold': True, 'line': line, 'text': text, 'reason': f'{name}：{reason}'})
    ruler = _RULER.match(doc.lines[f.line]) if f.line < len(doc.lines) else None
    if not ruler or len(ruler.group(1)) != len(ruler.group(2)):
        bad(f.line, '', '找不到版面的尺（欄號那一行）')
        return None
    w = len(ruler.group(1))
    layout, zones = [], []
    for i in range(f.line + 2, f.end):
        l = doc.lines[i - 1]
        m = re.match(r'^\s*(\d+) (.*)$', l)
        if not m:
            continue
        rest = m.group(2)
        if len(rest) != 2 * w + 3:
            bad(i, l, f'這一列的長度 {len(rest)} 不是 {2 * w + 3}')
            return None
        layout.append(rest[:w])
        zones.append(rest[w + 3:])
    if not layout:
        bad(f.line, '', '版面是空的')
        return None
    h = len(layout)
    sh: dict = {'id': sid, 'name': name, 'size': [w, h], 'layout': layout, 'zones': zones}
    doors = [[x, y] for y, row in enumerate(layout) for x, ch in enumerate(row) if ch == 'E']
    if sid == 'main' and len(doors) != 1:
        bad(f.line, '', f'大門 E 要剛好一個，現在有 {len(doors)} 個')
        return None
    if doors:
        sh['cells'] = [{'id': f'E{n + 1}', 'at': at, 'mark': 'E', 'name': '大門'} for n, at in enumerate(doors)]
    links = []
    for i in range(f.end + 1, len(doc.lines) + 1):
        l = doc.lines[i - 1]
        if l.startswith('#') or l.startswith('```'):
            break
        m = _LINK.match(l)
        if m:
            x, y, to, lx, ly = int(m.group(1)), int(m.group(2)), m.group(3), int(m.group(4)), int(m.group(5))
            links.append({'at': [[x, y]], 'to': to, 'land': [lx, ly]})
    if links:
        sh['links'] = links
    return sh


def _rooms(doc: md.Doc, hs: list, a: int, b: int, unresolved: list, mid: str):
    """區塊表 → rooms；沒有表或讀不出來回 None。"""
    t = next((t for t in md.tables(doc, a, b, hs) if t.header[:4] == ['區塊', '名稱', '家具位', '特性']), None)
    if t is None:
        unresolved.append({'kind': 'special_map', 'id': mid, 'class': 'field-mismatch', 'hold': True, 'line': a, 'text': '', 'reason': '找不到「區塊｜名稱｜家具位｜特性」的表'})
        return None
    rooms: dict = {}
    for r in t.rows:
        if not r.ok:
            continue
        z, name, slots, feat = r.cells[0].strip(), md.strip_md(r.cells[1]), r.cells[2].strip(), r.cells[3]
        if not re.match(r'^[a-z]$', z) or not slots.isdigit():
            unresolved.append({'kind': 'special_map', 'id': mid, 'class': 'field-mismatch', 'hold': True, 'line': r.line, 'text': z, 'reason': '區塊要是一個小寫字母、家具位要是整數'})
            return None
        room: dict = {'name': name, 'slots': int(slots)}
        fu = re.search(r'fixed_use:\s*([^`、,，]+)', feat)
        if fu:
            room['fixed_use'] = fu.group(1).strip()
        if re.search(r'`garage`', feat):
            room['garage'] = True
        if re.search(r'`store`', feat):
            room['store'] = True
        rooms[z] = room
    return rooms


def convert(root: str = ROOT) -> dict:
    doc = md.load(os.path.join(root, DOC))
    hs = md.headings(doc)
    entries: list[dict] = []
    src: dict = {}
    unresolved: list[dict] = []
    layouts: dict[str, dict[int, str]] = {}
    doc_ids: dict[str, dict] = {}
    for h in hs:
        if not (h.level == 4 and h.id and h.id.startswith('map_home_')):
            continue
        mid = h.id
        doc_ids[mid] = {'line': h.line, 'title': h.title}
        parent = next((p for p in reversed(hs) if p.level == 3 and p.line < h.line), None)
        m = re.match(r'^map_home_(.+)_l(\d)$', mid)
        if not parent or not parent.id or not m or m.group(1) != parent.id:
            unresolved.append({'kind': 'special_map', 'id': mid, 'class': 'field-mismatch', 'hold': True, 'line': h.line, 'text': h.text, 'reason': '圖 id 要是 map_home_<上一層標題的住處 id>_l<等級>'})
            continue
        rid, lv = m.group(1), int(m.group(2))
        rname = re.sub(r'^\d+\.\d+\s*', '', parent.title)
        a, b = h.line + 1, h.end
        fences = [f for f in md.fences(doc, a, b) if f.lang == 'text']
        sheets = []
        for n, f in enumerate(fences):
            sid = 'main'
            # 圍欄前面最近的粗體行「**樓上（`main`）**」「**一樓店面（`shop`）**」給這一張的 id
            for i in range(f.line - 1, max(a - 1, f.line - 4), -1):
                lm = re.match(r'^\*\*(.+?)\*\*\s*$', doc.lines[i - 1])
                if lm:
                    idm = _ID_PAT.search(lm.group(1))
                    sid = idm.group(1) if idm else sid
                    break
            sh = _sheet(doc, f, sid, rname if sid == 'main' else SHOP_NAME, unresolved, mid)
            if sh is None:
                sheets = []
                break
            sheets.append(sh)
        if not sheets:
            if not fences:
                unresolved.append({'kind': 'special_map', 'id': mid, 'class': 'field-mismatch', 'hold': True, 'line': h.line, 'text': h.text, 'reason': '找不到 ```text 版面'})
            continue
        rooms = _rooms(doc, hs, a, b, unresolved, mid)
        if rooms is None:
            continue
        entries.append({'id': mid, 'name': f'{rname}（{lv} 級）', 'kind': 'home', 'size': sheets[0]['size'], 'rooms': rooms, 'sheets': sheets})
        src[mid] = {'doc': DOC, 'section': f'{parent.text} / {h.text}', 'line': h.line}
        layouts.setdefault(rid, {})[lv] = mid
    return {'entries': entries, 'src': src, 'unresolved': unresolved, 'layouts': layouts, 'doc_ids': doc_ids}


def doc_ids(root: str = ROOT) -> dict:
    return convert(root)['doc_ids']


def main() -> int:
    r = convert()
    print(f'home_maps：{len(r["entries"])} 張版面、{sum(len(e["sheets"]) for e in r["entries"])} 張圖、{len(r["layouts"])} 個住處；unresolved {len(r["unresolved"])}')
    for u in r['unresolved']:
        print(' ', u)
    return 0


if __name__ == '__main__':
    sys.exit(main())
