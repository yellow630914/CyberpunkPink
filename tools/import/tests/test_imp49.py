"""IMP-49（Q-G）：委託副本、輿論戰、直播目標轉成真正的內容。

規格：docs/content/QUESTS.md（委託副本、輿論戰設定、直播目標）、COMMISSION_TEMPLATES.md、OPINION／MEDIA。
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

from lib import q_embed, schema  # noqa: E402


def _load(kind):
    p = os.path.join(OUT, kind + '.json')
    if not os.path.exists(p):
        raise unittest.SkipTest(f'{p} 還沒產出')
    d = json.load(open(p, encoding='utf-8'))
    return d if isinstance(d, list) else d.get('entries', [])


class TestEmbedded(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.quests = {e['id']: e for e in _load('quest')}
        cls.commissions = {e['id']: e for e in _load('commission')}
        cls.topics = {e['id']: e for e in _load('topic')}
        cls.goals = {e['id']: e for e in _load('stream_goal')}

    def _nodes(self, kind):
        return [(q, n) for q in self.quests.values() for n in q['nodes'] if n['kind'] == kind]

    def test_commission_nodes_reference_existing_entries(self):
        nodes = self._nodes('commission')
        self.assertGreater(len(nodes), 40)
        for q, n in nodes:
            # 0dp-4：傳奇終幕寫 variants（DATA 14.9），每一版各引用一份委託，不寫 commission
            ids = [v['commission'] for v in n['variants']] if n.get('variants') else [n['commission']]
            for cid in ids:
                c = self.commissions.get(cid)
                self.assertIsNotNone(c, (q['id'], n['id']))
                self.assertEqual(c.get('series'), q['id'], (q['id'], n['id']))   # 引擎核對：series 要等於任務線 id

    def test_commission_entries_pass_schema(self):
        sch = schema.load_schema('commission')
        for c in self.commissions.values():
            self.assertEqual(schema.check_entry(sch, c), [], c['id'])

    def test_commission_shape(self):
        n = {'small': 3, 'medium': 4, 'large': 5}
        for c in self.commissions.values():
            self.assertEqual(len(c['stages']), n[c['scale']], c['id'])
            self.assertEqual(list(c['stages'][-1]['faces']), [c['main']], c['id'])
            self.assertEqual(q_embed._problems(c), [], c['id'])

    def test_opinion_nodes_have_setup_and_topic(self):
        nodes = self._nodes('opinion')
        self.assertGreater(len(nodes), 10)
        for q, n in nodes:
            s = n['opinion']['setup']
            t = s.get('topic')
            if isinstance(t, str):
                self.assertIn(t, self.topics, (q['id'], n['id']))

    def test_pth_idol_ending_flag_reachable(self):
        # IMP-47 Q8：副本內文才立的結局旗標，現在接到任務點的結果上
        q = self.quests['pth_idol']
        flags = {f for n in q['nodes'] for br in ('success', 'fail') for f in (n.get(br) or {}).get('set_flags', [])}
        for end in q.get('endings', []):
            self.assertIn(end.get('flag') or end['id'], flags | {end['id']})
        self.assertTrue(any(n['kind'] == 'commission' for n in q['nodes']))

    def test_stream_goals_named_and_referenced_exist(self):
        for g in self.goals.values():
            self.assertTrue(g.get('name'), g['id'])
        for c in self.commissions.values():
            for g in c.get('stream_goals', []):
                self.assertIn(g, self.goals, c['id'])

    def test_popularity_condition_uses_pc_id(self):
        # 引擎的條件不換 $pc（字面 id 讀成 0）；主角 id 固定 pc
        txt = json.dumps(list(self.quests.values()), ensure_ascii=False)
        self.assertNotIn('"key": "$pc", "min"', txt)


class TestJsonBlock(unittest.TestCase):
    def test_unwraps_opinion_setup_key_and_pseudo_values(self):
        lines = ['- **opinion_setup**（說明）：', '```json', '"opinion_setup": {', '"topic": {"id": "tp_x"},', '"opponent": {"id": "pr_a（地下的）或 pr_b（簽約的）"}', '}', '```']
        js = q_embed._json_block(lines)
        self.assertEqual(js['topic']['id'], 'tp_x')
        self.assertEqual(js['opponent']['id'], 'pr_a')


if __name__ == '__main__':
    unittest.main()
