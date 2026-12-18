"""0kx-B：玩家看得到的文字不露開發備註。來源：測試 session 第 41 輪（駭鏈路說明「控制版已刪，使用者 2026-12-05」）；
改在來源文件（docs/gear/ITEMS.md、docs/content/QUESTS.md）與世界書的標題（lore/prose.json）。"""
import json
import os
import re
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
OUT = os.path.join(IMPORT, 'out')
BAD = re.compile(r'使用者 ?20\d\d|控制版已刪|工單 ?0[a-z]|\b0[a-z][a-z0-9]-[0-9A-Za-z]+\b|DOC-Q')


def load(name):
    with open(os.path.join(OUT, name), encoding='utf-8') as f:
        return json.load(f)


def pack():
    with open(os.path.join(IMPORT, '..', '..', 'engine', 'packs', 'base', 'pack.json'), encoding='utf-8') as f:
        return json.load(f)['content']


def strings(o, path=''):
    if isinstance(o, dict):
        for k, v in o.items():
            if k != 'design_note':
                yield from strings(v, f'{path}.{k}')
    elif isinstance(o, list):
        for i, v in enumerate(o):
            yield from strings(v, f'{path}[{i}]')
    elif isinstance(o, str):
        yield path, o


class TestNoDevNotes(unittest.TestCase):
    def test_pack_text_has_no_dev_notes(self):
        # 最後的正式包（玩家看得到的）：設計備註欄不算
        hits = [(f"{kind}:{e.get('id')}{p}", s[:40]) for kind, lst in pack().items() for e in lst for p, s in strings(e) if BAD.search(s)]
        self.assertEqual(hits, [])

    def test_hack_link_keeps_its_rule_text(self):
        link = next(q for q in pack()['quickhack'] if q['id'] == 'cs_hack_link')
        self.assertIn('沒有橋的目標（外接鏈路、殘骸）打不到', link['desc'])


if __name__ == '__main__':
    unittest.main()
