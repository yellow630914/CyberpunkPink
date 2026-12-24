// 白箱 S6：三家生圖服務的連線與存圖（ui/src/ai/image/；規格 docs/systems/PROMPTS.md 10.4、10.5、10.9 與 2.13 的錯誤表）。
// 玩家會遇到的：斷線、401、402、429、回了網頁、ComfyUI 沒開或畫壞、取消、圖庫打不開。假的 fetch 與假的 IndexedDB。
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ImageVersionMeta } from '@engine/src'
import { canvasMaskConverter } from '../../src/ai/image/mask'
import { loadComfyInfo, pickOutput } from '../../src/ai/image/comfy'
import { createImageStore, defaultImageStore, idbImageBackend, memoryImageBackend } from '../../src/ai/image/store'
import { saveImageQueue, saveImageSettings, saveImageSources } from '../../src/ai/image/persist'
import { fakeIdb } from './S6-audio-fakes'
import * as H from './S6-helper'

afterEach(() => { vi.unstubAllGlobals() })
const one = (r: H.Reply) => H.fakeFetch([r])

for (const src of [H.NAI, H.OAI]) {
  describe(`PROMPTS 2.13 錯誤的分類：${src.provider}`, () => {
    for (const [status, kind] of [[400, 'bad_request'], [401, 'auth'], [402, 'auth'], [403, 'auth'], [404, 'bad_request'], [408, 'timeout'], [429, 'rate_limit'], [500, 'overloaded'], [503, 'overloaded']] as const) {
      it(`HTTP ${status} 而且回的是一頁網頁：${kind}，只打一次（重試由佇列做）`, async () => {
        const f = one(H.html(status))
        const e = await H.failure(H.draw(H.imageOf(f, src)))
        expect(e.kind).toBe(kind)
        expect(e.message).toContain(String(status))
        expect(f.calls).toHaveLength(1)
      })
    }
    it('連不到：network；限流帶等待秒數；點數不夠的原話在細節', async () => {
      expect((await H.failure(H.draw(H.imageOf(one(H.DOWN()), src)))).kind).toBe('network')
      expect((await H.failure(H.draw(H.imageOf(one(H.json(429, { message: 'x' }, { 'retry-after': '7' })), src)))).retryAfterMs).toBe(7000)
      expect((await H.failure(H.draw(H.imageOf(one(H.json(402, { message: 'Not enough Anlas' })), src)))).details).toEqual(['Not enough Anlas'])
      expect((await H.failure(H.draw(H.imageOf(one(H.json(400, { error: 'model not found' })), src)))).message).toContain('model not found')
    })
    it('等的時候取消：馬上停，算取消，請求也中斷；開始前就取消的不送', async () => {
      const f = one('hang')
      const ac = new AbortController()
      const p = H.draw(H.imageOf(f, src), H.imgReq(), ac.signal)
      await vi.waitFor(() => expect(f.calls).toHaveLength(1))
      ac.abort()
      expect((await H.failure(p)).kind).toBe('cancel')
      expect(f.calls[0]!.signal?.aborted).toBe(true)
      expect((await H.failure(H.draw(H.imageOf(one(H.DOWN()), src), H.imgReq(), ac.signal))).kind).toBe('cancel')
    })
    it('沒填金鑰：不送，說要填；底圖找不到、格式不對、沒有讀圖的方法：不送，各一句', async () => {
      const f = one(H.DOWN())
      expect((await H.failure(H.draw(H.imageOf(f, { ...src, apiKey: '' })))).message).toContain('還沒有填')
      const p = H.imageOf(f, src)
      const init = H.imgReq({ init: 'x' as never })
      const signal = new AbortController().signal
      expect((await H.failure(p.render(init, { signal }))).message).toContain('沒有讀圖的方法')
      expect((await H.failure(p.render(init, { signal, load: async () => null as never }))).message).toContain('找不到要用的底圖')
      expect((await H.failure(p.render(init, { signal, load: async () => ({ data: '字串' }) as never }))).message).toContain('底圖的格式不認得')
      expect(f.calls).toHaveLength(0)
    })
    it('網址結尾多幾條斜線：不會變成兩條', async () => {
      const f = one(H.html(500))
      await H.failure(H.draw(H.imageOf(f, { ...src, baseUrl: 'https://proxy.example/v1//' })))
      expect(f.calls[0]!.url).toMatch(/^https:\/\/proxy\.example\/v1\/(ai\/generate-image|images\/generations)$/)
    })
  })
}

describe('PROMPTS 10.4：NovelAI 回的壓縮檔', () => {
  const got = async (b: Uint8Array) => { const r = await H.draw(H.imageOf(one(H.bin(b, 'application/zip')), H.NAI)); return new Uint8Array(await (r.data as Blob).arrayBuffer()) }
  it('不壓縮、deflate、直接回 PNG：都拿得到同一張圖', async () => {
    expect(await got(H.zipOf(H.PNG))).toEqual(H.PNG)
    expect(await got(H.zipOf(await H.deflate(H.PNG), 8))).toEqual(H.PNG)
    expect(await got(H.PNG)).toEqual(H.PNG)
  })
  it('回的不是壓縮檔（網頁、空的、錯誤的 JSON、壞掉的簽章、沒看過的壓法）：說讀不懂，不重試那一類', async () => {
    const badCentral = H.zipOf(H.PNG); badCentral[31 + H.PNG.length] = 0
    const badLocal = H.zipOf(H.PNG); badLocal[0] = 0
    for (const r of [H.html(200), H.bin(new Uint8Array(0)), H.json(200, { message: 'x' }), H.bin(badCentral), H.bin(badLocal), H.bin(H.zipOf(H.PNG, 3 as never))]) {
      expect(await H.failure(H.draw(H.imageOf(one(r), H.NAI)))).toMatchObject({ kind: 'bad_request', message: '生圖服務回來的檔案讀不懂。' })
    }
  })
})

describe('PROMPTS 10.4：OpenAI 圖片', () => {
  it('回 b64、回網址都拿得到；一張也沒有就說沒有回圖', async () => {
    const f = H.fakeFetch([H.json(200, { data: [{ b64_json: H.b64(H.PNG) }] })])
    expect(await H.draw(H.imageOf(f, H.OAI))).toMatchObject({ bytes: H.PNG.length, mime: 'image/png' })
    const g = H.fakeFetch((c) => (c.url.endsWith('/generations') ? H.json(200, { data: [{ url: 'https://cdn.example/a.png' }] }) : H.bin(H.PNG)))
    expect((await H.draw(H.imageOf(g, H.OAI))).bytes).toBe(H.PNG.length)
    expect(g.calls[1]!.headers.get('authorization')).toBeNull() // 金鑰不帶去放圖的網域
    expect((await H.failure(H.draw(H.imageOf(one(H.json(200, { data: [] })), H.OAI)))).message).toBe('生圖服務沒有回圖。')
  })
  it('dall-e 要求回 b64；局部重繪的遮罩轉不了：不送，說原因；額外參數進表單（物件的跳過）', async () => {
    const f = H.fakeFetch([H.json(200, { data: [{ b64_json: H.b64(H.PNG) }] })])
    await H.draw(H.imageOf(f, { ...H.OAI, model: 'dall-e-3' }))
    expect(f.calls[0]!.body.response_format).toBe('b64_json')
    const req = H.imgReq({ init: 'a' as never, mask: 'b' as never })
    const e = await H.failure(H.draw(H.imageOf(f, H.OAI, { convertMask: () => Promise.reject(new Error('畫布不能用')) }), req))
    expect(e).toMatchObject({ kind: 'bad_request', message: '畫布不能用' })
    expect((await H.failure(H.draw(H.imageOf(f, H.OAI, { convertMask: () => Promise.reject('x') }), req))).message).toBe('遮罩轉換失敗。')
    expect(f.calls).toHaveLength(1)
    await H.draw(H.imageOf(f, { ...H.OAI, options: { extra: { quality: 'high', x: { a: 1 } } } }, { convertMask: async (bytes, mime) => ({ bytes, mime }) }), req)
    expect(f.calls[1]!.form!.get('quality')).toBe('high')
    expect(f.calls[1]!.form!.has('x')).toBe(false)
    expect(f.calls[1]!.form!.has('mask')).toBe(true)
  })
  it('瀏覽器的遮罩轉換：白的變透明、黑的不透明；沒有畫布、畫布不能用各說一句', async () => {
    await expect(canvasMaskConverter(H.PNG, 'image/png')).rejects.toThrow('沒有畫布')
    const px = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 0, 0, 0, 0])
    let ctxOk = false
    vi.stubGlobal('createImageBitmap', async () => ({ width: 3, height: 1 }))
    vi.stubGlobal('OffscreenCanvas', class { getContext() { return ctxOk ? { drawImage: () => undefined, getImageData: () => ({ data: px }), putImageData: () => undefined } : null } async convertToBlob() { return new Blob([H.PNG as BlobPart]) } })
    await expect(canvasMaskConverter(H.PNG, 'image/png')).rejects.toThrow('畫布不能用')
    ctxOk = true
    expect((await canvasMaskConverter(H.PNG, 'image/png')).bytes).toEqual(H.PNG)
    expect([px[3], px[7], px[11]]).toEqual([0, 255, 0])
  })
})

describe('PROMPTS 10.4：ComfyUI', () => {
  const run = (o: Record<string, H.Reply[]> = {}, deps = {}, signal?: AbortSignal, req = H.imgReq()) => {
    const s = H.comfyServer(H.comfyRoutes(o))
    return { s, p: H.draw(H.imageOf(s, H.COMFY, { sleep: async () => undefined, ...deps }), req, signal) }
  }
  it('沒開：說先確認服務有沒有開；一步都不多打', async () => {
    const { s, p } = run({ 'GET /object_info': [H.DOWN()] })
    expect(await H.failure(p)).toMatchObject({ kind: 'network' })
    expect(s.paths()).toEqual(['GET /object_info'])
  })
  it('網址指到別的網站（全部回網頁）：說這個網址不是 ComfyUI', async () => {
    const { p } = run({ 'GET /object_info': [H.html(200)], 'POST /prompt': [H.html(200)] })
    expect((await H.failure(p)).message).toContain('這個網址真的是 ComfyUI 嗎')
    await expect(loadComfyInfo({ baseUrl: 'http://x.example' }, { fetch: one(H.html(200)).fetch, pageProtocol: 'https:' })).rejects.toThrow('真的是 ComfyUI')
    await expect(loadComfyInfo({}, { fetch: one(H.DOWN()).fetch, pageProtocol: 'https:' })).rejects.toMatchObject({ kind: 'network' })
  })
  it('還在排隊、還在畫：繼續問；畫完了才拿圖；進度不超過 0.9', async () => {
    const progress: number[] = []
    const s = H.comfyServer(H.comfyRoutes({ 'GET /history': [H.json(200, {}), H.json(200, { job1: { outputs: {}, status: { completed: false } } }), H.json(200, { job1: { outputs: {} } }), H.comfyDone('job1')], 'GET /view': [H.bin(H.PNG, 'image/webp; x=1')] }))
    const r = await H.imageOf(s, H.COMFY, { sleep: async () => undefined }).render(H.imgReq(), { signal: new AbortController().signal, progress: (n) => { progress.push(n) } })
    expect(s.paths().filter((x) => x.includes('/history'))).toHaveLength(4)
    expect(r.mime).toBe('image/webp')
    expect(progress).toEqual([...progress].sort((a, b) => a - b))
    expect(progress.at(-1)).toBe(1)
  })
  it('沒給編號、畫壞了、畫完卻沒有圖、等太久：各一句，都不去拿圖', async () => {
    const no = run({ 'POST /prompt': [H.json(200, {})] })
    expect((await H.failure(no.p)).message).toContain('沒給編號')
    const bad = run({ 'GET /history': [H.json(200, { job1: { status: { status_str: 'error', messages: [['x'], ['execution_error', { node_type: 'KSampler', exception_message: 'out of memory' }]] } } })] })
    expect((await H.failure(bad.p)).kind).toBe('bad_request')
    const none = run({ 'GET /history': [H.json(200, { job1: { status: { status_str: 'error' } } })] })
    expect((await H.failure(none.p)).kind).toBe('bad_request')
    const empty = run({ 'GET /history': [H.json(200, { job1: { outputs: { 9: { images: [{}] }, 3: 'x' }, status: { completed: true } } })] })
    expect((await H.failure(empty.p)).message).toContain('沒有輸出圖片')
    const slow = run({ 'GET /history': [H.json(200, {})] }, { pollMs: 1000, timeoutMs: 3000 })
    expect((await H.failure(slow.p)).kind).toBe('timeout')
    for (const x of [no, bad, none, empty, slow]) expect(x.s.paths().some((q) => q.includes('/view'))).toBe(false)
  })
  it('畫到一半取消（真的計時器）：正在跑的打斷、排隊的從佇列刪掉、已經不在的不動；善後失敗也照樣算取消', async () => {
    const mine = [0, 'job1', {}]
    for (const [queue, last] of [
      [H.json(200, { queue_running: [mine], queue_pending: [] }), 'POST /interrupt'],
      [H.json(200, { queue_running: [[0, 'other']], queue_pending: [mine] }), 'POST /queue'],
      [H.json(200, {}), 'GET /queue'],
      [H.DOWN(), 'GET /queue'],
    ] as Array<[H.Reply, string]>) {
      const ac = new AbortController()
      const s = H.comfyServer(H.comfyRoutes({ 'GET /history': [H.json(200, {})], 'GET /queue': [queue], 'POST /queue': [H.json(200, {})], 'POST /interrupt': [H.json(200, {})] }))
      const p = H.draw(H.imageOf(s, H.COMFY), H.imgReq(), ac.signal)
      await vi.waitFor(() => expect(s.paths()).toContain('GET /history/job1'))
      await new Promise((r) => setTimeout(r, 5))
      ac.abort()
      expect((await H.failure(p)).kind).toBe('cancel')
      expect(s.paths().at(-1)).toBe(last)
    }
  })
  it('底圖上傳：伺服器放進子資料夾、沒回名字都接得起來', async () => {
    const req = H.imgReq({ init: 'a' as never, mask: 'b' as never })
    const { s, p } = run({ 'POST /upload/image': [H.json(200, { name: 'up.png', subfolder: 'cpp' }), H.json(200, {})] }, {}, undefined, req)
    await p
    const sent = JSON.stringify(s.calls.find((c) => c.url.endsWith('/prompt'))!.body)
    expect(sent).toContain('cpp/up.png')
    expect(sent).toMatch(/cpp-[0-9a-f]+-mask\.png/)
  })
  it('挑圖：指定的節點優先、其次有存檔的最後一個、再來是預覽；不是物件回 null', () => {
    const img = (filename: string, type?: string) => ({ images: [{ filename, ...(type ? { type } : {}) }] })
    const o = { 1: img('a', 'output'), 2: img('b', 'temp'), 3: img('c', 'output') }
    expect(pickOutput(o, '2')!.filename).toBe('b')
    expect(pickOutput(o)!.filename).toBe('c')
    expect(pickOutput({ 1: img('p', 'temp') })!.filename).toBe('p')
    expect(pickOutput({ 1: img('q') })).toEqual({ filename: 'q', subfolder: '', type: 'output' })
    expect([pickOutput(null), pickOutput({}), pickOutput({ 1: null })]).toEqual([null, null, null])
  })
})

describe('PROMPTS 10.9：圖存在 IndexedDB', () => {
  const meta = (version: string, time: number) => ({ version, time, bytes: 1, current: true }) as unknown as ImageVersionMeta
  it('存、取、列（照時間）、改、刪；讀清單不碰圖', async () => {
    const idb = fakeIdb()
    const s = createImageStore(idbImageBackend(idb.factory))
    await s.put('k2', 'B', meta('7:b', 2)); await s.put('k1', 'A', meta('7:a', 2)); await s.put('k0', 'C', meta('8:x', 1))
    expect((await s.list('7:')).map((m) => m.version)).toEqual(['7:a', '7:b'])
    expect(await s.get('k1')).toMatchObject({ data: 'A' })
    await s.setMeta!('k1', meta('7:a', 9))
    expect((await s.list('')).map((m) => m.version)).toEqual(['8:x', '7:b', '7:a'])
    await s.remove('k1')
    expect(await s.get('k1')).toBeNull()
    expect(idb.state.opens).toBe(1)
  })
  it('空間滿（交易最後才失敗）：丟錯，圖與紀錄都沒有留一半', async () => {
    const idb = fakeIdb()
    const s = createImageStore(idbImageBackend(idb.factory))
    await s.list('')
    idb.state.commitFails = 1
    await expect(s.put('k', 'A', meta('7:a', 1))).rejects.toThrow('quota')
    expect(await s.list('')).toEqual([])
    expect(await s.get('k')).toBeNull()
  })
  it('第一次打不開：這次丟錯，下一次重新打開就好', async () => {
    const idb = fakeIdb()
    idb.state.openFails = 1
    const s = createImageStore(idbImageBackend(idb.factory))
    await expect(s.list('')).rejects.toThrow('Internal error')
    expect(await s.list('')).toEqual([])
  })
  it('只有紀錄沒有圖（清過一半）：當作沒有；沒有的紀錄不會被改成有；沒有 IndexedDB 用記憶體，整頁共用一份', async () => {
    const b = memoryImageBackend()
    const s = createImageStore(b)
    await b.put('k', undefined, meta('7:a', 1))
    expect(await s.get('k')).toBeNull()
    await s.setMeta!('沒有', meta('7:z', 1))
    expect(await s.list('7:z')).toEqual([])
    vi.stubGlobal('indexedDB', undefined)
    expect(defaultImageStore()).toBe(defaultImageStore())
  })
  it('PROMPTS 10.5：佇列、來源、設定存不進去（空間滿）：不丟錯', () => {
    const full = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError') }, removeItem: () => undefined }
    expect(() => { saveImageQueue(full, [] as never); saveImageSources(full, []); saveImageSettings(full, {} as never) }).not.toThrow()
  })
})
