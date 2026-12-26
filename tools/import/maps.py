#!/usr/bin/env python3
"""COMMISSION_MAPS → `special_map`（import-plan 第 5 節第 3 步，工單 IMP-3-slice-a）。

30 個模板（`## N. 名稱（`map_xxx`）`）、52 張圖。每一張圖由下面這些東西組成（COMMISSION_MAPS 第 1 節的記法、DATA 9.3 的欄位）：

  ```text 圍欄       左邊版面（layout）、右邊區塊（zones），一列一列
  區塊表            zone_names（字母→名字）
  入口表            E 標記：座標、名字、kind（「名字（`kind`）」）
  標記表            T D K G X S $ & ……：座標、名字
  遭遇點表          ①②…→ spots（`!1`…）：座標、配置（密／中／稀／一邊倒→dense／medium／sparse／one_sided）
  控制區表          C 標記：座標、範圍（區塊字母）、子網控制節點 `cn_…`、裝置
  **巡邏**          patrols
  **踩點揭開…**     scout
  **接到別張**      links

地圖層的欄位：id、name（標題的名稱）、kind（id 去掉 `map_`）、size、max_maps（「一個副本用 N 張」「最多串 N 張」）、fits（「適合：」的委託）、sheets。

**照原樣、不補**：
- 單張的模板（11 個加小辦公室）的圖 id 與名稱讀「**圖**：id `…`，名稱「…」」那一行（DOC-L-fields L3）；沒有或是（待補）就整個模板不進包。
- 入口的 `need` 讀入口表的 `need` 欄（L9 (b)）：第一個 `{…}` 照寫；JSON 裡有（待補）、或欄位是散文／`—；…（待補）` 的不寫（見 parse_need）。
- `district_weight` 的數字只有四個樣本（小辦公室、俱樂部、人偶館、女僕咖啡廳）有；其餘的模板不寫，每個模板記一行 unresolved。
- 控制區的 `devices`：只轉有樣本證明的詞（燈／燈光 light、音響 sound、門禁 door、攝影機 camera、保險櫃的電子鎖 safe_lock）；
  一個控制區的詞沒有全部對得上就整欄不寫，把沒對上的詞列進 unresolved。
- `fits`：委託的中文名對照 dict/commission_types.json；對不上的詞列進 unresolved，其餘照轉。
- 圖上的遭遇點場地效果（黑暗、人群）、`indoor`、`legend`、`sight`：文件沒有結構化的寫法，不寫。`dark`：只在任務區域（area）的圖寫，照標題段「光：黑（`dark`）／夜晚黑（`night`）」每一張圖寫 `dark: true`（IMP-30；引擎載入檢查要求 area.light 與圖的 dark 對得上）。

第二個入口 `convert_layouts()`（IMP-20）：讀 docs/content/LAYOUTS.md（DRAW-1 的正式版面；AU2），每一張圖重用同一個 `parse_sheet`。
  - 街區（`###` 標題帶 `b_` id）→ `map_<id>`，kind `block`；橋接區（`br_`）→ kind `bridge`；sheets 只有一張 `main`（AY6）。
  - 街區與橋接區版面上的 `%`（掃橋的閘門）寫 `legend: { '%': 'door' }`（0ff）：街上沒有鑰匙或控制面板，畫成上鎖的門整條路就斷了；「沒有憑證會被攔」是 enter_bridge 事件做的。
  - 街區與橋接區版面上的 `o`、`O`（攤位、貨箱、花台……）寫 `legend: { 'o': 'scenery', 'O': 'scenery' }`（fix-long T8；玩家回饋②）：街上的擺設看得到、走得過去，街上的戰鬥遮蔽本來就不讀它。
    只限這兩種：要地、任務區域、任務專用地圖、委託副本、設施的 `o`、`O` 是真的掩體與桌椅，照預設圖例擋路。圖例只寫這一張畫了的字元（`STREET_LEGEND`）。
  - 要地（`##` 標題帶 `st_` id）→ kind `site`、任務區域（`ar_`）→ kind `area`；每個帶 id 的 `###` 是一層（sheet id）。
  - 讀法容忍多出來的節：不是上面四種的 `##`／`###`（例：DRAW-2 的任務專用地圖）不轉，記進 `skipped`。
  - 街區與橋接區的入口表「通往」欄 → `exits`（`{ E 標記: { to, arrive } }`），以 LAYOUTS 為準（AY2）；通往還沒畫的街區（AY5）用佔位補對面的 `E`。
  - 網內的街區（0cr，LAYOUTS 第 49 節）：「通往」欄寫潛入的去處（`net_site`，`ns_` 開頭）的 `E` 是潛入的落點，不是出口：不寫進 `exits`、不記 unresolved（`is_landing`）。
  - 任務區域的 M、P、L 標記名字後面「（`kind`）」→ 標記的 `kind`；區域資料（encounters、traps、caches 的鍵）進 `area.partial.json`（AY7）。
  - 設施 F 名字後面的「（`kind`）」（例：`landmark`）→ 標記的 `kind`，名字不帶括號。
  - 橋接區的設施 F（BF2）和街區的一樣收進 `facilities`（鍵是橋接區 id）。
  - 交通站：F 的名字是「線名「站名」」→ `stop_markers()` 給 transit.py 填 `stops[].block`、`at`（AY8）。

用法：python3 -I tools/import/maps.py [--out DIR] [--doc COMMISSION_MAPS] [--layouts LAYOUTS]
  寫 special_map.json（COMMISSION_MAPS 的模板加 LAYOUTS 的圖）、block_exits.json、area.partial.json（IMP-20）
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md, pack, pending, schema  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DOC = 'docs/content/COMMISSION_MAPS.md'
TOOL = 'tools/import/maps.py'
BATCH = 3

NET_MAP_KINDS = ('subnet', 'maze', 'wreck', 'deep', 'evergleam')   # 引擎 core/grid/model.ts 的 NET_MAP_KINDS
NET_LEGEND = {'#': 'wall', '.': 'floor', 'E': 'entry', 'g': 'net_gate', 'a': 'net_archive', 'c': 'net_control', 'f': 'net_foe', 'p': 'net_person', 'w': 'net_alarm',
              'o': 'net_loop', 'm': 'net_puzzle', 'i': 'net_imprint', 'r': 'net_rest', 'b': 'net_safe', 'v': 'net_valve', 'x': 'net_bridge'}   # 引擎 core/grid/model.ts 的 NET_LEGEND
NET_CELL_CHARS = set('gacfpwmirbvx')   # NET_LEGEND 裡的格子字元（去掉 # . E，和 o：o 和現實的半掩體撞字，只有圖上畫了這些才算「用到網內的格子」）
COVER = {'密': 'dense', '中': 'medium', '稀': 'sparse', '一邊倒': 'one_sided'}
SAMPLE_DOCS = ('docs/systems/DATA.md', 'docs/content/COMMISSION_MAPS.md', 'docs/content/COMMISSION_TEMPLATES.md', 'docs/world/SITES.md')
_XY = re.compile(r'[（(]\s*(\d+)\s*,\s*(\d+)\s*[）)]')
_CIRCLED = '①②③④⑤⑥⑦⑧⑨'


def load_dict(name: str) -> dict:
    with open(os.path.join(HERE, 'dict', name + '.json'), encoding='utf-8') as f:
        return json.load(f)


# ---- 樣本（文件裡的完整 JSON）----

def _find_maps(v, out: dict) -> None:
    if isinstance(v, dict):
        if isinstance(v.get('id'), str) and v['id'].startswith('map_'):
            out.setdefault(v['id'], v)
        for x in v.values():
            _find_maps(x, out)
    elif isinstance(v, list):
        for x in v:
            _find_maps(x, out)


def samples(root: str = ROOT) -> dict[str, dict]:
    """文件裡所有 id 是 map_ 開頭的 JSON 物件（第一個遇到的）。{ map id: 物件 + _src }。"""
    out: dict[str, dict] = {}
    for rel in SAMPLE_DOCS:
        p = os.path.join(root, rel)
        if not os.path.exists(p):
            continue
        doc = md.load(p)
        for f in md.fences(doc):
            if f.value is None:
                continue
            found: dict = {}
            _find_maps(f.value, found)
            for k, v in found.items():
                if k not in out:
                    out[k] = {**v, '_src': {'doc': rel, 'line': f.line}}
    return out


# ---- 一張圖 ----

def _xy(s: str):
    m = _XY.search(s)
    return [int(m.group(1)), int(m.group(2))] if m else None


def _name_kind(cell: str):
    """「名字（`kind`）」→ (名字, kind)；沒有 `kind` 回 (全文, None)。"""
    c = md.strip_md(cell)
    m = re.match(r'^(.*?)\s*[（(]`([A-Za-z0-9_]+)`[）)]\s*$', c)
    return (m.group(1).strip(), m.group(2)) if m else (c, None)


def _split_blocks(doc: md.Doc, a: int, b: int):
    """a～b 行裡「粗體標籤」開頭的塊：{ 標籤: [(行號, 條列文字)] }。"""
    out: dict[str, list[tuple[int, str]]] = {}
    cur = None
    for i in range(a, b + 1):
        if doc.fenced[i - 1]:
            continue
        l = doc.lines[i - 1]
        m = re.match(r'^\*\*(.+?)\*\*\s*$', l)
        if m:
            cur = m.group(1)
            out.setdefault(cur, [])
            continue
        if cur and l.startswith('- '):
            out[cur].append((i, l[2:].strip()))
        elif l.startswith('#'):
            cur = None
    return out


_NEED_JSON = re.compile(r'`(\{.*?\})`')


def parse_need(cell: str):
    """入口表 `need` 欄（DOC-L-fields L9 (b)）→ (need 物件或 None, (class, 原因) 或 None)。

    - 整格是 `—`：沒有條件，need 不寫（沒有說明）。
    - 開頭是 `{...}`：照寫；JSON 裡有（待補）的值，整個 need 不寫（少一個 scouted 就變成沒條件，不能留一半）；
      JSON 之後的說明裡有（待補）（現有的鍵寫不出的條件），need 照寫，另記一行。
    - 「—；……」或其他散文開頭：這是文件還沒能寫成鍵的條件，need 不寫。
    """
    t = cell.strip()
    if t in ('—', '-', ''):
        return None, None
    m = _NEED_JSON.match(t)
    if m and t.startswith('`{'):
        raw = m.group(1)
        if pending.has_pending(raw) or '待補' in raw:
            return None, ('design-pending', '設計書待補：need 的 JSON 裡有（待補）的值（例：scouted 揭開哪一則情報），整個 need 不寫')
        try:
            v = json.loads(raw)
        except ValueError as e:
            return None, ('field-mismatch', f'need 的 JSON 讀不出來：{e}')
        tail = t[m.end():]
        if pending.has_pending(tail):
            return v, ('design-pending', '設計書待補：need 之外還有現有的鍵寫不出的條件（見原文說明）；JSON 部分照寫')
        return v, None
    return None, ('design-pending' if pending.has_pending(t) else 'need-prose-only',
                  '設計書待補：這個入口的條件現有的鍵寫不出（照原文標待補），need 不寫' if pending.has_pending(t) else 'need 是散文，不寫')


_BLOCKING = set('#%')


def stuck_links(sh: dict) -> list[tuple[int, int]]:
    """連接格的四個鄰格裡沒有一格是「走得上去、又不是連接格」的（v0.1.7 F6）：落在那裡的人每走一步都換圖。上鎖的門不算走得上去。"""
    rows = sh.get('layout') or []
    ats = {tuple(p) for l in sh.get('links') or [] for p in l['at']}

    def free(x: int, y: int) -> bool:
        return 0 <= y < len(rows) and 0 <= x < len(rows[y]) and rows[y][x] not in _BLOCKING and (x, y) not in ats

    return [(x, y) for x, y in sorted(ats) if not any(free(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))]


def parse_sheet(doc: md.Doc, hs: list, a: int, b: int, width: int, unresolved: list, map_id: str, sheet_hint: str) -> dict | None:
    """a～b 是這一張圖的範圍（標題之後到下一個標題之前）。回 sheet 的欄位（沒有 id、name）或 None（版面讀不出來）。"""
    def bad(cls, line, text, reason, hold=True):
        unresolved.append({'kind': 'special_map', 'id': map_id, 'class': cls, 'hold': hold, 'line': line, 'text': text, 'reason': f'{sheet_hint}：{reason}'})

    fences = [f for f in md.fences(doc, a, b) if f.lang == 'text']
    if not fences:
        bad('field-mismatch', a, '', '找不到 ```text 版面')
        return None
    f = fences[0]
    layout, zones = [], []
    for i in range(f.line + 2, f.end):   # f.line 是圍欄線、f.line + 1 是欄號的尺
        l = doc.lines[i - 1]
        m = re.match(r'^\s*(\d+) (.*)$', l)
        if not m:
            continue
        rest = m.group(2)
        if len(rest) < 2 * width + 3:
            bad('field-mismatch', i, l, f'這一列的長度 {len(rest)} 不是 {2 * width + 3}（左邊版面 {width} 格、3 格空白、右邊區塊 {width} 格）')
            return None
        layout.append(rest[:width])
        zones.append(rest[width + 3:width + 3 + width])
    if not layout:
        bad('field-mismatch', f.line, '', '版面是空的')
        return None
    height = len(layout)
    sh: dict = {'size': [width, height], 'layout': layout, 'zones': zones}
    tables = md.tables(doc, a, b, hs)
    by = {t.header[0]: t for t in tables if t.header}
    # 區塊
    zn: dict[str, str] = {}
    for r in (by['區塊'].rows if '區塊' in by else []):
        if r.ok and re.match(r'^[a-z]$', r.cells[0]):
            zn[r.cells[0]] = md.strip_md(r.cells[1])
    if zn:
        sh['zone_names'] = zn
    cells: list[dict] = []

    def at_of(r, col=1):
        p = _xy(r.cells[col])
        if p is None:
            bad('field-mismatch', r.line, r.cells[col], '座標讀不出來')
        return p

    def check_mark(p, cid, line):
        ch = layout[p[1]][p[0]] if 0 <= p[1] < height and 0 <= p[0] < width else None
        want = re.match(r'^([A-Za-z$&])', cid).group(1)
        if ch != want:
            bad('field-mismatch', line, cid, f'{cid} 的座標 {tuple(p)} 在版面上是「{ch}」，不是「{want}」')

    for r in (by['入口'].rows if '入口' in by else []):
        if not r.ok:
            continue
        p = at_of(r)
        if p is None:
            continue
        name, kind = _name_kind(r.cells[2])
        c: dict = {'id': r.cells[0], 'at': p, 'mark': 'E'}
        if kind is None:
            bad('field-mismatch', r.line, r.cells[2], f'{r.cells[0]} 的種類欄沒有「（`kind`）」')
        else:
            c['kind'] = kind
        c['name'] = name
        check_mark(p, r.cells[0], r.line)
        ncol = next((k for k in r.by if 'need' in k), None)
        if ncol is not None:
            need, why = parse_need(r.by[ncol])
            if need is not None:
                c['need'] = need
            if why:
                bad(why[0], r.line, r.cells[0], f'{r.cells[0]} 的 need：{why[1]}', hold=False)
        cells.append(c)
    for r in (by['標記'].rows if '標記' in by else []):
        if not r.ok:
            continue
        p = at_of(r)
        if p is None:
            continue
        cid = r.cells[0]
        cells.append({'id': cid, 'at': p, 'mark': re.match(r'^([A-Za-z$&])', cid).group(1), 'name': md.strip_md(r.cells[3])})
        check_mark(p, cid, r.line)
    controls: list[dict] = []
    D_DEV = DEV
    for r in (by['控制區'].rows if '控制區' in by else []):
        if not r.ok:
            continue
        p = at_of(r)
        if p is None:
            continue
        zl = re.findall(r'(?:^|、)\s*([a-z])\s', r.cells[2] + ' ')
        zone_here = zones[p[1]][p[0]] if 0 <= p[1] < height and 0 <= p[0] < width else ''
        zname = re.sub(r'（.*?）', '', zn.get(zone_here, '')).strip()
        cells.append({'id': r.cells[0], 'at': p, 'mark': 'C', 'name': f'{zname}的控制面板' if zname else '控制面板'})
        check_mark(p, r.cells[0], r.line)
        ctl: dict = {'id': r.cells[0], 'at': p, 'zones': zl}
        m = re.match(r'^`(cn_[A-Za-z0-9_]+)`\s*[：:]?\s*(.*)$', md.strip_md(r.cells[3]))
        if m:
            ctl['node'] = m.group(1)
            words = [w.strip() for w in re.split(r'、', re.sub(r'（.*?）', '', m.group(2))) if w.strip()]
            miss = [w for w in words if w not in D_DEV]
            if words and not miss:
                ctl['devices'] = [D_DEV[w] for w in words]
            elif miss:
                bad('dict-miss', r.line, '、'.join(miss), f'{r.cells[0]} 的裝置詞沒有代碼（{ "、".join(miss) }），這個控制區不寫 devices', hold=False)
        else:
            bad('field-mismatch', r.line, r.cells[3], f'{r.cells[0]} 的「對應的子網控制節點」讀不出 `cn_…`')
        controls.append(ctl)
    # 標記的屬性（X1）：「標記的屬性…`$1`～`$3` 寫 `rogue_spot: true`，`$4` 寫 `colony_rest: true`」→ 那幾格多一個鍵（DATA 第 10 節「標記的慣例」）
    for bl in md.bullets(doc, a, b):
        if not bl.text.startswith('標記的屬性'):
            continue
        for m in re.finditer(r'`([A-Za-z$&]\d+)`(?:～`([A-Za-z$&]\d+)`)?\s*寫\s*`([a-z_]+)\s*:\s*([^`]+?)`', bl.text):
            first, last, key, raw = m.groups()
            try:
                val = json.loads(raw)
            except ValueError:
                bad('field-mismatch', bl.line, m.group(0), f'標記屬性 {key} 的值讀不出來', hold=False)
                continue
            ids = [first]
            if last:
                pa, pb = re.match(r'^(\D+)(\d+)$', first), re.match(r'^(\D+)(\d+)$', last)
                if not (pa and pb and pa.group(1) == pb.group(1)):
                    bad('field-mismatch', bl.line, m.group(0), '標記屬性的範圍頭尾字元不同', hold=False)
                    continue
                ids = [f'{pa.group(1)}{n}' for n in range(int(pa.group(2)), int(pb.group(2)) + 1)]
            for cid in ids:
                c = next((x for x in cells if x['id'] == cid), None)
                if c is None:
                    bad('field-mismatch', bl.line, cid, f'標記屬性指到 {cid}，圖上沒有這一格', hold=False)
                else:
                    c[key] = val
    if cells:
        sh['cells'] = cells
    spots: list[dict] = []
    for r in (by['遭遇點'].rows if '遭遇點' in by else []):
        if not r.ok:
            continue
        p = at_of(r)
        if p is None:
            continue
        n = _CIRCLED.find(r.cells[0].strip()[:1]) + 1
        if n <= 0:
            bad('field-mismatch', r.line, r.cells[0], '遭遇點的編號不是 ①～⑨')
            continue
        s: dict = {'id': f'!{n}', 'at': p}
        cv = COVER.get(r.cells[2].strip())
        if cv:
            s['cover'] = cv
        else:
            bad('dict-miss', r.line, r.cells[2], f'配置「{r.cells[2]}」不是 密／中／稀／一邊倒')
        ch = layout[p[1]][p[0]] if 0 <= p[1] < height and 0 <= p[0] < width else None
        if ch != str(n):
            bad('field-mismatch', r.line, r.cells[0], f'遭遇點 {r.cells[0]} 的座標在版面上是「{ch}」，不是「{n}」')
        spots.append(s)
    if spots:
        sh['spots'] = spots
    if controls:
        sh['controls'] = controls
    blocks = _split_blocks(doc, a, b)
    # 巡邏
    patrols = []
    for ln, t in blocks.get('巡邏', []):
        m = re.match(r'^(G\d+)\s*[：:]\s*(.+?)(?:。|$)', t)
        if not m:
            bad('field-mismatch', ln, t, '巡邏條列讀不出「G#：區塊 → 區塊」', hold=False)
            continue
        route = [x.strip()[:1] for x in re.split(r'→', m.group(2).split('。')[0]) if x.strip()]
        if not all(re.match(r'^[a-z]$', x) for x in route):
            bad('field-mismatch', ln, t, '巡邏的路線不是區塊字母開頭', hold=False)
            continue
        patrols.append({'guard': m.group(1), 'route': route})
    if patrols:
        sh['patrols'] = patrols
    # 連接
    links = []
    for ln, t in blocks.get('接到別張', []):
        m = re.match(r'^(.*?)→\s*`([a-z0-9_]+)`', t)
        if not m:
            continue   # 沒有「→ `別張`」的是說明文字（同一張圖裡的樓梯、光線……）
        pts = [[int(x), int(y)] for x, y in re.findall(r'\(\s*(\d+)\s*,\s*(\d+)\s*\)', m.group(1))]
        if not pts:
            bad('field-mismatch', ln, t, '連接的座標讀不出來', hold=False)
            continue
        links.append({'at': pts, 'to': m.group(2)})
    if links:
        sh['links'] = links
        for x, y in stuck_links(sh):
            bad('stair-stuck', a, f'({x},{y})', '樓梯（或電梯、相通的門）的鄰格全是別的連接格：站在上面只能換圖，走不進這一張', hold=False)
    # 踩點
    scout = []
    for ln, t in blocks.get('踩點揭開的東西在圖上的位置', []):
        m = re.match(r'^(路|詞條|守備|目標|雇主|蕾絲|階段)｜(.*)$', t)
        if not m:
            continue   # 沒有「類｜」的是說明文字
        word, rest = m.group(1), m.group(2).split('：')[0]
        ats = re.findall(r'`([A-Z$&]\d+)`', rest)
        ats += re.findall(r'區塊\s*([a-z])', rest)
        ats += [f'!{_CIRCLED.find(ch) + 1}' for ch in re.findall(r'[①-⑨]', rest)]
        if not ats:
            bad('field-mismatch', ln, t, '踩點的位置讀不出標記或區塊', hold=False)
            continue
        for a_ in ats:
            scout.append({'reveal': word, 'at': a_})
    if scout:
        sh['scout'] = scout
    return sh


DEV = {'燈': 'light', '燈光': 'light', '音響': 'sound', '門禁': 'door', '攝影機': 'camera', '保險櫃的電子鎖': 'safe_lock'}


def fits_from_templates(root: str = ROOT) -> dict:
    """COMMISSION_TEMPLATES 的類型標題「### 挖角／綁架（`ct_type_poach`）」→ { 挖角: poach, 綁架: poach }（L4 之後文件與 fits 的詞一致）。"""
    p = os.path.join(root, 'docs', 'content', 'COMMISSION_TEMPLATES.md')
    if not os.path.exists(p):
        return {}
    out: dict[str, str] = {}
    for h in md.headings(md.load(p)):
        if h.level == 3 and h.id and h.id.startswith('ct_type_'):
            code = h.id[len('ct_type_'):]
            for w in re.split(r'[／/]', re.sub(r'[（(].*?[）)]', '', h.title)):
                if w.strip():
                    out[w.strip()] = code
    return out


# ---- 一個模板 ----

def convert(doc_path: str | None = None) -> dict:
    D = load_dict('commission_types')
    doc = md.load(doc_path or os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    D = {**D, 'fits': {**D['fits'], **fits_from_templates()}}
    samp = samples()
    entries: list[dict] = []
    src: dict = {}
    unresolved: list[dict] = []
    skipped: dict = {}
    doc_ids: list[str] = []
    sec2 = [h for h in hs if h.level == 2 and h.id and h.id.startswith('map_')]
    for h in sec2:
        mid = h.id
        doc_ids.append(mid)
        title = re.sub(r'^\d+\.\s*', '', h.title)
        intro_line = next((l for _, l in doc.span(h.line + 1, h.end) if l.strip()), '')
        intro = re.sub(r'^模板見.*?。', '', intro_line)

        def bad(cls, line, text, reason, hold=True, _mid=mid):
            unresolved.append({'kind': 'special_map', 'id': _mid, 'class': cls, 'hold': hold, 'line': line, 'text': text, 'reason': reason})

        m = re.match(r'^(\d+)×(\d+)，(一個副本用|最多串)\s*(\d+)\s*張', intro)
        if not m:
            bad('field-mismatch', h.line + 2, intro[:60], '開頭一句讀不出「W×H，一個副本用／最多串 N 張」')
            continue
        W, H, maxm = int(m.group(1)), int(m.group(2)), int(m.group(4))
        fits: list[str] = []
        # 地圖種類（X2）：文件寫「引擎讀的地圖種類是 `subnet`」就照寫；沒寫取 id 去掉 map_
        km = re.search(r'引擎讀的地圖種類是\s*`([a-z_]+)`', intro_line)
        kind_doc = km.group(1) if km else None
        is_net = kind_doc in NET_MAP_KINDS
        fm = re.search(r'適合：(.*?)。', intro)
        if fm and (is_net or fm.group(1).strip() in ('（不配委託）', '不配委託')):
            pass   # 網內地圖、不配委託的圖沒有 fits
        elif fm:
            for w in re.split(r'[、，]', fm.group(1)):
                w0 = re.sub(r'[（(].*?[）)]', '', w).strip()
                code = D['fits'].get(w0)
                if code is None:   # 「護送的起點」「護送的終點」：委託名＋「的…」（哪一段用得上），委託名照轉
                    code = next((v for k, v in D['fits'].items() if w0.startswith(k + '的')), None)
                if code is None:
                    bad('dict-miss', h.line + 2, w.strip(), f'「適合」的詞「{w0}」不在 dict/commission_types.json 的 fits，這個詞不寫進 fits', hold=False)
                elif code not in fits:
                    fits.append(code)
        else:
            bad('field-mismatch', h.line + 2, intro[:60], '開頭一段沒有「適合：…。」', hold=False)
        # 圖：直接在 ## 底下（單張）或 ### 底下
        subs = [x for x in hs if x.level == 3 and h.line < x.line <= h.end]
        sheets: list[dict] = []
        s_ok = True
        if subs:
            for k, sb in enumerate(subs):
                end = subs[k + 1].line - 1 if k + 1 < len(subs) else h.end
                if not (sb.id and re.match(r'^[a-z0-9_]+$', sb.id)):
                    bad('field-mismatch', sb.line, sb.text, '圖的標題沒有「（`id`）」')
                    s_ok = False
                    continue
                shd = parse_sheet(doc, hs, sb.line + 1, end, W, unresolved, mid, f'{title}／{sb.title}')
                if shd is None:
                    s_ok = False
                    continue
                name = re.sub(r'^\d+\.\d+\s*', '', sb.title)
                sheets.append({'id': sb.id, 'name': name, **shd})
        else:
            shd = parse_sheet(doc, hs, h.line + 1, h.end, W, unresolved, mid, title)
            if shd is None:
                s_ok = False
            else:
                idm = next((re.match(r'^\*\*圖\*\*：id\s*`([a-z0-9_]+)`，名稱「(.+?)」', l) for _, l in doc.span(h.line + 1, h.end) if l.startswith('**圖**')), None)
                if idm:
                    sheets.append({'id': idm.group(1), 'name': idm.group(2), **shd})
                else:
                    bad('design-pending', h.line, title, '設計書待補：單張的模板沒有「**圖**：id `…`，名稱「…」」那一行（或是（待補））；這個模板不進包')
                    s_ok = False
        if not s_ok or not sheets:
            continue
        for sh_ in sheets:
            if sh_['size'] != [W, H]:
                bad('field-mismatch', h.line, f'{sh_["id"]} {sh_["size"]}', f'這一張的版面大小 {sh_["size"]} 和模板開頭寫的 {W}×{H} 不同')
        if len(sheets) > maxm:
            bad('field-mismatch', h.line, intro[:40], f'圖有 {len(sheets)} 張，超過「最多 {maxm} 張」')
        sm = samp.get(mid)
        e: dict = {'id': mid, 'name': title, 'kind': kind_doc or mid[len('map_'):], 'size': [W, H], 'max_maps': maxm}
        dw = (sm or {}).get('district_weight') if sm else None
        if isinstance(dw, dict):
            e['district_weight'] = dw
        elif not is_net:   # 網內地圖沒有 district_weight（那是街區抽副本用的）
            bad('no-weight', h.line, mid, 'district_weight 的數字文件沒有（SITES 12.4 只有「權重高的在前」的順序）；不寫', hold=False)
        if fits:
            e['fits'] = fits
        # 0ij-B：網內地圖（手畫的固定子網）用到網內的格子字元（閘門 g、遭遇 f、檔案庫 a、人 p…）要帶整張 NET_LEGEND（沒帶載入時報「圖例沒有的字元」）；
        # 沒有用到網內字元的圖（群落、渡口，只有 # . E $）不寫圖例
        if is_net:
            for sh_ in sheets:
                if {ch for row in sh_['layout'] for ch in row} & NET_CELL_CHARS:
                    sh_['legend'] = dict(NET_LEGEND)   # 引擎要求整張 NET_LEGEND 都帶（gen.ts：圖例要帶 NET_LEGEND）
        e['sheets'] = sheets
        entries.append(e)
        src[mid] = {'doc': DOC, 'section': f'{h.text}', 'line': h.line}
    return {'entries': entries, 'src': src, 'unresolved': unresolved, 'skipped': skipped, 'doc_ids': doc_ids}


# ---- LAYOUTS（正式版面；IMP-20）----

LAYOUTS = 'docs/content/LAYOUTS.md'
# 街區與橋接區的圖例裡和預設不同的字元（引擎 core/grid/model.ts 的 CELL_TRAITS）。`%` 是掃橋的閘門（0ff），`o`、`O` 是街上的擺設：看得到、走得過去（fix-long T8）
STREET_LEGEND = {'%': 'door', 'o': 'scenery', 'O': 'scenery'}
PREFIX_KIND = (('br_', 'bridge'), ('b_', 'block'), ('st_', 'site'), ('ar_', 'area'))   # br_ 要比 b_ 先比
_RULER = re.compile(r'^\s+(\d+)\s{3}(\d+)\s*$')
KINDED_MARKS = ('M', 'P', 'L', 'F')   # 名字後面的「（`kind`）」要拆成標記的 kind（M／P／L 對區域資料的鍵；F 例：landmark）
_AREA_HEAD = re.compile(r'^(?P<district>[^（(｜]+)(?:[（(](?P<where>[^）)]*)[）)])?')


def _prefix_kind(i: str | None):
    return next((k for pre, k in PREFIX_KIND if i and i.startswith(pre)), None)


def _ruler_width(doc: md.Doc, a: int, b: int):
    """a～b 裡第一個 ```text 圍欄的尺（「   0123456789012   0123456789012」）→ 一邊的格數。"""
    f = next((x for x in md.fences(doc, a, b) if x.lang == 'text'), None)
    if f is None or f.line >= len(doc.lines):
        return None
    m = _RULER.match(doc.lines[f.line])
    return len(m.group(1)) if m and len(m.group(1)) == len(m.group(2)) else None


def _entry_targets(doc: md.Doc, hs: list, a: int, b: int) -> list:
    """入口表的每一列 → (E 的 id, 「通往／走它要什麼」欄的原文, 行號)。"""
    by = {t.header[0]: t for t in md.tables(doc, a, b, hs) if t.header}
    out = []
    for r in (by['入口'].rows if '入口' in by else []):
        if r.ok and len(r.cells) >= 4:
            out.append((r.cells[0], r.cells[3], r.line))
    return out


def _link_id(cell: str):
    m = re.match(r'^`([a-z0-9_]+)`$', cell.strip())
    return m.group(1) if m else None


LANDING_PREFIX = 'ns_'   # 0cr：潛入的去處（net_site）的 id 前綴


def is_landing(cell: str) -> bool:
    """入口表「通往」欄是潛入的去處（`ns_…`）：網內街區的落點（0cr；LAYOUTS 1.2 節、第 49 節）。人從潛入的清單落在這一格，離開是登出，所以不是出口。"""
    to = _link_id(cell)
    return bool(to and to.startswith(LANDING_PREFIX))


def _kind_marks(sh: dict, unresolved: list, map_id: str, hint: str) -> None:
    """F、M、P、L 標記的名字「名字（`kind`）」→ 名字、kind。沒有括號的不動；其他標記名字裡有反引號的記一行（不改）。"""
    for c in sh.get('cells', []):
        if c['mark'] in KINDED_MARKS:
            name, kind = _name_kind(c['name'])
            if kind is None:   # 「名字（說明，`kind`）」→ 名字（說明）、kind
                m = re.match(r'^(.*?)[（(](.*?)[，,]\s*`([A-Za-z0-9_]+)`[）)]\s*$', c['name'])
                if m:
                    name, kind = f'{m.group(1)}（{m.group(2)}）', m.group(3)
            if kind:
                c['name'] = name
                c['kind'] = kind
        elif c['mark'] != 'E' and '`' in c['name']:
            unresolved.append({'kind': 'special_map', 'id': map_id, 'class': 'ambiguous', 'hold': False, 'line': 0, 'text': c['name'],
                               'reason': f'{hint}：{c["id"]} 的名字帶反引號（「（`kind`）」只拆 F、M、P、L），名字原樣留著'})


def _area_info(doc: md.Doc, h, sheets: list, dist: dict, unresolved: list) -> dict:
    """任務區域的標題下第一段「區（哪裡）｜N 層｜光：…（`dark`）｜刷新：…（`never`…）｜…」＋M、P、L 的 kind → area.partial 的一筆（AY7）。"""
    head = next((l for _, l in doc.span(h.line + 1, h.end) if l.strip()), '')
    name = re.sub(r'^\d+\.\s*', '', h.title)
    e: dict = {'id': h.id, 'name': name}
    st: dict = {}
    m = _AREA_HEAD.match(head)
    d = dist.get(m.group('district').strip(), {}).get('id') if m else None
    if d:
        e['district'] = d
    else:
        st['district'] = f'標題段的區名「{m.group("district").strip() if m else head[:12]}」查不到區 id'
    e['map'] = f'map_{h.id}'
    lm = re.search(r'光：[^｜（(]*[（(]`(dark|lit|night)`', head)
    if lm:
        e['light'] = lm.group(1)
    else:
        st['light'] = '標題段讀不出「光：…（`dark`／`lit`／`night`）」'
    rm = re.search(r'刷新：[^｜（(]*[（(]`(never|leave|days|week|state|regen)`', head)
    if rm:
        e['refresh'] = {'mode': rm.group(1)}
        if (dm := re.search(r'`days:\s*(\d+)`', head)):    # 「`days: 28`」「`days: 1`」（SITES 11 的 refresh.days，IMP-24 BJ3）
            e['refresh']['days'] = int(dm.group(1))
    else:
        st['refresh'] = '標題段讀不出「刷新：…（`never`／`leave`…）」'
    keys: dict[str, dict] = {'encounters': {}, 'traps': {}, 'caches': {}}
    for sh in sheets:
        for c in sh.get('cells', []):
            tgt = {'M': 'encounters', 'P': 'traps', 'L': 'caches'}.get(c['mark'])
            if tgt:
                if c.get('kind'):
                    keys[tgt].setdefault(c['kind'], {})
                else:
                    st[f'{c["id"]}'] = f'{sh["id"]} 的 {c["id"]}（{c["name"]}）名字後面沒有「（`kind`）」'
    for k, v in keys.items():
        if v:
            e[k] = v
    e['_state'] = {**st,
                   'grade': 'SITES 11 與 LAYOUTS 都沒寫這個區域的等級（`grade` 必填）',
                   'encounters.<k>.foes': 'M 的鍵只有名字，敵人沒寫（`foes` 必填；SITES 11、ENEMY_ROSTER 沒有對得上這兩個區域的敵人，不猜）',
                   'traps.<k>.fail': 'P 的鍵只有名字，後果沒寫（`fail` 必填）',
                   'caches.<k>.give': 'L 的鍵只有名字，裡面的東西沒寫（`give` 或 `table` 必填）',
                   }
    e['_src'] = {'doc': LAYOUTS, 'section': h.text, 'line': h.line}
    return e


_BATTLE_LINE = re.compile(r'^\s*[-*]\s*\*\*戰鬥\*\*[^`]*`battle:\s*(\{.*?\})`')


def _battle_of(doc: md.Doc, a: int, b: int, mid: str, unresolved: list):
    """一節裡的「- **戰鬥**…`battle: { cover: "medium" }`」那一行（BB2、LAYOUTS 1.1 約定的固定寫法）→ `battle` 物件；沒有回 None。

    物件寫成 JS 風格（鍵不加引號）；只認 `cover`（字串或 { ally, foe }）與 `field`。讀不懂記 unresolved（hold: False，只是不寫 battle）。
    """
    found = []
    for i, l in doc.span(a, b):
        if doc.fenced[i - 1]:
            continue
        m = _BATTLE_LINE.match(l)
        if m:
            found.append((i, m.group(1)))
    if not found:
        return None
    if len(found) > 1:
        unresolved.append({'kind': 'special_map', 'id': mid, 'class': 'ambiguous', 'hold': False, 'line': found[1][0], 'text': found[1][1],
                           'reason': '同一節有不只一行 `battle:`，只讀第一行'})
    line, raw = found[0]
    try:
        obj = json.loads(re.sub(r'([{,]\s*)([A-Za-z_]\w*)\s*:', r'\1"\2":', raw))
    except ValueError:
        obj = None
    if not isinstance(obj, dict) or not obj or not set(obj) <= {'cover', 'field'}:
        unresolved.append({'kind': 'special_map', 'id': mid, 'class': 'field-mismatch', 'hold': False, 'line': line, 'text': raw,
                           'reason': '`battle:` 後面不是 { cover?, field? } 的物件，這一筆不寫 battle'})
        return None
    return obj


def _quest_kind(doc: md.Doc, h):
    """### 標題下的第一段若寫「`map_<id>`（`kind: quest`）」→ 'quest'（DRAW-2、AZ1）；其他寫法回 None。"""
    for _, l in doc.span(h.line + 1, h.end):
        if l.startswith('```'):
            break
        m = re.search(r'`map_' + re.escape(h.id) + r'`（`kind:\s*(quest)`）', l)
        if m:
            return m.group(1)
    return None


def convert_layouts(doc_path: str | None = None, root: str = ROOT) -> dict:
    """LAYOUTS → special_map 的筆（街區、橋接區、要地、任務區域）、exits、區域資料的 partial、F 標記表。見檔頭。"""
    doc = md.load(doc_path or os.path.join(root, LAYOUTS))
    hs = md.headings(doc)
    dist = load_dict('districts')['districts']
    entries: list[dict] = []
    src: dict = {}
    unresolved: list[dict] = []
    skipped: dict = {}
    doc_ids: list[str] = []
    raw_exits: dict[str, dict] = {}   # 街區／橋接區 id → { kind, line, rows: [(E id, 通往, 行號)] }
    facilities: dict[str, list] = {}  # 街區或橋接區 id（BF2）→ [{ id, name, kind? }]
    areas: list[dict] = []
    quest_done: set[str] = set()
    parents = {h.line: next((p for p in reversed(hs) if p.level == 2 and p.line < h.line), None) for h in hs if h.level == 3}

    def bad(mid, cls, line, text, reason, hold=True):
        unresolved.append({'kind': 'special_map', 'id': mid, 'class': cls, 'hold': hold, 'line': line, 'text': text, 'reason': reason})

    def sheet_of(mid, sid, sname, a, b, hint):
        w = _ruler_width(doc, a, b)
        if w is None:
            bad(mid, 'field-mismatch', a, sid, f'{hint}：找不到版面的尺（欄號那一行）')
            return None
        sh = parse_sheet(doc, hs, a, b, w, unresolved, mid, hint)
        if sh is None:
            return None
        _kind_marks(sh, unresolved, mid, hint)
        return {'id': sid, 'name': sname, **sh}

    for h in hs:
        if h.level == 3 and h.id and (_prefix_kind(h.id) in ('block', 'bridge')) and parents.get(h.line) is not None and parents[h.line].id is None:
            kind = _prefix_kind(h.id)
            mid = f'map_{h.id}'
            doc_ids.append(mid)
            name = re.sub(r'^\d+\.\d+\s*', '', h.title)
            s = sheet_of(mid, 'main', name, h.line + 1, h.end, name)
            if s is None:
                continue
            # 0ff：街區與橋接區的 `%`（掃橋的閘門）不是鎖。街上沒有鑰匙、控制面板可以開 door_locked，畫成鎖就是整條路斷掉（冠冕門・南的中間一排 `%` 把兩個出口隔開）。
            # 「沒有憑證會被攔」是橋接區的 enter_bridge 事件做的（DISTRICTS 1.3 節、LAYOUTS 第 6 節開頭），版面只畫閘門，所以這一張圖的 `%` 照門（door）走得過去。
            # fix-long T8：同一張表把 `o`、`O` 指到街上的擺設（scenery）：大馬路中間的攤位、花台不再擋路。
            drawn = {ch for row in s['layout'] for ch in row}
            if (legend := {ch: kind_ for ch, kind_ in STREET_LEGEND.items() if ch in drawn}):
                s['legend'] = legend
            entries.append({'id': mid, 'name': name, 'kind': kind, 'size': s['size'], 'sheets': [s]})
            if (bt := _battle_of(doc, h.line + 1, h.end, mid, unresolved)):
                entries[-1]['battle'] = bt
            sec = parents[h.line]
            src[mid] = {'doc': LAYOUTS, 'section': f'{sec.text} / {h.text}', 'line': h.line}
            raw_exits[h.id] = {'kind': kind, 'line': h.line, 'section': f'{sec.text} / {h.text}', 'rows': _entry_targets(doc, hs, h.line + 1, h.end)}
            # IMP-23（BF2）：橋接區也收 F（外環公路的休息站「半途」、藍月汽車旅館…）；表的鍵是街區或橋接區的 id
            facilities[h.id] = [{k: c[k] for k in ('id', 'name', 'kind') if k in c} for c in s.get('cells', []) if c['mark'] == 'F']
        elif h.level == 3 and h.id and _prefix_kind(h.id) is None and parents.get(h.line) is not None and parents[h.line].id is None \
                and (qk := _quest_kind(doc, h)):
            # DRAW-2 的任務專用地圖（AZ1：kind `quest`；一張一份 special_map，圖 id 是 `map_<id>`；有 #### 的是多層，沒有的是單張 `main`）
            mid = f'map_{h.id}'
            doc_ids.append(mid)
            name = re.sub(r'^\d+\.\d+\s*', '', h.title)
            subs = [x for x in hs if x.level == 4 and h.line < x.line <= h.end and x.id]
            sheets, ok = [], True
            if subs:
                for x in subs:
                    s = sheet_of(mid, x.id, re.sub(r'^\d+\.\d+\.\d+\s*', '', x.title), x.line + 1, x.end, f'{name}／{x.title}')
                    if s is None:
                        ok = False
                    else:
                        sheets.append(s)
            else:
                s = sheet_of(mid, 'main', name, h.line + 1, h.end, name)
                ok = s is not None
                sheets = [s] if s else []
            quest_done.add(h.id)
            if not ok or not sheets:
                continue
            entries.append({'id': mid, 'name': name, 'kind': qk, 'size': sheets[0]['size'], 'sheets': sheets})
            if (bt := _battle_of(doc, h.line + 1, h.end, mid, unresolved)):
                entries[-1]['battle'] = bt
            src[mid] = {'doc': LAYOUTS, 'section': f'{parents[h.line].text} / {h.text}', 'line': h.line}
        elif h.level == 2 and h.id and _prefix_kind(h.id) in ('site', 'area'):
            kind = _prefix_kind(h.id)
            mid = f'map_{h.id}'
            doc_ids.append(mid)
            name = re.sub(r'^\d+\.\s*', '', h.title)
            subs = [x for x in hs if x.level == 3 and h.line < x.line <= h.end and x.id]
            sheets, ok = [], True
            for x in subs:
                s = sheet_of(mid, x.id, re.sub(r'^\d+\.\d+\s*', '', x.title), x.line + 1, x.end, f'{name}／{x.title}')
                if s is None:
                    ok = False
                else:
                    sheets.append(s)
            if not subs:
                bad(mid, 'field-mismatch', h.line, h.title, '底下沒有帶 id 的 ### 樓層')
                continue
            if not ok:
                continue
            entries.append({'id': mid, 'name': name, 'kind': kind, 'size': sheets[0]['size'], 'sheets': sheets})
            # battle 是整張地圖一份：各層各讀一次，不同層寫得不一樣就只取第一個、記 unresolved
            bts = [(x.id, bt) for x in subs if (bt := _battle_of(doc, x.line + 1, x.end, mid, unresolved))]
            if bts:
                entries[-1]['battle'] = bts[0][1]
                for xid, bt in bts[1:]:
                    if bt != bts[0][1]:
                        unresolved.append({'kind': 'special_map', 'id': mid, 'class': 'ambiguous', 'hold': False, 'line': h.line, 'text': xid,
                                           'reason': f'{xid} 層的 battle 和 {bts[0][0]} 層不同，整張地圖只有一份 battle，取 {bts[0][0]} 的'})
            src[mid] = {'doc': LAYOUTS, 'section': h.text, 'line': h.line}
            if kind == 'area':
                areas.append(_area_info(doc, h, sheets, dist, unresolved))
                # IMP-30：area 的 light 是 dark 或 night 時，每一張圖都要寫 dark: true（features/sites 的載入檢查；SITES 11「光線」），light 照標題段的「光：…」
                if areas[-1].get('light') in ('dark', 'night'):
                    for sh in sheets:
                        sh['dark'] = True
    # 不認得的 ##（DRAW-2 的任務專用地圖之類）：自己的 id（有的話）與底下帶 id 的 ### 整節記一筆，不轉；多出來的節不會讓讀法失敗
    for h in hs:
        if h.level == 2 and _prefix_kind(h.id) not in ('site', 'area'):
            subs = [x.id for x in hs if x.level == 3 and h.line < x.line <= h.end and x.id and x.id not in quest_done and (h.id or _prefix_kind(x.id) not in ('block', 'bridge'))]
            if subs or (h.id and h.id not in quest_done):
                skipped[h.title] = {'line': h.line, 'ids': ([h.id] if h.id else []) + subs,
                                    'reason': '本批不轉：這一節的圖 id 不是街區（b_）、橋接區（br_）、要地（st_）、任務區域（ar_）；'
                                              '多半是 DRAW-2 的任務專用地圖（`kind: quest`），等 LAYOUTS 定稿後另開工單'}
    exits, placeholders = build_exits(raw_exits, unresolved)
    # 區域的入口設施：照名字在街區的 F 裡找
    for a in areas:
        core = re.sub(r'(的地下|的入口)$', '', a['name'])
        hits = [(b, f) for b, fs in facilities.items() for f in fs if core and core in f['name']]
        if len(hits) == 1:
            a['entrance'] = {'block': hits[0][0], 'facility': hits[0][1]['id']}
        else:
            a['_state']['entrance'] = f'照名字「{core}」在街區的 F 裡找到 {len(hits)} 個（要剛好一個），entrance 不寫'
            unresolved.append({'kind': 'area', 'id': a['id'], 'class': 'ambiguous', 'hold': False, 'line': 0, 'text': core, 'reason': a['_state']['entrance']})
    return {'entries': entries, 'src': src, 'unresolved': unresolved, 'skipped': skipped, 'doc_ids': doc_ids,
            'exits': exits, 'placeholders': placeholders, 'areas': areas, 'facilities': facilities, 'raw_exits': raw_exits}


def build_exits(raw: dict, unresolved: list):
    """街區與橋接區的 `exits`（block.exits：{ E 標記: { to, arrive } }）。以 LAYOUTS 入口表為準（AY2）。

    `to` 是對面那張圖的 id；`arrive` 是對面那張圖上指回這一張的 `E`（要剛好一個）。
    通往還沒畫的街區（AY5）：對面用佔位補一個 `E`（編號照出現的順序 E1、E2…），佔位街區記在 placeholders。
    """
    exits: dict[str, dict] = {i: {} for i in raw}
    ph: dict[str, dict] = {}
    for i, r in raw.items():
        for eid, cell, line in r['rows']:
            if is_landing(cell):
                continue   # 0cr：網內街區的落點，不是出口
            to = _link_id(cell)
            if to is None:
                unresolved.append({'kind': 'block_exits', 'id': i, 'class': 'field-mismatch', 'hold': False, 'line': line, 'text': cell,
                                   'reason': f'{eid} 的「通往」欄不是一個 `id`，這個出口不寫'})
                continue
            if to in raw:
                back = [e for e, c, _ in raw[to]['rows'] if _link_id(c) == i]
                if len(back) != 1:
                    unresolved.append({'kind': 'block_exits', 'id': i, 'class': 'exit-pair', 'hold': False, 'line': line, 'text': f'{eid} → {to}',
                                       'reason': f'對面 {to} 有 {len(back)} 個指回 {i} 的出口（要剛好一個），這個出口不寫'})
                    continue
                exits[i][eid] = {'to': to, 'arrive': back[0]}
            elif _prefix_kind(to) in ('block', 'bridge'):
                p = ph.setdefault(to, {'id': to, 'kind': _prefix_kind(to), 'placeholder': True, 'exits': {}})
                pe = f'E{len(p["exits"]) + 1}'
                p['exits'][pe] = {'to': i, 'arrive': eid}
                exits[i][eid] = {'to': to, 'arrive': pe}
            else:
                unresolved.append({'kind': 'block_exits', 'id': i, 'class': 'field-mismatch', 'hold': False, 'line': line, 'text': to,
                                   'reason': f'{eid} 通往的「{to}」不是街區（b_）或橋接區（br_）的 id，這個出口不寫'})
    return exits, ph


def stop_markers(layouts: dict | None = None) -> dict:
    """F 的名字 → [{ block, at }]（AY8：交通站的名字是「線名「站名」」，transit.py 用它填 stops[].block、at）。"""
    r = layouts or convert_layouts()
    out: dict[str, list] = {}
    for b, fs in r['facilities'].items():
        for f in fs:
            out.setdefault(f['name'], []).append({'block': b, 'at': f['id']})
    return out


def validate(r: dict) -> dict:
    """欄位表檢查；有 hold 的 unresolved 的模板不進包（放進 rejected）。引用：special_map 沒有指向別種的欄位。"""
    table = schema.load_schema('special_map')
    held: dict = {}
    for u in r['unresolved']:
        if u.get('hold', True) is not False and u.get('id'):
            held.setdefault(u['id'], []).append({'path': f'行 {u["line"]}', 'msg': f'{u["reason"]}：{u["text"]}'})
    ok, rejected = [], {}
    for e in r['entries']:
        if e['id'] in held:
            rejected[e['id']] = {'kind': 'unresolved', 'problems': held[e['id']]}
            continue
        probs = schema.check_entry(table, e)
        if probs:
            rejected[e['id']] = {'kind': 'schema', 'problems': probs}
        else:
            ok.append(e)
    # 轉換器根本沒產出 entry 的（單張沒有圖名等）：也進 rejected，讓對帳有理由可查
    for i, ps in held.items():
        if i not in rejected and i not in {e['id'] for e in ok}:
            rejected[i] = {'kind': 'unresolved', 'problems': ps}
    return {'entries': ok, 'src': {i: s for i, s in r['src'].items() if i not in rejected}, 'rejected': rejected}


def doc_ids(root: str = ROOT) -> dict:
    doc = md.load(os.path.join(root, DOC))
    out = {h.id: {'line': h.line, 'title': h.title} for h in md.headings(doc) if h.level == 2 and h.id and h.id.startswith('map_')}
    # LAYOUTS（IMP-20）：街區、橋接區、要地、任務區域與任務專用地圖的圖 id（map_<id>）
    for i in convert_layouts(root=root)['doc_ids']:
        out[i] = {'line': 0, 'title': i}
    # IMP-57：HOME_LAYOUTS 的住處版面（map_home_<住處 id>_l<等級>）
    import home_maps
    out.update(home_maps.doc_ids(root))
    return out


def _write_json(path: str, body) -> None:
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(body, f, ensure_ascii=False, indent=2)
        f.write('\n')


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='COMMISSION_MAPS 與 LAYOUTS → special_map（加 block_exits、area.partial）')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--doc', default=None)
    ap.add_argument('--layouts', default=None)
    a = ap.parse_args(argv)
    r = convert(a.doc)
    v = validate(r)
    L = convert_layouts(a.layouts)
    lv = validate(L)
    # IMP-57：住處的家園版面（HOME_LAYOUTS；kind home），和街區、要地一起進 special_map
    import home_maps
    Hm = home_maps.convert()
    hv = validate(Hm)
    batch = {'batch': BATCH, 'date': '2026-12-05', 'tool': TOOL, 'unresolved': len(r['unresolved']) + len(L['unresolved']) + len(Hm['unresolved'])}
    pack.write_kind(a.out, 'special_map', v['entries'] + lv['entries'] + hv['entries'], {**v['src'], **lv['src'], **hv['src']}, batch)
    _write_json(os.path.join(a.out, 'special_map.unresolved.json'),
                {'_batch': batch, 'unresolved': r['unresolved'] + L['unresolved'] + Hm['unresolved'], 'skipped': {**r['skipped'], **{'LAYOUTS:' + k: x for k, x in L['skipped'].items()}},
                 'rejected': {**v['rejected'], **lv['rejected'], **hv['rejected']}})
    # block_exits：街區與橋接區的 exits（AY2、AY5）；佔位街區照 AY5 補對面的 E
    ex, exsrc = [], {}
    for i, e in L['exits'].items():
        raw = L['raw_exits'][i]
        ex.append({'id': i, 'kind': raw['kind'], 'map': f'map_{i}', 'exits': e})
        exsrc[i] = {'doc': LAYOUTS, 'section': raw['section'], 'line': raw['line']}
    for i, p in L['placeholders'].items():
        ex.append(p)
        first = L['raw_exits'][next(iter(p['exits'].values()))['to']]
        exsrc[i] = {'doc': LAYOUTS, 'section': f'佔位（AY5）：通往這塊還沒畫的街區的橋接區 / {first["section"]}', 'line': first['line']}
    pack.write_kind(a.out, 'block_exits', ex, exsrc, {**batch, 'note': 'block.exits 的 { E 標記: { to, arrive } }；placeholder 的街區是還沒畫的（AY5），切片 C 的佔位版面照這裡的 E 編號補'})
    _write_json(os.path.join(a.out, 'area.partial.json'),
                {'_note': '任務區域（LAYOUTS 的 ar_*）的區域資料，只含機械取得的欄位（AY7：M、P、L 的 kind 成為 encounters、traps、caches 的鍵）；_state 是必填但文件沒寫的欄位，不猜。',
                 'entries': L['areas']})
    nsheets = sum(len(e['sheets']) for e in v['entries'] + lv['entries'] + hv['entries'])
    print(f'special_map：寫出 {len(v["entries"]) + len(lv["entries"]) + len(hv["entries"])} 個（COMMISSION_MAPS {len(v["entries"])}＋LAYOUTS {len(lv["entries"])}＋HOME_LAYOUTS {len(hv["entries"])}）、{nsheets} 張圖'
          f'（文件 {len(r["doc_ids"]) + len(L["doc_ids"]) + len(Hm["doc_ids"])}；沒進包 {len(v["rejected"]) + len(lv["rejected"]) + len(hv["rejected"])}；unresolved {len(r["unresolved"]) + len(L["unresolved"]) + len(Hm["unresolved"])}）→ {a.out}')
    print(f'block_exits：{len(L["exits"])} 張圖、{sum(len(e) for e in L["exits"].values())} 個出口；佔位街區 {len(L["placeholders"])}；area.partial：{len(L["areas"])} 筆')
    return 0


if __name__ == '__main__':
    sys.exit(main())
