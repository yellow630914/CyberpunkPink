"""v0.1.9 H8：戰鬥指示的先手（ambush）——白話「戰鬥（…），你們先手」與反引號的寫法。"""
import unittest

from tests.test_ev_26a import clause
import events
from lib.ev_clauses import directive_problems


class TestAmbush(unittest.TestCase):
    def test_plain(self):
        by = {x['id']: x for x in events.convert()['entries']}
        o = by['hm_door_assassin']['options'][0]['outcomes']
        self.assertEqual([o['success'][0].get('ambush'), o['fail'][0].get('ambush')], ['ally', None])
        self.assertEqual(by['si_wreck_divers']['options'][2]['outcomes']['any'], [{'kind': 'fight', 'ambush': 'ally'}])

    def test_backtick(self):
        self.assertEqual(clause('`fight { faction: eden, ambush: ally }`').effects, [{'kind': 'fight', 'faction': 'eden', 'ambush': 'ally'}])

    def test_problems(self):
        self.assertEqual(directive_problems({'outcomes': {'any': [{'kind': 'fight', 'ambush': 'ally'}]}}), [])
        self.assertTrue(directive_problems({'outcomes': {'any': [{'kind': 'fight', 'ambush': 'x'}]}}))


if __name__ == '__main__':
    unittest.main()
