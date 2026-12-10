// 0bu（dev/work/0bu-quest-gate-cast.md）：正式世界的任務場景走 scene_gate 時，輸入的 cast 有對象（Q7）、成功那一拍 trigger 帶「這一步寫好了」（Q6）。不變式 2863。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { QUEST_ACTIVITY, actNode, placeOfState, questMarkers, windowView } from '../../src/features/quest'
import { arrive } from '../../src/features/world'
import { readStore, storeChange } from '../../src/features/quest/model'
import { eventGateInput } from '../../src/shell/ai/eventGate'
import { gateTriggerLine } from '../../src/shell/ai/sceneTasks'

type Rec = Record<string, any>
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



const withFlags = (g: Game, fs: string[], hour: number): void => {
  for (const f of fs) { g.state.flags[`story:${f}`] = true; g.state.flags[f] = true }
  g.state.time.hour = hour
}

describe('0bu Q7 正式世界：任務場景的 scene_gate 輸入，cast 有對象（os_selin、os_ayame）', () => {
  const LINES: Array<{ quest: string; npc: string }> = [{ quest: 'os_selin', npc: 'npc_selene_wu' }, { quest: 'os_ayame', npc: 'npc_ayame' }]
  for (const { quest, npc } of LINES) {
    it(`${quest}：<input>.cast 有 ${npc}（名字、親密度、傾向標籤）；AI 第一次照 cast 寫 circles 就通過；成功那一拍 trigger 帶「這一步寫好了」`, () => {
      const q = FORMAL.content.quest!.find((x) => x.id === quest)!
      const node = (q.nodes as Rec[])[0]!
      const label = (node.options as Rec[]).find((o) => o.adult_scene)!.label as string
      let done = false
      for (let seed = 1; seed <= 40 && !done; seed++) {
        const g = formalGame(seed)
        expect(g.state.actors[npc]).toBeUndefined()
        openNode(g, quest, node.id, node.at.block as string)
        const d = actNode(g.k, g.state, label)
        if (!(d.launch ?? []).some((l) => l.kind === 'scene')) continue
        const input = eventGateInput(g.k, g.state, d)
        expect(input.cast.map((c) => c.id)).toEqual([npc])
        expect(input.cast[0]!.name).not.toBe('')
        expect(typeof input.cast[0]!.affinity).toBe('number')
        expect(Array.isArray(input.cast[0]!.tags)).toBe(true)
        const r = g.tasks.get('scene_gate')!.check({ enter: true, nature: 'mutual', circles: [[g.state.pc, npc]], reason: '順著情境' }, input as never, { settings: {} } as never) as { ok: boolean; errors?: string[] }
        expect(r.errors ?? []).toEqual([])
        expect(r.ok).toBe(true)
        expect(gateTriggerLine(input, false)).toContain('這一步寫好了：這個結果本來就走向這一場。')
        done = true
      }
      expect(done, '40 個種子都沒擲過檢定').toBe(true)
    })
  }
})

describe('0bu Q6 正式世界：bq_jo_3「用平穩的口氣下令」成功，trigger 帶「這一步寫好了」', () => {
  it('成功（含大成功）：leadsOk、行文不含「失敗」；cast 有喬', () => {
    let done = 0
    for (let seed = 1; seed <= 30 && done < 2; seed++) {
      const g = formalGame(seed)
      withFlags(g, ['bq_jo_2', 'bq_wait_jo_2'], 23)
      const win = openNode(g, 'bq_jo', 'bq_jo_3', 'b_hive_east')
      const d = actNode(g.k, g.state, win.options[0]!.label)
      if (!d.outcome.result.startsWith('success')) continue
      done++
      const input = eventGateInput(g.k, g.state, d)
      expect(input.trigger.leadsOk).toBe(true)
      expect(input.trigger.leads).toBeUndefined()
      const line = gateTriggerLine(input, false)
      expect(line).toContain('這一步寫好了：這個結果本來就走向這一場。')
      expect(line).not.toContain('失敗也算')
      expect(input.cast.map((c) => c.id)).toContain('npc_jo')
    }
    expect(done, '30 個種子裡擲成功的不夠').toBe(2)
  })
})
