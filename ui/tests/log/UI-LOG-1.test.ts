// UI-LOG-1：主畫面小地圖寬螢幕與手機同一級（11 × 8）；日誌每一則分成「摘要」與「正文」兩段。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, getActivePinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { useSettings } from '../../src/stores/settings'
import { logEntryOf } from '../../src/lib/engineView'
import type { ArchiveRow, EngineLogEntry } from '../../src/lib/engineView'
import { MAP_VIEWPORT, mapViewport } from '../../src/lib/mapViewport'
import LogView from '../../src/components/LogView.vue'
import LogArchiveRow from '../../src/components/LogArchiveRow.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const src = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../src/${rel}`, import.meta.url)), 'utf8')
const clean = (s: string): string => s.replace(/<!--[\s\S]*?-->/g, '')
const mem = new Map<string, string>()
beforeEach(() => {
  mem.clear()
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) },
  }
  ;(globalThis as { document?: unknown }).document = { documentElement: { dataset: {} } }
  setActivePinia(createPinia())
})
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; delete (globalThis as { document?: unknown }).document })

async function render(comp: unknown, props: Record<string, unknown>): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(defineComponent({ render: () => h(comp as never, props as never) }))
  app.use(getActivePinia()!)
  app.use(r)
  return clean(await renderToString(app))
}

const withText = (): EngineLogEntry => ({ id: 'r1', kind: 'action', time: '第 1 天 09:00', place: '蜂巢', summary: '你在市場買了一瓶水', prose: ['她把水遞給你。'], hasText: true, changes: [{ text: '現金 −5', kind: 'minus' }], notices: [] })
const noText = (): EngineLogEntry => ({ id: 'r2', kind: 'action', time: '第 1 天 10:00', place: '蜂巢', summary: '你走到了街角', prose: ['你走到了街角'], changes: [], notices: [] })

describe('主畫面街區圖的視窗', () => {
  it('寬螢幕固定 11 × 8，和一般手機（390px）同一級；手機的算法不變', () => {
    expect(MAP_VIEWPORT).toEqual({ w: 11, h: 8 })
    expect(mapViewport(1280)).toEqual({ w: 11, h: 8 })
    expect(mapViewport(721)).toEqual({ w: 11, h: 8 })
    expect(mapViewport(390)).toEqual({ w: 11, h: 8 })
    expect(mapViewport(320)).toEqual({ w: 9, h: 7 })
    expect(mapViewport(720)).toEqual({ w: 15, h: 11 })
  })
  it('MainScreen 讀這個常數，不再自己寫 15 × 11', () => {
    const t = src('screens/MainScreen.vue')
    expect(t).toContain('mapViewport(scr.value)')
    expect(t).not.toContain('{ w: 15, h: 11 }')
  })
})

describe('日誌：摘要與正文兩段', () => {
  it('logEntryOf 帶出報告的 outcome.summary', () => {
    const e = logEntryOf({ id: 'x', kind: 'action', time: { start: { day: 1, hour: 9, minute: 0 }, end: { day: 1, hour: 9, minute: 5 } }, location: { district: 'hive' }, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '買了水' }, narration: { text: '她遞水。' } } as never)
    expect(e.summary).toBe('買了水')
    expect(e.hasText).toBe(true)
    expect(e.prose).toEqual(['她遞水。'])
  })
  it('有正文：摘要區（簡述與變化晶片）在上、正文區（不同底色）在下', async () => {
    const h = await render(LogView, { entries: [withText()], order: 'newTop' })
    expect(h).toContain('data-log-summary-box')
    expect(h).toContain('data-log-summary')
    expect(h).toContain('你在市場買了一瓶水')
    expect(h).toContain('data-log-body')
    expect(h.indexOf('data-log-summary')).toBeLessThan(h.indexOf('data-log-body'))
    expect(h.indexOf('現金 −5')).toBeLessThan(h.indexOf('data-log-body'))
    expect(h.indexOf('data-log-body')).toBeLessThan(h.indexOf('她把水遞給你。'))
  })
  it('沒有正文：只畫摘要，沒有正文區，也不把摘要重複畫一次', async () => {
    const h = await render(LogView, { entries: [noText()], order: 'newTop' })
    expect(h).toContain('data-log-summary')
    expect(h).not.toContain('data-log-body')
    expect(h.split('你走到了街角').length - 1).toBe(1)
  })
  it('設定「日誌顯示摘要」預設開；關掉時有正文的只畫正文，沒有正文的照樣畫摘要', async () => {
    const st = useSettings()
    expect(st.s.logSummary).toBe(true)
    st.s.logSummary = false
    const h = await render(LogView, { entries: [withText(), noText()], order: 'newTop' })
    expect(h).not.toContain('你在市場買了一瓶水')
    expect(h).toContain('她把水遞給你。')
    expect(h).toContain('現金 −5')
    expect(h).toContain('你走到了街角')
  })
  it('設定頁有這一項', () => {
    expect(src('dialogs/SettingsDialog.vue')).toContain("'logSummary', '日誌顯示摘要'")
  })
  it('封存的紀錄也是兩段：有正文時摘要在上、正文區在下；沒有正文只有摘要', async () => {
    const row = (extra: Partial<ArchiveRow>): ArchiveRow => ({ id: 'a1', archived: true, kind: 'action', time: '第 1 天 09:00', place: '蜂巢', summary: '封存的摘要', prose: ['封存的正文'], hasText: true, unchecked: [], changes: [], notices: [], ...extra })
    const a = await render(LogArchiveRow, { row: row({}) })
    expect(a.indexOf('data-archive-summary')).toBeLessThan(a.indexOf('data-log-body'))
    expect(a).toContain('封存的正文')
    const b = await render(LogArchiveRow, { row: row({ hasText: false, prose: ['封存的摘要'] }) })
    expect(b).toContain('data-archive-summary')
    expect(b).not.toContain('data-log-body')
    expect(b.split('封存的摘要').length - 1).toBe(1)
    useSettings().s.logSummary = false
    const c = await render(LogArchiveRow, { row: row({}) })
    expect(c).not.toContain('data-archive-summary')
    expect(c).toContain('封存的正文')
  })
})
