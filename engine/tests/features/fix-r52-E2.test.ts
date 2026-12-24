// r52 甲的引擎部分（dev/work/fix-r52.md E2）：3 輿論戰的一句說明、4 舊存檔的人情補名字、7 大失敗的那一班不問升階、9 同一句閒話、10 打開又關掉不記。
// 1 在 tests/shell/fix-r52-E2-requests.test.ts；2 在 M1b-skill-gunner-broker.test.ts、abilities-m1b.whitebox.test.ts。
import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, GameState, ReportDraft } from '../../src'
import { buzzList } from '../../src'
import { openEventOf } from '../../src/features/director'
import { favorWho, favorsFeature, favorsOf } from '../../src/features/favors'
import { buzzChanges } from '../../src/features/live/buzz'
import { importanceOf, npcsFeature } from '../../src/features/npcs'
import { modText } from '../../src/features/opinion/describe'
import { jobStateOf, shift } from '../../src/features/work'
import type { JobEntry } from '../../src/features/work'
import { arrive } from '../../src/features/world'
import { CITY_PC, makeActor, makeCityGame, makeGame, makeWorldGame } from '../../src/testkit'

type Rec = Record<string, any>
const draft = (o: Partial<ReportDraft>): ReportDraft => ({ kind: 'system', action: 'x', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '一件事。' }, ...o }) as ReportDraft

describe('3：輿論戰的一句說明不直接印 id', () => {
  const { game: g } = makeCityGame()
  const m = (o: Rec): string => modText(g.k, o as never)
  it('損失減半寫量表的名字；對手的行動寫行動的名字', () => {
    expect(m({ kind: 'out_half', what: 'popularity' })).toBe('人氣的損失減半')
    expect(m({ kind: 'shield', what: ['lawyer', 'takedown', 'mute'], n: 1 })).toBe('抵銷對手的律師函、下架、降流 1 次')
  })
  it('查不到名字的 id 用白話；本來就寫中文的照寫', () => {
    expect(m({ kind: 'out_half', what: 'no_such' })).toBe('戰役外的損失減半')
    expect(m({ kind: 'out_half', what: '錢' })).toBe('錢的損失減半')
    expect(m({ kind: 'shield', what: ['no_such'], n: 2 })).toBe('抵銷對手的行動 2 次')
  })
})

describe('4：舊存檔的人情補名字', () => {
  const T = { day: 9, hour: 20, minute: 13 }
  const fav = (o: Rec = {}): Rec => ({ id: 'fv_1', who: 'tmp_50_a', size: 'small', at: { ...T }, ...o })
  const world = () => makeGame({
    features: [npcsFeature, favorsFeature], content: [{ id: 'f', content: { npc: [{ id: 'npc_pen', name: '潘妮', kind: 'citizen' }] } } as never],
    actors: [makeActor({ id: 'npc_pen', name: '潘妮', role: 'npc' })],
  }).game
  type G = ReturnType<typeof world>
  /** 用 edit 改一份狀態，存檔再讀進來。 */
  const reload = (edit: (s: GameState) => void): G => {
    const a = world()
    edit(a.state)
    const b = world()
    expect(b.load(a.save())).toBeNull()
    return b
  }
  const setFavors = (s: GameState, to: Rec[], by: Rec[] = []): void => { s.ext.favors = { owed_to_pc: to, owed_by_pc: by, seq: to.length + by.length } }
  const archive = (s: GameState, entries: Array<{ summary: string; time?: Rec }>): void => {
    s.logArchive = { entries: entries.map((e, i) => ({ id: `r${900 + i}`, kind: 'event', time: e.time ?? { start: T, end: T }, location: {}, summary: e.summary })), usage: { requests: 0, input: 0, output: 0 } } as never
  }
  const who = (g: G, i = 0): string => favorWho(g.k, g.state, favorsOf(g.state).owed_to_pc[i]!)

  it('從那一刻的封存紀錄補回來；補過之後再讀不動', () => {
    const g = reload((s) => { setFavors(s, [fav()]); archive(s, [{ summary: '幫對方把貨藏好（成功）。人情：馮瑞芝欠你一個小人情。' }]) })
    expect(favorsOf(g.state).owed_to_pc).toEqual([fav({ name: '馮瑞芝' })])
    const n = g.state.reports.length
    const again = world()
    expect(again.load(g.save())).toBeNull()
    expect(again.state.reports).toHaveLength(n)
  })

  it('從快照裡的報告補回來（照代號認，不看時間）', () => {
    const g = reload((s) => {
      const old = world()
      old.commit(draft({ changes: [{ op: 'actor.add', actor: makeActor({ id: 'tmp_50_a', name: '馮瑞芝', role: 'npc' }) }] as never }))
      delete old.state.actors.tmp_50_a
      setFavors(s, [fav()])
      s.snapshots = [{ id: 's1', kind: 'opinion', label: '之前', raw: old.save() }]
    })
    expect(who(g)).toBe('馮瑞芝')
  })

  it('你欠的那一邊也補；固定的人、已經有名字的不動', () => {
    const g = reload((s) => {
      setFavors(s, [fav({ who: 'npc_pen' }), fav({ id: 'fv_2', who: 'tmp_1_b', name: '阿菊' })], [fav({ id: 'fv_3', who: 'tmp_60_a' })])
      archive(s, [{ summary: '人情：你欠老洪一個小人情。' }])
    })
    expect(favorsOf(g.state).owed_to_pc).toEqual([fav({ who: 'npc_pen' }), fav({ id: 'fv_2', who: 'tmp_1_b', name: '阿菊' })])
    expect(favorsOf(g.state).owed_by_pc).toEqual([fav({ id: 'fv_3', who: 'tmp_60_a', name: '老洪' })])
  })

  it('讀檔補過之後，回到舊的快照，名字還在', () => {
    const g = reload((s) => {
      setFavors(s, [fav()])
      const old = world()
      setFavors(old.state, [fav()])
      s.snapshots = [{ id: 's1', kind: 'entry', label: '之前', raw: old.save() }]
      archive(s, [{ summary: '人情：馮瑞芝欠你一個小人情。' }])
    })
    expect(who(g)).toBe('馮瑞芝')
    g.commit(draft({ rewind: { kind: 'entry', summary: '回去。' } }))
    expect(who(g)).toBe('馮瑞芝')
  })

  it('找不到、或同一刻有兩個人分不出是誰：不補，給玩家看的寫白話、不露代號', () => {
    const none = reload((s) => setFavors(s, [fav()], [fav({ id: 'fv_2', who: 'tmp_9_a' })]))
    expect(who(none)).toBe('某個你幫過的人')
    expect(favorWho(none.k, none.state, favorsOf(none.state).owed_by_pc[0]!)).toBe('某個幫過你的人')
    const two = reload((s) => { setFavors(s, [fav()]); archive(s, [{ summary: '人情：甲欠你一個小人情。' }, { summary: '人情：乙欠你一個小人情。' }]) })
    expect(who(two)).toBe('某個你幫過的人')
    // 別的時刻、別的大小、寫著代號的都不算
    const off = reload((s) => { setFavors(s, [fav()]); archive(s, [{ summary: '人情：甲欠你一個中人情。' }, { summary: '人情：tmp_50_a欠你一個小人情。' }, { summary: '人情：乙欠你一個小人情。', time: { start: { ...T, day: 8 }, end: { ...T, day: 8 } } }]) })
    expect(who(off)).toBe('某個你幫過的人')
  })
})

describe('7：大失敗的那一班不問升階', () => {
  const JOB = { id: 'j_r52', name: '顧店', facility: 'fac_shop', district: 'tw_hive', wage: 10, pay: 'cash', employer: 'npc_tw_friend', check: { attr: 'body', dc: 40 }, stages: [{ name: '店員', mult: 1 }, { name: '副店長', mult: 1.5, need: { hours: 4, affinity: 1 } }] }
  it('那一班不問；下一班沒搞砸、條件還成立就問', () => {
    const g = makeWorldGame({ content: [{ id: 'r52', content: { job: [structuredClone(JOB)] } as unknown as ContentPack['content'] }], seed: 5, pc: CITY_PC }).game
    g.commit(arrive(g.k, g.state, 'tw_market', 'F1'))
    g.commit(draft({ changes: [{ op: 'meter', kind: 'affinity', key: 'npc_tw_friend', set: 50 }] as Change[] }))
    const [bad] = g.commit(shift(g.k, g.state, 'j_r52', 4))
    expect(bad!.outcome.result).toBe('fumble')
    expect(openEventOf(g.state)).toBeNull()
    expect(jobStateOf(g.state, 'j_r52').asked).toBe(false)
    const job = g.k.content.get<JobEntry>('job', 'j_r52') as Rec
    job.check.dc = 1
    const [good] = g.commit(shift(g.k, g.state, 'j_r52', 2))
    expect(good!.outcome.result).not.toBe('fumble')
    expect(openEventOf(g.state)?.event).toBe('work_promote_j_r52_2')
  })
})

describe('9：同一句直播的閒話還在傳時不再放一則', () => {
  const world = () => makeCityGame().game
  const say = (g: ReturnType<typeof world>, o: Rec = {}): number => {
    const c = buzzChanges(g.k, g.state, { heat: 1, text: '夜凪的直播很熱，有人在傳。', ...o })
    if (c.length > 0) g.commit(draft({ changes: c }))
    return c.length
  }
  it('還在傳的不重複；字不一樣、已經沒人傳了的照放', () => {
    const g = world()
    expect(say(g)).toBe(1)
    expect(say(g)).toBe(0)
    expect(say(g, { text: '夜凪的直播爆了，整個城都在傳。', heat: 2 })).toBe(1)
    expect(buzzList(g.state, { pc: true })).toHaveLength(2)
    g.commit(draft({ changes: [{ op: 'time', minutes: 7 * 1440 }] as Change[] }))
    expect(say(g)).toBe(1)
  })
})

describe('10：只是打開又關掉不記共同記憶', () => {
  const { game: g } = makeCityGame()
  const w = (action: string, o: Partial<ReportDraft> = {}): number => importanceOf(g.k, g.state, draft({ kind: 'event', action, ...o }), [])
  it('任務點打開、先放著、開頭答現在不管、戰敗事件選看或不看：不記', () => {
    for (const a of ['quest.open', 'quest.leave', 'quest.skip', 'defeat.skip']) expect(w(a), a).toBe(0)
    expect(w('defeat.view', { outcome: { result: 'view', summary: '你選擇看完戰敗事件。' } })).toBe(0)
  })
  it('真的發生的照記：開頭寫在這一份的戰敗事件、任務線開始、任務點做完、事件的結果', () => {
    expect(w('defeat.view', { outcome: { result: 'defeat', summary: '你醒來的時候人在巷子裡。' } })).toBe(1)
    for (const a of ['quest.start', 'quest.act', 'event.close']) expect(w(a), a).toBe(1)
    expect(w('quest.node', { timeline: [{ layer: 'meat', text: 'x', tag: 'quest.node', data: { quest: 'q', node: 'n' } }] })).toBe(2)
  })
})
