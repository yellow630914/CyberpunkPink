// 驗收：dev/work/NPC-GEN-1.md 第 5、6 項（示意包換成 NPC_SYSTEM 第 13 節的真資料）；dev/adr/0053。
// 示意包的名字池與每區的名單是 ui/src/data/demo/people.gen.json（tools/import/npc_gen.py 由設計書產生）；規則表是規則包的 npc_rules.json。
// 每區用固定種子抽 1000 人：性別比例（櫻町、玻璃岸、四十二番街 30%，其餘 20%）、性別與名字對得上、年紀 18 歲以上、外貌句子過禁字掃描。

import { describe, expect, it } from 'vitest'
import type { GameState } from '@engine/src'
import { FakeProvider, Game } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import type { Npc } from '@engine/src/features/npcs'
import { generateNpc, isStructured, genEntryOf, npcOutfit } from '@engine/src/features/npcs'
import { demoPack, demoStartFeature } from '../../src/data/demo'
import GEN from '../../src/data/demo/people.gen.json'

type Pool = { id: string; family?: string[]; given?: string[]; given_f?: string[]; given_m?: string[]; order?: string }
const POOLS = GEN.name_pool as Pool[]
const FEMALE = new Set(POOLS.flatMap((p) => p.given_f ?? []))
const MALE = new Set(POOLS.flatMap((p) => p.given_m ?? []))
const NEUTRAL = new Set(POOLS.flatMap((p) => p.given ?? []))
const FAMILIES = POOLS.flatMap((p) => p.family ?? []).sort((a, b) => b.length - a.length)
const DISTRICTS = Object.keys(GEN.districts)
const WIDE = new Set(['kabuki42', 'sakuramachi', 'glass_shore'])
const BANNED = /幼|稚|蘿莉|童|少女|未成年|學生|兒童|小孩|孩子|懷孕|孕|鮮血|流血|血跡|傷口|內臟|斷肢|切開|手術刀|縫合/

/** 名字的「名」：名在前的切「·」；姓在前的拿掉姓（名要在某一份裡）；車族整個是名。 */
const givenOf = (name: string): string => {
  if (name.includes('·')) return name.split('·')[0]!
  for (const f of FAMILIES) {
    const rest = name.slice(f.length)
    if (name.startsWith(f) && (FEMALE.has(rest) || MALE.has(rest) || NEUTRAL.has(rest))) return rest
  }
  return name
}

const game = (): Game => new Game({ features: [...allFeatures(), demoStartFeature()], content: [CORE_PACK, demoPack()], fakeProvider: new FakeProvider() })
const many = (g: Game, district: string, n = 1000, state: GameState = g.state): Npc[] =>
  Array.from({ length: n }, (_, i) => generateNpc(g.k, state, district, i + 1, { kind: i % 4 === 3 ? 'runner' : 'citizen' })).filter((x): x is Npc => x !== null)
const share = <T>(xs: readonly T[], f: (x: T) => boolean): number => xs.filter(f).length / xs.length

describe('NPC-GEN-1：示意包的生成用第 13 節的真資料', () => {
  const g = game()

  it('八區都是 13.8 的寫法；名字池是 13.2～13.6（女名、男名、中性名分開）', () => {
    for (const d of DISTRICTS) expect(isStructured(genEntryOf(g.k, d)), d).toBe(true)
    expect(g.k.content.list('name_pool').map((p) => p.id).sort()).toEqual(POOLS.map((p) => p.id).sort())
    const zh = POOLS.find((p) => p.id === 'np_zh')!
    expect([zh.given_f!.length, zh.given_m!.length, zh.given!.length, zh.family!.length]).toEqual([60, 60, 30, 50])
  })

  it('每區 1000 人：櫻町、玻璃岸、四十二番街的男娘＋TS＋扶他約 30%，其他區約 20%；年紀 18 歲以上；性別與名字對得上', () => {
    for (const d of DISTRICTS) {
      const all = many(g, d)
      const ts = share(all, (n) => n.gender === 'femboy' || n.gender === 'trans_f' || n.gender === 'futa')
      const want = WIDE.has(d) ? 0.3 : 0.2
      expect(ts, d).toBeGreaterThan(want - 0.05)
      expect(ts, d).toBeLessThan(want + 0.05)
      for (const n of all) {
        expect(n.age).toBeGreaterThanOrEqual(18)
        const given = givenOf(n.name)
        if (n.gender === 'male') expect(MALE.has(given) || NEUTRAL.has(given), `${d} ${n.name}（男）`).toBe(true)
        else if (n.gender !== 'femboy') expect(FEMALE.has(given) || NEUTRAL.has(given), `${d} ${n.name}（${n.gender}）`).toBe(true)
      }
    }
  })

  it('蜂巢不再只有華的名字：沒有勢力的人約 45% 用華、25% 用歐美', () => {
    const none = many(g, 'hive').filter((n) => n.faction === undefined)
    const zh = POOLS.find((p) => p.id === 'np_zh')!
    const west = POOLS.find((p) => p.id === 'np_west')!
    const inPool = (p: Pool, name: string): boolean => [...(p.given_f ?? []), ...(p.given_m ?? []), ...(p.given ?? [])].includes(givenOf(name)) && (p.family ?? []).some((f) => name.includes(f))
    expect(share(none, (n) => inPool(zh, n.name))).toBeGreaterThan(0.38)
    expect(share(none, (n) => inPool(zh, n.name))).toBeLessThan(0.52)
    expect(share(none, (n) => inPool(west, n.name))).toBeGreaterThan(0.18)
    expect(share(none, (n) => inPool(west, n.name))).toBeLessThan(0.32)
  })

  it('外貌的句子與這一週的穿著都有，過禁字掃描', () => {
    for (const d of DISTRICTS) {
      for (const n of many(g, d, 200)) {
        expect(n.look.parts!.length, d).toBeGreaterThanOrEqual(10)
        for (const s of n.look.parts!) expect(s, `${d} ${n.id}`).not.toMatch(BANNED)
        const outfit = npcOutfit(g.k, g.state, n)
        expect(outfit, `${d} ${n.id}`).toMatch(/今天穿著/)
        expect(outfit).not.toMatch(BANNED)
      }
    }
  })

  it('內容篩選關掉男娘與 TS：示意包抽不到，其餘照比例', () => {
    const state = { ...g.state, rules: { ...g.state.rules, contentOff: ['femboy_partner', 'trans_partner'] } }
    const all = many(g, 'kabuki42', 1000, state)
    expect(all.some((n) => n.gender === 'femboy' || n.gender === 'trans_f')).toBe(false)
    const futa = share(all, (n) => n.gender === 'futa')
    expect(futa).toBeGreaterThan(9 / 79 - 0.04)
    expect(futa).toBeLessThan(9 / 79 + 0.04)
  })
})
