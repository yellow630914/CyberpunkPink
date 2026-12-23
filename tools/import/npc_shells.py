#!/usr/bin/env python3
"""流竄 AI 的殼角色、`npc_crow`、`npc_shirayuri`：DATA 1.1 節 id 表 → 補進 out/npc.json（工單 IMP-42；dev/work/AUDIT-legacy-ids.md 1.1 節）。

- 流竄 AI（DATA 1.1 節「流竄 AI」表，42 列，`npc_hearthside`…`npc_endless`）：每列一個 `npc`，欄位 id、name、rogue_ai: true、product（原本的產品名），和暫定資料的寫法一樣；
  引擎照 `ai_<x>` ↔ `npc_<x>` 找好感、cast 與任務線（features/npcs/index.ts topTagPool、questOfNpc）。不建 `ai_endless`（rogue_ai 的 41 筆照舊）。
  殼角色不需要年齡（暫定資料也沒寫），不寫 age。
- 具名 NPC 表裡「來源」是 QUESTS 的兩列（`npc_crow` 老鴉、`npc_shirayuri` 白百合）：id、name、note（表的說明欄，和暫定資料一樣）。
- 接在 world_people.py（寫 out/npc.json）之後：讀現有的 out/npc.json，已經有的 id 不動，只補沒有的；重跑 world_people 之後再跑這支就會再補回來。

用法：python3 -I tools/import/npc_shells.py [--out DIR] [--doc PATH]
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import pack  # noqa: E402
from world_common import validate  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
TOOL = 'tools/import/npc_shells.py'
DOC_REL = 'docs/systems/DATA.md'
OUT = os.path.join(HERE, 'out')
SEC_AI = 'DATA 1.1 節 id 表「流竄 AI」（NPCS 8.2 節；IMP-26A IM6、adr/0056）'
SEC_NPC = 'DATA 1.1 節 id 表「具名 NPC」（來源 QUESTS）'
EXTRA_NPC = ('npc_crow', 'npc_shirayuri')   # AUDIT-legacy-ids 的清單：具名 NPC 表裡來源是 QUESTS、npc 還沒有的兩列
# 年齡（V-C9 C9-003）：兩人不在 NPCS 1.5 的表裡。白百合照敵人 en_nm_fc_suppress_1 的描述「三十三歲」；老鴉的敵人描述是「瘦小的老人」，填 68（使用者 2026-12-23）。
EXTRA_AGE = {'npc_crow': 68, 'npc_shirayuri': 33}
_ROW = re.compile(r'^\|\s*`(npc_[a-z0-9_]+)`\s*\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|')


def rows(doc: str | None = None) -> tuple[list[dict], list[dict]]:
    """回 (流竄 AI 列, 其他具名 NPC 列)；每列 { id, name, third, line }。流竄 AI 從 `npc_hearthside` 起到 `npc_endless` 止（和 events.py ai_id 同一段）。"""
    with open(doc or os.path.join(ROOT, DOC_REL), encoding='utf-8') as f:
        lines = f.read().split('\n')
    ai, other, on = [], [], False
    for n, l in enumerate(lines, 1):
        m = _ROW.match(l)
        if not m:
            continue
        r = {'id': m.group(1), 'name': m.group(2), 'third': m.group(3), 'line': n}
        if m.group(1) == 'npc_hearthside':
            on = True
        if on:
            ai.append(r)
            if m.group(1) == 'npc_endless':
                on = False
        else:
            other.append(r)
    return ai, other


def convert(doc: str | None = None) -> dict:
    ai, other = rows(doc)
    entries, src = [], {}
    for r in ai:
        entries.append({'id': r['id'], 'name': r['name'], 'rogue_ai': True, 'product': r['third']})
        src[r['id']] = {'doc': DOC_REL, 'section': SEC_AI, 'line': r['line']}
    got = {r['id']: r for r in other}
    for nid in EXTRA_NPC:
        r = got.get(nid)
        if r is None:
            continue
        m = re.fullmatch(r'([^（(]+)[（(]([^）)]*)[）)]', r['name'])
        e = {'id': nid, 'name': (m.group(1) if m else r['name']).strip(), 'age': EXTRA_AGE[nid]}
        if m:
            e['note'] = m.group(2).strip()   # 表的說明（「老鴉（拆體客的具名精英）」括號裡那段）；0kj：不再連名字一起寫，名單上名字已經在前面
        entries.append(e)
        src[nid] = {'doc': DOC_REL, 'section': SEC_NPC, 'line': r['line']}
    return {'entries': entries, 'src': src}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='流竄 AI 殼、npc_crow、npc_shirayuri → out/npc.json')
    ap.add_argument('--out', default=OUT)
    ap.add_argument('--doc', default=None)
    a = ap.parse_args(argv)
    c = convert(a.doc)
    v = validate('npc', c['entries'], c['src'])
    if v['rejected']:
        sys.stderr.write(f'欄位表沒過：{json.dumps(v["rejected"], ensure_ascii=False)[:600]}\n')
        return 1
    old, old_src = pack.read_kind(a.out, 'npc')
    have = {e['id'] for e in old}
    add = [e for e in v['entries'] if e['id'] not in have]
    src = dict(old_src)
    src.pop('_batch', None)
    for e in add:
        src[e['id']] = v['src'][e['id']]
    batch = (old_src.get('_batch') or {}) if isinstance(old_src.get('_batch'), dict) else {}
    batch = dict(batch, imp42={'tool': TOOL, 'added': len(add)})
    pack.write_kind(a.out, 'npc', old + add, src, batch)
    print(f'npc：補 {len(add)} 筆（流竄 AI 殼 {sum(1 for e in add if e.get("rogue_ai"))}，其他 {sum(1 for e in add if not e.get("rogue_ai"))}）；共 {len(old) + len(add)} 筆')
    return 0


if __name__ == '__main__':
    sys.exit(main())
