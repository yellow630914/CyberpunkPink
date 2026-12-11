"""0ig 項 2：成人道具的名字是暱稱，東西本身的叫法（括號裡）寫在說明開頭，建角與商店的搜尋才找得到「眼罩」「跳蛋」。
來源：ITEMS 1.6（括號裡是東西本身的叫法）、7.3；items.py 的 paren_of。"""
import json
import os
import re
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), 'out')
ITEMS_MD = os.path.join(os.path.normpath(os.path.join(HERE, '..', '..', '..')), 'docs', 'gear', 'ITEMS.md')


def load(name):
    with open(os.path.join(OUT, name), encoding='utf-8') as f:
        return json.load(f)


class TestToyGenericName(unittest.TestCase):
    def test_paren_of(self):
        import items
        self.assertEqual(items.paren_of('晚安（眼罩）'), '眼罩')
        self.assertEqual(items.paren_of('小蜜蜂（跳蛋）'), '跳蛋')
        self.assertEqual(items.paren_of('密碼鎖'), '')
        self.assertEqual(items.paren_of('名牌 (項圈與牽繩)'), '項圈與牽繩')

    def test_named_toys_open_with_the_generic_name(self):
        items = {i['id']: i for i in load('item.json')}
        self.assertTrue(items['it_toy_eye_mask']['desc'].startswith('眼罩。'))
        self.assertTrue(items['it_toy_vibrating_egg']['desc'].startswith('跳蛋。'))
        # 名字不變（暱稱），括號不進名字
        self.assertEqual(items['it_toy_eye_mask']['name'], '晚安')

    def test_every_parenthesised_toy_row_in_items_md(self):
        """ITEMS 7.3 每一列名字有括號的成人道具，說明裡都找得到括號裡的字（開頭，或本來就寫在說明裡）。"""
        items = {i['id']: i for i in load('item.json')}
        with open(ITEMS_MD, encoding='utf-8') as f:
            rows = re.findall(r'^\| ([^|]+?) \| `(it_toy_[a-z0-9_]+)` \|', f.read(), re.M)
        seen = 0
        for name, iid in rows:
            m = re.search(r'[（(]([^（()）]*)[）)]\s*$', name.strip())
            if not m:
                continue
            for k in [k for k in items if k == iid or k.startswith(iid + '_')]:
                seen += 1
                self.assertIn(m.group(1), items[k]['desc'], k)
        self.assertGreater(seen, 90)


if __name__ == '__main__':
    unittest.main()
