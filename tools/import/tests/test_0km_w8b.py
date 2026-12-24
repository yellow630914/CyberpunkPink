"""0km-W8b：武器設計圖的 fx（炸膛）與 traits（unhackable）。
依據 dev/work/0km-plan.md 5.1 的 W8b 列、G12、3.21、3.22；docs/gear/ITEMS.md 3.2 節基礎欄尾巴的 `fx`、`traits`。
items.py 的 blueprint_fx、blueprint_traits 與轉出來的正式包。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
sys.path.insert(0, IMPORT)

import items  # noqa: E402

PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')
BACKFIRE1 = ['wpn_short_barrel_mod3', 'wpn_sky_blaster_mod3']
# 0kq-XA：燭龍與電漿劍改熱能傷害（設計圖 fx.type）
THERMAL = ['wpn_torch_dragon_3', 'wpn_torch_dragon_4', 'wpn_plasma_sword_knight', 'wpn_plasma_sword_lord']
BACKFIRE4 = ['wpn_fireworks_shell_mod3']
# 0km-W19：極級的原廠槍管（大口 極）自己帶炸膛 1 顆，設計圖的 fx 少一顆，成品才是 1、1、4：短管、轟天 極不寫 fx，煙花 極寫 3 顆
NOFX = ['wpn_short_barrel_max', 'wpn_sky_blaster_max']
BACKFIRE3 = ['wpn_fireworks_shell_max']
SMART = ['wpn_azure_phoenix_3', 'wpn_azure_phoenix_4', 'wpn_swallow_3', 'wpn_swallow_4', 'wpn_bixi_3', 'wpn_bixi_4', 'wpn_white_rainbow_3', 'wpn_white_rainbow_4', 'wpn_singing_phoenix']
UNHACKABLE = ['wpn_m1_issue_pistol', 'wpn_m2_issue_pistol', 'wpn_m3_issue_pistol', 'wpn_m3_smg', 'wpn_m4_smg']


class Ctx:
    def __init__(self):
        self.misses = []

    def u(self, *a):
        self.misses.append(a)


class Row:
    line = 1


def blueprints():
    with open(PACK, encoding='utf-8') as f:
        return {e['id']: e for e in json.load(f)['content']['blueprint']}


class ParseTail(unittest.TestCase):
    def test_fx_tail(self):
        c = Ctx()
        t = '輕機槍的基礎；擲出自然 1 時炸膛。`fx`：`{"on_use":{"backfire":{"dice":1}}}`。說明：近似：原句改成自然 1'
        self.assertEqual(items.blueprint_fx(c, 'x', Row(), t), {'on_use': {'backfire': {'dice': 1}}})
        self.assertEqual(c.misses, [])

    def test_no_fx(self):
        self.assertEqual(items.blueprint_fx(Ctx(), 'x', Row(), '同上'), {})

    def test_bad_json_is_reported_not_written(self):
        c = Ctx()
        self.assertEqual(items.blueprint_fx(c, 'x', Row(), '`fx`：`{"on_use":`'), {})
        self.assertEqual(len(c.misses), 1)

    def test_unhackable_is_a_known_trait(self):
        c = Ctx()
        self.assertEqual(items.blueprint_traits(c, 'x', Row(), '同上。`traits`：`["unhackable"]`'), ['unhackable'])
        self.assertEqual(c.misses, [])


# 0mn：爆竹、散華、電磁撬棍帶 fx；電擊鞭的 traits 是 pull
HALF_ARMOR = ['wpn_firecracker_mod3', 'wpn_firecracker_max', 'wpn_scatter_blossom_s5', 'wpn_scatter_blossom_full']
EM = ['wpn_em_crowbar_v2', 'wpn_em_crowbar_v3']
PULL = ['wpn_shock_whip_200', 'wpn_shock_whip_300']


class Pack(unittest.TestCase):
    def test_fx(self):
        bp = blueprints()
        for i in BACKFIRE1:
            self.assertEqual(bp[i]['fx'], {'on_use': {'backfire': {'dice': 1}}}, i)
        for i in BACKFIRE4:
            self.assertEqual(bp[i]['fx'], {'on_use': {'backfire': {'dice': 4}}}, i)
        for i in BACKFIRE3:
            self.assertEqual(bp[i]['fx'], {'on_use': {'backfire': {'dice': 3}}}, i)
        for i in NOFX:
            self.assertNotIn('fx', bp[i], i)

    def test_traits(self):
        bp = blueprints()
        for i in UNHACKABLE:
            self.assertEqual(bp[i]['traits'], ['unhackable'], i)
        for i in SMART:
            self.assertEqual(bp[i]['traits'], ['smart'], i)

    def test_no_others(self):
        bp = blueprints()
        self.assertEqual(sorted(i for i, e in bp.items() if 'fx' in e), sorted(BACKFIRE1 + BACKFIRE4 + BACKFIRE3 + THERMAL + HALF_ARMOR + EM))
        for i in THERMAL:
            self.assertEqual(bp[i]['fx'], {'type': 'thermal'}, i)
        self.assertEqual(sorted(i for i, e in bp.items() if e.get('kind') == 'weapon' and 'traits' in e), sorted(UNHACKABLE + SMART + PULL))


if __name__ == '__main__':
    unittest.main()
