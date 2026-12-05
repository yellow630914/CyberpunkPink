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

    def test_districts_have_the_eight_ids(self):
        d = load('districts')
        names = {k: v for k, v in d['districts'].items() if v['kind'] == 'name'}
        self.assertEqual({k: v['id'] for k, v in names.items()}, {
            '蜂巢': 'hive', '四十二番街': 'kabuki42', '櫻町': 'sakuramachi', '冠冕區': 'crown',
            '舊港': 'oldport', '玻璃岸': 'glass_shore', '鏽帶': 'rustbelt', '地下層': 'under'})
        for k, v in d['districts'].items():
            self.assertTrue(v['id'] and v['src'], k)
            if v['kind'] == 'alias':
                self.assertEqual(v['id'], names[v['of']]['id'])
        self.assertEqual(d['districts']['番街']['id'], 'kabuki42')
        self.assertTrue(d['candidates'])

    def test_district_ids_agree_with_data_md_paragraph(self):
        from build_dicts import district_id_paragraph, DISTRICT_IDS
        got, line = district_id_paragraph()
        self.assertGreater(line, 0)
        self.assertEqual(got, DISTRICT_IDS)

    def test_items_ids_come_from_the_table(self):
        import re
        meta = load('items')['_meta']
        d = load('items')['entries']
        self.assertGreater(len(d), 1000)
        self.assertEqual(meta['distinct_ids'], len({v['id'] for v in d.values()}))
        for k, v in d.items():
            self.assertRegex(v['id'], r'^[a-z][a-z0-9_]*$', k)
            self.assertTrue(v['src'].startswith('docs/gear/ITEMS.md:'), k)
        # 分類列（粗體、id 空）略過
        self.assertEqual(len(meta['category_rows_skipped']), 18)   # IMP-17：重跑字典後的實際數（文件改過，分類列 19 → 18）
        for c in meta['category_rows_skipped']:
            self.assertNotIn(c['name'], d)
        # 名字→id 查得到；系列名不帶級；引擎已有的 id 沿用
        self.assertEqual(d['束帶']['id'], 'it_zip_tie')
        self.assertEqual(d['夜櫻']['id'], 'vh_yozakura')
        # 同一個 id 對到不同名字的，只能是同一個東西的兩種寫法（型號表與設計圖表）
        for i, names in meta['ids_with_several_names'].items():
            self.assertTrue(all(d[n]['id'] == i for n in names), i)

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
