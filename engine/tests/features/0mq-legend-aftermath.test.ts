// 0mq（使用者 2026-12-23「傳奇後果照建議」；dev/work/legend-aftermath.md）：四條傳奇的八個結局之後城裡真的有事發生；擴張結局的三位契約人進名冊。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game, effectCtx } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { eligibleEvents, eventWeight, scopesOf } from '../../src/features/director/model'
import { heldOf } from '../../src/features/contract/holder'
import { readRoster } from '../../src/features/roster/model'
import { newsOf } from '../../src/features/npcs/life'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const EVENTS = FORMAL.content.event!
function game(seed = 3): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true })
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  g.state.money.cash = 1_000_000; g.state.money.cred = 1_000_000
  return g
}
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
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
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', 'hive')
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

const ENDS: Array<[string, string, string]> = [
  ['end_wall', 'seal', 'story:end_wall_seal'], ['end_wall', 'open', 'story:end_wall_open'], ['end_fest', 'loosen', 'story:end_fest_loosen'], ['end_fest', 'hold', 'story:end_fest_hold'],
  ['end_gavel', 'loose', 'story:end_gavel_loose'], ['end_gavel', 'buy', 'story:end_gavel_buy'], ['end_tape', 'drown', 'story:end_truth_drown'], ['end_tape', 'seen', 'story:end_truth_seen'],
]
const readsFlag = (e: Rec, flag: string): boolean => JSON.stringify(e.requires ?? {}).includes(`"${flag}"`)
const reward = (q: string, end: string): Rec => FORMAL.content.quest!.find((x) => x.id === q)!.endings.find((e: Rec) => e.id === end).reward
const run = (g: Game, fx: Rec[]) => {
  const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor: g.state.pc! })
  expect(g.k.effects.validate(fx as never, ctx)).toEqual([])
  const res = g.k.effects.resolve(fx as never, ctx)
  expect(res.errors).toEqual([])
  g.k.changes.applyAll(g.state, res.changes)
  return res
}

describe('不變式 4517：四條傳奇的八個結局各有三件後果事件，立了旗標才抽得到', () => {
  it.each(ENDS)('%s %s', (_q, _e, flag) => {
    const list = EVENTS.filter((e) => readsFlag(e, flag) && e.id.includes('_end_'))
    expect(list.map((e) => e.id)).toHaveLength(3)
    const g = game()
    const scopes = scopesOf(g.k)
    for (const e of list) {
      const scope = (Array.isArray(scopes) ? scopes : Object.values(scopes as Rec)).find((s: Rec) => s.id === e.scope)
      expect(scope, e.id).toBeDefined()
      const w = (e.where ?? {}) as Rec
      const one = (v: unknown) => (Array.isArray(v) ? v[0] : v) as string | undefined
      const block = one(w.block), district = one(w.district) ?? FORMAL.content.block!.find((b) => b.id === block)?.district
      if (district) g.state.location = { ...g.state.location, district, block: block ?? FORMAL.content.block!.find((b) => b.district === district)!.id } as never
      g.state.time = { ...g.state.time, hour: e.when?.time?.includes('late') ? 21 : 14 }
      if (e.scope === 'contract') run(g, [{ kind: 'contract_hold', gen: { kind: 'runner', district: 'kabuki42' }, type: 'private' }])
      const has = () => eligibleEvents(g.k, g.state, scope as never, e.triggers[0], { where: { ...w, ...(district ? { district } : {}), ...(block ? { block } : {}), ...(w.region ? { region: w.region } : {}) } } as never).some((x) => x.id === e.id)
      delete g.state.flags[flag]
      expect(has(), `${e.id} 沒有旗標`).toBe(false)
      g.state.flags[flag] = true
      expect(has(), `${e.id} 有旗標`).toBe(true)
    }
  })

  it('牆的兩個結局調整盤查與流竄 AI 的機率', () => {
    const g = game()
    const w = (id: string) => eventWeight(g.k, g.state, g.k.content.get('event', id) as never)
    const base = [w('nt_avenue_netvigil'), w('nt_reef_sweep'), w('nt_deep_passing_ai')]
    g.state.flags['story:end_wall_seal'] = true
    expect([w('nt_avenue_netvigil'), w('nt_reef_sweep'), w('nt_deep_passing_ai')]).toEqual([base[0]! * 1.5, base[1]! * 1.5, base[2]! * 0.5])
    delete g.state.flags['story:end_wall_seal']
    g.state.flags['story:end_wall_open'] = true
    expect(w('nt_deep_passing_ai')).toBe(base[2]! * 1.5)
  })

  it.each(ENDS)('%s %s 的結局：立的就是後果事件讀的旗標；傳奇人物有近況、有人發動態', (q, end, flag) => {
    const g = game()
    const r = reward(q, end)
    expect(r.set_flags.map((x: string) => `story:${x}`)).toEqual([flag])   // 任務的旗標存成 story:<名字>
    expect(r.feed?.text).toBeTruthy()
    run(g, r.effects)
    const news = r.effects.filter((e: Rec) => e.kind === 'npc_news')
    expect(news.length).toBeGreaterThan(0)
    for (const n of news) expect(newsOf(g.state, n.npc).map((x) => x.text)).toContain(n.text)
  })
})

describe('不變式 4518：白槌之夜「擴張」多三位契約人', () => {
  it('三位不同的成年人成為主角持有的契約人，進名冊（滿了退成候選）；結果的字各寫到一位', () => {
    const g = game()
    const res = run(g, reward('end_gavel', 'buy').effects)
    const ids = Object.keys(heldOf(g.state))
    expect(ids).toHaveLength(3)
    expect(new Set(ids.map((i) => g.state.actors[i]!.name)).size).toBe(3)
    const r = readRoster(g.state)
    for (const i of ids) {
      expect(Object.hasOwn(r.members, i) || r.candidates.some((c) => c.who === i), i).toBe(true)
      expect(res.lines.join()).toContain(`你成了${g.state.actors[i]!.name}的持約人`)
    }
  })

  it('npc 與 gen 只能寫一個；gen 的格式錯了擋下；AI 不能用', () => {
    const g = game()
    const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor: g.state.pc! })
    const bad = (e: Rec, c = ctx) => g.k.effects.validate([{ kind: 'contract_hold', type: 'private', ...e }] as never, c).join()
    expect(bad({ npc: 'npc_yoi', gen: {} })).toMatch(/只能寫一個/)
    expect(bad({ gen: { age: 12 } })).toMatch(/成年人/)
    expect(bad({})).toMatch(/npc/)
    expect(bad({ gen: {} }, effectCtx(g.k, g.state, { source: 'ai', actor: g.state.pc! }))).toBeTruthy()
  })
})

it('不變式 4517：內容開關關掉的題材，後果事件整件不出現（文件「標籤」一行要讀得到）', () => {
  expect(EVENTS.find((e) => e.id === 'nt_end_loose_show')!.tags).toEqual(['contract_dom'])
  expect(EVENTS.find((e) => e.id === 'nt_end_seen_tape')!.tags).toEqual(['blacktape'])
})
