// M6-mech：兩邊共用的機甲規則（dev/work/M6-mech.md；COMBAT_SYSTEM 9.3、9.4 節；ENEMIES 11.1、11.2 節；ITEMS 14.1、14.2、14.4 節；DATA 7.6 節；dev/adr/0021 第二節、W1～W6、W13、W83）。
// 內容用測試自帶的最小假資料（兩筆以上的骨架、三把機甲武器），單位的 ext.mech_ready 直接寫；機體的容器（掛上、拿下、溢出、回灌、停機、開艙）是核心的，核心的測試在 tests/core/hull-m6.test.ts。

import { describe, expect, it } from 'vitest'
import type { BattleInput, BattleRun, BattleUnit, ContentPack, Kernel } from '../../src'
import { BattleBlocked, HULL_FIST_ID, attrMod, battleOptions, beginTurn, performAction, startRound } from '../../src'
import { allFeatures } from '../../src/features'
import { combatFeature } from '../../src/features/combat'
import { DEFAULT_MECH_RULES, MECH_WEAPON_TRAITS, mechFeature, mechRules, mechView } from '../../src/features/mech'
import { frameProblems, ruleProblems, weaponProblems } from '../../src/features/mech/model'
import { TEST_ACTIONS, TEST_COMBAT, enemyUnit, fixDice, makeBattleGame, playOut, testWeapon } from '../../src/testkit'
import { arena, duel, foe, one } from '../helpers/battle'
import type { Arena } from '../helpers/battle'

// ---- 假資料：兩筆骨架（外加幾筆變化）、三把機甲武器 ----

const GUN = { id: 'mw_gun', name: '雙聯機槍', class: 'lmg', grade: 1, dice: 4, type: 'physical', range: [1, 6], mag: 4, cover_mult: 1, traits: ['sweep'] }
const BLADE = { id: 'mw_blade', name: '刃臂', class: 'melee', grade: 1, dice: 4, type: 'physical', range: [1, 1], cover_mult: 0, traits: ['melee', 'pierce', 'push2'] }
const CANNON = { id: 'mw_cannon', name: '主砲', class: 'heavy', grade: 1, dice: 8, type: 'thermal', range: [3, 7], mag: 1, cover_mult: 2, traits: ['blast', 'charge'], ap: 2 }
const STD = { id: 'mf_std_1', name: '標準機', grade: 1, durability: 33, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 2, 1], backlash: [10, 20, 30, 50], stock: ['mw_gun', 'mw_blade'] }
const MUSTANG = { id: 'mf_mustang_3', name: '野馬', grade: 3, durability: 54, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 3, 1], backlash: [5, 15, 25, null], sync_cap: 'pilot-1', stock: ['mw_gun', 'mw_cannon'] }
const GUNNER = { id: 'mf_cannon_1', name: '砲擊機', grade: 1, durability: 40, armor_bonus: 3, ap_bonus: 2, duration: '2+sync+1', hardpoints: [2, 2, 1], backlash: [10, 20, 30, 50], stock: ['mw_gun', 'mw_cannon'] }
const LOWAP = { id: 'mf_lowap_1', name: '重型機', grade: 1, durability: 40, armor_bonus: 4, ap_bonus: 0, duration: 4, hardpoints: [1, 1, 1], backlash: [10, 20, 30, 50], stock: ['mw_gun'] }
const P1 = { id: 'mf_p1_1', name: '低一檔機', grade: 1, durability: 40, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [1, 1, 1], backlash: [10, 20, 30, 50], sync_cap: 'pilot-1', stock: ['mw_gun'] }
const BARE = { id: 'mf_bare_1', name: '空骨架', grade: 1, durability: 30, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [0, 1, 1], backlash: [10, 20, 30, 50], stock: [] }

const PACK: ContentPack = {
  id: 'mech_test',
  content: {
    mech_weapon: [GUN, BLADE, CANNON],
    mech_frame: [STD, MUSTANG, GUNNER, LOWAP, P1, BARE],
  },
}

const ready = (o: Record<string, unknown> = {}) => ({ frame: 'mf_std_1', grade: 1, sync: 3, source: 'own', ...o })
/** 一個帶機甲的機師（我方）：反應 15、操縱 3、同步 3。 */
const pilot = (o: Record<string, unknown> = {}, i = 1, mech: Record<string, unknown> = {}) => one({ skills: { firearms: 2, piloting: 3, sync: 3 }, ext: { mech_ready: ready(mech) }, ...o }, i)

/** 一場不經過提交的戰鬥：現實戰鬥的測試用行動加 mech；內容載入 PACK。 */
function mechArena(allies: unknown[] = [pilot()], foes: unknown[] = [foe('elite', { armor: 0, dmgMult: { hp: 1, load: 1 } })], more: Parameters<typeof duel>[3] = {}, prepare: (k: Kernel) => void = () => {}): Arena & { log: { end: Array<{ unit: string; why: string; left: number }>; hit: Array<{ unit: string; part?: string; crit: boolean; type: string }> } } {
  const log = { end: [] as Array<{ unit: string; why: string; left: number }>, hit: [] as Array<{ unit: string; part?: string; crit: boolean; type: string }> }
  const a = arena(duel(allies, foes, { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, more), [TEST_COMBAT, mechFeature], (k) => {
    prepare(k)
    k.battle.on('hull.end', 'test', ({ unit, why, hull }) => { log.end.push({ unit: unit.id, why, left: hull.hp.now }) })
    k.battle.on('hull.hit', 'test', ({ unit, part, crit, type }) => { log.hit.push({ unit: unit.id, ...(part !== undefined ? { part } : {}), crit, type }) })
  })
  a.k.content.loadPack(PACK)
  return Object.assign(a, { log })
}

const def = (a: Arena, id: string) => a.k.battle.getAction(id)!
/** 照一般的規則做一個行動（花行動點、發 action.done）。 */
function act(a: Arena, u: BattleUnit, id: string, input: Partial<BattleInput> = {}, run: BattleRun = a.run()): BattleRun {
  const d = def(a, id)
  performAction(run, u, d, input.target ?? null, { action: id, ...input })
  return run
}
const activate = (a: Arena, u: BattleUnit): BattleRun => act(a, u, 'mech.activate')
const sum = (parts: Array<{ value: number }>): number => parts.reduce((s, p) => s + p.value, 0)
const blocksOf = (a: Arena, u: BattleUnit, id: string): string[] => def(a, id).blocks?.(a.run(), u) ?? []
/** 這一輪有多久（直接把輪數往後撥，再發 round.start）。 */
function nextRound(a: Arena): BattleRun {
  a.battle.round += 1
  const run = a.run()
  startRound(run)
  return run
}

describe('內容：骨架、機甲武器與規則表的格式', () => {
  it('骨架與武器的欄位、特性封閉；規則表的數字有範圍', () => {
    expect(frameProblems(STD as never)).toEqual([])
    expect(frameProblems(MUSTANG as never)).toEqual([])
    expect(frameProblems({ ...STD, grade: 6 }).join()).toMatch(/grade/)
    expect(frameProblems({ ...STD, duration: 'sync+2' }).join()).toMatch(/duration/)
    expect(frameProblems({ ...STD, backlash: [10, 20, 30] }).join()).toMatch(/backlash/)
    expect(frameProblems({ ...STD, backlash: [null, null, null, null] }).join()).toMatch(/每一檔都是 null/)
    expect(frameProblems({ ...STD, sync_cap: 'pilot-2' }).join()).toMatch(/sync_cap/)
    expect(frameProblems({ ...STD, color: 'red' }).join()).toMatch(/color：沒有這個欄位/)
    expect(frameProblems({ ...STD, traits: [{ id: 'tough', per_battle: 1 }, { unhackable_frame: true }, 'show'] })).toEqual([])
    expect(weaponProblems(CANNON as never)).toEqual([])
    expect(weaponProblems({ ...CANNON, traits: ['blast', 'laser'] }).join()).toMatch(/laser/)
    expect(weaponProblems({ ...CANNON, type: 'plasma' }).join()).toMatch(/type/)
    expect(weaponProblems({ ...CANNON, range: [5, 3] }).join()).toMatch(/range/)
    expect([...MECH_WEAPON_TRAITS]).toEqual(['melee', 'blast', 'push', 'push2', 'pierce', 'charge', 'sweep', 'burn', 'lockable'])
    expect(ruleProblems({ id: 'default', armor_cap: 8, part: { leg: 1 } })).toEqual([])
    expect(ruleProblems({ id: 'default', activate_ap: 9 }).join()).toMatch(/activate_ap/)
    expect(ruleProblems({ id: 'default', backlash_min: 80, backlash_max: 20 }).join()).toMatch(/backlash_min/)
    expect(ruleProblems({ id: 'default', hatch_dc: [1, 2] }).join()).toMatch(/hatch_dc/)
    expect(ruleProblems({ id: 'default', color: 1 }).join()).toMatch(/color/)
  })

  it('壞的骨架整批載不進去；骨架的 stock 指到不存在的武器被引用檢查找出來；規則表後載入的取代預設', () => {
    const a = mechArena()
    expect(() => a.k.content.load('mech_frame', [{ ...STD, id: 'bad', durability: 0 }])).toThrow()
    a.k.content.load('mech_frame', [{ ...STD, id: 'lost_stock', stock: ['mw_nothing'] }])
    expect(a.k.content.checkRefs().join()).toMatch(/mw_nothing/)
    expect(mechRules(a.k)).toEqual(DEFAULT_MECH_RULES)
    a.k.content.load('mech_rule', [{ id: 'default', armor_cap: 5, activate_ap: 2, part: { sensor_hit: -2 } }])
    expect(mechRules(a.k)).toMatchObject({ armor_cap: 5, activate_ap: 2, break_load: 15, part: { leg: 1, sensor: 0, sensor_hit: -2 } })
  })
})

describe('啟動：五個條件、成功後的數字、每場一次、名額', () => {
  it('同步不夠、這一場啟動過了、機體是 0、己方已有兩具、這裡太窄：各自擋下，原因是完整的句子', () => {
    const a = mechArena([pilot({}, 1, { grade: 4, sync: 3 }), pilot({}, 2, { durability_now: 0 }), pilot({}, 3)])
    const [p1, p2, p3] = [a.ally(1), a.ally(2), a.ally(3)]
    expect(blocksOf(a, p1, 'mech.activate')).toEqual(['同步不夠：要 4，你是 3。'])
    expect(blocksOf(a, p2, 'mech.activate')).toEqual(['機甲損毀了，要大修。'])
    expect(blocksOf(a, p3, 'mech.activate')).toEqual([])
    // 一次說清楚所有沒夠的：每個條件一句
    const both = mechArena([pilot({}, 1, { grade: 4, sync: 2, durability_now: 0 })])
    expect(blocksOf(both, both.ally(1), 'mech.activate')).toEqual(['同步不夠：要 4，你是 2。', '機甲損毀了，要大修。'])
    // 擋下的照樣不能做
    expect(() => act(a, p1, 'mech.activate')).toThrow(BattleBlocked)
    expect(p1.hull).toBeUndefined()
    // 這場已經啟動過（手動解除之後也不行）
    activate(a, p3)
    expect(p3.hull).toBeDefined()
    expect(blocksOf(a, p3, 'mech.activate')).toEqual(['這一場已經啟動過了。'])
    act(a, p3, 'mech.release')
    expect(p3.hull).toBeUndefined()
    expect(blocksOf(a, p3, 'mech.activate')).toEqual(['這一場已經啟動過了。'])
    // 太窄：origin.ext.narrow
    const narrow = mechArena([pilot()], undefined, { origin: { escapable: true, ext: { narrow: true } } })
    expect(blocksOf(narrow, narrow.ally(1), 'mech.activate')).toEqual(['這裡太窄，機甲進不來。'])
    // 沒有準備好的機甲沒有這個行動（has）
    const none = mechArena([one()])
    expect(def(none, 'mech.activate').has!(none.run(), none.ally(1))).toBe(false)
    expect(def(a, 'mech.activate').has!(a.run(), p1)).toBe(true)
  })

  it('己方第三具被擋（原因寫「兩具」）、其中一具解除之後名額釋放；敵方不受己方的名額管', () => {
    const a = mechArena([pilot({}, 1), pilot({}, 2), pilot({}, 3)], [foe('elite', { ext: { mech_ready: ready({ source: 'enemy' }) } }), foe('elite', { ext: { mech_ready: ready({ source: 'enemy' }) } }), foe('elite', { ext: { mech_ready: ready({ source: 'enemy' }) } })])
    const [p1, p2, p3] = [a.ally(1), a.ally(2), a.ally(3)]
    activate(a, p1)
    activate(a, p2)
    expect(blocksOf(a, p3, 'mech.activate')).toEqual(['場上已有兩具己方機甲。'])
    expect(() => act(a, p3, 'mech.activate')).toThrow(/場上已有兩具己方機甲/)
    // 敵方三具都開得了
    for (const i of [1, 2, 3]) {
      expect(blocksOf(a, a.foe(i), 'mech.activate')).toEqual([])
      activate(a, a.foe(i))
      expect(a.foe(i).hull?.owner).toBe('mech')
    }
    // 己方一具解除之後，第三位可以開（那一具這一場不能再開）
    act(a, p1, 'mech.release')
    expect(blocksOf(a, p3, 'mech.activate')).toEqual([])
    expect(blocksOf(a, p1, 'mech.activate')).toEqual(['這一場已經啟動過了。'])
  })

  it('成功：機體耐久、護甲（含上限 8）、行動點、回合數（2+sync、重損 −1）、武器、回灌（標準檔）逐項對', () => {
    const a = mechArena([pilot({ armor: 2 })])
    const u = a.ally(1)
    const originalWeapons = structuredClone(u.weapons)
    const ap = u.ap.now
    const run = activate(a, u)
    expect(u.ap.now).toBe(ap - 3)
    expect(u.hull).toMatchObject({ id: 'mf_std_1', name: '標準機', hp: { now: 33, max: 33 }, armor: 4, ap: 2, turns: 5, backlash: 0.2, tags: ['machine', 'hull'], links: 2, owner: 'mech', ext: { gear: 'standard', grade: 1, frame: 'mf_std_1' } })
    expect(u.hull!.track ?? 'hp').toBe('hp')
    expect(u.weapons.map((w) => w.id)).toEqual(['mw_gun', 'mw_blade'])
    expect(u.wield).toBe(0)
    expect(u.ext.mech).toMatchObject({ used: true, gear: 'standard', parts: {} })
    expect(run.beats.some((b) => b.tag === 'hull' && b.data?.mount === true)).toBe(true)
    // 護甲上限 8：本人 6 → 只能再加 2
    const high = mechArena([pilot({ armor: 6 })])
    activate(high, high.ally(1))
    expect(high.ally(1).hull!.armor).toBe(2)
    const capped = mechArena([pilot({ armor: 9 })])
    activate(capped, capped.ally(1))
    expect(capped.ally(1).hull!.armor).toBe(0)
    // 重損（耐久不到上限一半）：持續 −1；上限修正 max_cut 是負的；沒寫 durability_now 是滿
    const heavy = mechArena([pilot({}, 1, { durability_now: 13, max_cut: -5 })])
    activate(heavy, heavy.ally(1))
    expect(heavy.ally(1).hull).toMatchObject({ hp: { now: 13, max: 28 }, turns: 4 })
    // 剛好一半以上（17 ÷ 33 不到一半的是 16）：不算重損
    const half = mechArena([pilot({}, 1, { durability_now: 17 })])
    activate(half, half.ally(1))
    expect(half.ally(1).hull).toMatchObject({ hp: { now: 17, max: 33 }, turns: 5 })
    const edge = mechArena([pilot({}, 1, { durability_now: 16 })])
    activate(edge, edge.ally(1))
    expect(edge.ally(1).hull).toMatchObject({ hp: { now: 16, max: 33 }, turns: 4 })
    // 持續的寫法：2+sync+1、整數
    const gunner = mechArena([pilot({}, 1, { frame: 'mf_cannon_1', sync: 2 })])
    activate(gunner, gunner.ally(1))
    expect(gunner.ally(1).hull!.turns).toBe(5)
    const fixed = mechArena([pilot({}, 1, { frame: 'mf_lowap_1', sync: 3 })])
    activate(fixed, fixed.ally(1))
    expect(fixed.ally(1).hull).toMatchObject({ turns: 4, ap: 0 })
    // 拿下之後換回原本的武器
    act(a, u, 'mech.release')
    expect(u.weapons).toEqual(originalWeapons)
  })

  it('武器：mech_ready.weapons 蓋掉骨架的 stock、超過武器掛點的不要；沒有武器是拳頭；查不到的武器擋下啟動', () => {
    const a = mechArena([pilot({}, 1, { weapons: ['mw_cannon', 'mw_gun', 'mw_blade'] }), pilot({}, 2, { frame: 'mf_bare_1' }), pilot({}, 3, { weapons: ['mw_gun', 'mw_gun'] }), pilot({}, 4, { weapons: ['mw_nothing'] })])
    activate(a, a.ally(1))
    expect(a.ally(1).weapons.map((w) => w.id)).toEqual(['mw_cannon', 'mw_gun'])
    activate(a, a.ally(2))
    expect(a.ally(2).weapons).toHaveLength(1)
    expect(a.ally(2).weapons[0]).toMatchObject({ id: HULL_FIST_ID, class: 'melee', dice: 2, type: 'physical', range: [1, 1], attr: 'reflex', skill: 'piloting' })
    // 同一把掛兩次：id 加序號
    const b = mechArena([pilot({}, 1, { weapons: ['mw_gun', 'mw_gun'] })])
    activate(b, b.ally(1))
    expect(b.ally(1).weapons.map((w) => w.id)).toEqual(['mw_gun', 'mw_gun@2'])
    expect(blocksOf(a, a.ally(4), 'mech.activate')).toContain('查不到機甲武器「mw_nothing」。')
    const alone = mechArena([pilot({}, 1, { weapons: ['mw_nothing'] })])
    expect(blocksOf(alone, alone.ally(1), 'mech.activate')).toEqual(['查不到機甲武器「mw_nothing」。'])
    expect(() => act(alone, alone.ally(1), 'mech.activate')).toThrow(/查不到機甲武器/)
  })

  it('衍生數值 mech_hull_bonus、mech_turns_bonus、mech_backlash_pct 有人加就算進去（有角色的單位）；沒有角色的單位不受影響', () => {
    const a = mechArena([pilot(), pilot({}, 2)], undefined, {}, (k) => {
      k.stats.addStatProvider('mech_hull_bonus', 'test', () => [{ label: '板材', value: 7, source: 'test' }])
      k.stats.addStatProvider('mech_turns_bonus', 'test', () => [{ label: '整備', value: 1, source: 'test' }])
      k.stats.addStatProvider('mech_backlash_pct', 'test', () => [{ label: '減壓閥', value: -5, source: 'test' }])
    })
    expect(a.k.stats.hasStat('mech_hull_bonus')).toBe(true)
    const actor = Object.keys(a.state.actors)[0]!
    a.ally(1).actor = actor
    activate(a, a.ally(1))
    activate(a, a.ally(2))
    expect(a.ally(1).hull).toMatchObject({ hp: { now: 40, max: 40 }, turns: 6, backlash: 0.15 })
    expect(a.ally(2).hull).toMatchObject({ hp: { now: 33, max: 33 }, turns: 5, backlash: 0.2 })
  })

  it('規則表蓋掉預設：啟動的行動點、護甲上限', () => {
    const a = mechArena([pilot({ armor: 2 })], undefined, {}, (k) => k.content.load('mech_rule', [{ id: 'default', activate_ap: 2, armor_cap: 5 }]))
    // prepare 在 loadPack 之前：規則表要在 PACK 之後載入
    a.k.content.load('mech_rule', [{ id: 'default', activate_ap: 2, armor_cap: 5 }], { replace: true })
    const u = a.ally(1)
    expect(def(a, 'mech.activate').cost(a.run(), u)).toEqual({ ap: 2 })
    activate(a, u)
    expect(u.hull!.armor).toBe(3)
  })
})

describe('機甲武器的命中用操縱與反應，傷害不加體格（W13）', () => {
  it('命中 ＝ mod(反應) ＋ 操縱；傷害骰照資料、固定傷害 0，體格再高也不加', () => {
    const a = mechArena([pilot({ attrs: { body: 22, reflex: 15, tech: 10, intellect: 10, resolve: 12, charm: 10 }, armor: 2 })], [foe('elite', { armor: 0, evade: 10, hp: { now: 200, max: 200 } })])
    const u = a.ally(1)
    activate(a, u)
    for (const w of u.weapons) expect(w).toMatchObject({ attr: 'reflex', skill: 'piloting', flat: 0, hit: attrMod(15) + 3 })
    expect(u.weapons[0]).toMatchObject({ dice: 4, type: 'physical', range: [1, 6], mag: { now: 4, max: 4 } })
    // 自然 8：命中 8 + 5 = 13 對迴避 10（不是要害）；4 顆骰各 3 → 12，不加體格
    const run = fixDice(a.run(), [8, 3, 3, 3, 3])
    const r = run.attack(u, a.foe(1))
    expect(r).toMatchObject({ hit: true, crit: false, raw: 12 })
    expect(a.foe(1).hp!.now).toBe(200 - r.dealt)
  })
})

describe('換檔：每輪一次、同步不夠灰掉、null 的檔不能選、pilot-1、回灌照檔位、全檔疊行動點 75%、淺檔進階動作灰掉', () => {
  const shiftTo = (a: Arena, u: BattleUnit, gear: string) => act(a, u, 'mech.shift', { pick: { gear } })

  it('每輪一次（自由動作 0 點）；下一輪又可以換；回灌與檢定照檔位變', () => {
    const a = mechArena([pilot({}, 1, { sync: 4 })])
    const u = a.ally(1)
    activate(a, u)
    const ap = u.ap.now
    expect(blocksOf(a, u, 'mech.shift')).toEqual([])
    shiftTo(a, u, 'deep')
    expect(u.ap.now).toBe(ap)
    expect(u.hull).toMatchObject({ backlash: 0.3, ext: { gear: 'deep' } })
    expect(a.run().mods('hit', u).find((p) => p.source === 'sync')).toMatchObject({ value: 2 })
    expect(blocksOf(a, u, 'mech.shift')).toEqual(['這個回合已經換過檔了。'])
    expect(() => shiftTo(a, u, 'shallow')).toThrow(/這個回合已經換過檔了/)
    nextRound(a)
    expect(blocksOf(a, u, 'mech.shift')).toEqual([])
    shiftTo(a, u, 'shallow')
    expect(u.hull!.backlash).toBe(0.1)
    expect(sum(a.run().mods('hit', u))).toBe(-2)
    expect(sum(a.run().mods('save', u))).toBe(-2)
    nextRound(a)
    // 換成同一檔、選項不合
    expect(() => shiftTo(a, u, 'shallow')).toThrow(/已經是淺檔了/)
    expect(() => shiftTo(a, u, 'turbo')).toThrow(/要選換到哪一檔/)
  })

  it('同步不夠的那一檔灰掉、原因說缺幾級；選項的灰掉與行動本身對得上', () => {
    const a = mechArena([pilot({}, 1, { sync: 3 })])
    const u = a.ally(1)
    activate(a, u)
    const gears = def(a, 'mech.shift').picks!(a.run(), u)[0]!.options
    expect(gears.map((o) => [o.value, o.blocks.length === 0])).toEqual([['shallow', true], ['standard', false], ['deep', true], ['full', false]])
    expect(gears[1]!.blocks).toEqual(['已經是標準檔了。'])
    expect(gears[3]!.blocks.join()).toMatch(/要 5 級才能開全檔（現在 3 級）/)
    expect(() => shiftTo(a, u, 'full')).toThrow(/要 5 級才能開全檔（現在 3 級）/)
    const low = mechArena([pilot({}, 1, { sync: 1 })])
    activate(low, low.ally(1))
    expect(def(low, 'mech.shift').picks!(low.run(), low.ally(1))[0]!.options.find((o) => o.value === 'deep')!.blocks.join()).toMatch(/要 3 級才能開深檔（現在 1 級）/)
  })

  it('型號那一檔是 null 的不能選；pilot-1 最高比機師能開的低一檔', () => {
    // 野馬：全檔 null、pilot-1。同步 5（機師能開到全）→ 骨架最高到深：全檔「開不了」
    const a = mechArena([pilot({}, 1, { frame: 'mf_mustang_3', grade: 3, sync: 5 })])
    const u = a.ally(1)
    activate(a, u)
    expect(u.hull!.backlash).toBe(0.15)
    const opts = def(a, 'mech.shift').picks!(a.run(), u)[0]!.options
    expect(opts.find((o) => o.value === 'deep')!.blocks).toEqual([])
    expect(opts.find((o) => o.value === 'full')!.blocks).toEqual(['這具機甲開不了全檔。'])
    shiftTo(a, u, 'deep')
    expect(u.hull!.backlash).toBe(0.25)
    // pilot-1：同步 3（機師能開到深）→ 骨架最高到標準
    const b = mechArena([pilot({}, 1, { frame: 'mf_mustang_3', grade: 3, sync: 3 })])
    activate(b, b.ally(1))
    const deep = def(b, 'mech.shift').picks!(b.run(), b.ally(1))[0]!.options.find((o) => o.value === 'deep')!
    expect(deep.blocks.join()).toMatch(/深檔現在開不了（這具機甲的檔位上限比機師低一檔，最高到標準檔）/)
    // 低一檔機沒有 null，同步 5 + pilot-1：深可以、全不行
    const c = mechArena([pilot({}, 1, { frame: 'mf_p1_1', sync: 5 })])
    activate(c, c.ally(1))
    const co = def(c, 'mech.shift').picks!(c.run(), c.ally(1))[0]!.options
    expect([co.find((o) => o.value === 'deep')!.blocks.length, co.find((o) => o.value === 'full')!.blocks.length > 0]).toEqual([0, true])
    expect(co.find((o) => o.value === 'full')!.blocks.join()).toMatch(/比機師低一檔/)
  })

  it('全檔：和機甲的行動點加值疊著開時回灌 75%、每回合多回 1 點行動點；沒有行動點加值的型號是 50%；停機時全檔的行動點不給', () => {
    const a = mechArena([pilot({}, 1, { sync: 5 }), pilot({}, 2, { frame: 'mf_lowap_1', sync: 6 })])
    const [u, v] = [a.ally(1), a.ally(2)]
    activate(a, u)
    activate(a, v)
    expect(a.run().mods('ap_regen', u)).toEqual([])
    shiftTo(a, u, 'full')
    expect(u.hull!.backlash).toBe(0.75)
    expect(a.run().mods('ap_regen', u)).toEqual([{ label: '全檔', value: 1, source: 'sync' }])
    expect(a.run().mods('hit', u).find((p) => p.source === 'sync')).toMatchObject({ value: 4 })
    // 沒有行動點加值的型號：全檔是 50%（型號寫的），不是 75%
    act(a, v, 'mech.shift', { pick: { gear: 'full' } })
    expect(v.hull!.backlash).toBe(0.5)
    // 停機時全檔的行動點加值不給
    a.run().patchHull(u, { stalled: true })
    expect(a.run().mods('ap_regen', u)).toEqual([])
    // 實際回合開始：在全檔，每回合回 3 ＋ 1（全檔）＋ 2（機甲）
    a.run().patchHull(u, { stalled: false })
    u.ap.now = 0
    u.ap.max = 20
    u.uses.turns = 1
    beginTurn(a.run(), u)
    expect(u.ap.now).toBe(3 + 1 + 2)
  })

  it('淺檔：機甲的進階動作灰掉（資料標在 mech_rule.advanced），退回標準就能用', () => {
    const a = mechArena([pilot({}, 1, { frame: 'mf_cannon_1' })])
    const u = a.ally(1)
    activate(a, u)
    u.wield = 1
    expect(blocksOf(a, u, 'mech.charge')).toEqual([])
    shiftTo(a, u, 'shallow')
    expect(blocksOf(a, u, 'mech.charge')).toEqual(['淺檔：機甲的進階動作不能用。'])
    expect(() => act(a, u, 'mech.charge', { pick: { cells: 1 } })).toThrow(/淺檔：機甲的進階動作不能用/)
    expect(blocksOf(a, u, 'mech.fire')).toContain('淺檔：機甲的進階動作不能用。')
    expect(mechView(a.run(), u.id)!.advanced_block).toBe('淺檔：機甲的進階動作不能用。')
    // 規則表可以改哪些算進階動作
    a.k.content.load('mech_rule', [{ id: 'default', advanced: [] }])
    expect(blocksOf(a, u, 'mech.charge')).toEqual([])
    nextRound(a)
    a.k.content.load('mech_rule', [{ id: 'default' }], { replace: true })
    shiftTo(a, u, 'standard')
    expect(blocksOf(a, u, 'mech.charge')).toEqual([])
  })
})

describe('手動解除', () => {
  it('不算損毀（感載不加、沒有壞武器）、剩的耐久記進 ext.mech.left、行動點 1、這一場不能再啟動', () => {
    const a = mechArena()
    const u = a.ally(1)
    activate(a, u)
    // 本人護甲 2 ＋ 機甲 4：19 − 6 ＝ 13 打在機體上
    a.run().damage(u, 19, 'physical', a.foe(1))
    const load = u.load!.now
    const ap = u.ap.now
    expect(u.hull!.hp.now).toBe(20)
    act(a, u, 'mech.release')
    expect(u.ap.now).toBe(ap - 1)
    expect(u.hull).toBeUndefined()
    expect(u.ext.mech).toMatchObject({ used: true, left: 20, parts: {} })
    expect((u.ext.mech as { broke?: string }).broke).toBeUndefined()
    expect(u.load!.now).toBe(load)
    expect(a.log.end.at(-1)).toEqual({ unit: 'a1', why: 'manual', left: 20 })
    expect(blocksOf(a, u, 'mech.activate')).toEqual(['這一場已經啟動過了。'])
    expect(def(a, 'mech.release').has!(a.run(), u)).toBe(false)
  })

  it('時間到與退出也記剩的耐久，不算損毀', () => {
    const a = mechArena([pilot(), pilot({}, 2)])
    const [u, v] = [a.ally(1), a.ally(2)]
    activate(a, u)
    activate(a, v)
    a.run().damage(u, 16, 'physical')
    expect(u.hull!.hp.now).toBe(23)
    u.hull!.turns = 1
    u.uses.turns = 1
    beginTurn(a.run(), u)
    expect(u.hull).toBeUndefined()
    expect(u.ext.mech).toMatchObject({ left: 23 })
    expect(a.log.end.at(-1)).toEqual({ unit: 'a1', why: 'time', left: 23 })
    expect(u.load!.now).toBeLessThan(10)
    a.run().setOut(v, 'fled')
    expect(a.log.end.at(-1)).toEqual({ unit: 'a2', why: 'out', left: 33 })
    expect(v.ext.mech).toMatchObject({ left: 33 })
  })
})

describe('主砲：充能、下一個回合開火、人換走了落空（W4）', () => {
  /** 我方一具砲擊機（手上拿主砲），敵方站在第 1、2 格。 */
  function gunnery() {
    const a = mechArena([pilot({}, 1, { frame: 'mf_cannon_1', sync: 3 })], [foe('elite', { armor: 0, hp: { now: 400, max: 400 } }), foe('elite', { armor: 0, hp: { now: 400, max: 400 } }), foe('minion')])
    const u = a.ally(1)
    u.ap.max = 20
    u.ap.now = 20
    activate(a, u)
    u.wield = 1
    const fired: string[] = []
    a.k.battle.on('attack.before', 'test', ({ attacker, target, opts }) => { if (opts.tags?.includes('mech_main_gun')) fired.push(`${attacker.id}>${target.id}`) })
    return { a, u, fired }
  }

  it('充能：標出對面相鄰兩格、發一拍（hull、帶 charge）、1 點；充能那一回合不能開火；一般射擊也不行（彈匣還回去）', () => {
    const { a, u } = gunnery()
    const ap = u.ap.now
    expect(blocksOf(a, u, 'mech.fire')).toEqual(['主砲還沒有充能。'])
    const run = act(a, u, 'mech.charge', { pick: { cells: 1 } })
    expect(u.ap.now).toBe(ap - 1)
    expect(u.ext.mech).toMatchObject({ charge: { side: 'foe', cells: [1, 2], round: 1, weapon: 'mw_cannon' } })
    expect(run.beats.find((b) => b.tag === 'hull' && b.data?.charge)?.data).toEqual({ target: 'a1', charge: { side: 'foe', cells: [1, 2] } })
    expect(blocksOf(a, u, 'mech.charge')).toEqual(['主砲已經充能了。'])
    expect(blocksOf(a, u, 'mech.fire')).toEqual(['主砲充能中，要等到下一個自己的回合才能開火。'])
    expect(() => act(a, u, 'mech.fire')).toThrow(/主砲充能中/)
    // 一般的射擊拿主砲：這一擊被取消、彈匣還回去
    const mag = u.weapons[1]!.mag!.now
    const r = a.run().attack(u, a.foe(1))
    expect(r).toMatchObject({ aborted: true })
    expect(r.cancelled).toMatch(/主砲齊射/)
    expect(u.weapons[1]!.mag!.now).toBe(mag)
    // 選項：沒選或選了不合的格
    expect(() => act(a, u, 'mech.charge', { pick: { cells: 4 } })).toThrow()
    expect(def(a, 'mech.charge').picks!(a.run(), u)[0]!.options.map((o) => o.value)).toEqual([1, 2, 3])
  })

  it('下一回合開火：打標出的那兩格裡的每個人各一次（彈匣只扣 1 格）、開火之後清掉；彈匣空了不能再開', () => {
    const { a, u, fired } = gunnery()
    act(a, u, 'mech.charge', { pick: { cells: 1 } })
    nextRound(a)
    expect(blocksOf(a, u, 'mech.fire')).toEqual([])
    const ap = u.ap.now
    act(a, u, 'mech.fire')
    expect(u.ap.now).toBe(ap - 2)
    expect(fired).toEqual(['a1>f1', 'a1>f2'])
    expect(u.weapons[1]!.mag!.now).toBe(0)
    expect((u.ext.mech as { charge?: unknown }).charge).toBeUndefined()
    expect(blocksOf(a, u, 'mech.fire')).toEqual(['主砲還沒有充能。', '彈匣空了，要先換彈。'])
    expect(a.foe(1).hull).toBeUndefined()
  })

  it('人換走了就落空：只剩一個人在格子裡就只打他；兩格都沒人是打在空地上（仍扣彈匣、清掉充能）', () => {
    const { a, u, fired } = gunnery()
    act(a, u, 'mech.charge', { pick: { cells: 1 } })
    nextRound(a)
    // f2 換到第 3 格（和 f3 對調），第 1、2 格剩 f1 與 f3
    a.run().place(a.foe(2), 3)
    expect(a.foe(2).slot).toBe(3)
    const f3 = a.foe(3)
    expect(f3.slot).toBe(2)
    act(a, u, 'mech.fire')
    expect(fired).toEqual(['a1>f1', 'a1>f3'])
    // 兩格都沒人
    const b = gunnery()
    act(b.a, b.u, 'mech.charge', { pick: { cells: 3 } })
    nextRound(b.a)
    b.a.run().setOut(b.a.foe(3), 'fled')
    const run = act(b.a, b.u, 'mech.fire')
    expect(b.fired).toEqual([])
    expect(run.beats.some((x) => x.tag === 'hull' && x.data?.fire && (x.data.fire as { hit: number }).hit === 0)).toBe(true)
    expect(b.u.weapons[1]!.mag!.now).toBe(0)
    expect((b.u.ext.mech as { charge?: unknown }).charge).toBeUndefined()
  })

  it('手上換了別把就不能開；停機或被打掉時不能開（核心的 weapon_attack 規則）', () => {
    const { a, u } = gunnery()
    act(a, u, 'mech.charge', { pick: { cells: 1 } })
    nextRound(a)
    u.wield = 0
    expect(blocksOf(a, u, 'mech.fire')).toEqual(['手上拿的不是主砲。'])
    expect(def(a, 'mech.fire').has!(a.run(), u)).toBe(false)
    u.wield = 1
    a.run().patchHull(u, { stalled: true })
    const opt = battleOptions(a.k, { ...a.state, battle: (a.battle.turn = a.battle.order.indexOf('a1'), a.battle) })!.actions.find((x) => x.id === 'mech.fire')!
    expect(opt.blocks).toContain('機甲停機了，武器不能用。')
    a.run().patchHull(u, { stalled: false, off: ['mw_cannon'] })
    expect(() => act(a, u, 'mech.fire')).toThrow(/這一件被打掉了/)
    expect(blocksOf(a, u, 'mech.charge')).toEqual(['這一件被打掉了。', '主砲已經充能了。'])
  })

  it('沒有主砲的機甲沒有充能與齊射', () => {
    const a = mechArena()
    activate(a, a.ally(1))
    expect(def(a, 'mech.charge').has!(a.run(), a.ally(1))).toBe(false)
    expect(def(a, 'mech.fire').has!(a.run(), a.ally(1))).toBe(false)
  })
})

/** 一個停機中的敵方機師（第 1 格）與我方的機師（第 1 格，近身）。 */
function hatchArena(grade = 1) {
  const a = mechArena([pilot({}, 1, { sync: 3 })], [foe('elite', { armor: 0, hp: { now: 200, max: 200 }, load: { now: 0, max: 100 }, dmgMult: { hp: 1, load: 1 }, ext: { mech_ready: ready({ source: 'enemy', frame: grade === 3 ? 'mf_mustang_3' : 'mf_std_1', grade, sync: grade }) } })])
  const t = a.foe(1)
  activate(a, t)
  return { a, me: a.ally(1), t }
}

describe('開艙（W3）：只在停機中、近身、機械檢定對機甲等級的標準 DC', () => {
  it('停機之前、不在近身、已經開了：灰掉，原因一條一條寫；沒有穿機甲的敵人不列', () => {
    const { a, me, t } = hatchArena()
    const d = def(a, 'mech.hatch')
    expect(d.has!(a.run(), me)).toBe(true)
    expect(d.targets!(a.run(), me)).toEqual([{ target: { unit: 'f1' }, blocks: ['對方的機甲沒有停機。'], hint: { dc: 10 } }])
    a.run().patchHull(t, { stalled: true })
    expect(d.targets!(a.run(), me)[0]!.blocks).toEqual([])
    // 不在近身
    me.slot = 2
    expect(d.targets!(a.run(), me)[0]!.blocks).toEqual(['要在近身：雙方都站第 1 格。'])
    expect(() => act(a, me, 'mech.hatch', { target: { unit: 'f1' } })).toThrow(/要在近身/)
    me.slot = 1
    a.run().patchHull(t, { open: true })
    expect(d.targets!(a.run(), me)[0]!.blocks).toEqual(['艙已經開了。'])
    // 沒有穿機甲的敵人沒有這個行動
    const plain = mechArena()
    expect(def(plain, 'mech.hatch').has!(plain.run(), plain.ally(1))).toBe(false)
  })

  it('成功：2 點、patchHull open、記一拍；之後傷害直接打機師、護甲加值不算；DC 照級（I 10、III 16）', () => {
    const { a, me, t } = hatchArena()
    a.run().patchHull(t, { stalled: true })
    const ap = me.ap.now
    // 自然 10 ＋ 技術 0 ＝ 10，對 I 級的標準 DC 10：過
    const run = fixDice(a.run(), [10])
    act(a, me, 'mech.hatch', { target: { unit: 'f1' } }, run)
    expect(me.ap.now).toBe(ap - 2)
    expect(t.hull!.open).toBe(true)
    expect(run.beats.some((b) => b.tag === 'hull' && b.data?.open === true)).toBe(true)
    const hp = t.hp!.now
    const hullHp = t.hull!.hp.now
    const r = a.run().damage(t, 20, 'physical', me)
    expect(r.track).toBe('hp')
    expect(t.hp!.now).toBe(hp - 20)
    expect(t.hull!.hp.now).toBe(hullHp)
    // 失敗：沒開
    const miss = hatchArena()
    miss.a.run().patchHull(miss.t, { stalled: true })
    act(miss.a, miss.me, 'mech.hatch', { target: { unit: 'f1' } }, fixDice(miss.a.run(), [9]))
    expect(miss.t.hull!.open).toBeUndefined()
    // III 級：DC 16，自然 15 不過、16 過
    const g3 = hatchArena(3)
    g3.a.run().patchHull(g3.t, { stalled: true })
    expect(def(g3.a, 'mech.hatch').targets!(g3.a.run(), g3.me)[0]!.hint).toEqual({ dc: 16 })
    act(g3.a, g3.me, 'mech.hatch', { target: { unit: 'f1' } }, fixDice(g3.a.run(), [15]))
    expect(g3.t.hull!.open).toBeUndefined()
    g3.me.ap.now = 5
    act(g3.a, g3.me, 'mech.hatch', { target: { unit: 'f1' } }, fixDice(g3.a.run(), [16]))
    expect(g3.t.hull!.open).toBe(true)
  })
})

describe('停機（機師過載）：停一回合、下一個自己的回合恢復、停的那一回合不倒數', () => {
  it('過載 → 停機一拍、護甲加值不算、武器不能開；失去的那一回合照樣倒不了數；下一個回合開始恢復，再下一個回合恢復倒數與行動點加值', () => {
    const a = mechArena()
    const u = a.ally(1)
    u.uses.turns = 1
    activate(a, u)
    const run = a.run()
    run.addLoad(u, 99, undefined, { exact: true })
    expect(u.hull!.stalled).toBe(true)
    expect(run.beats.some((b) => b.tag === 'hull' && b.data?.stalled === true && b.text.includes('機甲停了一回合。'))).toBe(true)
    expect(u.statuses.some((s) => s.id === 'lose_turn')).toBe(true)
    expect(blocksOf(a, u, 'mech.activate')).not.toEqual([])
    expect(a.run().attack(u, a.foe(1))).toMatchObject({ aborted: true })
    expect(a.run().damage(u, 10, 'physical')).toEqual({ dealt: 8, track: 'hull' })
    // 失去的那一回合（lost）：沒有行動點加值、不倒數，回合開始時恢復
    u.ap.now = 0
    u.ap.max = 20
    const turns = u.hull!.turns
    expect(beginTurn(a.run(), u)).toBe(false)
    expect(u.hull!.stalled).toBeUndefined()
    expect(u.hull!.turns).toBe(turns)
    expect(u.ap.now).toBe(3)
    // 恢復之後的下一個回合：行動點加值與倒數都回來
    u.ap.now = 0
    beginTurn(a.run(), u)
    expect(u.ap.now).toBe(3 + 2)
    expect(u.hull!.turns).toBe(turns! - 1)
  })

  it('自己的回合開始時過載（發作的狀態）：失去的是下一個回合，這一回合的 turn.start 不恢復', () => {
    const a = mechArena()
    const u = a.ally(1)
    u.uses.turns = 1
    activate(a, u)
    u.load!.now = u.load!.max - 1
    // 回合開始：turns 變 2，過載發生在 turn.start 之前的發作裡，這一個回合不算恢復
    u.uses.turns = 2
    a.run().addLoad(u, 1, undefined, { exact: true })
    expect(u.hull!.stalled).toBe(true)
    expect((u.ext.mech as { stall: number }).stall).toBe(2)
    // 發作當下的這個回合開始（uses.turns 還是 2）不恢復；下一個回合（失去的那一個）才恢復
    a.k.battle.emit('turn.start', { run: a.run(), unit: u })
    expect(u.hull!.stalled).toBe(true)
    beginTurn(a.run(), u)
    expect(u.hull!.stalled).toBeUndefined()
  })

  it('沒有穿機甲的人過載不受影響；損毀的那一刻過載不會再停機', () => {
    const a = mechArena([pilot(), one()])
    const bare = a.ally(2)
    a.run().addLoad(bare, 99, undefined, { exact: true })
    expect(bare.hull).toBeUndefined()
    const u = a.ally(1)
    activate(a, u)
    u.load!.now = u.load!.max - 5
    const run = a.run()
    run.damage(u, 99, 'physical', a.foe(1))
    expect(u.hull).toBeUndefined()
    expect(run.beats.some((b) => b.data?.stalled === true)).toBe(false)
    expect(u.statuses.some((s) => s.id === 'lose_turn')).toBe(true)
  })
})

describe('部位（W2）：要害才算打中；四種各自的效果與持續', () => {
  const hit = (a: Arena, u: BattleUnit, o: { part?: string; crit?: boolean; type?: 'physical' | 'em'; amount?: number } = {}, run: BattleRun = a.run()) =>
    run.damage(u, o.amount ?? 8, o.type ?? 'physical', a.foe(1), { ...(o.part ? { hullPart: o.part } : {}), ...(o.crit !== undefined ? { crit: o.crit } : {}) })
  const started = () => {
    const a = mechArena([pilot({}, 1, { frame: 'mf_cannon_1' })])
    const u = a.ally(1)
    u.ap.max = 20
    u.uses.turns = 1
    activate(a, u)
    return { a, u }
  }

  it('沒有要害不算打中部位；一般的要害（沒瞄準、沒選）也不算', () => {
    const { a, u } = started()
    hit(a, u, { part: 'arm', crit: false })
    hit(a, u, { part: 'leg', crit: false })
    hit(a, u, { crit: true })
    expect(u.hull!.off).toBeUndefined()
    expect(u.hull!.ap).toBe(2)
    expect(u.ext.mech).toMatchObject({ parts: {} })
    expect(a.log.hit).toEqual([{ unit: 'a1', part: 'arm', crit: false, type: 'physical' }, { unit: 'a1', part: 'leg', crit: false, type: 'physical' }, { unit: 'a1', crit: true, type: 'physical' }])
  })

  it('武裝臂：隨機一件還能用的掛點武器進 off，整場不能用；沒有可打的武器時不動', () => {
    const { a, u } = started()
    const run = a.run()
    run.rand = () => 0.99
    hit(a, u, { part: 'arm', crit: true }, run)
    expect(u.hull!.off).toEqual(['mw_cannon'])
    expect(run.beats.some((b) => b.tag === 'hull' && b.data?.part === 'arm' && b.data.weapon === 'mw_cannon')).toBe(true)
    const run2 = a.run()
    run2.rand = () => 0
    hit(a, u, { part: 'arm', crit: true }, run2)
    expect(u.hull!.off).toEqual(['mw_cannon', 'mw_gun'])
    hit(a, u, { part: 'arm', crit: true })
    expect(u.hull!.off).toEqual(['mw_cannon', 'mw_gun'])
    expect(a.run().attack(u, a.foe(1))).toMatchObject({ aborted: true })
    // 整場：過了幾個回合還是打掉的
    nextRound(a)
    beginTurn(a.run(), u)
    expect(u.hull!.off).toEqual(['mw_cannon', 'mw_gun'])
  })

  it('腿：下一個回合沒有行動點加值，再下一個回合還回來', () => {
    const { a, u } = started()
    hit(a, u, { part: 'leg', crit: true })
    expect(u.hull!.ap).toBe(0)
    expect(u.ext.mech).toMatchObject({ parts: { leg: { ap: 2, left: 1 } } })
    u.ap.now = 0
    beginTurn(a.run(), u)
    expect(u.ap.now).toBe(3)
    expect(u.hull!.ap).toBe(2)
    expect((u.ext.mech as { parts: { leg?: unknown } }).parts.leg).toBeUndefined()
    u.ap.now = 0
    beginTurn(a.run(), u)
    expect(u.ap.now).toBe(5)
    // 兩次打中同一條腿：不會把「要還原的值」蓋成 0
    hit(a, u, { part: 'leg', crit: true })
    hit(a, u, { part: 'leg', crit: true })
    expect(u.ext.mech).toMatchObject({ parts: { leg: { ap: 2, left: 1 } } })
    beginTurn(a.run(), u)
    expect(u.hull!.ap).toBe(2)
  })

  it('感測頭：命中 −3 到這次啟動結束（拿下之後就沒有）', () => {
    const { a, u } = started()
    expect(sum(a.run().mods('hit', u))).toBe(0)
    hit(a, u, { part: 'sensor', crit: true })
    expect(a.run().mods('hit', u)).toEqual([{ label: '感測頭受損', value: -3, source: 'mech' }])
    for (let i = 0; i < 3; i++) { nextRound(a); beginTurn(a.run(), u) }
    expect(sum(a.run().mods('hit', u))).toBe(-3)
    expect(u.hull).toBeDefined()
    a.run().dropHull(u, 'manual')
    expect(sum(a.run().mods('hit', u))).toBe(0)
  })

  it('沒選部位、瞄準過、有要害：照固定亂數四選一；沒瞄準的不算', () => {
    const { a, u } = started()
    const foeUnit = a.foe(1)
    foeUnit.weapons = [testWeapon('sniper', 30)]
    foeUnit.wield = 0
    const run = a.run()
    run.rand = () => 0.3 // floor(0.3 × 4) = 1 → leg
    const r = run.attack(foeUnit, u, { autoCrit: true, noWound: true })
    expect(r.crit).toBe(true)
    // 狙擊槍每一槍都算瞄準過（aimed 特性）
    expect(u.ext.mech).toMatchObject({ parts: { leg: { ap: 2 } } })
    expect(a.log.hit.at(-1)).toMatchObject({ crit: true })
    expect(a.log.hit.at(-1)!.part).toBeUndefined()
    // 同一把不瞄準（手槍）、要害：不算
    const b = started()
    b.a.foe(1).weapons = [testWeapon('pistol', 30)]
    const run2 = b.a.run()
    run2.rand = () => 0.3
    run2.attack(b.a.foe(1), b.u, { autoCrit: true, noWound: true })
    expect(b.u.ext.mech).toMatchObject({ parts: {} })
    expect((b.u.ext.mech as { parts: object }).parts).toEqual({})
  })

  it('同步鏈路：要害打中，這一輪回灌升一檔（和電磁同一條）；下一輪開始還原', () => {
    const { a, u } = started()
    expect(u.hull!.backlash).toBe(0.2)
    hit(a, u, { part: 'link', crit: true })
    expect(u.hull!.backlash).toBe(0.3)
    expect(u.ext.mech).toMatchObject({ em: 1, parts: { link: 1 } })
    expect(mechView(a.run(), u.id)!.parts.link).toBe(true)
    nextRound(a)
    expect(u.hull!.backlash).toBe(0.2)
    expect(mechView(a.run(), u.id)!.parts.link).toBe(false)
  })

  it('一拍說明打中哪裡（hull 標籤，帶 part）', () => {
    const { a, u } = started()
    const run = a.run()
    hit(a, u, { part: 'sensor', crit: true }, run)
    const beat = run.beats.find((b) => b.tag === 'hull' && b.data?.part === 'sensor')!
    expect(beat.text).toMatch(/感測頭/)
    expect(beat.data).toEqual({ target: 'a1', part: 'sensor' })
  })
})

describe('電磁：這一輪回灌升一檔（最多 50%，75% 不受影響），下一輪開始還原', () => {
  const started = (ready2: Record<string, unknown> = {}) => {
    const a = mechArena([pilot({}, 1, { sync: 5, ...ready2 })])
    activate(a, a.ally(1))
    return { a, u: a.ally(1) }
  }

  it('標準 20% → 30%；深 30% → 50%；全 50% 不再升；一輪只算一次；下一輪還原', () => {
    const { a, u } = started({ frame: 'mf_lowap_1' })
    const run = a.run()
    run.damage(u, 5, 'em')
    // 電磁對機體傷害加倍，回灌照升檔後的比例（標準 20% → 30%）
    expect(u.hull!.backlash).toBe(0.3)
    expect(run.beats.filter((b) => b.tag === 'hull' && b.data?.em === true)).toHaveLength(1)
    a.run().damage(u, 5, 'em')
    expect(u.hull!.backlash).toBe(0.3)
    nextRound(a)
    expect(u.hull!.backlash).toBe(0.2)
    // 深檔 30% → 50%
    act(a, u, 'mech.shift', { pick: { gear: 'deep' } })
    expect(u.hull!.backlash).toBe(0.3)
    a.run().damage(u, 1, 'em')
    expect(u.hull!.backlash).toBe(0.5)
    nextRound(a)
    expect(u.hull!.backlash).toBe(0.3)
    // 全檔（50%，這個型號沒有行動點加值）：不再升
    act(a, u, 'mech.shift', { pick: { gear: 'full' } })
    expect(u.hull!.backlash).toBe(0.5)
    a.run().damage(u, 1, 'em')
    expect(u.hull!.backlash).toBe(0.5)
  })

  it('全檔疊著機甲行動點的 75% 不受影響；開不了高一檔的型號（野馬）停在原本的', () => {
    const { a, u } = started()
    act(a, u, 'mech.shift', { pick: { gear: 'full' } })
    expect(u.hull!.backlash).toBe(0.75)
    a.run().damage(u, 1, 'em')
    expect(u.hull!.backlash).toBe(0.75)
    const m = started({ frame: 'mf_mustang_3', grade: 3 })
    act(m.a, m.u, 'mech.shift', { pick: { gear: 'deep' } })
    expect(m.u.hull!.backlash).toBe(0.25)
    m.a.run().damage(m.u, 1, 'em')
    expect(m.u.hull!.backlash).toBe(0.25)
  })

  it('電磁升檔之後換檔：照升過的算；實際的回灌用升檔後的比例', () => {
    const { a, u } = started({ frame: 'mf_lowap_1' })
    a.run().damage(u, 4, 'em')
    // 電磁 vs.machine ×2：機體扣 8；回灌 8 × 30% ＝ 2 或 3（四捨五入）
    expect(u.hull!.hp.now).toBe(40 - 8)
    expect(u.load!.now).toBe(Math.round(8 * 0.3))
    act(a, u, 'mech.shift', { pick: { gear: 'deep' } })
    expect(u.hull!.backlash).toBe(0.5)
    nextRound(a)
    expect(u.hull!.backlash).toBe(0.3)
  })
})

describe('損毀：機師感載 +15、掛點武器壞一件、剩的耐久記 0；時間到不算損毀', () => {
  it('機體歸零：感載 +15（回灌另算）、壞一件掛點武器記進 ext.mech.broke、left 0、武器換回、這一場不能再啟動', () => {
    const a = mechArena()
    const u = a.ally(1)
    const pistol = u.weapons[0]!.id
    activate(a, u)
    expect(u.weapons.map((w) => w.id)).toEqual(['mw_gun', 'mw_blade'])
    const run = a.run()
    run.rand = () => 0.99
    run.damage(u, 99, 'physical', a.foe(1))
    expect(u.hull).toBeUndefined()
    expect(u.ext.mech).toMatchObject({ used: true, left: 0, broke: 'mw_blade' })
    // 感載：損毀 +15，再加上這一擊的回灌 33 × 20% ＝ 7
    expect(u.load!.now).toBe(15 + 7)
    expect(u.weapons[0]!.id).toBe(pistol)
    expect(a.log.end.at(-1)).toEqual({ unit: 'a1', why: 'break', left: 0 })
    expect(run.beats.some((b) => b.tag === 'hull' && b.data?.broke === 'mw_blade')).toBe(true)
    expect(blocksOf(a, u, 'mech.activate')).toEqual(['這一場已經啟動過了。'])
    // 打掉過的武器不再列入「壞一件」的候選
    const b = mechArena()
    activate(b, b.ally(1))
    b.run().patchHull(b.ally(1), { off: ['mw_blade'] })
    const r2 = b.run()
    r2.rand = () => 0.99
    r2.damage(b.ally(1), 99, 'physical')
    expect(b.ally(1).ext.mech).toMatchObject({ broke: 'mw_gun' })
  })

  it('損毀的感載讓機師過載：機師照常失去下一回合，機甲不會再停機；時間到與手動解除沒有 +15', () => {
    const a = mechArena()
    const u = a.ally(1)
    activate(a, u)
    u.load!.now = u.load!.max - 10
    a.run().damage(u, 99, 'physical', a.foe(1))
    expect(u.layers).toBe(1)
    expect(u.load!.now).toBeGreaterThanOrEqual(0)
    expect(u.statuses.some((s) => s.id === 'lose_turn')).toBe(true)
    // 時間到
    const b = mechArena()
    activate(b, b.ally(1))
    b.ally(1).hull!.turns = 1
    b.ally(1).uses.turns = 1
    beginTurn(b.run(), b.ally(1))
    expect(b.ally(1).load!.now).toBe(0)
    expect(b.ally(1).ext.mech).toMatchObject({ left: 33 })
    expect((b.ally(1).ext.mech as { broke?: string }).broke).toBeUndefined()
  })

  it('敵方機甲同一條：損毀時敵方機師的感載 +15', () => {
    const a = mechArena([pilot()], [foe('elite', { load: { now: 0, max: 100 }, ext: { mech_ready: ready({ source: 'enemy' }) } })])
    const t = a.foe(1)
    activate(a, t)
    a.run().damage(t, 99, 'physical', a.ally(1))
    expect(t.load!.now).toBe(15 + 7)
    expect(t.ext.mech).toMatchObject({ left: 0 })
  })
})

describe('推兩格的武器（push2）', () => {
  it('命中時核心推一格、再推一格', () => {
    const a = mechArena([pilot({}, 1, { weapons: ['mw_blade'] })], [foe('elite', { armor: 0, hp: { now: 300, max: 300 }, evade: 1 }), foe('minion'), foe('minion'), foe('minion')])
    const u = a.ally(1)
    activate(a, u)
    expect(u.weapons[0]!.traits).toContain('push')
    expect(u.weapons[0]!.traits).toContain('push2')
    const target = a.foe(1)
    const r = fixDice(a.run(), [15, 3, 3, 3, 3, 3, 3, 3]).attack(u, target)
    expect(r.hit).toBe(true)
    expect(target.slot).toBe(3)
  })
})

describe('combat：瞄準過的射擊宣告 hull_part（幾行）', () => {
  /** 真的現實戰鬥行動表（combat）加 mech，對手是一具機甲與一個普通人。 */
  function aimArena() {
    const a = arena(duel([one({ weapon: 'sniper', skills: { firearms: 2 } })], [foe('elite', { armor: 0, hp: { now: 300, max: 300 }, ext: { mech_ready: ready({ source: 'enemy' }) } }), foe('minion', { armor: 0 })]), [combatFeature, mechFeature], () => {})
    a.k.content.loadPack(PACK)
    activate0(a)
    return a
  }
  // combat 的行動沒有 TEST_COMBAT；mech 的啟動用 performAction
  function activate0(a: Arena) {
    a.battle.turn = a.battle.order.indexOf('f1')
    performAction(a.run(), a.foe(1), def(a, 'mech.activate'), null, { action: 'mech.activate' })
    a.battle.turn = a.battle.order.indexOf('a1')
  }
  const shootOpt = (a: Arena) => battleOptions(a.k, { ...a.state, battle: a.battle })!.actions.find((x) => x.id === 'shoot')!

  it('目標有機體時才出現；選項只對帶機體的目標適用；沒有帶機體的敵人時整個不出現；不是瞄準的武器不出現', () => {
    const a = aimArena()
    const opt = shootOpt(a)
    const pick = opt.picks.find((p) => p.key === 'hull_part')!
    expect(pick).toMatchObject({ label: '瞄準機甲的哪個部位', kind: 'choice', required: false })
    expect(pick.options.map((o) => [o.value, o.label])).toEqual([['arm', '武裝臂'], ['leg', '腿'], ['sensor', '感測頭'], ['link', '同步鏈路']])
    expect(pick.options.every((o) => o.blocks.length === 0 && JSON.stringify(o.for) === JSON.stringify([{ unit: 'f1' }]))).toBe(true)
    // 沒有機甲的敵人
    const none = arena(duel([one({ weapon: 'sniper' })], [foe('elite')]), [combatFeature, mechFeature])
    none.battle.turn = none.battle.order.indexOf('a1')
    expect(shootOpt(none).picks.find((p) => p.key === 'hull_part')).toBeUndefined()
    // 手上拿的不是瞄準的武器
    const rifle = aimArena()
    rifle.ally(1).weapons = [testWeapon('smg', 5)]
    expect(shootOpt(rifle).picks.find((p) => p.key === 'hull_part')).toBeUndefined()
  })

  it('選了部位：帶進攻擊（AttackOpts.hullPart）→ hull.hit 的 part；要害才算打中', () => {
    const a = aimArena()
    const parts: Array<{ part?: string; crit: boolean }> = []
    a.k.battle.on('hull.hit', 'probe', ({ part, crit }) => { parts.push({ ...(part !== undefined ? { part } : {}), crit }) })
    a.ally(1).ap.now = 20
    a.ally(1).weapons[0]!.mag = { now: 5, max: 5 }
    const run = fixDice(a.run(), [20, 1, 1, 1, 1, 1, 1, 1, 1])
    const d = def(a, 'shoot')
    performAction(run, a.ally(1), d, { unit: 'f1' }, { action: 'shoot', target: { unit: 'f1' }, pick: { hull_part: 'leg' } })
    expect(parts).toEqual([{ part: 'leg', crit: expect.any(Boolean) }])
    // 不認得的部位不收
    const run2 = fixDice(a.run(), [20, 1, 1, 1, 1, 1, 1, 1, 1])
    run2.rand = () => 0.3
    performAction(run2, a.ally(1), d, { unit: 'f1' }, { action: 'shoot', target: { unit: 'f1' }, pick: { hull_part: 'wing' } })
    expect(parts[1]).toEqual({ crit: expect.any(Boolean) })
  })
})

describe('mechView：給畫面的', () => {
  it('沒啟動：有沒有準備好、能不能啟動、不能的原因；啟動後：檔位、可以換的檔與原因、充能、部位、停機', () => {
    const a = mechArena([pilot({}, 1, { frame: 'mf_cannon_1', grade: 2, sync: 1 }), pilot({}, 2, { frame: 'mf_cannon_1' }), one()])
    expect(mechView(a.run(), 'nope')).toBeNull()
    expect(mechView(a.run(), 'a3')).toMatchObject({ ready: false, active: false, activate: { ok: false, blocks: [] }, gears: [] })
    expect(mechView(a.run(), 'a1')).toMatchObject({ ready: true, active: false, used: false, frame: { id: 'mf_cannon_1', name: '砲擊機', grade: 2 }, activate: { ok: false, blocks: ['同步不夠：要 2，你是 1。'] } })
    const u = a.ally(2)
    expect(mechView(a.run(), 'a2')!.activate).toEqual({ ok: true, blocks: [] })
    u.ap.max = 20
    u.ap.now = 20
    activate(a, u)
    u.wield = 1
    act(a, u, 'mech.charge', { pick: { cells: 2 } })
    a.run().patchHull(u, { off: ['mw_gun'], stalled: true })
    const v = mechView(a.run(), 'a2')!
    expect(v).toMatchObject({
      active: true, used: true, gear: 'standard', backlash_pct: 20, stalled: true, open: false,
      charge: { side: 'foe', cells: [2, 3], round: 1, ready: false },
      parts: { arm: ['mw_gun'], leg: false, sensor: false, link: false },
      shift: { used: false, blocks: [] },
    })
    expect(v.gears.map((g) => [g.id, g.name, g.current, g.check, g.backlash_pct])).toEqual([['shallow', '淺', false, -2, 10], ['standard', '標準', true, 0, 20], ['deep', '深', false, 2, 30], ['full', '全', false, 4, 75]])
    expect(v.gears[3]!.blocks.join()).toMatch(/要 5 級/)
    expect(v.activate.ok).toBe(false)
    nextRound(a)
    expect(mechView(a.run(), 'a2')!.charge).toMatchObject({ ready: true })
    act(a, u, 'mech.shift', { pick: { gear: 'deep' } })
    expect(mechView(a.run(), 'a2')!.shift).toEqual({ used: true, blocks: ['這個回合已經換過檔了。'] })
    a.run().dropHull(u, 'manual')
    expect(mechView(a.run(), 'a2')).toMatchObject({ active: false, used: true, left: 40, gears: [] })
  })
})

describe('拿掉 mech：帶 mech_ready 的單位沒有啟動鈕，其餘戰鬥照常', () => {
  it('不裝這個功能：行動表沒有 mech.*、戰鬥照樣打完；裝了：只有帶 mech_ready 的單位列啟動', () => {
    const bare = makeBattleGame({ battle: duel([pilot(), one({}, 2)], [foe('elite'), foe('minion')]), seed: 5 })
    const optionsOf = (g: typeof bare.game) => g.battleOptions()?.actions.map((x) => x.id) ?? []
    expect(optionsOf(bare.game).filter((id) => id.startsWith('mech.'))).toEqual([])
    expect(bare.game.k.battle.getAction('mech.activate')).toBeUndefined()
    expect(bare.game.k.content.hasKind('mech_frame')).toBe(false)
    expect(['win', 'lose', 'fled']).toContain(playOut(bare.game).outcome)

    const withMech = makeBattleGame({ features: [TEST_COMBAT, mechFeature], content: [PACK], battle: duel([pilot(), one({}, 2)], [foe('elite'), foe('minion')]), seed: 5 })
    const g = withMech.game
    const turnTo = (id: string) => { const b = g.state.battle!; b.turn = b.order.indexOf(id); b.units[id]!.control = 'player'; b.units[id]!.ap.now = 5 }
    turnTo('a1')
    expect(g.battleOptions()!.actions.find((x) => x.id === 'mech.activate')).toMatchObject({ ok: true, cost: { ap: 3 }, icon: 'mech' })
    turnTo('a2')
    expect(g.battleOptions()!.actions.find((x) => x.id === 'mech.activate')).toBeUndefined()
    expect(g.battleOptions()!.actions.find((x) => x.id === TEST_ACTIONS.ATTACK)).toBeDefined()
  })

  it('整組功能（allFeatures）裝在一起，mech 排在 summons 之後、abilities 之前', () => {
    const ids = allFeatures().map((f) => f.id)
    expect(ids.indexOf('mech')).toBeGreaterThan(ids.indexOf('enemies'))
    expect(ids.indexOf('mech')).toBeGreaterThan(ids.indexOf('summons'))
    expect(ids.indexOf('mech')).toBeLessThan(ids.indexOf('abilities'))
  })
})

describe('每個行動都有圖示的鍵', () => {
  it('六個行動各自寫了 icon：mech、mech_shift、mech_release、mech_charge、mech_fire、mech_hatch，加上 M6-mech-skills 的三個：技能換檔 mech_shift、副駕接上 mech、副駕射擊 shoot', () => {
    const a = mechArena()
    const defs = a.k.battle.actionsFor('meat').filter((d) => d.owner === 'mech')
    expect(Object.fromEntries(defs.map((d) => [d.id, d.icon]))).toEqual({
      'mech.activate': 'mech', 'mech.shift': 'mech_shift', 'mech.release': 'mech_release', 'mech.charge': 'mech_charge', 'mech.fire': 'mech_fire', 'mech.hatch': 'mech_hatch',
      'mech.shift_free': 'mech_shift', 'mech.copilot': 'mech', 'mech.copilot_fire': 'shoot',
    })
    for (const d of defs) expect(d.modes).toEqual(['meat'])
    expect(a.k.battle.actionsFor('net').some((d) => d.owner === 'mech')).toBe(false)
  })
})

describe('程式的界線', () => {
  it('敵方單位也走同一套：沒有角色的單位不讀衍生數值、不 import 別的功能（分層檢查之外再看一眼資料夾）', async () => {
    const { readdirSync, readFileSync } = await import('node:fs')
    const dir = new URL('../../src/features/mech/', import.meta.url)
    for (const f of readdirSync(dir)) {
      const text = readFileSync(new URL(f, dir), 'utf8')
      const imports = [...text.matchAll(/from '([^']+)'/g)].map((m) => m[1]!)
      for (const i of imports) expect(i === '../../core' || i.startsWith('./'), `${f}：${i}`).toBe(true)
      expect(text, f).not.toMatch(/Math\.random|Date\.now|new Date/)
    }
    expect(enemyUnit('minion').ext).toEqual({})
  })
})
