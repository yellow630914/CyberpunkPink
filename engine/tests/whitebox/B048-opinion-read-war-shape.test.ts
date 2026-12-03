// B048（cpp-tester-whitebox，M5 白箱）：readWar 只檢查 war 是物件；形狀不對的輿論戰讓 opinionView 與 k.activity.active 丟例外。
// 重現：tests/whitebox/fixtures/B048-opinion-read-war-shape.json；報告：dev/bugs/B048-opinion-read-war-shape.md。
// 已修（M5 收尾修正批乙）：readWar 用 warProblems 檢查，壞形狀當沒有；it.fails 改成 it，M5-ext-corrupt 的 KNOWN 清掉。

import { describe, expect, it } from 'vitest'
import { opinionView, readWar } from '../../src/features/opinion'
import { OPINION_SETUPS, opinionSetupOf } from '../../src/testkit'

function warGame() {
  const t = OPINION_SETUPS.basic()
  t.game.launch('opinion', opinionSetupOf(t.game, false), { by: 'shell' })
  expect(readWar(t.game.state)).not.toBeNull()
  return t.game
}

describe('B048：壞形狀的輿論戰', () => {
  it('war 被換成 {}：opinionView 不丟例外（壞的戰役當沒有）', () => {
    const g = warGame()
    ;(g.state.ext.opinion as Record<string, unknown>).war = {}
    expect(() => opinionView(g.k, g.state)).not.toThrow()
  })

  it('war.topic 被換成 null：k.activity.active（所有入口都要問它）不丟例外', () => {
    const g = warGame()
    ;((g.state.ext.opinion as { war: Record<string, unknown> }).war).topic = null
    expect(() => g.k.activity.active(g.state)).not.toThrow()
    expect(() => g.blockOf('commit:trade.checkout')).not.toThrow()
  })

  it('對照：原樣的戰役、war 是 null、war 不是物件，都不丟例外', () => {
    const g = warGame()
    expect(() => opinionView(g.k, g.state)).not.toThrow()
    for (const bad of [null, 'x', 3, []]) {
      ;(g.state.ext.opinion as Record<string, unknown>).war = bad
      expect(() => opinionView(g.k, g.state), JSON.stringify(bad)).not.toThrow()
      expect(() => g.k.activity.active(g.state), JSON.stringify(bad)).not.toThrow()
    }
  })
})
