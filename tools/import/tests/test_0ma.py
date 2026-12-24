"""工單 0ma（戰敗事件；dev/work/fix-2026-12-23.md 第二波，V-C4.md C4-038～081）。
匯入工具與 docs/content/DEFEAT_EVENTS.md 的轉換結果。不變式 4499。
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import defeat  # noqa: E402
import player_text  # noqa: E402


def effects(o, key=None):
    out = o['outcomes']
    keys = [key] if key else list(out)
    return [x for k in keys for x in out.get(k, []) if isinstance(out.get(k), list)]


def kinds(o, key):
    return [x['kind'] for x in o['outcomes'].get(key, [])]


class T(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = defeat.convert()
        cls.by = {e['id']: e for e in cls.r['entries']}

    def version(self, eid, name='default'):
        return self.by[eid]['versions'][name]

    def opts(self, eid):
        return {o['id']: o for st in self.version(eid)['stages'] for o in st['options']}

    def cast(self, eid, version=None):
        items = self.by[eid].get('cast') or []
        merged = {c['role']: dict(c) for c in items}
        for c in (self.version(eid, version).get('cast') or []) if version else []:
            merged[c['role']] = dict(c)
        return merged

    def test_all_kept(self):
        self.assertEqual(self.r['held'], [])
        self.assertEqual(len(self.r['entries']), 69)

    def test_ends_marks(self):
        """C4-038：「道歉、付錢就結束」類的結尾：整項結束寫 ends，只有部分結果結束寫 ends_on。"""
        patrol = self.opts('df_police_patrol_car')
        self.assertIs(patrol['give'].get('ends'), True)
        self.assertEqual(patrol['body']['ends_on'], ['critical', 'success', 'fail'])
        self.assertEqual(patrol['sneak']['ends_on'], ['critical', 'success'])
        n = sum(1 for e in self.r['entries'] for v in e['versions'].values() for st in v.get('stages') or []
                if isinstance(st, dict) for o in st.get('options') or [] if o.get('ends') or o.get('ends_on'))
        self.assertGreaterEqual(n, 80)

    def test_no_fail(self):
        """C4-039、C4-078：救出來與自己脫身不算委託失敗。"""
        for eid in ('df_pinned_hizakura', 'df_pinned_eden'):
            self.assertEqual(self.opts(eid)['rescue'].get('flags'), ['no_fail'], eid)
        maids = self.by['df_handedover_maids_delivery']
        self.assertIs(maids['fails_commission'], True)
        for oid in ('negotiate', 'struggle'):
            self.assertEqual(self.opts(maids['id'])[oid].get('flags'), ['no_fail'], oid)

    def test_copied_outcomes(self):
        """C4-040：「效果同某項」要有那一項的效果。"""
        o = self.opts('df_stranded_rose_junkyard')
        self.assertEqual(o['curse']['outcomes']['fail'], o['taught']['outcomes']['any'])
        rescue = self.opts('df_pinned_hizakura')['rescue']
        self.assertIn('chain', kinds(rescue, 'fail'))

    def test_punctuation_and_occupation(self):
        """C4-044、C4-081。"""
        for e in self.r['entries']:
            for vn, v in e['versions'].items():
                for st in v.get('stages') or []:
                    if isinstance(st, dict) and st.get('text'):
                        self.assertRegex(st['text'], r'[。！？」』）…]$', f'{e["id"]}.{vn}')
            for c in e.get('cast') or []:
                self.assertNotRegex((c.get('gen') or {}).get('occupation', ''), r'^(女性|男性)', e['id'])

    def test_genders(self):
        """C4-045：寫成「她」的組員、女僕、信徒要有性別。"""
        for eid, roles in (('df_arrest_orihime', 'a'), ('df_lesson_tokko', 'abc'), ('df_chrome_forge_pit', 'abc'),
                           ('df_ransom_rouge_teahouse', 'ab'), ('df_stranded_rose_junkyard', 'ab'), ('df_communion_reef', 'ab')):
            cast = self.cast(eid)
            for r in roles:
                self.assertEqual(cast[r]['gen'].get('gender'), 'female', f'{eid} ${r}')
        for eid, role in (('df_drained_banquet_tasting', 'b'), ('df_spread_lost', 'b'), ('df_spread_singer', 'b')):
            self.assertEqual(self.cast(eid)[role]['gen'].get('gender'), 'male', eid)
        self.assertEqual(self.cast('df_communion_chapel', 'yuri')['b']['gen'].get('gender'), 'female')

    def test_version_text(self):
        """C4-046：換掉或拿掉的人不留在選項與開場裡。"""
        st = self.version('df_police_cell', 'yuri')['stages']
        self.assertEqual(st[0]['patch']['talk']['text'], '跟她談，把案子改小。')
        self.assertNotIn('執事', self.version('df_tuning_hokouka', 'yuri')['stages'][0]['text'])
        self.assertIn('尾巴', self.version('df_tinkered_garage', 'masc')['stages'][1]['text'])
        self.assertEqual(self.version('df_farm_fields', 'yuri')['stages'][1]['patch']['probe']['adult_scene']['circles'], [['$pc', '$a']])

    def test_pollution_once(self):
        """C4-064、C4-065：污染只在第一段算一次。"""
        for eid in ('df_polluted_blacklace', 'df_polluted_imprint', 'df_polluted_deep'):
            first, *rest = self.version(eid)['stages']
            habit = lambda o: [x for x in effects(o) if x['kind'] in ('sink',) or str(x.get('id', '')).startswith('habit:')]
            for o in first['options']:
                if o.get('need', {}).get('kind') != 'roster_has':
                    self.assertTrue(habit(o) or eid == 'df_polluted_deep', f'{eid}.{o["id"]}')
            for st in rest:
                for o in st['options']:
                    self.assertFalse([x for x in effects(o) if x['kind'] == 'sink' and x.get('amount', 0) >= 5], f'{eid}.{o["id"]}')

    def test_foes_and_net(self):
        """C4-048：指名的敵人與內海。"""
        self.assertEqual(self.by['df_taken_bear']['foes'], ['en_masc_bear'])
        self.assertEqual(self.by['df_spread_singer']['foes'], ['en_drown_singer'])
        self.assertEqual(self.by['df_polluted_deep']['foes'], [])
        self.assertTrue(self.by['df_pinned_eden']['net'])
        self.assertNotIn('net', self.by['df_police_patrol_car'])

    def test_tuning_is_real(self):
        """C4-055：忠犬是 tuning 效果，卸載是 tuning_remove，沒有字面的占位旗標。"""
        for eid in ('df_tuning_hokouka', 'df_tuning_seat'):
            every = [x for o in self.opts(eid).values() for x in effects(o)]
            self.assertTrue([x for x in every if x['kind'] == 'tuning' and x['id'] == 'tn_loyal_dog'], eid)
            self.assertFalse([x for x in every if x['kind'] == 'flag' and str(x['key']).startswith('tuning:')], eid)
        self.assertIn({'kind': 'tuning_remove', 'id': 'tn_loyal_dog'}, effects(self.opts('df_tuning_hokouka')['pay']))

    def test_negations(self):
        """C4-041、C4-047 一類：「不立某旗標」不能變成立旗標。"""
        cut = [x for x in effects(self.opts('df_drained_banquet_tasting')['cut']) if x.get('key') == 'banquet_tape_sold']
        self.assertTrue(cut and all(x['value'] is False for x in cut))

    def test_wallcircle_no_charge(self):
        """C4-077：只有文字，不收錢。"""
        every = [x for o in self.opts('df_tinkered_wallcircle').values() for x in effects(o)]
        self.assertFalse([x for x in every if x['kind'] == 'cash'])

    def test_dustroad(self):
        """C4-075：便車直接上車；藏一件成功留主武器；講行話也付錢。"""
        o = self.opts('df_stranded_rose_dustroad')
        self.assertTrue(effects(o['hitch']))
        self.assertIsNotNone(o['hitch'].get('adult_scene'))
        self.assertEqual([x['slot'] for x in o['hide']['outcomes']['success'] if x['kind'] == 'gear_take'], ['side', 'melee'])
        self.assertIn({'kind': 'cash', 'amount': -1000}, o['talk']['outcomes']['success'])

    def test_recording_needs(self):
        """C4-080：沒錄影器材不能錄，沒錄到不能聽、刪；氣球接任務線。"""
        o = self.opts('df_taken_bear')
        self.assertEqual(o['record']['need']['kind'], 'any')
        for oid in ('listen', 'delete'):
            self.assertEqual(o[oid]['need'], {'kind': 'flag', 'key': 'mascot_record'})
        self.assertIn({'kind': 'start_quest', 'quest': 'oth_balloon'}, effects(self.opts('df_taken_balloon')['still']))

    def test_pronoun_pass_keeps_qita(self):
        """C4-043：「其他」不是人稱。"""
        content = {'defeat_event': [{'id': 'df_x', 'cast': [{'role': 'a', 'gen': {}}],
                                     'options': [{'text': '其他都照他說的做'}]}]}
        player_text._event_pronoun_pass(content, [], {})
        self.assertIn('其他', content['defeat_event'][0]['options'][0]['text'])


if __name__ == '__main__':
    unittest.main()
