// v0.1.8 P2（越玩越慢，介面那一半的引擎部分；dev/adr/0146 的補記）。不變式 5077～5080：
// 1. 地點標記 questMarkers 先看地點再算條件、站著誰用畫面算好的那一份（people）：標出來的和「每一條線都先算條件、再看地點、每個人各問一次 npc_here」一樣；
//    正式內容包的每一區、每一塊、每一間都問過（沒開頭的線、每個任務點都開著的線，白天與晚上）。
// 2. 線不在問的地方就不算它的條件；給了 people 就不再排街上的人。
// 3. k.passives.keepAll：同一份狀態分好幾次問，同一個人的被動效果只算一次；狀態的內容整份換過就重新記；裡面再包 reuseAll（素材視圖）用的是同一份。
//    嚴格模式照樣每一次命中都重算比對，狀態被原地改了就丟錯。

import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Kernel as CoreKernel } from '../../src'
import { clone, gridPeople, isRecord, tagsAllowed, toMinutes } from '../../src/core'
import type { GameState, Kernel } from '../../src/core'
import { diveView } from '../../src/features/dive'
import { mediaView } from '../../src/features/media/view'
import { blockedFlags } from '../../src/features/quest/exclusive'
import { peekStore, questEntries, questEntry, readStore, storeChange } from '../../src/features/quest/model'
import type { QuestStore } from '../../src/features/quest/model'
import { availability, compiledNode, nodeList } from '../../src/features/quest/nodes'
import { startBlock } from '../../src/features/quest/start'
import { questMarkers, whereOf } from '../../src/features/quest/views'
import type { QuestPlace } from '../../src/features/quest/views'
import { arrive } from '../../src/features/world/arrive'
import type { Game } from '../../src/shell/game'
import { makeGame } from '../../src/testkit'
import { startFormal } from '../bench/world'

type Raw = Record<string, any>
afterEach(() => { vi.restoreAllMocks() })

// ===================================================================================================================
// (1) 標記：新舊兩種算法一樣
// ===================================================================================================================

/** 以前的算法（v0.1.8 P2 之前）只留「哪一條線、哪一點要標」：每一條線都先算條件，再看地點；人各問一次 npc_here。只管街區與設施（這次改的只有它們）。 */
function oldMarks(k: Kernel, state: GameState, place: QuestPlace): string[] {
  const out: string[] = []
  const here = (npc: string): boolean => k.conditions.test({ kind: 'npc_here', npc } as never, { state, stats: k.stats, timeRules: k.timeRules, actor: state.pc ?? '' })
  const isAt = (at: unknown): boolean => {
    const w = whereOf(k, at, state)
    if (!w || (w.kind !== 'block' && w.kind !== 'bridge') || place.block === undefined || place.block !== w.id) return false
    return w.facility === undefined || place.facility === undefined || place.facility === w.facility
  }
  const hasBoard = (block: string): boolean => Object.values((k.content.get<Raw & { id: string }>('block', block)?.facilities ?? {}) as Raw)
    .some((f: Raw) => (k.content.get<Raw & { id: string }>('facility_type', f.type) as Raw | undefined)?.board === true)
  for (const e of questEntries(k)) {
    const s = e.start as Raw
    if (!isRecord(s) || startBlock(k, state, e.id) !== null) continue
    let on = false
    if (s.kind === 'npc' && s.where !== undefined) on = isAt(s.where)
    else if (s.kind === 'npc') on = place.block !== undefined && place.facility === undefined && here(s.npc as string)
    else if (s.kind === 'block') on = isAt({ where: 'block', block: s.block, ...(typeof s.facility === 'string' ? { facility: s.facility } : {}) })
    else if (s.kind === 'board') on = place.block !== undefined && (typeof s.block === 'string' ? s.block === place.block : s.district === place.district && hasBoard(place.block))
    else if (s.kind === 'rogue') on = place.block !== undefined && place.rogue_doors?.includes(s.rogue as string) === true
    if (on) out.push(`${e.id}:開頭`)
  }
  for (const [id, a] of Object.entries(peekStore(state).active)) {
    const e = questEntry(k, id)
    if (!e || !tagsAllowed(state.rules, e.tags)) continue
    const blocked = blockedFlags(e, state)
    for (const n of nodeList(e)) {
      const c = compiledNode(k, n)
      if (a.nodes[c.id] !== 'open' || !availability(k, state, e, a, n, blocked).open) continue
      const at = c.raw.at as Raw | undefined
      if (at?.where === 'npc' ? place.block !== undefined && !state.party.includes(at.npc) && here(at.npc) : isAt(at)) out.push(`${id}:${c.id}`)
    }
  }
  return out.sort()
}
const marks = (list: ReturnType<typeof questMarkers>): string[] => list.map((m) => `${m.quest}:${m.node ?? '開頭'}`).sort()

/** 每一區、每一塊（帶與不帶流竄 AI 的門）、每一間。 */
function places(k: Kernel): QuestPlace[] {
  const doors = k.content.list('rogue_ai').map((x) => x.id)
  return [
    ...k.content.list('district').map((d) => ({ district: d.id })),
    ...k.content.list<Raw & { id: string }>('block').flatMap((b) => {
      const at = { block: b.id, district: b.district as string }
      return [at, { ...at, rogue_doors: doors }, ...Object.keys(b.facilities ?? {}).map((facility) => ({ ...at, facility }))]
    }),
  ]
}
/** 狀態整份換成照 fix 改過的（只換內容，不經提交：這裡只問唯讀的視圖）。 */
function put(g: Game, fix: (store: QuestStore, state: GameState) => void): void {
  const store = readStore(g.state)
  fix(store, g.state)
  g.state.ext.quest = (storeChange(store) as unknown as { value: unknown }).value
}

/** 走到一塊街上站著人、而且有人不在旁邊的街區；回傳那一塊與那幾個人。 */
function goOut(g: Game): { block: string; far: string[] } {
  for (const b of g.k.content.list('block')) {
    try { g.commit(arrive(g.k, g.state, b.id)) } catch { continue }
    const far = gridPeople(g.k, g.state).filter((p) => !p.near && g.k.content.get('npc', p.id)).map((p) => p.id)
    if (far.length > 1) return { block: b.id, far }
  }
  throw new Error('沒有一塊街上站著人')
}

describe('任務標記：先看地點再算條件（不變式 5077）', () => {
  it('正式內容包每一區、每一塊、每一間：和先算條件再看地點一樣；帶不帶 people 一樣', () => {
    const g = startFormal()
    const { k, state } = g
    const all = places(k)
    expect(all.length).toBeGreaterThan(200)
    let starts = 0
    let nodes = 0
    const check = (what: string): void => {
      const people = gridPeople(k, state)
      for (const p of all) {
        const want = oldMarks(k, state, p)
        const got = questMarkers(k, state, p)
        expect(marks(got), `${what} ${JSON.stringify(p)}`).toEqual(want)
        expect(questMarkers(k, state, p, { people }), `${what}（people）${JSON.stringify(p)}`).toEqual(got)
        for (const w of want) if (w.endsWith(':開頭')) starts++; else nodes++
      }
    }
    for (const hour of [3, 10, 20]) { state.time.hour = hour; check(`沒開頭 ${hour} 點`) }
    // 主角一開始在自己房間（沒有別人）：走到有人的街上再問一輪
    const crowd = goOut(g)
    check(`街上 ${crowd.block}`)
    // 每一條線都在進行、每一個任務點都開著：回報點那一半
    put(g, (store) => {
      for (const e of questEntries(k)) store.active[e.id] = { since: toMinutes(state.time), via: 'test', nodes: Object.fromEntries(nodeList(e).map((n) => [String(n.id), 'open'])), picks: {}, clocks: {}, picked: {} } as never
    })
    for (const hour of [10, 20]) { state.time.hour = hour; check(`全部開著 ${hour} 點`) }
    // 兩半都真的標到了東西，不是空的比空的
    expect(starts).toBeGreaterThan(20)
    expect(nodes).toBeGreaterThan(50)
  }, 120_000)
})

/** 正式內容包現在沒有的寫法也要對：「開頭只寫人」（任務點也在他身上；街上站著的每一個、加上不在這裡的 20 個）、整區的牆報、不寫店的街區、流竄 AI。 */
function lines(g: Game): Raw[] {
  const here = new Set(gridPeople(g.k, g.state).map((p) => p.id))
  const npcs = g.k.content.list('npc')
  const folk = [...npcs.filter((n) => here.has(n.id)), ...npcs.filter((n) => !here.has(n.id)).slice(0, 20)]
  const line = (id: string, start: Raw, at: Raw): Raw => ({ id, title: id, summary: '測試。', line: 'side', start, nodes: [{ id: 'n', title: '一步', at, kind: 'story', text: '到了。' }], endings: [{ id: 'end', title: '完' }] })
  const blocks = g.k.content.list<Raw & { id: string }>('block').filter((b) => Object.keys(b.facilities ?? {}).length > 1).slice(0, 12)
  return [
    ...folk.map((n) => line(`t_npc_${n.id}`, { kind: 'npc', npc: n.id }, { where: 'npc', npc: n.id })),
    ...g.k.content.list('district').map((d) => line(`t_board_${d.id}`, { kind: 'board', district: d.id, text: '找人。' }, { where: 'block', block: blocks[0]!.id })),
    ...blocks.map((b) => line(`t_block_${b.id}`, { kind: 'block', block: b.id }, { where: 'block', block: b.id, facility: Object.keys(b.facilities as Raw)[0] })),
    ...g.k.content.list('rogue_ai').map((r) => line(`t_rogue_${r.id}`, { kind: 'rogue', rogue: r.id }, { where: 'block', block: blocks[1]!.id })),
  ]
}

describe('任務標記：每一種開頭與任務點的寫法（不變式 5078）', () => {
  it('開頭只寫人、整區的牆報、整塊街區、流竄 AI：新舊一樣；人站得遠也標、不在這裡不標', () => {
    const g = startFormal()
    const { k, state } = g
    state.time.hour = 20
    goOut(g)
    const extra = lines(g)
    const list = k.content.list.bind(k.content)
    const get = k.content.get.bind(k.content)
    // 只換這一局自己的內容（不用 vi.spyOn：它會記下每一次呼叫，這裡會問幾百萬次）
    Object.assign(k.content, {
      list: (kind: string) => (kind === 'quest' ? [...list(kind), ...extra] : list(kind)),
      get: (kind: string, id: string) => (kind === 'quest' ? extra.find((x) => x.id === id) : undefined) ?? get(kind, id),
    })
    const all = places(k)
    const here = all.filter((p) => p.block === state.location.block)
    const other = all.filter((p) => p.block !== state.location.block)
    const asked = [...here, ...other.filter((_, i) => i % 25 === 0), ...all.filter((p) => p.facility === undefined && p.block === undefined)]
    const seen = { far: 0, away: 0, board: 0, rogue: 0, block: 0, node: 0 }
    for (const open of [false, true]) {
      if (open) put(g, (store) => { for (const e of extra) store.active[e.id as string] = { since: 0, via: 'test', nodes: { n: 'open' }, picks: {}, clocks: {}, picked: {} } as never })
      for (const hour of [10, 20]) {
        state.time.hour = hour
        const people = gridPeople(k, state)
        const at = new Map(people.map((p) => [p.id, p]))
        for (const p of asked) {
          const want = oldMarks(k, state, p)
          const got = questMarkers(k, state, p)
          expect(marks(got), `${hour} 點 ${JSON.stringify(p)}`).toEqual(want)
          expect(questMarkers(k, state, p, { people })).toEqual(got)
          for (const w of want) {
            const npc = w.startsWith('t_npc_') ? w.slice(6).split(':')[0]! : null
            if (npc && at.get(npc)?.near === false) seen.far++
            if (npc && !at.has(npc)) seen.away++
            if (w.startsWith('t_board_')) seen.board++
            if (w.startsWith('t_rogue_')) seen.rogue++
            if (w.startsWith('t_block_') && w.endsWith(':開頭')) seen.block++
            if (w.startsWith('t_') && !w.endsWith(':開頭')) seen.node++
          }
        }
      }
    }
    expect(seen.away).toBe(0)
    for (const what of ['far', 'board', 'rogue', 'block', 'node'] as const) expect(seen[what], what).toBeGreaterThan(0)
  }, 120_000)
})

// ===================================================================================================================
// (2) 少問了什麼
// ===================================================================================================================

describe('任務標記：不在這裡的線不算條件，站著誰不重排（不變式 5079）', () => {
  it('問一間沒有任務的店：寫了別的地點的線一條都不算；給了 people 就不再問街上有誰', () => {
    const g = startFormal()
    const { k, state } = g
    const at = (x: Raw | null | undefined): Raw | null => (isRecord(x) && x.where === 'block' ? x as Raw : null)
    const placed = questEntries(k).filter((e) => { const s = e.start as Raw; return s?.kind === 'block' || (s?.kind === 'npc' && at(s.where)) })
    expect(placed.length).toBeGreaterThan(3)
    const used = new Set(placed.map((e) => { const s = e.start as Raw; return s.kind === 'block' ? s.block : s.where.block }))
    const block = k.content.list<Raw & { id: string }>('block').find((b) => !used.has(b.id) && Object.keys(b.facilities ?? {}).length > 0)!
    const test = vi.spyOn(k.conditions, 'test')
    questMarkers(k, state, { block: block.id, district: block.district as string, facility: Object.keys(block.facilities as Raw)[0]! })
    expect(test.mock.calls.length).toBe(0)
    test.mockRestore()

    const here = state.location.block!
    const people = gridPeople(k, state)
    const asked = vi.spyOn(k.grid, 'peopleProviders')
    questMarkers(k, state, { block: here }, { people })
    expect(asked.mock.calls.length).toBe(0)
  })
})

// ===================================================================================================================
// (3) keepAll
// ===================================================================================================================

/** 正式世界、隊上兩個人；strict 是嚴格模式。 */
function crew(strict = false): { g: Game; k: CoreKernel; s: GameState } {
  const g = startFormal()
  const s = g.state
  s.actors.b = { ...clone(s.actors[s.pc!]!), id: 'b' }
  s.party.push('b')
  ;(g.k as { strict: boolean }).strict = strict
  return { g, k: g.k, s }
}
const team = (k: CoreKernel, s: GameState): unknown => s.party.map((id) => ['max_hp', 'load_cap'].map((stat) => k.stats.stat(s, id, stat)))
const computes = (k: CoreKernel) => vi.spyOn(k.passives as unknown as { compute: (...a: unknown[]) => unknown }, 'compute')
/** 沒有人正在算的時候問的（深度 0）：真的從頭算了幾次、替誰算 */
const fresh = (spy: ReturnType<typeof computes>): string[] => spy.mock.calls.filter((c) => c[2] === 0).map((c) => c[1] as string)

describe('k.passives.keepAll：分好幾次問，同一個人只算一次（不變式 5080）', () => {
  it('小隊、素材、潛入三個視圖分三次問：結果和各自算一樣，每個人只從頭算一次', () => {
    const { k, s } = crew()
    const plain = [team(k, s), mediaView(k, s), diveView(k, s)]
    const once = k.passives.keepAll(s)
    const spy = computes(k)
    expect([once(() => team(k, s)), once(() => mediaView(k, s)), once(() => diveView(k, s))]).toEqual(plain)
    const got = fresh(spy)
    expect(got.length).toBeGreaterThan(0)
    expect(got.length).toBe(new Set(got).size)
  })

  it('狀態的內容換過（提交了一份報告）：從頭記，回的是新的', () => {
    const { g, k, s } = crew()
    const once = k.passives.keepAll(s)
    const was = once(() => k.passives.of(s, 'b').length)
    k.passives.register('test_p2', 'perk', (state) => (state.flags['p2.on'] ? [{ stat: 'carry_cap', amount: 5 }] : []))
    g.commit({ kind: 'action', action: 'test.act', location: {}, party: [], timeline: [], changes: [{ op: 'flag', key: 'p2.on', value: 1 }], outcome: { result: 'ok', summary: '換了。' } })
    expect(once(() => k.passives.of(s, 'b').length)).toBe(was + 1)
  })

  it('外層開著隔離、開著單一個人的 reuse、別的狀態時，裡面的 reuseAll 各開各的', () => {
    const { k, s } = crew()
    const spy = computes(k)
    const twice = (): void => { k.passives.reuseAll(s, () => { k.passives.of(s, 'b'); k.passives.of(s, 'b') }) }
    const count = (f: () => void): number => { spy.mockClear(); f(); return fresh(spy).filter((id) => id === 'b').length }
    expect(count(() => k.passives.reuseAll(s, () => { twice(); twice() }))).toBe(1)
    expect(count(() => k.passives.reuseAll(s, () => { k.passives.of(s, 'b'); k.passives.isolate(() => { twice(); twice() }) }))).toBe(3)
    expect(count(() => k.passives.reuse(s, s.pc!, () => { twice(); twice() }))).toBe(2)
    expect(count(() => k.passives.reuseAll(clone(s), () => { twice(); twice() }))).toBe(2)
  })

  it('嚴格模式：三個視圖分次問不丟錯、結果一樣；狀態被原地改了，下一次命中丟錯（包在裡面的 reuseAll 也是）', () => {
    const { k, s } = crew(true)
    k.passives.register('test_p2', 'perk', (state) => (state.flags['p2.on'] ? [{ stat: 'carry_cap', amount: 5 }] : []))
    const once = k.passives.keepAll(s)
    const plain = [team(k, s), mediaView(k, s), diveView(k, s)]
    expect([once(() => team(k, s)), once(() => mediaView(k, s)), once(() => diveView(k, s))]).toEqual(plain)
    s.flags['p2.on'] = 1
    expect(() => once(() => k.passives.of(s, 'b'))).toThrow(/重算的不一樣/)
    expect(() => once(() => k.passives.reuseAll(s, () => k.passives.of(s, 'b')))).toThrow(/重算的不一樣/)
  })

  it('最小的一局（沒有這些功能）也能用；丟錯時層會收掉', () => {
    const { game } = makeGame()
    const once = game.k.passives.keepAll(game.state)
    expect(once(() => 3)).toBe(3)
    expect(() => once(() => { throw new Error('x') })).toThrow('x')
    expect((game.k.passives as unknown as { reuses: unknown[] }).reuses).toEqual([])
  })
})
