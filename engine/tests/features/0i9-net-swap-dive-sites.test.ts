// 0i9（dev/work/0i9-batch4-rework.md）：batch4 複驗沒過的返工。不變式 3115～3117：
//   ① 3115 內海「換構裝」只有兩個構裝、或手上的破損了只剩一個換得過去時不出選項（介面按下去直接換）；其餘問換哪一個（v0.1.6 S4 改）；
//   ② 3116 潛入的去處：人已經站在那塊網內街區時，「前往」灰掉並寫「你已經在「…」了。」；
//   ③ 3117 站在店裡（現實）潛入中，「回到街上」「前往」「進去」項目灰掉並寫引擎的原因（0r-2-enter.test.ts 另有一條）。
import { describe, expect, it } from 'vitest'
import type { BattleUnit } from '../../src'
import { BattleRun, clone } from '../../src'
import { diveChange, goBlock } from '../../src/features/dive'
import { makeNetBattleGame } from '../../src/testkit'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

describe('0i9 ①：net_swap 的選項', () => {
  const setup = () => {
    const { game: g } = makeNetBattleGame({ noBattle: true })
    g.startBattle({ mode: 'net', grade: 1, cover: 'medium', allies: [{ from: 'actor', id: 'pc' }], foes: [{ from: 'enemy_pick', faction: 'f_gang', grade: 1, rank: 'minion', color: 'pink', seed: '0i9' }], origin: { escapable: true, place: '0i9', faction: 'f_gang' } } as never)
    const pc = Object.values(g.state.battle!.units).find((u) => u.actor === 'pc') as BattleUnit
    return { g, pc, run: new BattleRun(g.k, g.state, g.state.battle!) }
  }
  const picks = (g: ReturnType<typeof setup>['g'], pc: BattleUnit, run: BattleRun) => g.k.battle.getAction('net_swap')!.picks!(run, pc)

  it('三個構裝：問換哪一個；別的破損一個照樣問（手上這一個灰掉，再按一次不會多換一次，v0.1.6 S4）；手上這一個破損、只剩一個可換：不問，直接換過去', () => {
    const { g, pc, run } = setup()
    expect(pc.weapons.length).toBe(3)
    expect(picks(g, pc, run)).toHaveLength(1)
    pc.ext.net = { ...(pc.ext.net as object), broken: [pc.weapons[1]!.id] }
    expect(picks(g, pc, run)[0]!.options.map((o) => o.blocks.length > 0)).toEqual([true, true, false])
    pc.ext.net = { ...(pc.ext.net as object), broken: [pc.weapons[0]!.id, pc.weapons[1]!.id] }
    expect(picks(g, pc, run)).toEqual([])
    const r = g.battleOptions()!.actions.find((a) => a.id === 'net_swap')!
    expect(r.picks).toEqual([])
    const before = pc.wield
    const res = g.battleAct({ action: 'net_swap' } as never)
    expect(res.status).toBe('applied')
    const after = Object.values(g.state.battle!.units).find((u) => u.actor === 'pc')!
    expect(after.wield).not.toBe(before)
    expect(after.wield).toBe(2)
  })
})

describe('0i9 ②：去處「前往」不能原地前往', () => {
  const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, unknown[]> }).content
  it('站在鯨落、用自己的甲板：前往鯨落灰掉；不在鯨落時沒有這一條', () => {
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: false, ai: { ai: 0 } } as never)
    g.newGame({ seed: 5, setup: () => ({ kind: 'system', action: 'test', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: 't' } }) as never })
    const loc = clone(g.state.location)
    g.k.changes.applyAll(g.state, [diveChange({ since: 0, body: { location: loc }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck: 'own' })])
    expect(goBlock(g.k, g.state, 'ns_reef_whalefall')).toBeNull()
    g.k.changes.applyAll(g.state, [{ op: 'location', to: { district: 'inner_sea', block: 'b_reef_whalefall' } } as never])
    expect(goBlock(g.k, g.state, 'ns_reef_whalefall')).toBe('你已經在「鯨落」了。')
  })
})
