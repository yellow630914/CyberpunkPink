"""IMP-26B：全量重轉。蠱惑的兩段結構與委託收尾效果（BQ19）、打贏 on_win（GH-8）、雇主（GH-9）、
夜課技能與體位進合成包（IN11）、句尾「。」保留（IM8）、切片 C 的兩項跟進（防空室、勞軍團 weekday）、總包。

規格：dev/work/IMP-26B.md；LURE_EVENTS 開頭「兩段結構」；M7-engine-H 5.3 節；DOWNTIME 4.1a 資料表。
"""
import json
import os
import sys
import tempfile
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import build_all  # noqa: E402
import build_slice_b  # noqa: E402
import events  # noqa: E402
import world_life  # noqa: E402
from lib import pack  # noqa: E402
from lib.ev_cast import parse_cast  # noqa: E402
from lib.ev_clauses import build_rules, parse_clause  # noqa: E402
from lib.ev_names import Names  # noqa: E402

NAMES = Names()
RULES = build_rules(NAMES)
OUT = os.path.join(IMPORT, 'out')
_R = None


def conv():
    global _R
    if _R is None:
        _R = events.convert()
    return _R


def ev(eid):
    return next(e for e in conv()['entries'] if e['id'] == eid)


class TwoStage(unittest.TestCase):
    def test_structure(self):
        e = ev('wa_mommy_dream')
        self.assertNotIn('options', e)
        s1, s2 = (st['options'] for st in e['stages'])
        # 第一段：順著牠沒有檢定與結果、不結束；其餘 ends
        self.assertEqual([o.get('ends') for o in s1], [None, True, True])
        self.assertNotIn('outcomes', s1[0])
        self.assertNotIn('adult_scene', s1[0])
        # 第二段：first、gated、service 各一個，need lure_mode、show_locked false、都帶 lure follow
        self.assertEqual([o['need']['mode'] for o in s2], ['first', 'gated', 'service'])
        for o in s2:
            self.assertEqual(o['need'], {'kind': 'lure_mode', 'ai': 'ai_hearthside', 'mode': o['need']['mode']})
            self.assertIs(o['show_locked'], False)
            self.assertEqual(o['outcomes']['any'][-1], {'kind': 'lure', 'ai': 'ai_hearthside', 'choice': 'follow'})
        self.assertNotIn('adult_scene', s2[0])                       # first：軟色情，沒有 adult_scene
        self.assertEqual(s2[0]['outcomes']['any'][0], {'kind': 'sink', 'amount': 1})   # 「沒有標籤時」的 sink +1
        self.assertEqual(s2[1]['adult_scene']['gate'], 'ai')         # gated：原本的場景
        self.assertEqual(s2[1]['outcomes']['any'][0], {'kind': 'sink', 'amount': 2})   # 原本的結果
        self.assertEqual({k: s2[2]['adult_scene'][k] for k in ('gate', 'role', 'goal')}, {'gate': 'fixed', 'role': 'guest', 'goal': 'please'})

    def test_all_two_stage_events(self):
        n = 0
        for e in conv()['entries']:
            if e['scope'] != 'rogue_ai' or 'stages' not in e:
                continue
            n += 1
            s1, s2 = (st['options'] for st in e['stages'])
            self.assertLessEqual(len(s1), 4, e['id'])
            self.assertLessEqual(len(s2), 4, e['id'])
            modes = [o['need']['mode'] for o in s2]
            self.assertEqual(modes[0], 'first', e['id'])
            self.assertEqual(modes[-1], 'service', e['id'])
            self.assertTrue(set(modes[1:-1]) <= {'gated'}, e['id'])
            self.assertEqual(len([o for o in s1 if not o.get('ends')]), len([o for o in s2 if o['need']['mode'] == 'gated']), e['id'])
        self.assertGreaterEqual(n, 80)

    def test_two_follow_options(self):
        s2 = ev('wa_lounge_net')['stages'][1]['options']
        self.assertEqual([o['need']['mode'] for o in s2], ['first', 'gated', 'gated', 'service'])

    def test_nested_lure_open(self):
        # wa_justice_net 的 lure_open 寫在 any 裡面
        self.assertIn('stages', ev('wa_justice_net'))

    def test_first_mode_has_its_own_text(self):
        # 0md（V-C4-008）：文件每件都在「沒有標籤時」寫了「選項寫「…」」，第一次（軟色情）不再沿用「順著牠」原句，也就沒有 text-reused
        self.assertEqual([u for u in conv()['unresolved'] if u['class'] == 'text-reused'], [])
        for e in conv()['entries']:
            if e['id'].startswith('wa_') and e.get('stages'):
                s1, s2 = e['stages'][0]['options'], e['stages'][1]['options']
                follow = next(o for o in s1 if o['text'].startswith('順著牠'))
                self.assertEqual(s2[0]['need']['mode'], 'first', e['id'])
                self.assertNotEqual(s2[0]['text'], follow['text'], e['id'])
                self.assertNotRegex(s2[0]['text'], '做愛|插入|口交', e['id'])


class CommissionOnDone(unittest.TestCase):
    def test_written_by_default(self):
        # 引擎的 start_commission 已有 on_done（M7-small-5、ADR 0060）：預設就寫進包，unresolved 不再有那四條 engine-gap（IMP-34）
        e = ev('wa_mm_queen_thin')
        sc = [x for o in e['options'] for g in o['outcomes'].values() for x in g if x['kind'] == 'start_commission']
        self.assertTrue(sc and all('on_done' in x for x in sc))
        gaps = {u['id'] for u in conv()['unresolved'] if u['class'] == 'engine-gap'}
        self.assertFalse({'wa_mm_queen_thin', 'wa_mm_queen_registry', 'wa_mm_majesty_scepter', 'wa_mm_ako_persona'} & gaps)
        pend = [u for u in conv()['unresolved'] if u['class'] == 'on-done']
        self.assertEqual([u['id'] for u in pend], ['wa_mm_unfinished_subject'])   # roster_add 沒寫是誰

    def test_written_when_engine_supports(self):
        with mock.patch.object(events, '_engine_has_on_done', return_value=True):
            r = events.convert()
        e = next(x for x in r['entries'] if x['id'] == 'wa_mm_queen_registry')
        sc = [x for o in e['options'] for g in o['outcomes'].values() for x in g if x['kind'] == 'start_commission']
        # 0md（V-C4-033）：簡報的報酬「一件牆外的零件」原本沒寫進 on_done，文件補上寫死的一件
        self.assertEqual(sc[0]['on_done'], [{'kind': 'hostility', 'key': 'suppress', 'amount': -10}, {'kind': 'item', 'id': 'part_standard_neuron_200', 'qty': 1}])


class OnWin(unittest.TestCase):
    def test_plain_win_goes_to_on_win(self):
        r = parse_clause('戰鬥（特攻姬一名精英），打贏：特攻姬敵對值 −10', NAMES, {}, RULES)
        self.assertEqual(r.effects, [{'kind': 'fight', 'faction': 'tokko', 'ranks': ['elite'], 'on_win': [{'kind': 'hostility', 'key': 'tokko', 'amount': -10}]}])

    def test_win_without_fight_is_held(self):
        r = parse_clause('敵對值 −10，打贏：特攻姬敵對值 −10', NAMES, {}, RULES)
        self.assertTrue(any(p['hold'] for p in r.problems))

    def test_no_win_word_unchanged(self):
        r = parse_clause('戰鬥（特攻姬一名精英）', NAMES, {}, RULES)
        self.assertEqual(r.effects, [{'kind': 'fight', 'faction': 'tokko', 'ranks': ['elite']}])


class Employer(unittest.TestCase):
    def test_cast_word(self):
        self.assertEqual(parse_cast('$a 雇主', NAMES).cast, [{'role': 'a', 'trigger': 'employer'}])
        self.assertEqual(parse_cast('$a 雇主（店長）', NAMES).cast, [{'role': 'a', 'trigger': 'employer'}])

    def test_jobs_read_employer_and_days_from_table(self):
        if not os.path.exists(os.path.join(OUT, 'job.json')):
            self.skipTest('還沒跑 world_life.py')
        jobs = {j['id']: j for j in json.load(open(os.path.join(OUT, 'job.json'), encoding='utf-8'))}
        self.assertEqual(jobs['jb_stitch_assistant']['employer'], 'npc_fengfeng')
        self.assertEqual(jobs['jb_rose_garage']['employer'], 'npc_mara')
        self.assertNotIn('employer', jobs['jb_hive_haul'])   # 資料表寫「—」：不寫
        self.assertEqual(jobs['jb_uso_troupe']['days'], {'weekday': [4, 5]})

    def test_table_reader(self):
        t = world_life._data_table(world_life.load_doc('DOWNTIME'))
        self.assertEqual(t['jb_lulu_diner']['employer'], 'npc_lulu')
        self.assertIsNone(t['jb_peach_night']['employer'])
        self.assertEqual(t['jb_empire_hall']['days'], {'weekday': [3], 'time': ['late']})
        self.assertEqual(len(t), 19)

    def test_events_with_employer_cast_on_jobs_without_employer(self):
        """設計書沒寫雇主的工作（資料表 `employer` 是「—」）卻有事件用 `{ trigger: employer }`：記錄下來交文件單（IMP-26B 工單第 4 節）；這裡只守住「資料表沒寫就不寫」。"""
        t = world_life._data_table(world_life.load_doc('DOWNTIME'))
        missing = set()
        for e in conv()['entries']:
            if any(c.get('trigger') == 'employer' for c in e.get('cast', [])):
                j = (e.get('where') or {}).get('job')
                if j and not t[j]['employer']:
                    missing.add(j)
        self.assertEqual(len(missing), 13)
        self.assertTrue(all(t[j]['employer_role'] for j in missing))   # IMP-33：資料表現在寫「角色：X（生成）」


class Im8(unittest.TestCase):
    def test_trailing_period_kept(self):
        """IM8：句尾的「。」照原文保留。IMP-33：commission_events.py 不再自己補「。」（設計書那四行沒有），
        進包的選項文字就是設計書的字，和 events.py 影子轉換的結果一樣（差異是空的）。"""
        d = {k: v.get('diff') for k, v in conv()['skipped'].items() if k.startswith('cm_')}
        self.assertEqual(len(d), 4)
        for k, v in d.items():
            self.assertEqual(v, {}, k)

    def test_option_ending_with_period_is_kept(self):
        item = events.Item(1, 0, None, '讓它拍。')
        o, _p, _n = events._opt(item, NAMES, RULES, {'pronoun_cast': '$a'}, 1)
        self.assertEqual(o['text'], '讓它拍。')


class Im11Pack(unittest.TestCase):
    def test_slice_b_includes_night_skill_and_position(self):
        if not os.path.exists(os.path.join(OUT, 'night_skill.json')):
            self.skipTest('還沒跑 night_skills.py')
        with tempfile.TemporaryDirectory() as d:
            for f in ('night_skill.json', 'night_skill.src.json', 'position.json', 'position.src.json'):
                with open(os.path.join(OUT, f), encoding='utf-8') as a, open(os.path.join(d, f), 'w', encoding='utf-8') as b:
                    b.write(a.read())
            self.assertEqual(build_slice_b.main(['--out', d]), 0)
            p = pack.read_pack(os.path.join(d, 'slice-ab-lore.pack.json'))
            self.assertIn('night_skill', p['content'])
            self.assertIn('position', p['content'])

    def test_position_needs_night_skill(self):
        with tempfile.TemporaryDirectory() as d:
            for f in ('position.json', 'position.src.json'):
                with open(os.path.join(OUT, f), encoding='utf-8') as a, open(os.path.join(d, f), 'w', encoding='utf-8') as b:
                    b.write(a.read())
            build_slice_b.main(['--out', d])
            p = pack.read_pack(os.path.join(d, 'slice-ab-lore.pack.json'))
            self.assertNotIn('position', p['content'])


class AllPack(unittest.TestCase):
    def test_compose(self):
        if not os.path.exists(os.path.join(OUT, 'all.pack.json')):
            self.skipTest('還沒跑 build_all.py')
        with tempfile.TemporaryDirectory() as d:
            for f in os.listdir(OUT):
                if f.endswith('.json') and f != 'all.pack.json':
                    with open(os.path.join(OUT, f), encoding='utf-8') as a, open(os.path.join(d, f), 'w', encoding='utf-8') as b:
                        b.write(a.read())
            counts = build_all.compose(d)
            p = pack.read_pack(os.path.join(d, 'all.pack.json'))
        self.assertEqual(pack.manifest_problems(p), [])
        self.assertEqual({k: len(v) for k, v in p['content'].items()}, counts)
        for k in ('night_skill', 'position', 'event', 'defeat_event', 'job', 'residence', 'item', 'enemy', 'malware', 'tuning', 'lore_entry'):
            self.assertIn(k, p['content'])
        for k, v in p['content'].items():
            ids = [x['id'] for x in v]
            self.assertEqual(len(ids), len(set(ids)), f'{k} 有重複的 id')


if __name__ == '__main__':
    unittest.main()


class TuningFollowUp(unittest.TestCase):
    """M7-tuning-engine 下游 A：dict 的 target、cons 照抄；四筆照驗收測試（engine/tests/features/M7-tuning-engine-import.test.ts）。"""

    def test_target_and_cons(self):
        import tuning
        es = {e['id']: e for e in tuning.convert()['entries']}
        self.assertEqual(es['tn_loyal_dog']['target'], 'person')
        self.assertEqual(es['tn_resonance']['target'], 'ally')
        self.assertEqual(es['tn_spotlight']['cons'][0]['amount'], -2)
        self.assertIn('fame_double', es['tn_spotlight']['flags'])
        self.assertIn('sink_resist', es['tn_ice_queen']['flags'])
        self.assertNotIn('cons', es['tn_ice_queen'])
        self.assertNotIn('target', es['tn_spotlight'])
