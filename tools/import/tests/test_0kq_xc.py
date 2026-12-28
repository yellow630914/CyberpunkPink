"""工單 0kq-X C 組（世界）：
- 檢定括號裡的條件式 DC 讀得出親密度、好感（parse_dc_if 帶 cx）；
- 詞條的四件事件（event_cm）併進總包；ai.note 進包時去掉；
- 敵人招牌行動轉換器 enemy_signature.py 與字典 dict/enemy_signature.json。
"""
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import enemy_loot  # noqa: E402
import enemy_signature  # noqa: E402
import quests  # noqa: E402
from lib import pack  # noqa: E402
from lib.ev_clauses import build_rules  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.q_lang import Cx  # noqa: E402
from lib.q_place import Places  # noqa: E402

NAMES = Names()
NAMES.places = Places(NAMES)
RULES = build_rules(NAMES)
SRC = {'doc': 'docs/content/ENEMY_ROSTER.md', 'section': '測試', 'line': 1}


def cx():
    return Cx(NAMES, RULES, npc=None, prefix='rg_test')


class DcIfWithRelations(unittest.TestCase):
    def test_affinity(self):
        di = quests.parse_dc_if('澪親密度 20 以上時 DC 13', cx())
        self.assertEqual(di, {'requires': {'affinity': {'npc_mio': {'min': 20}}}, 'dc': 13})

    def test_favor(self):
        di = quests.parse_dc_if('蜜糖會好感 20 以上時 DC 13', cx())
        self.assertEqual(di, {'requires': {'favor': {'honey': {'min': 20}}}, 'dc': 13})

    def test_unreadable_part_makes_the_whole_piece_none(self):
        self.assertIsNone(quests.parse_dc_if('她心情好時 DC 13', cx()))

    def test_without_cx_only_flags(self):
        self.assertIsNone(quests.parse_dc_if('澪親密度 20 以上時 DC 13'))
        self.assertEqual(quests.parse_dc_if('有 `a_1` 時 DC 16'), {'requires': {'flags': ['a_1']}, 'dc': 16})

    def test_flags_form_with_cx_is_unchanged(self):
        self.assertEqual(quests.parse_dc_if('有 `a_1` 且 `b_2` 時 DC 14', cx()), {'requires': {'flags': ['a_1', 'b_2']}, 'dc': 14})


class PackLevel(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        p = os.path.join(IMPORT, '..', '..', 'engine', 'packs', 'base', 'pack.json')
        if not os.path.exists(p):
            raise unittest.SkipTest('沒有 engine/packs/base/pack.json')
        with open(p, encoding='utf-8') as f:
            cls.content = json.load(f)['content']

    def dc_if(self, qid: str):
        q = next(q for q in self.content['quest'] if q['id'] == qid)
        found = []

        def walk(o):
            if isinstance(o, dict):
                if 'dc_if' in o:
                    found.append(o['dc_if'])
                for v in o.values():
                    walk(v)
            elif isinstance(o, list):
                for v in o:
                    walk(v)
        walk(q)
        return found

    def test_conditional_dc_made_it_into_the_quests(self):
        self.assertIn([{'requires': {'affinity': {'npc_mio': {'min': 20}}}, 'dc': 13}], self.dc_if('rg_everyone'))
        self.assertIn([{'requires': {'favor': {'honey': {'min': 20}}}, 'dc': 13}], self.dc_if('rg_silk'))
        self.assertIn([{'requires': {'favor': {'nora': {'min': 40}}}, 'dc': 16}], self.dc_if('rg_curio'))
        self.assertIn([{'requires': {'affinity': {'npc_frost': {'min': 40}}}, 'dc': 16}], self.dc_if('rg_queen'))

    def test_faction_line_endings_have_real_effects(self):
        def effects(qid, eid):
            q = next(q for q in self.content['quest'] if q['id'] == qid)
            return next(e for e in q['endings'] if e['id'] == eid)['reward']['effects']
        self.assertIn({'kind': 'hostility', 'key': 'netvigil', 'amount': 20}, effects('rg_queen', 'end_open'))
        eff = effects('fc_honey', 'end_war')
        self.assertTrue(any(e['kind'] == 'district_state' and e.get('state') == 'gang_war' for e in eff), eff)

    def test_no_unlinked_marks_in_c_scope(self):
        for kind in ('quest', 'event', 'commission_modifier', 'district', 'pr_opponent', 'special_map', 'guide', 'city_event', 'enemy'):
            for e in self.content.get(kind, []):
                self.assertNotIn('未生效', json.dumps(e, ensure_ascii=False), (kind, e.get('id')))

    def test_cm_events_in_pack_and_ai_note_gone(self):
        ids = {e['id'] for e in self.content['event']}
        for i in ('cm_party_crowd', 'cm_crowd_shield', 'cm_drunk_target_fit', 'cm_reporter_footage'):
            self.assertIn(i, ids)
        self.assertEqual([e['id'] for e in self.content['enemy'] if 'note' in (e.get('ai') or {})], [])


def boss(eid: str, *sigs) -> dict:
    return {'id': eid, 'name': eid, 'rank': 'boss', 'kind': 'human', 'signature': [dict(s) for s in sigs]}


def fake_out(tmp: str, enemies: list[dict]) -> None:
    pack.write_kind(tmp, 'enemy', enemies, {e['id']: SRC for e in enemies}, {'tool': 'test'})
    ab = [{'id': 'sk_x', 'name': 'x', 'text': 'x。', 'path': 'p', 'category': 'meat', 'tier': 1, 'layer': 'signature', 'kind': 'passive', 'cap': 1, 'xp': 20, 'cells': 1}]
    pack.write_kind(tmp, 'ability', ab, {a['id']: SRC for a in ab}, {'tool': 'test'})


GUARD = {'name': '侍立', 'text': '相鄰的友軍被攻擊時，那一擊的命中 −2。反應，花 1 點行動點。份量 3 格（含反應多給的 1 格）。'}
DICE = {'name': '一閃', 'text': '一次近戰攻擊，命中 +1，傷害多一顆骰。花 2 點行動點。份量 3 格。'}
OTHER = {'name': '追獵', 'text': '她每回合第一次瞄準不花行動點。被動。份量 2 格。'}


class Converter(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = enemy_signature.load_dict()

    def test_dict_shape(self):
        names = set()
        for f in self.d['families']:
            self.assertRegex(f['prefix'], r'^ab_sig_[a-z0-9_]+$')
            self.assertNotIn(f['name'], names)
            names.add(f['name'])
            self.assertTrue(f['texts'])
            self.assertIn(f['ability']['kind'], ('active', 'reaction'))
            self.assertTrue(f['ability'].get('meat') or f['ability'].get('net'), f['name'])
        texts = [t for f in self.d['families'] for t in f['texts']]
        self.assertEqual(len(texts), len(set(texts)))

    def test_converts_by_exact_text_and_shares_the_ability(self):
        with tempfile.TemporaryDirectory() as tmp:
            fake_out(tmp, [boss('en_a', GUARD, OTHER), boss('en_nm_a_1', GUARD), boss('en_b', DICE)])
            r = enemy_signature.convert(tmp)
            by = {e['id']: e for e in r['enemies']}
            gid = by['en_a']['signature'][0]
            self.assertTrue(gid.startswith('ab_sig_guard_adj_a'))
            self.assertEqual(by['en_nm_a_1']['signature'], [gid])
            self.assertEqual(by['en_a']['signature'][1], OTHER)   # 沒收的原樣留
            self.assertTrue(by['en_b']['signature'][0].startswith('ab_sig_dice_hit1_'))
            ab = {a['id']: a for a in r['ability']}
            g = ab[gid]
            self.assertEqual((g['name'], g['text'], g['enemy'], g['kind'], g['cells']), (GUARD['name'], GUARD['text'], True, 'reaction', 3))
            self.assertEqual(g['meat']['react'], {'hit': -2})
            self.assertEqual(g['meat']['trigger'], {'on': 'attacked', 'who': 'adjacent'})
            d = ab[by['en_b']['signature'][0]]
            self.assertEqual(d['meat']['do'][0], {'op': 'attack', 'hit': 1, 'dice': 1, 'label': '一閃'})
            self.assertEqual(d['use'], {'ap': 2})
            self.assertEqual(d['ai'], {'score': 3})
            self.assertEqual(len(r['made']), 2)

    def test_rerun_is_stable_and_net_enemy_keeps_text(self):
        with tempfile.TemporaryDirectory() as tmp:
            fake_out(tmp, [boss('en_a', DICE)])
            r1 = enemy_signature.convert(tmp)
            pack.write_kind(tmp, 'enemy', r1['enemies'], r1['enemy_src'], {'tool': 'test'})
            pack.write_kind(tmp, 'ability', r1['ability'], r1['ability_src'], {'tool': 'test'})
            r2 = enemy_signature.convert(tmp)
            self.assertEqual(r1['enemies'], r2['enemies'])
            self.assertEqual([a['id'] for a in r1['ability']], [a['id'] for a in r2['ability']])
        net = dict(boss('en_lace', DICE), kind='lace')
        with tempfile.TemporaryDirectory() as tmp:
            fake_out(tmp, [net])
            r = enemy_signature.convert(tmp)
            self.assertEqual(r['enemies'][0]['signature'], [DICE])
            self.assertEqual(len(r['unresolved']), 1)

    def test_link_in_roster_text_is_ignored_when_matching(self):
        linked = {'name': '一閃', 'text': DICE['text'].replace('份量', '（[COMBAT_SYSTEM](../systems/COMBAT_SYSTEM.md) 9.2 節）份量')}
        with tempfile.TemporaryDirectory() as tmp:
            fake_out(tmp, [boss('en_a', linked)])
            r = enemy_signature.convert(tmp)
            self.assertTrue(r['enemies'][0]['signature'][0].startswith('ab_sig_dice_hit1_'))


class LootConverter(unittest.TestCase):
    def test_converts_known_texts_and_drops_defaults_keeps_the_rest(self):
        with tempfile.TemporaryDirectory() as tmp:
            en = [{'id': 'en_a', 'name': 'a', 'rank': 'minion', 'loot': [{'text': '預設'}, {'text': '蜜腺的抑制劑'}, {'text': '槍管（星旗）'}, {'chance': 0.1, 'sediment': 'x'}]},
                  {'id': 'en_b', 'name': 'b', 'rank': 'minion', 'loot': [{'text': '照預設'}]}]
            pack.write_kind(tmp, 'enemy', en, {e['id']: SRC for e in en}, {'tool': 'test'})
            r = enemy_loot.convert(tmp)
            by = {e['id']: e for e in r['enemies']}
            self.assertEqual(by['en_a']['loot'], [{'item': 'it_suppressant', 'chance': 0.5}, {'text': '槍管（星旗）'}, {'chance': 0.1, 'sediment': 'x'}])
            self.assertEqual(by['en_b']['loot'], [])
            self.assertEqual((r['stat']['converted'], r['stat']['dropped']), (1, 2))

    def test_dict_items_are_real_items_in_the_pack(self):
        p = os.path.join(IMPORT, '..', '..', 'engine', 'packs', 'base', 'pack.json')
        if not os.path.exists(p):
            self.skipTest('沒有正式包')
        with open(p, encoding='utf-8') as f:
            items = {i['id'] for i in json.load(f)['content']['item']}
        for c in enemy_loot.load_dict()['convert']:
            self.assertIn(c['loot']['item'], items)

    def test_boss_gets_one_sure_drop(self):
        boss = {'en_b': {'item': 'part_x', 'chance': 1, 'top': True}, 'en_n': {'item': 'part_y', 'chance': 1, 'top': True}, 'en_has': {'item': 'part_z', 'chance': 1}}
        en = [{'id': 'en_b', 'loot': [{'text': '槍管'}, {'item': 'it_a', 'chance': 0.5}]}, {'id': 'en_n', 'base': 'en_b'},
              {'id': 'en_has', 'loot': [{'item': 'it_c', 'chance': 1}]}]
        self.assertEqual(enemy_loot.add_boss_loot(en, boss), 2)
        self.assertEqual(en[0]['loot'], [boss['en_b'], {'text': '槍管'}, {'item': 'it_a', 'chance': 0.5}])
        self.assertEqual(en[1]['loot'], [boss['en_n'], {'item': 'it_a', 'chance': 0.5}])
        self.assertEqual(en[2]['loot'], [{'item': 'it_c', 'chance': 1}])
        # 重跑不會重複
        self.assertEqual(enemy_loot.add_boss_loot(en, boss), 0)

    def test_every_boss_in_the_pack_has_a_sure_drop(self):
        p = os.path.join(IMPORT, '..', '..', 'engine', 'packs', 'base', 'pack.json')
        if not os.path.exists(p):
            self.skipTest('沒有正式包')
        with open(p, encoding='utf-8') as f:
            en = {e['id']: e for e in json.load(f)['content']['enemy']}

        def field(e, key):
            return e[key] if key in e else field(en[e['base']], key) if 'base' in e else None
        bare = [i for i, e in en.items() if field(e, 'rank') == 'boss' and not any(enemy_loot.sure(l) for l in field(e, 'loot') or [])]
        # 柊（一對一的決鬥）：贏了由任務給她的刃，不走掉落
        self.assertEqual(bare, ['en_nm_pth_gunner_2'])


if __name__ == '__main__':
    unittest.main()
