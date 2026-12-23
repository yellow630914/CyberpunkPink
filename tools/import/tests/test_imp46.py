"""IMP-46：BOND_QUESTS 剩下的 22 條線（os_ 17、ex_ 3、vl_ 2）進包；Q5 的相遇旗標；Q-D 的退化轉換。

規格：BOND_QUESTS 1.8、第 7～9 節；DATA 14.4；AUDIT-quests Q11；dev/work/IMP-46.md。
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import quests  # noqa: E402
from lib.ev_clauses import build_rules  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.q_lang import Cx, parse_requires  # noqa: E402
from lib.q_place import Places  # noqa: E402

OUT = os.path.join(IMPORT, 'out')
NAMES = Names()
RULES = build_rules(NAMES)

OS = ['ayame', 'tachibana', 'hikaru', 'touka', 'kate', 'shimo', 'selin', 'baiwei', 'greta', 'echo', 'kajiwara',
      'runa', 'odette', 'akani', 'sumire', 'jess', 'carmen']


def _by_id(entries):
    return {e['id']: e for e in entries}


class Base(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = quests.convert()
        cls.q = _by_id(cls.r['entries'])


class TestNewLines(Base):
    def test_prefix_counts(self):
        ids = list(self.q)
        got_os = [i for i in ids if i.startswith('os_')]
        got_ex = [i for i in ids if i.startswith('ex_')]
        got_vl = [i for i in ids if i.startswith('vl_')]
        self.assertEqual((len(got_os), len(got_ex), len(got_vl)), (17, 3, 2))
        self.assertEqual(sorted(got_os), sorted('os_' + n for n in OS))
        self.assertEqual(sorted(got_ex), ['ex_kajiwara', 'ex_kate', 'ex_saku'])
        self.assertEqual(sorted(got_vl), ['vl_ezekiel', 'vl_moretti'])

    def test_no_bond_hold(self):
        held = [h['id'] for h in self.r['held'] if h['id'].startswith(('bq_', 'nb_', 'os_', 'ex_', 'vl_'))]
        self.assertEqual(held, [])

    def test_line_ids_follow_prefix(self):
        for i, e in self.q.items():
            if i.startswith(('os_', 'ex_', 'vl_')):
                self.assertEqual(e['line'], 'bond', i)
                for n in e['nodes']:
                    self.assertTrue(n['id'].startswith(i + '_'), n['id'])

    def test_os_scenes_are_mutual_and_ex_are_trade(self):
        for i, e in self.q.items():
            if not i.startswith(('os_', 'ex_')):
                continue
            want = 'mutual' if i.startswith('os_') else 'trade'
            scenes = [o['adult_scene'] for n in e['nodes'] for o in n.get('options', []) if 'adult_scene' in o]
            self.assertTrue(scenes, i)
            for s in scenes:
                self.assertEqual(s['nature'], want, i)
                self.assertEqual(s['gate'], 'ai', i)
                self.assertEqual(s['goal'], 'none', i)

    def test_at_most_one_scene_per_path(self):
        for i, e in self.q.items():
            if not i.startswith(('os_', 'ex_', 'vl_')):
                continue
            for n in e['nodes']:
                if 'adult_scene' in n:
                    self.assertFalse(any('adult_scene' in o for o in n.get('options', [])), n['id'])

    def test_os_hikaru_is_one_place(self):
        # 0mf（V-C7 C7-032）：原本分別墅區與劇場通兩處，天羽光兩處都不去；改成劇場通一個任務點
        nodes = self.q['os_hikaru']['nodes']
        self.assertEqual([n['id'] for n in nodes], ['os_hikaru_1'])
        self.assertEqual(nodes[0]['at']['block'], 'b_sakuramachi_theater')

    def test_vl_start_is_event_and_forced(self):
        for i in ('vl_ezekiel', 'vl_moretti'):
            e = self.q[i]
            self.assertEqual(e['start']['kind'], 'event')
            self.assertIn('pc_unwilling', e['tags'])
            scenes = [o['adult_scene'] for n in e['nodes'] for o in n.get('options', []) if 'adult_scene' in o]
            self.assertTrue(scenes)
            for s in scenes:
                self.assertEqual((s['nature'], s['role']), ('forced', 'bound'))
        self.assertEqual(self.q['vl_ezekiel']['start']['requires']['favor']['blackspring'], {'max': 40})

    def test_vl_ezekiel_site_floor(self):
        at = self.q['vl_ezekiel']['nodes'][0]['at']
        self.assertEqual(at, {'where': 'site', 'site': 'st_platform', 'floor': 2})

    def test_vl_moretti_formula_is_content_gated(self):
        n = next(x for x in self.q['vl_moretti']['nodes'] if x['id'] == 'vl_moretti_2b')
        drink = next(o for o in n['options'] if o['label'] == '喝完整瓶')
        self.assertEqual(drink['tags'], ['tendency:性別流動'])
        self.assertEqual(drink['success']['effects'][0]['kind'], 'body_step')
        stay = next(o for o in n['options'] if o['label'] == '多住一晚')
        self.assertEqual(stay['requires']['all'][0]['of'], {'kind': 'content_on', 'tag': 'tendency:性別流動'})

    def test_every_line_can_complete(self):
        for i, e in self.q.items():
            if not i.startswith(('os_', 'ex_', 'vl_')):
                continue
            s = json.dumps(e, ensure_ascii=False)
            self.assertIn('"complete"', s, i)

    def test_ex_kajiwara_keeps_done_guard(self):
        req = self.q['ex_kajiwara']['start']['requires']
        self.assertIn('os_kajiwara_done', req['flags_none'])
        # IMP-47：任一旗標（fc_police_end_dirty 或戰敗事件 df_police_cell 立的 df:detained）
        self.assertEqual([c['key'] for c in req['all'][0]['of']], ['story:fc_police_end_dirty', 'df:detained'])

    def test_option_text_has_no_bold_marks(self):
        for i, e in self.q.items():
            for n in e['nodes']:
                for o in n.get('options', []):
                    self.assertNotIn('**', o['label'], i)
                    self.assertNotIn('**', json.dumps(o, ensure_ascii=False), i)


class TestQ5Flags(Base):
    def test_events_set_meet_flags_in_both_branches(self):
        p = os.path.join(OUT, 'event.json')
        if not os.path.exists(p):
            self.skipTest('event.json 還沒產生')
        ev = _by_id(json.load(open(p, encoding='utf-8')))
        for eid, key in (('ev_ad_bond_haruka', 'bond:haruka_met'), ('ev_ad_bond_k', 'bond:k_met')):
            for o in ev[eid]['options']:
                outs = o['outcomes']
                for br in ('success', 'fail'):
                    self.assertTrue(any(x.get('kind') == 'flag' and x.get('key') == key for x in outs[br]), (eid, o['id'], br))

    def test_quests_read_meet_flags(self):
        for q, key in (('bq_haruka', 'bond:haruka_met'), ('bq_k', 'bond:k_met')):
            s = json.dumps(self.q[q]['start'], ensure_ascii=False)
            self.assertIn(key, s, q)


class TestDefeatHooks(unittest.TestCase):
    def test_start_quest_hooks_exist_and_point_at_real_quests(self):
        p = os.path.join(OUT, 'defeat_event.json')
        q = os.path.join(OUT, 'quest.json')
        if not (os.path.exists(p) and os.path.exists(q)):
            self.skipTest('out/ 還沒產生')
        ids = {e['id'] for e in json.load(open(q, encoding='utf-8'))}
        hooks = {}
        for e in json.load(open(p, encoding='utf-8')):
            s = json.dumps(e, ensure_ascii=False)
            for k in ('vl_moretti', 'vl_ezekiel'):
                if '"start_quest", "quest": "%s"' % k in s:
                    hooks[e['id']] = k
        self.assertEqual(hooks, {'df_lab_sanatorium': 'vl_moretti', 'df_farm_platform': 'vl_ezekiel'})
        for k in hooks.values():
            self.assertIn(k, ids)


class TestQD(Base):
    def test_node_level_secondary_tags_are_gone(self):
        # 規則①：任務點不標次要題材；只有改地點拆出來的那一點（它本來就只在標籤開著時才走）帶標籤
        for i, e in self.q.items():
            if not i.startswith('bq_'):
                continue
            for n in e['nodes']:
                if n.get('tags'):
                    self.assertTrue(n['id'][-1] == 'a' and any(c.get('kind') == 'content_on' for c in n['requires'].get('all', [])), n['id'])

    def test_five_splits_mugi_and_mara(self):
        for line in ('bq_mugi', 'bq_mara'):
            a = next(n for n in self.q[line]['nodes'] if n['id'] == line + '_2a')
            b = next(n for n in self.q[line]['nodes'] if n['id'] == line + '_2b')
            on = {'kind': 'content_on', 'tag': 'tendency:野外'}
            self.assertIn(on, a['requires']['all'])
            self.assertIn({'kind': 'not', 'of': on}, b['requires']['all'])
            self.assertEqual(a['tags'], ['tendency:野外'])
            self.assertNotIn('tags', b)
        # 地點不同才拆成兩個街區（小麥）；瑪拉同一個街區
        ma = {n['id']: n['at']['block'] for n in self.q['bq_mugi']['nodes'] if n['id'].startswith('bq_mugi_2')}
        self.assertNotEqual(ma['bq_mugi_2a'], ma['bq_mugi_2b'])

    def test_four_alternatives_use_not_content_on(self):
        want = {
            ('bq_nana', 'bq_nana_3a'): '支配',
            ('bq_yuzu', 'bq_yuzu_3a'): '歡場',
            ('bq_mara', 'bq_mara_3'): '群與融合',
        }
        for (line, nid), tag in want.items():
            n = next(x for x in self.q[line]['nodes'] if x['id'] == nid)
            alts = [o for o in n['options'] if o.get('requires', {}).get('all')]
            self.assertEqual(len(alts), 1, nid)
            self.assertEqual(alts[0]['requires']['all'][0]['of']['tag'], 'tendency:' + tag)
            self.assertTrue(2 <= len(n['options']) <= 4)
            tagged = [o for o in n['options'] if 'tendency:' + tag in (o.get('tags') or [])]
            self.assertTrue(tagged, nid)

    def test_mara_alternative_keeps_scene_and_end_flag(self):
        n = next(x for x in self.q['bq_mara']['nodes'] if x['id'] == 'bq_mara_3')
        alt = next(o for o in n['options'] if o.get('requires'))
        self.assertIn('adult_scene', alt)
        self.assertEqual(alt['adult_scene']['circles'], [['$pc', 'npc_mara']])
        self.assertIn('bq_mara_end_two', alt['success']['set_flags'])

    def test_akari_mouth_options_are_tagged(self):
        n = next(x for x in self.q['bq_akari']['nodes'] if x['id'] == 'bq_akari_3')
        tagged = [o['label'] for o in n['options'] if 'tendency:口與吞嚥' in (o.get('tags') or [])]
        self.assertEqual(len(tagged), 3)
        self.assertEqual(len(n['options']), 4)

    def test_leftover_degrade_notes_are_listed(self):
        left = [u for u in self.r['unresolved'] if u['class'] == 'q11-degrade']
        # 50 條註記裡轉成節點拆分、替代選項或選項標籤的 10 條不再出現；其餘照舊留在任務點文字（理由寫在 dev/work/IMP-46.md）
        self.assertEqual(len(left), 40)
        gone = ('bq_nana', 'bq_yuzu', 'bq_mugi', 'bq_sanmao', 'bq_min', 'bq_dandelion', 'bq_suzuran', 'bq_camilla')
        self.assertFalse([u for u in left if u['id'] in gone])
        self.assertEqual(len([u for u in left if u['id'] == 'bq_mara']), 0)

    def test_second_option_fallbacks_hide_the_revealing_option(self):
        want = {
            ('bq_sanmao', 'bq_sanmao_3'): ['tendency:群與融合'],
            ('bq_min', 'bq_min_3'): ['tendency:窺視'],
            ('bq_dandelion', 'bq_dandelion_3'): ['tendency:角色扮演'],
            ('bq_camilla', 'bq_camilla_3'): ['tendency:藥'],
        }
        for (line, nid), tags in want.items():
            n = next((x for x in self.q[line]['nodes'] if x['id'].startswith(nid)), None)
            self.assertIsNotNone(n, nid)
            tagged = [o for o in n['options'] if o.get('tags') == tags]
            self.assertEqual(len(tagged), 1, nid)
            self.assertGreaterEqual(len(n['options']) - len(tagged), 2, nid)
        n = next(x for x in self.q['bq_suzuran']['nodes'] if x['id'].startswith('bq_suzuran_4'))
        self.assertEqual(len([o for o in n['options'] if o.get('tags') == ['tendency:性別流動']]), 2)


class TestHelpers(unittest.TestCase):
    def test_favor_at_most(self):
        c = Cx(NAMES, RULES, npc=None, prefix='vl_x')
        c.line_id = 'vl_x'
        req, ps = parse_requires('黑泉好感 ≤ 40', c)
        self.assertEqual(ps, [])
        self.assertEqual(req['favor'], {'blackspring': {'max': 40}})

    def test_site_at(self):
        self.assertEqual(quests._site_at('外海平台（俱樂部層）'), {'where': 'site', 'site': 'st_platform', 'floor': 2})
        self.assertEqual(quests._site_at('外海平台'), {'where': 'site', 'site': 'st_platform'})
        self.assertIsNone(quests._site_at('不存在的地方'))

    def test_short_scene_defaults(self):
        s = quests._short_scene('`adult_scene`：mutual、guest、`start_position` 靠牆（她把主角壓在牆上）。', 'ayame', True)
        self.assertIn('when=success', s)
        self.assertIn('circles=[[$pc,ayame]]', s)
        self.assertIn('nature=mutual', s)
        self.assertIn('role=guest', s)
        s2 = quests._short_scene('`adult_scene`：mutual、none、`start_position`=並躺。', 'ayame', False)
        self.assertIn('when=always', s2)

    def test_content_variant_alt(self):
        pl = Places(NAMES)
        alts = pl.parse('`block` 屋頂村（水塔頂）（`tendency:野外` 關掉時改在 四號塔（頂樓））', 'npc_xiaomai', [])
        self.assertEqual(len(alts), 2)
        self.assertEqual(alts[0].content, ('tendency:野外', True))
        self.assertEqual(alts[1].content, ('tendency:野外', False))

    def test_start_quest_by_id(self):
        from lib.ev_clauses import parse_clause
        r = parse_clause('特殊任務 `vl_moretti`', NAMES, {}, RULES)
        self.assertEqual(r.effects, [{'kind': 'start_quest', 'quest': 'vl_moretti'}])


if __name__ == '__main__':
    unittest.main()
