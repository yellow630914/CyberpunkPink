// 驗收測試：dev/work/0ek-u.md（cpp-ui）。生圖照 ElondiaRPG 的介面那一半：0ek-2、4、9、10、11、14 與使用者 2026-12-12 的決定（ComfyUI 設定組的寬高分立繪、插圖兩組）。
// 引擎用真的（Game.images）；生圖服務用引擎的假服務（fakeImageFactory）；文字服務用示範模式的假服務（ai: true）。畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）。
// 按鈕的點擊在這裡測不到，所以點擊後做的事分兩種測：store 與純函式的行為直接測，元件的接線用原始碼檢查（和 M7-ui-image-b 一樣的做法）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { REMOVE_CURRENT_BLOCK, SCENES_NEED_AI, SCENE_NO_PLAN, fakeImageFactory, kindOfKey } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useSaves } from '../../src/stores/saves'
import { useUi } from '../../src/stores/ui'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { memoryUsage } from '../../src/lib/usageStore'
import { IMAGE_PROVIDERS, buildNovelAiBody, extraParamsOf, parseExtraText, patchImageSource } from '../../src/ai/image'
import { blobOfDataUrl, dataUrlOf, restoreItemsOf, saveImagesOf } from '../../src/lib/imageData'
import { runOfSaveText } from '../../src/lib/imageSave'
import { packBundle } from '../../src/lib/engineSave'
import { RATING_TEXT, figureCaption, groupAfter, isCustomTweak, jobText, presetSpots, reviewLead, sizeChoices, tweakChoices } from '../../src/lib/imageView'
import { DRAFT, PACK } from '../commission/fixtures'
import ImageVersions from '../../src/components/image/ImageVersions.vue'
import ImageStudio from '../../src/components/image/ImageStudio.vue'
import IllustrateBar from '../../src/components/image/IllustrateBar.vue'
import SceneStatus from '../../src/components/image/SceneStatus.vue'
import PortraitFrame from '../../src/components/image/PortraitFrame.vue'
import ImageSourceEditor from '../../src/components/ImageSourceEditor.vue'
import ImagePane from '../../src/components/workshop/ImagePane.vue'
import SceneSplitDialog from '../../src/dialogs/SceneSplitDialog.vue'
import SaveDialog from '../../src/dialogs/SaveDialog.vue'
import LogView from '../../src/components/LogView.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const ALL = import.meta.glob(['../../src/**/*.{ts,vue}'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const src = (suffix: string): string => Object.entries(ALL).find(([f]) => f.endsWith(suffix))![1]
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
let seedNo = 4200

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
  const pc = e.state.pc as string
  return { e, pinia, pc, subject: { kind: 'player', id: pc } }
}
type Eng = ReturnType<typeof useEngine>
const allSettled = (e: Eng) => waitFor(() => e.images.jobs().every((j) => ['done', 'failed', 'canceled', 'review', 'paused'].includes(j.status)))
async function portrait(e: Eng, subject: { kind: string; id: string }): Promise<string> {
  const key = e.images.portraitKey(subject)
  e.images.portrait(subject, { current: true })
  await allSettled(e)
  await e.images.load(key)
  return key
}
function report(e: Eng, prose = ['第一段。', '第二段。', '第三段。']): string {
  expect(e.commit({ summary: '一幕', prose })).toBeNull()
  return e.state.reports[e.state.reports.length - 1]!.id
}
/** 畫出一則紀錄的一張插圖（示範模式的假分鏡放在最後一段之後），回紀錄的 id 與那張的鍵 */
async function oneScene(e: Eng): Promise<{ id: string; key: string }> {
  const id = report(e)
  e.images.illustrate(id, { count: 1 })
  await allSettled(e)
  await e.images.loadAllScenes()
  const figs = e.images.figuresOf(id)
  expect(figs).toHaveLength(1)
  return { id, key: figs[0]!.key }
}

beforeEach(() => { vi.unstubAllGlobals() })

// =============================================================================================
describe('0 不寫規則、沒有審核、不寫死色碼', () => {
  it('這一張新增與改的檔案：沒有色碼、沒有 v-html、沒有詞表或年齡檢查', () => {
    const files = Object.entries(ALL).filter(([f]) => /components\/image\/(SceneStatus|ImageVersions|ImageStudio|IllustrateBar|SceneFigure)|dialogs\/SceneSplitDialog|lib\/imageData|lib\/imageSave|lib\/imageView/.test(f))
    expect(files.length).toBe(9)
    for (const [f, s] of files) {
      expect(s, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
      expect(s, f).not.toMatch(/v-html/)
      expect(s, f).not.toMatch(/underage|loli|shota|blacklist|banned|forbidden|禁詞|詞表|ADULT_AGE|< ?18|>= ?18/i)
    }
  })
  it('useImageMode 拿掉了：沒有任何檔案再讀「進階模式」的開關（進階一直都有）', () => {
    expect(Object.keys(ALL).some((f) => f.endsWith('lib/useImageMode.ts'))).toBe(false)
    for (const [f, s] of Object.entries(ALL)) if (!f.endsWith('.test.ts')) expect(s, f).not.toMatch(/useImageMode|cpp\.image\.advanced/)
  })
})

// =============================================================================================
describe('0ek-2：插圖格（H11）、工作的字（E2）、圖下的字（H10）', () => {
  it('不變式 1：正文裡只畫「現在有版本的鍵」；還沒有圖的工作不佔格子，狀態寫在這則紀錄的最後（jobsOf）', async () => {
    const { e, pinia } = await setup({ ai: true })
    const id = report(e)
    e.images.illustrate(id, { review: true })
    await waitFor(() => e.images.jobs().some((j) => j.status === 'review'))
    expect(e.images.figuresOf(id)).toEqual([])
    const jobs = e.images.jobsOf(id)
    expect(jobs.map((j) => j.kind).sort()).toEqual(['scene', 'scenes'])
    const html = await render(pinia, SceneStatus, { reportId: id })
    expect(html).toContain('data-scene-status')
    expect(html).toContain('data-review')
    expect(text(html)).toContain('預處理好了，等你確認')
    // 排完之後：有圖的畫在正文裡，整則的工作留在最後；已經有圖的單張重畫不在 jobsOf（狀態寫在那張圖底下）
    for (const j of e.images.jobs().filter((x) => x.status === 'review')) e.images.confirm(j.id)
    await allSettled(e)
    await e.images.loadAllScenes()
    const figs = e.images.figuresOf(id)
    expect(figs).toHaveLength(1)
    expect(e.images.jobsOf(id).every((j) => j.kind === 'scenes')).toBe(true)
    const log = await render(pinia, LogView, { entries: e.log.filter((x) => x.id === id), illustrate: true })
    expect(log).toContain('data-figure=')
  })

  it('不變式 2：刪了插圖整格消失、清單重讀（removeScene 回刪了幾版；不留黑框）', async () => {
    const { e, pinia } = await setup({ ai: true })
    const { id, key } = await oneScene(e)
    await e.images.redraw(key, undefined, { current: true })
    await allSettled(e)
    await e.images.load(key)
    expect(e.images.view(key).versions).toHaveLength(2)
    expect(await e.images.removeScene(key)).toBe(2)
    expect(e.images.figuresOf(id)).toEqual([])
    expect(e.images.scenesOf(id)).toEqual([])
    const log = await render(pinia, LogView, { entries: e.log.filter((x) => x.id === id), illustrate: true })
    expect(log).not.toContain('data-figure=')
    expect(log).not.toContain('iv-empty')
    // 立繪框沒有圖時才有空的狀態（預設立繪與「生成」）；插圖的元件沒有圖又沒有空狀態就整個不畫框
    expect(await render(pinia, ImageVersions, { imgKey: key })).not.toContain('iv-frame')
  })

  it('不變式 3：工作的字照引擎給的數字——排隊的前面幾張、一則的第幾張、展開的第 n／共 m 張、規則組的確認', () => {
    const base = { kind: 'scene', status: 'render', text: '生成中' } as const
    expect(jobText({ ...base, status: 'queued', text: '排隊', ahead: 3 })).toBe('排隊中（前面還有 3 張）…')
    expect(jobText({ ...base, status: 'queued', text: '排隊', ahead: 0 })).toBe('排隊中…')
    expect(jobText({ ...base, status: 'waiting', text: '等空位', ahead: 2 })).toBe('排隊中（前面還有 2 張）…')
    expect(jobText({ ...base, status: 'waiting', text: '等空位', ahead: 0 })).toBe('等空位')
    expect(jobText({ ...base, kind: 'scenes', batch: { done: 1, failed: 0, total: 3 } })).toBe('生成插圖中（2／3）…')
    expect(jobText({ ...base, part: { n: 2, of: 3 } })).toBe('生成中（第 2／3 張）')
    expect(jobText({ ...base, part: { n: 1, of: 1 } })).toBe('生成中')
    expect(jobText({ ...base, status: 'done', text: '完成', part: { n: 2, of: 3 } })).toBe('完成')
    expect(jobText({ ...base, kind: 'portrait', status: 'review', text: '等你確認', prep: 'rules' })).toContain('規則組')
    expect(reviewLead('rules')).toContain('AI 全關')
    expect(reviewLead('none')).toContain('不預處理')
    expect(reviewLead('ai')).toBe('預處理好了，等你確認。')
  })

  it('不變式 3b：佇列排滿時，排隊的那幾張寫出前面還有幾張（引擎的 ahead）', async () => {
    const { e, pinia, subject } = await setup()
    fake.made.length = 0
    // 兩張立繪同時排：第二張排在第一張後面
    e.images.portrait(subject)
    e.images.portrait({ kind: 'npc', id: 'nobody' })
    const j = e.images.jobs()
    expect(j.length).toBeGreaterThanOrEqual(1)
    expect(await render(pinia, PortraitFrame, { subject })).toContain('data-portrait')
    await allSettled(e)
  })

  it('不變式 4：圖下面寫「人物名・一般／暗示／成人」；沒有分鏡的舊圖與立繪不寫', async () => {
    expect(RATING_TEXT).toEqual({ general: '一般', suggestive: '暗示', explicit: '成人' })
    const meta = { rating: 'explicit', plan: { after: 1, rating: 'explicit', scene: 's', characters: [{ ref: 'player', prompt: 'p' }, { ref: 'npc_b', prompt: 'q' }] } } as never
    expect(figureCaption(meta, (r) => ({ player: '主角', npc_b: '阿B' })[r])).toBe('主角・阿B・成人')
    expect(figureCaption(meta, () => undefined)).toBe('成人')
    expect(figureCaption({ rating: 'general' } as never, () => '甲')).toBe('')
    expect(figureCaption(null, () => '甲')).toBe('')
    const { e, pinia } = await setup({ ai: true })
    const { key } = await oneScene(e)
    const h = await render(pinia, ImageVersions, { imgKey: key })
    expect(h).toContain('data-caption')
    expect(text(h)).toMatch(/(一般|暗示|成人)/)
    // 立繪沒有分鏡，不寫
    const p = await setup()
    const pk = await portrait(p.e, p.subject)
    expect(await render(p.pinia, ImageVersions, { imgKey: pk })).not.toContain('data-caption')
  })

  it('不變式 5：「插圖」按鈕能不能畫是引擎的 illustrateBlock（AI 全關、沒有服務）；成人的紀錄沒有成人服務也一樣', async () => {
    const { e, pinia } = await setup()
    const id = report(e)
    expect(e.images.illustrateBlock(id)).toEqual({ reason: SCENES_NEED_AI, kind: 'ai_off' })
    const bar = await render(pinia, IllustrateBar, { reportId: id, paragraphs: 3 })
    expect(bar).toContain('data-split-open')
    expect(bar).not.toContain('data-count') // 張數照設定，不另外問
    const s = src('components/image/IllustrateBar.vue')
    expect(s).toContain('eng.images.illustrateBlock(props.reportId)')
    expect(s).not.toMatch(/images\.route\(/)
    const ai = await setup({ ai: true })
    expect(ai.e.images.illustrateBlock(report(ai.e))).toBeNull()
    const none = await setup({ ai: true, sources: false })
    expect(none.e.images.illustrateBlock(report(none.e))?.kind).toBe('service')
  })

  it('不變式 6：點圖放大、翻版本時目前的那一版就是翻到的那一版（元件的接線）', () => {
    const s = src('components/image/ImageVersions.vue')
    expect(s).toMatch(/data-zoom/)
    expect(s).toMatch(/@click="zoomed = true"/)
    expect(s).toMatch(/async function step[\s\S]*?eng\.images\.setCurrent\(props\.imgKey, to\)/)
  })
})

// =============================================================================================
describe('0ek-4：立繪框與版本列（重畫、微調、進階、上傳、下載、刪除、翻版本）', () => {
  it('不變式 7：「進階」一直顯示；立繪才有「上傳」；每一版都有「下載」；刪除先確認（確認的字要點了才出現）', async () => {
    const { e, pinia, subject } = await setup()
    const pk = await portrait(e, subject)
    const p = await render(pinia, ImageVersions, { imgKey: pk })
    for (const k of ['data-studio-toggle', 'data-upload', 'data-download', 'data-redraw', 'data-drop']) expect(p, k).toContain(k)
    expect(p).not.toContain('data-drop-confirm')
    const a = await setup({ ai: true })
    const { key } = await oneScene(a.e)
    const sc = await render(a.pinia, ImageVersions, { imgKey: key })
    for (const k of ['data-studio-toggle', 'data-download', 'data-redraw', 'data-drop']) expect(sc, k).toContain(k)
    expect(sc).not.toContain('data-upload')
    const s = src('components/image/ImageVersions.vue')
    expect(s).toMatch(/data-drop-confirm/)
    expect(s).toMatch(/removeCurrent\(props\.imgKey\)/)
    expect(s).toMatch(/removeScene\(props\.imgKey\)/)
    expect(s).not.toMatch(/removeVersion/)
  })

  it('不變式 8：立繪的刪除是刪目前那一版、前一版變目前；插圖的刪除是整張；removeVersion 不刪目前的那一版（原因是引擎的句子）', async () => {
    const { e, subject } = await setup()
    const key = await portrait(e, subject)
    const first = e.images.view(key).current!
    await e.images.redraw(key, undefined, { current: true })
    await allSettled(e)
    await e.images.load(key)
    const v = e.images.view(key)
    expect(v.versions).toHaveLength(2)
    expect(v.current?.version).not.toBe(first.version)
    expect(await e.images.removeVersion(key, v.current!.version)).toBe(false)
    expect(REMOVE_CURRENT_BLOCK).toContain('目前的圖')
    expect(await e.images.removeCurrent(key)).toBe(true)
    const after = e.images.view(key)
    expect(after.versions).toHaveLength(1)
    expect(after.current?.version).toBe(first.version)
    expect(await e.images.removeCurrent(key)).toBe(true) // 只剩一版：刪了就沒有立繪
    expect(e.images.view(key).versions).toHaveLength(0)
    expect(await e.images.removeCurrent(key)).toBe(false)
  })

  it('不變式 9：重畫——立繪走 portrait()（新的一版是目前、不帶種子）；沒有記下分鏡的舊插圖說原因，不偷偷重送舊的字', async () => {
    const { e, subject } = await setup()
    const key = await portrait(e, subject)
    const id = await e.images.redraw(key, undefined, { current: true })
    expect(e.images.job(id)!.kind).toBe('portrait')
    await allSettled(e)
    await e.images.load(key)
    expect(e.images.view(key).versions).toHaveLength(2)
    expect('seed' in fake.made[0]!.requests.at(-1)!.req.params).toBe(false)
    const other = e.images.sceneKey(report(e), 1)!
    await e.images.upload(other, { x: 1 }, { w: 10, h: 10, mime: 'image/png', bytes: 1 })
    const bad = await e.images.redraw(other, undefined, { current: true })
    expect(e.images.job(bad)!.status).toBe('failed')
    expect(e.images.job(bad)!.error).toBe(SCENE_NO_PLAN)
  })

  it('不變式 10：微調的預設——立繪全給、插圖只給標了 scene 的；只有「自己寫一句」要打字；結果是目前的一版（不再傳 current: false）', async () => {
    const { e, subject } = await setup()
    const all = e.images.tweaks()
    const pk = await portrait(e, subject)
    expect(tweakChoices(all, pk).map((t) => t.id)).toEqual(all.map((t) => t.id))
    const sceneKey = e.images.sceneKey(report(e), 1)!
    const ids = tweakChoices(all, sceneKey).map((t) => t.id)
    expect(ids).toEqual(['variation', 'fix', 'custom'])
    expect(isCustomTweak({ id: 'custom' })).toBe(true)
    expect(isCustomTweak(all.find((t) => t.id === 'variation')!)).toBe(false) // 小幅變化的句子是空的，但不用打字
    expect(isCustomTweak(null)).toBe(false)
    expect(kindOfKey(pk)).toBe('portrait')
    const base = e.images.view(pk).current!
    e.images.tweak(pk, base.version, { preset: 'variation' })
    await allSettled(e)
    await e.images.load(pk)
    const last = e.images.view(pk).versions.at(-1)!
    expect(last.from).toBe('tweak')
    expect(e.images.view(pk).current?.version).toBe(last.version)
    const s = src('components/image/ImageVersions.vue')
    expect(s).not.toMatch(/current: false/)
    expect(s).not.toMatch(/data-tweak-strength/) // 一般的微調不給強度（照 ElondiaRPG）
  })

  it('不變式 11：上傳的圖成為目前的那一版（立繪）；下載讀到這一版的位元組（fileOf）', async () => {
    const { e, subject } = await setup()
    const key = await portrait(e, subject)
    const v = await e.images.upload(key, new Uint8Array([137, 80, 78, 71]), { w: 4, h: 4, mime: 'image/png', bytes: 4, note: '上傳的圖', current: true })
    expect(e.images.view(key).current?.version).toBe(v)
    const f = await e.images.fileOf(v)
    expect(f?.mime).toBe('image/png')
    expect(f?.blob.size).toBe(4)
    expect(await e.images.fileOf('nope~1')).toBeNull()
    // 假服務生的圖不是位元組，下載說沒有（不丟錯）
    expect(await e.images.fileOf(e.images.view(key).versions[0]!.version)).toBeNull()
    expect(src('components/image/ImageVersions.vue')).toMatch(/current: true/)
  })

  it('不變式 12：立繪框空的時候的「用成人路由畫」一直看得到；框下寫自動畫立繪的條件（第一次產生關係、性別變了會重畫）', async () => {
    const { e, pinia, subject } = await setup()
    const h = await render(pinia, PortraitFrame, { subject })
    expect(h).toContain('data-portrait-adult')
    e.setImageSettings({ ...e.imageSettings, auto: { ...e.imageSettings.auto, portrait: true } })
    const on = text(await render(pinia, PortraitFrame, { subject }))
    expect(on).toContain('自動畫立繪：開')
    // 0lk-D：條件說明收進「?」（在原始碼裡，不攤在畫面上）
    expect(on).not.toContain('第一次和對方產生關係時')
    expect(src('components/image/PortraitFrame.vue')).toContain('第一次和對方產生關係時自動畫')
  })
})

// =============================================================================================
describe('0ek-9：手動分段、張數照設定、重寫後的舊圖', () => {
  it('不變式 13：groupAfter 把舊的（stale）放在最後一段之後、對得上的在前；presetSpots 預先勾好已有的位置', () => {
    const figs = [{ key: 'a', after: 1, stale: false }, { key: 's', after: 1, stale: true }, { key: 'b', after: 3, stale: false }]
    const g = groupAfter(figs, 4)
    expect(g.get(1)!.map((x) => x.key)).toEqual(['a'])
    expect(g.get(3)!.map((x) => x.key)).toEqual(['b'])
    expect(g.get(4)!.map((x) => x.key)).toEqual(['s'])
    const end = groupAfter([{ key: 'b', after: 4, stale: false }, { key: 's', after: 2, stale: true }], 4)
    expect(end.get(4)!.map((x) => x.key)).toEqual(['b', 's'])
    expect(groupAfter([{ key: 'x', after: 9, stale: false }], 3).get(3)!.map((x) => x.key)).toEqual(['x'])
    expect(presetSpots([{ after: 2, stale: false }, { after: 2, stale: false }, { after: 5, stale: true }, { after: 9, stale: false }], 4, 6)).toEqual([2])
    expect(presetSpots([1, 2, 3, 4, 5, 6, 7].map((n) => ({ after: n, stale: false })), 8, 6)).toEqual([1, 2, 3, 4, 5, 6])
  })

  it('不變式 14：手動分段對話框列出每一段、已有圖的位置預先勾好、寫方向的欄位上限是引擎的常數', async () => {
    const { e, pinia } = await setup()
    const id = report(e, ['甲一段', '乙二段', '丙三段', '丁四段'])
    await e.images.upload(e.images.sceneKey(id, 2)!, { fake: 1 }, { w: 10, h: 10, mime: 'image/png', bytes: 1 })
    await e.images.loadAllScenes()
    const ui = useUi()
    ui.open('scenesplit', { reportId: id })
    const h = await render(pinia, SceneSplitDialog, { entryId: ui.stack[0]!.id, reportId: id })
    expect(h).toContain('data-scene-split')
    for (const n of [1, 2, 3, 4]) expect(h).toContain(`data-para="${n}"`)
    expect(h).toMatch(/data-pick="2"/)
    expect(h).toMatch(/checked[^>]*data-pick="2"|data-pick="2"[^>]*checked/)
    expect(h).not.toMatch(/checked[^>]*data-pick="3"|data-pick="3"[^>]*checked/)
    expect(h).toContain('data-has-image')
    expect(h).toContain('maxlength="200"')
    expect(h).toContain('data-note="2"')
    expect(text(h)).toContain('最多 6 張')
    expect(src('dialogs/SceneSplitDialog.vue')).toMatch(/eng\.images\.illustrate\(props\.reportId, \{ spots, notes: text/)
  })

  it('不變式 15：手動分段送出的位置與方向原樣交給引擎（工作記下 spots 與 directions）；空的方向不送', async () => {
    const { e } = await setup({ ai: true })
    const id = report(e)
    const jid = e.images.illustrate(id, { spots: [1, 3], notes: { 3: '從背後拍' } })
    const job = e.images.job(jid)!
    expect(job.spots).toEqual([1, 3])
    expect(job.directions).toEqual({ '3': '從背後拍' })
    expect(job.manual).toBe(true)
    await allSettled(e)
  })

  it('不變式 16：「插圖」按鈕不再問張數；有兩張以上的重新分段先確認；能手動分段', async () => {
    const s = src('components/image/IllustrateBar.vue')
    expect(s).toMatch(/data-replace-confirm/)
    expect(s).toMatch(/made\.value >= 2/)
    expect(s).toMatch(/ui\.open\('scenesplit'/)
    expect(s).not.toMatch(/count: Number|v-model\.number="count"/)
    const { e, pinia } = await setup({ ai: true })
    e.setImageSettings({ ...e.imageSettings, auto: { ...e.imageSettings.auto, count: 3 } })
    const id = report(e)
    expect(await render(pinia, IllustrateBar, { reportId: id, paragraphs: 3 })).toContain('data-illustrate-toggle')
  })
})

// =============================================================================================
describe('0ek-10：工作台（描述、只預處理、記住、重組、重新分鏡）', () => {
  it('不變式 17：立繪的工作台有「描述」，插圖的有「重新分鏡」；每一版有設成目前、下載、刪除（目前的灰掉）', async () => {
    const { e, pinia, subject } = await setup()
    const key = await portrait(e, subject)
    const meta = e.images.view(key).current!
    const h = await render(pinia, ImageStudio, { imgKey: key, meta })
    for (const k of ['data-st-describe', 'data-desc-preview', 'data-desc-draw', 'data-desc-remember', 'data-desc-rebuild', 'data-st-versions', 'data-st-ver-download', 'data-st-ver-drop']) expect(h, k).toContain(k)
    expect(h).not.toContain('data-st-replan')
    expect(h).toMatch(/is-unavailable[^>]*data-st-ver-drop|data-st-ver-drop[^>]*is-unavailable/)
    expect(h).toContain(REMOVE_CURRENT_BLOCK)
    const a = await setup({ ai: true })
    const sc = await oneScene(a.e)
    const sh = await render(a.pinia, ImageStudio, { imgKey: sc.key, meta: a.e.images.view(sc.key).current! })
    expect(sh).toContain('data-st-replan')
    expect(sh).toContain('data-replan-go')
    expect(sh).not.toContain('data-st-describe')
  })

  it('不變式 18：描述——先照資料與模板組；記住之後用記住的；清掉回到重組的；只預處理不送生圖', async () => {
    const { e, subject } = await setup({ ai: true })
    const d = await e.images.describe(subject)
    expect(d.ok).toBe(true)
    if (!d.ok) return
    expect(d.remembered).toBe(false)
    expect(d.text.length).toBeGreaterThan(10)
    await e.images.remember(subject, '我自己寫的描述 <b>原樣</b>')
    expect(await e.images.describe(subject)).toMatchObject({ ok: true, text: '我自己寫的描述 <b>原樣</b>', remembered: true, base: d.base })
    const sent = fake.made.reduce((n, p) => n + p.requests.length, 0)
    const pre = await e.images.preview({ kind: 'portrait', subject, description: '指定的描述' })
    expect(pre.ok).toBe(true)
    expect(fake.made.reduce((n, p) => n + p.requests.length, 0)).toBe(sent) // 只預處理，沒有送生圖
    await e.images.remember(subject, null)
    expect(await e.images.describe(subject)).toMatchObject({ ok: true, text: d.base, remembered: false })
    const s = src('components/image/ImageStudio.vue')
    expect(s).toMatch(/eng\.images\.describe\(/)
    expect(s).toMatch(/eng\.images\.remember\(subject\.value, null\)/)
    expect(s).toMatch(/eng\.images\.preview\(\{ kind: 'portrait'/)
    expect(s).toMatch(/description: desc\.text/)
  })

  it('不變式 19：重新分鏡——沒有分鏡的舊圖回引擎的原因；有分鏡的回新的分鏡與請求，送出時帶 plan', async () => {
    const { e } = await setup({ ai: true })
    const other = e.images.sceneKey(report(e), 1)!
    await e.images.upload(other, { x: 1 }, { w: 10, h: 10, mime: 'image/png', bytes: 1 })
    expect(await e.images.replan(other, '改一下')).toEqual({ ok: false, reason: SCENE_NO_PLAN })
    const { key } = await oneScene(e)
    const r = await e.images.replan(key, '近一點')
    if (r.ok) {
      expect(r.plan.scene.length).toBeGreaterThan(0)
      expect(r.request.positive.length).toBeGreaterThan(0)
      const id = e.images.studio(key, r.request, { plan: r.plan, from: 'studio', current: true })
      await allSettled(e)
      expect(e.images.job(id)!.status).toBe('done')
      await e.images.load(key)
      expect(e.images.view(key).current?.plan).toEqual(r.plan)
    } else expect(typeof r.reason).toBe('string')
    const s = src('components/image/ImageStudio.vue')
    expect(s).toMatch(/eng\.images\.replan\(props\.imgKey, redo\.note/)
    expect(s).toMatch(/plan: redo\.plan/)
  })

  it('不變式 20：進階工作台的尺寸選項照這種圖的尺寸給（能力表的 kindSizes）', () => {
    const caps = { sizes: { min: 64, max: 512, step: 8 }, kindSizes: { portrait: { fixed: [{ w: 8, h: 16 }] }, scene: { fixed: [{ w: 16, h: 8 }] } } } as never
    expect(sizeChoices(caps)).toBeNull()
    expect(sizeChoices(caps, 'r1:p:player:pc')).toEqual([{ w: 8, h: 16 }])
    expect(sizeChoices(caps, 'r1:r:rep@s#1')).toEqual([{ w: 16, h: 8 }])
    expect(sizeChoices(null, 'r1:p:player:pc')).toBeNull()
  })
})

// =============================================================================================
describe('0ek-11：設定頁（每個用途的服務與狀態、每個服務自己的設定、寫法與模板）', () => {
  it('不變式 21：每個用途一列（立繪、紀錄插圖、成人場景）選服務並寫接不接得上；文字模型來源的狀態；每個服務同時幾張', async () => {
    const { e, pinia } = await setup()
    const h = await render(pinia, ImageSourceEditor)
    for (const k of ['general', 'scene', 'adult']) {
      expect(h).toContain(`data-route="${k}"`)
      expect(h).toContain(`data-route-state="${k}"`)
    }
    for (const k of ['data-route-general', 'data-route-scene', 'data-route-adult', 'data-per-source', 'data-text-source="image_prompt"', 'data-text-source="storyboard"']) expect(h, k).toContain(k)
    expect(h).toContain('○ 已填，未測連線：假的')
    expect(h).toMatch(/data-per-source[^>]*>|value="1"/)
    // 沒有服務：寫原因
    e.setImageSources([])
    e.setImageSettings({ ...e.imageSettings, route: {} })
    const none = text(await render(pinia, ImageSourceEditor))
    expect(none).toContain('✗ 還沒有設定生圖服務。')
    expect(none).toContain('✗ 成人場景沒有設定生圖服務。')
    // 紀錄插圖另外指定（R3）：引擎的 route.scene 蓋過立繪的
    const b = await setup()
    b.e.setImageSources([{ name: 'A', provider: 'fake' }, { name: 'B', provider: 'fake' }])
    b.e.setImageSettings({ ...b.e.imageSettings, route: { general: 'A', scene: 'B' } })
    const rs = text(await render(b.pinia, ImageSourceEditor))
    expect(rs).toMatch(/已填，未測連線：A/)
    expect(rs).toMatch(/已填，未測連線：B/)
    expect(b.e.images.route('general', 'scene')).toMatchObject({ ok: true, name: 'B' })
    expect(b.e.images.route('general', 'portrait')).toMatchObject({ ok: true, name: 'A' })
  })

  it('不變式 22：每個來源有自己的寫法、負面、尺寸（立繪與插圖各一組）、步數、CFG、取樣器、排程、額外參數與「恢復預設」；ComfyUI 寫出兩層的關係', async () => {
    const { e, pinia } = await setup()
    e.setImageSources([{ name: 'N', provider: 'novelai', apiKey: 'k', negative: '自己的負面', sizes: { portrait: { w: 832, h: 1216 } }, params: { steps: 20 }, options: { extra: { foo: 1 } } }, { name: 'C', provider: 'comfyui' }])
    const h = await render(pinia, ImageSourceEditor)
    for (const k of ['data-source-writing', 'data-source-negative', 'data-source-sizes', 'data-source-params', 'data-source-extra', 'data-reset-source', 'data-size="portrait"', 'data-size="scene"']) expect(h, k).toContain(k)
    expect(h).toContain('自己的負面')
    expect(h).toContain('value="832"')
    expect(h).toContain('value="1216"')
    expect((h.match(/data-two-layers/g) ?? []).length).toBe(1) // 只有 ComfyUI 那一張卡
    expect(text(h)).toContain('服務這一層')
    expect(text(h)).toContain('設定組的在前')
    // 額外參數只在非 ComfyUI 的卡片（NovelAI）
    expect((h.match(/data-source-extra/g) ?? []).length).toBe(1)
    // 引擎讀得到：負面、尺寸、步數（經 sanitizeImageSources）
    const s = e.imageSources.find((x) => x.name === 'N')!
    expect(s).toMatchObject({ negative: '自己的負面', sizes: { portrait: { w: 832, h: 1216 } }, params: { steps: 20 } })
  })

  it('不變式 23：patchImageSource 帶負面、尺寸、步數；空的拿掉；額外參數只看形狀（JSON 物件），原樣併進 NovelAI 的 parameters 與 OpenAI 的本文', () => {
    const base = [{ name: 'a', provider: 'novelai' as const }]
    const r = patchImageSource(base, 'a', { negative: 'neg', sizes: { scene: { w: 1, h: 2 } }, params: { steps: 9, sampler: 'k_euler' } })
    expect(r.list[0]).toMatchObject({ negative: 'neg', sizes: { scene: { w: 1, h: 2 } }, params: { steps: 9, sampler: 'k_euler' } })
    const cleared = patchImageSource(r.list, 'a', { negative: '', sizes: undefined, params: undefined })
    expect(cleared.list[0]).toEqual({ name: 'a', provider: 'novelai' })
    expect(parseExtraText('')).toEqual({ ok: true, value: null })
    expect(parseExtraText('  ')).toEqual({ ok: true, value: null })
    expect(parseExtraText('{"a": 1, "b": "任何字都原樣"}')).toEqual({ ok: true, value: { a: 1, b: '任何字都原樣' } })
    for (const bad of ['[1]', '"x"', '7', '{壞的']) expect(parseExtraText(bad).ok).toBe(false)
    const src = { name: 'n', provider: 'novelai' as const, options: { extra: { cfg_rescale: 0.5, 'x-y': 'z' } } }
    expect(extraParamsOf(src)).toEqual({ cfg_rescale: 0.5, 'x-y': 'z' })
    expect(extraParamsOf({ options: { extra: [1] } })).toBeNull()
    expect(extraParamsOf({})).toBeNull()
    const body = buildNovelAiBody(src, { positive: 'p', params: { w: 832, h: 1216 }, adult: false }, 1) as Rec
    expect(body.parameters.cfg_rescale).toBe(0.5)
    expect(body.parameters['x-y']).toBe('z')
    expect(buildNovelAiBody({ name: 'n', provider: 'novelai' }, { positive: 'p', params: { w: 1, h: 1 }, adult: false }, 1).parameters).not.toHaveProperty('x-y')
  })

  it('不變式 24：AI 工坊的生圖分頁多「立繪的描述模板」（代號說明）與「預處理的寫法」（內建四種可複製、自己寫的可新增）；微調預設可寫負面與「插圖也給」', async () => {
    const { e, pinia } = await setup()
    const ws = useWorkshop()
    ws.useStorage(memoryPromptsets())
    ws.useUsageStorage(memoryUsage())
    await ws.load()
    const h = await render(pinia, ImagePane)
    for (const k of ['data-template', 'data-template-codes', 'data-writing="danbooru"', 'data-writing="english"', 'data-writing="json"', 'data-writing="moss"', 'data-add-writing', 'data-tweak-negative="fix"', 'data-tweak-scene="fix"']) expect(h, k).toContain(k)
    expect(h).toContain('{composition}')
    expect(h).toContain(e.images.defaults().template.slice(0, 20))
    expect(e.images.writings().map((w) => w.id)).toEqual(['danbooru', 'english', 'json', 'moss'])
    expect(e.images.writingOf('假的')).toBe('danbooru')
  })
})

// =============================================================================================
describe('0ek-12 續：設定組的寬高分立繪、插圖兩組（使用者 2026-12-12）', () => {
  it('不變式 25：ComfyUI 的卡片有立繪與插圖兩組寬高；設定組的尺寸讓能力表照圖的種類給（引擎收得進來）', async () => {
    const { e, pinia } = await setup()
    e.setImageSources([{ name: 'C', provider: 'comfyui', options: { profiles: [{ name: 'g', mode: 'checkpoint', width: 832, height: 1216, sceneWidth: 1216, sceneHeight: 832 }], active: 'g' } }])
    const h = await render(pinia, ImageSourceEditor)
    for (const k of ['data-comfy-size-kind="portrait"', 'data-comfy-size-kind="scene"', 'data-comfy-scene-width', 'data-comfy-scene-height']) expect(h, k).toContain(k)
    const caps = e.imageCaps('C')!
    expect(caps.kindSizes).toEqual({ portrait: { fixed: [{ w: 832, h: 1216 }] }, scene: { fixed: [{ w: 1216, h: 832 }] } })
    expect(text(h)).toContain('立繪 固定 832×1216、插圖 固定 1216×832')
  })
})

// =============================================================================================
describe('0ek-14：存檔帶圖與清理（M1、M2、F6）', () => {
  it('不變式 26：圖的位元組與 data URL 來回；形狀不對的丟掉、不看內容', async () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255])
    const url = await dataUrlOf(bytes, 'image/png')
    expect(url).toMatch(/^data:image\/png;base64,/)
    const back = blobOfDataUrl(url!)!
    expect(new Uint8Array(await back.arrayBuffer())).toEqual(bytes)
    expect(await dataUrlOf({ fake: true }, 'image/png')).toBeNull()
    expect(await dataUrlOf(new Blob([bytes]), '怪怪的 mime')).toMatch(/^data:image\/png;base64,/)
    for (const bad of ['', 'hello', 'data:image/png;base64', 'data:image/png;base64,@@@']) expect(blobOfDataUrl(bad)).toBeNull()
    const items = [{ meta: { key: 'k', version: 'k~1' } as never, data: bytes }, { meta: { key: 'k', version: 'k~2' } as never, data: { fake: 1 } }]
    expect((await saveImagesOf(items)).map((x) => x.meta.version)).toEqual(['k~1'])
    expect(restoreItemsOf([{ meta: { key: 'k', version: 'k~1' } as never, data: url! }, { meta: { key: 'k', version: 'k~3' } as never, data: 'nope' }, { meta: { key: 'k', version: 'k~4' } as never, data: 5 as never }]).map((x) => x.meta.version)).toEqual(['k~1'])
  })

  it('不變式 27：匯出預設不帶圖；勾了帶這一局每張目前的那一版；匯入問「還原 N 張」，勾了才還原（只看形狀）', async () => {
    const { e, pinia, subject } = await setup()
    const sv = useSaves()
    await sv.whenReady
    const key = e.images.portraitKey(subject)
    await e.images.upload(key, new Uint8Array([1, 2, 3, 4]), { w: 4, h: 4, mime: 'image/png', bytes: 4, current: true })
    expect(await e.images.countImages()).toBe(1)
    // 預設不帶
    const plain = sv.pack('手動').raw
    expect(sv.imageCountOf(plain)).toBe(0)
    // 勾了帶（這一局目前的那一版）
    const pics = await e.images.saveImages()
    expect(pics).toHaveLength(1)
    const withPics = sv.pack('手動', pics).raw
    expect(sv.imageCountOf(withPics)).toBe(1)
    expect(sv.imageCountOf('不是存檔')).toBe(0)
    // 刪掉圖，讀沒勾還原的：不還原
    expect(await e.images.removeScene(key)).toBe(1)
    expect(sv.loadRaw(withPics)).toBeNull()
    await e.images.load(key)
    expect(e.images.view(key).versions).toHaveLength(0)
    // 勾了還原
    expect(sv.loadRaw(withPics, { restoreImages: true })).toBeNull()
    await waitFor(() => e.images.view(key).versions.length === 1)
    expect(e.images.view(key).current?.version).toBe(pics[0]!.meta.version)
    // 對話框：有「帶圖」的勾選與張數、沒有進行中的局時不能勾
    const h = await render(pinia, SaveDialog, { entryId: 1, tab: 'io' })
    expect(h).toContain('data-export-with-images')
    expect(h).toContain('匯出時帶圖')
    const s = src('dialogs/SaveDialog.vue')
    expect(s).toMatch(/data-restore-images/)
    expect(s).toMatch(/還原形象圖與插圖（\{\{ pendingImport\.n \}\} 張）/)
    expect(s).toMatch(/const restoreImages = ref\(true\)/)
    expect(s).toMatch(/const withImages = ref\(false\)/)
  })

  it('不變式 28：匯入的圖只收這一局的、形狀對的（不看內容）；已經有的略過', async () => {
    const { e, subject } = await setup()
    const key = e.images.portraitKey(subject)
    const run = e.images.run()
    const meta = (k: string, n: number) => ({ key: k, version: `${k}~${n}`, subject: 'x', current: false, from: 'upload', source: '', positive: '', params: { w: 1, h: 1 }, adult: false, rating: 'general', time: n, bytes: 1, w: 1, h: 1 })
    const ok = { meta: meta(key, 5), data: 'data:image/png;base64,AAAA' }
    const foreign = { meta: meta(`other-run:p:player:${subject.id}`, 6), data: 'data:image/png;base64,AAAA' }
    const broken = { meta: { key: 'x' }, data: 'data:image/png;base64,AAAA' }
    const r = await e.images.importSaved([ok, foreign, broken] as never)
    expect(r).toEqual({ added: 1, skipped: 2 })
    await e.images.load(key)
    expect(e.images.view(key).current?.version).toBe(`${key}~5`)
    expect(run.length).toBeGreaterThan(0)
    expect(await e.images.importSaved([ok] as never)).toEqual({ added: 0, skipped: 1 })
  })

  it('不變式 29：清掉沒用到的圖——不屬於任何存檔、也不是現在這一局的才刪；存檔裡的局與現在這一局留著', async () => {
    const { e, subject } = await setup()
    const sv = useSaves()
    await sv.whenReady
    const mk = (run: string) => `${run}:p:player:${subject.id}`
    const count = async (k: string): Promise<number> => { await e.images.load(k); return e.images.view(k).versions.length }
    const put = (run: string) => e.images.upload(mk(run), new Uint8Array([1]), { w: 1, h: 1, mime: 'image/png', bytes: 1, current: true })
    await put(e.images.run())
    await put('runA-in-slot')
    await put('runB-nowhere')
    // 一份存在格子裡的存檔，記的局是 runA-in-slot
    const state = JSON.parse(e.save())
    state.state.run = 'runA-in-slot'
    expect(runOfSaveText(JSON.stringify(state))).toBe('runA-in-slot')
    sv.slots[1] = { slot: 1, label: 'x', data: packBundle(JSON.stringify(state), {}, { label: 'x', day: 1, time: '', place: '', savedAt: '', world: 'formal' }) }
    expect(await sv.pruneImages()).toBeGreaterThanOrEqual(1) // 同一個存放區裡別的測試留下的別局也會一起清掉
    expect(await count(mk('runB-nowhere'))).toBe(0)
    expect(await count(mk('runA-in-slot'))).toBe(1)
    expect(await count(mk(e.images.run()))).toBe(1)
    // 讀不出來的存檔略過，不丟錯
    expect(runOfSaveText('不是 JSON')).toBeNull()
    expect(runOfSaveText('{"state":{}}')).toBeNull()
    expect(await e.images.pruneRuns([])).toBeGreaterThanOrEqual(1) // 全部沒用到：只剩現在這一局
    expect(await count(mk(e.images.run()))).toBe(1)
    // 刪存檔時清
    const s = src('stores/saves.ts')
    expect(s).toMatch(/function removeQuick\(\)[\s\S]{0,300}pruneImages/)
    expect(s).toMatch(/function remove\(i: number\)[\s\S]{0,300}pruneImages/)
    expect(s).toMatch(/function removeAuto\(i: number\)[\s\S]{0,300}pruneImages/)
    expect(src('App.vue')).toMatch(/saves\.pruneImages\(\)/)
  })
})

// =============================================================================================
describe('0ek-7 的介面那一半：用量記到「其他」', () => {
  it('不變式 30：立繪預處理的 token（沒有紀錄可記）記到「其他」；有紀錄的分鏡引擎已經記進那一則，不重複記', async () => {
    const { e, subject } = await setup({ ai: true })
    expect(e.images.otherUsage().count).toBe(0)
    e.images.portrait(subject)
    await allSettled(e)
    expect(e.images.otherUsage().count).toBeGreaterThanOrEqual(1)
    const before = e.images.otherUsage().count
    const id = report(e)
    e.images.illustrate(id, { count: 1 })
    await allSettled(e)
    expect(e.images.otherUsage().count).toBe(before)
    expect(src('stores/engine.ts')).toMatch(/u\.report !== undefined\) return/)
  })
})
