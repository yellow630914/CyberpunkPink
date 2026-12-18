// 0bt（dev/work/0bt-quest-always-gate.md）：bq_jo_3 的場景（Q6）、bq_mugi 第 3 步走得完（不變式 2862）。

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
import { sceneInterrupt, sceneRawOf } from '../../src/features/scene'
import { leaveHome } from '../helpers/leaveHome'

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



const withFlags = (g: Game, fs: string[], hour: number): void => {
  for (const f of fs) { g.state.flags[`story:${f}`] = true; g.state.flags[f] = true }
  g.state.time.hour = hour
}

describe('0bt Q6 正式世界：bq_jo_3「用平穩的口氣下令」（預設內容開關）', () => {
  it('擲成功（含大成功）時報告帶場景、commit 之後場景開起來、喬在場；沒有內容開關讓它退化', () => {
    let done = 0
    for (let seed = 1; seed <= 30 && done < 2; seed++) {
      const g = formalGame(seed)
      withFlags(g, ['bq_jo_2', 'bq_wait_jo_2'], 23)
      expect(g.state.rules.contentOff ?? []).toEqual([])
      const win = openNode(g, 'bq_jo', 'bq_jo_3', 'b_hive_east')
      const label = win.options[0]!.label
      expect(label).toBe('用平穩的口氣下令')
      const d = actNode(g.k, g.state, label)
      if (!d.outcome.result.startsWith('success')) continue
      done++
      expect((d.launch ?? []).filter((l) => l.kind === 'scene')).toHaveLength(1)
      g.commit(d)
      expect(sceneRawOf(g.state), '場景沒開起來').not.toBeNull()
      expect(g.state.actors.npc_jo).toBeDefined()
    }
    expect(done, '30 個種子裡擲成功的不夠').toBe(2)
  })
})

describe('0bt bq_mugi 第 3 步：三個選項都走得到結局', () => {
  it('3a 的第一個選項（always）擲成功或失敗都立結局旗標並結束這條線', () => {
    const seen = new Set<string>()
    for (let seed = 1; seed <= 40 && seen.size < 2; seed++) {
      const g = formalGame(seed)
      withFlags(g, ['bq_mugi_2', 'bq_wait_mugi_2'], 21)
      const win = openNode(g, 'bq_mugi', 'bq_mugi_3a', 'b_hive_tower4')
      const d = actNode(g.k, g.state, win.options[0]!.label)
      const kind = d.outcome.result.startsWith('fail') ? 'fail' : 'ok'
      if (seen.has(kind)) continue
      seen.add(kind)
      g.commit(d)
      // 0ki：結局獎勵等場景結束才結算（場景開著的時候線還在進行中、結局旗標還沒立）
      expect(sceneRawOf(g.state), `${kind}：場景沒開起來`).not.toBeNull()
      expect(g.state.flags['story:bq_mugi_end_sky'] ?? g.state.flags.bq_mugi_end_sky, `${kind}：場景還沒結束就立了結局旗標`).toBeFalsy()
      expect(readStore(g.state).active.bq_mugi, `${kind}：場景還沒結束線就結束了`).toBeDefined()
      g.commit(sceneInterrupt(g.k, g.state))
      expect(g.state.flags['story:bq_mugi_end_sky'] ?? g.state.flags.bq_mugi_end_sky, `${kind}：沒有立結局旗標`).toBe(true)
      const store = readStore(g.state)
      expect(store.active.bq_mugi, `${kind}：線還在進行中`).toBeUndefined()
    }
    expect([...seen].sort()).toEqual(['fail', 'ok'])
  })
})
