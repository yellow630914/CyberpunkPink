"""0cs-7B：FEED_TEMPLATES.md → feed_template 轉換器（直接讀設計書，不依賴 out/ 與正式包）。
不變式 3671（0cs-7B）：路人模板的轉換器不篩字詞，任意內容的 text 只受 60 字的限制；沒寫的欄不補預設；格式錯的整筆放著；name 沒寫用 text。"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)
sys.path.insert(0, os.path.dirname(IMPORT))

import feed_templates  # noqa: E402

HEAD = '## 2. 委託\n\n| `id` | `name` | `on` | `as` | `text` | `where` | `requires` | `weight` | `tags` |\n|---|---|---|---|---|---|---|---|---|\n'


def conv(*rows):
    return feed_templates.convert(text=HEAD + ''.join(r + '\n' for r in rows))


class FeedTemplatesTest(unittest.TestCase):
    def test_real_doc_parses_clean(self):
        r = feed_templates.convert()
        self.assertEqual(r['unresolved'], [])
        for e in r['entries']:
            self.assertTrue(e['id'].startswith('ft_'))
            self.assertEqual(r['src'][e['id']]['doc'], 'docs/content/FEED_TEMPLATES.md')
            self.assertGreater(r['src'][e['id']]['line'], 0)

    def test_fields_as_written(self):
        r = conv('| `ft_a` | 贏了 | `battle.end` | `witness` | {place}有人打了一架：{summary} | `{ "won": "true", "kind": ["heist", "raid"] }` | `{ "flag": "x" }` | 3 | `adult`、`other` |',
                 '| `ft_b` | — | `commission.` | `party` | 剛做完一件事 | — | — | — | — |')
        by = {e['id']: e for e in r['entries']}
        self.assertEqual(r['unresolved'], [])
        self.assertEqual(by['ft_a'], {'id': 'ft_a', 'name': '贏了', 'on': 'battle.end', 'as': 'witness',
                                      'text': '{place}有人打了一架：{summary}', 'where': {'won': 'true', 'kind': ['heist', 'raid']},
                                      'requires': {'flag': 'x'}, 'weight': 3, 'tags': ['adult', 'other']})
        # name 沒寫用 text；where、requires、weight、tags 沒寫不補預設
        self.assertEqual(by['ft_b'], {'id': 'ft_b', 'name': '剛做完一件事', 'on': 'commission.', 'as': 'party', 'text': '剛做完一件事'})
        self.assertEqual(r['src']['ft_a']['section'], '2. 委託')

    def test_optional_columns_may_be_absent(self):
        r = feed_templates.convert(text='## x\n\n| `id` | `on` | `as` | `text` |\n|---|---|---|---|\n| `ft_a` | `live.end` | `rumor` | 聽說了 |\n')
        self.assertEqual(r['entries'], [{'id': 'ft_a', 'name': '聽說了', 'on': 'live.end', 'as': 'rumor', 'text': '聽說了'}])

    def test_several_tables_and_cross_table_duplicate(self):
        t = HEAD + '| `ft_a` | x | `a.b` | `rumor` | 一 | — | — | — | — |\n\n## 3. 另一節\n\n' + HEAD.split('\n\n', 1)[1] + '| `ft_a` | x | `a.b` | `rumor` | 二 | — | — | — | — |\n| `ft_c` | x | `a.b` | `rumor` | 三 | — | — | — | — |\n'
        r = feed_templates.convert(text=t)
        self.assertEqual([e['id'] for e in r['entries']], ['ft_a', 'ft_c'])
        self.assertEqual(len(r['unresolved']), 1)
        self.assertEqual(r['src']['ft_c']['section'], '3. 另一節')

    def test_bad_rows_are_held(self):
        r = conv('| `a` | x | `a.b` | `witness` | 好 | — | — | — | — |',
                 '| `ft_b` | x | `a.b` | `crowd` | 好 | — | — | — | — |',
                 '| `ft_c` | x | — | `witness` | 好 | — | — | — | — |',
                 '| `ft_d` | x | `a.b` | `witness` | — | — | — | — | — |',
                 '| `ft_e` | x | `a.b` | `witness` | ' + '字' * 61 + ' | — | — | — | — |',
                 '| `ft_f` | x | `a.b` | `witness` | 好 | `["x"]` | — | — | — |',
                 '| `ft_g` | x | `a.b` | `witness` | 好 | `{ "k": {"n": 1} }` | — | — | — |',
                 '| `ft_h` | x | `a.b` | `witness` | 好 | — | `[1]` | — | — |',
                 '| `ft_i` | x | `a.b` | `witness` | 好 | — | — | 0 | — |',
                 '| `ft_j` | x | `a.b` | `witness` | 好 | — | — | 1001 | — |',
                 '| `ft_k` | x | `a.b` | `witness` | 好 | — | — | 多 | — |',
                 '| `ft_l` | x | `a.b` | `witness` | 好 | — | — | — | adult |',
                 '| `ft_ok` | x | `a.b` | `witness` | 好 | — | — | 1000 | — |',
                 '| `ft_ok` | x | `a.b` | `witness` | 重複 | — | — | — | — |')
        self.assertEqual([e['id'] for e in r['entries']], ['ft_ok'])
        self.assertEqual(len(r['unresolved']), 13)
        self.assertTrue(all(u['hold'] for u in r['unresolved']))

    def test_row_with_wrong_cell_count_is_held(self):
        r = conv('| `ft_a` | x | `a.b` |')
        self.assertEqual(r['entries'], [])
        self.assertEqual(len(r['unresolved']), 1)

    def test_no_content_filter(self):
        # 最高準則：不篩字詞、不改寫；標點、角括號、引號原樣；剛好 60 字可以，字數交給長度限制
        txt = '<路人>「{who}」說：{summary}'
        r = conv(f'| `ft_odd` | x | `a.b` | `witness` | {txt} | — | — | — | — |', '| `ft_60` | x | `a.b` | `witness` | ' + '字' * 60 + ' | — | — | — | — |')
        self.assertEqual(r['entries'][0]['text'], txt)
        self.assertEqual(len(r['entries']), 2)

    def test_empty_table_gives_empty_kind(self):
        r = conv()
        self.assertEqual(r['entries'], [])
        self.assertEqual(r['unresolved'], [])

    def test_schema_validation_when_present(self):
        r = conv('| `ft_a` | x | `a.b` | `witness` | 好 | — | — | — | — |')
        ok, rejected, checked = feed_templates.validate_schema(r)
        if checked:
            self.assertEqual(rejected, {})
            self.assertEqual(len(ok), 1)
        else:
            self.assertEqual(ok, r['entries'])


if __name__ == '__main__':
    unittest.main()
