"""0km-W6：快駭的效果碼與各級蓋掉（ITEMS 11.9）、電磁彈與電磁手雷的 gun_locked、needs.smartgun。
依據 dev/work/0km-plan.md 3.23、3.18、5.1 W6 列。ITEMS.md 轉出來的快駭、consumables.py 的 ENTRIES，以及轉出來的正式包。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
sys.path.insert(0, IMPORT)

import consumables  # noqa: E402

PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')
STATUSES = os.path.join(ROOT, 'engine', 'data', 'rules', 'battle_statuses.json')


def content():
    with open(PACK, encoding='utf-8') as f:
        return json.load(f)['content']


def qh():
    return {e['id']: e for e in content()['quickhack']}


def do_at(e, grade):
    return (e.get('by_grade') or {}).get(str(grade), {}).get('do', e['do'])


def status_ops(lst):
    return [x for x in lst if x['op'] == 'status']


class QuickhackCodes(unittest.TestCase):
    def setUp(self):
        self.qh = qh()

    def test_every_status_exists(self):
        with open(STATUSES, encoding='utf-8') as f:
            have = {s['id'] for s in json.load(f)}
        for cid in ('cs_blind', 'cs_lock_gun', 'cs_joint_jam', 'cs_downclock', 'cs_shed_shell', 'cs_cut_dose', 'cs_reveal', 'cs_mark', 'cs_push_gear_mech_edition'):
            e = self.qh[cid]
            for g in e['grades']:
                for x in do_at(e, g):
                    if x['op'] == 'status':
                        self.assertIn(x['status'], have, f'{cid} {g}')

    def test_blind_and_lock(self):
        b = self.qh['cs_blind']
        self.assertEqual(status_ops(do_at(b, 1)), [{'op': 'status', 'status': 'eye_dark'}])
        self.assertEqual(status_ops(do_at(b, 4)), [{'op': 'status', 'status': 'eye_dark', 'turns': 2}])
        lk = self.qh['cs_lock_gun']
        self.assertEqual(lk['needs'], {'cyber': False, 'smartgun': True})
        self.assertEqual(status_ops(do_at(lk, 3)), [{'op': 'status', 'status': 'gun_locked', 'turns': 2}])
        self.assertEqual(status_ops(do_at(lk, 4)), [{'op': 'status', 'status': 'gun_locked_4'}])

    def test_joint_downclock_shell_dose(self):
        j = self.qh['cs_joint_jam']
        self.assertEqual([x['status'] for x in status_ops(do_at(j, 4))], ['no_move_1', 'limb_jam_arm'])
        d = self.qh['cs_downclock']
        self.assertEqual([x['status'] for x in status_ops(do_at(d, 4))], ['off_reflex', 'pump_jam'])
        sh = self.qh['cs_shed_shell']
        self.assertEqual([status_ops(do_at(sh, g))[0].get('stacks') for g in (2, 3, 4)], [2, 3, 4])
        self.assertEqual(status_ops(do_at(sh, 4))[0]['turns'], 3)
        cd = self.qh['cs_cut_dose']
        self.assertEqual([status_ops(do_at(cd, g))[0].get('turns') for g in (1, 2, 3, 4)], [None, None, 3, 3])

    def test_reveal_and_mark(self):
        r = self.qh['cs_reveal']
        self.assertEqual(do_at(r, 4)[1:], [{'op': 'unstatus', 'status': 'cloaked', 'who': 'area'}, {'op': 'status', 'status': 'no_stealth', 'turns': 2, 'who': 'area'}])
        self.assertNotIn('who', do_at(r, 3)[1])
        m = self.qh['cs_mark']
        self.assertEqual(status_ops(do_at(m, 1)), [{'op': 'status', 'status': 'hack_mark'}])
        self.assertEqual(status_ops(do_at(m, 3)), [{'op': 'status', 'status': 'hack_mark_3'}])
        self.assertIn('pick_random', [x['op'] for x in do_at(m, 4)])

    def test_mech_push_gets_link_jam(self):
        e = self.qh['cs_push_gear_mech_edition']
        for g in (2, 3, 4):
            self.assertEqual(do_at(e, g)[-1], {'op': 'status', 'status': 'mech_link_jam'})

    def test_old_off_statuses_gone_from_these(self):
        for cid in ('cs_blind', 'cs_lock_gun', 'cs_joint_jam', 'cs_downclock', 'cs_shed_shell', 'cs_cut_dose', 'cs_reveal'):
            e = self.qh[cid]
            for g in e['grades']:
                for x in status_ops(do_at(e, g)):
                    self.assertNotIn(x['status'], ('off_eye', 'off_smartgun', 'off_limb', 'off_generic'), f'{cid} {g}')

    def test_descriptions_not_swapped_away(self):
        # 這幾支的說明和引擎一致，desc_align 不再換掉（致盲仍寫攻擊 −3、標記寫快駭檢定 +1）
        self.assertIn('他的攻擊 −3', self.qh['cs_blind']['desc'])
        self.assertIn('不能用它射擊或連射', self.qh['cs_lock_gun']['desc'])
        self.assertIn('隊友對他的快駭檢定 +1', self.qh['cs_mark']['desc'])


class EmFx(unittest.TestCase):
    def test_entries(self):
        a = consumables.fields_of('ammo_em_round')
        self.assertEqual(a['ammo']['fx']['on_hit'], [{'op': 'implant', 'mode': 'off', 'turns': 1}, {'op': 'status', 'status': 'gun_locked'}])
        for g in (1, 2, 3, 4):
            f = consumables.fields_of(f'it_em_grenade_eg1_{g}')
            hit = f['use']['effects'][0]['on_hit']
            self.assertEqual(hit[0], {'op': 'implant', 'mode': 'off', 'turns': 2 if g == 4 else 1})
            self.assertEqual(hit[1], {'op': 'status', 'status': 'gun_locked', **({'turns': 2} if g == 4 else {})})

    def test_pack(self):
        items = {e['id']: e for e in content()['item']}
        self.assertEqual(items['ammo_em_round']['ammo']['fx']['on_hit'][1], {'op': 'status', 'status': 'gun_locked'})
        self.assertEqual(items['it_em_grenade_eg1_4']['use']['effects'][0]['on_hit'][1], {'op': 'status', 'status': 'gun_locked', 'turns': 2})


if __name__ == '__main__':
    unittest.main()
