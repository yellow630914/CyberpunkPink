// 0dl（dev/work/0dl-opening-ui.md；dev/adr/0095；0cw 第六節；不變式 2915）：開場白的介面。
// 引擎的 textInfo(id).coveredBy 有值（錨有正文或正在寫）的那一則不另列、讀錨的正文，錨的摘要區接上併進來那幾則的摘要；
// 錨沒有正文（AI 關、失敗）一則一則照舊，錨 missing 時畫「這一段還沒有正文。」與「重寫」；封存的紀錄 covers 列的幾則不另畫。
// 引擎用真的（假服務商）；畫面用 SSR 轉成 HTML 檢查。併進來的那兩則是出身帶來的夥伴進名冊（測試用內容的建角開局本來就有）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider } from '@engine/src'
import type { AiRequest, FakeReply, LogArchiveEntry } from '@engine/src'
import { archiveRows } from '../../src/lib/engineView'
import { useEngine } from '../../src/stores/engine'
import LogView from '../../src/components/LogView.vue'
import { DRAFT, PACK } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const clean = (s: string): string => s.replace(/<!--[\s\S]*?-->/g, '')
const gate = (): { promise: Promise<void>; release: () => void } => {
  let release!: () => void
  const promise = new Promise<void>((r) => { release = r })
  return { promise, release }
}
const OPEN_TEXT = '雨下在四號塔的頂樓，你拎著行李站在門口，小麥與雷在身後吵著今天誰煮飯。'
const NAMES = ['小麥是你出身帶來的夥伴，進了你的名冊。', '雷是你出身帶來的夥伴，進了你的名冊。']

type Pinia = ReturnType<typeof createPinia>
async function render(pinia: Pinia, props: Record<string, unknown>): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(LogView, props)
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}
const count = (html: string, s: string): number => html.split(s).length - 1

/** 建角開局的一局：AI 開著時開局寫一份開場白（模式 opening）；reply 是那一份的回覆（可以卡住、可以失敗） */
function openingGame(o: { ai: boolean; reply?: FakeReply | ((req: AiRequest) => FakeReply) }) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  const fake = new FakeProvider({ byTask: { narrate: o.reply ? [o.reply] : [] }, ...(o.reply ? {} : {}) })
  e.newGame({ seed: 7, testContent: [PACK], testProvider: fake })
  e.setAi({ useAi: o.ai })
  expect(e.newGame({ seed: 7, run: 'r', draft: DRAFT as never })).toEqual([])
  const anchor = e.state.reports.find((r) => r.action !== 'game.new')!
  return { e, pinia, fake, anchor: anchor.id }
}

beforeEach(() => { try { localStorage.clear() } catch { /* 沒有 localStorage */ } })

describe('0dl 紀錄列：錨有正文或正在寫，併進來的那幾則不另列', () => {
  it('錨正在寫：錨一則，照一般即時正文顯示；其餘兩則不畫（摘要、標記都不畫），摘要接在錨的摘要區', async () => {
    const hold = gate()
    const { e, pinia, anchor } = openingGame({ ai: true, reply: { text: OPEN_TEXT, hold: hold.promise } })
    await vi.waitFor(() => expect(e.textInfo(anchor)?.status).toBe('writing'))
    const html = await render(pinia, { entries: e.log })
    expect(count(html, 'data-log-id=')).toBe(1)
    expect(html).toContain(`data-log-id="${anchor}"`)
    expect(html).toContain('data-live-writing')
    for (const s of NAMES) expect(html).toContain(s)
    expect(count(html, 'data-log-covered-summary')).toBe(2)
    expect(html).not.toContain('data-text-marks="off"')
    expect(html).not.toContain('data-text-marks="quiet"')
    hold.release()
    await vi.waitFor(() => expect(e.textInfo(anchor)?.status).toBe('written'))
  })

  it('錨寫好了：只畫錨一則，正文在正文區、併進來的兩則摘要在摘要區（日誌顯示摘要關掉時只畫正文）', async () => {
    const { e, pinia, anchor } = openingGame({ ai: true, reply: { text: OPEN_TEXT } })
    await vi.waitFor(() => expect(e.textInfo(anchor)?.status).toBe('written'))
    const covered = e.state.reports.filter((r) => NAMES.includes(r.outcome.summary)).map((r) => e.textInfo(r.id))
    expect(covered.map((i) => i?.coveredBy)).toEqual([anchor, anchor])
    const html = await render(pinia, { entries: e.log })
    expect(count(html, 'data-log-id=')).toBe(1)
    expect(html).toContain(OPEN_TEXT)
    expect(count(html, 'data-log-covered-summary')).toBe(2)
    expect(html).not.toContain('這一段還沒有正文')
    const { useSettings } = await import('../../src/stores/settings')
    useSettings().s.logSummary = false
    const quiet = await render(pinia, { entries: e.log })
    expect(quiet).toContain(OPEN_TEXT)
    expect(quiet).not.toContain('data-log-covered-summary')
  })

  it('錨沒寫成：一則一則照舊顯示（三則都畫）；錨畫「這一段還沒有正文。」與「重寫」，不畫併進來的摘要區', async () => {
    const { e, pinia, anchor } = openingGame({ ai: true, reply: { error: { kind: 'auth', message: '壞了' } } })
    await vi.waitFor(() => expect(e.liveOf(anchor)?.status).toBe('failed'))
    expect(e.textInfo(anchor)?.status).toBe('missing')
    expect(e.textInfo(anchor)?.coveredBy).toBeUndefined()
    const html = await render(pinia, { entries: e.log })
    expect(count(html, 'data-log-id=')).toBe(3)
    for (const s of NAMES) expect(html).toContain(s)
    expect(count(html, 'data-log-covered-summary')).toBe(0)
    expect(html).toMatch(/data-live-text="[^"]*" data-live-status="(missing|failed)"/)
    expect(html).toContain('data-live-rewrite')
  })

  it('AI 關：沒有 covers、沒有開場白請求；三則照舊，錨是 none，不標「沒有正文」', async () => {
    const { e, pinia, fake, anchor } = openingGame({ ai: false })
    expect(fake.requestsFor('narrate')).toHaveLength(0)
    expect(e.textInfo(anchor)?.status).toBe('none')
    const html = await render(pinia, { entries: e.log })
    expect(count(html, 'data-log-id=')).toBe(3)
    expect(html).not.toContain('data-log-covered-summary')
    expect(html).not.toContain('這一段還沒有正文')
  })

  it('AI 開著：開局只有一個 narrate 請求，模式是 opening', async () => {
    const { e, fake, anchor } = openingGame({ ai: true, reply: { text: OPEN_TEXT }})
    await vi.waitFor(() => expect(e.textInfo(anchor)?.status).toBe('written'))
    const req = fake.requestsFor('narrate')
    expect(req).toHaveLength(1)
    expect(JSON.stringify(req[0]!.messages)).toContain('opening')
  })

  it('分頁：併進來的不佔一則的名額（只有錨一則時沒有「載入更早的紀錄」）', async () => {
    const { e, pinia, anchor } = openingGame({ ai: true, reply: { text: OPEN_TEXT } })
    await vi.waitFor(() => expect(e.textInfo(anchor)?.status).toBe('written'))
    expect(await render(pinia, { entries: e.log })).not.toContain('data-log-older')
  })
})

describe('0dl 封存的紀錄：covers 列的幾則不另畫', () => {
  const ent = (id: string, o: Partial<LogArchiveEntry> = {}): LogArchiveEntry => ({
    id, kind: 'system', action: 'ui.legacy', time: { start: { day: 1, hour: 8, minute: 0 }, end: { day: 1, hour: 8, minute: 0 } }, location: { district: 'hive' }, summary: `摘要${id}`, ...o,
  }) as LogArchiveEntry
  const place = (): string => '四號塔'

  it('錨有正文：covers 列的不畫，它們的簡述接在錨的列上；沒有正文的錨 covers 不算（照舊每則一列）', () => {
    const rows = archiveRows([ent('a', { text: '開場的字。', covers: ['b', 'c'] }), ent('b'), ent('c'), ent('d')], place)
    expect(rows.map((r) => r.id)).toEqual(['d', 'a'])
    expect(rows.find((r) => r.id === 'a')?.covered).toEqual(['摘要b', '摘要c'])
    const plain = archiveRows([ent('a', { covers: ['b'] }), ent('b')], place)
    expect(plain.map((r) => r.id)).toEqual(['b', 'a'])
    expect(plain.every((r) => r.covered === undefined)).toBe(true)
  })

  it('畫面：錨的列帶併進來的簡述（data-archive-covered-summary）', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const { default: Row } = await import('../../src/components/LogArchiveRow.vue')
    const [row] = archiveRows([ent('a', { text: '開場的字。', covers: ['b'] }), ent('b')], place)
    const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
    await r.push('/'); await r.isReady()
    const app = createSSRApp(Row, { row })
    app.use(pinia); app.use(r)
    const html = clean(await renderToString(app))
    expect(html).toContain('data-archive-covered-summary')
    expect(html).toContain('摘要b')
    expect(html).toContain('開場的字。')
  })
})
