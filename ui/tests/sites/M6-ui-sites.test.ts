// 驗收測試：dev/work/M6-ui-sites.md（cpp-ui）。要地與任務區域共用的地點畫面：標頭（地點名、層名、第幾層／共幾層、光線與刷新）、格子的圖示與淡掉、
// 「這裡」（進入、離開、翻找、短休）、陷阱的結果照報告顯示、換層、離開後重擺；固定子網的標頭、沉溺與拔線；任務標記標在 marker 那一格；舊的地下城拿乾淨。
// 引擎用真的（核心包加 testkit 的 M6 世界：垃圾滑道、灰塔；舊機房是這個檔自己帶的一張兩層固定子網；0cy 2C-b 之後不再用示意包）；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；「點按鈕」就是呼叫 store 的 sites／net 動作。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { placeOf } from '@engine/src'
import type { NetrunView } from '@engine/src/features/netrun'
import type { QuestMarker } from '@engine/src/features/quest'
import { useEngine } from '../../src/stores/engine'
import { SITE_KINDS, areaFacts, floorTabs, kindsOn, siteCellOf, siteHeadOf, siteLog, siteMarkerLayout, withQuest } from '../../src/lib/siteView'
import { fixedHeadOf, sinkRows, sinkText, unplugLine } from '../../src/lib/netrunView'
import { NET_LEGEND, markersInLayout } from '@engine/src'
import type { SheetDef } from '@engine/src'
import { M6_BLOCKS, M6_CHUTE, M6_LAMP, M6_SITE, m6World } from '@engine/src/testkit'
import { cy2cStart } from '../helpers/cy2c-m6'
import { legacyProblem } from '../../src/lib/engineSave'
import SiteScreen from '../../src/screens/SiteScreen.vue'
import SubnetScreen from '../../src/screens/SubnetScreen.vue'
import spriteSrc from '../../public/icons-sprite.svg?raw'
import siteScreenSrc from '../../src/screens/SiteScreen.vue?raw'
import siteViewSrc from '../../src/lib/siteView.ts?raw'
import subnetSrc from '../../src/screens/SubnetScreen.vue?raw'
import appSrc from '../../src/App.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Eng = ReturnType<typeof useEngine>
type Pinia = ReturnType<typeof createPinia>

/** testkit 的 M6 世界：後巷（灰塔的入口在 F1：正門與通風口；垃圾滑道的投口在 F2） */
const TOWER = M6_BLOCKS.alley
const CHUTE = 'F2'
const ELEVATOR = 'F1'
const CHUTE_AREA = M6_CHUTE
const PLANT_SITE = M6_SITE
/** 這個檔自己帶的固定子網：兩張（前庭、舊機房）；區與勢力用 M6 世界的 */
const VAULT_NET = 'nm_cy2c_vault'
const netSheet = (id: string, name: string, layout: string[]): SheetDef => {
  const def = { id, name, size: [layout[0]!.length, layout.length], layout, legend: { ...NET_LEGEND } } as SheetDef
  return { ...def, cells: markersInLayout(def).filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `節點 ${m.id}` })) } as SheetDef
}
const VAULT_PACK = {
  special_map: [{ id: 'm_cy2c_vault', kind: 'subnet', size: [9, 4], sheets: [netSheet('fa', '前庭', ['#######', '#E...g#', '#w#f###', '#######']), netSheet('fb', '舊機房', ['#########', '#E.a...g#', '##f###f##', '#########'])] }],
  net_map: [{ id: VAULT_NET, name: '藍鯨的舊機房', region: 'fx_tw6_sub', grade: 1, faction: 'f_gang', map: 'm_cy2c_vault' }],
}

const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const text = (s: string) => clean(s).replace(/<[^>]+>/g, '')
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/site', component: { render: () => null } }, { path: '/subnet', component: { render: () => null } }] })
async function render(pinia: Pinia, comp: Component, path = '/site'): Promise<string> {
  const r = router()
  await r.push(path)
  await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}

/** 開一局（核心包加 M6 世界），站在後巷的指定設施上；主角沒有甲板 */
async function setup(at: string, seed = 5): Promise<{ pinia: Pinia; e: Eng }> {
  const { pinia, e } = cy2cStart({ seed, arm: false })
  expect((await e.world.arrive(TOWER, at)).status).toBe('applied')
  return { pinia, e }
}
/** 垃圾滑道裡的怪與藏貨是引擎照種子擺的：種子 6 擺在避開主走道的位置（stroll 要走得通） */
const CHUTE_SEED = 6
/** 進灰塔的正門：門口有一場遭遇（一擊就倒），打贏、結算之後人在一樓大廳 */
async function enterGate(e: Eng): Promise<void> {
  const r = await e.sites.use(`sites.enter:${PLANT_SITE}:gate`)
  expect(r.status, r.reason).toBe('applied')
  for (let i = 0; i < 3000 && e.inBattle && e.battleOptions()?.waiting !== 'over'; i++) if (e.battleNext({ anyone: true }).status !== 'applied') break
  if (e.inBattle) expect((await e.finishBattle()).status).toBe('applied')
  expect(e.sites.site()).not.toBeNull()
}
const useOf = (e: Eng, id: string) => e.world.grid()!.here.uses.find((u) => u.id === id)
const hereUse = (e: Eng, id: string) => e.sites.grid()!.here.uses.find((u) => u.id === id)
const at = (e: Eng): [number, number] => e.sites.grid()!.at
/** 垃圾滑道的版面（M6 世界的資料）；M、L 會被引擎重擺，位置看 e.sites.sheet().scan，牆與走道不變 */
const CHUTE_LAYOUT = (): string[][] => (m6World().content.special_map as unknown as Array<{ id: string; sheets: Array<{ layout: string[] }> }>).find((m) => m.id === 'map_tw6_chute')!.sheets.map((sh) => sh.layout)
/** 繞開遭遇與陷阱走到 to（一格一格走；測試自己算路，引擎的最短路會直接穿過遭遇開打） */
function stroll(e: Eng, floor: number, to: [number, number], stair = false): void {
  const layout = CHUTE_LAYOUT()[floor - 1]!
  const blocked = new Set(e.sites.sheet()!.scan.filter((m) => m.mark === 'M' || m.mark === 'P').map((m) => `${m.at}`))
  blocked.delete(`${to}`)
  const from = at(e)
  const prev = new Map<string, string>([[`${from}`, '']])
  const q: Array<[number, number]> = [from]
  while (q.length) {
    const [x, y] = q.shift()!
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const n: [number, number] = [x + dx, y + dy]
      const k = `${n}`
      if (prev.has(k) || (layout[n[1]]?.[n[0]] ?? '#') === '#' || blocked.has(k)) continue
      prev.set(k, `${x},${y}`)
      q.push(n)
    }
  }
  expect(prev.has(`${to}`), `沒有繞開遭遇與陷阱的路到 ${to}`).toBe(true)
  const path: Array<[number, number]> = []
  for (let k = `${to}`; k !== `${from}`; k = prev.get(k)!) path.unshift(k.split(',').map(Number) as [number, number])
  let cur = from
  for (const p of path) {
    const dir = p[0] > cur[0] ? 'east' : p[0] < cur[0] ? 'west' : p[1] > cur[1] ? 'south' : 'north'
    const r = e.sites.walk(dir)
    expect(r.ok, r.reason).toBe(true)
    cur = p
  }
  // 樓梯：走上去引擎就換到另一層，站的位置是那一層的落腳處
  if (!stair) expect(at(e)).toEqual(to)
}
const spot = (e: Eng, mark: string): [number, number] => e.sites.sheet()!.scan.find((m) => m.mark === mark)!.at

beforeEach(() => setActivePinia(createPinia()))

// ---- 進去 ----

describe('進去', () => {
  it('街上的投口列「進入垃圾滑道」（引擎的 usesOf）；進去之後 App 看得到任務區域', async () => {
    const { e } = await setup(CHUTE, CHUTE_SEED)
    const u = useOf(e, `sites.area:${CHUTE_AREA}`)!
    expect(u.name).toBe('進入垃圾滑道')
    expect(u.block).toBeNull()
    expect(e.sites.area()).toBeNull()
    expect((await e.sites.use(u.id)).status).toBe('applied')
    expect(e.sites.area()?.area.name).toBe('垃圾滑道')
    expect(e.sites.site()).toBeNull()
    expect(placeOf(e.state)).toMatchObject({ where: 'area', id: CHUTE_AREA, floor: 1 })
  })

  it('灰塔：通風口要旗標所以灰掉、原因是引擎的句子；正門進得去', async () => {
    const { e } = await setup(ELEVATOR)
    const vent = useOf(e, `sites.enter:${PLANT_SITE}:vent`)!
    const gate = useOf(e, `sites.enter:${PLANT_SITE}:gate`)!
    expect(vent.name).toBe('進入灰塔：通風口')
    expect(vent.block).toBeTruthy()
    expect(gate.block).toBeNull()
    expect(e.sites.entries().find((r) => r.entry === 'vent')?.block).toBe(vent.block)
    const r = await e.sites.use(vent.id)
    expect(r.status).toBe('refused')
    expect(r.reason).toBe(vent.block)
    expect(e.sites.site()).toBeNull()
  })
})

// ---- 垃圾滑道 ----

describe('任務區域的地點畫面', () => {
  it('標頭：地點名、層名、第幾層／共幾層、光線（黑、沒有光）與刷新（離開之後重擺）；格子數等於地圖', async () => {
    const { pinia, e } = await setup(CHUTE, CHUTE_SEED)
    await e.sites.use(`sites.area:${CHUTE_AREA}`)
    const a = e.sites.area()!
    const h = clean(await render(pinia, SiteScreen))
    const t = text(h)
    expect(t).toContain('垃圾滑道')
    expect(t).toContain(`第 ${a.floor.index} 層／共 ${a.floor.count} 層`)
    expect(a.floor).toMatchObject({ index: 1, count: 3, name: '第 1 層' })
    expect(a.dark).toBe(true)
    expect(a.hasLight).toBe(false)
    expect(t).toContain('光線：暗，你沒有光')
    expect(t).toContain(`看得到：${a.sight} 格`)
    expect(t).toContain('刷新：離開之後重擺')
    expect(h.match(/data-x="/g)).toHaveLength(11 * 9)
    // 舊畫面的開燈／關燈拿掉（W105：有光就亮）
    expect(t).not.toContain('開燈')
    expect(t).not.toContain('關燈')
    // 這裡：站在入口，離開
    expect(h).toContain(`data-opt="sites.exit:${CHUTE_AREA}"`)
    expect(text(h)).toContain('離開垃圾滑道')
  })

  it('有頭燈就有光：看得到的格子數是引擎給的 sight（不是畫面算的）', async () => {
    // 頭燈是 M6 世界的物品（標籤 light；在街上給，進去之後引擎不收別的報告）
    const dark0 = await setup(CHUTE, CHUTE_SEED)
    await dark0.e.sites.use(`sites.area:${CHUTE_AREA}`)
    const dark = dark0.e.sites.area()!.sight
    expect(dark0.e.sites.area()!.hasLight).toBe(false)
    const { e } = await setup(CHUTE, CHUTE_SEED)
    expect(e.commit({ summary: '給頭燈', changes: [{ op: 'item', id: M6_LAMP, qty: 1 }] as never })).toBeNull()
    await e.sites.use(`sites.area:${CHUTE_AREA}`)
    const lit = e.sites.area()!
    expect(lit.hasLight).toBe(true)
    expect(lit.sight).toBeGreaterThan(dark)
    expect(e.sites.grid()!.sight).toBe(lit.sight)
    expect(e.sites.sheet()!.sight).toBe(lit.sight)
  })

  it('走三層：陷阱的結果照報告顯示（檢定那一拍的字）、翻找、短休、換層時標頭跟著換', async () => {
    const { pinia, e } = await setup(CHUTE, CHUTE_SEED)
    await e.sites.use(`sites.area:${CHUTE_AREA}`)
    // 第 1 層的陷阱：站上去先擲察覺，成不成功是引擎擲的；報告是 sites.trap，檢定那一拍的字畫在紀錄裡
    const p1 = spot(e, 'P')
    stroll(e, 1, p1)
    const trap = e.state.reports.filter((r) => r.action === 'sites.trap').at(-1)!
    expect(trap).toBeDefined()
    const rollText = trap.timeline.find((b) => b.tag === 'grid.roll')!.text
    expect(rollText).toMatch(/察覺.*（骰 \d+，合計 -?\d+，對 DC \d+）/)
    const lines = siteLog(e.state.reports)
    expect(lines[0]!.summary).toBe(trap.outcome.summary)
    expect(lines[0]!.roll).toBe(rollText)
    let t = text(clean(await render(pinia, SiteScreen)))
    expect(t).toContain(trap.outcome.summary)
    expect(t).toContain(rollText)
    // 處理過了：格子淡掉打勾
    expect(siteCellOf(p1[0], p1[1], e.sites.grid()!, e.sites.sheet()!.markers)).toMatchObject({ kind: 'site', mark: '✓', used: true })
    // 翻找
    stroll(e, 1, spot(e, 'L'))
    expect(hereUse(e, 'sites.loot')?.name).toBe('翻找')
    expect(hereUse(e, 'sites.loot')?.block).toBeNull()
    expect((await e.sites.use('sites.loot')).status).toBe('applied')
    expect(e.state.reports.at(-1)!.action).toBe('sites.loot')
    expect(hereUse(e, 'sites.loot')?.block).toBe('已經翻過了。')
    expect((await e.sites.use('sites.loot')).reason).toBe('已經翻過了。')
    // 短休
    stroll(e, 1, spot(e, 'R'))
    expect(hereUse(e, 'sites.rest')?.name).toBe('短休')
    expect((await e.sites.use('sites.rest')).status).toBe('applied')
    expect(e.state.reports.at(-1)!.action).toBe('sites.rest')
    t = text(clean(await render(pinia, SiteScreen)))
    expect(t).toContain('短休')
    // 往下的滑道：換到第 2 層，標頭跟著換
    stroll(e, 1, [5, 8], true)
    const a = e.sites.area()!
    expect(a.floor).toMatchObject({ index: 2, count: 3, name: '第 2 層' })
    t = text(clean(await render(pinia, SiteScreen)))
    expect(t).toContain('第 2 層／共 3 層')
  })

  it('離開之後重擺：再進去 M、L 的位置換了（引擎的 refreshSheet），畫面讀的是新的', async () => {
    const { e } = await setup(CHUTE, CHUTE_SEED)
    await e.sites.use(`sites.area:${CHUTE_AREA}`)
    const layout = () => e.sites.sheet()!.scan.filter((m) => m.mark === 'M' || m.mark === 'L').map((m) => `${m.mark}${m.at}`)
    const first = layout()
    expect(first.length).toBeGreaterThan(0)
    expect((await e.sites.use(`sites.exit:${CHUTE_AREA}`)).status).toBe('applied')
    expect(e.sites.area()).toBeNull()
    expect(placeOf(e.state)).toBeNull()
    expect(e.world.grid()!.here.marker?.id).toBe(CHUTE)
    await e.sites.use(`sites.area:${CHUTE_AREA}`)
    expect(layout()).not.toEqual(first)
    // 版面不變：牆、E、樓梯、R 的格子還是原來的
    expect(e.sites.sheet()!.scan.filter((m) => m.mark === 'E').map((m) => m.at)).toEqual([[5, 0]])
  })
})

// ---- 設備層（要地） ----

describe('要地的地點畫面', () => {
  it('進去之後標頭寫地點名與層名；走樓梯換層、標頭跟著換；入口在這一層的清單；從入口離開回到街上', async () => {
    const { pinia, e } = await setup(ELEVATOR)
    await enterGate(e)
    const s = e.sites.site()!
    expect(s.site.name).toBe('灰塔')
    expect(s.floor).toMatchObject({ index: 1, count: 3, name: '一樓大廳' })
    expect(e.sites.area()).toBeNull()
    let h = clean(await render(pinia, SiteScreen))
    expect(text(h)).toContain('灰塔')
    expect(text(h)).toContain('第 1 層／共 3 層')
    expect(text(h)).toContain('一樓大廳')
    expect(text(h)).not.toContain('光線：')
    expect(h).toContain('data-entries')
    expect(h).toContain('data-opt="sites.leave:gate"')
    expect(siteHeadOf(s, null)).toMatchObject({ kind: 'site', name: '灰塔' })
    // 路過一層保全旁邊：引擎擺出遭遇卡（選項是引擎的）；潛行繞過，再走
    for (let i = 0; i < 4 && e.sites.site()!.floor.index === 1; i++) {
      const r = e.sites.walk([6, 1])
      if (e.commission.contact()) expect((await e.commission.contactAct('slip')).status).toBe('applied')
      else expect(r.ok, r.reason).toBe(true)
    }
    expect(e.sites.site()!.floor).toMatchObject({ index: 2, name: '二樓辦公室' })
    h = clean(await render(pinia, SiteScreen))
    expect(text(h)).toContain('第 2 層／共 3 層')
    expect(text(h)).toContain('二樓辦公室')
    expect(floorTabs(siteHeadOf(e.sites.site(), null)).map((x) => x.disabled)).toEqual([true, false, true])
  })

  it('站在入口離開：回到街上那一格、地圖與紀錄都清掉', async () => {
    const { e } = await setup(ELEVATOR)
    await enterGate(e)
    expect(hereUse(e, 'sites.leave:gate')?.name).toBe('離開：正門')
    expect((await e.sites.use('sites.leave:gate')).status).toBe('applied')
    expect(e.sites.site()).toBeNull()
    expect(e.sites.grid()).toBeNull()
    expect(e.world.grid()!.here.marker?.id).toBe(ELEVATOR)
  })
})

// ---- 格子的圖示 ----

describe('格子', () => {
  it('四種新格子都有圖示，圖示在 sprite 裡；用過的淡掉打勾；沒有記號的格子照原樣', () => {
    for (const k of ['lurk', 'snare', 'cache', 'rest_spot']) {
      const info = SITE_KINDS[k]!
      expect(info.icon, k).toBeTruthy()
      expect(spriteSrc, `${k} 的圖示 ${info.icon}`).toContain(`id="${info.icon}"`)
      expect(info.name.length).toBeGreaterThan(0)
    }
    const grid = { cells: [['wall', 'floor', 'lurk', 'door', 'cache']] } as never
    const markers = [{ id: 'L1', name: '行李箱', mark: 'L', kind: 'junk', at: [4, 0] as [number, number], used: true }, { id: 'M1', name: '無人機', mark: 'M', kind: 'rat1', at: [2, 0] as [number, number], used: false }]
    expect(siteCellOf(0, 0, grid, markers).kind).toBe('wall')
    expect(siteCellOf(1, 0, grid, markers).kind).toBe('floor')
    expect(siteCellOf(3, 0, grid, markers).kind).toBe('door')
    expect(siteCellOf(2, 0, grid, markers)).toMatchObject({ kind: 'site', icon: SITE_KINDS.lurk!.icon, title: '遭遇・無人機' })
    expect(siteCellOf(2, 0, grid, markers).used).toBeUndefined()
    expect(siteCellOf(4, 0, grid, markers)).toMatchObject({ kind: 'site', mark: '✓', used: true, title: '藏貨・行李箱（處理過了）' })
    expect(siteCellOf(9, 0, grid, markers).kind).toBe('void')
    expect(kindsOn(grid)).toEqual(['lurk', 'cache'])
  })

  it('任務區域的事實是 areaView 的欄位排的字：沒有自己算', () => {
    const rows = areaFacts({ area: { id: 'a', name: 'A', district: 'd', grade: 1 }, floor: { index: 1, count: 1, id: 'x', name: 'X' }, light: 'night', dark: true, hasLight: true, sight: 3, refresh: { mode: 'days', days: 2, nextDay: 9 }, pending: { encounters: 2, caches: 1 }, flood: null, standing: null, markers: [] })
    expect(Object.fromEntries(rows.map((r) => [r.id, r.text]))).toEqual({ light: '暗，你有光', sight: '3 格', refresh: '每 2 天重擺（第 9 天）', pending: '遭遇 2、藏貨 1' })
  })
})

// ---- 任務標記 ----

const mk = (o: Partial<Omit<QuestMarker, 'where'>> & { where?: Partial<QuestMarker['where']> }): QuestMarker => ({
  quest: 'q', node: 'n', role: 'report', status: 'active', priority: 'quest', title: '標題',
  ...o, where: { kind: 'site', id: 's', name: 'S', ...(o.where ?? {}) },
}) as QuestMarker
const HERE = { map: 'm', sheet: 'f1' }
const pos = (x: number, y: number, sheet = 'f1') => ({ at: { map: 'm', sheet, x, y } })

describe('任務標記', () => {
  it('位置照引擎給的 at；沒有 at 或在別層的列在清單；畫面不再自己找第一個 E', () => {
    const lay = siteMarkerLayout([
      mk({ title: '甲', ...pos(4, 4) }),
      mk({ title: '乙', ...pos(1, 1) }),
      mk({ title: '丙', role: 'start', status: 'available', ...pos(1, 1) }),
      mk({ title: '丁' }),
      mk({ title: '戊', ...pos(2, 2, 'f2') }),
    ], HERE)
    expect(Object.keys(lay.cells).sort()).toEqual(['1,1', '4,4'])
    expect(lay.cells['4,4']!.items.map((m) => m.title)).toEqual(['甲'])
    // 同一格：開啟點在前
    expect(lay.cells['1,1']!.items.map((m) => m.title)).toEqual(['丙', '乙'])
    expect(lay.cells['1,1']).toMatchObject({ icon: 'start', count: 2 })
    expect(lay.unplaced.map((m) => m.title)).toEqual(['丁', '戊'])
    expect(siteMarkerLayout([mk({ status: 'urgent', ...pos(1, 1) })], HERE).cells['1,1']!.urgent).toBe(true)
    expect(siteMarkerLayout([mk({ ...pos(1, 1) })], null).unplaced).toHaveLength(1)
  })

  it('任務圖示蓋過格子原本的圖示；沒看過的格子不標；原本的名字退到說明後面', () => {
    const g = siteMarkerLayout([mk({ title: '回報點', ...pos(1, 1) })], HERE).cells['1,1']
    const base = { kind: 'site', icon: 'ic-fac_gate', title: '入口' }
    const q = withQuest(base, g, 'visible')
    expect(q.quest).toEqual({ icon: 'report', count: 1, urgent: false })
    expect(q.title).toBe('回報：回報點\n入口')
    expect(withQuest(base, g, 'hidden')).toBe(base)
    expect(withQuest(base, undefined, 'visible')).toBe(base)
  })

  it('畫面把引擎給的標記畫在 marker 那一格（資料屬性）、右欄列出它們', async () => {
    const { pinia, e } = await setup(ELEVATOR)
    await enterGate(e)
    const scan = e.sites.sheet()!.scan
    const e2 = scan.find((m) => m.id === 'E1')!
    const g0 = e.world.mapKey()!
    const e1 = { at: [6, 1] as [number, number] }
    const onMap = (x: number, y: number) => ({ at: { map: g0.map, sheet: g0.sheet, x, y } })
    const fake = [mk({ title: '站在正門', where: { marker: 'E1' }, ...onMap(e2.at[0], e2.at[1]) }), mk({ title: '沒寫格子的', quest: 'q2', ...onMap(e1.at[0], e1.at[1]) })]
    ;(e.sites as { markers: () => QuestMarker[] }).markers = () => fake
    const h = clean(await render(pinia, SiteScreen))
    // 兩條都在這一層（引擎給的 at）：E1（站著的這一格）一條（看得到，畫圖示）、(6,1) 離這裡太遠、在迷霧裡，不畫；右欄兩條都列
    expect(h.match(/data-quest-mark/g)).toHaveLength(1)
    const g = e.sites.grid()!
    const first = scan.find((m) => m.mark === 'E')!
    expect(first.id).toBe('E1')
    expect(h).toContain('data-quests')
    expect(text(h)).toContain('站在正門')
    expect(text(h)).toContain('沒寫格子的')
    void e2
    void g
  })
})

// ---- 固定子網 ----

describe('固定子網', () => {
  async function dive(): Promise<{ pinia: Pinia; e: Eng }> {
    const { pinia, e } = cy2cStart({ seed: 5, pack: { extra: VAULT_PACK } })
    expect(e.net.begin({ fixed: VAULT_NET })).toBeNull()
    return { pinia, e }
  }

  it('標頭寫固定子網的名字與第幾張／共幾張（netrunView.fixed）；換到第二張時跟著換', async () => {
    const { pinia, e } = await dive()
    const v = e.net.view()!
    expect(v.fixed).toMatchObject({ id: VAULT_NET, name: '藍鯨的舊機房', route: false, floor: 1, floors: 2 })
    const h = clean(await render(pinia, SubnetScreen, '/subnet'))
    expect(h).toContain('data-fixed')
    expect(text(h)).toContain('藍鯨的舊機房')
    expect(text(h)).toContain('第 1 張／共 2 張')
    expect(placeOf(e.state)).toMatchObject({ where: 'net', id: VAULT_NET, floor: 1 })
  })

  it('在路線上寫「路上（還剩幾層）」；沒有固定子網就沒有這一列', () => {
    expect(fixedHeadOf(null)).toBeNull()
    expect(fixedHeadOf({ id: 'n', name: '深海原點', route: true, routeLeft: 3, floor: null, floors: 2, text: '一句話' })).toEqual({ name: '深海原點', where: '路上（還剩 3 層）', text: '一句話', route: true })
    expect(fixedHeadOf({ id: 'n', name: 'N', route: false, routeLeft: 0, floor: 2, floors: 2, text: '' })?.where).toBe('第 2 張／共 2 張')
  })

  it('沉溺區：每個人一條壓力條，超過 100 寫「100＋N」，拔線的 DC 與擋住的原因照引擎', () => {
    expect(sinkText({ value: 64, over100: 0 })).toBe('64')
    expect(sinkText({ value: 112, over100: 12 })).toBe('100＋12')
    const rows = sinkRows({ sink: [{ id: 'a', name: '露', value: 112, over100: 12, dc: 21 }, { id: 'b', name: '小麥', value: 30, over100: 0, dc: 13 }] })
    expect(rows).toEqual([
      { id: 'a', name: '露', text: '100＋12', ratio: 100, over: true, dc: 21 },
      { id: 'b', name: '小麥', text: '30', ratio: 30, over: false, dc: 13 },
    ])
    expect(unplugLine({ dc: 25, block: null })).toContain('DC 25')
    expect(unplugLine({ dc: null, block: '這一層失敗過。' })).toBeNull()
    // 畫面接上這幾個欄位
    expect(subnetSrc).toContain('data-sink-panel')
    expect(subnetSrc).toContain('data-unplug-dc')
    expect(subnetSrc).toContain('data-unplug-block')
    expect(subnetSrc).toMatch(/view\.value\?\.unplug\.block/)
    expect(subnetSrc).toContain("view.value?.pressure === 'sink'")
    const view = { pressure: 'sink' } as Pick<NetrunView, 'pressure'>
    expect(view.pressure).toBe('sink')
  })

  it('任務標記在固定子網的地圖上照 questMarkers 標（網內的標記由 store 轉接引擎）', async () => {
    const { e } = await dive()
    expect(e.net.markers()).toEqual([])
    expect(e.net.sheet()!.scan.map((m) => m.id)).toContain('E1')
    expect(subnetSrc).toContain('siteMarkerLayout')
    expect(subnetSrc).toContain('e.net.markers()')
  })
})

// ---- 拿掉舊的 ----

describe('舊的地下城拿乾淨', () => {
  const sources = import.meta.glob('../../src/**/*.{ts,vue}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  it('ui/src 裡找不到 refreshFloor、dungeonSeed、/dungeon，也沒有地下城的畫面與資料', () => {
    const paths = Object.keys(sources)
    expect(paths.length).toBeGreaterThan(100)
    for (const [p, s] of Object.entries(sources)) {
      expect(s, p).not.toContain('refreshFloor')
      expect(s, p).not.toContain('dungeonSeed')
      expect(s, p).not.toContain('/dungeon')
    }
    expect(paths.some((p) => /DungeonScreen|lib\/dungeon|data\/dungeon/.test(p))).toBe(false)
    expect(appSrc).toContain("'/site'")
  })

  it('地點畫面與它的整理檔沒有 Math.random，也不自己算視野、DC、重擺', () => {
    for (const s of [siteScreenSrc, siteViewSrc]) {
      expect(s).not.toContain('Math.random')
      expect(s).not.toMatch(/visibleFrom|rollCheck|refreshSheet|shuffle/)
    }
  })

  it('舊存檔帶 dungeonSeed 讀得進來（略過，不報錯）', () => {
    expect(legacyProblem({ dungeonSeed: 7 })).toBeNull()
    expect(legacyProblem({ dungeonSeed: 'x' })).toBeNull()
  })
})
