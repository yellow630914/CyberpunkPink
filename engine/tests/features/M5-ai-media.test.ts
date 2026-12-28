// 驗收測試：dev/work/M5-ai-media.md 的引擎那一半（cpp-feature）。把 M5-core-ai 的兩個接縫接到媒體的入口上：
//   判讀  live_plan（時段直播的自訂輸入）、cut_angle（剪輯的自由行動）、pr_move（對手的計畫，預先問）
//   文字槽  footage_caption、clip_caption（media）、stream_goal、stream_chat（live）、post_text、feed_text（social）、pr_line（opinion）、auction_cert、auction_patter（auction）
// 規格：MEDIA 1.1、1.2、1.3、第 3 節最後一條、13.1、13.2 節；AI_TASKS 3.11、3.21、3.22、4.3、4.5 節；OPINION 4.4 節；dev/adr/0020 第十一節、V28；dev/work/M5-core-ai.md。
// 用假的服務商；內容一律用測試自帶的最小假資料（沿用各功能自己測試的那幾套，砍到剛好夠用）。
// 共同的檢查：AI 的字寫進去了、不合格的（超長、夾帶欄位、清單外的名字）不寫、玩家改過的不蓋掉；任何一槽寫回之後所有的數字與布林都不變（numericDiff 對照 AI 關著的同一局）；
// 成人的那一件走成人路由；AI 關著或失敗時行為不變。

import { describe, expect, it } from 'vitest'
import type { Actor, Change, ContentEntry, ContentPack, Feature, GameState, Kernel, Report, ReportDraft } from '../../src'
import { TEXT_FILL_ACTION, deriveRng, limitsOf, numericDiff, toMinutes } from '../../src'
import type { FakeProviderOpts } from '../../src/shell/ai/fakeProvider'
import { intentFieldsOf, sentLimits, sectionOf } from '../../src/shell/ai/fakeProvider'
import { liveFeature, liveView, planOfPicks, readLive, slotPreview, slotStart, directionMods, liveRules, goLive, liveChatRefs, SLOT_DIRECTIONS, SLOT_TAGS } from '../../src/features/live'
import { angleOptions, convertDraft, cut, mediaFeature, readMedia, retitle } from '../../src/features/media'
import type { CutInput } from '../../src/features/media'
import type { FootageInit } from '../../src/features/media/ops'
import { blankSocial, feedFillRefs, feedView, post, postPreview, readSocial, remarkCount, socialFeature, socialView } from '../../src/features/social'
import {
  OPINION_CELLS, endTurn, foePlanFromPicks, foePlanText, foePreview, opinionFeature, opinionView, readWar,
} from '../../src/features/opinion'
import type { War } from '../../src/features/opinion'
import { auctionFeature, auctionView, bidDraft, bidOptions, catalogView, certRefs, enterDraft, auctionOf } from '../../src/features/auction'
import type { BidInput } from '../../src/features/auction'
import { worldFeature } from '../../src/features/world'
import { METER_CONTENT, TEST_COMBAT, makeActor, makeBattleGame, makeGame, meterFeature, testMeter } from '../../src/testkit'
import { solo } from '../helpers/opinion-solo'

type Rec = Record<string, any>
type G = ReturnType<typeof makeGame>['game']

// ===================================================================================================================
// 共用的小工具
// ===================================================================================================================

const rep = (action: string, o: Partial<ReportDraft> = {}): ReportDraft => ({ kind: 'event', action, location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '測試。' }, ...o })
const sys = (changes: Change[], action = 'test.give', extra: Partial<ReportDraft> = {}): ReportDraft => rep(action, { kind: 'system', changes, ...extra })
const fills = (g: G): Report[] => g.state.reports.filter((r) => r.action === TEXT_FILL_ACTION)
const requestsOf = (fake: { requestsFor(t: string): Array<{ adult?: boolean; system: string }> } | null, task: string) => fake!.requestsFor(task)
/** 假的服務商的劇本：文字槽回這一串。 */
const textReplies = (...json: unknown[]): FakeProviderOpts => ({ byTask: { text: json.map((j) => ({ json: j })) } })
const intentReplies = (...json: unknown[]): FakeProviderOpts => ({ byTask: { intent: json.map((j) => ({ json: j })) } })
/** AI 回的字裡所有的字串欄位。 */
const GOOD = { title: '新標題', blurb: '一句新的說明。' }

/** 兩局對照：同樣的步驟在 AI 關著與 AI 開著（背景填完字）各跑一遍，所有的數字與布林都要一樣（text.fill 多出來的報告不算）。 */
async function sameNumbers(build: (ai: boolean) => G, steps: (g: G) => void | Promise<void>): Promise<{ off: G; on: G }> {
  const off = build(false)
  await steps(off)
  const on = build(true)
  await steps(on)
  await on.textsIdle()
  expect(fills(on).length, '至少有一份 text.fill（不然對照沒有意義）').toBeGreaterThan(0)
  expect(numericDiff(off.state, on.state, off.state.reports.length)).toEqual([])
  return { off, on }
}

// ===================================================================================================================
// 直播：live_plan、stream_goal、stream_chat
// ===================================================================================================================

/** 替身：頻道（條件 channel_open 看旗標 channel_on）。 */
const CHANNEL_STUB: Feature = {
  id: 'channel_stub',
  install(k: Kernel) {
    k.conditions.register({ kind: 'channel_open', owner: 'channel_stub', validate: () => [], test: (_c, ctx) => ctx.state.flags.channel_on === true, describe: () => '要開著頻道' })
  },
}
/** 玩具的委託副本：ext.toy_c 在就是進行中。 */
const COMMISSION_TOY: Feature = {
  id: 'commission_toy',
  install(k: Kernel) {
    k.activity.define({ kind: 'commission', owner: 'commission_toy', order: 90, active: (s) => (s.ext.toy_c ? { id: 'c1', label: '玩具副本' } : null), allow: ['commit:commission.', 'commit:test.'], reason: () => '副本進行中，先把它做完。' })
  },
}
const GOALS: Rec[] = [
  { id: 'g_two_stages', text: '過兩個階段。', scope: ['commission'], check: { event: 'stage_done', count_min: 2 }, heat: 3, tip_per_grade: 80 },
  { id: 'g_no_one_down', text: '沒有任何一個隊友倒下。', scope: ['combat', 'commission'], check: { event: 'ally_down', count_max: 0 }, heat: 3, tip_per_grade: 150 },
  { id: 'g_adult_acts', text: '做到三個行動。', scope: ['adult'], check: { event: 'scene_act', count_min: 3 }, heat: 3, tip_per_grade: 50 },
]
const LIVE_PACK: ContentPack = { id: 'ai_live_pack', content: { stream_goal: GOALS as ContentEntry[] } }

interface LiveOpts {
  fake?: FakeProviderOpts | true
  ai?: Record<string, unknown>
  seed?: number
  /** 沒有假的服務商（AI 關著） */
  off?: boolean
  actors?: Actor[]
}

function makeLive(o: LiveOpts = {}): { g: G; fake: ReturnType<typeof makeGame>['fake'] } {
  const t = makeGame({
    features: [
      meterFeature(
        testMeter({ kind: 'subs', owner: 'ch_toy', name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' }),
        testMeter({ kind: 'popularity', owner: 'idol_toy', name: '人氣', keyed: 'npc' }),
      ),
      CHANNEL_STUB, COMMISSION_TOY, liveFeature,
    ],
    content: [METER_CONTENT, LIVE_PACK], seed: o.seed ?? 11, pc: { skills: { perform: 2, negotiate: 3, streetwise: 1, seduce: 2 } },
    actors: [makeActor({ id: 'npc_ann', name: '安娜', role: 'npc' }), ...(o.actors ?? [])],
    patch: { flags: { channel_on: true }, meters: { subs: { _: 1000 } } },
    ...(o.off ? {} : { fake: o.fake ?? true, ai: { ai: 1, ...(o.ai ?? {}) } }),
  })
  return { g: t.game, fake: t.fake }
}

const cEnter = (data: Rec = {}): ReportDraft => rep('commission.enter', {
  timeline: [{ layer: 'meat', text: '進場', tag: 'commission.enter', data: { id: 'c1', grade: 2, faction: 'f_alpha', stream_goals: ['g_two_stages'], ...data } }],
  changes: [{ op: 'ext', key: 'toy_c', value: { id: 'c1' } }],
})
const milestone = (): ReportDraft => rep('commission.milestone', { outcome: { result: 'ok', summary: '你們過了一個階段。' } })

describe('live_plan：時段直播的自訂輸入', () => {
  it('假的服務商回標籤與方向 → readIntent 的結果直接當 slotStart 的 plan；報告記的就是它', async () => {
    const { g, fake } = makeLive({ fake: intentReplies({ picks: { tags: ['funny', 'late'], direction: ['bold'] } }) })
    const r = await g.readIntent('live_plan', '今天要搞笑，開到很晚，什麼都敢說！')
    expect(r).toEqual({ picks: { tags: ['funny', 'late'], direction: ['bold'] }, source: 'ai' })
    const plan = planOfPicks(r.picks)
    expect(plan).toEqual({ tags: ['funny', 'late'], direction: 'bold' })
    const [report] = g.commit(slotStart(g.k, g.state, { kind: 'chat', hours: 2, text: '今天要搞笑，開到很晚，什麼都敢說！', plan }))
    expect((report!.timeline[0]!.data as Rec).plan).toEqual({ tags: ['funny', 'late'], direction: 'bold' })
    expect(readLive(g.state).session!.plan).toEqual({ tags: ['funny', 'late'], direction: 'bold' })
    // 玩家的字原樣放進請求
    expect(sectionOf(fake!.requestsFor('intent')[0]!, 'request')).toBe('今天要搞笑，開到很晚，什麼都敢說！')
    // 清單：七種標籤、三種方向加「不特別」；標籤挑 0～2 個、方向挑 1 個
    const input = { fields: intentFieldsOf(fake!.requestsFor('intent')[0]!) as Rec }
    expect(input.fields.tags.from.map((o: Rec) => o.id)).toEqual([...SLOT_TAGS])
    expect(input.fields.direction.from.map((o: Rec) => o.id)).toEqual([...SLOT_DIRECTIONS, 'none'])
    expect([input.fields.tags.min, input.fields.tags.max, input.fields.direction.min, input.fields.direction.max]).toEqual([0, 2, 1, 1])
  })

  it('回清單以外的標籤或方向、挑了三個標籤 → 退路（沒有標籤、方向「不特別」）；退路的 plan 開得了播', async () => {
    const wrong = { json: { picks: { tags: ['no_such_tag'], direction: ['steady'] } } }
    const three = { json: { picks: { tags: ['funny', 'gentle', 'tech'], direction: ['steady'] } } }
    for (const bad of [wrong, three, { json: { picks: { tags: [], direction: ['loud'] } } }]) {
      const { g } = makeLive({ fake: { byTask: { intent: [bad, bad] } } })
      const r = await g.readIntent('live_plan', '隨便')
      expect(r).toMatchObject({ picks: { tags: [], direction: ['none'] }, source: 'fallback' })
      expect(planOfPicks(r.picks)).toEqual({ tags: [] })
      expect(() => g.commit(slotStart(g.k, g.state, { kind: 'chat', hours: 1, plan: planOfPicks(r.picks) }))).not.toThrow()
      expect(readLive(g.state).session!.plan).toEqual({ tags: [] })
    }
  })

  it('不論 AI 回什麼，標籤不超過兩個、方向在清單裡，檢定的修正在 ±2、熱度的修正在 ±1 以內（隨機的回應一千次）', async () => {
    const rng = deriveRng({ seed: 99, cursor: 0 }, 'ai-media/live_plan')
    const word = (): string => rng.pick(['funny', 'gentle', 'provoke', 'tech', 'nostalgia', 'edge', 'late', 'steady', 'bold', 'niche', 'none', 'no_such', '', '搏出位', '__proto__'])
    const junk = (): unknown => {
      const kind = rng.next() < 0.35 ? -1 : rng.int(0, 5)
      if (kind === -1) return { picks: { tags: Array.from({ length: rng.int(0, 2) }, (_, i) => SLOT_TAGS[(i + rng.int(0, 6)) % 7]!).filter((t, i, all) => all.indexOf(t) === i), direction: [rng.pick([...SLOT_DIRECTIONS, 'none'])] } }
      if (kind === 0) return { picks: { tags: Array.from({ length: rng.int(0, 4) }, word), direction: Array.from({ length: rng.int(0, 2) }, word) } }
      if (kind === 1) return { picks: { tags: [word()], direction: [word()], extra: [9] } }
      if (kind === 2) return { picks: [word()] }
      if (kind === 3) return { tags: ['funny'], direction: ['bold'] }
      if (kind === 4) return { picks: { tags: 3, direction: { id: 'bold' } } }
      return 'not json at all'
    }
    const { g } = makeLive({ fake: { byTask: { intent: Array.from({ length: 2200 }, () => ({ json: junk() })) } } })
    const slot = liveRules(g.k).slot
    const base = slotPreview(g.k, g.state, { kind: 'chat', hours: 2 })
    let ai = 0
    for (let i = 0; i < 1000; i++) {
      const r = await g.readIntent('live_plan', `第 ${i} 種說法`)
      if (r.source === 'ai') ai++
      const plan = planOfPicks(r.picks)
      expect(plan.tags.length).toBeLessThanOrEqual(2)
      expect(plan.tags.every((t) => (SLOT_TAGS as readonly string[]).includes(t))).toBe(true)
      if (plan.direction !== undefined) expect((SLOT_DIRECTIONS as readonly string[]).includes(plan.direction)).toBe(true)
      const mods = directionMods(slot, plan.direction as never)
      expect(Math.abs(mods.check)).toBeLessThanOrEqual(slot.custom.check)
      expect(Math.abs(mods.success_heat)).toBeLessThanOrEqual(slot.custom.heat)
      expect(Math.abs(mods.start)).toBeLessThanOrEqual(slot.custom.heat)
      // 預覽用這個 plan 算得出來，而且檢定的修正和沒有 plan 的差不超過 ±2、起始熱度差不超過 ±1
      const p = slotPreview(g.k, g.state, { kind: 'chat', hours: 2, plan })
      expect(p.blocks).toEqual([])
      expect(Math.abs(p.roll!.bonus - base.roll!.bonus)).toBeLessThanOrEqual(slot.custom.check)
      expect(Math.abs(p.start!.value - base.start!.value)).toBeLessThanOrEqual(slot.custom.heat)
    }
    expect(ai, '隨機的回應裡也有合格的（不然只測到退路）').toBeGreaterThan(100)
  })

  it('AI 關著、玩家沒寫字：不發請求，直接退路；描述越誇張也只是挑得到「搏出位」', async () => {
    const off = makeLive({ off: true })
    expect((await off.g.readIntent('live_plan', '搏出位！')).source).toBe('fallback')
    const empty = makeLive()
    expect((await empty.g.readIntent('live_plan', '')).source).toBe('fallback')
    expect(empty.fake!.requests).toHaveLength(0)
    const bold = makeLive({ fake: intentReplies({ picks: { tags: ['provoke', 'edge'], direction: ['bold'] } }) })
    const r = await bold.g.readIntent('live_plan', '我要把整座城市嗆爆，什麼都豁出去，史上最誇張的一場！！！')
    expect(planOfPicks(r.picks)).toEqual({ tags: ['provoke', 'edge'], direction: 'bold' })
    const slot = liveRules(bold.g.k).slot
    expect(directionMods(slot, 'bold')).toMatchObject({ check: -1, success_heat: 1, start: 0 })
  })
})

describe('stream_goal：直播目標的說法', () => {
  it('開播的報告帶代辦；AI 回了合格的 → 每個目標的說法換了，目標的 id、種類、數字沒變', async () => {
    const { g } = makeLive({ fake: textReplies({ goals: ['這一場要連過兩關！', '一個人也不能倒。'] }) })
    g.commit(cEnter({ stream_goals: ['g_two_stages', 'g_no_one_down'] }))
    const [go] = g.commit(goLive(g.k, g.state))
    expect(go!.texts).toEqual([{ slot: 'stream_goal', ref: 'lv1' }])
    const before = structuredClone(readLive(g.state).session!.goals)
    await g.textsIdle()
    const after = readLive(g.state).session!.goals
    expect(after.map((x) => x.text)).toEqual(['這一場要連過兩關！', '一個人也不能倒。'])
    expect(after.map(({ text: _t, ...rest }) => rest)).toEqual(before.map(({ text: _t, ...rest }) => rest))
    expect(fills(g)).toHaveLength(1)
    expect(liveView(g.k, g.state).session!.goals.map((x) => x.text)).toEqual(['這一場要連過兩關！', '一個人也不能倒。'])
  })

  it('limits 是照狀態算的函式（M5 收尾修正批）：句數 = 這一場的目標數（[n, n]）；請求裡的 limits 也是這一次算出來的；沒有這一場時給備用範圍', async () => {
    const { g, fake } = makeLive({ fake: textReplies({ goals: ['一。', '二。'] }) })
    const def = g.k.texts.get('stream_goal')!
    expect(typeof def.limits).toBe('function')
    expect(limitsOf(def, g.state, 'lv1')).toEqual({ goals: { max: 30, lines: [1, 10] } }) // 還沒開播：備用的範圍
    g.commit(cEnter({ stream_goals: ['g_two_stages', 'g_no_one_down'] }))
    g.commit(goLive(g.k, g.state))
    expect(limitsOf(def, g.state, 'lv1')).toEqual({ goals: { max: 30, lines: [2, 2] } })
    expect(limitsOf(def, g.state, 'lv9')).toEqual({ goals: { max: 30, lines: [1, 10] } }) // 別場的 ref
    await g.textsIdle()
    expect(sentLimits(fake!.requestsFor('text')[0]!)).toEqual({ goals: { max: 30, lines: [2, 2] } })
    // 一個目標的場：[1, 1]
    const one = makeLive()
    one.g.commit(cEnter({ stream_goals: ['g_two_stages'] }))
    one.g.commit(goLive(one.g.k, one.g.state))
    expect(limitsOf(one.g.k.texts.get('stream_goal')!, one.g.state, 'lv1')).toEqual({ goals: { max: 30, lines: [1, 1] } })
  })

  it('超長、條數對不上目標數、夾帶欄位：不寫，原本的字留著，沒有錯誤；沒有目標的直播不帶代辦', async () => {
    for (const bad of [{ goals: ['短的。', 'x'.repeat(31)] }, { goals: ['只有一句。'] }, { goals: ['一。', '二。'], heat: 99 }]) {
      const { g } = makeLive({ fake: { byTask: { text: [{ json: bad }, { json: bad }] } } })
      g.commit(cEnter({ stream_goals: ['g_two_stages', 'g_no_one_down'] }))
      g.commit(goLive(g.k, g.state))
      await g.textsIdle()
      expect(readLive(g.state).session!.goals.map((x) => x.text)).toEqual(['過兩個階段。', '沒有任何一個隊友倒下。'])
      // 條數對不上時 AI 的回應過不了 limits（句數剛好等於目標數），整份不收：沒有任何 text.fill
      expect(fills(g)).toHaveLength(0)
    }
    const none = makeLive()
    none.g.commit(cEnter({ stream_goals: [] }))
    const [go] = none.g.commit(goLive(none.g.k, none.g.state))
    expect(go!.texts).toBeUndefined()
  })

  it('名字：AI 的字提到不在清單裡的角色（安娜）→ 不寫；提到主角自己可以', async () => {
    const { g } = makeLive({ fake: { byTask: { text: [{ json: { goals: ['讓安娜看看我們的本事。'] } }, { json: { goals: ['讓安娜看看我們的本事。'] } }] } } })
    g.commit(cEnter())
    g.commit(goLive(g.k, g.state))
    await g.textsIdle()
    expect(readLive(g.state).session!.goals[0]!.text).toBe('過兩個階段。')
    const ok = makeLive({ fake: textReplies({ goals: [`${'測試主角'}帶隊過兩關。`] }) })
    ok.g.state.actors.pc!.name = '測試主角'
    ok.g.commit(cEnter())
    ok.g.commit(goLive(ok.g.k, ok.g.state))
    await ok.g.textsIdle()
    expect(readLive(ok.g.state).session!.goals[0]!.text).toBe('測試主角帶隊過兩關。')
  })

  it('成人宿主走成人路由、一般的不走（假的服務商記下每一次請求的路由）', async () => {
    const normal = makeLive()
    normal.g.commit(cEnter())
    normal.g.commit(goLive(normal.g.k, normal.g.state))
    await normal.g.textsIdle()
    expect(requestsOf(normal.fake, 'text')).toHaveLength(1)
    expect(requestsOf(normal.fake, 'text')[0]!.adult).toBeUndefined()
    // 成人：玩具的場景宿主（成人模板 st_adult）
    const t = makeLive()
    const g = t.g
    g.k.activity.define({ kind: 'scene', owner: 'scene_toy', order: 20, active: (s) => (s.ext.toy_s ? { id: 's1', label: '玩具場景' } : null), allow: ['commit:scene.', 'commit:test.'], reason: () => '場景進行中。' })
    g.commit(rep('scene.start', { timeline: [{ layer: 'meat', text: '開場', tag: 'scene.start', data: { solo: true } }], changes: [{ op: 'ext', key: 'toy_s', value: { id: 's1' } }] }))
    g.commit(goLive(g.k, g.state))
    await g.textsIdle()
    expect(requestsOf(t.fake, 'text').length).toBeGreaterThan(0)
    expect(requestsOf(t.fake, 'text').every((r) => r.adult === true)).toBe(true)
  })

  it('寫回之後熱度、打賞、目標的次數、訂閱都沒變（和 AI 關著的同一局逐項對）', async () => {
    await sameNumbers(
      (ai) => makeLive(ai ? {} : { off: true }).g,
      (g) => { g.commit(cEnter({ stream_goals: ['g_two_stages', 'g_no_one_down'] })); g.commit(goLive(g.k, g.state)); g.commit(milestone()) },
    )
  })

  it('戰鬥中也收（使用者 2026-12-02：AI 補寫的文字不動數字，核心對 commit:text.fill 放行戰鬥）：字回來時寫回；戰鬥的狀態逐位元組不變；探針沒有 text.drop', async () => {
    const t = makeBattleGame({
      features: [TEST_COMBAT, meterFeature(testMeter({ kind: 'subs', owner: 'ch_toy', name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' })), CHANNEL_STUB, liveFeature],
      content: [METER_CONTENT, LIVE_PACK], seed: 11, patch: { flags: { channel_on: true }, meters: { subs: { _: 1000 } } }, fake: textReplies({ goals: ['戰鬥中的說法。'] }),
    })
    const g = t.game
    g.k.probe.start()
    const [go] = g.commit(goLive(g.k, g.state))
    expect(go!.texts).toEqual([{ slot: 'stream_goal', ref: 'lv1' }])
    const battleBefore = JSON.stringify(g.state.battle)
    expect(g.blockOf('commit:text.fill')).toBeNull()
    await g.textsIdle()
    const drops = g.k.probe.stop().filter((e) => e.type === 'text.drop').map((e) => e.data)
    expect(drops).toEqual([])
    expect(readLive(g.state).session!.goals[0]!.text).toBe('戰鬥中的說法。')
    expect(fills(g)).toHaveLength(1)
    expect(JSON.stringify(g.state.battle)).toBe(battleBefore)
    expect(g.state.battle).not.toBeNull()
  })
})

describe('stream_chat：彈幕', () => {
  const chatLines = { lines: ['哇', '好帥', '再來一次！'] }

  it('亮點的那一份報告之後：liveChatRefs 列出還沒補的批次，fillTexts 補一批，寫進 session.chat；只給畫面，不進結算', async () => {
    const { g } = makeLive({ fake: textReplies(chatLines) })
    g.commit(cEnter({ stream_goals: [] }))
    g.commit(goLive(g.k, g.state))
    const [m] = g.commit(milestone())
    const refs = liveChatRefs(g.state)
    expect(refs).toEqual([`lv1@${m!.id}`])
    const before = JSON.parse(JSON.stringify({ heat: readLive(g.state).session!.heat, tips: readLive(g.state).session!.tips }))
    await g.fillTexts('stream_chat', refs)
    const s = readLive(g.state).session!
    expect(s.chat).toEqual(chatLines.lines)
    expect({ heat: s.heat, tips: s.tips }).toEqual(before)
    expect(liveView(g.k, g.state).session!.chat).toEqual(chatLines.lines)
    // 補過的批次不再列
    expect(liveChatRefs(g.state)).toEqual([])
  })

  it('最近十五句：舊的丟掉；一批 1～5 句、每句 20 字；超過的不寫', async () => {
    const batches = Array.from({ length: 5 }, (_, i) => ({ lines: [`第${i}批一`, `第${i}批二`, `第${i}批三`, `第${i}批四`] }))
    const { g } = makeLive({ fake: { byTask: { text: batches.map((json) => ({ json })) } } })
    g.commit(cEnter({ stream_goals: [] }))
    g.commit(goLive(g.k, g.state))
    for (let i = 0; i < 5; i++) {
      g.commit(milestone())
      await g.fillTexts('stream_chat', liveChatRefs(g.state))
    }
    const chat = readLive(g.state).session!.chat!
    expect(chat).toHaveLength(15)
    expect(chat.at(-1)).toBe('第4批四')
    expect(chat[0]).toBe('第1批二')
    // 超過的（六句、或一句 21 字、有一句是空的）不寫
    for (const bad of [{ lines: ['1', '2', '3', '4', '5', '6'] }, { lines: ['x'.repeat(21)] }, { lines: ['好', ''] }]) {
      const t = makeLive({ fake: { byTask: { text: [{ json: bad }, { json: bad }] } } })
      t.g.commit(cEnter({ stream_goals: [] }))
      t.g.commit(goLive(t.g.k, t.g.state))
      t.g.commit(milestone())
      await t.g.fillTexts('stream_chat', liveChatRefs(t.g.state))
      expect(readLive(t.g.state).session!.chat).toBeUndefined()
    }
  })

  it('一批可以是 0 句（M5 收尾修正批：下限放寬成 0）：交空陣列算過，這一批記成補過、不再列，彈幕不變；每一句各自不能是空的', async () => {
    const { g } = makeLive({ fake: textReplies({ lines: [] }) })
    g.commit(cEnter({ stream_goals: [] }))
    g.commit(goLive(g.k, g.state))
    g.commit(milestone())
    const refs = liveChatRefs(g.state)
    expect(refs).toHaveLength(1)
    await g.fillTexts('stream_chat', refs)
    expect(readLive(g.state).session!.chat ?? []).toEqual([])
    expect(liveChatRefs(g.state)).toEqual([])
    expect(limitsOf(g.k.texts.get('stream_chat')!, g.state, refs[0]!)).toEqual({ lines: { max: 20, lines: [0, 5] } })
  })

  it('戰鬥中也寫得回去（核心對 commit:text.fill 放行戰鬥）：戰鬥直播的亮點之後補一批彈幕，報告多一份 text.fill，戰鬥狀態逐位元組不變', async () => {
    const t = makeBattleGame({
      features: [TEST_COMBAT, meterFeature(testMeter({ kind: 'subs', owner: 'ch_toy', name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' })), CHANNEL_STUB, liveFeature],
      content: [METER_CONTENT, LIVE_PACK], seed: 11, patch: { flags: { channel_on: true }, meters: { subs: { _: 1000 } } }, fake: textReplies(chatLines), ai: { ai: 1, bg_stream_goal: 0 },
    })
    const g = t.game
    g.commit(goLive(g.k, g.state))
    let refs: string[] = []
    for (let i = 0; i < 60 && g.battle && !g.battle.result && refs.length === 0; i++) {
      g.battleNext({ anyone: true })
      refs = liveChatRefs(g.state)
    }
    expect(refs.length, '打了一陣子，戰鬥裡總會有亮點').toBeGreaterThan(0)
    expect(g.battle).not.toBeNull()
    expect(g.battle!.result).toBeFalsy()
    const battle = JSON.stringify(g.state.battle)
    const fillCount = fills(g).length
    await g.fillTexts('stream_chat', refs)
    expect(readLive(g.state).session!.chat).toEqual(chatLines.lines)
    expect(fills(g)).toHaveLength(fillCount + 1)
    expect(JSON.stringify(g.state.battle)).toBe(battle)
  })

  it('舊的開關 bg_stream_chat 關掉或 texts.stream_chat 關掉：不發請求', async () => {
    for (const ai of [{ bg_stream_chat: 0 }, { texts: { stream_chat: false } }]) {
      const { g, fake } = makeLive({ ai })
      g.commit(cEnter({ stream_goals: [] }))
      g.commit(goLive(g.k, g.state))
      g.commit(milestone())
      await g.fillTexts('stream_chat', liveChatRefs(g.state))
      expect(requestsOf(fake, 'text')).toHaveLength(0)
      expect(readLive(g.state).session!.chat).toBeUndefined()
    }
  })
})

// ===================================================================================================================
// 媒體：cut_angle、footage_caption、clip_caption
// ===================================================================================================================

const MEDIA_METERS: Array<[string, Rec]> = [
  ['subs', { name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' }],
  ['credibility', { name: '公信力', min: 0, max: 100, start: 50, keyed: 'none' }],
  ['popularity', { name: '人氣', min: 0, max: 100, start: 0, keyed: 'npc' }],
  ['standing', { name: '聲望', min: 0, max: 100, start: 50, keyed: 'faction' }],
  ['hostility', { name: '敵對值', min: 0, max: 100, start: 0, keyed: 'faction' }],
  ['hostility_floor', { name: '敵對值的下限', min: 0, max: 100, start: 0, keyed: 'faction' }],
  ['fame', { name: '豔名', min: 0, max: 100, start: 0, keyed: 'district' }],
]
/** 替身：量表、條件 at_home（永遠在住處）、內容種類 district。 */
const MEDIA_TOY: Feature = {
  id: 'media_toy',
  install(k: Kernel) {
    k.content.defineKind({ kind: 'district', owner: 'media_toy', validate: () => [] })
    k.content.defineKind({ kind: 'facility_type', owner: 'media_toy', validate: () => [] })
    for (const [kind, def] of MEDIA_METERS) k.meters.define({ kind, owner: 'media_toy', ...def } as never)
    k.conditions.register({ kind: 'at_home', owner: 'media_toy', validate: () => [], test: () => true })
  },
}
const MEDIA_PACK: ContentPack = {
  id: 'ai_media_pack',
  content: {
    district: [{ id: 'd_a', name: '甲區' }],
    faction: [{ id: 'f_a', name: '星旗', short: '星旗', class: 'corp', grade: 3 }, { id: 'f_b', name: '蜂巢會', short: '蜂巢會', class: 'street', grade: 2 }],
    npc: [{ id: 'npc_boss', name: '大老闆' }],
  },
}
const BOSS = makeActor({ id: 'npc_boss', name: '大老闆', role: 'npc', ext: {} })
const FIGURE = makeActor({ id: 'npc_fig', name: '路人甲乙', role: 'npc', ext: {} })

interface MediaOpts {
  fake?: FakeProviderOpts | true
  ai?: Record<string, unknown>
  off?: boolean
  features?: Feature[]
  seed?: number
}

function makeMedia(o: MediaOpts = {}): { g: G; fake: ReturnType<typeof makeGame>['fake'] } {
  const t = makeGame({
    features: [mediaFeature, MEDIA_TOY, TEST_COMBAT, ...(o.features ?? [])], content: [MEDIA_PACK], seed: o.seed ?? 5, pc: { ext: { rec: 1 } }, actors: [BOSS, FIGURE],
    patch: { location: { district: 'd_a' } } as Partial<GameState>,
    ...(o.off ? {} : { fake: o.fake ?? true, ai: { ai: 1, ...(o.ai ?? {}) } }),
  })
  return { g: t.game, fake: t.fake }
}

const ft = (o: Partial<FootageInit> = {}): FootageInit => ({
  title: '素材', text: '一段素材。', type: 'battle', quality: 3, authentic: 'real', exclusive: true, involves: { factions: ['f_a'], people: [] }, uses: 3, made_at: 0, origin: 'own',
  celebrity: false, self: false, adult: false, ...o,
})
function addFootage(g: G, o: Partial<FootageInit> = {}): string {
  g.commit(sys([{ op: 'media.make', footage: ft({ made_at: toMinutes(g.state.time), ...o }) }]))
  return Object.keys(readMedia(g.state).footage).at(-1)!
}
function addRec(g: G, o: Rec = {}): string {
  g.commit(sys([{
    op: 'media.add',
    record: { at: toMinutes(g.state.time), source: { kind: 'battle', ref: 'bx' }, label: '一場測試的戰鬥', by: 'pc', grade: 1, type: 'battle', involves: { factions: [], people: [] }, marks: [], exclusive: true, ...o },
  }]))
  return Object.values(readMedia(g.state).records).at(-1)!.id
}
const media = (g: G) => readMedia(g.state)

describe('cut_angle：剪輯的自由行動', () => {
  it('清單是這一組素材選得了的角度；AI 回清單裡的 → 當 cut 的 angle，剪出來的片就是那個角度', async () => {
    const { g, fake } = makeMedia({ fake: intentReplies({ picks: { angle: ['hero'] } }) })
    const a = addFootage(g, { type: 'battle' })
    const r = await g.readIntent('cut_angle', '我想把這段拍成英雄的故事', { parts: [a] })
    expect(r).toEqual({ picks: { angle: ['hero'] }, source: 'ai' })
    const input = { fields: intentFieldsOf(fake!.requestsFor('intent')[0]!) as Rec }
    const offered = input.fields.angle.from.map((o: Rec) => o.id).sort()
    expect(offered).toEqual(angleOptions(g.k, g.state, [a]).filter((o) => o.can).map((o) => o.id).sort())
    expect(offered).not.toContain('daily')
    expect(offered).not.toContain('expose')
    g.commit(cut(g.k, g.state, { parts: [a], angle: r.picks.angle![0]! }))
    expect(Object.values(media(g).clips)[0]!.angle).toBe('hero')
  })

  it('素材類型對不上的角度（戰鬥類的揭弊、日常）回了也不會被用：驗證不過、重試、再錯走退路（紀實）', async () => {
    const bad = { json: { picks: { angle: ['expose'] } } }
    const { g } = makeMedia({ fake: { byTask: { intent: [bad, bad] } } })
    const a = addFootage(g, { type: 'battle' })
    const r = await g.readIntent('cut_angle', '揭發他們', { parts: [a] })
    expect(r).toMatchObject({ picks: { angle: ['documentary'] }, source: 'fallback' })
    expect(r.problems!.join('｜')).toMatch(/picks\.angle：.*expose.*不在清單裡/)
  })

  it('全部走退路是紀實；沒有玩家的字、AI 關著也是紀實；跨兩個類型的素材只列兩邊都收的', async () => {
    const off = makeMedia({ off: true })
    const a = addFootage(off.g, { type: 'battle' })
    expect(await off.g.readIntent('cut_angle', '隨便', { parts: [a] })).toEqual({ picks: { angle: ['documentary'] }, source: 'fallback' })
    const t = makeMedia()
    const b = addFootage(t.g, { type: 'battle' })
    const c = addFootage(t.g, { type: 'intimate' })
    expect(await t.g.readIntent('cut_angle', '', { parts: [b] })).toEqual({ picks: { angle: ['documentary'] }, source: 'fallback' })
    const r = await t.g.readIntent('cut_angle', '兩段合起來講', { parts: [b, c] })
    const offered = angleOptions(t.g.k, t.g.state, [b, c]).filter((o) => o.can).map((o) => o.id)
    expect(offered).toContain('documentary')
    expect(offered).not.toContain('hero')
    expect(offered).toContain(r.picks.angle![0])
    expect(requestsOf(t.fake, 'intent')).toHaveLength(1)
  })

  it('素材本身剪不了（只剩 1 次）：清單是空的、退路是空的，不丟錯；性質：隨機的回應不論回什麼，結果都在清單裡', async () => {
    const { g } = makeMedia()
    const one = addFootage(g, { uses: 1 })
    expect((await g.readIntent('cut_angle', '剪', { parts: [one] })).picks).toEqual({ angle: [] })
    const a = addFootage(g, { type: 'scandal' })
    const ids = angleOptions(g.k, g.state, [a]).filter((o) => o.can).map((o) => o.id)
    const rng = deriveRng({ seed: 3, cursor: 0 }, 'ai-media/cut_angle')
    const junk = (): unknown => rng.pick([{ picks: { angle: [rng.pick([...ids, 'daily', 'no_such', ''])] } }, { picks: { angle: ids.slice(0, 2) } }, { picks: {} }, { angle: ['hero'] }, 'x'])
    const t = makeMedia({ fake: { byTask: { intent: Array.from({ length: 700 }, () => ({ json: junk() })) } } })
    const b = addFootage(t.g, { type: 'scandal' })
    for (let i = 0; i < 300; i++) {
      const r = await t.g.readIntent('cut_angle', `說法 ${i}`, { parts: [b] })
      expect(r.picks.angle).toHaveLength(1)
      expect(ids).toContain(r.picks.angle![0])
    }
  })
})

describe('footage_caption：素材的標題與說明', () => {
  const rec = (g: G, o: Rec = {}): string => addRec(g, { involves: { factions: ['f_a'], people: ['npc_boss'] }, ...o })

  it('media.convert 的報告帶代辦；AI 回了合格的 → 標題與說明換了，品質、次數、類型、可信都沒變', async () => {
    const { g, fake } = makeMedia({ fake: textReplies({ title: '倉庫槍戰全紀錄', blurb: '大老闆的人在倉庫外被攔下。' }) })
    const id = rec(g)
    const [r] = g.commit(convertDraft(g.k, g.state, id))
    expect(r!.texts).toEqual([{ slot: 'footage_caption', ref: id }])
    const f0 = structuredClone(Object.values(media(g).footage)[0]!)
    await g.textsIdle()
    const f1 = Object.values(media(g).footage)[0]!
    expect(f1.title).toBe('倉庫槍戰全紀錄')
    expect(f1.text).toBe('大老闆的人在倉庫外被攔下。')
    const { title: _t, text: _x, ...rest0 } = f0
    const { title: _t1, text: _x1, ...rest1 } = f1
    expect(rest1).toEqual(rest0)
    // 名字只能是那一則紀錄涉及的人與勢力；玩家的字之類的原樣放進上下文
    const req = fake!.requestsFor('text')[0]!
    expect(sectionOf(req, 'names')).toBe('大老闆、星旗')
    expect(sentLimits(req)).toEqual({ title: { max: 20 }, blurb: { max: 60 } })
    expect(sectionOf(req, 'context')).toContain('這一則紀錄：一場測試的戰鬥')
  })

  it('超長（標題 21 字、說明 61 字）、夾帶欄位、提到不在清單裡的角色（路人甲乙）：不寫，原本的字留著', async () => {
    const cases = [{ title: 'x'.repeat(21), blurb: '短。' }, { title: '短', blurb: 'y'.repeat(61) }, { ...GOOD, viewers: 99 }, { title: '路人甲乙出現了', blurb: '短。' }]
    for (const bad of cases) {
      const { g } = makeMedia({ fake: { byTask: { text: [{ json: bad }, { json: bad }] } } })
      const id = rec(g)
      g.commit(convertDraft(g.k, g.state, id))
      const f0 = structuredClone(Object.values(media(g).footage)[0]!)
      await g.textsIdle()
      expect(Object.values(media(g).footage)[0]).toEqual(f0)
      expect(fills(g)).toHaveLength(0)
    }
    // 剛好 20 字與 60 字可以
    const ok = makeMedia({ fake: textReplies({ title: 'x'.repeat(20), blurb: 'y'.repeat(60) }) })
    ok.g.commit(convertDraft(ok.g.k, ok.g.state, rec(ok.g)))
    await ok.g.textsIdle()
    expect(Object.values(media(ok.g).footage)[0]!.title).toHaveLength(20)
  })

  it('成人的那一件走成人路由、一般的不走', async () => {
    const adult = makeMedia()
    adult.g.commit(convertDraft(adult.g.k, adult.g.state, rec(adult.g, { marks: ['adult'], type: 'intimate' })))
    await adult.g.textsIdle()
    expect(requestsOf(adult.fake, 'text').map((r) => r.adult)).toEqual([true])
    const plain = makeMedia()
    plain.g.commit(convertDraft(plain.g.k, plain.g.state, rec(plain.g)))
    await plain.g.textsIdle()
    expect(requestsOf(plain.fake, 'text').map((r) => r.adult)).toEqual([undefined])
  })

  it('寫回之後素材的品質與次數、各項數字都沒變（和 AI 關著的同一局逐項對）；AI 關著沒有請求', async () => {
    await sameNumbers(
      (ai) => makeMedia(ai ? {} : { off: true }).g,
      (g) => { g.commit(convertDraft(g.k, g.state, rec(g))) },
    )
    const off = makeMedia({ ai: { ai: 0 } })
    off.g.commit(convertDraft(off.g.k, off.g.state, rec(off.g)))
    await off.g.textsIdle()
    expect(off.fake!.requests).toHaveLength(0)
    const some = makeMedia({ ai: { texts: { footage_caption: false } } })
    some.g.commit(convertDraft(some.g.k, some.g.state, rec(some.g)))
    await some.g.textsIdle()
    expect(some.fake!.requests).toHaveLength(0)
  })
})

describe('clip_caption：片的標題與簡介', () => {
  const clipsOf = (g: G) => Object.values(media(g).clips)

  it('玩家兩格都空著：cut 的報告有代辦；寫回之後標題與簡介換了，titled 還是沒有，三個數字與 card 沒變', async () => {
    const { g, fake } = makeMedia({ fake: textReplies({ title: '倉庫的英雄', intro: '一個人守住了整座倉庫。' }) })
    const a = addFootage(g, { type: 'battle' })
    const [r] = g.commit(cut(g.k, g.state, { parts: [a], angle: 'hero' }))
    expect(r!.texts).toHaveLength(1)
    expect(r!.texts![0]!.slot).toBe('clip_caption')
    const c0 = structuredClone(clipsOf(g)[0]!)
    expect(c0.titled).toBeUndefined()
    await g.textsIdle()
    const c1 = clipsOf(g)[0]!
    expect(c1.title).toBe('倉庫的英雄')
    expect(c1.intro).toBe('一個人守住了整座倉庫。')
    expect(c1.titled).toBeUndefined()
    expect(c1.own_title).toBeUndefined()
    const { title: _t, intro: _i, ...rest0 } = c0
    const { title: _t1, intro: _i1, ...rest1 } = c1
    expect(rest1).toEqual(rest0)
    expect(sentLimits(fake!.requestsFor('text')[0]!)).toEqual({ title: { max: 30 }, intro: { max: 100 } })
    // 之後玩家照樣可以改
    g.commit(retitle(g.k, g.state, c1.id, { title: '我自己取的' }))
    expect(clipsOf(g)[0]).toMatchObject({ title: '我自己取的', own_title: true, titled: true })
  })

  it('玩家寫了標題或簡介的那一支：報告上沒有 clip_caption 的代辦，也不發請求', async () => {
    for (const own of [{ title: '玩家的標題' }, { intro: '玩家的簡介' }, { title: '玩家的標題', intro: '玩家的簡介' }]) {
      const { g, fake } = makeMedia()
      const a = addFootage(g, { type: 'battle' })
      const [r] = g.commit(cut(g.k, g.state, { parts: [a], angle: 'hero', ...own } as CutInput))
      expect(r!.texts).toBeUndefined()
      await g.textsIdle()
      expect(fake!.requests).toHaveLength(0)
      expect(clipsOf(g)[0]!.titled).toBe(true)
    }
  })

  it('還在路上的時候玩家用 retitle 改了：回來時 input 回 null，不蓋掉玩家的字', async () => {
    const { g } = makeMedia({ fake: { byTask: { text: [{ json: { title: 'AI 的標題', intro: 'AI 的簡介。' }, delayMs: 40 }] } } })
    const a = addFootage(g, { type: 'battle' })
    g.commit(cut(g.k, g.state, { parts: [a], angle: 'hero' }))
    const id = clipsOf(g)[0]!.id
    g.commit(retitle(g.k, g.state, id, { title: '玩家搶先改的' }))
    await g.textsIdle()
    expect(clipsOf(g)[0]).toMatchObject({ title: '玩家搶先改的', titled: true, own_title: true })
    expect(clipsOf(g)[0]!.intro).not.toBe('AI 的簡介。')
    expect(fills(g)).toHaveLength(0)
  })

  it('超長（標題 31 字、簡介 101 字）不寫；成人的片走成人路由；寫回之後素材與片的次數、品質都沒變', async () => {
    const bad = { title: 'x'.repeat(31), intro: '短。' }
    const t = makeMedia({ fake: { byTask: { text: [{ json: bad }, { json: bad }] } } })
    t.g.commit(cut(t.g.k, t.g.state, { parts: [addFootage(t.g)], angle: 'hero' }))
    const before = structuredClone(clipsOf(t.g)[0]!)
    await t.g.textsIdle()
    expect(clipsOf(t.g)[0]).toEqual(before)
    const adult = makeMedia()
    adult.g.commit(cut(adult.g.k, adult.g.state, { parts: [addFootage(adult.g, { type: 'intimate', adult: true })], angle: 'daily' }))
    await adult.g.textsIdle()
    expect(requestsOf(adult.fake, 'text').map((r) => r.adult)).toEqual([true])
    await sameNumbers(
      (ai) => makeMedia(ai ? {} : { off: true }).g,
      (g) => { g.commit(cut(g.k, g.state, { parts: [addFootage(g)], angle: 'hero' })) },
    )
  })
})

// ===================================================================================================================
// 社交：post_text、feed_text
// ===================================================================================================================

const SOCIAL_TOY: Feature = {
  id: 'social_toy',
  install(k: Kernel) {
    k.content.defineKind({ kind: 'district', owner: 'social_toy', validate: () => [] })
    const def = (kind: string, name: string, extra: Rec = {}) => k.meters.define({ kind, owner: 'social_toy', name, min: 0, max: 100, start: 0, keyed: 'none', ...extra } as never)
    def('credibility', '公信力', { start: 50 })
    def('reco', '推薦權重', { min: -3, max: 3 })
    def('subs', '訂閱', { max: Infinity })
    def('fame', '豔名', { keyed: 'district' })
    def('popularity', '人氣', { keyed: 'npc' })
    def('affinity', '親密度', { keyed: 'npc' })
  },
}

function makeSocial(o: { fake?: FakeProviderOpts | true; ai?: Record<string, unknown>; off?: boolean; followers?: number } = {}): { g: G; fake: ReturnType<typeof makeGame>['fake'] } {
  const t = makeGame({
    features: [SOCIAL_TOY, mediaFeature, socialFeature], content: [METER_CONTENT, { id: 'social_ai_pack', content: { district: [{ id: 'test', name: '測試區' }], npc: [{ id: 'npc_bob', name: '波比' }] } }], seed: 7,
    actors: [makeActor({ id: 'npc_bob', name: '波比', role: 'npc' })],
    patch: { time: { day: 3, hour: 10, minute: 0 }, meters: { followers: { _: o.followers ?? 400 } } } as Partial<GameState>,
    ...(o.off ? {} : { fake: o.fake ?? true, ai: { ai: 1, ...(o.ai ?? {}) } }),
  })
  // 工廠的狀態沒有經過 game.new：把 social 的空狀態放進去（真的開局由 game.new 的掛鉤放）
  t.game.state.ext.social = blankSocial()
  return { g: t.game, fake: t.fake }
}

const socFootage = (g: G, o: Rec = {}): string => {
  g.commit(sys([{
    op: 'media.make',
    footage: { title: '碼頭的一段畫面', text: '', type: 'daily', quality: 3, authentic: 'real', exclusive: false, involves: { factions: [], people: [] }, uses: 3, made_at: toMinutes(g.state.time), origin: 'own', celebrity: false, self: false, adult: false, ...o },
  }]))
  return `ft${readMedia(g.state).seq}`
}
const posts = (g: G) => readSocial(g.state).posts

describe('post_text：貼文的正文與留言', () => {
  const GOODPOST = { text: '碼頭那天的畫面，終於剪好了。', comments: ['太讚了', '終於等到', '好看', '支持', '分享了'] }

  it('social.post 的報告帶代辦；寫回之後正文換了、留言的條數照愛心的多寡定（每 50 個愛心一句，最多 5）；觸及、愛心、追蹤都沒變', async () => {
    const { g } = makeSocial({ fake: textReplies(GOODPOST), followers: 3000 })
    const f = socFootage(g)
    const likes = postPreview(g.k, g.state, f)!.likes
    expect(likes).toBeGreaterThanOrEqual(100)
    const [r] = g.commit(post(g.k, g.state, f))
    expect(r!.texts).toEqual([{ slot: 'post_text', ref: 'sp1' }])
    const p0 = structuredClone(posts(g)[0]!)
    await g.textsIdle()
    const p1 = posts(g)[0]!
    expect(p1.text).toBe(GOODPOST.text)
    expect(p1.remarks).toEqual(GOODPOST.comments.slice(0, remarkCount(likes)))
    expect(p1.remarks!.length).toBe(Math.min(5, Math.floor(likes / 50)))
    const { text: _t, remarks: _r, ...rest0 } = p0
    const { text: _t1, remarks: _r1, ...rest1 } = p1
    expect(rest1).toEqual(rest0)
    expect(socialView(g.k, g.state).posts[0]!.remarks).toEqual(p1.remarks)
  })

  it('愛心不到 50：正文換了、沒有留言；愛心 50～99 一句；很多愛心最多五句', async () => {
    expect(remarkCount(0)).toBe(0)
    expect(remarkCount(49)).toBe(0)
    expect(remarkCount(50)).toBe(1)
    expect(remarkCount(149)).toBe(2)
    expect(remarkCount(100000)).toBe(5)
    const small = makeSocial({ fake: textReplies(GOODPOST), followers: 10 })
    expect(postPreview(small.g.k, small.g.state, socFootage(small.g))!.likes).toBeLessThan(50)
    small.g.commit(post(small.g.k, small.g.state, 'ft1'))
    await small.g.textsIdle()
    expect(posts(small.g)[0]!.text).toBe(GOODPOST.text)
    expect(posts(small.g)[0]!.remarks).toBeUndefined()
  })

  it('正文超過 80 字、留言超過 30 字或六句、夾帶欄位：不寫，原本的字留著', async () => {
    for (const bad of [{ ...GOODPOST, text: 'x'.repeat(81) }, { ...GOODPOST, comments: ['y'.repeat(31)] }, { ...GOODPOST, comments: ['1', '2', '3', '4', '5', '6'] }, { ...GOODPOST, likes: 99999 }]) {
      const { g } = makeSocial({ fake: { byTask: { text: [{ json: bad }, { json: bad }] } }, followers: 3000 })
      g.commit(post(g.k, g.state, socFootage(g)))
      const p0 = structuredClone(posts(g)[0]!)
      await g.textsIdle()
      expect(posts(g)[0]).toEqual(p0)
      expect(fills(g)).toHaveLength(0)
    }
    const edge = makeSocial({ fake: textReplies({ text: 'x'.repeat(80), comments: ['y'.repeat(30)] }), followers: 3000 })
    edge.g.commit(post(edge.g.k, edge.g.state, socFootage(edge.g)))
    await edge.g.textsIdle()
    expect(posts(edge.g)[0]!.text).toHaveLength(80)
  })

  it('成人的素材走成人路由、一般的不走；貼文記下 adult', async () => {
    const adult = makeSocial({ followers: 3000 })
    adult.g.commit(post(adult.g.k, adult.g.state, socFootage(adult.g, { adult: true, type: 'intimate' })))
    await adult.g.textsIdle()
    expect(requestsOf(adult.fake, 'text').map((r) => r.adult)).toEqual([true])
    expect(posts(adult.g)[0]!.adult).toBe(true)
    const plain = makeSocial({ followers: 3000 })
    plain.g.commit(post(plain.g.k, plain.g.state, socFootage(plain.g)))
    await plain.g.textsIdle()
    expect(requestsOf(plain.fake, 'text').map((r) => r.adult)).toEqual([undefined])
    expect(posts(plain.g)[0]!.adult).toBeUndefined()
  })

  it('名字：原本貼文裡引用的角色（波比）AI 可以用；沒出現過的角色不行；寫回之後追蹤、觸及、愛心等數字都沒變（和 AI 關著的同一局逐項對）', async () => {
    const quote = makeSocial({ followers: 3000, fake: { byTask: { text: [{ json: { text: '波比看到這段會笑。', comments: ['好'] } }] } } })
    quote.g.commit(post(quote.g.k, quote.g.state, socFootage(quote.g, { title: '和波比的碼頭' })))
    await quote.g.textsIdle()
    expect(posts(quote.g)[0]!.text).toBe('波比看到這段會笑。')
    const stranger = makeSocial({ followers: 3000, fake: { byTask: { text: [{ json: { text: '波比看到這段會笑。', comments: ['好'] } }, { json: { text: '波比看到這段會笑。', comments: ['好'] } }] } } })
    stranger.g.commit(post(stranger.g.k, stranger.g.state, socFootage(stranger.g)))
    await stranger.g.textsIdle()
    expect(posts(stranger.g)[0]!.text).not.toBe('波比看到這段會笑。')
    await sameNumbers(
      (ai) => makeSocial({ followers: 3000, ...(ai ? {} : { off: true }) }).g,
      (g) => { g.commit(post(g.k, g.state, socFootage(g))) },
    )
  })
})

describe('feed_text：動態牆', () => {
  const finish = (summary: string, extra: Partial<ReportDraft> = {}): ReportDraft => rep('commission.finish', { outcome: { result: 'ok', summary }, ...extra })

  it('動態牆是純函式：feedFillRefs 列出還沒有字的貼文，fillTexts 補一次；之後 feedView 用快取的字、沒有快取的用模板', async () => {
    const { g, fake } = makeSocial({ fake: textReplies({ text: '剛剛路過，看到碼頭那邊亂成一團。' }) })
    g.commit(finish('碼頭那邊出事了。大家都在跑。'))
    const before = feedView(g.k, g.state)
    expect(before.map((p) => p.text)).toEqual(['路過的人拍到一角：碼頭那邊出事了。'])
    const refs = feedFillRefs(g.k, g.state)
    expect(refs).toEqual([before[0]!.id])
    const snapshot = JSON.stringify(g.state)
    expect(JSON.stringify(g.state)).toBe(snapshot)
    await g.fillTexts('feed_text', refs)
    const after = feedView(g.k, g.state)
    expect(after[0]!.text).toBe('剛剛路過，看到碼頭那邊亂成一團。')
    expect({ ...after[0]!, text: '' }).toEqual({ ...before[0]!, text: '' })
    expect(readSocial(g.state).feed_text).toEqual({ [before[0]!.id]: '剛剛路過，看到碼頭那邊亂成一團。' })
    expect(feedFillRefs(g.k, g.state)).toEqual([])
    expect(sentLimits(fake!.requestsFor('text')[0]!)).toEqual({ text: { max: 60 } })
    // 再叫一次不重複請求
    await g.fillTexts('feed_text', feedFillRefs(g.k, g.state))
    expect(fake!.requestsFor('text')).toHaveLength(1)
  })

  it('超過 60 字、夾帶欄位不寫；帶 adult 的貼文永遠是固定的那一句、也不發請求', async () => {
    const bad = { json: { text: 'x'.repeat(61) } }
    const t = makeSocial({ fake: { byTask: { text: [bad, bad] } } })
    t.g.commit(finish('碼頭那邊出事了。'))
    await t.g.fillTexts('feed_text', feedFillRefs(t.g.k, t.g.state))
    expect(feedView(t.g.k, t.g.state)[0]!.text).toBe('路過的人拍到一角：碼頭那邊出事了。')
    expect(readSocial(t.g.state).feed_text).toBeUndefined()
    const a = makeSocial()
    a.g.commit(finish('不方便說的事。', { adult: true }))
    expect(feedFillRefs(a.g.k, a.g.state)).toEqual([])
    const id = feedView(a.g.k, a.g.state)[0]!.id
    await a.g.fillTexts('feed_text', [id])
    expect(requestsOf(a.fake, 'text')).toHaveLength(0)
    expect(feedView(a.g.k, a.g.state)[0]).toMatchObject({ text: '發了一則不方便細說的貼文。', adult: true })
  })

  it('快取最多一百筆，舊的丟掉；AI 關著的局 feedView 逐則和模板相同、快取是空的', async () => {
    const { g } = makeSocial()
    const seen: string[] = []
    for (let round = 0; round < 4; round++) {
      for (let i = 0; i < 30; i++) g.commit(finish(`第 ${round} 批的第 ${i} 件事。`))
      const refs = feedFillRefs(g.k, g.state)
      seen.push(...refs)
      await g.fillTexts('feed_text', refs)
    }
    const cache = readSocial(g.state).feed_text!
    expect(Object.keys(cache)).toHaveLength(100)
    expect(Object.keys(cache)).toEqual(seen.slice(-100))
    const off = makeSocial({ off: true })
    off.g.commit(finish('碼頭那邊出事了。'))
    await off.g.fillTexts('feed_text', feedFillRefs(off.g.k, off.g.state))
    expect(readSocial(off.g.state).feed_text).toBeUndefined()
    expect(feedView(off.g.k, off.g.state)[0]!.text).toBe('路過的人拍到一角：碼頭那邊出事了。')
  })
})

// ===================================================================================================================
// 輿論戰：pr_move（預先問）、pr_line
// ===================================================================================================================

const SC: Record<string, number> = { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }
const INV = { factions: ['f_alpha'], people: [], types: ['scandal'] }
const always = (...ids: string[]) => ids.map((id) => ({ do: id, when: 'always' }))
const OPINION_PACK: ContentPack = {
  id: 'ai_opinion_pack',
  content: {
    topic: [{ id: 'tp_ignite', name: '測試引爆', kind: 'ignite', scores: SC, involves: INV }],
    pr_opponent: [
      { id: 'pr_1', name: '小公司的公關', faction: 'f_alpha', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }, { do: 'counter', when: 'always' }, { do: 'deny', when: 'always' }] },
      { id: 'pr_mix', name: '什麼都會的公關', faction: 'f_alpha', strength: 2, start: 'opposite', cell_priority: {}, actions: [...always('mute', 'release', 'deny', 'counter')] },
      { id: 'pr_3', name: '老練的公關', faction: 'f_beta', strength: 3, start: 'opposite', cell_priority: {}, actions: [...always('chase', 'release', 'release', 'release', 'lawyer', 'takedown')] },
      { id: 'pr_mimic', name: '另一個主播', strength: 2, start: 'opposite', cell_priority: {}, mimic: { open: [3, 3] }, actions: [...always('release', 'deny', 'fuel', 'line', 'guard', 'shift', 'army')] },
    ],
  },
}
const CRED_STUB: Feature = meterFeature(testMeter({ kind: 'credibility', owner: 'test', name: '公信力', min: 0, max: 100, start: 50 }))

function makeOpinion(o: { fake?: FakeProviderOpts | true; ai?: Record<string, unknown>; off?: boolean; seed?: number } = {}): { g: G; fake: ReturnType<typeof makeGame>['fake'] } {
  const t = makeGame({
    features: [CRED_STUB, opinionFeature], content: [METER_CONTENT, OPINION_PACK], seed: o.seed ?? 7,
    actors: [makeActor({ id: 'bud', name: '夥伴', role: 'companion' })],
    patch: { time: { day: 3, hour: 10, minute: 0 } } as Partial<GameState>,
    ...(o.off ? {} : { fake: o.fake ?? true, ai: { ai: 1, ...(o.ai ?? {}) } }),
  })
  return { g: t.game, fake: t.fake }
}
const begin = (g: G, foe: string): void => void g.launch('opinion', { topic: 'tp_ignite', foe })
const W = (g: G): War => readWar(g.state)!
/** 對手那一回合做了哪些行動（照發生的順序）。 */
const foeDoes = (r: Report | ReportDraft): string[] => r.timeline.map((b) => b.tag ?? '').filter((t) => /^opinion\.foe\.(release|deny|mute|counter|lawyer|takedown|chase|fuel|line|guard|shift|army|host)$/.test(t)).map((t) => t.slice('opinion.foe.'.length))
const foeCaptures = (r: Report | ReportDraft): Array<string | null> => r.timeline.filter((b) => b.tag === 'opinion.foe.capture').map((b) => ((b.data as Rec).cell ?? null) as string | null)
const unText = <T extends { texts?: unknown }>(d: T): Omit<T, 'texts'> => { const { texts: _t, ...rest } = d; return rest }

describe('pr_move：對手的計畫（預先問）', () => {
  it('foePreview：這一回合的公關點、付得起而且條件成立的行動（性格表的順序、每一種一次）、佔得了的格子；不是你的回合是 null', () => {
    const { g } = makeOpinion()
    expect(foePreview(g.k, g.state)).toBeNull()
    begin(g, 'pr_mix')
    W(g).voice.foe = 6
    const p = foePreview(g.k, g.state)!
    expect(p.pts).toBe(4)
    expect(p.actions.map((a) => a.id)).toEqual(['mute', 'release', 'deny', 'counter'])
    expect(p.actions.map((a) => a.cost)).toEqual([1, 1, 2, 2])
    expect(p.capture.length).toBeGreaterThan(0)
    expect(foePlanText(g.k, g.state)).toContain('什麼都會的公關')
    // 強度 3：追擊、律師函、下架看條件（下架要有丟得掉的牌；律師函最後一回合不行）
    const t = makeOpinion()
    begin(t.g, 'pr_3')
    expect(foePreview(t.g.k, t.g.state)!.actions.map((a) => a.id)).toContain('chase')
    // 預覽是純函式：不改狀態
    const snap = JSON.stringify(t.g.state)
    foePreview(t.g.k, t.g.state)
    foePlanText(t.g.k, t.g.state)
    expect(JSON.stringify(t.g.state)).toBe(snap)
    // 戰役結束之後沒有預覽
    W(t.g).turn = 'ended'
    expect(foePreview(t.g.k, t.g.state)).toBeNull()
    expect(foePlanText(t.g.k, t.g.state)).toBe('')
  })

  it('預先問：清單是 foePreview 算好的；AI 回清單裡的 → 當 endTurn 的 foe_plan，對手照它排的順序做', async () => {
    const { g, fake } = makeOpinion({ fake: intentReplies({ picks: { actions: ['counter', 'deny'], capture: ['none'] } }) })
    begin(g, 'pr_mix')
    solo(W(g))
    const r = await g.readIntent('pr_move', foePlanText(g.k, g.state))
    expect(r).toEqual({ picks: { actions: ['counter', 'deny'], capture: ['none'] }, source: 'ai' })
    const input = { fields: intentFieldsOf(fake!.requestsFor('intent')[0]!) as Rec }
    expect(input.fields.actions.from.map((o: Rec) => o.id)).toEqual(['mute', 'release', 'deny', 'counter'])
    expect(input.fields.capture.from.map((o: Rec) => o.id)).toContain('none')
    expect([input.fields.actions.min, input.fields.actions.max, input.fields.capture.min, input.fields.capture.max]).toEqual([0, 4, 1, 2])
    const plan = foePlanFromPicks(r.picks)
    const [turn] = g.commit(endTurn(g.k, g.state, { foe_plan: plan! }))
    // 計畫：反爆料、否認，4 點剛好花完
    expect(foeDoes(turn!)).toEqual(['counter', 'deny'])
    // 沒給計畫（性格表）：降流、發稿、否認
    const base = makeOpinion()
    begin(base.g, 'pr_mix')
    solo(W(base.g))
    const [t0] = base.g.commit(endTurn(base.g.k, base.g.state))
    expect(foeDoes(t0!)).toEqual(['mute', 'release', 'deny'])
  })

  it('計畫裡夾一個付不起的行動：那一步改照性格表，其餘照做；不在對手的行動表上的也一樣', () => {
    // pr_1：強度 1、2 點公關點；表是發稿（1）、反爆料（2）、否認（2）
    const run = (actions: string[]) => {
      const { g } = makeOpinion()
      begin(g, 'pr_1')
      solo(W(g))
      expect(foePreview(g.k, g.state)!.pts).toBe(2)
      return foeDoes(endTurn(g.k, g.state, { foe_plan: { actions, capture: ['none'] } }))
    }
    // 發稿（做）、反爆料（只剩 1 點：付不起 → 照性格表：發稿）、否認（沒點了）
    expect(run(['release', 'counter', 'deny'])).toEqual(['release', 'release'])
    // 清單外的行動：照性格表那一步（發稿），剩 1 點否認付不起，也照性格表（發稿）；付得起的照做（否認）
    expect(run(['no_such', 'deny'])).toEqual(['release', 'release'])
    expect(run(['deny', 'no_such'])).toEqual(['deny'])
    // 兩步都不在表上：各自照性格表（發稿、發稿）
    expect(run(['lawyer', 'mute'])).toEqual(['release', 'release'])
  })

  it('沒給計畫、空的計畫、形狀不對的計畫：和沒有計畫逐份相同（時間線與變更）；AI 關著的退路就是空的計畫', async () => {
    const draftsOf = (foe_plan?: unknown) => {
      const { g } = makeOpinion({ seed: 21 })
      begin(g, 'pr_mix')
      solo(W(g))
      return unText(endTurn(g.k, g.state, foe_plan === undefined ? {} : { foe_plan: foe_plan as never }))
    }
    const base = draftsOf()
    for (const plan of [{ actions: [], capture: ['none'] }, {}, { actions: 'release', capture: 7 }, null, 'x', { actions: [3, null], capture: [{}] }]) {
      expect(JSON.stringify(draftsOf(plan)), JSON.stringify(plan)).toBe(JSON.stringify(base))
    }
    const off = makeOpinion({ off: true, seed: 21 })
    begin(off.g, 'pr_mix')
    solo(W(off.g))
    const r = await off.g.readIntent('pr_move', foePlanText(off.g.k, off.g.state))
    expect(r).toEqual({ picks: { actions: [], capture: ['none'] }, source: 'fallback' })
    expect(JSON.stringify(unText(endTurn(off.g.k, off.g.state, { foe_plan: foePlanFromPicks(r.picks)! })))).toBe(JSON.stringify(base))
  })

  it('要佔的格子：佔得了就照 AI 的；「不指定」或佔不了的照性格表', () => {
    const turnWith = (capture: string[]) => {
      const { g } = makeOpinion({ seed: 3 })
      begin(g, 'pr_1')
      solo(W(g))
      W(g).voice.foe = 8
      return foeCaptures(endTurn(g.k, g.state, { foe_plan: { actions: [], capture } }))
    }
    const { g } = makeOpinion({ seed: 3 })
    begin(g, 'pr_1')
    solo(W(g))
    W(g).voice.foe = 8
    const can = foePreview(g.k, g.state)!.capture
    expect(can.length).toBeGreaterThan(1)
    const base = turnWith(['none'])
    const other = can.find((c) => c !== base[0])!
    expect(turnWith([other])).toEqual([other])
    expect(turnWith(['no_such_cell'])).toEqual(base)
    expect(turnWith(['relay'].filter((c) => !can.includes(c as never)))).toEqual(base)
  })

  it('mimic：清單就是程式這一回合開放的那幾種（和對手回合裡開的是同一組）', () => {
    const { g } = makeOpinion({ seed: 9 })
    begin(g, 'pr_mimic')
    solo(W(g))
    const preview = foePreview(g.k, g.state)!.actions.map((a) => a.id)
    expect(preview.length).toBeLessThanOrEqual(3)
    const [turn] = g.commit(endTurn(g.k, g.state))
    const open = (turn!.timeline.find((b) => b.tag === 'opinion.foe.open')!.data as Rec).open as string[]
    expect(open).toHaveLength(3)
    expect(preview.every((id) => open.includes(id))).toBe(true)
    // 計畫只能用開放的：清單外的（沒開放的招）那一步改照性格表
    const t = makeOpinion({ seed: 9 })
    begin(t.g, 'pr_mimic')
    solo(W(t.g))
    const closed = ['release', 'deny', 'fuel', 'line', 'guard', 'shift', 'army'].find((id) => !open.includes(id))!
    const done = foeDoes(endTurn(t.g.k, t.g.state, { foe_plan: { actions: [closed], capture: ['none'] } }))
    expect(done).not.toContain(closed)
  })

  it('性質：不論 AI 回什麼，挑到的行動都在清單裡；用它的計畫打完整場不丟錯、戰役的資料一直合格', async () => {
    const rng = deriveRng({ seed: 5, cursor: 0 }, 'ai-media/pr_move')
    const ids = ['release', 'deny', 'mute', 'counter', 'lawyer', 'takedown', 'chase', 'bribe', 'visit', 'no_such', '']
    const junk = (): unknown => rng.next() < 0.5
      ? { picks: { actions: [...new Set(Array.from({ length: rng.int(0, 4) }, () => rng.pick(ids)))], capture: [rng.pick([...OPINION_CELLS, 'none', 'no_cell'])] } }
      : rng.pick([{ picks: {} }, { actions: ['release'] }, 'x', { picks: { actions: 'release', capture: 'none' } }])
    for (let round = 0; round < 12; round++) {
      const { g } = makeOpinion({ seed: 30 + round, fake: { byTask: { intent: Array.from({ length: 40 }, () => ({ json: junk() })) } } })
      begin(g, round % 2 === 0 ? 'pr_3' : 'pr_mix')
      for (let i = 0; i < 12 && W(g).turn === 'you'; i++) {
        // 對手這一回合已經動過（它先手的回合）：不必問計畫
        if (W(g).foe_done) { expect(foePreview(g.k, g.state)).toBeNull(); g.commit(endTurn(g.k, g.state)); continue }
        const legal = foePreview(g.k, g.state)!
        const r = await g.readIntent('pr_move', foePlanText(g.k, g.state))
        for (const id of r.picks.actions ?? []) expect(legal.actions.map((a) => a.id)).toContain(id)
        for (const c of r.picks.capture ?? []) expect([...legal.capture, 'none']).toContain(c)
        expect(() => g.commit(endTurn(g.k, g.state, { foe_plan: foePlanFromPicks(r.picks)! }))).not.toThrow()
      }
    }
  })
})

describe('pr_line：對手的一句說法', () => {
  it('opinion.turn 的報告帶代辦；寫回之後對手的紀錄多一句（view.foe.line），戰役的數字都沒變', async () => {
    const { g } = makeOpinion({ fake: textReplies({ line: '我們尊重事實，也請各位冷靜。' }) })
    begin(g, 'pr_mix')
    expect((opinionView(g.k, g.state) as Rec).foe.line).toBeNull()
    // 結束第一回合：對手接連動第一回合的後手與第二回合的先手，只寫一句（記在它最後動的那一回合）
    const [turn] = g.commit(endTurn(g.k, g.state))
    expect(turn!.texts).toEqual([{ slot: 'pr_line', ref: `${W(g).id}#2` }])
    await g.textsIdle()
    expect((opinionView(g.k, g.state) as Rec).foe.line).toBe('我們尊重事實，也請各位冷靜。')
    expect(W(g).foe_state.line).toBe('我們尊重事實，也請各位冷靜。')
    expect(W(g).foe_state.line_ref).toBe(`${W(g).id}#2`)
    await sameNumbers(
      (ai) => makeOpinion(ai ? {} : { off: true }).g,
      (g2) => { begin(g2, 'pr_mix'); g2.commit(endTurn(g2.k, g2.state)) },
    )
  })

  it('超過 40 字、夾帶欄位不寫；AI 關著或 texts.pr_line 關掉不發請求；跑的時候戰役結了（認輸）就丟掉', async () => {
    for (const bad of [{ line: 'x'.repeat(41) }, { line: '短。', voice: 9 }]) {
      const { g } = makeOpinion({ fake: { byTask: { text: [{ json: bad }, { json: bad }] } } })
      begin(g, 'pr_mix')
      g.commit(endTurn(g.k, g.state))
      await g.textsIdle()
      expect(W(g).foe_state.line).toBeUndefined()
    }
    for (const t of [makeOpinion({ off: true }), makeOpinion({ ai: { texts: { pr_line: false } } })]) {
      begin(t.g, 'pr_mix')
      t.g.commit(endTurn(t.g.k, t.g.state))
      await t.g.textsIdle()
      expect(t.fake?.requests ?? []).toHaveLength(0)
    }
    const slow = makeOpinion({ fake: { byTask: { text: [{ json: { line: '太慢了。' }, delayMs: 30 }] } } })
    begin(slow.g, 'pr_mix')
    slow.g.commit(endTurn(slow.g.k, slow.g.state))
    slow.g.state.ext.opinion = undefined as never
    delete slow.g.state.ext.opinion
    await slow.g.textsIdle()
    expect(fills(slow.g)).toHaveLength(0)
  })
})

// ===================================================================================================================
// 拍賣：auction_cert、auction_patter
// ===================================================================================================================

const AU_MAP = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.F.F.F.#', 'E.1....2.E', '#........#', '##########'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '一號' }, { id: 'F2', at: [3, 1], mark: 'F', name: '二號' }, { id: 'F3', at: [5, 1], mark: 'F', name: '三號' }, { id: 'F4', at: [7, 1], mark: 'F', name: '四號' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const auPart = (id: string, type: string, grade: number, price: number): Rec => ({
  id, name: `零件${id}`, type, material: 'mech', brand: 'hz', grade, price, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new',
})
const auBp = (id: string, over: Rec = {}): Rec => ({ id, name: id, desc: `${id}。`, brand: 'hz', grade: 3, legal: 'register', price: 100, size: 1, weight: 1, require: [], optional: [], ...over })
const AU_PACK: ContentPack = {
  id: 'ai_auction_pack',
  content: {
    skill: [{ id: 'cyberware', name: '義體學', attr: 'tech', desc: '義體學。' }, { id: 'investigate', name: '調查', attr: 'intellect', desc: '調查。' }],
    faction: [{ id: 'f_eden', name: '伊甸園', short: '伊甸', class: 'corp' }],
    special_map: [AU_MAP],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 3, blocks: ['b_shops'], factions: ['f_eden'] }],
    block: [{ id: 'b_shops', district: 'd_hive', name: '店街', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_plain', name: '雜貨店' }, F2: { type: 'fac_auction', name: '白槌拍賣行' } } }],
    facility_type: [{ id: 'fac_plain', name: '雜貨店' }, { id: 'fac_auction', name: '拍賣行', auction: { house: 'h_white' } }],
    part: [auPart('pt_3a', 'sensor', 3, 3000), auPart('pt_3b', 'power', 3, 2400), auPart('pc_chip3', 'chip', 3, 2500), auPart('pc_chip4', 'chip', 4, 6000)],
    blueprint: [
      auBp('bp_c1', { kind: 'cyberware', name: '義眼', slot: 'eye', invasiveness: 'invasive', sink_cost: 5, require: [{ type: 'chip' }], stock: { chip: 'pc_chip3' } }),
      auBp('bp_c2', { kind: 'cyberware', name: '義臂', slot: 'arm', invasiveness: 'invasive', sink_cost: 6, grade: 4, require: [{ type: 'chip' }], stock: { chip: 'pc_chip4' } }),
    ],
    item: [{ id: 'it_art_a', name: '玻璃岸的畫', desc: '玻璃岸的畫。', category: 'misc', grade: 3, size: 1, legal: 'free', price: 100 }, { id: 'it_art_b', name: '會呼吸的雕塑', desc: '會呼吸的雕塑。', category: 'misc', grade: 3, size: 1, legal: 'free', price: 100 }],
    auction_house: [{ id: 'h_white', name: '白槌', weekday: 4, segment: 'prime', lots: [4, 6], kinds: ['part', 'cyberware', 'art'], must: ['part', 'cyberware'], bidders: [3, 6], member: { faction: 'f_eden', favor_min: 40, ref: true } }],
    auction_lot: [
      { id: 'l_p3a', kind: 'part', part: 'pt_3a', cert: '資料寫的鑑定書：原廠封條完整。' }, { id: 'l_p3b', kind: 'part', part: 'pt_3b' }, { id: 'l_c1', kind: 'cyberware', blueprint: 'bp_c1' },
      { id: 'l_c2', kind: 'cyberware', blueprint: 'bp_c2' }, { id: 'l_art_a', kind: 'art', item: 'it_art_a', market: 4000 }, { id: 'l_art_b', kind: 'art', item: 'it_art_b', market: 6000 },
    ],
    auction_bidder: [
      { id: 'b_a', name: '收藏家', interests: ['art'] }, { id: 'b_b', name: '採購員', interests: ['part', 'cyberware'], weight: 2 }, { id: 'b_c', name: '代理人', interests: ['cyberware', 'art'] },
    ],
  } as unknown as ContentPack['content'],
}
const AU_FRI = 11
const FAVOR: Feature = { id: 'favor_toy', install(k: Kernel) { k.meters.define({ kind: 'favor', owner: 'favor_toy', name: '好感', min: 0, max: 100, start: 0, keyed: 'faction', cap: { down: 100, up: 100 } }) } }
const AU_AT = { district: 'd_hive', block: 'b_shops', facility: 'F2' }

/** 請求的 <context>，一行一筆「鍵：值」。 */
const contextOf = (req: Parameters<typeof sectionOf>[0]): Record<string, string> => Object.fromEntries((sectionOf(req, 'context') ?? '').split('\n').map((l) => [l.slice(0, l.indexOf('：')), l.slice(l.indexOf('：') + 1)]))

/** 假的服務商：鑑定書與口白照請求裡的名字回（可以指定某一種回壞的）。 */
const auFake = (over: { cert?: unknown; patter?: unknown } = {}): FakeProviderOpts => ({
  byTask: {
    text: Array.from({ length: 200 }, () => (req: { messages: Array<{ role: string; content: string }> }) => {
      const input = { slot: JSON.parse(sectionOf(req as never, 'input')!).slot as string, context: contextOf(req as never) }
      if (input.slot === 'auction_cert') return { json: over.cert ?? { cert: `AI 鑑定書：${String(input.context['名字'])}` } }
      return { json: over.patter ?? { line: `AI 口白：第 ${String(input.context['第幾回合'])} 回合，${String(input.context['現在最高的人'])}。` } }
    }),
  },
})

function makeAuction(o: { fake?: FakeProviderOpts; off?: boolean; ai?: Record<string, unknown>; seed?: number } = {}): { g: G; fake: ReturnType<typeof makeGame>['fake'] } {
  const t = makeGame({
    features: [worldFeature, FAVOR, auctionFeature], content: [AU_PACK], seed: o.seed ?? 7,
    pc: { hp: 40, attrs: { reflex: 10, charm: 10, tech: 14, intellect: 14 }, skills: { cyberware: 2, investigate: 1 } } as never,
    patch: { time: { day: AU_FRI, hour: 19, minute: 10 }, money: { cred: 100000, cash: 100000 } } as Partial<GameState>,
    ...(o.off ? {} : { fake: o.fake ?? auFake(), ai: { ai: 1, ...(o.ai ?? {}) } }),
  })
  t.game.state.location = { ...AU_AT }
  t.game.commit(sys([{ op: 'meter', kind: 'favor', key: 'f_eden', set: 40 }]))
  return { g: t.game, fake: t.fake }
}
const enter = (g: G) => g.commit(enterDraft(g.k, g.state, { house: 'h_white', pay: 'cash' }))
const raise = (g: G) => g.commit(bidDraft(g.k, g.state, { act: 'raise', steps: 1 }))
const certs = (g: G): Record<string, string> => auctionOf(g.state).certs ?? {}

describe('auction_cert、auction_patter：M4 留給文字槽的兩格', () => {
  it('進場的報告帶每一件的鑑定書代辦與第一件的口白代辦；寫回之後畫面的鑑定書是 AI 的、沒寫的件用資料的', async () => {
    const { g } = makeAuction()
    const [r] = enter(g)
    const lots = auctionOf(g.state).run!.lots as Rec[]
    expect(r!.texts).toEqual([...lots.map((l) => ({ slot: 'auction_cert', ref: l.key })), { slot: 'auction_patter', ref: `${lots[0].key}#0` }])
    await g.textsIdle()
    expect(Object.keys(certs(g))).toEqual(lots.map((l) => l.key))
    expect(Object.values(certs(g)).every((c) => c.startsWith('AI 鑑定書：'))).toBe(true)
    expect(auctionView(g.k, g.state)!.lot.cert).toBe(`AI 鑑定書：${lots[0].name}`)
    // 主持人報這一件的那一句也用它
    raise(g)
    expect(auctionView(g.k, g.state)!.lot.cert).toBe(certs(g)[lots[0].key])
  })

  it('目錄是純函式、每次現抽：certRefs 列還沒有字的拍品；fillTexts 補完之後 catalogView 用 AI 的字；資料寫了 cert 的原本的字當上下文', async () => {
    const { g, fake } = makeAuction()
    const refs = certRefs(g.k, g.state, 'h_white')
    expect(refs.length).toBeGreaterThan(0)
    const before = catalogView(g.k, g.state, 'h_white')
    expect(before && before.open && before.lots.every((l) => !l.cert.startsWith('AI'))).toBe(true)
    await g.fillTexts('auction_cert', refs)
    const after = catalogView(g.k, g.state, 'h_white')
    expect(after && after.open && after.lots.every((l) => l.cert.startsWith('AI 鑑定書：'))).toBe(true)
    expect(certRefs(g.k, g.state, 'h_white')).toEqual([])
    const withData = fake!.requestsFor('text').map((r) => ({ context: contextOf(r), limits: sentLimits(r) })).find((i) => i.context['原本的鑑定書'] === '資料寫的鑑定書：原廠封條完整。')
    expect(withData === undefined || withData.limits.cert!.max === 60).toBe(true)
    expect(sentLimits(fake!.requestsFor('text')[0]!)).toEqual({ cert: { max: 60 } })
  })

  it('口白：每一回合一句（40 字以內）；對得上現在這一件這一回合的才顯示，過了一回合就退回程式的句子、補上新的之後再換', async () => {
    const { g } = makeAuction()
    enter(g)
    await g.textsIdle()
    const v0 = auctionView(g.k, g.state)!
    expect(v0.host.startsWith('AI 口白：第 1 回合')).toBe(true)
    // 玩家加價一回合：口白換成新的一回合（報告帶新的代辦；背景還沒回來的時候是程式的句子）
    const [bid] = raise(g)
    expect(bid!.texts).toHaveLength(1)
    expect(bid!.texts![0]!.slot).toBe('auction_patter')
    expect(auctionView(g.k, g.state)!.host.startsWith('主持人：')).toBe(true)
    await g.textsIdle()
    expect(auctionView(g.k, g.state)!.host.startsWith('AI 口白：第 2 回合')).toBe(true)
    // 超過 40 字不寫
    const bad = makeAuction({ fake: auFake({ patter: { line: 'x'.repeat(41) } }) })
    enter(bad.g)
    await bad.g.textsIdle()
    expect(auctionView(bad.g.k, bad.g.state)!.host.startsWith('主持人：')).toBe(true)
    expect(((auctionOf(bad.g.state).run as Rec).patter)).toBeUndefined()
  })

  it('鑑定書超過 60 字、夾帶欄位：不寫，資料的鑑定書留著', async () => {
    for (const cert of [{ cert: 'x'.repeat(61) }, { cert: '短。', price: 1 }]) {
      const { g } = makeAuction({ fake: auFake({ cert }) })
      await g.fillTexts('auction_cert', certRefs(g.k, g.state, 'h_white'))
      expect(certs(g)).toEqual({})
    }
    const edge = makeAuction({ fake: auFake({ cert: { cert: 'x'.repeat(60) } }) })
    await edge.g.fillTexts('auction_cert', certRefs(edge.g.k, edge.g.state, 'h_white'))
    expect(Object.values(certs(edge.g))[0]).toHaveLength(60)
  })

  it('同一個種子：換成 AI 的字之後，每一次出價、落槌、仿品的結果和 AI 關著逐份相同；畫面的東西沒有多出預算或仿品的記號', async () => {
    // 固定的打法：偶數回合加價、輪到自己最高就等、每四回合退一件；打到整場結束
    const play = async (g: G): Promise<Report[]> => {
      const out: Report[] = [...enter(g)]
      await g.textsIdle()
      for (let i = 0; i < 120 && auctionOf(g.state).run; i++) {
        const o = bidOptions(g.k, g.state)!
        const act: BidInput = i % 4 === 3 && o.fold.can ? { act: 'fold' } : o.wait.can ? { act: 'wait' } : o.raise[0]!.can ? { act: 'raise', steps: 1 } : { act: 'fold' }
        out.push(...g.commit(bidDraft(g.k, g.state, act)))
        await g.textsIdle()
      }
      expect(auctionOf(g.state).run).toBeUndefined()
      return out
    }
    const off = makeAuction({ off: true })
    const offReports = await play(off.g)
    const on = makeAuction()
    const onReports = await play(on.g)
    expect(onReports.length).toBe(offReports.length)
    for (let i = 0; i < offReports.length; i++) {
      expect(JSON.stringify((onReports[i]!.outcome as Rec).rounds ?? null), `第 ${i} 份的回合`).toBe(JSON.stringify((offReports[i]!.outcome as Rec).rounds ?? null))
      expect(JSON.stringify((onReports[i]!.outcome as Rec).hammers ?? null), `第 ${i} 份的落槌`).toBe(JSON.stringify((offReports[i]!.outcome as Rec).hammers ?? null))
      expect(onReports[i]!.changes.map((c) => c.op), `第 ${i} 份的變更`).toEqual(offReports[i]!.changes.map((c) => c.op))
    }
    expect(fills(on.g).length).toBeGreaterThan(0)
    // 報告串裡多了 text.fill：不比報告，其餘所有的數字與布林逐項對
    expect(numericDiff({ ...off.g.state, reports: [] }, { ...on.g.state, reports: [] }, 0)).toEqual([])
    expect(on.g.state.money).toEqual(off.g.state.money)
    expect(on.g.state.inventory).toEqual(off.g.state.inventory)
    // 畫面與請求裡都沒有預算與仿品的記號
    const probe = makeAuction()
    enter(probe.g)
    await probe.g.textsIdle()
    const shown = JSON.stringify([auctionView(probe.g.k, probe.g.state), catalogView(probe.g.k, probe.g.state, 'h_white')])
    for (const word of ['"fake"', '"mult"', 'budget', '"market"']) expect(shown, word).not.toContain(word)
    const sent = JSON.stringify(probe.fake!.requests.map((r) => ({ system: r.system, messages: r.messages })))
    for (const word of ['\\"fake\\"', '\\"mult\\"', 'budget', 'reserve', 'market', '底價', '預算', '仿品']) expect(sent, word).not.toContain(word)
  })

  it('AI 關著或這一槽關掉：不發請求、沒有任何字被換；舊的鑑定書字典不影響 auctionOf 的其他欄位', async () => {
    const off = makeAuction({ off: true })
    enter(off.g)
    await off.g.textsIdle()
    expect(certs(off.g)).toEqual({})
    expect(auctionOf(off.g.state).certs).toBeUndefined()
    for (const ai of [{ texts: { auction_cert: false, auction_patter: false } }]) {
      const t = makeAuction({ ai })
      enter(t.g)
      await t.g.textsIdle()
      expect(t.fake!.requests).toHaveLength(0)
    }
    const some = makeAuction({ ai: { texts: { auction_cert: false } } })
    enter(some.g)
    await some.g.textsIdle()
    expect(some.fake!.requestsFor('text').every((r) => JSON.parse(sectionOf(r, 'input')!).slot === 'auction_patter')).toBe(true)
  })
})
