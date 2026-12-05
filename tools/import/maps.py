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
- 圖上的遭遇點場地效果（黑暗、人群）、`indoor`、`legend`、`dark`、`sight`：文件沒有結構化的寫法，不寫。

用法：python3 -I tools/import/maps.py [--out DIR]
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
        e['sheets'] = sheets
        entries.append(e)
        src[mid] = {'doc': DOC, 'section': f'{h.text}', 'line': h.line}
    return {'entries': entries, 'src': src, 'unresolved': unresolved, 'skipped': skipped, 'doc_ids': doc_ids}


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
    return {h.id: {'line': h.line, 'title': h.title} for h in md.headings(doc) if h.level == 2 and h.id and h.id.startswith('map_')}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='COMMISSION_MAPS → special_map')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--doc', default=None)
    a = ap.parse_args(argv)
    r = convert(a.doc)
    v = validate(r)
    batch = {'batch': BATCH, 'date': '2026-12-05', 'tool': TOOL, 'unresolved': len(r['unresolved'])}
    pack.write_kind(a.out, 'special_map', v['entries'], v['src'], batch)
    with open(os.path.join(a.out, 'special_map.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': r['unresolved'], 'skipped': r['skipped'], 'rejected': v['rejected']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    nsheets = sum(len(e['sheets']) for e in v['entries'])
    print(f'special_map：寫出 {len(v["entries"])} 個模板、{nsheets} 張圖（文件 {len(r["doc_ids"])} 個模板；沒進包 {len(v["rejected"])}；unresolved {len(r["unresolved"])}）→ {a.out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
