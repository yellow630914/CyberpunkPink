// 長局修正 T3 第 3 條（dev/work/fix-long.md；L3 錯誤 12）：巡邏停在死路唯一的出口（或咽喉）上，隊伍走得出去。
// 引擎裡巡邏不是格子、不擋路：走到牠站的那個節點就是一個探索回合（潛行沒過才開戰），再往前就過去了；走在鏈路上不算回合、每 patrol_every 個回合巡邏走一步的步調不變。
// 正式的內容包、每一層都試：站在每一個只有一條鏈路的節點上，巡邏停在它唯一的鄰居上。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { clone, effectCtx, gridHere } from '../../src'
import type { Change } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { netExt, netrunRules, readRun } from '../../src/features/netrun'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never
type G = ReturnType<typeof makeGame>['game']
const commit = (g: G, changes: Change[]) => g.commit({ kind: 'event', action: 'event.t3', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })

function inside(seed: number): G {
  const { game: g } = makeGame({
    seed, features: allFeatures(), content: CONTENT,
    pc: { attrs: { body: 14, reflex: 14, intellect: 14, resolve: 14, charm: 14, tech: 14 }, skills: { interface: 3, stealth: 3 }, ext: { bridge: { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 } } } as never,
  })
  const rent = g.k.effects.resolve([{ kind: 'deck_rental', deck: 'dk_pod_rental', who: 'pc' }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
  commit(g, rent.changes)
  g.launch('netrun', { region: 'subnet', grade: 1, faction: 'hizakura', encounter: ['minion'] }, { by: 'core' })
  if (g.state.ext.director) delete (g.state.ext.director as Rec).open
  return g
}

interface Trap { inner: [number, number]; exit: string; exitAt: [number, number]; beyond: string }
/** 這一層的死路：只有一條鏈路的節點、它唯一的鄰居（巡邏停的地方）、再過去的一個節點（都走得上去）。 */
function traps(g: G): Trap[] {
  const here = gridHere(g.k, g.state)!
  const graph = netExt(g.state, readRun(g.state)!.map)!.graph[here.at.sheet]!
  const open = (p: [number, number]) => { const kind = here.sheet.kindAt(p[0], p[1]); return kind !== 'net_foe' && kind !== 'wall' && kind !== 'net_valve' }
  const next = (id: string) => graph.edges.filter((e) => e.a === id || e.b === id).map((e) => ({ id: e.a === id ? e.b : e.a, cells: e.cells }))
  const at = (id: string) => graph.nodes.find((n) => n.id === id)!.at as [number, number]
  return graph.nodes.flatMap((n) => {
    const links = next(n.id)
    if (links.length !== 1 || !open(at(n.id)) || !open(at(links[0]!.id)) || !links[0]!.cells.every((c) => open(c as [number, number]))) return []
    const on = next(links[0]!.id).find((x) => x.id !== n.id && open(at(x.id)) && x.cells.every((c) => open(c as [number, number])))
    return on ? [{ inner: at(n.id), exit: links[0]!.id, exitAt: at(links[0]!.id), beyond: on.id }] : []
  })
}

/** 把隊伍放在死路裡、巡邏停在唯一的出口上。 */
function corner(g: G, t: Trap, calm: boolean): void {
  const run = readRun(g.state)!
  const sheet = g.state.maps.at!.sheet
  const net = netExt(g.state, run.map)!
  net.patrols = [{ id: 'p9', sheet, route: [t.exit, t.beyond], foes: [{ from: 'enemy_pick', faction: 'hizakura', grade: 1, rank: 'minion', seed: 'p9' }], at: t.exit, step: 0, ...(calm ? { calm: true } : {}) } as never]
  // 路上的陷阱會讓人停下（和巡邏無關），這裡先拿掉
  net.traps = {}
  commit(g, [{ op: 'map.at', to: { map: run.map, sheet, x: t.inner[0], y: t.inner[1] } } as Change])
  g.state.maps.instances[run.map]!.ext!.net = net as never
  run.round = 0
  ;(g.state.ext.netrun as Rec).round = 0
}
const patrol = (g: G) => netExt(g.state, readRun(g.state)!.map)!.patrols[0]!

const nodeAt = (g: G, id: string): [number, number] => netExt(g.state, readRun(g.state)!.map)!.graph[g.state.maps.at!.sheet]!.nodes.find((n) => n.id === id)!.at as [number, number]
const at = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
/** 每個種子的每一條死路各開一局跑一次。 */
function eachTrap(calm: boolean, want: number, fn: (g: G, t: Trap) => void): void {
  let tried = 0
  for (let seed = 1; seed <= 20 && tried < want; seed++) {
    const n = traps(inside(seed)).length
    for (let i = 0; i < n && tried < want; i++) {
      const g = inside(seed)
      const t = traps(g)[i]!
      corner(g, t, calm)
      fn(g, t)
      tried += 1
    }
  }
  expect(tried).toBe(want)
}

describe('巡邏停在死路唯一的出口上', () => {
  it('擦身而過之後（calm）：走到牠那一格是一個回合、不開戰，再往前就出去了', () => {
    eachTrap(true, 5, (g, t) => {
      expect(g.gridMove(t.exitAt).status).toBe('applied')
      expect(at(g)).toEqual(t.exitAt)
      expect(readRun(g.state)!.round).toBe(1)
      expect(g.state.battle).toBeFalsy()
      expect(g.gridMove(nodeAt(g, t.beyond)).status).toBe('applied')
      expect(at(g)).toEqual(nodeAt(g, t.beyond))
    })
  })

  it('直接點更遠的節點：一段路穿過牠站的節點走到底', () => {
    eachTrap(true, 3, (g, t) => {
      const to = nodeAt(g, t.beyond)
      for (let i = 0; i < 3 && String(at(g)) !== String(to); i++) expect(g.gridMove(to).status).toBe('applied')
      expect(at(g)).toEqual(to)
      expect(readRun(g.state)!.round).toBe(2)
    })
  })

  it('還沒擦身而過的：走過去照舊先擲全隊潛行，過了就過去、沒過就開戰；不會走不動', () => {
    const seen = new Set<string>()
    eachTrap(false, 10, (g, t) => {
      const r = g.gridMove(t.exitAt)
      expect(r.status).toBe('applied')
      expect(at(g)).toEqual(t.exitAt)
      expect(readRun(g.state)!.round).toBe(1)
      if (g.state.battle) expect((g.state.battle.origin.ext as Rec).net).toMatchObject({ patrol: true, node: 'p9' })
      else expect(patrol(g).calm).toBe(true)
      seen.add(g.state.battle ? 'fight' : 'pass')
    })
    expect(seen.size).toBeGreaterThan(0)
  })

  it('步調不變：站上節點才算一個回合，巡邏每 patrol_every 個回合走一步', () => {
    eachTrap(true, 2, (g, t) => {
      const every = netrunRules(g.k).patrol_every
      const spots = [t.exitAt, nodeAt(g, t.beyond)]
      for (let i = 0; i < every; i++) {
        expect(patrol(g).step).toBe(0)
        expect(g.gridMove(spots[i % 2]!).status).toBe('applied')
        expect(readRun(g.state)!.round).toBe(i + 1)
        if (g.state.ext.director) delete (g.state.ext.director as Rec).open
      }
      expect(patrol(g).step).toBe(1)
    })
  })
})
