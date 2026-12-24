"""IMP-47：QUESTS 的新寫法（DOC-Q2 的 R1～R14）進轉換器。

規格：docs/content/QUESTS.md（結局、戰鬥點、各線的開頭與條件）、DATA 14.4～14.6、dev/work/DOC-Q2.md、DOC-Q3.md、M7-small-15.md。
IMP-46 問題 5：df_police_cell 立 `df:detained`，ex_kajiwara 的開頭讀任一旗標。
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import quests  # noqa: E402
from lib.ev_clauses import build_rules  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.q_lang import Cx, parse_check, parse_outcome, parse_requires  # noqa: E402

NAMES = Names()
RULES = build_rules(NAMES)


def _cx(npc=None, line='pth_x'):
    c = Cx(NAMES, RULES, npc=npc, prefix=line)
    c.line_id = line
    return c


class Base(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = quests.convert()
        cls.q = {e['id']: e for e in cls.r['entries']}
        cls.u = cls.r['unresolved']


class TestConditions(unittest.TestCase):
    def test_popularity(self):
        req, ps = parse_requires('人氣 20 以上', _cx())
        self.assertEqual(ps, [])
        self.assertEqual(req['popularity'], {'key': 'pc', 'min': 20})

    def test_city_event(self):
        req, ps = parse_requires('城市大事「緋夜祭」正在發生', _cx())
        self.assertEqual(ps, [])
        self.assertEqual(req['all'], [{'kind': 'flag', 'key': 'city_event:scarlet_night'}])

    def test_city_event_unknown_is_dict_miss(self):
        _, ps = parse_requires('城市大事「不存在的節」正在發生', _cx())
        self.assertTrue(any(p['class'] == 'dict-miss' and p['hold'] for p in ps))

    def test_flood_is_city_event_or_district_state(self):
        # 0cs-1C：大事「淹水」是 city_event flood；「或地下層的雨季事件」仍讀區域狀態
        req, ps = parse_requires('城市的大事「淹水」或地下層的雨季事件', _cx())
        self.assertEqual(req['all'], [{'kind': 'any', 'of': [{'kind': 'city_event', 'event': 'flood'}, {'kind': 'district_state', 'state': 'flood'}]}])
        self.assertEqual(ps, [])

    def test_city_event_names_of_life_8_2_1(self):
        # 0cs-1C：LIFE 8.2.1 的名字都查得到旗標
        for name, eid in (('新年參拜', 'new_year'), ('沙暴', 'sandstorm'), ('假面夜', 'masquerade'), ('理事會年會', 'council')):
            req, ps = parse_requires(f'城市大事「{name}」正在發生', _cx())
            self.assertEqual(req['all'], [{'kind': 'flag', 'key': 'city_event:' + eid}], name)
            self.assertEqual(ps, [], name)

    def test_bare_at_home_is_a_condition(self):
        req, ps = parse_requires('`at_home`', _cx())
        self.assertEqual(ps, [])
        self.assertIs(req.get('at_home'), True)
        self.assertNotIn('flags', req)

    def test_flag_first_or_group(self):
        req, ps = parse_requires('`fc_x_done` 或 黑泉好感 40 以上', _cx())
        self.assertEqual(ps, [])
        self.assertEqual(req['all'][0]['kind'], 'any')

    def test_any_flag_list(self):
        req, ps = parse_requires('`any [ flag fc_police_end_dirty, flag df:detained ]`（說明）', _cx())
        self.assertEqual(ps, [])
        self.assertEqual(req['all'][0]['of'], [{'kind': 'flag', 'key': 'story:fc_police_end_dirty'}, {'kind': 'flag', 'key': 'df:detained'}])


class TestOutcomes(unittest.TestCase):
    def test_in_party_becomes_extra(self):
        out, ps, _ = parse_outcome('喬在隊上時：喬親密度 +3', _cx())
        self.assertEqual(ps, [])
        self.assertEqual(out['_extra'], [{'requires': {'allies': ['npc_jo']}, 'effects': [{'kind': 'affinity', 'key': 'npc_jo', 'amount': 3}]}])

    def test_zero_affinity_is_narrative_gap(self):
        out, ps, _ = parse_outcome('伊萊莎親密度歸零', _cx())
        self.assertIn('歸零', out['text'])
        self.assertTrue(all(not p['hold'] for p in ps))
        self.assertTrue(any(p['class'] == 'engine-gap' for p in ps))

    def test_teammate_loyalty_approx(self):
        out, ps, _ = parse_outcome('隊友忠誠 −5', _cx(npc='npc_penny'))
        self.assertEqual(out['effects'], [{'kind': 'loyalty', 'key': 'npc_penny', 'amount': -5}])
        self.assertTrue(any(p['class'] == 'approx' for p in ps))

    def test_counter_with_tick(self):
        out, ps, _ = parse_outcome('計數器 `wall` +1', _cx())
        self.assertEqual(ps, [])
        self.assertEqual(out['counters'], {'wall': 1})

    def test_unreadable_effect_is_narrative_not_hold(self):
        _, ps, _ = parse_outcome('天使急救的到場時間快一級', _cx())
        self.assertTrue(ps and all(not p['hold'] for p in ps))

    def test_company_favor_uses_pc_corp(self):
        out, ps, _ = parse_outcome('前公司的好感 +3', _cx())
        self.assertEqual(ps, [])
        self.assertEqual(out['effects'], [{'kind': 'favor', 'key': '$pc.corp', 'amount': 3}])

    def test_closed_form_pc_tokens_pass_through(self):
        out, ps, _ = parse_outcome('`hostility { key: $pc.corp, amount: 5 }`', _cx())
        self.assertEqual((ps, out['effects']), ([], [{'kind': 'hostility', 'key': '$pc.corp', 'amount': 5}]))
        out, ps, _ = parse_outcome('第一個中間人的親密度 +5', _cx())
        self.assertEqual(out['effects'], [{'kind': 'affinity', 'key': '$pc.fixer_npc', 'amount': 5}])

    def test_fixer_affinity_uses_pc_fixer_npc(self):
        out, ps, _ = parse_outcome('出身中間人的親密度 +5', _cx())
        self.assertEqual(out['effects'], [{'kind': 'affinity', 'key': '$pc.fixer_npc', 'amount': 5}])

    def test_credibility(self):
        out, ps, _ = parse_outcome('公信力 −10', _cx())
        self.assertEqual(out['effects'], [{'kind': 'credibility', 'key': '_', 'amount': -10}])

    def test_dispatch_check_is_approx(self):
        ck, ps = parse_check('派工 DC 12（`allies: true`）', _cx())
        self.assertEqual(ck, {'attr': 'charm', 'skill': 'negotiate', 'dc': 12})
        self.assertTrue(ps and ps[0]['class'] == 'approx' and not ps[0]['hold'])


class TestLines(Base):
    def test_more_than_half_of_quests_lines_in(self):
        self.assertGreater(len(self.r['entries']), 66)
        self.assertGreaterEqual(sum(1 for i in self.q if i.split('_', 1)[0] in ('org', 'pth', 'fx', 'cp', 'ntr', 'oth')), 40)

    def test_every_quest_line_has_a_complete(self):
        for e in self.r['entries']:
            has = any((x.get('complete') for n in e['nodes'] for x in [n.get('success') or {}, n.get('fail') or {}] + [(o.get('success') or {}) for o in n.get('options', [])] + [(o.get('fail') or {}) for o in n.get('options', [])] + (n.get('extra') or [])) )
            has = has or any(n.get('variants') for n in e['nodes'])   # 0dp-4：傳奇終幕的版本走完以結局結算（DATA 14.9）
            self.assertTrue(has, e['id'])

    def test_endings_have_complete_ids(self):
        e = self.q['org_nomad']
        self.assertEqual([x['id'] for x in e['endings']], ['done'])
        self.assertIn('"complete": "done"', json.dumps(e['nodes'], ensure_ascii=False))

    def test_combat_node(self):
        n = next(n for n in self.q['org_nomad']['nodes'] if n['id'] == '3a')
        self.assertEqual(n['kind'], 'combat')
        self.assertEqual(n['combat']['foes'][0], {'en': 'en_nora_hound', 'n': 2})
        self.assertTrue(n['combat']['defeat'].startswith('df_'))

    def test_commission_node_is_commission(self):
        # IMP-49：委託副本改成 commission 點，引用手寫的 commission 內容，success 的旗標照舊
        n = next(n for n in self.q['pth_gunner']['nodes'] if n['id'] == '6')
        self.assertEqual(n['kind'], 'commission')
        self.assertTrue(n['commission'])
        self.assertIn('pth_gunner_escort', n['success']['set_flags'])

    def test_party_extra_on_node(self):
        n = self.q['pth_gunner']['nodes'][0]
        self.assertEqual(n['extra'][0]['requires'], {'allies': ['npc_jo']})

    def test_kajiwara_reads_either_flag(self):
        s = self.q['ex_kajiwara']['start']
        self.assertEqual([c['key'] for c in s['requires']['all'][0]['of']], ['story:fc_police_end_dirty', 'df:detained'])

    def test_npc_start_reads_paren_name(self):
        for lid in ('fc_rose', 'fc_bare', 'fc_banquet'):
            if lid in self.q:   # 還沒整理到新寫法的線可能還在 hold
                self.assertTrue(self.q[lid]['start'].get('npc'), lid)

    def test_no_complete_dead_flag_blocks(self):
        # 結局旗標只在副本內文才立：不擋（approx），不再是 node-shape hold
        bad = [p for p in self.u if p['hold'] and p['class'] == 'node-shape' and '沒有任何一個選項或任務點立它' in p['reason'] and p['id'] in self.q]
        self.assertEqual(bad, [])

    def test_sanitized_effects(self):
        for e in self.r['entries']:
            for n in e['nodes']:
                for br in ('success', 'fail'):
                    for x in (n.get(br) or {}).get('effects', []):
                        self.assertNotEqual(x.get('kind'), 'fight', e['id'])
                        if x.get('kind') == 'mech_grant':
                            self.assertTrue(x.get('pilot'), e['id'])


class TestStartsAndLater(Base):
    def test_fc_starts_read(self):
        self.assertEqual(self.q['fc_nectar']['start']['kind'], 'block')   # 鏽帶沒有牆報板（r53 甲 1）
        self.assertTrue(self.q['fc_nectar']['start']['text'])
        self.assertEqual(self.q['fc_eden']['start']['kind'], 'block')
        self.assertNotIn('where', self.q['fc_eden']['start'])
        self.assertEqual(self.q['fc_blackspring']['start']['kind'], 'block')

    def test_later_effect(self):
        c = _cx(line='cp_yuzu')
        out, ps, _ = parse_outcome('設 `a_b`；`later { npc: npc_yuzu, after_hours: 1440, flags: [cp_yuzu_taken], requires: { flags_none: [x_y] } }`', c)
        self.assertEqual(ps, [])
        self.assertEqual(out['later'], {'npc': 'npc_yuzu', 'after_hours': 1440, 'flags': {'cp_yuzu_taken': True}, 'requires': {'flags_none': ['x_y']}})

    def test_item_b2_in_dict(self):
        self.assertTrue(NAMES.item('B2 的培養紀錄'))


class TestDefeatDetained(unittest.TestCase):
    def test_df_police_cell_sets_flag(self):
        p = os.path.join(IMPORT, 'out', 'defeat_event.json')
        if not os.path.exists(p):
            self.skipTest('還沒跑 defeat.py')
        d = {e['id']: e for e in json.load(open(p, encoding='utf-8'))}
        self.assertIn('df:detained', json.dumps(d['df_police_cell'], ensure_ascii=False))


if __name__ == '__main__':
    unittest.main()
