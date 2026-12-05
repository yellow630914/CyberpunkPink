#!/usr/bin/env python3
"""把切片 A 各轉換器的輸出（out/<種類>.json）合成一個世界包 out/slice-a.pack.json（工單 IMP-3-slice-a；import-plan 3.3）。

包：id `base`、role `base`（整份基本世界的一部分；和規則包疊在一起查，缺的種類用 `--fill-legacy` 補，見 README）。
只收轉換器已過欄位表的筆（進包的筆就是 <種類>.json 裡的）；沒進包的在各 <種類>.unresolved.json 的 rejected。
種類：enemy、faction、facility_type、special_map、stream_goal、commission_modifier、commission_link（欄位都齊的）。
commission_type、commission_link、pr_opponent、transit_line：只收欄位都齊的筆，不寫空陣列進包。
transit_line 直接讀 `transit.convert()`，引用檢查照做，`INCLUDE_TRANSIT = True`（BG1(b)；IMP-30 切片 C 轉出 block 之後打開）時寫進包。站引用 block，所以 slice-a／slice-ab-lore 單獨查會有 21 條「查不到 block」，疊上切片 C（slice-abc-lore）才是 0（BE4：整條線每一站都找到設施 F 的才進包），並做引用檢查（`transit.ref_problems`：站的 block、at 在 LAYOUTS 與包的 special_map 裡找得到）；有問題退出碼 1。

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
import maps  # noqa: E402
import transit  # noqa: E402

# BG1(b)：交通線的站引用 `block`；切片 C（IMP-30）轉出 block 之後打開。單獨查 slice-a／slice-ab-lore 會有 21 條引用錯，查 slice-abc-lore。
INCLUDE_TRANSIT = True

KINDS = ('enemy', 'enemy_trait', 'faction', 'facility_type', 'tendency_tag', 'special_map', 'stream_goal', 'commission_modifier',
         'commission_type', 'commission_link', 'pr_opponent', 'transit_line', 'deep_rule', 'perk')


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='合成切片 A 的世界包')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    ap.add_argument('--with-lore', action='store_true', help='再合成 out/slice-a-lore.pack.json：切片 A＋現有的 out/lore_entry.json（不重跑 lore.py、lore_build.py）')
    a = ap.parse_args(argv)
    content, counts = {}, {}
    transit_checked: list = []
    for k in KINDS:
        if k == 'transit_line':
            ok_lines, _, rejected = transit.pack_entries(transit.convert())
            entries = ok_lines if INCLUDE_TRANSIT else []
            transit_checked = ok_lines
            # BE4：整條線每一站都找到設施的才進包，直接讀 transit.convert()（不靠 out/transit_line.json 有沒有跑過）
            if rejected:
                print('transit_line 沒進包：' + '、'.join(rejected))
        else:
            entries, _ = pack.read_kind(a.out, k)
        counts[k] = len(entries)
        if entries:
            content[k] = entries
    bad = transit.ref_problems(transit_checked, maps.convert_layouts(), {e['id'] for e in content.get('special_map', [])})
    for b in bad:
        print('交通線引用問題：' + b)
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
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
