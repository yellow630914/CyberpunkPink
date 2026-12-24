"""fix-v014 M7：設施種類的 `mech_service` （tools/import/facility.py；dev/work/fix-v014.md）。

不變式（待編號）：SITES 16 功能欄的「`mech_service: '…'`」原樣進設施種類。
不依賴 out/。"""
import json
import os
import sys
import unittest

IMPORT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
ROOT = os.path.normpath(os.path.join(IMPORT, '..', '..'))
sys.path.insert(0, IMPORT)

import facility  # noqa: E402


class MechService(unittest.TestCase):
    def test_sites_mech_service(self):
        r = facility.validate(facility.convert())
        self.assertEqual({}, r['rejected'])
        got = {e['id']: e['mech_service'] for e in r['entries'] if 'mech_service' in e}
        self.assertEqual({'gas_garage': 'shop', 'mech_yard': 'yard'}, got)
        yard = next(e for e in r['entries'] if e['id'] == 'mech_yard')
        self.assertEqual({'id': 'mech_yard', 'name': '整備坑', 'functions': [], 'mech_service': 'yard'}, yard)

    def test_graveyard_camp_is_the_yard(self):
        with open(os.path.join(IMPORT, 'dict', 'facility_names.json'), encoding='utf-8') as f:
            names = json.load(f)['exact']
        self.assertEqual('mech_yard', names['拾荒者營地（整備坑）'])


if __name__ == '__main__':
    unittest.main()
