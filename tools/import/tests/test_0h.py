"""0h0、0h1、0h2（dev/work/0h0-0h1-0h2.md）。
0h0：fc_hizakura／fc_eden 的成人選項只標選項、整條線不帶標籤；歡場代班選項與其餘三條不動（規格沒有單一標籤可掛）。
0h1：任務文字裡的設計字（旗標、線讀、沒有成人場景、AI 寫…）搬進 design_note；「玩家」→「你」；事件選項的「問他／陪他／跟他」→「對方」。
0h2：罐裝咖啡（食物、價 5、超商固定上架）；ev_st_sleep_broadcast 只在露宿觸發。
資料相依的幾條讀 out/（build_all.py 的產出）；沒跑過就略過。"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import consumables  # noqa: E402
import player_text as pt  # noqa: E402
from lib.ev_names import Names  # noqa: E402
from lib.ev_where import parse_where  # noqa: E402
from tests.helpers import ROOT  # noqa: E402
from tests import test_ev_26a  # noqa: E402

OUT = os.path.join(IMPORT, 'out')


def _out(name):
    p = os.path.join(OUT, name)
    if not os.path.exists(p):
        raise unittest.SkipTest(f'還沒跑 build_all（缺 out/{name}）')
    with open(p, encoding='utf-8') as f:
        return json.load(f)


def _doc(*parts):
    with open(os.path.join(ROOT, *parts), encoding='utf-8') as f:
        return f.read()


class Coffee(unittest.TestCase):
    def test_item_table_row(self):
        row = re.search(r'^\| 咖啡 \| `it_coffee_can` \|(.*)$', _doc('docs', 'gear', 'ITEMS.md'), re.M)
        self.assertTrue(row, 'ITEMS 5.2 日用品表沒有罐裝咖啡')
        cells = [c.strip() for c in row.group(1).rstrip().rstrip('|').split('|')]
        self.assertEqual(cells[-2], '自由')
        self.assertEqual(cells[-1], '5')

    def test_food_category_and_convenience_staple(self):
        self.assertEqual(consumables.ENTRIES['it_coffee_can']['trade_category'], 'food')
        with open(os.path.join(IMPORT, 'dict', 'shop_places.json'), encoding='utf-8') as f:
            staples = json.load(f)['staples']
        self.assertIn('it_coffee_can', staples['convenience_store']['fixed'])

    def test_built_item_and_shops(self):
        items = {e['id']: e for e in _out('item.json')}
        c = items['it_coffee_can']
        self.assertEqual((c.get('price'), c.get('trade_category'), c.get('legal')), (5, 'food', 'free'))
        shops = [s for s in _out('shop.json') if s['type'].startswith('convenience_store')]
        self.assertTrue(shops)
        for s in shops:
            self.assertIn('it_coffee_can', s.get('fixed', []), s['id'])


class SleepBroadcast(unittest.TestCase):
    def test_trigger_is_sleep_out(self):
        text = _doc('docs', 'content', 'EVENTS_CITY.md')
        head = text.index('（`ev_st_sleep_broadcast`）')
        line = re.search(r'^- \*\*在哪、條件\*\*：(.+)$', text[head:], re.M).group(1)
        w = parse_where(line, 'street', Names(), test_ev_26a.D)
        self.assertEqual(w.triggers, ['sleep_out'])


class QuestOptionTags(unittest.TestCase):
    def _quest(self, qid):
        return next(q for q in _out('quest.json') if q['id'] == qid)

    def test_hizakura_and_eden_option_only(self):
        hz = self._quest('fc_hizakura')
        self.assertIsNone(hz.get('tags'))
        # 0dp-1：⑤ 拆成 5（挑人）與 5b／5c／5d（每人一組方法），標籤在三個「誘惑」選項上
        self.assertTrue(all(not o.get('tags') for n in hz['nodes'] if n['id'] == '5' for o in n['options']))
        for nid, seduce, probe in (('5b', '誘惑她', '調查她'), ('5c', '誘惑他', '調查他'), ('5d', '誘惑他', '調查他')):
            opts = {o['label']: o for n in hz['nodes'] if n['id'] == nid for o in n['options']}
            self.assertEqual(opts[seduce].get('tags'), ['tendency:女僕'], nid)
            self.assertIsNone(opts[probe].get('tags'), nid)
        ed = self._quest('fc_eden')
        self.assertIsNone(ed.get('tags'))
        opts = {o['label']: o for n in ed['nodes'] if n['id'] == '2a' for o in n['options']}
        self.assertEqual(opts['試用的接待'].get('tags'), ['contract_dom'])
        self.assertIsNone(opts['面談後的一杯酒'].get('tags'))

    def test_other_three_lines_option_only(self):
        # 0h5：整條線不帶，標籤改掛在選項上（規格：QUESTS.md 四段）
        for qid, nid, label, tag in (('fc_nectar', '2', '接受流動體驗', 'tendency:性別流動'), ('fc_nightingale', '2a', '讓它留客', 'tendency:束縛'),
                                     ('fc_blackspring', '2b', '走進格窗的另一邊', 'tendency:修女')):
            q = self._quest(qid)
            self.assertIsNone(q.get('tags'), qid)
            opts = {o['label']: o for n in q['nodes'] if n['id'] == nid for o in n['options']}
            self.assertEqual(opts[label].get('tags'), [tag], qid)
            self.assertEqual([l for l, o in opts.items() if o.get('tags')], [label], qid)
        self.assertIsNone(self._quest('org_pleasure').get('tags'))


class QuestDesignWords(unittest.TestCase):
    def split(self, s):
        return pt.split_design_text(s, None, pt._RE_QUEST_DESIGN)

    def test_flag_sentences_move(self):
        kept, moved = self.split('她把舊放大鏡丟給你。兩個旗標都能往下走。')
        self.assertEqual(kept, '她把舊放大鏡丟給你。')
        self.assertEqual([m[1] for m in moved], ['兩個旗標都能往下走。'])
        kept, _ = self.split('玲打給主角。任一 ③ 旗標都算（不含 veto）。攔下也可以用籌碼。')
        self.assertEqual(kept, '玲打給主角。攔下也可以用籌碼。')
        kept, _ = self.split('三家都找上門。她的線讀這三個旗標。')
        self.assertEqual(kept, '三家都找上門。')

    def test_no_adult_scene_note_moves(self):
        self.assertEqual(self.split('沒有成人場景')[0], '')
        self.assertEqual(self.split('沒有成人場景（這一步只寫兩個人說話）')[0], '')

    def test_ai_words_move_but_world_ai_stays(self):
        self.assertEqual(self.split('她替自己取一個名字。AI 依這條線的經過提議，玩家可以改。')[0], '她替自己取一個名字。')
        self.assertEqual(self.split('小椿被帶走（AI 生成，主面現實）')[0], '小椿被帶走')
        kept = '七個晚上，每晚有一個流竄 AI 來找你。'
        self.assertEqual(self.split(kept)[0], kept)

    def test_dc_level_multiplier_stay(self):
        kept = '三台送修的機娘，機械 DC 13 各一次（III 級，×3）。'
        self.assertEqual(self.split(kept)[0], kept)   # 0h1：UI 讓玩家看得到 DC 與等級，不動

    def test_clause_clean_for_endings_and_effects(self):
        self.assertEqual(pt._clause_clean('九號塔（給之後的線讀）'), ('九號塔', ['（給之後的線讀）']))
        self.assertEqual(pt._clause_clean('A；旗標可以給黑泉線讀；B')[0], 'A；B')
        self.assertEqual(pt._clause_clean('爆料多佔一格，薇薇安的線讀這個旗標，敵對值 +30')[0], '爆料多佔一格，敵對值 +30')
        self.assertEqual(pt._clause_clean('素體教的線讀這個旗標')[0], '')
        self.assertEqual(pt._clause_clean('沒有設計字，照舊。'), ('沒有設計字，照舊。', []))

    def test_leftover_pass_endings_and_effects(self):
        content = {'quest': [{'id': 'q', 'nodes': [{'id': '1', 'text': '敘事。', 'success': {'effects': [{'kind': 'memory', 'text': '九號塔（給之後的線讀）'}]}}],
                              'endings': [{'id': 'e', 'reward': {'text': '拿到錢；之後的線可以讀這個旗標'}}]}]}
        notes = []
        pt.clean_pack_content(content, notes)
        q = content['quest'][0]
        self.assertEqual(q['nodes'][0]['success']['effects'][0]['text'], '九號塔')
        self.assertIn('給之後的線讀', q['nodes'][0]['design_note'])
        self.assertEqual(q['endings'][0]['reward']['text'], '拿到錢')
        self.assertTrue(any(n['id'] == 'q' and '旗標' in n['original'] for n in notes))

    def test_you_pass(self):
        content = {'quest': [{'id': 'q', 'summary': '要玩家陪他。', 'nodes': [{
            'id': '1', 'text': '她請玩家坐下。', 'design_note': '玩家不動',
            'options': [{'label': '由玩家選', 'success': {'text': '玩家填一個字'}}]}]}]}
        pt._quest_you_pass(content, {})
        q = content['quest'][0]
        self.assertEqual(q['summary'], '要你陪他。')
        n = q['nodes'][0]
        self.assertEqual((n['text'], n['design_note']), ('她請你坐下。', '玩家不動'))
        self.assertEqual((n['options'][0]['label'], n['options'][0]['success']['text']), ('由你選', '你填一個字'))

    def test_clean_pack_content_runs_all(self):
        content = {'quest': [{'id': 'q', 'summary': '一句話。', 'nodes': [{
            'id': '1', 'text': '玩家要選。AI 寫他的近況。', 'extra': [{'text': '沒有成人場景', 'xp': 5}]}]}]}
        pt.clean_pack_content(content)
        n = content['quest'][0]['nodes'][0]
        self.assertEqual(n['text'], '你要選。')
        self.assertNotIn('text', n['extra'][0])
        self.assertIn('沒有成人場景', n['design_note'])

    def test_week1_teaching_label(self):
        text = _doc('docs', 'content', 'QUESTS.md')
        a = text.index('### 第一週（`org_week1_`')
        b = text.index('\n### ', a + 10)
        self.assertNotRegex(text[a:b], r'。教：')
        self.assertNotIn('這一步會學到', text[a:b])   # v0.1.7 F9（決定 17）：教學說明不寫在玩家讀的文字裡


class EventPronoun(unittest.TestCase):
    def ev(self, eid, cast, text, scope='street', **kw):
        e = {'id': eid, 'scope': scope, 'cast': cast, 'options': [{'id': 'o1', 'text': text}]}
        e.update(kw)
        return e

    def run_pass(self, *events):
        content = {'event': list(events)}
        notes, stat = [], {}
        pt._event_pronoun_pass(content, notes, stat)
        return content['event'], notes

    def test_random_gender_cast_is_neutralised(self):
        (e,), notes = self.run_pass(self.ev('a', [{'role': 'a', 'gen': {}}], '跟他回他住的地方等雨停'))
        self.assertEqual(e['options'][0]['text'], '跟對方回對方住的地方等雨停')
        self.assertEqual(len(notes), 1)

    def test_fixed_gender_npc_and_rogue_ai_untouched(self):
        for ev in (self.ev('b', [{'role': 'a', 'gen': {'gender': 'male'}}], '問他為什麼'),
                   self.ev('c', [{'role': 'a', 'npc': 'npc_ray'}], '問他為什麼'),
                   self.ev('d', [{'role': 'a', 'gen': {}}], '陪她一起守', scope='rogue_ai'),
                   self.ev('e', [], '問她門後面有什麼')):
            (out,), _ = self.run_pass(ev)
            self.assertEqual(out['options'][0]['text'], ev['options'][0]['text'], ev['id'])

    def test_any_singular_pronoun_and_plural_untouched(self):
        (e,), _ = self.run_pass(self.ev('f', [{'role': 'a', 'gen': {}}], '對他笑'))
        self.assertEqual(e['options'][0]['text'], '對對方笑')
        (e,), _ = self.run_pass(self.ev('g', [{'role': 'a', 'gen': {}}], '陪他們喝'))
        self.assertEqual(e['options'][0]['text'], '陪他們喝')

    def test_versions_and_stages(self):
        ev = self.ev('h', [{'role': 'a', 'gen': {}}], '陪她', stages=[{'options': [{'id': 'o', 'text': '問他'}]}],
                     versions={'yuri': {'options': [{'id': 'o', 'text': '跟她走'}], 'stages': [{'options': [{'id': 'o', 'text': '問她'}]}]}})
        (e,), _ = self.run_pass(ev)
        self.assertEqual(e['options'][0]['text'], '陪對方')
        self.assertEqual(e['stages'][0]['options'][0]['text'], '問對方')
        self.assertEqual(e['versions']['yuri']['options'][0]['text'], '跟對方走')
        self.assertEqual(e['versions']['yuri']['stages'][0]['options'][0]['text'], '問對方')


if __name__ == '__main__':
    unittest.main()
