"""0dx：事件選項、效果、場景對象用到的 `$角色`，在那個版本要有人（cast，或 chain 從前一件帶來的）。
來源：dev/work/0dx-event-cast-missing.md（測試 session E2：ev_ad_drug_spiked_honey 的 `$a` 沒有 cast，選項 3 的場景被拒「找不到對象（$a）」，事件關不掉）。
引擎怎麼解析角色：engine/src/features/director/run.ts resolveCast；ADR 0056 第一、三節。
不變式：2927。"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

from lib import ev_roles as er  # noqa: E402
import defeat  # noqa: E402
import events  # noqa: E402


def ev(eid, cast=None, opts=None, versions=None, chain_to=None):
    e = {'id': eid, 'name': eid, 'scope': 'adult', 'triggers': ['enter_facility'], 'text': 't',
         'options': opts if opts is not None else [{'id': 'o1', 'text': 'x', 'outcomes': {'any': []}}]}
    if cast:
        e['cast'] = cast
    if versions:
        e['versions'] = versions
    if chain_to:
        e['options'][0]['outcomes'] = {'any': [{'kind': 'chain', 'event': chain_to}]}
    return e


SCENE = [{'id': 'o1', 'text': 'x', 'adult_scene': {'when': 'always', 'gate': 'ai', 'nature': 'forced', 'role': 'none', 'goal': 'none', 'circles': [['$pc', '$a']], 'place_kind': 'public'}, 'outcomes': {'any': []}}]
AFF = [{'id': 'o1', 'text': 'x', 'outcomes': {'any': [{'kind': 'affinity', 'key': '$b', 'amount': 2}]}}]


class TestScanRules(unittest.TestCase):
    def test_own_cast_ok(self):
        self.assertEqual(er.scan([ev('a1', cast=[{'role': 'a', 'gen': {}}], opts=SCENE)]), [])

    def test_missing_cast_is_reported(self):
        p = er.scan([ev('a1', opts=SCENE)])
        self.assertEqual([(x['event'], x['version'], x['role']) for x in p], [('a1', 'default', 'a')])
        self.assertFalse(p[0]['text_only'])

    def test_chain_carries_roles_from_previous(self):
        ok = [ev('p', cast=[{'role': 'a', 'gen': {}}], chain_to='c'), ev('c', opts=SCENE)]
        self.assertEqual(er.scan(ok), [])
        bad = [ev('p', cast=[{'role': 'b', 'gen': {}}], chain_to='c'), ev('c', opts=SCENE)]   # 前一件只 cast $b：$a 帶不到（0dx 的原因）
        self.assertEqual([(x['event'], x['role']) for x in er.scan(bad)], [('c', 'a')])

    def test_every_predecessor_must_carry(self):
        es = [ev('p1', cast=[{'role': 'a', 'gen': {}}], chain_to='c'), ev('p2', chain_to='c'), ev('c', opts=SCENE)]
        self.assertEqual([x['event'] for x in er.scan(es)], ['c'])

    def test_version_cast_adds_role_only_in_that_version(self):
        c = ev('c', opts=SCENE, versions={'default': {'text': 't', 'options': SCENE}, 'masc': {'cast': [{'role': 'a', 'gen': {'gender': ['female']}}]}})
        self.assertEqual([(x['version'], x['role']) for x in er.scan([c])], [('default', 'a')])

    def test_text_only_use_is_marked(self):
        e = ev('t1', opts=[{'id': 'o1', 'text': '$a 笑了', 'outcomes': {'any': []}}])
        self.assertTrue(er.scan([e])[0]['text_only'])

    def test_carry_back_fills_previous_event(self):
        es = [ev('p', cast=[{'role': 'b', 'gen': {}}], chain_to='c'), ev('c', opts=SCENE)]
        done = er.carry_back(es, {'c': {'a'}})
        self.assertEqual(done, [('p', 'a', 'c')])
        self.assertEqual([c['role'] for c in es[0]['cast']], ['a', 'b'])
        self.assertEqual(er.scan(es), [])

    def test_carry_back_skips_roles_the_doc_does_not_carry(self):
        es = [ev('p', chain_to='c'), ev('c', opts=SCENE)]
        self.assertEqual(er.carry_back(es, {'c': {'b'}}), [])   # 設計書沒說 $a 沿用：不替它補，留給 scan 報錯
        self.assertEqual(len(er.scan(es)), 1)


class TestConverted(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ev = events.convert()
        cls.df = defeat.convert()

    def test_events_have_every_role_they_use(self):
        probs = er.scan(self.ev['entries'])
        self.assertEqual(probs, [], '\n'.join(p['why'] + '：' + p['path'] for p in probs))

    def test_defeat_events_have_every_role_they_use(self):
        probs = er.scan(self.df['entries'])
        self.assertEqual(probs, [], '\n'.join(p['why'] + '：' + p['path'] for p in probs))

    def test_drug_spiked_honey_scene_target(self):
        by = {e['id']: e for e in self.ev['entries']}
        self.assertIn('a', {c['role'] for c in by['ev_ad_drug_spiked']['cast']})   # 下藥的人 $a：選項 3 失敗時 circles [[$pc, $a]]
        self.assertIn('b', {c['role'] for c in by['ev_ad_drug_spiked']['cast']})
        self.assertIn('a', er.cast_roles(by['ev_ad_drug_spiked'], 'default') | er.cast_roles(by['ev_ad_drug_spiked_honey'], 'default'))

    def test_defeat_helper_d(self):
        by = {e['id']: e for e in self.df['entries']}
        d = [c for c in by['df_polluted_deep']['cast'] if c['role'] == 'd']
        self.assertEqual(d, [{'role': 'd', 'known': {'stage': 'familiar'}}])


if __name__ == '__main__':
    unittest.main()
