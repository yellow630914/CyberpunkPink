// 驗收測試（FIX-npc-home 完成後從 tests/pending 搬來）：dev/work/FIX-npc-home.md（cpp-feature）。用正式包（engine/packs/base/pack.json）開局：
//  1. 固定 NPC 不等住處那一區的名單：不走進他住的那一區，直接到他上班的街區，在 NPCS 14.2 寫的時段看得到他（霜、雷、緋櫻朔）；
//  2. 固定 NPC 不佔名額：冠冕區、玻璃岸第一次走進去，名單裡生成的街坊、行者人數等於那一區 npc_gen 的 citizens、runners。
// 規格：NPC_SYSTEM 3.1（表下第一句）、3.2、5.2 節；NPCS 14.2；dev/adr/0078；不變式 2721、2722。
// 很慢（正式包）；長冒煙，不進主套件。
// 建角與走路照 tests/long/formal-npcs.test.ts。名額從包裡的 npc_gen 讀，不寫死（IMP-59 可能調名額）。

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
import { npcOf, npcsHere, readNpcs, whereNow } from '../../src/features/npcs'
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

/** 走進某個街區（world.arrive）：第一次走進一區時引擎在這時建那一區的名單。 */
function placeAt(g: Game, block: string, facility?: string): void {
  // 0r-5：有小地圖的設施裡的人在店裡（街上的 F 不站人），要進到那一間才看得到；沒有小地圖的照舊站在街區入口
  const inside = facility !== undefined && facilityRoomDef(g.k, block, facility) !== null
  g.commit(inside ? arrive(g.k, g.state, block, facility) : arrive(g.k, g.state, block))
  clear(g)
}

/** 時間往後推到某個時段（每次 30 分鐘；最多推兩天）。 */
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

const built = (g: Game, district: string): boolean => readNpcs(g.state).rosters[district]?.built === true

describe('不變式 2721：正式包的固定 NPC 不等住處那一區的名單', () => {
  it('蜂巢出身開局，不走進住處那一區，直接到上班的街區：霜（住地下層，上午在冠冕區服務層 F8）、雷（住四十二番街，中午在舊港碼頭 F3）、緋櫻朔（住櫻町，黃金時段在冠冕區中央廣場 F5）都看得到', () => {
    const g = start()
    // [id, 時段, 區, 街區, 設施, 住的區]：那個時段只有一列（NPCS 14.2）
    const checks: Array<[string, string, string, string, string, string]> = [
      ['npc_frost', 'morning', 'crown', 'b_crown_service', 'F8', 'under'],
      ['npc_ray', 'noon', 'oldport', 'b_oldport_pier', 'F3', 'kabuki42'],
      ['npc_saku', 'prime', 'crown', 'b_crown_plaza', 'F5', 'sakuramachi'],
    ]
    for (const [id] of checks) expect(npcOf(g.k, g.state, id), `正式包要有 ${id}`).toBeDefined()
    const wrong: string[] = []
    for (const [id, seg, district, block, facility, home] of checks) {
      expect(npcOf(g.k, g.state, id)!.home.district, `${id} 住的區`).toBe(home)
      goTo(g, seg)
      placeAt(g, block, facility)
      expect(built(g, district), `${district} 走進去了，名單要建好`).toBe(true)
      expect(built(g, home), `${id} 住的 ${home} 沒走進去，名單不該建`).toBe(false)
      const at = whereNow(g.k, g.state, id)
      if (!at || at.district !== district || at.block !== block || at.facility !== facility) wrong.push(`${id} ${seg}：預期 ${block} ${facility}，實際 ${JSON.stringify(at)}`)
      if (!npcsHere(g.k, g.state).some((n) => n.id === id)) wrong.push(`${id} ${seg}：站在 ${block}，npcsHere 沒有他（住的 ${home} 名單沒建）`)
    }
    expect(wrong).toEqual([])
    for (const [, , , , , home] of checks) expect(built(g, home), `${home} 整趟都沒走進去`).toBe(false)
  })
})

describe('不變式 2722：正式包的固定 NPC 不佔名額', () => {
  it('冠冕區、玻璃岸第一次走進去：名單裡生成的街坊、行者人數等於 npc_gen 的 citizens、runners；住那一區的固定 NPC 也在名單上、排在前面', () => {
    const g = start()
    const wrong: string[] = []
    for (const [district, block] of [['crown', 'b_crown_plaza'], ['glass_shore', 'b_glass_shore_club_street']] as const) {
      const entry = (FORMAL.content.npc_gen ?? []).find((e) => e.district === district) as { citizens: number; runners: number } | undefined
      expect(entry, `${district} 要有 npc_gen`).toBeDefined()
      expect(built(g, district)).toBe(false)
      placeAt(g, block)
      expect(built(g, district)).toBe(true)
      const ids = readNpcs(g.state).rosters[district]!.ids
      const recs = ids.map((id) => npcOf(g.k, g.state, id)!)
      const gen = (kind: string) => recs.filter((n) => n.source === 'gen' && n.kind === kind).length
      const fixed = recs.filter((n) => n.source === 'fixed')
      console.log(district, '固定', fixed.length, '生成街坊', gen('citizen'), '／', entry!.citizens, '生成行者', gen('runner'), '／', entry!.runners)
      if (gen('citizen') !== entry!.citizens) wrong.push(`${district}：生成的街坊 ${gen('citizen')}，名額 ${entry!.citizens}`)
      if (gen('runner') !== entry!.runners) wrong.push(`${district}：生成的行者 ${gen('runner')}，名額 ${entry!.runners}`)
      expect(fixed.length, `${district} 住的固定 NPC 要在名單上`).toBeGreaterThan(0)
      expect(recs.slice(0, fixed.length).every((n) => n.source === 'fixed'), `${district} 固定的排在前面`).toBe(true)
    }
    expect(wrong).toEqual([])
  })
})
