// v0.1.7 F8（dev/work/fix-v017-waves.md）：E 組與 A 組的小錯。不變式 4803、4857～4860：
// 1. gear_take 寫 one: true 只拿一件：背包裡沒裝備的先拿，沒有才拿裝備著的、主武器最後；tag、legal 只拿那一種裡的一件；戰敗的搶光照舊全拿。
// 2. 檢定過了而那一格什麼都沒寫、失敗會有損失時，結果寫「沒有損失。」。
// 3. 信譽門檻的句子帶分數；買殘骸前看得到大修約多少（和買下之後的報價同一個數字）。
// 4. 重創還在時，睡一覺不寫「本來就沒有什麼傷」。
// 5. 門沒打開的那幾次不寫正文；打開的照寫。
// 6. 每個勢力上門都有一件事件接得住。
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import type { Change, Effect, Report } from '../../src'
import { Game, clone, effectCtx, repTierLabel } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { NO_LOSS, chooseOption } from '../../src/features/director/run'
import { overhaulQuote } from '../../src/features/mech'
import { overhaulCost } from '../../src/features/mech/repair'
import type { MechUnit } from '../../src/features/mech/own'
import { sleepDraft } from '../../src/features/rest'
import { makeActor } from '../../src/testkit'

vi.setConfig({ testTimeout: 120_000 })
type Rec = Record<string, any>
const PACK = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: Record<string, Rec[]> }
const commit = (g: Game, changes: Change[]): Report[] => g.commit({ kind: 'system', action: 'test.set', location: { ...g.state.location }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試）' } })
const effects = (g: Game, list: Effect[]): { errors: string[]; changes: Change[]; lines: string[] } => g.k.effects.resolve(list as never, effectCtx(g.k, g.state, { source: 'builtin' })) as never
const give = (g: Game, list: Effect[]): void => { const r = effects(g, list); expect(r.errors).toEqual([]); commit(g, r.changes) }
const EVENT = (o: Rec): Rec => ({ id: 'ev_f8', name: '測試', scope: 'street', triggers: ['walk'], weight: 1, category: 'trouble', text: '有人撞了你一下。', options: [o] })
function start(extra: Record<string, Rec[]> = {}): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: PACK.content }, { id: 'f8', content: extra }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 7 })
  g.state.actors.pc = makeActor({ id: 'pc', name: '測試', role: 'pc', gender: 'female' } as never)
  g.state.pc = 'pc'
  g.state.party = ['pc']
  return g
}
const weapon = (carry: string): string => PACK.content.blueprint!.find((b) => b.kind === 'weapon' && b.stock && b.legal !== 'banned' && b.carry === carry)!.id
const uids = (g: Game): string[] => g.state.inventory.flatMap((s) => (typeof s.data?.uid === 'string' ? [s.data.uid as string] : []))
const wear = (g: Game, slot: string, uid: string): void => void commit(g, [{ op: 'gear.slot', id: 'pc', group: 'carry', slot, item: uid } as never])

describe('不變式 4857：只拿一件', () => {
  const armed = (): { g: Game; ids: string[] } => {
    const g = start()
    give(g, [{ kind: 'gear_give', id: weapon('main'), qty: 1 }, { kind: 'gear_give', id: weapon('side'), qty: 2 }] as never)
    const ids = uids(g)
    expect(ids).toHaveLength(3)
    wear(g, 'main', ids[0]!)
    wear(g, 'side', ids[1]!)
    return { g, ids }
  }
  const ONE = [{ kind: 'gear_take', group: 'carry', one: true } as never]
  it('背包裡沒裝備的先沒了，再來是副武器，主武器最後；沒有東西時說沒有', () => {
    const { g, ids } = armed()
    const left: string[][] = []
    for (let i = 0; i < 3; i++) { give(g, ONE); left.push(uids(g)) }
    expect(left).toEqual([[ids[0], ids[1]], [ids[0]], []])
    expect((g.state.actors.pc!.ext.gear as Rec).carry).toEqual({})
    const none = effects(g, ONE)
    expect([none.changes, none.lines]).toEqual([[], ['身上沒有可以被拿走的東西。']])
  })
  it('戰敗的寫法（沒有 one）照舊把帶著的全拿走，背包裡沒帶的留著', () => {
    const { g, ids } = armed()
    give(g, [{ kind: 'gear_take', group: 'carry' } as never])
    expect(uids(g)).toEqual([ids[2]])
  })
  it('legal、tag 只拿那一種裡的一件，別的武器不動；別人身上的不拿；只寫 tag 沒寫 one 不收', () => {
    const { g, ids } = armed()
    give(g, [{ kind: 'item', id: 'it_frag_grenade_1', qty: 2 }, { kind: 'item', id: 'drn_little_bee_200', qty: 1 }] as never)
    const n = (id: string): number => g.state.inventory.filter((s) => s.id === id).reduce((a, s) => a + s.qty, 0)
    give(g, [{ kind: 'gear_take', one: true, legal: 'banned' } as never])
    expect([n('it_frag_grenade_1'), uids(g)]).toEqual([1, ids])
    give(g, [{ kind: 'gear_take', one: true, tag: 'drone' } as never])
    expect([n('drn_little_bee_200'), uids(g)]).toEqual([0, ids])
    expect(effects(g, [{ kind: 'gear_take', tag: 'drone', group: 'carry' } as never]).errors.join()).toContain('one: true')
    commit(g, [{ op: 'actor.add', actor: makeActor({ id: 'pal', name: '同伴' } as never) } as never])
    commit(g, [{ op: 'gear.slot', id: 'pal', group: 'carry', slot: 'side', item: ids[2] } as never])
    give(g, ONE)
    expect(uids(g)).toEqual([ids[0], ids[2]])
  })
  it('內容：戰敗與輕薄以外的事件寫了 group: carry 的都是只拿一件；違禁品與無人機指名那一種', () => {
    const bad: string[] = []
    const walk = (id: string, v: unknown): void => {
      if (Array.isArray(v)) v.forEach((x) => walk(id, x))
      else if (v && typeof v === 'object') {
        if ((v as Rec).kind === 'gear_take' && (v as Rec).group === 'carry' && (v as Rec).one !== true) bad.push(id)
        Object.values(v).forEach((x) => walk(id, x))
      }
    }
    for (const e of PACK.content.event!) walk(e.id, e)
    expect(bad).toEqual([])
  })
})

describe('不變式 4803、4858：結果寫得出來', () => {
  const run = (o: Rec): Report => {
    const g = start({ event: [EVENT(o)] })
    g.launch('event', { event: 'ev_f8' })
    return g.commit(chooseOption(g.k, g.state, 'a'))[0]!
  }
  const check = (dc: number): unknown[] => ['athletics', 'body', dc]
  it('過了、那一格是空的、失敗會扣錢 → 沒有損失；失敗也沒有損失的照舊不寫', () => {
    const spared = run({ id: 'a', text: '追上去', check: check(1), outcomes: { success: [], fail: [{ kind: 'cash', amount: -30 }] } })
    expect(spared.narration?.results).toEqual([NO_LOSS])
    expect(spared.outcome.summary).toContain('沒有損失')
    const nothing = run({ id: 'a', text: '看一眼', check: check(1), outcomes: { success: [], fail: [{ kind: 'flag', key: 'story:f8', value: true }] } })
    expect(nothing.narration?.results).toBeUndefined()
  })
  it('有重創時睡一覺寫重創還在；沒有的照舊', () => {
    const g = start()
    const line = (): string => sleepDraft(g.k, g.state).timeline.map((b) => b.text).join('')
    expect(line()).toContain('本來就沒有什麼傷')
    commit(g, [{ op: 'actor.condition', id: 'pc', condition: 'wound_torso' } as never])
    expect(line()).toContain('重創還在')
  })
  it('門沒打開走日常（不寫正文），打開照通用的寫', () => {
    const g = start()
    const rep = (result: string): never => ({ kind: 'action', action: 'grid.unlock', location: {}, party: [], timeline: [], changes: [], outcome: { result, summary: '門。' } }) as never
    expect(g.chainFor(rep('failed'))).toBe('daily')
    expect(g.chainFor(rep('unlocked'))).not.toBe('daily')
  })
})

describe('不變式 4859：先看得到門檻與後面的花費', () => {
  it('信譽的階帶分數；超出範圍夾住', () => {
    expect([0, 1, 2, 5, 9].map(repTierLabel)).toEqual(['無名（0）', '熟面孔（15）', '有號（35）', '傳說（90）', '傳說（90）'])
  })
  it('殘骸的大修約多少＝買下之後店裡大修的報價（零件另計）', () => {
    const g = start()
    const frame = PACK.content.mech_frame!.find((f) => (f.stock ?? []).length > 0)!
    const unit = { id: 'm1', frame: frame.id, grade: frame.grade, core: 'core_1', pilot: 'pc', where: 'yard', broken: [], upkeep_owed: 0, since: 0, overhauled: false, durability_now: 0, state: 'wrecked', echo: true,
      mounts: { weapons: Array.from({ length: frame.hardpoints[0] }, () => null), plates: Array.from({ length: frame.hardpoints[1] }, () => null), aux: Array.from({ length: frame.hardpoints[2] }, () => null) } } as unknown as MechUnit
    const before = overhaulCost(g.k, g.state, clone(unit), 'shop')
    expect(before).toBeGreaterThan(0)
    commit(g, [{ op: 'mech.put', unit, seq: 1 } as never])
    expect(overhaulQuote(g.k, g.state, 'm1')!.shop.money).toBe(before)
  })
})

describe('不變式 4860：上門一定有下文', () => {
  it('每一個勢力找上門都有事件接（where.visit 合起來是全部的勢力，各只在一件裡）', () => {
    const lists = PACK.content.event!.filter((e) => Array.isArray(e.where?.visit)).flatMap((e) => e.where.visit as string[])
    expect([...lists].sort()).toEqual(PACK.content.faction!.map((f) => f.id as string).sort())
    expect(PACK.content.event!.filter((e) => Array.isArray(e.where?.visit) && e.requires)).toEqual([])
  })
})
