#!/usr/bin/env python3
"""寫好的委託的連動逐一填效果（工單 0lg；使用者「請你讀寫好的委託，逐一回去填數字」）。

出處：資料表是 tools/import/commission_link_effects.json（每一筆寫了委託 id、連動 id、效果、文件出處與理由）。
背景：寫好的委託（docs/content/QUESTS.md 內嵌、COMMISSION_TEMPLATES.md 系列範例）的 links 轉出來只有 type、name，
連動的效果在文件裡是「連動一覽」的散文；引擎只在連動帶 effect 時才套用（以前拿到代勞、減壓，右欄寫「用掉了」，那一段卻什麼都沒變）。
做法：在 series.py、commission_maps.py 之後（out/commission.json 已經寫好）把表上的效果補到 links[<連動>].effect。
 - 只收 DATA 9.1b 與引擎 commission 認得的鍵；stage 要在給它的階段之後、不超過階段數；
 - 連動不在 links、已經有 effect、同一個連動寫兩次，都報錯（不猜）；
 - 沒寫在表上的連動不動（輿論結果連動 op_*、走輿論開場 from_links 的連動、靠 locked_by 開出來的連動）。
轉換器不改寫字詞（最高準則）。重跑結果一樣（不依賴上一次的結果：已經是表上那份就跳過）。
用法：python3 -I tools/import/commission_link_effects.py [--out DIR]
"""
from __future__ import annotations

import argparse
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from world_common import OUT, ROOT  # noqa: E402

TOOL = 'tools/import/commission_link_effects.py'
TABLE = os.path.join(ROOT, 'tools', 'import', 'commission_link_effects.json')
BOOL_KEYS = ('encounter_half', 'skip_explore', 'alert_frozen', 'trace_half', 'lace_down', 'gate_open', 'near_core')
INT_KEYS = ('foes_minus', 'alert_start', 'trace_start')
KEYS = ('stage', 'controls') + BOOL_KEYS + INT_KEYS


def _load(path: str):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def _check(row: dict, c: dict, link: dict) -> None:
    at = f'commission_link_effects：{row["commission"]} 的 {row["link"]}'
    ef = row['effect']
    if not isinstance(ef, dict):
        raise SystemExit(f'{at} 的 effect 要是物件')
    for k, v in ef.items():
        if k not in KEYS:
            raise SystemExit(f'{at} 的 effect.{k} 不是引擎認得的鍵（{"、".join(KEYS)}）')
        if k in BOOL_KEYS and v is not True:
            raise SystemExit(f'{at} 的 effect.{k} 要寫 true')
        if k in INT_KEYS and not (isinstance(v, int) and not isinstance(v, bool) and v != 0 and abs(v) <= 100):
            raise SystemExit(f'{at} 的 effect.{k} 要是 −100～100 的非零整數')
    if not row.get('reason') or not row.get('doc'):
        raise SystemExit(f'{at} 沒寫出處（doc）或理由（reason）')
    if len(ef) < 2:
        raise SystemExit(f'{at} 的 effect 只有 stage，沒有效果')
    n = len(c['stages'])
    st = ef.get('stage')
    if not (isinstance(st, int) and 1 <= st <= n):
        raise SystemExit(f'{at} 的 effect.stage 要是 1～{n}')
    givers = [i + 1 for i, s in enumerate(c['stages']) for f in s['faces'].values() if f.get('gives') == row['link']]
    if givers and st <= max(givers):
        raise SystemExit(f'{at} 的 effect.stage={st} 沒有在給它的階段（{max(givers)}）之後')
    if link.get('effect') not in (None, ef):
        raise SystemExit(f'{at} 已經有 effect，表上不能再蓋')


def run(out: str = OUT, table: str = TABLE) -> int:
    data = _load(table)
    comms = _load(os.path.join(out, 'commission.json'))
    by_id = {c['id']: c for c in comms}
    seen = set()
    for row in data['effects']:
        key = (row['commission'], row['link'])
        if key in seen:
            raise SystemExit(f'commission_link_effects：{key[0]} 的 {key[1]} 在表上寫了兩次')
        seen.add(key)
        c = by_id.get(row['commission'])
        if c is None:
            raise SystemExit(f'commission_link_effects：委託 {row["commission"]} 不在 commission.json 裡')
        link = (c.get('links') or {}).get(row['link'])
        if link is None:
            raise SystemExit(f'commission_link_effects：{row["commission"]} 的 links 沒有連動 {row["link"]}')
        _check(row, c, link)
        link['effect'] = dict(row['effect'])
    with open(os.path.join(out, 'commission.json'), 'w', encoding='utf-8') as f:
        json.dump(comms, f, ensure_ascii=False, indent=2)
        f.write('\n')
    sp = os.path.join(out, 'commission.src.json')
    if os.path.exists(sp):
        src = _load(sp)
        if isinstance(src.get('_batch'), dict):
            src['_batch']['link_effects_0lg'] = {'tool': TOOL, 'table': 'tools/import/commission_link_effects.json', 'links': len(seen), 'ticket': '0lg'}
        with open(sp, 'w', encoding='utf-8') as f:
            json.dump(src, f, ensure_ascii=False, indent=2)
            f.write('\n')
    print(f'commission_link_effects：補了 {len(seen)} 個連動的效果（{len({c for c, _ in seen})} 件委託）')
    return 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=OUT)
    a = ap.parse_args(argv)
    return run(a.out)


if __name__ == '__main__':
    sys.exit(main())
