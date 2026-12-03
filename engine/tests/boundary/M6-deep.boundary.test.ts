// M6 收尾邊界（cpp-tester-boundary）：深海的海況、浮點、首領、等級、沉積的次數（CYBERSPACE 8.6；DATA 深海 deep_rule；不變式 1494～1523 一段）。
// 事件給的沉溺夾值（B092）與沒有追蹤度（B090）在 M6-outside-sink、M6-ai-adversarial 與 B090、B092 的檔；第二層一次出四隻首領已由審查（M6-outside 必修 1）報過，這裡不重測。
//
// | # | 數值或條件 | 範圍 | 出處 | 測的點 |
// |---|---|---|---|---|
// | S1 | 海況 d8 | deep_rule.states 的一列；鯨的歌固定鯨落；潮間第一層一定有浮點 | CYBERSPACE 8.6 海況表；DATA 1465 | 性質：任意一趟 id、深度 1～12 |
// | S2 | 首領 d6 | 1～3 鯨落、4～6 漩渦之心 | CYBERSPACE 8.6 | 性質：兩種都擲得到、比例約一半 |
// | S3 | 第一層浮點 | float_layer1 機率；0 只有潮間有、1 一定有 | DATA float_layer1（0～1） | 0、1；載入檢查 −0.01、1.01 |
// | S4 | 等級 | grade_by_depth [4,4,5]，之後用最後一項；牆在震 +1 最高 V | CYBERSPACE 1022、1067、1133 | 深度 0、1、2、3、99 |
// | S5 | 一份沉積擲幾次 | 1（首領 2）＋（深度−1）＋sediment_plus＋沉溺 ≥ 60 的人數＋（首領且牆在震 +1）；最多 24 | CYBERSPACE 1145 | 深度 1、24、25；首領＋牆在震；性質 |
// | S6 | 海況的效果值 | sink_plus、sediment_plus、grade_plus 0～6 的整數 | deep_rule 載入檢查 | −1、0、6、7、1.5 |

import { describe, expect, it, vi } from 'vitest'
import fc from 'fast-check'
import { M6_SETUPS } from '../../src/testkit'
import { deepGradeAt, deepRuleProblems, deepRules, netrunSetup, rollSea, sedimentCount } from '../../src/features/deep'

vi.setConfig({ testTimeout: 60_000 })

const g = M6_SETUPS.deep_two({ seed: 6 }).game
const R = deepRules(g.k)

describe('邊界 S1～S3：海況、首領、浮點', () => {
  it('性質：任意一趟 id 與深度：海況是 states 的一列；鯨的歌一定鯨落；潮間一定有浮點；首領只有兩種', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 1_000_000 }), fc.integer({ min: 1, max: 12 }), (n, depth) => {
      const r = rollSea(g.k, g.state, R, `d${n}`, depth, [])
      expect(r).not.toBeNull()
      expect(R.states.map((s) => s.id)).toContain(r!.state.id)
      expect(['whale', 'vortex']).toContain(r!.boss)
      if (r!.state.id === 'whale_song') expect(r!.boss).toBe('whale')
      if (r!.state.id === 'neap') expect(r!.float1).toBe(true)
      expect(Number.isInteger(r!.seed) && r!.seed >= 1 && r!.seed <= 2_000_000_000).toBe(true)
    }), { numRuns: 300 })
  })
  it('分布（2000 趟）：八種海況都擲得到、各約 1/8；不是鯨的歌時鯨落約一半；浮點約 10%（潮間以外）', () => {
    const count: Record<string, number> = {}
    let whale = 0, nonSong = 0, float = 0, nonNeap = 0
    for (let i = 0; i < 2000; i++) {
      const r = rollSea(g.k, g.state, R, `x${i}`, 1, [])!
      count[r.state.id] = (count[r.state.id] ?? 0) + 1
      if (r.state.id !== 'whale_song') { nonSong++; if (r.boss === 'whale') whale++ }
      if (r.state.id !== 'neap') { nonNeap++; if (r.float1) float++ }
    }
    expect(Object.keys(count).sort()).toEqual(R.states.map((s) => s.id).sort())
    for (const v of Object.values(count)) expect(v / 2000).toBeGreaterThan(0.08)
    expect(whale / nonSong).toBeGreaterThan(0.44)
    expect(whale / nonSong).toBeLessThan(0.56)
    expect(float / nonNeap).toBeGreaterThan(0.06)
    expect(float / nonNeap).toBeLessThan(0.14)
  })
  it('float_layer1 0：只有潮間有；1：每一趟都有；netrunSetup 的第一層 safe 照 float1（[1,1] 或 [0,0]）、第二層一定 [1,1]', () => {
    for (let i = 0; i < 200; i++) {
      const r0 = rollSea(g.k, g.state, { ...R, float_layer1: 0 }, `z${i}`, 1, [])!
      expect(r0.float1).toBe(r0.state.id === 'neap')
      expect(rollSea(g.k, g.state, { ...R, float_layer1: 1 }, `z${i}`, 1, [])!.float1).toBe(true)
      const set = netrunSetup(R, { depth: 1, seed: 1, float1: r0.float1, state: r0.state.id }) as { layer_counts: Array<{ safe: number[] }> }
      expect(set.layer_counts[0]!.safe).toEqual(r0.float1 ? [1, 1] : [0, 0])
      expect(set.layer_counts[1]!.safe).toEqual([1, 1])
    }
  })
  it('載入檢查：float_layer1 −0.01、1.01、"0.1" 擋；0、1 收', () => {
    for (const v of [-0.01, 1.01, '0.1']) expect(deepRuleProblems({ id: 'default', float_layer1: v }).length, String(v)).toBeGreaterThan(0)
    for (const v of [0, 1]) expect(deepRuleProblems({ id: 'default', float_layer1: v })).toEqual([])
  })
})

describe('邊界 S4：等級照深度', () => {
  it('[4,4,5]：深度 0→4、1→4、2→4、3→5、99→5；只有一項 [3]：都是 3', () => {
    expect([0, 1, 2, 3, 99].map((d) => deepGradeAt(R, d))).toEqual([4, 4, 4, 5, 5])
    expect([1, 5].map((d) => deepGradeAt({ ...R, grade_by_depth: [3] }, d))).toEqual([3, 3])
  })
})

describe('邊界 S5：一份沉積擲幾次（最多 24）', () => {
  const run = (depth: number, state = 'calm') => ({ depth, state })
  it('平靜、深度 1、沒有人 ≥ 60：1；首領 2；漲潮 +1；牆在震的首領 3、一般的檔案庫不加', () => {
    expect(sedimentCount(R, run(1), 0, false)).toBe(1)
    expect(sedimentCount(R, run(1), 0, true)).toBe(2)
    expect(sedimentCount(R, run(1, 'high_tide'), 0, false)).toBe(2)
    expect(sedimentCount(R, run(1, 'wall_quake'), 0, true)).toBe(3)
    expect(sedimentCount(R, run(1, 'wall_quake'), 0, false)).toBe(1)
  })
  it('上限 24：深度 24（1＋23）→ 24；深度 25 → 24；深度 23＋首領 → 24；深度 23＋首領＋兩人 ≥ 60 → 24', () => {
    expect(sedimentCount(R, run(24), 0, false)).toBe(24)
    expect(sedimentCount(R, run(25), 0, false)).toBe(24)
    expect(sedimentCount(R, run(23), 0, true)).toBe(24)
    expect(sedimentCount(R, run(23), 2, true)).toBe(24)
    expect(sedimentCount(R, run(22), 0, true)).toBe(23)
  })
  it('深度 0 或負的不扣到 1 以下', () => {
    expect(sedimentCount(R, run(0), 0, false)).toBe(1)
    expect(sedimentCount(R, run(-5), 0, false)).toBe(1)
  })
  it('性質：任意深度（1～30）、海況、≥ 60 人數（0～4）、首領與否：＝ min(24, 公式)；整數、≥ 1', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 30 }), fc.constantFrom(...R.states.map((s) => s.id)), fc.integer({ min: 0, max: 4 }), fc.boolean(), (depth, state, calm, boss) => {
      const fx = R.states.find((s) => s.id === state)!.effects
      const want = Math.min(24, (boss ? 2 : 1) + (depth - 1) + (fx.sediment_plus ?? 0) + calm + (boss && state === 'wall_quake' ? 1 : 0))
      expect(sedimentCount(R, run(depth, state), calm, boss)).toBe(want)
    }), { numRuns: 300 })
  })
})

describe('邊界 S6：海況效果值的載入檢查', () => {
  it('sink_plus／sediment_plus／grade_plus：0、6 收；−1、7、1.5 擋', () => {
    for (const key of ['sink_plus', 'sediment_plus', 'grade_plus']) {
      const p = (v: unknown) => deepRuleProblems({ id: 'default', states: [{ id: 's1', name: '測', effects: { [key]: v } }] })
      expect(p(0)).toEqual([])
      expect(p(6)).toEqual([])
      for (const v of [-1, 7, 1.5]) expect(p(v).length, `${key}=${v}`).toBeGreaterThan(0)
    }
  })
  it('states 0 列、21 列擋；1、20 列收', () => {
    const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, name: '測', effects: {} }))
    expect(deepRuleProblems({ id: 'default', states: rows(0) }).length).toBeGreaterThan(0)
    expect(deepRuleProblems({ id: 'default', states: rows(21) }).length).toBeGreaterThan(0)
    expect(deepRuleProblems({ id: 'default', states: rows(1) })).toEqual([])
    expect(deepRuleProblems({ id: 'default', states: rows(20) })).toEqual([])
  })
})

describe('邊界 S7：沉溺不會自己漲（使用者裁決：不碰誘惑、不被快感打到的人一點不動）', () => {
  it('性質：街上（mech_own、quest_demo；網內不放行單純的等待，深海走格子不加沉溺由 M6-netrun-sink 不變式 1119 驗）任意一串時間經過（1 分～3 天）：全隊每個人的沉溺都不動（名冊上的 NPC 有自己的日子，不算）', () => {
    fc.assert(fc.property(fc.constantFrom('mech_own', 'quest_demo'), fc.array(fc.integer({ min: 1, max: 3 * 1440 }), { minLength: 1, maxLength: 3 }), (name, steps) => {
      const game = (M6_SETUPS as unknown as Record<string, (o: { seed: number }) => { game: typeof g }>)[name]!({ seed: 6 }).game
      const before = Object.fromEntries(game.state.party.map((id) => [id, game.state.actors[id]!.sink]))
      for (const m of steps) {
        game.commit({ kind: 'system', action: 'test.wait', location: {}, party: [], timeline: [], changes: [{ op: 'time', minutes: m }], outcome: { result: 'ok', summary: '等' } })
      }
      for (const id of Object.keys(before)) expect(game.state.actors[id]!.sink, `${name} ${id}`).toBe(before[id])
    }), { numRuns: 8 })
  })
})
