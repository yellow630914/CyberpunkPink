# 不變式 3193、3196（dev/work/0ct-followup.md 第三節）。
"""0ct 後續 1：網內的店的貨（net_shops.py；SITES 13.9 節）。"""
from __future__ import annotations

import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import net_shops  # noqa: E402
import sea_fixed  # noqa: E402
import world_common  # noqa: E402
from lib import pack, schema  # noqa: E402

OUT = os.path.join(IMPORT, 'out')
ROOT = world_common.ROOT

# SITES 13.9 節「沒有做的店」與限定款、不賣的 SKIN：ITEMS 11.8 的「哪裡拿」寫的地方沒有這一類店（或事件、獎品、不賣）。賣不到的就是這幾件
UNSOLD = {
    'skin_default_avatar', 'skin_gray_work', 'skin_dome_stage_outfit', 'skin_ace_pilot',
    'skin_squire', 'skin_drownwatch_standard', 'skin_beads_night',
    'skin_nomad_sandstorm', 'skin_scarlet_night_festival_yukata',
    'skin_swimsuit_paradise_island',
}


def _bytes(path):
    with open(path, 'rb') as f:
        return f.read()


def C(id_, cls, brand, grade, legal, price=100, series=None):
    return {'id': id_, 'class': cls, 'brand': brand, 'grade': grade, 'legal': legal, 'price': price, **({'series': series} if series else {})}


class Select(unittest.TestCase):
    cs = [
        C('cs_a_1', 'weapon', 'nightingale', 1, 'register', series='cs_a'),
        C('cs_a_2', 'weapon', 'nightingale', 2, 'permit', series='cs_a'),
        C('cs_a_3', 'weapon', 'nightingale', 3, 'banned', series='cs_a'),
        C('cs_b_1', 'tool', 'doujin', 1, 'free', series='cs_b'),
        C('cs_maze_x', 'weapon', 'nightingale', 1, 'free', 0, series='cs_maze_x'),
        {'id': 'cs_nop_5', 'class': 'weapon', 'brand': 'generic', 'grade': 5, 'legal': 'banned', 'series': 'cs_nop'},
        C('cs_c_4', 'body', 'sanctum', 4, 'permit', series='cs_c'),
    ]

    def test_selectors(self):
        sel = net_shops.select
        self.assertEqual(sel(self.cs, [{'brand': ['nightingale'], 'class': ['weapon'], 'grade_max': 2}]), ['cs_a_1', 'cs_a_2'])
        self.assertEqual(sel(self.cs, [{'brand': ['nightingale']}, {'series': ['cs_b']}]), ['cs_a_1', 'cs_a_2', 'cs_a_3', 'cs_b_1'])
        self.assertEqual(sel(self.cs, [{'class': ['weapon'], 'legal': ['banned'], 'grade_min': 3}]), ['cs_a_3'])
        self.assertEqual(sel(self.cs, [{'class': ['weapon'], 'not_legal': ['banned']}]), ['cs_a_1', 'cs_a_2'])
        self.assertEqual(sel(self.cs, [{'brand': ['sanctum']}]), ['cs_c_4'])

    def test_no_competition_copies_and_no_unpriced(self):
        every = net_shops.select(self.cs, [{'class': ['weapon', 'tool', 'body']}])
        self.assertNotIn('cs_maze_x', every)
        self.assertNotIn('cs_nop_5', every)


class Build(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        r = sea_fixed.convert()
        cls.types, cls.shops, cls.ssrc, cls.tsrc, cls.un = net_shops.build(ROOT, OUT, r['block'])
        cls.by = {s['id']: s for s in cls.shops}
        cls.cs = {c['id']: c for c in pack.read_kind(OUT, 'construct')[0]}
        cls.sk = {c['id']: c for c in pack.read_kind(OUT, 'skin')[0]}
        cls.src = net_shops.skin_sources(ROOT)
        cls.spec = world_common.load_dict('net_shops')

    def test_no_unresolved(self):
        self.assertEqual(self.un, [])

    def test_dict_and_doc_agree(self):
        doc_shops, doc_types, _ = net_shops._doc_rows(ROOT)
        self.assertEqual(set(doc_shops), {s['id'] for s in self.spec['shops']})
        self.assertEqual(set(doc_types), {t['id'] for t in self.spec['types']})
        self.assertEqual(len(self.shops), 39)   # 0ct 後續 21 間＋0ij-B：白石門的商店 1＋0ij-A：條件店 3、員工福利社 13、貞網局的許可申請窗口 1
        for sid, s in self.ssrc.items():
            self.assertTrue(s['doc'].startswith('docs/') and s['line'] > 0, sid)

    def test_every_entry_passes_schema(self):
        st, tt = schema.load_schema('shop'), schema.load_schema('shop_type')
        for s in self.shops:
            self.assertEqual(schema.check_entry(st, s), [], s['id'])
            self.assertEqual(s['district'], 'inner_sea')
            self.assertNotIn('launder', s)
        for t in self.types:
            self.assertEqual(schema.check_entry(tt, t), [], t['id'])
            self.assertEqual(t['catalog'], [])

    def test_skins_follow_the_where_column(self):
        for s in self.spec['shops']:
            for sk in self.by[s['id']].get('fixed_skins', []):
                self.assertIn(self.src[sk], s['skin_sources'], (s['id'], sk))
                self.assertIsInstance(self.sk[sk]['price'], (int, float))

    def test_sold_and_unsold_skins(self):
        sold = {sk for s in self.shops for sk in s.get('fixed_skins', [])}
        sold |= {sk for s in self.shops for sk in s.get('showcase', {}).get('limited', [])}   # 皮店的限定款（0ij 換櫥窗）
        self.assertEqual(set(self.sk) - sold, UNSOLD)

    def test_adult_goods_only_in_the_night_window(self):
        day, night = self.by['s_avenue_channel_f3'], self.by['s_avenue_channel_f3_night']
        self.assertTrue(all(not self.sk[x]['adult'] for x in day['fixed_skins']))
        self.assertTrue(all(self.sk[x]['adult'] for x in night['fixed_skins']))
        self.assertNotIn('open', day)
        self.assertEqual(night['open'], {'time': ['prime', 'late']})
        every = {k for k, v in self.src.items() if v == '四十二番街的網內分店'}
        self.assertEqual(set(day['fixed_skins']) | set(night['fixed_skins']), every)
        self.assertEqual(self.by['s_avenue_shops_f4_night']['open'], {'time': ['late']})
        self.assertEqual(self.by['s_isle_stage_f2']['open'], {'time': ['late']})

    def test_public_shops_sell_nothing_banned(self):
        zone = {'b_reef_whalefall': 'reef', 'b_reef_doujin': 'reef'}
        for s in self.shops:
            for cid in s.get('fixed_constructs', []):
                self.assertNotIn(cid[:8], ('cs_maze_',))
                if zone.get(s['block']) != 'reef':
                    self.assertNotEqual(self.cs[cid]['legal'], 'banned', (s['id'], cid))

    def test_where_each_brand_is_sold(self):
        # SITES 13.7 節：聖堂的貨只在牆語者；備品庫不賣聖堂、同人與駭入程式；老攤只賣違禁的；手寫構裝攤是同人的全部
        for cid in self.by['s_avenue_shops_f2']['fixed_constructs']:
            self.assertNotIn(self.cs[cid]['brand'], ('sanctum', 'doujin'), cid)
            self.assertNotEqual(self.cs[cid]['class'], 'hack', cid)
        for s in self.shops:
            for cid in s.get('fixed_constructs', []):
                if self.cs[cid]['brand'] == 'sanctum':
                    self.assertEqual(s['id'], 's_reef_doujin_f3')
        self.assertTrue(all(self.cs[c]['legal'] == 'banned' for c in self.by['s_reef_whalefall_f2']['fixed_constructs']))
        self.assertEqual({self.cs[c]['brand'] for c in self.by['s_reef_doujin_f5']['fixed_constructs']}, {'doujin'})
        doujin = {c for c, e in self.cs.items() if e['brand'] == 'doujin' and not c.startswith('cs_maze_')}
        self.assertEqual(set(self.by['s_reef_doujin_f5']['fixed_constructs']), doujin)
        self.assertEqual({self.cs[c]['series'] for c in self.by['s_atoll_kaleido_f3']['fixed_constructs']}, {'cs_mirror_image'})
        self.assertEqual(max(self.cs[c]['grade'] for c in self.by['s_atoll_kaleido_f3']['fixed_constructs']), 2)

    def test_0ij_conditional_shops(self):
        # 條件店（0ij）：冠冕區接待處、黑泉後堂、特攻姬聚會場、員工福利社 9 間（其中 4 間有自家構裝的另一間）
        def keys(sid):
            r = self.by[sid]['requires']
            return [(c['kind'], c['key']) for c in (r if isinstance(r, list) else [r])]
        self.assertEqual(keys('s_atoll_hizakura_f3'), [('favor', 'hizakura'), ('flag', 'site:tower:invited')])
        self.assertEqual(self.by['s_atoll_hizakura_f3']['requires'][0]['min'], 20)
        self.assertEqual(keys('s_avenue_channel_f6'), [('favor', 'blackspring')])
        self.assertEqual(self.by['s_avenue_channel_f6']['requires'][0]['min'], 10)
        self.assertEqual(keys('s_reef_doujin_f7'), [('favor', 'tokko')])
        self.assertEqual(self.by['s_reef_doujin_f7']['open'], {'weekday': [5]})
        corps = ['hizakura', 'starbelle', 'kunlun', 'nectar', 'nightingale', 'kaleido', 'eden', 'blackspring', 'netvigil']
        for c in corps:
            sid = f's_atoll_{c}_f4'
            self.assertEqual(self.by[sid]['block'], f'b_atoll_{c}')
            self.assertEqual(set(self.by[sid]['fixed_skins']), {'skin_gray_three_piece_suit', 'skin_gray_skirt_suit'})
            self.assertEqual(len(self.by[sid]['requires']), 1)
            self.assertEqual(self.by[sid]['requires'], [{'kind': 'favor', 'key': c, 'min': 20}])   # 0iv：企業好感 20（不做員工證）
        own = {'kunlun': 'orihime', 'nightingale': 'nightingale', 'kaleido': 'kaleido', 'blackspring': 'blackspring'}
        for c, brand in own.items():
            s = self.by[f's_atoll_{c}_f4_c']
            self.assertEqual(s['type'], 'net_shop_staff')
            self.assertEqual({self.cs[x]['brand'] for x in s['fixed_constructs']}, {brand})
            self.assertLessEqual(max(self.cs[x]['grade'] for x in s['fixed_constructs']), 2)
            self.assertEqual(s['requires'], self.by[f's_atoll_{c}_f4']['requires'])
        self.assertEqual({t['id']: t['shop_mult'] for t in self.types}['net_shop_staff'], 0.8)
        for sid, e in self.by.items():   # 條件只有 requires 與 open 兩處；別的店不帶
            if 'requires' in e:
                self.assertTrue(sid.endswith(('_f3', '_f4', '_f4_c', '_f6', '_f7')), sid)

    def test_0ij_perks_and_permits(self):
        # 店內的機制（0ij）與許可的檢查：資料只掛在 SITES 13.3～13.6 寫了的那幾間
        self.assertEqual(self.by['s_avenue_channel_f4']['reserve_dc'], 13)
        self.assertEqual(self.by['s_reef_doujin_f4']['order_days'], 3)
        self.assertIs(self.by['s_atoll_nightingale_f3']['warranty'], True)
        self.assertEqual(self.by['s_reef_whalefall_f2']['bug_die'], 6)
        sc = self.by['s_avenue_shops_f1']['showcase']
        self.assertEqual(sc['days'], 3)
        self.assertEqual(set(sc['limited']), {'skin_sakura_blizzard_collab', 'skin_sakura_casual_corner_collab'})
        self.assertFalse(set(sc['limited']) & set(self.by['s_avenue_shops_f1']['fixed_skins']))
        for key in ('reserve_dc', 'order_days', 'warranty', 'bug_die', 'showcase'):
            self.assertEqual(sorted(sid for sid, e in self.by.items() if key in e).__len__(), 1, key)
        t = {x['id']: x for x in self.types}
        self.assertEqual({k for k, v in t.items() if v.get('scan_permit')}, {'net_shop', 'net_shop_orihime', 'net_shop_staff'})
        self.assertEqual(self.by['s_atoll_netvigil_f2']['fixed'], ['it_net_permit'])
        self.assertEqual(self.by['s_atoll_netvigil_f2']['type'], 'net_office')

    def test_prices_multipliers(self):
        mult = {t['id']: t['shop_mult'] for t in self.types}
        self.assertEqual((mult['net_shop'], mult['net_shop_orihime'], mult['net_reef_stall_d'], mult['net_reef_black']), (1, 0.9, 0.9, 1.3))
        self.assertEqual(self.by['s_avenue_shops_f3_orihime']['type'], 'net_shop_orihime')
        self.assertEqual(self.by['s_atoll_kunlun_f3']['type'], 'net_shop')   # SITES 13.6：前台的織女構裝不打九折
        self.assertEqual(self.by['s_reef_whalefall_f2']['type'], 'net_reef_black')


class Written(unittest.TestCase):
    """sea_fixed.write 寫進 out/：重跑一樣、shop 與 shop_type 都在、出處有行號。"""

    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp()
        cls.out = os.path.join(cls.tmp, 'out')
        shutil.copytree(OUT, cls.out, ignore=shutil.ignore_patterns('*.pack.json'))
        assert sea_fixed.main(['--out', cls.out]) == 0
        cls.first = {n: _bytes(os.path.join(cls.out, n)) for n in ('shop.json', 'shop.src.json', 'shop_type.json', 'shop_type.src.json')}
        assert sea_fixed.main(['--out', cls.out]) == 0

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, True)

    def test_rerun_same(self):
        for n, b in self.first.items():
            self.assertEqual(_bytes(os.path.join(self.out, n)), b, n)

    def test_written(self):
        shops, src = pack.read_kind(self.out, 'shop')
        net = [s for s in shops if s['district'] == 'inner_sea']
        self.assertEqual(len(net), 40)   # 緋櫻銀行網內分行 + 39
        self.assertTrue(all(src[s['id']]['line'] > 0 for s in net))
        types = {t['id'] for t in pack.read_kind(self.out, 'shop_type')[0]}
        self.assertTrue({'net_shop', 'net_shop_orihime', 'net_reef_stall', 'net_reef_stall_d', 'net_reef_black'} <= types)


if __name__ == '__main__':
    unittest.main()
