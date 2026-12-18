"""0kq：說明句後面的「（未生效）」標記不是規格的一部分，匯入器不該把它當成缺口。

標記是給玩家看的（盤點確認這一句的機制引擎沒做）；轉換器讀設計書時 strip_md 先把它拿掉，
所以加了標記的文件轉出來的東西、unresolved 的清單和沒加標記時一樣。
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
IMPORT = os.path.dirname(HERE)
sys.path.insert(0, IMPORT)

import night_skills as ns  # noqa: E402
from lib import md  # noqa: E402

MARK = '（未生效）'


class MarkStaysInText(unittest.TestCase):
    """共用的 strip_md 不拿掉標記（進 pack 的玩家文字要看得到）；只有夜課轉換器判斷時忽略它。"""

    def test_strip_md_keeps_the_mark(self):
        self.assertEqual(md.strip_md('契合再 +3' + MARK), '契合再 +3' + MARK)

    def test_night_helper_ignores_the_mark(self):
        self.assertEqual(ns._no_mark('對方可以接上。' + MARK), '對方可以接上。')
        self.assertEqual(ns._no_mark(MARK), '')


class NightSkillsIgnoreMark(unittest.TestCase):
    """真的 NIGHT_LESSONS 已經帶標記：轉出來的 unresolved 不該出現標記，也不該多出只有標記的一句。"""

    @classmethod
    def setUpClass(cls):
        cls.r = ns.convert()

    def _unresolved(self):
        r = self.r
        return r['unresolved'] if isinstance(r, dict) else getattr(r, 'unresolved', [])

    def test_no_unresolved_entry_mentions_the_mark(self):
        u = self._unresolved()
        self.assertGreater(len(u), 0)
        for x in u:
            blob = (x.get('text') or '') + (x.get('reason') or '')
            self.assertNotIn(MARK, blob, x.get('id'))

    def test_no_residual_that_is_only_punctuation(self):
        for x in self._unresolved():
            if x.get('class') == 'residual':
                self.assertTrue(x['reason'].strip('（）。 '), x.get('id'))


if __name__ == '__main__':
    unittest.main()
