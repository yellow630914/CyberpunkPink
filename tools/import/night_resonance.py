#!/usr/bin/env python3
"""夜課共鳴（NIGHT_LESSONS 五個分支各五階的「共鳴」表，共 25 句）→ `night_resonance`（工單 0kq-N；DATA 3.1；M4-night-resonance）。

出處：
- 分支、階、效果的文字：docs/content/NIGHT_LESSONS.md 各分支（`## 共通／關係／感官／身體／扮相`）「**共鳴**」下面的表（欄：階、效果、份量）。
- 場景的寫法（`scene`）：dict/night_resonance.json（讀法與格式照 engine/src/features/scene/night.ts 的 resonanceProblems；
  25 筆的寫法對照 engine/tests/features/M4-night-resonance.test.ts 的 RESONANCES，那是引擎驗收時對這張表寫的）。
- id：`nr_<分支>_<階>`（欄位表範例 nr_sense_1）；name：`<分支>共鳴 <階>`（文件沒有給共鳴名字，只有效果句，所以名字用分支加階；desc 是文件的效果句，原樣）。

規矩同 night_skills.py：照規格原樣轉寫，不改數、不補沒寫的。文件的效果句和 dict 記的 text 不一樣（文件改了這裡沒跟上）、
文件少了或多了一階、欄位表驗不過，整筆不轉並記 hold。dict 的 note 是引擎讀法與原文的差別（近似），記 residual（不 hold）。
輸出 out/night_resonance.json、night_resonance.src.json、night_resonance.unresolved.json。
用法：python3 -I tools/import/night_resonance.py [--out DIR]
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
from lib import md, pack, schema  # noqa: E402

TOOL = 'tools/import/night_resonance.py'
DOC = 'docs/content/NIGHT_LESSONS.md'
KIND = 'night_resonance'
BRANCH = {'共通': 'common', '關係': 'relation', '感官': 'sense', '身體': 'body', '扮相': 'costume'}
UNEFFECTIVE_MARK = '（未生效）'


def _clean(v: str) -> str:
    """判斷與輸出的文字都先去掉 Markdown 記號；「（未生效）」標記不是規格（0kq），沒生效的才會有，轉出來的共鳴已經生效，不帶。"""
    return md.strip_md(v).replace(UNEFFECTIVE_MARK, '').strip()


def _rows() -> dict:
    """NIGHT_LESSONS 的共鳴表 → { (分支 id, 階): { text, line } }。"""
    doc = md.load(os.path.join(ROOT, DOC))
    hs = md.headings(doc)
    out: dict = {}
    for t in md.tables(doc, 1, len(doc.lines), hs):
        if t.header != ['階', '效果', '份量']:
            continue
        sec = md.section_of(hs, t.line, 2)
        br = BRANCH.get((sec.text if sec else '').strip())
        if br is None:
            continue
        for r in t.rows:
            if not r.ok or not re.fullmatch(r'\d', r.by['階'].strip()):
                continue
            out[(br, int(r.by['階']))] = {'text': _clean(r.by['效果']), 'line': r.line}
    return out


def convert() -> dict:
    d = json.load(open(os.path.join(HERE, 'dict', 'night_resonance.json'), encoding='utf-8'))
    rows = _rows()
    table = schema.load_schema(KIND)
    entries, src, un = [], {}, []
    names = {v: k for k, v in BRANCH.items()}

    def prob(sid, line, cls, text, reason, hold=True):
        un.append({'kind': KIND, 'id': sid, 'class': cls, 'hold': hold, 'line': line, 'text': str(text)[:120], 'reason': reason})

    seen = set()
    for x in d['entries']:
        key = (x['branch'], x['tier'])
        sid = f'nr_{x["branch"]}_{x["tier"]}'
        seen.add(key)
        r = rows.get(key)
        if r is None:
            prob(sid, 0, 'field-mismatch', sid, f'{DOC} 的{names[x["branch"]]}共鳴表沒有第 {x["tier"]} 階')
            continue
        if r['text'] != x['text']:
            prob(sid, r['line'], 'field-mismatch', r['text'], f'文件的效果句和 dict 記的不一樣（dict：{x["text"]}）；文件改了，dict 的寫法要跟著看過')
            continue
        desc = re.sub(r'[，、]?[A-Z][A-Z_]+ \d[\d.]*', '', r['text'])   # 玩家看得到的 desc 不帶設計書出處（「LEWD_SYSTEM 3.5」）
        e = {'id': sid, 'branch': x['branch'], 'tier': x['tier'], 'name': f'{names[x["branch"]]}共鳴 {x["tier"]}', 'desc': desc, 'scene': copy.deepcopy(x['scene'])}
        bad = schema.check_entry(table, e)
        if bad:
            for p in bad:
                prob(sid, r['line'], 'schema', p['path'], p['msg'])
            continue
        if x.get('note'):
            prob(sid, r['line'], 'residual', x['text'], x['note'], False)
        entries.append(e)
        src[sid] = {'doc': f'{DOC}；{os.path.relpath(os.path.join(HERE, "dict", "night_resonance.json"), ROOT)}', 'section': f'{names[x["branch"]]} / 共鳴 / {x["tier"]} 階', 'line': r['line']}
    for key, r in rows.items():
        if key not in seen:
            prob(f'nr_{key[0]}_{key[1]}', r['line'], 'field-mismatch', r['text'], 'dict 沒有這一階的場景寫法')
    return {'entries': entries, 'src': src, 'unresolved': un}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='夜課共鳴 → night_resonance')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    r = convert()
    batch = {'tool': TOOL, 'source': [DOC, 'tools/import/dict/night_resonance.json'], 'ticket': '0kq-N', 'count': len(r['entries'])}
    pack.write_kind(a.out, KIND, r['entries'], r['src'], batch)
    with open(os.path.join(a.out, 'night_resonance.unresolved.json'), 'w', encoding='utf-8') as f:
        f.write(json.dumps({'_batch': batch, 'unresolved': r['unresolved']}, ensure_ascii=False, indent=2) + '\n')
    held = [u for u in r['unresolved'] if u['hold']]
    print(f'night_resonance：{len(r["entries"])} 筆；unresolved {len(r["unresolved"])} 條（hold {len(held)}）→ {a.out}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
