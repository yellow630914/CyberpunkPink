"""0ef：事件開頭正文用了 `$a`、卻沒有 cast（ev_ms_returned_neighbor）。
來源：dev/work/0e4-event-role-check.md 第三節（引擎 roleCheck 報的那一條警告）；dev/work/0ef-returned-neighbor-cast.md。
轉換器：開場正文用了 `$角色`、登場一行沒寫 → 補 `{ role, gen: {} }`（EVENTS_CITY 開頭「沒寫的照當下的區生成」）；ev_roles.scan 也掃事件開頭的 text。
不變式：2943。"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

from lib import ev_roles as er  # noqa: E402
import events  # noqa: E402


def ev(eid, text, cast=None, versions=None, chain_to=None):
    e = {'id': eid, 'name': eid, 'scope': 'mascot', 'triggers': ['walk'], 'text': text,
         'options': [{'id': 'o1', 'text': 'x', 'outcomes': {'any': [{'kind': 'chain', 'event': chain_to}] if chain_to else []}}]}
    if cast:
        e['cast'] = cast
    if versions:
        e['versions'] = versions
    return e


class TestScanText(unittest.TestCase):
    def test_text_only_role_is_reported_as_text(self):
        p = er.scan([ev('t1', '$a 家門口')])
        self.assertEqual([(x['event'], x['role'], x['path'], x['text_only']) for x in p], [('t1', 'a', 'text', True)])

    def test_text_with_cast_ok(self):
        self.assertEqual(er.scan([ev('t1', '$a 家門口', cast=[{'role': 'a', 'gen': {}}])]), [])

    def test_text_role_carried_by_chain_ok(self):
        es = [ev('t1', 'x', cast=[{'role': 'a', 'gen': {}}], chain_to='t2'), ev('t2', '$a 還在')]
        self.assertEqual(er.scan(es), [])

    def test_version_text(self):
        e = ev('t1', 'x', versions={'default': {'text': 'x'}, 'masc': {'text': '$b 來了'}})
        self.assertEqual([(x['version'], x['role']) for x in er.scan([e])], [('masc', 'b')])

    def test_text_in_option_effect_still_error(self):
        e = ev('t1', 'x')
        e['options'][0]['outcomes'] = {'any': [{'kind': 'affinity', 'key': '$a', 'amount': 1}]}
        self.assertFalse(er.scan([e])[0]['text_only'])


class TestConverted(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = events.convert()
        cls.by = {e['id']: e for e in cls.r['entries']}

    def test_returned_neighbor_has_cast(self):
        e = self.by['ev_ms_returned_neighbor']
        self.assertIn('$a', e['text'])
        self.assertEqual(e['cast'], [{'role': 'a', 'gen': {}}])
        self.assertTrue(any('0ef' in d for d in self.r['derived']['ev_ms_returned_neighbor']))

    def test_no_event_uses_role_without_cast(self):
        probs = er.scan(self.r['entries'])
        self.assertEqual(probs, [], '\n'.join(p['why'] + '：' + p['path'] for p in probs))


if __name__ == '__main__':
    unittest.main()
