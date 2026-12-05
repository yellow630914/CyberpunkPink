"""M7-engine-H 留給轉換器（IMP-26 之後）接的驗收測試：引擎已經有的寫法，轉換器還不會讀。標「現在會失敗」的那幾條，轉換器做完要全過。

規格：dev/work/M7-engine-H.md 第 5 節「給轉換器」；dev/adr/0054；EVENTS 2.4（戰鬥指示的 on_win）、3.1（契約的觸發點）、4.5；DATA 第 4 節（cast 的 trigger）。
跑法：cd tools/import && python3 -I pending/test_m7_engine_h.py（放在 pending/，不在 tests/ 的 discover 裡；做完搬到 tests/）
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

from lib.ev_cast import parse_cast  # noqa: E402
from lib.ev_clauses import build_rules, parse_clause  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.ev_where import parse_where  # noqa: E402

NAMES = Names()
RULES = build_rules(NAMES)
_D = None


def clause(t):
    return parse_clause(t, NAMES, {}, RULES)


def where(line, scope='contract'):
    global _D
    if _D is None:
        # 和 events.py 讀同一份字典（dict/events.json 的 _meta：time_words、weekday_words）
        _D = json.load(open(os.path.join(IMPORT, 'dict', 'events.json'), encoding='utf-8'))['_meta']
    return parse_where(line, scope, NAMES, _D)


class ContractEffects(unittest.TestCase):
    """BN15：改契約本身的三個效果。反引號的寫法從參數表自動認得（這幾條現在就會過，守住不要退回旗標 ct:*）。"""

    def test_contract_term(self):
        r = clause('`contract_term { op: add, rule: { kind: curfew, value: 23 } }`')
        self.assertEqual(r.effects, [{'kind': 'contract_term', 'op': 'add', 'rule': {'kind': 'curfew', 'value': 23}}])
        self.assertEqual(r.problems, [])

    def test_order_state(self):
        self.assertEqual(clause('`order_state { to: delay, hours: 24 }`').effects, [{'kind': 'order_state', 'to': 'delay', 'hours': 24}])
        self.assertEqual(clause('`order_state { to: cancel, npc: $a }`').effects, [{'kind': 'order_state', 'to': 'cancel', 'npc': '$a'}])

    def test_contract_relation(self):
        self.assertEqual(clause('`contract_relation { to: up }`').effects, [{'kind': 'contract_relation', 'to': 'up'}])


class ContractTriggers(unittest.TestCase):
    """BN16：契約範圍多四個觸發點 overdue、rule、ask_order、negotiate（engine/data/rules/event_scopes.json）。"""

    def test_backtick_triggers(self):
        # 反引號的寫法照範圍表認得（現在就會過）
        w = where('契約；`overdue`；`where: { penalty: lock }`')
        self.assertEqual(w.triggers, ['overdue'])
        self.assertEqual(w.where, {'penalty': 'lock'})
        self.assertEqual(where('契約；`rule`；`where: { rule: curfew, at: warn }`').where, {'rule': 'curfew', 'at': 'warn'})

    def test_trigger_words(self):
        # 現在會失敗：白話的觸發點（TRIGGER_WORDS）還沒有這四個
        self.assertEqual(where('契約；指令逾期').triggers, ['overdue'])
        self.assertEqual(where('契約；規矩快到時').triggers, ['rule'])
        self.assertEqual(where('契約；主動要求指令').triggers, ['ask_order'])
        self.assertEqual(where('契約；提出談判').triggers, ['negotiate'])


class FightOnWin(unittest.TestCase):
    """BO8：戰鬥指示的 on_win（打贏了才給的效果）。"""

    def test_backtick(self):
        # 反引號的寫法（數字用全形的負號，BO5）：現在就會過
        r = clause('`fight { faction: tokko, ranks: [elite], on_win: [{ kind: hostility, key: tokko, amount: −10 }] }`')
        self.assertEqual(r.effects, [{'kind': 'fight', 'faction': 'tokko', 'ranks': ['elite'], 'on_win': [{'kind': 'hostility', 'key': 'tokko', 'amount': -10}]}])

    def test_plain_words(self):
        # 現在會失敗：「打贏：」後面的效果現在被讀成當下就給（變成先扣敵對值再開打），要收進 on_win
        r = clause('戰鬥（特攻姬一名精英），打贏：特攻姬敵對值 −10')
        self.assertEqual(r.effects, [{'kind': 'fight', 'faction': 'tokko', 'ranks': ['elite'], 'on_win': [{'kind': 'hostility', 'key': 'tokko', 'amount': -10}]}])


class EmployerCast(unittest.TestCase):
    """BO1：登場角色 { trigger: employer }（觸發點 work 那份工作的雇主）。"""

    def test_structured(self):
        # 結構的寫法：現在就會過
        r = parse_cast('$a: { trigger: employer }', NAMES)
        self.assertEqual(r.cast, [{'role': 'a', 'trigger': 'employer'}])

    def test_plain_words(self):
        # 現在會失敗：白話「$a 雇主」寫成 { trigger: employer }，不是生成的人
        r = parse_cast('$a 雇主', NAMES)
        self.assertEqual(r.cast, [{'role': 'a', 'trigger': 'employer'}])
        self.assertEqual(r.problems, [])


if __name__ == '__main__':
    unittest.main()
