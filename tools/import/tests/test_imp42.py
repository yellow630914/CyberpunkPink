"""IMP-42：暫定世界有、總包沒有的內容補進總包（dev/work/IMP-42.md）。"""
import json
import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.dirname(HERE)
sys.path.insert(0, TOOLS)

import build_all  # noqa: E402
import events  # noqa: E402
import legacy_copy  # noqa: E402
import npc_shells  # noqa: E402
from lib import pack  # noqa: E402
from lib.ev_where import SCOPES  # noqa: E402


class NpcShells(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.ai, cls.other = npc_shells.rows()
        cls.res = npc_shells.convert()

    def test_ai_table_is_42_rows_hearthside_to_endless(self):
        ids = [r['id'] for r in self.ai]
        self.assertEqual(len(ids), 42)
        self.assertEqual(ids[0], 'npc_hearthside')
        self.assertEqual(ids[-1], 'npc_endless')

    def test_shell_fields(self):
        by = {e['id']: e for e in self.res['entries']}
        h = by['npc_hearthside']
        self.assertEqual(h, {'id': 'npc_hearthside', 'name': '媽咪', 'rogue_ai': True, 'product': 'Hearthside'})
        self.assertEqual(by['npc_endless']['name'], '夜后')
        self.assertNotIn('age', h)
        shells = [e for e in self.res['entries'] if e.get('rogue_ai')]
        self.assertEqual(len(shells), 42)

    def test_crow_and_shirayuri(self):
        by = {e['id']: e for e in self.res['entries']}
        self.assertEqual(by['npc_crow']['name'], '老鴉')
        self.assertEqual(by['npc_shirayuri']['name'], '白百合')
        self.assertNotIn('rogue_ai', by['npc_crow'])
        self.assertEqual(len(self.res['entries']), 44)

    def test_sources(self):
        for e in self.res['entries']:
            s = self.res['src'][e['id']]
            self.assertEqual(s['doc'], 'docs/systems/DATA.md')
            self.assertTrue(s['section'].startswith('DATA 1.1'))
            self.assertGreater(s['line'], 0)

    def test_engine_mapping_ai_to_npc(self):
        """引擎把 ai_<x> 換成 npc_<x> 去找人：總包的每個 rogue_ai 都要有對應的殼。"""
        rogue = [e['id'] for e in json.load(open(os.path.join(TOOLS, 'out', 'rogue_ai.json'), encoding='utf-8'))]
        have = {e['id'] for e in self.res['entries']}
        for r in rogue:
            self.assertIn('npc_' + r[len('ai_'):], have, r)

    def test_merge_is_idempotent_and_keeps_existing(self):
        with tempfile.TemporaryDirectory() as d:
            pack.write_kind(d, 'npc', [{'id': 'npc_lian', 'name': '阿蓮'}, {'id': 'npc_crow', 'name': '舊的'}],
                            {'npc_lian': {'doc': 'x', 'section': 's', 'line': 1}, 'npc_crow': {'doc': 'x', 'section': 's', 'line': 2}}, {'tool': 't'})
            self.assertEqual(npc_shells.main(['--out', d]), 0)
            self.assertEqual(npc_shells.main(['--out', d]), 0)
            got, src = pack.read_kind(d, 'npc')
            ids = [e['id'] for e in got]
            self.assertEqual(len(ids), len(set(ids)))
            self.assertEqual(len(ids), 2 + 43)          # 流竄 AI 42 ＋ npc_shirayuri 1；npc_crow 已有、不動
            self.assertEqual(next(e for e in got if e['id'] == 'npc_crow')['name'], '舊的')
            self.assertEqual(set(i for i in src if i != '_batch'), set(ids))


class ColonyStall(unittest.TestCase):
    def test_scope_in_where(self):
        f = events._scope_in_where
        self.assertEqual(f('`colony_stall`（渡口的攤子，CYBERSPACE 8.6 節；範圍 rogue_ai，改寫自 nt_deep_trader）。', 'net'), 'rogue_ai')
        self.assertEqual(f('`deep_sea`；`where: { face: net }`', 'net'), 'net')
        self.assertEqual(f('`x`（範圍 not_a_scope）', 'net'), 'net')
        self.assertIn('rogue_ai', SCOPES)

    def test_open_text_reference(self):
        events._OPENINGS['nt_x'] = '原文。'
        self.assertEqual(events._open_text('同 `nt_x`。'), '原文。')
        self.assertEqual(events._open_text('同 `nt_missing`。'), '同 `nt_missing`。')
        self.assertEqual(events._open_text('同事來了'), '同事來了')

    def test_entry_in_out(self):
        evs = {e['id']: e for e in json.load(open(os.path.join(TOOLS, 'out', 'event.json'), encoding='utf-8'))}
        e = evs['nt_colony_stall']
        self.assertEqual(e['triggers'], ['colony_stall'])
        self.assertEqual(e['scope'], 'rogue_ai')
        self.assertNotIn('同 `', e['text'])


class Picks(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp()
        out = os.path.join(TOOLS, 'out')
        for kind in legacy_copy.PICKS:
            for suffix in ('.json', '.src.json'):
                shutil.copy(os.path.join(out, kind + suffix), os.path.join(cls.tmp, kind + suffix))
            # 退回「沒有這幾筆」的狀態
            es, src = pack.read_kind(cls.tmp, kind)
            drop = {e['id'] for e in es if str(src.get(e['id'], {}).get('doc', '')).startswith('engine/data/')
                    and any(e['id'].startswith(r) for _, r, _ in legacy_copy.PICKS[kind])}
            es = [e for e in es if e['id'] not in drop]
            src = {k: v for k, v in src.items() if k not in drop and k != '_batch'}
            pack.write_kind(cls.tmp, kind, es, src, {})
        cls.before = {k: len(pack.read_kind(cls.tmp, k)[0]) for k in legacy_copy.PICKS}

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def test_added_counts_and_idempotent(self):
        res = legacy_copy.convert_picks(self.tmp)
        added = {k: v[2] for k, v in res.items()}
        self.assertEqual(sum(1 for i in added['event'] if i.startswith('ev_bw_')), 36)
        self.assertEqual(sum(1 for i in added['event'] if i.startswith('ev_shop_')), 5)
        self.assertEqual(len([i for i in added['enemy'] if i.startswith('en_ev_')]), 12)
        self.assertEqual(added['defeat_event'], ['df_generic'])
        self.assertEqual(len(added['event']), 41)
        self.assertEqual(legacy_copy.main(['--picks', '--out', self.tmp]), 0)
        for k, n in self.before.items():
            self.assertGreater(len(pack.read_kind(self.tmp, k)[0]), n, k)
        res2 = legacy_copy.convert_picks(self.tmp)          # 再跑一次：沒有東西要補
        self.assertEqual({k: v[2] for k, v in res2.items()}, {k: [] for k in legacy_copy.PICKS})

    def test_copy_is_verbatim_and_sourced_provisional(self):
        es, src = pack.read_kind(self.tmp, 'event')
        raw = {e['id']: e for e in json.load(open(os.path.join(legacy_copy.DATA, 'world', 'bodywork_events.json'), encoding='utf-8'))}
        got = {e['id']: e for e in es}
        for i, e in raw.items():
            self.assertEqual(got[i], e, i)
            self.assertIn('暫定', src[i]['section'])
            self.assertEqual(src[i]['doc'], 'engine/data/world/bodywork_events.json')

    def test_existing_untouched(self):
        es, _ = pack.read_kind(self.tmp, 'event')
        cur = {e['id']: e for e in json.load(open(os.path.join(TOOLS, 'out', 'event.json'), encoding='utf-8'))}
        for e in es:
            if e['id'] in cur and not e['id'].startswith(('ev_bw_', 'ev_shop_')):
                self.assertEqual(e, cur[e['id']])

    def test_not_moved(self):
        """map_chute 與 lore_demo_* 不搬（總包以 map_ar_chute 為準；示範夾具留在 engine/data）。"""
        allp = json.load(open(os.path.join(TOOLS, 'out', 'all.pack.json'), encoding='utf-8'))['content']
        self.assertNotIn('map_chute', {e['id'] for e in allp['special_map']})
        self.assertIn('map_ar_chute', {e['id'] for e in allp['special_map']})
        self.assertFalse([e for e in allp['lore_entry'] if e['id'].startswith('lore_demo_')])

    def test_build_all_steps(self):
        steps = [(s, tuple(a)) for s, a in build_all.STEPS]
        self.assertIn(('npc_shells.py', ()), steps)
        self.assertIn(('legacy_copy.py', ('--picks',)), steps)
        self.assertLess(steps.index(('world_people.py', ())), steps.index(('npc_shells.py', ())))
        for s in ('events.py', 'enemies.py', 'defeat.py'):
            self.assertLess(steps.index((s, ())), steps.index(('legacy_copy.py', ('--picks',))))


class InPack(unittest.TestCase):
    def test_enemy_fragment_sources_resolve(self):
        p = json.load(open(os.path.join(TOOLS, 'out', 'all.pack.json'), encoding='utf-8'))['content']
        npcs = {e['id'] for e in p['npc']}
        frag = [e for e in p['enemy'] if e['id'].startswith('en_ev_')]
        self.assertEqual(len(frag), 12)
        for e in frag:
            s = e['fragment'].get('source')
            if s is not None:
                self.assertIn(s, npcs, e['id'])

    def test_df_generic_is_default(self):
        p = json.load(open(os.path.join(TOOLS, 'out', 'all.pack.json'), encoding='utf-8'))['content']
        d = [e for e in p['defeat_event'] if e['id'] == 'df_generic']
        self.assertEqual(len(d), 1)
        self.assertTrue(d[0]['default'])


if __name__ == '__main__':
    unittest.main()
