"""fix-long T8（dev/work/fix-long.md；玩家回饋②）：街區與橋接區的 `o`、`O` 是街上的擺設，走得過去。

- 街區（`map_b_*`）與橋接區（`map_br_*`）畫了 `o`、`O` 的圖，legend 把它們指到 `scenery`；沒畫的不寫；閘門 `%` 照舊是門（0ff）；
- 要地、任務區域、任務專用地圖、委託副本的 `o`、`O` 不寫 legend（照預設圖例是擋路的掩體）。
資料來源：直接轉 LAYOUTS 與 COMMISSION_MAPS（不讀 out/）。
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import maps  # noqa: E402

STREET = ('block', 'bridge')


def drawn(sheet):
    return {ch for row in sheet['layout'] for ch in row}


class StreetScenery(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.layouts = maps.convert_layouts()['entries']

    def test_street_props_are_scenery(self):
        n = 0
        for m in self.layouts:
            if m['kind'] not in STREET:
                continue
            for s in m['sheets']:
                want = {ch: kind for ch, kind in {'%': 'door', 'o': 'scenery', 'O': 'scenery'}.items() if ch in drawn(s)}
                self.assertEqual(s.get('legend', {}), want, m['id'])
                n += bool({'o', 'O'} & set(want))
        self.assertEqual(n, 66)

    def test_everywhere_else_still_blocks(self):
        others = [m for m in self.layouts if m['kind'] not in STREET] + maps.convert()['entries']
        seen = 0
        for m in others:
            for s in m['sheets']:
                seen += bool({'o', 'O'} & drawn(s))
                self.assertNotIn('scenery', (s.get('legend') or {}).values(), m['id'])
        self.assertGreater(seen, 50)


if __name__ == '__main__':
    unittest.main()
