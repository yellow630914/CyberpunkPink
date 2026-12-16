#!/usr/bin/env python3
"""生命軌跡 → `lifepath_entry`（工單 IMP-60；待修清單 0；正式包以前沒有 lifepath_entry）。

出處：docs/content/LIFEPATH.md。每一節（標題「（`表`）」）有兩張表：
- 「結果」表（欄：id、名稱、預設的說法、結果、標籤、變成什麼）：result 是欄裡的 JSON，照原樣放進 `result`；標籤欄是 `tags`。
- 「照出身換說法」表（欄：id 與七個出身的名字）：每一格一句，進 `texts`（出身 id → 一句話）。
轉換器只做格式轉換與引用檢查，不補、不改數值：
- 出身名 → 出身 id：讀 out/origin.json 的 name；對不到的表頭整張不轉（unresolved）。
- result 裡的勢力（npc.faction_from、效果的 to／key）、特質（效果 perk 的 id）要在 out/faction.json、out/perk.json；查不到的整筆不寫。
- `result.series`（0cs-3B；一條生活系列的開頭）：要在 out/series.json 而且 kind 是 `life`，同一條結果要有 `npc`；不然整筆不寫。
- `result.clue` 可以多寫 `lead`（0cs-2B；線索 id）：要在 out/lead.json（leads.py 的輸出）；查不到的整筆不寫。
- 每一條要有七個出身的說法；少的整筆不寫。
- 過欄位表（engine/data/schemas/lifepath_entry.json）；結果的格式（哪些鍵能寫在哪張表）由引擎載入時查，check-pack 會擋。
出身專屬的選項（工單 0ad-lifepath；dev/adr/0085）：標題「（`lifepath_extra`）」那一節一張表
（欄：id、出身、表、名稱、說法、結果、標籤、變成什麼）。只有一個出身看得到，所以沒有換說法表：說法就是 text，不寫 texts。
這些條目接在七張表的共用條目後面寫進 lifepath_entry；寫完照文件的順序把 id 寫進 out/origin.json 那個出身的 `lifepath_extra`
（整欄換掉；沒有專屬選項的出身拿掉這一欄，所以可以重跑），origin.src.json 的 section 加一句出處。
出身名、表名對不到，或 id 和共用的條目重複的，整筆不寫（unresolved）。

用法：python3 -I tools/import/lifepath.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from lib import md  # noqa: E402
from world_common import OUT, ROOT, clean, read_json, unres, validate  # noqa: E402
from lib import pack  # noqa: E402

TOOL = 'tools/import/lifepath.py'
BATCH = {'batch': 'IMP-60', 'tool': TOOL}
DOC = 'docs/content/LIFEPATH.md'
KIND = 'lifepath_entry'
# 0hu：要有橋才列的條目（建角選了「沒有橋」就不列；引擎 features/creation/lifepath.ts 的 needs_bridge）。出處：這一條的名稱與結果寫的是橋出過事（LIFEPATH 那件事表）
NEEDS_BRIDGE = {'lp_inc_bridge'}
# 引擎認得的表（features/creation/model.ts 的 LIFEPATH_TABLES）；正式世界寫其中七張，kink 不是表（CHARACTER 第 3 節）
TABLES = ('family', 'incident', 'friend', 'enemy', 'ex', 'want', 'sex')
RESULT_HEAD = ['id', '名稱', '預設的說法', '結果', '標籤']
# 出身專屬的選項（0ad）：節的 id 與表頭
EXTRA_SECTION = 'lifepath_extra'
EXTRA_HEAD = ['id', '出身', '表', '名稱', '說法', '結果', '標籤']
EXTRA_NOTE = 'lifepath_extra 取自 LIFEPATH 第 9 節（0ad）'
# 效果裡指到勢力的欄（事件的效果寫法：hostility、favor 寫 key；debt 寫 to）
FACTION_KEYS = {'hostility': 'key', 'favor': 'key', 'hostility_floor': 'key', 'debt': 'to'}


def _json_cell(cell: str):
    s = cell.strip()
    if s.startswith('`') and s.endswith('`'):
        s = s[1:-1]
    return json.loads(s)


def _ids(path: str, out: str) -> set[str]:
    try:
        return {e['id'] for e in read_json(path, out)}
    except FileNotFoundError:
        return set()


def convert(doc=None, out: str = OUT) -> dict:
    doc = doc or md.load(os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    origins = {e['name']: e['id'] for e in read_json('origin.json', out)}
    factions = _ids('faction.json', out)
    perks = _ids('perk.json', out)
    series = {e['id']: e for e in _read_list('series.json', out)}   # 0cs-3B：result.series 要指到 series.py 寫出來的生活系列（series.py 在 STEPS 裡排在這支之前）
    leads = _ids('lead.json', out)   # 0cs-2B：result.clue.lead 要指到 leads.py 寫出來的線索（leads.py 在 STEPS 裡排在這支之前）
    unresolved: list[dict] = []
    entries, src = [], {}

    tables = md.tables(doc, 1, len(doc.lines), hs)
    # 表 id → ({id: (資料, 行號)}, 節標題, 換說法表)
    by_table: dict[str, dict] = {}
    extra_rows: list[tuple[list[str], int, object]] = []   # 出身專屬的選項（0ad）：(儲存格, 行號, 節)
    for t in tables:
        sec = t.section
        table_id = sec.id if sec is not None else None
        if table_id is None:
            continue
        if table_id == EXTRA_SECTION:
            if t.header[:7] != EXTRA_HEAD:
                unresolved.append(unres(KIND, EXTRA_SECTION, 'format', t.line, '|'.join(t.header), '出身專屬的選項表頭要是：' + '、'.join(EXTRA_HEAD) + '；這張表不轉', hold=True))
                continue
            for r in t.rows:
                if not r.ok:
                    unresolved.append(unres(KIND, '?', 'format', r.line, '|'.join(r.cells), '欄數和表頭不一致；這一列不轉', hold=True))
                    continue
                extra_rows.append((r.cells, r.line, sec))
            continue
        if t.header[:5] == RESULT_HEAD:
            by_table.setdefault(table_id, {'sec': sec, 'rows': {}, 'texts': {}, 'order': []})
            for r in t.rows:
                if not r.ok:
                    unresolved.append(unres(KIND, '?', 'format', r.line, '|'.join(r.cells), '欄數和表頭不一致；這一列不轉', hold=True))
                    continue
                by_table[table_id]['rows'][clean(r.cells[0])] = (r.cells, r.line)
                by_table[table_id]['order'].append(clean(r.cells[0]))
        elif t.header[:1] == ['id'] and len(t.header) > 1:
            unknown = [h for h in t.header[1:] if h not in origins]
            if unknown:
                unresolved.append(unres(KIND, table_id, 'missing', t.line, '、'.join(unknown), '換說法表的出身名對不到出身（out/origin.json 的 name）；這張表的說法不轉', hold=True))
                continue
            by_table.setdefault(table_id, {'sec': sec, 'rows': {}, 'texts': {}, 'order': []})
            for r in t.rows:
                if not r.ok:
                    unresolved.append(unres(KIND, '?', 'format', r.line, '|'.join(r.cells), '欄數和表頭不一致；這一列不轉', hold=True))
                    continue
                by_table[table_id]['texts'][clean(r.cells[0])] = ({origins[h]: clean(c) for h, c in zip(t.header[1:], r.cells[1:])}, r.line)

    for table_id in TABLES:
        info = by_table.get(table_id)
        if info is None:
            unresolved.append(unres(KIND, table_id, 'missing', 1, table_id, f'{DOC} 找不到「{table_id}」這一節的表；這張表沒有條目', hold=True))
            continue
        for eid in info['order']:
            cells, line = info['rows'][eid]
            name, text, result_cell, tag_cell = clean(cells[1]), clean(cells[2]), cells[3], cells[4]
            try:
                result = _json_cell(result_cell)
            except ValueError as e:
                unresolved.append(unres(KIND, eid, 'format', line, result_cell, f'結果欄不是 JSON（{e}）；整筆不寫', hold=True))
                continue
            texts, tline = info['texts'].get(eid, (None, 0))
            if texts is None or any(not texts.get(o) for o in origins.values()):
                unresolved.append(unres(KIND, eid, 'missing', line, eid, '換說法表缺這一條，或七個出身有空格；整筆不寫', hold=True))
                continue
            bad = _bad_refs(result, factions, perks, leads, series)
            if bad:
                unresolved.append(unres(KIND, eid, 'ref', line, result_cell, '引用查不到：' + '；'.join(bad) + '；整筆不寫', hold=True))
                continue
            row = {'id': eid, 'name': name, 'table': table_id, 'text': text, 'texts': {o: texts[o] for o in origins.values()}}
            tags = [] if clean(tag_cell) in ('', '—') else re.findall(r'`([^`]+)`', tag_cell)
            if tags:
                row['tags'] = tags
            if eid in NEEDS_BRIDGE:
                row['needs_bridge'] = True
            row['result'] = result
            entries.append(row)
            src[eid] = {'doc': DOC, 'section': info['sec'].text, 'line': line, 'texts_line': tline}

    # 出身專屬的選項（0ad）：接在共用條目後面；extra 是 出身 id → [條目 id]（文件的順序）
    extra: dict[str, list[str]] = {}
    for cells, line, sec in extra_rows:
        eid, origin_name, table_cell, name, text, result_cell, tag_cell = (clean(cells[0]), clean(cells[1]), cells[2], clean(cells[3]), clean(cells[4]), cells[5], cells[6])
        table_id = clean(table_cell).strip('`')
        if origin_name not in origins:
            unresolved.append(unres(KIND, eid, 'missing', line, origin_name, '出身名對不到出身（out/origin.json 的 name）；整筆不寫', hold=True))
            continue
        if table_id not in TABLES:
            unresolved.append(unres(KIND, eid, 'format', line, table_id, f'表要是 {"、".join(TABLES)} 其中一張；整筆不寫', hold=True))
            continue
        if eid in src:
            unresolved.append(unres(KIND, eid, 'format', line, eid, 'id 和共用的條目重複；整筆不寫', hold=True))
            continue
        if not text:
            unresolved.append(unres(KIND, eid, 'missing', line, eid, '說法是空的；整筆不寫', hold=True))
            continue
        try:
            result = _json_cell(result_cell)
        except ValueError as e:
            unresolved.append(unres(KIND, eid, 'format', line, result_cell, f'結果欄不是 JSON（{e}）；整筆不寫', hold=True))
            continue
        bad = _bad_refs(result, factions, perks, leads, series)
        if bad:
            unresolved.append(unres(KIND, eid, 'ref', line, result_cell, '引用查不到：' + '；'.join(bad) + '；整筆不寫', hold=True))
            continue
        row = {'id': eid, 'name': name, 'table': table_id, 'text': text}
        tags = [] if clean(tag_cell) in ('', '—') else re.findall(r'`([^`]+)`', tag_cell)
        if tags:
            row['tags'] = tags
        row['result'] = result
        entries.append(row)
        src[eid] = {'doc': DOC, 'section': sec.text, 'line': line, 'origin': origins[origin_name]}
        extra.setdefault(origins[origin_name], []).append(eid)
    return {'entries': entries, 'src': src, 'unresolved': unresolved, 'extra': extra}


def patch_origins(out: str, extra: dict[str, list[str]]) -> dict:
    """把出身專屬的選項寫進 out/origin.json 的 lifepath_extra（0ad）：整欄換掉；沒有的出身拿掉這一欄（可重跑）。
    回傳 {changed: [出身 id], rejected: {...}}；欄位表沒過時不寫檔。"""
    es, src = pack.read_kind(out, 'origin')
    rows, changed = [], []
    for e in es:
        e = dict(e)
        ids = extra.get(e['id'])
        s = dict(src.get(e['id'], {}))
        section = s.get('section', '').replace('；' + EXTRA_NOTE, '').replace(EXTRA_NOTE, '')
        if ids:
            e['lifepath_extra'] = list(ids)
            changed.append(e['id'])
            section = (section + '；' + EXTRA_NOTE).lstrip('；')
        else:
            e.pop('lifepath_extra', None)
        s['section'] = section
        src[e['id']] = s
        rows.append(e)
    v = validate('origin', rows, {e['id']: src.get(e['id'], {}) for e in rows})
    if v['rejected']:
        return {'changed': [], 'rejected': v['rejected']}
    batch = dict(src.get('_batch') or {}) if isinstance(src.get('_batch'), dict) else {}
    batch['lifepath_extra'] = {'tool': TOOL, 'origins': changed}
    keep = {k: x for k, x in src.items() if k != '_batch'}
    pack.write_kind(out, 'origin', rows, keep, batch)
    return {'changed': changed, 'rejected': {}}


def _read_list(name: str, out: str) -> list:
    try:
        return read_json(name, out)
    except FileNotFoundError:
        return []


def _bad_refs(result: dict, factions: set[str], perks: set[str], leads: set[str] | None = None, series: dict | None = None) -> list[str]:
    bad: list[str] = []
    sid = result.get('series')
    if sid is not None:
        # 0cs-3B：結果的 series（一條生活系列的開頭）要指到種類是 life 的系列，而且同一條要有 npc（series_start 綁的是那條生成的 NPC）
        s = (series or {}).get(sid)
        if s is None:
            bad.append(f'series {sid} 不是系列（out/series.json）')
        elif s.get('kind') != 'life':
            bad.append(f'series {sid} 的 kind 是 {s.get("kind")}，不是 life')
        if not isinstance(result.get('npc'), dict):
            bad.append('series 要和 npc 寫在同一條結果裡')
    clue = result.get('clue')
    if isinstance(clue, dict) and clue.get('lead') is not None and clue['lead'] not in (leads or set()):
        bad.append(f'clue.lead {clue["lead"]} 不是線索（out/lead.json）')
    npc = result.get('npc')
    if isinstance(npc, dict):
        f = npc.get('faction_from')
        if f is not None and f != 'origin' and f not in factions:
            bad.append(f'npc.faction_from {f} 不是勢力')
    for i, e in enumerate(result.get('effects') or []):
        if not isinstance(e, dict):
            continue
        key = FACTION_KEYS.get(e.get('kind'))
        if key and e.get(key) not in factions:
            bad.append(f'effects[{i}].{key} {e.get(key)} 不是勢力')
        if e.get('kind') == 'perk' and e.get('id') not in perks:
            bad.append(f'effects[{i}].id {e.get("id")} 不是特質')
    return bad


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='LIFEPATH.md → lifepath_entry')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    c = convert(out=a.out)
    v = validate(KIND, c['entries'], c['src'])
    batch = {**BATCH, 'count': len(v['entries']), 'unresolved': len(c['unresolved'])}
    pack.write_kind(a.out, KIND, v['entries'], v['src'], batch)
    with open(os.path.join(a.out, KIND + '.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': c['unresolved'], 'skipped': {}, 'rejected': v['rejected']}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    # 出身專屬的選項（0ad）：只寫過了欄位表的那幾條
    written = {e['id'] for e in v['entries']}
    extra = {o: [i for i in ids if i in written] for o, ids in c['extra'].items()}
    po = patch_origins(a.out, {o: ids for o, ids in extra.items() if ids})
    claimed = {i for ids in extra.values() for i in ids}
    per = {t: sum(1 for e in v['entries'] if e['table'] == t and e['id'] not in claimed) for t in TABLES}
    print(f'{KIND}：{len(v["entries"])} 筆（共用：' + '、'.join(f'{t} {n}' for t, n in per.items()) + f'；出身專屬 {len(claimed)}；沒過 {len(v["rejected"])}；unresolved {len(c["unresolved"])}）')
    print('origin.lifepath_extra：' + ('、'.join(f'{o} {len(ids)}' for o, ids in extra.items() if ids) or '沒有'))
    for k, r in v['rejected'].items():
        print(' ', k, r)
    for k, r in po['rejected'].items():
        print('  origin', k, r)
    for u in c['unresolved']:
        print(' ', u['id'], u['reason'])
    return 1 if (v['rejected'] or c['unresolved'] or po['rejected']) else 0


if __name__ == '__main__':
    sys.exit(main())
