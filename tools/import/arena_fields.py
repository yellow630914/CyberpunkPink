#!/usr/bin/env python3
"""競技場的場地：SITES 13.4「競技場的規則與場地」的場地表 → `arena_field`（工單 0cs-5B；DATA 12.2）。

資料來源：docs/world/SITES.md 13.4 節的場地表（表頭第一欄 `id`、有 `mode`）：
id、name、text、mode、cover、field、nodes、soft、facilities、grades、weight、tags。
照原樣轉寫：沒寫（`—`）的欄不補預設；格式不對、欄位表沒過的整筆放著（hold）。
`cover` 是具名配置（`dense` 等）或 `{ "ally": [4 格], "foe": [4 格] }`；`field`、`nodes`、`soft` 是反引號包起來的 JSON；
`facilities`、`grades`、`tags` 是反引號包起來的值（用頓號隔開）。
引用的設施種類：out/facility_type.json 有就查（沒有的記進 unresolved，不擋——種類可能由後面的轉換器補，總包的引用檢查是最後一關）。

用法：python3 -I tools/import/arena_fields.py [--out DIR]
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

TOOL = 'tools/import/arena_fields.py'
DOC = 'docs/world/SITES.md'
SECTION = '13.4 樂園島的場館區（競技場的規則與場地）'
ID_RE = re.compile(r'^field_[a-z0-9][a-z0-9_]{0,63}$')
DASH = {'', '—', '-', '－'}
KEYS = ('text', 'mode', 'cover', 'field', 'nodes', 'soft', 'facilities', 'grades', 'weight', 'tags')


def _is_dash(s: str) -> bool:
    return clean(s) in DASH


def _json_cell(cell: str, what: str, want):
    m = re.search(r'`(\s*[\[{].*[\]}]\s*)`', cell)
    if not m:
        raise ValueError(f'{what} 要寫成反引號包起來的 JSON：{clean(cell)}')
    try:
        v = json.loads(m.group(1))
    except json.JSONDecodeError as ex:
        raise ValueError(f'{what} 的 JSON 讀不出來：{ex}')
    if not isinstance(v, want):
        raise ValueError(f'{what} 的型別不對')
    return v


def _find_table(doc: md.Doc):
    hs = md.headings(doc)
    sec = next((h for h in hs if h.text.startswith('13.4 ')), None)
    if sec is None:
        raise SystemExit('SITES.md 找不到「13.4」')
    tabs = md.tables(doc, sec.line, sec.end, hs)
    t = next((t for t in tabs if len(t.header) > 1 and t.header[0] == '`id`' and any('`mode`' in h for h in t.header)), None)
    if t is None:
        raise SystemExit('SITES 13.4 要有競技場的場地表（表頭第一欄 `id`、有 `mode`）')
    return sec, t


def _col(header: list[str], key: str) -> int:
    for i, h in enumerate(header):
        if f'`{key}`' in h:
            return i
    raise SystemExit(f'表頭沒有「{key}」：{header}')


def _known_facilities(out: str) -> set[str] | None:
    p = os.path.join(out, 'facility_type.json')
    if not os.path.exists(p):
        return None
    with open(p, encoding='utf-8') as f:
        return {e['id'] for e in json.load(f)}


def convert(root: str = ROOT, out: str = OUT) -> dict:
    doc = md.load(os.path.join(root, DOC))
    sec, tab = _find_table(doc)
    ci = {k: _col(tab.header, k) for k in KEYS}
    ci['name'] = _col(tab.header, 'name')
    known = _known_facilities(out)
    entries, src, unresolved = [], {}, []
    seen = set()
    for r in tab.rows:
        if not r.ok:
            unresolved.append(unres('arena_field', None, 'parse', r.line, '', '欄數和表頭對不上', hold=True))
            continue
        c = r.cells
        fid = (ticks(c[0]) or [''])[0]
        try:
            if not ID_RE.match(fid):
                raise ValueError(f'id「{fid}」要是 field_ 開頭的小寫英數底線')
            if fid in seen:
                raise ValueError(f'id「{fid}」重複')
            seen.add(fid)
            e: dict = {'id': fid, 'name': clean(c[ci['name']]), 'text': clean(c[ci['text']])}
            mode = (ticks(c[ci['mode']]) or [''])[0]
            if mode not in ('meat', 'net'):
                raise ValueError(f'mode「{mode}」不是 meat 或 net')
            e['mode'] = mode
            cv = c[ci['cover']]
            if not _is_dash(cv):
                if re.search(r'`\s*\{', cv):
                    e['cover'] = _json_cell(cv, 'cover', dict)
                else:
                    e['cover'] = (ticks(cv) or [''])[0]
            for k, want in (('field', dict), ('nodes', list), ('soft', list)):
                if not _is_dash(c[ci[k]]):
                    e[k] = _json_cell(c[ci[k]], k, want)
            if not _is_dash(c[ci['facilities']]):
                e['facilities'] = ticks(c[ci['facilities']])
            if not _is_dash(c[ci['grades']]):
                gs = [int(x) for x in re.findall(r'\d+', clean(c[ci['grades']]))]
                if not gs:
                    raise ValueError(f'grades「{clean(c[ci["grades"]])}」讀不出整數')
                e['grades'] = gs
            if not _is_dash(c[ci['weight']]):
                w = clean(c[ci['weight']])
                if not re.fullmatch(r'\d+(\.\d+)?', w):
                    raise ValueError(f'weight「{w}」不是數字')
                e['weight'] = float(w) if '.' in w else int(w)
            if not _is_dash(c[ci['tags']]):
                e['tags'] = ticks(c[ci['tags']])
        except ValueError as ex:
            unresolved.append(unres('arena_field', fid, 'invalid', r.line, clean(c[1]) if len(c) > 1 else '', str(ex), hold=True))
            continue
        if known is not None:
            bad = [f for f in e.get('facilities', []) if f not in known]
            if bad:
                unresolved.append(unres('arena_field', fid, 'ref', r.line, '', f'設施種類 {bad} 在 out/facility_type.json 查不到（不擋；總包的引用檢查再看）'))
        entries.append(e)
        src[fid] = {'doc': DOC, 'section': SECTION, 'line': r.line}
    return {'entries': entries, 'src': src, 'unresolved': unresolved}


def validate_schema(r: dict) -> tuple[list[dict], dict, bool]:
    path = os.path.join(schema.SCHEMA_DIR, 'arena_field.json')
    if not os.path.exists(path):
        return r['entries'], {}, False
    table = schema.load_schema('arena_field')
    ok, rejected = [], {}
    for e in r['entries']:
        probs = schema.check_entry(table, e)
        if probs:
            rejected[e['id']] = {'kind': 'schema', 'problems': probs}
        else:
            ok.append(e)
    return ok, rejected, True


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='SITES 13.4 場地表 → arena_field')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    r = convert(out=a.out)
    ok, rejected, checked = validate_schema(r)
    for i, v in rejected.items():
        r['unresolved'].append(unres('arena_field', i, 'schema', 0, '', '；'.join(f'{p["path"]}：{p["msg"]}' for p in v['problems']), hold=True))
    keep = {e['id'] for e in ok}
    src = {i: s for i, s in r['src'].items() if i in keep}
    batch = {'batch': '0cs-5B', 'tool': TOOL, 'doc': DOC, 'section': SECTION, 'count': len(ok), 'schema_checked': checked, 'unresolved': len(r['unresolved'])}
    pack.write_kind(a.out, 'arena_field', ok, src, batch)
    with open(os.path.join(a.out, 'arena_field.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': batch, 'unresolved': r['unresolved'], 'skipped': {}, 'rejected': rejected}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'arena_field：{len(ok)} 筆（欄位表{"已驗" if checked else "還沒有，未驗"}；unresolved {len(r["unresolved"])}）→ {a.out}')
    for u in r['unresolved']:
        print(' ', u['id'], u['reason'])
    return 0


if __name__ == '__main__':
    sys.exit(main())
