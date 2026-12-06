"""IMP-48：BOND_QUESTS「解鎖的日子」表 → npc_life 的 nl_bq_* 列（IMP-38 Q-F）。

規格：BOND_QUESTS 1.5 節、NPC_SYSTEM 9.2 節；dev/work/IMP-48.md。
前提：out/ 已經跑過 build_all（要 quest.json、npc.json、npc_life.json）。
"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import bond_life  # noqa: E402
import build_all  # noqa: E402
from lib import pack, schema  # noqa: E402

OUT = os.path.join(IMPORT, 'out')
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))


def _rows():
    es, src = pack.read_kind(OUT, 'npc_life')
    return [e for e in es if e['id'].startswith('nl_bq_')], src


class TestParseRow(unittest.TestCase):
    def _row(self, rid, who, cond, p, res, extra=''):
        return {'cells': [f'`{rid}` 名稱{extra}', who, cond, p, res], 'line': 1, 'section': 's'}

    def test_basic(self):
        row, why = bond_life.parse_row(self._row('nl_bq_x_a', '甲', '`bq_x_end_a`', '20%', '近況：「一句話。」不發貼文', '（`tendency:野外`、`cooldown_days` 5）'))
        self.assertIsNone(why)
        self.assertEqual((row['id'], row['p'], row['tags'], row['cooldown_days']), ('nl_bq_x_a', 0.2, ['tendency:野外'], 5))
        self.assertEqual(row['requires'], {'flags': ['bq_x_end_a']})
        self.assertNotIn('intimate', row)
        self.assertNotIn('_post', row)

    def test_two_flags(self):
        row, _ = bond_life.parse_row(self._row('nl_bq_x_a', '甲', '`cp_x_end_a` 且 `bq_x_life_on`', '15%', '近況：「一句話。」不發貼文'))
        self.assertEqual(row['requires']['flags'], ['cp_x_end_a', 'bq_x_life_on'])

    def test_bad_probability(self):
        row, why = bond_life.parse_row(self._row('nl_bq_x_a', '甲', '`f`', '很高', '近況：「一句話。」不發貼文'))
        self.assertIsNone(row)
        self.assertIn('機率', why)

    def test_bad_paren(self):
        row, why = bond_life.parse_row(self._row('nl_bq_x_a', '甲', '`f`', '20%', '近況：「一句話。」不發貼文', '（亂寫）'))
        self.assertIsNone(row)


class TestFeed(unittest.TestCase):
    NAMES = {'甲': 'npc_a', '乙': 'npc_b'}

    def _f(self, post):
        return bond_life.build_feed(post, '甲', 'npc_a', self.NAMES, {'b': 'npc_b'})

    def test_self_post(self):
        self.assertEqual(self._f('甲發「今天很好。」（3 小時後）'), {'who': 'npc_a', 'as': 'party', 'text': '今天很好。', 'delay_hours': 3})

    def test_photo(self):
        f = self._f('甲發一張外套的照片，配「補好了。」（4 小時後）')
        self.assertEqual(f['text'], '補好了。〔影像：外套的照片〕')

    def test_other_npc_with_audience(self):
        f = self._f('乙發「好看。」（6 小時後，`audience: { knows: b }`）')
        self.assertEqual((f['who'], f['as'], f['audience']), ('npc_b', 'party', {'knows': 'npc_b'}))

    def test_passerby(self):
        f = self._f('路人看到她站在門口（6 小時後）')
        self.assertEqual((f['who'], f['as'], f['delay_hours']), ('passerby', 'witness', 6))
        f = self._f('路人發「她笑了。」')
        self.assertEqual((f['who'], f['as'], f['text']), ('passerby', 'witness', '她笑了。'))


class TestConvertedRows(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows, cls.src = _rows()
        cls.quests = pack.read_kind(OUT, 'quest')[0]
        cls.npcs = {n['id'] for n in pack.read_kind(OUT, 'npc')[0]}
        with open(os.path.join(ROOT, 'docs', 'content', 'BOND_QUESTS.md'), encoding='utf-8') as f:
            cls.doc = f.read()

    def test_count_matches_doc(self):
        in_doc = len(set(re.findall(r'^\| `(nl_bq_[a-z0-9_]+)`', self.doc, re.M)))
        self.assertGreaterEqual(in_doc, 100)
        self.assertEqual(len(self.rows), in_doc)

    def test_each_line_has_rows(self):
        by = {}
        for r in self.rows:
            by.setdefault(r['who'][0], []).append(r)
        self.assertGreaterEqual(len(by), 40)
        for who, rs in by.items():
            self.assertTrue(2 <= len(rs) <= 3, who)

    def test_all_valid_and_not_intimate(self):
        table = schema.load_schema('npc_life')
        for r in self.rows:
            self.assertEqual(schema.check_entry(table, r), [], r['id'])
            self.assertNotIn('intimate', r, r['id'])
            self.assertTrue(0.15 <= r['p'] <= 0.3, r['id'])
            self.assertTrue(5 <= r.get('cooldown_days', 0) <= 14, r['id'])
            self.assertTrue(set(r['result']) <= {'news', 'feed'}, r['id'])

    def test_who_exist_and_conditions_are_set_by_quests(self):
        blob = json.dumps(self.quests, ensure_ascii=False)
        for r in self.rows:
            self.assertEqual(len(r['who']), 1)
            self.assertIn(r['who'][0], self.npcs, r['id'])
            for f in r['requires']['flags']:
                self.assertIn(f'"{f}"', blob, f'{r["id"]} 的旗標 {f} 沒有任何任務設它')

    def test_source_recorded(self):
        for r in self.rows:
            s = self.src[r['id']]
            self.assertEqual(s['doc'], 'docs/content/BOND_QUESTS.md')
            self.assertIn('解鎖的日子', s['section'])
            self.assertGreater(s['line'], 0)

    def test_sample_row(self):
        r = next(e for e in self.rows if e['id'] == 'nl_bq_mugi_roof')
        self.assertEqual(r['who'], ['npc_xiaomai'])
        self.assertEqual(r['requires'], {'flags': ['bq_mugi_end_sky']})
        self.assertEqual(r['tags'], ['tendency:野外'])
        self.assertEqual(r['cooldown_days'], 5)
        self.assertEqual(r['result']['feed'][0], {'who': 'npc_xiaomai', 'as': 'party', 'text': '水塔頂的風今天剛好。', 'delay_hours': 3})

    def test_legacy_rows_kept(self):
        es, _ = pack.read_kind(OUT, 'npc_life')
        ids = {e['id'] for e in es}
        self.assertTrue({'nl_poached', 'nl_relation'} <= ids)

    def test_no_unresolved(self):
        with open(os.path.join(OUT, 'npc_life.unresolved.json'), encoding='utf-8') as f:
            d = json.load(f)
        self.assertEqual(d['unresolved'], [])
        self.assertEqual(d['rejected'], {})


class TestPipeline(unittest.TestCase):
    def test_step_after_legacy_copy(self):
        names = [(s, tuple(a)) for s, a in build_all.STEPS]
        self.assertIn(('bond_life.py', ()), names)
        self.assertGreater(names.index(('bond_life.py', ())), names.index(('legacy_copy.py', ())))
        self.assertGreater(names.index(('bond_life.py', ())), names.index(('quests.py', ())))

    def test_idempotent(self):
        import tempfile, shutil
        with tempfile.TemporaryDirectory() as d:
            for k in ('quest', 'npc', 'npc_life'):
                for suf in ('.json', '.src.json'):
                    shutil.copy(os.path.join(OUT, k + suf), os.path.join(d, k + suf))
            a = bond_life.apply(d)
            b = bond_life.apply(d)
            self.assertEqual(a['total'], b['total'])
            self.assertEqual(a['added'], b['added'])


if __name__ == '__main__':
    unittest.main()
