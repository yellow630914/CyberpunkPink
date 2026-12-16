"""IMP-51：世界書「揭露後」條目（lore_build.py 的 build_reveal；lore/reveal_gates.json）。

揭露條目 81 條：content 是 prose.json reveal 的原文一字不改；key 同公開條目；gate.flags 寫 story:<旗標>；
對不到旗標的 4 條（0db 補了千歲一條、0dp-1 補了家規、正嗣、阿徹、約拿、西奧五條）mode off、沒有 gate。不審核：沒有 adult、topics、tasks，沒有刪句子。
沒有 out/（lore.todo.json、lore.skeleton.json）時整組略過。
"""
import json
import os
import sys
import tempfile
import unittest

from tests.helpers import IMPORT

sys.path.insert(0, IMPORT)
import lore_build  # noqa: E402

OUT = os.path.join(IMPORT, 'out')
HAVE_OUT = all(os.path.exists(os.path.join(OUT, f)) for f in ('lore.todo.json', 'lore.skeleton.json', 'quest.json'))
BASES = {'design', 'line', 'bond', 'os', 'near', 'none'}
NOT_SET_YET: set[str] = set()     # 2026-12-06 DOC-Q6 之後 cp_mugi、cp_cheng 都進包了，旗標都有人立


@unittest.skipUnless(HAVE_OUT, '沒有 out/（先跑 python3 -I tools/import/build_all.py）')
class RevealTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = lore_build.build(OUT)
        cls.pub = cls.r['entries']
        cls.rev = cls.r['reveal_entries']
        cls.prose = lore_build.load_json(lore_build.PROSE)['entries']
        cls.revealed = [p for p in cls.prose if p.get('reveal')]
        cls.gates = lore_build.load_json(lore_build.REVEAL_GATES)['gates']
        cls.known = lore_build.flags_set_by_pack(OUT)

    def test_counts_ids_uids(self):
        self.assertEqual(len(self.rev), 81)
        self.assertEqual(len(self.pub), 247)          # 公開條目不變
        self.assertEqual([e['id'] for e in self.rev], [f'lore_secret_{i:03d}' for i in range(1, 82)])
        self.assertEqual([e['uid'] for e in self.rev], list(range(1248, 1248 + 81)))
        self.assertEqual(self.r['bad'], [])
        self.assertEqual(self.r['reveal_stats']['total'], 81)

    def test_content_is_reveal_verbatim_no_censoring(self):
        for e, p in zip(self.rev, self.revealed):
            self.assertEqual(e['content'], p['reveal'], e['id'])
            cpp = e['extensions']['cpp']
            for k in ('adult', 'topics', 'tasks', 'brief', 'variants'):
                self.assertNotIn(k, cpp, e['id'])
            for k in ('constant', 'disable', 'order'):
                self.assertNotIn(k, e, e['id'])

    def test_keys_same_as_public(self):
        pub = {s['ref']: s for s in self.r['specs']}
        for sp, p in zip(self.r['reveal_specs'], self.revealed):
            pubspec = pub[p['ref']]
            self.assertEqual(sp['key'], pubspec['key'])
            self.assertEqual(sp['keysecondary'], pubspec['keysecondary'])
        # 揭露文字不在公開條目裡
        blob = '\n'.join(e['content'] for e in self.pub)
        for p in self.revealed:
            self.assertNotIn(p['reveal'].split('\n')[0], blob, p['ref'])

    def test_gates_file_covers_exactly_the_reveals(self):
        self.assertEqual(set(self.gates), {p['ref'] for p in self.revealed})
        for ref, g in self.gates.items():
            self.assertIn(g['basis'], BASES, ref)
            self.assertTrue(g['note'].strip(), ref)
            self.assertEqual(g['tentative'], g['basis'] != 'design', ref)
            self.assertEqual(g['basis'] == 'none', g['flags'] == [], ref)
            for f in g['flags']:
                self.assertNotIn(':', f, ref)               # 檔裡不寫 story:（引擎加）
                self.assertRegex(f, r'^[a-z][a-z0-9_]*$', ref)

    def test_gate_written_for_engine(self):
        mapped = off = 0
        for e, p in zip(self.rev, self.revealed):
            g = self.gates[p['ref']]
            cpp = e['extensions']['cpp']
            if g['flags']:
                mapped += 1
                self.assertEqual(cpp['mode'], 'keyword', e['id'])
                self.assertEqual(cpp['gate'], {'flags': ['story:' + f for f in g['flags']]}, e['id'])
                self.assertTrue(e['key'], e['id'])
            else:
                off += 1
                self.assertEqual(cpp['mode'], 'off', e['id'])
                self.assertNotIn('gate', cpp, e['id'])
        self.assertEqual((mapped, off), (81, 0))   # 0dp6a：嵐（NPCS:2431）補了 end_fest_arashi_secret，不再有 off 的秘密；0dp-4：宵、諾瓦補了 end_wall_yoi_secret、end_wall_nova_secret；0db：千歲（NPCS:966）補了 fc_hizakura_pick_tested；0dp-1：家規、正嗣、阿徹、約拿、西奧補了旗標；0dp-3：何伯補了 oth_tower9_hebo_secret

    def test_every_flag_is_set_by_pack_or_listed(self):
        used = {f for g in self.gates.values() for f in g['flags']}
        missing = {f for f in used if f not in self.known}
        self.assertEqual(missing, NOT_SET_YET)
        listed = {u['flag'] for u in self.r['unresolved'] if u['kind'] == 'reveal-flag-not-set'}
        self.assertEqual(listed, NOT_SET_YET)
        self.assertEqual(len([u for u in self.r['unresolved'] if u['kind'] == 'reveal-no-flag']), 0)   # 0dp6a：嵐接上了旗標

    def test_design_named_secret_flags(self):
        """設計書自己命名的 *_secret 旗標：十個夥伴的線、久我、千早、紅綃。"""
        by_ref = {r: g for r, g in self.gates.items()}
        design = {r for r, g in by_ref.items() if g['basis'] == 'design'}
        self.assertEqual(len(design), 16)
        named = {f for r in design for f in by_ref[r]['flags'] if f.endswith('_secret')}
        self.assertTrue({'cp_jo_secret', 'cp_ray_secret', 'cp_yuzu_secret', 'cp_rei_secret', 'fx_chihaya_secret', 'fx_kuga_secret', 'fc_rouge_hx_secret'} <= named)

    def test_bond_flags_are_last_step(self):
        for ref, g in self.gates.items():
            if g['basis'] == 'bond':
                (f,) = g['flags']
                qid, n = f.rsplit('_', 1)
                self.assertTrue(qid.startswith('bq_') and n.isdigit(), f)
                self.assertNotIn(f'{qid}_{int(n) + 1}', self.known, f)       # 後面沒有下一步

    def test_src_has_location_and_gate(self):
        for e in self.rev:
            s = self.r['reveal_src'][e['id']]
            self.assertTrue(s['doc'].startswith('docs/world/') and s['section'] and s['line'] > 0, e['id'])
            self.assertIn(s['gate']['basis'], BASES)
            self.assertIn(s['ref'].removesuffix('#reveal'), self.gates)

    def test_write_outputs_has_both(self):
        with tempfile.TemporaryDirectory() as tmp:
            lore_build.write_outputs(self.r, tmp)
            got = lore_build.load_json(os.path.join(tmp, 'lore_entry.json'))
            self.assertEqual(len(got), 247 + 81)
            self.assertEqual(got[-81:], self.rev)
            src = lore_build.load_json(os.path.join(tmp, 'lore_entry.src.json'))
            self.assertIn('lore_secret_081', src)
            un = lore_build.load_json(os.path.join(tmp, 'lore_entry.unresolved.json'))
            self.assertEqual(un['reveal_stats']['off'], 0)   # 0dp6a：嵐也接上了旗標

    def test_run_twice_same(self):
        again = lore_build.build(OUT)
        self.assertEqual(again['reveal_entries'], self.rev)


if __name__ == '__main__':
    unittest.main()
