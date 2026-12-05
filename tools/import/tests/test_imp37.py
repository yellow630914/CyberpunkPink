"""IMP-37：風格欄位的中文名換成 id（dev/work/IMP-37.md）。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

from lib import style_ids  # noqa: E402
from lib.ev_cond import parse_cond  # noqa: E402


class StyleIds(unittest.TestCase):
    def test_map_matches_style_tags_json(self):
        with open(style_ids.STYLE_TAGS, encoding='utf-8') as f:
            rows = json.load(f)
        self.assertEqual(style_ids.name_to_id(), {r['name']: r['id'] for r in rows})
        self.assertEqual(len(rows), 23)

    def test_unknown_kept(self):
        self.assertEqual(style_ids.style_id('公司配發'), '公司配發')
        self.assertEqual(style_ids.style_id('goth'), 'goth')

    def test_condition_names_become_ids(self):
        self.assertEqual(parse_cond('style { tag: 歡場, min: 1 }'), {'kind': 'style', 'tag': 'nightlife', 'min': 1})
        self.assertEqual(parse_cond('style { tag: 女僕 }')['tag'], 'maid')
        r = parse_cond('any [ style { tag: 高訂 }, style { tag: 哥德 }, flag { key: st:party_invite } ]')
        self.assertEqual([x.get('tag') for x in r['of'][:2]], ['couture', 'goth'])
        self.assertEqual(parse_cond('style { tag: vtuber }')['tag'], 'vtuber')


class SkinStyle(unittest.TestCase):
    def test_skin_style_is_id(self):
        import json as _j
        with open(os.path.join(os.path.dirname(HERE), 'out', 'skin.json'), encoding='utf-8') as f:
            skins = _j.load(f)
        ids = set(style_ids.name_to_id().values())
        bad = [s['id'] for s in skins if s.get('style') not in ids and s.get('style') != 'custom']
        self.assertEqual(bad, [])
        self.assertEqual(next(s for s in skins if s['id'] == 'skin_default_avatar')['style'], 'street')


if __name__ == '__main__':
    unittest.main()
