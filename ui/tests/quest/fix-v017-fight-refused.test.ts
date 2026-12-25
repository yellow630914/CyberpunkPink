// fix-v017 第 3 項：任務點的戰鬥開不起來時（資料放錯戰場的敵人、引擎丟例外），按「開打」要看得到一句中文——不露兵種的 id 與欄位名，視窗留著、「先放著」照樣能按。
// 任務、事件、委託、子網、遭遇卡都走 store 的 commitDrafts；格子上走進遭遇走 world.walk。引擎用真的，壞掉的敵人放在測試自帶的小任務線裡。
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { Game } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import QuestDialog from '../../src/dialogs/QuestDialog.vue'
import { FIGHT_BROKEN, STEP_BROKEN, playerReason } from '../../src/lib/refusal'
import { mountHeadless } from '../helpers/headlessMount'
import { LANE_BLOCK, MARK_OFFICE, Q_KEYS, lanePack } from '../helpers/cy2d-quest-lane'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
afterEach(() => { vi.restoreAllMocks() })

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'],
}

/** 開到第一個任務點的視窗：那一點是打一場，敵人是 foe。 */
async function atFight(foe: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pack = structuredClone(lanePack()) as any
  const q = pack.content.quest.find((x: { id: string }) => x.id === Q_KEYS)
  q.nodes[0] = { id: 'key', title: '門口有人守著', kind: 'combat', at: q.nodes[0].at, text: '有人守著。', combat: { foes: [{ en: foe }] }, success: { text: '過了。', set_flags: ['oth_cy_key'] } }
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine(), ui = useUi()
  expect(e.newGame({ seed: 5, draft: DRAFT, testContent: [pack] })).toEqual([])
  expect((await e.world.arrive(LANE_BLOCK, MARK_OFFICE)).status).toBe('applied')
  expect((await e.quest.talk(Q_KEYS)).status).toBe('applied')
  expect((await e.quest.open(Q_KEYS, 'key')).status).toBe('applied')
  return { e, ui, m: mountHeadless(QuestDialog, {}, [pinia]) }
}

describe('任務的戰鬥開不起來（fix-v017）', () => {
  it('蕾絲放進現實的戰鬥：提示一句中文、不露內部 id，原文記到 console；視窗還在、放得下', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { e, ui, m } = await atFight('en_lace_wild_lamp')
    await m.setup().choose()
    expect(ui.toasts.map((t) => [t.text, t.kind])).toEqual([[FIGHT_BROKEN, 'warn']])
    expect(FIGHT_BROKEN).not.toMatch(/[A-Za-z_]/)
    expect(err.mock.calls.flat().join('')).toContain('en_lace_wild_lamp')
    expect(m.errors).toEqual([])
    expect(e.inBattle).toBe(false)
    expect(e.busy).toBe(false)
    expect(e.quest.window()).toMatchObject({ node: 'key', step: 'open', can_leave: true })
    await m.setup().leave()
    expect(e.quest.window()).toBeNull()
    m.unmount()
  })

  it('提交時丟出來的不是「擋下」而是程式的錯：一樣提示一句，不是靜靜的沒反應', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { e, ui, m } = await atFight('en_nora_hound')
    const boom = vi.spyOn(Game.prototype, 'commitNarrated').mockRejectedValue(new Error('foes[0].en 壞了'))
    await m.setup().choose()
    expect(ui.toasts.map((t) => t.text)).toEqual([STEP_BROKEN])
    expect(err).toHaveBeenCalled()
    expect(m.errors).toEqual([])
    expect(e.busy).toBe(false)
    expect(e.quest.window()).toMatchObject({ node: 'key', step: 'open', can_leave: true })
    // 好的敵人照樣開得了
    boom.mockRestore()
    await m.setup().choose()
    expect(e.inBattle).toBe(true)
    m.unmount()
  })

  it('格子上走進開不起來的遭遇：同一句；引擎寫給玩家的原因照原樣', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { e, m } = await atFight('en_nora_hound')
    vi.spyOn(Game.prototype, 'gridMove').mockReturnValue({ status: 'refused', reason: '這裡的戰鬥開不起來（沒有 en_nope 這個敵人）。', reports: [] })
    expect(e.world.walk('east')).toEqual({ ok: false, reason: FIGHT_BROKEN })
    for (const same of ['你沒有甲板，不能在內海戰鬥。', '正在戰鬥，先把這一場打完。', '「俘虜」被你的內容篩選關掉了，這一場開不起來。']) expect(playerReason(same)).toBe(same)
    m.unmount()
  })
})
