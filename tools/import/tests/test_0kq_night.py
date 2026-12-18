"""0kq-N：夜課共鳴 25 句（night_resonance.py）與「深」欄補資料（night_skills.py 的 deep 欄位）。

全部讀真的 docs/content/NIGHT_LESSONS.md 與 dict（轉換器的輸入就是它們）。
"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import build_all  # noqa: E402
import night_resonance as nr  # noqa: E402
import night_skills as ns  # noqa: E402
from lib import schema  # noqa: E402

MARK = '（未生效）'
BRANCHES = ('common', 'relation', 'sense', 'body', 'costume')
# 近似的共鳴（dict 的 note）
APPROX = {'nr_common_3', 'nr_relation_2', 'nr_relation_3', 'nr_relation_4', 'nr_sense_1', 'nr_body_1', 'nr_body_4'}


class Resonance(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = nr.convert()
        cls.by_id = {e['id']: e for e in cls.r['entries']}

    def test_twenty_five_entries_five_per_branch_nothing_held(self):
        self.assertEqual(len(self.r['entries']), 25)
        for b in BRANCHES:
            self.assertEqual(sorted(e['tier'] for e in self.r['entries'] if e['branch'] == b), [1, 2, 3, 4, 5], b)
        self.assertEqual([u for u in self.r['unresolved'] if u['hold']], [])
        for e in self.r['entries']:
            self.assertEqual(e['id'], f'nr_{e["branch"]}_{e["tier"]}')
            self.assertEqual(schema.check_entry(schema.load_schema('night_resonance'), e), [], e['id'])
            self.assertIn(e['id'], self.r['src'])

    def test_desc_is_the_doc_sentence_without_mark_or_design_reference(self):
        rows = nr._rows()
        for e in self.r['entries']:
            self.assertNotIn(MARK, e['desc'])
            self.assertNotRegex(e['desc'], r'[A-Z_]{4,} \d')
            self.assertEqual(e['desc'].replace('（脫下或換上一件衣服）', '').replace('（脫下或換上一件衣服，LEWD_SYSTEM 3.5）', ''), rows[(e['branch'], e['tier'])]['text'].replace('（脫下或換上一件衣服，LEWD_SYSTEM 3.5）', ''))

    def test_approximations_are_recorded_as_residual_not_hold(self):
        got = {u['id'] for u in self.r['unresolved'] if u['class'] == 'residual'}
        self.assertEqual(got, APPROX)

    def test_key_values(self):
        s = {k: v['scene'] for k, v in self.by_id.items()}
        self.assertEqual(s['nr_common_3'], {'rules': {'climax_init_self': 5}})   # 預設 −15，加 5 是 −10
        self.assertEqual(s['nr_body_2'], {'load_cap': 4})
        self.assertEqual(s['nr_body_4'], {'rules': {'glow_bonus': 0.05}})          # 預設 0.1，加 0.05 是 15%
        self.assertEqual(s['nr_relation_2']['per_round'][0]['tag'], 'tg_bind')     # 引擎預設比對中文「束縛」，資料明寫標籤 id
        self.assertEqual(s['nr_relation_5'], {'once': {'kind': 'set_init', 'values': [70, 30]}})
        self.assertEqual(s['nr_costume_5'], {'once': {'kind': 'fit_floor', 'value': 50}})

    def test_drift_between_doc_and_dict_holds_the_entry(self):
        d = json.load(open(os.path.join(IMPORT, 'dict', 'night_resonance.json'), encoding='utf-8'))
        real = nr._rows
        try:
            nr._rows = lambda: {**real(), ('sense', 2): {'text': '改過的效果句', 'line': 1}}
            r = nr.convert()
        finally:
            nr._rows = real
        self.assertEqual(len(r['entries']), 24)
        self.assertEqual([u['id'] for u in r['unresolved'] if u['hold']], ['nr_sense_2'])
        self.assertEqual(len(d['entries']), 25)

    def test_doc_marks_are_gone_from_the_resonance_tables(self):
        text = open(os.path.join(ns.ROOT, nr.DOC), encoding='utf-8').read()
        for line in text.split('\n'):
            if re.match(r'^\| \d \| .+ \| 1 格 \|$', line):
                self.assertNotIn(MARK, line)

    def test_build_all_runs_it_and_the_pack_gets_the_kind(self):
        self.assertIn('night_resonance.py', [s for s, _ in build_all.STEPS])
        self.assertIn('night_resonance', build_all.schema_kinds())


class Deep(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = ns.convert()
        cls.by_id = {e['id']: e for e in cls.r['entries']}
        cls.d = json.load(open(os.path.join(IMPORT, 'dict', 'night_skill_scenes.json'), encoding='utf-8'))
        cls.rows = ns._rows()

    def test_twenty_one_more_skills_have_deep_now_forty_four(self):
        self.assertEqual(sum(1 for e in self.r['entries'] if 'deep' in e), 44)   # 0kq-XB 再加五個：一手一個、落款、纏身（連接，走 parse_deep）、多長一個、都可以（dict.deep）
        self.assertEqual(len([k for k in self.d['deep'] if k != '_note']), 22)   # 非連接 22 個（另一個是連接的留個手印，走 parse_deep）
        self.assertEqual(self.by_id['nt_rel_handprint_3']['deep'], {'on_use': {'fit': 7}})   # 原本 4，有「痛」再 +3；沒有「痛」的 −6 是 fit_if，不受影響
        self.assertIn('fit_if', self.by_id['nt_rel_handprint_3']['scene']['on_use'])

    def test_deep_scene_is_the_scene_with_only_the_patched_values_changed(self):
        for nm, dp in self.d['deep'].items():
            if nm == '_note':
                continue
            e = self.by_id[self.rows[nm]['id']]
            self.assertEqual(e['deep']['scene']['use'] if 'use' in e['scene'] else None, e['scene'].get('use'), nm)
            want, why = ns._patch_scene(e['scene'], dp['patches'])
            self.assertEqual(why, '')
            self.assertEqual(e['deep']['scene'], want, nm)
            self.assertNotEqual(e['deep']['scene'], e['scene'], nm)

    def test_some_values(self):
        g = lambda nm: self.by_id[self.rows[nm]['id']]
        self.assertEqual(g('這次算我的')['deep']['scene']['opening']['fit'], 9)
        self.assertEqual(g('不准停')['deep']['scene']['effect']['their_load'], '2d6')
        self.assertEqual(g('咬牙忍住')['deep']['scene']['on'][0]['effect']['my_load'], '-3')
        self.assertEqual(g('媚香')['deep']['scene']['effect']['fx'][0]['rounds'], 5)
        self.assertEqual([f['rounds'] for f in g('照那本來演')['deep']['scene']['effect']['fx']], [6, 6])
        self.assertEqual(g('變身')['deep']['scene']['effect']['my_load'], ['-3d6', '-1d3'])
        self.assertEqual(g('立正')['deep']['scene']['effect']['fx'][0]['uses'], 2)
        self.assertEqual(g('換成你喜歡的')['deep']['scene']['ap'], 0)

    def test_approximations_and_gaps_are_recorded_not_hold(self):
        res = {u['id'] for u in self.r['unresolved'] if u['class'] == 'residual' and u['reason'].startswith('深') and '近似' in u['reason']}
        self.assertEqual(res, {'nt_mic', 'nt_costume_this_voice_5', 'nt_costume_your_style_4', 'nt_grow', 'nt_anything'})
        # 0kq-XB：做不到的 10 個把文件的「深」那一格清成「—」，不再是缺口
        gap = {u['id'] for u in self.r['unresolved'] if u['class'] == 'engine-gap' and u['reason'].startswith('深：')}
        self.assertEqual(gap, set())
        self.assertEqual([u for u in self.r['unresolved'] if u['hold']], [])
        for sid in ('nt_rel_lap_1', 'nt_rel_bind_2', 'nt_sense_69_2', 'nt_sense_wall_4', 'nt_outfit'):   # 體位與沒掛標籤的：深格清成「—」，沒有 deep
            self.assertNotIn('deep', self.by_id[sid], sid)
        # 可以寫的小幅度加成（使用者 2026-12-18：深欄能用現有格式給一點加成的就給）
        self.assertEqual(self.by_id['nt_rel_each_hand_4']['deep'], {'link': {'fit': 2}})
        self.assertEqual(self.by_id['nt_rel_mark_4']['deep'], {'on_use': {'fit': 8}})
        self.assertEqual(self.by_id['nt_sense_entangle_3']['deep'], {'link': {'their_load': '1d6'}})
        self.assertEqual(self.by_id['nt_grow']['deep']['scene']['effect'], {'extra_part': 'tail', 'circle_fit': 3})
        self.assertEqual(self.by_id['nt_anything']['deep']['scene']['effect'], {'any_part': True, 'circle_fit': 12})

    def test_link_skills_whose_deep_cannot_be_written_stay_residual(self):
        stuck = {u['id'] for u in self.r['unresolved'] if u['class'] == 'residual' and u['reason'].startswith('深：「')}
        self.assertEqual(stuck, set())   # 0kq-XB：三個連接技能的「深」格清成「—」，不再留 residual

    def test_every_deep_cell_is_accounted_for(self):
        """「深」欄不空的每個技能：有 deep、在 deep_gaps、或是記了 residual（連接的缺口）。"""
        gaps = {k for k in self.d['deep_gaps'] if k != '_note'}
        left = {u['id'] for u in self.r['unresolved'] if u['class'] == 'residual' and u['reason'].startswith('深：')}
        for nm, r in self.rows.items():
            if r['cells'].get('深', '') in ('', '—'):
                continue
            e = self.by_id[r['id']]
            self.assertTrue('deep' in e or nm in gaps or r['id'] in left, nm)

    def test_patch_guards(self):
        scene = {'opening': {'fit': 6}}
        self.assertIsNone(ns._patch_scene(scene, [{'path': 'opening/fit', 'was': 5, 'now': 9}])[0])   # 原本不是 5：scene 改了
        self.assertIsNone(ns._patch_scene(scene, [{'path': 'opening/fit', 'now': 9}])[0])               # 沒寫 was 是新加，原本有就不行
        self.assertIsNone(ns._patch_scene(scene, [{'path': 'rules/x', 'was': 1, 'now': 2}])[0])          # 有 was 的路徑要存在
        ok, _ = ns._patch_scene(scene, [{'path': 'rules/talk_fit.critical', 'now': 3}])
        self.assertEqual(ok, {'opening': {'fit': 6}, 'rules': {'talk_fit.critical': 3}})
        self.assertEqual(scene, {'opening': {'fit': 6}})   # 不改輸入

    def test_doc_marks_are_gone_and_unwritable_cells_are_cleared(self):
        text = open(os.path.join(ns.ROOT, ns.DOC), encoding='utf-8').read()
        cleared = {'膝上', '綁縛', '69', '靠牆', '看我穿這樣'}   # 0kq-XB：真的做不到的 5 個把那一格清成「—」（其餘 5 個改成小幅度的加成）
        lines = text.split('\n')
        for nm, r in self.rows.items():
            n = int(r['line'])
            line = lines[n - 1]
            header = next(lines[i] for i in range(n - 1, 0, -1) if lines[i].startswith('| 技能 |'))
            names = [c.strip() for c in header.strip().strip('|').split('|')]
            if '深' not in names:   # 共通分支沒有「深」欄
                continue
            cells = [c.strip() for c in line.strip().strip('|').split('|')]
            deep = cells[names.index('深')]
            self.assertNotIn(MARK, deep, nm)   # 已處理完的句子不再留標記
            if nm in cleared:
                self.assertEqual(deep, '—', nm)


if __name__ == '__main__':
    unittest.main()
