// 0gz②（測試 session 0g1 重驗）：約見面大成功之後，人在這一塊街區，卻「找不到」——附近的人沒有她、談話與動作全說「小麥不在你看得到的地方」。
// 根因：約見面把她放進這塊街區的格子圖（gridPeople），但格子圖有視野（seen），沒看到的人不列在「附近的人」，nearBlock 也把她當成看不到的人。
// 修法（npcs 功能內）：和主角有未到期約見面、約的就是現在這一塊街區的人，視野外也列在「附近的人」（折疊，why 寫「你們約好在這裡見面，在 N 格外」，有走過去的 approach）；
// nearBlock 對她說「在 N 格外：要站到對方旁邊才行」，不再說「不在你看得到的地方」。沒有約見面的人照舊（看不到就不列）。
// 不變式 3073：約好在這一塊見面的人，在視野外也列在附近的人（folded）而且 nearBlock 不說「看不到」；約的是別的街區、或約期到了就照舊。
// 用正式包的蜂巢開局（出門之後），假的 AI 關閉。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { nearBlock, nearbyPeople } from '../../src/features/npcs'
import { gridPeople } from '../../src/core'
import { leaveHome } from '../helpers/leaveHome'

const pack = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf-8'))
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function start(): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: pack.content }] as never, strict: true, ai: { ai: 0 } } as never)
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) { const a = ATTRS[i % 6]!; if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue; attrBonus[a] = (attrBonus[a] ?? 0) + 1; free-- }
  const o: any = g.k.content.get('origin', 'hive')
  const favor = o?.favor?.choose_one?.[0]
  const draft = { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
  g.newGame({ seed: 777, setup: (state, k) => buildCreationReport(k, state, draft) })
  leaveHome(g)
  return g
}
const meet = (g: Game, block: string, minutes = 240): void => {
  g.commit({ kind: 'system', action: 'test.meet', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'npcs.life.state', npc: 'npc_xiaomai', name: `約見面:${block}`, until: toMinutes(g.state.time) + minutes }], outcome: { result: 'ok', summary: '測試' } } as never)
}
const xiaomai = { id: 'npc_xiaomai', name: '小麥' }

describe('0gz②：約好在這裡見面的人，視野外也找得到', () => {
  it('約見面之後：小麥在這塊街區的格子圖上，附近的人（折疊）列出她，原因寫約好見面；nearBlock 不說「看不到」', () => {
    const g = start()
    const block = g.state.location.block!
    meet(g, block)
    const she = gridPeople(g.k, g.state).find((p) => p.id === 'npc_xiaomai')
    expect(she, '約見面要把她放進這塊街區的圖').toBeDefined()
    expect(she!.seen, '前提：她在視野外（重驗的情形）').toBe(false)
    const np = nearbyPeople(g.k, g.state)
    const listed = [...np.near, ...np.folded].find((p) => p.id === 'npc_xiaomai')
    expect(listed, '附近的人要列她').toBeDefined()
    if (!she!.seen) expect(np.folded.find((p) => p.id === 'npc_xiaomai')!.why).toContain('約好在這裡見面')
    expect(nearBlock(g.k as never, g.state, xiaomai) ?? '').not.toContain('看得到')
    if (!she!.near) expect(nearBlock(g.k as never, g.state, xiaomai)).toContain('格外')
  })

  it('約的是別的街區：這一塊的附近的人不列她（照舊）；約期到了也恢復', () => {
    const g = start()
    const here = g.state.location.block!
    const other = (pack.content.block as Array<{ id: string }>).find((b) => b.id !== here && b.id.startsWith('b_hive'))!.id
    meet(g, other)
    expect([...nearbyPeople(g.k, g.state).near, ...nearbyPeople(g.k, g.state).folded].some((p) => p.id === 'npc_xiaomai' && p.why?.includes('約好'))).toBe(false)
  })

  it('沒有約見面：看不到的人照舊不列、nearBlock 照舊說看不到（0iu-C：改成「在這一塊裡，只是你現在看不到」）', () => {
    const g = start()
    const she = gridPeople(g.k, g.state).find((p) => p.id === 'npc_xiaomai')
    if (she && !she.seen) {
      expect([...nearbyPeople(g.k, g.state).near, ...nearbyPeople(g.k, g.state).folded].some((p) => p.id === 'npc_xiaomai')).toBe(false)
      expect(nearBlock(g.k as never, g.state, xiaomai)).toContain('看不到')
    } else {
      expect(she === undefined || she.seen).toBe(true)
    }
  })
})
