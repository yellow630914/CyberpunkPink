// 驗收測試：dev/work/0bk-ai-in-background.md「waitingAction」（cpp-ui）。不變式 2855。
// 引擎的 Game.waitingAction() 讀正在跑的那一步的行動名，store 的 waitingAction 轉給 DialogHost；
// { keep } 視窗（背包 bag）在判定開始時：keep 的行動（gear.*）留著，其他行動關掉。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { FakeProvider, goodReply } from '@engine/src'
import type { AiRequest, ContentPack, FakeReply } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { closesOnWait } from '../../src/lib/closeOnLog'
import DialogHost from '../../src/components/DialogHost.vue'
import hostSrc from '../../src/components/DialogHost.vue?raw'
import { mountHeadless } from '../helpers/headlessMount'
import { DRAFT, PACK } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const kind = (id: string) => ({ id, name: id, attr: 'charm', skill: 'negotiate', dc: 'normal', minutes: 10, max_minutes: 30 })
const KINDS = { id: 'wa_kinds', content: { action_kind: [kind('gear.equip'), kind('tool.misc')] } } as unknown as ContentPack

const gate = () => { let release!: () => void; const promise = new Promise<void>((r) => { release = r }); return { promise, release } }

async function begin() {
  const hold = gate()
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK, KINDS], testProvider: new FakeProvider({ byTask: { judge: [(req: AiRequest): FakeReply => ({ ...goodReply(req), hold: hold.promise }), (req: AiRequest): FakeReply => ({ ...goodReply(req), hold: hold.promise })] } }) })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.setAi({ useAi: true })
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await router.push('/')
  const m = mountHeadless(DialogHost, {}, [pinia, router])
  return { e, ui: useUi(), hold, m }
}

describe('0bk waitingAction', () => {
  beforeEach(() => { try { localStorage.clear() } catch { /* 沒有 localStorage */ } })

  it('沒有在跑的鏈是 null；跑的是行動鏈時是那個行動的 kind；結束之後又回到 null', async () => {
    const { e, hold, m } = await begin()
    expect(e.waitingAction).toBeNull()
    const p = e.act({ kind: 'free', text: '我四處看看' })
    await vi.waitFor(() => expect(e.judging?.status).toBe('running'))
    expect(e.waitingAction).toBe('free')
    hold.release()
    await p
    expect(e.waitingAction).toBeNull()
    m.unmount()
  })

  it('背包（{ keep: /^gear\\./ }）：gear.equip 開始判定時留著', async () => {
    expect(closesOnWait('bag', 'gear.equip')).toBe(false)
    const { e, ui, hold, m } = await begin()
    ui.open('bag')
    const p = e.act({ kind: 'gear.equip', text: '換上外套' })
    await vi.waitFor(() => expect(e.judging?.status).toBe('running'))
    expect(e.waitingAction).toBe('gear.equip')
    await new Promise((r) => setTimeout(r, 50))
    expect(ui.stack.map((d) => d.name)).toEqual(['bag'])
    hold.release()
    await p
    expect(m.errors).toEqual([])
    m.unmount()
  })

  it('背包：別的行動開始判定時關掉（回主畫面，日誌顯示判定卡）；上面的打工也一起收', async () => {
    const { e, ui, hold, m } = await begin()
    ui.open('bag'); ui.open('work')
    const p = e.act({ kind: 'tool.misc', text: '整理工具' })
    await vi.waitFor(() => expect(e.judging?.status).toBe('running'))
    expect(e.waitingAction).toBe('tool.misc')
    await vi.waitFor(() => expect(ui.stack).toHaveLength(0))
    expect(e.busy).toBe(true)
    hold.release()
    await p
    expect(m.errors).toEqual([])
    m.unmount()
  })

  it('接線：DialogHost 直接讀 eng.waitingAction，不再用型別轉換', () => {
    expect(hostSrc).toContain('ui.closeOnWait(eng.waitingAction)')
    expect(hostSrc).not.toContain('as unknown as')
    expect(hostSrc).not.toContain('待總指揮套上')
  })
})
