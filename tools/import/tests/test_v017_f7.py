"""v0.1.7 F7：任務點的規格字、護送的人、委託人那一邊不當目標、具名敵人（dev/work/fix-v017-waves.md F7）。不變式（待編號）。"""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))

from player_text import clean_node_spec  # noqa: E402
from world_common import ROOT  # noqa: E402


class F7(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json'), encoding='utf-8') as f:
            cls.c = json.load(f)['content']

    def test_node_spec(self):
        for old, new in (
            ('發一枚臂章（獨特外皮「姐妹的臂章」，II 級）', '發一枚臂章「姐妹的臂章」'),
            ('測試費給一件獨特軟體「客服腔」（II 級）', '測試費給一件「客服腔」'),
            ('每一筆她都會記（欠的要還）。', '每一筆她都會記。'),
            ('問你賣不賣（帶子不外流：真白也在畫面裡）。', '問你賣不賣（真白也在畫面裡）。'),
            ('請你去找找看（找人的小差事，I 級）。', '請你去找找看（找人的小差事）。'),
        ):
            got, spec = clean_node_spec(old)
            self.assertEqual(got, new)
            self.assertEqual(len(spec), 1)
        self.assertEqual(clean_node_spec('她看著你（沒有說話）。'), ('她看著你（沒有說話）。', []))

    def test_who(self):
        by = {c['id']: c for c in self.c['commission']}
        self.assertEqual(by['fx_chihaya_c_3']['who'], '槿')
        self.assertEqual(by['c_convoy']['who'], '瑪拉的車隊')
        self.assertNotIn('who', by['c_collect'])
        types = {t['id']: t for t in self.c['commission_type']}
        self.assertEqual({i for i, t in types.items() if 'who' in t}, {'ct_type_escort', 'ct_type_assassinate'})
        self.assertNotIn('人選', types['ct_type_escort']['brief'])

    def test_employer_is_not_target(self):
        """勢力線自己的委託，目標勢力不是自己。"""
        bad = [c['id'] for c in self.c['commission'] if c['id'].startswith('fc_') and c['target_faction'] != 'none' and c['id'].startswith(f"fc_{c['target_faction']}_")]
        self.assertEqual([i for i in bad if i in ('fc_rose_c_2', 'fc_rouge_c_3')], [])


if __name__ == '__main__':
    unittest.main()
