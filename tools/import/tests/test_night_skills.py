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
        self.assertEqual(ns.parts_of('手 → 後、胸、腿足'), (['hand_l', 'hand_r'], ['back', 'chest', 'legs'], {}))
        my, th, info = ns.parts_of('左手、右手 → 兩個不同對象的胸、前、加裝')
        self.assertEqual((my, th, info), (['hand_l', 'hand_r'], ['chest', 'front', 'addon'], {'two_targets': True}))
        self.assertEqual(ns.parts_of('口、手、前、後 → 由對方指定')[1], 'by_target')
        self.assertEqual(ns.parts_of('口、尾 → 後、胸、腿足、尾')[0], ['mouth', 'tail'])
        self.assertEqual(ns.parts_of('觸手 → 對方任兩個部位')[0], ['tentacle_1'])
        self.assertEqual(ns.parts_of('觸手 → 對方任兩個部位')[1], ns.ALL_PARTS)
        self.assertTrue(ns.parts_of('手 → 前、胸、後、對方的義體部位')[2]['cyber'])
        self.assertIsNone(ns.parts_of('自己的兩個部位（前、加裝、手、口） → 對方的前與加裝，或前與後')[0])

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
        # 64 筆：10 筆開放體位的技能、30 筆非連接、24 筆連接；連接裡 10 筆兩種骰相加（引擎只收一顆）與 1 筆規格寫得出而欄位表沒有鍵的不轉
        self.assertEqual(len(self.r['entries']), 53)
        holds = [u for u in self.un if u['hold']]
        self.assertEqual(sorted(u['class'] for u in holds), ['engine-gap'] * 10 + ['no-key'])
        self.assertEqual({u['id'] for u in holds if u['class'] == 'no-key'}, {'nt_body_both_ways_4'})
        self.assertEqual(len(self.r['entries']) + len(holds), 64)

    def test_all_pass_schema_and_have_source(self):
        table = schema.load_schema('night_skill')
        for e in self.r['entries']:
            self.assertEqual(schema.check_entry(table, e), [], e['id'])
            self.assertIn(e['id'], self.r['src'])
            self.assertIn(e['branch'], BRANCHES)
            self.assertIn(ns.DOC, self.r['src'][e['id']]['doc'])

    def test_every_converted_link_has_parts_and_no_use_key(self):
        links = [e for e in self.r['entries'] if 'scene' in e and 'use' not in e['scene']]
        self.assertEqual(len(links), 13)
        for e in links:
            s = e['scene']
            self.assertIn('my_part', s)
            self.assertIn('their_part', s)
            self.assertIn(s['solo'], ('ok', 'audience', 'no'))

    def test_no_compound_dice_in_default_output(self):
        for e in self.r['entries']:
            self.assertFalse(ns.has_compound(e.get('scene', {})), e['id'])
            self.assertFalse(ns.has_compound(e.get('deep', {})), e['id'])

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
        self.assertIs(t['double'], True)
        self.assertEqual(t['my_part'], ['tentacle_1'])
        self.assertEqual(t['link'], {'their_load': '1d3'})

    def test_dice_array_mode_holds_only_what_has_no_key(self):
        d = ns.convert(dice_array=True)
        self.assertEqual(len(d['entries']), 63)
        self.assertEqual([u['class'] for u in d['unresolved'] if u['hold']], ['no-key'])
        for e in d['entries']:
            self.assertEqual(schema.check_entry(schema.load_schema('night_skill'), e), [], e['id'])

    def test_residuals_are_listed_not_swallowed(self):
        res = {(u['id'], u['class']) for u in self.un}
        self.assertIn(('nt_rel_mark_4', 'residual'), res)          # 深：開場契合改成 +8，deep 沒有這個鍵
        self.assertIn(('nt_body_cold_hand_2', 'residual'), res)    # 對方的義體部位沒有固定 id
        self.assertIn(('nt_common_trace_1', 'residual'), res)      # 體位欄是描述
        self.assertIn(('nt_rel_handprint_3', 'residual'), res)     # 深：對方有痛時契合再 +3（要條件）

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
        self.assertEqual(len(d['link_extras']), 11)
        names = {e['name'] for e in self.r['entries']} | {u['text'] for u in self.un if u['class'] == 'engine-gap'}
        for nm in d['link_extras']:
            self.assertIn(nm, names)


if __name__ == '__main__':
    unittest.main()
