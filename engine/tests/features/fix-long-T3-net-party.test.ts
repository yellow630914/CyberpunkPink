// 長局修正 T3 第 2 條（dev/work/fix-long.md；L5 錯誤 2、13，L3 錯誤 2、7）：沒有橋的隊友留在艙外。
// 過礁、沉船帶、深海、迷宮館、永晝園、群落、事件的網戰：只算有橋的人（actor.ext.bridge 不是明寫 null）；沒有橋的不擲骰、不協助、不上場、不加沉溺、不算人數。
// 用正式的內容包（packs/base/pack.json）與全部的功能。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { BattleRun, NET_TAG, clone, effectCtx, toMinutes } from '../../src'
import type { Change } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { deepView, resetShapeBlock } from '../../src/features/deep'
import { eventView } from '../../src/features/director'
import { enterBlocks as mazeBlocks, enter as mazeEnter } from '../../src/features/maze'
import { eventFightPart } from '../../src/features/netrun/fight'
import { netrunView } from '../../src/features/netrun'
import { lackingOf as wreckLacking, legDraft, readWreck, reefView } from '../../src/features/wreck'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })

const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
/** 一件「隊上最好的人擲」的事件（正式的內容現在沒有這種範圍，玩家的世界包可以有）。 */
const T3 = {
  event_scope: [{ id: 'sc_t3', triggers: { enter_block: 1 }, roller: 'best' }],
  event: [{ id: 'ev_t3', scope: 'sc_t3', triggers: ['enter_block'], text: '測試。', options: [{ id: 'o1', text: '試試看。', check: ['interface', 'intellect', 13], outcomes: { any: [] } }] }],
}
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }, { id: 't3', content: T3 }] as never
const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 }
const STATS = { body: 14, reflex: 14, intellect: 14, resolve: 14, charm: 14, tech: 14 }

type G = ReturnType<typeof makeGame>['game']
const commit = (g: G, changes: Change[]) => g.commit({ kind: 'event', action: 'event.t3', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })

/** 主角（有橋）、奈奈（沒有橋、能力比誰都好）；mei 給了才有第三個人（有橋）。站在暗礁的水道口、潛入中、租著潛艙店的甲板。 */
function world(o: { mei?: boolean; pcBridge?: boolean; seed?: number; nanaBridge?: boolean } = {}): G {
  const { game: g } = makeGame({
    seed: o.seed ?? 5, features: allFeatures(), content: CONTENT,
    pc: { attrs: STATS as never, skills: { interface: 3, stealth: 3, composure: 3, negotiate: 3 }, ext: { bridge: o.pcBridge === false ? null : BRIDGE } } as never,
    actors: [
      makeActor({ id: 'nana', name: '奈奈', role: 'companion', attrs: { ...STATS, intellect: 20, resolve: 20, reflex: 20, charm: 20 } as never, skills: { interface: 6, stealth: 6, composure: 6, negotiate: 6 }, ext: { bridge: o.nanaBridge ? BRIDGE : null } }),
      ...(o.mei ? [makeActor({ id: 'mei', name: '梅', role: 'companion', attrs: STATS as never, skills: { interface: 3 }, ext: { bridge: BRIDGE } })] : []),
    ],
  })
  const rent = g.k.effects.resolve([{ kind: 'deck_rental', deck: 'dk_pod_rental', who: 'pc' }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(rent.errors).toEqual([])
  commit(g, [
    ...rent.changes, { op: 'cash', delta: 100000 },
    { op: 'ext', key: 'dive', value: { since: 0, body: { location: clone(g.state.location) }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck: 'rental' } },
    { op: 'location', to: { district: 'inner_sea', block: 'b_reef_whalefall' } },
  ] as Change[])
  return g
}
const allyIds = (setup: unknown): string[] => (setup as { allies: Array<{ id: string }> }).allies.map((a) => a.id)
const sinks = (changes: readonly Change[]): string[] => [...new Set(changes.filter((c) => c.op === 'actor.track' && c.track === 'sink').map((c) => (c as unknown as { id: string }).id))]

describe('過礁與沉船帶', () => {
  const reef = (o: Parameters<typeof world>[0] = {}) => {
    const g = world(o)
    commit(g, [{ op: 'ext', key: 'wreck', value: { ...readWreck(g.state), chart: { reach: 'wall', until: toMinutes(g.state.time) + 4000 } } }])
    g.launch('reef', {}, { by: 'core' })
    return g
  }

  it('沒有橋的隊友不列在擲的人與協助的人裡，硬點也不收；有橋的照舊', () => {
    const g = reef({ mei: true })
    const v = JSON.stringify(reefView(g.k, g.state))
    expect(v).toContain('梅')
    expect(v).not.toContain('奈奈')
    expect(() => legDraft(g.k, g.state, { actor: 'nana', attr: 'will' })).toThrow()
    expect(() => legDraft(g.k, g.state, { actor: 'pc', attr: 'will', assist: 'nana' })).toThrow()
    expect(() => legDraft(g.k, g.state, { actor: 'pc', attr: 'will', assist: 'mei' })).not.toThrow()
  })

  it('水道裡的事：每人的檢定不擲沒有橋的人的，打起來的那一場也沒有他', () => {
    let checks = 0
    let fights = 0
    for (let seed = 1; seed <= 60 && (checks < 3 || fights < 3); seed++) {
      const g = reef({ mei: true, seed })
      const d = legDraft(g.k, g.state, { actor: 'mei', attr: 'will' })
      expect(JSON.stringify(d.timeline)).not.toContain('nana')
      expect(d.changes.some((c) => (c as { id?: string }).id === 'nana')).toBe(false)
      if (d.timeline.filter((b) => b.roll).length > 1) checks += 1
      for (const l of d.launch ?? []) if (l.kind === 'battle') { fights += 1; expect(allyIds(l.setup)).toEqual(['pc', 'mei']) }
    }
    expect(checks).toBeGreaterThan(0)
    expect(fights).toBeGreaterThan(0)
  })

  it('接縫的沉溺只看有橋的人', () => {
    const g = world()
    commit(g, [{ op: 'actor.track', id: 'pc', track: 'sink', delta: 60 }])
    expect(JSON.stringify(wreckLacking(g.k, g.state))).not.toMatch(/nana|奈奈/)
  })
})

describe('深海', () => {
  const deep = (o: Parameters<typeof world>[0] = {}) => {
    const g = world(o)
    g.launch('deep', { from: 'wall' }, { by: 'wreck', ref: 'wall' })
    return g
  }

  it('進去的人、人數與沉溺都沒有沒橋的人；群落的沉溺門檻不看他', () => {
    const g = deep()
    expect(deepView(g.k, g.state).party.map((p) => p.id)).toEqual(['pc'])
    expect(netrunView(g.k, g.state)!.party).toEqual(['pc'])
    expect(g.state.actors.nana!.sink).toBe(0)
  })

  it('戰敗的沉溺只加給有橋的人', () => {
    const g = deep()
    const run = (g.state.ext.deep as Rec).run
    const out = g.k.hooks.run('activity.end', { state: g.state, kind: 'defeat', id: 'x', origin: { by: 'defeat', ext: { deep: { run: run.id } } }, outcome: 'accept', result: {} } as never)
    const changes = out.flatMap((h) => ((h.result as { changes?: Change[] } | undefined)?.changes ?? []))
    expect(sinks(changes)).toEqual(['pc'])
  })

  it('舊存檔：沒有橋的隊友身上已經有軟珊瑚的變化，SKIN 店照樣看得到、改得掉', () => {
    const g = world()
    commit(g, [{ op: 'ext', key: 'deep', value: { seq: 1, marks: { nana: ['耳朵'] } } }])
    expect(resetShapeBlock(g.k, g.state)).not.toContain('沒有被軟珊瑚改過')
  })
})

describe('網內的一趟：人數、檢定與戰鬥', () => {
  const inside = (o: Parameters<typeof world>[0] = {}) => {
    const g = world(o)
    g.launch('deep', { from: 'wall' }, { by: 'wreck', ref: 'wall' })
    return g
  }
  /** 開一場事件的網戰（進海域跳出來的事件先收掉，免得擋著）。 */
  const fight = (g: G): void => {
    delete (g.state.ext.director as Rec).open
    const part = eventFightPart(g.k, g.state, 'ev')!
    g.launch('battle', { ...part, foes: [{ from: 'enemy_pick', faction: 'none', grade: 1, rank: 'minion', seed: 'x' }] }, { by: 'director', ref: 'ev', ext: part.origin!.ext as never })
  }
  const tags = (g: G, id: string) => g.k.stats.checkTags(g.state, id, { tags: [] } as never)

  it('只有在網內的人帶「內海」的檢定標籤：一趟之中、潛入中都一樣', () => {
    const g = inside({ mei: true })
    expect([tags(g, 'pc').includes(NET_TAG), tags(g, 'mei').includes(NET_TAG), tags(g, 'nana').includes(NET_TAG)]).toEqual([true, true, false])
    const h = world({ mei: true })
    expect([tags(h, 'pc').includes(NET_TAG), tags(h, 'mei').includes(NET_TAG), tags(h, 'nana').includes(NET_TAG)]).toEqual([true, true, false])
  })

  it('事件在網內開的戰鬥：我方只有在網內的人', () => {
    const g = inside({ mei: true })
    expect(allyIds(eventFightPart(g.k, g.state, 'ev'))).toEqual(['pc', 'mei'])
  })

  it('網內的事件由隊上最好的人擲時，不挑沒有橋的隊友（他的能力比誰都好），也不由他協力；在現實裡照舊', () => {
    const g = inside({ mei: true })
    const roll = (): string => {
      delete (g.state.ext.director as Rec).open
      g.launch('event', { event: 'ev_t3' }, { by: 'test' })
      return eventView(g.k, g.state)!.options[0]!.check!.roller
    }
    expect(roll()).not.toBe('nana')
    delete (g.state.ext.director as Rec).open
    for (const key of ['netrun', 'deep', 'dive']) delete g.state.ext[key]
    expect(roll()).toBe('nana')
  })

  it('打起來：網戰裡沒有沒橋的單位；主角一倒下，戰鬥當場結束（戰敗），不會剩一個打不倒的人僵在場上', () => {
    const g = inside()
    fight(g)
    expect(Object.values(g.battle!.units).filter((u) => u.side === 'ally').map((u) => u.actor)).toEqual(['pc'])
    const run = new BattleRun(g.k, g.state, g.state.battle!)
    run.setOut(Object.values(g.state.battle!.units).find((u) => u.actor === 'pc')!, 'burnout')
    run.checkResult()
    expect(g.state.battle!.result?.outcome).toBe('lose')
  })

  /** 舊存檔裡已經開打、奈奈（沒有橋）也在場上的一場。 */
  const oldFight = () => {
    const g = world({ nanaBridge: true })
    g.launch('deep', { from: 'wall' }, { by: 'wreck', ref: 'wall' })
    fight(g)
    const u = Object.values(g.state.battle!.units).find((x) => x.actor === 'nana')!
    g.state.actors.nana!.ext.bridge = null
    delete u.load
    u.pools = {}
    u.tags = [...u.tags, 'unbridged']
    return g
  }
  const nextRound = (g: G): void => {
    const round = g.state.battle!.round
    for (let i = 0; i < 40 && !g.state.battle?.result && g.state.battle!.round === round; i++) g.battleNext({ anyone: true })
  }

  it('舊存檔：主角已經倒下、場上只剩沒有橋的隊友，過一輪就結束；沒有橋的人不加沉溺、不算倒下', async () => {
    const g = oldFight()
    const now = () => g.state.battle!.units[g.state.battle!.order[g.state.battle!.turn]!]!
    for (let i = 0; i < 10 && now().actor === 'pc'; i++) g.battleNext({ anyone: true })
    new BattleRun(g.k, g.state, g.state.battle!).setOut(Object.values(g.state.battle!.units).find((u) => u.actor === 'pc')!, 'burnout')
    expect(g.state.battle!.result).toBeFalsy()
    nextRound(g)
    expect(g.state.battle!.result?.outcome).toBe('lose')
    await g.finishBattle()
    expect(g.state.battle).toBeFalsy()
    expect(g.state.actors.nana!.sink).toBe(0)
    expect(g.state.actors.nana!.conditions.some((c) => c.id === 'net_burn')).toBe(false)
  })

  it('舊存檔：主角還站著，下一輪沒有橋的隊友離開，戰鬥照常打；讀進來的存檔本身不壞', () => {
    const g = oldFight()
    const back = JSON.parse(JSON.stringify(g.state))
    expect(back.battle.units).toEqual(g.state.battle!.units)
    nextRound(g)
    const b = g.state.battle!
    expect(Object.values(b.units).find((u) => u.actor === 'nana')!.out).toBe('jacked_out')
    if (!b.result) expect(Object.values(b.units).find((u) => u.actor === 'pc')!.out).toBeFalsy()
  })
})

describe('迷宮館', () => {
  it('主角有橋、隊友沒有橋：報得了名，沒有橋的不租甲板、不借構裝；沒有橋的人不算人數', () => {
    const g = world()
    expect(mazeBlocks(g.k, g.state, 'rookie')).toEqual([])
    const d = mazeEnter(g.k, g.state, 'rookie')
    expect(d.changes.some((c) => (c as { id?: string }).id === 'nana')).toBe(false)
    g.commit(d)
    expect(netrunView(g.k, g.state)!.party).toEqual(['pc'])
  })

  it('主角自己沒有橋：照舊擋', () => {
    const g = world({ pcBridge: false, nanaBridge: true })
    expect(mazeBlocks(g.k, g.state, 'rookie').join('')).toContain('你沒有橋：沒有橋的人進不了內海。')
  })
})
