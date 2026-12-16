#!/usr/bin/env python3
"""稱呼範例：NPC_SYSTEM 7.0 的範例表 → `call_example`（工單 0cs-6B；DATA 第 8 節末尾「稱呼範例」）。

資料來源：docs/systems/NPC_SYSTEM.md 7.0「稱呼」的範例表（表頭第一欄 `id`，有 `side`、`text`）：
id、name、side、text、group、order、tags。資料列由 0cs-6C 填；表上還沒有列時輸出空的 call_example.json。
照原樣轉寫：`name` 沒寫（`—` 或沒有那一欄）就用範例的字（欄位表要求每一筆都有名稱）；
group、order、tags 沒寫（`—`）的欄不補預設；id 不是 `call_` 開頭、side 不認得、order 不是整數、字數不合欄位表，整筆放著（hold）記進 unresolved。
範例只是讓玩家點了填進輸入框；轉換器不篩字詞、不判斷內容（最高準則：玩家寫的稱呼原樣存、原樣交給 AI，範例不是白名單）。

用法：python3 -I tools/import/call_examples.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from lib import md, pack, schema  # noqa: E402
from world_common import OUT, ROOT, clean, ticks, unres  # noqa: E402

TOOL = 'tools/import/call_examples.py'
DOC = 'docs/systems/NPC_SYSTEM.md'
SECTION = '7.0 稱呼'
KIND = 'call_example'
ID_RE = re.compile(r'^call_[a-z0-9_.:-]{0,75}$')
SIDES = {'them', 'me', 'both'}
DASH = {'', '—', '-', '－'}


def _is_dash(s: str) -> bool:
    return clean(s) in DASH


def _find_table(doc: md.Doc):
    hs = md.headings(doc)
    sec = next((h for h in hs if h.text.startswith('7.0 ')), None)
    if sec is None:
        raise SystemExit('NPC_SYSTEM.md 找不到「7.0 稱呼」')
    for t in md.tables(doc, sec.line, sec.end, hs):
        keys = [h.strip('` ') for h in t.header]
        if keys and keys[0] == 'id' and 'side' in keys and 'text' in keys:
            return t, keys
    raise SystemExit('NPC_SYSTEM.md 7.0 要有稱呼範例表（表頭 id、side、text）')


def convert(root: str = ROOT, text: str | None = None) -> dict:
    doc = md.parse(text, DOC) if text is not None else md.load(os.path.join(root, DOC))
    table, keys = _find_table(doc)
    col = {k: i for i, k in enumerate(keys)}
    entries, src, unresolved = [], {}, []
    seen = set()

    def cell(c, k):
        return c[col[k]] if k in col else ''

    for r in table.rows:
        if not r.ok:
            unresolved.append(unres(KIND, None, 'parse', r.line, '', '欄數和表頭對不上', hold=True))
            continue
        c = r.cells
        eid = (ticks(c[0]) or [''])[0]
        shown = clean(cell(c, 'text'))
        try:
            if not ID_RE.match(eid):
                raise ValueError(f'id「{eid}」要 call_ 開頭、後面小寫英數底線')
            if eid in seen:
                raise ValueError(f'id「{eid}」重複')
            seen.add(eid)
            side = (ticks(cell(c, 'side')) or [clean(cell(c, 'side'))])[0]
            if side not in SIDES:
                raise ValueError(f'side「{side}」不是 them、me、both')
            if _is_dash(cell(c, 'text')):
                raise ValueError('text 沒寫')
            name = clean(cell(c, 'name')) if 'name' in col and not _is_dash(cell(c, 'name')) else shown
            e: dict = {'id': eid, 'name': name, 'side': side, 'text': shown}
            if 'group' in col and not _is_dash(cell(c, 'group')):
                e['group'] = clean(cell(c, 'group'))
            if 'order' in col and not _is_dash(cell(c, 'order')):
                o = clean(cell(c, 'order'))
                if not re.fullmatch(r'-?\d+', o):
                    raise ValueError(f'order「{o}」不是整數')
                e['order'] = int(o)
            if 'tags' in col and not _is_dash(cell(c, 'tags')):
                tags = ticks(cell(c, 'tags'))
                if not tags:
                    raise ValueError('tags 要用反引號包起來')
                e['tags'] = tags
        except ValueError as ex:
            unresolved.append(unres(KIND, eid or None, 'invalid', r.line, shown, str(ex), hold=True))
            continue
        entries.append(e)
        src[eid] = {'doc': DOC, 'section': SECTION, 'line': r.line}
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
    ap = argparse.ArgumentParser(description='NPC_SYSTEM 7.0 稱呼範例 → call_example')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    r = convert()
    ok, rejected, checked = validate_schema(r)
    for i, v in rejected.items():
        r['unresolved'].append(unres(KIND, i, 'schema', 0, '', '；'.join(f'{p["path"]}：{p["msg"]}' for p in v['problems']), hold=True))
    keep = {e['id'] for e in ok}
    src = {i: s for i, s in r['src'].items() if i in keep}
    batch = {'batch': '0cs-6B', 'tool': TOOL, 'doc': DOC, 'section': SECTION, 'count': len(ok), 'schema_checked': checked, 'unresolved': len(r['unresolved'])}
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
