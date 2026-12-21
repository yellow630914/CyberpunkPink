#!/usr/bin/env python3
"""區與街區：DISTRICTS、SITES、LAYOUTS、TRADE 4.2 → `district`、`block`（工單 IMP-30；import-plan 第 5 節第 7 步；AUDIT-sliceC S1、S2、S10、AS1、AS2、AT1、AT2、AT12、AT15）。

district（DATA 12、DISTRICTS）
- id、grade、price_mult、factions：DISTRICTS「各區的等級」表（AS2 等級取下限；「不寫」「1（不寫）」不寫 `price_mult`，AT15 地下層不寫）。
- name：dict/districts.json 的區名（DISTRICTS 2 一覽）。
- step_minutes：DISTRICTS 1.3「街區的規格」表「走一格 **2 分鐘**（鏽帶 10 分鐘）」→ 每區 2，鏽帶 10。
- security、style：DISTRICTS 2 一覽的「治安」「主場風格」欄，照原文。
- summary、look、rulers、customs、street：DISTRICTS 各區那一節的「一句話」「樣子」「誰管」「區域規則」「街頭事件舉例」。
  `landmarks`（街區與地標表）不轉：街區的 `look` 已經帶一句話，地標表是玩法說明（unresolved field-skipped）。
- hostility_mult：out/district_hostility.json（FACTIONS 9 樣本；區的敵對值倍率，TRADE/FACTIONS 6.2）。
- market：TRADE 4.2 各區行情表（便宜 −20% → 0.8、貴 +30% → 1.3；貿易類別照 trade 的十三類）。
- mods：out/district_mods.json（mods.py，M7-engine-E）。
- blocks：該區所有街區與橋接區的 id（引擎要求每塊都列，橋接區也列）。
- map_x、map_y：城市地圖（docs/art/city-map.svg）上區名的位置，`MAP_XY` 表（0gf；地下層、內海不在圖上，不填）。畫面的城市地圖用它畫可點的圓點。

block
- 街區：SITES 第 2～9 節表的 id、名字（去掉括號裡的光線說明）、「是什麼」→ `look`；橋接區：DISTRICTS 1.2、1.3 的表（AT1 `br_` 前綴；AT2 橋所屬的區放來路較窮、`price_mult` 較低的那一區）。
- map：`map_<id>`（LAYOUTS 的圖，special_map 已轉）。
- exits：out/block_exits.json（LAYOUTS 的 E 標記，maps.py 已配對）。
- facilities：LAYOUTS 的 F 標記：名字照原文；`type` 查 dict/facility_names.json（沒有對得上的 `landmark`，AS6）；
  交通線的站（transit_line 的 block＋at）一律 `transit_stop`（AT12）；中間人的店照 DISTRICTS 12 的場所放 `npc`。
- mods：out/block_mods.json（mods.py）。橋接區沒有。

不寫（設計書沒寫或引擎沒欄位，逐項在 unresolved）：facility 的 `open`（營業時段是文字敘述）、`net_zone`（SITES 13 內海固定地點延後，AS8）、
橋接區跨區的另一側（block 沒有欄位放，AT2）、map_x／map_y。

用法：python3 -I tools/import/world_geo.py [--out DIR]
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
import transit  # noqa: E402
from world_common import (DOCS, OUT, ROOT, clean, district_ids, first_int, load_dict, load_doc, md, mk_src, paren_free, read_json,  # noqa: E402
                          tick, ticks, unres, validate, write_out)

TOOL = 'tools/import/world_geo.py'
CATS = {'食物': 'food', '日用': 'daily', '藥': 'medicine', '彈藥': 'ammo', '武器': 'weapon', '護甲與服裝': 'apparel', '機械義體': 'mech',
        '生體件': 'bio', '電子': 'electronics', '燃料': 'fuel', '奢侈品': 'luxury', '素材與帶子': 'material', '家具': 'furniture'}
BRIDGE_PREFIX = 'br_'


def _h2_district(text: str, names: dict) -> str | None:
    m = re.match(r'^\d+\.\s*(.+?)\s*$', text)
    return names.get(m.group(1)) if m else None


def _section_text(doc, h, label_re: str) -> tuple[str, int] | None:
    """h 這一節裡「**標籤**：內容」那一行（內容到下一個粗體標籤或空行前）→ (內容, 行號)。"""
    for n, l in doc.span(h.line, h.end):
        m = re.match(r'^\*\*(' + label_re + r')\*\*\s*[：:]\s*(.*)$', l)
        if m:
            return m.group(2).strip(), n
    return None


def _bullets_after(doc, h, label_re: str) -> tuple[list[str], int] | None:
    for n, l in doc.span(h.line, h.end):
        if re.match(r'^\*\*(' + label_re + r')\*\*\s*[：:]\s*$', l):
            out = []
            for m, t in doc.span(n + 1, h.end):
                if t.startswith('- '):
                    out.append(t[2:].strip())
                elif t.strip() == '' and out:
                    break
                elif t.startswith('**') or t.startswith('#'):
                    break
            return out, n
    return None


def _strip_paren(s: str, start: int) -> int:
    """s[start] 是左括號；回傳配對的右括號之後的位置（括號可以巢狀）。"""
    depth = 0
    for i in range(start, len(s)):
        if s[i] in '（(':
            depth += 1
        elif s[i] in '）)':
            depth -= 1
            if depth == 0:
                return i + 1
    return len(s)


def split_dev_notes(bullets: list[str]) -> tuple[list[str], list[str]]:
    """區域規則的條目：玩家看的話與開發註記分開（0ar；區的欄位表沒有開發欄，註記寫到 out/district.devnotes.json）。

    開發註記的三種寫法：
    - 括號「（資料：……）」（括號可巢狀）整段；
    - 「數值（暫定，……）：」起到條目結尾（含後面的「（EVENTS 2.2、2.4 節）」）；
    - 整條以「沿用 ElondiaRPG」開頭的（引擎的光線規則怎麼接，不是給玩家的說明）。
    另外去掉括號裡只有「規格名＋第 N 節」的出處引用。
    """
    player: list[str] = []
    dev: list[str] = []
    for b in bullets:
        if b.startswith('沿用 ElondiaRPG'):
            dev.append(b)
            continue
        t = b
        m = re.search(r'數值（暫定[^）]*）[：:]', t)
        if m:
            dev.append(t[m.start():])
            t = t[:m.start()]
        while True:
            m = re.search(r'\s*（資料：', t)
            if not m:
                break
            op = t.index('（', m.start())
            end = _strip_paren(t, op)
            dev.append(t[op:end])
            t = t[:m.start()] + t[end:]
        refs = re.findall(r'\s*（[A-Z_]{3,}[^（）]{0,12}?(?:第\s*[\d.]+\s*節|[\d.]+\s*節)）', t)
        for ref in refs:
            dev.append(ref.strip())
            t = t.replace(ref, '', 1)
        player.append(t.strip())
    return player, dev


def parse_market(doc, hs) -> tuple[dict, list]:
    """TRADE 4.2：{ 區 id: ({ 類: 倍率 }, 行號) }。"""
    names = district_ids()
    sec = next(h for h in hs if h.text.startswith('4.2 各區的行情'))
    res, un = {}, []
    for t in md.tables(doc, sec.line, sec.end, hs):
        if t.header[:1] != ['區']:
            continue
        for r in t.rows:
            did = names.get(clean(r.cells[0]))
            if not did or not r.ok:
                continue
            m = {}
            for col, sign in (('便宜', -1), ('貴', 1)):
                for part in re.split(r'[、，,]', clean(r.by.get(col, ''))):
                    mm = re.match(r'^(.+?)\s*([−-]|\+)\s*(\d+)\s*%', part.strip())
                    if not mm:
                        continue
                    cat = CATS.get(mm.group(1).strip())
                    pct = int(mm.group(3))
                    if cat is None:
                        un.append(unres('district', did, 'dict-miss', r.line, mm.group(1), 'TRADE 4.2 行情的類別名對不到貿易類別，這一項不轉'))
                        continue
                    m[cat] = round(1 + (pct if mm.group(2) == '+' else -pct) / 100, 4)
            if m:
                res[did] = (m, r.line)
    return res, un


def convert(root: str = ROOT, out: str = OUT) -> dict:
    names = district_ids()
    ddoc = load_doc('DISTRICTS', root)
    dh = md.headings(ddoc)
    sdoc = load_doc('SITES', root)
    sh = md.headings(sdoc)
    tdoc = load_doc('TRADE', root)
    th = md.headings(tdoc)
    unresolved: list = []
    # ---- 區 ----
    dist: dict[str, dict] = {}
    dsrc: dict[str, dict] = {}
    for t in md.tables(ddoc, 1, len(ddoc.lines), dh):
        if t.header[:2] == ['區', '區 id'] and '資料的 `grade`' in t.header:
            for r in t.rows:
                did = tick(r.by['區 id'])
                nm = clean(r.by['區'])
                g = first_int(clean(r.by['資料的 `grade`']))
                e = {'id': did, 'name': nm}
                if g is not None:
                    e['grade'] = g
                pm = clean(r.by['資料的 `price_mult`'])
                if not pm.startswith('不寫') and not re.match(r'^1（不寫）', pm):
                    mm = re.match(r'^(\d+(?:\.\d+)?)', pm)
                    if mm:
                        v = float(mm.group(1))
                        e['price_mult'] = int(v) if v == int(v) else v
                fac = re.search(r'\[([^\]]*)\]', r.by['資料的 `factions`'])
                if fac:
                    e['factions'] = [x.strip() for x in fac.group(1).split(',') if x.strip()]
                dist[did] = e
                dsrc[did] = mk_src('DISTRICTS', '1.4 日與夜 / 各區的等級', r.line)
    # 步長：1.3 街區的規格
    step: dict[str, int] = {}
    step_line = 0
    for t in md.tables(ddoc, 1, len(ddoc.lines), dh):
        for r in t.rows:
            if r.cells and r.cells[0] == '走一格':
                step_line = r.line
                base = re.search(r'(\d+)\s*分鐘', clean(r.cells[1]))
                exc = re.findall(r'（([^）\d]+?)\s*(\d+)\s*分鐘）', clean(r.cells[1]))
                for did in dist:
                    step[did] = int(base.group(1))
                for dn, mins in exc:
                    if names.get(dn.strip()):
                        step[names[dn.strip()]] = int(mins)
    # 治安、主場風格：2 一覽
    sec2 = next(h for h in dh if h.text.startswith('2. 一覽'))
    secu: dict[str, tuple[str, str, int]] = {}
    for t in md.tables(ddoc, sec2.line, sec2.end, dh):
        if t.header[:3] == ['區', '治安', '增援']:
            for r in t.rows:
                did = names.get(clean(r.cells[0]))
                if did:
                    secu[did] = (clean(r.by['治安']), clean(r.by['主場風格']), r.line)
    # 各區那一節的文字
    texts: dict[str, dict] = {}
    devnotes: dict[str, dict] = {}
    for h in dh:
        if h.level != 2:
            continue
        did = _h2_district(h.text, names)
        if did is None:
            continue
        tx: dict[str, tuple[str, int]] = {}
        for field, label in (('summary', '一句話'), ('look', '樣子'), ('rulers', '誰管'), ('street', '街頭事件舉例|事件舉例')):
            r = _section_text(ddoc, h, label)
            if r:
                tx[field] = (clean(r[0]), r[1])
        b = _bullets_after(ddoc, h, '區域規則')
        if b:
            pl, dv = split_dev_notes([clean(x) for x in b[0]])
            tx['customs'] = ('\n'.join(pl), b[1])
            if dv:
                devnotes[did] = {'customs': dv, 'src': mk_src('DISTRICTS', h.text, b[1])}
        texts[did] = tx
    market, mun = parse_market(tdoc, th)
    unresolved += mun
    hostility = read_json('district_hostility.json', out)['districts']
    dmods = {e['id']: e for e in read_json('district_mods.json', out)}
    bmods = {e['id']: e for e in read_json('block_mods.json', out)}

    # ---- 街區（SITES 2～9）----
    blocks: list[dict] = []
    bsrc: dict[str, dict] = {}
    by_dist: dict[str, list[str]] = {d: [] for d in dist}
    for h in sh:
        if h.level != 2:
            continue
        did = _h2_district(h.text, names)
        if did is None:
            continue
        for t in md.tables(sdoc, h.line, h.end, sh):
            if t.header[:3] != ['街區', 'id', '是什麼']:
                continue
            for r in t.rows:
                bid = tick(r.by['id'])
                nm = paren_free(clean(r.by['街區']))
                e = {'id': bid, 'district': did, 'name': nm, 'kind': 'block'}
                lk = clean(r.by['是什麼'])
                if lk:
                    e['look'] = lk
                blocks.append(e)
                bsrc[bid] = mk_src('SITES', h.text, r.line)
                by_dist[did].append(bid)
    # ---- 橋接區（DISTRICTS 1.2、1.3）----
    pm = {d: dist[d].get('price_mult', 1) for d in dist}
    lay0 = maps.convert_layouts(root=root)
    bridges: list[dict] = []
    for t in md.tables(ddoc, 1, len(ddoc.lines), dh):
        if t.header[:3] != ['橋接區', 'id', '連接']:
            continue
        for r in t.rows:
            bid = tick(r.by['id'])
            link = clean(r.by['連接'])
            nm = clean(r.by['橋接區'])
            if ':' in link or '：' in link:
                dn = re.split(r'[：:]', link)[0].strip()
                dd = names.get(dn)
            elif '↔' in link and not re.match(r'^\s*(蜂巢|四十二番街|櫻町|冠冕區|舊港|玻璃岸|鏽帶|地下層)\s*$', link):
                sides = [names.get(paren_free(x.strip())) for x in link.split('↔')]
                if None in sides:
                    unresolved.append(unres('block', bid, 'dict-miss', r.line, link, '橋接區連接欄的區名對不到區 id', True))
                    continue
                dd = min(sides, key=lambda x: (pm[x], sides.index(x)))
                # AT2：來路較窮（price_mult 較低）的一區；另一側 block 沒有欄位放
                other = [s for s in sides if s != dd]
                unresolved.append(unres('block', bid, 'field-skipped', r.line, link,
                                        f'AT2：跨區橋接區的 `district` 放 {dd}（price_mult 較低的一側），對岸 {other[0]} 沒有欄位放（`link` 不在 block 欄位表）', False))
            else:
                dd = names.get(link)
            if dd is None or not bid:
                unresolved.append(unres('block', bid, 'dict-miss', r.line, link, '橋接區的區對不到', True))
                continue
            if 'map_' + bid not in {x['id'] for x in lay0['entries']}:
                unresolved.append(unres('block', bid, 'design-pending', r.line, nm, '19 處橋接區表有這一處，但它沒有畫成橋接區（DISTRICTS 表註：它是遊艇碼頭的設施「接駁船（外海平台）」，DRAW-4 BF1），LAYOUTS 沒有版面；不轉成 block（30 處，不是 31）'))
                continue
            e = {'id': bid, 'district': dd, 'name': nm, 'kind': 'bridge'}
            lk = clean(r.by.get('樣子', ''))
            if lk:
                e['look'] = lk
            bridges.append(e)
            bsrc[bid] = mk_src('DISTRICTS', t.section.text if t.section else '1.2', r.line)
            by_dist[dd].append(bid)
    # ---- LAYOUTS 的地圖、出口、設施 ----
    lay = lay0
    maps_ids = {e['id'] for e in lay['entries']}
    exits = {e['id']: e for e in read_json('block_exits.json', out)}
    stops = {(s['block'], s.get('at')) for ln in read_json('transit_line.json', out) for s in ln['stops']}
    # 0du：車站的圖示照線種挑（站停好幾種線時用第一條線的）；其他設施的圖示由介面照 facility_type 對照，這裡不寫
    stop_icon: dict[tuple, str] = {}
    for ln in read_json('transit_line.json', out):
        for s in ln['stops']:
            stop_icon.setdefault((s['block'], s.get('at')), {'ferry': 'ic-fac_ferry', 'bus': 'ic-fac_bus'}.get(ln.get('kind'), 'ic-fac_metro'))
    names_d = load_dict('facility_names')
    fixer_places = load_dict('fixer_places')['places']
    # AT6：打工的場所（沒有種類可用的格子）改成 workplace；dict/job_places.json（DOWNTIME 4.1 地點欄）
    # 0lj-H：landmark 的設施裡「平常就能用」的，個別寫 icon（dict/facility_icons.json 手寫）
    fac_icons = load_dict('facility_icons')['icons']
    workplaces = {v['facility'] for v in load_dict('job_places')['places'].values() if v.get('retype')}
    allb = blocks + bridges
    in_sites = {b['id'] for b in blocks}
    for b in allb:
        bid = b['id']
        mid = 'map_' + bid
        if mid in maps_ids:
            b['map'] = mid
        else:
            unresolved.append(unres('block', bid, 'ref-missing', bsrc[bid]['line'], mid, 'LAYOUTS 沒有這塊的版面（`map` 必填）', True))
            continue
        ex = exits.get(bid)
        if ex and ex.get('exits'):
            b['exits'] = ex['exits']
        fac: dict[str, dict] = {}
        for f in lay['facilities'].get(bid, []):
            fid, nm = f['id'], f['name']
            if (bid, fid) in stops:
                ty, why = 'transit_stop', 'AT12 交通線的站'
            elif f.get('kind') == 'landmark':
                ty, why = 'landmark', 'LAYOUTS 標 landmark'
            elif nm in names_d['exact']:
                ty, why = names_d['exact'][nm], 'dict'
            else:
                ty, why = names_d['default'], 'default'
                unresolved.append(unres('block', bid, 'dict-miss', bsrc[bid]['line'], f'{fid} {nm}', 'facility_names 沒有這個名字，寫 `landmark`（AS6 沒有功能的地方，近似）'))
            if ty == 'landmark' and f'{bid}/{fid}' in workplaces:
                ty = 'workplace'
            # 0ar：名字不帶分類（「主角的單位（一級據點）」→「主角的單位」）；字典照原文查，上面已查完
            item = {'type': ty, 'name': re.sub(r'（[零一二三四五]級據點）\s*$', '', nm)}
            if ty == 'transit_stop' and (bid, fid) in stop_icon:
                item['icon'] = stop_icon[(bid, fid)]
            if ty == 'landmark' and f'{bid}/{fid}' in fac_icons:
                item['icon'] = fac_icons[f'{bid}/{fid}']['icon']
            fp = fixer_places.get(f'{bid}/{fid}')
            if fp:
                item['npc'] = fp['npc']
            fac[fid] = item
        if fac:
            b['facilities'] = fac
        bm = bmods.get(bid)
        if bm:
            b['mods'] = bm['mods']
    unresolved.append(unres('block', '*', 'field-skipped', 0, 'facilities[].open',
                            'SITES 的「白天／夜晚」與 16 的營業時段是文字敘述，沒有六個時段 id 的對照（AUDIT-sliceC AUD-S2 說開門時間照那一欄寫 `open.time`，但沒有逐設施的對照表）；這一批不寫 open，不猜'))
    unresolved.append(unres('block', '*', 'field-skipped', 0, 'net_zone', 'GG-5：內海公開區（港灣 harbor、大街 avenue、樂園島 paradise）的網內街區要 block＋net_zone，但 block.district 必填而八個區沒有內海（AS8 延後 SITES 13）；這一批沒有網內街區'))
    # ---- 區：組起來 ----
    entries: list[dict] = []
    for did, e in dist.items():
        e = dict(e)
        if did in step:
            e['step_minutes'] = step[did]
        e['blocks'] = by_dist[did]
        if did in secu:
            e['security'], e['style'] = secu[did][0], secu[did][1]
        for k in ('summary', 'look', 'rulers', 'customs', 'street'):
            if k in texts.get(did, {}):
                e[k] = texts[did][k][0]
        if did in hostility:
            e['hostility_mult'] = hostility[did]['hostility_mult']
        if did in market:
            e['market'] = market[did][0]
        if did in dmods:
            e['mods'] = dmods[did]['mods']
        if did in MAP_XY:
            e['map_x'], e['map_y'] = MAP_XY[did]
        entries.append(e)
    unresolved.append(unres('district', '*', 'field-skipped', 0, 'landmarks', '`landmarks` 是玩法說明表，街區 `look` 已帶一句話；不寫（map_x、map_y 改由 MAP_XY 照 art/city-map.svg 填，0gf）'))
    unresolved.append(unres('district', '*', 'design-pending', 0, 'hostility_mult', 'FACTIONS 9 樣本只寫冠冕區 ×2、四十二番街 ×0.5；「伊甸園與蜜糖會照常、市警在舊港 0」（FACTIONS 6.2）要用勢力 id 的 map，樣本沒寫，不轉'))
    dsr = dict(dsrc)
    for did in dist:
        pass
    return {'districts': entries, 'dsrc': dsr, 'blocks': allb, 'bsrc': bsrc, 'unresolved': unresolved, 'step_line': step_line,
            'devnotes': devnotes, 'text_lines': {d: {k: v[1] for k, v in t.items()} for d, t in texts.items()},
            'secu_lines': {d: v[2] for d, v in secu.items()}, 'market_lines': {d: v[1] for d, v in market.items()}}


# 城市地圖（docs/art/city-map.svg）上區名的位置（0gf）。地下層、內海不在圖上。
MAP_XY = {
    'glass_shore': (640, 92), 'crown': (490, 372), 'sakuramachi': (520, 610), 'hive': (1090, 698),
    'oldport': (880, 885), 'rustbelt': (1420, 230), 'kabuki42': (842, 505),
}

def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='DISTRICTS、SITES、LAYOUTS → district、block')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    r = convert(out=a.out)
    # 區的出處：區那一列＋後面各欄的出處行
    dsrc = r['dsrc']
    dv = validate('district', r['districts'], dsrc)
    bv = validate('block', r['blocks'], r['bsrc'])
    write_out('district', dv, [u for u in r['unresolved'] if u['kind'] == 'district'], TOOL, a.out)
    with open(os.path.join(a.out, 'district.devnotes.json'), 'w', encoding='utf-8') as fh:
        json.dump({'note': '區域規則裡的開發註記（0ar：玩家看的 customs 已拿掉這些；出處照各筆的 src）', 'districts': r['devnotes']}, fh, ensure_ascii=False, indent=2)
    write_out('block', bv, [u for u in r['unresolved'] if u['kind'] == 'block'], TOOL, a.out)
    print(f'district：{len(dv["entries"])} 筆（沒過欄位表 {len(dv["rejected"])}）；block：{len(bv["entries"])} 筆（街區 {sum(1 for e in bv["entries"] if e["kind"] == "block")}、橋接區 {sum(1 for e in bv["entries"] if e["kind"] == "bridge")}；沒過 {len(bv["rejected"])}）')
    return 0


if __name__ == '__main__':
    sys.exit(main())
