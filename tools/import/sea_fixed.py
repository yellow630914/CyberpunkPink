#!/usr/bin/env python3
"""內海的固定地點，第一批（0cr；使用者 2026-12-10 裁決 SPEC-0cl 決定 1～4、14；dev/adr/0092）→ 合併進 out/ 的
`district`、`block`、`net_site`、`facility_type`，並寫 `deck`。

讀（都是設計書；這支只讀這幾張表，不猜）：
- docs/world/DISTRICTS.md 第 14 節的表（表頭「區｜id｜等級｜`grade`｜走一格（`step_minutes`）｜網內（`net`）｜一句話（`summary`）」）→ 網內的區
  （`net: true`）。表頭故意和「各區的等級」表不同，world_geo.py 不會把它當成現實的區。
- docs/world/SITES.md 13.5 節「鯨落的資料」表（表頭「鯨落的欄位｜值｜說明」）→ 街區 id、區、`net_zone`、`reef`、`map`、潛入的去處的 id 與 `desc`；
  名字、`look`、事件的權重（`mods`，照 mods.py 的 block_mods）讀同一節街區表（表頭「街區｜是什麼｜設施｜人｜事件｜白天／夜晚」）裡那一列。
- docs/content/LAYOUTS.md（maps.convert_layouts）：街區的 F 標記 → `facilities`（種類照名字後面的「（`kind`）」；沒寫種類的不收、記 hold）；
  入口表「通往」欄寫潛入的去處（`ns_…`）的那個 E → `net_site.marker`（maps.is_landing）。地圖本身由 maps.py 寫進 special_map。
- docs/world/SITES.md 16.1 節 `clam_stall` 那一列的「`reef_chart: { price: N, reach: wall }`」→ 那一種設施的 `reef_chart`。
- docs/systems/CYBERSPACE.md 2.3 節兩張表（「潛艙店的 `dive`」「租用甲板的欄位」）→ `pod_shop.dive`、一筆 `deck`。

第二批（0ct；使用者 2026-12-10 裁決 SPEC-0cl 決定 5、6、9、13，併入 0i1；dev/adr/0115）多讀：
- SITES 13.8 節「網內街區的資料」表（表頭「街區｜街區 id｜網內的區域｜潛入的去處｜`need`｜潛入清單的說明」）→ 16 塊街區與它們的潛入的去處；
  名字、`look`、`mods` 照 13.3～13.6 節同名的那一列（表頭「街區｜是什麼」或「前台｜樣子」）；`facilities`、`exits` 照 LAYOUTS（maps.convert_layouts；
  出口只能通往網內的街區）。鯨落的 `exits` 也從這裡來（往同人伺服器的暗道）。
- SITES 16.1 節 `skin_shop` 那一列的「`avatar: true`」→ 那一種設施的 `avatar`（CYBERSPACE 4.3 節的 SKIN 店）。
- CYBERSPACE 8.6 節「群落的資料」表（表頭「群落｜去處 id｜軸｜地圖」）與它下面「五筆都是」那一條 → 四軸的群落與無燈海的 `net_site`；
  `colony.doors`、`colony.residents` 照 COMMISSION_MAPS 那一張地圖的標記（maps.convert；`colony_door`、`rogue_door`）。
- CYBERSPACE 8.2 節比賽版的表（表頭「組別｜`maze_rule` 的鍵｜`kit`…｜`lend`」）→ `maze_rule/default`：規則包那一筆（engine/data/rules/maze_rules.json）照抄，
  蓋上 `kit` 與 `lend`（規則表同 id 整筆取代，其餘欄位要一起帶上）。
- ITEMS 11.1 節「比賽版的資料」表（表頭「名字｜id｜照哪一件的 I 級」）→ 比賽版構裝：照那一件（out/construct.json）照抄，換 id、名字、`legal: free`、
  `price: 0`、`series`（自己的 id）。

0ij-B（待修清單 0ij ②）多讀：
- SITES 13.10 節「企業環礁的員工區子網」表（表頭「net_map id｜名字｜前台街區｜企業（`faction`）｜`region`｜`grade`｜潛入的去處｜`need`」）→ 九筆固定子網 `net_map`
  （地圖 `map_atoll_staff` 是 COMMISSION_MAPS 第 39 節，maps.py 轉）與各自潛入的去處 `net_site`（`kind: netrun`、`setup { fixed }`）；
  出處是那張表的行。環礁四件事件（`where.fixed`）靠它們才抽得到。

寫（讀 out/ 現有的檔改完寫回；重跑結果一樣：先拿掉上一次加的筆，再加）：
- out/district.json、block.json、net_site.json：加這一批的筆，出處照設計書的行；`_batch` 多一個 `sea_fixed` 記錄。
- out/facility_type.json：`clam_stall.reef_chart`、`pod_shop.dive`；出處記在那一筆的 `extra`。
- out/deck.json（新的種類檔，只有租用甲板一筆）。
- 0ct：out/construct.json（加比賽版）、out/maze_rule.json（新的種類檔，一筆 default）；網內街區裡種類有營業時間的那一間寫 `open: {}`（SITES 13.1 節：網內的店不打烊）；
  out/shop.json：網內街區裡種類是店的那一間（dict/shop_places.json 的 facility_to_type；現在只有緋櫻銀行網內分行）一筆，寫法和 world_trade.py 一樣。
- 0ct 後續：SITES 13.8 節表最後一欄「前台的企業」→ 九塊前台的 `block.faction`；out/shop.json、shop_type.json 多網內的店 21 間與 5 種店的種類
  （net_shops.py 讀 SITES 13.9 節與 dict/net_shops.json、ITEMS 11.8、out/construct.json、out/skin.json；有 hold 時什麼都不寫）。
- out/sea_fixed.unresolved.json。

要在 build_all 的最後跑（world_geo、facility、facility_rooms、legacy_copy、maps 之後；別的轉換器讀 out/district.json 時不會看到網內的區）。

用法：python3 -I tools/import/sea_fixed.py [--out DIR]   （有 hold 時退出碼 1，什麼都不寫）
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import maps  # noqa: E402
import mods  # noqa: E402
import net_shops  # noqa: E402
import world_common  # noqa: E402
from lib import md, pack, schema  # noqa: E402


def _fac_icon(bid: str, f: dict) -> dict:
    """0lj-H：landmark 的設施裡「平常就能用」的，icon 寫在 dict/facility_icons.json（手寫）；其他不寫。"""
    e = world_common.load_dict('facility_icons')['icons'].get(f'{bid}/{f["id"]}')
    return {'icon': e['icon']} if e and f.get('kind') == 'landmark' else {}

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(HERE, 'out')
TOOL = 'tools/import/sea_fixed.py'
TICKET = '0cr'
TICKET2 = '0ct'
ITEMS = 'docs/gear/ITEMS.md'
COMMISSION_MAPS = 'docs/content/COMMISSION_MAPS.md'
RULES_MAZE = 'engine/data/rules/maze_rules.json'
NET_DISTRICT = 'inner_sea'
DISTRICTS = 'docs/world/DISTRICTS.md'
SITES = 'docs/world/SITES.md'
CYBERSPACE = 'docs/systems/CYBERSPACE.md'
LAYOUTS = maps.LAYOUTS


def _tick(s: str) -> str | None:
    m = re.search(r'`([A-Za-z0-9_.:-]+)`', s or '')
    return m.group(1) if m else None


def _clean(s: str) -> str:
    return md.strip_md(s or '').replace('`', '').strip()


def _int(s: str) -> int | None:
    m = re.match(r'^\s*`?(\d+)`?', _clean(s))
    return int(m.group(1)) if m else None


def _section(hs: list, prefix: str):
    return next((h for h in hs if h.text.startswith(prefix)), None)


def _table(doc, hs, sec, head: list[str]):
    """sec 這一節裡表頭開頭是 head 的第一張表。"""
    if sec is None:
        return None
    return next((t for t in md.tables(doc, sec.line, sec.end, hs) if [c.strip() for c in t.header[:len(head)]] == head), None)


def _ctable(doc, hs, sec, head: list[str]):
    """同 _table，但表頭照 _clean 比（表頭裡有反引號的表）。"""
    if sec is None:
        return None
    return next((t for t in md.tables(doc, sec.line, sec.end, hs) if [_clean(c) for c in t.header[:len(head)]] == head), None)


def _ticks(s: str) -> list[str]:
    return re.findall(r'`([A-Za-z0-9_.:-]+)`', s or '')


def _kv(t) -> dict[str, tuple[str, int, str]]:
    """「欄位｜值｜說明」表 → { 欄位: (值的原文, 行號, 說明的原文) }。"""
    out = {}
    for r in t.rows:
        if r.ok and len(r.cells) >= 2:
            out[_clean(r.cells[0])] = (r.cells[1], r.line, r.cells[2] if len(r.cells) > 2 else '')
    return out


def _src(doc: str, section: str, line: int) -> dict:
    return {'doc': doc, 'section': section, 'line': line}


def _block_rows(sdoc, shs) -> dict[str, tuple]:
    """SITES 13.3～13.6 節的街區表（表頭「街區｜是什麼」或「前台｜樣子」）→ { 名字: (列, 樣子那一欄的鍵, 節) }。"""
    out: dict[str, tuple] = {}
    for pre in ('13.3 ', '13.4 ', '13.5 ', '13.6 '):
        sec = _section(shs, pre)
        for head, look in ((['街區', '是什麼'], '是什麼'), (['前台', '樣子'], '樣子')):
            t = _table(sdoc, shs, sec, head)
            for r in (t.rows if t else []):
                if r.ok:
                    out[_clean(r.cells[0])] = (r, look, sec)
    return out


def _net_blocks(res: dict, bad, un: list, L: dict, sdoc, shs) -> None:
    """SITES 13.8 節「網內街區的資料」→ 16 塊街區與它們的潛入的去處（0ct）。"""
    sec = _section(shs, '13.8 ')
    t = _ctable(sdoc, shs, sec, ['街區', '街區 id', '網內的區域', '潛入的去處', 'need'])
    if t is None:
        bad('block', None, sec.line if sec else 0, '13.8', 'SITES 13.8 節找不到「街區｜街區 id｜網內的區域｜潛入的去處｜`need`…」的表')
        return
    rows = _block_rows(sdoc, shs)
    dist = next((d for d in res['district'] if d['id'] == NET_DISTRICT), None)
    order: list[str] = []
    for r in t.rows:
        if not r.ok:
            bad('block', None, r.line, '|'.join(r.cells), '欄數和表頭不同')
            continue
        name = _clean(r.cells[0])
        bid, zone, sid, need = _tick(r.cells[1]), _tick(r.cells[2]), _tick(r.cells[3]), _tick(r.cells[4])
        desc = _clean(r.cells[5]) if len(r.cells) > 5 else ''
        fac_of = _tick(r.cells[6]) if len(r.cells) > 6 else None   # 0ct 後續 3：前台的企業（net_zone atoll 才有）
        if not (bid and zone and sid and need in ('deck', 'rental', 'any')):
            bad('block', bid, r.line, '|'.join(r.cells), '街區 id、網內的區域、潛入的去處或 need（deck、rental、any）讀不出來')
            continue
        hit = rows.get(name)
        if hit is None:
            bad('block', bid, r.line, name, 'SITES 13.3～13.6 節的街區表沒有同名的這一列（名字、樣子、事件照那一列）')
            continue
        row, look_col, bsec = hit
        mid = f'map_{bid}'
        b: dict = {'id': bid, 'district': NET_DISTRICT, 'name': name, 'kind': 'block', 'net_zone': zone}
        if zone == 'atoll':
            if not fac_of:
                bad('block', bid, r.line, '|'.join(r.cells), 'net_zone 是 atoll 的街區（前台）要在最後一欄寫那一家企業的 id（`faction`）')
                continue
            b['faction'] = fac_of
        b['map'] = mid
        if bid not in L['facilities'] or bid not in L['raw_exits']:
            bad('block', bid, r.line, mid, f'LAYOUTS 第 49 節沒有 {bid} 的版面')
            continue
        fac = {}
        for f in L['facilities'].get(bid, []):
            if not f.get('kind'):
                bad('block', bid, 0, f'{f["id"]} {f["name"]}', 'LAYOUTS 的 F 名字後面沒有「（`種類`）」：網內的街區不查名字字典，種類要寫在版面上')
                continue
            fac[f['id']] = {'type': f['kind'], 'name': f['name'], **_fac_icon(bid, f)}
        if fac:
            b['facilities'] = fac
        b['_exits'] = L['exits'].get(bid, {})
        bm, notes = mods.block_mods(md.strip_md(row.by.get('事件', '')), md.strip_md(row.by.get('白天／夜晚', '')))
        for n in notes:
            un.append({'kind': 'block', 'id': bid, 'class': 'ambiguous', 'hold': False, 'line': row.line, 'text': '事件、白天／夜晚', 'reason': n})
        if bm:
            b['mods'] = bm
        look = _clean(row.by.get(look_col, ''))
        if look:
            b['look'] = look
        raw = L['raw_exits'].get(bid, {}).get('rows', [])
        marks = [e for e, cell, _ in raw if maps.is_landing(cell) and _tick(cell) == sid]
        if len(marks) != 1:
            bad('net_site', sid, r.line, sid, f'LAYOUTS 的 {bid} 入口表要剛好一個 E 通往 {sid}（現在 {len(marks)} 個）')
            continue
        res['block'].append(b)
        res['src']['block'][bid] = _src(SITES, bsec.text, row.line)
        res['net_site'].append({'id': sid, 'name': name, 'kind': 'block', 'need': need, **({'desc': desc} if desc else {}), 'block': bid, 'marker': marks[0]})
        res['src']['net_site'][sid] = _src(SITES, sec.text, r.line)
        order.append(bid)
        if dist is None:
            bad('block', bid, r.line, NET_DISTRICT, 'DISTRICTS 第 14 節沒有網內的區')
    # 順序照 13.8 的表（大街、樂園島、暗礁、前台）；鯨落排在同人伺服器前面（暗礁的兩塊放一起）
    first_reef = next((i for i, bid in enumerate(order) if any(b['id'] == bid and b.get('net_zone') == 'reef' for b in res['block'])), len(order))
    whale = [b['id'] for b in res['block'] if b['id'] not in order]
    order = order[:first_reef] + whale + order[first_reef:]
    rank = {bid: i for i, bid in enumerate(order)}
    res['block'].sort(key=lambda b: rank.get(b['id'], len(rank)))
    res['net_site'].sort(key=lambda x: rank.get(x.get('block'), len(rank)))
    if dist is not None:
        dist['blocks'] = [bid for bid in order]


def _colonies(res: dict, bad, cdoc, chs) -> None:
    """CYBERSPACE 8.6 節「群落的資料」→ 四軸的群落與無燈海的 net_site（0ct）；doors、residents 照 COMMISSION_MAPS 那一張地圖的標記。"""
    sec = _section(chs, '8.6 ')
    t = _ctable(cdoc, chs, sec, ['群落', '去處 id', '軸', '地圖'])
    if t is None:
        bad('net_site', None, sec.line if sec else 0, '8.6', 'CYBERSPACE 8.6 節找不到「群落｜去處 id｜軸｜地圖」的表')
        return
    common = next((bl for bl in md.bullets(cdoc, t.end + 1, sec.end) if bl.text.startswith('五筆都是')), None)
    m_kind = re.search(r'`kind:\s*([a-z_]+)`', common.text if common else '')
    m_need = re.search(r'`need:\s*([a-z_]+)`', common.text if common else '')
    m_setup = re.search(r"`setup:\s*\{\s*region:\s*'([a-z_]+)',\s*grade:\s*(\d+)\s*\}`", common.text if common else '')
    m_when = re.search(r"`when:\s*\{\s*kind:\s*'flag',\s*key:\s*'([a-z_:.-]+)'\s*\}`", common.text if common else '')
    if not (m_kind and m_need and m_setup and m_when):
        bad('net_site', None, common.line if common else t.end, '五筆都是', 'CYBERSPACE 8.6「群落的資料」表下面讀不出「`kind`、`need`、`setup: { region, grade }`、`when: { kind: \'flag\', key }`」')
        return
    built = {e['id']: e for e in maps.convert()['entries']}
    for r in t.rows:
        if not r.ok:
            bad('net_site', None, r.line, '|'.join(r.cells), '欄數和表頭不同')
            continue
        name = _clean(r.cells[0])
        sid = _tick(r.cells[1])
        axis_cell = r.cells[2]
        mid = _tick(r.cells[3])
        deep = '`deep: true`' in axis_cell
        axis = None if deep else _tick(axis_cell)
        if not (sid and mid and (deep or axis)):
            bad('net_site', sid, r.line, '|'.join(r.cells), '去處 id、軸或地圖讀不出來')
            continue
        m = built.get(mid)
        if m is None:
            bad('net_site', sid, r.line, mid, f'COMMISSION_MAPS 沒有轉出 {mid}（地圖沒進包，群落進不去）')
            continue
        doors, residents = [], []
        for c in m['sheets'][0].get('cells', []):
            if 'colony_door' in c:
                doors.append({'cell': c['id'], 'zone': c['colony_door']})
            if 'rogue_door' in c:
                residents.append({'cell': c['id'], 'rogue': c['rogue_door']})
        colony: dict = {'deep': True} if deep else {'axis': axis}
        colony.update({'name': name, 'map': mid})
        if doors:
            if deep:
                bad('net_site', sid, r.line, mid, '無燈海的地圖不能畫園門（colony_door）')
                continue
            colony['doors'] = doors
        if residents:
            colony['residents'] = residents
        e = {'id': sid, 'name': name, 'kind': m_kind.group(1), 'need': m_need.group(1), 'when': {'kind': 'flag', 'key': m_when.group(1)},
             'setup': {'region': m_setup.group(1), 'grade': int(m_setup.group(2))}, 'colony': colony}
        res['net_site'].append(e)
        res['src']['net_site'][sid] = _src(CYBERSPACE, sec.text, r.line)


def _atoll_staff(res: dict, bad, sdoc, shs) -> None:
    """SITES 13.10 節「企業環礁的員工區子網」表 → 固定子網 `net_map`（九筆）與各自潛入的去處 `net_site`（kind netrun、setup { fixed }）（0ij-B）。
    地圖是 COMMISSION_MAPS 第 39 節的 `map_atoll_staff`（maps.py 轉；九家共用）；潛入清單的說明（`desc`）是那一節裡「潛入清單的說明（`desc`）：「…」」那一句，
    `<企業>` 換成表裡的企業名（名字欄去掉「的員工區」）。"""
    sec = _section(shs, '13.10 ')
    t = _ctable(sdoc, shs, sec, ['net_map id', '名字', '前台街區'])
    if t is None:
        bad('net_map', None, sec.line if sec else 0, '13.10', 'SITES 13.10 節找不到「net_map id｜名字｜前台街區…」的表')
        return
    tmpl = None
    for i in range(sec.line, sec.end):
        m = re.match(r'^潛入清單的說明（`desc`）：「(.+)」\s*$', sdoc.lines[i - 1])
        if m:
            tmpl = m.group(1)
    if tmpl is None or '<企業>' not in tmpl:
        bad('net_site', None, sec.line, '13.10', 'SITES 13.10 節讀不出「潛入清單的說明（`desc`）：「<企業>…」」那一句')
        return
    built = {e['id']: e for e in maps.convert()['entries']}
    for r in t.rows:
        if not r.ok:
            bad('net_map', None, r.line, '|'.join(r.cells), '欄數和表頭不同')
            continue
        col = {_clean(k).split('（')[0]: v for k, v in r.by.items()}
        nid, name, block = _tick(col.get('net_map id', '')), _clean(col.get('名字', '')), _tick(col.get('前台街區', ''))
        faction, region, grade = _tick(col.get('企業', '')), _tick(col.get('region', '')), _int(col.get('grade', ''))
        site, need = _tick(col.get('潛入的去處', '')), _tick(col.get('need', ''))
        favor = _int(col.get('進入好感', ''))   # 0iv：進入條件是那家企業的好感（不做員工證）
        if not (nid and name and block and faction and region and grade and site and need and favor):
            bad('net_map', nid, r.line, '|'.join(r.cells), '欄位讀不出來')
            continue
        mid = 'map_atoll_staff'
        if mid not in built:
            bad('net_map', nid, r.line, mid, f'COMMISSION_MAPS 沒有轉出 {mid}（地圖沒進包，固定子網進不去）')
            continue
        src = _src(SITES, sec.text, r.line)
        res['net_map'].append({'id': nid, 'name': name, 'region': region, 'grade': grade, 'faction': faction, 'map': mid,
                                  'requires': [{'kind': 'favor', 'key': faction, 'min': favor}]})
        res['src']['net_map'][nid] = src
        corp = name[:-len('的員工區')] if name.endswith('的員工區') else name
        res['net_site'].append({'id': site, 'name': f'{corp}的員工門', 'kind': 'netrun', 'need': need,
                                'desc': tmpl.replace('<企業>', corp), 'setup': {'fixed': nid}})
        res['src']['net_site'][site] = src


def _maze(res: dict, bad, root: str, cdoc, chs) -> None:
    """CYBERSPACE 8.2 的比賽版表 → maze_rule/default（規則包那一筆照抄，蓋上 kit 與 lend）；ITEMS 11.1「比賽版的資料」→ 要照抄的構裝（0ct）。"""
    sec = _section(chs, '8.2 ')
    t = _ctable(cdoc, chs, sec, ['組別', 'maze_rule 的鍵'])
    if t is None:
        bad('maze_rule', 'default', sec.line if sec else 0, '8.2', 'CYBERSPACE 8.2 節找不到「組別｜`maze_rule` 的鍵｜`kit`…｜`lend`」的表')
    else:
        try:
            with open(os.path.join(root, RULES_MAZE), encoding='utf-8') as f:
                base = next(e for e in json.load(f) if e.get('id') == 'default')
        except (OSError, ValueError, StopIteration):
            base = None
        if base is None:
            bad('maze_rule', 'default', t.line, RULES_MAZE, '規則包沒有 maze_rule/default（正式包那一筆要照抄它）')
        else:
            rule = json.loads(json.dumps(base, ensure_ascii=False))
            for r in t.rows:
                if not r.ok:
                    continue
                key = _tick(r.cells[1])
                if key not in rule.get('brackets', {}):
                    bad('maze_rule', 'default', r.line, key or r.cells[1], '規則包的 maze_rule 沒有這一組')
                    continue
                kit = [x for x in _ticks(r.cells[2])]
                lend = _tick(r.cells[3])
                br = rule['brackets'][key]
                if kit:
                    br['kit'] = kit
                if lend in ('true', 'false'):
                    br['lend'] = lend == 'true'
            res['maze_rule'].append(rule)
            res['src']['maze_rule']['default'] = _src(CYBERSPACE, sec.text, t.line)
    idoc = md.load(os.path.join(root, ITEMS))
    ihs = md.headings(idoc)
    isec = _section(ihs, '11.1 ')
    it = _ctable(idoc, ihs, isec, ['名字', 'id', '照哪一件的 I 級'])
    if it is None:
        bad('construct', None, isec.line if isec else 0, '11.1', 'ITEMS 11.1 節找不到「名字｜id｜照哪一件的 I 級」的表')
        return
    for r in it.rows:
        if not r.ok:
            continue
        cid, frm = _tick(r.cells[1]), _tick(r.cells[2])
        if not (cid and frm):
            bad('construct', cid, r.line, '|'.join(r.cells), 'id 或「照哪一件」讀不出來')
            continue
        res['construct_copy'].append({'id': cid, 'name': _clean(r.cells[0]), 'from': frm})
        res['src']['construct'][cid] = _src(ITEMS, isec.text, r.line)
    kits = {x for rule in res['maze_rule'] for b in rule.get('brackets', {}).values() if b.get('lend') for x in b.get('kit', [])}
    have = {c['id'] for c in res['construct_copy']}
    for x in sorted(kits - have):
        bad('maze_rule', 'default', t.line if t else 0, x, f'借出去的比賽版 {x} 不在 ITEMS 11.1「比賽版的資料」表裡')


def convert(root: str = ROOT, layouts: dict | None = None) -> dict:
    """回 { district, block, net_site, deck: [筆], src: { 種類: { id: 出處 } }, facility: { id: { 欄位: (值, 出處) } }, unresolved }。"""
    un: list[dict] = []

    def bad(kind, id_, line, text, reason, hold=True):
        un.append({'kind': kind, 'id': id_, 'class': 'field-mismatch', 'hold': hold, 'line': line, 'text': text, 'reason': reason})

    res = {'district': [], 'block': [], 'net_site': [], 'net_map': [], 'deck': [], 'maze_rule': [], 'construct_copy': [],
           'src': {'district': {}, 'block': {}, 'net_site': {}, 'net_map': {}, 'deck': {}, 'maze_rule': {}, 'construct': {}}, 'facility': {}, 'unresolved': un}

    # ---- 區（DISTRICTS 第 14 節）----
    ddoc = md.load(os.path.join(root, DISTRICTS))
    dhs = md.headings(ddoc)
    dsec = _section(dhs, '14. 內海')
    dt = _table(ddoc, dhs, dsec, ['區', 'id', '等級'])
    if dt is None:
        bad('district', None, dsec.line if dsec else 0, '14. 內海', 'DISTRICTS 第 14 節找不到「區｜id｜等級…」的表')
    else:
        for r in dt.rows:
            if not r.ok:
                bad('district', None, r.line, '|'.join(r.cells), '欄數和表頭不同')
                continue
            col = {_clean(k).split('（')[0]: v for k, v in r.by.items()}
            did = _tick(col.get('id', ''))
            grade = _int(col.get('grade', ''))
            step = _int(col.get('走一格', ''))
            net = '是' in _clean(col.get('網內', ''))
            if not did or grade is None:
                bad('district', did, r.line, '|'.join(r.cells), 'id 或 `grade` 讀不出來')
                continue
            e = {'id': did, 'name': _clean(col.get('區', '')), 'grade': grade}
            if step is not None:
                e['step_minutes'] = step
            e['blocks'] = []
            if net:
                e['net'] = True
            summary = _clean(col.get('一句話', ''))
            if summary:
                e['summary'] = summary
            res['district'].append(e)
            res['src']['district'][did] = _src(DISTRICTS, dsec.text, r.line)

    # ---- 街區與潛入的去處（SITES 13.5、LAYOUTS）----
    sdoc = md.load(os.path.join(root, SITES))
    shs = md.headings(sdoc)
    ssec = _section(shs, '13.5 ')
    kt = _table(sdoc, shs, ssec, ['鯨落的欄位', '值'])
    bt = _table(sdoc, shs, ssec, ['街區', '是什麼'])
    L = layouts or maps.convert_layouts(root=root)
    if kt is None or bt is None:
        bad('block', None, ssec.line if ssec else 0, '13.5', 'SITES 13.5 節找不到「鯨落的欄位｜值」或街區表')
    else:
        kv = _kv(kt)
        need = ['街區 id', '區', '網內的區域', '水道口', '版面', '潛入的去處', '潛入清單的說明']
        miss = [k for k in need if not any(x.startswith(k) for x in kv)]
        if miss:
            bad('block', None, kt.line, '、'.join(miss), 'SITES 13.5「鯨落的資料」少了這幾列')
        else:
            get = lambda k: next(v for x, v in kv.items() if x.startswith(k))   # noqa: E731
            bid = _tick(get('街區 id')[0])
            did = _tick(get('區')[0])
            row = next((r for r in bt.rows if r.ok and _clean(r.cells[0]) == '鯨落'), None)
            if row is None or not bid:
                bad('block', bid, kt.line, '鯨落', '街區表沒有「鯨落」那一列，或街區 id 讀不出來')
            else:
                b = {'id': bid, 'district': did, 'name': '鯨落', 'kind': 'block'}
                zone = _tick(get('網內的區域')[0])
                if zone:
                    b['net_zone'] = zone
                if _tick(get('水道口')[0]) == 'true':
                    b['reef'] = True
                b['map'] = _tick(get('版面')[0])
                fac = {}
                for f in L['facilities'].get(bid, []):
                    if not f.get('kind'):
                        bad('block', bid, 0, f'{f["id"]} {f["name"]}', 'LAYOUTS 的 F 名字後面沒有「（`種類`）」：網內的街區不查名字字典，種類要寫在版面上')
                        continue
                    fac[f['id']] = {'type': f['kind'], 'name': f['name'], **_fac_icon(bid, f)}
                if fac:
                    b['facilities'] = fac
                b['_exits'] = L['exits'].get(bid, {})   # 0ct：出口在網內的街區都讀完之後才查（只能通往網內的街區）
                bm, notes = mods.block_mods(md.strip_md(row.by.get('事件', '')), md.strip_md(row.by.get('白天／夜晚', '')))
                for n in notes:
                    un.append({'kind': 'block', 'id': bid, 'class': 'ambiguous', 'hold': False, 'line': row.line, 'text': '白天／夜晚', 'reason': n})
                if bm:
                    b['mods'] = bm
                look = _clean(row.by.get('是什麼', ''))
                if look:
                    b['look'] = look
                res['block'].append(b)
                res['src']['block'][bid] = _src(SITES, ssec.text, row.line)
                for d in res['district']:
                    if d['id'] == did:
                        d['blocks'].append(bid)
                if not any(d['id'] == did for d in res['district']):
                    bad('block', bid, get('區')[1], did or '', '這一區不在 DISTRICTS 第 14 節的表裡')
                # 潛入的去處：落點是入口表「通往」欄寫這個 id 的 E（maps.is_landing）
                sid = _tick(get('潛入的去處')[0])
                raw = L['raw_exits'].get(bid, {}).get('rows', [])
                marks = [e for e, cell, _ in raw if maps.is_landing(cell) and _tick(cell) == sid]
                if len(marks) != 1:
                    bad('net_site', sid, get('潛入的去處')[1], sid or '', f'LAYOUTS 的 {bid} 入口表要剛好一個 E 通往 {sid}（現在 {len(marks)} 個）')
                else:
                    # need：說明欄寫的 `need: …`（deck、rental、any）；沒寫是 any
                    nm = re.search(r'`need:\s*(deck|rental|any)`', get('潛入的去處')[2])
                    site = {'id': sid, 'name': '鯨落', 'kind': 'block', 'need': nm.group(1) if nm else 'any',
                            'desc': _clean(get('潛入清單的說明')[0]), 'block': bid, 'marker': marks[0]}
                    res['net_site'].append(site)
                    res['src']['net_site'][sid] = _src(SITES, ssec.text, get('潛入的去處')[1])

    # ---- 0ct：其他 16 塊網內街區（SITES 13.8 與 13.3～13.6、LAYOUTS）----
    _net_blocks(res, bad, un, L, sdoc, shs)

    # ---- 老攤的水道圖（SITES 16.1 的 clam_stall 那一列）----
    fsec = _section(shs, '16.1 ')
    ft = _table(sdoc, shs, fsec, ['設施', 'id', '功能'])
    crow = next((r for r in (ft.rows if ft else []) if r.ok and _tick(r.by.get('id', '')) == 'clam_stall'), None)
    m = re.search(r'`reef_chart:\s*\{\s*price:\s*(\d+),\s*reach:\s*([a-z]+)\s*\}`', crow.by.get('功能', '') if crow else '')
    if not m:
        bad('facility_type', 'clam_stall', crow.line if crow else 0, 'reef_chart', 'SITES 16.1 的 clam_stall 那一列讀不出「`reef_chart: { price: N, reach: wall }`」')
    else:
        src_chart = _src(SITES, fsec.text, crow.line)
        # 0ik⑨：站在老攤上右欄寫「沒有可以用的服務」，玩家不知道買水道圖要去按「暗礁」那一欄：種類的說明（desc）寫出怎麼買（價錢照 reef_chart）
        res['facility']['clam_stall'] = {'reef_chart': ({'price': int(m.group(1)), 'reach': m.group(2)}, src_chart),
                                         'desc': (f'賣水道圖的老攤（{int(m.group(1))} 現金）：要買，到下面「暗礁」那一欄按「買水道圖」；買了才能開始過礁。', src_chart)}
    # 0ct：SKIN 店（skin_shop 那一列的「`avatar: true`」；CYBERSPACE 4.3 節）
    srow = next((r for r in (ft.rows if ft else []) if r.ok and _tick(r.by.get('id', '')) == 'skin_shop'), None)
    if not (srow and re.search(r'`avatar:\s*true`', srow.by.get('功能', ''))):
        bad('facility_type', 'skin_shop', srow.line if srow else 0, 'avatar', 'SITES 16.1 的 skin_shop 那一列讀不出「`avatar: true`」')
    else:
        res['facility']['skin_shop'] = {'avatar': (True, _src(SITES, fsec.text, srow.line))}

    # ---- 潛艙店與租用甲板（CYBERSPACE 2.3 的兩張表）----
    cdoc = md.load(os.path.join(root, CYBERSPACE))
    chs = md.headings(cdoc)
    csec = _section(chs, '2.3 ')
    pt = _table(cdoc, chs, csec, ['潛艙店的 `dive`', '值'])
    rt = _table(cdoc, chs, csec, ['租用甲板的欄位', '值'])
    if pt is None or rt is None:
        bad('deck', None, csec.line if csec else 0, '2.3', 'CYBERSPACE 2.3 節找不到「潛艙店的 `dive`」或「租用甲板的欄位」的表')
    else:
        dive, ok = {}, True
        for r in pt.rows:
            key = re.search(r'`([a-z_]+)`', r.cells[0])
            if not (r.ok and key):
                continue
            k = key.group(1)
            if k == 'rental':
                dive[k] = _tick(r.cells[1])
            else:
                n = _int(r.cells[1])
                if n is None:
                    bad('facility_type', 'pod_shop', r.line, r.cells[1], f'dive.{k} 讀不出數字')
                    ok = False
                dive[k] = n
        if ok:
            res['facility']['pod_shop'] = {'dive': (dive, _src(CYBERSPACE, csec.text, pt.line))}
        deck: dict = {}
        for r in rt.rows:
            if not r.ok:
                continue
            label = r.cells[0]
            key = re.search(r'`([a-z_]+)`', label)
            k = key.group(1) if key else _clean(label)
            v = r.cells[1]
            if k == 'id' or k in ('legal',):
                deck[k] = _tick(v)
            elif k in ('grade', 'slots', 'firewall'):
                deck[k] = _int(v)
            elif k in ('name', 'desc'):
                deck[k] = _clean(v)
        if not deck.get('id'):
            bad('deck', None, rt.line, '', '租用甲板的表沒有 id')
        else:
            res['deck'].append({k: deck[k] for k in ('id', 'name', 'desc', 'grade', 'slots', 'firewall', 'legal') if deck.get(k) is not None})
            res['src']['deck'][deck['id']] = _src(CYBERSPACE, csec.text, rt.line)
            if dive.get('rental') and dive['rental'] != deck['id']:
                bad('facility_type', 'pod_shop', pt.line, dive['rental'], f'潛艙店的 rental 是 {dive["rental"]}，租用甲板的表是 {deck["id"]}')
    # ---- 0ct：群落與無燈海（CYBERSPACE 8.6、COMMISSION_MAPS）----
    _colonies(res, bad, cdoc, chs)
    # ---- 0ij-B：企業環礁的員工區子網（SITES 13.10；COMMISSION_MAPS 第 39 節）----
    _atoll_staff(res, bad, sdoc, shs)
    # ---- 0ct：迷宮館的比賽版（CYBERSPACE 8.2、ITEMS 11.1、規則包的 maze_rule）----
    _maze(res, bad, root, cdoc, chs)
    # ---- 出口只能通往網內的街區（0ct）----
    net_ids = {b['id'] for b in res['block']}
    for b in res['block']:
        ex = b.pop('_exits', {})
        keep = {}
        for eid, x in ex.items():
            if x.get('to') in net_ids:
                keep[eid] = x
            else:
                bad('block', b['id'], res['src']['block'].get(b['id'], {}).get('line', 0), f'{eid} → {x.get("to")}', '網內的街區的出口只能通往網內的街區（LAYOUTS 第 49 節）')
        if keep:
            b['exits'] = keep
    # ---- 欄位表 ----
    for kind in ('district', 'block', 'net_site', 'net_map', 'deck', 'maze_rule'):
        table = schema.load_schema(kind)
        for e in res[kind]:
            for p in schema.check_entry(table, e):
                bad(kind, e['id'], res['src'][kind].get(e['id'], {}).get('line', 0), str(p), '欄位表不過')
    return res


def _merge(out: str, kind: str, add: list[dict], add_src: dict, note: dict) -> int:
    """out/<kind>.json 拿掉上一次這支加的筆（同 id）、加這一次的；出處一起。沒有那個檔就新寫一份。"""
    path = os.path.join(out, kind + '.json')
    if os.path.exists(path):
        entries, src = pack.read_kind(out, kind)
    else:
        entries, src = [], {'_batch': {'tool': TOOL, 'ticket': TICKET}}
    ids = {e['id'] for e in add}
    entries = [e for e in entries if e['id'] not in ids] + add
    batch = src.pop('_batch', {'tool': TOOL, 'ticket': TICKET})
    for i in ids:
        src.pop(i, None)
    src.update(add_src)
    batch = {**batch, 'sea_fixed': note}
    pack.write_kind(out, kind, entries, src, batch)
    return len(add)


def write(res: dict, out: str = OUT) -> dict:
    # 0ct 後續 1：網內的店的貨（net_shops.py）。先算：有 hold 就什麼都不寫（和 main 的 hold 一樣）
    net_types, net_shop_rows, net_ssrc, net_tsrc, net_un = net_shops.build(ROOT, out, res['block'])
    res['unresolved'].extend(net_un)
    hold = [u for u in net_un if u.get('hold')]
    if hold:
        for u in hold:
            print(f'[hold] {u["kind"]}/{u["id"]} 行 {u["line"]}：{u["reason"]}（{u["text"]}）')
        raise SystemExit(1)
    note = {'tool': TOOL, 'ticket': TICKET, 'unresolved': len(res['unresolved'])}
    counts = {}
    # 設施種類先讀：網內街區裡種類有營業時間的那一間寫 open: {}（SITES 13.1 節：網內的店不打烊；0ct）
    fentries, fsrc = pack.read_kind(out, 'facility_type')
    by = {e['id']: e for e in fentries}
    for b in res['block']:
        for f in (b.get('facilities') or {}).values():
            if isinstance(by.get(f['type'], {}).get('hours'), dict):
                f['open'] = {}
    for kind in ('district', 'block', 'net_site', 'net_map', 'deck', 'maze_rule'):
        counts[kind] = _merge(out, kind, res[kind], res['src'][kind], note)
    # 0ct：網內街區裡種類是店的設施（dict/shop_places.json 的 facility_to_type；現在只有緋櫻銀行網內分行）一間一筆 shop，
    # 和 world_trade.py 同一個寫法（id s_<街區>_<標記>）；world_trade 在 sea_fixed 之前跑、看不到網內的街區，所以在這裡補。貨另開單。
    places = world_common.load_dict('shop_places')
    shops, ssrc = [], {}
    for b in res['block']:
        for fid, f in (b.get('facilities') or {}).items():
            t = places['facility_to_type'].get(f['type'])
            if t is None or f['type'] in places['not_shop']:
                continue
            sid = f's_{b["id"][2:]}_{fid.lower()}'
            row = {'id': sid, 'type': t, 'name': f['name'], 'district': b['district'], 'block': b['id'], 'facility': fid}
            # 0ik④：銀行分行是兌換窗口（trade_rule.launder 的 exchange 據點），不是只有空貨架的店
            ld = places.get('launders', {}).get(f'{b["id"]}/{fid}')
            if ld:
                row['launder'] = ld['site']
            shops.append(row)
            ssrc[sid] = res['src']['block'][b['id']]
    # 0ct 後續 1：網內的店（SITES 13.9 節）。種類先寫，店再寫
    counts['shop_type'] = _merge(out, 'shop_type', net_types, net_tsrc, note)
    shops = [e for e in shops if e['id'] not in {x['id'] for x in net_shop_rows}] + net_shop_rows
    ssrc.update(net_ssrc)
    counts['shop'] = _merge(out, 'shop', shops, ssrc, note)
    # 0ct：比賽版構裝（ITEMS 11.1「比賽版的資料」）：照那一件 I 級照抄，換 id、名字、legal、price、series
    cents, csrc = pack.read_kind(out, 'construct')
    cby = {e['id']: e for e in cents}
    copies, csrc_add = [], {}
    for c in res['construct_copy']:
        base = cby.get(c['from'])
        if base is None:
            res['unresolved'].append({'kind': 'construct', 'id': c['id'], 'class': 'ref-missing', 'hold': True, 'line': res['src']['construct'][c['id']]['line'],
                                      'text': c['from'], 'reason': 'out/construct.json 沒有「照哪一件」的那一件（items.py 沒轉到？），這一件比賽版不寫'})
            continue
        e = json.loads(json.dumps(base, ensure_ascii=False))
        e.update({'id': c['id'], 'name': c['name'], 'series': c['id'], 'legal': 'free', 'price': 0})
        copies.append(e)
        csrc_add[c['id']] = res['src']['construct'][c['id']]
    counts['construct'] = _merge(out, 'construct', copies, csrc_add, note)
    # 設施種類：照 id 補欄位（facility.py 已經寫好那一筆）
    for fid, fields in res['facility'].items():
        if fid not in by:
            res['unresolved'].append({'kind': 'facility_type', 'id': fid, 'class': 'ref-missing', 'hold': True, 'line': 0, 'text': fid,
                                      'reason': 'out/facility_type.json 沒有這一種（facility.py 沒轉到 SITES 16 的那一列？），欄位不寫'})
            continue
        for key, (value, s) in fields.items():
            by[fid].pop(key, None)   # 拿掉再加：欄位永遠排在最後，重跑（或 facility_rooms 重跑之後再跑）結果逐位元相同
            by[fid][key] = value
            fsrc.setdefault(fid, {}).setdefault('extra', {})[key] = s
    batch = fsrc.pop('_batch', {})
    pack.write_kind(out, 'facility_type', fentries, fsrc, {**batch, 'sea_fixed': note})
    counts['facility_type'] = len(res['facility'])
    with open(os.path.join(out, 'sea_fixed.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': note, 'unresolved': res['unresolved']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    return counts


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='內海的固定地點（0cr、0ct）→ 合併進 out/ 的 district、block、net_site、facility_type、construct、shop，寫 deck、maze_rule')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    res = convert()
    hold = [u for u in res['unresolved'] if u.get('hold')]
    if hold:
        for u in hold:
            print(f'[hold] {u["kind"]}/{u["id"]} 行 {u["line"]}：{u["reason"]}（{u["text"]}）')
        return 1
    counts = write(res, a.out)
    print('sea_fixed：' + '、'.join(f'{k} {n}' for k, n in counts.items()) + f'（unresolved {len(res["unresolved"])}）→ {a.out}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
