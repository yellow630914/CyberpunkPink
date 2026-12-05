"""M7-engine-I 留給轉換器（IMP-27 之後）接的驗收測試：引擎已經有的寫法，轉換器還不會讀。標「現在會失敗」的那幾條，轉換器做完要全過。

規格：dev/work/M7-engine-I.md 第 5 節「給轉換器」；dev/adr/0056（第一節版本物件、第二節 pick、第三節 carry、第五節 $role.attr、第八節 commission_mod）；
EVENTS 2.1（cast 的 pick、carry；版本物件的 cast）、2.4（commission_mod、$a.faction）。
跑法：cd tools/import && python3 -I pending/test_m7_engine_i.py（放在 pending/，不在 tests/ 的 discover 裡；做完搬到 tests/）
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

from lib.ev_cast import merge_versions, parse_cast  # noqa: E402
from lib.ev_clauses import build_rules, parse_clause  # noqa: E402
from lib.ev_names import Names  # noqa: E402

NAMES = Names()
RULES = build_rules(NAMES)


def clause(t):
    return parse_clause(t, NAMES, {}, RULES)


def cast(t):
    return parse_cast(t, NAMES)


class CastPick(unittest.TestCase):
    """IM4／GG-9：引擎有 cast[].pick 了（ADR 0056 第二節）。ev_cast.py 的 PICK_ONLY 不再記 not-expressible，改寫進 pick。"""

    def test_pick_object(self):
        # 現在會失敗：pick 不在 CAST_KEYS（field-mismatch）
        r = cast('`$a: { pick: { top_tag: relation, otherwise: npc_hearthside } }`')
        self.assertEqual(r.problems, [])
        self.assertEqual(r.cast, [{'role': 'a', 'pick': {'top_tag': 'relation', 'otherwise': 'npc_hearthside'}}])

    def test_pick_with_known(self):
        # 現在會失敗：pick 和 known 一起寫（known 的篩選照算）
        r = cast('`$a: { known: { stage: familiar }, pick: { gate_waiting: true } }`')
        self.assertEqual(r.problems, [])
        self.assertEqual(r.cast, [{'role': 'a', 'known': {'stage': 'familiar'}, 'pick': {'gate_waiting': True}}])

    def test_shorthand_roster(self):
        # 現在會失敗：簡寫的 roster、gate_waiting 收進 pick（不是 not-expressible）
        r = cast('`$a: { roster: true }`；`$b: { gate_waiting: true }`')
        self.assertEqual(r.problems, [])
        self.assertEqual(r.cast, [{'role': 'a', 'pick': {'roster': True}}, {'role': 'b', 'pick': {'gate_waiting': True}}])

    def test_shorthand_relation(self):
        # 現在會失敗：relation_next 是 relation_step: true 的舊說法；relation_step: 2 只收第二步
        r = cast('`$a: { relation_next: true }`；`$b: { relation_step: 2 }`')
        self.assertEqual(r.problems, [])
        self.assertEqual(r.cast, [{'role': 'a', 'pick': {'relation_step': True}}, {'role': 'b', 'pick': {'relation_step': 2}}])

    def test_pick_needs_no_kind(self):
        # 現在會失敗：只寫 pick 的那一位不補 gen: {}（候選是主角認識的人，或 top_tag 的流竄 AI）
        r = cast('`$a: { pick: { roster: true } }`')
        self.assertNotIn('gen', r.cast[0] if r.cast else {'gen': {}})

    def test_pick_with_npc_rejected(self):
        # pick 不能和 npc、gen、trigger 一起寫（引擎 castProblems 一樣擋）
        r = cast('`$a: { npc: npc_amber, pick: { roster: true } }`')
        self.assertEqual(r.cast, [])
        self.assertTrue(r.problems)


class CastCarry(unittest.TestCase):
    """BP3：chain 帶出來的事件預設沿用前一件同名的人；寫 carry: false 的那一位重抽（ADR 0056 第三節）。"""

    def test_carry_false(self):
        # 現在會失敗：carry 不在 CAST_KEYS
        r = cast('`$a: { gen: { gender: female }, carry: false }`')
        self.assertEqual(r.problems, [])
        self.assertEqual(r.cast, [{'role': 'a', 'gen': {'gender': 'female'}, 'carry': False}])

    def test_carry_true_rejected(self):
        # carry 只能寫 false（預設就是沿用）
        r = cast('`$a: { gen: {}, carry: true }`')
        self.assertTrue(r.problems)


class VersionCast(unittest.TestCase):
    """IM5：版本物件可以寫自己的 cast（ADR 0056 第一節）。各版本換成另一個人的角色，不再是 cast-swap（hold），改寫進 versions.<版本>.cast。"""

    def test_merge_versions_over(self):
        # 現在會失敗：ev_cast 沒有 merge_versions_over
        try:
            from lib.ev_cast import merge_versions_over
        except ImportError:
            self.fail('lib/ev_cast.py 要有 merge_versions_over(per) -> (cast, overrides, bad)')
        per = {
            'default': [{'role': 'a', 'npc': 'npc_amber'}, {'role': 'b', 'gen': {'gender': 'female'}}],
            'masc': [{'role': 'a', 'npc': 'npc_kai'}, {'role': 'b', 'gen': {'gender': 'male'}}],
            'yuri': [{'role': 'a', 'npc': 'npc_amber'}, {'role': 'b', 'gen': {'gender': 'female'}}],
        }
        base, over, bad = merge_versions_over(per)
        # 只差性別的照舊合成 gender 物件；換成另一個人的寫進那一版的 cast（只寫不一樣的那一位）
        self.assertEqual(base, [{'role': 'a', 'npc': 'npc_amber'}, {'role': 'b', 'gen': {'gender': {'default': 'female', 'masc': 'male', 'yuri': 'female'}}}])
        self.assertEqual(over, {'masc': [{'role': 'a', 'npc': 'npc_kai'}]})
        self.assertEqual(bad, [])

    def test_merge_versions_unchanged(self):
        # 舊的 merge_versions 行為不變（events.py 還在用；換成 merge_versions_over 後可以留著或拿掉）
        per = {'default': [{'role': 'a', 'npc': 'npc_amber'}], 'masc': [{'role': 'a', 'npc': 'npc_amber'}]}
        self.assertEqual(merge_versions(per), ([{'role': 'a', 'npc': 'npc_amber'}], []))


class Effects(unittest.TestCase):
    """GH-11 commission_mod 與 BP8 的 $a.faction（ADR 0056 第五、八節）。"""

    def test_commission_mod(self):
        # 反引號的寫法從參數表自動認得（參數表 engine/data/schemas/params/effect/commission_mod.json 已經有；這條守住）
        r = clause('`commission_mod { extra_elite: 1 }`')
        self.assertEqual(r.problems, [])
        self.assertEqual(r.effects, [{'kind': 'commission_mod', 'extra_elite': 1}])
        r = clause('`commission_mod { suppress_elites: 2, harder: true, stage: next }`')
        self.assertEqual(r.effects, [{'kind': 'commission_mod', 'suppress_elites': 2, 'harder': True, 'stage': 'next'}])

    def test_cm_flags_to_commission_mod(self):
        # 現在會失敗：還沒改寫的內容（EVENTS_CITY 委託副本內的事件）寫的旗標 cm:*（沒有人讀）照 ADR 0056 第八節的對照表換成 commission_mod。
        # value: true 的遭遇類換成 1 個；數字的照抄；last_stage_harder 換成 harder。內容改寫成 commission_mod 之後這張對照表可以拿掉。
        r = clause('`flag { key: cm:extra_elite, value: true }`')
        self.assertEqual(r.effects, [{'kind': 'commission_mod', 'extra_elite': 1}])
        r = clause('`flag { key: cm:fit_start, value: 15 }`')
        self.assertEqual(r.effects, [{'kind': 'commission_mod', 'fit_start': 15}])
        r = clause('`flag { key: cm:last_stage_harder, value: true }`')
        self.assertEqual(r.effects, [{'kind': 'commission_mod', 'harder': True}])
        r = clause('`flag { key: cm:client_upset, value: true }`')
        self.assertEqual(r.effects, [{'kind': 'commission_mod', 'client_upset': True}])
        # 其他 cm:* 旗標（cm:guard_badge 這類敘事的）照舊是旗標
        r = clause('`flag { key: cm:guard_badge, value: true }`')
        self.assertEqual(r.effects, [{'kind': 'flag', 'key': 'cm:guard_badge', 'value': True}])

    def test_role_faction_key(self):
        # 現在會失敗（如果轉換器把 $a.faction 當成查不到的勢力 id）：$a.faction 原樣留給引擎在事件開的時候換
        r = clause('`hostility { key: $a.faction, amount: 3 }`')
        self.assertEqual(r.problems, [])
        self.assertEqual(r.effects, [{'kind': 'hostility', 'key': '$a.faction', 'amount': 3}])


if __name__ == '__main__':
    unittest.main()
