// 0g2（dev/work/0g2-0g3.md；使用者裁決 2026-12-11；不變式 3071）：任務點做完也記一則素材（日常類）。
//   玩家在視窗裡做完一個任務點（選項、檢定結算）、或沒有動作的故事點自己結算，沒開出別的活動時，經既有掛點 media.record 記一則：
//   來源 { kind: 'quest', ref: '<任務>.<節點>' }、類型 daily（規則表 source_type.quest）、標題「<任務>：<節點>」。
//   開出場景的那一步不記（場景自己記）；戰鬥、委託交回的結算（chosen 不是真）不記（戰鬥自己記）；錄影關著或沒有鏡頭時照記一則沒錄到的（和其他來源一樣）。
// 內容用測試自帶的最小假資料；鏡頭用替身（角色 ext.rec 當 rec_grade）。

import { describe, expect, it } from 'vitest'
import type { Actor, Change, ContentPack, Feature, Kernel } from '../../src'
import { Game, clone } from '../../src'
import { actNode, openNode, questFeature } from '../../src/features/quest'
import { mediaFeature, readMedia } from '../../src/features/media'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const TOY: Feature = {
  id: 'q_toy',
  install(k: Kernel) {
    k.stats.addStatProvider('rec_grade', 'q_toy', (state, actor) => {
      const v = state.actors[actor]?.ext.rec
      return typeof v === 'number' ? [{ label: '測試義體', value: v, source: 'cyber' }] : []
    })
    for (const kind of ['district', 'facility_type', 'block']) k.content.defineKind({ kind, owner: 'q_toy', validate: () => [] })
    k.meters.define({ kind: 'fame', owner: 'q_toy', name: '豔名', min: 0, max: 100, start: 0, keyed: 'district' })
  },
}
const toyScene: Feature = {
  id: 'q_scene',
  install: (k) => {
    k.activity.define({
      kind: 'scene', owner: 'q_scene', order: 26,
      active: (s) => (s.ext.q_scene ? { id: 's1', label: '場景' } : null),
      allow: ['scene.', 'commit:scene.'], reason: () => '場景中。',
      start: (_k, state, setup) => [{
        kind: 'event', action: 'scene.start', location: clone(state.location), party: [], timeline: [],
        changes: [{ op: 'ext', key: 'q_scene', value: clone(setup) } as unknown as Change],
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
  id: 'q_cast',
  install: (k) => {
    k.hooks.on('director.cast', 'q_cast', ({ state, spec }) => (spec.npc === 'npc_x' ? (state.actors.npc_x ? { actor: 'npc_x' } : { actor: 'npc_x', changes: [{ op: 'actor.add', actor: actorOf('npc_x') } as Change] }) : undefined))
  },
}
const SUPPORT = {
  id: 'q_support',
  content: { block: [{ id: 'blk_home', name: '老街' }], district: [{ id: 'd_old', name: '舊城' }], npc: [{ id: 'npc_x', name: '小叉' }], skill: [{ id: 'persuade', name: '說服', attr: 'charm', desc: '說服。' }] },
} as unknown as ContentPack

const HOME = { where: 'block', block: 'blk_home' }
const QUEST: Rec = {
  id: 'fx_t', title: '測試線', summary: '一條測試用的線。', line: 'fixer', tags: ['ntr'], start: { kind: 'block', block: 'blk_home' },
  nodes: [
    { id: 'c', title: '關上窗', kind: 'choice', at: HOME, options: [
      { label: '帶她回屋頂', success: { set_flags: ['fx_sky'] } },
      { label: '擲看看', check: { attr: 'charm', skill: 'persuade', dc: 100 }, success: { set_flags: ['fx_ok'] }, fail: { set_flags: ['fx_no'] } },
      { label: '關上門', adult_scene: { when: 'always', gate: 'ai', nature: 'mutual', role: 'guest', goal: 'none', circles: [['$pc', 'npc_x']], start_position: '面對面' }, success: { set_flags: ['fx_door'] } },
    ] },
    { id: 's', title: '收帳', kind: 'story', at: HOME, text: '你收了帳。', success: { set_flags: ['fx_paid'], complete: 'good' } },
  ],
  endings: [{ id: 'good', title: '好結局' }],
}

function rig(o: { rec?: number } = {}): Game {
  const content = [SUPPORT, { id: 'q_quests', content: { quest: [QUEST] } } as unknown as ContentPack]
  const g = makeGame({ features: [TOY, mediaFeature, questFeature, toyScene, toyCast], content, pc: { ext: { rec: o.rec ?? 2 } } }).game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_t' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } })
  return g
}
const recs = (g: Game) => Object.values(readMedia(g.state).records)

describe('0g2：任務點做完記一則素材（日常類）', () => {
  it('選項做完：一則 quest 的紀錄，日常類、鏡頭的等級與視角、標題是「任務：節點」', () => {
    const g = rig()
    g.launch('quest', { quest: 'fx_t', node: 'c' })
    expect(recs(g)).toHaveLength(0) // 開視窗不記
    g.commit(actNode(g.k, g.state, '帶她回屋頂'))
    expect(recs(g)).toHaveLength(1)
    expect(recs(g)[0]).toMatchObject({ source: { kind: 'quest', ref: 'fx_t.c' }, type: 'daily', label: '測試線：關上窗', by: 'pc', grade: 2, event: 'quest:fx_t.c' })
  })

  it('檢定失敗的結算也記（做完了一步）', () => {
    const g = rig()
    g.launch('quest', { quest: 'fx_t', node: 'c' })
    g.commit(actNode(g.k, g.state, '擲看看'))
    expect(g.state.flags['story:fx_no']).toBe(true)
    expect(recs(g)).toHaveLength(1)
    expect(recs(g)[0]!.source).toEqual({ kind: 'quest', ref: 'fx_t.c' })
  })

  it('沒有動作的故事點開視窗就自己結算：記一則', () => {
    const g = rig()
    g.commit(openNode(g.k, g.state, 'fx_t', 's'))
    expect(g.state.flags['story:fx_paid']).toBe(true)
    expect(recs(g)).toHaveLength(1)
    expect(recs(g)[0]).toMatchObject({ source: { kind: 'quest', ref: 'fx_t.s' }, label: '測試線：收帳', type: 'daily' })
  })

  it('這一步開出成人場景：不記（場景自己記）', () => {
    const g = rig()
    g.launch('quest', { quest: 'fx_t', node: 'c' })
    const d = actNode(g.k, g.state, '關上門')
    expect((d.launch ?? []).some((l) => l.kind === 'scene')).toBe(true)
    g.commit(d)
    expect(recs(g)).toHaveLength(0)
  })

  it('錄影關著：照記一則，沒錄到（by 是 null、miss 是 off）', () => {
    const g = rig()
    g.commit({ kind: 'system', action: 'test.rec', location: {}, party: [], timeline: [], changes: [{ op: 'media.rec', on: false } as never], outcome: { result: 'ok', summary: '測試。' } })
    g.launch('quest', { quest: 'fx_t', node: 'c' })
    g.commit(actNode(g.k, g.state, '帶她回屋頂'))
    expect(recs(g)).toHaveLength(1)
    expect(recs(g)[0]).toMatchObject({ by: null, grade: 0, miss: 'off' })
  })

  it('沒有鏡頭（沒有錄影義體）：照記一則，沒錄到（miss 是 none）', () => {
    const g = rig({ rec: 0 })
    g.launch('quest', { quest: 'fx_t', node: 'c' })
    g.commit(actNode(g.k, g.state, '帶她回屋頂'))
    expect(recs(g)).toHaveLength(1)
    expect(recs(g)[0]).toMatchObject({ by: null, miss: 'none' })
  })
})
