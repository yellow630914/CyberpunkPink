// 0ct 併入的 0i1 ②③（dev/work/0ct-sea-batch2.md、dev/adr/0115）：
// ③ 「有接入艙的店」照路網上的遠近排：核心掛點 route.hops（world 回答：現實的城市路網，雙向、廣度優先、最少塊數）；dive 的 diveSpots 照它排，網內的街區不列。
// ② 潛入中改化身（commit:deck.avatar）放行。
// 讀正式包（engine/packs/base/pack.json）；重建資料包之前可用環境變數 CPP_0CR_PACK 指到暫存包。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import type { GameState } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { DIVE_ALLOW, diveSpots } from '../../src/features/dive'
import { cityGraph, routeHops } from '../../src/features/world'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

const PACK_PATH = process.env.CPP_0CR_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const NET = new Set((C.district ?? []).filter((d) => d.net === true).flatMap((d) => d.blocks as string[]))

let g: Game
beforeAll(() => {
  g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
})

/** 有接入點的設施（設施種類的 functions 有 dive）在哪些街區、清單上的那一句。 */
function podRows(): Array<{ block: string; text: string }> {
  const kinds = new Set((C.facility_type ?? []).filter((t) => Array.isArray(t.functions) && t.functions.includes('dive')).map((t) => t.id as string))
  const dist = new Map((C.district ?? []).map((d) => [d.id as string, d]))
  const out: Array<{ block: string; text: string }> = []
  for (const b of C.block ?? []) {
    for (const f of Object.values((b.facilities ?? {}) as Record<string, Rec>)) {
      if (!kinds.has(f.type)) continue
      out.push({ block: b.id, text: `${dist.get(b.district)?.name ?? ''}・${b.name}的「${f.name}」` })
    }
  }
  return out
}
const at = (block: string): GameState => {
  const b = (C.block ?? []).find((x) => x.id === block)!
  return { ...g.state, location: { ...g.state?.location, district: b.district, block } } as GameState
}

describe('route.hops（world 回答；現實的城市路網）', () => {
  it('自己是 0、相鄰的出口是 1；網內的街區不在路網上；from 不是現實的街區是 undefined', () => {
    const graph = cityGraph(g.k)
    const from = graph.links[0]!.a
    const to = graph.links[0]!.b
    const hops = routeHops(g.k, from, [from, to, 'b_avenue_port'])!
    expect(hops[from]).toBe(0)
    expect(hops[to]).toBe(1)
    expect(hops).not.toHaveProperty('b_avenue_port')
    expect(graph.blocks.some((b) => NET.has(b.id))).toBe(false)
    expect(routeHops(g.k, 'b_avenue_port', [from])).toBeUndefined()
    // 掛點的回答和函式一樣
    const answer = g.k.hooks.run('route.hops', { state: at(from), from, to: [from, to] })[0]?.result
    expect(answer).toEqual({ [from]: 0, [to]: 1 })
  })
})

describe('diveSpots 照遠近排（0i1 ③）', () => {
  it('網內的街區不列；列出的遠近不會往回走；站在有接入艙的店的街區時那一間排第一', () => {
    const rows = podRows().filter((r) => !NET.has(r.block))
    expect(rows.length).toBeGreaterThan(1)
    const textBlock = new Map(rows.map((r) => [r.text, r.block]))
    for (const from of [...new Set(rows.map((r) => r.block))]) {
      const list = diveSpots(g.k, at(from))
      expect(list.every((t) => textBlock.has(t)), from).toBe(true)
      expect(list[0] && textBlock.get(list[0]), from).toBe(from)
      const hops = routeHops(g.k, from, list.map((t) => textBlock.get(t)!))!
      const seq = list.map((t) => hops[textBlock.get(t)!] ?? Number.POSITIVE_INFINITY)
      for (let i = 1; i < seq.length; i++) expect(seq[i]!, `${from}：${list.join(' / ')}`).toBeGreaterThanOrEqual(seq[i - 1]!)
    }
    for (const r of podRows().filter((x) => NET.has(x.block))) expect(diveSpots(g.k, at(rows[0]!.block))).not.toContain(r.text)
  })
})

describe('潛入中改化身（0i1 ②）', () => {
  it('DIVE_ALLOW 放行 commit:deck.avatar（改外觀的詞條要站在 avatar: true 的設施，由 deck 自己擋）', () => {
    expect(DIVE_ALLOW).toContain('commit:deck.avatar')
    const skin = (C.facility_type ?? []).find((t) => t.id === 'skin_shop')
    expect(skin).toMatchObject({ avatar: true })
  })
})
