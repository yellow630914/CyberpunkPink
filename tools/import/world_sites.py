#!/usr/bin/env python3
"""要地與任務區域：SITES、LAYOUTS → `site`、`area`（工單 IMP-30；import-plan 第 5 節第 7 步；AUDIT-sliceC S7、S13、S14、AS2；DOC-BA BB2）。

site（SITES 10 要地一覽、2～9 各要地、15；LAYOUTS 7～34、43、44）
- id、區、grade（資料的 `grade`，AS2 取下限）、owner（「主」欄；dict/site_owners.json）：SITES 10 的表。
- map：`map_<id>`（special_map 已轉）；floors：LAYOUTS 地圖的 sheets（id、名字照圖；「和地圖的 sheets 一一對應、同順序」），
  `access` 照各要地那一節「層」表的「權限層」欄原文（只存、不讀）。
- entries：LAYOUTS 地圖上每一個 E 標記一個入口（id＝E 的種類、名字＝E 的名字、land＝那一層的 E）；`from`、`requires`、`alarm_minutes`
  讀 dict/site_entries.json（那一欄是散文，逐筆手轉，每筆有 LAYOUTS 的行號）。
- hazard：九號塔「每過一個階段感載 +10，定力 DC 13，失敗沉溺 +2」（SITES 2.1、15 樣本）寫在每一層；機電層「陷阱寫成各層的 hazard.resist（反應＋運動 DC 13）」，失敗的後果沒寫量，只寫 resist。
- 不寫：`guards`（G 標記的敵人設計書沒寫）、`reinforce`（增援的敵人沒寫）、`memory`（記憶旗標沒列清單）、水下殘骸的氧氣 hazard（DC 沒寫）。逐項在 unresolved。

area（SITES 11、11.1；LAYOUTS 的任務區域第 13、14、35～39、45～47 節）
- 骨架（名字、區、地圖、光、刷新、入口、M／P／L 的 kind）：maps.convert_layouts 的 `areas`；
- 等級、requires、M 的敵人與勢力與掩體、P 的名字與後果、L 的給法：SITES 11.1 每個區域那一段的資料行與表。
  敵人寫成 `{ from: enemy, id, grade }`（羅馬數字 I～V → 1～5）；「各一」每種一個；陷阱的 `fail` 是 `hp` 的減量，「再 `fight: k`」寫 `fight`；
  藏貨 `table` 的每一列 `{ weight, give }`（C$ → `cash`，物品 → `item`）、`give` 固定給。
- 「資料之後補」的（`flood.tide`、`rotate`、`flood.state`）設計書沒寫值，不寫。

用法：python3 -I tools/import/world_sites.py [--out DIR]
"""
from __future__ import annotations

import argparse
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from world_common import (HERE, OUT, ROOT, clean, district_ids, first_int, load_dict, load_doc, md, mk_src, read_json, tick, ticks,  # noqa: E402
                          unres, validate, write_out)
import maps  # noqa: E402

TOOL = 'tools/import/world_sites.py'
ROMAN = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5}
HAZARD_T9 = {'strain_per_stage': 10, 'resist': {'attr': 'resolve', 'skill': 'composure', 'dc': 13}, 'fail': {'immersion': 2}}
HAZARD_MECH = {'resist': {'attr': 'reflex', 'skill': 'athletics', 'dc': 13}}


def _floor_access(sdoc, hs, site_id: str) -> tuple[list[str], int]:
    """該要地那一節「層」表的「權限層」欄（照順序）。"""
    sec = next((h for h in hs if h.level == 3 and f'`{site_id}`' in '\n'.join(l for _, l in sdoc.span(h.line + 1, h.line + 3))), None)
    if sec is None:
        return [], 0
    for t in md.tables(sdoc, sec.line, sec.end, hs):
        if t.header[:1] == ['層'] and '權限層' in t.header:
            return [clean(r.by['權限層']) for r in t.rows if r.ok], t.line
    return [], 0


def convert_sites(root: str = ROOT, out: str = OUT) -> dict:
    sdoc = load_doc('SITES', root)
    hs = md.headings(sdoc)
    names = district_ids()
    owners = load_dict('site_owners')['owners']
    sent = load_dict('site_entries')['entries']
    lay = maps.convert_layouts(root=root)
    mapsby = {e['id']: e for e in lay['entries']}
    blocks = {b['id']: b for b in read_json('block.json', out)}
    unresolved: list = []
    entries, src = [], {}
    sec10 = next(h for h in hs if h.text.startswith('10. 要地一覽'))
    used = set()
    for t in md.tables(sdoc, sec10.line, sec10.end, hs):
        if t.header[:2] != ['要地', 'id']:
            continue
        for r in t.rows:
            sid = tick(r.by['id'])
            e: dict = {'id': sid, 'name': clean(r.by['要地']), 'district': names.get(clean(r.by['區']))}
            g = first_int(clean(r.by['資料的 `grade`']))
            if g is not None:
                e['grade'] = g
            main = clean(r.by['主'])
            if main.startswith('（') or main.startswith('('):
                unresolved.append(unres('site', sid, 'field-skipped', r.line, main, '主欄在括號裡：無主或有爭議（DISTRICTS 1.3），不寫 owner'))
            else:
                key = next((k for k in sorted(owners, key=len, reverse=True) if main.startswith(k)), None)
                if key:
                    e['owner'] = owners[key]
                else:
                    unresolved.append(unres('site', sid, 'dict-miss', r.line, main, '主欄的勢力名對不到 faction id（dict/site_owners.json）'))
            mid = 'map_' + sid
            m = mapsby.get(mid)
            if m is None:
                unresolved.append(unres('site', sid, 'ref-missing', r.line, mid, 'LAYOUTS 沒有這處要地的版面', True))
                continue
            e['map'] = mid
            acc, aline = _floor_access(sdoc, hs, sid)
            sheets = m['sheets']
            floors = []
            for i, sh in enumerate(sheets):
                f = {'id': sh['id'], 'name': sh['name']}
                if len(acc) == len(sheets) and acc[i]:
                    f['access'] = acc[i]
                if sid == 'st_tower9':
                    f['hazard'] = dict(HAZARD_T9)
                elif sid == 'st_mech_layer':
                    f['hazard'] = {'resist': dict(HAZARD_MECH['resist'])}
                floors.append(f)
            if len(acc) != len(sheets):
                unresolved.append(unres('site', sid, 'field-mismatch', aline or r.line, f'層表 {len(acc)} 列、圖 {len(sheets)} 張', '各層的「權限層」對不上圖的層數，access 不寫'))
            e['floors'] = floors
            ents = []
            for sh in sheets:
                for c in sh.get('cells', []):
                    if c['mark'] != 'E':
                        continue
                    key = f'{sid}/{sh["id"]}/{c["id"]}'
                    d = sent.get(key)
                    used.add(key)
                    if d is None:
                        unresolved.append(unres('site', sid, 'dict-miss', r.line, key, 'dict/site_entries.json 沒有這個入口（from 必填）', True))
                        continue
                    frm = d['from']
                    if 'block' in frm:
                        b = blocks.get(frm['block'])
                        if b is None or frm['facility'] not in (b.get('facilities') or {}):
                            unresolved.append(unres('site', sid, 'ref-missing', d['src']['line'], key, f'入口的 from {frm} 不是街區的設施', True))
                            continue
                    it = {'id': c.get('kind') or c['id'], 'name': c['name'], 'from': frm, 'land': {'floor': sh['id'], 'at': c['id']}}
                    if 'requires' in d:
                        it['requires'] = d['requires']
                    if 'alarm_minutes' in d:
                        it['alarm_minutes'] = d['alarm_minutes']
                    ents.append(it)
                    if d.get('note'):
                        unresolved.append(unres('site', sid, 'approx', d['src']['line'], key, d['note']))
            e['entries'] = ents
            entries.append(e)
            src[sid] = mk_src('SITES', '10. 要地一覽', r.line)
    for k in sent:
        if k not in used:
            unresolved.append(unres('site', k.split('/')[0], 'dict-stale', sent[k]['src']['line'], k, 'dict/site_entries.json 的入口在 LAYOUTS 地圖上找不到 E 標記'))
    unresolved.append(unres('site', '*', 'field-skipped', 0, 'guards、reinforce、memory', '各層 G 標記的守衛敵人、增援的敵人、記憶旗標清單設計書沒寫（只有敵人類型的文字描述）；不寫，不猜。警報增援只有時間（alarm_minutes），沒有敵人'))
    unresolved.append(unres('site', 'st_wreck', 'field-skipped', 0, '氧氣 hazard', '「氧氣近似成各層 hazard.resist（體格＋運動，失敗加感載）」沒寫 DC 與感載量（resist.dc 必填），不寫'))
    unresolved.append(unres('site', 'st_mech_layer', 'field-skipped', 0, 'hazard.fail', '「失敗加感載」沒寫量，只寫 resist（反應＋運動 DC 13）；fail 不寫'))
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


# ---- area ----

_FOE = re.compile(r'([^、，`（]+?)\s*`(en_[a-z0-9_]+)`\s*[（(]([IVX]+)[）)]')
_COUNT = re.compile(r'(各一|一個|各二|兩個)')


def _foes(text: str) -> list[dict]:
    m = re.search(r'`foes`[：:]\s*(.*?)(?:；|$)', text)
    body = m.group(1) if m else ''
    out = []
    for fm in _FOE.finditer(body):
        out.append({'from': 'enemy', 'id': fm.group(2), 'grade': ROMAN[fm.group(3)]})
    return out


def _gives(text: str) -> list[dict]:
    """「C$30（權重 3）、急救凝膠 I `it_medgel_1`（2）、…」→ [(weight, effect)]。"""
    body = re.sub(r'^.*?`(?:table|give)`[：:]\s*', '', text)
    body = re.sub(r'（「.*?」.*$', '', body)   # 備註括號
    out = []
    parts = re.split(r'、(?![^（]*）)', body)
    for p in parts:
        p = p.strip().rstrip('。')
        mc = re.match(r'^C\$(\d+)\s*[（(](?:權重\s*)?(\d+)[）)]?', p) or re.match(r'^C\$(\d+)\s*$', p)
        if mc:
            w = int(mc.group(2)) if mc.lastindex and mc.lastindex >= 2 else None
            out.append({'weight': w, 'give': [{'kind': 'cash', 'amount': int(mc.group(1))}]})
            continue
        mi = re.search(r'`([a-z0-9_]+)`\s*[（(](\d+)[）)]', p)
        if mi:
            out.append({'weight': int(mi.group(2)), 'give': [{'kind': 'item', 'id': mi.group(1), 'qty': 1}]})
    return out


def convert_areas(root: str = ROOT, out: str = OUT) -> dict:
    sdoc = load_doc('SITES', root)
    hs = md.headings(sdoc)
    names = district_ids()
    lay = maps.convert_layouts(root=root)
    base = {a['id']: a for a in lay['areas']}
    sec = next(h for h in hs if h.text.startswith('11.1 十個任務區域'))
    unresolved: list = []
    entries, src = [], {}
    # 每個區域：標題行 **名**（`ar_x`，…）＋緊接的表
    lines = sdoc.span(sec.line, sec.end)
    heads = [(n, l) for n, l in lines if re.match(r'^\*\*[^*]+\*\*（`ar_[a-z0-9_]+`', l)]
    for hi, (n, l) in enumerate(heads):
        aid = tick(l)
        b = base.get(aid)
        if b is None:
            unresolved.append(unres('area', aid, 'ref-missing', n, aid, 'LAYOUTS 沒有這個任務區域的骨架', True))
            continue
        e = {'id': aid, 'name': b['name'], 'district': b.get('district'), 'map': b['map']}
        mg = re.search(r'`grade:\s*(\d)`', l)
        if mg:
            e['grade'] = int(mg.group(1))
        else:
            unresolved.append(unres('area', aid, 'design-pending', n, l[:40], 'SITES 11.1 沒寫 grade', True))
        for k in ('entrance', 'light', 'refresh'):
            if b.get(k) is not None:
                e[k] = b[k]
        # 刷新的 days：標題行「`days: 28`」「（`days: 1`）」
        if 'refresh' in e and e['refresh'].get('mode') in ('days', 'regen'):
            md_ = re.search(r'`days:\s*(\d+)`', l) or re.search(r'refresh:\s*regen`（`days:\s*(\d+)`', l)
            if md_:
                e['refresh'] = dict(e['refresh'], days=int(md_.group(1)))
        if e.get('refresh', {}).get('mode') == 'state':
            if '淹水' in l:
                e['refresh'] = dict(e['refresh'], state='flood')
                unresolved.append(unres('area', aid, 'approx', n, 'refresh.state', 'SITES 11.1 寫「每次淹水重擺」沒寫狀態 id；照 DOWNTIME 6.2「淹水」的區域狀態 id `flood`（engine/data/rules/district_states.json）'))
            else:
                unresolved.append(unres('area', aid, 'design-pending', n, 'refresh.state', '刷新是 state 但沒寫是哪一種區域狀態', True))
        if re.search(r'requires`：野良好感\s*≥\s*(\d+)', l):
            v = int(re.search(r'requires`：野良好感\s*≥\s*(\d+)', l).group(1))
            e['requires'] = {'kind': 'favor', 'key': 'nora', 'min': v}
        # 表
        end = heads[hi + 1][0] if hi + 1 < len(heads) else sec.end
        enc, trp, cch = {}, {}, {}
        for t in md.tables(sdoc, n, end, hs):
            if not t.header or '記號 kind' not in t.header[0]:
                continue
            for r in t.rows:
                if not r.ok:
                    continue
                kcell = r.cells[0]
                kind = tick(kcell)
                mm = re.search(r'（([MPL])）', kcell)
                body = r.cells[2]
                if not (kind and mm):
                    continue
                mk = mm.group(1)
                if mk == 'M':
                    foes = _foes(body)
                    ent = {}
                    if foes:
                        ent['foes'] = foes
                    fm = re.search(r'`faction:\s*([a-z_]+)`', body)
                    if fm:
                        ent['faction'] = fm.group(1)
                    cm = re.search(r'`cover:\s*([a-z_]+)`', body)
                    if cm:
                        ent['cover'] = cm.group(1)
                    if not foes:
                        unresolved.append(unres('area', aid, 'design-pending', r.line, kind, 'M 沒寫敵人（foes 必填）', True))
                    enc[kind] = ent
                elif mk == 'P':
                    ent = {}
                    nm = re.search(r'`name`「([^」]+)」', body)
                    if nm:
                        ent['name'] = nm.group(1)
                    hp = re.search(r'`hp`\s*[−-](\d+)', body)
                    if hp:
                        ent['fail'] = [{'kind': 'hp', 'amount': -int(hp.group(1))}]
                    else:
                        unresolved.append(unres('area', aid, 'design-pending', r.line, kind, 'P 沒寫後果（fail 必填）', True))
                    ft = re.search(r'`fight:\s*([a-z_]+)`', body)
                    if ft:
                        ent['fight'] = ft.group(1)
                    trp[kind] = ent
                else:
                    ent = {}
                    gs = _gives(body)
                    if '`table`' in body and gs:
                        ent['table'] = [{'weight': g['weight'], 'give': g['give']} for g in gs]
                    elif '`give`' in body:
                        mcash = re.search(r'C\$(\d+)', body)
                        ent['give'] = [{'kind': 'cash', 'amount': int(mcash.group(1))}] if mcash else []
                        mem = re.search(r'`memory`「([^」]+)」', body)
                        if mem:
                            ent['give'] = ent['give'] + [{'kind': 'memory', 'text': mem.group(1)}]
                        if not ent['give']:
                            del ent['give']
                            unresolved.append(unres('area', aid, 'design-pending', r.line, kind, 'L 的 give 沒有可轉的東西', True))
                    else:
                        unresolved.append(unres('area', aid, 'design-pending', r.line, kind, 'L 沒寫給的東西（give 或 table 必填）', True))
                    cch[kind] = ent
        if enc:
            e['encounters'] = enc
        if trp:
            e['traps'] = trp
        if cch:
            e['caches'] = cch
        # 版面上有的 kind 設計書沒寫
        for tgt, got in (('encounters', enc), ('traps', trp), ('caches', cch)):
            for k in b.get(tgt, {}):
                if k not in got:
                    unresolved.append(unres('area', aid, 'design-pending', n, f'{tgt}.{k}', '版面上有這個記號 kind，SITES 11.1 沒寫它的資料', True))
        entries.append(e)
        src[aid] = mk_src('SITES', '11.1 十個任務區域的資料', n)
    for aid in base:
        if aid not in src:
            unresolved.append(unres('area', aid, 'design-pending', 0, aid, 'LAYOUTS 有這個區域的版面，SITES 11.1 沒有資料行', True))
    unresolved.append(unres('area', '*', 'field-skipped', 0, 'flood、rotate、flood.state', '設計書寫「資料之後補」（走私洞的 flood.tide、荒地邊緣的 rotate、排水道的 flood.state），沒有值，不寫'))
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='SITES、LAYOUTS → site、area')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    s = convert_sites(out=a.out)
    # 區域要用到的 block 已經在 out/block.json
    ar = convert_areas(out=a.out)
    sv = validate('site', [e for e in s['entries'] if not any(u['id'] == e['id'] and u.get('hold') for u in s['unresolved'])], s['src'])
    av = validate('area', [e for e in ar['entries'] if not any(u['id'] == e['id'] and u.get('hold') for u in ar['unresolved'])], ar['src'])
    write_out('site', sv, s['unresolved'], TOOL, a.out)
    write_out('area', av, ar['unresolved'], TOOL, a.out)
    print(f'site：{len(sv["entries"])} 筆（沒過欄位表 {len(sv["rejected"])}）；area：{len(av["entries"])} 筆（沒過 {len(av["rejected"])}；hold {sum(1 for u in ar["unresolved"] if u.get("hold"))}）')
    return 0


if __name__ == '__main__':
    sys.exit(main())
