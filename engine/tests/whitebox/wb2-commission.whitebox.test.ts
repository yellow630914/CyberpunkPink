// 白箱第 2 批（W2-C）：features/commission 的退路（跨段記住的門、副本裡的地名、任務鏈的人選）。
// 不變式 4014：見 dev/work/whitebox-2.md 的表（總指揮編號後改成正式號碼）。
// 範圍：dev/work/whitebox-plan.md 第 2 批；起點 dev/reports/whitebox/coverage-0.md（commission 分支 89.1%；chains 13.0%、doors 76.6%、place 80.0%）。
// 規格：COMMISSIONS 6.2 節、dev/adr/0120（0iw-B：分段的委託跨段記住開過的門）；SITES 12.5、dev/adr/0116（0im ②：副本裡的報告寫圖名）；
//       AI_TASKS 3.18、dev/adr/0029 第一、二節（任務鏈的路由與 relate.cast）。

import { describe, expect, it } from 'vitest'
import type { Change, Report, SpecialMapEntry } from '../../src'
import type { Game } from '../../src/shell/game'
import { openedDoors, rememberDoors, reopenDoors } from '../../src/features/commission/doors'
import { battlePlaceOf, reportWhere, runPlaceOf } from '../../src/features/commission/place'
import { readRun } from '../../src/features/commission'
import { makeCommissionGame, makeGame, doStep } from '../../src/testkit'

type Rec = Record<string, unknown>

/** 一張兩頁的圖：s1 有兩扇上鎖的門（% 在 (2,1) 與 (1,3)）、一扇本來就開著的門（+ 在 (3,3)）；s2 一扇上鎖的門（% 在 (1,1)）。 */
const MAP: SpecialMapEntry = {
  id: 'map_wb_doors', name: '門的測試圖', kind: 'block', size: [5, 5],
  sheets: [
    { id: 's1', name: '一樓', size: [5, 5], layout: ['#####', 'E.%.#', '#...#', '#%.+#', '#####'], cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }] },
    { id: 's2', name: '二樓', size: [3, 3], layout: ['###', 'E%#', '###'], cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }] },
  ],
} as unknown as SpecialMapEntry

function withMap(): { g: Game; inst: string } {
  const { game } = makeGame({ content: [{ id: 'maps', content: { special_map: [MAP] } }] as never })
  const inst = game.enterMap('map_wb_doors')
  return { g: game, inst }
}
const commit = (g: Game, changes: Change[], action = 'test.setup'): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } } as never)
const patch = (g: Game, inst: string, sheet: string, cells: Rec): Report[] => commit(g, [{ op: 'map.sheet', map: inst, sheet, cells } as Change])

describe('W2-C1 跨段記住開過的門（COMMISSIONS 6.2；dev/adr/0120）', () => {
  it('openedDoors：只算版面上鎖、實例改成開著的門；本來開著的、改成別的、壞掉的座標不算；照列再照行排', () => {
    const { g, inst } = withMap()
    expect(openedDoors(g.k, g.state, inst)).toEqual({})
    patch(g, inst, 's1', { '1,3': { kind: 'door' }, '2,1': { kind: 'door' }, '3,3': { kind: 'door' }, '1,2': { kind: 'door' } })
    expect(openedDoors(g.k, g.state, inst)).toEqual({ s1: ['2,1', '1,3'] })
    expect(openedDoors(g.k, g.state, 'no_such_instance')).toEqual({})
  })

  it('rememberDoors：不是現實面、地圖實例不在、沒開過門 → 照原樣回傳 run.doors；開過的併進同一張圖同一頁（聯集、排好），別張圖的記錄留著', () => {
    const { g, inst } = withMap()
    const old = { map_other: { x: ['1,1'] }, map_wb_doors: { s1: ['2,1'] } }
    const run = (o: Rec) => ({ face: 'meat', map: inst, doors: old, ...o }) as never
    expect(rememberDoors(g.k, g.state, run({ face: 'net' }))).toBe(old)
    expect(rememberDoors(g.k, g.state, run({ map: undefined }))).toBe(old)
    expect(rememberDoors(g.k, g.state, run({ map: 'gone' }))).toBe(old)
    expect(rememberDoors(g.k, g.state, run({}))).toBe(old)
    patch(g, inst, 's1', { '1,3': { kind: 'door' }, '2,1': { kind: 'door' } })
    patch(g, inst, 's2', { '1,1': { kind: 'door' } })
    const memo = rememberDoors(g.k, g.state, run({}))
    expect(memo).toEqual({ map_other: { x: ['1,1'] }, map_wb_doors: { s1: ['2,1', '1,3'], s2: ['1,1'] } })
    expect(old.map_wb_doors.s1).toEqual(['2,1']) // 不改傳進來的那一份
    expect(rememberDoors(g.k, g.state, run({ doors: undefined }))).toEqual({ map_wb_doors: { s1: ['2,1', '1,3'], s2: ['1,1'] } })
  })

  it('reopenDoors：沒記錄是空的；圖頁不見、座標壞掉、不是字、那一格已經不是上鎖的門（資料改過）都略過；一頁一筆 map.sheet', () => {
    const { g } = withMap()
    expect(reopenDoors(g.k, {}, 'map_wb_doors', 'i1')).toEqual({ changes: [], count: 0 })
    const memo = { map_wb_doors: { s1: ['2,1', 'x,y', 7, '3,3', '9,9'], s2: ['1,1'], s9: ['1,1'], s3: 'bad' } } as never
    expect(reopenDoors(g.k, { doors: memo }, 'map_wb_doors', 'i1')).toEqual({
      changes: [
        { op: 'map.sheet', map: 'i1', sheet: 's1', cells: { '2,1': { kind: 'door' } } },
        { op: 'map.sheet', map: 'i1', sheet: 's2', cells: { '1,1': { kind: 'door' } } },
      ],
      count: 2,
    })
    expect(reopenDoors(g.k, { doors: { map_wb_doors: { s1: ['3,3'] } } as never }, 'map_wb_doors', 'i1')).toEqual({ changes: [], count: 0 })
  })

  it('記下的門寫回新的實例：新實例上那幾扇門是開著的（和探索開門同一種補丁）', () => {
    const { g, inst } = withMap()
    patch(g, inst, 's1', { '2,1': { kind: 'door' } })
    const memo = rememberDoors(g.k, g.state, { face: 'meat', map: inst } as never)
    const again = g.enterMap('map_wb_doors')
    expect(openedDoors(g.k, g.state, again)).toEqual({})
    commit(g, reopenDoors(g.k, { doors: memo }, 'map_wb_doors', again).changes)
    expect(openedDoors(g.k, g.state, again)).toEqual({ s1: ['2,1'] })
  })
})

describe('W2-C2 副本裡的地名（SITES 12.5；dev/adr/0116；0hm、0ik⑩）', () => {
  it('不在副本裡、還沒選面：runPlaceOf、battlePlaceOf、reportWhere 都不回答', () => {
    const { game: g } = makeCommissionGame()
    expect(runPlaceOf(g.k, g.state)).toBeUndefined()
    expect(battlePlaceOf(g.k, g.state)).toBeUndefined()
    expect(reportWhere(g.k, g.state)).toBeUndefined()
  })

  it('現實面的一段打完、在選下一段的面：battlePlaceOf 回答剛做完那一段的圖名（runPlaceOf 已經不認得）', async () => {
    const { game: g } = makeCommissionGame()
    await doStep(g, 'go')
    await doStep(g, 'stage')
    const run = readRun(g.state)
    if (!run || run.step !== 'face') return // 這一件一段就完了：沒有「選下一段」可以看
    expect(runPlaceOf(g.k, g.state)).toBeUndefined()
    const at = battlePlaceOf(g.k, g.state)
    expect(at?.stage).toBe(run.stage_log!.at(-1)!.stage)
    expect(reportWhere(g.k, g.state)).toEqual({ rank: 10, label: [at!.place] })
  })
})

describe('W2-C3 任務鏈的人選（AI_TASKS 3.18；dev/adr/0029：relate.cast 回輔助面去過的人，去掉主角）', () => {
  it('不是結束的報告不回答；結束時沒有輔助面的紀錄也不回答', () => {
    const { game: g } = makeCommissionGame()
    const ask = (action: string) => (g.k.hooks.run('relate.cast' as never, { state: g.state, action } as never) as Array<{ owner: string; result: unknown }>).find((a) => a.owner === 'commission')?.result
    expect(ask('commission.branch')).toBeUndefined()
    expect(ask('commission.finish')).toBeUndefined()
    expect(ask('commission.failed')).toBeUndefined()
  })

  it('任務鏈的路由：結束（finish、failed）走 gig_end、喘口氣走 daily、其餘 commission.* 走 gig_stage（完整的優先於前綴）', () => {
    const { game: g } = makeCommissionGame()
    const chainOf = (action: string) => g.k.chainRoutes.of(action)?.chain
    expect(['commission.finish', 'commission.failed', 'commission.breathe', 'commission.branch', 'commission.face'].map(chainOf)).toEqual(['gig_end', 'gig_end', 'daily', 'gig_stage', 'gig_stage'])
    expect(g.k.chainRoutes.of('commission.finish')?.owner).toBe('commission')
  })

  const cast = (g: Game, state: unknown, action: string): unknown =>
    (g.k.hooks.run('relate.cast' as never, { state, action } as never) as Array<{ owner: string; result: unknown }>).find((a) => a.owner === 'commission')?.result
  const withExt = (g: Game, ext: Rec): unknown => ({ ...g.state, ext: { ...g.state.ext, ...ext } })
  const fakeRun = (log: unknown): Rec => ({ def: { id: 'cm_wb', stages: [{}] }, stage: 0, step: 'play', aux: { log } })

  it('結束時有副本：回輔助面去過的人，去掉主角、去重、略過不是字的；一個人都沒有就不回答', () => {
    const { game: g } = makeCommissionGame()
    const pc = g.state.pc
    const log = [{ people: ['npc_a', pc, 'npc_b'] }, { people: ['npc_a', 7, null] }, 'x', { people: 'npc_c' }, { nope: true }]
    expect(cast(g, withExt(g, { commission: fakeRun(log) }), 'commission.finish')).toEqual(['npc_a', 'npc_b'])
    expect(cast(g, withExt(g, { commission: fakeRun(log) }), 'commission.failed')).toEqual(['npc_a', 'npc_b'])
    expect(cast(g, withExt(g, { commission: fakeRun([{ people: [pc] }]) }), 'commission.finish')).toBeUndefined()
    // 副本沒有 aux：當作沒有紀錄
    expect(cast(g, withExt(g, { commission: { def: { id: 'cm_wb', stages: [] }, stage: 0, step: 'play' } }), 'commission.finish')).toBeUndefined()
  })

  it('失敗時副本已經收掉：改讀失敗記號的 result.aux_log；記號壞了、aux_log 不是陣列、或是 finish（不讀記號）都不回答', () => {
    const { game: g } = makeCommissionGame()
    const mark = (result: Rec): Rec => ({ commission: 'cm_wb', origin: { by: 'fixer' }, result, pending: true })
    const st = (m: unknown): unknown => withExt(g, { commission: null, commission_failed: m })
    expect(cast(g, st(mark({ aux_log: [{ people: ['npc_x', g.state.pc] }] })), 'commission.failed')).toEqual(['npc_x'])
    expect(cast(g, st(mark({ aux_log: [{ people: ['npc_x'] }] })), 'commission.finish')).toBeUndefined()
    expect(cast(g, st(mark({ aux_log: 'nope' })), 'commission.failed')).toBeUndefined()
    expect(cast(g, st({ commission: 'cm_wb' }), 'commission.failed')).toBeUndefined()
    expect(cast(g, st(null), 'commission.failed')).toBeUndefined()
  })
})
