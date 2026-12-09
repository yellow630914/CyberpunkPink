// 驗收測試：dev/work/0bk-ai-in-background.md（cpp-ui）。不變式 2850。
// 等 AI 的時候先回主畫面：按下去之後引擎先問 AI（判定中），玩家在這個視窗沒有下一步的就先關；
// 視窗本身要顯示結果的留著、但一定有出口；事件與任務視窗在判定中收起來；別的全頁與對話框上有等 AI 的條。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { FakeProvider, goodReply } from '@engine/src'
import type { AiRequest, FakeReply } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { CLOSE_RULES, closesOnWait } from '../../src/lib/closeOnLog'
import { WAIT_SLOW_SECONDS, needsWaitBar, waitKey, waitingOnAi } from '../../src/lib/aiWait'
import { DIALOG_TITLES } from '../../src/stores/ui'
import DialogHost from '../../src/components/DialogHost.vue'
import hostSrc from '../../src/components/DialogHost.vue?raw'
import eventSrc from '../../src/dialogs/EventDialog.vue?raw'
import questSrc from '../../src/dialogs/QuestDialog.vue?raw'
import appSrc from '../../src/App.vue?raw'
import barSrc from '../../src/components/AiWaitBar.vue?raw'
import { mountHeadless } from '../helpers/headlessMount'
import { DRAFT, PACK } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const step = (status: string, after = false) => ({ status, after })
const view = (o: Partial<{ status: 'running' | 'paused'; run: string; steps: Array<{ status: string; after: boolean }> }> = {}) => ({ status: 'running' as const, run: 'r1', steps: [step('running')], ...o })

describe('0bk 等 AI 的判定（lib/aiWait）', () => {
  it('跑著、正在跑的是套用之前的步驟才算在等 AI', () => {
    expect(waitingOnAi(view())).toBe(true)
    expect(waitingOnAi(null)).toBe(false)
    expect(waitingOnAi(view({ status: 'paused' }))).toBe(false)
    expect(waitingOnAi(view({ steps: [step('done'), step('waiting')] }))).toBe(false)
  })
  it('套用之後才寫的正文（背景）不算：玩家可以接著做下一件事', () => {
    expect(waitingOnAi(view({ steps: [step('done'), step('running', true)] }))).toBe(false)
  })
  it('waitKey：在等是鏈的 id，不在等是空字串', () => {
    expect(waitKey(view({ run: 'r9' }))).toBe('r9')
    expect(waitKey(null)).toBe('')
    expect(waitKey(view({ steps: [step('done')] }))).toBe('')
  })
  it('判定條：主畫面沒有視窗時日誌有判定卡不重複；別的全頁、有對話框就畫；停在半路時蓋住日誌的事件與任務視窗要有一條', () => {
    const base = { hasJudging: true, status: 'running' as const, onMain: true, dialogs: 0, modal: false }
    expect(needsWaitBar(base)).toBe(false)
    expect(needsWaitBar({ ...base, hasJudging: false })).toBe(false)
    expect(needsWaitBar({ ...base, onMain: false })).toBe(true)
    expect(needsWaitBar({ ...base, dialogs: 1 })).toBe(true)
    expect(needsWaitBar({ ...base, modal: true })).toBe(false) // 判定中事件視窗收起來，日誌看得到
    expect(needsWaitBar({ ...base, modal: true, status: 'paused' })).toBe(true)
    expect(WAIT_SLOW_SECONDS).toBeGreaterThan(0)
  })
})

describe('0bk 規則表（closesOnWait）：同一張 CLOSE_RULES', () => {
  it('close 的視窗一開始等就關；keep 的永遠留著', () => {
    for (const [n, r] of Object.entries(CLOSE_RULES)) {
      if (r === 'close') expect(closesOnWait(n as never, null)).toBe(true)
      if (r === 'keep') expect(closesOnWait(n as never, 'anything.here')).toBe(false)
    }
    expect(closesOnWait('work', null)).toBe(true)
    expect(closesOnWait('talk', null)).toBe(false)
  })
  it('{ keep }：不知道是哪一步就留著；知道了照規則（殺價留著、結帳關）', () => {
    expect(closesOnWait('shop', null)).toBe(false)
    expect(closesOnWait('shop', 'bargain')).toBe(false)
    expect(closesOnWait('shop', 'trade.checkout')).toBe(true)
    expect(closesOnWait('contract', 'contract.trigger')).toBe(false)
    expect(closesOnWait('contract', 'contract.negotiate')).toBe(true)
    expect(closesOnWait('rest', 'rest.sleep')).toBe(false)
    expect(closesOnWait('rest', 'rest.rent')).toBe(true)
  })
  it('每個對話框都有規則（沿用 0be 的表，不另開一張）', () => {
    expect(Object.keys(CLOSE_RULES).sort()).toEqual(Object.keys(DIALOG_TITLES).sort())
  })
})

describe('0bk ui.closeOnWait', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('最上面規則說關的就關，往下到不關的為止', () => {
    const ui = useUi()
    ui.open('talk'); ui.open('work')
    expect(ui.closeOnWait(null)).toHaveLength(1)
    expect(ui.stack.map((d) => d.name)).toEqual(['talk'])
    ui.closeAll(); ui.open('clinic'); ui.open('work')
    expect(ui.closeOnWait(null)).toHaveLength(2)
    expect(ui.stack).toHaveLength(0)
  })
  it('最上面是留著的（對話）一個都不動', () => {
    const ui = useUi()
    ui.open('work'); ui.open('talk')
    expect(ui.closeOnWait(null)).toEqual([])
    expect(ui.stack).toHaveLength(2)
  })
  it('canClose 說不行的（等待開始之後才開的）不動', () => {
    const ui = useUi()
    ui.open('work')
    expect(ui.closeOnWait(null, () => false)).toEqual([])
    expect(ui.stack).toHaveLength(1)
  })
})

describe('0bk 接線', () => {
  it('DialogHost 看判定開始（waitKey）呼叫 closeOnWait', () => {
    expect(hostSrc).toContain('waitKey(eng.judging)')
    expect(hostSrc).toContain('ui.closeOnWait(')
  })
  it('事件與任務視窗在判定中收起來（v-show，不卸載，選完的結果還要寫回）', () => {
    expect(eventSrc).toMatch(/<Dialog v-if="visible" v-show="!waiting"/)
    expect(questSrc).toMatch(/<Dialog v-if="mode" v-show="!waiting"/)
  })
  it('App 掛了等 AI 的條；條上有回主畫面、取消、停在半路的重試與照規則判', () => {
    expect(appSrc).toContain('<AiWaitBar />')
    for (const k of ['data-wait-home', 'data-wait-cancel', 'data-wait-retry', 'data-wait-rules', 'data-wait-current', 'data-wait-slow']) expect(barSrc).toContain(k)
    expect(barSrc).toContain('e.cancelJudging()')
    expect(barSrc).not.toMatch(/#[0-9a-fA-F]{3,6}\b/) // 顏色用設計代幣
  })
})

describe('0bk 真的引擎：判定一開始，沒有下一步的視窗就關', () => {
  beforeEach(() => { try { localStorage.clear() } catch { /* 沒有 localStorage */ } })
  const gate = () => { let release!: () => void; const promise = new Promise<void>((r) => { release = r }); return { promise, release } }

  it('打工視窗開著，送出一步要等 AI 的行動：判定中就關了；對話視窗不關；AI 回來之後照常結束', async () => {
    const hold = gate()
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    e.newGame({ seed: 7, testContent: [PACK], testProvider: new FakeProvider({ byTask: { judge: [(req: AiRequest): FakeReply => ({ ...goodReply(req), hold: hold.promise })] } }) })
    expect(e.createCharacter(DRAFT)).toEqual([])
    e.setAi({ useAi: true })
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
    await router.push('/')
    const m = mountHeadless(DialogHost, {}, [pinia, router])
    const ui = useUi()
    ui.open('talk'); ui.open('work')
    expect(ui.stack.map((d) => d.name)).toEqual(['talk', 'work'])
    const p = e.act({ kind: 'free', text: '我問老闆今天有沒有貨' })
    await vi.waitFor(() => expect(e.judging?.status).toBe('running'))
    await vi.waitFor(() => expect(ui.stack.map((d) => d.name)).toEqual(['talk'])) // 打工關了、對話留著
    expect(e.busy).toBe(true) // AI 還沒跑完：關是在等的時候，不是等完
    hold.release()
    await p
    expect(m.errors).toEqual([])
    expect(ui.stack.map((d) => d.name)).toEqual(['talk'])
    m.unmount()
  })
})
