"""v0.1.8 T1：一場輿論戰自己的開場（設計備註裡的「輿論戰的開場：…」；dev/work/fix-v018-waves.md T1）。不變式 5003。"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))

from lib.q_embed import opening_note  # noqa: E402


class OpeningNote(unittest.TestCase):
    def test_reads(self):
        self.assertEqual(opening_note('（工單 t1 設計備註：輿論戰的開場：佔「地下轉播站」「牆報」，聲量 4，風向 −2。）'), {'voice': 4, 'wind': -2, 'cells': ['relay', 'wall']})
        self.assertEqual(opening_note('強度 1。輿論戰的開場：聲量 2，風向 1。）有旗標時聲量 +9'), {'voice': 2, 'wind': 1})

    def test_not_written(self):
        self.assertIsNone(opening_note('輿論戰：爆料，六回合，開場聲量 +2'))

    def test_unreadable_is_an_error(self):
        for t in ('輿論戰的開場：佔「月球」。', '輿論戰的開場：比較好打。'):
            with self.assertRaises(ValueError):
                opening_note(t)


if __name__ == '__main__':
    unittest.main()
