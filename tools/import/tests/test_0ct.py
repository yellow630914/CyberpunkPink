"""0ct：內海的第二批（tools/import/sea_fixed.py；dev/work/0ct-sea-batch2.md、dev/adr/0115）。

convert() 只讀設計書（SITES 13.8、16.1，LAYOUTS 49，COMMISSION_MAPS 34～38，CYBERSPACE 8.2、8.6，ITEMS 11.1，規則包的 maze_rule），不靠 out/；
write() 的檢查在 out/ 的複本上跑（沒有 out/ 時略過）。
"""
import json
import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
sys.path.insert(0, IMPORT)

import sea_fixed  # noqa: E402
import world_common  # noqa: E402
from lib import pack  # noqa: E402

OUT = os.path.join(IMPORT, 'out')

NET_BLOCKS = ['b_avenue_port', 'b_avenue_shops', 'b_avenue_channel', 'b_isle_pier', 'b_isle_stage', 'b_isle_venues', 'b_reef_whalefall', 'b_reef_doujin'] + \
    [f'b_atoll_{f}' for f in ('hizakura', 'starbelle', 'nectar', 'kaleido', 'nightingale', 'eden', 'kunlun', 'blackspring', 'netvigil')]
# NPCS 8.3 節：每一軸的居民（CYBERSPACE 8.6 節「群落的資料」；SPEC-0cl 決定 5、6、9）
RESIDENTS = {
    'relation': {'hearthside', 'mentor', 'cling', 'rival', 'unison', 'oath', 'tether', 'threshold', 'comply', 'abstain', 'signet'},
    'sense': {'spotlight', 'murmur', 'dose', 'roam', 'fanworks', 'treat', 'reach'},
    'body': {'curio', 'wildcard', 'fluid', 'contour', 'unit', 'servo'},
    'look': {'triage', 'zenith', 'absolve', 'homemaker', 'encore', 'lounge', 'outlaw', 'avatar', 'paladin', 'purify', 'sentinel', 'veteran', 'atelier'},
}
MIDDLEMEN = {'sovereign', 'lens', 'morph', 'persona', 'endless'}
DOORS = {'relation': 'welcome', 'sense': 'bath', 'body': 'specimen', 'look': 'parade'}
KIT = ['cs_maze_starter_pistol', 'cs_maze_heat_shroud', 'cs_maze_light_blade', 'cs_maze_probe']


def _bytes(path):
    with open(path, 'rb') as f:
        return f.read()


class Convert(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = sea_fixed.convert()
        cls.blocks = {b['id']: b for b in cls.r['block']}
        cls.sites = {s['id']: s for s in cls.r['net_site']}

    def test_no_unresolved(self):
        self.assertEqual(self.r['unresolved'], [])

    def test_district_lists_all_net_blocks(self):
        [d] = self.r['district']
        self.assertEqual(d['blocks'], NET_BLOCKS)
        self.assertEqual(sorted(self.blocks), sorted(NET_BLOCKS))
        for b in self.blocks.values():
            self.assertEqual(b['district'], 'inner_sea', b['id'])
            self.assertEqual(b['map'], 'map_' + b['id'], b['id'])
            self.assertTrue(b['look'], b['id'])

    def test_atoll_front_desks_carry_their_faction(self):
        # 0ct 後續 3：SITES 13.8 節最後一欄 → block.faction（前台才有；id 的後半就是那家企業）
        for bid, b in self.blocks.items():
            if b.get('net_zone') == 'atoll':
                self.assertEqual(b['faction'], bid.replace('b_atoll_', ''), bid)
            else:
                self.assertNotIn('faction', b, bid)

    def test_exits_stay_in_the_net_and_pair_up(self):
        for b in self.blocks.values():
            for eid, x in (b.get('exits') or {}).items():
                self.assertIn(x['to'], self.blocks, (b['id'], eid))
                self.assertEqual(self.blocks[x['to']]['exits'][x['arrive']], {'to': b['id'], 'arrive': eid}, (b['id'], eid))
        # 入港廣場：往商店街與九個前台的接駁船；鯨落與同人伺服器之間的暗道
        self.assertEqual(len(self.blocks['b_avenue_port']['exits']), 10)
        self.assertEqual(self.blocks['b_reef_doujin']['exits'], {'E2': {'to': 'b_reef_whalefall', 'arrive': 'E2'}})

    def test_facility_types(self):
        kinds = {f['type'] for b in self.blocks.values() for f in b['facilities'].values()}
        self.assertEqual(kinds, {'landmark', 'notice_board', 'cash_exchange', 'skin_shop', 'construct_store', 'clam_stall'})
        port = self.blocks['b_avenue_port']['facilities']
        self.assertEqual(port['F1']['type'], 'notice_board')
        self.assertEqual(port['F3'], {'type': 'cash_exchange', 'name': '緋櫻銀行網內分行'})
        self.assertEqual(self.blocks['b_avenue_shops']['facilities']['F1']['type'], 'skin_shop')
        self.assertEqual(self.r['facility']['skin_shop']['avatar'][0], True)

    def test_block_sites(self):
        blocks = [s for s in self.r['net_site'] if s['kind'] == 'block']
        self.assertEqual(sorted(s['block'] for s in blocks), sorted(NET_BLOCKS))
        for s in blocks:
            self.assertEqual(s['marker'], 'E1', s['id'])
            self.assertEqual(s['id'], 'ns_' + s['block'][2:], s['id'])
            self.assertTrue(s['desc'], s['id'])
        self.assertEqual(self.sites['ns_reef_whalefall']['need'], 'deck')
        self.assertEqual(self.sites['ns_reef_doujin']['need'], 'rental')
        self.assertTrue(all(self.sites[f'ns_{b[2:]}']['need'] == 'any' for b in NET_BLOCKS if b.startswith('b_atoll_')))

    def test_axis_colonies(self):
        for axis, people in RESIDENTS.items():
            s = self.sites[f'ns_colony_{axis}']
            self.assertEqual((s['kind'], s['need'], s['setup']), ('netrun', 'any', {'region': 'deep', 'grade': 4}), axis)
            self.assertEqual(s['when'], {'kind': 'flag', 'key': 'colony_by_deep_only'}, axis)
            c = s['colony']
            self.assertEqual((c['axis'], c['map']), (axis, f'map_colony_{axis}'))
            self.assertEqual({x['rogue'] for x in c['residents']}, {f'ai_{p}' for p in people}, axis)
            self.assertEqual([d['zone'] for d in c['doors']], [DOORS[axis]], axis)
            cells = [x['cell'] for x in c['residents']] + [d['cell'] for d in c['doors']]
            self.assertEqual(len(cells), len(set(cells)), axis)   # 一扇門一格

    def test_deep_colony(self):
        s = self.sites['ns_colony_abyss']
        c = s['colony']
        self.assertIs(c['deep'], True)
        self.assertNotIn('axis', c)
        self.assertNotIn('doors', c)   # 無燈海不通永晝園
        self.assertEqual({x['rogue'] for x in c['residents']}, {f'ai_{p}' for p in MIDDLEMEN})
        self.assertEqual(c['map'], 'map_colony_abyss')

    def test_maze_rule_copies_rules_pack(self):
        [rule] = self.r['maze_rule']
        with open(os.path.join(ROOT, sea_fixed.RULES_MAZE), encoding='utf-8') as f:
            base = next(e for e in json.load(f) if e['id'] == 'default')
        got = json.loads(json.dumps(rule))
        for k in ('rookie', 'open'):
            self.assertEqual(got['brackets'][k].pop('kit'), KIT, k)
            self.assertIs(got['brackets'][k].pop('lend'), True, k)
            base['brackets'][k].pop('kit', None)
            base['brackets'][k].pop('lend', None)
        self.assertNotIn('lend', got['brackets']['unlimited'])
        self.assertEqual(got, base)   # 其餘欄位和規則包一字不差（規則表同 id 整筆取代）

    def test_construct_copies(self):
        self.assertEqual([(c['id'], c['from']) for c in self.r['construct_copy']], [
            ('cs_maze_starter_pistol', 'cs_starter_pistol_1'), ('cs_maze_heat_shroud', 'cs_heat_shroud_1'),
            ('cs_maze_light_blade', 'cs_light_blade_1'), ('cs_maze_probe', 'cs_probe_1')])
        self.assertTrue(all('比賽版' in c['name'] for c in self.r['construct_copy']))


@unittest.skipUnless(all(os.path.exists(os.path.join(OUT, f'{k}.json')) for k in ('district', 'block', 'net_site', 'facility_type', 'construct', 'shop', 'rogue_ai')), '還沒跑 build_all')
class Write(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        d = tempfile.mkdtemp()
        cls.tmp = d
        cls.out = os.path.join(d, 'out')
        shutil.copytree(OUT, cls.out, ignore=shutil.ignore_patterns('*.pack.json'))
        names = ('block.json', 'net_site.json', 'construct.json', 'construct.src.json', 'maze_rule.json', 'shop.json', 'shop.src.json', 'shop_type.json', 'shop_type.src.json', 'facility_type.json')
        cls.snap = []
        for _ in range(2):
            assert sea_fixed.main(['--out', cls.out]) == 0
            cls.snap.append({n: _bytes(os.path.join(cls.out, n)) for n in names})

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, True)

    def test_rerun_same(self):
        self.assertEqual(self.snap[0], self.snap[1])

    def test_construct_copies_written(self):
        cs = {c['id']: c for c in pack.read_kind(self.out, 'construct')[0]}
        for cid, frm in (('cs_maze_starter_pistol', 'cs_starter_pistol_1'), ('cs_maze_probe', 'cs_probe_1')):
            c, base = dict(cs[cid]), dict(cs[frm])
            self.assertEqual((c['legal'], c['price'], c['series']), ('free', 0, cid))
            for k in ('id', 'name', 'legal', 'price', 'series'):
                c.pop(k, None)
                base.pop(k, None)
            self.assertEqual(c, base, cid)   # 其餘照那一件的 I 級

    def test_net_shop_and_open(self):
        net = {x['id'] for x in world_common.load_dict('net_shops')['shops']}   # 0ct 後續：網內的店的貨（net_shops.py）另有 test_net_shops.py
        shops = [s for s in pack.read_kind(self.out, 'shop')[0] if s['district'] == 'inner_sea' and s['id'] not in net]
        self.assertEqual(shops, [{'id': 's_avenue_port_f3', 'type': 'cash_exchange', 'name': '緋櫻銀行網內分行', 'district': 'inner_sea', 'block': 'b_avenue_port', 'facility': 'F3', 'launder': 'avenue_bank'}])   # 0ik④：兌換窗口（exchange 據點，不算洗錢）
        bs = {b['id']: b for b in pack.read_kind(self.out, 'block')[0]}
        self.assertEqual(bs['b_avenue_port']['facilities']['F3']['open'], {})   # 網內的店不打烊（cash_exchange 的種類有營業時間）
        self.assertNotIn('open', bs['b_avenue_port']['facilities']['F1'])

    def test_residents_are_rogue_ais(self):
        ais = {e['id'] for e in pack.read_kind(self.out, 'rogue_ai')[0]}
        sites = pack.read_kind(self.out, 'net_site')[0]
        for s in sites:
            for x in (s.get('colony') or {}).get('residents', []):
                self.assertIn(x['rogue'], ais, s['id'])

    def test_skin_shop_avatar(self):
        ft = {x['id']: x for x in pack.read_kind(self.out, 'facility_type')[0]}
        self.assertIs(ft['skin_shop']['avatar'], True)
        self.assertEqual(ft['skin_shop'].get('functions', []), [])


if __name__ == '__main__':
    unittest.main()
