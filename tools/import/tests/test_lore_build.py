"""lore_build.py 的自測（IMP-5c-lore-entries）：條數、id 與 uid、欄位表、K1～K11 的拆分、不加 adult／topics、揭露不外漏、包。

輸入是 out/lore.todo.json、lore.skeleton.json（lore.py 的產物，lore.py 重跑前那一版）與 lore/prose.json；沒有 out/ 時整組略過。
"""
import json
import os
import re
import sys
import tempfile
import unittest

from tests.helpers import ROOT, IMPORT

sys.path.insert(0, IMPORT)
import lore_build  # noqa: E402
from lib import md  # noqa: E402

OUT = os.path.join(IMPORT, 'out')
HAVE_OUT = all(os.path.exists(os.path.join(OUT, f)) for f in ('lore.todo.json', 'lore.skeleton.json'))


@unittest.skipUnless(HAVE_OUT, '沒有 out/lore.todo.json（先跑 python3 -I tools/import/lore.py）')
class LoreBuildTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = lore_build.build(OUT)
        cls.entries = cls.r['entries']
        cls.by_id = {e['id']: e for e in cls.entries}
        cls.by_name = {e['name']: e for e in cls.entries}
        cls.prose = lore_build.load_json(lore_build.PROSE)['entries']
        cls.prose_by_ref = {p['ref']: p for p in cls.prose}

    # ---- 條數、id、uid ----

    def test_counts(self):
        n = len(self.prose)
        # 三條勢力關係取代一條、十三條傳聞取代一條、另加一條萌的行為
        self.assertEqual(len(self.entries), n - 1 + 3 - 1 + 13 + 1)
        cls = {}
        for e in self.entries:
            cls[e['id'].split('_')[1]] = cls.get(e['id'].split('_')[1], 0) + 1
        self.assertEqual(cls, {'dist': 8, 'fac': 30, 'rel': 3, 'npc': 85, 'cul': 30, 'net': 4, 'world': 19, 'life': 13, 'legend': 13, 'wild': 42})

    def test_ids_and_uids(self):
        ids = [e['id'] for e in self.entries]
        self.assertEqual(len(ids), len(set(ids)))
        for i in ids:
            self.assertRegex(i, r'^lore_(fac_[a-z]+|[a-z]+_\d{3})$')
        self.assertEqual([e['uid'] for e in self.entries], list(range(1001, 1001 + len(self.entries))))
        self.assertEqual(self.by_id['lore_fac_hizakura']['name'], '緋櫻重工')
        self.assertEqual(self.by_id['lore_fac_police']['name'], '市警')
        self.assertEqual(self.by_id['lore_fac_suppress']['name'], '鎮溺隊')
        # 勢力 id 都是引擎或字典認得的
        self.assertEqual(self.r['bad'], [])

    def test_schema_and_required(self):
        self.assertEqual(self.r['bad'], [])
        for e in self.entries:
            self.assertTrue(e['name'] and e['comment'] and e['content'].strip(), e['id'])
            cpp = e['extensions']['cpp']
            if cpp['mode'] == 'keyword':
                self.assertTrue(e['key'], e['id'])
            for k in e['key'] + e.get('keysecondary', []):
                self.assertTrue(k.strip())

    # ---- 準則：不審核 ----

    def test_no_adult_topics_tasks_or_warnings(self):
        for e in self.entries:
            cpp = e['extensions']['cpp']
            self.assertEqual(set(cpp) - {'mode', 'districts', 'gate'}, set(), e['id'])
            self.assertNotIn('adult', e)
            for bad in ('constant', 'disable', 'order'):
                self.assertNotIn(bad, e)

    def test_content_is_the_prose_unchanged(self):
        """沒拆的條目：content 就是 prose.json 的字，只多人物關係那一句。"""
        split = {'new:faction_relations', 'new:legends'}
        tails = 0
        for p in self.prose:
            if p['ref'] in split:
                continue
            e = next(x for x in self.entries if x['comment'] == p['comment'] and x['content'].startswith(p['content']))
            rest = e['content'][len(p['content']):]
            if rest:
                tails += 1
                self.assertTrue(rest.startswith('\n認識的人：') and rest.endswith('。'), e['id'])
                self.assertEqual(rest.count('\n'), 1)
        self.assertEqual(tails, 85)   # 79 位人物與緋櫻家等 + 六個流竄 AI 裡有關係表的

    def test_reveal_is_not_leaked(self):
        """揭露條目這次不出：reveal 的原文不在任何條目的 content 裡。"""
        blob = '\n'.join(e['content'] for e in self.entries)
        n = 0
        for p in self.prose:
            if p.get('reveal'):
                n += 1
                first = p['reveal'].split('\n')[0]
                self.assertNotIn(first, blob, p['ref'])
        self.assertEqual(n, 81)

    # ---- K 題 ----

    def test_k11_wild_gate(self):
        wild = [e for e in self.entries if e['id'].startswith('lore_wild_')]
        self.assertEqual(len(wild), 42)
        for e in wild:
            self.assertEqual(e['extensions']['cpp']['gate'], {'minSink': 50}, e['id'])
        self.assertEqual([e['id'] for e in self.entries if 'gate' in e['extensions']['cpp'] and not e['id'].startswith('lore_wild_')], [])

    def test_districts(self):
        ds = [e for e in self.entries if e['id'].startswith('lore_dist_')]
        self.assertEqual(sorted(d['extensions']['cpp']['districts'][0] for d in ds),
                         sorted(['hive', 'kabuki42', 'sakuramachi', 'crown', 'oldport', 'glass_shore', 'rustbelt', 'under']))
        for d in ds:
            self.assertEqual(d['extensions']['cpp']['mode'], 'district')
            self.assertEqual(len(d['extensions']['cpp']['districts']), 1)
            self.assertEqual(d['key'], [])
            self.assertLessEqual(len(d['content']), 2000, d['id'])           # 依區組的上限（9.6）
            self.assertIn('怎麼談論身體', d['content'])                        # K10：2.1 拆進各區
            self.assertIn('地標：', d['content'].replace('街區與地標：', '地標：'))
        k42 = self.by_name['四十二番街']
        for w in ('上城', '中城', '下城'):                                     # J5 (a)：一條含三段
            self.assertIn(w, k42['content'])

    def test_k10_crossings_stay_one_entry(self):
        self.assertEqual(len([e for e in self.entries if e['comment'].startswith('橋接區')] or [e for e in self.entries if '橋接區' in e['key']]), 1)

    def test_k1_relations_against_raw_table(self):
        """獨立數法：不經 lib/md，直接讀 NPCS.md 人物關係表的行。"""
        with open(os.path.join(ROOT, 'docs', 'world', 'NPCS.md'), encoding='utf-8') as f:
            lines = f.read().split('\n')
        start = next(i for i, l in enumerate(lines) if l.strip() == '### 人物關係表')
        end = next(i for i in range(start + 1, len(lines)) if re.match(r'^#{1,3}\s', lines[i]))
        rows = []
        for l in lines[start:end]:
            if l.startswith('|') and not l.startswith('|---'):
                cells = [c.strip() for c in l.strip().strip('|').split('|')]
                if cells[0] != '人物':
                    rows.append(cells)
        self.assertEqual(len(rows), 143)
        tail = {}
        for e in self.entries:
            for l in e['content'].split('\n'):
                if l.startswith('認識的人：'):
                    tail[e['id']] = l
        alias = lore_build.NAME_ALIAS
        for a, b, label, _ in rows:
            for x, y in ((a, b), (b, a)):
                for name in lore_build.split_names(x):
                    full = alias.get(name, name)
                    es = [e for e in self.entries if full in e['key'] and (e['id'].startswith('lore_npc_') or e['id'].startswith('lore_wild_'))]
                    self.assertEqual(len(es), 1, name)
                    self.assertIn(f'{y}（{label}）', tail[es[0]['id']], f'{name} ← {y}（{label}）')
        self.assertFalse([u for u in self.r['unresolved'] if u['kind'].startswith('rel-')])
        # 範例
        self.assertIn('何伯（老鄰居）', tail['lore_npc_001'])
        # 一句話欄沒有放（只放關係欄）
        self.assertNotIn('一起守著四號塔', '\n'.join(tail.values()))

    def test_k1_hooks_not_in_entries(self):
        for e in self.entries:
            self.assertNotIn('旗標 `', e['content'])      # 鉤子行的旗標寫法
            self.assertNotIn('lg_', e['content'])

    def test_k3_cute_behavior(self):
        e = self.by_name['萌的行為']
        self.assertEqual(e['key'], ['萌的行為', '人格面具'])
        self.assertIn('傲嬌：她先拒絕，再照做', e['content'])
        self.assertIn('雌小鬼：', e['content'])
        for w in ('基本功', '伊甸園的標準卡', '型號'):
            self.assertNotIn(w, e['content'])
        # 行數：一行導言＋表的每一列
        doc = md.load(os.path.join(ROOT, 'docs', 'world', 'CULTURE.md'))
        tb = [t for t in md.tables(doc) if len(t.header) >= 2 and t.header[0] == '屬性' and t.header[1].startswith('行為')]
        self.assertEqual(len(e['content'].split('\n')), 1 + len(tb[0].rows))
        # 屬性清單那一條（CULTURE:171）沒有行為欄的句子
        self.assertNotIn('她先拒絕，再照做', self.prose_by_ref['CULTURE:171']['content'])

    def test_k8_relations_split_and_overlap(self):
        rel = [e for e in self.entries if e['id'].startswith('lore_rel_')]
        self.assertEqual([e['name'] for e in rel], ['勢力關係：企業之間', '勢力關係：街頭之間', '勢力關係：企業與街頭'])
        orig = self.prose_by_ref['new:faction_relations']['content'].split('\n')
        got = [l for e in rel for l in e['content'].split('\n')]
        self.assertEqual(sorted(got), sorted(orig))                   # 一行不多一行不少
        self.assertEqual(self.prose_by_ref['CULTURE:508']['key'], ['魔法少女'])
        keyed = [e['id'] for e in self.entries if '鎮溺隊' in e['key']]
        self.assertEqual(keyed, ['lore_fac_suppress'])
        allkeys = {k for e in rel for k in e['key']}
        self.assertEqual(allkeys, set(self.prose_by_ref['new:faction_relations']['key']))

    def test_k9_legends_by_place(self):
        lg = [e for e in self.entries if e['id'].startswith('lore_legend_')]
        self.assertEqual(len(lg), 13)
        orig = [l for l in self.prose_by_ref['new:legends']['content'].split('\n') if l.startswith('「')]
        self.assertEqual(len(orig), 12)
        places = [e for e in lg if e['comment'].startswith('傳聞：')]
        self.assertEqual(len(places), 12)
        for q in orig:
            self.assertEqual(len([e for e in places if q in e['content']]), 1, q)
        for e in places:
            self.assertEqual(e['content'].count('「'), 1)
            self.assertNotIn('傳奇', e['key'])
        lead = [e for e in lg if e['key'] == ['傳奇人物', '傳奇']]
        self.assertEqual(len(lead), 1)
        self.assertEqual(self.by_name['傳聞：機甲墳場']['key'], ['機甲墳場'])

    def test_k5_k6_kept_with_notes(self):
        self.assertEqual(self.by_name['內海']['extensions']['cpp']['mode'], 'keyword')
        self.assertEqual([e for e in self.entries if e['extensions']['cpp']['mode'] == 'layer'], [])
        kinds = {u['kind'] for u in self.r['unresolved']}
        self.assertTrue({'K5-layer-id', 'K6-attach-to-task', 'K2-style-block', 'K1-labels-only', 'id-no-rule'} <= kinds)
        od = next(e for e in self.entries if e['key'][:2] == ['社畜', '攤販'])
        self.assertEqual(od['extensions']['cpp']['mode'], 'keyword')

    def test_k2_style_block(self):
        st = self.r['style']
        text = '\n'.join(st['paragraphs'])
        for w in ('邊緣橋', '→粉牆', '竄網', '潛入', '滲透', '案子'):
            self.assertIn(w, text)
        self.assertTrue(st['_meta']['source'][0]['line'] and st['_meta']['target'])
        # 世界書裡沒有用語規定那兩段
        self.assertFalse([e for e in self.entries if e['comment'] in ('用語對照', '容易混的詞：固定用法')])

    def test_budget_single_entry_never_above_group_cap(self):
        self.assertEqual(self.r['stats']['single_entry_over_group_cap'], [])

    # ---- 出處與輸出 ----

    def test_provenance(self):
        self.assertEqual(set(self.r['src']), {e['id'] for e in self.entries})
        for i, s in self.r['src'].items():
            self.assertTrue(s['doc'].startswith('docs/world/') and s['section'] and s['line'] and s['from'], i)

    def test_docs_changed_shape(self):
        for d in lore_build.docs_changed(lore_build.load_json(os.path.join(OUT, 'lore.todo.json'))['_meta']):
            self.assertTrue(d['path'].startswith('docs/world/'))

    def test_write_outputs_and_pack(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = os.path.join(OUT, 'slice-a.pack.json')
            if os.path.exists(base):
                with open(base, 'rb') as f, open(os.path.join(tmp, 'slice-a.pack.json'), 'wb') as g:
                    g.write(f.read())
            path = lore_build.write_outputs(self.r, tmp)
            for f in ('lore_entry.json', 'lore_entry.src.json', 'lore_entry.unresolved.json', 'lore.style_block.json'):
                self.assertTrue(os.path.exists(os.path.join(tmp, f)), f)
            got = lore_build.load_json(os.path.join(tmp, 'lore_entry.json'))
            # IMP-51：寫出去的是公開條目加揭露條目（揭露在後）；build() 的 entries 仍然只有公開條目
            self.assertEqual(got, self.entries + self.r['reveal_entries'])
            if os.path.exists(base):
                p = lore_build.load_json(path)
                self.assertEqual(len(p['content']['lore_entry']), len(self.entries) + len(self.r['reveal_entries']))
                self.assertIn('enemy', p['content'])      # 切片 A 的種類還在

    def test_run_twice_same(self):
        again = lore_build.build(OUT)
        self.assertEqual(again['entries'], self.entries)


if __name__ == '__main__':
    unittest.main()
