// 0ax（dev/work/0ax-ui-followups.md）：0au、0at 交回的介面跟改。沒有新增不變式（待編號：無）。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createSSRApp } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { renderToString } from 'vue/server-renderer'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { ContentPack, LogArchiveEntry } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { withoutGradeMark } from '../../src/lib/gearView'
import { placeShort } from '../../src/lib/displayName'
import RestDialog from '../../src/dialogs/RestDialog.vue'
import ItemSlot from '../../src/components/ItemSlot.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const src = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../src/${rel}`, import.meta.url)), 'utf8')
const strip = (h: string) => h.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '')

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const PACK: ContentPack = {
  id: 'ax_test',
  content: {
    special_map: [{ id: 'm_c', kind: 'street', size: [14, 5], sheets: [{ id: 'street', name: '街', size: [14, 5], layout: ['##############', '#F.F.F.......#', 'E.1........2.E', '#............#', '##############'], cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '診所' }, { id: 'F2', at: [3, 1], mark: 'F', name: '旅店' }, { id: 'F3', at: [5, 1], mark: 'F', name: '空地' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }], spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }] }] }],
    facility_type: [{ id: 'fac_inn', name: '旅店', sleep: { rate: 0.5, cost: 10 } }],
    district: [{ id: 'd_c', name: '甲區', grade: 1, price_mult: 1, blocks: ['b_c'] }],
    block: [{ id: 'b_c', district: 'd_c', name: '甲街', kind: 'block', map: 'm_c', exits: {}, facilities: { F1: { type: 'fac_inn', name: '診所' }, F2: { type: 'fac_inn', name: '旅店' }, F3: { type: 'fac_inn', name: '空地' } } }],
    residence: [{ id: 'res_c', name: '出租屋', district: 'd_c', block: 'b_c', facility: 'F2', level: 1, rent: 120, cash_ok: true }, { id: 'res_d', name: '別間', district: 'd_c', block: 'b_c', facility: 'F3', level: 1, rent: 90, cash_ok: true }],
  } as unknown as ContentPack['content'],
}
async function setup() {
  const pinia = createPinia(); setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK] })
  e.setAi({ useAi: false })
  expect(e.createCharacter(DRAFT)).toEqual([])
  expect((await e.world.arrive('b_c', 'F2')).status).toBe('applied')
  return { pinia, e }
}
async function html(pinia: ReturnType<typeof createPinia>, comp: object, props: Record<string, unknown> = {}): Promise<string> {
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] }))
  return renderToString(app)
}
beforeEach(() => { try { localStorage.clear() } catch { /* 沒有 localStorage */ } })

describe('0ax 1：住處清單的「現在的家」是引擎給的', () => {
  it('ResidenceView 帶 current；租下一間之後只有那一間是 current；RestDialog 讀 r.current', async () => {
    const { e, pinia } = await setup()
    expect(e.rest.residences().map((r) => r.current)).toEqual([false, false])
    const r = await e.rest.rent('res_c', 'cash')
    expect(r.status).toBe('applied')
    expect(e.rest.residences().filter((x) => x.current).map((x) => x.id)).toEqual(['res_c'])
    const text = await html(pinia, RestDialog, { entryId: 1 })
    expect(text).toContain('data-res-current')
    expect((text.match(/data-res-current/g) ?? []).length).toBe(1)
    expect(strip(text)).toContain('你已經住在這裡了。')
    expect(src('dialogs/RestDialog.vue')).not.toMatch(/home\.value\?\.id === /)
  })
})

describe('0ax 2：封存列最後一則的地點看最舊的完整報告', () => {
  it('after 是 state.reports[0] 的位置', async () => {
    const { e } = await setup()
    const first = e.state.reports[0]!
    const file = JSON.parse(e.save()) as { state: { logArchive: { entries: LogArchiveEntry[] } } }
    file.state.logArchive.entries = [{ id: 'old1', kind: 'action', action: 'free', time: { start: { day: 1, hour: 9, minute: 0 }, end: { day: 1, hour: 10, minute: 0 } }, location: { district: 'hive' }, summary: '舊' } as LogArchiveEntry]
    expect(e.load(JSON.stringify(file))).toBeNull()
    const firstNow = e.state.reports[0]!
    const row = e.archivedRows[0]!
    expect(row.place).toBe(placeShort(e.placeName(firstNow.location)))
    expect(first.id).toBe(firstNow.id)
    expect(src('stores/engine.ts')).toMatch(/const afterArchive = computed\(\(\) => state\.value\.reports\[0\]\?\.location\)/)
    expect(src('stores/engine.ts')).toMatch(/archiveRows\(archived\.value, placeName, afterArchive\.value[,)]/) // 後面多了第四參數（日誌層級過濾 callback），第三參數仍是 reports[0] 的位置
  })
})

describe('0ax 3：有等級徽章的地方，名字尾巴的羅馬數字去掉', () => {
  it('withoutGradeMark：等級對得上才去掉', () => {
    expect(withoutGradeMark('急救凝膠 III', 3)).toBe('急救凝膠')
    expect(withoutGradeMark('急救凝膠 III', 2)).toBe('急救凝膠 III')
    expect(withoutGradeMark('急救凝膠', 3)).toBe('急救凝膠')
  })
  it('ItemSlot showName：有徽章去掉；未鑑定與沒有物品不動', async () => {
    const item = { id: 'it_x', name: '急救凝膠 III', grade: 3 as const }
    const withItem = strip(await html(createPinia(), ItemSlot, { item, showName: true }))
    expect(withItem).toContain('急救凝膠')
    expect(withItem).not.toMatch(/急救凝膠\s*III/)
    const unknown = strip(await html(createPinia(), ItemSlot, { item, unknown: true, showName: true }))
    expect(unknown).toContain('包著的盒子')
  })
  it('各處顯示名字的地方都走 withoutGradeMark', () => {
    const marks: Array<[string, RegExp]> = [
      ['dialogs/ShopDialog.vue', /withoutGradeMark\(r\.name, r\.grade\)[\s\S]*withoutGradeMark\(r\.name, gradeOf\(r\.item\)\)/],
      ['dialogs/character/GearTab.vue', /withoutGradeMark\(selQuick\.item\.name[\s\S]*withoutGradeMark\(selEntry\.name/],
      ['dialogs/BagDialog.vue', /withoutGradeMark\(sel\.name, sel\.grade\)/],
      ['dialogs/GarageDialog.vue', /withoutGradeMark\(v\.name, v\.grade\)/],
      ['components/garage/MechList.vue', /withoutGradeMark\(r\.frame\.name, r\.grade\)/],
      ['components/garage/HullFigure.vue', /withoutGradeMark\(view\.frame\.name, view\.grade\)/],
      ['components/garage/RoutesPanel.vue', /withoutGradeMark\(o\.name, o\.grade\)/],
      ['components/ItemSlot.vue', /withoutGradeMark\(name\.value, props\.item\.grade\)/],
    ]
    for (const [f, re] of marks) expect(src(f), f).toMatch(re)
  })
})

describe('0ax 4：走路也同步任務鏈列', () => {
  it('walk 之後 chainSteps 與引擎最新一條鏈一致，每一步問得到名字與按鈕；walk 自己呼叫 refresh', async () => {
    const { e } = await setup()
    await e.act({ kind: 'free', text: '看看四周' })
    await e.textIdle()
    const before = e.chainSteps.map((s) => s.id)
    expect(before.length).toBeGreaterThan(0)
    const r = e.world.walk('east')
    expect(r.ok).toBe(true)
    const after = e.chainSteps.map((s) => s.id)
    expect(after).toEqual(before)
    for (const id of after) { expect(() => e.stepName(id)).not.toThrow(); expect(() => e.stepActions(id)).not.toThrow() }
    expect(src('stores/engine.ts')).toMatch(/const r = game\.gridMove\(to\)\n(?:[^\n]*\n){0,3}\s*if \(refreshed === seen\) refresh\(/)
  })
})
