"""0ly：事件匯入工具讀錯的地方（dev/reports/verify/V-C1～V-C4、V-C7 根因 IMP）。不變式 4478～4483。"""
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
import events  # noqa: E402

NAMES = Names()
RULES = build_rules(NAMES)
with open(os.path.join(IMPORT, 'dict', 'events.json'), encoding='utf-8') as _f:
    D = json.load(_f)['_meta']


def clause(t):
    return parse_clause(t, NAMES, {}, RULES)


class Clauses(unittest.TestCase):
    """不變式 4478、4480：一個小句照原文的意思收。"""

    def test_paying_is_negative(self):
        for t, n in (('付現金 C$100 撤銷', -100), ('扒手摸走現金 C$30', -30), ('現金 C$100', 100), ('他付現金 C$50', 50)):
            self.assertEqual([e['amount'] for e in clause(t).effects if e['kind'] == 'cash'], [n], t)

    def test_threshold_and_percent_are_not_effects(self):
        for t in ('沉溺 80 以上', '好感 20 以下', '感載 −20%'):
            self.assertNotIn(8, [abs(e.get('amount', 0)) for e in clause(t).effects], t)
            self.assertNotIn(2, [abs(e.get('amount', 0)) for e in clause(t).effects], t)

    def test_quoted_original_is_not_effect(self):
        self.assertEqual(clause('擂台照規則（原本「贏：豔名 +3；輸：滿意 −5」近似）').effects, [])

    def test_not_given(self):
        self.assertEqual(clause('不給 `condition 被纏著`（被纏的是她）').effects, [])

    def test_rumor_marker_and_note(self):
        r = clause('一則情報（水下殘骸的入口，旗標 `wreck_entry`）')
        self.assertEqual([e.get('text') for e in r.effects if e['kind'] == 'rumor'], ['水下殘骸的入口'])
        r = clause('一則傳聞（收入照常）')
        self.assertEqual([e for e in r.effects if e['kind'] == 'rumor'], [{'kind': 'rumor'}])
        self.assertFalse(any(p['hold'] for p in r.reports))

    def test_fight_foe_alias(self):
        for t, f in (('回收員動手（戰鬥，伊甸園）', 'eden'), ('她把你交給警備局（戰鬥）', 'hizakura'), ('戰鬥（生體保全）', 'nectar')):
            self.assertEqual([e.get('faction') for e in clause(t).effects if e['kind'] == 'fight'], [f], t)
        r = clause('戰鬥（走私客，I 級）')
        self.assertEqual([p['class'] for p in r.reports], ['fight-no-faction'])

    def test_later_npc_anywhere(self):
        r = clause('`later { after_hours: 168, npc: $a, flags: { x: true } }`')
        self.assertEqual([e['kind'] for e in r.effects], ['later'])
        self.assertTrue(clause('`later { after_hours: 24, flags: { x: true } }`').reports)

    def test_partial_gen_and_two_people(self):
        c = parse_cast('$a 市場的攤販阿姨（女性，鄰里的面孔）、$b 她的兒子（男性，25 歲，在攤位幫忙）', NAMES)
        self.assertEqual(c.cast, [{'role': 'a', 'gen': {'gender': 'female'}}, {'role': 'b', 'gen': {'gender': 'male', 'age': 25}}])

    def test_district_next_to_block(self):
        w = parse_where('街頭；`enter_block`；蜂巢或舊港的貨櫃城。', 'street', NAMES, D)
        blocks = w.where['block']
        self.assertIn('b_oldport_container_city', blocks)
        self.assertIn('b_hive_atrium', blocks)


class Converted(unittest.TestCase):
    """不變式 4478～4483：整包轉出來的事件。"""

    @classmethod
    def setUpClass(cls):
        cls.out = events.convert()
        cls.e = {x['id']: x for x in cls.out['entries']}

    def options(self, eid):
        x = self.e[eid]
        if 'options' in x:
            return x['options']
        if 'stages' in x:
            return x['stages'][0]['options']
        return x['versions']['default'].get('options') or x['versions']['default']['stages'][0]['options']

    def test_same_as(self):
        pink = self.options('ev_st_hive_pink_leak')[0]['outcomes']
        self.assertTrue(pink['success'])
        self.assertNotIn('item', [e['kind'] for e in pink['success']])
        self.assertIn('fight', [e['kind'] for e in self.options('ev_st_42_eden_chase')[0]['outcomes']['fumble']])
        hotel = self.options('ev_st_42_hotel_raid')[2]['outcomes']['fail']
        self.assertIn('start', [e['kind'] for e in hotel])

    def test_checked_option_without_level_is_not_copied(self):
        out = self.options('wk_studio_s2_partner')[2]['outcomes']['fail']
        self.assertNotIn(('affinity', '$b'), [(e['kind'], e.get('key')) for e in out])

    def test_after_any_option(self):
        for o in self.options('ev_st_42_festival_block'):
            for g in o['outcomes'].values():
                self.assertIn('district_state', [e['kind'] for e in g])

    def test_on_win(self):
        out = self.options('si_forge_pit')[0]['outcomes']['any']
        self.assertEqual([e['kind'] for e in out], ['fight'])
        self.assertEqual([e['kind'] for e in out[0]['on_win']], ['cash', 'favor'])

    def test_lure(self):
        x = self.e['wa_silk_net']
        self.assertEqual(x['cast'], [{'role': 'a', 'npc': 'npc_tether'}])
        self.assertEqual(x['tags'], ['ai:絲', 'tendency:束縛', 'resist_lure'])
        opts = self.options('wa_silk_net')
        choice = lambda o: [e['choice'] for g in o.get('outcomes', {}).values() for e in g if e['kind'] == 'lure']
        self.assertEqual(choice(opts[1]), ['follow'])
        self.assertEqual(choice(opts[3]), ['ask'])

    def test_known_affinity_on_cast(self):
        x = self.e['wa_kiss_spread_pass']
        self.assertIn({'role': 'b', 'known': {'stage': 'dear'}}, x['cast'])
        self.assertNotIn('affinity', str(x.get('requires')))


if __name__ == '__main__':
    unittest.main()
