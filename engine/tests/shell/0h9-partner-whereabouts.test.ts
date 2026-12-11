// 0h9（dev/work/0h9-partner-whereabouts.md；使用者 2026-12-11 裁決 0gz②）：出身夥伴照出沒表在別處，開場白照她們實際的位置寫，不寫她們在屋裡。
// 引擎這一側：
//   1. whereNowView（shell/whereabouts.ts）：某人此刻在哪（純讀）——名字、這一塊與否、走過去的下一塊街區；不在城裡的人、缺席的人是 null。
//   2. 開場白的請求：出身夥伴不在主角屋裡時 people 多一欄 where（「不在主角屋裡，現在在 …」）；在屋裡（家的訪客）的不寫；門口找你的人（不是夥伴）不寫。
//   3. 開場白的模式說明講 where；不改出沒規則（whereIs 的結果和以前一樣）。
// 新不變式 3083：開場白的 people 裡，出身夥伴不在主角這一處時有 where，在這一處的沒有；whereNowView 純讀、約見面的人照約好的那一塊。
// 用正式包（蜂巢、車族以外的出身都有同一種夥伴），假的 AI。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game, toMinutes } from '../../src'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { whereIs } from '../../src/features/npcs'
import { FakeProvider, inputOf } from '../../src/shell/ai/fakeProvider'
import { NARRATE_MODES } from '../../src/shell/ai/freeAction'
import { OPENING_MODE, openingInputOf, openingReports } from '../../src/shell/opening'
import { awayNote, whereNowView } from '../../src/shell/whereabouts'
import { leaveHome } from '../helpers/leaveHome'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function draftFor(g: Game, origin: string): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get('origin', origin) as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

function start(seed: number, origin = 'hive', ai = 1): { g: Game; fake: FakeProvider } {
  const fake = new FakeProvider({})
  let tick = 0
  const g = new Game({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true,
    ai: { ai }, fakeProvider: fake, promptDefaults: PROMPT_DEFAULTS, now: () => (tick += 10), idleTimeoutMs: 200,
  } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g, origin)) })
  return { g, fake }
}

/** 約見面（msg.ts 的 npc_state「約見面:<街區>」）：和 0gz② 的測試同一個寫法。 */
const meet = (g: Game, block: string): void => {
  g.commit({ kind: 'system', action: 'test.meet', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'npcs.life.state', npc: 'npc_xiaomai', name: `約見面:${block}`, until: toMinutes(g.state.time) + 240 }], outcome: { result: 'ok', summary: '測試' } } as never)
}

type Person = { id: string; name: string; where?: string }
const openingPeople = (fake: FakeProvider): Person[] => {
  const req = fake.requestsFor('narrate')[0]!
  return inputOf<{ report: { people?: Person[] } }>(req).report.people ?? []
}

describe('0h9 whereNowView：某人此刻在哪', () => {
  it('小麥開局時照出沒表在別處：有區、街區的名字，不在主角這一塊就有下一塊街區與出口數；純讀（狀態不變）', () => {
    const { g } = start(3, 'hive', 0)
    const before = JSON.stringify(g.state)
    const w = whereNowView(g.k, g.state, 'npc_xiaomai')
    expect(JSON.stringify(g.state)).toBe(before)
    expect(w).not.toBeNull()
    const at = whereIs(g.k, g.state, 'npc_xiaomai')!
    expect(w!.district.id).toBe(at.district)
    expect(w!.name).toBe('小麥')
    expect(w!.district.name).not.toBe(w!.district.id)
    expect(w!.block.name).not.toBe(w!.block.id)
    expect(w!.text).toContain(w!.block.name)
    expect(w!.here).toBe(g.state.location.block === w!.block.id)
    if (!w!.here && w!.hops !== null) {
      expect(w!.hops).toBeGreaterThan(0)
      expect(w!.next).not.toBeNull()
    }
    if (w!.here) { expect(w!.next).toBeNull(); expect(w!.hops).toBe(0) }
  })

  it('約好了見面的人：照約好的那一塊（在這一塊就是 here，沒有下一塊）', () => {
    const { g } = start(3, 'hive', 0)
    const block = g.state.location.block!
    meet(g, block)
    const w = whereNowView(g.k, g.state, 'npc_xiaomai')
    expect(w?.here).toBe(true)
    expect(w?.block.id).toBe(block)
    expect(w?.next).toBeNull()
    expect(w?.hops).toBe(0)
  })

  it('不認識的人、沒有出沒表的人：null；沒有 npcs 功能也不丟錯', () => {
    const { g } = start(3, 'hive', 0)
    expect(whereNowView(g.k, g.state, 'npc_no_such')).toBeNull()
    expect(whereNowView(g.k, g.state, g.state.pc!)).toBeNull()
  })
})

describe('0h9 開場白：夥伴照實際位置寫', () => {
  it('七個出身：進名冊的夥伴不在屋裡時 people 有 where（現在在…；0i8 起不再寫「不在主角屋裡」，免得 AI 照抄成交代規則的句子），主角沒有；每位夥伴的 where 和 whereNowView 的 text 一致', async () => {
    for (const origin of ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under']) {
      const { g, fake } = start(3, origin)
      await g.textIdle()
      const people = openingPeople(fake)
      const o = FORMAL.content.origin!.find((x) => x.id === origin)!
      const partners = (o.roster ?? []) as string[]
      expect(partners.length, origin).toBeGreaterThan(0)
      expect(people.find((p) => p.id === g.state.pc)?.where, origin).toBeUndefined()
      for (const id of partners) {
        const p = people.find((x) => x.id === id)
        expect(p, `${origin} ${id}`).toBeDefined()
        const note = awayNote(g.k, g.state, id)
        expect(p!.where, `${origin} ${id}`).toBe(note)
        if (note !== undefined) {
          expect(note.startsWith('現在在') || note === '現在不在附近', origin).toBe(true)
          expect(note, origin).not.toContain('不在主角')
          const w = whereNowView(g.k, g.state, id)
          if (w) expect(note).toContain(w.text)
        }
      }
    }
  })

  it('門口找你的人（不是夥伴）不寫 where；夥伴在主角這一處（站在同一張格子圖上）時 awayNote 不寫，不在時才寫', async () => {
    const { g, fake } = start(3, 'hive')
    await g.textIdle()
    for (const p of openingPeople(fake)) if (p.id === 'npc_lian') expect(p.where, '門口的人不寫 where').toBeUndefined()
    // 在屋裡：她不在屋裡 → 有一句
    expect(awayNote(g.k, g.state, 'npc_xiaomai')).toMatch(/^現在在/)
    // 出門、約見面：她就站在這一塊街上（同一處）→ 不寫
    leaveHome(g)
    meet(g, g.state.location.block!)
    expect(awayNote(g.k, g.state, 'npc_xiaomai')).toBeUndefined()
  })

  it('openingInputOf 照現在的狀態算：夥伴的 where 隨她現在在哪換（約見面之後她在主角這一塊的街上）', () => {
    const { g } = start(3, 'hive', 0)
    const covered = openingReports(g.state.reports)
    const read = (): Person | undefined => (openingInputOf(g.k, g.state, covered).report.people as Person[]).find((p) => p.id === 'npc_xiaomai')
    const first = read()
    expect(first).toBeDefined()
    const block = g.state.location.block!
    meet(g, block)
    const after = read()!
    expect(after.where).toBeDefined()
    expect(after.where).toMatch(/^現在在/)
    expect(after.where).toContain(whereNowView(g.k, g.state, 'npc_xiaomai')!.block.name)
  })

  it('模式說明：講 where（照 where 寫、她在那裡過自己的日子），不再說「不一定都在場」；結尾還在屋裡的寫法不變', () => {
    const t = NARRATE_MODES[OPENING_MODE]!
    expect(t).toContain('有 where 的人，where 就是她現在的位置')
    expect(t).not.toContain('不一定都在場')
    expect(t).toContain('結尾主角還在住處的屋裡：門還沒開、還沒出門')
    expect(t).toContain('門外傳來有人在等的跡象')
  })

  it('不改出沒規則：whereIs 照舊（同一天同一時段永遠同一筆）', () => {
    const { g } = start(3, 'hive', 0)
    const a = whereIs(g.k, g.state, 'npc_xiaomai')
    const b = whereIs(g.k, g.state, 'npc_xiaomai')
    expect(a).toEqual(b)
    whereNowView(g.k, g.state, 'npc_xiaomai')
    expect(whereIs(g.k, g.state, 'npc_xiaomai')).toEqual(a)
  })
})
