// fix-v015 Q1（dev/work/fix-v015.md、mech-shops.md、r53-triage.md 甲 2；ITEMS 14.2「備援路線的清單」、14.6「第二具」、QUESTS 機師「再開一次」）：
// 正式包開賣備援路線的機甲；已經有一具的人再從任務拿到一具時折成錢與武器；機甲的名字不露代號。讀正式包（engine/packs/base/pack.json），重建之後才會過。
// 不變式（待編號）：
//   ① 正式包的 mech_rule 只比引擎那一列多填 yard.pool、retire.pool、retire.guarantors、exclude；pay.by 是空的；引擎那一列維持全空；
//   ② 機師已經有接著核心的一具時，mech_grant 不放第二具，骨架照骨架價進帳戶、掛著的武器進背包；走 pth_pilot 的每一支都不會只扣錢沒拿到東西，下一步照樣開；
//   ③ 喬與真白不在可以綁的機師裡；主角有沒有機甲都不影響她們拿到老七與雛（獨特機甲）；
//   ④ 機甲入手的那一行寫骨架的名字，不寫 id。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { RULES_PACK } from '../../data'
import type { Change, Report, ReportDraft } from '../../src'
import { clone, effectCtx } from '../../src'
import { allFeatures } from '../../src/features'
import { buyBlock, buyDraft, frameOf, mechsOf, routeOffers } from '../../src/features/mech'
import { QUEST_ACTIVITY, actNode, questLog } from '../../src/features/quest'
import { makeGame } from '../../src/testkit'
import type { Game } from '../../src'

vi.setConfig({ testTimeout: 180_000 })

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const ENGINE = (RULES_PACK.content as Record<string, Rec[]>).mech_rule![0]!
const put = (g: Game, changes: unknown[]): void => {
  g.commit({ kind: 'action', action: 'test.step', location: clone(g.state.location), party: [], timeline: [], changes: changes as Change[], outcome: { result: 'ok', summary: '測試' } } as ReportDraft)
}
const effect = (g: Game, e: Rec) => {
  const r = g.k.effects.resolve([e as never], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  put(g, r.changes)
  return r
}
const flags = (g: Game, ...f: string[]) => put(g, f.map((x) => ({ op: 'flag', key: `story:${x}`, value: true })))
function formal(o: { seed?: number; day?: number; rep?: number; negotiate?: number } = {}): Game {
  const { game } = makeGame({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, seed: o.seed ?? 1,
    pc: { skills: { mechanics: 6, sync: 6, negotiate: o.negotiate ?? 6 } } as never, patch: { time: { day: o.day ?? 3, hour: 10, minute: 0 }, money: { cred: 100_000, cash: 100_000 } } as never,
  })
  if (o.rep !== 0) put(game, [{ op: 'meter', kind: 'rep', key: '_', delta: o.rep ?? 90 }])
  return game
}
const join = (g: Game, id: string): void => { effect(g, { kind: 'meet', npc: id }); effect(g, { kind: 'roster_add', who: id, direct: true }); put(g, [{ op: 'party', id, joined: true }]) }
const YARD = { district: 'rustbelt', block: 'b_rustbelt_mech_graveyard', facility: 'F4' }
const stand = (g: Game, to: Rec) => put(g, [{ op: 'location', to }])
const frames = (g: Game) => mechsOf(g.state).map((m) => [m.pilot, m.frame])
const bag = (g: Game) => Object.fromEntries((g.state.inventory as Rec[]).filter((s) => String(s.id).startsWith('mw_')).map((s) => [s.id, s.qty]))
const text = (r: Report[]) => r.flatMap((x) => (x.narration as { results?: string[] } | undefined)?.results ?? []).join('\n')

const HIVE = { district: 'hive', block: 'b_hive_east', facility: 'F7' }
const DONE = ['pth_pilot_pod', 'pth_pilot_towed', 'pth_pilot_ghosts', 'pth_pilot_link', 'pth_pilot_skylark_rest']
/** 走到第 4 步選好骨架的地方：先買了一具（own）或沒有 */
function atFrame(g: Game, own: boolean, pick: string, to: Rec): void {
  if (own) {
    stand(g, YARD)
    g.commit(buyDraft(g.k, g.state, { route: 'yard', key: routeOffers(g.k, g.state).yard.offers[0]!.key }))
  }
  flags(g, 'org_done')
  effect(g, { kind: 'start_quest', quest: 'pth_pilot' })
  flags(g, ...DONE, pick)
  stand(g, to)
}
function act(g: Game, node: string): Report[] {
  g.launch(QUEST_ACTIVITY, { quest: 'pth_pilot', node })
  return g.commit(actNode(g.k, g.state)) as Report[]
}
const openNodes = (g: Game) => questLog(g.k, g.state).flatMap((x) => x.quests).find((q) => q.id === 'pth_pilot')!.open.map((n) => n.node)

describe('fix-v015 Q1：備援路線開賣', () => {
  it('① 正式包只填四份清單；引擎那一列全空', () => {
    expect(C.mech_rule).toHaveLength(1)
    const row = C.mech_rule![0]!
    expect(row.routes.yard.pool).toEqual(['mf_mustang_2', 'mf_mustang_3', 'mf_m_40_wartime_type_1', 'mf_m_40_wartime_type_2', 'mf_salvager_1', 'mf_salvager_2', 'mf_salvager_3', 'mf_jury_mech_2', 'mf_jury_mech_3'])
    expect(row.routes.retire).toMatchObject({ pool: ['mf_mustang_2', 'mf_mustang_3', 'mf_m_40_wartime_type_2'], guarantors: ['npc_lubo', 'npc_lian'] })
    expect(row.routes.exclude).toEqual(['npc_jo', 'npc_mashiro'])
    expect(row.routes.pay.by).toEqual({})
    const bare = clone(row)
    bare.routes.yard.pool = []; bare.routes.retire.pool = []; bare.routes.retire.guarantors = []; bare.routes.exclude = []
    expect(bare).toEqual(ENGINE)
    for (const id of [...row.routes.yard.pool, ...row.routes.retire.pool]) expect(C.mech_frame!.some((f) => f.id === id), id).toBe(true)
    for (const id of [...row.routes.retire.guarantors, ...row.routes.exclude]) expect(C.npc!.some((f) => f.id === id), id).toBe(true)
  })

  it('③ 喬與真白不能綁通用機體；信譽不夠寫得出原因', () => {
    const g = formal()
    for (const id of ['npc_jo', 'npc_mashiro']) join(g, id)
    stand(g, YARD)
    const y = routeOffers(g.k, g.state)
    expect(y.pilots.map((p) => p.id)).toEqual(['pc'])
    const key = y.yard.offers[0]!.key
    expect(buyBlock(g.k, g.state, { route: 'yard', key, pilot: 'npc_jo' })).toMatch(/只開自己的機甲/)
    const poor = formal({ rep: 0 })
    stand(poor, YARD)
    expect(buyBlock(poor.k, poor.state, { route: 'yard', key: routeOffers(poor.k, poor.state).yard.offers[0]!.key })).toMatch(/信譽/)
  })
})

describe('fix-v015 Q1：已經有一具又從任務拿到一具', () => {
  it('② 沒有機甲的人照舊拿到整具', () => {
    const g = formal()
    atFrame(g, false, 'pth_pilot_pick_starbelle', HIVE)
    act(g, '4a')
    expect(frames(g)).toEqual([['pc', 'mf_mustang_3']])
    expect(bag(g)).toEqual({})
  })

  for (const [name, seed, negotiate, price] of [['成功', 2, 6, 8_000], ['失敗', 1, 0, 12_000]] as const) {
    it(`② 買過殘骸的人走 4a（${name}）：付 ${price}，骨架折成錢、武器進背包，第 5 步照樣開`, () => {
      const g = formal({ seed, negotiate })
      atFrame(g, true, 'pth_pilot_pick_starbelle', HIVE)
      const [own, money] = [frames(g), { ...g.state.money }]
      const r = act(g, '4a')
      const f = frameOf(g.k, 'mf_mustang_3')!
      expect(g.state.money).toMatchObject({ cash: money.cash - price, cred: money.cred + 6_480 })
      expect(frames(g)).toEqual(own)
      expect(bag(g)).toEqual(Object.fromEntries(f.stock!.map((w) => [w, 1])))
      expect(text(r)).toContain('已經有一具機甲了：野馬 III的骨架折成 C$6,480 進帳戶，掛著的')
      expect(text(r)).not.toMatch(/m[wf]_/)
      expect(openNodes(g)).toContain('5')
    })
  }

  it('② 給主角機甲的每一支（4a 成功與失敗、4b、4c 付錢、4d）：有機甲時沒有第二具，拿到的值得比那一支付的現金多，行文不露代號', () => {
    const outs: Array<{ at: string; effects: Rec[] }> = []
    const branches = (n: Rec, at: string): void => { for (const k of ['success', 'fail']) if ((n[k]?.effects ?? []).some((e: Rec) => e.kind === 'mech_grant')) outs.push({ at: `${at}.${k}`, effects: n[k].effects }) }
    for (const n of C.quest!.find((q) => q.id === 'pth_pilot')!.nodes as Rec[]) { branches(n, n.id); for (const o of (n.options ?? []) as Rec[]) branches(o, `${n.id}/${o.label}`) }
    expect(outs.map((o) => o.at)).toEqual(['4a.success', '4a.fail', '4b.success', '4c/付錢 C$15,000.success', '4d.success'])
    for (const o of outs) {
      const g = formal()
      effect(g, { kind: 'mech_grant', frame: 'mf_salvager_1', pilot: '$pc' })
      const was = { ...g.state.money }
      const r = g.k.effects.resolve(o.effects as never, effectCtx(g.k, g.state, { source: 'builtin' }))
      expect(r.errors, o.at).toEqual([])
      expect(r.lines.join(), o.at).toMatch(/已經有一具機甲了：.+的骨架折成/)
      expect(r.lines.join(), o.at).not.toMatch(/m[wf]_/)
      put(g, r.changes)
      expect(frames(g), o.at).toEqual([['pc', 'mf_salvager_1']])
      const guns = Object.entries(bag(g)).reduce((a, [w, n]) => a + Number(n) * (C.mech_weapon!.find((x) => x.id === w)!.price as number), 0)
      expect(g.state.money.cred - was.cred + guns, o.at).toBeGreaterThan(was.cash - g.state.money.cash)
    }
  })

  it('③ 主角有機甲時，喬與真白照樣拿到自己的獨特機甲', () => {
    const g = formal()
    effect(g, { kind: 'mech_grant', frame: 'mf_salvager_1', pilot: '$pc' })
    const seen = new Set<string>()
    for (const q of ['cp_jo_mech', 'cp_mashiro_mech']) {
      for (const n of C.quest!.find((x) => x.id === q)!.nodes as Rec[]) for (const b of [n.success, n.fail]) for (const e of (b?.effects ?? []) as Rec[]) if (e.kind === 'mech_grant') seen.add(JSON.stringify(e))
    }
    expect(seen.size).toBe(2)
    for (const id of ['npc_jo', 'npc_mashiro']) join(g, id)
    for (const e of seen) effect(g, JSON.parse(e))
    expect(mechsOf(g.state).map((m) => [m.pilot, m.frame, m.unique ?? false])).toEqual([['pc', 'mf_salvager_1', false], ['npc_jo', 'mf_old_seven', true], ['npc_mashiro', 'mf_chick', true]])
  })

  it('④ 入手的那一行寫名字', () => {
    const g = formal()
    const r = g.k.effects.resolve([{ kind: 'mech_grant', frame: 'mf_mustang_3', pilot: '$pc' }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(g.k.changes.describe(g.state, r.changes)).toEqual(['機甲：你得到一具（野馬 III）'])
  })
})
