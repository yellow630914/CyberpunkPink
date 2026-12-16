// 0as（dev/work/0as-ui-real-ai.md）：測試 session 開真 AI 操作介面找到的 U25～U33。
// U28 睡一覺之後 Vue 的「reading 'emitsOptions'」：任務鏈列拿上一條鏈的步驟去問新的一條鏈，引擎丟例外，渲染中斷、Vue 的樹留下半成品，之後每一步都錯。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, goodReply, inputOf } from '@engine/src'
import type { AiRequest, FakeReply } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { tidySummary } from '../../src/lib/logWindow'
import ChainBar from '../../src/components/ChainBar.vue'
import JudgingCard from '../../src/components/JudgingCard.vue'
import { DRAFT, PACK } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>
const gate = () => { let release!: () => void; const promise = new Promise<void>((r) => { release = r }); return { promise, release } }
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/'); await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia); app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const narrate = (extra: Partial<FakeReply> = {}) => (req: AiRequest): FakeReply => {
  const results = inputOf<{ results?: string[] }>(req).results ?? []
  return { text: `雨下得很大。\n<covered>${results.map((_, i) => i + 1).join(',')}</covered>`, ...extra }
}
function setup(provider: FakeProvider) {
  const pinia = createPinia(); setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testProvider: provider })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.setAi({ useAi: true })
  return { e, pinia }
}
beforeEach(() => { try { localStorage.clear() } catch { /* 沒有 localStorage */ } })

describe('0as U28：任務鏈列不拿舊步驟去問新的鏈', () => {
  it('換一條新的鏈（睡一覺）：呼叫一回來步驟複本就是新鏈的；查不到的步驟名與按鈕不丟例外', async () => {
    const hold = gate()
    const { e } = setup(new FakeProvider({ byTask: { narrate: [narrate(), narrate({ hold: hold.promise })] } }))
    await e.act({ kind: 'free', text: '看看四周' })
    await e.textIdle()
    const before = e.chainSteps.map((s) => s.id)
    expect(before.length).toBeGreaterThan(0)
    const p = e.rest.sleep()
    // 同步段之後（busy 剛變、畫面要重畫的那一刻）：複本已經是新鏈的，每一步問得到名字與按鈕
    const after = e.chainSteps.map((s) => s.id)
    expect(after).not.toEqual(before)
    for (const id of after) { expect(() => e.stepName(id)).not.toThrow(); expect(() => e.stepActions(id)).not.toThrow() }
    // 舊的步驟 id 拿去問新的鏈：不丟例外，名字退回 id、按鈕都不能按
    const gone = before.find((id) => !after.includes(id))
    if (gone) {
      expect(e.stepName(gone)).toBe(gone)
      expect(e.stepActions(gone)).toEqual({ retry: expect.any(String), useRules: expect.any(String), reroll: expect.any(String) })
    }
    expect(e.stepName('不存在的一步')).toBe('不存在的一步')
    hold.release()
    await p
    await e.textIdle()
  })
})

describe('0as U31：任務鏈列只放現在卡住的那一步', () => {
  it('一條鏈十幾步：現在的那一步（出錯的）有鈕，其餘收進 details，不在外面各帶一排鈕', async () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const steps = ['roll', 'judge', 'reward', 'relate', 'text', 'apply'].map((id, i) => ({ id, kind: 'code', status: i === 2 ? 'failed' : 'done', marks: [] }))
    const acts = (id: string) => ({ retry: id === 'reward' ? null : 'x', useRules: id === 'reward' ? null : 'x', reroll: id === 'roll' ? null : 'x' })
    const html = await render(pinia, ChainBar, { steps, busy: false, actions: acts, name: (id: string) => `名${id}` })
    const [head, olds] = html.split('data-chain-olds')
    expect(head).toContain('data-chain-now')
    expect(head).toContain('名reward')
    expect((head!.match(/<button/g) ?? []).length).toBe(2) // 重試、用規則
    expect(olds).toContain('前面的 5 步')
    expect(olds).toContain('名roll')
  })
})

describe('0as U27、U25：判定卡', () => {
  it('思考預設摺疊；判定那一步還沒完成時骰子框只給骰面並標「暫定」，不給總值、DC 與成功程度', async () => {
    const hold = gate()
    const { e, pinia } = setup(new FakeProvider({ byTask: { judge: [(req: AiRequest): FakeReply => ({ ...goodReply(req), thinking: 'I am thinking in English.', hold: hold.promise })] } }))
    const p = e.act({ kind: 'free', text: '我問老闆今天有沒有貨' })
    await vi.waitFor(() => expect(e.judging?.thinking).toBe('I am thinking in English.'))
    const html = await render(pinia, JudgingCard)
    expect(html).not.toContain('<details open')
    expect(html).toContain('data-judging-thinking')
    if (e.judging?.check) {
      expect(html).toContain('data-judging-provisional')
      expect(html).toContain('暫定')
      expect(html).not.toContain('data-judging-outcomes')
      expect(html).not.toMatch(/對 DC/)
    }
    hold.release()
    await p
  })
})

describe('0as U26：摘要的句號與重複句', () => {
  it('「。。」收成一個；轉折與傳聞是同一句只留一次', () => {
    expect(tidySummary('露：自由行動，大成功。鄰居說小門有人找搬貨的人手。。')).toBe('露：自由行動，大成功。鄰居說小門有人找搬貨的人手。')
    expect(tidySummary('露：大成功。鄰居說小門有人找人手。聽到一則傳聞：鄰居說小門有人找人手。。')).toBe('露：大成功。聽到一則傳聞：鄰居說小門有人找人手。')
    expect(tidySummary('一句。兩句。')).toBe('一句。兩句。')
    expect(tidySummary('')).toBe('')
  })
})
