// 驗收測試：dev/work/0cu-launch-director.md（待修 S5；dev/adr/0094）。不變式 2902。
//
// launch 開出來的報告（活動開始的那一份，例：渡口的 colony.enter）帶的觸發點要進導演，和根報告的觸發點照同一套：
// - 報告帶的 launch（commit、任務鏈的套用、開局的 setup、走地圖）：turn.end 跑完、launch 開完之後，開出來的報告交給核心的掛點 turn.launched，
//   導演照它們的觸發點走一次（回合的記號是根報告，和 turn.end 那一次共用每回合的上限）。
// - Game.launch：沒有根報告，開出來的第一份當回合的記號；一樣交給 turn.launched（turn.end 照舊不跑）。
// - commit 的 turn: false（不是一個回合：戰鬥裡的每一步）：照舊不進導演。
// - 開出來的報告沒有觸發點：導演什麼都不做（排著的事不會因為開了一段活動就放出來），和改之前一樣。
//
// 組一用最小假資料（替身活動 room、hall、quiet，替身事件視窗）；組二用正式包重現 S5（launch 渡口，觸發點 colony 進不了導演）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, Report, ReportDraft } from '../../src'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, directorFeature, directorOf, eventView, openEventOf } from '../../src/features/director'
import { makeGame } from '../../src/testkit'
import { leaveHome } from '../helpers/leaveHome'

// ---- 組一：最小假資料 ----

/** 替身事件視窗（和 M2-director 的一樣）：開著的時候不放行 event.start。 */
const STUB_EXT = 'event_stub'
const eventStub: Feature = {
  id: 'event_stub',
  install(k) {
    k.activity.define({
      kind: 'event', owner: 'event_stub', order: 30,
      active: (s) => (s.ext[STUB_EXT] ? { id: 'ev1', label: '事件視窗' } : null),
      allow: ['commit:event.', 'commit:test.'],
      reason: () => '先回應事件。',
      start: (_k, state, setup, origin) => [{ kind: 'event', action: 'event.start', location: { ...state.location }, party: [], timeline: [], changes: [{ op: 'ext', key: STUB_EXT, value: { setup, origin } }], outcome: { result: 'open', summary: '事件視窗開了。' } }],
    })
  },
}

/**
 * 替身活動：開始的那一份報告（<kind>.enter）帶觸發點 point（沒給就不帶），像渡口的 colony.enter。
 * permits 是 true 時放行導演開事件（渡口、群落那樣）；false 的進行中導演的擋住型事件延後。
 */
const placeStub = (kind: string, o: { permits: boolean; point?: string; again?: boolean }): Feature => ({
  id: `${kind}_stub`,
  install(k) {
    k.activity.define({
      kind, owner: `${kind}_stub`, order: 50,
      active: (s) => (s.ext[kind] ? { id: `${kind}1`, label: kind } : null),
      // quiet.start 都放行：掛點的形狀那一組在 room 裡接著開 quiet
      allow: ['commit:test.', `commit:${kind}.`, 'quiet.start', ...(o.again ? [`${kind}.start`] : []), ...(o.permits ? ['event.start', 'commit:event.'] : [])],
      reason: () => `在 ${kind} 裡。`,
      start: (_k, state, setup) => [{
        kind: 'system', action: `${kind}.enter`, location: { ...state.location }, party: [], timeline: [],
        changes: [{ op: 'ext', key: kind, value: { setup: setup ?? null } }], outcome: { result: 'entered', summary: `進到 ${kind}。` },
        ...(o.point ? { triggers: [{ point: o.point, where: { place: kind } }] } : {}),
      }],
    })
  },
})
const room = placeStub('room', { permits: true, point: 'enter_room' })
const hall = placeStub('hall', { permits: false, point: 'enter_hall' })
const quiet = placeStub('quiet', { permits: true })

const scope = (id: string, triggers: Record<string, number>, o: Record<string, unknown> = {}) => ({ id, triggers, cooldown_hours: 0, repeat_days: 0, lost: 'defer', ...o })
const CONTENT = {
  event_scope: [scope('inner', { enter_room: 1, enter_hall: 1 }), scope('street', { enter_block: 1 }), scope('whisper', { enter_room: 1 })],
  event: [
    { id: 'ev_inner', scope: 'inner', triggers: ['enter_room', 'enter_hall'] },
    { id: 'ev_street', scope: 'street', triggers: ['enter_block'] },
    { id: 'nt_whisper', scope: 'whisper', triggers: ['enter_room'], blocking: false, text: '耳邊有人說話。' },
  ],
}
const pack: ContentPack = { id: 'cu_test', content: CONTENT as ContentPack['content'] }
const START = { day: 3, hour: 10, minute: 0 }

const make = (extra: Feature[] = [], o: { director?: boolean } = {}) =>
  makeGame({ features: [...(o.director === false ? [] : [directorFeature, eventStub]), room, hall, quiet, ...extra], content: o.director === false ? [] : [pack], patch: { time: START } }).game
type G = ReturnType<typeof make>

const draftOf = (action: string, changes: ReportDraft['changes'], extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'action', action, location: { district: 'test', block: 'empty_room' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: action }, ...extra,
})
const opened = (g: G): string | null => ((g.state.ext[STUB_EXT] as { setup: { event: string } } | undefined)?.setup.event ?? null)
const actions = (rs: Report[]): string[] => rs.map((r) => r.action ?? '')
const deferred = (g: G): string[] => directorOf(g.state).deferred.map((q) => q.event).sort()

describe('組一：開出來的報告的觸發點進導演（最小假資料）', () => {
  it('Game.launch：開始的那一份帶的觸發點進導演——通知放出來、擋住型的事件視窗開起來（origin 帶範圍與觸發點）；整件事一步回退', () => {
    const g = make()
    const steps = g.undo.size
    const rs = g.launch('room', { door: 1 })
    expect(actions(rs)).toEqual(['room.enter', 'event.notice', 'event.start'])
    expect(opened(g)).toBe('ev_inner')
    expect(g.state.ext[STUB_EXT]).toMatchObject({ origin: { by: 'director', ext: { scope: 'inner', trigger: 'enter_room' } } })
    expect(directorOf(g.state).turn).toMatchObject({ key: rs[0]!.id, blocking: 1, notices: 1 })
    expect(g.undo.size).toBe(steps + 1)
  })

  it('報告帶的 launch（commit）：根報告的回合（turn.end）之後，開出來的那一份帶的觸發點也進導演', () => {
    const g = make()
    const rs = g.commit(draftOf('test.go', [{ op: 'time', minutes: 5 }], { launch: [{ kind: 'room', setup: {} }] }))
    expect(actions(rs)).toEqual(['test.go', 'room.enter', 'event.notice', 'event.start'])
    expect(opened(g)).toBe('ev_inner')
    // 回合的記號是根報告：和 turn.end 那一次同一個回合
    expect(directorOf(g.state).turn).toMatchObject({ key: rs[0]!.id, blocking: 1, notices: 1 })
  })

  it('根報告與開出來的那一份都帶觸發點：同一個回合，擋住型的只放一件（根報告的那件因為有 launch 先延後、開完之後先放延後的），另一件延後', () => {
    const g = make()
    const rs = g.commit(draftOf('test.go', [{ op: 'time', minutes: 5 }], { triggers: [{ point: 'enter_block' }], launch: [{ kind: 'room', setup: {} }] }))
    expect(directorOf(g.state).turn).toMatchObject({ key: rs[0]!.id, blocking: 1 })
    expect(opened(g)).toBe('ev_street')
    expect(deferred(g)).toEqual(['ev_inner'])
    expect(actions(rs).filter((a) => a === 'event.start')).toHaveLength(1)
  })

  it('開出來的活動不放行導演開事件：擋住型的延後（和根報告的回合裡有活動進行中一樣），不開事件視窗', () => {
    const g = make()
    g.launch('hall', {})
    expect(opened(g)).toBeNull()
    expect(deferred(g)).toEqual(['ev_inner'])
  })

  it('commit 的 turn: false（不是一個回合）：開出來的那一份的觸發點照舊不進導演', () => {
    const g = make()
    const rs = g.commit(draftOf('test.go', [], { launch: [{ kind: 'room', setup: {} }] }), { turn: false })
    expect(actions(rs)).toEqual(['test.go', 'room.enter'])
    expect(opened(g)).toBeNull()
    expect(directorOf(g.state).scopes).toEqual({})
    expect(deferred(g)).toEqual([])
  })

  it('開出來的報告沒有觸發點：導演什麼都不做——排著的事不會因為開了一段活動就放出來（和改之前一樣）', () => {
    const g = make()
    g.launch('hall', {})
    expect(deferred(g)).toEqual(['ev_inner'])
    // 離開 hall（不是一個回合，不走導演），再開一段沒有觸發點的活動
    g.commit(draftOf('test.leave', [{ op: 'ext', key: 'hall', value: null }]), { turn: false })
    const rs = g.launch('quiet', {})
    expect(actions(rs)).toEqual(['quiet.enter'])
    expect(opened(g)).toBeNull()
    expect(deferred(g)).toEqual(['ev_inner'])
  })
})

describe('組一：掛點 turn.launched 的形狀', () => {
  /** 記下每一次 turn.launched 收到的：回合的那一份（report）與這一輪開出來的（reports）。 */
  const spyOf = (seen: Array<{ report: string; reports: string[] }>, answer?: (reports: readonly Report[]) => ReportDraft[] | void): Feature => ({
    id: 'spy',
    install(k) {
      k.hooks.on('turn.launched', 'spy', ({ report, reports }) => {
        seen.push({ report: report.action ?? '', reports: reports.map((r) => r.action ?? '') })
        return answer?.(reports)
      })
    },
  })

  it('報告帶的 launch：report 是根報告、reports 是開出來的；Game.launch：report 是開出來的第一份；turn: false 與沒開任何活動的不發', () => {
    const seen: Array<{ report: string; reports: string[] }> = []
    const g = make([spyOf(seen)], { director: false })
    g.commit(draftOf('test.go', [{ op: 'time', minutes: 5 }], { launch: [{ kind: 'room', setup: {} }] }))
    expect(seen).toEqual([{ report: 'test.go', reports: ['room.enter'] }])
    seen.length = 0
    // 沒開任何活動的回合、turn: false 的 launch：不發
    const h = make([spyOf(seen)], { director: false })
    h.commit(draftOf('test.step', [{ op: 'time', minutes: 5 }]))
    h.commit(draftOf('test.go2', [], { launch: [{ kind: 'quiet', setup: {} }] }), { turn: false })
    expect(seen).toEqual([])
    // Game.launch：回合的記號是開出來的第一份
    const j = make([spyOf(seen)], { director: false })
    j.launch('hall', {})
    expect(seen).toEqual([{ report: 'hall.enter', reports: ['hall.enter'] }])
  })

  it('掛點接著的報告帶 launch：照樣開，開出來的再交一次（同一個回合的記號）；回傳的報告照提交的順序', () => {
    const seen: Array<{ report: string; reports: string[] }> = []
    const answer = (reports: readonly Report[]): ReportDraft[] | void =>
      reports.some((r) => r.action === 'room.enter') ? [draftOf('test.next', [], { launch: [{ kind: 'quiet', setup: {} }] })] : undefined
    const g = make([spyOf(seen, answer)], { director: false })
    const rs = g.commit(draftOf('test.go', [{ op: 'time', minutes: 5 }], { launch: [{ kind: 'room', setup: {} }] }))
    expect(actions(rs)).toEqual(['test.go', 'room.enter', 'test.next', 'quiet.enter'])
    expect(seen).toEqual([{ report: 'test.go', reports: ['room.enter'] }, { report: 'test.go', reports: ['quiet.enter'] }])
  })

  it('掛點一直接著開（兩個功能互相觸發）：超過上限丟錯，狀態與回退的步數都不動', () => {
    const loop = placeStub('loop', { permits: true, again: true })
    const answer = (): ReportDraft[] => [draftOf('loop.again', [], { launch: [{ kind: 'loop', setup: {} }] })]
    const g = make([loop, spyOf([], answer)], { director: false })
    const before = JSON.stringify(g.state)
    const steps = g.undo.size
    expect(() => g.launch('loop', {})).toThrow(/turn\.launched|連開|互相觸發/)
    expect(JSON.stringify(g.state)).toBe(before)
    expect(g.undo.size).toBe(steps)
  })
})

// ---- 組二：正式包重現 S5 ----

type Rec = Record<string, any>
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

/** 範圍 rogue_ai 的觸發點 colony 改成機率 1（其餘照規則包）：每一次都擲中，看得出有沒有人擲。 */
function sureColony(): ContentPack {
  const scopes = (RULES_PACK.content as Record<string, Rec[]>).event_scope ?? []
  const rogue = scopes.find((s) => s.id === 'rogue_ai')!
  return { id: 'cu_sure', content: { event_scope: [{ ...rogue, triggers: { ...rogue.triggers, colony: 1 } }] } as unknown as ContentPack['content'] }
}

/** 正式包的一局（AI 關著）：建角、出門、清掉開局的事件，再立過牆的旗標（遊戲裡走不到牆，同測試 session 的繞過）。 */
function formalGame(seed: number, extra: ContentPack[] = []): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }, ...extra] as never, strict: true })
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  leaveHome(g)
  clearEvents(g)
  const flag: ReportDraft = {
    kind: 'system', action: 'test.flag', location: JSON.parse(JSON.stringify(g.state.location)) as GameState['location'], party: [], timeline: [],
    changes: [{ op: 'flag', key: 'story:wall_crossed', value: true }], outcome: { result: 'ok', summary: '過牆的旗標。' },
  }
  g.commit(flag, { turn: false })
  return g
}

const WALL_ORIGIN = { by: 'wreck', ref: 'wall' }
/** 這一局開著的事件視窗是不是觸發點 colony 放行的。 */
const byColony = (g: Game): boolean => (openEventOf(g.state)?.origin.ext as { trigger?: string } | undefined)?.trigger === 'colony'

describe('組二：正式包重現 S5（launch 開渡口，觸發點 colony 進不了導演）', () => {
  it('rogue_ai 的 colony 改成機率 1：Game.launch 開渡口，每一次都由觸發點 colony 開出一件事件（改之前 0 次）', () => {
    const got: number[] = []
    for (const seed of [1, 2, 3]) {
      const g = formalGame(seed, [sureColony()])
      const rs = g.launch('colony', { from: 'wall' }, WALL_ORIGIN)
      expect(rs[0]!.action).toBe('colony.enter')
      expect(rs[0]!.triggers?.[0]?.point).toBe('colony')
      if (byColony(g)) got.push(seed)
    }
    expect(got).toEqual([1, 2, 3])
  })

  it('同上，走報告帶的 launch（像沉船帶過牆的那一份 crossDraft 帶 launch colony）：一樣由觸發點 colony 開出事件', () => {
    const got: number[] = []
    for (const seed of [1, 2, 3]) {
      const g = formalGame(seed, [sureColony()])
      const go: ReportDraft = {
        kind: 'system', action: 'test.wall', location: JSON.parse(JSON.stringify(g.state.location)) as GameState['location'], party: [], timeline: [], changes: [],
        outcome: { result: 'ok', summary: '穿過了牆。' }, launch: [{ kind: 'colony', setup: { from: 'wall' }, origin: WALL_ORIGIN }],
      }
      const rs = g.commit(go)
      expect(actions(rs).slice(0, 2)).toEqual(['test.wall', 'colony.enter'])
      if (byColony(g)) got.push(seed)
    }
    expect(got).toEqual([1, 2, 3])
  })

  it('正式包照原本的機率（colony 0.5）：launch 開渡口 8 次，至少有一次由觸發點 colony 開出事件（S5 實測改之前 12 次 0 次）', () => {
    let hits = 0
    for (const seed of [11, 12, 13, 14, 15, 16, 17, 18]) {
      const g = formalGame(seed)
      g.launch('colony', { from: 'wall' }, WALL_ORIGIN)
      if (byColony(g)) hits++
    }
    expect(hits).toBeGreaterThan(0)
  })
})
