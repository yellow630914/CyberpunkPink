"""0ff：冠冕門・南走不出去（dev/work/0ff-crown-gate.md）。

- 街區與橋接區版面上的 `%`（掃橋的閘門）寫 legend { '%': 'door' }：街上沒有鑰匙，畫成上鎖的門整條路就斷了；
  冠冕門・南兩個出口之間的走道（把 % 當門）接得起來；
- 閘門前的盤查（ev_st_bridge_crown_gate）的 where 帶 from（外面那兩塊：四十二番街上城段、櫻町劇場通），從冠冕區裡走出來不查。
資料來源：預設讀 tools/import/out/（轉換器的產物）；CPP_OUT 指到別的 out 目錄時讀那個。
"""
import json
import os
import unittest
from collections import deque

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.environ.get('CPP_OUT') or os.path.join(ROOT, 'tools', 'import', 'out')


def kind(name):
    with open(os.path.join(OUT, f'{name}.json'), encoding='utf-8') as f:
        d = json.load(f)
    return d['entries'] if isinstance(d, dict) and 'entries' in d else d


class Gate(unittest.TestCase):
    def test_street_gates_are_doors(self):
        gates = []
        for m in kind('special_map'):
            if m['kind'] not in ('block', 'bridge'):
                continue
            for sh in m['sheets']:
                if any('%' in row for row in sh['layout']):
                    gates.append(m['id'])
                    self.assertEqual((sh.get('legend') or {}).get('%'), 'door', m['id'])   # 同一張圖例還有街上的擺設 o、O（fix-long T8）
        self.assertIn('map_br_crown_gate_south', gates)

    def test_crown_gate_exits_connected(self):
        m = next(x for x in kind('special_map') if x['id'] == 'map_br_crown_gate_south')
        sh = m['sheets'][0]
        lay = sh['layout']
        door = {'%'} if sh.get('legend', {}).get('%') == 'door' else set()
        walk = lambda ch: ch not in '#~=Oo' and (ch != '%' or ch in door)
        e = {c['id']: tuple(c['at']) for c in sh['cells'] if c['mark'] == 'E'}
        seen, q = {e['E1']}, deque([e['E1']])
        while q:
            x, y = q.popleft()
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= ny < len(lay) and 0 <= nx < len(lay[0]) and (nx, ny) not in seen and walk(lay[ny][nx]):
                    seen.add((nx, ny))
                    q.append((nx, ny))
        self.assertIn(e['E2'], seen)

    def test_gate_event_only_from_outside(self):
        ev = next(x for x in kind('event') if x['id'] == 'ev_st_bridge_crown_gate')
        self.assertEqual(ev['where']['block'], ['br_crown_gate_south', 'br_sakura_gate'])
        self.assertEqual(ev['where']['from'], ['b_kabuki42_upper', 'b_sakuramachi_theater'])
        blocks = {b['id']: b for b in kind('block')}
        # from 的兩塊是各自那座橋通往外面的出口
        self.assertEqual(blocks['br_crown_gate_south']['exits']['E2']['to'], 'b_kabuki42_upper')
        self.assertEqual(blocks['br_sakura_gate']['exits']['E2']['to'], 'b_sakuramachi_theater')


if __name__ == '__main__':
    unittest.main()
