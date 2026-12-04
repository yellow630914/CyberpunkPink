# M7-district-ui

- 交給：cpp-ui
- 目標：區域狀態接到畫面：「這裡」（主畫面地圖的標題列）、商店對話框、城市地圖列出每一區現在的狀態；封住的橋：出口的格子畫成封住、站在出口上能「付錢過」（現金或帳戶）與「硬闖」（威嚇或交涉）。
- 規格出處：DOWNTIME 6.3 節（給玩家看：區資訊、商店行情、這裡）、6.2 節封鎖與戒嚴那兩列；dev/adr/0025；不變式 1518（引擎那一半是 1503、1509）。
- 相依（三張都做完才開工）：
  1. **M7-engine-followups**（另一位架構師正在改 `ui/`；等它合進來再動 `ui/`，免得互相蓋掉）。
  2. **M7-district-economy**（`shopView` 的 `districtStates`）。
  3. **M7-district-move**（`worldView` 的 `exits[].closed`、`payBridge`、`forceBridge`、格子上的 `world.pay`／`world.force` 兩項）。
  - 不靠 M7-district-data（驗收測試自帶假資料）。
- 可以改的路徑：
  - `ui/src/stores/engine.ts`（`world` 物件加四個方法）
  - `ui/src/components/DistrictStateTags.vue`（新檔）
  - `ui/src/lib/worldView.ts`（`cellInfo`、`hereItems`、`cityMapView`、`CityDistrictView`）
  - `ui/src/dialogs/ShopDialog.vue`、`ui/src/dialogs/CityDialog.vue`、`ui/src/components/CityMap.vue`、`ui/src/screens/MainScreen.vue`
  - 驗收測試：先把本檔最後的測試原文存成 `ui/tests/pending/M7-district-ui.test.ts`（確認它現在失敗），做完搬到 `ui/tests/world/M7-district-ui.test.ts`（import 的相對路徑不變）。
- 可以用的介面（引擎）：
  - `districtStateView(k, state, district?)`、`cityStateView(k, state)`（`@engine/src`；`engine/src/core/rules/district.ts`）：`{ district, name, rows: DistrictStateRow[] }`，一列是 `{ key, id, name, text, left, leftText, until, source, blocks?, why? }`。`leftText` 是引擎寫好的「剩 3 天」「剩 5 小時」，畫面照抄，不自己算。
  - `payBridge(k, state, marker, 'cred' | 'cash')`、`forceBridge(k, state, marker, 'intimidate' | 'negotiate')`（`@engine/src/features/world`）：回 `ReportDraft[]`，擋下時丟 `ActionBlocked`（一條一句）。
  - `worldView(...).exits[]` 的 `closed: { reason, state, dc, fee } | null`；格子上 `here.uses` 的 `world.pay`（名字是「付錢過（<價>）」）與 `world.force`（名字是「硬闖」），出口封住時 `world.go` 的 `block` 是 `closed.reason`。
  - `shopView(...).districtStates`（`e.trade.view(shopId)!.districtStates`）。

## 要做的

1. **store**（`ui/src/stores/engine.ts` 的 `const world = { … }`，寫法照同一個物件的 `view`、`go`）：
   - `districtStates: (district?: string): DistrictStateViewData => { void state.value; return districtStateView(game.k, game.state, district) }`（註解：一區現在的區域狀態；沒寫區是現在這一區）。
   - `cityStates: (): DistrictStateViewData[] => { void state.value; return cityStateView(game.k, game.state) }`。
   - `pay(how: 'cash' | 'cred'): Promise<ActOutcome>`、`force(skill: 'intimidate' | 'negotiate'): Promise<ActOutcome>`：找腳下的出口的寫法和 `go()` 一樣（`worldView` 的 `exits` 裡 `at` 等於 `game.gridView()?.at` 的那一個）；不在出口上回 `{ status: 'refused', reason: '這一格不是出口。', reports: [] }`；否則 `commitDrafts(() => payBridge(game.k, game.state, exit.marker, how))`／`forceBridge(...)`。擋下的原因由 `commitDrafts` 轉成 refused（它已經會）。
2. **`DistrictStateTags.vue`**（新元件，`ui/src/components/`）：
   - props：`rows: Array<{ key: string; name: string; leftText: string; text: string }>`。
   - 沒有列：根元素 `v-if` 不畫（SSR 只剩註解）。
   - 有列：`<span class="ds-tags" data-district-states>` 裡每一列一個 `<span class="tag warn" data-district-state :data-key="r.key" :title="r.text">{{ r.name }}（{{ r.leftText }}）</span>`。樣式照 `ShopDialog.vue` 的 `.tag`（scoped 樣式只需要讓幾個標籤換行排：`display: inline-flex; flex-wrap: wrap; gap: 4px`）。
   - 檔頭註解：資料是引擎的 `districtStateView` 的列；剩多久是引擎寫好的字；這裡只畫。
3. **`lib/worldView.ts`**：
   - `cellInfo`：出口那一格，`e.closed` 不是 null 時回 `{ kind: 'exit', mark: '×', title: e.closed.reason }`；否則照舊 `{ kind: 'exit', mark: '→', title: '往…' }`。
   - `hereItems`：引擎那一項是 `world.pay` 時拆成兩項 `world.pay:cash`（名字 `${name}・現金`）、`world.pay:cred`（`${name}・帳戶`）；`world.force` 拆成 `world.force:intimidate`（`${name}・威嚇`）、`world.force:negotiate`（`${name}・交涉`）；`reason` 照引擎那一項的 `block`；其他項目照舊。寫一個小常數表（`BRIDGE_SPLIT`）而不是 if 串。
   - `CityDistrictView` 加 `states: DistrictStateRow[]`；`cityMapView(graph, entry, states?: DistrictStateViewData[])`：每一區的 `states` 是 `states` 裡同一區那一份的 `rows`，沒帶或找不到是 `[]`。型別從 `@engine/src` 用 `import type`。
4. **商店對話框**（`ShopDialog.vue`）：行情那一列（`<div v-if="discountPct > 0 || view.markup !== 1 || view.market.length" class="meta">`）的條件加 `|| view.districtStates.length`，在 `view.market` 那幾個標籤後面放 `<DistrictStateTags :rows="view.districtStates" />`。
5. **城市地圖**：`CityDialog.vue` 的 `districts` 改成 `cityMapView(e.world.graph(), (kind, id) => …, e.world.cityStates())`；`CityMap.vue` 挑到的那一區（`pickedDistrict`），在名字與物價標籤那一列後面放 `<DistrictStateTags :rows="pickedDistrict.states" />`。
6. **這裡**（`MainScreen.vue`）：
   - 地圖的標題列 `<p class="h">{{ w.district?.name }}・{{ w.block?.name }}</p>` 後面放 `<DistrictStateTags :rows="districtRows" />`，`const districtRows = computed(() => e.world.districtStates().rows)`。
   - `runUse`：在 `world.go` 那一支旁邊加兩支：`id.startsWith('world.pay:')` → `e.world.pay(<cash|cred>)`；`id.startsWith('world.force:')` → `e.world.force(<intimidate|negotiate>)`。結果照 `world.go` 的寫法：refused 時 `ui.toast(r.reason ?? '現在過不去。', 'warn')`；做成了 `ui.toast(最後一份報告的 outcome.summary)`（硬闖沒過也是 applied，摘要寫「…的關卡不讓你過。」）。
7. 註解：每一處加的東西寫出處（DOWNTIME 6.3 節；封橋是 6.2 節）與「數字、原因都是引擎的」。

## 不可以做的事

- 不改 `engine/**`（引擎少東西時停下來回報給 cpp-architect）。
- 畫面不自己算剩幾天、價錢、DC、封哪座橋：全部照引擎給的欄位（`tests/world/M2-ui-world.test.ts` 最後那幾條「沒有機率、車資與 DC 的算式」照樣要過）。
- 不改既有測試的判準。

## 驗收測試

- 下面的原文存成 `ui/tests/pending/M7-district-ui.test.ts`；必須全部通過。跑法：`cd ui && npx vitest run --config vitest.pending.config.ts M7-district-ui`。
- 另跑：`cd ui && npx vue-tsc --noEmit`（或 `package.json` 的型別檢查指令）；`npx vitest run tests/world/M2-ui-world.test.ts tests/life/M2-ui-life.test.ts tests/fixui/M7-gaps-ui.test.ts`。

```ts
// 驗收測試：dev/work/M7-district-ui.md（cpp-ui）。區域狀態接到畫面：這裡（地圖的標題列）、商店對話框、城市地圖；封住的橋（出口的格子、付錢過、硬闖）。
// 規格：DOWNTIME 6.3 節（給玩家看）、6.2 節封鎖；dev/adr/0025；不變式 1518。
// 引擎那一半：M7-district-economy（shopView.districtStates）、M7-district-move（worldView 的 exits[].closed、payBridge、forceBridge、格子上的 world.pay／world.force）。
// 內容用測試自帶的最小假資料：兩個區、三塊街區一排、一間店；狀態沒寫 weight（不會被每週隨機抽到），規則表 counts [1]（每週一區 0 個）。
// 狀態用核心的變更 district.add 直接加（e.ledger），一筆從現在起 72 小時。
//
//   b_a（d_a 甲區）：F1 雜貨店（shop_a）、東口 E2 → b_x 的 E1
//   b_x（d_a，kind bridge，甲橋）：E1 → b_a 的 E2、E2 → b_b 的 E1
//   b_b（d_b 乙區）：E1 → b_x 的 E2

import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { ContentPack } from '@engine/src'
import { FakeProvider, Game, cityStateView, districtStateView, toMinutes } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { forceBridge } from '@engine/src/features/world'
import { useEngine } from '../../src/stores/engine'
import ShopDialog from '../../src/dialogs/ShopDialog.vue'
import CityDialog from '../../src/dialogs/CityDialog.vue'
import DistrictStateTags from '../../src/components/DistrictStateTags.vue'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import shopSrc from '../../src/dialogs/ShopDialog.vue?raw'
import cityMapSrc from '../../src/components/CityMap.vue?raw'
import cityDlgSrc from '../../src/dialogs/CityDialog.vue?raw'
import tagsSrc from '../../src/components/DistrictStateTags.vue?raw'
import { cellInfo, cityMapView, hereItems } from '../../src/lib/worldView'

// ---- 假資料 ----

type Fx = Record<string, unknown>
const E = [{ id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }]
const mapOf = (id: string, shop: boolean) => ({
  id, kind: 'street', size: [14, 5],
  sheets: [{
    id: 'street', name: '街', size: [14, 5],
    layout: ['##############', shop ? '#F...........#' : '#............#', 'E.1........2.E', '#............#', '##############'],
    cells: [...(shop ? [{ id: 'F1', at: [1, 1], mark: 'F', name: '雜貨店' }] : []), ...E],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
})
const PACK: ContentPack = {
  id: 'district_ui_test',
  content: {
    special_map: [mapOf('m_a', true), mapOf('m_x', false), mapOf('m_b', false)],
    facility_type: [{ id: 'fac_shop', name: '商店' }],
    district: [
      { id: 'd_a', name: '甲區', grade: 1, price_mult: 1, blocks: ['b_a', 'b_x'] },
      { id: 'd_b', name: '乙區', grade: 1, price_mult: 1, blocks: ['b_b'] },
    ],
    block: [
      { id: 'b_a', district: 'd_a', name: '甲街', kind: 'block', map: 'm_a', exits: { E2: { to: 'b_x', arrive: 'E1' } }, facilities: { F1: { type: 'fac_shop', name: '雜貨店' } } },
      { id: 'b_x', district: 'd_a', name: '甲橋', kind: 'bridge', map: 'm_x', exits: { E1: { to: 'b_a', arrive: 'E2' }, E2: { to: 'b_b', arrive: 'E1' } }, facilities: {} },
      { id: 'b_b', district: 'd_b', name: '乙街', kind: 'block', map: 'm_b', exits: { E1: { to: 'b_x', arrive: 'E2' } }, facilities: {} },
    ],
    item: [{ id: 't_bun', name: '糰糧', desc: '糰糧。', category: 'consumable', grade: 1, size: 0, legal: 'free', price: 10, tags: ['stock_t', 'food'] }],
    shop_type: [{ id: 'st_a', name: '雜貨', catalog: ['stock_t'], buys: ['stock_t'], grade_max: 3, cash: true, scan_registered: false, shop_mult: 1, temper: 0 }],
    shop: [{ id: 'shop_a', type: 'st_a', name: '甲街雜貨', district: 'd_a', block: 'b_a', facility: 'F1' }],
    district_state: [
      { id: 'ds_dump', name: '傾銷', text: '貨櫃一批一批地進來。', days: [2, 4], goods: [{ mult: 0.8 }] },
      { id: 'ds_block', name: '封鎖', text: '關卡封住了橋。', days: [1, 2], bridges: { close: 'all', dc: 14, fee: [80, 80] } },
    ],
    district_state_rule: [{ id: 'default', counts: [1] }],
  } as unknown as ContentPack['content'],
}
const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}

type Eng = ReturnType<typeof useEngine>
async function setup(at = 'F1') {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 11, testContent: [PACK] })
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.ledger([{ op: 'cred', delta: 5000 - e.money.cred }, { op: 'cash', delta: 3000 - e.money.cash }])
  expect((await e.world.arrive('b_a', at)).status).toBe('applied')
  return { pinia, e }
}
/** 另一個獨立的引擎讀同一份存檔 */
function oracle(e: Eng): Game {
  const g = new Game({ features: allFeatures(), content: [CORE_PACK, PACK], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}
/** 在一區加一筆狀態（核心的變更 district.add），從現在起 72 小時 */
function put(e: Eng, state: string, district: string): void {
  const from = toMinutes(e.state.time)
  e.ledger([{ op: 'district.add', inst: { state, district, from, until: from + 72 * 60, source: 'test' } } as never])
  const o = oracle(e)
  expect(districtStateView(o.k, o.state, district).rows.map((r) => r.id)).toContain(state)
}
async function html(pinia: ReturnType<typeof createPinia>, comp: object, props: Record<string, unknown> = {}): Promise<string> {
  const app = createSSRApp(comp, props)
  app.use(pinia)
  return renderToString(app)
}
const strip = (h: string) => h.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '')
const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '')
const beat = (r: { timeline: unknown[] }) => (r.timeline[0] as { data?: unknown } | undefined)?.data

beforeEach(() => setActivePinia(createPinia()))

describe('M7-district-ui：區域狀態給玩家看（1518）', () => {
  it('store：e.world.districtStates(區?) 是引擎的 districtStateView（沒寫區是現在這一區），e.world.cityStates() 是 cityStateView', async () => {
    const { e } = await setup()
    expect(e.world.districtStates().rows).toEqual([])
    put(e, 'ds_dump', 'd_a')
    const o = oracle(e)
    expect(e.world.districtStates()).toEqual(districtStateView(o.k, o.state))
    expect(e.world.districtStates().rows.map((r) => r.name)).toEqual(['傾銷'])
    expect(e.world.districtStates('d_b').rows).toEqual([])
    expect(e.world.cityStates()).toEqual(cityStateView(o.k, o.state))
    expect(e.world.cityStates().map((d) => d.district)).toEqual(['d_a', 'd_b'])
  })

  it('DistrictStateTags：每一列一個標籤「名字（剩多久）」，滑過看那句話（title）；沒有列什麼都不畫', async () => {
    const { e, pinia } = await setup()
    put(e, 'ds_dump', 'd_a')
    const rows = e.world.districtStates().rows
    const out = await html(pinia, DistrictStateTags, { rows })
    expect(strip(out)).toContain(`傾銷（${rows[0]!.leftText}）`)
    expect(out).toContain('title="貨櫃一批一批地進來。"')
    expect(out).toContain('data-district-state')
    const none = await html(pinia, DistrictStateTags, { rows: [] })
    expect(strip(none).trim()).toBe('')
    expect(none).not.toContain('data-district-state')
  })

  it('商店對話框：店所在那一區有狀態時，在行情那一列畫狀態的標籤（引擎的 shopView.districtStates）', async () => {
    const { e, pinia } = await setup()
    expect(strip(await html(pinia, ShopDialog, { entryId: 1, shopId: 'shop_a' }))).not.toContain('傾銷')
    put(e, 'ds_dump', 'd_a')
    const rows = e.trade.view('shop_a')!.districtStates
    expect(rows.map((r) => r.id)).toEqual(['ds_dump'])
    expect(strip(await html(pinia, ShopDialog, { entryId: 1, shopId: 'shop_a' }))).toContain(`傾銷（${rows[0]!.leftText}）`)
    expect(code(shopSrc)).toMatch(/<DistrictStateTags[^>]*districtStates/)
  })

  it('城市地圖：cityMapView 第三個參數帶每一區的狀態（沒帶是空的）；城市對話框挑到的區（預設是現在這一區）畫它的狀態', async () => {
    const { e, pinia } = await setup()
    put(e, 'ds_block', 'd_a')
    const entry = (k: string, id: string) => e.world.entry<Record<string, unknown>>(k, id)
    const view = cityMapView(e.world.graph(), entry, e.world.cityStates())
    expect(view.find((d) => d.id === 'd_a')!.states.map((s) => s.name)).toEqual(['封鎖'])
    expect(view.find((d) => d.id === 'd_b')!.states).toEqual([])
    expect(cityMapView(e.world.graph(), entry).every((d) => d.states.length === 0)).toBe(true)
    const out = strip(await html(pinia, CityDialog, { entryId: 0 }))
    expect(out).toContain(`封鎖（${e.world.districtStates().rows[0]!.leftText}）`)
    expect(code(cityDlgSrc)).toMatch(/e\.world\.cityStates\(\)/)
    expect(code(cityMapSrc)).toMatch(/<DistrictStateTags/)
  })

  it('這裡：主畫面地圖的標題列（區名・街區名旁邊）畫現在這一區的狀態', () => {
    const c = code(mainSrc)
    expect(c).toMatch(/e\.world\.districtStates\(\)/)
    expect(c).toMatch(/<DistrictStateTags/)
  })

  it('DistrictStateTags 只畫：不算時間、不擲骰', () => {
    expect(code(tagsSrc)).not.toMatch(/Math\.random|\brng\b|hash32|toMinutes|until\s*-|\/\s*1440|\/\s*60\b/)
  })
})

describe('M7-district-ui：封住的橋（1518；引擎 1509）', () => {
  it('出口的格子：通往封住的橋畫成「×」，title 是封住的原因（引擎的 exits[].closed.reason）；沒封照舊「往…」', async () => {
    const { e } = await setup()
    expect(cellInfo(13, 2, e.world.grid()!, e.world.view())).toEqual({ kind: 'exit', mark: '→', title: '往甲橋' })
    put(e, 'ds_block', 'd_a')
    const closed = e.world.view().exits.find((x) => x.marker === 'E2')!.closed!
    expect(closed.reason).toBe('封鎖：甲橋封住了。')
    expect(cellInfo(13, 2, e.world.grid()!, e.world.view())).toEqual({ kind: 'exit', mark: '×', title: closed.reason })
  })

  it('站在封住的出口上：「前往」帶封住的原因；付錢過拆成現金與帳戶、硬闖拆成威嚇與交涉（名字是引擎那一項接「・…」）', async () => {
    const { e } = await setup('E2')
    put(e, 'ds_block', 'd_a')
    const uses = e.world.grid()!.here.uses
    const pay = uses.find((u) => u.id === 'world.pay')!
    const force = uses.find((u) => u.id === 'world.force')!
    expect(pay.name).toBe('付錢過（80）')
    const items = hereItems(e.world.grid())
    expect(items.find((i) => i.id === 'world.go')!.reason).toBe('封鎖：甲橋封住了。')
    expect(items.filter((i) => i.id.startsWith('world.pay') || i.id.startsWith('world.force')).map((i) => [i.id, i.name])).toEqual([
      ['world.pay:cash', `${pay.name}・現金`], ['world.pay:cred', `${pay.name}・帳戶`],
      ['world.force:intimidate', `${force.name}・威嚇`], ['world.force:negotiate', `${force.name}・交涉`],
    ])
  })

  it('e.world.pay：照引擎的 payBridge，錢扣 closed.fee、人到橋上；過了之後再付（腳下的出口沒封）回 refused 與引擎的原因', async () => {
    const { e } = await setup('E2')
    put(e, 'ds_block', 'd_a')
    expect(e.world.view().exits.find((x) => x.marker === 'E2')!.closed!.fee).toBe(80)
    const cash = e.money.cash
    const r = await e.world.pay('cash')
    expect(r.status).toBe('applied')
    expect(r.reports.map((x) => x.action)).toEqual(['world.pay', 'world.arrive'])
    expect(e.money.cash).toBe(cash - 80)
    expect(e.world.view().block?.id).toBe('b_x')
    expect(oracle(e).state.location.block).toBe('b_x')
    expect(await e.world.pay('cash')).toMatchObject({ status: 'refused', reason: '這個出口沒有封住。' })
  })

  it('不在出口上：pay 與 force 都回 refused「這一格不是出口。」，人與錢不動', async () => {
    const { e } = await setup('F1')
    put(e, 'ds_block', 'd_a')
    const cred = e.money.cred
    expect(await e.world.pay('cred')).toMatchObject({ status: 'refused', reason: '這一格不是出口。' })
    expect(await e.world.force('intimidate')).toMatchObject({ status: 'refused', reason: '這一格不是出口。' })
    expect(e.money.cred).toBe(cred)
    expect(e.world.view().block?.id).toBe('b_a')
  })

  it('e.world.force：照引擎的 forceBridge（同一份存檔同一刻結果一樣）；過了到橋上、沒過留在原地', async () => {
    for (const skill of ['intimidate', 'negotiate'] as const) {
      const { e } = await setup('E2')
      put(e, 'ds_block', 'd_a')
      const o = oracle(e)
      const want = forceBridge(o.k, o.state, 'E2', skill)
      const r = await e.world.force(skill)
      expect(r.status).toBe('applied')
      expect(r.reports[0]!.action).toBe('world.force')
      expect(r.reports[0]!.outcome.result).toBe(want[0]!.outcome.result)
      expect(beat(r.reports[0]!)).toEqual(beat(want[0]!))
      expect(e.world.view().block?.id).toBe(want.length > 1 ? 'b_x' : 'b_a')
    }
  })

  it('主畫面：world.pay:… 接 e.world.pay、world.force:… 接 e.world.force', () => {
    const c = code(mainSrc)
    expect(c).toMatch(/world\.pay:/)
    expect(c).toMatch(/e\.world\.pay\(/)
    expect(c).toMatch(/world\.force:/)
    expect(c).toMatch(/e\.world\.force\(/)
  })
})
```

## 完成時回報

改了哪些檔、測試結果、規格與這張工單對不上的地方（例：假資料在現在的地圖驗證下載不進來時，照錯誤訊息改假資料並寫明改了什麼；判準不改）。
