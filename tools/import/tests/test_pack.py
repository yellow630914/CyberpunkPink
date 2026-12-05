import json
import os
import shutil
import subprocess
import tempfile
import unittest

from lib import pack


class PackTest(unittest.TestCase):
    def test_manifest_field_order_and_sorted_kinds(self):
        p = pack.new_pack('t_pack', '測試', content={'npc': [{'id': 'a'}], 'enemy': [{'id': 'b', 'focus': 1.0, 'mix': 1.5}], 'faction': []},
                          author='x', adult=False, needs={'packs': ['rules']})
        txt = pack.pack_to_json(p)
        d = json.loads(txt)
        self.assertEqual(list(d), ['format', 'id', 'name', 'version', 'role', 'author', 'adult', 'needs', 'content'])
        self.assertEqual(list(d['content']), ['enemy', 'faction', 'npc'])
        self.assertTrue(txt.endswith('}\n'))
        self.assertIn('"focus": 1,', txt)        # 整數值的浮點數寫成整數（同 JS）
        self.assertIn('"mix": 1.5', txt)
        self.assertEqual(pack.manifest_problems(d), [])

    def test_remove_only_when_nonempty(self):
        p = pack.new_pack('t_pack', 'x', role='player', remove={'npc': ['z'], 'enemy': ['y']})
        d = json.loads(pack.pack_to_json(p))
        self.assertEqual(list(d['remove']), ['enemy', 'npc'])
        self.assertNotIn('remove', json.loads(pack.pack_to_json(pack.new_pack('t_pack', 'x', remove={}))))

    def test_manifest_problems_mirror_engine(self):
        bad = {'format': 'x', 'id': 'Bad Id', 'name': ' ', 'version': 0, 'role': 'nope', 'content': {'npc': {}}}
        probs = pack.manifest_problems(bad)
        for must in ('format 要是 cpp-worldpack。', 'id 要是小寫英文、數字與底線。', 'name 要是不空的文字。', 'version 要是正整數。', 'content.npc 要是一個陣列。'):
            self.assertIn(must, probs)
        self.assertTrue(any(p.startswith('role 要是') for p in probs))
        self.assertIn('id 不能用 core、rules、base：這幾個保留給內建的包。', pack.manifest_problems(pack.new_pack('core', 'x', role='player')))

    @unittest.skipUnless(shutil.which('node'), '沒有 node')
    def test_same_text_as_js_stringify(self):
        """和 JS 的 JSON.stringify(…, null, 2) 逐字相同（引擎 packToJson 的寫法）。"""
        p = pack.new_pack('t_pack', '測試', content={'enemy': [{'id': 'b', 'focus': 1.0, 'flee_below': 0.30, 'grades': [2, 3], 'desc': '「引號」\n換行 \\  ', 'empty': [], 'o': {}, 'n': None, 'neg': -0.5, 'big': 1e21}]})
        txt = pack.pack_to_json(p)
        js = subprocess.run(['node', '-e', "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>process.stdout.write(JSON.stringify(JSON.parse(s),null,2)+'\\n'))"],
                            input=txt, capture_output=True, text=True, encoding='utf-8', check=True).stdout
        self.assertEqual(js, txt)

    def test_write_kind_requires_src(self):
        with tempfile.TemporaryDirectory() as d:
            e = [{'id': 'a'}, {'id': 'b'}]
            src = {'a': {'doc': 'docs/x.md', 'section': 's', 'line': 3}}
            with self.assertRaises(ValueError):
                pack.write_kind(d, 'enemy', e, src, {'batch': 2})
            src['b'] = {'doc': 'docs/x.md', 'section': 's', 'line': 9}
            pack.write_kind(d, 'enemy', e, src, {'batch': 2, 'tool': 't'})
            es, s = pack.read_kind(d, 'enemy')
            self.assertEqual(es, e)
            self.assertEqual(list(s), ['_batch', 'a', 'b'])
            with self.assertRaises(ValueError):
                pack.write_kind(d, 'enemy', [{'id': 'a'}, {'id': 'a'}], src, {})
            with self.assertRaises(ValueError):
                pack.write_kind(d, 'enemy', [{'id': 'a'}, {'id': 'b'}], {**src, 'zzz': src['a']}, {})
            with self.assertRaises(ValueError):
                pack.write_kind(d, 'enemy', e, {'a': {'doc': 'x'}, 'b': src['b']}, {})


if __name__ == '__main__':
    unittest.main()
