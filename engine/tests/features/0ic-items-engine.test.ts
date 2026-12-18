// 0ic（dev/work/0ic-items-engine.md）：道具盤點・改引擎。
//   背包裡的工具給檢定加值（隊上每個人、同一類只算最高的一件）、夜視鏡的 night_vision、攝影臂戴著的 arm_rec、跟拍蜂的 drone_rec、
//   七個環境狀態（免疫標籤指得到）、飾品通用格算風格、一瓶幾次（uses）、成人道具的 adds_parts／part_sense／state、
//   熱驅動的效果加減、感載上限用耐受的效力。
// 內容用正式包 engine/packs/base/pack.json（疊在規則包上）；數字走引擎真正的 checkParts、wornPassives、styleOf、consumeChanges。
// 新不變式 3139～3141：背包裡寫了 effects 的工具給隊上每個人；同一個 best 只算最高一件；攝影臂戴上才有 arm_rec；一瓶幾次用滿才消耗。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, ItemEntry, ReportDraft } from '../../src'
import { RULES_PACK } from '../../data'
import { characterFeature } from '../../src/features/character'
import { equip, equipBlock, gearFeature, gearOf, styleOf } from '../../src/features/gear'
import { pickBest } from '../../src/core/rules/passive'
import { wornPassives } from '../../src/features/gear/passive'
import { lewdFeature } from '../../src/features/lewd'
import { readSceneDef, sceneAct, sceneDefOf, sceneFeature, sceneRawOf } from '../../src/features/scene'
import { consumeChanges } from '../../src/features/scene/end'
import type { Dice } from '../../src/features/scene'
import { TEST_COMBAT, METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ITEMS = FORMAL.content.item as unknown as Array<ItemEntry & Rec>
const byId = (id: string) => ITEMS.find((i) => i.id === id)!
const TOOLS = ITEMS.filter((i) => i.category === 'tool')

/** 正式包的戰鬥動作（飾品與工具的 battle_use，0km-W12／W14）要查得到效果；這裡只要名字，不執行。 */
const STUB_OPS: Feature = { id: 'stub_ops', install(k) { for (const op of ['status', 'load', 'damage']) k.battle.effect(op, 'stub_ops', () => {}) } }

function rig(inventory: Rec[]) {
  const { game } = makeGame({
    features: [characterFeature, gearFeature, TEST_COMBAT, STUB_OPS],
    content: [{ id: 'rules', content: Object.fromEntries(['skill', 'style_tag', 'gear_rule'].map((k) => [k, (RULES_PACK.content as Rec)[k] ?? []])) } as never, { id: 'formal', content: { item: FORMAL.content.item } } as never],
    pc: { attrs: { body: 12 } },
    patch: { inventory, time: { day: 3, hour: 10, minute: 0 } } as never,
  })
  return game
}
const parts = (g: ReturnType<typeof rig>, tags: string[]) => g.k.passives.checkParts(g.state, 'pc', { tags }).filter((p) => p.source === 'gear')

describe('0ic：背包裡的工具給檢定加值', () => {
  it('正式包的工具：醫療包、破解器、鑑定儀、義體工具組 III、夜視鏡寫了 effects（0km-W14 另加了開鎖、工作台、攀爬等十四件，細節在 0km-W14-data），其餘沒有（缺口記在匯入器的 unresolved）', () => {
    const withEffects = TOOLS.filter((t) => t.effects).map((t) => t.id).sort()
    const W14 = ['tool_backstage_chest', 'tool_board', 'tool_cyber_toolkit_2', 'tool_grapple_gun', 'tool_lockpick_set_1', 'tool_lockpick_set_2', 'tool_mech_toolkit_1', 'tool_mech_toolkit_2', 'tool_mech_toolkit_3', 'tool_portable_workbench', 'tool_remote_console_2', 'tool_remote_console_3', 'tool_shield_bag', 'tool_voice_bowtie']
    expect(withEffects).toEqual([...W14, 'tool_appraiser_2', 'tool_appraiser_3', 'tool_cracker_2', 'tool_cracker_3', 'tool_cyber_toolkit_3', 'tool_medkit_1', 'tool_medkit_2', 'tool_medkit_3', 'tool_night_goggles'].sort())
    for (const g of [1, 2, 3]) expect(byId(`tool_medkit_${g}`).effects).toEqual([{ check: { tags: ['first_aid'] }, amount: g, best: 'tool:medkit', label: '醫療包' }])
    expect(byId('tool_cracker_3').effects).toEqual([{ check: { tags: ['crack'] }, amount: 3, best: 'tool:cracker', label: '破解器' }])
    expect(byId('tool_appraiser_2').effects).toEqual([{ check: { tags: ['inspect'] }, amount: 2, best: 'tool:appraiser', label: '鑑定儀' }])
    expect(byId('tool_cyber_toolkit_3').effects).toEqual([{ stat: 'cyber_strip_anywhere', amount: 1, best: 'tool:cyber_strip', label: '義體工具組' }, { check: { skills: ['cyberware'] }, amount: 1, best: 'tool:cyber_toolkit', label: '義體工具組' }])   // 0km-W14 多的第一筆：不用工作台拆義體
    expect(byId('tool_night_goggles').effects).toEqual([{ unit_tag: 'night_vision', label: '夜視鏡' }])
  })

  it('放在背包裡才算：沒有時是 0，放進去急救的檢定多醫療包的等級', () => {
    const g = rig([])
    expect(parts(g, ['first_aid'])).toEqual([])
    g.state.inventory.push({ id: 'tool_medkit_2', qty: 1 })
    expect(parts(g, ['first_aid']).map((p) => p.value)).toEqual([2])
    expect(parts(g, ['crack'])).toEqual([]) // 別的檢定不吃
  })

  it('同一類只算最高的一件：醫療包 I、III 一起放，急救只加 +3；不同類（破解器）各算各的', () => {
    const g = rig([{ id: 'tool_medkit_1', qty: 1 }, { id: 'tool_medkit_3', qty: 1 }, { id: 'tool_cracker_2', qty: 1 }])
    expect(parts(g, ['first_aid']).map((p) => p.value)).toEqual([3])
    expect(parts(g, ['crack']).map((p) => p.value)).toEqual([2])
  })

  it('數量是 0 的不算；夜視鏡給單位標籤 night_vision', () => {
    const g = rig([{ id: 'tool_night_goggles', qty: 1 }])
    g.state.inventory.push({ id: 'tool_medkit_3', qty: 1 })
    g.state.inventory.find((x) => x.id === 'tool_medkit_3')!.qty = 0
    expect(parts(g, ['first_aid'])).toEqual([])
    expect(wornPassives(g.k, g.state, 'pc')).toContainEqual(expect.objectContaining({ unit_tag: 'night_vision' }))
  })

  it('不在隊上的人吃不到（背包是隊伍的）', () => {
    const g = rig([{ id: 'tool_medkit_3', qty: 1 }])
    expect(wornPassives(g.k, g.state, 'nobody')).toEqual([])
    g.state.party = []
    expect(wornPassives(g.k, g.state, 'pc')).toEqual([])
  })
})

describe('0ic：攝影臂與跟拍蜂', () => {
  it('攝影臂是工具，戴在通用格就給 arm_rec（等級照物品，最高 3）；放在背包裡不給', () => {
    const g = rig([{ id: 'tool_camera_arm_2', qty: 1 }])
    expect(wornPassives(g.k, g.state, 'pc').filter((e) => 'stat' in e && e.stat === 'arm_rec')).toEqual([])
    expect(equipBlock(g.k, g.state, 'pc', 'tool_camera_arm_2')).toBeNull()
    const step: ReportDraft = { kind: 'system', action: 'test.step', location: {}, party: [], timeline: [], changes: [] as Change[], outcome: { result: 'ok', summary: '測試' } }
    g.commit({ ...step, changes: equip(g.k, g.state, 'pc', 'tool_camera_arm_2').changes })
    expect(Object.values(gearOf(g.state, 'pc').acc)).toContain('tool_camera_arm_2')
    expect(wornPassives(g.k, g.state, 'pc')).toContainEqual({ label: '攝影臂 II', stat: 'arm_rec', amount: 2 })
  })

  it('跟拍蜂：背包裡有就給 drone_rec（等級照物品，幾台同一個 best 只算最高）；沒有時什麼都沒有', () => {
    const g = rig([])
    expect(wornPassives(g.k, g.state, 'pc').filter((e) => 'stat' in e && e.stat === 'drone_rec')).toEqual([])
    g.state.inventory.push({ id: 'tool_follow_bee_2', qty: 1 }, { id: 'tool_follow_bee_3', qty: 1 })
    const bees = wornPassives(g.k, g.state, 'pc').filter((e) => 'stat' in e && e.stat === 'drone_rec')
    expect(bees.map((e) => (e as Rec).amount).sort()).toEqual([2, 3])
    expect(new Set(bees.map((e) => e.best))).toEqual(new Set(['tool:drone_rec'])) // 同一組，核心的 pickBest 只留最高的一台
    expect(pickBest(bees as never)).toHaveLength(1)
  })
})

describe('0ic：七個環境狀態讓免疫標籤指得到', () => {
  it('poison、suffocation、poison_gas、dust、cold、heat、radiation 都在戰鬥狀態表裡（只是標記，沒有數字）', () => {
    const table = (RULES_PACK.content as Rec).battle_status as Rec[]
    for (const id of ['poison', 'suffocation', 'poison_gas', 'dust', 'cold', 'heat', 'radiation']) {
      const s = table.find((x) => x.id === id)
      expect(s, id).toBeTruthy()
      expect(s!.mods ?? {}, id).toEqual({})
      expect(s!.tags).toContain('environment')
    }
  })
})

describe('0ic：飾品的通用格也算風格', () => {
  it('通用格的飾品（風格 +1）進 styleOf；頸、腿照舊', () => {
    const g = rig([{ id: 'acc_idol_hairpin', qty: 1 }, { id: 'acc_spiked_collar', qty: 1 }])
    for (const id of ['acc_idol_hairpin', 'acc_spiked_collar']) {
      expect(equipBlock(g.k, g.state, 'pc', id), id).toBeNull()
      g.commit({ kind: 'system', action: 'test.step', location: {}, party: [], timeline: [], changes: equip(g.k, g.state, 'pc', id).changes, outcome: { result: 'ok', summary: '測試' } })
    }
    const tags = styleOf(g.k, g.state, 'pc').tags
    expect(tags).toContainEqual(['idol', 1])
    expect(tags).toContainEqual(['neon_punk', 1])
  })
})

// ---- 成人道具 ----
// 0kn-S1：道具的 needs 用到 wearing、cyber 兩種條件（別的功能登記；本檔的最小世界沒有載入它們），用空殼登記，只讓載入通過
const needsStub: Feature = {
  id: 'needs_stub',
  install(k) {
    for (const kind of ['wearing', 'cyber']) k.conditions.register({ kind, owner: 'needs_stub', validate: () => [], test: () => false })
  },
}
const roles = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const PACK: ContentPack = {
  id: 'ic_test',
  content: {
    position: [{
      id: 'pos_face', name: '面對面', people: 2, roles, mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null,
      links: [
        { from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] },
        { from: ['a', 'front'], to: ['b', 'front'] }, { from: ['a', 'hand_l'], to: ['b', 'back'] },
      ],
    }, ...['pos_bound', 'pos_kneel', 'pos_from_behind'].map((id) => ({ id, name: id, people: 2, roles, mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null, links: [{ from: ['a', 'front'], to: ['b', 'front'] }] }))],
    item: ITEMS.filter((i) => i.category === 'toy' || i.id.startsWith('it_key_')) as unknown as ContentPack['content'][string],
  },
}
const AFFINITY = testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })
function sceneGame() {
  const ann = makeActor({ id: 'npc_ann', name: '安', role: 'npc', ext: { bridge: { sensitivity: 100, tolerance: 30, craving: 30, docility: 30 } } })
  return makeGame({
    features: [characterFeature, lewdFeature, meterFeature(AFFINITY), needsStub, sceneFeature],
    content: [PACK, METER_CONTENT],
    pc: { ext: { bridge: { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }, scene: { skills: [], positions: [] } } },
    actors: [ann],
  }).game
}
const dice = (...values: number[]): Dice => {
  const q = [...values]
  return { int(min, max) { const v = q.shift(); if (v === undefined || v < min || v > max) throw new Error('骰面不對'); return v } }
}

describe('0ic：一瓶幾次（uses）', () => {
  it('正式包：一瓶三次、一捲五次寫 uses 與 consumable，一根用一場只有 consumable', () => {
    for (const [id, n] of [['it_toy_spray_latex', 3], ['it_toy_strawberry_mist', 3], ['it_toy_sweet_night_scent_spray', 3], ['it_toy_pheromone_perfume', 3], ['it_toy_tuberose_scent_spray', 3],
      ['it_toy_bondage_tape', 5], ['it_toy_sensitivity_ointment', 5], ['it_toy_massage_oil', 5], ['it_toy_chewing_gum', 5], ['it_toy_dual_lube', 5]] as const) {
      expect(byId(id).uses, id).toBe(n)
      expect(byId(id).consumable, id).toBe(true)
    }
    expect(byId('it_toy_candle').consumable).toBe(true)
    expect(byId('it_toy_candle').uses).toBeUndefined()
  })

  it('consumeChanges：沒到次數只記計數器；第 N 次才從背包拿掉並把計數歸零；一次的直接拿掉', () => {
    const g = sceneGame()
    const at = (consumed: string | null, done: number) => consumeChanges({ consumed, k: g.k, state: { counters: { 'use:it_toy_massage_oil': done } } } as never)
    expect(sceneDefOf(g.k, 'item', 'it_toy_massage_oil')!.uses).toBe(5)
    expect(at(null, 0)).toEqual([])
    expect(at('it_toy_massage_oil', 0)).toEqual([{ op: 'counter', key: 'use:it_toy_massage_oil', delta: 1 }])
    expect(at('it_toy_massage_oil', 3)).toEqual([{ op: 'counter', key: 'use:it_toy_massage_oil', delta: 1 }])
    expect(at('it_toy_massage_oil', 4)).toEqual([{ op: 'item', id: 'it_toy_massage_oil', qty: -1 }, { op: 'counter', key: 'use:it_toy_massage_oil', delta: -4 }])
    expect(at('it_toy_candle', 0)).toEqual([{ op: 'item', id: 'it_toy_candle', qty: -1 }])
  })

  it('場景裡用一次：物品還在背包，計數器記 1', () => {
    const g = sceneGame()
    g.state.inventory.push({ id: 'it_toy_massage_oil', qty: 1 })
    g.launch('scene', { with: ['npc_ann'], nature: 'mutual' }, { by: 'test' })
    g.commit(sceneAct(g.k, g.state, { kind: 'item', id: 'it_toy_massage_oil' }, { dice: dice(3) }))
    expect(g.state.inventory.find((s) => s.id === 'it_toy_massage_oil')?.qty).toBe(1)
    expect(g.state.counters['use:it_toy_massage_oil']).toBe(1)
  })

  it('readSceneDef 與 item 欄位：uses 要 2～9', () => {
    expect(sceneDefOf(sceneGame().k, 'item', 'it_toy_eye_mask')!.uses).toBe(1)
  })
})

describe('0ic：scene 的 state、adds_parts、part_sense', () => {
  it('readSceneDef 收 state（物件或陣列）、preinstall、remote、adds_parts、part_sense；格式不對的報問題', () => {
    const ok = readSceneDef({ ap: 1, state: { id: 'cocoon', blocks: ['hand_l'], load_mult: 0.1 }, preinstall: true, remote: true, adds_parts: ['tentacle'], part_sense: { front: 5 } }, true)
    expect('problems' in ok).toBe(false)
    const d = (ok as Rec).def ?? ok
    expect(d.state).toEqual([{ id: 'cocoon', blocks: ['hand_l'], load_mult: 0.1 }])
    expect(d.adds_parts).toEqual(['tentacle'])
    expect(d.part_sense).toEqual({ front: 5 })
    const bad = readSceneDef({ ap: 1, state: { id: 'x', load_mult: 2 }, part_sense: { front: 1.5 } }, true)
    expect('problems' in bad ? bad.problems.length : 0).toBeGreaterThan(0)
  })

  it('真空繭（state cocoon、擋兩手與腿）用在對方身上：對方多一個狀態；同一個 id 不重複', () => {
    const g = sceneGame()
    g.state.inventory.push({ id: 'it_toy_vacuum_cocoon', qty: 2 })
    g.launch('scene', { with: ['npc_ann'], nature: 'mutual' }, { by: 'test' })
    g.commit(sceneAct(g.k, g.state, { kind: 'item', id: 'it_toy_vacuum_cocoon' }, { dice: dice(3, 3) }))
    const seat = sceneRawOf(g.state)!.seats.find((s) => s.id === 'npc_ann')!
    expect(seat.states).toEqual([expect.objectContaining({ id: 'cocoon', blocks: ['hand_l', 'hand_r', 'legs'] })])
  })

  it('噴乳膠（part_sense 每個基本部位 +5）：用出的對象身上記下部位的敏感修正', () => {
    const g = sceneGame()
    g.state.inventory.push({ id: 'it_toy_spray_latex', qty: 1 })
    g.launch('scene', { with: ['npc_ann'], nature: 'mutual' }, { by: 'test' })
    g.commit(sceneAct(g.k, g.state, { kind: 'item', id: 'it_toy_spray_latex' }, { dice: dice(3) }))
    const sense = sceneRawOf(g.state)!.seats.flatMap((s) => (s.part_sense ? [s.part_sense] : []))
    expect(sense.length).toBeGreaterThan(0)
    expect(Object.values(sense[0]!).every((v) => v === 5)).toBe(true)
  })
})
