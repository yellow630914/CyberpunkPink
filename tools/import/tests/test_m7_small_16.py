"""M7-small-16：成品服裝怎麼穿（items.py 的 covers、exposure、long、style、襪的 acc:leg）與出身的開局住處（legacy_copy.py 讀 CHARACTER 2.3 節）。

規則用暫存的假文件測；真文件只比結構（七個出身都有 residence、和 CHARACTER 2.3 節的表一致；7.1 節每一件都穿得上）。
dev/work/M7-small-16.md、dev/adr/0072。
"""
import os
import tempfile
import unittest

import legacy_copy
from tests.test_slice_b import BRANDS, convert_text

ROW_HEAD = '| 名字 | id | 剪裁 | 級 | 組法（設計圖＋零件） | 風格 | 曝露度 | 小屬性 | 大小 | 牌子 | 價 | 成人向 | 合法 | 效果 | 外觀 |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n'
SOCK_HEAD = '| 名字 | id | 剪裁 | 級 | 風格 | 曝露度 | 小屬性 | 大小 | 牌子 | 價 | 成人向 | 合法 | 效果 | 外觀 |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n'
TOP = '#### 上身\n\n' + ROW_HEAD + '| 巷口連帽T | `wear_t_hoodie` | 中性 | I | 一般服裝 初版 | 街頭 | 1 | 風格 +1；重量 −1。 | 1 | 崑崙 | 170 | 否 | 自由 | 上身衣物。 | 黑色的。 |\n\n'
DRESS = '#### 連身（上身＋下身）\n\n' + ROW_HEAD + '| 女僕服 | `wear_t_maid` | 女 | II | 連身 再版 | 女僕、哥德 | 0 | 風格 +2；隱匿 +1，風格 −1。 | 1 | 崑崙 | 790 | 否 | 自由 | 連身衣物。 | 白的。 |\n\n'
COATS = '#### 外套\n\n' + ROW_HEAD \
    + '| 長風衣 | `wear_t_trench` | 中性 | II | 長外套 | 社畜 | 扣上：全身 0 | 風格 +1。 | 2 | 崑崙 | 600 | 否 | 自由 | 外套。 | 灰的。 |\n' \
    + '| 夾克 | `wear_t_jacket` | 中性 | II | 夾克 | 街頭 | 扣上：上身 0 | 風格 +1。 | 1 | 崑崙 | 500 | 否 | 自由 | 外套。 | 黑的。 |\n' \
    + '| 透明雨衣 | `wear_t_clear` | 中性 | II | 夾克 | 霓虹龐克 | 透明：不蓋 | 風格 +2。 | 1 | 崑崙 | 500 | 否 | 自由 | 外套。 | 透明的。 |\n\n'
SOCKS = '#### 襪\n\n' + SOCK_HEAD + '| 過膝襪 | `wear_t_socks` | 女 | I | 櫻町系 | — | — | 0 | 崑崙 | 20 | 否 | 自由 | 襪子。 | 白的。 |\n\n'
DOC71 = BRANDS + '## 7. 服裝、飾品與成人道具\n\n### 7.1 服裝\n\n' + TOP + DRESS + COATS + SOCKS


class ClothingWear(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.c = convert_text(DOC71)
        cls.items = {e['id']: e for e in cls.c.out['item']}

    def test_covers_by_subsection(self):
        self.assertEqual(self.items['wear_t_hoodie']['covers'], ['upper'])
        self.assertEqual(self.items['wear_t_maid']['covers'], ['upper', 'lower'])
        self.assertEqual(self.items['wear_t_trench']['covers'], ['outer'])
        self.assertEqual(self.items['wear_t_hoodie']['category'], 'clothing')

    def test_style_first_tag_and_sum_of_small_attrs(self):
        self.assertEqual(self.items['wear_t_hoodie']['style'], {'tag': 'street', 'value': 1})
        self.assertEqual(self.items['wear_t_maid']['style'], {'tag': 'maid', 'value': 1})   # +2 與 −1 加起來
        gap = [u for u in self.c.unresolved if u['id'] == 'wear_t_maid' and u['class'] == 'engine-gap']
        self.assertEqual(len(gap), 1)   # 兩個風格只取第一個，記一筆

    def test_exposure_and_long(self):
        self.assertEqual(self.items['wear_t_hoodie']['exposure'], 1)
        self.assertEqual(self.items['wear_t_maid']['exposure'], 0)
        self.assertNotIn('exposure', self.items['wear_t_trench'])   # 「扣上：全身 0」不是一個數字
        self.assertIs(self.items['wear_t_trench']['long'], True)
        self.assertNotIn('long', self.items['wear_t_jacket'])
        self.assertNotIn('long', self.items['wear_t_clear'])
        # 透明外套（M7-small-18 起引擎有 see_through）：不再記 engine-gap
        self.assertEqual([u for u in self.c.unresolved if u['id'] == 'wear_t_clear' and u['class'] == 'engine-gap'], [])
        self.assertIs(self.items['wear_t_clear']['see_through'], True)

    def test_socks_go_to_leg_accessory_slot(self):
        socks = self.items['wear_t_socks']
        self.assertNotIn('covers', socks)
        self.assertIn('acc:leg', socks.get('tags', []))


class RealDocClothing(unittest.TestCase):
    def test_every_7_1_clothing_is_wearable(self):
        import items
        c = items.convert()
        clothes = [e for e in c.out['item'] if e.get('category') == 'clothing']
        self.assertGreaterEqual(len(clothes), 214)
        for e in clothes:
            self.assertTrue(e.get('covers') or 'acc:leg' in e.get('tags', []), e['id'])


class Residences(unittest.TestCase):
    def test_real_table(self):
        r = legacy_copy.parse_residences()
        self.assertEqual({k: v['residence'] for k, v in r.items()}, {
            '蜂巢': 'rs_hive_tower4', '企業': 'rs_hive_tower4', '車族': 'rs_oldport_container', '歡場': 'rs_kabuki42_lower_flat',
            '舊港': 'rs_oldport_container', '櫻町': 'rs_sakura_senbon_flat', '地下層': 'rs_under_bunker',
        })

    def test_convert_writes_residence_on_every_origin(self):
        origins, _src = legacy_copy.convert()['origin']
        self.assertEqual(len(origins), 7)
        for o in origins:
            self.assertTrue(o.get('residence', '').startswith('rs_'), o['id'])

    def test_missing_section_means_no_residence(self):
        with tempfile.NamedTemporaryFile('w', suffix='.md', delete=False, encoding='utf-8') as f:
            f.write('# 角色\n\n## 2. 出身\n\n### 2.2 開局\n\n| 出身 | x |\n|---|---|\n| 蜂巢 | `rs_x` |\n\n## 3. 生命軌跡\n')
            path = f.name
        try:
            self.assertEqual(legacy_copy.parse_residences(path), {})
        finally:
            os.unlink(path)
        origins = [{'id': 'hive', 'name': '蜂巢'}]
        legacy_copy.apply_residences(origins, {})
        self.assertNotIn('residence', origins[0])

    def test_start_furniture_table_does_not_leak_into_residences(self):
        """2.3 節有兩張表（住處、開局的家具）：parse_residences 只讀表頭第二欄是 residence 的那一張（FIX-start-bed）。"""
        text = ('# 角色\n\n### 2.3 開局的住處\n\n| 出身 | `residence` | 依據 |\n|---|---|---|\n| 蜂巢 | `rs_x` | a |\n\n'
                '| 出身 | `start_furniture` | 依據 |\n|---|---|---|\n| 蜂巢 | `fu_x` | b |\n\n## 3. 生命軌跡\n')
        with tempfile.NamedTemporaryFile('w', suffix='.md', delete=False, encoding='utf-8') as f:
            f.write(text)
            path = f.name
        try:
            self.assertEqual({k: v['residence'] for k, v in legacy_copy.parse_residences(path).items()}, {'蜂巢': 'rs_x'})
            self.assertEqual({k: v['start_furniture'] for k, v in legacy_copy.parse_start_furniture(path).items()}, {'蜂巢': [{'id': 'fu_x'}]})
        finally:
            os.unlink(path)


class StartFurniture(unittest.TestCase):
    """FIX-start-bed（dev/adr/0083）：CHARACTER 2.3 節「開局的家具」那張表 → origin.start_furniture。"""

    def test_real_table(self):
        r = legacy_copy.parse_start_furniture()
        self.assertEqual({k: [x['id'] for x in v['start_furniture']] for k, v in r.items()}, {
            '蜂巢': ['fu_hive_foldbed'], '企業': ['fu_bunk'], '車族': ['fu_capsule'], '歡場': ['fu_futon'],
            '舊港': ['fu_mattress'], '櫻町': ['fu_futon'], '地下層': ['fu_mattress'],
        })

    def test_convert_writes_start_furniture_on_every_origin(self):
        origins, _src = legacy_copy.convert()['origin']
        self.assertEqual(len(origins), 7)
        for o in origins:
            self.assertEqual(len(o.get('start_furniture', [])), 1, o['id'])
            self.assertTrue(o['start_furniture'][0]['id'].startswith('fu_'), o['id'])
            # 家具不寫在白給裡
            self.assertNotIn(o['start_furniture'][0]['id'], [x['id'] for x in o['kit_free']], o['id'])

    def test_every_start_furniture_is_a_bed(self):
        """要先跑過 build_all.py（讀 out/item.json）：每個開局的家具是正式包裡功能有 bed 的家具。"""
        import json
        with open(os.path.join(legacy_copy.HERE, 'out', 'item.json'), encoding='utf-8') as f:
            items = json.load(f)
        funcs = lambda e: e['furniture']['function'] if isinstance(e['furniture']['function'], list) else [e['furniture']['function']]  # noqa: E731
        beds = {e['id'] for e in items if 'furniture' in e and 'bed' in funcs(e)}
        for k, v in legacy_copy.parse_start_furniture().items():
            for x in v['start_furniture']:
                self.assertIn(x['id'], beds, k)

    def test_missing_section_means_no_start_furniture(self):
        origins = [{'id': 'hive', 'name': '蜂巢'}]
        legacy_copy.apply_start_furniture(origins, {})
        self.assertNotIn('start_furniture', origins[0])


if __name__ == '__main__':
    unittest.main()
