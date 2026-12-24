"""fix-long T2：長局回報的資料修正（dev/work/fix-long.md）。要先跑過 tools/import/build_all.py（讀 out/）。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'tools', 'import', 'out')
sys.path.insert(0, os.path.join(ROOT, 'tools', 'import'))

from lib import pack_checks  # noqa: E402

GEAR = {
    'org_week1': ['wpn_m1_issue_pistol'], 'pth_gunner': ['wpn_last_shot', 'wpn_last_shot', 'wpn_singing_phoenix'], 'pth_pilot': ['cyb_open_once_more'],
    'pth_ripper': ['cyb_silver_duty_pack'], 'pth_netrunner': ['cyb_no_trace', 'cyb_who_taught_you'], 'rg_mommy': ['cyb_cradle'],
    'rg_bigsis': ['cyb_all_lined_up'], 'rg_onemore': ['cyb_empty_bowl'],
}


def effects(o):
    if isinstance(o, dict):
        for k, v in o.items():
            if k == 'effects' and isinstance(v, list):
                yield from v
            else:
                yield from effects(v)
    elif isinstance(o, list):
        for v in o:
            yield from effects(v)


class Checks(unittest.TestCase):
    """兩個檢查抓得到壞資料。"""

    def test_item_blueprint(self):
        c = {'blueprint': [{'id': 'bp'}], 'quest': [{'id': 'q', 'nodes': [{'success': {'effects': [{'kind': 'item', 'id': 'bp', 'qty': 1}]}}]}]}
        self.assertEqual(len(pack_checks.problems(c)), 1)
        c['quest'][0]['nodes'][0]['success']['effects'][0]['kind'] = 'gear_give'
        self.assertEqual(pack_checks.problems(c), [])

    def test_npc_start_place(self):
        q = {'id': 'q', 'start': {'kind': 'npc', 'npc': 'n', 'where': {'block': 'b', 'facility': 'F1'}}}
        c = {'npc': [{'id': 'n', 'haunts': [{'block': 'b', 'facility': 'F2'}]}], 'quest': [q]}
        self.assertEqual(len(pack_checks.problems(c)), 1)
        del q['start']['where']['facility']
        self.assertEqual(pack_checks.problems(c), [])
        c['npc'][0]['haunts'] = []
        self.assertEqual(len(pack_checks.problems(c)), 1)


class Data(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(os.path.join(OUT, 'all.pack.json'), encoding='utf-8') as f:
            cls.c = json.load(f)['content']

    def one(self, kind, i):
        return next(e for e in self.c[kind] if e['id'] == i)

    def option(self, quest, label):
        return next(o for n in self.one('quest', quest)['nodes'] for o in n.get('options', []) if o['label'] == label)

    def test_pack_checks(self):
        self.assertEqual(pack_checks.problems(self.c), [])

    def test_gear_rewards(self):
        got = {q['id']: sorted(e['id'] for e in effects(q) if e['kind'] == 'gear_give') for q in self.c['quest']}
        self.assertEqual({k: v for k, v in got.items() if v}, GEAR)

    def test_week1_transfer_is_cred(self):
        self.assertIn({'kind': 'cred', 'amount': 34}, self.option('org_week1', '匯進帳戶')['success']['effects'])

    def test_nana_favor(self):
        owed = {'kind': 'owed', 'who': 'npc_nana', 'size': 'small'}
        self.assertEqual([e for e in effects(self.one('quest', 'org_oldport')) if e['kind'] == 'owed'], [owed])
        self.assertIn(owed, self.option('org_oldport', '收下消息')['success']['effects'])
        self.assertIn({'kind': 'favor_spend', 'dir': 'owed_by_pc', 'who': 'npc_nana', 'size': 'small'}, self.option('org_oldport', '請奈奈喝一杯茶，還掉人情')['success']['effects'])

    def test_old_net_shard_given_once(self):
        q = self.one('quest', 'org_under')
        n = next(n for n in q['nodes'] if n['id'] == '3c')
        self.assertEqual([e['id'] for e in effects(n) if e['kind'] == 'item'], ['part_platform'])
        self.assertEqual(sum(e.get('id') == 'part_platform' for e in effects(q)), 1)

    def test_first_post_has_numbers(self):
        p = self.one('part', 'part_first_post')
        self.assertEqual((p.get('affinity'), p.get('traits')), ({'media': 1}, ['recording']))

    def test_pawn_shops_open(self):
        for i in ('s_kabuki42_lower_f3', 's_kabuki42_lower_f4'):
            s = self.one('shop', i)
            self.assertEqual(s['type'], 'pawn_shop')
            self.assertEqual([k for k in s if k.startswith('fixed')], [])   # 只收不賣：不放基本款
        t, fan = self.one('shop_type', 'pawn_shop'), self.one('shop_type', 'fan_stall')
        self.assertEqual((t['name'], t['catalog'], t['grade_max'], t['cash'], t['scan_registered']), ('當舖', [], 3, True, False))
        self.assertEqual(t['buys'], fan['buys'])

    def test_overload_event_needs_battle_footage(self):
        self.assertEqual(self.one('event', 'ev_ad_live_combat_overload').get('requires'), {'kind': 'has_footage', 'type': 'battle'})

    def test_generated_neighbors_are_kept(self):
        # 臨時生的人加了親密度，先 meet 才不會在事件結束時清掉（EVENTS 2.4）
        for i in ('hm_nb_borrow', 'ev_st_42_hanmu_lockout'):
            n = 0
            for o in self.one('event', i)['options']:
                for fx in o['outcomes'].values():
                    if any(e['kind'] == 'affinity' and e['key'] == '$a' for e in fx):
                        n += 1
                        self.assertIn({'kind': 'meet', 'npc': '$a'}, fx, (i, o['id']))
            self.assertEqual(n, 4, i)

    def test_hiding_event_is_for_the_injured(self):
        self.assertEqual(self.one('event', 'hm_res_hiding')['where'], {'what': ['injured']})

    def test_launder_stalls_cover_rule_hours(self):
        f = self.one('block', 'b_oldport_night_market')['facilities']
        for m in ('F4', 'F5'):
            self.assertEqual(sorted(f[m]['open']['time']), ['dawn', 'late', 'prime'])


if __name__ == '__main__':
    unittest.main()
