"""IMP-43：設計圖的原廠組合 stock（ITEMS 3.5 節；dev/work/IMP-43.md）。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import legacy_copy  # noqa: E402
import stock  # noqa: E402

OUT = os.path.join(legacy_copy.HERE, 'out')
PACK = os.path.join(OUT, 'all.pack.json')


def fits_slot(need: dict, part: dict, bp: dict) -> bool:
    """和 engine 的 slotProblems 同一個條件：類型、材質、grade_min、不超過設計圖的等級（超規也不算）。"""
    return stock.fits(need, part, bp)


class StockPack(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if not os.path.exists(PACK):
            raise unittest.SkipTest('總包還沒建（先跑 build_all.py）')
        with open(PACK, encoding='utf-8') as f:
            cls.content = json.load(f)['content']
        cls.bps = cls.content['blueprint']
        cls.parts = {p['id']: p for p in cls.content['part']}
        with open(os.path.join(OUT, 'part.src.json'), encoding='utf-8') as f:
            cls.part_src = json.load(f)
        with open(os.path.join(OUT, 'blueprint.src.json'), encoding='utf-8') as f:
            cls.bp_src = json.load(f)
        with open(os.path.join(OUT, 'blueprint.stock.json'), encoding='utf-8') as f:
            cls.report = json.load(f)

    def test_every_blueprint_has_stock(self):
        """325 張全部有；沒有「不需要」的例外（每張設計圖都至少有一個必要的槽）。"""
        self.assertGreater(len(self.bps), 300)
        for b in self.bps:
            self.assertTrue(b.get('require'), f"{b['id']} 沒有必要的槽")
            self.assertTrue(b.get('stock'), f"{b['id']} 沒有 stock")

    def test_stock_matches_require_exactly(self):
        """stock 的鍵都是必要的槽；每個類型的件數等於必要的槽加起來的 count；選配的槽不放。"""
        for b in self.bps:
            need: dict[str, int] = {}
            for n in b['require']:
                need[n['type']] = need.get(n['type'], 0) + n.get('count', 1)
            got = {t: (v if isinstance(v, list) else [v]) for t, v in b['stock'].items()}
            self.assertEqual(set(got), set(need), b['id'])
            for t, n in need.items():
                self.assertEqual(len(got[t]), n, f"{b['id']}/{t}")

    def test_stock_parts_exist_and_fit(self):
        for b in self.bps:
            for t, v in b['stock'].items():
                ids = v if isinstance(v, list) else [v]
                needs = [n for n in b['require'] if n['type'] == t]
                for i, pid in enumerate(ids):
                    self.assertIn(pid, self.parts, f"{b['id']}/{t}")
                    p = self.parts[pid]
                    self.assertEqual(p['type'], t, f"{b['id']}/{pid}")
                    # 同類型有幾個必要的槽（例：晶片 ×2 或兩條 skin），這一件要放得進其中一個
                    self.assertTrue(any(fits_slot(n, p, b) for n in needs), f"{b['id']}/{t}/{pid} 放不進槽")
                    # engine 的 slotProblems 只看同類型的第一個槽（find）：第一個槽也要放得進
                    self.assertTrue(fits_slot(needs[0], p, b), f"{b['id']}/{t}/{pid} 放不進第一個槽")

    def test_no_unique_reward_parts(self):
        """第 12、13 節的獨特零件（任務報酬、買不到）不當原廠件。"""
        for b in self.bps:
            for v in b['stock'].values():
                for pid in (v if isinstance(v, list) else [v]):
                    self.assertTrue(self.part_src[pid]['section'].startswith('2.'), f"{b['id']} 用了 {pid}（{self.part_src[pid]['section']}）")

    def test_provenance_recorded(self):
        for b in self.bps:
            s = self.bp_src[b['id']].get('stock')
            self.assertIsNotNone(s, b['id'])
            self.assertIn(s['from'], ('doc', 'rule'), b['id'])
            self.assertEqual(s['doc'], 'docs/gear/ITEMS.md')
            if s['from'] == 'doc':
                self.assertIn('line', s)
                self.assertIsInstance(s['rule_slots'], list)
        n_doc = sum(1 for b in self.bps if self.bp_src[b['id']]['stock']['from'] == 'doc')
        self.assertEqual(n_doc, 27)
        self.assertEqual(self.report['report']['doc'] + self.report['report']['rule'], len(self.bps))

    def test_report_is_clean(self):
        r = self.report['report']
        self.assertEqual(r['missing'], [])
        self.assertEqual(r['doc_rows_without_blueprint'], [])
        # 設計書寫的零件名，只有「配分的譜（均衡）」對不到零件（改走規則）
        self.assertEqual([(x['id'], x['type']) for x in r['doc_cells_unresolved']], [('cyb_seedbed_fruit', 'software')])

    def test_doc_bridges_follow_doc(self):
        """ITEMS 3.1 節表上寫的零件照寫的放（抽三張：一張標準、一張低一級的零件、一張緋櫻）。"""
        by = {b['id']: b['stock'] for b in self.bps}
        self.assertEqual(by['cyb_hive_generic_100'], {'chip': 'part_standard_chip_100', 'neuron': 'part_standard_neuron_100', 'software': 'part_balanced_alloc_100'})
        self.assertEqual(by['cyb_starbelle_field_m3']['chip'], 'part_iron_heart_m2')   # 「星旗野戰的原廠組合用低一級的零件」
        self.assertEqual(by['cyb_hizakura_service_s5']['software'], 'part_service_s5')
        self.assertEqual(by['cyb_jury_bridge_v2']['chip'], 'part_midnight_proto_v2')   # 「常見的是午夜試作 再版」

    def test_deterministic(self):
        """同一份輸入兩次跑出同樣的結果；零件輸入的順序是目錄的順序（平手時取先寫的），這一點也固定。"""
        bps = [dict(b) for b in self.bps]
        for b in bps:
            b.pop('stock')
        parts = self.content['part']
        sections = {pid: s['section'] for pid, s in self.part_src.items() if pid != '_batch'}
        a = stock.build(bps, parts, sections, {}, 'docs/gear/ITEMS.md')[0]
        b = stock.build(bps, parts, sections, {}, 'docs/gear/ITEMS.md')[0]
        self.assertEqual(a, b)
        self.assertEqual(len(a), len(bps))

    def test_rule_prefers_brand_then_generic_then_nectar(self):
        """規則的牌子順序：同牌子 → 無牌 → 蜜腺 → 別的牌子。"""
        tiers = self.report['report']['tiers']
        self.assertGreater(tiers['brand'], 700)
        self.assertEqual(tiers['doujin'], 0)   # 沒有哪一槽要退到同人的自製件
        # 退到「別的牌子」的幾槽：設計書沒有同牌子也沒有無牌的零件（活皮義臂的機械致動器、甲板的電源、感測器），一一列在報告裡
        self.assertLessEqual(tiers['other'], 12)


class SuggestedPicks(unittest.TestCase):
    """CHARACTER 2.2 節 suggested：IMP-43 補的武器與護甲。"""

    @classmethod
    def setUpClass(cls):
        if not os.path.exists(PACK):
            raise unittest.SkipTest('總包還沒建（先跑 build_all.py）')
        with open(PACK, encoding='utf-8') as f:
            cls.content = json.load(f)['content']
        cls.origins = {o['id']: o for o in cls.content['origin']}
        cls.bps = {b['id']: b for b in cls.content['blueprint']}

    def ids(self, origin):
        return [e['id'] for e in self.origins[origin]['suggested']['gear']]

    def test_suggested_ids_exist(self):
        for o in self.origins.values():
            for e in o['suggested']['gear']:
                known = any(e['id'] in {x['id'] for x in self.content.get(k, [])} for k in ('item', 'blueprint', 'construct', 'skin'))
                self.assertTrue(known, f"{o['id']}：{e['id']}")

    def test_five_gap_picks(self):
        """IMP-41 缺口 3 的五件。"""
        self.assertIn('arm_body_armor_1', self.ids('hive'))             # I 級輕護甲
        self.assertIn('arm_body_armor_1', self.ids('oldport'))
        self.assertIn('wpn_generic_pistol_frame_200', self.ids('corp'))  # 企業的 II 級手槍
        self.assertIn('arm_corp_suit_2', self.ids('corp'))              # 企業套裝
        self.assertIn('wpn_pump_shotgun_alley', self.ids('nomad'))      # 霰彈槍框
        self.assertIn('wpn_shock_whip_200', self.ids('pleasure'))       # 電擊器（IMP-45：伊甸園的貨限伊甸園企業出身，改選織女的）
        self.assertIn('wpn_willow_saber_novice', self.ids('sakura'))    # 摺疊刀

    def test_designs_come_last_and_within_points(self):
        """設計圖補在清單最後；整份建議不超過 12 點（價錢 ÷ 250 進位，設計圖用原廠成品價）。"""
        parts = {p['id']: p for p in self.content['part']}
        for o in self.origins.values():
            gear = o['suggested']['gear']
            kinds = [e['id'] in self.bps for e in gear]
            self.assertEqual(kinds, sorted(kinds), f"{o['id']}：設計圖要在清單最後")
            pts = 0
            for e in gear:
                if e['id'] in self.bps:
                    price = stock.product_price(self.bps[e['id']], self.bps[e['id']]['stock'], parts)
                else:
                    x = next((x for k in ('item', 'construct') for x in self.content[k] if x['id'] == e['id']), None)
                    price = x.get('price', 0)
                pts += max(1, -(-price // 250)) * e.get('qty', 1)
            self.assertLessEqual(pts, 12, o['id'])

    def test_picks_are_starter_grade(self):
        for o in self.origins.values():
            for e in o['suggested']['gear']:
                if e['id'] in self.bps:
                    self.assertLessEqual(self.bps[e['id']]['grade'], 2, e['id'])


if __name__ == '__main__':
    unittest.main()
