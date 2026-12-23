"""IMP-53（自訂輿論牌 7 張）與 FIX-Q8（戰敗點指到新事件、柊的一週冷卻、軟著陸樣品的藥效）。

規格：docs/content/COMMISSION_TEMPLATES.md（牌的欄位）、QUESTS.md、DEFEAT_EVENTS.md（df_duel_hiiragi）、docs/gear/ITEMS.md 4.2。
讀 build_all 產出的 out/*.json；沒有產出時跳過。
"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
OUT = os.path.join(IMPORT, 'out')
sys.path.insert(0, IMPORT)

from lib import schema  # noqa: E402

CARDS = ['card_backup_30s', 'card_gasoline_cam', 'card_ledger_page', 'card_master_30s', 'card_old_ad', 'card_raid_order', 'card_trace_order']


def _load(kind):
    p = os.path.join(OUT, kind + '.json')
    if not os.path.exists(p):
        raise unittest.SkipTest(f'{p} 還沒產出')
    d = json.load(open(p, encoding='utf-8'))
    return d if isinstance(d, list) else d.get('entries', [])


class TestCards(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cards = {e['id']: e for e in _load('opinion_card')}

    def test_seven_cards_pass_schema(self):
        self.assertTrue(set(CARDS) <= set(self.cards))   # IMP-54 又補了 5 張，共 12 張
        table = schema.load_schema('opinion_card')
        for e in self.cards.values():
            self.assertEqual(schema.check_entry(table, e), [], e['id'])

    def test_names_follow_quests_text(self):
        names = {c: self.cards[c]['name'] for c in CARDS}
        self.assertEqual(names['card_master_30s'], '母帶的前三十秒')
        self.assertEqual(names['card_backup_30s'], '備份的前三十秒')
        self.assertEqual(names['card_gasoline_cam'], '後門巷子的監視畫面')
        self.assertEqual(names['card_ledger_page'], '退伍金只付了一半的那一頁')
        self.assertEqual(names['card_old_ad'], '二十年前的那張廣告')
        self.assertEqual(names['card_raid_order'], '搜查令')
        self.assertEqual(names['card_trace_order'], '追蹤她的工單')

    def test_kinds_and_numbers(self):
        for c in ('card_gasoline_cam', 'card_ledger_page', 'card_old_ad', 'card_raid_order', 'card_trace_order'):
            self.assertEqual(self.cards[c]['kind'], 'fuel')
            self.assertGreater(self.cards[c]['voice'], 4, c)   # 比內幕牌（4）高
        self.assertEqual(self.cards['card_master_30s']['kind'], 'line')
        self.assertEqual(self.cards['card_backup_30s']['kind'], 'line')
        self.assertGreater(self.cards['card_master_30s']['wind'], self.cards['card_backup_30s']['wind'])
        self.assertIs(self.cards['card_master_30s'].get('inside'), True)   # 對手不能下架
        self.assertNotIn('inside', self.cards['card_backup_30s'])

    def test_add_card_wired_back_in_commissions(self):
        used = set()
        for c in _load('commission'):
            used |= set(re.findall(r'"add_card":\s*"(card_[a-z0-9_]+)"', json.dumps(c, ensure_ascii=False)))
        for c in CARDS:
            self.assertIn(c, used, f'{c} 沒有任何委託的開場表用到')

    def test_every_used_card_exists(self):
        known = set(self.cards) | {'card_interview', 'card_boost', 'card_wind', 'card_guard', 'card_mute', 'card_shift', 'card_army', 'card_inside_scoop'}
        for c in _load('commission'):
            for m in re.findall(r'"add_card":\s*"(card_[a-z0-9_]+)"', json.dumps(c, ensure_ascii=False)):
                self.assertIn(m, known, c['id'])


class TestDefeatNodes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.quests = {e['id']: e for e in _load('quest')}
        cls.df = {e['id']: e for e in _load('defeat_event')}

    def _node(self, q, nid):
        return next(n for n in self.quests[q]['nodes'] if str(n['id']) == nid)

    def test_nodes_point_to_new_events(self):
        want = [
            ('pth_gunner', '7a', 'df_duel_hiiragi'),
            ('pth_gunner', '7b', 'df_duel_hiiragi'),
            ('fc_hizakura', '3', 'df_exam_guestroom'),
            ('fc_kunlun', '3a', 'df_exam_lounge'),
            ('fc_maids', '2a', 'df_exam_lounge'),
            ('fc_orihime', '2a', 'df_arrest_orihime'),
            ('oth_peach7', '2a', 'df_arrest_orihime'),
        ]
        for q, nid, did in want:
            n = self._node(q, nid)
            self.assertEqual(n['combat'].get('defeat'), did, f'{q} {nid}')
            self.assertIn(did, self.df)
            self.assertNotIn('fail', n, f'{q} {nid}：戰敗不算失敗，只寫 defeat、不寫 fail')

    def test_duel_gate_one_week(self):
        a, b = self._node('pth_gunner', '7a'), self._node('pth_gunner', '7b')
        self.assertIn('pth_gunner_duel_lost', a['requires']['flags_none'])
        self.assertIn('pth_gunner_duel_lost', b['requires']['flags'])
        self.assertEqual(b['requires']['flag'], {'key': 'pth_gunner_duel_ready'})
        # 7b 的成功與 7a 相同（贏了拿「柊」、結局 duel_won）
        self.assertEqual(a['success'], b['success'])
        ev = self.df['df_duel_hiiragi']['versions']['default']['stages'][0]['options'][0]['outcomes']['any']
        self.assertIn({'kind': 'flag', 'key': 'story:pth_gunner_duel_lost', 'value': True}, ev)
        later = next(e for e in ev if e['kind'] == 'later')
        self.assertEqual(later['after_hours'], 168)
        self.assertEqual(later['flags'], {'pth_gunner_duel_ready': True})
        # later 的旗標不能是 story:（引擎擋）
        self.assertFalse(any(k.startswith('story:') for k in later['flags']))

    def test_event_later_always_has_npc(self):
        # 效果 later 一定要有 npc（引擎的要求）；寫了 npc 的照轉（0ly，C3-063、066），沒寫的說明不轉
        found = []

        def walk(eid, o):
            if isinstance(o, dict):
                if o.get('kind') == 'later':
                    found.append(eid)
                    self.assertTrue(o.get('npc'), f'{eid} 的 later 沒有 npc')
                for v in o.values():
                    walk(eid, v)
            elif isinstance(o, list):
                for v in o:
                    walk(eid, v)
        for e in _load('event'):
            walk(e['id'], e)
        self.assertIn('ev_ad_bond_rival_suitor', found)
        self.assertIn('ev_ad_cap_choice', found)


class TestSoftLanding(unittest.TestCase):
    def test_drug_mechanics(self):
        it = next(e for e in _load('item') if e['id'] == 'drug_soft_landing_sample')
        d = it['drug']
        self.assertEqual(d['duration'], {'minutes': 480})
        self.assertIs(d['eases_withdrawal'], True)
        self.assertEqual(d['after']['instant'], [{'kind': 'sink', 'amount': 1}])
        self.assertNotIn('addiction', d)   # ITEMS：成癮「沒有」
        self.assertEqual(it['use'], {'ap': 1, 'target': 'self', 'effects': [{'op': 'drug'}]})


if __name__ == '__main__':
    unittest.main()
