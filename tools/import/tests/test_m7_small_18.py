"""M7-small-18：成品服裝的小屬性（items.py 的 conceal、armor、see_through、襪的 exposure）。

規則用暫存的假文件測；真文件只比結構（外套都有藏匿量、寫了「護甲 +1」的件都有 armor、透明外套是 see_through、網襪有 exposure）。
dev/work/M7-small-18.md、dev/adr/0073。
"""
import unittest

from tests.test_slice_b import BRANDS, convert_text

ROW_HEAD = '| 名字 | id | 剪裁 | 級 | 組法（設計圖＋零件） | 風格 | 曝露度 | 小屬性 | 大小 | 牌子 | 價 | 成人向 | 合法 | 效果 | 外觀 |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n'
SOCK_HEAD = '| 名字 | id | 剪裁 | 級 | 風格 | 曝露度 | 小屬性 | 大小 | 牌子 | 價 | 成人向 | 合法 | 效果 | 外觀 |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n'
TAIL = '| 1 | 崑崙 | 600 | 否 | 自由 | 效果。 | 外觀。 |\n'
TOP = '#### 上身\n\n' + ROW_HEAD \
    + '| 執事背心 | `wear_t_vest` | 男 | III | 一般服裝 再版 | 女僕（執事） | 0 | 風格 +1，社交 +1；護甲 +1，隱匿 +1，重量 +1。 ' + TAIL \
    + '| 連帽T | `wear_t_hoodie` | 中性 | I | 一般服裝 初版 | 街頭 | 0 | 風格 +1；重量 −1。 ' + TAIL + '\n'
ONE = '#### 連身（上身＋下身）\n\n' + ROW_HEAD \
    + '| 晚禱修女服 | `wear_t_habit` | 女 | II | 修女服 | 修女 | 0 | 風格 +1；隱匿 +1；藏匿量 3；連頭巾，佔頭部。 ' + TAIL \
    + '| 斜肩禮服 | `wear_t_gown` | 女 | IV | 禮服 | 高訂 | 0 | 風格 +2；掃不到；護甲 1（設計圖）。 ' + TAIL + '\n'
COATS = '#### 外套\n\n' + ROW_HEAD \
    + '| 長風衣 | `wear_t_trench` | 中性 | II | 長外套 | 企業 | 扣上：全身 0～1 | 風格 +1；藏匿量 5。 ' + TAIL \
    + '| 夾克 | `wear_t_jacket` | 中性 | II | 夾克 | 街頭 | 扣上：上身 0 | 風格 +1；藏匿量 3。 ' + TAIL \
    + '| 燕尾外套 | `wear_t_tailcoat` | 男 | III | 長外套 | 女僕（執事） | 扣上：全身 0～1 | 風格 +1；護甲 +1，重量 +1；藏匿量 5。 ' + TAIL \
    + '| 透明雨衣 | `wear_t_clear` | 中性 | II | 夾克 | 霓虹龐克 | 透明：不蓋 | 風格 +2；藏匿量 3；透明質地：扣上也不蓋住底下，藏匿量 0。 ' + TAIL + '\n'
SOCKS = '#### 襪\n\n' + SOCK_HEAD \
    + '| 網襪 | `wear_t_fishnet` | 中性 | I | 歡場 | — | 曝露度 +1（只在看得到腿時算）。 | 0 | 崑崙 | 30 | 是 | 自由 | 襪子。 | 黑的。 |\n' \
    + '| 過膝襪 | `wear_t_socks` | 女 | I | 櫻町系 | — | — | 0 | 崑崙 | 20 | 否 | 自由 | 襪子。 | 白的。 |\n\n'
DOC = BRANDS + '## 7. 服裝、飾品與成人道具\n\n### 7.1 服裝\n\n' + TOP + ONE + COATS + SOCKS


class SmallAttrs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.c = convert_text(DOC)
        cls.items = {e['id']: e for e in cls.c.out['item']}

    def test_conceal_of_coats(self):
        self.assertEqual(self.items['wear_t_trench']['conceal'], 5)
        self.assertEqual(self.items['wear_t_jacket']['conceal'], 3)
        self.assertEqual(self.items['wear_t_tailcoat']['conceal'], 5)

    def test_conceal_of_non_coat_clothing(self):
        self.assertEqual(self.items['wear_t_habit']['conceal'], 3)
        self.assertNotIn('conceal', self.items['wear_t_hoodie'])

    def test_armor_plus_one_and_blueprint_armor(self):
        self.assertEqual(self.items['wear_t_vest']['armor'], 1)
        self.assertEqual(self.items['wear_t_tailcoat']['armor'], 1)
        self.assertEqual(self.items['wear_t_gown']['armor'], 1)   # 「護甲 1（設計圖）」
        self.assertNotIn('armor', self.items['wear_t_hoodie'])

    def test_transparent_coat_is_see_through_with_no_conceal(self):
        clear = self.items['wear_t_clear']
        self.assertIs(clear['see_through'], True)
        self.assertNotIn('conceal', clear)   # 最後寫的是「藏匿量 0」
        self.assertNotIn('long', clear)
        self.assertEqual([u for u in self.c.unresolved if u['id'] == 'wear_t_clear' and u['class'] == 'engine-gap'], [])
        self.assertNotIn('see_through', self.items['wear_t_jacket'])

    def test_sock_exposure_only_when_written(self):
        self.assertEqual(self.items['wear_t_fishnet']['exposure'], 1)
        self.assertNotIn('exposure', self.items['wear_t_socks'])
        self.assertIn('acc:leg', self.items['wear_t_fishnet']['tags'])

    def test_fields_are_clothing_only(self):
        for e in self.c.out['item']:
            if e.get('category') != 'clothing':
                for f in ('conceal', 'armor', 'see_through'):
                    self.assertNotIn(f, e)


class RealDocSmallAttrs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import items
        cls.clothes = [e for e in items.convert().out['item'] if e.get('category') == 'clothing']

    def test_every_coat_has_conceal_unless_transparent(self):
        for e in self.clothes:
            if e.get('covers') == ['outer']:
                if e.get('see_through'):
                    self.assertNotIn('conceal', e, e['id'])
                else:
                    self.assertIn(e['conceal'], (3, 5), e['id'])

    def test_armor_plus_one_pieces(self):
        armored = {e['id'] for e in self.clothes if e.get('armor')}
        for want in ('wear_butler_vest', 'wear_heart_cutout_maid_top', 'wear_housekeeping_maid_dress', 'wear_otokonoko_latex_maid', 'wear_tailcoat_jacket', 'wear_midnight_blue_asymmetric_gown'):
            self.assertIn(want, armored)
        self.assertTrue(all(e['armor'] == 1 for e in self.clothes if e.get('armor')))

    def test_transparent_coats_and_fishnet(self):
        by = {e['id']: e for e in self.clothes}
        self.assertIs(by['wear_neon_clear_raincoat']['see_through'], True)
        self.assertIs(by['wear_only_this_latex_trench']['see_through'], True)
        self.assertEqual(by['wear_big_fishnet_stockings']['exposure'], 1)
        self.assertEqual(by['wear_vespers_nun_habit']['conceal'], 3)
        self.assertEqual(by['wear_master_miko_outfit']['conceal'], 2)


if __name__ == '__main__':
    unittest.main()
