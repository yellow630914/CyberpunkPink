// 白箱 S6 找到的錯（dev/reports/whitebox/S6.md）：都修好了；旁邊那條會過的是前提。
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AudioManifest, ImageSource } from '@engine/src'
import { audioManifest, createKernel, Game, retryDelay } from '@engine/src'
import { makeImageProviders } from '../../src/ai/image'
import { loadComfyInfo } from '../../src/ai/image/comfy'
import { idbImageBackend } from '../../src/ai/image/store'
import { idbOverrides } from '../../src/audio/overrides'
import { createAudioPlayer } from '../../src/audio/player'
import type { AudioBackend, AudioClip } from '../../src/audio/player'
import { createDomStage } from '../../src/fx/domStage'
import { FakeAudioContext, fakeIdb, resetAudio } from './S6-audio-fakes'
import { fakeScreen } from './S6-fx-fakes'
import * as H from './S6-helper'

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); vi.doUnmock('../../src/router') })
const MIN = 60_000

/** 真的引擎佇列接真的服務層（fetch 是假的）；等待的秒數不真的等，記在 waits */
function queueOf(f: { fetch: typeof fetch }, source: ImageSource, deps: { pollMs?: number; timeoutMs?: number } = {}) {
  const waits: number[] = []
  const game = new Game({
    imageProviders: makeImageProviders({ fetch: f.fetch, pageProtocol: 'https:', ...deps }), imageSources: { [source.name]: source },
    imageSettings: { route: { general: source.name, adult: null } } as never, sleep: async (ms: number) => { waits.push(ms) },
  })
  game.newGame({ seed: 7 })
  const add = (key = '7:p:player:pc'): string => game.images.studio(key, { positive: 'x', params: { w: 1024, h: 1024 }, adult: false })
  const job = (id: string) => game.images.jobs().find((j) => j.id === id)
  const settled = (id: string) => vi.waitFor(() => { expect(['done', 'failed', 'canceled', undefined]).toContain(job(id)?.status) }, { timeout: 3000 })
  return { game, waits, add, job, settled }
}

describe('S6-1 PROMPTS 10.5、11.2：OpenAI、NovelAI 的生圖沒有逾時，連線掛住就一直生成中', () => {
  for (const src of [H.OAI, H.NAI]) {
    const hang = async (ms = 30 * MIN) => {
      vi.useFakeTimers()
      const f = H.fakeFetch(['hang'])
      const ac = new AbortController()
      const p = H.draw(H.imageOf(f, src), H.imgReq(), ac.signal)
      p.catch(() => undefined)
      await vi.advanceTimersByTimeAsync(ms)
      return { p, ac, state: await H.stateOf(p) }
    }
    it(`前提：${src.provider} 掛住 4 分鐘還在等；按取消，會停`, async () => {
      const { p, ac, state } = await hang(4 * MIN)
      expect(state).toBe('pending')
      ac.abort()
      expect((await H.failure(p)).kind).toBe('cancel')
    })
    it(`${src.provider} 掛住 30 分鐘：應該已經算逾時`, async () => { expect((await hang()).state).toBe('failed') })
  }
})

describe('S6-2 PROMPTS 10.4：ComfyUI 的「最多等 10 分鐘」只算問了幾次，任何一步的連線掛住就沒有上限', () => {
  const STEPS = ['GET /object_info', 'POST /prompt', 'GET /history', 'GET /view'] as const
  const after = async (step: string, reply: H.Reply) => {
    vi.useFakeTimers()
    const s = H.comfyServer(H.comfyRoutes({ [step]: [reply] }))
    const p = H.draw(H.imageOf(s, H.COMFY))
    p.catch(() => undefined)
    await vi.advanceTimersByTimeAsync(30 * MIN)
    return { s, state: await H.stateOf(p) }
  }
  it('前提：每一次都有回、只是一直沒畫完：10 分鐘後算逾時', async () => {
    expect((await after('GET /history', H.json(200, {}))).state).toBe('failed')
  })
  for (const step of STEPS) it(`${step} 掛住 30 分鐘：應該已經算逾時`, async () => { expect((await after(step, 'hang')).state).toBe('failed') })
})

describe('S6-3 PROMPTS 10.5：ComfyUI 掛住時按取消停不下來，後面的圖全部排不到', () => {
  const setup = async (queue: H.Reply) => {
    let stuck = true
    const s = H.fakeFetch((c) => {
      const path = new URL(c.url).pathname
      if (path === '/object_info') return H.json(404, {})
      if (path === '/prompt') return H.json(200, { prompt_id: 'job1' })
      if (path === '/queue') return queue
      if (path === '/view') return H.bin(H.PNG)
      return stuck ? 'hang' : H.comfyDone('job1')
    })
    const q = queueOf(s, H.COMFY)
    const first = q.add()
    await vi.waitFor(() => expect(s.calls.some((c) => c.url.includes('/history'))).toBe(true))
    stuck = false
    vi.useFakeTimers()
    q.game.images.cancel(first)
    const second = q.add('7:p:npc:npc_b')
    // 取消的善後最多 5 秒（使用者的決定 W1）
    await vi.advanceTimersByTimeAsync(6_000)
    vi.useRealTimers()
    return { q, s, second }
  }
  it('前提：取消時 ComfyUI 有回應：下一張接著畫', async () => {
    const { q, second } = await setup(H.json(200, {}))
    await q.settled(second)
    expect(q.job(second)?.status).toBe('done')
  })
  it('取消時 ComfyUI 也不回：下一張應該還是輪得到', async () => {
    const { s } = await setup('hang')
    expect(s.calls.filter((c) => c.url.endsWith('/prompt'))).toHaveLength(2)
  })
})

describe('S6-4、S6-5 PROMPTS 10.5：ComfyUI 自動重試時不管原本那一張，同一張圖畫好幾次', () => {
  const prompts = (s: { paths(): string[] }) => s.paths().filter((x) => x === 'POST /prompt').length
  it('前提：一路順：只送一次', async () => {
    const s = H.comfyServer(H.comfyRoutes())
    const q = queueOf(s, H.COMFY)
    const id = q.add()
    await q.settled(id)
    expect(q.job(id)?.status).toBe('done')
    expect(prompts(s)).toBe(1)
  })
  it('S6-4 查進度時斷線一次：應該再問同一張，不是整張重送', async () => {
    const s = H.comfyServer(H.comfyRoutes({ 'GET /history': [H.DOWN(), H.comfyDone('job1')] }))
    const q = queueOf(s, H.COMFY)
    await q.settled(q.add())
    expect(prompts(s)).toBe(1)
  })
  it('S6-5 等太久：應該停下來告訴玩家，不是再送兩次讓 ComfyUI 排三份', async () => {
    const s = H.comfyServer(H.comfyRoutes({ 'GET /history': [H.json(200, {})] }))
    const q = queueOf(s, H.COMFY, { pollMs: 1, timeoutMs: 3 })
    const id = q.add()
    await q.settled(id)
    expect(q.job(id)?.errorKind).toBe('timeout')
    expect(prompts(s)).toBe(1)
  })
})

describe('不變式 4458、4459（工單 0lv）：連線掛住有上限、收下的工作不重送', () => {
  for (const src of [H.OAI, H.NAI]) it(`不變式 4458：${src.provider} 掛住滿 5 分鐘就失敗，寫得出原因、只送一次、下一張輪得到`, async () => {
    vi.useFakeTimers()
    const f = H.fakeFetch(['hang'])
    const q = queueOf(f, src)
    const first = q.add(), second = q.add('7:p:npc:npc_b')
    await vi.advanceTimersByTimeAsync(5 * MIN - 1000)
    expect(q.job(first)?.status).toBe('render')
    await vi.advanceTimersByTimeAsync(2000)
    expect(q.job(first)).toMatchObject({ status: 'failed', errorKind: 'timeout' })
    expect(q.job(first)?.error).toContain('5 分鐘')
    expect(q.waits).toEqual([])
    await vi.advanceTimersByTimeAsync(5 * MIN + 1000)
    expect(q.job(second)).toMatchObject({ status: 'failed', errorKind: 'timeout' })
    expect(f.calls).toHaveLength(2)
  })
  it('不變式 4459：ComfyUI 拿圖斷線只再拿同一張，一直拿不到也不重送工作', async () => {
    const once = H.comfyServer(H.comfyRoutes({ 'GET /view': [H.DOWN(), H.bin(H.PNG)] }))
    const a = queueOf(once, H.COMFY, { pollMs: 1 })
    const x = a.add()
    await a.settled(x)
    expect(a.job(x)?.status).toBe('done')
    const never = H.comfyServer(H.comfyRoutes({ 'GET /view': [H.DOWN()] }))
    const b = queueOf(never, H.COMFY, { pollMs: 1 })
    const y = b.add()
    await b.settled(y)
    expect(b.job(y)).toMatchObject({ status: 'failed', errorKind: 'bad_request' })
    expect(never.paths().filter((p) => p === 'POST /prompt')).toHaveLength(1)
    expect(never.paths().filter((p) => p === 'GET /view')).toHaveLength(3)
  })
  it('不變式 4459：ComfyUI 一直查不到進度：放棄、不重送工作', async () => {
    const s = H.comfyServer(H.comfyRoutes({ 'GET /history': [H.DOWN()] }))
    const q = queueOf(s, H.COMFY, { pollMs: 1 })
    const id = q.add()
    await q.settled(id)
    expect(q.job(id)).toMatchObject({ status: 'failed', errorKind: 'timeout' })
    expect(s.paths().filter((p) => p === 'POST /prompt')).toHaveLength(1)
    expect(s.paths().filter((p) => p === 'GET /history/job1')).toHaveLength(30)
  })
  it('ComfyUI 等太久放棄時，把自己那一張停掉（下一張不用排在它後面）', async () => {
    const s = H.comfyServer(H.comfyRoutes({ 'GET /history': [H.json(200, {})], 'GET /queue': [H.json(200, { queue_running: [[0, 'job1']], queue_pending: [] })], 'POST /interrupt': [H.json(200, {})] }))
    await H.failure(H.draw(H.imageOf(s, H.COMFY, { pollMs: 1, timeoutMs: 3 })))
    expect(s.paths()).toContain('POST /interrupt')
  })
})

describe('不變式 4460：OpenAI、NovelAI 送出後斷線不自動重送（使用者 2026-12-23）', () => {
  for (const src of [H.OAI, H.NAI]) {
    for (const [name, reply] of [['斷線', H.DOWN()], ['502', H.html(502)], ['504', H.html(504)], ['500', H.json(500, { error: { message: 'x' } })]] as const) it(`${src.name}：${name}：不自動重送，原因寫得出來`, async () => {
      const f = H.fakeFetch([reply])
      const err = await H.failure(H.draw(H.imageOf(f, src)))
      expect(f.calls).toHaveLength(1)
      expect(retryDelay(err, 0)).toBeNull()
      expect(err.message).toMatch(/沒有自動重送.*重試/)
    })
    for (const status of [429, 503]) it(`${src.name}：${status}（服務說太忙）：照舊自動重送`, async () => {
      const err = await H.failure(H.draw(H.imageOf(H.fakeFetch([H.json(status, { error: { message: 'busy' } })]), src)))
      expect(retryDelay(err, 0)).toBeGreaterThan(0)
    })
  }
  it('自己電腦上的 ComfyUI 連不到：照舊自動重送', async () => {
    const err = await H.failure(H.draw(H.imageOf(H.fakeFetch(() => H.DOWN()), H.COMFY)))
    expect(retryDelay(err, 0)).toBeGreaterThan(0)
  })
})

describe('S6-6 PROMPTS 2.13、10.5：圖已經畫好（已經收費）但讀不出來，被當成連線失敗再畫兩次', () => {
  const cdnDown = (c: H.Call): H.Reply => (c.url.includes('cdn.example') ? H.DOWN() : H.json(200, { data: [{ url: 'https://cdn.example/a.png' }] }))
  const CASES: Array<[string, ImageSource, H.Reply[] | ((c: H.Call) => H.Reply)]> = [
    ['b64 壞掉（解不開）', H.OAI, [H.json(200, { data: [{ b64_json: '不是 base64 !!!' }] })]],
    ['圖的網址瀏覽器拿不到（跨網域被擋）', H.OAI, cdnDown],
    ['200 回一頁網頁（網址少了 /v1）', H.OAI, [H.html(200)]],
    ['NovelAI 的壓縮檔內容壞掉', H.NAI, [H.bin(H.zipOf(new Uint8Array([255, 255, 255, 255]), 8))]],
  ]
  it('前提：明白說讀不懂的那一種（不是壓縮檔）只送一次', async () => {
    const f = H.fakeFetch([H.html(200)])
    const q = queueOf(f, H.NAI)
    const id = q.add()
    await q.settled(id)
    expect(q.job(id)).toMatchObject({ status: 'failed', errorKind: 'bad_request' })
    expect(f.calls).toHaveLength(1)
  })
  for (const [name, src, reply] of CASES) {
    it(`${name}：失敗、說清楚原因，不當成連線失敗、不等著重試`, async () => {
      const q = queueOf(H.fakeFetch(reply), src)
      const id = q.add()
      await q.settled(id)
      expect(q.job(id)).toMatchObject({ status: 'failed', errorKind: 'bad_request' })
      expect(q.job(id)?.error).not.toContain('連線失敗')
      expect(q.waits).toEqual([])
    })
    it(`${name}：應該只送一次生圖的請求`, async () => {
      const f = H.fakeFetch(reply)
      const q = queueOf(f, src)
      await q.settled(q.add())
      expect(f.calls.filter((c) => c.method === 'POST')).toHaveLength(1)
    })
  }
  it('b64 前面帶 data:image/png;base64, 的相容服務：這張圖讀得進來', async () => {
    const got = await H.draw(H.imageOf(H.fakeFetch([H.json(200, { data: [{ b64_json: `data:image/png;base64,${H.b64(H.PNG)}` }] })]), H.OAI))
    expect(new Uint8Array(await (got.data as Blob).arrayBuffer())).toEqual(H.PNG)
  })
})

describe('S6-7 PROMPTS 10.4：回來的不是圖也當成功存進圖庫', () => {
  const page = new TextEncoder().encode(H.HTML)
  const ok = (r: Promise<unknown>) => r.then(() => 'ok', () => 'failed')
  const CASES: Array<[string, () => Promise<unknown>]> = [
    ['OpenAI 的圖片網址回一頁網頁', () => H.draw(H.imageOf(H.fakeFetch((c) => (c.url.includes('cdn') ? H.html(200) : H.json(200, { data: [{ url: 'https://cdn.example/a.png' }] }))), H.OAI))],
    ['OpenAI 的 b64 是一頁網頁', () => H.draw(H.imageOf(H.fakeFetch([H.json(200, { data: [{ b64_json: H.b64(new TextEncoder().encode('<html>x</html>')) }] })]), H.OAI))],
    ['ComfyUI 的 /view 回一頁網頁', () => H.draw(H.imageOf(H.comfyServer(H.comfyRoutes({ 'GET /view': [H.html(200)] })), H.COMFY))],
    ['ComfyUI 的 /view 回 0 位元組', () => H.draw(H.imageOf(H.comfyServer(H.comfyRoutes({ 'GET /view': [H.bin(new Uint8Array(0))] })), H.COMFY))],
    ['NovelAI 的壓縮檔裡不是圖', () => H.draw(H.imageOf(H.fakeFetch([H.bin(H.zipOf(page))]), H.NAI))],
  ]
  for (const [name, go] of CASES) {
    it(`${name}：應該算失敗`, async () => {
      expect(await ok(go())).toBe('failed')
      expect((await H.failure(go())).kind).toBe('bad_request')
    })
  }
  it('前提：認得的圖片格式照樣成功（PNG、JPEG、WebP、GIF）', async () => {
    const head = (t: string): number[] => [...t].map((c) => c.charCodeAt(0))
    const files = [H.PNG, new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2]), new Uint8Array([...head('RIFF'), 1, 2, 3, 4, ...head('WEBP'), 1]), new Uint8Array([...head('GIF89a'), 1, 2])]
    for (const bytes of files) await expect(H.draw(H.imageOf(H.fakeFetch([H.json(200, { data: [{ b64_json: H.b64(bytes) }] })]), H.OAI))).resolves.toMatchObject({ bytes: bytes.length })
  })
})

describe('S6-8 PROMPTS 2.13：服務用 200 回錯誤，原話不見了', () => {
  const why = 'Insufficient balance'
  it('前提：狀態碼不是 200 時原話在', async () => {
    expect((await H.failure(H.draw(H.imageOf(H.fakeFetch([H.json(400, { error: { message: why } })]), H.OAI)))).message).toContain(why)
  })
  it('生圖：200 帶 error：應該看得到原話', async () => {
    const e = await H.failure(H.draw(H.imageOf(H.fakeFetch([H.json(200, { error: { message: why } })]), H.OAI)))
    expect([e.message, ...e.details!].join(' ')).toContain(why)
  })
  it('不變式 4464：文字：沒有串流也一樣；沒有代碼的不當成連線問題自動重送', async () => {
    for (const options of [{}, { stream: false }]) {
      const e = await H.failure(H.collect(H.textOf(H.fakeFetch([H.json(200, { error: { message: '這個模型停用了' } })]), { ...H.COMPAT, options })))
      expect(e.kind).toBe('bad_request')
      expect(e.message).toContain('這個模型停用了')
    }
  })
  it('文字：沒有串流的 Gemini 什麼都沒回：不當成寫完的空白正文', async () => {
    const e = await H.failure(H.collect(H.textOf(H.fakeFetch([H.json(200, { error: { message: why } })]), { ...H.GEMINI, options: { stream: false } })))
    expect(e.message).toContain('沒有任何內容')
  })
  it('文字：200 帶 error：應該看得到原話', async () => {
    const e = await H.failure(H.collect(H.textOf(H.fakeFetch([H.json(200, { error: { message: why } })]), H.COMPAT)))
    expect([e.message, ...e.details!].join(' ')).toContain(why)
  })
})

describe('S6-9 PROMPTS 2.13：金鑰貼到全形字或中文，說成連不到服務', () => {
  const bad = { apiKey: '這裡是金鑰' }
  it('前提：請求沒有送出去', async () => {
    const f = H.fakeFetch([H.json(200, {})])
    await H.failure(H.collect(H.textOf(f, { ...H.GPT, ...bad })))
    expect(f.calls).toHaveLength(0)
  })
  for (const src of [H.CLAUDE, H.GPT, H.GEMINI]) it(`文字 ${src.provider}：應該說是金鑰的問題`, async () => { expect((await H.failure(H.collect(H.textOf(H.fakeFetch([H.json(200, {})]), { ...src, ...bad })))).kind).toBe('auth') })
  for (const src of [H.NAI, H.OAI]) it(`生圖 ${src.provider}：應該說是金鑰的問題`, async () => { expect((await H.failure(H.draw(H.imageOf(H.fakeFetch([H.json(200, {})]), { ...src, ...bad })))).kind).toBe('auth') })
})

describe('S6-10 PROMPTS 2.13：串流沒有結束的記號就斷了，半截正文當成寫完', () => {
  const cut = (src: typeof H.GPT, body: string) => H.collect(H.textOf(H.fakeFetch([H.drip([body], 'end')]), src))
  it('前提：Anthropic 同樣的情況說串流中斷', async () => {
    expect((await H.failure(cut(H.CLAUDE, H.claudeStart + H.claudePart('半句')))).kind).toBe('network')
  })
  it('前提：有結束的記號就算寫完（只有 [DONE]、沒給原因的相容服務也算；切在兩段中間的 [DONE] 也認得）', async () => {
    for (const [src, body] of [[H.GPT, H.chatPart('半句', 'stop')], [H.COMPAT, H.chatPart('半句') + H.chatEnd], [H.GEMINI, H.gemPart('半句', 'STOP')]] as const) expect(H.doneOf(await cut(src, body))?.stop).toBe('end')
    const split = H.chatPart('半句') + H.chatEnd
    const at = split.indexOf('[DONE]') + 2
    expect(H.doneOf(await H.collect(H.textOf(H.fakeFetch([H.drip([split.slice(0, at), split.slice(at)], 'end')]), H.COMPAT)))?.stop).toBe('end')
  })
  for (const src of [H.GPT, H.COMPAT]) it(`${src.provider}：沒有 finish_reason 也沒有 [DONE]：應該算串流中斷`, async () => { await expect(cut(src, H.chatPart('半句'))).rejects.toMatchObject({ kind: 'network' }) })
  it('gemini：沒有 finishReason：應該算串流中斷', async () => { await expect(cut(H.GEMINI, H.gemPart('半句'))).rejects.toMatchObject({ kind: 'network' }) })
})

describe('S6-11 PROMPTS 2.13：串流中途服務送來錯誤（限流、額度不足），說成連不到這個服務', () => {
  const mid = (error: H.Rec) => H.failure(H.collect(H.textOf(H.fakeFetch([H.sse(H.chatPart('半句') + H.chatRaw({ error }))]), H.COMPAT)))
  it('前提：原話在細節', async () => {
    const e = await mid({ message: 'Rate limit exceeded: free-models-per-min', code: 429 })
    expect(e.details!.join('')).toContain('Rate limit exceeded')
  })
  it('code 429：應該算限流', async () => { expect((await mid({ message: 'Rate limit exceeded', code: 429 })).kind).toBe('rate_limit') })
  it('額度不足：不應該說連不到服務', async () => { expect((await mid({ message: 'Insufficient credits', code: 402 })).message).not.toContain('連不到') })
})

describe('S6-12 PROMPTS 2.13：網址少了 /v1，服務回首頁，只說串流中斷', () => {
  const go = () => H.failure(H.collect(H.textOf(H.fakeFetch([H.html(200)]), { ...H.COMPAT, baseUrl: 'https://api.example.com' })))
  it('前提：還是連線類', async () => { expect(await go()).toMatchObject({ kind: 'network' }) })
  it('應該提到網址', async () => { expect((await go()).message).toContain('網址') })
})

describe('S6-13 AUDIO 4：手機、平板第一下點不開聲音，之後怎麼點都沒有', () => {
  // 瀏覽器的規定（真的 Chromium 實測過，見報告）：觸控的 pointerdown 與 Esc 不算「使用者互動」，這時 resume 會一直等；觸控要到 pointerup／click 才算。
  const open = async () => {
    vi.resetModules()
    resetAudio()
    const on = new Map<string, Array<{ fn: () => void; once: boolean }>>()
    const listen = (name: string, fn: () => void, o?: { once?: boolean }): void => { on.set(name, [...(on.get(name) ?? []), { fn, once: o?.once === true }]) }
    const fire = (name: string): void => { const l = on.get(name) ?? []; on.set(name, l.filter((x) => !x.once)); for (const x of l) x.fn() }
    const kept = new Map<string, string>()
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v) }, removeItem: (k: string) => { kept.delete(k) } }
    vi.stubGlobal('localStorage', storage)
    vi.stubGlobal('window', { AudioContext: FakeAudioContext, addEventListener: listen, setTimeout, localStorage: storage })
    vi.stubGlobal('document', { addEventListener: listen, visibilityState: 'visible' })
    vi.stubGlobal('fetch', async () => new Response('x', { status: 404 }))
    vi.doMock('../../src/router', () => ({ router: { currentRoute: { value: { path: '/' } } } })) // 路由要整套瀏覽器，這裡只要目前的路徑
    const { createPinia, setActivePinia } = await import('pinia')
    setActivePinia(createPinia())
    const { useAudio } = await import('../../src/stores/audio')
    useAudio()
    /** 一次點按：touch 時 pointerdown 那一刻還不准出聲，放開才准 */
    const tap = async (touch: boolean): Promise<void> => {
      FakeAudioContext.allowed = !touch
      fire('pointerdown'); await Promise.resolve()
      FakeAudioContext.allowed = true
      for (const e of ['pointerup', 'touchend', 'click']) fire(e)
      await Promise.resolve()
    }
    return { tap, press: fire, state: () => FakeAudioContext.made[0]?.state }
  }
  it('前提：滑鼠按一下就開', async () => { const t = await open(); await t.tap(false); expect(t.state()).toBe('running') })
  it('觸控點三下：應該開了', async () => { const t = await open(); for (let i = 0; i < 3; i++) await t.tap(true); expect(t.state()).toBe('running') })
  it('不變式 4477：解鎖沒有成功，下一次互動再試', async () => {
    const t = await open()
    FakeAudioContext.allowed = false
    t.press('keydown')
    await Promise.resolve()
    expect(t.state()).toBe('suspended')
    FakeAudioContext.allowed = true
    t.press('pointerdown')
    await Promise.resolve()
    expect(t.state()).toBe('running')
  })
})

describe('S6-14、S6-15 AUDIO 4：音樂還在載入時', () => {
  function slow() {
    const manifest: AudioManifest = (() => { const k = createKernel(); k.content.load('audio_asset', [{ id: 'bgm_day', src: 'day.ogg' }, { id: 'bgm_night', src: 'night.ogg' }, { id: 'sfx_hit', src: 'hit.ogg' }]); return audioManifest(k) })()
    const waiting = new Map<string, (c: AudioClip) => void>()
    const played: Array<{ channel: string; gain: number }> = []
    const set: number[] = []
    const voice = () => ({ stop: () => undefined, done: false })
    const backend: AudioBackend = {
      unlock: async () => undefined, load: (url) => new Promise((r) => { waiting.set(url, r) }), play: (_c, o) => { played.push({ channel: o.channel, gain: o.gain }); return voice() }, synth: voice,
      setGain: (_v, g) => { set.push(g) }, suspend: () => undefined, resume: () => undefined, release: () => undefined,
    }
    const vol = { master: 1, bgm: 1, sfx: 1, ui: 1, amb: 1 }
    const p = createAudioPlayer({ backend, manifest, resolve: (_s, a) => a?.src ?? [], settings: { volumes: vol, muted: false }, now: () => 0 })
    const settle = async (): Promise<void> => { for (let i = 0; i < 20; i++) await Promise.resolve() }
    return { p, vol, played, set, waiting, settle, arrive: async (url: string) => { waiting.get(url)!({ bytes: 1 }); await settle() } }
  }
  /** 玩家最後聽到的音量：放的時候的，或放了之後又調的 */
  const heard = (t: ReturnType<typeof slow>): number => t.set.at(-1) ?? t.played.at(-1)!.gain
  it('前提：載完之後才按靜音：音樂變 0', async () => {
    const t = slow()
    await t.p.unlock(); void t.p.music({ bgm: ['bgm_day'], amb: [], fade_ms: 100 }); await t.settle()
    await t.arrive('day.ogg')
    t.p.setSettings({ volumes: t.vol, muted: true })
    expect(heard(t)).toBe(0)
  })
  it('S6-14 載入途中按全部靜音：載完不應該照原本的音量放出來', async () => {
    const t = slow()
    await t.p.unlock(); void t.p.music({ bgm: ['bgm_day'], amb: [], fade_ms: 100 }); await t.settle()
    t.p.setSettings({ volumes: t.vol, muted: true })
    await t.arrive('day.ogg')
    expect(heard(t)).toBe(0)
  })
  it('前提：第一首載完，換第二首放得出來', async () => {
    const t = slow()
    await t.p.unlock(); void t.p.music({ bgm: ['bgm_day'], amb: [], fade_ms: 100 }); await t.settle()
    await t.arrive('day.ogg')
    void t.p.music({ bgm: ['bgm_night'], amb: [], fade_ms: 100 }); await t.settle()
    await t.arrive('night.ogg')
    expect(t.p.playing().bgm).toBe('bgm_night')
  })
  it('S6-15 第一首的網址一直不回：換到別的地方，新的音樂應該放得出來', async () => {
    vi.useFakeTimers()
    const t = slow()
    await t.p.unlock(); void t.p.music({ bgm: ['bgm_day'], amb: [], fade_ms: 100 }); await t.settle()
    await vi.advanceTimersByTimeAsync(30 * MIN)
    void t.p.music({ bgm: ['bgm_night'], amb: [], fade_ms: 100 }); await t.settle()
    expect(t.waiting.has('night.ogg')).toBe(true)
  })
})

describe('S6-16 AUDIO 4（Q42）：換音檔時空間滿了，畫面以為換好了', () => {
  const put = async () => {
    const idb = fakeIdb()
    const o = idbOverrides(idb.factory)
    await o.list()
    idb.state.commitFails = 1
    const r = await o.put('sfx_hit', { name: 'a.ogg', type: 'audio/ogg', data: new Blob(['x']) }).then(() => 'ok', () => 'failed')
    await new Promise((x) => setTimeout(x, 5))
    return { r, rows: await o.list() }
  }
  it('前提：這種時候檔案其實沒有存進去', async () => { expect((await put()).rows).toEqual([]) })
  it('應該丟錯，畫面才會說存不下', async () => { expect((await put()).r).toBe('failed') })
})

describe('S6-17 PROMPTS 10.9、AUDIO 4：瀏覽器把資料庫的連線關掉之後，要重新整理才恢復', () => {
  const after = async (use: (f: IDBFactory) => { list(): Promise<unknown> }) => {
    const idb = fakeIdb()
    const s = use(idb.factory)
    await s.list()
    idb.state.conn!.closed = true
    await s.list().catch(() => undefined)
    return s.list().then(() => 'ok', () => 'failed')
  }
  const images = (f: IDBFactory) => { const b = idbImageBackend(f); return { list: () => b.allMeta() } }
  it('前提：換一個新的（等於重新整理）就讀得到', async () => {
    const idb = fakeIdb()
    await images(idb.factory).list()
    idb.state.conn!.closed = true
    expect(await images(idb.factory).list()).toEqual([])
  })
  it('圖庫：第二次應該重新打開', async () => { expect(await after(images)).toBe('ok') })
  it('玩家換的聲音：第二次應該重新打開', async () => { expect(await after(idbOverrides)).toBe('ok') })
})

describe('S6-18 fx-plan：特效的快慢照螢幕的更新率走', () => {
  /** 一秒的粒子在每秒 hz 格的螢幕上跑了多久 */
  const seconds = (hz: number): number => {
    const s = fakeScreen()
    createDomStage(s.doc).particle({ x: 0, y: 0, col: 'red', life: 1 })
    return s.run(10_000, hz) / hz
  }
  it('前提：60 Hz 的螢幕上一秒的特效跑一秒', () => { expect(seconds(60)).toBeCloseTo(1, 1) })
  it('144 Hz 的螢幕上也應該跑一秒左右', () => { expect(seconds(144)).toBeGreaterThan(0.8) })
})

describe('S6-19 PROMPTS 11.2：讀清單沒有逾時，按鈕一直轉', () => {
  const after = async (go: () => Promise<unknown>) => { vi.useFakeTimers(); const p = go(); p.catch(() => undefined); await vi.advanceTimersByTimeAsync(30 * MIN); return H.stateOf(p) }
  it('前提：服務有回就讀得完', async () => { expect(await after(() => loadComfyInfo({}, { fetch: H.fakeFetch([H.json(200, {})]).fetch, pageProtocol: 'https:' }))).toBe('ok') })
  it('ComfyUI 的「讀取清單」掛住 30 分鐘：應該已經停了', async () => { expect(await after(() => loadComfyInfo({}, { fetch: H.fakeFetch(['hang']).fetch, pageProtocol: 'https:' }))).toBe('failed') })
  it('Gemini 的「列出模型」掛住 30 分鐘：應該已經停了', async () => { expect(await after(() => H.textOf(H.fakeFetch(['hang']), H.GEMINI).listModels!({}))).toBe('failed') })
})

describe('S6-20 PROMPTS 10.5：送出的那一刻取消，ComfyUI 照樣把圖畫完', () => {
  const go = async (hangPrompt: boolean) => {
    const ac = new AbortController()
    const s = H.comfyServer(H.comfyRoutes({ ...(hangPrompt ? { 'POST /prompt': ['hang' as const] } : { 'GET /history': [H.json(200, {})] }), 'GET /queue': [H.json(200, { queue_running: [], queue_pending: [] })] }))
    const p = H.draw(H.imageOf(s, H.COMFY), H.imgReq(), ac.signal)
    await vi.waitFor(() => expect(s.paths()).toContain(hangPrompt ? 'POST /prompt' : 'GET /history/job1'))
    await new Promise((r) => setTimeout(r, 5))
    ac.abort()
    await H.failure(p)
    return s.paths()
  }
  it('前提：送出之後取消：會去看佇列', async () => { expect(await go(false)).toContain('GET /queue') })
  it('請求已經出去、還沒收到編號就取消：也應該去看佇列有沒有自己的', async () => { expect(await go(true)).toContain('GET /queue') })
})

describe('S6-21 PROMPTS 2.13：內容太長被說成金鑰的用量到上限', () => {
  const say = async (message: string, code = 'context_length_exceeded') => (await H.failure(H.collect(H.textOf(H.fakeFetch([H.json(400, { error: { message, code } })]), H.COMPAT)))).message
  it('前提：真的是額度的句子照樣說用量到上限', async () => { expect(await say('You have exceeded your monthly spending limit', 'x')).toContain('用量到上限') })
  it('前提：常見的那一句沒有誤判', async () => { expect(await say("This model's maximum context length is 8192 tokens")).not.toContain('用量到上限') })
  it('「輸入超過長度上限」：不應該說是金鑰的用量', async () => { expect(await say('输入内容超过模型的长度上限')).not.toContain('用量到上限') })
  it('exceeds … the limit：不應該說是金鑰的用量', async () => { expect(await say('Your request exceeded model token limit: 8192')).not.toContain('用量到上限') })
})
