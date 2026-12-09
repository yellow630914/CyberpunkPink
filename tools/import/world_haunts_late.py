#!/usr/bin/env python3
"""後補進 npc.json 的人的出沒表（工單 IMP-58）：NPCS 14.2 有列、但 world_people.py 跑的時候 npc.json 還沒有的人。

world_people.py 寫 out/npc.json 時只認識 NPCS 1.5 資料對照表的人；任務轉換補的人（quests.py 的 QUEST_NPCS，現在只有 `npc_xiaochu` 小雛）要等 quests.py 之後才進 npc.json。
這支接在 quests.py 之後：讀 14.2，對 npc.json 裡還沒有 haunts 的人補上（已經有的不動），出處記進 npc.src.json（section 加「haunts：14.2」）。可重跑。

用法：python3 -I tools/import/world_haunts_late.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import world_haunts  # noqa: E402
from lib import pack  # noqa: E402
from world_common import OUT, load_doc, read_json, validate  # noqa: E402
from world_people import SEC_HAUNTS, _haunts_by_npc  # noqa: E402

TOOL = 'tools/import/world_haunts_late.py'


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='NPCS 14.2 → 後補進 npc.json 的人的 haunts')
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    doc = load_doc('NPCS')
    by, first, bad = _haunts_by_npc(doc, a.out)
    if bad:
        sys.stderr.write(json.dumps(bad, ensure_ascii=False)[:800] + '\n')
        return 1
    es, src = pack.read_kind(a.out, 'npc')
    done = []
    out = []
    for e in es:
        if e['id'] in by and not e.get('haunts'):
            e = {**e, 'haunts': by[e['id']]}
            e['note'] = (e.get('note', '') + f' haunts：NPCS 14.2 出沒表第 {first[e["id"]]} 行起（IMP-58；{TOOL}）。').strip()
            s = dict(src.get(e['id'], {}))
            s['section'] = (s.get('section', '') + '；haunts：' + SEC_HAUNTS).lstrip('；')
            src[e['id']] = s
            done.append(e['id'])
        out.append(e)
    v = validate('npc', out, {e['id']: src.get(e['id'], {}) for e in out})
    if v['rejected']:
        sys.stderr.write(f'欄位表沒過：{json.dumps(v["rejected"], ensure_ascii=False)[:600]}\n')
        return 1
    batch = (src.get('_batch') or {}) if isinstance(src.get('_batch'), dict) else {}
    batch = dict(batch, imp58_haunts={'tool': TOOL, 'added': len(done)})
    keep = {k: v_ for k, v_ in src.items() if k != '_batch'}
    pack.write_kind(a.out, 'npc', out, keep, batch)
    print(f'npc：補 {len(done)} 位的出沒表（{"、".join(done)}）')
    return 0


if __name__ == '__main__':
    sys.exit(main())
