"""0cs-3B：系列轉換器（tools/import/series.py）。
不變式 3682：轉換器照表轉、不補沒寫的欄；格式錯、引用查不到、旗標不在命名空間的整個系列放著（連同它的委託與事件）；
系列的 tags 抄到每個委託與事件成員；不篩字詞、不改寫（最高準則）。"""
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)
sys.path.insert(0, os.path.dirname(IMPORT))

import series  # noqa: E402
from lib import pack  # noqa: E402

DOC = series.DOC_LS

SERIES_HEAD = '| `id` | `name` | `kind` | `sections` | `journal` | `visible_when` | `done_when` | `tags` | `bind` |\n|---|---|---|---|---|---|---|---|---|\n'
MEMBER_HEAD = '| `series` | `type` | `id` | `issuer` | `requires` | `on_done` | `on_fail` |\n|---|---|---|---|---|---|---|\n'
COMM_HEAD = '| `id` | `name` | `kind` | `main` | `scale` | `grade` | `target_faction` | `district` | `stages` | `links` | `series` |\n|---|---|---|---|---|---|---|---|---|---|---|\n'
EVENT_HEAD = '| `id` | `name` | `scope` | `triggers` | `where` | `options` | `text` |\n|---|---|---|---|---|---|---|\n'

REFS = {'commission': set(), 'event': set(), 'quest': {'q1'}, 'lead': {'l_nest'}, 'fixer': {'fx_lian'}, 'npc': {'npc_a'},
        'lead_info': {'l_nest': {'id': 'l_nest', 'series': 'iou', 'tags': ['t1']}}, 'commission_info': {}}


def doc(*parts):
    return {DOC: '# 生活系列\n\n## 一\n\n' + '\n'.join(parts) + '\n'}


S_ROW = '| `iou` | 欠條 | `commission_series` | `[{"title":"收","members":["c_collect","e_hall"]}]` | — | — | `{"kind":"flag","key":"s:iou:done"}` | `t1` | — |'
M_ROWS = [
    '| `iou` | `commission` | `c_collect` | `{"fixer":"fx_lian"}` | `{"kind":"flag","key":"s:iou:go"}` | `[{"kind":"flag","key":"s:iou:collect_done","value":true}]` | — |',
    '| `iou` | `event` | `e_hall` | — | — | — | — |',
    '| `iou` | `lead` | `l_nest` | — | — | — | — |',
]
C_ROW = '| `c_collect` | 收回一張欠條 | `ct_type_recover` | `meat` | `small` | `I` | `fa_x` | `hive` | `[{"faces":{"meat":{"map":"map_a","branches":[{"id":"a","kind":"assault","entry":"e"}],"encounter":[]}}}]` | `{}` | — |'
E_ROW = '| `e_hall` | 走廊上的無人機 | `district` | `["place"]` | `{"district":"hive"}` | `[{"id":"a","text":"擋"}]` | 走廊上，無人機堵著門。 |'


def full(srow=S_ROW, mrows=None, crow=C_ROW, erow=E_ROW):
    return doc('### 系列\n\n' + SERIES_HEAD + srow + '\n', '### 成員\n\n' + MEMBER_HEAD + '\n'.join(M_ROWS if mrows is None else mrows) + '\n',
               '### 委託\n\n' + COMM_HEAD + crow + '\n', '### 事件\n\n' + EVENT_HEAD + erow + '\n')


def conv(texts, refs=None):
    return series.convert(texts=texts, refs=refs if refs is not None else REFS)


class SeriesConvertTest(unittest.TestCase):
    def test_real_docs_parse(self):
        r = series.convert(refs=dict.fromkeys(('commission', 'event', 'quest', 'lead', 'fixer', 'npc', 'lead_info', 'commission_info')))
        self.assertEqual([u for u in r['unresolved'] if u['hold']], [])

    def test_four_tables_as_written(self):
        r = conv(full())
        self.assertEqual([u for u in r['unresolved'] if u['hold']], [])
        s = r['series'][0]
        self.assertEqual(s['id'], 'iou')
        self.assertEqual(s['kind'], 'commission_series')
        self.assertEqual([m['id'] for m in s['members']], ['c_collect', 'e_hall', 'l_nest'])   # 順序照成員表
        self.assertEqual(s['members'][0], {'type': 'commission', 'id': 'c_collect', 'issuer': {'fixer': 'fx_lian'}, 'requires': {'kind': 'flag', 'key': 's:iou:go'},
                                           'on_done': [{'kind': 'flag', 'key': 's:iou:collect_done', 'value': True}]})
        self.assertEqual(s['members'][1], {'type': 'event', 'id': 'e_hall'})   # 沒寫的欄不補
        self.assertNotIn('journal', s)
        self.assertNotIn('visible_when', s)
        self.assertEqual(s['done_when'], {'kind': 'flag', 'key': 's:iou:done'})
        self.assertEqual(s['sections'][0]['members'], ['c_collect', 'e_hall'])
        self.assertEqual(r['series_src']['iou'], {'doc': DOC, 'section': '系列', 'line': r['series_src']['iou']['line']})

    def test_commission_series_filled_and_tags_copied(self):
        r = conv(full())
        c, e = r['commission'][0], r['event'][0]
        self.assertEqual(c['series'], 'iou')   # 成員表說的系列補進委託
        self.assertEqual(c['tags'], ['t1'])
        self.assertEqual(e['tags'], ['t1'])
        self.assertEqual(c['grade'], 'I')
        self.assertEqual(e['where'], {'district': 'hive'})
        self.assertEqual(r['commission_src']['c_collect']['section'], '委託')

    def test_commission_series_must_match(self):
        r = conv(full(crow=C_ROW.replace('| — |', '| `other` |')))
        self.assertEqual(r['series'], [])
        self.assertEqual(r['commission'], [])
        self.assertTrue(any('不一致' in u['reason'] for u in r['unresolved']))

    def test_unknown_column_holds_table(self):
        bad = SERIES_HEAD.replace('`bind`', '`wat`')
        t = doc('### 系列\n\n' + bad + S_ROW + '\n')
        r = conv(t)
        self.assertEqual(r['series'], [])
        self.assertTrue(any('不認得的欄' in u['reason'] for u in r['unresolved']))

    def test_bad_series_held_with_members(self):
        for srow, why in [(S_ROW.replace('`commission_series`', '`weird`'), 'kind'),
                          (S_ROW.replace('"c_collect","e_hall"', '"c_collect","nope"'), 'sections'),
                          (S_ROW.replace('s:iou:done', 's:other:done'), '旗標')]:
            r = conv(full(srow=srow))
            self.assertEqual(r['series'], [], why)
            self.assertEqual(r['commission'], [], why)   # 跟著放著
            self.assertEqual(r['event'], [], why)
            self.assertTrue(any(u['id'] == 'iou' and u['hold'] for u in r['unresolved']), why)

    def test_foreign_flag_in_member_or_event(self):
        r = conv(full(mrows=[M_ROWS[0].replace('s:iou:go', 's:ledger:go'), M_ROWS[1], M_ROWS[2]]))
        self.assertEqual(r['series'], [])
        r = conv(full(erow=E_ROW.replace('"text":"擋"', '"text":"擋","outcomes":{"success":[{"kind":"flag","key":"s:ledger:x","value":true}]}')))
        self.assertEqual(r['series'], [])
        # 沒有前綴的旗標不是這一支查的（引擎讀）
        r = conv(full(erow=E_ROW.replace('"text":"擋"', '"text":"擋","outcomes":{"success":[{"kind":"flag","key":"plain","value":true}]}')))
        self.assertEqual(len(r['series']), 1)

    def test_missing_member_target(self):
        r = conv(full(mrows=M_ROWS + ['| `iou` | `quest` | `q_none` | — | — | — | — |']))
        self.assertEqual(r['series'], [])
        self.assertTrue(any('q_none' in u['reason'] for u in r['unresolved']))
        r = conv(full(mrows=[M_ROWS[0], M_ROWS[1], '| `iou` | `lead` | `l_zzz` | — | — | — | — |']))
        self.assertEqual(r['series'], [])

    def test_lead_series_and_tags_checked(self):
        refs = dict(REFS, lead_info={'l_nest': {'id': 'l_nest', 'series': 'else', 'tags': []}})
        r = conv(full(), refs)
        self.assertEqual(r['series'], [])
        refs = dict(REFS, lead_info={'l_nest': {'id': 'l_nest', 'series': 'iou', 'tags': []}})
        r = conv(full(), refs)
        self.assertEqual(len(r['series']), 1)   # 標籤沒抄只是提醒，不擋
        self.assertTrue(any(u['class'] == 'tags' and not u['hold'] for u in r['unresolved']))

    def test_issuer_checked(self):
        r = conv(full(mrows=[M_ROWS[0].replace('fx_lian', 'fx_nobody'), M_ROWS[1], M_ROWS[2]]))
        self.assertEqual(r['series'], [])
        r = conv(full(mrows=[M_ROWS[0].replace('{"fixer":"fx_lian"}', '{"boss":"x"}'), M_ROWS[1], M_ROWS[2]]))
        self.assertEqual(r['series'], [])
        r = conv(full(mrows=[M_ROWS[0].replace('{"fixer":"fx_lian"}', '{"npc":"npc_a"}'), M_ROWS[1], M_ROWS[2]]))
        self.assertEqual(len(r['series']), 1)
        r = conv(full(mrows=[M_ROWS[0], M_ROWS[1].replace('—', '`{"npc":"npc_a"}`', 1), M_ROWS[2]]))
        self.assertEqual(r['series'], [])   # 只有委託成員有 issuer

    def test_row_errors(self):
        r = conv(full(crow=C_ROW.replace('`c_collect`', '`C Bad`')))
        self.assertTrue(any(u['hold'] for u in r['unresolved']))
        r = conv(full(srow=S_ROW.replace('[{"title"', '[{"title"').replace('`[{"title":"收","members":["c_collect","e_hall"]}]`', '`[{`')))
        self.assertEqual(r['series'], [])
        r = conv(full(mrows=[M_ROWS[0].replace('`commission`', '`thing`'), M_ROWS[1]]))
        self.assertEqual(r['series'], [])

    def test_duplicate_series_and_unknown_series_member(self):
        r = conv(full(srow=S_ROW + '\n' + S_ROW))
        self.assertTrue(any('重複' in u['reason'] for u in r['unresolved']))
        r = conv(full(mrows=M_ROWS + ['| `ghost` | `event` | `e_x` | — | — | — | — |']))
        self.assertTrue(any('ghost' in u['reason'] for u in r['unresolved']))

    def test_orphans_reported_not_held(self):
        r = conv(full(mrows=[M_ROWS[0], M_ROWS[2]]))
        # e_hall 不在成員表也不在 sections 以外；sections 引用了它，所以系列放著
        self.assertEqual(r['series'], [])
        t = full(srow=S_ROW.replace('"c_collect","e_hall"', '"c_collect"'), mrows=[M_ROWS[0], M_ROWS[2]])
        r = conv(t)
        self.assertEqual(len(r['series']), 1)
        self.assertEqual([e['id'] for e in r['event']], ['e_hall'])
        self.assertTrue(any(u['class'] == 'orphan' and not u['hold'] for u in r['unresolved']))

    def test_no_content_filter(self):
        txt = '<欠條>「還我」'
        r = conv(full(srow=S_ROW.replace('欠條', txt, 1)))
        self.assertEqual(r['series'][0]['name'], txt)

    def test_old_prose_tables_ignored(self):
        old = '| 成員 | 類型 | 條件（靠旗標） |\n|---|---|---|\n| 收回（`c_collect`） | 委託副本 | 好感 20 |\n'
        r = conv({series.DOC_CT: '## 委託系列的範例\n\n' + old})
        self.assertEqual(r['series'], [])
        self.assertEqual(r['unresolved'], [])

    def test_section_limited(self):
        t = '## 別的\n\n' + SERIES_HEAD + S_ROW + '\n\n## 委託系列的範例\n\n'
        r = conv({series.DOC_CT: t})
        self.assertEqual(r['series'], [])


class SeriesMergeTest(unittest.TestCase):
    def test_merge_is_idempotent_and_keeps_others(self):
        with tempfile.TemporaryDirectory() as d:
            pack.write_kind(d, 'commission', [{'id': 'cm_old'}], {'cm_old': {'doc': 'docs/content/QUESTS.md', 'section': 's', 'line': 1}}, {})
            add = [{'id': 'c_collect'}]
            src = {'c_collect': {'doc': DOC, 'section': 's', 'line': 5}}
            un: list = []
            self.assertEqual(series.merge_into(d, 'commission', add, src, un), 1)
            self.assertEqual(series.merge_into(d, 'commission', add, src, un), 1)   # 重跑不重複
            es, ss = pack.read_kind(d, 'commission')
            self.assertEqual([e['id'] for e in es], ['cm_old', 'c_collect'])
            self.assertEqual(un, [])
            # 和別人的 id 撞到：放著
            self.assertEqual(series.merge_into(d, 'commission', [{'id': 'cm_old'}], {'cm_old': {'doc': DOC, 'section': 's', 'line': 9}}, un), 0)
            self.assertEqual(len(un), 1)
            es, _ = pack.read_kind(d, 'commission')
            self.assertEqual([e['id'] for e in es], ['cm_old'])   # 自己上一次寫的被拿掉


class SeriesCellTest(unittest.TestCase):
    def test_parse_cell(self):
        self.assertEqual(series.parse_cell('integer', '3', 'x'), 3)
        self.assertEqual(series.parse_cell('boolean', 'true', 'x'), True)
        self.assertEqual(series.parse_cell('array', '`a`、`b`', 'x'), ['a', 'b'])
        self.assertEqual(series.parse_cell('grade', 'IV', 'x'), 'IV')
        self.assertEqual(series.parse_cell('grade', '2', 'x'), 2)
        self.assertIsNone(series.parse_cell('object', '—', 'x'))
        for prop, cell in [('integer', 'a'), ('object', '`[1]`'), ('array', '`{}`'), ('object', 'plain'), ('boolean', 'yes')]:
            with self.assertRaises(ValueError):
                series.parse_cell(prop, cell, 'x')


if __name__ == '__main__':
    unittest.main()


class SeriesWiringTest(unittest.TestCase):
    def test_build_all_order(self):
        import build_all
        names = [s for s, _ in build_all.STEPS]
        i = names.index('series.py')
        for before in ('events.py', 'leads.py', 'quests.py'):
            self.assertLess(names.index(before), i, before)
        self.assertLess(i, names.index('lifepath.py'))

    def test_ai_hook_is_text(self):
        # ai_hook 在欄位表是 cpp:text（字串）：寫一句字就照寫
        head = MEMBER_HEAD.replace('`on_fail` |', '`on_fail` | `ai_hook` |').replace('---|\n', '---|---|\n', 1)
        rows = [M_ROWS[0] + ' 倉庫在舊港 |', M_ROWS[1] + ' — |', M_ROWS[2] + ' — |']
        rows = [r.replace('| — |  倉庫', '| — | 倉庫') for r in rows]
        t = full(mrows=None)
        t = {DOC: t[DOC].replace(MEMBER_HEAD, head).replace(M_ROWS[0] + '\n', rows[0] + '\n').replace(M_ROWS[1] + '\n', rows[1] + '\n').replace(M_ROWS[2] + '\n', rows[2] + '\n')}
        r = conv(t)
        self.assertEqual([u for u in r['unresolved'] if u['hold']], [])
        self.assertEqual(r['series'][0]['members'][0]['ai_hook'], '倉庫在舊港')

    def test_lifepath_series_refs(self):
        import lifepath
        series_rows = {'fam': {'id': 'fam', 'kind': 'life'}, 'iou': {'id': 'iou', 'kind': 'commission_series'}}
        npc = {'role': 'family'}
        self.assertEqual(lifepath._bad_refs({'npc': npc, 'series': 'fam'}, set(), set(), set(), series_rows), [])
        self.assertTrue(lifepath._bad_refs({'npc': npc, 'series': 'nope'}, set(), set(), set(), series_rows))
        self.assertTrue(lifepath._bad_refs({'npc': npc, 'series': 'iou'}, set(), set(), set(), series_rows))   # 不是生活系列
        self.assertTrue(lifepath._bad_refs({'series': 'fam'}, set(), set(), set(), series_rows))              # 沒有 npc
        self.assertEqual(lifepath._bad_refs({'npc': npc}, set(), set(), set(), series_rows), [])
