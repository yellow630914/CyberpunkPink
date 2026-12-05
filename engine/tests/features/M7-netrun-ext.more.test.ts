// M7-netrun-ext 第一、二節的補充測試（功能自己的；驗收測試在 M7-netrun-ext.test.ts）：
//   帶潛：借的槽的資料格式、RAM 與防火牆照帶的人、離隊不算借出去、換人、規則表 carry_slots、改槽的擋下；
//   戰鬥外快駭：隊上主控最高的人擲、同分取前面的、錯的 how 與不在地圖上的原因。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature } from '../../src'
import { characterFeature } from '../../src/features/character'
import { deckFeature, deckOf, installBlock, lendBlock, lendDraft } from '../../src/features/deck'
import { deckExtOf } from '../../src/features/deck'
import { exploreFeature, loopBlock, masterOf, unlock } from '../../src/features/explore'
import { TEST_COMBAT, TEST_NET_COMBAT, makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>

const deck = (o: Rec = {}) => ({ id: 'dk_ii', name: '二號甲板', desc: '甲板。', grade: 2, slots: 4, firewall: 12, legal: 'free', ram: { max: 3, regen: 1 }, ...o })
const guard = (id: string, g: number) => ({ id, class: 'defense', name: id, grade: 1, legal: 'free', guard: g })
const PACK: ContentPack = {
  id: 'm7_carry_more',
  content: {
    skill: [{ id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' }],
    deck: [deck(), deck({ id: 'dk_i', name: '一號甲板', grade: 1, ram: { max: 1 } })],
    construct: [guard('cs_g1', 1), guard('cs_g2', 2), guard('cs_g3', 3), { id: 'cs_h', class: 'hack', name: '破城槌', grade: 1, legal: 'banned' }],
    deck_rule: [{ id: 'default', name: '甲板規則', carry_slots: 3 }],
  },
} as unknown as ContentPack
const BAG = [{ id: 'dk_ii', qty: 1, data: { uid: 'D1' } }, { id: 'dk_i', qty: 1, data: { uid: 'D2' } }, ...['cs_g1', 'cs_g2', 'cs_g3', 'cs_h'].map((id) => ({ id, qty: 1 }))]

function game(o: { rule?: boolean; mateDeck?: boolean } = {}) {
  const m1 = makeActor({ id: 'm1', name: '小葵', role: 'companion', ...(o.mateDeck ? { ext: { deck: { uid: 'D2', slots: [] } } } : {}) } as never)
  const m2 = makeActor({ id: 'm2', name: '阿燦', role: 'companion' } as never)
  return makeGame({
    features: [characterFeature, deckFeature, TEST_COMBAT, TEST_NET_COMBAT], content: [PACK], actors: [m1, m2],
    pc: { ext: { deck: { uid: 'D1', slots: ['cs_g1', 'cs_g2', 'cs_g3'] } } } as never,
    patch: { inventory: structuredClone(BAG) as never },
  }).game
}
const ids = (g: ReturnType<typeof game>, a: string) => deckOf(g.k, g.state, a).equipped.map((p) => p.id)

describe('帶潛：補充', () => {
  it('規則表 carry_slots 可以調（這裡 3）；借的槽照這個上限擋，超過一槽就多一句「最多借 3 槽」', () => {
    const g = game()
    expect(lendBlock(g.k, g.state, 'pc', 'm1', ['cs_g1', 'cs_g2', 'cs_g3'])).toBeNull()
    expect(lendBlock(g.k, g.state, 'pc', 'm1', ['cs_g1', 'cs_g2', 'cs_h'])).toBe('借來的槽不能裝快駭程式。')
  })

  it('被帶的人：RAM 加值與防火牆、等級照帶的人那一副；不能帶腳本、不能自己換槽；帶的人的 RAM 不變（複本）', () => {
    const g = game()
    const ramBefore = g.k.stats.stat(g.state, 'pc', 'ram_max')
    expect(g.k.stats.stat(g.state, 'm1', 'ram_max')).not.toBe(ramBefore)
    g.commit(lendDraft(g.k, g.state, 'pc', 'm1', ['cs_g1']))
    expect(g.k.stats.stat(g.state, 'm1', 'ram_max')).toBe(ramBefore)
    expect(g.k.stats.stat(g.state, 'pc', 'ram_max')).toBe(ramBefore)
    expect(g.k.stats.stat(g.state, 'm1', 'deck_firewall')).toBe(12)
    expect(g.k.stats.stat(g.state, 'm1', 'net_guard')).toBe(1)
    const m = deckOf(g.k, g.state, 'm1')
    expect(m).toMatchObject({ scriptLimit: 0, scripts: [], reserved: 0, free: 0, used: 1 })
    expect(installBlock(g.k, g.state, 'm1', 'cs_g2')).toBe('借來的槽不能自己換，要請' + g.state.actors.pc!.name + '收回去。')
  })

  it('被帶的人離隊、或自己有了甲板：借出去的不算，帶的人照舊', () => {
    const g = game()
    g.commit(lendDraft(g.k, g.state, 'pc', 'm1', ['cs_g1', 'cs_g2']))
    const before = deckOf(g.k, g.state, 'pc').capacity
    g.state.party = g.state.party.filter((id) => id !== 'm1')
    expect(deckOf(g.k, g.state, 'm1').has).toBe(false)
    expect(deckOf(g.k, g.state, 'pc').capacity).toBe(before + 2)
    g.state.party.push('m1')
    expect(deckOf(g.k, g.state, 'm1').source).toBe('borrowed')
    g.state.actors.m1!.ext.deck = { uid: 'D2', slots: [] }
    expect(deckOf(g.k, g.state, 'm1').source).toBe('own')
    expect(ids(g, 'pc')).toContain('cs_g1')
  })

  it('收回來不看被帶的人還在不在隊伍裡；換一位隊友是整份換掉，原來那位不再有', () => {
    const g = game()
    g.commit(lendDraft(g.k, g.state, 'pc', 'm1', ['cs_g1']))
    g.commit(lendDraft(g.k, g.state, 'pc', 'm2', ['cs_g2']))
    expect(deckOf(g.k, g.state, 'm1').has).toBe(false)
    expect(ids(g, 'm2')).toEqual(['cs_g2'])
    expect(ids(g, 'pc')).toEqual(['cs_g1', 'cs_g3'])
    g.state.party = g.state.party.filter((id) => id !== 'm2')
    expect(lendBlock(g.k, g.state, 'pc', 'm2', [])).toBeNull()
    g.commit(lendDraft(g.k, g.state, 'pc', 'm2', []))
    expect(deckExtOf(g.state, 'pc').lend).toBeUndefined()
    expect(lendBlock(g.k, g.state, 'm1', 'm2', [])).toBe('你沒有甲板。')
  })

  it('借出去之後帶的人把那一件卸下來：借的那一件跟著不見（只借「現在還裝著」的）', () => {
    const g = game()
    g.commit(lendDraft(g.k, g.state, 'pc', 'm1', ['cs_g1', 'cs_g2']))
    g.state.actors.pc!.ext.deck = { ...(g.state.actors.pc!.ext.deck as Rec), slots: ['cs_g1', 'cs_g3'] }
    expect(ids(g, 'm1')).toEqual(['cs_g1'])
    expect(ids(g, 'pc')).toEqual(['cs_g3'])
  })

  it('存檔裡的 lend 壞掉就當沒有：ids 去重、只收字串、空的不寫', () => {
    const g = game()
    g.state.actors.pc!.ext.deck = { ...(g.state.actors.pc!.ext.deck as Rec), lend: { to: 'm1', ids: ['cs_g1', 'cs_g1', 3, ''] } }
    expect(deckExtOf(g.state, 'pc').lend).toEqual({ to: 'm1', ids: ['cs_g1'] })
    g.state.actors.pc!.ext.deck = { ...(g.state.actors.pc!.ext.deck as Rec), lend: { to: 'm1', ids: [] } }
    expect(deckExtOf(g.state, 'pc').lend).toBeUndefined()
    g.state.actors.pc!.ext.deck = { ...(g.state.actors.pc!.ext.deck as Rec), lend: 'm1' }
    expect(deckOf(g.k, g.state, 'm1').has).toBe(false)
  })
})

// ---- 二、戰鬥外快駭 ----

const TIERS: Feature = {
  id: 'm7_tiers',
  install(k) { k.stats.defineStat({ id: 'master_tier', owner: 'm7_tiers', name: '主控', base: (s, id) => Number(s.flags[`t.master.${id}`] ?? 0), min: 0, max: 5 }) },
}

describe('戰鬥外快駭：補充', () => {
  function mapGame(tiers: Record<string, number>) {
    const m1 = makeActor({ id: 'm1', name: '小葵', role: 'companion', attrs: { intellect: 14 }, skills: { interface: 3 } } as never)
    const m2 = makeActor({ id: 'm2', name: '阿燦', role: 'companion' } as never)
    const g = makeGame({ features: [exploreFeature, TIERS, TEST_COMBAT], content: [{ id: 'm7_tiny', content: { skill: PACK.content.skill } } as unknown as ContentPack], actors: [m1, m2] }).game
    return { g, tiers }
  }

  it('masterOf：階數最高的那一位，同分取隊伍順序前面的；沒有人 ≥ 1 是 null；階數夾在 0～5', () => {
    const { g } = mapGame({})
    expect(masterOf(g.k, g.state)).toBeNull()
    const set = (flags: Record<string, unknown>) => g.commit({ kind: 'system', action: 't', location: {}, party: [], timeline: [], changes: Object.entries(flags).map(([key, value]) => ({ op: 'flag', key, value }) as never), outcome: { result: 'ok', summary: 't' } })
    set({ 't.master.m1': 2, 't.master.m2': 2 })
    expect(masterOf(g.k, g.state)).toBe('m1')
    set({ 't.master.m2': 9 })
    expect(masterOf(g.k, g.state)).toBe('m2')
  })

  it('不在格子地圖上：迴圈的原因「現在不在格子地圖上。」；unlock 的錯 how 說三種寫法', () => {
    const { g } = mapGame({})
    expect(loopBlock(g.k, g.state, 'S1')).toBe('現在不在格子地圖上。')
    expect(() => unlock(g.k, g.state, [1, 1], 'smash' as never)).toThrow('只能撬鎖（pick）、破門（break）或駭開（hack）。')
  })
})
