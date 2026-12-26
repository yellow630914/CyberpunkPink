// v0.1.7 F4（dev/work/verify-v017-C.md 的 C8c、C9）：右欄「下一步」先每條線各一步；自動跳出的視窗排隊，不疊在一起蓋住「開戰」。不變式 4831～4833。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { QuestLogGroup } from '@engine/src/features/quest'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import ContactCard from '../../src/components/commission/ContactCard.vue'
import StageDialog from '../../src/components/commission/StageDialog.vue'
import EventDialog from '../../src/dialogs/EventDialog.vue'
import QuestDialog from '../../src/dialogs/QuestDialog.vue'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import { nextStepMarkers } from '../../src/lib/questNext'
import { useUi } from '../../src/stores/ui'
import { mountHeadless } from '../helpers/headlessMount'
import { html, setup } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
beforeEach(() => {
  vi.stubGlobal('document', { documentElement: { dataset: {} }, activeElement: null })
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})

describe('不變式 4832：C8c：下一步先每條線各一步', () => {
  const q = (id: string, steps: number, o: Record<string, unknown> = {}) => ({ id, title: id, summary: '', line: 'main', status: 'active', since: 1, day: null, new: false, seen: true, done: [], missed: [], open: Array.from({ length: steps }, (_, i) => ({ node: `${id}${i + 1}`, title: '點', where: null })), ...o })
  const log = (...quests: unknown[]): QuestLogGroup[] => [{ line: 'main', name: '主線', quests }] as unknown as QuestLogGroup[]
  it('四步的線不佔掉別條線的位子；還有位子才補第二步；還沒開的下一步（next）也算一步', () => {
    const rows = (max: number) => nextStepMarkers(log(q('a', 4), q('b', 1), q('c', 0, { next: [{ node: 'c1', title: '點', where: null, why: '要在 19 點之後' }] }), q('d', 2)), max).map((m) => m.node)
    expect(rows(4)).toEqual(['a1', 'b1', 'c1', 'd1'])
    expect(rows(6)).toEqual(['a1', 'b1', 'c1', 'd1', 'a2', 'd2'])
    expect(rows(2)).toEqual(['a1', 'b1'])
  })
})

describe('不變式 4831：C1c：那個人在自己隊上時，任務標記也直接開和他的對話', () => {
  it('pickMarker 認得隊員（隊員不在「附近的人」名單裡）', () => {
    expect(mainSrc).toContain('e.state.party.includes(m.where.id) || e.people.nearby()')
  })
})

describe('不變式 4833：C9：自動跳出的視窗排隊', () => {
  const CARD = { how: 'seen', title: '被看到了', group: 'g', name: '守衛', why: null, faction: null, foes: [{ name: '保安', grade: 1, count: 2 }], by: 'g1', zone: null, found: '他看見你了。', first: 'foe', reinforce: 0, choices: [{ id: 'engage', label: '開戰', block: null }] }

  it('9a：事件（或任務的結果）開著時遭遇卡、選面視窗先不畫，關掉再出現；設定開著時遭遇卡也讓', async () => {
    const { pinia, e } = setup()
    const ui = useUi()
    expect((await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    expect((await e.fixer.go('of_ui_a')).status).toBe('applied')
    vi.spyOn(e.commission, 'contact').mockReturnValue(CARD as never)
    const shown = async (): Promise<[boolean, boolean]> => [(await html(pinia, ContactCard)).includes('data-contact-choice="engage"'), /data-stage-(dialog|bar)/.test(await html(pinia, StageDialog))]
    expect(await shown()).toEqual([true, true])
    for (const id of ['event', 'quest'] as const) {
      ui.setFront(id, true)
      expect(await shown(), id).toEqual([false, false])
      ui.setFront(id, false)
    }
    const view = vi.spyOn(e.event, 'view').mockReturnValue({ event: 'x' } as never)
    expect(await shown()).toEqual([false, false])
    view.mockRestore()
    expect(await shown()).toEqual([true, true])
    ui.open('settings')
    expect((await shown())[0]).toBe(false)
  })

  it('「要先動手嗎」開著時「雇主中途打來」跳出來：遭遇卡先收起來，事件回應完、結果按掉才再出現，一次只有一個框', async () => {
    const { pinia, e } = setup()
    const ui = useUi()
    expect((await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    expect((await e.fixer.go('of_ui_a')).status).toBe('applied')
    vi.spyOn(e.commission, 'contact').mockReturnValue({ ...CARD, how: 'ask', title: '要先動手嗎', choices: [{ id: 'engage', label: '先動手', block: null }, { id: 'leave', label: '算了', block: null }] } as never)
    const card = async (): Promise<boolean> => (await html(pinia, ContactCard)).includes('先動手')
    expect(await card()).toBe(true)
    const view = vi.spyOn(e.event, 'view').mockReturnValue({ event: 'ct_client_calls', title: '雇主中途打來', stage: { index: 0, count: 1 } } as never)
    const m = mountHeadless(EventDialog, {}, [pinia])
    expect([ui.fronts.event, await card()]).toEqual([true, false])
    // 選完：事件收掉，結果小窗還在，卡片照舊讓著
    m.setup().result = { id: 'r1', texts: [], changes: [] }
    view.mockReturnValue(null)
    ui.setFront('event', true)
    expect(await card()).toBe(false)
    m.unmount()
    expect([ui.fronts.event, await card()]).toEqual([false, true])
  })

  it('9b：事件只剩結果的時候開打：結果小窗先收起來，打完再出現；戰鬥中途問玩家的事件照舊開著', () => {
    const { pinia, e } = setup()
    const ui = useUi()
    const m = mountHeadless(EventDialog, {}, [pinia])
    expect(ui.fronts.event).toBe(false)
    ui.eventResult = { id: 'r1', texts: [], changes: [] }
    const s = m.setup()
    s.result = ui.eventResult
    expect(ui.fronts.event).toBe(true)
    e.startBattle(BATTLE_SETUPS.encounter())
    expect(e.inBattle).toBe(true)
    expect(ui.fronts.event).toBe(false)
    m.unmount()
    expect(ui.fronts.event).toBe(false)

    vi.spyOn(e.event, 'view').mockReturnValue({ event: 'x', stage: { index: 0, count: 1 } } as never)
    const again = mountHeadless(EventDialog, {}, [pinia])
    expect(ui.fronts.event).toBe(true)
    again.unmount()
  })

  it('事件的結果還開著時，任務視窗也先讓', () => {
    const { pinia, e } = setup()
    const ui = useUi()
    vi.spyOn(e.quest, 'result').mockReturnValue({ report: 'r1', quest: 'q', node: 'n', texts: [] } as never)
    const m = mountHeadless(QuestDialog, {}, [pinia])
    expect(ui.fronts.quest).toBe(true)
    ui.setFront('event', true)
    expect(ui.fronts.quest).toBe(false)
    ui.setFront('event', false)
    expect(ui.fronts.quest).toBe(true)
    m.unmount()
    expect(ui.fronts.quest).toBe(false)
  })
})
