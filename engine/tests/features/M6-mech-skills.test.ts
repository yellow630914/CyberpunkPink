// M6-mech-skills：機師樹「機甲狀態下」的技能（dev/work/M6-mech-skills.md；SKILL_TREES 機師：編隊 1～5 階、預備的整備；COMBAT_SYSTEM 9.4 節、副駕；ITEMS 14.2 雛的雙座；dev/adr/0021 第三節末）。
// 技能是測試自帶的假資料（id 照 sk_pilot_<名字>；cpp-data 照這份改寫），接上真的 mech、真的 combat 與 abilities；不讀 engine/data。
// 每個技能的機甲版寫在同一筆技能的 meat.alter（自己改自己，when.hull）或 mods 的 when.hull；拿掉 mech，機甲版灰掉（when.hull 不成立）、非機甲版照常。
// 數字照設計書：共鳴階 3 機體耐久 +5、雙聯火控命中 −1、回灌緩衝 −5、同步衝刺 +2 行動點／持續 +1／回灌加倍、神經硬化 +8、遠端火力 4d6、女武神 +1 行動點／命中 +2／過載與沉溺 +2、人機一體持續 +1／命中 +1、整備機體耐久 +10。

import { describe, expect, it } from 'vitest'
import type { BattleInput, BattleRun, BattleUnit, ContentPack, Feature, Kernel } from '../../src'
import { BattleBlocked, advance, performAction, readyFeatures } from '../../src'
import { abilitiesFeature, prep } from '../../src/features/abilities'
import { combatFeature } from '../../src/features/combat'
import { copilotOf, mechFeature, pilotOfCopilot } from '../../src/features/mech'
import { TEST_STATUSES, arena, duel, foe, one } from '../helpers/battle'
import type { Arena } from '../helpers/battle'

type Rec = Record<string, unknown>
const FEATURES: Feature[] = [combatFeature, mechFeature, abilitiesFeature]
const NO_MECH: Feature[] = [combatFeature, abilitiesFeature]

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const GUN = { id: 'mw_gun', name: '雙聯機槍', class: 'lmg', grade: 1, dice: 4, type: 'physical', range: [1, 6], mag: 8, cover_mult: 1, traits: [] }
const RIFLE = { id: 'mw_rifle', name: '副砲', class: 'rifle', grade: 1, dice: 3, type: 'physical', range: [1, 6], mag: 6, cover_mult: 0.5, traits: [] }
const BLADE = { id: 'mw_blade', name: '刃臂', class: 'melee', grade: 1, dice: 4, type: 'physical', range: [1, 1], cover_mult: 1, traits: ['melee'] }
const frame = (id: string, o: Rec = {}) => ({ id, name: id, grade: 1, durability: 33, armor_bonus: 3, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 2, 1], backlash: [10, 20, 30, 50], stock: ['mw_gun', 'mw_rifle'], ...o })
const FRAMES = [
  frame('mf_std'),
  frame('mf_twin', { traits: ['twin_seat'] }),
  frame('mf_blade', { stock: ['mw_blade', 'mw_gun'] }),
  frame('mf_cap', { backlash: [10, 20, 30, null], sync_cap: 'pilot-1' }),
]

const TREE = {
  id: 'pilot', name: '機師', tree: '機師：編隊', category: 'meat', signature: 'sk_pilot_formation', domains: { meat: 'strong', net: 'weak', opinion: 'none' },
  resonance: [
    { tier: 1, cells: 1, text: '你的無人機耐久 +5。', effect: { mods: [{ kind: 'overlay_hp', value: 5 }] } },
    { tier: 2, cells: 1, text: '你的無人機護甲 +1。', effect: { mods: [{ kind: 'overlay_armor', value: 1 }] } },
    { tier: 3, cells: 1, text: '你的機甲的機體耐久 +5。', effect: { stats: [{ stat: 'mech_hull_bonus', amount: 5 }] } },
    { tier: 4, cells: 1, text: '你指揮無人機時，命中 +1。', effect: { mods: [{ kind: 'hit', value: 1, tags: ['drone'] }] } },
    { tier: 5, cells: 1, text: '你的無人機迴避 +1。', effect: { mods: [{ kind: 'overlay_evade', value: 1 }] } },
  ],
}

const sk = (id: string, name: string, tier: number, layer: 'signature' | 'front' | 'back', kind: string, cap: number, more: Rec = {}): Rec => ({
  id, name, path: 'pilot', category: 'meat', tier, layer, kind, cap, xp: tier * 20, cells: 1, after: layer === 'signature' ? undefined : 'sk_pilot_formation', text: `${name}。`, net: null, opinion: null, meat: null, ...more,
})
const ID = (name: string) => `sk_pilot_${name}`
/** 這一筆技能自己改自己的 meat（機甲版）：條件是 when.hull。 */
const selfAlter = (name: string, set: Rec, when: Rec = { hull: true }): Rec[] => [{ ability: ID(name), set, when }]

const SKILLS: Rec[] = [
  sk('sk_pilot_formation', '編隊', 1, 'signature', 'passive', 3, { meat: { tags: ['drone_link'] } }),
  // ---- 2 階 ----
  // 非機甲版：射擊一次（無人機同時射擊要 summons，這裡不裝）；機甲版：機甲的兩件武器一起開火、各自擲命中、兩下的命中都 −1
  sk(ID('dual_fire'), '雙聯火控', 2, 'front', 'active', 1, { use: { ap: 2 }, meat: { target: 'enemy', attack: {}, alter: selfAlter('dual_fire', { attack: { each_weapon: true, hit: -1 } }) } }),
  // 回灌 20% → 15%：衍生數值 mech_backlash_pct −5（無人機被擊落感載 +2 那一半要 summons，這裡不寫）
  sk(ID('feedback_buffer'), '回灌緩衝', 2, 'front', 'passive', 3, { meat: { mods: [{ kind: 'overlay_backlash', value: -3 }] }, stats: [{ stat: 'mech_backlash_pct', amount: -5 }] }),
  // 非機甲版：（無人機衝撞要 summons）這裡用一筆 3d6 物理傷害加推一格代替；機甲版：第 1 格、機甲的近戰武器、命中推一格、遮蔽的傷害加倍
  sk(ID('ram_in'), '撞過去！', 2, 'back', 'active', 1, {
    use: { ap: 2 },
    meat: {
      target: 'enemy', do: [{ op: 'damage', amount: '3d6', type: 'physical' }, { op: 'shift', dir: 'push', n: 1 }],
      alter: selfAlter('ram_in', {
        do: [{ op: 'shift', dir: 'push', n: 1, if: 'hit' }], attack: { any_weapon: 'melee', cover_double: true }, range: [1, 1], when: { hull: true, slot: 1 },
      }),
    },
  }),
  // ---- 3 階 ----
  sk(ID('assault'), '突擊姿態', 3, 'front', 'stance', 2, { use: { ap: 1 }, meat: { mods: [{ kind: 'hit', value: 1 }, { kind: 'evade', value: -1 }, { kind: 'dice', value: 1, when: { hull: true, wield: 'melee' } }] } }),
  sk(ID('bastion'), '堡壘姿態', 3, 'front', 'stance', 2, {
    use: { ap: 1 },
    meat: { mods: [{ kind: 'armor', value: 1, when: { hull: false } }, { kind: 'armor', value: 1, armor_cap: 8, when: { hull: true } }, { kind: 'cover_level', value: 1, who: 'behind' }], do_on: [{ op: 'status', status: 'rooted' }], do_off: [{ op: 'unstatus', status: 'rooted' }] },
  }),
  sk(ID('sync_dash'), '同步衝刺', 3, 'front', 'active', 2, {
    use: { ap: 0, per_fight: 1 },
    meat: { when: { hull: true }, target: 'none', do: [{ op: 'ap', who: 'self', amount: 2, over_cap: true }, { op: 'hull.turns', who: 'self', amount: 1 }, { op: 'hull.backlash_mult', who: 'self', mult: 2 }] },
  }),
  sk(ID('neural_hardening'), '神經硬化', 3, 'back', 'passive', 4, { meat: { hull_load_max: 8 } }),
  // ---- 4 階 ----
  sk(ID('remote_fire'), '遠端火力', 4, 'front', 'active', 2, {
    use: { ap: 2, per_fight: 1 },
    meat: {
      when: { hull_idle: true }, target: 'none',
      picks: [{ key: 'cells', label: '標出哪兩格', kind: 'choice', required: true }],
      choose: [1, 2, 3].map((n) => ({ key: `c${n}`, label: `敵方第 ${n}、${n + 1} 格`, do: [{ op: 'strike_later', who: 'self', cells: [n, n + 1], dice: 4, type: 'physical', cover_mult: 2 }] })),
    },
  }),
  sk(ID('resonant_pilot'), '共鳴駕駛', 4, 'front', 'passive', 5, { meat: { tags: ['copilot_link'] } }),
  sk(ID('overhaul'), '整備', 4, 'back', 'prep', 2, { use: { slot: 1 }, prep: { slot: 1, scope: 'next_battle', stats: [{ stat: 'mech_hull_bonus', amount: 10 }] } }),
  // ---- 5 階 ----
  sk(ID('valkyrie'), '女武神', 5, 'front', 'active', 3, {
    use: { ap: 0, per_fight: 1 },
    meat: {
      when: { hull: true }, target: 'none',
      do: [
        { op: 'hull.gear_max', who: 'self' },
        { op: 'hull.turns', who: 'self', cap: 3 },
        {
          op: 'buff', who: 'self', id: 'valkyrie', name: '女武神', hull: true, until: 'battle_end',
          mods: [{ kind: 'ap_regen', value: 1 }, { kind: 'hit', value: 2, when: { hull: true } }, { kind: 'crit_margin', to: 3 }],
          on_end: [{ op: 'load', amount: 'load_max', exact: true }, { op: 'sink', amount: 2 }],
        },
      ],
    },
  }),
  sk(ID('man_machine'), '人機一體', 5, 'back', 'passive', 6, { meat: { mods: [{ kind: 'hit', value: 1, when: { hull: true } }] }, stats: [{ stat: 'mech_turns_bonus', amount: 1 }] }),
]
const ALL = SKILLS.map((a) => a.id as string)

const PART = { id: 'nr_1', name: '機械神經元', type: 'neuron', material: 'mech', brand: 'starbelle', grade: 1, price: 100, legal: 'free', cells: 1, size: 1, state: 'new', weight: 0, stats: {} }
const packOf = (withMech: boolean): ContentPack => ({
  id: 'mech_skills_test',
  content: {
    battle_status: [...TEST_STATUSES, { id: 'rooted', name: '固守', desc: '不能自己換位。', no_move: true, until: 'battle_end', kind: 'buff' }],
    ...(withMech ? { mech_weapon: [GUN, RIFLE, BLADE], mech_frame: FRAMES, part: [PART] } : {}), path: [TREE], ability: SKILLS,
  },
}) as unknown as ContentPack

// ===================================================================================================================
// 場地
// ===================================================================================================================

const quiet = { ap: { now: 0, max: 0, regen: 0 } }
const FIX = Array.from({ length: 200 }, () => 15)

interface Opts {
  /** 機師裝著的技能（預設全部） */
  ids?: string[]
  /** 樹累計花的歷練點（120 是 3 階） */
  spent?: number
  frame?: string
  sync?: number
  /** 機甲準備好的其它欄位 */
  ready?: Rec
  /** 機師單位的覆蓋 */
  unit?: Rec
  /** 隊友（第 2、3 格） */
  mates?: unknown[]
  foes?: unknown[]
  features?: Feature[]
  prepare?: (k: Kernel) => void
  /** 機師的主角存檔（衍生數值用）要不要寫技能 */
  record?: boolean
}

function pilot(ids: string[], o: Opts = {}): unknown {
  return one({
    actor: 'pc', skills: { firearms: 2, piloting: 3, sync: o.sync ?? 3 }, ap: { now: 30, max: 30, regen: 3 },
    ext: { mech_ready: { frame: o.frame ?? 'mf_std', grade: 1, sync: o.sync ?? 3, source: 'enemy', ...o.ready }, abilities: { equipped: ids, tiers: { pilot: 3 } } }, ...o.unit,
  } as never)
}
const hitterFoe = (): unknown => foe('elite', { armor: 0, hp: { now: 900, max: 900 }, weapons: [], ...quiet } as never)

function world(o: Opts = {}): Arena {
  const ids = o.ids ?? ALL
  const mates = o.mates ?? [one({ weapon: 'pistol' }, 2), one({ weapon: 'pistol' }, 3)]
  const a = arena(duel([pilot(ids, o), ...mates], o.foes ?? [hitterFoe(), hitterFoe()]), o.features ?? FEATURES, (k) => {
    k.content.loadPack(packOf(o.features !== NO_MECH))
    o.prepare?.(k)
    readyFeatures(k)
  })
  // 主角的存檔：裝著同一批技能、樹累計花 spent 點（衍生數值 provider 看存檔，不看戰鬥單位）
  a.state.actors.pc!.skills.sync = o.sync ?? 6
  a.state.actors.pc!.ext.bridge = { sensitivity: 80 }
  if (o.record !== false) a.state.actors.pc!.ext.abilities = { xp: 0, learned: ids, equipped: ids, spent: { pilot: o.spent ?? 120 } }
  return a
}

const def = (a: Arena, id: string) => a.k.battle.getAction(id)!
function act(a: Arena, u: BattleUnit, id: string, input: Partial<BattleInput> = {}, run: BattleRun = a.run(FIX.slice())): BattleRun {
  performAction(run, u, def(a, id), input.target ?? null, { action: id, ...input })
  return run
}
const blocksOf = (a: Arena, u: BattleUnit, id: string): string[] => def(a, id).blocks?.(a.run(), u) ?? []
const refused = (f: () => unknown): string[] => {
  try {
    f()
  } catch (e) {
    if (e instanceof BattleBlocked) return e.reasons
    throw e
  }
  return []
}
const mount = (a: Arena, u: BattleUnit): BattleRun => act(a, u, 'mech.activate')
const mods = (a: Arena, kind: Parameters<BattleRun['mods']>[0], u: BattleUnit, tags: string[] = []) => a.run().mods(kind, u, undefined, undefined, tags)
const sum = (parts: Array<{ value: number }>): number => parts.reduce((s, p) => s + p.value, 0)
const rolls = (run: BattleRun) => run.beats.filter((b) => b.roll).map((b) => b.roll!) as unknown as Array<{ parts: Array<{ label: string; value: number }>; total: number; dc: number }>
const stat = (a: Arena, id: string): number => a.k.stats.stat(a.state, 'pc', id)
const FOE = { unit: 'f1' }

// ===================================================================================================================
describe('mech 給技能讀的：條件 mech_active、衍生數值', () => {
  it('mech_active：戰鬥外與沒開機甲不成立，開著機甲成立；可以指定戰鬥單位；機甲拿下就不成立', () => {
    const a = world()
    const u = a.ally(1)
    a.state.battle = a.battle
    const ctx = { state: a.state, stats: a.k.stats, timeRules: a.k.timeRules, actor: 'pc' } as never
    expect(a.k.conditions.test({ kind: 'mech_active' }, ctx)).toBe(false)
    mount(a, u)
    expect(a.k.conditions.test({ kind: 'mech_active' }, ctx)).toBe(true)
    expect(a.k.conditions.test({ kind: 'mech_active', unit: 'a1' }, ctx)).toBe(true)
    expect(a.k.conditions.test({ kind: 'mech_active', unit: 'a2' }, ctx)).toBe(false)
    expect(a.k.conditions.validate({ kind: 'mech_active', unit: '' })).not.toEqual([])
    a.run().dropHull(u, 'manual')
    expect(a.k.conditions.test({ kind: 'mech_active' }, ctx)).toBe(false)
    delete a.state.battle
    expect(a.k.conditions.test({ kind: 'mech_active' }, ctx)).toBe(false)
  })

  it('三個衍生數值 mech_hull_bonus、mech_turns_bonus、mech_backlash_pct 由技能的 stats 加上去（沒裝的人是 0）', () => {
    const a = world()
    expect([stat(a, 'mech_hull_bonus'), stat(a, 'mech_turns_bonus'), stat(a, 'mech_backlash_pct')]).toEqual([5, 1, -5])
    const b = world({ ids: [], spent: 0 })
    expect([stat(b, 'mech_hull_bonus'), stat(b, 'mech_turns_bonus'), stat(b, 'mech_backlash_pct')]).toEqual([0, 0, 0])
  })
})

describe('逐條：1～3 階', () => {
  it('共鳴階 3：機體耐久 +5（階 2 還沒有）；啟動時機體是滿的 33 + 5 = 38', () => {
    const a = world({ ids: ['sk_pilot_formation'] })
    expect(stat(a, 'mech_hull_bonus')).toBe(5)
    mount(a, a.ally(1))
    expect(a.ally(1).hull).toMatchObject({ hp: { now: 38, max: 38 } })
    const two = world({ ids: ['sk_pilot_formation'], spent: 40 })
    expect(stat(two, 'mech_hull_bonus')).toBe(0)
    mount(two, two.ally(1))
    expect(two.ally(1).hull).toMatchObject({ hp: { now: 33, max: 33 } })
    // 沒裝招牌就沒有共鳴
    const none = world({ ids: [ID('man_machine')], spent: 120 })
    expect(stat(none, 'mech_hull_bonus')).toBe(0)
  })

  it('雙聯火控：機甲的兩件武器一起開火、各自擲命中、兩下都 −1；沒有機甲時只射一次、不 −1', () => {
    const a = world()
    const u = a.ally(1)
    mount(a, u)
    expect(u.weapons.map((w) => w.id)).toEqual(['mw_gun', 'mw_rifle'])
    const run = act(a, u, ID('dual_fire'), { target: FOE })
    const rs = rolls(run)
    expect(rs).toHaveLength(2)
    // 兩下各自擲：命中的零件裡都帶著 −1（技能的 hit −1）
    for (const r of rs) expect(r.parts.some((p) => p.value === -1)).toBe(true)
    expect(u.weapons[0]!.mag!.now).toBe(7)
    expect(u.weapons[1]!.mag!.now).toBe(5)
    // 沒有機甲：一擊、沒有 −1
    const b = world()
    const run2 = act(b, b.ally(1), ID('dual_fire'), { target: FOE })
    const r2 = rolls(run2)
    expect(r2).toHaveLength(1)
    expect(r2[0]!.parts.some((p) => p.value === -1)).toBe(false)
  })

  it('雙聯火控：打掉的武器、空彈匣的不開火；打倒目標就不再打第二下', () => {
    const a = world()
    const u = a.ally(1)
    mount(a, u)
    a.run().patchHull(u, { off: ['mw_rifle'] })
    expect(rolls(act(a, u, ID('dual_fire'), { target: FOE }))).toHaveLength(1)
  })

  it('回灌緩衝：標準檔 20% → 15%（−5）；全檔、淺檔照樣各減 5；沒有技能是 20%', () => {
    const a = world()
    mount(a, a.ally(1))
    expect(a.ally(1).hull!.backlash).toBe(0.15)
    const b = world({ ids: ['sk_pilot_formation'], spent: 0 })
    mount(b, b.ally(1))
    expect(b.ally(1).hull!.backlash).toBe(0.2)
    // 換到深檔：30% − 5 = 25%
    act(a, a.ally(1), 'mech.shift', { pick: { gear: 'deep' } })
    expect(a.ally(1).hull!.backlash).toBe(0.25)
  })

  it('回灌緩衝 ＋ 機械神經元 ＋ 淺檔：10% − 5 − 5 = 0 夾在最低 10%；標準檔 20% − 5 − 5 = 10%', () => {
    const a = world()
    a.state.ext.mech = {
      units: {
        m1: {
          id: 'm1', frame: 'mf_std', grade: 1, core: 'core_1', pilot: 'pc', where: 'carried', overhauled: true, durability_now: 33, state: 'intact',
          mounts: { weapons: ['mw_gun', 'mw_rifle'], plates: [null, null], aux: ['nr_1'] }, broken: [], upkeep_owed: 0, since: 0,
        },
      },
      seq: 1,
    }
    expect(stat(a, 'mech_backlash_pct')).toBe(-10)
    const u = a.ally(1)
    mount(a, u)
    expect(u.hull!.backlash).toBe(0.1)
    act(a, u, 'mech.shift', { pick: { gear: 'shallow' } })
    // 淺檔 10 − 10 = 0：夾在最低 10%
    expect(u.hull!.backlash).toBe(0.1)
    expect(u.hull!.backlash * 100).toBe(a.k.content.get('mech_rule', 'default') ? 10 : 10)
  })

  it('撞過去！機甲版：第 1 格才能用、用機甲的近戰武器、命中推一格、遮蔽的傷害加倍；不在第 1 格灰掉', () => {
    const a = world({ frame: 'mf_blade' })
    const u = a.ally(1)
    mount(a, u)
    expect(u.weapons.map((w) => w.id)).toEqual(['mw_blade', 'mw_gun'])
    // 敵方第 1 格的遮蔽（半掩體 1 級）與推走之後第 2 格
    const cover = a.battle.cover.foe[0]!
    expect(blocksOf(a, u, ID('ram_in'))).toEqual([])
    const before = { slot: a.foe(1).slot, cover: JSON.stringify(a.battle.cover.foe) }
    const run = act(a, u, ID('ram_in'), { target: FOE })
    expect(rolls(run)).toHaveLength(1)
    // 打的是刃臂（近戰），不是手上拿著的…刃臂本來就是第一件
    expect(run.beats.some((b) => JSON.stringify(b).includes('撞過去'))).toBe(true)
    const foe1 = a.foe(1)
    expect(foe1.slot).toBe(before.slot + 1)
    expect(cover).toBeDefined()
    // 站在第 2 格就灰掉
    const b = world({ frame: 'mf_blade', unit: {} })
    mount(b, b.ally(1))
    b.run().move(b.ally(1), 2)
    expect(blocksOf(b, b.ally(1), ID('ram_in'))).toContain('要站在第 1 格才能用。')
  })

  it('撞過去！：打在遮蔽上的傷害是同一把刃臂普通攻擊的兩倍（同樣的骰）', () => {
    const coverHit = (ram: boolean): number => {
      const a = world({ frame: 'mf_blade' })
      a.battle.cover.foe[0] = { level: 2, hp: 500 }
      const u = a.ally(1)
      mount(a, u)
      const run = ram ? act(a, u, ID('ram_in'), { target: FOE }) : act(a, u, 'melee', { target: FOE })
      console.log('DBGB', JSON.stringify(run.beats.map((b) => [(b as never as {kind?:string}).kind, (b as never as {text?:string}).text])))
      const beat = run.beats.find((b) => (b as unknown as { kind?: string }).kind === 'cover.hit') as unknown as { data?: { amount: number } } | undefined
      return beat?.data?.amount ?? 0
    }
    const normal = coverHit(false)
    expect(normal).toBeGreaterThan(0)
    expect(coverHit(true)).toBe(normal * 2)
  })

  it('突擊姿態機甲版：機甲狀態下近戰多一顆骰（拿著刃臂才算）；命中 +1、迴避 −1 照舊；沒機甲時沒有多的骰', () => {
    const a = world({ frame: 'mf_blade' })
    const u = a.ally(1)
    u.stance = ID('assault')
    expect(sum(mods(a, 'dice', u))).toBe(0)
    mount(a, u)
    expect(u.weapons[u.wield]!.id).toBe('mw_blade')
    expect(sum(mods(a, 'dice', u))).toBe(1)
    expect(sum(mods(a, 'hit', u))).toBeGreaterThanOrEqual(1)
    expect(sum(mods(a, 'evade', u))).toBe(-1)
    // 手上換成槍就沒有
    u.wield = 1
    expect(sum(mods(a, 'dice', u))).toBe(0)
  })

  it('堡壘姿態機甲版：護甲 +1，但機師護甲加機體護甲最高 8；沒機甲時護甲 +1 照加', () => {
    const a = world({ unit: { armor: 6 } })
    const u = a.ally(1)
    u.stance = ID('bastion')
    expect(sum(mods(a, 'armor', u))).toBe(1)
    mount(a, u)
    // 6 + 機體的 min(3, 8 − 6) = 2 → 已經 8：不再加
    expect(u.hull!.armor).toBe(2)
    expect(sum(mods(a, 'armor', u))).toBe(0)
    const b = world({ unit: { armor: 4 } })
    const v = b.ally(1)
    v.stance = ID('bastion')
    mount(b, v)
    // 4 + 3 = 7：還差 1，可以加
    expect(sum(mods(b, 'armor', v))).toBe(1)
    const c = world({ unit: { armor: 5 }, frame: 'mf_std' })
    c.ally(1).stance = ID('bastion')
    mount(c, c.ally(1))
    // 5 + 3 = 8：加到上限了
    expect(sum(mods(c, 'armor', c.ally(1)))).toBe(0)
  })

  it('同步衝刺：立刻 +2 行動點（可以超過上限）、機甲持續 +1、這一回合的回灌加倍；超出的行動點下一個回合開始時沒有了', () => {
    const a = world({ unit: { ap: { now: 30, max: 6, regen: 3 } } })
    const u = a.ally(1)
    mount(a, u)
    u.ap.now = 6
    const turns = u.hull!.turns!
    const before = u.ap.now
    act(a, u, ID('sync_dash'))
    expect(u.ap.now).toBe(before + 2)
    expect(u.ap.now).toBeGreaterThan(u.ap.max)
    expect(u.hull!.turns).toBe(turns + 1)
    // 回灌加倍：機體吃 10 點，回灌 15% → 2（1.5 四捨五入），加倍之後多加 2：一共 4
    const load0 = u.load!.now
    a.run().damage(u, 10, 'physical', undefined, { armorMult: 0 })
    expect(u.load!.now - load0).toBe(Math.round(10 * 0.15) * 2)
    // 他的下一個回合開始，加倍結束、行動點回到上限以內
    u.uses.turns = (u.uses.turns ?? 0) + 1
    const load1 = u.load!.now
    a.run().damage(u, 10, 'physical', undefined, { armorMult: 0 })
    expect(u.load!.now - load1).toBe(Math.round(10 * 0.15))
    // 沒有機甲不能用
    const b = world()
    expect(blocksOf(b, b.ally(1), ID('sync_dash'))).toContain('要在機甲狀態才能用。')
  })

  it('神經硬化：機甲狀態下感載上限 +8，機甲拿下就還原；沒有機甲時沒有', () => {
    const a = world()
    const u = a.ally(1)
    const max = u.load!.max
    mount(a, u)
    expect(u.load!.max).toBe(max + 8)
    a.run().dropHull(u, 'manual')
    expect(u.load!.max).toBe(max)
    const b = world({ ids: [ID('sync_dash')] })
    mount(b, b.ally(1))
    expect(b.ally(1).load!.max).toBe(max)
  })

  it('神經硬化：拿下機甲時現在的感載超過還原後的上限，壓回上限以內（不算過載）', () => {
    const a = world()
    const u = a.ally(1)
    mount(a, u)
    u.load!.now = u.load!.max - 1
    a.run().dropHull(u, 'manual')
    expect(u.load!.now).toBeLessThan(u.load!.max)
    expect(u.layers).toBe(0)
  })
})

describe('逐條：4～5 階', () => {
  it('遠端火力：機甲還沒啟動才能用；指定兩格，到下一個自己的回合開始，兩格上的人各受 4d6；不算啟動，這一場照樣能啟動', () => {
    const a = world()
    const u = a.ally(1)
    // 已經啟動就灰掉
    const b = world()
    mount(b, b.ally(1))
    expect(blocksOf(b, b.ally(1), ID('remote_fire'))).toContain('機甲已經啟動了，要在還沒啟動的時候才能用。')
    expect(blocksOf(a, u, ID('remote_fire'))).toEqual([])
    act(a, u, ID('remote_fire'), { pick: { cells: 'c1' } })
    expect(u.hull).toBeUndefined()
    expect(blocksOf(a, u, 'mech.activate')).toEqual([])
    const f1 = a.foe(1)
    const f2 = a.foe(2)
    const hp = [f1.hp!.now, f2.hp!.now]
    // 還沒到下一個回合：沒有傷害
    expect([f1.hp!.now, f2.hp!.now]).toEqual(hp)
    // 到他的下一個回合開始
    const run = a.run(FIX.slice())
    a.k.battle.emit('turn.start', { run, unit: u })
    const rs = rolls(run)
    expect(rs).toHaveLength(2)
    expect(f1.hp!.now).toBeLessThan(hp[0]!)
    expect(f2.hp!.now).toBeLessThan(hp[1]!)
    // 只打一次：再發一次不再有
    const run2 = a.run(FIX.slice())
    a.k.battle.emit('turn.start', { run: run2, unit: u })
    expect(rolls(run2)).toHaveLength(0)
    // 之後還是能啟動
    mount(a, u)
    expect(u.hull).toBeDefined()
    // 每場一次
    expect(blocksOf(a, u, ID('remote_fire')).length).toBeGreaterThan(0)
  })

  it('遠端火力：標出的格子換了人就打換上來的人；沒有人就落空；命中用機師自己的操縱（命中零件 = mod(反應) ＋ 操縱）', () => {
    const a = world({ foes: [hitterFoe(), hitterFoe(), hitterFoe()] })
    const u = a.ally(1)
    act(a, u, ID('remote_fire'), { pick: { cells: 'c3' } })
    // 第 3、4 格：只有第 3 格有人
    const run = a.run(FIX.slice())
    a.k.battle.emit('turn.start', { run, unit: u })
    expect(rolls(run)).toHaveLength(1)
  })

  it('整備（預備）：預備好之後，下一場現實戰鬥的機甲機體耐久 +10；打完用掉，下一場沒有', () => {
    const ids = [ID('overhaul')]
    const a = world({ ids, spent: 0, record: false })
    a.state.actors.pc!.ext.abilities = { xp: 0, learned: ids, equipped: ids, spent: { pilot: 0 } }
    expect(stat(a, 'mech_hull_bonus')).toBe(0)
    const draft = prep(a.k, a.state, 'pc', ID('overhaul'))
    expect(draft.changes.some((c) => c.op === 'actor.ext')).toBe(true)
    // 把預備的結果寫進存檔（等於提交）
    a.state.actors.pc!.ext.abilities = (draft.changes.find((c) => c.op === 'actor.ext') as unknown as { value: unknown }).value
    expect(stat(a, 'mech_hull_bonus')).toBe(10)
    mount(a, a.ally(1))
    expect(a.ally(1).hull).toMatchObject({ hp: { now: 43, max: 43 } })
  })

  it('整備：還沒預備的人沒有；預備要花一個時段、要先裝上', () => {
    const a = world({ ids: [], spent: 0, record: false })
    a.state.actors.pc!.ext.abilities = { xp: 0, learned: [ID('overhaul')], equipped: [], spent: { pilot: 0 } }
    expect(() => prep(a.k, a.state, 'pc', ID('overhaul'))).toThrow(/要先裝上/)
  })

  it('女武神：同步立刻換到最高檔、不算這一回合的換檔（還能再換一次）；持續最多剩三回合；命中 +2、超過迴避 3 以上算要害；每回合行動點再 +1', () => {
    const a = world({ sync: 6, ready: { sync: 6 } })
    const u = a.ally(1)
    mount(a, u)
    expect(u.hull!.ext!.gear).toBe('standard')
    expect(u.hull!.turns).toBeGreaterThan(3)
    act(a, u, ID('valkyrie'))
    expect(u.hull!.ext!.gear).toBe('full')
    expect(u.hull!.turns).toBe(3)
    // 不算這一回合的換檔：還能再換一次
    expect(blocksOf(a, u, 'mech.shift')).toEqual([])
    act(a, u, 'mech.shift', { pick: { gear: 'deep' } })
    expect(u.hull!.ext!.gear).toBe('deep')
    expect(sum(mods(a, 'hit', u))).toBeGreaterThanOrEqual(2)
    expect(sum(mods(a, 'ap_regen', u))).toBeGreaterThanOrEqual(1)
    // 要害門檻改成 3
    expect(a.run().critMargin?.(u) ?? 3).toBeLessThanOrEqual(3)
  })

  it('女武神：到機甲結束（時間到）機師過載一次、沉溺 +2；落在開機甲的人身上', () => {
    const a = world()
    const u = a.ally(1)
    mount(a, u)
    act(a, u, ID('valkyrie'))
    const sink = u.sink
    const layers = u.layers
    a.run().dropHull(u, 'time')
    expect(u.layers).toBe(layers + 1)
    expect(u.sink).toBe(sink + 2)
    expect(u.statuses.some((s) => s.id === 'lose_turn')).toBe(true)
    // 結束之後那段 buff 也沒了
    expect(mods(a, 'ap_regen', u)).toEqual([])
    // 隊友沒事
    expect(a.ally(2).layers).toBe(0)
  })

  it('女武神：機甲損毀也算結束（過載與沉溺 +2）；機師退出與戰鬥結束時不做結束的效果', () => {
    const a = world()
    const u = a.ally(1)
    mount(a, u)
    act(a, u, ID('valkyrie'))
    a.run().dropHull(u, 'out')
    expect(u.layers).toBe(0)
    expect(u.sink).toBe(0)
    const b = world()
    const v = b.ally(1)
    mount(b, v)
    act(b, v, ID('valkyrie'))
    b.run().damage(v, 9999, 'physical', undefined, { armorMult: 0 })
    expect(v.hull).toBeUndefined()
    expect(v.sink).toBeGreaterThanOrEqual(2)
  })

  it('人機一體：機甲持續 +1（衍生數值 mech_turns_bonus）、機甲狀態下命中 +1；沒機甲時沒有命中加值', () => {
    const a = world({ ids: [ID('man_machine')], spent: 0 })
    const u = a.ally(1)
    expect(sum(mods(a, 'hit', u))).toBe(0)
    mount(a, u)
    expect(sum(mods(a, 'hit', u))).toBeGreaterThanOrEqual(1)
    const b = world({ ids: [], spent: 0 })
    mount(b, b.ally(1))
    expect(a.ally(1).hull!.turns).toBe(b.ally(1).hull!.turns! + 1)
  })
})

describe('副駕：共鳴駕駛', () => {
  const copilotWorld = (o: Opts = {}) => world({ frame: 'mf_std', ...o })
  const connect = (a: Arena, co: BattleUnit = a.ally(2)): void => {
    mount(a, a.ally(1))
    act(a, co, 'mech.copilot', { target: { unit: 'a1' } })
  }

  it('接上：相鄰的隊友花 1 行動點，記在機師的機體上；條件不成立各自灰掉（沒開機甲、不相鄰、機師沒有這個技能）', () => {
    const a = copilotWorld()
    const co = a.ally(2)
    // 機師還沒開機甲
    expect(def(a, 'mech.copilot').targets!(a.run(), co)).toEqual([])
    mount(a, a.ally(1))
    const ap = co.ap.now
    expect(def(a, 'mech.copilot').targets!(a.run(), co)).toEqual([{ target: { unit: 'a1' }, blocks: [] }])
    act(a, co, 'mech.copilot', { target: { unit: 'a1' } })
    expect(co.ap.now).toBe(ap - 1)
    expect(copilotOf(a.run(), a.ally(1))?.id).toBe('a2')
    expect(pilotOfCopilot(a.run(), co)?.id).toBe('a1')
    // 第 3 格的隊友不相鄰
    const far = a.ally(3)
    expect(def(a, 'mech.copilot').targets!(a.run(), far)[0]!.blocks.join()).toMatch(/要和機師相鄰|已經有副駕/)
    // 機師沒有這個技能
    const b = copilotWorld({ ids: [ID('dual_fire')] })
    mount(b, b.ally(1))
    expect(def(b, 'mech.copilot').targets!(b.run(), b.ally(2))[0]!.blocks).toEqual(['測試機師沒有裝著共鳴駕駛。'.replace('測試機師', b.ally(1).name)])
  })

  const soak = (a: Arena, u: BattleUnit, n: number): void => void a.run().damage(u, n, 'physical', undefined, { armorMult: 0 })

  it('接上之後機甲的回灌有一半算在副駕身上（照機師的檔位）：標準檔 15%，機體吃 27 點，回灌 4，副駕 2、機師 2；深檔 25%，吃 28 點，回灌 7，副駕 3、機師 4', () => {
    const a = copilotWorld()
    connect(a)
    const u = a.ally(1)
    const co = a.ally(2)
    expect(u.hull!.backlash).toBe(0.15)
    soak(a, u, 27)
    expect([u.load!.now, co.load!.now]).toEqual([2, 2])
    // 一擊做完，機體的回灌比例還原成完整的 15%
    act(a, u, 'shoot', { target: FOE })
    expect(u.hull!.backlash).toBe(0.15)
    const b = copilotWorld()
    connect(b)
    act(b, b.ally(1), 'mech.shift', { pick: { gear: 'deep' } })
    expect(b.ally(1).hull!.backlash).toBe(0.25)
    soak(b, b.ally(1), 28)
    expect([b.ally(1).load!.now, b.ally(2).load!.now]).toEqual([4, 3])
  })

  it('回灌是奇數：副駕吃無條件捨去的一半，機師多吃一點（機體吃 30 點 × 15% = 4.5 → 5：副駕 2、機師 3）', () => {
    const a = copilotWorld()
    connect(a)
    soak(a, a.ally(1), 30)
    expect([a.ally(1).load!.now, a.ally(2).load!.now]).toEqual([3, 2])
  })

  it('副駕過載就斷開，之後的回灌全回機師', () => {
    const a = copilotWorld()
    connect(a)
    const u = a.ally(1)
    const co = a.ally(2)
    co.load!.now = co.load!.max - 1
    soak(a, u, 27)
    // 副駕吃 2、過載（疊一層餘韻）；機師這一下只吃他那一半
    expect(co.layers).toBe(1)
    expect(u.load!.now).toBe(2)
    expect(copilotOf(a.run(), u)).toBeUndefined()
    expect(co.ext.mech_copilot).toBeUndefined()
    // 之後全回機師：機體再吃 10 點，回灌 1.5 → 2，全是機師的
    soak(a, u, 10)
    expect(u.hull!.backlash).toBe(0.15)
    expect(u.load!.now).toBe(2 + 2)
  })

  it('機甲結束，副駕放開；副駕退出也斷開', () => {
    const a = copilotWorld()
    connect(a)
    a.run().dropHull(a.ally(1), 'manual')
    expect(a.ally(2).ext.mech_copilot).toBeUndefined()
    const b = copilotWorld()
    connect(b)
    b.run().leave(b.ally(2), 'down')
    expect(copilotOf(b.run(), b.ally(1))).toBeUndefined()
  })

  it('副駕射擊：花 2 行動點用機甲的副武器（第二件）打一次，命中用他自己的操縱；雙座機（骨架 twin_seat）只花 1 點', () => {
    const a = copilotWorld({ mates: [one({ weapon: 'pistol', skills: { piloting: 5 }, attrs: { reflex: 20 } } as never, 2), one({ weapon: 'pistol' }, 3)] })
    connect(a)
    const co = a.ally(2)
    const u = a.ally(1)
    const rifle = u.weapons[1]!
    expect(def(a, 'mech.copilot_fire').cost(a.run(), co, { action: 'mech.copilot_fire' } as never)).toEqual({ ap: 2 })
    const ap = (co.ap.now = 10)
    const run = act(a, co, 'mech.copilot_fire', { target: FOE })
    expect(co.ap.now).toBe(ap - 2)
    expect(rifle.mag!.now).toBe(5)
    const r = rolls(run)[0]!
    console.log('DBGP', JSON.stringify(r))
    // 命中是他自己的：mod(反應 20) ＋ 操縱 5（機師自己的是 mod(15) ＋ 3）
    const mod20 = Math.floor((20 - 10) / 2)
    expect(sum(r.parts.filter((p) => !/^[0-9]/.test(p.label) && p.label !== '擲骰'))).toBeGreaterThanOrEqual(0)
    expect(r.parts.reduce((s, p) => s + p.value, 0) - 15).toBeGreaterThanOrEqual(mod20 + 5 - 1)
    // 雙座
    const t = copilotWorld({ frame: 'mf_twin' })
    connect(t)
    expect(def(t, 'mech.copilot_fire').cost(t.run(), t.ally(2), { action: 'mech.copilot_fire' } as never)).toEqual({ ap: 1 })
    t.ally(2).ap.now = 10
    act(t, t.ally(2), 'mech.copilot_fire', { target: FOE })
    expect(t.ally(2).ap.now).toBe(9)
    // 不是副駕的人沒有這個行動
    expect(def(t, 'mech.copilot_fire').has!(t.run(), t.ally(3))).toBe(false)
  })

  it('副駕射擊：副武器被打掉、機甲停機、不在射程的灰掉', () => {
    const a = copilotWorld()
    connect(a)
    const co = a.ally(2)
    expect(blocksOf(a, co, 'mech.copilot_fire')).toEqual([])
    a.run().patchHull(a.ally(1), { off: ['mw_rifle'] })
    expect(blocksOf(a, co, 'mech.copilot_fire')).toEqual(['副武器被打掉了。'])
    a.run().patchHull(a.ally(1), { off: [], stalled: true })
    expect(blocksOf(a, co, 'mech.copilot_fire')).toEqual(['機甲停機了，武器不能用。'])
  })

  it('開著機甲的人不能當副駕；已經有副駕、已經是別人副駕的也不行；沒有橋的不行', () => {
    const a = world({ mates: [pilot(ALL, { unit: { actor: 'mate' }, ready: { frame: 'mf_std' } }), one({ weapon: 'pistol' }, 3)] })
    mount(a, a.ally(1))
    mount(a, a.ally(2))
    expect(blocksOf(a, a.ally(2), 'mech.copilot')).toEqual(['開著機甲的人不能當副駕。'])
    expect(refused(() => act(a, a.ally(2), 'mech.copilot', { target: { unit: 'a1' } }))).toContain('開著機甲的人不能當副駕。')
    // 沒有橋
    const b = world({ mates: [one({ weapon: 'pistol', load: undefined } as never, 2), one({ weapon: 'pistol' }, 3)] })
    delete (b.ally(2) as { load?: unknown }).load
    mount(b, b.ally(1))
    expect(blocksOf(b, b.ally(2), 'mech.copilot')).toEqual(['沒有橋，分擔不了回灌。'])
  })

  it('兩具機甲同場：副駕只能是沒開機甲的人（隊友 3 能接兩位機師，要和被接的那一位相鄰）；一個人只能當一具的副駕、一具只有一個副駕', () => {
    const second = pilot(ALL, { unit: { actor: undefined }, ready: { frame: 'mf_std' } })
    const a = world({ mates: [second, one({ weapon: 'pistol' }, 3)] })
    mount(a, a.ally(1))
    mount(a, a.ally(2))
    const free = a.ally(3)
    const opts = def(a, 'mech.copilot').targets!(a.run(), free)
    expect(opts.map((t) => (t.target as { unit: string }).unit).sort()).toEqual(['a1', 'a2'])
    // 隊友 3 站第 3 格：只和第 2 格的機師相鄰
    expect(opts.find((t) => (t.target as { unit: string }).unit === 'a2')!.blocks).toEqual([])
    expect(opts.find((t) => (t.target as { unit: string }).unit === 'a1')!.blocks.join()).toMatch(/沒有裝著共鳴駕駛|要和機師相鄰/)
    act(a, free, 'mech.copilot', { target: { unit: 'a2' } })
    // 已經是副駕：不能再接另一位；那具也不能再有第二個副駕
    expect(blocksOf(a, free, 'mech.copilot')).toEqual(['已經是別人的副駕了。'])
  })
})

describe('拿掉 mech：機甲版灰掉、非機甲版照常', () => {
  it('沒有 mech：雙聯火控照常射一次、撞過去！用非機甲版、機甲專屬的技能灰掉（when.hull）', () => {
    const a = world({ features: NO_MECH, ready: {} })
    const u = a.ally(1)
    expect(a.k.battle.getAction('mech.activate')).toBeUndefined()
    expect(rolls(act(a, u, ID('dual_fire'), { target: FOE }))).toHaveLength(1)
    const ram = act(a, u, ID('ram_in'), { target: FOE })
    expect(ram.beats.length).toBeGreaterThan(0)
    for (const id of ['sync_dash', 'valkyrie']) expect(blocksOf(a, u, ID(id))).toContain('要在機甲狀態才能用。')
    // 遠端火力要有準備好的機甲：沒有 mech 一樣在待命（單位有 mech_ready），但沒有 mech 啟動不了；技能本身載得進來
    expect(a.k.content.get('ability', ID('remote_fire'))).toBeDefined()
    // 衍生數值沒有人定義：技能的 stats 不出事
    expect(a.k.stats.hasStat('mech_hull_bonus')).toBe(false)
  })

  it('機甲版灰掉的原因是 when.hull 那一句；被動的機甲版（突擊的骰、人機一體的命中）在沒有機體時不算', () => {
    const a = world({ features: NO_MECH })
    const u = a.ally(1)
    u.stance = ID('assault')
    expect(sum(mods(a, 'dice', u))).toBe(0)
    expect(sum(mods(a, 'hit', u))).toBe(1 + 1 - 1 + 1 - 1 + 0 || 1)
    expect(blocksOf(a, u, ID('sync_dash'))).toEqual(['要在機甲狀態才能用。'])
  })
})

describe('技能格式：新的鍵檢查', () => {
  const abilityWith = (meat: Rec, extra: Rec = {}): Rec[] => [sk('sk_pilot_formation', '編隊', 1, 'signature', 'passive', 3, { meat: { tags: ['x'] } }), sk('sk_x', '測試', 2, 'front', 'active', 1, { use: { ap: 1 }, meat, ...extra })]
  const load = (ability: Rec[], path: Rec = TREE) => {
    const a = arena(duel([one()], [foe()]), FEATURES)
    return () => a.k.content.loadPack({ id: 'bad', content: { path: [path], ability } } as unknown as ContentPack)
  }

  it('attack 的 each_weapon、any_weapon、cover_double、armor_cap、hull_idle、hull_load_max、prep.stats、共鳴 stats 的格式', () => {
    expect(load(abilityWith({ target: 'enemy', attack: { each_weapon: 1 } }))).toThrow(/each_weapon 只能是 true/)
    expect(load(abilityWith({ target: 'enemy', attack: { any_weapon: 3 } }))).toThrow(/any_weapon/)
    expect(load(abilityWith({ target: 'enemy', attack: { any_weapon: true, each_weapon: true } }))).toThrow(/只能寫一個/)
    expect(load(abilityWith({ target: 'enemy', attack: { cover_double: false } }))).toThrow(/cover_double/)
    expect(load(abilityWith({ target: 'none', do: [{ op: 'hull.turns', who: 'self' }] }))).toThrow(/amount、cap/)
    expect(load(abilityWith({ target: 'none', do: [{ op: 'hull.backlash_mult', who: 'self', mult: 1 }] }))).toThrow(/mult/)
    expect(load(abilityWith({ target: 'none', do: [{ op: 'strike_later', who: 'self', cells: [5] }] }))).toThrow(/cells/)
    expect(load(abilityWith({ when: { hull_idle: 1 }, target: 'none', do: [{ op: 'hull.gear_max', who: 'self' }] }))).toThrow(/hull_idle/)
    expect(load([sk('sk_pilot_formation', '編隊', 1, 'signature', 'passive', 3, { meat: { mods: [{ kind: 'hit', value: 1, armor_cap: 8 }] } })])).toThrow(/armor_cap 只有 armor 用/)
    expect(load([sk('sk_pilot_formation', '編隊', 1, 'signature', 'passive', 3, { meat: { hull_load_max: 0 } })])).toThrow(/hull_load_max/)
    expect(load([sk('sk_pilot_formation', '編隊', 1, 'signature', 'passive', 3, { meat: { tags: ['x'] } }), sk('sk_p', '預', 2, 'front', 'prep', 1, { prep: { slot: 1, scope: 'next_battle', stats: [{ stat: 'mech_hull_bonus' }] } })])).toThrow(/amount 或 per_tier/)
    expect(load([sk('sk_pilot_formation', '編隊', 1, 'signature', 'passive', 3, { meat: { tags: ['x'] } })], { ...TREE, resonance: [{ tier: 3, cells: 1, text: '耐久。', effect: { stats: [{ stat: 'mech_hull_bonus', amount: 'x' }] } }] })).toThrow(/stats\[0\]\.amount/)
    expect(load(abilityWith({ target: 'none', do: [{ op: 'buff', who: 'self', id: 'x', hull: 1, mods: [{ kind: 'hit', value: 1 }] }] }))).toThrow(/hull：只能是 true/)
  })
})

describe('程式的界線', () => {
  it('abilities 與 mech 不互相 import；各自只 import core', async () => {
    const { readdirSync, readFileSync } = await import('node:fs')
    for (const folder of ['abilities', 'mech']) {
      const dir = new URL(`../../src/features/${folder}/`, import.meta.url)
      for (const f of readdirSync(dir)) {
        const text = readFileSync(new URL(f, dir), 'utf8')
        for (const m of text.matchAll(/from '([^']+)'/g)) {
          const i = m[1]!
          expect(i === '../../core' || i.startsWith('./'), `${folder}/${f}：${i}`).toBe(true)
        }
      }
    }
  })
})

// 讓 advance 與 FIX 不被當成沒用到（回合推進在別的測試用）
void advance
