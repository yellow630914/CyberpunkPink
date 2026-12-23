// 白箱 S2（dev/work/long-run-2026-12-23.md 第二節）：shell/ai/tasks.ts、provider.ts、settings.ts。
// 斷線、逾時、限流、額度不足、壞格式與空白；換服務商、模型、金鑰的設定。規格：AI_TASKS 2.6、5.3、第 8 節；PROMPTS 2.13、4.2。
// 全部用假的服務商，不送真的請求。測出來的錯在 S2-bugs.whitebox.test.ts。

import { describe, expect, it } from 'vitest'
import type { AiEvent, AiRequest, Provider, ProviderSource, TaskDef, TaskEnv } from '../../src'
import {
  AI_ERROR_KINDS, AUTH_ERROR_MESSAGE, AiError, BAD_REQUEST_PREFIX, FakeProvider, Limiter, Probe, ProviderHub, aiErrorText, parseJsonLoose, runTask, sanitizeAiSettings, sanitizeSources, sectionOf,
} from '../../src'
import { aiFailReasons } from '../../src/shell/ai/provider'
import { usageOfAttempts } from '../../src/shell/ai/tasks'
import type { FakeReply } from '../../src/shell/ai/fakeProvider'

const MAIN: ProviderSource = { name: '主力', provider: 'anthropic', model: 'm1', apiKey: 'k1' }
const OK: FakeReply = { json: { v: 1 } }
const def = (over: Partial<TaskDef<unknown, unknown>> = {}): TaskDef<unknown, unknown> => ({
  id: 't', owner: 'test', size: 'S', output: 'json', onExhausted: 'wait', build: () => ({ system: '', sections: [['q', 'x']] }),
  check: (raw) => ((raw as { v?: unknown }).v === 1 ? { ok: true, value: raw } : { ok: false, errors: ['v：要是 1'] }), fallback: () => ({ v: 0 }), ...over,
})
function rig(p: Provider, retry = 0, env: Partial<TaskEnv> = {}) {
  const hub = new ProviderHub({}, p)
  const taskEnv: TaskEnv = { hub, limiter: new Limiter(), probe: new Probe(), now: () => 0, idleTimeoutMs: 40, ...env }
  const settings = sanitizeAiSettings({ ai: 1, retry: { t: retry } })
  return (d = def(), opts: Parameters<typeof runTask>[4] = {}) => runTask(taskEnv, d, {}, { settings }, opts)
}
const fake = (...script: FakeReply[]) => new FakeProvider({ script, whenEmpty: 'error' })
/** 一個照這一串事件回的服務商（假的服務商做不出來的：max_tokens、沒有訊息的例外、丟的不是 Error）。 */
const events = (list: Array<AiEvent | { throw: unknown }>): Provider & { requests: AiRequest[] } => ({
  source: { ...MAIN, name: 'ev' }, supports: { schema: true, thinking: true } as never, requests: [],
  async *request(req: AiRequest) { this.requests.push(req); for (const e of list) { if ('throw' in e) throw e.throw; yield e } },
})
const done = (stop: 'end' | 'refusal' | 'max_tokens'): AiEvent => ({ type: 'done', stop } as AiEvent)

// =================================================================================================================================
describe('AI_TASKS 第 8 節、PROMPTS 4.2：回來的東西不合格式', () => {
  it('不是 JSON、空白、只有左括號、讀不出來：都算格式錯，話是中文，不丟別的例外', () => {
    for (const t of ['', '   ', '好的，我來判定。', '{', '}{', '```json\n```']) {
      let err: unknown
      try { parseJsonLoose(t) } catch (e) { err = e }
      expect(err, t).toBeInstanceOf(AiError)
      expect((err as AiError).kind).toBe('format')
      expect((err as AiError).message).toBe('回應不是 JSON')
    }
    expect(() => parseJsonLoose('{"v":1,}')).toThrow('回應的 JSON 讀不出來')
  })

  it('外面包了程式碼框、前後有說明：照樣讀得出來', () => {
    for (const t of ['```json\n{"v":1}\n```', '好的：{"v":1}。就這樣。', '\uFEFF{"v":1}']) expect(parseJsonLoose(t)).toEqual({ v: 1 })
  })

  it('JSON 寫到一半到了輸出上限（max_tokens）：算格式錯、自動重試一次，下一次帶錯誤、不帶上一次的原文', async () => {
    const p = events([{ type: 'text', text: '{"v":1,"reason":"寫到一半' }, done('max_tokens')])
    const out = await rig(p, 1)()
    expect(out.status).toBe('failed')
    expect(out.attempts.map((a) => a.error?.kind)).toEqual(['format', 'format'])
    expect(sectionOf(p.requests[1]!, 'previous_error')).toContain('(root)')
    expect(sectionOf(p.requests[1]!, 'previous_error')).not.toContain('寫到一半')
  })

  it('驗證不過但沒講哪裡錯：下一次帶「驗證不過」', async () => {
    const f = fake({ json: { v: 2 } }, OK)
    const out = await rig(f, 1)(def({ check: (raw) => ((raw as { v: number }).v === 1 ? { ok: true, value: raw } : { ok: false, errors: [] }) }))
    expect(out.status).toBe('done')
    expect(sectionOf(f.requests[1]!, 'previous_error')).toContain('驗證不過')
  })
})

// =================================================================================================================================
describe('不變式 4424：AI_TASKS 2.6、第 8 節：斷線、逾時、服務商自己壞掉', () => {
  it('串流寫到一半斷掉、完全沒有事件就結束：算連線錯誤；沒成走退路的任務照退路', async () => {
    for (const p of [events([{ type: 'text', text: '{"v":' }]), events([])]) {
      const out = await rig(p)(def({ onExhausted: 'fallback' }))
      expect(out).toMatchObject({ status: 'fallback', value: { v: 0 }, error: { kind: 'network', message: '串流中斷：沒有收到結束的事件' } })
    }
  })

  it('服務商丟的不是 AiError（瀏覽器的 fetch 錯、字串、null）：算連線錯誤，不讓例外跑出去', async () => {
    for (const [thrown, msg] of [[new TypeError('Failed to fetch'), 'Failed to fetch'], ['斷了', '斷了'], [null, 'null']] as const) {
      const out = await rig(events([{ throw: thrown }]))()
      expect(out).toMatchObject({ status: 'failed', error: { kind: 'network', message: msg } })
      expect(aiFailReasons(out.error!)).toEqual(['連不上 AI（網路或服務中斷）'])
    }
  })

  it('一直有字進來就不算逾時；停住超過閒置的上限才算', async () => {
    const slow = (gap: number): Provider => ({
      ...events([]), async *request() { for (const t of ['{"v"', ':', '1', '}']) { await new Promise((r) => setTimeout(r, gap)); yield { type: 'text', text: t } as AiEvent } yield done('end') },
    })
    expect((await rig(slow(20))()).status).toBe('done')
    expect((await rig(slow(120))()).error?.kind).toBe('timeout')
  })

  it('限流：服務商說等 2 秒，用真的計時等的時候可以取消；取消之後不再送', async () => {
    const f = fake({ error: { kind: 'rate_limit', retryAfterMs: 2_000 } }, OK)
    const ac = new AbortController()
    const t0 = Date.now()
    const p = rig(f, 1)(def(), { signal: ac.signal })
    setTimeout(() => ac.abort(), 20)
    const out = await p
    expect(out.error).toEqual({ kind: 'cancel', message: '取消', details: [] })
    expect(f.requests).toHaveLength(1)
    expect(Date.now() - t0).toBeLessThan(1_000)
  })

  it('限流：服務商說等 10 毫秒：等完照樣送下一次', async () => {
    const f = fake({ error: { kind: 'rate_limit', retryAfterMs: 10 } }, OK)
    expect((await rig(f, 1)()).status).toBe('done')
    expect(f.requests).toHaveLength(2)
  })

  it('等 retry-after 時計時器自己丟了別的例外：當成取消，不往外丟', async () => {
    const f = fake({ error: { kind: 'rate_limit', retryAfterMs: 10 } }, OK)
    const out = await rig(f, 1, { sleep: async () => { throw new Error('計時器壞了') } })()
    expect(out).toMatchObject({ status: 'failed', error: { kind: 'cancel' } })
  })

  it('還沒送就已經取消：不送請求', async () => {
    const f = fake(OK)
    const ac = new AbortController()
    ac.abort()
    expect((await rig(f)(def(), { signal: ac.signal })).error?.kind).toBe('cancel')
    expect(f.requests).toHaveLength(0)
  })

  it('請求被拒（模型名稱錯、額度用完的 400）而服務商沒給訊息：話還是完整的', async () => {
    expect((await rig(events([{ throw: new AiError('bad_request', '') }]))()).error?.message).toBe(`${BAD_REQUEST_PREFIX}（沒有訊息）`)
    expect((await rig(events([{ throw: new AiError('auth', '', ['x']) }]))()).error).toEqual({ kind: 'auth', message: AUTH_ERROR_MESSAGE, details: ['x'] })
  })

  it('任務的 softFail：被拒絕走退路；金鑰錯、請求錯照舊停下來', async () => {
    const run = (r: FakeReply) => rig(fake(r))(def({ onExhausted: 'fallback' }), { softFail: true })
    expect((await run({ refusal: true })).status).toBe('fallback')
    expect((await run({ error: { kind: 'auth' } })).status).toBe('failed')
    expect((await run({ error: { kind: 'bad_request' } })).status).toBe('failed')
  })
})

// =================================================================================================================================
describe('不變式 4425：PROMPTS 2.13：給玩家看的失敗原因', () => {
  it('每一種分類都給一句中文；連線類不露出服務商的英文訊息', () => {
    for (const kind of AI_ERROR_KINDS) {
      const raw = kind === 'format' || kind === 'validation' ? '驗證不過' : kind === 'auth' ? AUTH_ERROR_MESSAGE : 'ECONNRESET api.example.com'
      const lines = aiFailReasons({ kind, message: raw, details: [] })
      expect(lines, kind).toHaveLength(1)
      expect(lines[0], kind).toMatch(/[\u4e00-\u9fff]/)
      expect(lines[0], kind).not.toContain('api.example.com')
    }
  })

  it('格式與驗證的錯照給每一條；引擎自己寫的逾時訊息照用；不認得的分類原樣回傳、不丟例外', () => {
    expect(aiFailReasons({ kind: 'validation', message: 'x', details: ['一', '二'] })).toEqual(['一', '二'])
    expect(aiFailReasons({ kind: 'timeout', message: '閒置超過 180 秒', details: [] })).toEqual(['閒置超過 180 秒'])
    expect(aiFailReasons({ kind: '以後的' as never, message: '某個訊息', details: [] })).toEqual(['某個訊息'])
    expect(aiErrorText('以後的')).toBe('以後的')
  })

  it('用量：服務商少給、給負的、給 NaN、沒給：只加合法的；全都沒有是 null（dev/adr/0034 第四節）', () => {
    expect(usageOfAttempts(undefined)).toBeNull()
    expect(usageOfAttempts([{}, { usage: { input: -5, output: NaN } as never }])).toBeNull()
    expect(usageOfAttempts([{ usage: { input: 10, output: 2.4 } as never }, { usage: { output: 3, cacheRead: 7 } as never }])).toEqual({ input: 10, output: 5, cacheRead: 7, cacheWrite: 0 })
  })
})

// =================================================================================================================================
describe('AI_TASKS 2.2、第 8 節：同時最多 3 個，超過的排隊', () => {
  it('失敗的請求也讓出名額；照先來後到；active、waiting 數得對', async () => {
    const l = new Limiter(1)
    const order: number[] = []
    let open!: () => void
    const gate = new Promise<void>((r) => { open = r })
    const a = l.run(async () => { await gate; order.push(1); throw new Error('斷線') }).catch(() => {})
    const b = l.run(async () => { order.push(2) })
    const c = l.run(async () => { order.push(3) })
    expect([l.active, l.waiting]).toEqual([1, 2])
    open()
    await Promise.all([a, b, c])
    expect(order).toEqual([1, 2, 3])
    expect([l.active, l.waiting]).toEqual([0, 0])
  })
})

// =================================================================================================================================
describe('PROMPTS 2.13：換來源、換模型的設定', () => {
  const build = (s: ProviderSource): Provider => new FakeProvider({ source: s })
  const hubOf = (sources: Record<string, ProviderSource>): ProviderHub => {
    const hub = new ProviderHub(sources)
    for (const p of ['anthropic', 'openai', 'openai_compatible'] as const) hub.factories[p] = build
    return hub
  }
  const S = (name: string, over: Partial<ProviderSource> = {}): ProviderSource => ({ ...MAIN, name, ...over })
  const on = (o: Record<string, unknown> = {}) => sanitizeAiSettings({ ai: 1, ...o })

  it('玩家的來源不叫「主力」時：沒指定的任務用判定的來源；判定的接不上就用第一個接得上的；都接不上用第一個', () => {
    const hub = hubOf({ 甲: S('甲', { apiKey: undefined }), 乙: S('乙') })
    expect(hub.defaultNameFor(on({ src: { judge: '甲' } }), 'narrate')).toBe('乙')
    expect(hub.defaultNameFor(on({ src: { judge: '乙' } }), 'narrate')).toBe('乙')
    expect(hub.defaultNameFor(on(), '沒聽過的任務')).toBe('乙')
    const none = hubOf({ 甲: S('甲', { apiKey: undefined }), 乙: S('乙', { apiKey: undefined }) })
    expect(none.defaultNameFor(on(), 'narrate')).toBe('甲')
    expect(none.defaultNameFor(on({ src: { judge: '乙' } }), 'narrate')).toBe('乙')
    expect(none.resolve(on(), 'narrate')).toBeNull()
    expect(hubOf({}).defaultNameFor(on(), 'reward')).toBe('便宜的小模型')
    expect(hubOf({}).resolve(on(), 'reward')).toBeNull()
  })

  it('總開關關著：主要的、備用的都不接', () => {
    const hub = hubOf({ 主力: S('主力'), 乙: S('乙') })
    const off = sanitizeAiSettings({ ai: 0, fb: { narrate: '乙' } })
    expect(hub.resolve(off, 'narrate')).toBeNull()
    expect(hub.resolveFallback(off, 'narrate')).toBeNull()
    expect(hub.resolveFallback(on({ fb: { narrate: '乙' } }), 'narrate')?.source.name).toBe('乙')
  })

  it('成人路由沒有另外指定：和一般的同一個來源；指定了就用指定的', () => {
    const hub = hubOf({ 主力: S('主力'), 乙: S('乙') })
    expect(hub.sourceNameFor(on({ src: { narrate: '乙' } }), 'narrate', { adult: true })).toBe('乙')
    expect(hub.sourceNameFor(on({ adult: { narrate_adult: '乙' } }), 'narrate', { adult: true })).toBe('乙')
    expect(hub.sourceNameFor(on({ adult: { narrate_adult: '乙' } }), 'narrate')).toBe('主力')
    expect(hub.sourceNameFor(on({ adult: { 自己的: '乙' } }), '自己的', { adult: true })).toBe('乙')
  })

  it('同一個來源換金鑰或模型（setSources）：下一次用新的，不拿舊的那一份', () => {
    const hub = hubOf({ 主力: S('主力') })
    const first = hub.resolve(on(), 'judge')!
    expect(hub.resolve(on(), 'judge')).toBe(first)
    hub.setSources({ 主力: S('主力', { apiKey: 'k2' }) })
    expect(hub.resolve(on(), 'judge')!.source.apiKey).toBe('k2')
  })

  it('sanitizeSources：不是物件的、options 是陣列或類別的實例或繞圈的：只丟壞的那一格，不丟例外；中文照 UTF-8 的位元組算大小', () => {
    const loop: Record<string, unknown> = {}
    loop.self = loop
    const got = sanitizeSources([null, 'x', ...[[1], new Date(0), loop, { a: '字'.repeat(2_700) }, { a: '字'.repeat(2_800) }, Object.assign(Object.create(null) as object, { a: 'é😀' })].map((options, i) => ({ ...MAIN, name: `s${i}`, options }))])
    expect(Object.keys(got)).toEqual(['s0', 's1', 's2', 's3', 's4', 's5'])
    expect(Object.values(got).map((s) => s.options !== undefined)).toEqual([false, false, false, true, false, true])
    for (const raw of [null, undefined, 'x', 5]) expect(sanitizeSources(raw)).toEqual({})
  })

  it('sanitizeSources：名字 → 來源的物件，裡面自己寫了名字的照自己寫的；不是物件的略過', () => {
    expect(Object.keys(sanitizeSources({ 甲: { provider: 'openai', model: 'm' }, 乙: { name: '丙', provider: 'openai', model: 'm' }, 丁: 3 }))).toEqual(['甲', '丙'])
  })

  it('sanitizeAiSettings：存壞的設定（null、字串、型別不對）都有預設值；重試次數夾在 0～3', () => {
    for (const raw of [null, 'x', [], { ai: 'yes', retry: 'x', src: { judge: 5, narrate: '' }, polish: { free: '1' } }]) {
      const s = sanitizeAiSettings(raw)
      expect(s.ai).toBe(true)
      expect([s.retry, s.src, s.polish]).toEqual([{}, {}, {}])
    }
    expect(sanitizeAiSettings({ retry: { a: 99, b: -1, c: 1.6, d: NaN } }).retry).toEqual({ a: 3, b: 0, c: 2 })
  })
})
