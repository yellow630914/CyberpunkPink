"""事件整批轉換的測試（IMP-25）：文字工具、結構讀取、效果小句、地點與條件、整批輸出（欄位表、引用、出處、對帳）。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

from lib import refs, schema  # noqa: E402
from lib.ev_clauses import build_rules, parse_clause, parse_scene  # noqa: E402
from lib.ev_lang import LangError, parse_dsl, parse_loose, split_top, to_int  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.ev_parse import split_levels, split_option  # noqa: E402
from lib.ev_where import parse_type, parse_where  # noqa: E402
import events  # noqa: E402
import defeat  # noqa: E402

NAMES = Names()
RULES = build_rules(NAMES)
D = json.load(open(os.path.join(IMPORT, 'dict', 'events.json'), encoding='utf-8'))['_meta']


def clause(t):
    return parse_clause(t, NAMES, {}, RULES)


class Lang(unittest.TestCase):
    def test_split_top_keeps_brackets(self):
        self.assertEqual(split_top('a、b（c、d）、`e、f`', '、'), ['a', 'b（c、d）', '`e、f`'])

    def test_to_int_minus_and_comma(self):
        self.assertEqual(to_int('−1,000'), -1000)
        self.assertEqual(to_int('+5'), 5)
        with self.assertRaises(LangError):
            to_int('五')

    def test_dsl(self):
        self.assertEqual(parse_dsl('sink +2'), {'kind': 'sink', 'amount': 2})
        self.assertEqual(parse_dsl('time +4'), {'kind': 'time', 'hours': 4})
        self.assertEqual(parse_dsl('hostility hizakura −5'), {'kind': 'hostility', 'key': 'hizakura', 'amount': -5})
        self.assertEqual(parse_dsl('flag x'), {'kind': 'flag', 'key': 'x', 'value': True})
        self.assertEqual(parse_dsl('cred −1,000'), {'kind': 'cred', 'amount': -1000})
        self.assertEqual(parse_dsl('district_state { state: festival, hours: 6 }'), {'kind': 'district_state', 'state': 'festival', 'hours': 6})
        with self.assertRaises(LangError):
            parse_dsl('sink 很多')

    def test_loose(self):
        self.assertEqual(parse_loose('{ a: 1, b: [x, y], c: true }'), {'a': 1, 'b': ['x', 'y'], 'c': True})
        with self.assertRaises(LangError):
            parse_loose('{ a: 1 ')


class Parse(unittest.TestCase):
    def test_levels(self):
        self.assertEqual(split_levels('大成功，A；成功，B；失敗／大失敗，C'), [(['critical'], 'A'), (['success'], 'B'), (['fail', 'fumble'], 'C')])
        self.assertEqual(split_levels('成功不變；失敗 `sink +1`'), [(['success'], '不變'), (['fail'], '`sink +1`')])
        self.assertEqual(split_levels('鄰里 −1'), [(['any'], '鄰里 −1')])

    def test_option_split(self):
        self.assertEqual(split_option('修好它（機械 13）：大成功，A')[:2], ('修好它（機械 13）', '大成功，A'))
        self.assertEqual(split_option('和他合照（表演 13）。大成功：A；成功：B')[:2], ('和他合照（表演 13）', '大成功：A；成功：B'))


class Clauses(unittest.TestCase):
    def test_numbers(self):
        r = clause('鄰里 +2')
        self.assertEqual(r.effects, [{'kind': 'neighborhood', 'amount': 2}])
        r = clause('帳單 +20（房租那一項）')
        self.assertEqual(r.effects, [{'kind': 'bill', 'amount': 20, 'name': '房租', 'weeks': 1, 'pay': 'either'}])   # BN12：新項目補預設的 weeks、pay
        r = clause('時間 +1 小時')
        self.assertEqual(r.effects, [{'kind': 'time', 'hours': 1}])
        r = clause('現金 40')
        self.assertEqual(r.effects, [{'kind': 'cash', 'amount': 40}])

    def test_keyed(self):
        r = clause('孤星連好感 −3')
        self.assertEqual(r.effects, [{'kind': 'favor', 'key': NAMES.faction('孤星連'), 'amount': -3}])
        r = clause('`$a` 的親密度 +3')
        self.assertEqual(r.effects, [{'kind': 'affinity', 'key': '$a', 'amount': 3}])
        r = clause('旗標 `elder_balloon`')
        self.assertEqual(r.effects, [{'kind': 'flag', 'key': 'elder_balloon', 'value': True}])

    def test_unknown_names_are_reported_not_guessed(self):
        r = clause('不存在勢力好感 +3')
        self.assertEqual(r.effects, [])
        self.assertTrue(r.problems and r.problems[0]['class'] == 'dict-miss')
        r = clause('物品：沒有這個東西的名字')
        self.assertEqual(r.effects, [])
        self.assertTrue(r.problems)

    def test_bare_affinity_is_not_guessed(self):
        r = clause('親密度 +2')
        self.assertEqual(r.effects, [])
        self.assertTrue(r.problems)

    def test_missing_required_fields_are_reported(self):
        for t in ('記憶', '素材一段', '零件：I 級一件'):
            r = clause(t)
            self.assertEqual(r.effects, [], t)
            self.assertTrue(r.problems, t)

    def test_narrative_is_counted_not_written(self):
        r = clause('無人機照追')
        self.assertEqual((r.effects, r.problems), ([], []))
        self.assertEqual(r.narrative, ['無人機照追'])

    def test_rumor_with_flag(self):
        r = clause('一則傳聞（彈坑灣那一晚的事，旗標 `rumor_crater`）')
        kinds = [e['kind'] for e in r.effects]
        self.assertEqual(sorted(kinds), ['flag', 'rumor'])

    def test_scene_forms(self):
        a = parse_scene('`adult_scene`：when fail、gate fixed、nature forced、role none、goal none、circles [[$pc, $a]]')
        b = parse_scene('`adult_scene`：when=fail、gate=fixed、nature=forced、role=none、goal=none、circles=[[$pc,$a]]')
        c = parse_scene('fail／fixed／forced／none／none／[[$pc, $a]]（說明）')
        self.assertEqual(a, b)
        self.assertEqual(a, c)
        self.assertEqual(a['circles'], [['$pc', '$a']])
        with self.assertRaises(LangError):
            parse_scene('`adult_scene`：gate ai')


class Where(unittest.TestCase):
    def test_street(self):
        w = parse_where('街頭；蜂巢東側；白天。', 'street', NAMES, D)
        self.assertEqual(w.where, {'block': 'b_hive_east'})
        self.assertEqual(w.when, {'time': ['dawn', 'morning', 'noon', 'afternoon']})
        self.assertEqual(w.problems, [])

    def test_weekday_and_night(self):
        w = parse_where('街頭；蜂巢東側；夜或深夜；週一。', 'street', NAMES, D)
        self.assertEqual(w.when['time'], ['prime', 'late'])
        self.assertEqual(w.when['weekday'], [0])

    def test_unreadable_condition_holds(self):
        w = parse_where('街頭；蜂巢東側；風格是高級訂製或哥德。', 'street', NAMES, D)
        self.assertTrue(any(p['hold'] for p in w.problems))

    def test_requires_simple(self):
        w = parse_where('街頭；蜂巢東側；孤星連好感 20 以上。', 'street', NAMES, D)
        self.assertEqual(w.requires, [{'kind': 'favor', 'key': NAMES.faction('孤星連'), 'min': 20}])

    def test_type_line(self):
        t = parse_type('麻煩；權重 3；間隔 7 天。', D)
        self.assertEqual((t['category'], t['weight'], t['repeat_days']), ('trouble', 3, 7))
        self.assertEqual(t['problems'], [])


class Batch(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = events.convert()
        cls.d = defeat.convert()

    def test_every_doc_id_is_in_pack_or_held(self):
        ids = set(events.doc_ids())
        got = {e['id'] for e in self.r['entries']} | {h['id'] for h in self.r['held']} | set(self.r['skipped'])   # BN11：IMP-19 已轉的四件在 skipped
        self.assertEqual(ids, got)
        self.assertEqual(set(self.r['skipped']), events.legacy_ids())
        self.assertEqual(set(defeat.doc_ids()), {e['id'] for e in self.d['entries']} | {h['id'] for h in self.d['held']})

    def test_entries_pass_schema_and_refs(self):
        table = schema.load_schema('event')
        for e in self.r['entries']:
            self.assertEqual(schema.check_entry(table, e), [], e['id'])
        ids = {'faction': set(NAMES.factions.values()), 'npc': NAMES.npc_ids, 'item': set(NAMES.items.values()),
               'district': NAMES.district_ids, 'condition_def': NAMES.condition_ids}
        self.assertEqual(refs.check_refs('event', self.r['entries'], ids), [])
        for e in self.d['entries']:
            self.assertEqual(schema.check_entry(schema.load_schema('defeat_event'), e), [], e['id'])

    def test_src_present(self):
        for e in self.r['entries']:
            s = self.r['src'][e['id']]
            self.assertTrue(s['doc'].startswith('docs/content/') and s['section'] and s['line'] > 0)

    def test_held_entries_have_a_reason(self):
        for h in self.r['held']:
            self.assertTrue([x for x in self.r['unresolved'] if x['id'] == h['id'] and x['hold']], h['id'])
        for h in self.d['held']:
            self.assertTrue([x for x in self.d['unresolved'] if x['id'] == h['id'] and x['hold']], h['id'])

    def test_no_entry_in_both(self):
        self.assertFalse({e['id'] for e in self.r['entries']} & {h['id'] for h in self.r['held']})

    def test_unresolved_rows_are_well_formed(self):
        for x in self.r['unresolved'] + self.d['unresolved']:
            self.assertTrue(x['class'] and x['reason'] and isinstance(x['hold'], bool))

    def test_fame_with_district_key_needs_district_kind(self):
        """BQ11（IMP-30）：豔名帶區 id 的事件在切片 C 轉出 district 之後進包；key 要是 out/district.json 的區 id，或 'any'（引擎的「任一區」）。"""
        import events as ev_mod
        dist = ev_mod._district_ids()
        if not dist:
            self.skipTest('還沒跑 world_geo.py（out/district.json 不在）')
        for e in self.r['entries']:
            for k in ev_mod._fame_keys(e):
                self.assertTrue(k == 'any' or k in dist, f'{e["id"]} 的豔名 key {k} 不是區')
        held = [h for h in self.r['unresolved'] if h['class'] == 'ref-pending']
        self.assertEqual(held, [], '還有事件因為區 id 查不到被放著')

    def test_options_at_most_four_and_outcomes_shape(self):
        for e in self.r['entries']:
            # ADR 0056：版本物件有 cast 的事件，text 與 options 在 versions 裡（default 一定有）
            # IMP-26B（BQ19）：蠱惑的兩段結構寫成 stages，每一段各自最多 4 個選項；第一段的「順著牠」沒有結果（進第二段）
            lists = [st['options'] for st in e['stages']] if 'stages' in e else [e['options'] if 'options' in e else e['versions']['default']['options']]
            for opts in lists:
                self.assertLessEqual(len(opts), 4)
                for o in opts:
                    oc = o.get('outcomes', {})
                    if 'stages' in e and 'outcomes' not in o:
                        continue
                    if 'check' in o:
                        self.assertNotIn('any', oc)
                    else:
                        self.assertEqual(set(oc), {'any'})


if __name__ == '__main__':
    unittest.main()
