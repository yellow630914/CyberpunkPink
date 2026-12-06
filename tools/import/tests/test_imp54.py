"""IMP-54：補 5 張只有 id 的輿論牌，與 org_corp 開場線 12 個「打一場」的戰敗事件 df_corp_stairwell。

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

NEW = ['card_hero_clip', 'card_testimony', 'card_second_source', 'card_false_sighting', 'card_lookbook']
BUILTIN = {'card_interview', 'card_boost', 'card_wind', 'card_guard', 'card_mute', 'card_shift', 'card_army', 'card_inside_scoop'}


def _load(kind):
    p = os.path.join(OUT, kind + '.json')
    if not os.path.exists(p):
        raise unittest.SkipTest(f'{p} 還沒產出')
    d = json.load(open(p, encoding='utf-8'))
    return d if isinstance(d, list) else d.get('entries', [])


class TestFiveCards(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.cards = {e['id']: e for e in _load('opinion_card')}

    def test_cards_exist_and_pass_schema(self):
        table = schema.load_schema('opinion_card')
        for c in NEW:
            self.assertIn(c, self.cards)
            self.assertEqual(schema.check_entry(table, self.cards[c]), [], c)
        self.assertEqual(len(self.cards), 12)

    def test_hero_clip_is_wind_plus_two(self):
        c = self.cards['card_hero_clip']
        self.assertEqual((c['kind'], c['wind']), ('line', 2))   # QUESTS 連動一覽：「英雄」說法牌，風向 +2

    def test_every_add_card_resolves(self):
        known = set(self.cards) | BUILTIN
        used = set()
        for c in _load('commission'):
            used |= set(re.findall(r'"add_card":\s*"(card_[a-z0-9_]+)"', json.dumps(c, ensure_ascii=False)))
        for c in NEW:
            self.assertIn(c, used, f'{c} 沒有被任何委託用到')
        self.assertFalse(used - known, used - known)

    def test_no_unresolved_card_notes(self):
        p = os.path.join(OUT, 'quest.unresolved.json')
        if not os.path.exists(p):
            self.skipTest('沒有 quest.unresolved.json')
        self.assertNotIn('開場表的牌', open(p, encoding='utf-8').read())


class TestCorpStairwell(unittest.TestCase):
    def test_event(self):
        df = {e['id']: e for e in _load('defeat_event')}
        e = df['df_corp_stairwell']
        self.assertFalse(e['fails_commission'])
        self.assertEqual(e['factions'], [])
        opts = e['versions']['default']['stages'][0]['options']
        keys = {x['key'] for o in opts for x in o['outcomes']['any'] if x['kind'] == 'flag'}
        self.assertEqual(keys, {'story:org_corp_item_lost', 'story:org_corp_recall'})

    def test_twelve_nodes_point_to_it(self):
        q = next(e for e in _load('quest') if e['id'] == 'org_corp')
        nodes = [n for n in q['nodes'] if n.get('kind') == 'combat']
        self.assertEqual(len(nodes), 12)
        for n in nodes:
            self.assertEqual(n['combat'].get('defeat'), 'df_corp_stairwell', n['id'])
            self.assertNotIn('fail', n, n['id'])   # 只有 defeat、沒有 fail
            self.assertNotIn('自訂', n.get('text', ''))


    def test_twelve_nodes_closed_after_item_lost(self):
        q = next(e for e in _load('quest') if e['id'] == 'org_corp')
        for n in [n for n in q['nodes'] if n.get('kind') == 'combat']:
            req = n['requires']
            self.assertIn('org_corp_item_lost', req.get('flags_none', []), n['id'])
            self.assertIn('org_corp_pick_fight', req['flags'], n['id'])


if __name__ == '__main__':
    unittest.main()
