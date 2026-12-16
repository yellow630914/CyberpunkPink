"""IMP-20：讀 docs/content/LAYOUTS.md（maps.convert_layouts）：special_map、exits、佔位、區域資料、交通站。

不寫死格子的內容；筆數對設計書的標題與「這一批的數量」表，結構與值合欄位表、出口成對、引擎的 specialMapProblems 另跑 check-pack。
"""
import json
import os
import re
import shutil
import subprocess
import tempfile
import unittest

import maps
from lib import coverage, md, schema
from tests.helpers import ROOT

LAYOUTS = os.path.join(ROOT, maps.LAYOUTS)


def doc_counts():
    """從 LAYOUTS 的標題數出每一種圖與層的數量（不寫死筆數）：回傳 (各 kind 的圖數, 層數)。"""
    hs = md.headings(md.load(LAYOUTS))
    kinds = {'block': 0, 'bridge': 0, 'site': 0, 'area': 0, 'quest': 0}
    sheets = 0
    parent = None
    for i, h in enumerate(hs):
        if h.level == 2:
            parent = h
            if h.id and h.id.startswith('st_'):
                kinds['site'] += 1
            elif h.id and h.id.startswith('ar_'):
                kinds['area'] += 1
        elif h.level == 3 and h.id:
            if h.id.startswith('br_'):
                kinds['bridge'] += 1
            elif h.id.startswith('b_'):
                kinds['block'] += 1
            elif not (parent and parent.id):
                kinds['quest'] += 1      # 沒有 id 的大節（任務專用地圖）底下的圖
            has4 = any(x.level == 4 and x.id for x in hs[i + 1:] if x.line <= h.end)
            if not has4:
                sheets += 1
        elif h.level == 4 and h.id:
            sheets += 1
    return kinds, sheets


class LayoutsTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = maps.convert_layouts()
        cls.v = maps.validate(cls.r)

    def test_counts_and_kinds(self):
        by = {}
        for e in self.v['entries']:
            by.setdefault(e['kind'], []).append(e)
        want, want_sheets = doc_counts()
        self.assertEqual({k: len(x) for k, x in by.items()}, want)
        self.assertTrue(all(want.values()), want)   # 每一種都至少有一張（不讓數字歸零而過關）
        # 對設計書：每個 b_／br_ 的 ### 一張、每個 st_／ar_ 的 ## 一份、每個帶 id 的樓層 ### 一張圖
        doc = md.load(LAYOUTS)
        hs = md.headings(doc)
        self.assertEqual(len([h for h in hs if h.level == 3 and h.id and re.match(r'^br?_', h.id)]), want['block'] + want['bridge'])
        self.assertEqual(sum(len(e['sheets']) for e in self.v['entries']), want_sheets)
        self.assertEqual(self.v['rejected'], {})
        self.assertEqual([u for u in self.r['unresolved'] if u.get('hold', True)], [])
        for e in by['block'] + by['bridge']:
            self.assertEqual([s['id'] for s in e['sheets']], ['main'])
        for k, size in (('block', [13, 9]), ('site', [11, 9]), ('area', [11, 9])):
            # 樂園 1F 照第二批的 13×9（DRAW-3 BD5），企業環礁的九個前台 9×7（LAYOUTS 49.9～49.17，0ct），其餘照一種大小
            def want(e, s, size=size):
                if (e['id'], s['id']) == ('map_st_paradise', 'f1'):
                    return [13, 9]
                return [9, 7] if e['id'].startswith('map_b_atoll_') else size
            self.assertTrue(all(s['size'] == want(e, s) for e in by[k] for s in e['sheets']), k)
        self.assertEqual(sum(1 for e in by['block'] if e['id'].startswith('map_b_atoll_')), 9)
        # 公路型的橋接區畫長（DRAW-3 BD3 海岸公路 17×5、DRAW-4 外環公路 25×5），其餘 7×3 或 9×5
        long_roads = {'map_br_coast_road': [17, 5], 'map_br_ring_road': [25, 5]}
        self.assertTrue(all(s['size'] == long_roads[e['id']] if e['id'] in long_roads else s['size'] in ([7, 3], [9, 5]) for e in by['bridge'] for s in e['sheets']))
        self.assertTrue(set(long_roads) <= {e['id'] for e in by['bridge']})

    def test_ids_follow_ay6(self):
        for e in self.v['entries']:
            self.assertTrue(e['id'].startswith('map_'))
            self.assertEqual({'b_': 'block', 'br_': 'bridge', 'st_': 'site', 'ar_': 'area'}.get(m.group(1) if (m := re.match(r'^map_(br?_|st_|ar_)', e['id'])) else '', 'quest'), e['kind'])

    def test_schema_and_source(self):
        table = schema.load_schema('special_map')
        for e in self.v['entries']:
            self.assertEqual(schema.check_entry(table, e), [], e['id'])
            s = self.v['src'][e['id']]
            self.assertEqual(s['doc'], maps.LAYOUTS)
            self.assertTrue(s['section'] and s['line'] > 0)

    def test_legend_chars_and_marks(self):
        # 版面上的 F 在街區與橋接區（DRAW-4 BF2：外環公路的休息站「半途」、藍月汽車旅館）；X 只在街區；要地與任務區域不畫 F、X（SITE_FORBIDDEN）
        for e in self.v['entries']:
            for s in e['sheets']:
                text = ''.join(s['layout'])
                if e['kind'] in ('site', 'area'):
                    self.assertNotIn('F', text)
                    self.assertNotIn('X', text)
                if e['kind'] in ('bridge', 'site', 'area'):
                    self.assertNotIn('X', text)
                if e['kind'] in ('site', 'area'):
                    self.assertTrue(all(c['mark'] != 'F' for c in s.get('cells', [])))
        # BF2：街區與橋接區的 F 都進設施表（鍵是 id）；要地與任務區域沒有
        fac = self.r['facilities']
        for e in self.v['entries']:
            f_cells = [c['id'] for s in e['sheets'] for c in s.get('cells', []) if c['mark'] == 'F']
            i = e['id'].removeprefix('map_')
            if e['kind'] in ('block', 'bridge'):
                self.assertEqual([f['id'] for f in fac[i]], f_cells, e['id'])
            else:
                self.assertNotIn(i, fac)
        # 橋接區的設施照名字進得了交通站的標記表（外環公路的 F 不是死的名字）
        ring = {f['name']: f['id'] for f in fac['br_ring_road']}
        self.assertTrue(ring)
        self.assertTrue(all(any(m['block'] == 'br_ring_road' and m['at'] == fid for m in maps.stop_markers(self.r).get(n, [])) for n, fid in ring.items()))

    def test_kind_in_names(self):
        """F、M、P、L 名字後面的「（`kind`）」拆成 kind；名字裡不留反引號。"""
        for e in self.v['entries']:
            for s in e['sheets']:
                for c in s.get('cells', []):
                    self.assertNotIn('`', c['name'], (e['id'], c['id']))
                    if c['mark'] in ('M', 'P', 'L'):
                        self.assertTrue(c.get('kind'), (e['id'], c['id']))
        lm = [c for e in self.v['entries'] if e['kind'] == 'block' for c in e['sheets'][0]['cells'] if c.get('kind') == 'landmark']
        self.assertTrue(lm)
        self.assertNotIn('（landmark）', ''.join(c['name'] for c in lm))
        # 帶說明的寫法「名字（說明，`kind`）」
        relic = next(c for e in self.v['entries'] if e['id'] == 'map_ar_empire_basement' for s in e['sheets'] for c in s['cells'] if c.get('kind') == 'relic')
        self.assertEqual(relic['name'], '吉祥物目擊的痕跡（燈泡的殘骸）')

    def test_exits_paired(self):
        """AY2：出口以入口表為準；每個出口的 arrive 是對面那一張指回來的 E，反過來也成立。"""
        ex = self.r['exits']
        ph = self.r['placeholders']
        drawn = [e for e in self.v['entries'] if e['kind'] in ('block', 'bridge')]
        self.assertEqual(len(ex), len(drawn))   # 每張街區、橋接區一份出口表
        # 0cr：網內街區的落點（通往 `ns_…`）不是出口，不算
        landing = {(i, e) for i, raw in self.r['raw_exits'].items() for e, cell, _ in raw['rows'] if maps.is_landing(cell)}
        self.assertEqual(sum(len(x) for x in ex.values()),
                         sum(1 for e in drawn for c in e['sheets'][0]['cells'] if c['mark'] == 'E') - len(landing))
        everything = {**ex, **{i: p['exits'] for i, p in ph.items()}}
        for i, es in everything.items():
            for eid, x in es.items():
                back = everything[x['to']][x['arrive']]
                self.assertEqual(back, {'to': i, 'arrive': eid}, (i, eid))
        # 每張街區、橋接區的 E 都有出口（入口表的列數＝出口數）
        for i, raw in self.r['raw_exits'].items():
            self.assertEqual(sorted(ex[i]), sorted(e for e, _, _ in raw['rows'] if (i, e) not in landing), i)
        # E 標記都在版面上：出口的 key 是圖上的 E
        for e in self.v['entries']:
            if e['kind'] in ('block', 'bridge'):
                bid = e['id'].removeprefix('map_')
                marks = {c['id'] for c in e['sheets'][0]['cells'] if c['mark'] == 'E' and (bid, c['id']) not in landing}
                self.assertEqual(marks, set(ex[bid]), e['id'])
        # 0cr：鯨落的看門狗的門；0ct：其他 16 塊網內街區各一個（入港廣場的登入台、九個前台的登入口……）
        self.assertEqual(len(landing), 17)
        self.assertIn(('b_reef_whalefall', 'E1'), landing)
        net = ['b_avenue_port', 'b_avenue_shops', 'b_avenue_channel', 'b_isle_pier', 'b_isle_stage', 'b_isle_venues', 'b_reef_whalefall', 'b_reef_doujin'] + \
            [f'b_atoll_{f}' for f in ('hizakura', 'starbelle', 'nectar', 'kaleido', 'nightingale', 'eden', 'kunlun', 'blackspring', 'netvigil')]
        self.assertEqual(sorted(b for b, _ in landing), sorted(net))

    def test_placeholders_ay5(self):
        """AY5：通往還沒畫的街區，用佔位補對面的 E，不報「對面沒有出口」。DRAW-4 之後街區都畫好了，佔位是 0 個。
        佔位的機制仍照舊驗：畫好的街區不是佔位、佔位都有出口；出口通往的對面都是畫好的圖。"""
        ph = self.r['placeholders']
        drawn = {e['id'].removeprefix('map_') for e in self.v['entries']}
        self.assertEqual(sorted(ph), [])   # DRAW-3 剩 3 個，DRAW-4 畫了玻璃岸與鏽帶之後 0 個
        self.assertFalse(set(ph) & drawn)   # 畫好的街區不再是佔位
        self.assertTrue(all(p['exits'] for p in ph.values()))
        self.assertTrue(all(p['placeholder'] and p['kind'] == 'block' for p in ph.values()))
        self.assertEqual([u for u in self.r['unresolved'] if u['kind'] == 'block_exits'], [])
        # 每個出口通往的對面都是畫好的街區或橋接區（沒有出口通往還沒畫的）
        self.assertTrue(all(x['to'] in drawn for es in self.r['exits'].values() for x in es.values()))

    def test_placeholder_mechanism_ay5(self):
        """用假文件驗佔位：把一個出口改成通往沒畫的街區，對面補一個 E、記在 placeholders（AY5 的機制不因為真的文件沒有佔位而失去檢查）。"""
        old = '| `b_glass_shore_club_street` | — |'
        r = self._with(lambda t: t.replace(old, '| `b_not_drawn_yet` | — |', 1))
        self.assertEqual(list(r['placeholders']), ['b_not_drawn_yet'])
        p = r['placeholders']['b_not_drawn_yet']
        self.assertTrue(p['placeholder'] and p['kind'] == 'block' and len(p['exits']) == 1)
        (pe, back), = p['exits'].items()
        self.assertEqual(r['exits'][back['to']][back['arrive']], {'to': 'b_not_drawn_yet', 'arrive': pe})

    def test_area_data_ay7(self):
        areas = {a['id']: a for a in self.r['areas']}
        hs = md.headings(md.load(LAYOUTS))
        self.assertEqual(sorted(areas), sorted(h.id for h in hs if h.level == 2 and h.id and h.id.startswith('ar_')))   # 文件有幾個任務區域就幾筆（DRAW-4 後 7 個）
        self.assertTrue(areas)
        emp, cm = areas['ar_empire_basement'], areas['ar_container_maze']
        self.assertEqual((sorted(emp['encounters']), sorted(emp['traps']), sorted(emp['caches'])), (['automaton', 'scav'], ['wire'], ['prop', 'relic']))
        self.assertEqual((sorted(cm['encounters']), sorted(cm['traps']), sorted(cm['caches'])), (['knocker', 'scav'], ['wire'], ['junk']))
        self.assertEqual((emp['light'], emp['refresh']), ('dark', {'mode': 'never'}))
        self.assertEqual((cm['light'], cm['refresh']), ('night', {'mode': 'leave'}))
        self.assertEqual(areas['ar_cat_maze']['refresh'], {'mode': 'days', 'days': 28})          # 「`days: 28`」讀進去（IMP-24 BJ3）
        self.assertEqual(areas['ar_boneyard_deep']['refresh'], {'mode': 'regen', 'days': 1})
        self.assertEqual((emp['district'], cm['district']), ('kabuki42', 'oldport'))
        # 入口：每個區域的 entrance 都找到剛好一個 F。區域有幾個從 LAYOUTS 標題數（DRAW-5 後 10 個）；
        # 這裡只寫「入口在哪一塊街區」，F 的編號不寫死：從街區的設施表照名字找（編號變了不用改測試；IMP-24）
        block_of = {'ar_empire_basement': 'b_kabuki42_upper', 'ar_container_maze': 'b_oldport_container_city',
                    'ar_smuggler_cave': 'b_glass_shore_villas', 'ar_boneyard_deep': 'b_rustbelt_boneyard',
                    'ar_wasteland_edge': 'b_rustbelt_mech_graveyard', 'ar_shrine_bunker': 'b_sakuramachi_shrine_hill',
                    'ar_service_shaft': 'b_crown_service', 'ar_cat_maze': 'b_under_platform_market',
                    'ar_rain_drain': 'b_under_drain_hall', 'ar_chute': 'b_hive_tower4'}
        self.assertEqual(sorted(block_of), sorted(areas))     # 多一個區域就要在這裡加它的街區
        for i, a in areas.items():
            core = re.sub(r'(的地下|的入口)$', '', a['name'])
            hits = [f['id'] for f in self.r['facilities'][block_of[i]] if core in f['name']]
            self.assertEqual(len(hits), 1, (i, core, hits))
            self.assertEqual(a.get('entrance'), {'block': block_of[i], 'facility': hits[0]}, i)
        self.assertEqual([u for u in self.r['unresolved'] if u['kind'] == 'area'], [])
        fac = {(b, f['id']): f['name'] for b, fs in self.r['facilities'].items() for f in fs}
        for a in areas.values():
            self.assertIn((a['entrance']['block'], a['entrance']['facility']), fac)
        # 沒寫的不猜：grade 與 foes、fail、give 留在 _state，不寫值（SITES 11.1 的資料由切片 C 讀）
        for a in areas.values():
            self.assertNotIn('grade', a)
            self.assertIn('grade', a['_state'])
            self.assertNotIn('entrance', a['_state'])
            self.assertTrue(all(v == {} for k in ('encounters', 'traps', 'caches') for v in a[k].values()))
            self.assertIn(a['light'], ('dark', 'lit', 'night'))
            self.assertIn(a['refresh']['mode'], ('never', 'leave', 'days', 'week', 'state', 'regen'))
        # 版面上每個 M、P、L 的 kind 都在區域資料的鍵裡，反過來區域資料的每個鍵都在版面上
        for e in self.v['entries']:
            if e['kind'] != 'area':
                continue
            a = areas[e['id'].removeprefix('map_')]
            used = {'encounters': set(), 'traps': set(), 'caches': set()}
            for s in e['sheets']:
                for c in s['cells']:
                    key = {'M': 'encounters', 'P': 'traps', 'L': 'caches'}.get(c['mark'])
                    if key:
                        self.assertIn(c['kind'], a[key])
                        used[key].add(c['kind'])
            self.assertEqual({k: set(a[k]) for k in used}, used, e['id'])

    def test_quest_maps_az1(self):
        """DRAW-2 的任務專用地圖（7 張，爐頂 AZ4 併進熔爐 f4 後 6 張）：kind quest；有撤離格或遭遇點（一般檢查），多層的是 mascot_belly。"""
        q = {e['id']: e for e in self.v['entries'] if e['kind'] == 'quest'}
        self.assertEqual(sorted(q), ['map_bathhouse', 'map_depot', 'map_fence', 'map_mascot_belly', 'map_pylon'])   # 樂園 1F 併進 map_st_paradise（DRAW-3）
        self.assertEqual({i: len(e['sheets']) for i, e in q.items() if len(e['sheets']) > 1}, {'map_mascot_belly': 3})
        self.assertEqual([s['id'] for s in q['map_mascot_belly']['sheets']], ['b1', 'b2', 'b3'])
        self.assertEqual([s['id'] for s in q['map_pylon']['sheets']], ['main'])
        self.assertEqual(sum(len(s.get('spots', [])) for e in q.values() for s in e['sheets']), 14)   # 樂園 1F 的 2 個遭遇點移到 map_st_paradise
        self.assertEqual(sum(1 for e in q.values() for s in e['sheets'] for c in s['cells'] if c['mark'] == 'E'), 9)   # 樂園 1F 併進 map_st_paradise 後少一個
        self.assertEqual(self.r['skipped'], {})

    def test_stop_markers_ay8(self):
        m = maps.stop_markers(self.r)
        self.assertEqual(m['地鐵紅線「蜂巢天井」'], [{'block': 'b_hive_atrium', 'at': 'F9'}])
        self.assertEqual(m['渡輪「舊港碼頭」'], [{'block': 'b_oldport_pier', 'at': 'F7'}])
        self.assertEqual(m['地鐵櫻線「舊港碼頭」'], [{'block': 'b_oldport_pier', 'at': 'F8'}])

    def test_tolerates_extra_sections(self):
        """DRAW-2 另外加的「任務專用地圖」節：不轉、記進 skipped，其餘照常。"""
        text = open(LAYOUTS, encoding='utf-8').read()
        extra = '\n## 90. 另一批的圖（`quest`）\n\n### 90.1 某張（`pylon_x`）\n\n```text\n   0123\n 0 ####\n```\n\n### 90.2 另一張（`depot_x`）\n\n文字。\n'
        f = tempfile.NamedTemporaryFile('w', suffix='.md', delete=False, encoding='utf-8')
        f.write(text + extra)
        f.close()
        try:
            r = maps.convert_layouts(f.name)
        finally:
            os.unlink(f.name)
        self.assertEqual(len(r['entries']), len(self.v['entries']))
        self.assertEqual(r['unresolved'], self.r['unresolved'])
        sk = next(x for k, x in r['skipped'].items() if k.startswith('90.'))
        self.assertEqual(sk['ids'], ['quest', 'pylon_x', 'depot_x'])

    def test_unreadable_sheet_is_held(self):
        """版面讀不出來的圖不進包（hold），也不拖累別的圖。"""
        text = open(LAYOUTS, encoding='utf-8').read()
        i = text.index('### 5.1 外牆樓梯')
        j = text.index('```text', i)
        broken = text[:j] + '```text\n   0123456\n 0 ###E###\n 1 #o...#\n 2 ###E###\n```\n' + text[text.index('```', j + 7) + 4:]
        f = tempfile.NamedTemporaryFile('w', suffix='.md', delete=False, encoding='utf-8')
        f.write(broken)
        f.close()
        try:
            r = maps.convert_layouts(f.name)
            v = maps.validate(r)
        finally:
            os.unlink(f.name)
        self.assertIn('map_br_hive_outer_stairs', v['rejected'])
        self.assertEqual(len(v['entries']), len(self.v['entries']) - 1)

    def _with(self, edit):
        text = open(LAYOUTS, encoding='utf-8').read()
        f = tempfile.NamedTemporaryFile('w', suffix='.md', delete=False, encoding='utf-8')
        f.write(edit(text))
        f.close()
        try:
            return maps.convert_layouts(f.name)
        finally:
            os.unlink(f.name)

    def test_battle_bb2(self):
        """BB2：「- **戰鬥**…`battle: { … }`」一行 → special_map.battle；文件裡只有熔爐 f4 有。"""
        b = {e['id']: e['battle'] for e in self.v['entries'] if 'battle' in e}
        self.assertEqual(b, {'map_st_forge': {'cover': 'medium'}})
        self.assertEqual([u for u in self.r['unresolved'] if u['kind'] == 'special_map' and 'battle' in u['reason']], [])

    def test_battle_variants(self):
        """物件寫法：cover 可以是 { ally, foe }、可帶 field；別的鍵或讀不懂的寫法不寫 battle、記 unresolved（不擋圖）；別的圖加一行也讀得到。"""
        line = '- **戰鬥**（測試）：`battle: { cover: { ally: [0, 1, 1, 0], foe: [0, 1, 1, 0] }, field: "smoke" }`。\n'
        def add(t, ln):
            i = t.index('### 2.1 天井市場')
            return t[:i] + '### 2.1 天井市場' + t[i + len('### 2.1 天井市場'):].replace('\n', '\n\n' + ln, 1)
        r = self._with(lambda t: add(t, line))
        e = next(x for x in r['entries'] if x['id'] == 'map_b_hive_atrium')
        self.assertEqual(e['battle'], {'cover': {'ally': [0, 1, 1, 0], 'foe': [0, 1, 1, 0]}, 'field': 'smoke'})
        bad = self._with(lambda t: add(t, '- **戰鬥**：`battle: { speed: 3 }`\n'))
        e = next(x for x in bad['entries'] if x['id'] == 'map_b_hive_atrium')
        self.assertNotIn('battle', e)
        self.assertTrue([u for u in bad['unresolved'] if u['id'] == 'map_b_hive_atrium' and 'battle' in u['reason'] and u['hold'] is False])

    def test_doc_ids_and_coverage(self):
        ids = {i: v for i, v in maps.doc_ids().items() if not i.startswith('map_home_')}   # IMP-57：住處版面（HOME_LAYOUTS）另在 test_imp57
        want, _ = doc_counts()
        self.assertEqual(len([i for i in ids if re.match(r'^map_(br?_|st_|ar_)', i)]), sum(v for k, v in want.items() if k != 'quest'))
        self.assertEqual(len(ids) - 37, sum(want.values()))   # 0ct：COMMISSION_MAPS 多五張群落的網內地圖（原 31）；0ij-B：多一張企業環礁的員工區（第 39 節）
        self.assertEqual(set(ids), set(maps.convert()['doc_ids']) | {e['id'] for e in self.v['entries']})
        self.assertIn('special_map', coverage.DOC_SOURCES)


class LayoutsEngineTest(unittest.TestCase):
    """引擎的 specialMapProblems：整份 slice-a 包過 check-pack（要有 node 與 engine/node_modules；慢，約 10 秒）。"""

    def test_check_pack_has_no_special_map_problem(self):
        engine = os.path.join(ROOT, 'engine')
        pk = os.path.join(ROOT, 'tools', 'import', 'out', 'slice-a.pack.json')
        if not (shutil.which('npm') and os.path.isdir(os.path.join(engine, 'node_modules')) and os.path.exists(pk)):
            self.skipTest('沒有 npm、engine/node_modules，或還沒跑 build_slice_a.py')
        p = json.load(open(pk, encoding='utf-8'))
        if not any(e['id'] == 'map_b_hive_atrium' for e in p['content'].get('special_map', [])):
            self.skipTest('slice-a.pack.json 還沒帶 LAYOUTS 的圖（先跑 maps.py 與 build_slice_a.py）')
        out = subprocess.run(['npm', 'run', '--silent', 'check-pack', '--', '--fill-legacy', pk], cwd=engine, capture_output=True, text=True, timeout=300)
        body = out.stdout[out.stdout.index('{'):]
        d = json.loads(body)
        self.assertEqual([x for x in d['errors'] if x['kind'] == 'special_map'], [])
        self.assertEqual([x for x in d['warnings'] if x['kind'] == 'special_map'], [])


if __name__ == '__main__':
    unittest.main()
