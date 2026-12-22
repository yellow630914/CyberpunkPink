// 0g9（dev/work/0g9-amber-table.md）：琥珀的桌子打不開。歡場出身的開場任務（org_pleasure）第 2 點「琥珀的桌子」掛在人身上（at.where: npc），
// 玩家站到她旁邊卻沒有任何入口：格子上的「任務：…」只在標記格列（k.grid.usesOf），琥珀不是半夢的主人（顧店的是夢露），人身上的用途也沒有任務。
// 0g4 的測試是綠的，因為它直接叫 g.launch('quest', …) 開任務點，沒有問玩家看得到的入口（格子的項目、對話選單的話題）——這一張的測試只走玩家能按的東西：
//   · 格子上的項目：gridView().here.uses → 照 parseUseId 開（介面的 runUse → store 的 quest.open 就是 game.launch）；
//   · 對話選單：interactions 的話題列（kind npc_topic）→ 介面的 talkAbout → talkQuest。
// 不變式 3007。全部用正式包（engine/packs/base/pack.json）、AI 關著。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { gridPeople, gridView, segmentOf } from '../../src/core'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { interactions, nearbyPeople } from '../../src/features/npcs'
import { NODE_ACT, QUEST_ACTIVITY, actNode, parseUseId, questLog, questMarkers, talkQuest, windowOf } from '../../src/features/quest'
import { startPlan } from '../../src/features/quest/start'
import { arrive } from '../../src/features/world/arrive'
import { enterFacility } from '../../src/features/world/room'

vi.setConfig({ testTimeout: 120_000 })

const SEED = 20261121
const BLOCK = 'b_kabuki42_mid_north'
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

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

function start(): Game {
  const g = newFormal()
  const draft = draftFor(g, 'pleasure')
  expect(creationBlocks(g.k, g.state, draft)).toEqual([])
  g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
  clear(g)
  return g
}

const systemDraft = (action: string, changes: unknown[], summary: string) => ({ kind: 'system' as const, action, location: {}, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } })

function waitFor(g: Game, segment: string): void {
  for (let i = 0; i < 96 && segmentOf(g.state.time, g.k.timeRules) !== segment; i++) {
    g.commit(systemDraft('test.time', [{ op: 'time', minutes: 30 }], '（測試）時間往後') as never)
    clear(g)
  }
  expect(segmentOf(g.state.time, g.k.timeRules)).toBe(segment)
}

/** 半夢的門（F1）在街區圖上的格子。 */
const doorOf = (g: Game): [number, number] => (g.k.content.get('special_map', 'map_b_kabuki42_mid_north') as unknown as { sheets: Array<{ cells?: Array<{ id: string; at: [number, number] }> }> }).sheets[0]!.cells!.find((c) => c.id === 'F1')!.at

/** 玩家點格子：走過去（和介面的 walk 同一條，game.gridMove）。 */
function walkTo(g: Game, to: [number, number]): void {
  const r = g.gridMove(to)
  expect(r.status, r.reason).toBe('applied')
  clear(g)
}

/** 走到某個人旁邊：試他四邊的格子，走上去之後他要在「相鄰」裡。 */
function walkBeside(g: Game, id: string): void {
  const at = gridPeople(g.k, g.state).find((p) => p.id === id)?.at
  expect(at, `${id} 不在這張圖上`).toBeTruthy()
  for (const to of [[at![0] - 1, at![1]], [at![0], at![1] + 1], [at![0], at![1] - 1], [at![0] + 1, at![1]]] as Array<[number, number]>) {
    if (g.gridMove(to).status !== 'applied') continue
    if (gridPeople(g.k, g.state).find((p) => p.id === id)?.near) return
  }
  throw new Error(`走不到 ${id} 旁邊`)
}

/** 站的這一格現在列出來的項目（介面右欄「這裡」讀的 gridView().here.uses）。 */
const hereUses = (g: Game) => gridView(g.k, g.state)!.here.uses

/** 介面的 runUse：格子上的「任務：…」項目 → store 的 quest.open（game.launch）。回傳是不是開成。 */
function pressUse(g: Game, id: string): void {
  const u = parseUseId(id)
  expect(u, `${id} 不是任務的項目`).toBeTruthy()
  g.launch(QUEST_ACTIVITY, { quest: u!.quest, node: u!.node })
  clear(g)
}

/** 把任務視窗做到關（檢定失敗可以再試，每次過一小時）。 */
function finishWindow(g: Game, label?: string): void {
  for (let t = 0; t < 8 && windowOf(g.state); t++) { g.commit(actNode(g.k, g.state, label)); clear(g) }
  expect(windowOf(g.state)).toBeNull()
}

/** 對話選單裡琥珀這條線（org_pleasure）的話題列（她還有別的線的「談那件事」，不算）。 */
const topicRow = (g: Game, npc: string) => interactions(g.k, g.state, npc).find((r) => r.kind === 'npc_topic' && r.topic?.id === 'quest:org_pleasure')

/** 開任務線，白天站到半夢的門口（玩家走過去；店還沒開，location 不在店裡）。 */
function atDoorByDay(g: Game): void {
  g.commit(systemDraft('quest.start', startPlan(g.k, g.state, 'org_pleasure')!.changes, '開始 org_pleasure。') as never)
  expect(segmentOf(g.state.time, g.k.timeRules)).toBe('morning')
  g.commit(arrive(g.k, g.state, BLOCK)); clear(g)
  walkTo(g, doorOf(g))
}

/** 晚上 19:00 進店（門上的「進去」→ world.enter），做第 1 點「半夢的後門」（店裡門口那一格的項目）。 */
function intoShopAtNight(g: Game): void {
  waitFor(g, 'prime')
  const enter = hereUses(g).find((u) => u.id === 'world.enter')
  expect(enter?.block, '19:00 後「進去：半夢」還灰著').toBeNull()
  g.commit(enterFacility(g.k, g.state)); clear(g)
  expect(gridView(g.k, g.state)!.kind).toBe('facility')
  // 不變式 4406：人已經在店裡，提示不再寫「要進店才做得了」
  expect(nodeWhere(g, '1')?.hint).toBe('營業 19:00～07:00')
  const u1 = hereUses(g).find((u) => u.id === 'quest.open:org_pleasure:1')
  expect(u1, '店裡門口沒有「任務：半夢的後門」').toBeTruthy()
  expect(u1!.block).toBeNull()
  pressUse(g, u1!.id)
}

const openNodes = (g: Game): string[] => questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === 'org_pleasure')!.open.map((n) => n.node)
const nodeWhere = (g: Game, node: string) => questLog(g.k, g.state).flatMap((x) => x.quests).find((x) => x.id === 'org_pleasure')!.open.find((n) => n.node === node)!.where

describe('0g9 琥珀的桌子：玩家照 A 路走得到', () => {
  it('A2 白天只走到半夢門口：進去灰著寫營業時間、列不出第 1 點；備忘錄（日誌）寫 19:00 才開', () => {
    const g = start()
    atDoorByDay(g)
    expect(g.state.location).toEqual({ district: 'kabuki42', block: BLOCK }) // 走上店的門不算在店裡
    const uses = hereUses(g)
    expect(uses.find((u) => u.id === 'world.enter')?.block).toContain('營業時間')
    expect(uses.some((u) => u.id.startsWith('quest.open:'))).toBe(false) // 掛在「店裡」的任務點，白天沒有入口——所以日誌要寫得出為什麼
    expect(openNodes(g)).toEqual(['1'])
    expect(nodeWhere(g, '1')?.hint).toBe('營業 19:00～07:00；沒開的時候進不去，這一步要進店才做得了')
    // 地圖上的回報點照樣標在半夢的門，帶同一句提示（點開標記清單的人也看得到幾點開）
    const mark = questMarkers(g.k, g.state, { district: 'kabuki42', block: BLOCK }).find((m) => m.node === '1')
    expect(mark?.where.hint).toBe('營業 19:00～07:00；沒開的時候進不去，這一步要進店才做得了')
  })

  it('①晚上 19:00 進店做「半夢的後門」→ ②站到琥珀旁邊，對話選單有「任務：琥珀的桌子」，談了就開視窗；做完話題收起來、第 3 點開著', () => {
    const g = start()
    atDoorByDay(g)
    intoShopAtNight(g)
    expect(openNodes(g)).toEqual(['2'])

    // A3：日誌寫得出她在哪、幾點在
    expect(nodeWhere(g, '2')).toMatchObject({ kind: 'npc', id: 'npc_amber', name: '跟著 琥珀' })
    expect(nodeWhere(g, '2')?.hint).toContain('平常：')
    expect(nodeWhere(g, '2')?.hint).toContain('19:00～03:00 在半夢（中城段・北）')

    // 站到她旁邊
    expect(gridPeople(g.k, g.state).find((p) => p.id === 'npc_amber'), '19:00 後琥珀不在半夢').toBeTruthy()
    walkBeside(g, 'npc_amber')
    // 舊的入口都沒有任務（0g9 的 bug：這一格不是標記格、她也不是顧店的人）——不靠它，走對話選單
    expect(hereUses(g).some((u) => u.id.startsWith('quest.open:'))).toBe(false)
    expect(nearbyPeople(g.k, g.state).near.map((p) => p.id)).toContain('npc_amber')
    const row = topicRow(g, 'npc_amber')
    expect(row, '對話選單沒有「任務：琥珀的桌子」').toBeTruthy()
    expect(row).toMatchObject({ kind: 'npc_topic', name: '任務：琥珀的桌子', ok: true, reason: null, topic: { id: 'quest:org_pleasure', act: NODE_ACT } })

    // 不變式 4407：「附近的人」的卡片也直接帶這件任務（和對話選單同一條路）
    expect(nearbyPeople(g.k, g.state).near.find((p) => p.id === 'npc_amber')?.topics).toEqual([{ id: 'quest:org_pleasure', label: '任務：琥珀的桌子', act: NODE_ACT }])
    // 介面的 talkAbout：e.quest.talk(線 id) → talkQuest，commit；視窗開在第 2 點
    g.commit(talkQuest(g.k, g.state, 'org_pleasure'))
    expect(windowOf(g.state)).toMatchObject({ quest: 'org_pleasure', node: '2' })
    finishWindow(g)
    expect(openNodes(g)).toContain('3') // 做完：旗標立起、第 3 點（選項）開著
    expect(topicRow(g, 'npc_amber')).toBeUndefined() // 掛在她身上的點做完了，話題收起來
  })

  it('不在旁邊：話題灰掉、寫原因；傳訊（遠端）談不了回報；站遠了 talkQuest 也被擋下，視窗沒開', () => {
    const g = start()
    atDoorByDay(g)
    intoShopAtNight(g)
    // 剛進店站在門口，琥珀在店的另一頭
    const row = topicRow(g, 'npc_amber')
    expect(row, '不在旁邊也要列（灰掉）').toBeTruthy()
    expect(row!.ok).toBe(false)
    expect(row!.reason).toMatch(/旁邊|不在這裡/)
    expect(() => talkQuest(g.k, g.state, 'org_pleasure')).toThrow(/旁邊|不在這裡/)
    expect(() => talkQuest(g.k, g.state, 'org_pleasure', { remote: true })).toThrow('這要當面說。')
    expect(windowOf(g.state)).toBeNull()
  })

  it('標記：琥珀在店裡時，回報點蓋在她身上（介面照 people 找格子）；標記的 where 帶她的出沒時間', () => {
    const g = start()
    atDoorByDay(g)
    intoShopAtNight(g)
    const m = questMarkers(g.k, g.state, { district: 'kabuki42', block: BLOCK }).find((x) => x.node === '2')
    expect(m).toMatchObject({ role: 'report', where: { kind: 'npc', id: 'npc_amber', name: '琥珀' } })
    expect(m!.where.hint).toContain('19:00～03:00 在半夢（中城段・北）')
  })
})
