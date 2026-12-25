// 0jr-A：牆報板的「看牆報」入口與線索事件開不起來時的回饋（dev/待修清單.md 0jr 列，引擎部分）。
// 不變式 3685：牆報板上沒有任務貼文時，只要有城市公告（預告中、進行中的大事）或線索貼文（這一區這一批公開、還沒讀的線索），「看牆報」就不灰掉；三樣都沒有才灰掉。
// 不變式 3686：線索事件現在開不起來（when、where、requires 不合）時，走到線索那一格回一句「這裡現在沒什麼動靜，換個時間再來。」，不記 done、線索留著（和 3680 並存）。
// quest 不 import cityevent、leads：經由掛點 quest.board_more 問（城市大事與線索功能回答）。
// 前兩條讀正式包（packGame）；第三條用最小的假資料（照 0cs-2-leads.test.ts 的 2b）。

import { describe, expect, it, vi } from 'vitest'
import type { Change, ContentPack, Effect, GameState, MarkerDef } from '../../src'
import { addMinutes, weekNumberOf } from '../../src'
import type { Game } from '../../src/shell/game'
import { cityEventsView } from '../../src/features/cityevent'
import { openEventOf } from '../../src/features/director'
import { leadBoard, leadMarkers, poolOf, readLeads } from '../../src/features/leads'
import { BOARD_USE, boardPosts } from '../../src/features/quest'
import { CITY_PC, makeWorldGame, passTime, standAt, walkTo } from '../../src/testkit'
import { applyEffects, pass, packGame } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

const EMPTY_NOTE = '牆報板上現在沒有新的貼文。'

// ---- 正式包：入口 ----

const boardAt = (g: Game, district: string, block: string, facility: string): { st: GameState; entry: () => { block: string | null } | undefined } => {
  const st = { ...g.state, location: { ...g.state.location, district, block, facility } } as GameState
  const marker: MarkerDef = { id: facility, at: [0, 0], mark: 'F', name: '牆報板' }
  const entry = () => g.k.grid.listUses({ k: g.k, state: st, map: { kind: 'block' }, at: { x: 0, y: 0 }, step: 0, last: true } as never, marker).find((u) => u.id === BOARD_USE)
  return { st, entry }
}

describe('0jr-A 1. 看牆報：城市公告、線索貼文也算貼文', () => {
  it('新年參拜預告中、沒有任務貼文、沒有線索貼文：入口打得開；沒有預告時照舊灰掉寫沒有新的貼文', () => {
    const g = packGame(3)
    const { st, entry } = boardAt(g, 'inner_sea', 'b_avenue_port', 'F1')
    expect(boardPosts(g.k, st, { district: 'inner_sea', block: 'b_avenue_port' })).toEqual([])
    expect(leadBoard(g.k, st, { district: 'inner_sea' })).toEqual([])
    expect(cityEventsView(g.k, g.state)).toEqual([])
    expect(entry()!.block).toBe(EMPTY_NOTE)

    applyEffects(g, [{ kind: 'city_event', id: 'new_year' } as Effect])
    expect(cityEventsView(g.k, g.state).map((e) => [e.id, e.phase])).toEqual([['new_year', 'soon']])
    const after = boardAt(g, 'inner_sea', 'b_avenue_port', 'F1')
    expect(boardPosts(g.k, after.st, { district: 'inner_sea', block: 'b_avenue_port' })).toEqual([])
    expect(after.entry()!.block).toBeNull()
  })

  it('只有線索貼文（沒有任務貼文、沒有大事）：入口打得開；線索都讀完之後又灰掉', () => {
    const g = packGame(3)
    expect(cityEventsView(g.k, g.state)).toEqual([])
    const place = { district: 'hive', block: 'b_hive_atrium' }
    let { st, entry } = boardAt(g, 'hive', 'b_hive_atrium', 'F7')
    for (let i = 0; i < 8 && leadBoard(g.k, st, { district: 'hive' }).length === 0; i++) {
      pass(g, 7 * 1440)
      ;({ st, entry } = boardAt(g, 'hive', 'b_hive_atrium', 'F7'))
    }
    expect(cityEventsView(g.k, g.state)).toEqual([])
    expect(boardPosts(g.k, st, place)).toEqual([])
    const posts = leadBoard(g.k, st, { district: 'hive' })
    expect(posts.length).toBeGreaterThan(0)
    expect(entry()!.block).toBeNull()

    // 全部讀過（得知）之後板上沒有貼文，回到灰掉
    applyEffects(g, posts.map((p) => ({ kind: 'clue', lead: p.id }) as Effect))
    ;({ st, entry } = boardAt(g, 'hive', 'b_hive_atrium', 'F7'))
    expect(leadBoard(g.k, st, { district: 'hive' })).toEqual([])
    expect(entry()!.block).toBe(EMPTY_NOTE)
  })
})

// ---- 最小假資料：線索事件開不起來 ----

const AT = { district: 'tw_hive', block: 'tw_market' }
const NIGHT = ['prime', 'late']
const EVENT = { id: 'ev_jr_night', scope: 'street', triggers: ['lead'], category: 'opportunity', when: { time: NIGHT }, text: '巷子裡有個不該在這裡的人。', options: [{ id: 'ok', text: '上前。', outcomes: { any: [{ kind: 'flag', key: 'jr_met', value: true }] } }] }
const LEAD = { id: 'l_jr_ev', hint: '夜裡巷子有人。', kind: 'event', event: 'ev_jr_night', random: true, where: AT, source: 'board' }
const RULE = { id: 'default', cells: 6, empty_pct: 30, board_pct: 40, fixer_price: 50, ask_per_day: 1, informant_pct: 100, bridge_pct: 100, expire_note: false }
const SCOPE = { id: 'street', triggers: { walk: 1, enter_block: 1, enter_bridge: 1, lead: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }
const pack = { id: 'jr_leads', content: { lead: [LEAD], lead_rule: [RULE], event: [EVENT], event_scope: [SCOPE] } } as unknown as ContentPack

describe('0jr-A 2. 線索事件現在開不起來：回一句話，不記 done，線索留著', () => {
  it('時段不合：走到那一格有「這裡現在沒什麼動靜，換個時間再來。」、事件沒開、done 沒記、標記還在；時段對了走過去才開', () => {
    const g = makeWorldGame({ seed: 7, content: [pack], pc: CITY_PC, patch: { money: { cred: 500, cash: 300 } } }).game
    const week = (): number => weekNumberOf(g.state.time)
    const inNight = (): boolean => g.k.conditions.test({ kind: 'time', segment: NIGHT } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as never)
    const toTime = (want: boolean): void => {
      for (let i = 0; i < 48 && inNight() !== want; i++) passTime(g, 60)
      expect(inNight()).toBe(want)
    }
    // 找到池裡有這一條的那一週
    for (let i = 0; i < 40 && !poolOf(g.k, g.state, 'tw_hive', week()).some((c) => c.lead === LEAD.id); i++) passTime(g, 1440)
    const cell = poolOf(g.k, g.state, 'tw_hive', week()).find((c) => c.lead === LEAD.id)!
    expect(cell).toBeDefined()
    g.commit({ kind: 'system', action: 'event.test', location: {}, party: [], timeline: [], changes: g.k.effects.resolve([{ kind: 'clue', lead: LEAD.id } as Effect], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never).changes as Change[], outcome: { result: 'ok', summary: '測試用的提交。' } } as never)

    toTime(false)
    standAt(g, 'tw_market', 'E1')
    const reports = walkTo(g, cell.place!.cell)
    const said = reports.map((r) => `${r.outcome.summary}${r.narration?.results?.join('') ?? ''}${r.timeline.map((b) => b.text).join('')}`).join('')
    expect(said).toContain('這裡現在沒什麼動靜，換個時間再來。')
    expect(openEventOf(g.state)).toBeFalsy()
    expect(readLeads(g.state).done[LEAD.id]).toBeUndefined()
    expect(leadMarkers(g.k, g.state, 'tw_market').map((m) => m.lead)).toContain(LEAD.id)

    toTime(true)
    standAt(g, 'tw_market', 'E1')
    const ok = walkTo(g, cell.place!.cell)
    expect(openEventOf(g.state)?.event).toBe('ev_jr_night')
    expect(readLeads(g.state).done[LEAD.id]).toBeDefined()
    expect(ok.map((r) => `${r.outcome.summary}${r.narration?.results?.join('') ?? ''}${r.timeline.map((b) => b.text).join('')}`).join('')).not.toContain('換個時間再來')
  })

  // v0.1.6 S4（C 二 2「握手請求」）：開不開得起來照走到的時間算，不是出發的時間；以前記了 done、事件卻開不出來
  it('出發時還在時段裡、走到時過了時段：回「換個時間再來」，不記 done，線索留著', () => {
    const g = makeWorldGame({ seed: 7, content: [pack], pc: CITY_PC, patch: { money: { cred: 500, cash: 300 } } }).game
    const nightAt = (plus: number): boolean => g.k.conditions.test({ kind: 'time', segment: NIGHT } as never, { state: { ...g.state, time: addMinutes(g.state.time, plus) }, stats: g.k.stats, timeRules: g.k.timeRules } as never)
    for (let i = 0; i < 40 && !poolOf(g.k, g.state, 'tw_hive', weekNumberOf(g.state.time)).some((c) => c.lead === LEAD.id); i++) passTime(g, 1440)
    const cell = poolOf(g.k, g.state, 'tw_hive', weekNumberOf(g.state.time)).find((c) => c.lead === LEAD.id)!
    for (let i = 0; i < 48 && !nightAt(0); i++) passTime(g, 60)
    for (let i = 0; i < 24 && nightAt(60); i++) passTime(g, 60)
    for (let i = 0; i < 60 && nightAt(1); i++) passTime(g, 1)
    expect([nightAt(0), nightAt(1)]).toEqual([true, false])
    standAt(g, 'tw_market', 'E1')
    const said = walkTo(g, cell.place!.cell).map((r) => `${r.outcome.summary}${r.narration?.results?.join('') ?? ''}${r.timeline.map((b) => b.text).join('')}`).join('')
    expect(said).toContain('這裡現在沒什麼動靜，換個時間再來。')
    expect(openEventOf(g.state)).toBeFalsy()
    expect(readLeads(g.state).done[LEAD.id]).toBeUndefined()
  })
})
