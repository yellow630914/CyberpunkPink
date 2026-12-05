#!/usr/bin/env python3
"""把切片 A 各轉換器的輸出（out/<種類>.json）合成一個世界包 out/slice-a.pack.json（工單 IMP-3-slice-a；import-plan 3.3）。

包：id `base`、role `base`（整份基本世界的一部分；和規則包疊在一起查，缺的種類用 `--fill-legacy` 補，見 README）。
只收轉換器已過欄位表的筆（進包的筆就是 <種類>.json 裡的）；沒進包的在各 <種類>.unresolved.json 的 rejected。
種類：enemy、faction、facility_type、special_map、stream_goal、commission_modifier。
commission_type、commission_link、pr_opponent、transit_line 這一批 0 筆（必填欄位設計書沒有成欄），不寫空陣列進包。

用法：python3 -I tools/import/build_slice_a.py [--out DIR]
"""
from __future__ import annotations

import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import pack  # noqa: E402

KINDS = ('enemy', 'faction', 'facility_type', 'special_map', 'stream_goal', 'commission_modifier',
         'commission_type', 'commission_link', 'pr_opponent', 'transit_line')


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='合成切片 A 的世界包')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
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
    return 0


if __name__ == '__main__':
    sys.exit(main())
