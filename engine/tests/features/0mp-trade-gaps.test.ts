// 0mp（使用者 2026-12-23「三項都照建議補」）：貨物有地方進貨而且搬得出差價；設計圖授權買得到、用了學會；抑制劑買得到、吃了等於付這一週。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { candidatesOf, licenceCandidatesOf, matches, itemOf, quote, shopEntry, shopTypeOf, stockOf } from '../../src/features/trade/model'
import { checkout, planCheckout, sellBlock } from '../../src/features/trade/checkout'
import { isKnown, learnDraft } from '../../src/features/craft'
import { readDrugs } from '../../src/features/drugs/model'
import { useBlock, useDraft } from '../../src/features/drugs'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const SHOPS = FORMAL.content.shop!
const ITEMS = new Map(FORMAL.content.item!.map((i) => [i.id as string, i]))
function game(seed = 3): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true })
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  g.state.money.cash = 1_000_000; g.state.money.cred = 1_000_000
  return g
}
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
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
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', 'hive')
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}
const at = (g: Game, id: string, day?: number) => {
  const s = SHOPS.find((x) => x.id === id)!
  g.state.location = { district: s.district, block: s.block, facility: s.facility } as never
  g.state.time = { ...g.state.time, hour: 14, minute: 0, ...(day !== undefined ? { day } : {}) }
}
const SOURCES = SHOPS.flatMap((s) => (s.fixed ?? []).filter((i: string) => ITEMS.get(i)?.category === 'cargo').map((i: string) => ({ shop: s.id as string, district: s.district as string, item: i })))

describe('不變式 4514：貨物在產地進得到貨，搬到別的區賣有差價；在產地轉手沒得賺', () => {
  it('11 種貨物有店進貨；只有寫在 fixed 的店賣，不會被別家隨機抽到', () => {
    const g = game()
    expect(new Set(SOURCES.map((s) => s.item)).size).toBe(11)
    for (const t of FORMAL.content.shop_type!) expect(candidatesOf(g.k, t as never).filter((i) => i.category === 'cargo'), t.id).toEqual([])
    for (const s of SOURCES) {
      const row = stockOf(g.k, g.state, s.shop).find((r) => r.item === s.item)!
      const [lo, hi] = [[2, 5], [1, 2], [1, 1]][Math.min(ITEMS.get(s.item)!.grade, 3) - 1]!
      expect(row.total, s.item).toBeGreaterThanOrEqual(lo!)
      expect(row.total, s.item).toBeLessThanOrEqual(hi!)
    }
  })

  it('自由與登記的貨每種至少有一條路線賺錢；同一區轉手沒得賺；違禁的看黑市的浮動，三十天裡有賺的日子', async () => {
    const g = game()
    const table: string[] = []
    for (const s of SOURCES) {
      const banned = ITEMS.get(s.item)!.legal === 'banned'
      let best = -Infinity
      for (let day = 1; day <= (banned ? 30 : 1); day++) {
        g.state.time = { ...g.state.time, day }
        const cost = quote(g.k, g.state, s.shop, s.item, 'buy').price
        for (const b of SHOPS) {
          const t = shopTypeOf(g.k, shopEntry(g.k, b.id)!)!
          if (b.district === s.district || t.platform || !matches(itemOf(g.k, s.item)!, t.buys)) continue
          g.state.inventory = [{ id: s.item, qty: 1 }]
          at(g, b.id)
          const no = sellBlock(g.k, g.state, b.id, s.item)
          if (no && /不收|貴重|不能賣/.test(no)) continue
          const gain = quote(g.k, g.state, b.id, s.item, 'sell').price - cost
          if (gain > best) { best = gain; table[SOURCES.indexOf(s)] = `${ITEMS.get(s.item)!.name} 買 ${cost} 賺 ${gain} → ${b.district}/${b.name}` }
        }
      }
      expect(best, s.item).toBeGreaterThan(0)
    }
    if (process.env.SHOW) (await import('node:fs')).writeFileSync(process.env.SHOW, table.join('\n'))
    g.state.time = { ...g.state.time, day: 1 }
    for (const s of SOURCES) for (const b of SHOPS.filter((x) => x.district === s.district)) {
      g.state.inventory = [{ id: s.item, qty: 1 }]
      at(g, b.id)
      if (sellBlock(g.k, g.state, b.id, s.item) === null) expect(quote(g.k, g.state, b.id, s.item, 'sell').price, `${b.id} ${s.item}`).toBeLessThanOrEqual(quote(g.k, g.state, s.shop, s.item, 'buy').price)
    }
  })

  it('糰糧從蜂巢搬到舊港：真的買、真的賣，錢變多；路邊攤吃不下貴重的貨', () => {
    const g = game()
    at(g, 's_hive_atrium_f3')
    g.commit(checkout(g.k, g.state, 's_hive_atrium_f3', { buy: [{ item: 'cargo_ration_crate', qty: 2 }], pay: 'cash' } as never))
    expect(sellBlock(g.k, g.state, 's_hive_atrium_f3', 'cargo_ration_crate')).toContain('搬到別的區')
    at(g, 's_oldport_pier_f3')
    g.commit(checkout(g.k, g.state, 's_oldport_pier_f3', { sell: [{ item: 'cargo_ration_crate', qty: 2 }], pay: 'cash' } as never))
    expect(g.state.money.cash).toBeGreaterThan(1_000_000)
    g.state.inventory.push({ id: 'cargo_real_food_cooler', qty: 1 })
    expect(sellBlock(g.k, g.state, 's_oldport_pier_f3', 'cargo_real_food_cooler')).toContain('太貴重')
  })
})

describe('不變式 4515：設計圖授權買得到，用掉就學會；買不到的設計圖沒有授權書', () => {
  it('每張授權對得到設計圖、價錢是授權價、不能轉賣；義體店只有義體的、原廠只有自家的、同人攤只有同人的', () => {
    const g = game()
    const lic = FORMAL.content.item!.filter((i) => i.teaches)
    expect(lic.length).toBeGreaterThan(100)
    for (const i of lic) {
      const bp = FORMAL.content.blueprint!.find((b) => b.id === i.teaches)!
      expect([i.price, i.no_sell, bp.no_shelf, i.legal === 'banned', i.grade <= 2], i.id).toEqual([bp.price, true, undefined, false, true])
    }
    const pool = (id: string) => { const e = shopEntry(g.k, id)!; return licenceCandidatesOf(g.k, shopTypeOf(g.k, e)!, e.brand) }
    const bpOf = (i: Rec) => FORMAL.content.blueprint!.find((b) => b.id === i.teaches)!
    expect(new Set(pool('s_kabuki42_knife_alley_f6').map((i) => bpOf(i).kind))).toEqual(new Set(['cyberware']))
    expect(new Set(pool('s_sakuramachi_denki_f1').map((i) => bpOf(i).brand))).toEqual(new Set(['orihime']))
    expect(new Set(pool('s_sakuramachi_denki_f7').map((i) => bpOf(i).brand))).toEqual(new Set(['doujin']))
    expect(pool('s_hive_atrium_f3')).toEqual([])
  })

  it('義體店買一張、用掉、學會；不能轉賣', () => {
    const g = game()
    const id = 's_kabuki42_knife_alley_f6'
    at(g, id)
    const row = stockOf(g.k, g.state, id).find((r) => ITEMS.get(r.item)?.teaches && ITEMS.get(r.item)!.legal === 'free') ?? stockOf(g.k, g.state, id).find((r) => ITEMS.get(r.item)?.teaches)!
    const cart = { buy: [{ item: row.item, qty: 1 }], pay: 'cred' } as never
    expect(planCheckout(g.k, g.state, id, cart).problems).toEqual([])
    g.commit(checkout(g.k, g.state, id, cart))
    expect(sellBlock(g.k, g.state, id, row.item)).toContain('不能賣')
    const bp = ITEMS.get(row.item)!.teaches
    expect(isKnown(g.state, bp)).toBe(false)
    g.commit(learnDraft(g.k, g.state, { item: row.item }))
    expect(isKnown(g.state, bp)).toBe(true)
    expect(g.state.inventory.some((s) => s.id === row.item)).toBe(false)
  })
})

describe('不變式 4516：抑制劑在藥局買得到，吃一劑等於付了這一週', () => {
  it('標價 80；吃了生效到下個週一；沒有成癮', () => {
    const g = game()
    const id = 's_kabuki42_hotel_slope_f3'
    at(g, id)
    expect(stockOf(g.k, g.state, id).some((r) => r.item === 'it_suppressant')).toBe(true)
    expect(quote(g.k, g.state, id, 'it_suppressant', 'buy').steps[0]!.value).toBe(80)
    g.commit(checkout(g.k, g.state, id, { buy: [{ item: 'it_suppressant', qty: 1 }], pay: 'cash' } as never))
    const pc = g.state.pc ?? Object.keys(g.state.actors)[0]!
    expect(useBlock(g.k, g.state, { actor: pc, item: 'it_suppressant' } as never)).toBeNull()
    g.commit(useDraft(g.k, g.state, { actor: pc, item: 'it_suppressant' } as never))
    const d = readDrugs(g.state, pc)
    expect(d.suppressant?.until).toBeGreaterThan(0)
    expect(d.addiction).toEqual({})
  })
})
