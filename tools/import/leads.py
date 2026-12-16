#!/usr/bin/env python3
"""線索：LEADS.md 的表 → `lead`（工單 0cs-2B；DATA 第 19 節）。

資料來源：docs/content/LEADS.md
- 第 2 節「隨機線索」：一區一個 `###` 節（標題「蜂巢（`hive`）」），節裡一張表。每一列轉出 `where.district` = 節的區、`random: true`。
- 第 3 節「系列的線索」：一張表，有 `series`（選填 `district`）；不寫 `random`。
- 表頭是欄位名（反引號）：id、name、kind、hint、event、effects、block、cell（或 district、block、cell）、truth、source、expires、weight、series、
  requires、on_known、on_found、on_expire、tags。表頭沒有的欄當作沒寫。
照原樣轉寫（格式以 dev/work/0cs-2-leads.md「二、格式」為準）：沒寫（`—`）的欄不補預設。
整筆放著（hold，進 unresolved，不猜）：id 不是 `l_` 開頭或重複；name、kind、hint 沒寫；hint 超過 60 字；kind 不是 event、stash、info；
kind 是 event 但沒寫 event，或那件事件查不到、`triggers` 沒有 `lead`；stash、info 沒寫 effects；JSON 欄讀不出來或型別不對；
source 不認得；expires 不是正整數；weight 不是正數；block 查不到或不屬於那一區；cell 不是兩個整數；
效果 `clue` 的 `lead` 指到沒寫的線索；隨機線索那一節的區 id 查不到（整張表不轉）。
欄位表 engine/data/schemas/lead.json 由 0cs-2A 交；還沒有時只驗上面這些（印一行說明），有了就再驗欄位表。
轉換器不篩字詞、不改寫（最高準則）：hint、name、truth 照原文，只受長度限制。

用法：python3 -I tools/import/leads.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from lib import md, pack, schema  # noqa: E402
from world_common import OUT, ROOT, clean, district_ids, unres  # noqa: E402

TOOL = 'tools/import/leads.py'
DOC = 'docs/content/LEADS.md'
KIND = 'lead'
ID_RE = re.compile(r'^l_[a-z0-9_]{0,77}$')
KINDS = ('event', 'stash', 'info')
SOURCES = ('board', 'fixer', 'ask', 'informant', 'bridge', 'scout', 'event')
HINT_MAX = 60
DASH = {'', '—', '-', '－'}
JSON_LISTS = ('effects', 'on_known', 'on_found', 'on_expire')
KNOWN_COLS = ('id', 'name', 'kind', 'hint', 'event', 'effects', 'district', 'block', 'cell', 'truth', 'source', 'expires',
              'weight', 'series', 'requires', 'on_known', 'on_found', 'on_expire', 'tags')


def _is_dash(s: str) -> bool:
    return clean(s) in DASH


def _json(cell: str, what: str):
    m = re.search(r'`(\{.*\}|\[.*\])`', cell)
    if not m:
        raise ValueError(f'{what}要寫成反引號包起來的 JSON：{cell}')
    try:
        return json.loads(m.group(1))
    except json.JSONDecodeError as ex:
        raise ValueError(f'{what}讀不出來：{ex}')


def _walk_effects(v):
    """效果陣列（或條件物件）裡所有的物件（含巢狀）。"""
    if isinstance(v, dict):
        yield v
        for x in v.values():
            yield from _walk_effects(x)
    elif isinstance(v, list):
        for x in v:
            yield from _walk_effects(x)


def _out_json(name: str, out: str):
    p = os.path.join(out, name)
    if not os.path.exists(p):
        return None
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def _triggers(e: dict) -> set[str]:
    out = set()
    for t in e.get('triggers') or []:
        if isinstance(t, str):
            out.add(t)
        elif isinstance(t, dict) and isinstance(t.get('point'), str):
            out.add(t['point'])
    return out


def load_refs(out: str = OUT) -> dict:
    """事件 id → 觸發點、街區 id → 區（讀 out/event.json、out/block.json；沒有檔就是 None，不查）。"""
    ev = _out_json('event.json', out)
    bl = _out_json('block.json', out)
    return {
        'events': {e['id']: _triggers(e) for e in ev} if isinstance(ev, list) else None,
        'blocks': {b['id']: b.get('district') for b in bl} if isinstance(bl, list) else None,
    }


def _tables(doc: md.Doc):
    """（節的區 id 或 None、表）：第 2 節每個 ### 一張；第 3 節一張（區 id 是 None、series 表）。"""
    hs = md.headings(doc)
    out = []
    for h in hs:
        if h.level == 2 and h.text.startswith('2. '):
            for g in hs:
                if g.level == 3 and h.line < g.line <= h.end:
                    for t in md.tables(doc, g.line, g.end, hs):
                        out.append(('random', g, t))
        if h.level == 2 and h.text.startswith('3. '):
            for t in md.tables(doc, h.line, h.end, hs):
                out.append(('series', h, t))
    return out


def convert(root: str = ROOT, text: str | None = None, refs: dict | None = None, out: str = OUT) -> dict:
    doc = md.parse(text, DOC) if text is not None else md.load(os.path.join(root, DOC))
    refs = refs if refs is not None else load_refs(out)
    events, blocks = refs.get('events'), refs.get('blocks')
    dids = set(district_ids().values())
    entries, src, unresolved = [], {}, []
    seen: set[str] = set()
    pending: list[tuple[dict, int]] = []

    for mode, sec, t in _tables(doc):
        keys = [h.strip('` ') for h in t.header]
        if keys[:1] != ['id'] or not {'name', 'kind', 'hint'} <= set(keys):
            unresolved.append(unres(KIND, None, 'format', t.line, '|'.join(t.header), '表頭要有 id、name、kind、hint；這張表不轉', hold=True))
            continue
        bad_cols = [k for k in keys if k not in KNOWN_COLS]
        if bad_cols:
            unresolved.append(unres(KIND, None, 'format', t.line, '|'.join(t.header), f'表頭有不認得的欄 {bad_cols}；這張表不轉', hold=True))
            continue
        sec_district = None
        if mode == 'random':
            if sec.id not in dids:
                unresolved.append(unres(KIND, None, 'ref', sec.line, sec.text, f'節標題的區 id「{sec.id}」查不到（dict/districts.json）；這一節不轉', hold=True))
                continue
            sec_district = sec.id
            if 'series' in keys or 'district' in keys:
                unresolved.append(unres(KIND, None, 'format', t.line, '|'.join(t.header), '隨機線索的表不寫 series、district（區看節標題）；這張表不轉', hold=True))
                continue
        elif 'series' not in keys:
            unresolved.append(unres(KIND, None, 'format', t.line, '|'.join(t.header), '系列的線索表要有 series 欄；這張表不轉', hold=True))
            continue
        col = {k: i for i, k in enumerate(keys)}
        section = sec.text

        def cell(c, k):
            return c[col[k]] if k in col else ''

        for r in t.rows:
            if not r.ok:
                unresolved.append(unres(KIND, None, 'parse', r.line, '', '欄數和表頭對不上', hold=True))
                continue
            c = r.cells
            lid = (re.findall(r'`([A-Za-z0-9_.:-]+)`', c[0]) or [''])[0]
            shown = clean(cell(c, 'hint'))
            try:
                if not ID_RE.match(lid):
                    raise ValueError(f'id「{lid}」要 l_ 開頭、後面小寫英數底線')
                if lid in seen:
                    raise ValueError(f'id「{lid}」重複')
                seen.add(lid)
                e: dict = {'id': lid}
                for k in ('name', 'hint'):
                    if _is_dash(cell(c, k)):
                        raise ValueError(f'{k} 沒寫（必填）')
                e['name'] = clean(cell(c, 'name'))
                kind = clean(cell(c, 'kind'))
                if kind not in KINDS:
                    raise ValueError(f'kind「{kind}」不是 {"、".join(KINDS)}')
                e['kind'] = kind
                if len(shown) > HINT_MAX:
                    raise ValueError(f'hint {len(shown)} 字，最多 {HINT_MAX} 字')
                e['hint'] = shown
                if not _is_dash(cell(c, 'event')):
                    e['event'] = clean(cell(c, 'event'))
                for k in JSON_LISTS:
                    if k in col and not _is_dash(cell(c, k)):
                        v = _json(cell(c, k), k)
                        if not isinstance(v, list) or not all(isinstance(x, dict) for x in v) or not v:
                            raise ValueError(f'{k} 要是效果物件的陣列（至少一筆）')
                        e[k] = v
                if 'requires' in col and not _is_dash(cell(c, 'requires')):
                    v = _json(cell(c, 'requires'), 'requires')
                    if not isinstance(v, dict):
                        raise ValueError('requires 要是一個條件物件')
                    e['requires'] = v
                if kind == 'event':
                    if 'event' not in e:
                        raise ValueError('kind 是 event 要寫 event')
                    if events is not None:
                        if e['event'] not in events:
                            raise ValueError(f'event「{e["event"]}」查不到（out/event.json）')
                        if 'lead' not in events[e['event']]:
                            raise ValueError(f'事件「{e["event"]}」的 triggers 沒有 lead')
                elif 'effects' not in e:
                    raise ValueError(f'kind 是 {kind} 要寫 effects')
                # where
                where: dict = {}
                d = sec_district
                if mode == 'series' and 'district' in col and not _is_dash(cell(c, 'district')):
                    d = clean(cell(c, 'district'))
                    if d not in dids:
                        raise ValueError(f'區「{d}」查不到（dict/districts.json）')
                if d:
                    where['district'] = d
                if 'block' in col and not _is_dash(cell(c, 'block')):
                    b = clean(cell(c, 'block'))
                    if blocks is not None:
                        if b not in blocks:
                            raise ValueError(f'街區「{b}」查不到（out/block.json）')
                        if d and blocks[b] != d:
                            raise ValueError(f'街區「{b}」在 {blocks[b]}，不在 {d}')
                    where['block'] = b
                if 'cell' in col and not _is_dash(cell(c, 'cell')):
                    m = re.search(r'\[\s*(\d+)\s*,\s*(\d+)\s*\]', cell(c, 'cell'))
                    if not m:
                        raise ValueError(f'cell「{clean(cell(c, "cell"))}」要寫成 [x, y]')
                    where['cell'] = [int(m.group(1)), int(m.group(2))]
                if where:
                    e['where'] = where
                if 'truth' in col and not _is_dash(cell(c, 'truth')):
                    e['truth'] = clean(cell(c, 'truth'))
                if 'source' in col and not _is_dash(cell(c, 'source')):
                    s = clean(cell(c, 'source'))
                    if s not in SOURCES:
                        raise ValueError(f'source「{s}」不是 {"、".join(SOURCES)}')
                    e['source'] = s
                if 'expires' in col and not _is_dash(cell(c, 'expires')):
                    x = clean(cell(c, 'expires'))
                    if not re.fullmatch(r'[1-9]\d*', x):
                        raise ValueError(f'expires「{x}」不是正整數（天）')
                    e['expires'] = int(x)
                if 'weight' in col and not _is_dash(cell(c, 'weight')):
                    w = clean(cell(c, 'weight'))
                    if not re.fullmatch(r'\d+(\.\d+)?', w) or float(w) <= 0:
                        raise ValueError(f'weight「{w}」不是正數')
                    e['weight'] = int(w) if re.fullmatch(r'\d+', w) else float(w)
                if 'series' in col:
                    if _is_dash(cell(c, 'series')):
                        raise ValueError('系列的線索要寫 series')
                    e['series'] = clean(cell(c, 'series'))
                if 'tags' in col and not _is_dash(cell(c, 'tags')):
                    tags = re.findall(r'`([^`]+)`', cell(c, 'tags'))
                    if not tags:
                        raise ValueError('tags 要用反引號包起來')
                    e['tags'] = tags
                if mode == 'random':
                    e['random'] = True
            except ValueError as ex:
                unresolved.append(unres(KIND, lid or None, 'invalid', r.line, shown, str(ex), hold=True))
                continue
            entries.append(e)
            src[lid] = {'doc': DOC, 'section': section, 'line': r.line}
            pending.append((e, r.line))

    # 效果 clue 的 lead 要指到有寫的線索（同一份）
    ids = {e['id'] for e in entries}
    changed = True
    while changed:
        changed = False
        for e, line in list(pending):
            bad = [x['lead'] for k in JSON_LISTS for x in _walk_effects(e.get(k) or [])
                   if x.get('kind') == 'clue' and isinstance(x.get('lead'), str) and x['lead'] not in ids]
            if bad:
                unresolved.append(unres(KIND, e['id'], 'ref', line, e['hint'], f'效果 clue 的 lead {bad} 查不到（沒寫或已被放著）', hold=True))
                entries.remove(e)
                pending.remove((e, line))
                ids.discard(e['id'])
                src.pop(e['id'], None)
                changed = True
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def validate_schema(r: dict) -> tuple[list[dict], dict, bool]:
    """有欄位表就驗；沒過的放著。回傳（通過的筆、被擋的、有沒有驗）。"""
    if not os.path.exists(os.path.join(schema.SCHEMA_DIR, KIND + '.json')):
        return r['entries'], {}, False
    table = schema.load_schema(KIND)
    ok, rejected = [], {}
    for e in r['entries']:
        probs = schema.check_entry(table, e)
        if probs:
            rejected[e['id']] = {'kind': 'schema', 'problems': probs}
        else:
            ok.append(e)
    return ok, rejected, True


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='LEADS.md → lead')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    r = convert(out=a.out)
    ok, rejected, checked = validate_schema(r)
    for i, v in rejected.items():
        r['unresolved'].append(unres(KIND, i, 'schema', 0, '', '；'.join(f'{p["path"]}：{p["msg"]}' for p in v['problems']), hold=True))
    keep = {e['id'] for e in ok}
    src = {i: s for i, s in r['src'].items() if i in keep}
    batch = {'batch': '0cs-2B', 'tool': TOOL, 'doc': DOC, 'section': '2. 隨機線索、3. 系列的線索', 'count': len(ok), 'schema_checked': checked, 'unresolved': len(r['unresolved'])}
    pack.write_kind(a.out, KIND, ok, src, batch)
    with open(os.path.join(a.out, KIND + '.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': r['unresolved'], 'skipped': {}, 'rejected': rejected}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'{KIND}：{len(ok)} 筆（欄位表{"已驗" if checked else "還沒有，未驗"}；unresolved {len(r["unresolved"])}）→ {a.out}')
    for u in r['unresolved']:
        print(' ', u['id'], u['reason'])
    return 0


if __name__ == '__main__':
    sys.exit(main())
