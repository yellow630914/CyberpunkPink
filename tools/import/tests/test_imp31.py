"""IMP-31：事件與戰敗事件的轉換器跟上 ADR 0056（版本物件 cast、patch／more、pick、carry、commission_mod）。

規格：dev/adr/0056 第一～三、八節；dev/work/M7-engine-I.md 第 5.2 節；dev/work/M7-defeat-versions.md；dev/work/DOC-EV7.md 第 2、7 節。
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import defeat  # noqa: E402
import events  # noqa: E402
from lib import df_patch  # noqa: E402
from lib.ev_clauses import build_rules, parse_clause  # noqa: E402
from lib.ev_names import Names  # noqa: E402

NAMES = Names()
RULES = build_rules(NAMES)


class It:
    line = 1
    children: list = []

    def __init__(self, body):
        self.body = body
        self.text = body


def read_stage(body, base=None):
    un: list = []
    ref = body.split('`inherit ')[1].split('`')[0]
    st, _ = defeat._read_inherit(It(body), ref, base, NAMES, RULES, {}, un, 'df_x')
    return st, un


class DefeatStageWritings(unittest.TestCase):
    def test_patch_with_text_check_outcomes(self):
        st, un = read_stage("`inherit default.stages.0`；patch：`{ bite: { text: 說要投訴她, check: [威嚇, 16], outcomes: { success: [ '她笑著把你放了', owed $a small ] } } }`；開場改成：新的開場。")
        self.assertEqual(un, [])
        self.assertEqual(st['text'], '新的開場。')  # 補句號（0ma，C4-081）
        p = st['patch']['bite']
        self.assertEqual(p['text'], '說要投訴她')
        self.assertEqual(p['check'][1], 16)
        self.assertEqual(p['outcomes']['success'], [{'kind': 'owed', 'who': '$a', 'size': 'small'}])   # 引號的敘事不是效果

    def test_patch_add_and_adult_scene_and_swap(self):
        st, un = read_stage("`inherit default.stages.1`；swap：`{ b: a }`；patch：`{ follow: { add: { success: [ affinity $a +3 ] }, adult_scene: { circles: [[$pc, $a]] } } }`")
        self.assertEqual(un, [])
        self.assertEqual(st['swap'], {'b': 'a'})
        self.assertEqual(st['patch']['follow']['add'], {'success': [{'kind': 'affinity', 'key': '$a', 'amount': 3}]})
        self.assertEqual(st['patch']['follow']['adult_scene'], {'circles': [['$pc', '$a']]})

    def test_stage_adult_scene(self):
        st, un = read_stage("`inherit default.stages.0`；adult_scene：`adult_scene: { circles: [[$pc, $a, $b]] }`")
        self.assertEqual(un, [])
        self.assertEqual(st['adult_scene'], {'circles': [['$pc', '$a', '$b']]})

    def test_more_with_unreadable_condition_is_held(self):
        st, un = read_stage("`inherit default.stages.1`；more：`[ { id: stay_b, text: 留下來, need: 第一段的「留下來喝」, check: [誘惑, 13], outcomes: 同 stay } ]`")
        self.assertNotIn('more', st)
        self.assertTrue(un and un[0]['hold'])

    def test_more_reads(self):
        st, un = read_stage("`inherit default.stages.1`；more：`[ { id: m1, text: 另一條路, check: [誘惑, 13], outcomes: { success: [ cred −100 ] } } ]`")
        self.assertEqual(un, [])
        self.assertEqual(st['more'][0]['id'], 'm1')
        self.assertEqual(st['more'][0]['outcomes'], {'success': [{'kind': 'cred', 'amount': -100}]})

    def test_patch_scan_keeps_quoted_narrative(self):
        t = df_patch.scan("{ a: { text: x, outcomes: { any: [ '甲', cash −5 ] } } }")
        self.assertIsInstance(t['a']['outcomes']['any'][0], df_patch.Lit)
        self.assertEqual(t['a']['outcomes']['any'][1], 'cash −5')


class DefeatOptionAndCast(unittest.TestCase):
    def test_option_id(self):
        un: list = []
        o = defeat._option(It('「照實說。」`id: honest` 無檢定：`hostility hizakura −5`、`rep −1`'), NAMES, RULES, {}, un, 'df_x', 1)
        self.assertEqual(o['id'], 'honest')
        self.assertEqual(o['outcomes']['any'][0], {'kind': 'hostility', 'key': 'hizakura', 'amount': -5})

    def test_option_inline_scene_in_the_middle(self):
        un: list = []
        o = defeat._option(It('「撐著。」`id: hold` 定力 DC 16。成功：`flag a`。失敗：`flag b`。`adult_scene`：`{ when: fail, gate: ai, nature: forced, role: none, goal: none, circles: [[$pc, $a]] }`。大失敗：同失敗，另 `flag c`。'), NAMES, RULES, {}, un, 'df_x', 1)
        self.assertEqual(o['adult_scene']['circles'], [['$pc', '$a']])
        self.assertEqual(o['check'][1], 16)
        self.assertIn('fumble', o['outcomes'])

    def test_version_cast_not_used_is_generic_gen(self):
        # DOC-EV7 Q1 (a)（總指揮審定）：「不用」讀成沒指定性別的生成人
        un: list = []
        per = defeat._version_cast_items('masc：同 default（不寫 cast）；yuri：覆蓋 `$a`：特勤射手（女）；`$b` 不用', NAMES, un, 'df_x', 1)
        self.assertNotIn('masc', per)
        self.assertEqual(per['yuri'][0], {'role': 'a', 'gen': {'gender': 'female', 'occupation': '特勤射手'}})
        self.assertEqual(per['yuri'][1], {'role': 'b', 'gen': {}})

    def test_version_cast_several_roles_one_phrase(self):
        un: list = []
        per = defeat._version_cast_items('masc：覆蓋 `$a`、新增 `$b`：兩位女性回收員；yuri：`$a`、`$b` 不用', NAMES, un, 'df_x', 1)
        self.assertEqual([c['role'] for c in per['masc']], ['a', 'b'])
        self.assertEqual(per['masc'][0]['gen']['gender'], 'female')
        self.assertEqual(per['yuri'], [{'role': 'a', 'gen': {}}, {'role': 'b', 'gen': {}}])

    def test_gender_only_cast_goes_to_gender_object(self):
        class F:
            body = 'default：`$a` 女巡警（女）；masc：同 default；yuri：同 default。 **版本 cast**（ADR 0056 §1.1）：masc：覆蓋 `$a`：女巡警（男）'
        un: list = []
        cast, over = defeat._cast_of(F(), NAMES, un, 'df_x', 1)
        self.assertEqual(over, {})
        self.assertEqual(cast[0]['gen']['gender'], {'default': 'female', 'masc': 'male'})


class EventCastWritings(unittest.TestCase):
    def test_chain_follow_up_writes_no_cast(self):
        cast, probs, reqs, carried = events._read_cast('不重寫 cast：沿用 `ev_x` 的人（chain 帶過來的同名角色沿用，BP3）。這一件用到的是：$a 女性熟客；$b 她帶來的男娘。', NAMES)
        self.assertEqual((cast, carried), ([], ['a', 'b']))

    def test_chain_same_with_new_role(self):
        cast, probs, reqs, carried = events._read_cast('`$a`、`$b` 沿用 `ev_x` 的人（chain 帶過來的同名角色沿用，BP3；不重寫 cast）：$a 女性熟客、$b 她帶來的男娘；`$c` 你找來的同事（這一件新增的角色）。', NAMES)
        self.assertEqual(carried, ['a', 'b'])
        self.assertEqual([c['role'] for c in cast], ['c'])

    def test_carry_false_note(self):
        cast, probs, reqs, carried = events._read_cast('$a 生成的舞客（性別照區的比例）。（`$a` 寫 `carry: false`：這一件的人不是 `ev_x` 的那一位，要重抽，BP3；ADR 0056 第三節。）', NAMES)
        self.assertEqual(cast[0]['role'], 'a')
        self.assertIs(cast[0]['carry'], False)

    def test_version_cast_override_and_new_role_swaps_option(self):
        body = '選項 3：百合（yuri）：$a 改成女性。 **版本 cast**（ADR 0056 §1.1，IM5；原文限選項 3：新增 role `$b` 給選項 3 用，不蓋 `$a`；沒有寫的版本同 default）：masc：新增 `$b: { gen: { gender: [female, futa] } }`；yuri：覆蓋 `$a: { gen: { gender: female } }`。 選項 3 在有新增這個 role 的版本讀 `$b`：選項 3 裡的 `$a`（親密度等）都換成 `$b`。'
        pre, rest = events._split_version_cast(body)
        probs: list = []
        items, swaps = events._read_version_cast(rest, NAMES, probs)
        self.assertEqual(probs, [])
        self.assertEqual(swaps, [(3, 'b', 'a')])
        e = {'text': '開場', 'options': [{'id': 'o1', 'text': 'x'}, {'id': 'o2', 'text': 'y'}, {'id': 'o3', 'text': 'z', 'outcomes': {'any': [{'kind': 'affinity', 'key': '$a', 'amount': 5}]}}]}
        cast = events._apply_version_cast(e, [{'role': 'a', 'gen': {}}], items, swaps, probs)
        self.assertNotIn('options', e)
        self.assertEqual(e['versions']['default']['text'], '開場')
        self.assertEqual(e['versions']['masc']['cast'], [{'role': 'b', 'gen': {'gender': ['female', 'futa']}}])
        self.assertEqual(e['versions']['masc']['options'][2]['outcomes']['any'][0]['key'], '$b')
        self.assertEqual(e['versions']['default']['options'][2]['outcomes']['any'][0]['key'], '$a')   # default 不動
        self.assertEqual(e['versions']['yuri']['cast'], [{'role': 'a', 'gen': {'gender': 'female'}}])
        self.assertEqual(cast, [{'role': 'a', 'gen': {}}])


class FlagAndCommissionMod(unittest.TestCase):
    def test_flag_without_value_is_true(self):
        r = parse_clause('`flag { key: ai_lore:treat:name }`', NAMES, {}, RULES)
        self.assertEqual(r.effects, [{'kind': 'flag', 'key': 'ai_lore:treat:name', 'value': True}])


class WholeDocs(unittest.TestCase):
    """DOC-EV7 改寫後的設計書：新寫法不再是 unresolved 的原因。"""

    @classmethod
    def setUpClass(cls):
        cls.d = defeat.convert()
        cls.e = events.convert()

    def test_defeat_new_writings_are_read(self):
        bad = [u for u in self.d['unresolved'] if u['hold'] and any(w in u['reason'] for w in (
            'stage 只有 swap', '選項不是「「名稱」', '生成人的說法不在 NPC_SYSTEM 4.9 的表：不用', '版本 cast', 'patch 讀不懂', 'adult_scene 讀不懂'))]
        self.assertEqual(bad, [], bad[:3])
        self.assertEqual(set(defeat.doc_ids()), {e['id'] for e in self.d['entries']} | {h['id'] for h in self.d['held']})

    def test_defeat_versions_are_objects(self):
        every = self.d['entries'] + [h['entry'] for h in self.d['held']]
        masc = [e['versions']['masc'] for e in every if 'masc' in e['versions']]
        self.assertTrue(masc)
        self.assertTrue(any(st.get('patch') for v in masc for st in v.get('stages', [])), '沒有任何 masc 段落寫出 patch')
        self.assertTrue(any(e['versions'].get('yuri', {}).get('cast') for e in every), '沒有任何 yuri 版本有 cast')
        for e in every:   # default 的選項都有 id（patch 用它指）
            for st in e['versions'].get('default', {}).get('stages', []):
                for o in st.get('options', []):
                    self.assertTrue(o.get('id'), e['id'])

    def test_events_new_writings_are_read(self):
        bad = [u for u in self.e['unresolved'] if u['hold'] and any(w in u['reason'] for w in ('cast 不認得', '登場一行讀不懂', '版本 cast'))]
        self.assertEqual(bad, [], bad[:3])
        by = {x['id']: x for x in self.e['entries']}
        self.assertEqual(by['wa_col_welcome']['cast'][0]['pick']['top_tag'], 'relation')
        self.assertTrue(any(c.get('carry') is False for x in by.values() for c in x.get('cast', [])))
        self.assertTrue(any('versions' in x and 'cast' in x['versions'].get('masc', x['versions'].get('yuri', {})) for x in by.values()))

    def test_no_cm_flag_left_as_flag_for_mod_keys(self):
        for x in self.e['entries']:
            txt = repr(x)
            for k in ('cm:extra_elite', 'cm:suppress_elites', 'cm:last_stage_harder', 'cm:fit_start', 'cm:goal_start', 'cm:client_upset'):
                self.assertNotIn(k, txt, x['id'])


if __name__ == '__main__':
    unittest.main()
