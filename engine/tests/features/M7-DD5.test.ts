// 驗收測試：dev/work/M7-DD5.md（不變式 2440～2453；dev/adr/0046）。
// 技能的冷卻 use.cooldown（AR8：自己的回合結束 N 次；失去回合也算一次；在自己的回合裡用的那一回合不算）、縮短冷卻 cooldown_cut、
// 生命與感載的比例（needs、when、mods 的對手）、「帶著某一類狀態」（核心的選擇子，含推導的 dot）、延後到這一輪最後（order { to: 'last' }）。
// 內容一律是測試自帶的最小假資料（狀態、技能），不讀 engine/data。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { BattleRun, BattleUnit, ContentPack, Kernel } from '../../src'
import { BATTLE_STATUS_KINDS, STATUS_DERIVED_KINDS, STATUS_KIND_NAMES, STATUS_SELECTORS, advance, clone, createKernel, readyFeatures, statusMatches, statusSelectorProblem, unitStatusesOf } from '../../src'
import { battleProblems } from '../../src/core/state/coreChanges'
import { abilitiesFeature } from '../../src/features/abilities'
import { needsBlocks, whenBlocks } from '../../src/features/abilities/conditions'
import { FEATURE_MOD_KINDS } from '../../src/features/abilities/types'
import { cooldownOf } from '../../src/features/abilities/use'
import { combatFeature } from '../../src/features/combat'
import type { Arena } from '../helpers/battle'
import { TEST_STATUSES, arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>

// ---- 假資料 ----

const STATUSES: Rec[] = [
  ...TEST_STATUSES,
  // 感載的持續傷害（推導的 dot 也認得「回合開始加感載」）
  { id: 'tst_static', name: '靜電', desc: '每回合感載 +2。', turn_start: { load: 2 }, until: 'battle_end', kind: 'debuff' },
]

const TREE = { id: 'tst', name: '測試', tree: '測試樹', category: 'meat', signature: 'sk_dd5_cd', domains: { meat: 'strong', net: 'none', opinion: 'none' }, resonance: [] }
const sk = (id: string, more: Rec = {}): Rec => ({
  id, name: id, path: 'tst', category: 'meat', tier: 1, layer: id === 'sk_dd5_cd' ? 'signature' : 'front', kind: 'active', cap: 1, xp: 20, cells: 1,
  ...(id === 'sk_dd5_cd' ? {} : { after: 'sk_dd5_cd' }), text: `${id}。`, net: null, opinion: null, ...more,
})
const MARK = { target: 'enemy', apply: [{ status: 'marked' }] }
const ABILITIES: Rec[] = [
  // 冷卻 1：第 1 回合用、第 2 回合不能、第 3 回合能
  sk('sk_dd5_cd', { use: { ap: 1, cooldown: 1 }, meat: MARK }),
  sk('sk_dd5_cd2', { use: { ap: 1, cooldown: 2 }, meat: MARK }),
  // 反應：被攻擊時迴避 +2，冷卻 1
  sk('sk_dd5_react', { kind: 'reaction', use: { ap: 0, cooldown: 1 }, meat: { trigger: { on: 'attacked', who: 'self' }, react: { evade: 2 } } }),
  // 縮短冷卻：cd2 少 1；cd 少 5（最少 0：不進冷卻）
  sk('sk_dd5_cut', { kind: 'passive', meat: { mods: [{ kind: 'cooldown_cut', value: 1, tags: ['sk_dd5_cd2'] }] } }),
  sk('sk_dd5_bigcut', { kind: 'passive', meat: { mods: [{ kind: 'cooldown_cut', value: 5, tags: ['sk_dd5_cd'] }] } }),
  // 比例與「帶著某一類」的修正：對手生命 30% 以下傷害 +2、對手帶著持續傷害命中 +1、自己生命一半以下迴避 +1
  sk('sk_dd5_exec', {
    kind: 'passive',
    meat: { mods: [{ kind: 'damage', value: 2, when: { other_hp_max_pct: 30 } }, { kind: 'hit', value: 1, when: { other_status_kind: 'dot' } }, { kind: 'evade', value: 1, when: { hp_max_pct: 50 } }] },
  }),
  // 「低於 30% 的雜兵直接投降」（AUDIT-dd2 第 2.2 節）
  sk('sk_dd5_finish', { use: { ap: 1 }, meat: { target: 'enemy', needs: { rank: ['minion'], hp_max_pct: 30 }, do: [{ op: 'out', how: 'surrendered' }] } }),
  // 自己的比例：生命 25% 以下才能用
  sk('sk_dd5_last', { use: { ap: 1 }, meat: { target: 'self', when: { hp_max_pct: 25 }, do: [{ op: 'heal', amount: 1 }] } }),
  // 只對帶著持續傷害或控制的目標
  sk('sk_dd5_prey', { use: { ap: 1 }, meat: { target: 'enemy', needs: { status_kind: ['dot', 'control'] }, apply: [{ status: 'marked' }] } }),
  // 讓目標延後到這一輪最後
  sk('sk_dd5_delay', { use: { ap: 1 }, meat: { target: 'enemy', do: [{ op: 'order', to: 'last' }] } }),
]
const PACK = { id: 'dd5_test', content: { battle_status: STATUSES, path: [TREE], ability: ABILITIES } } as unknown as ContentPack

const quiet = { ap: { now: 0, max: 0, regen: 0 } }
const EQUIP_A1 = ['sk_dd5_cd', 'sk_dd5_cd2', 'sk_dd5_react', 'sk_dd5_exec', 'sk_dd5_finish', 'sk_dd5_last', 'sk_dd5_prey', 'sk_dd5_delay']
const EQUIP_A2 = ['sk_dd5_cd', 'sk_dd5_cd2', 'sk_dd5_cut', 'sk_dd5_bigcut']
const me = (equipped: string[], init: number, i: number, o: Rec = {}) =>
  one({ weapon: 'pistol', armor: 0, ...quiet, initBonus: init, ext: { abilities: { equipped, tiers: { tst: 1 } } }, ...o } as never, i)
const them = (init: number, o: Rec = {}) => foe('minion', { armor: 0, evade: 10, hp: { now: 100, max: 100 }, dmgMult: { hp: 1, load: 1 }, initBonus: init, ...quiet, ...o } as never)

/** 先攻固定：a1、a2、f1、f2（加值差 100，d20 翻不過去）。開打時輪到 a1。 */
function world(): Arena {
  return arena(duel([me(EQUIP_A1, 400, 1), me(EQUIP_A2, 300, 2)], [them(200), them(100)]), [combatFeature, abilitiesFeature], (k) => {
    k.content.loadPack(PACK)
    readyFeatures(k)
  })
}
const dice = (...v: number[]): number[] => [...v, ...Array(400).fill(3)]
const act = (a: Arena, id: string) => a.k.battle.getAction(id)!
const blocksOf = (a: Arena, run: BattleRun, u: BattleUnit, id: string): string[] => act(a, id).blocks!(run, u)
const use = (a: Arena, run: BattleRun, u: BattleUnit, id: string, target: string | null = 'f1'): void => {
  act(a, id).run(run, u, target ? { unit: target } : null, { action: id })
}
/** 一路 advance 到輪到 id（最多 16 次） */
const until = (run: BattleRun, id: string): void => {
  for (let i = 0; i < 16 && run.battle.acting !== id; i++) advance(run)
  expect(run.battle.acting).toBe(id)
}
const skillBeats = (run: BattleRun, ability: string) => run.beats.filter((b) => b.tag === 'skill' && (b.data as Rec | undefined)?.ability === ability)
const beatsWith = (run: BattleRun, key: string) => run.beats.filter((b) => (b.data as Rec | undefined)?.[key] !== undefined)
const ids = (u: BattleUnit): string[] => u.statuses.map((s) => s.id)

function fmtKernel(): Kernel {
  const k = createKernel([combatFeature, abilitiesFeature])
  k.content.loadPack({ id: 'dd5_status', content: { battle_status: STATUSES } } as unknown as ContentPack)
  return k
}
const problems = (k: Kernel, entry: Rec): string => k.content.validate('ability', [entry]).join('\n')

// ---- 2440 ----

describe('2440 use.cooldown 的格式', () => {
  it('「2440」1～9 的整數；use.meat、use.net 都收；use.opinion、預備與日常不收', () => {
    const k = fmtKernel()
    expect(problems(k, sk('sk_ok', { use: { ap: 1, cooldown: 1 }, meat: MARK }))).toBe('')
    expect(problems(k, sk('sk_ok', { use: { ap: 1, cooldown: 9 }, meat: MARK }))).toBe('')
    expect(problems(k, sk('sk_ok', { use: { meat: { ap: 1, cooldown: 2 }, net: { ap: 1, cooldown: 3 } }, meat: MARK }))).toBe('')
    for (const bad of [0, 10, 1.5, '2', -1]) expect(problems(k, sk('sk_bad', { use: { ap: 1, cooldown: bad }, meat: MARK }))).toContain('cooldown 要是 1～9 的整數')
    expect(problems(k, sk('sk_bad', { use: { meat: { ap: 1 }, opinion: { cooldown: 1 } }, meat: MARK }))).toContain('use.opinion.cooldown 只有現實與內海的戰鬥用')
    expect(problems(k, sk('sk_bad', { kind: 'prep', use: { cooldown: 1 } }))).toContain('cooldown 只有戰鬥裡用的技能能寫')
    expect(problems(k, sk('sk_bad', { kind: 'daily', use: { cooldown: 1 } }))).toContain('cooldown 只有戰鬥裡用的技能能寫')
  })
})

// ---- 2441 ----

describe('2441 冷卻照自己的回合結束數', () => {
  it('「2441」在自己的回合裡用的：那一回合的結束不算；冷卻 1＝第 1 回合用、第 2 回合不能、第 3 回合能', () => {
    const a = world()
    const run = a.run(dice())
    const u = a.ally(1)
    expect(run.battle.acting).toBe('a1')
    expect(blocksOf(a, run, u, 'sk_dd5_cd')).toEqual([])
    use(a, run, u, 'sk_dd5_cd')
    expect(cooldownOf(u, 'sk_dd5_cd')).toEqual({ left: 1, skip: true })
    expect(blocksOf(a, run, u, 'sk_dd5_cd')).toEqual(['冷卻中：自己的回合還要再結束 1 次才能用（這一回合的結束不算）。'])
    advance(run)
    // 用的那一回合結束了：記號拿掉，次數不減
    expect(cooldownOf(u, 'sk_dd5_cd')).toEqual({ left: 1, skip: false })
    until(run, 'a1')
    expect(run.battle.round).toBe(2)
    expect(blocksOf(a, run, u, 'sk_dd5_cd')).toEqual(['冷卻中：自己的回合還要再結束 1 次才能用。'])
    advance(run)
    expect(cooldownOf(u, 'sk_dd5_cd')).toBeNull()
    until(run, 'a1')
    expect(run.battle.round).toBe(3)
    expect(blocksOf(a, run, u, 'sk_dd5_cd')).toEqual([])
    // 別的技能不受影響
    expect(blocksOf(a, run, u, 'sk_dd5_cd2')).toEqual([])
  })

  it('「2441」冷卻 2：用的那一回合之後再過兩個自己的回合', () => {
    const a = world()
    const run = a.run(dice())
    const u = a.ally(1)
    use(a, run, u, 'sk_dd5_cd2')
    until(run, 'a2')
    expect(cooldownOf(u, 'sk_dd5_cd2')).toEqual({ left: 2, skip: false })
    until(run, 'a1')
    expect(blocksOf(a, run, u, 'sk_dd5_cd2')).toEqual(['冷卻中：自己的回合還要再結束 2 次才能用。'])
    until(run, 'a2')
    until(run, 'a1')
    expect(run.battle.round).toBe(3)
    expect(blocksOf(a, run, u, 'sk_dd5_cd2')).toEqual(['冷卻中：自己的回合還要再結束 1 次才能用。'])
    until(run, 'a2')
    until(run, 'a1')
    expect(run.battle.round).toBe(4)
    expect(blocksOf(a, run, u, 'sk_dd5_cd2')).toEqual([])
  })

  it('「2441」失去回合也算一次（turn.end 帶 lost: true）', () => {
    const a = world()
    const run = a.run(dice())
    const u = a.ally(1)
    use(a, run, u, 'sk_dd5_cd2')
    run.applyStatus(u, 'frozen')
    until(run, 'a2')
    expect(cooldownOf(u, 'sk_dd5_cd2')).toEqual({ left: 2, skip: false })
    // 第 2 回合 a1 失去回合：輪到 a2 時已經減掉一次
    until(run, 'f1')
    until(run, 'a2')
    expect(run.battle.round).toBe(2)
    expect(run.beats.some((b) => b.tag === 'turn.skip' && (b.data as Rec | undefined)?.unit === 'a1')).toBe(true)
    expect(cooldownOf(u, 'sk_dd5_cd2')).toEqual({ left: 1, skip: false })
    until(run, 'a1')
    expect(run.battle.round).toBe(3)
    expect(blocksOf(a, run, u, 'sk_dd5_cd2')).toEqual(['冷卻中：自己的回合還要再結束 1 次才能用。'])
  })

  it('「2441」用的那一回合沒有發 turn.end（他倒下了）：下一次回合開始時記號拿掉，不多等一回合', () => {
    const a = world()
    const run = a.run(dice())
    const u = a.ally(1)
    use(a, run, u, 'sk_dd5_cd')
    expect(cooldownOf(u, 'sk_dd5_cd')?.skip).toBe(true)
    a.k.battle.emit('turn.start', { run, unit: u })
    expect(cooldownOf(u, 'sk_dd5_cd')).toEqual({ left: 1, skip: false })
  })
})

// ---- 2442 ----

describe('2442 反應的冷卻；不在自己的回合裡用的', () => {
  it('「2442」反應進冷卻：同一輪第二次被打不再觸發；下一次自己的回合結束就算第一次', () => {
    const a = world()
    const run = a.run(dice())
    const u = a.ally(1)
    until(run, 'f1')
    run.attack(a.foe(1), u)
    expect(skillBeats(run, 'sk_dd5_react')).toHaveLength(1)
    // 在別人的回合裡用的：沒有 cd_skip
    expect(cooldownOf(u, 'sk_dd5_react')).toEqual({ left: 1, skip: false })
    run.attack(a.foe(1), u)
    expect(skillBeats(run, 'sk_dd5_react')).toHaveLength(1)
    until(run, 'a1')
    run.attack(a.foe(2), u)
    expect(skillBeats(run, 'sk_dd5_react')).toHaveLength(1)
    // a1 的第 2 回合結束：冷卻 1 用完
    advance(run)
    expect(cooldownOf(u, 'sk_dd5_react')).toBeNull()
    run.attack(a.foe(1), u)
    expect(skillBeats(run, 'sk_dd5_react')).toHaveLength(2)
  })

  it('「2442」只在這一場：新的一場從頭算', () => {
    const a = world()
    const run = a.run(dice())
    use(a, run, a.ally(1), 'sk_dd5_cd')
    expect(cooldownOf(a.ally(1), 'sk_dd5_cd')).not.toBeNull()
    const b = world()
    expect(cooldownOf(b.ally(1), 'sk_dd5_cd')).toBeNull()
    expect(blocksOf(b, b.run(dice()), b.ally(1), 'sk_dd5_cd')).toEqual([])
  })
})

// ---- 2443 ----

describe('2443 縮短冷卻 cooldown_cut', () => {
  it('「2443」被動的 cooldown_cut（tags 是技能 id）：用的那一刻扣；最少 0 就不進冷卻', () => {
    const a = world()
    const run = a.run(dice())
    until(run, 'a2')
    const u = a.ally(2)
    use(a, run, u, 'sk_dd5_cd2')
    expect(cooldownOf(u, 'sk_dd5_cd2')).toEqual({ left: 1, skip: true })
    use(a, run, u, 'sk_dd5_cd')
    expect(cooldownOf(u, 'sk_dd5_cd')).toBeNull()
    expect(blocksOf(a, run, u, 'sk_dd5_cd')).toEqual([])
    // 沒有這個被動的 a1：照寫的冷卻
    expect(FEATURE_MOD_KINDS).toContain('cooldown_cut')
  })
})

// ---- 2444 ----

describe('2444 目標的生命與感載比例 needs', () => {
  it('「2444」hp_max_pct、hp_min_pct、load_max_pct、load_min_pct：now × 100 對上限 × X；原因句帶現在的數字', () => {
    const a = world()
    const run = a.run(dice())
    const t = a.foe(1)
    const n = t.name
    expect(needsBlocks(run, t, { hp_max_pct: 30 })).toEqual([`${n}的生命要在 30% 以下才能用（現在 100／100）。`])
    t.hp!.now = 30
    expect(needsBlocks(run, t, { hp_max_pct: 30 })).toEqual([])
    expect(needsBlocks(run, t, { hp_min_pct: 50 })).toEqual([`${n}的生命要在 50% 以上才能用（現在 30／100）。`])
    expect(needsBlocks(run, t, { hp_min_pct: 30 })).toEqual([])
    const max = t.load!.max
    expect(needsBlocks(run, t, { load_min_pct: 50 })).toEqual([`${n}的感載要在 50% 以上才能用（現在 0／${max}）。`])
    expect(needsBlocks(run, t, { load_max_pct: 0 })).toEqual([])
    t.load!.now = max
    expect(needsBlocks(run, t, { load_min_pct: 50 })).toEqual([])
    expect(needsBlocks(run, t, { load_max_pct: 99 })).toEqual([`${n}的感載要在 99% 以下才能用（現在 ${max}／${max}）。`])
    // 沒有那一條軌的人不成立
    const bare = { ...t, load: undefined, hp: undefined } as unknown as BattleUnit
    expect(needsBlocks(run, bare, { load_max_pct: 100 })).toEqual([`${n}沒有感載（沒有橋）。`])
    expect(needsBlocks(run, bare, { hp_min_pct: 0 })).toEqual([`${n}沒有生命值。`])
  })

  it('「2444」技能的目標灰掉與「低於 30% 的雜兵直接投降」', () => {
    const a = world()
    const run = a.run(dice())
    const u = a.ally(1)
    const f = a.foe(1)
    const opt = () => a.k.battle.getAction('sk_dd5_finish')!.targets!(run, u).find((o) => 'unit' in o.target && o.target.unit === 'f1')!
    expect(opt().blocks).toEqual([`${f.name}的生命要在 30% 以下才能用（現在 100／100）。`])
    f.hp!.now = 29
    expect(opt().blocks).toEqual([])
    use(a, run, u, 'sk_dd5_finish')
    expect(f.out).toBe('surrendered')
  })

  it('「2444」格式：0～100 的整數；同一軌 min 比 max 大擋；內海欄擋生命的比例', () => {
    const k = fmtKernel()
    expect(problems(k, sk('sk_ok', { use: { ap: 1 }, meat: { ...MARK, needs: { hp_max_pct: 0, hp_min_pct: 0, load_max_pct: 100, load_min_pct: 20 } } }))).toBe('')
    expect(problems(k, sk('sk_bad', { use: { ap: 1 }, meat: { ...MARK, needs: { hp_max_pct: 101 } } }))).toContain('hp_max_pct 要是 0～100 的整數')
    expect(problems(k, sk('sk_bad', { use: { ap: 1 }, meat: { ...MARK, needs: { load_min_pct: 2.5 } } }))).toContain('load_min_pct 要是 0～100 的整數')
    expect(problems(k, sk('sk_bad', { use: { ap: 1 }, meat: { ...MARK, needs: { hp_min_pct: 60, hp_max_pct: 30 } } }))).toContain('hp_min_pct 不能比 hp_max_pct 大')
    const net = problems(k, sk('sk_bad', { use: { ap: 1 }, meat: null, net: { ...MARK, needs: { hp_max_pct: 30 } } }))
    expect(net).toContain('hp_max_pct 在內海沒有意義')
    expect(problems(k, sk('sk_ok', { use: { ap: 1 }, meat: null, net: { ...MARK, needs: { load_min_pct: 50 } } }))).not.toContain('在內海沒有意義')
  })
})

// ---- 2445 ----

describe('2445 自己的比例 when、修正的對手 other_*_pct 與 other_status_kind', () => {
  it('「2445」when 的四個鍵看自己；原因句開頭是「自己」', () => {
    const a = world()
    const run = a.run(dice())
    const u = a.ally(1)
    const max = u.hp!.max
    expect(blocksOf(a, run, u, 'sk_dd5_last')).toEqual([`自己的生命要在 25% 以下才能用（現在 ${max}／${max}）。`])
    u.hp!.now = Math.floor(max / 4)
    expect(blocksOf(a, run, u, 'sk_dd5_last')).toEqual([])
    expect(whenBlocks(run, u, { load_min_pct: 10 })).toEqual([`自己的感載要在 10% 以上才能用（現在 0／${u.load!.max}）。`])
  })

  it('「2445」mods 的 when：對手的生命比例、對手帶著某一類狀態、自己的比例；沒有對手時不成立', () => {
    const a = world()
    const run = a.run(dice())
    const u = a.ally(1)
    const f = a.foe(1)
    const mine = (kind: 'damage' | 'hit' | 'evade', other?: BattleUnit) => run.mods(kind, u, other).filter((p) => p.label === 'sk_dd5_exec').map((p) => p.value)
    expect(mine('damage', f)).toEqual([])
    f.hp!.now = 30
    expect(mine('damage', f)).toEqual([2])
    expect(mine('damage')).toEqual([])
    expect(mine('hit', f)).toEqual([])
    run.applyStatus(f, 'bleeding')
    expect(mine('hit', f)).toEqual([1])
    expect(mine('evade')).toEqual([])
    u.hp!.now = Math.floor(u.hp!.max / 2)
    expect(mine('evade')).toEqual([1])
    // 沒有對手：一句「對手的…」
    expect(whenBlocks(run, u, { other_hp_max_pct: 30, other_status_kind: 'dot' })).toEqual(['對手的生命要在 30% 以下才能用。', '對手要帶著任何一種持續傷害類的狀態才能用。'])
  })

  it('「2445」格式：other_ 開頭的只有 mods 與 ai.when；內海欄擋生命的比例', () => {
    const k = fmtKernel()
    const passive = (mods: Rec[], col = 'meat') => sk('sk_p', { kind: 'passive', meat: null, [col]: { mods } })
    expect(problems(k, passive([{ kind: 'damage', value: 2, when: { other_hp_max_pct: 30, other_load_min_pct: 50, other_status_kind: ['dot', 'control'] } }]))).toBe('')
    expect(problems(k, sk('sk_bad', { use: { ap: 1 }, meat: { ...MARK, when: { other_hp_max_pct: 30 } } }))).toContain('other_hp_max_pct')
    expect(problems(k, passive([{ kind: 'damage', value: 2, when: { other_status_kind: 'poison' } }]))).toContain('「poison」不是狀態的種類')
    expect(problems(k, passive([{ kind: 'damage', value: 2, when: { other_status_kind: [] } }]))).toContain('至少要寫一類')
    expect(problems(k, passive([{ kind: 'damage', value: 2, when: { other_hp_max_pct: 30 } }], 'net'))).toContain('other_hp_max_pct 在內海沒有意義')
    expect(problems(k, passive([{ kind: 'damage', value: 2, when: { other_load_max_pct: 30 } }], 'net'))).toBe('')
  })
})

// ---- 2446 ----

describe('2446 核心的狀態選擇子', () => {
  it('「2446」五種 kind ＋ 推導的 dot；dot＝回合開始扣生命、擲骰扣生命或加感載', () => {
    expect([...BATTLE_STATUS_KINDS]).toEqual(['control', 'debuff', 'buff', 'wound', 'mark'])
    expect([...STATUS_DERIVED_KINDS]).toEqual(['dot'])
    expect([...STATUS_SELECTORS]).toEqual([...BATTLE_STATUS_KINDS, 'dot'])
    expect(STATUS_KIND_NAMES).toEqual({ control: '控制', debuff: '減益', buff: '增益', wound: '傷勢', mark: '標記', dot: '持續傷害' })
    const a = world()
    const run = a.run(dice())
    const r = (id: string) => run.statusRule(id)
    expect(statusMatches(r('bleeding'), 'dot')).toBe(true)
    expect(statusMatches(r('burning'), 'dot')).toBe(true)
    expect(statusMatches(r('tst_static'), 'dot')).toBe(true)
    expect(statusMatches(r('dazed'), 'dot')).toBe(false)
    expect(statusMatches(r('dazed'), 'wound')).toBe(true)
    expect(statusMatches(r('frozen'), 'control')).toBe(true)
    expect(statusMatches(r('frozen'), 'debuff')).toBe(false)
    expect(statusSelectorProblem('dot')).toBeNull()
    // M7-DD1 之後另外收 tag:<字>（狀態的 tags），原因句多一段
    expect(statusSelectorProblem('poison')).toBe('「poison」不是狀態的種類（可以寫：control、debuff、buff、wound、mark、dot，或 tag:<狀態的 tags 裡的字>）')
    const f = a.foe(1)
    for (const s of ['bleeding', 'dazed', 'marked', 'tst_static']) run.applyStatus(f, s)
    expect(unitStatusesOf(a.k.content, f, 'dot').map((s) => s.id)).toEqual(['bleeding', 'tst_static'])
    expect(unitStatusesOf(a.k.content, f, 'mark').map((s) => s.id)).toEqual(['marked'])
  })

  it('「2446」battle_status 的 kind 照 BATTLE_STATUS_KINDS 檢查（dot 不是可以寫的 kind）', () => {
    const k = fmtKernel()
    const st = (kind: string) => ({ id: 'x', name: 'x', desc: 'x。', until: 'battle_end', kind })
    for (const kind of BATTLE_STATUS_KINDS) expect(k.content.validate('battle_status', [st(kind)])).toEqual([])
    expect(k.content.validate('battle_status', [st('dot')]).join()).toContain('kind')
  })
})

// ---- 2447 ----

describe('2447 needs.status_kind', () => {
  it('「2447」帶著其中任何一類就算；原因句列出每一類', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    expect(needsBlocks(run, f, { status_kind: 'dot' })).toEqual([`${f.name}要帶著任何一種持續傷害類的狀態才能用。`])
    expect(needsBlocks(run, f, { status_kind: ['dot', 'control'] })).toEqual([`${f.name}要帶著任何一種持續傷害或控制類的狀態才能用。`])
    run.applyStatus(f, 'frozen')
    expect(needsBlocks(run, f, { status_kind: ['dot', 'control'] })).toEqual([])
    expect(needsBlocks(run, f, { status_kind: 'dot' })).toHaveLength(1)
    run.applyStatus(f, 'burning')
    expect(needsBlocks(run, f, { status_kind: 'dot' })).toEqual([])
    // 技能的目標
    const opt = (id: string) => a.k.battle.getAction('sk_dd5_prey')!.targets!(run, a.ally(1)).find((o) => 'unit' in o.target && o.target.unit === id)!
    expect(opt('f1').blocks).toEqual([])
    expect(opt('f2').blocks).toEqual([`${a.foe(2).name}要帶著任何一種持續傷害或控制類的狀態才能用。`])
  })

  it('「2447」branch 的 needs 也讀得到', () => {
    const a = world()
    const run = a.run(dice())
    run.applyStatus(a.foe(2), 'bleeding')
    const br = { op: 'branch', needs: { status_kind: 'dot' }, do: [{ op: 'status', status: 'marked' }], else: [{ op: 'status', status: 'suppressed' }] }
    for (const t of ['f1', 'f2']) run.effects([br], { user: a.ally(1), target: { unit: t }, source: { kind: 'ability', id: 'sk_x', name: '測試技能' }, n: { tier: 1 } })
    expect(ids(a.foe(1))).toEqual(['suppressed'])
    expect(ids(a.foe(2))).toEqual(['bleeding', 'marked'])
    expect(a.k.battle.effectProblems([{ ...br, needs: { status_kind: 'poison' } }]).join()).toContain('「poison」不是狀態的種類')
  })
})

// ---- 2448 ----

describe('2448 unstatus 的 kinds 收 dot', () => {
  it('「2448」解除任何持續傷害（count 照舊，預設 1）', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    for (const s of ['dazed', 'bleeding', 'marked', 'burning']) run.applyStatus(f, s)
    const fx = (e: Rec) => run.effects([e], { user: a.ally(1), target: { unit: 'f1' }, source: { kind: 'ability', id: 'sk_x', name: '測試技能' }, n: { tier: 1 } })
    fx({ op: 'unstatus', kinds: ['dot'] })
    expect(ids(f)).toEqual(['dazed', 'marked', 'burning'])
    fx({ op: 'unstatus', kinds: ['dot'], count: 9 })
    expect(ids(f)).toEqual(['dazed', 'marked'])
    expect(a.k.battle.effectProblems([{ op: 'unstatus', kinds: ['dot', 'control'] }])).toEqual([])
    expect(a.k.battle.effectProblems([{ op: 'unstatus', kinds: ['poison'] }]).join()).toContain('kinds')
  })
})

// ---- 2449 ----

describe('2449 order 的格式', () => {
  it('「2449」with 與 to 只寫一個、至少一個；act_next 只和 with；to 只收 last', () => {
    const a = world()
    const p = (e: Rec) => a.k.battle.effectProblems([{ op: 'order', ...e }]).join('\n')
    expect(p({ to: 'last' })).toBe('')
    expect(p({ with: 'pick', act_next: true })).toBe('')
    expect(p({})).not.toBe('')
    expect(p({ with: 'pick', to: 'last' })).toContain('with、to：只能寫一個')
    expect(p({ to: 'last', act_next: true })).toContain('act_next：只有 with（對調）用')
    expect(p({ to: 'first' })).toContain('to')
  })
})

// ---- 2450 ----

describe('2450 延後到這一輪最後：還沒動過的', () => {
  it('「2450」排到最後、這一輪最後才動；輪末放回原來的位置', () => {
    const a = world()
    const run = a.run(dice())
    const b = run.battle
    expect(b.order).toEqual(['a1', 'a2', 'f1', 'f2'])
    expect(run.delayToEnd(a.foe(1))).toBe(true)
    expect(b.order).toEqual(['a1', 'a2', 'f2', 'f1'])
    expect(b.delayed).toEqual([{ unit: 'f1', round: 1, prev: 'a2' }])
    expect(run.beats.at(-1)!.text).toContain(`${a.foe(1).name}`)
    expect(run.beats.at(-1)!.text).toMatch(/ 被延後到這一輪最後。$/)
    expect(run.beats.at(-1)!.data).toEqual({ unit: 'f1', delay: 'now' })
    const seen: string[] = []
    for (let i = 0; i < 4; i++) {
      advance(run)
      seen.push(b.acting!)
    }
    expect(seen).toEqual(['a2', 'f2', 'f1', 'a1'])
    expect(b.round).toBe(2)
    expect(b.order).toEqual(['a1', 'a2', 'f1', 'f2'])
    expect(b.delayed).toBeUndefined()
  })

  it('「2450」同一輪延後好幾個人：倒著放回，原本的相對順序不變；效果 order { to: last } 走同一條', () => {
    const a = world()
    const run = a.run(dice())
    const b = run.battle
    use(a, run, a.ally(1), 'sk_dd5_delay', 'f1')
    run.effects([{ op: 'order', to: 'last' }], { user: a.ally(1), target: { unit: 'a2' }, source: { kind: 'ability', id: 'sk_x', name: '測試技能' }, n: { tier: 1 } })
    expect(b.order).toEqual(['a1', 'f2', 'f1', 'a2'])
    expect(b.delayed).toEqual([{ unit: 'f1', round: 1, prev: 'a2' }, { unit: 'a2', round: 1, prev: 'a1' }])
    advance(run)
    until(run, 'a1')
    expect(b.round).toBe(2)
    expect(b.order).toEqual(['a1', 'a2', 'f1', 'f2'])
    expect(b.delayed).toBeUndefined()
  })

  it('「2450」延後之前排在他前面的人不在順序裡了：照先攻插回去', () => {
    const a = world()
    const run = a.run(dice())
    const b = run.battle
    run.delayToEnd(a.foe(1))
    b.order.splice(b.order.indexOf('a2'), 1)
    run.settleDelays()
    expect(b.order).toEqual(['a1', 'f1', 'f2'])
    expect(b.delayed).toBeUndefined()
  })
})

// ---- 2451 ----

describe('2451 延後到這一輪最後：已經動過或正在動的', () => {
  it('「2451」下一輪排最後；那一輪結束放回；已經延後的不重複', () => {
    const a = world()
    const run = a.run(dice())
    const b = run.battle
    expect(run.delayToEnd(a.ally(1))).toBe(true)
    expect(b.order).toEqual(['a1', 'a2', 'f1', 'f2'])
    expect(b.delayed).toEqual([{ unit: 'a1', round: 2 }])
    expect(run.beats.at(-1)!.data).toEqual({ unit: 'a1', delay: 'next' })
    const n = run.beats.length
    expect(run.delayToEnd(a.ally(1))).toBe(false)
    expect(run.beats.length).toBe(n)
    until(run, 'a2')
    // a2 正在動：一樣排到下一輪
    expect(run.delayToEnd(a.ally(2))).toBe(true)
    until(run, 'f2')
    advance(run)
    expect(b.round).toBe(2)
    expect(b.order).toEqual(['f1', 'f2', 'a1', 'a2'])
    // 依序移到最後（prev 是移的那一刻排在他前面的人），放回時倒著做
    expect(b.delayed).toEqual([{ unit: 'a1', round: 2, prev: null }, { unit: 'a2', round: 2, prev: null }])
    expect(b.acting).toBe('f1')
    expect(run.delayToEnd(a.ally(1))).toBe(false)
    until(run, 'a2')
    advance(run)
    expect(b.round).toBe(3)
    expect(b.order).toEqual(['a1', 'a2', 'f1', 'f2'])
    expect(b.delayed).toBeUndefined()
    expect(b.acting).toBe('a1')
  })

  it('「2451」退出的人不延後，不記拍', () => {
    const a = world()
    const run = a.run(dice())
    a.foe(2).out = 'down'
    const n = run.beats.length
    expect(run.delayToEnd(a.foe(2))).toBe(false)
    expect(run.beats.length).toBe(n)
    expect(run.battle.delayed).toBeUndefined()
    expect(beatsWith(run, 'delay')).toEqual([])
  })
})

// ---- 2452 ----

describe('2452 存檔檢查 battle.delayed', () => {
  it('「2452」陣列、單位、不重複、round、prev', () => {
    const a = world()
    const p = (delayed: unknown) => battleProblems({ ...clone(a.battle), delayed }).filter((m) => m.startsWith('delayed'))
    expect(p([{ unit: 'f1', round: 1, prev: 'a2' }, { unit: 'a1', round: 2 }, { unit: 'a2', round: 2, prev: null }])).toEqual([])
    expect(p('f1')).toEqual(['delayed 要是 { unit, round, prev? } 的陣列'])
    expect(p([{ unit: 'zz', round: 1 }])).toEqual(['delayed：zz 不是這場戰鬥的單位'])
    expect(p([{ unit: 'f1', round: 1 }, { unit: 'f1', round: 2 }])).toEqual(['delayed：f1 重複了'])
    expect(p([{ unit: 'f1', round: 0 }])).toEqual(['delayed：f1 的 round 要是 1 以上的整數'])
    expect(p([{ unit: 'f1', round: 1, prev: 'zz' }])).toEqual(['delayed：f1 的 prev 要是這場戰鬥的單位或 null'])
  })
})

// ---- 2453 ----

describe('2453 欄位表跟著', { tags: ['code'] }, () => {
  const read = (path: string): Rec => JSON.parse(readFileSync(fileURLToPath(new URL(`../../data/schemas/${path}`, import.meta.url)), 'utf8'))
  it('「2453」ability.json、order.json、unstatus.json、buff.json', () => {
    const ab = read('ability.json')
    expect(ab.properties.use.properties.cooldown).toBeDefined()
    expect(ab.$defs.useSet.properties.cooldown).toBeDefined()
    for (const key of ['hp_max_pct', 'hp_min_pct', 'load_max_pct', 'load_min_pct', 'status_kind']) expect(ab.$defs.needs.properties[key], key).toBeDefined()
    for (const key of ['hp_max_pct', 'hp_min_pct', 'load_max_pct', 'load_min_pct', 'other_hp_max_pct', 'other_hp_min_pct', 'other_load_max_pct', 'other_load_min_pct', 'other_status_kind']) {
      expect(ab.$defs.when.properties[key], key).toBeDefined()
    }
    const order = read('params/battle/order.json')
    expect(order.properties.to.enum).toEqual(['last'])
    expect(JSON.stringify(read('params/battle/unstatus.json'))).toContain('"dot"')
    expect(JSON.stringify(read('params/battle/buff.json'))).toContain('"cooldown_cut"')
  })
})
