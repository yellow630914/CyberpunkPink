// 0ka：店單列了、街區圖上卻找不到門（測試 session：地下層書店街的「探員的書店」）。dev/adr/0123。
// 盤點（engine/tests/probe/0ka-doors.probe.test.ts）：正式包 86 塊街區、店單 440 間，店單對版面 0 處對不上；
// 原因是迷霧——店單（block.facilities）到過就整張列，街區圖只畫視野掃過的格子，書店在大廳最左邊的凹口，從出口走主街看不到。
// 不變式 3711：
//   ① 正式包每一塊街區：店單上的每一間在版面上都是 F 標記，版面上的每一個 F 都在店單上；寫「某街區的某個設施」的內容（要地入口、區域入口、任務、NPC 作息、店、住處）都指得到店單上的一間。
//   ② 到一塊街區（planArrive：出口、車站、計程車、事件的 move、讀檔站回入口都走它），不論從哪一個標記進來、第一次到還是再來，
//      店單上每一間的門那一格都算看過；只多這幾格，其餘的格子照視野（迷霧照舊）。
//   ③ 書店街（實際走一趟）：從豎井進來沿主街走到另一頭，街區圖上看得到「探員的書店」的門（1,2），店單、區域地圖列的每一間在街區圖上都有門。
//   ④ 舊存檔：到過的街區門還沒看過的，讀檔時補成看過（一份 save.repair）；都看過的存檔不修。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Change, GameState, SheetDef } from '../../src/core'
import { Sheet, SIGHT, clone } from '../../src/core'
import { allFeatures } from '../../src/features'
import { chooseOption, eventView } from '../../src/features/director'
import { regionView, worldView } from '../../src/features/world'
import { arrive, doorRepairs, planArrive } from '../../src/features/world/arrive'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 120_000 })

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const C = FORMAL.content
const MAPS = new Map((C.special_map ?? []).map((m) => [m.id as string, m]))
const BLOCKS = C.block ?? []
const BY_ID = new Map(BLOCKS.map((b) => [b.id as string, b]))
const facs = (b: Rec | undefined): Record<string, Rec> => (b?.facilities && typeof b.facilities === 'object' ? b.facilities : {})
const sheetOf = (b: Rec): SheetDef => MAPS.get(b.map)!.sheets[0] as SheetDef
const doorCells = (b: Rec): Array<[string, number, number]> => {
  const def = sheetOf(b)
  return Object.keys(facs(b)).map((m) => { const c = (def.cells ?? []).find((x) => x.id === m)!; return [m, c.at[0], c.at[1]] })
}
const BOOK = 'b_under_bookstreet'

function formal() {
  return makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, patch: { time: { day: 3, hour: 12, minute: 0 } } as never }).game
}
type G = ReturnType<typeof formal>

function clear(g: G): void {
  for (let n = 0; n < 20 && eventView(g.k, g.state); n++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

/** 一份到達的變更裡，那塊街區的實例最後的 seen（新開的用 map.open 的 id 找；沿用的照 state 記的實例）。 */
function blockSeen(changes: Change[], state: GameState, b: Rec): string[] {
  const known = (state.ext.world as Rec | undefined)?.instances?.[b.id] as string | undefined
  const opened = changes.find((c) => c.op === 'map.open' && (c.instance as Rec).def === b.map)
  const id = known ?? ((opened?.instance as Rec | undefined)?.id as string)
  const last = changes.filter((c) => c.op === 'map.sheet' && c.map === id).at(-1)
  expect(last, `${b.id}：到達的變更裡有這塊街區的 map.sheet`).toBeTruthy()
  return last!.seen as string[]
}

const seenAt = (seen: string[], x: number, y: number): boolean => seen[y]?.[x] === '1'

describe('0ka ①：店單對版面（正式包）', () => {
  it('每一塊街區：店單上的每一間是版面上的 F，版面上的每一個 F 都在店單上', () => {
    expect(BLOCKS.length).toBeGreaterThan(80)
    const bad: string[] = []
    for (const b of BLOCKS) {
      const def = sheetOf(b)
      const cells = def.cells ?? []
      for (const [m, f] of Object.entries(facs(b))) {
        const c = cells.find((x) => x.id === m)
        const ch = c ? [...(def.layout[c.at[1]] ?? '')][c.at[0]] : undefined
        if (!c || c.mark !== 'F' || ch !== 'F') bad.push(`店單有、圖上沒有：${b.id}/${m}（${f.name}）`)
      }
      for (const c of cells) if (c.mark === 'F' && !(c.id in facs(b))) bad.push(`圖上有、店單沒有：${b.id}/${c.id}`)
      def.layout.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'F' && !cells.some((c) => c.at[0] === x && c.at[1] === y)) bad.push(`版面 ${b.id} (${x},${y}) 的 F 沒有標記`) }))
    }
    expect(bad).toEqual([])
  })

  it('要地入口、區域入口、任務、NPC 作息、店、住處寫的「某街區的某個設施」都在店單上（事件 where.facility 是種類，不算）', () => {
    const bad: string[] = []
    const walk = (v: unknown, path: string): void => {
      if (Array.isArray(v)) { v.forEach((x, i) => walk(x, `${path}/${i}`)); return }
      if (!v || typeof v !== 'object') return
      const r = v as Rec
      if (typeof r.block === 'string' && typeof r.facility === 'string' && !(r.facility in facs(BY_ID.get(r.block)))) bad.push(`${path}：${r.block}/${r.facility}`)
      for (const [key, x] of Object.entries(r)) walk(x, `${path}/${key}`)
    }
    for (const [kind, list] of Object.entries(C)) if (kind !== 'event') for (const e of list) walk(e, `${kind}/${e.id}`)
    expect(bad).toEqual([])
  })
})

describe('0ka ②：到一塊街區，店單上每一間的門都看得到（迷霧照舊）', () => {
  it('每一塊街區、從每一個出口、車站、設施的標記進來（第一次到）：門都算看過；其餘的格子正好是視野', () => {
    const g = formal()
    const stops = new Map<string, Set<string>>()
    for (const l of C.transit_line ?? []) for (const s of l.stops ?? []) if (typeof s.block === 'string' && typeof s.at === 'string') stops.set(s.block, (stops.get(s.block) ?? new Set()).add(s.at))
    const missing: string[] = []
    let n = 0
    for (const b of BLOCKS) {
      const def = sheetOf(b)
      const sheet = new Sheet(def)
      const doors = doorCells(b)
      const doorKeys = new Set(doors.map(([, x, y]) => `${x},${y}`))
      const entries = [undefined, ...Object.keys(b.exits ?? {}), ...(stops.get(b.id) ?? []), ...Object.keys(facs(b))]
      for (const at of entries) {
        const plan = planArrive(g.k, g.state, b.id, at)
        const seen = blockSeen(plan.changes, g.state, b)
        n++
        for (const [m, x, y] of doors) if (!seenAt(seen, x, y)) missing.push(`${b.id}（從 ${at ?? '預設入口'}）：${m} ${facs(b)[m]!.name}`)
        // 只多門那幾格：看過的 ＝ 站的那一格的視野 ∪ 門
        const vis = sheet.visibleFrom({ x: plan.marker.at[0], y: plan.marker.at[1] }, def.dark ? SIGHT.dark : SIGHT.lit)
        const extra: string[] = []
        seen.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '1' && !vis.has(`${x},${y}`) && !doorKeys.has(`${x},${y}`)) extra.push(`${x},${y}`) }))
        if (extra.length) missing.push(`${b.id}（從 ${at ?? '預設入口'}）多看到 ${extra.join(' ')}`)
      }
    }
    expect(n).toBeGreaterThan(500)
    expect(missing).toEqual([])
  })

  it('再來一次（沿用實例、原本看過的門被清掉的狀態）：門補回來，原本看過的格子留著', () => {
    const g = formal()
    g.commit(arrive(g.k, g.state, BOOK, 'E1'))
    clear(g)
    const b = BY_ID.get(BOOK)!
    const inst = (g.state.ext.world as Rec).instances[BOOK] as string
    const s = clone(g.state)
    // 把門那幾格改回沒看過（舊的狀態）
    const rows = s.maps.instances[inst]!.sheets.main!.seen.map((r) => [...r])
    for (const [, x, y] of doorCells(b)) rows[y]![x] = '0'
    s.maps.instances[inst]!.sheets.main!.seen = rows.map((r) => r.join(''))
    const before = s.maps.instances[inst]!.sheets.main!.seen
    const plan = planArrive(g.k, s, BOOK, 'E2')
    const seen = blockSeen(plan.changes, s, b)
    for (const [m, x, y] of doorCells(b)) expect(seenAt(seen, x, y), m).toBe(true)
    before.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === '1') expect(seenAt(seen, x, y), `${x},${y}`).toBe(true) }))
  })
})

describe('0ka ③：書店街走一趟', () => {
  it('從豎井（E1）進來、沿主街走到另一頭：「探員的書店」的門在街區圖上；店單與區域地圖列的每一間都畫得出門', () => {
    const g = formal()
    g.commit(arrive(g.k, g.state, BOOK, 'E1'))
    clear(g)
    const def = sheetOf(BY_ID.get(BOOK)!)
    // 改之前：沿主街（x = 6）走，視野（半徑 5）一路都掃不到最左邊凹口的書店 (1,2)
    const sheet = new Sheet(def)
    for (let y = 0; y <= 7; y++) expect(sheet.visibleFrom({ x: 6, y }, SIGHT.lit).has('1,2'), `從 (6,${y})`).toBe(false)
    for (let y = 1; y <= 7; y++) {
      expect(g.gridMove([6, y]).status).toBe('applied')
      clear(g)
    }
    const grid = g.gridView()!
    expect(grid.at).toEqual([6, 7])
    expect(grid.cells[2]![1]).toBe('facility')
    const w = worldView(g.k, g.state)
    const book = w.facilities.find((f) => f.marker === 'F1')!
    expect(book).toMatchObject({ name: '探員的書店', at: [1, 2] })
    for (const f of w.facilities) expect(grid.cells[f.at![1]]![f.at![0]], `${f.marker} ${f.name}`).toBe('facility')
    const node = regionView(g.k, g.state, 'under')!.nodes.find((x) => x.id === BOOK)!
    expect(node.facilities.map((f) => f.name)).toContain('探員的書店')
    for (const f of node.facilities) {
      const at = w.facilities.find((x) => x.marker === f.marker)!.at!
      expect(grid.cells[at[1]]![at[0]], `${f.marker} ${f.name}`).toBe('facility')
    }
    // 迷霧照舊：門以外還有沒看過的格子（左下角的牆）
    expect(grid.cells[8]![0]).toBeNull()
  })
})

describe('0ka ④：舊存檔', () => {
  /** 存檔（引擎的 packSave：{ format, version, meta, state }）裡把每一塊到過的街區的門改回沒看過（改之前存的樣子）。 */
  function oldSave(raw: string): string {
    const file = JSON.parse(raw) as Rec
    const st = file.state as GameState
    for (const [blockId, mapId] of Object.entries((st.ext.world as Rec).instances as Record<string, string>)) {
      const b = BY_ID.get(blockId)!
      const sh = st.maps.instances[mapId]!.sheets[sheetOf(b).id]!
      const rows = sh.seen.map((r) => [...r])
      for (const [, x, y] of doorCells(b)) rows[y]![x] = '0'
      sh.seen = rows.map((r) => r.join(''))
    }
    return JSON.stringify(file)
  }

  it('到過的街區（站在裡面的與離開了的）門沒看過：讀檔補成看過，提交一份 save.repair；之後再存再讀不修', () => {
    const g = formal()
    g.commit(arrive(g.k, g.state, 'b_under_drain_hall', 'E5'))
    clear(g)
    g.commit(arrive(g.k, g.state, BOOK, 'E1'))
    clear(g)
    const raw = oldSave(g.save('manual', '1'))
    const g2 = formal()
    expect(g2.load(raw)).toBeNull()
    expect(g2.state.reports.at(-1)!.action).toBe('save.repair')
    for (const id of [BOOK, 'b_under_drain_hall']) {
      const b = BY_ID.get(id)!
      const inst = (g2.state.ext.world as Rec).instances[id] as string
      const seen = g2.state.maps.instances[inst]!.sheets[sheetOf(b).id]!.seen
      for (const [m, x, y] of doorCells(b)) expect(seenAt(seen, x, y), `${id}/${m}`).toBe(true)
    }
    expect(g2.gridView()!.cells[2]![1]).toBe('facility')
    expect(doorRepairs(g2.k, g2.state)).toEqual([])

    // 修過的存檔再讀：不再多一份修復（最後一份還是 g2 讀檔時的那一份）
    const last = g2.state.reports.at(-1)!.id
    const g3 = formal()
    expect(g3.load(g2.save('manual', '2'))).toBeNull()
    expect(g3.state.reports.at(-1)!.id).toBe(last)
  })
})
