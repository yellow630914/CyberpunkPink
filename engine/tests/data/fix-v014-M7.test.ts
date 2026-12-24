// fix-v014 M7（dev/work/fix-v014.md；CRAFTING 15.3、ITEMS 14.2「備援路線的清單」、14.6、DATA 7.6、12）：正式包有整備坑與修車廠，機甲領得走、修得了。
// 讀正式包（engine/packs/base/pack.json），重建之後才會過（tools/import/facility.py 的 mech_service）。
// 不變式（待編號）：
//   ① 正式包至少有一處走得到的設施是整備坑（mech_service: yard）、一處是修車廠（shop）；每一個 gas_garage 都是修車廠；
//   ② 每一種取得機甲的來源（任務的 mech_grant、墳場殘骸、退役標售、黑市拍賣、以機代酬）停在 yard 的那一具，走到機甲墳場就領得走；
//   ③ 沒有整備坑的舊正式包存的檔，不改存檔、讀進來走到墳場就領得走；
//   ④ 正式包沒有開墳場與標售的賣場（清單是空的）：整備坑站得進去，但沒有貨。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Change, GameState, ReportDraft, SheetDef } from '../../src'
import { clone, effectCtx, gridHere, gridView } from '../../src'
import { allFeatures } from '../../src/features'
import { chooseOption, eventView } from '../../src/features/director'
import {
  answerPay, buyBlock, buyDraft, mechOf, mechsOf, overhaulDraft, overhaulQuote, readyFor, rebootBlock, rebootDraft, refitBlock, refitDraft, repairBlock, repairDraft,
  repairQuote, routeOffers, servicesHere, stowBlock, stowDraft, takeBlock, takeDraft, unstowDraft,
} from '../../src/features/mech'
import { arrive } from '../../src/features/world'
import { fightOut, makeGame } from '../../src/testkit'
import type { Game } from '../../src'

vi.setConfig({ testTimeout: 180_000 })

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const YARD = 'b_rustbelt_mech_graveyard'
const block = (id: string): Rec => C.block!.find((b) => b.id === id)!
/** 重建之前的正式包：沒有任何一種設施寫 mech_service，墳場的 F4 是地標 */
const OLD: Record<string, Rec[]> = {
  ...C,
  facility_type: C.facility_type!.filter((t) => t.id !== 'mech_yard').map(({ mech_service: _, ...t }) => t),
  block: C.block!.map((b) => (b.id === YARD ? { ...b, facilities: { ...b.facilities, F4: { type: 'landmark', name: '拾荒者營地' } } } : b)),
}
/** 借一份備援路線的清單跑（正式包的四份清單與以機代酬都是空的；候選在 ITEMS 14.2） */
const withRoutes = (): Record<string, Rec[]> => {
  const rule = structuredClone((RULES_PACK.content as Record<string, Rec[]>).mech_rule![0]!)
  rule.routes.yard = { ...rule.routes.yard, pool: ['mf_mustang_2', 'mf_mustang_3', 'mf_m_40_wartime_type_2', 'mf_salvager_3', 'mf_jury_mech_3'] }
  rule.routes.retire = { ...rule.routes.retire, pool: ['mf_mustang_2', 'mf_mustang_3', 'mf_m_40_wartime_type_2'], guarantors: ['npc_lubo', 'npc_lian'] }
  rule.routes.pay = { ...rule.routes.pay, by: { starbelle: 'mf_mustang_3' }, chance: 1 }
  return { ...C, mech_rule: [rule] }
}

function formal(content: Record<string, Rec[]> = C, time: Rec = { day: 3, hour: 10, minute: 0 }): Game {
  const { game } = makeGame({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content }] as never,
    pc: { skills: { mechanics: 6, sync: 6, negotiate: 6 } } as never,
    patch: { time, money: { cred: 1_000_000, cash: 1_000_000 } } as never,
  })
  put(game, [{ op: 'meter', kind: 'rep', key: '_', delta: 60 }])
  return game
}
const put = (g: Game, changes: unknown[]): void => {
  g.commit({ kind: 'action', action: 'test.step', location: clone(g.state.location), party: [], timeline: [], changes: changes as Change[], outcome: { result: 'ok', summary: '測試' } } as ReportDraft)
}
const effect = (g: Game, e: Rec): void => {
  const r = g.k.effects.resolve([e as never], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  put(g, r.changes)
}
async function settle(g: Game): Promise<void> {
  for (let i = 0; i < 40; i++) {
    if (g.battle) { await fightOut(g); continue }
    const o = eventView(g.k, g.state)?.options.filter((x) => !x.locked).at(-1)
    if (!o) return
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}
/** 從一塊街區的出口走上某個設施（真的在格子上走；店會走進去） */
async function walkTo(g: Game, blockId: string, exit: string, marker: string): Promise<void> {
  g.commit(arrive(g.k, g.state, blockId, exit))
  await settle(g)
  const sheet = C.special_map!.find((m) => m.id === block(blockId).map)!.sheets[0] as SheetDef
  const at = sheet.cells!.find((c) => c.id === marker)!.at as [number, number]
  for (let i = 0; i < 60 && !(g.state.location.block === blockId && g.state.location.facility === marker); i++) {
    // 路上的事件把人帶到別的地方：再到一次
    if (g.state.location.block !== blockId) g.commit(arrive(g.k, g.state, blockId, exit))
    const r = g.gridMove(at)
    expect(r.reason ?? r.status).toBe('applied')
    await settle(g)
  }
  expect(g.state.location, `${blockId}/${marker}`).toMatchObject({ block: blockId, facility: marker })
}
const toYard = (g: Game) => walkTo(g, YARD, 'E1', 'F4')
const uses = (g: Game): Rec[] => (gridView(g.k, g.state)?.here.uses ?? []) as unknown as Rec[]
/** 只問：站在某一塊的某個設施 */
const at = (g: Game, b: string, facility: string): GameState => ({ ...g.state, location: { ...g.state.location, district: block(b).district, block: b, facility } } as GameState)
const only = (g: Game) => mechsOf(g.state)[0]!

/** 走到墳場把停在整備坑的那一具領走 */
async function takeIt(g: Game): Promise<void> {
  const id = only(g).id
  expect(only(g).where).toBe('yard')
  expect(takeBlock(g.k, g.state, id)).toMatch(/整備坑/)
  await toYard(g)
  expect(uses(g).find((u) => u.id === `mech.take:${id}`)).toMatchObject({ block: null })
  g.commit(takeDraft(g.k, g.state, id))
  expect(mechOf(g.state, id)!.where).toBe('carried')
}

describe('fix-v014 M7：正式包的整備坑與修車廠', () => {
  it('① 種類寫了 mech_service 的只有兩種；墳場的拾荒者營地是整備坑；每一間加油站與修車廠都是修車廠', () => {
    expect(Object.fromEntries(C.facility_type!.filter((t) => t.mech_service !== undefined).map((t) => [t.id, t.mech_service]))).toEqual({ gas_garage: 'shop', mech_yard: 'yard' })
    expect(block(YARD).facilities.F4).toEqual({ type: 'mech_yard', name: '拾荒者營地（整備坑）' })
    const g = formal()
    const found: string[] = []
    for (const b of C.block!) for (const [f, v] of Object.entries((b.facilities ?? {}) as Record<string, Rec>)) {
      const here = servicesHere(g.k, at(g, b.id, f)).map((s) => s.service)
      if (here.length) found.push(`${b.id}/${f}=${here.join()}`)
      expect(here, `${b.id}/${f}`).toEqual(v.type === 'gas_garage' ? ['shop'] : v.type === 'mech_yard' ? ['yard'] : [])
    }
    expect(found.sort()).toEqual([
      'b_rustbelt_east_gate/F3=shop', `${YARD}/F4=yard`, 'b_rustbelt_rose_station/F2=shop', 'b_rustbelt_rose_station/F3=shop', 'br_ring_road/F1=shop',
    ])
  })

  it('④ 正式包沒有開賣場：站在整備坑、標售日都沒有貨', async () => {
    const g = formal(C, { day: 4, hour: 10, minute: 0 })
    expect(routeOffers(g.k, at(g, YARD, 'F4')).yard.offers).toEqual([])
    expect(routeOffers(g.k, g.state).retire.offers).toEqual([])
  })
})

describe('fix-v014 M7：整條路走得通', () => {
  it('買殘骸 → 重啟 → 大修 → 領走 → 背著、放上車、卸下 → 修車廠修理與換裝（清單是借的）', async () => {
    const g = formal(withRoutes())
    expect(routeOffers(g.k, g.state).yard.block).toMatch(/整備坑/)
    await toYard(g)
    const yard = routeOffers(g.k, g.state).yard
    expect(yard.block).toBeNull()
    expect(yard.offers).toHaveLength(3)
    // 挑掛點多的那一具，後面才換得了武器
    const o = yard.offers[0]!
    const frame = C.mech_frame!.find((f) => f.id === o.frame)!
    expect(o.price).toBe(Math.round(frame.frame_price * 0.5))
    expect(buyBlock(g.k, g.state, { route: 'yard', key: o.key })).toBeNull()
    g.commit(buyDraft(g.k, g.state, { route: 'yard', key: o.key }))
    const id = only(g).id
    expect(only(g)).toMatchObject({ where: 'yard', echo: true, overhauled: false, state: 'wrecked' })
    // 重啟：失敗要隔天再試
    for (let i = 0; i < 30 && only(g).echo; i++) {
      const why = rebootBlock(g.k, g.state, { id })
      if (why === null) g.commit(rebootDraft(g.k, g.state, { id }))
      if (only(g).echo) { put(g, [{ op: 'time', minutes: 1440 }]); await settle(g) }
    }
    expect(only(g).echo ?? false).toBe(false)
    // 大修：備好零件，在整備坑送修
    await toYard(g)
    const parts = (type: string, qty: number) => ({ op: 'item', id: C.part!.find((p) => p.type === type && p.grade === 3)!.id, qty })
    put(g, [parts('plate', 9), parts('actuator', 1), parts('power', 1), parts('neuron', 1)])
    expect(overhaulQuote(g.k, g.state, id)!.shop).toMatchObject({ service: 'yard', block: null })
    g.commit(overhaulDraft(g.k, g.state, { id }))
    await settle(g)
    expect(only(g)).toMatchObject({ overhauled: true, state: 'intact' })
    await takeIt2(g, id)
    expect(readyFor(g.k, g.state, 'pc' as never)).not.toBeNull()
    // 放上車、卸下
    expect(stowBlock(g.k, g.state, id)).toBe('沒有載具可以放。')
    effect(g, { kind: 'vehicle_grant', id: 'vh_mule_2' })
    expect(stowBlock(g.k, g.state, id)).toBeNull()
    g.commit(stowDraft(g.k, g.state, id))
    expect(only(g).where).toBe('vehicle')
    g.commit(unstowDraft(g.k, g.state, id))
    expect(only(g).where).toBe('carried')
    // 打壞一點，走進薔薇驛的修車廠修
    put(g, [{ op: 'mech.patch', id, patch: { durability_now: only(g).durability_now - 5, state: 'damaged' } }])
    expect(repairBlock(g.k, g.state, { id, service: 'shop' })).toBe('要到修車廠或整備坑。')
    await walkTo(g, 'b_rustbelt_rose_station', 'E1', 'F3')
    expect(servicesHere(g.k, g.state)).toEqual([{ service: 'shop', name: '加油站與修車廠' }])
    expect(repairQuote(g.k, g.state, id)!.shop).toMatchObject({ service: 'shop', points: 5, block: null })
    g.commit(repairDraft(g.k, g.state, { id }))
    expect(only(g).state).toBe('intact')
    await settle(g)
    await walkTo(g, 'b_rustbelt_rose_station', 'E1', 'F3')
    const plate = C.part!.find((p) => p.type === 'plate' && p.grade === 1)!.id as string
    put(g, [{ op: 'item', id: plate, qty: 1 }])
    const plug = { id, slot: 'plates' as const, index: 0, item: plate }
    expect(refitBlock(g.k, g.state, plug)).toBeNull()
    g.commit(refitDraft(g.k, g.state, plug))
    expect(only(g).mounts.plates[0]).not.toBeNull()
  })

  it('② 任務給主角的每一種（mech_grant）', async () => {
    const seen = new Set<string>()
    const walk = (o: unknown): void => {
      if (Array.isArray(o)) o.forEach(walk)
      else if (o && typeof o === 'object') { const r = o as Rec; if (r.kind === 'mech_grant' && r.pilot === '$pc') seen.add(JSON.stringify(r)); else Object.values(r).forEach(walk) }
    }
    walk(C.quest)
    expect(seen.size).toBeGreaterThanOrEqual(3)
    for (const raw of seen) { const g = formal(); effect(g, JSON.parse(raw)); await takeIt(g) }
  })

  it('② 退役標售：每季第一個週五、中間人擔保', async () => {
    const g = formal(withRoutes(), { day: 4, hour: 10, minute: 0 })
    expect(routeOffers(g.k, g.state).retire.offers.map((o) => o.frame)).toEqual(['mf_mustang_2', 'mf_mustang_3', 'mf_m_40_wartime_type_2'])
    expect(buyBlock(g.k, g.state, { route: 'retire', key: 'mf_mustang_2' })).toMatch(/擔保/)
    put(g, [{ op: 'meter', kind: 'affinity', key: 'npc_lubo', delta: 40 }])
    expect(buyBlock(g.k, g.state, { route: 'retire', key: 'mf_mustang_2' })).toBeNull()
    g.commit(buyDraft(g.k, g.state, { route: 'retire', key: 'mf_mustang_2' }))
    expect(only(g)).toMatchObject({ registered: true, overhauled: true })
    await takeIt(g)
  })

  it('② 黑市拍賣（事件的 mech_auction）', async () => {
    const g = formal()
    effect(g, { kind: 'mech_auction', frame: 'mf_itasha_armor_2', grade: 2 })
    g.commit(buyDraft(g.k, g.state, { route: 'auction', key: routeOffers(g.k, g.state).auction.offers[0]!.key }))
    await takeIt(g)
  })

  it('② 以機代酬（正式包的清單是空的，借一份清單跑）', async () => {
    const ask = (g: Game) => answerPay(g.k, { state: g.state, phase: 'offer', fixer: 'fx', seed: 's', commission: { id: 'c', grade: 4, employer: 'starbelle', reward: 1_000_000 } })
    expect(ask(formal())).toBeUndefined()
    const g = formal(withRoutes())
    const a = ask(g)!
    effect(g, { ...a.effects[0]!, pilot: 'pc' })
    await takeIt(g)
  })
})

describe('fix-v014 M7：舊存檔', () => {
  it('③ 舊的正式包：走到墳場也領不走、修車廠修不了；同一份存檔讀進現在的正式包，走到墳場就領得走', async () => {
    const old = formal(OLD)
    effect(old, { kind: 'mech_grant', frame: 'mf_mustang_3', pilot: '$pc' })
    const id = only(old).id
    await toYard(old)
    expect(uses(old).filter((u) => String(u.id).startsWith('mech.take'))).toEqual([])
    expect(takeBlock(old.k, old.state, id)).toBe('要站在機甲墳場的整備坑才能領走。')
    for (const b of OLD.block!) for (const f of Object.keys(b.facilities ?? {})) expect(servicesHere(old.k, at(old, b.id, f)), `${b.id}/${f}`).toEqual([])
    const raw = old.save()

    // 站在墳場存的：讀進來原地就領得走
    const here = formal()
    expect(here.load(raw)).toBeNull()
    expect(mechOf(here.state, id)).toEqual(mechOf(old.state, id))
    expect(gridHere(here.k, here.state)!.at).toMatchObject({ x: 7, y: 1 })
    expect(takeBlock(here.k, here.state, id)).toBeNull()

    // 在別的地方存的：走過去領
    old.commit(arrive(old.k, old.state, 'b_rustbelt_rose_station', 'E1'))
    await settle(old)
    const g = formal()
    expect(g.load(old.save())).toBeNull()
    await takeIt(g)
  })
})

/** 人已經站在整備坑上：直接領 */
async function takeIt2(g: Game, id: string): Promise<void> {
  if (takeBlock(g.k, g.state, id) !== null) await toYard(g)
  g.commit(takeDraft(g.k, g.state, id))
  expect(mechOf(g.state, id)!.where).toBe('carried')
}
