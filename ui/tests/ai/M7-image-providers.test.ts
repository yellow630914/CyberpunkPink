// 驗收測試（pending）：M7-image-providers（dev/work/M7-plan.md 第 36 張；cpp-ui）。NovelAI 與 OpenAI 圖片兩家生圖服務、能力表、錯誤的分類、
// 存圖（上限與修剪）、佇列快照與生圖設定的存取。ComfyUI 是第 39 張（M7-image-comfy），做的人自己寫測試，這裡不寫。
// 規格：PROMPTS 10.2～10.9；DATA 第 16 節；dev/work/M7-image-core.md（引擎那一半的型別）；dev/adr/0024 D6、D11 與文末「實作補記：M7-image-core」。
// 引擎的介面：engine/src/shell/image/types.ts（ImageProvider、ImageCaps、ImageRequest、ImageResult、ImageStore、ImageVersionMeta）、
//   settings.ts（sanitizeImageSettings、sanitizeImageSources、normalizeCaps）、queue.ts（快照）、images.ts（Game.images）。
// 寫的人：cpp-architect（M7-image-core 第 9 項）。開工時搬到 ui/tests/ai/M7-image-providers.test.ts，必須全部通過。
// 跑法（搬之前）：在 ui/ 跑 npx vitest run --config vitest.pending.config.ts M7-image-providers
// 現在是紅的：../../src/ai/image 還不存在。
//
// 這個檔案要求 ui/src/ai/image（新）匯出：
//   makeImageProviders(deps: { fetch?: typeof fetch; pageProtocol?: string }): Partial<Record<ImageProviderId, ImageProviderFactory>>（novelai、openai_image；comfyui 由第 39 張加）
//   IMAGE_PROVIDERS（= makeImageProviders()，stores/engine.ts 傳進 GameOptions.imageProviders）
//   NOVELAI_CAPS、OPENAI_IMAGE_CAPS（能力表；照 PROMPTS 10.4 的表）
//   createImageStore(backend)、memoryImageBackend()、idbImageBackend(indexedDB, name?)：ImageStore 的實作（後端可換：瀏覽器用 IndexedDB，測試用記憶體）
//   IMAGE_QUEUE_KEY、saveImageQueue(storage, snap)、loadImageQueue(storage)
//   IMAGE_SOURCES_KEY、saveImageSources(storage, sources)、loadImageSources(storage)；IMAGE_SETTINGS_KEY、saveImageSettings(storage, s)、loadImageSettings(storage)
// 讀法（照這幾條寫的測試）：
// - NovelAI 的回應是 ZIP（裡面一張 PNG；不壓縮或 deflate 都要讀得懂）；也可能直接回 PNG。這裡給不壓縮的 ZIP。
// - render 的 load(ref) 讀底圖與遮罩：回 { data: Blob }。送 NovelAI 的 image、mask 是 base64（不含 data: 前綴）。
// - OpenAI 圖片用 /images/generations（JSON）與 /images/edits（multipart）；不送負面提示詞與種子（能力表說不支援，引擎已經拿掉）。
//   照 ADR 0024 D11 用已經有的 `openai` SDK 也可以：把注入的 fetch 傳給 SDK 的 `fetch` 選項；SDK 的 maxRetries 要設 0（重試由引擎的佇列做，
//   這裡每一種錯誤都只准打一次）。
// - 錯誤照 ui/src/ai/providers/errors.ts 的同一張表分類（401/402/403 auth、429 rate_limit 帶 retryAfterMs、408 timeout、其他 4xx bad_request、5xx overloaded、連不到 network、中斷 cancel）。
// 沒寫成測試的（做的人用掛載元件的測試自己補）：設定頁的「生圖來源」與一般／成人路由的選單、stores/engine.ts 的注入、IndexedDB 後端本身（node 沒有 indexedDB；
// 要測就加 fake-indexeddb 當 devDependency）。

import { describe, expect, it } from 'vitest'
import type { ImageProvider, ImageRequest, ImageSource, ImageVersionMeta } from '@engine/src'
import { AiError, DEFAULT_IMAGE_SETTINGS, Game, IMAGE_PROVIDER_IDS, fakeImageFactory, normalizeCaps, sanitizeImageSettings, sanitizeImageSources } from '@engine/src'
import {
  IMAGE_PROVIDERS, IMAGE_QUEUE_KEY, IMAGE_SETTINGS_KEY, IMAGE_SOURCES_KEY, NOVELAI_CAPS, OPENAI_IMAGE_CAPS, createImageStore, idbImageBackend, loadImageQueue,
  loadImageSettings, loadImageSources, makeImageProviders, memoryImageBackend, saveImageQueue, saveImageSettings, saveImageSources,
} from '../../src/ai/image'

type Rec = Record<string, any>

// ---- 假的 fetch ----

interface Call { url: string; method: string; body: Rec; form: FormData | null; headers: Headers }
type Reply = (() => Response) | Error
function fakeFetch(...replies: Reply[]): { fetch: typeof fetch; calls: Call[] } {
  const calls: Call[] = []
  let i = 0
  const f = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const body = typeof init?.body === 'string' && init.body ? JSON.parse(init.body) : {}
    const form = init?.body instanceof FormData ? init.body : null
    const headers = new Headers()
    if (init?.headers instanceof Headers) init.headers.forEach((v, k) => headers.set(k, v))
    else for (const [k, v] of Object.entries((init?.headers ?? {}) as Record<string, unknown>)) if (v !== undefined && v !== null) headers.set(k, String(v))
    calls.push({ url, method: init?.method ?? 'GET', body, form, headers })
    if (init?.signal?.aborted) throw new DOMException('This operation was aborted', 'AbortError')
    const r = replies[Math.min(i++, replies.length - 1)]!
    if (r instanceof Error) throw r
    return r()
  }
  return { fetch: f as typeof fetch, calls }
}
const json = (status: number, body: unknown, headers: Record<string, string> = {}) => () =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } })
const bytes = (status: number, data: Uint8Array, type: string) => () => new Response(data as BodyInit, { status, headers: { 'content-type': type } })

// ---- 一張假的 PNG 與不壓縮的 ZIP ----

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6, 7, 8])
const PNG_B64 = btoa(String.fromCharCode(...PNG))

function crc32(b: Uint8Array): number {
  let crc = 0xffffffff
  for (const x of b) {
    crc ^= x
    for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
  }
  return (crc ^ 0xffffffff) >>> 0
}
function storedZip(name: string, data: Uint8Array): Uint8Array {
  const n = new TextEncoder().encode(name)
  const crc = crc32(data)
  const local = new Uint8Array(30 + n.length + data.length)
  const lv = new DataView(local.buffer)
  lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true); lv.setUint16(26, n.length, true)
  local.set(n, 30); local.set(data, 30 + n.length)
  const central = new Uint8Array(46 + n.length)
  const cv = new DataView(central.buffer)
  cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true); cv.setUint16(28, n.length, true)
  central.set(n, 46)
  const end = new Uint8Array(22)
  const ev = new DataView(end.buffer)
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, 1, true); ev.setUint16(10, 1, true); ev.setUint32(12, central.length, true); ev.setUint32(16, local.length, true)
  const out = new Uint8Array(local.length + central.length + end.length)
  out.set(local, 0); out.set(central, local.length); out.set(end, local.length + central.length)
  return out
}

const NAI: ImageSource = { name: 'nai', provider: 'novelai', apiKey: 'nai-secret-key', model: 'nai-diffusion-4-5-full' }
const OAI: ImageSource = { name: 'oai', provider: 'openai_image', apiKey: 'oa-secret-key', model: 'gpt-image-1' }
const signal = () => new AbortController().signal
const load = async () => ({ data: new Blob([PNG], { type: 'image/png' }), mime: 'image/png' })
const req = (o: Partial<ImageRequest> = {}): ImageRequest => ({ positive: 'p', params: { w: 832, h: 1216 }, adult: false, ...o })
const provider = (fetchImpl: typeof fetch, s: ImageSource): ImageProvider => makeImageProviders({ fetch: fetchImpl, pageProtocol: 'https:' })[s.provider]!(s)

describe('能力表（PROMPTS 10.4）', () => {
  it('NovelAI：負面、種子、步數、scale、取樣器；固定尺寸；圖生圖與局部重繪；一張多人分開描述；收成人；一次一張；產生標籤', () => {
    expect(NOVELAI_CAPS).toMatchObject({ negative: true, seed: true, img2img: true, inpaint: true, references: 0, multiChar: true, adult: true, promptMode: 'tags', maxConcurrent: 1 })
    expect(NOVELAI_CAPS.steps).toBeDefined()
    expect(NOVELAI_CAPS.cfg).toBeDefined()
    expect(NOVELAI_CAPS.samplers?.length).toBeGreaterThan(0)
    expect('fixed' in NOVELAI_CAPS.sizes && NOVELAI_CAPS.sizes.fixed.length).toBeGreaterThan(0)
  })

  it('OpenAI 圖片：沒有負面、種子、步數、cfg、取樣器；固定三種尺寸；參考圖最多 4 張；不收成人；一次兩張；產生英文句子', () => {
    expect(OPENAI_IMAGE_CAPS).toMatchObject({ negative: false, seed: false, references: 4, multiChar: false, adult: false, promptMode: 'sentence', maxConcurrent: 2, img2img: true })
    expect(OPENAI_IMAGE_CAPS.steps).toBeUndefined()
    expect(OPENAI_IMAGE_CAPS.cfg).toBeUndefined()
    expect(OPENAI_IMAGE_CAPS.samplers ?? []).toEqual([])
    expect('fixed' in OPENAI_IMAGE_CAPS.sizes && OPENAI_IMAGE_CAPS.sizes.fixed).toHaveLength(3)
    expect('fixed' in OPENAI_IMAGE_CAPS.sizes && OPENAI_IMAGE_CAPS.sizes.fixed).toContainEqual({ w: 1024, h: 1024 })
  })

  it('能力表是整理好的（normalizeCaps 不改它）；服務的 caps 就是這兩張表；工廠只有引擎認得的 id', () => {
    expect(normalizeCaps(NOVELAI_CAPS)).toEqual(NOVELAI_CAPS)
    expect(normalizeCaps(OPENAI_IMAGE_CAPS)).toEqual(OPENAI_IMAGE_CAPS)
    const f = fakeFetch(json(200, {}))
    expect(provider(f.fetch, NAI).caps).toEqual(NOVELAI_CAPS)
    expect(provider(f.fetch, OAI).caps).toEqual(OPENAI_IMAGE_CAPS)
    for (const id of Object.keys(IMAGE_PROVIDERS)) expect(IMAGE_PROVIDER_IDS).toContain(id)
    expect(Object.keys(IMAGE_PROVIDERS)).toEqual(expect.arrayContaining(['novelai', 'openai_image']))
  })
})

describe('NovelAI 的請求形狀', () => {
  it('生成：/ai/generate-image、Bearer 金鑰、input 與 parameters（尺寸、種子、步數、scale、取樣器、負面）、V4 的分人物描述與中心點；讀得懂回來的 ZIP', async () => {
    const f = fakeFetch(bytes(200, storedZip('image_0.png', PNG), 'application/zip'))
    const out = await provider(f.fetch, NAI).render(req({
      positive: 'style, scene', negative: 'lowres', params: { w: 832, h: 1216, seed: 5, steps: 28, cfg: 5, sampler: 'k_euler_ancestral' },
      chars: [{ prompt: 'girl, pink hair', center: { x: 0.3, y: 0.5 } }], adult: true,
    }), { signal: signal(), load })
    expect(f.calls).toHaveLength(1)
    const c = f.calls[0]!
    expect(c.url).toBe('https://image.novelai.net/ai/generate-image')
    expect(c.method).toBe('POST')
    expect(c.headers.get('authorization')).toBe('Bearer nai-secret-key')
    expect(c.body).toMatchObject({ input: 'style, scene', model: 'nai-diffusion-4-5-full', action: 'generate' })
    expect(c.body.parameters).toMatchObject({ width: 832, height: 1216, seed: 5, steps: 28, scale: 5, sampler: 'k_euler_ancestral', n_samples: 1, negative_prompt: 'lowres' })
    expect(c.body.parameters.v4_prompt).toMatchObject({ caption: { base_caption: 'style, scene', char_captions: [{ char_caption: 'girl, pink hair', centers: [{ x: 0.3, y: 0.5 }] }] }, use_coords: true })
    expect(c.body.parameters.v4_negative_prompt).toMatchObject({ caption: { base_caption: 'lowres' } })
    expect(out).toMatchObject({ w: 832, h: 1216, seed: 5, mime: 'image/png', bytes: PNG.length })
    expect(out.data).toBeInstanceOf(Blob)
    expect(new Uint8Array(await (out.data as Blob).arrayBuffer())).toEqual(PNG)
  })

  it('直接回 PNG 的代理也收', async () => {
    const f = fakeFetch(bytes(200, PNG, 'image/png'))
    const out = await provider(f.fetch, NAI).render(req(), { signal: signal(), load })
    expect(out).toMatchObject({ mime: 'image/png', bytes: PNG.length })
  })

  it('圖生圖：action img2img，image 是底圖的 base64，帶 strength', async () => {
    const f = fakeFetch(bytes(200, storedZip('image_0.png', PNG), 'application/zip'))
    await provider(f.fetch, NAI).render(req({ init: { key: '7:p:player:pc~1000' }, params: { w: 832, h: 1216, strength: 0.6 } }), { signal: signal(), load })
    const c = f.calls[0]!
    expect(c.body.action).toBe('img2img')
    expect(c.body.parameters.image).toBe(PNG_B64)
    expect(c.body.parameters.strength).toBe(0.6)
  })

  it('局部重繪：action infill，帶遮罩的 base64', async () => {
    const f = fakeFetch(bytes(200, storedZip('image_0.png', PNG), 'application/zip'))
    await provider(f.fetch, NAI).render(req({ init: { key: 'a~1' }, mask: { key: '7:x:1' }, params: { w: 832, h: 1216, strength: 0.7 } }), { signal: signal(), load })
    const c = f.calls[0]!
    expect(c.body.action).toBe('infill')
    expect(c.body.parameters.image).toBe(PNG_B64)
    expect(c.body.parameters.mask).toBe(PNG_B64)
  })
})

describe('OpenAI 圖片的請求形狀', () => {
  it('生成：/images/generations，送 model、prompt、size（寬x高）；不送負面與種子；讀 b64_json', async () => {
    const f = fakeFetch(json(200, { data: [{ b64_json: PNG_B64 }] }))
    const out = await provider(f.fetch, OAI).render(req({ positive: 'A neon street at night.', params: { w: 1024, h: 1536 } }), { signal: signal(), load })
    const c = f.calls[0]!
    expect(c.url).toBe('https://api.openai.com/v1/images/generations')
    expect(c.headers.get('authorization')).toBe('Bearer oa-secret-key')
    expect(c.body).toMatchObject({ model: 'gpt-image-1', prompt: 'A neon street at night.', size: '1024x1536' })
    expect(c.body.negative_prompt).toBeUndefined()
    expect(c.body.seed).toBeUndefined()
    expect(out).toMatchObject({ w: 1024, h: 1536, mime: 'image/png', bytes: PNG.length })
  })

  it('有底圖（圖生圖、參考圖）：/images/edits，multipart', async () => {
    const f = fakeFetch(json(200, { data: [{ b64_json: PNG_B64 }] }))
    await provider(f.fetch, OAI).render(req({ init: { key: 'a~1' }, refs: [{ key: 'b~2' }], params: { w: 1024, h: 1024, strength: 0.5 } }), { signal: signal(), load })
    const c = f.calls[0]!
    expect(c.url).toBe('https://api.openai.com/v1/images/edits')
    expect(c.form).not.toBeNull()
    expect(c.form!.get('prompt')).toBe('p')
    expect(c.form!.getAll('image[]').length + c.form!.getAll('image').length).toBeGreaterThanOrEqual(2)
  })
})

describe('錯誤的分類（和文字的服務商同一張表）', () => {
  const cases: Array<[string, Reply, string, number?]> = [
    ['401', json(401, { error: { message: 'bad key' } }), 'auth'],
    ['403', json(403, { error: { message: 'forbidden' } }), 'auth'],
    ['429 帶 retry-after', json(429, { error: { message: 'slow down' } }, { 'retry-after': '7' }), 'rate_limit', 7000],
    ['400', json(400, { error: { message: 'bad size' } }), 'bad_request'],
    ['503', json(503, { error: { message: 'busy' } }), 'overloaded'],
    ['連不到', new TypeError('Failed to fetch'), 'network'],
  ]
  for (const [name, reply, kind, retry] of cases) {
    for (const s of [NAI, OAI]) {
      it(`${s.provider}：${name} → ${kind}`, async () => {
        const f = fakeFetch(reply)
        const err = await provider(f.fetch, s).render(req({ params: { w: 1024, h: 1024 } }), { signal: signal(), load }).catch((e) => e)
        expect(err).toBeInstanceOf(AiError)
        expect(err.kind).toBe(kind)
        expect(f.calls).toHaveLength(1) // 服務自己不重試（重試由引擎的佇列做）
        if (retry !== undefined) expect(err.retryAfterMs).toBe(retry)
        // 金鑰不出現在錯誤裡
        expect(`${err.message} ${err.details.join(' ')}`).not.toContain(s.apiKey!)
      })
    }
  }

  it('中斷：cancel', async () => {
    const ac = new AbortController()
    ac.abort()
    const f = fakeFetch(json(200, {}))
    const err = await provider(f.fetch, NAI).render(req(), { signal: ac.signal, load }).catch((e) => e)
    expect(err).toBeInstanceOf(AiError)
    expect(err.kind).toBe('cancel')
  })
})

describe('存圖（ImageStore 的實作；上限與修剪由引擎算）', () => {
  const meta = (key: string, t: number, current = false, bytesN = 10): ImageVersionMeta => ({
    key, version: `${key}~${t}`, subject: 's', current, from: 'generate', source: 'nai', positive: '', params: { w: 1, h: 1 }, adult: false, rating: 'general', time: t, bytes: bytesN, w: 1, h: 1, mime: 'image/png',
  })

  it('put、get、list（照時間排）、remove；圖原樣拿回來', async () => {
    const store = createImageStore(memoryImageBackend())
    const blob = new Blob([PNG], { type: 'image/png' })
    await store.put('k~2', blob, meta('k', 2))
    await store.put('k~1', blob, meta('k', 1, true))
    await store.put('other~3', blob, meta('other', 3))
    expect((await store.list('k~')).map((m) => m.version)).toEqual(['k~1', 'k~2'])
    expect((await store.list('')).map((m) => m.version)).toEqual(['k~1', 'k~2', 'other~3'])
    const got = await store.get('k~1')
    expect(got!.meta).toEqual(meta('k', 1, true))
    expect(new Uint8Array(await (got!.data as Blob).arrayBuffer())).toEqual(PNG)
    await store.remove('k~1')
    expect(await store.get('k~1')).toBeNull()
    expect(typeof idbImageBackend).toBe('function')
  })

  it('接在 Game 上：總量超過上限時從最舊、不是目前的開始刪；刪完還超過就 storageOver', async () => {
    const MB = 1024 * 1024
    const store = createImageStore(memoryImageBackend())
    const game = new Game({ imageProviders: { fake: fakeImageFactory() }, imageSources: { main: { name: 'main', provider: 'fake' } }, imageStore: store, imageSettings: { storageMB: 50 } })
    game.newGame({ seed: 7 })
    const up = (key: string, bytesN: number) => game.images.upload(key, new Blob([PNG]), { w: 1, h: 1, mime: 'image/png', bytes: bytesN })
    await up('7:p:player:pc', 30 * MB)
    await up('7:p:player:pc', 10 * MB)
    await up('7:p:player:pc', 15 * MB) // 55 MB：刪最舊的、不是目前的那一版（10 MB）
    let left = await store.list('')
    expect(left.map((m) => m.bytes)).toEqual([30 * MB, 15 * MB])
    expect(left[0]!.current).toBe(true)
    expect(game.images.storageOver).toBe(false)
    await up('7:p:npc:npc_b', 30 * MB) // 75 MB：能刪的只有 15 MB 的那一版，刪完 60 MB 還超過
    left = await store.list('')
    expect(left.map((m) => m.bytes)).toEqual([30 * MB, 30 * MB])
    expect(left.every((m) => m.current)).toBe(true)
    expect(game.images.storageOver).toBe(true)
  })
})

describe('佇列快照與生圖設定的存取（瀏覽器的 storage；不含金鑰、不含圖）', () => {
  const storage = () => {
    const m = new Map<string, string>()
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }
  }

  it('佇列快照：存進 IMAGE_QUEUE_KEY（不含金鑰）；讀回來交給 Game.images.restore：沒做完的全部暫停、不自動續跑', async () => {
    const s = storage()
    const factory = fakeImageFactory({ script: [{ hang: true }] })
    const opts = { imageProviders: { fake: factory }, imageSources: { main: { name: 'main', provider: 'fake' as const, apiKey: 'image-secret' } } }
    const game = new Game(opts)
    game.newGame({ seed: 7 })
    game.images.studio('7:p:player:pc', { positive: 'x', params: { w: 832, h: 1216 }, adult: false }) // 服務不回：一直在生成中
    saveImageQueue(s, game.images.snapshot())
    const raw = s.m.get(IMAGE_QUEUE_KEY)!
    expect(raw).toBeTruthy()
    expect(raw).not.toContain('image-secret')
    const again = new Game({ ...opts, imageProviders: { fake: fakeImageFactory() } })
    again.newGame({ seed: 7 })
    expect(again.images.restore(loadImageQueue(s))).toEqual({ dropped: 0, paused: 1 })
    expect(again.images.jobs().map((j) => j.status)).toEqual(['paused'])
    s.m.set(IMAGE_QUEUE_KEY, '{壞掉的')
    expect(loadImageQueue(s)).toBeNull()
    expect(loadImageQueue(storage())).toBeNull()
  })

  it('生圖來源：和文字的來源分開存；讀回來照 sanitizeImageSources', () => {
    const s = storage()
    const sources = { nai: NAI, oai: OAI, bad: { name: 'bad', provider: 'nope' } }
    saveImageSources(s, sources as never)
    expect(IMAGE_SOURCES_KEY).not.toBe('cpp.ai.sources')
    expect(loadImageSources(s)).toEqual(sanitizeImageSources(sources))
    expect(loadImageSources(storage())).toEqual({})
  })

  it('生圖設定：讀回來照 sanitizeImageSettings；壞掉的回預設', () => {
    const s = storage()
    const raw = { route: { general: 'oai', adult: 'nai' }, auto: { portrait: true, scenes: 'adult', count: 'length' }, review: true, maxVersions: 5, concurrency: 1, storageMB: 800 }
    saveImageSettings(s, sanitizeImageSettings(raw))
    expect(loadImageSettings(s)).toEqual(sanitizeImageSettings(raw))
    s.m.set(IMAGE_SETTINGS_KEY, 'not json')
    expect(loadImageSettings(s)).toEqual(DEFAULT_IMAGE_SETTINGS)
  })
})
