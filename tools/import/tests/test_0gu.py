"""0gu：任務點的設計說明不進玩家文字（🔞 記號、「工單 … 設計備註」括號）；選項帶的標籤不當整條線的標籤；SITES 16 的設施種類對得上引擎規則包（0gw）。
（tools/import/player_text.py、tools/import/quests.py；dev/work/0gu-0gw.md）"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import player_text as pt  # noqa: E402
import quests as qz  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))


class AdultMark(unittest.TestCase):
    def test_strip_keeps_sentence(self):
        self.assertEqual(pt.strip_adult_mark('🔞 她在偏廳失態。'), '她在偏廳失態。')
        self.assertEqual(pt.strip_adult_mark('說完。🔞 一位契約人陪你一晚。'), '說完。一位契約人陪你一晚。')
        self.assertEqual(pt.strip_adult_mark('調查 DC 19／🔞 誘惑 DC 19'), '調查 DC 19／誘惑 DC 19')
        self.assertEqual(pt.strip_adult_mark('沒有記號。'), '沒有記號。')

    def test_pass_strips_text_but_not_label(self):
        content = {'quest': [{'id': 'q', 'nodes': [{
            'id': '1', 'title': 'T', 'kind': 'choice', 'text': '🔞 她破了色戒。',
            'options': [{'label': '🔞 代班', 'success': {'set_flags': ['f']}}, {'label': '別的', 'success': {'text': '🔞 好。'}}],
        }]}]}
        stat = pt.clean_pack_content(content)
        n = content['quest'][0]['nodes'][0]
        self.assertEqual(n['text'], '她破了色戒。')
        self.assertEqual(n['options'][0]['label'], '🔞 代班')   # 選項名字不動（0gu 不改 UI 的成人記號）
        self.assertEqual(n['options'][1]['success']['text'], '好。')
        self.assertGreaterEqual(stat['quest']['🔞 記號拿掉'], 2)


class WorkNote(unittest.TestCase):
    def test_plain_note_moves_to_design_note(self):
        content = {'quest': [{'id': 'q', 'nodes': [{
            'id': '1', 'title': 'T', 'kind': 'choice',
            'text': '他說得很慢。（工單 0gu 設計備註：關掉時只有婉拒；零的線讀這兩個旗標）她等你回答。',
            'options': [{'label': 'A', 'success': {'text': '你戴上晶片。（工單 0gu 設計備註：打工的收入 ×1.5）', 'set_flags': ['f']}}],
        }]}]}
        recs: list = []
        pt.clean_pack_content(content, None, recs)
        n = content['quest'][0]['nodes'][0]
        self.assertEqual(n['text'], '他說得很慢。她等你回答。')
        self.assertEqual(n['options'][0]['success']['text'], '你戴上晶片。')
        self.assertIn('關掉時只有婉拒', n['design_note'])
        self.assertIn('打工的收入 ×1.5', n['design_note'])
        self.assertTrue(any(r['moved'] and r['moved'][0]['kind'] == 'work_note' for r in recs))

    def test_note_only_text_is_dropped(self):
        content = {'quest': [{'id': 'q', 'nodes': [{'id': '1', 'title': 'T', 'kind': 'story', 'text': '（工單 0gu 設計備註：只有說明）'}]}]}
        pt.clean_pack_content(content)
        n = content['quest'][0]['nodes'][0]
        self.assertNotIn('text', n)
        self.assertIn('只有說明', n['design_note'])


class OptionScopedTag(unittest.TestCase):
    def test_option_sentences(self):
        for seg in ('選擇戴晶片時加 `puppet_amnesia`', '🔞 ① 的戴晶片選項帶 `puppet_amnesia`', '🔞 ④ 的簽約選項有一條橋權條款，帶 `contract_dom`', '② 的「買下來」帶 `contract_dom` 的可能（主角成為持約人）'):
            self.assertTrue(qz._OPTION_SCOPED_TAG.search(seg), seg)

    def test_line_sentences(self):
        for seg in ('🔞 `rogue:媽咪`、`tendency:溺愛`', '🔞 `rogue:鎖匠`、`tendency:禁慾`', '🔞 `adult_scene`（② 的一個選項，`tendency:束縛`）', '🔞 `rogue:嗷`、`tendency:獸`、`ntr`'):
            self.assertFalse(qz._OPTION_SCOPED_TAG.search(seg), seg)


class FacilityIds(unittest.TestCase):
    # 0gw：引擎規則包有、SITES 16 沒有的設施種類；這兩種 0gb 記為暫定（正式包當 clinic），要不要補列是設計決定
    KNOWN_PENDING = {'clinic_unlicensed', 'clinic_black'}

    def test_rules_types_are_in_sites_16(self):
        with open(os.path.join(ROOT, 'engine', 'data', 'rules', 'facility_types.json'), encoding='utf-8') as f:
            rules = {t['id'] for t in json.load(f)}
        with open(os.path.join(ROOT, 'docs', 'world', 'SITES.md'), encoding='utf-8') as f:
            doc = f.read()
        start = doc.index('## 16. 設施總表')
        end = doc.index('### 16.6')
        ids = set(re.findall(r'^\|[^|\n]*\|\s*`([a-z_]+)`\s*\|', doc[start:end], re.M))
        self.assertEqual(sorted(rules - ids - self.KNOWN_PENDING), [])
        self.assertIn('construct_store', ids)


if __name__ == '__main__':
    unittest.main()
