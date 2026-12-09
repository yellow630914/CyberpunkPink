"""0r-7：家具行（FURNITURE.md 第 7 節 → shop.fixed；LAYOUTS 的 F10、dict/facility_names；待修清單 0y 的剩餘部分）。

兩間家具行在街區裡（種類 furniture_store）、有對應的 shop；貨架「全部」與「等級 N」照表；貨架欄寫錯的字進 unresolved；
第 2～4 節的「賣的店」沒有被動到。dev/work/0r-7-furniture.md。要先跑過 tools/import/build_all.py（讀 out/）。
"""
import json
import os
import re
import sys
import tempfile
import shutil
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'tools', 'import', 'out')
sys.path.insert(0, os.path.join(ROOT, 'tools', 'import'))

import furniture  # noqa: E402


def load(name, out=OUT):
    with open(os.path.join(out, name), encoding='utf-8') as f:
        return json.load(f)


STORES = {'s_hive_atrium_f10': 'furniture_store_cash', 's_sakuramachi_denki_f10': 'furniture_store'}


class FurnitureStores(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.items = [e for e in load('item.json') if 'furniture' in e]
        cls.shops = {s['id']: s for s in load('shop.json')}
        cls.blocks = {b['id']: b for b in load('block.json')}

    def test_two_stores_exist(self):
        for sid, t in STORES.items():
            self.assertIn(sid, self.shops)
            self.assertEqual(self.shops[sid]['type'], t, sid)
        found = [f'{b["id"]}/{m}' for b in self.blocks.values() for m, f in (b.get('facilities') or {}).items() if f['type'] == 'furniture_store']
        self.assertEqual(sorted(found), ['b_hive_atrium/F10', 'b_sakuramachi_denki/F10'])

    def test_shelves(self):
        ids = {e['id'] for e in self.items}
        self.assertEqual(len(ids), 31)
        self.assertEqual(set(self.shops['s_sakuramachi_denki_f10']['fixed']), ids)
        cheap = {e['id'] for e in self.items if e['grade'] <= 1}
        self.assertEqual(set(self.shops['s_hive_atrium_f10']['fixed']), cheap)
        self.assertLess(len(cheap), len(ids))
        for s in STORES:
            f = self.shops[s]['fixed']
            self.assertEqual(len(f), len(set(f)), '貨架沒有重複')

    def test_doc_shops_untouched(self):
        """第 2～4 節「賣的店」寫的每一間，貨架都還有那一件。"""
        text = open(os.path.join(ROOT, 'docs', 'content', 'FURNITURE.md'), encoding='utf-8').read()
        n = 0
        for line in text.split('\n'):
            if not line.startswith('| `fu_'):
                continue
            cells = [c.strip() for c in line.split('|')]
            iid = re.findall(r'`([^`]+)`', cells[1])[0]
            for sid in re.findall(r'`([^`]+)`', cells[9]):
                self.assertIn(iid, self.shops[sid]['fixed'], f'{sid} 少了 {iid}')
                n += 1
        self.assertGreater(n, 31)

    def test_source_recorded(self):
        src = load('shop.src.json')
        for sid in STORES:
            rec = src[sid]['fixed_furniture']
            self.assertEqual(rec['doc'], 'docs/content/FURNITURE.md')
            self.assertEqual(set(rec['items']), set(self.shops[sid]['fixed']))

    def test_bad_shelf_word_goes_unresolved(self):
        """貨架欄寫「全部」「等級 N」以外的字：那一列進 unresolved、不寫。"""
        tmp = tempfile.mkdtemp()
        try:
            out = os.path.join(tmp, 'out')
            shutil.copytree(OUT, out)
            root = os.path.join(tmp, 'root')
            os.makedirs(os.path.join(root, 'docs', 'content'))
            text = open(os.path.join(ROOT, 'docs', 'content', 'FURNITURE.md'), encoding='utf-8').read()
            text = text.replace('| `s_hive_atrium_f10` | 等級 1 |', '| `s_hive_atrium_f10` | 大部分 |')
            self.assertIn('大部分', text)
            open(os.path.join(root, 'docs', 'content', 'FURNITURE.md'), 'w', encoding='utf-8').write(text)
            r = furniture.convert(root, out)
            bad = [u for u in r['unresolved'] if u['id'] == 's_hive_atrium_f10']
            self.assertEqual(len(bad), 1)
            self.assertIn('全部', bad[0]['reason'])
            shop = {s['id']: s for s in load('shop.json', out)}
            # 壞的那一列沒有貨；別的店照舊
            self.assertEqual(shop['s_hive_atrium_f10'].get('fixed', []), [])
            self.assertEqual(len(shop['s_sakuramachi_denki_f10']['fixed']), 31)
        finally:
            shutil.rmtree(tmp)

    def test_layout_and_names(self):
        d = load('block.json')
        by = {b['id']: b for b in d}
        self.assertEqual(by['b_hive_atrium']['facilities']['F10']['name'], '天井家具行')
        self.assertEqual(by['b_sakuramachi_denki']['facilities']['F10']['name'], '櫻町家具行')
        for bid in ('b_hive_atrium', 'b_sakuramachi_denki'):
            self.assertNotIn('map', by[bid]['facilities']['F10'])
            self.assertNotIn('open', by[bid]['facilities']['F10'])


if __name__ == '__main__':
    unittest.main()
