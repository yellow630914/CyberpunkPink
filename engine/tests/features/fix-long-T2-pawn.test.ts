// fix-long T2-26（dev/work/fix-long.md；SITES 16.1、TRADE 2、3.2 節）：四十二番街下城段的二手店、當舖只收不賣。用正式包；要重建過 engine/packs/base/pack.json。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { effectCtx } from '../../src/core'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { checkout, quote, shopView, stockOf } from '../../src/features/trade'

vi.setConfig({ testTimeout: 180_000 })
type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const PAWNS = ['s_kabuki42_lower_f3', 's_kabuki42_lower_f4']
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function newFormal(content: Record<string, Record<string, unknown>[]> = FORMAL.content): Game {
  return new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content }] as never, strict: true, ai: { ai: 0 } } as never)
}

function draftFor(g: Game, origin: string): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

const shopItem = (id: string): Rec | undefined => ['item', 'part', 'blueprint'].map((k) => FORMAL.content[k]!.find((x) => x.id === id)).find(Boolean)
/** 站在當舖裡、晚上八點，背包有一把組好的手槍與兩個零件 */
function atPawn(id: string): Game {
  const g = newFormal()
  g.newGame({ seed: 20261224, setup: (s, k) => buildCreationReport(k, s, draftFor(g, 'oldport')) })
  const shop = g.k.content.get<Rec & { id: string }>('shop', id)!
  g.state.location = { ...g.state.location, district: shop.district, block: shop.block, facility: shop.facility }
  g.state.time = { ...g.state.time, day: 3, hour: 20, minute: 0 }
  const gun = g.k.effects.resolve([{ kind: 'gear_give', id: 'wpn_m1_issue_pistol', qty: 1 }, { kind: 'item', id: 'part_standard_battery_100', qty: 2 }], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(gun.errors).toEqual([])
  g.commit({ kind: 'action', action: 'test.give', location: g.state.location, party: [], timeline: [], changes: gun.changes, outcome: { result: 'ok', summary: '拿到東西' } })
  return g
}

describe('fix-long T2-26：當舖只收不賣', () => {
  it.each(PAWNS)('%s：貨架是空的；武器與零件賣得掉，付現金', (id) => {
    const g = atPawn(id)
    const v = shopView(g.k, g.state, id)
    expect([v.shop.typeName, v.shelf, v.deals, v.closed, v.pay.cash]).toEqual(['當舖', [], [], null, null])
    const uid = g.state.inventory.filter((s) => s.id === 'wpn_m1_issue_pistol').at(-1)!.data!.uid as string   // 剛拿到的那一把（開局那把帶在身上）
    const before = { ...g.state.money }
    const r = checkout(g.k, g.state, id, { sell: [{ item: 'wpn_m1_issue_pistol', qty: 1, uid }, { item: 'part_standard_battery_100', qty: 2 }], pay: 'cash' })
    g.commit(r)
    expect(g.state.money.cash).toBeGreaterThan(before.cash)
    expect(g.state.money.cred).toBe(before.cred)
    expect(g.state.inventory.some((s) => s.data?.uid === uid)).toBe(false)
  })

  it('轉手沒賺：全城每間店連兩週的貨，買價都不低於當舖的收購價（貨物另有規則：同一區進得到的不收）', () => {
    const g = atPawn(PAWNS[0]!)
    const bad: string[] = []
    let n = 0
    for (let day = 1; day <= 14; day++) {
      g.state.time = { ...g.state.time, day }
      for (const s of FORMAL.content.shop!) {
        for (const row of stockOf(g.k, g.state, s.id)) {
          const it = shopItem(row.item)
          if (!it || it.category === 'cargo') continue
          n++
          const buy = quote(g.k, g.state, s.id, row.item, 'buy').price
          const sell = quote(g.k, g.state, PAWNS[0]!, row.item, 'sell').price
          if (sell >= buy && sell > 1) bad.push(`第 ${day} 天 ${s.id} ${row.item}：買 ${buy}、賣 ${sell}`)
        }
      }
    }
    expect(n).toBeGreaterThan(1000)
    expect(bad).toEqual([])
  })
})
