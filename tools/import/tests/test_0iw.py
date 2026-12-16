"""0iw-A（dev/work/0iw-a.md 第 2 節；使用者 2026-12-16）：效果 `event_seed` 的選填 `text`（看不見的事件安排帶一句給玩家看的說明）。

設計書寫 `` `event_seed { id: <事件>, text: <一句話> }` ``：轉換器照一般的寬鬆物件讀；句子裡有半形逗號或空白時用引號括起來。
lib/ev_clauses.py 的 `_seed_problem` 擋多出來的鍵（沒加引號的半形逗號會切出別的鍵）、空白或超過 200 字的 text，不默默丟掉。
正式包（engine/packs/base/pack.json，build_all 的產出）：歡場代班談不成與工單列的失敗支帶各自那一句。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

from lib.ev_clauses import SEED_TEXT_MAX, build_rules, parse_clause  # noqa: E402
from lib.ev_lang import split_top  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.ev_parse import split_levels, split_option  # noqa: E402
from tests.helpers import ROOT  # noqa: E402

NAMES = Names()
RULES = build_rules(NAMES)
LINE = '這一班沒談出結果，下一班那位編輯還會再來。'


def clause(t):
    return parse_clause(t, NAMES, {}, RULES)


def _pack():
    p = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')
    if not os.path.exists(p):
        raise unittest.SkipTest('沒有正式包')
    with open(p, encoding='utf-8') as f:
        return json.load(f)['content']


class TestSeedText(unittest.TestCase):
    def test_text_is_read(self):
        r = clause(f'`event_seed {{ id: ev_q_org_pleasure_editor, text: {LINE} }}`')
        self.assertEqual(r.problems, [])
        self.assertEqual(r.effects, [{'kind': 'event_seed', 'id': 'ev_q_org_pleasure_editor', 'text': LINE}])

    def test_quoted_text_keeps_commas_and_spaces(self):
        r = clause("`event_seed { id: ev_x, text: '他說 OK, 下次再來。' }`")
        self.assertEqual(r.problems, [])
        self.assertEqual(r.effects[0]['text'], '他說 OK, 下次再來。')

    def test_without_text_unchanged(self):
        r = clause('`event_seed { id: ev_x, p: 0.5 }`')
        self.assertEqual(r.problems, [])
        self.assertEqual(r.effects, [{'kind': 'event_seed', 'id': 'ev_x', 'p': 0.5}])

    def test_unquoted_ascii_comma_is_held(self):
        # 沒加引號的半形逗號把句子切成另一個鍵：擋下，不默默丟掉後半句
        r = clause('`event_seed { id: ev_x, text: 甲, 乙 }`')
        self.assertEqual(r.effects, [])
        self.assertEqual(len(r.problems), 1)
        self.assertTrue(r.problems[0]['hold'])
        self.assertIn('只收 id、p、seq、text、tokens', r.problems[0]['reason'])

    def test_blank_or_long_text_is_held(self):
        for bad in ("''", "'   '", '字' * (SEED_TEXT_MAX + 1), '12'):
            r = clause(f'`event_seed {{ id: ev_x, text: {bad} }}`')
            self.assertEqual(r.effects, [], bad)
            self.assertIn('text 要是給玩家看的一句話', r.problems[0]['reason'], bad)
        ok = clause(f'`event_seed {{ id: ev_x, text: {"字" * SEED_TEXT_MAX} }}`')
        self.assertEqual(ok.problems, [])

    def test_text_stripped(self):
        r = clause("`event_seed { id: ev_x, text: '  下一班還會來。 ' }`")
        self.assertEqual(r.effects[0]['text'], '下一班還會來。')

    def test_option_line_with_text_in_fail_level(self):
        # ADULT_EVENTS 的寫法：選項一行裡「失敗：」那一組的反引號裡有全形逗號與句號，不被切開
        line = ('不戴晶片，清醒地代班（表演 10）。成功：`$a` 的親密度 +2；失敗：他一直沒說，這一班就這樣過去，'
                f'`event_seed {{ id: ev_q_org_pleasure_editor, text: {LINE} }}`（下一班他還會來）。')
        _label, rest, _sep = split_option(line)
        levels = dict((tuple(lv), body) for lv, body in split_levels(rest))
        fail = levels[('fail',)]
        effects = [e for c in split_top(fail, '、，') for e in clause(c).effects]
        self.assertIn({'kind': 'event_seed', 'id': 'ev_q_org_pleasure_editor', 'text': LINE}, effects)


class TestPackSeedText(unittest.TestCase):
    def test_editor_fail_branches_carry_text(self):
        c = _pack()
        e = next(x for x in c['event'] if x['id'] == 'ev_q_org_pleasure_editor')
        for o in e['options']:
            seeds = [x for x in o['outcomes']['fail'] if x.get('kind') == 'event_seed']
            # 0js-A：同一位編輯（tokens { a: $a }，並先 meet 讓他留下來）
            self.assertEqual(seeds, [{'kind': 'event_seed', 'id': 'ev_q_org_pleasure_editor', 'tokens': {'a': '$a'}, 'text': LINE}], o['id'])

    def test_listed_fail_branches_carry_text(self):
        c = _pack()
        ev = {x['id']: x for x in c['event']}
        self.assertTrue(ev['nt_reef_ring']['options'][0]['outcomes']['fail'][2]['text'].startswith('你輸了。'))
        for o in ev['wk_forge_s2_loser']['options'][:2]:
            for lv in ('fail', 'fumble'):
                for x in o['outcomes'].get(lv, []):
                    if x.get('kind') == 'event_seed':
                        self.assertEqual(x['text'], '你輸了。照熔爐的老規矩，輸的人今晚歸贏的人。')
        for o in ev['wa_col_stay_leave']['options']:
            seeds = [x for x in o['outcomes']['fail'] if x.get('kind') == 'event_seed']
            self.assertEqual(len(seeds), 1)
            self.assertIn('下一次走進群落', seeds[0]['text'])
        self.assertIn('晶片', ev['ev_ad_recog_eden_scout']['options'][2]['outcomes']['fail'][0]['text'])
        self.assertIn('晶片', ev['ev_ad_venue_ruri_regular']['versions']['default']['options'][0]['outcomes']['fail'][0]['text'])

    def test_every_seed_text_is_plain_sentence(self):
        c = _pack()
        texts = []

        def walk(o):
            if isinstance(o, dict):
                if o.get('kind') == 'event_seed' and 'text' in o:
                    texts.append(o['text'])
                for v in o.values():
                    walk(v)
            elif isinstance(o, list):
                for v in o:
                    walk(v)
        walk(c)
        self.assertGreaterEqual(len(texts), 11)
        for t in texts:
            self.assertIsInstance(t, str)
            self.assertTrue(0 < len(t.strip()) <= SEED_TEXT_MAX, t)
            self.assertNotIn('`', t)
            self.assertNotIn('0iw', t)


if __name__ == '__main__':
    unittest.main()
