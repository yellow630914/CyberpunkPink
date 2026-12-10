// 驗收測試（目前會失敗）：dev/work/SPEC-0cl-sea.md 的目標。設計書沒寫、要使用者決定之後才開單的部分；工單開好、做完，搬到 tests/features/。
// 讀正式包（engine/packs/base/pack.json）。只寫「不管選哪一個選項都要成立」的目標；細節照定案的工單再補。不變式 (待編號)。
//   1. 正常玩法到得了礁石：有一塊 reef: true 的網內街區、站在上面買得到貼牆的水道圖、潛入的清單列得出它。
//   2. 42 位流竄 AI 的線，每一條至少有一條開得了的路：群落地圖上牠的門（rogue_door），或事件的 start_quest，或渡口搭話（colony_ai）有人回答。
//   3. 線開了之後第一個任務點打得開：第一點要的旗標，資料裡有東西會立它（本批 22 條的 rg_<id>_start 沒有人立）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

type Rec = Record<string, any>
const PACK_PATH = process.env.CPP_0CL_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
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

/** 五位中間人（CYBERSPACE 8.6 渡口的排除名單；牠們在「無燈海」）。 */
const MIDDLEMEN = ['ai_sovereign', 'ai_lens', 'ai_morph', 'ai_persona', 'ai_endless']

describe('0cl-spec 1 礁石到得了', () => {
  it('有一塊 reef: true 的街區：在某個區的 blocks 裡、有地圖、站在上面的設施賣貼牆的水道圖，潛入的清單列得出它', () => {
    const types = byId('facility_type')
    const maps = byId('special_map')
    const reefs = list('block').filter((b) => b.reef === true)
    expect(reefs.length, '沒有 reef: true 的街區').toBeGreaterThan(0)
    const ok = reefs.filter((b) => {
      const inDistrict = list('district').some((d) => (d.blocks ?? []).includes(b.id))
      const hasMap = maps.has(b.map)
      const chart = Object.values((b.facilities ?? {}) as Record<string, Rec>).some((f) => types.get(f.type)?.reef_chart?.reach === 'wall')
      const site = list('net_site').some((s) => s.kind === 'block' && s.block === b.id && s.when === undefined)
      return inDistrict && hasMap && chart && site
    })
    expect(ok.map((b) => b.id)).not.toEqual([])
  })
})

describe('0cl-spec 2 每一條流竄 AI 的線都有開得了的路', () => {
  const doors = new Set<string>()
  for (const m of list('special_map')) for (const n of nodes(m.sheets)) if (typeof n.rogue_door === 'string') doors.add(n.rogue_door)
  const residents = new Set<string>()
  for (const s of list('net_site')) for (const r of (s.colony?.residents ?? []) as Rec[]) residents.add(r.rogue)
  const started = new Set<string>()
  for (const e of list('event')) for (const n of nodes(e)) if (n.kind === 'start_quest' && typeof n.quest === 'string') started.add(n.quest)
  const ferryTalk = list('event').some((e) => (e.triggers ?? []).includes('colony_ai'))
  const lines = list('quest').filter((q) => q.start?.kind === 'rogue')

  it('42 條', () => expect(lines.length).toBe(42))
  for (const q of lines) {
    it(`${q.id}（${q.start.rogue}）`, () => {
      const ai = q.start.rogue as string
      const ways = [
        doors.has(ai) && residents.has(ai) ? 'door' : null,
        doors.has(ai) && MIDDLEMEN.includes(ai) ? 'lightless' : null,
        started.has(q.id) ? 'event' : null,
        ferryTalk && !MIDDLEMEN.includes(ai) ? 'ferry_talk' : null,
      ].filter(Boolean)
      expect(ways, `${q.id} 沒有任何開線的路`).not.toEqual([])
    })
  }
})

describe('0cl-spec 3 線開了之後第一個任務點打得開', () => {
  const set = new Set<string>()
  for (const [, l] of Object.entries(C)) {
    if (!Array.isArray(l)) continue
    for (const n of nodes(l)) {
      if (n.kind === 'flag' && typeof n.key === 'string' && n.value !== false) set.add(n.key.replace(/^story:/, ''))
      for (const f of (Array.isArray(n.set_flags) ? n.set_flags : []) as unknown[]) if (typeof f === 'string') set.add(f.replace(/^story:/, ''))
    }
  }
  for (const q of list('quest').filter((x) => x.start?.kind === 'rogue')) {
    it(`${q.id}：第一點要的旗標有人立`, () => {
      const first = (q.nodes ?? [])[0] as Rec | undefined
      expect(first, q.id).toBeDefined()
      const need = ((first!.requires?.flags ?? []) as string[]).filter((f) => !set.has(f))
      expect(need, `${q.id} 的第一點要 ${need.join('、')}，資料裡沒有東西立它`).toEqual([])
    })
  }
})
