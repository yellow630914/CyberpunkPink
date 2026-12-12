"""0cr：內海的固定地點第一批（tools/import/sea_fixed.py；dev/work/0cr-sea-batch1.md、dev/adr/0092）。

convert() 只讀設計書（DISTRICTS 14、SITES 13.5／16.1、LAYOUTS 49、CYBERSPACE 2.3），不靠 out/；
write() 的重跑檢查在 out/ 的複本上跑（沒有 out/ 時略過）。
"""
import os
import shutil
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import sea_fixed  # noqa: E402
from lib import pack  # noqa: E402

OUT = os.path.join(IMPORT, 'out')


def _bytes(path):
    with open(path, 'rb') as f:
        return f.read()


class Convert(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.r = sea_fixed.convert()

    def test_no_unresolved(self):
        self.assertEqual(self.r['unresolved'], [])

    def test_district(self):
        [d] = self.r['district']
        self.assertIn('b_reef_whalefall', d.pop('blocks'))   # 0ct 之後還有其他 16 塊（test_0ct）
        self.assertEqual(d, {
            'id': 'inner_sea', 'name': '內海', 'grade': 3, 'step_minutes': 2, 'net': True,
            'summary': '牆內的那一半網路：港灣、大街、樂園島、企業環礁與暗礁，人用化身在這裡生活。',
        })
        self.assertEqual(self.r['src']['district']['inner_sea']['doc'], 'docs/world/DISTRICTS.md')

    def test_block(self):
        b = next(x for x in self.r['block'] if x['id'] == 'b_reef_whalefall')
        self.assertEqual({k: b[k] for k in ('id', 'district', 'name', 'kind', 'net_zone', 'reef', 'map')}, {
            'id': 'b_reef_whalefall', 'district': 'inner_sea', 'name': '鯨落', 'kind': 'block', 'net_zone': 'reef', 'reef': True, 'map': 'map_b_reef_whalefall',
        })
        self.assertEqual(sorted(b['facilities']), [f'F{i}' for i in range(1, 10)])
        self.assertEqual(b['facilities']['F2'], {'type': 'clam_stall', 'name': '蚌殼市的老攤'})
        # 0in：暗礁的牆報（F5）照 SITES 13.4 是牆報板種類 notice_board，其餘還是只有名字的地標
        self.assertEqual(b['facilities']['F5'], {'type': 'notice_board', 'name': '暗礁的牆報'})
        self.assertEqual({f['type'] for m, f in b['facilities'].items() if m not in ('F2', 'F5')}, {'landmark'})
        self.assertEqual(b['exits'], {'E2': {'to': 'b_reef_doujin', 'arrive': 'E2'}})   # 0ct：往同人伺服器的暗道（LAYOUTS 49.1）
        self.assertTrue(b['look'])
        self.assertIn('events', b['mods'])

    def test_net_site(self):
        self.assertEqual(next(x for x in self.r['net_site'] if x['id'] == 'ns_reef_whalefall'), {
            'id': 'ns_reef_whalefall', 'name': '鯨落', 'kind': 'block', 'need': 'deck',
            'desc': '暗礁的老據點，往沉船帶的水道口在這裡。要自己的甲板，租來的到不了。', 'block': 'b_reef_whalefall', 'marker': 'E1',
        })

    def test_facility_fields(self):
        f = self.r['facility']
        self.assertEqual(f['clam_stall']['reef_chart'][0], {'price': 600, 'reach': 'wall'})
        self.assertEqual(f['pod_shop']['dive'][0], {'fee': 30, 'rental': 'dk_pod_rental', 'deposit': 50, 'safe': 1})

    def test_deck(self):
        self.assertEqual(self.r['deck'], [{
            'id': 'dk_pod_rental', 'name': '潛艙店的租用甲板',
            'desc': '潛艙店隔間附的舊甲板，殼上貼著店名與編號。兩個構裝槽，防火牆很薄，到得了港灣、大街、樂園島與暗礁的外圍。',
            'grade': 1, 'slots': 2, 'firewall': 8, 'legal': 'free',
        }])


@unittest.skipUnless(all(os.path.exists(os.path.join(OUT, f'{k}.json')) for k in ('district', 'block', 'net_site', 'facility_type')), '還沒跑 build_all')
class Write(unittest.TestCase):
    def test_merge_and_rerun_same(self):
        d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, d, True)
        out = os.path.join(d, 'out')
        shutil.copytree(OUT, out, ignore=shutil.ignore_patterns('*.pack.json'))
        names = ('district.json', 'district.src.json', 'block.json', 'net_site.json', 'facility_type.json', 'facility_type.src.json', 'deck.json')
        snap = []
        for _ in range(2):
            self.assertEqual(sea_fixed.main(['--out', out]), 0)
            snap.append({n: _bytes(os.path.join(out, n)) for n in names})
        self.assertEqual(snap[0], snap[1])
        ds, src = pack.read_kind(out, 'district')
        self.assertEqual(sum(1 for x in ds if x['id'] == 'inner_sea'), 1)
        self.assertIn('sea_fixed', src['_batch'])
        ft = {x['id']: x for x in pack.read_kind(out, 'facility_type')[0]}
        self.assertEqual(ft['pod_shop']['dive']['rental'], 'dk_pod_rental')
        self.assertEqual(list(ft['pod_shop'])[-1], 'dive')   # 補的欄位排在最後（重跑逐位元相同）


if __name__ == '__main__':
    unittest.main()
