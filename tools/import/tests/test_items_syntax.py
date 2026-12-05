"""IMP-16：ITEMS 2.13 節的新寫法（「說明：」、fx、effects、「、」親和、括號逗號、無人機設計圖、型字典、部位）。

用暫存的假文件測規則；不寫死設計書的行號與筆數。
"""
import unittest

import items
from lib import part_attrs
from tests.test_slice_b import BRANDS, convert_text
from tests.test_items_fields import PART_HEAD, BP_HEAD, WP_HEAD


class AttrSyntaxTest(unittest.TestCase):
    def test_note_sentence_is_skipped(self):
        r = part_attrs.parse('傷害 +1。說明：裝在全套星旗的槍上不卡彈；近似：不受電磁，改寫成防火牆 +1')
        self.assertEqual(r.stats, {'damage': 1})
        self.assertEqual((r.unparsed, r.fx), ([], {}))
        r = part_attrs.parse('說明：維修便宜（0.5）；蜂巢通用型-100 的晶片')
        self.assertEqual((r.stats, r.unparsed), ({}, []))

    def test_fx_phrases(self):
        r = part_attrs.parse('傷害 +2。代價：卡彈（自然 1）；炸膛 2 顆（自然 1）（−0.5）')
        self.assertEqual(r.fx, {'on_use': {'jam': 'natural1', 'backfire': {'dice': 2}}})
        self.assertEqual(r.drawback, {})
        r = part_attrs.parse('傷害類型改成電磁；傷害骰少一顆；命中後目標失效一回合')
        self.assertEqual(r.fx, {'type': 'em', 'on_hit': [{'op': 'status', 'status': 'off_generic'}]})
        self.assertEqual(r.stats, {'damage_dice': -1})
        r = part_attrs.parse('傷害類型改成熱能；無視一半護甲；命中後燃燒兩回合')
        self.assertEqual(r.fx, {'type': 'thermal', 'armor_mult': 0.5, 'on_hit': [{'op': 'status', 'status': 'burning'}]})
        r = part_attrs.parse('無聲；傷害 +1')
        self.assertEqual((r.fx, r.traits, r.stats), ({'silent': True}, ['silent'], {'damage': 1}))
        self.assertEqual(part_attrs.parse('防掃描 1（EQUIPMENT 6.3 節）').stats, {'scan_block': 1})

    def test_effects_phrases(self):
        r = part_attrs.parse('黑暗不扣（0.5）；追逐時運動 +2（0.5）；內海時表演 +2（1）')
        self.assertEqual(r.effects, [{'mod': 'see_dark', 'amount': 1}, {'check': {'tags': ['chase']}, 'amount': 2}, {'check': {'tags': ['net']}, 'amount': 2}])
        self.assertEqual(r.unparsed, [])
        r = part_attrs.parse('夜裡隱匿 −2')   # 5 個情境詞以外：不放寬、不寫
        self.assertEqual((r.effects, len(r.unparsed)), ([], 1))
        r = part_attrs.parse('抵抗成癮時定力 +4（1）')
        self.assertEqual(r.effects, [{'check': {'tags': ['addiction']}, 'amount': 4}])

    def test_four_affinity_list(self):
        r = part_attrs.parse('現實、內海、社交、媒體 +1（2）。感載的受傷倍率 +10%（−0.5）')
        self.assertEqual(r.affinity, {'meat': 1, 'net': 1, 'social': 1, 'media': 1})
        self.assertEqual(r.stats, {'load_hurt_mult': 0.1})
        r = part_attrs.parse('社交 +1、媒體 +1（1）；內海 +1（0.5）')
        self.assertEqual(r.affinity, {'social': 1, 'media': 1, 'net': 1})

    def test_paren_with_comma_and_condition_prefix(self):
        r = part_attrs.parse('防火牆 +1（2，算在全身 +1 裡）；先攻 +1')
        self.assertEqual((r.stats, r.unparsed), ({'firewall': 1, 'initiative': 1}, []))
        r = part_attrs.parse('傷害 +2。代價：設計圖沒裝致動器、手上也沒有義臂時，命中 −1')
        self.assertEqual(r.drawback, {})   # 條件不在句型內：不寫成無條件
        self.assertEqual(len(r.unparsed), 1)

    def test_split_total_capacity_formats(self):
        r = part_attrs.parse('配分（總容量 42）：現實 18、其他各 8。防火牆 +2（1）')
        self.assertEqual(r.bridge['split'], {'meat': 18, 'net': 8, 'social': 8, 'media': 8})
        self.assertEqual(r.stats, {'firewall': 2})


class TableSyntaxTest(unittest.TestCase):
    def test_part_fx_effects_in_entry(self):
        c = convert_text(BRANDS + PART_HEAD +
                         '| 甲 | `part_a` | 黑泉 | 機 | II | 傷害 +2。代價：卡彈（自然 1）。說明：管子又粗又長 | 1 | 登記 | 100 | 1 | 0.9 | 二手 |\n'
                         '| 乙 | `part_b` | 黑泉 | 機 | II | 黑暗不扣（0.5）；追逐時運動 +2（0.5） | 1 | 登記 | 100 | 1 | 0.9 | 新品 |\n')
        a, b = c.out['part']
        self.assertEqual(a['fx'], {'on_use': {'jam': 'natural1'}})
        self.assertEqual(b['effects'], [{'mod': 'see_dark', 'amount': 1}, {'check': {'tags': ['chase']}, 'amount': 2}])
        self.assertEqual([u for u in c.unresolved if u['kind'] == 'part'], [])

    def test_weapon_class_from_base_and_group(self):
        c = convert_text(BRANDS + WP_HEAD +
                         '| 乙 | `wpn_b` | 黑泉 | III | 槍管＋電源＋晶片＋板材 | — | 類：干擾；電磁；電池 2 格 | 1 | 1 | 副武器 | 許可 | 100 | 200 |\n'
                         '| 丙 | `wpn_c` | 黑泉 | III | 槍管＋電源＋晶片＋板材 | — | 類：步槍；傷害類型改成熱能 | 3 | 3 | 主武器 | 許可 | 100 | 200 |\n'
                         '| 丁 | `wpn_d` | 黑泉 | III | 槍管＋機構＋板材 | — | 手槍的基礎 | 1 | 1 | 副武器 | 許可 | 100 | 200 |\n')
        b = {e['id']: e for e in c.out['blueprint']}
        self.assertEqual((b['wpn_b']['class'], b['wpn_c']['class'], b['wpn_d']['class']), ('jam', 'rifle', 'pistol'))

    def test_cyberware_slot_and_position_prefix(self):
        c = convert_text(BRANDS + BP_HEAD +
                         '| 空碗 | `cyb_x` | 黑泉 | II | 耳與喉 | 感測器（機）＋代謝腺（生） | — | 1 | 位置：口腔（近似：口與喉同一帶）。表層 | 說明 | 自由 | 100 | 200 |\n')
        e = c.out['blueprint'][0]
        self.assertEqual((e['slot'], e['invasiveness']), ('ear_throat', 'surface'))

    def test_special_part_type_dictionary(self):
        head = '## 12. 獨特零件與義體（特殊任務的報酬）\n\n| 名字 | id | 型 | 牌子 | 材質 | 級 | 份量 | 合法 | 型的內容（不隨零件變） | 收贓參考價 | 大小 | 重量 | 狀態 | 從哪來 |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n'
        c = convert_text(BRANDS + head + '| 最後一發 | `part_last_shot` | 手槍 | 黑泉 | 機 | II | 1 | 登記 | 3d6 | 270 | 0 | 0.4 | 新品 | 結局 |\n')
        e = c.out['part'][0]
        self.assertEqual((e['type'], e['cells']), ('pistol', 1))

    def test_drone_table_to_item_and_dronedef(self):
        head = '## 3. 設計圖\n\n### 3.2 武器\n\n| 設計圖 | id（＝型號的物品 id） | 牌子 | 型號 kind | 等級 | 必要的槽 | 選配 | 生命 | 護甲 | 說明 | 大小 | 重量 | 帶在哪裡 | 合法 | 授權 | 成品 |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n'
        c = convert_text(BRANDS + head +
                         '| 小蜂-200 | `drn_little_bee_200` | 黑泉 | `scout` | 2 | 晶片＋軟體 | 板材 | 17 | 2 | 偵察型 | 2 | 2 | 副武器 | 登記 | 900 | 2,750 |\n'
                         '| 小蜂-300 | `drn_little_bee_300` | 黑泉 | `scout` | 3 | 晶片＋軟體 | 板材 | 20 | 3 | 同上 | 2 | 2 | 副武器 | 許可 | 2,880 | 8,810 |\n')
        self.assertEqual(c.out['blueprint'], [])
        it = {e['id']: e for e in c.out['item']}
        self.assertEqual((it['drn_little_bee_200']['category'], it['drn_little_bee_200']['price'], it['drn_little_bee_300']['desc']), ('misc', 2750, '偵察型'))
        self.assertEqual([(d['kind'], d['grade'], d['item']) for d in c.drones], [('scout', 2, 'drn_little_bee_200'), ('scout', 3, 'drn_little_bee_300')])

    # ---- IMP-17 ----

    def test_wreck_belt_constructs_read_new_columns(self):
        h = '## 13. 獨特\n\n### 沉船帶（船魂的掉落）\n\n'
        wp = '| 名字 | id | 類 | 牌子 | 級 | 原型 | 傷害 | 距離 | RAM | 遮蔽倍率 | 合法 | 屬性（三條，各 1 格） | 從哪來 |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|\n'
        df = '| 名字 | id | 類 | 牌子 | 級 | 防護 | 合法 | 屬性（三條，各 1 格） | 從哪來 |\n|---|---|---|---|---|---|---|---|---|\n'
        hk = '| 名字 | id | 類 | 牌子 | 級 | 合法 | 管理動作 | 屬性（三條，各 1 格） | 從哪來 |\n|---|---|---|---|---|---|---|---|---|\n'
        c = convert_text(BRANDS + h + wp + '| 構裝「甲」 | `cs_a` | 武器構裝（霰彈槍原型） | 無牌 | V | 霰彈槍 | 5d6（原型 4d6，加 1 顆） | 1～3 | 2 | ×1.5 | 違禁 | 甲；乙；丙 | 船魂 |\n\n'
                         + df + '| 構裝「乙」 | `cs_b` | 防護構裝 | 無牌 | V | 7 | 違禁 | 甲；乙；丙 | 船魂 |\n\n'
                         + hk + '| 程式「丙」 | `cs_c` | 駭入程式（要主控） | 無牌 | V | 違禁 | `{"crack":{"bonus":6}}` | 甲；乙；丙 | 船魂 |\n')
        e = {x['id']: x for x in c.out['construct']}
        self.assertEqual({k: e['cs_a'][k] for k in ('class', 'grade', 'legal', 'archetype', 'dice', 'range', 'ram', 'cover_mult')},
                         {'class': 'weapon', 'grade': 5, 'legal': 'banned', 'archetype': 'shotgun', 'dice': '5d6', 'range': [1, 3], 'ram': 2, 'cover_mult': 1.5})
        self.assertEqual((e['cs_b']['class'], e['cs_b']['guard']), ('defense', 7))
        self.assertEqual((e['cs_c']['class'], e['cs_c']['admin']), ('hack', {'crack': {'bonus': 6}}))

    def test_style_tag_from_lewd_table(self):
        self.assertEqual(items.STYLE['女僕'][0], 'maid')
        self.assertEqual(items.STYLE['櫻町系'][0], 'sakuramachi')
        r = part_attrs.parse('風格：歡場。曝露度 2')
        self.assertEqual(r.style_name, '歡場')
        self.assertEqual((r.stats, r.unparsed), ({'exposure': 2}, []))
        head = '## 2. 零件\n\n### 2.8 外皮\n\n| 零件 | id | 牌子 | 材質 | 級 | 風格標籤 | 曝露度 | 屬性 | 份量 | 合法 | 價 | 大小 | 重量 | 狀態 |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n'
        c = convert_text(BRANDS + head +
                         '| 圍裙 | `part_apron` | 無牌 | 纖維 | I | 女僕（執事） | 0 | 社交 +1 | 0.5 | 自由 | 10 | 1 | 0.3 | 新品 |\n'
                         '| 毛皮 | `part_fur` | 無牌 | 纖維 | I | —（毛皮，跟著衣服的風格） | 0 | 社交 +1 | 0.5 | 自由 | 10 | 1 | 0.3 | 新品 |\n')
        e = {x['id']: x for x in c.out['part']}
        self.assertEqual(e['part_apron'].get('style_tag'), 'maid')
        self.assertNotIn('style_tag', e['part_fur'])


if __name__ == '__main__':
    unittest.main()
