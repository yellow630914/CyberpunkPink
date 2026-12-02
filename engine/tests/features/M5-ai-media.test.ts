// 驗收測試：dev/work/M5-ai-media.md 的引擎那一半（cpp-feature）。把 M5-core-ai 的兩個接縫接到媒體的入口上：
//   判讀  live_plan（時段直播的自訂輸入）、cut_angle（剪輯的自由行動）、pr_move（對手的計畫，預先問）
//   文字槽  footage_caption、clip_caption（media）、stream_goal、stream_chat（live）、post_text、feed_text（social）、pr_line（opinion）、auction_cert、auction_patter（auction）
// 規格：MEDIA 1.1、1.2、1.3、第 3 節最後一條、13.1、13.2 節；AI_TASKS 3.11、3.21、3.22、4.3、4.5 節；OPINION 4.4 節；dev/adr/0020 第十一節、V28；dev/work/M5-core-ai.md。
// 用假的服務商；內容一律用測試自帶的最小假資料（沿用各功能自己測試的那幾套，砍到剛好夠用）。
// 共同的檢查：AI 的字寫進去了、不合格的（超長、夾帶欄位、清單外的名字）不寫、玩家改過的不蓋掉；任何一槽寫回之後所有的數字與布林都不變（numericDiff 對照 AI 關著的同一局）；
// 成人的那一件走成人路由；AI 關著或失敗時行為不變。

import { describe, expect, it } from 'vitest'
import type { Actor, Change, ContentEntry, ContentPack, Feature, GameState, Kernel, Report, ReportDraft } from '../../src'
import { ActionBlocked, TEXT_FILL_ACTION, deriveRng, meterOf, numericDiff, toMinutes } from '../../src'
import type { FakeProviderOpts } from '../../src/shell/ai/fakeProvider'
import { AUTO_TEXT, sectionOf } from '../../src/shell/ai/fakeProvider'
import { liveFeature, liveView, planOfPicks, readLive, slotPreview, slotStart, directionMods, liveRules, goLive, liveChatRefs, DEFAULT_SLOT, SLOT_DIRECTIONS, SLOT_TAGS } from '../../src/features/live'
import type { SlotInput } from '../../src/features/live'
import { angleOptions, convertDraft, cut, mediaFeature, readMedia, retitle } from '../../src/features/media'
import type { CutInput } from '../../src/features/media'
import type { FootageInit } from '../../src/features/media/ops'
import { feedFillRefs, feedView, post, postPreview, readSocial, remarkCount, socialFeature, socialView } from '../../src/features/social'
import {
  OPINION_CELLS, capture, endTurn, foePlanFromPicks, foePlanText, foePreview, opinionFeature, opinionView, readWar, answerBribe,
} from '../../src/features/opinion'
import type { War } from '../../src/features/opinion'
import { auctionFeature, auctionView, bidDraft, catalogView, certRefs, enterDraft, auctionOf } from '../../src/features/auction'
import { worldFeature } from '../../src/features/world'
import { METER_CONTENT, TEST_COMBAT, makeActor, makeBattleGame, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>
type G = ReturnType<typeof makeGame>['game']

// ===================================================================================================================
// 共用的小工具
// ===================================================================================================================

const rep = (action: string, o: Partial<ReportDraft> = {}): ReportDraft => ({ kind: 'event', action, location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '測試。' }, ...o })
const sys = (changes: Change[], action = 'test.give', extra: Partial<ReportDraft> = {}): ReportDraft => rep(action, { kind: 'system', changes, ...extra })
const fills = (g: G): Report[] => g.state.reports.filter((r) => r.action === TEXT_FILL_ACTION)
const requestsOf = (fake: { requestsFor(t: string): Array<{ adult?: boolean; system: string }> } | null, task: string) => fake!.requestsFor(task)
const reasonOf = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.reason; throw e }
  return ''
}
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
    const input = JSON.parse(sectionOf(fake!.requestsFor('intent')[0]!, 'input')!)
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
      const kind = rng.int(0, 5)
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
    expect(ai, '隨機的回應裡也有合格的（不然只測到退路）').toBeGreaterThan(20)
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

  it('超長、條數對不上目標數、夾帶欄位：不寫，原本的字留著，沒有錯誤；沒有目標的直播不帶代辦', async () => {
    for (const bad of [{ goals: ['短的。', 'x'.repeat(31)] }, { goals: ['只有一句。'] }, { goals: ['一。', '二。'], heat: 99 }]) {
      const { g } = makeLive({ fake: { byTask: { text: [{ json: bad }, { json: bad }] } } })
      g.commit(cEnter({ stream_goals: ['g_two_stages', 'g_no_one_down'] }))
      g.commit(goLive(g.k, g.state))
      await g.textsIdle()
      expect(readLive(g.state).session!.goals.map((x) => x.text)).toEqual(['過兩個階段。', '沒有任何一個隊友倒下。'])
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

  it('戰鬥中不收（核心規定戰鬥只收自己的事）：字回來時被活動擋下、丟掉，原本的字留著；探針記 text.drop', async () => {
    const t = makeBattleGame({
      features: [TEST_COMBAT, meterFeature(testMeter({ kind: 'subs', owner: 'ch_toy', name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' })), CHANNEL_STUB, liveFeature],
      content: [METER_CONTENT, LIVE_PACK], seed: 11, patch: { flags: { channel_on: true }, meters: { subs: { _: 1000 } } }, fake: textReplies({ goals: ['戰鬥中的說法。'] }),
    })
    const g = t.game
    g.k.probe.start()
    const [go] = g.commit(goLive(g.k, g.state))
    expect(go!.texts).toEqual([{ slot: 'stream_goal', ref: 'lv1' }])
    await g.textsIdle()
    const drops = g.k.probe.stop().filter((e) => e.type === 'text.drop').map((e) => e.data)
    expect(drops).toMatchObject([{ slot: 'stream_goal', reason: 'blocked' }])
    expect(readLive(g.state).session!.goals[0]!.text).not.toBe('戰鬥中的說法。')
    expect(fills(g)).toHaveLength(0)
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
    // 超過的（六句、或一句 21 字）不寫
    for (const bad of [{ lines: ['1', '2', '3', '4', '5', '6'] }, { lines: ['x'.repeat(21)] }, { lines: [] }]) {
      const t = makeLive({ fake: { byTask: { text: [{ json: bad }, { json: bad }] } } })
      t.g.commit(cEnter({ stream_goals: [] }))
      t.g.commit(goLive(t.g.k, t.g.state))
      t.g.commit(milestone())
      await t.g.fillTexts('stream_chat', liveChatRefs(t.g.state))
      expect(readLive(t.g.state).session!.chat).toBeUndefined()
    }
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
