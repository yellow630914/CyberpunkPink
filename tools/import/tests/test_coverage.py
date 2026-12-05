import os
import re
import tempfile
import unittest

from lib import coverage, pack
from tests.helpers import ROSTER, ROOT


class CoverageTest(unittest.TestCase):
    def test_reconcile_both_directions(self):
        doc = {'a': {'line': 1, 'title': 'A'}, 'b': {'line': 2, 'title': 'B'}, 'c': {'line': 3, 'title': 'C'}}
        rep = coverage.reconcile(doc, ['a', 'c', 'x', 'y', 'y'], {'b': '網內類'}, {'x': '跟班'})
        self.assertEqual(rep['both'], 2)
        self.assertEqual([d['id'] for d in rep['doc_only']], ['b'])
        self.assertEqual(rep['unexplained_doc_only'], [])
        self.assertEqual([p['id'] for p in rep['pack_only']], ['x', 'y', 'y'])
        self.assertEqual(rep['unexplained_pack_only'], ['y', 'y'])
        self.assertEqual(rep['duplicate_pack_ids'], ['y'])

    def test_doc_ids_match_raw_scan(self):
        """文件這一邊的 id 和用 grep 式的掃法算出來的一樣（en_ 的 #### 標題，在「六、」之前）。"""
        with open(ROSTER, encoding='utf-8') as f:
            lines = f.read().split('\n')
        stop = next(i for i, l in enumerate(lines) if l.startswith('## 六、'))
        expect = [(m.group(1), i + 1) for i, l in enumerate(lines[:stop]) if (m := re.match(r'^#### .+（`(en_\w+)`）', l))]
        got = coverage.doc_ids('enemy')
        self.assertEqual(list(got), [e[0] for e in expect])
        self.assertEqual([v['line'] for v in got.values()], [e[1] for e in expect])
        self.assertGreater(len(got), 100)
        pr = coverage.doc_ids('pr_opponent')
        self.assertTrue(all(i.startswith('pr_') for i in pr) and pr)
        self.assertFalse(set(got) & set(pr))

    def test_for_kind_from_converter_output(self):
        from enemies import convert, validate
        r = convert(first=20, net=False)
        v = validate(r)
        with tempfile.TemporaryDirectory() as d:
            pack.write_kind(d, 'enemy', v['entries'], v['src'], {'batch': 2})
            import json
            with open(os.path.join(d, 'enemy.unresolved.json'), 'w', encoding='utf-8') as f:
                json.dump({'skipped': r['skipped'], 'rejected': v['rejected']}, f, ensure_ascii=False)
            rep = coverage.for_kind('enemy', d)
        self.assertEqual(rep['both'], 20)
        self.assertEqual(len(rep['pack_only']), 2)            # 軍士長的無人機、劍靈使的飛劍：由 dict/enemy_followers.json 補的
        self.assertEqual(rep['unexplained_pack_only'], [])
        # 只轉前 20 筆時，其餘的文件 id 沒有理由（沒轉到），報告要如實說「沒有理由」，不是默默當成對得上
        self.assertTrue(rep['unexplained_doc_only'])


if __name__ == '__main__':
    unittest.main()
