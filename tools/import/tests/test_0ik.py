"""0ik（A 半）：轉換器與資料的回歸。"""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
PACK = ROOT / 'engine' / 'packs' / 'base' / 'pack.json'
DICT = ROOT / 'tools' / 'import' / 'dict'
sys.path.insert(0, str(ROOT / 'tools' / 'import'))


def _content():
    return json.loads(PACK.read_text(encoding='utf-8'))['content']


class Boards(unittest.TestCase):
    """⑪ 牆報線貼整區（使用者裁決 2026-12-11）：start.district，不再是 start.block。"""

    def test_nectar_starts_on_entering(self):
        """鏽帶沒有牆報板：蜜腺線走進東門外就遇到（r53 甲 1）。"""
        start = next(q for q in _content()['quest'] if q['id'] == 'fc_nectar')['start']
        self.assertEqual((start['kind'], start.get('block')), ('block', 'b_rustbelt_east_gate'))
        self.assertTrue(start.get('text'))
        self.assertNotIn('district', start)

    def test_district_boards_have_a_board(self):
        """貼在整區的牆報線：那一區至少有一塊牆報板，不然接不到（r53 甲 1）。"""
        c = _content()
        for q in c['quest']:
            s = q.get('start') or {}
            if s.get('kind') != 'board':
                continue
            where = [b for b in c['block'] if (b['district'] == s['district'] if 'district' in s else b['id'] == s.get('block'))]
            self.assertTrue(any(f.get('type') == 'notice_board' for b in where for f in (b.get('facilities') or {}).values()), q['id'])

    def test_streamer_is_a_district_board(self):
        quests = {q['id']: q for q in _content()['quest']}
        for qid, district in (('pth_streamer', 'kabuki42'),):
            start = quests[qid]['start']
            self.assertEqual(start['kind'], 'board')
            self.assertEqual(start.get('district'), district)
            self.assertNotIn('block', start)
            self.assertTrue(start.get('text'))

    def test_board_district_exists(self):
        districts = {d['id'] for d in _content()['district']}
        table = json.loads((DICT / 'quest_boards.json').read_text(encoding='utf-8'))['district']
        for qid, d in table.items():
            self.assertIn(d, districts, qid)

    def test_other_boards_unchanged(self):
        table = json.loads((DICT / 'quest_boards.json').read_text(encoding='utf-8'))['district']
        for q in _content()['quest']:
            if q['id'] not in table and q['start'].get('kind') == 'board':
                self.assertIn('block', q['start'], q['id'])


class TaxiKm(unittest.TestCase):
    """⑭ 計程車的公里表：從區與區之間的出口算（相鄰 5 公里，每多隔一區加 5）。"""

    def test_km_table_filled_from_adjacency(self):
        rules = json.loads((ROOT / 'engine' / 'data' / 'rules' / 'transit_rules.json').read_text(encoding='utf-8'))[0]
        km = rules['km']
        content = _content()
        blocks = {b['id']: b for b in content['block']}
        adj = set()
        for b in content['block']:
            for e in (b.get('exits') or {}).values():
                t = blocks.get(e['to'])
                if t and t.get('district') and b.get('district') and t['district'] != b['district']:
                    adj.add(frozenset((b['district'], t['district'])))
        self.assertTrue(adj)
        table = {frozenset((r['a'], r['b'])): r['km'] for r in km}
        self.assertEqual(len(table), len(km), '表裡不能有重複的一對')
        for pair in adj:
            self.assertEqual(table.get(pair), 5, sorted(pair))
        for pair, v in table.items():
            self.assertGreater(v, 0)
            self.assertEqual(v % 5, 0)
        self.assertGreater(len(set(table.values())), 1, '不能全部同一個數字')


if __name__ == '__main__':
    unittest.main()
