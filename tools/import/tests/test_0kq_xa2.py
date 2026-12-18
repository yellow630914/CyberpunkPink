"""0kq-XA2：裝備餘項用現有效果補上（濾心、喉當、藏刃、急救帶、白手套裝甲女僕服、機甲骨架特性、死鍵說明、投擲物骰數）。

讀 build_all 的輸出（engine/packs/base/pack.json）確認欄位；機甲特性表另外檢查和 ITEMS 14.2 節的列一一對上。
"""
import json
import os
import re
import unittest

import mech_traits

IMPORT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.dirname(os.path.dirname(IMPORT))
PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')
ITEMS_MD = os.path.join(ROOT, 'docs', 'gear', 'ITEMS.md')


class Pack(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(PACK, encoding='utf-8') as f:
            cls.c = json.load(f)['content']
        cls.bp = {b['id']: b for b in cls.c['blueprint']}
        cls.it = {i['id']: i for i in cls.c['item']}
        cls.mf = {m['id']: m for m in cls.c['mech_frame']}

    def test_filter_core_addiction_gain(self):
        for i in ('cyb_filter_core_200', 'cyb_filter_core_300'):
            self.assertIn({'stat': 'addiction_gain', 'amount': -1, 'label': '合成的肝與腎'}, self.bp[i]['effects'], i)

    def test_cutproof_collar(self):
        self.assertEqual(self.it['acc_cutproof_collar']['effects'], [{'mod': 'crit_margin_against', 'amount': 2, 'tags': ['melee']}])

    def test_leg_bands_battle_status(self):
        self.assertEqual(self.it['acc_sheath_leg_band']['effects'], [{'battle_status': 'free_draw_once'}])
        self.assertEqual(self.it['acc_injector_leg_band']['effects'], [{'battle_status': 'free_item_once'}])

    def test_whiteglove_armored_maid_scan_block(self):
        for i in ('arm_whiteglove_armored_maid_3', 'arm_whiteglove_armored_maid_4'):
            self.assertEqual(self.bp[i]['effects'], [{'stat': 'scan_block', 'amount': 1, 'label': '裝甲制服'}], i)
        for i in ('arm_hizakura_armored_maid_3', 'arm_hizakura_armored_maid_4'):
            self.assertNotIn('effects', self.bp[i], i)

    def test_mech_frames_have_desc_and_series_traits(self):
        for m in self.mf.values():
            self.assertTrue(m.get('desc', '').endswith('。'), m['id'])
            series = m.get('series', m['id'])
            self.assertEqual(m.get('traits', []), mech_traits.SERIES[series][0], m['id'])
        self.assertEqual({m.get('series', m['id']) for m in self.mf.values()}, set(mech_traits.SERIES))

    def test_mech_traits_only_engine_ids(self):
        known = {'tough', 'show', 'spirit', 'external_link', 'unstable', 'echo_takeover', 'open_deep', 'unhackable_frame', 'overspec', 'twin_seat'}
        for series, (traits, _links, _desc) in mech_traits.SERIES.items():
            for t in traits:
                ids = [t] if isinstance(t, str) else ([t['id']] if 'id' in t else [k for k, v in t.items() if v is True])
                for x in ids:
                    self.assertIn(x, known, f'{series}:{x}')

    def test_no_charge_sentence_in_item_desc(self):
        for e in self.it.values():
            self.assertNotIn('電量', e.get('desc', ''), e['id'])

    def test_thermal_em_throwables_desc_dice(self):
        want = {'it_incendiary_zhurong_1': '1d6', 'it_incendiary_zhurong_3': '2d6', 'it_incendiary_zhurong_4': '3d6',
                'it_em_grenade_eg1_1': '1d6', 'it_em_grenade_eg1_3': '2d6', 'it_em_grenade_eg1_4': '2d6', 'it_dynamite_bundle': '2d6'}
        for i, dice in want.items():
            self.assertIn(dice, self.it[i]['desc'], i)
            n = self.it[i]['use']['effects'][0]['dice'] - 1   # 熱能與電磁類型少一顆
            self.assertEqual(f'{max(1, n)}d6', dice, i)

    def test_mech_table_rows_all_covered(self):
        """ITEMS 14.2 節表上每一列的 id（系列）都在 mech_traits.SERIES 裡。"""
        with open(ITEMS_MD, encoding='utf-8') as f:
            text = f.read()
        sec = text[text.index('### 14.2 機甲'):text.index('### 14.3')]
        ids = set(re.findall(r'^\| [^|]+\| `(mf_[a-z0-9_]+)` \|', sec, re.M))
        self.assertEqual(ids, set(mech_traits.SERIES))


if __name__ == '__main__':
    unittest.main()
