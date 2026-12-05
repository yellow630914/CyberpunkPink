"""lore.py 的自測（IMP-5-lore）：切段的數量對得上設計書的標題數、原文逐字、機械欄位、揭露與區 id 的處理、骨架過欄位表。"""
import json
import os
import re
import sys
import unittest

from tests.helpers import ROOT, IMPORT

sys.path.insert(0, IMPORT)
import lore  # noqa: E402
from lib import schema  # noqa: E402

DOC_DIR = os.path.join(ROOT, 'docs', 'world')


def read_lines(name: str) -> list[str]:
    with open(os.path.join(DOC_DIR, name + '.md'), encoding='utf-8') as f:
        return f.read().split('\n')


def raw_heading_lines(name: str) -> list[int]:
    """不經過 lib/md.py 的獨立數法：圍欄外、以 # 開頭的行。"""
    out, fence = [], False
    for i, l in enumerate(read_lines(name), 1):
        if re.match(r'^\s*(```|~~~)', l):
            fence = not fence
            continue
        if not fence and re.match(r'^#{1,6}\s+\S', l):
            out.append(i)
    return out


class LoreTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = lore.run(write=False)
        cls.items = cls.r['items']
        cls.by_ref = {i['ref']: i for i in cls.items}
        # 不寫死行號：用文件名＋標題找（設計書加行之後行號會變）
        pick = lambda doc, head: next(i for i in cls.items if i['doc'].endswith('/' + doc) and i['heading'].startswith(head))   # noqa: E731
        cls.alian = pick('NPCS.md', '阿蓮（')
        cls.hizakura = pick('CORPORATIONS.md', '緋櫻重工（')

    # ---- 切段的數量 ----
    def test_heading_counts_match_independent_count(self):
        for d in self.r['docs']:
            name = os.path.basename(d['path'])[:-3]
            self.assertEqual(d['headings'], len(raw_heading_lines(name)), name)

    def test_every_heading_accounted_for(self):
        self.assertEqual(self.r['accounting_problems'], [])
        for d in self.r['docs']:
            self.assertEqual(d['segments'] + d['empty_parents'], d['headings'], d['path'])

    def test_segments_are_headings_with_own_text(self):
        for name in lore.DOCS:
            lines = read_lines(name)
            hs = raw_heading_lines(name)
            want = []
            for k, ln in enumerate(hs):
                nxt = hs[k + 1] if k + 1 < len(hs) else len(lines) + 1
                if any(lines[n - 1].strip() for n in range(ln + 1, nxt)):
                    want.append(ln)
            got = [i['line'] for i in self.items if i['doc'].endswith(f'/{name}.md')]
            self.assertEqual(got, want, name)

    def test_known_counts_from_design_docs(self):
        cat = lambda c: [i for i in self.items if i['category'] == c]   # noqa: E731
        self.assertEqual(len([i for i in cat('faction') if i['doc'].endswith('CORPORATIONS.md')]), 12)    # PROMPTS 9.6：企業 12 家
        self.assertEqual(len([i for i in cat('faction') if i['doc'].endswith('GANGS.md')]), 16)           # GANGS 16 個 ###（其中吉祥物不在勢力名單）
        self.assertEqual(len(cat('district')), 8)                                                        # PROMPTS 9.6：八個區
        self.assertEqual(len(cat('npc')), 80)                                                            # 79 位有「秘密」＋10.7b 沒寫秘密
        secrets = sum(1 for i in cat('npc') for b in i['blocks'] if b['role'] == 'secret')
        self.assertEqual(secrets, 79)                                                                    # NPCS 的「**秘密**：」行數 79
        lines = read_lines('NPCS')
        self.assertEqual(secrets, sum(1 for l in lines if l.startswith('- **秘密**')))

    # ---- 逐字 ----
    def test_blocks_are_verbatim_and_cover_all_own_lines(self):
        for it in self.items:
            lines = read_lines(os.path.basename(it['doc'])[:-3])
            covered = set()
            for b in it['blocks']:
                self.assertEqual(b['text'], '\n'.join(lines[b['line_start'] - 1:b['line_end']]), it['ref'])
                covered.update(range(b['line_start'], b['line_end'] + 1))
            nonblank = {n for n in range(it['line'] + 1, it['line_end'] + 1) if lines[n - 1].strip()}
            self.assertTrue(nonblank <= covered, it['ref'])
            self.assertEqual(lines[it['line'] - 1].lstrip('# ').strip(), it['heading'])

    def test_three_entries_verbatim(self):
        # 逐字比對：阿蓮（NPCS）、緋櫻重工（CORPORATIONS）、蜂巢（DISTRICTS）；拿原檔的行自己切，不經過 lore.py 的塊
        # 用文件名＋標題找段落，不寫死行號（設計書加行之後行號會變）
        want = [('NPCS.md', '阿蓮（林秋蓮，37）——蜂巢的中間人', '外觀'), ('CORPORATIONS.md', '緋櫻重工（Hizakura）', '級別'), ('DISTRICTS.md', '3. 蜂巢', '一句話')]
        for docname, heading, first_label in want:
            found = [i for i in self.items if i['doc'].endswith('/' + docname) and i['heading'] == heading]
            self.assertEqual(len(found), 1, f'{docname} 「{heading}」')
            it = found[0]
            ref = it['ref']
            lines = read_lines(os.path.basename(it['doc'])[:-3])
            end = it['line_end']
            # 每個塊的文字原樣出現在原檔那一段裡，順序相同
            pos = 0
            seg = '\n'.join(lines[it['line']:end])
            for b in it['blocks']:
                at = seg.find(b['text'], pos)
                self.assertGreaterEqual(at, 0, f"{ref} 塊 {b['idx']} 不在原檔")
                pos = at + len(b['text'])
            self.assertEqual(it['blocks'][0]['label'], first_label)
        a = next(i for i in self.items if i['doc'].endswith('/NPCS.md') and i['heading'].startswith('阿蓮（'))
        sample = '她留著栗色的長髮，平常編成一條鬆鬆的辮子搭在左肩上'
        self.assertTrue(any(sample in b['text'] for b in a['blocks']))
        self.assertIn(sample, '\n'.join(read_lines('NPCS')))

    # ---- 機械欄位 ----
    def test_faction_keys_from_dict(self):
        it = self.hizakura
        self.assertEqual(it['key'], ['緋櫻重工', '緋櫻', 'Hizakura'])
        self.assertEqual(it['faction'], 'hizakura')
        self.assertEqual(it['mode'], 'keyword')
        self.assertEqual(it['marks'].get('culture_branch'), '侍奉')
        self.assertEqual(it['comment'], '緋櫻重工（Hizakura）')

    def test_non_roster_org_not_guessed(self):
        it = next(i for i in self.items if i['heading'].startswith('吉祥物'))
        self.assertEqual(it['key'], ['吉祥物'])
        self.assertNotIn('faction', it)
        self.assertTrue(any(u['kind'] == 'dict-miss' and u['ref'] == it['ref'] for u in self.r['unresolved']))

    def test_person_keys(self):
        self.assertEqual(self.alian['key'], ['阿蓮', '林秋蓮'])
        self.assertEqual(self.alian['marks']['tendency_tags'], ['溺愛', '豐滿'])
        nn = next(i for i in self.items if i['heading'].startswith('奈奈'))
        self.assertEqual(nn['key'], ['奈奈', '九'])
        rabbit = next(i for i in self.items if i['heading'].startswith('兔子'))
        self.assertEqual(rabbit['key'], ['兔子'])     # 「年齡不明」不當 key

    def test_comment_is_heading_without_number(self):
        for i in self.items:
            self.assertEqual(i['comment'], re.sub(r'^\d+(?:\.\d+)*[a-z]?\.?\s+', '', i['heading']).strip())

    def test_no_adult_or_topics_without_markings(self):
        # 這幾份文件沒有「🔞／成人向／adult」標示：骨架不寫 adult 與 topics（不補原文沒有的）
        for sk in self.r['skeletons']:
            cpp = sk['extensions']['cpp']
            self.assertNotIn('adult', cpp)
            self.assertNotIn('topics', cpp)
        self.assertEqual([i['ref'] for i in self.items if 'adult_marks' in i['marks']], [])

    # ---- 揭露後、區 id ----
    def test_secrets_and_truth_held_back(self):
        held = [(i['ref'], b['label']) for i in self.items for b in i['blocks'] if b['action_hint'] == 'hold_reveal']
        self.assertEqual(sum(1 for _, l in held if l == '秘密'), 79)
        self.assertIn(('WORLD:' + str(next(i['line'] for i in self.items if i['heading'].startswith('2.3'))), '真相'), held)
        for i in self.items:
            st = i['stats']
            self.assertEqual(st['chars_public_est'], st['chars_prose_est'] - st['chars_hold_reveal'])
        # 秘密的塊不在公開字數裡
        a = self.alian
        self.assertGreater(a['stats']['chars_hold_reveal'], 0)

    def test_districts_resolved_from_dict(self):
        ds = [i for i in self.items if i['category'] == 'district']
        self.assertEqual(len(ds), 8)
        ids = {'蜂巢': 'hive', '四十二番街': 'kabuki42', '櫻町': 'sakuramachi', '冠冕區': 'crown',
               '舊港': 'oldport', '玻璃岸': 'glass_shore', '鏽帶': 'rustbelt', '地下層': 'under'}
        for i in ds:
            self.assertEqual(i['districts'], [ids[i['district_name']]])
            self.assertEqual(i['disposition'], 'entry')
            self.assertNotIn('pending_district_id', i)
            self.assertEqual(i['mode'], 'district')
            self.assertEqual(i['district_dict']['id'], ids[i['district_name']])
        sks = {sk['ref']: sk for sk in self.r['skeletons']}
        for i in ds:
            self.assertEqual(sks[i['ref']]['extensions']['cpp']['districts'], i['districts'])
        # J5 (a)：四十二番街一條
        self.assertEqual(len([i for i in ds if i['district_name'] == '四十二番街']), 1)
        self.assertEqual(self.r['rejected'], [])

    # ---- 表格、規則性文字 ----
    def test_tables_marked_drop(self):
        for i in self.items:
            for b in i['blocks']:
                if b['kind'] == 'table':
                    self.assertEqual(b['action_hint'], 'drop')
                    self.assertEqual(b['chars'], 0)
        corp = self.hizakura
        self.assertTrue(any(b['kind'] == 'table' for b in corp['blocks']))
        self.assertTrue(any(h['kind'] == 'ruleish_label' for b in corp['blocks'] for h in b['hints']))   # 玩法

    # ---- 骨架 ----
    def test_skeletons_pass_schema_and_refs(self):
        table = schema.load_schema('lore_entry')
        self.assertEqual(len(self.r['skeletons']), sum(1 for i in self.items if i['disposition'] == 'entry'))
        for sk in self.r['skeletons']:
            probe = {k: v for k, v in sk.items() if k != 'ref'}
            probe.update(id='lore_probe', uid=1, content='x')
            self.assertEqual(schema.check_entry(table, probe), [], sk['ref'])
        self.assertEqual(self.r['ref_problems'], [])
        bad = [x for x in self.r['rejected'] if not any('區 id 未定' in p['msg'] for p in x['problems'])]
        self.assertEqual(bad, [])
        self.assertEqual(schema.UNSUPPORTED, set())

    def test_every_dict_faction_is_covered_or_explained(self):
        have = {i['faction'] for i in self.items if i.get('faction')}
        missing = {e['id'] for e in lore.FACTIONS.values()} - have
        explained = {u['text'] for u in self.r['unresolved'] if u['kind'] == 'no-faction-entry'}
        names = {w for w, e in lore.FACTIONS.items() if e['kind'] == 'name' and e['id'] in missing}
        self.assertEqual(names, explained)

    def test_output_written_files_parse(self):
        import tempfile
        with tempfile.TemporaryDirectory() as td:
            lore.run(out_dir=td)
            for fn in ['lore.todo.json', 'lore.skeleton.json', 'lore.unresolved.json', 'lore.stats.json']:
                with open(os.path.join(td, fn), encoding='utf-8') as f:
                    json.load(f)

    def test_rerun_is_deterministic(self):
        a = json.dumps(lore.run(write=False)['todo'], ensure_ascii=False, sort_keys=True)
        b = json.dumps(lore.run(write=False)['todo'], ensure_ascii=False, sort_keys=True)
        self.assertEqual(a, b)


if __name__ == '__main__':
    unittest.main()
