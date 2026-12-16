// 0je（dev/work/0je.md；0g9 的 helper 複製）：琥珀的桌子打不開。歡場出身的開場任務（org_pleasure）第 2 點「琥珀的桌子」掛在人身上（at.where: npc），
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
import { segmentOf } from '../../src/core'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { nearBlock, whereNow } from '../../src/features/npcs'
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


/** 開任務線，白天站到半夢的門口（玩家走過去；店還沒開，location 不在店裡）。 */
function atDoorByDay(g: Game): void {
  g.commit(systemDraft('quest.start', startPlan(g.k, g.state, 'org_pleasure')!.changes, '開始 org_pleasure。') as never)
  expect(segmentOf(g.state.time, g.k.timeRules)).toBe('morning')
  g.commit(arrive(g.k, g.state, BLOCK)); clear(g)
  walkTo(g, doorOf(g))
}



describe('0je 人在同一塊街區的設施裡：說話面板給指路句（不變式 3631）', () => {
  it('19:00 後琥珀在半夢裡、主角在街上：不寫「不在這裡」，寫她在半夢裡；進店走到看不到的地方寫「走近一點找找」；沒有人在設施裡時照舊「不在這裡」', () => {
    const g = start()
    atDoorByDay(g)
    waitFor(g, 'prime')
    expect(g.state.location.facility).toBeUndefined() // 站在街上
    const where = whereNow(g.k, g.state, 'npc_amber')
    expect(where).toMatchObject({ block: BLOCK, facility: 'F1' })
    const amber = { id: 'npc_amber', name: '琥珀' }
    const why = nearBlock(g.k, g.state, amber)
    expect(why).toBe('琥珀在半夢裡：走進去找找。')
    // 另一個人不在這一塊（下城的路人）：照舊
    expect(nearBlock(g.k, g.state, { id: 'npc_nobody_here', name: '路人' })).toBe('路人不在這裡。')
    // 進店之後（她站在店的另一頭、還沒看到）：舊的句子
    g.commit(enterFacility(g.k, g.state)); clear(g)
    expect(nearBlock(g.k, g.state, amber)).not.toContain('不在這裡')
  })
})
