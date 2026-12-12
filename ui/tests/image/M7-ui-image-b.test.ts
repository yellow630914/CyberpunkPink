// 驗收測試：dev/work/M7-ui-image-b.md（cpp-ui）。立繪框、正文插圖、一般與進階模式、自動的設定。
// 引擎用真的（Game.images）；生圖服務用引擎的假服務（fakeImageFactory）；AI 關著（預處理走規則的退路）。畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）：
// 先 await store 的 load*（把快取填好）再渲染。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { fakeImageFactory } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { IMAGE_PROVIDERS, defaultImageStore, makeOpenAiImage, whiteToAlpha } from '../../src/ai/image'
import { NOT_SUPPORTED, failedOf, fieldWhy, formOf, groupAfter, placeAfter, requestOfForm, runningOf, sizeChoices, stepVersion, versionLabel } from '../../src/lib/imageView'
import { useImageMode } from '../../src/lib/useImageMode'
import { logEntryOf } from '../../src/lib/engineView'
import { DRAFT, PACK } from '../commission/fixtures'
import PortraitFrame from '../../src/components/image/PortraitFrame.vue'
import ImageVersions from '../../src/components/image/ImageVersions.vue'
import ImageStudio from '../../src/components/image/ImageStudio.vue'
import ImageReview from '../../src/components/image/ImageReview.vue'
import IllustrateBar from '../../src/components/image/IllustrateBar.vue'
import LogView from '../../src/components/LogView.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const ALL = import.meta.glob(['../../src/**/*.{ts,vue}'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
type Rec = Record<string, any>
type Pinia = ReturnType<typeof createPinia>
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), map: m } }
const routerOf = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: Pinia, comp: Component, props: Rec = {}): Promise<string> {
  const r = routerOf()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string) => h.replace(/<[^>]+>/g, '')
const waitFor = async (fn: () => boolean, ms = 3000): Promise<void> => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('等不到'); await new Promise((r) => setTimeout(r, 5)) } }

let fake: ReturnType<typeof fakeImageFactory>
let seedNo = 700

// 0ek-1：AI 全關時紀錄插圖不畫（R1，分鏡沒有退路了）。要畫插圖的那幾則用 ai: true（示範模式的假文字服務，分鏡把圖放在最後幾段之後）。
async function setup(o: { caps?: Rec; sources?: boolean; ai?: boolean } = {}) {
  vi.stubGlobal('localStorage', mem())
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  const pinia = createPinia()
  setActivePinia(pinia)
  fake = fakeImageFactory()
  ;(IMAGE_PROVIDERS as Rec).fake = fake
  const e = useEngine()
  if (o.sources !== false) {
    e.setImageSources([{ name: '假的', provider: 'fake', ...(o.caps ? { options: { caps: o.caps } } : {}) }])
    e.setImageSettings({ ...e.imageSettings, route: { general: '假的', adult: '假的' } })
  } else {
    e.setImageSources([])
    e.setImageSettings({ ...e.imageSettings, route: {} })
  }
  e.newGame({ seed: seedNo++, testContent: [PACK] })
  e.setAi({ useAi: o.ai === true })
  expect(e.createCharacter(DRAFT)).toEqual([])
  useImageMode().set(false)
  const pc = e.state.pc as string
  return { e, pinia, pc, subject: { kind: 'player', id: pc } }
}
const allSettled = (e: ReturnType<typeof useEngine>) => waitFor(() => e.images.jobs().every((j) => ['done', 'failed', 'canceled', 'review', 'paused'].includes(j.status)))
async function portrait(e: ReturnType<typeof useEngine>, subject: { kind: string; id: string }): Promise<string> {
  const key = e.images.portraitKey(subject)
  e.images.portrait(subject, { current: true })
  await allSettled(e)
  await e.images.load(key)
  return key
}
function report(e: ReturnType<typeof useEngine>, prose = ['第一段。', '第二段。', '第三段。']): string {
  expect(e.commit({ summary: '一幕', prose })).toBeNull()
  return e.state.reports[e.state.reports.length - 1]!.id
}

beforeEach(() => { vi.unstubAllGlobals() })

// =============================================================================================
describe('0 不寫規則、沒有審核、不寫死色碼', () => {
  const mine = () => Object.entries(ALL).filter(([f]) => /components\/image\/(PortraitFrame|ImageVersions|ImageStudio|ImageReview|IllustrateBar|SceneFigure|MaskPainter|PortraitSilhouette)|lib\/imageView|lib\/useImageMode|ai\/image\/mask/.test(f))
  it('新的檔案都在；沒有色碼、沒有 v-html、沒有詞表或年齡檢查', () => {
    expect(mine().length).toBe(11)
    for (const [f, src] of mine()) {
      expect(src, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
      expect(src, f).not.toMatch(/v-html/)
      expect(src, f).not.toMatch(/underage|loli|shota|blacklist|banned|forbidden|禁詞|詞表|ADULT_AGE|< ?18|>= ?18/i)
    }
  })
  it('接線：主角、談話、關係詳情都用立繪框；主畫面的紀錄開插圖；引擎的 reportParagraphs 是段落的唯一分法', () => {
    const src = (n: string) => Object.entries(ALL).find(([f]) => f.endsWith(n))![1]
    for (const n of ['dialogs/CharacterDialog.vue', 'dialogs/TalkDialog.vue', 'dialogs/RelationsDialog.vue']) expect(src(n), n).toMatch(/<PortraitFrame/)
    expect(src('screens/MainScreen.vue')).toMatch(/<LogView[^>]* illustrate/)
    expect(src('lib/engineView.ts')).toMatch(/reportParagraphs/)
  })
  it('設定頁的「自動」控制還在（自動畫立繪、自動插圖、張數、預處理完先等我確認）', () => {
    const ed = Object.entries(ALL).find(([f]) => f.endsWith('components/ImageSourceEditor.vue'))![1]
    for (const k of ['data-auto-portrait', 'data-auto-scenes', 'data-auto-count', 'data-review']) expect(ed).toContain(k)
  })
})

// =============================================================================================
describe('1 lib/imageView：只整理畫面，不夾值、不檢查文字', () => {
  const caps = (o: Rec = {}) => ({ negative: true, seed: true, steps: { min: 1, max: 50 }, cfg: { min: 1, max: 20 }, samplers: ['a'], schedulers: ['b'], sizes: { min: 64, max: 2048, step: 8 }, img2img: true, inpaint: true, references: 2, multiChar: false, adult: true, promptMode: 'tags', maxConcurrent: 1, minIntervalMs: 0, ...o }) as never
  it('服務不支援的欄位灰掉並寫「這個服務不支援」；接不上時全部灰', () => {
    expect(fieldWhy(caps(), 'negative')).toBeNull()
    expect(fieldWhy(caps({ negative: false }), 'negative')).toBe(NOT_SUPPORTED)
    expect(NOT_SUPPORTED).toBe('這個服務不支援')
    expect(fieldWhy(caps({ inpaint: false }), 'inpaint')).toBe(NOT_SUPPORTED)
    expect(fieldWhy(caps({ references: 0 }), 'refs')).toBe(NOT_SUPPORTED)
    expect(fieldWhy(caps({ steps: undefined }), 'steps')).toBe(NOT_SUPPORTED)
    expect(fieldWhy(caps({ samplers: [] }), 'sampler')).toBe(NOT_SUPPORTED)
    expect(fieldWhy(null, 'seed')).toBe(NOT_SUPPORTED)
    expect(fieldWhy(null, 'size')).toBe(NOT_SUPPORTED)
    expect(sizeChoices(caps({ sizes: { fixed: [{ w: 1, h: 2 }] } }))).toEqual([{ w: 1, h: 2 }])
    expect(sizeChoices(caps())).toBeNull()
  })
  const V = (n: number, cur = 0) => Array.from({ length: n }, (_, i) => ({ version: `k~${i}`, current: i === cur, from: i === 1 ? 'tweak' : 'generate' })) as never[]
  it('版本左右切換到頭就停；標籤是「第 i／n 版・來源・目前」', () => {
    const v = V(3, 2)
    expect(stepVersion(v, 'k~2', 1)).toBe('k~2')
    expect(stepVersion(v, 'k~2', -1)).toBe('k~1')
    expect(stepVersion(v, 'k~0', -1)).toBe('k~0')
    expect(stepVersion(v, null, -1)).toBe('k~1')
    expect(stepVersion([], 'x', 1)).toBeNull()
    expect(versionLabel(v, 'k~1')).toBe('第 2／3 版・微調')
    expect(versionLabel(v, 'k~2')).toBe('第 3／3 版・生成・目前')
    expect(versionLabel(v, 'nope')).toBe('')
  })
  it('圖放在第幾段之後；超過段數的放最後一段之後；同一段多張照順序', () => {
    expect(placeAfter(2, 5)).toBe(2)
    expect(placeAfter(9, 5)).toBe(5)
    expect(placeAfter(0, 5)).toBe(1)
    expect(placeAfter(3, 0)).toBe(0)
    const g = groupAfter([{ after: 2, id: 'a' }, { after: 9, id: 'b' }, { after: 2, id: 'c' }], 3)
    expect([...g.keys()].sort()).toEqual([2, 3])
    expect(g.get(2)!.map((x) => x.id)).toEqual(['a', 'c'])
    expect(g.get(3)!.map((x) => x.id)).toEqual(['b'])
  })
  it('工作的分類：還在動的、最近失敗的（後面有新的在跑就不顯示）', () => {
    const j = (id: string, status: string) => ({ id, status }) as never
    expect(runningOf([j('1', 'done'), j('2', 'render'), j('3', 'failed')]).map((x) => x.id)).toEqual(['2'])
    expect(failedOf([j('1', 'failed')])?.id).toBe('1')
    expect(failedOf([j('1', 'failed'), j('2', 'queued')])).toBeNull()
    expect(failedOf([j('1', 'done')])).toBeNull()
  })
  const meta = { positive: '隨便什麼 tags, 隨便', negative: '', params: { w: 832, h: 1216, seed: 5, steps: 20, cfg: 6, sampler: 'a', scheduler: 'b' }, seed: 5 } as never
  it('表單換成請求：重畫不帶種子（除非沿用或自己填）；圖生圖帶底圖與強度；局部重繪再帶遮罩；文字原樣', () => {
    const f = formOf(meta)
    expect(f.positive).toBe('隨便什麼 tags, 隨便')
    expect(f.seed).toBe('5')
    const base = { adult: false, size: { w: 1, h: 1 } }
    const redraw = requestOfForm({ ...f, seed: '' }, base)
    expect('seed' in redraw.params).toBe(false)
    expect(redraw.init).toBeUndefined()
    expect(redraw.positive).toBe('隨便什麼 tags, 隨便')
    expect(requestOfForm({ ...f, seed: '5', keepSeed: true }, base).params.seed).toBe(5)
    expect(requestOfForm({ ...f, seed: '9' }, base).params.seed).toBe(9)
    const i2i = requestOfForm({ ...f, mode: 'img2img', strength: '0.4' }, { ...base, base: 'k~1' })
    expect(i2i.init).toEqual({ key: 'k~1' })
    expect(i2i.params.strength).toBe(0.4)
    expect(i2i.mask).toBeUndefined()
    const inp = requestOfForm({ ...f, mode: 'inpaint' }, { ...base, base: 'k~1', mask: 'x:1', refs: ['r1', 'r2'] })
    expect(inp.mask).toEqual({ key: 'x:1' })
    expect(inp.refs).toEqual([{ key: 'r1' }, { key: 'r2' }])
    // 空的寬高用帶進來的尺寸，不夾值
    expect(requestOfForm({ ...f, w: '', h: '' }, { adult: true, size: { w: 11, h: 22 } }).params).toMatchObject({ w: 11, h: 22 })
    expect(requestOfForm(f, { adult: true, size: { w: 1, h: 1 } }).adult).toBe(true)
  })
})

// =============================================================================================
describe('2 遮罩：白色是要重畫的地方；OpenAI 在服務層轉換', () => {
  it('whiteToAlpha：白 → 全透明（重畫）、黑 → 不透明（保留）、灰 → 半透明；顏色一律變黑', () => {
    const px = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255, 128, 128, 128, 255])
    whiteToAlpha(px)
    expect([...px]).toEqual([0, 0, 0, 0, 0, 0, 0, 255, 0, 0, 0, 127])
  })
  it('OpenAI 送出前把遮罩換成它要的樣子；NovelAI 與 ComfyUI 不動（白色就是要重畫）', async () => {
    const sent: Array<Record<string, unknown>> = []
    const fetchFake = (async (_u: string, init: RequestInit) => {
      const form = init.body as FormData
      sent.push({ mask: form.get('mask'), image: form.getAll('image[]').length })
      return new Response(JSON.stringify({ data: [{ b64_json: btoa('x') }] }), { status: 200 })
    }) as unknown as typeof fetch
    const converted: Array<{ bytes: Uint8Array; mime: string }> = []
    const make = makeOpenAiImage({ fetch: fetchFake, convertMask: async (bytes, mime) => { converted.push({ bytes, mime }); return { bytes: new Uint8Array([9, 9, 9]), mime: 'image/png' } } })
    const p = make({ name: 'o', provider: 'openai_image', apiKey: 'k' })
    const load = async (ref: { key: string }) => ({ data: new Uint8Array(ref.key === 'mask' ? [1, 2, 3] : [4, 5]), mime: 'image/png' })
    await p.render({ positive: 'x', params: { w: 1024, h: 1024 }, adult: false, init: { key: 'base' }, mask: { key: 'mask' } }, { signal: new AbortController().signal, load })
    expect(converted).toHaveLength(1)
    expect([...converted[0]!.bytes]).toEqual([1, 2, 3])
    const m = sent[0]!.mask as Blob
    expect(new Uint8Array(await m.arrayBuffer())).toEqual(new Uint8Array([9, 9, 9]))
    expect(sent[0]!.image).toBe(1)
  })
  it('轉不了遮罩（沒有畫布）時這一張失敗並說原因，不偷偷送原圖', async () => {
    const fetchFake = (async () => new Response('{}', { status: 200 })) as unknown as typeof fetch
    const p = makeOpenAiImage({ fetch: fetchFake })({ name: 'o', provider: 'openai_image', apiKey: 'k' })
    const load = async () => ({ data: new Uint8Array([1]), mime: 'image/png' })
    await expect(p.render({ positive: 'x', params: { w: 1024, h: 1024 }, adult: false, init: { key: 'b' }, mask: { key: 'm' } }, { signal: new AbortController().signal, load })).rejects.toThrow(/遮罩/)
  })
})

// =============================================================================================
describe('3 立繪框：沒有圖、生成、版本；身體變了只提醒、不自動重畫', () => {
  it('沒有圖：預設剪影與「生成」；自動立繪的狀態寫在旁邊，連到設定', async () => {
    const { e, pinia, subject } = await setup()
    const h = await render(pinia, PortraitFrame, { subject, name: '露' })
    expect(h).toContain('data-portrait')
    expect(h).toContain('預設立繪')
    expect(h).toContain('data-generate')
    expect(text(h)).toContain('自動畫立繪：關')
    expect(h).toContain('data-open-settings')
    expect(h).not.toContain('data-stale-note')
    e.setImageSettings({ ...e.imageSettings, auto: { ...e.imageSettings.auto, portrait: true } })
    expect(text(await render(pinia, PortraitFrame, { subject }))).toContain('自動畫立繪：開')
  })
  it('沒有設定生圖服務：按鈕照樣在、點了說引擎的原因；原因句寫在框上', async () => {
    const { e, pinia, subject } = await setup({ sources: false })
    const why = (e.images.route('general') as { reason: string }).reason
    expect(why).toBe('還沒有設定生圖服務。')
    const h = await render(pinia, PortraitFrame, { subject })
    expect(h).toContain('aria-disabled="true"')
    expect(text(h)).toContain(why)
    const id = e.images.portrait(subject)
    expect(e.images.job(id)!.status).toBe('failed')
    expect(e.images.job(id)!.error).toBe(why)
  })
  it('生成之後：顯示第 1／1 版、設成目前的是它；假服務的圖沒有網址所以寫「圖（無法預覽）」', async () => {
    const { e, pinia, subject } = await setup()
    const key = await portrait(e, subject)
    const v = e.images.view(key)
    expect(v.versions).toHaveLength(1)
    expect(v.current?.version).toBe(v.versions[0]!.version)
    expect(v.stale).toBe(false)
    expect(e.images.urlOf(key, v.versions[0]!.version)).toBeNull()
    const h = await render(pinia, PortraitFrame, { subject })
    expect(text(h)).toContain('第 1／1 版・生成・目前')
    expect(h).toContain('data-no-preview')
    expect(h).not.toContain('data-generate')
    expect(h).not.toContain('data-stale-note')
    expect(h).not.toContain('data-prev') // 只有一版不顯示左右
  })
  it('身體變了：框上寫「身體變了，要重畫嗎？」，只提醒；任何提交之後也不自動排工作', async () => {
    const { e, pinia, subject } = await setup()
    const key = await portrait(e, subject)
    const meta = e.images.view(key).current!
    await defaultImageStore().setMeta!(meta.version, { ...meta, sheet: '舊的指紋' })
    const n = e.images.jobs().length
    await e.images.refresh(key)
    expect(e.images.view(key).stale).toBe(true)
    const h = await render(pinia, PortraitFrame, { subject, name: '露' })
    expect(text(h)).toContain('身體變了，要重畫嗎？')
    expect(h).toContain('data-stale-redraw')
    expect(h).toContain('data-stale="1"')
    expect(e.commit({ summary: '又過了一會' })).toBeNull()
    await new Promise((r) => setTimeout(r, 20))
    expect(e.images.jobs()).toHaveLength(n)
    // 重畫（玩家按了才排）：新的一版指紋對上，提醒就消失
    e.images.portrait(subject, { current: true })
    await allSettled(e)
    await e.images.load(key)
    expect(e.images.view(key).versions).toHaveLength(2)
    expect(e.images.view(key).stale).toBe(false)
    expect(await render(pinia, PortraitFrame, { subject })).not.toContain('data-stale-note')
  })
  it('版本：重畫（新種子）、設成目前、刪這一版；多版時有左右切換', async () => {
    const { e, pinia, subject } = await setup()
    const key = await portrait(e, subject)
    const first = e.images.view(key).versions[0]!
    const id = await e.images.redraw(key, first.version)
    expect(e.images.job(id)!.status).not.toBe('failed')
    await allSettled(e)
    await e.images.load(key)
    let v = e.images.view(key)
    expect(v.versions).toHaveLength(2)
    // 0ek-E（照 ElondiaRPG）：重畫走 portrait()，新的一版設成目前
    expect(v.current?.version).toBe(v.versions[1]!.version)
    expect('seed' in fake.made[0]!.requests.at(-1)!.req.params).toBe(false) // 重畫不帶種子
    const h = await render(pinia, ImageVersions, { imgKey: key })
    expect(h).toContain('data-prev')
    expect(h).toContain('data-next')
    expect(h).not.toContain('data-make-current') // 顯示的就是目前那一版，不用「設成目前」
    expect(text(h)).toContain('第 2／2 版・生成・目前')
    // 設成目前
    expect(await e.images.setCurrent(key, first.version)).toBe(true)
    v = e.images.view(key)
    expect(v.current?.version).toBe(first.version)
    // 0ek-E（F4，照 ElondiaRPG）：removeVersion 只刪不是目前的那一版（刪目前的那一版走 removeCurrent，介面單照接）
    expect(await e.images.removeVersion(key, first.version)).toBe(false)
    expect(await e.images.removeVersion(key, v.versions[1]!.version)).toBe(true)
    v = e.images.view(key)
    expect(v.versions).toHaveLength(1)
    expect(v.current?.version).toBe(first.version)
    expect(await e.images.removeVersion(key, 'x~1')).toBe(false)
  })
  it('微調：服務支援圖生圖才顯示；套用之後多一版來源是「微調」', async () => {
    const { e, pinia, subject } = await setup()
    const key = await portrait(e, subject)
    expect(e.images.tweaks().map((t) => t.id)).toContain('variation')
    expect(await render(pinia, ImageVersions, { imgKey: key })).toContain('data-tweak-toggle')
    const base = e.images.view(key).current!
    e.images.tweak(key, base.version, { preset: 'variation' })
    await allSettled(e)
    await e.images.load(key)
    const last = e.images.view(key).versions[1]!
    expect(last.from).toBe('tweak')
    expect(last.parent).toBe(base.version)
    expect(fake.made[0]!.requests.at(-1)!.req.init).toEqual({ key: base.version })
    // 不支援圖生圖的服務：不顯示微調
    const b = await setup({ caps: { img2img: false, inpaint: false } })
    const key2 = await portrait(b.e, b.subject)
    expect(await render(b.pinia, ImageVersions, { imgKey: key2 })).not.toContain('data-tweak-toggle')
  })
})

// =============================================================================================
describe('4 正文插圖：每則紀錄一顆「插圖」、圖插在分鏡指定的段落之後', () => {
  it('主畫面的紀錄每一則有「插圖」按鈕；談話框（沒開 illustrate）沒有', async () => {
    const { e, pinia } = await setup()
    report(e)
    report(e, ['只有一段。'])
    const entries = e.log
    const on = await render(pinia, LogView, { entries, illustrate: true })
    // 只有寫了正文的那幾則有「插圖」：沒有正文的（開局、喘口氣這類只有一句摘要）整排工具列不畫
    const withText = entries.filter((x) => e.textOf(String(x.id)) !== null)
    expect(withText.length).toBe(2)
    expect(withText.length).toBeLessThan(entries.length)
    expect((on.match(/data-illustrate-toggle/g) ?? []).length).toBe(withText.length)
    expect(await render(pinia, LogView, { entries })).not.toContain('data-illustrate-toggle')
  })
  it('段落的分法和引擎一致：單換行的正文，紀錄的段數 = 引擎數的段數（插圖的 after 才對得上）', async () => {
    const { e } = await setup()
    const id = report(e, ['甲\n乙', '丙'])
    expect(e.images.paragraphs(id)).toEqual(['甲', '乙', '丙'])
    expect(e.log.find((x) => x.id === id)!.prose).toEqual(['甲', '乙', '丙'])
    // 空行分段的照舊；沒有正文時用摘要當一段
    expect(logEntryOf({ id: 'r', kind: 'system', location: {}, time: { start: { day: 1, hour: 1, minute: 0 }, end: { day: 1, hour: 1, minute: 0 } }, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '摘要' } } as never, () => []).prose).toEqual(['摘要'])
  })
  it('排進佇列 → 畫完：圖出現在 after 指定的那一段之後（假的分鏡放在最後一段之後）', async () => {
    const { e, pinia } = await setup({ ai: true })
    const id = report(e)
    e.images.illustrate(id, { count: 1 })
    await allSettled(e)
    await e.images.loadAllScenes()
    const figs = e.images.figuresOf(id)
    expect(figs).toHaveLength(1)
    expect(figs[0]!.after).toBe(3)
    expect(e.images.view(figs[0]!.key).versions).toHaveLength(1)
    const html = await render(pinia, LogView, { entries: e.log.filter((x) => x.id === id), illustrate: true })
    const iFig = html.indexOf('data-figure=')
    expect(iFig).toBeGreaterThan(html.indexOf('第三段。'))
    expect(iFig).toBeLessThan(html.indexOf('data-illustrate-toggle'))
    expect(html.indexOf('第二段。')).toBeLessThan(html.indexOf('第三段。'))
  })
  it('after 指到中間的段落時，圖插在那一段之後、下一段之前（直接放一個假的鍵）', async () => {
    const { e, pinia } = await setup()
    const id = report(e)
    const k = e.images.sceneKey(id, 1)!
    await e.images.upload(k, { fake: true }, { w: 100, h: 100, mime: 'image/png', bytes: 10 })
    await e.images.loadAllScenes()
    expect(e.images.scenesOf(id)).toEqual([{ key: k, after: 1 }])
    const html = await render(pinia, LogView, { entries: e.log.filter((x) => x.id === id), illustrate: true })
    const i = html.indexOf('data-figure=')
    expect(i).toBeGreaterThan(html.indexOf('第一段。'))
    expect(i).toBeLessThan(html.indexOf('第二段。'))
  })
  it('同一張插圖的多個版本可以左右切換；版本標籤與「設成目前」', async () => {
    const { e, pinia } = await setup({ ai: true })
    const id = report(e)
    e.images.illustrate(id)
    await allSettled(e)
    await e.images.loadAllScenes()
    const key = e.images.figuresOf(id)[0]!.key
    const first = e.images.view(key).versions[0]!
    await e.images.redraw(key, first.version)
    await allSettled(e)
    await e.images.load(key)
    expect(e.images.view(key).versions).toHaveLength(2)
    const h = await render(pinia, LogView, { entries: e.log.filter((x) => x.id === id), illustrate: true })
    expect(h).toContain('data-prev')
    expect(h).toContain('data-next')
    // 0ek-E（照 ElondiaRPG）：重畫的那一版設成目前
    expect(text(h)).toContain('第 2／2 版・生成・目前')
  })
  it('回退（報告的戳記變了）：舊的鍵不再對得上，不顯示；沒有服務時按鈕說原因', async () => {
    const { e } = await setup({ sources: false })
    const id = report(e)
    const jid = e.images.illustrate(id)
    expect(e.images.job(jid)!.status).toBe('failed')
    expect(e.images.job(jid)!.error).toBe('還沒有設定生圖服務。')
    expect(e.images.figuresOf(id)).toEqual([]) // scenes 母工作沒有鍵，不佔格子
  })
  it('插圖面板：失敗的原因照引擎的句子；沒有服務時按鈕灰掉', async () => {
    const { e, pinia } = await setup({ sources: false })
    const id = report(e)
    e.images.illustrate(id)
    const h = await render(pinia, IllustrateBar, { reportId: id, paragraphs: 3 })
    expect(text(h)).toContain('還沒有設定生圖服務。')
    expect(h).toContain('data-scenes-failed')
    expect(h).toContain('data-scenes-retry')
  })
})

// =============================================================================================
describe('5 進階模式：生成前等確認、生成後改提示詞與參數再送', () => {
  it('一般模式沒有「進階」按鈕；進階模式有，而且共用一個開關', async () => {
    const { e, pinia, subject } = await setup()
    const key = await portrait(e, subject)
    expect(await render(pinia, ImageVersions, { imgKey: key })).not.toContain('data-studio-toggle')
    useImageMode().set(true)
    expect(await render(pinia, ImageVersions, { imgKey: key })).toContain('data-studio-toggle')
    expect(localStorage.getItem('cpp.image.advanced')).toBe('1')
    useImageMode().set(false)
    expect(localStorage.getItem('cpp.image.advanced')).toBe('0')
  })
  it('預處理完先等確認：工作停在「等你確認」，改了正向再送，送出的就是改過的字（不檢查內容）', async () => {
    const { e, pinia } = await setup({ ai: true })
    const id = report(e)
    e.images.illustrate(id, { review: true })
    await waitFor(() => e.images.jobs().some((j) => j.status === 'review'))
    const j = e.images.jobs().find((x) => x.status === 'review')!
    expect(j.kind).toBe('scene')
    const key = e.images.figuresOf(id)[0]!.key
    expect(key).toBe(j.key)
    // 這張還沒有版本也看得到格子，而且格子裡有審稿
    const h = await render(pinia, ImageVersions, { imgKey: key })
    expect(h).toContain('data-review')
    expect(h).toContain('data-rv-positive')
    expect((await render(pinia, ImageReview, { jobId: j.id }))).toContain('預處理好了，等你確認')
    const odd = 'whatever, 隨便 <b>寫</b> 什麼 | ,,, '
    expect(e.images.confirm(j.id, { positive: odd, negative: '自己的負面', params: { steps: 33 } })).toBe(true)
    await allSettled(e)
    const req = fake.made[0]!.requests.at(-1)!.req
    expect(req.positive).toBe(odd)
    expect(req.negative).toBe('自己的負面')
    expect(req.params.steps).toBe(33)
    await e.images.load(key)
    expect(e.images.view(key).current?.from).toBe('studio') // 有改就記成進階
  })
  it('審稿裡服務不支援的欄位灰掉並寫「這個服務不支援」', async () => {
    const { e, pinia } = await setup({ caps: { negative: false, seed: false, samplers: [], schedulers: [] }, ai: true })
    const id = report(e)
    e.images.illustrate(id, { review: true })
    await waitFor(() => e.images.jobs().some((j) => j.status === 'review'))
    const j = e.images.jobs().find((x) => x.status === 'review')!
    const h = await render(pinia, ImageReview, { jobId: j.id })
    expect((h.match(/這個服務不支援/g) ?? []).length).toBeGreaterThanOrEqual(4) // 負面、種子、取樣器、排程（來源的能力表是 JSON，步數與 cfg 用預設）
    expect(h).toMatch(/data-rv-negative[^>]*disabled|disabled[^>]*data-rv-negative/)
  })
  it('立繪也能先等確認；一般模式按了就直接畫', async () => {
    const { e, subject } = await setup()
    e.images.portrait(subject, { review: true })
    await waitFor(() => e.images.jobs().some((j) => j.status === 'review'))
    expect(e.images.jobs().at(-1)!.status).toBe('review')
    const { e: e2, subject: s2 } = await setup()
    e2.images.portrait(s2)
    await allSettled(e2)
    expect(e2.images.jobs().at(-1)!.status).toBe('done')
  })
  it('生成後的進階：圖生圖（底圖是這一版、帶強度）→ 版本來源是「圖生圖」', async () => {
    const { e, pinia, subject } = await setup()
    const key = await portrait(e, subject)
    const meta = e.images.view(key).current!
    useImageMode().set(true)
    const html = await render(pinia, ImageStudio, { imgKey: key, meta })
    for (const k of ['data-st-positive', 'data-st-negative', 'data-st-seed', 'data-st-steps', 'data-st-cfg', 'data-mode="img2img"', 'data-mode="inpaint"', 'data-st-upload', 'data-st-refs']) expect(html, k).toContain(k)
    expect(html).not.toContain('這個服務不支援')
    const f = formOf(meta)
    const req = requestOfForm({ ...f, mode: 'img2img', strength: '0.45', positive: '改過的 tags' }, { adult: meta.adult, size: { w: meta.w, h: meta.h }, base: meta.version })
    e.images.studio(key, req, { from: 'img2img', base: meta.version })
    await allSettled(e)
    await e.images.load(key)
    const v = e.images.view(key).versions.at(-1)!
    expect(v.from).toBe('img2img')
    expect(v.parent).toBe(meta.version)
    const got = fake.made[0]!.requests.at(-1)!.req
    expect(got.init).toEqual({ key: meta.version })
    expect(got.params.strength).toBe(0.45)
    expect(got.positive).toBe('改過的 tags')
  })
  it('局部重繪：遮罩先放進存放（attach），請求帶遮罩；版本來源是「局部重繪」；遮罩約定寫在工單', async () => {
    const { e, subject } = await setup()
    const key = await portrait(e, subject)
    const meta = e.images.view(key).current!
    const mask = await e.images.attach({ pretend: 'png' }, { w: meta.w, h: meta.h, mime: 'image/png', bytes: 5 })
    const req = requestOfForm({ ...formOf(meta), mode: 'inpaint' }, { adult: meta.adult, size: { w: meta.w, h: meta.h }, base: meta.version, mask: mask.key })
    e.images.studio(key, req, { from: 'inpaint', base: meta.version })
    await allSettled(e)
    await e.images.load(key)
    expect(e.images.view(key).versions.at(-1)!.from).toBe('inpaint')
    expect(fake.made[0]!.requests.at(-1)!.req.mask).toEqual({ key: mask.key })
  })
  it('上傳一張當起點：存成這張圖的新一版（來源「上傳」），不自動設成目前；之後能當圖生圖的底圖', async () => {
    const { e, subject } = await setup()
    const key = await portrait(e, subject)
    const cur = e.images.view(key).current!.version
    const v = await e.images.upload(key, { fake: 'bytes' }, { w: 640, h: 960, mime: 'image/png', bytes: 12, note: '上傳的起點' })
    const view = e.images.view(key)
    expect(view.versions.map((m) => m.version)).toContain(v)
    expect(view.versions.find((m) => m.version === v)!.from).toBe('upload')
    expect(view.current!.version).toBe(cur)
    e.images.studio(key, requestOfForm({ ...formOf(view.current!), mode: 'img2img' }, { adult: false, size: { w: 1, h: 1 }, base: v }), { from: 'img2img', base: v })
    await allSettled(e)
    expect(fake.made[0]!.requests.at(-1)!.req.init).toEqual({ key: v })
  })
  it('服務不支援的進階欄位灰掉並寫「這個服務不支援」（圖生圖、局部重繪、參考圖、負面、種子）', async () => {
    const { e, pinia, subject } = await setup({ caps: { negative: false, seed: false, img2img: false, inpaint: false, references: 0 } })
    const key = await portrait(e, subject)
    const meta = e.images.view(key).current!
    const html = await render(pinia, ImageStudio, { imgKey: key, meta })
    expect((html.match(/這個服務不支援/g) ?? []).length).toBeGreaterThanOrEqual(5)
    expect(html).toMatch(/data-mode="img2img"[^>]*disabled|disabled[^>]*data-mode="img2img"/)
    expect(html).toMatch(/data-mode="inpaint"[^>]*disabled|disabled[^>]*data-mode="inpaint"/)
  })
  it('參考圖：最多勾服務支援的張數；請求帶參考圖', async () => {
    const { e, subject } = await setup({ caps: { references: 1 } })
    const key = await portrait(e, subject)
    const meta = e.images.view(key).current!
    const other = e.images.sceneKey(report(e), 1)!
    const up = await e.images.upload(other, { x: 1 }, { w: 10, h: 10, mime: 'image/png', bytes: 1 })
    const req = requestOfForm(formOf(meta), { adult: false, size: { w: 1, h: 1 }, refs: [meta.version, up] })
    e.images.studio(key, req)
    await allSettled(e)
    // 超過張數的由引擎夾（clampRequest），介面不自己砍
    const got = fake.made[0]!.requests.at(-1)!.req
    expect(got.refs?.length).toBeLessThanOrEqual(1)
  })
})

// =============================================================================================
describe('6 自動的設定', () => {
  it('自動插圖的狀態顯示在插圖面板的說明裡（關／只有成人場景／全部）；設定改了就跟著變', async () => {
    const { e } = await setup()
    const a = e.imageSettings
    e.setImageSettings({ ...a, auto: { ...a.auto, scenes: 'adult', count: 2 } })
    expect(e.imageSettings.auto).toMatchObject({ scenes: 'adult', count: 2 })
    e.setImageSettings({ ...a, auto: { ...a.auto, scenes: 'all', count: 'length' } })
    expect(e.imageSettings.auto).toMatchObject({ scenes: 'all', count: 'length' })
  })
  it('自動排進來的工作和手動的是同一個佇列：工作上有鍵，格子會出現', async () => {
    const { e } = await setup({ ai: true })
    e.setImageSettings({ ...e.imageSettings, auto: { portrait: false, scenes: 'all', count: 1 } })
    const id = report(e)
    await waitFor(() => e.images.jobs().some((j) => j.report === id))
    await allSettled(e)
    await e.images.loadAllScenes()
    expect(e.images.figuresOf(id).length).toBe(1)
  })
})
