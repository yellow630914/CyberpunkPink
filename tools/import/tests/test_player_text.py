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
        # 0km-W15：共鳴駕駛的內海欄不再 pending（沒有 net.text），說明併進能力本身的 text
        self.assertNotIn('ADR', abil['sk_pilot_resonant_pilot']['text'])

    def test_boss_signature_filled(self):
        for e in self.content['enemy']:
            for s in e.get('signature') or []:
                if isinstance(s, dict):
                    self.assertNotIn('照 ENEMIES', s.get('text', ''))
                    self.assertNotEqual(s.get('name'), '（原文備註）')

    def test_kept_fields_untouched(self):
        # 只給 AI／編輯器看的欄位不處理（0kj：npc.note 玩家也看得到，來源就不寫匯入備註；這裡只確認欄位沒被動過）
        self.assertFalse(any('IMP-30' in (n.get('note') or '') for n in self.content['npc']))

    def test_placeholder_ticks_removed(self):
        content = {'event': [{'id': 'ev_x', 'stages': [{'options': [{'text': '隨它去，和 `$a` 做愛。'}]}]}], 'defeat_event': []}
        pt.clean_pack_content(content)
        self.assertEqual(content['event'][0]['stages'][0]['options'][0]['text'], '隨它去，和 $a 做愛。')   # 0dm：句子裡的 `cash +30` 這種開發寫法由 dev_text 拿掉，這裡只看 $a 的反引號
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
            {'id': '2', 'title': 'U', 'kind': 'story', 'text': '敘事。有 `x_y` 時 DC −3。'}]}]}
        pt.clean_pack_content(content)
        n1, n2 = content['quest'][0]['nodes']
        self.assertNotIn('text', n1)
        self.assertEqual(n1['design_note'], '設 `a_b`。')
        self.assertEqual(n2['text'], '敘事。')
        self.assertEqual(n2['design_note'], '有 `x_y` 時 DC −3。')
        self.assertNotIn('text_if', n2)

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


class QuestTextIf(unittest.TestCase):
    """0by：「有 `旗標` 時，她說…」形狀固定的條件分支拆成 text_if（{ requires, text }）。"""

    def split(self, s):
        br: list = []
        keep, moved = pt.split_design_text(s, br)
        return keep, moved, br

    def test_single_flag_clause(self):
        keep, moved, br = self.split('她坐下來。有 `fc_x_end_a` 時，她說今年大家都平安。')
        self.assertEqual(keep, '她坐下來。')
        self.assertEqual(moved, [])
        self.assertEqual(br, [{'requires': {'flags': ['fc_x_end_a']}, 'text': '她說今年大家都平安。'}])

    def test_multi_clause_and_any_and_none(self):
        _, _, br = self.split('有 `a_1` 時，她笑了；有 `b_1` 或 `b_2` 時，她哭了；沒有 `c_1` 時，她不說話。')
        self.assertEqual(br, [
            {'requires': {'flags': ['a_1']}, 'text': '她笑了。'},
            {'requires': {'flags_any': ['b_1', 'b_2']}, 'text': '她哭了。'},
            {'requires': {'flags_none': ['c_1']}, 'text': '她不說話。'},
        ])

    def test_no_clause_means_flag_missing(self):
        _, _, br = self.split('有 `fx_m_pc` 時，她說圖有兩份；沒有時，她說圖在車隊手上就夠了。')
        self.assertEqual([b['requires'] for b in br], [{'flags': ['fx_m_pc']}, {'flags_none': ['fx_m_pc']}])
        # 「沒有時」前面不是單一旗標的「有」：不猜
        keep, moved, br = self.split('有 `a_1` 或 `a_2` 時，她笑；沒有時，她哭。')
        self.assertEqual(br, [])
        self.assertEqual(len(moved), 1)

    def test_subject_prefix_and_lead_with_quote(self):
        _, _, br = self.split('主角有 `rg_b_end` 時，那三個晚上都被排了行程；沒有時，碎片每晚到門口來接你。')
        self.assertEqual(len(br), 2)
        keep, moved, br = self.split('她問：「你聽得見我嗎？」有 `rg_e_sang` 時她說第一次想知道一個人聽是什麼感覺。')
        self.assertEqual(keep, '她問：「你聽得見我嗎？」')
        self.assertEqual(br[0]['requires'], {'flags': ['rg_e_sang']})

    def test_quote_inside_clause_keeps_semicolon_and_period(self):
        _, _, br = self.split('有 `a_1` 時，他說：「你是我唯一的；真的。」；有 `a_2` 時，他沒說話。')
        self.assertEqual(br[0]['text'], '他說：「你是我唯一的；真的。」')
        self.assertEqual(len(br), 2)

    def test_not_fixed_shapes_stay_in_design_note(self):
        for s in (
            '有 `a_1` 時 DC −3（主角拿得出第十四條）。',                       # 夾機制
            '有 `a_1` 時開場聲量 +2。',
            '有 `a_1` 時牌庫多一張「第十四條」（內幕）。',
            '有 `a_1` 時，她說好，並設 `a_2`。',                                 # 內容有代號
            '有 `a_1`、`a_2` 時，她笑了。',                                      # 頓號：且還是或，不猜
            '沒有 `a_1` 或 `a_2` 時，她笑了。',                                   # 全沒有還是其一沒有，不猜
            '有 `a_1`（女僕公會的線）時開場聲量 +2。',
            '談不成時他請主角下車；詩織有 `cp_s_onair` 時，她會自己下樓，開場風向 −1；不想打的話走「跟車回去」。',
            '有 `a_1` 時 ③ 直接知道方向。',
            '有 `a_1` 時，「給牠看」多給一段 footage。',
        ):
            keep, moved, br = self.split(s)
            self.assertEqual(br, [], s)
            self.assertEqual(keep, '', s)
            self.assertEqual(len(moved), 1, s)

    def test_without_collector_sentence_moves_whole(self):
        # 舊呼叫方式（不給 branches）：整句照舊搬進 design_note
        keep, moved = pt.split_design_text('夢露在後門抽菸。有 `fx_monroe_tape_seen` 時她多說一句。')
        self.assertEqual(moved, [('tick', '有 `fx_monroe_tape_seen` 時她多說一句。')])

    def test_all_or_nothing_per_sentence(self):
        # 一句裡有一段拆不了，整句都不拆（不會留一半在 design_note、一半進 text_if）
        _, moved, br = self.split('有 `a_1` 時，她笑了；有 `a_2` 時 DC −3。')
        self.assertEqual(br, [])
        self.assertEqual(len(moved), 1)

    def test_party_sentence(self):
        # v016-S6：「某人在隊上時，…」拆成 text_if；查不到人的名字不動
        c = {'npc': [{'id': 'npc_jo', 'name': '喬'}, {'id': 'npc_p', 'name': '潘妮'}], 'quest': [{'id': 'q', 'nodes': [
            {'id': '1', 'text': '十分鐘。潘妮在隊上時，她舉牌子。', 'success': {'text': '喬在隊上的話，她點頭。'}},
            {'id': '2', 'text': '喬在隊上時，她走進來；喬不在隊上時，黛比託你帶話。'},
            {'id': '3', 'text': '路人在隊上時，他笑。'},
            {'id': '4', 'text': '潘妮在隊上時，她問你；'}]}]}
        pt._quest_design_note_pass(c, [], {}, None)
        n = c['quest'][0]['nodes']
        self.assertEqual(n[0]['text'], '十分鐘。')
        self.assertEqual(n[0]['text_if'], [{'requires': {'allies': ['npc_p']}, 'text': '潘妮舉牌子。'}])
        self.assertEqual(n[0]['success'], {'text_if': [{'requires': {'allies': ['npc_jo']}, 'text': '喬點頭。'}]})
        self.assertNotIn('text', n[1])
        self.assertEqual(n[1]['text_if'], [{'requires': {'allies': ['npc_jo']}, 'text': '喬走進來。'},
                                           {'requires': {'all': [{'kind': 'not', 'of': {'kind': 'in_party', 'who': 'npc_jo'}}]}, 'text': '黛比託你帶話。'}])
        self.assertEqual(n[2], {'id': '3', 'text': '路人在隊上時，他笑。'})
        self.assertEqual(n[3]['text_if'][0]['text'], '潘妮問你。')

    def test_pass_writes_text_if_after_text_and_not_in_extra(self):
        content = {'quest': [{'id': 'q', 'nodes': [{
            'id': '1', 'title': 'T', 'kind': 'choice', 'text': '敘事。有 `x_y` 時，她說好；沒有時，她說不好。',
            'success': {'text': '結果。有 `x_y` 時，她笑了。', 'set_flags': ['f']},
            'options': [{'label': 'A', 'text': '說明。有 `x_y` 時，她點頭。', 'success': {'set_flags': ['g']}}],
            'extra': [{'text': '反應。有 `x_y` 時，她笑了。', 'set_flags': ['h']}],
        }]}]}
        pt.clean_pack_content(content)
        n = content['quest'][0]['nodes'][0]
        self.assertEqual(n['text'], '敘事。')
        self.assertEqual(n['text_if'], [{'requires': {'flags': ['x_y']}, 'text': '她說好。'}, {'requires': {'flags_none': ['x_y']}, 'text': '她說不好。'}])
        self.assertEqual(list(n).index('text_if'), list(n).index('text') + 1)
        self.assertEqual(n['success']['text'], '結果。')
        self.assertEqual(n['success']['text_if'], [{'requires': {'flags': ['x_y']}, 'text': '她笑了。'}])
        self.assertEqual(n['options'][0]['text_if'], [{'requires': {'flags': ['x_y']}, 'text': '她點頭。'}])
        # extra（隊友的反應）沒有 text_if 欄位：整句照舊搬進 design_note
        self.assertNotIn('text_if', n['extra'][0])
        self.assertEqual(n['extra'][0]['text'], '反應。')
        self.assertIn('有 `x_y` 時，她笑了。', n['design_note'])
        self.assertNotIn('她說好', n.get('design_note', ''))

    def test_emptied_text_keeps_text_if(self):
        content = {'quest': [{'id': 'q', 'nodes': [{'id': '1', 'title': 'T', 'kind': 'story', 'text': '有 `x_y` 時，她笑了。'}]}]}
        pt.clean_pack_content(content)
        n = content['quest'][0]['nodes'][0]
        self.assertNotIn('text', n)
        self.assertEqual(n['text_if'][0]['text'], '她笑了。')
        self.assertNotIn('design_note', n)

    def test_formal_pack_text_if_shape(self):
        """正式包：text_if 只有 requires（flags／flags_any／flags_none／allies／all）與乾淨的 text；text 與 design_note 都不再留已拆出的句子。"""
        with open(PACK, encoding='utf-8') as f:
            quests = json.load(f)['content']['quest']
        nodes = clauses = 0
        bad = []
        for q in quests:
            for n in q['nodes']:
                holders = [(n, '')] + [(n[b], b) for b in ('success', 'fail', 'alt') if isinstance(n.get(b), dict)]
                for o in n.get('options') or []:
                    holders.append((o, 'option'))
                    holders += [(o[b], 'option.' + b) for b in ('success', 'fail', 'alt') if isinstance(o.get(b), dict)]
                for h, where in holders:
                    items = h.get('text_if')
                    if items is None:
                        continue
                    nodes += 1
                    clauses += len(items)
                    for it in items:
                        ok = set(it) == {'requires', 'text'} and set(it['requires']) <= {'flags', 'flags_any', 'flags_none', 'allies', 'all'} \
                            and it['text'].strip() != '' and not pt._RE_TICK_ANY.search(it['text']) and not pt._RE_SNAKE.search(it['text']) \
                            and not pt._RE_BR_DESIGN.search(it['text']) and not pt._RE_COMMENT.search(it['text'])
                        if not ok:
                            bad.append((q['id'], n['id'], where, it))
                    if where == '' and h.get('text') and pt.split_branch_sentence(h['text']):
                        bad.append((q['id'], n['id'], 'text 還留著分支句'))
        self.assertEqual(bad, [])
        # 盤點數字（0by）：20 個點、41 段；0da 加 bq_rin_1（任務點、2 段）與 cp_shiori 4a「談條件」的失敗結果（2 段）→ 22 個點、45 段；0dp-3 加 oth_tower9 ⑪「那盞燈」（1 個點、1 段）→ 23 個點、46 段；0dp-5 加 oth_graduation ①④⑤⑦⑧（5 個點、6 段）→ 28 個點、52 段；0dp-7 加 oth_dolly ⑤「傳教所的後門」（1 個點、1 段）→ 29 個點、53 段；0dp-5b 加 oth_blast（6 個點、11 段）→ 35 個點、64 段；0dp-6c 加 end_tape ④⑧⑨（3 個點、7 段）→ 38 個點、71 段；0ja 母帶 ⑧ 加有／沒有「end_fest_arashi_secret」兩段（同一個點）→ 38 個點、73 段；0ja 畢業 ④ 加「hoko_message_carried」一段（同一個點）→ 38 個點、74 段；0jb 加 fc_nora 3a、3b「三毛送食物進九號塔」各一段（2 個點、2 段）→ 40 個點、76 段；第三波內容修正（0me、0mf）把寫在註記裡的分支改成照條件顯示 → 48 個點、89 段；fix-v016 S6 加「某人在隊上時」與槿的第二段 → 59 個點、102 段；v0.1.7 F3、F6、F7、F9（決定 7、17：文字照狀態分開寫）→ 67 個點、115 段；改轉換器或設計書時跟著改
        self.assertEqual((nodes, clauses), (67, 115))

    def test_formal_pack_known_examples(self):
        with open(PACK, encoding='utf-8') as f:
            quests = {q['id']: q for q in json.load(f)['content']['quest']}
        rosa = [n for n in quests['bq_rosa']['nodes'] if n['id'] == 'bq_rosa_1'][0]
        self.assertEqual([c['requires'] for c in rosa['text_if']], [{'flags': ['fc_honey_end_elders']}, {'flags': ['fc_honey_end_sister']}])
        self.assertEqual(rosa.get('design_note'), '〔額外 1〕 沒有成人場景。')   # 0h1：「沒有成人場景」備註搬進 design_note，其餘沒有設計說明
        # cp_shiori 4a（0da）：DC 的加減進選項的 check.dc_if，節點本身的 DC 句與開場風向留在 design_note，台詞分支在「談條件」的失敗結果
        shiori = [n for n in quests['cp_shiori']['nodes'] if n['id'] == '4a'][0]
        self.assertNotIn('text_if', shiori)
        self.assertIn('有 `cp_shiori_policy` 時 DC −3', shiori['design_note'])
        self.assertEqual(len(shiori['options'][0]['check']['dc_if']), 11)
        self.assertEqual(len(shiori['options'][0]['fail']['text_if']), 2)
        rin = [n for n in quests['bq_rin']['nodes'] if n['id'] == 'bq_rin_1'][0]
        self.assertEqual(rin['text_if'][1]['requires'], {'flags_any': ['fc_tokko_end_eighth_kasumi', 'fc_tokko_end_eighth_yours']})
