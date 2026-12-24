// fix-long T8（dev/work/fix-long.md；玩家回饋②；使用者 2026-12-24）：正式包（engine/packs/base/pack.json）的街上，擺設走得過去。
// 重建正式包之後才會過（tools/import/maps.py 的 STREET_LEGEND）。
//   ① 每一張街區與橋接區的圖：成一直線、中間沒有牆（含水、窗）的兩個出口，直走走得到；外環公路實際走一趟；
//   ② 街區與橋接區的圖上沒有掩體（cover、half_cover）；其他地圖一格擺設（scenery）都沒有，照舊有擋路的掩體；
//   ③ 街上的人站的格子、線索放的格子和擺設還擋路的時候一樣：舊存檔裡的人與線索不搬家，也沒有人或線索在擺設上；
//   ④ 玩家的世界包蓋掉一張街區圖、沒寫圖例：照他寫的，照舊擋路。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { SheetDef } from '../../src'
import { GridBlocked, Sheet, gridHere, gridWalk, isStreetMapKind, standCells } from '../../src'
import { allFeatures } from '../../src/features'
import { chooseOption, eventView } from '../../src/features/director'
import { blockCells } from '../../src/features/leads/pool'
import { arrive } from '../../src/features/world'
import { fightOut, makeGame } from '../../src/testkit'
import type { Game } from '../../src'

vi.setConfig({ testTimeout: 180_000 })

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const MAPS = C.special_map!
const STREETS = MAPS.filter((m) => isStreetMapKind(m.kind))
const PROPS = new Set(['o', 'O'])
/** 同一張圖、擺設還擋路的樣子（拿掉圖例裡的擺設）：舊的正式包，也是玩家自己沒寫圖例的包 */
const blocking = (def: SheetDef): SheetDef => ({ ...def, legend: Object.fromEntries(Object.entries(def.legend ?? {}).filter(([ch]) => !PROPS.has(ch))) })
const propsOf = (sheet: Sheet): string[] => {
  const out: string[] = []
  for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) if (sheet.kindAt(x, y) === 'scenery') out.push(`${x},${y}`)
  return out
}

/** 成一直線、中間沒有牆、水、窗、上鎖的門的兩個出口 */
function straightExits(def: SheetDef): Array<{ from: string; to: string; cells: Array<[number, number]> }> {
  const sheet = new Sheet(def)
  const exits = (def.cells ?? []).filter((c) => c.mark === 'E')
  const out: Array<{ from: string; to: string; cells: Array<[number, number]> }> = []
  exits.forEach((a, i) => exits.slice(i + 1).forEach((b) => {
    const [dx, dy] = [Math.sign(b.at[0] - a.at[0]), Math.sign(b.at[1] - a.at[1])]
    if (dx !== 0 && dy !== 0) return
    const cells: Array<[number, number]> = []
    for (let x = a.at[0], y = a.at[1]; x !== b.at[0] || y !== b.at[1];) cells.push([x += dx, y += dy])
    if (cells.some(([x, y]) => ['wall', 'water', 'window', 'door_locked'].includes(sheet.kindAt(x, y)))) return
    out.push({ from: a.id, to: b.id, cells })
  }))
  return out
}

function formal(mine?: Rec): Game {
  const packs = mine ? [{ format: 'cpp-worldpack', id: 'my_street', name: '我的街', version: 1, role: 'player', content: { special_map: [mine] } }] : undefined
  const { game } = makeGame({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, ...(packs ? { packs } : {}),
    patch: { time: { day: 3, hour: 9, minute: 0 } },
  })
  if (mine) expect(game.loadReport.packs.at(-1)).toMatchObject({ id: 'my_street', status: 'ok' })
  return game
}
async function settle(g: Game): Promise<void> {
  for (let i = 0; i < 30; i++) {
    if (g.battle) { await fightOut(g); continue }
    const o = eventView(g.k, g.state)?.options.find((x) => !x.locked)
    if (!o) return
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

describe('fix-long T8：正式包的街上，擺設走得過去', () => {
  it('① 每一張街區圖：成一直線、沒有牆隔開的兩個出口，中間每一格都走得上去', () => {
    const bad: string[] = []
    let pairs = 0
    for (const m of STREETS) for (const def of m.sheets as SheetDef[]) {
      const sheet = new Sheet(def)
      for (const p of straightExits(def)) {
        pairs++
        const stuck = p.cells.filter(([x, y]) => !sheet.walkable(x, y))
        if (stuck.length) bad.push(`${m.id} ${p.from}→${p.to}：${stuck.map((c) => c.join(',')).join('、')}`)
      }
    }
    expect(STREETS.length).toBeGreaterThan(80)
    expect(pairs).toBeGreaterThan(80)
    expect(bad).toEqual([])
  })

  it('① 外環公路：從這一頭一直往前走，不必繞路就到另一頭', async () => {
    const g = formal()
    g.commit(arrive(g.k, g.state, 'br_ring_road', 'E1'))
    await settle(g)
    const def = STREETS.find((m) => m.id === 'map_br_ring_road')!.sheets[0] as SheetDef
    const [a, b] = ['E1', 'E2'].map((id) => def.cells!.find((c) => c.id === id)!.at) as [[number, number], [number, number]]
    expect(a[1]).toBe(b[1])
    const dir = b[0] > a[0] ? 'east' : 'west'
    for (let n = 0; n < Math.abs(b[0] - a[0]); n++) {
      g.commit(gridWalk(g.k, g.state, dir).draft)
      await settle(g)
    }
    expect(gridHere(g.k, g.state)!.at).toMatchObject({ x: b[0], y: b[1] })
  })

  it('② 街上沒有掩體；其他地圖一格擺設都沒有，掩體照舊擋路', () => {
    let props = 0
    let cover = 0
    for (const m of MAPS) for (const def of m.sheets as SheetDef[]) {
      const sheet = new Sheet(def)
      for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) {
        const kind = sheet.kindAt(x, y)
        const at = `${m.id}/${def.id} ${x},${y}`
        if (kind === 'scenery') { props++; expect(isStreetMapKind(m.kind), at).toBe(true) }
        if (kind === 'cover' || kind === 'half_cover') { cover++; expect(isStreetMapKind(m.kind), at).toBe(false); expect(sheet.walkable(x, y), at).toBe(false) }
      }
    }
    expect(props).toBe(193)
    expect(cover).toBeGreaterThan(500)
  })

  it('③ 街上的人與線索能站的格子和擺設還擋路的時候一樣，沒有人或線索在擺設上', () => {
    const was = MAPS.map((m) => (isStreetMapKind(m.kind) ? { ...m, sheets: m.sheets.map(blocking) } : m))
    const holder = (maps: Rec[]) => ({ content: { hasKind: () => true, get: (kind: string, id: string) => (kind === 'block' ? C.block! : maps).find((e) => e.id === id) } }) as never
    const now = holder(MAPS)
    const old = holder(was)
    for (const m of STREETS) {
      const def = m.sheets[0] as SheetDef
      const cells = standCells(new Sheet(def))
      expect(cells, m.id).toEqual(standCells(new Sheet(blocking(def))))
      const props = new Set(propsOf(new Sheet(def)))
      expect(cells.filter((c) => props.has(c.join(','))), m.id).toEqual([])
      expect((def.cells ?? []).filter((c) => props.has(c.at.join(','))), m.id).toEqual([])
    }
    for (const b of C.block!) expect(blockCells(now, b.id), b.id).toEqual(blockCells(old, b.id))
  })

  it('④ 玩家的世界包蓋掉一張街區圖、沒寫圖例：照他寫的，照舊擋路', () => {
    const mine = STREETS.find((m) => m.id === 'map_br_ring_road')!
    const g = formal({ ...mine, sheets: mine.sheets.map(blocking) })
    g.commit(arrive(g.k, g.state, 'br_ring_road', 'E1'))
    const { sheet } = gridHere(g.k, g.state)!
    const [x, y] = propsOf(new Sheet(mine.sheets[0]))[0]!.split(',').map(Number) as [number, number]
    expect(sheet.kindAt(x, y)).toMatch(/cover/)
    expect(() => gridWalk(g.k, g.state, [x, y])).toThrow(GridBlocked)
  })
})
