// 0ki（dev/work/0ki.md）：自訂任務在遊戲裡的問題（測試 session 重驗報告 qd-7）。
// 不變式 3819～3822：
//   A（3819）. 跟著人走的提示「平常：…」把出沒表每一筆都寫出來，不截、不用「…」帶過（出沒六處的人最要緊的時段會被截掉）。
//   B（3820）. 條件的說明句不重複：any 的每一條說明句相同時只留一段（任務這邊讀說明句的地方都經 explainOnce）。
//   C（3821）. 當面談任務話題（talkQuest、進行中的 talkNode）之前先認識對方：談過就算認識，名牌不再寫「還不認識」；傳訊（remote）本來就要認識，不替他認識。
//   D（3822）. 任務點的成人場景要等場景結束才結算：開場景那一份報告沒有結果那一拍、旗標與結局獎勵都還沒給，視窗記著 {step:'wait', launched:'scene', branch}；
//      場景結束（activity.end kind scene）才照記著的分支結算、清視窗。
// 內容用測試自帶的最小假資料（玩具的場景活動）；談話的部分用 testkit 的 M6 世界。

import { describe, expect, it } from 'vitest'
import type { Actor, Change, ContentPack, Feature } from '../../src'
import { attachActivityEnd, clone, endActivity } from '../../src'
import { questFeature, windowOf } from '../../src/features/quest'
import * as quest from '../../src/features/quest'
import { explainOnce, requiresWhy } from '../../src/features/quest/convert'
import { npcHint } from '../../src/features/quest/hint'
import { readStore } from '../../src/features/quest/model'
import type { Game } from '../../src/shell/game'
import { M6_HEBO, M6_QUEST, M6_SETUPS, makeGame } from '../../src/testkit'

type Rec = Record<string, any>

// ---- A：出沒表全部寫出來 ----

describe('0ki A：npcHint 不截', () => {
  const haunts = ['b1', 'b2', 'b3', 'b4', 'b5', 'b6'].map((b) => ({ district: 'd1', block: b }))
  const fake = {
    content: {
      hasKind: (kind: string) => kind === 'npc' || kind === 'block',
      get: (kind: string, id: string) => (kind === 'npc' ? { id, haunts } : { id, name: `街${id}` }),
    },
    timeRules: { segments: [] },
  } as never

  it('六筆出沒都在，沒有「…」', () => {
    const text = npcHint(fake, 'npc_x')!
    expect(text.startsWith('平常：')).toBe(true)
    for (const b of ['街b1', '街b2', '街b3', '街b4', '街b5', '街b6']) expect(text).toContain(b)
    expect(text).not.toContain('…')
    expect(text.split('；')).toHaveLength(6)
  })
})

// ---- B：說明句不重複 ----

describe('0ki B：explainOnce 去掉相同的「，或」段', () => {
  const ctx = (g: Game) => ({ state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })
  const any = (...keys: string[]) => ({ kind: 'any', of: keys.map((key) => ({ kind: 'flag', key })) })

  it('兩個沒寫 text 的旗標：只留一句；寫了不同 text 的照舊兩句', () => {
    const g = makeGame({ features: [questFeature], content: [] }).game
    const same = explainOnce(g.k, any('story:a', 'story:b') as never, ctx(g))
    expect(same).toBe('還沒有發生過需要的那件事')
    const diff = explainOnce(g.k, { kind: 'any', of: [{ kind: 'flag', key: 'story:a', text: '先見到她' }, { kind: 'flag', key: 'story:b', text: '先拿到信' }] } as never, ctx(g))
    expect(diff).toBe('先見到她，或先拿到信')
  })

  it('requiresWhy 也一樣；成立時是 null', () => {
    const g = makeGame({ features: [questFeature], content: [] }).game
    expect(requiresWhy(g.k, g.state, [any('story:a', 'story:b') as never])).toBe('還沒有發生過需要的那件事')
    g.state.flags['story:a'] = true
    expect(requiresWhy(g.k, g.state, [any('story:a', 'story:b') as never])).toBeNull()
  })
})

// ---- C：談過就算認識 ----

describe('0ki C：談那件事之前先認識', () => {
  const knows = (g: Game): boolean => g.k.conditions.test({ kind: 'knows', npc: M6_HEBO } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, actor: g.state.pc ?? '' })

  it('當面談：談之前不認識，談完認識（報告帶 npcs.meet）', () => {
    const g = M6_SETUPS.quest_demo({}).game
    expect(knows(g)).toBe(false)
    const d = quest.talkQuest(g.k, g.state, M6_QUEST)
    expect(d.changes.some((c) => (c as Rec).op === 'npcs.meet')).toBe(true)
    g.commit(d as never)
    expect(knows(g)).toBe(true)
  })

  it('傳訊（remote）：不認識就擋下，擋下時什麼也沒改', () => {
    const g = M6_SETUPS.quest_demo({}).game
    expect(() => quest.talkQuest(g.k, g.state, M6_QUEST, { remote: true })).toThrow('你還不認識這個人，沒辦法傳訊。')
    expect(knows(g)).toBe(false)
  })
})

// ---- D：成人場景結束才結算 ----

const INERT = { validate: () => [] as string[] }
const STUBS: Feature = {
  id: 'ki_stubs',
  install(k) {
    for (const kind of ['block', 'district']) k.content.defineKind({ kind, owner: 'ki_stubs', ...INERT })
  },
}
const SUPPORT = {
  id: 'ki_support',
  content: { block: [{ id: 'blk_home', name: '老街' }], district: [{ id: 'd_old', name: '舊城' }], npc: [{ id: 'npc_x', name: '小叉' }], skill: [{ id: 'persuade', name: '說服', attr: 'charm', desc: '說服。' }] },
} as unknown as ContentPack
const toyScene: Feature = {
  id: 'ki_scene',
  install: (k) => {
    k.activity.define({
      kind: 'scene', owner: 'ki_scene', order: 26,
      active: (s) => (s.ext.ki_scene ? { id: 's1', label: '場景' } : null),
      allow: ['scene.', 'commit:scene.'], reason: () => '場景中。',
      start: (_k, state, setup) => [{
        kind: 'event', action: 'scene.start', location: clone(state.location), party: [], timeline: [],
        changes: [{ op: 'ext', key: 'ki_scene', value: clone(setup) } as unknown as Change],
        outcome: { result: 'started', summary: '場景開始。' },
      }],
    })
  },
}
const actorOf = (id: string): Actor => ({
  id, name: '小叉', role: 'npc', age: 24, attrs: { body: 1, reflex: 1, intellect: 1, charm: 1, resolve: 1, tech: 1 }, skills: {}, perks: [],
  hp: 10, load: 0, afterglow: 0, sink: 0, conditions: [], ext: {},
} as unknown as Actor)
const toyCast: Feature = {
  id: 'ki_cast',
  install: (k) => {
    k.hooks.on('director.cast', 'ki_cast', ({ state, spec }) => (spec.npc === 'npc_x' ? (state.actors.npc_x ? { actor: 'npc_x' } : { actor: 'npc_x', changes: [{ op: 'actor.add', actor: actorOf('npc_x') } as Change] }) : undefined))
  },
}

const HOME = { where: 'block', block: 'blk_home' }
const scene = (when: string): Rec => ({ when, gate: 'ai', nature: 'mutual', role: 'guest', goal: 'none', circles: [['$pc', 'npc_x']], start_position: '面對面' })

/** 一條線一個點（check 點，帶場景）：成功給旗標、做完結局 good；結局 good 有獎勵旗標 */
function rig(node: Rec): Game {
  const q = {
    id: 'fx_t', title: '測試線', summary: '一條測試用的線。', line: 'fixer', tags: ['ntr'], start: { kind: 'block', block: 'blk_home' },
    nodes: [{ id: 'c', title: '關上窗', kind: 'check', at: HOME, ...node }],
    endings: [{ id: 'good', title: '好結局', reward: { set_flags: ['ki_reward'] } }],
  }
  const content = [SUPPORT, { id: 'ki_quests', content: { quest: [q] } } as unknown as ContentPack]
  const g = makeGame({ features: [STUBS, questFeature, toyScene, toyCast], content }).game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_t' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } })
  g.launch('quest', { quest: 'fx_t', node: 'c' })
  return g
}
const flag = (g: Game, name: string): boolean => g.state.flags[`story:${name}`] === true
const nodeOf = (g: Game): string | undefined => readStore(g.state).active.fx_t?.nodes.c
function endScene(g: Game): void {
  const w = windowOf(g.state)!
  const origin = { by: 'quest', ref: `${w.quest}.${w.node}`, ext: { quest: w.quest, node: w.node } }
  const end = endActivity(g.k, { state: g.state, kind: 'scene', id: 's1', origin, outcome: 'done', result: {} })
  g.commit(attachActivityEnd({ kind: 'event' as const, action: 'scene.end', location: clone(g.state.location), party: [], timeline: [], changes: [{ op: 'ext', key: 'ki_scene', value: null } as unknown as Change, ...end.changes], outcome: { result: 'done', summary: '場景結束。' } }, end))
}

describe('0ki D：成人場景結束才結算', () => {
  const OK = { set_flags: ['ki_door'], xp: 5, complete: 'good' }

  it('成功分支：開場景那一份報告沒有結果那一拍；旗標、經驗、結局獎勵都還沒給；場景結束後才給、視窗清掉', () => {
    const g = rig({ adult_scene: scene('always'), check: { attr: 'charm', skill: 'persuade', dc: -100 }, success: OK })
    const d = quest.actNode(g.k, g.state)
    expect(d.timeline.find((b) => b.tag === quest.NODE_TAG)).toBeUndefined()
    expect(d.timeline.find((b) => b.tag === 'quest.act' && (b.data as Rec).action === 'scene')).toBeDefined()
    g.commit(d)
    expect(windowOf(g.state)).toMatchObject({ step: 'wait', launched: 'scene', branch: 'success' })
    expect(nodeOf(g)).toBe('open')
    expect(flag(g, 'ki_door')).toBe(false)
    expect(flag(g, 'ki_reward')).toBe(false)
    endScene(g)
    expect(nodeOf(g)).not.toBe('open')
    expect(flag(g, 'ki_door')).toBe(true)
    expect(flag(g, 'ki_reward')).toBe(true)
    expect(windowOf(g.state)).toBeNull()
    expect(readStore(g.state).active.fx_t).toBeUndefined()
  })

  it('沒有場景的點：照舊當場結算（不受影響）', () => {
    const g = rig({ check: { attr: 'charm', skill: 'persuade', dc: -100 }, success: OK })
    const d = quest.actNode(g.k, g.state)
    expect(d.timeline.find((b) => b.tag === quest.NODE_TAG)).toBeDefined()
    g.commit(d)
    expect(flag(g, 'ki_door')).toBe(true)
    expect(flag(g, 'ki_reward')).toBe(true)
  })

  it('場景還在進行時，視窗是「等著」：結算不會被重複觸發（未結束前 windowOf 不變）', () => {
    const g = rig({ adult_scene: scene('always'), check: { attr: 'charm', skill: 'persuade', dc: -100 }, success: OK })
    g.commit(quest.actNode(g.k, g.state))
    const w = clone(windowOf(g.state))
    expect(w).toMatchObject({ step: 'wait', launched: 'scene' })
    expect(flag(g, 'ki_door')).toBe(false)
    expect(windowOf(g.state)).toEqual(w)
  })
})
