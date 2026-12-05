#!/usr/bin/env python3
"""把切片 A 各轉換器的輸出（out/<種類>.json）合成一個世界包 out/slice-a.pack.json（工單 IMP-3-slice-a；import-plan 3.3）。

包：id `base`、role `base`（整份基本世界的一部分；和規則包疊在一起查，缺的種類用 `--fill-legacy` 補，見 README）。
只收轉換器已過欄位表的筆（進包的筆就是 <種類>.json 裡的）；沒進包的在各 <種類>.unresolved.json 的 rejected。
種類：enemy、faction、facility_type、special_map、stream_goal、commission_modifier、commission_link（欄位都齊的）。
commission_type、commission_link、pr_opponent、transit_line：只收欄位都齊的筆；這一批 commission_link 有、其餘 0 筆（必填欄設計書待補），不寫空陣列進包。

用法：python3 -I tools/import/build_slice_a.py [--out DIR]
"""
from __future__ import annotations

import argparse
import copy
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import pack  # noqa: E402

KINDS = ('enemy', 'faction', 'facility_type', 'tendency_tag', 'special_map', 'stream_goal', 'commission_modifier',
         'commission_type', 'commission_link', 'pr_opponent', 'transit_line', 'deep_rule', 'perk')


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='合成切片 A 的世界包')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--with-lore', action='store_true', help='再合成 out/slice-a-lore.pack.json：切片 A＋現有的 out/lore_entry.json（不重跑 lore.py、lore_build.py）')
    a = ap.parse_args(argv)
    content, counts = {}, {}
    for k in KINDS:
        entries, _ = pack.read_kind(a.out, k)
        counts[k] = len(entries)
        if entries:
            content[k] = entries
    p = pack.new_pack('base', '基本世界（切片 A：機械轉換）', 1, 'base', content, adult=True)
    path = os.path.join(a.out, 'slice-a.pack.json')
    pack.write_pack(path, p)
    print('slice-a.pack.json：' + '、'.join(f'{k} {n}' for k, n in counts.items() if n) + f'（0 筆：{"、".join(k for k, n in counts.items() if not n)}）')
    if a.with_lore:
        lore, _ = pack.read_kind(a.out, 'lore_entry')
        q = copy.deepcopy(p)
        q['content']['lore_entry'] = lore
        q['name'] = '基本世界（切片 A＋世界書）'
        pack.write_pack(os.path.join(a.out, 'slice-a-lore.pack.json'), q)
        print(f'slice-a-lore.pack.json：上面加 lore_entry {len(lore)}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
