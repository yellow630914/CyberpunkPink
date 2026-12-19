// 驗收測試：0ew-4 委託副本大修・資料（視線的規則表、委託的新欄位、入口換到視線外、最後一段不寫遭遇、押金、補巡邏）。
// 工單：dev/work/0ew-4-data.md；視線用核心的算法（engine/src/core/grid/sight.ts 的 sees、guardSight；dev/adr/0111 第二節）。
// 讀正式包 engine/packs/base/pack.json（靜態讀，不開局）；規則表讀 engine/data（CORE_PACK）。
// 不變式 3044～3046：寫在下面兩條的標題裡（正式包的入口不在視線裡；動手檢定的最後一段不寫主遭遇）。
// 重建正式包之後才會過（排在 0ew-3 之後：commission 的 validate 要先收 encounter_name、encounter_why、place）。
// 0ew-4 完成：已從 tests/pending 搬到 engine/tests/features/0ew-4-data.pack.test.ts（import 的相對路徑不變）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { SheetDef } from '../../src'
import { GUARD_SIGHT, Sheet, guardSight, pickSpot, sees } from '../../src'
import { CORE_PACK } from '../../data'
import { FIELD_TABLES } from '../../data/schemas'
import { runCli } from '../../scripts/check-pack'

vi.setConfig({ testTimeout: 300_000 })

type Rec = Record<string, any>
type Pt = [number, number]

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const MAPS = new Map((FORMAL.content.special_map ?? []).map((m) => [m.id as string, m]))
const COMMISSIONS = FORMAL.content.commission ?? []

/**
 * 換不掉的入口（0ew-4 第 2 節：全部入口都在視線裡、照舊用第一個的那幾組）。0ew-4 填：一組一行「<委託 id> 第 N 段 <入口>」，
 * 而且和轉換器記的 approx「第 N 階段 <圖> 的入口都在守衛的視線裡（換不掉）」一條對一條（回報裡列出）。
 */
const KNOWN: string[] = [
  // 整張圖只有一個入口、入口一進來就在 G1 的視線裡（map_st_forge 的 f1：大門 E1 (5,8)，G1 (2,5)，斜 3 格，LAYOUTS 的要地圖頁，不是 COMMISSION_MAPS 的）：
  // 轉換器記 approx「第 5 階段 map_st_forge 的入口都在守衛的視線裡（換不掉）」。圖頁在 LAYOUTS.md（0ez 的範圍）。
  'fc_chrome_c_photo 第 5 段 E1',
  // map_parking 的 b2：只有電梯 E1 (12,7)，G1 電梯口 (10,6) 就在兩格外；轉換器記 approx「第 3 階段 map_parking 的入口都在守衛的視線裡（換不掉）」。
  'fc_starbelle_c_ledger 第 3 段 E1',
  // 0km 之後新增的（0kp 補登；入口都在視線裡、換不掉，第 1 條與第 2 條是轉換器的 approx「入口都在守衛的視線裡（換不掉）」，後三條是 COMMISSION_TEMPLATES 手寫的 c_ 委託）：
  // map_rooftop 的 roof：三個入口 E1 (8,2)、E2 (10,4) 都在停機坪 G1 (7,5) 站崗 3 格內，E3 (3,8) 在巡邏的樓梯間 G2 (2,6) 2 格內，三個都被看到。畫面頁在 LAYOUTS.md（0ez 的範圍）。
  'end_fest_c_loosen 第 4 段 E1',
  'c_drone_nest 第 1 段 E1',
  'c_drone_nest 第 2 段 E2',
  // map_parking 的 b2：只有電梯 E1，和上面 fc_starbelle_c_ledger 同一張圖（G1 電梯口在兩格外）。
  'end_gavel_c_buy 第 2 段 E1',
  'c_escort_engineer 第 2 段 E1',
]

/**
 * 有兩個以上 G、卻暫時不補巡邏的頁（0ew-4 第 5 節：docs/content/LAYOUTS.md 的正式版面等 0ez 提交後再改）。0ew-4 填：「<地圖 id>/<圖頁 id>」，回報裡列出原因。
 */
const PATROL_LATER: string[] = []

/** 這一段的地圖頁 */
function sheetOf(meat: Rec): SheetDef | undefined {
  const map = MAPS.get(meat.map)
  if (!map) return undefined
  return (meat.sheet === undefined ? map.sheets[0] : map.sheets.find((s: Rec) => s.id === meat.sheet)) as SheetDef | undefined
}

/**
 * 這一段的守衛站在哪（照 0ew-3 的分站：崗位一人；遭遇有兩個以上的人、而且另有帶巡邏路線的 G，第二個人去那裡）。
 * 沒有遭遇（encounter 空的）沒有守衛。崗位用站崗的距離，巡邏的看起點、用巡邏的距離；一律照白天、不黑暗算（和 0ew-3 的生成與載入警告同一個標準）。
 */
function guardsOf(def: SheetDef, meat: Rec): Array<{ id: string; at: Pt; range: number }> {
  const n = Array.isArray(meat.encounter) ? meat.encounter.length : 0
  if (n === 0) return []
  const gs = (def.cells ?? []).filter((c) => c.mark === 'G')
  const post = meat.post !== undefined ? gs.find((c) => c.id === meat.post) : gs[0]
  if (!post) return []
  const dark = false
  const out = [{ id: post.id, at: post.at as Pt, range: guardSight(undefined, { patrol: false, dark }) }]
  const patrols = new Set((def.patrols ?? []).map((p) => p.guard))
  const walker = n >= 2 ? gs.find((c) => c.id !== post.id && patrols.has(c.id)) : undefined
  if (walker) out.push({ id: walker.id, at: walker.at as Pt, range: guardSight(undefined, { patrol: true, dark }) })
  return out
}

const meatStages = (c: Rec): Array<{ n: number; meat: Rec; last: boolean }> =>
  (c.stages as Rec[]).map((st, i) => ({ n: i + 1, meat: st.faces?.meat as Rec, last: i === c.stages.length - 1 })).filter((x) => !!x.meat)

describe('0ew-4：視線的規則表與欄位表', () => {
  it('explore_rule/default：站崗 3、巡邏 2、黑暗減 1（和核心的 GUARD_SIGHT 一樣）', () => {
    const rows = (CORE_PACK.content.explore_rule ?? []) as Rec[]
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: 'default', name: '探索規則', sight_post: GUARD_SIGHT.post, sight_patrol: GUARD_SIGHT.patrol, sight_dark: GUARD_SIGHT.dark })
  })

  it('欄位表：explore_rule 有；commission 收 encounter_name、encounter_why、place', () => {
    expect(FIELD_TABLES.explore_rule).toBeDefined()
    const text = JSON.stringify(FIELD_TABLES.commission)
    for (const key of ['encounter_name', 'encounter_why', 'place']) expect(text, key).toContain(`"${key}"`)
  })
})

describe('0ew-4：正式包的委託', () => {
  it('不變式 3044：委託地圖上的每一個入口，進圖那一格不在任何守衛的視線裡（換不掉的在已知清單裡）', () => {
    const seen: string[] = []
    for (const c of COMMISSIONS) {
      for (const { n, meat } of meatStages(c)) {
        const def = sheetOf(meat)
        if (!def) continue
        const sheet = new Sheet(def)
        const guards = guardsOf(def, meat)
        const entries = [...new Set((meat.branches as Rec[]).map((b) => b.entry).filter((e): e is string => typeof e === 'string'))]
        for (const e of entries) {
          const cell = (def.cells ?? []).find((x) => x.id === e)
          if (!cell) continue
          const by = guards.filter((g) => sees(sheet, g.at, cell.at as Pt, g.range)).map((g) => g.id)
          if (by.length > 0) seen.push(`${c.id} 第 ${n} 段 ${e}`)
        }
      }
    }
    expect(seen.filter((s) => !KNOWN.includes(s))).toEqual([])
    // 已知清單不能有過時的（換掉了就從清單拿掉）
    expect(KNOWN.filter((s) => !seen.includes(s))).toEqual([])
  })

  it('不變式 3045：目標是動手檢定的最後一段，資料不寫主遭遇（encounter 是空陣列）', () => {
    const bad: string[] = []
    let count = 0
    for (const c of COMMISSIONS) {
      for (const { n, meat, last } of meatStages(c)) {
        if (!last || meat.goal?.kind !== 'check') continue
        count++
        if (Array.isArray(meat.encounter) && meat.encounter.length > 0) bad.push(`${c.id} 第 ${n} 段：${JSON.stringify(meat.encounter)}`)
      }
    }
    expect(count).toBeGreaterThan(0)
    expect(bad).toEqual([])
  })

  it('委託用的地圖頁（fits 不是空的）有兩個以上 G 的，都有巡邏路線，而且巡邏的不是第一個 G', () => {
    const bad: string[] = []
    for (const m of MAPS.values()) {
      if (!Array.isArray(m.fits) || m.fits.length === 0) continue
      for (const s of m.sheets as SheetDef[]) {
        const gs = (s.cells ?? []).filter((c) => c.mark === 'G')
        if (gs.length < 2 || PATROL_LATER.includes(`${m.id}/${s.id}`)) continue
        const ok = (s.patrols ?? []).some((p) => p.guard !== gs[0]!.id && gs.some((g) => g.id === p.guard))
        if (!ok) bad.push(`${m.id}/${s.id}`)
      }
    }
    expect(bad).toEqual([])
  })
})

describe('0ew-4：押金（fx_lian_c_1a；設計稿 3.10 節）', () => {
  const c = COMMISSIONS.find((x) => x.id === 'fx_lian_c_1a')!
  const stage = (n: number) => c.stages[n - 1].faces as Rec
  const routes = (meat: Rec) => (meat.branches as Rec[]).map((b) => [b.kind, b.entry])

  it('第 1 段（找到人）：0la-C 起在倉庫（不再是小辦公室）；三條路各有入口、兩個守衛有名字與交代；★ 在遭遇點 ①', () => {
    expect(c).toBeDefined()
    const meat = stage(1).meat
    expect(meat.map).toBe('map_warehouse')
    expect(routes(meat)).toEqual(expect.arrayContaining([['assault', 'E1'], ['stealth', 'E2'], ['talk', 'E3']]))
    expect(meat.encounter).toHaveLength(2)
    expect(meat.encounter_name).toBe('欠租人找來看門的人')
    expect(meat.encounter_why).toContain('欠租的人找了街上的野良看門')
    expect(meat.goal === undefined || meat.goal.kind === 'fight').toBe(true)
    // 一個站在二樓樓梯口（G1）、一個在卸貨區巡邏（G2 的巡邏路線在這一頁上）
    const def = sheetOf(meat)!
    expect(meat.post === undefined || meat.post === 'G1').toBe(true)
    expect((def.patrols ?? []).some((p) => p.guard === 'G2')).toBe(true)
  })

  it('第 2 段（上門）：現實同上三條路或內海；★ 在主管室的辦公桌 T2', () => {
    const faces = stage(2)
    expect(faces.net).toBeDefined()
    expect(routes(faces.meat)).toEqual(expect.arrayContaining([['assault', 'E3'], ['stealth', 'E2'], ['talk', 'E3']]))
    expect(faces.meat.goal?.at).toBe('T2')
  })

  it('「門禁密碼」：第 1 段內海面給、開路型，效果是第 2 段接管主管室（office 圖的 c 區）——引擎沒有「開某一扇門」，用最接近的 controls', () => {
    expect((stage(1).net as Rec).gives).toBe('door_code')
    expect((c.links as Rec).door_code).toEqual({ type: 'open', name: '門禁密碼', effect: { stage: 2, controls: ['office:c'] } })
  })

  it('第 3 段（收走）：沒有主遭遇；★ 在牆上的保險櫃 T1，站上去撬開它（機械；0hz：沒有人在場，不用威嚇）', () => {
    const meat = stage(3).meat
    expect(meat.goal).toEqual({ kind: 'check', at: 'T1', basic: 'mechanics' })
    expect(meat.encounter ?? []).toEqual([])
  })
})

describe('0ew-4：不變式 3046：潛行與交涉的路走得到 ★（守衛站著擋路）', () => {
  /**
   * 0ew-3 第五節第 6 點：潛行、交涉過了不必打，但核心的走格規則不讓人走進守衛站的格子；★ 在守衛擋路那一格的後面時，潛行的人走不到。
   * reach.ts 只算「入口走得到崗」，沒算「守衛擋路時走不走得到 ★」，所以資料檢查補在這裡：這一段每一條潛行、交涉的入口，
   * 把這一段站崗的守衛站的那一格當成牆（巡邏的人會走開，不算；上鎖的門算過得去）還走得到 ★（同一張圖頁上的 ★；★ 在別張圖頁的不查）。
   * ★ 的算法照 commission/goal.ts 的 starOf：reach、check 是 goal.at；take 先是 goal.at；scene 是 goal.at 或第一個 T；其餘（打倒守衛）是核心 pickSpot 選的遭遇點。
   */
  const starOn = (map: Rec, def: SheetDef, meat: Rec, guards: Array<{ at: Pt }>): Pt | undefined => {
    const goal = (meat.goal ?? { kind: 'fight' }) as Rec
    const cell = (id: string) => (def.cells ?? []).find((c) => c.id === id)?.at as Pt | undefined
    switch (goal.kind) {
      case 'reach': case 'check': case 'take': return typeof goal.at === 'string' ? cell(goal.at) : undefined
      case 'scene': return typeof goal.at === 'string' ? cell(goal.at) : ((def.cells ?? []).find((c) => c.mark === 'T')?.at as Pt | undefined)
      default: {
        const post = guards[0]
        if (!post) return undefined
        const spot = pickSpot(map.sheets as SheetDef[], new Sheet(def), post.at)
        return spot && (def.spots ?? []).some((s) => s.id === spot.id) ? (spot.at as Pt) : undefined
      }
    }
  }

  it('每一段的潛行、交涉：把守衛站的格子擋住，從入口還走得到 ★', () => {
    const bad: string[] = []
    let checked = 0
    for (const c of COMMISSIONS) {
      for (const { n, meat } of meatStages(c)) {
        const def = sheetOf(meat)
        if (!def) continue
        const guards = guardsOf(def, meat)
        if (guards.length === 0) continue
        const star = starOn(MAPS.get(meat.map)!, def, meat, guards)
        if (!star) continue
        const sheet = new Sheet(def)
        // 站崗的人一直擋在那一格；巡邏的人（第二個）會走開，不算擋路
        const blocked = new Set([guards[0]!].map((g) => `${g.at[0]},${g.at[1]}`))
        const pass = (x: number, y: number) => !blocked.has(`${x},${y}`) && (sheet.walkable(x, y) || !!sheet.traitsAt(x, y).locked)
        for (const b of meat.branches as Rec[]) {
          if (b.kind !== 'stealth' && b.kind !== 'talk') continue
          const e = (def.cells ?? []).find((x) => x.id === b.entry)
          if (!e) continue
          checked++
          if (!sheet.findPath({ x: e.at[0], y: e.at[1] }, { x: star[0], y: star[1] }, pass)) bad.push(`${c.id} 第 ${n} 段 ${b.kind} 入口 ${b.entry} → ★ (${star.join(',')})`)
        }
      }
    }
    expect(checked).toBeGreaterThan(0)
    expect(bad).toEqual([])
  })
})

describe('0ew-4：check-pack', () => {
  it('正式包（--mode base）0 個錯誤', () => {
    const engine = fileURLToPath(new URL('../../', import.meta.url))
    const r = runCli(['--mode', 'base', '--compact', fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))], engine)
    const report = JSON.parse(r.stdout) as { errorCount: number; errors: Array<{ msg: string }> }
    expect(report.errors.map((e) => e.msg)).toEqual([])
    expect(report.errorCount).toBe(0)
  })
})
