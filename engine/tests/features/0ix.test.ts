// 0ix（dev/work/0ix.md；使用者 2026-12-16）：久我玲的信任旗標 cp_rei_trust 改由一件小任務 cp_rei_trust_run 立，
// 不再由名冊規則 roster_rule.trust 立（她從 trust.flags 拿掉，免得兩個寫入者）。其他 12 位夥伴不動；0iw-A「同行也算」的程式保留。
// 出處：docs/content/QUESTS.md「久我玲「下班後的一趟」」「夥伴的關係線」開頭；NPC_SYSTEM 10.3；DATA 14.7。
// 不變式 3533～3539寫在 dev/work/0ix.md 第 3 節。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { Change } from '../../src/core'
import { endActivity } from '../../src/core'
import { Game, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { QUEST_ACTIVITY, actNode, placeOfState, questMarkers, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { buildIndex } from '../../src/features/quest/check'
import { arrive } from '../../src/features/world'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ROSTER_RULES = JSON.parse(readFileSync(fileURLToPath(new URL('../../data/rules/roster_rules.json', import.meta.url)), 'utf8')) as Rec[]
const QUEST = FORMAL.content.quest!.find((q) => q.id === 'cp_rei_trust_run') as Rec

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

/** 照玩家的路走到任務點（照 0bv-start-position）：把線寫成進行中、前往街區、走到標記、開任務點。 */
function openNode(g: Game, quest: string, node: string, block: string) {
  const store = readStore(g.state)
  if (!store.active[quest]) store.active[quest] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  g.commit({ kind: 'system', action: 'test.quest', location: { ...g.state.location }, party: [], timeline: [], changes: [storeChange(store) as never], outcome: { result: 'ok', summary: '（繞過）任務線寫成進行中' } } as never)
  // 開局站在自己家（街區的設施 F1 裡）：任務點的 at 沒寫設施，要先走到街上（先去別的街區再回來）
  if (g.state.location.block === block && g.state.location.facility) { g.commit(arrive(g.k, g.state, 'b_hive_atrium')); clearEvents(g) }
  if (g.state.location.block !== block) { g.commit(arrive(g.k, g.state, block)); clearEvents(g) }
  const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === quest && (m.node === undefined || m.node === node))
  if (mk?.at) { const r = g.gridMove([mk.at.x, mk.at.y]); expect(r.status, r.reason).toBe('applied'); clearEvents(g) }
  g.launch(QUEST_ACTIVITY, { quest, node })
  return windowView(g.k, g.state)!
}

const end = (g: Game, kind = 'commission', outcome = 'done') =>
  endActivity(g.k, { state: g.state, kind, id: 'c_test', origin: { by: 'test' }, outcome, result: {} })
const trustChanges = (changes: Change[]): string[] =>
  changes.filter((c) => (c as Rec).op === 'flag' && String((c as Rec).key).endsWith('_trust')).map((c) => `${(c as Rec).key}=${String((c as Rec).value)}`)

describe('0ix 資料：小任務 cp_rei_trust_run', () => {
  it('開頭：久我玲、親密度 20 以上、cp_rei_trust 還沒立；兩個任務點、沒有戰鬥與計數器與成人場景', () => {
    expect(QUEST).toBeTruthy()
    expect(QUEST.line).toBe('partner')
    expect(QUEST.start.kind).toBe('npc')
    expect(QUEST.start.npc).toBe('npc_kuga_rei')
    expect(QUEST.start.requires.affinity).toEqual({ npc_kuga_rei: { min: 20 } })
    expect(QUEST.start.requires.flags_none).toEqual(['cp_rei_trust'])
    expect(QUEST.nodes.map((n: Rec) => n.id)).toEqual(['1', '2'])
    const text = JSON.stringify(QUEST)
    for (const bad of ['combat', 'counters', 'adult_scene', 'netfight', 'foes']) expect(text, bad).not.toContain(`"${bad}"`)
  })

  it('第 2 個任務點做完（成功）立 cp_rei_trust 並結局；第 1 個點只立 cp_rei_run_go', () => {
    const [n1, n2] = QUEST.nodes as Rec[]
    expect(n1.success.set_flags).toEqual(['cp_rei_run_go'])
    expect(n2.requires.flags).toEqual(['cp_rei_run_go'])
    expect(n2.success.set_flags).toEqual(['cp_rei_trust'])
    expect(n2.success.complete).toBe('cp_rei_trust')
    expect(n2.fail).toBeUndefined()
    expect((QUEST.endings as Rec[]).map((e) => e.id)).toEqual(['cp_rei_trust'])
  })

  it('設計備註的格式：（工單 0ix 設計備註：…）、不巢狀括號、沒有反引號', () => {
    const note = String((QUEST.nodes as Rec[])[1]!.design_note)
    expect(note).toMatch(/（工單 0ix 設計備註：[^（）`]*）/)
  })
})

describe('0ix 資料：名冊規則不再立 cp_rei_trust；其他 12 位不動', () => {
  it('trust.flags 沒有 npc_kuga_rei、沒有 cp_rei_trust；剩 12 筆、親密度仍 20', () => {
    const def = ROSTER_RULES.find((r) => r.id === 'default')!
    expect(def.trust.affinity).toBe(20)
    expect(Object.keys(def.trust.flags)).toHaveLength(12)
    expect(def.trust.flags.npc_kuga_rei).toBeUndefined()
    expect(Object.values(def.trust.flags)).not.toContain('cp_rei_trust')
    expect(def.trust.flags.npc_xiaomai).toBe('cp_mugi_trust')
    expect(def.trust.flags.npc_shiori).toBe('cp_shiori_trust')
  })

  it('任務檢查：cp_rei_trust 的寫入者是任務 cp_rei_trust_run、不是名冊規則；cp_rei 讀它', () => {
    const g = formalGame(1)
    const idx = buildIndex(g.k)
    const writers = [...(idx.writers.get('cp_rei_trust') ?? [])]
    expect(writers.length).toBeGreaterThan(0)
    expect(writers.some((w) => w.startsWith('roster_rule/'))).toBe(false)
    expect(writers.some((w) => w.includes('cp_rei_trust_run'))).toBe(true)
    expect(idx.readers.has('cp_rei_trust')).toBe(true)
  })
})

describe('0ix 行為：走小任務立旗標；規則不再立', () => {
  it('實際走兩個任務點：第 1 點立 cp_rei_run_go、第 2 點成功立 story:cp_rei_trust 並結局；做完之前旗標沒立', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const g = formalGame(seed)
      openNode(g, 'cp_rei_trust_run', '1', 'b_hive_tower4')   // story 的任務點開了就結算（沒有視窗）
      expect(g.state.flags['story:cp_rei_run_go']).toBe(true)
      expect(g.state.flags['story:cp_rei_trust'], '第 1 點做完還不立').toBeUndefined()
      openNode(g, 'cp_rei_trust_run', '2', 'b_hive_atrium')
      const d = actNode(g.k, g.state)   // check 的任務點沒有選項
      if (!d.outcome.result.startsWith('success')) { expect(g.state.flags['story:cp_rei_trust']).toBeUndefined(); continue }
      g.commit(d)
      expect(g.state.flags['story:cp_rei_trust']).toBe(true)
      const store = readStore(g.state) as Rec
      expect(store.active['cp_rei_trust_run'], '結局之後不在進行中').toBeUndefined()
      return
    }
    throw new Error('60 個種子都沒擲成功')
  })

  it('規則不再立她：久我玲親密度 30、同行、委託做完 → 沒有 cp_rei_trust 的變更（同行的其他人照立見 0iq-b）', () => {
    const g = formalGame(1)
    const pc = g.state.actors[g.state.pc!]!
    g.state.actors.npc_kuga_rei = { ...JSON.parse(JSON.stringify(pc)), id: 'npc_kuga_rei', name: '久我玲', role: 'companion' } as never
    g.commit({ kind: 'action', action: 'test.0ix', location: {}, party: [], timeline: [], changes: [{ op: 'meter', kind: 'affinity', key: 'npc_kuga_rei', delta: 30 } as Change], outcome: { result: 'ok', summary: '測試' } } as never)
    g.state.ext.roster = { members: {}, tagalong: ['npc_kuga_rei'], candidates: [], thinking: [] }
    const r = end(g)
    expect(trustChanges(r.changes)).toEqual([])
    expect(g.state.flags['story:cp_rei_trust']).toBeUndefined()
  })
})
