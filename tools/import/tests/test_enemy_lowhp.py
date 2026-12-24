"""工單 0kq-L：敵人低血大招轉成 enemy: true 的技能（enemy_lowhp.py；字典 dict/enemy_lowhp.json）。"""
import json
import os
import tempfile
import unittest

import enemy_lowhp
from lib import pack
from tests.helpers import ROSTER

SRC = {'doc': 'docs/content/ENEMY_ROSTER.md', 'section': '測試', 'line': 1}


def jload(path: str):
    with open(path, encoding='utf-8') as f:
        return json.load(f)


def fake_out(tmp: str, enemies: list[dict], abilities: list[dict] | None = None) -> None:
    pack.write_kind(tmp, 'enemy', enemies, {e['id']: SRC for e in enemies}, {'tool': 'test'})
    abs_ = abilities or [{'id': 'sk_x', 'name': 'x', 'text': 'x。', 'path': 'p', 'category': 'meat', 'tier': 1, 'layer': 'signature', 'kind': 'passive', 'cap': 1, 'xp': 20, 'cells': 1}]
    pack.write_kind(tmp, 'ability', abs_, {a['id']: SRC for a in abs_}, {'tool': 'test'})


def boss(eid: str, *sigs) -> dict:
    return {'id': eid, 'name': eid, 'rank': 'boss', 'signature': [dict(s) for s in sigs]}


class DictTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = enemy_lowhp.load_dict()

    def test_ids_unique_and_shaped(self):
        ids = [e['id'] for e in self.d['entries']]
        self.assertEqual(len(ids), len(set(ids)))
        for e in self.d['entries']:
            self.assertRegex(e['id'], r'^ab_lowhp_[a-z0-9_]+$')
            self.assertTrue(e['enemies'])
            self.assertIn(e['ability']['kind'], ('active', 'reaction'))
            self.assertTrue(e['ability'].get('meat') or e['ability'].get('net'), e['id'])

    def test_an_enemy_is_listed_once_per_prefix(self):
        seen = set()
        for e in self.d['entries']:
            for eid in e['enemies']:
                key = (eid, e.get('name_prefix', enemy_lowhp.DEFAULT_PREFIX))
                self.assertNotIn(key, seen, key)
                seen.add(key)

    def test_every_enemy_in_the_dict_has_a_matching_roster_line(self):
        """字典指到的每一隻敵人，名冊（具名敵人的表除外）或具名敵人轉換器裡都有；用總包前的輸出檢查（沒跑過轉換就略過）。"""
        p = os.path.join(enemy_lowhp.HERE, 'out', 'enemy.json')
        if not os.path.exists(p):
            self.skipTest('沒有 out/enemy.json')
        have = {e['id'] for e in jload(p)}
        for e in self.d['entries']:
            for eid in e['enemies']:
                self.assertIn(eid, have)

    def test_unconverted_are_not_in_entries(self):
        listed = {i for e in self.d['entries'] for i in e['enemies']}
        for eid in self.d['unconverted']:
            self.assertNotIn(eid, listed)

    def test_ai_is_the_low_unlock(self):
        self.assertEqual(self.d['ai']['unlock'], 'low')
        self.assertGreater(self.d['ai']['score'], 0)


class ConvertTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()
        # 用字典裡的兩隻真 id 做假名冊：同一能力共用、不屈另一個前綴
        self.shared = next(e for e in self.d()['entries'] if len(e['enemies']) >= 2 and e.get('name_prefix') is None)
        self.stub = next(e for e in self.d()['entries'] if e.get('name_prefix') == '不屈')

    def d(self):
        return enemy_lowhp.load_dict()

    def run_convert(self, enemies):
        fake_out(self.tmp, enemies)
        return enemy_lowhp.convert(self.tmp, roster_path=ROSTER)

    def test_converts_name_text_cells_and_replaces_signature_with_id(self):
        a, b = self.shared['enemies'][:2]
        low = {'name': '低血大招「測」', 'text': '每場一次，2 點行動點。測試。份量 6 格。'}
        other = {'name': '一般招', 'text': '不是低血。份量 2 格。'}
        r = self.run_convert([boss(a, other, low), boss(b, low)])
        by = {e['id']: e for e in r['enemies']}
        self.assertEqual(by[a]['signature'], [other, self.shared['id']])
        self.assertEqual(by[b]['signature'], [self.shared['id']])
        ab = next(x for x in r['made'] if x['id'] == self.shared['id'])
        self.assertTrue(ab['enemy'])
        self.assertEqual((ab['name'], ab['text'], ab['cells']), ('測', low['text'], 6))   # 0mg（V-C10 042）：顯示名去掉「低血大招」前綴
        self.assertEqual(ab['ai'], {'score': 3, 'unlock': 'low'})
        self.assertIn(self.shared['id'], r['ability_src'])
        self.assertEqual(r['ability_src'][self.shared['id']]['doc'], 'docs/content/ENEMY_ROSTER.md')

    def test_non_low_signatures_are_untouched_and_shared_ability_made_once(self):
        a, b = self.shared['enemies'][:2]
        low = {'name': '低血大招', 'text': 'x。份量 6 格。'}
        r = self.run_convert([boss(a, low), boss(b, low)])
        self.assertEqual([x['id'] for x in r['made']].count(self.shared['id']), 1)
        self.assertEqual(len([x for x in r['ability'] if x['id'] == self.shared['id']]), 1)

    def test_rerun_is_idempotent(self):
        a = self.shared['enemies'][0]
        low = {'name': '低血大招', 'text': 'x。份量 6 格。'}
        r1 = self.run_convert([boss(a, low)])
        # 把第一輪的輸出當輸入再轉一次
        fake_out(self.tmp, r1['enemies'], r1['ability'])
        r2 = enemy_lowhp.convert(self.tmp, roster_path=ROSTER)
        self.assertEqual(r2['enemies'][0]['signature'], [self.shared['id']])
        self.assertEqual([x['id'] for x in r2['ability']].count(self.shared['id']), 1)
        mine = next(x for x in r2['ability'] if x['id'] == self.shared['id'])
        self.assertEqual(mine['text'], low['text'])

    def test_stubborn_uses_its_own_prefix_and_has_no_ai(self):
        a = self.stub['enemies'][0]
        r = self.run_convert([boss(a, {'name': '不屈', 'text': '她的生命第一次降到一半以下時，回復 10 點生命。被動，每場一次。份量 2 格。'})])
        ab = next(x for x in r['made'] if x['id'] == self.stub['id'])
        self.assertEqual(ab['kind'], 'reaction')
        self.assertNotIn('ai', ab)
        self.assertEqual(ab['meat']['trigger'], {'on': 'hp_half', 'who': 'self'})

    def test_unconverted_stay_as_text_and_are_recorded(self):
        eid = next(iter(self.d()['unconverted']))
        s = {'name': '低血大招', 'text': '表達不了的。份量 6 格。'}
        r = self.run_convert([boss(eid, s)])
        self.assertEqual(r['enemies'][0]['signature'], [s])
        self.assertTrue([u for u in r['unresolved'] if u['id'] == eid and u.get('hold') is False])

    def test_unknown_low_hp_line_is_reported_not_swallowed(self):
        s = {'name': '低血大招', 'text': '名冊新加的。份量 6 格。'}
        r = self.run_convert([boss('en_not_in_dict', s)])
        self.assertEqual(r['enemies'][0]['signature'], [s])
        self.assertTrue([u for u in r['unresolved'] if u['id'] == 'en_not_in_dict' and 'hold' not in u])

    def test_missing_enemy_is_reported(self):
        r = self.run_convert([boss('en_other', {'name': 'x', 'text': 'x。'})])
        self.assertTrue([u for u in r['unresolved'] if u['ability'] == self.shared['id']])


class FormalOutputTest(unittest.TestCase):
    """跑過 build_all 之後的 out/：名冊的低血大招要不是改成引用就是在 unconverted。"""

    def test_every_low_hp_signature_is_converted_or_listed(self):
        p = os.path.join(enemy_lowhp.HERE, 'out', 'enemy.json')
        if not os.path.exists(p):
            self.skipTest('沒有 out/enemy.json')
        d = enemy_lowhp.load_dict()
        abilities = {a['id']: a for a in jload(os.path.join(enemy_lowhp.HERE, 'out', 'ability.json'))}
        left = set()
        for e in jload(p):
            for s in e.get('signature', []):
                if isinstance(s, dict) and s['name'].startswith('低血大招'):
                    left.add(e['id'])
                if isinstance(s, str) and s.startswith('ab_lowhp_'):
                    self.assertIn(s, abilities, e['id'])
                    self.assertTrue(abilities[s]['enemy'])
        self.assertEqual(left, set(d['unconverted']))


if __name__ == '__main__':
    unittest.main()
