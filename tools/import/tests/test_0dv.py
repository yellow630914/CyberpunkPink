"""0dv：0dm 的後續（設計書補代號的中文名、委託副本的連動補名字、兩處結局報酬改寫通順）。

不變式：2930　玩家看得到的委託詞條、連動、結局報酬沒有留代號；委託副本的連動 name 不是 id。
工單：dev/work/0dv-dev-text-followups.md。出處：dev/work/0dm-dev-text-cleanup.md「沒清掉、要設計書補的」、docs/log/DECISIONS.md 0dv 一筆。

- 設計書：COMMISSION_TEMPLATES.md 末尾「附：資料裡出現的代號的中文名」一節，dev_text.name_map 讀它（優先於別的表）。
- 連動的名字：QUESTS.md 的「連動一覽」寫「中文名｜`id`（…）」，lib/q_embed._link_name 讀。
- 掃描：讀轉換結果的總包（預設 tools/import/out/all.pack.json；CPP_0DV_PACK 可指別的檔）。總指揮重建 out/ 之前，掃描的幾條會因為 out/ 還是舊的而失敗。

最高準則：只處理我們自己內建的資料；不碰玩家匯入的世界包與其處理。
"""
import json
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
sys.path.insert(0, IMPORT)

import dev_text  # noqa: E402
from lib import q_embed  # noqa: E402

PACK = os.environ.get('CPP_0DV_PACK') or os.path.join(IMPORT, 'out', 'all.pack.json')

# 工單裡的 8 個代號，加上 0dm 回報一併列出的 2 個（表上本來就有名字、但被別的表夾住對不上）
NAMES = {
    'lethal': '致命打法', 'capture': '制伏打法', 'cornered': '逼到死角', 'goal_take_center': '佔下萬華鏡',
    'suppress_delayed': '鎮溺隊被拖住', 'bridge_lock': '鎖橋', 'pinned': '扣線', 'police': '市警拘留',
    'quarantine': '隔離', 'captive_status': '掌握他的狀況',
}


class CodeNames(unittest.TestCase):
    def test_design_doc_names(self):
        nm = dev_text.name_map()
        for k, v in NAMES.items():
            self.assertEqual(nm.get(k), v, k)

    def test_names_section_has_source_column(self):
        with open(os.path.join(ROOT, 'docs', 'content', 'COMMISSION_TEMPLATES.md'), encoding='utf-8') as f:
            text = f.read()
        sec = text[text.index('## 附：資料裡出現的代號的中文名'):]
        rows = re.findall(r'^\| `([a-z_]+)` \| ([^|]+) \| ([^|]+) \|$', sec, re.M)
        self.assertEqual({r[0] for r in rows}, set(NAMES))
        for k, name, src in rows:
            self.assertGreater(len(src.strip()), 4, f'{k} 要寫出處')

    def test_clean_text_substitutes(self):
        new, moved = dev_text.clean_text('平民在場：隱匿 +2；敵方也不用 `lethal`。', 'clause')
        self.assertEqual(new, '平民在場：隱匿 +2；敵方也不用「致命打法」。')
        self.assertEqual(moved, ['（名字對照：lethal→致命打法）'])   # 搬走的只有名字對照的紀錄，句子本身留著
        new, _ = dev_text.clean_text('保全的預設打法從 `capture` 換成 `lethal`（企業）。', 'clause')
        self.assertEqual(new, '保全的預設打法從「制伏打法」換成「致命打法」（企業）。')
        new, _ = dev_text.clean_text('網內戰敗走 `pinned`。', 'clause')
        self.assertEqual(new, '網內戰敗走「扣線」。')

    def test_explicit_table_beats_auto_pairing(self):
        # `pinned` 在 ENEMY_ROSTER 的表裡夾在「內海」旁邊：自動配對會因為兩個名字對不上而放棄；專門的一節優先
        self.assertEqual(dev_text._explicit_names().get('pinned'), '扣線')


class LinkNames(unittest.TestCase):
    BLOB = '   - **連動一覽**：佔住轉播站｜`venue_held`（→ 輿論：開場佔著地下轉播站）；`good_footage`（→ 輿論：牌庫多一張「英雄」說法牌）；唱完了｜`song_finished`（→ 輿論：開場聲量 +2）。'

    def test_name_before_id(self):
        self.assertEqual(q_embed._link_name('venue_held', self.BLOB), '佔住轉播站')
        self.assertEqual(q_embed._link_name('song_finished', self.BLOB), '唱完了')

    def test_no_name_falls_back_to_id(self):
        self.assertEqual(q_embed._link_name('good_footage', self.BLOB), 'good_footage')

    def test_link_def_uses_name_and_keeps_type(self):
        blob = '連動一覽：突襲計畫｜`raid_plan`（減壓：開場先換位）'
        d = q_embed._link_def('raid_plan', blob, [])
        self.assertEqual(d, {'type': 'ease', 'name': '突襲計畫'})
        blob = '連動一覽：照片完整｜`photo_whole`（開路：給她看照片的 DC 再降一檔）'
        self.assertEqual(q_embed._link_def('photo_whole', blob, []), {'type': 'open', 'name': '照片完整'})

    def test_design_doc_link_lines_all_named(self):
        """0dv 補名字的 28 個代號（30 筆連動），每個都在 QUESTS.md 的連動一覽寫成「名｜`id`（」。"""
        ids = ['venue_held', 'song_finished', 'tag_cleared', 'trace_cut', 'trace_log', 'eye_located', 'photo_whole', 'share_throttled',
               'vouched', 'relay_tapped', 'uplink_trail', 'spirit_shielded', 'ledger_signed', 'old_port', 'doors_braced', 'cams_watch',
               'fire_out', 'corridor_held', 'tape_located', 'master_tape', 'master_copy', 'crow_weld', 'throttle_found', 'bots_cleared',
               'raid_plan', 'beacon_down', 'fortified', 'deep_capsule']
        with open(os.path.join(ROOT, 'docs', 'content', 'QUESTS.md'), encoding='utf-8') as f:
            lines = [l for l in f if '連動一覽' in l]
        for i in ids:
            hit = [l for l in lines if f'`{i}`（' in l]
            self.assertTrue(hit, i)
            for l in hit:
                self.assertRegex(l, r'[^\s：；／（）()`｜*]{1,12}｜`' + i + r'`（', i)


@unittest.skipUnless(os.path.exists(PACK), f'沒有轉換結果 {PACK}（先跑 build_all.py，或設 CPP_0DV_PACK）')
class PackScan(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(PACK, encoding='utf-8') as f:
            cls.content = json.load(f)['content']

    def test_commission_link_names_are_not_ids(self):
        bad = [(c['id'], k) for c in self.content['commission'] for k, v in (c.get('links') or {}).items() if v.get('name') == k]
        self.assertEqual(bad, [], '委託副本的連動 name 還是 id（要在 QUESTS.md 的連動一覽補「名｜`id`」）')

    def test_commission_modifier_text_has_no_code_names(self):
        for m in self.content['commission_modifier']:
            t = m.get('text') or ''
            for k in NAMES:
                self.assertNotIn(k, t, m['id'])

    def test_modifier_sentences_come_back(self):
        by = {m['id']: m.get('text') or '' for m in self.content['commission_modifier']}
        self.assertIn('「人群擋住視線」', by['crowded'])   # 0kq-XC：敵方不用致命打法那一半沒有機制，句子已拿掉
        self.assertIn('「逼到死角」', by['family_home'])
        self.assertIn('「佔下萬華鏡」', by['kaleido_interested'])
        self.assertIn('「鎮溺隊被拖住」', by['suppress_nearby'])
        self.assertIn('追蹤度起始 +15', by['netvigil_sweep'])   # 0kq-XC：90 定位改走鎖橋那一半沒有機制，句子已拿掉
        self.assertIn('「扣線」', by['pink_nest'])
        self.assertIn('「掌握他的狀況」', by['captive_weak'])

    def test_two_ending_rewards_read_through(self):
        ends = {(q['id'], e['id']): e for q in self.content['quest'] for e in q.get('endings', [])}
        t = ends[('fc_nectar', 'end_whitecoat')]['reward']['text']
        self.assertNotIn('，報酬：', t)
        self.assertIn('蜜腺握著你的病歷', t)
        self.assertNotIn('「實驗室」', t)   # 0kq-XC：戰敗事件不讀 fc_nectar_end_whitecoat，那一句已拿掉
        self.assertEqual(ends[('fc_nectar', 'end_whitecoat')]['reward']['xp'], 60)
        self.assertEqual(ends[('fc_nectar', 'end_whitecoat')]['reward']['effects'], [{'kind': 'favor', 'key': 'nectar', 'amount': 20}])
        h = ends[('rg_headmaid', 'end_master')]['reward']
        self.assertEqual(h['text'], '女僕長之後在你的港灣房間打理一切；報酬是調校的原型「忠犬・Homemaker」')
        self.assertEqual(h['xp'], 35)


if __name__ == '__main__':
    unittest.main()
