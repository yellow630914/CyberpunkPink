"""0cs-2B：LEADS.md → lead 轉換器（直接讀設計書，不依賴 out/ 與正式包）。
不變式 3664（0cs-2B）：線索只照工單格式轉寫，沒寫的欄不補預設；格式錯、引用查不到的整筆放著；轉換器不篩字詞；隨機線索的區看節標題。"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)
sys.path.insert(0, os.path.dirname(IMPORT))

import leads  # noqa: E402

COLS = ['id', 'name', 'kind', 'hint', 'event', 'effects', 'block', 'cell', 'truth', 'source', 'expires', 'weight', 'requires', 'on_known', 'on_found', 'on_expire', 'tags']
SCOLS = ['id', 'name', 'kind', 'hint', 'event', 'effects', 'district', 'block', 'cell', 'truth', 'source', 'expires', 'series', 'requires', 'on_known', 'on_found', 'on_expire', 'tags']
REFS = {'events': {'ev_a': {'enter_block', 'lead'}, 'ev_nolead': {'enter_block'}}, 'blocks': {'b_hive_atrium': 'hive', 'b_k42_a': 'kabuki42'}}


def head(cols):
    return '| ' + ' | '.join(f'`{c}`' for c in cols) + ' |\n|' + '---|' * len(cols) + '\n'


def row(cols, **kw):
    return '| ' + ' | '.join(kw.get(c, '—') for c in cols) + ' |\n'


def doc(rows='', srows='', district='hive'):
    return ('# 線索\n\n## 2. 隨機線索\n\n### 蜂巢（`%s`）\n\n' % district + head(COLS) + rows +
            '\n## 3. 系列的線索\n\n' + head(SCOLS) + srows)


def conv(rows='', srows='', refs=REFS, district='hive'):
    return leads.convert(text=doc(rows, srows, district), refs=refs)


EV = dict(id='`l_x1`', name='樓梯間的人', kind='`event`', hint='有人在樓梯間等你。', event='`ev_a`')
ST = dict(id='`l_x2`', name='牆縫的錢', kind='`stash`', hint='牆縫裡塞著東西。', effects='`[{"kind":"cred","amount":50}]`')


class LeadsTest(unittest.TestCase):
    def test_real_doc_rows(self):
        # 0cs-2C：LEADS.md 第 2 節已填資料列（第 3 節系列的線索歸 0cs-3，還是空的）
        r = leads.convert(refs={'events': None, 'blocks': None})
        self.assertEqual(r['unresolved'], [])
        self.assertGreaterEqual(len(r['entries']), 48)
        # 0cs-3C：第 3 節已填八條系列的線索（有 series、不進隨機池）；其餘是隨機線索
        self.assertTrue(all(e.get('random') is True for e in r['entries'] if 'series' not in e))
        self.assertEqual(len([e for e in r['entries'] if 'series' in e]), 8)

    def test_fields_as_written(self):
        r = conv(row(COLS, **EV, block='`b_hive_atrium`', cell='`[3, 4]`', truth='真', source='`board`', expires='5', weight='2',
                     requires='`{"kind":"flag","key":"a"}`', on_found='`[{"kind":"flag","key":"b"}]`', tags='`cs_x`、`cs_y`') + row(COLS, **ST))
        by = {e['id']: e for e in r['entries']}
        self.assertEqual(r['unresolved'], [])
        self.assertEqual(by['l_x1'], {
            'id': 'l_x1', 'name': '樓梯間的人', 'kind': 'event', 'hint': '有人在樓梯間等你。', 'event': 'ev_a',
            'where': {'district': 'hive', 'block': 'b_hive_atrium', 'cell': [3, 4]}, 'truth': '真', 'source': 'board', 'expires': 5, 'weight': 2,
            'requires': {'kind': 'flag', 'key': 'a'}, 'on_found': [{'kind': 'flag', 'key': 'b'}], 'tags': ['cs_x', 'cs_y'], 'random': True})
        # 沒寫的欄不補預設：只有節的區與 random
        self.assertEqual((by['l_x2']['where'], by['l_x2']['random']), ({'district': 'hive'}, True))
        for k in ('weight', 'source', 'expires', 'truth', 'tags', 'requires', 'on_known'):
            self.assertNotIn(k, by['l_x2'])
        self.assertEqual(by['l_x2']['effects'], [{'kind': 'cred', 'amount': 50}])
        s = r['src']['l_x1']
        self.assertEqual((s['doc'], s['section']), ('docs/content/LEADS.md', '蜂巢（`hive`）'))
        self.assertGreater(s['line'], 0)

    def test_series_table_has_no_random(self):
        r = conv(srows=row(SCOLS, **ST, series='iou', district='`under`'))
        e = r['entries'][0]
        self.assertEqual((e['series'], e['where']), ('iou', {'district': 'under'}))
        self.assertNotIn('random', e)
        self.assertEqual(r['unresolved'], [])

    def test_info_needs_effects_and_event_needs_event(self):
        r = conv(row(COLS, **{**ST, 'effects': '—', 'kind': '`info`'}) + row(COLS, **{**EV, 'id': '`l_y`', 'event': '—'}))
        self.assertEqual(r['entries'], [])
        self.assertEqual(len(r['unresolved']), 2)
        self.assertTrue(all(u['hold'] for u in r['unresolved']))

    def test_bad_rows_are_held(self):
        rows = [
            {**ST, 'id': '`x_bad`'},
            {**ST, 'id': '`l_a`', 'name': '—'},
            {**ST, 'id': '`l_b`', 'hint': '一' * 61},
            {**ST, 'id': '`l_c`', 'kind': '`vendor`'},
            {**EV, 'id': '`l_d`', 'event': '`ev_gone`'},
            {**EV, 'id': '`l_e`', 'event': '`ev_nolead`'},
            {**ST, 'id': '`l_f`', 'source': '`radio`'},
            {**ST, 'id': '`l_g`', 'expires': '0'},
            {**ST, 'id': '`l_h`', 'weight': '-1'},
            {**ST, 'id': '`l_i`', 'block': '`b_k42_a`'},
            {**ST, 'id': '`l_j`', 'block': '`b_nowhere`'},
            {**ST, 'id': '`l_k`', 'cell': '`3`'},
            {**ST, 'id': '`l_l`', 'effects': '`[{"kind":`'},
            {**ST, 'id': '`l_m`', 'requires': '`[1]`'},
            {**ST, 'id': '`l_n`', 'effects': '`{"kind":"cred"}`'},
            {**ST, 'id': '`l_ok`'},
            {**ST, 'id': '`l_ok`', 'hint': '重複'},
        ]
        r = conv(''.join(row(COLS, **kw) for kw in rows))
        self.assertEqual([e['id'] for e in r['entries']], ['l_ok'])
        self.assertEqual(len(r['unresolved']), len(rows) - 1)
        self.assertTrue(all(u['hold'] for u in r['unresolved']))

    def test_clue_lead_must_exist(self):
        clue = lambda i: f'`[{{"kind":"clue","lead":"{i}"}}]`'
        r = conv(row(COLS, **{**ST, 'id': '`l_a`', 'effects': clue('l_b')}) + row(COLS, **{**ST, 'id': '`l_b`', 'effects': clue('l_zz')}))
        self.assertEqual(r['entries'], [])
        self.assertEqual(sorted(u['id'] for u in r['unresolved']), ['l_a', 'l_b'])
        ok = conv(row(COLS, **{**ST, 'id': '`l_a`', 'effects': clue('l_b')}) + row(COLS, **{**ST, 'id': '`l_b`'}))
        self.assertEqual(sorted(e['id'] for e in ok['entries']), ['l_a', 'l_b'])

    def test_refs_absent_means_not_checked(self):
        r = conv(row(COLS, **{**EV, 'event': '`ev_anything`', 'block': '`b_x`'}), refs={'events': None, 'blocks': None})
        self.assertEqual(len(r['entries']), 1)

    def test_bad_district_section_not_converted(self):
        r = conv(row(COLS, **ST), district='nowhere')
        self.assertEqual(r['entries'], [])
        self.assertEqual(len(r['unresolved']), 1)

    def test_no_content_filter(self):
        txt = '<主人>「你」'
        r = conv(row(COLS, **{**ST, 'hint': txt, 'name': txt, 'truth': txt}))
        self.assertEqual((r['entries'][0]['hint'], r['entries'][0]['name'], r['entries'][0]['truth']), (txt, txt, txt))

    def test_schema_validation_only_when_schema_exists(self):
        r = conv(row(COLS, **ST))
        ok, rejected, checked = leads.validate_schema(r)
        self.assertEqual(len(ok) + len(rejected), 1)
        self.assertEqual(checked, os.path.exists(os.path.join(leads.schema.SCHEMA_DIR, 'lead.json')))


if __name__ == '__main__':
    unittest.main()
