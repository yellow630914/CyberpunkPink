#!/usr/bin/env python3
"""敵人的招牌行動（最常見的幾種）→ `ability`（`enemy: true`）＋ 把 signature 改成引用它們的 id（工單 0kq-XC #1）。

背景：名冊的招牌行動轉出來全是 `{ name, text }`，引擎收下、不做效果（features/enemies/stats.ts 只收字串能力 id 進
`unit.ext.abilities.equipped`）。0kq-L 已經把低血大招接上；這一張照同一個做法，把最常見的四種型態接上：
  命中 ±（標記給全隊命中 +2、全隊命中 +1、被攻擊時對方命中 −N 的反應與被動）、遮蔽（升一級）、額外傷害骰的攻擊。
位移（換位不花行動點）、感載／RAM、釘住、追蹤度、召喚等其他型態不做，原樣留 `{ name, text }`。

做法：
- 資料在 tools/import/dict/enemy_signature.json（每一組有出處與「近似」的說明）；只用引擎現有的效果鍵，不開新機制。
- 一組（family）列出名冊的原文（逐字相同才算）與一份能力的內容；原文每一種各做一個能力（id = 前綴 + 第一隻敵人的 id），
  同一段原文的敵人（基準敵人與它的具名敵人）共用同一個能力；能力的 `name`、`text` 取自名冊那一筆（原樣保留）。
- 能力內容裡 `{name}` 會換成能力的名字（給 buff 的顯示名）。
- 要在 enemies、named_enemies、legacy_copy、enemy_lowhp 之後跑；重跑不會重複（可單獨跑）。

用法（在 repo 根目錄）：python3 -I tools/import/enemy_signature.py
"""
from __future__ import annotations

import argparse
import copy
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import pack  # noqa: E402
import enemy_lowhp as LOW  # noqa: E402

ROOT = LOW.ROOT
ROSTER = LOW.ROSTER
TOOL = 'tools/import/enemy_signature.py'
DICT = os.path.join(HERE, 'dict', 'enemy_signature.json')
NET_KINDS = ('lace', 'program')


def load_dict(path: str = DICT) -> dict:
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def _fill(obj, name: str):
    if isinstance(obj, str):
        return obj.replace('{name}', name)
    if isinstance(obj, list):
        return [_fill(x, name) for x in obj]
    if isinstance(obj, dict):
        return {k: _fill(v, name) for k, v in obj.items()}
    return obj


_REF = re.compile(r'（\[[^\]]*\]\([^)]*\)[^）]*）')


def _norm(text: str) -> str:
    """原文去掉出處連結（`（[X](path) 9.2 節）`）：進包時 player_text 會去掉，字典裡寫的是去掉之後的樣子。"""
    return _REF.sub('', text or '')


def _slug(eid: str) -> str:
    return eid[3:] if eid.startswith('en_') else eid


def ability_ids(d: dict, enemies: list[dict]) -> dict[str, str]:
    """原文 → 能力 id（每一組的每一種原文各一個；id = 前綴 + 第一隻有這段原文的敵人）。"""
    out: dict[str, str] = {}
    for fam in d['families']:
        for text in fam['texts']:
            for e in enemies:
                if any(isinstance(s, dict) and _norm(s.get('text')) == text for s in e.get('signature') or []):
                    out[text] = f'{fam["prefix"]}_{_slug(e["id"])}'
                    break
    return out


def convert(out: str, roster_path: str | None = None) -> dict:
    """回傳 { enemies, ability, ability_src, unresolved, matched, made }；不寫檔。"""
    d = load_dict()
    enemies, enemy_src = pack.read_kind(out, 'enemy')
    abilities, ability_src = pack.read_kind(out, 'ability')
    enemies = copy.deepcopy(enemies)
    prefixes = tuple(f['prefix'] + '_' for f in d['families'])
    # 重跑：上一輪做的能力先拿掉；敵人身上已改成引用的，從舊能力找回名字與原文
    old = {a['id']: a for a in abilities if a['id'].startswith(prefixes)}
    abilities = [a for a in abilities if a['id'] not in old]
    ability_src = {k: v for k, v in ability_src.items() if k not in old}
    for e in enemies:
        sig = e.get('signature') or []
        for i, s in enumerate(sig):
            if isinstance(s, str) and s in old:
                sig[i] = {'name': old[s]['name'], 'text': old[s]['text']}
    lines: list[str] = []
    rp = roster_path or os.path.join(ROOT, ROSTER)
    if os.path.exists(rp):
        with open(rp, encoding='utf-8') as f:
            lines = f.read().split('\n')
    ids = ability_ids(d, enemies)
    fam_of: dict[str, dict] = {t: f for f in d['families'] for t in f['texts']}
    unresolved: list[dict] = []
    matched: dict[str, str] = {}
    first: dict[str, dict] = {}
    for e in enemies:
        for i, s in enumerate(e.get('signature') or []):
            if not (isinstance(s, dict) and _norm(s.get('text')) in ids):
                continue
            fam = fam_of[_norm(s['text'])]
            if str(e.get('kind')) in NET_KINDS and not fam.get('net_ok'):
                unresolved.append({'id': e['id'], 'reason': '內海欄的敵人，這一組只有現實欄的效果；留原文', 'name': s['name'], 'text': s['text'], 'hold': False})
                continue
            aid = ids[_norm(s['text'])]
            first.setdefault(aid, {'name': s['name'], 'text': s['text'], 'eid': e['id'], 'fam': fam})
            e['signature'][i] = aid
            matched[f'{e["id"]}|{s["name"]}'] = aid
    made: list[dict] = []
    made_src: dict = {}
    for aid, f in first.items():
        fam = f['fam']
        body = _fill(copy.deepcopy(fam['ability']), f['name'])
        shown = re.sub(r'^（[^（）]*起）|（被動）$', '', f['name'])   # 名字不帶「（II 級起）」「（被動）」（工單 0mg，V-C10 068）
        row: dict = {'id': aid, 'name': shown, 'text': f['text'], 'enemy': True, 'kind': body.pop('kind')}
        cells = LOW._cells(f['text'])
        if cells is not None:
            row['cells'] = cells
        for k in ('use', 'meat', 'net', 'ai'):
            if k in body:
                row[k] = body[k]
        made.append(row)
        es = enemy_src.get(f['eid'], {})
        made_src[aid] = {'doc': ROSTER, 'section': f'{es.get("section", "")} / {f["name"]}', 'line': LOW._line_of(lines, f['text'], es.get('line', 0)), 'by': TOOL, 'family': fam['name'],
                         **({'approx': fam['approx']} if fam.get('approx') else {})}
    return {'enemies': enemies, 'enemy_src': enemy_src, 'ability': abilities + made, 'ability_src': {**ability_src, **made_src}, 'unresolved': unresolved, 'matched': matched, 'made': made}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='敵人最常見的招牌行動轉成 enemy: true 的技能')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    r = convert(a.out)
    _, old_ab_src = pack.read_kind(a.out, 'ability')
    _, old_en_src = pack.read_kind(a.out, 'enemy')
    ab_batch = dict(old_ab_src.get('_batch') or {}, enemy_signature={'tool': TOOL, 'ticket': '0kq-XC', 'count': len(r['made']), 'note': '敵人最常見的招牌行動（enemy: true）；來源 tools/import/dict/enemy_signature.json'})
    pack.write_kind(a.out, 'ability', r['ability'], r['ability_src'], ab_batch)
    en_batch = dict(old_en_src.get('_batch') or {}, enemy_signature={'tool': TOOL, 'ticket': '0kq-XC', 'converted': len(r['matched']), 'note': '招牌行動的 signature 改成引用 enemy: true 的技能 id（名冊原文在技能的 name、text）'})
    pack.write_kind(a.out, 'enemy', r['enemies'], r['enemy_src'], en_batch)
    with open(os.path.join(a.out, 'enemy_signature.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': {'tool': TOOL, 'ticket': '0kq-XC', 'abilities': len(r['made']), 'enemies': len(r['matched']), 'unresolved': len(r['unresolved'])}, 'unresolved': r['unresolved']}, f, ensure_ascii=False, indent=1)
        f.write('\n')
    fams: dict[str, int] = {}
    ab_fam = {a['id']: r['ability_src'][a['id']]['family'] for a in r['made']}
    for aid in r['matched'].values():
        fams[ab_fam[aid]] = fams.get(ab_fam[aid], 0) + 1
    print(f'enemy_signature：{len(r["made"])} 個能力、{len(r["matched"])} 筆招牌改成引用；{len(r["unresolved"])} 筆留原文')
    for name, n in fams.items():
        print(f'  - {name}：{n} 筆')
    for u in r['unresolved']:
        print('  ! ', u['id'], u['reason'][:60])
    return 0


if __name__ == '__main__':
    sys.exit(main())
