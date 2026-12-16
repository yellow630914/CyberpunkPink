#!/usr/bin/env python3
"""動態牆的路人模板：FEED_TEMPLATES.md 的表 → `feed_template`（工單 0cs-7B；DATA 11.1 節、MEDIA 13.2 節）。

資料來源：docs/content/FEED_TEMPLATES.md 所有表頭有 `id`、`on`、`as`、`text` 的表（一個 `##`／`###` 節一張，節不限）。
欄：id、name、on、as、text、where、requires、weight、tags。表頭沒有的欄當作沒寫。
照原樣轉寫（格式以 dev/work/0cs-7-passerby-feed.md「二、格式」為準）：沒寫（`—`）的欄不補預設；
`name` 沒寫（或沒有那一欄）就用 text（欄位表要求每一筆都有名稱，照稱呼範例 call_examples.py 的做法）。
整筆放著（hold，進 unresolved，不猜）：id 不是 `ft_` 開頭或重複；on、as、text 沒寫；as 不是 witness、party、rumor；
text 超過 60 字；where 不是 JSON 物件、或值不是字串／數字／布林（或這些的陣列）；requires 不是 JSON 物件；
weight 不是 >0 且 ≤1000 的數字；tags 沒用反引號包。
欄位表 engine/data/schemas/feed_template.json 由 0cs-7A 交；還沒有時只驗上面這些（印一行說明），有了就再驗欄位表。
轉換器不篩字詞、不改寫（最高準則）：text、name 照原文，只受長度限制；`on` 對不對得上引擎實際的報告不由轉換器判斷（7C 另外驗）。

用法：python3 -I tools/import/feed_templates.py [--out DIR]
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

TOOL = 'tools/import/feed_templates.py'
DOC = 'docs/content/FEED_TEMPLATES.md'
KIND = 'feed_template'
ID_RE = re.compile(r'^ft_[a-z0-9_.:-]{0,76}$')
AS = ('witness', 'party', 'rumor')
TEXT_MAX = 60
WEIGHT_MAX = 1000
DASH = {'', '—', '-', '－'}


def _is_dash(s: str) -> bool:
    return clean(s) in DASH


def _json_obj(cell: str, what: str) -> dict:
    m = re.search(r'`(\{.*\})`', cell)
    if not m:
        raise ValueError(f'{what}要寫成反引號包起來的 JSON 物件：{cell}')
    try:
        v = json.loads(m.group(1))
    except json.JSONDecodeError as ex:
        raise ValueError(f'{what}讀不出來：{ex}')
    if not isinstance(v, dict):
        raise ValueError(f'{what}不是物件')
    return v


def _scalar(v) -> bool:
    return isinstance(v, (str, int, float, bool)) and v is not None


def _find_tables(doc: md.Doc):
    hs = md.headings(doc)
    out = []
    for t in md.tables(doc, 1, None, hs):
        keys = [h.strip('` ') for h in t.header]
        if keys and keys[0] == 'id' and all(k in keys for k in ('on', 'as', 'text')):
            out.append((t, keys))
    if not out:
        raise SystemExit('FEED_TEMPLATES.md 要有模板表（表頭 id、on、as、text）')
    return out


def convert(root: str = ROOT, text: str | None = None) -> dict:
    doc = md.parse(text, DOC) if text is not None else md.load(os.path.join(root, DOC))
    entries, src, unresolved = [], {}, []
    seen = set()
    for table, keys in _find_tables(doc):
        col = {k: i for i, k in enumerate(keys)}
        section = table.section.text if table.section else ''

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
                    raise ValueError(f'id「{eid}」要 ft_ 開頭、後面小寫英數底線')
                if eid in seen:
                    raise ValueError(f'id「{eid}」重複')
                seen.add(eid)
                on = (ticks(cell(c, 'on')) or [clean(cell(c, 'on'))])[0]
                if not on or on in DASH:
                    raise ValueError('on 沒寫')
                as_ = (ticks(cell(c, 'as')) or [clean(cell(c, 'as'))])[0]
                if as_ not in AS:
                    raise ValueError(f'as「{as_}」不是 witness、party、rumor')
                if _is_dash(cell(c, 'text')):
                    raise ValueError('text 沒寫')
                if len(shown) > TEXT_MAX:
                    raise ValueError(f'text {len(shown)} 字，超過 {TEXT_MAX} 字')
                name = clean(cell(c, 'name')) if 'name' in col and not _is_dash(cell(c, 'name')) else shown
                e: dict = {'id': eid, 'name': name, 'on': on, 'as': as_, 'text': shown}
                if 'where' in col and not _is_dash(cell(c, 'where')):
                    w = _json_obj(cell(c, 'where'), 'where')
                    for k, v in w.items():
                        if not (_scalar(v) or (isinstance(v, list) and v and all(_scalar(x) for x in v))):
                            raise ValueError(f'where.{k} 要是字串、數字、布林，或這些的陣列')
                    e['where'] = w
                if 'requires' in col and not _is_dash(cell(c, 'requires')):
                    e['requires'] = _json_obj(cell(c, 'requires'), 'requires')
                if 'weight' in col and not _is_dash(cell(c, 'weight')):
                    ws = clean(cell(c, 'weight'))
                    try:
                        wv = float(ws)
                    except ValueError:
                        raise ValueError(f'weight「{ws}」不是數字')
                    if not (0 < wv <= WEIGHT_MAX):
                        raise ValueError(f'weight「{ws}」要大於 0、不超過 {WEIGHT_MAX}')
                    e['weight'] = int(wv) if wv == int(wv) else wv
                if 'tags' in col and not _is_dash(cell(c, 'tags')):
                    tags = ticks(cell(c, 'tags'))
                    if not tags:
                        raise ValueError('tags 要用反引號包起來')
                    e['tags'] = tags
            except ValueError as ex:
                unresolved.append(unres(KIND, eid or None, 'invalid', r.line, shown, str(ex), hold=True))
                continue
            entries.append(e)
            src[eid] = {'doc': DOC, 'section': section, 'line': r.line}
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
    ap = argparse.ArgumentParser(description='FEED_TEMPLATES.md → feed_template')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    r = convert()
    ok, rejected, checked = validate_schema(r)
    for i, v in rejected.items():
        r['unresolved'].append(unres(KIND, i, 'schema', 0, '', '；'.join(f'{p["path"]}：{p["msg"]}' for p in v['problems']), hold=True))
    keep = {e['id'] for e in ok}
    src = {i: s for i, s in r['src'].items() if i in keep}
    batch = {'batch': '0cs-7B', 'tool': TOOL, 'doc': DOC, 'section': '各節的模板表', 'count': len(ok), 'schema_checked': checked, 'unresolved': len(r['unresolved'])}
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
