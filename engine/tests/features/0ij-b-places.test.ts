// 0ij-B（dev/work/0ij-b.md）：正式世界要有療養院、二手車行、白石門的店、環礁員工區的固定子網。
// 出處：SITES 13.6、13.9、13.10、16.1；LAYOUTS 27.1、28.1；COMMISSION_MAPS 39。讀正式包（engine/packs/base/pack.json）。
// 不變式（待編號）：正式世界走得到療養院的診間與二手車行；環礁四件（where.fixed）在員工區的固定子網抽得到、在街上與前台仍然抽不到。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Game, NET_LEGEND, clone } from '../../src'
import type { GameState } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { bodyworkHere } from '../../src/features/bodywork'
import { eligibleEvents, scopeOf } from '../../src/features/director'
import { fixedBlock } from '../../src/features/netrun'
import { buyBlock, shopHere } from '../../src/features/vehicles'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

const PACK_PATH = fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const list = (kind: string): Rec[] => (Array.isArray(C[kind]) ? C[kind]! : [])
const byId = (kind: string, id: string): Rec | undefined => list(kind).find((e) => e.id === id)
const FOUR = ['nt_atoll_credential', 'nt_atoll_white_lace', 'nt_atoll_pink_lace', 'nt_atoll_archive']

let g: Game
beforeAll(() => {
  g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
})

/** 站在某一塊的某個設施、某個鐘點的狀態。 */
function at(block: string, facility: string | undefined, hour: number): GameState {
  const b = byId('block', block)!
  const st: GameState = clone(g.state)
  st.location = { ...st.location, district: b.district, block, ...(facility ? { facility } : {}) } as GameState['location']
  if (!facility) delete (st.location as Rec).facility
  st.time = { ...st.time, hour, minute: 0 } as GameState['time']
  st.money = { ...st.money, cred: 1_000_000 } as GameState['money']
  return st
}

describe('療養院的診間（LAYOUTS 27.1 F8）', () => {
  it('玻璃岸別墅區 F8 是 sanatorium，大門 F3 仍是地標', () => {
    const b = byId('block', 'b_glass_shore_villas')!
    expect(b.facilities.F8).toMatchObject({ type: 'sanatorium', name: '蜜腺療養院的診間' })
    expect(b.facilities.F3.type).toBe('landmark')
  })

  it('站在診間（白天）身體療程的地方成立；站在大門或街上不成立', () => {
    expect(bodyworkHere(g.k, at('b_glass_shore_villas', 'F8', 12))).toMatchObject({ type: 'sanatorium' })
    expect(bodyworkHere(g.k, at('b_glass_shore_villas', 'F3', 12))).toBeNull()
    expect(bodyworkHere(g.k, at('b_glass_shore_villas', undefined, 12))).toBeNull()
  })

  it('正式包裡 bodywork 設施種類是 sanatorium 與同人攤（車庫生技，高-4），而且正式世界有一處擺了它', () => {
    const types = list('facility_type').filter((t) => t.bodywork).map((t) => t.id).sort()
    expect(types).toEqual(['fan_stall', 'sanatorium'])
    const placed = list('block').filter((b) => Object.values(b.facilities ?? {}).some((f: any) => f.type === 'sanatorium'))
    expect(placed.map((b) => b.id)).toEqual(['b_glass_shore_villas'])
  })
})

describe('二手車行（LAYOUTS 28.1 F9）', () => {
  it('鏽帶東門外 F9 是 used_car_lot', () => {
    expect(byId('block', 'b_rustbelt_east_gate')!.facilities.F9).toMatchObject({ type: 'used_car_lot', name: '二手車行' })
  })

  it('白天站在車行：shopHere 是 used_car_lot，買二手車的檢查通過；夜裡打烊；加油站賣新車、不賣二手車', () => {
    const day = at('b_rustbelt_east_gate', 'F9', 12)
    expect(shopHere(g.k, day)?.id).toBe('used_car_lot')
    expect(buyBlock(g.k, day, { id: 'vh_yozakura_used' })).toBeNull()
    expect(buyBlock(g.k, day, { id: 'vh_street_1' })).not.toBeNull()
    expect(shopHere(g.k, at('b_rustbelt_east_gate', 'F9', 2))).toBeNull()
    expect(shopHere(g.k, at('b_rustbelt_east_gate', 'F3', 12))?.id).toBe('gas_garage')
  })

  it('每一款 vehicle_shop 賣的車正式世界都有店可去（used_car_lot 與 gas_garage 都擺在街上）', () => {
    for (const t of ['used_car_lot', 'gas_garage']) {
      expect(list('block').some((b) => Object.values(b.facilities ?? {}).some((f: any) => f.type === t)), t).toBe(true)
    }
  })
})

describe('白石門的店（SITES 13.6、13.9）', () => {
  const shop = byId('shop', 's_atoll_blackspring_f3')

  it('掛在黑泉前台的 F3，賣的都是黑泉的武器與防禦構裝、沒有被禁的、沒有後堂限定的', () => {
    expect(shop).toMatchObject({ type: 'net_shop', block: 'b_atoll_blackspring', facility: 'F3' })
    expect(byId('block', 'b_atoll_blackspring')!.facilities.F3).toBeDefined()
    const items = shop!.fixed_constructs as string[]
    expect(items.length).toBeGreaterThan(0)
    for (const id of items) {
      const c = byId('construct', id)
      expect(c, id).toBeDefined()
      expect(c!.brand, id).toBe('blackspring')
      expect(['weapon', 'defense'], id).toContain(c!.class)
      expect(c!.legal ?? c!.permit, id).not.toBe('banned')
    }
    expect(items).not.toContain('cs_iron_maiden')
    expect(shop).not.toHaveProperty('fixed_skins')
  })
})

describe('環礁員工區的固定子網（SITES 13.10；COMMISSION_MAPS 39）', () => {
  const NM = list('net_map').filter((m) => m.id.startsWith('nm_atoll_'))

  it('九家企業各一張固定子網，指到同一張兩層的手畫圖，圖例帶全 NET_LEGEND', () => {
    expect(NM).toHaveLength(9)
    const map = byId('special_map', 'map_atoll_staff')!
    expect(map.kind).toBe('subnet')
    expect(map.sheets).toHaveLength(2)
    for (const s of map.sheets) expect(s.legend).toEqual({ ...NET_LEGEND })
    for (const m of NM) {
      expect(m.map, m.id).toBe('map_atoll_staff')
      expect(m.region, m.id).toBe('subnet')
      expect(byId('faction', m.faction), m.id).toBeDefined()
    }
    expect(new Set(NM.map((m) => m.faction)).size).toBe(9)
  })

  it('每張固定子網有一個潛網點（setup.fixed）進得去，企業對得上', () => {
    for (const m of NM) {
      const sites = list('net_site').filter((s) => s.setup?.fixed === m.id)
      expect(sites, m.id).toHaveLength(1)
      expect(sites[0]!.kind).toBe('netrun')
    }
  })

  it('進入條件是那家企業的好感 20 以上（0iv）：不到不開、原因寫好感；沒有員工證；員工門的潛網點不設 when', () => {
    for (const m of NM) {
      expect(m.requires, m.id).toEqual([{ kind: 'favor', key: m.faction, min: 20 }])
      const st = clone(g.state)
      st.meters = { ...st.meters, favor: { [m.faction]: 19 } } as GameState['meters']
      const why = fixedBlock(g.k, st, m as never)
      expect(why, m.id).toHaveLength(1)
      expect(why[0], m.id).toContain('好感')
      expect(why[0], m.id).not.toContain('員工證')
      st.meters = { ...st.meters, favor: { [m.faction]: 20 } } as GameState['meters']
      expect(fixedBlock(g.k, st, m as never), m.id).toEqual([])
      const site = list('net_site').find((x) => x.setup?.fixed === m.id)!
      expect(site.when, m.id).toBeUndefined()
      expect(site.desc, m.id).not.toContain('員工證')
    }
  })

  function drawn(m: Rec, floor: string): string[] {
    const st = clone(g.state)
    const where = { face: 'net', region: 'subnet', fixed: true, net: m.id, floor, faction: m.faction }
    return eligibleEvents(g.k, st, scopeOf(g.k, 'net')!, 'enter_floor', { where }).map((e) => e.id)
  }

  it('進員工區每一層，環礁四件抽得到（where.fixed 對上）', () => {
    const sheets = (byId('special_map', 'map_atoll_staff')!.sheets as Rec[]).map((s) => s.id)
    for (const m of NM) for (const f of sheets) for (const id of FOUR) expect(drawn(m, f), `${m.id}/${f}`).toContain(id)
  })

  it('不帶 fixed 的 enter_floor（街上、前台、一般內海）仍然抽不到環礁四件', () => {
    const st = clone(g.state)
    for (const where of [{ face: 'net', region: 'atoll' }, { face: 'net', region: 'subnet' }, { face: 'net', region: 'avenue' }]) {
      const ids = eligibleEvents(g.k, st, scopeOf(g.k, 'net')!, 'enter_floor', { where }).map((e) => e.id)
      for (const id of FOUR) expect(ids, JSON.stringify(where)).not.toContain(id)
    }
  })
})
