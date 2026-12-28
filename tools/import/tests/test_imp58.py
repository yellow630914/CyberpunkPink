"""IMP-58（待修清單 0m）：正式世界的固定 NPC 出沒表與生成 NPC 的規則。

只讀 engine/packs/base/pack.json（build_all.py 的產物）與 docs/world/NPCS.md 第 14 節，不重跑轉換器。
- 每位固定 NPC（網內的、只在委託裡登場的除外）至少一筆出沒；
- 出沒指到的街區與設施標記在包裡（街區的 facilities、地圖的格子），區和街區對得上；
- 網內的人與時段（14.3）沒有出沒；
- npc_gen 每區一筆、有出沒範本、範本的街區與設施在包裡、名字池都在包裡；
- 出沒表的來源：npc.src 有 14.2；每一列來源欄是「行程」「在哪」「暫定」。
dev/work/IMP-58.md。
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')
OUT = os.path.join(ROOT, 'tools', 'import', 'out')

import world_haunts  # noqa: E402
from world_common import load_doc  # noqa: E402

SEGMENTS = {'dawn', 'morning', 'noon', 'afternoon', 'prime', 'late'}
MAIN_BLOCKS = {  # 每區一塊主要街區（和 engine/tests/long/formal-npcs.test.ts 同一份）
    'hive': 'b_hive_atrium', 'kabuki42': 'b_kabuki42_mid_north', 'sakuramachi': 'b_sakuramachi_senbon', 'crown': 'b_crown_plaza',
    'oldport': 'b_oldport_pier', 'glass_shore': 'b_glass_shore_club_street', 'rustbelt': 'b_rustbelt_rose_station', 'under': 'b_under_platform_market',
}
DAY = {'dawn', 'morning', 'noon', 'afternoon'}
_PACK = None
_DOC = None


def pack():
    global _PACK
    if _PACK is None:
        with open(PACK, encoding='utf-8') as f:
            _PACK = json.load(f)['content']
    return _PACK


def doc():
    global _DOC
    if _DOC is None:
        _DOC = load_doc('NPCS')
    return _DOC


def maps_of(c):
    return {m['id']: m for m in c['special_map']}


def blocks_of(c):
    return {b['id']: b for b in c['block']}


def haunt_problems(h, blocks, maps):
    out = []
    b = blocks.get(h.get('block'))
    if h.get('block') is None:
        return ['沒有 block']
    if b is None:
        return [f"街區 {h['block']} 不在包裡"]
    if 'district' in h and h['district'] != b['district']:
        out.append(f"{h['block']} 屬於 {b['district']}，出沒寫 {h['district']}")
    if h.get('facility') is not None:
        out += world_haunts.place_problems(h['block'], h['facility'], blocks, maps)
    t = h.get('time')
    if not t or not set(t) <= SEGMENTS:
        out.append(f'時段 {t}')
    for d in h.get('weekday', []):
        if not (isinstance(d, int) and 0 <= d <= 6):
            out.append(f'星期 {d}')
    if 'weight' in h and not h['weight'] > 0:
        out.append(f"權重 {h['weight']}")
    return out


# 0mg（V-C9 009～012）：這四人只在任務裡出現，開局不該就在城裡，出沒列拿掉了
QUEST_ONLY_PEOPLE = {'npc_headmaid', 'npc_rui', 'npc_xiaochu', 'npc_mukuge'}


class FixedNpcHaunts(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        c = pack()
        cls.npcs = {n['id']: n for n in c['npc']}
        cls.blocks = blocks_of(c)
        cls.maps = maps_of(c)
        cls.offnet = world_haunts.parse_offnet(doc())
        cls.fixed = world_haunts.parse_fixed(doc())

    def exempt(self):
        """網內的（14.3 寫「全」）、流竄 AI 的殼、沒有 kind 的（只在委託裡登場的老鴉與白百合）。"""
        full = {r['npc'] for r in self.offnet if set(r['time']) == SEGMENTS}
        return full | {i for i, n in self.npcs.items() if n.get('rogue_ai') or 'kind' not in n}

    def test_exempt_are_the_expected(self):
        ex = self.exempt()
        self.assertEqual({i for i in ex if not self.npcs[i].get('rogue_ai')}, {'npc_crow', 'npc_shirayuri'})   # v0.1.7 F9：澪晚上在巨型螢幕廣場，有出沒表了；v0.1.7 F4：蕾諾拉黃金時段、深夜在機房入口
        self.assertEqual(sum(1 for i in ex if self.npcs[i].get('rogue_ai')), 42)

    def test_every_fixed_npc_has_a_haunt(self):
        ex = self.exempt()
        missing = {i for i, n in self.npcs.items() if i not in ex and not n.get('haunts')}
        self.assertEqual(missing, QUEST_ONLY_PEOPLE)
        self.assertEqual(sum(1 for i, n in self.npcs.items() if n.get('haunts')), 98)   # v0.1.7 F9：+澪
        for i in ex:
            self.assertFalse(self.npcs[i].get('haunts'), i)

    def test_haunts_point_into_the_pack(self):
        bad = []
        n = 0
        for i, npc in self.npcs.items():
            for k, h in enumerate(npc.get('haunts', [])):
                n += 1
                for p in haunt_problems(h, self.blocks, self.maps):
                    bad.append(f'{i}[{k}]：{p}')
        self.assertGreater(n, 250)
        self.assertEqual(bad, [])

    def test_rows_are_all_in_the_pack(self):
        """14.2 每一列都進了包（沒有默默消失的列）。"""
        n = sum(len(x.get('haunts', [])) for x in self.npcs.values())
        self.assertEqual(n, len(self.fixed))
        for r in self.fixed:
            self.assertIn(r['npc'], self.npcs, f"14.2 第 {r['line']} 行：{r['npc']} 不在包裡")
            self.assertIn(r['source'], ('行程', '在哪', '暫定'), f"14.2 第 {r['line']} 行來源")
            self.assertTrue(r['note'], f"14.2 第 {r['line']} 行沒有說明")

    def test_offnet_times_have_no_haunt(self):
        """14.3：網內的時段，那個人沒有出沒（時段完全沒有重疊）。"""
        for r in self.offnet:
            for h in self.npcs[r['npc']].get('haunts', []):
                self.assertFalse(set(h['time']) & set(r['time']), f"{r['npc']} 在 14.3 寫「{r['reason']}」，卻有出沒 {h}")

    def test_first_haunt_decides_home_when_missing(self):
        """沒有 home 的人（引擎用第一筆出沒的區當住處）：第一筆在合理的區。"""
        no_home = {i for i, n in self.npcs.items() if n.get('haunts') and not n.get('home')}
        self.assertEqual(no_home, {'npc_rabbit', 'npc_kitsune', 'npc_xiaoling', 'npc_mio'})
        want = {'npc_rabbit': 'kabuki42', 'npc_kitsune': 'oldport', 'npc_xiaoling': 'hive', 'npc_mio': 'sakuramachi'}
        for i in no_home:
            self.assertEqual(self.npcs[i]['haunts'][0]['district'], want[i], i)

    def test_source_is_recorded(self):
        with open(os.path.join(OUT, 'npc.src.json'), encoding='utf-8') as f:
            src = json.load(f)
        for i, n in self.npcs.items():
            if n.get('haunts'):
                self.assertIn('14.2', src[i]['section'], i)

    def test_stats(self):
        """行程 → 出沒、暫定預設的人數（回報用，寫死好讓文件改了要同步改）。"""
        by = {}
        for r in self.fixed:
            by.setdefault(r['npc'], set()).add(r['source'])
        temp = sorted(i for i, s in by.items() if s == {'暫定'})
        mixed = sorted(i for i, s in by.items() if '暫定' in s and len(s) > 1)
        where = sorted(i for i, s in by.items() if s == {'在哪'})
        self.assertEqual(len(by), 98)
        self.assertEqual(len(temp), 19)
        self.assertEqual(mixed, ['npc_arashi'])
        self.assertEqual(where, ['npc_kitsune', 'npc_mio', 'npc_rabbit'])


class BuildSteps(unittest.TestCase):
    def test_order(self):
        import build_all
        steps = [s for s, _ in build_all.STEPS]
        self.assertLess(steps.index('world_geo.py'), steps.index('world_people.py'))
        self.assertLess(steps.index('world_geo.py'), steps.index('world_npc_gen.py'))
        self.assertLess(steps.index('quests.py'), steps.index('world_haunts_late.py'))


class GenRules(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        c = pack()
        cls.c = c
        cls.blocks = blocks_of(c)
        cls.maps = maps_of(c)
        cls.gen = {g['district']: g for g in c['npc_gen']}

    def test_every_district_has_one_rule(self):
        # 網內的區（district.net，0cr）沒有生成規則：引擎沒有那一區的 npc_gen 就不排名單；網內街上的人照 SITES 13 的「人」欄另寫（0cr 第二批）
        ds = {d['id'] for d in self.c['district'] if d.get('net') is not True}
        self.assertEqual(set(self.gen), ds)
        self.assertEqual(len(self.c['npc_gen']), len(ds))

    def test_rule_has_people_and_names(self):
        pools = {p['id'] for p in self.c['name_pool']}
        for d, g in self.gen.items():
            self.assertGreater(g['citizens'] + g['runners'], 0, d)
            self.assertTrue(g['occupations'] and g['factions'], d)
            for n in g['names']:
                self.assertIn(n if isinstance(n, str) else n[0], pools, d)

    def test_templates_point_into_the_pack(self):
        for d, g in self.gen.items():
            self.assertTrue(g.get('haunts'), d)
            for k, h in enumerate(g['haunts']):
                self.assertNotIn('district', h, d)
                self.assertEqual(self.blocks[h['block']]['district'], d, f'{d}[{k}]')
                self.assertEqual(haunt_problems(h, self.blocks, self.maps), [], f'{d}[{k}]')
                for kd in h.get('kind', []):
                    self.assertIn(kd, ('citizen', 'runner', 'staff'), d)

    def test_every_district_has_a_daytime_template_on_its_main_block(self):
        for d, g in self.gen.items():
            on_main = [h for h in g['haunts'] if h['block'] == MAIN_BLOCKS[d] and set(h['time']) & DAY and 'kind' not in h]
            self.assertTrue(on_main, f'{d} 的主要街區 {MAIN_BLOCKS[d]} 白天沒有範本')

    def test_every_template_kind_has_enough_templates(self):
        """生成的人從範本裡挑 haunt_count 筆：街坊與行者各自可挑的範本至少 2 筆。"""
        for d, g in self.gen.items():
            for kind in ('citizen', 'runner'):
                usable = [h for h in g['haunts'] if 'kind' not in h or kind in h['kind']]
                self.assertGreaterEqual(len(usable), 2, f'{d} {kind}')
            # 白天（清晨～下午）至少有一筆可挑，才不會整區的人都只在夜裡
            self.assertTrue([h for h in g['haunts'] if set(h['time']) & DAY], d)

    def test_name_pool_unchanged(self):
        self.assertEqual(len(self.c['name_pool']), 10)

    def test_source(self):
        with open(os.path.join(OUT, 'npc_gen.src.json'), encoding='utf-8') as f:
            src = json.load(f)
        src = {k: v for k, v in src.items() if not k.startswith('_')}
        self.assertEqual(sorted(src), sorted(g['id'] for g in self.c['npc_gen']))
        for s in src.values():
            self.assertIn('14.6', s['section'])


class MainBlocksHavePeople(unittest.TestCase):
    def test_static(self):
        """靜態：每區的主要街區，固定 NPC 的出沒表或生成範本在白天（清晨～下午）有人可放。"""
        c = pack()
        for d, b in MAIN_BLOCKS.items():
            fixed = [h for n in c['npc'] for h in n.get('haunts', []) if h['block'] == b and set(h['time']) & DAY]
            tmpl = [h for g in c['npc_gen'] if g['district'] == d for h in g.get('haunts', []) if h['block'] == b and set(h['time']) & DAY]
            self.assertTrue(fixed or tmpl, f'{d} 的 {b} 白天沒有人可放')


if __name__ == '__main__':
    unittest.main()
