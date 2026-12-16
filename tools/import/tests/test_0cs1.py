"""0cs-1B：LIFE 8.2.1 → city_event 轉換器（直接讀設計書，不依賴 out/ 與正式包）。
不變式 3649：LIFE 8.2.1 轉出 14 筆、id 與工單一致、沒有 unresolved；區與區域狀態與輿論卡都查得到；缺欄的樣本整筆放著。"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)
sys.path.insert(0, os.path.dirname(IMPORT))

import city_events  # noqa: E402

IDS = ['new_year', 'scarlet_night', 'council', 'sakura_fest', 'contract_season', 'flood', 'summer_fest', 'armistice',
       'masquerade', 'bead_night', 'miss_coast', 'graduation', 'sandstorm', 'pink_night']


class CityEventsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = city_events.convert()
        cls.by = {e['id']: e for e in cls.r['entries']}

    def test_fourteen_and_clean(self):
        self.assertEqual(sorted(self.by), sorted(IDS))
        self.assertEqual(self.r['unresolved'], [])

    def test_every_entry_has_source(self):
        for i in IDS:
            s = self.r['src'][i]
            self.assertEqual(s['doc'], 'docs/world/LIFE.md')
            self.assertGreater(s['line'], 0)

    def test_fields(self):
        b = self.by
        self.assertEqual(b['flood']['days'], [2, 4])
        self.assertEqual(b['sandstorm']['days'], [1, 3])
        self.assertEqual(b['scarlet_night']['soon_flags'], ['city_event:hiyasai_eve'])
        self.assertEqual(b['council']['soon_flags'], ['city_event:council'])
        self.assertEqual(b['new_year']['start'], {'every_days': 120, 'first_day': 1})
        self.assertEqual(b['sandstorm']['cooldown_days'], 30)
        self.assertEqual(b['sandstorm']['states'], [{'state': 'sandstorm'}])
        self.assertNotIn('districts', b['contract_season'])
        self.assertNotIn('start', b['pink_night'])
        # 使用者 2026-12-16 裁決：櫻祭看親衛隊、假面夜看夜宴社，好感 ≥ 30 時每天 3%
        for k, f in (('scarlet_night', 'doujin'), ('sakura_fest', 'guard'), ('masquerade', 'banquet')):
            self.assertEqual(b[k]['start'], {'when': {'kind': 'favor', 'key': f, 'min': 30}, 'chance': 0.03})
        self.assertNotIn('announce_days', b['new_year'])  # 沒寫不補預設
        self.assertEqual(b['graduation']['districts'], ['sakuramachi'])
        self.assertNotIn('states', b['graduation'])

    def test_states_need_districts(self):
        for e in self.r['entries']:
            if e.get('states'):
                self.assertTrue(e.get('districts'), e['id'])

    def test_bad_rows_are_held(self):
        with open(os.path.join(city_events.ROOT, city_events.DOC), encoding='utf-8') as f:
            text = f.read()
        bad = text.replace('`rustbelt` | `sandstorm`', '`nowhere` | `sandstorm`', 1)
        self.assertNotEqual(bad, text)
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'docs', 'world')
            os.makedirs(p)
            with open(os.path.join(p, 'LIFE.md'), 'w', encoding='utf-8') as f:
                f.write(bad)
            r = city_events.convert(d)
        self.assertEqual(len(r['entries']), 13)
        self.assertEqual([u['id'] for u in r['unresolved']], ['sandstorm'])
        self.assertTrue(r['unresolved'][0]['hold'])


if __name__ == '__main__':
    unittest.main()
