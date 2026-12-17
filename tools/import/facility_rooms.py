#!/usr/bin/env python3
"""設施的小地圖（0r-5；使用者 2026-12-09 定案，dev/adr/0081）：範本、每一種的 map／staff／hours、那一間的 open、出入口不開小地圖。

讀：
- docs/content/FACILITY_LAYOUTS.md 第 2 節：每個 `### 2.N 名稱（`map_fac_…`）` 一張範本 → `special_map`（kind facility）；第 3 節的表 → 那一間寫 `map: false`。
- docs/content/FACILITY_LAYOUTS.md 第 4 節（0r-6）：每個 `### 4.N 名字（`map_fac_p_…`）` 一張名店的圖（可以好幾張，樓梯接）→ `special_map`，並在「- 街區：`<街區>` <標記>」那一間寫 `map: <id>`；
  街區、標記、名字、圖 id 要和 SITES 17.6 節的表一致，樓梯要接得回來。第 5 節的表（街區、標記、名字、範本 in／out）→ 那一間寫地標範本與 `staff: false`。
- docs/world/SITES.md 17.5 節的表 → `facility_type.map`、`facility_type.staff`（大小與室內拿來對版面）。
- docs/world/SITES.md 16.6 節第一張表 → `facility_type.hours`；第二張表 → 那一塊街區的 `facilities.<標記>.open`（同時查種類對不對）。

寫（都讀 out/ 現有的檔改完寫回；重跑結果一樣）：
- out/special_map.json（同 id 的換掉、沒有的加在後面，出處記 FACILITY_LAYOUTS.md 的行）。
- out/facility_type.json（`map`、`staff`、`hours`；先把上一次寫的拿掉再寫）。
- out/block.json（`facilities.<標記>.open`、`map: false`）。
- out/facility_rooms.unresolved.json（unresolved 與每個欄位的出處 `sources`）。

照原樣、不補：表沒列的種類不寫；讀不出來、版面不合規矩、欄位表不過的，整張（整個欄位）不進包、記 unresolved（hold）。
範本的版面規矩（BFS 從 E 走四方向，可走的是 . 與 E）：大小與室內照 17.5 節的表；第一張圖恰一個 N、至少一個 E、E 在外牆上；
從 E 走得到 N 的八個鄰格裡至少一格；走得到的地板至少 3 格；每一格地板都走得到；不畫 F、X 與委託副本的標記。
`bgm` 這一批不寫（0r-6）。

用法：python3 -I tools/import/facility_rooms.py   （有 hold 時退出碼 1）
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import re
import sys
from collections import deque

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md, pack, schema  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(HERE, 'out')
TOOL = 'tools/import/facility_rooms.py'
DOC_LAYOUTS = 'docs/content/FACILITY_LAYOUTS.md'
DOC_SITES = 'docs/world/SITES.md'
MIN_STAND = 3
FORBIDDEN = set('FXTGCDSK123456789')
SEGMENTS = ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late']

_RULER = re.compile(r'^ {3}(\d+)\s*$')
_ROW = re.compile(r'^\s*(\d+) (.*)$')
_ID_PAT = re.compile(r'`([A-Za-z0-9_]+)`')
_LINK = re.compile(r'^\s*[-*]\s*連接：\s*\((\d+),\s*(\d+)\)\s*→\s*`([a-z0-9_]+)`[，,]\s*落在\s*\((\d+),\s*(\d+)\)')


def unres(kind, id_, cls, line, text, reason, hold=True, doc=DOC_LAYOUTS):
    return {'kind': kind, 'id': id_, 'class': cls, 'hold': hold, 'doc': doc, 'line': line, 'text': text, 'reason': reason}


def bare(s: str) -> str:
    return md.strip_md(s).replace('`', '').strip()


def ticks(s: str) -> list[str]:
    return re.findall(r'`([A-Za-z0-9_.:-]+)`', s or '')


def section(hs, prefix: str):
    return next((h for h in hs if h.level in (2, 3) and re.match(rf'^{re.escape(prefix)}[\s.]', h.text)), None)


# ---- 範本（FACILITY_LAYOUTS 第 2 節）----

def _sheet(doc, f, sid, name, first, npc_name, unresolved, mid):
    def bad(line, text, reason):
        unresolved.append(unres('special_map', mid, 'field-mismatch', line, text, f'{name}：{reason}'))
    ruler = _RULER.match(doc.lines[f.line]) if f.line < len(doc.lines) else None
    if not ruler:
        bad(f.line, '', '找不到版面的尺（欄號那一行）')
        return None
    w = len(ruler.group(1))
    layout = []
    for i in range(f.line + 2, f.end):
        l = doc.lines[i - 1]
        m = _ROW.match(l)
        if not m:
            continue
        if len(m.group(2)) != w:
            bad(i, l, f'這一列的長度 {len(m.group(2))} 不是 {w}')
            return None
        layout.append(m.group(2))
    if not layout:
        bad(f.line, '', '版面是空的')
        return None
    h = len(layout)
    cells = []
    en = 0
    for y, row in enumerate(layout):
        for x, ch in enumerate(row):
            if ch == 'E':
                en += 1
                cells.append({'id': f'E{en}', 'at': [x, y], 'mark': 'E', 'name': '門口'})
    nn = 0
    for y, row in enumerate(layout):
        for x, ch in enumerate(row):
            if ch == 'N':
                nn += 1
                c = {'id': f'N{nn}', 'at': [x, y], 'mark': 'N', 'name': npc_name}
                if first:
                    c['post'] = 'host'
                cells.append(c)
    sh = {'id': sid, 'name': name, 'size': [w, h], 'layout': layout, 'cells': cells}
    links = []
    for i in range(f.end + 1, len(doc.lines) + 1):
        l = doc.lines[i - 1]
        if l.startswith('#') or l.startswith('```'):
            break
        m = _LINK.match(l)
        if m:
            links.append({'at': [[int(m.group(1)), int(m.group(2))]], 'to': m.group(3), 'land': [int(m.group(4)), int(m.group(5))]})
    if links:
        sh['links'] = links
    return sh


def layout_problems(sh: dict) -> list[str]:
    """第一張圖的版面規矩（見檔頭）。"""
    lay = sh['layout']
    w, h = sh['size']
    if len(lay) != h or any(len(r) != w for r in lay):
        return [f'版面和大小 {w}×{h} 對不上']
    p = []
    drawn = {ch for r in lay for ch in r} & FORBIDDEN
    if drawn:
        p.append(f'不能畫 {"、".join(sorted(drawn))}')
    es = [(x, y) for y, r in enumerate(lay) for x, ch in enumerate(r) if ch == 'E']
    ns = [(x, y) for y, r in enumerate(lay) for x, ch in enumerate(r) if ch == 'N']
    if len(ns) != 1:
        p.append(f'第一張圖要恰一個 N，現在有 {len(ns)} 個')
    if not es:
        p.append('第一張圖至少要有一個 E')
    for x, y in es:
        if x not in (0, w - 1) and y not in (0, h - 1):
            p.append(f'E ({x},{y}) 不在外牆上')
    seen = set(es)
    q = deque(es)
    while q:
        x, y = q.popleft()
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            a, b = x + dx, y + dy
            if 0 <= a < w and 0 <= b < h and (a, b) not in seen and lay[b][a] in '.E':
                seen.add((a, b))
                q.append((a, b))
    floor = {(x, y) for y, r in enumerate(lay) for x, ch in enumerate(r) if ch == '.'}
    reach = {c for c in seen if c in floor}
    if len(reach) < MIN_STAND:
        p.append(f'從 E 走得到的地板只有 {len(reach)} 格（要至少 {MIN_STAND}）')
    lost = sorted(floor - reach)
    if lost:
        p.append(f'地板 {lost[:3]} 從 E 走不到')
    if len(ns) == 1:
        nx, ny = ns[0]
        if not any((nx + dx, ny + dy) in reach for dx in (-1, 0, 1) for dy in (-1, 0, 1) if (dx, dy) != (0, 0)):
            p.append('N 的八個鄰格都是走不到的格子（玩家站不到顧店的人旁邊）')
    return p


def sites_templates(doc_sites, hs) -> dict:
    """SITES 17.5 的表 → { 範本 id 或 'true': { size, indoor, kinds: {種類: 括號}, staff, line } }。"""
    h = section(hs, '17.5')
    out: dict = {}
    if h is None:
        return out
    for t in md.tables(doc_sites, h.line, h.end, hs):
        hd = [bare(c) for c in t.header]
        if not (hd and hd[0] == '範本' and len(hd) >= 6):
            continue
        for r in t.rows:
            if not r.ok:
                continue
            c = r.cells
            ids = ticks(c[1])
            if not ids:
                continue
            kinds = {m.group(1): (m.group(2) or '') for m in re.finditer(r'`([a-z0-9_]+)`(?:（([^）]*)）)?', c[3])}
            sz = re.search(r'(\d+)\s*×\s*(\d+)', c[2])
            out[ids[0]] = {'size': [int(sz.group(1)), int(sz.group(2))] if sz else None, 'indoor': bare(c[5]) == '是',
                           'kinds': kinds, 'staff_cell': bare(c[4]), 'line': r.line}
    return out


def _read_map(doc, h, unresolved):
    """一個 `### N.M 名稱（`map_fac_…`）` 標題 → { id, name, indoor, sheets, head }；讀不出來記 unresolved、回 None。
    head 是標題到第一個圍欄之間的文字（第 4 節從這裡讀「- 街區：」）。"""
    mid = h.id
    name = re.sub(r'^\d+\.\d+\s*', '', h.title).strip()
    a, b = h.line + 1, h.end
    body = '\n'.join(doc.lines[a - 1:b])
    head = body.split('```')[0]
    if '- 室內' in head:
        indoor = True
    elif '- 戶外' in head:
        indoor = False
    else:
        unresolved.append(unres('special_map', mid, 'field-mismatch', h.line, h.text, '標題下面要有「- 室內」或「- 戶外」'))
        return None
    nm = re.search(r'^\s*[-*]\s*服務點：\s*(.+?)\s*$', body, re.M)
    if not nm:
        unresolved.append(unres('special_map', mid, 'field-mismatch', h.line, h.text, '標題下面要有「- 服務點：<名字>」'))
        return None
    fences = [f for f in md.fences(doc, a, b) if f.lang == 'text']
    if not fences:
        unresolved.append(unres('special_map', mid, 'field-mismatch', h.line, h.text, '找不到 ```text 版面'))
        return None
    sheets = []
    for n, f in enumerate(fences):
        sid, sname = 'main', '店裡'
        for i in range(f.line - 1, max(a - 1, f.line - 4), -1):
            lm = re.match(r'^\*\*(.+?)\*\*\s*$', doc.lines[i - 1])
            if lm:
                idm = _ID_PAT.search(lm.group(1))
                sid = idm.group(1) if idm else sid
                sname = re.sub(r'[（(].*$', '', lm.group(1)).strip() or sname
                break
        sh = _sheet(doc, f, sid, sname, n == 0, nm.group(1), unresolved, mid)
        if sh is None:
            return None
        if not sh.get('dark'):
            sh.setdefault('sight', 9)  # 0js：室內小地圖一進門就看得到整間店（預設視野 5 看不到後半間，例：半夢）
            sh['see_all'] = True  # 0jv-7：視野 9 仍是沿著看得穿的格子數步數，繞牆的後間（半夢 (9,1)）看不到吧檯；整張看得到
        sheets.append(sh)
    return {'id': mid, 'name': name, 'indoor': indoor, 'sheets': sheets, 'head': head}


def convert_templates(doc, hs, tpl, unresolved):
    entries, src = [], {}
    parent = section(hs, '2')
    for h in hs:
        if not (h.level == 3 and h.id and h.id.startswith('map_fac_')):
            continue
        if parent is None or not (parent.line < h.line <= parent.end):
            continue   # 第 4 節的名店不在這裡讀
        mid = h.id
        r = _read_map(doc, h, unresolved)
        if r is None:
            continue
        name, indoor, sheets = r['name'], r['indoor'], r['sheets']
        probs = layout_problems(sheets[0])
        t = tpl.get(mid)
        if t is None:
            probs.append('SITES 17.5 節的表沒有這一張')
        else:
            if t['size'] != sheets[0]['size']:
                probs.append(f'大小 {sheets[0]["size"]} 和 17.5 節的表 {t["size"]} 不同')
            if t['indoor'] != indoor:
                probs.append(f'室內室外和 17.5 節的表不同（表：{"室內" if t["indoor"] else "戶外"}）')
        if probs:
            for s in probs:
                unresolved.append(unres('special_map', mid, 'field-mismatch', h.line, h.text, s))
            continue
        entries.append({'id': mid, 'name': name, 'kind': 'facility', 'indoor': indoor, 'size': sheets[0]['size'], 'sheets': sheets})
        src[mid] = {'doc': DOC_LAYOUTS, 'section': f'{parent.text if parent else "2. 範本"} / {h.text}', 'line': h.line}
    return entries, src


# ---- 名店（FACILITY_LAYOUTS 第 4 節；SITES 17.6 節）----

SIZE_W, SIZE_H = (5, 13), (4, 9)
_BLOCK_LINE = re.compile(r'^\s*[-*]\s*街區：\s*`([a-z0-9_]+)`\s+(F\d+)\s*$', re.M)


def sites_named(doc_sites, hs) -> dict:
    """SITES 17.6 節的表 → { (街區, 標記): { name, id, line } }。"""
    h = section(hs, '17.6')
    out: dict = {}
    if h is None:
        return out
    for t in md.tables(doc_sites, h.line, h.end, hs):
        hd = [bare(c) for c in t.header]
        if not (hd[:3] == ['街區', '標記', '名字'] and len(hd) >= 4 and hd[3].startswith('map id')):
            continue
        for r in t.rows:
            if not r.ok:
                continue
            b, ids = (ticks(r.cells[0]) or [None])[0], ticks(r.cells[3])
            if b and ids:
                out[(b, bare(r.cells[1]))] = {'name': bare(r.cells[2]), 'id': ids[0], 'line': r.line}
    return out


def sheets_problems(sheets: list) -> list[str]:
    """好幾張圖時：每張的大小、不畫 F／X、樓梯接到存在的圖而且有接回來、每一格地板從門口或樓梯走得到。第一張另外照 layout_problems。"""
    p = []
    ids = [s['id'] for s in sheets]
    if len(set(ids)) != len(ids):
        p.append(f'圖的 id 重複：{ids}')
    for s in sheets:
        w, h = s['size']
        if not (SIZE_W[0] <= w <= SIZE_W[1] and SIZE_H[0] <= h <= SIZE_H[1]):
            p.append(f'{s["id"]}：大小 {w}×{h} 超出寬 5～13、高 4～9')
    first = sheets[0]
    for s in sheets[1:]:
        lay = s['layout']
        w, h = s['size']
        if len(lay) != h or any(len(r) != w for r in lay):
            p.append(f'{s["id"]}：版面和大小 {w}×{h} 對不上')
            continue
        drawn = {ch for r in lay for ch in r} & FORBIDDEN
        if drawn:
            p.append(f'{s["id"]}：不能畫 {"、".join(sorted(drawn))}')
        starts = [tuple(pt) for l in s.get('links', []) for pt in l['at']]
        if not starts:
            p.append(f'{s["id"]}：沒有樓梯（連接），走不進來')
            continue
        seen = set(starts)
        q = deque(starts)
        while q:
            x, y = q.popleft()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                a, b = x + dx, y + dy
                if 0 <= a < w and 0 <= b < h and (a, b) not in seen and lay[b][a] in '.':
                    seen.add((a, b))
                    q.append((a, b))
        lost = sorted((x, y) for y, r in enumerate(lay) for x, ch in enumerate(r) if ch == '.' and (x, y) not in seen)
        if lost:
            p.append(f'{s["id"]}：地板 {lost[:3]} 從樓梯走不到')
        for l in s.get('links', []):
            for x, y in l['at']:
                if lay[y][x] != '.':
                    p.append(f'{s["id"]}：樓梯 ({x},{y}) 不是地板')
    by = {s['id']: s for s in sheets}
    for s in sheets:
        w, h = s['size']
        for l in s.get('links', []):
            t = by.get(l['to'])
            if t is None:
                p.append(f'{s["id"]}：樓梯接到不存在的圖 {l["to"]}')
                continue
            lx, ly = l['land']
            if not (0 <= lx < t['size'][0] and 0 <= ly < t['size'][1]) or t['layout'][ly][lx] not in '.':
                p.append(f'{s["id"]}：樓梯落在 {l["to"]} 的 ({lx},{ly}) 不是地板')
            if not any(m['to'] == s['id'] for m in t.get('links', [])):
                p.append(f'{s["id"]}→{l["to"]}：{l["to"]} 沒有接回 {s["id"]} 的樓梯')
    seen_s = {first['id']}
    for _ in sheets:
        for s in sheets:
            if s['id'] in seen_s:
                seen_s.update(l['to'] for l in s.get('links', []))
    if seen_s != set(ids):
        p.append(f'從第一張走不到的圖：{sorted(set(ids) - seen_s)}')
    return p


def convert_named(doc, hs, named: dict, blocks: dict, unresolved, sources):
    """第 4 節 → (special_map 的筆, 出處, { (街區, 標記): { map } })。街區、標記、名字、圖 id 要和 SITES 17.6 節的表一致，不一致整張不進包。"""
    entries, src, edits = [], {}, {}
    parent = section(hs, '4')
    seen = set()
    for h in hs:
        if not (h.level == 3 and h.id and h.id.startswith('map_fac_p_')):
            continue
        if parent is None or not (parent.line < h.line <= parent.end):
            continue
        mid = h.id
        r = _read_map(doc, h, unresolved)
        if r is None:
            continue
        bm = _BLOCK_LINE.search(r['head'])
        if not bm:
            unresolved.append(unres('special_map', mid, 'field-mismatch', h.line, h.text, '標題下面要有「- 街區：`<街區 id>` <標記>」'))
            continue
        b, m = bm.group(1), bm.group(2)
        probs = layout_problems(r['sheets'][0]) + sheets_problems(r['sheets'])
        f = (blocks.get(b) or {}).get('facilities', {}).get(m)
        if f is None:
            probs.append(f'街區或標記對不到：{b} {m}')
        elif re.sub(r'[（(].*$', '', f.get('name', '')).strip() != r['name']:
            probs.append(f'名字「{r["name"]}」和 block 資料的「{f.get("name")}」不同')
        row = named.get((b, m))
        if row is None:
            probs.append(f'SITES 17.6 節的表沒有 {b} {m}')
        else:
            if row['name'] != r['name']:
                probs.append(f'名字「{r["name"]}」和 SITES 17.6 節的表「{row["name"]}」不同')
            if row['id'] != mid:
                probs.append(f'圖 id {mid} 和 SITES 17.6 節的表 {row["id"]} 不同')
        if (b, m) in seen:
            probs.append(f'{b} {m} 寫了兩張')
        seen.add((b, m))
        if probs:
            for s in probs:
                unresolved.append(unres('special_map', mid, 'field-mismatch', h.line, h.text, s))
            continue
        sh0 = r['sheets'][0]
        entries.append({'id': mid, 'name': r['name'], 'kind': 'facility', 'indoor': r['indoor'], 'size': sh0['size'], 'sheets': r['sheets']})
        src[mid] = {'doc': DOC_LAYOUTS, 'section': f'{parent.text} / {h.text}', 'line': h.line}
        edits[(b, m)] = {'map': mid}
        sources.append({'kind': 'block', 'id': f'{b}/{m}', 'field': 'map', 'doc': DOC_LAYOUTS, 'section': '4. 名店', 'line': h.line})
    for (b, m), row in named.items():
        if (b, m) not in seen:
            unresolved.append(unres('special_map', row['id'], 'ref-missing', row['line'], f'{b} {m} {row["name"]}', 'SITES 17.6 節的名店在 FACILITY_LAYOUTS 第 4 節沒有畫', doc=DOC_SITES))
    return entries, src, edits


# ---- 有人出沒的地標（第 5 節）----

LANDMARK_MAPS = {'in': 'map_fac_landmark_in', 'out': 'map_fac_landmark_out'}


def convert_landmarks(doc, hs, blocks: dict, made: set, unresolved, sources):
    """第 5 節的表 → { (街區, 標記): { map, staff: False } }。那一間要是 `landmark`、範本欄只能是 in／out。"""
    edits: dict = {}
    h = section(hs, '5')
    if h is None:
        return edits
    for t in md.tables(doc, h.line, h.end, hs):
        hd = [bare(c) for c in t.header]
        if hd[:4] != ['街區', '標記', '名字', '範本']:
            continue
        for r in t.rows:
            if not r.ok:
                unresolved.append(unres('block', None, 'field-mismatch', r.line, '', '欄數和表頭不同'))
                continue
            b, m = (ticks(r.cells[0]) or [None])[0], bare(r.cells[1])
            f = (blocks.get(b) or {}).get('facilities', {}).get(m)
            if f is None:
                unresolved.append(unres('block', b, 'ref-missing', r.line, f'{b} {m}', '街區或標記對不到'))
                continue
            if f.get('type') != 'landmark':
                unresolved.append(unres('block', b, 'field-mismatch', r.line, f'{b} {m}', f'那一間的 type 是 {f.get("type")}，不是 landmark，不寫 map'))
                continue
            nm = bare(r.cells[2])
            if nm != f.get('name'):
                unresolved.append(unres('block', b, 'field-mismatch', r.line, nm, f'名字和 block 資料的「{f.get("name")}」不同', hold=True))
                continue
            key = LANDMARK_MAPS.get(bare(r.cells[3]))
            if key is None or key not in made:
                unresolved.append(unres('block', b, 'field-mismatch', r.line, bare(r.cells[3]), '範本欄只能寫 in 或 out（而且範本要進了包）'))
                continue
            if (b, m) in edits:
                unresolved.append(unres('block', b, 'field-mismatch', r.line, f'{b} {m}', '同一間寫了兩列'))
                continue
            edits[(b, m)] = {'map': key, 'staff': False}
            sources.append({'kind': 'block', 'id': f'{b}/{m}', 'field': 'map／staff', 'doc': DOC_LAYOUTS, 'section': '5. 地標', 'line': r.line})
    return edits


# ---- 種類的 map、staff、hours ----

def type_edits(doc_sites, hs, tpl, made: set, unresolved, sources):
    """{ 種類 id: { map?, staff?, hours? } }"""
    edits: dict = {}
    for mid, t in tpl.items():
        for kind, paren in t['kinds'].items():
            e = edits.setdefault(kind, {})
            if mid == 'true':
                e['map'] = True
            elif mid in made:
                e['map'] = mid
            else:
                unresolved.append(unres('facility_type', kind, 'ref-missing', t['line'], mid, f'範本 {mid} 沒有進包，這一種不寫 map', doc=DOC_SITES))
                e.pop('map', None)
            cell = t['staff_cell']
            if cell == '照括號':
                if paren:
                    e['staff'] = paren
                else:
                    unresolved.append(unres('facility_type', kind, 'field-mismatch', t['line'], cell, '顧店的稱呼寫「照括號」，但這一種後面沒有括號', doc=DOC_SITES))
            else:
                e['staff'] = cell
            sources.append({'kind': 'facility_type', 'id': kind, 'field': 'map／staff', 'doc': DOC_SITES, 'section': '17.5 範本', 'line': t['line']})
    h = section(hs, '16.6')
    if h is None:
        unresolved.append(unres('facility_type', '*', 'field-mismatch', 0, '', '找不到 SITES 16.6 節', doc=DOC_SITES))
        return edits
    for t in md.tables(doc_sites, h.line, h.end, hs):
        hd = [bare(c) for c in t.header]
        if not (hd[:4] == ['種類', 'id', 'time', 'weekday']):
            continue
        for r in t.rows:
            if not r.ok:
                unresolved.append(unres('facility_type', None, 'field-mismatch', r.line, '', '欄數和表頭不同', doc=DOC_SITES))
                continue
            kind = (ticks(r.cells[1]) or [None])[0]
            tcell = bare(r.cells[2])
            if kind is None:
                unresolved.append(unres('facility_type', None, 'field-mismatch', r.line, r.cells[1], '找不到種類 id', doc=DOC_SITES))
                continue
            if tcell in ('—', '-', ''):
                continue   # 沒有時段：不寫 hours（全天）
            hours = {'time': [x.strip() for x in re.split(r'[,，、]', tcell) if x.strip()]}
            wcell = bare(r.cells[3])
            if wcell not in ('—', '-', ''):
                ws = [x.strip() for x in re.split(r'[,，、]', wcell) if x.strip()]
                if not all(re.fullmatch(r'\d', x) for x in ws):
                    unresolved.append(unres('facility_type', kind, 'field-mismatch', r.line, wcell, 'weekday 要是逗號分開的整數', doc=DOC_SITES))
                    continue
                hours['weekday'] = [int(x) for x in ws]
            edits.setdefault(kind, {})['hours'] = hours
            sources.append({'kind': 'facility_type', 'id': kind, 'field': 'hours', 'doc': DOC_SITES, 'section': '16.6 營業時間', 'line': r.line})
    return edits


def apply_edits(entries: list, edits: dict, kind: str, unresolved: list, line_of=lambda e: 0) -> int:
    """逐種類（逐筆）改；過不了欄位表的那一筆還原、記 unresolved。回改了幾筆。"""
    table = schema.load_schema(kind)
    by = {e['id']: e for e in entries}
    n = 0
    for k, ed in edits.items():
        e = by.get(k)
        if e is None:
            unresolved.append(unres(kind, k, 'ref-missing', 0, k, f'out/{kind}.json 沒有這一筆', doc=DOC_SITES))
            continue
        trial = copy.deepcopy(e)
        trial.update(ed)
        probs = schema.check_entry(table, trial)
        if probs:
            unresolved.append(unres(kind, k, 'schema', 0, json.dumps(ed, ensure_ascii=False), f'欄位表不過：{probs}', doc=DOC_SITES))
            continue
        e.update(ed)
        n += 1
    return n


# ---- 街區的 open、map: false ----

def block_edits(doc_sites, hs, doc_lay, hs_lay, blocks: dict, unresolved, sources):
    """{ (街區, 標記): { open? , map? } }"""
    edits: dict = {}
    h = section(hs, '16.6')
    for t in md.tables(doc_sites, h.line, h.end, hs) if h else []:
        hd = [bare(c) for c in t.header]
        if not (hd[:5] == ['街區', '標記', '名字', '種類', 'open']):
            continue
        for r in t.rows:
            if not r.ok:
                unresolved.append(unres('block', None, 'field-mismatch', r.line, '', '欄數和表頭不同', doc=DOC_SITES))
                continue
            b, m, ty = (ticks(r.cells[0]) or [None])[0], bare(r.cells[1]), (ticks(r.cells[3]) or [None])[0]
            f = (blocks.get(b) or {}).get('facilities', {}).get(m)
            if f is None:
                unresolved.append(unres('block', b, 'ref-missing', r.line, f'{b} {m}', '街區或標記對不到', doc=DOC_SITES))
                continue
            if f.get('type') != ty:
                unresolved.append(unres('block', b, 'field-mismatch', r.line, f'{b} {m}', f'表的種類 {ty} 和那一間的 type {f.get("type")} 不同，不寫 open', doc=DOC_SITES))
                continue
            ocell = bare(r.cells[4])
            if ocell == '{}':
                op = {}
            else:
                op = {}
                ok = True
                for part in re.split(r';', ocell):
                    pm = re.match(r'^\s*(time|weekday)\s*:\s*(.+?)\s*$', part)
                    if not pm:
                        ok = False
                        break
                    vals = [x.strip() for x in re.split(r'[,，、]', pm.group(2)) if x.strip()]
                    op[pm.group(1)] = vals if pm.group(1) == 'time' else [int(x) if x.isdigit() else x for x in vals]
                if not ok or not op:
                    unresolved.append(unres('block', b, 'field-mismatch', r.line, ocell, 'open 要寫 `{}` 或 time: …', doc=DOC_SITES))
                    continue
            edits.setdefault((b, m), {})['open'] = op
            sources.append({'kind': 'block', 'id': f'{b}/{m}', 'field': 'open', 'doc': DOC_SITES, 'section': '16.6 營業時間（個別的店）', 'line': r.line})
    h3 = section(hs_lay, '3')
    for t in md.tables(doc_lay, h3.line, h3.end, hs_lay) if h3 else []:
        hd = [bare(c) for c in t.header]
        if not (hd[:4] == ['街區', '標記', '名字', '為什麼']):
            continue
        for r in t.rows:
            if not r.ok:
                unresolved.append(unres('block', None, 'field-mismatch', r.line, '', '欄數和表頭不同'))
                continue
            b, m = (ticks(r.cells[0]) or [None])[0], bare(r.cells[1])
            f = (blocks.get(b) or {}).get('facilities', {}).get(m)
            if f is None:
                unresolved.append(unres('block', b, 'ref-missing', r.line, f'{b} {m}', '街區或標記對不到'))
                continue
            nm = bare(r.cells[2])
            if nm != f.get('name'):
                unresolved.append(unres('block', b, 'field-mismatch', r.line, nm, f'名字和 block 資料的「{f.get("name")}」不同（照樣寫 map: false）', hold=False))
            edits.setdefault((b, m), {})['map'] = False
            sources.append({'kind': 'block', 'id': f'{b}/{m}', 'field': 'map', 'doc': DOC_LAYOUTS, 'section': '3. 不開小地圖的店', 'line': r.line})
    return edits


def merge_block_edits(unresolved, *parts) -> dict:
    """好幾份 { (街區, 標記): {…} } 合起來；同一間的 map 被兩處寫（例：第 3 節 false 又被第 4 節指到）時都不寫、記 unresolved（hold）。"""
    out: dict = {}
    clash = set()
    for part in parts:
        for k, ed in part.items():
            cur = out.setdefault(k, {})
            if 'map' in ed and 'map' in cur:
                clash.add(k)
            cur.update(ed)
    for k in sorted(clash):
        out.pop(k, None)
        unresolved.append(unres('block', k[0], 'field-mismatch', 0, f'{k[0]} {k[1]}', 'map 被寫了兩次（第 3、4、5 節重複），這一間都不寫'))
    return out


def apply_block_edits(blocks: list, edits: dict, unresolved) -> dict:
    table = schema.load_schema('block')
    by = {b['id']: b for b in blocks}
    n = {'open': 0, 'nomap': 0, 'named': 0, 'landmark': 0}
    for (b, m), ed in edits.items():
        e = by[b]
        trial = copy.deepcopy(e)
        trial['facilities'][m].update(ed)
        probs = schema.check_entry(table, trial)
        if probs:
            unresolved.append(unres('block', b, 'schema', 0, f'{m} {json.dumps(ed, ensure_ascii=False)}', f'欄位表不過：{probs}', doc=DOC_SITES))
            continue
        e['facilities'][m].update(ed)
        n['open'] += 'open' in ed
        mp = ed.get('map')
        n['nomap'] += mp is False
        n['named'] += isinstance(mp, str) and mp.startswith('map_fac_p_')
        n['landmark'] += mp in LANDMARK_MAPS.values()
    return n


# ---- 主程式 ----

def convert(root: str = ROOT, out: str = OUT) -> dict:
    doc_lay = md.load(os.path.join(root, DOC_LAYOUTS))
    hs_lay = md.headings(doc_lay)
    doc_sites = md.load(os.path.join(root, DOC_SITES))
    hs_sites = md.headings(doc_sites)
    unresolved: list = []
    sources: list = []

    tpl = sites_templates(doc_sites, hs_sites)
    tentries, tsrc = convert_templates(doc_lay, hs_lay, tpl, unresolved)
    made = {e['id'] for e in tentries}

    types, tysrc = pack.read_kind(out, 'facility_type')
    for e in types:   # 重跑：先把上一次寫的拿掉
        for k in ('hours', 'map', 'staff'):
            e.pop(k, None)
    t_edits = type_edits(doc_sites, hs_sites, tpl, made, unresolved, sources)
    apply_edits(types, t_edits, 'facility_type', unresolved)

    blocks, bsrc = pack.read_kind(out, 'block')
    own_maps = set(LANDMARK_MAPS.values())
    # 網內的區（district.net；sea_fixed.py 在最後寫）的街區不歸這支管：它的 open（網內的店不打烊，0ct）不拿掉，重跑之後和 build_all 的結果一樣
    net = {d['id'] for d in pack.read_kind(out, 'district')[0] if d.get('net') is True} if os.path.exists(os.path.join(out, 'district.json')) else set()
    for b in blocks:
        for f in (b.get('facilities') or {}).values():   # 重跑：先把上一次寫的拿掉
            if b.get('district') not in net:
                f.pop('open', None)
            mp = f.get('map')
            if mp is False or (isinstance(mp, str) and (mp.startswith('map_fac_p_') or mp in own_maps)):
                f.pop('map')
            if f.get('staff') is False:
                f.pop('staff')
    by_block = {b['id']: b for b in blocks}
    n_entries, n_src, n_edits = convert_named(doc_lay, hs_lay, sites_named(doc_sites, hs_sites), by_block, unresolved, sources)
    l_edits = convert_landmarks(doc_lay, hs_lay, by_block, made, unresolved, sources)
    b_edits = block_edits(doc_sites, hs_sites, doc_lay, hs_lay, by_block, unresolved, sources)
    b_edits = merge_block_edits(unresolved, b_edits, n_edits, l_edits)
    n = apply_block_edits(blocks, b_edits, unresolved)

    return {'templates': tentries, 'tsrc': tsrc, 'named': n_entries, 'nsrc': n_src, 'types': types, 'tysrc': tysrc, 'blocks': blocks, 'bsrc': bsrc,
            'unresolved': unresolved, 'sources': sources, 'n_open': n['open'], 'n_nomap': n['nomap'], 'n_named': n['named'], 'n_landmark': n['landmark']}


def _write_kind_keep(out: str, kind: str, entries: list, src: dict, note: dict):
    batch = dict(src.get('_batch') or {}) if isinstance(src.get('_batch'), dict) else {}
    batch['facility_rooms'] = note
    pack.write_kind(out, kind, entries, {k: v for k, v in src.items() if k != '_batch'}, batch)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='設施的小地圖：範本、種類的 map／staff／hours、那一間的 open、map: false')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    r = convert(out=a.out)
    note = {'tool': TOOL, 'unresolved': len(r['unresolved'])}

    smap, ssrc = pack.read_kind(a.out, 'special_map')
    new = {e['id']: e for e in r['templates'] + r['named']}
    smap = [new.pop(e['id'], e) for e in smap] + list(new.values())
    ssrc = dict(ssrc, **r['tsrc'], **r['nsrc'])
    _write_kind_keep(a.out, 'special_map', smap, ssrc, note)
    _write_kind_keep(a.out, 'facility_type', r['types'], r['tysrc'], note)
    _write_kind_keep(a.out, 'block', r['blocks'], r['bsrc'], note)

    batch = {'batch': '0r-5、0r-6', 'date': '2026-12-09', 'tool': TOOL, 'unresolved': len(r['unresolved'])}
    with open(os.path.join(a.out, 'facility_rooms.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': r['unresolved'], 'sources': r['sources']}, f, ensure_ascii=False, indent=2)
        f.write('\n')

    n_map = sum(1 for e in r['types'] if 'map' in e)
    n_staff = sum(1 for e in r['types'] if 'staff' in e)
    n_hours = sum(1 for e in r['types'] if 'hours' in e)
    print(f'facility_rooms：範本 {len(r["templates"])} 張、種類寫了 map {n_map} 種（staff {n_staff}）、hours {n_hours} 種、open {r["n_open"]} 間、map:false {r["n_nomap"]} 間、名店 {r["n_named"]} 間（{len(r["named"])} 張）、地標 {r["n_landmark"]} 間；unresolved {len(r["unresolved"])}')
    holds = [u for u in r['unresolved'] if u.get('hold')]
    for u in r['unresolved']:
        print(' ', ('HOLD ' if u.get('hold') else '') + json.dumps(u, ensure_ascii=False))
    return 1 if holds else 0


if __name__ == '__main__':
    sys.exit(main())
