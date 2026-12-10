"""0e2：第一週 org_week1 的文字只寫「中間人」，AI 替中間人編名字（測試 session N5）。

結論（工單 dev/work/0e2-week1-fixer-name.md）：任務的字目前換不了名字——引擎只在事件（director 的 fillNames）換 $a／$pc.<屬性>，
任務點與選項的 text 不換；任務選項的 label 只換 `$pc`（causeOfOption）。所以設計書 QUESTS.md 沒有改（寫了 `$pc.fixer_npc` 玩家會直接讀到代號），
改引擎要總指揮決定（不動 engine/src）。這個檔：
- 盤點：第一週 ①～⑥ 哪些地方只寫「中間人」（引擎做好之後要一併改的清單；清單變了會在這裡擋住，提醒更新工單）。
- 預告：轉換器現在會把句子裡的 `（$pc.fixer_npc）` 當開發字拿掉（dev_text），引擎做好之後這一條要先放行；用 expectedFailure 記著，轉綠時（unexpected success）就是該拿掉標記。

最高準則：只處理我們自己內建的資料。
"""
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
sys.path.insert(0, IMPORT)

import dev_text  # noqa: E402


def week1_section() -> list:
    with open(os.path.join(ROOT, 'docs', 'content', 'QUESTS.md'), encoding='utf-8') as f:
        lines = f.read().split('\n')
    a = next(i for i, l in enumerate(lines) if l.startswith('### 第一週（`org_week1_`'))
    b = next(i for i in range(a + 1, len(lines)) if lines[i].startswith('## '))
    return lines[a:b]


class Week1FixerInventory(unittest.TestCase):
    def test_nodes_that_say_only_fixer(self):
        """任務點與選項的字裡寫「中間人」的行（不含說明、備註）：① ② ③ ④（敘述選項）④a ⑤ ⑥。"""
        sec = week1_section()
        start = next(i for i, l in enumerate(sec) if l.startswith('**任務點**'))
        end = next(i for i, l in enumerate(sec) if l.startswith('**結局**'))
        nodes = {}
        cur = None
        for l in sec[start:end]:
            m = re.match(r'^(\d+a?)\. \*\*', l)
            if m:
                cur = m.group(1)
            if cur and '中間人' in l and not l.lstrip().startswith(('帶潛：', '- 起始夥伴')):
                nodes.setdefault(cur, []).append(l.strip()[:20])
        self.assertEqual(sorted(nodes), ['1', '2', '3', '4', '4a', '5', '6'])

    def test_no_name_token_in_prose_yet(self):
        sec = '\n'.join(week1_section())
        start = sec.index('**任務點**')
        body = sec[start:sec.index('**備註**')]
        # 帶潛那一行的 `$pc.fixer_npc` 是 by 的值，不在敘事裡；敘事裡還沒有名字的代號
        prose = '\n'.join(l for l in body.split('\n') if not l.strip().startswith('帶潛：'))
        self.assertNotIn('$pc.fixer_npc', prose)


class ConverterKeepsToken(unittest.TestCase):
    @unittest.expectedFailure
    def test_sentence_keeps_fixer_name_token(self):
        """引擎支援任務文字換名字之後，轉換器要放行句子裡的 $pc.fixer_npc（現在被 dev_text 當開發字拿掉）。"""
        new, moved = dev_text.clean_text('第一個中間人（$pc.fixer_npc）說：你好。', 'sentence')
        self.assertIn('$pc.fixer_npc', new)


if __name__ == '__main__':
    unittest.main()
