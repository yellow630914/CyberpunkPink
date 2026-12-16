"""IMP-60：正式包的生命軌跡（docs/content/LIFEPATH.md → lifepath_entry）。

只讀 engine/packs/base/pack.json（build_all.py 的產物）與 tools/import/out；轉換器的規則用暫存的假文件測。
dev/work/IMP-60.md；0ad（dev/work/0ad-lifepath.md，不變式 2804）：結果多 clue、partner_from，出身專屬的選項寫進 origin.lifepath_extra。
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
# CHARACTER 5.5 節：只有這幾種結果；sex_record、bridge、partner_from 只有性經歷，tendency、axis 只有性經歷與潛在性癖（clue、partner_from：0ad）
RESULT_KEYS = {'effects', 'npc', 'hostility', 'goal', 'tendency', 'axis', 'sex_record', 'bridge', 'clue', 'partner_from', 'series'}
ONLY_SEX = {'sex_record', 'bridge', 'tendency', 'axis', 'partner_from'}

_PACK = None


def pack():
    global _PACK
    if _PACK is None:
        with open(PACK, encoding='utf-8') as f:
            _PACK = json.load(f)['content']
    return _PACK


def ids(kind):
    return {e['id'] for e in pack()[kind]}


def claimed():
    """出身專屬的選項（0ad）：條目 id → 認領的出身。"""
    return {i: o['id'] for o in pack()['origin'] for i in o.get('lifepath_extra', [])}


def shared():
    c = claimed()
    return [e for e in pack()['lifepath_entry'] if e['id'] not in c]


class Entries(unittest.TestCase):
    def test_seven_tables_each_four_to_six(self):
        rows = shared()
        for t in TABLES:
            n = sum(1 for e in rows if e['table'] == t)
            self.assertGreaterEqual(n, 4, t)
            self.assertLessEqual(n, 6, t)
        self.assertEqual({e['table'] for e in pack()['lifepath_entry']}, set(TABLES))   # 潛在性癖不是表（CHARACTER 第 3 節）

    def test_ids_unique_and_prefixed(self):
        rows = pack()['lifepath_entry']
        self.assertEqual(len({e['id'] for e in rows}), len(rows))
        for e in rows:
            self.assertTrue(e['id'].startswith('lp_'), e['id'])

    def test_every_entry_has_all_seven_origin_texts(self):
        origins = ids('origin')
        self.assertEqual(origins, set(ORIGINS))
        for e in shared():
            self.assertEqual(set(e['texts']), origins, e['id'])
            for o, t in e['texts'].items():
                self.assertTrue(t.strip(), f'{e["id"]}/{o}')
            self.assertTrue(e['text'].strip())

    def test_origin_extras_claimed_once_without_texts(self):
        # 0ad：出身專屬的選項只被一個出身認領，說法就是 text（沒有 texts）；試接線的兩條在蜂巢與地下層
        c = claimed()
        self.assertEqual(c, {'lp_hive_tower_nine': 'hive', 'lp_under_radio_names': 'under'})
        by = {e['id']: e for e in pack()['lifepath_entry']}
        for i, o in c.items():
            self.assertIn(i, by, i)
            self.assertNotIn('texts', by[i], i)
            self.assertNotIn('origins', by[i], i)
            self.assertTrue(by[i]['text'].strip(), i)
            self.assertTrue(by[i]['result']['clue']['text'].strip(), i)
        with open(os.path.join(OUT, 'origin.src.json'), encoding='utf-8') as f:
            src = json.load(f)
        for o in set(c.values()):
            self.assertIn(lifepath.EXTRA_NOTE, src[o]['section'], o)

    def test_sex_entries_with_experience_link_to_the_ex(self):
        by = {e['id']: e['result'] for e in pack()['lifepath_entry']}
        for i in ('lp_sex_few', 'lp_sex_normal', 'lp_sex_rich'):
            self.assertEqual(by[i].get('partner_from'), 'ex', i)
        self.assertNotIn('partner_from', by['lp_sex_none'])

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
            clue = e['result'].get('clue') or {}
            texts = [e['text'], e['name']] + list(e.get('texts', {}).values())
            texts += ([clue['text']] if clue else []) + list(clue.get('texts', {}).values())   # 線索的字也查（0ad）
            for t in texts:
                self.assertIsNone(bad.search(t), f'{e["id"]}：{t}')

    def test_clue_lines_fit_the_rumor_limit(self):
        # 0ad：線索變成效果 rumor，一句最多 80 字（EVENTS 2.4 節）
        for e in pack()['lifepath_entry']:
            clue = e['result'].get('clue')
            if clue:
                for t in [clue['text']] + list(clue.get('texts', {}).values()):
                    self.assertTrue(0 < len(t) <= 80, f'{e["id"]}：{t}')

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
        self.assertEqual(c['extra'], {'hive': ['lp_hive_tower_nine'], 'under': ['lp_under_radio_names']})

    # ---- 出身專屬的選項（0ad）----

    EXTRA_HEAD = '| id | 出身 | 表 | 名稱 | 說法 | 結果 | 標籤 | 變成什麼 |\n|---|---|---|---|---|---|---|---|\n'

    def run_extra(self, rows):
        text = self.doc('{}') + '\n## 9. 出身專屬的選項（`lifepath_extra`）\n\n' + self.EXTRA_HEAD + ''.join(rows)
        with tempfile.TemporaryDirectory() as d:
            for name, data in (('origin', [{'id': 'hive', 'name': '蜂巢'}, {'id': 'corp', 'name': '企業'}]), ('faction', [{'id': 'police'}]), ('perk', [])):
                with open(os.path.join(d, name + '.json'), 'w', encoding='utf-8') as f:
                    json.dump(data, f)
            c = lifepath.convert(md.parse(text, 'LIFEPATH.md'), d)
        c['unresolved'] = [u for u in c['unresolved'] if u['id'] not in TABLES]
        return c

    def test_extra_rows_become_entries_without_texts(self):
        c = self.run_extra(['| `lp_x` | 蜂巢 | `incident` | 名 | 蜂巢的說法 | `{"clue":{"text":"一句線索"}}` | — | x |\n',
                            '| `lp_y` | 企業 | `family` | 名二 | 企業的說法 | `{"goal":"g"}` | — | x |\n'])
        self.assertEqual(c['unresolved'], [])
        by = {e['id']: e for e in c['entries']}
        self.assertEqual(by['lp_x'], {'id': 'lp_x', 'name': '名', 'table': 'incident', 'text': '蜂巢的說法', 'result': {'clue': {'text': '一句線索'}}})
        self.assertEqual(by['lp_y']['table'], 'family')
        self.assertEqual(c['extra'], {'hive': ['lp_x'], 'corp': ['lp_y']})
        self.assertEqual([e['id'] for e in c['entries']][-2:], ['lp_x', 'lp_y'])   # 接在共用的條目後面
        self.assertEqual(c['src']['lp_x']['origin'], 'hive')

    def test_extra_rows_with_unknown_origin_table_or_duplicate_id_are_dropped(self):
        c = self.run_extra(['| `lp_a` | 火星 | `incident` | 名 | 說法 | `{}` | — | x |\n',
                            '| `lp_b` | 蜂巢 | `kink` | 名 | 說法 | `{}` | — | x |\n',
                            '| `lp_t` | 蜂巢 | `family` | 名 | 說法 | `{}` | — | x |\n'])
        self.assertEqual({e['id'] for e in c['entries']}, {'lp_t'})   # 只剩共用的那一條
        self.assertEqual(sorted((u['id'], u['class']) for u in c['unresolved']), [('lp_a', 'missing'), ('lp_b', 'format'), ('lp_t', 'format')])
        self.assertEqual(c['extra'], {})

    def test_patch_origins_writes_and_removes_lifepath_extra(self):
        with tempfile.TemporaryDirectory() as d:
            for name in ('origin.json', 'origin.src.json'):
                with open(os.path.join(OUT, name), encoding='utf-8') as f, open(os.path.join(d, name), 'w', encoding='utf-8') as g:
                    g.write(f.read())
            r = lifepath.patch_origins(d, {'corp': ['lp_x', 'lp_y']})
            self.assertEqual((r['changed'], r['rejected']), (['corp'], {}))
            r2 = lifepath.patch_origins(d, {'corp': ['lp_x', 'lp_y']})   # 重跑一樣
            self.assertEqual(r2['changed'], ['corp'])
            with open(os.path.join(d, 'origin.json'), encoding='utf-8') as f:
                rows = {e['id']: e for e in json.load(f)}
            with open(os.path.join(d, 'origin.src.json'), encoding='utf-8') as f:
                src = json.load(f)
            self.assertEqual(rows['corp']['lifepath_extra'], ['lp_x', 'lp_y'])
            self.assertNotIn('lifepath_extra', rows['hive'])
            self.assertEqual(src['corp']['section'].count(lifepath.EXTRA_NOTE), 1)
            self.assertNotIn(lifepath.EXTRA_NOTE, src['hive']['section'])
            lifepath.patch_origins(d, {})
            with open(os.path.join(d, 'origin.json'), encoding='utf-8') as f:
                self.assertFalse(any('lifepath_extra' in e for e in json.load(f)))


if __name__ == '__main__':
    unittest.main()
