// M7-studio-trial 的驗收（dev/work/M7-studio-trial.md；PROMPTS 2.8、2.10、2.11、2.13、5.11；dev/work/M7-core-prompts.md「第 23 張、第 24 張」）。
// AI 工坊的引擎那一半（engine/src/studio/prompts/）：試跑、用量統計、連線測試的畫面列、請 AI 看一下（prompt_review）。
// 不變式 1464～1468。不做詞表檢查：這裡只驗結構，不比對任何文字的內容（有一條反向測試確認任何詞都不被標出）。
// 全部用 FakeProvider；用量與差別的純函式用測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import type { AttemptLog, TaskOutcome } from '../../src'
import {
  AiError, FakeProvider, REVIEW_KINDS, REVIEW_MAX_BLOCKS, USAGE_KEEP_DAYS, aiErrorText, blankPromptset, goodReply,
  connectionView, dayOf, diffLines, ensurePromptReviewTask, originalOf, pruneUsage, reviewInputOf, runConnectionTest, runPromptReview, runTrial, sanitizePromptDefaults,
  sanitizePromptset, summarizeUsage, trialSources, usageRecordsOf, promptsCtx, buildPreview,
} from '../../src'
import type { UsageRecord } from '../../src'
import * as studio from '../../src/studio'
import { PROMPT_REVIEW_RULES, REVIEW_MAX_SUGGESTIONS, REVIEW_TEXT_MAX } from '../../src/shell/ai/promptReview'
import { makeGame } from '../../src/testkit'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import reviewData from '../../data/prompts/tasks/prompt_review.json'

type Rec = Record<string, any>

const deepFreeze = <T,>(v: T): T => {
  if (v && typeof v === 'object') for (const x of Object.values(v as Rec)) deepFreeze(x)
  return v && typeof v === 'object' ? Object.freeze(v) : v
}
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const setOf = (raw: Rec) => sanitizePromptset({ format: 'cpp-promptset', name: '測試', ...raw }).set

const newGame = (fake: FakeProvider = new FakeProvider(), o: { promptset?: unknown } = {}) =>
  makeGame({ fake, promptDefaults: PROMPT_DEFAULTS, ...(o.promptset !== undefined ? { promptset: o.promptset } : {}) })

/** 跑一次自由行動，讓最近五樓裡有一份寫正文的輸入。 */
async function played(g: ReturnType<typeof newGame>, text = '我抬頭看那塊霓虹招牌') {
  expect((await g.game.act({ kind: 'free', text })).status).toBe('applied')
  await g.game.textIdle()
  return trialSources(g.game, 'narrate')
}

/** 之後這個任務的回應照這個順序（假的服務商的劇本是 private 欄位，測試直接換）。 */
const queue = (fake: FakeProvider | null, task: string, ...entries: Array<Rec>): void => {
  ;(fake as any).byTask[task] = [...entries]
}

/** 遊戲「看得到的狀態」：狀態、報告、回退的步數、提示詞組、最近的輸入。 */
const snapshot = (g: ReturnType<typeof newGame>) => ({
  state: JSON.stringify(g.game.state), undo: g.game.undo.size, reports: g.game.state.reports.length, set: JSON.stringify(g.game.prompts.promptset),
  recent: g.game.prompts.recent().length,
})

const ROLE_SET = setOf({ tasks: { narrate: { rules: { diff: [{ at: 'role', replace: 'TRIAL_ROLE 我改過的角色說明' }] } } } })

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1464：試跑（最近五樓的輸入、用編輯中的提示詞組重跑、不改狀態、可取消、和原本那次的差別）', () => {
  it('trialSources：最近五樓裡這個任務跑過的每一步（新的在前，帶樓層、鏈、步驟），後面接樣本；不給任務就不含樣本；最多留五樓', async () => {
    const g = newGame()
    for (let i = 0; i < 7; i++) await played(g, `第 ${i} 次看看四周`)
    const list = trialSources(g.game, 'narrate', { samples: [{ id: 's1', name: '街上張望', input: { x: 1 } }, { id: 's2', name: '另一個', input: {}, adult: true }] })
    const recent = list.filter((s) => s.kind === 'recent')
    expect(recent.length).toBeGreaterThan(0)
    expect(new Set(recent.map((s) => s.floor)).size).toBeLessThanOrEqual(5)
    expect(recent.map((s) => s.floor)).toEqual([...recent.map((s) => s.floor)].sort((a, b) => b! - a!))
    for (const s of recent) {
      expect(s).toMatchObject({ task: 'narrate', step: expect.any(String), chain: expect.any(String), template: expect.any(String) })
      expect(s.key).toBe(`recent:${s.chain}:${s.step}`)
      expect(s.label).toBeTruthy()
    }
    expect(list.slice(recent.length).map((s) => [s.kind, s.key, s.adult])).toEqual([['sample', 'sample:s1', false], ['sample', 'sample:s2', true]])
    expect(trialSources(g.game).every((s) => s.kind === 'recent')).toBe(true)
    expect(trialSources(g.game, 'judge').every((s) => s.task === 'judge')).toBe(true)
    // 讀檔之後最近的輸入就沒了（只在記憶體）
    const saved = g.game.save()
    expect(g.game.load(saved)).toBeNull()
    expect(trialSources(g.game, 'narrate')).toEqual([])
  })

  it('用編輯中的提示詞組重跑：給的那一組、沒給就用遊戲現在用的、null 是全部照預設；請求的 meta.chain 是 trial；請求列出逐塊的整理', async () => {
    const g = newGame()
    const [src] = await played(g)
    const n = g.fake!.requests.length
    const edited = await runTrial(g.game, src!, { promptset: ROLE_SET })
    expect(edited.status).toBe('done')
    expect(g.fake!.requests.length).toBe(n + 1)
    const sent = g.fake!.requests.at(-1)!
    expect(sent.meta.chain).toBe('trial')
    expect(sent.system).toContain('TRIAL_ROLE')
    expect(edited.request!.system).toBe(sent.system)
    expect(edited.request!.user).toBe(sent.messages[0]!.content)
    expect(edited.request!.chars).toEqual({ system: sent.system.length, user: sent.messages[0]!.content.length, total: sent.system.length + sent.messages[0]!.content.length })
    expect(edited.request!.rows.find((r) => r.id === 'rules.role')).toMatchObject({ source: 'promptset', text: expect.stringContaining('TRIAL_ROLE') })
    expect(edited.request!.target).toBe('narrate')
    // 沒給：遊戲現在用的；null：全部照預設
    const g2 = newGame(new FakeProvider(), { promptset: ROLE_SET })
    const [src2] = await played(g2)
    expect((await runTrial(g2.game, src2!)).request!.system).toContain('TRIAL_ROLE')
    expect((await runTrial(g2.game, src2!, { promptset: null })).request!.system).not.toContain('TRIAL_ROLE')
    // 同一個輸入用現在的提示詞，請求裡沒有 TRIAL_ROLE
    expect((await runTrial(g.game, src!)).request!.system).not.toContain('TRIAL_ROLE')
  })

  it('試跑不改遊戲狀態、不寫存檔、不進任務鏈、不改提示詞組與傳進來的輸入；結果照樣經過驗證（壞掉的回應被擋下、自動重試）', async () => {
    const g = newGame()
    const [src] = await played(g)
    const before = snapshot(g)
    const frozen = deepFreeze(json(src!))
    const lastRun = g.game.lastRun
    const ok = await runTrial(g.game, frozen, { promptset: ROLE_SET })
    expect(ok.status).toBe('done')
    expect(ok.check).toMatchObject({ ok: true, usedFallback: false })
    expect(snapshot(g)).toEqual(before)
    expect(g.game.lastRun).toBe(lastRun)
    const judgeSrc = trialSources(g.game, 'judge')[0]!
    queue(g.fake, 'judge', { text: '{"degree": "success", "reason": "少了結尾' }, { text: '壞' }, { text: '壞' }, { text: '壞' }, { text: '壞' })
    const bad = await runTrial(g.game, judgeSrc)
    expect(bad.status).toBe('failed')
    expect(bad.check.ok).toBe(false)
    expect(bad.check.error).toMatchObject({ kind: 'format' })
    expect(bad.check.attempts.length).toBeGreaterThan(1)
    expect(bad.answer.value).toBeUndefined()
    expect(snapshot(g)).toEqual(before)
  })

  it('check 與 answer：嘗試的次數、各次的錯誤、實際回答的模型、用量；重試的請求紀錄第 2 次起算重試，最後一筆帶整次的結果', async () => {
    const g = newGame()
    await played(g)
    const src = trialSources(g.game, 'judge')[0]!
    queue(g.fake, 'judge', { text: '{"degree": "success", "reason": "少了結尾' }, (req: any) => ({ ...goodReply(req), model: 'fake-served' }))
    const r = await runTrial(g.game, src, { save: 'slot_a', sourceName: '我的來源' })
    expect(r.status).toBe('done')
    expect(r.check.attempts.map((a) => a.n)).toEqual([1, 2])
    expect(r.check.attempts[0]!.error).toMatchObject({ kind: 'format' })
    expect(r.check.attempts[1]!.error).toBeUndefined()
    expect(r.check.attempts[1]!.served).toBe('fake-served')
    expect(r.answer.served).toBe('fake-served')
    expect(r.answer.raw).toContain('degree')
    expect(r.check.attempts[1]!.usage!.output).toBeGreaterThan(0)
    expect(r.check.ms).toBeGreaterThanOrEqual(0)
    expect(r.records.map((x) => [x.attempt, x.trial, x.save, x.source, x.task])).toEqual([[1, true, 'slot_a', '我的來源', 'judge'], [2, true, 'slot_a', '我的來源', 'judge']])
    expect(r.records[0]!.error).toBe('format')
    expect(r.records[1]!.model).toBe('fake-served')
    expect(r.records[0]!.last).toBeUndefined()
    expect(r.records[1]!.last).toMatchObject({ status: 'done' })
    expect(summarizeUsage(r.records).total).toMatchObject({ requests: 0, trialRequests: 2 })
  })

  it('取消：進行中取消回 cancelled（不重試）、狀態不動；一開始就取消根本不送；金鑰錯照分類回報、不重試', async () => {
    const g = newGame()
    const [src] = await played(g)
    const before = snapshot(g)
    queue(g.fake, 'narrate', { hang: true })
    const ac = new AbortController()
    const p = runTrial(g.game, src!, { signal: ac.signal })
    setTimeout(() => ac.abort(), 10)
    const r = await p
    expect(r.status).toBe('cancelled')
    expect(r.check.ok).toBe(false)
    expect(r.check.error?.kind).toBe('cancel')
    expect(r.diff).toBeNull()
    expect(r.check.attempts).toHaveLength(1)
    expect(snapshot(g)).toEqual(before)
    // 一開始就取消：沒有送
    const n = g.fake!.requests.length
    const ac2 = new AbortController()
    ac2.abort()
    expect(await runTrial(g.game, src!, { signal: ac2.signal })).toMatchObject({ status: 'cancelled', request: null, records: [] })
    expect(g.fake!.requests.length).toBe(n)
    // auth：不重試
    queue(g.fake, 'narrate', { error: { kind: 'auth', message: '401' } }, { error: { kind: 'auth', message: '401' } })
    const m = g.fake!.requests.length
    const ra = await runTrial(g.game, src!)
    expect(ra.status).toBe('failed')
    expect(ra.check.error?.kind).toBe('auth')
    expect(g.fake!.requests.length).toBe(m + 1)
    expect(ra.records.map((x) => x.error)).toEqual(['auth'])
    expect(snapshot(g)).toEqual(before)
  })

  it('輸入不合這個任務：回 invalid、沒有送；AI 關著：用退路（fallback）、沒有請求紀錄', async () => {
    const g = newGame()
    await played(g)
    const n = g.fake!.requests.length
    const r = await runTrial(g.game, { kind: 'sample', key: 'sample:bad', task: 'narrate', label: '壞的', adult: false, input: { nothing: true } })
    expect(r.status).toBe('invalid')
    expect(r.request).toBeNull()
    expect(r.check.error).toMatchObject({ kind: 'validation' })
    expect(g.fake!.requests.length).toBe(n)
    const off = makeGame({ promptDefaults: PROMPT_DEFAULTS })
    const sample = trialSources(g.game, 'narrate')[0]!
    const r2 = await runTrial(off.game, sample)
    expect(r2.status).toBe('fallback')
    expect(r2.check.usedFallback).toBe(true)
    expect(r2.records).toEqual([])
  })

  it('和原本那次的差別：原本那次來自任務鏈的紀錄（結果、回應、送出的 user、夾值）；結果一樣就 identical，換了回應就列逐欄與逐行的差別；樣本沒有原本那次', async () => {
    const g = newGame()
    const [src] = await played(g)
    const orig = originalOf(g.game, src!)!
    expect(orig).toMatchObject({ status: 'done', raw: expect.any(String), prompt: expect.any(String) })
    expect(orig.value).toBeDefined()
    // 同樣的輸入、同樣的提示詞、假的服務商回一樣的字：差別是空的
    const same = await runTrial(g.game, src!)
    expect(same.diff).not.toBeNull()
    expect(same.diff!.identical).toBe(true)
    expect(same.diff!.value).toEqual([])
    expect(same.diff!.promptChanged).toBe(false)
    expect(same.diff!.statusChanged).toBeNull()
    // 換了回應：逐欄與逐行都列出來
    const results = (src!.input as Rec).results as string[]
    const covered = `<covered>${results.map((_, i) => i + 1).join(',')}</covered>`
    queue(g.fake, 'narrate', { text: `完全不一樣的正文。\n${covered}` })
    const other = await runTrial(g.game, src!)
    expect(other.status).toBe('done')
    expect(other.diff!.identical).toBe(false)
    expect(other.diff!.value.length).toBeGreaterThan(0)
    expect(other.diff!.text.some((l) => l.op === 'add')).toBe(true)
    expect(other.diff!.text.some((l) => l.op === 'del')).toBe(true)
    expect(other.diff!.original.raw).toBe(orig.raw)
    // 存檔裡留的鏈細節（最新的鏈被別的鏈取代之後）也找得到
    await g.game.act({ kind: 'free', text: '再看一眼' })
    const old = trialSources(g.game, 'narrate').find((s) => s.chain === src!.chain)
    if (old) expect(originalOf(g.game, old)).not.toBeNull()
    // 樣本、找不到的鏈：沒有原本那次
    expect(originalOf(g.game, { kind: 'sample', chain: undefined, step: undefined })).toBeNull()
    expect(originalOf(g.game, { kind: 'recent', chain: 'c9999', step: 'narrate' })).toBeNull()
    const sample = await runTrial(g.game, { ...src!, kind: 'sample', key: 'sample:x' })
    expect(sample.diff).toBeNull()
  })

  it('diffLines：逐行的最長共同子序列；兩邊一樣全是 same；空字串；很長的不細比（整段刪整段加）；不改輸入', () => {
    expect(diffLines('a\nb\nc', 'a\nb\nc')).toEqual([{ op: 'same', text: 'a' }, { op: 'same', text: 'b' }, { op: 'same', text: 'c' }])
    expect(diffLines('a\nb\nc', 'a\nx\nc')).toEqual([{ op: 'same', text: 'a' }, { op: 'del', text: 'b' }, { op: 'add', text: 'x' }, { op: 'same', text: 'c' }])
    expect(diffLines('', 'a')).toEqual([{ op: 'add', text: 'a' }])
    expect(diffLines('a', '')).toEqual([{ op: 'del', text: 'a' }])
    expect(diffLines('', '')).toEqual([])
    const big = Array.from({ length: 700 }, (_, i) => `行${i}`).join('\n')
    const d = diffLines(big, `${big}\n新的`)
    expect(d.filter((l) => l.op === 'same')).toEqual([])
    expect(d.length).toBe(700 + 701)
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
const rec = (o: Partial<UsageRecord> = {}): UsageRecord => ({
  at: Date.UTC(2026, 11, 1, 12), task: 'narrate', source: '主力', model: 'm1', attempt: 1, fallbackModel: false, ok: true, ms: 1000, input: 100, output: 50, cacheRead: 0, cacheWrite: 0, trial: false, ...o,
})

describe('不變式 1465：用量統計（每個任務、每個來源與模型、每天；次數、token、快取命中、失敗與重試；試跑另計）', () => {
  it('usageRecordsOf：每一次嘗試一筆；服務商實際回答的模型優先；備用模型、失敗分類、重試、最後一筆帶整次的結果；沒有送請求就沒有紀錄', () => {
    const at = (n: number, o: Partial<AttemptLog> = {}): AttemptLog => ({ n, model: 'anthropic/claude-x', start: 1000 * n, end: 1000 * n + 250, prompt: '', raw: '', usage: { input: 10, output: 5, cacheRead: 7, cacheWrite: 3 }, ...o })
    const outcome = {
      status: 'done', clamps: [{ path: 'a', from: 1, to: 2, notice: 'x' }],
      attempts: [at(1, { error: { kind: 'rate_limit', message: '429', details: [] } }), at(2, { fallback: true, model: 'openai/gpt-y', served: 'gpt-y-2' })],
    } as unknown as TaskOutcome
    const rows = usageRecordsOf('narrate', outcome, { save: 's1' })
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ at: 1000, save: 's1', task: 'narrate', source: 'anthropic/claude-x', model: 'claude-x', attempt: 1, fallbackModel: false, ok: false, error: 'rate_limit', ms: 250, input: 10, output: 5, cacheRead: 7, cacheWrite: 3, trial: false })
    expect(rows[0]!.last).toBeUndefined()
    expect(rows[1]).toMatchObject({ source: 'openai/gpt-y', model: 'gpt-y-2', attempt: 2, fallbackModel: true, ok: true, last: { status: 'done', clamped: true } })
    expect(rows[1]!.error).toBeUndefined()
    expect(usageRecordsOf('x', { status: 'fallback', clamps: [], attempts: [] })).toEqual([])
    const named = usageRecordsOf('narrate', outcome, { trial: true, source: (a) => `名字${a.n}` })
    expect(named.map((x) => [x.source, x.trial])).toEqual([['名字1', true], ['名字2', true]])
    // 沒有用量欄位（服務商沒給）當 0
    expect(usageRecordsOf('narrate', { status: 'done', clamps: [], attempts: [{ n: 1, model: 'a/b', start: 5, end: 6, prompt: '', raw: '' }] })[0]).toMatchObject({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })
  })

  it('接到真的任務：一次行動的每一步 attempts 轉成紀錄，token 加起來等於各次嘗試的用量', async () => {
    const g = newGame()
    await played(g)
    const steps = g.game.lastRun!.steps.filter((s) => s.attempts?.length)
    const rows = steps.flatMap((s) => usageRecordsOf(s.task!, { status: 'done', clamps: [], attempts: s.attempts! }))
    const sum = (f: (a: AttemptLog) => number) => steps.flatMap((s) => s.attempts!).reduce((n, a) => n + f(a), 0)
    const s = summarizeUsage(rows)
    expect(s.total.input).toBe(sum((a) => a.usage?.input ?? 0))
    expect(s.total.output).toBe(sum((a) => a.usage?.output ?? 0))
    expect(s.byTask.map((t) => t.key)).toEqual([...new Set(steps.map((x) => x.task!))].sort())
    expect(s.total.requests).toBe(rows.length)
  })

  it('每個任務、每個來源與模型、每天各一組；每一組的次數加起來等於總數；快取命中率與各項比例的算法', () => {
    const day1 = Date.UTC(2026, 11, 1, 12), day2 = Date.UTC(2026, 11, 2, 12)
    const list = [
      rec({ at: day1, input: 100, output: 40, cacheRead: 300, cacheWrite: 100 }),
      rec({ at: day1, task: 'judge', source: '小的', model: 'm2', input: 10, output: 5, ms: 400, last: { status: 'fallback', clamped: false } }),
      rec({ at: day2, input: 50, output: 20, cacheRead: 50, ms: 3000, last: { status: 'done', clamped: true } }),
      rec({ at: day2, attempt: 2, ok: false, error: 'format', ms: 2000 }),
    ]
    const s = summarizeUsage(list)
    expect(s.count).toBe(4)
    expect(s.byTask.map((t) => [t.key, t.requests])).toEqual([['judge', 1], ['narrate', 3]])
    expect(s.bySource.map((t) => [t.key, t.requests])).toEqual([['主力／m1', 3], ['小的／m2', 1]])
    expect(s.byDay.map((t) => [t.key, t.requests])).toEqual([['2026-12-01', 2], ['2026-12-02', 2]])
    for (const g of [s.byTask, s.bySource, s.byDay]) expect(g.reduce((n, r) => n + r.requests, 0)).toBe(s.total.requests)
    const nar = s.byTask.find((t) => t.key === 'narrate')!
    expect(nar).toMatchObject({ requests: 3, retries: 1, failures: 1, failuresByKind: { format: 1 }, input: 250, output: 110, cacheRead: 350, cacheWrite: 100, runs: 1, clampedRuns: 1, fallbackRuns: 0 })
    expect(nar.cacheHitRate).toBeCloseTo(350 / (250 + 350 + 100))
    expect(nar.failureRate).toBeCloseTo(1 / 3)
    expect(nar.avgMs).toBeCloseTo((1000 + 3000 + 2000) / 3)
    expect(nar.p90Ms).toBe(3000)
    expect(nar.clampRate).toBe(1)
    expect(s.byTask.find((t) => t.key === 'judge')).toMatchObject({ fallbackRuns: 1, fallbackRate: 1, clampRate: 0 })
    expect(s.total.cost).toBeUndefined()
    // 沒有紀錄：全是 null，不是 NaN
    const e = summarizeUsage([])
    expect(e.total).toMatchObject({ requests: 0, cacheHitRate: null, failureRate: null, avgMs: null, p90Ms: null, fallbackRate: null, clampRate: null })
    expect(e.byTask).toEqual([])
  })

  it('每天的分組看時區偏移（台灣 480 分鐘）；dayOf', () => {
    const lateUtc = Date.UTC(2026, 11, 1, 20)
    expect(dayOf(lateUtc)).toBe('2026-12-01')
    expect(dayOf(lateUtc, 480)).toBe('2026-12-02')
    expect(summarizeUsage([rec({ at: lateUtc })], { utcOffsetMin: 480 }).byDay.map((d) => d.key)).toEqual(['2026-12-02'])
  })

  it('試跑另計：次數與失敗不混進正式的；token 照實算；trial 只看、不含、分開三種；範圍 這個存檔／最近七天／全部', () => {
    const now = Date.UTC(2026, 11, 10)
    const list = [
      rec({ at: now - 1000, save: 'a' }),
      rec({ at: now - 1000, save: 'a', trial: true, input: 7, ok: false, error: 'timeout' }),
      rec({ at: now - 2000, save: 'b' }),
      rec({ at: now - 8 * 86_400_000, save: 'a' }),
    ]
    const all = summarizeUsage(list)
    expect(all.total).toMatchObject({ requests: 3, trialRequests: 1, failures: 0, hasTrial: true, input: 100 * 3 + 7 })
    expect(summarizeUsage(list, { trial: 'only' }).total).toMatchObject({ requests: 0, trialRequests: 1, failures: 0 })
    expect(summarizeUsage(list, { trial: 'exclude' }).total).toMatchObject({ requests: 3, trialRequests: 0, hasTrial: false })
    expect(summarizeUsage(list, { scope: 'save', save: 'a' }).count).toBe(3)
    expect(summarizeUsage(list, { scope: 'save', save: 'b' }).count).toBe(1)
    expect(summarizeUsage(list, { scope: 'week', now }).count).toBe(3)
    expect(summarizeUsage(list, { scope: 'all' }).count).toBe(4)
    // 範圍要的參數沒給當全部
    expect(summarizeUsage(list, { scope: 'save' }).count).toBe(4)
    expect(summarizeUsage(list, { scope: 'week' }).count).toBe(4)
  })

  it('花費：有給價目才算（每百萬 token），沒有價目的模型當 0；快取偏低的任務有提示，次數太少不提示', () => {
    const list = [rec({ input: 1_000_000, output: 500_000, cacheRead: 2_000_000 }), rec({ model: 'm9', input: 1_000_000 })]
    const s = summarizeUsage(list, { prices: { m1: { input: 3, output: 15, cacheRead: 0.3 } } })
    expect(s.total.cost).toBeCloseTo(3 + 7.5 + 0.6)
    const many = Array.from({ length: 4 }, () => rec({ input: 900, cacheRead: 100 }))
    expect(summarizeUsage(many).hints).toEqual([expect.objectContaining({ code: 'low_cache_hit', task: 'narrate' })])
    expect(summarizeUsage(many.slice(0, 2)).hints).toEqual([])
    expect(summarizeUsage(many.map((r) => ({ ...r, input: 100, cacheRead: 900 }))).hints).toEqual([])
  })

  it('pruneUsage：保留 30 天，更早的修掉；不改傳進來的陣列；可指定天數', () => {
    const now = Date.UTC(2026, 11, 31)
    const old = rec({ at: now - (USAGE_KEEP_DAYS + 1) * 86_400_000 }), edge = rec({ at: now - USAGE_KEEP_DAYS * 86_400_000 }), fresh = rec({ at: now - 1000 })
    const list = deepFreeze([old, edge, fresh])
    expect(pruneUsage(list, now)).toEqual([edge, fresh])
    expect(pruneUsage(list, now, 1)).toEqual([fresh])
    expect(list).toHaveLength(3)
    expect(USAGE_KEEP_DAYS).toBe(30)
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1466：connection_test（三項、不經佇列、不算用量、不重試、不換備用；不支援不算失敗；每項最多 60 秒）', () => {
  const now = () => Date.now()

  it('三項都過：✓、毫秒、實際回答的模型；請求的任務是 connection_test、沒有任務鏈的 meta；一項一次請求', async () => {
    const p = new FakeProvider({ supports: { structured: true, tools: true }, script: [{ text: '好', model: 'served-1' }, { json: { ok: true } }, { toolCall: { name: 'ping' } }] })
    const { report, view } = await runConnectionTest(p, { now })
    expect(view.rows.map((r) => [r.id, r.mark, r.ok, r.skipped])).toEqual([['text', '✓', true, false], ['structured', '✓', true, false], ['tools', '✓', true, false]])
    expect(view.rows.every((r) => typeof r.ms === 'number' && r.ms >= 0)).toBe(true)
    expect(view.model).toBe('served-1')
    expect(view.allOk).toBe(true)
    expect(view.notes).toEqual([])
    expect(report.text.ok).toBe(true)
    expect(p.requests.map((r) => r.task)).toEqual(['connection_test', 'connection_test', 'connection_test'])
    expect(p.requests.every((r) => r.meta.chain === undefined && r.meta.attempt === 1)).toBe(true)
  })

  it('不支援的項目：「不支援」、沒有送、毫秒是 null、不算失敗；失敗的項目有錯誤句（分類名：訊息），一項失敗不影響下一項；失敗不重試、不換備用', async () => {
    const p = new FakeProvider({ supports: { structured: false, tools: false }, script: [{ error: { kind: 'auth', message: '401' } }] })
    const { view } = await runConnectionTest(p, { now })
    expect(view.rows.map((r) => r.mark)).toEqual(['✕', '不支援', '不支援'])
    expect(view.rows[0]).toMatchObject({ ok: false, errorKind: 'auth', error: `${aiErrorText('auth')}：401` })
    expect(view.rows[1]).toMatchObject({ skipped: true, ms: null, ok: false })
    expect(view.rows[1]!.error).toBeUndefined()
    expect(view.allOk).toBe(false)
    expect(p.requests).toHaveLength(1)
    const q = new FakeProvider({ supports: { structured: true, tools: true }, script: [{ text: '好' }, { text: '不是 JSON' }, { text: '我不想呼叫工具' }] })
    const r = (await runConnectionTest(q, { now })).view
    expect(r.rows.map((x) => x.mark)).toEqual(['✓', '✕', '✕'])
    expect(r.rows[1]!.errorKind).toBe('format')
    expect(q.requests).toHaveLength(3)
    // 只有不支援與通過：整體算通過
    const ok = await runConnectionTest(new FakeProvider({ supports: { structured: false, tools: false } }), { now })
    expect(ok.view.allOk).toBe(true)
  })

  it('每項最多等 timeoutMs（預設 60 秒）：逾時算 timeout；取消之後每一項都是 cancel；Anthropic 的來源加「不收溫度」的備註', async () => {
    const p = new FakeProvider({ supports: { structured: true, tools: true }, script: [{ hang: true }, { hang: true }, { hang: true }] })
    const t = await runConnectionTest(p, { now, timeoutMs: 20 })
    expect(t.view.rows.map((r) => r.errorKind)).toEqual(['timeout', 'timeout', 'timeout'])
    expect(t.view.rows[0]!.error).toContain(aiErrorText('timeout'))
    expect(studio.CONNECTION_ITEMS.map((i) => i.id)).toEqual(['text', 'structured', 'tools'])
    const ac = new AbortController()
    ac.abort()
    const c = await runConnectionTest(new FakeProvider({ supports: { structured: true, tools: true } }), { now, signal: ac.signal })
    expect(c.view.rows.map((r) => r.errorKind)).toEqual(['cancel', 'cancel', 'cancel'])
    const a = connectionView(c.report, { provider: 'anthropic' })
    expect(a.notes).toEqual(['這個模型不收溫度，改用 effort。'])
    expect(connectionView(c.report, { provider: 'openai' }).notes).toEqual([])
  })

  it('不經任務佇列、不算用量：和遊戲無關，遊戲的請求紀錄、最近的輸入、任務鏈都不受影響；報告上沒有用量欄位', async () => {
    const g = newGame()
    await played(g)
    const before = snapshot(g)
    const n = g.fake!.requests.length
    const p = new FakeProvider({ supports: { structured: true, tools: true } })
    const { report, view } = await runConnectionTest(p, { now })
    expect(snapshot(g)).toEqual(before)
    expect(g.fake!.requests.length).toBe(n)
    expect(JSON.stringify(report)).not.toMatch(/usage|cacheRead/)
    expect(JSON.stringify(view)).not.toMatch(/usage|cacheRead/)
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
const MINE = '請用第三人稱寫，但一定要用「你」稱呼主角。'
const REVIEW_SET = setOf({
  tasks: { narrate: { rules: { diff: [{ at: 'role', replace: MINE }] }, pre: '前段自訂：每一段都要寫很長。', post: '後段自訂：每一段都簡短。' } },
  custom: [{ id: 'mine_1', name: '我的一條', text: '只寫對話，不寫動作。', tasks: ['narrate'] }],
  hard: { H16: false },
})
const goodSuggestion = (o: Rec = {}) => ({ block: 'tasks.narrate.section.role', excerpt: '一定要用「你」', kind: 'conflict', problem: '前面說第三人稱，後面又要用你。', fix: '統一寫成第二人稱。', ...o })

describe('不變式 1467：prompt_review（請 AI 看一下：讀玩家改過的塊與預設，交出建議；只建議、不擋、不改；不在任務鏈上）', () => {
  it('reviewInputOf：只列玩家改過或新增的文字塊（段落、前後段自訂、自訂條目），改過的帶預設全文、新增的沒有；硬規則列出有效的，關掉的另列；純函式', () => {
    const ctx = promptsCtx(newGame().game)
    const frozen = deepFreeze(json(REVIEW_SET))
    const plan = reviewInputOf(ctx, frozen)
    const ids = plan.input.blocks.map((b) => b.id)
    expect(ids).toEqual(expect.arrayContaining(['tasks.narrate.section.role', 'tasks.narrate.pre', 'tasks.narrate.post', 'custom.mine_1']))
    expect(ids).not.toContain('tasks.narrate.section.framework')
    const role = plan.input.blocks.find((b) => b.id === 'tasks.narrate.section.role')!
    expect(role).toMatchObject({ label: 'narrate／role', mine: MINE })
    expect(role.default).toContain('主持人兼敘事者')
    expect(role.default).not.toBe(MINE)
    expect(plan.input.blocks.find((b) => b.id === 'custom.mine_1')!.default).toBeUndefined()
    expect(plan.input.hardOff).toEqual(['H16'])
    expect(plan.input.hard.map((h) => h.id)).not.toContain('H16')
    expect(plan.input.hard.map((h) => h.id)).not.toContain('H5')
    expect(plan.input.hard.length).toBeGreaterThan(5)
    expect(plan.omitted).toBe(0)
    expect(reviewInputOf(ctx, frozen)).toEqual(plan)
    // 沒有改過任何東西：沒有塊
    expect(reviewInputOf(ctx, blankPromptset()).input.blocks).toEqual([])
    // 正則、開關、清理不是文字，不送
    expect(reviewInputOf(ctx, setOf({ regex: [{ id: 'r1', find: 'a', replace: 'b', on: true }] })).input.blocks).toEqual([])
  })

  it('上限：塊太多只送前 REVIEW_MAX_BLOCKS 塊、記下略過幾塊；一塊太長截短並記下是哪一塊', () => {
    const ctx = promptsCtx(newGame().game)
    const many = setOf({ custom: Array.from({ length: REVIEW_MAX_BLOCKS + 5 }, (_, i) => ({ id: `c${i}`, name: `條${i}`, text: `內容${i}` })) })
    const p = reviewInputOf(ctx, many)
    expect(p.input.blocks).toHaveLength(REVIEW_MAX_BLOCKS)
    expect(p.omitted).toBe(5)
    const long = setOf({ custom: [{ id: 'long', name: '很長', text: 'あ'.repeat(studio.REVIEW_BLOCK_CHARS + 50) }] })
    const q = reviewInputOf(ctx, long)
    expect(q.input.blocks[0]!.mine.length).toBe(studio.REVIEW_BLOCK_CHARS)
    expect(q.truncated).toEqual(['custom.long'])
  })

  it('runPromptReview：沒有改過的塊不問 AI；有就問一次，交回建議（位置名、種類名、那一段在原文的位置）；請求用預設的提示詞、user 裡帶玩家的塊與硬規則；不改提示詞組與狀態', async () => {
    const g = newGame(new FakeProvider({ byTask: { prompt_review: [{ json: { suggestions: [goodSuggestion(), goodSuggestion({ block: 'tasks.narrate.pre', excerpt: '', kind: 'clash', with: 'tasks.narrate.post', problem: '前段要長、後段要短。', fix: '擇一。' })] } }] } }), { promptset: REVIEW_SET })
    const fake = g.fake!
    const before = snapshot(g)
    const none = await runPromptReview(g.game, { promptset: null })
    expect(none).toMatchObject({ status: 'empty', items: [], records: [] })
    expect(fake.requestsFor('prompt_review')).toHaveLength(0)
    const r = await runPromptReview(g.game)
    expect(r.status).toBe('done')
    expect(r.items).toHaveLength(2)
    expect(r.items[0]).toMatchObject({ block: 'tasks.narrate.section.role', label: 'narrate／role', kind: 'conflict', kindLabel: '矛盾', excerpt: '一定要用「你」', at: MINE.indexOf('一定要用「你」') })
    expect(r.items[1]).toMatchObject({ kind: 'clash', kindLabel: '互相打架', with: 'tasks.narrate.post', withLabel: 'narrate／後段自訂', at: null })
    const sent = fake.requestsFor('prompt_review')
    expect(sent).toHaveLength(1)
    expect(sent[0]!.system).not.toContain(MINE)
    expect(sent[0]!.system).not.toContain('前段自訂：每一段都要寫很長')
    const user = sent[0]!.messages[0]!.content
    expect(user).toContain('<blocks>')
    expect(user).toContain(MINE)
    expect(user).toContain('tasks.narrate.pre')
    expect(user).toContain('玩家關掉了：H16')
    expect(user).toContain('H1 ')
    expect(sent[0]!.schema?.name).toBe('submit_review')
    expect(r.records.map((x) => [x.task, x.trial])).toEqual([['prompt_review', false]])
    expect(snapshot(g)).toEqual({ ...before })
    expect(r.plan.input.blocks.length).toBeGreaterThanOrEqual(4)
  })

  it('驗證與夾值：沒有的塊、不認得的種類、缺欄位都擋下並自動重試（帶錯誤）；找不到原文的那一段留空並記夾值；太長截短；太多只留前 12 條', async () => {
    const bad = { suggestions: [goodSuggestion({ block: 'tasks.nope', kind: 'weird', fix: '' })] }
    const g = newGame(new FakeProvider({ byTask: { prompt_review: [{ json: bad }, { json: { suggestions: [goodSuggestion({ excerpt: '原文裡沒有這句', problem: 'x'.repeat(REVIEW_TEXT_MAX + 20) })] } }] } }), { promptset: REVIEW_SET })
    const r = await runPromptReview(g.game)
    expect(r.status).toBe('done')
    const reqs = g.fake!.requestsFor('prompt_review')
    expect(reqs).toHaveLength(2)
    expect(reqs[1]!.messages[0]!.content).toContain('<previous_error>')
    expect(reqs[1]!.messages[0]!.content).toContain('suggestions[0].block')
    expect(reqs[1]!.messages[0]!.content).toContain('suggestions[0].kind')
    expect(reqs[1]!.messages[0]!.content).toContain('suggestions[0].fix')
    expect(r.items[0]).toMatchObject({ excerpt: '', at: null })
    expect(r.items[0]!.problem.length).toBe(REVIEW_TEXT_MAX)
    expect(r.clamps.map((c) => c.path)).toEqual(expect.arrayContaining(['suggestions[0].excerpt', 'suggestions[0]']))
    expect(r.clamps.every((c) => c.notice.length > 0)).toBe(true)
    // 太多：只留前 12 條
    const many = Array.from({ length: REVIEW_MAX_SUGGESTIONS + 3 }, (_, i) => goodSuggestion({ problem: `問題${i}` }))
    const g2 = newGame(new FakeProvider({ byTask: { prompt_review: [{ json: { suggestions: many } }] } }), { promptset: REVIEW_SET })
    const r2 = await runPromptReview(g2.game)
    expect(r2.items).toHaveLength(REVIEW_MAX_SUGGESTIONS)
    expect(r2.items[0]!.problem).toBe('問題0')
    expect(r2.clamps.some((c) => c.path === 'suggestions')).toBe(true)
    // 沒有建議也算做完
    const g3 = newGame(new FakeProvider({ byTask: { prompt_review: [{ json: { suggestions: [] } }] } }), { promptset: REVIEW_SET })
    expect(await runPromptReview(g3.game)).toMatchObject({ status: 'done', items: [] })
    // 多的欄位被擋
    const g4 = newGame(new FakeProvider({ byTask: { prompt_review: [{ json: { suggestions: [], score: 9 } }, { json: { suggestions: [] } }] } }), { promptset: REVIEW_SET })
    expect((await runPromptReview(g4.game)).status).toBe('done')
    expect(g4.fake!.requestsFor('prompt_review')).toHaveLength(2)
  })

  it('AI 關著或一直交不合格的回應：unavailable（沒有建議，不丟錯、不擋）；被拒絕與金鑰錯是 failed 並帶原因；取消是 cancelled', async () => {
    const off = makeGame({ promptDefaults: PROMPT_DEFAULTS, promptset: REVIEW_SET })
    expect(await runPromptReview(off.game)).toMatchObject({ status: 'unavailable', items: [], records: [] })
    const junk = newGame(new FakeProvider({ byTask: { prompt_review: [{ text: '不是 JSON' }, { text: '還是不是' }, { text: '依然不是' }] } }), { promptset: REVIEW_SET })
    const u = await runPromptReview(junk.game)
    expect(u.status).toBe('unavailable')
    expect(u.error?.kind).toBeDefined()
    const auth = newGame(new FakeProvider({ byTask: { prompt_review: [{ error: { kind: 'auth', message: '401' } }] } }), { promptset: REVIEW_SET })
    const a = await runPromptReview(auth.game)
    expect(a).toMatchObject({ status: 'failed', error: { kind: 'auth' } })
    expect(a.records.map((x) => x.error)).toEqual(['auth'])
    const refuse = newGame(new FakeProvider({ byTask: { prompt_review: [{ refusal: true }] } }), { promptset: REVIEW_SET })
    expect((await runPromptReview(refuse.game)).status).toBe('failed')
    const hang = newGame(new FakeProvider({ byTask: { prompt_review: [{ hang: true }] } }), { promptset: REVIEW_SET })
    const ac = new AbortController()
    setTimeout(() => ac.abort(), 10)
    expect((await runPromptReview(hang.game, { signal: ac.signal })).status).toBe('cancelled')
    const ac2 = new AbortController()
    ac2.abort()
    expect((await runPromptReview(newGame(new FakeProvider(), { promptset: REVIEW_SET }).game, { signal: ac2.signal })).status).toBe('cancelled')
  })

  it('不在任何任務鏈上：一般的行動不會問它；任務由 Game 換 kernel 時正式註冊（M7-engine-followups 第 1 項），是 M 級的工具任務、一個登錄表只登一次；ensurePromptReviewTask 留著但什麼都不做', async () => {
    const g = newGame()
    await played(g)
    expect(g.fake!.requestsFor('prompt_review')).toHaveLength(0)
    expect(g.game.tasks.get('prompt_review')).toBeDefined()
    ensurePromptReviewTask(g.game)
    ensurePromptReviewTask(g.game)
    const def = g.game.tasks.get('prompt_review')!
    expect(def).toMatchObject({ id: 'prompt_review', size: 'M', output: 'json', onExhausted: 'fallback' })
    expect(def.fallback({ blocks: [], hard: [], hardOff: [] }, { settings: {} as never })).toEqual({ suggestions: [] })
    expect(g.game.tasks.ids().filter((x) => x === 'prompt_review')).toHaveLength(1)
    // 沒有任何一個任務鏈的模板用到它
    for (const id of g.game.tasks.ids()) expect(g.game.tasks.get(id)!.prompt?.sections.length ?? 0).toBeGreaterThan(0)
  })

  it('預設資料 tasks/prompt_review.json：段落都是任務宣告的、role 與 framework 有字、和程式裡的退路文字一致；加進預設之後預覽的來源是預設資料；不寫硬規則與文風的槽位', () => {
    const g = newGame()
    ensurePromptReviewTask(g.game)
    const declared = g.game.tasks.get('prompt_review')!.prompt!.sections.flatMap((s) => (typeof s === 'string' ? [] : [s.id]))
    expect(reviewData.task).toBe('prompt_review')
    for (const k of Object.keys(reviewData.sections)) expect(declared).toContain(k)
    expect((reviewData.sections.role as string).trim()).not.toBe('')
    expect(reviewData.sections.framework.length).toBeGreaterThan(0)
    expect(reviewData.sections).toEqual(json(PROMPT_REVIEW_RULES))
    expect(Object.keys(reviewData.sections)).not.toContain('$hard')
    expect(reviewData.source).toContain('暫定')
    const defaults = sanitizePromptDefaults({ ...PROMPT_DEFAULTS, tasks: [...PROMPT_DEFAULTS.tasks, reviewData] })
    expect(defaults.tasks.prompt_review!.sections.role).toBeTruthy()
    const g2 = makeGame({ fake: new FakeProvider(), promptDefaults: { ...PROMPT_DEFAULTS, tasks: [...PROMPT_DEFAULTS.tasks, reviewData] } })
    ensurePromptReviewTask(g2.game)
    const input = { blocks: [{ id: 'a', label: 'A', mine: '寫給你看的', default: '預設' }], hard: [{ id: 'H1', text: '結果不改。' }], hardOff: [] }
    const v = buildPreview(g2.game, 'prompt_review', input)
    expect(v.rows.find((r) => r.id === 'rules.role')!.source).toBe('defaults')
    expect(v.rows.some((r) => r.id === 'city')).toBe(false)
    expect(v.rows.filter((r) => r.where === 'system').at(-1)!.id).toBe('h5')
  })

  it('不做詞表檢查：玩家的字照原樣送，任何詞都不被標出或改寫；引擎不替建議的內容把關（只驗結構）；種類只有三種', async () => {
    expect(REVIEW_KINDS).toEqual(['conflict', 'vague', 'clash'])
    const words = '彷彿宛如，不是……而是——這些字隨便寫。'
    const ctx = promptsCtx(newGame().game)
    const plan = reviewInputOf(ctx, setOf({ custom: [{ id: 'w', name: '寫了一些字', text: words }] }))
    expect(plan.input.blocks[0]!.mine).toBe(words)
    const g = newGame(new FakeProvider({ byTask: { prompt_review: [{ json: { suggestions: [goodSuggestion({ block: 'custom.w', excerpt: '彷彿宛如', problem: '用詞不合適。', fix: '換一個詞。' })] } }] } }), { promptset: setOf({ custom: [{ id: 'w', name: '寫了一些字', text: words }] }) })
    const r = await runPromptReview(g.game)
    expect(r.status).toBe('done')
    expect(r.items[0]).toMatchObject({ problem: '用詞不合適。', at: 0 })
    expect(r.clamps).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1468：試跑、用量、連線測試與請 AI 看一下都不改遊戲，不寫存檔；都從 studio 與公開介面匯出', () => {
  it('跑完一輪：遊戲狀態、提示詞組、回退的步數都沒變；吃凍結的輸入不丟錯；同輸入同輸出（純函式的部分）', async () => {
    const g = newGame(new FakeProvider(), { promptset: REVIEW_SET })
    const sources = await played(g)
    const before = snapshot(g)
    const frozenSrc = deepFreeze(json(sources[0]!))
    await runTrial(g.game, frozenSrc, { promptset: ROLE_SET })
    await runTrial(g.game, frozenSrc, { promptset: null })
    queue(g.fake, 'prompt_review', { json: { suggestions: [] } })
    await runPromptReview(g.game)
    await runConnectionTest(new FakeProvider(), { now: () => 0 })
    expect(snapshot(g)).toEqual(before)
    const recs = deepFreeze([rec(), rec({ trial: true }), rec({ task: 'judge', ok: false, error: 'network' })])
    expect(summarizeUsage(recs, { scope: 'all' })).toEqual(summarizeUsage(recs, { scope: 'all' }))
    expect(() => pruneUsage(recs, 0)).not.toThrow()
    const f = deepFreeze({ original: { status: 'done', raw: 'a', prompt: 'p', clamps: [], marks: [], value: { text: 'a\nb' } }, now: { status: 'done', value: { text: 'a\nc' }, prompt: 'p', clamps: [] } })
    expect(studio.diffTrial(f.original as never, f.now as never)).toEqual(studio.diffTrial(f.original as never, f.now as never))
    expect(studio.diffTrial(f.original as never, f.now as never).text.map((l) => l.op)).toEqual(['same', 'del', 'add'])
  })

  it('從 studio 的入口與公開介面都匯出；shell 的任務檔只新增 promptReview.ts', () => {
    for (const name of ['trialSources', 'runTrial', 'originalOf', 'diffTrial', 'diffLines', 'usageRecordsOf', 'summarizeUsage', 'pruneUsage', 'dayOf', 'connectionView', 'runConnectionTest', 'reviewInputOf', 'runPromptReview', 'ensurePromptReviewTask']) {
      expect(typeof (studio as Rec)[name], name).toBe('function')
    }
    expect(studio.USAGE_KEEP_DAYS).toBe(30)
    expect(AiError).toBeTruthy()
  })
})
