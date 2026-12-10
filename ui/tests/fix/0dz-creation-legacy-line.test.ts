// 不變式 2929（dev/work/0dz-creation-legacy-line.md）。
// 0dz（dev/work/0dz-creation-legacy-line.md）：建角畫面不再另交一句「名字，年齡 歲…故事從…開始。」（ui.legacy）。
// 建角那一份報告的摘要（引擎的「某某的故事從某出身開始。」）與 AI 開著時的開場白已經交代主角與起點。
// 檢查：原始碼沒有這條 addLog；開局後沒有 ui.legacy；AI 開、AI 關兩種情況下紀錄第一屏都交代得到主角與起點。引擎用真的（假服務商），畫面用 SSR。

import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider } from '@engine/src'
import type { FakeReply } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import LogView from '../../src/components/LogView.vue'
import { DRAFT, PACK } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const clean = (s: string): string => s.replace(/<!--[\s\S]*?-->/g, '')
const OPEN_TEXT = '雨下在四號塔的頂樓，你拎著行李站在門口，小麥與雷在身後吵著今天誰煮飯。'

async function render(pinia: ReturnType<typeof createPinia>): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(LogView, { entries: useEngine().log })
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}

function openingGame(o: { ai: boolean; reply?: FakeReply }) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  const fake = new FakeProvider({ byTask: { narrate: o.reply ? [o.reply] : [] } })
  e.newGame({ seed: 7, testContent: [PACK], testProvider: fake })
  e.setAi({ useAi: o.ai })
  expect(e.newGame({ seed: 7, run: 'r', draft: DRAFT as never })).toEqual([])
  return { e, pinia }
}

beforeEach(() => { try { localStorage.clear() } catch { /* 沒有 localStorage */ } })

describe('0dz 建角畫面', () => {
  it('start() 沒有再呼叫 addLog，也沒有那句固定句', () => {
    const src = readFileSync(new URL('../../src/screens/NewGameScreen.vue', import.meta.url), 'utf8')
    expect(src).not.toMatch(/\.addLog\(/)
    expect(src).not.toContain('故事從${')
  })
})

describe('0dz 開局之後的紀錄', () => {
  it('AI 關：沒有 ui.legacy；第一屏有建角那一則的摘要（主角名字與起點）', async () => {
    const { e, pinia } = openingGame({ ai: false })
    expect(e.state.reports.some((r) => r.action === 'ui.legacy')).toBe(false)
    const first = e.state.reports.find((r) => r.action !== 'game.new')!
    expect(first.outcome.summary).toMatch(/^露的故事從.+開始。/)
    const html = await render(pinia)
    expect(html).toContain(`data-log-id="${first.id}"`)
    expect(html).toContain(first.outcome.summary)
  })

  it('AI 開、開場白寫好：沒有 ui.legacy；第一屏有錨的摘要，也有開場白的正文', async () => {
    const { e, pinia } = openingGame({ ai: true, reply: { text: OPEN_TEXT } })
    const anchor = e.state.reports.find((r) => r.action !== 'game.new')!
    await vi.waitFor(() => expect(e.textInfo(anchor.id)?.status).toBe('written'))
    expect(e.state.reports.some((r) => r.action === 'ui.legacy')).toBe(false)
    const html = await render(pinia)
    expect(html).toContain(anchor.outcome.summary)
    expect(html).toContain(OPEN_TEXT)
  })
})
