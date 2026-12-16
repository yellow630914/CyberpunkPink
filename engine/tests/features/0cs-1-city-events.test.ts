// 驗收測試（目前會失敗）：0cs-1A 城市的大事的引擎（features/cityevent 還沒有）。
// 工單：dev/work/0cs-1-city-events.md（「1A 引擎」的驗收 1～8；名稱與語意照該檔「介面（0cs 第 0 波定）」）。
// 不變式 3653～3654：同一件大事同時只在一個階段（預告或進行中）；state.flags 的 city_event:* 與 state.ext.cityevent 一致（預告的旗標加 soon_flags 只在預告中立）。
// 1A 做完搬到 engine/tests/features/0cs-1-city-events.test.ts。整張的驗收（讀正式包）在 0cs-1-city-events.pack.test.ts。
//
// 都用 makeWorldGame（全部功能）：1A 把 cityeventFeature 加進 features/index.ts 之後它就在裡面，這裡不再另外加（會重複註冊）。
// 時間軸（第 1 天 08:00 開局；每天 08:00 跨日是一拍，D 是那一天）：
//   第 1 天立旗標 → 第 2 天那一拍預告（soon = { at: 2, starts: 5 }）→ 第 5 天那一拍進行中（on = { from: 5, until: 7 }）→ 第 7 天那一拍結束（last = 7）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Effect, Report } from '../../src'
import { ContentError, districtStates } from '../../src'
import type { Game } from '../../src/shell/game'
import { cityEventsView, readCityEvents } from '../../src/features/cityevent'
import { deadlineView, questUses } from '../../src/features/quest'
import { endTurn, readWar } from '../../src/features/opinion'
import { feedView } from '../../src/features/social'
import { CITY_PC, OPINION_SETUPS, makeWorldGame, passTime, roundTrip, standAt, stateHash } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 假資料 ----

/** 測試自己的區域狀態（不被每週隨機抽到）。 */
const FEST = { id: 'cs_fest', name: '測試的祭典', text: '街上在辦祭典。', days: [1, 14], weight: 0 }
/** 旗標開始的一件：預告 3 天、進行 2 天、冷卻 10 天；蜂巢加測試的祭典；輿論卡 city_festival。 */
const PARADE = {
  id: 'cs_parade', name: '測試遊行', text: '整條街在遊行。', notice: '{name}再過 {days} 天就要開始。',
  announce_days: 3, days: 2, districts: ['tw_hive'], states: [{ state: 'cs_fest', district: 'tw_hive' }],
  start: { when: { kind: 'flag', key: 'cs_go' } }, cooldown_days: 10, opinion_card: 'city_festival',
}
/** 天數是範圍、開始要擲機率（決定性用）。 */
const DICE = { id: 'cs_dice', name: '擲骰的大事', text: '說不準哪天來。', announce_days: 1, days: [1, 5], start: { when: { kind: 'flag', key: 'cs_dice_go' }, chance: 0.5 }, cooldown_days: 3 }
/** 固定週期：第 2 天起每 10 天預告一次；預告期間另外立一個旗標（像緋夜祭的 hiyasai_eve）。 */
const CYCLE = { id: 'cs_cycle', name: '週期的大事', text: '又到了。', announce_days: 2, days: 3, start: { every_days: 10, first_day: 2 }, cooldown_days: 0, soon_flags: ['city_event:cs_cycle_eve'] }
/** 預告也立同一個旗標（像理事會年會 council）：條件要讀狀態，不能只看旗標。 */
const MEET = { id: 'cs_meet', name: '年會', text: '大人物都來了。', announce_days: 2, days: 1, start: { when: { kind: 'flag', key: 'cs_meet_go' } }, soon_flags: ['city_event:cs_meet'] }

const pack = (events: Rec[], more: Rec = {}): ContentPack => ({ id: 'cs_events', content: { district_state: [FEST], city_event: events, ...more } } as unknown as ContentPack)
const world = (events: Rec[] = [PARADE], o: { seed?: number; more?: Rec } = {}): Game =>
  // pc: CITY_PC 帶橋參數：工廠做的主角沒有走建角，第一次讀檔會被補一份 save.repair，roundTrip 前後的狀態就不一樣
  makeWorldGame({ ...(o.seed !== undefined ? { seed: o.seed } : {}), pc: CITY_PC as never, content: [pack(events, o.more)] }).game

const commit = (g: Game, changes: Change[], action = 'test.setup'): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } })
const flag = (g: Game, key: string, value = true): void => { commit(g, [{ op: 'flag', key, value } as Change]) }
function effects(g: Game, list: Effect[], source: 'builtin' | 'ai' = 'builtin') {
  return g.k.effects.resolve(list, { state: g.state, stats: g.k.stats, rules: g.state.rules, source } as never)
}
const apply = (g: Game, list: Effect[]): Report[] => {
  const r = effects(g, list)
  expect(r.errors).toEqual([])
  return commit(g, r.changes, 'event.test')
}
/** 過到第 day 天 09:00（一天一天過）。 */
function toDay(g: Game, day: number): void {
  while (g.state.time.day < day) passTime(g, 1440)
  if (g.state.time.hour < 9) passTime(g, (9 - g.state.time.hour) * 60 - g.state.time.minute)
}
const phase = (g: Game, id: string): string | null => cityEventsView(g.k, g.state).find((e) => e.id === id)?.phase ?? null
const cond = (g: Game, c: Rec): boolean => g.k.conditions.test({ kind: 'city_event', ...c } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as never)
const on = (g: Game, key: string): boolean => g.state.flags[key] === true
const actions = (g: Game): string[] => g.state.reports.map((r) => r.action ?? '')

/** 不變式 3653～3654：一件大事只在一個階段；旗標與 ext 一致。 */
function checkInvariant(g: Game): void {
  const s = readCityEvents(g.state)
  const allowed = new Set<string>()
  for (const id of Object.keys(s.soon)) {
    expect(s.on[id], `${id} 同時在預告與進行中`).toBeUndefined()
    expect(on(g, `city_event:${id}:soon`), `${id} 預告中卻沒有 :soon 旗標`).toBe(true)
    allowed.add(`city_event:${id}:soon`)
    const def = g.k.content.get('city_event', id) as { soon_flags?: string[] } | undefined
    for (const f of def?.soon_flags ?? []) {
      expect(on(g, f), `${id} 預告中卻沒有 ${f}`).toBe(true)
      allowed.add(f)
    }
  }
  for (const id of Object.keys(s.on)) {
    expect(on(g, `city_event:${id}`), `${id} 進行中卻沒有旗標`).toBe(true)
    expect(on(g, `city_event:${id}:soon`), `${id} 進行中還留著 :soon`).toBe(false)
    allowed.add(`city_event:${id}`)
  }
  for (const [key, v] of Object.entries(g.state.flags)) {
    if (v === true && key.startsWith('city_event:')) expect(allowed.has(key), `${key} 立著，但沒有對應的大事在預告或進行中`).toBe(true)
  }
}

// ===================================================================================================================

describe('1. 推進：預告 → 進行中 → 結束 → 冷卻', () => {
  it('立旗標過一天預告（:soon、視圖 soon、剩 3 天）；再三天進行中（旗標、區域狀態 source city）；過完 days 結束、旗標清掉；冷卻中不再開', () => {
    const g = world()
    expect(readCityEvents(g.state)).toEqual({ soon: {}, on: {}, last: {} })
    flag(g, 'cs_go')
    toDay(g, 2)
    expect(readCityEvents(g.state).soon.cs_parade).toEqual({ at: 2, starts: 5 })
    expect(on(g, 'city_event:cs_parade:soon')).toBe(true)
    expect(on(g, 'city_event:cs_parade')).toBe(false)
    expect(cityEventsView(g.k, g.state)).toEqual([{ id: 'cs_parade', name: '測試遊行', text: '整條街在遊行。', phase: 'soon', days_left: 3, districts: ['tw_hive'] }])
    expect(actions(g)).toContain('cityevent.soon')
    checkInvariant(g)

    toDay(g, 4)
    expect(phase(g, 'cs_parade')).toBe('soon')
    toDay(g, 5)
    expect(readCityEvents(g.state).on.cs_parade).toEqual({ from: 5, until: 7 })
    expect(readCityEvents(g.state).soon.cs_parade).toBeUndefined()
    expect(on(g, 'city_event:cs_parade')).toBe(true)
    expect(on(g, 'city_event:cs_parade:soon')).toBe(false)
    expect(cityEventsView(g.k, g.state)).toEqual([{ id: 'cs_parade', name: '測試遊行', text: '整條街在遊行。', phase: 'on', days_left: 2, districts: ['tw_hive'] }])
    const fest = districtStates(g.k, g.state, 'tw_hive').find((s) => s.id === 'cs_fest')
    expect(fest).toBeDefined()
    expect(fest!.source).toBe('city')
    expect(districtStates(g.k, g.state, 'tw_rust').some((s) => s.id === 'cs_fest')).toBe(false)
    expect(actions(g)).toContain('cityevent.start')
    checkInvariant(g)

    toDay(g, 7)
    expect(readCityEvents(g.state)).toEqual({ soon: {}, on: {}, last: { cs_parade: 7 } })
    expect(on(g, 'city_event:cs_parade')).toBe(false)
    expect(on(g, 'city_event:cs_parade:soon')).toBe(false)
    expect(cityEventsView(g.k, g.state)).toEqual([])
    expect(actions(g)).toContain('cityevent.end')
    checkInvariant(g)

    // 冷卻 10 天：第 16 天還不開（16 − 7 < 10）；第 17 天那一拍旗標還立著，重新預告
    toDay(g, 16)
    expect(phase(g, 'cs_parade')).toBeNull()
    toDay(g, 17)
    expect(phase(g, 'cs_parade')).toBe('soon')
    checkInvariant(g)
  })

  it('報告帶觸發點 city_event（where: { event, phase }），讓事件接得上「大事開始那天」', () => {
    const g = world()
    flag(g, 'cs_go')
    toDay(g, 7)
    const trig = (action: string) => g.state.reports.find((r) => r.action === action)?.triggers ?? []
    expect(trig('cityevent.soon')).toContainEqual({ point: 'city_event', where: { event: 'cs_parade', phase: 'soon' } })
    expect(trig('cityevent.start')).toContainEqual({ point: 'city_event', where: { event: 'cs_parade', phase: 'on' } })
    expect(trig('cityevent.end')).toContainEqual({ point: 'city_event', where: { event: 'cs_parade', phase: 'end' } })
  })

  it('固定週期（every_days、first_day）：第 2 天預告、第 4 天進行中、第 7 天結束、第 12 天再預告；soon_flags 只在預告中立；60 天裡每天都守不變式', () => {
    const g = world([CYCLE])
    const seen: Record<number, string | null> = {}
    for (let d = 2; d <= 60; d++) {
      toDay(g, d)
      seen[d] = phase(g, 'cs_cycle')
      checkInvariant(g)
      if (seen[d] === 'soon') expect(on(g, 'city_event:cs_cycle_eve')).toBe(true)
      else expect(on(g, 'city_event:cs_cycle_eve')).toBe(false)
    }
    expect([seen[2], seen[3], seen[4], seen[6], seen[7], seen[11], seen[12], seen[14]]).toEqual(['soon', 'soon', 'on', 'on', null, null, 'soon', 'on'])
  })

  it('預告也立同一個旗標的（像 council）：預告中旗標 city_event:cs_meet 立著，但條件 phase on 不成立（條件讀 ext，不讀旗標）', () => {
    const g = world([MEET])
    flag(g, 'cs_meet_go')
    toDay(g, 2)
    expect(phase(g, 'cs_meet')).toBe('soon')
    expect(on(g, 'city_event:cs_meet')).toBe(true)
    expect(cond(g, { event: 'cs_meet' })).toBe(false)
    expect(cond(g, { event: 'cs_meet', phase: 'soon' })).toBe(true)
    checkInvariant(g)
    toDay(g, 4)
    expect(cond(g, { event: 'cs_meet' })).toBe(true)
    checkInvariant(g)
  })
})

describe('2. 決定性', () => {
  it('同一個種子、同一串輸入：兩次跑出一樣的開始日與天數；天數落在 [1, 5]', () => {
    const run = (seed: number) => {
      const g = world([DICE], { seed })
      flag(g, 'cs_dice_go')
      const log: string[] = []
      for (let d = 2; d <= 40; d++) {
        toDay(g, d)
        const s = readCityEvents(g.state)
        log.push(`${d}:${s.soon.cs_dice ? 'soon' : s.on.cs_dice ? `on${s.on.cs_dice.until - s.on.cs_dice.from}` : '-'}`)
        if (s.on.cs_dice) {
          const len = s.on.cs_dice.until - s.on.cs_dice.from
          expect(len).toBeGreaterThanOrEqual(1)
          expect(len).toBeLessThanOrEqual(5)
        }
      }
      return log
    }
    const a = run(11)
    expect(run(11)).toEqual(a)
    // 機率 0.5、冷卻 3：40 天裡一定開過（用來確認上面不是全空）
    expect(a.some((x) => x.includes('on'))).toBe(true)
  })
})

describe('3. 效果 city_event', () => {
  it('內建的效果開出預告（delay_days 預設等於 announce_days）；已經在預告、進行中或冷卻中再開什麼都不做；AI 不能用', () => {
    const g = world()
    apply(g, [{ kind: 'city_event', id: 'cs_parade' } as Effect])
    expect(readCityEvents(g.state).soon.cs_parade).toEqual({ at: 1, starts: 4 })
    expect(on(g, 'city_event:cs_parade:soon')).toBe(true)
    // 效果開的預告也有一份 cityevent.soon（report.after 補的），動態牆與觸發點照樣接得上
    expect(actions(g)).toContain('cityevent.soon')
    checkInvariant(g)
    // 已經在預告：沒有變更
    const again = effects(g, [{ kind: 'city_event', id: 'cs_parade' } as Effect])
    expect(again.errors).toEqual([])
    commit(g, again.changes, 'event.test')
    expect(readCityEvents(g.state).soon.cs_parade).toEqual({ at: 1, starts: 4 })
    // AI 與玩家要的結果不能用（ai: false）
    expect(g.k.effects.aiKinds()).not.toContain('city_event')
    expect(effects(g, [{ kind: 'city_event', id: 'cs_parade' } as Effect], 'ai').errors).not.toEqual([])
  })

  it('delay_days：明天就開始；end: true 提早結束（記 last、旗標清掉），之後冷卻中再開什麼都不做', () => {
    const g = world()
    apply(g, [{ kind: 'city_event', id: 'cs_parade', delay_days: 1 } as Effect])
    expect(readCityEvents(g.state).soon.cs_parade).toEqual({ at: 1, starts: 2 })
    toDay(g, 2)
    expect(phase(g, 'cs_parade')).toBe('on')
    apply(g, [{ kind: 'city_event', id: 'cs_parade', end: true } as Effect])
    expect(readCityEvents(g.state)).toEqual({ soon: {}, on: {}, last: { cs_parade: 2 } })
    expect(on(g, 'city_event:cs_parade')).toBe(false)
    apply(g, [{ kind: 'city_event', id: 'cs_parade' } as Effect])
    expect(readCityEvents(g.state).soon).toEqual({})
    checkInvariant(g)
  })

  it('格式：查不到的大事、delay_days 超出 0～14 是格式錯誤', () => {
    const g = world()
    expect(effects(g, [{ kind: 'city_event', id: 'cs_nosuch' } as Effect]).errors).not.toEqual([])
    expect(effects(g, [{ kind: 'city_event', id: 'cs_parade', delay_days: 15 } as Effect]).errors).not.toEqual([])
  })
})

describe('4. 條件 city_event 與任務的期限', () => {
  it('三種 phase；event 可以是陣列（任一個）', () => {
    const g = world([PARADE, MEET])
    expect(cond(g, { event: 'cs_parade', phase: 'any' })).toBe(false)
    flag(g, 'cs_go')
    toDay(g, 2)
    expect([cond(g, { event: 'cs_parade', phase: 'soon' }), cond(g, { event: 'cs_parade' }), cond(g, { event: 'cs_parade', phase: 'any' })]).toEqual([true, false, true])
    toDay(g, 5)
    expect([cond(g, { event: 'cs_parade', phase: 'soon' }), cond(g, { event: 'cs_parade', phase: 'on' }), cond(g, { event: 'cs_parade', phase: 'any' })]).toEqual([false, true, true])
    expect(cond(g, { event: ['cs_meet', 'cs_parade'] })).toBe(true)
    expect(cond(g, { event: ['cs_meet'] })).toBe(false)
    toDay(g, 7)
    expect(cond(g, { event: 'cs_parade', phase: 'any' })).toBe(false)
  })

  it('條件的格式：查不到的大事、phase 寫錯是載入錯誤', () => {
    const bad = (when: Rec) => () => world([{ ...PARADE, start: { when } }])
    expect(bad({ kind: 'city_event', event: 'cs_nosuch' })).toThrow(ContentError)
    expect(bad({ kind: 'city_event', event: 'cs_parade', phase: 'later' })).toThrow(ContentError)
  })

  it('quest 的期限 { kind: city_event }：大事進行中任務點開著、預告中與結束後關著；deadlineView 帶大事的名字；W30 不再出現', () => {
    const QUEST = {
      id: 'fx_cs', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'block', block: 'tw_market' },
      nodes: [
        { id: 'd', title: '大事那幾天', kind: 'story', at: { where: 'block', block: 'tw_market' }, deadline: { kind: 'city_event', event: 'cs_parade', on_expire: 'wait' }, success: { text: '做完了。' } },
        { id: 'zz', title: '終點', kind: 'story', at: { where: 'block', block: 'tw_yard' }, requires: { flags: ['fx_cs_never'] }, success: { complete: true } },
      ],
      endings: [{ id: 'done', title: '完成' }],
    }
    const g = world([PARADE], { more: { quest: [QUEST] } })
    expect(g.loadReport.warnings.map((w) => w.msg).filter((m) => m.includes('W30'))).toEqual([])
    apply(g, [{ kind: 'start_quest', quest: 'fx_cs' } as Effect])
    standAt(g, 'tw_market', 'E1')
    const names = () => questUses(g.k, g.state, 'block').map((u) => u.name)
    const dl = { kind: 'city_event' as const, events: ['cs_parade'], wait: true, outcome: null }
    const view = () => deadlineView(g.k, g.state, { clocks: {}, expired: {} } as never, 'd', dl as never)
    flag(g, 'cs_go')
    toDay(g, 2)
    expect(names()).not.toContain('任務：大事那幾天')
    expect(view()).toBeNull()
    toDay(g, 5)
    expect(names()).toContain('任務：大事那幾天')
    expect(view()).toEqual({ kind: 'city_event', event_name: '測試遊行', urgent: false })
    toDay(g, 7)
    expect(names()).not.toContain('任務：大事那幾天')
    expect(view()).toBeNull()
  })
})

describe('5. 輿論戰的城市事件卡（掛鉤 opinion.city）', () => {
  /** 全城的大事（不寫區：輿論戰的世界不一定有蜂巢）。 */
  const ON_NOW = (id: string, card: string) => ({ id, name: id, text: '城裡出了大事。', announce_days: 0, days: 14, opinion_card: card })
  const opinionGame = (events: Rec[]) => OPINION_SETUPS.basic({ content: [{ id: 'cs_events', content: { city_event: events } } as unknown as ContentPack] })

  it('大事進行中：每一回合翻到它的 opinion_card；同時兩件照 id 排序取第一件', () => {
    const t = opinionGame([ON_NOW('cs_b', 'city_festival'), ON_NOW('cs_a', 'city_scandal')])
    const g = t.game
    apply(g, [{ kind: 'city_event', id: 'cs_a', delay_days: 0 } as Effect, { kind: 'city_event', id: 'cs_b', delay_days: 0 } as Effect])
    passTime(g, 1440)
    expect(cityEventsView(g.k, g.state).map((e) => [e.id, e.phase])).toEqual([['cs_a', 'on'], ['cs_b', 'on']])
    // 回答多一個 index（處理函式的序號），只比誰回的與回了什麼
    const answers = (g.k.hooks.run('opinion.city' as never, { state: g.state } as never) as unknown as Array<{ owner: string; result: unknown }>).map(({ owner, result }) => ({ owner, result }))
    expect(answers).toContainEqual({ owner: 'cityevent', result: { card: 'city_scandal' } })
    g.launch('opinion', t.setup!)
    expect(readWar(g.state)!.city).toBe('city_scandal')
    g.commit(endTurn(g.k, g.state))
    expect(readWar(g.state)!.city).toBe('city_scandal')
  })

  it('沒有大事（或大事沒寫 opinion_card）：照舊抽，回答是空的', () => {
    const t = opinionGame([{ ...ON_NOW('cs_a', 'city_scandal'), opinion_card: undefined }])
    const g = t.game
    apply(g, [{ kind: 'city_event', id: 'cs_a', delay_days: 0 } as Effect])
    passTime(g, 1440)
    const answers = g.k.hooks.run('opinion.city' as never, { state: g.state } as never) as Array<{ owner: string; result: unknown }>
    expect(answers.filter((a) => a.result !== undefined)).toEqual([])
    g.launch('opinion', t.setup!)
    expect(readWar(g.state)!.city).toBeTruthy()
  })
})

describe('6. 載入', () => {
  it('start.when 寫錯、states.state 查不到、opinion_card 查不到（opinion 在時）、announce_days 超出 0～14、沒寫 districts 又沒寫 state.district → ContentError', () => {
    const bad = (patch: Rec) => () => world([{ ...PARADE, ...patch }])
    expect(bad({ start: { when: { kind: 'no_such_condition' } } })).toThrow(ContentError)
    expect(bad({ states: [{ state: 'cs_nosuch', district: 'tw_hive' }] })).toThrow(/cs_nosuch/)
    expect(bad({ opinion_card: 'city_nosuch' })).toThrow(/city_nosuch/)
    expect(bad({ announce_days: 15 })).toThrow(ContentError)
    expect(bad({ days: [3, 1] })).toThrow(ContentError)
    expect(bad({ districts: undefined, states: [{ state: 'cs_fest' }] })).toThrow(ContentError)
  })

  it('動態牆：預告那天一則城市傳聞（source rumor，字是 notice）；開始那天一則（字是 text）', () => {
    const g = world()
    flag(g, 'cs_go')
    toDay(g, 2)
    const rumors = () => feedView(g.k, g.state).filter((p) => p.source === 'rumor').map((p) => p.text)
    expect(rumors()).toContain('測試遊行再過 3 天就要開始。')
    toDay(g, 5)
    expect(rumors()).toContain('整條街在遊行。')
  })
})

describe('7. 存檔來回、回退一步', () => {
  it('預告中、進行中各存讀一次狀態不變；過一天再回退一步，狀態回到過之前', () => {
    const g = world()
    flag(g, 'cs_go')
    toDay(g, 2)
    roundTrip(g, '預告中')
    toDay(g, 5)
    roundTrip(g, '進行中')
    const before = stateHash(g.state)
    const view = cityEventsView(g.k, g.state)
    passTime(g, 1440)
    expect(g.undoSteps(1)).toBe(true)
    expect(stateHash(g.state)).toBe(before)
    expect(cityEventsView(g.k, g.state)).toEqual(view)
    checkInvariant(g)
  })

  it('readCityEvents：壞的或沒有的 ext 當空的', () => {
    expect(readCityEvents({ ext: {} } as never)).toEqual({ soon: {}, on: {}, last: {} })
    expect(readCityEvents({ ext: { cityevent: 'x' } } as never)).toEqual({ soon: {}, on: {}, last: {} })
    expect(readCityEvents({ ext: { cityevent: { soon: { a: { at: 'x' } }, on: [], last: { b: 3 } } } } as never)).toEqual({ soon: {}, on: {}, last: { b: 3 } })
  })
})
