#!/usr/bin/env python3
"""城市的大事：LIFE 8.2.1 的兩張表 → `city_event`（工單 0cs-1B；DATA 第 18 節）。

資料來源：docs/world/LIFE.md 8.2.1「大事的資料表」
- 第一張（表頭第一欄 `id`、有「進行中的說明」）：id、name、text、announce_days、days、districts、states、opinion_card、soon_flags、cooldown_days。
- 第二張（表頭有「怎麼開始」）：start（一個 JSON；`—` 是沒有，只由效果開）。
照原樣轉寫：沒寫（`—`）的欄不補預設；查不到的區、區域狀態、輿論卡記進 unresolved 並整筆放著（hold）。
欄位表 engine/data/schemas/city_event.json 由 1A 交；還沒有時不驗欄位表（印一行說明），有了就驗。

用法：python3 -I tools/import/city_events.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from lib import md, pack, schema  # noqa: E402
from world_common import OUT, ROOT, clean, district_ids, ticks, unres  # noqa: E402

TOOL = 'tools/import/city_events.py'
DOC = 'docs/world/LIFE.md'
SECTION = '8.2.1 大事的資料表'
ID_RE = re.compile(r'^[a-z0-9][a-z0-9_]{0,63}$')
DASH = {'', '—', '-', '－'}
STATES_FILE = os.path.join(ROOT, 'engine', 'data', 'rules', 'district_states.json')
OPINION_MODEL = os.path.join(ROOT, 'engine', 'src', 'features', 'opinion', 'model.ts')


def _is_dash(s: str) -> bool:
    return clean(s) in DASH


def _known_states() -> set[str]:
    with open(STATES_FILE, encoding='utf-8') as f:
        return {e['id'] for e in json.load(f)}


def _known_cards() -> set[str]:
    """內建的城市事件卡（features/opinion/model.ts 的 id: 'city_…'）。"""
    with open(OPINION_MODEL, encoding='utf-8') as f:
        return set(re.findall(r"id:\s*'(city_[a-z_]+)'", f.read()))


def _days(cell: str):
    c = clean(cell)
    m = re.fullmatch(r'(\d+)\s*[～~\-]\s*(\d+)', c)
    if m:
        return [int(m.group(1)), int(m.group(2))]
    if re.fullmatch(r'\d+', c):
        return int(c)
    raise ValueError(f'天數「{c}」不是整數或「最少～最多」')


def _int_or_none(cell: str, what: str):
    if _is_dash(cell):
        return None
    c = clean(cell)
    if not re.fullmatch(r'\d+', c):
        raise ValueError(f'{what}「{c}」不是整數')
    return int(c)


def _parse_start(cell: str):
    if _is_dash(cell):
        return None
    m = re.search(r'`(\{.*\})`', cell)
    if not m:
        raise ValueError(f'start 要寫成反引號包起來的 JSON：{cell}')
    v = json.loads(m.group(1))
    if not isinstance(v, dict):
        raise ValueError('start 不是物件')
    return v


def _find_tables(doc: md.Doc):
    hs = md.headings(doc)
    sec = next((h for h in hs if h.text.startswith('8.2.1 ')), None)
    if sec is None:
        raise SystemExit('LIFE.md 找不到「8.2.1 大事的資料表」')
    tabs = md.tables(doc, sec.line, sec.end, hs)
    main = next((t for t in tabs if len(t.header) > 1 and t.header[0] == '`id`' and any('進行中的說明' in h for h in t.header)), None)
    start = next((t for t in tabs if len(t.header) > 1 and t.header[0] == '`id`' and any('怎麼開始' in h for h in t.header)), None)
    if main is None or start is None:
        raise SystemExit('8.2.1 要有「進行中的說明」與「怎麼開始」兩張表')
    return sec, main, start


def _col(header: list[str], key: str) -> int:
    for i, h in enumerate(header):
        if f'`{key}`' in h:
            return i
    raise SystemExit(f'表頭沒有「{key}」：{header}')


def convert(root: str = ROOT) -> dict:
    doc = md.load(os.path.join(root, DOC))
    sec, main, start_t = _find_tables(doc)
    dids = set(district_ids().values())
    states_ok = _known_states()
    cards_ok = _known_cards()
    entries, src, unresolved = [], {}, []

    starts: dict[str, tuple[dict | None, int]] = {}
    for r in start_t.rows:
        if not r.ok:
            continue
        sid = (ticks(r.cells[0]) or [''])[0]
        try:
            starts[sid] = (_parse_start(r.cells[1]), r.line)
        except (ValueError, json.JSONDecodeError) as ex:
            unresolved.append(unres('city_event', sid, 'parse', r.line, r.cells[1], f'start 讀不出來：{ex}', hold=True))

    h = main.header
    ci = {k: _col(h, k) for k in ('text', 'announce_days', 'days', 'districts', 'states', 'opinion_card', 'soon_flags', 'cooldown_days')}
    seen = set()
    for r in main.rows:
        if not r.ok:
            unresolved.append(unres('city_event', None, 'parse', r.line, '', '欄數和表頭對不上', hold=True))
            continue
        c = r.cells
        eid = (ticks(c[0]) or [''])[0]
        try:
            if not ID_RE.match(eid):
                raise ValueError(f'id「{eid}」不是小寫英數底線')
            if eid in seen:
                raise ValueError(f'id「{eid}」重複')
            seen.add(eid)
            e: dict = {'id': eid, 'name': clean(c[1]), 'text': clean(c[ci['text']])}
            a = _int_or_none(c[ci['announce_days']], '預告天數')
            if a is not None:
                e['announce_days'] = a
            e['days'] = _days(c[ci['days']])
            ds = [] if _is_dash(c[ci['districts']]) else ticks(c[ci['districts']])
            bad = [d for d in ds if d not in dids]
            if bad:
                raise ValueError(f'區 {bad} 查不到（區 id 照 dict/districts.json）')
            if ds:
                e['districts'] = ds
            sts = [] if _is_dash(c[ci['states']]) else ticks(c[ci['states']])
            bad = [s for s in sts if s not in states_ok]
            if bad:
                raise ValueError(f'區域狀態 {bad} 查不到（engine/data/rules/district_states.json）')
            if sts:
                e['states'] = [{'state': s} for s in sts]
            if not ds and sts:
                raise ValueError('寫了區域狀態卻沒寫區（引擎載入錯誤）')
            if not _is_dash(c[ci['opinion_card']]):
                card = (ticks(c[ci['opinion_card']]) or [''])[0]
                if card not in cards_ok:
                    raise ValueError(f'輿論卡「{card}」查不到（features/opinion/model.ts）')
                e['opinion_card'] = card
            if not _is_dash(c[ci['soon_flags']]):
                e['soon_flags'] = ticks(c[ci['soon_flags']])
            cd = _int_or_none(c[ci['cooldown_days']], '冷卻天數')
            if cd is not None:
                e['cooldown_days'] = cd
            st, st_line = starts.get(eid, (None, 0))
            if eid not in starts:
                raise ValueError('第二張表（怎麼開始）沒有這一件')
            if st is not None:
                e['start'] = st
        except ValueError as ex:
            unresolved.append(unres('city_event', eid, 'invalid', r.line, clean(c[1]), str(ex), hold=True))
            continue
        entries.append(e)
        src[eid] = {'doc': DOC, 'section': SECTION, 'line': r.line, 'start_line': st_line}
    for sid in starts:
        if sid not in seen:
            unresolved.append(unres('city_event', sid, 'invalid', starts[sid][1], '', '第二張表有這一件、第一張表沒有', hold=True))
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def validate_schema(r: dict) -> tuple[list[dict], dict, bool]:
    """有欄位表就驗；沒過的放著。回傳（通過的筆、被擋的、有沒有驗）。"""
    path = os.path.join(schema.SCHEMA_DIR, 'city_event.json')
    if not os.path.exists(path):
        return r['entries'], {}, False
    table = schema.load_schema('city_event')
    ok, rejected = [], {}
    for e in r['entries']:
        probs = schema.check_entry(table, e)
        if probs:
            rejected[e['id']] = {'kind': 'schema', 'problems': probs}
        else:
            ok.append(e)
    return ok, rejected, True


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='LIFE 8.2.1 → city_event')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    r = convert()
    ok, rejected, checked = validate_schema(r)
    for i, v in rejected.items():
        r['unresolved'].append(unres('city_event', i, 'schema', 0, '', '；'.join(f'{p["path"]}：{p["msg"]}' for p in v['problems']), hold=True))
    keep = {e['id'] for e in ok}
    src = {i: s for i, s in r['src'].items() if i in keep}
    batch = {'batch': '0cs-1B', 'tool': TOOL, 'doc': DOC, 'section': SECTION, 'count': len(ok), 'schema_checked': checked, 'unresolved': len(r['unresolved'])}
    pack.write_kind(a.out, 'city_event', ok, src, batch)
    with open(os.path.join(a.out, 'city_event.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': r['unresolved'], 'skipped': {}, 'rejected': rejected}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'city_event：{len(ok)} 筆（欄位表{"已驗" if checked else "還沒有，未驗"}；unresolved {len(r["unresolved"])}）→ {a.out}')
    for u in r['unresolved']:
        print(' ', u['id'], u['reason'])
    return 0


if __name__ == '__main__':
    sys.exit(main())
