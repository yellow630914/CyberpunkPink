"""0bv：start_position 的體位名換成體位 id（lib/start_position.py）；正式包沒有剩下的名字。

規格：DATA 第 4 節 adult_scene；ADULT_EVENTS 第 6 點；dev/work/0bv-quest-start-position.md。
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')
sys.path.insert(0, IMPORT)

from lib import start_position as sp  # noqa: E402

POS = [{'id': 'pos_kneel', 'name': '跪姿'}, {'id': 'pos_wall', 'name': '靠牆'}, {'id': 'pos_69', 'name': '69'}]


def _content():
    return {
        'position': [dict(p) for p in POS],
        'quest': [{'id': 'q', 'nodes': [{'id': 'n', 'options': [
            {'label': 'a', 'adult_scene': {'start_position': '跪姿'}},
            {'label': 'b', 'adult_scene': {'start_position': '靠牆；她用主播的明亮聲音一直講到最後一句'}},
            {'label': 'c', 'adult_scene': {'start_position': '靠牆（背貼著牆）'}},
            {'label': 'd', 'adult_scene': {'start_position': 'pos_kneel'}},
            {'label': 'e', 'adult_scene': {'start_position': '不存在'}},
        ]}]}],
        'event': [{'id': 'e1', 'stages': [{'adult_scene': {'start_position': '69'}}]}],
    }


class Resolve(unittest.TestCase):
    def test_resolve(self):
        by_name = {p['name']: p['id'] for p in POS}
        ids = {p['id'] for p in POS}
        self.assertEqual(sp.resolve('跪姿', by_name, ids), 'pos_kneel')
        self.assertEqual(sp.resolve('pos_wall', by_name, ids), 'pos_wall')
        self.assertEqual(sp.resolve('靠牆；她', by_name, ids), 'pos_wall')
        self.assertEqual(sp.resolve('靠牆（背貼著牆）', by_name, ids), 'pos_wall')
        self.assertEqual(sp.resolve('69', by_name, ids), 'pos_69')
        self.assertIsNone(sp.resolve('不存在', by_name, ids))
        self.assertIsNone(sp.resolve('', by_name, ids))

    def test_normalize_replaces_and_records(self):
        c = _content()
        r = sp.normalize(c)
        opts = c['quest'][0]['nodes'][0]['options']
        self.assertEqual([o['adult_scene']['start_position'] for o in opts], ['pos_kneel', 'pos_wall', 'pos_wall', 'pos_kneel', '不存在'])
        self.assertEqual(c['event'][0]['stages'][0]['adult_scene']['start_position'], 'pos_69')
        # 紀錄：換掉的逐筆（原值、新值）；本來就是 id 的不記；對不上的記在 unresolved、原樣留著
        self.assertEqual([(x['from'], x['to']) for x in r['records']], [('跪姿', 'pos_kneel'), ('靠牆；她用主播的明亮聲音一直講到最後一句', 'pos_wall'), ('靠牆（背貼著牆）', 'pos_wall'), ('69', 'pos_69')])
        self.assertEqual([x['from'] for x in r['unresolved']], ['不存在'])

    def test_no_position_kind_leaves_everything(self):
        c = {'quest': [{'id': 'q', 'adult_scene': {'start_position': '跪姿'}}]}
        r = sp.normalize(c)
        self.assertEqual(c['quest'][0]['adult_scene']['start_position'], '跪姿')
        self.assertEqual(len(r['unresolved']), 1)


class FormalPack(unittest.TestCase):
    def test_no_names_left(self):
        with open(PACK, encoding='utf-8') as fh:
            pack = json.load(fh)
        ids = {p['id'] for p in pack['content']['position']}
        seen = []

        def walk(o, where):
            if isinstance(o, dict):
                v = o.get('start_position')
                if isinstance(v, str):
                    seen.append((where, v))
                for k, x in o.items():
                    walk(x, where)
            elif isinstance(o, list):
                for x in o:
                    walk(x, where)

        for kind, es in pack['content'].items():
            if kind == 'position':
                continue
            for e in es:
                walk(e, f'{kind}:{e.get("id")}')
        self.assertGreaterEqual(len(seen), 250)
        self.assertEqual([x for x in seen if x[1] not in ids], [])


if __name__ == '__main__':
    unittest.main()
