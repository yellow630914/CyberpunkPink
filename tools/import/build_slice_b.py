#!/usr/bin/env python3
"""把切片 B（物品）各轉換器的輸出合成世界包（工單 IMP-4-slice-b；import-plan 3.3、5 節步驟 4）。

- out/slice-b.pack.json：只有切片 B 的種類（由 items.py 產出的 out/<種類>.json；只收過欄位表的筆）。
- out/slice-ab-lore.pack.json：切片 A（build_slice_a.KINDS）＋世界書（out/lore_entry.json）＋切片 B。
  不重跑 lore.py、items.py：只讀 out/ 現有的檔案。
空的種類不寫空陣列進包（進不了包的筆在 <種類>.partial.json 與 <種類>.unresolved.json）。

用法：python3 -I tools/import/build_slice_b.py [--out DIR]
"""
from __future__ import annotations

import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from lib import pack  # noqa: E402
import build_slice_a  # noqa: E402
import items  # noqa: E402

# IN11（IMP-27、IMP-26B）：夜課技能轉出來了（night_skills.py），position 的 unlocked_by 查得到 night_skill，兩個一起進合成包。
# 要先跑 night_skills.py（它讀 items.py 的 position 與 tendency_tags.py 的 tendency_tag）；沒有 out/night_skill.json 時 position 不進包（unlocked_by 會查不到）。
B_KINDS = tuple(k for k in items.KINDS if k != 'position') + ('night_skill', 'position')


def read_all(out: str, kinds) -> tuple[dict, dict]:
    content, counts = {}, {}
    for k in kinds:
        if not os.path.exists(os.path.join(out, k + '.json')):   # 沒跑過的種類（例：只跑了切片 B）當 0 筆
            counts[k] = 0
            continue
        entries, _ = pack.read_kind(out, k)
        counts[k] = len(entries)
        if entries:
            content[k] = entries
    return content, counts


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description='合成切片 B 的世界包')
    ap.add_argument('--out', default=os.path.join(HERE, 'out'))
    a = ap.parse_args(argv)
    b, bc = read_all(a.out, B_KINDS)
    if 'night_skill' not in b and 'position' in b:
        del b['position']
        bc['position'] = 0
    p = pack.new_pack('base', '基本世界（切片 B：物品，機械轉換）', 1, 'base', b, adult=True)
    pack.write_pack(os.path.join(a.out, 'slice-b.pack.json'), p)
    print('slice-b.pack.json：' + '、'.join(f'{k} {n}' for k, n in bc.items() if n) + f'（0 筆：{"、".join(k for k, n in bc.items() if not n)}）')
    ac, acount = read_all(a.out, build_slice_a.KINDS)
    lore = read_all(a.out, ('lore_entry',))[0].get('lore_entry', [])
    content = dict(ac)
    content['lore_entry'] = lore
    for k, v in b.items():
        content[k] = v
    q = pack.new_pack('base', '基本世界（切片 A＋世界書＋切片 B）', 1, 'base', content, adult=True)
    pack.write_pack(os.path.join(a.out, 'slice-ab-lore.pack.json'), q)
    print('slice-ab-lore.pack.json：' + '、'.join(f'{k} {len(v)}' for k, v in content.items()))
    return 0


if __name__ == '__main__':
    sys.exit(main())
