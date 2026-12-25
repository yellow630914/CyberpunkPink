// fix-v015 Q8（dev/work/fix-v015.md；使用者 2026-12-24）：機甲開賣之後的兩件。讀正式包（engine/packs/base/pack.json）。
// 不變式（待編號）：
//   ① 墳場買的殘骸掛著那副骨架原本的武器（stock，不超過武器掛點數），板槽與輔助槽是空的；其餘照舊（損毀、沒大修、殘響、沒有壞掉的武器，大修費不變）；
//      退役標售與黑市拍賣的不帶武器；買之前的清單（routeOffers 的 weapons）寫的就是買到的；
//   ② 拆下來的機甲武器沒有店收：買殘骸拆賣賺不到錢；
//   ③ 買機甲能選的機師：主角不受限，隊友要有機師路數（和同步、編隊同一個判斷 pilotTier）；引擎的 buyBlock 也擋；
//   ④ 任務寫好的機師（mech_grant）不看路數；已經綁在沒有路數的人身上的機甲照舊讀得進來、領得走、修得了。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Change, Game, ReportDraft } from '../../src'
import { clone, effectCtx } from '../../src'
import { allFeatures } from '../../src/features'
import {
  bidBlock, buyBlock, buyDraft, garageView, mechOf, mechsOf, mountedWeapons, overhaulQuote, ownView, pilotTier, rebootBlock, refitDraft, reframeDraft, reframeQuote, routeOffers, takeBlock, takeDraft, unitProblems,
} from '../../src/features/mech'
import { itemOf } from '../../src/features/trade/model'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 180_000 })

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const FRAME = (id: string): Rec => C.mech_frame!.find((f) => f.id === id)!
const YARD_POOL = C.mech_rule![0]!.routes.yard.pool as string[]
const NAME = (id: string): string => C.mech_weapon!.find((w) => w.id === id)!.name as string

const put = (g: Game, changes: unknown[]): void => {
  g.commit({ kind: 'action', action: 'test.step', location: clone(g.state.location), party: [], timeline: [], changes: changes as Change[], outcome: { result: 'ok', summary: '測試' } } as ReportDraft)
}
const effect = (g: Game, e: Rec): void => {
  const r = g.k.effects.resolve([e as never], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  put(g, r.changes)
}
function formal(o: { day?: number; seed?: number; yard?: string[] } = {}): Game {
  const base = o.yard ? { ...C, mech_rule: C.mech_rule!.map((r) => ({ ...r, routes: { ...r.routes, yard: { ...r.routes.yard, pool: o.yard } } })) } : C
  const { game } = makeGame({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: base }] as never, seed: o.seed ?? 1,
    pc: { skills: { mechanics: 6, sync: 6, negotiate: 6 } } as never, patch: { time: { day: o.day ?? 3, hour: 10, minute: 0 }, money: { cred: 100_000, cash: 100_000 } } as never,
  })
  put(game, [{ op: 'meter', kind: 'rep', key: '_', delta: 90 }, { op: 'location', to: { district: 'rustbelt', block: 'b_rustbelt_mech_graveyard', facility: 'F4' } }])
  return game
}
const join = (g: Game, id: string): void => { effect(g, { kind: 'meet', npc: id }); effect(g, { kind: 'roster_add', who: id, direct: true }); put(g, [{ op: 'party', id, joined: true }]) }
const only = (g: Game) => mechsOf(g.state)[0]!
const buy = (g: Game, route: 'yard' | 'retire' | 'auction', key: string, pilot?: string) => g.commit(buyDraft(g.k, g.state, { route, key, ...(pilot ? { pilot } : {}) }))

describe('fix-v015 Q8：買來的機甲帶不帶武器', () => {
  for (const id of YARD_POOL) {
    it(`① 殘骸 ${id}：掛著原本的武器，其餘照舊；清單寫的就是買到的`, () => {
      const g = formal({ yard: [id] })
      const f = FRAME(id)
      const o = routeOffers(g.k, g.state).yard.offers[0]!
      expect(o.weapons).toEqual(f.stock.map((w: string) => ({ id: w, name: NAME(w) })))
      const cred = g.state.money.cred
      const text = buy(g, 'yard', o.key).flatMap((r) => (r.narration as { results?: string[] } | undefined)?.results ?? []).join('')
      expect(cred - g.state.money.cred).toBe(Math.round(f.frame_price * 0.5))
      for (const w of f.stock) expect(text).toContain(NAME(w))
      expect(text).not.toMatch(/m[wf]_/)
      const m = only(g)
      const pad = [...f.stock, null, null].slice(0, f.hardpoints[0])
      expect(m.mounts).toEqual({ weapons: pad, plates: Array(f.hardpoints[1]).fill(null), aux: Array(f.hardpoints[2]).fill(null) })
      expect(m).toMatchObject({ overhauled: false, echo: true, state: 'wrecked', durability_now: 0, broken: [], where: 'yard' })
      expect(unitProblems(m)).toEqual([])
      expect(garageView(g.k, g.state, m.id)!.slots.weapons.map((s) => s.name)).toEqual(pad.map((w: string | null) => (w ? NAME(w) : null)))
      // 帶進戰鬥的就是這幾件；武器沒有壞，大修只收修理費
      expect(mountedWeapons(m)).toEqual(pad.filter((w: string | null) => w))
      expect(overhaulQuote(g.k, g.state, m.id)!.shop.weapons).toBe(0)
    })
  }

  it('① 武器比掛點多的骨架只帶放得下的', () => {
    const g = formal({ yard: ['mf_paladin_3'] })
    const o = routeOffers(g.k, g.state).yard.offers[0]!
    expect(FRAME('mf_paladin_3')).toMatchObject({ hardpoints: [1, 3, 1], stock: ['mw_plasma_greatsword', 'mw_shotgun_cannon'] })
    expect(o.weapons.map((w) => w.id)).toEqual(['mw_plasma_greatsword'])
    buy(g, 'yard', o.key)
    expect(only(g).mounts.weapons).toEqual(['mw_plasma_greatsword'])
  })

  it('① 退役標售與黑市拍賣的不帶武器，清單也寫不帶', () => {
    const g = formal({ day: 4 })
    put(g, [{ op: 'meter', kind: 'affinity', key: 'npc_lubo', delta: 40 }])
    const r = routeOffers(g.k, g.state).retire.offers
    expect(r.map((o) => o.weapons)).toEqual([[], [], []])
    const text = buy(g, 'retire', r[0]!.key).flatMap((x) => (x.narration as { results?: string[] } | undefined)?.results ?? []).join('')
    expect(text).toContain('沒有武器')
    expect(only(g)).toMatchObject({ overhauled: true, registered: true, mounts: { weapons: [null, null] } })
    const b = formal()
    effect(b, { kind: 'mech_auction', frame: 'mf_itasha_armor_2', grade: 2 })
    const o = routeOffers(b.k, b.state).auction.offers[0]!
    expect(o.weapons).toEqual([])
    expect(buy(b, 'auction', o.key).flatMap((x) => (x.narration as { results?: string[] } | undefined)?.results ?? []).join('')).toContain('沒有武器')
    expect(only(b).mounts.weapons).toEqual([null])
  })

  it('② 拆下來進背包，可是沒有店收；換骨架賣回的也不比買的多', () => {
    for (const w of C.mech_weapon!) expect(itemOf(formalK, w.id, undefined, 'sell'), w.id).toBeUndefined()
    for (const id of YARD_POOL) {
      const g = formal({ yard: [id], seed: 3 })
      const o = routeOffers(g.k, g.state).yard.offers[0]!
      const start = g.state.money.cred
      buy(g, 'yard', o.key)
      const m = only(g).id
      g.commit(refitDraft(g.k, g.state, { id: m, slot: 'weapons', index: 0, item: null }))
      expect(g.state.inventory.find((s) => s.id === FRAME(id).stock[0])?.qty).toBe(1)
      // 換到最便宜的那一副：骨架賣回一半，錢不會比買之前多
      const to = id === 'mf_salvager_1' ? 'mf_itasha_armor_1' : 'mf_salvager_1'
      expect(reframeQuote(g.k, g.state, { id: m, frame: to })!.block).toBeNull()
      g.commit(reframeDraft(g.k, g.state, { id: m, frame: to }))
      expect(g.state.money.cred).toBeLessThan(start)
    }
  })
})
const formalK = formal().k

describe('fix-v015 Q8：誰能當機師', () => {
  it('③ 沒有機師路數的隊友不在名單裡，引擎也擋；主角沒有路數照樣可以', () => {
    const g = formal()
    for (const id of ['npc_cheng', 'npc_jo', 'npc_arashi']) join(g, id)
    expect(['pc', 'npc_cheng', 'npc_jo', 'npc_arashi'].map((id) => pilotTier(g.k, g.state, id))).toEqual([0, 0, 1, 5])
    const r = routeOffers(g.k, g.state)
    // 喬有路數但在 routes.exclude（只開自己的）
    expect(r.pilots.map((p) => p.id)).toEqual(['pc', 'npc_arashi'])
    const key = r.yard.offers[0]!.key
    expect(buyBlock(g.k, g.state, { route: 'yard', key })).toBeNull()
    expect(buyBlock(g.k, g.state, { route: 'yard', key, pilot: 'npc_arashi' })).toBeNull()
    expect(buyBlock(g.k, g.state, { route: 'yard', key, pilot: 'npc_cheng' })).toBe(`${g.state.actors.npc_cheng!.name}沒有機師路數，開不了機甲。`)
    expect(() => buyDraft(g.k, g.state, { route: 'yard', key, pilot: 'npc_cheng' })).toThrow(/沒有機師路數/)
    expect(buyBlock(g.k, g.state, { route: 'yard', key, pilot: 'npc_jo' })).toMatch(/只開自己的機甲/)
  })

  it('③ 主角有機甲、隊友都沒有路數：三條路線整條不開，拍賣也不能喊價', () => {
    const g = formal()
    join(g, 'npc_cheng')
    effect(g, { kind: 'mech_auction', frame: 'mf_itasha_armor_2', grade: 2 })
    effect(g, { kind: 'mech_grant', frame: 'mf_salvager_1', pilot: '$pc' })
    const r = routeOffers(g.k, g.state)
    expect(r.pilots).toEqual([])
    expect(r.yard.block).toBe('你已經有機甲了，隊上也沒有別的機師可以接。')
    expect(bidBlock(g.k, g.state, { key: r.auction.offers[0]!.key })).toBe('你已經有機甲了，隊上也沒有別的機師可以接。')
  })

  it('④ 任務寫好的機師照樣拿到；綁在沒有路數的人身上的舊機甲領得走、看得到', () => {
    const g = formal()
    join(g, 'npc_cheng')
    effect(g, { kind: 'mech_grant', frame: 'mf_mustang_2', pilot: 'npc_cheng' })
    // 這一版之前買的：殘骸綁在沒有路數的人身上，掛點是空的
    put(g, [{ op: 'mech.put', seq: 2, unit: { id: 'm2', frame: 'mf_salvager_1', grade: 1, core: 'core_2', pilot: 'pc', where: 'yard', overhauled: false, echo: true, durability_now: 0, state: 'wrecked', mounts: { weapons: [null, null], plates: [null, null], aux: [] }, broken: [], upkeep_owed: 0, since: 0 } }])
    const back = JSON.parse(JSON.stringify(g.state)) as typeof g.state
    expect(mechsOf(back).map((m) => [m.id, m.pilot])).toEqual([['m1', 'npc_cheng'], ['m2', 'pc']])
    expect(mechOf(back, 'm2')!.mounts.weapons).toEqual([null, null])
    expect(ownView(g.k, back).map((v) => v.pilot.id)).toEqual(['npc_cheng', 'pc'])
    expect(takeBlock(g.k, g.state, 'm1')).toBeNull()
    g.commit(takeDraft(g.k, g.state, 'm1'))
    expect(mechOf(g.state, 'm1')!.where).toBe('carried')
    expect(overhaulQuote(g.k, g.state, 'm2')!.shop.points).toBeGreaterThan(0)
    expect(rebootBlock(g.k, g.state, { id: 'm2' })).toBeNull()
  })
})
