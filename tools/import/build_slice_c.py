#!/usr/bin/env python3
"""把切片 C（世界與人）各轉換器的輸出合成世界包（工單 IMP-30；import-plan 3.3、5 節步驟 7）。

- out/slice-c.pack.json：只有切片 C 的種類（world_geo、world_sites、world_trade、world_life、world_people 產出的 out/<種類>.json；只收過欄位表的筆）。
- out/slice-abc-lore.pack.json：out/slice-ab-lore.pack.json（切片 A＋世界書＋切片 B）＋切片 C。
  不重跑轉換器：只讀 out/ 現有的檔案。要先跑 build_slice_a.py --with-lore、build_slice_b.py。
空的種類不寫空陣列進包。

用法：python3 -I tools/import/build_slice_c.py [--out DIR]
"""
from __future__ import annotations

import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import pack  # noqa: E402
import build_slice_b  # noqa: E402

C_KINDS = ('district', 'block', 'site', 'area', 'job', 'residence', 'shop_type', 'shop', 'fixer', 'npc')


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='合成切片 C 的世界包')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    c, cc = build_slice_b.read_all(a.out, C_KINDS)
    p = pack.new_pack('base', '基本世界（切片 C：世界與人，機械轉換）', 1, 'base', c, adult=True)
    pack.write_pack(os.path.join(a.out, 'slice-c.pack.json'), p)
    print('slice-c.pack.json：' + '、'.join(f'{k} {n}' for k, n in cc.items() if n) + (f'（0 筆：{"、".join(k for k, n in cc.items() if not n)}）' if not all(cc.values()) else ''))
    base = pack.read_pack(os.path.join(a.out, 'slice-ab-lore.pack.json')) if hasattr(pack, 'read_pack') else None
    if base is None:
        import json
        with open(os.path.join(a.out, 'slice-ab-lore.pack.json'), encoding='utf-8') as f:
            base = json.load(f)
    content = dict(base['content'])
    for k, v in c.items():
        content[k] = v
    q = pack.new_pack('base', '基本世界（切片 A＋世界書＋切片 B＋切片 C）', 1, 'base', content, adult=True)
    pack.write_pack(os.path.join(a.out, 'slice-abc-lore.pack.json'), q)
    print('slice-abc-lore.pack.json：' + '、'.join(f'{k} {len(v)}' for k, v in content.items()))
    return 0


if __name__ == '__main__':
    sys.exit(main())
