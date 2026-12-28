"""v0.1.8 G2：委託遭遇的具名敵人（面的 encounter_who）與限定類型的插曲（dev/work/fix-v018-waves.md G2）。不變式（待編號）。"""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))

from lib.q_embed import _foes, _stage_foes  # noqa: E402
from world_common import ROOT  # noqa: E402


class G2(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json'), encoding='utf-8') as f:
            cls.c = json.load(f)['content']

    def test_named_goes_first(self):
        self.assertEqual(_foes('遭遇：騎手 ×1、柊 ×1（`en_nm_rg_unfinished_1`）。'), (['elite', 'minion'], ['en_nm_rg_unfinished_1']))
        self.assertEqual(_foes('遭遇（首領戰）：雷鳥 ×1（`en_pilot_ace`，星旗塗裝）。'), (['boss'], ['en_pilot_ace']))

    def test_plain_stays(self):
        """沒有指定的人：位階照舊、沒有指定名單；讀不出與「沒有」照舊分得開。"""
        ranks, who = _foes('遭遇（一般）：傭兵步兵 ×2。')
        self.assertEqual((len(ranks), who), (2, []))
        self.assertEqual(_foes('遭遇：沒有。'), ([], []))
        self.assertIsNone(_foes('她站在門口。'))

    def test_stage_sentence(self):
        t = '四個階段：① 找到人 ② 進去。第 2 階段現實遭遇：柊 ×1（`en_nm_rg_unfinished_1`）。'
        self.assertEqual(_stage_foes(t, 2, '現實'), (['elite'], ['en_nm_rg_unfinished_1']))
        self.assertIsNone(_stage_foes(t, 1, '現實'))
        self.assertIsNone(_stage_foes(t, 2, '內海'))

    def test_pack(self):
        """包裡每一筆 encounter_who：敵人存在、位階和同一格的 encounter 一致、不比 encounter 長；轉換用的那一句不進玩家看的字。"""
        en = {e['id']: e for e in self.c['enemy']}
        n = 0
        for c in self.c['commission']:
            for s in c['stages']:
                for f in s['faces'].values():
                    who = f.get('encounter_who') or []
                    n += len(who)
                    self.assertLessEqual(len(who), len(f.get('encounter') or []), c['id'])
                    for i, w in enumerate(who):
                        self.assertEqual(en[w]['rank'], f['encounter'][i], (c['id'], w))
            self.assertNotRegex(json.dumps(c, ensure_ascii=False), r'階段(現實|內海)遭遇')
        self.assertGreaterEqual(n, 27)


if __name__ == '__main__':
    unittest.main()
