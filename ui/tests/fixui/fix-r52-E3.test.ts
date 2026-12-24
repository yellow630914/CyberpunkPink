// fix-r52 E3：r52 重驗的版面與換頁——牆外、子網、地點、場景、戰鬥那幾頁的事沒有了就換到該在的那一頁；副本「不見了」和「結算了」分開；帳單頁的上一次結算；狀態列放不下時照順序收。
import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { effectScope, nextTick, shallowRef } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { activityOf, activityPage, landingPage } from '../../src/lib/landingPage'
import { watchRun, type RunNow } from '../../src/lib/watchRun'
import { tighten } from '../../src/lib/tighten'
import { useAfterBattle } from '../../src/lib/useAfterBattle'
import { useEngine } from '../../src/stores/engine'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const src = (p: string): string => readFileSync(p, 'utf8')

describe('那件事沒有了就換到現在該在的那一頁', () => {
  it('activityPage：網內、牆外、地點，都沒有是主畫面；landingPage 用同一個順序', () => {
    const none = { net: false, outside: false, site: false }
    expect(activityPage(none)).toBe('/')
    expect(activityPage({ ...none, net: true, outside: true })).toBe('/subnet')
    expect(activityPage({ ...none, outside: true })).toBe('/outside')
    expect(activityPage({ ...none, site: true })).toBe('/site')
    expect(landingPage('/', '/title', none)).toBeNull()
    expect(landingPage('/', '/title', { ...none, site: true })).toBe('/site')
  })
  it('activityOf 只讀引擎現在開著的事', () => {
    const e = (net: unknown, where: unknown, site: unknown, area: unknown) => ({ net: { view: () => net }, outside: { where: () => where }, sites: { site: () => site, area: () => area } })
    expect(activityOf(e(null, null, null, null))).toEqual({ net: false, outside: false, site: false, opinion: false })
    expect(activityOf(e({}, 'reef', null, {}))).toEqual({ net: true, outside: true, site: true, opinion: false })
  })
  it('牆外、子網、地點三頁一打開就沒有事可看時自己離開；戰鬥離開時不回空的牆外頁', () => {
    for (const f of ['OutsideScreen', 'SubnetScreen', 'SiteScreen']) expect(src(`src/screens/${f}.vue`), f).toMatch(/onMounted\(\(\) => \{ if \(![^\n]*router\.replace\(activityPage\(activityOf\(e\)\)\)/)
    expect(src('src/lib/useBattle.ts')).toMatch(/to\.startsWith\('\/outside'\) \? activityPage\(activityOf\(engine\)\) : to/)
    expect(src('src/screens/AdultSceneScreen.vue')).toMatch(/watch\(\(\) => e\.loadSeq, \(\) => \{ e\.scene\.clearEnded\(\)/)
  })
  it('子網頁讀檔時不把新存檔的最後一則報告當成這一趟的結果跳出來（比讀檔次數，不靠監看的先後）', () => {
    const s = src('src/screens/SubnetScreen.vue')
    expect(s).toMatch(/watch\(\(\) => e\.loadSeq, \(n\) => \{ atLoad = n \}, \{ flush: 'post' \}\)/)
    expect(s).toMatch(/!ended\.value && e\.loadSeq === atLoad\) ui\.toast\(/)
  })
  it('讀檔：上一局的戰利品面板收掉', async () => {
    setActivePinia(createPinia())
    const e = useEngine()
    const scope = effectScope()
    const a = scope.run(() => useAfterBattle())!
    a.spoils.value = { outcome: 'win' } as never
    e.loadSeq++
    await nextTick()
    expect(a.spoils.value).toBeNull()
    scope.stop()
  })
})

describe('watchRun：副本不見了不一定是結算', () => {
  const run = (first: RunNow) => {
    const now = shallowRef(first)
    const start = vi.fn()
    const settled = vi.fn()
    const scope = effectScope()
    scope.run(() => watchRun(() => now.value, { start, settled }))
    return { start, settled, stop: () => scope.stop(), to: async (n: RunNow) => { now.value = n; await nextTick() } }
  }
  it('出發、做完（日誌多了一份新的結算）：各叫一次', async () => {
    const t = run({ id: null, load: 0, settle: 'r1' })
    await t.to({ id: 'c1', load: 0, settle: 'r1' })
    expect(t.start).toHaveBeenCalledWith('c1')
    await t.to({ id: null, load: 0, settle: 'r9' })
    expect(t.settled).toHaveBeenCalledTimes(1)
    expect(t.settled).toHaveBeenCalledWith('c1')
    t.stop()
  })
  it('撤退、回退「出發」：最新的結算還是更早的那一件，不算', async () => {
    const t = run({ id: null, load: 0, settle: 'r1' })
    await t.to({ id: 'c1', load: 0, settle: 'r1' })
    await t.to({ id: null, load: 0, settle: 'r1' })
    expect(t.settled).not.toHaveBeenCalled()
    t.stop()
  })
  it('副本進行中讀進另一份存檔：不算；讀進來的局之後真的做完才算', async () => {
    const t = run({ id: 'c1', load: 0, settle: null })
    await t.to({ id: null, load: 1, settle: 'r500' })
    expect(t.settled).not.toHaveBeenCalled()
    await t.to({ id: 'c2', load: 2, settle: 'r500' })
    await t.to({ id: null, load: 2, settle: 'r501' })
    expect(t.settled).toHaveBeenCalledTimes(1)
    expect(t.settled).toHaveBeenCalledWith('c2')
    t.stop()
  })
  it('App 與委託頁都走它，不自己看委託 id 的變化', () => {
    expect(src('src/App.vue')).toMatch(/watchRun\(\(\) => \(\{ id: eng\.commission\.view\(\)/)
    const c = src('src/screens/CommissionScreen.vue')
    expect(c).toMatch(/watchRun\(\(\) => \(\{ id: view\.value/)
    expect(c).not.toMatch(/watch\(\(\) => view\.value\?\.id/)
  })
})

describe('帳單頁的頻道', () => {
  it('結算前把上一次結算的結果分開列，寫「那一週」', () => {
    const s = src('src/dialogs/BillsDialog.vue')
    expect(s).toMatch(/v-if="!settled && chRows\.length"[^>]*data-channel-last>上一次結算</)
    expect(s).toContain("replace('這一週', '那一週')")
  })
})

describe('狀態列', () => {
  const el = () => ({ dataset: {} as Record<string, string> }) as unknown as HTMLElement
  it('tighten：放得下不收；一級一級收到放得下就停；都收了還放不下停在最後一級', () => {
    const a = el()
    expect(tighten(a, () => false, 9)).toBe(0)
    expect(a.dataset.tight).toBe('')
    expect(tighten(a, () => (a.dataset.tight ?? '').split(' ').filter(Boolean).length < 3, 9)).toBe(3)
    expect(a.dataset.tight).toBe('1 2 3')
    expect(tighten(a, () => true, 2)).toBe(2)
  })
  it('每一級都有要收的東西；大事併成數字時全文在提示裡', () => {
    const s = src('src/components/StatusBar.vue')
    const n = Number(/TIGHT_LEVELS = (\d+)/.exec(s)![1])
    for (let i = 1; i <= n; i++) expect(s, `第 ${i} 級`).toContain(`[data-tight~="${i}"]`)
    expect(s).toMatch(/class="tag ce-n" :title="cityEvents\.map/)
  })
  it('有狀態列的整頁，樣式不用狀態列外框自己的類別名（scoped 樣式會套到子元件的外框，頂列折成兩行）', () => {
    for (const f of ['CommissionScreen', 'SubnetScreen', 'OutsideScreen', 'SiteScreen', 'MainScreen', 'OpinionScreen', 'AdultSceneScreen', 'NewGameScreen', 'WorldEditorScreen', 'AiWorkshopScreen']) expect(src(`src/screens/${f}.vue`), f).not.toMatch(/^\s*\.(back|status)[ {]/m)
  })
})
