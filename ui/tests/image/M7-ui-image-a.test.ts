// 驗收測試：dev/work/M7-ui-image-a.md（cpp-ui）。AI 工坊的生圖分頁接引擎、佇列面板。
// 引擎用真的（allFeatures、Game.images）；生圖服務用引擎的假服務（fakeImageFactory）；AI 關著（預處理走規則的退路）。畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { fakeImageFactory } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useWorkshop } from '../../src/stores/workshop'
import { memoryPromptsets } from '../../src/lib/promptStore'
import { memoryUsage } from '../../src/lib/usageStore'
import { IMAGE_PROVIDERS } from '../../src/ai/image'
import { IMAGE_QUEUE_KEY } from '../../src/ai/image/persist'
import { CELLS, changedCells, hasCell, patchCell, resetCells } from '../../src/lib/imagePromptEdit'
import { actionsOf, draggable, jobTitle, reportLabel, toDiscard, unfinished } from '../../src/lib/imageQueueView'
import { DRAFT, PACK } from '../commission/fixtures'
import ImagePane from '../../src/components/workshop/ImagePane.vue'
import ImageQueuePanel from '../../src/components/image/ImageQueuePanel.vue'
import ImageQueueDialog from '../../src/dialogs/ImageQueueDialog.vue'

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
const rowOf = (html: string, id: string): string => { const i = html.indexOf(`data-job="${id}"`); const rest = html.slice(i + 10); const j = rest.indexOf('data-job='); return html.slice(i, j < 0 ? undefined : i + 10 + j) }
const waitFor = async (fn: () => boolean, ms = 2000): Promise<void> => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error('等不到'); await new Promise((r) => setTimeout(r, 5)) } }

let fake: ReturnType<typeof fakeImageFactory>

async function setup(o: { review?: boolean } = {}) {
  vi.stubGlobal('localStorage', mem())
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  const pinia = createPinia()
  setActivePinia(pinia)
  fake = fakeImageFactory()
  ;(IMAGE_PROVIDERS as Rec).fake = fake
  const e = useEngine()
  e.setImageSources([{ name: '假的', provider: 'fake' }])
  e.setImageSettings({ ...e.imageSettings, route: { general: '假的', adult: '假的' }, ...(o.review ? { review: true } : {}) })
  e.newGame({ seed: 7, testContent: [PACK] })
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const ws = useWorkshop()
  ws.useStorage(memoryPromptsets())
  ws.useUsageStorage(memoryUsage())
  await ws.load()
  const pc = e.state.pc as string
  return { e, ws, pinia, pc }
}
const provider = () => fake.made[0]!

beforeEach(() => { vi.unstubAllGlobals() })

// =============================================================================================
describe('0 假資料拿掉、不寫規則、沒有審核', () => {
  it('lorebook.ts 與它的 IMAGE_DEFAULTS、LOCKED_NEGATIVE 不在了；介面沒有任何引用', () => {
    expect(Object.keys(ALL).some((f) => f.endsWith('lib/lorebook.ts'))).toBe(false)
    for (const [f, src] of Object.entries(ALL)) {
      if (f.endsWith('.test.ts')) continue
      expect(src, f).not.toMatch(/LOCKED_NEGATIVE|IMAGE_ROUTES|lib\/lorebook|lineDiff/)
      if (!f.endsWith('stores/engine.ts')) expect(src, f).not.toMatch(/IMAGE_DEFAULTS/)
    }
  })
  it('新的元件不寫死色碼、不寫詞表檢查或年齡檢查（H5 只在引擎）', () => {
    const mine = Object.entries(ALL).filter(([f]) => /components\/image\/|ImagePane|ImageQueueDialog|imageQueueView|imagePromptEdit/.test(f))
    expect(mine.length).toBeGreaterThanOrEqual(5)
    for (const [f, src] of mine) {
      expect(src, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
      expect(src, f).not.toMatch(/underage|loli|shota|blacklist|banned|forbidden|禁詞|詞表|ADULT_AGE|< ?18|>= ?18/i)
    }
    // 唯一的例外（使用者 2026-12-04，M7-user-1204-fixes 第 3 項）：ImagePane 的 MIN_AGE_BAND 只決定要不要顯示
    // 「年齡段要 18 以上」那一句提示（data-age-note），不擋、不改、不刪草稿；收不收仍是引擎的 tags.age 清理。
    const pane = mine.find(([f]) => /ImagePane/.test(f))![1]
    expect(pane).toMatch(/const MIN_AGE_BAND = 18/)
    expect(pane).toMatch(/data-age-note/)
    expect(pane.match(/MIN_AGE_BAND/g)!.length).toBe(2) // 宣告一次、belowBand 用一次，沒有拿去過濾
  })
})

// =============================================================================================
describe('1 提示詞格子的編輯（lib/imagePromptEdit）：只寫和預設不一樣的格子', () => {
  const D = { style: 'neon', styles: [{ id: 'neon', name: 'N', text: 'a' }], tags: { body: '', pov: 'p', places: {}, place: 'x', facts: {}, age: [] }, negative: { general: 'g', adult: 'a' }, tweaks: [], sizes: { portrait: { w: 1, h: 2 }, scene: { w: 3, h: 4 } } }
  it('改了才有、改回預設就拿掉（連空的上一層）', () => {
    const a = patchCell(undefined, D, 'negative.general', 'lowres')
    expect(a).toEqual({ negative: { general: 'lowres' } })
    expect(hasCell(a, 'negative.general')).toBe(true)
    expect(hasCell(a, 'negative.adult')).toBe(false)
    const b = patchCell(a, D, 'negative.adult', '自己的')
    expect(b).toEqual({ negative: { general: 'lowres', adult: '自己的' } })
    expect(patchCell(b, D, 'negative.general', 'g')).toEqual({ negative: { adult: '自己的' } })
    expect(patchCell(a, D, 'negative.general', 'g')).toBeUndefined()
    expect(changedCells(b)).toEqual(['negative.general', 'negative.adult'].filter((c) => CELLS.includes(c as never)))
  })
  it('不動傳進來的原物件；全部恢復預設時任務的規則（rules）留著', () => {
    const raw = { style: 'x', rules: { image_prompt: { role: '我的' } } }
    const copy = JSON.stringify(raw)
    patchCell(raw, D, 'style', 'neon')
    expect(JSON.stringify(raw)).toBe(copy)
    expect(resetCells(raw)).toEqual({ rules: { image_prompt: { role: '我的' } } })
    expect(resetCells({ style: 'x' })).toBeUndefined()
  })
  it('不判斷內容：任何字串都原樣寫進格子', () => {
    const odd = 'x, y, <any text 隨便寫>'
    expect(patchCell(undefined, D, 'tags.body', odd)).toEqual({ tags: { body: odd } })
  })
})

describe('2 佇列面板的整理（lib/imageQueueView）', () => {
  it('每種狀態的按鈕與能不能拖；還沒做完的數字', () => {
    expect(actionsOf('failed')).toEqual(['retry', 'retryFresh'])
    expect(actionsOf('review')).toContain('confirm')
    expect(actionsOf('render')).toEqual(['cancel'])
    expect(actionsOf('done')).toEqual([])
    expect(draggable('queued')).toBe(true)
    expect(draggable('paused')).toBe(true)
    expect(draggable('render')).toBe(false)
    const jobs = [{ id: 'j1', status: 'queued' }, { id: 'j2', status: 'done' }, { id: 'j3', status: 'paused' }, { id: 'j4', status: 'failed' }] as never[]
    expect(unfinished(jobs)).toBe(2)
    expect(toDiscard(jobs)).toEqual(['j1', 'j3'])
    expect(jobTitle({ kind: 'portrait', subject: { kind: 'player', id: 'a1' } }, () => '小麥')).toBe('立繪・小麥')
    // 0g3 J5：不露內部的紀錄 id；查得到就寫時間、地點與摘要的開頭，查不到寫「一則紀錄」
    expect(jobTitle({ kind: 'scene', report: 'r3' }, () => undefined)).toBe('插圖・一則紀錄')
    expect(jobTitle({ kind: 'scene', report: 'r35' }, () => undefined, () => '第 2 天 14:20 天井市場「阿蓮雜貨：做完了。」')).toBe('插圖・第 2 天 14:20 天井市場「阿蓮雜貨：做完了。」')
    expect(jobTitle({ kind: 'portrait', subject: { kind: 'npc', id: 'n7' } }, () => undefined)).toBe('立繪・這個人物')
    expect(reportLabel({ time: '第 2 天 14:20', place: '天井市場', summary: '阿蓮雜貨：做完了。拿到：現金 72，還有很長很長很長的一句話' })).toBe('第 2 天 14:20 天井市場「阿蓮雜貨：做完了。拿到：現金 7…」')
    expect(reportLabel({ time: '第 2 天 14:20', place: '' })).toBe('第 2 天 14:20')
  })

  it('0g3 J6：分鏡（scenes）失敗或取消時沒有「重新預處理」，其他種類照舊', () => {
    expect(actionsOf('failed', 'scenes')).toEqual(['retry'])
    expect(actionsOf('canceled', 'scenes')).toEqual(['retry'])
    expect(actionsOf('failed', 'scene')).toEqual(['retry', 'retryFresh'])
    expect(actionsOf('failed', 'portrait')).toEqual(['retry', 'retryFresh'])
    expect(actionsOf('queued', 'scenes')).toEqual(['pause', 'cancel'])
  })
})

// =============================================================================================
describe('3 生圖分頁（引擎的預設、路由唯讀、試預處理不送生圖）', () => {
  it('分頁畫引擎的預設：畫風、標籤對照的鍵、負面提示詞（沒有鎖、沒有年齡的字）、微調、尺寸', async () => {
    const { e, pinia } = await setup()
    const html = await render(pinia, ImagePane)
    const d = e.images.defaults()
    for (const s of d.styles) expect(html).toContain(`data-style="${s.id}"`)
    expect(html).toContain('data-fact="look.body')
    expect(html).toContain('data-negative-general')
    expect(html).toContain(d.negative.general)
    expect(html).not.toMatch(/鎖住|只能往後加/)
    for (const t of d.tweaks) expect(html).toContain(`data-tweak="${t.id}"`)
    expect(html).toContain('data-size="portrait"')
    expect(html).toContain(String(d.sizes.portrait.w))
    // 任務頁的連結、H5 那一句是引擎的常數
    expect(html).toContain('data-goto-task="image_prompt"')
    expect(html).toContain('data-goto-task="storyboard"')
    expect(text(html)).toContain('所有人物都是成年人')
  })

  it('路由唯讀：照設定指到來源；沒設就是引擎的原因句', async () => {
    const { e, pinia } = await setup()
    let html = await render(pinia, ImagePane)
    expect(html).toMatch(/data-route="general"[^]*?假的/)
    expect(html).toMatch(/data-route="adult"[^]*?假的/)
    e.setImageSettings({ ...e.imageSettings, route: { general: '假的' } })
    html = await render(pinia, ImagePane)
    expect(text(html)).toContain('成人場景沒有設定生圖服務。')
    e.setImageSources([])
    html = await render(pinia, ImagePane)
    expect(text(html)).toContain('還沒有設定生圖服務。')
  })

  it('草稿裡改的格子：存下來之後引擎的提示詞變了，頁面讀得到；沒改的格子還是預設', async () => {
    const { e, ws, pinia } = await setup()
    const base = e.images.prompts()
    const next = patchCell(ws.draft.image, e.images.defaults(), 'negative.general', '我自己的負面, 隨便寫')
    ws.edit((s) => ({ ...s, image: next }))
    expect(ws.dirty).toBe(true)
    expect(e.images.prompts().negative.general).toBe(base.negative.general) // 還沒存
    ws.save()
    expect(e.images.prompts().negative.general).toBe('我自己的負面, 隨便寫')
    expect(e.images.prompts().negative.adult).toBe(base.negative.adult)
    const html = await render(pinia, ImagePane)
    expect(html).toContain('我自己的負面, 隨便寫')
    expect(text(html)).toContain('改過')
    // 全部恢復預設
    ws.edit((s) => ({ ...s, image: {} }))
    ws.save()
    expect(e.images.prompts().negative.general).toBe(base.negative.general)
  })

  it('用主角試預處理：回組好的提示詞（畫風在描述的 Art style 那一行），不送生圖；沒有主角的畫面不會壞', async () => {
    const { e, pc } = await setup()
    const r = await e.images.preview({ kind: 'portrait', subject: { kind: 'player', id: pc } })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.items).toHaveLength(1)
    const it = r.items[0]!
    // 0ek-E（照 ElondiaRPG）：畫風在描述模板的 Art style 那一行（semantic），預處理照寫法改寫（假的服務商交 fake portrait），程式不另外接
    const style = e.images.prompts().styles.find((s) => s.id === e.images.prompts().style)!.text
    expect((it as { semantic?: string }).semantic).toContain(`Art style: ${style}`)
    expect(it.request.positive).toBe('fake portrait')
    expect(it.request.negative).toBe(e.images.prompts().negative.general)
    expect(it.route).toBe('general')
    expect(provider()?.requests ?? []).toHaveLength(0)
    expect(e.images.jobs()).toHaveLength(0)
    const bad = await e.images.preview({ kind: 'portrait', subject: { kind: 'player', id: 'nobody' } })
    expect(bad.ok).toBe(false)
  })
})

// =============================================================================================
describe('4 佇列：狀態、取消、重試、調順序、暫停與繼續、確認（真引擎＋假的生圖服務）', () => {
  it('排三張：第一張生成中（卡住）、其餘排隊；調順序、暫停單張、取消生成中的（中斷）', async () => {
    const { e, pinia, pc } = await setup()
    e.setImageSettings({ ...e.imageSettings, route: { general: '假的', adult: '假的' }, concurrency: 1 })
    let release!: () => void
    const gate = new Promise<void>((r) => { release = r })
    const j1 = e.images.portrait({ kind: 'player', id: pc })
    const j2 = e.images.portrait({ kind: 'player', id: pc })
    const j3 = e.images.portrait({ kind: 'player', id: pc })
    await waitFor(() => e.images.jobs().length === 3)
    provider().push({ wait: gate }, { hang: true })
    // 順序：j3 搬到 j2 前面
    await waitFor(() => e.images.jobs().some((j) => j.status === 'render' || j.status === 'queued'))
    const order0 = e.images.jobs().map((j) => j.id)
    expect(order0).toEqual([j1, j2, j3])
    expect(e.images.move(j3, 1)).toBe(true)
    expect(e.images.jobs().map((j) => j.id)).toEqual([j1, j3, j2])
    let html = await render(pinia, ImageQueuePanel)
    expect(html).toContain(`data-job="${j3}"`)
    expect(html.indexOf(`data-job="${j3}"`)).toBeLessThan(html.indexOf(`data-job="${j2}"`))
    // 暫停單張
    expect(e.images.pause(j2)).toBe(true)
    html = await render(pinia, ImageQueuePanel)
    expect(rowOf(html, j2)).toContain('data-status="paused"')
    expect(text(rowOf(html, j2))).toContain('暫停')
    expect(rowOf(html, j2)).toContain('data-act="resume"')
    expect(rowOf(html, j2)).toContain('draggable="true"')
    // 生成中的不能暫停、不能拖；可以取消
    const r1 = e.images.jobs().find((j) => j.id === j1)!
    if (r1.status === 'render') {
      expect(e.images.pause(j1)).toBe(false)
      expect(e.images.move(j1, 2)).toBe(false)
    }
    release()
    expect(e.images.resume(j2)).toBe(true)
    await waitFor(() => e.images.jobs().filter((j) => j.status === 'done').length >= 1)
    expect(e.images.cancel(j3)).toBe(true)
    await waitFor(() => e.images.jobs().every((j) => j.status === 'done' || j.status === 'canceled' || j.status === 'render'))
    e.images.cancel(j2)
    e.images.cancel(j1)
    await waitFor(() => e.images.jobs().every((j) => ['done', 'canceled'].includes(j.status)))
    expect(e.images.cancel(j1)).toBe(false) // 已經結束
    expect(e.images.clearFinished()).toBeGreaterThan(0)
    expect(e.images.jobs()).toHaveLength(0)
  })

  it('失敗：錯誤句是引擎的；重試回到排隊；重新預處理也行；全部暫停與繼續', async () => {
    const { e, pinia, pc } = await setup()
    provider() // 建出服務
    const j = e.images.portrait({ kind: 'player', id: pc })
    await waitFor(() => fake.made.length > 0)
    fake.made[0]!.push({ error: { kind: 'bad_request', message: '服務說這張不行' } })
    await waitFor(() => ['failed', 'done'].includes(e.images.jobs()[0]?.status ?? ''))
    // 劇本是在送出之後才排進去的，可能已經畫完：再排一張帶錯誤的
    fake.made[0]!.push({ error: { kind: 'bad_request', message: '服務說這張不行' } })
    const j2 = e.images.portrait({ kind: 'player', id: pc })
    await waitFor(() => e.images.jobs().find((x) => x.id === j2)?.status === 'failed')
    const row = e.images.jobs().find((x) => x.id === j2)!
    expect(row.error).toBeTruthy()
    const html = await render(pinia, ImageQueuePanel)
    expect(text(rowOf(html, j2))).toContain(row.error!)
    expect(rowOf(html, j2)).toContain('data-act="retry"')
    expect(rowOf(html, j2)).toContain('data-act="retryFresh"')
    expect(e.images.retry(j2)).toBe(true)
    await waitFor(() => e.images.jobs().find((x) => x.id === j2)?.status === 'done')
    expect(e.images.retry(j2)).toBe(false) // 完成的不能重試
    const st1 = e.images.jobs().find((x) => x.id === j)?.status
    expect(e.images.retry(j, { fresh: true })).toBe(st1 !== 'done')
    // 全部暫停／繼續
    let rel!: () => void
    fake.made[0]!.push({ wait: new Promise<void>((r) => { rel = r }) })
    e.setImageSettings({ ...e.imageSettings, route: { general: '假的', adult: '假的' }, concurrency: 1 })
    e.images.portrait({ kind: 'player', id: pc })
    const a = e.images.portrait({ kind: 'player', id: pc })
    const b = e.images.portrait({ kind: 'player', id: pc })
    await waitFor(() => e.images.jobs().some((x) => x.status === 'render'))
    expect(e.images.pauseAll()).toBeGreaterThanOrEqual(2)
    expect(e.images.jobs().filter((x) => x.id === a || x.id === b).every((x) => x.status === 'paused')).toBe(true)
    expect(e.images.resumeAll()).toBeGreaterThanOrEqual(2)
    rel()
    await waitFor(() => e.images.jobs().every((x) => ['done', 'failed', 'canceled'].includes(x.status)))
  })

  it('進階：預處理完先等你確認，改了正向再送出；服務收到的是改過的', async () => {
    const { e, pinia, pc } = await setup({ review: true })
    const id = e.images.portrait({ kind: 'player', id: pc })
    await waitFor(() => e.images.jobs().find((x) => x.id === id)?.status === 'review')
    let html = await render(pinia, ImageQueuePanel)
    expect(rowOf(html, id)).toContain('data-act="confirm"')
    expect(text(rowOf(html, id))).toContain('等你確認')
    const req = e.images.job(id)!.request!
    expect(req.positive.length).toBeGreaterThan(0)
    expect(e.images.confirm(id, { positive: `${req.positive}, 手動加的`, negative: '' })).toBe(true)
    await waitFor(() => e.images.jobs().find((x) => x.id === id)?.status === 'done')
    const sent = provider().requests.at(-1)!.req
    expect(sent.positive).toBe(`${req.positive}, 手動加的`)
    expect(e.images.confirm(id)).toBe(false) // 已經送出了
    html = await render(pinia, ImageQueuePanel)
    expect(rowOf(html, id)).toContain('data-status="done"')
  })
})

// =============================================================================================
describe('5 還原：「上次有 N 張沒畫完」→「繼續」「全部丟掉」', () => {
  async function leftover() {
    const s = await setup()
    // 卡住第一張，讓佇列裡有「生成中」與「排隊」的各一張，存下快照
    s.e.setImageSettings({ ...s.e.imageSettings, route: { general: '假的', adult: '假的' }, concurrency: 1 })
    await waitFor(() => true)
    fake.made[0] ?? s.e.images.preview({ kind: 'portrait', subject: { kind: 'player', id: s.pc } })
    const a = s.e.images.portrait({ kind: 'player', id: s.pc })
    await waitFor(() => fake.made.length > 0)
    fake.made[0]!.push({ hang: true })
    const b = s.e.images.portrait({ kind: 'player', id: s.pc })
    await waitFor(() => s.e.images.jobs().some((j) => j.status === 'render'))
    const snap = JSON.stringify(s.e.images.snapshot())
    return { ...s, a, b, snap }
  }

  it('讀檔後沒做完的全部暫停（不自動續跑）、面板顯示橫幅；繼續之後接著畫', async () => {
    const { e, pinia, snap } = await leftover()
    const store = localStorage as unknown as ReturnType<typeof mem>
    store.map.set(IMAGE_QUEUE_KEY, snap)
    const before = provider().requests.length
    const r = e.restoreImageQueue()
    expect(r.dropped).toBe(0)
    expect(e.images.restored()).toBeGreaterThanOrEqual(2)
    expect(e.images.jobs().every((j) => j.status === 'paused' || ['done', 'failed', 'canceled'].includes(j.status))).toBe(true)
    await new Promise((r2) => setTimeout(r2, 20))
    expect(provider().requests.length).toBe(before) // 沒有自己續跑
    let html = await render(pinia, ImageQueuePanel)
    expect(html).toContain('data-restored')
    expect(text(html)).toContain(`上次有 ${e.images.restored()} 張沒畫完`)
    expect(html).toContain('data-restore-resume')
    expect(html).toContain('data-restore-discard')
    const n = e.images.resumeAll()
    e.images.dismissRestored()
    expect(n).toBeGreaterThanOrEqual(2)
    html = await render(pinia, ImageQueuePanel)
    expect(html).not.toContain('data-restored')
    await waitFor(() => e.images.jobs().some((j) => j.status === 'done' || j.status === 'render'))
  })

  it('全部丟掉：逐張取消、清掉已結束的，佇列空了', async () => {
    const { e, pinia, snap } = await leftover()
    ;(localStorage as unknown as ReturnType<typeof mem>).map.set(IMAGE_QUEUE_KEY, snap)
    e.restoreImageQueue()
    const ids = toDiscard(e.images.jobs())
    expect(ids.length).toBeGreaterThanOrEqual(2)
    for (const id of ids) expect(e.images.cancel(id)).toBe(true)
    expect(e.images.clearFinished()).toBeGreaterThanOrEqual(ids.length)
    e.images.dismissRestored()
    expect(e.images.jobs()).toHaveLength(0)
    const html = await render(pinia, ImageQueuePanel)
    expect(html).toContain('data-iq-empty')
    expect(html).not.toContain('data-restored')
  })

  it('別的局的快照丟掉（引擎的 restore）', async () => {
    const { e } = await setup()
    e.images.portrait({ kind: 'player', id: e.state.pc as string })
    await waitFor(() => e.images.jobs().length === 1)
    const foreign = JSON.parse(JSON.stringify(e.images.snapshot()))
    foreign.jobs[0].run = '別的局'
    ;(localStorage as unknown as ReturnType<typeof mem>).map.set(IMAGE_QUEUE_KEY, JSON.stringify(foreign))
    const r = e.restoreImageQueue()
    expect(r.dropped).toBe(1)
    expect(e.images.jobs()).toHaveLength(0)
    expect(e.images.restored()).toBe(0)
  })
})

// =============================================================================================
describe('6 狀態列的入口與對話框', () => {
  it('對話框用同一個面板；STATUS 的圖示在有工作時才出現', async () => {
    const { pinia } = await setup()
    const html = await render(pinia, ImageQueueDialog, { entryId: 1 })
    expect(html).toContain('data-image-queue')
    expect(text(html)).toContain('生圖佇列')
    expect(ALL['../../src/components/StatusBar.vue']).toMatch(/data-image-queue-btn/)
    expect(ALL['../../src/components/DialogHost.vue']).toMatch(/imagequeue: ImageQueueDialog/)
  })
})
