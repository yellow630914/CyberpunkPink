"""工單 0lf-B：館方的「加碼」（nt_isle_bonus）只出現在有下一層的層（前庭、迴廊）。
轉換器的 where_extra（dict/events.json）補 layer；正式包（engine/packs/base/pack.json）的事件要和它一致。"""
import json
import os
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))


class IsleBonus(unittest.TestCase):
    def test_where_extra_and_pack_agree(self):
        with open(os.path.join(ROOT, 'tools', 'import', 'dict', 'events.json'), encoding='utf-8') as f:
            extra = json.load(f)['_meta']['where_extra']
        self.assertEqual(extra['nt_isle_bonus'], {'layer': ['前庭', '迴廊']})
        with open(os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json'), encoding='utf-8') as f:
            pack = json.load(f)
        ev = next(e for e in pack['content']['event'] if e['id'] == 'nt_isle_bonus')
        self.assertEqual(ev['where'], {'region': 'maze', 'layer': ['前庭', '迴廊']})


if __name__ == '__main__':
    unittest.main()
