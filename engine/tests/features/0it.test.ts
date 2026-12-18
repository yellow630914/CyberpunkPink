// 0it：夜后「牆薄一點」沉溺到 100 時保底送一次（使用者 2026-12-16）。不變式（待編號）寫在 dev/work/0it.md。
// 通用欄位 guarantee_once（EVENTS 2.1）：條件第一次全部成立的那個觸發點一定放行，只保一次，之後照原本的機率與 repeat_days。
// 上半：導演的規則（測試自帶的最小假資料）；下半：正式包的「牆薄一點」（requires：夜后的門開著、沉溺 100 以上；每天 daily）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { ContentPack, Feature, ReportDraft, ReportTrigger } from '../../src'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, directorFeature, directorOf, eventView } from '../../src/features/director'
import { eventProblems } from '../../src/features/director/model'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })
type Fx = Record<string, unknown>
type Rec = Record<string, any>

// ---- 一、導演的規則 ----

const STUB_EXT = 'event_stub'
const eventStub: Feature = {
  id: 'event_stub',
  install(k) {
    k.activity.define({
      kind: 'event', owner: 'event_stub', order: 30,
      active: (s) => (s.ext[STUB_EXT] ? { id: 'ev1', label: '事件視窗' } : null),
      allow: ['commit:event.', 'commit:test.'],
      reason: () => '先回應事件。',
      start(_k, state, setup, origin) {
        return [{ kind: 'event', action: 'event.start', location: { ...state.location }, party: [], timeline: [], changes: [{ op: 'ext', key: STUB_EXT, value: { setup, origin } }], outcome: { result: 'open', summary: '事件視窗開了。' } }]
      },
    })
  },
}
const draftOf = (action: string, changes: ReportDraft['changes'], extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'action', action, location: { district: 'test', block: 'empty_room' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: action }, ...extra,
})

/** daily 的機率 0（範圍的隨機抽永遠擲不中）：放行的只可能是保底 */
const NEVER: Fx = { id: 'lure_like', triggers: { daily: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }
const GUARANTEED: Fx = { id: 'ev_door', scope: 'lure_like', triggers: ['daily'], guarantee_once: true, repeat_days: 14, weight: 1, requires: { kind: 'flag', key: 'door_open' } }

function make(scope: Fx = NEVER, event: Fx = GUARANTEED, contentOff: string[] = []) {
  return makeGame({
    features: [directorFeature, eventStub],
    content: [{ id: 'g_once', content: { event_scope: [scope], event: [event] } as unknown as ContentPack['content'] }],
    seed: 11, patch: { time: { day: 3, hour: 21, minute: 0 }, rules: { contentOff } as never },
  }).game
}
type G = ReturnType<typeof make>
const daily = (g: G): void => void g.commit(draftOf('test.daily', [{ op: 'time', minutes: 5 }], { triggers: [{ point: 'daily' } as ReportTrigger] }))
const opened = (g: G): string | null => ((g.state.ext[STUB_EXT] as { setup: { event: string } } | undefined)?.setup.event ?? null)
const closeWindow = (g: G) => g.commit(draftOf('event.close', [{ op: 'ext', key: STUB_EXT, value: null }]), { turn: false })
const setFlag = (g: G, on: boolean) => g.commit(draftOf('test.flag', [{ op: 'flag', key: 'door_open', value: on } as never]), { turn: false })
const nextDay = (g: G, n = 1): void => { g.state.time.day += n }

describe('0it 導演：guarantee_once', () => {
  it('條件成立的第一個 daily 一定送出（範圍的機率是 0，不靠隨機）', () => {
    const g = make()
    setFlag(g, true)
    daily(g)
    expect(opened(g)).toBe('ev_door')
    expect(directorOf(g.state).guaranteed).toEqual(['ev_door'])
    expect(directorOf(g.state).seen.ev_door).toBe(g.state.time.day)
  })

  it('條件沒成立不送、也不記；等條件成立的那一次才送', () => {
    const g = make()
    for (let i = 0; i < 5; i++) { daily(g); nextDay(g) }
    expect(opened(g)).toBeNull()
    expect(directorOf(g.state).guaranteed ?? []).toEqual([])
    setFlag(g, true)
    daily(g)
    expect(opened(g)).toBe('ev_door')
  })

  it('只保底一次：送過之後，條件照樣成立、過了 repeat_days 也不再送（機率 0）', () => {
    const g = make(NEVER, { ...GUARANTEED, repeat_days: 0 })
    setFlag(g, true)
    daily(g)
    expect(opened(g)).toBe('ev_door')
    closeWindow(g)
    for (let i = 0; i < 40; i++) { nextDay(g); daily(g); expect(opened(g), `第 ${i + 1} 天`).toBeNull() }
    expect(directorOf(g.state).guaranteed).toEqual(['ev_door'])
  })

  it('保底之後照原本的機率與 repeat_days：機率 1 的範圍，間隔內不再來、過了間隔又來，guaranteed 不變', () => {
    const g = make({ ...NEVER, triggers: { daily: 1 } })
    setFlag(g, true)
    daily(g)
    expect(opened(g)).toBe('ev_door')
    closeWindow(g)
    nextDay(g, 3)
    daily(g)
    expect(opened(g), '14 天內不重複').toBeNull()
    nextDay(g, 12)
    daily(g)
    expect(opened(g), '過了 14 天照機率再來').toBe('ev_door')
    expect(directorOf(g.state).guaranteed).toEqual(['ev_door'])
  })

  it('別的事件視窗開著時延後：沒放行就還沒記保底，延後的那一件放行時才記（不重複排隊）', () => {
    const g = make()
    setFlag(g, true)
    g.commit(draftOf('test.busy', [{ op: 'ext', key: STUB_EXT, value: { setup: { event: 'other' } } }]), { turn: false })
    daily(g)
    expect(directorOf(g.state).guaranteed ?? []).toEqual([])
    expect(directorOf(g.state).deferred.map((q) => q.event)).toEqual(['ev_door'])
    closeWindow(g)
    daily(g)
    expect(opened(g)).toBe('ev_door')
    expect(directorOf(g.state).guaranteed).toEqual(['ev_door'])
    expect(directorOf(g.state).deferred).toEqual([])
  })

  it('被玩家的題材篩選關掉的不送、也不記（不另加審核；照現有篩選規則）', () => {
    const g = make(NEVER, { ...GUARANTEED, tags: ['服從'] }, ['服從'])
    setFlag(g, true)
    daily(g)
    expect(opened(g)).toBeNull()
    expect(directorOf(g.state).guaranteed ?? []).toEqual([])
    // 玩家把題材打開：條件成立的下一個 daily 才送
    g.state.rules.contentOff = []
    nextDay(g)
    daily(g)
    expect(opened(g)).toBe('ev_door')
  })

  it('沒寫 guarantee_once 的事件照舊：機率 0 的範圍不會送', () => {
    const g = make(NEVER, { ...GUARANTEED, guarantee_once: undefined })
    setFlag(g, true)
    daily(g)
    expect(opened(g)).toBeNull()
  })

  it('格式：guarantee_once 要是布林；不能和 chain_only 同寫', () => {
    const g = make()
    const bad = (e: Fx): string[] => eventProblems(g.k, e)
    expect(bad({ ...GUARANTEED, guarantee_once: 'yes' }).join()).toContain('guarantee_once 要是 true 或 false')
    expect(bad({ ...GUARANTEED, chain_only: true }).join()).toContain('不能同時寫')
    expect(bad(GUARANTEED)).toEqual([])
  })
})

// ---- 二、正式包的「牆薄一點」 ----

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}
function formalGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}
const EV = 'wa_mm_queen_thin'
const setSink = (g: Game, n: number): void => { g.state.actors[g.state.pc!]!.sink = n }
const fireDaily = (g: Game): void => void g.commit({ kind: 'system', action: 'test.daily', location: { ...g.state.location }, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: 'daily' }, triggers: [{ point: 'daily' }] } as never)
const sent = (g: Game): boolean => directorOf(g.state).seen[EV] !== undefined

describe('0it 正式包：夜后「牆薄一點」', () => {
  it('資料：寫 guarantee_once，其餘不變（daily、夜后的門開著且沉溺 100 以上、權重 3、14 天）', () => {
    const e = FORMAL.content.event!.find((x) => x.id === EV)!
    expect(e.guarantee_once).toBe(true)
    expect(e.triggers).toEqual(['daily'])
    expect(e.weight).toBe(3)
    expect(e.repeat_days).toBe(14)
    expect(e.requires).toEqual([{ kind: 'lure_open', ai: 'ai_endless' }, { kind: 'track', track: 'sink', min: 100 }])
    // 整個正式包寫保底的事件：夜后這一件，加 0ju-A 之後的新年參拜（ev_st_sakura_new_year_prayer：第一次進櫻町神社一定出；EVENTS_CITY）。
    // 舊測試寫「只有這一件」，0ju-A 加了第二件、沒有跟著改（過時）。再加新的保底事件時要來這裡登記
    expect(FORMAL.content.event!.filter((x) => x.guarantee_once).map((x) => x.id).sort()).toEqual([EV, 'ev_st_sakura_new_year_prayer'].sort())
  })

  it('沉溺 100 以上、夜后的門開著：第一個 daily 一定送出，並記下保底', () => {
    const g = formalGame(5)
    setSink(g, 100)
    fireDaily(g)
    expect(sent(g)).toBe(true)
    expect(directorOf(g.state).guaranteed).toEqual([EV])
    expect(eventView(g.k, g.state)?.event, '開的就是這一件').toBe(EV)
  })

  it('沉溺不到 100：不送、不記', () => {
    const g = formalGame(5)
    setSink(g, 99)
    for (let i = 0; i < 3; i++) { fireDaily(g); g.state.time.day += 1 }
    expect(sent(g)).toBe(false)
    expect(directorOf(g.state).guaranteed ?? []).toEqual([])
  })

  it('夜后的門沒開（題材篩選 ai:夜后 關掉）：沉溺 100 也不送、不記；打開之後才送', () => {
    const g = formalGame(5)
    setSink(g, 100)
    g.state.rules.contentOff = ['ai:夜后']
    for (let i = 0; i < 3; i++) { fireDaily(g); g.state.time.day += 1 }
    expect(sent(g)).toBe(false)
    expect(directorOf(g.state).guaranteed ?? []).toEqual([])
    g.state.rules.contentOff = []
    fireDaily(g)
    expect(sent(g)).toBe(true)
  })
})
