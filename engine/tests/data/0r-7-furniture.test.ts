// 驗收測試：dev/work/0r-7-furniture.md（cpp-data）。家具行：正式世界開了兩間家具行（待修 0y 的剩餘部分）。
// 規格：docs/content/FURNITURE.md 第 7 節；SITES 16.1、16.6、17.5 節；LAYOUTS 2.1、17.3 節；不變式 2808～2811。
// 讀正式包（engine/packs/base/pack.json）與 FURNITURE.md；第四組開一局正式世界（固定種子、AI 關閉）走進去買東西。
// 跑法：cd engine && npx vitest run tests/data/0r-7-furniture.test.ts

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game, gridHere } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { checkout, stockOf } from '../../src/features/trade'
import { arrive, closedReason, facilityHours, facilityOpen, hoursText } from '../../src/features/world'
import { peopleOf, standOn } from '../../src/testkit'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const C = FORMAL.content
const DOC = readFileSync(fileURLToPath(new URL('../../../docs/content/FURNITURE.md', import.meta.url)), 'utf8')
const blocks = new Map<string, Rec>(C.block!.map((b) => [b.id as string, b]))
const shops = new Map<string, Rec>(C.shop!.map((s) => [s.id as string, s]))
const maps = new Map<string, Rec>(C.special_map!.map((m) => [m.id as string, m]))
const ftype = new Map<string, Rec>(C.facility_type!.map((t) => [t.id as string, t]))
const furniture = C.item!.filter((e) => e.furniture !== undefined)

/** 兩間家具行：[街區, 標記, 名字, shop id, shop 種類, 街上的格子] */
const STORES: Array<[string, string, string, string, string, [number, number]]> = [
  ['b_hive_atrium', 'F10', '天井家具行', 's_hive_atrium_f10', 'furniture_store_cash', [10, 7]],
  ['b_sakuramachi_denki', 'F10', '櫻町家具行', 's_sakuramachi_denki_f10', 'furniture_store', [9, 6]],
]

/** FURNITURE.md 第 2～4 節每一列的「賣的店」：{ 家具 id → 店 id[] } */
function docShops(): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const line of DOC.split('\n')) {
    if (!line.startsWith('| `fu_')) continue
    const cells = line.split('|').map((s) => s.trim())
    const id = /`([^`]+)`/.exec(cells[1]!)![1]!
    out.set(id, [...cells[9]!.matchAll(/`([^`]+)`/g)].map((m) => m[1]!))
  }
  return out
}

// ===================================================================================================================

describe('不變式 2808：正式包有兩間家具行（街區的設施、種類、小地圖、店員、營業時間）', () => {
  for (const [bid, marker, name, sid, stype, at] of STORES) {
    it(`${name}（${bid} ${marker}）`, () => {
      const f = blocks.get(bid)?.facilities?.[marker]
      expect(f, `${bid} 沒有 ${marker}`).toBeDefined()
      expect(f).toMatchObject({ type: 'furniture_store', name })
      // 街上的版面：那一格是 F，F 旁邊有路走得到
      const sheet = maps.get(blocks.get(bid)!.map)!.sheets[0]!
      const cell = (sheet.cells as Rec[]).find((c) => c.id === marker)
      expect(cell, `${bid} 的版面沒有 ${marker}`).toMatchObject({ mark: 'F' })
      expect(cell!.at).toEqual(at)
      expect(sheet.layout[at[1]][at[0]]).toBe('F')
      const around = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => sheet.layout[at[1] + dy!]?.[at[0] + dx!])
      expect(around.some((c: string | undefined) => c === ',' || c === '.'), '旁邊沒有路').toBe(true)
      // 版面上每個 F 在街區資料都有、街區資料每個 F 在版面上都有
      const fs = (sheet.cells as Rec[]).filter((c) => c.mark === 'F').map((c) => c.id).sort()
      expect(fs).toEqual(Object.keys(blocks.get(bid)!.facilities).filter((k) => k.startsWith('F')).sort())
      // 店
      expect(shops.get(sid)).toMatchObject({ id: sid, type: stype, name, block: bid, facility: marker })
      expect(C.shop_type!.some((t) => t.id === stype)).toBe(true)
    })
  }

  it('種類 furniture_store：店面範本、顧店的稱呼「店員」、上午～下午營業；範本有顧店的 N 與門口 E', () => {
    const t = ftype.get('furniture_store')!
    expect(t).toMatchObject({ map: 'map_fac_shop', staff: '店員', hours: { time: ['morning', 'noon', 'afternoon'] } })
    const m = maps.get('map_fac_shop')!
    const cells = m.sheets[0].cells as Rec[]
    expect(cells.some((c) => c.mark === 'N' && c.post === 'host')).toBe(true)
    expect(cells.some((c) => c.mark === 'E')).toBe(true)
  })

  it('這兩間沒有自己的 open、map、staff（照種類）', () => {
    for (const [bid, marker] of STORES) {
      const f = blocks.get(bid)!.facilities[marker]
      expect(f.open).toBeUndefined()
      expect(f.map).toBeUndefined()
      expect(f.staff).toBeUndefined()
    }
  })

  it('正式包裡 furniture_store 類型的設施只有這兩間（不多不少）', () => {
    const all: string[] = []
    for (const b of C.block!) for (const [m, f] of Object.entries(b.facilities ?? {})) if ((f as Rec).type === 'furniture_store') all.push(`${b.id}/${m}`)
    expect(all.sort()).toEqual(STORES.map(([b, m]) => `${b}/${m}`).sort())
  })
})

describe('不變式 2809：家具行的貨架；別家店照舊', () => {
  it('櫻町家具行：31 件家具全部固定上架（除了家具沒有別的固定貨）', () => {
    const fixed = shops.get('s_sakuramachi_denki_f10')!.fixed as string[]
    expect(new Set(fixed)).toEqual(new Set(furniture.map((e) => e.id)))
    expect(fixed).toHaveLength(furniture.length)
    expect(furniture).toHaveLength(31)
  })

  it('天井家具行：等級 1 的家具（價格 ≤ 600）固定上架，更貴的不放', () => {
    const fixed = shops.get('s_hive_atrium_f10')!.fixed as string[]
    const cheap = furniture.filter((e) => e.grade <= 1).map((e) => e.id)
    expect(cheap.length).toBeGreaterThan(10)
    expect(new Set(fixed)).toEqual(new Set(cheap))
    for (const e of furniture) if (e.grade > 1) expect(fixed).not.toContain(e.id)
    for (const e of furniture) if (e.grade <= 1) expect(e.price).toBeLessThanOrEqual(600)
  })

  it('別家店照舊：FURNITURE.md 第 2～4 節「賣的店」寫的每一間，貨架還有那一件；家具行以外的店也沒有多出家具', () => {
    const doc = docShops()
    expect([...doc.keys()].sort()).toEqual(furniture.map((e) => e.id as string).sort())
    for (const [item, list] of doc) for (const s of list) expect(shops.get(s)?.fixed, `${s} 的貨架少了 ${item}`).toContain(item)
    const ids = new Set(furniture.map((e) => e.id as string))
    const stores = new Set(STORES.map((s) => s[3]))
    for (const s of C.shop!) {
      if (stores.has(s.id)) continue
      const have = ((s.fixed as string[] | undefined) ?? []).filter((i) => ids.has(i)).sort()
      const want = [...doc].filter(([, list]) => list.includes(s.id)).map(([i]) => i).sort()
      expect(have, `${s.id} 的家具貨架`).toEqual(want)
    }
  })

  it('沒有「只在家具行賣」的家具：31 件都至少還掛在一間別的店', () => {
    const stores = new Set(STORES.map((s) => s[3]))
    for (const e of furniture) {
      const elsewhere = C.shop!.filter((s) => !stores.has(s.id) && ((s.fixed as string[] | undefined) ?? []).includes(e.id))
      expect(elsewhere.length, `${e.id} 只剩家具行`).toBeGreaterThan(0)
    }
  })
})

// ---- 開一局正式世界 ----

function newFormal(): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 20261209 } as never)
  g.state.money.cred = 20000
  g.state.money.cash = 2000
  return g
}
const MORNING = { day: 3, hour: 9, minute: 0 } // 第 3 天（週四）上午
const NIGHT = { day: 3, hour: 21, minute: 0 }

/** 從街區的西口或東口走上那一間的 F。 */
function walkTo(g: Game, bid: string, from: string, at: [number, number]) {
  g.commit(arrive(g.k, g.state, bid, from))
  return g.gridMove(at).reports
}
const FROM: Record<string, string> = { b_hive_atrium: 'E3', b_sakuramachi_denki: 'E1' }

describe('不變式 2810：開著時進得去，店裡有店員，站到店員旁邊買得到家具', () => {
  for (const [bid, marker, name, sid, , at] of STORES) {
    it(`${name}：走上 F 就進店、站旁邊買一件、背包有了、錢少了`, () => {
      const g = newFormal()
      g.state.time = MORNING as never
      const f = blocks.get(bid)!.facilities[marker]
      expect(facilityOpen(g.k, g.state, f)).toBe(true)
      const rs = walkTo(g, bid, FROM[bid]!, at)
      expect(rs.map((r) => r.action)).toContain('world.enter')
      expect(g.state.location).toMatchObject({ block: bid, facility: marker })
      expect(gridHere(g.k, g.state)!.instance.owner).toBe('world:room')

      // 顧店的是無名的店員（家具行沒有具名的主人）
      const host = peopleOf(g).find((p) => p.ref === 'host')!
      expect(host).toMatchObject({ name: '店員', role: 'staff' })
      expect((host.uses ?? []).map((u) => u.id)).toEqual([`trade.shop:${sid}`])
      expect(host.uses?.[0]?.block).toBe('要站到店員旁邊才行。')

      // 站到旁邊：「進店」列得出來、沒有灰掉
      const here = gridHere(g.k, g.state)!
      const [hx, hy] = host.at as [number, number]
      const next = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => [hx + dx!, hy + dy!] as [number, number]).find(([x, y]) => here.sheet.walkable(x, y))!
      standOn(g, next![0], next![1])
      const use = peopleOf(g).find((p) => p.ref === 'host')!.uses![0]!
      expect(use).toMatchObject({ id: `trade.shop:${sid}`, block: null })

      // 買：固定上架的床墊（40，等級 1，兩間都有）
      expect(stockOf(g.k, g.state, sid).some((r) => r.item === 'fu_mattress')).toBe(true)
      const cred0 = g.state.money.cred
      g.commit(checkout(g.k, g.state, sid, { buy: [{ item: 'fu_mattress', qty: 1 }], pay: 'cred' }))
      expect(g.state.inventory.some((s) => s.id === 'fu_mattress')).toBe(true)
      expect(g.state.money.cred).toBeLessThan(cred0)
    })
  }

  it('貴的家具只有櫻町家具行有：高訂四柱床（8000）櫻町有、天井沒有', () => {
    const g = newFormal()
    g.state.time = MORNING as never
    expect(stockOf(g.k, g.state, 's_sakuramachi_denki_f10').some((r) => r.item === 'fu_fourposter')).toBe(true)
    expect(stockOf(g.k, g.state, 's_hive_atrium_f10').some((r) => r.item === 'fu_fourposter')).toBe(false)
    g.commit(checkout(g.k, g.state, 's_sakuramachi_denki_f10', { buy: [{ item: 'fu_fourposter', qty: 1 }], pay: 'cred' }))
    expect(g.state.inventory.some((s) => s.id === 'fu_fourposter')).toBe(true)
  })

  it('別家店照舊：天井市場的糰糧與二手衣攤還是賣折疊床墊，買得到', () => {
    const g = newFormal()
    g.state.time = MORNING as never
    expect(stockOf(g.k, g.state, 's_hive_atrium_f3').some((r) => r.item === 'fu_mattress')).toBe(true)
    g.commit(checkout(g.k, g.state, 's_hive_atrium_f3', { buy: [{ item: 'fu_mattress', qty: 1 }], pay: 'cred' }))
    expect(g.state.inventory.some((s) => s.id === 'fu_mattress')).toBe(true)
    // 刀巷義體零件行的手術椅（6000）也照舊
    expect(stockOf(g.k, g.state, 's_kabuki42_knife_alley_f6').some((r) => r.item === 'fu_surgery')).toBe(true)
  })
})

describe('不變式 2811：打烊時進不去', () => {
  for (const [bid, marker, name, , , at] of STORES) {
    it(`${name}：營業時間「上午～下午」；晚上走上 F 停在街上，不進店`, () => {
      const g = newFormal()
      const f = blocks.get(bid)!.facilities[marker]
      expect(hoursText(facilityHours(g.k, f))).toBe('上午～下午')
      g.state.time = NIGHT as never
      expect(facilityOpen(g.k, g.state, f)).toBe(false)
      const rs = walkTo(g, bid, FROM[bid]!, at)
      expect(rs.map((r) => r.action)).not.toContain('world.enter')
      expect(g.state.location.facility).toBeUndefined()
      expect(rs.find((r) => r.action === 'grid.move')!.outcome.summary).toContain(closedReason(hoursText(facilityHours(g.k, f), g.k.timeRules)))
    })
  }
})
