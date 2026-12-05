// M6-construct：內海的構裝體（dev/work/M6-construct.md；ITEMS 11.6 節；CYBERSPACE 4.2、第 5 節的機師列、6.4 節；SKILL_TREES 機師「編隊」的內海欄；DATA 7.3 節；dev/adr/0021 第二節末、W14；不變式 870～879）。
// 內容用測試自帶的最小假資料（四件構裝體、一件駕駛艙、一件武器構裝）；戰鬥的部分走不經過提交的內海戰鬥（和 M3-netcombat 同一套），修復走真正的 deck 報告（makeDiveGame：站在潛艙店）。
// 構裝體的容器（掛上、拿下、溢出、回灌、停機）是核心的；這一張測的是 netcombat 的 net_body 與 deck 的格式、打爛的記號、修復。

import { describe, expect, it } from 'vitest'
import type { BattleInput, BattleUnit, Condition, ContentEntry, ContentPack, Feature, GameState, GridCtx, Kernel, MarkerDef } from '../../src'
import { BattleBlocked, BattleRun, MOVE, battleOptions, beginTurn, clone, createKernel, endBattle, performAction, readyFeatures, rollCheck, setupBattle, toMinutes } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { BODY_REPAIR_ACTION, bodyRepairBlock, bodyRepairDraft, bodyRepairPrice, bodyRepairRows, deckFeature, deckView } from '../../src/features/deck'
import { bodyRepairProblems, bodyRepairRules, constructProblems, DEFAULT_BODY_REPAIR, extValue } from '../../src/features/deck/model'
import { BODY_ACTION, BODY_STATUS, DEFAULT_BODY_RULES, bodyBacklash, bodyBlocks, bodyRules, netcombatFeature, netcombatRules } from '../../src/features/netcombat'
import { bodyRuleProblems, ruleProblems } from '../../src/features/netcombat/model'
import { allFeatures } from '../../src/features'
import { diveIn, fixDice, laceUnit, makeDiveGame, makeState, netAvatar } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 假資料 ----

const STATUSES = [
  ...(['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: `一類構裝（${s}）被干擾，停用一回合。`, until: 'own_turn_end', turns: 1, kind: 'debuff' })),
  { id: BODY_STATUS, name: '構裝體的重量', desc: '構裝體太重，啟動期間不能換位。', no_move: true, until: 'battle_end', turns: 1, kind: 'debuff' },
]
const SKILLS = [
  { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' },
  { id: 'brawl', name: '格鬥', attr: 'body', desc: '格鬥。' },
  { id: 'sync', name: '同步', attr: 'resolve', desc: '同步。' },
  { id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' },
]
const WEAPON_CLASSES = [
  { id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' },
  { id: 'melee', name: '近戰', dice: 3, type: 'physical', range: [1, 1], cover_mult: 0, pierce: 0, traits: ['melee'], attr: 'body', skill: 'brawl' },
]
const cs = (id: string, cls: string, o: Rec = {}) => ({ id, class: cls, name: id, grade: 1, legal: 'free', ...o })
const FIST = { name: '愛的鐵拳', dice: '5d6', type: 'neural', range: [1, 1], ram: 1, traits: ['melee'] }
const HORN = { name: '號角', dice: '6d6', type: 'neural', range: [1, 4], ram: 2, traits: ['blast'] }

/** 巨大少女（I 級、耐久 40、防護 +3、持續 +1）；守門人（II 級、耐久照級 50／60／70、防護 +4、武器寫 id、啟動時追蹤度 +5）；天使像（III、只有深檔）；鐵處女（II、不能換位）。 */
const GIANT = cs('cs_giant', 'body', { name: '巨大少女', grade: 1, slots: 2, durability: 40, guard_bonus: 3, weapon: FIST, traits: ['lasting_plus_1'], repair_fee: 170, repair_coef: 0.7 })
const GATE = cs('cs_gatekeeper', 'body', { name: '守門人', grade: 2, durability: [50, 60, 70], guard_bonus: 4, weapon: 'cs_gate_wpn', traits: ['gate_trace_5'], repair_fee: 1300 })
const ANGEL = cs('cs_angel', 'body', { name: '天使像', grade: 3, durability: 60, guard_bonus: 4, weapon: HORN, traits: ['deep_only'] })
const MAIDEN = cs('cs_maiden', 'body', { name: '鐵處女', grade: 2, durability: 70, guard_bonus: 5, weapon: { ...FIST, name: '刑架', dice: '4d6' }, traits: ['no_move'] })
const COCKPIT = cs('cs_cockpit', 'unique', { name: '駕駛艙', series: 'cockpit' })
const GATE_WPN = cs('cs_gate_wpn', 'weapon', { name: '閘', archetype: 'pistol', type: 'neural', ram: 1, dice: '4d6', range: [1, 4] })

const PACK = {
  id: 'construct_test',
  content: { battle_status: STATUSES, skill: SKILLS, weapon_class: WEAPON_CLASSES, construct: [GIANT, GATE, ANGEL, MAIDEN, COCKPIT, GATE_WPN] },
} as unknown as ContentPack

/** 測試自己的 ability 條件：回答 learned 集合裡有沒有這個人。 */
function abilityFeature(learned: Set<string>): Feature {
  return {
    id: 'construct_test_ability',
    install(k) {
      k.conditions.register<Condition & { id?: string; who?: string }>({
        kind: 'ability', owner: 'construct_test_ability', validate: () => [],
        test: (c, ctx) => !!c.who && learned.has(`${c.who}:${c.id}`) && !!ctx.state.actors[c.who],
      })
    },
  }
}

// ---- 單位與戰場 ----

type Piece = { id: string; class: string; grade?: number; wrecked?: boolean }
const DECK = (constructs: Piece[]) => ({ grade: 4, firewall: 12, slots: [] as string[], constructs: constructs.map((c) => ({ grade: 1, ...c })) })
const NET = (o: Rec = {}) => ({ sync: 'standard', sync_max: 'full', broken: [] as string[], ...o })
const body = (id: string, o: Partial<Piece> = {}): Piece => ({ id, class: 'body', ...o })
const cockpit: Piece = { id: 'cs_cockpit', class: 'unique' }
/** 一位駕駛構裝體的化身：同步 3、感載上限 100、防護 0、甲板 4 級；沒有 actor（ability 的測試另給）。 */
const driver = (pieces: Piece[], o: Rec = {}) => netAvatar(0, 1, { armor: 0, load: { now: 0, max: 100 }, skills: { firearms: 2, brawl: 2, sync: 3 }, ext: { net: NET(), deck: DECK(pieces) }, ...o } as never)
const lace = (o: Rec = {}) => laceUnit('elite', 1, { ext: { net: NET() }, dmgMult: { hp: 1, load: 1 }, ...o } as never)
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })
const setup = (allies: unknown[], foes: unknown[] = [lace()], more: Rec = {}) => ({ mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: allies.map(raw), foes: foes.map(raw), ...more }) as never

interface Arena {
  k: Kernel
  state: GameState
  battle: ReturnType<typeof setupBattle>['battle']
  run(dice?: number[]): BattleRun
  a(i: number): BattleUnit
  f(i: number): BattleUnit
}

function arena(s: unknown, o: { features?: Feature[]; packs?: ContentPack[] } = {}): Arena {
  const k = createKernel(o.features ?? [deckFeature, netcombatFeature, combatFeature])
  for (const p of o.packs ?? [PACK]) k.content.loadPack(p)
  readyFeatures(k)
  const state = makeState()
  const battle = clone(setupBattle(k, state, s as never).battle)
  state.battle = battle
  return {
    k, state, battle,
    run: (dice) => (dice ? fixDice(new BattleRun(k, state, battle), dice) : new BattleRun(k, state, battle)),
    a: (i) => battle.units[`a${i}`]!,
    f: (i) => battle.units[`f${i}`]!,
  }
}

const turnTo = (a: Arena, id: string): BattleUnit => {
  const b = a.battle
  b.turn = b.order.indexOf(id)
  const u = b.units[id]!
  u.ap.now = u.ap.max
  u.control = 'player'
  return u
}
const defOf = (a: Arena, id: string) => a.k.battle.getAction(id)!
const blocksOf = (a: Arena, u: BattleUnit): string[] => bodyBlocks(a.run(), u)
/** 做「啟動構裝體」這個行動（花行動點、發 action.done）。 */
function activate(a: Arena, u: BattleUnit, run: BattleRun = a.run()): BattleRun {
  performAction(run, u, defOf(a, BODY_ACTION), null, { action: BODY_ACTION } as BattleInput)
  return run
}
const sink = (u: BattleUnit): number => u.sink

// ---------------------------------------------------------------------------------------------

describe('格式：構裝體的欄位、四款特性、修復的規則表', () => {
  const base = { id: 'x', class: 'body', name: 'x', grade: 2, legal: 'free' }
  const problems = (o: Rec) => constructProblems(createKernel([deckFeature, netcombatFeature]), { ...base, ...o })

  it('四件假資料合格；耐久寫數字或陣列、武器寫 id 或內嵌、needs 寫 unique:／sync>=', () => {
    expect(problems({ ...GIANT })).toEqual([])
    expect(problems({ ...GATE })).toEqual([])
    expect(problems({ ...ANGEL, needs: ['unique:cockpit', 'sync>=3'] })).toEqual([])
    // 其他欄位都不是必填（舊的資料只寫 class: body）
    expect(problems({ slots: 2 })).toEqual([])
    expect(problems({})).toEqual([])
  })

  it('壞的欄位各自指出來：耐久、防護加值、武器、needs、特性（封閉）、槽數、修復費', () => {
    expect(problems({ durability: 0 }).join()).toMatch(/durability/)
    expect(problems({ durability: [] }).join()).toMatch(/durability/)
    expect(problems({ durability: [50, 0] }).join()).toMatch(/durability/)
    expect(problems({ durability: 'x' }).join()).toMatch(/durability/)
    expect(problems({ guard_bonus: -1 }).join()).toMatch(/guard_bonus/)
    expect(problems({ weapon: 3 }).join()).toMatch(/weapon/)
    expect(problems({ weapon: { name: 'x', dice: 'abc', type: 'plasma', ram: -1 } }).join()).toMatch(/weapon\.dice[\s\S]*weapon\.type[\s\S]*weapon\.ram/)
    expect(problems({ weapon: { ...FIST, color: 'red' } }).join()).toMatch(/weapon\.color：沒有這個欄位/)
    expect(problems({ needs: 'unique:cockpit' }).join()).toMatch(/needs/)
    expect(problems({ needs: ['cockpit'] }).join()).toMatch(/needs「cockpit」/)
    expect(problems({ traits: ['gate_trace_5', 'lasting_plus_1', 'deep_only', 'no_move'] })).toEqual([])
    expect(problems({ traits: ['flying'] }).join()).toMatch(/traits「flying」/)
    expect(problems({ traits: ['no_move', 'no_move'] }).join()).toMatch(/重複/)
    expect(problems({ slots: 1 }).join()).toMatch(/2 個構裝槽/)
    expect(problems({ repair_fee: -5 }).join()).toMatch(/repair_fee/)
    expect(problems({ repair_coef: 0 }).join()).toMatch(/repair_coef/)
  })

  it('引用檢查：武器寫 id 指到不存在的構裝、內嵌的原型不存在，載入之後被找出來', () => {
    const a = arena(setup([driver([])]))
    a.k.content.load('construct', [cs('cs_lost_w', 'body', { weapon: 'cs_nothing' }), cs('cs_lost_a', 'body', { weapon: { ...FIST, archetype: 'nothing_class' } })])
    const refs = a.k.content.checkRefs().join()
    expect(refs).toMatch(/cs_nothing/)
    expect(refs).toMatch(/nothing_class/)
  })

  it('規則表：netcombat_rule 的 body、deck_rule 的 body_repair 有預設、可以被資料蓋掉、格式不對的擋下', () => {
    const a = arena(setup([driver([])]))
    expect(bodyRules(a.k)).toEqual(DEFAULT_BODY_RULES)
    expect(DEFAULT_BODY_RULES).toEqual({ activate_ap: 3, hull_ap: 2, turns_base: 2, backlash_pct: 20, break_load: 15, gate_trace: 5, ability: 'sk_pilot_formation', ability_name: '編隊' })
    expect(bodyRuleProblems({ activate_ap: 9 }).join()).toMatch(/activate_ap/)
    expect(bodyRuleProblems({ color: 1 }).join()).toMatch(/color：沒有這個欄位/)
    expect(bodyRuleProblems({ ability: '' }).join()).toMatch(/ability/)
    expect(ruleProblems({ id: 'default', body: { break_load: 20 } })).toEqual([])
    expect(ruleProblems({ id: 'default', body: { break_load: 200 } }).join()).toMatch(/break_load/)
    a.k.content.load('netcombat_rule', [{ id: 'default', body: { break_load: 20, backlash_pct: 25 } }])
    expect(bodyRules(a.k)).toEqual({ ...DEFAULT_BODY_RULES, break_load: 20, backlash_pct: 25 })
    // 壞掉的整筆不採用
    expect(netcombatRules(a.k).refill).toBe(2)
    expect(DEFAULT_BODY_REPAIR).toEqual({ per_point: { 1: 12, 2: 40, 3: 130, 4: 480, 5: 480 }, factor: 0.5, round: 10, self_pct: 50, minutes: 480, dc_base: 10, dc_per_grade: 2, factory_mult: 1.5 })
    expect(bodyRepairProblems({ minutes: 5000 }).join()).toMatch(/minutes/)
    expect(bodyRepairProblems({ per_point: { 9: 1 } }).join()).toMatch(/per_point/)
    expect(bodyRepairProblems({ rate: 1 }).join()).toMatch(/rate：沒有這個欄位/)
    expect(bodyRepairRules(a.k)).toEqual(DEFAULT_BODY_REPAIR)
    a.k.content.load('deck_rule', [{ id: 'default', body_repair: { self_pct: 40, per_point: { 2: 50 } } }])
    expect(bodyRepairRules(a.k)).toMatchObject({ self_pct: 40, minutes: 480, per_point: { 1: 12, 2: 50, 3: 130 } })
  })
})

describe('啟動：五個條件各自擋下、原因句對', () => {
  it('沒有裝構裝體：沒有這個行動（has 是 false），直接問原因是「甲板上沒有裝構裝體。」；拿掉 deck 一樣', () => {
    const a = arena(setup([driver([cockpit])]))
    expect(defOf(a, BODY_ACTION).has!(a.run(), a.a(1))).toBe(false)
    expect(blocksOf(a, a.a(1))).toEqual(['甲板上沒有裝構裝體。'])
    turnTo(a, 'a1')
    expect(battleOptions(a.k, a.state)!.actions.map((x) => x.id)).not.toContain(BODY_ACTION)
  })

  it('沒有駕駛艙：「沒有裝專屬構裝「駕駛艙」：巨大少女要有它才能啟動。」；裝了就過；標籤 unique:cockpit 也算', () => {
    const a = arena(setup([driver([body('cs_giant')]), driver([body('cs_giant'), cockpit]), driver([body('cs_giant')], { tags: ['netrunner', 'unique:cockpit'] })]))
    expect(blocksOf(a, a.a(1))).toEqual(['沒有裝專屬構裝「駕駛艙」：巨大少女要有它才能啟動。'])
    expect(blocksOf(a, a.a(2))).toEqual([])
    expect(blocksOf(a, a.a(3))).toEqual([])
    // 灰著的行動在圓環上看得到、原因寫出來
    turnTo(a, 'a1')
    const o = battleOptions(a.k, a.state)!.actions.find((x) => x.id === BODY_ACTION)!
    expect(o.ok).toBe(false)
    expect(o.blocks).toEqual(['沒有裝專屬構裝「駕駛艙」：巨大少女要有它才能啟動。'])
    expect(o.icon).toBe('body')
    expect(o.cost).toEqual({ ap: 3 })
    expect(() => activate(a, a.a(1))).toThrow(BattleBlocked)
    expect(a.a(1).hull).toBeUndefined()
  })

  it('needs 自己寫的：換成別的專屬構裝名字，原因照名字；sync>=N 把同步的要求拉高', () => {
    const a = arena(setup([driver([body('cs_giant'), cockpit])]), { packs: [PACK, { id: 'n', content: { construct: [cs('cs_odd', 'body', { name: '怪構裝體', needs: ['unique:cockpit', 'unique:spark', 'sync>=5'], durability: 10, weapon: FIST })] } } as unknown as ContentPack] })
    const u = a.a(1)
    u.ext.deck = DECK([body('cs_odd'), cockpit])
    expect(blocksOf(a, u)).toEqual(['沒有裝專屬構裝「spark」：怪構裝體要有它才能啟動。', '同步不夠：要 5，你是 3。'])
  })

  it('打爛了的：「構裝體還沒修好。」', () => {
    const a = arena(setup([driver([body('cs_giant', { wrecked: true }), cockpit])]))
    expect(blocksOf(a, a.a(1))).toEqual(['構裝體還沒修好。'])
    // 兩件裝著、一件打爛：挑沒打爛的那一件
    const b = arena(setup([driver([body('cs_giant', { wrecked: true }), body('cs_maiden'), cockpit])]))
    expect(blocksOf(b, b.a(1))).toEqual([])
    activate(b, turnTo(b, 'a1'))
    expect(b.a(1).hull!.id).toBe('cs_maiden')
  })

  it('同步不夠：要的是構裝體的級（基本功「同步」），原因寫出缺多少', () => {
    const a = arena(setup([driver([body('cs_gatekeeper'), cockpit], { skills: { sync: 1 } }), driver([body('cs_gatekeeper'), cockpit], { skills: { sync: 2 } }), driver([body('cs_giant'), cockpit], { skills: {} })]))
    expect(blocksOf(a, a.a(1))).toEqual(['同步不夠：要 2，你是 1。'])
    expect(blocksOf(a, a.a(2))).toEqual([])
    expect(blocksOf(a, a.a(3))).toEqual(['同步不夠：要 1，你是 0。'])
  })

  it('沒學「編隊」：條件 ability 有人註冊才問；學了就過；沒有人註冊當作有；不是角色的單位不問', () => {
    const learned = new Set<string>()
    const feats = (l: Set<string>) => [deckFeature, netcombatFeature, combatFeature, abilityFeature(l)]
    const mk = (l: Set<string>) => arena(setup([driver([body('cs_giant'), cockpit], { actor: 'pc' })]), { features: feats(l) })
    const a = mk(learned)
    expect(blocksOf(a, a.a(1))).toEqual(['還沒學會「編隊」，不能啟動構裝體。'])
    const b = mk(new Set(['pc:sk_pilot_formation']))
    expect(blocksOf(b, b.a(1))).toEqual([])
    // 條件沒有人註冊
    const c = arena(setup([driver([body('cs_giant'), cockpit], { actor: 'pc' })]))
    expect(c.k.conditions.kinds()).not.toContain('ability')
    expect(blocksOf(c, c.a(1))).toEqual([])
    // 沒有 actor 的單位（敵人、直接給的單位）不問
    const d = arena(setup([driver([body('cs_giant'), cockpit])]), { features: feats(learned) })
    expect(blocksOf(d, d.a(1))).toEqual([])
    // 規則表可以換要的技能與名字
    const e = mk(new Set(['pc:sk_other']))
    e.k.content.load('netcombat_rule', [{ id: 'default', body: { ability: 'sk_other', ability_name: '別的' } }])
    expect(blocksOf(e, e.a(1))).toEqual([])
    e.k.content.load('netcombat_rule', [{ id: 'default', body: { ability: 'sk_missing', ability_name: '別的' } }])
    expect(blocksOf(e, e.a(1))).toEqual(['還沒學會「別的」，不能啟動構裝體。'])
  })

  it('這一場已經啟動過了：解除或打爛之後也不能再啟動；身上已經有機體也擋', () => {
    const a = arena(setup([driver([body('cs_giant'), cockpit])]))
    const u = turnTo(a, 'a1')
    activate(a, u)
    expect(blocksOf(a, u)).toEqual(['這一場已經啟動過了。'])
    a.run().dropHull(u, 'manual')
    expect(u.hull).toBeUndefined()
    expect(blocksOf(a, u)).toEqual(['這一場已經啟動過了。'])
    u.ap.now = u.ap.max
    expect(() => activate(a, u)).toThrow(/這一場已經啟動過了/)
    // 別的功能直接掛了機體：沒有「啟動過」的記號，擋的是「已經有機體」
    const b = arena(setup([driver([body('cs_giant'), cockpit])]))
    b.run().mountHull(b.a(1), { id: 'x', name: 'x', hp: { now: 5, max: 5 }, armor: 0, backlash: 0.1, track: 'load', owner: 'other' })
    expect(blocksOf(b, b.a(1))).toEqual(['身上已經有機體了。'])
  })

  it('資料不完整（沒寫耐久或武器）：說清楚、啟動不了；一次說清楚所有沒夠的條件', () => {
    const bare = cs('cs_bare', 'body', { name: '空殼' })
    const a = arena(setup([driver([body('cs_bare')], { skills: { sync: 0 } })]), { packs: [PACK, { id: 'b', content: { construct: [bare] } } as unknown as ContentPack] })
    expect(blocksOf(a, a.a(1))).toEqual(['沒有裝專屬構裝「駕駛艙」：空殼要有它才能啟動。', '查不到空殼的耐久或武器：資料不完整。', '同步不夠：要 1，你是 0。'])
  })
})

describe('啟動之後：機體的數字、傷害先打構裝體、回灌照檔位、本人不加沉溺', () => {
  it('巨大少女：耐久 40、防護 +3、行動點 +2、2＋同步＋1 回合、武器換成愛的鐵拳（近身、RAM 1）、回灌 20%、track load；花 3 點行動點', () => {
    const a = arena(setup([driver([body('cs_giant'), cockpit])]))
    const u = turnTo(a, 'a1')
    const ap = u.ap.now
    const regular = u.weapons.map((w) => w.id)
    const run = activate(a, u)
    expect(u.ap.now).toBe(ap - 3)
    expect(u.hull).toMatchObject({ id: 'cs_giant', name: '巨大少女', hp: { now: 40, max: 40 }, armor: 3, backlash: 0.2, turns: 6, ap: 2, track: 'load', owner: 'netcombat', ext: { body: 'cs_giant', grade: 1 } })
    expect(u.weapons).toHaveLength(1)
    expect(u.weapons[0]).toMatchObject({ id: 'cs_giant:weapon', name: '愛的鐵拳', dice: 5, type: 'neural', range: [1, 1], pool: { ram: 1 } })
    expect(u.weapons[0]!.traits).toContain('melee')
    expect(u.weapons[0]!.mag).toBeUndefined()
    expect(u.ext.net).toMatchObject({ body: { id: 'cs_giant', used: true } })
    expect(run.beats.some((b) => b.tag === 'hull' && b.data?.mount === true && b.text.includes('巨大少女'))).toBe(true)
    // 拿下之後換回原本的武器
    a.run().dropHull(u, 'manual')
    expect(u.weapons.map((w) => w.id)).toEqual(regular)
  })

  it('守門人（II 級）：耐久照級（陣列第 2 項 60）、武器寫 id（閘：4d6、距離 1～4）；甲板夾級時照甲板的級', () => {
    const a = arena(setup([driver([body('cs_gatekeeper', { grade: 2 }), cockpit]), driver([body('cs_gatekeeper', { grade: 1 }), cockpit]), driver([body('cs_gatekeeper', { grade: 9 }), cockpit])]))
    const [u1, u2, u3] = [a.a(1), a.a(2), a.a(3)]
    activate(a, turnTo(a, 'a1'))
    activate(a, turnTo(a, 'a2'))
    activate(a, turnTo(a, 'a3'))
    expect(u1.hull).toMatchObject({ hp: { now: 60, max: 60 }, armor: 4, turns: 5 })
    expect(u2.hull!.hp.max).toBe(50)
    expect(u3.hull!.hp.max).toBe(70)
    expect(u1.weapons[0]).toMatchObject({ id: 'cs_gate_wpn', name: '閘', dice: 4, range: [1, 4], type: 'neural', pool: { ram: 1 } })
    // 原型 pistol 的命中屬性與基本功；內海沒有彈匣
    expect(u1.weapons[0]).toMatchObject({ class: 'pistol', attr: 'reflex', skill: 'firearms' })
    expect(u1.weapons[0]!.mag).toBeUndefined()
  })

  it('神經與快感傷害先扣構裝體（防護照 +3 扣）、回灌 20% 進機師的感載、機師本人不加沉溺', () => {
    const a = arena(setup([driver([body('cs_giant'), cockpit], { sensitivity: 100 })]))
    const u = turnTo(a, 'a1')
    activate(a, u)
    const run = a.run()
    const r1 = run.damage(u, 20, 'neural', a.f(1))
    expect(r1).toEqual({ dealt: 17, track: 'hull' })
    expect(u.hull!.hp.now).toBe(23)
    // 回灌是準確的感載（17 × 20% 四捨五入 = 3），不乘機師的敏感度（100）
    expect(u.load!.now).toBe(3)
    const r2 = run.damage(u, 13, 'pleasure', a.f(1))
    expect(r2).toEqual({ dealt: 10, track: 'hull' })
    expect(u.hull!.hp.now).toBe(13)
    expect(u.load!.now).toBe(3 + 2)
    // W14：打在構裝體上的快感不加沉溺
    expect(sink(u)).toBe(0)
    // 對照：沒穿構裝體的人挨同一筆快感，沉溺 +1、感載照敏感度乘
    const bare = arena(setup([driver([body('cs_giant'), cockpit], { sensitivity: 100 })]))
    const v = bare.a(1)
    bare.run().damage(v, 13, 'pleasure', bare.f(1))
    expect(sink(v)).toBe(1)
    expect(v.load!.now).toBeGreaterThan(13)
    // 不乘機師的 load_taken_pct（深檔的 150% 是機師的身體）：深檔的機師穿著構裝體，構裝體吃的還是原本的量
    const deep = arena(setup([driver([body('cs_giant'), cockpit], { ext: { net: NET({ sync: 'deep' }), deck: DECK([body('cs_giant'), cockpit]) } })]))
    const d = turnTo(deep, 'a1')
    activate(deep, d)
    deep.run().damage(d, 20, 'neural', deep.f(1))
    expect(d.hull!.hp.now).toBe(40 - 17)
    expect(d.load!.now).toBe(Math.round(17 * 0.3))
  })

  it('溢出的傷害丟掉（不打機師）；開艙之前機師本人只挨回灌', () => {
    const a = arena(setup([driver([body('cs_giant'), cockpit])]))
    const u = turnTo(a, 'a1')
    activate(a, u)
    a.run().damage(u, 24, 'neural', a.f(1))
    expect(u.hull!.hp.now).toBe(40 - 21)
    expect(u.load!.now).toBe(Math.round(21 * 0.2))
  })

  it('換檔之後回灌跟著變：淺 10%、標準 20%、深 30%、全 50%（20% × 檔位的倍率）；回灌照新的檔位算', () => {
    const a = arena(setup([driver([body('cs_giant'), cockpit])]))
    const u = turnTo(a, 'a1')
    activate(a, u)
    const view = a.run()
    expect([bodyBacklash(view, 'shallow'), bodyBacklash(view, 'standard'), bodyBacklash(view, 'deep'), bodyBacklash(view, 'full')]).toEqual([0.1, 0.2, 0.3, 0.5])
    const shiftTo = (gear: string, t: BattleUnit) => {
      t.uses['turn:shift'] = 0
      performAction(a.run(), t, defOf(a, 'net_shift'), null, { action: 'net_shift', pick: { gear } } as BattleInput)
    }
    shiftTo('deep', u)
    expect(u.hull!.backlash).toBe(0.3)
    shiftTo('full', u)
    expect(u.hull!.backlash).toBe(0.5)
    shiftTo('shallow', u)
    expect(u.hull!.backlash).toBe(0.1)
    shiftTo('standard', u)
    expect(u.hull!.backlash).toBe(0.2)
    // 換檔之後挨的一筆：照淺檔 10%
    shiftTo('shallow', u)
    a.run().damage(u, 20, 'neural', a.f(1))
    expect(u.load!.now).toBe(Math.round(17 * 0.1))
    // 別人（net.sync 的效果）把他推到全檔，回灌也跟著
    const run = a.run()
    run.effects([{ op: 'net.sync', to: 'full' }], { user: a.f(1), target: { unit: u.id }, source: { kind: 'item', id: 'x', name: 'x' } })
    expect(u.hull!.backlash).toBe(0.5)
    // 沒穿構裝體的人換檔不受影響（沒有機體可以改）
    const b = arena(setup([driver([body('cs_giant'), cockpit])]))
    performAction(b.run(), turnTo(b, 'a1'), defOf(b, 'net_shift'), null, { action: 'net_shift', pick: { gear: 'deep' } } as BattleInput)
    expect(b.a(1).hull).toBeUndefined()
  })

  it('規則表可以改回灌的基本百分比、啟動的行動點與每回合多回的行動點', () => {
    const a = arena(setup([driver([body('cs_giant'), cockpit])]))
    a.k.content.load('netcombat_rule', [{ id: 'default', body: { backlash_pct: 30, activate_ap: 2, hull_ap: 1, turns_base: 3 } }])
    const u = turnTo(a, 'a1')
    const ap = u.ap.now
    activate(a, u)
    expect(u.ap.now).toBe(ap - 2)
    expect(u.hull).toMatchObject({ backlash: 0.3, ap: 1, turns: 3 + 3 + 1 })
  })

  it('構裝體的武器打得出去：花 RAM、打在對方身上（走既有的 net_melee）；每回合多回的行動點由核心給', () => {
    const a = arena(setup([driver([body('cs_giant'), cockpit])], [lace({ hp: undefined })]))
    const u = turnTo(a, 'a1')
    activate(a, u)
    const ram = u.pools.ram!.now
    const run = a.run()
    performAction(run, u, defOf(a, 'net_melee'), { unit: 'f1' }, { action: 'net_melee', target: { unit: 'f1' } } as BattleInput)
    expect(u.pools.ram!.now).toBe(ram - 1)
    expect(run.beats.some((b) => b.tag === 'attack' || b.text.includes('愛的鐵拳') || b.text.includes('攻擊'))).toBe(true)
    // 每回合開始多回 2 點（hull.ap；核心給，不算在全身 +1 的額度裡）
    u.ap.now = 0
    u.ap.max = 20
    u.uses.turns = 1
    beginTurn(a.run(), u)
    expect(u.ap.now).toBe(u.ap.regen + 2)
  })
})

describe('四款特性：deep_only、no_move、lasting_plus_1、gate_trace_5', () => {
  it('deep_only（天使像）：標準檔「天使像只有深檔以上能啟動（現在是標準檔）。」；深檔與全檔開得了；啟動之後換回淺檔不影響', () => {
    const mk = (sync: string) => arena(setup([driver([body('cs_angel', { grade: 3 }), cockpit], { skills: { sync: 3 }, ext: { net: NET({ sync }), deck: DECK([body('cs_angel', { grade: 3 }), cockpit]) } })]))
    const std = mk('standard')
    expect(blocksOf(std, std.a(1))).toEqual(['天使像只有深檔以上能啟動（現在是標準檔）。'])
    const shallow = mk('shallow')
    expect(blocksOf(shallow, shallow.a(1))).toEqual(['天使像只有深檔以上能啟動（現在是淺檔）。'])
    const deep = mk('deep')
    expect(blocksOf(deep, deep.a(1))).toEqual([])
    expect(blocksOf(mk('full'), mk('full').a(1))).toEqual([])
    activate(deep, turnTo(deep, 'a1'))
    expect(deep.a(1).hull).toMatchObject({ hp: { max: 60 }, armor: 4, backlash: 0.3 })
    expect(deep.a(1).weapons[0]).toMatchObject({ name: '號角', dice: 6, range: [1, 4], pool: { ram: 2 } })
    deep.a(1).uses['turn:shift'] = 0
    performAction(deep.run(), deep.a(1), defOf(deep, 'net_shift'), null, { action: 'net_shift', pick: { gear: 'shallow' } } as BattleInput)
    expect(deep.a(1).hull).toBeDefined()
    // 換檔的 pick 也寫出原因：標準檔下啟動灰掉，行動的 blocks 同一句
    expect(defOf(std, BODY_ACTION).blocks!(std.run(), std.a(1))).toEqual(['天使像只有深檔以上能啟動（現在是標準檔）。'])
  })

  it('lasting_plus_1：持續回合 2＋同步＋1；沒有這個特性的少 1（守門人 5、巨大少女 6）', () => {
    const a = arena(setup([driver([body('cs_giant'), cockpit]), driver([body('cs_maiden', { grade: 2 }), cockpit])]))
    activate(a, turnTo(a, 'a1'))
    activate(a, turnTo(a, 'a2'))
    expect(a.a(1).hull!.turns).toBe(2 + 3 + 1)
    expect(a.a(2).hull!.turns).toBe(2 + 3)
  })

  it('持續回合到了就解除（核心倒數）；每個自己的回合開始少 1', () => {
    const a = arena(setup([driver([body('cs_maiden', { grade: 2 }), cockpit])]))
    const u = turnTo(a, 'a1')
    activate(a, u)
    u.hull!.turns = 2
    u.uses.turns = 1
    beginTurn(a.run(), u)
    expect(u.hull!.turns).toBe(1)
    beginTurn(a.run(), u)
    expect(u.hull).toBeUndefined()
    expect(u.ext.net).toMatchObject({ body: { id: 'cs_maiden', used: true } })
    expect((u.ext.net as { body: Rec }).body.wrecked).toBeUndefined()
  })

  it('gate_trace_5（守門人）：啟動時這一趟的追蹤度 +5；沒有追蹤度量表的戰鬥不加；其他構裝體不加', () => {
    const withTrace = arena(setup([driver([body('cs_gatekeeper', { grade: 2 }), cockpit]), driver([body('cs_giant'), cockpit])], [lace()], { field: { trace: 10 } }))
    const run = activate(withTrace, turnTo(withTrace, 'a1'))
    expect(withTrace.battle.field.trace).toBe(15)
    expect(run.beats.some((b) => b.tag === 'trace' && b.data?.amount === 5)).toBe(true)
    activate(withTrace, turnTo(withTrace, 'a2'))
    expect(withTrace.battle.field.trace).toBe(15)
    // 沒有量表
    const bare = arena(setup([driver([body('cs_gatekeeper', { grade: 2 }), cockpit])]))
    activate(bare, turnTo(bare, 'a1'))
    expect(bare.battle.field.trace).toBeUndefined()
    // 連動讓上升減半（origin.ext.net.trace_half）
    const half = arena(setup([driver([body('cs_gatekeeper', { grade: 2 }), cockpit])], [lace()], { field: { trace: 10 }, origin: { escapable: true, ext: { net: { trace_half: true } } } }))
    activate(half, turnTo(half, 'a1'))
    expect(half.battle.field.trace).toBe(13)
    // 規則表可以改加的點數
    const rule = arena(setup([driver([body('cs_gatekeeper', { grade: 2 }), cockpit])], [lace()], { field: { trace: 10 } }))
    rule.k.content.load('netcombat_rule', [{ id: 'default', body: { gate_trace: 8 } }])
    activate(rule, turnTo(rule, 'a1'))
    expect(rule.battle.field.trace).toBe(18)
  })

  it('no_move（鐵處女）：啟動期間不能換位（換位的目標都灰掉）；構裝體下來之後可以換；沒有這個特性的可以換', () => {
    const a = arena(setup([driver([body('cs_maiden', { grade: 2 }), cockpit]), driver([body('cs_giant'), cockpit])]))
    const u = turnTo(a, 'a1')
    expect(a.run().cannotMove(u)).toBe(false)
    activate(a, u)
    expect(u.statuses.some((s) => s.id === BODY_STATUS)).toBe(true)
    expect(a.run().cannotMove(u)).toBe(true)
    const move = battleOptions(a.k, a.state)!.actions.find((x) => x.id === MOVE)!
    expect(move.targets!.every((t) => t.blocks.length > 0)).toBe(true)
    a.run().dropHull(u, 'manual')
    expect(u.statuses.some((s) => s.id === BODY_STATUS)).toBe(false)
    expect(a.run().cannotMove(u)).toBe(false)
    const giant = turnTo(a, 'a2')
    activate(a, giant)
    expect(giant.statuses.some((s) => s.id === BODY_STATUS)).toBe(false)
    expect(a.run().cannotMove(giant)).toBe(false)
  })

  it('no_move 的構裝體要有狀態 body_heavy：規則表沒有時載入就說清楚（和干擾的武器一樣）', () => {
    const k = createKernel([deckFeature, netcombatFeature])
    k.content.loadPack({ id: 'x', content: { skill: SKILLS, weapon_class: WEAPON_CLASSES, construct: [MAIDEN] } } as unknown as ContentPack)
    expect(() => readyFeatures(k)).toThrow(/body_heavy/)
    const ok = createKernel([deckFeature, netcombatFeature])
    ok.content.loadPack(PACK)
    expect(() => readyFeatures(ok)).not.toThrow()
  })
})

describe('停機與打爛', () => {
  it('機師過載 → 構裝體停一回合：護甲加值不算、武器不能用「構裝體停機了，武器不能用。」、下一個自己的回合開始恢復、停的那一回合不倒數', () => {
    const a = arena(setup([driver([body('cs_giant'), cockpit], { load: { now: 0, max: 30 } })]))
    const u = turnTo(a, 'a1')
    u.uses.turns = 1
    activate(a, u)
    const run = a.run()
    run.addLoad(u, 99, undefined, { exact: true })
    expect(u.hull!.stalled).toBe(true)
    expect(run.beats.some((b) => b.tag === 'hull' && b.data?.stalled === true && b.text.includes('停了一回合'))).toBe(true)
    expect(u.statuses.some((s) => s.id === 'flash')).toBe(true)
    // 護甲加值不算（打在構裝體上沒有 -3）
    expect(a.run().damage(u, 10, 'neural', a.f(1))).toEqual({ dealt: 10, track: 'hull' })
    // 武器不能用
    turnTo(a, 'a1')
    const melee = battleOptions(a.k, a.state)!.actions.find((x) => x.id === 'net_melee')!
    expect(melee.ok).toBe(false)
    expect(melee.blocks).toContain('構裝體停機了，武器不能用。')
    expect(a.run().attack(u, a.f(1))).toMatchObject({ aborted: true })
    // 下一個自己的回合開始：這一回合沒有行動點加值、不倒數（核心先算行動點與倒數，再發 turn.start），回合開始時恢復
    u.ap.now = 0
    u.ap.max = 20
    const turns = u.hull!.turns
    beginTurn(a.run(), u)
    expect(u.hull!.stalled).toBeUndefined()
    expect(u.hull!.turns).toBe(turns)
    expect(u.ap.now).toBe(u.ap.regen)
    // 恢復之後的下一個回合：行動點加值與倒數都回來
    u.ap.now = 0
    beginTurn(a.run(), u)
    expect(u.hull!.turns).toBe(turns! - 1)
    expect(u.ap.now).toBe(u.ap.regen + 2)
  })

  it('沒有穿構裝體的人過載不受影響；打爛的那一刻過載不會再停機', () => {
    const a = arena(setup([driver([body('cs_giant'), cockpit], { load: { now: 0, max: 30 } }), driver([], { load: { now: 0, max: 30 } })]))
    a.run().addLoad(a.a(2), 99, undefined, { exact: true })
    expect(a.a(2).hull).toBeUndefined()
    const u = turnTo(a, 'a1')
    activate(a, u)
    u.load!.now = u.load!.max - 5
    const run = a.run()
    run.damage(u, 99, 'neural', a.f(1))
    expect(u.hull).toBeUndefined()
    expect(run.beats.some((b) => b.data?.stalled === true)).toBe(false)
    expect(u.statuses.some((s) => s.id === 'flash')).toBe(true)
  })

  it('打爛：機師感載 +15（exact）、單位記 wrecked、這一場不能再啟動；回灌照打掉的那一份算在打爛之後', () => {
    const a = arena(setup([driver([body('cs_giant'), cockpit])]))
    const u = turnTo(a, 'a1')
    activate(a, u)
    const run = a.run()
    run.damage(u, 99, 'neural', a.f(1))
    expect(u.hull).toBeUndefined()
    // 損毀的 +15，再加最後一下的回灌（40 × 20% = 8）
    expect(u.load!.now).toBe(15 + 8)
    expect(u.ext.net).toMatchObject({ body: { id: 'cs_giant', used: true, wrecked: true, left: 0 } })
    expect(run.beats.some((b) => b.tag === 'hull' && b.data?.end === 'break')).toBe(true)
    expect(blocksOf(a, u)).toEqual(['這一場已經啟動過了。'])
    // 武器換回原本的
    expect(u.weapons[0]!.id).not.toBe('cs_giant:weapon')
  })

  it('打爛的感載讓機師過載：照常失去下一回合，構裝體已經下來所以不再停機', () => {
    const a = arena(setup([driver([body('cs_giant'), cockpit], { load: { now: 0, max: 30 } })]))
    const u = turnTo(a, 'a1')
    activate(a, u)
    u.load!.now = 20
    a.run().damage(u, 99, 'neural', a.f(1))
    expect(u.hull).toBeUndefined()
    expect(u.statuses.some((s) => s.id === 'flash')).toBe(true)
    expect(u.layers).toBe(1)
  })

  it('時間到、手動解除、機師退出、戰鬥結束：沒有 +15、不記 wrecked，只記剩的耐久', () => {
    const mk = () => {
      const a = arena(setup([driver([body('cs_giant'), cockpit])]))
      const u = turnTo(a, 'a1')
      activate(a, u)
      a.run().damage(u, 20, 'neural', a.f(1))
      return { a, u, load: u.load!.now }
    }
    for (const why of ['time', 'manual', 'eject', 'out', 'battle_end'] as const) {
      const { a, u, load } = mk()
      a.run().dropHull(u, why)
      expect(u.load!.now, why).toBe(load)
      expect(u.ext.net, why).toMatchObject({ body: { id: 'cs_giant', used: true, left: 23 } })
      expect((u.ext.net as { body: Rec }).body.wrecked, why).toBeUndefined()
    }
  })

  it('戰鬥結束：打爛的那一件記進角色的 ext.deck.wrecked（deck 的 onEnd）；沒打爛的不記；原本帶著的腳本變更照常合在同一筆', () => {
    const mk = (pieces: Piece[], damage: number) => {
      const a = arena(setup([driver(pieces, { actor: 'pc' })]))
      const u = turnTo(a, 'a1')
      activate(a, u)
      a.run().damage(u, damage, 'neural', a.f(1))
      return a
    }
    const finish = (a: Arena) => {
      a.state.battle!.result = { outcome: 'win', text: '測試。' }
      return endBattle(a.k, a.state)
    }
    const broke = finish(mk([body('cs_giant'), cockpit], 99))
    const ext = broke.changes.filter((c) => c.op === 'actor.ext' && c.id === 'pc' && c.key === 'deck') as unknown as Array<{ value: { wrecked?: string[] } }>
    expect(ext).toHaveLength(1)
    expect(ext[0]!.value.wrecked).toEqual(['cs_giant'])
    expect(broke.narration?.results?.some((l) => l.includes('構裝體「巨大少女」打爛了'))).toBe(true)
    const fine = finish(mk([body('cs_giant'), cockpit], 20))
    expect(fine.changes.some((c) => c.op === 'actor.ext' && c.key === 'deck')).toBe(false)
    // 已經記著的不重複記
    const again = mk([body('cs_giant'), cockpit], 99)
    again.state.actors.pc!.ext.deck = extValue(again.state, 'pc', { wrecked: ['cs_giant'] })
    const twice = finish(again)
    expect(twice.changes.filter((c) => c.op === 'actor.ext' && c.key === 'deck')).toHaveLength(0)
  })
})

describe('現實與拿掉 deck', () => {
  it('現實的戰場沒有 net_body；內海的圓環有', () => {
    const a = arena(setup([driver([body('cs_giant'), cockpit])]))
    expect(a.k.battle.actionsFor('meat').map((d) => d.id)).not.toContain(BODY_ACTION)
    expect(a.k.battle.actionsFor('net').map((d) => d.id)).toContain(BODY_ACTION)
    expect(defOf(a, BODY_ACTION).modes).toEqual(['net'])
    turnTo(a, 'a1')
    expect(battleOptions(a.k, a.state)!.actions.find((x) => x.id === BODY_ACTION)).toMatchObject({ ok: true, cost: { ap: 3 }, group: 'system' })
  })

  it('拿掉 deck：沒有可以啟動的構裝體（沒有這個行動），其餘內海戰鬥照常（攻擊、換檔）', () => {
    const k = [netcombatFeature, combatFeature]
    const a = arena(setup([netAvatar(0, 1, { armor: 0, ext: { net: NET() } } as never)]), { features: k, packs: [{ id: 'p', content: { battle_status: STATUSES.slice(0, 3), skill: SKILLS, weapon_class: WEAPON_CLASSES } } as unknown as ContentPack] })
    const u = turnTo(a, 'a1')
    expect(blocksOf(a, u)).toEqual(['甲板上沒有裝構裝體。'])
    const ids = battleOptions(a.k, a.state)!.actions.map((x) => x.id)
    expect(ids).not.toContain(BODY_ACTION)
    expect(ids).toEqual(expect.arrayContaining(['net_attack', 'net_shift', 'net_refill']))
    performAction(a.run(), u, defOf(a, 'net_attack'), { unit: 'f1' }, { action: 'net_attack', target: { unit: 'f1' } } as BattleInput)
    performAction(a.run(), u, defOf(a, 'net_shift'), null, { action: 'net_shift', pick: { gear: 'deep' } } as BattleInput)
    expect(u.ext.net).toMatchObject({ sync: 'deep' })
  })

  it('拿掉 netcombat 只留 deck：構裝體的資料照樣載得進去、deck 的修復入口照常（不經 netcombat）', () => {
    const k = createKernel([deckFeature])
    k.content.loadPack({ id: 'p', content: { skill: SKILLS, weapon_class: WEAPON_CLASSES, construct: [GIANT, COCKPIT] } } as unknown as ContentPack)
    expect(() => readyFeatures(k)).not.toThrow()
    expect(bodyRepairPrice(k, 'cs_giant')).toBe(170)
  })
})

// ---------------------------------------------------------------------------------------------
// 修復（deck.body_repair）：站在潛艙店，把這種設施當成構裝店（construct_shop: true）

const REPAIR_PACK = { id: 'construct_repair', content: { battle_status: STATUSES, construct: [GIANT, GATE, ANGEL, MAIDEN, COCKPIT, GATE_WPN] } } as unknown as ContentPack
type Game = ReturnType<typeof makeDiveGame>['game']

const sys = (g: Game, changes: unknown[]) => g.commit({ kind: 'system', action: 'test.set', location: {}, party: [], timeline: [], changes: changes as never, outcome: { result: 'ok', summary: 't' } })
const setShop = (g: Game, on = true): void => { (g.k.content.get<ContentEntry & { construct_shop?: boolean }>('facility_type', 'fac_tw_pod')!).construct_shop = on }
const wreck = (g: Game, ids: string[]): void => {
  sys(g, [...ids.map((id) => ({ op: 'item', id, qty: 1 })), { op: 'actor.ext', id: 'pc', key: 'deck', value: extValue(g.state, 'pc', { wrecked: ids }) }])
}
const wrecked = (g: Game): string[] => (g.state.actors.pc!.ext.deck as { wrecked?: string[] }).wrecked ?? []
const naturalOf = (g: Game, id: string): number => rollCheck(g.k.stats, g.state, { actor: 'pc', attr: 'intellect', skill: 'interface', dc: 1, purpose: `${BODY_REPAIR_ACTION}/${id}` }).natural
/** 擲出來不是自然 1 或 20 的那幾件構裝體（成功與失敗才由 DC 決定）。 */
const plainRoll = (g: Game, ids: string[]): string[] => ids.filter((id) => ![1, 20].includes(naturalOf(g, id)))

function repairGame(): Game {
  const { game: g } = makeDiveGame({ content: [REPAIR_PACK] })
  setShop(g)
  sys(g, [{ op: 'cash', delta: 5000 }])
  return g
}

describe('修復：價錢（表價、規則算的）、擋下的原因、送修與自己修的錢與時間', () => {
  it('價錢：寫了 repair_fee 就是表價；沒寫照「滿耐久 × 每點的修理費 × 修理係數 × 0.5」四捨五入到十位；自己修是一半', () => {
    const g = repairGame()
    expect(bodyRepairPrice(g.k, 'cs_giant')).toBe(170)
    expect(bodyRepairPrice(g.k, 'cs_gatekeeper')).toBe(1300)
    expect(bodyRepairPrice(g.k, 'cs_nothing')).toBe(0)
    // 沒寫：IV 級守門人 70 × 480 × 1.3 × 0.5 = 21,840；同人 I 級 40 × 12 × 0.7 × 0.5 = 168 → 170；II 級 50 × 40 × 0.7 × 0.5 = 700
    g.k.content.load('construct', [
      cs('cs_gk4', 'body', { name: '守門人 IV', grade: 4, durability: 70, repair_coef: 1.3 }),
      cs('cs_gi1', 'body', { name: '少女 I', grade: 1, durability: 40, repair_coef: 0.7 }),
      cs('cs_gi2', 'body', { name: '少女 II', grade: 2, durability: [40, 50, 60], repair_coef: 0.7 }),
      cs('cs_plain', 'body', { name: '沒係數', grade: 3, durability: 60 }),
    ])
    expect(bodyRepairPrice(g.k, 'cs_gk4')).toBe(21840)
    expect(bodyRepairPrice(g.k, 'cs_gi1')).toBe(170)
    expect(bodyRepairPrice(g.k, 'cs_gi2')).toBe(840)
    expect(bodyRepairPrice(g.k, 'cs_plain')).toBe(3900)
    // 規則表可以換每點的修理費與係數
    g.k.content.load('deck_rule', [{ id: 'default', body_repair: { per_point: { 3: 100 }, factor: 1, round: 100 } }])
    expect(bodyRepairPrice(g.k, 'cs_plain')).toBe(6000)
    wreck(g, ['cs_giant', 'cs_gatekeeper'])
    const rows = bodyRepairRows(g.k, g.state, 'pc')
    expect(rows.map((r) => [r.id, r.shop, r.self, r.dc, r.minutes])).toEqual([['cs_giant', 170, 85, 12, 480], ['cs_gatekeeper', 1300, 650, 14, 480]])
  })

  it('擋下的原因：不在構裝店、沒有打爛的、那一件沒打爛、現金不夠、潛入中', () => {
    const { game: g } = makeDiveGame({ content: [REPAIR_PACK] })
    wreck(g, ['cs_giant'])
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'shop')).toBe('這裡不能修構裝體：要到大街的構裝店這類設施。')
    setShop(g)
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'shop')).toBeNull()
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'self')).toBeNull()
    expect(bodyRepairBlock(g.k, g.state, 'a_nobody', 'shop')).toBe('沒有 a_nobody 這個角色。')
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'shop', 'cs_gatekeeper')).toBe('那一件構裝體沒有打爛。')
    sys(g, [{ op: 'cash', delta: -g.state.money.cash + 80 }])
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'shop')).toMatch(/^現金不夠：送修要 170/)
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'self')).toMatch(/^現金不夠：自己修要 85/)
    sys(g, [{ op: 'cash', delta: 6 }])
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'self')).toBeNull()
    expect(() => bodyRepairDraft(g.k, g.state, 'pc', 'shop')).toThrow(/現金不夠/)
    sys(g, [{ op: 'cash', delta: 5000 }, { op: 'actor.ext', id: 'pc', key: 'deck', value: extValue(g.state, 'pc', { wrecked: [] }) }])
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'shop')).toBe('身上沒有打爛的構裝體。')
    // 背包裡已經沒有那一件：也算沒有
    sys(g, [{ op: 'actor.ext', id: 'pc', key: 'deck', value: extValue(g.state, 'pc', { wrecked: ['cs_angel'] }) }])
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'shop')).toBe('身上沒有打爛的構裝體。')
  })

  it('潛入中不能修（網內的行程與潛入都擋）', () => {
    const g = repairGame()
    wreck(g, ['cs_giant'])
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'shop')).toBeNull()
    diveIn(g)
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'shop')).toBe('潛入中，不能修構裝體。')
    expect(() => bodyRepairDraft(g.k, g.state, 'pc', 'self')).toThrow('潛入中，不能修構裝體。')
  })

  it('送修：付表價、過一個晚上（480 分鐘）、當場記成修好（拿掉 wrecked）；報告 deck.body_repair', () => {
    const g = repairGame()
    wreck(g, ['cs_giant', 'cs_maiden'])
    const cash = g.state.money.cash
    const t0 = toMinutes(g.state.time)
    const draft = bodyRepairDraft(g.k, g.state, 'pc', 'shop', 'cs_giant')
    expect(draft).toMatchObject({ kind: 'action', action: 'deck.body_repair', outcome: { result: 'repaired' } })
    g.commit(draft)
    expect(g.state.money.cash).toBe(cash - 170)
    expect(toMinutes(g.state.time) - t0).toBe(480)
    expect(wrecked(g)).toEqual(['cs_maiden'])
    // 沒寫 id：第一件打爛的
    const t1 = toMinutes(g.state.time)
    g.commit(bodyRepairDraft(g.k, g.state, 'pc', 'shop'))
    expect(wrecked(g)).toEqual([])
    expect(toMinutes(g.state.time) - t1).toBe(480)
    expect(g.state.money.cash).toBe(cash - 170 - bodyRepairPrice(g.k, 'cs_maiden'))
    expect(() => bodyRepairDraft(g.k, g.state, 'pc', 'shop')).toThrow('身上沒有打爛的構裝體。')
    // 修好之後記號從存檔裡拿掉（不留空陣列）
    expect((g.state.actors.pc!.ext.deck as Rec).wrecked).toBeUndefined()
  })

  it('自己修：付一半、過一個晚上、擲介面檢定（DC 10＋級 × 2）；成功拿掉 wrecked，失敗錢照扣、記號還在、隔天再試', () => {
    const g = repairGame()
    const ids = plainRoll(g, ['cs_giant', 'cs_gatekeeper', 'cs_angel', 'cs_maiden'])
    expect(ids.length).toBeGreaterThanOrEqual(2)
    const [win, lose] = ids as [string, string]
    wreck(g, [win, lose])
    // 成功：DC 壓低
    g.k.content.load('deck_rule', [{ id: 'default', body_repair: { dc_base: 0, dc_per_grade: 0 } }])
    const cash = g.state.money.cash
    const t0 = toMinutes(g.state.time)
    const ok = bodyRepairDraft(g.k, g.state, 'pc', 'self', win)
    expect(ok.outcome.result).toBe('repaired')
    expect(ok.timeline.some((b) => b.tag === 'deck.roll')).toBe(true)
    expect(ok.changes).toContainEqual({ op: 'rng', advance: 1 })
    g.commit(ok)
    expect(g.state.money.cash).toBe(cash - Math.round(bodyRepairPrice(g.k, win) / 2))
    expect(toMinutes(g.state.time) - t0).toBe(480)
    expect(wrecked(g)).toEqual([lose])
    // 失敗：DC 拉高到 40（這一件挑的不是自然 20）
    g.k.content.load('deck_rule', [{ id: 'default', body_repair: { dc_base: 40, dc_per_grade: 0 } }])
    const cash2 = g.state.money.cash
    const t1 = toMinutes(g.state.time)
    const bad = bodyRepairDraft(g.k, g.state, 'pc', 'self', lose)
    expect(bad.outcome.result).toBe('failed')
    expect(bad.outcome.summary).toContain('隔天再試')
    g.commit(bad)
    expect(g.state.money.cash).toBe(cash2 - Math.round(bodyRepairPrice(g.k, lose) / 2))
    expect(toMinutes(g.state.time) - t1).toBe(480)
    expect(wrecked(g)).toEqual([lose])
    // 隔天再試：擲骰推進了游標（下一次的骰面不同）、仍然擋不住再試
    expect(bodyRepairBlock(g.k, g.state, 'pc', 'self')).toBeNull()
  })

  it('DC 照等級：10＋級 × 2（I 級 12、II 級 14、III 級 16）', () => {
    const g = repairGame()
    wreck(g, ['cs_giant', 'cs_gatekeeper', 'cs_angel'])
    expect(bodyRepairRows(g.k, g.state, 'pc').map((r) => r.dc)).toEqual([12, 14, 16])
  })

  it('格子上列「送修」「自己修」：站在構裝店的設施上、帶價錢與原因；別的標記、網內的地圖、不是構裝店不列', () => {
    const g = repairGame()
    wreck(g, ['cs_giant'])
    const here = g.state.location.facility!
    const marker = { id: here, at: [1, 1], mark: 'F', name: '潛艙店' } as unknown as MarkerDef
    const ctx = (kind = 'block'): GridCtx => ({ k: g.k, state: g.state, at: g.state.maps.at, map: { kind } } as unknown as GridCtx)
    const mine = (list: Array<{ id: string; name: string; block: string | null }>) => list.filter((u) => u.id.startsWith('deck.body_repair'))
    expect(mine(g.k.grid.listUses(ctx(), marker))).toEqual([
      { id: 'deck.body_repair:shop:cs_giant', name: expect.stringContaining('送修構裝體「巨大少女」'), block: null },
      { id: 'deck.body_repair:self:cs_giant', name: expect.stringContaining('自己修構裝體「巨大少女」'), block: null },
    ])
    expect(mine(g.k.grid.listUses(ctx(), marker))[0]!.name).toContain('170')
    expect(mine(g.k.grid.listUses(ctx(), { ...marker, id: 'Z9' }))).toEqual([])
    expect(mine(g.k.grid.listUses(ctx('subnet'), marker))).toEqual([])
    // 錢不夠：灰掉、寫原因
    sys(g, [{ op: 'cash', delta: -g.state.money.cash + 10 }])
    expect(mine(g.k.grid.listUses(ctx(), marker)).map((u) => u.block)).toEqual([expect.stringMatching(/現金不夠/), expect.stringMatching(/現金不夠/)])
    // 不是構裝店
    setShop(g, false)
    expect(mine(g.k.grid.listUses(ctx(), marker))).toEqual([])
  })

  it('設施種類的 construct_shop 欄位格式不對：載入的時候擋下', () => {
    const k = createKernel(allFeatures())
    k.content.loadPack({ id: 'f', content: { facility_type: [{ id: 'f_bad', name: '壞店', construct_shop: 'yes', functions: [] }] } } as unknown as ContentPack)
    expect(() => readyFeatures(k)).toThrow(/construct_shop 要是 true 或 false/)
  })
})

describe('deck 的畫面與存檔：打爛的記號', () => {
  it('deckView 的 equipped 列出哪一件打爛了；wrecked 空的時候存檔和以前一樣（不寫這個欄位）', () => {
    const g = repairGame()
    const view0 = deckView(g.k, g.state, 'pc')
    expect(view0.equipped.every((e) => e.wrecked === undefined)).toBe(true)
    const before = JSON.stringify(g.state.actors.pc!.ext.deck)
    expect(JSON.stringify(extValue(g.state, 'pc', { wrecked: [] }))).toBe(before)
    wreck(g, ['cs_tw_gun'])
    const view1 = deckView(g.k, g.state, 'pc')
    expect(view1.equipped.find((e) => e.piece.id === 'cs_tw_gun')?.wrecked).toBe(true)
    expect(view1.equipped.find((e) => e.piece.id === 'cs_tw_blade')?.wrecked).toBeUndefined()
  })

  it('構裝體佔 2 個構裝槽（沒寫 slots 也是 2）', () => {
    const g = repairGame()
    sys(g, [{ op: 'item', id: 'cs_giant', qty: 1 }, { op: 'item', id: 'cs_cockpit', qty: 1 }])
    const view = deckView(g.k, g.state, 'pc')
    expect(view.candidates.find((c) => c.item === 'cs_giant')!.piece.size).toBe(2)
    expect(view.candidates.find((c) => c.item === 'cs_cockpit')!.piece.size).toBe(1)
    // 沒寫 slots 的構裝體
    g.k.content.load('construct', [cs('cs_nos', 'body', { name: '沒寫槽', durability: 10, weapon: FIST })])
    sys(g, [{ op: 'item', id: 'cs_nos', qty: 1 }])
    expect(deckView(g.k, g.state, 'pc').candidates.find((c) => c.item === 'cs_nos')!.piece.size).toBe(2)
  })
})
