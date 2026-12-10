"""0bv：成人場景的 `start_position` 由體位名換成體位 id（合成總包時；格式轉換，不改內容）。

文件（ADULT_EVENTS 第 6 點、BOND_QUESTS 1.1）要內容寫夜課的體位名（「跪姿」「靠牆」），有些後面還接說明（「靠牆；她用主播的明亮聲音……」「並躺（……）」）。
引擎的開場以前只對體位 id，名字永遠對不上，一律退回第一個基本體位（待修清單 Q9）。這裡把整包所有種類裡的 `start_position` 換成 id：
- 先對整串（id 或名字）；對不上時取「；」「（」「，」等說明符號前面那段再對。
- 說明文字不進欄位（欄位沒有地方讀它）；逐筆原值與新值記進 out/start_position.records.json。
- 對不上任何體位的原樣留著，記進紀錄的 unresolved（不替內容做任何判斷）。
只用標準庫。
"""
from __future__ import annotations

import json
import os
import re
from typing import Any

_SPLIT = re.compile(r'[；;（(，,、。]')


def resolve(value: str, by_name: dict, ids: set) -> str | None:
    """體位名或 id（後面可接說明）→ 體位 id；對不上是 None。"""
    w = value.strip()
    if not w:
        return None
    if w in ids:
        return w
    if w in by_name:
        return by_name[w]
    lead = _SPLIT.split(w)[0].strip()
    if lead and lead != w:
        if lead in ids:
            return lead
        if lead in by_name:
            return by_name[lead]
    return None


def normalize(content: dict) -> dict:
    """就地把 content 裡每個 dict 的字串 `start_position` 換成體位 id；回傳 {'records': [...], 'unresolved': [...]}。"""
    positions = content.get('position') or []
    by_name = {p['name']: p['id'] for p in positions if isinstance(p, dict) and 'name' in p and 'id' in p}
    ids = {p['id'] for p in positions if isinstance(p, dict) and 'id' in p}
    records: list = []
    unresolved: list = []

    def walk(o: Any, kind: str, rid: str, path: str) -> None:
        if isinstance(o, dict):
            sp = o.get('start_position')
            if isinstance(sp, str):
                pid = resolve(sp, by_name, ids)
                if pid is None:
                    unresolved.append({'kind': kind, 'id': rid, 'path': path, 'from': sp})
                elif pid != sp:
                    records.append({'kind': kind, 'id': rid, 'path': path, 'from': sp, 'to': pid})
                    o['start_position'] = pid
            for k, v in o.items():
                walk(v, kind, rid, f'{path}.{k}' if path else k)
        elif isinstance(o, list):
            for i, v in enumerate(o):
                walk(v, kind, rid, f'{path}[{i}]')

    for kind, entries in content.items():
        if kind == 'position' or not isinstance(entries, list):
            continue
        for e in entries:
            if isinstance(e, dict):
                walk(e, kind, str(e.get('id', '')), '')
    return {'records': records, 'unresolved': unresolved}


def write_records(out: str, result: dict) -> None:
    with open(os.path.join(out, 'start_position.records.json'), 'w', encoding='utf-8') as fh:
        json.dump({'_batch': {'tool': 'tools/import/lib/start_position.py', 'ticket': '0bv', 'count': len(result['records']), 'unresolved': len(result['unresolved'])}, **result}, fh, ensure_ascii=False, indent=1)
        fh.write('\n')
