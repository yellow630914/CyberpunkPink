// 0ju-A（待修清單 0ju 的引擎與資料部分；使用者原則：近似、最小）。
// 不變式 3695：
//   ① 歡場任務點 3「狗仔，或者代班」掛在夢露身上（at npc 夢露，照任務點 2 琥珀的寫法）：站在夢露旁（店內）有「任務：狗仔，或者代班」，
//      日誌與備忘錄的地點是「跟著 夢露」（帶得了路）。
//   ② 走過去（grid.move 到那一格）進神社：進店那一份報告帶 enter_facility（where.facility 是設施種類 shrine）；新年參拜事件寫 guarantee_once，第一次站到神社那一格一定出。
//   ③ 玩家看得到的字裡沒有工單號開頭的括號備註（「（0js-A：…）」）；轉換器的規則在 tools/import/dev_text.py（test_0dm.py）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { gridPeople, segmentOf } from '../../src/core'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { nearbyPeople } from '../../src/features/npcs'
import { QUEST_ACTIVITY, actNode, questLog, windowOf } from '../../src/features/quest'
import { startPlan } from '../../src/features/quest/start'
import { arrive, worldView } from '../../src/features/world'

vi.setConfig({ testTimeout: 120_000 })

const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, any>>> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)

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

function walkNextTo(g: Game, npc: string): void {
  const at = gridPeople(g.k, g.state).find((p) => p.id === npc)!.at as [number, number]
  for (const to of [[at[0] - 1, at[1]], [at[0], at[1] + 1], [at[0], at[1] - 1], [at[0] + 1, at[1]]] as Array<[number, number]>) {
    if (g.gridMove(to).status !== 'applied') continue
    if (gridPeople(g.k, g.state).find((p) => p.id === npc)?.near) return
  }
  throw new Error(`走不到 ${npc} 旁邊`)
}

describe('0ju-A ①：「狗仔，或者代班」掛在夢露身上', () => {
  it('資料：任務點 3 與 3c 的 at 是夢露（3c 改掛夢露：0jv，不變式 3700）；3d、3e 照舊在半夢的街區', () => {
    const q = FORMAL.content.quest!.find((x) => x.id === 'org_pleasure')!
    const node = (id: string): Record<string, any> => q.nodes.find((n: Record<string, any>) => n.id === id)
    expect(node('3').at).toEqual({ where: 'npc', npc: 'npc_monroe' })
    expect(node('2').at).toEqual({ where: 'npc', npc: 'npc_amber' })
    expect(node('3c').at).toEqual({ where: 'npc', npc: 'npc_monroe' })
    expect(node('3d').at.where).toBe('block')
  })

  it('玩家路徑：琥珀那步做完，日誌的地點是「跟著 夢露」；人在店內站到夢露旁有「任務：狗仔，或者代班」，按得開', () => {
    const g = newFormal()
    g.newGame({ seed: SEED, setup: (s, k) => buildCreationReport(k, s, draftFor(g, 'pleasure')) })
    clear(g)
    g.commit(sys('quest.start', startPlan(g.k, g.state, 'org_pleasure')!.changes) as never)
    const play = (node: string) => {
      g.launch(QUEST_ACTIVITY, { quest: 'org_pleasure', node })
      clear(g)
      for (let t = 0; t < 8 && windowOf(g.state); t++) { g.commit(actNode(g.k, g.state)); clear(g) }
    }
    g.commit(arrive(g.k, g.state, 'b_kabuki42_mid_north', 'F1')); clear(g)
    play('1')
    for (let i = 0; i < 96 && segmentOf(g.state.time, g.k.timeRules) !== 'prime'; i++) { g.commit(sys('t', [{ op: 'time', minutes: 30 }]) as never); clear(g) }
    g.commit(arrive(g.k, g.state, 'b_kabuki42_mid_north', 'F1')); clear(g)
    walkNextTo(g, 'npc_amber')
    play('2')

    const org = (): any => questLog(g.k, g.state).flatMap((x: any) => x.quests).find((x: any) => x.id === 'org_pleasure')
    expect(org().open.map((n: any) => n.node)).toEqual(['3'])
    expect(org().open[0].where).toMatchObject({ kind: 'npc', id: 'npc_monroe', name: '跟著 夢露' })
    expect(org().open[0].where.hint).toMatch(/半夢/)

    walkNextTo(g, 'npc_monroe')
    const np = nearbyPeople(g.k, g.state)
    const monroe = [...np.near, ...np.folded].find((p) => p.id === 'npc_monroe')!
    const uses = (monroe.uses ?? []).filter((u) => u.id.startsWith('quest.open:org_pleasure:3'))
    expect(uses.map((u) => u.id)).toEqual(['quest.open:org_pleasure:3'])
    g.launch(QUEST_ACTIVITY, { quest: 'org_pleasure', node: '3' })
    expect(windowOf(g.state)).not.toBeNull()
  })
})

describe('0ju-A ②：走過去進神社有觸發 enter_facility', () => {
  it('從神社坡入口走到稻荷神社那一格：進店的報告帶 enter_facility（shrine）', () => {
    const g = newFormal()
    g.newGame({ seed: SEED, setup: (s, k) => buildCreationReport(k, s, draftFor(g, 'pleasure')) })
    clear(g)
    g.commit(arrive(g.k, g.state, 'b_sakuramachi_shrine_hill', 'E1')); clear(g)
    const f1 = worldView(g.k, g.state)!.facilities.find((f) => f.marker === 'F1')!
    const r = g.gridMove(f1.at as [number, number])
    expect(r.status, r.reason).toBe('applied')
    const points = r.reports.flatMap((x) => x.triggers ?? [])
    expect(points).toContainEqual({ point: 'enter_facility', where: { district: 'sakuramachi', block: 'b_sakuramachi_shrine_hill', facility: 'shrine', marker: 'F1' } })
  })
})

describe('0ju-A ③：玩家看得到的字沒有工單號開頭的括號備註', () => {
  it('整包（不含 design_note、note）掃：沒有「（0xx-…：」', () => {
    const rx = /[（(]0[a-z]{2}(?:-[A-Za-z0-9]+)*[：:]/
    const hits: string[] = []
    const walk = (o: unknown, path: string): void => {
      if (typeof o === 'string') { if (rx.test(o)) hits.push(`${path}：${o.slice(0, 40)}`); return }
      if (Array.isArray(o)) { o.forEach((v, i) => walk(v, `${path}/${i}`)); return }
      if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if (k !== 'design_note' && k !== 'note') walk(v, `${path}/${k}`)
    }
    walk(FORMAL.content, '')
    expect(hits).toEqual([])
  })
})
