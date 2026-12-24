#!/usr/bin/env python3
"""敵人的低血大招 → `ability`（`enemy: true`）＋ 把敵人的 signature 改成引用它們的 id（工單 0kq-L）。

背景：名冊的招牌行動轉出來全是 `{ name, text }`，引擎收下、不做效果（features/enemies/stats.ts）；
引擎早就有低血大招（ai.unlock: 'low'：生命 ≤ 40% 或餘韻疊到承受層數 − 1 才進候選、分數 +1、每場一次；
dev/work/M1b-enemy-moves.md、ENEMIES 4.5 節），可是包裡沒有任何 `enemy: true` 的技能，所以那 76 筆一筆都沒生效。

做法：
- 效果資料在 tools/import/dict/enemy_lowhp.json（每一筆有出處與「近似」的說明）；只用引擎現有的效果鍵，不開新機制。
- 一個能力可以給好幾隻敵人共用（基準敵人與它的具名敵人、同一段原文的）。
- 能力的 `name`、`text` 取自名冊那一筆的原文（原樣保留，給 AI 與玩家看）；效果在 `meat`／`net` 欄。
- 轉不出來的（字典的 unconverted）與名冊裡有、字典沒收的低血大招：留 `{ name, text }` 原樣、記進 out/enemy_lowhp.unresolved.json。
- 其他非低血的招牌不動。

要在 enemies.py、named_enemies.py、legacy_copy.py（含 --picks）之後跑；重跑不會重複（可單獨跑）。

用法（在 repo 根目錄）：python3 -I tools/import/enemy_lowhp.py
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

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
ROSTER = 'docs/content/ENEMY_ROSTER.md'
TOOL = 'tools/import/enemy_lowhp.py'
DICT = os.path.join(HERE, 'dict', 'enemy_lowhp.json')
DEFAULT_PREFIX = '低血大招'


def show_name(name: str, text: str) -> str:
    """戰鬥紀錄顯示的名字（工單 0mg，V-C10 042）：拿掉「低血大招・／「／全形空格」前綴；只有前綴的取原文第一句。"""
    if not name.startswith(DEFAULT_PREFIX):
        return name
    rest = name[len(DEFAULT_PREFIX):].strip(' ・／\u3000「」')
    return rest or text.split('。', 1)[0].strip()
CELLS_RE = re.compile(r'份量(?:最多)?\s*(\d+)\s*格')


def load_dict(path: str = DICT) -> dict:
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def _cells(text: str):
    m = CELLS_RE.search(text or '')
    return int(m.group(1)) if m else None


def _line_of(lines: list[str], text: str, after: int) -> int:
    """名冊裡這一句原文所在的行（從那隻敵人的標題往下找）；找不到回標題行。"""
    key = (text or '')[:12]
    if key:
        for i in range(max(0, after - 1), len(lines)):
            if key in lines[i]:
                return i + 1
    return after


def convert(out: str, roster_path: str | None = None) -> dict:
    """回傳 { enemies, ability, ability_src, unresolved, matched }；不寫檔。"""
    d = load_dict()
    enemies, enemy_src = pack.read_kind(out, 'enemy')
    abilities, ability_src = pack.read_kind(out, 'ability')
    by_id = {e['id']: e for e in enemies}
    ours = {e['id'] for e in d['entries']}
    # 重跑：先把上一輪加的拿掉（資料還是從名冊轉出來的，所以名字與原文要先記下來）
    old = {a['id']: a for a in abilities if a['id'] in ours}
    abilities = [a for a in abilities if a['id'] not in ours]
    ability_src = {k: v for k, v in ability_src.items() if k not in ours}
    lines: list[str] = []
    rp = roster_path or os.path.join(ROOT, ROSTER)
    if os.path.exists(rp):
        with open(rp, encoding='utf-8') as f:
            lines = f.read().split('\n')
    ai_base = {k: v for k, v in d['ai'].items() if not k.startswith('_')}
    unresolved: list[dict] = []
    matched: dict[str, str] = {}   # 敵人 id（加前綴）→ 能力 id
    made: list[dict] = []
    made_src: dict = {}
    enemies = copy.deepcopy(enemies)
    by_id = {e['id']: e for e in enemies}

    for ent in d['entries']:
        aid = ent['id']
        prefix = ent.get('name_prefix', DEFAULT_PREFIX)
        first = None   # 第一筆名冊的原文（名字、原文、敵人）
        for eid in ent['enemies']:
            e = by_id.get(eid)
            if e is None:
                unresolved.append({'id': eid, 'reason': '字典指到的敵人不在 out/enemy.json', 'ability': aid})
                continue
            sig = e.get('signature') or []
            idx = next((i for i, s in enumerate(sig) if isinstance(s, dict) and str(s.get('name', '')).startswith(prefix)), None)
            if idx is None:
                if aid in sig:   # 已經轉過（單獨重跑）
                    matched[f'{eid}|{prefix}'] = aid
                    if first is None and aid in old:
                        first = {'name': old[aid]['name'], 'text': old[aid]['text'], 'eid': eid}
                    continue
                unresolved.append({'id': eid, 'reason': f'名冊裡找不到名字以「{prefix}」開頭的招牌行動', 'ability': aid})
                continue
            s = sig[idx]
            if first is None:
                first = {'name': s['name'], 'text': s['text'], 'eid': eid}
            sig[idx] = aid
            matched[f'{eid}|{prefix}'] = aid
        if first is None:
            continue
        body = copy.deepcopy(ent['ability'])
        row: dict = {'id': aid, 'name': show_name(first['name'], first['text']), 'text': first['text'], 'enemy': True, 'kind': body.pop('kind')}
        cells = _cells(first['text'])
        if cells is not None:
            row['cells'] = cells
        for k in ('use', 'meat', 'net'):
            if k in body:
                row[k] = body[k]
        if ent.get('ai'):
            row['ai'] = dict(ai_base)
        made.append(row)
        es = enemy_src.get(first['eid'], {})
        made_src[aid] = {'doc': ROSTER, 'section': f'{es.get("section", "")} / {first["name"]}', 'line': _line_of(lines, first['text'], es.get('line', 0)), 'by': TOOL,
                         **({'approx': ent['approx']} if ent.get('approx') else {})}

    # 名冊裡有、字典沒收、也沒說轉不了的低血大招：留原文並記下
    listed = {(i, DEFAULT_PREFIX) for e in d['entries'] for i in e['enemies'] if e.get('name_prefix', DEFAULT_PREFIX) == DEFAULT_PREFIX}
    for e in enemies:
        for s in e.get('signature') or []:
            if isinstance(s, dict) and str(s.get('name', '')).startswith(DEFAULT_PREFIX):
                if e['id'] in d.get('unconverted', {}):
                    unresolved.append({'id': e['id'], 'reason': '轉不出來（效果鍵表達不了）：' + d['unconverted'][e['id']], 'name': s['name'], 'text': s['text'], 'hold': False})
                elif (e['id'], DEFAULT_PREFIX) not in listed:
                    unresolved.append({'id': e['id'], 'reason': '名冊有低血大招、字典沒收也沒列入 unconverted', 'name': s['name'], 'text': s['text']})
    return {'enemies': enemies, 'enemy_src': enemy_src, 'ability': abilities + made, 'ability_src': {**ability_src, **made_src}, 'unresolved': unresolved, 'matched': matched, 'made': made}


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='敵人的低血大招轉成 enemy: true 的技能')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    r = convert(a.out)
    _, old_ab_src = pack.read_kind(a.out, 'ability')
    _, old_en_src = pack.read_kind(a.out, 'enemy')
    ab_batch = dict(old_ab_src.get('_batch') or {}, enemy_lowhp={'tool': TOOL, 'ticket': '0kq-L', 'count': len(r['made']), 'note': '敵人的低血大招（enemy: true）；來源 tools/import/dict/enemy_lowhp.json'})
    pack.write_kind(a.out, 'ability', r['ability'], r['ability_src'], ab_batch)
    en_batch = dict(old_en_src.get('_batch') or {}, enemy_lowhp={'tool': TOOL, 'ticket': '0kq-L', 'converted': len(r['matched']), 'note': '低血大招的 signature 改成引用 enemy: true 的技能 id（名冊原文在技能的 name、text）'})
    pack.write_kind(a.out, 'enemy', r['enemies'], r['enemy_src'], en_batch)
    with open(os.path.join(a.out, 'enemy_lowhp.unresolved.json'), 'w', encoding='utf-8') as f:
        json.dump({'_batch': {'tool': TOOL, 'ticket': '0kq-L', 'abilities': len(r['made']), 'enemies': len(r['matched']), 'unresolved': len(r['unresolved'])}, 'unresolved': r['unresolved']}, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'enemy_lowhp：{len(r["made"])} 個能力、{len(r["matched"])} 筆招牌改成引用；{len(r["unresolved"])} 筆留原文')
    for u in r['unresolved']:
        print('  -', u['id'], u['reason'][:60])
    return 0


if __name__ == '__main__':
    sys.exit(main())
