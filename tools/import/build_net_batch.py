#!/usr/bin/env python3
"""網內敵人這一批（工單 IMP-12-net-batch；import-plan I4）：

- out/net-batch.pack.json：只有這一批（enemies.py 轉出、過了欄位表與引用檢查的網內類敵人）。
- 逐欄比對：這一批和引擎暫定資料（engine/data/world/enemies.json，只讀）同 id 的筆 → out/enemy_net.diff.json。
- 「A＋B＋本批」的合成包不另寫：enemy 本來就在切片 A 的種類裡，所以 build_slice_a.py（--with-lore）與 build_slice_b.py 重跑之後，
  out/slice-a-lore.pack.json 與 out/slice-ab-lore.pack.json 已經含有本批。這個腳本只在最後印出兩個包的敵人筆數。

用法（在 repo 根目錄；先跑過 enemies.py）：python3 -I tools/import/build_net_batch.py [--out DIR] [--engine 檔]
"""
from __future__ import annotations

import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import pack, diff  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
ENGINE_ENEMIES = os.path.join(ROOT, 'engine', 'data', 'world', 'enemies.json')


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='網內敵人這一批的包與逐欄比對')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--engine', default=ENGINE_ENEMIES)
    a = ap.parse_args(argv)
    entries, _ = pack.read_kind(a.out, 'enemy')
    with open(os.path.join(a.out, 'enemy.unresolved.json'), encoding='utf-8') as f:
        meta = json.load(f)
    net_ids = set(meta.get('net_ids', []))
    net = [e for e in entries if e['id'] in net_ids]
    p = pack.new_pack('base', '基本世界（網內敵人這一批：機械轉換）', 1, 'base', {'enemy': net}, adult=True)
    pack.write_pack(os.path.join(a.out, 'net-batch.pack.json'), p)
    with open(a.engine, encoding='utf-8') as f:
        ref = json.load(f)
    rep = diff.compare_entries(net, ref)
    with open(os.path.join(a.out, 'enemy_net.diff.json'), 'w', encoding='utf-8') as f:
        json.dump({'_note': '網內類（轉出的）對引擎暫定資料 engine/data/world/enemies.json 同 id 的逐欄差異；引擎資料沒有改（I3）。', 'compared': rep['compared'], 'total_diffs': rep['total_diffs'],
                   'only_mine': rep['only_mine'], 'rows': [{'id': r['id'], 'diffs': [{'path': x, 'mine': m, 'engine': g} for x, m, g in r['diffs']]} for r in rep['rows']]}, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'net-batch.pack.json：enemy {len(net)}（網內類轉出 {len(net_ids)}，沒進包 {len(net_ids) - len(net)}）')
    print(f'和引擎暫定資料同 id：{rep["compared"]} 筆，差異 {rep["total_diffs"]} 處 → enemy_net.diff.json')
    for name in ('slice-a-lore.pack.json', 'slice-ab-lore.pack.json'):
        path = os.path.join(a.out, name)
        if os.path.exists(path):
            c = pack.read_pack(path)['content'].get('enemy', [])
            print(f'{name}：enemy {len(c)}（其中網內類 {sum(1 for e in c if e["id"] in net_ids)}）')
    return 0


if __name__ == '__main__':
    sys.exit(main())
