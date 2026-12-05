import unittest

from lib import md
from tests.helpers import ROSTER

SAMPLE = """# 標題
## 一、甲（`jia`）——II～V

文字

| 名 | 值 |
|---|---|
| a\\|b | 1 |
| c | 2 |

- **樣子**：外觀句。
- **招牌行動**：
  - 清掃：一次近戰。
  - **低血大招**・散華：大招。
- 沒有標籤的一條

```json
{ "a": 1 }
```

```json
{ 壞的
```

### 假標題在圍欄裡
```
## 不是標題（`nope`）
| x | y |
|---|---|
```
#### 乙（`yi`）
"""


class MdTest(unittest.TestCase):
    def setUp(self):
        self.doc = md.parse(SAMPLE)

    def test_headings_id_and_lines(self):
        hs = md.headings(self.doc)
        by = {h.text: h for h in hs}
        h = by['一、甲（`jia`）——II～V']
        self.assertEqual((h.level, h.id, h.title, h.rest, h.line), (2, 'jia', '一、甲', '——II～V', 2))
        self.assertIsNone(by['標題'].id)
        self.assertNotIn('不是標題（`nope`）', by)          # 圍欄裡的不算標題
        self.assertEqual(by['乙（`yi`）'].line, SAMPLE.split('\n').index('#### 乙（`yi`）') + 1)
        self.assertGreater(h.end, h.line)

    def test_table_cells_escape_and_lines(self):
        ts = md.tables(self.doc)
        self.assertEqual(len(ts), 1)                          # 圍欄裡那張不算
        t = ts[0]
        self.assertEqual(t.header, ['名', '值'])
        self.assertEqual([r.cells for r in t.rows], [['a|b', '1'], ['c', '2']])
        self.assertEqual([r.line for r in t.rows], [t.line + 2, t.line + 3])
        self.assertEqual(t.rows[0].by, {'名': 'a|b', '值': '1'})
        self.assertEqual(t.section.id, 'jia')

    def test_table_bad_width_flagged(self):
        d = md.parse('| a | b |\n|---|---|\n| 1 |\n')
        r = md.tables(d)[0].rows[0]
        self.assertFalse(r.ok)
        self.assertEqual(r.by, {})

    def test_bullets_tree_labels_lines(self):
        bs = md.bullets(self.doc, 1, len(self.doc.lines))
        self.assertEqual([b.label for b in bs], ['樣子', '招牌行動', None])
        self.assertEqual(bs[0].body, '外觀句。')
        sub = bs[1].children
        self.assertEqual([c.text for c in sub], ['清掃：一次近戰。', '**低血大招**・散華：大招。'])
        self.assertEqual(bs[1].line + 1, sub[0].line)
        self.assertEqual(bs[1].body, '')

    def test_fences_json(self):
        fs = md.fences(self.doc)
        js = [f for f in fs if f.lang == 'json']
        self.assertEqual(js[0].value, {'a': 1})
        self.assertIsNone(js[1].value)
        self.assertIsNotNone(js[1].error)
        self.assertEqual(self.doc.text(js[0].line), '```json')

    def test_real_roster_first_entry(self):
        doc = md.load(ROSTER)
        hs = md.headings(doc)
        h = next(x for x in hs if x.id == 'en_hz_patrol')
        self.assertEqual(h.level, 4)
        self.assertIn('en_hz_patrol', doc.text(h.line))
        t = md.tables(doc, h.line + 1, h.end)[0]
        self.assertEqual(t.header[0], '位階')
        self.assertTrue(all(r.ok for r in t.rows))
        self.assertGreater(t.line, h.line)
        fac = md.section_of(hs, h.line, 3)
        self.assertEqual(fac.id, 'hizakura')


if __name__ == '__main__':
    unittest.main()
