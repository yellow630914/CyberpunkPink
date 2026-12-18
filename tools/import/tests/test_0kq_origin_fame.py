"""0kq-XB：歡場、櫻町的固定豔名只進正式包（dict/origin_fame.json → legacy_copy.apply_fame），engine/data 的出身不寫 fame。"""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))

import legacy_copy  # noqa: E402


class OriginFame(unittest.TestCase):
    def test_fame_only_in_the_pack(self):
        with open(os.path.join(legacy_copy.DATA, 'rules', 'origins.json'), encoding='utf-8') as f:
            raw = {e['id']: e for e in json.load(f)}
        self.assertTrue(all('fame' not in e for e in raw.values()))   # CORE_PACK 沒有街區：fame 寫進去會讓只載核心包的世界載入失敗
        got = {e['id']: e for e in legacy_copy.convert()['origin'][0]}
        self.assertEqual(got['pleasure']['fame'], {'kabuki42': 10})
        self.assertEqual(got['sakura']['fame'], {'sakuramachi': 5})
        self.assertEqual([i for i, e in got.items() if 'fame' in e], ['pleasure', 'sakura'])

    def test_tendency_is_in_engine_data(self):
        with open(os.path.join(legacy_copy.DATA, 'rules', 'origins.json'), encoding='utf-8') as f:
            raw = {e['id']: e for e in json.load(f)}
        for oid in ('pleasure', 'sakura'):
            self.assertEqual(raw[oid]['tendency'], {'axes': {'costume': 1}})
            self.assertNotIn('未生效', raw[oid]['class_note'])


if __name__ == '__main__':
    unittest.main()
