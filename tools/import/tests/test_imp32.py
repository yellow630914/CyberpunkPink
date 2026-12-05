"""IMP-32：戰敗事件的效果和事件用同一套讀法（lib/ev_clauses.py）。

規格：dev/work/IMP-31.md 的總指揮審定（決定 1 的轉換器那一半）；dev/work/IMP-32.md。
兩邊（defeat._effects 與 events 的 parse_clause）對同一句要得到一樣的結果；defeat.py 不再自己讀 move／chain／owed／fame。
"""
import inspect
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import defeat  # noqa: E402
from lib.ev_clauses import build_rules, parse_clause  # noqa: E402
from lib.ev_names import Names  # noqa: E402

NAMES = Names()
RULES = build_rules(NAMES)
BLOCK = next(iter(NAMES.blocks))
BLOCK_ID = NAMES.blocks[BLOCK]
ITEM = next(iter(NAMES.items))
ITEM_ID = NAMES.items[ITEM]


def df(text):
    un: list = []
    out = defeat._effects(text, NAMES, RULES, {}, un, 'df_x', 1)
    return out, un


def ev(text):
    r = parse_clause(text, NAMES, {}, RULES)
    return r.effects, r.problems


class SameReading(unittest.TestCase):
    def check(self, text, effects):
        a, ua = df(text)
        b, ub = ev(text)
        self.assertEqual(a, effects)
        self.assertEqual(b, effects)
        self.assertEqual(ua, [])
        self.assertEqual(ub, [])

    def test_move_to_block_name_and_id(self):
        self.check(f'`move {BLOCK}`', [{'kind': 'move', 'block': BLOCK_ID}])
        self.check(f'`move {BLOCK_ID}`', [{'kind': 'move', 'block': BLOCK_ID}])

    def test_move_object_form_unchanged(self):
        self.check(f'`move {{ block: {BLOCK_ID} }}`', [{'kind': 'move', 'block': BLOCK_ID}])

    def test_move_inside_a_longer_clause(self):
        a, _ = df(f'`move {BLOCK}` 回到街上')   # 以前只認整句就是 `move …`
        self.assertEqual(a, [{'kind': 'move', 'block': BLOCK_ID}])

    def test_owed(self):
        self.check('`owed $a small`', [{'kind': 'owed', 'who': '$a', 'size': 'small'}])
        self.check('`owed $d mid`', [{'kind': 'owed', 'who': '$d', 'size': 'mid'}])
        self.check('`owed $b 中`', [{'kind': 'owed', 'who': '$b', 'size': 'mid'}])
        self.check('`owed { who: $a, size: big }`', [{'kind': 'owed', 'who': '$a', 'size': 'big'}])

    def test_owed_medium_still_no_alias(self):
        for f in (df, ev):
            eff, pr = f('`owed $a medium`')
            self.assertEqual(eff, [])
            self.assertIn('不收別名', pr[0]['reason'])

    def test_chain(self):
        self.check('`chain df_next`', [{'kind': 'chain', 'event': 'df_next'}])
        self.check('`chain { event: ev_x }`', [{'kind': 'chain', 'event': 'ev_x'}])

    def test_roster_add(self):
        self.check('`roster_add $a`', [{'kind': 'roster_add', 'who': '$a'}])
        self.check('`roster_add npc_lian`', [{'kind': 'roster_add', 'who': 'npc_lian'}])

    def test_tendency(self):
        self.check('`tendency 標記`', [{'kind': 'tendency', 'tag': NAMES.tendency['標記']}])
        self.check('`tendency 服從 +1`', [{'kind': 'tendency', 'tag': NAMES.tendency['服從']}])
        self.check('`tendency { tag: tg_sub, to: deep }`', [{'kind': 'tendency', 'tag': 'tg_sub', 'to': 'deep'}])

    def test_item(self):
        self.check(f'`item {ITEM}`', [{'kind': 'item', 'id': ITEM_ID, 'qty': 1}])
        self.check(f'`item {{ id: {ITEM_ID}, qty: 2 }}`', [{'kind': 'item', 'id': ITEM_ID, 'qty': 2}])

    def test_memory(self):
        self.check('`memory 祭典的那一晚`', [{'kind': 'memory', 'text': '祭典的那一晚'}])
        self.check('`memory $a 品味`', [{'kind': 'memory', 'text': '品味', 'who': ['$a']}])

    def test_fame(self):
        d = NAMES.district('鏽帶')
        self.check('`fame 鏽帶 +3`', [{'kind': 'fame', 'key': d, 'amount': 3}])
        self.check('`fame （這一區） +3`', [{'kind': 'fame', 'amount': 3}])
        self.check('`fame +3`', [{'kind': 'fame', 'amount': 3}])

    def test_amounts(self):
        self.check('`cash −650`', [{'kind': 'cash', 'amount': -650}])
        self.check('`load +2`', [{'kind': 'load', 'amount': 2}])
        self.check('`sink −1`', [{'kind': 'sink', 'amount': -1}])
        self.check('`bill +200`', [{'kind': 'bill', 'amount': 200}])


def un_of(text):
    un: list = []
    defeat._effects(text, NAMES, RULES, {}, un, 'df_x', 1)
    return un


class SameHolds(unittest.TestCase):
    """寫不全的簡寫：兩邊都 hold、同一個原因；不猜。"""

    def both(self, text):
        a, ua = df(text)
        b, ub = ev(text)
        self.assertEqual(a, b)
        self.assertEqual([(p['class'], p['reason']) for p in ua], [(p['class'], p['reason']) for p in ub])
        self.assertTrue(ub)   # 事件那邊 events.py 把每個 problem 都當 hold；defeat 也是（_p 預設 hold=True）
        self.assertTrue(all(x['hold'] for x in un_of(text)))
        return a, ub

    def test_bare_keywords(self):
        for t in ('`item`', '`memory`', '`move`', '`chain`', '`roster_add`'):
            a, p = self.both(t)
            self.assertEqual(a, [], t)

    def test_move_to_district_name_or_placeholder(self):
        for t in ('`move 鏽帶`', '`move （這一區）`', '`move 地下層`'):
            _a, p = self.both(t)
            self.assertIn('查不到街區', p[0]['reason'])

    def test_item_without_name(self):
        for t in ('`item +1`', '`item −1～2（拆走的義體）`', '`item +（一半）`'):
            _a, p = self.both(t)
            self.assertIn('沒寫是哪一件', p[0]['reason'])

    def test_unknown_item_name(self):
        _a, p = self.both('`item 一截紅領結`')
        self.assertEqual(p[0]['class'], 'dict-miss')

    def test_tendency_not_a_tag_or_count(self):
        _a, p = self.both('`tendency 不是標籤`')
        self.assertEqual(p[0]['class'], 'dict-miss')
        _a, p = self.both('`tendency <習慣的標籤>`')
        self.assertEqual(p[0]['class'], 'dict-miss')
        _a, p = self.both('`tendency 服從 +2`')   # 欄位沒有次數，不拆成兩筆
        self.assertEqual(p[0]['class'], 'not-expressible')

    def test_placeholder_amounts(self):
        for t in ('`cash −（一半）`', '`bill 賠償 +`', '`sink`', '`load`'):
            self.both(t)

    def test_fame_unknown_district(self):
        _a, p = self.both('`fame 不存在的區 +3`')
        self.assertEqual(p[0]['class'], 'dict-miss')


class NoSecondReader(unittest.TestCase):
    def test_defeat_effects_only_calls_parse_clause(self):
        src = inspect.getsource(defeat._effects)
        self.assertIn('parse_clause', src)
        for w in ("'owed'", "'move'", "'chain'", "'fame'"):
            self.assertNotIn(w, src)

    def test_in_option_outcomes(self):
        un: list = []

        class It:
            line = 1
            children: list = []
            text = f'「走」`id: go` 無檢定：`owed $a small`、`move {BLOCK}`、`tendency 服從 +1`、`roster_add $a`'

        opt = defeat._option(It(), NAMES, RULES, {}, un, 'df_x', 1)
        self.assertEqual(un, [])
        self.assertEqual([e['kind'] for e in opt['outcomes']['any']], ['owed', 'move', 'tendency', 'roster_add'])


if __name__ == '__main__':
    unittest.main()
