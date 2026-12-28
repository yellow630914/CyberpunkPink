"""v0.1.8 C1：輿論戰的回合數寫在「輿論戰」前面也讀得到（dev/work/fix-v018-waves.md C1）。不變式 5037。"""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))

from lib import q_embed  # noqa: E402


class Names:
    def faction(self, z):
        return {'萬華鏡': 'kaleido'}.get(z)


class Cx:
    names = Names()


def rounds(text):
    setup, _notes, problems = q_embed.build_opinion('rg_x', '4', [text, '   成功：設 `x`。撐過 3 回合。'], Cx(), {})
    assert not problems, problems
    return setup['topic'].get('rounds')


class Rounds(unittest.TestCase):
    def test_before_the_word(self):
        self.assertEqual(rounds('正文。（設計備註：短的四回合輿論戰〔腳本棋盤〕：對手是萬華鏡的雜兵〔強度 1〕，議題「公演」2。）'), 4)
        self.assertEqual(rounds('正文。（設計備註：打一場四回合的短輿論戰，對手萬華鏡，強度 1。）'), 4)

    def test_after_the_word_wins(self):
        self.assertEqual(rounds('正文。（設計備註：輿論戰：偶像的醜聞，六回合，對手萬華鏡的公關，強度 1。）'), 6)

    def test_not_written(self):
        self.assertIsNone(rounds('撐到第四回合結束。（設計備註：輿論戰，對手萬華鏡，強度 1。）'))


if __name__ == '__main__':
    unittest.main()
