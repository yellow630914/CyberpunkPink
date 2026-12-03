// B091（cpp-tester-boundary，M6 收尾邊界）：欠整備費讓機體耐久的上限變了，存檔的 durability_now 與 state 沒有跟著，畫面顯示 33／18、補付之後 18／33 還寫「完好」。
// 規格：dev/adr/0021 W83（「滿」是骨架＋板材＋技能加值、減欠費的上限；受損＝一半以上、完好＝滿）；ITEMS 14.6、COMBAT_SYSTEM 9.4（欠一週上限 −5、最多 −15，補付之後回來）。
// 重現：tests/pending/fixtures/B091.json（種子 6、mech_own 情境、輸入序列）。修好之後 it.fails 改成 it、固定檔搬進 tests/fixtures/repro/。
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { FEATURES } from '../../src/features'
import { checkRepro } from '../../src/testkit'
import type { Repro } from '../../src/testkit/repro'
import type { Change } from '../../src'
import { M6_BLOCKS, M6_SETUPS, standAt } from '../../src/testkit'
import { hullMax, mechOf, overhaulDraft, ownView, stateFor } from '../../src/features/mech'

type G = ReturnType<typeof M6_SETUPS.mech_own>['game']
const patch = (g: G, p: Record<string, unknown>) =>
  g.commit({ kind: 'system', action: 'test.setup', location: {}, party: [], timeline: [], changes: [{ op: 'mech.patch', id: 'm1', patch: p } as unknown as Change], outcome: { result: 'ok', summary: '測試' } })

describe('B091：欠整備費改了上限之後，存檔的耐久與狀態要跟著上限（W83）', () => {
  it.fails('滿的（33／33）欠三週：上限 18，畫面的 now 不比 max 大', () => {
    const g = M6_SETUPS.mech_own({ seed: 6 }).game
    patch(g, { upkeep_owed: 3 })
    const v = ownView(g.k, g.state).find((x) => x.id === 'm1')!
    expect(v.durability.max).toBe(18)
    expect(v.durability.now).toBeLessThanOrEqual(v.durability.max)
  })

  it.fails('欠三週時大修到 18／18（完好）→ 補付（欠 0）上限回到 33：狀態是受損（18 是 33 的一半以上、沒滿）', () => {
    const g = M6_SETUPS.mech_own({ seed: 6 }).game
    standAt(g, M6_BLOCKS.garage, 'F2')
    patch(g, { durability_now: 0, state: 'wrecked', overhauled: false })
    patch(g, { upkeep_owed: 3 })
    g.commit(overhaulDraft(g.k, g.state, { id: 'm1' }))
    patch(g, { upkeep_owed: 0 })
    const m = mechOf(g.state, 'm1')!
    expect(m.durability_now).toBe(18)
    expect(hullMax(g.k, g.state, m)).toBe(33)
    expect(m.state).toBe(stateFor(18, 33))
    expect(ownView(g.k, g.state).find((x) => x.id === 'm1')!.state_name).toBe('受損')
  })
})

// 重現固定檔是 Repro 的格式，開著的 bug 不能放 tests/fixtures/repro/（主套件每份都重播），所以放 tests/pending/fixtures/。
it.fails('B091 的重現（tests/pending/fixtures/B091.json）：補付之後 state 跟著上限（damaged）', async () => {
  const repro = JSON.parse(readFileSync(new URL('../pending/fixtures/B091.json', import.meta.url), 'utf8')) as Repro
  expect(await checkRepro(repro, FEATURES)).toEqual([])
})
