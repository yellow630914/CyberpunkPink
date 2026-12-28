// v0.1.8 G2：任務點寫的敵對值，和它開的委託做完（或失敗）自己加的那一份（COMMISSIONS 第 8 節；QUESTS 的 hostility）。用正式基本包。
// 不變式 4988：同一件事對同一個勢力的敵對值只算一份、取大的（和輿論戰同一個規則，不變式 4947），紀錄只有一筆、一行；
//   對不同勢力的各算各的；任務沒寫、或寫的是減少的，委託那一份照舊。
import { describe, expect, it, vi } from 'vitest'
import type { Change, Game, Report } from '../../src'
import { effectCtx, meterOf, toMinutes } from '../../src'
import { EXT as COMMISSION, FAILED_EXT, finish, readRun } from '../../src/features/commission'
import { failedDraft } from '../../src/features/commission/close'
import { QUEST_ACTIVITY, actNode } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { byId, listOf, packGame } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 280_000, hookTimeout: 280_000 })
const nodeOf = (q: string, n: string): Rec => byId('quest').get(q)!.nodes.find((x: Rec) => x.id === n)
const commit = (g: Game, changes: Change[]): Report[] => g.commit({ kind: 'system', action: 'quest.test_set', location: { ...g.state.location }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試）' } })

/** 站進任務點、開那件委託；每一段都強攻，回還沒收尾的那一局。 */
function open(q: string, n: string, assault = 3): Game {
  const g = packGame(1)
  const node = nodeOf(q, n)
  const test = g.k.conditions.test.bind(g.k.conditions)
  g.k.conditions.test = ((c: Rec, ctx: never) => (c?.kind === 'flag' || c?.kind === undefined ? test(c as never, ctx) : true)) as never
  for (const f of [...(node.requires?.flags ?? []), ...(node.requires?.flags_any ?? []).slice(0, 1)] as string[]) g.state.flags[`story:${f}`] = true as never
  const st = readStore(g.state)
  st.active[q] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  commit(g, [storeChange(st) as Change])
  if (node.at?.where === 'site') g.launch('site', { site: node.at.site, floor: (g.k.content.get('site', node.at.site) as unknown as Rec).floors[0].id })
  else {
    g.state.maps.at = null as never
    if (node.at) g.state.location = { ...g.state.location, block: node.at.block ?? node.at.bridge ?? node.at.net ?? g.state.location.block, facility: node.at.facility } as never
  }
  delete g.state.ext.director
  g.launch(QUEST_ACTIVITY, { quest: q, node: n })
  if (!readRun(g.state)) g.commit(actNode(g.k, g.state))
  expect([q, readRun(g.state)?.def.id]).toEqual([q, node.commission ?? node.variants?.[0].commission])
  const raw = ((g.state.ext[COMMISSION] as Rec).run ?? g.state.ext[COMMISSION]) as Rec
  raw.route = Array.from({ length: assault }, (_, i) => ({ stage: i + 1, face: 'meat', branch: 'assault', kind: 'assault' }))
  return g
}
/** 敵對值那一行寫的勢力（「敵對值（星旗）：+10」；用短的名字） */
const lineOf = (l: string): string | null => l.match(/^敵對值（(.+?)）：/)?.[1] ?? null
interface Got { deltas: number[]; gained: number; lines: string[] }
const read = (g: Game, faction: string, before: number, rs: Report[]): Got => ({
  deltas: rs.flatMap((r) => (r.changes as unknown as Rec[]).filter((c) => c.op === 'meter' && c.kind === 'hostility' && c.key === faction).map((c) => c.delta as number)),
  gained: meterOf(g.k, g.state, 'hostility', faction) - before,
  lines: rs.flatMap((r) => [...new Set((r.narration?.results ?? []) as string[])]).filter((l) => lineOf(l) !== null && (byId('faction').get(faction)!.name as string).startsWith(lineOf(l)!)),
})
/** 委託做完，收尾：回那個勢力敵對值的每一筆與那幾行 */
function done(q: string, n: string, faction: string, assault = 3): Got {
  const g = open(q, n, assault)
  const raw = ((g.state.ext[COMMISSION] as Rec).run ?? g.state.ext[COMMISSION]) as Rec
  raw.stage = raw.def.stages.length + 1
  raw.step = 'done'
  const before = meterOf(g.k, g.state, 'hostility', faction)
  return read(g, faction, before, g.commit(finish(g.k, g.state)))
}
/** 委託自己那一份實際是多少（照主角所在的區乘過倍率） */
function own(q: string, n: string, faction: string, assault: number): number {
  const g = open(q, n, assault)
  const res = g.k.effects.resolve([{ kind: 'hostility', key: faction, amount: Math.min(15, 5 + 3 * assault) } as never], effectCtx(g.k, g.state, { source: 'builtin' }))
  return (res.effects as Rec[]).reduce((t, e) => t + (e.kind === 'hostility' ? (e.amount as number) : 0), 0)
}

/** 這條線的任務點（含它走到的結局）與它開的委託，對同一個勢力都加敵對值的全部：任務點、勢力、任務寫的量 */
const ALL = [
  ['pth_gunner', '6', 'kunlun', 30], ['pth_pilot', '4b', 'hizakura', 30], ['fx_chihaya', '1a', 'hizakura', 5], ['cp_yuzu', '2a', 'eden', 10], ['rg_haze', '3', 'nectar', 5],
  ['rg_paladin', '2a', 'suppress', 10], ['rg_purify', '2a', 'whisper', 10], ['rg_justice', '2', 'suppress', 5], ['rg_sarge', '3a', 'starbelle', 10], ['fc_sweetheart', '2b', 'sweetheart', 30],
] as const

describe('不變式 4988：任務點寫的敵對值和它開的委託那一份只算一份', () => {
  it('掃一遍正式包：任務點（或它走到的結局）與委託對同一個勢力都加的，就是名單上這幾件', () => {
    const add = (o: Rec | undefined): string[] => ((o?.effects ?? []) as Rec[]).filter((e) => e.kind === 'hostility' && e.amount > 0).map((e) => e.key as string)
    const found: string[] = []
    for (const q of listOf('quest')) for (const n of q.nodes as Rec[]) {
      const ids = [n.commission, ...(n.variants ?? []).map((v: Rec) => v.commission)].filter((x) => typeof x === 'string') as string[]
      if (ids.length === 0) continue
      const o = n.success as Rec | undefined
      const end = o?.complete ? (q.endings as Rec[]).find((e) => e.id === (o.complete === true ? 'done' : o.complete)) : undefined
      const given = new Set([...add(o), ...add(end?.reward)])
      for (const f of given) if (ids.some((id) => byId('commission').get(id)!.target_faction === f && byId('commission').get(id)!.employer !== f)) found.push(`${q.id} ${n.id} ${f}`)
    }
    expect(found.sort()).toEqual(ALL.map(([q, n, f]) => `${q} ${n} ${f}`).sort())
  })

  it('rg_purify 2a：每一段都強攻，牆語者的敵對值只有一筆、一行', () => {
    const r = done('rg_purify', '2a', 'whisper', 1)
    expect(r.deltas).toHaveLength(1)
    expect(r.lines).toHaveLength(1)
    expect(r.gained).toBe(Math.max(10, own('rg_purify', '2a', 'whisper', 1)))
  })

  it.each(ALL)('%s %s（%s）：做完只有一筆、一行，取大的（強攻一段與強攻三段）', (q, n, f, amount) => {
    for (const assault of [1, 3]) {
      const r = done(q, n, f, assault)
      const mine = own(q, n, f, assault)
      expect([q, assault, r.deltas, r.gained, r.lines.length]).toEqual([q, assault, [Math.max(amount, mine)], Math.max(amount, mine), 1])
    }
  })

  it('兩個方向都碰得到：有任務寫的比較大的，也有委託比較大的', () => {
    const cmp = ALL.map(([q, n, f, amount]) => Math.sign(amount - own(q, n, f, 3)))
    expect(cmp).toContain(1)
    expect(cmp).toContain(-1)
  })

  it('對不同勢力的各算各的：rg_roam 3 黑泉 +5（任務）與熔爐（委託）都在', () => {
    expect(done('rg_roam', '3', 'blackspring').gained).toBe(5)
    expect(done('rg_roam', '3', 'chrome').gained).toBe(own('rg_roam', '3', 'chrome', 3))
  })

  it('委託失敗：最後一場輿論戰輸給星旗 +3，任務的失敗結局寫 +5：只有 +5 那一筆', () => {
    const g = open('rg_sarge', '3a')
    const run = readRun(g.state)! as unknown as Rec
    const before = meterOf(g.k, g.state, 'hostility', 'starbelle')
    // 失敗的記號留著、回到入口之後的樣子（close.ts 的 failReturn；回去之後 commission.failed 才發）
    g.k.changes.applyAll(g.state, [
      { op: 'ext', key: COMMISSION, value: null } as Change,
      { op: 'ext', key: FAILED_EXT, value: { commission: run.def.id, name: run.def.name, origin: run.origin, pending: true, result: { commission: run.def.id, rating: 'C', xp: 0 }, foe: { faction: 'starbelle', amount: 3 } } } as unknown as Change,
    ])
    const rs = g.commit(failedDraft(g.k, g.state)!)
    expect(rs[0]!.action).toBe('commission.failed')
    const r = read(g, 'starbelle', before, rs)
    expect([r.deltas, r.gained, r.lines.length]).toEqual([[5], 5, 1])
  })
})
