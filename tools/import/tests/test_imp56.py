"""IMP-56：委託地圖入口到崗與目標走得到（A）、戰敗事件展開之後每一段 ≤ 4 個選項（C）。

只讀 engine/packs/base/pack.json（build_all.py 的產物），不重跑轉換器。
A：fits 非空的 special_map，每張圖每個 E 到同一張圖的每個 G、X、T，帶憑證（`%` 當成過得去）的 BFS 走得到；連接格（links）當終點、不穿過去。
   規則照 engine/tests/probe/stage-walk.probe.test.ts 的靜態掃描，格子的 walk 照 engine/src/core/grid/model.ts 的 CELL_TRAITS。
C：每一件戰敗事件的每一個版本（有自己的段落的）展開 inherit 之後（patch 的 remove 拿掉、more 加上），每一段 1～4 個選項；
   df_pow_lonestar 的 yuri 第二段留著 stay_b、拿掉 stay。
dev/work/IMP-56.md。
"""
import json
import os
import re
import unittest
from collections import deque

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')

# 字元 → 能不能走：1 走得上去、'L' 上鎖的門（帶憑證才過）、0 擋路（牆、水、窗、掩體、半掩體）
WALK = {'#': 0, '.': 1, ',': 1, '~': 0, '+': 1, '%': 'L', '=': 0, '^': 1, '<': 1, '>': 1, 'H': 1, 'O': 0, 'o': 0, '*': 1,
        '$': 1, '&': 1, 'E': 1, 'T': 1, 'D': 1, 'C': 1, 'G': 1, 'S': 1, 'K': 1, 'X': 1, 'F': 1, 'M': 1, 'P': 1, 'L': 1, 'R': 1}
WALK.update({d: 1 for d in '123456789'})

_PACK = None


def pack():
    global _PACK
    if _PACK is None:
        with open(PACK, encoding='utf-8') as f:
            _PACK = json.load(f)['content']
    return _PACK


def reach(sheet, start, links):
    lay = sheet['layout']
    seen = {tuple(start)}
    q = deque([tuple(start)])
    while q:
        x, y = q.popleft()
        if (x, y) in links and (x, y) != tuple(start):
            continue
        for dx, dy in ((0, -1), (1, 0), (0, 1), (-1, 0)):
            nx, ny = x + dx, y + dy
            if ny < 0 or ny >= len(lay) or nx < 0 or nx >= len(lay[ny]) or (nx, ny) in seen:
                continue
            if WALK.get(lay[ny][nx], 0) in (1, 'L'):
                seen.add((nx, ny))
                q.append((nx, ny))
    return seen


class CommissionMapsReachable(unittest.TestCase):
    def test_every_entry_reaches_posts_and_goals_with_credentials(self):
        bad = []
        n = 0
        for m in pack()['special_map']:
            if not m.get('fits'):
                continue
            for sh in m['sheets']:
                cells = sh.get('cells', [])
                links = {tuple(a) for l in sh.get('links', []) for a in l['at']}
                for e in (c for c in cells if c['mark'] == 'E'):
                    r = reach(sh, e['at'], links)
                    for c in cells:
                        if c['mark'] in ('G', 'X', 'T'):
                            n += 1
                            if tuple(c['at']) not in r:
                                bad.append(f"{m['id']}/{sh['id']} {e['id']}{e['at']} -> {c['id']}{c['at']}")
        self.assertGreater(n, 300)
        self.assertEqual(bad, [])

    def test_fixed_cells(self):
        """IMP-56 改的格子：原本是擋路的擺設或牆，現在走得上去。"""
        cells = {  # (圖, 張): [(x, y, 現在的字元)]
            ('map_office_floor', 'floor'): [(4, 7, '+')],
            ('map_mansion', 'garden'): [(11, 3, '.')],
            ('map_studio', 'studio'): [(2, 4, '.')],
            ('map_casino', 'hall'): [(2, 4, '.')],
            ('map_shop_street', 'street'): [(2, 7, ',')],
            ('map_rooftop', 'roof'): [(2, 4, ',')],
            ('map_maid_cafe', 'cafe'): [(2, 4, '.'), (9, 6, '.')],
            ('map_service_level', 'kitchen'): [(10, 7, '.')],
            ('map_truck_stop', 'diner'): [(9, 3, '.')],
        }
        by = {(m['id'], s['id']): s for m in pack()['special_map'] for s in m['sheets']}
        for key, lst in cells.items():
            for x, y, ch in lst:
                self.assertEqual(by[key]['layout'][y][x], ch, f'{key} ({x},{y})')

    def test_marker_counts_unchanged(self):
        """改的格子都不是標記：每張圖的 E、G、X、T 數量沒變（和 COMMISSION_MAPS 第 32 節同一張表）。"""
        want = {'map_office_floor': (4, 4), 'map_shop_street': (4, 2), 'map_studio': (3, 3)}  # E、T（整個模板）
        for m in pack()['special_map']:
            if m['id'] in want:
                e = sum(1 for s in m['sheets'] for c in s.get('cells', []) if c['mark'] == 'E')
                t = sum(1 for s in m['sheets'] for c in s.get('cells', []) if c['mark'] == 'T')
                self.assertEqual((e, t), want[m['id']], m['id'])


def flat_counts(versions, vid):
    """展開 vid 的每一段，回選項 id 的清單（照引擎 defeat/body.ts 的 resolveStage：patch remove → more）。"""
    def stage(v, i, depth=0):
        if depth > 6:
            raise ValueError('inherit 繞回')
        st = versions[v]['stages'][i]
        if 'inherit' not in st:
            return [o['id'] for o in st['options']]
        m = re.match(r'^(?:([a-z_]+)\.)?stages\.(\d+)$', st['inherit'])
        base = stage(m.group(1) or v, int(m.group(2)), depth + 1)
        if 'options' in st:
            return [o['id'] for o in st['options']]
        patch = st.get('patch') or {}
        out = [o for o in base if not (isinstance(patch.get(o), dict) and patch[o].get('remove') is True)]
        out += [o.get('id', f'm{k + 1}') for k, o in enumerate(st.get('more') or [])]
        return out
    return [stage(vid, i) for i in range(len(versions[vid]['stages']))]


class DefeatOptionCount(unittest.TestCase):
    def test_every_version_at_most_four_options(self):
        bad = []
        for e in pack()['defeat_event']:
            vs = e.get('versions') or {}
            for vid, v in vs.items():
                if not isinstance(v, dict) or not v.get('stages'):
                    continue
                for i, ids in enumerate(flat_counts(vs, vid)):
                    if not 1 <= len(ids) <= 4 or len(set(ids)) != len(ids):
                        bad.append(f"{e['id']}.{vid}.stages[{i}]：{ids}")
        self.assertEqual(bad, [])

    def test_lonestar_yuri_keeps_stay_b(self):
        e = next(x for x in pack()['defeat_event'] if x['id'] == 'df_pow_lonestar')
        ids = flat_counts(e['versions'], 'yuri')[1]
        self.assertIn('stay_b', ids)
        self.assertNotIn('stay', ids)
        self.assertEqual(len(ids), 4)


if __name__ == '__main__':
    unittest.main()
