"""切片 B（物品）：items.py 與 build_slice_b.py 的單元測試（工單 IMP-4-slice-b）。

不寫死設計書的行號或筆數：筆數與設計書裡數得出來的東西對（表的 id 欄），其餘比結構（欄位在不在、值合不合欄位表）。
「待補」「缺欄」的行為用暫存的假文件測，不依賴現在文件寫了什麼。
"""
import json
import os
import tempfile
import unittest

import build_slice_b
import items
from lib import coverage, md, pack, refs, schema
from tests.helpers import ROOT

HEAD14 = '## 14. 機甲與載具\n\n### 14.4 機甲的武裝\n\n| 名字 | id | 牌子 | 原型 | 級 | 傷害 | 距離 | 彈匣 | 遮蔽倍率 | 特性 | 價 |\n|---|---|---|---|---|---|---|---|---|---|---|\n'
BRANDS = '## 1. 說明\n\n### 1.2 牌子\n\n| 牌子 | id | 係數 | 牌子 | id | 係數 |\n|---|---|---|---|---|---|\n| 黑泉 | `blackspring` | 1.3 | 崑崙 | `kunlun` | 1 |\n\n'
SKIN_HEAD = '## 11. 構裝與 SKIN\n\n### 11.8 SKIN\n\n| 名字 | id | 剪裁 | 牌子 | 風格 | 風格值 | 曝露度 | 成人向 | 樣子 | 哪裡拿 | 價 |\n|---|---|---|---|---|---|---|---|---|---|---|\n'


def write_tmp(text: str) -> str:
    f = tempfile.NamedTemporaryFile('w', suffix='.md', delete=False, encoding='utf-8')
    f.write(text)
    f.close()
    return f.name


def convert_text(text: str):
    path = write_tmp(text)
    try:
        return items.convert(path)
    finally:
        os.unlink(path)


class RealDocTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.c = items.convert()
        cls.doc_ids = set()
        for t in md.tables(cls.c.doc, 1, None, cls.c.hs):
            if 'id' in t.header:
                for r in t.rows:
                    if r.ok:
                        i = items.id_of(r.by.get('id', ''))
                        if i:
                            cls.doc_ids.add(i)
        cls.conv = {k: {e['id'] for e in cls.c.out[k]} for k in items.KINDS if k != 'position'}

    def test_every_doc_id_is_accounted_for(self):
        """ITEMS 每個 id 欄的 id：轉成某一種（含「一列多級」展開成 <id>_<n>），或在「不轉」的說明裡。沒有第三種。"""
        allc = set().union(*self.conv.values())
        skipped = {k.split(':', 1)[-1] for k in self.c.skipped}
        lost = [i for i in self.doc_ids
                if i not in allc and i not in skipped and not any(x.startswith(i + '_') and x[len(i) + 1:].isdigit() for x in allc)]
        self.assertEqual(lost, [])
        self.assertGreater(len(self.doc_ids), 100)

    def test_each_entry_has_source_and_prefix(self):
        prefix = {'part': ('part_',), 'blueprint': ('cyb_', 'wpn_', 'arm_'), 'construct': ('cs_',), 'skin': ('skin_',), 'mech_frame': ('mf_',),
                  'mech_weapon': ('mw_',), 'quirk': ('cx_', 'cq_', 'uq_'), 'vehicle': ('vh_',), 'quickhack': ('cs_',)}
        for k in items.KINDS:
            if k == 'position':
                continue
            for e in self.c.out[k]:
                s = self.c.src[k][e['id']]
                self.assertEqual(s['doc'], items.DOC)
                self.assertTrue(s['section'] and s['line'] > 0, e['id'])
                if k in prefix:
                    self.assertTrue(e['id'].startswith(prefix[k]), e['id'])

    def test_finished_entries_pass_schema_and_refs(self):
        res = {k: items.finish(self.c, k) for k in items.KINDS if k != 'position'}
        ids = {k: {e['id'] for e in r['ok']} for k, r in res.items()}
        for k, r in res.items():
            table = schema.load_schema(k)
            for e in r['ok']:
                self.assertEqual(schema.check_entry(table, e), [], e['id'])
                self.assertFalse([x for x in e if x.startswith('_')], e['id'])
            partial_ids = {e['id'] for e in r['partial']}
            for bad in refs.check_refs(k, r['ok'], ids):
                # 引用到沒進包的筆（缺欄位的）是允許的，但要真的在 partial 裡
                self.assertTrue(any(bad['value'] in {x['id'] for x in res[t]['partial']} for t in res), bad)
            self.assertTrue(partial_ids.isdisjoint(ids[k]))

    def test_partial_always_says_why(self):
        for k in items.KINDS:
            r = items.finish(self.c, k)
            for e in r['partial']:
                self.assertTrue(e['_state'], e.get('id') or e.get('name'))
                self.assertTrue(all(isinstance(v, str) and v for v in e['_state'].values()))

    def test_adult_props_are_transcribed(self):
        """成人道具照抄：id 有 it_toy_ 前綴的，每一個都在 item（進包或 partial），沒有被刪掉、沒有自己加旗標。"""
        toys = {i for i in self.doc_ids if i.startswith('it_toy_')}
        self.assertTrue(toys)
        got = {e['id'] for e in self.c.out['item']}
        self.assertTrue(toys <= got | {i for i in got})
        for e in self.c.out['item']:
            self.assertFalse({k for k in e if 'adult' in k or 'review' in k or 'censor' in k})

    def test_engine_ids_are_reused(self):
        """I2：引擎已有的 id，轉出來用同一個 id（找不到的只能是 ITEMS 沒寫的二手車）。"""
        pairs = [('engine/data/rules/items.json', 'item'), ('engine/data/rules/constructs.json', 'construct'),
                 ('engine/data/world/vehicles.json', 'vehicle'), ('engine/data/world/mech_frames.json', 'mech_frame')]
        for rel, kind in pairs:
            with open(os.path.join(ROOT, rel), encoding='utf-8') as f:
                eng = json.load(f)
            eng = eng if isinstance(eng, list) else eng.get('entries', [])
            for e in eng:
                if e['id'] not in self.conv[kind]:
                    self.assertTrue(e.get('name', '').startswith('二手'), f'{kind}/{e["id"]} 沒有對到')


class SeriesIdTest(unittest.TestCase):
    def test_grade_series_id_expands(self):
        text = BRANDS + SKIN_HEAD + HEAD14 + \
            '| 霰彈砲 | `mw_x` | 黑泉 | 霰彈槍 | III | 4d6 物理 | 1～3 | 2 | ×1.5 | 把目標往後推一格 | 16,640 |\n'
        c = convert_text(text)
        self.assertEqual([e['id'] for e in c.out['mech_weapon']], ['mw_x'])
        e = c.out['mech_weapon'][0]
        self.assertEqual((e['class'], e['grade'], e['dice'], e['type'], e['range'], e['price'], e['brand']), ('shotgun', 3, 4, 'physical', [1, 3], 16640, 'blackspring'))
        self.assertEqual(e['legal'], 'banned')   # 14.4 節的寫法：機甲武器一律違禁


class NoGuessTest(unittest.TestCase):
    def test_missing_damage_type_goes_to_partial(self):
        text = BRANDS + HEAD14 + '| 霰彈砲 | `mw_y` | 黑泉 | 霰彈槍 | III | 5d6（距離 1～2）／3d6（3 以上） | 1～3 | 2 | ×1.5 | 把目標往後推一格 | 16,640 |\n'
        c = convert_text(text)
        r = items.finish(c, 'mech_weapon')
        self.assertEqual(r['ok'], [])
        self.assertEqual(len(r['partial']), 1)
        self.assertNotIn('type', r['partial'][0])
        self.assertIn('type', r['partial'][0]['_state'])

    def test_pending_cell_is_not_written(self):
        text = BRANDS + HEAD14 + '| 甲 | `mw_z` | 黑泉 | 步槍 | III | 3d6 物理 | 3～7 | （待補） | ×0.5 | 穿甲 2 | （待平衡） |\n'
        c = convert_text(text)
        e = c.out['mech_weapon'][0]
        self.assertNotIn('price', e)
        self.assertNotIn('mag', e)
        self.assertEqual({u['class'] for u in c.unresolved if u['kind'] == 'mech_weapon'}, {'design-pending'})
        self.assertEqual(len([u for u in c.unresolved if u['kind'] == 'mech_weapon']), 2)

    def test_unknown_word_is_not_mapped(self):
        text = BRANDS + SKIN_HEAD + '| 某衣 | `skin_a` | 奇怪的剪裁 | 黑泉 | 辣妹 | 2 | 1 | — | 樣子 | 店 | 150 |\n'
        c = convert_text(text)
        self.assertNotIn('cut', c.out['skin'][0])
        self.assertTrue([u for u in c.unresolved if u['kind'] == 'skin' and u['class'] == 'dict-miss'])


class BackLashTest(unittest.TestCase):
    def test_backlash_sentences(self):
        f = items.parse_backlash
        self.assertEqual(f('照標準', {}), ([10, 20, 30, 50], None))
        self.assertEqual(f('每檔少 5%：淺 5%、標準 15%、深 25%，比機師少一級', {}), ([5, 15, 25, None], 'pilot-1'))
        self.assertEqual(f('固定 8%，不看檔位（只能開淺檔與標準檔）', {}), ([8, 8, None, None], 'standard'))
        self.assertEqual(f('固定 8%，不看檔位', {}), ([8, 8, 8, 8], None))
        self.assertEqual(f('完全看不懂的寫法', {}), (None, None))

    def test_duration(self):
        self.assertEqual(items.parse_duration('2＋同步'), '2+sync')
        self.assertEqual(items.parse_duration('固定 3 回合'), 3)
        self.assertIsNone(items.parse_duration('隨便'))


class BuildTest(unittest.TestCase):
    def test_build_into_temp_dir(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(items.main(['--out', d]), 0)
            self.assertEqual(build_slice_b.main(['--out', d]), 0)
            p = pack.read_pack(os.path.join(d, 'slice-b.pack.json'))
            self.assertEqual(pack.manifest_problems(p), [])
            self.assertEqual(p['role'], 'base')
            self.assertNotIn('position', p['content'])
            for k, v in p['content'].items():
                self.assertTrue(v, k)
                self.assertEqual(v, pack.read_kind(d, k)[0])
            q = pack.read_pack(os.path.join(d, 'slice-ab-lore.pack.json'))
            self.assertEqual(pack.manifest_problems(q), [])
            for k, v in p['content'].items():
                self.assertEqual(q['content'][k], v)

    def test_coverage_entries_exist(self):
        for k in items.KINDS:
            self.assertIn(k, coverage.DOC_SOURCES)
        for k in ('construct', 'skin', 'mech_frame', 'mech_weapon', 'vehicle'):
            rep = coverage.for_kind(k) if os.path.exists(os.path.join(coverage.OUT, k + '.json')) else None
            if rep:
                self.assertEqual(rep['unexplained_doc_only'], [], k)


if __name__ == '__main__':
    unittest.main()
