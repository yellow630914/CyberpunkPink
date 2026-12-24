"""0ef：事件開頭正文用了 `$a`、卻沒有 cast（ev_ms_returned_neighbor）。
來源：dev/work/0e4-event-role-check.md 第三節（引擎 roleCheck 報的那一條警告）；dev/work/0ef-returned-neighbor-cast.md。
轉換器：開場正文用了 `$角色`、登場一行沒寫 → 補 `{ role, gen: {} }`（EVENTS_CITY 開頭「沒寫的照當下的區生成」）；ev_roles.scan 也掃事件開頭的 text。
不變式：2943。"""
import collections
import json
import os
import sys
import tempfile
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

    def test_returned_neighbor_no_role(self):
        # 工單 0mc（V-C1 C1-046）：開場改成「某戶失蹤的鄰居」，不再用 $a，所以也不再需要補 cast
        e = self.by['ev_ms_returned_neighbor']
        self.assertNotIn('$a', e['text'])
        self.assertNotIn('cast', e)

    def test_converter_adds_cast_for_text_only_role(self):
        # 原本靠 ev_ms_returned_neighbor 驗的補 cast 機制，內容改掉之後改用一段臨時寫的事件驗
        md_text = ('## 街頭\n\n### 敲門（`t_knock`）\n\n- **在哪、條件**：街頭；`walk`。\n- **類型**：傳聞；權重 1。\n'
                   '- **開場**：`$a` 站在家門口。\n- **選項**：\n  - 不管：沒事。\n')
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, 't.md')
            with open(path, 'w', encoding='utf-8') as fh:
                fh.write(md_text)
            doc = events.md.load(path)
            ev0 = events.raw_events(doc, 3)[0]
            names = events.Names()
            with open(os.path.join(IMPORT, 'dict', 'events.json'), encoding='utf-8') as fh:
                d = json.load(fh)['_meta']
            r = events.convert_one(ev0, doc, 'street', names, events.build_rules(names), d, 'CITY', 't.md', [], collections.Counter())
        self.assertEqual(r['entry']['cast'], [{'role': 'a', 'gen': {}}])
        self.assertTrue(any('0ef' in x for x in r['derived']))

    def test_no_event_uses_role_without_cast(self):
        probs = er.scan(self.r['entries'])
        self.assertEqual(probs, [], '\n'.join(p['why'] + '：' + p['path'] for p in probs))


if __name__ == '__main__':
    unittest.main()
