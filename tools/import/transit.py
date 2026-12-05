#!/usr/bin/env python3
"""DISTRICTS 1.2.1「公共交通」 → `transit_line`（import-plan 第 5 節第 3 步，工單 IMP-3-slice-a、IMP-3b-slice-a-rerun）。

文件補了「線的資料」兩張表（DOC-L-fields L7）：欄位表（線 id、名字、`kind`、每站、`wait`、`fare`、`pay`、`scan`、`faction`、`night`、`loop`）與站表（站 id「站名」；`block`、`at` 全是（待街區））。
轉換器讀這兩張表，（待補）（待平衡）（待街區）、「原文沒寫」的格子不寫：

- `stops[].block`、`stops[].at` 是必填，DISTRICTS 的站表全是（待街區）。IMP-20（AY8）起照名字到 LAYOUTS 找：街區版面上的設施 `F`
  名字是「線名「站名」」（例：地鐵紅線「蜂巢天井」），找到剛好一個就把街區 id 寫進 `block`、標記 id 寫進 `at`；
  找不到（街區還沒畫）、找到好幾個的，這一站不寫，**只要有一站沒填，整條線就不進包**，進 rejected、unresolved 標「設計書待街區」。
- 其他欄位取表上的值，寫進 `transit_line.partial.json`：id、name、kind、stops（id、name）、minutes_per_stop、wait、fare、pay（只收 cred、cash；渡輪的「人情」不是合法的值，記 unresolved，架構師）、
  scan（強度（待平衡）、原文沒寫的不寫）、faction（待補的不寫）、night（原文沒寫的不寫）、loop。
- 浮空計程車與自己的車不是線，不轉。`transit_rule` 在規則包，不轉。

用法：python3 -I tools/import/transit.py [--out DIR]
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
import maps  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
DOC = 'docs/world/DISTRICTS.md'
TOOL = 'tools/import/transit.py'
BATCH = 3
KIND = {'地鐵': 'metro', '輕軌': 'light_rail', '巴士': 'bus', '渡輪': 'ferry'}


def _tick(cell: str) -> str:
    return md.strip_md(cell).strip().strip('`').strip()


def convert(doc_path: str | None = None, markers: dict | None = None) -> dict:
    """markers：F 的名字 → [{block, at}]（`maps.stop_markers()`；沒給就讀 LAYOUTS）。"""
    markers = maps.stop_markers() if markers is None else markers
    doc = md.load(doc_path or os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    h = next(x for x in hs if x.level == 3 and x.text.startswith('1.2.1'))
    tabs = md.tables(doc, h.line, h.end, hs)
    t = next(x for x in tabs if x.header[:2] == ['交通', '路線'])
    ft = next((x for x in tabs if x.header[:2] == ['線 id', '名字']), None)
    st = next((x for x in tabs if x.header[:2] == ['線', '站（照行車順序：站 id「站名」，`block`／`at` 都是（待街區））'] or (x.header and x.header[0] == '線' and len(x.header) == 2)), None)
    lines, unresolved, skipped = [], [], {}
    # 散文表：略過不是線的交通（浮空計程車、自己的車）
    for r in t.rows:
        if not r.ok:
            continue
        name = md.strip_md(r.by['交通'])
        if not any(k in name for k in KIND):
            skipped[name] = {'line': r.line, 'reason': '不是固定的線（浮空計程車與自己的車：transit_rule 與 vehicles 處理）'}
    if ft is None:
        unresolved.append({'kind': 'transit_line', 'id': '*', 'class': 'design-pending', 'hold': True, 'line': h.line, 'text': '線的資料', 'reason': '設計書待補：1.2.1 沒有「線的資料」欄位表'})
        return {'lines': [], 'unresolved': unresolved, 'skipped': skipped}
    stops_by: dict[str, list] = {}
    for r in (st.rows if st else []):
        if not r.ok:
            continue
        lid = _tick(r.cells[0])
        out = []
        for m in re.finditer(r'`([a-z0-9_]+)`「(.+?)」', r.cells[1]):
            out.append({'id': m.group(1), 'name': m.group(2)})
        stops_by[lid] = out
    for r in ft.rows:
        if not r.ok:
            continue
        g = {k: r.by[k] for k in r.by}
        key = lambda *w: next(k for k in g if all(x in k for x in w))  # noqa: E731
        lid = _tick(r.cells[0])
        e: dict = {'id': lid, 'name': md.strip_md(r.cells[1]), 'line': r.line, '_state': {}}

        def bad(field, cls, why, hold=True):
            e['_state'][field] = why
            unresolved.append({'kind': 'transit_line', 'id': lid, 'class': cls, 'hold': hold, 'line': r.line, 'text': field, 'reason': why})

        k = _tick(g[key('kind')])
        if k in ('metro', 'light_rail', 'bus', 'ferry'):
            e['kind'] = k
        else:
            bad('kind', 'dict-miss', f'kind「{k}」不是 metro、light_rail、bus、ferry')
        m = re.match(r'^\s*(\d+)', _tick(g[key('每站（分）')]))
        if m:
            e['minutes_per_stop'] = int(m.group(1))
        else:
            bad('minutes_per_stop', 'design-pending', '設計書待補：每站的分鐘讀不出來')
        wc = g[key('wait')]
        mw = re.search(r'\[\s*(\d+)\s*,\s*(\d+)\s*\]', wc)
        if mw and not pending.has_pending(wc):
            e['wait'] = [int(mw.group(1)), int(mw.group(2))]
        else:
            bad('wait', 'design-pending', '設計書待補：wait 沒有 [最少, 最多]')
        fc = g[key('fare')]
        mf = re.search(r'起跳\s*(\d+)、每站\s*(\d+)', fc)
        if mf and not pending.has_pending(fc):
            e['fare'] = {'base': int(mf.group(1)), 'per_stop': int(mf.group(2))}
        else:
            bad('fare', 'design-pending', '設計書待補：fare 讀不出「起跳 N、每站 M」')
        pc = g[key('pay')]
        toks = [x for x in re.findall(r'`([a-z]+)`', re.sub(r'（.*?）', '', pc)) if x in ('cred', 'cash')]
        if toks:
            e['pay'] = list(dict.fromkeys(toks))
        else:
            bad('pay', 'design-pending', '設計書待補：pay 沒有 cred、cash')
        if '人情' in pc:
            unresolved.append({'kind': 'transit_line', 'id': lid, 'class': 'field-mismatch', 'hold': False, 'line': r.line, 'text': '人情',
                               'reason': '原文收「人情」，`pay` 只有 cred、cash（架構師：要不要加付款方式）；pay 只寫 cred、cash 的部分'})
        sc = g[key('scan')]
        ms = re.match(r'^\s*`?(\d)`?', sc)
        if ms and not sc.strip().startswith('有'):
            e['scan'] = int(ms.group(1))
        else:
            unresolved.append({'kind': 'transit_line', 'id': lid, 'class': 'design-pending', 'hold': False, 'line': r.line, 'text': 'scan', 'reason': f'掃橋強度不寫（{md.strip_md(sc)[:30]}）：待平衡或原文沒寫（scan 選填）'})
        fa = g[key('faction')]
        mfa = re.search(r'`([a-z]+)`', fa)
        if mfa and '待補' not in fa:
            e['faction'] = mfa.group(1)
        else:
            unresolved.append({'kind': 'transit_line', 'id': lid, 'class': 'design-pending', 'hold': False, 'line': r.line, 'text': 'faction', 'reason': 'faction 不寫（待補或沒有；選填）'})
        nc = g[key('night')]
        mn = re.match(r'^\s*`(true|false)`', nc)
        if mn:
            e['night'] = mn.group(1) == 'true'
        else:
            unresolved.append({'kind': 'transit_line', 'id': lid, 'class': 'design-pending', 'hold': False, 'line': r.line, 'text': 'night', 'reason': 'night 不寫（原文沒寫；選填）'})
        lc = _tick(g[key('loop')])
        if lc in ('是', '否'):
            e['loop'] = lc == '是'
        stops = stops_by.get(lid)
        if stops and len(stops) >= 2:
            e['stops'] = []
            miss = []
            for s_ in stops:
                hit = markers.get(f'{e["name"]}「{s_["name"]}」', [])
                if len(hit) == 1:
                    e['stops'].append({**s_, **hit[0]})
                else:
                    e['stops'].append({**s_, 'block': None, 'at': None})
                    miss.append(s_['name'] + ('（找到好幾個）' if hit else ''))
                    unresolved.append({'kind': 'transit_line', 'id': lid, 'class': 'ambiguous' if hit else 'design-pending', 'hold': True, 'line': r.line,
                                       'text': f'{e["name"]}「{s_["name"]}」', 'reason': 'LAYOUTS 的街區上找到好幾個同名的設施 F，這一站不寫' if hit else
                                       'LAYOUTS 的街區上沒有這個站的設施 F（那塊街區還沒畫；設計書待街區），這一站的 block、at 不寫'})
            e['_found'] = len(stops) - len(miss)
            if miss:
                e['_state']['stops[].block、at'] = f'設計書待街區：{len(stops)} 站裡 {len(miss)} 站在 LAYOUTS 找不到設施（{"、".join(miss)}）；stops 的 block、at 必填，這條線不進包'
            else:
                e.pop('_found')
        else:
            bad('stops', 'design-pending', '設計書待補：站表讀不出至少兩站')
        lines.append(e)
    return {'lines': lines, 'unresolved': unresolved, 'skipped': skipped}


def doc_ids(root: str = ROOT) -> dict:
    return {x['id']: {'line': x['line'], 'title': x['name']} for x in convert(os.path.join(root, DOC))['lines']}


def pack_entries(r: dict) -> tuple[list, dict, dict]:
    """`convert()` 的結果 → (進包的筆, 出處, 沒進包的)。整條線每一站都找到設施、欄位表過了的才進包（有 `_state` 的整條不進）。
    `main()` 與 `build_slice_a.py` 共用（IMP-23、BE4）。"""
    table = schema.load_schema('transit_line')
    entries, src, rejected = [], {}, {}
    for x in r['lines']:
        if x['_state']:
            rejected[x['id']] = {'kind': 'design-pending', 'problems': [{'path': f'行 {x["line"]}', 'msg': '；'.join(f'{k}：{v}' for k, v in x['_state'].items())}]}
            continue
        e = {k: v for k, v in x.items() if k not in ('line', '_state', '_found')}
        probs = schema.check_entry(table, e)
        if probs:
            rejected[x['id']] = {'kind': 'schema', 'problems': probs}
            continue
        entries.append(e)
        src[x['id']] = {'doc': DOC, 'section': '1.2.1 公共交通（線的資料＋站；站的街區與標記取自 docs/content/LAYOUTS.md）', 'line': x['line']}
    return entries, src, rejected


def ref_problems(entries: list, layouts: dict | None = None, special_map_ids: set | None = None) -> list[str]:
    """交通線的引用檢查（IMP-23、BE4）：每一站的 `block` 是 LAYOUTS 畫好的街區或橋接區（有對應的 `map_<id>`；給了 `special_map_ids` 就
    查它在不在包裡）、`at` 是那張圖上的設施 F、F 的名字是「線名「站名」」、同一條線的站 id 不重複。引擎的 `block` 內容要等切片 C，
    check-pack 看不到這一層，這裡先補。回傳問題清單（空的就是都過）。"""
    layouts = layouts or maps.convert_layouts()
    fac = {b: {f['id']: f['name'] for f in fs} for b, fs in layouts['facilities'].items()}
    out: list[str] = []
    for e in entries:
        seen: set[str] = set()
        for s in e['stops']:
            at = f'{e["id"]}／{s["name"]}'
            if s['id'] in seen:
                out.append(f'{at}：站 id {s["id"]} 重複')
            seen.add(s['id'])
            if s['block'] not in fac:
                out.append(f'{at}：block {s["block"]} 不是 LAYOUTS 畫好的街區或橋接區')
                continue
            if special_map_ids is not None and f'map_{s["block"]}' not in special_map_ids:
                out.append(f'{at}：包裡沒有 map_{s["block"]}')
            if s['at'] not in fac[s['block']]:
                out.append(f'{at}：{s["block"]} 沒有設施 {s["at"]}')
            elif fac[s['block']][s['at']] != f'{e["name"]}「{s["name"]}」':
                out.append(f'{at}：{s["block"]} 的 {s["at"]} 叫「{fac[s["block"]][s["at"]]}」，不是「{e["name"]}「{s["name"]}」」')
    return out


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='DISTRICTS 1.2.1 → transit_line（站照 LAYOUTS 的 F 填；有站還沒畫的線只出 partial）')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--doc', default=None)
    a = ap.parse_args(argv)
    r = convert(a.doc)
    batch = {'batch': BATCH, 'date': '2026-12-05', 'tool': TOOL, 'unresolved': len(r['unresolved'])}
    entries, src, rejected = pack_entries(r)
    pack.write_kind(a.out, 'transit_line', entries, src, batch)
    with open(os.path.join(a.out, 'transit_line.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': r['unresolved'], 'skipped': r['skipped'], 'rejected': rejected}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    part = [x for x in r['lines'] if x['_state']]
    with open(os.path.join(a.out, 'transit_line.partial.json'), 'w', encoding='utf-8') as f:
        json.dump({'_note': '機械取得的欄位；_state 標必填欄沒有值的原因（stops 的 block、at：在 LAYOUTS 找得到設施 F 的站已填，街區還沒畫的站是 null）。', 'entries': part}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    filled = sum(1 for x in r['lines'] for s in x['stops'] if s.get('at')) if r['lines'] else 0
    total = sum(len(x['stops']) for x in r['lines'] if x.get('stops'))
    print(f'transit_line：{len(entries)} 筆進包（文件 {len(r["lines"])} 條線；站 {filled}／{total} 填了 block、at；partial {len(part)}；略過 {len(r["skipped"])} 種不是線的交通）')
    return 0


if __name__ == '__main__':
    sys.exit(main())
