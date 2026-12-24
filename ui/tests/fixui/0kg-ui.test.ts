// 0kg 的介面部分（測試 session QD-6 報告）。不變式 3790～3792：
//  ・3790 鎖住的視窗（事件、任務點、副本選面）的遮罩蓋在狀態列上：點到快速存檔、快速讀檔鈕就替它們按下去（任務視窗開著也能快速存檔）；
//    點到狀態列的其他地方不論高度都說明原因（以前只在最上面 56px 內才說，手機上存讀檔那一排在第二列，點了完全沒反應）。
//  ・3791 快速存檔打包出事（丟錯）時也回傳失敗與原因，不讓畫面完全沒反應。
//  ・3792 事件的「我要做別的」沒做成（丟錯、busy、停在半路、被取消）都說出原因並留著寫好的字；做成了事件卻還開著也說一聲；做成了才清掉輸入。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import Dialog from '../../src/components/Dialog.vue'
import EventBody from '../../src/components/EventBody.vue'
import { useEngine } from '../../src/stores/engine'
import { useSaves } from '../../src/stores/saves'
import { useUi } from '../../src/stores/ui'
import { memorySaveStorage, setSaveStorage } from '../../src/lib/saveStore'
import { mountHeadless } from '../helpers/headlessMount'
import { DRAFT, PACK } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const src = (p: string): string => readFileSync(p, 'utf8')
let db = memorySaveStorage()
beforeEach(() => { db = memorySaveStorage(); setSaveStorage(db) })
afterEach(() => { setSaveStorage(); delete (globalThis as { document?: unknown }).document })

function game() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  return { e, pinia, router, ui: useUi() }
}

describe('0kg 2：鎖住的視窗開著時的快速存檔', () => {
  /** 假的「這一點底下疊著的元素」：遮罩、狀態列、和一顆按鈕（有 closest 與 click） */
  function under(opts: { quick?: boolean; load?: boolean; other?: boolean; outside?: boolean }) {
    const clicks: string[] = []
    const bar = { closest: (sel: string) => (sel.includes('data-status-bar') ? bar : null) }
    const mk = (attr: string, name: string) => {
      const b = { click: () => clicks.push(name), closest: (sel: string) => (sel.includes(attr) ? b : sel.includes('data-status-bar') ? bar : null) }
      return b
    }
    const overlay = { closest: () => null }
    const list: unknown[] = [overlay]
    if (!opts.outside) list.push(opts.quick ? mk('data-quicksave-btn', 'quicksave') : opts.load ? mk('data-quickload-btn', 'quickload') : bar)
    ;(globalThis as { document?: unknown }).document = { elementsFromPoint: () => list }
    return clicks
  }
  const mount = () => {
    const { pinia, router, ui } = game()
    const m = mountHeadless(Dialog, { entryId: 0, title: '事件', locked: true }, [pinia, router])
    return { m, ui, close: (y: number) => m.setup().close({ clientX: 300, clientY: y }) }
  }

  it('點到快速存檔鈕：替它按下去，不彈「不能存」', () => {
    const { ui, close, m } = mount()
    const clicks = under({ quick: true })
    close(100) // 手機上這一排在第二列，高度超過 56
    expect(clicks).toEqual(['quicksave'])
    expect(ui.toasts).toEqual([])
    m.unmount()
  })

  it('點到快速讀檔鈕也一樣', () => {
    const { ui, close, m } = mount()
    const clicks = under({ load: true })
    close(20)
    expect(clicks).toEqual(['quickload'])
    expect(ui.toasts).toEqual([])
    m.unmount()
  })

  it('點到狀態列的其他地方（不論高度）：說明為什麼不能開存讀檔的視窗，並指出快速存讀可以用', () => {
    for (const y of [20, 100]) {
      const { ui, close, m } = mount()
      const clicks = under({ other: true })
      close(y)
      expect(clicks).toEqual([])
      expect(ui.toasts).toHaveLength(1)
      expect(ui.toasts[0]!.text).toContain('現在不能開存檔與讀檔的視窗')
      expect(ui.toasts[0]!.text).toContain('快速存檔（F5）')
      expect(ui.toasts[0]!.kind).toBe('warn')
      m.unmount()
    }
  })

  it('點到狀態列以外的地方：什麼都不做（視窗仍鎖住）', () => {
    const { ui, close, m } = mount()
    const clicks = under({ outside: true })
    close(300)
    expect(clicks).toEqual([])
    expect(ui.toasts).toEqual([])
    m.unmount()
  })

  it('原始碼：狀態列有 data-status-bar；遮罩的點擊走 lockedClick', () => {
    expect(src('src/components/StatusBar.vue')).toMatch(/<header class="status"[^>]*data-status-bar/)
    const d = src('src/components/Dialog.vue')
    expect(d).toContain('function lockedClick')
    expect(d).toMatch(/if \(props\.locked\) \{ if \(ev && !props\.silent\) lockedClick\(ev\); return \}/)
  })
})

describe('0kg 2：快速存檔打包出事', () => {
  it('打包丟錯：回傳 ok:false 與原因，快速格維持原樣（不丟出沒人接的失敗）', async () => {
    const { e } = game()
    const sv = useSaves()
    await sv.whenReady
    const ok = await sv.quickSaveResult()
    expect(ok.ok).toBe(true)
    const kept = sv.quick!.data
    const spy = vi.spyOn(e, 'save').mockImplementation(() => { throw new Error('boom') })
    const r = await sv.quickSaveResult()
    spy.mockRestore()
    expect(r.ok).toBe(false)
    expect(r.text).toContain('快速存檔失敗')
    expect(sv.quick!.data).toBe(kept)
  })

  it('存進去之後快速讀檔讀回的是剛存的這一局（沒有事件／任務視窗也一樣能走完）', async () => {
    const { e } = game()
    const sv = useSaves()
    await sv.whenReady
    expect((await sv.quickSaveResult()).ok).toBe(true)
    expect(db.rows.get('quick')?.data).toBe(sv.quick!.data)
    expect(sv.quickLoad()).toBeNull()
    expect(e.hasCharacter).toBe(true)
  })
})

describe('0kg 3：事件的「我要做別的」沒做成要說原因', () => {
  async function setupFree(result: unknown | Error) {
    const { e, pinia, router, ui } = game()
    await router.push('/')
    await router.isReady()
    const spy = vi.spyOn(e.event, 'free').mockImplementation(async () => { if (result instanceof Error) throw result; return result as never })
    const m = mountHeadless(EventBody, {}, [pinia, router])
    const s = m.setup()
    s.freeText = '我走開'
    await s.freeAction()
    return { s, ui, spy, m }
  }

  it('引擎丟錯：說「這一步沒做成」並帶出原因，寫好的字留著', async () => {
    const { s, ui, m } = await setupFree(new Error('上一條任務鏈還在跑。'))
    expect(ui.toasts.map(t => t.text)).toEqual(['這一步沒做成：上一條任務鏈還在跑。'])
    expect(s.freeText).toBe('我走開')
    m.unmount()
  })

  it('busy／refused：用引擎給的原因，字留著', async () => {
    for (const status of ['busy', 'refused']) {
      const { s, ui, m } = await setupFree({ status, reason: '引擎說的原因。', reports: [] })
      expect(ui.toasts.map(t => t.text)).toEqual(['引擎說的原因。'])
      expect(s.freeText).toBe('我走開')
      m.unmount()
    }
  })

  it('paused：說停在半路、教玩家重試或改用規則，字留著', async () => {
    const { s, ui, m } = await setupFree({ status: 'paused', reports: [] })
    expect(ui.toasts).toHaveLength(1)
    expect(ui.toasts[0]!.text).toContain('停在半路')
    expect(ui.toasts[0]!.text).toContain('改用規則')
    expect(s.freeText).toBe('我走開')
    m.unmount()
  })

  it('cancelled：說被取消、事件還開著，字留著', async () => {
    const { s, ui, m } = await setupFree({ status: 'cancelled', reports: [] })
    expect(ui.toasts[0]!.text).toContain('被取消')
    expect(s.freeText).toBe('我走開')
    m.unmount()
  })

  it('applied 而且事件已經關了：不說話、輸入清掉', async () => {
    const { s, ui, m } = await setupFree({ status: 'applied', reports: [] })
    expect(ui.toasts).toEqual([])
    expect(s.freeText).toBe('')
    m.unmount()
  })

  it('applied 但事件還開著：說一聲這件事還沒結束，輸入照樣清掉', async () => {
    const { e, pinia, router, ui } = game()
    await router.push('/')
    await router.isReady()
    vi.spyOn(e.event, 'free').mockResolvedValue({ status: 'applied', reports: [] } as never)
    vi.spyOn(e.event, 'view').mockReturnValue({ text: '', options: [], cast: [], stage: { index: 0, count: 1 } } as never)
    const m = mountHeadless(EventBody, {}, [pinia, router])
    const s = m.setup()
    s.freeText = '我走開'
    await s.freeAction()
    expect(ui.toasts[0]!.text).toContain('這件事還沒結束')
    expect(s.freeText).toBe('')
    m.unmount()
  })

  it('沒寫字：照舊提醒先寫下想做什麼（不呼叫引擎）', async () => {
    const { e, pinia, router, ui } = game()
    await router.push('/')
    await router.isReady()
    const spy = vi.spyOn(e.event, 'free')
    const m = mountHeadless(EventBody, {}, [pinia, router])
    await m.setup().freeAction()
    expect(spy).not.toHaveBeenCalled()
    expect(ui.toasts[0]!.text).toContain('先寫下想做什麼')
    m.unmount()
  })
})
