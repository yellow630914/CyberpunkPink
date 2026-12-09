"""IMP-60：正式包的生命軌跡（docs/content/LIFEPATH.md → lifepath_entry）。

只讀 engine/packs/base/pack.json（build_all.py 的產物）與 tools/import/out；轉換器的規則用暫存的假文件測。
dev/work/IMP-60.md。
"""
import json
import os
import re
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..'))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')
OUT = os.path.join(ROOT, 'tools', 'import', 'out')

import lifepath  # noqa: E402
from lib import md  # noqa: E402

TABLES = ['family', 'incident', 'friend', 'enemy', 'ex', 'want', 'sex']
ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under']
PARTNER_TAGS = {'female_partner', 'male_partner', 'femboy_partner', 'trans_partner', 'futa_partner'}
# CHARACTER 5.5 節：只有這幾種結果；sex_record、bridge 只有性經歷，tendency、axis 只有性經歷與潛在性癖
RESULT_KEYS = {'effects', 'npc', 'hostility', 'goal', 'tendency', 'axis', 'sex_record', 'bridge'}
ONLY_SEX = {'sex_record', 'bridge', 'tendency', 'axis'}

_PACK = None


def pack():
    global _PACK
    if _PACK is None:
        with open(PACK, encoding='utf-8') as f:
            _PACK = json.load(f)['content']
    return _PACK


def ids(kind):
    return {e['id'] for e in pack()[kind]}


class Entries(unittest.TestCase):
    def test_seven_tables_each_four_to_six(self):
        rows = pack()['lifepath_entry']
        for t in TABLES:
            n = sum(1 for e in rows if e['table'] == t)
            self.assertGreaterEqual(n, 4, t)
            self.assertLessEqual(n, 6, t)
        self.assertEqual({e['table'] for e in rows}, set(TABLES))   # 潛在性癖不是表（CHARACTER 第 3 節）

    def test_ids_unique_and_prefixed(self):
        rows = pack()['lifepath_entry']
        self.assertEqual(len({e['id'] for e in rows}), len(rows))
        for e in rows:
            self.assertTrue(e['id'].startswith('lp_'), e['id'])

    def test_every_entry_has_all_seven_origin_texts(self):
        origins = ids('origin')
        self.assertEqual(origins, set(ORIGINS))
        for e in pack()['lifepath_entry']:
            self.assertEqual(set(e['texts']), origins, e['id'])
            for o, t in e['texts'].items():
                self.assertTrue(t.strip(), f'{e["id"]}/{o}')
            self.assertTrue(e['text'].strip())

    def test_source_for_every_entry(self):
        with open(os.path.join(OUT, 'lifepath_entry.src.json'), encoding='utf-8') as f:
            src = json.load(f)
        for e in pack()['lifepath_entry']:
            self.assertEqual(src[e['id']]['doc'], 'docs/content/LIFEPATH.md')
            self.assertTrue(src[e['id']]['section'])
            self.assertGreater(src[e['id']]['line'], 0)

    def test_nothing_unresolved(self):
        with open(os.path.join(OUT, 'lifepath_entry.unresolved.json'), encoding='utf-8') as f:
            r = json.load(f)
        self.assertEqual(r['unresolved'], [])
        self.assertEqual(r['rejected'], {})


class References(unittest.TestCase):
    def test_all_id_references_exist(self):
        factions, perks, origins = ids('faction'), ids('perk'), ids('origin')
        for e in pack()['lifepath_entry']:
            r = e['result']
            self.assertLessEqual(set(r), RESULT_KEYS, e['id'])
            npc = r.get('npc')
            if npc:
                f = npc.get('faction_from')
                self.assertTrue(f is None or f == 'origin' or f in factions, f'{e["id"]} faction_from {f}')
            for fx in r.get('effects', []):
                kind = fx['kind']
                if kind in ('hostility', 'favor'):
                    self.assertIn(fx['key'], factions, e['id'])
                if kind == 'debt':
                    self.assertIn(fx['to'], factions, e['id'])
                if kind == 'perk':
                    self.assertIn(fx['id'], perks, e['id'])
            for o in e.get('origins', []):
                self.assertIn(o, origins, e['id'])

    def test_enemy_hostility_has_a_faction(self):
        # 敵對值是那位人物所屬勢力的：寫了 hostility 就要有固定的勢力（出身給好感的勢力不會是仇人）
        for e in pack()['lifepath_entry']:
            npc = e['result'].get('npc')
            if npc and (npc.get('hostility') or e['result'].get('hostility')):
                self.assertNotIn(npc.get('faction_from', 'none'), ('none', 'origin'), e['id'])

    def test_result_keys_by_table(self):
        for e in pack()['lifepath_entry']:
            if e['table'] != 'sex':
                self.assertFalse(set(e['result']) & ONLY_SEX, e['id'])

    def test_npc_roles_match_table(self):
        role = {'family': 'family', 'friend': 'friend', 'enemy': 'enemy', 'ex': 'ex'}
        for e in pack()['lifepath_entry']:
            npc = e['result'].get('npc')
            if npc:
                self.assertEqual(npc['role'], role.get(e['table']), e['id'])

    def test_goal_ids_are_lowercase(self):
        for e in pack()['lifepath_entry']:
            g = e['result'].get('goal')
            if g:
                self.assertRegex(g, r'^[a-z0-9_]+$')

    def test_tags_are_known_content_filters(self):
        for e in pack()['lifepath_entry']:
            for t in e.get('tags', []):
                self.assertIn(t, PARTNER_TAGS | {'ntr', 'contract', 'public', 'restraint', 'intimate_body', 'pc_unwilling', 'target_unwilling', 'puppet_amnesia', 'contract_dom', 'blacktape'}, e['id'])
            if e['table'] != 'sex':
                self.assertNotIn('tags', e, e['id'])

    def test_sex_table_never_empties_when_partner_tags_are_off(self):
        sex = [e for e in pack()['lifepath_entry'] if e['table'] == 'sex']
        open_ = [e for e in sex if not (set(e.get('tags', [])) & PARTNER_TAGS)]
        self.assertGreaterEqual(len(open_), 4)


class Content(unittest.TestCase):
    def test_no_minors_pregnancy_or_gore(self):
        # 所有人物都是成年人；不寫血腥、懷孕（CHARACTER 第 3 節、LEWD_SYSTEM 第 9 節）。只查寫進包的文字。
        bad = re.compile(r'未成年|少女|幼|孩童|小孩|學生|懷孕|孕|血|屍|斷肢|內臟')
        for e in pack()['lifepath_entry']:
            for t in [e['text'], e['name']] + list(e['texts'].values()):
                self.assertIsNone(bad.search(t), f'{e["id"]}：{t}')

    def test_sex_record_numbers_follow_the_demo_samples(self):
        by = {e['id']: e['result'] for e in pack()['lifepath_entry']}
        self.assertEqual(by['lp_sex_none']['sex_record'], {'times': 0, 'partners': 0, 'service_times': 0})
        self.assertEqual(by['lp_sex_few']['sex_record'], {'times': 3, 'partners': 1, 'service_times': 0})
        self.assertEqual(by['lp_sex_normal']['sex_record'], {'times': 12, 'partners': 4, 'service_times': 0})
        self.assertEqual(by['lp_sex_rich']['sex_record'], {'times': 40, 'partners': 14, 'service_times': 20})

    def test_numbers_quoted_from_character_5_5(self):
        by = {e['id']: e['result'] for e in pack()['lifepath_entry']}
        debt = by['lp_inc_debt']['effects'][0]
        self.assertEqual((debt['kind'], debt['amount']), ('debt', 2000))                 # 欠某個中間人 C$2,000
        self.assertEqual(by['lp_inc_bridge']['effects'], [{'kind': 'sink_floor', 'amount': 5}])   # 沉溺的下限 +5
        self.assertEqual(by['lp_inc_fired']['effects'][0]['amount'], 15)                 # 敵對值 +15
        self.assertEqual(by['lp_inc_fall']['effects'][0]['amount'], 15)


class Converter(unittest.TestCase):
    """轉換器的規則：用暫存的假文件與假的 out/。"""

    HEAD = '| id | 名稱 | 預設的說法 | 結果 | 標籤 | 變成什麼 |\n|---|---|---|---|---|---|\n'
    ORIG = '| id | 蜂巢 | 企業 |\n|---|---|---|\n'

    def run_doc(self, result, factions=('police',), perks=('fl_a',), **kw):
        text = self.doc(result, **kw)
        with tempfile.TemporaryDirectory() as d:
            for name, rows in (('origin', [{'id': 'hive', 'name': '蜂巢'}, {'id': 'corp', 'name': '企業'}]),
                               ('faction', [{'id': f} for f in factions]), ('perk', [{'id': p} for p in perks])):
                with open(os.path.join(d, name + '.json'), 'w', encoding='utf-8') as f:
                    json.dump(rows, f)
            c = lifepath.convert(md.parse(text, 'LIFEPATH.md'), d)
        # 假文件只有家人這一張表：其他六張表「找不到」的提醒不是這裡要看的
        c['unresolved'] = [u for u in c['unresolved'] if u['id'] in ('lp_t', '?')]
        return c

    def doc(self, result, texts='| 甲 | 乙', tags='—'):
        return ('## 2. 家人（`family`）\n\n' + self.HEAD + f'| `lp_t` | 名 | 說法 | `{result}` | {tags} | x |\n\n' + self.ORIG + f'| `lp_t` {texts} |\n')

    def test_good_row_is_copied_as_written(self):
        c = self.run_doc('{"npc":{"role":"family","faction_from":"police","affinity":7}}', tags='`female_partner`')
        self.assertEqual(c['unresolved'], [])
        e = c['entries'][0]
        self.assertEqual(e['result'], {'npc': {'role': 'family', 'faction_from': 'police', 'affinity': 7}})
        self.assertEqual(e['texts'], {'hive': '甲', 'corp': '乙'})
        self.assertEqual(e['tags'], ['female_partner'])
        self.assertEqual(c['src']['lp_t']['doc'], 'docs/content/LIFEPATH.md')

    def test_unknown_faction_is_not_guessed(self):
        c = self.run_doc('{"effects":[{"kind":"hostility","key":"nope","amount":5}]}')
        self.assertEqual(c['entries'], [])
        self.assertEqual(c['unresolved'][0]['class'], 'ref')

    def test_unknown_perk_is_not_guessed(self):
        c = self.run_doc('{"effects":[{"kind":"perk","id":"nope"}]}')
        self.assertEqual(c['entries'], [])

    def test_missing_origin_text_drops_the_row(self):
        c = self.run_doc('{}', texts='| 甲 | ')
        self.assertEqual(c['entries'], [])
        self.assertEqual(c['unresolved'][0]['class'], 'missing')

    def test_bad_json_is_reported(self):
        c = self.run_doc('{not json}')
        self.assertEqual(c['entries'], [])
        self.assertEqual(c['unresolved'][0]['class'], 'format')

    def test_real_doc_converts_clean(self):
        c = lifepath.convert(out=OUT)
        self.assertEqual(c['unresolved'], [])
        self.assertEqual(len(c['entries']), len(pack()['lifepath_entry']))


if __name__ == '__main__':
    unittest.main()
