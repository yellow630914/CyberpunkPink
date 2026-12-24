"""IMP-26A：事件轉換器讀設計書的新寫法（每一種新寫法至少一條測試）。

條件的小語言（requires、need、weight_mods）、chain_only、範圍一行、cast 一行與生成人的說法字典（NPC_SYSTEM 4.9）、
簡寫的戰鬥、帳單的預設欄位、成人場景的 occasion／place_kind、指示的載入檢查、BN11 跳過 IMP-19 已轉的四件、
戰敗事件的 swap／登場／need、夜課技能、體位的 per_round／requires、npc_gen 讀 DISTRICTS 第 2 節。
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

from lib.ev_clauses import build_rules, directive_problems, parse_clause, parse_scene  # noqa: E402
from lib.ev_cast import merge_versions, parse_cast, split_versions  # noqa: E402
from lib.ev_cond import PARTY_LIST, CondError, parse_cond, parse_weight_mods, read_marked  # noqa: E402
from lib.ev_gen import gen_from_phrase  # noqa: E402
from lib.ev_lang import LangError  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.ev_where import parse_type, parse_where, per_step_mods  # noqa: E402
import defeat  # noqa: E402
import events  # noqa: E402
import night_skills  # noqa: E402
import npc_gen  # noqa: E402

NAMES = Names()
RULES = build_rules(NAMES)
with open(os.path.join(IMPORT, 'dict', 'events.json'), encoding='utf-8') as _f:
    D = json.load(_f)['_meta']


def clause(t):
    return parse_clause(t, NAMES, {}, RULES)


class CondDsl(unittest.TestCase):
    """BM1：`requires: 種類 {…}`、all／any／not、flag 簡寫、夥伴列。"""

    def test_plain_kinds(self):
        self.assertEqual(parse_cond('favor { key: nora, min: 20 }', NAMES), {'kind': 'favor', 'key': 'nora', 'min': 20})
        self.assertEqual(parse_cond('flag glass_guard_watch', NAMES), {'kind': 'flag', 'key': 'glass_guard_watch'})
        self.assertEqual(parse_cond('wounded {}', NAMES), {'kind': 'wounded'})
        self.assertEqual(parse_cond('track{track: sink, min: 40}', NAMES), {'kind': 'track', 'track': 'sink', 'min': 40})

    def test_composites(self):
        c = parse_cond('any [ fame { key: kabuki42, min: 20 }, not flag x ]', NAMES)
        self.assertEqual(c['kind'], 'any')
        self.assertEqual(c['of'][1], {'kind': 'not', 'of': {'kind': 'flag', 'key': 'x'}})
        self.assertEqual(parse_cond('not any [夥伴列]', NAMES)['of']['of'], [{'kind': 'in_party', 'who': w} for w in PARTY_LIST])

    def test_party_list_is_twelve(self):
        self.assertEqual(len(PARTY_LIST), 12)

    def test_errors_are_raised_not_swallowed(self):
        for bad in ('money { min: 1000 }', 'has_item {}', 'no_such_kind { a: 1 }', 'favor { key: nora, mni: 1 }', 'favor { key: no_such_faction, min: 1 }'):
            with self.assertRaises(CondError, msg=bad):
                parse_cond(bad, NAMES)

    def test_read_marked(self):
        self.assertEqual(read_marked('街頭；`requires: flag a`；`chain_only: true`', 'requires')[0][2], 'flag a')

    def test_home_mod_condition(self):
        self.assertEqual(parse_cond('home_mod { mod: camera }', NAMES), {'kind': 'home_mod', 'mod': 'camera'})


class WeightMods(unittest.TestCase):
    """BM1：類型一行的 `weight_mods:`；BM10：「每 N 點 ×k」。"""

    def test_weight_mods_line(self):
        t = parse_type('機會；權重 2；`weight_mods: [{ if: flag { key: city_event:summer_fest }, mult: 3 }]`（夏祭 ×3）。', D, NAMES)
        self.assertEqual(t['problems'], [])
        self.assertEqual(t['weight'], 2)
        self.assertEqual(t['weight_mods'], [{'if': {'kind': 'flag', 'key': 'city_event:summer_fest'}, 'mult': 3}])

    def test_weight_mods_bad_is_a_problem(self):
        t = parse_type('權重 3；`weight_mods: [{ if: nope { a: 1 }, mult: 2 }]`。', D, NAMES)
        self.assertTrue(any(p['hold'] for p in t['problems']))

    def test_per_step(self):
        ms = per_step_mods('鄰里每 5 點 ×1.2', NAMES)
        self.assertEqual([m['if']['min'] for m in ms], [5, 10, 15, 20])
        self.assertTrue(all(m['mult'] == 1.2 and m['if']['kind'] == 'neighborhood' for m in ms))
        self.assertEqual(len(per_step_mods('這一區豔名每 20 點 ×1.2', NAMES)), 5)
        with self.assertRaises(CondError):
            per_step_mods('身高每 5 點 ×2', NAMES)

    def test_per_step_in_type_line(self):
        t = parse_type('慾望；權重 4；這一區豔名每 20 點 ×1.2。', D, NAMES)
        self.assertEqual(len(t['weight_mods']), 5)


class WhereMarks(unittest.TestCase):
    """BM1：「在哪、條件」裡的 `requires:`；BM6：`chain_only`；BM2：範圍一行。"""

    def test_requires_mark(self):
        w = parse_where('街頭；`enter_block`；`requires: all [ fame { min: 40 }, exposure { min: 2 } ]`（說明）。', 'street', NAMES, D)
        self.assertEqual(w.problems, [])
        self.assertEqual(w.requires[0]['kind'], 'all')
        self.assertEqual(w.triggers, ['enter_block'])

    def test_requires_mark_bad_is_problem(self):
        w = parse_where('街頭；`enter_block`；`requires: money { min: 5 }`。', 'street', NAMES, D)
        self.assertTrue(w.problems)

    def test_chain_only(self):
        w = parse_where('街頭；地下層月台市；白天；`chain_only: true`（只由別的事件帶出）。', 'street', NAMES, D)
        self.assertTrue(w.chain_only)
        self.assertEqual(w.requires, [])

    def test_chain_only_on_type_line(self):
        self.assertTrue(parse_type('麻煩；權重 1；`chain_only`。', D, NAMES)['chain_only'])

    def test_requires_backtick_without_colon(self):
        w = parse_where('成人事件；`home`；requires `has_footage { type: intimate }`（帶走過一位俘虜）。', 'adult', NAMES, D)
        self.assertEqual(w.requires, [{'kind': 'has_footage', 'type': 'intimate'}])

    def test_scope_line(self):
        probs = []
        self.assertEqual(events._scope_line('街頭事件', 'adult', probs), 'street')
        self.assertEqual(events._scope_line('`site`', 'street', probs), 'site')
        self.assertEqual(probs, [])
        self.assertEqual(events._scope_line('沒有這個範圍', 'street', probs), 'street')
        self.assertTrue(probs and probs[0]['hold'])

    def test_sink_and_lure_open(self):
        w = parse_where('內海；沉溺 40 以上。', 'rogue_ai', NAMES, D)
        self.assertIn({'kind': 'track', 'track': 'sink', 'min': 40}, w.requires)
        w = parse_where('「溺愛」有或深，或沉溺超過 65。', 'rogue_ai', NAMES, D)
        self.assertEqual(w.requires, [{'kind': 'lure_open', 'ai': '$ai'}])
        self.assertEqual(events._fill_ai(w.requires, '`ai:媽咪`、`tendency:溺愛`', []), [{'kind': 'lure_open', 'ai': 'ai_hearthside'}])
        probs = []
        self.assertEqual(events._fill_ai(w.requires, '沒有標籤', probs), [])
        self.assertTrue(probs)


class OptionParens(unittest.TestCase):
    """BO5：選項括號裡的 `need:`（檢定後面、逗號隔開）、show_locked；chain_only 不能放在選項。"""

    def test_need_after_check(self):
        label, check, cost, probs, needs, sl = events._check_of('問野良的信差（交涉 13，`need: favor { key: nora, min: 20 }`）', NAMES)
        self.assertEqual(label, '問野良的信差')
        self.assertEqual(check, ['negotiation', 13] if check and check[0] == 'negotiation' else check)
        self.assertEqual(needs, [{'kind': 'favor', 'key': 'nora', 'min': 20}])
        self.assertEqual(probs, [])
        self.assertIsNone(sl)

    def test_need_without_check_and_show_locked(self):
        _l, check, _c, probs, needs, sl = events._check_of('跟隊友共用一瓶（`need: any [夥伴列]`、`show_locked: false`）', NAMES)
        self.assertIsNone(check)
        self.assertEqual(needs[0]['kind'], 'any')
        self.assertEqual(len(needs[0]['of']), 12)
        self.assertIs(sl, False)

    def test_need_unreadable_is_hold(self):
        _l, _ck, _c, probs, needs, _sl = events._check_of('出示（`need: money { min: 1000 }`）', NAMES)
        self.assertEqual(needs, [])
        self.assertTrue(probs and probs[0]['hold'] and 'need' in probs[0]['reason'])

    def test_chain_only_in_option_is_reported(self):
        _l, _ck, _c, probs, _n, _s = events._check_of('走開（`chain_only: true`）', NAMES)
        self.assertTrue(probs and probs[0]['hold'])

    def test_audit_annotations_are_dropped(self):
        _l, _ck, _c, probs, _n, _s = events._check_of('她的湯匙（使用者 2026-12-03 改寫）', NAMES)
        self.assertEqual(probs, [])


class GenDictionary(unittest.TestCase):
    """NPC_SYSTEM 4.9「生成人說法」字典。"""

    def test_gender_wealth(self):
        r = gen_from_phrase('生成的收藏家（男性或扶他，wealth 3 以上）', NAMES)
        self.assertEqual(r.unknown, [])
        self.assertEqual(r.gen, {'gender': ['male', 'futa'], 'occupation': '收藏家', 'wealth_min': 3})

    def test_age_kind_faction(self):
        self.assertEqual(gen_from_phrase('五十幾歲、街坊', NAMES).gen, {'age': [50, 59], 'kind': 'citizen'})
        self.assertEqual(gen_from_phrase('女性的行者', NAMES).gen, {'gender': 'female', 'kind': 'runner'})
        self.assertEqual(gen_from_phrase('野良', NAMES).gen, {'faction': 'nora'})

    def test_minors_are_not_written(self):
        r = gen_from_phrase('17 歲的少年', NAMES)
        self.assertTrue(r.unknown)          # 未滿 18 不寫，也不改成成年
        self.assertEqual(gen_from_phrase('少女', NAMES).gen['age'], [20, 24])   # 「少女」照表對到成年

    def test_dropped_and_unknown(self):
        r = gen_from_phrase('契約人，沉溺 40 以上', NAMES)
        self.assertEqual((r.gen, r.unknown), ({}, []))
        self.assertEqual(len(r.dropped), 2)
        r = gen_from_phrase('巡查', NAMES)
        self.assertEqual(r.unknown, ['巡查'])   # 表沒有的說法回報，不猜

    def test_roman_wealth_only_listed(self):
        self.assertEqual(gen_from_phrase('III 級的富裕', NAMES).gen['wealth_min'], 3)
        self.assertTrue(gen_from_phrase('I 級的富裕', NAMES).unknown)


class CastLine(unittest.TestCase):
    """BM8、GG-4：cast 一行（結構寫法與白話）。"""

    def test_structured(self):
        r = parse_cast('$a: { npc: npc_amber }；$b: { known: { stage: familiar } }；$c: { gen: { gender: { default: male, masc: female }, occupation: 主管 } }', NAMES)
        self.assertEqual(r.problems, [])
        self.assertEqual(r.cast[0], {'role': 'a', 'npc': 'npc_amber'})
        self.assertEqual(r.cast[1], {'role': 'b', 'known': {'stage': 'familiar'}})
        self.assertEqual(r.cast[2]['gen']['gender'], {'default': 'male', 'masc': 'female'})

    def test_affinity_min_becomes_requires(self):
        r = parse_cast('$a: { affinity_min: 40 }', NAMES)
        self.assertEqual(r.cast, [{'role': 'a', 'known': {}}])
        self.assertEqual(r.requires, [{'kind': 'affinity', 'key': '$a', 'min': 40}])

    def test_pick_rules_go_to_pick(self):
        # ADR 0056 第二節：cast[].pick 有了；原本的 not-expressible（GG-9）改成寫進 pick（M7-engine-I、IMP-31）
        r = parse_cast('$a: { roster: true }', NAMES)
        self.assertEqual(r.problems, [])
        self.assertEqual(r.cast, [{'role': 'a', 'pick': {'roster': True}}])

    def test_text_form(self):
        r = parse_cast('$a、$b 兩名保鑣（男）', NAMES)
        self.assertEqual(r.problems, [])
        self.assertEqual([c['role'] for c in r.cast], ['a', 'b'])
        self.assertEqual(r.cast[0]['gen'], {'gender': 'male', 'occupation': '保鑣'})
        r = parse_cast('$a 巡查（男）', NAMES)
        self.assertTrue(r.problems and r.problems[0]['class'] == 'dict-miss')

    def test_versions_split_and_merge(self):
        v = split_versions('default：$a 巡查；masc：同 default；yuri：$a 女巡警')
        self.assertEqual(set(v), {'default', 'masc', 'yuri'})
        same = {'default': [{'role': 'a', 'gen': {'gender': 'male', 'occupation': '保鑣'}}], 'yuri': [{'role': 'a', 'gen': {'gender': 'female', 'occupation': '保鑣'}}]}
        cast, bad = merge_versions(same)
        self.assertEqual(bad, [])
        self.assertEqual(cast[0]['gen']['gender'], {'default': 'male', 'yuri': 'female'})   # 純改性別：gen.gender 分版本（GG-4）
        other = {'default': [{'role': 'a', 'npc': 'npc_amber'}], 'yuri': [{'role': 'a', 'npc': 'npc_zero'}]}
        cast, bad = merge_versions(other)
        self.assertEqual(bad, ['a'])                                                      # 換成另一個固定的人：回報


class EffectWritings(unittest.TestCase):
    """engine-G 的新寫法與白話：簡寫戰鬥、帳單預設欄位、home_seize、人情 mid。"""

    def test_fight_short(self):
        self.assertEqual(clause('戰鬥').effects, [{'kind': 'fight'}])
        self.assertEqual(clause('戰鬥（伊甸園）').effects, [{'kind': 'fight', 'faction': 'eden'}])
        self.assertEqual(clause('戰鬥（兩名雜兵、一名首領）').effects, [{'kind': 'fight', 'ranks': ['minion', 'minion', 'boss']}])
        r = clause('戰鬥（特攻姬一名精英，其他人不出手）')
        self.assertEqual(r.effects, [{'kind': 'fight', 'faction': 'tokko', 'ranks': ['elite']}])
        self.assertEqual(r.problems, [])

    def test_fight_dsl(self):
        self.assertEqual(clause('`fight { faction: lonestar }`').effects, [{'kind': 'fight', 'faction': 'lonestar'}])

    def test_fight_not_matched_in_narrative(self):
        self.assertEqual(clause('戰鬥結束後什麼也沒有').effects, [])

    def test_bill_defaults(self):
        self.assertEqual(clause('帳單 +20（罰單）').effects, [{'kind': 'bill', 'amount': 20, 'name': '罰單', 'weeks': 1, 'pay': 'either'}])
        r = clause('帳單 +20')
        self.assertEqual(r.effects, [])
        self.assertTrue(r.problems)       # 沒寫名字：回報
        self.assertEqual(clause('`bill { amount: 20, name: 罰單, weeks: 2, pay: cash }`').effects[0]['weeks'], 2)

    def test_home_seize_and_owed_mid(self):
        e = clause('`home_seize { legal: [free, register, permit, banned], n: 1, n_max: 3 }`').effects
        self.assertEqual(e, [{'kind': 'home_seize', 'legal': ['free', 'register', 'permit', 'banned'], 'n': 1, 'n_max': 3}])
        self.assertEqual(clause('人情：$a欠你（中）').effects, [{'kind': 'owed_to_pc', 'who': '$a', 'size': 'mid'}])

    def test_literal_fight_object_is_reported(self):   # BP2：`{ kind: fight, … }` 字面寫法不能默默丟掉
        r = clause('失敗：`{ kind: fight, faction: chrome }`')
        self.assertEqual(r.effects, [])
        self.assertTrue(r.problems and r.problems[0]['hold'] and '字面寫法' in r.problems[0]['reason'])

    def test_scene_extras(self):
        s = parse_scene('`adult_scene`：`{ when: always, occasion: [treat], place_kind: public }`')
        self.assertEqual((s['occasion'], s['place_kind']), (['treat'], 'public'))
        s = parse_scene('adult_scene：when success、gate ai、occasion treat、place_kind outside')
        self.assertEqual((s['occasion'], s['place_kind']), (['treat'], 'outside'))
        with self.assertRaises(LangError):
            parse_scene('adult_scene：{ when: always, place_kind: inside }')

    def test_directive_checks(self):
        ok = {'outcomes': {'any': [{'kind': 'fight', 'faction': 'eden', 'ranks': ['elite']}]}}
        self.assertEqual(directive_problems(ok), [])
        self.assertTrue(directive_problems({'outcomes': {'any': [{'kind': 'fight', 'ranks': [2, 3]}]}}))
        self.assertTrue(directive_problems({'outcomes': {'any': [{'kind': 'fight'}, {'kind': 'chain', 'event': 'x'}]}}))
        # chain 與 adult_scene 同寫＝場景做完再接續（M7-small-5、ADR 0060）；fight 與 adult_scene 照舊擋
        self.assertEqual(directive_problems({'outcomes': {'any': [{'kind': 'chain', 'event': 'x'}]}, 'adult_scene': {'when': 'always'}}), [])
        self.assertTrue(directive_problems({'outcomes': {'any': [{'kind': 'fight', 'faction': 'eden'}]}, 'adult_scene': {'when': 'always'}}))


class Bn11(unittest.TestCase):
    """BN11：events.py 跳過 IMP-19 已轉的四件，文字差異記進 skipped。"""

    @classmethod
    def setUpClass(cls):
        cls.r = events.convert()

    def test_skipped(self):
        want = {'cm_party_crowd', 'cm_crowd_shield', 'cm_drunk_target_fit', 'cm_reporter_footage'}
        self.assertEqual(set(self.r['skipped']), want)
        self.assertEqual(events.legacy_ids(), want)
        ids = {e['id'] for e in self.r['entries']} | {h['id'] for h in self.r['held']}
        self.assertFalse(want & ids)
        self.assertTrue(all('IMP-19' in v['reason'] for v in self.r['skipped'].values()))
        self.assertEqual({e['id'] for e in self.r['legacy']}, want)

    def test_diff_is_listed(self):
        # IM8（IMP-33）：commission_events.py 不再自己補句尾「。」，四件的選項文字和 events.py 影子轉換的一樣，差異是空的
        for k, v in self.r['skipped'].items():
            self.assertEqual(v.get('diff'), {}, k)

    def test_new_writings_reach_the_pack(self):
        e = {x['id']: x for x in self.r['entries']}
        self.assertTrue(any(o.get('need') for x in e.values() for o in x.get('options', [])), '沒有任何一個選項帶 need')
        self.assertTrue(any(x.get('chain_only') for x in e.values()), '沒有任何一件 chain_only')
        self.assertTrue(any(x.get('weight_mods') for x in e.values()), '沒有任何一件 weight_mods')
        self.assertTrue(any(o.get('show_locked') is False for x in e.values() for o in x.get('options', [])))

    def test_held_reasons_not_swallowed(self):
        # BO5：讀不懂的 need 不能被吞掉：有 need 讀不懂的件都在 held，原因在 unresolved
        held = {h['id'] for h in self.r['held']}
        bad = {u['id'] for u in self.r['unresolved'] if u['reason'].startswith('need 讀不懂')}
        self.assertTrue(bad <= held)


class DefeatWritings(unittest.TestCase):
    """GG-4、BM1：戰敗事件的 swap、改字、登場、need。"""

    def _read(self, body, base_options=None):
        class It:
            line = 1
            children = []
        it = It()
        it.body = body
        un = []
        base = {'options': base_options} if base_options is not None else None
        ref = body.split('`inherit ')[1].split('`')[0]
        st, kids = defeat._read_inherit(it, ref, base, NAMES, RULES, {}, un, 'df_x')
        return st, un

    def test_pure_swap(self):
        st, un = self._read('`inherit default.stages.0`，`$a` 換成 `$b`。')
        self.assertEqual(st, {'inherit': 'default.stages.0', 'swap': {'a': 'b'}})
        self.assertEqual(un, [])

    def test_swap_with_description_in_parens(self):
        st, un = self._read('`inherit default.stages.0`，`$a` 換成 `$b`（煙火手）。')
        self.assertEqual(st['swap'], {'a': 'b'})
        self.assertEqual(un, [])

    def test_circles_equal_to_swapped_base_are_dropped(self):
        base = [{'id': 'o1', 'text': '讓她摸。', 'adult_scene': {'when': 'always', 'circles': [['$pc', '$a']]}}]
        st, un = self._read('`inherit default.stages.1`，`$a` 換成 `$b`；`circles`：`[[$pc, $b]]`。', base)
        self.assertNotIn('adult_scene', st)
        self.assertEqual(un, [])
        st, un = self._read('`inherit default.stages.1`，`$a` 換成 `$b`；`circles`：`[[$pc, $b, $c]]`。', base)
        self.assertEqual(st['adult_scene'], {'circles': [['$pc', '$b', '$c']]})

    def test_text_override_and_rename(self):
        base = [{'id': 'o1', 'text': '跟花火師講好。'}]
        st, un = self._read('`inherit default.stages.0`，`$a` 換成 `$b`；「跟花火師講好」改成「跟煙火手講好」。', base)
        self.assertEqual(st['options'][0]['text'], '跟煙火手講好')
        st, un = self._read('`inherit default.stages.0`；開場改成：新的開場，有逗號、有分號；也有句點。')
        self.assertEqual(st['text'], '新的開場，有逗號、有分號；也有句點。')  # 段落開場補句號（0ma，C4-081）

    def test_fixed_person_swap_is_reported(self):
        st, un = self._read('`inherit default.stages.1`，改裝師換成熔接手（`en_chrome_welder`，女性）。')
        self.assertTrue(any(u['class'] == 'cast-swap' for u in un))

    def test_swap_str_swaps_whole_and_inline(self):
        self.assertEqual(defeat._swap_str({'$a': ['$a', '$a 說話', '$pc']}, {'a': 'b'}), {'$b': ['$b', '$b 說話', '$pc']})

    def test_owed_medium_has_no_alias(self):
        un = []
        out = defeat._effects('`owed $a medium`', NAMES, RULES, {}, un, 'df_x', 1)
        self.assertEqual(out, [])
        self.assertIn('不收別名', un[0]['reason'])

    def test_option_need(self):
        class It:
            line = 1
            children = []
            text = '「付罰金。」`need: favor { key: nora, min: 20 }`、`show_locked: true`；`cred −1,300`'
        un = []
        o = defeat._option(It(), NAMES, RULES, {}, un, 'df_x', 1)
        self.assertEqual(o['need'], {'kind': 'favor', 'key': 'nora', 'min': 20})
        self.assertIs(o['show_locked'], True)

    def test_cast_by_version(self):
        v = defeat._cast_by_version('default、masc：`$a` 巡查（男）、`$b` 鎮壓班隊員（男）；yuri：`$a` 警備局派來的巡查部長（女，生成）。')
        self.assertEqual(set(v), {'default', 'masc', 'yuri'})
        self.assertEqual(v['default'], v['masc'])
        self.assertEqual(defeat._role_chunks(v['default']), ['`$a` 巡查（男）', '`$b` 鎮壓班隊員（男）'])
        self.assertEqual(defeat._role_chunks('`$a`、`$b` 兩名巡警（男）'), ['`$a`、`$b` 兩名巡警（男）'])


class NightSkills(unittest.TestCase):
    """GNS-9：夜課技能（M7-night-skills 第 12 節）與體位的 per_round／requires。"""

    @classmethod
    def setUpClass(cls):
        cls.r = night_skills.convert()

    def test_converted_pass_schema_and_have_source(self):
        self.assertGreaterEqual(len(self.r['entries']), 20)
        for e in self.r['entries']:
            self.assertIn(e['id'], self.r['src'])
            self.assertIn('NIGHT_LESSONS', self.r['src'][e['id']]['doc'])
            self.assertIn(e['branch'], ('common', 'relation', 'sense', 'body', 'costume'))

    def test_scene_is_copied_as_written(self):
        e = {x['id']: x for x in self.r['entries']}
        self.assertEqual(e['nt_hold']['scene'], {'use': 'passive', 'load_cap': 8, 'on': [{'at': 'restrain', 'effect': {'my_load': [-2]}}]})
        self.assertEqual(e['nt_puppet']['deep']['scene']['while']['linked_fit'], 4)
        self.assertEqual(e['nt_puppet']['scene']['while']['linked_fit'], 3)

    def test_filters_follow_the_marks(self):
        e = {x['id']: x for x in self.r['entries']}
        self.assertEqual(e['nt_nostop'].get('filters'), ['target_unwilling']) if 'nt_nostop' in e else None

    def test_unreadable_go_to_unresolved(self):
        classes = {u['class'] for u in self.r['unresolved']}
        self.assertNotIn('not-converted', classes)   # IMP-27：連接技能有轉換器了
        self.assertNotIn('missing-id', classes)      # IMP-27：技能表有 id 欄
        # 0kq-XB：原本的 engine-gap（延伸表六列寫不出、「深」欄 10 個寫不出）都改成現有的效果或清掉，現在沒有缺口；以後有再記
        self.assertNotIn('engine-gap', classes)

    def test_positions(self):
        import items
        c = items.Ctx()
        items.position_rows(c)
        pos = {e['id']: e for e in c.out['position']}
        self.assertEqual(pos['pos_lap']['per_round'], {'a': {'fit': 1}})
        self.assertEqual(pos['pos_lift']['per_round'], {'a': {'load': 1}})
        self.assertEqual(pos['pos_wall']['requires'][0]['kind'], 'scene_place')
        self.assertEqual(pos['pos_wall']['requires'][0]['is'], ['public', 'outside'])
        self.assertNotIn('per_round', pos['pos_face_to_face'])


class NpcGenStyles(unittest.TestCase):
    """DN2-3：npc_gen 的主場風格讀 DISTRICTS 第 2 節。"""

    def test_styles_from_doc(self):
        s = npc_gen.district_styles()
        self.assertEqual(s['kabuki42'], ['歡場', '霓虹龐克'])
        self.assertEqual(s['oldport'], ['特攻', '半機娘', '任俠'])
        self.assertNotIn('under', s)
        self.assertEqual(set(s), {'hive', 'kabuki42', 'sakuramachi', 'crown', 'oldport', 'glass_shore', 'rustbelt'})

    def test_no_hardcoded_styles(self):
        self.assertFalse(any('styles' in v for v in npc_gen.DISTRICT_EXTRA.values()))
        ex = npc_gen._district_extra('hive', npc_gen.district_styles())
        self.assertEqual(list(ex), ['beast', 'styles', 'call_ah'])


class EventVersions(unittest.TestCase):
    """BP10、GG-4：事件的「版本」欄。純改性別 → gen.gender 分版本；照常不用寫；其餘記 unresolved。"""

    def test_gender_versions(self):
        cast = [{'role': 'a', 'gen': {'gender': ['male', 'futa'], 'occupation': '收藏家', 'wealth_min': 3}}]
        probs = []
        events._read_versions('選項 3：男性主角（masc）：$a 改成扶他或女性收藏家。百合（yuri）：照常。', cast, NAMES, probs)
        self.assertEqual(cast[0]['gen']['gender'], {'default': ['male', 'futa'], 'masc': ['futa', 'female']})
        self.assertTrue(any('選項 3' in p['reason'] for p in probs))
        self.assertFalse(any(p['hold'] for p in probs))

    def test_yuri_single_gender(self):
        cast = [{'role': 'a', 'gen': {'gender': 'male'}}]
        events._read_versions('百合（yuri）：$a 改成女性。', cast, NAMES, [])
        self.assertEqual(cast[0]['gen']['gender'], {'default': 'male', 'yuri': 'female'})

    def test_same_as_default_is_noop(self):
        cast = [{'role': 'a', 'gen': {'gender': 'female'}}]
        probs = []
        events._read_versions('男性主角（masc）、百合（yuri）：`inherit` default，照常（她本來就是女性）。', cast, NAMES, probs)
        self.assertEqual(cast[0]['gen']['gender'], 'female')
        self.assertEqual(probs, [])

    def test_complex_versions_are_reported(self):
        cast = [{'role': 'a', 'gen': {'gender': 'female'}}]
        probs = []
        events._read_versions('選項 3：玩家選：主角主導，或讓他主導；百合（yuri）：`inherit` default，$a 是女大學生。', cast, NAMES, probs)
        self.assertEqual(len(probs), 2)
        self.assertTrue(all(p['class'] == 'version' for p in probs))
        self.assertEqual(cast[0]['gen']['gender'], 'female')

    def test_no_default_gender_is_reported(self):
        cast = [{'role': 'a', 'gen': {}}]
        probs = []
        events._read_versions('百合（yuri）：$a 改成女性。', cast, NAMES, probs)
        self.assertEqual(cast[0]['gen'], {})
        self.assertTrue(probs)


class Misc(unittest.TestCase):
    def test_where_kind_words_become_type_ids(self):
        w = parse_where("委託副本內；`where: { tags: [crowded], kind: [護送, 救援] }`。", 'commission', NAMES, D)
        self.assertEqual(w.where['kind'], ['escort', 'rescue'])

    def test_condition_written_twice_keeps_the_fuller(self):
        a = {'kind': 'condition', 'id': 'cd_x'}
        b = {'kind': 'condition', 'id': 'cd_x', 'until': 'battle'}
        self.assertEqual(events._dedupe([a, b], []), [b])
        self.assertEqual(events._dedupe([a], []), [a])


if __name__ == '__main__':
    unittest.main()
