"""0h7：事件開場等文字的「他／她」→ {他}（引擎照登場角色實際的性別換）；文字寫了性別名詞的事件把 gen.gender 釘住。tools/import/player_text.py 的 _event_pronoun_text_pass。"""
import copy
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import player_text as pt  # noqa: E402

PACK = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(HERE))), 'engine', 'packs', 'base', 'pack.json')
TOKEN = re.compile(r'\{(?:[a-d]\.)?他\}')


def ev(eid, cast, text, scope='street', **kw):
    e = {'id': eid, 'scope': scope, 'cast': cast, 'text': text, 'options': [{'id': 'o1', 'text': '問對方'}]}
    e.update(kw)
    return e


def run(*events):
    content = {'event': list(events)}
    notes, stat = [], {}
    pt._event_pronoun_text_pass(content, notes, stat)
    return content['event'], notes


class Synthetic(unittest.TestCase):
    def test_random_gender_single_cast(self):
        (e,), notes = run(ev('a', [{'role': 'a', 'gen': {}}], '一個人走過來。他說他想問你一件事。', name='他找你'))
        self.assertEqual(e['text'], '一個人走過來。{他}說{他}想問你一件事。')
        self.assertEqual(e['name'], '對方找你')   # 名字在還不知道是誰時就會顯示：不放代號
        self.assertEqual(len(notes), 2)   # text 與 name 各一筆

    def test_other_role_letter(self):
        (e,), _ = run(ev('b', [{'role': 'b', 'gen': {}}], '她抬起頭。'))
        self.assertEqual(e['text'], '{b.他}抬起頭。')

    def test_effect_text_and_stage_and_versions(self):
        e0 = ev('c', [{'role': 'a', 'gen': {}}], '他來了。', stages=[{'text': '她說話。', 'options': []}],
                versions={'yuri': {'text': '她笑。'}},
                options=[{'id': 'o1', 'text': '問對方', 'outcomes': {'any': [{'kind': 'memory', 'text': '你對他點頭。'}]}}])
        (e,), _ = run(e0)
        self.assertEqual(e['stages'][0]['text'], '{他}說話。')
        self.assertEqual(e['versions']['yuri']['text'], '{他}笑。')
        self.assertEqual(e['options'][0]['outcomes']['any'][0]['text'], '你對{他}點頭。')

    def test_not_pronouns_and_plural_and_skips_untouched(self):
        cases = [
            ev('d', [{'role': 'a', 'gen': {}}], '其他人在看，吉他聲停了，他人也走了。'),
            ev('e', [{'role': 'a', 'gen': {}}], '她們走過來，她說話了。'),   # 有複數：整件不動
            ev('f', [{'role': 'a', 'gen': {'gender': 'male'}}], '他說話。'),
            ev('g', [{'role': 'a', 'npc': 'npc_ray'}], '他說話。'),
            ev('h', [{'role': 'a', 'gen': {}}], '她說話。', scope='rogue_ai'),
            ev('i', [{'role': 'a', 'gen': {}}, {'role': 'b', 'gen': {}}], '他說話。'),   # 兩位登場：代號對不上，不動
            ev('j', [], '他說話。'),
            ev('hm_nb_quarrel', [{'role': 'a', 'gen': {}}], '女人吼回去說那筆錢是她簽約換來的。'),   # 整件事分不清（_PRONOUN_SKIP）
        ]
        for c in cases:
            before = copy.deepcopy(c)
            (out,), _ = run(c)
            self.assertEqual(out, before, c['id'])

    def test_keep_fragment_for_third_person(self):
        (e,), _ = run(ev('ev_st_hive_lost_elder', [{'role': 'a', 'gen': {}}], '她說父親走丟了。',
                         options=[{'id': 'o1', 'text': '去找', 'outcomes': {'any': [{'kind': 'memory', 'text': '你找到老人，陪他走回四號塔。'}]}}]))
        self.assertEqual(e['text'], '{他}說父親走丟了。')
        self.assertEqual(e['options'][0]['outcomes']['any'][0]['text'], '你找到老人，陪他走回四號塔。')

    def test_gender_noun_events_get_pinned(self):
        (e,), notes = run(ev('ct_errand_watch', [{'role': 'a', 'gen': {}}], '一位穿灰西裝的女人。她在看錶。'))
        self.assertEqual(e['cast'][0]['gen']['gender'], 'female')
        self.assertEqual(e['text'], '一位穿灰西裝的女人。她在看錶。')   # 釘了性別，原本的她本來就對

    def test_idempotent(self):
        c = {'event': [ev('a', [{'role': 'a', 'gen': {}}], '他說話。', name='他來了'), ev('ct_errand_watch', [{'role': 'a', 'gen': {}}], '她看錶。')]}
        pt._event_pronoun_text_pass(c, [], {})
        again = copy.deepcopy(c)
        notes = []
        pt._event_pronoun_text_pass(again, notes, {})
        self.assertEqual(again, c)
        self.assertEqual(notes, [])


class FormalPack(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(PACK, encoding='utf-8') as fh:
            cls.events = {e['id']: e for e in json.load(fh)['content']['event']}

    def test_tokens_only_on_single_random_cast(self):
        n = 0
        for eid, e in self.events.items():
            if not TOKEN.search(json.dumps(e, ensure_ascii=False)):
                continue
            n += 1
            # 0ly 起也能用在兩個人的事件（{b.他}）；接續的事件（chain_only）沿用前一段的登場，自己沒有 cast
            used = {m or 'a' for m in re.findall(r'\{(?:([a-d])\.)?他\}', json.dumps(e, ensure_ascii=False))}
            roles = {x['role'] for x in e.get('cast') or []}
            if not (e.get('chain_only') and not roles):
                self.assertLessEqual(used, roles, eid)
            if not eid.startswith('wa_kiss_'):   # v0.1.7 F9：仙女之吻的 $a、$b 是城裡的人，不是流竄 AI
                self.assertNotEqual(e.get('scope'), 'rogue_ai', eid)
        self.assertGreaterEqual(n, 130)

    def test_no_literal_pronoun_left_on_converted_events(self):
        lit = re.compile(r'(?<![其吉{])(?<![a-z]\.)[他她](?![們们人方鄉處日}])')
        allowed = {'ev_st_hive_lost_elder', 'ev_ad_am_nose_art_private'}   # 文字裡還有指別人的他／她（_PRONOUN_KEEP）
        for eid, e in self.events.items():
            s = json.dumps(e, ensure_ascii=False)
            if TOKEN.search(s) and eid not in allowed:
                self.assertIsNone(lit.search(s.replace('"id": "%s"' % eid, '')), eid)

    def test_pinned_events_have_consistent_pronouns(self):
        other = {'female': '他', 'male': '她', 'femboy': '她'}
        third_party = {'wk_repair_s2_doll'}   # 機娘的主人是另一個人（「主人說他明天就來接我」）
        for gender, ids in pt._EVENT_GENDER_PIN.items():
            for eid in ids:
                e = self.events[eid]
                if 'npc' in e['cast'][0]:
                    continue   # 登場的是固定 NPC（0mc）：性別看 NPC 自己的資料
                pinned = e['cast'][0]['gen'].get('gender')   # 版本另寫性別的（0ly）看 default 那一版
                self.assertEqual(pinned['default'] if isinstance(pinned, dict) else pinned, gender, eid)
                if eid in third_party:
                    continue
                text = ''.join(re.findall(r'"text": "([^"]*)"', json.dumps(e, ensure_ascii=False)))
                self.assertNotRegex(text, r'(?<![其吉])' + other[gender] + r'(?![們人方鄉處日])', eid)

    def test_names_have_no_token(self):
        for eid, e in self.events.items():
            self.assertNotRegex(e.get('name', ''), r'\{', eid)


if __name__ == '__main__':
    unittest.main()
