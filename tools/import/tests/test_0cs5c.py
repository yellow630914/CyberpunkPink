"""0cs-5C：競技場的內容與 facility.py 的 arena 欄位原樣帶過。
不變式 3661（0cs-5C）：SITES 16 功能欄的 `arena: { … }` 所有鍵原樣進設施種類；讀不出來記 unresolved、不帶 arena；
SITES 13.4 的場地六張（網內 4、現實 2）與名次表過欄位表；LEWD_SYSTEM 6.3 的 venues 表補到現有十二位常客。"""
import os
import re
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import arena_fields  # noqa: E402
import facility  # noqa: E402
import legacy_copy  # noqa: E402
from tests.helpers import ROOT  # noqa: E402

HEAD = '## 16. 設施總表\n\n### 16.3 睡、吃、玩\n\n| 設施 | id | 功能 | 出現在哪些區 | 營業時段 | 出處 |\n|---|---|---|---|---|---|\n'
KO = ("`arena: { rule: 'ko', mode: 'net', fee: 50, grades: [1, 2, 3, 4, 5], fields: ['field_a'], stake_max: 100, tags: ['tg_x'], "
      "ladder: { ranks: [{ name: '冠軍', wins: 30 }, { name: '見習, a: b', wins: 1 }], prize: [40000, 400] } }`")


def conv(rows: str) -> dict:
    f = tempfile.NamedTemporaryFile('w', suffix='.md', delete=False, encoding='utf-8')
    f.write(HEAD + rows)
    f.close()
    try:
        return facility.convert(f.name)
    finally:
        os.unlink(f.name)


class ArenaPassThrough(unittest.TestCase):
    def test_all_keys_pass_through(self):
        r = conv(f'| **競技場** | `ring_net` | 戰鬥（{KO}） | 某區 | 夜晚 | x |\n')
        e = r['entries'][0]
        self.assertEqual(e['arena'], {
            'rule': 'ko', 'mode': 'net', 'fee': 50, 'grades': [1, 2, 3, 4, 5], 'fields': ['field_a'], 'stake_max': 100, 'tags': ['tg_x'],
            'ladder': {'ranks': [{'name': '冠軍', 'wins': 30}, {'name': '見習, a: b', 'wins': 1}], 'prize': [40000, 400]},
        })
        self.assertEqual([u for u in r['unresolved'] if u['id'] == 'ring_net' and u['class'] == 'invalid'], [])

    def test_old_grades_only_form_unchanged(self):
        r = conv('| **擂台** | `ring` | 戰鬥（`arena: { grades: [2, 4] }`）；下注 | 某區 | 夜晚 | x |\n')
        self.assertEqual(r['entries'][0]['arena'], {'grades': [2, 4]})

    def test_unparsable_is_reported_and_not_carried(self):
        r = conv("| **擂台** | `ring` | 戰鬥（`arena: { rule: ko }`） | 某區 | 夜晚 | x |\n")
        self.assertNotIn('arena', r['entries'][0])
        bad = [u for u in r['unresolved'] if u['id'] == 'ring' and u['class'] == 'invalid']
        self.assertEqual(len(bad), 1)
        self.assertFalse(bad[0]['hold'])
        self.assertIn('arena', bad[0]['reason'])

    def test_passes_facility_schema(self):
        r = conv(f'| **競技場** | `ring_net` | 戰鬥（{KO}） | 某區 | 夜晚 | x |\n')
        self.assertNotIn('ring_net', facility.validate(r)['rejected'])

    def test_real_arena_row_unchanged(self):
        e = next(x for x in facility.convert()['entries'] if x['id'] == 'arena')
        self.assertEqual(e['arena'], {'grades': [1, 2, 3]})


class Content(unittest.TestCase):
    def test_six_fields_from_design_doc(self):
        r = arena_fields.convert()
        self.assertEqual(r['unresolved'], [])
        ok, rejected, checked = arena_fields.validate_schema(r)
        self.assertTrue(checked)
        self.assertEqual(rejected, {})
        by = {e['id']: e for e in ok}
        self.assertEqual(len(by), 6)
        self.assertEqual(sorted(i for i, e in by.items() if e['mode'] == 'net'),
                         ['field_net_bridge', 'field_net_open', 'field_net_pillars', 'field_net_terrace'])
        self.assertEqual(sorted(i for i, e in by.items() if e['mode'] == 'meat'), ['field_crates', 'field_open'])
        for e in by.values():
            self.assertIn('cover', e)
            if e['mode'] == 'net':
                self.assertTrue(e.get('nodes'), e['id'])
        self.assertEqual(by['field_open']['cover'], {'ally': [0, 0, 0, 0], 'foe': [0, 0, 0, 0]})   # 現在的空場
        for i, s in r['src'].items():
            self.assertEqual(s['doc'], 'docs/world/SITES.md')

    def test_ladder_table_matches_the_arena_literal(self):
        with open(os.path.join(ROOT, 'docs', 'world', 'SITES.md'), encoding='utf-8') as f:
            doc = f.read()
        lit = re.search(r'^arena: (\{ rule: \'ko\'.*\})$', doc, re.M)
        self.assertIsNotNone(lit)
        a = facility.parse_js_object(lit.group(1))
        self.assertEqual((a['rule'], a['mode'], a['fee']), ('ko', 'net', 50))
        ranks, prize = a['ladder']['ranks'], a['ladder']['prize']
        self.assertEqual(len(ranks), 5)
        self.assertEqual(len(prize), 5)
        wins = [x['wins'] for x in ranks]
        self.assertEqual(wins, sorted(wins, reverse=True))   # 由高到低
        self.assertEqual(len(set(wins)), 5)
        self.assertEqual(prize, [40000, 13000, 4000, 1200, 400])   # LIFE 1.3：V～I 級一件中型委託的個人收入
        rows = re.findall(r'^\| (\d) \| (\S+) \| (\d+) \| (\d+) \|', doc, re.M)
        self.assertEqual([(n, int(w), int(p)) for _, n, w, p in rows], [(x['name'], x['wins'], q) for x, q in zip(ranks, prize)])

    def test_arena_foe_venues_from_lewd_table(self):
        v = legacy_copy.parse_arena_venues()
        res = legacy_copy.convert()['arena_foe']
        entries, src = res
        self.assertEqual(len(entries), 12)
        self.assertEqual(sorted(v), sorted(e['id'] for e in entries))
        for e in entries:
            self.assertEqual(e['venues'], ['arena'], e['id'])
            self.assertEqual(src[e['id']]['doc'], 'docs/systems/LEWD_SYSTEM.md')
            self.assertGreater(src[e['id']]['line'], 0)


if __name__ == '__main__':
    unittest.main()
