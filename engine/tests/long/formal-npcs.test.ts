// 正式世界的人（IMP-58；待修清單 0m）：用正式包（engine/packs/base/pack.json）開局，走進各區之後
//  1. 主要街區（每區一塊）白天的 npcsHere 至少有人（固定 NPC 的出沒表＋生成的人）；
//  2. 固定 NPC 抽查：在他寫的時段、地點出現（NPCS 第 14 節的 14.2），別的時段、別的地方不在；
//  3. 每區都生成了人（npc_gen），而且他們有出沒表。
// 放長冒煙（tests/long，不進主套件）；跑法：npx vitest run --config vitest.long.config.ts formal-npcs。建角照 formal-board。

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
import { introOf, skipIntro } from '../../src/features/quest'
import { sceneAct, sceneRawOf } from '../../src/features/scene'
import { arrive } from '../../src/features/world/arrive'

vi.setConfig({ testTimeout: 280_000 })

const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

/** 每區一塊主要街區（DISTRICTS 各區的主要地標所在） */
const MAIN: Array<[district: string, block: string]> = [
  ['hive', 'b_hive_atrium'], ['kabuki42', 'b_kabuki42_mid_north'], ['sakuramachi', 'b_sakuramachi_senbon'], ['crown', 'b_crown_plaza'],
  ['oldport', 'b_oldport_pier'], ['glass_shore', 'b_glass_shore_club_street'], ['rustbelt', 'b_rustbelt_rose_station'], ['under', 'b_under_platform_market'],
]
const DAY = ['dawn', 'morning', 'noon', 'afternoon'] as const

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

/** 把眼前的事走完：事件選第一個選得了的；選項接到成人場景時按「停下」（場景進行中引擎不放行別的行動，含測試的推時間；和 testkit 的 untilIdle 一樣）。 */
function clear(g: Game): void {
  for (let n = 0; n < 20; n++) {
    if (sceneRawOf(g.state)) { g.commit(sceneAct(g.k, g.state, { kind: 'stop' })); continue }
    const o = eventView(g.k, g.state)?.options.find((x) => !x.locked)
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
  // 0eh：走進阿蓮的店（b_hive_atrium F1）會開「帳」的開頭那一幕（ext.quest.intro、活動 quest 進行中），
  // 沒回答時 checkBlock 不放行別的行動（含測試的推時間）；這個測試只看出沒表，答「現在不管」（skipIntro），不放寬引擎的擋法
  for (let n = 0; n < 5 && introOf(g.k, g.state); n++) g.commit(skipIntro(g.k, g.state))
}

/** 時間往後推，推到某個時段的開頭附近（每次 30 分鐘；最多推兩天）。 */
function goTo(g: Game, segment: string): void {
  for (let i = 0; i < 96 && segmentOf(g.state.time, g.k.timeRules) !== segment; i++) {
    g.commit(systemDraft('test.time', [{ op: 'time', minutes: 30 }], '（測試）時間往後') as never)
    clear(g)
  }
  expect(segmentOf(g.state.time, g.k.timeRules)).toBe(segment)
}

const idsHere = (g: Game): string[] => npcsHere(g.k, g.state).map((n) => n.id)

/** 這個時段在這塊街區的人（街上加上各間店裡的；0r-5：有小地圖的店裡的人不在街上）：照名單問每個人現在在哪裡 */
const idsInBlock = (g: Game, block: string): string[] => {
  const ids = new Set(idsHere(g))
  for (const r of Object.values(readNpcs(g.state).rosters)) for (const id of r.ids) if (whereNow(g.k, g.state, id)?.block === block) ids.add(id)
  return [...ids]
}

function start(): Game {
  const g = newFormal()
  const draft = draftFor(g, 'hive')
  expect(creationBlocks(g.k, g.state, draft)).toEqual([])
  g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
  clear(g)
  return g
}

describe('正式世界的人：出沒表與生成', () => {
  it('每一區走進去、白天（清晨～下午）主要街區都有人，生成的人也建好了', () => {
    const g = start()
    const empty: string[] = []
    for (const [district, block] of MAIN) {
      placeAt(g, district, block)
      const roster = readNpcs(g.state).rosters[district]
      expect(roster?.built, `${district} 的名單沒建`).toBe(true)
      const gen = (roster?.ids ?? []).map((id) => npcOf(g.k, g.state, id)).filter((n) => n?.source === 'gen')
      expect(gen.length, `${district} 沒有生成的人`).toBeGreaterThan(0)
      for (const n of gen) expect(n!.haunts.length, `${n!.id} 沒有出沒表`).toBeGreaterThan(0)
    }
    for (const seg of DAY) {
      goTo(g, seg)
      for (const [district, block] of MAIN) {
        placeAt(g, district, block)
        const who = idsInBlock(g, block)
        console.log(seg, block, who.length)
        if (who.length === 0) empty.push(`${seg} ${block}`)
      }
    }
    expect(empty, '白天沒有人的主要街區').toEqual([])
  })

  it('固定 NPC 抽查：在他寫的時段、地點出現（NPCS 14.2）', () => {
    const g = start()
    // 先走過幾區：固定 NPC 不等住處那一區的名單（FIX-npc-home，ADR 0078），這裡走過是為了讓那幾區的名單照舊建好
    for (const [district, block] of MAIN) placeAt(g, district, block)
    // [id, 時段, 區, 街區, 設施?]：每位在那個時段只有一列（沒有權重分流）
    const checks: Array<[string, string, string, string, string?]> = [
      ['npc_lian', 'noon', 'hive', 'b_hive_atrium', 'F1'],
      ['npc_lian', 'afternoon', 'hive', 'b_hive_tower4'],
      ['npc_fengfeng', 'noon', 'hive', 'b_hive_tower4', 'F4'],
      ['npc_fengfeng', 'prime', 'hive', 'b_hive_atrium', 'F6'],
      ['npc_sanmao', 'prime', 'hive', 'b_hive_rooftop', 'F6'],
      ['npc_lulu', 'morning', 'hive', 'b_hive_east', 'F6'],
      ['npc_kuga', 'noon', 'crown', 'b_crown_garden', 'F1'],
      ['npc_kuga', 'late', 'sakuramachi', 'b_sakuramachi_dorms', 'F1'],
      ['npc_chihaya', 'prime', 'sakuramachi', 'b_sakuramachi_theater', 'F4'],
      ['npc_pudding', 'noon', 'sakuramachi', 'b_sakuramachi_senbon', 'F2'],
      ['npc_lubo', 'morning', 'oldport', 'b_oldport_pier', 'F1'],
      ['npc_vivian_cole', 'afternoon', 'glass_shore', 'b_glass_shore_villas', 'F1'],
      ['npc_mara', 'prime', 'rustbelt', 'b_rustbelt_rose_station', 'F1'],   // 0r-6（D17）：黃金時段從宿營地 F5 改到卡車 F1
      ['npc_eliza_varga', 'afternoon', 'under', 'b_under_bookstreet', 'F6'],
      ['npc_monroe', 'late', 'kabuki42', 'b_kabuki42_mid_north', 'F1'],
    ]
    const wrong: string[] = []
    for (const [id, seg, district, block, facility] of checks) {
      goTo(g, seg)
      const at = whereNow(g.k, g.state, id)
      if (!at || at.district !== district || at.block !== block || at.facility !== facility) wrong.push(`${id} ${seg}：預期 ${block} ${facility ?? '街上'}，實際 ${JSON.stringify(at)}`)
      // 站在那個街區時，附近的人（npcsHere）有他
      placeAt(g, district, block, facility)
      if (!idsHere(g).includes(id)) wrong.push(`${id} ${seg}：站在 ${block}，npcsHere 沒有他`)
    }
    expect(wrong).toEqual([])
  })

  it('不在他寫的時段、地點就不出現（小麥以外的對照：阿蓮深夜不在碼頭；網內的蕾諾拉與澪只有黃金時段與深夜接得到，白天哪裡都不在街上）', () => {
    const g = start()
    for (const [district, block] of MAIN) placeAt(g, district, block)
    for (const seg of ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late']) {
      goTo(g, seg)
      // v0.1.7 F16：蕾諾拉黃金時段、深夜在機房大廳門口接客人（NPCS 14.2），其餘時段只在網內
      if (seg === 'prime' || seg === 'late') expect(whereNow(g.k, g.state, 'npc_lenora'), `蕾諾拉 ${seg}`).toMatchObject({ block: 'b_crown_service', facility: 'F8' })
      else expect(whereNow(g.k, g.state, 'npc_lenora'), `蕾諾拉 ${seg}`).toBeNull()
      // v0.1.7 F9：澪晚上出現在大街的巨型螢幕上，白天仍只在內海
      if (seg === 'prime' || seg === 'late') expect(whereNow(g.k, g.state, 'npc_mio')?.block, `澪 ${seg}`).toBe('b_sakuramachi_theater')
      else expect(whereNow(g.k, g.state, 'npc_mio'), `澪 ${seg}`).toBeNull()
    }
    goTo(g, 'late')
    const lian = whereNow(g.k, g.state, 'npc_lian')
    expect(lian?.block).toBe('b_hive_atrium')
    expect(lian?.block).not.toBe('b_oldport_pier')
  })
})
