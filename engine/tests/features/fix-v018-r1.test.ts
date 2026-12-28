// v0.1.8 R1（dev/work/fix-v018-waves.md）的引擎測試：店沒開門的判斷一份、平常字詞的名字、中間人的第一位、沒有出沒表的固定人物。讀正式內容包。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Change, GameState } from '../../src'
import { clone, shutAt, shutHere } from '../../src'
import { allFeatures } from '../../src/features'
import { bodyworkRule } from '../../src/features/bodywork'
import { gateProblem } from '../../src/features/bodywork/course'
import { makers, salvageBlock, swapPreview } from '../../src/features/craft'
import { firstFixer } from '../../src/features/fixer'
import { dyeBlock } from '../../src/features/gear'
import { churnTick, newChurn } from '../../src/features/npcs/churn'
import { lifeRules } from '../../src/features/npcs/lifeRules'
import { mentionedIn } from '../../src/features/npcs/memory'
import { cityIds, inCity, meetChanges, readNpcs } from '../../src/features/npcs'
import { mentionedHere } from '../../src/features/quest/who'
import { orderOptions } from '../../src/features/unreg'
import { deliverBlock } from '../../src/features/unreg/pending'
import { whereNowView } from '../../src/shell/whereabouts'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 240_000, hookTimeout: 240_000 })
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never
const STATS = { body: 14, reflex: 14, intellect: 14, resolve: 14, charm: 14, tech: 14 }
const { game: g } = makeGame({ seed: 5, features: allFeatures(), content: CONTENT, pc: { attrs: STATS as never } as never, actors: [makeActor({ id: 'nana', name: '奈奈', role: 'companion', attrs: STATS as never })] })
g.state.party = [g.state.pc!, 'nana']
const fresh = (): GameState => clone(g.state)
const SHUT = '火拼：這間店今天沒開門。'
const gate: { on: boolean } = { on: false }
g.k.hooks.on('world.enter_facility', 'test_r1', () => (gate.on ? SHUT : undefined))
const closed = <T>(f: () => T): T => { gate.on = true; try { return f() } finally { gate.on = false } }
const spots = C.block!.flatMap((b) => Object.entries((b.facilities ?? {}) as Record<string, Rec>).map(([facility, f]) => ({ district: b.district as string, block: b.id as string, facility, type: f.type as string })))
/** 站進第一間這一種設施。 */
const at = (type: string): GameState => {
  const s = spots.find((x) => x.type === type)!
  const st = fresh()
  st.location = { district: s.district, block: s.block, facility: s.facility } as never
  st.money = { cred: 90000, cash: 90000 }
  return st
}

describe('不變式 5068：火拼關門的店，裡面的服務都說同一句', () => {
  it('核心一份：shutHere 就是 shutAt 問腳下那一間；不在設施上是 null', () => {
    const st = at('gun_shop')
    expect(closed(() => shutHere(g.k, st))).toBe(SHUT)
    expect(closed(() => shutAt(g.k, st, st.location.block!, st.location.facility!))).toBe(SHUT)
    expect(shutHere(g.k, st)).toBeNull()
    const { facility: _f, ...street } = st.location
    expect(closed(() => shutHere(g.k, { ...st, location: street } as GameState))).toBeNull()
  })

  it('組裝、換零件、拆解：店家、同人社團與店裡的工作台都沒開；帶著工具的照舊能換能拆', () => {
    for (const [type, id] of [['gun_shop', 'shop'], ['cyber_shop', 'shop'], ['fan_stall', 'doujin']] as const) {
      const st = at(type)
      const row = (who: string) => makers(g.k, st).find((m) => m.id === who)!.block
      expect([row('self'), row(id)], type).toEqual([null, null])
      expect(closed(() => [row('self'), row(id)]), type).toEqual([SHUT, SHUT])
    }
    const st = at('gun_shop')
    const bp = C.blueprint!.find((b) => b.kind === 'weapon' && b.stock)!
    st.inventory.push({ id: bp.id, qty: 1, data: { uid: 'u_r1' } } as never)
    const o = { uid: 'u_r1', type: bp.require[0].type as string, part: 'x' }
    const swap = (more: Rec = {}): string[] => swapPreview(g.k, st, { ...o, ...more } as never).problems
    expect(closed(() => swap())).toContain(SHUT)
    expect(closed(() => swap({ maker: 'shop' }))).toContain(SHUT)
    expect([...swap(), ...swap({ maker: 'shop' })]).not.toContain(SHUT)
    expect(closed(() => salvageBlock(g.k, st, { uid: 'u_r1' }))).toBe(SHUT)
    expect(salvageBlock(g.k, st, { uid: 'u_r1' })).not.toBe(SHUT)
    // 攜帶式工作台（bench_anywhere 2）不靠店裡的
    const stat = vi.spyOn(g.k.stats, 'stat').mockImplementation(((_s: unknown, _a: unknown, key: string) => (key === 'bench_anywhere' ? 2 : 0)) as never)
    expect(closed(() => swap())).not.toContain(SHUT)
    stat.mockRestore()
  })

  it('代染：店裡沒開；自己染、換回預設不看', () => {
    const st = at('apparel_shop')
    const item = C.blueprint!.find((b) => b.kind === 'armor' && b.stock)!
    st.inventory.push({ id: item.id, qty: 1, data: { uid: 'u_dye' } } as never)
    const o = { uid: 'u_dye', primary_color: '#123456' }
    expect(dyeBlock(g.k, st, { ...o, by: 'shop' } as never)).toBeNull()
    expect(closed(() => dyeBlock(g.k, st, { ...o, by: 'shop' } as never))).toBe(SHUT)
    expect(closed(() => dyeBlock(g.k, st, { ...o, by: 'self' } as never))).not.toBe(SHUT)
  })

  it('未登錄的委託台：訂做與取貨；同人攤的改造', () => {
    const st = at('fan_stall')
    const blocks = (): string[] => orderOptions(g.k, st).blocks
    expect(blocks()).not.toContain(SHUT)
    expect(closed(blocks)).toContain(SHUT)
    ;(st.ext as Rec).unreg = { ...(st.ext.unreg as Rec | undefined), pending: [{ id: 'p1', source: 'order', hold: 'order', ready_at: 0, at: 0, frame: { type: 'barrel', material: 'mech', grade: 1, brand: 'doujin', attrs: [] }, preset: { name: '件', desc: '件' } }] }
    expect(deliverBlock(g.k, st, 'p1')).toBeNull()
    expect(closed(() => deliverBlock(g.k, st, 'p1'))).toBe(SHUT)
    const body = (): string | null => gateProblem(g.k, st, bodyworkRule(g.k), 'course')
    expect(body()).not.toBe(SHUT)
    expect(closed(body)).toBe(SHUT)
  })
})

describe('不變式 5069：記憶回想的「提到誰」和性別那幾行同一個判斷', () => {
  const st = fresh()
  const plain = C.npc!.filter((n) => ['大家', '都可以', '下一位'].includes(n.name)).map((n) => n.id as string)
  for (const id of [...plain, 'nana']) g.k.changes.applyAll(st, meetChanges(g.k, st, id))
  it('平常的「大家」不算提到大家，加引號才算；名字是平常字詞的不拿最後兩個字比；別人照舊', () => {
    expect(plain.length).toBe(3)
    const who = (t: string) => mentionedIn(g.k, st, t)
    expect(who('大家都說可以，下一位請進，一位接一位。')).toEqual([])
    expect(who('「大家」又上線了，奈奈說都可以。')).toEqual([C.npc!.find((n) => n.name === '大家')!.id, 'nana'])
  })
  it('任務這一步提到誰：同一個判斷', () => {
    const all = C.npc!.find((n) => n.name === '大家')!.id as string
    const near = clone(st)
    near.party = [...near.party, all]
    expect(mentionedHere(g.k, near, '大家都走了，下一位請進。')).not.toContain(all)
    expect(mentionedHere(g.k, near, '「大家」在門口等你。')).toContain(all)
  })
})

describe('不變式 5070：沒指名時先看哪一位中間人', () => {
  it('這一區的 → 出身的那一位 → 清單第一位', () => {
    const all = g.k.content.list('fixer') as unknown as Rec[]
    const st = fresh()
    const here = all.at(-1)!
    st.location = { district: here.district } as never
    expect(firstFixer(g.k, st)).toBe(all.find((f) => f.district === here.district)!.id)
    st.location = { district: '沒有中間人的區' } as never
    expect(firstFixer(g.k, st)).toBe(all[0]!.id)
    ;(st.actors[st.pc!]!.ext as Rec).origin = { id: 'x', fixer: here.id }
    expect(firstFixer(g.k, st)).toBe(here.id)
  })
})

describe('不變式 5071：沒有出沒表、有住處的人，認識之後不看名單', () => {
  const HOMED = [['npc_mukuge', 'sakuramachi'], ['npc_rui', 'kabuki42']] as const
  /** 舊存檔：他住的那一區名單早就建好，裡面沒有他。 */
  const oldSave = (): GameState => {
    const st = fresh()
    const n = clone(readNpcs(st)) as Rec
    for (const [, d] of HOMED) n.rosters[d] = { ...(n.rosters[d] ?? {}), built: true, ids: ((n.rosters[d]?.ids ?? []) as string[]).filter((id) => !id.startsWith('npc_')) }
    ;(st.ext as Rec).npcs = n
    return st
  }
  const meet = (st: GameState, id: string): void => g.k.changes.applyAll(st, meetChanges(g.k, st, id))

  it('名單早就建好的舊存檔：認識之前找不到，認識之後在他住的那一塊；死了就不在', () => {
    for (const [id] of HOMED) {
      const st = oldSave()
      const home = C.npc!.find((n) => n.id === id)!.home as Rec
      expect(whereNowView(g.k, st, id), id).toBeNull()
      meet(st, id)
      expect(whereNowView(g.k, st, id), id).toMatchObject({ block: { id: home.block } })
      expect([inCity(g.k, st, id), cityIds(g.k, st).includes(id)]).toEqual([true, true])
      g.k.changes.applyAll(st, [{ op: 'npcs.patch', npc: id, patch: { flags: ['dead'] } }] as unknown as Change[])
      expect(whereNowView(g.k, st, id), id).toBeNull()
    }
  })

  it('沒寫住處的（老鴉、白百合……）認識之後照樣不出現；有出沒表的照舊看名單', () => {
    const noHome = C.npc!.filter((n) => !(n.haunts as unknown[] | undefined)?.length && !n.home).map((n) => n.id as string)
    expect(noHome.length).toBeGreaterThan(40)
    const st = oldSave()
    const listed = C.npc!.find((n) => (n.haunts as Rec[] | undefined)?.length && (n.home?.district ?? n.haunts[0].district) === 'sakuramachi')!.id as string
    for (const id of [...noHome, listed]) meet(st, id)
    expect(cityIds(g.k, st).filter((id) => noHome.includes(id) || id === listed)).toEqual([])
  })

  it('名單事件「搬走」不挑認識的這種人（他還在住處）；還不認識的照舊悄悄移出名單，之後認識了找得到', () => {
    const [id, d] = HOMED[0]
    const base = lifeRules(g.k)
    const rules = { ...base, roster: { ...base.roster, chance: 1, weights: { join: 0, leave: 1, move: 0, trouble: 0 } } } as typeof base
    const run = (st: GameState): Change[] => {
      const n = clone(readNpcs(st)) as Rec
      n.rosters = { [d]: { built: true, ids: [id] } }
      ;(st.ext as Rec).npcs = n
      const out = { changes: [] as Change[], beats: [], triggers: [], lines: [] }
      churnTick({ k: g.k, state: st, rules, out, isMember: () => false, ensureActor: () => undefined, arrested: new Set(), arrest: () => true } as never, newChurn(g.k, st), 3, st.time)
      return out.changes
    }
    const known = fresh()
    meet(known, id)
    expect(run(known)).toEqual([])
    const st = fresh()
    const gone = run(st)
    expect(gone.map((c) => c.op)).toEqual(['npcs.life.leave'])
    g.k.changes.applyAll(st, gone)
    expect(inCity(g.k, st, id)).toBe(false)
    meet(st, id)
    expect(whereNowView(g.k, st, id)).not.toBeNull()
  })
})
