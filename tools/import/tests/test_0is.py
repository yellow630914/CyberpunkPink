"""0is：任務的成人場景接上（dev/work/0is.md；dev/adr/0118）。

設計書（QUESTS、BOND_QUESTS）有 58 個任務點的成人場景只留在 design_note：沒有反引號的簡寫、任務點本文自己一行的場景、
「`adult_scene` 同上」、英文短名與流竄 AI 的名字都沒認得。轉換器現在都認得，並對帳（設計書寫了幾個、轉出來就要有幾處帶）。
這一場的臨時對象（$a～$d）照「（登場：…）」轉成同一處的 cast。

前提：out/ 已經跑過 quests.py（要 quest.json、quest.unresolved.json）。
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import quests  # noqa: E402
from lib import pack  # noqa: E402
from lib.q_parse import RawNode  # noqa: E402

OUT = os.path.join(IMPORT, 'out')


def _node(es, qid, nid):
    q = next(e for e in es if e['id'] == qid)
    return next(n for n in q['nodes'] if n['id'] == nid)


def _opt(n, label):
    return next(o for o in n['options'] if o['label'] == label)


class TestSceneSpan(unittest.TestCase):
    def test_shorthand_without_backticks_ends_at_circles(self):
        rest = '沉溺 +2。🔞 adult_scene：always／ai／mutual／none／none／[[$pc, 噓]]（熄燈之後，只有聲音）。'
        s, e = quests._scene_span(rest)
        self.assertEqual(rest[s:e], 'adult_scene：always／ai／mutual／none／none／[[$pc, 噓]]')

    def test_takes_the_cast_paren_right_after(self):
        rest = 'adult_scene：always／ai／mutual／none／none／[[$pc, $a]]（登場：$a 女性）（工單 0is 設計備註：說明）。'
        s, e = quests._scene_span(rest)
        self.assertEqual(rest[s:e], 'adult_scene：always／ai／mutual／none／none／[[$pc, $a]]（登場：$a 女性）')

    def test_object_form_ends_at_brace(self):
        rest = '敘述：你戴上晶片上班。adult_scene：{ when: always, gate: fixed, circles: [[$pc, $a]], amnesia: true }（登場：$a 性別照篩選）。'
        s, e = quests._scene_span(rest)
        self.assertTrue(rest[s:e].endswith('amnesia: true }（登場：$a 性別照篩選）'))

    def test_backtick_form_still_read(self):
        rest = '`adult_scene`：when always、gate ai、nature mutual、role none、goal none、circles [[$pc, 雷]]。敘述：…'
        self.assertIsNotNone(quests._scene_span(rest))


class TestSceneLost(unittest.TestCase):
    """對帳：設計書一點寫了幾個場景規格，轉出來就要有幾處帶 adult_scene；少了是 scene-lost（hold）。"""

    def _raw(self, *body):
        return RawNode(line=1, num='3a', title='T', head='**T**｜kind：`story`', body=[(i + 2, 3, t) for i, t in enumerate(body)])

    def test_missing_holder_is_scene_lost_and_held(self):
        probs = []
        quests._scene_lost(self._raw('她和你做愛。', 'adult_scene：always／ai／mutual／none／none／[[$pc, 噓]]'), {'id': '3a', 'kind': 'story'}, 'story', probs, 'x')
        self.assertEqual([(p['class'], p['hold']) for p in probs], [('scene-lost', True)])

    def test_holder_present_is_fine(self):
        probs = []
        node = {'id': '3a', 'kind': 'story', 'adult_scene': {'when': 'always'}}
        quests._scene_lost(self._raw('adult_scene：always／ai／mutual／none／none／[[$pc, 噓]]'), node, 'story', probs, 'x')
        self.assertEqual(probs, [])

    def test_commission_is_approx_not_held(self):
        probs = []
        quests._scene_lost(self._raw('`adult_scene`：when always、gate ai'), {'id': '2', 'kind': 'story'}, 'commission', probs, 'x')
        self.assertEqual([(p['class'], p['hold']) for p in probs], [('approx', False)])

    def test_restated_option_line_not_counted_twice(self):
        # ntr_ray ④a「體位與之後的親密度（原文照錄）」：照錄選項的場景那一行不另算
        probs = []
        node = {'id': '4a', 'kind': 'choice', 'options': [{'label': '一起進去，三個人做愛', 'adult_scene': {'when': 'always'}}, {'label': '別的'}]}
        quests._scene_lost(self._raw('- 一起進去，三個人做愛：成功：…；adult_scene：always／fixed／mutual／none／none／[[$pc, ray, nana]]', '一起進去：`adult_scene`：when always、circles [[$pc, ray, nana]]'), node, 'choice', probs, 'x')
        self.assertEqual(probs, [])


class TestJoinAround(unittest.TestCase):
    def test_branch_label_keeps_its_colon(self):
        # vl_ezekiel／vl_moretti：「失敗：」後面還是失敗那一支，冒號拿掉會併進成功
        self.assertEqual(quests._join_around('成功：設 `a`；失敗：', '；設 `b`。'), '成功：設 `a`；失敗：設 `b`。')

    def test_drops_adult_mark_and_lone_punctuation(self):
        self.assertEqual(quests._join_around('…做愛。🔞 ', '，牠是主導的一方。'), '…做愛。牠是主導的一方。')

    def test_work_note_becomes_its_own_sentence(self):
        # 設計備註接在效果後面時自成一句，不被當成效果的說明丟掉
        self.assertEqual(quests._join_around('無宿眾好感 +10；', '（工單 0is 設計備註：說明）。敘述：…'), '無宿眾好感 +10。（工單 0is 設計備註：說明）。敘述：…')

    def test_flavor_paren_stays_on_the_sentence(self):
        self.assertEqual(quests._join_around('…做愛，', '（她說「可以了」才開始）。'), '…做愛（她說「可以了」才開始）。')


class TestConverted(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.es, _ = pack.read_kind(OUT, 'quest')
        with open(os.path.join(OUT, 'quest.unresolved.json'), encoding='utf-8') as fh:
            cls.probs = json.load(fh)['unresolved']

    def test_no_scene_lost_and_nothing_held(self):
        self.assertEqual([p for p in self.probs if p['class'] == 'scene-lost'], [])
        with open(os.path.join(OUT, 'quest.partial.json'), encoding='utf-8') as fh:
            part = json.load(fh)
        self.assertEqual(part.get('held', []), [])

    def test_node_level_scene(self):
        n = _node(self.es, 'rg_majesty', '4a')
        self.assertEqual(n['adult_scene']['circles'], [['$pc', 'npc_sovereign']])
        self.assertEqual(n['adult_scene']['goal'], 'obey')
        # 自己一行的場景後面只剩括號：放進 design_note，不接進玩家文字
        self.assertNotIn('主動權', n.get('text', ''))

    def test_shorthand_option_and_rogue_name(self):
        n = _node(self.es, 'rg_excuse', '4')
        o = _opt(n, '接受')
        self.assertEqual(o['adult_scene']['circles'], [['$pc', 'npc_rival']])

    def test_alias_dict_and_short_ids(self):
        n = _node(self.es, 'ntr_club', '3a')
        circles = [o['adult_scene']['circles'] for o in n['options'] if 'adult_scene' in o]
        self.assertIn('npc_theo_mensah', json.dumps(circles))
        self.assertIn('npc_shiori', json.dumps(circles))

    def test_same_as_above(self):
        n = _node(self.es, 'bq_mashiro', 'bq_mashiro_2')
        withs = [o for o in n['options'] if 'adult_scene' in o]
        self.assertGreaterEqual(len(withs), 2)
        same = _opt(n, '不用口令，只用名字叫她')
        self.assertEqual(same['adult_scene']['start_position'], '面對面')

    def test_cast_from_appearance_paren(self):
        self.assertEqual(_opt(_node(self.es, 'fc_nectar', '2'), '接受流動體驗')['cast'], [{'role': 'a', 'gen': {'gender': 'trans_f'}}])
        self.assertEqual(_opt(_node(self.es, 'pth_performer', '3b'), '留下接待')['cast'], [{'role': 'a', 'gen': {'occupation': '主管'}}])
        everyone = _opt(_node(self.es, 'rg_everyone', '6'), '讓牠唱完')
        self.assertEqual([c['role'] for c in everyone['cast']], ['a', 'b', 'c', 'd'])
        self.assertTrue(_opt(_node(self.es, 'pth_performer', '1'), '戴晶片上班')['adult_scene']['amnesia'])

    def test_missing_appearance_is_unrestricted_and_noted(self):
        o = _opt(_node(self.es, 'fc_banquet', '2'), '對不知情的客人下手')
        self.assertEqual(o['cast'], [{'role': 'a'}])
        self.assertTrue(any(p['id'] == 'fc_banquet' and '沒寫登場' in p['reason'] and not p['hold'] for p in self.probs))

    def test_commission_nodes_are_noted_not_lost(self):
        for qid in ('rg_ako', 'rg_lounge', 'fc_eden'):
            self.assertTrue(any(p['id'] == qid and '委託內容的目標' in p['reason'] for p in self.probs), qid)

    def test_design_notes_leave_player_text(self):
        # 「（工單 0is 設計備註：…）」由 player_text（build_all）搬進 design_note：讀建好的包
        built = os.path.join(IMPORT, '..', '..', 'engine', 'packs', 'base', 'pack.json')
        with open(built, encoding='utf-8') as fh:
            es = json.load(fh)['content']['quest']
        for qid, nid, label in (('fc_chrome', '2', '接受，加入她們的多人場景'), ('fc_whisper', '3', '接受'), ('pth_performer', '3b', '留下接待')):
            n = _node(es, qid, nid)
            o = _opt(n, label)
            self.assertNotIn('工單', json.dumps(o, ensure_ascii=False), (qid, nid))
            self.assertIn('工單 0is 設計備註', n.get('design_note', ''), (qid, nid))

    def test_vl_fail_branch_kept(self):
        # 改 _join_around 時曾把「失敗：」的冒號吃掉，失敗那一支併進成功（已修）：失敗支照設計書另外有
        for qid in ('vl_ezekiel', 'vl_moretti'):
            q = next(e for e in self.es if e['id'] == qid)
            fails = [o for n in q['nodes'] for o in n.get('options', []) if o.get('adult_scene', {}).get('when') == 'fail']
            for o in fails:
                self.assertIn('fail', o, (qid, o['label']))


if __name__ == '__main__':
    unittest.main()
