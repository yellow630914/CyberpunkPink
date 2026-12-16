// 0iu-A：遊戲中改內容篩選寫進這一局的存檔（引擎的 rules 變更）並立刻生效，不動下一局建角的預設；藝廊預約按鈕。
// 新不變式（待編號）見 dev/work/0iu-a.md；每條的測試標題開頭寫「0iu-A 不變式 N」。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { allowedGenders, tagsAllowed } from '@engine/src'
import { eventOpenable } from '@engine/src/features/director'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import { FILTER_TAGS, contentOffWith, filterIsOn, rulesFromUi } from '../../src/lib/engineView'
import SettingsDialog from '../../src/dialogs/SettingsDialog.vue'
import ShopDialog from '../../src/dialogs/ShopDialog.vue'
import shopSrc from '../../src/dialogs/ShopDialog.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
type Pinia = ReturnType<typeof createPinia>

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { template: '<div />' } }] })
async function render(pinia: Pinia, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
function start(seed = 5) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed, draft: DRAFT })).toEqual([])
  e.setAi({ useAi: false })
  return { e, pinia }
}
/** 設定頁某一列開關的 aria-checked */
const switchOf = (html: string, label: string): string | null => html.match(new RegExp(`role="switch"[^>]*aria-checked="(true|false)"[^>]*aria-label="${label}"|aria-label="${label}"[^>]*aria-checked="(true|false)"`))?.slice(1).find(Boolean) ?? null

beforeEach(() => {
  setActivePinia(createPinia())
  // 改設定 store 的值會觸發 apply()（寫 documentElement）；測試跑在 node，給它一個空殼
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
})

describe('0iu-A 不變式 1：一局進行中改內容篩選，寫進這一局存檔的 contentOff，立刻生效', () => {
  it('關掉人偶晶片的失憶、性別流動：contentOff 有那組標籤，引擎的過濾（事件標籤、對象性別）馬上藏；打開就回來', () => {
    const { e } = start()
    expect(e.contentFilter.off()).toEqual([])
    expect(eventOpenable(e.state.rules, { tags: ['puppet_amnesia'] })).toBe(true)
    expect(e.contentFilter.set('filterDollChip', false)).toBeNull()
    expect(e.state.rules.contentOff).toContain('puppet_amnesia')
    expect(e.contentFilter.isOn('filterDollChip')).toBe(false)
    expect(eventOpenable(e.state.rules, { tags: ['puppet_amnesia'] })).toBe(false)
    expect(tagsAllowed(e.state.rules, ['puppet_amnesia'])).toBe(false)
    expect(e.contentFilter.set('filterMale', false)).toBeNull()
    expect(allowedGenders(e.state.rules, ['female', 'male'])).toEqual(['female'])
    expect(e.contentFilter.set('filterFluid', false)).toBeNull()
    for (const t of FILTER_TAGS.filterFluid) expect(e.state.rules.contentOff).toContain(t)
    expect(e.contentFilter.set('filterDollChip', true)).toBeNull()
    expect(eventOpenable(e.state.rules, { tags: ['puppet_amnesia'] })).toBe(true)
    expect(e.contentFilter.isOn('filterMale')).toBe(false)
  })
  it('回報的是引擎的報告（可回退）；回退之後篩選回到改之前', () => {
    const { e } = start()
    expect(e.contentFilter.set('filterRestraint', false)).toBeNull()
    expect(e.contentFilter.isOn('filterRestraint')).toBe(false)
    expect(e.canUndo).toBe(true)
    e.undo()
    expect(e.contentFilter.isOn('filterRestraint')).toBe(true)
  })
})

describe('0iu-A 不變式 2：篩選跟著這一局的存檔：存讀之後還在', () => {
  it('存檔、開新局（沒有篩選）、讀回來，篩選還是存檔時的樣子', () => {
    const { e } = start()
    expect(e.contentFilter.set('filterDollChip', false)).toBeNull()
    expect(e.contentFilter.set('filterPublic', false)).toBeNull()
    const raw = e.save()
    e.newGame({ seed: 77, draft: DRAFT })
    expect(e.contentFilter.off()).toEqual([])
    expect(e.load(raw)).toBeNull()
    expect(e.contentFilter.isOn('filterDollChip')).toBe(false)
    expect(e.contentFilter.isOn('filterPublic')).toBe(false)
    expect(e.contentFilter.isOn('filterContract')).toBe(true)
    expect(eventOpenable(e.state.rules, { tags: ['puppet_amnesia'] })).toBe(false)
  })
})

describe('0iu-A 不變式 3：當局的篩選和下一局建角的預設分開', () => {
  it('遊戲中改篩選不動設定的預設（rulesFromUi 的輸出不變）；建角的預設照設定', () => {
    const { e } = start()
    const st = useSettings()
    const before = JSON.stringify(rulesFromUi(st.s))
    expect(e.contentFilter.set('filterDollChip', false)).toBeNull()
    expect(st.s.filterDollChip).toBe(true)
    expect(JSON.stringify(rulesFromUi(st.s))).toBe(before)
    expect(rulesFromUi(st.s).contentOff).toBeUndefined()
    // 設定的預設是下一局建角用的：關掉它，開新局之後那一局的 contentOff 有它
    st.s.filterPcUnwilling = false
    e.newGame({ seed: 9, draft: DRAFT, rules: rulesFromUi(st.s) })
    expect(e.contentFilter.isOn('filterPcUnwilling')).toBe(false)
    expect(e.contentFilter.isOn('filterDollChip')).toBe(true)
  })
  it('設定頁：一局進行中顯示的是這一局的篩選（不是設定的預設）；點開關改的是這一局', async () => {
    const { e, pinia } = start()
    const st = useSettings()
    st.s.filterDollChip = true
    expect(e.contentFilter.set('filterDollChip', false)).toBeNull()
    const h = await render(pinia, SettingsDialog, { tab: 'filter' })
    expect(switchOf(h, '人偶晶片的失憶')).toBe('false')
    expect(h).toContain('data-filter-scope')
    expect(h).toContain('目前這一局的篩選')
    expect(h).not.toContain('內容篩選存在存檔裡')
  })
})

describe('0iu-A 不變式 4：沒有進行中的局（標題畫面）時，設定頁的篩選改的是下一局建角的預設', () => {
  it('store 不收（回傳原因、不丟例外）；設定頁顯示設定的預設，說明寫「下一局建角的預設」', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.hasCharacter).toBe(false)
    expect(e.contentFilter.set('filterDollChip', false)).toBe('還沒有主角。')
    expect(e.contentFilter.isOn('filterDollChip')).toBeNull()
    const st = useSettings()
    st.s.filterDollChip = false
    const h = await render(pinia, SettingsDialog, { tab: 'filter' })
    expect(h).toContain('下一局建角的預設')
    expect(switchOf(h, '人偶晶片的失憶')).toBe('false')
  })
  it('設定頁的點擊在沒有局時改設定、有局時走 contentFilter（原始碼）', async () => {
    const src = (await import('../../src/dialogs/SettingsDialog.vue?raw')).default as string
    expect(src).toContain('eng.contentFilter.set(k')
    expect(src).toContain("if (!eng.hasCharacter) { s[k] = !s[k]; return }")
    expect(src).toContain('@click="toggleFilter(r.k)"')
  })
})

describe('0iu-A 不變式 5：列與標籤的對應（設定頁一列＝引擎 contentOff 的一組標籤）', () => {
  it('contentOffWith 只增減那一列的標籤、不動別的；關了再開回到原樣；filterIsOn 看那一組有沒有任何一個在關', () => {
    const base = ['custom_tag', 'ntr']
    const off = contentOffWith(base, 'filterRestraint', false)
    expect(off).toEqual(expect.arrayContaining(['custom_tag', 'ntr', ...FILTER_TAGS.filterRestraint]))
    expect(filterIsOn(off, 'filterRestraint')).toBe(false)
    expect(filterIsOn(off, 'filterNtr')).toBe(false)
    expect(filterIsOn(off, 'filterPublic')).toBe(true)
    expect(contentOffWith(off, 'filterRestraint', true)).toEqual([...base].sort())
    expect(off).toEqual([...new Set(off)].sort())
    for (const k of Object.keys(FILTER_TAGS) as Array<keyof typeof FILTER_TAGS>) expect(filterIsOn(contentOffWith([], k, false), k)).toBe(false)
  })
})

describe('0iu-A 不變式 6：藝廊預約按鈕（引擎的 reserveDraft）', () => {
  const SHOP = 's_avenue_channel_f4'
  it('store 的 trade.reserve 提交引擎的 trade.reserve 報告；成功與失敗都記在這一週，貨架的買擋照 buy_block 更新；這一週不能再約', async () => {
    const { e } = start()
    const v0 = e.trade.view(SHOP)!
    expect(v0.perks.reserve).toMatchObject({ dc: 13, state: 'none', ask_block: null })
    expect(v0.shelf[0]!.block).toContain('預約')
    const r = await e.trade.reserve(SHOP)
    expect(r.status).toBe('applied')
    expect(r.reports.some((x) => x.action === 'trade.reserve')).toBe(true)
    const v1 = e.trade.view(SHOP)!
    const ok = v1.perks.reserve!.state === 'ok'
    expect(['ok', 'failed']).toContain(v1.perks.reserve!.state)
    expect(v1.perks.reserve!.buy_block === null).toBe(ok)
    expect(v1.perks.reserve!.ask_block).toContain(ok ? '已經預約上了' : '沒約上')
    if (ok) expect(v1.shelf[0]!.block ?? '').not.toContain('預約')
    else expect(v1.shelf[0]!.block).toContain('沒約上')
    const again = await e.trade.reserve(SHOP)
    expect(again.status).not.toBe('applied')
  })
  it('畫面：有 perks.reserve 的店顯示「預約（魅力＋交涉 DC n）」；約過之後按鈕用 aria-disabled 並寫原因，不用 disabled 屬性', async () => {
    const { e, pinia } = start()
    let h = await render(pinia, ShopDialog, { shopId: SHOP })
    expect(h).toContain('data-reserve-btn')
    expect(h).toContain('預約（魅力＋交涉 DC 13）')
    expect(h).not.toMatch(/data-reserve-btn[^>]*aria-disabled="true"/)
    await e.trade.reserve(SHOP)
    h = await render(pinia, ShopDialog, { shopId: SHOP })
    expect(h).toMatch(/aria-disabled="true"[^>]*data-reserve-btn|data-reserve-btn[^>]*aria-disabled="true"/)
    expect(h).toContain('data-reserve-why')
    const btn = h.match(/<button[^>]*data-reserve-btn[^>]*>/)![0]
    expect(btn).not.toMatch(/\sdisabled(=|\s|>)/)
  })
  it('不用預約的店沒有預約按鈕', async () => {
    const { pinia } = start()
    const h = await render(pinia, ShopDialog, { shopId: 's_avenue_shops_f1' })
    expect(h).not.toContain('data-reserve')
    expect(shopSrc).toContain('e.trade.reserve(props.shopId)')
  })
})
