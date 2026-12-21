// 不變式 3189、3192（dev/work/0ig-small.md 第三節）。
// 0ig 的畫面部分（使用者 2026-12-11 裁決）：
// 二（畫面）：建角第 9 步的清單有「成人道具」一組，搜「眼罩」「跳蛋」找得到、分類篩選選得到、類別名稱是中文；提示不再寫「不能買成人道具」。
// 三：戰鬥畫面（現實戰鬥、內海戰鬥、輿論戰）按 F5 或 Ctrl+S 攔下來，提示「戰鬥中不能快速存檔」，不存檔；別的畫面照舊。
// 不變式（待編號）：見 dev/work/0ig-small.md 第三節。規則（能買什麼、點數）是引擎的，這裡只看畫面接得上。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'
import { NO_FILTER, arrange, categoryChoices } from '../../src/lib/gearPickView'
import { COMBAT_ROUTES, QUICKSAVE_IN_COMBAT, SHORTCUTS, keyAction } from '../../src/lib/keys'
import gearSrc from '../../src/components/creation/GearStep.vue?raw'
import appSrc from '../../src/App.vue?raw'
import type { CreationDraft } from '@engine/src/features/creation'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const draft = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'],
} as unknown as CreationDraft

describe('0ig 二：建角第 9 步的成人道具（待編號）', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('正式世界的目錄有「成人道具」一組；清單的搜尋找得到眼罩與跳蛋；分類選單有成人道具', () => {
    const e = useEngine()
    e.pickWorld('formal')
    const groups = e.creation.catalog(draft).gear
    expect(groups.map((g) => g.group)).toContain('成人道具')
    const cards = groups.flatMap((g) => g.rows).map((r) => ({ id: r.id, name: r.name, desc: r.desc, brand: r.brand, category: r.category, grade: r.grade, points: r.points, price: r.price, slots: r.slots ?? [], block: r.block }))
    const search = (q: string): string[] => arrange(cards, 'default', { ...NO_FILTER, query: q }, []).map((c) => c.id)
    expect(search('眼罩')).toContain('it_toy_eye_mask')
    expect(search('跳蛋')).toContain('it_toy_vibrating_egg')
    expect(arrange(cards, 'default', { ...NO_FILTER, category: 'toy' }, []).length).toBeGreaterThan(20)
    expect(categoryChoices(cards, (c) => (c === 'toy' ? '成人道具' : c)).some((o) => o.id === 'toy' && o.name === '成人道具')).toBe(true)
  })

  it('GearStep：類別名稱寫「成人道具」；提示不再說不能買成人道具（還是不能買義體與藥）', () => {
    expect(gearSrc).toContain("toy: '成人道具'")
    expect(gearSrc).not.toContain('藥、成人道具')
    expect(gearSrc).toContain('不能買義體（義體使用上一步的點數）與藥')
  })
})

describe('0ig 三：戰鬥中攔下 F5（待編號）', () => {
  const MAIN = { typing: false, dialogOpen: false, canMove: true, inGame: true, onMain: true }
  const COMBAT = { typing: false, dialogOpen: false, canMove: false, inGame: false, onMain: false, inCombat: true }

  it('戰鬥畫面按 F5、Ctrl+S（含 Mac 的 Cmd+S）是「攔下」，不是快速存檔；打字與對話框開著也一樣攔', () => {
    expect(keyAction({ key: 'F5' }, COMBAT)).toEqual({ type: 'quicksave_blocked' })
    expect(keyAction({ key: 's', ctrlKey: true }, COMBAT)).toEqual({ type: 'quicksave_blocked' })
    expect(keyAction({ key: 's', metaKey: true }, COMBAT)).toEqual({ type: 'quicksave_blocked' })
    expect(keyAction({ key: 'F5' }, { ...COMBAT, typing: true, dialogOpen: true })).toEqual({ type: 'quicksave_blocked' })
  })

  it('別的畫面照舊：遊戲畫面存檔、其他畫面什麼都不做（F5 交給瀏覽器）；F9 與其他鍵不受影響', () => {
    expect(keyAction({ key: 'F5' }, MAIN)).toEqual({ type: 'quicksave' })
    expect(keyAction({ key: 'F5' }, { ...MAIN, inGame: false })).toBeNull()
    expect(keyAction({ key: 'F5' }, { ...MAIN, inCombat: false })).toEqual({ type: 'quicksave' })
    expect(keyAction({ key: 'F9' }, COMBAT)).toBeNull()
    expect(keyAction({ key: '1' }, COMBAT)).toBeNull()
  })

  it('戰鬥的路由是現實戰鬥、內海戰鬥、輿論戰；App 把它接進按鍵的情境、攔下來時提示並不存檔', () => {
    expect([...COMBAT_ROUTES].sort()).toEqual(['/combat', '/netcombat', '/opinion'])
    expect(QUICKSAVE_IN_COMBAT).toBe('戰鬥中不能快速存檔。')
    expect(appSrc).toContain('inCombat: inCombatNow(route.path') // 0ke-C：輿論戰頁要有進行中的才算
    const at = appSrc.indexOf("case 'quicksave_blocked'")
    expect(at).toBeGreaterThan(0)
    const line = appSrc.slice(at, appSrc.indexOf('\n', at))
    expect(line).toContain('ui.toast(QUICKSAVE_IN_COMBAT')
    expect(line).not.toContain('quickSave')
  })

  it('快捷鍵表（設定的「顯示」）說明戰鬥中不能存', () => {
    expect(SHORTCUTS.find((s) => s.keys.includes('F5'))!.name).toContain('戰鬥中不能存')
  })
})
