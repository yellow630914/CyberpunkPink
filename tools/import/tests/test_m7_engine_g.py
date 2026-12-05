"""M7-engine-G 留給轉換器（IMP-26）接的驗收測試：引擎已經有的寫法，轉換器還不會寫。IMP-26A 做完全過，已從 pending/ 搬進 tests/。

規格：dev/work/M7-engine-G.md「之後要接的」；dev/adr/0052；EVENTS 2.4（簡寫的戰鬥）、4.1（地點種類 → 觸發點）、DATA 第 5 節（stage.swap、chain_only）。
跑法：python3 -I -m unittest discover -s tools/import/tests -t tools/import（或單跑這個檔）。
"""
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

from lib.ev_clauses import build_rules, parse_clause  # noqa: E402
from lib.ev_names import Names  # noqa: E402
import defeat  # noqa: E402
import events  # noqa: E402

NAMES = Names()
RULES = build_rules(NAMES)

_EVENTS = None
_DEFEAT = None


def ev():
    global _EVENTS
    if _EVENTS is None:
        _EVENTS = events.convert()
    return _EVENTS


def df():
    global _DEFEAT
    if _DEFEAT is None:
        _DEFEAT = defeat.convert()
    return _DEFEAT


def clause(t):
    return parse_clause(t, NAMES, {}, RULES)


def events_dict():
    import json
    with open(os.path.join(IMPORT, 'dict', 'events.json'), encoding='utf-8') as f:
        return json.load(f)['_meta']


def entry(r, eid):
    """整批輸出裡的一件（收進來的或扣著的都算）。"""
    for e in r['entries']:
        if e['id'] == eid:
            return e
    for h in r['held']:
        if h['id'] == eid:
            return h['entry']
    return None


class FightShortForm(unittest.TestCase):
    """BL7：「戰鬥（勢力）」寫成簡寫的戰鬥指示 { kind: fight, faction? , ranks? }，敵人由引擎照預設組（EVENTS 2.4）。"""

    def test_faction_only(self):
        r = clause('戰鬥（伊甸園）')
        self.assertEqual(r.effects, [{'kind': 'fight', 'faction': 'eden'}])
        self.assertEqual([p for p in r.problems if p.get('hold', True)], [])

    def test_bare(self):
        r = clause('戰鬥')
        self.assertEqual(r.effects, [{'kind': 'fight'}])
        self.assertEqual(r.problems, [])

    def test_named_faction(self):
        self.assertEqual(clause('失敗，戰鬥（拆體客）').effects, [{'kind': 'fight', 'faction': 'strippers'}])

    def test_rank_words(self):
        # 「一名精英」「兩個雜兵」這類寫法讀成 ranks；括號裡其餘的敘述不擋
        r = clause('戰鬥（特攻姬一名精英，其他人不出手）')
        self.assertEqual(r.effects, [{'kind': 'fight', 'faction': 'tokko', 'ranks': ['elite']}])


class InheritSwap(unittest.TestCase):
    """BL10：繼承之後「`$a` 換成 `$b`」寫成 stage.swap { a: b }（DATA 第 5 節）。"""

    SWAP = re.compile(r'`\$([a-d])`\s*換成\s*`\$([a-d])`')

    def test_pure_swaps_resolve(self):
        # 只有角色對換（加上換過之後本來就會得到的 circles）的那幾段：去掉對換的片語之後沒有別的「換成」「改成」。
        # 另外改了文字的（開場改成…、某人換成女性的…）是 stage 自己寫 text 或 options 的事，不在這一條（見工單 GG 段）
        left = []
        for u in df()['unresolved']:
            t = u.get('text', '')
            if self.SWAP.search(t):
                rest = self.SWAP.sub('', t)
                if '換成' not in rest and '改成' not in rest:
                    left.append(u)
        self.assertEqual(left, [], f'還有 {len(left)} 處純角色對換沒有寫成 swap')

    def test_swap_written(self):
        found = False
        for e in df()['entries'] + [h['entry'] for h in df()['held']]:
            for v in (e.get('versions') or {}).values():
                for st in (v.get('stages') or []) if isinstance(v, dict) else []:
                    if isinstance(st, dict) and st.get('swap') == {'a': 'b'} and 'inherit' in st:
                        found = True
        self.assertTrue(found, '沒有任何一段寫出 swap { a: b }')


class BridgeTrigger(unittest.TestCase):
    """BL3：橋接區（block kind bridge，id 開頭 br_）的街頭事件沒寫觸發點時補 enter_bridge、walk，不是 enter_block（EVENTS 4.1）。
    EVENTS_CITY 的 ev_st_bridge_pickpocket 現在明寫 `enter_bridge`（DOC-EV3 改的），觸發點讀設計書寫的；補的規則另用沒寫觸發點的合成事件驗（IMP-26A IM1）。"""

    def test_bridge_pickpocket(self):
        e = entry(ev(), 'ev_st_bridge_pickpocket')
        self.assertIsNotNone(e)
        self.assertIn('enter_bridge', e['triggers'])
        self.assertNotIn('enter_block', e['triggers'])
        self.assertEqual(e.get('where'), {'block': 'br_lower_gate'})

    def test_derived_when_not_written(self):
        from lib.ev_where import parse_where
        w = parse_where('街頭；下城口；白天。', 'street', NAMES, events_dict())
        self.assertEqual(w.triggers, [])
        self.assertEqual(w.where, {'block': 'br_lower_gate'})
        # 觸發點的補法在 convert_one；這裡直接驗：只有 br_ 的街區補 enter_bridge、walk
        self.assertEqual(events.street_triggers({'block': 'br_lower_gate'}), ['enter_bridge', 'walk'])
        self.assertEqual(events.street_triggers({'block': ['br_lower_gate', 'b_hive_east_gate']}), ['enter_block', 'enter_bridge', 'walk'])
        self.assertEqual(events.street_triggers({'block': 'b_hive_east_gate'}), ['enter_block', 'walk'])


class ChainOnly(unittest.TestCase):
    """BM6：「只由某件事件帶出」寫成 chain_only: true，不再用 requires: flag { key: never } 擋。"""

    def test_reef_ring_loss(self):
        e = entry(ev(), 'nt_reef_ring_loss')
        self.assertIsNotNone(e)
        self.assertIs(e.get('chain_only'), True)
        self.assertNotIn('never', repr(e.get('requires')))
        self.assertEqual([u for u in ev()['unresolved'] if u.get('id') == 'nt_reef_ring_loss' and 'requires' in u.get('reason', '')], [])


if __name__ == '__main__':
    unittest.main()
