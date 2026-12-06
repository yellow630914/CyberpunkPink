"""IMP-33：rogue_ai 轉換器、世界書 ref 對回現行行號、IM8（cm_ 選項不補「。」）、生成的雇主（DOWNTIME 4.1a「角色：X（生成）」）。

規格：dev/work/IMP-33.md；LURE_EVENTS「流竄 AI 資料表」；DOC-AI-1 與 IMP-26B 的總指揮審定。
"""
import json
import os
import re
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import build_all  # noqa: E402
import commission_events  # noqa: E402
import lore_build  # noqa: E402
import lore_reref  # noqa: E402
import rogue_ai  # noqa: E402
import world_life  # noqa: E402
from lib import md  # noqa: E402

OUT = os.path.join(IMPORT, 'out')
HEADER = '| `id` | `name` | `axis` | `tag` | `filter` | `lore.origin` | `lore.want` | `lore.ties` | `lore.home` | `kiss` | `whisper` | 出處 |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n'


def row(i, name, axis, tag, ties='牠和誰處得來', whisper='文件沒寫', kiss='`mw_fairy_kiss`'):
    return f'| `{i}` | {name} | `{axis}` | `{tag}` | `ai:{name}` | 原名 | 想要 | {ties} | 在哪 | {kiss} | {whisper} | 出處說明 |\n'


class RogueAiConvert(unittest.TestCase):
    def conv(self, body):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'x.md')
            with open(p, 'w', encoding='utf-8') as f:
                f.write('# x\n\n**流竄 AI 資料表**\n\n' + HEADER + body)
            return rogue_ai.convert(p)

    def test_costume_has_no_tag_others_keep_it(self):
        r = self.conv(row('ai_a', '甲', 'relation', 'tg_pamper') + row('ai_b', '乙', 'costume', 'maid'))
        e = {x['id']: x for x in r['entries']}
        self.assertEqual(e['ai_a']['tag'], 'tg_pamper')
        self.assertNotIn('tag', e['ai_b'])
        self.assertEqual(e['ai_b']['axis'], 'costume')
        self.assertTrue(any(u['class'] == 'tag-omitted' and 'ai_b（maid）' in u['reason'] for u in r['unresolved']))

    def test_whisper_column_never_written(self):
        r = self.conv(row('ai_a', '甲', 'sense', 'tg_voice', whisper='聽牠的：某句話'))
        self.assertNotIn('whisper', r['entries'][0])
        self.assertTrue(any(u['class'] == 'column-skipped' for u in r['unresolved']))

    def test_required_cell_missing_is_a_hold_not_a_guess(self):
        r = self.conv(row('ai_a', '甲', 'body', 'tg_beast', ties='文件沒寫') + row('ai_b', '乙', 'body', 'tg_beast'))
        self.assertEqual([e['id'] for e in r['entries']], ['ai_b'])
        holds = [u for u in r['unresolved'] if u['hold']]
        self.assertEqual([(h['id'], h['class']) for h in holds], [('ai_a', 'missing-required')])
        self.assertIn('lore.ties', holds[0]['reason'])
        self.assertIn('ai_a', r['seen'])

    def test_optional_cell_missing_is_omitted(self):
        r = self.conv(row('ai_a', '甲', 'body', '文件沒寫', kiss='文件沒寫'))
        e = r['entries'][0]
        self.assertNotIn('tag', e)
        self.assertNotIn('kiss', e)

    def test_column_order_is_checked(self):
        bad = HEADER.replace('`axis` | `tag`', '`tag` | `axis`')
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, 'x.md')
            with open(p, 'w', encoding='utf-8') as f:
                f.write('# x\n\n' + bad + row('ai_a', '甲', 'body', 'tg_beast'))
            with self.assertRaises(ValueError):
                rogue_ai.rows(p)

    def test_src_has_doc_line_and_basis(self):
        r = self.conv(row('ai_a', '甲', 'body', 'tg_beast'))
        s = r['src']['ai_a']
        self.assertEqual(s['doc'], 'docs/content/LURE_EVENTS.md')
        self.assertEqual(s['basis'], '出處說明')
        self.assertGreater(s['line'], 0)


class RogueAiReal(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = rogue_ai.convert()

    def test_table_has_41_rows_all_in(self):
        # 絲、落款、暈、好多手的 lore.ties 由總指揮從 NPCS 8.2／8.4 補了近似（IMP-33 審定），41 列全進包；FIX-Q7：DOC-Q6 補夜后後 42 列，夜后的 axis、tag、kiss 照同類補上
        self.assertEqual(len(self.r['seen']), 42)
        self.assertEqual(len(self.r['entries']), 42)
        self.assertEqual([u['id'] for u in self.r['unresolved'] if u['hold']], [])

    def test_14_costume_rows_without_tag(self):
        costume = [e for e in self.r['entries'] if e.get('axis') == 'costume']
        self.assertEqual(len(costume), 14)
        self.assertTrue(all('tag' not in e for e in costume))
        self.assertTrue(all(e['tag'].startswith('tg_') for e in self.r['entries'] if e.get('axis') != 'costume'))

    def test_no_whisper_and_all_kiss(self):
        self.assertTrue(all('whisper' not in e for e in self.r['entries']))
        self.assertEqual({e['kiss'] for e in self.r['entries']}, {'mw_fairy_kiss'})

    def test_doc_ids_cover_the_table(self):
        self.assertEqual(set(rogue_ai.doc_ids()), set(self.r['seen']))

    def test_ids_match_the_ones_events_use(self):
        """事件的 lure 效果引用的 ai id（42 個）和資料表一致（DOC-AI-1：差集為空）。"""
        path = os.path.join(OUT, 'event.json')
        if not os.path.exists(path):
            self.skipTest('還沒跑 events.py')
        used = set(re.findall(r'"ai": "(ai_[a-z0-9_]+)"', open(path, encoding='utf-8').read()))
        self.assertEqual(used - set(self.r['seen']), set())
        self.assertEqual(set(self.r['seen']) - used - {'ai_x'}, set())

    def test_pack_has_rogue_ai_and_build_all_runs_it(self):
        self.assertIn('rogue_ai.py', [s for s, _ in build_all.STEPS])
        p = json.load(open(os.path.join(OUT, 'all.pack.json'), encoding='utf-8'))
        if 'rogue_ai' not in p['content']:
            self.skipTest('總包還沒重組')
        self.assertEqual(len(p['content']['rogue_ai']), 42)   # FIX-Q7：原 41；DOC-Q6 補夜后 ai_endless


class LoreReref(unittest.TestCase):
    def item(self, doc, line, section, text='正文'):
        return {'ref': f'{doc}:{line}', 'doc': f'docs/world/{doc}.md', 'section': section, 'line': line, 'blocks': [{'text': text}]}

    def prose(self, refs):
        return {'_meta': {'source_docs': []}, 'entries': [{'ref': refs[0], 'from': list(refs), 'comment': 'c', 'key': [], 'content': 'x'}]}

    def test_moved_by_section_text(self):
        old = {'items': [self.item('A', 10, 'A / 一'), self.item('A', 30, 'A / 二', '舊字')]}
        new = {'items': [self.item('A', 12, 'A / 一'), self.item('A', 40, 'A / 二', '新字')]}
        r = lore_reref.reref(self.prose(['A:10', 'A:30']), old, new)
        self.assertEqual(r['entries'][0]['ref'], 'A:12')
        self.assertEqual(r['entries'][0]['from'], ['A:12', 'A:40'])
        self.assertEqual(r['unmapped'], [])
        self.assertEqual(r['moved'], 2)
        self.assertEqual([t['old'] for t in r['text_changed']], ['A:30'])   # 原文改了的記下來，不動 content
        self.assertEqual(r['entries'][0]['content'], 'x')

    def test_renumbered_section_matches_without_number(self):
        old = {'items': [self.item('A', 10, 'A / 8. 公家 / 8.1 怎麼編')]}
        new = {'items': [self.item('A', 50, 'A / 8. 公家 / 8.3 怎麼編')]}
        r = lore_reref.reref(self.prose(['A:10']), old, new)
        self.assertEqual(r['entries'][0]['ref'], 'A:50')
        self.assertIn('編號', r['mapping']['A:10']['basis'])

    def test_missing_section_is_unmapped_not_guessed(self):
        old = {'items': [self.item('A', 10, 'A / 一')]}
        new = {'items': [self.item('A', 12, 'A / 別的')]}
        r = lore_reref.reref(self.prose(['A:10']), old, new)
        self.assertEqual([u['ref'] for u in r['unmapped']], ['A:10'])
        self.assertEqual(r['entries'][0]['ref'], 'A:10')

    def test_new_refs_are_left_alone(self):
        old = {'items': []}
        r = lore_reref.reref(self.prose(['new:money']), old, {'items': []})
        self.assertEqual(r['entries'][0]['ref'], 'new:money')

    def test_section_at_uses_heading_stack(self):
        text = '# 甲\n\n## 一\n\n字\n\n### 小\n'
        self.assertEqual(lore_reref.section_at(text, 7), '甲 / 一 / 小')
        self.assertIsNone(lore_reref.section_at(text, 5))


class LoreRealRefs(unittest.TestCase):
    @unittest.skipUnless(os.path.exists(os.path.join(OUT, 'lore.todo.json')), '還沒跑 lore.py')
    def test_every_prose_ref_is_in_the_current_todo_and_docs_unchanged(self):
        todo = lore_build.load_json(os.path.join(OUT, 'lore.todo.json'))
        refs = {i['ref'] for i in todo['items']}
        prose = lore_build.load_json(lore_build.PROSE)
        for e in prose['entries']:
            if not e['ref'].startswith('new:'):
                self.assertIn(e['ref'], refs, e['ref'])
        self.assertEqual(lore_build.docs_changed(todo['_meta']), [])

    def test_map_has_no_unmapped_and_text_changes_are_recorded(self):
        rr = lore_build.load_json(lore_reref.REREF)
        self.assertTrue(all(m['new'] for m in rr['map'].values()))
        # 2026-12-06 再對一次（DOC-Q6 補 NPC 後只有行號位移、原文沒改），text_changed 可以是 0
        self.assertIsInstance(rr['text_changed'], (list, dict))
        self.assertEqual(lore_build.load_json(lore_build.PROSE)['_meta']['reref']['ticket'], 'IMP-33')

    def test_relation_table_ref_follows_the_doc(self):
        doc = md.parse('# x\n\n### 人物關係表\n\n| a |\n')
        self.assertEqual(lore_build.rel_table_ref(doc), 'NPCS:3')


class GeneratedEmployer(unittest.TestCase):
    def test_table_reader_gets_the_role(self):
        t = world_life._data_table(world_life.load_doc('DOWNTIME'))
        self.assertEqual(t['jb_peach_night']['employer_role'], '店長')
        self.assertEqual(t['jb_platform_guide']['employer_role'], '管帶路生意的老婆婆')
        self.assertIsNone(t['jb_peach_night']['employer'])
        self.assertEqual(t['jb_stitch_assistant']['employer'], 'npc_fengfeng')
        self.assertIsNone(t['jb_stitch_assistant']['employer_role'])
        self.assertEqual(sum(1 for v in t.values() if v['employer_role']), 13)
        self.assertEqual(sum(1 for v in t.values() if v['employer']), 6)

    def test_generated_employers_are_employer_role(self):
        """DOWNTIME 4.1a「角色：X（生成）」寫 employer_role { title: X }（不寫 gen、不寫 employer），階段二、三 affinity 20／40，沒有 engine-gap（IMP-36、ADR 0062）。"""
        import tempfile as tf
        with tf.TemporaryDirectory() as d:
            for f in ('block.json', 'block.src.json'):
                with open(os.path.join(OUT, f), encoding='utf-8') as a, open(os.path.join(d, f), 'w', encoding='utf-8') as b:
                    b.write(a.read())
            r = world_life.convert_jobs(d)
        jobs = {e['id']: e for e in r['entries']}
        self.assertEqual([u for u in r['unresolved'] if u['class'] == 'engine-gap' and u['text'].startswith('employer：角色：')], [])
        roles = [e for e in jobs.values() if 'employer_role' in e]
        self.assertEqual(len(roles), 13)
        for e in roles:
            self.assertNotIn('employer', e)
            self.assertEqual(list(e['employer_role']), ['title'])
            self.assertEqual([s['need']['affinity'] for s in e['stages'][1:]], [20, 40][:len(e['stages']) - 1])
            self.assertIn('employer_role', r['src'][e['id']])
        self.assertEqual(jobs['jb_stitch_assistant']['employer'], 'npc_fengfeng')


class Im8CommissionOptions(unittest.TestCase):
    def test_options_are_the_design_text_without_added_period(self):
        r = commission_events.convert()
        texts = [o['text'] for e in r['entries'] for o in e['options']]
        self.assertEqual(texts, ['混在人群裡', '讓他走在人群裡', '順著他', '讓它拍'])


if __name__ == '__main__':
    unittest.main()
