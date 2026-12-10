// 驗收測試（目前會失敗）：0ew-4 委託副本大修・資料（視線的規則表、委託的新欄位、入口換到視線外、最後一段不寫遭遇、押金、補巡邏）。
// 工單：dev/work/0ew-4-data.md；視線用核心的算法（engine/src/core/grid/sight.ts 的 sees、guardSight；dev/adr/0111 第二節）。
// 讀正式包 engine/packs/base/pack.json（靜態讀，不開局）；規則表讀 engine/data（CORE_PACK）。
// 不變式（待編號）：寫在下面兩條的標題裡（正式包的入口不在視線裡；動手檢定的最後一段不寫主遭遇）。
// 重建正式包之後才會過（排在 0ew-3 之後：commission 的 validate 要先收 encounter_name、encounter_why、place）。
// 做完搬到 engine/tests/data/0ew-4-data.pack.test.ts（import 的相對路徑不變）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { SheetDef } from '../../src'
import { GUARD_SIGHT, Sheet, guardSight, sees } from '../../src'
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
const KNOWN: string[] = []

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
  it('(待編號) 委託地圖上的每一個入口，進圖那一格不在任何守衛的視線裡（換不掉的在已知清單裡）', () => {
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

  it('(待編號) 目標是動手檢定的最後一段，資料不寫主遭遇（encounter 是空陣列）', () => {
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

  it('第 1 段（找到人）：強攻正門 E3、潛行後門 E2、交涉正門 E3；兩個守衛有名字與交代；★ 在遭遇點 ①', () => {
    expect(c).toBeDefined()
    const meat = stage(1).meat
    expect(routes(meat)).toEqual(expect.arrayContaining([['assault', 'E3'], ['stealth', 'E2'], ['talk', 'E3']]))
    expect(meat.encounter).toHaveLength(2)
    expect(meat.encounter_name).toBe('欠租人找來的兩個打手')
    expect(meat.encounter_why).toContain('欠租的人找了街上的打手看門')
    expect(meat.goal === undefined || meat.goal.kind === 'fight').toBe(true)
    // 一個站在主管室門口（G1）、一個在接待區巡邏（G2 的巡邏路線在這一頁上）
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

  it('第 3 段（收走）：沒有主遭遇；★ 在牆上的保險櫃 T1，站上去威嚇一次', () => {
    const meat = stage(3).meat
    expect(meat.goal).toEqual({ kind: 'check', at: 'T1', basic: 'intimidate' })
    expect(meat.encounter ?? []).toEqual([])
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
