"""IMP-27：夜課技能（NIGHT_LESSONS 技能表六十四筆）的轉換：id 欄、連接技能轉換器、體位技能、引擎載入。

全部讀真的 docs/content/NIGHT_LESSONS.md 與 dev/work/M7-night-skills.md 第 12 節對應的 dict（轉換器的輸入就是它們）。
"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import items  # noqa: E402
import night_skills as ns  # noqa: E402
from lib import md, schema  # noqa: E402

ROOT = ns.ROOT
BRANCHES = ('common', 'relation', 'sense', 'body', 'costume')


class IdColumn(unittest.TestCase):
    """IM1：技能表最後一欄 id。"""

    @classmethod
    def setUpClass(cls):
        cls.rows = ns._rows()

    def test_every_skill_has_a_unique_id(self):
        self.assertEqual(len(self.rows), 64)
        ids = [r['id'] for r in self.rows.values()]
        self.assertEqual(len(set(ids)), 64)
        for nm, r in self.rows.items():
            self.assertRegex(r['id'], ns.ID_RE, nm)

    def test_id_follows_the_rule_except_the_22_from_acceptance_test(self):
        short = {'common': 'common', 'relation': 'rel', 'sense': 'sense', 'body': 'body', 'costume': 'costume'}
        legacy = [nm for nm, r in self.rows.items() if not re.fullmatch(rf'nt_{short[r["branch"]]}_[a-z0-9_]+_{r["tier"]}', r['id'])]
        self.assertEqual(len(legacy), 22)
        d = json.load(open(os.path.join(IMPORT, 'dict', 'night_skill_scenes.json'), encoding='utf-8'))
        by_name = {s['name']: s['id'] for s in d['skills']}
        for nm in legacy:
            self.assertEqual(self.rows[nm]['id'], by_name[nm], nm)
        for nm, r in self.rows.items():
            if nm not in legacy:   # 規則的 id：分支與階和表上的一樣
                self.assertTrue(r['id'].startswith(f'nt_{short[r["branch"]]}_') and r['id'].endswith(f'_{r["tier"]}'), nm)

    def test_position_skill_ids_are_the_ones_in_the_position_table(self):
        c = items.Ctx()
        items.position_rows(c)
        unlocks = {e['unlocked_by'] for e in c.out['position'] if e.get('unlocked_by')}
        self.assertEqual(len(unlocks), 10)
        mine = {r['id'] for r in self.rows.values() if r['use'].startswith('體位')}
        self.assertEqual(mine, unlocks)

    def test_doc_header_explains_the_rule(self):
        text = open(os.path.join(ROOT, ns.DOC), encoding='utf-8').read()
        self.assertIn('技能的 id**', text)
        self.assertIn('nt_<分支>_<英文名>_<階>', text)

    def test_extension_tables_have_no_id_column(self):
        doc = md.load(os.path.join(ROOT, ns.DOC))
        for t in md.tables(doc, 1, len(doc.lines), md.headings(doc)):
            if t.header and t.header[0] == '技能':
                self.assertEqual('用法' in t.header, 'id' in t.header, t.header[:3])
                if 'id' in t.header:
                    self.assertEqual(t.header[-1], 'id')


class Parsers(unittest.TestCase):
    def test_dice(self):
        self.assertEqual(ns.dice_of('+1d6'), '1d6')
        self.assertEqual(ns.dice_of('-2d6'), '-2d6')
        self.assertEqual(ns.dice_of('+1d6+1d3'), ['1d6', '1d3'])
        self.assertIsNone(ns.dice_of('-1d6+1d3'))
        self.assertEqual(ns.norm('+1d6＋1d3、−2d6'), '+1d6+1d3、-2d6')

    def test_parts(self):
        self.assertEqual(ns.parts_of('手 → 後庭、胸、腿足'), (['hand_l', 'hand_r'], ['back', 'chest', 'legs'], {}))
        my, th, info = ns.parts_of('左手、右手 → 兩個不同對象的胸、私處、加裝')
        self.assertEqual((my, th, info), (['hand_l', 'hand_r'], ['chest', 'front', 'addon'], {'two_targets': True}))
        self.assertEqual(ns.parts_of('口、手、私處、後庭 → 由對方指定')[1], 'by_target')
        self.assertEqual(ns.parts_of('口、尾 → 後庭、胸、腿足、尾')[0], ['mouth', 'tail'])
        self.assertEqual(ns.parts_of('觸手 → 對方任兩個部位')[0], ['tentacle'])
        self.assertEqual(ns.parts_of('觸手 → 對方任兩個部位')[1], ns.ALL_PARTS)
        self.assertTrue(ns.parts_of('手 → 私處、胸、後庭、對方的義體部位')[2]['cyber'])
        self.assertEqual(ns.parts_of('自己的兩個部位（私處、加裝、手、口） → 對方的私處與加裝，或私處與後庭'), (['front', 'addon', 'hand_l', 'hand_r', 'mouth'], ['front'], {'both_ways': ['addon', 'back']}))
        # 開發時的舊簡稱「前」「後」只收不寫（0bg）：舊寫法照樣讀得懂
        self.assertEqual(ns.parts_of('手 → 前、後')[1], ['front', 'back'])

    def test_use_sentence(self):
        on, left = ns.parse_use_sentence(ns.norm('用出時對方感載 +1d6＋1d3、自己 +1d6，契合 +4，主動權 +5'))
        self.assertEqual(on, {'their_load': ['1d6', '1d3'], 'my_load': '1d6', 'fit': 4, 'initiative': 5})
        self.assertEqual(left, '')
        on, _ = ns.parse_use_sentence(ns.norm('用出時對方感載 −2d6，契合 +10，主動權不變'))
        self.assertEqual(on, {'their_load': '-2d6', 'fit': 10})
        on, _ = ns.parse_use_sentence(ns.norm('用出時雙方感載各 +1d6，契合 +6，主動權 +5'))
        self.assertEqual(on, {'my_load': '1d6', 'their_load': '1d6', 'fit': 6, 'initiative': 5})
        on, _ = ns.parse_use_sentence(ns.norm('用出時對方感載 +1d6、你自己的感載不增加，契合 +4，主動權 +5'))
        self.assertNotIn('my_load', on)
        on, left = ns.parse_use_sentence('用出時對方感載 +1d6，契合 +4，多出來的字')
        self.assertIn('多出來的字', left)

    def test_link_sentence(self):
        self.assertEqual(ns.parse_link_sentence(ns.norm('連接每回合對方 +1d3、契合 +1'))[0], {'their_load': '1d3', 'fit': 1})
        self.assertEqual(ns.parse_link_sentence(ns.norm('連接每回合雙方各 +1d6、契合 +1'))[0], {'my_load': '1d6', 'their_load': '1d6', 'fit': 1})
        self.assertEqual(ns.parse_link_sentence(ns.norm('連接每回合自己 +1d3、契合 +2'))[0], {'my_load': '1d3', 'fit': 2})
        self.assertEqual(ns.parse_link_sentence(ns.norm('連接每回合契合 +1'))[0], {'fit': 1})
        self.assertEqual(ns.parse_link_sentence(ns.norm('兩條連接每回合各給對方 +1d3'))[0], {'their_load': '1d3'})
        self.assertEqual(ns.parse_link_sentence(ns.norm('連接每回合各 +1d3、契合 +1'))[0], {'their_load': '1d3', 'fit': 1})
        self.assertEqual(ns.parse_link_sentence(ns.norm('連接每回合對方感載 −1d3、契合 +2'))[0], {'their_load': '-1d3', 'fit': 2})

    def test_deep_adds_to_the_base(self):
        scene = {'on_use': {'fit': 6, 'initiative': 10}}
        self.assertEqual(ns.parse_deep('用出時契合再 +3', scene), ({'on_use': {'fit': 9}}, []))
        self.assertEqual(ns.parse_deep('主動權再 +10', scene), ({'on_use': {'initiative': 20}}, []))
        self.assertEqual(ns.parse_deep('連接每回合對方改成 +1d6', scene), ({'link': {'their_load': '1d6'}}, []))
        self.assertEqual(ns.parse_deep('連接每回合契合改成 +3', scene), ({'link': {'fit': 3}}, []))
        self.assertEqual(ns.parse_deep('用出時自己的感載 −1d3', scene), ({'on_use': {'my_load': '-1d3'}}, []))
        d, why = ns.parse_deep('開場契合改成 +8', scene)
        self.assertEqual(d, {})
        self.assertEqual(len(why), 1)
        d, why = ns.parse_deep('契合再 +3', {'on_use': {}})
        self.assertEqual(d, {})
        self.assertEqual(len(why), 1)


class Convert(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = ns.convert()
        cls.by = {e['id']: e for e in cls.r['entries']}
        cls.un = cls.r['unresolved']

    def test_counts(self):
        # 64 筆全部轉出（M7-small-1：骰的陣列、double 物件都收了），沒有 hold
        self.assertEqual(len(self.r['entries']), 64)
        self.assertEqual([u for u in self.un if u['hold']], [])

    def test_all_pass_schema_and_have_source(self):
        table = schema.load_schema('night_skill')
        for e in self.r['entries']:
            self.assertEqual(schema.check_entry(table, e), [], e['id'])
            self.assertIn(e['id'], self.r['src'])
            self.assertIn(e['branch'], BRANCHES)
            self.assertIn(ns.DOC, self.r['src'][e['id']]['doc'])

    def test_every_converted_link_has_parts_and_no_use_key(self):
        links = [e for e in self.r['entries'] if 'scene' in e and 'use' not in e['scene']]
        self.assertEqual(len(links), 24)
        for e in links:
            s = e['scene']
            self.assertIn('my_part', s)
            self.assertIn('their_part', s)
            self.assertIn(s['solo'], ('ok', 'audience', 'no'))

    def test_compound_dice_are_arrays_of_dice_in_default_output(self):
        n = 0
        for e in self.r['entries']:
            for sec in (e.get('scene', {}), e.get('deep', {})):
                for part in ('on_use', 'link'):
                    for v in sec.get(part, {}).values():
                        if isinstance(v, list) and v and all(isinstance(x, str) for x in v):
                            n += 1
                            self.assertTrue(all(re.fullmatch(r'\d*d\d+', x) for x in v), e['id'])
        self.assertGreaterEqual(n, 10)
        for i in ('nt_common_trace_1', 'nt_common_handover_3', 'nt_rel_teach_2', 'nt_rel_each_hand_4', 'nt_sense_another_1', 'nt_sense_entangle_3',
                  'nt_body_clasp_1', 'nt_costume_welcome_home_1', 'nt_costume_collar_3', 'nt_costume_kiss_away_4'):
            self.assertIsInstance(self.by[i]['scene']['on_use']['their_load'], list, i)

    def test_common_and_axis_skills_have_no_tag(self):
        self.assertNotIn('tag', self.by['nt_gaze'])          # 共通
        self.assertNotIn('tag', self.by['nt_body_lift_4'])   # 抱起來：身體軸（體位技能）
        self.assertNotIn('tag', self.by['nt_outfit'])        # 扮相軸
        self.assertEqual(self.by['nt_rel_mark_4']['tag'], 'tg_mark')
        self.assertEqual(self.by['nt_costume_stethoscope_2']['tag'], 'nurse')   # 風格的 id（LEWD_SYSTEM 第 2 節）
        self.assertEqual(self.by['nt_costume_transform_3']['tag'], 'magical_girl')

    def test_ntr_filter(self):
        self.assertEqual(self.by['nt_rel_cutin_5']['filters'], ['ntr'])
        self.assertEqual(self.by['nt_rel_cutin_5']['tag'], 'tg_ntr')

    def test_position_skills_are_bare(self):
        for i in ('nt_common_kneel_1', 'nt_common_four_5', 'nt_rel_lap_1', 'nt_sense_wall_4', 'nt_body_lift_4'):
            self.assertNotIn('scene', self.by[i])
        self.assertEqual(self.by['nt_rel_lap_1']['tag'], 'tg_pamper')
        self.assertEqual((self.by['nt_sense_69_2']['branch'], self.by['nt_sense_69_2']['tier']), ('sense', 2))

    def test_s7_extras_follow_section_12(self):
        e = self.by
        self.assertEqual(e['nt_common_embrace_5']['scene'], {
            'ap': 1, 'my_part': ['hand_l', 'hand_r', 'mouth'], 'their_part': ['chest', 'back', 'mouth'],
            'on_use': {'their_load': '-2d6', 'fit': 10, 'afterglow': -1}, 'link': {'their_load': '-1d3', 'fit': 2}, 'solo': 'no', 'once_per_target': True})
        self.assertEqual(e['nt_rel_wherever_2']['scene']['their_part'], 'by_target')
        self.assertEqual(e['nt_rel_wherever_2']['scene']['needs'], [{'kind': 'scene_init', 'max': 49}])
        self.assertEqual(e['nt_rel_wherever_2']['scene']['link'], {'my_load': '1d3', 'fit': 2})
        self.assertEqual(e['nt_rel_leash_3']['scene']['their_next_restrain'], 0.5)
        self.assertEqual(e['nt_rel_leash_3']['scene']['positions'], ['pos_from_behind', 'pos_wall', 'pos_sandwich'])
        self.assertEqual(e['nt_rel_leash_3']['deep'], {'on_use': {'initiative': 25}})
        self.assertEqual(e['nt_rel_handprint_3']['scene']['on_use']['fit_if'], [{'when': [{'kind': 'not', 'of': {'kind': 'scene_vs_tag', 'tag': 'tg_pain'}}], 'fit': -6}])
        self.assertEqual(e['nt_rel_mark_4']['scene']['mark'], 5)
        self.assertEqual(e['nt_rel_mark_4']['scene']['link'], {'fit': 1})
        self.assertEqual(e['nt_rel_cutin_5']['scene']['limit'], {'scene': 1})
        self.assertIs(e['nt_rel_cutin_5']['scene']['favorite'], True)
        self.assertEqual(e['nt_rel_cutin_5']['scene']['ap'], 2)
        self.assertEqual(e['nt_rel_cutin_5']['deep'], {'on_use': {'fit': 15}})
        st = e['nt_costume_stethoscope_2']['scene']
        self.assertEqual(st['on_use']['reveal'], 'sensitive')
        self.assertEqual(st['part_bonus'], [{'at': 'revealed', 'their_load': '1d3'}])
        self.assertEqual(st['link'], {})

    def test_both_hands_and_tentacles(self):
        d = ns.convert(dice_array=True)
        e = {x['id']: x for x in d['entries']}
        self.assertEqual(e['nt_sense_another_1']['scene']['on_use']['service'], 1)
        self.assertEqual(e['nt_costume_welcome_home_1']['scene']['on_use']['service'], 1)
        self.assertEqual(e['nt_rel_teach_2']['scene']['needs'], [{'kind': 'any', 'of': [{'kind': 'scene_vs_exp', 'than': 'less'}, {'kind': 'scene_init', 'min': 50}]}])
        self.assertEqual(e['nt_rel_teach_2']['deep'], {'on_use': {'initiative': 20}})
        b = e['nt_rel_each_hand_4']['scene']
        self.assertEqual((b['targets'], b['my_part'], b['their_part']), (2, ['hand_l', 'hand_r'], ['chest', 'front', 'addon']))
        self.assertEqual(b['on_use'], {'their_load': ['1d6', '1d3'], 'my_load': '1d6', 'fit': 6})
        self.assertEqual(b['link'], {'their_load': '1d3', 'fit': 1})
        t = e['nt_sense_entangle_3']['scene']
        self.assertEqual(t['double'], {'same_part': True})
        self.assertEqual(t['my_part'], ['tentacle'])
        self.assertEqual(t['link'], {'their_load': '1d3'})

    def test_old_mode_holds_the_compound_dice(self):
        d = ns.convert(dice_array=False)
        self.assertEqual(len(d['entries']), 52)   # 十筆＋兩邊都要＋聽診的深
        self.assertEqual([u['class'] for u in d['unresolved'] if u['hold']], ['engine-gap'] * 12)
        for e in self.r['entries']:
            self.assertEqual(schema.check_entry(schema.load_schema('night_skill'), e), [], e['id'])

    def test_both_ways_shape(self):
        e = self.by['nt_body_both_ways_4']
        self.assertEqual(e['scene'], {
            'ap': 2, 'my_part': ['front', 'addon', 'hand_l', 'hand_r', 'mouth'], 'their_part': ['front'], 'double': {'their_part': ['addon', 'back']},
            'on_use': {'my_load': '1d6', 'their_load': ['2d6', '1d6'], 'fit': 8, 'initiative': 10}, 'link': {'their_load': '1d3', 'fit': 1}, 'solo': 'no'})
        self.assertEqual(e['deep'], {'on_use': {'fit': 11}})

    def test_stethoscope_deep_adds_1d3_to_the_base(self):
        self.assertEqual(self.by['nt_costume_stethoscope_2']['deep'], {'on_use': {'their_load': ['1d6', '1d3']}})

    def test_entangle_double_is_capacity_and_note_says_so(self):
        self.assertIn(self.by['nt_sense_entangle_3']['scene']['double'], (True, {'same_part': True}))
        notes = [u['reason'] for u in self.un if u['id'] == 'nt_sense_entangle_3']
        self.assertFalse(any('`double: true` 是「一次兩條連接」' in n for n in notes))
        self.assertTrue(any('same_part' in n for n in notes))

    def test_part_ids_follow_data_section_1(self):
        self.assertEqual(ns.PART['觸手'], ['tentacle'])
        self.assertEqual(ns.PART['加裝'], ['addon'])

    def test_residuals_are_listed_not_swallowed(self):
        res = {(u['id'], u['class']) for u in self.un}
        self.assertNotIn(('nt_rel_mark_4', 'residual'), res)       # 0kq-XB：深那一格清成「—」，不再有 residual
        self.assertNotIn(('nt_body_cold_hand_2', 'residual'), res)  # 0kq-XB：文件拿掉「對方的義體部位」，不再有 residual
        self.assertIn(('nt_common_trace_1', 'residual'), res)      # 體位欄是描述
        self.assertNotIn(('nt_rel_handprint_3', 'residual'), res)  # 深：對方有痛時契合再 +3：0kq-N 寫成 deep.on_use.fit 7（沒有痛的 −6 是 fit_if，不受影響）
        # T8：效果欄「用的時候看對象」三句（0kq-XB 拿掉冰涼的手那一句）寫成 scene.needs（test_m7_skill_mech_a.py）
        self.assertFalse([u for u in self.un if u['id'] == 'nt_body_cold_hand_2'])
        for sid in ('nt_rel_cutin_5', 'nt_body_clasp_1', 'nt_body_nuzzle_2'):
            self.assertIn('needs', self.by[sid]['scene'], sid)
            self.assertFalse([u for u in self.un if u['id'] == sid and '補充規則 6' in u['reason']], sid)

    def test_positions_resolve_to_converted_skills(self):
        c = items.Ctx()
        items.position_rows(c)
        for p in c.out['position']:
            if p.get('unlocked_by'):
                self.assertIn(p['unlocked_by'], self.by, p['id'])
        for e in self.r['entries']:
            for pid in e.get('scene', {}).get('positions', []):
                self.assertIn(pid, {p['id'] for p in c.out['position']}, e['id'])

    def test_every_section_12_link_extra_is_used(self):
        d = json.load(open(os.path.join(IMPORT, 'dict', 'night_skill_scenes.json'), encoding='utf-8'))
        self.assertEqual(len(d['link_extras']), 13)   # 11 + 抱緊、蹭蹭（M7-skill-mech-a 的 needs）
        names = {e['name'] for e in self.r['entries']} | {u['text'] for u in self.un if u['class'] == 'engine-gap'}
        for nm in d['link_extras']:
            self.assertIn(nm, names)


class LearnConditions(unittest.TestCase):
    """IMP-28 IN8：學習條件 requires 與體悟。"""

    @classmethod
    def setUpClass(cls):
        cls.r = ns.convert()
        cls.by = {e['id']: e for e in cls.r['entries']}
        cls.rows = ns._rows()

    def test_clauses(self):
        q = lambda c: ns.requires_of(c)[0]  # noqa: E731
        self.assertIsNone(q('—'))
        self.assertEqual(q('耐受 20'), {'bridge': {'tolerance_min': 20}})
        self.assertEqual(q('馴化 60 以下；對象 3 人'), {'bridge': {'docility_max': 60}, 'experience': {'partners': 3}})
        self.assertEqual(q('慾求 30'), {'bridge': {'craving_min': 30}})
        self.assertEqual(q('敏感度 50'), {'bridge': {'sensitivity_min': 50}})
        self.assertEqual(q('對象 10 人，其中有三種以上不同的身體'), {'experience': {'partners': 10, 'bodies': 3}})
        self.assertEqual(q('性經歷裡有「最喜歡的人」'), {'experience': {'favorite': True}})
        self.assertEqual(q('性經歷裡有身體和外表的性別不同的對象'), {'experience': {'look_mismatch': True}})
        self.assertEqual(q('豔名在任一區 20 以上')['conditions'][0], {'kind': 'fame', 'key': 'any', 'min': 20, 'text': '豔名在任一區 20 以上'})
        self.assertEqual(q('穿著女僕風格')['conditions'][0]['tag'], 'maid')
        self.assertEqual(q('意志 12 以上')['conditions'][0], {'kind': 'attr', 'attr': 'resolve', 'min': 12, 'text': '意志 12 以上'})
        any_ = q('體格 12 以上，或有手臂義體')['conditions'][0]
        self.assertEqual((any_['kind'], [x['kind'] for x in any_['of']]), ('any', ['attr', 'cyber']))
        self.assertEqual(ns.requires_of('自己的體型是豐滿')[1], [])   # T2：不再是 assumption
        self.assertEqual(q('自己的體型是豐滿')['conditions'][0], {'kind': 'look', 'field': 'build', 'value': '豐滿', 'text': '自己的體型是豐滿'})
        self.assertEqual(q('身上裝著三件以上的義體（橋也算一件）')['conditions'][0]['min'], 3)   # T3
        h = q('要帶著一件束具（帶 `bondage_gear` 標籤的道具：ITEMS 7.3 節一的十二件、7.2 節的同步環）')['conditions'][0]   # T4
        self.assertEqual((h['kind'], h['tag']), ('has_item', 'bondage_gear'))
        self.assertEqual(q('身上帶著一件帶 `magical_girl` 標籤的道具（閃亮亮）')['conditions'][0]['tag'], 'magical_girl')
        v = q('穿著虛擬主播風格，或在內海戴著虛擬主播風格的 SKIN')['conditions'][0]   # T5
        self.assertEqual([(x['kind'], x['tag']) for x in v['of']], [('style', 'vtuber'), ('skin_style', 'vtuber')])
        self.assertEqual(q('有變形類的改造（設計圖 tags 有 `morph`），或在內海用化身')['conditions'][0]['of'][0], {'kind': 'cyber', 'tag': 'morph', 'text': '有變形類的改造（設計圖 tags 有 `morph`）'})   # T6

    def test_learn_half_only_and_use_half_is_residual(self):
        req, notes, bad = ns.requires_of('學：自己有獸化改造；用：自己或對方有（對方那一半看對象）')
        self.assertEqual(req['conditions'][0]['kind'], 'beast')
        self.assertEqual([n[0] for n in notes], ['residual'])
        self.assertEqual(bad, [])
        req, notes, _ = ns.requires_of('對方最喜歡的人不是你，或對方是契約人（用的時候看對象）')
        self.assertIsNone(req)
        self.assertEqual(notes[0][0], 'residual')

    def test_unwritable_branches_are_noted_not_guessed(self):
        req, notes, _ = ns.requires_of('自己有觸手類的義體（設計圖 tags 有 `tentacle`）、內海化身多出的觸手，或觸手道具')
        self.assertEqual([x['kind'] for x in req['conditions'][0]['of']], ['cyber', 'avatar', 'has_item'])
        self.assertEqual(notes, [])
        req, notes, _ = ns.requires_of('要帶著一件束具（帶 `no_such_tag` 標籤的道具）')   # 標籤不在名單：不猜
        self.assertIsNone(req)
        self.assertEqual(notes[0][0], 'no-key')
        req, notes, _ = ns.requires_of('背包裡另外帶著一件服裝')   # M7-skill-mech-a：條件 has_outfit min 2（MA10）
        self.assertEqual([c['kind'] for c in req['conditions']], ['has_outfit'])
        self.assertEqual(notes, [])
        self.assertEqual(ns.requires_of('一句沒見過的話')[2], ['一句沒見過的話'])

    def test_every_row_parses_and_requires_land_on_entries(self):
        for nm, r in self.rows.items():
            _, _, bad = ns.requires_of(r['cells']['學習條件'])
            self.assertEqual(bad, [], nm)
        self.assertEqual(sum(1 for e in self.r['entries'] if 'requires' in e), 43)   # 換成你喜歡的多了 has_outfit
        self.assertEqual(self.by['nt_rel_leash_3']['requires'], {'bridge': {'docility_max': 60}, 'experience': {'partners': 3}})
        self.assertEqual(self.by['nt_common_sandwich_4']['requires'], {'experience': {'partners': 3}})   # 體位技能也帶
        self.assertNotIn('requires', self.by['nt_rel_cutin_5'])
        self.assertEqual(self.by['nt_costume_your_style_4']['requires']['conditions'][0]['kind'], 'has_outfit')   # M7-skill-mech-a MA10

    def test_insight_headings_match_engine_default_so_nothing_is_written(self):
        for nm, r in self.rows.items():
            self.assertEqual(r['insight'], r['tier'] * ns.DEFAULT_INSIGHT_PER_TIER, nm)
        self.assertFalse(any('insight' in e for e in self.r['entries']))

    def test_imp29_counts(self):
        # IMP-29：設計書改成引擎的詞之後：64 筆、requires 42、assumption 0；M7-skill-mech-a 之後換成你喜歡的也寫得出（has_outfit），no-key 0
        self.assertEqual(len(self.r['entries']), 64)
        self.assertEqual(sum(1 for e in self.r['entries'] if 'requires' in e), 43)
        self.assertEqual([u for u in self.r['unresolved'] if u['class'] == 'assumption'], [])
        self.assertEqual([u['id'] for u in self.r['unresolved'] if u['class'] == 'no-key'], [])

    def test_no_hold_from_requires(self):
        self.assertEqual([u for u in self.r['unresolved'] if u['hold']], [])


class Extension(unittest.TestCase):
    """IMP-28 IN9：「延伸」表十列。0kq-XB（使用者 2026-12-18）把原本寫不出的六列改成現有的衍生數值或修正近似的效果，十列都寫得出。"""

    @classmethod
    def setUpClass(cls):
        cls.r = ns.convert()
        cls.by = {e['id']: e for e in cls.r['entries']}
        cls.ext = ns._extension_rows()
        cls.d = json.load(open(os.path.join(IMPORT, 'dict', 'night_skill_scenes.json'), encoding='utf-8'))

    def test_ten_rows_each_in_exactly_one_place(self):
        self.assertEqual(sorted(self.ext), sorted(['說悄悄話', '抱進懷裡', '牽著走', '咬牙忍住', '對著鏡頭笑', '整夜開麥', '開震動', '只看這裡', '今晚的客人', '要看好喔']))
        for nm in self.ext:
            self.assertEqual((nm in self.d['outside']) + (nm in self.d['outside_gaps']), 1, nm)

    def test_whisper_outside_is_daily_scene_end_and_matches_table(self):
        o = self.by['nt_whisper']['outside']
        self.assertEqual((o['cap'], o['kind']), (self.ext['說悄悄話']['cap'], 'daily'))
        self.assertEqual(o['daily']['on'], 'scene_end')
        self.assertEqual(o['daily']['fit_min'], 60)
        self.assertEqual(o['cells'], 1)   # T9：延伸表份量欄開頭的「1 格」
        self.assertEqual([e['id'] for e in self.r['entries'] if 'outside' in e], ['nt_whisper', 'nt_common_embrace_5', 'nt_rel_leash_3', 'nt_grit', 'nt_camera', 'nt_mic', 'nt_vibe', 'nt_focus', 'nt_costume_tonight_guest_3', 'nt_costume_watch_closely_5'])   # M7-skill-mech-a 加了三列；0kq-XB 再加六列

    def test_gaps_are_listed_with_reason_and_do_not_hold(self):
        gaps = [u for u in self.r['unresolved'] if u['text'].startswith('延伸：')]
        self.assertEqual(len(gaps), 0)   # 0kq-XB：六列改成現有的效果近似，咬牙忍住只剩勸降那半（蠱惑半句從文件刪掉），沒有缺口了（outside_gaps 是空的）
        self.assertEqual(self.d['outside_gaps'], {})
        for u in gaps:
            self.assertEqual((u['class'], u['hold']), ('engine-gap', False))
            self.assertIn(u['id'], self.by)

    def test_stale_or_wrong_kind_is_caught(self):
        self.assertEqual(ns.KIND_OF_EXT['日常'], 'daily')
        self.assertEqual(self.ext['說悄悄話']['kind'], '日常')


if __name__ == '__main__':
    unittest.main()
