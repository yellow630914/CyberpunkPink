// 0kz：串流正文寫完後不能從視窗裡消失。
// 寫作中引擎有即時正文（liveTexts）；寫完引擎把即時正文收掉、正文存進報告的 narration（store 的 textOf）。
// 用 store 的 liveTexts 與 textOf 模擬這兩個狀態（畫面只照抄 store），各視窗用伺服器端渲染檢查。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import LogLiveText from '../../src/components/LogLiveText.vue'
import EventBody from '../../src/components/EventBody.vue'
import SceneDebrief from '../../src/components/scene/SceneDebrief.vue'
import SpoilsPanel from '../../src/components/combat/SpoilsPanel.vue'
import SceneGate from '../../src/components/combat/SceneGate.vue'
import QuestDialog from '../../src/dialogs/QuestDialog.vue'
import questSrc from '../../src/dialogs/QuestDialog.vue?raw'
import { useUi } from '../../src/stores/ui'
import { logEntryOf } from '../../src/lib/engineView'
import { FakeProvider } from '@engine/src'
import { DRAFT, PACK } from '../commission/fixtures'
import { DRAFT_QUEST, toLock } from '../helpers/0kz-quest'
import { setup as sceneSetup } from '../scene/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>
const clean = (s: string): string => s.replace(/<!--[\s\S]*?-->/g, '')
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}
const live = (key: string, text: string, o: Rec = {}) => ({ key, report: key, status: 'writing', text, thinking: {}, ...o })
const P1 = '她嘆了口氣，把價錢寫在手背上。'
const P2 = '「預付四成，剩下的月底前。」'
const FULL = `${P1}\n${P2}`

/** 模擬三個時刻：寫作中（即時正文有一半的字、報告沒有 narration）、寫完（即時正文收掉、報告有 narration）、被收回／沒存下 */
function phase(e: Rec, id: string, p: 'writing' | 'done' | 'none' | 'cancelled' | 'rewriting') {
  const text = { writing: P1, done: '', none: '', cancelled: P1, rewriting: '' }[p]
  e.liveTexts = p === 'done' || p === 'none' ? [] : [live(id, text, p === 'cancelled' ? { status: 'cancelled' } : {})]
  e.textOf = (rid: string) => (rid === id && (p === 'done' || p === 'rewriting') ? FULL : null)
}

/** 一局：先讓 store 排著的抄寫跑完，免得蓋掉測試塞進去的即時正文 */
async function game() {
  const pinia = createPinia(); setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testProvider: new FakeProvider() })
  expect(e.createCharacter(DRAFT)).toEqual([])
  await new Promise((r) => setTimeout(r, 120))
  return { e: e as Rec, pinia }
}

beforeEach(() => { try { localStorage.clear() } catch { /* 沒有 localStorage */ } })

describe('不變式（4258～4258）：LogLiveText 與各視窗，寫完後仍畫完整正文', () => {
  it('LogLiveText showText：寫作中畫即時的字（有游標）、寫完畫存好的完整正文（帶 data-no-convert、沒有停止鈕）', async () => {
    const { e, pinia } = await game()
    phase(e, 'r1', 'writing')
    const w = await render(pinia, LogLiveText, { reportId: 'r1', showText: true })
    expect(w).toContain(P1)
    expect(w).not.toContain(P2)
    expect(w).toContain('data-live-stop')
    phase(e, 'r1', 'done')
    const d = await render(pinia, LogLiveText, { reportId: 'r1', showText: true })
    expect(d).toContain(P1)
    expect(d).toContain(P2)
    expect(d).toContain('data-live-prose')
    expect(d).toContain('data-no-convert')
    expect(d).not.toContain('data-live-stop')
    expect(d).not.toContain('data-live-missing')
    expect(d).toContain('data-live-status="done"')
  })

  it('LogLiveText：停掉的保留已經寫的字；重寫剛開始（即時正文還沒字）先留著存好的；沒有正文也沒即時正文什麼都不畫；沒給 showText 不畫字；liveOnly 寫完不畫', async () => {
    const { e, pinia } = await game()
    phase(e, 'r1', 'cancelled')
    expect(await render(pinia, LogLiveText, { reportId: 'r1', showText: true })).toContain(P1)
    phase(e, 'r1', 'rewriting')
    const rw = await render(pinia, LogLiveText, { reportId: 'r1', showText: true })
    expect(rw).toContain(P2)
    expect(rw).toContain('data-live-writing')
    phase(e, 'r1', 'none')
    expect(await render(pinia, LogLiveText, { reportId: 'r1', showText: true })).not.toContain('data-live-prose')
    phase(e, 'r1', 'done')
    expect(await render(pinia, LogLiveText, { reportId: 'r1' })).not.toContain('data-live-prose')
    expect(await render(pinia, LogLiveText, { reportId: 'r1', showText: true, liveOnly: true })).not.toContain('data-live-prose')
    phase(e, 'r1', 'writing')
    expect(await render(pinia, LogLiveText, { reportId: 'r1', showText: true, liveOnly: true })).toContain(P1)
  })

  it('任務結果卡：寫作中、寫完都是正文（不退回結算句）；正文被收回或沒寫成時才是結算句', async () => {
    const { e: eng, pinia } = await toLock(DRAFT_QUEST)
    const e = eng as Rec
    for (let i = 0; i < 40 && eng.quest.window() !== null; i++) expect((await eng.quest.act()).status).toBe('applied')
    const res = eng.quest.result()!
    await new Promise((r) => setTimeout(r, 120))
    phase(e, res.report, 'writing')
    const w = await render(pinia, QuestDialog)
    expect(w).toContain(P1)
    for (const t of res.texts) expect(w).not.toContain(`>${t}<`)
    phase(e, res.report, 'done')
    const d = await render(pinia, QuestDialog)
    expect(d).toContain(P1)
    expect(d).toContain(P2)
    for (const t of res.texts) expect(d).not.toContain(`>${t}<`)
    expect(d).toContain('data-quest-ok')
    // 正文換掉結算的字之後，引擎的結算句用小字留在正文下面（fix-v016 S7，和事件結果卡同一種做法）
    const summary = eng.logEntry(eng.state.reports.find((r) => r.id === res.report)!).summary!
    expect(summary).not.toBe('')
    expect(d).toMatch(/data-result-summary/)
    expect(d.indexOf(summary)).toBeGreaterThan(d.indexOf(P2))
    phase(e, res.report, 'none') // 收回、或沒寫成：回到結算句
    const none = await render(pinia, QuestDialog)
    for (const t of res.texts) expect(none).toContain(t)
    expect(none).not.toContain('data-result-summary')
  })

  it('不變式（待編號）：任務結果卡按「好」之後收在 store：畫面重建（回標題再回來）不再跳出；設定、存讀檔開著時先讓出來', async () => {
    const { e: eng, pinia } = await toLock(DRAFT_QUEST)
    for (let i = 0; i < 40 && eng.quest.window() !== null; i++) expect((await eng.quest.act()).status).toBe('applied')
    expect(await render(pinia, QuestDialog)).toContain('data-quest-ok')
    const ui = useUi()
    for (const n of ['settings', 'saves'] as const) { ui.openRoot(n); expect(await render(pinia, QuestDialog), n).not.toContain('data-quest-ok') }
    ui.openRoot('bag')
    expect(await render(pinia, QuestDialog)).toContain('data-quest-ok')
    eng.quest.clearResult()
    expect(await render(pinia, QuestDialog)).not.toContain('data-quest-ok')
    expect(questSrc.match(/eng\.quest\.clearResult\(\)/g)).toHaveLength(2)
  })

  it('事件結果卡（EventBody）：結果卡是選完當下的快照，寫完後仍畫存好的正文、不把快照的摘要當正文畫（摘要以小字留在正文下面：fix-v016 S2 的 L9）', async () => {
    const { e, pinia } = await game()
    const card = logEntryOf({ id: 'r5', kind: 'event', time: { start: 0, end: 0 }, location: { district: 'x' }, changes: [], timeline: [], outcome: { result: 'ok', summary: '事件摘要一句。' }, action: 'event.choose' } as never)
    phase(e, 'r5', 'writing')
    const w = await render(pinia, EventBody, { result: card })
    expect(w).toContain(P1)
    expect(w).not.toContain('data-result-prose')
    expect(w.indexOf('事件摘要一句。')).toBeGreaterThan(w.indexOf(P1))
    phase(e, 'r5', 'done')
    const d = await render(pinia, EventBody, { result: card })
    expect(d).toContain(P2)
    expect(d).not.toContain('data-result-prose')
    expect(d.split('事件摘要一句。')).toHaveLength(2)
    phase(e, 'r5', 'none')
    const n = await render(pinia, EventBody, { result: card })
    expect(n).toContain('data-result-prose')
    expect(n.split('事件摘要一句。')).toHaveLength(2)
  })

  it('戰利品（SpoilsPanel）與略過場景的結果（SceneGate 用 LogLiveText）：寫完後正文還在', async () => {
    const { e, pinia } = await game()
    const spoils = { report: 'r_end', outcome: 'win', lines: ['贏了。'], items: [], cash: 0 }
    phase(e, 'r_end', 'done')
    const h = await render(pinia, SpoilsPanel, { spoils })
    expect(h).toContain(P1)
    expect(h).toContain(P2)
    expect(h).toContain('贏了。') // 結算的行本來就和正文並列
    void SceneGate
  })

  it('成人戰報卡（SceneDebrief）：寫完後存好的文字在「整場的文字」裡，LogLiveText 不重複畫', async () => {
    const s = await sceneSetup()
    expect((await s.e.scene.skip()).status).toBe('applied')
    const d = s.e.scene.debrief()!
    const e = s.e as Rec
    phase(e, d.report, 'done')
    const props = { debrief: { ...d, text: [P1, P2] }, fold: false, leaveText: '回去' }
    const html = await render(s.pinia, SceneDebrief, props)
    expect(html).toContain(P1)
    expect(html.split(P1).length - 1).toBe(1)
    expect(html).toContain('data-report-text')
  })
})
