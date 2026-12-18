// 0km-W8b 的資料：正式包（packs/base/pack.json）裡武器設計圖的 fx（炸膛）與 traits（unhackable）。
// 依據 dev/work/0km-plan.md 5.1 的 W8b 列、G12、3.21、3.22；docs/gear/ITEMS.md 3.2 節（武器設計圖表，基礎欄尾巴的 `fx`、`traits`）。
// 轉換器的測試在 tools/import/tests/test_0km_w8b.py；讀 fx 的引擎在 tests/features/0km-W8a.test.ts。
// 不變式 3968（dev/invariants.md）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { BattleWeapon } from '../../src'
import { Game, performAction, productOf, weaponFxProblems } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { combatFeature } from '../../src/features/combat'
import { fxOf } from '../../src/features/combat/fx'
import { testWeapon } from '../../src/testkit'
import { TEST_STATUSES, arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const BP = new Map(FORMAL.content.blueprint!.map((b) => [b.id as string, b]))
const bp = (id: string): Rec => {
  const e = BP.get(id)
  if (!e) throw new Error(`正式包沒有 ${id}`)
  return e
}
const backfire = (n: number) => ({ on_use: { backfire: { dice: n } } })

const SHORT = ['wpn_short_barrel_mod3', 'wpn_short_barrel_max']
const SKY = ['wpn_sky_blaster_mod3', 'wpn_sky_blaster_max']
const FIRE = ['wpn_fireworks_shell_mod3', 'wpn_fireworks_shell_max']
const PISTOLS = ['wpn_m1_issue_pistol', 'wpn_m2_issue_pistol', 'wpn_m3_issue_pistol']
const SMGS = ['wpn_m3_smg', 'wpn_m4_smg']

describe('0km-W8b 資料：設計圖的 fx 與 traits', () => {
  it('短管、轟天兩級各一筆 fx 炸膛 1 顆；煙花兩級各 4 顆', () => {
    for (const id of [...SHORT, ...SKY]) expect(bp(id).fx, id).toEqual(backfire(1))
    for (const id of FIRE) expect(bp(id).fx, id).toEqual(backfire(4))
  })
  it('星旗制式手槍三級、衝鋒槍兩級的 traits 是 unhackable', () => {
    for (const id of [...PISTOLS, ...SMGS]) expect(bp(id).traits, id).toEqual(['unhackable'])
  })
  it('只有這幾筆（武器設計圖）帶 fx；traits 只有這五筆武器帶，且沒有別的字', () => {
    const fx = FORMAL.content.blueprint!.filter((b) => b.fx !== undefined).map((b) => b.id).sort()
    expect(fx).toEqual([...SHORT, ...SKY, ...FIRE].sort())
    const tr = FORMAL.content.blueprint!.filter((b) => b.kind === 'weapon' && b.traits !== undefined).map((b) => b.id).sort()
    expect(tr).toEqual([...PISTOLS, ...SMGS].sort())
  })
  it('每筆 fx 都過核心的格式檢查', () => {
    for (const id of [...SHORT, ...SKY, ...FIRE]) expect(weaponFxProblems(bp(id).fx), id).toEqual([])
  })
  it('星旗制式手槍三級的原廠零件都沒有 jam（全套不卡彈自然成立）', () => {
    const parts = new Map(FORMAL.content.part!.map((p) => [p.id as string, p]))
    for (const id of PISTOLS) {
      for (const v of Object.values(bp(id).stock as Record<string, string | string[]>)) {
        for (const pid of [v].flat()) expect(parts.get(pid)?.fx?.on_use?.jam, `${id} ${pid}`).toBeUndefined()
      }
    }
  })
})

describe('0km-W8b 資料：引擎實算', () => {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  const product = (id: string) => productOf(g.k.content, id)!

  it('原廠組合的成品 fx：改三的炸膛骰數就是規格（短管 1、轟天 1、煙花 4）', () => {
    expect(product('wpn_short_barrel_mod3').fx).toEqual(backfire(1))
    expect(product('wpn_sky_blaster_mod3').fx).toEqual(backfire(1))
    expect(product('wpn_fireworks_shell_mod3').fx).toEqual(backfire(4))
  })
  it('原廠組合的成品 fx：極級的原廠槍管（大口 極）自己帶炸膛 1 顆，骰數相加（短管、轟天 極 2 顆、煙花 極 5 顆；見回報的規格疑點）', () => {
    expect(product('wpn_short_barrel_max').fx).toEqual(backfire(2))
    expect(product('wpn_sky_blaster_max').fx).toEqual(backfire(2))
    expect(product('wpn_fireworks_shell_max').fx).toEqual(backfire(5))
  })
  it('成品的 traits 帶 unhackable；一般手槍沒有', () => {
    for (const id of [...PISTOLS, ...SMGS]) expect(product(id).traits, id).toContain('unhackable')
    expect(product('wpn_generic_pistol_frame_v1').traits).not.toContain('unhackable')
  })
  it('戰鬥的 fxOf 讀得到成品 fx；自然 1 時煙花炸膛打自己，且比短管狠', () => {
    const lostBy = (id: string): number => {
      const w: BattleWeapon = { ...testWeapon('pistol', 30), id: 'w', name: id, range: [1, 8], mag: { now: 2, max: 2 }, ext: { fx: product(id).fx } }
      expect(fxOf(g.k, w)).toEqual(product(id).fx)
      const a = arena(duel([one({ weapons: [w], armor: 0 })], [foe('minion', { evade: 0, armor: 0 })]), [combatFeature], (k) => k.content.loadPack({ id: 'w8b', content: { battle_status: TEST_STATUSES } }))
      const run = a.run([1, ...Array(80).fill(6)])
      performAction(run, a.ally(1), a.k.battle.getAction('shoot')!, { unit: 'f1' }, { action: 'shoot', target: { unit: 'f1' } })
      const me = a.ally(1)
      return me.hp!.max - me.hp!.now
    }
    expect(lostBy('wpn_short_barrel_mod3')).toBe(6)
    expect(lostBy('wpn_fireworks_shell_mod3')).toBe(24)
  })
})
