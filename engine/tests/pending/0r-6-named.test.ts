// 驗收測試：dev/work/0r-6-named.md（cpp-data）。0r 設施的小地圖：名店手畫的 8 張、有人出沒的地標、出沒表的「顧店」、中間人在店裡的時段（D17）。
// 使用者 2026-12-09 定案；dev/adr/0081；不變式 2780。規格：SITES 17.1、17.5、17.6、17.7 節；NPCS 14.1 節（站位欄、中間人在店裡的時段）。
// 讀正式包（engine/packs/base/pack.json），不開局。0r-5 的範本、0r-6 的名店與出沒表進包之前這裡會紅。
// 做完搬到 engine/tests/data/0r-6-named.test.ts。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SEGMENT_IDS, Sheet, specialMapProblems, standCells } from '../../src'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const C = FORMAL.content
const maps = new Map<string, Rec>(C.special_map!.map((m) => [m.id as string, m]))
const types = new Map<string, Rec>(C.facility_type!.map((t) => [t.id as string, t]))
const blocks = new Map<string, Rec>(C.block!.map((b) => [b.id as string, b]))
const facOf = (block: string, marker: string): Rec | undefined => blocks.get(block)?.facilities?.[marker]
/** 這一間有沒有小地圖（SITES 17.2 節「誰用哪一張」：那一間的 map 先，再看種類的；字串或 true 才有） */
const hasRoom = (block: string, marker: string): boolean => {
  const f = facOf(block, marker)
  if (!f) return false
  const m = f.map !== undefined ? f.map : types.get(f.type)?.map
  return m === true || typeof m === 'string'
}

// ---- SITES 17.6 節 ----

const NAMED: Array<[string, string, string, string]> = [
  ['b_hive_atrium', 'F1', '阿蓮雜貨', 'map_fac_p_lian'],
  ['b_kabuki42_mid_north', 'F1', '半夢', 'map_fac_p_hanmu'],
  ['b_sakuramachi_theater', 'F4', '白手套', 'map_fac_p_white_gloves'],
  ['b_crown_garden', 'F1', '久我的長椅', 'map_fac_p_kuga_bench'],
  ['b_oldport_pier', 'F1', '海棠樓', 'map_fac_p_haitang'],
  ['b_glass_shore_villas', 'F1', '製作人的別墅', 'map_fac_p_vivian_villa'],
  ['b_rustbelt_rose_station', 'F1', '瑪拉的卡車', 'map_fac_p_mara_truck'],
  ['b_under_bookstreet', 'F1', '探員的書店', 'map_fac_p_eliza_books'],
]
const LANDMARK_MAPS = ['map_fac_landmark_in', 'map_fac_landmark_out']

/** 出入口類的設施（要地的入口、任務區域的入口、住處、車站）：沒有小地圖 */
function entranceSet(): Set<string> {
  const out = new Set<string>()
  for (const s of C.site ?? []) for (const e of s.entries ?? []) if (e.from?.block) out.add(`${e.from.block}/${e.from.facility}`)
  for (const a of C.area ?? []) if (a.entrance?.block) out.add(`${a.entrance.block}/${a.entrance.facility}`)
  for (const r of C.residence ?? []) if (r.block && r.facility) out.add(`${r.block}/${r.facility}`)
  for (const l of C.transit_line ?? []) for (const s of l.stops ?? []) if (s.block && s.at) out.add(`${s.block}/${s.at}`)
  return out
}
/** 出沒表寫了「街區＋標記」的那幾間（標記查得到的） */
function hauntedSet(): Set<string> {
  const out = new Set<string>()
  for (const n of C.npc ?? []) for (const h of n.haunts ?? []) if (h.block && h.facility && facOf(h.block, h.facility)) out.add(`${h.block}/${h.facility}`)
  return out
}
const matches = (h: Rec, seg: string, wd: number): boolean => (!h.time || h.time.includes(seg)) && (!h.weekday || h.weekday.includes(wd))

// ===================================================================================================================

describe('不變式 2780：名店的 8 張', () => {
  for (const [b, m, name, id] of NAMED) {
    it(`${b} ${m}（${name}）：map ${id}，kind facility，過載入檢查，有顧店的 N`, () => {
      const f = facOf(b, m)
      expect(f, `${b} ${m}`).toBeTruthy()
      expect(f!.map).toBe(id)
      const map = maps.get(id)
      expect(map, `正式包有 ${id}`).toBeTruthy()
      expect(map!.kind).toBe('facility')
      expect(specialMapProblems(map as never)).toEqual([])
      expect(map!.sheets[0].cells.some((c: Rec) => c.mark === 'N' && c.post === 'host')).toBe(true)
      // 玩家站得到顧店的人旁邊（同 0r-5 的範本）
      const first = map!.sheets[0]
      const stand = standCells(new Sheet(first, {}))
      const host = first.cells.find((c: Rec) => c.mark === 'N' && c.post === 'host')!.at as [number, number]
      expect(stand.some(([x, y]) => Math.max(Math.abs(x - host[0]), Math.abs(y - host[1])) === 1), `${id} 的 N 旁邊沒有走得到的格子`).toBe(true)
    })
  }

  it('海棠樓三張圖（1F 茶座、2F 包廂、3F 帳房），樓梯接得到每一張', () => {
    const map = maps.get('map_fac_p_haitang')!
    expect(map.sheets).toHaveLength(3)
    const seen = new Set<string>([map.sheets[0].id])
    for (let changed = true; changed;) {
      changed = false
      for (const s of map.sheets) {
        if (!seen.has(s.id)) continue
        for (const l of s.links ?? []) if (!seen.has(l.to)) { seen.add(l.to); changed = true }
      }
    }
    expect([...seen].sort()).toEqual(map.sheets.map((s: Rec) => s.id).sort())
  })

  it('每一間的曲子現在全部空著（SITES 17.7 節）', () => {
    const withBgm: string[] = []
    for (const b of C.block!) for (const [m, f] of Object.entries((b.facilities ?? {}) as Record<string, Rec>)) if (f.bgm !== undefined) withBgm.push(`${b.id}/${m}`)
    expect(withBgm).toEqual([])
  })
})

describe('不變式 2780：地標', () => {
  it('有人出沒的地標（不是出入口）用地標範本、staff: false', () => {
    const ent = entranceSet()
    const list = [...hauntedSet()].filter((k) => !ent.has(k)).filter((k) => { const [b, m] = k.split('/') as [string, string]; return facOf(b, m)!.type === 'landmark' })
    // 現在是 37 間；出沒表改了會變，只擋「整批沒寫」
    expect(list.length).toBeGreaterThanOrEqual(30)
    const wrong = list.filter((k) => { const [b, m] = k.split('/') as [string, string]; const f = facOf(b, m)!; return !LANDMARK_MAPS.includes(f.map) || f.staff !== false })
    expect(wrong).toEqual([])
  })

  it('出入口的地標、沒有人出沒的地標不寫 map', () => {
    const haunted = hauntedSet()
    const ent = entranceSet()
    const wrong: string[] = []
    for (const b of C.block!) {
      for (const [m, f] of Object.entries((b.facilities ?? {}) as Record<string, Rec>)) {
        if (f.type !== 'landmark') continue
        const k = `${b.id}/${m}`
        if ((ent.has(k) || !haunted.has(k)) && f.map !== undefined && f.map !== false) wrong.push(k)
      }
    }
    expect(wrong).toEqual([])
  })
})

describe('不變式 2780：出沒表的「顧店」', () => {
  it('post 只有 host，只寫在「街區＋標記」而且那一間有小地圖的列上；至少有一列', () => {
    let n = 0
    const wrong: string[] = []
    for (const npc of C.npc ?? []) {
      for (const h of npc.haunts ?? []) {
        if (h.post === undefined) continue
        n += 1
        if (h.post !== 'host') wrong.push(`${npc.id}：post ${h.post}`)
        else if (!h.block || !h.facility || !hasRoom(h.block, h.facility)) wrong.push(`${npc.id}：${h.block ?? '?'}/${h.facility ?? '?'} 沒有小地圖`)
      }
    }
    expect(wrong).toEqual([])
    expect(n).toBeGreaterThan(0)
  })

  it('同一間、同一個時段（每個星期幾）最多一位寫顧店', () => {
    const hosts = new Map<string, Set<string>>()
    for (const npc of C.npc ?? []) {
      for (const h of npc.haunts ?? []) {
        if (h.post !== 'host') continue
        for (let wd = 0; wd < 7; wd++) {
          for (const seg of SEGMENT_IDS) {
            if (!matches(h, seg, wd)) continue
            const k = `${h.block}/${h.facility} 星期${wd} ${seg}`
            hosts.set(k, (hosts.get(k) ?? new Set()).add(npc.id))
          }
        }
      }
    }
    const crowded = [...hosts].filter(([, s]) => s.size > 1).map(([k, s]) => `${k}：${[...s].join('、')}`)
    expect(crowded).toEqual([])
  })
})

describe('不變式 2780：中間人在自己店裡的時段（D17）', () => {
  it('8 位中間人：每天期望至少 4 個時段在自己的店裡（權重算、七天平均）', () => {
    const npcs = new Map<string, Rec>((C.npc ?? []).map((n) => [n.id as string, n]))
    const shopOf = new Map<string, string>()
    for (const b of C.block!) for (const [m, f] of Object.entries((b.facilities ?? {}) as Record<string, Rec>)) if (f.npc) shopOf.set(f.npc, `${b.id}/${m}`)
    const rows: string[] = []
    expect(C.fixer ?? []).toHaveLength(8)
    for (const fx of C.fixer ?? []) {
      const npc = npcs.get(fx.npc)
      const shop = shopOf.get(fx.npc)
      expect(npc, fx.id).toBeTruthy()
      expect(shop, `${fx.id} 的店`).toBeTruthy()
      let total = 0
      for (let wd = 0; wd < 7; wd++) {
        for (const seg of SEGMENT_IDS) {
          const opts = (npc!.haunts ?? []).filter((h: Rec) => matches(h, seg, wd))
          const all = opts.reduce((a: number, h: Rec) => a + (h.weight ?? 1), 0)
          const inShop = opts.filter((h: Rec) => `${h.block}/${h.facility}` === shop).reduce((a: number, h: Rec) => a + (h.weight ?? 1), 0)
          if (all > 0) total += inShop / all
        }
      }
      const perDay = total / 7
      if (perDay < 4 - 1e-9) rows.push(`${fx.id}（${fx.npc}）：${perDay.toFixed(2)}`)
    }
    expect(rows).toEqual([])
  })
})
