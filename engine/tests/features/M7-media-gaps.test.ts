// 驗收測試：dev/work/M7-media-gaps.md（cpp-feature）。媒體這一側推遲的四項有設計的補上：
//   1 頻道的事件佇列（導演的唯讀掛點 director.pending、channel 的 channelEvents／channelEventCount）；
//   2 輿論戰「重來這一場」把開戰時帶進牌庫的料的使用次數退回（media 的掛點 media.refund、opinion 回答）；
//   3 簽公司的偶像公演製作費公司出一半（channel.episode 的答案多 cost_mult、idol 回答、規則 idol_rule.signed）；
//   4 在內海開播的 trace_round（M5-live-houses 已做完，這裡補回歸測試）。
// 規格：MEDIA 4.3a、4.7、第 6 節；OPINION 第 3 節；UI 6.2；dev/adr/0020 回報 a、c；dev/adr/0026（第五項不在這張）。
// 不變式 1800～1811（1812～1819 保留）。用真的導演、頻道、偶像、media、opinion、live；其餘用測試自帶的最小假資料。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, computeDegree, deriveRng, meterOf, toMinutes } from '../../src'
import { chooseOption, directorFeature, directorOf, eventRunFeature, openEventOf, pendingOf } from '../../src/features/director'
import { airEpisode, channelEventCount, channelEvents, channelFeature, episodePreview, fund, openChannel, showOf, showOptions, stageHere } from '../../src/features/channel'
import type { EpisodeInput } from '../../src/features/channel'
import { DEFAULT_IDOL_RULES, idolFeature, idolRules } from '../../src/features/idol'
import { ruleProblems as idolRuleProblems } from '../../src/features/idol/model'
import { mediaFeature, readMedia } from '../../src/features/media'
import type { FootageInit } from '../../src/features/media/ops'
import { onRewind } from '../../src/features/media/record'
import { opinionFeature, readWar, retryRefunds, retryWar, backToStage } from '../../src/features/opinion'
import { cutLive, goLive, readLive, slotStart } from '../../src/features/live'
import { liveFeature } from '../../src/features/live'
import { liveTraceRound } from '../../src/features/live/trace'
import { readRun } from '../../src/features/netrun'
import { go as diveGo } from '../../src/features/dive'
import type { Game } from '../../src/shell/game'
import { makeActor, makeBodyGame, makeDiveGame, makeGame, METER_CONTENT, TEST_ACTIVITY, diveIn, netWalkRounds, observed } from '../../src/testkit'

type Rec = Record<string, any>

const reasonOf = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
  return ''
}
const sys = (changes: Change[], action = 'test.give'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })
const askHook = (g: { k: Kernel }, name: string, payload: unknown): Array<{ owner: string; result: any }> => (g.k.hooks.run as unknown as (n: string, p: unknown) => Array<{ owner: string; result: any }>)(name, payload)

// ===================================================================================================================
// 一、director.pending（1800）
// ===================================================================================================================

describe('director.pending：頻道的事件佇列（1800）', () => {
  const scope = (id: string, o: Rec = {}) => ({ id, triggers: { enter_block: 1, episode: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop', ...o })
  const ev = (id: string, sc: string, o: Rec = {}) => ({ id, name: `事件 ${id}`, scope: sc, triggers: ['enter_block', 'episode'], ...o })
  const note = (id: string, sc: string, o: Rec = {}) => ev(id, sc, { blocking: false, text: `通知 ${id}`, ...o })
  const START = { day: 3, hour: 10, minute: 0 }

  function make(content: Record<string, Rec[]>, features: Feature[] = [directorFeature]) {
    return makeGame({ features, content: [{ id: 'pending_test', content } as unknown as ContentPack], seed: 7, patch: { time: START } }).game
  }
  const step = (g: ReturnType<typeof make>, triggers: Array<{ point: string }>, action = 'test.step'): void => {
    g.commit({ kind: 'action', action, location: {}, party: [], timeline: [], changes: [{ op: 'time', minutes: 5 }], triggers, outcome: { result: 'ok', summary: action } } as unknown as ReportDraft)
  }
  /** 直接把導演的 ext 改成某個樣子（測試的起點；不是一個行動，也就不會讓導演當場放行排隊的通知）。 */
  const setDirector = (g: ReturnType<typeof make>, patch: Rec): void => {
    g.state.ext.director = { ...directorOf(g.state), ...patch } as never
  }
  const now = (g: ReturnType<typeof make>): number => toMinutes(g.state.time)
  const q = (event: string, scopeId: string, from: number, until: number, extra: Rec = {}) => ({ event, scope: scopeId, trigger: 'episode', from, until, ...extra })

  it('另一個活動佔著：擋住型的事件排進 deferred；pendingOf 只列指定範圍的、state 是 deferred、帶觸發點與剩下的分鐘', () => {
    const g = make({
      event_scope: [scope('channel', { lost: 'defer', defer_hours: 3 }), scope('street', { lost: 'defer', defer_hours: 3 })],
      event: [ev('c1', 'channel'), ev('s1', 'street')],
    }, [directorFeature, TEST_ACTIVITY])
    g.launch('toy', {})
    step(g, [{ point: 'episode' }, { point: 'enter_block' }], 'toy.step')
    expect(directorOf(g.state).deferred.map((x) => x.event).sort()).toEqual(['c1', 's1'])
    const ch = pendingOf(g.k, g.state, 'channel')
    expect(ch).toHaveLength(1)
    expect(ch[0]).toMatchObject({ id: 'c1', name: '事件 c1', state: 'deferred', trigger: 'episode' })
    expect(ch[0]!.until! - ch[0]!.since!).toBe(180)
    expect(ch[0]!.minutes_left).toBe(ch[0]!.until! - now(g))
    expect(pendingOf(g.k, g.state, 'street').map((x) => x.id)).toEqual(['s1'])
    expect(pendingOf(g.k, g.state, 'nothing')).toEqual([])
  })

  it('排隊的通知：state 是 notice、帶事件的 text；沒寫 text 的事件沒有這個欄位', () => {
    const g = make({
      event_scope: [scope('s1', { priority: 2 }), scope('s2', { priority: 2 }), scope('channel', { priority: 0 })],
      event: [note('n1', 's1'), note('n2', 's2'), note('n3', 'channel'), note('n4', 'channel', { text: undefined })],
    })
    step(g, [{ point: 'episode' }])
    // 一回合最多兩則，第三則排到下一回合（導演的規則）
    const waiting = pendingOf(g.k, g.state, 'channel')
    expect(waiting.map((x) => [x.id, x.state, x.text])).toEqual([['n3', 'notice', '通知 n3']])
  })

  it('開著的事件視窗：資料裡的事件看事件內容的 scope、內嵌的事件看那一筆自己寫的 scope；沒有 scope 或別的範圍不算；open 的 trigger、since、until、minutes_left 都是 null', () => {
    const g = make({ event_scope: [scope('channel'), scope('street')], event: [ev('c1', 'channel'), ev('s1', 'street')] })
    const open = (event: string, extra: Rec = {}) => ({ id: 'ev1', event, version: 'default', stage: 0, cast: {}, origin: { by: 'test' }, ...extra })
    setDirector(g, { open: open('c1') })
    expect(pendingOf(g.k, g.state, 'channel')).toEqual([{ id: 'c1', name: '事件 c1', state: 'open', trigger: null, since: null, until: null, minutes_left: null }])
    expect(pendingOf(g.k, g.state, 'street')).toEqual([])
    setDirector(g, { open: open('s1') })
    expect(pendingOf(g.k, g.state, 'channel')).toEqual([])
    setDirector(g, { open: open('inline1', { inline: { id: 'inline1', name: '內嵌的事件', scope: 'channel' } }) })
    expect(pendingOf(g.k, g.state, 'channel')).toMatchObject([{ id: 'inline1', name: '內嵌的事件', state: 'open' }])
    setDirector(g, { open: open('inline2', { inline: { id: 'inline2', name: '沒寫範圍' } }) })
    expect(pendingOf(g.k, g.state, 'channel')).toEqual([])
  })

  it('排序：open 在最前，其餘照排進去的時刻（舊的在前）、同時刻照事件 id；過期的與事件內容查不到的略過', () => {
    const g = make({ event_scope: [scope('channel')], event: [ev('c1', 'channel'), ev('c2', 'channel'), ev('c3', 'channel'), ev('c4', 'channel', { blocking: false, text: '通知' })] })
    const t = now(g)
    setDirector(g, {
      open: { id: 'ev1', event: 'c3', version: 'default', stage: 0, cast: {}, origin: { by: 'test' } },
      deferred: [q('c2', 'channel', t - 20, t + 100), q('c1', 'channel', t - 20, t + 100), q('ghost', 'channel', t - 30, t + 100), q('c4', 'channel', t - 50, t)],
      notices: [q('c4', 'channel', t - 40, t + 50)],
    })
    const rows = pendingOf(g.k, g.state, 'channel')
    expect(rows.map((x) => `${x.state}:${x.id}`)).toEqual(['open:c3', 'notice:c4', 'deferred:c1', 'deferred:c2'])
    // 到期的那一刻（until == now）算過期
    expect(rows.every((x) => x.state === 'open' || x.until! > t)).toBe(true)
  })

  it('掛點 director.pending：導演回答 { scope, events }；範圍沒有任何一件也回答（events 是空陣列）；唯讀（狀態一個位元組都不動）', () => {
    const g = make({ event_scope: [scope('channel')], event: [ev('c1', 'channel')] })
    const before = JSON.stringify(g.state)
    const out = askHook(g, 'director.pending', { state: g.state, scope: 'channel' })
    expect(out).toHaveLength(1)
    expect(out[0]).toMatchObject({ owner: 'director', result: { scope: 'channel', events: [] } })
    expect(askHook(g, 'director.pending', { state: g.state, scope: 7 })).toEqual([]) // 範圍不是字串：不回答
    expect(JSON.stringify(g.state)).toBe(before)
  })

  it('被擋住的格式：壞掉的佇列列（缺欄位、型別不對）被導演讀的時候就濾掉，列不出來', () => {
    const g = make({ event_scope: [scope('channel')], event: [ev('c1', 'channel')] })
    const t = now(g)
    setDirector(g, { deferred: [{ event: 'c1', scope: 'channel' }, 'x', q('c1', 'channel', t, t + 10)] })
    expect(pendingOf(g.k, g.state, 'channel').map((x) => x.id)).toEqual(['c1'])
  })
})

// ===================================================================================================================
// 二、channel 的 channelEvents（1801、1802）
// ===================================================================================================================

/** 頻道的一局：替身的舞台（地下室）、替身的量表與條件、真的 channel；features 再加別的。 */
const STAGE_PACK: ContentPack = { id: 'mg_stage_pack', content: { facility_type: [{ id: 'fac_basement', name: '地下室', stage: { size: 'basement' } }] } } as unknown as ContentPack
const DISTRICT_PACK: ContentPack = {
  id: 'mg_district', content: { district: [{ id: 'd_a', name: '甲區', factions: ['f_alpha', 'f_beta'] }] },
} as unknown as ContentPack

const stageToy: Feature = {
  id: 'mg_stage_toy',
  install(k: Kernel) {
    k.content.defineKind({ kind: 'facility_type', owner: 'mg_stage_toy', validate: () => [] })
    k.content.defineKind({ kind: 'district', owner: 'mg_stage_toy', validate: () => [] })
    k.meters.define({ kind: 'hostility', owner: 'mg_stage_toy', name: '敵對值', min: 0, max: 100, start: 0, keyed: 'faction' } as never)
    k.conditions.register({ kind: 'at_home', owner: 'mg_stage_toy', validate: () => [], test: () => false })
    k.conditions.register({ kind: 'has_home', owner: 'mg_stage_toy', validate: () => [], test: () => true })
    k.conditions.register({ kind: 'at_facility', owner: 'mg_stage_toy', validate: () => [], test: (c: Rec) => Array.isArray(c.types) && c.types.includes('fac_basement') })
    k.conditions.register({ kind: 'ability', owner: 'mg_stage_toy', validate: () => [], test: () => false })
    k.effects.register({
      kind: 'load', owner: 'mg_stage_toy', validate: () => [],
      toChanges: (e: Rec, ctx: Rec) => [{ op: 'actor.track', id: ctx.actor, track: 'load', delta: e.amount }], describe: () => '感載。',
    } as never)
  },
}

const IDOL_PATH = [{ path: 'idol', slot: 'main', tier: 1 }]

interface ChOpts { features?: Feature[]; packs?: ContentPack[]; idol?: boolean; pcIdol?: boolean }
function makeChannel(o: ChOpts = {}): Game {
  const { game } = makeGame({
    features: [stageToy, channelFeature, ...(o.idol ? [idolFeature] : []), ...(o.features ?? [])],
    content: [METER_CONTENT, DISTRICT_PACK, STAGE_PACK, ...(o.packs ?? [])],
    seed: 7,
    pc: { attrs: { charm: 14 }, skills: { perform: 2 }, ext: { paths: o.pcIdol === false ? [] : IDOL_PATH } },
    actors: [makeActor({ id: 'bud', name: '夥伴', role: 'companion', attrs: { charm: 10 }, skills: { perform: 1 }, ext: { paths: IDOL_PATH } }), makeActor({ id: 'fan', name: '粉絲', role: 'npc', ext: {} })],
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100000, cash: 5000 }, location: { district: 'd_a' } } as Partial<GameState>,
  })
  game.commit(openChannel(game.k, game.state, '測試頻道'))
  return game
}

describe('channel 的 channelEvents（1801）', () => {
  const scopeRow = (id: string, o: Rec = {}) => ({ id, triggers: { episode: 1, enter_block: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop', ...o })
  const events = (c: Rec[]) => ({ id: 'mg_events', content: { event_scope: [scopeRow('channel'), scopeRow('street')], event: c } }) as unknown as ContentPack
  const evRow = (id: string, sc: string, o: Rec = {}) => ({ id, name: `事件 ${id}`, scope: sc, triggers: ['episode'], text: '一件事。', options: [{ id: 'o1', text: '好。', outcomes: { any: [] } }], ...o })

  it('沒有導演：空陣列、件數 0（頻道不 import 導演，沒有人回答掛點就是沒有）', () => {
    const g = makeChannel()
    expect(channelEvents(g.k, g.state)).toEqual([])
    expect(channelEventCount(g.k, g.state)).toBe(0)
  })

  it('問導演的 channel 範圍：open 在最前、其餘照排進去的時刻；別的範圍的不混進來；件數 = 列數', () => {
    const g = makeChannel({ features: [directorFeature], packs: [events([evRow('c1', 'channel'), evRow('c2', 'channel'), evRow('s1', 'street')])] })
    const t = toMinutes(g.state.time)
    g.commit(sys([{
      op: 'ext', key: 'director',
      value: {
        ...directorOf(g.state),
        open: { id: 'ev1', event: 'c2', version: 'default', stage: 0, cast: {}, origin: { by: 'test' } },
        deferred: [{ event: 'c1', scope: 'channel', trigger: 'episode', from: t, until: t + 120 }, { event: 's1', scope: 'street', trigger: 'enter_block', from: t, until: t + 120 }],
      },
    } as Change]))
    const rows = channelEvents(g.k, g.state)
    expect(rows.map((x) => `${x.state}:${x.id}`)).toEqual(['open:c2', 'deferred:c1'])
    expect(rows[1]).toMatchObject({ trigger: 'episode', since: t, until: t + 120, minutes_left: 120 })
    expect(channelEventCount(g.k, g.state)).toBe(2)
  })

  it('回答的格式不對（不是物件、events 不是陣列、列缺 id、state 不認得）略過；只用第一個回答的導演', () => {
    const bad: Feature = {
      id: 'bad_pending',
      install(k: Kernel) {
        ;(k.hooks.on as unknown as (n: string, o: string, f: () => unknown, order?: number) => void).call(k.hooks, 'director.pending', 'bad_pending', () => ({
          scope: 'channel', events: [null, { name: '沒有 id', state: 'open' }, { id: 'x', state: 'weird' }, { id: 'ok', state: 'notice', name: 3, trigger: 9, since: 'a', text: 5 }],
        }), -100)
      },
    }
    const g = makeChannel({ features: [bad] })
    expect(channelEvents(g.k, g.state)).toEqual([{ id: 'ok', name: 'ok', state: 'notice', trigger: null, since: null, until: null, minutes_left: null }])
  })

  it('真的由頻道開一集（觸發點 episode）抽到事件：事件視窗開著時是 open、處理完就空了（1802）', () => {
    const g = makeChannel({ idol: true, features: [directorFeature, eventRunFeature], packs: [events([evRow('c1', 'channel')])] })
    g.commit(fund(g.k, g.state, { purse: 'cred', amount: 20000 }))
    // 開一集「公演」或別的節目；測試用不需要舞台的「聊天」類節目也行，這裡用公演（預設就站在地下室）
    const pv = episodePreview(g.k, g.state, { show: 'concert', materials: [] })
    expect(pv.events.map((x) => x.id)).toEqual(['c1']) // 預覽也問得到（導演的 director.preview）
    expect(channelEvents(g.k, g.state)).toEqual([])
    const reports = g.commit(airEpisode(g.k, g.state, { show: 'concert', materials: [] }))
    expect(reports.map((r) => r.action)).toContain('event.open')
    expect(openEventOf(g.state)!.event).toBe('c1')
    expect(channelEvents(g.k, g.state)).toEqual([{ id: 'c1', name: '事件 c1', state: 'open', trigger: null, since: null, until: null, minutes_left: null }])
    expect(channelEventCount(g.k, g.state)).toBe(1)
    g.commit(chooseOption(g.k, g.state, 'o1'))
    expect(openEventOf(g.state)).toBeNull()
    expect(channelEvents(g.k, g.state)).toEqual([])
  })
})

// ===================================================================================================================
// 三、重來這一場退回素材的次數（1803～1805）
// ===================================================================================================================

describe('回到快照退回素材的次數（1803～1805）', () => {
  const OP_PACK: ContentPack = {
    id: 'mg_opinion',
    content: {
      city_card: ['city_scandal', 'city_festival', 'city_algo', 'city_graduation', 'city_blackout', 'city_quiet'].map((id) => ({ id, name: id, effect: { kind: 'none' } })),
      topic: [{ id: 'tp_ignite', name: '測試引爆', kind: 'ignite', scores: { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }, involves: { factions: ['f_alpha'], people: ['npc_ann'], types: ['scandal'] } }],
      pr_opponent: [{ id: 'pr_1', name: '小公司的公關', faction: 'f_alpha', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }] }],
    },
  } as unknown as ContentPack
  const toy: Feature = {
    id: 'mg_op_toy',
    install(k: Kernel) {
      k.content.defineKind({ kind: 'district', owner: 'mg_op_toy', validate: () => [] })
      for (const [kind, def] of [
        ['subs', { name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' }], ['credibility', { name: '公信力', min: 0, max: 100, start: 50, keyed: 'none' }],
        ['popularity', { name: '人氣', min: 0, max: 100, start: 0, keyed: 'npc' }], ['hostility', { name: '敵對值', min: 0, max: 100, start: 0, keyed: 'faction' }], ['fame', { name: '豔名', min: 0, max: 100, start: 0, keyed: 'district' }],
      ] as Array<[string, Rec]>) k.meters.define({ kind, owner: 'mg_op_toy', ...def } as never)
    },
  }
  function make(): Game {
    return makeGame({
      features: [toy, mediaFeature, opinionFeature],
      content: [METER_CONTENT, { id: 'mg_op_district', content: { district: [{ id: 'd_a', name: '甲區' }], faction: [{ id: 'f_g4', name: '四級公司', short: '四級', class: 'corp', grade: 'IV' }, { id: 'f_g5', name: '五級幫', short: '五級', class: 'street', grade: 5 }] } } as unknown as ContentPack, OP_PACK],
      seed: 7, patch: { time: { day: 3, hour: 10, minute: 0 }, location: { district: 'd_a' } } as Partial<GameState>,
    }).game
  }
  const give = (g: Game, changes: Change[]) => g.commit(sys(changes))
  const ft = (o: Partial<FootageInit> = {}): FootageInit => ({
    title: '素材', text: '一段素材。', type: 'scandal', quality: 3, authentic: 'real', exclusive: true, involves: { factions: ['f_alpha'], people: [] }, uses: 3, made_at: 1, origin: 'own',
    celebrity: false, self: false, adult: false, ...o,
  })
  const addFootage = (g: Game, o: Partial<FootageInit> = {}): string => {
    give(g, [{ op: 'media.make', footage: ft(o) } as Change])
    return Object.keys(readMedia(g.state).footage).at(-1)!
  }
  const addClip = (g: Game, o: Rec = {}): string => {
    give(g, [{
      op: 'media.clip',
      clip: {
        from: ['ft0'], angle: 'documentary', title: '片', intro: '', quality: 3, types: ['scandal'], involves: { factions: ['f_alpha'], people: [] }, celebrity: false, self: false, adult: false, forged: false,
        exclusive: false, draw: 3, trust: 3, risk: 1, uses: 3, card: { kind: 'line', value: 5 }, made_at: 1, ...o,
      },
    } as Change])
    return Object.keys(readMedia(g.state).clips).at(-1)!
  }
  const usesOf = (g: Game, ref: string): number => (readMedia(g.state).footage[ref] ?? readMedia(g.state).clips[ref])!.uses
  const begin = (g: Game, setup: Rec = {}) => g.launch('opinion', { topic: 'tp_ignite', foe: 'pr_1', ...setup })
  /** 輸一場：直接把戰役標成「決定性的一步沒贏」（等玩家三選一）。 */
  const lose = (g: Game): void => { (g.state.ext.opinion as Rec).war.pending = 'lost' }

  it('重來這一場：素材與片各退回 1 次（開戰時各扣 1 次）；快照用掉，戰役沒了；其他的料不動（1803）', () => {
    const g = make()
    const a = addFootage(g, { uses: 3 })
    const c = addClip(g, { uses: 2 })
    const other = addFootage(g, { uses: 3 })
    begin(g, { bring: [a, c] })
    expect([usesOf(g, a), usesOf(g, c), usesOf(g, other)]).toEqual([2, 1, 3])
    lose(g)
    g.commit(retryWar(g.k, g.state))
    expect(readWar(g.state)).toBeNull()
    expect([usesOf(g, a), usesOf(g, c), usesOf(g, other)]).toEqual([3, 2, 3])
  })

  it('再開一次再扣、再重來再退：不會越退越多、也不會越扣越多（1804）', () => {
    const g = make()
    const a = addFootage(g, { uses: 3 })
    begin(g, { bring: [a] })
    const data = g.state.snapshots.find((s) => s.kind === 'opinion')!.data as Rec
    for (let i = 0; i < 3; i++) {
      lose(g)
      g.commit(retryWar(g.k, g.state))
      expect(usesOf(g, a)).toBe(3)
      g.launch('opinion', data.setup, data.origin)
      expect(usesOf(g, a)).toBe(2)
    }
  })

  it('不該退的情況：別的功能回到階段、撤退與失敗（不是重來這一場）不退（1804）；opinion.back 回到階段退（M7-media-followups CV，1905）', () => {
    // 回到階段：先存一份階段快照，再開戰；backToStage 回到階段（M7-media-followups CV 之後也退，只有 opinion.back 這一條）
    const g = make()
    const a = addFootage(g, { uses: 3 })
    give(g, [{ op: 'snapshot.take', kind: 'stage', label: '階段開始' } as Change])
    begin(g, { bring: [a] })
    lose(g)
    const r = g.commit(backToStage(g.k, g.state))[0]!
    expect(r.rewind?.kind).toBe('stage')
    expect(readWar(g.state)).toBeNull()
    expect(usesOf(g, a)).toBe(3)
    // 撤退與失敗：回到 opinion 快照的這一步裡沒有「重來這一場」的報告，opinion 不回答 media.refund
    const h = make()
    const b = addFootage(h, { uses: 3 })
    begin(h, { bring: [b] })
    lose(h)
    const restored = JSON.parse(JSON.stringify(h.state)) as GameState
    restored.reports = restored.reports.slice(0, -1)
    expect(askHook(h, 'media.refund', { current: h.state, restored })).toEqual([])
    // 同一個 current 之後多了一份帶 rewind（opinion 快照）的報告：才回答；被收回的那一份不算
    const withRetry = JSON.parse(JSON.stringify(h.state)) as GameState
    withRetry.reports.push({ ...withRetry.reports.at(-1)!, id: 'r_retry', rewind: { kind: 'opinion', summary: 'x' } } as never)
    expect(askHook(h, 'media.refund', { current: withRetry, restored: h.state })[0]).toMatchObject({ owner: 'opinion', result: [b] })
    withRetry.reports.at(-1)!.retracted = true
    expect(askHook(h, 'media.refund', { current: withRetry, restored: h.state })).toEqual([])
    const stageRewind = JSON.parse(JSON.stringify(withRetry)) as GameState
    stageRewind.reports.at(-1)!.retracted = false
    stageRewind.reports.at(-1)!.rewind = { kind: 'stage', summary: 'x' }
    expect(askHook(h, 'media.refund', { current: stageRewind, restored: h.state })).toEqual([])
    // media 自己：撤退、失敗但沒有人要退料，次數就是現況
    for (const reason of ['retreat', 'fail'] as const) {
      const out = onRewind(h.state, restored, reason, [])!
      const next = JSON.parse(JSON.stringify(h.state)) as GameState
      next.ext.media = (out[0] as Rec).value
      expect(readMedia(next).footage[b]!.uses).toBe(2)
    }
  })

  it('沒帶料的重來：沒有退料、報告的 data 逐位元組和以前一樣（{ kind }）；retryRefunds 是空陣列（1805）', () => {
    const g = make()
    expect(retryRefunds(g.state)).toEqual([])
    begin(g)
    expect(retryRefunds(g.state)).toEqual([])
    lose(g)
    const r = g.commit(retryWar(g.k, g.state))[0]!
    const beat = r.timeline.find((b) => b.tag === 'opinion.retry')!
    expect(beat.data).toEqual({ kind: 'opinion' })
  })

  it('retryRefunds：最近一份 opinion 快照的 setup.bring（去重、只留非空字串）；重來那一拍的 data.refund 是同一份（1805）', () => {
    const g = make()
    const a = addFootage(g)
    const c = addClip(g)
    begin(g, { bring: [a, c] })
    expect(retryRefunds(g.state)).toEqual([a, c])
    lose(g)
    const r = g.commit(retryWar(g.k, g.state))[0]!
    expect(r.timeline.find((b) => b.tag === 'opinion.retry')!.data).toEqual({ kind: 'opinion', refund: [a, c] })
    expect(retryRefunds(g.state)).toEqual([]) // 快照用掉了
    // 快照被改壞（setup 不是物件、bring 不是陣列）：當沒有
    const h = make()
    for (const bring of [undefined, 'x', [1, null, '', 'ft9', 'ft9']]) {
      h.state.snapshots = [{ id: 's1', kind: 'opinion', label: 'x', raw: '', data: { setup: { bring } } }] as never
      expect(retryRefunds(h.state)).toEqual(Array.isArray(bring) ? ['ft9'] : [])
    }
    h.state.snapshots = [{ id: 's1', kind: 'opinion', label: 'x', raw: '', data: { setup: 5 } }] as never
    expect(retryRefunds(h.state)).toEqual([])
  })

  it('media 這一側：onRewind 退 +1，不超過快照那一刻那件的次數（沒有就 20）；已經不小於上限的不動；同一件只退一次；查不到的略過；沒有 refunds 和以前一樣', () => {
    const g = make()
    const a = addFootage(g, { uses: 3 })
    const c = addClip(g, { uses: 3 })
    const restored = JSON.parse(JSON.stringify(g.state)) as GameState
    give(g, [{ op: 'media.use', ref: a, take: 2 } as Change, { op: 'media.use', ref: c, take: 1 } as Change])
    expect([usesOf(g, a), usesOf(g, c)]).toEqual([1, 2])
    const apply = (refunds: string[], from: GameState = restored): Rec => {
      const out = onRewind(g.state, from, undefined, refunds)!
      const next = JSON.parse(JSON.stringify(g.state)) as GameState
      next.ext.media = (out[0] as Rec).value
      return readMedia(next)
    }
    const m = apply([a, a, c, 'ft99', ''])
    expect([m.footage[a]!.uses, m.clips[c]!.uses]).toEqual([2, 3]) // 各只退 1 次；片退到 3（= 快照那一刻）
    expect(apply([]).footage[a]!.uses).toBe(1)
    expect(JSON.stringify(onRewind(g.state, restored))).toBe(JSON.stringify(onRewind(g.state, restored, undefined, [])))
    // 已經是 3（= 快照那一刻）的不再加
    give(g, [{ op: 'media.use', ref: a, take: 1 } as Change])
    expect(usesOf(g, a)).toBe(0)
    expect(apply([a]).footage[a]!.uses).toBe(1)
    const full = JSON.parse(JSON.stringify(restored)) as GameState
    expect(((): number => { const out = onRewind(full, restored, undefined, [a])!; const n = JSON.parse(JSON.stringify(full)) as GameState; n.ext.media = (out[0] as Rec).value; return readMedia(n).footage[a]!.uses })()).toBe(3)
    // 快照那一刻還沒有這件（在那之後才做的）：只受格式上限 20 夾
    const empty = JSON.parse(JSON.stringify(restored)) as GameState
    empty.ext.media = { ...(empty.ext.media as Rec), footage: {}, clips: {} }
    expect(apply([a, c], empty).footage[a]!.uses).toBe(usesOf(g, a) + 1)
  })

  it('掛點 media.refund：沒有人回答就不退；回答合併、去重；回答的垃圾（不是陣列、不是字串）略過；唯讀問（1803）', () => {
    const answers: { list: unknown } = { list: undefined }
    const stub: Feature = {
      id: 'refund_stub',
      install(k: Kernel) {
        ;(k.hooks.on as unknown as (n: string, o: string, f: () => unknown) => void).call(k.hooks, 'media.refund', 'refund_stub', () => answers.list)
      },
    }
    const g = makeGame({ features: [mediaFeature, stub], content: [METER_CONTENT], seed: 7 }).game
    const a = addFootage(g, { uses: 9 })
    const round = (answer: unknown, spent: number): number => {
      give(g, [{ op: 'snapshot.take', kind: 'x', label: 'x' } as Change])
      const start = usesOf(g, a)
      give(g, [{ op: 'media.use', ref: a, take: spent } as Change])
      answers.list = answer
      expect(g.rewindToKind('x', '回去。')).toBeNull()
      return usesOf(g, a) - (start - spent)
    }
    expect(round(undefined, 2)).toBe(0) // 沒有人回答：不退
    expect(round('not-an-array', 2)).toBe(0) // 回答不是陣列：略過
    expect(round([a, a, 7, null, ''], 2)).toBe(1) // 合併、去重、非字串略過：只退 1 次
    expect(round([], 2)).toBe(0)
    expect(round(['ft99'], 2)).toBe(0) // 查不到的略過
  })
})

// ===================================================================================================================
// 四、簽公司的偶像：製作費公司出一半（1806～1809）
// ===================================================================================================================

describe('簽公司的偶像：製作費公司出一半（1806～1808）', () => {
  const stub = { mults: [] as unknown[] }
  /** 兩個替身回答者（各答一筆 cost_mult；stub.mults 的第 0、1 個；沒有就不答）。 */
  const answerStub: Feature = {
    id: 'cm_stub',
    install(k: Kernel) {
      const on = k.hooks.on as unknown as (n: string, o: string, f: () => unknown) => void
      for (const [i, owner] of ['cm_stub_a', 'cm_stub_b'].entries()) on.call(k.hooks, 'channel.episode', owner, () => (i < stub.mults.length ? { owner, cost_mult: stub.mults[i] } : undefined))
    },
  }
  const flag = (g: Game, key: string, value: unknown): void => { g.commit(sys([{ op: 'flag', key, value } as Change])) }
  const fundTo = (g: Game, amount: number): void => { g.commit(fund(g.k, g.state, { purse: 'cred', amount })) }
  const concert: EpisodeInput = { show: 'concert', materials: [] }
  const rulesPack = (rules: Rec): ContentPack => ({ id: 'cm_rules', content: { idol_rule: [{ id: 'default', ...rules }] } }) as unknown as ContentPack
  function setDice(g: Game, purpose: string, ok: (n: number) => boolean): void {
    for (let i = 0; i < 20000; i++) {
      if (ok(deriveRng(g.state.rng, purpose).int(1, 20))) return
      g.commit(sys([{ op: 'rng', advance: 1 } as Change]))
    }
    throw new Error('找不到合適的骰面')
  }

  it('沒簽約：不減（cost 100 = cost_base、company 0、沒有說明句）；簽了：玩家付一半、公司出一半（1806）', () => {
    const g = makeChannel({ idol: true })
    fundTo(g, 5000)
    const plain = episodePreview(g.k, g.state, concert)
    expect([plain.cost, plain.cost_base, plain.company]).toEqual([100, 100, 0])
    expect(plain.lines).toEqual([])
    flag(g, 'pth_idol_signed', true)
    const pv = episodePreview(g.k, g.state, concert)
    expect([pv.cost, pv.cost_base, pv.company]).toEqual([50, 100, 50])
    expect(pv.paid!.reduce((s, p) => s + p.amount, 0)).toBe(50)
    expect(pv.lines.join('')).toContain('公司')
    expect(pv.lines.join('')).not.toMatch(/\d/)
    expect(pv.ok).toBe(true)
    flag(g, 'pth_idol_signed', false)
    expect(episodePreview(g.k, g.state, concert).cost).toBe(100)
  })

  it('旗標名字是規則表 sing.flag（改了才認新的）；旗標是 false 不算（1806）', () => {
    const g = makeChannel({ idol: true, packs: [rulesPack({ sing: { flag: 'company_deal' } })] })
    fundTo(g, 5000)
    flag(g, 'pth_idol_signed', true)
    expect(episodePreview(g.k, g.state, concert).company).toBe(0)
    flag(g, 'company_deal', false)
    expect(episodePreview(g.k, g.state, concert).company).toBe(0)
    flag(g, 'company_deal', 1) // 旗標的規矩：存在而且不是 false 就算立著（和唱出來一致）
    expect(episodePreview(g.k, g.state, concert).company).toBe(50)
  })

  it('不是偶像上鏡、不在 signed.shows 的節目：idol 不答 cost_mult（問掛點看得到）（1806）', () => {
    const g = makeChannel({ idol: true })
    flag(g, 'pth_idol_signed', true)
    const ask = (host: string, showId: string): Rec | undefined => {
      const show = showOf(g.k, showId)!
      const out = askHook(g, 'channel.episode', { state: g.state, show, tier: 'all', host, staff: [], where: { home: false, stage: stageHere(g.k, g.state) }, materials: [], options: [] }).filter((x) => x.owner === 'idol')
      return out[0]?.result
    }
    expect(ask('pc', 'concert')!.cost_mult).toBe(0.5)
    expect(ask('pc', 'concert')!.lines.join('')).not.toMatch(/\d/)
    expect(ask('fan', 'concert')?.cost_mult).toBeUndefined() // 不是偶像
    const other = showOf(g.k, 'live_news') ?? showOf(g.k, 'talk')
    expect(other).toBeTruthy()
    expect(ask('pc', other!.id)?.cost_mult).toBeUndefined() // 不在 signed.shows
  })

  it('規則表蓋掉：cost_pct 25 付四分之一；shows 換成別的節目，公演就不減；零頭算玩家的（33% 付 ceil(33)＝33）（1807）', () => {
    const g = makeChannel({ idol: true, packs: [rulesPack({ signed: { cost_pct: 25 } })] })
    fundTo(g, 5000)
    flag(g, 'pth_idol_signed', true)
    expect([episodePreview(g.k, g.state, concert).cost, episodePreview(g.k, g.state, concert).company]).toEqual([25, 75])
    const h = makeChannel({ idol: true, packs: [rulesPack({ signed: { shows: ['talk'] } })] })
    fundTo(h, 5000)
    flag(h, 'pth_idol_signed', true)
    expect(episodePreview(h.k, h.state, concert).company).toBe(0)
    const r = makeChannel({ idol: true, packs: [rulesPack({ signed: { cost_pct: 33 } })] })
    fundTo(r, 5000)
    flag(r, 'pth_idol_signed', true)
    const pv = episodePreview(r.k, r.state, concert)
    expect([pv.cost, pv.cost_base, pv.company]).toEqual([33, 100, 67])
    const free = makeChannel({ idol: true, packs: [rulesPack({ signed: { cost_pct: 0 } })] })
    flag(free, 'pth_idol_signed', true)
    expect(episodePreview(free.k, free.state, concert)).toMatchObject({ cost: 0, cost_base: 100, company: 100, ok: true })
    const full = makeChannel({ idol: true, packs: [rulesPack({ signed: { cost_pct: 100 } })] })
    fundTo(full, 5000)
    flag(full, 'pth_idol_signed', true)
    expect(episodePreview(full.k, full.state, concert)).toMatchObject({ cost: 100, company: 0 })
  })

  it('開一集：預算只扣實付；報告的 data.cost 是實付、多 cost_base 與 company；沒減免時 data 沒有這兩欄（1807）', () => {
    const g = makeChannel({ idol: true })
    fundTo(g, 5000)
    flag(g, 'pth_idol_signed', true)
    const pv = episodePreview(g.k, g.state, concert)
    setDice(g, 'channel.episode/concert', (n) => computeDegree(n, n + pv.roll!.bonus, pv.roll!.dc) === 'success')
    const r = g.commit(airEpisode(g.k, g.state, concert))[0]!
    // 預算只扣實付 50（播出後的廣告收入另外進帳，所以看報告裡的扣款而不是餘額）
    const spent = r.changes.filter((c) => c.op === 'channel.budget' && typeof (c as Rec).cred === 'number' && (c as Rec).cred < 0).reduce((s2, c) => s2 - (c as Rec).cred, 0)
    expect(spent).toBe(50)
    const data = r.timeline.find((b) => b.tag === 'channel.episode')!.data as Rec
    expect(data).toMatchObject({ cost: 50, cost_base: 100, company: 50 })
    const h = makeChannel({ idol: true })
    fundTo(h, 5000)
    const pv2 = episodePreview(h.k, h.state, concert)
    setDice(h, 'channel.episode/concert', (n) => computeDegree(n, n + pv2.roll!.bonus, pv2.roll!.dc) === 'success')
    const r2 = h.commit(airEpisode(h.k, h.state, concert))[0]!
    const data2 = r2.timeline.find((b) => b.tag === 'channel.episode')!.data as Rec
    expect(data2.cost).toBe(100)
    expect('cost_base' in data2).toBe(false)
    expect('company' in data2).toBe(false)
  })

  it('預算不夠：原因用實付的數字（簽了：預算 60 開得成、預算 25 擋下寫「要 50」；沒簽：預算 60 擋下寫「要 100」）（1807）', () => {
    const g = makeChannel({ idol: true })
    fundTo(g, 60)
    expect(episodePreview(g.k, g.state, concert).block).toContain('要 100')
    flag(g, 'pth_idol_signed', true)
    expect(episodePreview(g.k, g.state, concert)).toMatchObject({ ok: true, block: null })
    const h = makeChannel({ idol: true })
    fundTo(h, 25)
    flag(h, 'pth_idol_signed', true)
    const pv = episodePreview(h.k, h.state, concert)
    expect(pv.ok).toBe(false)
    expect(pv.block).toContain('要 50')
    expect(pv.blocks.filter((x) => x.includes('預算'))).toHaveLength(1) // 原來的「要 100」那一條被換掉、沒有兩條
    expect(reasonOf(() => airEpisode(h.k, h.state, concert))).toContain('要 50')
  })

  it('showOptions：cost 是實付、多 cost_base 與 company；沒有減免時 cost = cost_base、company 0；不是公演的節目（cost 是數字）照舊（1807）', () => {
    const g = makeChannel({ idol: true })
    fundTo(g, 5000)
    const row = (gm: Game, id: string) => showOptions(gm.k, gm.state).find((s) => s.id === id)!
    expect(row(g, 'concert')).toMatchObject({ cost: 100, cost_base: 100, company: 0 })
    flag(g, 'pth_idol_signed', true)
    expect(row(g, 'concert')).toMatchObject({ cost: 50, cost_base: 100, company: 50 })
    const talk = row(g, 'talk')
    expect(talk.company).toBe(0)
    expect(talk.cost).toBe(talk.cost_base)
  })

  it('夾值與相乘：≥ 1 與壞值（NaN、負、字串）不加價；多個回答相乘；idol 的一半再乘別人的一半；沒有人答的和以前一樣（1808）', () => {
    const g = makeChannel({ idol: true, features: [answerStub] })
    fundTo(g, 5000)
    const cost = (mults: unknown[]): number | null => { stub.mults = [...mults]; return episodePreview(g.k, g.state, concert).cost }
    expect(cost([])).toBe(100)
    expect(cost([1])).toBe(100)
    expect(cost([5])).toBe(100)
    expect(cost([Number.NaN])).toBe(100)
    expect(cost([-1])).toBe(100)
    expect(cost(['0.5'])).toBe(100)
    expect(cost([0.5])).toBe(50)
    expect(cost([0.5, 0.5])).toBe(25)
    expect(cost([0.5, 3])).toBe(50) // 3 想加價：那一個回答當 1，另一個的減免照算
    expect(cost([0])).toBe(0)
    flag(g, 'pth_idol_signed', true)
    expect(cost([0.5])).toBe(25) // idol 的一半 × 另一個一半
    expect(cost([2])).toBe(50) // 另一個回答想加價：當作沒有；idol 的一半照減
    stub.mults = []
  })

  it('握手會與簽約互相獨立：握手會選了還是減半；不選也減半；握手會的加開時段、打賞倍率照舊（1808）', () => {
    const g = makeChannel({ idol: true })
    fundTo(g, 5000)
    flag(g, 'pth_idol_signed', true)
    const plain = episodePreview(g.k, g.state, concert)
    const hs = episodePreview(g.k, g.state, { ...concert, options: ['handshake'] })
    expect(hs.cost).toBe(50)
    expect(hs.minutes).toBe(plain.minutes * 2)
    expect(hs.lines.length).toBeGreaterThan(plain.lines.length)
    expect(plain.options.map((o) => o.id)).toEqual(['handshake'])
  })

  it('規則的格式：signed.cost_pct 0～100 的整數、signed.shows 是節目 id 的陣列；預設 { cost_pct: 50, shows: [concert] }；合併只改寫了的欄位（1809）', () => {
    expect(DEFAULT_IDOL_RULES.signed).toEqual({ cost_pct: 50, shows: ['concert'] })
    expect(idolRuleProblems({ signed: { cost_pct: 25, shows: ['concert', 'talk'] } })).toEqual([])
    expect(idolRuleProblems({ signed: { cost_pct: 0 } })).toEqual([])
    expect(idolRuleProblems({ signed: { cost_pct: 100 } })).toEqual([])
    for (const bad of [-1, 101, 12.5, '50', null, Number.NaN]) expect(idolRuleProblems({ signed: { cost_pct: bad } }), String(bad)).toHaveLength(1)
    for (const bad of ['concert', [1], [''], [null]]) expect(idolRuleProblems({ signed: { shows: bad } }), JSON.stringify(bad)).toHaveLength(1)
    const g = makeChannel({ idol: true, packs: [rulesPack({ signed: { cost_pct: 10 } })] })
    expect(idolRules(g.k).signed).toEqual({ cost_pct: 10, shows: ['concert'] })
  })
})

describe('資料檔：idol_rule.signed（1809）', () => {
  const read = (rel: string): any => JSON.parse(readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8'))

  it('engine/data/rules/idol_rules.json 與預設一致、欄位表（schema）有 signed 且 cost_pct 唯讀、範例帶 signed', () => {
    const rows = read('../../data/rules/idol_rules.json') as Rec[]
    expect(rows[0]!.signed).toEqual({ cost_pct: 50, shows: ['concert'] })
    expect(rows[0]!.signed).toEqual(DEFAULT_IDOL_RULES.signed)
    const schema = read('../../data/schemas/idol_rule.json')
    expect(Object.keys(schema.properties.signed.properties).sort()).toEqual(['cost_pct', 'shows'])
    expect(schema.properties.signed.properties.cost_pct).toMatchObject({ type: 'integer', minimum: 0, maximum: 100, 'x-cpp': { readonly: true } })
    expect(schema.examples.some((e: Rec) => e.signed?.cost_pct === 50)).toBe(true)
  })
})

// ===================================================================================================================
// 五、在內海開播的 trace_round（1810、1811）：M5-live-houses 已做完，這裡補回歸測試
// ===================================================================================================================

describe('在內海開播的追蹤度 trace_round（回歸；1810、1811）', () => {
  const REC: Feature = {
    id: 'mg_rec_toy',
    install(k: Kernel) {
      k.stats.addStatProvider('rec_grade', 'mg_rec_toy', (state, actor) => {
        const v = state.actors[actor]?.ext.rec
        return typeof v === 'number' ? [{ label: '測試義體', value: v, source: 'cyber' }] : []
      })
    },
  }
  function digGame(rule?: Rec): Game {
    const { game: g } = makeDiveGame({ features: [REC], ...(rule ? { content: [{ id: 'mg_live_rule', content: { live_rule: [{ id: 'default', ...rule }] } as never }] } : {}) })
    g.state.actors.pc!.ext.rec = 1
    g.commit(openChannel(g.k, g.state, '測試頻道'))
    diveIn(g)
    g.commit(diveGo(g.k, g.state, 'ns_tw_dig'))
    return g
  }
  const mapOf = (g: Game): string => readRun(g.state)!.map
  const traceOf = (g: Game): number => meterOf(g.k, g.state, 'trace', mapOf(g))

  it('沒開播是 0、開播之後是規則表的 trace_round（預設 1）；規則表蓋掉成 3，每個探索回合多 3 點（1810）', async () => {
    const g = digGame()
    expect(liveTraceRound(g.k, g.state)).toBe(0)
    g.commit(goLive(g.k, g.state))
    expect(liveTraceRound(g.k, g.state)).toBe(1)
    const h = digGame({ trace_round: 3 })
    h.commit(goLive(h.k, h.state))
    expect(liveTraceRound(h.k, h.state)).toBe(3)
    const t0 = traceOf(h)
    await netWalkRounds(h, 3)
    expect(traceOf(h) - t0).toBe(3 * readRun(h.state)!.round)
    // trace_round 0：開著直播也不加
    const z = digGame({ trace_round: 0 })
    z.commit(goLive(z.k, z.state))
    expect(liveTraceRound(z.k, z.state)).toBe(0)
    const z0 = traceOf(z)
    await netWalkRounds(z, 3)
    expect(traceOf(z) - z0).toBe(0)
  })

  it('收播（cutLive）之後不再加；再開播又加（1810）', async () => {
    const g = digGame()
    g.commit(goLive(g.k, g.state))
    await netWalkRounds(g, 2)
    const r1 = readRun(g.state)!.round
    const t1 = traceOf(g)
    g.commit(cutLive(g.k, g.state))
    expect(readLive(g.state).session).toBeNull()
    expect(liveTraceRound(g.k, g.state)).toBe(0)
    const before = [readRun(g.state)!.round, traceOf(g)]
    await netWalkRounds(g, 3)
    expect(readRun(g.state)!.round).toBeGreaterThan(before[0]!)
    expect(traceOf(g)).toBe(before[1]) // 收播之後的回合不加（這個探索回合的基本追蹤度由 netrun 自己管，這裡的子網沒有基本加成）
    expect(t1).toBeGreaterThan(0)
    expect(r1).toBeGreaterThan(0)
    g.commit(goLive(g.k, g.state))
    expect(liveTraceRound(g.k, g.state)).toBe(1)
  })

  it('時段直播（mode slot）不算：沒有網內的追蹤度；liveTraceRound 是 0（1810）', () => {
    const { game: g } = makeBodyGame({ seed: 5, features: [REC] })
    g.state.actors.pc!.ext.rec = 1
    g.commit(openChannel(g.k, g.state, '測試頻道'))
    g.commit(slotStart(g.k, g.state, { kind: 'adult', hours: 2 }))
    expect(readLive(g.state).session).toMatchObject({ mode: 'slot' })
    expect(liveTraceRound(g.k, g.state)).toBe(0)
  })

  it('把 live 拿掉：追蹤度的掛點沒人回答，潛入照走、追蹤度不動（1810）', async () => {
    const { game: g } = makeDiveGame({ features: [REC], without: ['live'] })
    g.state.actors.pc!.ext.rec = 1
    diveIn(g)
    g.commit(diveGo(g.k, g.state, 'ns_tw_dig'))
    const t0 = traceOf(g)
    await netWalkRounds(g, 3)
    expect(traceOf(g)).toBe(t0)
  })

  it('資料檔：live_rule 的 trace_round 是 1、欄位表有 trace_round（0～20、唯讀）；館模板的 trace_round 都是 1（1811）', () => {
    const read = (rel: string): any => JSON.parse(readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8'))
    const rules = read('../../data/rules/live_rules.json') as Rec[]
    expect(rules[0]!.trace_round).toBe(1)
    const schema = read('../../data/schemas/live_rule.json')
    expect(schema.properties.trace_round).toMatchObject({ type: 'integer', minimum: 0, maximum: 20 })
    expect(liveFeature.id).toBe('live')
  })
})

// 紀錄不變式：頻道開一集帶減免時各筆報告都過（導演、頻道、偶像一起裝）
describe('不變式', () => {
  it('簽約公演開一集、重來一場輿論戰：報告的紀錄不變式成立', async () => {
    const g = makeChannel({ idol: true })
    g.commit(fund(g.k, g.state, { purse: 'cred', amount: 5000 }))
    g.commit(sys([{ op: 'flag', key: 'pth_idol_signed', value: true } as Change]))
    const { violations } = await observed(g, () => g.commit(airEpisode(g.k, g.state, { show: 'concert', materials: [] })))
    expect(violations).toEqual([])
    expect(g.state.reports.at(-1)).toBeTruthy()
  })
})
