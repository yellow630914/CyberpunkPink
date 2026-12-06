// 驗收測試：dev/work/FIX-scale.md（B119）。委託的現實面遭遇照出戰人數執行時縮減：預算是對四人的面算的，每少一人 −1.5；
// 從遭遇的尾巴往前砍到點數不超過預算、至少留 1 個、必留的不砍、四人以上不加敵人。不變式 2698。
// 這一份驗純函式的逐格預期與示意世界（makeCommissionGame：主角加一個行者，兩人）；走真的副本（保全崗、報告的說明、replay）在 M2-commission-run.test.ts 的「不變式 2698」。
// 跑法：npx vitest run tests/features/FIX-scale.test.ts

import { describe, expect, it } from 'vitest'
import { RANK_POINTS, SQUAD_FULL, SQUAD_POINTS_PER_MISSING, chooseBranch, chooseFace, encounterPoints, readRun, scaleEncounter, squadBudget, squadOf } from '../../src/features/commission'
import type { Rank } from '../../src/features/commission'
import { ENEMY_CURVE } from '../../src/features/enemies/curve'
import { jobOf, go } from '../../src/features/fixer'
import { makeActor, makeCommissionGame } from '../../src/testkit'

const foes = (...ranks: Rank[]) => ranks.map((rank, i) => ({ rank, id: i }))
const ranksOf = (list: Array<{ rank: Rank }>) => list.map((f) => f.rank)
const M = 'minion'
const E = 'elite'
const B = 'boss'

describe('不變式 2698：點數與預算', () => {
  it('點數表是 ENEMIES 第 13 節的（雜兵 1、精英 2.5、首領 5），和敵人功能的目標表同一張', () => {
    expect(RANK_POINTS).toEqual({ minion: 1, elite: 2.5, boss: 5 })
    expect(RANK_POINTS).toEqual(ENEMY_CURVE.points)
    expect(encounterPoints([M, M, E])).toBe(4.5)
    expect(encounterPoints([B, M, M, M])).toBe(8)
    expect(encounterPoints([])).toBe(0)
  })

  it('預算 = 模板的點數 − 1.5 × 少的人數；四人以上不變（不加）', () => {
    expect(SQUAD_FULL).toBe(4)
    expect(SQUAD_POINTS_PER_MISSING).toBe(1.5)
    // 一般遭遇 4 點：4 + 1.5 × (人數 − 4)
    expect([1, 2, 3, 4, 5, 6].map((n) => squadBudget(4, n))).toEqual([-0.5, 1, 2.5, 4, 4, 4])
    // 首領戰 8 點、輕的 2 點、重的 5.5 點照自己的基準
    expect([1, 2, 3, 4, 5].map((n) => squadBudget(8, n))).toEqual([3.5, 5, 6.5, 8, 8])
    expect([1, 2, 3, 4].map((n) => squadBudget(2, n))).toEqual([-2.5, -1, 0.5, 2])
    expect([1, 2, 3, 4].map((n) => squadBudget(5.5, n))).toEqual([1, 2.5, 4, 5.5])
  })
})

describe('不變式 2698：scaleEncounter（1、2、3、4、5 人各一組）', () => {
  const MINIONS = foes(M, M, M, M)
  it('一般遭遇（四個雜兵）：1 人 → 1 個、2 人 → 1 個、3 人 → 2 個、4 人 → 4 個、5 人 → 4 個', () => {
    expect([1, 2, 3, 4, 5].map((n) => scaleEncounter(MINIONS, 4, n).foes.length)).toEqual([1, 1, 2, 4, 4])
  })

  it('一般遭遇（雜兵、雜兵、精英 4.5 點）：1 人 → 雜兵；2 人 → 雜兵；3 人 → 雜兵 2 個；4 人、5 人原樣', () => {
    const base = foes(M, M, E)
    expect([1, 2, 3, 4, 5].map((n) => ranksOf(scaleEncounter(base, encounterPoints(ranksOf(base)), n).foes))).toEqual([[M], [M], [M, M], [M, M, E], [M, M, E]])
  })

  it('首領戰（首領加三個雜兵 8 點）：1 人、2 人 → 首領一個；3 人 → 首領加一個雜兵；4、5 人原樣', () => {
    const base = foes(B, M, M, M)
    expect([1, 2, 3, 4, 5].map((n) => ranksOf(scaleEncounter(base, 8, n).foes))).toEqual([[B], [B], [B, M], [B, M, M, M], [B, M, M, M]])
  })

  it('預算回傳的是算出來的數字（單人 4 點的遭遇是 −0.5）', () => {
    expect(scaleEncounter(MINIONS, 4, 1).budget).toBe(-0.5)
    expect(scaleEncounter(MINIONS, 4, 3).budget).toBe(2.5)
    expect(scaleEncounter(MINIONS, 4, 5).budget).toBe(4)
  })

  it('留下來的點數不超過預算（只要不是被「至少留 1 個」撐著）', () => {
    for (const n of [2, 3, 4]) {
      for (const base of [[M, M, M, M], [M, M, E], [E, E, M, M], [B, M, M, M], [M, E, E]] as Rank[][]) {
        const out = scaleEncounter(foes(...base), encounterPoints(base), n)
        if (out.foes.length > 1) expect(encounterPoints(ranksOf(out.foes))).toBeLessThanOrEqual(out.budget)
      }
    }
  })

  it('至少留 1 個：預算是負的、一個首領比預算還貴，也留一個；空的遭遇還是空的', () => {
    for (const n of [1, 2, 3]) expect(scaleEncounter(foes(M, M), 2, n).foes.length).toBeGreaterThanOrEqual(1)
    expect(ranksOf(scaleEncounter(foes(B), 5, 1).foes)).toEqual([B])
    expect(ranksOf(scaleEncounter(foes(E, E), 5, 1).foes)).toEqual([E])
    expect(scaleEncounter([], 0, 1).foes).toEqual([])
  })

  it('四人以上不加敵人：5、6、8 人和 4 人一樣，一個也不多', () => {
    for (const n of [4, 5, 6, 8]) expect(ranksOf(scaleEncounter(foes(M), 1, n).foes)).toEqual([M])
    for (const n of [4, 5, 6, 8]) expect(ranksOf(scaleEncounter(MINIONS, 4, n).foes)).toEqual([M, M, M, M])
  })

  it('必留的敵人不會被砍：從尾巴往前跳過它、砍別的；全部都必留就一個也不砍', () => {
    // 首領在尾巴也標必留：單人先砍前面的雜兵，首領留著
    const bossLast = foes(M, M, M, B)
    expect(ranksOf(scaleEncounter(bossLast, 8, 1, (f) => f.rank === B).foes)).toEqual([B])
    // 必留的在中間：[雜兵, 精英(必留), 雜兵, 雜兵] 5.5 點，2 人預算 2.5：砍尾巴兩個、再砍第一個，剩精英
    const mid = foes(M, E, M, M)
    expect(ranksOf(scaleEncounter(mid, 5.5, 2, (f) => f.rank === E).foes)).toEqual([E])
    // 3 人預算 4：[M, E(必留), M, M] 5.5 點 → 砍最後的雜兵 4.5 → 再砍中間的雜兵 3.5 → 夠了，留 [M, E]
    expect(ranksOf(scaleEncounter(mid, 5.5, 3, (f) => f.rank === E).foes)).toEqual([M, E])
    // 兩個都必留（開頭兩個）：單人只砍得動後面兩個
    const first = scaleEncounter(MINIONS, 4, 1, (_f, i) => i < 2)
    expect(first.foes.map((f) => f.id)).toEqual([0, 1])
    // 全部必留：原樣
    expect(scaleEncounter(MINIONS, 4, 1, () => true).foes).toHaveLength(4)
    // 四人以上：必留不必看
    expect(scaleEncounter(MINIONS, 4, 4, () => false).foes).toHaveLength(4)
  })

  it('不改傳進來的陣列；留下來的是原本那幾個物件（順序不變）', () => {
    const list = foes(M, M, M, M)
    const snapshot = [...list]
    const out = scaleEncounter(list, 4, 3)
    expect(list).toEqual(snapshot)
    expect(out.foes[0]).toBe(list[0])
    expect(out.foes[1]).toBe(list[1])
  })
})

describe('不變式 2698：示意世界的委託（makeCommissionGame：主角加一個行者，兩人）', () => {
  /** 接案（makeCommissionGame 已經接好）、出發、選現實面與強攻；回傳第一階段保全崗的守備位階與模板的遭遇。 */
  function openStage(squadExtra: number) {
    const crew = Array.from({ length: squadExtra }, (_, i) => makeActor({ id: `crew_${i + 1}`, name: `夥伴${i + 1}`, role: 'companion' }))
    const t = makeCommissionGame({ seed: 6, actors: crew })
    const g = t.game
    if (crew.length > 0) g.commit({ kind: 'system', action: 'test.setup', location: {}, party: [], timeline: [], changes: crew.map((a) => ({ op: 'party', id: a.id })), outcome: { result: 'ok', summary: '測試。' } })
    const job = jobOf(g.state, t.job)!
    g.commit(go(g.k, g.state, t.job))
    g.commit(chooseFace(g.k, g.state, 'meat'))
    const [r] = g.commit(chooseBranch(g.k, g.state, 'assault'))
    const run = readRun(g.state)!
    const ext = g.state.maps.instances[run.map!]!.ext as { guards?: Record<string, { foes: Array<{ rank: Rank }> }> }
    const guards = Object.values(ext.guards ?? {}).flatMap((x) => x.foes.map((f) => f.rank))
    const template = (job.commission.stages as Array<{ faces: { meat?: { encounter?: Rank[] } } }>)[0]!.faces.meat?.encounter ?? []
    return { squad: squadOf(g.state), guards, template, notes: r!.narration?.results ?? [] }
  }

  it('兩人出戰（主角加行者）：第一階段的守備照 4 點 −3 = 1 點縮減，示意世界的看板第一件是四個雜兵 → 留 1 個；報告有說明', () => {
    const two = openStage(0)
    expect(two.squad).toBe(2)
    expect(two.template).toEqual([M, M, M, M])
    expect(two.guards).toEqual([M])
    expect(two.notes).toContain('隊伍只有 2 人，守備照人數縮減：4 個減成 1 個（預算 1 點）。')
  })

  it('四人出戰（再加兩位夥伴）：照模板原樣，報告沒有縮減的說明', () => {
    const four = openStage(2)
    expect(four.squad).toBe(4)
    expect(four.guards).toEqual(four.template)
    expect(four.notes.some((t) => /照人數縮減/.test(t))).toBe(false)
  })

  it('五人出戰：一樣原樣，不加敵人', () => {
    const five = openStage(3)
    expect(five.squad).toBe(5)
    expect(five.guards).toEqual(five.template)
  })
})
