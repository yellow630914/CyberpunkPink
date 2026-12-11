// 0dr（dev/work/0dr-opening-anchor-merged.md；dev/adr/0095 補充；0dl 與測試 session 的截圖查到）：自己有一段正文的那一則不標「併進上一條」。不變式 2923。
// 判斷是引擎的：Game.textInfo(id).merged 對 status 是 written、writing、missing 的那一份是 false；介面照舊讀 merged 畫標記，沒有改。
// 兩種：開場白的錨（建角那一則；寫好、正在寫、沒寫成），與建角畫面 start() 經 useGame().addLog 交的固定句（ui.legacy，帶正文）。
// 沒有正文的日常（第二次喘口氣，併進同一樓）照樣標。AI 關時建角那一份不是錨，照舊 none、不標。引擎用真的（假服務商）；畫面用 SSR 轉成 HTML 檢查。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider } from '@engine/src'
import type { FakeReply } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useGame } from '../../src/stores/game'
import LogView from '../../src/components/LogView.vue'
import { DRAFT, PACK } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const clean = (s: string): string => s.replace(/<!--[\s\S]*?-->/g, '')
const OPEN_TEXT = '雨下在四號塔的頂樓，你拎著行李站在門口，小麥與雷在身後吵著今天誰煮飯。'
const MERGED_MARK = 'data-text-marks="quiet merged"'

type Pinia = ReturnType<typeof createPinia>
async function render(pinia: Pinia): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(LogView, { entries: useEngine().log })
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}

/** 建角開局的一局：AI 開著時開局寫一份開場白；reply 是那一份的回覆（可以卡住、可以失敗） */
function openingGame(o: { ai: boolean; reply?: FakeReply }) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  const fake = new FakeProvider({ byTask: { narrate: o.reply ? [o.reply] : [] } })
  e.newGame({ seed: 7, testContent: [PACK], testProvider: fake })
  e.setAi({ useAi: o.ai })
  expect(e.newGame({ seed: 7, run: 'r', draft: DRAFT as never })).toEqual([])
  const anchor = e.state.reports.find((r) => r.action !== 'game.new')!
  return { e, pinia, anchor: anchor.id }
}

beforeEach(() => { try { localStorage.clear() } catch { /* 沒有 localStorage */ } })

describe('0dr 紀錄列：開場白的錨不標「併進上一條」', () => {
  it('錨正在寫：merged 是 false，錨那一則沒有「併進上一條」', async () => {
    let release!: () => void
    const hold = new Promise<void>((r) => { release = r })
    const { e, pinia, anchor } = openingGame({ ai: true, reply: { text: OPEN_TEXT, hold } })
    await vi.waitFor(() => expect(e.textInfo(anchor)?.status).toBe('writing'))
    expect(e.textInfo(anchor)?.merged).toBe(false)
    const html = await render(pinia)
    expect(html).toContain(`data-log-id="${anchor}"`)
    expect(html).not.toContain(MERGED_MARK)
    expect(html).not.toContain('併進上一條')
    release()
    await vi.waitFor(() => expect(e.textInfo(anchor)?.status).toBe('written'))
  })

  it('錨寫好了：merged 是 false，畫面只有錨一則、沒有「併進上一條」', async () => {
    const { e, pinia, anchor } = openingGame({ ai: true, reply: { text: OPEN_TEXT } })
    await vi.waitFor(() => expect(e.textInfo(anchor)?.status).toBe('written'))
    expect(e.textInfo(anchor)?.merged).toBe(false)
    const html = await render(pinia)
    expect(html).toContain(OPEN_TEXT)
    expect(html).not.toContain(MERGED_MARK)
  })

  it('錨沒寫成：三則照舊各自畫；錨 missing、merged false，整頁沒有「併進上一條」', async () => {
    const { e, pinia, anchor } = openingGame({ ai: true, reply: { error: { kind: 'auth', message: '壞了' } } })
    await vi.waitFor(() => expect(e.liveOf(anchor)?.status).toBe('failed'))
    expect(e.textInfo(anchor)).toMatchObject({ status: 'missing', merged: false })
    const html = await render(pinia)
    expect(html.split('data-log-id=').length - 1).toBe(3)
    expect(html).toContain('data-live-rewrite')
    expect(html).not.toContain(MERGED_MARK)
  })

  it('AI 關：建角那一份沒有 covers（不是錨），照舊 none、merged true，畫面不標', async () => {
    const { e, pinia, anchor } = openingGame({ ai: false })
    expect(e.textInfo(anchor)).toMatchObject({ status: 'none', merged: true })
    expect(await render(pinia)).not.toContain(MERGED_MARK)
  })
})

/** 一則帶正文、沒有任務鏈的 ui.legacy（舊系統經 useGame().addLog 交的）。0dz 之後建角畫面不再交這句，這裡直接呼叫 addLog，只為測 textInfo 對這一種報告的規則（備用的收回路徑也走這條） */
const LEGACY_LINE = '露，24 歲，巨型公寓裡長大的孩子，現在是大人了。故事從蜂巢四號塔的單位開始。'
const count = (html: string, s: string): number => html.split(s).length - 1

describe('0dr 追加：直接經 addLog 交的帶正文 ui.legacy（建角畫面已不交，0dz）不標「併進上一條」；沒有正文的日常照樣標', () => {
  it('AI 開、開場白寫好之後交固定句：它 written、merged false，整頁沒有「併進上一條」', async () => {
    const { e, pinia, anchor } = openingGame({ ai: true, reply: { text: OPEN_TEXT } })
    await vi.waitFor(() => expect(e.textInfo(anchor)?.status).toBe('written'))
    useGame().addLog({ prose: [LEGACY_LINE], place: '蜂巢四號塔的單位' })
    const legacy = e.state.reports.at(-1)!
    expect(legacy.action).toBe('ui.legacy')
    expect(e.textInfo(legacy.id)).toMatchObject({ status: 'written', merged: false })
    const html = await render(pinia)
    expect(html).toContain(`data-log-id="${legacy.id}"`)
    expect(html).toContain(LEGACY_LINE)
    expect(html).not.toContain(MERGED_MARK)
  })

  it('AI 關：固定句一樣 written、merged false、不標', async () => {
    const { e, pinia } = openingGame({ ai: false })
    useGame().addLog({ prose: [LEGACY_LINE], place: '蜂巢四號塔的單位' })
    expect(e.textInfo(e.state.reports.at(-1)!.id)).toMatchObject({ status: 'written', merged: false })
    expect(await render(pinia)).not.toContain(MERGED_MARK)
  })

  it('本來就該標的照舊：喘口氣兩次，第二次（日常、沒有正文、併進同一樓）quiet、merged true，只有它標「併進上一條」', async () => {
    const { e, pinia, anchor } = openingGame({ ai: true, reply: { text: OPEN_TEXT } })
    await vi.waitFor(() => expect(e.textInfo(anchor)?.status).toBe('written'))
    useGame().addLog({ prose: [LEGACY_LINE], place: '蜂巢四號塔的單位' })
    expect(e.rest.breathBlock()).toBeNull()
    await e.rest.breath()
    expect(e.rest.breathBlock()).toBeNull()
    await e.rest.breath()
    const second = e.state.reports.at(-1)!
    expect(e.textInfo(second.id)).toMatchObject({ status: 'quiet', merged: true, chain: 'daily' })
    const html = await render(pinia)
    expect(count(html, MERGED_MARK)).toBe(1)
  })
})
