"""切片 C（世界與人）：district、block、site、area、job、residence、shop_type、shop、fixer、npc（工單 IMP-30）。

轉換器讀 out/ 裡別的轉換器的產出（地圖、出口、交通線、區與街區常駐修正），所以這裡先用 out/ 現成的檔；沒跑過就略過。
"""
from __future__ import annotations

import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

from lib import pack, schema  # noqa: E402
import world_common  # noqa: E402
import world_geo  # noqa: E402
import world_life  # noqa: E402
import world_people  # noqa: E402
import world_sites  # noqa: E402
import world_trade  # noqa: E402

OUT = os.path.join(IMPORT, 'out')
KINDS = ('district', 'block', 'site', 'area', 'job', 'residence', 'shop_type', 'shop', 'fixer', 'npc')
# 0if：shop_type 25、shop 57（成人用品店 adult_shop 與旅館坡 F4 那一間）
COUNTS = {'district': 9, 'block': 86, 'site': 17, 'area': 10, 'job': 19, 'residence': 9, 'shop_type': 33, 'shop': 98, 'fixer': 8, 'npc': 146}  # v0.1.8 C1：拿掉骨場，shop_type 33；shop_type 34、shop 98：fix-long T2-26 當舖的種類與下城段的二手店、當舖 +2；shop_type 32、shop 96（0ij-B 白石門的商店 1＋0ij：net_shops.py 再補條件店 3、員工福利社 13、貞網局窗口 1 與 net_shop_staff、net_office 兩種；原 30、78）；shop_type 30、shop 78（0ct 後續：net_shops.py 補網內的店 21 間與 5 種網內店的種類；原 25、57）；block 86、shop 56（0ct：sea_fixed.py 補其他 16 塊網內街區與緋櫻銀行網內分行；原 70、55）；shop_type 24（0gb：convenience_store_cash、pharmacy_cash；原 22）；shop 55（0gh：四十二番街下城段的軍火行與倉庫區的熔爐軍火檯，原 53）；shop_type 22、shop 53（0f9：兌換攤種類 cash_exchange 與夜市碼頭的現金晶片兌換；原 21、52）；district 9、block 70（0cr：sea_fixed.py 補網內的區 inner_sea 與鯨落；原 8、69）；shop 52（0r-7：多兩間家具行；原 50）；146（FIX-Q7：原 128，DOC-Q5/Q6 補 18 人）：101 筆 NPCS 對照表＋IMP-42 的殼角色與 npc_crow、npc_shirayuri（44）＋IMP-38 任務補的 npc_xiaochu（quests.py add_extra_npcs）


def _j(name):
    with open(os.path.join(OUT, name), encoding='utf-8') as f:
        return json.load(f)


def _need(*names):
    for n in names:
        if not os.path.exists(os.path.join(OUT, n)):
            raise unittest.SkipTest(f'還沒跑切片 C 的轉換器（缺 out/{n}）')


def _load(kind):
    _need(kind + '.json', kind + '.src.json')
    return pack.read_kind(OUT, kind)


class Counts(unittest.TestCase):
    def test_counts(self):
        for k, n in COUNTS.items():
            e, _ = _load(k)
            self.assertEqual(len(e), n, k)

    def test_every_entry_passes_schema_and_has_provenance(self):
        for k in KINDS:
            e, src = _load(k)
            table = schema.load_schema(k)
            for x in e:
                self.assertEqual(schema.check_entry(table, x), [], f'{k}/{x["id"]}')
                s = src[x['id']]
                self.assertTrue(s['doc'].startswith('docs/') and s['section'] and s['line'] > 0, f'{k}/{x["id"]} 出處')
                self.assertTrue(os.path.exists(os.path.join(world_common.ROOT, s['doc'])), s['doc'])

    def test_batch_noted(self):
        for k in KINDS:
            _, src = _load(k)
            self.assertEqual(src['_batch']['batch'], 'IMP-30', k)


class Geo(unittest.TestCase):
    def setUp(self):
        _need('district.json', 'block.json', 'special_map.json', 'facility_type.json')
        self.d = {e['id']: e for e in pack.read_kind(OUT, 'district')[0]}
        self.b = {e['id']: e for e in pack.read_kind(OUT, 'block')[0]}
        self.maps = {e['id'] for e in _j('special_map.json')}
        self.ftypes = {e['id'] for e in _j('facility_type.json')}

    def test_district_lists_every_block(self):
        for did, d in self.d.items():
            have = {i for i, b in self.b.items() if b['district'] == did}
            self.assertEqual(set(d['blocks']), have, did)

    def test_block_and_bridge_counts(self):
        self.assertEqual(sum(1 for b in self.b.values() if b['kind'] == 'block'), 56)   # 0cr：多鯨落（網內的街區）；0ct：再多 16 塊網內街區
        br = [b for b in self.b.values() if b['kind'] == 'bridge']
        self.assertEqual(len(br), 30)
        for b in br:
            self.assertTrue(b['id'].startswith('br_'), b['id'])   # AT1

    def test_every_block_has_a_map_and_facility_types_exist(self):
        for i, b in self.b.items():
            self.assertIn(b['map'], self.maps, i)
            for fid, f in b.get('facilities', {}).items():
                self.assertIn(f['type'], self.ftypes, f'{i}/{fid}')

    def test_exits_pair_up(self):
        for i, b in self.b.items():
            for m, x in b.get('exits', {}).items():
                self.assertIn(x['to'], self.b, f'{i}/{m}')
                back = self.b[x['to']].get('exits', {}).get(x['arrive'])
                self.assertIsNotNone(back, f'{i}/{m} → {x["to"]}/{x["arrive"]} 沒有對面的出口')
                self.assertEqual(back['to'], i)

    def test_transit_stops_resolve(self):
        lines = _j('transit_line.json')
        for ln in lines:
            for s in ln['stops']:
                self.assertIn(s['block'], self.b, ln['id'])   # 切片 A transit_line 的 block 缺失錯誤歸零

    def test_job_places_retyped_to_workplace(self):
        places = world_common.load_dict('job_places')['places']
        for jid, p in places.items():
            if p.get('retype'):
                b, f = p['facility'].split('/')
                self.assertEqual(self.b[b]['facilities'][f]['type'], 'workplace', jid)

    def test_fixer_places_have_npc(self):
        for key, v in world_common.load_dict('fixer_places')['places'].items():
            b, f = key.split('/')
            self.assertEqual(self.b[b]['facilities'][f]['npc'], v['npc'])

    def test_mods_come_from_engine_e_outputs(self):
        dm = {e['id']: e for e in _j('district_mods.json')}
        for did, d in self.d.items():
            if did in dm:
                self.assertEqual(d['mods'], dm[did]['mods'])

    def test_market_ids_are_trade_categories(self):
        cats = {'food', 'daily', 'medicine', 'ammo', 'weapon', 'apparel', 'mech', 'bio', 'electronics', 'fuel', 'luxury', 'material', 'furniture'}
        for d in self.d.values():
            self.assertLessEqual(set(d.get('market', {})), cats, d['id'])


class SitesAreas(unittest.TestCase):
    def setUp(self):
        _need('site.json', 'area.json', 'special_map.json')
        self.sites = pack.read_kind(OUT, 'site')[0]
        self.areas = pack.read_kind(OUT, 'area')[0]
        self.maps = {e['id']: e for e in _j('special_map.json')}

    def test_floors_match_map_sheets(self):
        for s in self.sites:
            sheets = [h['id'] for h in self.maps[s['map']]['sheets']]
            self.assertEqual([f['id'] for f in s['floors']], sheets, s['id'])

    def test_entries_land_on_E_markers(self):
        """每個入口的 land.floor 是這個要地的層，land.at 是那一張圖的 E 標記（引擎載入時查）。"""
        total = 0
        for s in self.sites:
            sheets = {h['id']: h for h in self.maps[s['map']]['sheets']}
            for e in s['entries']:
                total += 1
                self.assertIn(e['land']['floor'], sheets, s['id'])
                cells = json.dumps(sheets[e['land']['floor']]['cells'], ensure_ascii=False)
                self.assertIn(e['land']['at'], cells, f'{s["id"]}/{e["id"]} {e["land"]}')
        self.assertEqual(total, len(world_common.load_dict('site_entries')['entries']))   # LAYOUTS 的每一個 E 標記一個入口

    def test_dark_areas_have_dark_sheets(self):
        for a in self.areas:
            if a.get('light') in ('dark', 'night'):
                for sh in self.maps[a['map']]['sheets']:
                    self.assertTrue(sh.get('dark'), f'{a["id"]}/{sh["id"]}')

    def test_area_enemies_exist(self):
        enemies = {e['id'] for e in _j('enemy.json')}
        seen = 0
        for a in self.areas:
            for m in (a.get('encounters') or {}).values():
                for f in m.get('foes', []):
                    seen += 1
                    self.assertEqual(f['from'], 'enemy')
                    self.assertIn(f['id'], enemies, a['id'])
                    self.assertTrue(1 <= f['grade'] <= 5)
        self.assertGreater(seen, 10)

    def test_hazards_written_for_two_sites(self):
        got = {s['id'] for s in self.sites if any('hazard' in f for f in s['floors'])}
        self.assertEqual(got, {'st_tower9', 'st_mech_layer'})


class Trade(unittest.TestCase):
    def setUp(self):
        _need('shop.json', 'shop_type.json', 'block.json')
        self.types = {e['id']: e for e in pack.read_kind(OUT, 'shop_type')[0]}
        self.shops = pack.read_kind(OUT, 'shop')[0]
        self.blocks = {e['id']: e for e in pack.read_kind(OUT, 'block')[0]}

    def test_cash_variants(self):
        for base in ('gun_shop', 'cyber_shop', 'electronics_row', 'apparel_shop', 'furniture_store'):
            self.assertIn(base, self.types)
            self.assertIn(base + '_cash', self.types)
            self.assertTrue(self.types[base + '_cash']['cash'])
            self.assertFalse(self.types[base]['cash'])
        self.assertEqual(self.types['black_market']['cash'], 'only')
        self.assertTrue(self.types['black_market']['black'])
        self.assertTrue(self.types['platform_market']['platform'])

    def test_shop_mult_from_trade_3_2(self):
        for k, m in (('maker_direct', 1.1), ('black_market', 1.3), ('fan_stall', 0.9), ('market_stall', 0.9), ('gun_shop', 1)):
            self.assertEqual(self.types[k]['shop_mult'], m, k)

    def test_clinic_is_not_a_shop_type(self):
        self.assertNotIn('clinic', self.types)

    def test_shop_sits_on_a_matching_facility(self):
        overrides = world_common.load_dict('shop_places').get('type_overrides', {})   # 0f9：洗錢攤改成兌換攤種類
        net = {x['id'] for x in world_common.load_dict('net_shops')['shops']}   # 0ct 後續：網內的店（net_shops.py）有自己的種類與名字，test_net_shops.py 管
        for s in self.shops:
            if s['id'] in net:
                continue
            f = self.blocks[s['block']]['facilities'][s['facility']]
            want = overrides.get(f"{s['block']}/{s['facility']}", {}).get('to', f['type'])
            self.assertEqual(re.sub(r'_cash$', '', s['type']), want, s['id'])
            self.assertEqual(s['name'], f['name'])
            self.assertEqual(s['district'], self.blocks[s['block']]['district'])
            self.assertIn(s['type'], self.types)

    def test_every_shop_facility_has_a_shop(self):
        places = world_common.load_dict('shop_places')
        want = {(b['id'], fid) for b in self.blocks.values() for fid, f in b.get('facilities', {}).items() if f['type'] in places['facility_to_type']}
        net = {x['id'] for x in world_common.load_dict('net_shops')['shops']}
        self.assertEqual({(s['block'], s['facility']) for s in self.shops if s['id'] not in net}, want)

    def test_apparel_cash_in_kabuki42(self):
        t = {s['id']: s['type'] for s in self.shops}
        self.assertEqual(t['s_kabuki42_upper_f6'], 'apparel_shop_cash')
        self.assertEqual(t['s_sakuramachi_theater_f3'], 'apparel_shop')

    def test_district_map_xy(self):
        """0gf：城市地圖上的七區有 map_x、map_y（world_geo.MAP_XY，照 docs/art/city-map.svg）；地下層、內海不在圖上，沒有。"""
        d = {e['id']: e for e in pack.read_kind(OUT, 'district')[0]}
        on = {k for k, e in d.items() if 'map_x' in e and 'map_y' in e}
        self.assertEqual(on, set(world_geo.MAP_XY))
        self.assertEqual(len(on), 7)
        for k, (x, y) in world_geo.MAP_XY.items():
            self.assertEqual((d[k]['map_x'], d[k]['map_y']), (x, y))

    def test_gun_shops_per_spec(self):
        """0gd／0gh：槍店的位置照 SITES 16.1／TRADE 2：蜂巢東側的星旗零件店是槍店（原本依名字寫成黑市），收現金（使用者 2026-12-11 裁決）；
        夜市碼頭的二手武器攤收現金（0f9）；四十二番街下城段的軍火行（F10，不收現金）、倉庫區的熔爐軍火檯（F8，收現金，只開夜晚）是 0gh 補的（使用者 2026-12-11 裁決）。"""
        t = {s['id']: s['type'] for s in self.shops}
        self.assertEqual(t['s_hive_east_f7'], 'gun_shop_cash')   # 使用者 2026-12-11 裁決：蜂巢這間收現金
        self.assertEqual(t['s_oldport_night_market_f6'], 'gun_shop_cash')
        self.assertEqual(t['s_kabuki42_lower_f10'], 'gun_shop')
        self.assertEqual(t['s_oldport_warehouse_f8'], 'gun_shop_cash')
        guns = sorted(s['id'] for s in self.shops if s['type'] in ('gun_shop', 'gun_shop_cash'))
        self.assertEqual(guns, ['s_hive_east_f7', 's_kabuki42_lower_f10', 's_oldport_night_market_f6', 's_oldport_warehouse_f8'])
        self.assertEqual(self.blocks['b_hive_east']['facilities']['F7']['type'], 'gun_shop')
        self.assertEqual(self.blocks['b_kabuki42_lower']['facilities']['F10']['name'], '軍火行')
        w = self.blocks['b_oldport_warehouse']['facilities']['F8']
        self.assertEqual((w['name'], w['type']), ('熔爐的軍火檯', 'gun_shop'))
        self.assertEqual(w['open'], {'time': ['prime', 'late']})   # 熔爐只開夜晚（SITES 16.1／16.6）

    def test_night_market_backer(self):
        s = next(x for x in self.shops if x['id'] == 's_oldport_night_market_f1')
        self.assertEqual(s['backer'], 'rouge')

    def test_maker_direct_has_brand(self):
        """原廠直營只賣自家牌子（M7-small-14）：4 間都有 brand，其他種類的店不寫。"""
        makers = [s for s in self.shops if s['type'] == 'maker_direct']
        self.assertEqual(len(makers), 4)
        by_id = {s['id']: s for s in makers}
        self.assertEqual(by_id['s_sakuramachi_denki_f1']['brand'], 'orihime')
        for sid in ('s_crown_plaza_f6', 's_crown_plaza_f7', 's_crown_plaza_f8'):
            self.assertEqual(by_id[sid]['brand'], ['hizakura', 'starbelle', 'kaleido'], sid)
        for s in self.shops:
            if s['type'] != 'maker_direct':
                self.assertNotIn('brand', s, s['id'])
        places = world_common.load_dict('shop_places')
        for key, b in places['brands'].items():
            blk, fid = key.split('/')
            self.assertIn(fid, self.blocks[blk]['facilities'], key)
            self.assertEqual(self.blocks[blk]['facilities'][fid]['type'], 'maker_direct', key)


class Life(unittest.TestCase):
    def setUp(self):
        _need('job.json', 'residence.json', 'block.json', 'npc.json')
        self.jobs = pack.read_kind(OUT, 'job')[0]
        self.res = pack.read_kind(OUT, 'residence')[0]
        self.blocks = {e['id']: e for e in pack.read_kind(OUT, 'block')[0]}
        self.npcs = {e['id'] for e in pack.read_kind(OUT, 'npc')[0]}

    def test_job_ids_prefix_and_pleasure(self):
        for j in self.jobs:
            self.assertTrue(j['id'].startswith('jb_'))
        self.assertEqual({j['id'] for j in self.jobs if 'pleasure' in j['kinds']},
                         {'jb_peach_night', 'jb_overload_bar', 'jb_hanmu_doll', 'jb_studio7', 'jb_empire_hall'})

    def test_two_stage_jobs(self):
        two = {j['id'] for j in self.jobs if len(j['stages']) == 2}
        self.assertEqual(two, {'jb_hive_haul', 'jb_stitch_assistant', 'jb_denki_repair', 'jb_night_market_dock', 'jb_rose_garage'})

    def test_stage_needs(self):
        for j in self.jobs:
            self.assertNotIn('need', j['stages'][0])
            for i, st in enumerate(j['stages'][1:], 1):
                self.assertEqual(st['need']['hours'], (30, 72)[i - 1], j['id'])
                self.assertEqual(st['mult'], (1.5, 2.5)[i - 1])
                self.assertTrue(('employer' in j) != ('employer_role' in j), j['id'])   # 兩種寫法只寫一個
                self.assertEqual(st['need']['affinity'], (20, 40)[i - 1], j['id'])   # 固定雇主或 employer_role 生成的雇主：20／40
                if len(j['stages']) == 3:
                    self.assertTrue(st.get('adult'), j['id'])

    def test_employers_exist(self):
        for j in self.jobs:
            if 'employer' in j:
                self.assertIn(j['employer'], self.npcs)
        self.assertEqual({j['employer'] for j in self.jobs if 'employer' in j},
                         {'npc_fengfeng', 'npc_monroe', 'npc_chihaya', 'npc_mara', 'npc_lulu', 'npc_maggie'})

    def test_facility_refs(self):
        for j in self.jobs:
            if '/' in j['facility']:
                b, f = j['facility'].split('/')
                self.assertIn(f, self.blocks[b]['facilities'], j['id'])
                self.assertEqual(j['district'], self.blocks[b]['district'])

    def test_days(self):
        d = {j['id']: j.get('days') for j in self.jobs}
        self.assertEqual(d['jb_uso_troupe'], {'weekday': [4, 5]})   # IMP-26B（IMP-30 AU10）：DOWNTIME 4.1a 資料表寫 [4, 5]（週五、六；引擎 0 是週一）
        self.assertEqual(d['jb_graveyard_cheer'], {'weekday': [6]})
        self.assertEqual(d['jb_empire_hall'], {'weekday': [3], 'time': ['late']})

    def test_hanmu_modes_and_studio7_formula(self):
        h = next(j for j in self.jobs if j['id'] == 'jb_hanmu_doll')
        self.assertEqual({k: v['wage'] for k, v in h['modes'].items()}, {'chip': 30, 'awake': 18})
        self.assertIs(h['modes']['chip']['check'], False)
        self.assertEqual(h['modes']['awake']['check'], {'attr': 'charm', 'skill': 'seduce', 'dc': 11})
        s = next(j for j in self.jobs if j['id'] == 'jb_studio7')
        self.assertEqual(s['wage_formula']['base'], 10)
        self.assertNotIn('wage', s)

    def test_residences(self):
        ids = {r['id'] for r in self.res}
        self.assertIn('rs_under_bunker', ids)   # IMP-26B：SITES 月台市的設施列有防空室（AU7），補回
        self.assertEqual({x['id']: x for x in self.res}['rs_under_bunker']['block'], 'b_under_platform_market')
        r = {x['id']: x for x in self.res}
        self.assertTrue(r['rs_hive_tower4']['start'])
        self.assertEqual(r['rs_hive_roof_shack']['requires'], {'kind': 'favor', 'key': 'nora', 'min': 20})
        self.assertIsNone(r['rs_hive_roof_shack']['buy'])
        self.assertEqual(r['rs_glass_shore_villa']['comfort'], 5)
        self.assertEqual(r['rs_rustbelt_garage']['shop_ok'], ['workshop', 'relay'])   # IMP-59（使用者 2026-12-09）
        for x in self.res:
            self.assertIn(x['block'], self.blocks)
            self.assertEqual(self.blocks[x['block']]['district'], x['district'])


class People(unittest.TestCase):
    def setUp(self):
        _need('npc.json', 'fixer.json', 'block.json', 'faction.json')
        self.npcs = pack.read_kind(OUT, 'npc')[0]
        self.fixers = pack.read_kind(OUT, 'fixer')[0]
        self.blocks = pack.read_kind(OUT, 'block')[0]
        self.factions = {e['id'] for e in _j('faction.json')}

    def test_all_adults(self):
        for n in self.npcs:
            if 'age' in n:
                self.assertGreaterEqual(n['age'], 18, n['id'])

    def test_kinds_and_paths(self):
        for n in self.npcs:
            if n.get('kind') == 'runner':   # 流竄 AI 殼與 npc_crow 等（IMP-42）沒有 kind
                self.assertTrue(any(p['slot'] == 'main' for p in n['paths']), n['id'])
            else:
                self.assertNotIn('paths', n, n['id'])
        self.assertEqual(sum(1 for n in self.npcs if n.get('kind') == 'runner'), 24)   # FIX-Q7：原 23；DOC-Q6 把槿從 citizen 改 runner（只有 runner 可以有 paths）

    def test_refs(self):
        bl = {b['id']: b for b in self.blocks}
        for n in self.npcs:
            if 'faction' in n:
                self.assertIn(n['faction'], self.factions, n['id'])
            if 'home' in n:
                self.assertIn(n['home']['block'], bl)
                self.assertEqual(bl[n['home']['block']]['district'], n['home']['district'])

    def test_blanks_are_not_invented(self):
        n = {x['id']: x for x in self.npcs}
        for i in ('npc_rabbit', 'npc_kitsune'):
            self.assertNotIn('gender', n[i])
            self.assertNotIn('age', n[i])
            self.assertNotIn('home', n[i])
        for i in ('npc_peachy_7', 'npc_lenora', 'npc_mio'):
            self.assertNotIn('age', n[i])
        self.assertNotIn('faction', n['npc_lian'])

    def test_fixers(self):
        ids = {n['id'] for n in self.npcs}
        self.assertEqual(len(self.fixers), 8)
        for f in self.fixers:
            self.assertIn(f['npc'], ids)
            self.assertEqual(f['cut'], 0.1)
            self.assertNotIn('min_rep', f)
            self.assertIn('block', f)
        bk = {f['id']: f.get('backer') for f in self.fixers}
        self.assertIsNone(bk['fx_alian'])
        self.assertIsNone(bk['fx_vivian'])
        self.assertEqual(bk['fx_monroe'], 'honey')


# 0cr：sea_fixed.py 在 build_all 的最後補的筆（切片 C 的中間包在它之前合成，不含這幾筆）
SEA_FIXED = {'district': 1, 'block': 17, 'shop': 40, 'shop_type': 7}   # 0cr：網內的區與鯨落；0ct：再多 16 塊網內街區與緋櫻銀行網內分行的 shop；0ct 後續：網內的店 21 間與 5 種網內店的種類（net_shops.py）


class Packs(unittest.TestCase):
    def test_slice_c_pack(self):
        _need('slice-c.pack.json')
        p = pack.read_pack(os.path.join(OUT, 'slice-c.pack.json'))
        self.assertEqual(pack.manifest_problems(p), [])
        want = {k: n - SEA_FIXED.get(k, 0) for k, n in COUNTS.items()}
        self.assertEqual({k: len(v) for k, v in p['content'].items()}, dict(want, npc=COUNTS['npc'] - 1))   # 切片 C 的包在 quests.py 補 npc_xiaochu 之前合成

    def test_merged_pack_has_slice_ab_and_c(self):
        _need('slice-abc-lore.pack.json')
        p = pack.read_pack(os.path.join(OUT, 'slice-abc-lore.pack.json'))
        self.assertEqual(pack.manifest_problems(p), [])
        for k, n in COUNTS.items():
            self.assertEqual(len(p['content'][k]), n - 1 if k == 'npc' else n - SEA_FIXED.get(k, 0), k)   # 同上：不含 npc_xiaochu、sea_fixed 的筆
        for k in ('special_map', 'faction', 'facility_type', 'enemy', 'item', 'transit_line'):
            self.assertIn(k, p['content'])


class Converters(unittest.TestCase):
    """轉換器本身：直接呼叫，結果要和 out/ 的一致（不靠 out/ 有沒有被改過）。"""

    def test_shop_types_from_trade(self):
        doc = world_common.load_doc('TRADE')
        r = world_trade.convert_shop_types(doc)
        self.assertEqual(len(r['entries']), 26)   # v0.1.8 C1：拿掉骨場；fix-long T2-26：多 pawn_shop；0mo：多 part_stall；0f9：多 cash_exchange；0gb：多 convenience_store_cash、pharmacy_cash
        self.assertEqual(r['src']['gun_shop']['doc'], 'docs/systems/TRADE.md')
        self.assertTrue(any(u['class'] == 'skipped' and u['id'] == '診所' for u in r['unresolved']))

    def test_people_skeleton(self):
        r = world_people.convert_npcs()
        self.assertEqual(len(r['entries']), 101)   # FIX-Q7：原 84；DOC-Q6 把 8 人搬進 1.5 表（+8）、新補 9 人（+9）
        n = {e['id']: e for e in r['entries']}
        self.assertEqual(n['npc_xiaomai']['paths'], [{'path': 'fixer', 'slot': 'main', 'tier': 2}, {'path': 'socialite', 'slot': 'sub', 'tier': 1}])
        self.assertEqual(n['npc_lian']['occupation'], '蜂巢的中間人')
        self.assertEqual(n['npc_chihaya']['home'], {'district': 'sakuramachi', 'block': 'b_sakuramachi_senbon'})

    def test_stage_name_cut(self):
        self.assertEqual(world_life._stage_name('夜班領班：管收銀；打烊後留下來的熟客（成人）'), '夜班領班')
        self.assertEqual(world_life._stage_name('甜心食品的「試吃員」；蜂巢的豔名 20'), '甜心食品的「試吃員」')
        self.assertEqual(world_life._stage_name('包廂（成人）'), '包廂')


if __name__ == '__main__':
    unittest.main()
