// 測試基礎建設：戰鬥的具名情境（dev/test-harness.md 第 1 節：一場一般遭遇、一場首領戰）與一組最小的行動。
//
// - 單位的數字照設計書的基準：敵人是 ENEMIES 1.5 節每一級的目標值，我方是 BALANCE 2.2 節同級的主力。
//   這是測試用的基準（不讀資料檔）；正式的敵人由資料加上敵人的功能組出來。
// - TEST_COMBAT 是一組最小的行動（攻擊、換彈、監視），只用核心的基本動作，讓核心的測試、冒煙、探針不必等現實戰鬥的功能。
//   正式的行動表（COMBAT_SYSTEM 1.3 節）在 features/combat；裝了它就不要再裝這一組（行動的 id 不同，可以並存，但 AI 會兩邊都用）。
// - TEST_NET_COMBAT 是內海的那一組（攻擊：2 行動點加 1 RAM；回填：1 行動點、RAM +2；只在內海），BATTLE_SETUPS.net 是內海的情境
//   （四個化身對四個雜兵蕾絲；數字照 ENEMIES 1.5 節的內海表）。M3 的核心與下游功能的測試不必等 features/netcombat（dev/adr/0018 第一節）。
// - BATTLE_SETUPS.hull_duel 是機體的情境（我方一人對一個機師；M6-core-hull）：機師的 ext.test_hull 由 TEST_HULL 在開打時用 run.mountHull 掛上。
//   機甲的規則（啟動、檔位、部位）在 features/mech；這一個只給核心的機體容器與下游的測試當替身。

import type { BattleHullInit, BattleUnit, BattleWeapon, Grade, UnitRank } from '../core/types'
import { isRecord } from '../core/util/sanitize'
import type { Feature } from '../core/kernel'
import { distance, otherSide, unitsOf, wielded } from '../core/battle/field'
import type { BattleUnitInit } from '../core/battle/registry'
import type { BattleSetup, UnitRef } from '../core/battle/setup'
import type { Game } from '../shell/game'
import type { GameSetup, TestGame } from './factory'
import { makeGame } from './factory'

type Five = [number, number, number, number, number]
/** ENEMIES 1.5 節「現實」那張表（BALANCE 2.4 節）：每一級的攻擊加值、迴避、護甲、生命、感載上限、槍管的等級骰。 */
export const ENEMY_TARGETS = {
  attack: [3, 4, 5, 6, 7] as Five,
  evade: [10, 12, 14, 16, 18] as Five,
  armor: [1, 2, 3, 4, 5] as Five,
  hp: { minion: [45, 55, 67, 82, 100] as Five, elite: [110, 130, 165, 205, 250] as Five, boss: [260, 300, 380, 470, 580] as Five },
  load: { minion: [22, 27, 33, 40, 49] as Five, elite: [37, 45, 55, 67, 82] as Five, boss: [52, 63, 77, 94, 115] as Five },
  layers: { minion: 1, elite: 2, boss: 4 },
  ap: { minion: 4, elite: 5, boss: 6 },
  gradeDice: [0, 0, 1, 2, 3] as Five,
  /** 位階的傷害倍率（只乘在現實的生命傷害上） */
  rankDamage: { minion: 0.4, elite: 0.6, boss: 1 },
  /** 遭遇的點數（ENEMIES 第 13 節） */
  points: { minion: 1, elite: 2.5, boss: 5 },
}
/** BALANCE 2.2 節：主角這一邊同級的主力。 */
export const PARTY_TARGETS = {
  attack: [4, 6, 8, 10, 12] as Five,
  evade: [12, 13, 14, 15, 16] as Five,
  hp: [46, 46, 50, 50, 55] as Five,
  armor: [2, 3, 4, 5, 6] as Five,
  load: [38, 38, 42, 42, 46] as Five,
  layers: [3, 3, 3, 3, 4] as Five,
  apMax: [5, 5, 5, 6, 6] as Five,
  /** 槍管的傷害（份量全押）加技能給的傷害（BALANCE 2.3 節） */
  flat: [1, 3, 5, 7, 10] as Five,
}
/**
 * ENEMIES 1.5 節「內海」那張表（BALANCE 2.4、2.6 節）：每一級的攻擊加值、防護、RAM（雜／精／首）、每回合回 RAM；感載上限與現實同。
 * 傷害骰與防火牆（迴避）表上沒有，照 dev/adr/0018 的暫定：位階定骰數（雜兵 4、精英 5、首領 6，III 級起再加等級骰；N18）、防火牆 11 ＋ 等級（N19）。
 */
export const NET_TARGETS = {
  attack: [3, 4, 5, 6, 7] as Five,
  guard: [1, 2, 3, 4, 5] as Five,
  ram: { minion: [4, 4, 5, 5, 6] as Five, elite: [6, 6, 7, 7, 8] as Five, boss: [8, 8, 9, 9, 10] as Five },
  ramRegen: [2, 2, 2, 3, 3] as Five,
  dice: { minion: 4, elite: 5, boss: 6 },
  /** 主角這一邊的化身：RAM 上限與每回合回（CYBERSPACE 6.3 節：普通人上限 4～5、每回合回 2） */
  avatarRam: 5,
  avatarRamRegen: 2,
}

const ATTRS = { body: 10, reflex: 10, tech: 10, intellect: 10, resolve: 10, charm: 10 }

/** COMBAT_SYSTEM 第 5 節的武器表（測試用的幾把）。hit 與等級骰由呼叫的人加。 */
export const TEST_WEAPONS: Record<string, Omit<BattleWeapon, 'id' | 'hit'>> = {
  pistol: { name: '手槍', class: 'pistol', dice: 3, flat: 0, type: 'physical', range: [1, 4], pierce: 0, attr: 'reflex', skill: 'firearms', mag: { now: 2, max: 2 }, coverMult: 0.25, traits: [] },
  smg: { name: '衝鋒槍', class: 'smg', dice: 3, flat: 0, type: 'physical', range: [2, 5], pierce: 0, attr: 'reflex', skill: 'firearms', mag: { now: 3, max: 3 }, coverMult: 0.5, traits: [] },
  shotgun: { name: '霰彈槍', class: 'shotgun', dice: 5, far: { beyond: 2, dice: 3 }, flat: 0, type: 'physical', range: [1, 3], pierce: 0, attr: 'reflex', skill: 'firearms', mag: { now: 2, max: 2 }, coverMult: 1.5, traits: ['push'] },
  rifle: { name: '步槍', class: 'rifle', dice: 4, flat: 0, type: 'physical', range: [3, 7], pierce: 2, attr: 'reflex', skill: 'firearms', mag: { now: 3, max: 3 }, coverMult: 0.5, traits: ['long'] },
  sniper: { name: '狙擊槍', class: 'sniper', dice: 6, flat: 0, type: 'physical', range: [5, 7], pierce: 4, attr: 'reflex', skill: 'firearms', mag: { now: 1, max: 1 }, coverMult: 0.25, traits: ['long', 'aimed'], ap: 3 },
  stun: { name: '感官彈槍', class: 'neural_gun', dice: 3, flat: 0, type: 'neural', range: [2, 5], pierce: 0, attr: 'reflex', skill: 'firearms', mag: { now: 2, max: 2 }, coverMult: 0, traits: [] },
  knife: { name: '刀', class: 'melee', dice: 3, flat: 0, type: 'physical', range: [1, 1], pierce: 1, attr: 'body', skill: 'brawl', coverMult: 0, traits: ['melee'] },
}

export function testWeapon(kind: keyof typeof TEST_WEAPONS | string, hit: number, extraDice = 0, flat = 0): BattleWeapon {
  const w = TEST_WEAPONS[kind]
  if (!w) throw new Error(`testWeapon：沒有 ${kind} 這把武器`)
  return { ...structuredClone(w), id: kind, hit, dice: w.dice + extraDice, flat: w.flat + flat, ...(w.far ? { far: { beyond: w.far.beyond, dice: w.far.dice + extraDice } } : {}) }
}

export interface UnitOverrides extends Partial<BattleUnitInit> {
  weapon?: string
}

/** 一個敵人：ENEMIES 1.5 節那一級、那個位階的目標值。capture 的敵人拿神經武器（雜兵 4d6、精英 6d6、首領 11d6）。 */
export function enemyUnit(rank: UnitRank, grade: Grade = 1, o: UnitOverrides & { name?: string; capture?: boolean } = {}): BattleUnitInit {
  const g = grade - 1
  const t = ENEMY_TARGETS
  const { weapon, capture, ...rest } = o
  const elitePlus = rank !== 'minion' && grade >= 4 ? 1 : 0
  const gun = capture
    ? { ...testWeapon('stun', t.attack[g]!), dice: ({ minion: 4, elite: 6, boss: 11 } as const)[rank] + t.gradeDice[g]! }
    : testWeapon(weapon ?? (rank === 'boss' ? 'smg' : 'pistol'), t.attack[g]!, t.gradeDice[g]!)
  return {
    name: o.name ?? ({ minion: '保全', elite: '小隊長', boss: '課長' } as const)[rank], control: 'ai', grade, rank,
    attrs: { ...ATTRS }, skills: { composure: rank === 'minion' ? 0 : 2 },
    hp: { now: t.hp[rank][g]!, max: t.hp[rank][g]! }, armor: t.armor[g]!,
    load: { now: 0, max: t.load[rank][g]! }, layers: 0, layersMax: t.layers[rank], sensitivity: 50, sink: 0,
    ap: { now: t.ap[rank] + elitePlus, max: t.ap[rank] + elitePlus, regen: 3 }, pools: {},
    weapons: [gun], wield: 0, evade: t.evade[g]!, initBonus: 0, statuses: [],
    dmgMult: { hp: t.rankDamage[rank], load: 1 }, tags: [], quick: [], uses: {}, wounds: {}, ext: {},
    ai: { focus: 1, floor: 1, mode: capture ? 'capture' : 'lethal', fleeBelow: 0, prefer_slots: rank === 'boss' ? [3] : [1, 2], coverUse: 0.5 },
    ...rest,
  }
}

const PARTY_NAMES = ['奈奈', '你', '零', '喬']
const PARTY_GUNS = ['shotgun', 'smg', 'rifle', 'pistol']

/** 我方的一個人：BALANCE 2.2 節同級的主力。i 是第幾個（0 站第 1 格，拿霰彈；之後是衝鋒槍、步槍、手槍）。 */
export function partyUnit(i = 0, grade: Grade = 1, o: UnitOverrides = {}): BattleUnitInit {
  const g = grade - 1
  const t = PARTY_TARGETS
  const { weapon, ...rest } = o
  return {
    name: PARTY_NAMES[i % 4]!, control: 'player', grade, rank: 'elite',
    attrs: { ...ATTRS, reflex: 15, resolve: 12 }, skills: { firearms: 2, brawl: 2, composure: 1, athletics: 1 },
    hp: { now: t.hp[g]!, max: t.hp[g]! }, armor: t.armor[g]!,
    load: { now: 0, max: t.load[g]! }, layers: 0, layersMax: t.layers[g]!, sensitivity: 50, sink: 0,
    ap: { now: t.apMax[g]!, max: t.apMax[g]!, regen: 3 }, pools: { ram: { now: 4, max: 4, regen: 2 } },
    weapons: [testWeapon(weapon ?? PARTY_GUNS[i % 4]!, t.attack[g]!, ENEMY_TARGETS.gradeDice[g]!, t.flat[g]!)], wield: 0,
    evade: t.evade[g]!, initBonus: 2, statuses: [], dmgMult: { hp: 1, load: 1 }, tags: [], quick: [], uses: {}, wounds: {}, ext: {},
    // 由程式代打時（playOut）：集火最弱的那一個，站在原本那一格（和 tools/balance/sim.py 的打法一樣）
    ai: { focus: 1, floor: 1, prefer: 'weakest', mode: 'lethal', fleeBelow: 0, prefer_slots: [i % 4 + 1], coverUse: 0.5 },
    ...rest,
  }
}

/** 內海的武器構裝（花 RAM、沒有彈匣；神經傷害）。dice 是總顆數。 */
export function netWeapon(hit: number, dice: number, o: Partial<BattleWeapon> = {}): BattleWeapon {
  return {
    id: 'construct', name: '攻擊構裝', class: 'smg', dice, flat: 0, type: 'neural', range: [1, 5], pierce: 0, hit, attr: 'reflex', skill: 'firearms',
    pool: { ram: 1 }, coverMult: 0.5, traits: [], ...o,
  }
}

/** 內海的一個化身（我方）：同級的主力（BALANCE 2.2 節）：沒有生命，防護與感載上限照主力的護甲與感載，RAM 5、每回合回 2。 */
export function netAvatar(i = 0, grade: Grade = 1, o: UnitOverrides = {}): BattleUnitInit {
  const base = partyUnit(i, grade)
  const g = grade - 1
  const { weapon: _weapon, ...rest } = o
  const unit: BattleUnitInit = {
    ...base,
    armor: PARTY_TARGETS.armor[g]!,
    pools: { ram: { now: NET_TARGETS.avatarRam, max: NET_TARGETS.avatarRam, regen: NET_TARGETS.avatarRamRegen } },
    weapons: [netWeapon(PARTY_TARGETS.attack[g]!, NET_TARGETS.dice.minion + ENEMY_TARGETS.gradeDice[g]!)],
    ai: { focus: 1, floor: 1, prefer: 'weakest', mode: 'neural', fleeBelow: 0, prefer_slots: [i % 4 + 1], coverUse: 0.5 },
    tags: ['netrunner'],
    ...rest,
  }
  delete unit.hp
  return unit
}

/** 內海的一隻蕾絲（敵方）：ENEMIES 1.5 節內海表那一級、那個位階的數字。沒有生命，防火牆 11 ＋ 等級。 */
export function laceUnit(rank: UnitRank = 'minion', grade: Grade = 1, o: UnitOverrides & { name?: string } = {}): BattleUnitInit {
  const g = grade - 1
  const t = ENEMY_TARGETS
  const { weapon: _weapon, ...rest } = o
  const elitePlus = rank !== 'minion' && grade >= 4 ? 1 : 0
  const ram = NET_TARGETS.ram[rank][g]!
  const unit: BattleUnitInit = {
    name: o.name ?? '雜兵蕾絲', control: 'ai', grade, rank,
    attrs: { ...ATTRS }, skills: { composure: rank === 'minion' ? 0 : 2 },
    armor: NET_TARGETS.guard[g]!,
    load: { now: 0, max: t.load[rank][g]! }, layers: 0, layersMax: t.layers[rank], sensitivity: 50, sink: 0,
    ap: { now: t.ap[rank] + elitePlus, max: t.ap[rank] + elitePlus, regen: 3 }, pools: { ram: { now: ram, max: ram, regen: NET_TARGETS.ramRegen[g]! } },
    weapons: [netWeapon(NET_TARGETS.attack[g]!, NET_TARGETS.dice[rank] + t.gradeDice[g]!)], wield: 0, evade: 11 + grade, initBonus: 0, statuses: [],
    dmgMult: { hp: 1, load: 1 }, tags: ['lace'], quick: [], uses: {}, wounds: {},
    ext: {},
    ai: { focus: 1, floor: 1, mode: 'neural', fleeBelow: 0, prefer_slots: rank === 'boss' ? [3] : [1, 2], coverUse: 0.5 },
    ...rest,
  }
  return unit
}

/** 機甲的武器（測試用的一把：機槍，4d6 加等級骰，距離 1～6，彈匣 4；命中照那一級敵人的攻擊加值；W13：屬性反應、基本功操縱）。 */
export function testMechWeapon(grade: Grade = 1, o: Partial<BattleWeapon> = {}): BattleWeapon {
  const g = grade - 1
  return {
    id: 'mech_gun', name: '機甲機槍', class: 'lmg', dice: 4 + ENEMY_TARGETS.gradeDice[g]!, flat: 0, type: 'physical', range: [1, 6], pierce: 0,
    hit: ENEMY_TARGETS.attack[g]!, attr: 'reflex', skill: 'piloting', mag: { now: 4, max: 4 }, coverMult: 1, traits: [], ...o,
  }
}

/**
 * 一具測試用的機體（COMBAT_SYSTEM 9.3 節、ENEMIES 11.1 節的標準）：耐久＝同級精英生命 × 0.3（I 33、II 39、III 50、IV 62、V 75）、護甲 +4、
 * 每回合多回 2 點、持續 2 ＋ 等級（敵方機師的同步＝機甲的級）、回灌 20%（標準檔）、標籤 machine 與 hull、連結量 2、武器一把 testMechWeapon。
 * 給 run.mountHull（或放進單位的 ext.test_hull，讓 TEST_HULL 在開打時掛上）。
 */
export function testHull(grade: Grade = 1, o: Partial<BattleHullInit> = {}): BattleHullInit {
  const hp = Math.round(ENEMY_TARGETS.hp.elite[grade - 1]! * 0.3)
  return {
    id: 'test_mech', name: '測試機甲', hp: { now: hp, max: hp }, armor: 4, backlash: 0.2, ap: 2, turns: 2 + grade,
    tags: ['machine', 'hull'], links: 2, owner: 'test_hull', weapons: [testMechWeapon(grade)], ...o,
  }
}

/** TEST_HULL 讀的單位欄位：開打時要掛上的那一具（BattleHullInit）。 */
export const TEST_HULL_KEY = 'test_hull'

/**
 * 開打（battle.start）時，單位的 ext.test_hull 寫著一具機體的，用 run.mountHull 掛上（掛完把那個鍵拿掉）。
 * BATTLE_SETUPS.hull_duel 要它；makeBattleGame 看到情境裡有人帶 ext.test_hull、又沒給 features 時自動裝（加在 TEST_COMBAT 後面）。
 */
export const TEST_HULL: Feature = {
  id: 'test_hull',
  install(k) {
    k.battle.on('battle.start', 'test_hull', ({ run }) => {
      for (const u of Object.values(run.battle.units)) {
        const init = u.ext[TEST_HULL_KEY]
        if (!isRecord(init)) continue
        delete u.ext[TEST_HULL_KEY]
        run.mountHull(u, init as unknown as BattleHullInit)
      }
    })
  },
}

const raw = (unit: BattleUnitInit, slot?: number): UnitRef => ({ from: 'unit', unit: unit as unknown as Record<string, unknown>, ...(slot ? { slot } : {}) })

/**
 * 一個敵方的機師（精英；ENEMIES 11.1 節：機師本人的生命 ×0.7、傷害倍率約 0.5），開打時掛上 testHull（要 TEST_HULL）。
 * mount 是那一具 testHull 的覆蓋（耐久、turns……）。
 */
export function hullPilot(grade: Grade = 1, o: Omit<UnitOverrides, 'hull'> & { name?: string; mount?: Partial<BattleHullInit> } = {}): BattleUnitInit {
  const { mount: hull, ...rest } = o
  const hp = Math.round(ENEMY_TARGETS.hp.elite[grade - 1]! * 0.7)
  const base = enemyUnit('elite', grade, { name: '機師', ...rest })
  return {
    ...base, hp: rest.hp ?? { now: hp, max: hp }, dmgMult: rest.dmgMult ?? { hp: 0.5, load: 1 },
    skills: { ...base.skills, piloting: grade }, ext: { ...base.ext, [TEST_HULL_KEY]: testHull(grade, hull) },
  }
}
const partyOf = (grade: Grade): UnitRef[] => [0, 1, 2, 3].map((i) => raw(partyUnit(i, grade)))

/** 具名的戰鬥情境（dev/test-harness.md 第 1 節）。每一個回傳一份開打的設定；等級預設 I。 */
export const BATTLE_SETUPS = {
  /** 一場一般遭遇：同級的四人隊伍對四個雜兵（4 點，ENEMIES 第 13 節），遮蔽是「中」 */
  encounter: (grade: Grade = 1): BattleSetup => ({
    mode: 'meat', grade, cover: 'medium', allies: partyOf(grade),
    foes: [raw(enemyUnit('minion', grade, { name: '打手', weapon: 'knife' })), raw(enemyUnit('minion', grade)), raw(enemyUnit('minion', grade, { weapon: 'smg' })), raw(enemyUnit('minion', grade))],
    origin: { escapable: true, place: '測試用的倉庫' },
  }),
  /** 一般遭遇的另一種組法：兩個雜兵加一個精英（4.5 點） */
  encounterElite: (grade: Grade = 1): BattleSetup => ({
    mode: 'meat', grade, cover: 'medium', allies: partyOf(grade),
    foes: [raw(enemyUnit('minion', grade)), raw(enemyUnit('minion', grade, { weapon: 'smg' })), raw(enemyUnit('elite', grade, { weapon: 'rifle' }))],
    origin: { escapable: true, place: '測試用的倉庫' },
  }),
  /** 一場首領戰：一個首領加三個雜兵（8 點），遮蔽是「中」；不能脫離 */
  boss: (grade: Grade = 1): BattleSetup => ({
    mode: 'meat', grade, cover: 'medium', allies: partyOf(grade),
    foes: [raw(enemyUnit('minion', grade)), raw(enemyUnit('minion', grade, { weapon: 'smg' })), raw(enemyUnit('boss', grade)), raw(enemyUnit('minion', grade))],
    origin: { escapable: false, place: '測試用的頂樓' },
  }),
  /** 打感載的遭遇：四個用神經武器的雜兵（capture） */
  capture: (grade: Grade = 1): BattleSetup => ({
    mode: 'meat', grade, cover: 'medium', allies: partyOf(grade),
    foes: [0, 1, 2, 3].map(() => raw(enemyUnit('minion', grade, { capture: true }))),
    origin: { escapable: true, place: '測試用的走廊' },
  }),
  /**
   * 內海的一場：同級的四個化身對四個雜兵蕾絲（ENEMIES 1.5 節的內海表），遮蔽（防火牆）是「中」。
   * 要用 TEST_NET_COMBAT（makeBattleGame 看到內海的情境、又沒給 features 時自動裝它）。
   */
  net: (grade: Grade = 1): BattleSetup => ({
    mode: 'net', grade, cover: 'medium', allies: [0, 1, 2, 3].map((i) => raw(netAvatar(i, grade))),
    foes: [0, 1, 2, 3].map(() => raw(laceUnit('minion', grade))),
    origin: { escapable: true, place: '測試用的子網' },
  }),
  /**
   * 機體的一場（M6-core-hull）：我方一人（同級的主力，霰彈槍）對一個敵方的機師（hullPilot：精英，開打時由 TEST_HULL 用 run.mountHull 掛上 testHull），
   * 雙方都站第 1 格、全部暴露；不能脫離。要 TEST_HULL（makeBattleGame 沒給 features 時自動裝）
   */
  hull_duel: (grade: Grade = 1): BattleSetup => ({
    mode: 'meat', grade, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] },
    allies: [raw(partyUnit(0, grade))],
    foes: [raw(hullPilot(grade))],
    origin: { escapable: false, place: '測試用的停機坪' },
  }),
  /** 一定會輸的一場：主角一個人、只剩一口氣，對三個首領（戰敗的流程用） */
  hopeless: (grade: Grade = 1): BattleSetup => ({
    mode: 'meat', grade, cover: 'sparse',
    allies: [raw(partyUnit(1, grade, { hp: { now: 1, max: PARTY_TARGETS.hp[grade - 1]! }, evade: 0 }))],
    foes: [raw(enemyUnit('boss', grade)), raw(enemyUnit('boss', grade)), raw(enemyUnit('boss', grade))],
    origin: { escapable: false, place: '測試用的死巷' },
  }),
} satisfies Record<string, (grade?: Grade) => BattleSetup>
export type BattleScenarioId = keyof typeof BATTLE_SETUPS

const ATTACK = 'test.attack', RELOAD = 'test.reload', WATCH = 'test.watch'

/**
 * 一組最小的行動：攻擊（2 點，花彈匣 1 格；近戰只能打近身；帶 weapon_attack 的標籤）、換彈（1 點）、監視（2 點）。
 * 只用核心的基本動作；AI 的分數照 ENEMIES 4.3 節的基準（攻擊 2、命中率低於 35% 時 1；換彈 3、只剩一格 1；監視 1.5）。
 */
export const TEST_COMBAT: Feature = {
  id: 'test_combat',
  install(k) {
    const loaded = (u: BattleUnit) => {
      const w = wielded(u)
      return !!w && (!w.mag || w.mag.now >= 1)
    }
    const inReach = (u: BattleUnit, t: BattleUnit) => !wielded(u)?.traits.includes('melee') || distance(u, t) === 1
    k.battle.action({
      id: ATTACK, owner: 'test_combat', name: '攻擊', desc: '用手上的武器攻擊一個敵人。', group: 'attack', icon: 'shoot', tags: ['weapon_attack'], target: 'foe', order: 1,
      cost: (_v, u) => ({ ap: wielded(u)?.ap ?? 2 }),
      blocks: (_v, u) => (!wielded(u) ? ['手上沒有武器。'] : loaded(u) ? [] : ['彈匣空了，要先換彈。']),
      targets: (v, u) => unitsOf(v.battle, otherSide(u.side)).map((t) => ({ target: { unit: t.id }, blocks: inReach(u, t) ? [] : ['近戰只能打近身（雙方的第 1 格）。'] })),
      run: (run, u, target) => {
        if (target && 'unit' in target) run.attack(u, run.unit(target.unit))
      },
      auto: (run, u, t) => {
        if (!loaded(u) || !inReach(u, t)) return false
        run.attack(u, t, { label: '監視射擊', tags: ['watch'] })
        return true
      },
      aiScore: (v, u, t) => (t ? (v.hitChance(u, t) < 35 ? 1 : 2) : null),
    })
    k.battle.action({
      id: RELOAD, owner: 'test_combat', name: '換彈', desc: '把彈匣補滿。', group: 'supply', icon: 'reload', target: 'none', order: 1,
      cost: () => ({ ap: 1 }),
      blocks: (_v, u) => {
        const w = wielded(u)
        return !w?.mag ? ['這把武器不用換彈。'] : w.mag.now >= w.mag.max ? ['彈匣是滿的。'] : []
      },
      run: (run, u) => {
        const w = wielded(u)!
        w.mag!.now = w.mag!.max
        run.say(`${u.name} 換彈。`, 'reload', { unit: u.id }, u)
      },
      aiScore: (_v, u) => {
        const w = wielded(u)
        return !w?.mag ? null : w.mag.now === 0 ? 3 : w.mag.now === 1 && w.mag.max > 1 ? 1 : null
      },
    })
    k.battle.action({
      id: WATCH, owner: 'test_combat', name: '監視', desc: '到你的下一回合開始前，第一次有敵人站上暴露的格子，就自動朝他攻擊一次。', group: 'tactic', icon: 'watch', target: 'none', order: 2,
      cost: () => ({ ap: 2 }),
      blocks: (_v, u) => (u.watch ? ['已經在監視了。'] : []),
      run: (run, u) => {
        u.watch = { action: ATTACK }
        run.say(`${u.name} 監視：敵人一站上暴露的格子就開槍。`, 'watch', { unit: u.id }, u)
      },
    })
  },
}

export const TEST_ACTIONS = { ATTACK, RELOAD, WATCH }

const NET_ATTACK = 'test.net.attack', NET_REFILL = 'test.net.refill'
/** TEST_NET_COMBAT 的行動 id。 */
export const TEST_NET_ACTIONS = { ATTACK: NET_ATTACK, REFILL: NET_REFILL }

/**
 * 一組最小的內海行動（只在內海戰場）：攻擊（2 行動點加 1 RAM；沒有彈匣）、回填（1 行動點，RAM +2，吃 refill 的修正）。
 * 只用核心的基本動作；AI 的分數：攻擊 2（命中率低於 35% 時 1）、回填在 RAM 不夠打一下時 3。
 * 正式的行動表在 features/netcombat（M3）；裝了它就不要再裝這一組。
 */
export const TEST_NET_COMBAT: Feature = {
  id: 'test_net_combat',
  install(k) {
    const spare = (u: BattleUnit) => u.pools.ram?.now ?? 0
    k.battle.action({
      id: NET_ATTACK, owner: 'test_net_combat', name: '攻擊', desc: '用裝著的攻擊構裝攻擊一個敵人，花 1 點 RAM。', group: 'attack', icon: 'shoot', tags: ['weapon_attack'], modes: ['net'], target: 'foe', order: 1,
      cost: (_v, u) => ({ ap: wielded(u)?.ap ?? 2, ram: wielded(u)?.pool?.ram ?? 1 }),
      blocks: (_v, u) => (wielded(u) ? [] : ['手上沒有攻擊構裝。']),
      targets: (v, u) => unitsOf(v.battle, otherSide(u.side)).map((t) => ({ target: { unit: t.id }, blocks: [] })),
      run: (run, u, target) => {
        if (target && 'unit' in target) run.attack(u, run.unit(target.unit))
      },
      aiScore: (v, u, t) => (t && wielded(u) ? (v.hitChance(u, t) < 35 ? 1 : 2) : null),
    })
    k.battle.action({
      id: NET_REFILL, owner: 'test_net_combat', name: '回填', desc: '把 RAM 補回 2 點。', group: 'supply', icon: 'refill', modes: ['net'], target: 'none', order: 1,
      cost: () => ({ ap: 1 }),
      blocks: (_v, u) => {
        const p = u.pools.ram
        return !p ? ['沒有 RAM 可以補。'] : p.now >= p.max ? ['RAM 是滿的。'] : []
      },
      run: (run, u) => {
        const p = u.pools.ram!
        const got = Math.min(p.max - p.now, Math.max(0, 2 + run.mods('refill', u).reduce((s, x) => s + x.value, 0)))
        p.now += got
        run.say(`${u.name} 回填：RAM +${got}。`, 'support', { unit: u.id, ram: got }, u)
      },
      aiScore: (_v, u) => (u.pools.ram && spare(u) < 1 ? 3 : null),
    })
  },
}

export interface BattleGameSetup extends GameSetup {
  /** 具名的情境，或直接給開打的設定 */
  battle?: BattleScenarioId | BattleSetup
  grade?: Grade
}

/** 這份設定裡有沒有人帶著開打時要掛上的機體（ext.test_hull）。 */
const wantsHull = (setup: BattleSetup): boolean =>
  [...setup.allies, ...setup.foes].some((ref) => isRecord(ref.unit) && isRecord(ref.unit.ext) && isRecord(ref.unit.ext[TEST_HULL_KEY]))

/**
 * 一局已經開打的遊戲：狀態來自工廠，戰鬥來自具名的情境（預設是一般遭遇）。
 * 沒有給 features 時裝 TEST_COMBAT（內海的情境裝 TEST_NET_COMBAT；有人帶 ext.test_hull 的再加 TEST_HULL）；給了 features 就照給的（現實戰鬥的功能做完之後，測試給 allFeatures()）。
 */
export function makeBattleGame(o: BattleGameSetup = {}): TestGame {
  const setup = typeof o.battle === 'object' ? o.battle : BATTLE_SETUPS[o.battle ?? 'encounter'](o.grade ?? 1)
  // 內海的情境裝內海的那一組行動，其餘是現實的那一組
  const test = makeGame({ ...o, features: o.features ?? [setup.mode === 'net' ? TEST_NET_COMBAT : TEST_COMBAT, ...(wantsHull(setup) ? [TEST_HULL] : [])] })
  test.game.startBattle(setup)
  return test
}

/**
 * 讓程式把這場戰鬥打完（雙方都由 AI 選動作），回傳結果與走了幾步。打不完（超過 maxSteps）丟錯。
 * 只打到分出結果；結束的結算（game.finishBattle）由呼叫的人做。
 */
export function playOut(game: Game, maxSteps = 2000): { outcome: string; steps: number; rounds: number } {
  let steps = 0
  while (game.battle && !game.battle.result) {
    if (++steps > maxSteps) throw new Error(`戰鬥打了 ${maxSteps} 步還沒分出結果`)
    const r = game.battleNext({ anyone: true })
    if (r.status !== 'applied') throw new Error(`自動戰鬥的一步沒有成立：${(r.reasons ?? []).join(' ')}`)
  }
  if (!game.battle?.result) throw new Error('現在沒有在戰鬥')
  return { outcome: game.battle.result.outcome, steps, rounds: game.battle.round }
}

/**
 * 讓一個 BattleRun 照給的順序出骰面（d20、d6 都從這一串拿；0～1 的亂數拿到的是「值 ÷ 100」）。用完就丟錯。
 * 規則的測試用它把每一顆骰釘死；整場戰鬥的測試用種子。
 */
export function fixDice<T extends { roll(count: number, sides: number): number[]; rand(): number }>(run: T, values: number[]): T {
  const queue = [...values]
  const take = (what: string): number => {
    if (!queue.length) throw new Error(`fixDice：骰面用完了（還要一顆 ${what}）`)
    return queue.shift()!
  }
  run.roll = (count, sides) => Array.from({ length: count }, () => take(`d${sides}`))
  run.rand = () => take('亂數') / 100
  return run
}
