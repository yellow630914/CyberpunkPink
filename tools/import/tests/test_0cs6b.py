"""0cs-6B：NPC_SYSTEM 7.0 範例表 → call_example 轉換器（直接讀設計書，不依賴 out/ 與正式包）。
不變式 3660（0cs-6B）：範例只是可以點的字；轉換器不篩字詞，任意內容的 text 只受 12 字的欄位表限制；格式錯的整筆放著；name 沒寫用 text。"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)
sys.path.insert(0, os.path.dirname(IMPORT))

import call_examples  # noqa: E402

HEAD = '### 7.0 稱呼\n\n| `id` | `name` | `side` | `text` | `group` | `order` | `tags` |\n|---|---|---|---|---|---|---|\n'


def conv(*rows):
    return call_examples.convert(text=HEAD + ''.join(r + '\n' for r in rows))


class CallExamplesTest(unittest.TestCase):
    def test_real_doc_parses_clean(self):
        r = call_examples.convert()
        self.assertEqual(r['unresolved'], [])
        for e in r['entries']:
            self.assertTrue(e['id'].startswith('call_'))
            self.assertEqual(r['src'][e['id']]['doc'], 'docs/systems/NPC_SYSTEM.md')
            self.assertGreater(r['src'][e['id']]['line'], 0)

    def test_fields_as_written(self):
        r = conv('| `call_kitty` | 小貓（暱稱） | `me` | 小貓 | 暱稱 | 2 | `cs_kink`、`other` |',
                 '| `call_senpai` | — | `them` | 前輩 | — | — | — |')
        by = {e['id']: e for e in r['entries']}
        self.assertEqual(r['unresolved'], [])
        self.assertEqual(by['call_kitty'], {'id': 'call_kitty', 'name': '小貓（暱稱）', 'side': 'me', 'text': '小貓', 'group': '暱稱', 'order': 2, 'tags': ['cs_kink', 'other']})
        # name 沒寫用範例的字；group、order、tags 沒寫不補預設
        self.assertEqual(by['call_senpai'], {'id': 'call_senpai', 'name': '前輩', 'side': 'them', 'text': '前輩'})
        self.assertEqual(r['src']['call_kitty']['section'], '7.0 稱呼')

    def test_name_column_optional(self):
        r = call_examples.convert(text='### 7.0 稱呼\n\n| `id` | `side` | `text` |\n|---|---|---|\n| `call_a` | `both` | 老闆 |\n')
        self.assertEqual(r['entries'], [{'id': 'call_a', 'name': '老闆', 'side': 'both', 'text': '老闆'}])

    def test_bad_rows_are_held(self):
        r = conv('| `senpai` | x | `them` | 前輩 | — | — | — |',
                 '| `call_b` | x | `you` | 前輩 | — | — | — |',
                 '| `call_c` | x | `me` | 小貓 | — | 第二 | — |',
                 '| `call_d` | x | `me` | — | — | — | — |',
                 '| `call_ok` | x | `me` | 好 | — | — | — |',
                 '| `call_ok` | x | `me` | 重複 | — | — | — |')
        self.assertEqual([e['id'] for e in r['entries']], ['call_ok'])
        self.assertEqual(len(r['unresolved']), 5)
        self.assertTrue(all(u['hold'] for u in r['unresolved']))

    def test_no_content_filter(self):
        # 最高準則：不篩字詞、不改寫；標點、角括號、引號原樣；字數交給欄位表
        txt = '<主人>「你」'
        r = conv(f'| `call_odd` | x | `them` | {txt} | — | — | — |', '| `call_long` | x | `them` | 一二三四五六七八九十一二三 | — | — | — |')
        self.assertEqual(r['entries'][0]['text'], txt)
        ok, rejected, checked = call_examples.validate_schema(r)
        self.assertTrue(checked)
        self.assertEqual([e['id'] for e in ok], ['call_odd'])
        self.assertIn('call_long', rejected)

    def test_empty_table_gives_empty_kind(self):
        r = conv()
        self.assertEqual(r['entries'], [])
        self.assertEqual(r['unresolved'], [])


if __name__ == '__main__':
    unittest.main()
