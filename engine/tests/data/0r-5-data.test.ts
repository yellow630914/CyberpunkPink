// 驗收測試：dev/work/0r-5-templates.md（cpp-data）。0r 設施的小地圖：範本、每一種的 map／staff／hours、個別店的 open、出入口不開小地圖。
// 使用者 2026-12-09 定案；dev/adr/0081；不變式 2778、2779。規格：SITES 16.6 節（兩張表）、17.1 節、17.5 節。
// 讀正式包（engine/packs/base/pack.json）。引擎的 0r-1、0r-2、0r-3 做完、0r-5 重建正式包之前這裡會紅。
// 表照抄規格；規格改了這裡跟著改（改表的人一起改這一份）。
// 做完搬到 engine/tests/data/0r-5-data.test.ts。

import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { SEGMENT_IDS, Sheet, facilityRoomDef, specialMapProblems, standCells } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { counterOf } from '../../src/features/npcs'
import { arrive, worldView } from '../../src/features/world'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const C = FORMAL.content
const maps = new Map<string, Rec>(C.special_map!.map((m) => [m.id as string, m]))
const types = new Map<string, Rec>(C.facility_type!.map((t) => [t.id as string, t]))
const blocks = new Map<string, Rec>(C.block!.map((b) => [b.id as string, b]))
const facOf = (block: string, marker: string): Rec | undefined => blocks.get(block)?.facilities?.[marker]

// ---- SITES 17.5 節 ----

/** [範本 id, 大小, 室內, 種類 → 稱呼] */
const TEMPLATES: Array<[string, [number, number], boolean, Record<string, string>]> = [
  ['map_fac_shop', [9, 6], true, Object.fromEntries(['convenience_store', 'pharmacy', 'gun_shop', 'cyber_shop', 'apparel_shop', 'maker_direct', 'pawn_shop', 'electronics_row', 'gacha_hall', 'tape_street', 'furniture_store', 'adult_shop'].map((t) => [t, '店員']))],
  ['map_fac_stall', [7, 5], false, Object.fromEntries(['market_stall', 'fan_stall', 'black_market', 'cold_storage', 'platform_market'].map((t) => [t, '攤主']))],
  ['map_fac_diner', [9, 6], true, { diner: '老闆' }],
  ['map_fac_bar', [11, 7], true, { club_bar: '調酒師' }],
  ['map_fac_clinic', [9, 7], true, Object.fromEntries(['clinic', 'clinic_unlicensed', 'clinic_black', 'aid_clinic', 'tuning_clinic', 'sanatorium'].map((t) => [t, '醫師']))],
  ['map_fac_hotel', [9, 7], true, { hotel: '櫃台' }],
  ['map_fac_fixer', [7, 5], true, { fixer_shop: '看店的' }],
  ['map_fac_casino', [11, 7], true, { casino: '莊家' }],
  ['map_fac_theater', [11, 7], true, { theater: '售票口', basement: '售票口', livehouse: '售票口' }],
  ['map_fac_garage', [11, 7], false, Object.fromEntries(['gas_garage', 'vehicle_mod_shop', 'used_car_lot'].map((t) => [t, '技師']))],
  ['map_fac_pod', [9, 6], true, { pod_shop: '店員' }],
  ['map_fac_bath', [9, 6], true, { bathhouse: '櫃台' }],
  ['map_fac_hall', [9, 6], true, { training_site: '教練', police_station: '值班的警員' }],
  ['map_fac_chapel', [9, 6], true, { shrine: '神職的人', mission: '神職的人' }],
  ['map_fac_work', [11, 7], true, { workplace: '工頭' }],
  ['map_fac_studio', [11, 7], true, { studio: '導演' }],
]
const LANDMARK_TEMPLATES: Array<[string, boolean]> = [['map_fac_landmark_in', true], ['map_fac_landmark_out', false]]
/** 先用內建的通用小房間（map: true） */
const BUILTIN: Record<string, string> = { doll_house: '調酒師', maid_cafe: '女僕長' }
/** 不寫 map 的種類（clam_stall 是 0cr 決定 3A 新加的網內攤子，SITES 17.5 節列在這一行） */
const NO_MAP = ['transit_stop', 'notice_board', 'cash_exchange', 'landmark', 'arena', 'clam_stall', 'construct_store', 'skin_shop', 'mech_yard'] // mech_yard：fix-v014 M7，墳場拾荒者營地的整備坑，站在格子上就算到了；construct_store：0gw 補進 SITES 16.1（暫定），版面還沒畫；skin_shop：0ct 網內的皮店（SITES 17.5 節）

// ---- SITES 16.6 節：第一張表 ----

const M = ['morning', 'noon', 'afternoon']
const HOURS: Record<string, { time: string[]; weekday?: number[] }> = {
  market_stall: { time: M }, pharmacy: { time: ['dawn', ...M, 'prime'] }, gun_shop: { time: [...M, 'prime', 'late'] },
  cyber_shop: { time: M }, electronics_row: { time: M }, apparel_shop: { time: [...M, 'prime'] }, maker_direct: { time: M },
  fan_stall: { time: ['prime', 'late'], weekday: [5] }, black_market: { time: ['prime', 'late'] }, cold_storage: { time: ['late'] },
  gacha_hall: { time: [...M, 'prime', 'late'] }, pawn_shop: { time: [...M, 'prime', 'late'] }, furniture_store: { time: M },
  used_car_lot: { time: M }, sanatorium: { time: M }, studio: { time: M },
  diner: { time: ['dawn', ...M, 'prime'] }, club_bar: { time: ['prime', 'late'] }, doll_house: { time: ['prime', 'late', 'dawn'] },
  maid_cafe: { time: [...M, 'prime'] }, theater: { time: ['afternoon', 'prime'] }, basement: { time: ['afternoon', 'prime'] }, livehouse: { time: ['afternoon', 'prime'] }, casino: { time: ['prime', 'late'] },
  arena: { time: ['prime', 'late'] }, training_site: { time: [...M, 'prime'] }, cash_exchange: { time: ['prime', 'late'] },
}
/** 第一張表沒列的種類（不寫 hours，就是全天）；clam_stall 是 0cr 新加的網內攤子，網內的店不打烊（SITES 16.1 節） */
// 0if：adult_shop（成人用品店）設計書沒寫營業時段，不寫 hours（全天）
const NO_HOURS = ['construct_store', 'convenience_store', 'tape_street', 'platform_market', 'gas_garage', 'vehicle_mod_shop', 'mech_yard', 'tuning_clinic', 'clinic', 'clinic_unlicensed', 'clinic_black', 'mission', 'aid_clinic', 'pod_shop', 'hotel', 'bathhouse', 'fixer_shop', 'notice_board', 'police_station', 'transit_stop', 'shrine', 'landmark', 'workplace', 'clam_stall', 'adult_shop', 'skin_shop']

// ---- SITES 16.6 節：第二張表 ----

const PL = ['prime', 'late']
const OPEN: Array<[string, string, string, Rec]> = [
  ['b_kabuki42_hotel_slope', 'F3', 'pharmacy', {}],
  ['b_oldport_night_market', 'F3', 'market_stall', { time: [...M, ...PL] }],   // v0.1.8 C1：夜市晚上跟著開，早上照舊
  ['b_oldport_night_market', 'F4', 'black_market', { time: [...PL, 'dawn'] }],   // fix-long T2-33：蓋住洗錢規則的 20:00～05:00
  ['b_oldport_night_market', 'F5', 'cash_exchange', { time: [...PL, 'dawn'] }],
  ['b_oldport_night_market', 'F6', 'gun_shop', { time: PL }],
  ['b_oldport_warehouse', 'F8', 'gun_shop', { time: PL }],   // 0gh：熔爐的軍火檯，只開夜晚（SITES 16.1）
  ['b_kabuki42_knife_alley', 'F9', 'cyber_shop', { time: PL }],
  ['b_kabuki42_knife_alley', 'F10', 'cyber_shop', { time: PL }],
  ['b_sakuramachi_denki', 'F2', 'electronics_row', { time: [...M, 'prime', 'late'] }],
  ['b_kabuki42_knife_alley', 'F2', 'clinic_unlicensed', { time: PL }],
  ['b_kabuki42_knife_alley', 'F3', 'clinic_unlicensed', { time: PL }],
  ['b_kabuki42_knife_alley', 'F4', 'clinic_unlicensed', { time: PL }],
  ['b_kabuki42_knife_alley', 'F5', 'clinic_black', { time: PL }],
  ['b_oldport_night_market', 'F2', 'clinic_black', {}],
  ['b_hive_atrium', 'F6', 'diner', {}],
  ['b_kabuki42_lower', 'F5', 'diner', {}],
  ['br_ring_road', 'F3', 'diner', {}],
  ['b_kabuki42_mid_south', 'F5', 'casino', {}],
  ['b_sakuramachi_senbon', 'F2', 'casino', {}],
  ['b_sakuramachi_denki', 'F7', 'fan_stall', { time: [...M, 'prime'] }],
  ['b_oldport_night_market', 'F7', 'fan_stall', { time: PL }],
  ['b_under_drain_hall', 'F1', 'black_market', {}],
  ['b_under_bookstreet', 'F2', 'black_market', {}],
  ['b_kabuki42_mid_south', 'F3', 'arena', {}],
  ['b_kabuki42_upper', 'F3', 'theater', {}],
  ['b_hive_atrium', 'F1', 'fixer_shop', { time: ['dawn', 'morning', 'noon', 'prime', 'late'] }],   // 0ih：阿蓮雜貨跟著阿蓮的日程（下午她不在店裡；SITES 16.6）
]
/** 出入口兼店的三間（17.1 節）：map: false */
const ENTRANCE_SHOPS: Array<[string, string]> = [['b_kabuki42_mid_south', 'F3'], ['b_oldport_warehouse', 'F7'], ['b_kabuki42_upper', 'F3']]

/** 時段照 SEGMENT_IDS 排（資料的順序不算） */
const norm = (h: Rec | undefined): Rec | undefined => h && ({
  ...(h.time ? { time: [...h.time].sort((a: string, b: string) => SEGMENT_IDS.indexOf(a as never) - SEGMENT_IDS.indexOf(b as never)) } : {}),
  ...(h.weekday ? { weekday: [...h.weekday].sort() } : {}),
})

/** 出入口類的設施：要地的入口（site.entries[].from）、任務區域的入口、住處、車站 */
function entrances(): Array<[string, string, string]> {
  const out: Array<[string, string, string]> = []
  for (const s of C.site ?? []) for (const e of s.entries ?? []) if (e.from?.block) out.push([e.from.block, e.from.facility, `site/${s.id}`])
  for (const a of C.area ?? []) if (a.entrance?.block) out.push([a.entrance.block, a.entrance.facility, `area/${a.id}`])
  for (const r of C.residence ?? []) if (r.block && r.facility) out.push([r.block, r.facility, `residence/${r.id}`])
  for (const l of C.transit_line ?? []) for (const s of l.stops ?? []) if (s.block && s.at) out.push([s.block, s.at, `transit_line/${l.id}`])
  return out
}

const fresh = (): ReturnType<typeof makeGame>['game'] => makeGame({
  features: allFeatures(),
  content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never,
  patch: { time: { day: 3, hour: 9, minute: 0 } },
}).game
let g: ReturnType<typeof makeGame>['game']
beforeAll(() => {
  g = fresh()
})

// ===================================================================================================================

describe('不變式 2778：範本', () => {
  for (const [id, size, indoor] of [...TEMPLATES.map(([i, s, d]) => [i, s, d] as const), ...LANDMARK_TEMPLATES.map(([i, d]) => [i, [7, 5] as [number, number], d] as const)]) {
    it(`${id}：kind facility、${size[0]}×${size[1]}、${indoor ? '室內' : '戶外'}、過載入檢查、有顧店的 N 與門口 E`, () => {
      const m = maps.get(id)
      expect(m, `正式包有 ${id}`).toBeTruthy()
      expect(m!.kind).toBe('facility')
      expect(m!.size).toEqual(size)
      expect(m!.indoor).toBe(indoor)
      expect(specialMapProblems(m as never)).toEqual([])
      const first = m!.sheets[0]
      expect(first.size).toEqual(size)
      expect(first.cells.some((c: Rec) => c.mark === 'N' && c.post === 'host')).toBe(true)
      expect(first.cells.some((c: Rec) => c.mark === 'E')).toBe(true)
      // 玩家站得到顧店的人旁邊：N 的八個鄰格裡至少一格是從門口走得到的空位；客人至少有 3 個空位
      const stand = standCells(new Sheet(first, {}))
      const host = first.cells.find((c: Rec) => c.mark === 'N' && c.post === 'host')!.at as [number, number]
      expect(stand.some(([x, y]) => Math.max(Math.abs(x - host[0]), Math.abs(y - host[1])) === 1), `${id} 的 N 旁邊沒有走得到的格子`).toBe(true)
      expect(stand.length).toBeGreaterThanOrEqual(3)
    })
  }

  it('版面畫在 docs/content/FACILITY_LAYOUTS.md', () => {
    expect(existsSync(fileURLToPath(new URL('../../../docs/content/FACILITY_LAYOUTS.md', import.meta.url)))).toBe(true)
  })
})

describe('不變式 2778：每一種的 map 與 staff', () => {
  it('表裡的種類正式包都有（一種不漏；0ct 多 skin_shop，0ll-B 多 clinic_unlicensed、clinic_black，fix-v014 M7 多 mech_yard）', () => {
    const listed = [...TEMPLATES.flatMap(([, , , t]) => Object.keys(t)), ...Object.keys(BUILTIN), ...NO_MAP]
    expect(new Set(listed).size).toBe(listed.length)
    expect([...listed].sort()).toEqual([...types.keys()].sort())
  })
  for (const [id, , , ts] of TEMPLATES) {
    for (const [t, staff] of Object.entries(ts)) {
      it(`${t}：map ${id}、staff「${staff}」`, () => {
        expect(types.get(t)!.map).toBe(id)
        expect(types.get(t)!.staff).toBe(staff)
      })
    }
  }
  for (const [t, staff] of Object.entries(BUILTIN)) {
    it(`${t}：先用內建的（map: true）、staff「${staff}」`, () => {
      expect(types.get(t)!.map).toBe(true)
      expect(types.get(t)!.staff).toBe(staff)
    })
  }
  it('不寫 map 的種類沒有 map', () => {
    for (const t of NO_MAP) expect(types.get(t)!.map, t).toBeUndefined()
  })
})

describe('不變式 2779：營業時間', () => {
  it('第一張表：每一種的 hours 照表；沒列的不寫', () => {
    expect([...Object.keys(HOURS), ...NO_HOURS].sort()).toEqual([...types.keys()].sort())
    for (const [t, h] of Object.entries(HOURS)) expect(norm(types.get(t)!.hours), t).toEqual(norm(h))
    for (const t of NO_HOURS) expect(types.get(t)!.hours, t).toBeUndefined()
  })

  it('第二張表：那一間的種類對、open 照表', () => {
    for (const [b, m, type, open] of OPEN) {
      const f = facOf(b, m)
      expect(f, `${b} ${m}`).toBeTruthy()
      expect(f!.type, `${b} ${m}`).toBe(type)
      expect(norm(f!.open), `${b} ${m}`).toEqual(norm(open))
    }
  })

  it('兩張表之外的店不寫 open（照種類的預設）；網內的區的店寫全天（SITES 13.1 節「網內的店不打烊」，0ct）', () => {
    const listed = new Set(OPEN.map(([b, m]) => `${b}/${m}`))
    const net = new Set(C.district!.filter((d) => d.net === true).flatMap((d) => d.blocks as string[]))
    const extra: string[] = []
    for (const b of C.block!) {
      for (const [m, f] of Object.entries((b.facilities ?? {}) as Record<string, Rec>)) {
        if (net.has(b.id)) {
          if (types.get(f.type)?.hours !== undefined) expect(f.open, `${b.id}/${m}`).toEqual({})
          else expect(f.open, `${b.id}/${m}`).toBeUndefined()
        } else if (f.open !== undefined && !listed.has(`${b.id}/${m}`)) extra.push(`${b.id}/${m}`)
      }
    }
    expect(extra).toEqual([])
  })

  it('worldView 的營業時間字：診所「上午～下午」、刀巷的灰色診所「黃金時段～深夜」', () => {
    g.commit(arrive(g.k, g.state, 'b_kabuki42_knife_alley'))
    const v = worldView(g.k, g.state)
    expect(v.facilities.find((f) => f.marker === 'F2')!.hours).toBe('黃金時段～深夜（19:00～03:00）')
  })
})

describe('不變式 2779：出入口不開小地圖', () => {
  it('要地、任務區域、住處、車站的那一格 F 沒有小地圖', () => {
    const list = entrances()
    expect(list.length).toBeGreaterThan(50)
    const wrong = list.filter(([b, m]) => facilityRoomDef(g.k, b, m) !== null).map(([b, m, why]) => `${b}/${m}（${why}）`)
    expect(wrong).toEqual([])
  })

  it('出入口兼店的三間寫 map: false', () => {
    for (const [b, m] of ENTRANCE_SHOPS) expect(facOf(b, m)!.map, `${b} ${m}`).toBe(false)
  })
})

describe('DATA 12 節：門的 F 的鄰格（列出來給資料單看，不擋）', () => {
  it('有小地圖、街上有兩個以上走得上去的鄰格的 F', () => {
    const rows: string[] = []
    for (const b of C.block!) {
      const m = maps.get(b.map)
      if (!m) continue
      for (const sh of m.sheets) {
        const sheet = new Sheet(sh, {})
        for (const c of (sh.cells ?? []) as Rec[]) {
          if (c.mark !== 'F' || facilityRoomDef(g.k, b.id, c.id) === null) continue
          const [x, y] = c.at as [number, number]
          const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => sheet.inBounds(x + dx!, y + dy!) && sheet.walkable(x + dx!, y + dy!)).length
          if (n >= 2) rows.push(`${b.id}/${c.id}（${b.facilities?.[c.id]?.name ?? ''}）：${n} 格`)
        }
      }
    }
    console.info(`門的 F 有兩個以上走得上去的鄰格：${rows.length} 間\n${rows.join('\n')}`)
    expect(Array.isArray(rows)).toBe(true)
  })
})

describe('不變式 2779：進一間餐館', () => {
  it('西區小吃街（餐館、沒有人出沒）：帶進去就在店裡，顧店的是無名的「老闆」', () => {
    // 前面的測試在刀巷走進來時可能留下一個待回應的事件；這一條自己開一局（只改步驟，預期不變）
    const h = fresh()
    h.commit(arrive(h.k, h.state, 'b_hive_west', 'F7'))
    expect(h.state.location).toMatchObject({ block: 'b_hive_west', facility: 'F7' })
    expect(worldView(h.k, h.state).room).toMatchObject({ marker: 'F7', type: 'diner', open: true })
    expect(counterOf(h.k, h.state)!.host).toMatchObject({ name: '老闆', kind: 'staff' })
  })
})
