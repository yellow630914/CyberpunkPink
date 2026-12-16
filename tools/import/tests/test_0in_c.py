# 不變式 3255（dev/work/0in-c.md 第三節）。
"""0in-C：任務日誌的玩家文字不含設計說明（DC、選項設計、規則備註）。工單 dev/work/0in-c.md。
來源 docs/content/QUESTS.md、BOND_QUESTS.md 把設計句子用「（工單 0in 設計備註：…）」圈起來，轉換器（player_text._quest_work_note_pass）搬進 design_note。
"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import player_text as pt  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')

# 設計關鍵字（DC、「檢定」、I 級照規格留在玩家文字，不在清單裡；DECISIONS 2026-12-11）。
DESIGN_WORDS = [
    (r'擇一|二擇一', '擇一'),
    (r'三選一(?!檢定)', '三選一'),
    (r'兩個選項', '兩個選項'),
    (r'同樣的[三二兩]個選項', '同樣的三個選項'),
    (r'這個選項|選項關閉', '這個選項（關閉）'),
    (r'新手期', '新手期'),
    (r'好感決定', '好感決定'),
    (r'見本節', '見本節'),
    (r'第 \d+ 步多一個選項', '第 N 步多一個選項'),
    (r'任務點的場景', '任務點的場景'),
    (r'這一點觸發|從事件表裡拿掉', '這一點觸發'),
    (r'照原本|原文寫', '照原本／原文寫'),
    # 0is-B（不變式（待編號），dev/work/0is-b.md）：規則句、機率、旗標與導演這類寫給設計的詞。清單與 engine 的 0in-c-quest-design-note.test.ts 相同。
    (r'擲', '擲（另擲、她擲、結帳時擲）'),
    (r'失敗照「', '失敗照「…」走'),
    (r'照第.{1,3}行', '照第 N 行'),
    (r'算完成|仍算', '仍算完成'),
    (r'照走|照給', '照走／照給'),
    (r'下限|不低於', '下限／不低於'),
    (r'事件導演', '事件導演'),
    (r'不進場景|沒有場景', '不進場景／沒有場景'),
    (r'用得到', '夜課用得到'),
    (r'權重|計數器', '權重／計數器'),
    (r'沒有標籤時|標籤不變', '沒有標籤時'),
    (r'\d+ 天冷卻|冷卻變', '冷卻天數'),
    (r'數值照|這一版|只給 AI', '數值照／這一版／只給 AI'),
]

# 白名單：先把這些片段從文字拿掉再檢查。每條要有理由，而且要真的在包裡用到（test_allow_list_is_used 擋死條目）。
ALLOW = [
    (r'[IV]+ 級委託報酬[上下]限', '「II 級委託報酬下限」是規格的金額級距（DECISIONS 2026-12-11：I～V 級與 DC 照規格留在玩家文字），不是設計說明。'),
]


def _texts(o, out):
    if isinstance(o, list):
        for v in o:
            _texts(v, out)
    elif isinstance(o, dict):
        for k, v in o.items():
            if k == 'text' and isinstance(v, str):
                out.append(v)
            elif k not in ('design_note', 'check'):
                _texts(v, out)


class QuestPlayerText(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(PACK, encoding='utf-8') as f:
            cls.quests = json.load(f)['content']['quest']

    def test_no_design_words_in_player_text(self):
        bad = []
        for q in self.quests:
            for n in q['nodes']:
                out: list = []
                _texts(n, out)
                for t in out:
                    for allow, _why in ALLOW:
                        t = re.sub(allow, '', t)
                    for pat, name in DESIGN_WORDS:
                        if re.search(pat, t):
                            bad.append(f'{q["id"]}/{n["id"]} [{name}] {t[:50]}')
        self.assertEqual(bad, [])

    def test_allow_list_is_used(self):
        # 0is-B（不變式（待編號））：白名單每條有理由、真的用到
        texts: list = []
        for q in self.quests:
            for n in q['nodes']:
                _texts(n, texts)
        for pat, why in ALLOW:
            self.assertGreater(len(why), 10, pat)
            self.assertTrue(any(re.search(pat, t) for t in texts), f'白名單沒用到：{pat}')

    def test_0is_b_rule_sentences_moved_to_design_note(self):
        # 0is-B（不變式（待編號））：規則句進 design_note、敘事留在 text
        by = {(q['id'], n['id']): n for q in self.quests for n in q['nodes']}
        for key, frag in [(('fc_nectar', '2'), '沉溺不低於下限'), (('rg_hands', '4'), '另擲 10%'), (('rg_lock', '4'), '深時 DC −3'),
                          (('rg_onemore', '5'), '照第十四行'), (('rg_roam', '4'), '事件導演'), (('rg_onair', '5'), '主角所在的區'),
                          (('rg_treat', '4'), '失敗仍算完成'), (('fc_chrome', '2'), '關掉相關細項時'), (('rg_mommy', '1'), '沒有標籤時'),
                          (('cp_mashiro', '3'), '敵對值下限取消'), (('pth_idol', '4'), '人氣的上限 100'), (('fc_nectar', '2c'), '線照走')]:
            self.assertIn(frag, by[key].get('design_note', ''), key)
        lock = [o for o in by[('rg_lock', '4')]['options'] if o['label'] == '請牠讓你進門'][0]
        self.assertIn('你說服她', lock['fail']['text'])
        self.assertEqual(lock['check']['dc'], 19)
        self.assertEqual(lock['adult_scene']['when'], 'success')

    def test_moved_notes_land_in_design_note(self):
        notes = {(q['id'], n['id']): n.get('design_note', '') for q in self.quests for n in q['nodes']}
        for key, frag in [(('org_hive', '3'), '好感決定'), (('org_hive', '3b'), '新手期'), (('fd_lian', '4'), '兩個選項結果相同'),
                          (('rg_tail', '3a'), '同樣的三個選項'), (('bq_nana', 'bq_nana_2a'), '進第 3 步的時候多一個選項')]:
            self.assertIn(frag, notes[key], key)

    def test_node_text_stays_narrative(self):
        by = {(q['id'], n['id']): n for q in self.quests for n in q['nodes']}
        self.assertEqual(by[('org_hive', '3')]['text'], '控制板在兩個野良的扒手手上，他們把它當成能賣錢的廢料。')
        self.assertTrue(by[('org_hive', '3b')]['text'].startswith('拿回控制板之後，何伯在電梯機房等你'))


class Marker(unittest.TestCase):
    def test_marker_moves_to_design_note(self):
        content = {'quest': [{'id': 'q', 'nodes': [{
            'id': '1', 'title': 'T', 'kind': 'choice',
            'text': '他說得很慢。（工單 0in 設計備註：兩個選項結果相同；這個選項關閉）她等你回答。',
            'options': [{'label': 'A', 'success': {'text': '你點頭。（工單 0in 設計備註：這個選項關閉）', 'set_flags': ['f']}}],
        }]}]}
        pt.clean_pack_content(content)
        n = content['quest'][0]['nodes'][0]
        self.assertEqual(n['text'], '他說得很慢。她等你回答。')
        self.assertEqual(n['options'][0]['success']['text'], '你點頭。')
        self.assertIn('兩個選項結果相同', n['design_note'])
        self.assertIn('這個選項關閉', n['design_note'])

    def test_source_docs_use_marker(self):
        for name in ('QUESTS.md', 'BOND_QUESTS.md'):
            with open(os.path.join(ROOT, 'docs', 'content', name), encoding='utf-8') as fh:
                s = fh.read()
            for m in re.finditer(r'（工單 0in 設計備註：([^（）()]*)）', s):
                self.assertTrue(m.group(1).strip())


if __name__ == '__main__':
    unittest.main()
