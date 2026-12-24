// 工單 0ff：冠冕門・南走不出去（W3、W4、N/B1），用正式包（engine/packs/base/pack.json）。
// 規格：DISTRICTS 1.3 節（橋接區；通行限制是 enter_bridge 事件）與第 6 節（冠冕區「每個入口掃橋、沒有通行憑證的人進不來」）、LAYOUTS 第 6 節開頭與 6.9（閘門只是版面上畫的 `%`）、
// EVENTS_CITY 「閘門前的盤查」。
// 根因：冠冕門・南版面中間一整排 `%` 被引擎當成上鎖的門（door_locked），街上沒有鑰匙也沒有控制面板，兩個出口之間整條斷掉；
// 另外「閘門前的盤查」不分方向，從冠冕區走出來也查。
// 守的事：
//   1 每一塊街區、每一個入口走得到每一個出口與設施（只用走得上去的格子）；出口成對、回得來；街區與橋接區的圖上沒有上鎖的門；
//   2 實際從下城段走到冠冕門・南、進中央廣場、再走回上城段，每一步都走得成；
//   3 閘門的盤查只在從外面進冠冕區時是候選（觸發點帶 from），從冠冕區裡走出來不是；
//   4 走不到的出口要有原因（worldView 的 exits[].blocked）：店裡、上鎖的門都寫得出來；走得到的是 null。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Sheet } from '../../src'
import type { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { chooseOption, eventView } from '../../src/features/director'
import { previewScope } from '../../src/features/director/flow'
import { arrive, worldView } from '../../src/features/world'
import { fightOut, makeGame, walkTo } from '../../src/testkit'

vi.setConfig({ testTimeout: 120_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const C = FORMAL.content
const BLOCKS = new Map<string, Rec>(C.block!.map((b) => [b.id as string, b]))
const MAPS = new Map<string, Rec>(C.special_map!.map((m) => [m.id as string, m]))
const GATE = 'ev_st_bridge_crown_gate'

const fresh = (): Game => makeGame({
  features: allFeatures(),
  content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never,
  patch: { time: { day: 3, hour: 9, minute: 0 } },
}).game

/** 這一塊街區的圖與入口、出口、設施的位置（標記 id → 位置）。 */
function layoutOf(blockId: string): { sheet: Sheet; marks: Map<string, [number, number]>; entries: string[] } {
  const def = MAPS.get(BLOCKS.get(blockId)!.map as string)!.sheets[0] as Rec
  const marks = new Map<string, [number, number]>((def.cells as Rec[]).map((c) => [c.id as string, c.at as [number, number]]))
  const entries = (def.cells as Rec[]).filter((c) => c.mark === 'E').map((c) => c.id as string)
  return { sheet: new Sheet(def as never, {}), marks, entries }
}

/** 眼前有戰鬥就打完、有事件就選第一個選得了的選項，直到什麼都沒有。 */
async function settle(g: Game): Promise<void> {
  for (let i = 0; i < 30; i++) {
    if (g.battle) { await fightOut(g); continue }
    const ev = eventView(g.k, g.state)
    if (!ev) return
    const o = ev.options.find((x) => !x.locked)
    if (!o) throw new Error(`事件 ${ev.event} 沒有選得了的選項`)
    g.commit(chooseOption(g.k, g.state, o.id))
  }
  throw new Error('眼前的事一直走不完')
}

describe('0ff：正式包的街區、橋接區（資料）', () => {
  it('街區與橋接區的圖上沒有上鎖的門（街上沒有鑰匙，鎖了就是斷路）；有 % 的圖，% 當門', () => {
    const locked: string[] = []
    const gates: string[] = []
    for (const b of BLOCKS.values()) {
      const m = MAPS.get(b.map as string)
      if (!m) continue
      for (const sh of m.sheets as Rec[]) {
        const sheet = new Sheet(sh as never, {})
        for (let y = 0; y < sheet.h; y++) for (let x = 0; x < sheet.w; x++) if (sheet.kindAt(x, y) === 'door_locked') locked.push(`${b.id} (${x},${y})`)
        if ((sh.layout as string[]).some((row) => row.includes('%'))) { gates.push(b.id as string); expect(sh.legend, `${b.id} 的 %`).toMatchObject({ '%': 'door' }) }
      }
    }
    expect(locked).toEqual([])
    expect(gates).toContain('br_crown_gate_south')
  })

  it('每一塊街區：每個入口（E）走得到每個出口與每間設施（只用走得上去的格子）', () => {
    const stuck: string[] = []
    let checked = 0
    for (const b of BLOCKS.values()) {
      if (!MAPS.has(b.map as string)) continue
      const { sheet, marks, entries } = layoutOf(b.id as string)
      const targets = [...Object.keys(b.exits ?? {}), ...Object.keys(b.facilities ?? {})]
      for (const e of entries) {
        const [ex, ey] = marks.get(e)!
        const reach = sheet.reachable({ x: ex, y: ey })
        for (const t of targets) {
          const at = marks.get(t)
          checked++
          if (!at) stuck.push(`${b.id}：標記 ${t} 在版面上找不到`)
          else if (!reach.has(`${at[0]},${at[1]}`)) stuck.push(`${b.id}：從 ${e} 走不到 ${t}`)
        }
      }
    }
    expect(stuck).toEqual([])
    expect(checked).toBeGreaterThan(1000)
  })

  it('每一個出口都成對：對面的 arrive 標記是站得上去的出口，而且回得來', () => {
    const bad: string[] = []
    for (const b of BLOCKS.values()) {
      for (const [marker, x] of Object.entries<Rec>(b.exits ?? {})) {
        const t = BLOCKS.get(x.to as string)
        if (!t) { bad.push(`${b.id} ${marker} 通往不存在的 ${x.to}`); continue }
        const back = t.exits?.[x.arrive as string]
        if (!back) bad.push(`${b.id} ${marker} → ${x.to} 的 ${x.arrive} 不是出口`)
        else if (back.to !== b.id) bad.push(`${b.id} ${marker} → ${x.to} 的 ${x.arrive} 通往 ${back.to}，不是回來的路`)
        if (MAPS.has(t.map as string)) {
          const { sheet, marks } = layoutOf(t.id as string)
          const at = marks.get(x.arrive as string)
          if (!at || !sheet.walkable(at[0], at[1])) bad.push(`${x.to} 的 ${x.arrive} 站不上去`)
        }
      }
    }
    expect(bad).toEqual([])
  })

  it('從任何一塊街區沿出口走得到所有街區（網內的區不算）', () => {
    const real = [...BLOCKS.values()].filter((b) => b.district !== 'inner_sea')
    const seen = new Set<string>([real[0]!.id])
    const queue = [real[0]!.id as string]
    while (queue.length) for (const x of Object.values<Rec>(BLOCKS.get(queue.shift()!)!.exits ?? {})) if (!seen.has(x.to)) { seen.add(x.to); queue.push(x.to) }
    expect(real.filter((b) => !seen.has(b.id)).map((b) => b.id)).toEqual([])
  })
})

describe('0ff：W3、N/B1 照玩家的方式走（歡場局的路：下城段 → 中城段・南 → 中城段・北 → 上城段 → 冠冕門・南）', () => {
  it('走到冠冕門・南、進中央廣場、再走回上城段，每一步都走得成', async () => {
    const g = fresh()
    g.commit(arrive(g.k, g.state, 'b_kabuki42_lower', 'E2'))
    await settle(g)
    const route: Array<[string, string, string]> = [
      ['b_kabuki42_lower', 'E1', 'b_kabuki42_mid_south'],
      ['b_kabuki42_mid_south', 'E1', 'b_kabuki42_mid_north'],
      ['b_kabuki42_mid_north', 'E1', 'b_kabuki42_upper'],
      ['b_kabuki42_upper', 'E1', 'br_crown_gate_south'],
      ['br_crown_gate_south', 'E1', 'b_crown_plaza'], // W3：從這裡走出去，原本被中間一排鎖住的門擋下
      ['b_crown_plaza', 'E3', 'br_crown_gate_south'],
      ['br_crown_gate_south', 'E2', 'b_kabuki42_upper'], // N/B1：反方向
    ]
    for (const [from, exit, to] of route) {
      expect(g.state.location.block).toBe(from)
      const at = g.gridView()!.at
      const x = BLOCKS.get(from)!.exits[exit]
      if (at[0] === layoutOf(from).marks.get(exit)![0] && at[1] === layoutOf(from).marks.get(exit)![1]) {
        // 剛從對面過來、站在這個出口上：畫面列的是「前往」（world.go）
        expect(g.gridView()!.here.uses.map((u) => u.id)).toContain('world.go')
        g.commit(arrive(g.k, g.state, x.to, x.arrive))
      } else walkTo(g, exit)
      await settle(g)
      expect(g.state.location.block, `${from} 的 ${exit}`).toBe(to)
    }
  })

  it('站在冠冕門・南的任一頭：兩個出口都列得出來、都走得到（blocked 是 null），中間的閘門走得過去', () => {
    const g = fresh()
    g.commit(arrive(g.k, g.state, 'br_crown_gate_south', 'E2'))
    const exits = worldView(g.k, g.state).exits
    expect(exits.map((x) => [x.marker, x.to, x.closed, x.blocked])).toEqual([['E1', 'b_crown_plaza', null, null], ['E2', 'b_kabuki42_upper', null, null]])
    for (const [x, y] of [[4, 1], [4, 2], [4, 3]] as Array<[number, number]>) expect(g.gridView()!.cells[y]![x]).not.toBe('door_locked')
  })
})

describe('0ff：W4 閘門的盤查只查從外面進冠冕區的人', () => {
  /** 走這一步的報告帶的觸發點的 where（不提交）：人先放到 from，再問 arrive 到 to 的 enter_bridge。 */
  function triggerOf(from: string, to: string, at: string): Rec {
    const g = fresh()
    // 人直接放到 from（不經提交：提交會擲街頭事件，擲中了範圍就進冷卻，之後的候選是空的）
    g.state.location = { district: String(BLOCKS.get(from)!.district), block: from }
    const d = arrive(g.k, g.state, to, at)
    expect(d.triggers).toHaveLength(1)
    return { g, trigger: d.triggers![0] }
  }
  const candidates = (g: Game, where: Rec): string[] => previewScope(g.k, g.state, 'street', 'enter_bridge', where).events.map((e) => e.id)

  it('從四十二番街上城段走進冠冕門・南：觸發點帶 from，閘門的盤查是候選', () => {
    const { g, trigger } = triggerOf('b_kabuki42_upper', 'br_crown_gate_south', 'E2')
    expect(trigger).toEqual({ point: 'enter_bridge', where: { district: 'kabuki42', block: 'br_crown_gate_south', from: 'b_kabuki42_upper' } })
    expect(candidates(g, trigger.where)).toContain(GATE)
  })

  it('從冠冕區的中央廣場走進冠冕門・南（往外走）：閘門的盤查不是候選', () => {
    const { g, trigger } = triggerOf('b_crown_plaza', 'br_crown_gate_south', 'E1')
    expect(trigger.where).toMatchObject({ block: 'br_crown_gate_south', from: 'b_crown_plaza' })
    expect(candidates(g, trigger.where)).not.toContain(GATE)
  })

  it('櫻門也一樣：從櫻町劇場通進來要查，從冠冕區出去不查', () => {
    const inn = triggerOf('b_sakuramachi_theater', 'br_sakura_gate', 'E2')
    expect(candidates(inn.g, inn.trigger.where)).toContain(GATE)
    const out = triggerOf('b_crown_plaza', 'br_sakura_gate', 'E1')
    expect(candidates(out.g, out.trigger.where)).not.toContain(GATE)
  })

  it('不知道從哪來的（沒有 from）不查', () => {
    const g = fresh()
    expect(candidates(g, { district: 'kabuki42', block: 'br_crown_gate_south' })).not.toContain(GATE)
  })

  it('同一塊不帶 from；走進街區（不是橋接區）照舊只有 district 與 block', () => {
    const g = fresh()
    g.commit(arrive(g.k, g.state, 'b_kabuki42_upper', 'E2'))
    expect(arrive(g.k, g.state, 'b_kabuki42_upper', 'E1').triggers![0]!.where).toEqual({ district: 'kabuki42', block: 'b_kabuki42_upper' })
    expect(arrive(g.k, g.state, 'b_kabuki42_mid_north', 'E1').triggers![0]!.where).toEqual({ district: 'kabuki42', block: 'b_kabuki42_mid_north' })
    expect(arrive(g.k, g.state, 'br_crown_gate_south', 'E2').triggers![0]!.where).toEqual({ district: 'kabuki42', block: 'br_crown_gate_south', from: 'b_kabuki42_upper' })
  })
})

describe('0ff：走不到的出口要說原因（worldView 的 exits[].blocked）', () => {
  const lockGate = (g: Game): void => {
    const map = g.state.maps.at!.map
    g.commit({
      kind: 'system', action: 'test.lock', location: {}, party: [], timeline: [], outcome: { result: 'ok', summary: '（測試）把中間一排閘門鎖上。' },
      changes: [{ op: 'map.sheet', map, sheet: 'main', cells: { '4,1': { kind: 'door_locked' }, '4,2': { kind: 'door_locked' }, '4,3': { kind: 'door_locked' } } }] as never[],
    } as never)
  }

  it('路上有上鎖的門：原因寫出那道門與放行規則給的辦法，而且真的走不過去', () => {
    const g = fresh()
    g.commit(arrive(g.k, g.state, 'br_crown_gate_south', 'E2'))
    lockGate(g)
    const exits = worldView(g.k, g.state).exits
    const toPlaza = exits.find((x) => x.marker === 'E1')!
    expect(toPlaza.blocked).toMatch(/^往中央廣場的路上有一道過不去的門：[^。]*門鎖著。/)
    expect(exits.find((x) => x.marker === 'E2')!.blocked).toBeNull() // 站在 E2 上，自己這個出口不算
    // 點走不到的格子：走到擋路那道門前面停下、回傳 blocked（dev/adr/0111 第一節）；人不會穿過鎖著的閘門
    const moved = g.gridMove([0, 2] as never)
    expect(moved.blocked?.at[0]).toBe(4)
    expect(moved.blocked?.reason).toMatch(/門鎖著。/)
    expect(g.state.maps.at!.x).toBeGreaterThan(4)
    // 已經站在門前：再點一次就整步不走（第一步就被擋）
    expect(g.gridMove([0, 2] as never)).toMatchObject({ status: 'refused' })
    expect(g.state.maps.at!.x).toBeGreaterThan(4)
  })

  it('人在店裡：街上的出口要先從門口出去', () => {
    const g = fresh()
    g.commit(arrive(g.k, g.state, 'b_hive_west', 'F7'))
    const w = worldView(g.k, g.state)
    expect(w.room).not.toBeNull()
    expect(w.exits.length).toBeGreaterThan(0)
    for (const x of w.exits) expect(x.blocked, x.marker).toBe(`你在店裡，先從門口出去，才走得到往${x.toName}的出口。`)
  })

  it('在街上：正式包每一塊街區、站在第一個入口，所有出口都走得到（blocked 是 null）', async () => {
    const g = fresh()
    const bad: string[] = []
    for (const b of BLOCKS.values()) {
      if (!MAPS.has(b.map as string) || b.district === 'inner_sea') continue
      const first = layoutOf(b.id as string).entries[0]
      if (!first) continue
      await settle(g)
      g.commit(arrive(g.k, g.state, b.id as string, first))
      if (g.state.location.block !== b.id) continue
      for (const x of worldView(g.k, g.state).exits) if (x.blocked) bad.push(`${b.id} ${x.marker}：${x.blocked}`)
    }
    expect(bad).toEqual([])
  })
})
