// 驗收測試：dev/work/0ip-i.md 第三節（cpp-ui）。生圖介面返工：放大與進階在最上層、Esc 只關它、「>」灰掉、下載檔名、設定頁的字、
// 失敗訊息寫第幾張並指向設定、只預處理能送出、重新分鏡有進行中、雙人插圖微調說原因、「知道了」、預處理記進用量帳、自訂流程不接 LoRA 觸發詞。
// 做法同 0ek-u-image-ui：引擎用真的、生圖服務用假的、畫面用伺服器端渲染檢查；按鈕的點擊後做的事用 store、純函式、原始碼檢查。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { fakeImageFactory } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryUsage } from '../../src/lib/usageStore'
import { IMAGE_PROVIDERS } from '../../src/ai/image'
import { promptPrefix, defaultComfyProfile } from '../../src/ai/image/comfyProfile'
import { imageFileName, safeFileName } from '../../src/lib/fileDownload'
import { failLead } from '../../src/lib/imageView'
import { jobTitle } from '../../src/lib/imageQueueView'
import { connectionHint } from '../../src/ai/providers/connectionHint'
import { DRAFT, PACK } from '../commission/fixtures'
import ImageVersions from '../../src/components/image/ImageVersions.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const ALL = import.meta.glob(['../../src/**/*.{ts,vue}'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const src = (suffix: string): string => Object.entries(ALL).find(([f]) => f.endsWith(suffix))![1]
type Rec = Record<string, any>
type Pinia = ReturnType<typeof createPinia>
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), map: m } }
async function render(pinia: Pinia, comp: Component, props: Rec = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const waitFor = async (fn: () => boolean, ms = 3000): Promise<void> => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('等不到'); await new Promise((r) => setTimeout(r, 5)) } }
let seedNo = 5200
async function setup(o: { caps?: Rec; ai?: boolean } = {}) {
  vi.stubGlobal('localStorage', mem())
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  const pinia = createPinia()
  setActivePinia(pinia)
  ;(IMAGE_PROVIDERS as Rec).fake = fakeImageFactory()
  const e = useEngine()
  e.setImageSources([{ name: '假的', provider: 'fake', ...(o.caps ? { options: { caps: o.caps } } : {}) }])
  e.setImageSettings({ ...e.imageSettings, route: { general: '假的', adult: '假的' } })
  e.newGame({ seed: seedNo++, testContent: [PACK] })
  e.setAi({ useAi: o.ai === true })
  expect(e.createCharacter(DRAFT)).toEqual([])
  return { e, pinia, pc: e.state.pc as string, subject: { kind: 'player', id: e.state.pc as string } }
}
type Eng = ReturnType<typeof useEngine>
const allSettled = (e: Eng) => waitFor(() => e.images.jobs().every((j) => ['done', 'failed', 'canceled', 'review', 'paused'].includes(j.status)))
beforeEach(() => { vi.unstubAllGlobals() })

describe('放大與進階工作台在最上層（0ip-I）', () => {
  it('放大 Teleport 到 body、Esc 只關放大；進階工作台也在最上層的視窗裡，Esc 只收它', () => {
    const v = src('components/image/ImageVersions.vue')
    expect(v).toMatch(/<Teleport to="body">\s*<Overlay v-if="zoomed && url" class="iv-zoom" close-on="any"/)
    expect(v).toMatch(/<Teleport to="body"><Overlay v-if="studioOpen" class="iv-st-ov" close-on="click"/)
    // Esc 在共用的薄底：捕獲階段、吃掉、只有最上面那一層接
    const o = src('components/Overlay.vue')
    expect(o).toMatch(/addEventListener\('keydown', onKey, true\)/)
    expect(o).toMatch(/e\.stopPropagation/)
    // 放大比自由行動列、toast 都高
    expect(v).toMatch(/\.iv-zoom \{[^}]*z-index: calc\(var\(--z-toast\) \+ 10\)/)
    const s = src('components/image/ImageStudio.vue')
    expect(s).toMatch(/max-height: calc\(100dvh/)
    // 沒有寫死的色碼
    expect(v + s).not.toMatch(/#[0-9a-fA-F]{3,8}\b(?![0-9a-zA-Z-])/)
  })
  it('版本的「›」在最後一版、「‹」在第一版標 aria-disabled', async () => {
    const { e, pinia, subject } = await setup()
    const key = e.images.portraitKey(subject)
    e.images.portrait(subject, { current: true })
    await allSettled(e)
    e.images.portrait(subject, { current: true })
    await allSettled(e)
    await e.images.load(key)
    expect(e.images.view(key).versions.length).toBe(2)
    const h = await render(pinia, ImageVersions, { imgKey: key })
    expect(h).toMatch(/data-next[^>]*aria-disabled="true"|aria-disabled="true"[^>]*data-next/)
    expect(h).not.toMatch(/data-prev[^>]*aria-disabled="true"|aria-disabled="true"[^>]*data-prev/)
  })
})

describe('下載檔名帶名字與副檔名（0ip-I）', () => {
  it('imageFileName：名字、種類、版本、副檔名；不能出現在檔名的字換掉', () => {
    expect(imageFileName({ kind: 'portrait', name: '露', seq: 3, mime: 'image/jpeg' })).toBe('露-立繪-v3.jpeg')
    expect(imageFileName({ kind: 'scene', seq: 7, mime: 'image/png' })).toBe('插圖-v7.png')
    expect(imageFileName({ kind: 'scene', name: 'a/b:c', seq: 1 })).toBe('a-b-c-插圖-v1.png')
    expect(safeFileName('  ..  ')).toBe('download')
  })
  it('下載都走 saveFile：<a> 放進頁面再點、網址留 30 秒', () => {
    const f = src('lib/fileDownload.ts')
    expect(f).toMatch(/document\.body\.appendChild\(a\)/)
    expect(f).toMatch(/30_000/)
    for (const file of ['components/image/ImageVersions.vue', 'components/image/ImageStudio.vue', 'dialogs/SaveDialog.vue']) {
      expect(src(file)).toMatch(/saveFile\(/)
      expect(src(file)).not.toMatch(/\.download = /)
    }
  })
})

describe('設定頁的字（0ip-I）', () => {
  it('「接得上」改成「已填，未測連線」，不再打勾；說明文字沒有 IndexedDB 與進階模式', () => {
    const s = src('components/ImageSourceEditor.vue')
    expect(s).toContain('已填，未測連線')
    expect(s).not.toMatch(/✓ /)
    expect(s).not.toContain('IndexedDB')
    expect(s).toContain('匯出存檔時可以勾「帶圖」')
    expect(src('components/workshop/ImagePane.vue')).not.toContain('進階模式')
    expect(src('components/image/ComfyPanel.vue')).not.toContain('進階模式')
  })
  it('ComfyUI 的金鑰旁的「?」有字（說明一般不用填）', () => {
    expect(src('components/ImageSourceEditor.vue')).toMatch(/s\.provider === 'comfyui' \? 'ComfyUI 是你自己機器上的服務，一般不用金鑰/)
  })
  it('連不到本機的服務：先說服務有沒有開、網址與埠，再說 CORS', () => {
    const t = connectionHint('http://127.0.0.1:8188', 'https:')
    expect(t.indexOf('服務有沒有開')).toBeGreaterThanOrEqual(0)
    expect(t.indexOf('服務有沒有開')).toBeLessThan(t.indexOf('CORS'))
  })
})

describe('失敗訊息與佇列（0ip-I）', () => {
  it('失敗寫第幾張；佇列的微調、進階列由鍵認出是誰的圖', () => {
    expect(failLead({ part: { n: 2, of: 3 } })).toBe('第 2／3 張：')
    expect(failLead({})).toBe('')
    expect(failLead({ part: { n: 1, of: 1 } })).toBe('')
    const nameOf = (_k: string, id: string): string | undefined => (id === 'pc' ? '露' : undefined)
    expect(jobTitle({ kind: 'tweak', key: 'rrun:p:player:pc' }, nameOf)).toBeTruthy()
    const s = src('components/image/SceneStatus.vue')
    expect(s).toMatch(/failLead\(j\)/)
    expect(s).toMatch(/data-scenes-ack/)
    expect(src('components/image/ImageQueuePanel.vue')).toMatch(/data-ack/)
    expect(src('components/image/ImageVersions.vue')).toMatch(/data-open-settings/)
  })
  it('「知道了」：引擎清掉那一筆已結束的工作；沒結束的清不掉', async () => {
    const { e, subject } = await setup()
    const id = e.images.portrait(subject, { current: true })
    expect(e.images.clearJob(id)).toBe(false)
    await allSettled(e)
    expect(e.images.clearJob(id)).toBe(true)
    expect(e.images.jobs().some((j) => j.id === id)).toBe(false)
  })
})

describe('工作台與微調（0ip-I）', () => {
  it('只預處理的結果有「用這個送出」「帶進正向欄」；重新分鏡進行中按鈕寫整理中並灰掉', () => {
    const s = src('components/image/ImageStudio.vue')
    expect(s).toMatch(/data-desc-send/)
    expect(s).toMatch(/data-desc-bring/)
    expect(s).toMatch(/function sendPrepared[\s\S]*eng\.images\.studio\(props\.imgKey, it\.request/)
    expect(s).toMatch(/redo\.busy \? '整理中…' : '重新分鏡'/)
    expect(s).toMatch(/data-replan-busy/)
  })
  it('服務不支援圖生圖時，微調鈕留著、灰掉並寫原因；插圖的路由照紀錄插圖那一條查', async () => {
    const { e, pinia, subject } = await setup({ caps: { img2img: false } })
    const key = e.images.portraitKey(subject)
    e.images.portrait(subject, { current: true })
    await allSettled(e)
    await e.images.load(key)
    const h = await render(pinia, ImageVersions, { imgKey: key })
    expect(h).toContain('data-tweak-off')
    expect(h).not.toContain('data-tweak-toggle')
    expect(src('components/image/ImageVersions.vue')).toMatch(/eng\.images\.route\([^)]*kind\.value === 'scene' \? 'scene' : 'portrait'\)/)
  })
})

describe('預處理記進 AI 工坊用量帳（0ip-I）', () => {
  it('立繪預處理每次請求記一筆（任務 image_prompt）；用量帳的任務名查得到', async () => {
    const { e, subject } = await setup({ ai: true })
    const ws = useWorkshop()
    ws.useUsageStorage(memoryUsage())
    await ws.loadUsage()
    const before = ws.usage.length
    e.images.portrait(subject, { current: true })
    await allSettled(e)
    const rows = ws.usage.slice(before).filter((r) => r.task === 'image_prompt')
    expect(rows.length).toBeGreaterThanOrEqual(1)
    expect(rows[0]!.input + rows[0]!.output).toBeGreaterThan(0)
    expect(rows[0]!.trial).toBe(false)
  })
})

describe('自訂流程不接 LoRA 觸發詞（LoRA 區塊不顯示，兩者一致；0ip-I）', () => {
  it('內建模式接觸發詞，自訂流程只剩固定前綴', () => {
    const base = { ...defaultComfyProfile(), prefix: 'masterpiece', loras: [{ name: 'a.safetensors', strength: 1, on: true, trigger: 'trig_a' }] }
    expect(promptPrefix({ ...base, mode: 'checkpoint' as never })).toBe('masterpiece, trig_a')
    expect(promptPrefix({ ...base, mode: 'custom' as never })).toBe('masterpiece')
    expect(src('components/image/ComfyPanel.vue')).toMatch(/data-comfy-custom-lora/)
  })
})
