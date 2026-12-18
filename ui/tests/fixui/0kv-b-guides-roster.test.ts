// 0kv-B：開戰觸發的指南開戰就跳（只限資料裡 trigger.beat 是 battle.start 的）；名冊成員卡的離隊／歸隊（接引擎的召集 muster）。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { ContentPack } from '@engine/src'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { useSettings } from '../../src/stores/settings'
import { useGuides } from '../../src/lib/useGuides'
import { crewAfter } from '../../src/lib/peopleView'
import { DRAFT } from '../commission/fixtures'
import rosterSrc from '../../src/dialogs/RosterDialog.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
const G = (id: string, trigger: Rec): Rec => ({
  id, name: `${id} 名`, category: 'combat', title: `${id} 的標題`, summary: `${id} 的一句說明。`, trigger,
  pages: [{ image: `圖：${id}。`, text: `${id} 的第一頁。` }],
})
const PACK = {
  id: 'kvb_guides',
  content: { guide: [
    G('g_a_start', { beat: { tag: 'battle.start', mode: 'meat' } }),
    G('g_b_list', { beat: ['overload', { tag: 'battle.start', mode: 'net' }] }),
    G('g_c_ui', { ui: 'u_bag' }),
    G('g_d_ui', { ui: 'u_main' }),
  ] },
} as unknown as ContentPack

function start() {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 7, draft: DRAFT as never, testContent: [PACK] })).toEqual([])
  e.setAi({ useAi: false })
  const st = useSettings()
  st.s.guidePopups = true
  return { e, ui: useUi(), g: useGuides() }
}
beforeEach(() => {
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  setActivePinia(createPinia())
})

describe('0kv-B 開戰觸發的指南', () => {
  it('戰鬥中：開戰觸發的指南照跳；其他指南先不跳，戰鬥結束後才補', () => {
    const { e, ui, g } = start()
    g.prime()
    e.startBattle(BATTLE_SETUPS.encounter(1))
    expect(e.inBattle).toBe(true)
    e.guides.markUi('u_bag')
    e.guides.mark('g_b_list', 'got')
    g.popNew()
    // 引擎在真的開戰時自己收了 g_a_start（beat battle.start）：戰鬥中照跳；一張一張來
    expect(ui.stack.map(d => d.props.guideId)).toEqual(['g_a_start'])
    ui.close()
    g.popNew()
    expect(ui.stack.map(d => d.props.guideId)).toEqual(['g_b_list'])
    // 一輪最多兩張；ui 鍵那張（非開戰觸發）戰鬥中不跳，留紅點
    ui.close()
    g.popNew()
    expect(ui.stack).toHaveLength(0)
    expect(e.guides.log().unseen).toContain('g_c_ui')
  })

  it('戰鬥中非開戰觸發的指南不跳（只有開戰收的那張跳）', () => {
    const { e, ui, g } = start()
    g.prime()
    e.startBattle(BATTLE_SETUPS.encounter(1))
    e.guides.markUi('u_main')
    g.popNew()
    expect(ui.stack.map(d => d.props.guideId)).toEqual(['g_a_start'])
    ui.close()
    g.popNew()
    expect(ui.stack).toHaveLength(0)
    expect(e.guides.log().unseen).toContain('g_d_ui')
  })

  it('開戰觸發判斷只看資料的 trigger.beat（字串、物件、陣列）', () => {
    const { e } = start()
    const beats = (id: string) => e.guides.of(id)?.trigger.beat
    expect(beats('g_a_start')).toMatchObject({ tag: 'battle.start' })
    expect(Array.isArray(beats('g_b_list'))).toBe(true)
    expect(beats('g_c_ui')).toBeUndefined()
  })
})

describe('0kv-B 名冊的離隊／歸隊', () => {
  it('crewAfter：離隊只拿掉這個人、同行不動；歸隊排進隊伍並從同行拿掉；主角不算', () => {
    expect(crewAfter(['pc', 'a', 'b'], 'pc', ['c'], 'a', false)).toEqual({ party: ['b'], tag: ['c'] })
    expect(crewAfter(['pc', 'a'], 'pc', ['c', 'd'], 'c', true)).toEqual({ party: ['a', 'c'], tag: ['d'] })
    expect(crewAfter(['pc'], 'pc', [], 'a', true)).toEqual({ party: ['a'], tag: [] })
  })
  it('名冊卡用引擎的召集：musterBlocks 的原因寫在灰鈕上，按下去是 fixer.muster', () => {
    expect(rosterSrc).toContain('e.fixer.musterBlocks(')
    expect(rosterSrc).toContain('e.fixer.muster(')
    expect(rosterSrc).toContain('data-leave-party')
    expect(rosterSrc).toContain('data-join-party')
    expect(rosterSrc).toMatch(/:reason="crewWhy\(m\.id, false\)"/)
  })
  it('引擎拒絕：不在名冊的人排進隊伍有原因', () => {
    const { e } = start()
    const p = crewAfter(e.fixer.party(), e.state.pc, [], 'nobody', true)
    expect(e.fixer.musterBlocks(p.party, p.tag).join('')).not.toBe('')
  })
})
