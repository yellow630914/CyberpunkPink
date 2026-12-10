"""不變式 2931。
0e6：8 個任務連動（throttle_found、bots_cleared、song_finished、master_tape、master_copy、trace_log、venue_held、vouched）定為減壓。

不變式：(待編號)　這 8 個連動的型別是 ease（減壓），轉換器不再把它們列進 quest.unresolved.json 的「暫定」。
工單：0e6。出處：dev/work/0e6-link-kinds-proposal.md；docs/log/DECISIONS.md 最後一條（使用者點頭）；docs/content/QUESTS.md 6 條副本的「連動一覽」行。

- 來源檢查：QUESTS.md 的「連動一覽」行裡，這 8 個代號後面緊接「（減壓」。
- 轉換器檢查：q_embed._link_def 讀那幾行得 ease，且不吐「文件沒寫是代勞／減壓／開路哪一種」。
- 結果檢查：讀轉換結果（預設 tools/import/out/all.pack.json 與 quest.unresolved.json；CPP_0E6_OUT 可指別的 out 資料夾）。
  總指揮重建 out/ 之前，結果檢查會因為 out/ 還是舊的而失敗。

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

from lib import q_embed  # noqa: E402

OUT = os.environ.get('CPP_0E6_OUT') or os.path.join(IMPORT, 'out')
PACK = os.path.join(OUT, 'all.pack.json')
UNRESOLVED = os.path.join(OUT, 'quest.unresolved.json')
QUESTS = os.path.join(ROOT, 'docs', 'content', 'QUESTS.md')

IDS = ['throttle_found', 'bots_cleared', 'song_finished', 'master_tape', 'master_copy', 'trace_log', 'venue_held', 'vouched']


def _link_lines():
    with open(QUESTS, encoding='utf-8') as f:
        return [l for l in f.read().split('\n') if '**連動一覽**' in l]


class Source(unittest.TestCase):
    def test_every_id_is_typed_ease_in_every_link_line(self):
        lines = _link_lines()
        for lid in IDS:
            hits = [l for l in lines if f'`{lid}`' in l]
            self.assertTrue(hits, lid)
            for l in hits:
                self.assertRegex(l, r'`' + lid + r'`（減壓', lid)

    def test_converter_reads_ease_without_a_note(self):
        lines = _link_lines()
        for lid in IDS:
            for l in [x for x in lines if f'`{lid}`' in x]:
                notes = []
                d = q_embed._link_def(lid, l, notes)
                self.assertEqual(d['type'], 'ease', lid)
                self.assertEqual(notes, [], lid)


@unittest.skipUnless(os.path.exists(PACK) and os.path.exists(UNRESOLVED), f'沒有轉換結果 {OUT}（先跑 build_all.py，或設 CPP_0E6_OUT）')
class Result(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open(PACK, encoding='utf-8') as f:
            cls.commissions = json.load(f)['content']['commission']
        with open(UNRESOLVED, encoding='utf-8') as f:
            cls.unresolved = json.load(f)['unresolved']

    def test_kinds_are_ease(self):
        seen = set()
        for c in self.commissions:
            for lid in IDS:
                if lid in (c.get('links') or {}):
                    seen.add(lid)
                    self.assertEqual(c['links'][lid]['type'], 'ease', f'{c["id"]} {lid}')
        self.assertEqual(seen, set(IDS), '有連動沒出現在任何委託副本')

    def test_not_in_provisional_list(self):
        bad = [u for u in self.unresolved if any(f'`{lid}`' in (u.get('reason') or '') for lid in IDS)]
        self.assertEqual(bad, [], '這 8 個連動還在 quest.unresolved.json 的暫定裡')
        bad = [u for u in self.unresolved if '文件沒寫是代勞' in (u.get('reason') or '')]
        self.assertEqual(bad, [], '還有連動型別暫定')


if __name__ == '__main__':
    unittest.main()
