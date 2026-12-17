// 探針（盤點）：0ka「店單列了、街區圖上卻找不到門」（dev/adr/0123）。正式包（engine/packs/base/pack.json）每一塊街區，
// 只靠視野（Sheet.visibleFrom，半徑是圖的 sightOf，不算照明；也不算 0ka 的「門算看過」）時：
//   - 到了就看得到嗎：從任何一個進來的地方（出口 E、車站）站上去、還沒走，都看不到的（每個入口看得到的取聯集，是下限）；
//   - 穿過整塊之後：每一個進來的地方走到其他每一個（路過不踩別的 F），所有路線一路上看過的格子合起來仍看不到的；
// 店單上哪些門看不到，連同它是不是中間人的店、要地入口、區域入口、車站、任務會去的地方。
// 店單對版面、內容的引用對不對得上是 engine/tests/features/0ka-doors.test.ts ① 驗（0 處對不上）。
// 只讀不寫：不改 engine/src。PROBE_OUT=<檔案路徑> npx vitest run tests/probe/0ka-doors.probe.test.ts 寫成清單；沒設時只算不寫。

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { SheetDef } from '../../src/core'
import { Sheet, sightOf } from '../../src/core'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const C = FORMAL.content
const OUT = process.env.PROBE_OUT

const MAPS = new Map((C.special_map ?? []).map((m) => [m.id as string, m]))
const BLOCKS = C.block ?? []
const DISTRICTS = new Map((C.district ?? []).map((d) => [d.id as string, d]))
const facs = (b: Rec): Record<string, Rec> => (b.facilities && typeof b.facilities === 'object' ? b.facilities : {})
const sheetOf = (b: Rec): SheetDef | undefined => MAPS.get(b.map)?.sheets?.[0] as SheetDef | undefined

/** 一份內容裡每一個同時寫了 block 與 facility（字串）的物件，連同路徑。 */
function* refs(v: unknown, path: string): Generator<{ path: string; block: string; facility: string }> {
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) yield* refs(v[i], `${path}/${i}`); return }
  if (!v || typeof v !== 'object') return
  const r = v as Rec
  if (typeof r.block === 'string' && typeof r.facility === 'string') yield { path, block: r.block, facility: r.facility }
  for (const [k, x] of Object.entries(r)) yield* refs(x, `${path}/${k}`)
}

/** 重要的門：中間人的店、要地入口、區域入口、車站、任務會叫人去的那一格。 */
function tagsOf(): Map<string, Set<string>> {
  const t = new Map<string, Set<string>>()
  const add = (block: string, marker: string, tag: string): void => { const k = `${block}:${marker}`; t.set(k, (t.get(k) ?? new Set()).add(tag)) }
  const fixerNpc = new Set((C.fixer ?? []).map((f) => f.npc as string))
  for (const b of BLOCKS) for (const [m, f] of Object.entries(facs(b))) if (typeof f.npc === 'string' && fixerNpc.has(f.npc)) add(b.id, m, '中間人的店')
  for (const s of C.site ?? []) for (const e of s.entries ?? []) if (typeof e.from?.block === 'string' && typeof e.from?.facility === 'string') add(e.from.block, e.from.facility, `要地入口：${s.name}`)
  for (const a of C.area ?? []) if (typeof a.entrance?.block === 'string' && typeof a.entrance?.facility === 'string') add(a.entrance.block, a.entrance.facility, `區域入口：${a.name}`)
  for (const l of C.transit_line ?? []) for (const s of l.stops ?? []) if (typeof s.block === 'string' && typeof s.at === 'string') add(s.block, s.at, '車站')
  for (const q of C.quest ?? []) for (const r of refs(q, q.id)) add(r.block, r.facility, '任務')
  return t
}

interface Hidden { block: string; name: string; district: string; marker: string; facility: string; tags: string[] }

function fogAudit(): { arrival: Hidden[]; through: Hidden[]; blocks: number; doors: number } {
  const tags = tagsOf()
  const stops = new Map<string, Set<string>>()
  for (const l of C.transit_line ?? []) for (const s of l.stops ?? []) if (typeof s.block === 'string' && typeof s.at === 'string') stops.set(s.block, (stops.get(s.block) ?? new Set()).add(s.at))
  const arrival: Hidden[] = []
  const through: Hidden[] = []
  let doors = 0
  for (const b of BLOCKS) {
    const def = sheetOf(b)
    if (!def) continue
    const sheet = new Sheet(def)
    const r = sightOf(def)
    const ins = [...Object.keys(b.exits ?? {}), ...(stops.get(b.id) ?? [])].map((id) => sheet.marker(id)).filter((m): m is NonNullable<typeof m> => !!m)
    const doorAt = new Map(Object.keys(facs(b)).map((m) => [m, sheet.marker(m)?.at]))
    doors += doorAt.size
    const seenArrive = new Set<string>()
    const seenThrough = new Set<string>()
    for (const a of ins) {
      for (const key of sheet.visibleFrom({ x: a.at[0], y: a.at[1] }, r)) { seenArrive.add(key); seenThrough.add(key) }
      for (const z of ins) {
        if (z === a) continue
        // 路過不進店：不踩別的 F（world 的尋路也繞開有小地圖的店門）；繞不過就照可以走的格子
        const avoid = (x: number, y: number): boolean => sheet.walkable(x, y) && (sheet.kindAt(x, y) !== 'facility' || (x === z.at[0] && y === z.at[1]))
        const path = sheet.findPath({ x: a.at[0], y: a.at[1] }, { x: z.at[0], y: z.at[1] }, avoid) ?? sheet.findPath({ x: a.at[0], y: a.at[1] }, { x: z.at[0], y: z.at[1] }) ?? []
        for (const p of path) for (const key of sheet.visibleFrom(p, r)) seenThrough.add(key)
      }
    }
    for (const [m, at] of doorAt) {
      if (!at) continue
      const key = `${at[0]},${at[1]}`
      const h: Hidden = { block: b.id, name: b.name, district: DISTRICTS.get(b.district)?.name ?? b.district, marker: m, facility: facs(b)[m]!.name, tags: [...(tags.get(`${b.id}:${m}`) ?? [])] }
      if (!seenArrive.has(key)) arrival.push(h)
      if (!seenThrough.has(key)) through.push(h)
    }
  }
  return { arrival, through, blocks: BLOCKS.length, doors }
}

describe('0ka 盤點：迷霧下看不到的門', () => {
  it('只靠視野，到了、或穿過整塊街區時看不到的門（寫檔；不驗）', () => {
    const a = fogAudit()
    expect(a.blocks).toBeGreaterThan(0)
    if (!OUT) return
    const line = (h: Hidden): string => `| ${h.district} | ${h.name}（${h.block}） | ${h.marker} | ${h.facility} | ${h.tags.join('、') || '—'} |`
    const byBlock = (list: Hidden[]): number => new Set(list.map((h) => h.block)).size
    writeFileSync(OUT, [
      `# 0ka 盤點：只靠視野時看不到的門`,
      '',
      `正式包 ${a.blocks} 塊街區（含網內的公開區）、店單上共 ${a.doors} 間。`,
      '',
      `## 到了（還沒走）：從任何一個出口或車站進來都看不到的 ${a.arrival.length} 間，分在 ${byBlock(a.arrival)} 塊`,
      '',
      '| 區 | 街區 | 標記 | 設施 | 重要 |', '|---|---|---|---|---|', ...a.arrival.map(line),
      '',
      `## 走遍每一條「入口到入口」的路之後仍看不到的 ${a.through.length} 間，分在 ${byBlock(a.through)} 塊（只有一個入口的街區等於上一節）`,
      '',
      '| 區 | 街區 | 標記 | 設施 | 重要 |', '|---|---|---|---|---|', ...a.through.map(line),
      '',
    ].join('\n'))
  })
})
