// fix-v017 F14（dev/work/fix-v017-waves.md；ITEMS 14.6、CRAFTING 15.3、EQUIPMENT 第 4 節、DOWNTIME 7.4）：機甲從買殘骸到開得動的那條路，讀正式包。
// 不變式 4871～4873：
//   ① 背在身上的機甲站在整備坑放得回去（沒大修的也行，不收錢），放回去主武器格就空出來，原本的主武器回到手上；
//   ② 背著機甲時，角色頁（dressView、藏匿、掃描、別人看到的樣子、重量）、戰鬥、給 AI 的隨身武器用同一份「真的帶著的武器」，都沒有被佔掉的那一把；
//   ③ 另外租的（不是家的）那一處擺了整備架也是自己的車庫；車庫沒了（退租）機甲在剩下的住處帶得出來，不會卡住；
//   ④ 買之前的每一列寫得出每週整備費；沒大修的另有大修價、零件件數與約價；大修缺零件時寫得出哪幾間店有賣；
//   ⑤ 放得下機甲、還沒有用途的房間寫得出擺哪一件、哪裡買。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Change, Game, ReportDraft } from '../../src'
import { BattleRun, clone, performAction, setupBattle } from '../../src'
import { allFeatures } from '../../src/features'
import { concealment, dressView, equip, gearOf, heldOf, scanFinds, styleOf } from '../../src/features/gear'
import { carryLoadOf } from '../../src/features/gear/weight'
import { roomsView } from '../../src/features/home'
import { buyDraft, garageBlock, garageDraft, garageView, mechOf, mechsOf, overhaulDraft, overhaulQuote, readyFor, routeOffers, takeDraft } from '../../src/features/mech'
import { holdFor } from '../../src/shell/ai/people'
import { enemyUnit, makeGame } from '../../src/testkit'
import { raw } from '../helpers/battle'

vi.setConfig({ testTimeout: 120_000 })

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const RIFLE = 'wpn_pump_shotgun_street'
const GARAGE = 'rs_rustbelt_garage'
const HOME = 'rs_hive_tower4'

const baseOf = (id: string, o: Rec = {}): Rec => {
  const r = C.residence!.find((x) => x.id === id)!
  return {
    id, residence: id, district: r.district, block: r.block, facility: r.facility, level: r.level, max_level: r.max_level ?? r.level, home: false, owned: false, rent_weekly: r.rent, deposit: 0, pool: 'cash',
    arrears: 0, locked: false, conceal: r.conceal ?? 0, mods: [], exposed_to: [], construction: null, furniture: [], pending: [], rooms: {}, stash: {}, safe_cash: 0, residents: [], staff: [], visitors: [], asked: {}, ...o,
  }
}
const put = (g: Game, changes: unknown[]): void => {
  g.commit({ kind: 'action', action: 'test.step', location: clone(g.state.location), party: [], timeline: [], changes: changes as Change[], outcome: { result: 'ok', summary: '測試' } } as ReportDraft)
}
const go = (g: Game, block: string, facility: string): void => {
  g.state.location = { ...g.state.location, district: C.block!.find((b) => b.id === block)!.district as string, block, facility }
}
const toYard = (g: Game): void => go(g, 'b_rustbelt_mech_graveyard', 'F4')
const toBase = (g: Game, id: string): void => { const r = C.residence!.find((x) => x.id === id)!; go(g, r.block as string, r.facility as string) }

function formal(): Game {
  const { game } = makeGame({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never,
    pc: { skills: { mechanics: 6, sync: 6, firearms: 2 } } as never,
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 1_000_000, cash: 1_000_000 }, inventory: [{ id: RIFLE, qty: 1, data: { uid: 'gun1' } }] } as never,
  })
  put(game, [{ op: 'meter', kind: 'rep', key: '_', delta: 60 }])
  game.commit(equip(game.k, game.state, 'pc', 'gun1'))
  return game
}
/** 在墳場買一具殘骸 */
function wreck(g: Game): string {
  toYard(g)
  g.commit(buyDraft(g.k, g.state, { route: 'yard', key: '0' }))
  return mechsOf(g.state)[0]!.id
}
const guns = (g: Game): string[] => {
  const setup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }], foes: [raw(enemyUnit('elite', 1))], origin: { escapable: true } }
  return setupBattle(g.k, g.state, setup as never).battle.units.a1!.weapons.map((w) => w.name)
}
const GUN = C.blueprint!.find((b) => b.id === RIFLE)!.name as string

describe('不變式 4871、4872：fix-v017 F14：背著的機甲、主武器與整備坑', () => {
  it('①② 領走：每一處都沒有那把槍；放回整備坑：馬上回到手上，不收錢、不花時間', () => {
    const g = formal()
    const id = wreck(g)
    expect(mechOf(g.state, id)).toMatchObject({ where: 'yard', overhauled: false })
    expect(gearOf(g.state, 'pc').carry.main).toBe('gun1')
    expect(concealment(g.k, g.state, 'pc').shown).toEqual(['gun1'])
    const load = carryLoadOf(g.k, g.state, 'pc')
    const threat = styleOf(g.k, g.state, 'pc').threat
    expect(garageBlock(g.k, g.state, { id, to: 'yard' })).toBe('這具機甲已經在整備坑裡了。')

    g.commit(takeDraft(g.k, g.state, id))
    expect(guns(g)).not.toContain(GUN)
    expect(heldOf(g.k, g.state, 'pc')).toEqual([])
    expect(holdFor(g.k, g.state, 'pc')).not.toContain(GUN)
    expect(concealment(g.k, g.state, 'pc')).toMatchObject({ hidden: [], shown: [] })
    expect(scanFinds(g.k, g.state, 'pc', 3)).toEqual([])
    expect(styleOf(g.k, g.state, 'pc').seen.filter((p) => p.group === 'carry')).toEqual([])
    // 背著的機甲藏不住，頂掉那把槍的一件
    expect(styleOf(g.k, g.state, 'pc').threat).toBe(threat)
    expect(carryLoadOf(g.k, g.state, 'pc')).toBeLessThan(load)
    expect(dressView(g.k, g.state, 'pc')).toMatchObject({ carry: [{ slot: 'main', item: 'gun1' }], taken: [{ slot: 'main', by: id }] })
    expect(dressView(g.k, g.state, 'pc').taken[0]!.name).toMatch(/^摺起來的/)

    // 不在整備坑放不回去
    go(g, 'b_rustbelt_rose_station', 'F4')
    expect(garageBlock(g.k, g.state, { id, to: 'yard' })).toBe('要站在機甲墳場的整備坑才能放回去。')
    toYard(g)
    expect(garageView(g.k, g.state, id)!.moves.find((m) => m.to === 'yard')).toEqual({ to: 'yard', name: '放回整備坑', block: null })
    const money = clone(g.state.money)
    const time = clone(g.state.time)
    g.commit(garageDraft(g.k, g.state, { id, to: 'yard' }))
    expect(mechOf(g.state, id)!.where).toBe('yard')
    expect(g.state.money).toEqual(money)
    expect(g.state.time).toEqual(time)
    expect(guns(g)).toContain(GUN)
    expect(concealment(g.k, g.state, 'pc').shown).toEqual(['gun1'])
    expect(dressView(g.k, g.state, 'pc').taken).toEqual([])
  })

  it('買殘骸 → 停在整備坑大修 → 領走 → 戰鬥裡啟動得了', () => {
    const g = formal()
    const id = wreck(g)
    expect(overhaulQuote(g.k, g.state, id)!.shop.block).toMatch(/^缺/)
    // ④ 缺的零件寫得出在哪買；備好就不寫
    const shops = overhaulQuote(g.k, g.state, id)!.buy_at
    expect(shops.length).toBeGreaterThan(0)
    for (const s of shops) expect(s).toMatch(/.+的.+/)
    put(g, overhaulQuote(g.k, g.state, id)!.shop.parts.map((p) => ({ op: 'item', id: C.part!.find((x) => x.type === p.need.type && x.grade === 3)!.id, qty: 1 })))
    expect(overhaulQuote(g.k, g.state, id)).toMatchObject({ buy_at: [], shop: { block: null } })
    g.commit(overhaulDraft(g.k, g.state, { id }))
    toYard(g)
    g.commit(takeDraft(g.k, g.state, id))
    expect(readyFor(g.k, g.state, 'pc' as never)).not.toBeNull()
    const ab = (g.state.actors.pc!.ext.abilities ?? { xp: 0, learned: [] }) as Rec
    g.state.actors.pc!.ext.abilities = { ...ab, learned: [...(ab.learned ?? []), 'sk_pilot_formation'] }
    const setup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }], foes: [raw(enemyUnit('elite', 1))], origin: { escapable: true } }
    const battle = clone(setupBattle(g.k, g.state, setup as never).battle)
    const u = battle.units.a1!
    u.ap.now = 6
    performAction(new BattleRun(g.k, g.state, battle), u, g.k.battle.getAction('mech.activate')!, null, { action: 'mech.activate' })
    expect(u.hull).toBeTruthy()
  })

  it('④ 三具殘骸都寫大修價、零件件數與約價、每週整備費；標售的只有整備費', () => {
    const g = formal()
    toYard(g)
    const o = routeOffers(g.k, g.state).yard.offers
    expect(o).toHaveLength(3)
    for (const x of o) {
      expect(x.upkeep, x.name).toBeGreaterThan(0)
      expect(x.overhaul, x.name).toBeGreaterThan(0)
      expect(x.parts!.count, x.name).toBeGreaterThanOrEqual(4)
      expect(x.parts!.price, x.name).toBeGreaterThan(0)
    }
    put(g, [{ op: 'time', minutes: 1440 }])
    const r = routeOffers(g.k, g.state).retire.offers
    expect(r.length).toBeGreaterThan(0)
    for (const x of r) { expect(x.upkeep).toBeGreaterThan(0); expect(x.parts).toBeUndefined() }
  })
})

describe('不變式 4873：fix-v017 F14：租來的車庫', () => {
  const RACK = { uid: 'r1', item: 'fu_mechrack', sheet: C.special_map!.find((m) => m.id === 'map_home_rs_rustbelt_garage_l2')!.sheets[0].id as string, x: 1, y: 1, rot: 0 }
  const rent = (g: Game, garage: Rec): void => { g.state.ext.home = { ...(g.state.ext.home as Rec), main: HOME, bases: { [HOME]: baseOf(HOME, { home: true }), [GARAGE]: baseOf(GARAGE, garage) } } }

  it('⑤③ 沒擺整備架：寫擺哪一件、哪裡買；擺了：不是家也放得進去；退租後在家帶得出來', () => {
    const g = formal()
    const id = wreck(g)
    g.commit(takeDraft(g.k, g.state, id))
    rent(g, {})
    toBase(g, GARAGE)
    const tip = roomsView(g.k, g.state, GARAGE).find((r) => r.garage_tip)!
    expect(tip).toMatchObject({ use: null, garage_tip: { use: '車庫', item: '整備架' } })
    expect(tip.garage_tip!.shops).toEqual(expect.arrayContaining([expect.stringMatching(/薔薇驛的交易棚$/)]))
    // 沒有放得下機甲的房間就不寫
    expect(roomsView(g.k, g.state, HOME).every((r) => r.garage_tip === undefined)).toBe(true)
    expect(garageBlock(g.k, g.state, { id, to: 'garage' })).toMatch(/^要有自己的車庫：.*薔薇驛的車庫.*整備架.*買得到。$/)

    rent(g, { furniture: [RACK] })
    expect(roomsView(g.k, g.state, GARAGE).some((r) => r.garage_tip)).toBe(false)
    expect(garageBlock(g.k, g.state, { id, to: 'garage' })).toBeNull()
    g.commit(garageDraft(g.k, g.state, { id, to: 'garage' }))
    toBase(g, HOME)
    expect(garageBlock(g.k, g.state, { id, to: 'carried' })).toBe('要先回到有車庫的住處。')
    // 退租：車庫沒了，站在剩下的住處拿得到；人在外面拿不到，寫去哪
    delete ((g.state.ext.home as Rec).bases as Rec)[GARAGE]
    expect(garageBlock(g.k, g.state, { id, to: 'carried' })).toBeNull()
    toYard(g)
    expect(garageBlock(g.k, g.state, { id, to: 'carried' })).toMatch(/回到任何一處自己的住處/)
    // 一處住處都沒有：在哪裡都拿得到
    g.state.ext.home = { ...(g.state.ext.home as Rec), main: null, bases: {} }
    expect(garageBlock(g.k, g.state, { id, to: 'carried' })).toBeNull()
  })

  it('條件 home_use 的 base：不寫還是只看家，any 才看每一處', () => {
    const g = formal()
    rent(g, { furniture: [RACK] })
    const ask = (base?: string): boolean => g.k.conditions.test({ kind: 'home_use', use: 'garage', ...(base ? { base } : {}) }, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })
    expect([ask(), ask('main'), ask(GARAGE), ask('any')]).toEqual([false, false, true, true])
    rent(g, {})
    expect(ask('any')).toBe(false)
    expect(g.k.conditions.explain({ kind: 'home_use', use: 'garage', base: 'any' }, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toContain('任何一處')
  })
})
