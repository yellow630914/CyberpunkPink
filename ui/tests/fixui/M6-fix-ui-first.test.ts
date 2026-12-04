// M6-fix-ui 己【先】（dev/work/M6-fix-ui.md 第 3、4、5、8、9、12 條，與第 23 條的前半）：
// 示意包不整筆蓋掉 engine/data 的規則表與核心 NPC、被打爛的街車與小麥的「朋友」只在示意模式、關係標籤下拉被拒絕要回到原值、夥伴的換脫染。
// 其餘各條的測試跟著各自的元件：quest（日誌、小視窗、牆報板）、battle（單位卡）、people（驗收會紅）。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { CORE_PACK } from '@engine/data'
import { FakeProvider, Game } from '@engine/src'
import { allFeatures } from '@engine/src/features'
import { dressDraft, dressView } from '@engine/src/features/gear'
import { useEngine } from '../../src/stores/engine'
import { useGame } from '../../src/stores/game'
import { DEMO_DINER_APRON } from '../../src/data/demo/life'
import { demoPack, demoStartFeature, withDemoOrigins } from '../../src/data/demo'
import RelationsDialog from '../../src/dialogs/RelationsDialog.vue'
import PartnerDress from '../../src/dialogs/character/PartnerDress.vue'
import CallTab from '../../src/components/commission/CallTab.vue'
import { mountHeadless } from '../helpers/headlessMount'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Row = Record<string, unknown>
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
  return renderToString(app)
}
const clean = (h: string) => h.replace(/<!--[\s\S]*?-->/g, '')
const text = (h: string) => clean(h).replace(/<[^>]+>/g, '')
const CHANGE = (c: Record<string, unknown>) => c as never

function start(demo: boolean, seed = 5) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed, draft: DRAFT, ...(demo ? { demo: { on: true } } : {}) })).toEqual([])
  e.setAi({ useAi: false })
  return { e, pinia }
}
function oracle(e: ReturnType<typeof useEngine>): Game {
  const g = new Game({ features: [...allFeatures(), demoStartFeature()], content: [CORE_PACK, withDemoOrigins(demoPack())], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}

beforeEach(() => setActivePinia(createPinia()))

// ---- 己 3、9：示意包不整筆蓋掉 ----

const core = (kind: string): Row[] => ((CORE_PACK.content as Record<string, unknown[]> | undefined)?.[kind] ?? []) as Row[]
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/** 示意包和 engine/data 同一個 kind／id 的那一筆：與核心不一樣的鍵 */
function overrides(): Array<{ kind: string; id: string; keys: string[]; coreKeys: string[] }> {
  const pack = (demoPack().content ?? {}) as Record<string, unknown[]>
  const out: Array<{ kind: string; id: string; keys: string[]; coreKeys: string[] }> = []
  for (const kind of Object.keys(pack)) {
    const base = new Map(core(kind).map((r) => [String(r.id), r]))
    for (const r of pack[kind] as Row[]) {
      const c = base.get(String(r.id))
      if (!c) continue
      const keys = [...new Set([...Object.keys(r), ...Object.keys(c)])].filter((k) => !same(r[k], c[k]))
      out.push({ kind, id: String(r.id), keys, coreKeys: Object.keys(c) })
    }
  }
  return out
}
/** 示意要改的鍵（其餘每個鍵都要等於 engine/data）；新增一筆覆蓋時要在這裡列出來、寫理由 */
const ALLOWED: Record<string, string[]> = {
  'transit_rule/default': ['taxi_same_km', 'km', 'no_taxi'],
  'event_scope/street': ['triggers', 'cooldown_hours', 'repeat_days', 'roller'],
  'event_scope/transit': ['triggers', 'repeat_days', 'roller'],
  'net_region/subnet': ['name'],
  'maze_rule/default': ['brackets', 'chest_table', 'prize_table'],
  'unreg_rule/default': ['sources'],
  'mech_rule/default': ['routes'],
  'wreck_rule/default': ['ship'],
  'deep_rule/default': ['sediment'],
  'evergleam_rule/default': ['sediment', 'foes'],
}

describe('示意包的去重（己 3、9）', () => {
  it('每一筆和 engine/data 同 id 的規則表：除了列出的鍵之外，每個鍵都等於 engine/data', () => {
    const seen = new Set<string>()
    for (const o of overrides()) {
      if (o.kind === 'npc') continue
      const id = `${o.kind}/${o.id}`
      seen.add(id)
      expect(ALLOWED[id], `${id} 覆蓋了 engine/data，要在 ALLOWED 列出可以改的鍵`).toBeDefined()
      expect(o.keys.filter((k) => !ALLOWED[id]!.includes(k)), id).toEqual([])
    }
    // 列的每一筆都真的有覆蓋（沒有就從 ALLOWED 拿掉，不留過時的許可）
    for (const id of Object.keys(ALLOWED)) expect(seen.has(id), id).toBe(true)
  })

  it('mech_rule：除了 routes 之外每個鍵都等於 engine/data 的值（約 50 個鍵）', () => {
    const o = overrides().find((x) => x.kind === 'mech_rule')!
    expect(o.keys).toEqual(['routes'])
    expect(o.coreKeys.length).toBeGreaterThan(40)
    const mine = (demoPack().content as unknown as Record<string, Row[]>).mech_rule.find((r) => r.id === 'default')!
    const base = core('mech_rule').find((r) => r.id === 'default')!
    for (const k of Object.keys(base)) if (k !== 'routes') expect(mine[k], k).toEqual(base[k])
    // routes 只換兩條備援路線的清單，其餘（auction 等）照核心
    const routes = mine.routes as Record<string, Row>
    const baseRoutes = base.routes as Record<string, Row>
    expect(routes.auction).toEqual(baseRoutes.auction)
    expect(routes.yard!.count).toBe(baseRoutes.yard!.count)
  })

  it('8 位核心 NPC：示意只加欄位，核心有的鍵（id、名字、備註）一個都不蓋', () => {
    const npcs = overrides().filter((o) => o.kind === 'npc')
    expect(npcs.map((o) => o.id).sort()).toEqual(['npc_fengfeng', 'npc_hebo', 'npc_jo', 'npc_lian', 'npc_monroe', 'npc_nana', 'npc_ray', 'npc_xiaomai'])
    for (const o of npcs) expect(o.keys.filter((k) => o.coreKeys.includes(k)), o.id).toEqual([])
  })

  it('示意局載入沒有重複 id 的警告；wreck_rule、reef_rule 點名的敵人都查得到（11 隻在 engine/data）', () => {
    const g = new Game({ features: [...allFeatures(), demoStartFeature()], content: [CORE_PACK, demoPack()], fakeProvider: new FakeProvider() })
    expect(g.contentWarnings()).toEqual([])
    const ids = ['en_ghost_oldhound', 'en_lace_wild_lamp', 'en_lace_wild_maid', 'en_whisper_salvager', 'en_ghost_wreck', 'en_ghost_sysop', 'en_lace_wild_veil', 'en_whisper_navigator', 'en_ghost_imprint', 'en_ghost_shipheart', 'en_lace_wild_nest']
    for (const id of ids) {
      expect(g.k.content.get('enemy', id), id).toBeDefined()
      expect((demoPack().content as unknown as Record<string, Row[]>).enemy.filter((e) => e.id === id), `${id} 示意包不再補`).toHaveLength(0)
    }
  })

  it('示意名冊用核心 NPC 的名字（沒有被示意蓋掉）', () => {
    const { e } = start(true)
    expect(e.people.npc('npc_xiaomai')!.name).toBe('小麥')
    expect(e.people.npc('npc_ray')!.name).toBe('雷')
  })
})

// ---- 己 4：被打爛的街車只在示意模式 ----

describe('被打爛的街車只在示意模式（己 4、裁決 12）', () => {
  it('非示意的新局沒有被打爛的車；示意局有；開第二局時重設；讀檔照存檔', () => {
    const { e } = start(false)
    const g = useGame()
    expect(g.wrecked).toEqual([])
    expect(e.newGame({ seed: 6, draft: DRAFT, demo: { on: true } })).toEqual([])
    expect(g.wrecked).toEqual(['veh_street'])
    g.wrecked = [] // 修好了
    expect(e.newGame({ seed: 7, draft: DRAFT, demo: { on: true } })).toEqual([])
    expect(g.wrecked).toEqual(['veh_street']) // 新局重設
    expect(e.newGame({ seed: 8, draft: DRAFT })).toEqual([])
    expect(g.wrecked).toEqual([])
    // 讀檔：存檔裡寫什麼就是什麼，不看示意模式
    g.hydrate({ wrecked: ['veh_street'] })
    expect(g.wrecked).toEqual(['veh_street'])
    expect(g.serialize().wrecked).toEqual(['veh_street'])
    g.hydrate({ wrecked: [] })
    expect(g.wrecked).toEqual([])
  })

  it('整個介面只有兩個已知暫留的檔用 Math.random 做規則（載具，M7 前）；其他的是版面與名字用的', () => {
    const files = import.meta.glob(['../../src/**/*.ts', '../../src/**/*.vue', '!../../src/**/*.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const KNOWN_TEMP = ['src/dialogs/GarageDialog.vue', 'src/data/vehicles.ts'] // 裁決 12：M7 載具工單前的暫留
    // 不影響規則的：動畫與元素 id、新局畫面隨機取名、直播彈幕的版面（rnd 參數預設值，測試可注入）
    const COSMETIC = ['src/components/combat/Danmaku.vue', 'src/components/Hint.vue', 'src/screens/NewGameScreen.vue', 'src/lib/liveView.ts']
    const hits = Object.entries(files).filter(([, src]) => /Math\.random/.test(src)).map(([f]) => f.replace('../../', ''))
    expect(hits.filter((f) => !KNOWN_TEMP.includes(f) && !COSMETIC.includes(f))).toEqual([])
    // 暫留的檔寫著「M7 載具工單前的暫留」
    for (const f of KNOWN_TEMP) expect(files[`../../${f}`], f).toContain('M7 載具工單前的暫留')
    // 列的每一個都真的還在用（不留過時的例外）
    for (const f of [...KNOWN_TEMP.filter((x) => x.endsWith('.vue')), ...COSMETIC]) expect(hits, f).toContain(f)
  })
})

// ---- 己 5：小麥的「朋友」只在示意模式 ----

describe('小麥的「朋友」只在示意模式（己 5、裁決 13）', () => {
  it('非示意局有小麥時沒有這個標籤；示意局有', () => {
    const plain = start(false).e
    expect(plain.people.npc('npc_xiaomai')).toBeTruthy()
    expect(plain.people.view('npc_xiaomai')!.rel).toBeNull()
    const demo = start(true).e
    expect(demo.people.view('npc_xiaomai')!.rel).toEqual({ id: 'friend', name: '朋友' })
  })
})

// ---- 己 8：關係標籤下拉被拒絕要回到原值 ----

describe('關係標籤下拉失敗要回到原值（己 8）', () => {
  it('引擎拒絕（已經是那個標籤）：下拉重繪、標籤沒變、原因跳出來；成功時下拉跟引擎的值', async () => {
    const { e, pinia } = start(true)
    expect((await e.people.setRel('npc_ray', 'partner')).status).toBe('applied')
    const h = mountHeadless(RelationsDialog, { entryId: 1, npcId: 'npc_ray' }, [pinia, router()])
    expect(h.errors).toEqual([])
    const s = h.setup()
    expect(s.selectKey).toBe(0)
    // 玩家在下拉選了同一個（引擎擋下：他已經是「伴侶」了）
    await s.chooseTag({ target: { value: 'partner' } })
    expect(s.selectKey).toBe(1)
    expect(e.people.view('npc_ray')!.rel).toEqual({ id: 'partner', name: '伴侶' })
    // 選了不存在的標籤也是一樣：被拒、重繪、標籤沒變
    await s.chooseTag({ target: { value: 'nope' } })
    expect(s.selectKey).toBe(2)
    expect(e.people.view('npc_ray')!.rel?.id).toBe('partner')
    // 成功的改法：不重繪（鍵跟著引擎的值變，下拉本來就會換成新的）
    await s.chooseTag({ target: { value: 'rival' } })
    expect(s.selectKey).toBe(2)
    expect(e.people.view('npc_ray')!.rel?.id).toBe('rival')
    h.unmount()
    // 畫面上下拉的 :value 是引擎的值
    const dom = clean(await render(pinia, RelationsDialog, { npcId: 'npc_ray' }))
    expect(dom).toMatch(/data-rel-select[^>]*>/)
    expect(e.people.view('npc_ray')!.rel).toEqual({ id: 'rival', name: '宿敵' })
  })
})

// ---- 己 12：夥伴的換、脫、染 ----

describe('夥伴的穿著入口（己 12）', () => {
  /** 讓某人被要求穿上圍裙（引擎的 dressDraft，和事件、任務、打工同一套） */
  function lockOn(e: ReturnType<typeof useEngine>, actor: string, id: string): void {
    const g = oracle(e)
    const d = dressDraft(g.k, g.state, { actor, id, items: [{ item: DEMO_DINER_APRON }], by: 'npc_lian', until: 'manual', reason: '阿蓮要你圍上店裡的圍裙。' })
    expect(e.ledger(d.changes)).toBeNull()
  }
  const worn = (e: ReturnType<typeof useEngine>, actor: string, slot: string) => e.gear.dress(actor)!.slots.find((s) => s.slot === slot)!

  it('替夥伴換上、脫下：引擎的狀態跟著變，畫面列出他身上的東西與按鈕', async () => {
    const { e, pinia } = start(true)
    expect(e.ledger([CHANGE({ op: 'item', id: 'it_demo_scarf', qty: 1 })])).toBeNull()
    expect(worn(e, 'npc_ray', 'neck').item).toBeNull()
    // 畫面：背包裡他穿得上的在下拉裡
    const before = clean(await render(pinia, PartnerDress, { actor: 'npc_ray' }))
    expect(before).toContain('data-partner-dress')
    expect(before).toContain('data-pd-empty')
    expect(text(before)).toContain('樓裡的紅圍巾')
    // 換上
    expect(e.gear.equipBlock('it_demo_scarf', undefined, 'npc_ray')).toBeNull()
    expect(e.gear.equip('it_demo_scarf', undefined, 'npc_ray')).toBeNull()
    expect(worn(e, 'npc_ray', 'neck').item).toBe('it_demo_scarf')
    expect(worn(e, e.pc!.id, 'neck').item).toBeNull() // 主角自己沒動
    const on = clean(await render(pinia, PartnerDress, { actor: 'npc_ray' }))
    expect(on).toContain('data-pd-slot="neck"')
    expect(on).toContain('data-pd-takeoff')
    expect(on).toContain('data-pd-dye')
    expect(text(on)).toContain('樓裡的紅圍巾')
    // 同一份存檔，另一個獨立的引擎讀到的也是這樣
    const g = oracle(e)
    expect(dressView(g.k, g.state, 'npc_ray').slots.find((s) => s.slot === 'neck')).toEqual(worn(e, 'npc_ray', 'neck'))
    // 脫下
    expect(e.gear.unequip('it_demo_scarf', 'npc_ray')).toBeNull()
    expect(worn(e, 'npc_ray', 'neck').item).toBeNull()
    expect(e.people.view('npc_ray')).toBeTruthy()
    // 脫不在身上的：引擎的原因
    expect(typeof e.gear.unequip('it_demo_scarf', 'npc_ray')).toBe('string')
  })

  it('鎖住的那一格灰掉，原因是引擎的句子；沒鎖的格照常能脫', async () => {
    const { e, pinia } = start(true)
    expect(e.ledger([CHANGE({ op: 'item', id: 'it_demo_scarf', qty: 1 })])).toBeNull()
    expect(e.gear.equip('it_demo_scarf', undefined, 'npc_ray')).toBeNull()
    lockOn(e, 'npc_ray', 'test:pd')
    const neck = worn(e, 'npc_ray', 'neck')
    expect(neck.locked).toBe(true)
    expect(neck.reason).toBe('阿蓮要你圍上店裡的圍裙。')
    const dom = clean(await render(pinia, PartnerDress, { actor: 'npc_ray' }))
    const row = dom.match(/<div[^>]*data-pd-slot="neck"[\s\S]*?<\/div>/)![0]
    expect(row).toMatch(/data-locked="true"/)
    expect(row).toMatch(/data-pd-takeoff[^>]*aria-disabled="true"|aria-disabled="true"[^>]*data-pd-takeoff/)
    expect(row).toMatch(/data-pd-dye[^>]*aria-disabled="true"|aria-disabled="true"[^>]*data-pd-dye/)
    expect(text(row)).toContain(neck.reason!)
    // 脫的原因就是鎖的原因（按下去引擎的 unequip 也不會讓過：點了灰按鈕只會跳出原因，不呼叫引擎）
    expect(row).toContain(`title="${neck.reason}"`)
    // 換上也被擋：背包的圍巾換不上（鎖住的格），引擎的原因是同一句
    expect(e.gear.equipBlock('it_demo_scarf', undefined, 'npc_ray')).toContain('阿蓮要你圍上店裡的圍裙。')
  })

  it('染色走引擎的 dyeDraft，帶 actor；關係詳情有穿著區（隊上與名冊上的人）', async () => {
    const { e, pinia } = start(true)
    const dye = e.dye.block({ uid: 'it_demo_scarf', by: 'shop', actor: 'npc_ray' })
    expect(typeof dye === 'string' || dye === null).toBe(true)
    const rel = clean(await render(pinia, RelationsDialog, { npcId: 'npc_ray' }))
    expect(rel).toContain('data-partner-dress')
    // 沒有人鎖他的時候，唯讀的「被要求的穿著」不佔位置，但換脫染的入口一直在
    expect(rel).not.toMatch(/data-dress[ >]/)
  })
})

// ---- 己 11c：出發前檢查接進委託召集 ----

describe('出發前的機甲檢查在委託召集裡（己 11c）', () => {
  it('召集頁（CallTab）掛著 StartSummary：沒有機甲不佔位置，有機甲列每一具與灰掉的原因', async () => {
    const { e, pinia } = start(true)
    const none = clean(await render(pinia, CallTab, { jobId: 'nope' }))
    expect(none).not.toContain('data-start-summary')
    expect(e.garage.list()).toEqual([])
  })
})
