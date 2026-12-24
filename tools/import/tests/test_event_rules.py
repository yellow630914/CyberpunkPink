"""IMP-19：事件與任務轉換的寫法函式（lib/event_rules.py）、四件委託事件、mods、流竄 AI 計數器、基本世界的倒影、零件後座力、無人機。"""
import json
import os
import unittest

from lib import event_rules as er, schema
import commission_events, mods, rogue_counters, tendency_tags, base_rules, enemies
from tests.helpers import ROOT


def effects_ok(effs):
    ev = {'id': 'x', 'name': 'x', 'scope': 'commission', 'triggers': ['stage'], 'text': 't', 'options': [{'id': 'a', 'text': 'a', 'outcomes': {'any': effs}}]}
    return schema.check_entry(schema.load_schema('event'), ev)


class TestEventRules(unittest.TestCase):
    def test_content_on_pair(self):
        a, b = er.content_on_pair({'id': 'x', 'text': 'x'}, {'id': 'y', 'text': 'y'}, 'ntr')
        self.assertEqual(a['need'], {'kind': 'content_on', 'tag': 'ntr'})
        self.assertEqual(b['need'], {'kind': 'not', 'of': {'kind': 'content_on', 'tag': 'ntr'}})
        self.assertIs(a['show_locked'], False)
        with self.assertRaises(ValueError):
            er.content_on_pair({'id': 'x'}, {'id': 'x'}, 'ntr')

    def test_links(self):
        self.assertEqual(er.link_by_kind('代勞'), {'kind': 'commission_link', 'link': 'skip'})
        self.assertEqual(er.link_by_kind('開路', last=True)['stage'], 'last')
        self.assertEqual(effects_ok([er.link_by_kind('減壓'), er.link_by_opinion({'voice': 2, 'opponent_cost': {'lawyer': 1}})]), [])
        with self.assertRaises(ValueError):
            er.link_by_kind('加速')
        with self.assertRaises(ValueError):
            er.link_by_opinion({'voice': 11})
        with self.assertRaises(ValueError):
            er.link_by_opinion({'opponent_strength': 1})
        with self.assertRaises(ValueError):
            er.link_by_opinion({'opponent_cost': {'nope': 1}})

    def test_stage_where(self):
        self.assertEqual(er.stage_where('第二階段以後'), {'stage': [2, 3, 4]})
        self.assertEqual(er.stage_where('最後一個階段'), {'last': True})
        with self.assertRaises(ValueError):
            er.stage_where('第五階段')

    def test_misc(self):
        self.assertEqual(er.defeat_helper_cast(), {'role': 'd', 'known': {'stage': 'familiar'}})
        self.assertEqual(er.gender_by_version('male', 'female'), {'default': 'male', 'masc': 'female'})
        self.assertEqual(er.part_reward('part_x'), ['item', 'part_x'])
        self.assertEqual(er.part_reward('part_x', 2), ['item', {'id': 'part_x', 'qty': 2}])
        self.assertEqual(er.DEEP_MIRROR_FOE, base_rules.MIRROR_FOE)


class TestImp19Converters(unittest.TestCase):
    def test_commission_events(self):
        r = commission_events.convert()
        self.assertEqual([e['id'] for e in r['entries']], ['cm_party_crowd', 'cm_crowd_shield', 'cm_drunk_target_fit', 'cm_reporter_footage'])
        by = {e['id']: e for e in r['entries']}
        self.assertEqual(by['cm_crowd_shield']['where']['kind'], ['escort', 'rescue'])
        self.assertEqual(by['cm_drunk_target_fit']['where'], {'tags': ['target_drunk'], 'kind': ['entertain'], 'last': True})
        self.assertTrue(all(e['text'] for e in r['entries']))
        self.assertEqual([o['kind'] for o in by['cm_reporter_footage']['options'][0]['outcomes']['any']], ['commission_link', 'commission_link'])
        self.assertEqual(by['cm_reporter_footage']['options'][0]['outcomes']['any'][0]['opinion'], {'voice': 1})
        # AW2：四件的「**類型**：」都是機會，照原文寫 category: opportunity
        self.assertEqual({e['id']: e.get('category') for e in r['entries']}, {i: 'opportunity' for i in by})
        self.assertEqual(sum(1 for u in r['unresolved'] if u['class'] == 'not-expressible'), 2)   # AW1、AW3；AW2 已不是問題
        self.assertFalse(any('AW2' in u['reason'] for u in r['unresolved']))
        self.assertEqual([u for u in r['unresolved'] if u['class'] != 'not-expressible'], [])

    def test_condition_defs_exist_for_events(self):
        rows = {x['id'] for x in json.load(open(os.path.join(ROOT, 'engine/data/rules/condition_defs.json'), encoding='utf-8'))}
        for e in commission_events.convert()['entries']:
            for o in e['options']:
                for f in o['outcomes']['any']:
                    if f['kind'] == 'condition':
                        self.assertIn(f['id'], rows)

    def test_mods(self):
        r = mods.convert()
        self.assertEqual(len(r['blocks']), 39)
        by = {b['id']: b['mods'] for b in r['blocks']}
        # SITES 1.2 的例子：天井市場「生活³ 交易² 衝突¹」夜晚「衝突²」
        self.assertEqual(by['b_hive_atrium']['events'], [{'categories': ['favor'], 'mult': 2}, {'categories': ['trade'], 'mult': 1.5}, {'when': 'night', 'categories': ['trouble'], 'mult': 1.5}])
        self.assertEqual(by['b_under_backbone']['events'][-1], {'tags': ['old_net'], 'mult': 2})
        d = {x['id']: x['mods'] for x in r['districts']}
        self.assertEqual(d['kabuki42'], {'scan': -1, 'fame_mult': 1.5})
        self.assertEqual(d['crown']['events'], [{'categories': ['trouble'], 'mult': 1.5}])
        self.assertEqual(d['rustbelt'], {'live_audience': 0.5, 'checks': [{'tags': ['hack'], 'amount': -2}], 'angel_bill': 1.5, 'fame_mult': 0.5})   # 0kq-AN：天使急救的帳單 ×1.5
        self.assertTrue(all('fame_mult' not in m for m in by.values()))

    def test_mods_themes(self):
        self.assertEqual(mods.themes('生活³ 衝突¹ 怪談¹'), {'favor': 3, 'trouble': 1, 'rumor': 1})
        self.assertEqual(mods.themes('盤查³ 勢力² 衝突¹'), {'trouble': 3})
        self.assertEqual(mods.js_to_json("{ events: [{ categories: ['trouble'], mult: 1.5 }] }"), '{ "events": [{ "categories": ["trouble"], "mult": 1.5 }] }')

    def test_rogue_counters(self):
        r = rogue_counters.convert()
        ids = [e['id'] for e in r['entries']]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertIn('rogue_mommy', ids)
        self.assertTrue(all(e['min'] == -6 and e['max'] == 6 and e['start'] == 0 for e in r['entries']))
        engine = {c['id'] for c in json.load(open(os.path.join(ROOT, 'engine/data/rules/counters.json'), encoding='utf-8'))}
        self.assertTrue(set(ids) <= engine)

    def test_tendency_tag(self):
        r = tendency_tags.convert()
        ids = [e['id'] for e in r['entries']]
        self.assertEqual(len(ids), 27)
        self.assertEqual(len(set(ids)), 27)
        self.assertIn({'id': 'tg_voyeur', 'name': '窺視', 'axis': 'sense'}, r['entries'])
        self.assertEqual(r['unresolved'], [])

    def test_deep_rule_mirror(self):
        r = base_rules.convert()
        self.assertEqual(r['entries'][0]['terrain']['mirror_foe'], er.DEEP_MIRROR_FOE)
        ids = {e['id'] for e in enemies.convert()['entries']}
        for i in er.DEEP_MIRROR_FOE:
            self.assertIn(i, ids)

    def test_mech_rule_routes(self):
        """mech-shops（fix-v015 Q1）：只多填四份清單，以機代酬不開，引擎那一列維持全空。"""
        r = base_rules.convert_mech()
        self.assertEqual(r['unresolved'], [])
        row = r['entries'][0]
        with open(os.path.join(ROOT, 'engine/data/rules/mech_rules.json'), encoding='utf-8') as f:
            engine = json.load(f)[0]
        self.assertEqual(engine['routes']['exclude'], [])
        self.assertEqual(row['routes']['pay'], engine['routes']['pay'])
        for route, key, want in (('yard', 'pool', base_rules.YARD_POOL), ('retire', 'pool', base_rules.RETIRE_POOL), ('retire', 'guarantors', base_rules.GUARANTORS)):
            self.assertEqual(engine['routes'][route][key], [])
            self.assertEqual(row['routes'][route][key], want)
            row['routes'][route][key] = []
        self.assertEqual(row['routes']['exclude'], base_rules.EXCLUDE)
        row['routes']['exclude'] = []
        self.assertEqual(row, engine)

    def test_hound_variant(self):
        es = {e['id']: e for e in enemies.convert()['entries']}
        base, var = es['en_bs_hound'], es['en_bs_hound_emp']
        self.assertEqual(var['mods']['armor'], -2)
        self.assertEqual(var['mods']['hp'], base['mods']['hp'])
        self.assertEqual({k: v for k, v in var.items() if k not in ('id', 'name', 'mods', 'desc')}, {k: v for k, v in base.items() if k not in ('id', 'name', 'mods', 'desc')})
        # 詞條 hounds 的 attached 指向變體
        mods_ = json.load(open(os.path.join(ROOT, 'tools/import/out/commission_modifier.json'), encoding='utf-8'))
        hounds = next(m for m in mods_ if m['id'] == 'hounds')
        self.assertEqual(hounds['effect']['attached'][0]['enemy'], 'en_bs_hound_emp')

    def test_recoil_to_effect(self):
        from lib import part_attrs
        r = part_attrs.Result()
        part_attrs._clause('後座力 +1', False, r)
        self.assertEqual(r.effects, [{'mod': 'hit', 'amount': 1, 'tags': ['burst']}])
        self.assertNotIn('recoil', r.stats)


if __name__ == '__main__':
    unittest.main()
