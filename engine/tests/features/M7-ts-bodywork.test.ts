// M7-ts-bodywork（dev/work/M7-ts-bodywork.md；M7-plan 第 42 張；cpp-feature）的驗收：features/bodywork（身體療程、生殖器手術、受體檢驗）。
// 前置：第 40 張（核心的表與掛點，已完成）、第 41 張（creation 替主角回答 body.of、body.patch；cyberware 回答 body.block）。
// 規格：CHARACTER 1.4（身體療程與生殖器手術）、1.3（性別查表）；DATA 第 8 節（ext.bodywork、bodywork_rule、設施種類的 bodywork）；DECISIONS「M7 第四批裁決」（Q30～Q38：
//   中途可停不退錢、一次付清、療程期間每日事件）與「性別照身體查表」；dev/adr/0024 D12；dev/adr/0016 G3（人在活動裡先記著）；
//   不變式 1588～1590（dev/invariants.md）。
// 內容一律用測試自帶的：規則表 bodywork_rule 由測試的內容包帶（不依賴第 43 張的資料）；設施用 bodyWorld 的療養院（大廳 F3）加 bodywork 欄位；
// 勢力用測試世界的 f_tw_honey（蜜糖會）代替蜜腺；「性別流動」的篩選標籤用正式的 id（第 43 張定案）。
// 人在活動裡（G3）用一個替身活動 test_busy（旗標 busy_run 在的時候進行中，只放行 test. 開頭的提交），和 bills 的測試同一個做法。
// 硬規則：全員成年（H5）；不寫血腥與手術過程（H16）：報告只寫結果與休養。
// 跑法：npx vitest run tests/features/M7-ts-bodywork.test.ts

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Game, GenderId, Report } from '../../src'
import { ActionBlocked, toMinutes } from '../../src'
import { allFeatures } from '../../src/features'
import { BODY_BLOCKS, BODY_PC, HALL_MARKS, bodyWorld, makeBodyGame, passTime, setMeter, standAt } from '../../src/testkit'

type Rec = Record<string, any>
const BW: Rec = await import('../../src/features/bodywork').catch(() => ({}))

const FACTION = 'f_tw_honey'
const FACTION_NAME = '蜜糖會'
const DAY = 1440
const FLUID = 'tendency:性別流動'

const RULE: Rec = {
  id: 'default',
  faction: FACTION,
  favor: { course: 40, surgery: 80 },
  refuse_hostility: 40,
  course: { max_cells: 3, days_per_step: 7, minutes: 240, price: { graded: 1200, face_gender: 2400, shape: 1800 }, discounts: [{ favor: 60, mult: 0.9 }, { favor: 80, mult: 0.85 }] },
  surgery: { minutes: 480, price: { add: 12000, remove: 12000, swap: 18000 }, recovery_days: 7, requires_tags: ['intimate_body', FLUID] },
  receptor: { genders: ['male'], price: 300, minutes: 60 },
}

/** 測試世界：大廳 F3 的療養院（fac_tw_therapy）加 bodywork 欄位。 */
const world = (): ContentPack => {
  const w = bodyWorld()
  const ft = (w.content.facility_type as unknown as Rec[]).find((e) => e.id === 'fac_tw_therapy')!
  ft.bodywork = {}
  return w
}
const rulePack = (over: Rec = {}): ContentPack => ({ id: 'bw_test', content: { bodywork_rule: [{ ...RULE, ...over }] } as unknown as ContentPack['content'] })

/** 替身活動：旗標 busy_run 在的時候進行中（像委託副本：只放行 test. 開頭的提交）。 */
const BUSY_STUB: Feature = {
  id: 'busy_stub',
  install(k) {
    k.activity.define({
      kind: 'test_busy', owner: 'busy_stub', order: 90,
      active: (s) => (s.flags.busy_run === true ? { id: 'b1', label: '副本' } : null),
      allow: ['commit:test.'],
      reason: () => '副本進行中，先把它做完。',
    })
  },
}

interface Opts {
  gender?: GenderId
  body?: Rec
  private?: Rec
  favor?: number
  hostility?: number
  rule?: Rec
  contentOff?: string[]
  cred?: number
  /** false：不站在療養院（站在診所街） */
  there?: boolean
  pieces?: Rec[]
  base?: ContentPack[]
}

function make(o: Opts = {}): Game {
  const { game } = makeBodyGame({
    world: world(), content: [rulePack(o.rule)], features: [BUSY_STUB], ...(o.base ? { base: o.base } : {}),
    pc: { ...BODY_PC, gender: o.gender ?? 'female', ext: { ...BODY_PC.ext, profile: { look: { body: o.body ?? { bust_size: '中', hip_shape: '圓' }, ...(o.private ? { private: o.private } : {}) } } } },
    patch: { money: { cred: o.cred ?? 50000, cash: 0 }, ...(o.contentOff ? { rules: { contentOff: o.contentOff } as never } : {}) },
  })
  if (o.there !== false) standAt(game, BODY_BLOCKS.hall, HALL_MARKS.therapy)
  setMeter(game, 'favor', o.favor ?? 40, FACTION)
  if (o.hostility !== undefined) setMeter(game, 'hostility', o.hostility, FACTION)
  if (o.pieces) (game.state.actors.pc!.ext as Rec).cyber = { pieces: o.pieces }
  return game
}

const now = (g: Game): number => toMinutes(g.state.time)
const bodyOfPc = (g: Game): Rec => (g.state.actors.pc!.ext.profile as Rec).look.body
const privOfPc = (g: Game): Rec => (g.state.actors.pc!.ext.profile as Rec).look.private
const conds = (g: Game): string[] => g.state.actors.pc!.conditions.map((c) => c.id)
const reportsOf = (rs: Report[], action: string): Report[] => rs.filter((r) => r.action === action)
const triggersOf = (rs: Report[], point: string) => rs.flatMap((r) => r.triggers ?? []).filter((t) => t.point === point)
const setFlag = (g: Game, key: string, value: unknown) =>
  g.commit({ kind: 'system', action: 'test.flag', location: {}, party: [], timeline: [], changes: [{ op: 'flag', key, value } as Change], outcome: { result: 'ok', summary: '測試的旗標。' } })
/** 報價一定要成立；回傳原因時測試直接失敗並印出來。 */
const quoteOk = (g: Game, cells: Rec[]): Rec => {
  const q = BW.courseQuote(g.k, g.state, cells)
  if (typeof q === 'string') throw new Error(`報價不成立：${q}`)
  return q
}
const BUST_HIP = [{ field: 'bust_size', to: '爆' }, { field: 'hip_shape', to: '心形' }]
const start = (g: Game, cells: Rec[] = BUST_HIP): Report[] => g.commit(BW.courseDraft(g.k, g.state, cells))
/** 不寫手術過程（H16）：報告的字裡不能有這幾個詞。 */
const PROCESS_WORDS = ['刀', '切開', '血', '縫合', '麻醉', '傷口']
const allText = (r: Report): string => [r.outcome.summary, ...r.timeline.map((b) => b.text), ...(r.narration?.results ?? [])].join('\n')

// ===================================================================================================================
describe('M7-ts-bodywork：功能與規則表', () => {
  it('bodywork 在完整的功能清單裡；規則表的種類是 bodywork_rule；療養院（設施種類有 bodywork 欄位）就是做的地方', () => {
    expect(allFeatures().map((f) => f.id)).toContain('bodywork')
    expect(BW.BODYWORK_RULE_KIND).toBe('bodywork_rule')
    expect(BW.BODY_CHANGE_POINT).toBe('body_change')
    expect(BW.BODYWORK_DAY_POINT).toBe('bodywork_day')
    const g = make()
    expect(BW.bodyworkHere(g.k, g.state)).toEqual({ type: 'fac_tw_therapy', name: '療養院', source: 'nectar' })
    const away = make({ there: false })
    expect(BW.bodyworkHere(away.k, away.state)).toBeNull()
    expect(BW.courseQuote(away.k, away.state, BUST_HIP)).toBe('這裡沒有做身體療程的地方。')
  })

  it('規則表的格式不對時載入就擋下（例：門檻不是數字、折扣倍率大於 1）；格式對的照常載入', () => {
    expect(() => make()).not.toThrow()
    expect(() => make({ rule: { favor: { course: '四十', surgery: 80 } } })).toThrow()
    expect(() => make({ rule: { course: { ...RULE.course, discounts: [{ favor: 60, mult: 1.2 }] } } })).toThrow()
  })
})

describe('M7-ts-bodywork：門檻（Q30）', () => {
  it('療程：好感 39 不行、40 可以；敵對值 40 以上一律不接', () => {
    const low = make({ favor: 39 })
    expect(BW.courseQuote(low.k, low.state, BUST_HIP)).toBe(`${FACTION_NAME}還不願意替你安排療程（好感要 40）。`)
    const ok = make({ favor: 40 })
    expect(typeof BW.courseQuote(ok.k, ok.state, BUST_HIP)).toBe('object')
    const angry = make({ favor: 90, hostility: 40 })
    expect(BW.courseQuote(angry.k, angry.state, BUST_HIP)).toBe(`${FACTION_NAME}現在不接你的療程。`)
    expect(() => BW.courseDraft(angry.k, angry.state, BUST_HIP)).toThrow(ActionBlocked)
  })

  it('手術：好感 79 不行、80 可以', () => {
    const plan = { organs: ['vulva'], private: { vulva: { size: '小', shape: '花瓣狀' } } }
    const low = make({ gender: 'trans_f', body: { bust_size: '大' }, favor: 79 })
    expect(BW.surgeryQuote(low.k, low.state, plan)).toBe(`${FACTION_NAME}還不願意替你做這種手術（好感要 80）。`)
    const high = make({ gender: 'trans_f', body: { bust_size: '大' }, favor: 80 })
    expect(typeof BW.surgeryQuote(high.k, high.state, plan)).toBe('object')
  })
})

describe('M7-ts-bodywork：報價（Q31、Q32）', () => {
  it('胸「中 → 爆」加臀形「圓 → 心形」：3 級 × 1,200 + 1 次 × 1,800 = 5,400，21 天，當天 4 小時', () => {
    const g = make()
    expect(quoteOk(g, BUST_HIP)).toMatchObject({
      base: 5400, mult: 1, price: 5400, days: 21, minutes: 240,
      cells: [{ field: 'bust_size', from: '中', to: '爆', steps: 3, price: 3600 }, { field: 'hip_shape', from: '圓', to: '心形', steps: 1, price: 1800 }],
    })
  })

  it('臉的陽剛↔女性化每級 2,400；沒存的欄位從預設算（形狀類沒存算一次）', () => {
    const g = make({ body: {} })
    expect(quoteOk(g, [{ field: 'face_gender', to: '女性化' }])).toMatchObject({ price: 4800, days: 14 })
    expect(quoteOk(g, [{ field: 'waist_shape', to: '沙漏' }])).toMatchObject({ price: 1800, days: 7, cells: [{ from: null, steps: 1 }] })
  })

  it('好感 60 打九折、80 打八五折（無條件捨去）', () => {
    expect(quoteOk(make({ favor: 60 }), BUST_HIP)).toMatchObject({ base: 5400, mult: 0.9, price: 4860 })
    expect(quoteOk(make({ favor: 80 }), BUST_HIP)).toMatchObject({ base: 5400, mult: 0.85, price: 4590 })
    expect(quoteOk(make({ favor: 80 }), [{ field: 'bust_size', to: '大' }])).toMatchObject({ base: 1200, price: 1020 })
  })

  it('格子：至少一格、最多三格、不能重複；值不在表上、已經是那個值都擋', () => {
    const g = make()
    const q = (cells: Rec[]) => BW.courseQuote(g.k, g.state, cells)
    expect(q([])).toBe('至少要選一格。')
    expect(q([{ field: 'bust_size', to: '大' }, { field: 'waist_size', to: '細' }, { field: 'hip_size', to: '大' }, { field: 'thigh_size', to: '粗' }])).toBe('一次最多改 3 格。')
    expect(q([{ field: 'bust_size', to: '大' }, { field: 'bust_size', to: '爆' }])).toBe('同一格不能選兩次。')
    expect(q([{ field: 'bust_size', to: '超大' }])).toBe('胸的大小沒有「超大」這個選項。')
    expect(q([{ field: 'cup', to: 'D' }])).toBe('身體沒有「cup」這一格。')
    expect(q([{ field: 'bust_size', to: '中' }])).toBe('胸的大小已經是中了。')
  })

  it('錢不夠：開不了，原因寫要多少', () => {
    const g = make({ cred: 1000 })
    expect(() => BW.courseDraft(g.k, g.state, BUST_HIP)).toThrow('錢不夠：療程要 5,400，帳戶與現金付不起。')
  })
})

describe('M7-ts-bodywork：開始（一次付清）', () => {
  it('扣錢、時間走 4 小時、掛「長合中」、ext.bodywork 記下療程；身體還沒變', () => {
    const g = make()
    const t0 = now(g)
    const rs = start(g)
    expect(reportsOf(rs, 'bodywork.course')).toHaveLength(1)
    expect(g.state.money.cred).toBe(50000 - 5400)
    expect(now(g)).toBe(t0 + 240)
    expect(conds(g)).toContain('bodywork_growing')
    expect(BW.readBodywork(g.state).course).toMatchObject({
      start: t0 + 240, price: 5400, grown: 0,
      cells: [{ field: 'bust_size', from: '中', to: '爆' }, { field: 'hip_shape', from: '圓', to: '心形' }],
    })
    expect(bodyOfPc(g)).toEqual({ bust_size: '中', hip_shape: '圓' })
  })

  it('同一時間只有一個療程', () => {
    const g = make()
    start(g)
    expect(BW.courseQuote(g.k, g.state, [{ field: 'waist_size', to: '細' }])).toBe('你已經有一個療程在做了，先做完或停掉。')
  })

  it('給畫面的進度：每一格的從、現在、到；下一次長的時刻與結束的時刻', () => {
    const g = make()
    start(g)
    const c = BW.readBodywork(g.state).course
    expect(BW.bodyworkView(g.k, g.state).course).toMatchObject({
      cells: [{ field: 'bust_size', label: '胸的大小', from: '中', now: '中', to: '爆' }, { field: 'hip_shape', label: '臀的形狀', from: '圓', now: '圓', to: '心形' }],
      grown: 0, total: 3, nextAt: c.start + 7 * DAY, endsAt: c.start + 21 * DAY,
    })
  })
})

describe('M7-ts-bodywork：每 7 天長一級（Q31）', () => {
  it('第 7 天：胸長一級（大）、臀形換成心形；一份 bodywork.grow，每一格帶一個觸發點 body_change（有級數的帶 dir，形狀類不帶）', () => {
    const g = make()
    start(g)
    const rs = passTime(g, 7 * DAY)
    expect(bodyOfPc(g)).toEqual({ bust_size: '大', hip_shape: '心形' })
    expect(reportsOf(rs, 'bodywork.grow')).toHaveLength(1)
    expect(triggersOf(rs, 'body_change')).toEqual([
      { point: 'body_change', where: { field: 'bust_size', from: '中', to: '大', kind: 'course', dir: 'up' } },
      { point: 'body_change', where: { field: 'hip_shape', from: '圓', to: '心形', kind: 'course' } },
    ])
    expect(conds(g)).toContain('bodywork_growing')
  })

  it('往下長：有級數的欄位 where.dir 是 down', () => {
    const g = make({ gender: 'female', body: { bust_size: '大' } })
    start(g, [{ field: 'bust_size', to: '小' }])
    const rs = passTime(g, 7 * DAY)
    expect(triggersOf(rs, 'body_change')).toEqual([{ point: 'body_change', where: { field: 'bust_size', from: '大', to: '中', kind: 'course', dir: 'down' } }])
  })

  it('一次跨 21 天：三份 bodywork.grow，長完就結束：「長合中」拿掉、進行中的療程清掉；之後再過幾週不再變', () => {
    const g = make()
    start(g)
    const rs = passTime(g, 21 * DAY)
    expect(reportsOf(rs, 'bodywork.grow')).toHaveLength(3)
    expect(bodyOfPc(g)).toEqual({ bust_size: '爆', hip_shape: '心形' })
    expect(BW.readBodywork(g.state).course).toBeUndefined()
    expect(conds(g)).not.toContain('bodywork_growing')
    expect(reportsOf(rs, 'bodywork.grow').at(-1)!.outcome.summary).toContain('療程做完了')
    const later = passTime(g, 14 * DAY)
    expect(reportsOf(later, 'bodywork.grow')).toHaveLength(0)
    expect(bodyOfPc(g)).toEqual({ bust_size: '爆', hip_shape: '心形' })
  })

  it('改身體走核心的 bodyPatch：性別照表跟著換（男性的臉做到中性 → 男娘；長的那一份報告裡有 actor.gender）', () => {
    const g = make({ gender: 'male', body: { bust_size: '平', face_gender: '偏陽剛' } })
    g.commit(BW.receptorDraft(g.k, g.state))
    start(g, [{ field: 'face_gender', to: '中性' }])
    const rs = passTime(g, 7 * DAY)
    expect(g.state.actors.pc!.gender).toBe('femboy')
    expect(reportsOf(rs, 'bodywork.grow')[0]!.changes).toContainEqual({ op: 'actor.gender', id: 'pc', gender: 'femboy' })
  })

  it('改不了的時候（有功能在 body.block 擋）先不長，下一次時間往前走再補', () => {
    const blocker: Feature = { id: 'test_block', install(k) { k.hooks.on('body.block', 'test_block', ({ state }) => (state.flags.hold_body === true ? '現在不能改。' : undefined)) } }
    const { game: g } = makeBodyGame({
      world: world(), content: [rulePack()], features: [BUSY_STUB, blocker],
      pc: { ...BODY_PC, gender: 'female', ext: { ...BODY_PC.ext, profile: { look: { body: { bust_size: '中' } } } } }, patch: { money: { cred: 50000, cash: 0 } },
    })
    standAt(g, BODY_BLOCKS.hall, HALL_MARKS.therapy)
    setMeter(g, 'favor', 40, FACTION)
    start(g, [{ field: 'bust_size', to: '大' }])
    setFlag(g, 'hold_body', true)
    expect(reportsOf(passTime(g, 7 * DAY), 'bodywork.grow')).toHaveLength(0)
    expect(bodyOfPc(g).bust_size).toBe('中')
    setFlag(g, 'hold_body', null)
    expect(reportsOf(passTime(g, 10), 'bodywork.grow')).toHaveLength(1)
    expect(bodyOfPc(g).bust_size).toBe('大')
  })
})

describe('M7-ts-bodywork：療程期間的每日事件（第四批裁決 Q32）', () => {
  it('療程中每跨過一個 08:00，觸發點 bodywork_day 一個（where.day 是療程的第幾天），放在一份 bodywork.day 上', () => {
    const g = make()
    start(g) // 第 3 天 14:00 開始長
    const rs = passTime(g, toMinutes({ day: 4, hour: 9, minute: 0 }) - now(g))
    expect(reportsOf(rs, 'bodywork.day')).toHaveLength(1)
    expect(triggersOf(rs, 'bodywork_day')).toEqual([{ point: 'bodywork_day', where: { day: 1 } }])
    expect(triggersOf(passTime(g, 2 * DAY), 'bodywork_day').map((t) => t.where!.day)).toEqual([2, 3])
  })

  it('一次跨很多天最多補 3 個（最近的三天）；療程結束之後就沒有了；沒有療程也沒有', () => {
    const g = make()
    start(g)
    const days = triggersOf(passTime(g, 10 * DAY), 'bodywork_day').map((t) => t.where!.day)
    expect(days).toEqual([8, 9, 10])
    passTime(g, 11 * DAY) // 長完
    expect(BW.readBodywork(g.state).course).toBeUndefined()
    expect(triggersOf(passTime(g, 2 * DAY), 'bodywork_day')).toEqual([])
    const none = make()
    expect(triggersOf(passTime(none, 2 * DAY), 'bodywork_day')).toEqual([])
  })
})

describe('M7-ts-bodywork：人在活動裡（G3，dev/adr/0016）', () => {
  it('跨過第 7 天時人在副本裡：先不改身體、不出每日事件；出來之後下一次時間往前走補上，而且只補一次', () => {
    const g = make()
    start(g)
    setFlag(g, 'busy_run', true)
    const inside = passTime(g, 7 * DAY + 60)
    expect(reportsOf(inside, 'bodywork.grow')).toHaveLength(0)
    expect(triggersOf(inside, 'bodywork_day')).toEqual([])
    expect(bodyOfPc(g)).toEqual({ bust_size: '中', hip_shape: '圓' })
    setFlag(g, 'busy_run', null)
    const out = passTime(g, 10)
    expect(reportsOf(out, 'bodywork.grow')).toHaveLength(1)
    expect(bodyOfPc(g)).toEqual({ bust_size: '大', hip_shape: '心形' })
    expect(reportsOf(passTime(g, 10), 'bodywork.grow')).toHaveLength(0)
    expect(bodyOfPc(g).bust_size).toBe('大')
  })
})

describe('M7-ts-bodywork：中途停（第四批裁決：不退錢）', () => {
  it('第 10 天停：胸留在「大」、臀形已經換了；不退錢；「長合中」拿掉；之後不再長', () => {
    const g = make()
    start(g)
    passTime(g, 10 * DAY)
    const cred = g.state.money.cred
    const rs = g.commit(BW.stopDraft(g.k, g.state))
    expect(reportsOf(rs, 'bodywork.stop')).toHaveLength(1)
    expect(g.state.money.cred).toBe(cred)
    expect(BW.readBodywork(g.state).course).toBeUndefined()
    expect(conds(g)).not.toContain('bodywork_growing')
    passTime(g, 14 * DAY)
    expect(bodyOfPc(g)).toEqual({ bust_size: '大', hip_shape: '心形' })
  })

  it('沒有療程時停不了；停不必回療養院', () => {
    const g = make()
    expect(() => BW.stopDraft(g.k, g.state)).toThrow('現在沒有在做的療程。')
    start(g)
    standAt(g, BODY_BLOCKS.clinics, 'F1')
    expect(() => BW.stopDraft(g.k, g.state)).not.toThrow()
  })
})

describe('M7-ts-bodywork：男性主角的受體檢驗（Q36）', () => {
  const MALE = { gender: 'male' as const, body: { bust_size: '平', face_gender: '偏陽剛' } }

  it('第一次做療程前要先驗；驗一次 C$300、1 小時、結果固定是有反應；記下之後不再問', () => {
    const g = make(MALE)
    expect(BW.courseQuote(g.k, g.state, [{ field: 'waist_size', to: '細' }])).toBe('第一次做療程，要先驗受體。')
    expect(BW.bodyworkView(g.k, g.state).receptorNeeded).toBe(true)
    const t0 = now(g)
    const rs = g.commit(BW.receptorDraft(g.k, g.state))
    expect(g.state.money.cred).toBe(50000 - 300)
    expect(now(g)).toBe(t0 + 60)
    expect(BW.readBodywork(g.state).receptor).toBe(true)
    expect(allText(reportsOf(rs, 'bodywork.receptor')[0]!)).toContain('有反應')
    expect(typeof BW.courseQuote(g.k, g.state, [{ field: 'waist_size', to: '細' }])).toBe('object')
    expect(() => BW.receptorDraft(g.k, g.state)).toThrow('你已經驗過受體了。')
  })

  it('其餘性別不必驗', () => {
    for (const gender of ['female', 'femboy', 'trans_f', 'futa'] as const) {
      const g = make({ gender, body: gender === 'femboy' ? { bust_size: '小' } : { bust_size: '中' } })
      expect(typeof BW.courseQuote(g.k, g.state, [{ field: 'waist_size', to: '細' }]), gender).toBe('object')
      expect(() => BW.receptorDraft(g.k, g.state)).toThrow('不用驗受體。')
    }
  })
})

describe('M7-ts-bodywork：生殖器手術（Q34、Q35；性別照查表）', () => {
  const TS = { gender: 'trans_f' as const, body: { bust_size: '大' }, private: { penis: { size: '中', shape: '直' }, detail: '自然' }, favor: 80 }
  const SWAP = { organs: ['vulva'], private: { vulva: { size: '小', shape: '花瓣狀' } } }

  it('TS「換」（拆陰莖、裝陰部）：C$18,000、8 小時、器官與新器官的大小類型照選的、性別照表變成女性、術後休養 7 天、觸發點 body_change', () => {
    const g = make(TS)
    expect(BW.surgeryQuote(g.k, g.state, SWAP)).toMatchObject({ kind: 'swap', price: 18000, minutes: 480, organs: ['vulva'], gender: 'female' })
    const t0 = now(g)
    const rs = g.commit(BW.surgeryDraft(g.k, g.state, SWAP))
    const r = reportsOf(rs, 'bodywork.surgery')[0]!
    expect(g.state.money.cred).toBe(50000 - 18000)
    expect(now(g)).toBe(t0 + 480)
    expect(privOfPc(g)).toEqual({ organs: ['vulva'], vulva: { size: '小', shape: '花瓣狀' }, detail: '自然' })
    expect(g.state.actors.pc!.gender).toBe('female')
    expect(r.changes).toContainEqual({ op: 'actor.gender', id: 'pc', gender: 'female' })
    expect(g.state.actors.pc!.conditions).toContainEqual(expect.objectContaining({ id: 'bodywork_recovery', until: t0 + 480 + 7 * DAY }))
    expect(triggersOf(rs, 'body_change')).toEqual([{ point: 'body_change', where: { field: 'organs', from: 'penis', to: 'vulva', kind: 'surgery' } }])
    for (const w of PROCESS_WORDS) expect(allText(r), w).not.toContain(w)
  })

  it('裝與拆各 C$12,000：男性裝陰部 → 扶他；扶他拆陰莖 → 女性', () => {
    const male = make({ gender: 'male', body: { bust_size: '平', face_gender: '陽剛' }, favor: 80 })
    expect(BW.surgeryQuote(male.k, male.state, { organs: ['penis', 'vulva'], private: { vulva: { size: '中', shape: '豐厚' } } })).toMatchObject({ kind: 'add', price: 12000, gender: 'futa' })
    const futa = make({ gender: 'futa', favor: 80 })
    expect(BW.surgeryQuote(futa.k, futa.state, { organs: ['vulva'] })).toMatchObject({ kind: 'remove', price: 12000, gender: 'female' })
    futa.commit(BW.surgeryDraft(futa.k, futa.state, { organs: ['vulva'] }))
    expect(futa.state.actors.pc!.gender).toBe('female')
  })

  it('擋下：新器官沒選大小與類型、一個都不剩、沒有要改的、療程進行中、術後休養中、錢不夠', () => {
    const g = make(TS)
    const q = (plan: Rec) => BW.surgeryQuote(g.k, g.state, plan)
    expect(q({ organs: ['vulva'] })).toBe('要先選陰部的大小與類型。')
    expect(q({ organs: ['vulva'], private: { vulva: { size: '小' } } })).toBe('要先選陰部的大小與類型。')
    expect(q({ organs: [] })).toBe('至少要留一種性器官。')
    expect(q({ organs: ['penis'] })).toBe('器官沒有要改的地方。')
    const busy = make(TS)
    start(busy, [{ field: 'waist_size', to: '細' }])
    expect(BW.surgeryQuote(busy.k, busy.state, SWAP)).toBe('療程還在進行，先做完或停掉才能動手術。')
    const done = make({ gender: 'futa', favor: 80 })
    done.commit(BW.surgeryDraft(done.k, done.state, { organs: ['vulva'] }))
    expect(BW.surgeryQuote(done.k, done.state, { organs: ['penis', 'vulva'], private: { penis: { size: '中', shape: '直' } } })).toBe('你還在術後休養，休養完再來。')
    passTime(done, 7 * DAY)
    expect(typeof BW.surgeryQuote(done.k, done.state, { organs: ['penis', 'vulva'], private: { penis: { size: '中', shape: '直' } } })).toBe('object')
    const poor = make({ ...TS, cred: 1000 })
    expect(() => BW.surgeryDraft(poor.k, poor.state, SWAP)).toThrow('錢不夠：手術要 18,000，帳戶與現金付不起。')
  })

  it('私密部位裝著義體：回傳 cyberware 在 body.block 給的原因；不做、不扣錢、不走時間', () => {
    const bp = { id: 'bp_priv', kind: 'cyberware', name: '私密模組', desc: '一件義體。', brand: 'hz', grade: 2, legal: 'register', price: 900, require: [], optional: [], invasiveness: 'invasive', sink_cost: 4, slot: 'intimate' }
    const g = make({ ...TS, base: [{ id: 'bw_cyber', content: { blueprint: [bp] } } as unknown as ContentPack], pieces: [{ uid: 'a', bp: 'bp_priv', slot: 'intimate', parts: {}, sink: 2, at: 0, registered: true }] })
    const why = '私密部位還裝著私密模組，要先拆下來。'
    expect(BW.surgeryQuote(g.k, g.state, SWAP)).toBe(why)
    const t0 = now(g)
    expect(() => BW.surgeryDraft(g.k, g.state, SWAP)).toThrow(why)
    expect(g.state.money.cred).toBe(50000)
    expect(now(g)).toBe(t0)
  })
})

describe('M7-ts-bodywork：篩選（Q38）', () => {
  const TS = { gender: 'trans_f' as const, body: { bust_size: '大' }, favor: 80 }
  const SWAP = { organs: ['vulva'], private: { vulva: { size: '小', shape: '花瓣狀' } } }

  it('「身體的私密描寫」或規則表列的「性別流動」任一個關掉：手術不出現、直接呼叫也擋；身形療程照樣可以', () => {
    for (const off of [['intimate_body'], [FLUID]]) {
      const g = make({ ...TS, contentOff: off })
      expect(BW.bodyworkView(g.k, g.state).surgeryOffered, off[0]).toBe(false)
      expect(BW.surgeryQuote(g.k, g.state, SWAP)).toBe('你在內容篩選裡關掉了這一類，這一項不提供。')
      expect(() => BW.surgeryDraft(g.k, g.state, SWAP)).toThrow(ActionBlocked)
      expect(typeof BW.courseQuote(g.k, g.state, [{ field: 'bust_size', to: '爆' }])).toBe('object')
    }
    const on = make(TS)
    expect(BW.bodyworkView(on.k, on.state).surgeryOffered).toBe(true)
  })
})

describe('M7-ts-bodywork：存檔與讀檔', () => {
  it('療程中存檔再讀：長的時刻與結果一樣（沒有用到亂數）', () => {
    const g = make()
    start(g)
    passTime(g, 3 * DAY)
    const text = g.save('manual', 'now')
    const a = passTime(g, 18 * DAY)
    const after = { body: bodyOfPc(g), grow: reportsOf(a, 'bodywork.grow').map((r) => [r.time.end, r.outcome.summary]) }
    expect(g.load(text)).toBeNull()
    const b = passTime(g, 18 * DAY)
    expect({ body: bodyOfPc(g), grow: reportsOf(b, 'bodywork.grow').map((r) => [r.time.end, r.outcome.summary]) }).toEqual(after)
  })
})

// ===================================================================================================================
// 補的：預設規則、規則表檢查的其餘欄位、報告的字（不寫過程）、每日事件那一份的摘要
describe('M7-ts-bodywork：補充', () => {
  it('沒有載入規則表時用內建的預設（勢力 nectar、數字同 CHARACTER 1.4）', () => {
    const { game: g } = makeBodyGame({ world: world(), pc: { ...BODY_PC, gender: 'female', ext: { ...BODY_PC.ext, profile: { look: { body: { bust_size: '中' } } } } }, patch: { money: { cred: 50000, cash: 0 } } })
    standAt(g, BODY_BLOCKS.hall, HALL_MARKS.therapy)
    expect(BW.courseQuote(g.k, g.state, [{ field: 'bust_size', to: '大' }])).toBe('nectar還不願意替你安排療程（好感要 40）。')
    expect(BW.DEFAULT_BODYWORK_RULE).toMatchObject({ faction: 'nectar', favor: { course: 40, surgery: 80 }, refuse_hostility: 40, receptor: { genders: ['male'], price: 300, minutes: 60 } })
  })

  it('規則表的格式：天數與時間要正整數、格數 1～14、折扣照好感升序、價錢非負整數、受體的性別要認得', () => {
    for (const rule of [
      { course: { ...RULE.course, days_per_step: 0 } },
      { course: { ...RULE.course, max_cells: 15 } },
      { course: { ...RULE.course, max_cells: 0 } },
      { course: { ...RULE.course, discounts: [{ favor: 80, mult: 0.85 }, { favor: 60, mult: 0.9 }] } },
      { course: { ...RULE.course, price: { graded: -1, face_gender: 2400, shape: 1800 } } },
      { refuse_hostility: 101 },
      { surgery: { ...RULE.surgery, recovery_days: 0 } },
      { surgery: { ...RULE.surgery, requires_tags: 'intimate_body' } },
      { receptor: { ...RULE.receptor, genders: ['robot'] } },
      { faction: '' },
    ]) expect(() => make({ rule }), JSON.stringify(rule)).toThrow()
  })

  it('療程與手術的每一份報告都不寫過程（刀、切開、血、縫合、麻醉、傷口）', () => {
    const g = make({ gender: 'futa', body: { bust_size: '中' }, favor: 80 })
    const rs: Report[] = [...start(g, [{ field: 'bust_size', to: '大' }]), ...passTime(g, 7 * DAY), ...g.commit(BW.surgeryDraft(g.k, g.state, { organs: ['vulva'] }))]
    const more = make({ gender: 'female', body: { bust_size: '中' }, favor: 80 })
    rs.push(...more.commit(BW.surgeryDraft(more.k, more.state, { organs: ['penis', 'vulva'], private: { penis: { size: '中', shape: '直' } } })))
    const stop = make()
    start(stop)
    rs.push(...stop.commit(BW.stopDraft(stop.k, stop.state)))
    const male = make({ gender: 'male', body: { bust_size: '平', face_gender: '偏陽剛' } })
    rs.push(...male.commit(BW.receptorDraft(male.k, male.state)))
    const day = make()
    start(day)
    rs.push(...passTime(day, 3 * DAY))
    expect(rs.length).toBeGreaterThan(6)
    for (const r of rs) for (const w of PROCESS_WORDS) expect(allText(r), `${r.action}：${w}`).not.toContain(w)
  })

  it('每日事件那一份：連續幾天寫範圍，只有一天寫那一天；沒有 changes', () => {
    const g = make()
    start(g)
    const one = reportsOf(passTime(g, toMinutes({ day: 4, hour: 9, minute: 0 }) - now(g)), 'bodywork.day')[0]!
    expect(one.outcome.summary).toBe('身體療程第 1 天。')
    expect(one.changes).toEqual([])
    const many = reportsOf(passTime(g, 10 * DAY), 'bodywork.day')[0]!
    expect(many.outcome.summary).toBe('身體療程第 9～11 天。') // 前面已經過了 1 天
  })

  it('療程的報價受區的物價倍率影響嗎：不受（價錢只看規則表）', () => {
    const g = make()
    const before = quoteOk(g, BUST_HIP).price
    standAt(g, BODY_BLOCKS.hall, HALL_MARKS.therapy)
    expect(quoteOk(g, BUST_HIP).price).toBe(before)
  })

  it('手術被篩選或好感擋下時沒有任何副作用（不扣錢、不走時間、身體不變）', () => {
    const g = make({ gender: 'trans_f', body: { bust_size: '大' }, favor: 79 })
    const t0 = now(g)
    expect(() => BW.surgeryDraft(g.k, g.state, { organs: ['vulva'], private: { vulva: { size: '小', shape: '花瓣狀' } } })).toThrow(ActionBlocked)
    expect(g.state.money.cred).toBe(50000)
    expect(now(g)).toBe(t0)
    expect(g.state.actors.pc!.gender).toBe('trans_f')
  })
})
