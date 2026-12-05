// M7-ai-core（dev/work/M7-ai-core.md）的驗收：錯誤的新分類、備用模型、每個任務的參數、joinSystem、服務商的注入、來源的消毒、連線測試。
// 規格：PROMPTS 2.13、3.1；AI_TASKS 第 8 節、2.6 節；dev/adr/0024 D6 與文末「實作補記：M7-ai-core」。
// 跑法：npx vitest run tests/shell/M7-ai-core.test.ts
import { describe, expect, it } from 'vitest'
import type { FakeProviderOpts, FakeReply, ProviderFactory, ProviderSource, TaskDef, TaskEnv } from '../../src'
import {
  AI_ERROR_KINDS, AUTH_ERROR_MESSAGE, BAD_REQUEST_PREFIX, CONNECTION_TEST_MAX_TOKENS, DEFAULT_AI_SETTINGS, FakeProvider, Game, Limiter, MAX_SOURCES, PROVIDER_IDS,
  ProviderHub, RETRY_AFTER_MAX_MS, aiErrorText, connectionTest, joinSystem, paramsFor, runTask, sanitizeAiSettings, sanitizeSources, sanitizeTaskParams,
} from '../../src'
import { Probe } from '../../src/core/state/probe'

const TASK = 'probe_task'
const MAIN: ProviderSource = { name: 'main', provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: 'k-main' }
const BACKUP: ProviderSource = { name: 'backup', provider: 'openai', model: 'gpt-backup', apiKey: 'k-backup' }
const OK: FakeReply = { json: { ok: true } }
const BAD: FakeReply = { json: { ok: false } }

/** 測試用的任務：回 { ok: true } 才算過；退路回 'rules'。 */
const task = (o: Partial<TaskDef<unknown, string>> = {}): TaskDef<unknown, string> => ({
  id: TASK, owner: 'test', size: 'S', output: 'json', onExhausted: 'fallback',
  build: () => ({ system: '規則', sections: [['input', '{}']] }),
  check: (raw) => ((raw as { ok?: unknown })?.ok === true ? { ok: true, value: 'ai' } : { ok: false, errors: ['ok：要是 true'] }),
  fallback: () => 'rules',
  ...o,
})

interface RigOpts {
  retry?: number
  /** 備用的來源名字；null 是沒設 */
  fb?: string | null
  main?: FakeReply[]
  backup?: FakeReply[]
  sources?: Record<string, ProviderSource>
  ai?: Record<string, unknown>
}

/** 一個主要的、一個備用的假服務商，照來源的名字由工廠交出；注入的 sleep 只把虛擬時鐘往前撥。 */
function rig(o: RigOpts = {}) {
  let vt = 0
  const sent: Array<{ who: string; at: number }> = []
  const sleeps: number[] = []
  const stamp = (who: string, list: FakeReply[]) => list.map((r) => () => { sent.push({ who, at: vt }); return r })
  const opts = (src: ProviderSource, list: FakeReply[]): FakeProviderOpts => ({ source: src, script: stamp(src.name, list), whenEmpty: 'error' })
  const main = new FakeProvider(opts(MAIN, o.main ?? []))
  const backup = new FakeProvider(opts(BACKUP, o.backup ?? []))
  const hub = new ProviderHub(o.sources ?? { main: MAIN, backup: BACKUP }, null)
  const factory: ProviderFactory = (s) => (s.name === 'main' ? main : backup)
  hub.factories.anthropic = factory
  hub.factories.openai = factory
  const probe = new Probe()
  probe.start()
  const env: TaskEnv = {
    hub, limiter: new Limiter(), probe, now: () => vt, idleTimeoutMs: 200,
    sleep: async (ms) => { sleeps.push(ms); vt += ms },
  }
  const fb = o.fb === undefined ? 'backup' : o.fb
  const settings = sanitizeAiSettings({ ai: 1, retry: { [TASK]: o.retry ?? 1 }, src: { [TASK]: 'main' }, ...(fb ? { fb: { [TASK]: fb } } : {}), ...o.ai })
  return {
    main, backup, hub, env, sent, sleeps, settings,
    run: (def = task(), ctx: { adult?: boolean } = {}, ro: Parameters<typeof runTask>[4] = {}) => runTask(env, def, {}, { settings, ...ctx }, ro),
    events: (type: string) => probe.stop().filter((e) => e.type === type).map((e) => e.data),
  }
}

describe('M7-ai-core 第 1 項：錯誤的新分類', () => {
  it('四種新分類都在 AI_ERROR_KINDS，aiErrorText 給簡短名稱', () => {
    for (const k of ['auth', 'bad_request', 'rate_limit', 'overloaded'] as const) expect(AI_ERROR_KINDS).toContain(k)
    expect(aiErrorText('rate_limit')).toBe('太多請求')
    expect(aiErrorText('overloaded')).toBe('服務忙碌')
    expect(aiErrorText('auth')).toBe('金鑰或權限')
    expect(aiErrorText('bad_request')).toBe('請求不被接受')
    for (const k of AI_ERROR_KINDS) expect(aiErrorText(k)).not.toBe(k)
  })

  it('auth：不重試、不換備用，這一步標成失敗，訊息是給玩家看的完整句子（服務商的原話放在 details）', async () => {
    const r = rig({ main: [{ error: { kind: 'auth', message: 'invalid x-api-key' } }], backup: [OK] })
    const out = await r.run()
    expect(out.status).toBe('failed')
    expect(out.attempts).toHaveLength(1)
    expect(out.error).toEqual({ kind: 'auth', message: AUTH_ERROR_MESSAGE, details: ['invalid x-api-key'] })
    expect(r.backup.requests).toHaveLength(0)
  })

  it('bad_request：不重試、不換備用，訊息是「服務商不接受這個請求：<服務商的訊息>」', async () => {
    const r = rig({ main: [{ error: { kind: 'bad_request', message: 'model: not found' } }], backup: [OK] })
    const out = await r.run()
    expect(out.status).toBe('failed')
    expect(out.attempts).toHaveLength(1)
    expect(out.error?.message).toBe(`${BAD_REQUEST_PREFIX}model: not found`)
    expect(r.backup.requests).toHaveLength(0)
  })

  it.each(['rate_limit', 'overloaded', 'network', 'timeout'] as const)('%s：連線類，重試時直接換成備用', async (kind) => {
    const first: FakeReply = kind === 'timeout' ? { hang: true } : { error: { kind } }
    const r = rig({ main: [first, OK], backup: [OK], retry: 2 })
    const out = await r.run()
    expect(out.status).toBe('done')
    expect(out.attempts.map((a) => [a.model, a.fallback ?? false, a.error?.kind ?? null])).toEqual([
      ['anthropic/claude-sonnet-5-5', false, kind], ['openai/gpt-backup', true, null],
    ])
    expect(out.model).toBe('openai/gpt-backup')
    expect(r.events('task.fallback_model')).toEqual([{ task: TASK, from: 'anthropic/claude-sonnet-5-5', to: 'openai/gpt-backup', reason: kind }])
  })

  it.each(['rate_limit', 'overloaded'] as const)('%s：沒有備用時照舊用同一個來源重試', async (kind) => {
    const r = rig({ fb: null, main: [{ error: { kind } }, OK] })
    const out = await r.run()
    expect(out.status).toBe('done')
    expect(out.attempts.map((a) => a.model)).toEqual(['anthropic/claude-sonnet-5-5', 'anthropic/claude-sonnet-5-5'])
  })

  it('rate_limit 帶 retryAfterMs：下一次（同一個來源）在那之後才送；等的是注入的計時', async () => {
    const r = rig({ fb: null, main: [{ error: { kind: 'rate_limit', retryAfterMs: 5000 } }, OK] })
    const out = await r.run()
    expect(out.status).toBe('done')
    expect(r.sleeps).toEqual([5000])
    expect(r.sent.map((s) => s.at)).toEqual([0, 5000])
  })

  it(`rate_limit 的 retryAfterMs 超過 ${RETRY_AFTER_MAX_MS} 毫秒：不等，同一個來源不再重試（照 onExhausted）`, async () => {
    const r = rig({ fb: null, retry: 3, main: [{ error: { kind: 'rate_limit', retryAfterMs: RETRY_AFTER_MAX_MS + 1 } }, OK] })
    const out = await r.run()
    expect(r.sleeps).toEqual([])
    expect(out.attempts).toHaveLength(1)
    expect(out.status).toBe('fallback')
    expect(out.value).toBe('rules')
    const wait = await rig({ fb: null, retry: 3, main: [{ error: { kind: 'rate_limit', retryAfterMs: RETRY_AFTER_MAX_MS + 1 } }] }).run(task({ onExhausted: 'wait' }))
    expect(wait.status).toBe('failed')
    expect(wait.error?.kind).toBe('rate_limit')
  })

  it('rate_limit 之後換到備用：備用不必等原來那個來源的 retry-after', async () => {
    const r = rig({ main: [{ error: { kind: 'rate_limit', retryAfterMs: 5000 } }], backup: [OK] })
    const out = await r.run()
    expect(out.status).toBe('done')
    expect(r.sleeps).toEqual([])
    expect(out.attempts[1]?.fallback).toBe(true)
  })

  it('等 retry-after 的時候取消：這一步停下來，錯誤是 cancel', async () => {
    const r = rig({ fb: null, main: [{ error: { kind: 'rate_limit', retryAfterMs: 1000 } }, OK] })
    const ac = new AbortController()
    r.env.sleep = async () => { ac.abort(); throw new (await import('../../src')).AiError('cancel', '取消') }
    const out = await r.run(task(), {}, { signal: ac.signal })
    expect(out.status).toBe('failed')
    expect(out.error?.kind).toBe('cancel')
    expect(r.main.requests).toHaveLength(1)
  })
})

describe('M7-ai-core 第 2 項：備用模型（PROMPTS 2.13；規則是暫定的）', () => {
  it('重試 1 次的任務：第二次（最後一次重試）一定用備用；attempts 記實際用的來源與 fallback', async () => {
    const r = rig({ retry: 1, main: [BAD, OK], backup: [OK] })
    const out = await r.run()
    expect(out.status).toBe('done')
    expect(out.attempts[0]).toMatchObject({ n: 1, model: 'anthropic/claude-sonnet-5-5' })
    expect(out.attempts[0]!.fallback).toBeUndefined()
    expect(out.attempts[1]).toMatchObject({ n: 2, model: 'openai/gpt-backup', fallback: true })
    expect(out.model).toBe('openai/gpt-backup')
    expect(r.main.requests).toHaveLength(1)
    // 格式與驗證的錯誤照樣帶進下一次（換了來源也帶）
    expect(r.backup.requests[0]!.messages[0]!.content).toContain('<previous_error>')
    expect(r.events('task.fallback_model')).toEqual([{ task: TASK, from: 'anthropic/claude-sonnet-5-5', to: 'openai/gpt-backup', reason: 'last_retry' }])
  })

  it('重試 2 次：只有最後一次用備用（格式錯誤不算連線類）', async () => {
    const r = rig({ retry: 2, main: [BAD, BAD], backup: [OK] })
    const out = await r.run()
    expect(out.attempts.map((a) => a.fallback ?? false)).toEqual([false, false, true])
  })

  it('重試 0 次的任務：網路錯誤之後多一次用備用；備用也失敗就照 onExhausted（只多這一次）', async () => {
    const ok = await rig({ retry: 0, main: [{ networkError: '斷了' }], backup: [OK] }).run()
    expect(ok.status).toBe('done')
    expect(ok.attempts.map((a) => [a.n, a.fallback ?? false])).toEqual([[1, false], [2, true]])

    const fb = await rig({ retry: 0, main: [{ networkError: '斷了' }], backup: [{ networkError: '也斷了' }] }).run()
    expect(fb.attempts).toHaveLength(2)
    expect(fb.status).toBe('fallback')
    expect(fb.value).toBe('rules')

    const wait = await rig({ retry: 0, main: [{ networkError: '斷了' }], backup: [{ error: { kind: 'overloaded' } }] }).run(task({ onExhausted: 'wait' }))
    expect(wait.attempts).toHaveLength(2)
    expect(wait.status).toBe('failed')
    expect(wait.error?.kind).toBe('overloaded')
  })

  it('重試 0 次、沒有備用：網路錯誤之後不多試', async () => {
    const out = await rig({ retry: 0, fb: null, main: [{ networkError: '斷了' }] }).run()
    expect(out.attempts).toHaveLength(1)
    expect(out.status).toBe('fallback')
  })

  it('連線類的錯誤之後，剩下的每一次都用備用', async () => {
    const r = rig({ retry: 3, main: [{ error: { kind: 'overloaded' } }], backup: [BAD, BAD, OK] })
    const out = await r.run()
    expect(out.status).toBe('done')
    expect(out.attempts.map((a) => a.fallback ?? false)).toEqual([false, true, true, true])
    expect(r.main.requests).toHaveLength(1)
  })

  it('被拒絕：不重試、不換；done.refusal.category 記進 AttemptLog，訊息帶類別', async () => {
    const r = rig({ retry: 2, main: [{ refusal: true, refusalCategory: 'cyber' }], backup: [OK] })
    const out = await r.run()
    expect(out.status).toBe('failed')
    expect(out.attempts).toHaveLength(1)
    expect(out.attempts[0]!.refusal).toEqual({ category: 'cyber' })
    expect(out.error?.kind).toBe('refusal')
    expect(out.error?.message).toContain('cyber')
    expect(r.backup.requests).toHaveLength(0)
    // softFail 照舊：被拒絕直接走退路
    const soft = await rig({ main: [{ refusal: true }], backup: [OK] }).run(task(), {}, { softFail: true })
    expect(soft.status).toBe('fallback')
    expect(soft.attempts[0]!.refusal).toEqual({})
  })

  it('done.model 和來源寫的模型不同（伺服器端的拒絕備援換了模型）：記進 served', async () => {
    const out = await rig({ main: [{ ...OK, model: 'claude-opus-5-5' }] }).run()
    expect(out.status).toBe('done')
    expect(out.attempts[0]).toMatchObject({ model: 'anthropic/claude-sonnet-5-5', served: 'claude-opus-5-5' })
    const none = await rig({ main: [OK] }).run()
    expect(none.attempts[0]!.served).toBeUndefined()
  })

  it('成人路由：fb 有設也不換', async () => {
    const r = rig({ retry: 1, main: [{ networkError: '斷了' }, OK], backup: [OK] })
    const out = await r.run(task(), { adult: true })
    expect(out.status).toBe('done')
    expect(out.attempts.map((a) => a.model)).toEqual(['anthropic/claude-sonnet-5-5', 'anthropic/claude-sonnet-5-5'])
    expect(r.backup.requests).toHaveLength(0)
    const always = rig({ retry: 1, main: [BAD, OK], backup: [OK] })
    expect((await always.run(task({ adult: true }))).attempts.every((a) => !a.fallback)).toBe(true)
    expect(always.hub.resolveFallback(always.settings, TASK, { adult: true })).toBeNull()
  })

  it('fb 指到沒有金鑰的來源、不存在的來源、和主要的同名：照舊用主要的來源重試', async () => {
    const noKey = rig({ sources: { main: MAIN, backup: { ...BACKUP, apiKey: undefined } }, main: [{ networkError: '斷了' }, OK], backup: [OK] })
    const out = await noKey.run()
    expect(out.status).toBe('done')
    expect(out.attempts.map((a) => a.model)).toEqual(['anthropic/claude-sonnet-5-5', 'anthropic/claude-sonnet-5-5'])
    expect(noKey.hub.resolveFallback(noKey.settings, TASK)).toBeNull()
    const ghost = rig({ fb: 'nobody' })
    expect(ghost.hub.resolveFallback(ghost.settings, TASK)).toBeNull()
    const same = rig({ fb: 'main' })
    expect(same.hub.resolveFallback(same.settings, TASK)).toBeNull()
    const off = rig({ ai: { ai: 0 } })
    expect(off.hub.resolveFallback(off.settings, TASK)).toBeNull()
    const ok = rig()
    expect(ok.hub.resolveFallback(ok.settings, TASK)).toBe(ok.backup)
  })
})

describe('M7-ai-core 第 3 項：每個任務的參數', () => {
  it('照「任務自己的 → * → 沒有」逐欄帶進請求', async () => {
    const r = rig({ main: [OK], ai: { params: { [TASK]: { effort: 'low' }, '*': { effort: 'high', temperature: 0.4, maxTokens: 900 } } } })
    await r.run()
    expect(r.main.requests[0]!.params).toEqual({ effort: 'low', temperature: 0.4, maxTokens: 900 })
    expect(paramsFor(r.settings, 'other_task')).toEqual({ effort: 'high', temperature: 0.4, maxTokens: 900 })
    const none = rig({ main: [OK] })
    await none.run()
    expect('params' in none.main.requests[0]!).toBe(false)
    expect(paramsFor(none.settings, TASK)).toBeUndefined()
  })

  it('sanitize 丟掉不合法的值；全丟光的那一列不留；預設設定沒有 params（cpp-ai-v1 的形狀不變）', () => {
    expect(sanitizeTaskParams({ effort: 'turbo', temperature: 2.5, maxTokens: 0 })).toBeUndefined()
    expect(sanitizeTaskParams({ effort: 'xhigh', temperature: 0, maxTokens: 128000, top_p: 1 })).toEqual({ effort: 'xhigh', temperature: 0, maxTokens: 128000 })
    expect(sanitizeTaskParams({ temperature: Number.NaN, maxTokens: 1.5 })).toBeUndefined()
    const s = sanitizeAiSettings({ ai: 1, params: { judge: { effort: 'turbo', temperature: 3 }, '*': { temperature: 0.7, maxTokens: 128001 }, bad: 'x' } })
    expect(s.params).toEqual({ '*': { temperature: 0.7 } })
    expect('params' in DEFAULT_AI_SETTINGS).toBe(false)
    expect('params' in sanitizeAiSettings({ ai: 1, params: { judge: { effort: 'nope' } } })).toBe(false)
  })
})

describe('M7-ai-core 第 4 項：joinSystem（PROMPTS 3.1 的快取斷點）', () => {
  // M7-context-core 第 6 項：system 的斷點上限從 3 改成 MAX_SYSTEM_BREAKPOINTS = 2（第三個留給場景層）
  it('照順序接起來；超過 2 個斷點只留前 2 個；空的段落拿掉', () => {
    const out = joinSystem([{ text: 'A', cache: true }, { text: '' }, { text: 'B', cache: true }, { text: 'C', cache: true }, { text: 'D', cache: true }, { text: 'E' }])
    expect(out.system).toBe('A\n\nB\n\nC\n\nD\n\nE')
    expect(out.systemParts).toEqual([{ text: 'A', cache: true }, { text: 'B', cache: true }, { text: 'C' }, { text: 'D' }, { text: 'E' }])
    expect(joinSystem(out.systemParts).system).toBe(out.system)
  })
})

describe('M7-ai-core 第 5 項：服務商由外面注入；來源的消毒', () => {
  const src = (o: Partial<ProviderSource> = {}): ProviderSource => ({ name: '主力', provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: 'k', ...o })

  it('new Game({ providers: { anthropic: f }, sources }) 會用到 f；options 原樣交到工廠手上', () => {
    const seen: ProviderSource[] = []
    const made: FakeProvider[] = []
    const f: ProviderFactory = (s) => { seen.push(s); made.push(new FakeProvider({ source: s })); return made.at(-1)! }
    const options = { reasoning: 'high', extraBody: { metadata: { a: 1 } } }
    const game = new Game({ providers: { anthropic: f }, sources: { 主力: src({ options }) }, ai: { ai: 1 } })
    const p = game.hub.resolve(game.settings, 'judge')
    expect(seen).toHaveLength(1)
    expect(p).toBe(made[0])
    expect(seen[0]!.options).toBe(options)
  })

  it('setSources 之後改用新的來源（快取清掉）', () => {
    const seen: string[] = []
    const f: ProviderFactory = (s) => { seen.push(s.model); return new FakeProvider({ source: s }) }
    const game = new Game({ providers: { anthropic: f }, sources: { 主力: src() }, ai: { ai: 1 } })
    expect(game.hub.resolve(game.settings, 'judge')?.source.model).toBe('claude-sonnet-5-5')
    game.setSources({ 主力: src({ model: 'claude-haiku-5-5' }) })
    expect(game.hub.resolve(game.settings, 'judge')?.source.model).toBe('claude-haiku-5-5')
    expect(seen).toEqual(['claude-sonnet-5-5', 'claude-haiku-5-5'])
  })

  it('沒有金鑰時照舊用假的服務商；openai_compatible 有 baseUrl、沒有金鑰就用真的', () => {
    const fake = new FakeProvider()
    const f: ProviderFactory = (s) => new FakeProvider({ source: s })
    const game = new Game({ providers: { anthropic: f, openai_compatible: f }, sources: { 主力: src({ apiKey: undefined }) }, ai: { ai: 1 }, fakeProvider: fake })
    expect(game.hub.resolve(game.settings, 'judge')).toBe(fake)
    game.setSources({ 主力: { name: '主力', provider: 'openai_compatible', model: 'llama', baseUrl: 'http://localhost:11434/v1' } })
    expect(game.hub.resolve(game.settings, 'judge')?.source.provider).toBe('openai_compatible')
    game.setSources({ 主力: { name: '主力', provider: 'openai_compatible', model: 'llama' } })
    expect(game.hub.resolve(game.settings, 'judge')).toBe(fake)
    // 那一家沒注入：照舊用假的
    game.setSources({ 主力: src({ provider: 'openai' }) })
    expect(game.hub.resolve(game.settings, 'judge')).toBe(fake)
  })

  it('PROVIDER_IDS 有五家，沒有 fake；MAX_SOURCES 是 8', () => {
    expect([...PROVIDER_IDS].sort()).toEqual(['anthropic', 'gemini', 'openai', 'openai_compatible', 'vertex'])
    expect(MAX_SOURCES).toBe(8)
  })

  it('sanitizeSources：超過 8 KB 的 options 整個丟掉、其餘欄位留著；options 原樣（深拷貝）留下', () => {
    const big = { blob: 'x'.repeat(8 * 1024) }
    const out = sanitizeSources([src({ options: big, baseUrl: 'https://api.example.com', maxTokens: 4096, serverFallback: false })])
    expect(out['主力']).toEqual({ name: '主力', provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: 'k', baseUrl: 'https://api.example.com', maxTokens: 4096, serverFallback: false })
    const small = { reasoning: 'medium', region: 'us-east5' }
    expect(sanitizeSources([src({ options: small })])['主力']!.options).toEqual(small)
    // 中文是 3 個位元組：2731 個字 ≈ 8193 位元組，超過
    expect(sanitizeSources([src({ options: { t: '字'.repeat(2731) } })])['主力']!.options).toBeUndefined()
    expect(sanitizeSources([src({ options: [1, 2] as never })])['主力']!.options).toBeUndefined()
  })

  it('sanitizeSources：名字空的、重複的、provider 不合法、沒有模型的整筆丟掉；baseUrl、maxTokens 不合法只丟那一欄；最多 8 個', () => {
    const out = sanitizeSources([
      src({ name: '  ' }), src(), src({ model: 'dup' }), src({ name: 'f', provider: 'fake' }), src({ name: 'm', model: '' }),
      src({ name: 'u', baseUrl: 'ftp://x', maxTokens: 0 }), { name: 'x', provider: 'openai', model: 'g', junk: 1 },
    ])
    expect(Object.keys(out)).toEqual(['主力', 'u', 'x'])
    expect(out['主力']!.model).toBe('claude-sonnet-5-5')
    expect(out['u']).toEqual({ name: 'u', provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: 'k' })
    expect(out['x']).toEqual({ name: 'x', provider: 'openai', model: 'g' })
    const many = sanitizeSources(Array.from({ length: 12 }, (_, i) => src({ name: `s${i}` })))
    expect(Object.keys(many)).toHaveLength(MAX_SOURCES)
    // 物件形式：鍵當名字
    expect(Object.keys(sanitizeSources({ a: { provider: 'gemini', model: 'g' } }))).toEqual(['a'])
    expect(sanitizeSources(null)).toEqual({})
  })
})

describe('M7-ai-core 第 6 項：連線測試', () => {
  let t = 0
  const now = () => (t += 5)

  it('三項都過；報告帶第 1 項的 done.model；每一項都帶 params.maxTokens 256；不經過任務鏈', async () => {
    const p = new FakeProvider({ supports: { structured: true, tools: true }, script: [{ text: '好', model: 'claude-sonnet-5-5-20261101' }, { json: { ok: true } }, { toolCall: { name: 'ping' } }] })
    const rep = await connectionTest(p, { now })
    expect(rep.text).toMatchObject({ ok: true })
    expect(rep.structured).toMatchObject({ ok: true })
    expect(rep.tools).toMatchObject({ ok: true })
    expect(rep.model).toBe('claude-sonnet-5-5-20261101')
    expect(rep.text.ms).toBeGreaterThan(0)
    expect(p.requests.map((r) => r.params?.maxTokens)).toEqual([CONNECTION_TEST_MAX_TOKENS, CONNECTION_TEST_MAX_TOKENS, CONNECTION_TEST_MAX_TOKENS])
    expect(p.requests[1]!.schema).toBeDefined()
    expect(p.requests[2]!.tools?.map((x) => x.name)).toEqual(['ping'])
  })

  it('各自失敗：一項失敗不影響下一項；錯誤帶分類', async () => {
    const p = new FakeProvider({ supports: { structured: true, tools: true }, script: [{ error: { kind: 'auth', message: '401' } }, { text: '不是 JSON' }, { text: '我不想呼叫工具' }] })
    const rep = await connectionTest(p, { now })
    expect(rep.text).toMatchObject({ ok: false, error: { kind: 'auth' } })
    expect(rep.structured).toMatchObject({ ok: false, error: { kind: 'format' } })
    expect(rep.tools).toMatchObject({ ok: false, error: { kind: 'format' } })
    expect(rep.model).toBeUndefined()
  })

  it('不支援的那一項標 skipped，不送、不算失敗；被拒絕算失敗', async () => {
    const p = new FakeProvider({ supports: { structured: false, tools: false }, script: [{ refusal: true }] })
    const rep = await connectionTest(p, { now })
    expect(rep.text).toMatchObject({ ok: false, error: { kind: 'refusal' } })
    expect(rep.structured).toEqual({ ok: false, ms: 0, skipped: true })
    expect(rep.tools).toEqual({ ok: false, ms: 0, skipped: true })
    expect(p.requests).toHaveLength(1)
  })

  it('取消：各項記 cancel，不丟錯', async () => {
    const ac = new AbortController()
    ac.abort()
    const rep = await connectionTest(new FakeProvider({ supports: { structured: true, tools: true } }), { now, signal: ac.signal })
    expect([rep.text, rep.structured, rep.tools].map((c) => c.error?.kind)).toEqual(['cancel', 'cancel', 'cancel'])
  })
})
