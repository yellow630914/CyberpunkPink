// v0.1.7 F9（dev/work/fix-v017-waves.md；dev/work/proof-v017.md；決定 17）：校對。不變式 4867～4869。
// 正式內容包：任務結局都有一句敘事、要付錢的選項把金額寫在標籤上、澪晚上見得到。
// 引擎：登場角色的 pick.party（同行的人／人在別處的人）、戰敗事件的 bridge（主角沒有橋時不挑）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { ContentPack, Effect, Game, GameState } from '../../src'
import { clone, effectCtx } from '../../src'
import { CORE_PACK, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { pick } from '../../src/features/defeat/choose'
import { pickProblems } from '../../src/features/director'
import { affinityOf, npcsHere, whereNow } from '../../src/features/npcs'
import { talkQuest } from '../../src/features/quest'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const quests = FORMAL.content.quest!

const fx = (g: Game, effects: Rec[]): void => {
  const r = g.k.effects.resolve(effects as unknown as Effect[], effectCtx(g.k, g.state, { source: 'builtin', actor: g.state.pc! }))
  expect(r.errors).toEqual([])
  g.commit({ kind: 'system', action: 'test.fx', location: clone(g.state.location), party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } })
}

describe('不變式 4867：任務的字', () => {
  it('每一個結局都有一句給玩家看的敘事（結局的 reward.text 或 summary），不只有標題', () => {
    const bare: string[] = []
    let n = 0
    for (const q of quests) for (const e of (q.endings ?? []) as Rec[]) {
      n++
      if (!(e.reward?.text ?? e.summary ?? '').trim()) bare.push(`${q.id}/${e.id}`)
    }
    expect(n).toBeGreaterThan(200)
    expect(bare).toEqual([])
  })

  it('選了就會扣錢的選項，標籤上寫著金額', () => {
    const bare: string[] = []
    let n = 0
    for (const q of quests) for (const node of (q.nodes ?? []) as Rec[]) for (const o of (node.options ?? []) as Rec[]) {
      const pays = [o.success, o.fail].some((r) => (r?.effects ?? []).some((e: Rec) => ['cash', 'cred'].includes(e.kind) && e.amount < 0))
      if (!pays) continue
      n++
      if (!/C\$\d/.test(o.label)) bare.push(`${q.id}/${node.id}「${o.label}」`)
    }
    expect(n).toBeGreaterThan(10)
    // 分帳：標籤寫的是「收下九成」，不是買東西
    expect(bare).toEqual(['org_nomad/3b「收下九成」'])
  })
})

describe('不變式 4868：澪、戰敗事件的橋（正式內容包）', () => {
  let g: Game
  let base: GameState
  const reset = (): void => { Object.assign(g.state, structuredClone(base)); g.undo.clear() }
  beforeAll(() => {
    g = makeGame({
      features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as unknown as ContentPack[], seed: 7,
      patch: { location: { district: 'hive', block: 'b_hive_atrium' }, time: { day: 3, hour: 10, minute: 0 } },
    }).game
    base = structuredClone(g.state)
  })

  it('澪晚上在巨型螢幕廣場、白天不在；親密度到 60 之後白天傳訊就開得了 bq_mio', () => {
    reset()
    fx(g, [{ kind: 'meet', npc: 'npc_mio' }])
    expect(whereNow(g.k, g.state, 'npc_mio')).toBeNull()
    g.state.time = { ...g.state.time, hour: 20 }
    expect(whereNow(g.k, g.state, 'npc_mio')).toMatchObject({ block: 'b_sakuramachi_theater', facility: 'F11' })
    g.state.location = { district: 'sakuramachi', block: 'b_sakuramachi_theater', facility: 'F11' } as never
    expect(npcsHere(g.k, g.state).map((n) => n.id)).toContain('npc_mio')
    g.state.time = { ...g.state.time, day: 4, hour: 10 }
    fx(g, [{ kind: 'affinity', key: 'npc_mio', amount: 80 }, { kind: 'flag', key: 'story:rg_everyone_sang', value: true }])
    expect(affinityOf(g.k, g.state, 'npc_mio')).toBeGreaterThanOrEqual(60)
    g.commit(talkQuest(g.k, g.state, 'bq_mio', { remote: true }))
    expect(JSON.stringify(g.state.ext)).toContain('"bq_mio":{"since"')
  })

  it('主角沒有橋：標 bridge 的戰敗事件每一層都不挑（指名的也是）；有橋照舊挑得到', () => {
    reset()
    const marked = new Set(FORMAL.content.defeat_event!.filter((e) => e.bridge === true).map((e) => e.id as string))
    expect(marked.size).toBeGreaterThan(5)
    const draw = (state: GameState): Set<string> => {
      const seen = new Set<string>()
      for (const net of [false, true]) for (let i = 0; i < 40; i++) {
        const roll = (i + 0.5) / 40
        for (const id of marked) { const r = pick(g.k, state, { event: id, net, roll } as never); if (r) seen.add(r.entry.id) }
        for (const f of FORMAL.content.faction!) { const r = pick(g.k, state, { faction: f.id, net, roll } as never); if (r) seen.add(r.entry.id) }
      }
      return seen
    }
    const real = g.k.conditions.test.bind(g.k.conditions)
    let bridge = false
    const spy = vi.spyOn(g.k.conditions, 'test').mockImplementation((c, ctx) => ((c as Rec).kind === 'has_bridge' ? bridge : real(c, ctx)))
    try {
      expect([...draw(g.state)].filter((id) => marked.has(id))).toEqual([])
      bridge = true
      expect([...draw(g.state)].filter((id) => marked.has(id)).length).toBeGreaterThan(5)
    } finally { spy.mockRestore() }
  })
})

describe('不變式 4869：登場角色的 pick.party', () => {
  const PEOPLE = ['npc_t1', 'npc_t2', 'npc_t3'].map((id, i) => ({ id, name: `甲乙丙`[i]!, kind: 'citizen', gender: 'female', age: 25 }))
  const game = (): Game => {
    const g = makeGame({ features: allFeatures(), content: [CORE_PACK, { id: 'f9', content: { npc: PEOPLE } }] as unknown as ContentPack[], seed: 11 }).game
    fx(g, PEOPLE.map((p) => ({ kind: 'meet', npc: p.id })))
    return g
  }
  const cast = (g: Game, party: boolean): string | undefined => {
    for (const { result } of g.k.hooks.run('director.cast', { state: g.state, event: 'ev_cast', role: 'a', spec: { pick: { party } } } as never) as Array<{ result: any }>) if (result?.actor) return result.actor
    return undefined
  }

  it('true 只收同行的；false 只收不同行、沒有被抓的', () => {
    const g = game()
    expect(cast(g, true)).toBeUndefined()
    g.state.party.push('npc_t2')
    for (let d = 1; d <= 12; d++) {
      g.state.time = { ...g.state.time, day: d }
      expect(cast(g, true)).toBe('npc_t2')
      expect(['npc_t1', 'npc_t3']).toContain(cast(g, false))
    }
    const busy = g.state.actors.npc_t1 ?? (g.state.actors.npc_t1 = { ...clone(g.state.actors[g.state.pc!]!), id: 'npc_t1', conditions: [] })
    busy.conditions = [{ id: 'arrested', until: Number.MAX_SAFE_INTEGER } as never]
    for (let d = 1; d <= 12; d++) {
      g.state.time = { ...g.state.time, day: d }
      expect(cast(g, false)).toBe('npc_t3')
    }
  })

  it('格式：party 只能寫 true 或 false', () => {
    expect(pickProblems({ party: true }, 'p')).toEqual([])
    expect(pickProblems({ party: false }, 'p')).toEqual([])
    expect(pickProblems({ party: 'yes' }, 'p').join()).toContain('party')
  })
})
