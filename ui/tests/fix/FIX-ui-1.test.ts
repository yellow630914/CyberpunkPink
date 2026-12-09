// 驗收測試：dev/work/FIX-ui-1.md（cpp-ui）。待修清單 0a、0n、0l、0v：
// 0a 換世界、開新局之後 AI 設定（總開關、任務指到哪個來源）還在；
// 0n 變動標籤（得到 xxx ×1）顯示名稱不顯示 id（物品、設計圖、SKIN），找不到名稱才退回 id；
// 0l 從標題讀檔成功後關掉對話框、導到遊戲畫面，遊戲中讀檔維持原處；
// 0v 無名路人不進「附近的人」（含折疊的那一行），地圖照畫。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { CreationDraft } from '@engine/src/features/creation'
import { useEngine } from '../../src/stores/engine'
import { useSaves } from '../../src/stores/saves'
import { useUi } from '../../src/stores/ui'
import { afterLoadTarget } from '../../src/lib/entry'
import { withoutPassers } from '../../src/lib/peopleView'
import { mountHeadless } from '../helpers/headlessMount'
import SaveDialog from '../../src/dialogs/SaveDialog.vue'
import nearbySrc from '../../src/components/people/NearbyPeople.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>
const mem = new Map<string, string>()
const fakeStorage = {
  getItem: (k: string) => mem.get(k) ?? null,
  setItem: (k: string, v: string) => { mem.set(k, v) },
  removeItem: (k: string) => { mem.delete(k) },
}
beforeEach(() => {
  mem.clear()
  ;(globalThis as { localStorage?: unknown }).localStorage = fakeStorage
  setActivePinia(createPinia())
})
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; delete (globalThis as { window?: unknown }).window })

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
} as unknown as CreationDraft
const formalDraft = (e: ReturnType<typeof useEngine>): CreationDraft => {
  const sg = e.creation.suggested(DRAFT)
  return { ...DRAFT, ...(sg.bridge !== undefined ? { bridge: sg.bridge } : {}), cyber: sg.cyber, gear: sg.gear } as CreationDraft
}

describe('0a 換世界之後 AI 設定還在', () => {
  it('pickWorld：總開關與任務指到的來源帶到新的引擎；之後再改也跟著', () => {
    const e = useEngine()
    e.setAi({ useAi: true, taskSource: { narrate: '來源甲', judge_free: '來源乙' }, taskFallback: { narrate: '來源乙' } })
    expect(e.ai.taskSources()).toMatchObject({ narrate: '來源甲', judge_free: '來源乙' })
    e.pickWorld('formal')
    expect(e.worldKind).toBe('formal')
    expect(e.ai.enabled()).toBe(true)
    expect(e.ai.taskSources()).toMatchObject({ narrate: '來源甲', judge_free: '來源乙' })
    // 再改（關掉總開關、換來源）：之後換世界帶的是最後一次的
    e.setAi({ useAi: false, taskSource: { narrate: '來源丙' } })
    e.pickWorld('demo')
    expect(e.ai.enabled()).toBe(false)
    expect(e.ai.taskSources().narrate).toBe('來源丙')
  })

  it('newGame 指定另一個世界：開局之後任務仍指到原本的來源', () => {
    const e = useEngine()
    e.setAi({ useAi: true, taskSource: { narrate: '來源甲' } })
    e.pickWorld('formal')
    expect(e.newGame({ seed: 7, run: 'r', draft: formalDraft(e), world: 'formal', demo: { on: false } })).toEqual([])
    expect(e.ai.enabled()).toBe(true)
    expect(e.ai.taskSources().narrate).toBe('來源甲')
    // 再開一局換回示意世界
    e.newGame({ seed: 8, run: 'r2', world: 'demo' })
    expect(e.worldKind).toBe('demo')
    expect(e.ai.taskSources().narrate).toBe('來源甲')
  })
})

describe('0n 變動標籤用名稱', () => {
  it('describeChanges：物品、設計圖、SKIN 轉名稱；找不到名稱退回 id；拿走也一樣', () => {
    const e = useEngine()
    e.pickWorld('formal')
    const lines = e.describeChanges(e.state as never, [
      { op: 'item', id: 'wear_lace_camisole', qty: 1 },
      { op: 'item', id: 'wpn_m1_issue_pistol', qty: 2 },
      { op: 'item', id: 'skin_default_avatar', qty: 1 },
      { op: 'item', id: 'no_such_thing_zz', qty: -3 },
    ] as never)
    expect(lines).toEqual([
      '得到 蕾絲吊帶襯衣 ×1',
      '得到 M1 制式手槍 ×2',
      '得到 預設化身 ×1',
      '失去 no_such_thing_zz ×3',
    ])
  })

  it('正式世界建角之後：日誌與事件結果卡的變動標籤裡沒有 id 形式的字', () => {
    const e = useEngine()
    e.pickWorld('formal')
    expect(e.newGame({ seed: 7, run: 'r', draft: formalDraft(e), world: 'formal', demo: { on: false } })).toEqual([])
    const texts = e.log.flatMap((x) => x.changes.map((c) => c.text))
    const gains = texts.filter((t) => t.startsWith('得到'))
    expect(gains.length).toBeGreaterThan(0)
    for (const t of texts) expect(t, t).not.toMatch(/\b(?:wpn|wear|arm|skin|cyb|itm|bp|part|con)_[a-z0-9_]+/)
    // 同一份報告走事件結果卡的路也一樣
    const rep = (e.state as Rec).reports[0]
    expect(e.logEntry(rep).changes.map((c) => c.text).join('')).not.toMatch(/\b[a-z]+_[a-z0-9_]{3,}/)
  })
})

describe('0l 讀檔之後去哪', () => {
  it('afterLoadTarget：標題畫面導到主畫面；其他頁（遊戲中）維持原處', () => {
    expect(afterLoadTarget('/title')).toBe('/')
    expect(afterLoadTarget('/')).toBeNull()
    expect(afterLoadTarget('/combat')).toBeNull()
  })

  async function setup(at: string) {
    const pinia = createPinia(); setActivePinia(pinia)
    const e = useEngine()
    const sv = useSaves()
    const ui = useUi()
    sv.saveTo(0)
    const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<i/>' } }, { path: '/title', component: { template: '<i/>' } }] })
    await r.push(at)
    await r.isReady()
    ui.openRoot('saves')
    const h = mountHeadless(SaveDialog, { entryId: 1 }, [pinia, r])
    return { e, ui, r, h }
  }

  it('從標題讀檔成功：對話框關掉、路由到遊戲畫面', async () => {
    const { ui, r, h } = await setup('/title')
    expect(ui.stack.length).toBe(1)
    h.setup().load('slots', 0)
    await new Promise((res) => setTimeout(res, 0))
    expect(ui.stack.length).toBe(0)
    expect(r.currentRoute.value.path).toBe('/')
    h.unmount()
  })

  it('在遊戲中讀檔：對話框與頁面都維持原處；讀檔失敗（空格）在標題也不動', async () => {
    const a = await setup('/')
    a.h.setup().load('slots', 0)
    await new Promise((res) => setTimeout(res, 0))
    expect(a.ui.stack.length).toBe(1)
    expect(a.r.currentRoute.value.path).toBe('/')
    a.h.unmount()
    const b =await setup('/title')
    b.h.setup().load('slots', 2) // 空格
    await new Promise((res) => setTimeout(res, 0))
    expect(b.ui.stack.length).toBe(1)
    expect(b.r.currentRoute.value.path).toBe('/title')
    b.h.unmount()
  })
})

describe('0v 無名路人不進附近的人', () => {
  const person = (id: string, role?: string) => ({ id, name: id, role, why: '', approach: null }) as never
  it('withoutPassers：near 與 folded 都拿掉 passerby，其餘順序不動', () => {
    const out = withoutPassers({ near: [person('甲', 'resident'), person('路1', 'passerby')], folded: [person('乙'), person('路2', 'passerby'), person('丙', 'visitor')] } as never)
    expect(out.near.map((p) => p.id)).toEqual(['甲'])
    expect(out.folded.map((p) => p.id)).toEqual(['乙', '丙'])
  })
  it('只有路人時折疊的那一行也沒有（數量是濾過的）；元件沒有路人的分組與「路過的人」', () => {
    const out = withoutPassers({ near: [], folded: [person('路1', 'passerby'), person('路2', 'passerby')] } as never)
    expect(out.folded).toHaveLength(0)
    expect(nearbySrc).not.toMatch(/passers|路過/)
  })
  it('store 的 people.nearby() 沒有路人', () => {
    const e = useEngine()
    const l = e.people.nearby()
    for (const p of [...l.near, ...l.folded]) expect(p.role).not.toBe('passerby')
  })
})
