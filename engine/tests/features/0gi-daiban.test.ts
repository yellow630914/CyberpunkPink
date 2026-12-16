// 0gi（dev/work/0gi-daiban.md）：歡場開場任務的「代班」（org_pleasure 3c）照玩家真的看得到、按得到的路走一遍，用正式包。
// 不變式 3035。
//
// 0g4 的測試是綠的，因為它直接呼叫 launch(任務, 3c) 與 shift(…, 'awake')：沒有檢查玩家畫面上有沒有這些入口、
// 3c 做完給玩家看的字是什麼、帶不帶做法。這裡的步驟全部只用玩家畫面上列得出來的東西：
//   格子「這裡」的項目與附近的人身上的項目（nearbyPeople.uses：打工、任務：代班）、打工視窗的 jobsHere（做法 modes）、
//   事件視窗的選項、任務點的結果文字。
// 不打真的 API；AI 關著。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { gridPeople, gridView, segmentOf } from '../../src/core'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { nearbyPeople } from '../../src/features/npcs'
import { QUEST_ACTIVITY, actNode, parseUseId, questLog, windowOf } from '../../src/features/quest'
import { startPlan } from '../../src/features/quest/start'
import { sceneRawOf } from '../../src/features/scene'
import { arrive } from '../../src/features/world/arrive'
import { jobsHere, shift, shiftBlock } from '../../src/features/work'

vi.setConfig({ testTimeout: 120_000 })

const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, any>>> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
const JOB = 'jb_hanmu_doll'
const PICK = '在半夢代班接待那位編輯'

function newFormal(): Game {
  return new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
}

function draftFor(g: Game, origin: string): CreationDraft {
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
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] }
}

function clear(g: Game): void {
  for (let n = 0; n < 20 && eventView(g.k, g.state); n++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

const sys = (action: string, changes: unknown[]) => ({ kind: 'system' as const, action, location: {}, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary: action } })

/** 走到玩家身邊的人旁邊（格子上的相鄰格都試，直到 near）。 */
function walkNextTo(g: Game, npc: string): void {
  const at = gridPeople(g.k, g.state).find((p) => p.id === npc)!.at as [number, number]
  for (const to of [[at[0] - 1, at[1]], [at[0], at[1] + 1], [at[0], at[1] - 1], [at[0] + 1, at[1]]] as Array<[number, number]>) {
    if (g.gridMove(to).status !== 'applied') continue
    if (gridPeople(g.k, g.state).find((p) => p.id === npc)?.near) return
  }
  throw new Error(`走不到 ${npc} 旁邊`)
}

/** 玩家一路做到 3 的選擇為止（1 半夢的後門、2 琥珀的桌子，各自走到對應的位置），選「在半夢代班」；回到 3c 開著的狀態。 */
function toDaiban(): Game {
  const g = newFormal()
  g.newGame({ seed: SEED, setup: (s, k) => buildCreationReport(k, s, draftFor(g, 'pleasure')) })
  clear(g)
  g.commit(sys('quest.start', startPlan(g.k, g.state, 'org_pleasure')!.changes) as never)
  const play = (node: string, label?: string) => {
    g.launch(QUEST_ACTIVITY, { quest: 'org_pleasure', node })
    clear(g)
    for (let t = 0; t < 8 && windowOf(g.state); t++) { g.commit(actNode(g.k, g.state, label)); clear(g) }
  }
  g.commit(arrive(g.k, g.state, 'b_kabuki42_mid_north', 'F1')); clear(g)
  play('1')
  for (let i = 0; i < 96 && segmentOf(g.state.time, g.k.timeRules) !== 'prime'; i++) { g.commit(sys('t', [{ op: 'time', minutes: 30 }]) as never); clear(g) }
  g.commit(arrive(g.k, g.state, 'b_kabuki42_mid_north', 'F1')); clear(g)
  walkNextTo(g, 'npc_amber')
  play('2')
  play('3', PICK)
  return g
}

describe('0gi：代班（org_pleasure 3c）玩家路徑', () => {
  it('3c 的入口只在夢露身上（站到櫃台旁邊才列）：任務：代班 與 打工 並列；站在別處列不到', () => {
    const g = toDaiban()
    // 還沒走到夢露旁邊：這裡的項目沒有，旁邊的人（琥珀）身上也沒有
    expect(gridView(g.k, g.state)!.here.uses.map((u) => u.id)).not.toContain('quest.open:org_pleasure:3c')
    const np0 = nearbyPeople(g.k, g.state)
    expect([...np0.near, ...np0.folded].flatMap((p) => (p.uses ?? []).map((u) => u.id))).not.toContain('work.shift')
    walkNextTo(g, 'npc_monroe')
    const np = nearbyPeople(g.k, g.state)
    const monroe = [...np.near, ...np.folded].find((p) => p.id === 'npc_monroe')!
    const uses = (monroe.uses ?? []).map((u) => u.id)
    expect(uses).toContain('work.shift')
    expect(uses).toContain('quest.open:org_pleasure:3c')
    expect((monroe.uses ?? []).find((u) => u.id === 'work.shift')!.block).toBeNull()
  })

  it('按「任務：代班」：這個點是 story，馬上做完（不花時間、不開事件、不開場景）；3e 還沒開（0hb：要等打工遇到編輯、接待成功才開）；事件只是排進去', () => {
    const g = toDaiban()
    walkNextTo(g, 'npc_monroe')
    const np = nearbyPeople(g.k, g.state)
    const use = [...np.near, ...np.folded].find((p) => p.id === 'npc_monroe')!.uses!.find((u) => u.id.startsWith('quest.open:'))!
    const p = parseUseId(use.id)!
    const t0 = JSON.stringify(g.state.time)
    g.launch(QUEST_ACTIVITY, p)
    expect(JSON.stringify(g.state.time)).toBe(t0)
    expect(eventView(g.k, g.state)).toBeNull()
    expect(sceneRawOf(g.state)).toBeNull()
    const q = questLog(g.k, g.state).flatMap((x: any) => x.quests).find((x: any) => x.id === 'org_pleasure')
    expect(JSON.stringify(q)).not.toContain('3e')
  })

  it('接著要打工才會等到編輯：jobsHere 列得出「半夢・人偶館」，有兩種做法；沒選做法上不了班（原因寫得清楚），選清醒模式就能上', () => {
    const g = toDaiban()
    walkNextTo(g, 'npc_monroe')
    g.launch(QUEST_ACTIVITY, { quest: 'org_pleasure', node: '3c' })
    const v = jobsHere(g.k, g.state).find((j) => j.id === JOB)
    expect(v, '打工視窗列得出半夢・人偶館').toBeTruthy()
    expect(v!.modes.map((m) => m.id)).toEqual(['chip', 'awake'])
    expect(v!.modes.find((m) => m.id === 'awake')!.options.length).toBeGreaterThan(0)
    // UI 沒有選做法就送（0gi 之前 store 固定送 undefined）：引擎擋下，這就是玩家按了上班沒反應的原因
    expect(shiftBlock(g.k, g.state, JOB, 2, undefined, undefined)).toMatch(/要先選一種做法/)
    expect(shiftBlock(g.k, g.state, JOB, 2, 'awake', undefined)).toBeNull()
  })

  it('整條路：任務：代班 → 打工（清醒模式 2 小時）→ 事件「代班接待那位編輯」→ 選不戴晶片 → 成人場景開起來', () => {
    const g = toDaiban()
    walkNextTo(g, 'npc_monroe')
    g.launch(QUEST_ACTIVITY, { quest: 'org_pleasure', node: '3c' })
    expect(eventView(g.k, g.state)).toBeNull()
    expect(segmentOf(g.state.time, g.k.timeRules)).toBe('prime')
    g.commit(shift(g.k, g.state, JOB, 2, 'awake'))
    const ev = eventView(g.k, g.state)
    expect(ev, '下班前編輯進來').not.toBeNull()
    // 0hb：選項照打工選的做法出現（清醒模式有 o2；戴晶片的 o1 要選晶片模式）；0jl：不進場景的 o3 不看做法，都在
    expect(ev!.options.map((o) => o.id)).toEqual(['o2', 'o3'])
    g.commit(chooseOption(g.k, g.state, 'o2'))
    expect(sceneRawOf(g.state)).toMatchObject({ nature: 'work', role: 'worker' })
  })

  it('玩家讀到的字：3c 的敘事不含設計說明（資料要重建 pack.json 才會綠）', () => {
    const q = FORMAL.content.quest!.find((x) => x.id === 'org_pleasure')!
    const n = q.nodes.find((x: any) => x.id === '3c')
    const shown = `${n.text ?? ''}${n.success?.text ?? ''}`
    expect(shown).not.toMatch(/AUDIT|puppet_amnesia|ev_q_org|adult_scene|cast|gen:|`|客人由程式生成|設計說明|設計備註|0gi/)
    expect(shown).toMatch(/夢露/)
    expect(shown).toMatch(/櫃台/)
  })
})
