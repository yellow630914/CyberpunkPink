"""0cs-4B：GUIDES.md → guide 轉換器（直接讀設計書，不依賴 out/ 與正式包）。
不變式 3681（0cs-4B）：轉換器照原樣轉寫；沒寫的 tags、order 不補；格式錯的整張放著；name 同 title；出處記在 src；不篩選、不改寫文字。"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)
sys.path.insert(0, os.path.dirname(IMPORT))

import guides  # noqa: E402


def sec(gid='g_x', title='測試', cat='基礎', trig='`{"check": true}`，第一次擲骰', extra='', pages=None):
    pages = pages if pages is not None else [('1／2', '圖：甲。', '> 第一句。第二句。'), ('2／2', '圖：乙。', '> 另一頁。')]
    out = [f'## {title}（`{gid}`）', '', f'- **類**：{cat}', f'- **觸發**：{trig}', '- **規則**：[X](x.md)'] + ([extra] if extra else []) + ['']
    for n, img, q in pages:
        out += [f'**{n}**', img, '', q, '']
    return '\n'.join(out) + '\n---\n\n'


def conv(*secs):
    return guides.convert(text='# 指南\n\n> 上層\n\n' + ''.join(secs))


class GuidesTest(unittest.TestCase):
    def test_real_doc_parses_clean(self):
        r = guides.convert()
        self.assertEqual(r['unresolved'], [])
        self.assertGreaterEqual(len(r['entries']), 55)
        ids = [e['id'] for e in r['entries']]
        self.assertEqual(len(ids), len(set(ids)))
        ok, rejected, checked = guides.validate_schema(r)
        self.assertTrue(checked)
        self.assertEqual(rejected, {})
        self.assertEqual(len(ok), len(r['entries']))
        for e in r['entries']:
            self.assertEqual(e['name'], e['title'])
            self.assertTrue(e['trigger'])
            self.assertTrue(1 <= len(e['pages']) <= 4)
            self.assertTrue(all(p['image'].startswith('圖：') and p['text'] for p in e['pages']))
            s = r['src'][e['id']]
            self.assertEqual(s['doc'], 'docs/content/GUIDES.md')
            self.assertGreater(s['line'], 0)

    def test_real_doc_triggers_after_4a(self):
        by = {e['id']: e for e in guides.convert()['entries']}
        self.assertEqual(by['g_run']['trigger'], {'action': 'commission.enter'})
        self.assertEqual(by['g_home']['trigger'], {'ui': 'home'})
        self.assertEqual(by['g_money']['trigger'], {'action': ['trade.', 'fixer.payout']})
        self.assertEqual(by['g_params']['trigger'], {'action': 'scene.end'})
        self.assertEqual(by['g_defeat']['trigger'], {'action': ['defeat.', 'commission.retreat']})
        self.assertEqual(by['g_bond']['trigger'], {'change': {'op': 'roster.join', 'fixed': None}})
        self.assertEqual(by['g_combat']['trigger'], {'beat': {'tag': 'battle.start', 'mode': 'meat'}})
        self.assertEqual(by['g_netfight']['trigger'], {'beat': {'tag': 'battle.start', 'mode': 'net'}})
        self.assertEqual(by['g_wall']['trigger'], {'change': {'op': 'ext', 'key': 'lure'}})
        self.assertEqual(by['g_contract']['tags'], ['contract_dom'])
        self.assertEqual(by['g_contract']['category'], 'adult')

    def test_fields_as_written(self):
        r = conv(sec(extra='- **標籤**：`contract_dom`、`ntr`\n- **順序**：3\n- **摘要**：寫好的摘要。'),
                 sec(gid='g_y', title='乙（括號）', cat='成人（內容篩選關掉時不出現）', trig='`{"ui": "gear"}`'))
        self.assertEqual(r['unresolved'], [])
        a, b = r['entries']
        self.assertEqual(a, {'id': 'g_x', 'name': '測試', 'category': 'basic', 'title': '測試', 'summary': '寫好的摘要。',
                             'trigger': {'check': True}, 'pages': [{'image': '圖：甲。', 'text': '第一句。第二句。'}, {'image': '圖：乙。', 'text': '另一頁。'}],
                             'tags': ['contract_dom', 'ntr'], 'order': 3})
        # 沒寫的 tags、order 不補；沒有摘要行用第 1 頁第一句
        self.assertEqual(b['category'], 'adult')
        self.assertNotIn('tags', b)
        self.assertNotIn('order', b)
        self.assertEqual(b['summary'], '第一句。')
        self.assertEqual(r['src']['g_y']['summary_from'], 'page1')
        self.assertNotIn('summary_from', r['src']['g_x'])
        self.assertEqual(r['src']['g_x']['section'], '測試')

    def test_multiline_quote_joined_and_text_untouched(self):
        txt = '<主人>「你」要小心——別人。'
        r = conv(sec(pages=[('1／1', '圖：甲。', f'> 前半。\n> {txt}')]))
        self.assertEqual(r['entries'][0]['pages'][0]['text'], '前半。' + txt)

    def test_bad_sections_are_held(self):
        r = conv(
            sec(gid='x_bad'),                                            # id 不是 g_ 開頭：不是指南，略過（不進 unresolved）
            sec(gid='g_a', cat='雜項'),                                  # 類不認得
            sec(gid='g_b', trig='第一次擲骰'),                           # 觸發沒有 JSON
            sec(gid='g_c', trig='`{"check": 1`'),                        # JSON 壞
            sec(gid='g_d', trig='`{}`'),                                 # 空的觸發
            sec(gid='g_e', trig='`{"nope": true}`'),                     # 不認得的鍵
            sec(gid='g_f', pages=[('2／2', '圖：甲。', '> 一。')]),      # 編號對不上
            sec(gid='g_g', pages=[('1／2', '圖：甲。', '> 一。')]),      # 總數對不上
            sec(gid='g_h', pages=[(f'{i}／5', '圖：甲。', '> 一。') for i in range(1, 6)]),  # 5 頁
            sec(gid='g_i', pages=[('1／1', '甲。', '> 一。')]),          # 沒有圖
            sec(gid='g_j', pages=[('1／1', '圖：甲。', '')]),            # 沒有引言
            sec(gid='g_k', extra='- **順序**：第二'),                    # 順序不是整數
            sec(gid='g_ok'),
            sec(gid='g_ok'),                                             # 重複
        )
        self.assertEqual([e['id'] for e in r['entries']], ['g_ok'])
        held = {u['id'] for u in r['unresolved']}
        self.assertEqual(held, {'g_a', 'g_b', 'g_c', 'g_d', 'g_e', 'g_f', 'g_g', 'g_h', 'g_i', 'g_j', 'g_k', 'g_ok'})
        self.assertTrue(all(u['hold'] for u in r['unresolved']))

    def test_schema_rejects_bad_trigger_value(self):
        r = conv(sec(gid='g_s', trig='`{"check": false}`'), sec(gid='g_t'))
        ok, rejected, checked = guides.validate_schema(r)
        self.assertTrue(checked)
        self.assertEqual([e['id'] for e in ok], ['g_t'])
        self.assertIn('g_s', rejected)

    def test_summary_fallback_without_sentence_end(self):
        r = conv(sec(pages=[('1／1', '圖：甲。', '> 沒有句號的一段')]))
        self.assertEqual(r['entries'][0]['summary'], '沒有句號的一段')


if __name__ == '__main__':
    unittest.main()
