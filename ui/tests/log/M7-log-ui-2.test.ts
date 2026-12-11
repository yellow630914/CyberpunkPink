// M7-log-ui-2：M7-log-memory 的介面那一半——設定「完整保留最近幾則日誌」與一次畫幾則／每次多載幾則、封存的紀錄、用量、位置切片照 id。
// 引擎的部分見 engine/tests/features/M7-log-memory.test.ts（不變式 2050～2063）。不變式 2095～2109（用到 2095～2108，2109 保留）。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, getActivePinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, defineComponent, h, nextTick } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { LogArchiveEntry, Report } from '@engine/src'
import { LOG_KEEP_DEFAULT } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import { archiveRows, logHidden, reportsAfter } from '../../src/lib/engineView'
import type { ArchiveRow } from '../../src/lib/engineView'
import { LOG_PAGE, LOG_PAGE_RANGE, archiveLabel, archiveMoreLabel, normalizePage, shownAfterLoad } from '../../src/lib/logWindow'
import { waitingSummary } from '../../src/lib/peopleView'
import LogView from '../../src/components/LogView.vue'
import LogArchiveRow from '../../src/components/LogArchiveRow.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const src = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../src/${rel}`, import.meta.url)), 'utf8')
const clean = (s: string): string => s.replace(/<!--[\s\S]*?-->/g, '')
const mem = new Map<string, string>()
beforeEach(() => {
  mem.clear()
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v) }, removeItem: (k: string) => { mem.delete(k) },
  }
  ;(globalThis as { document?: unknown }).document = { documentElement: { dataset: {} } }
  setActivePinia(createPinia())
})
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; delete (globalThis as { document?: unknown }).document })

const entry = (id: string, extra: Partial<LogArchiveEntry> = {}): LogArchiveEntry => ({
  id, kind: 'action', action: 'free', time: { start: { day: 1, hour: 9, minute: 0 }, end: { day: 1, hour: 10, minute: 0 } },
  location: { district: 'hive' }, summary: `摘要 ${id}`, ...extra,
})

/** 把封存的紀錄塞進存檔再讀回來（和真的玩家一樣走 load） */
function withArchive(list: LogArchiveEntry[]): ReturnType<typeof useEngine> {
  const e = useEngine()
  const file = JSON.parse(e.save()) as { state: { logArchive: { entries: LogArchiveEntry[] } } }
  file.state.logArchive.entries = list
  expect(e.load(JSON.stringify(file))).toBeNull()
  return e
}

async function render(comp: unknown, props: Record<string, unknown>): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(defineComponent({ render: () => h(comp as never, props as never) }))
  app.use(getActivePinia()!)
  app.use(r)
  return clean(await renderToString(app))
}

describe('ES 設定：完整保留最近幾則日誌', () => {
  it('預設 200；改了馬上設進引擎（引擎夾在 50～5000）；存在這台機器', async () => {
    const s = useSettings().s
    const e = useEngine()
    expect(s.logKeep).toBe(LOG_KEEP_DEFAULT)
    expect(e.logKeepNow()).toBe(200)
    s.logKeep = 30
    await nextTick()
    expect(e.logKeepNow()).toBe(50)
    s.logKeep = 800
    await nextTick()
    expect(e.logKeepNow()).toBe(800)
    expect([...mem.values()].join('')).toContain('800')
  })
  it('重建 Game（讀檔）之後設定照樣在引擎裡', async () => {
    const s = useSettings().s
    const e = useEngine()
    s.logKeep = 600
    await nextTick()
    expect(e.load(e.save())).toBeNull()
    expect(e.logKeepNow()).toBe(600)
  })
  it('每一個新建的 Game（開新局的重建）都再設一次', () => {
    const code = src('stores/engine.ts')
    expect(code).toMatch(/const withSceneMode = [^\n]*setLogKeep\(logKeepNow\)/)
  })
  it('存下來的壞值（不是數字、超出範圍）讀回來夾回引擎的範圍；舊的存檔沒有這個欄位就用預設', () => {
    mem.set('cpp-ui-settings-v1', JSON.stringify({ logKeep: 'x', logPage: 5000, logMore: -3 }))
    setActivePinia(createPinia())
    const s = useSettings().s
    expect(s.logKeep).toBe(LOG_KEEP_DEFAULT)
    expect(s.logPage).toBe(LOG_PAGE_RANGE.max)
    expect(s.logMore).toBe(LOG_PAGE_RANGE.min)
    mem.clear()
    setActivePinia(createPinia())
    expect(useSettings().s.logKeep).toBe(200)
  })
  it('設定頁：說明一句「更舊的整理成只有文字的精簡紀錄」、輸入框步進 50、帶 data 屬性', () => {
    const page = src('dialogs/SettingsDialog.vue')
    expect(page).toMatch(/只有文字的精簡紀錄/)
    expect(page).toMatch(/data-log-keep-input/)
    expect(page).toMatch(/step="50"/)
  })
})

describe('EZ 設定：一次畫幾則、每次多載幾則', () => {
  it('預設 30、30；範圍 10～200；設定「顯示」頁和「完整保留最近幾則日誌」放在一起', () => {
    const s = useSettings().s
    expect(s.logPage).toBe(30)
    expect(s.logMore).toBe(30)
    expect([LOG_PAGE_RANGE.min, LOG_PAGE_RANGE.max]).toEqual([10, 200])
    const page = src('dialogs/SettingsDialog.vue')
    expect(page).toMatch(/完整保留最近幾則日誌/)
    expect(page).toMatch(/一次畫幾則/)
    expect(page).toMatch(/每次多載幾則/)
    const display = page.slice(page.indexOf("tab === 'display'"))
    expect(display.indexOf('完整保留最近幾則日誌')).toBeGreaterThan(0)
    expect(display.indexOf('每次多載幾則')).toBeGreaterThan(display.indexOf('完整保留最近幾則日誌'))
  })
  it('normalizePage：夾在範圍、四捨五入、不是數字回預設', () => {
    expect(normalizePage(1)).toBe(10)
    expect(normalizePage(999)).toBe(200)
    expect(normalizePage('45')).toBe(45)
    expect(normalizePage(33.4)).toBe(33)
    expect(normalizePage('abc')).toBe(LOG_PAGE)
    expect(normalizePage(undefined)).toBe(LOG_PAGE)
  })
  it('「載入更早的紀錄」每次多載的數字讀設定（shownAfterLoad 的 more）；預設還是 30', () => {
    expect(shownAfterLoad(500, 30)).toBe(60)
    expect(shownAfterLoad(500, 30, 100)).toBe(130)
    expect(shownAfterLoad(80, 30, 100)).toBe(80)
    const v = src('components/LogView.vue')
    expect(v).toMatch(/ref\(settings\.s\.logPage\)/)
    expect(v).toMatch(/settings\.s\.logMore/)
  })
})

describe('ES 封存的紀錄', () => {
  it('archiveRows：時間、地點、簡述、玩家那一句、正文原樣；標 archived；沒有變更；新的在前', () => {
    const rows = archiveRows([entry('r6'), entry('r7', { input: '我想問路', text: '第一段\n\n第二段' })], () => '蜂巢')
    expect(rows.map((r) => r.id)).toEqual(['r7', 'r6'])
    const row = rows[0]!
    expect(row.archived).toBe(true)
    expect(row.place).toBe('蜂巢')
    expect(JSON.stringify(row)).toContain('摘要 r7')
    expect(JSON.stringify(row)).toContain('我想問路')
    expect(row.prose).toEqual(['第一段', '第二段'])
    expect(row.changes).toEqual([])
  })
  it('archiveRows 的地點是做完之後在哪（0au）：看下一則動身前的位置；最後一則看 after，沒給用自己的', () => {
    const at = (district: string, id: string) => entry(id, { location: { district } })
    const list = [at('hive', 'r1'), at('market', 'r2'), at('docks', 'r3')]
    const name = (loc: { district?: string }) => loc.district ?? ''
    expect(archiveRows(list, name).map((r) => r.place)).toEqual(['docks', 'docks', 'market'])
    expect(archiveRows(list, name, { district: 'roof' }).map((r) => r.place)).toEqual(['roof', 'docks', 'market'])
  })
  it('沒有正文時畫簡述；思考、沒過格式檢查的原因、成人、收回、用量都帶過來', () => {
    const usage = { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 }
    const [a, b] = archiveRows([entry('r1'), entry('r2', { text: '字', unchecked: ['含 HP 數字'], thinking: { text: '想了想' }, adult: true, retracted: true, usage })], () => '')
    expect(b!.prose).toEqual(['摘要 r1'])
    expect(b!.hasText).toBe(false)
    expect(a).toMatchObject({ hasText: true, unchecked: ['含 HP 數字'], thinking: { text: '想了想' }, adult: true, retracted: true, usage })
  })
  it('archiveRows 的過濾和 log 一樣：game.new、ui.money、ui.time、grid.move、text.fill、guide.mark 不畫', () => {
    const list = [entry('r0', { action: 'guide.mark' }), entry('r1', { action: 'game.new', kind: 'system' }), entry('r2'), entry('r3', { action: 'grid.move', summary: '走了 3 格。' }), entry('r4', { action: 'text.fill', kind: 'system' }), entry('r5', { action: 'ui.money' }), entry('r6', { action: 'ui.time' })]
    expect(archiveRows(list, () => '').map((r) => r.id)).toEqual(['r2'])
  })
  it('grid.move 只有「走了 N 格。」才不畫；帶了監視器、警戒、被門擋住這類的字（0if 項 2a）就畫出來，玩家才看得到警戒為什麼漲', () => {
    const plain = entry('g1', { action: 'grid.move', summary: '走了 4 格。' })
    const seen = entry('g2', { action: 'grid.move', summary: '走了 4 格。被監視器照到了，警戒 +8。' })
    const blocked = entry('g3', { action: 'grid.move', summary: '門鎖著，過不去。' })
    expect(logHidden(plain)).toBe(true)
    expect(logHidden(seen)).toBe(false)
    expect(logHidden(blocked)).toBe(false)
    expect(logHidden(entry('x1', { action: 'text.fill', kind: 'system' }))).toBe(true)
    expect(logHidden(entry('x2'))).toBe(false)
    expect(archiveRows([plain, seen, blocked], () => '').map((r) => r.id)).toEqual(['g3', 'g2'])
  })
  it('store 的 archived 讀 game.logArchive()；剛開局是空的；讀進有封存的存檔就有，store 的列照過濾', () => {
    const e0 = useEngine()
    expect(e0.archived).toEqual([])
    expect(src('stores/engine.ts')).toMatch(/logArchive\(\)/)
    setActivePinia(createPinia())
    const e = withArchive([entry('r1'), entry('r2', { action: 'grid.move', summary: '走了 3 格。' }), entry('r3')])
    expect(e.archived.map((x) => x.id)).toEqual(['r1', 'r2', 'r3'])
    expect(e.archivedRows.map((x) => x.id)).toEqual(['r3', 'r1'])
  })
  it('LogView 畫封存的那一段（data-log-archived、「封存的紀錄」）', () => {
    const view = src('components/LogView.vue')
    expect(view).toMatch(/data-log-archived/)
    expect(view).toMatch(/封存的紀錄/)
  })
  it('完整的紀錄還沒畫完時不接封存；畫完（沒有更早的）才接，標題帶總數與「載入封存的紀錄」按鈕（判定中不灰）', async () => {
    const e = withArchive([entry('r1'), entry('r2'), entry('r3')])
    expect(e.archivedRows).toHaveLength(3)
    const many = Array.from({ length: 40 }, (_, i) => ({ id: `f${40 - i}`, time: 't', place: 'p', prose: ['x'], changes: [], notices: [], kind: 'action' }))
    const full = await render(LogView, { entries: many, archive: true })
    expect(full).not.toContain('data-log-archived')
    const html = await render(LogView, { entries: many.slice(0, 5), archive: true })
    expect(html).toContain('data-log-archived')
    expect(html).toContain('封存的紀錄（3 則）')
    expect(html).toMatch(/data-judge-free[^>]*data-log-archived-more|data-log-archived-more[^>]*data-judge-free/)
    expect(html).toContain('載入封存的紀錄（還有 3 筆）')
    expect(html).not.toContain('data-log-archive-row')
    const without = await render(LogView, { entries: many.slice(0, 5) })
    expect(without).not.toContain('data-log-archived')
  })
  it('兩種方向：newTop 封存在最後面（完整的紀錄之後）、newBottom 封存在最前面', async () => {
    withArchive([entry('r1')])
    const few = [{ id: 'f1', time: 't', place: 'p', prose: ['最新的一則'], changes: [], notices: [], kind: 'action' }]
    const top = await render(LogView, { entries: few, archive: true, order: 'newTop' })
    expect(top.indexOf('最新的一則')).toBeLessThan(top.indexOf('data-log-archived-head'))
    const bottom = await render(LogView, { entries: few, archive: true, order: 'newBottom' })
    expect(bottom.indexOf('data-log-archived-head')).toBeLessThan(bottom.indexOf('最新的一則'))
  })
  it('封存的一則：畫時間、地點、簡述、玩家那一句、正文、思考、標記；不畫插圖操作、續寫、重寫、變更列表', async () => {
    const row = archiveRows([entry('r9', { input: '我想問路', text: '正文一\n正文二', unchecked: ['含 HP 數字'], thinking: { judge: '判定想', text: '寫作想' }, adult: true, retracted: true })], () => '蜂巢')[0] as ArchiveRow
    const html = await render(LogArchiveRow, { row })
    for (const t of ['蜂巢', '摘要 r9', '我想問路', '正文一', '正文二', '沒過格式檢查', '含 HP 數字', '判定想', '寫作想', '已收回', '成人']) expect(html).toContain(t)
    expect(html).toContain('data-log-id="r9"')
    for (const bad of ['data-log-tools', 'data-unchecked-rewrite', 'data-live-rewrite', 'IllustrateBar', 'data-log-records', 'class="chg"']) expect(html).not.toContain(bad)
    expect(html).not.toMatch(/重寫|續寫|插圖/)
  })
  it('封存的元件與 LogView 沒有重寫、續寫、插圖的操作；插圖只照引擎的 scenesOf 畫已經有的', () => {
    const row = src('components/LogArchiveRow.vue')
    expect(row).not.toMatch(/IllustrateBar|MoreTextBar|rewriteText|moreText|UncheckedNote/)
    expect(row).toMatch(/figuresOf/)
    expect(src('components/LogView.vue')).toMatch(/archRows\.value\.map/)
  })
  it('標題與按鈕的字', () => {
    expect(archiveLabel(12)).toBe('封存的紀錄（12 則）')
    expect(archiveMoreLabel(5)).toBe('載入封存的紀錄（還有 5 筆）')
  })
  it('只有主畫面的日誌接封存（和 NPC 的對話紀錄不接）', () => {
    expect(src('screens/MainScreen.vue')).toMatch(/<LogView :entries="g\.log" illustrate archive/)
    expect(src('dialogs/TalkDialog.vue')).not.toMatch(/<LogView[^>]*archive/)
  })
})

describe('ES 用量', () => {
  it('store 的 usage 讀 game.logUsage()：剛開局四種都是 0', () => {
    const e = useEngine()
    expect(e.usage.total).toEqual({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })
  })
  it('設定的「AI 開關」頁有一行本局存檔記得到的用量，註明完整的帳在 AI 工坊', () => {
    const page = src('dialogs/SettingsDialog.vue')
    expect(page).toMatch(/本局存檔記得到的用量/)
    expect(page).toMatch(/data-log-usage/)
    expect(page).toMatch(/eng\.usage\.total/)
    expect(page).toMatch(/失敗的請求/)
  })
  it('讀進有用量的存檔：合計照引擎算（封存的加完整的）', () => {
    const e0 = useEngine()
    const file = JSON.parse(e0.save()) as { state: { logArchive: { entries: LogArchiveEntry[]; usage: Record<string, number> } } }
    file.state.logArchive.entries = [entry('r1', { usage: { input: 5, output: 6, cacheRead: 0, cacheWrite: 0 } })]
    file.state.logArchive.usage = { input: 5, output: 6, cacheRead: 0, cacheWrite: 0 }
    expect(e0.load(JSON.stringify(file))).toBeNull()
    expect(e0.usage.total.input).toBe(5)
    expect(e0.usage.archived.output).toBe(6)
  })
})

describe('合併記憶的「等摘要」標記（選做）', () => {
  it('merged 有值而且字還是「合併 N 筆：」開頭才算；AI 寫回或玩家改寫之後（字換了）就不算', () => {
    expect(waitingSummary({ merged: 3, text: '合併 3 筆：一起吃飯等' })).toBe(true)
    expect(waitingSummary({ merged: 3, text: '他們常常一起吃飯。' })).toBe(false)
    expect(waitingSummary({ merged: null, text: '合併 3 筆：一起吃飯等' })).toBe(false)
    expect(src('dialogs/RelationsDialog.vue')).toMatch(/data-memory-waiting/)
  })
})

describe('位置切片照 id（之後才能在遊玩中整理）', () => {
  it('stores/engine.ts 與 HolderPanel 不再用「做之前的報告數」切這一次的報告', () => {
    expect(src('stores/engine.ts')).not.toMatch(/reports\.slice\(before\)/)
    expect(src('components/contract/HolderPanel.vue')).not.toMatch(/reports\.slice\(before\)/)
  })
  it('三處都記「做之前最新一則的 id」、做完用 reportsAfter 取', () => {
    const code = src('stores/engine.ts')
    expect((code.match(/reportsAfter\(game\.state\.reports, before\)/g) ?? []).length).toBe(2)
    expect((code.match(/const before = latestReportId\(\)/g) ?? []).length).toBe(2)
    expect(src('components/contract/HolderPanel.vue')).toMatch(/reportsAfter\(eng\.state\.reports, before\)/)
  })
  it('reportsAfter：取那一則之後的；前面有報告被封存（位置變了）照樣對；沒有報告全算；找不到不猜', () => {
    const rs = (ids: string[]): Report[] => ids.map((id) => ({ id }) as Report)
    expect(reportsAfter(rs(['a', 'b', 'c', 'd']), 'b').map((r) => r.id)).toEqual(['c', 'd'])
    // 做的時候舊的 a、b 被封存掉了：照 id 還是只取新的
    expect(reportsAfter(rs(['c', 'd', 'e']), 'c').map((r) => r.id)).toEqual(['d', 'e'])
    expect(reportsAfter(rs(['a']), 'a')).toEqual([])
    expect(reportsAfter(rs(['a', 'b']), null).map((r) => r.id)).toEqual(['a', 'b'])
    expect(reportsAfter(rs(['a', 'b']), 'zzz')).toEqual([])
  })
  it('store：latestReportId 開局沒有報告是 null', () => {
    expect(useEngine().latestReportId()).toBeNull()
  })
})

describe('介面只編排：lib 與元件沒有規則', () => {
  it('新的畫面層不寫死色碼、不算 token 與保留的則數（引擎夾範圍、引擎合計用量）', () => {
    for (const f of ['components/LogArchiveRow.vue', 'lib/logWindow.ts']) expect(src(f)).not.toMatch(/#[0-9a-fA-F]{3,8}\b/)
    expect(src('components/LogArchiveRow.vue')).not.toMatch(/reduce\(|\+ *u\.|50|5000/)
    expect(src('stores/settings.ts')).toMatch(/logKeepOf/)
  })
})
