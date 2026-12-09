"""IMP-15：ITEMS 逐筆補的欄與 DOC-slice-b 補的欄，轉換器讀得到（工單 IMP-15-items）。

不寫死設計書的行號與筆數：用暫存的假文件測規則，真文件只比結構（欄位在不在、值合不合欄位表）。
"""
import json
import unittest

import items
from lib import part_attrs, schema
from tests.test_slice_b import BRANDS, convert_text

PART_HEAD = '## 2. 零件\n\n### 2.1 晶片與神經節\n\n| 零件 | id | 牌子 | 材質 | 級 | 屬性 | 份量 | 合法 | 價 | 大小 | 重量 | 狀態 |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n'
BP_HEAD = '## 3. 設計圖\n\n### 3.1 義體\n\n| 設計圖 | id | 牌子 | 級 | 部位 | 必要的槽 | 選配 | 沉溺 | 侵入度 | 基礎 | 合法 | 授權 | 成品 |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|\n'
WP_HEAD = '## 3. 設計圖\n\n### 3.2 武器\n\n| 設計圖 | id | 牌子 | 級 | 必要的槽 | 選配 | 基礎 | 大小 | 重量 | 帶在哪裡 | 合法 | 授權 | 成品 |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|\n| **手槍** |  |  |  |  |  |  |  |  |  |  |  |  |\n'
QH_HEAD = '## 11. 構裝與 SKIN\n\n### 11.9 快駭程式\n\n#### 義體（7）\n\n| 名字 | id | 牌子 | 級 | RAM | 行動點 | 追蹤 | 效果 | 合法 | 價 | 對象 | 需要 | 效果碼 | 各級蓋掉 |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n'
HACK_HEAD = '## 11. 構裝與 SKIN\n\n### 11.5 駭入程式\n\n| 名字 | id | 牌子 | 級 | 效果 | 管理動作 | 價 |\n|---|---|---|---|---|---|---|\n'
VEH_HEAD = '## 14. 機甲與載具\n\n### 14.3 載具\n\n'


class AttrsTest(unittest.TestCase):
    def test_gain_and_signs(self):
        r = part_attrs.parse('總容量 42。RAM 上限 +1（1）；總容量 +2（0.5）；防火牆 +2（1）；沉溺成本 −1（0.5）')
        self.assertEqual(r.stats, {'ram_max': 1, 'firewall': 2, 'sink': -1})
        self.assertEqual(r.bridge, {'capacity': 42})   # 帶正負號的總容量已含在 42 裡，不重複
        self.assertEqual(r.unparsed, [])

    def test_drawback_must_be_negative(self):
        r = part_attrs.parse('護甲 +1。代價：隱匿 −1；重量 +1')
        self.assertEqual(r.stats, {'armor': 1})
        self.assertEqual(r.drawback, {'conceal': -1})
        self.assertEqual([o for o, _ in r.unparsed], ['重量 +1'])   # 正的代價放不進 drawback，不猜

    def test_affinity_traits_alloc(self):
        r = part_attrs.parse('現實 +1（0.5）；社交 +1。代價：授權鎖（−0.5）；要保養（−0.5）')
        self.assertEqual(r.affinity, {'meat': 1, 'social': 1})
        self.assertEqual(r.traits, ['license_lock', 'upkeep'])
        r = part_attrs.parse('配分（總容量 48）：現實 18、內海 12、社交 9、媒體 9。代價：授權鎖（−0.5）')
        self.assertEqual(r.bridge['split'], {'meat': 18, 'net': 12, 'social': 9, 'media': 9})
        r = part_attrs.parse('配分：四類平均')
        self.assertNotIn('split', r.bridge)
        self.assertTrue(r.unparsed)

    def test_conditional_and_unknown_are_not_guessed(self):
        r = part_attrs.parse('只算聽的感知 +2；傷害 +2；調查 +1')
        self.assertEqual(r.stats, {'damage': 2, 'skill_investigate': 1})
        self.assertEqual(len(r.unparsed), 1)

    def test_decimals_and_dice(self):
        r = part_attrs.parse('傷害 +1d6；遮蔽倍率 +0.25；感載的受傷倍率 −10%；出力多半顆骰；適用距離往遠延一格；掃不到')
        self.assertEqual(r.stats, {'damage_dice': 1, 'cover_mult': 0.25, 'load_hurt_mult': -0.1, 'output': 0.5, 'range_far': 1})
        self.assertEqual(r.traits, ['scan_immune'])


class PartFieldsTest(unittest.TestCase):
    def test_part_cells_size_weight_state(self):
        c = convert_text(BRANDS + PART_HEAD +
                         '| 甲 | `part_a` | 黑泉 | 機 | II | 防火牆 +2（1）。 | 1.5 格（護甲 1＋重量 0.5） | 登記 | 680 | 1 | 0.4 | 二手 |\n'
                         '| 乙 | `part_b` | 黑泉 | 機 | II | 護甲 +1 | 0.3 | 自由 | 100 | 0 | 0.1 | 新品 |\n')
        a, b = c.out['part']
        self.assertEqual((a['cells'], a['size'], a['weight'], a['state'], a['stats']), (1.5, 1, 0.4, 'used', {'firewall': 2}))
        self.assertNotIn('cells', b)   # 0.3 不是 0.5 的倍數，不寫
        self.assertTrue([u for u in c.unresolved if u['id'] == 'part_b' and u['class'] == 'field-mismatch'])

    def test_cells_from_header_when_no_cell_column(self):
        text = BRANDS + '## 13. V 級\n\n### 出身與路數的線\n\n| 名字 | id | 牌子 | 材質 | 級 | 合法 | 大小 | 重量 | 狀態 | 類型 | 屬性（3 格、3 條） | 從哪來 |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n' \
            '| 丙 | `part_c` | 黑泉 | 機 | V | 違禁 | 0 | 0.1 | 新品 | 神經節 | 防火牆 +2（1）；耐受 +10（1）；RAM 上限 +1（1） | 某線 |\n'
        e = convert_text(text).out['part'][0]
        self.assertEqual((e['cells'], e['type'], e['grade']), (3, 'chip', 5))   # 神經節＝晶片（2.1 節標題）
        self.assertEqual(e['stats'], {'firewall': 2, 'tolerance': 10, 'ram_max': 1})

    def test_real_doc_parts(self):
        c = items.convert()
        parts = c.out['part']
        self.assertGreater(len(parts), 500)
        done = [e for e in parts if 'cells' in e]
        self.assertTrue(all(e['cells'] * 2 == int(e['cells'] * 2) for e in done))
        r = items.finish(c, 'part')
        table = schema.load_schema('part')
        for e in r['ok']:
            self.assertEqual(schema.check_entry(table, e), [], e['id'])
        for e in r['partial']:
            self.assertTrue(e['_state'])


class ItemToyTest(unittest.TestCase):
    def test_adult_props_are_toy(self):
        c = convert_text(BRANDS + '## 7. 服裝、飾品與成人道具\n\n### 7.3 成人道具\n\n#### 一、束具（1）\n\n'
                         '| 道具 | id | 牌子 | 級 | 標籤 | 用法 | 效果 | 份量 | 大小 | 夜課 | 合法 | 價 | 外觀 |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|\n'
                         '| 束帶 | `it_toy_x` | 黑泉 | I | 束縛 | 綁 | 把手綁起來 | 0.5 | 0 | — | 自由 | 20 | 白色 |\n')
        e = items.finish(c, 'item')
        self.assertEqual([x['category'] for x in e['ok']], ['toy'])
        self.assertEqual(e['partial'], [])


class BlueprintFieldsTest(unittest.TestCase):
    def test_invasiveness_and_kit_words(self):
        c = convert_text(BRANDS + BP_HEAD + '| 眼 | `cyb_eye` | 黑泉 | II | 眼 | 感測器（機）＋機械神經元 | 外皮；智慧套件；神經連結；內藏槽 1 | 3 | 一般 | 說明 | 自由 | 500 | 900 |\n')
        e = c.out['blueprint'][0]
        self.assertEqual(e['invasiveness'], 'light')
        self.assertEqual([n['type'] for n in e['optional']], ['skin', 'chip', 'software', 'neuron'])   # 智慧套件＝晶片＋軟體；神經連結＝機械神經元（ITEMS 3.2）
        self.assertNotIn('內藏槽', json.dumps(e['optional'], ensure_ascii=False))
        self.assertTrue([u for u in c.unresolved if u['id'] == 'cyb_eye' and '內藏槽' in u['text']])

    def test_ditto_and_or(self):
        c = convert_text(BRANDS + BP_HEAD +
                         '| 臂 | `cyb_arm_1` | 黑泉 | II | 臂 | 板材＋致動器 | 外皮 | 5 | 侵入 | 說明 | 自由 | 500 | 900 |\n'
                         '| 臂二 | `cyb_arm_2` | 黑泉 | III | 臂 | 同上 | 同上 | 5 | 侵入 | 同上 | 自由 | 500 | 900 |\n'
                         '| 面具 | `cyb_mask` | 黑泉 | II | 皮膚 | 板材或纖維 | — | 1 | 表層 | 說明 | 自由 | 50 | 90 |\n')
        a, b, m = c.out['blueprint']
        self.assertEqual(a['require'], b['require'])
        self.assertEqual(a['optional'], b['optional'])
        self.assertNotIn('require', m)   # 「A或B」引擎的槽沒有或：不猜
        r = items.finish(c, 'blueprint')
        self.assertIn('require', r['partial'][0]['_state'])

    def test_weapon_size_weight_carry(self):
        c = convert_text(BRANDS + WP_HEAD + '| 手槍框 | `wpn_x` | 黑泉 | I | 槍管＋機構＋板材（皆） | 感測器 | 3d6 物理 | 1 | 1.5 | 副武器 | 登記 | 210 | 130 |\n')
        e = c.out['blueprint'][0]
        self.assertEqual((e['size'], e['weight'], e['carry'], e['class']), (1, 1.5, 'side', 'pistol'))

    def test_unknown_weapon_group_is_not_guessed(self):
        text = BRANDS + WP_HEAD + '| **無人機** |  |  |  |  |  |  |  |  |  |  |  |  |\n| 蜂 | `wpn_bee` | 黑泉 | I | 板材 | — | 1d6 | 1 | 1 | 副武器 | — | 100 | 100 |\n'
        c = convert_text(text)
        e = c.out['blueprint'][0]
        self.assertNotIn('class', e)
        self.assertIn('class', items.finish(c, 'blueprint')['partial'][0]['_state'])

    def test_armor_size_and_7_1_extra_blueprint(self):
        text = BRANDS + '## 7. 服裝、飾品與成人道具\n\n### 7.1 服裝\n\n#### 補的設計圖\n\n| 設計圖 | id | 牌子 | 級 | 欄位 | 必要的槽 | 選配 | 護甲 | 大小 | 另外 | 合法 | 授權 | 成品 |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|\n' \
            '| 帽子 初版／帽子 再版 | `arm_hat` | 黑泉 | I／II | 頭部 | 纖維＋外皮 | 感測器（耳機） | 0 | 0 | 輕，重量 0。 | 自由／自由 | 210／700 | 150／500 |\n'
        c = convert_text(text)
        self.assertEqual([e['id'] for e in c.out['blueprint']], ['arm_hat_1', 'arm_hat_2'])
        e = c.out['blueprint'][0]
        self.assertEqual((e['size'], e['covers'], e['weight_class'], e['weight']), (0, ['head'], 'light', 0))


class QuickhackFieldsTest(unittest.TestCase):
    def test_target_needs_do_by_grade_and_per_grade_arrays(self):
        c = convert_text(BRANDS + QH_HEAD +
                         '| 程式「甲」 | `cs_a` | 黑泉 | II～IV | 3 | 1 | +2 | 效果 | 自由／違禁／違禁 | 720／2,300／8,640 | `foe` | `{"marked":false}` | `[{"op":"hack.check","class":"cyberware","stop":true}]` | `{"4":{"ram":4}}` |\n'
                         '| 程式「乙」 | `cs_b` | 黑泉 | I～II | 1 | 1 | +0 | 效果 | 違禁 | 100／200 | `node` | — | `[{"op":"hack.check","class":"device"}]` | — |\n')
        a, b = c.out['quickhack']
        self.assertEqual((a['target'], a['needs'], a['by_grade'], a['legal'], a['price']), ('foe', {'marked': False}, {'4': {'ram': 4}}, ['free', 'banned', 'banned'], [720, 2300, 8640]))
        self.assertEqual(a['do'][0]['op'], 'hack.check')
        self.assertEqual((b['legal'], b['price']), ('banned', [100, 200]))   # 每級一樣的合法寫單一值
        self.assertNotIn('needs', b)
        r = items.finish(c, 'quickhack')
        self.assertEqual(r['partial'], [])

    def test_bad_json_is_reported_not_written(self):
        c = convert_text(BRANDS + QH_HEAD + '| 程式 | `cs_c` | 黑泉 | I | 1 | 1 | +0 | 效果 | 自由 | 100 | `foe` | — | `[壞的` | — |\n')
        self.assertNotIn('do', c.out['quickhack'][0])
        self.assertTrue([u for u in c.unresolved if u['id'] == 'cs_c'])


class AdminTest(unittest.TestCase):
    def test_admin_array_is_one_slot_per_grade(self):
        c = convert_text(BRANDS + HACK_HEAD +
                         '| 程式「泥瓦匠」 | `cs_bl` | 黑泉 | II～IV | 說明 | `{"wall":{"ram":1,"amount":[0,0,50]}}` | 980／3,120／11,700 |\n'
                         '| 程式「改寫」 | `cs_rw` | 黑泉 | III～IV | 說明 | — | 2,880／10,800 |\n')
        by = {e['id']: e for e in c.out['construct']}
        self.assertEqual(by['cs_bl_2']['admin'], {'wall': {'ram': 1, 'amount': 0}})
        self.assertEqual(by['cs_bl_4']['admin'], {'wall': {'ram': 1, 'amount': 50}})
        self.assertNotIn('admin', by['cs_rw_3'])

    def test_real_doc_mop(self):
        c = items.convert()
        mops = {e['id']: e for e in c.out['construct'] if e['id'].startswith('cs_mop_')}
        self.assertEqual([mops[f'cs_mop_{i}']['admin']['wipe']['amount'] for i in (1, 2, 3, 4)], [8, 10, 12, 15])


class MechWeaponFarTest(unittest.TestCase):
    HEAD = '## 14. 機甲與載具\n\n### 14.4 機甲的武裝\n\n| 名字 | id | 牌子 | 原型 | 級 | 傷害 | 距離 | 彈匣 | 遮蔽倍率 | 特性 | 價 |\n|---|---|---|---|---|---|---|---|---|---|---|\n'

    def test_type_on_each_segment(self):
        c = convert_text(BRANDS + self.HEAD + '| 砲 | `mw_a` | 黑泉 | 霰彈槍 | III | 5d6 物理（距離 1～2）／3d6 物理（3 以上） | 1～3 | 2 | ×1.5 | 把目標往後推一格 | 16,640 |\n')
        e = c.out['mech_weapon'][0]
        self.assertEqual((e['dice'], e['type'], e['far']), (5, 'physical', {'beyond': 2, 'dice': 3}))
        self.assertEqual(items.finish(c, 'mech_weapon')['partial'], [])

    def test_conflicting_types_not_guessed(self):
        c = convert_text(BRANDS + self.HEAD + '| 砲 | `mw_b` | 黑泉 | 霰彈槍 | III | 5d6 物理（距離 1～2）／3d6 熱能（3 以上） | 1～3 | 2 | ×1.5 | 把目標往後推一格 | 16,640 |\n')
        self.assertNotIn('type', c.out['mech_weapon'][0])


class VehicleModShopTest(unittest.TestCase):
    def test_mod_and_shop(self):
        text = BRANDS + VEH_HEAD + '**改裝一覽**\n\n| 名字 | id | 一趟 | 後車廂 | 掩體耐久 | 限定的類 | 價 | 說明 |\n|---|---|---|---|---|---|---|---|\n' \
            '| 渦輪 | `vm_t` | ×0.8 | — | — | 不限 | 2,400 | 快 |\n| 貨架 | `vm_r` | ×0.9 | +4 | +10 | 機車、汽車 | 900 | 架 |\n\n' \
            '**車店**\n\n| 名字 | id | 賣什麼 | 說明 |\n|---|---|---|---|\n| 改裝 | `vehicle_mod_shop` | `vm_t`、`vm_r`（裝改裝，不賣車） | 說明 |\n| 加油站 | `gas_garage` | `vh_a_1`、`vh_a_2` | 說明 |\n'
        c = convert_text(text)
        t, r = c.out['vehicle_mod']
        self.assertEqual((t['effect'], t['price']), ({'trip_mult': 0.8}, 2400))
        self.assertNotIn('classes', t)
        self.assertEqual((r['effect'], r['classes']), ({'trip_mult': 0.9, 'cargo_add': 4, 'cover_add': 10}, ['motorcycle', 'car']))
        s1, s2 = c.out['vehicle_shop']
        self.assertEqual((s1['mods'], 'sells' in s1, s2['sells'], 'mods' in s2), (['vm_t', 'vm_r'], False, ['vh_a_1', 'vh_a_2'], False))
        self.assertEqual(items.finish(c, 'vehicle_mod')['partial'], [])


class PositionTest(unittest.TestCase):
    def test_parse_links(self):
        links, bad = items.parse_links('A 私處↔B 私處；A 口→B 胸；A 手、C 手→B 胸；B 口→C 或 D 的私處、加裝（換邊不算切換）')
        self.assertEqual(bad, [])
        self.assertIn({'from': ['b', 'front'], 'to': ['a', 'front']}, links)      # ↔ 兩個方向
        self.assertNotIn({'from': ['b', 'chest'], 'to': ['a', 'mouth']}, links)   # → 一個方向
        self.assertIn({'from': ['c', 'hand_r'], 'to': ['b', 'chest']}, links)     # 手＝左右手各一條
        self.assertIn({'from': ['b', 'mouth'], 'to': ['d', 'addon']}, links)
        _, bad = items.parse_links('A 鼻→B 私處')
        self.assertTrue(bad)

    def test_real_doc_positions(self):
        c = items.convert()
        pos = c.out['position']
        self.assertGreater(len(pos), 10)
        r = items.finish(c, 'position')
        table = schema.load_schema('position')
        self.assertEqual(r['partial'], [])
        for e in r['ok']:
            self.assertEqual(schema.check_entry(table, e), [], e['id'])
            self.assertEqual(len(e['roles']), e['people'])
            self.assertEqual(set(e['mult']), {x['id'] for x in e['roles']})
        # 夾在中間：兩個人都是上位，用 drift 不用 initiative_drift
        sand = next(e for e in pos if e['id'] == 'pos_sandwich')
        self.assertEqual(sorted(sand['drift']), ['a', 'c'])


if __name__ == '__main__':
    unittest.main()
