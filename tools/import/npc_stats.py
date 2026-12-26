#!/usr/bin/env python3
"""固定人物的屬性與基本功（工單 fix-v017 F1）：NPCS 第 15 節的表 → out/npc.json 每一筆的 `attrs`、`skills`。

- 表頭有 `attrs` 與 `skills` 的表都讀（15.2 人、15.3 流竄 AI）。`attrs` 是六個數字（體格／反應／技術／智識／意志／魅力）；
  `skills` 是「名字 級數」用「、」分開，名字照 engine/data/rules/skills.json。
- 對不上就整支失敗、不寫檔：npc.json 有的人表上沒有、表上的 id 查不到、重複、數字不對、不認得的基本功。之後加新的人要在第 15 節補一列。
- 接在 world_people、npc_shells、quests 之後（npc.json 的人都進來了）。可重跑。

用法：python3 -I tools/import/npc_stats.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import md, pack  # noqa: E402
from world_common import OUT, load_doc, tick, validate  # noqa: E402

TOOL = 'tools/import/npc_stats.py'
SEC = '15. 屬性與基本功（attrs、skills）'
ATTRS = ('body', 'reflex', 'tech', 'intellect', 'resolve', 'charm')
SKILLS_JSON = os.path.normpath(os.path.join(HERE, '..', '..', 'engine', 'data', 'rules', 'skills.json'))


def skill_ids() -> dict[str, str]:
    with open(SKILLS_JSON, encoding='utf-8') as f:
        return {s['name']: s['id'] for s in json.load(f)}


def parse(doc=None) -> tuple[dict[str, dict], list[str]]:
    """NPCS 第 15 節 → ({ npc id: { attrs, skills, line } }, 問題)。"""
    doc = doc or load_doc('NPCS')
    hs = md.headings(doc)
    sec = next(h for h in hs if h.text.startswith('15. '))
    names = skill_ids()
    out: dict[str, dict] = {}
    bad: list[str] = []
    for t in md.tables(doc, sec.line, sec.end, hs):
        ia = next((i for i, h in enumerate(t.header) if '`attrs`' in h), None)
        ik = next((i for i, h in enumerate(t.header) if '`skills`' in h), None)
        if ia is None or ik is None:
            continue
        for r in t.rows:
            nid = tick(r.cells[1])
            at = f'NPCS 第 {r.line} 行 {nid}'
            vals = [int(x) for x in re.findall(r'\d+', r.cells[ia])]
            if len(vals) != 6 or not all(1 <= v <= 20 for v in vals):
                bad.append(f'{at}：屬性要是六個 1～20 的數字')
                continue
            skills: dict[str, int] = {}
            for part in r.cells[ik].split('、'):
                m = re.fullmatch(r'(\S+)\s+([1-6])', part.strip())
                if not m or m.group(1) not in names:
                    bad.append(f'{at}：看不懂的基本功「{part.strip()}」')
                elif names[m.group(1)] in skills:
                    bad.append(f'{at}：{m.group(1)}寫了兩次')
                else:
                    skills[names[m.group(1)]] = int(m.group(2))
            if nid in out:
                bad.append(f'{at}：寫了兩列')
            out[nid] = {'attrs': dict(zip(ATTRS, vals)), 'skills': skills, 'line': r.line}
    return out, bad


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='NPCS 第 15 節 → npc 的 attrs、skills')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    rows, bad = parse()
    es, src = pack.read_kind(a.out, 'npc')
    ids = {e['id'] for e in es}
    bad += [f'{i}（{e.get("name", "")}）：NPCS 第 15 節沒有這個人的屬性與基本功' for e in es for i in [e['id']] if i not in rows]
    bad += [f'NPCS 第 {r["line"]} 行 {i}：npc.json 沒有這個人' for i, r in rows.items() if i not in ids]
    if bad:
        sys.stderr.write('\n'.join(bad) + '\n')
        return 1
    out = []
    for e in es:
        r = rows[e['id']]
        out.append({**e, 'attrs': r['attrs'], 'skills': r['skills']})
        s = dict(src.get(e['id'], {}))
        base = str(s.get('section', '')).split('；attrs、skills：')[0]
        s['section'] = f'{base}；attrs、skills：{SEC} 第 {r["line"]} 行'.lstrip('；')
        src[e['id']] = s
    v = validate('npc', out, {e['id']: src[e['id']] for e in out})
    if v['rejected']:
        sys.stderr.write(f'欄位表沒過：{json.dumps(v["rejected"], ensure_ascii=False)[:600]}\n')
        return 1
    batch = (src.get('_batch') or {}) if isinstance(src.get('_batch'), dict) else {}
    keep = {k: x for k, x in src.items() if k != '_batch'}
    pack.write_kind(a.out, 'npc', out, keep, dict(batch, fix_v017_f1={'tool': TOOL, 'stats': len(out)}))
    print(f'npc：{len(out)} 位寫了屬性與基本功')
    return 0


if __name__ == '__main__':
    sys.exit(main())
