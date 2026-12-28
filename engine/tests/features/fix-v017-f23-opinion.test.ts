// v0.1.7 F23：任務輿論戰重驗的發現（dev/reports/retest-r58.md 第 2 組；OPINION 5.3、第 9 節）。用正式基本包。
// 不變式 4946、4947：城市的大事固定翻的卡要是鎖格子的，第一回合不翻、也不連續翻兩回合，其餘的照舊每回合都翻；任務寫了對手勢力的敵對值時，和輿論戰本身的那一份只算一份、取大的，贏和輸一樣。
import { describe, expect, it, vi } from 'vitest'
import type { Change, Effect, Game } from '../../src'
import { effectCtx, meterOf, toMinutes } from '../../src'
import { endTurn, readWar, settle, startWar } from '../../src/features/opinion'
import { WAR_OP } from '../../src/features/opinion/model'
import type { War } from '../../src/features/opinion/model'
import { QUEST_ACTIVITY, actNode } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { listOf, packGame } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 280_000, hookTimeout: 280_000 })
const quests = listOf('quest') as Rec[]
const nodeOf = (q: string, n: string): Rec => quests.find((x) => x.id === q)!.nodes.find((x: Rec) => x.id === n)
const commit = (g: Game, changes: Change[]) => g.commit({ kind: 'system', action: 'quest.test_set', location: { ...g.state.location }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試）' } })
/** 戰役進行中不能提交別的：直接改 */
const put = (g: Game, changes: Change[]): void => g.k.changes.applyAll(g.state, changes)

describe('不變式 4946：城市的大事固定翻同一張卡', () => {
  /** 打到最後一回合，回每一回合翻到的卡 */
  const cityOf = (event: string, q: string, n: string): string[] => {
    const g = packGame(1)
    const fx = g.k.effects.resolve([{ kind: 'city_event', id: event, delay_days: 0 } as Effect], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(fx.errors).toEqual([])
    commit(g, fx.changes)
    commit(g, [{ op: 'time', minutes: 1440 } as Change])
    delete g.state.ext.director
    expect((g.k.hooks.run('opinion.city' as never, { state: g.state } as never) as Rec[]).map((a) => a.result)).toHaveLength(1)
    g.commit(startWar(g.k, g.state, structuredClone(nodeOf(q, n).opinion.setup)))
    const out: string[] = []
    for (let i = 0; i < 20; i++) {
      const w = readWar(g.state)!
      if (w.turn === 'ended') break
      out[w.round - 1] = w.city!
      // 兩邊都不佔、不收買：只看城市事件
      put(g, [{ op: WAR_OP, war: { ...structuredClone(w), foe: { ...structuredClone(w.foe), once: [], actions: [] }, voice: { you: 0, foe: 0 } } } as unknown as Change])
      g.commit(endTurn(g.k, g.state))
    }
    return out
  }

  it('淹水、沙暴（停電，主流那排不能佔）：喬的作證第一回合不停電、也不連續兩回合停電，第 2、4、6 回合照翻', () => {
    for (const event of ['flood', 'sandstorm']) {
      const seen = cityOf(event, 'cp_jo', '4')
      expect(seen, event).toHaveLength(6)
      expect(seen.map((c) => c === 'city_blackout'), `${event} ${seen}`).toEqual([false, true, false, true, false, true])
    }
  })

  it('不鎖格子的（夏祭、理事會年會）照舊每回合都是那一張', () => {
    expect(new Set(cityOf('summer_fest', 'cp_jo', '4'))).toEqual(new Set(['city_festival']))
    expect(new Set(cityOf('council', 'cp_jo', '4'))).toEqual(new Set(['city_scandal']))
  })
})

describe('不變式 4947：任務寫的敵對值和輿論戰本身的那一份', () => {
  /** 站進任務點開打，把棋盤擺成大勝或慘敗，結算；回那個勢力敵對值的每一筆變更 */
  function play(q: string, n: string, faction: string, win: boolean): { deltas: number[]; gained: number; result: string } {
    const g = packGame(1)
    const node = nodeOf(q, n)
    const test = g.k.conditions.test.bind(g.k.conditions)
    g.k.conditions.test = ((c: Rec, ctx: never) => (c?.kind === 'flag' || c?.kind === undefined ? test(c as never, ctx) : true)) as never
    for (const f of [...(node.requires?.flags ?? []), ...(node.requires?.flags_any ?? []).slice(0, 1)] as string[]) g.state.flags[`story:${f}`] = true as never
    const st = readStore(g.state)
    st.active[q] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
    commit(g, [storeChange(st) as Change, { op: 'meter', kind: 'hostility', key: faction, set: 10 } as unknown as Change])
    if (node.at?.where === 'site') g.launch('site', { site: node.at.site, floor: (g.k.content.get('site', node.at.site) as unknown as Rec).floors[0].id })
    else {
      g.state.maps.at = null as never
      if (node.at?.where === 'block') g.state.location = { ...g.state.location, block: node.at.block, facility: node.at.facility } as never
    }
    delete g.state.ext.director
    g.launch(QUEST_ACTIVITY, { quest: q, node: n })
    if (!readWar(g.state)) g.commit(actNode(g.k, g.state))
    const w = structuredClone(readWar(g.state)!) as War
    const mine = win ? 'you' : 'foe'
    for (const c of Object.keys(w.cells) as Array<keyof War['cells']>) w.cells[c] = { owner: mine }
    w.cells.wall = { owner: win ? 'foe' : 'you' }
    w.voice = { you: 0, foe: 0 }
    w.wind = 0
    w.round = w.rounds
    w.foe = { ...w.foe, once: [], actions: [] }
    put(g, [{ op: WAR_OP, war: w } as unknown as Change])
    g.commit(endTurn(g.k, g.state))
    const before = meterOf(g.k, g.state, 'hostility', faction)
    const result = readWar(g.state)!.result!.outcome
    const [r] = g.commit(settle(g.k, g.state))
    const deltas = (r!.changes as unknown as Rec[]).filter((c) => c.op === 'meter' && c.kind === 'hostility' && c.key === faction).map((c) => c.delta as number)
    return { deltas, gained: meterOf(g.k, g.state, 'hostility', faction) - before, result }
  }

  it('贏：夢露（結局 +10）、崑崙（結局 +30）、喬（+10）都只有任務寫的那一筆', () => {
    for (const [q, n, f, amount] of [['fx_monroe', '4a', 'eden', 10], ['fc_kunlun', '3b', 'kunlun', 30], ['cp_jo', '4', 'starbelle', 10]] as const) {
      const r = play(q, n, f, true)
      expect([q, r.result, r.gained, r.deltas]).toEqual([q, 'major', amount, [amount]])
    }
  })

  it('輸：黑泉（+30）、崑崙（+20）也一樣，只有任務寫的那一筆', () => {
    for (const [q, n, f, amount] of [['fc_blackspring', '3c', 'blackspring', 30], ['fc_kunlun', '3b', 'kunlun', 20]] as const) {
      const r = play(q, n, f, false)
      expect([q, r.result, r.gained, r.deltas]).toEqual([q, 'lost', amount, [amount]])
    }
  })

  it('任務寫的比輿論戰的少：補到輿論戰的那個數字；任務沒寫的照輿論戰的給', () => {
    const rules = (packGame(1).k.content.get('opinion_rule', 'default') as unknown as Rec).after
    // rg_onair 4 輸了寫 +3，輿論戰的敗是 +5（照主角所在的區乘倍率之後）
    const small = play('rg_onair', '4', 'kaleido', false)
    const plain = play('rg_everyone', '4', 'kaleido', false)
    expect(plain.deltas).toHaveLength(1)
    expect(plain.gained).toBeGreaterThan(0)
    expect(rules.lost.hostility).toBe(5)
    expect(small.deltas[0]).toBe(3)
    expect(small.deltas.reduce((a, b) => a + b, 0)).toBe(small.gained)
    expect(small.gained).toBe(Math.max(3, plain.gained))
  })
})
