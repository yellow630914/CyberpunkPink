"""0db：地圖與內容小尾巴（待修 6、7、8、15）。

資料來源：預設讀 tools/import/out/（轉換器的產物）；環境變數 CPP_PACK 指到一個 pack.json 時改讀那個包的 content
（例：scratchpad 的暫存包），CPP_OUT 指到別的 out 目錄時讀那個。重建正式包之前，預設路徑還是舊產物，這份測試會紅，這是預期的。
- 待修 6：8 張委託圖（9 格）補回 IMP-56 開路時拿掉的掩體：新格子是 O／o、不在走道上（換回地板時連通的格子分組不變）、
  E 到 G／X／T 仍然走得到（和 test_imp56 同一條規則）。
- 待修 7：櫻町劇場通 E4 ↔ 排水大廳 E2 成對；F13 仍在、仍是緋櫻映畫本社 pit 入口的 from；F 連號。
- 待修 8：月台市 F8「舊泵站的閘門」定名，井的地下層入口 from 指它；設計書不再寫「暫定」。
- 待修 15：千歲的揭露條目有旗標 fc_hizakura_pick_tested（旗標有人立）；其餘 4 條仍 off（0dp-1 補了 5 條），名單寫死，改了要同步改這裡。
dev/work/0db-map-tails.md。
"""
import json
import os
import unittest
from collections import deque

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.environ.get('CPP_OUT') or os.path.join(ROOT, 'tools', 'import', 'out')
PACK = os.environ.get('CPP_PACK')

_CACHE = {}


def kind(name):
    if name not in _CACHE:
        if PACK:
            with open(PACK, encoding='utf-8') as f:
                _CACHE[name] = json.load(f)['content'][name]
        else:
            with open(os.path.join(OUT, name + '.json'), encoding='utf-8') as f:
                _CACHE[name] = json.load(f)
    return _CACHE[name]


def by_id(name):
    return {x['id']: x for x in kind(name)}


WALK = {'#': 0, '.': 1, ',': 1, '~': 0, '+': 1, '%': 1, '=': 0, '^': 1, '<': 1, '>': 1, 'H': 1, 'O': 0, 'o': 0, '*': 1,
        '$': 1, '&': 1, 'E': 1, 'T': 1, 'D': 1, 'C': 1, 'G': 1, 'S': 1, 'K': 1, 'X': 1, 'F': 1, 'M': 1, 'P': 1, 'L': 1, 'R': 1}
WALK.update({d: 1 for d in '123456789'})

# 待修 6：(圖, 張) → [(x, y, 字元)]。出處：dev/work/IMP-56.md 的表（拿掉掩體的格子）與 dev/work/0db-map-tails.md（補回的格子）
RESTORED = {
    ('map_mansion', 'garden'): [(11, 6, 'O')],
    ('map_studio', 'studio'): [(1, 4, 'o')],
    ('map_casino', 'hall'): [(1, 4, 'o')],
    ('map_shop_street', 'street'): [(3, 5, 'o')],
    ('map_rooftop', 'roof'): [(1, 4, 'o')],
    ('map_maid_cafe', 'cafe'): [(1, 4, 'o'), (4, 6, 'O')],
    ('map_service_level', 'kitchen'): [(7, 7, 'O')],
    ('map_truck_stop', 'diner'): [(8, 3, 'O')],
}


def components(lay, extra_floor=()):
    seen = {}
    n = 0
    for y, row in enumerate(lay):
        for x, c in enumerate(row):
            ch = '.' if (x, y) in extra_floor else c
            if WALK.get(ch, 0) and (x, y) not in seen:
                n += 1
                q = deque([(x, y)])
                seen[(x, y)] = n
                while q:
                    a, b = q.popleft()
                    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        p = (a + dx, b + dy)
                        if 0 <= p[1] < len(lay) and 0 <= p[0] < len(lay[p[1]]) and p not in seen:
                            ch2 = '.' if p in extra_floor else lay[p[1]][p[0]]
                            if WALK.get(ch2, 0):
                                seen[p] = n
                                q.append(p)
    return n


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
            if 0 <= ny < len(lay) and 0 <= nx < len(lay[ny]) and (nx, ny) not in seen and WALK.get(lay[ny][nx], 0):
                seen.add((nx, ny))
                q.append((nx, ny))
    return seen


class CoverRestored(unittest.TestCase):
    """待修 6"""

    def sheets(self):
        out = {}
        for m in kind('special_map'):
            for s in m['sheets']:
                out[(m['id'], s['id'])] = s
        return out

    def test_cells_are_cover(self):
        sh = self.sheets()
        n = 0
        for key, lst in RESTORED.items():
            for x, y, ch in lst:
                n += 1
                self.assertEqual(sh[key]['layout'][y][x], ch, f'{key} ({x},{y})')
        self.assertEqual(n, 9)

    def test_cover_does_not_cut_the_map(self):
        """新格子換回地板，連通的格子分組數不變：沒有把誰關進口袋。"""
        sh = self.sheets()
        for key, lst in RESTORED.items():
            lay = sh[key]['layout']
            floor = {(x, y) for x, y, _ in lst}
            self.assertEqual(components(lay), components(lay, floor), key)

    def test_entries_still_reach_posts_and_goals(self):
        sh = self.sheets()
        n = 0
        for key in RESTORED:
            s = sh[key]
            links = {tuple(a) for l in s.get('links', []) for a in l['at']}
            cells = s.get('cells', [])
            for e in (c for c in cells if c['mark'] == 'E'):
                r = reach(s, e['at'], links)
                for c in cells:
                    if c['mark'] in ('G', 'X', 'T'):
                        n += 1
                        self.assertIn(tuple(c['at']), r, f"{key} {e['id']} -> {c['id']}")
        self.assertGreater(n, 30)

    def test_not_next_to_doors(self):
        """新格子不緊鄰門、入口、樓梯、電梯、撤離點（不擋門口）。"""
        sh = self.sheets()
        for key, lst in RESTORED.items():
            lay = sh[key]['layout']
            for x, y, _ in lst:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= ny < len(lay) and 0 <= nx < len(lay[ny]):
                        self.assertNotIn(lay[ny][nx], '+%^<>HEX', f'{key} ({x},{y}) 鄰 ({nx},{ny})')


class SakuraUnderLink(unittest.TestCase):
    """待修 7"""

    def test_pair(self):
        b = by_id('block')
        t, d = b['b_sakuramachi_theater'], b['b_under_drain_hall']
        self.assertEqual(t['exits']['E4'], {'to': 'b_under_drain_hall', 'arrive': 'E2'})
        self.assertEqual(d['exits']['E2'], {'to': 'b_sakuramachi_theater', 'arrive': 'E4'})
        # 千本通回劇場通的出口跟著重編
        self.assertEqual(b['b_sakuramachi_senbon']['exits']['E1'], {'to': 'b_sakuramachi_theater', 'arrive': 'E5'})
        self.assertEqual(t['exits']['E5']['to'], 'b_sakuramachi_senbon')

    def test_marks_and_facilities(self):
        b = by_id('block')
        maps = by_id('special_map')
        for bid, eid in (('b_sakuramachi_theater', 'E4'), ('b_under_drain_hall', 'E2')):
            sh = maps['map_' + bid]['sheets'][0]
            cells = {c['id']: c for c in sh['cells']}
            self.assertEqual(cells[eid]['mark'], 'E')
            self.assertEqual(cells[eid].get('kind'), 'exit')
            x, y = cells[eid]['at']
            self.assertEqual(sh['layout'][y][x], 'E')
            self.assertNotIn(eid, b[bid]['facilities'])
            fs = sorted((c['at'][1], c['at'][0], c['id']) for c in sh['cells'] if c['mark'] == 'F')
            self.assertEqual([f[2] for f in fs], [f'F{i + 1}' for i in range(len(fs))], bid)
            self.assertEqual(set(b[bid]['facilities']), {f[2] for f in fs}, bid)
        self.assertEqual(len(b['b_sakuramachi_theater']['facilities']), 13)
        self.assertEqual(len(b['b_under_drain_hall']['facilities']), 6)
        self.assertEqual(b['b_sakuramachi_theater']['facilities']['F13']['name'], '劇場的舊舞台機坑')

    def test_hq_pit_entry_and_rain_drain_still_resolve(self):
        b = by_id('block')
        sites = by_id('site')
        pit = next(e for e in sites['st_hizakura_hq']['entries'] if e['id'] == 'pit')
        self.assertEqual(pit['from'], {'block': 'b_sakuramachi_theater', 'facility': 'F13'})
        for s in kind('site'):
            for e in s.get('entries', []):
                f = e['from']
                if 'block' in f:
                    self.assertIn(f['facility'], b[f['block']]['facilities'], (s['id'], e['id']))
        ent = by_id('area')['ar_rain_drain']['entrance']
        self.assertEqual(ent['block'], 'b_under_drain_hall')
        self.assertIn('雨季的排水道', b[ent['block']]['facilities'][ent['facility']]['name'])

    def test_sakura_alone_connects_under_and_ground(self):
        """把其他四條地下層出口拿掉，櫻町這一條仍讓劇場通走得到排水大廳、排水大廳走得回劇場通。"""
        net = {bb for d in kind('district') if d.get('net') is True for bb in d.get('blocks', [])}
        cut = {('b_hive_atrium', 'b_under_platform_market'), ('b_kabuki42_mid_south', 'b_under_platform_market'),
               ('b_oldport_container_city', 'b_under_drain_hall'), ('b_crown_service', 'b_under_drain_hall'),
               ('b_under_platform_market', 'b_hive_atrium'), ('b_under_platform_market', 'b_kabuki42_mid_south'),
               ('b_under_drain_hall', 'b_oldport_container_city'), ('b_under_drain_hall', 'b_crown_service')}
        adj = {b['id']: {x['to'] for x in (b.get('exits') or {}).values() if (b['id'], x['to']) not in cut}
               for b in kind('block') if b['id'] not in net}

        def walk(s):
            seen, q = {s}, deque([s])
            while q:
                n = q.popleft()
                for m in adj.get(n, ()):
                    if m not in seen:
                        seen.add(m)
                        q.append(m)
            return seen
        self.assertIn('b_under_drain_hall', walk('b_sakuramachi_theater'))
        self.assertIn('b_sakuramachi_theater', walk('b_under_drain_hall'))


class PumpGate(unittest.TestCase):
    """待修 8"""

    def test_name_and_entry(self):
        b = by_id('block')
        self.assertEqual(b['b_under_platform_market']['facilities']['F8']['name'], '舊泵站的閘門')
        well = by_id('site')['st_well']
        under = next(e for e in well['entries'] if e['id'] == 'underground')
        self.assertEqual(under['from'], {'block': 'b_under_platform_market', 'facility': 'F8'})

    def test_docs_no_longer_say_tentative(self):
        with open(os.path.join(ROOT, 'docs', 'content', 'LAYOUTS.md'), encoding='utf-8') as f:
            txt = f.read()
        self.assertNotIn('F8「舊泵站的閘門」是暫定', txt)
        self.assertIn('F8「舊泵站的閘門」（IMP-55 新增；0db、待修 8 定名）', txt)
        with open(os.path.join(ROOT, 'tools', 'import', 'dict', 'site_entries.json'), encoding='utf-8') as f:
            ent = json.load(f)['entries']['st_well/low/E1']
        self.assertNotIn('近似', ent['note'])
        self.assertIn('0db 定名', ent['note'])


def set_flags(o, acc):
    if isinstance(o, dict):
        for k, v in o.items():
            if k == 'set_flags' and isinstance(v, list):
                acc.update(x for x in v if isinstance(x, str))
            else:
                set_flags(v, acc)
    elif isinstance(o, list):
        for x in o:
            set_flags(x, acc)


# 仍然沒有旗標、mode off 的 3 條（0dp-3 之後）：所屬的線沒寫，或只有互斥結局／選項才立的旗標。dev/work/0db-map-tails.md 第 4 項逐條寫理由。
STILL_OFF = set()   # 0dp6a：075（嵐）接上了 end_fest_arashi_secret，沒有仍 off 的秘密；0dp-1：034、035、060、064、068 接上了；0dp-3：009（何伯）接上了；0dp-4：077（宵）、079（諾瓦）接上了


class RevealFlags(unittest.TestCase):
    """待修 15"""

    def secrets(self):
        return {e['id']: e for e in kind('lore_entry') if e['id'].startswith('lore_secret_')}

    def test_chitose_gated_by_hizakura_line(self):
        e = self.secrets()['lore_secret_033']
        self.assertTrue(e['name'].startswith('緋櫻千歲'))
        cpp = e['extensions']['cpp']
        self.assertEqual(cpp['mode'], 'keyword')
        self.assertEqual(cpp['gate'], {'flags': ['story:fc_hizakura_pick_tested']})
        acc = set()
        for k in ('quest', 'event', 'defeat_event'):
            set_flags(kind(k), acc)
        self.assertIn('fc_hizakura_pick_tested', acc)

    def test_the_rest_stay_off(self):
        sec = self.secrets()
        self.assertEqual(len(sec), 81)
        off = {i for i, e in sec.items() if e['extensions']['cpp']['mode'] == 'off'}
        self.assertEqual(off, STILL_OFF)
        for i in off:
            self.assertNotIn('gate', sec[i]['extensions']['cpp'], i)

    def test_gates_file_agrees(self):
        with open(os.path.join(ROOT, 'tools', 'import', 'lore', 'reveal_gates.json'), encoding='utf-8') as f:
            g = json.load(f)['gates']
        self.assertEqual(len(g), 81)
        self.assertEqual(sum(1 for v in g.values() if not v['flags']), 0)   # 0dp6a：嵐接上了旗標
        v = g['NPCS:982']   # D2：NPCS.md 加了「潛網者的橋」表，行號往後移 17（reref.json）
        self.assertEqual((v['flags'], v['basis'], v['tentative'], v['quest']), (['fc_hizakura_pick_tested'], 'line', True, 'fc_hizakura'))


if __name__ == '__main__':
    unittest.main()
