"""0km-CV：收斂第一批（使用者 2026-12-18「照建議做」；DECISIONS 2026-12-18：發散的道具刪掉或併進現有機制，不開新機制）。
翻譯耳夾與防錄耳釘刪乾淨；胸針鏡頭與髮飾麥克風各一筆 stat；攝影臂的固定機位已做、不再列缺口；讀人改成被動。
accessories.py／consumables.py 的 ENTRIES、docs/gear/ITEMS.md、字典 dict/items.json 與轉出來的正式包。"""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
sys.path.insert(0, IMPORT)

import accessories  # noqa: E402
import consumables  # noqa: E402

PACK = os.path.join(ROOT, 'engine', 'packs', 'base', 'pack.json')
ITEMS_MD = os.path.join(ROOT, 'docs', 'gear', 'ITEMS.md')
DICT = os.path.join(IMPORT, 'dict', 'items.json')
ABILITIES = os.path.join(ROOT, 'engine', 'data', 'rules', 'abilities.json')
GONE = ('acc_translator_ear_clip', 'acc_anti_rec_ear_stud')


def read(path):
    with open(path, encoding='utf-8') as f:
        return f.read()


def items():
    return {e['id']: e for e in json.loads(read(PACK))['content']['item']}


class Deleted(unittest.TestCase):
    def test_not_in_converter(self):
        for i in GONE:
            self.assertNotIn(i, accessories.ENTRIES, i)

    def test_not_in_design_doc_or_dict(self):
        md, d = read(ITEMS_MD), read(DICT)
        for i in GONE:
            self.assertNotIn(i, md, i)
            self.assertNotIn(i, d, i)
        for name in ('翻譯耳夾', '反錄音耳釘'):
            self.assertNotIn(name, md, name)

    def test_not_in_pack(self):
        it = items()
        for i in GONE:
            self.assertNotIn(i, it, i)
        self.assertEqual(sum(1 for e in it.values() if e['category'] == 'accessory'), 71)


class Brooch(unittest.TestCase):
    def test_converter_and_pack(self):
        self.assertEqual(accessories.ENTRIES['acc_brooch_camera']['effects'], [{'stat': 'footage_cap', 'amount': 1}])
        self.assertEqual(accessories.ENTRIES['acc_hair_clip_mic']['effects'], [{'stat': 'live_record_quality', 'amount': 1}])
        for i in ('acc_brooch_camera', 'acc_hair_clip_mic'):
            self.assertEqual(accessories.ENTRIES[i]['gaps'], [], i)
        it = items()
        self.assertEqual(it['acc_brooch_camera']['effects'], [{'stat': 'footage_cap', 'amount': 1}])
        self.assertEqual(it['acc_brooch_camera']['desc'], '戴著時，素材品質的上限 +1。')
        self.assertEqual(it['acc_hair_clip_mic']['effects'], [{'stat': 'live_record_quality', 'amount': 1}])
        self.assertEqual(it['acc_hair_clip_mic']['desc'], '戴著時，直播存下的那則紀錄品質 +1。')


class CameraArm(unittest.TestCase):
    def test_no_gap_left(self):
        for i in ('tool_camera_arm', 'tool_camera_arm_2', 'tool_camera_arm_3'):
            self.assertEqual(consumables.fields_of(i)['gaps'], [], i)
            self.assertEqual(items()[i]['camera'], 'arm', i)


class ReadPeople(unittest.TestCase):
    def test_passive_data(self):
        a = {x['id']: x for x in json.loads(read(ABILITIES))}['sk_socialite_read_people']
        self.assertEqual(a['kind'], 'passive')
        self.assertNotIn('prep', a)
        self.assertIsNone(a['net'])
        self.assertIsNone(a['opinion'])
        self.assertEqual(a['stats'], [{'stat': 'opinion_first_edit', 'amount': 1}])
        self.assertEqual([m['kind'] for m in a['meat']['mods']], ['tease_hit', 'save'])


if __name__ == '__main__':
    unittest.main()
