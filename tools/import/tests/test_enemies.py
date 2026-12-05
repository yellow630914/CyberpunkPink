"""對 ENEMY_ROSTER 轉出的前 20 筆，和 engine/data/world/enemies.json 逐欄比對，差異要是 0（import-plan 第 5 節第 2 步的驗收）。"""
import json
import os
import re
import tempfile
import unittest

import enemies
from lib import diff, md, pack, schema
from tests.helpers import ENGINE_ENEMIES, ROSTER


def engine_rows():
    with open(ENGINE_ENEMIES, encoding='utf-8') as f:
        return json.load(f)


class First20Test(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = enemies.convert(first=20, followers=False, net=False)   # 引擎暫定資料的前 20 筆只有現實類；網內類另在 test_net_batch.py 比
        cls.ref = engine_rows()

    def test_twenty_entries_in_document_order_match_engine_order(self):
        ids = [e['id'] for e in self.r['entries']]
        self.assertEqual(len(ids), 20)
        self.assertEqual(ids, [e['id'] for e in self.ref[:20]])

    def test_zero_diff_field_by_field(self):
        rep = diff.compare_entries(self.r['entries'], self.ref)
        self.assertEqual(rep['compared'], 20)
        self.assertEqual(rep['only_mine'], [])
        self.assertEqual(rep['total_diffs'], 0, diff.render(rep))

    def test_exact_json_equality_including_key_order(self):
        """不只值一樣：每一筆的鍵的順序也和引擎的一樣（輸出檔逐字可比）。"""
        for mine, ref in zip(self.r['entries'], self.ref[:20]):
            self.assertEqual(json.dumps(mine, ensure_ascii=False), json.dumps(ref, ensure_ascii=False), mine['id'])

    def test_nothing_unresolved_in_first_20(self):
        self.assertEqual([u for u in self.r['unresolved'] if u.get('hold', True)], [])

    def test_all_pass_schema_and_refs(self):
        v = enemies.validate(self.r)
        self.assertEqual(v['rejected'], {})
        self.assertEqual(len(v['entries']), 20)

    def test_source_recorded_per_entry_and_points_at_the_heading(self):
        with open(ROSTER, encoding='utf-8') as f:
            lines = f.read().split('\n')
        for e in self.r['entries']:
            s = self.r['src'][e['id']]
            self.assertEqual(s['doc'], 'docs/content/ENEMY_ROSTER.md')
            self.assertIn(f'`{e["id"]}`', lines[s['line'] - 1])
            self.assertTrue(s['section'].startswith('二') or s['section'].startswith('一') or s['section'])
            self.assertIn(e['id'], s['section'])


class FollowersTest(unittest.TestCase):
    def test_followers_are_data_driven_and_only_difference(self):
        r = enemies.convert(first=20, followers=True, net=False)
        rep = diff.compare_entries(r['entries'], engine_rows())
        # 引擎現有的 enemies.json 是跟班加進腳本（M2-enemy-encounter 第 5 項，「只改腳本、不產生資料」）之前產生的，沒有 attached 與 overlay 兵種
        paths = sorted((row['id'], p) for row in rep['rows'] for p, _, _ in row['diffs'])
        self.assertEqual(paths, [('en_kl_swordmaster', 'attached'), ('en_sb_sergeant', 'attached')])
        self.assertEqual(sorted(rep['only_mine']), ['en_kl_flying_sword', 'en_sb_drone'])
        self.assertEqual(sorted(r['followers_added']), ['en_kl_flying_sword', 'en_sb_drone'])
        for i in r['followers_added']:
            self.assertEqual(r['src'][i]['doc'], 'tools/import/dict/enemy_followers.json')

    def test_overlay_entries_valid(self):
        r = enemies.convert(followers=True)
        table = schema.load_schema('enemy')
        for e in r['entries']:
            if e['id'] in r['followers_added']:
                self.assertEqual(schema.check_entry(table, e), [], e['id'])
                self.assertEqual(e['position']['size'], 'overlay')


class FullRunTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = enemies.convert()
        cls.v = enemies.validate(cls.r)

    def test_every_written_entry_passes_schema(self):
        t = schema.load_schema('enemy')
        for e in self.v['entries']:
            self.assertEqual(schema.check_entry(t, e), [], e['id'])

    def test_no_silent_loss(self):
        """文件的每個 en_ 標題只有四種下場：進包、略過（有理由）、沒進包（有問題清單）、不存在（不允許）。"""
        wrote = {e['id'] for e in self.v['entries']}
        skipped, rejected = set(self.r['skipped']), set(self.v['rejected'])
        for i in self.r['doc_ids']:
            self.assertIn(i, wrote | skipped | rejected, i)
        self.assertFalse(wrote & skipped)
        self.assertFalse(wrote & rejected)
        for i, v in self.v['rejected'].items():
            self.assertTrue(v['problems'], i)

    def test_every_entry_has_source(self):
        for e in self.v['entries']:
            s = self.v['src'][e['id']]
            self.assertTrue(s['doc'] and s['section'] and 'line' in s)

    def test_matches_engine_except_known_causes(self):
        """整份比對：除了跟班（attached）與設計書改過字的幾處，和引擎一樣。這幾處逐筆列出來，改了名冊或引擎就會在這裡看見。"""
        real = [e for e in self.r['entries'] if e['id'] not in set(self.r['net_ids'])]   # 網內類（IMP-12）另在 test_net_batch.py 比
        rep = diff.compare_entries(real, engine_rows())
        got = sorted((row['id'], re.sub(r'\[\d+\]', '[]', p)) for row in rep['rows'] for p, _, _ in row['diffs'])
        self.assertEqual(got, sorted([
            ('en_sb_sergeant', 'attached'), ('en_kl_swordmaster', 'attached'), ('en_kd_director', 'attached'), ('en_bs_handler', 'attached'), ('en_dj_dronecircle', 'attached'),
            ('en_orihime_spider', 'signature[].text'), ('en_honey_head', 'desc'), ('en_chrome_roadhunter', 'signature[].text'), ('en_grd_caller', 'signature[].text'),
            ('en_grd_caller', 'defeat'),   # IMP-18：「地下 lesson／公司 exposed」寫成 [lesson, exposed]（引擎暫定資料只有一個）
        ]))

    def test_pack_roundtrip_is_loadable_shape(self):
        p = pack.new_pack('import_test', 'import 測試', role='base', content={'enemy': self.v['entries']})
        d = json.loads(pack.pack_to_json(p))
        self.assertEqual(pack.manifest_problems(d), [])
        self.assertEqual(len(d['content']['enemy']), len(self.v['entries']))

    def test_writes_files_with_batch_header(self):
        with tempfile.TemporaryDirectory() as d:
            enemies.main(['--out', d, '--first', '5', '--no-followers'])
            for n in ('enemy.json', 'enemy.src.json', 'enemy.unresolved.json'):
                self.assertTrue(os.path.exists(os.path.join(d, n)), n)
            with open(os.path.join(d, 'enemy.src.json'), encoding='utf-8') as f:
                s = json.load(f)
            self.assertEqual(s['_batch']['batch'], 2)
            self.assertEqual(s['_batch']['tool'], 'tools/import/enemies.py')
            self.assertEqual(len(s) - 1, 5)


class ParserUnitTest(unittest.TestCase):
    def test_grades_and_position(self):
        self.assertEqual(enemies.grades('II～V'), [2, 5])
        self.assertEqual(enemies.grades('III'), [3, 3])
        with self.assertRaises(enemies.Unresolved):
            enemies.grades('六級')
        self.assertEqual(enemies.position('1～2'), [1, 2])
        self.assertEqual(enemies.position('3'), [3])

    def test_mods(self):
        self.assertEqual(enemies.mods('照表。'), {})
        self.assertEqual(enemies.mods('生命 ×1.1、護甲 +2、迴避 −1。重盾'), {'hp': 1.1, 'armor': 2, 'evade': -1})
        self.assertEqual(enemies.mods('攻擊 +1、敏感度 40。'), {'attack': 1, 'sensitivity': 40})

    def test_unknown_weapon_word_is_reported_not_guessed(self):
        r = enemies.weapons_of('光劍（星際的），物理。', [])
        self.assertEqual(r[0], [])
        self.assertEqual(len(r[1]), 1)


if __name__ == '__main__':
    unittest.main()
