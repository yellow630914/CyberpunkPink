"""對帳（import-plan 3.5 層 1）：設計書的 id 和世界包的 id，雙向各看一次。

  doc_only   文件有、包沒有（每一筆要有理由，沒有理由的是 unexplained）
  pack_only  包有、文件沒有（例：由資料檔補的跟班；同樣要有理由）
  both       兩邊都有

文件這一邊的 id 從標題的「（`id`）」機械取出（lib/md.py），哪一份文件、哪一級標題、什麼前綴算哪一種，寫在 DOC_SOURCES；
新的種類（切片 A 以後）在這裡加一列。包這一邊讀轉換器輸出的 <種類>.json，或一個世界包的 content[<種類>]。
理由來自轉換器自己的 unresolved 報告（skipped、rejected）與出處（src 指到資料檔的）。

用法（repo 根目錄）：
  python3 -I tools/import/lib/coverage.py enemy                # 讀 tools/import/out/enemy*.json
  python3 -I tools/import/lib/coverage.py enemy --out DIR --json
只用標準庫。
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from typing import Optional

HERE = os.path.dirname(os.path.abspath(__file__))
if __name__ == '__main__':
    sys.path.insert(0, os.path.dirname(HERE))

from lib import md  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(os.path.dirname(HERE), 'out')

# 種類 → 文件這一邊怎麼取 id。level：標題級數；prefix：id 前綴；stop：遇到這個標題（文字開頭）就停（含）。
DOC_SOURCES: dict[str, dict] = {
    'enemy': {'doc': 'docs/content/ENEMY_ROSTER.md', 'level': 4, 'prefix': 'en_', 'stop': '六、'},
    'pr_opponent': {'doc': 'docs/content/ENEMY_ROSTER.md', 'level': 4, 'prefix': 'pr_', 'start': '六、', 'stop': '七、'},
    # 切片 A（IMP-3-slice-a）：文件這一邊的 id 由各轉換器的 doc_ids 給（標題沒有「（`id`）」的種類）。func：'模組:函式[:參數]'。
    'special_map': {'func': 'maps:doc_ids'},
    'faction': {'func': 'factions:doc_ids'},
    'facility_type': {'func': 'facility:doc_ids'},
    'stream_goal': {'func': 'commission_templates:doc_ids_of:stream_goal'},
    'commission_modifier': {'func': 'commission_templates:doc_ids_of:commission_modifier'},
    'commission_type': {'func': 'commission_templates:doc_ids_of:commission_type'},
    'commission_link': {'func': 'commission_templates:doc_ids_of:commission_link'},
    'transit_line': {'func': 'transit:doc_ids'},
    'rogue_ai': {'func': 'rogue_ai:doc_ids'},
    # 切片 B（IMP-4-slice-b）：ITEMS 各表的 id（items.doc_ids_of；規則在 ITEMS 1.6）。
    'item': {'func': 'items:doc_ids_of:item'},
    'blueprint': {'func': 'items:doc_ids_of:blueprint'},
    'part': {'func': 'items:doc_ids_of:part'},
    'quirk': {'func': 'items:doc_ids_of:quirk'},
    'construct': {'func': 'items:doc_ids_of:construct'},
    'skin': {'func': 'items:doc_ids_of:skin'},
    'quickhack': {'func': 'items:doc_ids_of:quickhack'},
    'mech_frame': {'func': 'items:doc_ids_of:mech_frame'},
    'mech_weapon': {'func': 'items:doc_ids_of:mech_weapon'},
    'vehicle': {'func': 'items:doc_ids_of:vehicle'},
    'vehicle_mod': {'func': 'items:doc_ids_of:vehicle_mod'},
    'vehicle_shop': {'func': 'items:doc_ids_of:vehicle_shop'},
    'position': {'func': 'items:doc_ids_of:position'},
    # 事件（IMP-25）：LURE_EVENTS、ADULT_EVENTS、EVENTS_CITY 三份的「（`id`）」標題；戰敗事件另一份。
    'event': {'func': 'events:doc_ids'},
    'defeat_event': {'func': 'defeat:doc_ids'},
    # 任務（IMP-38）：QUESTS、BOND_QUESTS 每一條線的「系列 id」。
    'quest': {'func': 'quests:doc_ids'},
}


def doc_ids(kind: str, root: str = ROOT) -> dict[str, dict]:
    """{ id: { line, title } }（文件順序）。"""
    s = DOC_SOURCES[kind]
    if 'func' in s:
        import importlib
        mod, fn, *arg = s['func'].split(':')
        return getattr(importlib.import_module(mod), fn)(*arg, root=root)
    doc = md.load(os.path.join(root, s['doc']))
    hs = md.headings(doc)
    start = next((h.line for h in hs if h.level == 2 and s.get('start') and h.text.lstrip('0123456789. ').startswith(s['start'])), 0) if s.get('start') else 0
    stop = next((h.line for h in hs if h.level == 2 and s.get('stop') and h.text.lstrip('0123456789. ').startswith(s['stop'])), len(doc.lines) + 1)
    out: dict[str, dict] = {}
    for h in hs:
        if h.level == s['level'] and h.id and h.id.startswith(s['prefix']) and start <= h.line < stop:
            out.setdefault(h.id, {'line': h.line, 'title': h.title})
    return out


def pack_ids_of(entries: list[dict]) -> list[str]:
    return [e['id'] for e in entries if isinstance(e, dict) and isinstance(e.get('id'), str)]


def reconcile(doc: dict[str, dict], pack: list[str], explain_doc_only: Optional[dict[str, str]] = None, explain_pack_only: Optional[dict[str, str]] = None) -> dict:
    ed, ep = explain_doc_only or {}, explain_pack_only or {}
    pset = set(pack)
    doc_only = [{'id': i, 'line': v['line'], 'title': v['title'], 'reason': ed.get(i)} for i, v in doc.items() if i not in pset]
    pack_only = [{'id': i, 'reason': ep.get(i)} for i in pack if i not in doc]
    return {
        'doc': len(doc), 'pack': len(pack), 'both': sum(1 for i in pack if i in doc),
        'doc_only': doc_only, 'pack_only': pack_only,
        'unexplained_doc_only': [x['id'] for x in doc_only if not x['reason']],
        'unexplained_pack_only': [x['id'] for x in pack_only if not x['reason']],
        'duplicate_pack_ids': sorted({i for i in pack if pack.count(i) > 1}),
    }


def render(kind: str, rep: dict) -> str:
    L = [f'對帳 {kind}：文件 {rep["doc"]}、包 {rep["pack"]}、兩邊都有 {rep["both"]}；'
         f'文件有包沒有 {len(rep["doc_only"])}（沒有理由 {len(rep["unexplained_doc_only"])}）；包有文件沒有 {len(rep["pack_only"])}（沒有理由 {len(rep["unexplained_pack_only"])}）'
         + (f'；包裡 id 重複 {rep["duplicate_pack_ids"]}' if rep['duplicate_pack_ids'] else '')]
    groups: dict[str, list[str]] = {}
    for x in rep['doc_only']:
        groups.setdefault((x['reason'] or '〈沒有理由〉').split('（')[0], []).append(x['id'])
    for r, ids in groups.items():
        L.append(f'  文件有包沒有 × {len(ids)}：{r}')
        L.append('    ' + '、'.join(ids[:8]) + (f' …（共 {len(ids)}）' if len(ids) > 8 else ''))
    groups = {}
    for x in rep['pack_only']:
        groups.setdefault(x['reason'] or '〈沒有理由〉', []).append(x['id'])
    for r, ids in groups.items():
        L.append(f'  包有文件沒有 × {len(ids)}：{r}')
        L.append('    ' + '、'.join(ids))
    return '\n'.join(L)


def for_kind(kind: str, out_dir: str = OUT, root: str = ROOT) -> dict:
    """對轉換器輸出（out_dir/<kind>.json、<kind>.src.json、<kind>.unresolved.json）對帳。"""
    with open(os.path.join(out_dir, kind + '.json'), encoding='utf-8') as f:
        entries = json.load(f)
    src: dict = {}
    p = os.path.join(out_dir, kind + '.src.json')
    if os.path.exists(p):
        with open(p, encoding='utf-8') as f:
            src = json.load(f)
    unres: dict = {}
    p = os.path.join(out_dir, kind + '.unresolved.json')
    if os.path.exists(p):
        with open(p, encoding='utf-8') as f:
            unres = json.load(f)
    ed = {i: v['reason'] for i, v in (unres.get('skipped') or {}).items()}
    for i, v in (unres.get('rejected') or {}).items():
        ed[i] = '轉出來了但沒進包（' + v.get('kind', '') + '）：' + '；'.join(x['msg'] if isinstance(x, dict) and 'msg' in x else str(x) for x in v.get('problems', [])[:2])
    ep = {i: s['section'] for i, s in src.items() if i != '_batch' and isinstance(s, dict) and not str(s.get('doc', '')).startswith('docs/')}
    return reconcile(doc_ids(kind, root), pack_ids_of(entries), ed, ep)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='設計書的 id 和世界包的 id 雙向對帳')
    ap.add_argument('kind', choices=sorted(DOC_SOURCES))
    ap.add_argument('--out', default=OUT)
    ap.add_argument('--json', action='store_true')
    a = ap.parse_args(argv)
    rep = for_kind(a.kind, a.out)
    print(json.dumps(rep, ensure_ascii=False, indent=2) if a.json else render(a.kind, rep))
    return 1 if (rep['unexplained_doc_only'] or rep['unexplained_pack_only'] or rep['duplicate_pack_ids']) else 0


if __name__ == '__main__':
    sys.exit(main())
