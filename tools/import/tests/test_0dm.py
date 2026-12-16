"""0dm：玩家看得到的資料文字不含開發字（反引號 id、snake_case 代號、暫定／待補／待平衡、AUDIT-／IMP-／DOC- 工單號、「DATA 14.4」這類規格引用）。

不變式：2922　玩家看得到的資料文字沒有開發字；樣式清單在 dev_text.DEV_PATTERNS，誤判的白名單在本檔 WHITELIST（每筆寫理由）。
工單：dev/work/0dm-dev-text-cleanup.md；清除的實作在 tools/import/dev_text.py（接在 player_text.clean_pack_content 的最後）。

- 單元：dev_text.clean_text 對工單清單裡的各種形狀。
- 掃描：讀轉換結果的總包（預設 tools/import/out/all.pack.json；環境變數 CPP_0DM_PACK 可指別的檔，總指揮重建前可指 scratchpad 的建置），
  對每一種內容的「玩家看得到的鍵」（name、text、desc、summary、title、label）逐筆比對樣式。
  不掃：design_note、note、lore_entry.content、comment（只給 AI 與編輯器看）、各種 key／id／旗標欄位（不是玩家看的字）。

最高準則：只檢查我們自己的內建資料；不碰玩家匯入的世界包與其處理。
"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import dev_text  # noqa: E402

PACK = os.environ.get('CPP_0DM_PACK') or os.path.join(IMPORT, 'out', 'all.pack.json')

CJK = re.compile(r'[\u4e00-\u9fff]')
PLAYER_KEYS = {'name', 'text', 'desc', 'summary', 'title', 'label'}
NOT_PLAYER_KEYS = {'design_note', 'note', 'content', 'comment', 'id', 'key'}

# 樣式：名稱 → 正規式（清單本身在 dev_text.DEV_PATTERNS，這裡再加上 0dg 清單提到的幾種寫法）
PATTERNS = [(n, re.compile(p)) for n, p in dev_text.DEV_PATTERNS] + [
    ('見 設計書名稱', re.compile(r'見\s*(?:QUESTS|ITEMS|NPCS|EVENTS|ENEMIES|DATA)\b')),
    ('數字待補', re.compile(r'數字待')),
]

# 誤判的白名單：(種類, id, 樣式名稱, 字) → 理由。字是比對到的那一段。
WHITELIST = {
    ('event', 'wa_col_xian_firstsight', '見 設計書名稱', '見 SKIN'): '選項「問初見 SKIN 的後面是誰」：SKIN 是遊戲裡的帳號名，「初見」是詞，不是「見 SKIN 節」的引用',
}


def player_strings(pack: dict):
    """逐筆走一種內容，吐 (種類, id, 路徑, 字)；只走玩家看得到的鍵。"""
    def walk(kind, eid, path, node):
        if isinstance(node, dict):
            for k, v in node.items():
                if k in NOT_PLAYER_KEYS:
                    continue
                if isinstance(v, str):
                    if k in PLAYER_KEYS:
                        yield kind, eid, f'{path}.{k}' if path else k, v
                else:
                    yield from walk(kind, eid, f'{path}.{k}' if path else k, v)
        elif isinstance(node, list):
            for i, v in enumerate(node):
                if isinstance(v, str):
                    continue   # 字串陣列（標籤、旗標、名字池）不是玩家讀的句子
                yield from walk(kind, eid, f'{path}[{i}]', v)

    for kind, entries in pack['content'].items():
        for e in entries:
            if kind == 'lore_entry':
                # 世界書：只有 name 玩家會看到；content、comment 只給 AI 與編輯器
                if isinstance(e.get('name'), str):
                    yield kind, e['id'], 'name', e['name']
                continue
            yield from walk(kind, e.get('id'), '', e)


def find_dev_text(pack: dict) -> list:
    hits = []
    for kind, eid, path, s in player_strings(pack):
        if not CJK.search(s):
            continue   # 沒有中文的字串不是句子（連動的 name 只有 id 的另列在工單，不在這裡）
        for name, rx in PATTERNS:
            for m in rx.finditer(s):
                if (kind, eid, name, m.group(0)) in WHITELIST:
                    continue
                hits.append((kind, eid, path, name, m.group(0), s[:60]))
    return hits


class CleanText(unittest.TestCase):
    """dev_text.clean_text：工單清單裡的各種形狀。"""

    def test_cm_sentence_moved_and_name_substituted(self):
        new, moved = dev_text.clean_text('那一場的遭遇預算 −1，而且違反 `no_collateral` 的機會變大。`cm_party_tonight` 在這個階段必定擲到。', 'clause')
        self.assertEqual(new, '那一場的遭遇預算 −1，而且違反「不准傷到旁人」的機會變大。')
        self.assertTrue(any('cm_party_tonight' in m for m in moved))

    def test_clause_mode_keeps_rest_of_sentence(self):
        # 0dv：`lethal` 設計書補了中文名（換成「致命打法」），這裡改用表上沒有名字的代號
        new, moved = dev_text.clean_text('平民在場：隱匿 +2；敵方也不用 `no_name_yet`。護送時更難被鎖定。', 'clause')
        self.assertEqual(new, '平民在場：隱匿 +2。護送時更難被鎖定。')
        self.assertEqual(moved, ['敵方也不用 `no_name_yet`。'])

    def test_paren_with_dev_removed(self):
        new, moved = dev_text.clean_text('時薪多五成（`cash +10`，按 6 一小時、兩小時算）。', 'sentence')
        self.assertEqual(new, '時薪多五成（按 6 一小時、兩小時算）。')
        self.assertEqual(len(moved), 1)

    def test_paren_all_dev_removed(self):
        new, _ = dev_text.clean_text('進行第 1 階段（拿到 city_watching）。', 'sentence')
        self.assertEqual(new, '進行第 1 階段。')

    def test_pending_balance_words(self):
        new, _ = dev_text.clean_text('獨特零件「甜口」（II，生體；契合 +2，數字待平衡）', 'clause')
        self.assertEqual(new, '獨特零件「甜口」（II，生體；契合 +2）')

    def test_formula_and_key_keep_text(self):
        new, moved = dev_text.clean_text('檢定 `1d20 ＋ mod(智識) ＋ 介面` 對防火牆。', 'sentence')
        self.assertEqual(new, '檢定 1d20 ＋ mod(智識) ＋ 介面 對防火牆。')
        self.assertEqual(moved, [])

    def test_state_name_keeps_text(self):
        new, _ = dev_text.clean_text('兩天的粥與床鋪就是 `吃飽了` 的來源。', 'sentence')
        self.assertEqual(new, '兩天的粥與床鋪就是吃飽了的來源。')

    def test_ticket_paren_removed(self):
        # 0ju：工單號開頭的括號備註整個拿掉（0js-A、0iu-B、0jn 這幾種寫法），括號外的句子原樣
        for note in ('（0js-A：本來不寫 at，左欄與備忘錄沒有地點、點了不帶路；補上半夢）', '(0iu-B：成人記號標在選項上)', '（0jn：事件在選的當下就排進去）', '（0cs-3C：加上家人）'):
            new, moved = dev_text.clean_text('回半夢找夢露，由你決定怎麼拿。' + note, 'sentence')
            self.assertEqual(new, '回半夢找夢露，由你決定怎麼拿。', note)
            self.assertEqual(moved, [note])
        # 括號開頭不是「工單號：」的不算（日期、一般括號、0 開頭的別的字）
        for ok in ('他說（0 號門）在北邊。', '（0cs-3）是舊的編號。', '（第 0js 天）。'):
            self.assertEqual(dev_text.clean_text(ok, 'sentence'), (ok, []))
        # 樣式清單也擋得住
        import re as _re
        hit = [n for n, p in dev_text.DEV_PATTERNS if _re.search(p, '本文（0js-A：備註）')]
        self.assertIn('開發評語或工單號', hit)

    def test_clean_text_unchanged(self):
        s = '引擎蓋打開，司機一直回頭看後面的路。@all_eyes 的聲音說，那三分鐘她想看。骨架是機械的。'
        self.assertEqual(dev_text.clean_text(s, 'sentence'), (s, []))

    def test_generic_ids_not_renamed(self):
        # `time` 在表上有別的意思：不換名字，整個括號裡的開發子句搬走
        new, _ = dev_text.clean_text('（第二天夜晚，`time` 推到夜晚）。小燈亮著。', 'sentence')
        self.assertNotIn('time', new)
        self.assertNotIn('推進', new)


class QuestEndingToDesignNote(unittest.TestCase):
    def test_reward_clauses_move_to_completing_node(self):
        content = {'quest': [{'id': 'q', 'nodes': [{'id': 'n1', 'success': {'complete': 'e1'}}],
                              'endings': [{'id': 'e1', 'summary': '沒有喝，含 `_name`', 'reward': {'text': '`wall -1`，夜后不再開口；旗標 `rg_x` 留著'}}]}]}
        notes, stat = [], {}
        dev_text.clean_content(content, notes, stat)
        q = content['quest'][0]
        self.assertEqual(q['endings'][0]['reward']['text'], '夜后不再開口')
        self.assertEqual(q['endings'][0]['summary'], '沒有喝')
        self.assertIn('wall -1', q['nodes'][0]['design_note'])
        self.assertIn('rg_x', q['nodes'][0]['design_note'])


class PackScan(unittest.TestCase):
    @unittest.skipUnless(os.path.exists(PACK), f'沒有轉換結果 {PACK}（先跑 build_all.py，或設 CPP_0DM_PACK）')
    def test_no_dev_text_in_player_fields(self):
        with open(PACK, encoding='utf-8') as f:
            pack = json.load(f)
        hits = find_dev_text(pack)
        self.assertEqual(hits, [], '玩家文字裡還有開發字（種類、id、路徑、樣式、字、原文前 60 字）：\n' + '\n'.join(map(str, hits[:40])))

    def test_scan_detects_dev_text(self):
        pack = {'content': {'quest': [{'id': 'q', 'summary': '含 `_name`', 'nodes': [{'id': 'n', 'text': '（數字待平衡）', 'design_note': '`ok_here` 暫定'}]}]}}
        hits = find_dev_text(pack)
        self.assertEqual({(h[2], h[3]) for h in hits}, {('summary', '反引號'), ('nodes[0].text', '開發評語或工單號'), ('nodes[0].text', '數字待補')})

    def test_whitelist_has_reasons(self):
        for key, why in WHITELIST.items():
            self.assertGreater(len(why), 8, key)


if __name__ == '__main__':
    unittest.main()
