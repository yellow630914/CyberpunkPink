// 驗收測試：dev/work/M6-ui-mech.md（cpp-ui）。戰鬥畫面接上機甲與構裝體：機體條、啟動與換檔與解除、部位的選擇、主砲的預警格、紀錄的圖示、構裝體的感載色。
// 引擎用真的（allFeatures 的 combat、mech、netcombat、deck……）；內容是測試自帶的最小假資料（兩個骨架、三把機甲武器）。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 來檢查（沒有瀏覽器）；「點按鈕」就是呼叫 useBattle 回給元件的那幾個函式。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, defineComponent, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { BattleSetup, BattleUnit, ContentPack } from '@engine/src'
import { END_TURN } from '@engine/src'
import { TEST_HULL, testWeapon, enemyUnit, hullPilot, laceUnit, netAvatar, netWeapon, partyUnit, testHull } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import CombatScreen from '../../src/screens/CombatScreen.vue'
import NetCombatScreen from '../../src/screens/NetCombatScreen.vue'
import { useBattle } from '../../src/lib/useBattle'
import { battleView } from '../../src/lib/battleView'
import { hullBeat } from '../../src/lib/mechPanel'
import { COMBAT_ICONS } from '../../src/data/combatIcons'
import { bodyRepairUse } from '../../src/lib/lifeView'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
type Eng = ReturnType<typeof useEngine>

// ---- 假資料 ----
const GUN = { id: 'mw_gun', name: '雙聯機槍', class: 'lmg', grade: 1, dice: 4, type: 'physical', range: [1, 6], mag: 4, cover_mult: 1, traits: ['sweep'] }
const CANNON = { id: 'mw_cannon', name: '主砲', class: 'heavy', grade: 1, dice: 8, type: 'thermal', range: [3, 7], mag: 1, cover_mult: 2, traits: ['blast', 'charge'], ap: 2 }
const GUNNER = { id: 'mf_cannon_1', name: '砲擊機', grade: 1, durability: 40, armor_bonus: 3, ap_bonus: 2, duration: '2+sync+1', hardpoints: [2, 2, 1], backlash: [10, 20, 30, 50], stock: ['mw_gun', 'mw_cannon'] }
const BIG = { id: 'mf_big_4', name: '重裝機', grade: 4, durability: 70, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 2, 1], backlash: [10, 20, 30, 50], stock: ['mw_gun'] }
const PACK: ContentPack = { id: 'mech_ui_test', content: { mech_weapon: [GUN, CANNON], mech_frame: [GUNNER, BIG] } } as unknown as ContentPack

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })
const ready = (o: Rec = {}) => ({ frame: 'mf_cannon_1', grade: 1, sync: 3, source: 'own', ...o })
/** 我方：第一個帶準備好的機甲（同步 3、駕駛 3） */
const pilot = (o: Rec = {}, mech: Rec = {}) => partyUnit(0, 1, { skills: { firearms: 2, piloting: 3, sync: 3 }, ext: { mech_ready: ready(mech) }, ...o } as never)
const duel = (allies: unknown[], foes: unknown[], more: Partial<BattleSetup> = {}): BattleSetup => ({
  mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: allies.map(raw), foes: foes.map(raw), origin: { escapable: false, place: '測試用的停機坪' }, ...more,
}) as BattleSetup

function start(setup: BattleSetup, seed = 7) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed, testContent: [PACK], testFeatures: [TEST_HULL] })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.startBattle(setup)
  return { e, pinia }
}
function toPlayer(e: Eng): void {
  for (let i = 0; i < 100 && e.battleOptions()?.waiting === 'ai'; i++) e.battleNext()
  expect(e.battleOptions()?.waiting).toBe('player')
}
const unitOf = (e: Eng, side: 'ally' | 'foe', slot = 1): BattleUnit => Object.values(e.battle!.units).find((u) => u.side === side && u.slot === slot)!
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }, { path: '/combat', component: { render: () => null } }, { path: '/netcombat', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: object, path = '/combat'): Promise<string> {
  const r = router()
  await r.push(path)
  await r.isReady()
  const app = createSSRApp(comp)
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}
const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const strip = (s: string) => clean(s).replace(/<[^>]+>/g, '')
async function board(pinia: ReturnType<typeof createPinia>): Promise<ReturnType<typeof useBattle>> {
  let bt!: ReturnType<typeof useBattle>
  const Probe = defineComponent({ setup() { bt = useBattle({ from: () => '/', fast: () => true, enc: () => undefined, fallback: false }); return () => h('div') } })
  await render(pinia, Probe)
  return bt
}

beforeEach(() => setActivePinia(createPinia()))

describe('敵方機甲：單位卡的機體條', () => {
  // 敵方的細節要攤開（reveal:foe）才畫得出來：沒攤開的畫比例（M7-ui-wire-3／EA；ui/tests/wire/M7-ui-wire-3.test.ts）
  const setup = () => duel([partyUnit(0, 1)], [hullPilot(1, { mount: { turns: 3 } })], { field: { 'reveal:foe': true } })

  it('機體條的數字和引擎單位的 hull 一樣：名字、耐久、護甲、回灌 %、剩幾回合', async () => {
    const { e, pinia } = start(setup())
    toPlayer(e)
    const foe = unitOf(e, 'foe')
    const hull = foe.hull!
    const h = clean(await render(pinia, CombatScreen))
    expect(h).toContain('data-row="hull"')
    expect(h).toContain('data-track="hp"')
    expect(strip(h)).toContain(hull.name)
    expect(h).toContain(`${hull.hp.now}／${hull.hp.max}`)
    expect(h).toContain(`護甲 +${hull.armor}`)
    expect(h).toContain(`回灌 ${Math.round(hull.backlash * 100)}%`)
    expect(h).toContain(`剩 ${hull.turns} 回合`)
    // 我方沒有機體就沒有這一條
    const model = battleView(e.battle!, e.battleOptions()!, e.battleMode()!)
    expect(model.cells.find((c) => c.side === 'ally' && c.slot === 1)!.unit!.hull).toBeUndefined()
    expect(model.cells.find((c) => c.side === 'foe' && c.slot === 1)!.unit!.hull).toMatchObject({ name: hull.name, hp: hull.hp, armor: hull.armor, turns: hull.turns, track: 'hp', stalled: false, open: false })
  })

  it('無障礙：單位卡的 aria-label 有機體的耐久（有機甲時）；沒有機甲的單位沒有', async () => {
    const { e, pinia } = start(setup())
    toPlayer(e)
    const hull = unitOf(e, 'foe').hull!
    const h = clean(await render(pinia, CombatScreen))
    expect(h).toContain(`機體${hull.name}耐久 ${hull.hp.now}／${hull.hp.max}`)
    const labels = [...h.matchAll(/data-unit="[^"]*"[^>]*aria-label="([^"]*)"|aria-label="([^"]*)"[^>]*data-unit/g)].map((m) => m[1] ?? m[2] ?? '')
    expect(labels.filter((l) => l.includes('機體')).length).toBe(1)
  })

  it('停機、開艙各一個標記；被打掉的武器劃掉', async () => {
    const { e, pinia } = start(setup())
    toPlayer(e)
    const foe = unitOf(e, 'foe')
    const wid = foe.weapons[0]!.id
    let h = clean(await render(pinia, CombatScreen))
    expect(h).not.toContain('data-hull-stalled')
    expect(h).not.toContain('data-hull-open')
    expect(h).not.toContain('data-off="true"')
    foe.hull!.stalled = true
    foe.hull!.open = true
    foe.hull!.off = [wid]
    h = clean(await render(pinia, CombatScreen))
    expect(h).toContain('data-hull-stalled')
    expect(h).toContain('data-hull-open')
    expect(h).toContain(`data-hull-weapon="${wid}" data-off="true"`)
  })
})

describe('我方的機甲：啟動、換檔、解除', () => {
  const setup = (mech: Rec = {}) => duel([pilot({}, mech)], [enemyUnit('minion', 1)])

  it('可以啟動：啟動鈕在機體面板；按下去走引擎的 mech.activate，單位卡出現機體條', async () => {
    const { e, pinia } = start(setup())
    toPlayer(e)
    const bt = await board(pinia)
    expect(bt.mech.value?.activate?.reason).toBeNull()
    expect(bt.mech.value?.activate?.action.id).toBe('mech.activate')
    // 圓環外那一列不重複列
    expect(bt.systemActions.value.map((a) => a.id)).not.toContain('mech.activate')
    bt.runAction(bt.mech.value!.activate!.action)
    const me = unitOf(e, 'ally')
    expect(me.hull).toBeDefined()
    const h = clean(await render(pinia, CombatScreen))
    expect(h).toContain('data-row="hull"')
    expect(h).toContain(`${me.hull!.hp.now}／${me.hull!.hp.max}`)
  })

  it('同步不夠：啟動鈕灰掉，原因句和引擎的一樣', async () => {
    const { e, pinia } = start(setup({ grade: 4, sync: 3 }))
    toPlayer(e)
    const act = e.battleOptions()!.actions.find((a) => a.id === 'mech.activate')!
    expect(act.ok).toBe(false)
    expect(act.blocks).toEqual(['同步不夠：要 4，你是 3。'])
    const bt = await board(pinia)
    expect(bt.mech.value!.activate!.reason).toBe(act.blocks.join('\n'))
    const h = clean(await render(pinia, CombatScreen))
    expect(h).toContain('data-mech-panel')
    expect(strip(h)).toContain('同步不夠：要 4，你是 3。')
    expect(h).toMatch(/is-unavailable[^>]*data-action="mech\.activate"/)
    // 點了不會啟動，提示是引擎的原因
    bt.runAction(act)
    expect(unitOf(e, 'ally').hull).toBeUndefined()
    expect(bt.hint.value).toContain('同步不夠：要 4，你是 3。')
  })

  it('啟動中多換檔與解除：四檔、現在的檔亮、灰掉的檔帶引擎的原因；點一檔走 pickFlow 送出 gear', async () => {
    const { e, pinia } = start(setup())
    toPlayer(e)
    const bt = await board(pinia)
    bt.runAction(bt.mech.value!.activate!.action)
    const mv = e.mechOf(unitOf(e, 'ally').id)!
    expect(mv.active).toBe(true)
    const m = bt.mech.value!
    expect(m.activate).toBeNull()
    expect(m.release?.reason).toBeNull()
    expect(m.gears.map((g) => g.id)).toEqual(mv.gears.map((g) => g.id))
    expect(m.gears.find((g) => g.current)!.id).toBe('standard')
    for (const g of m.gears) {
      const eg = mv.gears.find((x) => x.id === g.id)!
      expect(g.reason).toBe(eg.blocks.length ? eg.blocks.join('\n') : null)
      expect(g.backlashPct).toBe(eg.backlash_pct)
    }
    const h = clean(await render(pinia, CombatScreen))
    expect(h).toContain('data-mech-gears')
    expect((h.match(/data-gear="/g) ?? []).length).toBeGreaterThanOrEqual(4)
    // 換到另一檔：輸入帶 pick.gear
    const to = m.gears.find((g) => !g.current && !g.reason)!
    bt.shiftMech(to.id)
    expect(e.mechOf(unitOf(e, 'ally').id)!.gear).toBe(to.id)
    // 這一輪換過了：每一檔灰掉，原因是引擎的
    const m2 = bt.mech.value!
    const other = m2.gears.find((g) => !g.current)!
    expect(other.reason).toBe('這個回合已經換過檔了。')
    bt.shiftMech(other.id)
    expect(e.mechOf(unitOf(e, 'ally').id)!.gear).toBe(to.id)
    // 解除：機體拿掉
    bt.runAction(bt.mech.value!.release!.action)
    expect(unitOf(e, 'ally').hull).toBeUndefined()
  })
})

describe('部位：瞄準有機體的目標才多一步選部位', () => {
  it('目標有機體：aim 的選項裡有 hull_part，選了之後送出的 input 帶 hull_part；沒有機體的目標不出現', async () => {
    const aimed = { ...testWeapon('rifle', 5), traits: ['aimed'] }
    const { e, pinia } = start(duel([partyUnit(0, 1, { weapons: [aimed] } as never)], [hullPilot(1), enemyUnit('minion', 1, { name: '路人' })]))
    toPlayer(e)
    const bt = await board(pinia)
    const aim = e.battleOptions()!.actions.find((a) => a.picks.some((p) => p.key === 'hull_part'))
    expect(aim).toBeDefined()
    bt.chooseAction(aim!.id)
    const mechFoe = Object.values(e.battle!.units).find((u) => u.side === 'foe' && u.hull)!
    const plain = Object.values(e.battle!.units).find((u) => u.side === 'foe' && !u.hull)!
    // 還沒選目標：選項先都算適用；選了有機體的目標：四個部位
    const target = (id: string) => aim!.targets.find((t) => 'unit' in t.target && t.target.unit === id)!.target
    bt.flow.value && expect(bt.flow.value.picks.find((p) => p.key === 'hull_part')!.options.map((o) => o.value)).toEqual(['arm', 'leg', 'sensor', 'link'])
    const f = (await import('../../src/lib/battlePicks')).pickFlow
    const withMech = f(aim!, { target: target(mechFoe.id), pick: { hull_part: 'leg' } })
    expect(withMech.picks.find((p) => p.key === 'hull_part')!.options.map((o) => o.label)).toEqual(['武裝臂', '腿', '感測頭', '同步鏈路'])
    expect(withMech.input.pick).toEqual({ hull_part: 'leg' })
    const withPlain = f(aim!, { target: target(plain.id), pick: {} })
    expect(withPlain.picks.find((p) => p.key === 'hull_part')).toBeUndefined()
    // 畫面的流程：選項點一下記下，選目標之後送出
    bt.pickOption(bt.flow.value!.picks.find((p) => p.key === 'hull_part')!, bt.flow.value!.picks.find((p) => p.key === 'hull_part')!.options[1]!)
    expect(bt.flow.value!.input.pick).toEqual({ hull_part: 'leg' })
    const h = clean(await render(pinia, CombatScreen))
    expect(h).toBeTruthy()
  })
})

describe('主砲的預警格', () => {
  it('充能之後兩格有標記（敵方充能也標），開火之後標記消失', async () => {
    const { e, pinia } = start(duel([pilot({}, { sync: 3, weapons: ['mw_cannon'] })], [hullPilot(1)]))
    toPlayer(e)
    const bt = await board(pinia)
    bt.runAction(bt.mech.value!.activate!.action)
    const me = unitOf(e, 'ally')
    const charge = e.battleOptions()!.actions.find((a) => a.id === 'mech.charge')!
    expect(charge.ok).toBe(true)
    // 充能要選相鄰兩格：走 picks 的流程
    bt.chooseAction('mech.charge')
    const cells = bt.flow.value!.picks.find((p) => p.key === 'cells')!
    expect(cells.options.length).toBeGreaterThan(0)
    const opt = cells.options.find((o) => !o.reason)!
    bt.pickOption(cells, opt)
    expect(e.mechOf(me.id)!.charge).not.toBeNull()
    const ch = e.mechOf(me.id)!.charge!
    const model = battleView(e.battle!, e.battleOptions()!, e.battleMode()!, undefined, (id) => e.mechOf(id))
    const marked = model.cells.filter((c) => c.charges.length)
    expect(marked.map((c) => c.slot).sort()).toEqual([...ch.cells].sort())
    expect(marked.every((c) => c.side === ch.side && c.charges[0]!.by === me.id)).toBe(true)
    const h = clean(await render(pinia, CombatScreen))
    expect((h.match(/data-charge/g) ?? []).length).toBe(2)
    expect(strip(h)).toContain('的主砲')
    // 下一個自己的回合：能開火、開火之後標記消失
    for (let i = 0; i < 50; i++) {
      const o = e.battleOptions()!
      if (o.waiting === 'ai') { e.battleNext(); continue }
      if (o.waiting === 'over') break
      if (o.current === me.id && e.battle!.round > ch.round) break
      e.battleAct({ action: END_TURN })
    }
    const fire = e.battleOptions()!.actions.find((a) => a.id === 'mech.fire')
    if (fire?.ok) {
      e.battleAct({ action: 'mech.fire' })
      expect(e.mechOf(me.id)?.charge ?? null).toBeNull()
      const after = battleView(e.battle!, e.battleOptions()!, e.battleMode()!, undefined, (id) => e.mechOf(id))
      expect(after.cells.every((c) => c.charges.length === 0)).toBe(true)
    }
  })
})

describe('紀錄：機體的拍子', () => {
  it('tag hull 用 data.mount／data.end 分辨；有圖示（鍵 mech）；損毀標紅、啟動標亮', async () => {
    expect(hullBeat({ tag: 'hull', data: { mount: true } })).toBe('mount')
    expect(hullBeat({ tag: 'hull', data: { end: 'break' } })).toBe('break')
    expect(hullBeat({ tag: 'hull', data: { end: 'time' } })).toBe('end')
    expect(hullBeat({ tag: 'hull', data: { amount: 3 } })).toBe('hit')
    expect(hullBeat({ tag: 'wound' })).toBeNull()
    expect(COMBAT_ICONS.mech).toBeTruthy()
    expect(COMBAT_ICONS.body).toBeTruthy()
    const { e, pinia } = start(duel([pilot()], [enemyUnit('minion', 1)]))
    toPlayer(e)
    const bt = await board(pinia)
    bt.runAction(bt.mech.value!.activate!.action)
    const l = bt.lines.value.find((x) => x.i === 'mech')
    expect(l).toBeDefined()
    expect(l!.c).toBe('h')
    expect(l!.t).toContain('啟動')
  })
})

describe('內海的構裝體', () => {
  const NET = (o: Rec = {}) => ({ sync: 'standard', sync_max: 'deep', broken: [] as string[], ...o })
  it('條的顏色是感載（track load）；卡片的圖示是構裝體的 body', async () => {
    const gun = netWeapon(30, 4, { id: 'cs_gun', name: '夜巡', class: 'rifle', range: [1, 7] })
    const av = (i: number, o: Rec = {}) => netAvatar(i, 1, { weapons: [gun], pools: { ram: { now: 4, max: 10, regen: 2 } }, ext: { net: NET(), deck: { grade: 2, firewall: 12, slots: [], constructs: [] } }, ...o } as never)
    const setup = { mode: 'net', grade: 1, cover: 'medium', allies: [0, 1].map((i) => raw(av(i))), foes: [raw(laceUnit('minion', 1, { weapons: [gun], ext: { net: NET({ sync_max: 'standard' }), deck: { grade: 2, firewall: 12, slots: [], constructs: [] } } } as never))], field: { trace: 20 }, origin: { escapable: true, place: '測試用的子網' } } as unknown as BattleSetup
    const { e, pinia } = start(setup)
    toPlayer(e)
    // 引擎的 net_body 要甲板與構裝體（M6-construct 的測試自己湊）；這裡直接掛一具感載型的機體到我方單位上
    const me = unitOf(e, 'ally')
    me.hull = { ...testHull(1), id: 'body_x', name: '重型構裝體', track: 'load', owner: 'netcombat', saved: undefined } as never
    const model = battleView(e.battle!, e.battleOptions()!, e.battleMode()!)
    expect(model.cells.find((c) => c.side === 'ally' && c.slot === me.slot)!.unit!.hull!.track).toBe('load')
    const h = clean(await render(pinia, NetCombatScreen, '/netcombat'))
    expect(h).toContain('data-track="load"')
    expect(h.match(/[^<]*data-row="hull"[^>]*/)?.[0]).toMatch(/class="[^"]*\bload\b[^"]*"/)
    expect(h).toContain('var(--load)')
  })
})

describe('構裝店的修復入口', () => {
  it('格子上的 deck.body_repair:shop|self:<id> 認得出來', () => {
    expect(bodyRepairUse('deck.body_repair:shop:cs_big')).toEqual({ how: 'shop', id: 'cs_big' })
    expect(bodyRepairUse('deck.body_repair:self:cs_big')).toEqual({ how: 'self', id: 'cs_big' })
    expect(bodyRepairUse('trade.shop:x')).toBeNull()
  })
})

describe('掃原始碼：元件裡沒有規則', () => {
  const srcs = { ...(import.meta.glob('../../src/components/combat/*.vue', { query: '?raw', import: 'default', eager: true }) as Record<string, string>), ...(import.meta.glob('../../src/lib/mechPanel.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>) }
  it('沒有回灌、回合數、同步夠不夠的算式（一律讀 view）', () => {
    expect(Object.keys(srcs).length).toBeGreaterThan(5)
    for (const [f, src] of Object.entries(srcs)) {
      expect(src, f).not.toMatch(/backlash\w*\s*[*/]/)
      expect(src, f).not.toMatch(/turns\s*[-+]\s*\d|turns\s*[-+]\s*\w+\.round/)
      expect(src, f).not.toMatch(/sync\s*(>=|<)\s*\w*grade/i)
      expect(src, f).not.toMatch(/\.round\s*[-+]\s*1/)
    }
  })
})

describe('示意模式：徒步小隊對女武神', () => {
  it('示意包的遭遇開得了：對面是穿機甲的機師，引擎給的機體樣子畫得出來；開局選項只在示意模式開著時出現', async () => {
    const { DEMO_MECH_ENCOUNTER, DEMO_MECH_FRAME } = await import('../../src/data/demo/mech')
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: DRAFT as never, demo: { on: true, mech: true } })).toEqual([])
    expect(e.encounters().map((x) => x.id)).toContain(DEMO_MECH_ENCOUNTER)
    e.startEncounter(DEMO_MECH_ENCOUNTER)
    const foe = Object.values(e.battle!.units).find((u) => u.side === 'foe')!
    expect((foe.ext.mech_ready as Rec).frame).toBe(DEMO_MECH_FRAME)
    expect(e.mechOf(foe.id)).toMatchObject({ ready: true, frame: { name: '女武神' } })
    const h = clean(await render(pinia, CombatScreen))
    expect(h).toContain('data-unit')
    // 開局選項在示意模式的區塊裡
    const src = (await import('../../src/screens/NewGameScreen.vue?raw')).default as string
    expect(src).toMatch(/<template v-if="demoOn">[\s\S]*data-demo-mech/)
    expect(src).toContain('mech: demoOn.value && demoMech.value')
  })
})
