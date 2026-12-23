// 0bs（dev/work/0bs-quest-option-fail.md）：任務選項的檢定失敗。不變式 2861。
// Q3：選項的 adult_scene.when 是 always、檢定失敗又沒寫 fail 時，不走 retry，照結算並開場景（DATA 第 4 節：always＝不論成敗都走向場景）。
// Q4：retry 與失敗結算的摘要帶這一步的 label 與對象名字，寫正文的請求才不會亂編。
// 內容用測試自帶的最小假資料（玩具的場景活動與 npc 內容）；最後兩組讀正式包（bq_mugi_3a 開局重現，與 always 的選項盤點）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Actor, Change, ContentPack, Feature, GameState } from '../../src'
import { Game, attachActivityEnd, clone, endActivity, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { QUEST_ACTIVITY, actNode, placeOfState, questFeature, questMarkers, windowOf, windowView } from '../../src/features/quest'
import { arrive } from '../../src/features/world'
import { readStore, storeChange } from '../../src/features/quest/model'
import { sceneRawOf } from '../../src/features/scene'
import { makeGame } from '../../src/testkit'
import { leaveHome } from '../helpers/leaveHome'

type Rec = Record<string, any>

const INERT = { validate: () => [] as string[] }
const STUBS: Feature = {
  id: 'bs_stubs',
  install(k) {
    for (const kind of ['block', 'district']) k.content.defineKind({ kind, owner: 'bs_stubs', ...INERT })
  },
}
const SUPPORT = {
  id: 'bs_support',
  content: { block: [{ id: 'blk_home', name: '老街' }], district: [{ id: 'd_old', name: '舊城' }], npc: [{ id: 'npc_x', name: '小叉' }], skill: [{ id: 'persuade', name: '說服', attr: 'charm', desc: '說服。' }] },
} as unknown as ContentPack

const toyScene: Feature = {
  id: 'bs_scene',
  install: (k) => {
    k.activity.define({
      kind: 'scene', owner: 'bs_scene', order: 26,
      active: (s) => (s.ext.bs_scene ? { id: 's1', label: '場景' } : null),
      allow: ['scene.', 'commit:scene.'], reason: () => '場景中。',
      start: (_k, state, setup) => [{
        kind: 'event', action: 'scene.start', location: clone(state.location), party: [], timeline: [],
        changes: [{ op: 'ext', key: 'bs_scene', value: clone(setup) } as unknown as Change],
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
  id: 'bs_cast',
  install: (k) => {
    k.hooks.on('director.cast', 'bs_cast', ({ state, spec }) => (spec.npc === 'npc_x' ? (state.actors.npc_x ? { actor: 'npc_x' } : { actor: 'npc_x', changes: [{ op: 'actor.add', actor: actorOf('npc_x') } as Change] }) : undefined))
  },
}

const HOME = { where: 'block', block: 'blk_home' }
const scene = (when: string): Rec => ({ when, gate: 'ai', nature: 'mutual', role: 'guest', goal: 'none', circles: [['$pc', 'npc_x']], start_position: '面對面' })
const check = (dc: number): Rec => ({ attr: 'charm', skill: 'persuade', dc })
const LABEL = '把門關上、窗戶留著，抱著她直到她呼吸慢下來'

/** 一條線一個 choice 點：第一個選項帶場景與檢定（可以不寫 fail），第二個是不用檢定的選項。 */
const line = (opt: Rec, nodeExtra: Rec = {}): Rec => ({
  id: 'fx_t', title: '測試線', summary: '一條測試用的線。', line: 'fixer', tags: ['ntr'], start: { kind: 'block', block: 'blk_home' },
  nodes: [{
    id: 'c', title: '關上窗', kind: 'choice', at: HOME, ...nodeExtra,
    options: [{ label: LABEL, ...opt }, { label: '帶她回屋頂', success: { set_flags: ['fx_sky'], complete: 'good' } }],
  }],
  endings: [{ id: 'good', title: '好結局' }],
})

function rig(q: Rec, o: { withScene?: boolean; party?: string[] } = {}): Game {
  const content = [SUPPORT, { id: 'bs_quests', content: { quest: [q] } } as unknown as ContentPack]
  const features = [STUBS, questFeature, ...(o.withScene === false ? [] : [toyScene]), toyCast]
  const g = makeGame({ features, content }).game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_t' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } })
  if (o.party) {
    g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: [{ op: 'actor.add', actor: actorOf('npc_x') } as Change, ...o.party.map((id) => ({ op: 'party', id }) as unknown as Change)], outcome: { result: 'ok', summary: '測試' } })
  }
  g.launch('quest', { quest: 'fx_t', node: 'c' })
  return g
}

const minutes = (s: GameState): number => s.time.day * 1440 + s.time.hour * 60 + s.time.minute
const nodeOf = (g: Game): string | undefined => readStore(g.state).active.fx_t?.nodes.c
const flag = (g: Game, name: string): boolean => g.state.flags[`story:${name}`] === true
const sceneLaunches = (d: { launch?: Array<{ kind: string }> }): number => (d.launch ?? []).filter((l) => l.kind === 'scene').length
/** 玩具場景結束（0ki）：照 endActivity 發 activity.end，任務點這時才結算（和真的場景一樣；起因是視窗記著的那一點） */
function endScene(g: Game, outcome = 'done'): void {
  const w = windowOf(g.state)!
  const origin = { by: 'quest', ref: `${w.quest}.${w.node}`, ext: { quest: w.quest, node: w.node } }
  const end = endActivity(g.k, { state: g.state, kind: 'scene', id: 's1', origin, outcome, result: {} })
  const d = { kind: 'event' as const, action: 'scene.end', location: clone(g.state.location), party: [], timeline: [], changes: [{ op: 'ext', key: 'bs_scene', value: null } as unknown as Change, ...end.changes], outcome: { result: outcome, summary: '場景結束。' } }
  g.commit(attachActivityEnd(d, end))
}

describe('0bs Q3：always 的選項檢定失敗也開場景（DATA 第 4 節）', () => {
  const OK = { set_flags: ['fx_door'], text: '她抓著主角的衣角' }

  it('always、有檢定、沒寫 fail、擲失敗：不走 retry，開場景，點做完，不花 retry 的時間；失敗結算 success 那一份（旗標照給）', () => {
    const g = rig(line({ adult_scene: scene('always'), check: check(100), success: { ...OK, complete: 'good' } }))
    const t0 = minutes(g.state)
    const d = actNode(g.k, g.state, LABEL)
    expect(d.action).toBe('quest.node')
    expect(d.outcome.result.startsWith('fail')).toBe(true)
    expect(sceneLaunches(d)).toBe(1)
    expect(d.adult).toBe(true)
    // 失敗的程度記在擲骰那一拍，結算那一拍的 outcome 是 fail
    expect(d.timeline.find((b) => b.tag === 'quest.roll')!.data).toMatchObject({ option: LABEL })
    expect(['failure', 'fumble']).toContain((d.timeline.find((b) => b.tag === 'quest.roll')!.data as Rec).degree)
    // 0ki：結果等場景結束才結算：開場景這一份報告沒有結果那一拍、旗標還沒給，視窗記著「場景結束後照 fail 結算」
    expect(d.timeline.find((b) => b.tag === 'quest.node')).toBeUndefined()
    g.commit(d)
    expect(nodeOf(g)).toBe('open')
    expect(flag(g, 'fx_door')).toBe(false)
    expect(windowOf(g.state)).toMatchObject({ step: 'wait', launched: 'scene', branch: 'fail', option: LABEL })
    expect((g.state.ext.bs_scene as Rec).circles).toEqual([[g.state.pc, 'npc_x']])
    endScene(g)
    expect(nodeOf(g)).not.toBe('open')
    expect(flag(g, 'fx_door')).toBe(true)
    expect(windowOf(g.state)).toBeNull()
    expect(minutes(g.state) - t0).toBeLessThan(60) // 沒有 retry 的 1 小時
  })

  it('always 擲成功：照常開場景、outcome 是 success（沒有被這次改動影響）', () => {
    const g = rig(line({ adult_scene: scene('always'), check: check(-100), success: OK }))
    const d = actNode(g.k, g.state, LABEL)
    expect(d.outcome.result).toBe('success')
    expect(sceneLaunches(d)).toBe(1)
  })

  it('when 是 success、檢定失敗、沒寫 fail：照舊 retry（點還開著、不開場景、花 1 小時）', () => {
    const g = rig(line({ adult_scene: scene('success'), check: check(100), success: OK }))
    const t0 = minutes(g.state)
    const d = actNode(g.k, g.state, LABEL)
    expect(d.outcome.result).toBe('retry')
    expect(sceneLaunches(d)).toBe(0)
    g.commit(d)
    expect(nodeOf(g)).toBe('open')
    expect(minutes(g.state) - t0).toBe(60)
    expect(flag(g, 'fx_door')).toBe(false)
  })

  it('always 但場景開不了（沒人登記 scene）：沒有「不論成敗」可言，維持 retry', () => {
    const g = rig(line({ adult_scene: scene('always'), check: check(100), success: OK }), { withScene: false })
    const d = actNode(g.k, g.state, LABEL)
    expect(d.outcome.result).toBe('retry')
    expect(sceneLaunches(d)).toBe(0)
  })

  it('always 而且寫了 fail：照寫的 fail 結算（不被 success 取代），場景照開', () => {
    const g = rig(line({ adult_scene: scene('always'), check: check(100), success: OK, fail: { set_flags: ['fx_bad'] } }))
    const d = actNode(g.k, g.state, LABEL)
    expect(sceneLaunches(d)).toBe(1)
    g.commit(d)
    expect(flag(g, 'fx_bad')).toBe(false) // 0ki：場景結束才結算
    endScene(g)
    expect(flag(g, 'fx_bad')).toBe(true)
    expect(flag(g, 'fx_door')).toBe(false)
  })

  it('非 choice 的檢定點帶 always 場景、沒寫 fail：視窗不再提示「再試一次要花…」，失敗也開場景', () => {
    const q = {
      id: 'fx_t', title: '測試線', summary: '一條測試用的線。', line: 'fixer', tags: ['ntr'], start: { kind: 'block', block: 'blk_home' },
      nodes: [{ id: 'c', title: '關上窗', kind: 'check', at: HOME, adult_scene: scene('always'), check: check(100), success: { set_flags: ['fx_door'], complete: 'good' } }],
      endings: [{ id: 'good', title: '好結局' }],
    }
    const g = rig(q)
    expect(windowView(g.k, g.state)!.action!.retry).toBeUndefined()
    const d = actNode(g.k, g.state)
    expect(sceneLaunches(d)).toBe(1)
    g.commit(d)
    expect(flag(g, 'fx_door')).toBe(false) // 0ki：場景結束才結算
    endScene(g)
    expect(flag(g, 'fx_door')).toBe(true)
  })

  it('一般的檢定點沒有場景、沒寫 fail：仍然提示 retry（不受影響）', () => {
    const q = {
      id: 'fx_t', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'block', block: 'blk_home' },
      nodes: [{ id: 'c', title: '說服', kind: 'check', at: HOME, check: check(100), success: { complete: 'good' } }],
      endings: [{ id: 'good', title: '好結局' }],
    }
    const g = rig(q)
    expect(windowView(g.k, g.state)!.action!.retry).toBe('再試一次要花 1 小時。')
  })
})

describe('0bs Q4：retry 與失敗結算的摘要帶選項 label 與對象', () => {
  it('retry 的摘要有選項 label 與對象名字（場景設定列的人，查內容的 npc 名）', () => {
    const g = rig(line({ adult_scene: scene('success'), check: check(100), success: { set_flags: ['fx_door'] } }))
    const d = actNode(g.k, g.state, LABEL)
    expect(d.outcome.result).toBe('retry')
    expect(d.outcome.summary).toContain(`「${LABEL}」`)
    expect(d.outcome.summary).toContain('對象：小叉')
    expect(d.outcome.summary).toContain('花了 1 小時，可以再試一次')
  })

  it('沒帶場景的選項也有：對象取自任務點掛的人（at.npc）；label 裡的 $pc 換成主角的名字', () => {
    const q = line({ label: undefined, check: check(100), success: {} }, { at: { where: 'npc', npc: 'npc_x' } })
    q.nodes[0].options[0].label = '讓 $pc 的搭檔照做'
    const g = rig(q, { party: ['npc_x'] })
    const pcName = g.state.actors[g.state.pc!]!.name
    const d = actNode(g.k, g.state, '讓 $pc 的搭檔照做')
    expect(d.outcome.summary).toContain(`「讓 ${pcName} 的搭檔照做」`)
    expect(d.outcome.summary).toContain('對象：小叉')
  })

  it('查不到名字的對象不寫（不把 id 丟給 AI）；沒有對象就不寫「對象」', () => {
    const q = line({ adult_scene: { ...scene('success'), circles: [['$pc', 'npc_unknown']] }, check: check(100), success: {} })
    const g = rig(q)
    const d = actNode(g.k, g.state, LABEL)
    expect(d.outcome.summary).toContain(`「${LABEL}」`)
    expect(d.outcome.summary).not.toContain('對象')
    expect(d.outcome.summary).not.toContain('npc_unknown')
  })

  it('寫了 fail 的失敗結算：摘要也帶 label 與對象', () => {
    const g = rig(line({ adult_scene: scene('success'), check: check(100), success: {}, fail: { text: '她喘得很快' } }))
    const d = actNode(g.k, g.state, LABEL)
    expect(d.outcome.summary).toContain(`「${LABEL}」（對象：小叉）`)
    expect(d.outcome.summary).toContain('她喘得很快')
  })

  it('成功的結算摘要不變（只補失敗的）', () => {
    const g = rig(line({ adult_scene: scene('success'), check: check(-100), success: { text: '她抓著衣角' } }))
    const d = actNode(g.k, g.state, LABEL)
    expect(d.outcome.summary).not.toContain('對象')
  })
})

vi.setConfig({ testTimeout: 180_000 })
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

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
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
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
  leaveHome(g) // 0cg：開局人在家裡，先出門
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


describe('0bs 正式世界：bq_mugi_3a「把門關上、窗戶留著……」（測試 session Q3 的例子）', () => {
  it('檢定失敗也開場景（成人場景 when=always、沒寫 fail）：不走 retry，場景開起來、小麥在場，摘要帶選項與對象', () => {
    let failed = false
    // 檢定是擲骰：換種子，找到擲失敗的局（最多 40 局）
    for (let seed = 1; seed <= 40 && !failed; seed++) {
      const g = formalGame(seed)
      for (const f of ['bq_mugi_2', 'bq_wait_mugi_2']) { g.state.flags[`story:${f}`] = true; g.state.flags[f] = true }
      g.state.time.hour = 21
      const win = openNode(g, 'bq_mugi', 'bq_mugi_3a', 'b_hive_tower4')
      const label = win.options[0]!.label
      const d = actNode(g.k, g.state, label)
      if (!d.outcome.result.startsWith('fail')) continue // 這一局擲過了（結局那一步的結果寫成 fail:<結局>，0bt）
      failed = true
      expect(d.action).toBe('quest.node')
      expect((d.launch ?? []).filter((l) => l.kind === 'scene')).toHaveLength(1)
      expect(d.outcome.summary).toContain(`「${label}」（對象：小麥）`)
      g.commit(d)
      expect(sceneRawOf(g.state), '場景沒開起來').not.toBeNull()
      expect(g.state.actors.npc_xiaomai).toBeDefined()
    }
    expect(failed, '40 個種子都沒擲失敗').toBe(true)
  })
})

describe('0bs 正式世界的資料：always 的任務選項', () => {
  const rows: Array<{ quest: string; node: string; label: string; check: boolean; fail: boolean }> = []
  for (const q of FORMAL.content.quest!) {
    for (const n of (q.nodes ?? []) as Rec[]) {
      if (n.adult_scene?.when === 'always') rows.push({ quest: q.id, node: n.id, label: '（任務點）', check: !!n.check, fail: !!n.fail })
      for (const o of (n.options ?? []) as Rec[]) if (o.adult_scene?.when === 'always') rows.push({ quest: q.id, node: n.id, label: o.label, check: !!o.check, fail: !!o.fail })
    }
  }

  // 0is 接上設計書只寫在 design_note 的 58 個任務點之後，always 的場景從 12 個變 67 個；多出來的帶檢定的是 fc_hizakura 5（沒寫 fail）
  // 與 rg_treat 4 兩個、rg_lock 4（寫了 fail：失敗結算照寫，場景照 always 開）
  // 0iq-C（使用者 2026-12-16）：fc_hizakura 5「誘惑他」與 rg_lock 4 改成 success（成功才開場景），always 剩 65 個，fc_hizakura 5 不再受 Q3 影響
  // 0lx：等最後一點走完才收線，好幾個結局旗標共用的最後一幕拆成一個結局一點（rg_curio、rg_either、rg_next、rg_encore、rg_firstsight、rg_justice 的任務點場景與 cp_shiori 5），多出 9 個，都沒有檢定
  it('always 的場景共 74 個，其中帶檢定又沒寫 fail 的是 4 個（bq_mugi_3a／3b、bq_cheng_3a／3b）：只有這 4 個受 Q3 影響', () => {
    expect(rows).toHaveLength(74)
    const hit = rows.filter((r) => r.check && !r.fail)
    expect(hit.map((r) => `${r.quest}.${r.node}`).sort()).toEqual(['bq_cheng.bq_cheng_3a', 'bq_cheng.bq_cheng_3b', 'bq_mugi.bq_mugi_3a', 'bq_mugi.bq_mugi_3b'])
    expect(rows.filter((r) => r.check && r.fail).map((r) => `${r.quest}.${r.node} ${r.label}`).sort()).toEqual(['rg_treat.4 替牠討最後一筆，好好談', 'rg_treat.4 替牠討最後一筆，施壓'])
  })
})
