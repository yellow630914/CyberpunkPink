import json
import os
import unittest

from tests.helpers import IMPORT, ROOT


def load(name):
    with open(os.path.join(IMPORT, 'dict', name + '.json'), encoding='utf-8') as f:
        return json.load(f)


class DictTest(unittest.TestCase):
    def test_levels(self):
        d = load('levels')
        self.assertEqual(d['grades'], {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5})
        self.assertEqual(d['ranks'], {'雜兵': 'minion', '精英': 'elite', '首領': 'boss'})

    def test_factions_cover_the_whole_roster_and_agree_with_engine(self):
        d = load('factions')['entries']
        names = {k: v for k, v in d.items() if v['kind'] == 'name'}
        self.assertEqual(len(names), 29)
        with open(os.path.join(ROOT, 'engine', 'data', 'world', 'factions.json'), encoding='utf-8') as f:
            eng = json.load(f)
        for fac in eng:
            self.assertEqual(d[fac['name']]['id'], fac['id'])
            self.assertEqual(d[fac['name']]['class'], fac['class'], fac['id'])
            self.assertEqual(d[fac['short']]['id'], fac['id'])
        for k, v in d.items():
            self.assertTrue(v['id'] and v['src'], k)

    def test_districts_ids_left_empty_not_guessed(self):
        d = load('districts')
        self.assertEqual(len(d['districts']), 8)
        self.assertTrue(all(v['id'] is None for v in d['districts'].values()))
        self.assertTrue(d['candidates'])
        self.assertIn('hive', d['candidates'])

    def test_items_have_names_with_source_and_no_invented_ids(self):
        d = load('items')['entries']
        self.assertGreater(len(d), 1000)
        self.assertTrue(all(v['id'] is None and v['src'].startswith('docs/gear/ITEMS.md:') for v in d.values()))

    def test_enemy_dict_files_load_and_overrides_point_to_known_fields(self):
        e = load('enemy')
        self.assertEqual(e['weapon_class']['近戰'], 'melee')
        self.assertEqual(set(e['default_damage_type']) >= set(e['weapon_class'].values()), True)
        fol = load('enemy_followers')
        self.assertEqual(len(fol['followers']), 5)
        for f in fol['followers']:
            for a in f['attached']:
                self.assertIn(a['enemy'], [o['id'] for x in fol['followers'] for o in x['overlays']])
        self.assertIn('en_sb_gunner', load('enemy_overrides')['entries'])


if __name__ == '__main__':
    unittest.main()
