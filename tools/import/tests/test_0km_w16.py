"""0km-W16：敵人 tags（dict/enemy_tags.json → enemy.tags）。依據 dev/work/0km-plan.md G9、3.15。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
sys.path.insert(0, IMPORT)

import enemies  # noqa: E402


class EnemyTags(unittest.TestCase):
    def test_add_tags(self):
        es = [{'id': 'en_ghost_wreck'}, {'id': 'en_ng_lace_black', 'tags': ['pleasure_foe']}, {'id': 'en_ghost_ship'}]
        self.assertEqual(enemies.add_tags(es), 2)
        self.assertEqual(es[0]['tags'], ['pleasure_foe'])
        self.assertEqual(es[1]['tags'], ['pleasure_foe'])   # 不重複
        self.assertNotIn('tags', es[2])

    def test_pack_has_tags(self):
        with open(os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json'), encoding='utf-8') as f:
            es = json.load(f)['content']['enemy']
        have = {e['id'] for e in es if e.get('tags')}
        self.assertEqual(have, set(enemies.TAGS_DATA))


if __name__ == '__main__':
    unittest.main()
