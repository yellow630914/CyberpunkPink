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

寫（讀 out/ 現有的檔改完寫回；重跑結果一樣：先拿掉上一次加的筆，再加）：
- out/district.json、block.json、net_site.json：加這一批的筆，出處照設計書的行；`_batch` 多一個 `sea_fixed` 記錄。
- out/facility_type.json：`clam_stall.reef_chart`、`pod_shop.dive`；出處記在那一筆的 `extra`。
- out/deck.json（新的種類檔，只有租用甲板一筆）。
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
from lib import md, pack, schema  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(HERE, 'out')
TOOL = 'tools/import/sea_fixed.py'
TICKET = '0cr'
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


def _kv(t) -> dict[str, tuple[str, int, str]]:
    """「欄位｜值｜說明」表 → { 欄位: (值的原文, 行號, 說明的原文) }。"""
    out = {}
    for r in t.rows:
        if r.ok and len(r.cells) >= 2:
            out[_clean(r.cells[0])] = (r.cells[1], r.line, r.cells[2] if len(r.cells) > 2 else '')
    return out


def _src(doc: str, section: str, line: int) -> dict:
    return {'doc': doc, 'section': section, 'line': line}


def convert(root: str = ROOT, layouts: dict | None = None) -> dict:
    """回 { district, block, net_site, deck: [筆], src: { 種類: { id: 出處 } }, facility: { id: { 欄位: (值, 出處) } }, unresolved }。"""
    un: list[dict] = []

    def bad(kind, id_, line, text, reason, hold=True):
        un.append({'kind': kind, 'id': id_, 'class': 'field-mismatch', 'hold': hold, 'line': line, 'text': text, 'reason': reason})

    res = {'district': [], 'block': [], 'net_site': [], 'deck': [], 'src': {'district': {}, 'block': {}, 'net_site': {}, 'deck': {}}, 'facility': {}, 'unresolved': un}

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
                    fac[f['id']] = {'type': f['kind'], 'name': f['name']}
                if fac:
                    b['facilities'] = fac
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

    # ---- 老攤的水道圖（SITES 16.1 的 clam_stall 那一列）----
    fsec = _section(shs, '16.1 ')
    ft = _table(sdoc, shs, fsec, ['設施', 'id', '功能'])
    crow = next((r for r in (ft.rows if ft else []) if r.ok and _tick(r.by.get('id', '')) == 'clam_stall'), None)
    m = re.search(r'`reef_chart:\s*\{\s*price:\s*(\d+),\s*reach:\s*([a-z]+)\s*\}`', crow.by.get('功能', '') if crow else '')
    if not m:
        bad('facility_type', 'clam_stall', crow.line if crow else 0, 'reef_chart', 'SITES 16.1 的 clam_stall 那一列讀不出「`reef_chart: { price: N, reach: wall }`」')
    else:
        res['facility']['clam_stall'] = {'reef_chart': ({'price': int(m.group(1)), 'reach': m.group(2)}, _src(SITES, fsec.text, crow.line))}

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
    # ---- 欄位表 ----
    for kind in ('district', 'block', 'net_site', 'deck'):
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
    note = {'tool': TOOL, 'ticket': TICKET, 'unresolved': len(res['unresolved'])}
    counts = {}
    for kind in ('district', 'block', 'net_site', 'deck'):
        counts[kind] = _merge(out, kind, res[kind], res['src'][kind], note)
    # 設施種類：照 id 補欄位（facility.py 已經寫好那一筆）
    fentries, fsrc = pack.read_kind(out, 'facility_type')
    by = {e['id']: e for e in fentries}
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
    ap = argparse.ArgumentParser(description='內海的固定地點（0cr）→ 合併進 out/ 的 district、block、net_site、facility_type，寫 deck')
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
