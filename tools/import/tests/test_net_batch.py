"""網內敵人這一批（IMP-12-net-batch；import-plan I4）：enemies.py 的網內類、enemies_net.py 的欄位解析、build_net_batch.py。

不寫死行號與設計書現在的筆數：筆數與設計書數得出來的東西對（標題、種類欄），其餘比結構。
欄位解析的行為用暫存的假名單驗，不依賴現在的名單寫了什麼。
"""
import json
import os
import re
import tempfile
import unittest

import build_net_batch
import commission_templates
import enemies
import enemies_net as NET
from lib import md, pack, schema
from tests.helpers import ROOT, ROSTER

FAKE_HEAD = '# 敵人名單\n\n## 一、主要企業\n\n### 假勢力（`hizakura`）——II～V\n\n'


def fake_entry(eid='en_t_x', name='測試', rank='雜兵', grades='II～III', kind='蕾絲（粉）', pos='2～3', mode='capture', defeat='`pinned`',
               mods='照表。', weapon='構裝「針」（手槍原型），神經，每次攻擊 1 點 RAM。', ai='`prefer: overloaded`；`focus` 1.0；`flee_below` 0。',
               sig='沒有。', loot='構裝（隨機，要解剖）。', adult=None, desc='一個測試。') -> str:
    t = (f'#### {name}（`{eid}`）\n\n| 位階 | 等級 | 種類 | 站位 | 打法 | 戰敗 |\n|---|---|---|---|---|---|\n| {rank} | {grades} | {kind} | {pos} | {mode} | {defeat} |\n\n'
         f'- **樣子**：{desc}\n- **數值修正**：{mods}\n- **武器**：{weapon}\n- **招牌行動**：{sig}\n- **AI**：{ai}\n- **掉落**：{loot}\n')
    if adult:
        t += f'- **成人場景**：{adult}\n'
    return t + '\n'


def convert_fake(*entries: str, net=True):
    f = tempfile.NamedTemporaryFile('w', suffix='.md', delete=False, encoding='utf-8')
    f.write(FAKE_HEAD + ''.join(entries))
    f.close()
    try:
        r = enemies.convert(f.name, followers=False, net=net)
    finally:
        os.unlink(f.name)
    return r


class KindAndFieldParsers(unittest.TestCase):
    def test_kind_rules(self):
        self.assertEqual(NET.kind_of('蕾絲'), ('lace', ''))
        self.assertEqual(NET.kind_of('蕾絲（粉）'), ('lace', '粉'))
        self.assertEqual(NET.kind_of('程式（遊戲角色）')[0], 'program')
        self.assertEqual(NET.kind_of('化身')[0], 'human')
        self.assertEqual(NET.kind_of('有橋的人（內海的化身）')[0], 'human')
        self.assertEqual(NET.kind_of('有橋的人（深海的化身）')[0], 'human')
        self.assertIsNone(NET.kind_of('有橋的人'))      # 現實的人不是網內類
        self.assertIsNone(NET.kind_of('機器'))

    def test_color_only_a_single_named_color(self):
        self.assertEqual(NET.color_of('粉')[0], 'pink')
        self.assertEqual(NET.color_of('白')[0], 'white')
        self.assertEqual(NET.color_of('黑')[0], 'black')
        for cell in ('', '粉與黑輪流', '白、粉、黑混在一起', '粉；核心層與貞網局的是黑'):
            c, iss = NET.color_of(cell)
            self.assertIsNone(c, cell)
            self.assertTrue(iss, cell)
            self.assertFalse(any(i[3] for i in iss), '顏色不明只記下來，不擋這一筆')

    def test_mods_keys_and_unknown_tokens(self):
        m, iss = NET.parse_mods('感載 ×0.9、防護 +1、攻擊 −1、RAM +1、沉溺 100、敏感度 40。說明。')
        self.assertEqual(m, {'load': 0.9, 'guard': 1, 'attack': -1, 'ram': 1, 'sink': 100, 'sensitivity': 40})
        self.assertEqual(iss, [])
        m, iss = NET.parse_mods('感載 ×0.7；防火牆 +3（守衛程式的規則）。')
        self.assertEqual(m, {'load': 0.7, 'evade': 3})        # 防火牆 → evade（ENEMIES 1.5）
        self.assertEqual(NET.parse_mods('照表。同步固定在深檔。'), ({}, []))
        self.assertEqual(NET.parse_mods('照內海表；感載 ×0.9（它是程式，撐不久）。')[0], {'load': 0.9})
        m, iss = NET.parse_mods('感載 ×0.9、未知詞 +2。')
        self.assertEqual(m, {'load': 0.9})
        self.assertTrue(iss and iss[0][0] == 'dict-miss' and iss[0][3], '有數字又認不得的詞：擋這一筆，不默默丟掉')
        m, iss = NET.parse_mods('防護 +1；她守的是門，比別人厚一點。')
        self.assertEqual((m, iss), ({'guard': 1}, []))        # 沒有數字的是說明的句子
        m, iss = NET.parse_mods('迴避 +1、防火牆 +3。')
        self.assertTrue(any(i[3] for i in iss), '迴避與防火牆都對 evade：不替人合併')

    def test_sync_and_admin(self):
        self.assertEqual(NET.parse_sync(['感載 ×0.9。同步固定在標準檔。'])[0], 'standard')
        self.assertEqual(NET.parse_sync(['同步固定在深檔'])[0], 'deep')
        self.assertEqual(NET.parse_sync(['同步檔位固定在標準。'])[0], 'standard')
        self.assertEqual(NET.parse_sync(['同步會換檔，開場在淺檔。'])[0], 'shift')
        self.assertEqual(NET.parse_sync(['她固定開深檔：自己的檢定 +2'])[0], 'deep')
        self.assertEqual(NET.parse_sync(['沒有']), (None, []))
        self.assertIsNone(NET.parse_sync(['同步固定在深檔', '同步固定在淺檔'])[0])
        self.assertEqual(NET.parse_admin(['她每回合有 2 次管理行動']), 2)
        self.assertEqual(NET.parse_admin(['他每回合可以做 1 次管理行動']), 1)
        self.assertIsNone(NET.parse_admin(['沒有']))

    def test_ai(self):
        a, iss = NET.parse_ai('prefer `overloaded`，並且優先打同步檔位開得深的人；focus 1.0，flee_below 0。')
        self.assertEqual(a, {'prefer': 'overloaded', 'focus': 1.0, 'prefer_deep_sync': True})   # flee_below 0 不寫（U4）
        a, _ = NET.parse_ai('`prefer: nearest`（只用來決定聽誰的腳步）；`focus` 0.5；不撤退。')
        self.assertEqual(a, {'prefer': 'nearest', 'focus': 0.5, 'never_flee': True})
        a, _ = NET.parse_ai('`prefer: nearest`；`focus` 1.0；`flee_below` 0.2。')
        self.assertEqual(a['flee_below'], 0.2)
        a, iss = NET.parse_ai('`prefer`：沉溺最高的人，她覺得那是同伴；`focus` 0.5；`flee_below` 0。')
        self.assertNotIn('prefer', a)
        self.assertEqual(a['note'], '沉溺最高的人，她覺得那是同伴')
        self.assertTrue(iss and not iss[0][3])
        a, iss = NET.parse_ai('prefer `netrunner`，focus 1.0，追蹤度到 60 時撤走。')
        self.assertNotIn('flee_below', a)                    # 名單沒給就不補（欄位表必填 → 整筆不進包）
        a, iss = NET.parse_ai('粉色時 `prefer: overloaded`；黑色時 `prefer: weakest`（看沉溺的反面）；`focus` 1.2；`flee_below` 0。')
        self.assertNotIn('prefer', a)                        # IMP-18：依顏色分的偏好寫 prefer_by_color（X7）
        self.assertEqual(a['prefer_by_color'], {'pink': 'overloaded', 'black': 'weakest'})
        self.assertEqual(a['focus'], 1.2)
        self.assertNotIn('flee_below', a)
        self.assertFalse(any(i[3] for i in iss))
        a, iss = NET.parse_ai('prefer `overloaded`；另一個 prefer `weakest`；`focus` 1。')
        self.assertTrue(any(i[3] for i in iss), '兩個 prefer 不是依顏色分的：欄位只收一個，擋這一筆')

    def test_defeat_and_mode(self):
        self.assertEqual(NET.parse_defeat('`pinned`'), ('pinned', []))
        self.assertEqual(NET.parse_defeat('預設'), (None, []))
        d, iss = NET.parse_defeat('`pinned`（保全收人之後照 `lab`）')
        self.assertEqual(d, 'pinned')
        self.assertTrue(iss and not iss[0][3])
        # IMP-18：U11 的五種寫法
        self.assertEqual(NET.parse_defeat('`"inherit"`'), ('inherit', []))
        self.assertEqual(NET.parse_defeat('`"none"`'), ('none', []))
        self.assertEqual(NET.parse_defeat('`"disconnect"`'), ('disconnect', []))
        self.assertEqual(NET.parse_defeat('`"polluted"`（照 ENEMIES 第 9 節）')[0], 'polluted')
        self.assertEqual(NET.parse_defeat('`{ "disconnect": true, "deposit": true }`'), ({'disconnect': True, 'deposit': True}, []))
        self.assertEqual(NET.parse_defeat('`{ "disconnect": true, "sink": [10, 20] }`')[0], {'disconnect': True, 'sink': [10, 20]})
        self.assertEqual(NET.parse_defeat('`{ "event": "pinned", "then": "lab" }`'), ({'event': 'pinned', 'then': 'lab'}, []))
        d, iss = NET.parse_defeat('粉：`"pinned"`；黑的變體：`"polluted"`（兩個變體各寫一個，引擎不分色）')
        self.assertEqual(d, 'pinned')
        self.assertTrue(iss and not iss[0][3])
        d, iss = NET.parse_defeat('`"pinned"`（黑的變體另寫：`"polluted"`）')
        self.assertEqual(d, 'pinned')
        self.assertTrue(iss and not iss[0][3])
        d, iss = NET.parse_defeat('地下 `lesson`／公司 `exposed`')
        self.assertEqual(d, ['lesson', 'exposed'])
        self.assertTrue(iss and not iss[0][3])
        self.assertEqual(NET.parse_defeat('—'), (None, []))
        d, iss = NET.parse_defeat('照同場的主人')
        self.assertIsNone(d)
        self.assertEqual(iss[0][0], 'enum-miss')
        for cell in ('lethal', 'neural', 'capture'):
            self.assertEqual(NET.parse_mode(cell), (cell, []))
        self.assertEqual(NET.parse_mode('不攻擊'), ('none', []))
        self.assertEqual(NET.parse_mode('`employer`（照同場其他敵人最多的打法，GQ2）'), ('employer', []))
        m, iss = NET.parse_mode('capture／neural')
        self.assertEqual(m, 'capture')
        self.assertTrue(iss and not iss[0][3])
        m, iss = NET.parse_mode('亂寫')
        self.assertIsNone(m)
        self.assertEqual(iss[0][0], 'enum-miss')
        self.assertFalse(iss[0][3], '內海的兵種 mode 可以不寫：不擋這一筆')

    def test_prefer_by_color_copy_and_ram_zero(self):
        c, iss = NET.parse_copy('照表。開場時牠挑一個入侵者複製（`copy: { "pick": "intruder", "damage_type": "pleasure" }`；x）。',
                                '（固定構裝，近似）：IV 級 `constructs: [ { "id": "m", "class": "smg", "type": "pleasure", "ram": 1 } ]`、`sync: "standard"`；V 級 `[ { "id": "m", "class": "rifle", "ram": 2 } ]`、`sync: "deep"`。')
        self.assertEqual(c['copy'], {'pick': 'intruder', 'damage_type': 'pleasure'})
        self.assertEqual(c['sync'], 'standard')
        self.assertEqual(c['constructs'][0]['class'], 'smg')
        self.assertTrue(any(i[0] == 'ambiguous' and not i[3] for i in iss), 'V 級的那一組沒有轉，要記下來')
        self.assertEqual(NET.parse_copy('照表。', ''), ({}, []))


class ConstructParsing(unittest.TestCase):
    def test_sentence_shapes_seen_in_the_roster(self):
        cases = [
            ('構裝「撣子」（衝鋒槍原型），神經，每次攻擊 1 點 RAM。', {'class': 'smg', 'name': '撣子', 'type': 'neural', 'ram': 1}),
            ('「蝕針」，手槍的原型，快感，每次攻擊花 1 點 RAM。', {'class': 'pistol', 'name': '蝕針', 'type': 'pleasure', 'ram': 1}),
            ('擁抱（構裝，原型：近戰）、快感、RAM 1。', {'class': 'melee', 'name': '擁抱', 'type': 'pleasure', 'ram': 1}),
            ('武器構裝（鎖橋針，原型是手槍），神經，花 1 RAM，距離 1～4。', {'class': 'pistol', 'name': '鎖橋針', 'type': 'neural', 'ram': 1, 'range': [1, 4]}),
            ('「灌」，重型的原型，快感，每次攻擊 2 點 RAM，打相鄰的兩格。', {'class': 'heavy', 'name': '灌', 'type': 'pleasure', 'ram': 2}),
            ('構裝「撈網」（霰彈槍原型），神經，每次攻擊 1 點 RAM，命中時把目標拉近一格。', {'class': 'shotgun', 'name': '撈網', 'type': 'neural', 'ram': 1, 'traits': ['pull']}),
        ]
        for text, want in cases:
            cons, iss = NET.parse_constructs(text, [], [])
            self.assertEqual(len(cons), 1, text)
            self.assertEqual({k: v for k, v in cons[0].items() if k != 'id'}, want, text)
            self.assertEqual(cons[0]['id'], 'c1')

    def test_ids_are_generated_in_order_and_unique(self):
        cons, _ = NET.parse_constructs('「甲」，近戰的原型，神經，每次攻擊 1 點 RAM。「乙」，步槍的原型，快感，每次攻擊 2 點 RAM。', [], [])
        self.assertEqual([c['id'] for c in cons], ['c1', 'c2'])
        self.assertEqual(list(cons[0])[0], 'id')

    def test_no_weapon_and_non_weapon_sentences(self):
        self.assertEqual(NET.parse_constructs('沒有。', [], []), ([], []))
        cons, iss = NET.parse_constructs('沒有。它的動作是搖鈴：標記一個人。', [], [])
        self.assertEqual(cons, [])
        self.assertEqual([i[0] for i in iss], ['residual'])       # 動作說明不丟、也不亂放：記下來

    def test_zero_ram_is_not_invented(self):
        cons, iss = NET.parse_constructs('「咬」，近戰的原型，神經，不花 RAM。', [], [])
        self.assertEqual(cons[0]['ram'], 0)                    # IMP-18：欄位表現在收 0（U2），「不花 RAM」照寫 0
        self.assertEqual(iss, [])

    def test_unmapped_prototype_blocks_and_is_not_guessed(self):
        for w in ('干擾',):   # IMP-18：鞭 → whip 已收
            cons, iss = NET.parse_constructs(f'「繫」，{w}的原型，快感，每次攻擊 1 點 RAM。', [], [])
            self.assertEqual(cons, [])
            self.assertTrue(iss and iss[0][0] == 'dict-miss' and iss[0][3], w)

    def test_residual_clauses_are_kept_as_notes(self):
        cons, iss = NET.parse_constructs('「花粉」，霰彈槍的原型，快感，每次攻擊 1 點 RAM，打一格上的所有人。', [], [])
        self.assertEqual(cons[0]['class'], 'shotgun')
        self.assertTrue(any(i[0] == 'residual' and '打一格上的所有人' in i[1] for i in iss))

    def test_sub_bullets_are_read(self):
        cons, _ = NET.parse_constructs('', ['武器構裝（甲，原型是手槍），神經，花 1 RAM，距離 1～4。', '武器構裝（乙，原型是近戰），神經，花 1 RAM，只能打近身。'], [])
        self.assertEqual([c['class'] for c in cons], ['pistol', 'melee'])


class EntryConversion(unittest.TestCase):
    def test_lace_entry_fields(self):
        r = convert_fake(fake_entry(mods='感載 ×0.9、防護 +1。同步固定在標準檔。', ai='prefer `overloaded`，並且優先打同步檔位開得深的人；focus 1.0，flee_below 0。', adult='服從、溺愛（說明）'))
        v = enemies.validate(r)
        self.assertEqual(v['rejected'], {})
        e = v['entries'][0]
        self.assertEqual(e['kind'], 'lace')
        self.assertEqual(e['color'], 'pink')
        self.assertEqual(e['mode'], 'capture')
        self.assertEqual(e['mods'], {'load': 0.9, 'guard': 1})
        self.assertEqual(e['sync'], 'standard')
        self.assertEqual(e['constructs'], [{'id': 'c1', 'class': 'pistol', 'name': '針', 'type': 'neural', 'ram': 1}])
        self.assertNotIn('weapons', e)
        self.assertEqual(e['ai']['prefer_deep_sync'], True)
        self.assertEqual(e['defeat'], 'pinned')
        self.assertEqual(e['adult'], ['服從', '溺愛'])
        self.assertEqual(e['signature'], [])
        self.assertEqual(r['net_ids'], ['en_t_x'])
        self.assertEqual(e['faction'], 'hizakura')

    def test_program_no_attack_mode_is_left_out_not_guessed(self):
        r = convert_fake(fake_entry(eid='en_t_p', kind='程式', pos='掛在 2～3', mode='不攻擊', defeat='照同場的主人', mods='感載 ×0.7；防火牆 +3（守衛程式的規則）。',
                                    weapon='沒有。它的動作是搖鈴：標記一個人。', ai='`prefer: nearest`；`focus` 0.5；不撤退。', loot='沒有。被解剖時有一點機會拿到工具構裝。'))
        v = enemies.validate(r)
        self.assertEqual(v['rejected'], {})
        e = v['entries'][0]
        self.assertEqual(e['kind'], 'program')
        self.assertEqual(e['mode'], 'none')                 # IMP-18：「不攻擊」寫 none（U7）
        self.assertNotIn('defeat', e)                       # 「照同場的主人」是舊寫法，要寫 `"inherit"`
        self.assertNotIn('constructs', e)
        self.assertEqual(e['mods'], {'load': 0.7, 'evade': 3})
        self.assertEqual(e['position'], {'prefer': [2, 3]})
        self.assertEqual(e['loot'], [{'text': '被解剖時有一點機會拿到工具構裝'}])    # 第一句「沒有」不是一筆掉落
        classes = {u['class'] for u in r['unresolved'] if u['id'] == 'en_t_p'}
        self.assertIn('enum-miss', classes)
        self.assertIn('residual', classes)
        self.assertTrue(all(u.get('hold') is False for u in r['unresolved'] if u['id'] == 'en_t_p' and u['class'] in ('enum-miss', 'residual')))

    def test_avatar_is_human_with_constructs(self):
        r = convert_fake(fake_entry(eid='en_t_a', kind='有橋的人（內海的化身）', mode='neural', defeat='預設', ai='`prefer: netrunner`；`focus` 1.0；`flee_below` 0.2（拔線）。',
                                    mods='RAM +1。她每回合有 2 次管理行動；同步會換檔。'))
        v = enemies.validate(r)
        self.assertEqual(v['rejected'], {})
        e = v['entries'][0]
        self.assertEqual((e['kind'], e['admin'], e['sync']), ('human', 2, 'shift'))
        self.assertNotIn('color', e)
        self.assertTrue(e['constructs'])

    def test_missing_required_value_keeps_entry_out(self):
        # 欄位表現在只有 ai.focus 必填（0a2efc9 把 flee_below 改成選填，沒寫是 0）；AI 沒有 focus 的整筆不進包，不補
        r = convert_fake(fake_entry(eid='en_t_w', ai='prefer `netrunner`，追蹤度到 60 時撤走。'))
        v = enemies.validate(r)
        self.assertIn('en_t_w', v['rejected'])
        self.assertEqual(v['entries'], [])

    def test_missing_flee_below_is_optional(self):
        # IMP-17：舊版這裡預期被擋；flee_below 現在選填，名單沒寫就不寫（不補 0）
        r = convert_fake(fake_entry(eid='en_t_f', ai='prefer `netrunner`，focus 1.0，追蹤度到 60 時撤走。'))
        v = enemies.validate(r)
        self.assertEqual(v['rejected'], {})
        self.assertNotIn('flee_below', v['entries'][0]['ai'])

    def test_unmapped_prototype_keeps_entry_out(self):
        r = convert_fake(fake_entry(eid='en_t_z', weapon='構裝「牽繩」（干擾原型），神經，每次攻擊 1 點 RAM。'))
        v = enemies.validate(r)
        self.assertEqual(list(v['rejected']), ['en_t_z'])
        self.assertEqual(v['rejected']['en_t_z']['kind'], 'unresolved')

    def test_position_without_digit_keeps_entry_out(self):
        r = convert_fake(fake_entry(eid='en_t_q', pos='照它複製的那個人'))
        v = enemies.validate(r)
        self.assertIn('en_t_q', v['rejected'])

    def test_no_net_flag_skips_with_reason(self):
        r = convert_fake(fake_entry(eid='en_t_s'), net=False)
        self.assertEqual(r['entries'], [])
        self.assertIn('en_t_s', r['skipped'])
        self.assertEqual(r['net_ids'], [])

    def test_reality_entries_are_untouched_by_net_code(self):
        reality = fake_entry(eid='en_t_r', kind='有橋的人', pos='2', mode='capture', defeat='預設', weapon='手槍（短管槍），物理，彈匣 2。', mods='照表。')
        r = convert_fake(reality, fake_entry(eid='en_t_n'))
        r2 = convert_fake(reality, net=False)
        mine = next(e for e in r['entries'] if e['id'] == 'en_t_r')
        self.assertEqual(mine, r2['entries'][0])
        self.assertIn('weapons', mine)
        self.assertNotIn('constructs', mine)


class FullDocument(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = enemies.convert()
        cls.v = enemies.validate(cls.r)
        doc = md.load(ROSTER)
        cls.net_heads = []
        for h in md.headings(doc):
            if h.level == 4 and h.id and h.id.startswith('en_'):
                tbs = md.tables(doc, h.line + 1, h.end)
                if tbs and tbs[0].rows and NET.kind_of(tbs[0].rows[0].by.get('種類', '')):
                    cls.net_heads.append((h.id, tbs[0].rows[0].by))
        cls.net_written = [e for e in cls.v['entries'] if e['id'] in set(cls.r['net_ids'])]

    def test_every_net_heading_is_converted_and_none_is_skipped(self):
        self.assertTrue(self.net_heads)
        self.assertEqual(sorted(i for i, _ in self.net_heads), sorted(self.r['net_ids']))
        for i in self.r['skipped']:
            self.assertNotIn(i, self.r['net_ids'])
        wrote = {e['id'] for e in self.v['entries']}
        for i, _ in self.net_heads:
            self.assertTrue(i in wrote or i in self.v['rejected'], i)       # 進包或有問題清單，沒有第三種下場

    def test_written_net_entries_pass_schema_and_have_source(self):
        t = schema.load_schema('enemy')
        self.assertTrue(self.net_written)
        for e in self.net_written:
            self.assertEqual(schema.check_entry(t, e), [], e['id'])
            s = self.v['src'][e['id']]
            self.assertEqual(s['doc'], 'docs/content/ENEMY_ROSTER.md')
            self.assertIn(e['id'], s['section'])
            self.assertIn(e['kind'], ('lace', 'program', 'human'))
            self.assertNotIn('weapons', e)
            self.assertIn(e['faction'], enemies.faction_ids() | {'none'})

    def test_constructs_ids_unique_and_class_known(self):
        classes = set(NET.CLASS.values())
        for e in self.net_written:
            ids = [c['id'] for c in e.get('constructs', [])]
            self.assertEqual(len(ids), len(set(ids)), e['id'])
            for c in e.get('constructs', []):
                self.assertIn(c['class'], classes, e['id'])
                if 'copy' not in e:   # copy 旁邊的固定構裝（GQ1 (b)）自己有 id
                    self.assertRegex(c['id'], r'^c\d+$')

    def test_mode_cell_not_in_enum_is_never_written(self):
        """打法欄：lethal／neural／capture 照寫；不攻擊→none、employer→employer、capture／neural→capture（IMP-18，U7）；其餘不寫、unresolved 有一筆 enum-miss。"""
        by_id = {e['id']: e for e in self.net_written}
        for i, row in self.net_heads:
            e = by_id.get(i)
            if e is None:
                continue
            cell = row['打法'].strip()
            if cell in NET.MODE_ENUM:
                self.assertEqual(e.get('mode'), cell, i)
            elif cell == '不攻擊':
                self.assertEqual(e.get('mode'), 'none', i)
            elif cell.startswith('`employer`'):
                self.assertEqual(e.get('mode'), 'employer', i)
            elif cell == 'capture／neural':
                self.assertEqual(e.get('mode'), 'capture', i)
            else:
                self.assertNotIn('mode', e, i)
                self.assertTrue(any(u['id'] == i and u['class'] == 'enum-miss' and u['text'] == cell for u in self.r['unresolved']), i)

    def test_zero_ram_constructs_are_flagged_and_have_no_ram(self):
        flagged = {u['id'] for u in self.r['unresolved'] if u['class'] == 'ram-zero'}
        for e in self.net_written:
            for c in e.get('constructs', []):
                if 'ram' not in c:
                    self.assertIn(e['id'], flagged, e['id'])

    def test_no_hidden_holds_in_written_entries(self):
        held = {u['id'] for u in self.r['unresolved'] if u.get('hold', True)}
        for e in self.v['entries']:
            self.assertNotIn(e['id'], held, e['id'])

    def test_rejected_net_entries_say_why(self):
        for i in self.r['net_ids']:
            if i in self.v['rejected']:
                self.assertTrue(self.v['rejected'][i]['problems'], i)

    def test_deep_sea_creatures_all_have_a_fate(self):
        """en_deep_* 全部有下場（進包，或有擋住的理由）；進包的 kind 是 program 或 human。"""
        ids = [i for i, _ in self.net_heads if i.startswith('en_deep_')]
        self.assertTrue(ids)
        wrote = {e['id']: e for e in self.v['entries']}
        for i in ids:
            self.assertTrue(i in wrote or self.v['rejected'].get(i, {}).get('problems'), i)

    def test_pack_loads_shape(self):
        p = pack.new_pack('import_test', 'import 測試', role='base', content={'enemy': self.v['entries']})
        d = json.loads(pack.pack_to_json(p))
        self.assertEqual(pack.manifest_problems(d), [])


class BuildNetBatch(unittest.TestCase):
    def test_writes_net_only_pack_and_diff(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(enemies.main(['--out', d, '--no-followers']), 0)
            self.assertEqual(build_net_batch.main(['--out', d]), 0)
            with open(os.path.join(d, 'net-batch.pack.json'), encoding='utf-8') as f:
                p = json.load(f)
            self.assertEqual(pack.manifest_problems(p), [])
            with open(os.path.join(d, 'enemy.unresolved.json'), encoding='utf-8') as f:
                meta = json.load(f)
            ids = {e['id'] for e in p['content']['enemy']}
            self.assertTrue(ids)
            self.assertTrue(ids <= set(meta['net_ids']))
            with open(os.path.join(d, 'enemy_net.diff.json'), encoding='utf-8') as f:
                diff = json.load(f)
            self.assertIn('rows', diff)
            for r in diff['rows']:
                self.assertIn(r['id'], ids)


class CommissionBranchesNone(unittest.TestCase):
    """委託擬稿定案：`branches` 寫「無」＝這一型沒有那種分支（S5）→ 那個鍵不寫、不算待補。"""

    def test_none_cells_leave_the_key_out_and_are_not_pending(self):
        doc = md.load(os.path.join(ROOT, commission_templates.DOC))
        hs = md.headings(doc)
        r = commission_templates.convert_types_links(doc, hs)
        by = {t['id']: t for t in r['types']}
        seen_none = 0
        for h in hs:
            if h.id not in by:
                continue
            line = next((l for l in doc.lines[h.line:h.end] if l.startswith('- **路的基本功**')), None)
            if line is None:
                continue
            for key in ('stealth', 'talk'):
                m = re.search(r'`' + key + r'`\s*→\s*([^；。]*)', line)
                if m and m.group(1).strip().startswith('無'):
                    seen_none += 1
                    self.assertNotIn(key, by[h.id]['branches'], h.id)
                    self.assertNotIn('branches', by[h.id]['_state'], h.id)
        self.assertGreater(seen_none, 0)


if __name__ == '__main__':
    unittest.main()
