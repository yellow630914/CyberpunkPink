"""0e2（A 案）：第一週 org_week1 的任務點與選項的字寫「中間人」的地方改成帶名字的代號 `$pc.fixer_npc`（引擎顯示與寫正文時換成名字）。

工單 dev/work/0e2-week1-fixer-name.md「A 案實作」。這個檔：
- 設計書：第一週 ①②③④（含「在旁邊看」的敘述）④a⑤⑥ 的字都寫了 `$pc.fixer_npc`，不再只寫「中間人」。
- 轉換器放行：dev_text／player_text 不把句子裡的 `$角色.屬性` 當開發字（`fixer_npc` 長得像 snake_case 代號）；真的開發字照舊抓。
- 建置結果：總包裡第一週這幾點的字帶著代號、沒有被當開發字拿掉、沒有搬進 design_note（環境變數 CPP_0E2_PACK 指到 scratchpad 的包；沒有包就跳過）。

最高準則：只處理我們自己內建的資料；玩家匯入的任務不經過這裡，引擎對匯入的任務走同一套換名字，不做任何內容處理。
"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
sys.path.insert(0, IMPORT)

import dev_text  # noqa: E402
import player_text  # noqa: E402

TOKEN = '$pc.fixer_npc'


def week1_section() -> list:
    with open(os.path.join(ROOT, 'docs', 'content', 'QUESTS.md'), encoding='utf-8') as f:
        lines = f.read().split('\n')
    a = next(i for i, l in enumerate(lines) if l.startswith('### 第一週（`org_week1_`'))
    b = next(i for i in range(a + 1, len(lines)) if lines[i].startswith('## '))
    return lines[a:b]


def week1_nodes() -> dict:
    """任務點的字（設計書「**任務點**」到「**結局**」之間，不含說明、備註與「帶潛：」那一行）：任務點編號 → 那一點的行。"""
    sec = week1_section()
    start = next(i for i, l in enumerate(sec) if l.startswith('**任務點**'))
    end = next(i for i, l in enumerate(sec) if l.startswith('**結局**'))
    nodes: dict = {}
    cur = None
    for l in sec[start:end]:
        m = re.match(r'^(\d+a?)\. \*\*', l)
        if m:
            cur = m.group(1)
        if cur and not l.lstrip().startswith(('帶潛：', '戰鬥：', '戰敗：', '成功：', '檢定：', '選項：')):
            nodes.setdefault(cur, []).append(l)
    return nodes


class Week1DesignText(unittest.TestCase):
    def test_every_node_names_the_fixer_by_token(self):
        """① ② ③ ④ ④a ⑤ ⑥：每一點的字都寫了 `$pc.fixer_npc`（④ 另有「在旁邊看」的敘述）。"""
        nodes = week1_nodes()
        self.assertEqual(sorted(nodes), ['1', '2', '3', '4', '4a', '5', '6'])
        for nid, ls in nodes.items():
            self.assertIn(TOKEN, '\n'.join(ls), f'第 {nid} 點的字沒有帶中間人的名字')

    def test_no_bare_fixer_noun_left_in_prose(self):
        """任務點的字裡不再有「中間人」當敘事裡的人稱（選項的名字「在旁邊看中間人打」是選項的身分，照舊）。"""
        for nid, ls in week1_nodes().items():
            for l in ls:
                text = l.replace('在旁邊看中間人打', '')
                self.assertNotIn('中間人', text, f'第 {nid} 點還有只寫「中間人」的字：{l.strip()[:30]}')

    def test_token_not_wrapped_in_ticks_or_after_the_noun(self):
        """代號單獨當那個人的稱呼（退路是「中間人」，所以不寫成「中間人 $pc.fixer_npc」，也不放反引號：反引號會原樣顯示給玩家）。"""
        for nid, ls in week1_nodes().items():
            body = '\n'.join(ls)
            self.assertNotIn('`' + TOKEN + '`', body)
            self.assertNotIn('中間人' + TOKEN, body)
            self.assertNotIn('中間人 ' + TOKEN, body)


class ConverterKeepsToken(unittest.TestCase):
    def test_sentence_keeps_fixer_name_token(self):
        """dev_text 不把句子裡的 `$pc.fixer_npc` 當開發字拿掉（括號裡的、緊貼中文的都一樣）。"""
        for s in ('第一個中間人（$pc.fixer_npc）說：你好。', '$pc.fixer_npc說有人替你寄放了東西。', '跟著$pc.fixer_npc的聲音下到第二層。'):
            new, moved = dev_text.clean_text(s, 'sentence')
            self.assertEqual(new, s)
            self.assertEqual(moved, [])

    def test_other_role_attribute_tokens_also_pass(self):
        """事件那套 `$a.faction` 一類的屬性代號、屬性帶底線的（`$pc.fixer_npc`、`$a.some_attr`）同樣放行。"""
        for s in ('$a.faction的人來了。', '$pc.corp的舊同事。', '$a.some_attr說話。', '$trigger.some_attr來了。'):
            new, moved = dev_text.clean_text(s, 'sentence')
            self.assertEqual(new, s)

    def test_regexes_skip_tokens_but_still_catch_real_dev_words(self):
        for rx in (dev_text.RE_SNAKE, player_text._RE_SNAKE):
            self.assertIsNone(rx.search('$pc.fixer_npc說'))
            self.assertIsNone(rx.search('（$a.some_attr）'))
            self.assertTrue(rx.search('見 fixer_npc 的說明'))        # 不是代號的屬性名還是開發字
            self.assertTrue(rx.search('旗標 org_week1_net 立起'))
            self.assertTrue(rx.search('$pc_fixer_npc'))              # 底線連著 $ 的不是「$角色.屬性」
        new, moved = dev_text.clean_text('$pc.fixer_npc說你好。旗標 org_week1_net 立起。', 'sentence')
        self.assertEqual(new, '$pc.fixer_npc說你好。')
        self.assertEqual(moved, ['旗標 org_week1_net 立起。'])

    def test_dev_patterns_for_0dm_scan_let_token_through(self):
        """test_0dm 的掃描用 dev_text.DEV_PATTERNS：代號不算 snake_case 的命中。"""
        for name, pat in dev_text.DEV_PATTERNS:
            self.assertIsNone(re.search(pat, '$pc.fixer_npc說你好。'), name)


PACK = os.environ.get('CPP_0E2_PACK') or os.path.join(IMPORT, 'out', 'all.pack.json')


@unittest.skipUnless(os.path.exists(PACK), '沒有建置結果')
class BuiltPack(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(PACK, encoding='utf-8') as f:
            pack = json.load(f)
        cls.week1 = next(q for q in pack['content']['quest'] if q['id'] == 'org_week1')
        # 主工作區的 out/ 可能是舊的（設計書改了之後還沒重建）：舊的沒有代號就跳過，用 CPP_0E2_PACK 指到 scratchpad 的建置
        cls.rebuilt = TOKEN in str(next(n for n in cls.week1['nodes'] if n['id'] == '4').get('text', ''))

    def setUp(self):
        if not self.rebuilt:
            self.skipTest('建置結果還是舊的（沒有 $pc.fixer_npc）；重建後再跑，或用 CPP_0E2_PACK 指到新的建置')

    def node(self, nid):
        return next(n for n in self.week1['nodes'] if n['id'] == nid)

    def test_nodes_keep_the_token_in_text(self):
        for nid in ('1', '2', '3', '4', '4a', '5', '6'):
            self.assertIn(TOKEN, self.node(nid).get('text', ''), f'第 {nid} 點的 text 沒有代號')

    def test_watch_option_text_keeps_the_token(self):
        opt = next(o for o in self.node('4')['options'] if o['label'] == '在旁邊看中間人打')
        self.assertIn(TOKEN, (opt.get('success') or {}).get('text', ''))

    def test_token_not_moved_to_design_note(self):
        """沒有被 player_text 當開發字搬進 design_note（design_note 只給 AI 與編輯器看）。"""
        for nid in ('1', '2', '3', '4', '4a', '5', '6'):
            self.assertNotIn(TOKEN, self.node(nid).get('design_note', ''), f'第 {nid} 點的代號被搬進了 design_note')

    def test_escort_by_unchanged(self):
        self.assertEqual(self.node('4a')['netfight']['escort']['by'], TOKEN)


if __name__ == '__main__':
    unittest.main()
