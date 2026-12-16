// 0cs-4A 指南的引擎（features/guides、Game.markGuideUi）。
// 工單：dev/work/0cs-4-guides.md（「4A 引擎」的驗收 1～6；名稱與語意照該檔「介面（0cs 第 0 波定）」）。
// 不變式 3673～3674：同一張指南的 got 只記一次；引擎觸發指南不改變亂數游標（rng.cursor），也不進回退步數。
// 整張的驗收（讀正式包）在 tests/pending/0cs-4-guides.pack.test.ts。
// 4A 加的觸發寫法（見 dev/work/0cs-4-guides.md「4A 查證結果」）：trigger.beat（報告時間軸的拍的標籤）、change / beat 的物件寫法（比欄位，null 是沒有這個欄位）。
//
// 用 makeWorldGame（全部功能：4A 把 guidesFeature 加進 features/index.ts 之後它就在裡面，這裡不再另外加）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Report } from '../../src'
import { ContentError, GUIDE_ACTION } from '../../src'
import type { Game } from '../../src/shell/game'
import { guideOf, guidesView } from '../../src/features/guides'
import { makeWorldGame, passTime } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 假資料 ----

const G = (id: string, category: string, trigger: Rec, o: Rec = {}): Rec => ({
  id, category, title: `${id} 的標題`, summary: '一句說明。', trigger, pages: [{ image: '圖：一張示意圖。', text: '兩三句說明。' }], ...o,
})
const GUIDES = [
  G('g_cs_check', 'basic', { check: true }, { order: 2 }),
  G('g_cs_action', 'basic', { action: 'cs.' }, { order: 1 }),
  G('g_cs_change', 'basic', { change: 'cred' }),
  G('g_cs_slot', 'basic', { slot: true }),
  G('g_cs_when', 'basic', { when: { kind: 'flag', key: 'cs_guide_flag' } }),
  G('g_cs_gear', 'character', { ui: 'gear' }),
  G('g_cs_bag', 'character', { ui: 'bag', action: 'cs.bag' }),
  G('g_cs_adult', 'adult', { action: 'cs.adult' }, { tags: ['cs_kink'] }),
  G('g_cs_beat', 'combat', { beat: 'cs.beat' }),
  G('g_cs_beatobj', 'combat', { beat: { tag: 'cs.beat', mode: 'net' } }),
  G('g_cs_chobj', 'combat', { change: { op: 'flag', key: 'cs_obj', nofield: null } }),
  G('g_cs_ui2', 'system', { ui: ['gear', 'saveui'] }),
]
const pack = (guides: Rec[] = GUIDES): ContentPack => ({ id: 'cs_guides', content: { guide: guides } } as unknown as ContentPack)
const world = (o: { contentOff?: string[]; guides?: Rec[] } = {}): Game =>
  makeWorldGame({ content: [pack(o.guides)], ...(o.contentOff ? { patch: { rules: { contentOff: o.contentOff } as never } } : {}) }).game

const commit = (g: Game, action: string, changes: Change[] = []): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } })
const got = (g: Game): string[] => g.guides().got
const marks = (g: Game): number => g.state.reports.filter((r) => r.action === GUIDE_ACTION).length

// ===================================================================================================================

describe('1. trigger.check：第一次擲骰的那一份報告之後收進來；第二次不再記', () => {
  it('自由行動（AI 關著，程式判定擲一次骰）之後 got 有 g_cs_check；再擲一次 guide.mark 沒有多一份', async () => {
    const g = world()
    expect(got(g)).not.toContain('g_cs_check')
    await g.act({ kind: 'free', text: '我看看四周', attr: 'intellect', skill: 'streetwise' })
    expect(got(g)).toContain('g_cs_check')
    const n = g.state.reports.length
    await g.act({ kind: 'free', text: '我再看一次', attr: 'intellect', skill: 'streetwise' })
    expect(got(g).filter((id) => id === 'g_cs_check')).toHaveLength(1)
    expect(g.state.reports.slice(n).filter((r) => r.action === GUIDE_ACTION).flatMap((r) => r.changes).some((c) => (c as Rec).id === 'g_cs_check')).toBe(false)
  })
})

describe('2. action 前綴、change、slot、when', () => {
  it('action：cs. 開頭的報告觸發；別的不觸發', () => {
    const g = world()
    commit(g, 'test.setup')
    expect(got(g)).not.toContain('g_cs_action')
    commit(g, 'cs.ping')
    expect(got(g)).toContain('g_cs_action')
  })

  it('change：報告裡有 cred 變更才觸發', () => {
    const g = world()
    commit(g, 'test.setup', [{ op: 'flag', key: 'x', value: true } as Change])
    expect(got(g)).not.toContain('g_cs_change')
    commit(g, 'test.setup', [{ op: 'cred', delta: 10 } as Change])
    expect(got(g)).toContain('g_cs_change')
  })

  it('slot：報告前後的時段不同才觸發（過 10 分鐘不算，過 6 小時算）', () => {
    const g = world()
    passTime(g, 10)
    expect(got(g)).not.toContain('g_cs_slot')
    passTime(g, 360)
    expect(got(g)).toContain('g_cs_slot')
  })

  it('when：條件成立的那一份報告之後', () => {
    const g = world()
    commit(g, 'test.setup')
    expect(got(g)).not.toContain('g_cs_when')
    commit(g, 'test.setup', [{ op: 'flag', key: 'cs_guide_flag', value: true } as Change])
    expect(got(g)).toContain('g_cs_when')
  })

  it('guide.mark 自己的報告不再觸發（防遞迴）：觸發一張只多一份 guide.mark', () => {
    const g = world()
    const n = marks(g)
    commit(g, 'cs.ping')
    expect(marks(g)).toBe(n + 1)
  })
})

describe('3. markGuideUi(key)', () => {
  it('記 trigger.ui 是那個鍵的那幾張、回 true；再按一次回 false；沒有那個鍵回 false', () => {
    const g = world()
    expect(g.markGuideUi('gear')).toBe(true)
    expect(got(g)).toContain('g_cs_gear')
    expect(got(g)).not.toContain('g_cs_bag')
    expect(g.markGuideUi('gear')).toBe(false)
    expect(g.markGuideUi('no_such_key')).toBe(false)
    // 寫了 ui 又寫了 action 的：兩條路都觸發得到（任一）
    commit(g, 'cs.bag')
    expect(got(g)).toContain('g_cs_bag')
  })
})

describe('4. 成人的指南', () => {
  it('玩家關掉那個標籤時不觸發、guidesView 不列；開著時觸發、照類分組列出', () => {
    const off = world({ contentOff: ['cs_kink'] })
    commit(off, 'cs.adult')
    expect(got(off)).not.toContain('g_cs_adult')
    expect(guidesView(off.k, off.state).flatMap((c) => c.guides.map((x) => x.id))).not.toContain('g_cs_adult')

    const on = world()
    commit(on, 'cs.adult')
    commit(on, 'cs.ping')
    on.markGuideUi('gear')
    expect(got(on)).toContain('g_cs_adult')
    const view = guidesView(on.k, on.state)
    // 類照 UI 3.6 的順序（basic、character、…、adult、system），只列有收過的類；同一類照 order 再照 id
    expect(view.map((c) => c.category)).toEqual(['basic', 'character', 'adult', 'system'])
    expect(view[0]!.guides.map((x) => x.id)).toEqual(['g_cs_action'])
    expect(view[2]!.guides[0]).toEqual({ id: 'g_cs_adult', category: 'adult', title: 'g_cs_adult 的標題', summary: '一句說明。', pages: [{ image: '圖：一張示意圖。', text: '兩三句說明。' }], seen: false })
    expect(guideOf(on.k, 'g_cs_adult')).toMatchObject({ id: 'g_cs_adult', category: 'adult' })
    expect(guideOf(on.k, 'g_nosuch')).toBeNull()
  })
})

describe('5. 回退、不算回合', () => {
  it('觸發的那一步回退之後：那一步的變更撤掉、收過的指南保留；guide.mark 不進回退步數', () => {
    const g = world()
    commit(g, 'cs.ping', [{ op: 'flag', key: 'cs_x', value: true } as Change])
    expect(got(g)).toContain('g_cs_action')
    expect(g.undoSteps(1)).toBe(true)
    expect(g.state.flags.cs_x).not.toBe(true)
    expect(got(g)).toContain('g_cs_action')
  })

  it('不變式 3674：觸發指南不推進亂數游標（和沒有指南內容的同一局比）', () => {
    const a = world()
    const b = world({ guides: [] })
    for (const g of [a, b]) {
      commit(g, 'cs.ping')
      commit(g, 'test.setup', [{ op: 'cred', delta: 10 } as Change])
    }
    expect(got(a).length).toBeGreaterThan(0)
    expect(a.state.rng.cursor).toBe(b.state.rng.cursor)
  })
})

describe('6. 載入', () => {
  it('格式：id 不是 g_ 開頭、category 不在九類、pages 0 頁或 5 頁、trigger 空的 → ContentError', () => {
    const bad = (o: Rec) => () => world({ guides: [G('g_cs_bad', 'basic', { check: true }, o)] })
    // 每一種都是 ContentError，訊息指出是哪個欄位
    const err = (fn: () => unknown, field: RegExp) => {
      expect(fn).toThrow(ContentError)
      expect(fn).toThrow(field)
    }
    err(() => world({ guides: [G('x_cs', 'basic', { check: true })] }), /g_/)
    err(bad({ category: 'misc' }), /category/)
    err(bad({ pages: [] }), /pages/)
    err(bad({ pages: Array.from({ length: 5 }, () => ({ image: '圖：x', text: 'y' })) }), /pages/)
    err(bad({ trigger: {} }), /trigger/)
    err(bad({ trigger: { when: { kind: 'no_such_condition' } } }), /no_such_condition|when/)
  })
})

describe('7. 4A 加的觸發寫法與引擎細節', () => {
  const beatReport = (g: Game, data: Rec): Report[] =>
    g.commit({ kind: 'system', action: 'cs.test', location: {}, party: [], timeline: [{ layer: 'meat', text: '一拍。', tag: 'cs.beat', data } as never], changes: [], outcome: { result: 'ok', summary: '測試用的提交。' } })

  it('beat（字串）：時間軸上有那個標籤的拍就觸發；物件寫法要欄位也對上', () => {
    const g = world()
    beatReport(g, { mode: 'meat' })
    expect(got(g)).toContain('g_cs_beat')
    expect(got(g)).not.toContain('g_cs_beatobj')
    beatReport(g, { mode: 'net' })
    expect(got(g)).toContain('g_cs_beatobj')
  })

  it('change 的物件寫法：欄位對上才觸發；null 是沒有這個欄位', () => {
    const g = world()
    commit(g, 'test.setup', [{ op: 'flag', key: 'cs_other', value: true } as Change])
    expect(got(g)).not.toContain('g_cs_chobj')
    commit(g, 'test.setup', [{ op: 'flag', key: 'cs_obj', value: true } as Change])
    expect(got(g)).toContain('g_cs_chobj')
  })

  it('同一個提交裡同一張只記一次（連鎖的後續報告不重複發 guide.mark）', () => {
    const g = world()
    const n = marks(g)
    // 一份報告同時觸發 g_cs_action 與 g_cs_change：只多一份 guide.mark、兩張都進
    commit(g, 'cs.ping', [{ op: 'cred', delta: 1 } as Change])
    expect(marks(g)).toBe(n + 1)
    expect(got(g)).toEqual(expect.arrayContaining(['g_cs_action', 'g_cs_change']))
  })

  it('ui 寫成陣列：每個鍵都記得到', () => {
    const g = world()
    expect(g.markGuideUi('saveui')).toBe(true)
    expect(got(g)).toContain('g_cs_ui2')
  })

  it('一個鍵對上好幾張（gear：g_cs_gear 與 g_cs_ui2）：一次記完', () => {
    const g = world()
    expect(g.markGuideUi('gear')).toBe(true)
    expect(got(g)).toEqual(expect.arrayContaining(['g_cs_gear', 'g_cs_ui2']))
  })

  it('成人的指南玩家關掉標籤時，markGuideUi 也不記', () => {
    const g = world({ guides: [G('g_cs_adult_ui', 'adult', { ui: 'adult_key' }, { tags: ['cs_kink'] })], contentOff: ['cs_kink'] })
    expect(g.markGuideUi('adult_key')).toBe(false)
    expect(got(g)).not.toContain('g_cs_adult_ui')
  })

  it('name 可寫可不寫（核心每個內容種類都收 name）；寫了不報錯', () => {
    expect(() => world({ guides: [G('g_cs_named', 'basic', { check: true }, { name: '有名字' })] })).not.toThrow()
  })

  it('trigger 寫了不認得的欄位 → ContentError', () => {
    expect(() => world({ guides: [G('g_cs_unk', 'basic', { check: true, nonsense: 1 })] })).toThrow(ContentError)
  })
})
