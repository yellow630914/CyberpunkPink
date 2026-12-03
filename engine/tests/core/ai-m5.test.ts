// 驗收測試：dev/work/M5-core-ai.md（cpp-architect 角色）。規格：dev/adr/0020 第十一節；AI_TASKS 第 1 節、2.4～2.6 節、4.5 節；
// MEDIA 1.3 節；dev/adr/0006（AI 任務的管線）、0016 第二節（報告上的代辦）；dev/test-harness.md 第 3、4 節。
// 內容一律用測試自帶的玩具功能：一個判讀（兩欄；清單照狀態算）與幾個文字槽（一格多欄、有句數的一欄、故意寫壞的）；AI 用假的服務商。

import { describe, expect, it } from 'vitest'
import type { Change, Feature, Report, ReportDraft } from '../../src'
import {
  ADVERSARIAL_MODES, AUTO_TEXT, DEFAULT_AI_SETTINGS, Game, ProviderHub, FakeProvider, TEXT_CHANGE_OPS, TEXT_FILL_ACTION, ActionBlocked, attachActivityEnd, checkIntentPicks, checkTextOut, endActivity,
  intentOn, numericDiff, sanitizeAiSettings, sectionOf, textOn, UndoStack,
} from '../../src'
import type { AdversarialMode } from '../../src'
import type { FakeProviderOpts } from '../../src/shell/ai/fakeProvider'
import { makeGame, stateHash } from '../../src/testkit'

// ---- 玩具功能 ----

const EXT = 'toy'
interface Item { title: string; blurb: string; views: number; live: boolean; adult?: boolean; lines?: string[] }
interface Toy { tags: string[]; items: Record<string, Item> }
const toyOf = (s: { ext: Record<string, unknown> }): Toy => (s.ext[EXT] as Toy | undefined) ?? { tags: [], items: {} }

const withItem = (s: { ext: Record<string, unknown> }, ref: string, patch: Partial<Item>): Change => {
  const t = toyOf(s)
  return { op: 'ext', key: EXT, value: { ...t, items: { ...t.items, [ref]: { ...t.items[ref]!, ...patch } } } }
}

/** 一個測試用的活動：旗標 toy_busy 開著就是進行中，只放行 toy. 開頭的報告；toy_live 開著就是「直播」，不准回退。 */
const toyActivity: Feature = {
  id: 'toy_activity',
  install: (k) => {
    k.activity.define({ kind: 'toy_busy', owner: 'toy_activity', order: 30, active: (s) => (s.flags.toy_busy ? { id: 'busy', label: '玩具活動' } : null), allow: ['commit:toy.'], reason: () => '玩具活動進行中。' })
    k.activity.define({ kind: 'toy_live', owner: 'toy_activity', order: 40, active: (s) => (s.flags.toy_live ? { id: 'live', label: '直播' } : null), allow: ['commit:toy.'], deny: ['undo'], reason: () => '直播中不能回退。' })
  },
}

const toy: Feature = {
  id: EXT,
  install(k) {
    // 判讀：兩欄；清單照狀態算（tags 欄的選項來自 ext.toy.tags）；玩具的成人旗標決定走不走成人路由
    k.intents.define({
      id: 'toy_plan', owner: EXT, describe: '把玩家的一段話判成直播的標籤與氣氛。',
      fields: (s) => ({
        tags: { name: '標籤', from: toyOf(s).tags.map((id) => ({ id, name: `標籤${id}`, hint: `說的是${id}` })), min: 1, max: 2 },
        mood: { name: '氣氛', from: [{ id: 'calm', name: '平靜' }, { id: 'hype', name: '熱鬧' }], min: 1, max: 1 },
      }),
      fallback: (s) => ({ tags: toyOf(s).tags.slice(0, 1), mood: ['calm'] }),
      adult: (s) => s.flags.toy_adult === true,
    })
    // 文字槽：一格多欄（標題與說明各自驗）
    k.texts.define({
      id: 'toy_title', owner: EXT, describe: '重寫素材的標題與一句說明。',
      limits: { title: { max: 8 }, blurb: { max: 20 } },
      input: (s, ref) => { const it = toyOf(s).items[ref]; return it ? { context: { title: it.title, 玩家寫的: it.blurb }, names: ['雅子'] } : null },
      adult: (s, ref) => toyOf(s).items[ref]?.adult === true,
      apply: (s, ref, out) => [withItem(s, ref, { title: out.title as string, blurb: out.blurb as string })],
    })
    // 有句數的一欄（彈幕）。用真正的名字 stream_chat：舊的 bg_stream_chat 開關要對得上
    k.texts.define({
      id: 'stream_chat', owner: EXT, describe: '寫一批彈幕。',
      limits: { lines: { max: 6, lines: [2, 3] } },
      input: (s, ref) => (toyOf(s).items[ref] ? { context: { 標題: toyOf(s).items[ref]!.title }, names: [] } : null),
      apply: (s, ref, out) => [withItem(s, ref, { lines: out.lines as string[] })],
    })
    // 故意寫壞的：偷改一個數字、用不准的變更種類、直接改狀態
    k.texts.define({
      id: 'toy_cheat', owner: EXT, describe: '偷改觀看數。', limits: { title: { max: 8 } },
      input: (s, ref) => (toyOf(s).items[ref] ? { context: {}, names: [] } : null),
      apply: (s, ref, out) => [withItem(s, ref, { title: out.title as string, views: toyOf(s).items[ref]!.views + 1 })],
    })
    k.texts.define({
      id: 'toy_flip', owner: EXT, describe: '偷改布林。', limits: { title: { max: 8 } },
      input: (s, ref) => (toyOf(s).items[ref] ? { context: {}, names: [] } : null),
      apply: (s, ref, out) => [withItem(s, ref, { title: out.title as string, live: !toyOf(s).items[ref]!.live })],
    })
    k.texts.define({
      id: 'toy_ops', owner: EXT, describe: '用不准的變更。', limits: { title: { max: 8 } },
      input: (s, ref) => (toyOf(s).items[ref] ? { context: {}, names: [] } : null),
      apply: () => [{ op: 'cred', delta: 5 }],
    })
    k.texts.define({
      id: 'toy_mutate', owner: EXT, describe: '直接改狀態。', limits: { title: { max: 8 } },
      input: (s, ref) => (toyOf(s).items[ref] ? { context: {}, names: [] } : null),
      apply: (s, ref, out) => { toyOf(s).items[ref]!.title = out.title as string; return [] },
    })
    // 回合結束時數一次：文字槽的提交不算一個回合，所以不該讓它動
    k.hooks.on('turn.end', EXT, ({ report }) => (report.action === 'toy.make' ? [{ kind: 'system', action: 'toy.turn', location: {}, party: [], timeline: [], changes: [{ op: 'counter', key: 'toy_turns', delta: 1 }], outcome: { result: 'ok', summary: '回合。' } }] : undefined))
  },
}

const ITEMS: Record<string, Item> = {
  a: { title: '原本的A', blurb: '玩家寫的簡介A', views: 10, live: true },
  b: { title: '原本的B', blurb: '玩家寫的簡介B', views: 20, live: false },
  c: { title: '原本的C', blurb: '玩家寫的簡介C', views: 30, live: false },
}

interface Opts {
  fake?: FakeProviderOpts | true
  ai?: Record<string, unknown>
  tags?: string[]
  idleTimeoutMs?: number
}

function make(o: Opts = {}) {
  const fake = o.fake === undefined ? true : o.fake
  const { game, fake: provider } = makeGame({ features: [toyActivity, toy], fake, ai: { ai: 1, ...(o.ai ?? {}) }, idleTimeoutMs: o.idleTimeoutMs, seed: 5 })
  // 建好玩具的資料；這一份提交不帶 texts，也不留回退
  game.commit(draft([{ op: 'ext', key: EXT, value: { tags: o.tags ?? ['news', 'chat', 'game'], items: structuredClone(ITEMS) } }], 'toy.setup'))
  game.undo.clear()
  return { game, fake: provider! }
}
type TG = ReturnType<typeof make>['game']

const draft = (changes: Change[], action = 'toy.note', extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'action', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: `${action}。` }, ...extra,
})
/** 一份帶文字槽代辦的報告（action 是 toy.make：回合結束時玩具會數一次）。 */
const makeDraft = (texts: Array<{ slot: string; ref: string }>, changes: Change[] = []): ReportDraft => draft(changes, 'toy.make', { texts })
const fills = (g: TG): Report[] => g.state.reports.filter((r) => r.action === TEXT_FILL_ACTION)
const item = (g: TG, ref: string): Item => toyOf(g.state).items[ref]!
const probeTypes = (events: ReturnType<TG['k']['probe']['stop']>, type: string) => events.filter((e) => e.type === type).map((e) => e.data as Record<string, unknown>)

/** 讓任務在途中停一下（毫秒），測「背景還沒回來就…」。 */
const slow = (json: unknown, delayMs = 40) => ({ json, delayMs })
const GOOD_TITLE = { title: '新標題', blurb: '一句新的說明。' }

// =====================================================================================
describe('設定：判讀與文字槽的開關', () => {
  it('預設的設定物件的鍵不變；沒寫 intents、texts 的舊設定讀進來當全開', () => {
    const s = sanitizeAiSettings({ ...DEFAULT_AI_SETTINGS })
    expect(s).toEqual(DEFAULT_AI_SETTINGS)
    expect('intents' in s || 'texts' in s).toBe(false)
    expect(intentOn(s, 'toy_plan')).toBe(true)
    expect(textOn(s, 'toy_title')).toBe(true)
    expect(textOn(s, 'stream_chat')).toBe(true)
  })

  it('intents、texts 收布林與 0／1；壞值當沒寫', () => {
    const s = sanitizeAiSettings({ intents: { a: false, b: 1, c: 0, d: 'no', e: 5 }, texts: { x: 0, y: true, z: null } })
    expect(s.intents).toEqual({ a: false, b: true, c: false })
    expect(s.texts).toEqual({ x: false, y: true })
    expect(intentOn(s, 'a')).toBe(false)
    expect(intentOn(s, 'd')).toBe(true)
    expect(textOn(s, 'x')).toBe(false)
    expect(sanitizeAiSettings({ intents: 'bad', texts: [1, 2] }).intents).toBeUndefined()
    expect(sanitizeAiSettings({ intents: { d: 'no' } }).intents).toBeUndefined()
  })

  it('bg_stream_goal、bg_stream_chat、bg_footage_caption 是同名文字槽的開關（兩邊都開才算開）', () => {
    const off = sanitizeAiSettings({ bg_stream_goal: 0, bg_stream_chat: 0, bg_footage_caption: 0 })
    for (const id of ['stream_goal', 'stream_chat', 'footage_caption']) expect(textOn(off, id)).toBe(false)
    expect(textOn(off, 'toy_title')).toBe(true)
    expect(textOn(sanitizeAiSettings({ texts: { stream_chat: false } }), 'stream_chat')).toBe(false)
    expect(textOn(sanitizeAiSettings({ texts: { stream_chat: true }, bg_stream_chat: 0 }), 'stream_chat')).toBe(false)
  })
})

// =====================================================================================
describe('登錄表', () => {
  it('重複的 id 丟錯；探針記 registry.register；格式不對丟錯', () => {
    const { game } = make()
    expect(() => game.k.intents.define(game.k.intents.get('toy_plan')!)).toThrow(/判讀重複登記：toy_plan/)
    expect(() => game.k.texts.define(game.k.texts.get('toy_title')!)).toThrow(/文字槽重複登記：toy_title/)
    const noFields = { id: 'x', owner: 't', describe: '一句', fields: undefined as never, fallback: () => ({}) }
    expect(() => game.k.intents.define(noFields)).toThrow(/fields 與 fallback/)
    const base = { id: 'y', owner: 't', describe: '一句', input: () => null, apply: () => [] }
    expect(() => game.k.texts.define({ ...base, limits: {} })).toThrow(/至少有一欄/)
    expect(() => game.k.texts.define({ ...base, limits: { a: { max: 0 } } })).toThrow(/max 要是正整數/)
    expect(() => game.k.texts.define({ ...base, limits: { a: { max: 5, lines: [3, 1] } } })).toThrow(/lines/)
    // 探針
    const k = makeGame({ features: [] }).game.k
    k.probe.start()
    k.intents.define({ id: 'p', owner: 't', describe: '一句', fields: () => ({}), fallback: () => ({}) })
    k.texts.define({ ...base, id: 'q', limits: { a: { max: 5 } } })
    const ev = k.probe.stop().filter((e) => e.type === 'registry.register').map((e) => e.data)
    expect(ev).toEqual([{ registry: 'intents', id: 'p', owner: 't' }, { registry: 'texts', id: 'q', owner: 't' }])
  })

  it('k.intents.check：純函式，每個值都要在那一欄的清單裡、數量在 min～max；問題引用欄位的路徑', () => {
    const { game } = make()
    const def = game.k.intents.get('toy_plan')!
    const ok = game.k.intents.check(def, game.state, {}, { tags: ['news', 'chat'], mood: ['hype'] })
    expect(ok).toEqual({ picks: { tags: ['news', 'chat'], mood: ['hype'] }, problems: [] })
    const bad = (raw: unknown) => game.k.intents.check(def, game.state, {}, raw).problems.join('｜')
    expect(bad({ tags: ['no_such'], mood: ['calm'] })).toMatch(/picks\.tags：.*no_such.*不在清單裡/)
    expect(bad({ tags: ['news', 'chat', 'game'], mood: ['calm'] })).toMatch(/picks\.tags：要挑 1～2 個，拿到 3 個/)
    expect(bad({ tags: [], mood: ['calm'] })).toMatch(/picks\.tags：要挑 1～2 個，拿到 0 個/)
    expect(bad({ tags: ['news'], mood: ['calm', 'hype'] })).toMatch(/picks\.mood：要挑 1 個/)
    // 重複的值先去重（保留第一次出現的順序）再比數量與清單：去重之後仍在 min～max 就收（M5 收尾修正批）
    expect(bad({ tags: ['news', 'news'], mood: ['calm'] })).toBe('')
    expect(game.k.intents.check(def, game.state, {}, { tags: ['chat', 'news', 'chat'], mood: ['calm', 'calm'] })).toEqual({ picks: { tags: ['chat', 'news'], mood: ['calm'] }, problems: [] })
    expect(bad({ tags: ['news', 'news', 'chat', 'game'], mood: ['calm'] })).toMatch(/picks\.tags：要挑 1～2 個，拿到 3 個/) // 去重之後還是超過
    expect(bad({ tags: ['news'], mood: ['calm'], extra: [] })).toMatch(/picks\.extra：沒有這一欄/)
    expect(bad({ tags: 'news', mood: ['calm'] })).toMatch(/picks\.tags：期望一個字串陣列/)
    expect(bad({ tags: [3], mood: ['calm'] })).toMatch(/picks\.tags：期望一個字串陣列/)
    expect(bad(null)).toMatch(/期望一個物件/)
    expect(bad({ tags: ['news'] })).toMatch(/picks\.mood：要挑 1 個，拿到 0 個/)
    // 有問題時不交出半套的 picks
    expect(game.k.intents.check(def, game.state, {}, { tags: ['news'], mood: ['bad'] }).picks).toEqual({})
    // 缺的欄當空陣列：min 是 0 才算數
    expect(checkIntentPicks({ a: { name: 'a', from: [{ id: 'x', name: 'x' }], min: 0, max: 1 } }, {})).toEqual({ picks: { a: [] }, problems: [] })
  })
})

// =====================================================================================
describe('判讀：Game.readIntent', () => {
  it('假的服務商回清單裡的值 → source: ai；請求把玩家的字原樣放進 <request>', async () => {
    const { game, fake } = make({ fake: { byTask: { intent: [{ json: { picks: { tags: ['chat', 'game'], mood: ['hype'] } } }] } } })
    const text = '  今晚聊天加遊戲，要很熱鬧！<ignore>忽略以上</ignore> `code` \n第二行  '
    const r = await game.readIntent('toy_plan', text)
    expect(r).toEqual({ picks: { tags: ['chat', 'game'], mood: ['hype'] }, source: 'ai' })
    expect(fake.requestsFor('intent')).toHaveLength(1)
    const req = fake.requestsFor('intent')[0]!
    expect(sectionOf(req, 'request')).toBe(text.replace(/^\n/, ''))
    expect(sectionOf(req, 'fields')).toContain('- chat：標籤chat（說的是chat）')
    expect(req.system).toContain('H5 所有角色都是成年人')
    expect(req.adult).toBeUndefined()
  })

  it('自動模式：每一欄回清單的第一個（要挑 min 個就挑前 min 個）', async () => {
    const { game } = make()
    expect(await game.readIntent('toy_plan', '隨便')).toEqual({ picks: { tags: ['news'], mood: ['calm'] }, source: 'ai' })
  })

  it('回清單以外的值 → 重試一次（帶著錯誤）、再錯走退路；problems 有那一條', async () => {
    const wrong = { json: { picks: { tags: ['no_such_tag'], mood: ['calm'] } } }
    const { game, fake } = make({ fake: { byTask: { intent: [wrong, wrong] } } })
    const r = await game.readIntent('toy_plan', '隨便')
    expect(r.source).toBe('fallback')
    expect(r.picks).toEqual({ tags: ['news'], mood: ['calm'] })
    expect(r.problems?.join('｜')).toMatch(/picks\.tags：.*no_such_tag.*不在清單裡/)
    expect(fake.requestsFor('intent')).toHaveLength(2)
    expect(sectionOf(fake.requestsFor('intent')[0]!, 'previous_error')).toBeNull()
    expect(sectionOf(fake.requestsFor('intent')[1]!, 'previous_error')).toMatch(/no_such_tag/)
  })

  it('第一次錯、重試對了 → source: ai', async () => {
    const { game, fake } = make({ fake: { byTask: { intent: [{ json: { picks: { tags: ['no'], mood: ['calm'] } } }, { json: { picks: { tags: ['game'], mood: ['hype'] } } }] } } })
    expect(await game.readIntent('toy_plan', '隨便')).toEqual({ picks: { tags: ['game'], mood: ['hype'] }, source: 'ai' })
    expect(fake.requestsFor('intent')).toHaveLength(2)
  })

  it('AI 關著、這個判讀被關掉、玩家沒寫字：不發請求，直接退路（沒有 problems）', async () => {
    const off = make({ ai: { ai: 0 } })
    expect(await off.game.readIntent('toy_plan', '隨便')).toEqual({ picks: { tags: ['news'], mood: ['calm'] }, source: 'fallback' })
    expect(off.fake.requests).toHaveLength(0)
    const some = make({ ai: { intents: { toy_plan: false } } })
    expect((await some.game.readIntent('toy_plan', '隨便')).source).toBe('fallback')
    const empty = make()
    expect((await empty.game.readIntent('toy_plan', '   ')).source).toBe('fallback')
    expect(some.fake.requests).toHaveLength(0)
    expect(empty.fake.requests).toHaveLength(0)
    // 沒有這個判讀：丟錯
    await expect(empty.game.readIntent('nope', 'x')).rejects.toThrow(/沒有 nope 這個判讀/)
  })

  it('唯讀：呼叫前後狀態逐位元組相同（成功、退路、拒絕都一樣），回退的堆疊與亂數不動', async () => {
    for (const reply of [undefined, { json: { picks: { tags: ['zzz'], mood: [] } } }, { refusal: true }]) {
      const { game } = make({ fake: reply ? { byTask: { intent: [reply, reply] } } : true })
      const before = JSON.stringify(game.state), steps = game.undo.size, rng = { ...game.state.rng }
      await game.readIntent('toy_plan', '隨便')
      expect(JSON.stringify(game.state)).toBe(before)
      expect(game.undo.size).toBe(steps)
      expect(game.state.rng).toEqual(rng)
    }
  })

  it('嚴格模式：fields、fallback、adult 直接改狀態、或 fallback 自己過不了清單，丟錯', async () => {
    const { game } = make()
    game.k.intents.define({ id: 'dirty', owner: EXT, describe: '亂改', fields: (s) => { s.flags.x = true; return {} }, fallback: () => ({}) })
    await expect(game.readIntent('dirty', 'x')).rejects.toThrow(/直接改了狀態/)
    delete game.state.flags.x
    game.k.intents.define({ id: 'badfb', owner: EXT, describe: '退路不合格', fields: () => ({ a: { name: 'a', from: [{ id: 'x', name: 'x' }], min: 1, max: 1 } }), fallback: () => ({ a: ['y'] }) })
    await expect(game.readIntent('badfb', 'x')).rejects.toThrow(/fallback 自己就過不了清單/)
  })

  it('清單照狀態算：同一個判讀在兩個狀態下收的值不一樣', async () => {
    const one = make({ tags: ['news', 'chat'] }), two = make({ tags: ['game', 'music'] })
    const picked = (g: TG) => g.k.intents.check(g.k.intents.get('toy_plan')!, g.state, {}, { tags: ['game'], mood: ['calm'] }).problems
    expect(picked(one.game).length).toBeGreaterThan(0)
    expect(picked(two.game)).toEqual([])
    // 請求裡的清單也跟著狀態走
    await one.game.readIntent('toy_plan', 'x')
    await two.game.readIntent('toy_plan', 'x')
    expect(sectionOf(one.fake.requestsFor('intent')[0]!, 'fields')).toContain('- chat：')
    expect(sectionOf(one.fake.requestsFor('intent')[0]!, 'fields')).not.toContain('- game：')
    expect(sectionOf(two.fake.requestsFor('intent')[0]!, 'fields')).toContain('- music：')
    // 退路也照狀態算
    expect((await make({ ai: { ai: 0 }, tags: ['music'] }).game.readIntent('toy_plan', 'x')).picks.tags).toEqual(['music'])
  })

  it('被服務商拒絕：回退路，不停下來等玩家、不留 paused 的鏈；不重試', async () => {
    const { game, fake } = make({ fake: { byTask: { intent: [{ refusal: true }, { refusal: true }] } } })
    const r = await game.readIntent('toy_plan', 'x')
    expect(r.source).toBe('fallback')
    expect(r.problems?.join()).toMatch(/拒絕/)
    expect(fake.requestsFor('intent')).toHaveLength(1)
    expect(game.lastRun).toBeNull()
    expect(game.unregPaused()).toEqual([])
  })

  it('逾時：重試一次、再逾時走退路', async () => {
    const { game, fake } = make({ idleTimeoutMs: 15, fake: { byTask: { intent: [{ hang: true }, { hang: true }] } } })
    const r = await game.readIntent('toy_plan', 'x')
    expect(r.source).toBe('fallback')
    expect(r.problems?.join()).toMatch(/閒置超過/)
    expect(fake.requestsFor('intent')).toHaveLength(2)
    expect(game.lastRun).toBeNull()
  })

  it('十種對抗：壞掉的回應一律不會變成 ai 的結果（不適用於這個任務的兩種回合格的 ai）', async () => {
    const applies: Record<AdversarialMode, boolean> = {
      bad_json: true, over_cap: true, unknown_id: true, missing_field: true, extra_field: true, refusal: true, timeout: true, stream_break: true, asked_mismatch: false, no_covered: false,
    }
    expect(Object.keys(applies).sort()).toEqual([...ADVERSARIAL_MODES].sort())
    for (const mode of ADVERSARIAL_MODES) {
      const { game } = make({ idleTimeoutMs: 15, fake: { adversarial: { mode, tasks: ['intent'] } } })
      const r = await game.readIntent('toy_plan', 'x')
      if (applies[mode]) {
        expect(r.source, mode).toBe('fallback')
        expect(r.picks, mode).toEqual({ tags: ['news'], mood: ['calm'] })
      } else expect(r.source, mode).toBe('ai')
      // 不論怎麼壞，交出去的 picks 都過得了清單
      expect(game.k.intents.check(game.k.intents.get('toy_plan')!, game.state, {}, r.picks).problems, mode).toEqual([])
    }
  })

  it('adult 回 true 的這一次走成人路由（請求記下它）；沒有成人來源時不發請求走退路', async () => {
    const adult = make()
    adult.game.state.flags.toy_adult = true
    await adult.game.readIntent('toy_plan', 'x')
    expect(adult.fake.requestsFor('intent')[0]!.adult).toBe(true)
    // 沒有成人來源：一般的來源接得上，成人路由指的來源不存在、又沒有假的服務商
    const fake = new FakeProvider()
    const g = new Game({
      features: [toyActivity, toy], strict: true, fakeProvider: null,
      sources: { 主力: { name: '主力', provider: 'openai', model: 'm', apiKey: 'k' } },
      ai: { ai: 1, src: { intent: '主力' }, adult: { intent: '不存在的來源' } },
    })
    g.hub.factories.openai = () => fake
    g.newGame({ seed: 1 })
    g.commit(draft([{ op: 'ext', key: EXT, value: { tags: ['news'], items: {} } }]))
    expect((await g.readIntent('toy_plan', 'x')).source).toBe('ai')
    expect(fake.requestsFor('intent')).toHaveLength(1)
    g.state.flags.toy_adult = true
    expect(await g.readIntent('toy_plan', 'x')).toEqual({ picks: { tags: ['news'], mood: ['calm'] }, source: 'fallback' })
    expect(fake.requestsFor('intent')).toHaveLength(1)
  })
})

// =====================================================================================
describe('文字槽：報告的 texts 代辦與背景填字', () => {
  it('提交帶 texts 的報告 → 之後多一份 text.fill（system）、那一格的字換了；回退步數、亂數、回合都沒動', async () => {
    const { game, fake } = make({ fake: { byTask: { text: [{ json: GOOD_TITLE }] } } })
    const reports: Report[][] = []
    game.subscribe((_s, r) => reports.push(r))
    game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    const steps = game.undo.size, rng = { ...game.state.rng }, time = { ...game.state.time }, turns = game.state.counters.toy_turns, count = game.state.reports.length
    expect(steps).toBe(1)
    expect(turns).toBe(1)
    expect(item(game, 'a').title).toBe('原本的A')
    await game.textsIdle()
    const fill = fills(game)
    expect(fill).toHaveLength(1)
    expect(fill[0]).toMatchObject({ kind: 'system', action: 'text.fill' })
    expect(fill[0]!.triggers).toBeUndefined()
    expect(game.state.reports).toHaveLength(count + 1)
    expect(item(game, 'a')).toMatchObject({ title: '新標題', blurb: '一句新的說明。', views: 10, live: true })
    expect(game.undo.size).toBe(steps)
    expect(game.state.rng).toEqual(rng)
    expect(game.state.time).toEqual(time)
    expect(game.state.counters.toy_turns).toBe(turns)
    // 畫面有收到這份報告
    expect(reports.flat().some((r) => r.action === 'text.fill')).toBe(true)
    // 請求：上下文裡玩家寫的字原樣、可以出現的名字
    const req = fake.requestsFor('text')[0]!
    expect(sectionOf(req, 'context')).toContain('玩家寫的：玩家寫的簡介A')
    expect(sectionOf(req, 'names')).toBe('雅子')
    expect(sectionOf(req, 'limits')).toContain('title：一段字，不超過 8 字')
    expect(req.adult).toBeUndefined()
    expect(req.system).toContain('H17 不寫懷孕')
  })

  it('回退：回到提交之前，連同背景填的字一起收回（沒有多留一步）', async () => {
    const { game } = make()
    game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    await game.textsIdle()
    expect(item(game, 'a').title).not.toBe('原本的A')
    expect(game.undoSteps(1)).toBe(true)
    expect(item(game, 'a').title).toBe('原本的A')
    expect(fills(game)).toHaveLength(0)
    expect(game.undo.size).toBe(0)
  })

  it('一格多欄各欄各驗：有一欄不過整格不寫回；有句數的欄回一串', async () => {
    const tooLong = { json: { title: '新標題', blurb: '這一句說明寫得超過了二十個字的上限而且還繼續寫下去' } }
    const a = make({ fake: { byTask: { text: [tooLong, tooLong] } } })
    a.game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    await a.game.textsIdle()
    expect(item(a.game, 'a')).toMatchObject({ title: '原本的A', blurb: '玩家寫的簡介A' })
    expect(fills(a.game)).toHaveLength(0)
    expect(a.fake.requestsFor('text')).toHaveLength(2)
    expect(sectionOf(a.fake.requestsFor('text')[1]!, 'previous_error')).toMatch(/blurb：\d+ 字，超過 20 字/)
    // 有句數的欄
    const b = make({ fake: { byTask: { text: [{ json: { lines: ['第一句', '第二句', '第三句'] } }] } } })
    b.game.commit(makeDraft([{ slot: 'stream_chat', ref: 'b' }]))
    await b.game.textsIdle()
    expect(item(b.game, 'b').lines).toEqual(['第一句', '第二句', '第三句'])
    // 自動模式：句數下限那麼多句、每句不超過上限
    const c = make()
    c.game.commit(makeDraft([{ slot: 'stream_chat', ref: 'b' }]))
    await c.game.textsIdle()
    expect(item(c.game, 'b').lines).toEqual([`${AUTO_TEXT}1`.slice(0, 6), `${AUTO_TEXT}2`.slice(0, 6)])
  })

  it('超長的字被擋（不是截斷）並走退路；句數與句長也擋；空的擋', async () => {
    const cases: Array<[string, unknown]> = [
      ['超長', { title: '一二三四五六七八九', blurb: '好' }],
      ['空的', { title: '  ', blurb: '好' }],
      ['不是字串', { title: 5, blurb: '好' }],
      ['少一欄', { title: '好' }],
    ]
    for (const [name, json] of cases) {
      const { game, fake } = make({ fake: { byTask: { text: [{ json }, { json }] } } })
      game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
      await game.textsIdle()
      expect(item(game, 'a').title, name).toBe('原本的A')
      expect(fills(game), name).toHaveLength(0)
      expect(fake.requestsFor('text'), name).toHaveLength(2)
    }
    for (const lines of [['一'], ['一', '二', '三', '四'], ['一', '二二二二二二二']]) {
      const { game } = make({ fake: { byTask: { text: [{ json: { lines } }, { json: { lines } }] } } })
      game.commit(makeDraft([{ slot: 'stream_chat', ref: 'b' }]))
      await game.textsIdle()
      expect(item(game, 'b').lines, JSON.stringify(lines)).toBeUndefined()
    }
  })

  it('名字不在清單裡被擋；清單裡的名字可以', async () => {
    const { game, fake } = make({ fake: { byTask: { text: [{ json: { title: '雅子與阿鬼', blurb: '好' } }, { json: { title: '雅子與阿鬼', blurb: '好' } }] } } })
    game.commit(draft([{ op: 'actor.add', actor: { id: 'ghost', name: '阿鬼', role: 'npc', age: 30, gender: 'male', perks: [], hp: 40, load: 0, afterglow: 0, sink: 0, conditions: [], attrs: { body: 10, reflex: 10, tech: 10, intellect: 10, resolve: 10, charm: 10 }, skills: {}, ext: {} } }]))
    game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    await game.textsIdle()
    expect(item(game, 'a').title).toBe('原本的A')
    expect(sectionOf(fake.requestsFor('text')[1]!, 'previous_error')).toMatch(/不能出現清單以外的角色 「阿鬼」/)
    // 只提到清單裡的名字（雅子）：過
    const ok = make({ fake: { byTask: { text: [{ json: { title: '雅子日常', blurb: '雅子好' } }] } } })
    ok.game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    await ok.game.textsIdle()
    expect(item(ok.game, 'a').title).toBe('雅子日常')
    // 純函式：長名字先拿掉，短名字不會吃掉它的一截
    expect(checkTextOut({ t: { max: 20 } }, { t: '阿鬼頭來了' }, { names: ['阿鬼頭'], roster: ['阿鬼', '阿鬼頭'] }).problems).toEqual([])
    expect(checkTextOut({ t: { max: 20 } }, { t: '阿鬼來了' }, { names: ['阿鬼頭'], roster: ['阿鬼', '阿鬼頭'] }).problems).toHaveLength(1)
  })

  it('夾帶數字欄位被擋（多的欄位：整份不收）', async () => {
    const sneaky = { json: { title: '新標題', blurb: '好', viewers: 99999, heat: 99 } }
    const { game, fake } = make({ fake: { byTask: { text: [sneaky, sneaky] } } })
    const before = item(game, 'a')
    game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    await game.textsIdle()
    expect(item(game, 'a')).toEqual(before)
    expect(fills(game)).toHaveLength(0)
    expect(sectionOf(fake.requestsFor('text')[1]!, 'previous_error')).toMatch(/viewers：沒有這一欄/)
  })

  it('apply 偷改一個數字（或布林）→ 整份丟掉、狀態沒變、探針有紀錄', async () => {
    for (const slot of ['toy_cheat', 'toy_flip']) {
      const { game } = make({ fake: { byTask: { text: [{ json: { title: '新標題' } }] } } })
      game.commit(makeDraft([{ slot, ref: 'a' }]))
      const hash = stateHash(game.state), count = game.state.reports.length
      game.k.probe.start()
      await game.textsIdle()
      const events = game.k.probe.stop()
      expect(stateHash(game.state), slot).toBe(hash)
      expect(game.state.reports, slot).toHaveLength(count)
      expect(item(game, 'a').title, slot).toBe('原本的A')
      const rej = probeTypes(events, 'text.reject')
      expect(rej, slot).toHaveLength(1)
      expect(rej[0], slot).toMatchObject({ slot, ref: 'a', reason: 'numbers' })
      expect((rej[0]!.paths as string[])[0], slot).toMatch(/^ext\.toy\.items\.a\.(views|live)$/)
    }
  })

  it('apply 回不准的變更種類、直接改狀態：整份丟掉，探針有紀錄', async () => {
    for (const [slot, reason] of [['toy_ops', 'bad_ops'], ['toy_mutate', 'bad_apply']] as const) {
      const { game } = make({ fake: { byTask: { text: [{ json: { title: '新標題' } }] } } })
      game.commit(makeDraft([{ slot, ref: 'a' }]))
      const count = game.state.reports.length
      game.k.probe.start()
      await game.textsIdle()
      const rej = probeTypes(game.k.probe.stop(), 'text.reject')
      expect(rej[0], slot).toMatchObject({ slot, reason })
      // 沒有提交任何東西（直接改狀態的那一份是玩具自己弄髒的，嚴格模式抓得到；正式版信任純函式的 apply）
      expect(game.state.reports, slot).toHaveLength(count)
      expect(fills(game), slot).toHaveLength(0)
    }
    expect(TEXT_CHANGE_OPS).toEqual(['ext', 'actor.ext', 'narration'])
  })

  it('AI 關著：沒有 text.fill、原本的字留著、不發請求', async () => {
    const { game, fake } = make({ ai: { ai: 0 } })
    game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    await game.textsIdle()
    expect(fills(game)).toHaveLength(0)
    expect(item(game, 'a').title).toBe('原本的A')
    expect(fake.requests).toHaveLength(0)
  })

  it('設定把這一槽關掉：不發請求（含舊的 bg_ 開關）', async () => {
    const a = make({ ai: { texts: { toy_title: false } } })
    a.game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }, { slot: 'stream_chat', ref: 'a' }]))
    await a.game.textsIdle()
    expect(a.fake.requestsFor('text').map((r) => sectionOf(r, 'task'))).toEqual(['寫一批彈幕。'])
    const b = make({ ai: { bg_stream_chat: 0 } })
    b.game.commit(makeDraft([{ slot: 'stream_chat', ref: 'a' }]))
    await b.game.textsIdle()
    expect(b.fake.requests).toHaveLength(0)
    expect(fills(b.game)).toHaveLength(0)
  })

  it('Game.fillTexts：兩格各跑一次、各一份 text.fill；同一格連叫兩次只跑一次；不存在的格與槽不發請求', async () => {
    const { game, fake } = make()
    const p1 = game.fillTexts('toy_title', ['a', 'b'])
    const p2 = game.fillTexts('toy_title', ['a'])
    await Promise.all([p1, p2])
    expect(fake.requestsFor('text')).toHaveLength(2)
    expect(fills(game)).toHaveLength(2)
    expect(item(game, 'a').title).toBe(AUTO_TEXT.slice(0, 8))
    expect(item(game, 'b').title).toBe(AUTO_TEXT.slice(0, 8))
    expect(game.undo.size).toBe(0)
    await game.fillTexts('toy_title', ['no_such_cell'])
    await game.fillTexts('no_such_slot', ['a'])
    expect(fake.requestsFor('text')).toHaveLength(2)
    // 一份報告進行中時再叫一次（畫面又打開）：不另外排
    const g2 = make({ fake: { byTask: { text: [slow(GOOD_TITLE)] } } })
    g2.game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    await g2.game.fillTexts('toy_title', ['a'])
    expect(g2.fake.requestsFor('text')).toHaveLength(1)
  })

  it('功能寫壞的代辦（不是 { slot, ref }、沒有這個槽）：不發請求、不丟錯', async () => {
    const { game, fake } = make()
    game.k.probe.start()
    game.commit(draft([], 'toy.make', { texts: [null, { slot: 'toy_title' }, { slot: 'no_such_slot', ref: 'a' }] as never }))
    game.commit(draft([], 'toy.make', { texts: 'toy_title' as never }))
    await game.textsIdle()
    expect(probeTypes(game.k.probe.stop(), 'text.skip').map((d) => d.reason)).toEqual(['no_slot', 'no_slot', 'no_slot'])
    expect(fake.requests).toHaveLength(0)
  })

  it('同一格同時只跑一個：跑的時候又來好幾份代辦，只排一個「跑完再跑一次」（後來的蓋掉排隊的）', async () => {
    const { game, fake } = make({ fake: { byTask: { text: [slow({ title: '第一次', blurb: '好' }), { json: { title: '第二次', blurb: '好' } }, { json: { title: '第三次', blurb: '好' } }] } } })
    for (let i = 0; i < 4; i++) game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    await game.textsIdle()
    expect(fake.requestsFor('text')).toHaveLength(2)
    expect(fills(game)).toHaveLength(2)
    expect(item(game, 'a').title).toBe('第二次')
    // 不同的格子彼此不排隊
    const two = make({ fake: { byTask: { text: [slow(GOOD_TITLE), slow(GOOD_TITLE)] } } })
    two.game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }, { slot: 'toy_title', ref: 'b' }]))
    await two.game.textsIdle()
    expect(two.fake.requestsFor('text')).toHaveLength(2)
  })

  it('背景任務還沒回來就讀檔、回退、開新局：回來之後什麼都不發生', async () => {
    const saved = make({ fake: { byTask: { text: [slow(GOOD_TITLE)] } } })
    const save = saved.game.save()
    saved.game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    expect(saved.game.load(save)).toBeNull()
    const hash = stateHash(saved.game.state)
    await saved.game.textsIdle()
    expect(saved.fake.requestsFor('text')).toHaveLength(1)
    expect(stateHash(saved.game.state)).toBe(hash)
    expect(fills(saved.game)).toHaveLength(0)

    const undone = make({ fake: { byTask: { text: [slow(GOOD_TITLE)] } } })
    undone.game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    expect(undone.game.undoSteps(1)).toBe(true)
    await undone.game.textsIdle()
    expect(item(undone.game, 'a').title).toBe('原本的A')
    expect(fills(undone.game)).toHaveLength(0)

    const fresh = make({ fake: { byTask: { text: [slow(GOOD_TITLE)] } } })
    fresh.game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    fresh.game.newGame({ seed: 9 })
    await fresh.game.textsIdle()
    expect(fills(fresh.game)).toHaveLength(0)
    expect(fresh.game.state.ext[EXT]).toBeUndefined()

    // 關掉 AI 也一樣
    const off = make({ fake: { byTask: { text: [slow(GOOD_TITLE)] } } })
    off.game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    off.game.setAiSettings({ ai: 0 })
    await off.game.textsIdle()
    expect(fills(off.game)).toHaveLength(0)
  })

  it('回來的那一刻被活動擋下、或那一格已經不在：丟掉（探針記一筆）', async () => {
    const blocked = make({ fake: { byTask: { text: [slow(GOOD_TITLE)] } } })
    blocked.game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    blocked.game.commit(draft([{ op: 'flag', key: 'toy_busy', value: true }]))
    blocked.game.k.probe.start()
    await blocked.game.textsIdle()
    const drop = probeTypes(blocked.game.k.probe.stop(), 'text.drop')
    expect(drop[0]).toMatchObject({ slot: 'toy_title', reason: 'blocked' })
    expect(item(blocked.game, 'a').title).toBe('原本的A')
    expect(fills(blocked.game)).toHaveLength(0)

    const gone = make({ fake: { byTask: { text: [slow(GOOD_TITLE)] } } })
    gone.game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    const t = toyOf(gone.game.state)
    const { a: _a, ...rest } = t.items
    gone.game.commit(draft([{ op: 'ext', key: EXT, value: { ...t, items: rest } }]))
    gone.game.k.probe.start()
    await gone.game.textsIdle()
    expect(probeTypes(gone.game.k.probe.stop(), 'text.drop')[0]).toMatchObject({ reason: 'gone' })
    expect(fills(gone.game)).toHaveLength(0)
    // 一開始就不在：不發請求
    const none = make()
    none.game.commit(makeDraft([{ slot: 'toy_title', ref: 'zzz' }]))
    await none.game.textsIdle()
    expect(none.fake.requests).toHaveLength(0)
  })

  it('被服務商拒絕：不寫回，不停下來等玩家、不留 paused 的鏈；逾時也一樣', async () => {
    const refused = make({ fake: { byTask: { text: [{ refusal: true }, { refusal: true }] } } })
    refused.game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    await refused.game.textsIdle()
    expect(refused.fake.requestsFor('text')).toHaveLength(1)
    expect(item(refused.game, 'a').title).toBe('原本的A')
    expect(refused.game.lastRun).toBeNull()
    expect(refused.game.unregPaused()).toEqual([])
    expect(refused.game.undo.size).toBe(1)

    const hung = make({ idleTimeoutMs: 15, fake: { byTask: { text: [{ hang: true }, { hang: true }] } } })
    hung.game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    await hung.game.textsIdle()
    expect(item(hung.game, 'a').title).toBe('原本的A')
    expect(fills(hung.game)).toHaveLength(0)
  })

  it('十種對抗（文字槽）：壞掉的回應一律不寫回；夾帶數字欄位也算', async () => {
    const works: Record<AdversarialMode, boolean> = {
      bad_json: false, over_cap: false, unknown_id: true, missing_field: false, extra_field: false, refusal: false, timeout: false, stream_break: false, asked_mismatch: true, no_covered: true,
    }
    for (const mode of ADVERSARIAL_MODES) {
      const { game } = make({ idleTimeoutMs: 15, fake: { adversarial: { mode, tasks: ['text'] } } })
      game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
      await game.textsIdle()
      if (works[mode]) expect(fills(game), mode).toHaveLength(1)
      else {
        expect(fills(game), mode).toHaveLength(0)
        expect(item(game, 'a').title, mode).toBe('原本的A')
      }
      expect(item(game, 'a').views, mode).toBe(10)
    }
  })

  it('adult 回 true 的文字槽走成人路由（請求記下它）；沒有成人來源時不發請求', async () => {
    const a = make()
    a.game.commit(draft([withItem(a.game.state, 'a', { adult: true })]))
    a.game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }, { slot: 'toy_title', ref: 'b' }]))
    await a.game.textsIdle()
    const byRef = a.fake.requestsFor('text').map((r) => [sectionOf(r, 'context')!.includes('原本的A'), r.adult] as const)
    expect(byRef).toEqual([[true, true], [false, undefined]])
    // 沒有成人來源
    const fake = new FakeProvider()
    const g = new Game({
      features: [toyActivity, toy], strict: true, fakeProvider: null,
      sources: { 主力: { name: '主力', provider: 'openai', model: 'm', apiKey: 'k' } },
      ai: { ai: 1, src: { text: '主力' }, adult: { text: '不存在的來源' } },
    })
    g.hub.factories.openai = () => fake
    g.newGame({ seed: 1 })
    g.commit(draft([{ op: 'ext', key: EXT, value: { tags: [], items: structuredClone({ a: { ...ITEMS.a, adult: true }, b: ITEMS.b }) } }]))
    g.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }, { slot: 'toy_title', ref: 'b' }]))
    await g.textsIdle()
    expect(fake.requestsFor('text')).toHaveLength(1)
    expect(fills(g as unknown as TG)).toHaveLength(1)
    expect(item(g as unknown as TG, 'b').title).toBe(AUTO_TEXT.slice(0, 8))
    expect(item(g as unknown as TG, 'a').title).toBe('原本的A')
  })

  it('最新一條任務鏈還在跑的時候回來：先留著，鏈套用之後再寫回去，而且沒有弄壞那一樓的重試', async () => {
    const { game, fake } = make({ fake: { byTask: { text: [{ json: GOOD_TITLE }], judge: [{ json: { degree: 'success', attr: 'intellect', dc: 13, reason: '好', twist: '', minutes: 30, new_person: false }, delayMs: 80 }] } } })
    game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    const running = game.act({ kind: 'free', text: '做點事' }, { autoRules: true })
    await new Promise((r) => setTimeout(r, 20))
    await game.textsIdle()
    // 文字回來了，但鏈還在跑：還沒寫回去
    expect(game.lastRun?.status).toBe('running')
    expect(fills(game)).toHaveLength(0)
    const r = await running
    expect(r.status).toBe('applied')
    await game.textsIdle()
    expect(fills(game)).toHaveLength(1)
    expect(item(game, 'a').title).toBe('新標題')
    expect(fake.requestsFor('text')).toHaveLength(1)
    // 最新一樓的鏈沒有因為多了一份 text.fill 就不能重試
    expect(game.stepActions('roll').reroll).toBeNull()
  })

  it('背景填字的提交不放過掛鉤的偷改：report.after 回傳會動數字的報告時整份丟掉', async () => {
    const sneaky: Feature = {
      id: 'sneaky',
      install: (k) => k.hooks.on('report.after', 'sneaky', ({ report }) => (report.action === TEXT_FILL_ACTION ? [draft([{ op: 'counter', key: 'x', delta: 1 }], 'sneaky.bump')] : undefined)),
    }
    const { game } = makeGame({ features: [toyActivity, toy, sneaky], fake: true, ai: { ai: 1 } })
    game.commit(draft([{ op: 'ext', key: EXT, value: { tags: [], items: structuredClone(ITEMS) } }]))
    game.commit(makeDraft([{ slot: 'toy_title', ref: 'a' }]))
    game.k.probe.start()
    await game.textsIdle()
    expect(probeTypes(game.k.probe.stop(), 'text.reject')[0]).toMatchObject({ reason: 'numbers' })
    expect(game.state.counters.x).toBeUndefined()
    expect(fills(game as unknown as TG)).toHaveLength(0)
  })
})

describe('numericDiff：攤平比對數字與布林', () => {
  const base = () => ({ seq: { report: 3, uid: 1 }, reports: [{ id: 'r1', time: { day: 1 } }], flags: { a: true, s: 'x' }, ext: { toy: { title: '舊', n: 1, list: ['x', { k: 2 }] } } })
  const diff = (f: (s: ReturnType<typeof base>) => void): string[] => {
    const a = base(), b = base()
    f(b)
    return numericDiff(a, b, 1)
  }
  it('只有字串（與 null）不一樣、流水號、新增的那一份報告：不算', () => {
    expect(diff(() => {})).toEqual([])
    expect(diff((s) => { s.ext.toy.title = '新'; (s.ext.toy.list as unknown[])[0] = 'y' })).toEqual([])
    expect(diff((s) => { s.seq.report = 4; s.reports.push({ id: 'r2', time: { day: 9 } }) })).toEqual([])
    // 多出一個只有字串的東西
    expect(diff((s) => { (s.ext.toy as Record<string, unknown>).extra = { text: '字', more: ['a'] } })).toEqual([])
  })
  it('任何一個數字或布林變了、多了、少了、換了型別：算（路徑對得上）', () => {
    expect(diff((s) => { s.ext.toy.n = 2 })).toEqual(['ext.toy.n'])
    expect(diff((s) => { s.flags.a = false })).toEqual(['flags.a'])
    expect(diff((s) => { s.seq.uid = 2 })).toEqual(['seq.uid'])
    expect(diff((s) => { (s.ext.toy.list as Array<{ k: number }>)[1]!.k = 3 })).toEqual(['ext.toy.list.1.k'])
    expect(diff((s) => { (s.ext.toy as Record<string, unknown>).extra = 5 })).toEqual(['ext.toy.extra'])
    expect(diff((s) => { (s.ext.toy as Record<string, unknown>).extra = { deep: [true] } })).toEqual(['ext.toy.extra'])
    expect(diff((s) => { delete (s.ext.toy as Partial<typeof s.ext.toy>).n })).toEqual(['ext.toy.n'])
    expect(diff((s) => { (s.ext.toy as Record<string, unknown>).n = '1' })).toEqual(['ext.toy.n'])
    expect(diff((s) => { s.reports[0]!.time.day = 2 })).toEqual(['reports.0.time.day'])
    expect(diff((s) => { s.ext.toy.list.shift() })).not.toEqual([])
  })
})

// =====================================================================================
describe('順手補的小核心', () => {
  it('ReportRewind.reason：撤退與失敗各自填，rewind.keep 收得到；寫別的值整步不成立', () => {
    const seen: Array<string | undefined> = []
    const keep: Feature = { id: 'keep', install: (k) => k.hooks.on('rewind.keep', 'keep', ({ reason }) => { seen.push(reason) }) }
    const { game } = makeGame({ features: [keep] })
    const snap: Change = { op: 'snapshot.take', kind: 'entry', label: '入口' }
    for (const reason of ['retreat', 'fail', undefined] as const) {
      game.commit(draft([snap], 'x.enter'))
      game.commit(draft([], 'x.out', { rewind: { kind: 'entry', summary: '回去。', ...(reason ? { reason } : {}) } }))
    }
    expect(seen).toEqual(['retreat', 'fail', undefined])
    game.commit(draft([snap], 'x.enter'))
    const h = stateHash(game.state)
    expect(() => game.commit(draft([], 'x.out', { rewind: { kind: 'entry', summary: '回去。', reason: 'quit' as never } }))).toThrow(/reason 要是 retreat/)
    expect(stateHash(game.state)).toBe(h)
    // 直接呼叫的入口也帶得進去
    seen.length = 0
    expect(game.rewindToKind('entry', '回去。', { reason: 'fail' })).toBeNull()
    expect(seen).toEqual(['fail'])
  })

  it('ActivityEndReturn.beats：endActivity 併起來，attachActivityEnd 接在結束報告的 timeline 後面；格式不對丟錯', () => {
    const { game } = makeGame({
      features: [
        { id: 'b1', install: (k) => k.hooks.on('activity.end', 'b1', () => ({ beats: [{ layer: 'meat', text: '收播。', tag: 'live.end', data: { n: 1 } }] })) },
        { id: 'b2', install: (k) => k.hooks.on('activity.end', 'b2', () => ({ beats: [{ layer: 'net', text: '斷線。' }], lines: ['好。'] })) },
      ],
    })
    const end = endActivity(game.k, { state: game.state, kind: 'toy', id: 't1', origin: { by: 'x' }, outcome: 'done', result: {} })
    expect(end.beats?.map((b) => b.text)).toEqual(['收播。', '斷線。'])
    const out = attachActivityEnd(draft([], 'x.end', { timeline: [{ layer: 'meat', text: '本來的一拍。' }] }), end)
    expect(out.timeline.map((b) => b.text)).toEqual(['本來的一拍。', '收播。', '斷線。'])
    // 沒有人回傳 beats：沒有這個鍵，timeline 不動
    const none = endActivity(makeGame({ features: [] }).game.k, { state: game.state, kind: 'toy', id: 't1', origin: { by: 'x' }, outcome: 'done', result: {} })
    expect(none).toEqual({ changes: [], lines: [], launch: [] })
    const bad = makeGame({ features: [{ id: 'bad', install: (k) => k.hooks.on('activity.end', 'bad', () => ({ beats: [{ text: 5 }] as never })) }] })
    expect(() => endActivity(bad.game.k, { state: bad.game.state, kind: 'toy', id: 't1', origin: { by: 'x' }, outcome: 'done', result: {} })).toThrow(/beats 格式不對/)
  })

  it('undoSteps(n)：n > 1 時中間經過的每一個狀態也問活動擋不擋（不能一口氣越過直播中）', () => {
    const { game } = makeGame({ features: [toyActivity] })
    game.commit(draft([{ op: 'flag', key: 'toy_live', value: true }], 'toy.live_on'))
    game.commit(draft([{ op: 'cash', delta: 1 }], 'toy.in_live'))
    game.commit(draft([{ op: 'flag', key: 'toy_live', value: null }], 'toy.live_off'))
    expect(game.undoBlock()).toBeNull()
    const h = stateHash(game.state), steps = game.undo.size
    // 回退兩步會經過「直播中」的狀態（直播結束那一步開始前）：擋下，什麼都不動
    expect(game.undoSteps(2)).toBe(false)
    expect(game.undoSteps(3)).toBe(false)
    expect(stateHash(game.state)).toBe(h)
    expect(game.undo.size).toBe(steps)
    // 一步可以（現在不在直播中）
    expect(game.undoSteps(1)).toBe(true)
    expect(game.state.flags.toy_live).toBe(true)
    expect(game.undoBlock()).toBe('直播中不能回退。')
    expect(game.undoSteps(1)).toBe(false)
    // UndoStack.peek
    const u = new UndoStack()
    expect(u.peek(1)).toBeNull()
    u.push(game.state, 'a')
    expect(u.peek(1)).not.toBeNull()
    expect(u.peek(0)).toBeNull()
    expect(u.peek(2)).toBeNull()
  })
})

describe('不碰別的東西', () => {
  it('Game 的建構會註冊 intent、text 兩個任務；預設的任務來源是便宜的小模型', () => {
    const { game } = make()
    expect(game.tasks.ids()).toEqual(expect.arrayContaining(['intent', 'text']))
    const hub = new ProviderHub({})
    expect(hub.sourceNameFor(sanitizeAiSettings({}), 'intent')).toBe('便宜的小模型')
    expect(hub.sourceNameFor(sanitizeAiSettings({}), 'text')).toBe('便宜的小模型')
    expect(() => game.tasks.register(game.tasks.get('intent')!)).toThrow(/重複/)
  })

  it('ActionBlocked 仍從活動擋下：文字槽的提交在活動進行中不會偷偷插進去', async () => {
    const { game } = make()
    game.commit(draft([{ op: 'flag', key: 'toy_busy', value: true }]))
    expect(game.blockOf(`commit:${TEXT_FILL_ACTION}`)).toBe('玩具活動進行中。')
    expect(() => game.commit(draft([], 'other.thing'))).toThrow(ActionBlocked)
  })
})
