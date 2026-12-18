// 白箱第 2 批（W2-D）：features/director 的錯誤路徑與退路（待處理清單、看窗外、打贏才給、傳聞、長出來的事件的變更）。
// 不變式 4013：見 dev/work/whitebox-2.md 的表（總指揮編號後改成正式號碼）。
// 範圍：dev/work/whitebox-plan.md 第 2 批；起點 dev/reports/whitebox/coverage-0.md（director 分支 91.2%；pendingList 38.9%、ride 73.8%、win 81.2%）。
// 規格：EVENTS 第 3 節（導演、rumor）；UI 3.3（待處理清單）；DISTRICTS 1.2.1、UI 3.14、dev/adr/0030 第六節（看窗外）；dev/adr/0054 第六節（on_win）；
//       SERIES 5.3（rumor 先揭線索）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, GameState, Report } from '../../src'
import { effectCtx } from '../../src'
import type { Game } from '../../src/shell/game'
import { directorOf } from '../../src/features/director'
import { pendingAnswer } from '../../src/features/director/pendingList'
import { windowBlock, windowDraft } from '../../src/features/director/ride'
import { winExtra } from '../../src/features/director/win'
import { CITY_PC, makeWorldGame, passTime, standAt } from '../../src/testkit'

type Rec = Record<string, unknown>

const EV_WAIT = { id: 'ev_wb_wait', name: '排隊的那件', scope: 'street', triggers: ['walk'], text: '有人在等你。', options: [{ id: 'ok', text: '好。', outcomes: { any: [] } }] }
const pack: ContentPack = { id: 'wb_director', content: { event: [EV_WAIT] } } as unknown as ContentPack
const world = (): Game => makeWorldGame({ seed: 4, pc: CITY_PC, content: [pack] }).game
const commit = (g: Game, changes: Change[], action = 'test.setup'): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } } as never)
const withDirector = (g: Game, d: Rec): GameState => ({ ...g.state, ext: { ...g.state.ext, director: d } })
const now = (g: Game): number => (g.state.time.day - 1) * 1440 + g.state.time.hour * 60 + g.state.time.minute

describe('W2-D1 待處理清單（UI 3.3；pending.list 的導演回答）', () => {
  it('開著的內嵌事件（自己寫 scope 是 channel）：kind channel、擋路、沒有期限；排隊的擋住型：不擋路、期限是 until', () => {
    const g = world()
    const t = now(g)
    const s = withDirector(g, {
      open: { id: 'o1', event: 'ev_inline', version: 'v', stage: 0, cast: {}, origin: { by: 'channel' }, inline: { scope: 'channel', name: '直播間的事' } },
      deferred: [{ event: 'ev_wb_wait', scope: 'street', trigger: 'walk', from: t, until: t + 120 }],
    })
    expect(pendingAnswer(g.k, s)).toEqual([
      { id: 'director:open:ev_inline', kind: 'channel', title: '直播間的事', blocking: true, due: null, ref: 'ev_inline' },
      { id: `director:deferred:ev_wb_wait:${t}`, kind: 'event', title: '排隊的那件', blocking: false, due: t + 120, ref: 'ev_wb_wait' },
    ])
  })

  it('排隊的已經過期、或事件內容查不到：不列；什麼都沒有是空的', () => {
    const g = world()
    const t = now(g)
    expect(pendingAnswer(g.k, g.state)).toEqual([])
    const s = withDirector(g, {
      deferred: [
        { event: 'ev_wb_wait', scope: 'street', trigger: 'walk', from: t - 200, until: t },
        { event: 'ev_gone', scope: 'street', trigger: 'walk', from: t, until: t + 60 },
      ],
    })
    expect(pendingAnswer(g.k, s)).toEqual([])
  })

  it('開著的事件寫在資料裡（沒有 inline）：照內容的 scope 與名字', () => {
    const g = world()
    const s = withDirector(g, { open: { id: 'o1', event: 'ev_wb_wait', version: 'v', stage: 0, cast: {}, origin: { by: 'director' } } })
    expect(pendingAnswer(g.k, s)).toEqual([{ id: 'director:open:ev_wb_wait', kind: 'event', title: '排隊的那件', blocking: true, due: null, ref: 'ev_wb_wait' }])
  })
})

describe('W2-D2 看窗外（DISTRICTS 1.2.1；UI 3.14；dev/adr/0030 第六節）', () => {
  const at = { line: 'tw_metro', kind: 'light_rail', stop: 's_market' }
  it('地鐵、公車看不到外面；在月台上（phase 不是 aboard）「車還沒開。」', () => {
    const g = world()
    expect(windowBlock(g.state, { ...at, kind: 'metro' })).toBe('這條線看不到外面。')
    expect(windowBlock(g.state, { ...at, phase: 'platform' })).toBe('車還沒開。')
    expect(windowBlock(g.state, { ...at, phase: 'aboard' })).toBeNull()
    expect(() => windowDraft(g.k, g.state, { ...at, kind: 'bus' })).toThrow('這條線看不到外面。')
  })

  it('看一次：傳聞的區是那一站所在的區、不花時間；同一站同一天第二次擋下；隔天又能看（舊日子的記錄丟掉）', () => {
    const g = world()
    standAt(g, 'tw_market', 'E1')
    const time = { ...g.state.time }
    const d = windowDraft(g.k, g.state, at)
    expect(d.timeline[0]!.data).toMatchObject({ line: 'tw_metro', stop: 's_market', district: 'tw_hive' })
    g.commit(d)
    expect(g.state.time).toEqual(time)
    expect(windowBlock(g.state, at)).toBe('這一站的窗外你已經看過了。')
    expect(windowBlock(g.state, { ...at, stop: 's_tower' })).toBeNull()
    passTime(g, 1440)
    expect(windowBlock(g.state, at)).toBeNull()
    g.commit(windowDraft(g.k, g.state, at))
    expect(directorOf(g.state).looked).toEqual([`tw_metro:s_market:${g.state.time.day}`])
  })

  it('查不到的線或站：傳聞不帶區（照樣聽得到、不丟錯）', () => {
    const g = world()
    const d = windowDraft(g.k, g.state, { line: 'no_line', kind: 'ferry', stop: 'nowhere' })
    expect(d.timeline[0]!.data).toEqual({ line: 'no_line', stop: 'nowhere' })
  })

  it('車上能做的事（transit.ride_uses）：一列「看窗外」，做不到的帶原因', () => {
    const g = world()
    const answers = g.k.hooks.run('transit.ride_uses' as never, { state: g.state, line: 'tw_metro', kind: 'metro', phase: 'aboard', stop: 's_market' } as never) as Array<{ owner: string; result: unknown }>
    expect(answers.find((a) => a.owner === 'director')?.result).toEqual([expect.objectContaining({ id: 'director.window', name: '看窗外', block: '這條線看不到外面。', minutes: 0 })])
  })
})

describe('W2-D3 打贏才給（dev/adr/0054 第六節：做不成的那一筆略過、寫一行，不擋結算）', () => {
  it('輸、沒有 event、on_win 不是陣列：都不給', () => {
    const g = world()
    expect(winExtra(g.k, g.state, { event: 'ev', on_win: [{ kind: 'flag', key: 'x', value: true }] }, 'lose')).toBeUndefined()
    expect(winExtra(g.k, g.state, { on_win: [{ kind: 'flag', key: 'x', value: true }] }, 'win')).toBeUndefined()
    expect(winExtra(g.k, g.state, { event: 'ev', on_win: 'flag' }, 'win')).toBeUndefined()
    expect(winExtra(g.k, g.state, { event: 'ev', on_win: [] }, 'win')).toBeUndefined()
  })

  it('一筆做不成、一筆做得成：做得成的照給，做不成的寫一行「打贏了該給的…沒給成」', () => {
    const g = world()
    const out = winExtra(g.k, g.state, { event: 'ev', on_win: [{ kind: 'flag', key: 'wb_won', value: true }, { kind: 'cash', amount: 'lots' }] }, 'win')!
    expect(out.changes).toContainEqual(expect.objectContaining({ op: 'flag', key: 'wb_won' }))
    expect(out.lines.some((l) => l.startsWith('打贏了該給的 cash 沒給成：'))).toBe(true)
  })

  it('全部做不成：只有說明行，沒有變更', () => {
    const g = world()
    const out = winExtra(g.k, g.state, { event: 'ev', on_win: [{ kind: 'cash', amount: 'lots' }] }, 'win')!
    expect(out.changes).toEqual([])
    expect(out.lines).toHaveLength(1)
  })
})

describe('W2-D4 效果 rumor 的格式（EVENTS 第 3 節的表）', () => {
  it('多一欄、text 空白、text 超過 80 字、district 空白、查不到的區：都是錯誤', () => {
    const g = world()
    const errs = (e: Rec): string => g.k.effects.resolve([{ kind: 'rumor', ...e }] as never, effectCtx(g.k, g.state, { source: 'builtin' })).errors.join('\n')
    expect(errs({ who: 1 })).toMatch(/who：沒有這個欄位/)
    expect(errs({ text: ' ' })).toMatch(/text 要是非空的一句話/)
    expect(errs({ text: '字'.repeat(81) })).toMatch(/text 最多 80 字/)
    expect(errs({ district: '' })).toMatch(/district 要是區的 id/)
    expect(errs({ district: 'tw_nowhere' })).toMatch(/查不到區 tw_nowhere/)
    expect(errs({ text: '聽說碼頭今晚有貨。', district: 'tw_hive' })).toBe('')
  })
})

describe('W2-D5 導演專用的三種變更（EVENTS 2.4 event_seed；director.seed／unseed／save）', () => {
  it('同一件長兩次只記一次；拿掉沒有的不動；格式錯誤整份不套；save 保留現況的 seeded', () => {
    const g = world()
    commit(g, [{ op: 'director.seed', id: 'ev_wb_wait', since: 5 } as Change, { op: 'director.seed', id: 'ev_wb_wait', since: 9 } as Change])
    expect(directorOf(g.state).seeded).toEqual([{ id: 'ev_wb_wait', since: 5 }])
    commit(g, [{ op: 'director.unseed', id: 'ev_other' } as Change])
    expect(directorOf(g.state).seeded).toEqual([{ id: 'ev_wb_wait', since: 5 }])
    expect(() => commit(g, [{ op: 'director.seed', id: '', since: 1.5 } as Change])).toThrow(/id 要是事件的 id[\s\S]*since 要是總分鐘/)
    expect(() => commit(g, [{ op: 'director.unseed', id: '' } as Change])).toThrow(/id 要是事件的 id/)
    expect(() => commit(g, [{ op: 'director.save', value: 'x' } as never])).toThrow(/value 要是導演的狀態/)
    commit(g, [{ op: 'director.save', value: { seen: { ev_x: 2 }, seeded: [{ id: 'ev_lost', since: 1 }] } } as Change])
    expect(directorOf(g.state).seen).toEqual({ ev_x: 2 })
    expect(directorOf(g.state).seeded).toEqual([{ id: 'ev_wb_wait', since: 5 }])
    commit(g, [{ op: 'director.unseed', id: 'ev_wb_wait' } as Change])
    expect(directorOf(g.state).seeded).toBeUndefined()
  })
})
