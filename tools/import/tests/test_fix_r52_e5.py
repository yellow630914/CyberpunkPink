"""fix-r52 E5：備用近戰（enemy_backup.py）與館裡的敵人（dict/enemy_culture.json → enemy.culture）。"""
import copy
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
sys.path.insert(0, IMPORT)

import enemies  # noqa: E402
import enemy_backup as eb  # noqa: E402

GAME = {'en_game_grunt', 'en_game_turret', 'en_game_mimic', 'en_game_midboss', 'en_game_master'}
DEEP = {'en_deep_' + x for x in ('drift', 'stayer', 'tether', 'caller', 'warmth', 'hush', 'coral', 'bud', 'garment', 'reflection', 'reflection_v', 'vortex', 'whalefall')}
GUN = {'class': 'pistol', 'type': 'neural'}


def base_pack():
    with open(os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json'), encoding='utf-8') as f:
        return json.load(f)['content']


class Backup(unittest.TestCase):
    def make(self):
        return [
            {'id': 'en_hz_patrol', 'kind': 'human', 'weapons': [dict(GUN)]},
            {'id': 'singer', 'kind': 'unbridged', 'weapons': [{'class': 'pistol', 'type': 'pleasure'}]},
            {'id': 'maid', 'kind': 'human', 'weapons': [{'class': 'melee'}, dict(GUN)]},      # 有打得傷的：不補
            {'id': 'lace', 'kind': 'lace', 'weapons': [dict(GUN)]},                            # 不是人：不補
            {'id': 'photo', 'kind': 'human', 'weapons': []},                                    # 支援型：不補
            {'id': 'avatar', 'kind': 'human', 'constructs': [{'class': 'smg'}]},                # 網內的化身：不補
            {'id': 'overlay', 'kind': 'human', 'weapons': [dict(GUN)], 'position': {'size': 'overlay'}},
            {'id': 'fx', 'kind': 'human', 'weapons': [{'class': 'pistol', 'fx': {'type': 'neural'}}]},
            {'id': 'named', 'base': 'en_hz_patrol', 'name': '柏木'},                             # 沿用 base 的
        ]

    def test_who_and_what(self):
        es = self.make()
        self.assertEqual(eb.add_backup(es), ['en_hz_patrol', 'singer', 'fx'])
        by = {e['id']: e for e in es}
        self.assertEqual(by['en_hz_patrol']['weapons'], [GUN, {'class': 'melee', 'name': '警棍', 'traits': ['backup']}])
        self.assertEqual(by['singer']['weapons'][-1], {'class': 'melee', 'name': '空手', 'traits': ['backup']})
        self.assertNotIn('weapons', by['named'])

    def test_rerun(self):
        es = self.make()
        eb.add_backup(es)
        once = copy.deepcopy(es)
        eb.add_backup(es)
        self.assertEqual(es, once)

    def test_pack(self):
        es = base_pack()['enemy']
        fixed = copy.deepcopy(es)
        done = eb.add_backup(fixed)
        self.assertEqual(fixed, es)   # 正式包已經補好了
        self.assertEqual(len(done), 40)
        self.assertLessEqual(set(eb.load(eb.DICT)['baton_ids']), set(done))


class Culture(unittest.TestCase):
    def test_add_culture(self):
        es = [{'id': 'en_game_grunt', 'faction': 'none'}, {'id': 'en_deep_drift', 'faction': 'none'}, {'id': 'en_drone_shield', 'faction': 'none'}]
        self.assertEqual(enemies.add_culture(es), 2)
        self.assertEqual(es[0]['culture'], 'maze')
        self.assertEqual(es[1]['culture'], 'deep')   # 深海的生物（fix-v014 L3）
        self.assertNotIn('culture', es[2])

    def test_pack(self):
        c = base_pack()
        self.assertEqual({e['id'] for e in c['enemy'] if e.get('culture') == 'maze'}, GAME)
        self.assertEqual({e['id'] for e in c['enemy'] if e.get('culture') == 'deep'}, DEEP)
        self.assertEqual(set(enemies.CULTURE_DATA), GAME | DEEP)
        self.assertEqual(c['maze_rule'][0].get('faction', 'maze'), 'maze')


if __name__ == '__main__':
    unittest.main()
