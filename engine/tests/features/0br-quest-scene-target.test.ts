// 0br（dev/work/0br-quest-scene-target.md）：任務點的成人場景「找不到對象（$pc）…（npc_xxx）」卡死任務線（測試 session 的任務巡覽 Q1；不變式 2859）。
// 根因兩個：① 任務結算開場景時 circles 裡的 $pc 沒換成主角的 id（事件的導演有換）；② 固定的 NPC 還不是角色（state.actors 沒有他）時沒人請他到場。
// 另外資料側：文件沒寫 circles 的場景（BOND_QUESTS 的 bq_ 長線）轉換時沒補對象，場景連「要寫對象」都過不了。
// 一、替身：玩具的場景活動與玩具的 director.cast 回答（內容是測試自帶的最小假資料）。二、正式世界：全部任務線的場景設定都收得下；os_selin、os_touka、os_ayame 走到「搭上」能開場景。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Actor, Change, ContentPack, Feature, GameState } from '../../src'
import { Game, clone } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { QUEST_ACTIVITY, actNode, questFeature, questMarkers, placeOfState, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { sceneRawOf, startProblems } from '../../src/features/scene'
import { arrive } from '../../src/features/world'
import { toMinutes } from '../../src/core'
import { sceneSetupOf } from '../../src/features/quest/roles'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>

// =================================================================================================================================
// 一、替身
const INERT = { validate: () => [] as string[] }
const STUBS: Feature = {
  id: 'br_stubs',
  install(k) {
    for (const kind of ['block', 'district']) k.content.defineKind({ kind, owner: 'br_stubs', ...INERT })
  },
}
const SUPPORT = { id: 'br_support', content: { block: [{ id: 'blk_home', name: '老街' }], district: [{ id: 'd_old', name: '舊城' }] } } as unknown as ContentPack

/** 玩具的場景：和真的一樣「對象要是已經在場的人」，不然開不了；開了就把 setup 記進 ext.br_scene。 */
const toyScene: Feature = {
  id: 'br_scene',
  install: (k) => {
    k.activity.define({
      kind: 'scene', owner: 'br_scene', order: 26,
      active: (s) => (s.ext.br_scene ? { id: 's1', label: '場景' } : null),
      allow: ['scene.', 'commit:scene.'], reason: () => '場景中。',
      start: (_k, state, setup) => {
        const s = setup as Rec
        const who = (s.circles as string[][]).flat().filter((x) => x !== state.pc)
        const missing = who.filter((x) => !state.actors[x])
        if (!state.actors[state.pc ?? ''] || missing.length > 0) throw new Error(`找不到對象（${missing.join('、')}）：場景的對象要是已經在場的人。`)
        return [{
          kind: 'event', action: 'scene.start', location: clone(state.location), party: [], timeline: [],
          changes: [{ op: 'ext', key: 'br_scene', value: clone(setup) } as unknown as Change],
          outcome: { result: 'started', summary: '場景開始。' },
        }]
      },
    })
  },
}

const actorOf = (id: string): Actor => ({
  id, name: id === 'npc_x' ? '小叉' : id, role: 'npc', age: 24, attrs: { body: 1, reflex: 1, intellect: 1, charm: 1, resolve: 1, tech: 1 }, skills: {}, perks: [],
  hp: 10, load: 0, afterglow: 0, sink: 0, conditions: [], ext: {},
} as unknown as Actor)

/** 玩具的 director.cast 回答（真的是 npcs 回答）：指定固定 NPC（spec.npc）時，已經是角色就沒有變更、還不是就回 actor.add；不認得的人不回答。 */
const toyCast = (known: string[], asked: string[]): Feature => ({
  id: 'br_cast',
  install: (k) => {
    k.hooks.on('director.cast', 'br_cast', ({ state, spec }) => {
      if (typeof spec.npc !== 'string' || !known.includes(spec.npc)) return undefined
      asked.push(spec.npc)
      return state.actors[spec.npc] ? { actor: spec.npc } : { actor: spec.npc, changes: [{ op: 'actor.add', actor: actorOf(spec.npc) } as Change] }
    })
  },
})

const HOME = { where: 'block', block: 'blk_home' }
const SCENE = { when: 'success', gate: 'ai', nature: 'mutual', role: 'none', goal: 'none', circles: [['$pc', 'npc_x']], start_position: '並躺' }
const line = (scene: Rec): Rec => ({
  id: 'fx_t', title: '測試線', summary: '一條測試用的線。', line: 'fixer', tags: ['ntr'], start: { kind: 'block', block: 'blk_home' },
  nodes: [{ id: 'c', title: '搭上', kind: 'choice', at: HOME, options: [{ label: '躺平', adult_scene: scene, success: { set_flags: ['fx_lie'], complete: 'good' } }, { label: '改天', success: { complete: 'good' } }] }],
  endings: [{ id: 'good', title: '好結局' }],
})

function rig(scene: Rec, o: { known?: string[]; asked?: string[]; present?: boolean } = {}) {
  const asked = o.asked ?? []
  const content = [SUPPORT, { id: 'br_quests', content: { quest: [line(scene)] } } as unknown as ContentPack]
  const g = makeGame({ features: [STUBS, questFeature, toyScene, toyCast(o.known ?? ['npc_x'], asked)], content }).game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  if (o.present) g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: [{ op: 'actor.add', actor: actorOf('npc_x') } as Change], outcome: { result: 'ok', summary: '測試' } })
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_t' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } })
  return { g, asked }
}

const pick = (g: Game, label: string) => {
  g.launch('quest', { quest: 'fx_t', node: 'c' })
  const d = actNode(g.k, g.state, label)
  return { d, reports: g.commit(d) }
}

describe('0br 一：任務的場景對象（$pc、固定 NPC 還沒到場）', () => {
  it('$pc 換成主角的 id；固定 NPC 還不是角色：請他到場，變更在這份報告裡，場景開得成', () => {
    const { g, asked } = rig(SCENE)
    expect(g.state.actors.npc_x).toBeUndefined()
    const { d, reports } = pick(g, '躺平')
    const launched = (d.launch ?? []).filter((l) => l.kind === 'scene')
    expect(launched).toHaveLength(1)
    expect((launched[0]!.setup as Rec).circles).toEqual([[g.state.pc, 'npc_x']])
    expect(d.changes.some((c) => c.op === 'actor.add' && (c as Rec).actor.id === 'npc_x')).toBe(true)
    expect(asked).toEqual(['npc_x'])
    expect(reports.length).toBeGreaterThan(0)
    expect(g.state.actors.npc_x).toBeDefined()
    expect((g.state.ext.br_scene as Rec).circles).toEqual([[g.state.pc, 'npc_x']])
  })

  it('對象已經是角色：不再請他、不加第二次', () => {
    const { g, asked } = rig(SCENE, { present: true })
    const { d } = pick(g, '躺平')
    expect(asked).toEqual([]) // 已經在場的不問
    expect(d.changes.filter((c) => c.op === 'actor.add')).toHaveLength(0)
    expect((g.state.ext.br_scene as Rec).circles).toEqual([[g.state.pc, 'npc_x']])
  })

  it('沒有人答得出這個人（查不到）：設定只換 $pc、不加角色、不丟錯（由場景自己擋並說原因）', () => {
    const { g } = rig(SCENE, { known: [] })
    g.launch('quest', { quest: 'fx_t', node: 'c' })
    const d = actNode(g.k, g.state, '躺平')
    const launched = (d.launch ?? []).filter((l) => l.kind === 'scene')
    expect((launched[0]!.setup as Rec).circles).toEqual([[g.state.pc, 'npc_x']])
    expect(d.changes.filter((c) => c.op === 'actor.add')).toEqual([])
  })

  it('不帶場景的選項不受影響', () => {
    const { g, asked } = rig(SCENE)
    const { d } = pick(g, '改天')
    expect((d.launch ?? []).filter((l) => l.kind === 'scene')).toEqual([])
    expect(asked).toEqual([])
    expect(g.state.ext.br_scene).toBeUndefined()
  })

  it('sceneSetupOf：with 與多圈都處理；不改傳進來的；只換整個字串剛好是 $pc 的', () => {
    const { g } = rig(SCENE)
    const scene = { with: ['npc_x'], circles: [['$pc', 'npc_x'], ['npc_x']], start_position: '$pc 躺著' }
    const before = clone(scene)
    const r = sceneSetupOf(g.k, g.state as GameState, scene, 'fx_t')!
    expect(scene).toEqual(before)
    expect(r.setup.with).toEqual(['npc_x'])
    expect((r.setup.circles as string[][])[0]).toEqual([g.state.pc, 'npc_x'])
    expect(r.setup.start_position).toBe('$pc 躺著')
    expect(r.changes.filter((c) => c.op === 'actor.add')).toHaveLength(1) // npc_x 只請一次
  })
})

// =================================================================================================================================
// 二、正式世界（engine/packs/base/pack.json）
vi.setConfig({ testTimeout: 180_000 })
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

/** 全部任務線裡的成人場景：[線, 任務點, 場景設定, cast]（任務點帶的與每個選項帶的都收；cast 是同一處寫的這一場的臨時對象，0is）。 */
function allScenes(): Array<{ quest: string; node: string; scene: Rec; cast: Rec[] }> {
  const out: Array<{ quest: string; node: string; scene: Rec; cast: Rec[] }> = []
  for (const q of FORMAL.content.quest!) {
    for (const n of (q.nodes ?? []) as Rec[]) {
      if (n.adult_scene) out.push({ quest: q.id, node: n.id, scene: n.adult_scene, cast: n.cast ?? [] })
      for (const o of (n.options ?? []) as Rec[]) if (o.adult_scene) out.push({ quest: q.id, node: n.id, scene: o.adult_scene, cast: o.cast ?? [] })
    }
  }
  return out
}

describe('0br 二：正式世界的任務場景（資料）', () => {
  const NPCS = new Set(FORMAL.content.npc!.map((n) => n.id as string))

  it('每一個任務場景都有對象（circles、with 或 solo），而且對象不是 $pc、同一處 cast 寫的臨時對象（0is），就是內容裡查得到的固定 NPC', () => {
    const scenes = allScenes()
    expect(scenes.length).toBeGreaterThan(100)
    const bad: string[] = []
    for (const { quest, node, scene, cast } of scenes) {
      const people = [...((scene.with as string[] | undefined) ?? []), ...((scene.circles as string[][] | undefined) ?? []).flat()]
      const temps = new Set(cast.map((c) => `$${c.role}`))
      if (!scene.solo && people.length === 0) bad.push(`${quest}.${node}：沒有對象`)
      for (const p of people) if (p !== '$pc' && !temps.has(p) && !NPCS.has(p)) bad.push(`${quest}.${node}：${p} 不是內容裡的 NPC`)
      if (!scene.solo && people.length > 0 && !people.some((p) => p !== '$pc')) bad.push(`${quest}.${node}：只有主角自己`)
    }
    expect(bad).toEqual([])
  })

  it('bq_ 長線文件沒寫 circles 的場景（例：bq_mugi_3a 的「交纏」）補成 [[$pc, 這條線的人]]', () => {
    const mugi = allScenes().filter((x) => x.quest === 'bq_mugi' && x.node === 'bq_mugi_3a')
    expect(mugi.length).toBeGreaterThan(1)
    for (const x of mugi) expect(x.scene.circles).toEqual([['$pc', 'npc_xiaomai']])
  })
})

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

/** 眼前的事件走完（到街區、走路途中會開）。 */
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

function formalGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}

/** 照玩家的路走到任務點：把線寫成進行中（繞過開頭的條件）、前往街區、走到標記、開任務點。回傳任務點的視窗。 */
function openNode(g: Game, quest: string, node: string, block: string) {
  const store = readStore(g.state)
  store.active[quest] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  g.commit({ kind: 'system', action: 'test.quest', location: { ...g.state.location }, party: [], timeline: [], changes: [storeChange(store) as never], outcome: { result: 'ok', summary: '（繞過）任務線寫成進行中。' } })
  if (g.state.location.block !== block) { g.commit(arrive(g.k, g.state, block)); clearEvents(g) }
  const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === quest && (m.node === undefined || m.node === node))
  if (mk?.at) { const r = g.gridMove([mk.at.x, mk.at.y]); expect(r.status, r.reason).toBe('applied'); clearEvents(g) }
  g.launch(QUEST_ACTIVITY, { quest, node })
  return windowView(g.k, g.state)!
}

describe('0br 二：正式世界，「搭上」節點開得了場景（測試 session Q1：os_selin、os_touka、os_ayame）', () => {
  const LINES: Array<{ quest: string; npc: string }> = [
    { quest: 'os_selin', npc: 'npc_selene_wu' },
    { quest: 'os_touka', npc: 'npc_touka' },
    { quest: 'os_ayame', npc: 'npc_ayame' },
  ]
  for (const { quest, npc } of LINES) {
    it(`${quest}：選帶場景的選項、檢定過了 → 場景開起來，主角與 ${npc} 都在場`, () => {
      const q = FORMAL.content.quest!.find((x) => x.id === quest)!
      const node = (q.nodes as Rec[])[0]!
      const block = node.at.block as string
      const label = (node.options as Rec[]).find((o) => o.adult_scene)!.label as string
      let started = false
      // 檢定是擲骰：換種子重來，直到過關（最多 40 局；過了才有場景）
      for (let seed = 1; seed <= 40 && !started; seed++) {
        const g = formalGame(seed)
        expect(g.state.actors[npc]).toBeUndefined() // 還不是角色：以前就卡在這裡
        const win = openNode(g, quest, node.id, block)
        expect(win.options.some((o) => o.label === label && !o.locked)).toBe(true)
        const d = actNode(g.k, g.state, label)
        const launched = (d.launch ?? []).filter((l) => l.kind === 'scene')
        if (launched.length === 0) continue // 檢定沒過，不進場景
        const circles = (launched[0]!.setup as Rec).circles as string[][]
        expect(circles).toEqual([[g.state.pc, npc]])
        expect(d.changes.some((c) => c.op === 'actor.add' && (c as Rec).actor.id === npc)).toBe(true)
        g.commit(d)
        const raw = sceneRawOf(g.state)
        expect(raw, `${quest} 的場景沒開起來`).not.toBeNull()
        expect(g.state.actors[npc]).toBeDefined()
        started = true
      }
      expect(started, '40 個種子都沒擲過檢定').toBe(true)
    })
  }
})

describe('0br 二：正式世界，全部任務場景的開場條件（掃一遍；Q1 同類）', () => {
  it('每一個任務場景照任務結算的做法換好 $pc、請對象到場之後，場景的開場檢查沒有「對象」「要寫對象」「圈」這類的問題', () => {
    const g = formalGame(7)
    const found: string[] = []
    for (const { quest, node, scene, cast } of allScenes()) {
      const r = sceneSetupOf(g.k, g.state as GameState, scene, quest, cast as never)
      if (!r) { found.push(`${quest}.${node}：臨時對象生不出來`); continue }
      const state = clone(g.state) as GameState
      g.k.changes.applyAll(state, r.changes)
      const { problems } = startProblems(g.k, state, r.setup)
      for (const p of problems) if (/對象|圈|場景要有設定|場景要寫對象|主角自己|同一個人/.test(p)) found.push(`${quest}.${node}：${p}`)
    }
    expect(found).toEqual([])
  })
})
