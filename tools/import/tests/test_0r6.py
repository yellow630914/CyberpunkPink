"""0r-6：名店的 8 張小地圖、有人出沒的地標、出沒表的「站位」欄、中間人在店裡的時段（dev/work/0r-6-named.md）。

docs/content/FACILITY_LAYOUTS.md 第 4、5 節，docs/world/NPCS.md 14.1、14.2 節，tools/import/facility_rooms.py、world_haunts.py。
要先跑過 tools/import/build_all.py（讀 out/）。
"""
import json
import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
OUT = os.path.join(ROOT, 'tools', 'import', 'out')
sys.path.insert(0, os.path.join(ROOT, 'tools', 'import'))

import facility_rooms  # noqa: E402
import world_haunts  # noqa: E402
from lib import md  # noqa: E402

SEGMENTS = ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late']
NAMED = [
    ('b_hive_atrium', 'F1', '阿蓮雜貨', 'map_fac_p_lian'),
    ('b_kabuki42_mid_north', 'F1', '半夢', 'map_fac_p_hanmu'),
    ('b_sakuramachi_theater', 'F4', '白手套', 'map_fac_p_white_gloves'),
    ('b_crown_garden', 'F1', '久我的長椅', 'map_fac_p_kuga_bench'),
    ('b_oldport_pier', 'F1', '海棠樓', 'map_fac_p_haitang'),
    ('b_glass_shore_villas', 'F1', '製作人的別墅', 'map_fac_p_vivian_villa'),
    ('b_rustbelt_rose_station', 'F1', '瑪拉的卡車', 'map_fac_p_mara_truck'),
    ('b_under_bookstreet', 'F1', '探員的書店', 'map_fac_p_eliza_books'),
]
LANDMARK_MAPS = ['map_fac_landmark_in', 'map_fac_landmark_out']


def load(name):
    with open(os.path.join(OUT, name), encoding='utf-8') as f:
        return json.load(f)


def read_bytes(path):
    with open(path, 'rb') as f:
        return f.read()


def table(kind):
    return load(kind + '.json')


def haunted_landmarks(npcs, blocks, sites, areas, residences, lines):
    """驗收測試的算法：出沒表寫了街區與設施、那一間是 landmark、而且不是出入口。"""
    ent = set()
    for s in sites:
        for e in s.get('entries', []):
            f = e.get('from') or {}
            if f.get('block'):
                ent.add((f['block'], f.get('facility')))
    for a in areas:
        e = a.get('entrance') or {}
        if e.get('block'):
            ent.add((e['block'], e.get('facility')))
    for r in residences:
        if r.get('block') and r.get('facility'):
            ent.add((r['block'], r['facility']))
    for l in lines:
        for s in l.get('stops', []):
            if s.get('block') and s.get('at'):
                ent.add((s['block'], s['at']))
    out = set()
    for n in npcs:
        for h in n.get('haunts', []):
            b, m = h.get('block'), h.get('facility')
            if b and m and m in blocks[b]['facilities'] and blocks[b]['facilities'][m]['type'] == 'landmark' and (b, m) not in ent:
                out.add((b, m))
    return out


class Named(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.maps = {m['id']: m for m in table('special_map')}
        cls.blocks = {b['id']: b for b in table('block')}

    def test_eight_named_maps(self):
        for b, m, name, mid in NAMED:
            f = self.blocks[b]['facilities'][m]
            self.assertEqual(f.get('map'), mid, f'{b} {m}')
            mp = self.maps[mid]
            self.assertEqual(mp['kind'], 'facility', mid)
            for sh in mp['sheets']:
                w, h = sh['size']
                self.assertTrue(5 <= w <= 13 and 4 <= h <= 9, f'{mid}/{sh["id"]} {w}×{h}')
            first = mp['sheets'][0]
            self.assertEqual(facility_rooms.layout_problems(first), [], mid)
            ns = [c for c in first['cells'] if c['mark'] == 'N']
            self.assertEqual(len(ns), 1, mid)
            self.assertEqual(ns[0].get('post'), 'host', mid)
            self.assertTrue([c for c in first['cells'] if c['mark'] == 'E'], mid)
            self.assertNotIn('bgm', f, f'{b} {m}：曲子現在全部空著')

    def test_rooms_see_all(self):
        """0jv-7：不暗的店內地圖每一張都寫 see_all（一進門就看得到整間店，繞牆的後間也算）；不是店的地圖不寫。"""
        for mid, mp in self.maps.items():
            for sh in mp['sheets']:
                if mp.get('kind') == 'facility' and not sh.get('dark'):
                    self.assertIs(sh.get('see_all'), True, f'{mid}/{sh["id"]}')
                    self.assertEqual(sh.get('sight'), 9, f'{mid}/{sh["id"]}')
                elif mp.get('kind') != 'facility':
                    self.assertNotIn('see_all', sh, f'{mid}/{sh["id"]}')

    def test_haitang_three_sheets_linked(self):
        mp = self.maps['map_fac_p_haitang']
        ids = [s['id'] for s in mp['sheets']]
        self.assertEqual(ids, ['f1', 'f2', 'f3'])
        self.assertEqual([s['name'] for s in mp['sheets']], ['1F 茶座', '2F 包廂', '3F 帳房'])
        self.assertEqual(facility_rooms.sheets_problems(mp['sheets']), [])
        edges = {(s['id'], l['to']) for s in mp['sheets'] for l in s.get('links', [])}
        self.assertEqual(edges, {('f1', 'f2'), ('f2', 'f1'), ('f2', 'f3'), ('f3', 'f2')})
        # 只有第一張有顧店的 N 和門口
        for s in mp['sheets'][1:]:
            self.assertEqual([c for c in s['cells'] if c['mark'] in 'EN'], [], s['id'])

    def test_other_named_maps_single_sheet(self):
        for _, _, _, mid in NAMED:
            if mid != 'map_fac_p_haitang':
                self.assertEqual(len(self.maps[mid]['sheets']), 1, mid)

    def test_named_not_read_as_templates(self):
        """第 2 節只讀範本：名店的標題不能被當成範本（不查 17.5 節的表）。"""
        d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, d, True)
        out = os.path.join(d, 'out')
        shutil.copytree(OUT, out, ignore=shutil.ignore_patterns('*.pack.json'))
        r = facility_rooms.convert(out=out)
        self.assertEqual(len(r['templates']), 18)
        self.assertEqual(len(r['named']), 8)
        self.assertEqual(r['unresolved'], [])


class Landmarks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.blocks = {b['id']: b for b in table('block')}
        cls.want = haunted_landmarks(table('npc'), cls.blocks, table('site'), table('area'), table('residence'), table('transit_line'))

    def test_list_equals_the_haunted_landmarks(self):
        doc = md.load(os.path.join(ROOT, 'docs/content/FACILITY_LAYOUTS.md'))
        hs = md.headings(doc)
        h = facility_rooms.section(hs, '5')
        listed = {}
        for t in md.tables(doc, h.line, h.end, hs):
            if [facility_rooms.bare(c) for c in t.header][:4] != ['街區', '標記', '名字', '範本']:
                continue
            for r in t.rows:
                key = (facility_rooms.ticks(r.cells[0])[0], facility_rooms.bare(r.cells[1]))
                self.assertNotIn(key, listed)
                listed[key] = facility_rooms.bare(r.cells[3])
        self.assertEqual(set(listed), self.want)
        self.assertEqual(len(listed), 38)   # fix-long T2-6：燈塔分社 +1
        self.assertTrue(set(listed.values()) <= {'in', 'out'})
        self.assertEqual(sum(1 for v in listed.values() if v == 'in'), 21)
        self.assertEqual(sum(1 for v in listed.values() if v == 'out'), 17)

    def test_every_listed_has_map_and_no_staff(self):
        for b, m in self.want:
            f = self.blocks[b]['facilities'][m]
            self.assertIn(f.get('map'), LANDMARK_MAPS, f'{b} {m}')
            self.assertIs(f.get('staff'), False, f'{b} {m}')

    def test_other_landmarks_have_no_map(self):
        for b in self.blocks.values():
            for m, f in (b.get('facilities') or {}).items():
                if f['type'] == 'landmark' and (b['id'], m) not in self.want:
                    self.assertNotIn(f.get('map'), LANDMARK_MAPS, f'{b["id"]} {m}')
                    self.assertNotIn('staff', f, f'{b["id"]} {m}')


NPCS_HEAD = """# 測試

## 14. 出沒表（匯入用）

### 14.2 固定 NPC 的出沒表

"""


def fixed_doc(header, rows):
    d = tempfile.mkdtemp()
    p = os.path.join(d, 'NPCS.md')
    with open(p, 'w', encoding='utf-8') as f:
        f.write(NPCS_HEAD + header + '\n' + '|---' * (header.count('|') - 1) + '|\n' + '\n'.join(rows) + '\n')
    try:
        return md.load(p)
    finally:
        shutil.rmtree(d, True)


H9 = '| id | 時段 | 街區 | 設施 | 星期 | 權重 | 來源 | 說明 | 站位 |'
H8 = '| id | 時段 | 街區 | 設施 | 星期 | 權重 | 來源 | 說明 |'


class PostColumn(unittest.TestCase):
    def test_parse_post(self):
        self.assertEqual(world_haunts.parse_post('顧店'), 'host')
        self.assertEqual(world_haunts.parse_post(' 顧店 '), 'host')
        for s in ('', '—', '-', '  '):
            self.assertIsNone(world_haunts.parse_post(s), repr(s))
        for s in ('客人', 'host', '看店'):
            with self.assertRaises(ValueError):
                world_haunts.parse_post(s)

    def test_parse_fixed_reads_the_ninth_column(self):
        doc = fixed_doc(H9, [
            '| `npc_a` | 上午 | `b_x` | F1 | — | — | 行程 | 顧店 | 顧店 |',
            '| `npc_a` | 下午 | `b_x` | — | — | — | 行程 | 街上 | |',
        ])
        rows = world_haunts.parse_fixed(doc)
        self.assertEqual([r['post'] for r in rows], ['host', None])
        self.assertEqual(rows[0]['note'], '顧店')
        self.assertEqual(rows[0]['facility'], 'F1')

    def test_table_without_the_column_is_blank(self):
        doc = fixed_doc(H8, ['| `npc_a` | 上午 | `b_x` | F1 | — | — | 行程 | 顧店 |'])
        self.assertEqual([r['post'] for r in world_haunts.parse_fixed(doc)], [None])

    def test_unknown_word_raises(self):
        doc = fixed_doc(H9, ['| `npc_a` | 上午 | `b_x` | F1 | — | — | 行程 | 說明 | 客人 |'])
        with self.assertRaises(ValueError):
            world_haunts.parse_fixed(doc)

    def test_haunt_of_carries_post(self):
        blocks = {'b_x': {'district': 'd_x'}}
        row = {'block': 'b_x', 'facility': 'F1', 'time': ['morning'], 'weekday': None, 'weight': None, 'post': 'host'}
        self.assertEqual(world_haunts.haunt_of(row, blocks), {'district': 'd_x', 'block': 'b_x', 'facility': 'F1', 'time': ['morning'], 'post': 'host'})
        row['post'] = None
        self.assertNotIn('post', world_haunts.haunt_of(row, blocks))
        del row['post']   # 範本表（14.6）的列沒有這個鍵
        self.assertNotIn('post', world_haunts.haunt_of(row, blocks))

    def test_real_doc_rows_match_the_pack(self):
        doc = md.load(os.path.join(ROOT, 'docs/world/NPCS.md'))
        rows = world_haunts.parse_fixed(doc)
        self.assertEqual(len(rows), 298)   # v0.1.7 F9：澪晚上在巨型螢幕廣場 +1；   # fix-long T2-6：Min、潘妮、沈棠 +3；   # 0mg（V-C9 009～012、024）：拿掉五列出沒
        hosts = [r for r in rows if r['post']]
        self.assertEqual(len(hosts), 20)   # 0bd：露露、縫縫、布丁、西奧各加一列顧店；0co：桃桃七號全天班（顧店）
        in_pack = sum(1 for n in table('npc') for h in n.get('haunts', []) if h.get('post') == 'host')
        self.assertEqual(in_pack, len(hosts))


class HostsAndFixers(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.npcs = {n['id']: n for n in table('npc')}
        cls.blocks = {b['id']: b for b in table('block')}
        cls.types = {t['id']: t for t in table('facility_type')}

    def has_room(self, b, m):
        f = self.blocks[b]['facilities'].get(m)
        if not f:
            return False
        mp = f['map'] if 'map' in f else self.types[f['type']].get('map')
        return mp is True or isinstance(mp, str)

    @staticmethod
    def matches(h, seg, wd):
        return (not h.get('time') or seg in h['time']) and (not h.get('weekday') or wd in h['weekday'])

    def test_post_only_host_on_a_room(self):
        n = 0
        for i, npc in self.npcs.items():
            for h in npc.get('haunts', []):
                if 'post' not in h:
                    continue
                n += 1
                self.assertEqual(h['post'], 'host', i)
                self.assertTrue(h.get('block') and h.get('facility') and self.has_room(h['block'], h['facility']), f'{i} {h}')
        self.assertEqual(n, 20)   # 0bd：露露、縫縫、布丁、西奧各加一列顧店；0co：桃桃七號全天班（顧店）

    def test_at_most_one_host_per_slot(self):
        hosts = {}
        for i, npc in self.npcs.items():
            for h in npc.get('haunts', []):
                if h.get('post') != 'host':
                    continue
                for wd in range(7):
                    for seg in SEGMENTS:
                        if self.matches(h, seg, wd):
                            hosts.setdefault((h['block'], h['facility'], wd, seg), set()).add(i)
        self.assertEqual([(k, v) for k, v in hosts.items() if len(v) > 1], [])

    def test_owner_rows_in_own_shop_all_host(self):
        """主人在自己店裡的列都寫了顧店（寫了比較清楚）；沒有小地圖的店不算。"""
        for b in self.blocks.values():
            for m, f in (b.get('facilities') or {}).items():
                o = f.get('npc')
                if not o or o not in self.npcs or not self.has_room(b['id'], m):
                    continue
                for h in self.npcs[o].get('haunts', []):
                    if h.get('block') == b['id'] and h.get('facility') == m:
                        self.assertEqual(h.get('post'), 'host', f'{o} {b["id"]} {m}')

    def test_fixers_in_own_shop_at_least_four_slots_a_day(self):
        shop_of = {f['npc']: f'{b["id"]}/{m}' for b in self.blocks.values() for m, f in (b.get('facilities') or {}).items() if f.get('npc')}
        fixers = table('fixer')
        self.assertEqual(len(fixers), 8)
        got = {}
        for fx in fixers:
            shop = shop_of[fx['npc']]
            total = 0.0
            for wd in range(7):
                for seg in SEGMENTS:
                    opts = [h for h in self.npcs[fx['npc']].get('haunts', []) if self.matches(h, seg, wd)]
                    allw = sum(h.get('weight', 1) for h in opts)
                    inw = sum(h.get('weight', 1) for h in opts if f'{h.get("block")}/{h.get("facility")}' == shop)
                    if allw:
                        total += inw / allw
            got[fx['npc']] = total / 7
        self.assertTrue(all(v >= 4 - 1e-9 for v in got.values()), got)
        # 0r-6 調過的三位（NPCS 14.1 節：久我 2 → 4、瑪拉 2 → 4.5、洛波 3 → 4）
        self.assertAlmostEqual(got['npc_kuga'], 4)
        self.assertAlmostEqual(got['npc_mara'], 4.5)
        self.assertAlmostEqual(got['npc_lubo'], 4)


class Rerun(unittest.TestCase):
    def tmp(self, docs=()):
        d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, d, True)
        out = os.path.join(d, 'out')
        shutil.copytree(OUT, out, ignore=shutil.ignore_patterns('*.pack.json'))
        for rel in docs:
            os.makedirs(os.path.dirname(os.path.join(d, rel)), exist_ok=True)
            shutil.copy(os.path.join(ROOT, rel), os.path.join(d, rel))
        return d, out

    def test_same_twice_and_same_as_build_all(self):
        d, out = self.tmp()
        snap = []
        for _ in range(2):
            self.assertEqual(facility_rooms.main(['--out', out]), 0)
            snap.append({n: read_bytes(os.path.join(out, n)) for n in ('special_map.json', 'special_map.src.json', 'facility_type.json', 'block.json', 'facility_rooms.unresolved.json')})
        self.assertEqual(snap[0], snap[1])
        for n in ('special_map.json', 'block.json'):
            self.assertEqual(snap[0][n], read_bytes(os.path.join(OUT, n)), n)

    def edit(self, rel, old, new):
        d, out = self.tmp(('docs/world/SITES.md', 'docs/content/FACILITY_LAYOUTS.md'))
        p = os.path.join(d, rel)
        with open(p, encoding='utf-8') as f:
            text = f.read()
        self.assertIn(old, text)
        with open(p, 'w', encoding='utf-8') as f:
            f.write(text.replace(old, new, 1))
        return facility_rooms.convert(root=d, out=out)

    def test_wrong_marker_not_in_pack(self):
        r = self.edit('docs/content/FACILITY_LAYOUTS.md', '- 街區：`b_hive_atrium` F1', '- 街區：`b_hive_atrium` F77')
        self.assertNotIn('map_fac_p_lian', {e['id'] for e in r['named']})
        self.assertTrue([u for u in r['unresolved'] if u['id'] == 'map_fac_p_lian' and u['hold']])
        f = {b['id']: b for b in r['blocks']}['b_hive_atrium']['facilities']['F1']
        self.assertNotIn('map', f)

    def test_name_different_from_sites_table_not_in_pack(self):
        r = self.edit('docs/content/FACILITY_LAYOUTS.md', '### 4.4 久我的長椅（', '### 4.4 久我的板凳（')
        self.assertNotIn('map_fac_p_kuga_bench', {e['id'] for e in r['named']})
        self.assertTrue([u for u in r['unresolved'] if u['id'] == 'map_fac_p_kuga_bench' and u['hold']])

    def test_broken_stairs_not_in_pack(self):
        r = self.edit('docs/content/FACILITY_LAYOUTS.md', '- 連接：(1,4) → `f2`，落在 (5,2)', '- 連接：(1,4) → `f9`，落在 (5,2)')
        self.assertNotIn('map_fac_p_haitang', {e['id'] for e in r['named']})
        self.assertTrue([u for u in r['unresolved'] if u['id'] == 'map_fac_p_haitang' and u['hold']])

    def test_landmark_row_with_unknown_template_not_written(self):
        r = self.edit('docs/content/FACILITY_LAYOUTS.md', '| `b_crown_shore` | F2 | 濱海步道 | out |', '| `b_crown_shore` | F2 | 濱海步道 | outside |')
        f = {b['id']: b for b in r['blocks']}['b_crown_shore']['facilities']['F2']
        self.assertNotIn('map', f)
        self.assertTrue([u for u in r['unresolved'] if u['kind'] == 'block' and u['id'] == 'b_crown_shore' and u['hold']])

    def test_landmark_row_on_a_shop_not_written(self):
        r = self.edit('docs/content/FACILITY_LAYOUTS.md', '| `b_crown_shore` | F2 | 濱海步道 | out |', '| `b_hive_atrium` | F1 | 阿蓮雜貨 | in |')
        self.assertTrue([u for u in r['unresolved'] if u['id'] == 'b_hive_atrium' and u['hold']])
        f = {b['id']: b for b in r['blocks']}['b_hive_atrium']['facilities']['F1']
        self.assertEqual(f.get('map'), 'map_fac_p_lian')   # 名店的 map 沒被蓋掉


if __name__ == '__main__':
    unittest.main()
