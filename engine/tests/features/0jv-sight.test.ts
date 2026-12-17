// 0jv-7（待修清單 0jv-7）：店內小地圖整間都看得到。使用者：近似、最小的改法。
// 不變式 3704：
//   ① 設施的小地圖（facility_rooms.py 轉的、不暗的；與內建的通用小房間）寫 see_all：Sheet.visibleFrom 不看距離與牆，回整張的每一格。
//      正式包的半夢（map_fac_p_hanmu，11×7）：站在後間 (9,1)（x=7 那排牆只有 (7,3) 開口，繞到吧檯 (3,1) 要 10 步，超過視野 9），
//      夢露在吧檯顧店：gridPeople 的 seen、附近的人、gridView 的人都有她；gridView 的格子整張都看過；櫃台的原因句（counterOf）和看得到一致。
//   ② 其他地圖的視野不變：正式包只有店內地圖寫 see_all；街區地圖照舊只看得到視野半徑以內、沒被牆擋的格子。
//   ③ see_all 寫成不是布林是格式錯誤。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { SheetDef } from '../../src/core'
import { FACILITY_DEFAULT_MAP, Sheet, gridHere, gridPeople, gridView, inFacilityRoom, segmentOf, sheetProblems, sightHere } from '../../src/core'
import { allFeatures } from '../../src/features'
import { chooseOption, eventView } from '../../src/features/director'
import { counterOf, nearbyPeople } from '../../src/features/npcs'
import { arrive } from '../../src/features/world/arrive'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 120_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const BLOCK = 'b_kabuki42_mid_north'
const BACK: [number, number] = [9, 1]

/** 正式包、AI 關著；晚上（夢露在半夢吧檯顧店的時段）。 */
function formal() {
  const g = makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, patch: { time: { day: 3, hour: 20, minute: 0 } } as never }).game
  expect(segmentOf(g.state.time, g.k.timeRules)).toBe('prime')
  return g
}

function clear(g: ReturnType<typeof formal>): void {
  for (let n = 0; n < 20 && eventView(g.k, g.state); n++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

const allKeys = (s: Sheet): string[] => Array.from({ length: s.h }, (_, y) => Array.from({ length: s.w }, (_, x) => `${x},${y}`)).flat()

describe('0jv-7 ①：店內小地圖整間都看得到（半夢的後間看得到吧檯的夢露）', () => {
  it('站在後間 (9,1)：附近的人、gridView 都看得到夢露，格子整張看過', () => {
    const g = formal()
    g.commit(arrive(g.k, g.state, BLOCK, 'F1'))
    clear(g)
    expect(inFacilityRoom(g.k, g.state)).toBe(true)
    const here = gridHere(g.k, g.state)!
    expect(here.at.map).toBeTruthy()
    expect(here.sheet.def.see_all).toBe(true)
    expect(here.sheet.def.sight).toBe(9)

    expect(g.gridMove(BACK).status).toBe('applied')
    clear(g)
    const at = gridHere(g.k, g.state)!.at
    expect([at.x, at.y]).toEqual(BACK)

    // 改之前的算法（沿看得穿的格子數步數、上限 9）從後間看不到吧檯：這就是要修的情形
    const plain = new Sheet({ ...here.sheet.def, see_all: undefined } as SheetDef)
    expect(plain.visibleFrom({ x: BACK[0], y: BACK[1] }, 9).has('3,1')).toBe(false)

    const monroe = gridPeople(g.k, g.state).find((p) => p.id === 'npc_monroe')
    expect(monroe, '夢露在半夢顧店').toBeTruthy()
    expect(monroe).toMatchObject({ at: [3, 1], seen: true, near: false, dist: 6 })

    const np = nearbyPeople(g.k, g.state)
    expect([...np.near, ...np.folded].map((p) => p.id)).toContain('npc_monroe')
    expect(np.folded.find((p) => p.id === 'npc_monroe')?.why).toBe('在 6 格外')

    const v = gridView(g.k, g.state)!
    expect(v.people.map((p) => p.id)).toContain('npc_monroe')
    expect(v.cells.flat().every((c) => c !== null), '整張的格子都看過').toBe(true)

    // 「離你 6 格」的原因句和看得到一致
    const c = counterOf(g.k, g.state)!
    expect(c.host.id).toBe('npc_monroe')
    expect(c.reason).toMatch(/離你 6 格/)
  })

  it('see_all 的圖：visibleFrom 不看半徑與牆，回整張；內建的通用小房間也寫了', () => {
    const def = FORMAL.content.special_map!.find((m) => m.id === 'map_fac_p_hanmu')!.sheets[0] as SheetDef
    const s = new Sheet(def)
    for (const r of [1, 5, 9]) expect([...s.visibleFrom({ x: 9, y: 1 }, r)].sort()).toEqual(allKeys(s).sort())
    expect(FACILITY_DEFAULT_MAP.sheets[0]!.see_all).toBe(true)
  })
})

describe('0jv-7 ②：其他地圖的視野不變', () => {
  it('正式包只有店內地圖（kind facility）寫 see_all，而且店內地圖不暗的每一張都寫了', () => {
    for (const m of FORMAL.content.special_map!) {
      for (const sh of m.sheets as Rec[]) {
        if (m.kind === 'facility' && !sh.dark) expect(sh.see_all, `${m.id}/${sh.id}`).toBe(true)
        else if (m.kind !== 'facility') expect(sh.see_all, `${m.id}/${sh.id}`).toBeUndefined()
      }
    }
  })

  it('街區地圖：照舊只看得到視野半徑以內、沿看得穿的格子連得到的', () => {
    const g = formal()
    g.commit(arrive(g.k, g.state, BLOCK))
    clear(g)
    expect(inFacilityRoom(g.k, g.state)).toBe(false)
    const here = gridHere(g.k, g.state)!
    const { sheet, at } = here
    expect(sheet.def.see_all).toBeUndefined()
    const r = sightHere(g.k, here)
    const seen = sheet.visibleFrom({ x: at.x, y: at.y }, r)
    expect(seen.size).toBeLessThan(sheet.w * sheet.h)
    for (const key of seen) {
      const [x, y] = key.split(',').map(Number) as [number, number]
      expect(Math.abs(x - at.x) + Math.abs(y - at.y), key).toBeLessThanOrEqual(r)
    }
    // 看得到的人都在視野裡（沒有整張看得到）
    for (const p of gridPeople(g.k, g.state)) expect(p.seen).toBe(seen.has(`${p.at[0]},${p.at[1]}`))
    expect(gridView(g.k, g.state)!.cells.flat().some((c) => c === null), '街上還有沒看過的格子').toBe(true)
  })
})

describe('0jv-7 ③：see_all 的格式', () => {
  it('不是布林是格式錯誤', () => {
    const def: SheetDef = { id: 'a', name: '店裡', size: [5, 4], layout: ['#####', '#...#', '#...#', '##E##'], cells: [{ id: 'E1', at: [2, 3], mark: 'E', name: '門口' }] }
    expect(sheetProblems(def, [], { minSpots: 0 }).join()).not.toMatch(/see_all/)
    expect(sheetProblems({ ...def, see_all: true }, [], { minSpots: 0 }).join()).not.toMatch(/see_all/)
    expect(sheetProblems({ ...def, see_all: 'yes' as never }, [], { minSpots: 0 }).join()).toMatch(/see_all（整張看得到）要是 true 或 false/)
  })
})
