// M7-log-ui：日誌的方向（新的在最上面／最下面）、一次畫 30 則與「載入更早的紀錄」、判定卡的位置、跟著捲或不被拉回的判斷。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有 DOM）；純函式（lib/logWindow）直接測。
// 瀏覽器裡實際的捲動、手機寬度、載入更早的紀錄之後位置不跳，另外用 Playwright 看過（工單 dev/work/M7-log-ui.md 第四節）。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, defineComponent, h, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import LogView from '../../src/components/LogView.vue'
import {
  DEFAULT_LOG_ORDER, FOLLOW_SLACK, LOG_ORDERS, LOG_PAGE, anchorShift, isFollowing, layoutEntries, normalizeOrder, olderLabel, olderLeft, shownAfterLoad, windowCount,
} from '../../src/lib/logWindow'
import type { EngineLogEntry } from '../../src/lib/engineView'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Pinia = ReturnType<typeof createPinia>
const src = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../src/${rel}`, import.meta.url)), 'utf8')
const clean = (s: string): string => s.replace(/<!--[\s\S]*?-->/g, '')

/** 新的在前的假紀錄：r{n} 的 n 越大越新（和 store 的 log 一樣）；prose 帶編號方便對順序 */
const entries = (n: number): EngineLogEntry[] => Array.from({ length: n }, (_, i) => {
  const k = n - i
  return { id: `r${k}`, time: '第 1 天 10:00', place: '蜂巢', prose: [`第 ${k} 則的正文`], changes: [], notices: [], kind: 'action' } as EngineLogEntry
})
const idsOf = (h: string): number[] => [...h.matchAll(/data-log-id="r(\d+)"/g)].map((m) => Number(m[1]))

async function render(pinia: Pinia, props: Record<string, unknown>, latest?: string): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const Wrap = defineComponent({ render: () => h(LogView, props as never, latest ? { latest: () => h('div', { 'data-test-card': '' }, latest) } : {}) })
  const app = createSSRApp(Wrap)
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}

const store = (): Map<string, string> => {
  const mem = new Map<string, string>()
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) },
  }
  // 設定的 watch 會把字級等寫到 <html>；沒有 DOM 時給一個空殼
  ;(globalThis as { document?: unknown }).document = { documentElement: { dataset: {} } }
  return mem
}
let pinia: Pinia
beforeEach(() => { store(); pinia = createPinia(); setActivePinia(pinia) })
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; delete (globalThis as { document?: unknown }).document })

describe('2025 一次畫 30 則、載入更早的紀錄', () => {
  it('一頁是 30；不到一頁全畫；加一頁不超過全部；剩下的筆數與按鈕字', () => {
    expect(LOG_PAGE).toBe(30)
    expect(windowCount(12, LOG_PAGE)).toBe(12)
    expect(windowCount(75, LOG_PAGE)).toBe(30)
    expect(shownAfterLoad(75, 30)).toBe(60)
    expect(shownAfterLoad(75, 60)).toBe(75)
    expect(shownAfterLoad(10, 10)).toBe(10)
    expect(olderLeft(75, 30)).toBe(45)
    expect(olderLeft(75, 75)).toBe(0)
    expect(olderLeft(10, 30)).toBe(0)
    expect(olderLabel(45)).toBe('載入更早的紀錄（還有 45 筆）')
  })
  it('空的紀錄不出錯', () => {
    expect(windowCount(0, LOG_PAGE)).toBe(0)
    expect(layoutEntries([], 0, 'newBottom')).toEqual([])
    expect(olderLeft(0, 0)).toBe(0)
  })
})

describe('2026 兩個方向的擺法', () => {
  it('newTop 照原樣（最新在最前）、newBottom 倒過來（最新在最後）；兩邊畫的是同樣最新的那幾則', () => {
    const e = ['c', 'b', 'a', 'z']
    expect(layoutEntries(e, 3, 'newTop')).toEqual(['c', 'b', 'a'])
    expect(layoutEntries(e, 3, 'newBottom')).toEqual(['a', 'b', 'c'])
    expect(layoutEntries(e, 99, 'newBottom')).toEqual(['z', 'a', 'b', 'c'])
    expect(e).toEqual(['c', 'b', 'a', 'z']) // 不改傳進來的
  })
  it('方向的名字與預設：兩種、預設新的在最下面；存過 newTop 的照存的；不認得的值退回預設', () => {
    expect(LOG_ORDERS.map((o) => o.id)).toEqual(['newTop', 'newBottom'])
    expect(LOG_ORDERS.map((o) => o.name)).toEqual(['新的在最上面', '新的在最下面'])
    expect(DEFAULT_LOG_ORDER).toBe('newBottom')
    expect(normalizeOrder('newBottom')).toBe('newBottom')
    expect(normalizeOrder('newTop')).toBe('newTop')
    for (const bad of [undefined, null, '', 'bottom', 1, {}]) expect(normalizeOrder(bad)).toBe('newBottom')
  })
})

describe('2027 停在最新那頭才跟著捲', () => {
  const view = { top: 100, bottom: 700 }
  it('newTop：日誌上緣在可視範圍裡或只差一點 → 跟；往下翻過頭 → 不跟', () => {
    expect(isFollowing('newTop', view, { top: 100, bottom: 5000 })).toBe(true)
    expect(isFollowing('newTop', view, { top: 100 - FOLLOW_SLACK, bottom: 5000 })).toBe(true)
    expect(isFollowing('newTop', view, { top: 100 - FOLLOW_SLACK - 1, bottom: 5000 })).toBe(false)
    expect(isFollowing('newTop', view, { top: 400, bottom: 5000 })).toBe(true) // 日誌在畫面下方（手機版上面還有別的）：沒往回翻
  })
  it('newBottom：日誌下緣在可視範圍裡或只差一點 → 跟；往上翻離最新超過 slack → 不跟', () => {
    expect(isFollowing('newBottom', view, { top: -9000, bottom: 700 })).toBe(true)
    expect(isFollowing('newBottom', view, { top: -9000, bottom: 700 + FOLLOW_SLACK })).toBe(true)
    expect(isFollowing('newBottom', view, { top: -9000, bottom: 700 + FOLLOW_SLACK + 1 })).toBe(false)
    expect(isFollowing('newBottom', view, { top: -9000, bottom: 300 })).toBe(true)
  })
  it('錨點補回：位置差多少就補多少（變長補正、變短補負）', () => {
    expect(anchorShift(184, 184)).toBe(0)
    expect(anchorShift(184, 184 + 9744)).toBe(9744)
    expect(anchorShift(-140, -210)).toBe(-70)
  })
})

describe('2028 設定：日誌方向', () => {
  it('預設新的在最下面；存進這台機器的設定、重開讀回來；舊的存檔沒有這個欄位也讀得進來', async () => {
    const mem = store()
    setActivePinia(createPinia())
    const st = useSettings()
    expect(st.s.logOrder).toBe('newBottom')
    expect(st.isDefault('logOrder')).toBe(true)
    st.s.logOrder = 'newTop'
    await nextTick()
    expect(JSON.parse(mem.get('cpp-ui-settings-v1')!).logOrder).toBe('newTop')
    expect(st.isDefault('logOrder')).toBe(false)
    setActivePinia(createPinia())
    expect(useSettings().s.logOrder).toBe('newTop') // 玩家存的 newTop 照存的
    // 舊存檔沒有欄位
    mem.set('cpp-ui-settings-v1', JSON.stringify({ fontSize: 'large' }))
    setActivePinia(createPinia())
    expect(useSettings().s.logOrder).toBe('newBottom')
    // 壞值退回預設
    mem.set('cpp-ui-settings-v1', JSON.stringify({ logOrder: 'sideways' }))
    setActivePinia(createPinia())
    expect(useSettings().s.logOrder).toBe('newBottom')
  })
  it('全部恢復預設會把方向放回去', () => {
    const st = useSettings()
    st.s.logOrder = 'newTop'
    st.reset()
    expect(st.s.logOrder).toBe('newBottom')
  })
  it('設定的「顯示」頁有這一列：兩顆按鈕對到兩個方向、改的是 s.logOrder', () => {
    const d = src('dialogs/SettingsDialog.vue')
    expect(d).toMatch(/data-log-order-row/)
    expect(d).toMatch(/v-for="o in LOG_ORDERS"[\s\S]{0,200}s\.logOrder === o\.id[\s\S]{0,200}@click="s\.logOrder = o\.id"/)
    const display = d.slice(d.indexOf("tab === 'display'"), d.indexOf("tab === 'display'") + 1500)
    expect(display).toContain('data-log-order-row')
  })
})

describe('2029 LogView 畫出來的順序、判定卡與按鈕的位置', () => {
  it('newTop：判定卡（latest 插槽）在最前，接著最新到最舊，「載入更早的紀錄」在最後；一次只畫 30 則', async () => {
    const h = await render(pinia, { entries: entries(45), order: 'newTop' }, '判定卡')
    expect(idsOf(h)).toEqual(Array.from({ length: 30 }, (_, i) => 45 - i))
    expect(h).toContain('data-log-order="newTop"')
    expect(h.indexOf('data-test-card')).toBeLessThan(h.indexOf('data-log-id="r45"'))
    expect(h.indexOf('data-log-older')).toBeGreaterThan(h.indexOf('data-log-id="r16"'))
    expect(h).toContain('載入更早的紀錄（還有 15 筆）')
    expect(h.match(/data-log-older/g)).toHaveLength(1)
  })
  it('newBottom：按鈕在最前，接著最舊到最新（最新在最後），判定卡在最後；畫的是同樣最新的 30 則', async () => {
    const h = await render(pinia, { entries: entries(45), order: 'newBottom' }, '判定卡')
    expect(idsOf(h)).toEqual(Array.from({ length: 30 }, (_, i) => 16 + i))
    expect(h).toContain('data-log-order="newBottom"')
    expect(h.indexOf('data-log-older')).toBeLessThan(h.indexOf('data-log-id="r16"'))
    expect(h.indexOf('data-test-card')).toBeGreaterThan(h.indexOf('data-log-id="r45"'))
    expect(h).toContain('載入更早的紀錄（還有 15 筆）')
  })
  it('不到 30 則：全畫、沒有按鈕；判定卡兩個方向都在', async () => {
    for (const order of ['newTop', 'newBottom'] as const) {
      const h = await render(pinia, { entries: entries(12), order }, '判定卡')
      expect(idsOf(h)).toHaveLength(12)
      expect(h).not.toContain('data-log-older')
      expect(h).toContain('data-test-card')
    }
  })
  it('空的日誌：只有判定卡（有的話）', async () => {
    const h = await render(pinia, { entries: [], order: 'newBottom' }, '判定卡')
    expect(idsOf(h)).toEqual([])
    expect(h).toContain('data-test-card')
  })
  it('方向讀設定、切了馬上跟著變（不傳 order 時）', async () => {
    const st = useSettings()
    expect(await render(pinia, { entries: entries(3) })).toContain('data-log-order="newBottom"')
    st.s.logOrder = 'newTop'
    const h = await render(pinia, { entries: entries(3) })
    expect(h).toContain('data-log-order="newTop"')
    expect(idsOf(h)).toEqual([3, 2, 1])
  })
  it('新紀錄進來：最新的照常在畫面裡（視窗是「最新的 30 則」）', async () => {
    const h = await render(pinia, { entries: entries(31), order: 'newBottom' })
    expect(idsOf(h).at(-1)).toBe(31)
    expect(idsOf(h)[0]).toBe(2)
    expect(h).toContain('載入更早的紀錄（還有 1 筆）')
  })
})

describe('2040 寫作中的那一格永遠在畫面裡', () => {
  it('windowCount：寫作中的那一則比 shown 更舊就畫到它', () => {
    expect(windowCount(100, 30, 44)).toBe(45)
    expect(windowCount(100, 30, 5)).toBe(30)
    expect(windowCount(100, 30, -1)).toBe(30)
    expect(windowCount(40, 30, 99)).toBe(40) // 不會超過全部
  })
  it('畫面：引擎說第 40 舊的那則還在寫，它就被畫出來（兩個方向）', async () => {
    const eng = useEngine()
    const list = entries(60)
    eng.liveTexts = [{ key: 'r21', report: 'r21', status: 'writing', text: '寫到一半', thinking: {} }] as never
    for (const order of ['newTop', 'newBottom'] as const) {
      const h = await render(pinia, { entries: list, order })
      const ids = idsOf(h)
      expect(ids).toContain(21)
      expect(ids).toHaveLength(40) // 60 → 最新的 40 則，一路畫到 r21
      expect(ids).toContain(60)
      expect(h).toContain('載入更早的紀錄（還有 20 筆）')
    }
    eng.liveTexts = [] as never
    expect(idsOf(await render(pinia, { entries: list }))).toHaveLength(30)
  })
})

describe('2041 判定卡跟著最新的那一頭', () => {
  it('主畫面把 JudgingCard 放進 LogView 的 latest 插槽，外面不再放一張', () => {
    const m = src('screens/MainScreen.vue')
    expect(m).toMatch(/<LogView :entries=\"g\.log\"[\s\S]{0,200}?<template #latest><JudgingCard \/><\/template><\/LogView>/)
    expect(m.match(/<JudgingCard/g)).toHaveLength(1)
  })
  it('LogView：newTop 時插槽在紀錄前、newBottom 時在紀錄後，判定卡的捲進視野照舊（nearest）', () => {
    const v = src('components/LogView.vue')
    expect(v.indexOf(`v-if="order === 'newTop'" class="latest"`)).toBeLessThan(v.indexOf('v-for="e in rows"'))
    expect(v.indexOf(`v-if="order === 'newBottom'" class="latest"`)).toBeGreaterThan(v.indexOf('</article>'))
    expect(src('components/JudgingCard.vue')).toMatch(/scrollIntoView\?\.\(\{ block: 'nearest'/)
  })
})

describe('2042 載入更早的紀錄：位置不跳、按鈕不算送行動', () => {
  it('LogView 用錨點補回位置：關掉瀏覽器自己的捲動錨定、ResizeObserver、補 scrollTop；每一則帶 data-log-id', () => {
    const v = src('components/LogView.vue')
    expect(v).toMatch(/overflowAnchor = 'none'/)
    expect(v).toMatch(/new ResizeObserver\(\(\) => restore\(\)\)/)
    expect(v).toMatch(/anchorShift\(snap\.off/)
    expect(v).toMatch(/:data-log-id="String\(e\.id\)"/)
    // 往回翻時錨點是第一則看得到的紀錄；停在最新那頭時錨點是最新的邊
    expect(v).toMatch(/isFollowing\(order\.value, view, bandOf\(r\)\)/)
  })
  it('按鈕標 data-judge-free（判定鎖不灰掉它）、按下去加一頁', () => {
    const v = src('components/LogView.vue')
    expect(v.match(/class="btn sm older" data-judge-free data-log-older/g)).toHaveLength(2)
    expect(v).toMatch(/shown\.value = shownAfterLoad\(listed\.value\.length, count\.value, settings\.s\.logMore\)/)
  })
  it('換局、讀檔回到最新一頁；換方向把最新那頭帶進畫面', () => {
    const v = src('components/LogView.vue')
    expect(v).toMatch(/watch\(\(\) => eng\.state\.run, \(\) => \{ shown\.value = settings\.s\.logPage; archShown\.value = 0 \}\)/)
    expect(v).toMatch(/watch\(order, async \(\) => \{ await nextTick\(\); revealLatest\(\) \}\)/)
    expect(v).toMatch(/onMounted\(\(\) => \{\s*loadScenes\(\)\s*revealLatest\(\)/)
  })
})

describe('2043 只問畫出來的那幾則有沒有插圖', () => {
  it('loadScenes 用 rows（畫出來的）不是全部', () => {
    const v = src('components/LogView.vue')
    expect(v).toMatch(/loadScenesFor\(\[\.\.\.rows\.value\.map/)
    expect(v).not.toMatch(/loadScenesFor\(props\.entries/)
  })
})

describe('2044 畫面層：沒有新規則、沒有寫死的色碼', () => {
  it('logWindow 不 import 引擎；LogView 新增的樣式只用設計代幣', () => {
    const lib = src('lib/logWindow.ts')
    expect(lib).not.toMatch(/^import /m)
    expect(lib).not.toMatch(/@engine/)
    const v = src('components/LogView.vue')
    const css = v.slice(v.indexOf('<style scoped>'))
    for (const line of css.split('\n').filter((l) => /^\.(edge|older|latest)\b/.test(l))) expect(line).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(css).toMatch(/\.older \{[^}]*var\(--space-4\)/)
  })
})
