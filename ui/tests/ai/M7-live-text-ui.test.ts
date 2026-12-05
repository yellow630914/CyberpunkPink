// M7-live-text 的畫面那一半：store 接上引擎的判定卡與即時正文（judging、liveTexts、judgeWhy、stopText、rewriteText、stopAllText）、
// 判定卡與紀錄的正文狀態（伺服器端渲染檢查）、任務鏈列預設展開、來源的「串流」開關與四家服務商不串流的請求。不打真的網路。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, JUDGING_BLOCK, goodReply, inputOf } from '@engine/src'
import type { AiEvent, AiRequest, FakeReply, Provider, ProviderSource } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import { makeProviders, toProviderSource } from '../../src/ai/providers'
import { anthropicMessageEvents } from '../../src/ai/providers/anthropic'
import { openAiCompletionEvents } from '../../src/ai/providers/openai'
import { vertexModelUrl } from '../../src/ai/providers/vertex'
import JudgingCard from '../../src/components/JudgingCard.vue'
import LogLiveText from '../../src/components/LogLiveText.vue'
import LogView from '../../src/components/LogView.vue'
import { DRAFT, PACK } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>
type Pinia = ReturnType<typeof createPinia>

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

function gate() {
  let release!: () => void
  const promise = new Promise<void>((r) => { release = r })
  return { promise, release }
}
const PROSE = '雨下得很大，霓虹在積水裡碎成一片一片的粉色，你縮著肩膀走過天橋，橋下的車流像一條發光的河。'
const narrateWith = (text: string, extra: Partial<FakeReply> = {}) => (req: AiRequest): FakeReply => {
  const results = inputOf<{ results?: string[] }>(req).results ?? []
  return { text: `${text}\n<covered>${results.map((_, i) => i + 1).join(',')}</covered>`, ...extra }
}

function setup(provider: FakeProvider) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testProvider: provider })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.setAi({ useAi: true })
  return { e, pinia }
}

beforeEach(() => { try { localStorage.clear() } catch { /* 沒有 localStorage */ } })

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1960～1962：store 照抄引擎的判定卡與即時正文；判定卡與紀錄的正文狀態', () => {
  it('1960、1962：act 套用之後就回來（busy 放開），那一則寫作中（紀錄換上寫到的字、最後一段帶游標）；寫好之後即時正文拿掉、報告有正文', async () => {
    const hold = gate()
    const { e, pinia } = setup(new FakeProvider({ byTask: { narrate: [narrateWith(PROSE, { thinking: '先寫雨。', hold: hold.promise })] } }))
    const r = await e.act({ kind: 'free', text: '我抬頭看那塊霓虹招牌' })
    expect(r.status).toBe('applied')
    expect(e.busy).toBe(false)
    expect(e.judgeWhy).toBeNull()
    const id = r.reports[0]!.id
    expect(e.liveOf(id)?.status).toBe('writing')
    await vi.waitFor(() => expect(e.liveOf(id)?.text).not.toBe(''))
    const html = await render(pinia, LogLiveText, { reportId: id })
    expect(html).toContain('data-live-writing')
    expect(html).toContain('data-live-stop')
    expect(html).toContain('data-live-thinking')
    expect(html).not.toContain('<details open') // 思考預設收起來
    const log = await render(pinia, LogView, { entries: e.log })
    expect(log).toContain('data-live-prose')
    expect(log).toMatch(/class="[^"]*\bwriting\b[^"]*" data-live-prose/) // 寫作中：最後一段的游標是 .writing 的樣式
    expect(log).toContain(e.liveOf(id)!.text.split(/\n+/)[0]!.slice(0, 8))
    hold.release()
    await vi.waitFor(() => expect(e.liveOf(id)).toBeNull())
    expect(e.textOf(id)).toBe(PROSE)
    const thinking = e.state.reports.find((x) => x.id === id)!.narration!.thinking
    expect(thinking?.text).toBe('先寫雨。')
    const done = await render(pinia, LogLiveText, { reportId: id, thinking })
    expect(done).toContain('data-live-thinking-text') // 思考跟著報告：預設收起來的 <details>
    expect(done).not.toContain('<details open')
  })

  it('1960、1961：判定中：judging 有判定卡、judgeWhy 與 undoWhy 是引擎的那一句；判定卡畫出正在跑的那一步、思考（展開）與取消；判定完收起來', async () => {
    const hold = gate()
    const { e, pinia } = setup(new FakeProvider({ byTask: { judge: [(req: AiRequest): FakeReply => ({ ...goodReply(req), thinking: '對方很累。', hold: hold.promise })] } }))
    const p = e.act({ kind: 'free', text: '我問老闆今天有沒有貨' })
    await vi.waitFor(() => expect(e.judging?.status).toBe('running'))
    expect(e.judgeWhy).toBe(JUDGING_BLOCK)
    expect(e.undoWhy).toBe(JUDGING_BLOCK)
    await vi.waitFor(() => expect(e.judging?.thinking).toBe('對方很累。'))
    const html = await render(pinia, JudgingCard)
    expect(html).toContain('data-judging-current')
    expect(html).toContain('我問老闆今天有沒有貨')
    expect(html).toContain('data-judging-cancel')
    expect(html).toContain('對方很累。')
    hold.release()
    expect((await p).status).toBe('applied')
    expect(e.judging).toBeNull()
    expect(await render(pinia, JudgingCard)).not.toContain('data-judging')
  })

  it('1961：停在半路（判定被拒絕）：判定卡有重試、照規則判（能不能按照引擎的 stepActions）與取消；取消就作廢、卡收起來', async () => {
    const { e, pinia } = setup(new FakeProvider({ byTask: { judge: [{ refusal: true }] } }))
    const r = await e.act({ kind: 'free', text: '我把老闆的帳本翻開來' })
    expect(r.status).toBe('paused')
    expect(e.judging?.status).toBe('paused')
    expect(e.judging?.failed).toBe('judge')
    const html = await render(pinia, JudgingCard)
    expect(html).toContain('data-judging-failed')
    expect(html).toContain('data-judging-retry')
    expect(html).toContain('data-judging-rules')
    expect(html).toContain('data-judging-cancel')
    const acts = e.stepActions('judge')
    expect(html.match(/<button[^>]*data-judging-rules[^>]*>/)![0].includes('disabled')).toBe(acts.useRules !== null)
    expect(e.cancelJudging()).toBe(true)
    expect(e.judging).toBeNull()
    expect(await render(pinia, JudgingCard)).not.toContain('data-judging')
  })

  it('1962：停止留下寫到的字、可以重寫；stopAllText（回到標題）把還在寫的都停掉', async () => {
    const hold = gate()
    const hold2 = gate()
    const { e, pinia } = setup(new FakeProvider({ byTask: { narrate: [narrateWith(PROSE, { hold: hold.promise }), narrateWith(PROSE, { hold: hold2.promise })] } }))
    const r = await e.act({ kind: 'free', text: '看看四周' })
    const id = r.reports[0]!.id
    await vi.waitFor(() => expect(e.liveOf(id)?.text).not.toBe(''))
    expect(e.stopText(id)).toBe(true)
    await vi.waitFor(() => expect(e.liveOf(id)?.status).toBe('cancelled'))
    const html = await render(pinia, LogLiveText, { reportId: id })
    expect(html).toContain('data-live-cancelled')
    expect(html).toContain('data-live-rewrite')
    expect(e.rewriteBlock(id)).toBeNull()
    expect(e.rewriteText(id)).toBeNull()
    await vi.waitFor(() => expect(e.liveOf(id)?.status).toBe('writing'))
    e.stopAllText()
    expect(e.liveTexts).toEqual([])
    hold.release(); hold2.release()
  })

  it('1959：任務鏈列預設一直展開', () => {
    setActivePinia(createPinia())
    expect(useSettings().s.chainRow).toBe('一直展開')
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1958：來源的「串流」開關（options.stream，預設開）與不串流的請求', () => {
  const req = (o: Partial<AiRequest> = {}): AiRequest => ({ task: 't', system: '系統。', messages: [{ role: 'user', content: 'hi' }], meta: { attempt: 1 }, ...o })
  const drain = async (p: Provider, r: AiRequest): Promise<AiEvent[]> => { const out: AiEvent[] = []; for await (const ev of p.request(r, new AbortController().signal)) out.push(ev); return out }
  const json = (v: unknown) => () => new Response(JSON.stringify(v), { status: 200, headers: { 'content-type': 'application/json' } })
  const fakeFetch = (...replies: Array<() => Response>) => {
    const calls: Rec[] = []
    let i = 0
    const f = (async (u: unknown, init?: RequestInit) => { calls.push({ url: String(u), body: typeof init?.body === 'string' ? JSON.parse(init.body) : {} }); return replies[Math.min(i++, replies.length - 1)]!() }) as typeof fetch
    return { fetch: f, calls }
  }

  it('存取：開關寫進 options.stream；沒寫就不帶（服務商當成開）', () => {
    expect(toProviderSource({ name: 'a', provider: 'openai', configs: { openai: { apiKey: 'k', model: 'm', stream: false } } }).options).toMatchObject({ stream: false })
    expect(toProviderSource({ name: 'a', provider: 'openai', configs: { openai: { apiKey: 'k', model: 'm' } } }).options?.stream).toBeUndefined()
  })

  it('OpenAI 關掉串流：送 stream false、不帶 stream_options；整段回應照順序換成思考、正文、結束', async () => {
    const f = fakeFetch(json({ id: 'x', object: 'chat.completion', created: 1, model: 'gpt-x', choices: [{ index: 0, message: { role: 'assistant', content: '好', reasoning_content: '想' }, finish_reason: 'stop' }], usage: { prompt_tokens: 5, completion_tokens: 1 } }))
    const src: ProviderSource = { name: 'g', provider: 'openai', model: 'gpt-x', apiKey: 'k', options: { stream: false } }
    const evs = await drain(makeProviders({ fetch: f.fetch, pageProtocol: 'https:' }).openai!(src), req())
    expect(f.calls[0]!.body.stream).toBe(false)
    expect('stream_options' in f.calls[0]!.body).toBe(false)
    expect(evs).toEqual([{ type: 'thinking', text: '想' }, { type: 'text', text: '好' }, { type: 'done', stop: 'end', usage: { input: 5, output: 1 }, model: 'gpt-x' }])
    expect([...openAiCompletionEvents({ choices: [{ message: { content: '', refusal: '不行' }, finish_reason: 'stop' }] })].at(-1)).toMatchObject({ type: 'done', stop: 'refusal' })
  })

  it('Anthropic 關掉串流：送 stream false；整則訊息照順序換成思考、正文、工具、結束；被拒絕帶類別', async () => {
    const msg = {
      id: 'm', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', stop_reason: 'end_turn', stop_details: null,
      content: [{ type: 'thinking', thinking: '想一想', signature: 's' }, { type: 'text', text: '好' }], usage: { input_tokens: 3, output_tokens: 2 },
    }
    const f = fakeFetch(json(msg))
    const src: ProviderSource = { name: 'a', provider: 'anthropic', model: 'claude-sonnet-5-5', apiKey: 'k', options: { stream: false } }
    const evs = await drain(makeProviders({ fetch: f.fetch, pageProtocol: 'https:' }).anthropic!(src), req())
    expect(f.calls[0]!.body.stream).toBe(false)
    expect(evs.map((x) => x.type)).toEqual(['thinking', 'text', 'done'])
    const refused = [...anthropicMessageEvents({ type: 'message', model: 'm', content: [], stop_reason: 'refusal', stop_details: { category: 'cyber' } }, src)]
    expect(refused).toEqual([{ type: 'done', stop: 'refusal', usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, model: 'm', refusal: { category: 'cyber' } }])
    expect(() => [...anthropicMessageEvents({ type: 'message', content: [] }, src)]).toThrow(/不完整/)
  })

  it('Vertex 的服務帳戶：關掉串流走 generateContent（不是 streamGenerateContent?alt=sse）', () => {
    const sa = { project_id: 'p', client_email: 'x@p', private_key: 'k' } as never
    expect(vertexModelUrl(sa, 'us-central1', 'gemini-x')).toMatch(/:streamGenerateContent\?alt=sse$/)
    expect(vertexModelUrl(sa, 'us-central1', 'gemini-x', false)).toMatch(/:generateContent$/)
  })
})
