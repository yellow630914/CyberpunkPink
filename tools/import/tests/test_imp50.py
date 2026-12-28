"""IMP-50：具名敵人轉成 enemy 內容、任務戰鬥點改引用它們、pth_idol 5／5a 拆成兩份委託。

規格：docs/content/ENEMY_ROSTER.md「七、具名敵人」、docs/content/QUESTS.md 各條線的「具名敵人」段、docs/systems/ENEMIES.md 2.1、DATA 6.1。
讀 build_all 產出的 out/*.json；沒有產出時跳過。
"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
OUT = os.path.join(IMPORT, 'out')
sys.path.insert(0, IMPORT)

import build_all  # noqa: E402
import named_enemies as NE  # noqa: E402
from lib import q_embed, schema  # noqa: E402


def _load(kind):
    p = os.path.join(OUT, kind + '.json')
    if not os.path.exists(p):
        raise unittest.SkipTest(f'{p} 還沒產出')
    with open(p, encoding='utf-8') as f:
        d = json.load(f)
    return d if isinstance(d, list) else d.get('entries', [])


def _json(name):
    p = os.path.join(OUT, name)
    if not os.path.exists(p):
        raise unittest.SkipTest(f'{p} 還沒產出')
    with open(p, encoding='utf-8') as f:
        return json.load(f)


class TestParsers(unittest.TestCase):
    def test_keys(self):
        self.assertIn('朱筆', NE.keys_of('稽核蕾絲「朱筆」'))
        self.assertEqual(NE.keys_of('柊（家政課第二席）')[0], '柊')
        self.assertIn('氣球熊', NE.keys_of('玩偶熊「氣球熊」'))

    def test_grade_rank(self):
        self.assertEqual(NE.parse_grade_rank('II 精英'), ([2, 2], 'elite'))
        self.assertEqual(NE.parse_grade_rank('I 級、精英'), ([1, 1], 'elite'))
        self.assertEqual(NE.parse_grade_rank('I 首領（屋頂村）／II 首領（緋夜祭）'), ([1, 2], 'boss'))
        self.assertEqual(NE.parse_grade_rank('II 首領（一對一修正）'), ([2, 2], 'boss'))
        self.assertEqual(NE.parse_grade_rank('V 首領')[0], [5, 5])
        self.assertEqual(NE.parse_grade_rank('不寫'), (None, None))

    def test_defeat(self):
        self.assertEqual(NE.parse_defeat('`polluted`（不算失敗）')[0], 'polluted')
        self.assertEqual(NE.parse_defeat('`"inherit"`')[0], 'inherit')
        self.assertEqual(NE.parse_defeat('`"disconnect"`（追蹤度 +20：刪）')[0], 'disconnect')
        v, why = NE.parse_defeat('自訂：收刀、留名片')
        self.assertIsNone(v)
        self.assertTrue(why)
        self.assertEqual(NE.parse_defeat('—'), (None, None))

    def test_signature_keep_and_remove(self):
        base = [{'name': '完璧', 'text': 'a'}, {'name': '一閃', 'text': 'b'}, {'name': '號令', 'text': 'c'}, {'name': '低血大招・散華', 'text': 'd'}]
        r, notes = NE.sig_entries('沿用完璧、一閃；拿掉號令；加「寸止」：近戰命中時灌 4 點感載（2 格）。低血大招散華照舊', base)
        names = [x['name'] for x in r]
        self.assertEqual(names, ['完璧', '一閃', '低血大招・散華', '寸止'])
        self.assertEqual(notes, [])

    def test_signature_parenthesis_list_and_notes(self):
        r, notes = NE.sig_entries('借火（近戰攻擊，2 格）；熱身（被動，1 格）；控制保護照 ENEMIES 4.5 節', [])
        self.assertEqual([x['name'] for x in r], ['借火', '熱身', '（原文備註）'])
        self.assertEqual(r[0]['text'], '近戰攻擊，2 格')
        self.assertEqual(notes, ['控制保護照 ENEMIES 4.5 節'])

    def test_signature_inherit_all(self):
        base = [{'name': '上鎖', 'text': 'x'}]
        r, _ = NE.sig_entries('沿用 base；加「項圈」：近戰命中的目標換位 DC +2（2 格）', base)
        self.assertEqual([x['name'] for x in r], ['上鎖', '項圈'])

    def test_pipe_record_splits_head_and_body(self):
        tail = [(10, '**具名敵人**：紅棍「阿豹」｜base `en_rouge_redpole`｜II 級、精英｜他穿花襯衫。招牌行動：**收數**（近戰一擊，3 格）。AI：prefer `leader`，focus 1.2，flee_below 0.3。戰敗事件：`debt_work`。')]
        recs = NE.records_of(tail)
        self.assertEqual(len(recs), 1)
        self.assertEqual(recs[0]['base'], 'en_rouge_redpole')
        cut = NE.cut_labeled(recs[0]['text'])
        self.assertEqual(cut['desc'], '他穿花襯衫。')
        self.assertTrue(cut['sig'].startswith('收數') or cut['sig'].startswith('**收數') or '收數' in cut['sig'])
        self.assertIn('leader', cut['ai'])

    def test_bullet_records(self):
        tail = [(1, '**具名敵人**'), (2, ''), (3, '- **烙鐵**：`base: en_chrome_roadhunter`；`grade: II`，精英。樣子：她戴護目鏡。數值照 II 級精英的目標表。招牌行動：借火（近戰，2 格）。AI：`prefer: nearest`、`focus` 1.0。戰敗：`chrome`。')]
        r = NE.records_of(tail)
        self.assertEqual(r[0]['name'], '烙鐵')
        cut = NE.cut_labeled(r[0]['text'])
        self.assertEqual(cut['desc'], '她戴護目鏡。')   # 「數值照…」不是外觀

    def test_heading_style_records(self):
        tail = [(1, '**具名敵人：封網令**'), (2, ''), (3, '- base `en_netvigil_censor`；II 級首領。'), (4, '- 樣子：一個審查官。'), (5, '- 招牌行動：「審查」（標記，2 格）。'), (6, '- AI：prefer `netrunner`；focus 1.2。')]
        r = NE.records_of(tail)
        self.assertEqual(len(r), 1)
        self.assertEqual(r[0]['name'], '封網令')
        self.assertEqual(r[0]['base'], 'en_netvigil_censor')
        cut = NE.cut_labeled(r[0]['text'])
        self.assertIn('審查官', cut['desc'])

    def test_net_weapon_line_becomes_constructs(self):
        """fix-v017：base 只在現實出場的，任務線寫「武器：」給他內海的構裝；不混進樣子與招牌行動。"""
        tail = [(1, '**具名敵人：封網令**'), (2, ''), (3, '- base `en_netvigil_censor`；II 級首領。'), (4, '- 樣子：一個審查官。'),
                (5, '- 武器：「封條」（手槍原型），神經，花 1 RAM，距離 1～4。「戒尺」（近戰原型），神經，花 1 RAM。'), (6, '- 招牌行動：「審查」（標記，2 格）。')]
        cut = NE.cut_labeled(NE.records_of(tail)[0]['text'])
        self.assertEqual(cut['desc'], '一個審查官。')
        self.assertNotIn('封條', cut['sig'])
        cons, issues = NE.NET.parse_constructs(cut['weap'], [], [])
        self.assertEqual(issues, [])
        self.assertEqual(cons, [{'id': 'c1', 'class': 'pistol', 'name': '封條', 'type': 'neural', 'ram': 1, 'range': [1, 4]}, {'id': 'c2', 'class': 'melee', 'name': '戒尺', 'type': 'neural', 'ram': 1}])

    def test_no_enemy_record_is_skipped(self):
        self.assertEqual(NE.records_of([(1, '**具名敵人**：無。')]), [])

    def test_ai_non_enum_prefer_goes_to_note(self):
        a, note = NE.ai_of('prefer 小麥，focus 1.5，不逃', {'prefer': 'overloaded', 'focus': 1.0})
        self.assertNotIn('prefer', a)
        self.assertEqual(a['focus'], 1.5)
        self.assertTrue(a['never_flee'])
        self.assertTrue(note)
        a, _ = NE.ai_of('`prefer: bridged`、`focus` 1.2、`flee_below` 0.3', None)
        self.assertEqual((a['prefer'], a['flee_below']), ('bridged', 0.3))

    def test_retune_reads_doc_multipliers(self):
        """不變式 5012：具名敵人段寫的「生命再／感載再 ×N、命中再／護甲再 −N」疊在 base 的 mods 上，base 其他的一起留著；一項都沒寫就不寫 mods。"""
        base = {'hp': 1.1, 'armor': 2, 'evade': -1}
        self.assertEqual(NE.retune('III 級首領；生命再 ×0.58、命中再 −3、護甲再 −2（兩個人打不過）', base), {'hp': 0.638, 'armor': 0, 'evade': -1, 'attack': -3})
        self.assertEqual(NE.retune('感載再 ×0.84', {'load': 1.05, 'guard': 1}), {'load': 0.882, 'guard': 1})
        self.assertIsNone(NE.retune('生命照 II 級首領的 0.35 倍、傷害 ×0.5', base))
        self.assertEqual(base, {'hp': 1.1, 'armor': 2, 'evade': -1})


class TestVariantFilter(unittest.TestCase):
    L = ['遭遇（輕）：地下的是酒客 ×1、煙火手 ×1；簽約的是棚內保全 ×1、狗仔 ×1。交涉成功時沒有遭遇。',
         '對手：簽約的是萬華鏡（它要搶大公演開場的版面），地下的是緋櫻映畫（它不要一個沒簽約的人唱得比戰姬響）。親衛隊長一定是同行。',
         '連動分支：地下的、有特攻姬好感 30 以上時，特攻姬替你封住巷口。遭遇（輕）：簽約的是狗仔 ×2。',
         '現實面的地圖：簽約的用 `map_venue`（小廳）。地下的用 `map_container_yard`，把空地換成主舞台。',
         '直播目標：`goal_op_major`；簽約的另加 `goal_take_center`，地下的另加 `goal_wind_up`。',
         '"opponent": { "id": "pr_hizakura（地下的）或 pr_kaleido（簽約的）" }']

    def test_keep_signed(self):
        r = q_embed.variant_lines(self.L, '簽約的', '地下的')
        self.assertEqual(r[0], '遭遇（輕）：簽約的是棚內保全 ×1、狗仔 ×1。交涉成功時沒有遭遇。')
        self.assertNotIn('緋櫻映畫', r[1])
        self.assertIn('萬華鏡', r[1])
        self.assertTrue(r[1].endswith('親衛隊長一定是同行。'))
        self.assertNotIn('特攻姬', r[2])
        self.assertIn('狗仔 ×2', r[2])
        self.assertNotIn('map_container_yard', r[3])
        self.assertIn('map_venue', r[3])
        self.assertIn('goal_take_center', r[4])
        self.assertNotIn('goal_wind_up', r[4])
        self.assertIn('pr_kaleido', r[5])
        self.assertNotIn('pr_hizakura', r[5])

    def test_keep_underground(self):
        r = q_embed.variant_lines(self.L, '地下的', '簽約的')
        self.assertIn('酒客', r[0])
        self.assertNotIn('棚內保全', r[0])
        self.assertIn('緋櫻映畫', r[1])
        self.assertNotIn('萬華鏡', r[1])
        self.assertIn('特攻姬', r[2])   # 地下的才有的分支，保留
        self.assertIn('map_container_yard', r[3])
        self.assertNotIn('map_venue', r[3])
        self.assertIn('goal_wind_up', r[4])
        self.assertNotIn('goal_take_center', r[4])
        self.assertIn('pr_hizakura', r[5])


class TestNamedEnemies(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.enemies = {e['id']: e for e in _load('enemy')}
        cls.named = {k: v for k, v in cls.enemies.items() if k.startswith('en_nm_')}
        cls.src = _json('enemy.src.json')

    def test_count_and_shape(self):
        self.assertGreaterEqual(len(self.named), 75)
        for eid, e in self.named.items():
            self.assertIs(e.get('named'), True, eid)
            self.assertIn(e['base'], self.enemies, eid)
            self.assertIsNone(self.enemies[e['base']].get('base'), f'{eid} 的 base 不能又是具名敵人')
            self.assertIn(e['rank'], ('minion', 'elite', 'boss'), eid)
            self.assertEqual(len(e['grades']), 2, eid)
            self.assertLessEqual(e['grades'][0], e['grades'][1], eid)

    def test_pass_schema_and_have_sources(self):
        table = schema.load_schema('enemy')
        for eid, e in self.named.items():
            self.assertEqual(schema.check_entry(table, e), [], eid)
            s = self.src[eid]
            self.assertTrue(s['doc'] and s['section'], eid)
            self.assertIn(s['doc'], ('docs/content/ENEMY_ROSTER.md', 'docs/content/QUESTS.md'), eid)

    def test_roster_rows_are_all_converted_or_skipped_with_reason(self):
        un = _json('enemy.named.unresolved.json')
        self.assertEqual(un['rejected'], {})
        skipped = {x['name'] for x in un['skipped']}
        self.assertEqual(skipped, {'首頁值班', '直播導演「九十秒」', '晚間頭條', '導播瑪歌', '潔絲', '卡門'})   # 輿論戰的對手是 pr_opponent
        hard = [u for u in un['unresolved'] if u['class'] != 'approx']
        self.assertEqual(hard, [], '名單的列不能有轉不出來的')

    def test_entries_match_roster(self):
        e = self.named['en_nm_pth_gunner_1']   # 烙鐵
        self.assertEqual((e['name'], e['base'], e['rank'], e['grades'], e['defeat']), ('烙鐵', 'en_chrome_roadhunter', 'elite', [2, 2], 'chrome'))
        self.assertEqual([s['name'] for s in e['signature']], ['借火', '熱身'])
        self.assertEqual(e['loot'], [{'text': '槍管「烙鐵」'}])
        self.assertEqual(e['mods']['sink'], 92)
        e = self.named['en_nm_pth_gunner_2']   # 柊（家政課第二席）：一對一；DOC-DF10 補了自訂戰敗事件
        self.assertEqual((e['base'], e['rank']), ('en_hz_hk_seat', 'boss'))
        self.assertEqual(e['defeat'], 'df_duel_hiiragi')
        self.assertNotIn('strength', e)   # 對決照 ENEMIES 13 的對決修正，不乘 ×1.3、也不寫 strength
        self.assertIn('ab_lowhp_one_shot', e['signature'])   # 一發是低血大招（0kq-L 改成引用能力 id）；一閃、完璧（0kq-XC）也是 id
        self.assertNotIn('號令', [s['name'] for s in e['signature'] if isinstance(s, dict)])
        e = self.named['en_nm_pth_idol_1']   # 鐵板：屋頂村 I、緋夜祭 II
        self.assertEqual((e['grades'], e['rank'], e['faction']), ([1, 2], 'boss', 'guard'))

    def test_two_hiiragi_are_different(self):
        a = self.named['en_nm_pth_gunner_2']
        b = self.named['en_nm_rg_unfinished_1']
        self.assertEqual((a['name'], b['name']), ('柊（家政課第二席）', '柊'))
        self.assertNotEqual(a['base'], b['base'])

    def test_legends_and_captains(self):
        for k in ('arashi', 'hale', 'yoi', 'akatobi', 'nova'):
            e = self.named['en_nm_legend_' + k]
            self.assertEqual((e['grades'], e['rank'], e['strength']), ([5, 5], 'boss', {'akatobi': 1.8, 'arashi': 1.95}.get(k, 2)), k)   # 名單「係數與點數」寫的（v0.1.8 T2）
            self.assertIn(e['mode'], ('capture', 'lethal', 'neural'))
        self.assertEqual(self.named['en_nm_legend_arashi']['mode'], 'capture')
        self.assertEqual(self.named['en_nm_legend_hale']['mode'], 'lethal')
        self.assertEqual(self.named['en_nm_legend_nova']['defeat'], 'disconnect')
        self.assertEqual(self.named['en_nm_crew_odette']['defeat'], 'inherit')
        self.assertEqual(self.named['en_nm_crew_odette']['grades'], [4, 4])
        self.assertNotIn('strength', self.named['en_nm_crew_odette'])   # 隊長照一般的具名 ×1.3（引擎對 named 預設），不寫

    def test_balloon_bear_is_a_mascot_variant(self):
        e = self.named['en_nm_cp_mugi_1']
        self.assertEqual((e['base'], e['rank'], e['grades'], e['defeat']), ('en_masc_bear', 'elite', [2, 2], 'taken'))
        self.assertEqual([s['name'] for s in e['signature']], ['給你一顆', '擁抱'])
        self.assertNotIn('prefer', e['ai'])   # 「prefer 小麥」是指定某個人，不是 enum 的值
        self.assertIn('小麥', e['ai']['note'])
        self.assertEqual(self.enemies['en_masc_bear']['kind'], 'mascot')

    def test_adult_or_nonhuman_only(self):
        # 所有具名敵人都是成人或非人（沿用 base 的成人欄；沒有任何一筆寫 age）
        for eid, e in self.named.items():
            self.assertNotIn('age', e, eid)

    def test_opinion_opponents_not_in_enemy(self):
        names = {e['name'] for e in self.named.values()}
        for n in ('首頁值班', '晚間頭條', '導播瑪歌', '潔絲', '卡門'):
            self.assertNotIn(n, names)

    def test_extra_trained_lace(self):
        e = self.named['en_nm_fc_nightingale_trained']
        self.assertEqual((e['base'], e['rank'], e['grades']), ('en_lace_pink_steward', 'elite', [3, 3]))


class TestQuestsUseNamed(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.enemies = {e['id']: e for e in _load('enemy')}
        cls.quests = {q['id']: q for q in _load('quest')}
        cls.unres = _json('quest.unresolved.json')

    def _foes(self, qid, num):
        n = next(x for x in self.quests[qid]['nodes'] if x['id'] == num)
        spec = n.get('combat') or n.get('netfight')
        return [f['en'] for f in spec['foes']]

    def test_named_foes_point_at_named_enemies(self):
        self.assertIn('en_nm_pth_gunner_1', self._foes('pth_gunner', '3'))
        self.assertIn('en_nm_pth_gunner_2', self._foes('pth_gunner', '7a'))
        self.assertIn('en_nm_fx_lian_1', self._foes('fx_lian', '3a'))
        self.assertIn('en_nm_fc_nectar_1', self._foes('fc_nectar', '3b'))
        self.assertIn('en_nm_fc_blackspring_1', self._foes('fc_blackspring', '3b'))
        self.assertIn('en_nm_fc_nightingale_trained', self._foes('fc_nightingale', '2'))
        self.assertIn('en_nm_cp_mugi_1', self._foes('cp_mugi', '3'))

    def test_every_foe_exists(self):
        for q in self.quests.values():
            for n in q['nodes']:
                spec = n.get('combat') or n.get('netfight')
                if spec:
                    for f in spec['foes']:
                        self.assertIn(f['en'], self.enemies, f'{q["id"]} {n["id"]}')

    def test_no_named_enemy_is_replaced_by_its_base_any_more(self):
        subs = [u for u in self.unres['unresolved'] if '暫以它的 base' in u.get('reason', '')]
        self.assertEqual(subs, [])

    def test_only_one_approximation_left(self):
        subs = [u for u in self.unres['unresolved'] if '暫以' in u.get('reason', '') and u.get('class') == 'approx' and '代替' in u.get('reason', '')]
        self.assertLessEqual(len(subs), 1)   # cp_mugi 的「小一號的玩偶」（別名，暫定，待文件）

    def test_small_doll_alias(self):
        self.assertEqual(self._foes('cp_mugi', '3'), ['en_nm_cp_mugi_1', 'en_masc_peach'])
        al = _json('enemy.named.json')['aliases']
        self.assertEqual(al['小一號的玩偶']['id'], 'en_masc_peach')

    def test_named_ids_stay_in_the_line_they_belong_to(self):
        by_line = _json('enemy.named.json')['by_line']
        for qid, d in by_line.items():
            for k, eid in d.items():
                self.assertIn(eid, self.enemies, f'{qid} {k}')


class TestIdolSplit(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.quests = {q['id']: q for q in _load('quest')}
        cls.com = {c['id']: c for c in _load('commission')}

    def test_two_commissions_instead_of_one(self):
        n = {x['id']: x for x in self.quests['pth_idol']['nodes']}
        self.assertEqual(n['5']['commission'], 'pth_idol_c_bigstage_sign')
        self.assertEqual(n['5a']['commission'], 'pth_idol_c_bigstage_under')
        self.assertNotIn('pth_idol_c_bigstage', self.com)
        self.assertEqual({k for k in self.com if k.startswith('pth_idol_c_bigstage')}, {'pth_idol_c_bigstage_sign', 'pth_idol_c_bigstage_under'})

    def test_each_has_its_own_opponent_district_and_defeat(self):
        s, u = self.com['pth_idol_c_bigstage_sign'], self.com['pth_idol_c_bigstage_under']
        self.assertEqual((s['target_faction'], u['target_faction']), ('kaleido', 'hizakura'))
        self.assertEqual((s['opinion_setup']['opponent']['id'], u['opinion_setup']['opponent']['id']), ('pr_kaleido', 'pr_hizakura'))
        self.assertEqual((s['opinion_setup']['base']['cells'], u['opinion_setup']['base']['cells']), (['wall'], ['relay']))
        self.assertEqual((s['district'], u['district']), ('sakuramachi', 'oldport'))
        self.assertIn('goal_take_center', s['stream_goals'])
        self.assertNotIn('goal_wind_up', s['stream_goals'])
        self.assertIn('goal_wind_up', u['stream_goals'])
        self.assertNotIn('goal_take_center', u['stream_goals'])
        self.assertEqual((s['grade'], u['grade'], s['scale'], u['scale']), (2, 2, 'large', 'large'))
        self.assertIn('exposed', s['defeat_event'])
        self.assertIn('lesson', u['defeat_event'])

    def test_each_has_its_own_map(self):
        def maps(c):
            return {f['map'] for st in c['stages'] for k, f in st['faces'].items() if k == 'meat'}
        self.assertEqual(maps(self.com['pth_idol_c_bigstage_sign']), {'map_venue'})
        self.assertEqual(maps(self.com['pth_idol_c_bigstage_under']), {'map_container_yard'})

    def test_both_pass_schema_and_share_the_topic(self):
        table = schema.load_schema('commission')
        for k in ('pth_idol_c_bigstage_sign', 'pth_idol_c_bigstage_under'):
            self.assertEqual(schema.check_entry(table, self.com[k]), [], k)
        self.assertEqual(self.com['pth_idol_c_bigstage_sign']['opinion_setup']['topic'], self.com['pth_idol_c_bigstage_under']['opinion_setup']['topic'])

    def test_conditions_stay_on_their_own_nodes(self):
        n = {x['id']: x for x in self.quests['pth_idol']['nodes']}
        self.assertIn('pth_idol_signed', n['5']['requires']['flags'])
        self.assertIn('pth_idol_underground', n['5a']['requires']['flags'])


class TestBuildOrder(unittest.TestCase):
    def test_step_between_enemies_and_quests(self):
        names = [s for s, _ in build_all.STEPS]
        self.assertIn('named_enemies.py', names)
        self.assertGreater(names.index('named_enemies.py'), names.index('enemies.py'))
        self.assertGreater(names.index('named_enemies.py'), names.index('build_net_batch.py'))
        self.assertLess(names.index('named_enemies.py'), names.index('quests.py'))


if __name__ == '__main__':
    unittest.main()
