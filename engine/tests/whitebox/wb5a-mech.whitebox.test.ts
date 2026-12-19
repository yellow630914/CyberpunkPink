// 白箱第 5a 批（W5a-29～W5a-33）：features/mech 沒走到的分支（骨架與機甲武器的每一種壞寫法、單位上 mech_ready 壞掉時不當機甲、讀存檔時壞掉的一具略過、
// 換裝的每一條擋法、修理的人手與地方的擋法）。
// 不變式：見 dev/work/whitebox-5a.md（4119～4158）。範圍：dev/work/whitebox-plan.md 第 5 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：ITEMS 14.1、14.4、14.6 節；CRAFTING 15.1～15.5、15.7；DATA 7.x（mech_frame、mech_weapon）；dev/adr/0021 第二、三節、W17～W19、W83～W85；dev/work/M6-mech-garage.md。
// 假資料照 tests/features/M6-mech-garage.test.ts 的最小一組。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, ItemStack } from '../../src'
import { ActionBlocked, clone } from '../../src'
import type { MechUnit } from '../../src/features/mech'
import { mechFeature, mechOf, readMech, readyOf, refitBlock, refitDraft, repairBlock } from '../../src/features/mech'
import { frameProblems, weaponProblems } from '../../src/features/mech/model'
import { unitProblems } from '../../src/features/mech/own'
import { TEST_COMBAT, makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>

const GUN = { id: 'mw_gun', name: '雙聯機槍', class: 'lmg', grade: 1, dice: 4, type: 'physical', range: [1, 6], mag: 4, cover_mult: 1, traits: ['sweep'], price: 1000 }
const BLADE = { id: 'mw_blade', name: '刃臂', class: 'melee', grade: 1, dice: 4, type: 'physical', range: [1, 1], cover_mult: 0, traits: ['melee'], price: 500 }
const FRAME = { id: 'mf_mustang_3', name: '野馬', grade: 3, durability: 55, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 3, 2], backlash: [10, 20, 30, 50], stock: ['mw_gun', 'mw_blade'], brand: 'f_alpha', frame_price: 9000, repair_coef: 0.7 }
const part = (id: string, type: string, grade: number) => ({ id, name: `${type}${grade}`, type, material: 'mech', brand: 'f_alpha', grade, price: 100 * grade, legal: 'free', cells: 1, size: 1, state: 'new', weight: 0, stats: {} })
const PARTS = [part('pl_2', 'plate', 2), part('ac_2', 'actuator', 2), part('ac_5', 'actuator', 5), part('pl_9', 'plate', 5)]
const PACK: ContentPack = {
  id: 'wb5a_mech',
  content: {
    mech_weapon: [GUN, BLADE], mech_frame: [FRAME], part: PARTS,
    item: [{ id: 'it_rock', name: '石頭', desc: '一顆石頭。', category: 'misc', grade: 1, size: 1, legal: 'free' }],
    mech_rule: [{ id: 'default', repair_base: [150, 500, 1600, 6000, 19000], elite_hp: [110, 130, 167, 207, 250] }],
    facility_type: [{ id: 'fac_shop', name: '修車廠', mech_service: 'shop' }, { id: 'fac_bar', name: '酒吧' }],
  } as unknown as ContentPack['content'],
}
const STUBS: Feature = {
  id: 'wb5a_mech_stubs',
  install(k) {
    k.content.defineKind({ kind: 'facility_type', owner: 'wb5a_mech_stubs', validate: () => [] })
    k.conditions.register({ kind: 'at_facility', owner: 'wb5a_mech_stubs', validate: () => [], test: (c, { state }) => state.ext.test_here !== undefined && (c.types as string[]).includes(String(state.ext.test_here)) })
    k.activity.define({ kind: 'commission', owner: 'wb5a_mech_stubs', order: 90, active: (s) => (s.flags.in_run === true ? { id: 'c1', label: '委託副本' } : null), allow: ['commit:test.'], reason: () => '委託副本進行中，先把它做完。' })
  },
}
const unit = (o: Partial<MechUnit> = {}): MechUnit => ({
  id: 'm1', frame: 'mf_mustang_3', grade: 3, core: 'core_1', pilot: 'pc', where: 'carried', overhauled: true, durability_now: 40, state: 'intact',
  mounts: { weapons: ['mw_gun', null], plates: [null, null, null], aux: [null, null] }, broken: [], upkeep_owed: 0, since: 0, ...o,
})
function rig(o: { mechs?: MechUnit[]; inventory?: ItemStack[]; here?: string; ext?: Rec; actors?: string[] } = {}) {
  const units = Object.fromEntries((o.mechs ?? [unit()]).map((u) => [u.id, u]))
  const { game } = makeGame({
    features: [STUBS, TEST_COMBAT, mechFeature], content: [PACK], seed: 11, pc: { skills: { mechanics: 3, sync: 3 } } as never,
    actors: (o.actors ?? []).map((id) => makeActor({ id, name: id, role: 'companion' })),
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100000, cash: 0 }, ext: { mech: { units, seq: 1 }, ...(o.here ? { test_here: o.here } : {}), ...(o.ext ?? {}) }, inventory: clone(o.inventory ?? []) },
  })
  return game
}
const put = (g: ReturnType<typeof rig>, changes: Change[]) => g.commit({ kind: 'action', action: 'test.step', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })

// ===================================================================================================================
describe('W5a-29 骨架與機甲武器的每一種壞寫法都列出（ITEMS 14.4、14.6；DATA mech_frame、mech_weapon）', () => {
  it.each([
    [{ color: 1 }, 'color：沒有這個欄位'], [{ name: '' }, '要有 name'], [{ grade: 6 }, 'grade 要是 1～5 的整數'], [{ durability: 0 }, 'durability 要是 1 以上的整數'],
    [{ armor_bonus: 21 }, 'armor_bonus 要是 0～20 的整數'], [{ ap_bonus: 7 }, 'ap_bonus 要是 0～6 的整數'], [{ duration: '2+luck' }, "duration 要是整數、'2+sync'"],
    [{ hardpoints: [1, 2] }, 'hardpoints 要是 [武器, 板, 輔助]'], [{ backlash: [1, 2, 3] }, 'backlash 要是四個檔位'], [{ backlash: [null, null, null, null] }, 'backlash 不能每一檔都是 null'],
    [{ sync_cap: 'max' }, "sync_cap 要是 'pilot'、'pilot-1' 或檔位"], [{ repair_coef: -1 }, 'repair_coef 要是 0 以上的數字'], [{ series: '' }, 'series 要是系列的 id'],
    [{ stock: [1] }, 'stock 要是機甲武器 id 的陣列'], [{ traits: [1] }, 'traits 要是招牌的陣列'], [{ links: 5 }, 'links 要是 1～4 的整數'],
  ])('骨架 %j → 「%s」', (patch, msg) => {
    expect(frameProblems({ ...FRAME, sync_cap: 'pilot-1', series: 's', traits: ['overspec', { id: 'x' }], links: 2 })).toEqual([])
    expect(frameProblems({ ...FRAME, ...patch } as Rec).some((p) => p.startsWith(msg))).toBe(true)
  })
  it.each([
    [{ color: 1 }, 'color：沒有這個欄位'], [{ name: 1 }, '要有 name'], [{ class: '' }, 'class 要是武器的類型'], [{ grade: 0 }, 'grade 要是 1～5 的整數'], [{ dice: 31 }, 'dice 要是 1～30 的整數'],
    [{ far: { beyond: 0, dice: 2 } }, 'far 要是 { beyond, dice }'], [{ type: 'fire' }, 'type 只能是'], [{ range: [3, 2] }, 'range 要是 [近, 遠]'], [{ range: [1, 10] }, 'range 要是 [近, 遠]'],
    [{ mag: 21 }, 'mag 要是 1～20 的整數'], [{ cover_mult: -0.5 }, 'cover_mult 要是 0 以上的數字'], [{ traits: 'sweep' }, 'traits 要是特性的陣列'], [{ traits: ['laser'] }, 'traits：沒有「laser」這個特性'],
    [{ pierce: 10 }, 'pierce 要是 0～9 的整數'], [{ ap: 7 }, 'ap 要是 1～6 的整數'], [{ price: -1 }, 'price 要是 0 以上的數字'], [{ legal: '' }, 'legal 要是字串'],
  ])('機甲武器 %j → 「%s」', (patch, msg) => {
    expect(weaponProblems({ ...GUN, far: { beyond: 4, dice: 2 }, pierce: 1, ap: 2, legal: 'free' })).toEqual([])
    expect(weaponProblems({ ...GUN, ...patch } as Rec).some((p) => p.startsWith(msg))).toBe(true)
  })
})

describe('W5a-30 單位上的 mech_ready 壞掉時不當成機甲（dev/adr/0021 第二節）', () => {
  const ok = { frame: 'mf_mustang_3', grade: 3, sync: 2 }
  it('少欄位、等級超出、同步是負的、武器不是字串、耐久是負的、上限修正是正的：都回 null；好的照讀、招牌只留字串', () => {
    for (const bad of [null, 5, { ...ok, frame: '' }, { ...ok, grade: 6 }, { ...ok, sync: -1 }, { ...ok, weapons: [1] }, { ...ok, durability_now: -1 }, { ...ok, max_cut: 3 }]) {
      expect(readyOf({ ext: { mech_ready: bad } } as never)).toBeNull()
    }
    expect(readyOf({ ext: { mech_ready: { ...ok, weapons: ['mw_gun'], traits: ['a', 3], durability_now: 0, max_cut: -2 } } } as never))
      .toMatchObject({ frame: 'mf_mustang_3', grade: 3, sync: 2, weapons: ['mw_gun'], traits: ['a'], durability_now: 0, max_cut: -2 })
  })
})

describe('W5a-31 讀存檔時 ext.mech 壞掉的一具略過、不丟錯（ITEMS 14.1；dev/work/M6-mech-own.md）', () => {
  it.each([
    [{ id: '' }, 'id 要是文字'], [{ frame: 3 }, 'frame 要是骨架的 id'], [{ grade: 0 }, 'grade 要是 1～5 的整數'], [{ core: '' }, 'core 要是核心的 id'], [{ pilot: '' }, 'pilot 要是角色的 id'],
    [{ where: 'moon' }, 'where 只能是'], [{ overhauled: 'yes' }, 'overhauled 要是 true 或 false'], [{ durability_now: -1 }, 'durability_now 要是 0 以上的整數'], [{ state: 'dead' }, 'state 只能是'],
    [{ mounts: { weapons: [] } }, 'mounts 要是 { weapons, plates, aux }'], [{ broken: [1] }, 'broken 要是武器 id 的陣列'], [{ upkeep_owed: -1 }, 'upkeep_owed 要是 0 以上的整數'],
    [{ spirit_owed: 1.5 }, 'spirit_owed 要是 0 以上的整數'], [{ spirit_stopped: 1 }, 'spirit_stopped 要是 true 或 false'], [{ since: -1 }, 'since 要是 0 以上的整數'],
    [{ unique: 1 }, 'unique 要是 true 或 false'], [{ echo: 1 }, 'echo 要是 true 或 false'], [{ patched: 1 }, 'patched 要是 true 或 false'],
    [{ seized: { day: 1, who: 'x' } }, 'seized 要是 { faction?, day }'], [{ where: 'seized', core: undefined }, 'where 是 seized 的機甲要記 seized'],
    [{ where: 'seized', seized: { day: 1 } }, '被扣押的機甲不接著核心'], [{ registered: 'yes' }, 'registered 要是 true 或 false'], [{ retry: { reboot: -1 } }, 'retry 要是 { reframe?, reboot? }'],
  ])('%j → 「%s」，讀檔時那一具略過', (patch, msg) => {
    const u = { ...unit(), ...patch } as Rec
    if ('core' in patch && patch.core === undefined) delete u.core
    expect(unitProblems(unit())).toEqual([])
    expect(unitProblems(u).some((p) => p.startsWith(msg))).toBe(true)
    expect(readMech({ ext: { mech: { units: { m1: u, m2: { ...unit(), id: 'm2' } }, seq: 2 } } } as never).units.m1).toBeUndefined()
  })
  it('不是物件、id 和鍵不一樣、seq 壞了：當成空的或 0', () => {
    expect(unitProblems('x')).toEqual(['機甲要是物件'])
    expect(readMech({ ext: { mech: 'x' } } as never)).toEqual({ units: {}, seq: 0 })
    expect(readMech({ ext: { mech: { units: { mX: unit() }, seq: -1 } } } as never)).toEqual({ units: {}, seq: 0 })
  })
})

describe('W5a-32 換裝的每一條擋法：原因一句話、狀態不動（CRAFTING 15.4；ITEMS 14.6；dev/adr/0021 W18）', () => {
  const at = (o: Parameters<typeof rig>[0] = {}) => rig({ here: 'fac_shop', inventory: [{ id: 'pl_2', qty: 1 }, { id: 'ac_2', qty: 1 }, { id: 'ac_5', qty: 1 }, { id: 'pl_9', qty: 1 }, { id: 'mw_blade', qty: 1 }, { id: 'it_rock', qty: 1 }], ...o })
  const why = (g: ReturnType<typeof rig>, o: Rec) => {
    const r = refitBlock(g.k, g.state, o as never)
    const before = JSON.stringify([g.state.inventory, mechOf(g.state, 'm1'), g.state.time])
    try { refitDraft(g.k, g.state, o as never); throw new Error('沒有擋') } catch (e) { expect(e).toBeInstanceOf(ActionBlocked); expect((e as ActionBlocked).message).toBe(r) }
    expect(JSON.stringify([g.state.inventory, mechOf(g.state, 'm1'), g.state.time])).toBe(before)
    return r
  }
  it('戰鬥中、委託副本中、沒有這具機甲、不在整備的地方', () => {
    const g = at()
    expect(refitBlock(g.k, { ...g.state, battle: {} } as never, { id: 'm1', slot: 'weapons', index: 1, item: 'mw_blade' })).toBe('戰鬥中不能整備。')
    const run = at()
    put(run, [{ op: 'flag', key: 'in_run', value: true } as Change])
    expect(why(run, { id: 'm1', slot: 'weapons', index: 1, item: 'mw_blade' })).toBe('委託副本進行中，先把它做完。')
    expect(why(g, { id: 'm9', slot: 'weapons', index: 1, item: 'mw_blade' })).toBe('沒有 m9 這具機甲。')
    expect(why(at({ here: 'fac_bar' }), { id: 'm1', slot: 'weapons', index: 1, item: 'mw_blade' })).toBe('要在自己的整備架、修車廠或整備坑才能做。')
  })
  it('槽的種類、格數、空格拆、同一件、背包沒有', () => {
    const g = at()
    expect(why(g, { id: 'm1', slot: 'legs', index: 0, item: 'mw_blade' })).toBe('沒有「legs」這種槽（weapons、plates、aux）。')
    expect(why(g, { id: 'm1', slot: 'weapons', index: 2, item: 'mw_blade' })).toBe('野馬的武器掛點只有 2 格。')
    expect(why(g, { id: 'm1', slot: 'aux', index: -1, item: 'ac_2' })).toBe('野馬的輔助槽只有 2 格。')
    expect(why(g, { id: 'm1', slot: 'plates', index: 0, item: null })).toBe('這一格本來就是空的。')
    expect(why(g, { id: 'm1', slot: 'weapons', index: 0, item: 'mw_gun' })).toBe('這一格已經裝著這一件了。')
    expect(why(g, { id: 'm1', slot: 'plates', index: 0, item: 'pl_x' })).toBe('背包裡沒有 pl_x。')
  })
  it('武器槽放不是機甲武器的、板槽與輔助槽放不是零件的、種類不對的、等級太高的', () => {
    const g = at()
    expect(why(g, { id: 'm1', slot: 'weapons', index: 1, item: 'pl_2' })).toBe('pl_2 不是機甲武器。')
    expect(why(g, { id: 'm1', slot: 'plates', index: 0, item: 'it_rock' })).toBe('it_rock 不是零件。')
    expect(why(g, { id: 'm1', slot: 'plates', index: 0, item: 'ac_2' })).toBe('actuator2不是板材，板槽只收板材。')
    expect(why(g, { id: 'm1', slot: 'aux', index: 0, item: 'pl_2' })).toBe('plate2放不進輔助槽（只收感測器、電源、致動器、機械神經元、器靈晶片）。')
    expect(why(g, { id: 'm1', slot: 'aux', index: 0, item: 'ac_5' })).toBe('actuator5是 5 級，高過這具機甲的 3 級。')
    expect(refitBlock(g.k, g.state, { id: 'm1', slot: 'aux', index: 0, item: 'ac_2' })).toBeNull()
  })
})

describe('W5a-33 修理的人手與機甲的狀態（CRAFTING 15.3、15.5；dev/adr/0021 W19）', () => {
  it('沒有這具、動手的人不在隊上、扣押中、沒大修、已經滿的：各一句', () => {
    const g = rig({ here: 'fac_shop', actors: ['joe'] })
    expect(repairBlock(g.k, g.state, { id: 'm9' })).toBe('沒有 m9 這具機甲。')
    put(g, [{ op: 'party', id: 'joe', remove: true } as unknown as Change])
    expect(repairBlock(g.k, g.state, { id: 'm1', by: 'joe' })).toBe('動手的人要是主角或隊上的人。')
    expect(repairBlock(g.k, g.state, { id: 'm1', by: 'ghost' })).toBe('動手的人要是主角或隊上的人。')
    const raw = rig({ here: 'fac_shop', mechs: [unit({ overhauled: false })] })
    expect(repairBlock(raw.k, raw.state, { id: 'm1' })).toBe('骨架還沒大修，要先大修。')
    const wrecked = rig({ here: 'fac_shop', mechs: [unit({ durability_now: 0, state: 'wrecked' })] })
    expect(repairBlock(wrecked.k, wrecked.state, { id: 'm1' })).toBe('機甲損毀了，要先大修。')
    const full = rig({ here: 'fac_shop', mechs: [unit({ durability_now: 55 })] })
    expect(repairBlock(full.k, full.state, { id: 'm1' })).toBe('機體已經是滿的。')
    const seized = rig({ here: 'fac_shop', mechs: [unit({ where: 'seized', seized: { day: 1 }, core: undefined } as never)] })
    expect(repairBlock(seized.k, seized.state, { id: 'm1' })).toMatch(/^這具機甲.*，拿不到。$/)
  })
  it('沒有主角時擋「還沒有主角。」；不在任何整備的地方時說要去哪裡', () => {
    const g = rig()
    expect(repairBlock(g.k, { ...g.state, pc: null } as never, { id: 'm1' })).toBe('還沒有主角。')
    expect(repairBlock(g.k, g.state, { id: 'm1' })).toBe('要在整備架、修車廠或整備坑才能修。')
  })
})
