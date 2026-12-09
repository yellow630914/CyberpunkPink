// 0bd：露露餐館的老闆是露露（dev/work/0bd-content-fixes.md）。用正式包開局，每個時段走進露露餐館（b_hive_east／F6），顧店的人要是具名的露露。
// 放長冒煙（tests/long，不進主套件）；跑法：npx vitest run --config vitest.long.config.ts 0bd-lulu。建角照 formal-npcs。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game, facilityRoomDef } from '../../src'
import { RULES_PACK } from '../../data'
import { segmentOf } from '../../src/core/util/time'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { counterOf } from '../../src/features/npcs'
import { arrive } from '../../src/features/world/arrive'

vi.setConfig({ testTimeout: 280_000 })

const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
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

const systemDraft = (action: string, changes: unknown[], summary: string) => ({ kind: 'system' as const, action, location: {}, party: [], timeline: [], changes: changes as never[], outcome: { result: 'ok', summary } })

/** 走進某個街區（開地圖、站到入口；world.arrive）：第一次走進一區時引擎在這時建那一區的名單。 */
function placeAt(g: Game, _district: string, block: string, facility?: string): void {
  // 0r-5：有小地圖的設施裡的人在店裡（街上的 F 不站人），要進到那一間才看得到；沒有小地圖的照舊站在街區入口
  const inside = facility !== undefined && facilityRoomDef(g.k, block, facility) !== null
  g.commit(inside ? arrive(g.k, g.state, block, facility) : arrive(g.k, g.state, block))
  clear(g)
}

/** 時間往後推，推到某個時段的開頭附近（每次 30 分鐘；最多推兩天）。 */
function goTo(g: Game, segment: string): void {
  for (let i = 0; i < 96 && segmentOf(g.state.time, g.k.timeRules) !== segment; i++) {
    g.commit(systemDraft('test.time', [{ op: 'time', minutes: 30 }], '（測試）時間往後') as never)
    clear(g)
  }
  expect(segmentOf(g.state.time, g.k.timeRules)).toBe(segment)
}

function start(): Game {
  const g = newFormal()
  const draft = draftFor(g, 'hive')
  expect(creationBlocks(g.k, g.state, draft)).toEqual([])
  g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
  clear(g)
  return g
}


describe('0bd：露露餐館的顧店的人', () => {
  it('每個時段站在櫃台的都是具名的露露，不是無名的「老闆」', () => {
    const g = start()
    placeAt(g, 'hive', 'b_hive_east')
    for (const seg of ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late']) {
      goTo(g, seg)
      placeAt(g, 'hive', 'b_hive_east', 'F6')
      expect(counterOf(g.k, g.state)?.host, seg).toEqual({ id: 'npc_lulu', name: '露露', kind: 'npc' })
    }
  })
})
