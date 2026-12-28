// v0.1.8 G13：掮客四個被動的日常加值（人面、人脈、派工網、黑市門路）夥伴會的也算，取隊上最高的一個，不加總（使用者 2026-12-28）。
// 內容一律是正式包：技能、共鳴、店與規則表都是正式的。不變式 5073～5076。
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { Change, GameState } from '../../src'
import { clone } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { TREE_XP } from '../../src/features/abilities'
import { assign, assignBlocks, awayChance, awayRules, awayView, rollOf } from '../../src/features/away'
import { auxChance, settleAux } from '../../src/features/commission'
import { capOf, joinBlock, leave, readRoster, recruitBlock, rosterView } from '../../src/features/roster'
import { planCheckout, quote, sellHere, shopView } from '../../src/features/trade'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 })
const C = (JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: Record<string, Rec[]> }).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never
const STATS = { body: 12, reflex: 12, intellect: 12, resolve: 12, charm: 12, tech: 12 }
const IDS = ['a', 'b', 'c', 'd']
const { game: g } = makeGame({
  seed: 5, features: allFeatures(), content: CONTENT, pc: { attrs: STATS as never } as never,
  actors: IDS.map((id) => makeActor({ id, name: `人${id}`, role: 'companion', attrs: { ...STATS, charm: 20 } as never, skills: { stealth: 3 } } as never)),
})
const k = g.k
const pc = g.state.pc!
const T = { day: 1, hour: 8, minute: 0 }
const [FACE, NET, BLACK] = ['sk_fixer_face', 'sk_fixer_dispatch_net', 'sk_fixer_black_market']

interface Who { tier?: number; learned?: string[] }
/** 名冊上四個人；party 是隊伍（主角以外），mates 是各人的掮客階數（沒寫的是 2 階槍手），mine 是主角裝著的掮客技能與樹階。 */
const crew = (party: string[], mates: Record<string, Who> = {}, mine?: { tier: number; skills: string[] }): GameState => {
  const st = clone(g.state)
  st.party = [pc, ...party]
  st.ext.roster = { members: Object.fromEntries(IDS.map((id) => [id, { since: T, last_called: T, pay: 'fee', reliability: 60 }])), tagalong: [], candidates: [], thinking: [] }
  for (const id of IDS) st.actors[id]!.ext.paths = [mates[id] ? { path: 'fixer', slot: 'main', tier: mates[id]!.tier } : { path: 'gunner', slot: 'main', tier: 2 }]
  if (mine) st.actors[pc]!.ext.abilities = { xp: 0, learned: mine.skills, equipped: mine.skills, spent: { fixer: TREE_XP[mine.tier - 1] } }
  return st
}
const apply = (st: GameState, changes: Change[]): GameState => { k.changes.applyAll(st, changes); return st }
/** 同一份狀態裡，每個人的被動效果各從頭算了幾次。 */
const counts = (st: GameState, f: () => unknown): number[] => {
  const spy = vi.spyOn(k.passives as unknown as Rec, 'compute')
  try {
    f()
    const seen = new Map<string, number>()
    for (const [s, id, depth] of spy.mock.calls as unknown as Array<[GameState, string, number]>) if (s === st && depth === 0) seen.set(id, (seen.get(id) ?? 0) + 1)
    return [...seen.values()]
  } finally { spy.mockRestore() }
}

describe('不變式 5073：名冊容量：多出來的位子看隊上最高的一個，不加總', () => {
  const base = capOf(k, crew([]))
  it('隊上 3 階掮客：人面 3×2 加共鳴 1；5 階再加人脈 2；底數與魅力照主角的；不在隊上的不算', () => {
    expect(capOf(k, crew(['a']))).toBe(base)
    expect(capOf(k, crew(['a'], { a: { tier: 3 } }))).toBe(base + 7)
    expect(capOf(k, crew(['a'], { a: { tier: 5 } }))).toBe(base + 13)
    expect(capOf(k, crew(['b'], { a: { tier: 5 } }))).toBe(base)
  })
  it('好幾個掮客只算最高的一個；主角自己比較高就是主角的', () => {
    expect(capOf(k, crew(['a', 'b'], { a: { tier: 2 }, b: { tier: 3 } }))).toBe(base + 7)
    const mine = { tier: 4, skills: [FACE!] }
    expect(capOf(k, crew([], {}, mine))).toBe(base + 9)
    expect(capOf(k, crew(['a'], { a: { tier: 3 } }, mine))).toBe(base + 9)
    expect(capOf(k, crew(['a'], { a: { tier: 5 } }, mine))).toBe(base + 13)
  })
  it('掮客離隊、離開名冊：容量變小，已經超過的人一個都不少，只是進不了新的人；歸隊就恢復', () => {
    const st = crew(['a'], { a: { tier: 3 } })
    const extra = Array.from({ length: base + 7 - IDS.length }, (_, i) => `x${i}`)
    for (const id of [...extra, 'new']) st.actors[id] = { ...clone(st.actors.d!), id, name: id }
    const members = (st.ext.roster as Rec).members
    for (const id of extra.slice(1)) members[id] = clone(members.a)
    expect([recruitBlock(k, st, 'new'), joinBlock(k, st, 'new')]).toEqual([null, null])
    members[extra[0]!] = clone(members.a)
    const full = base + 7
    expect(recruitBlock(k, st, 'new')).toBe(`名冊滿了（${full}／${full}）：要先騰出位子才能再招募。`)
    const names = Object.keys(readRoster(st).members)

    apply(st, [{ op: 'party', id: 'a', remove: true } as Change])
    expect(rosterView(k, st)).toMatchObject({ cap: base, size: full })
    expect(rosterView(k, st).members.map((m) => m.id).sort()).toEqual([...names].sort())
    expect(recruitBlock(k, st, 'new')).toBe(`名冊滿了（${full}／${base}）：要先騰出位子才能再招募。`)
    apply(st, [{ op: 'party', id: 'a' } as Change])
    expect(rosterView(k, st)).toMatchObject({ cap: full, size: full })

    apply(st, leave(st, 'a').changes)
    expect(Object.keys(readRoster(st).members).sort()).toEqual(names.filter((id) => id !== 'a').sort())
    expect(rosterView(k, st)).toMatchObject({ cap: base, size: full - 1 })
    expect(joinBlock(k, st, 'new')).toContain('名冊滿了')
  })
})

describe('不變式 5074：派工：人面與派工網看隊上合計最高的一個；派出去的人不在隊上，自己的不算；預覽和結算同一份', () => {
  const rules = awayRules(k)
  const chance = (st: GameState, who: string) => {
    const row = awayView(k, st).rows.find((r) => r.who === who)!
    return awayChance(k, st, who, row.jobs[0]!.id, 1)!
  }
  it('隊上 3 階掮客：人面 3、派工網 2；兩個人不加總，也不各拿一半', () => {
    expect(chance(crew(['a']), 'd').face_tier).toBe(0)
    const one = chance(crew(['a'], { a: { tier: 3 } }), 'd')
    expect([one.face_tier, one.pc]).toEqual([3, 2])
    expect(one.bonus).toBe(one.skill_level + one.path + 5)
    const two = chance(crew(['a', 'b'], { a: { tier: 3 }, b: { tier: 2 } }), 'd')
    expect([two.face_tier, two.pc]).toEqual([3, 2])
    // 主角人面 4 階、沒裝派工網：合計 4，輸給夥伴的 3＋2；裝了派工網是 4＋2
    const mine = (skills: string[]) => chance(crew(['a'], { a: { tier: 3 } }, { tier: 4, skills }), 'd')
    expect([mine([FACE!]).face_tier, mine([FACE!]).pc]).toEqual([3, 2])
    expect([mine([FACE!, NET!]).face_tier, mine([FACE!, NET!]).pc]).toEqual([4, 2])
  })
  it('掮客自己被派出去：在隊上派不了，離隊之後就不算他的；隊上還有別的掮客就看別人', () => {
    const job = awayView(k, crew([])).rows.find((r) => r.who === 'a')!.jobs[0]!.id
    expect(assignBlocks(k, crew(['a'], { a: { tier: 3 } }), 'a', job, 1).join('')).toContain('在你的隊伍裡')
    const alone = chance(crew([], { a: { tier: 3 } }), 'a')
    expect([alone.face_tier, alone.pc]).toEqual([0, undefined])
    expect(chance(crew(['b'], { a: { tier: 3 }, b: { tier: 1 } }), 'a').face_tier).toBe(1)
  })
  it('預覽的加值就是結算的加值；結算之前換了隊伍，照結算那一刻隊上的人', () => {
    const st = crew(['a'], { a: { tier: 3 } })
    const row = awayView(k, st).rows.find((r) => r.who === 'd')!
    const job = row.jobs.find((j) => assignBlocks(k, st, 'd', j.id, 1).length === 0)!.id
    const seen = awayChance(k, st, 'd', job, 1)!
    apply(st, assign(k, st, { who: 'd', job, grade: 1 }).changes)
    const entry = (st.ext.away as Rec).out.d
    const done = rollOf(k, st, 1, 'd', entry, rules)
    expect([done.bonus, done.dc, done.face_tier, done.pc]).toEqual([seen.bonus, seen.dc, 3, 2])
    st.party = [pc]
    expect(rollOf(k, st, 1, 'd', entry, rules).bonus).toBe(seen.bonus - 5)
  })
  it('名冊的派工畫面：幾個人、幾件事都只問一次隊上的加值', () => {
    const st = crew(['a', 'b', 'c'], { a: { tier: 3 }, b: { tier: 2 } })
    const spy = vi.spyOn(k.stats, 'stat')
    awayView(k, st)
    const asked = spy.mock.calls.filter((c) => c[2] === 'away_roll').map((c) => c[1])
    spy.mockRestore()
    expect(asked).toEqual([pc, 'a', 'b', 'c'])
  })
})

describe('不變式 5075：輔助面的擲骰看隊上最高的一個；召集的成功率和結算同一份', () => {
  const DEF = { id: 'cm', name: 'x', kind: 'steal_item', main: 'meat', scale: 'small', grade: 1, stages: [{ faces: { meat: { branches: [] }, net: { branches: [] } } }], links: {} }
  const run = { def: DEF, stage: 1, step: 'branch', face: 'meat', setup: { aux: { net: ['d'] } }, links: [], alert: 0, peak: 0, trace: 0, net_peak: 0, route: [] } as never
  const bonus = (st: GameState) => auxChance(k, st, DEF as never, 'net', ['d'])!.bonus
  it('人面 +1、5 階共鳴再 +2；兩個掮客不加總；派去輔助面、不在隊上的掮客不算', () => {
    expect(bonus(crew(['a'])).pc).toBeUndefined()
    expect(bonus(crew(['a'], { a: { tier: 1 } })).pc).toBe(1)
    expect(bonus(crew(['a', 'b'], { a: { tier: 1 }, b: { tier: 5 } })).pc).toBe(3)
    expect(bonus(crew(['a', 'b'], { a: { tier: 2 }, b: { tier: 3 } }, { tier: 1, skills: [FACE!] })).pc).toBe(1)
    expect(bonus(crew(['a'], { d: { tier: 5 } })).pc).toBeUndefined()
  })
  it('結算的骰子帶的就是那個加值', () => {
    const st = crew(['a'], { a: { tier: 5 } })
    const got = settleAux(k, st, run)!.results[0]!
    expect(got.roll.parts.find((p) => p.label === '調度')?.value).toBe(3)
    expect(got.roll.parts.filter((p) => p.source !== 'base').reduce((n, p) => n + p.value, 0)).toBe(bonus(st).total)
  })
})

describe('不變式 5076：黑市門路：在黑市賣東西 +10% 看隊上最高的一個；買與別的店不變；貨架、背包、結帳同一個價錢', () => {
  const black = C.shop_type!.filter((t) => t.black === true).map((t) => t.id)
  const shop = C.shop!.find((s) => black.includes(s.type))!
  const other = C.shop!.find((s) => !black.includes(s.type) && C.shop_type!.find((t) => t.id === s.type)!.buys?.includes('consumable'))!
  const ready = (st: GameState): GameState => {
    st.location = { district: shop.district, block: shop.block, facility: shop.facility } as never
    st.ext.trade = { passes: { [shop.id]: st.time.day } }
    return st
  }
  const item = C.item!.find((it) => it.price > 500 && it.category === 'consumable' && it.legal === 'banned')!.id as string
  const mult = (st: GameState, side: 'buy' | 'sell' = 'sell', at = shop.id) => quote(k, st, at, item, side).steps.find((s) => s.id === 'income')?.mult ?? 1

  it('2 階掮客夥伴：×1.1；兩個也是 ×1.1；不在隊上沒有；1 階沒有', () => {
    expect(mult(ready(crew(['a'])))).toBe(1)
    expect(mult(ready(crew(['a'], { a: { tier: 2 } })))).toBe(1.1)
    expect(mult(ready(crew(['a', 'b'], { a: { tier: 2 }, b: { tier: 4 } })))).toBe(1.1)
    expect(mult(ready(crew(['b'], { a: { tier: 2 } })))).toBe(1)
    expect(mult(ready(crew(['a'], { a: { tier: 1 } })))).toBe(1)
  })
  it('主角也裝著：不加總；主角加上黑市熟客是 25%，比夥伴高', () => {
    const st = ready(crew(['a'], { a: { tier: 2 } }, { tier: 2, skills: [FACE!, BLACK!] }))
    expect(mult(st)).toBe(1.1)
    st.actors[pc]!.perks = [...(st.actors[pc]!.perks ?? []), 'black_market_regular'] as never
    expect(mult(st)).toBe(1.25)
  })
  it('買的價錢與一般的店不變', () => {
    const [no, yes] = [ready(crew(['a'])), ready(crew(['a'], { a: { tier: 2 } }))]
    expect([mult(yes, 'buy'), mult(yes, 'sell', other.id)]).toEqual([1, 1])
    expect(quote(k, yes, shop.id, item, 'buy').price).toBe(quote(k, no, shop.id, item, 'buy').price)
  })
  it('進店的畫面、背包裡「賣給這裡」、結帳都是同一個價錢；進店的畫面每個人的被動效果只算一次', () => {
    const st = ready(crew(['a', 'b', 'c'], { a: { tier: 2 } }))
    apply(st, [{ op: 'item', id: item, qty: 3 } as never])
    const price = quote(k, st, shop.id, item, 'sell').price
    const row = shopView(k, st, shop.id).sell.find((r) => r.item === item)!
    const plan = planCheckout(k, st, shop.id, { buy: [], sell: [{ item, qty: 3 }], pay: 'cash' } as never)
    expect([row.price, sellHere(k, st, item)[0]!.price, plan.sell[0]!.unit]).toEqual([price, price, price])
    expect(plan.sell[0]!.prices).toEqual(row.prices)
    expect(Math.max(...counts(st, () => shopView(k, st, shop.id)))).toBe(1)
  })
  it('黑市收贓的東西都列得出來：違禁品、有授權鎖的那一件；一般的東西照舊不列', () => {
    const st = ready(crew([]))
    const plain = C.item!.find((it) => it.price > 0 && it.legal !== 'banned' && it.category === 'consumable')!.id as string
    const locked = C.item!.find((it) => it.price > 100 && it.category === 'drug' && it.legal === 'permit')!.id as string
    apply(st, [{ op: 'item', id: item, qty: 1 }, { op: 'item', id: plain, qty: 1 }] as never)
    st.inventory.push({ id: locked, qty: 1, data: { uid: 'u_locked', locked: true } } as never)
    const rows = shopView(k, st, shop.id).sell
    expect(rows.map((r) => r.item).sort()).toEqual([item, locked].sort())
    expect(rows.every((r) => r.block === null && r.price > 0)).toBe(true)
    expect([sellHere(k, st, locked, 'u_locked').length, sellHere(k, st, plain).length]).toEqual([1, 0])
  })
})
