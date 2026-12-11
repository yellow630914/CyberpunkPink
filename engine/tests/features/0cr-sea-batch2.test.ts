// 驗收測試：內海缺口第二批（dev/work/0cr-sea-batch1.md 第五節；SPEC-0cl 決定 5、6、7、9、13，使用者 2026-12-10 全部照建議）。
// 讀正式包（engine/packs/base/pack.json）；重建資料包之前可用環境變數 CPP_0CR_PACK 指到暫存包。0ct 做完從 tests/pending/ 搬來（dev/work/0ct-sea-batch2.md、dev/adr/0115）。
// 欄位寫法照 SPEC-0cl 第二節的建議（無燈海 `colony: { deep: true, name, map }`）。
// 第一批（礁石、渡口搭話、不看標籤、第一點、三個選項、租用甲板）在 tests/features/0cr-sea-batch1.test.ts。
//   決定 9   無燈海：群落的第三種寫法（不屬於任何一軸），五位中間人的門都在它的地圖上；五條線有開線的路。
//   決定 5、6 四個群落（門町、湯屋街、標本館、後台）：一軸一個，每位非中間人的居民一扇門；入口不在城裡潛入的清單（寫 when）。
//   決定 7   牆外事件的 where：wa_ako_firstsight 只在無燈海。
//   決定 13  內海的固定地點：SITES 13 的 17 塊網內街區都在 inner_sea 裡、有地圖、潛入的清單有去處。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { AXES, MIDDLEMEN_IDS, axisOf } from '../../src/features/colony/model'

type Rec = Record<string, any>
const PACK_PATH = process.env.CPP_0CR_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const list = (kind: string): Rec[] => (Array.isArray(C[kind]) ? C[kind]! : [])
const byId = (kind: string): Map<string, Rec> => new Map(list(kind).map((e) => [e.id as string, e]))

function* nodes(v: unknown): Generator<Rec> {
  if (Array.isArray(v)) for (const x of v) yield* nodes(x)
  else if (v && typeof v === 'object') {
    yield v as Rec
    for (const x of Object.values(v)) yield* nodes(x)
  }
}
/** 一張地圖上所有居民的門（rogue_door）。 */
const doorsOf = (mapId: string | undefined): Set<string> => {
  const out = new Set<string>()
  const m = mapId ? byId('special_map').get(mapId) : undefined
  for (const n of nodes(m?.sheets)) if (typeof n.rogue_door === 'string') out.add(n.rogue_door)
  return out
}
const colonies = (): Rec[] => list('net_site').filter((s) => s.colony && typeof s.colony === 'object')
const ROGUES = list('rogue_ai')
/** NPCS 8.4 每一軸的居民數（不含中間人）：門町 11、湯屋街 7、標本館 6、後台 13。 */
const RESIDENTS: Record<string, number> = { relation: 11, sense: 7, body: 6, look: 13 }

describe('0cr 第二批 決定 9：無燈海與五位中間人', () => {
  it('有一筆無燈海（colony.deep: true），有名字、有地圖、不在城裡潛入的清單（寫 when）', () => {
    const deep = colonies().filter((s) => s.colony.deep === true)
    expect(deep.map((s) => s.id)).toHaveLength(1)
    const s = deep[0]!
    expect(String(s.colony.name ?? '')).not.toBe('')
    expect(byId('special_map').has(s.colony.map)).toBe(true)
    expect(s.when, `${s.id} 沒有 when，會出現在城裡潛入的清單`).toBeDefined()
  })

  it('無燈海的地圖上有五位中間人的門', () => {
    const s = colonies().find((x) => x.colony.deep === true)
    const doors = doorsOf(s?.colony.map)
    // MIDDLEMEN_IDS 同時列 npc_ 與 ai_ 兩種寫法；門寫的是流竄 AI 的 id，只看包裡有的那五位
    const middlemen = ROGUES.map((r) => r.id as string).filter((id) => MIDDLEMEN_IDS.includes(id))
    expect(middlemen).toHaveLength(5)
    expect(middlemen.filter((ai) => !doors.has(ai))).toEqual([])
  })

  for (const q of list('quest').filter((x) => x.start?.kind === 'rogue' && MIDDLEMEN_IDS.includes(x.start.rogue))) {
    it(`${q.id}（${q.start.rogue}）有開線的路：無燈海的門或事件的 start_quest`, () => {
      const s = colonies().find((x) => x.colony.deep === true)
      const door = doorsOf(s?.colony.map).has(q.start.rogue)
      const event = list('event').some((e) => [...nodes(e)].some((n) => n.kind === 'start_quest' && n.quest === q.id))
      expect(door || event).toBe(true)
    })
  }
})

describe('0cr 第二批 決定 5、6：四個群落', () => {
  for (const axis of AXES) {
    it(`${axis}：一個群落，地圖上有這一軸每位非中間人居民的門（${RESIDENTS[axis]} 扇），入口寫 when`, () => {
      const here = colonies().filter((s) => axisOf(s.colony.axis) === axis)
      expect(here.map((s) => s.id)).toHaveLength(1)
      const s = here[0]!
      expect(s.when, `${s.id} 沒有 when，會出現在城裡潛入的清單（設計書：只從深海三選一「去群落」進）`).toBeDefined()
      const want = ROGUES.filter((r) => axisOf(r.axis) === axis && !MIDDLEMEN_IDS.includes(r.id)).map((r) => r.id as string)
      expect(want).toHaveLength(RESIDENTS[axis]!)
      const doors = doorsOf(s.colony.map)
      expect(want.filter((ai) => !doors.has(ai))).toEqual([])
    })
  }

  it('37 位非中間人的居民都有一扇門', () => {
    const all = new Set<string>()
    for (const s of colonies()) if (s.colony.deep !== true && s.colony.wall !== true) for (const d of doorsOf(s.colony.map)) all.add(d)
    const missing = ROGUES.filter((r) => !MIDDLEMEN_IDS.includes(r.id) && !all.has(r.id)).map((r) => r.id)
    expect(missing).toEqual([])
  })
})

describe('0cr 第二批 決定 7：牆外事件的 where', () => {
  it('wa_ako_firstsight（第一次進無燈海）只在無燈海：where.site 是無燈海那一筆', () => {
    const s = colonies().find((x) => x.colony.deep === true)
    const e = byId('event').get('wa_ako_firstsight')
    expect(e).toBeDefined()
    expect(s).toBeDefined()
    expect(e!.where?.site).toBe(s!.id)
  })
})

describe('0cr 第二批 決定 13：內海的固定地點', () => {
  it('inner_sea 至少 17 塊（SITES 13：港灣以外的大街、樂園島、前台與暗礁兩個老據點），每一塊有地圖、潛入的清單有一筆去處（kind block）', () => {
    const sea = byId('district').get('inner_sea')
    expect(sea).toBeDefined()
    const blocks = (sea!.blocks ?? []) as string[]
    expect(blocks.length).toBeGreaterThanOrEqual(17)
    const B = byId('block')
    const maps = byId('special_map')
    for (const b of blocks) {
      expect(maps.has(B.get(b)?.map), `${b} 沒有地圖`).toBe(true)
      expect(list('net_site').some((s) => s.kind === 'block' && s.block === b), `${b} 潛入的清單沒有去處`).toBe(true)
    }
  })
})
