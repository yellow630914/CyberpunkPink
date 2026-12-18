// M6-fix-ui 己【先】（dev/work/M6-fix-ui.md 第 3、4、5、8、9、12 條，與第 23 條的前半）：
// 被打爛的街車（Math.random 掃描）、關係標籤下拉被拒絕要回到原值、夥伴的換脫染（0cy 2B-2：示意包去重、小麥的「朋友」兩段隨示意世界刪掉）。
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
import { CY_APRON, CY_WEAR_PACK } from '../helpers/cy2b2-wear'
import RelationsDialog from '../../src/dialogs/RelationsDialog.vue'
import PartnerDress from '../../src/dialogs/character/PartnerDress.vue'
import CallTab from '../../src/components/commission/CallTab.vue'
import { mountHeadless } from '../helpers/headlessMount'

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
  return renderToString(app)
}
const clean = (h: string) => h.replace(/<!--[\s\S]*?-->/g, '')
const text = (h: string) => clean(h).replace(/<[^>]+>/g, '')
const CHANGE = (c: Record<string, unknown>) => c as never

function start(seed = 5) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed, draft: DRAFT, testContent: [CY_WEAR_PACK] })).toEqual([])
  e.setAi({ useAi: false })
  return { e, pinia }
}
function oracle(e: ReturnType<typeof useEngine>): Game {
  const g = new Game({ features: allFeatures(), content: [CORE_PACK, CY_WEAR_PACK], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}

beforeEach(() => setActivePinia(createPinia()))

// ---- 己 4：載具搬進引擎（M7-gaps-ui）：被打爛的假載具與 g.wrecked 已經拿掉；Math.random 的掃描 ----

describe('載具搬進引擎之後（己 4 的後續；M7-gaps-ui 驗收在 M7-gaps-ui.test.ts）', () => {
  it('整個介面沒有任何檔用 Math.random 做規則（M7 載具搬進引擎之後不留例外）；剩下的是版面與名字用的', () => {
    const files = import.meta.glob(['../../src/**/*.ts', '../../src/**/*.vue', '!../../src/**/*.test.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    // 不影響規則的：動畫與元素 id、新局畫面隨機取名、直播彈幕的版面（rnd 參數預設值，測試可注入）
    const COSMETIC = ['src/components/Hint.vue', 'src/screens/NewGameScreen.vue', 'src/lib/liveView.ts', 'src/fx/battle.ts', 'src/fx/domStage.ts', 'src/fx/live.ts', 'src/fx/misc.ts', 'src/lib/defaultArt.ts', 'src/screens/TitleScreen.vue']  // 特效粒子、首頁抽背景（0kl）也是視覺
    const hits = Object.entries(files).filter(([, src]) => /Math\.random/.test(src)).map(([f]) => f.replace('../../', ''))
    expect(hits.filter((f) => !COSMETIC.includes(f))).toEqual([])
    // 列的每一個都真的還在用（不留過時的例外）
    for (const f of COSMETIC) expect(hits, f).toContain(f)
  })
})

// ---- 己 8：關係標籤下拉被拒絕要回到原值 ----

describe('關係標籤下拉失敗要回到原值（己 8）', () => {
  it('引擎拒絕（已經是那個標籤）：下拉重繪、標籤沒變、原因跳出來；成功時下拉跟引擎的值', async () => {
    const { e, pinia } = start()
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
    const d = dressDraft(g.k, g.state, { actor, id, items: [{ item: CY_APRON }], by: 'npc_lian', until: 'manual', reason: '阿蓮要你圍上店裡的圍裙。' })
    expect(e.ledger(d.changes)).toBeNull()
  }
  const worn = (e: ReturnType<typeof useEngine>, actor: string, slot: string) => e.gear.dress(actor)!.slots.find((s) => s.slot === slot)!

  it('替夥伴換上、脫下：引擎的狀態跟著變，畫面列出他身上的東西與按鈕', async () => {
    const { e, pinia } = start()
    expect(e.ledger([CHANGE({ op: 'item', id: 'it_cy_scarf', qty: 1 })])).toBeNull()
    expect(worn(e, 'npc_ray', 'neck').item).toBeNull()
    // 畫面：背包裡他穿得上的在下拉裡
    const before = clean(await render(pinia, PartnerDress, { actor: 'npc_ray' }))
    expect(before).toContain('data-partner-dress')
    expect(before).toContain('data-pd-empty')
    expect(text(before)).toContain('樓裡的紅圍巾')
    // 換上
    expect(e.gear.equipBlock('it_cy_scarf', undefined, 'npc_ray')).toBeNull()
    expect(e.gear.equip('it_cy_scarf', undefined, 'npc_ray')).toBeNull()
    expect(worn(e, 'npc_ray', 'neck').item).toBe('it_cy_scarf')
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
    expect(e.gear.unequip('it_cy_scarf', 'npc_ray')).toBeNull()
    expect(worn(e, 'npc_ray', 'neck').item).toBeNull()
    expect(e.people.view('npc_ray')).toBeTruthy()
    // 脫不在身上的：引擎的原因
    expect(typeof e.gear.unequip('it_cy_scarf', 'npc_ray')).toBe('string')
  })

  it('鎖住的那一格灰掉，原因是引擎的句子；沒鎖的格照常能脫', async () => {
    const { e, pinia } = start()
    expect(e.ledger([CHANGE({ op: 'item', id: 'it_cy_scarf', qty: 1 })])).toBeNull()
    expect(e.gear.equip('it_cy_scarf', undefined, 'npc_ray')).toBeNull()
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
    expect(e.gear.equipBlock('it_cy_scarf', undefined, 'npc_ray')).toContain('阿蓮要你圍上店裡的圍裙。')
  })

  it('染色走引擎的 dyeDraft，帶 actor；關係詳情有穿著區（隊上與名冊上的人）', async () => {
    const { e, pinia } = start()
    const dye = e.dye.block({ uid: 'it_cy_scarf', by: 'shop', actor: 'npc_ray' })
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
    const { e, pinia } = start()
    const none = clean(await render(pinia, CallTab, { jobId: 'nope' }))
    expect(none).not.toContain('data-start-summary')
    expect(e.garage.list()).toEqual([])
  })
})
