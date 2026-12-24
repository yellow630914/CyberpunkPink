// 0e0：照出身的建議配置建角，有甲板的出身開局時構裝已經裝在槽裡；七個出身各自走到第一週 ④a 開戰，至少有一個攻擊可用。
// dev/work/0e0-suggested-kit-deck-slots.md；CHARACTER 2.2、5.4 節（建議的組合）；CYBERSPACE 2.3 節（任務開的內海戰鬥、被帶潛）、4.2 節；dev/adr/0077（開局穿著，同一個做法）。
// 不變式 2940（另 2941 構裝名字不包兩層括號）：建角那一份報告給主角的構裝與快駭程式，主角有甲板時，出身建議組合（origin.suggested.gear）裡的照建議的順序裝進槽（槽滿為止，和 installBlock 同一條規則），
// 玩家自己加選的、沒有甲板的、其他報告都不動；一件構裝破損的句子不把名字包兩層括號（netcombat constructLabel）。
// 使用者 2026-12-10 裁決：①舊港補客服專線 ②開局只裝建議的 ③有甲板的出身建議組合各帶兩把武器構裝、第一週 ④a 的中間人帶潛借兩把武器構裝 ④順修破損句子的括號。
//
// 用正式包（engine/packs/base/pack.json；環境變數 CPP_0E0_PACK 可以換成建到 scratchpad 的包）。舊港的建議組合原本沒有任何構裝（有甲板卻沒有武器構裝），
// 0e0 在 CHARACTER 2.2 節補了一件，另外四個有甲板的出身各多一把、④a 的借位改兩把武器；總指揮重建正式包之前，靠資料才成立的幾條照 skipIf 跳過（重建之後就跑）。
// 繞過（和 0dn 的測試一樣）：把任務線寫成進行中、直接開任務點（org_week1 ④ → ④a）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Change, ContentEntry } from '../../src'
import { Game, countItem, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits, suggestedKit } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { deckExtOf, deckOf } from '../../src/features/deck'
import { constructLabel } from '../../src/features/netcombat/model'
import { QUEST_ACTIVITY, actNode, leaveNode, windowView } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { leaveHome } from '../helpers/leaveHome'

type Rec = Record<string, unknown>

const PACK_PATH = process.env.CPP_0E0_PACK || fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const pack = JSON.parse(readFileSync(PACK_PATH, 'utf-8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

const newFormal = (content: Record<string, Rec[]> = pack.content): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content }] as never, strict: true, ai: { ai: 0 } } as never)

/** 建角草稿：屬性照上限平分、不買技能與特質，裝備與橋照出身的建議組合（引擎的 suggestedKit，和建角畫面按「用建議的」同一條路）。extra 接在建議的裝備後面（模擬玩家自己再選）。 */
function draftFor(g: Game, origin: string, extra: Array<{ id: string; qty?: number }> = []): CreationDraft {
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
  const o = g.k.content.get<ContentEntry & { favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  const base = { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
  const kit = suggestedKit(g.k, g.state, base)
  return { ...base, gear: [...kit.gear, ...extra], ...(kit.bridge ? { bridge: kit.bridge } : {}) } as CreationDraft
}

function start(origin: string, extra: Array<{ id: string; qty?: number }> = [], seed = 20261710, content?: Record<string, Rec[]>): Game {
  const g = newFormal(content)
  const draft = draftFor(g, origin, extra)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draft) })
  return g
}

const sys = (g: Game, changes: Change[]) => g.commit({ kind: 'system', action: 'test.verify_quest', location: { ...g.state.location }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（繞過）任務線寫成進行中。' } } as never)

/** 繞過：把一條線寫成進行中，指定的任務點直接開。 */
function forceNode(g: Game, quest: string, node: string): string | null {
  const store = readStore(g.state)
  if (!store.active[quest]) {
    store.active[quest] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
    sys(g, [storeChange(store)])
  }
  try { g.launch(QUEST_ACTIVITY, { quest, node }); return null } catch (e) { return (e as Error).message }
}

/** 第一週 ④「下去打」→ ④a 開戰，等到輪到玩家。回傳戰鬥是不是開起來了。 */
function toFirstFight(g: Game): boolean {
  leaveHome(g)
  expect(forceNode(g, 'org_week1', '4')).toBeNull()
  g.commit(actNode(g.k, g.state, '下去打'))
  if (windowView(g.k, g.state)?.can_leave) g.commit(leaveNode(g.k, g.state))
  expect(forceNode(g, 'org_week1', '4a')).toBeNull()
  g.commit(actNode(g.k, g.state))
  for (let i = 0; i < 30 && g.battle && g.battleOptions()?.waiting === 'ai'; i++) g.battleNext()
  return !!g.battle && g.battle.mode === 'net'
}

interface Opt { id: string; group?: string; ok: boolean; blocks?: string[]; targets?: Array<{ blocks: string[]; target: Rec }> }
/** 第一個回合開頭能用的攻擊（ok 而且至少有一個沒有被擋的目標）。 */
const usableAttacks = (g: Game): string[] =>
  ((g.battleOptions()?.actions ?? []) as unknown as Opt[]).filter((a) => a.group === 'attack' && a.ok && (a.targets ?? []).some((t) => t.blocks.length === 0)).map((a) => a.id)

const pcUnit = (g: Game): { ext: { deck?: { constructs?: Array<{ id: string; class: string }> } } } =>
  Object.values(g.battle!.units as Record<string, { actor?: string }>).find((u) => u.actor === g.state.pc) as never

// 七個出身：有沒有自己的甲板；有甲板的，建議的構裝開局應該裝在槽裡的照資料算（建議組合裡的構裝，照建議的順序，3 槽為止）
const ORIGINS: Array<{ id: string; deck: boolean }> = [
  { id: 'hive', deck: true }, { id: 'corp', deck: false }, { id: 'nomad', deck: false }, { id: 'pleasure', deck: false },
  { id: 'oldport', deck: true }, { id: 'sakura', deck: true }, { id: 'under', deck: true },
]
const originRow = (id: string): Rec | undefined => pack.content.origin?.find((o) => o.id === id)
const suggestedGear = (id: string): string[] => (((originRow(id)?.suggested as Rec | undefined)?.gear ?? []) as Array<{ id: string }>).map((x) => x.id)
const constructRow = (id: string): { class?: string } | undefined => pack.content.construct?.find((c) => c.id === id) as { class?: string } | undefined
const isWeapon = (id: string): boolean => constructRow(id)?.class === 'weapon'
const suggestedConstructs = (id: string): string[] => suggestedGear(id).filter((x) => constructRow(x) !== undefined)
const SLOTS = 3 // 入門甲板的槽數
const expectedSlots = (id: string): string[] => suggestedConstructs(id).slice(0, SLOTS)

// 資料有沒有重建（總指揮重建正式包之前，靠資料才成立的條目跳過）
const DECK_ORIGINS = ORIGINS.filter((o) => o.deck).map((o) => o.id)
const suggestedRebuilt = DECK_ORIGINS.every((id) => suggestedGear(id).filter(isWeapon).length >= 2)
const week4a = ((pack.content.quest ?? []).find((q) => q.id === 'org_week1')?.nodes as Rec[] | undefined)?.find((n) => n.id === '4a')
const escortConstructs = (((week4a?.netfight as Rec | undefined)?.escort as Rec | undefined)?.constructs ?? []) as string[]
const escortRebuilt = escortConstructs.filter(isWeapon).length >= 2

describe('0e0：七個出身照建議配置走到第一週 ④a 開戰，至少有一個攻擊可用', () => {
  for (const o of ORIGINS) {
    // 舊港的建議組合原本沒有構裝，補在 CHARACTER 2.2 節；正式包重建之前跳過
    it.skipIf(o.id === 'oldport' && suggestedConstructs('oldport').length === 0)(`${o.id}（${o.deck ? '有自己的甲板' : '沒有甲板，中間人帶潛'}）`, () => {
      const g = start(o.id)
      const info = deckOf(g.k, g.state, 'pc')
      expect(info.has).toBe(o.deck)
      if (o.deck) {
        // 建議的構裝開局就裝在槽裡（背包裡也還有那一件）
        const want = expectedSlots(o.id)
        expect(want.length).toBeGreaterThan(0) // 資料守門：有甲板的出身建議組合要有構裝
        expect(deckExtOf(g.state, 'pc').slots).toEqual(want)
        expect(info.equipped.map((p) => p.id)).toEqual(want)
        for (const id of want) expect(countItem(g.state.inventory, id)).toBeGreaterThanOrEqual(1)
      } else {
        expect(deckExtOf(g.state, 'pc').slots).toEqual([])
      }
      expect(toFirstFight(g)).toBe(true)
      // 戰鬥裡手上有構裝（有甲板的是自己槽裡的；沒有甲板的是中間人借的），而且第一回合就有攻擊可用
      const constructs = (pcUnit(g).ext.deck?.constructs ?? []).map((c) => c.id)
      expect(constructs.length).toBeGreaterThan(0)
      if (o.deck) expect(constructs).toEqual(expectedSlots(o.id))
      expect(usableAttacks(g).length).toBeGreaterThan(0)
    })
  }

  it.skipIf(!suggestedRebuilt)('有甲板的出身（蜂巢、舊港、櫻町、地下層）建議組合各有兩把武器構裝，而且都在 12 點內不被裁（資料；重建正式包之後才跑）', () => {
    const g = newFormal()
    for (const id of DECK_ORIGINS) {
      expect(suggestedGear(id).filter(isWeapon).length, `${id} 的建議組合武器構裝不到兩把`).toBeGreaterThanOrEqual(2)
      const kit = suggestedKit(g.k, g.state, { name: 'x', gender: 'female', age: 24, origin: id } as never)
      expect(kit.trimmed, `${id} 的建議組合有東西被點數裁掉`).toEqual([])
    }
  })

  it.skipIf(!escortRebuilt)('第一週 ④a 中間人帶潛借的構裝有兩把武器（資料；重建正式包之後才跑）', () => {
    expect(escortConstructs.filter(isWeapon).length).toBeGreaterThanOrEqual(2)
    expect(escortConstructs.length).toBeLessThanOrEqual(2) // 借的槽 carry_slots 預設 2
  })

  it.skipIf(!escortRebuilt)('沒有甲板的出身帶潛上場：手上有兩把武器構裝，第一回合可以換武器', () => {
    for (const id of ['corp', 'nomad', 'pleasure']) {
      const g = start(id)
      expect(toFirstFight(g)).toBe(true)
      expect((pcUnit(g).ext.deck?.constructs ?? []).filter((c) => c.class === 'weapon').length).toBe(2)
      const swap = ((g.battleOptions()?.actions ?? []) as unknown as Opt[]).find((a) => a.id === 'net_swap')
      expect(swap?.ok, `${id}：net_swap ${JSON.stringify(swap?.blocks)}`).toBe(true)
    }
  })
})

describe('0e0：一把武器構裝破損之後，有第二把就能換著打', () => {
  it.skipIf(!suggestedRebuilt)('蜂巢：手上的武器破損，net_attack 灰、net_swap 可以用、換了之後又有攻擊可用', () => {
    const g = start('hive')
    expect(toFirstFight(g)).toBe(true)
    const u = pcUnit(g) as unknown as { ext: { net?: { broken?: string[] } }; weapons: Array<{ id: string }>; wield: number }
    const wielded = u.weapons[u.wield]!.id
    u.ext.net = { ...(u.ext.net ?? {}), broken: [wielded] }
    expect(usableAttacks(g)).toEqual([])
    const opts = (g.battleOptions()?.actions ?? []) as unknown as Opt[]
    expect(opts.find((a) => a.id === 'net_swap')?.ok).toBe(true)
    const r = g.battleAct({ action: 'net_swap', pick: { weapon: u.weapons.findIndex((w) => w.id !== wielded) } } as never)
    expect(r.status).toBe('applied')
    expect(usableAttacks(g).length).toBeGreaterThan(0)
  })

  it('破損的句子不把名字包兩層括號（資料裡的名字已經帶「構裝「…」」）', () => {
    const g = start('hive')
    expect(toFirstFight(g)).toBe(true)
    const u = pcUnit(g) as unknown as { ext: { net?: { broken?: string[] } }; weapons: Array<{ id: string; name: string }>; wield: number }
    const w = u.weapons[u.wield]!
    u.ext.net = { ...(u.ext.net ?? {}), broken: [w.id] }
    const attack = ((g.battleOptions()?.actions ?? []) as unknown as Opt[]).find((a) => a.id === 'net_attack')
    const line = (attack?.blocks ?? []).find((b) => b.includes('破損'))
    // 0ho③：身上還有沒破損的別把武器構裝，同一句帶「可以換構裝」
    expect(line).toBe(`${w.name}破損了，戰鬥結束前用不了；身上還有別的武器構裝，可以用「換構裝」換一把。`)
    expect(line).not.toMatch(/「[^」]*「/)
  })

  it('constructLabel：有框的名字照原樣，沒框的才包', () => {
    expect(constructLabel('構裝「入門手槍」')).toBe('構裝「入門手槍」')
    expect(constructLabel('程式「破城槌」')).toBe('程式「破城槌」')
    expect(constructLabel('構裝體「守門人」')).toBe('構裝體「守門人」')
    expect(constructLabel('cs_wb_self')).toBe('構裝「cs_wb_self」')
    expect(constructLabel('光刃')).toBe('構裝「光刃」')
  })
})

describe('0e0：開局的構裝裝進槽的規則（建角那一份報告送出之前）', () => {
  const ST = 'cs_starter_pistol_1'
  const NC = 'cs_net_cable_1'
  const HS = 'cs_heat_shroud_1'

  it('只裝建議的：玩家自己加選的構裝（建議組合裡沒有的）放背包，不裝', () => {
    const g = start('hive', [{ id: NC }, { id: HS }, { id: 'cs_light_blade_1' }])
    expect(deckExtOf(g.state, 'pc').slots).toEqual(expectedSlots('hive'))
    for (const id of [NC, HS, 'cs_light_blade_1']) {
      expect(deckExtOf(g.state, 'pc').slots).not.toContain(id)
      expect(countItem(g.state.inventory, id)).toBe(1)
    }
  })

  it('建議的順序、槽滿為止：建議組合構裝比槽多時，前面的裝上、後面的留在背包', () => {
    const content = JSON.parse(JSON.stringify(pack.content)) as Record<string, Rec[]>
    const hive = content.origin!.find((o) => o.id === 'hive') as { suggested: { gear: Array<{ id: string }> } }
    hive.suggested.gear = [{ id: 'cs_support_hotline_1' }, { id: NC }, { id: HS }, { id: ST }, ...hive.suggested.gear.filter((x) => !x.id.startsWith('cs_'))]
    const g = start('hive', [], 20261710, content)
    expect(deckExtOf(g.state, 'pc').slots).toEqual(['cs_support_hotline_1', NC, HS])
    expect(countItem(g.state.inventory, ST)).toBe(1)
    expect(deckOf(g.k, g.state, 'pc').free).toBe(0)
  })

  it('玩家把建議的構裝拿掉：沒有的不裝（背包裡也沒有）', () => {
    const g = newFormal()
    const d = draftFor(g, 'hive')
    d.gear = (d.gear as Array<{ id: string }>).filter((x) => x.id !== 'cs_support_hotline_1')
    g.newGame({ seed: 5, setup: (state, k) => buildCreationReport(k, state, d) })
    expect(deckExtOf(g.state, 'pc').slots).not.toContain('cs_support_hotline_1')
    expect(countItem(g.state.inventory, 'cs_support_hotline_1')).toBe(0)
  })

  it('沒有甲板的出身自己選了構裝：留在背包，不寫槽', () => {
    const g = start('corp', [{ id: ST }])
    expect(deckOf(g.k, g.state, 'pc').has).toBe(false)
    expect(deckExtOf(g.state, 'pc').slots).toEqual([])
    // 主角選的一件，加上開場夥伴（潘妮）自己帶來的（npc.kit；fix-r52 E4）
    const theirs = g.state.reports.flatMap((r) => (r.action === 'roster.join' ? r.changes : [])).filter((c) => c.op === 'item' && c.id === ST).length
    expect(countItem(g.state.inventory, ST)).toBe(1 + theirs)
  })

  it('預設化身還在（只多寫槽，不蓋掉 ext.deck 的其他欄位）', () => {
    const g = start('hive')
    expect(deckExtOf(g.state, 'pc').skin).toBe('skin_default_avatar')
    expect(deckExtOf(g.state, 'pc').slots).toEqual(expectedSlots('hive'))
  })

  it('不是建角的報告不動：之後背包多了構裝，槽照舊', () => {
    const g = start('hive')
    const before = [...deckExtOf(g.state, 'pc').slots]
    g.commit({ kind: 'system', action: 'test.give', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'item', id: 'cs_light_blade_1', qty: 1 }], outcome: { result: 'ok', summary: '給一件構裝。' } } as never)
    expect(deckExtOf(g.state, 'pc').slots).toEqual(before)
    expect(countItem(g.state.inventory, 'cs_light_blade_1')).toBe(1)
  })

  it('同樣的種子與草稿，開局狀態一樣（不引進亂數）', () => {
    const a = start('under', [], 42)
    const b = start('under', [], 42)
    expect(JSON.stringify(a.state.actors.pc)).toBe(JSON.stringify(b.state.actors.pc))
  })
})
