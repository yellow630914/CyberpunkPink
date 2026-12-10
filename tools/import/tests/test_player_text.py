"""0at：玩家看得到的文字去掉設計書出處與開發註記（tools/import/player_text.py；dev/work/0at-data-dev-refs.md）。"""
import copy
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import player_text as pt  # noqa: E402

PACK = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(HERE))), 'engine', 'packs', 'base', 'pack.json')


class CleanText(unittest.TestCase):
    def test_paren_spec_ref(self):
        self.assertEqual(pt.clean_text('關燈（全場黑暗，COMBAT_SYSTEM 2.5 節），這一下不需要控制節點。'), '關燈（全場黑暗），這一下不需要控制節點。')
        self.assertEqual(pt.clean_text('擲重創（COMBAT_SYSTEM 第 6 節）。'), '擲重創。')

    def test_paren_keeps_real_part(self):
        self.assertEqual(pt.clean_text('衣角是牆外的構裝（拉住隊友：不移動；ITEMS 12 節的軟體零件，DOC-Q6）'), '衣角是牆外的構裝（拉住隊友：不移動）')
        self.assertEqual(pt.clean_text('一次長休就過完一次戒斷（QUESTS `rg_haze`；樣品一份三劑，一份算一件）'), '一次長休就過完一次戒斷（樣品一份三劑，一份算一件）')

    def test_provisional_and_ticket(self):
        self.assertEqual(pt.clean_text('費用 5 點（暫定，IMP-47）。'), '費用 5 點。')
        self.assertEqual(pt.clean_text('入口（⚠ 待補設施 id；街區是暫定的）。'), '入口。')

    def test_warning_sentence(self):
        s = '構裝體受到攻擊時，溢出的感載可以分一半給相鄰的一名隊友。⚠ 這一批不做：等使用者決定（ADR 0028 第九節第 3 題）。'
        self.assertEqual(pt.clean_text(s), '構裝體受到攻擊時，溢出的感載可以分一半給相鄰的一名隊友。')

    def test_see_prep_and_milestone(self):
        self.assertEqual(pt.clean_text('握握手。內海：— 輿論：—（日常，見「預備與日常」：半天辦一場握手會，入口是 M5-idol）'), '握握手。內海：— 輿論：—（日常：半天辦一場握手會）')
        self.assertEqual(pt.clean_text('自己動刀安裝義體（M4）。'), '自己動刀安裝義體。')

    def test_inline_ref(self):
        self.assertEqual(pt.clean_text('導流階照 MEDIA 4.1 節算：訂閱的位數減 3。'), '導流階：訂閱的位數減 3。')
        self.assertEqual(pt.clean_text('每回合的編輯點是 2＋樹階的一半，照 OPINION 4.3b。能用本樹的輿論技能。'), '每回合的編輯點是 2＋樹階的一半。能用本樹的輿論技能。')
        self.assertEqual(pt.clean_text('下巴的扣環扣得上 7.2 節的牽繩。'), '下巴的扣環扣得上牽繩。')
        self.assertEqual(pt.clean_text('她跳上皮卡，照 [COMBAT_SYSTEM](../systems/COMBAT_SYSTEM.md) 9.3 節進入機甲的強化狀態。'), '她跳上皮卡，進入機甲的強化狀態。')

    def test_pure_ref_sentence_dropped(self):
        self.assertEqual(pt.clean_text('用出：基準。連接：每回合對方 +1d6。DATA 3.3 節的範例。'), '用出：基準。連接：每回合對方 +1d6。')
        self.assertEqual(pt.clean_text('照 ENEMIES 4.5 節。'), '')
        self.assertEqual(pt.clean_text('照 ENEMIES 4.5 節。被控制類快駭命中時同樣只維持 1 回合。'), '被控制類快駭命中時同樣只維持 1 回合。')

    def test_dev_preface_sentence_and_fence(self):
        self.assertEqual(pt.clean_text('FIX-Q8（暫定）：「一週後才能再打」的寫法。7a 打輸時，立旗標。', code_ticks=False), '7a 打輸時，立旗標。')
        self.assertEqual(pt.clean_text('開場。 ```json {"a": 1} ``` 後面。'), '開場。 後面。')

    def test_item_noise_pack_code_sentences(self):
        s = ('誰都能用。沒有追蹤度的地方不能用（灰掉，原因「這裡沒有追蹤度。」）。探索端與戰鬥端的機制已做（M6-trace-scope）：探索時是 `use.effects` 全是 `net.trace` 的物品。'
             '物品資料已有（`it_noise_pack`：等級 I、價格 55、自由）。⚠ 資料的份量是 0，與右欄的 2 不一致')
        self.assertEqual(pt.clean_text(s, id_ticks=True), '誰都能用。沒有追蹤度的地方不能用（灰掉，原因「這裡沒有追蹤度。」）。')

    def test_untouched(self):
        for s in ('檢定 `1d20 ＋ mod(智識) ＋ 介面` 對防火牆。II 檢定 +2；III 停用兩回合', '一般的說明（沒有出處）。', '地下的 B2 層，M-40 的零件。', 'SKIN 換成這一套'):
            self.assertEqual(pt.clean_text(s, id_ticks=True), s)

    def test_idempotent(self):
        s = '關燈（全場黑暗，COMBAT_SYSTEM 2.5 節），照 OPINION 4.3b。'
        once = pt.clean_text(s)
        self.assertEqual(pt.clean_text(once), once)


class SignatureFill(unittest.TestCase):
    def test_fill_from_enemies_doc(self):
        e = {'name': '控制保護', 'text': '照 ENEMIES 4.5 節。'}
        self.assertTrue(pt.fill_signature(e, []))
        self.assertEqual(e['text'], '控制效果在首領身上最多 1 回合，之後免疫控制 1 回合。')

    def test_fill_keeps_trailing_text(self):
        e = {'name': '控制保護', 'text': '照 ENEMIES 4.5 節。被控制類快駭命中時同樣只維持 1 回合。'}
        self.assertTrue(pt.fill_signature(e, []))
        self.assertEqual(e['text'], '控制效果在首領身上最多 1 回合，之後免疫控制 1 回合。 被控制類快駭命中時同樣只維持 1 回合。')

    def test_no_doc_no_fill(self):
        e = {'name': '不存在的名字', 'text': '照 ENEMIES 4.5 節。'}
        self.assertFalse(pt.fill_signature(e, []))


class FormalPack(unittest.TestCase):
    """正式包（build_all 產出）裡玩家看得到的欄位沒有出處引用與開發註記。"""

    @classmethod
    def setUpClass(cls):
        with open(PACK, encoding='utf-8') as f:
            cls.content = json.load(f)['content']

    def _texts(self):
        for kind, paths in pt.FIELDS.items():
            for e in self.content.get(kind, []):
                for path in paths:
                    out = []
                    pt._walk(e, path.split('.'), lambda c, k: out.append(c[k]))
                    for t in out:
                        yield kind, e['id'], path, t

    def test_no_spec_refs(self):
        bad = [(k, i, p, t[:60]) for k, i, p, t in self._texts()
               if pt.RE_DOC_NUM.search(t) or pt.RE_LINK.search(t) or pt.RE_DEVID.search(t) or '⚠' in t or '```' in t]
        self.assertEqual(bad, [])

    def test_clean_is_fixed_point(self):
        c = copy.deepcopy(self.content)
        notes: list = []
        pt.clean_pack_content(c, notes)
        self.assertEqual(notes, [], '正式包再清一次還有東西被拿掉：build_all 沒有用最新的 player_text')

    def test_listed_items(self):
        items = {e['id']: e for e in self.content['item']}
        abil = {e['id']: e for e in self.content['ability']}
        for i in ('it_noise_pack', 'it_quest_admin_credential', 'it_quest_service_sheet_copy', 'it_quest_b2_culture_log', 'it_quest_oldnet_map',
                  'drug_soft_landing_sample', 'it_soda_can', 'it_beer_can'):
            self.assertNotIn('QUESTS', items[i]['desc'])
            self.assertNotIn('`', items[i]['desc'])
            self.assertTrue(items[i]['desc'])
        for i in ('sk_idol_handshake', 'sk_idol_sing_out'):
            self.assertNotIn('M5-idol', abil[i]['text'])
        self.assertNotIn('ADR', abil['sk_pilot_resonant_pilot']['net']['text'])

    def test_boss_signature_filled(self):
        for e in self.content['enemy']:
            for s in e.get('signature') or []:
                if isinstance(s, dict):
                    self.assertNotIn('照 ENEMIES', s.get('text', ''))
                    self.assertNotEqual(s.get('name'), '（原文備註）')

    def test_kept_fields_untouched(self):
        # 只給 AI／編輯器看的欄位不處理：npc.note 仍是匯入骨架的備註
        self.assertTrue(any('IMP-30' in (n.get('note') or '') for n in self.content['npc']))

    def test_placeholder_ticks_removed(self):
        content = {'event': [{'id': 'ev_x', 'stages': [{'options': [{'text': '隨它去，和 `$a` 做愛，`cash +30`。'}]}]}], 'defeat_event': []}
        pt.clean_pack_content(content)
        self.assertEqual(content['event'][0]['stages'][0]['options'][0]['text'], '隨它去，和 $a 做愛，`cash +30`。')
        for kind in ('event', 'defeat_event'):
            for e in self.content[kind]:
                self.assertNotRegex(json.dumps(e, ensure_ascii=False), r'`\$[a-z]')


if __name__ == '__main__':
    unittest.main()


class QuestDesignNote(unittest.TestCase):
    """0bl：任務點文字拆成玩家看的 text 與只給 AI 與編輯器看的 design_note。"""

    def test_sentence_with_id_moves(self):
        keep, moved = pt.split_design_text('夢露在後門抽菸。有 `fx_monroe_tape_seen` 時她多說一句。')
        self.assertEqual(keep, '夢露在後門抽菸。')
        self.assertEqual(moved, [('tick', '有 `fx_monroe_tape_seen` 時她多說一句。')])

    def test_paren_only_moves_paren(self):
        keep, moved = pt.split_design_text('你可以戴上晶片（加 `puppet_amnesia`，醒來只記得開始）或不戴。')
        self.assertEqual(keep, '你可以戴上晶片或不戴。')
        self.assertEqual(moved[0][1], '（加 `puppet_amnesia`，醒來只記得開始）')

    def test_bracket_unit_not_split(self):
        # 0bx：【退化…】整段（含【】）搬進 design_note，text 不留
        keep, moved = pt.split_design_text('她坐下來。【退化（`tendency:護士` 關掉）：她穿平常的衣服。】')
        self.assertEqual(keep, '她坐下來。')
        self.assertEqual(moved, [('degrade', '【退化（`tendency:護士` 關掉）：她穿平常的衣服。】')])
        keep, moved = pt.split_design_text('她坐下來。 【退化：沒有退化（女僕是穿著，不是題材）。】')
        self.assertEqual((keep, [c for c, _ in moved]), ('她坐下來。', ['degrade']))

    def test_origin_node_keeps_scene(self):
        # 0bx：流竄 AI 起源節點只搬代號，括號裡的場景描寫留給玩家
        keep, moved = pt.split_design_text('地點是牠的原點固定子網 `rg_tail_origin`（一間候診室，三百一十二張椅子，每張上面一張退訂確認單，都沒有簽）。')
        self.assertEqual(keep, '地點是牠的原點固定子網：一間候診室，三百一十二張椅子，每張上面一張退訂確認單，都沒有簽。')
        self.assertEqual(moved, [('tick', '`rg_tail_origin`')])

    def test_table_tail_moves(self):
        keep, moved = pt.split_design_text('她要你跟車。 委託副本「拖車」。類型：護送；主面：現實；三個階段：① 出發。')
        self.assertEqual(keep, '她要你跟車。')
        self.assertEqual(moved[0][0], 'table')
        keep, moved = pt.split_design_text('委託副本：竄改，主面內海，3 階段，戰敗事件 `arrest`。')
        self.assertEqual(keep, '')

    def test_account_name_kept(self):
        keep, moved = pt.split_design_text('@all_eyes 的聲音說：你好。')
        self.assertEqual((keep, moved), ('@all_eyes 的聲音說：你好。', []))

    def test_pass_and_empty(self):
        content = {'quest': [{'id': 'q', 'nodes': [
            {'id': '1', 'title': 'T', 'kind': 'story', 'text': '設 `a_b`。', 'success': {'text': '好'}},
            {'id': '2', 'title': 'U', 'kind': 'story', 'text': '敘事。有 `x_y` 時加一句。'}]}]}
        pt.clean_pack_content(content)
        n1, n2 = content['quest'][0]['nodes']
        self.assertNotIn('text', n1)
        self.assertEqual(n1['design_note'], '設 `a_b`。')
        self.assertEqual(n2['text'], '敘事。')
        self.assertEqual(n2['design_note'], '有 `x_y` 時加一句。')

    def test_formal_pack_player_text_clean(self):
        with open(PACK, encoding='utf-8') as f:
            quests = json.load(f)['content']['quest']
        bad = []
        for q in quests:
            for n in q['nodes']:
                for h, k, _ in pt._node_text_slots(n):
                    v = h.get(k)
                    if isinstance(v, str) and ('【退化' in v or pt._RE_TICK_ANY.search(v) or pt._RE_TABLE_HEAD.search(v) or pt._RE_COMMENT.search(v)):
                        bad.append((q['id'], n['id'], v[:50]))
        self.assertEqual(bad, [])


    def test_formal_pack_no_emptied_nodes_from_split(self):
        """0bx：被 0bl 搬空 text 的任務點都補了敘事：委託副本表或起源節點搬進 design_note 的點，text 不可以是空的。"""
        heads = ('委託副本', '委託內容', '護送', '討債', '竄改', '竊密', '奪取', '救援', '滅火', '獵溺', '挖角', '造勢', '地點是牠的原點')
        with open(PACK, encoding='utf-8') as f:
            quests = json.load(f)['content']['quest']
        empty = [(q['id'], n['id']) for q in quests for n in q['nodes']
                 if not n.get('text') and n.get('design_note', '').startswith(heads)]
        self.assertEqual(empty, [])
