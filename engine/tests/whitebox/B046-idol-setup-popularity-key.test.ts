// B046（cpp-tester-whitebox，M5 白箱）：情境 MEDIA_SETUPS.idol（具名 m5_idol）建不起來——人氣量表的鍵寫成 '_'，人氣是照人記的。
// 重現：tests/whitebox/fixtures/B046-idol-setup-popularity-key.json；報告：dev/bugs/B046-idol-setup-popularity-key.md。
// 修好之後把 it.fails 改成 it。

import { describe, expect, it } from 'vitest'
import { meterOf } from '../../src'
import { IDOL_BUDDY, MEDIA_SETUPS, makeM5Named } from '../../src/testkit'

describe('B046：偶像情境建得起來', () => {
  it.fails('MEDIA_SETUPS.idol() 不丟錯，夥伴偶像的人氣是 45', () => {
    const t = MEDIA_SETUPS.idol()
    expect(meterOf(t.game.k, t.game.state, 'popularity', IDOL_BUDDY)).toBe(45)
  })

  it.fails('具名情境 m5_idol 建得起來（種子重播用）', () => {
    expect(() => makeM5Named('m5_idol', { seed: 8 })).not.toThrow()
  })

  it('對照：自己用 recorderGame＋setMeter(…, IDOL_BUDDY) 建就沒事（人氣要寫在夥伴的 id 上）', async () => {
    const { recorderGame, idolBuddy, setMeter } = await import('../../src/testkit')
    const g = recorderGame({ actors: [idolBuddy()] }).game
    setMeter(g, 'popularity', 45, IDOL_BUDDY)
    expect(meterOf(g.k, g.state, 'popularity', IDOL_BUDDY)).toBe(45)
  })
})
