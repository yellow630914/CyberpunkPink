// 0ku-1 第 2 項：審判／懺悔這類 min_gear 的構裝，標準檔以下換不上去（說明寫「標準檔以下不能用」）。
import { describe, expect, it } from 'vitest'
import type { BattleUnit } from '../../src'
import { BattleBlocked, BattleRun, clone } from '../../src'
import { makeNetBattleGame } from '../../src/testkit'

type Rec = Record<string, unknown>
const setup = () => {
  const { game: g } = makeNetBattleGame()
  const run = new BattleRun(g.k, g.state, clone(g.state.battle!))
  const pc = Object.values(run.battle.units).find((u) => u.actor === 'pc')! as BattleUnit
  return { g, run, pc, def: g.k.battle.getAction('net_swap')! }
}
const lock = (pc: BattleUnit, i: number) => { pc.weapons[i]!.traits = [...pc.weapons[i]!.traits, 'min_gear:deep'] }
const gear = (pc: BattleUnit, sync: string) => { (pc.ext.net as Rec).sync = sync }

describe('0ku-1 換構裝擋住檔位不夠的構裝', () => {
  it('標準檔：指定換上要深檔的構裝被擋、選項灰掉並說原因；深檔就換得上', () => {
    const { run, pc, def } = setup()
    pc.wield = 0
    pc.weapons.push(clone(pc.weapons[2]!))
    lock(pc, 1)
    gear(pc, 'standard')
    const opts = def.picks!(run, pc)[0]!.options!
    expect(opts[1]!.blocks!.join('')).toMatch(/要深檔以上才能用（現在是標準檔）/)
    expect(() => def.run!(run, pc, null, { pick: { weapon: 1 } } as never)).toThrow(BattleBlocked)
    expect(pc.wield).toBe(0)
    gear(pc, 'deep')
    expect(def.picks!(run, pc)[0]!.options![1]!.blocks).toEqual([])
    def.run!(run, pc, null, { pick: { weapon: 1 } } as never)
    expect(pc.wield).toBe(1)
  })

  it('不指定時跳過檔位不夠的那一把，換到下一個能用的', () => {
    const { run, pc, def } = setup()
    pc.wield = 0
    lock(pc, 1)
    gear(pc, 'standard')
    def.run!(run, pc, null, {} as never)
    expect(pc.wield).toBe(2)
  })

  it('其他的都檔位不夠時整個行動灰掉，AI 也不再想換', () => {
    const { run, pc, def } = setup()
    pc.wield = 0
    for (let i = 1; i < pc.weapons.length; i++) lock(pc, i)
    gear(pc, 'standard')
    expect(def.blocks!(run, pc).join('')).toMatch(/檔位不夠/)
    expect(() => def.run!(run, pc, null, {} as never)).toThrow(BattleBlocked)
    ;(pc.ext.net as Rec).broken = [pc.weapons[0]!.id]
    expect(def.aiScore!(run, pc, null)).toBeNull()
  })
})
