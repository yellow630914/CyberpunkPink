"""0bd：露露餐館的老闆是露露（dev/work/0bd-content-fixes.md）。

docs/world/NPCS.md 14.2 的 npc_lulu 那一列站位寫「顧店」：露露在餐館（b_hive_east／F6）的每個時段都是顧店的人，
店裡不會出現無名的「老闆」（引擎 npcs/room.ts：顧店的人 = 寫了 post: host 的具名 NPC → 街區寫的主人 → 無名店員）。
也檢查生命軌跡的選項句子（docs/content/LIFEPATH.md；單看一句要懂，下拉裡沒有表名）。
要先跑過 tools/import/build_all.py（讀 out/）。
"""
import json
import os
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'out')
SEGMENTS = {'dawn', 'morning', 'noon', 'afternoon', 'prime', 'late'}


def table(name):
    with open(os.path.join(OUT, name + '.json'), encoding='utf-8') as f:
        return json.load(f)


# 0bd 第二批：在自己店面當老闆、店長、館主的人，出沒表在那間店的每一列都顧店（NPCS 14.2 站位欄）
OWNERS = {
    'npc_lulu': ('b_hive_east', 'F6'),
    'npc_fengfeng': ('b_hive_tower4', 'F4'),
    'npc_pudding': ('b_sakuramachi_senbon', 'F2'),
    'npc_theo_mensah': ('b_kabuki42_upper', 'F4'),
}
# 不補的（理由見 dev/work/0bd-content-fixes.md）：桃桃七號（白天不站櫃台，整天一列拆不開）、瑪姬（師傅）、凪（領班）、白薇（地標沒有 N）、金章女僕（會員）
# 桃桃七號 0co（使用者 2026-12-10）起全天顧店，不在這份清單
NOT_HOSTS = ['npc_maggie', 'npc_nagi', 'npc_baiwei', 'npc_maid_gold']


class OwnersHost(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.npcs = {n['id']: n for n in table('npc')}

    def test_each_owner_hosts_own_shop(self):
        for i, (b, f) in OWNERS.items():
            rows = [h for h in self.npcs[i]['haunts'] if h.get('block') == b and h.get('facility') == f]
            self.assertTrue(rows, i)
            self.assertTrue(all(h.get('post') == 'host' for h in rows), i)

    def test_others_not_changed(self):
        for i in NOT_HOSTS:
            self.assertFalse([h for h in self.npcs[i]['haunts'] if 'post' in h], i)


class LuluOwner(unittest.TestCase):
    def test_lulu_hosts_her_diner_every_segment(self):
        lulu = {n['id']: n for n in table('npc')}['npc_lulu']
        rows = [h for h in lulu['haunts'] if h.get('block') == 'b_hive_east' and h.get('facility') == 'F6']
        self.assertTrue(rows)
        self.assertTrue(all(h.get('post') == 'host' for h in rows))
        self.assertEqual(SEGMENTS, {t for h in rows for t in h['time']})

    def test_nobody_else_hosts_that_diner(self):
        for n in table('npc'):
            if n['id'] == 'npc_lulu':
                continue
            for h in n.get('haunts', []):
                if h.get('block') == 'b_hive_east' and h.get('facility') == 'F6':
                    self.assertNotEqual(h.get('post'), 'host', n['id'])


class LifepathTextsStandAlone(unittest.TestCase):
    """下拉選項只有這一句：家人要有「家人」、朋友要有「朋友」……（不靠表名）。"""
    SUBJECT = {'family': '家人', 'friend': '朋友', 'enemy': '仇人', 'ex': '舊情人', 'want': '想要的', 'sex': '性經歷'}

    def test_each_sentence_names_its_subject(self):
        for e in table('lifepath_entry'):
            key = self.SUBJECT.get(e['table'])
            if key is None:
                continue
            if e['table'] == 'friend' and e['id'] == 'lp_friend_none':
                key = '朋友'
            for s in [e['text'], *e.get('texts', {}).values()]:
                if e['table'] == 'sex':
                    self.assertTrue('性經歷' in s or '性經驗' in s, f"{e['id']}：{s}")
                else:
                    self.assertIn(key, s, f"{e['id']}：{s}")

    def test_no_dangling_death_sentence(self):
        gone = next(e for e in table('lifepath_entry') if e['id'] == 'lp_family_gone')
        self.assertEqual(gone['texts']['hive'], '家人過世了，樓上樓下的鄰居一起幫忙送行')


if __name__ == '__main__':
    unittest.main()
