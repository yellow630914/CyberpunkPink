// 驗收測試：dev/work/M7-economy-gaps.md（cpp-feature）。M7 經濟與家園這一側推遲的幾項：
//   一、店面下游：自己的診所（治療與手術 −30%、名冊上的人免費治療是顧班的獎勵 free_treat）、自己的工坊接同人訂做；
//   二、帶夥伴上自己店的班（workShift 的 with）；三、shop_trouble 事件內容；四、生體件不能進箱子；
//   五、以機代酬（mech 回答 fixer.reward）；六、黑市拍賣多次出價（mech.bid）；
//   七、黑市（進出、帶路、看得到什麼、浮動、收贓）、洗錢、長期折扣、月台市集（人情加現金晶片）。
// 規格：DOWNTIME 4.1b、4.1d、7.7、7.11；CRAFTING 11；ITEMS 14.6；TRADE 4.4、5、6、7；EVENTS；不變式 1660～1679。
// 內容與替身都用測試自帶的最小假資料；骰面用「存檔種子＋游標＋用途」導出，測試撥游標挑骰面（不是改規則）。
// 做完搬到 engine/tests/features/M7-economy-gaps.test.ts（import 的相對路徑不變）。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Condition, ContentPack, Feature, GameState, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, METER_NONE_KEY, effectCtx, formatAmount, meterOf, toMinutes } from '../../src'
import type { SpecialMapEntry } from '../../src'
import { characterFeature } from '../../src/features/character'
import { directorFeature, eligibleEvents, eventRunFeature, scopeOf } from '../../src/features/director'
import { clinicHealDraft, clinicQuote, maxHpOf, medicalFeature, medicalRules, woundSurgeryDraft, woundSurgeryQuote } from '../../src/features/medical'
import { billsFeature } from '../../src/features/bills'
import { favorsFeature } from '../../src/features/favors'
import {
  DEFAULT_SHOP_RULES, depotTakeBlock, enterDraft, homeFeature, isLiving, livingReason, openShop, place, readHome, rentDraft, shopPartnerBlocks, shopRules, shopView, stashPut, stashPutBlock, workShift,
} from '../../src/features/home'
import { restFeature } from '../../src/features/rest'
import {
  DEFAULT_TRADE_RULES, blackAccess, blackVisible, buyBlock as tradeBuyBlock, checkout, escortBlock, escortDraft, favorPayBlock, isFenced, launderBlock, launderDraft, launderRows, launderedThisWeek, longBlock,
  negotiateLong, payBlock, planCheckout, quote, sellBlock, shopBlock, stockOf, swingMult, tradeFeature, tradeRules,
} from '../../src/features/trade'
import { shopView as tradeShopView } from '../../src/features/trade'
import { answerPay, auctionPrices, bidBlock, bidDraft, buyDraft, buyBlock, mechFeature, mechRules, mechsOf, routeOffers } from '../../src/features/mech'
import { deskHere, orderBlock, orderDraft, orderOptions, unregFeature } from '../../src/features/unreg'
import { arrive, worldFeature } from '../../src/features/world'
import { METER_CONTENT, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const reasonOf = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    expect(e).toBeInstanceOf(ActionBlocked)
    return (e as ActionBlocked).reason
  }
  throw new Error('應該被擋下，卻成立了')
}

/** 替身條件：has_shop { shop }（旗標 own_<shop> 在就有）、at_own_shop { shop? }（旗標 at_<shop> 在就是站在那種店裡）、in_roster { who }（旗標 roster_<who> 在就是名冊上的人）。 */
const COND_STUBS: Feature = {
  id: 'econ_cond_stubs',
  install(k: Kernel) {
    k.conditions.register<Condition & { shop: string }>({ kind: 'has_shop', owner: 'econ_cond_stubs', validate: () => [], test: (c, { state }) => state.flags[`own_${c.shop}`] === true })
    k.conditions.register<Condition & { shop?: string }>({
      kind: 'at_own_shop', owner: 'econ_cond_stubs', validate: () => [],
      test: (c, { state }) => (c.shop === undefined ? Object.keys(state.flags).some((f) => f.startsWith('at_') && state.flags[f] === true) : state.flags[`at_${c.shop}`] === true),
    })
    k.conditions.register<Condition & { who: string }>({ kind: 'in_roster', owner: 'econ_cond_stubs', validate: () => [], test: (c, { state }) => state.flags[`roster_${c.who}`] === true })
  },
}

// ===================================================================================================================
// 一、自己的診所：治療與手術 −30%（medical_rule.own_clinic_mult）、名冊上的人免費治療（效果 free_treat）
// ===================================================================================================================

const MED_MAP: SpecialMapEntry = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.F.....#', 'E.1....2.E', '#........#', '##########'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '一號' }, { id: 'F2', at: [3, 1], mark: 'F', name: '二號' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
} as never

const medPack = (): ContentPack => ({
  id: 'econ_med',
  content: {
    special_map: [structuredClone(MED_MAP)],
    facility_type: [{ id: 'fac_clinic', name: '診所', clinic: { grade: 'clinic' } }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_street'] }],
    block: [{ id: 'b_street', district: 'd_hive', name: '診所街', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_clinic', name: '正規診所' } } }],
    battle_status: [{ id: 'limb_hurt', name: '肢體受創', desc: '受創。', until: 'battle_end', kind: 'wound', mods: { hit: -2 } }],
  } as unknown as ContentPack['content'],
})

const MED_STUB: Feature = {
  id: 'econ_med_stub',
  install(k: Kernel) {
    k.stats.defineStat({ id: 'armor_body', owner: 'econ_med_stub', name: '身上那件護甲', base: () => 3 })
  },
}

const makeMed = (flags: Rec = {}, pc: Rec = {}) => {
  const { game } = makeGame({
    features: [characterFeature, worldFeature, MED_STUB, COND_STUBS, medicalFeature], content: [medPack()], seed: 7, pc: { hp: 26, skills: { medicine: 2 }, ...pc } as never,
    actors: [makeActor({ id: 'mate', role: 'companion', name: '夥伴', hp: 20 }), makeActor({ id: 'rook', role: 'companion', name: '路人', hp: 20 })],
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 20000, cash: 1000 }, flags, party: ['pc', 'mate', 'rook'] } as never,
  })
  for (const id of ['mate', 'rook']) game.state.actors[id]!.hp = maxHpOf(game.k, game.state, id)
  game.commit(arrive(game.k, game.state, 'b_street', 'F1'))
  return game
}
type MG = ReturnType<typeof makeMed>
/** 先把他的生命值壓低，才有東西可以治。 */
const hurt = (g: MG, id: string, hp: number): void => { g.state.actors[id]!.hp = hp }

describe('M7-economy-gaps 一：自己的診所（1660、1661）', () => {
  it('預設 own_clinic_mult 是 0.7；資料可以蓋掉；格式不對（比 1 大、不是數字）整份規則表被擋', () => {
    const g = makeMed()
    expect(medicalRules(g.k).own_clinic_mult).toBe(0.7)
    expect(() => makeGame({ features: [characterFeature, worldFeature, MED_STUB, medicalFeature], content: [{ id: 'bad', content: { medical_rule: [{ id: 'default', own_clinic_mult: 1.5 }] } as never }] })).toThrow(/own_clinic_mult/)
    const half = makeGame({ features: [characterFeature, worldFeature, MED_STUB, medicalFeature], content: [{ id: 'half', content: { medical_rule: [{ id: 'default', own_clinic_mult: 0.5 }] } as never }] }).game
    expect(medicalRules(half.k).own_clinic_mult).toBe(0.5)
  })

  it('沒有自己的診所：價錢照舊（每點 8、主角缺 14 點是 112）、報價沒有 own_clinic', () => {
    const g = makeMed()
    expect(clinicQuote(g.k, g.state, { target: 'pc' })).toMatchObject({ price: 8, cost: 112, own_clinic: false })
  })

  it('有自己的診所：主角看診每點 8 × 0.7 = 6（四捨五入），整份帳照它算；名冊上的人一樣；不在名冊上的人照舊', () => {
    const g = makeMed({ own_clinic: true, roster_mate: true })
    hurt(g, 'mate', 10)
    hurt(g, 'rook', 10)
    const mine = clinicQuote(g.k, g.state, { target: 'pc' })!
    expect(mine).toMatchObject({ price: 6, own_clinic: true })
    expect(mine.cost).toBe(mine.points * 6)
    expect(clinicQuote(g.k, g.state, { target: 'mate' })).toMatchObject({ price: 6, own_clinic: true })
    expect(clinicQuote(g.k, g.state, { target: 'rook' })).toMatchObject({ price: 8, own_clinic: false })
    const before = g.state.money.cred
    g.commit(clinicHealDraft(g.k, g.state, { target: 'pc' }))
    expect(before - g.state.money.cred).toBe(mine.cost)
    expect(g.state.reports[g.state.reports.length - 1]!.outcome.summary).toContain('自己的診所')
  })

  it('沒有人註冊 in_roster 時：自己的診所只有主角吃得到折扣（名冊上的人沒有）', () => {
    const { game: g } = makeGame({
      features: [characterFeature, worldFeature, MED_STUB, medicalFeature, { id: 'only_shop', install: (k: Kernel) => k.conditions.register<Condition & { shop: string }>({ kind: 'has_shop', owner: 'only_shop', validate: () => [], test: () => true }) }],
      content: [medPack()], seed: 7, pc: { hp: 26, skills: { medicine: 2 } } as never, actors: [makeActor({ id: 'mate', role: 'companion', name: '夥伴', hp: 20 })],
      patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 20000, cash: 1000 }, party: ['pc', 'mate'] } as never,
    })
    g.commit(arrive(g.k, g.state, 'b_street', 'F1'))
    g.state.actors.mate!.hp = 10
    expect(clinicQuote(g.k, g.state, { target: 'pc' })).toMatchObject({ price: 6, own_clinic: true })
    expect(clinicQuote(g.k, g.state, { target: 'mate' })).toMatchObject({ price: 8, own_clinic: false })
  })

  it('重創手術的診所費照同一個折扣：1200 → 840、報價帶 own_clinic；沒有自己的診所照舊；自己動刀不套', () => {
    const wound = { conditions: [{ id: 'wound_limb' }] }
    const plain = makeMed({}, wound)
    const own = makeMed({ own_clinic: true }, wound)
    expect(woundSurgeryQuote(plain.k, plain.state, { target: 'pc', part: 'limb', via: 'clinic' })).toMatchObject({ fee: 1200 })
    expect(woundSurgeryQuote(plain.k, plain.state, { target: 'pc', part: 'limb', via: 'clinic' })!.own_clinic).toBeUndefined()
    expect(woundSurgeryQuote(own.k, own.state, { target: 'pc', part: 'limb', via: 'clinic' })).toMatchObject({ fee: 840, own_clinic: true })
    const before = own.state.money.cred
    own.commit(woundSurgeryDraft(own.k, own.state, { target: 'pc', part: 'limb', via: 'clinic' }))
    expect(before - own.state.money.cred).toBe(840)
  })
})

describe('M7-economy-gaps 一：名冊上的人免費治療（效果 free_treat）（1661）', () => {
  const run = (g: MG) => g.k.effects.resolve([{ kind: 'free_treat' }], effectCtx(g.k, g.state, { source: 'builtin' }))

  it('隊上名冊上、生命值不滿的人（不含主角）補滿並掛 treated；不在名冊的、已經滿的、主角不動', () => {
    const g = makeMed({ roster_mate: true })
    hurt(g, 'mate', 5)
    hurt(g, 'rook', 5)
    const r = run(g)
    expect(r.errors).toEqual([])
    g.commit(draft(r.changes, 'test.free_treat'))
    expect(g.state.actors.mate!.hp).toBe(maxHpOf(g.k, g.state, 'mate'))
    expect(g.state.actors.rook!.hp).toBe(5)
    expect(g.state.actors.pc!.hp).toBe(26)
    expect(g.state.actors.mate!.conditions.some((c) => c.id === 'treated')).toBe(true)
  })

  it('沒有人需要治療：整筆落空、給一句提醒；AI 與玩家要不到這個效果（ai: false）', () => {
    const g = makeMed({ roster_mate: true })
    const r = run(g)
    expect(r.changes).toEqual([])
    expect(JSON.stringify(r.clamps)).toContain('沒有人需要治療')
    for (const source of ['ai', 'player'] as const) {
      const x = g.k.effects.resolve([{ kind: 'free_treat' }], effectCtx(g.k, g.state, { source }))
      expect(x.changes).toEqual([])
      expect(x.errors.length + x.clamps.length).toBeGreaterThan(0)
    }
  })
})

// ===================================================================================================================
// 二、自己的工坊接同人訂做（unreg 的 deskHere 多問一次條件 at_own_shop { shop: 'workshop' }）
// ===================================================================================================================

const WS_SKILLS = [{ id: 'mechanics', name: '機械', attr: 'tech', desc: '機械。' }]
const WS_PACK: ContentPack = {
  id: 'econ_ws',
  content: {
    skill: WS_SKILLS,
    facility_type: [{ id: 'fac_plain', name: '雜貨店' }],
    unreg_rule: [{ id: 'default', options: { skin: [{ id: 'sk_style', name: '風格', put: 'stats', key: 'style', amount: 1, cost: 0.5, max: 3, tags: ['風格'] }] } }],
  } as unknown as ContentPack['content'],
}
const makeWs = (flags: Rec = {}, features: Feature[] = [COND_STUBS]) =>
  makeGame({
    features: [characterFeature, worldFeature, ...features, unregFeature], content: [WS_PACK], seed: 7, pc: { hp: 40, skills: { mechanics: 2 } } as never,
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 5000, cash: 5000 }, flags } as never,
  }).game

describe('M7-economy-gaps 二：自己的工坊接訂做（1662）', () => {
  it('站在自己的工坊裡就有一個每天開的委託台（牌子 doujin、勢力 doujin）；不在、或站在別種店裡沒有', () => {
    const at = makeWs({ at_workshop: true })
    expect(deskHere(at.k, at.state)).toEqual({ type: 'own_workshop', name: '自己的同人工坊', brand: 'doujin', faction: 'doujin', open: true })
    expect(orderOptions(at.k, at.state).desk).toMatchObject({ type: 'own_workshop', open: true, faction: 'doujin' })
    const away = makeWs({})
    expect(deskHere(away.k, away.state)).toBeNull()
    const clinic = makeWs({ at_clinic: true })
    expect(deskHere(clinic.k, clinic.state)).toBeNull()
  })

  it('沒有人註冊 at_own_shop（home 沒裝）就沒有這個委託台，也不會炸', () => {
    const g = makeWs({ at_workshop: true }, [])
    expect(deskHere(g.k, g.state)).toBeNull()
    expect(orderOptions(g.k, g.state).desk).toBeNull()
  })

  it('在自己的工坊下單：付現金晶片、多一筆等著交貨的訂單、牌子是 doujin；離開工坊就訂不了', () => {
    const g = makeWs({ at_workshop: true })
    const input = { type: 'skin', grade: 2 }
    expect(orderBlock(g.k, g.state, input)).toBeNull()
    const cash = g.state.money.cash
    g.commit(orderDraft(g.k, g.state, input))
    expect(g.state.money.cash).toBeLessThan(cash)
    const pending = (g.state.ext as Rec).unreg?.pending ?? []
    expect(pending).toHaveLength(1)
    expect(JSON.stringify(pending[0])).toMatch(/"brand":"doujin"/)
    expect(pending[0]).toMatchObject({ source: 'order' })
    g.state.flags.at_workshop = false
    expect(orderBlock(g.k, g.state, input)).toContain('委託台')
  })
})

// ===================================================================================================================
// 四、生體件不能放進箱子（DOWNTIME 7.7）：置物箱、暗格、保險箱、寄放處取到箱子都擋；背包照常
// ===================================================================================================================

const H_L1 = ['####E########', '#......#....#', '#......#....#', '#......+....#', '#......#....#', '#S.....#....#', '#...........#', '####+########']
const H_ZONES = ['#############', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaadd#bbbb#', '#aaaadd#bbbb#', '#...........#', '#############']
const H_ROOMS = { a: { name: '主室', slots: 6 }, b: { name: '浴廁', slots: 2, fixed_use: '浴廁' }, d: { name: '凹室', slots: 2 } }
const H_HOME: Rec = (() => {
  const cells: Rec[] = [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }]
  H_L1.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'S') cells.push({ id: 'S1', at: [x, y], mark: 'S', name: '監視器' }) }))
  return { id: 'home_l1', kind: 'home', size: [13, 8], rooms: H_ROOMS, sheets: [{ id: 'main', name: 'home_l1', size: [13, 8], layout: H_L1, zones: H_ZONES, cells }] }
})()
const H_STREET: Rec = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5], layout: ['##########', '#F.......#', 'E.1....2.E', '#........#', '##########'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '住處' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const hItem = (id: string, name: string, extra: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...extra })
const H_PART = (id: string, material: string): Rec => ({ id, name: id, type: 'limb', material, brand: 'hz', grade: 2, price: 100, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new' })
const INLINE = (id: string, material: string, uid: string): Rec => ({ ...H_PART(id, material), uid, unreg: true, desc: '一個內嵌的零件。' })
const H_PACK: ContentPack = {
  id: 'econ_home',
  content: {
    special_map: [structuredClone(H_STREET), structuredClone(H_HOME)],
    facility_type: [{ id: 'fac_home', name: '公寓' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] }],
    block: [{ id: 'b_hive', district: 'd_hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '四號塔的單位' } } }],
    residence: [{ id: 'r_unit', name: '四號塔的單位', district: 'd_hive', block: 'b_hive', facility: 'F1', level: 1, max_level: 1, rent: 100, conceal: 1, layouts: { 1: 'home_l1' } }],
    item: [
      hItem('box', '置物箱', { furniture: { function: 'storage', comfort: 0, storage: 12, size: [1, 1] } }),
      hItem('jacket', '外套'),
      hItem('organ', '培養的腎', { trade_category: 'bio', no_sell: true }),
      hItem('tagged', '活的東西', { tags: ['bio'] }),
    ],
    part: [H_PART('pt_arm_bio', 'bio'), H_PART('pt_arm_mech', 'mech')],
    bill_rule: [{ id: 'default', debt_faction: 'f_alpha', debt_rate: 0.1 }],
  } as unknown as ContentPack['content'],
}

const makeHome = () => {
  const { game } = makeGame({
    features: [meterFeature(testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })), characterFeature, worldFeature, billsFeature, homeFeature, restFeature],
    content: [METER_CONTENT, H_PACK], seed: 7, pc: { hp: 40 }, patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 100000, cash: 5000 } },
  })
  game.commit(rentDraft(game.k, game.state, 'r_unit'))
  game.commit(arrive(game.k, game.state, 'b_hive', 'F1'))
  game.commit(enterDraft(game.k, game.state))
  game.state.inventory.push({ id: 'box', qty: 1 })
  game.commit(place(game.k, game.state, { item: 'box', x: 1, y: 1 }))
  expect(game.gridMove([2, 1]).status).toBe('applied')
  return game
}
const bag = (g: ReturnType<typeof makeHome>, id: string, data?: Rec) => { g.state.inventory.push({ id, qty: 1, ...(data ? { data } : {}) }) }

describe('M7-economy-gaps 四：生體件不能進箱子（1663）', () => {
  it('isLiving：零件材質 bio、物品的貿易類別或標籤是 bio、內嵌零件材質 bio 都是活的；機械零件、一般物品不是', () => {
    const g = makeHome()
    expect(isLiving(g.k, { id: 'pt_arm_bio' })).toBe(true)
    expect(isLiving(g.k, { id: 'pt_arm_mech' })).toBe(false)
    expect(isLiving(g.k, { id: 'organ' })).toBe(true)
    expect(isLiving(g.k, { id: 'tagged' })).toBe(true)
    expect(isLiving(g.k, { id: 'jacket' })).toBe(false)
    expect(isLiving(g.k, { id: 'nothing_here' })).toBe(false)
    expect(isLiving(g.k, { id: 'unreg_part', data: { uid: 'u1', part: INLINE('inline_bio', 'bio', 'u1') } })).toBe(true)
    expect(isLiving(g.k, { id: 'unreg_part', data: { uid: 'u2', part: INLINE('inline_mech', 'mech', 'u2') } })).toBe(false)
    expect(livingReason(g.k, 'organ')).toBe('培養的腎是活的生體件，不能放進箱子。')
  })

  it('放進置物箱：生體件被擋（寫出名字），機械零件與外套放得進去；背包裡的東西還在', () => {
    const g = makeHome()
    for (const id of ['pt_arm_bio', 'organ', 'tagged', 'pt_arm_mech', 'jacket']) bag(g, id)
    for (const id of ['pt_arm_bio', 'organ', 'tagged']) {
      expect(stashPutBlock(g.k, g.state, { box: 'f1', item: id })).toContain('是活的生體件，不能放進箱子')
      expect(reasonOf(() => stashPut(g.k, g.state, { box: 'f1', item: id }))).toContain('不能放進箱子')
      expect(g.state.inventory.some((s) => s.id === id)).toBe(true)
    }
    for (const id of ['pt_arm_mech', 'jacket']) {
      expect(stashPutBlock(g.k, g.state, { box: 'f1', item: id })).toBeNull()
      g.commit(stashPut(g.k, g.state, { box: 'f1', item: id }))
    }
    expect(readHome(g.state).bases.r_unit!.stash.f1!.map((s) => s.id).sort()).toEqual(['jacket', 'pt_arm_mech'])
  })

  it('內嵌的生體零件（有 uid 的那一疊）也擋', () => {
    const g = makeHome()
    bag(g, 'unreg_part', { uid: 'u1', part: INLINE('inline_bio', 'bio', 'u1') })
    expect(stashPutBlock(g.k, g.state, { box: 'f1', item: 'unreg_part', stack: 'u1' })).toContain('生體件')
    bag(g, 'unreg_part', { uid: 'u2', part: INLINE('inline_mech', 'mech', 'u2') })
    expect(stashPutBlock(g.k, g.state, { box: 'f1', item: 'unreg_part', stack: 'u2' })).toBeNull()
  })

  it('寄放處取到箱子：生體件被擋、取回背包（to: bag）照常', () => {
    const g = makeHome()
    const h = readHome(g.state)
    h.depot.stacks.push({ id: 'organ', qty: 1 }, { id: 'jacket', qty: 1 })
    g.commit(draft([{ op: 'ext', key: 'home', value: JSON.parse(JSON.stringify(h)) }]))
    expect(depotTakeBlock(g.k, g.state, { item: 'organ', to: 'f1' })).toContain('不能放進箱子')
    expect(depotTakeBlock(g.k, g.state, { item: 'organ', to: 'bag' })).toBeNull()
    expect(depotTakeBlock(g.k, g.state, { item: 'jacket', to: 'f1' })).toBeNull()
  })
})

// ===================================================================================================================
// 二（續）、帶夥伴一起顧自己的店（workShift 的 with；home/shopPartner.ts）
// ===================================================================================================================

const S_UP = ['####E########', '#......#....#', '#......#....#', '#......+....#', '#......#....#', '#...........#', '#...........#', '#############']
const S_UPZ = ['#############', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#aaaaaa#bbbb#', '#...........#', '#...........#', '#############']
const S_SHOP = ['#############', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############']
const S_SHOPZ = ['#############', '#ffffffkkkkk#', '#ffffffkkkkk#', '#ffffffkkkkk#', '#ffffffkkkkk#', '#ffffffkkkkk#', '#...........#', '#############']
const S_ROOMS = { a: { name: '主室', slots: 6 }, b: { name: '浴廁', slots: 2, fixed_use: '浴廁' } }
const S_HOME3: Rec = {
  id: 'home_l3', kind: 'home', size: [13, 8], rooms: { ...S_ROOMS, f: { name: '前場', slots: 8 }, k: { name: '後場', slots: 6, store: true } },
  sheets: [
    { id: 'up', name: '樓上', size: [13, 8], layout: S_UP, zones: S_UPZ, cells: [{ id: 'E1', at: [4, 0], mark: 'E', name: '大門' }], links: [{ at: [[6, 6]], to: 'shop', land: [6, 5] }] },
    { id: 'shop', name: '一樓', size: [13, 8], layout: S_SHOP, zones: S_SHOPZ, links: [{ at: [[6, 6]], to: 'up', land: [6, 5] }] },
  ],
}
const S_STREET: Rec = {
  id: 'm_street', kind: 'street', size: [12, 5],
  sheets: [{
    id: 'street', name: '街', size: [12, 5], layout: ['############', '#F.........#', 'E.1......2.E', '#..........#', '############'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '一號' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [11, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [9, 2], cover: 'dense' }],
  }],
}
const S_PACK: ContentPack = {
  id: 'econ_shop',
  content: {
    special_map: [structuredClone(S_STREET), structuredClone(S_HOME3)],
    facility_type: [{ id: 'fac_home', name: '公寓' }],
    district: [{ id: 'hive', name: '蜂巢', grade: 1, blocks: ['b_hive'] }],
    block: [{ id: 'b_hive', district: 'hive', name: '四號塔', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_home', name: '一號' } } }],
    residence: [{ id: 'r_shop', name: '四號塔的店面', district: 'hive', block: 'b_hive', facility: 'F1', level: 3, max_level: 3, rent: 100, conceal: 1, layouts: { 3: 'home_l3' }, shop_ok: ['bar', 'clinic', 'relay', 'workshop'] }],
    faction: [{ id: 'police', name: '市警', short: '市警', class: 'public' }, { id: 'eden', name: '伊甸園', short: '伊甸園', class: 'corp' }],
    item: [hItem('plant', '植物', { furniture: { function: 'decor', comfort: 1, size: [1, 1] } })],
    bill_rule: [{ id: 'default', debt_faction: 'eden', debt_rate: 0.1 }],
  } as unknown as ContentPack['content'],
}
let rosterSet = new Set<string>()
const ROSTER_COND: Feature = {
  id: 'roster_cond',
  install(k) { k.conditions.register<{ kind: string; who: string }>({ kind: 'in_roster', owner: 'roster_cond', validate: () => [], test: (c) => rosterSet.has(c.who) }) },
}
const AFF = testMeter({ kind: 'affinity', owner: 'npcs', name: '親密度', keyed: 'npc', min: -100, max: 100 })
const makeShop = (o: { noRoster?: boolean; kind?: string } = {}) => {
  rosterSet = new Set(['n_amy', 'n_bo'])
  const { game } = makeGame({
    features: [meterFeature(AFF, testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' }), testMeter({ kind: 'favor', owner: 'fixer', name: '好感', min: -100, max: 100, keyed: 'faction' })), characterFeature, worldFeature, billsFeature, homeFeature, restFeature, ...(o.noRoster ? [] : [ROSTER_COND])],
    content: [METER_CONTENT, S_PACK], seed: 7, pc: { hp: 40, attrs: { charm: 10 }, skills: { negotiate: 2, perform: 2, medicine: 1, mechanics: 1, seduce: 1 } } as never,
    actors: [makeActor({ id: 'n_amy', name: '艾咪', role: 'npc' }), makeActor({ id: 'n_bo', name: '鮑', role: 'npc' }), makeActor({ id: 'n_cy', name: '西', role: 'npc' })],
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 200000, cash: 5000 }, party: ['pc', 'n_amy'] } as never,
  })
  game.commit(rentDraft(game.k, game.state, 'r_shop'))
  game.commit(arrive(game.k, game.state, 'b_hive', 'F1'))
  game.commit(openShop(game.k, game.state, { kind: o.kind ?? 'bar' }))
  return game
}
type SG = ReturnType<typeof makeShop>
const setAff = (g: SG, id: string, v: number) => g.commit(draft([{ op: 'meter', kind: 'affinity', key: id, set: v } as never]))
const affOf = (g: SG, id: string) => meterOf(g.k, g.state, 'affinity', id)
const nowMin = (g: SG) => toMinutes(g.state.time)

describe('M7-economy-gaps 二：帶夥伴一起顧店（1664、1665）', () => {
  it('規則 partner_affinity 預設 40（資料同）；格式不對（小數、超出 0..100）被擋；資料可以蓋掉', () => {
    const g = makeShop()
    expect(DEFAULT_SHOP_RULES.partner_affinity).toBe(40)
    expect(shopRules(g.k).partner_affinity).toBe(40)
    const bad = (v: unknown) => () => makeGame({ features: [meterFeature(), characterFeature, worldFeature, billsFeature, homeFeature], content: [METER_CONTENT, S_PACK, { id: 'x', content: { home_rule: [{ id: 'default', shop: { partner_affinity: v } }] } as never }] })
    expect(bad(40.5)).toThrow(/partner_affinity/)
    expect(bad(101)).toThrow(/partner_affinity/)
    const ok = makeGame({ features: [meterFeature(), characterFeature, worldFeature, billsFeature, homeFeature], content: [METER_CONTENT, S_PACK, { id: 'x', content: { home_rule: [{ id: 'default', shop: { partner_affinity: 60 } }] } as never }] }).game
    expect(shopRules(ok.k).partner_affinity).toBe(60)
  })

  it('帶不了的原因一條一個：不在名冊、不在身邊、親密度不到（39 不行 40 行）、正在忙別的', () => {
    const g = makeShop()
    setAff(g, 'n_amy', 39)
    expect(shopPartnerBlocks(g.k, g.state, 'n_amy')).toEqual(['艾咪不想去。'])
    setAff(g, 'n_amy', 40)
    expect(shopPartnerBlocks(g.k, g.state, 'n_amy')).toEqual([])
    // 鮑在名冊上、不在隊上、也不在這一處（沒有 npc_here 條件）
    setAff(g, 'n_bo', 80)
    expect(shopPartnerBlocks(g.k, g.state, 'n_bo')).toEqual(['鮑不在你身邊，帶不了。'])
    // 西不在名冊
    setAff(g, 'n_cy', 80)
    g.state.party.push('n_cy')
    expect(shopPartnerBlocks(g.k, g.state, 'n_cy')).toEqual(['西不在你的名冊上。'])
    expect(shopPartnerBlocks(g.k, g.state, 'nobody')).toEqual(['找不到這個人。'])
    expect(shopPartnerBlocks(g.k, g.state, 'pc')).toEqual(['你自己不用被帶。'])
    // 正在忙別的
    g.commit(draft([{ op: 'actor.condition', id: 'n_amy', condition: 'busy', until: nowMin(g) + 60, by: 'work', note: '上班' } as never]))
    expect(shopPartnerBlocks(g.k, g.state, 'n_amy')).toEqual(['艾咪已經在上班忙了。'])
    // 受傷、被抓的（fix-long T5）
    g.state.actors.n_amy!.conditions = [{ id: 'injured' }, { id: 'arrested', until: nowMin(g) + 60 }, { id: 'lying_low', until: nowMin(g) }]
    expect(shopPartnerBlocks(g.k, g.state, 'n_amy')).toEqual(['艾咪受傷了，現在沒空。', '艾咪被抓了，現在沒空。'])
  })

  it('沒有人登記名冊：所有人都帶不了（原因是不在名冊上）、畫面列不出夥伴，也不會炸', () => {
    const g = makeShop({ noRoster: true })
    setAff(g, 'n_amy', 80)
    expect(shopPartnerBlocks(g.k, g.state, 'n_amy')).toContain('艾咪不在你的名冊上。')
    expect(shopView(g.k, g.state)!.partners).toEqual([])
  })

  it('帶夥伴顧一班：夥伴 busy 到下班（by home、note 一起顧店）、記一筆在他自己身上、報告有 shop.partner；第一班親密度 +1、同一天第二班不加', () => {
    const g = makeShop()
    setAff(g, 'n_amy', 50)
    const t0 = nowMin(g)
    const d = workShift(g.k, g.state, 4, { with: 'n_amy' })
    expect(d.timeline.some((t) => t.tag === 'shop.partner')).toBe(true)
    expect(d.timeline.find((t) => t.tag === 'shop.partner')).toMatchObject({ actor: 'n_amy', data: { with: 'n_amy', hours: 4, kind: 'bar', affinity: 1 } })
    g.commit(d)
    expect(affOf(g, 'n_amy')).toBe(51)
    const busy = g.state.actors.n_amy!.conditions.find((c) => c.id === 'busy') as Rec
    expect(busy).toMatchObject({ until: t0 + 240, by: 'home', note: '一起顧店' })
    expect((g.state.actors.n_amy!.ext as Rec).shop_shift).toEqual({ shifts: 1, minutes: 240, day: 3 })
    // 夥伴忙完了，同一天再來一班：親密度不再加、帳記到兩班
    g.commit(draft([{ op: 'time', minutes: 240 }], 'test.wait'))
    g.commit(workShift(g.k, g.state, 4, { with: 'n_amy' }))
    expect(affOf(g, 'n_amy')).toBe(51)
    expect((g.state.actors.n_amy!.ext as Rec).shop_shift).toEqual({ shifts: 2, minutes: 480, day: 3 })
    // 隔天再來：又加 1
    g.commit(draft([{ op: 'time', minutes: 1440 }], 'test.wait'))
    g.commit(workShift(g.k, g.state, 4, { with: 'n_amy' }))
    expect(affOf(g, 'n_amy')).toBe(52)
  })

  it('帶不了就整班不做（拒絕的原因是 shopPartnerBlocks 的第一條）；不帶人的一班和以前一樣（沒有 shop.partner、沒有 with）', () => {
    const g = makeShop()
    setAff(g, 'n_amy', 10)
    expect(reasonOf(() => workShift(g.k, g.state, 4, { with: 'n_amy' }))).toBe('艾咪不想去。')
    const before = JSON.stringify(g.state.actors.n_amy)
    const plain = workShift(g.k, g.state, 4)
    expect(plain.timeline.some((t) => t.tag === 'shop.partner')).toBe(false)
    g.commit(plain)
    expect(JSON.stringify(g.state.actors.n_amy)).toBe(before)
  })

  it('夥伴不領薪（暫定）：帶人與不帶人，主角這一班的店收入一樣', () => {
    const a = makeShop()
    const b = makeShop()
    setAff(b, 'n_amy', 80)
    const da = workShift(a.k, a.state, 4)
    const db = workShift(b.k, b.state, 4, { with: 'n_amy' })
    const cashOf = (d: ReportDraft) => d.changes.filter((c) => (c as Rec).op === 'cash' || (c as Rec).op === 'cred')
    expect(cashOf(db)).toEqual(cashOf(da))
  })

  it('shopView 的 partners：名冊上的人逐個列出、帶得了的 ok、帶不了的寫第一個原因', () => {
    const g = makeShop()
    setAff(g, 'n_amy', 80)
    setAff(g, 'n_bo', 80)
    const v = shopView(g.k, g.state)!
    expect(v.partners).toEqual([
      // affinity、gain：M7-engine-followups 第二輪第 7 項（夥伴好感的數字由引擎給）
      { id: 'n_amy', name: '艾咪', ok: true, reason: null, affinity: 80, gain: 1 },
      { id: 'n_bo', name: '鮑', ok: false, reason: '鮑不在你身邊，帶不了。', affinity: 80, gain: 1 },
    ])
  })
})

// ===================================================================================================================
// 三、shop_trouble 事件內容（engine/data/world/events.json；EVENTS 4.6、5）
// ===================================================================================================================

const dataJson = (file: string): Rec[] => JSON.parse(readFileSync(new URL(`../../data/${file}`, import.meta.url), 'utf8')) as Rec[]
const SHOP_EVENTS = dataJson('world/events.json').filter((e) => typeof e.id === 'string' && e.id.startsWith('ev_shop_'))

describe('M7-economy-gaps 三：shop_trouble 事件（1666）', () => {
  it('五種店各一件：範圍 home、觸發點 shop_trouble、where.shop 是那一種店、三個選項、至少一個選項不擲骰（有退路）', () => {
    expect(SHOP_EVENTS.map((e) => e.where.shop).sort()).toEqual(['bar', 'clinic', 'doll', 'relay', 'workshop'])
    for (const e of SHOP_EVENTS) {
      expect(e).toMatchObject({ scope: 'home', triggers: ['shop_trouble'], category: 'trouble' })
      expect(e.options).toHaveLength(3)
      expect(e.options.some((o: Rec) => o.check === undefined)).toBe(true)
      expect(String(e.text).length).toBeGreaterThan(20)
    }
  })

  it('載進核心不出格式錯誤；觸發點 shop_trouble 在某種店出現，候選就是那一種店的那一件（where.shop 對得上）', () => {
    const { game } = makeGame({
      // rep（街頭信譽）正式由 fixer 定義；娃娃屋那一件失敗會扣信譽（v0.1.7 F9），這裡用替身量表
      features: [meterFeature(testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' }), testMeter({ kind: 'rep', name: '街頭信譽' })), characterFeature, worldFeature, directorFeature, eventRunFeature],
      content: [METER_CONTENT, { id: 'econ_events', content: { event_scope: dataJson('rules/event_scopes.json'), event: SHOP_EVENTS, faction: [{ id: 'police', name: '市警', short: '市警', class: 'public' }] } as never }],
      seed: 7, pc: { hp: 40 } as never,
    })
    const home = scopeOf(game.k, 'home')!
    expect(home).toBeDefined()
    const ids = (shop: string) => eligibleEvents(game.k, game.state, home, 'shop_trouble', { where: { shop } }).map((e) => e.id)
    expect(ids('bar')).toEqual(['ev_shop_bar_tab'])
    expect(ids('clinic')).toEqual(['ev_shop_clinic_inspect'])
    expect(ids('doll')).toEqual(['ev_shop_doll_return'])
    expect(ids('relay')).toEqual(['ev_shop_relay_drop'])
    expect(ids('workshop')).toEqual(['ev_shop_workshop_order'])
    expect(ids('nothing')).toEqual([])
  })
})

// ===================================================================================================================
// 五、以機代酬（mech 回答 fixer.reward；pay.ts）與 六、黑市拍賣多次出價（mech.bid；routes.ts）
// ===================================================================================================================

const M_GUN = { id: 'mw_gun', name: '雙聯機槍', class: 'lmg', grade: 1, dice: 4, type: 'physical', range: [1, 6], mag: 4, cover_mult: 1, traits: ['sweep'], price: 1000 }
const mFrame = (id: string, name: string, grade: number, o: Rec = {}) => ({ id, name, grade, durability: 33, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 3, 4], backlash: [10, 20, 30, 50], stock: ['mw_gun'], brand: 'f_alpha', frame_price: 2000, ...o })
const M_FRAMES = [mFrame('mf_std_1', '標準機', 1), mFrame('mf_mustang_3', '野馬', 3, { durability: 55, frame_price: 9000 }), mFrame('mf_mustang_4', '野馬改', 4, { durability: 62, frame_price: 30000 })]
const M_STUBS: Feature = {
  id: 'econ_mech_stubs',
  install(k) {
    k.content.defineKind({ kind: 'facility_type', owner: 'econ_mech_stubs', validate: () => [] })
    k.conditions.register({ kind: 'at_facility', owner: 'econ_mech_stubs', validate: () => [], test: () => false })
    k.conditions.register({ kind: 'in_roster', owner: 'econ_mech_stubs', validate: () => [], test: () => false })
  },
}
const M_RULE = (patch: Rec = {}): Rec => ({
  id: 'default', repair_base: [150, 500, 1600, 6000, 19000], elite_hp: [110, 130, 167, 207, 250],
  routes: { yard: { pool: ['mf_std_1'] }, retire: { pool: ['mf_mustang_3'] }, ...patch },
})
const makeMech = (o: { rule?: Rec; cred?: number; seed?: number; pilots?: boolean } = {}) => {
  const { game } = makeGame({
    features: [M_STUBS, meterFeature(testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' }), testMeter({ kind: 'rep', owner: 'fixer', name: '街頭信譽', min: 0, max: 100, start: 0, keyed: 'none' }), testMeter({ kind: 'affinity', owner: 'roster', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' })), characterFeature, mechFeature],
    content: [METER_CONTENT, { id: 'econ_mech', content: { mech_weapon: [M_GUN], mech_frame: structuredClone(M_FRAMES), mech_rule: [o.rule ?? M_RULE()] } as unknown as ContentPack['content'] }],
    seed: o.seed ?? 11, pc: { skills: { mechanics: 3, sync: 3, negotiate: 3 } } as never,
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: o.cred ?? 1000000, cash: 0 } } as never,
  })
  return game
}
type MechG = ReturnType<typeof makeMech>
const openBid = (g: MechG, frame = 'mf_mustang_3', grade = 3) => {
  const r = g.k.effects.resolve([{ kind: 'mech_auction', frame, grade }], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  g.commit(draft(r.changes, 'test.auction'))
}
const bidOf = (g: MechG) => routeOffers(g.k, g.state).auction.offers[0]!

describe('M7-economy-gaps 五：以機代酬（1667、1668）', () => {
  const payRule = (pay: Rec = {}) => M_RULE({ pay: { by: { f_alpha: 'mf_mustang_3' }, chance: 1, ...pay } })
  const ask = (g: MechG, o: Rec = {}) => ({ state: g.state, phase: 'offer' as const, fixer: 'fx', commission: { id: 'c1', kind: 'run', grade: 3, employer: 'f_alpha', reward: 30000, ...(o.commission ?? {}) }, seed: o.seed ?? 's1' })

  it('預設：routes.pay 的 by 是空的（內容之後補），所以預設沒有人以機代酬；比例、等級、機率的預設', () => {
    const g = makeMech()
    expect(mechRules(g.k).routes.pay).toEqual({ grade_min: 3, chance: 0.5, ratio: 0.5, grade_cap: 3, by: {} })
    expect(answerPay(g.k, ask(g))).toBeUndefined()
  })

  it('符合：給一台退役機（級 ＝ 委託等級 − 1、最高 III 與骨架的級）、現金 0%、效果是 mech_grant（已大修、落在整備坑）', () => {
    const g = makeMech({ rule: payRule() })
    const a = answerPay(g.k, ask(g))!
    expect(a).toMatchObject({ by: 'mech', cash_pct: 0 })
    expect(a.label).toContain('野馬')
    expect(a.effects).toEqual([{ kind: 'mech_grant', frame: 'mf_mustang_3', grade: 2, pilot: '$pc', where: 'yard', overhauled: true }])
    expect((answerPay(g.k, ask(g, { commission: { grade: 5 } }))!.effects[0] as Rec).grade).toBe(3)
    const r = g.k.effects.resolve([{ ...(a.effects[0] as Rec), pilot: 'pc' }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.errors).toEqual([])
    g.commit(draft(r.changes, 'test.pay'))
    expect(mechsOf(g.state)).toHaveLength(1)
    expect(mechsOf(g.state)[0]).toMatchObject({ frame: 'mf_mustang_3', grade: 2, overhauled: true, where: 'yard' })
  })

  it('不符合就不回答：雇主不在 by、等級不到、報酬太少（要有那台標售價的一半以上）、payout 階段、主角已經有機甲', () => {
    const g = makeMech({ rule: payRule() })
    expect(answerPay(g.k, ask(g, { commission: { employer: 'f_beta' } }))).toBeUndefined()
    expect(answerPay(g.k, ask(g, { commission: { employer: undefined } }))).toBeUndefined()
    expect(answerPay(g.k, ask(g, { commission: { grade: 2 } }))).toBeUndefined()
    expect(answerPay(g.k, ask(g, { commission: { reward: 13499 } }))).toBeUndefined()
    expect(answerPay(g.k, ask(g, { commission: { reward: 13500 } }))).toBeDefined()
    expect(answerPay(g.k, ask(g, { commission: { reward: undefined } }))).toBeUndefined()
    expect(answerPay(g.k, { ...ask(g), phase: 'payout' })).toBeUndefined()
    const has = makeMech({ rule: payRule() })
    const r = has.k.effects.resolve([{ kind: 'mech_grant', frame: 'mf_mustang_3', grade: 3, pilot: 'pc', where: 'yard', overhauled: true }], effectCtx(has.k, has.state, { source: 'builtin' }))
    has.commit(draft(r.changes, 'test.pay'))
    expect(answerPay(has.k, ask(has))).toBeUndefined()
  })

  it('機率：chance 0 永遠不給、chance 1 永遠給；同一個存檔同一件委託回答一樣（固定亂數）；掛點 fixer.reward 走得通', () => {
    const never = makeMech({ rule: payRule({ chance: 0 }) })
    expect(answerPay(never.k, ask(never))).toBeUndefined()
    const half = makeMech({ rule: payRule({ chance: 0.5 }) })
    const seen = new Set<boolean>()
    for (let i = 0; i < 40; i++) seen.add(answerPay(half.k, ask(half, { seed: `s${i}` })) !== undefined)
    expect(seen).toEqual(new Set([true, false]))
    expect(answerPay(half.k, ask(half, { seed: 'same' }))).toEqual(answerPay(half.k, ask(half, { seed: 'same' })))
    const cursor = half.state.rng.cursor
    answerPay(half.k, ask(half))
    expect(half.state.rng.cursor).toBe(cursor)
    const g = makeMech({ rule: payRule() })
    const answers = g.k.hooks.run('fixer.reward' as never, ask(g) as never).map((x) => x.result as unknown as Rec)
    expect(answers[0]).toMatchObject({ by: 'mech', cash_pct: 0 })
  })

  it('規則格式：by 的骨架查不到、chance／ratio 超出 0..1、grade_cap 不是 1..5 都在載入時被擋', () => {
    const bad = (pay: Rec) => () => makeMech({ rule: M_RULE({ pay }) })
    expect(bad({ by: { f_alpha: 7 } })).toThrow(/pay\.by/)
    expect(bad({ chance: 1.5 })).toThrow(/chance/)
    expect(bad({ ratio: -1 })).toThrow(/ratio/)
    expect(bad({ grade_cap: 9 })).toThrow(/grade_cap/)
    expect(bad({ nope: 1 })).toThrow(/nope|pay/)
    // 骨架查不到：這個雇主不回答（不是載入錯誤；內容之後可以補骨架）
    const g = makeMech({ rule: payRule({ by: { f_alpha: 'mf_nothing' } }) })
    expect(answerPay(g.k, ask(g))).toBeUndefined()
  })
})

describe('M7-economy-gaps 六：黑市拍賣多次出價（1669、1670、1671）', () => {
  it('預設：加價一階 10%、對手預算 0.8～1.3 倍、最多 6 輪、機率 0.7（資料同）；格式不對被擋', () => {
    const g = makeMech()
    expect(mechRules(g.k).routes.auction).toMatchObject({ bid_step: 0.1, rival_cap_min: 0.8, rival_cap_max: 1.3, rival_chance: 0.7, max_rounds: 6 })
    const bad = (a: Rec) => () => makeMech({ rule: M_RULE({ auction: a }) })
    expect(bad({ bid_step: 0 })).toThrow(/bid_step/)
    expect(bad({ max_rounds: 0 })).toThrow(/max_rounds/)
    expect(bad({ rival_chance: 2 })).toThrow(/rival_chance/)
    expect(bad({ rival_cap_min: 1.4, rival_cap_max: 1.0 })).toThrow(/rival_cap/)
  })

  it('沒出過價：照舊（價 27000、next_bid 是起手價 21600、沒有 bid）；起手價是起標價 × (1 − 兩成)', () => {
    const g = makeMech()
    openBid(g)
    expect(bidOf(g)).toMatchObject({ key: 'bid1', price: 27000, next_bid: 21600 })
    expect(bidOf(g).bid).toBeUndefined()
    expect(auctionPrices(g.k, 'mf_mustang_3')).toEqual({ start: 27000, step: 2700, floor: 21600 })
  })

  it('第一次加價：喊起手價、不付錢、擲一次（亂數前進 1）、報告 mech.bid；對手要不是追一階領先、就是退出', () => {
    const g = makeMech()
    openBid(g)
    const cred0 = g.state.money.cred
    const cur = g.state.rng.cursor
    expect(bidBlock(g.k, g.state, { key: 'bid1' })).toBeNull()
    const d = bidDraft(g.k, g.state, { key: 'bid1' })
    expect(d.action).toBe('mech.bid')
    expect(d.timeline.map((t) => t.tag)).toEqual(['mech.bid', 'mech.rival'])
    g.commit(d)
    expect(g.state.money.cred).toBe(cred0)
    expect(g.state.rng.cursor).toBe(cur + 1)
    const b = bidOf(g).bid!
    expect(b.rounds).toBe(1)
    expect(b.top === 'rival' ? b.price : b.price).toBeGreaterThanOrEqual(21600)
    expect(b.top === 'rival' ? b.price : b.price).toBe(b.top === 'rival' ? 21600 + 2700 : 21600)
    expect(b.rounds_left).toBe(5)
  })

  it('對手領先時買不了（要先加價）、加價成立；主角領先時加價被擋、買下照目前的價成交（不交涉、不擲骰、出價用掉）', () => {
    let rivalLead = false
    let pcLead = false
    for (let seed = 1; seed <= 60 && !(rivalLead && pcLead); seed++) {
      const g = makeMech({ seed })
      openBid(g)
      g.commit(bidDraft(g.k, g.state, { key: 'bid1' }))
      const o = bidOf(g)
      if (o.bid!.top === 'rival' && !rivalLead) {
        rivalLead = true
        expect(buyBlock(g.k, g.state, { route: 'auction', key: 'bid1' })).toBe(`對手領先中（C$${formatAmount(o.bid!.price)}），要先加價。`)
        expect(bidBlock(g.k, g.state, { key: 'bid1' })).toBeNull()
        expect(o.next_bid).toBe(o.bid!.price + 2700)
      } else if (o.bid!.top === 'pc' && !pcLead) {
        pcLead = true
        expect(bidBlock(g.k, g.state, { key: 'bid1' })).toContain('最高價是你的')
        expect(o.next_bid).toBeNull()
        const cred0 = g.state.money.cred
        const cur = g.state.rng.cursor
        g.commit(buyDraft(g.k, g.state, { route: 'auction', key: 'bid1' }))
        expect(cred0 - g.state.money.cred).toBe(o.bid!.price)
        expect(g.state.rng.cursor).toBe(cur)
        expect(routeOffers(g.k, g.state).auction.offers).toEqual([])
        expect(mechsOf(g.state)).toHaveLength(1)
        expect(mechsOf(g.state)[0]).toMatchObject({ frame: 'mf_mustang_3', overhauled: false, echo: true })
      }
    }
    expect(rivalLead && pcLead).toBe(true)
  })

  it('一直加價最多 6 輪就拿到最高價；成交價不低於起手價、不高於起手價 ＋ 五階；每一輪價單調往上；亂數用在固定的用途上（同存檔同結果）', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const g = makeMech({ seed })
      openBid(g)
      let last = 0
      let rounds = 0
      while (bidBlock(g.k, g.state, { key: 'bid1' }) === null && rounds < 12) {
        g.commit(bidDraft(g.k, g.state, { key: 'bid1' }))
        rounds++
        const b = bidOf(g).bid!
        expect(b.price).toBeGreaterThanOrEqual(last)
        last = b.price
        if (b.top === 'pc') break
      }
      const b = bidOf(g).bid!
      expect(b.top).toBe('pc')
      expect(rounds).toBeLessThanOrEqual(6)
      expect(b.price).toBeGreaterThanOrEqual(21600)
      expect(b.price).toBeLessThanOrEqual(21600 + 2700 * 5)
      const again = makeMech({ seed })
      openBid(again)
      for (let i = 0; i < rounds; i++) again.commit(bidDraft(again.k, again.state, { key: 'bid1' }))
      expect(bidOf(again).bid).toEqual(b)
    }
  })

  it('錢不夠付喊價：加價被擋；沒有這一筆出價、已有機甲沒有可選的機師也被擋；畫面不透露對手的預算', () => {
    const poor = makeMech({ cred: 1000 })
    openBid(poor)
    expect(bidBlock(poor.k, poor.state, { key: 'bid1' })).toMatch(/不夠/)
    expect(reasonOf(() => bidDraft(poor.k, poor.state, { key: 'bid1' }))).toMatch(/不夠/)
    const g = makeMech()
    expect(bidBlock(g.k, g.state, { key: 'bid9' })).toMatch(/沒有這一筆出價/)
    openBid(g)
    g.commit(bidDraft(g.k, g.state, { key: 'bid1' }))
    expect(JSON.stringify(routeOffers(g.k, g.state))).not.toMatch(/cap/)
  })
})

// ===================================================================================================================
// 七、黑市（進出、帶路、看得到什麼、浮動、收贓）、洗錢、長期折扣、月台市集（人情加現金晶片）
// ===================================================================================================================

const T_ITEM = (id: string, name: string, o: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...o })
const T_ITEMS: Rec[] = [
  T_ITEM('i_pistol', '手槍', { category: 'weapon', grade: 2, price: 100 }),
  T_ITEM('i_rifle', '步槍', { category: 'weapon', grade: 4, price: 800 }),
  T_ITEM('i_rare', '珍品', { category: 'weapon', grade: 5, price: 2000 }),
  T_ITEM('i_stim', '違禁興奮劑', { category: 'consumable', grade: 4, price: 300, legal: 'banned' }),
  T_ITEM('i_med', '醫療包', { category: 'consumable', grade: 1, price: 50, tags: ['medical'] }),
  T_ITEM('i_smg', '衝鋒槍', { category: 'weapon', grade: 3, price: 600 }),
  T_ITEM('i_hot', '贓槍', { category: 'weapon', grade: 2, price: 400, legal: 'banned' }),
]
const T_MAP: SpecialMapEntry = {
  id: 'm_street', kind: 'street', size: [14, 5],
  sheets: [{
    id: 'street', name: '街', size: [14, 5], layout: ['##############', '#F.F.F.......#', 'E.1........2.E', '#............#', '##############'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '一號' }, { id: 'F2', at: [3, 1], mark: 'F', name: '二號' }, { id: 'F3', at: [5, 1], mark: 'F', name: '三號' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
} as never
const T_PACK = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const fac = { F1: { type: 'fac_shop', name: '一號' }, F2: { type: 'fac_shop', name: '二號' }, F3: { type: 'fac_shop', name: '三號' } }
  const c: Record<string, Rec[]> = {
    special_map: [structuredClone(T_MAP) as unknown as Rec],
    skill: [{ id: 'negotiate', name: '交涉', attr: 'charm', desc: '講價、說服。' }],
    facility_type: [{ id: 'fac_shop', name: '商店' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_market'] }, { id: 'd_rust', name: '鏽帶', grade: 2, blocks: ['b_yard'] }],
    block: [
      { id: 'b_market', district: 'd_hive', name: '市場', kind: 'block', map: 'm_street', exits: {}, facilities: structuredClone(fac) },
      { id: 'b_yard', district: 'd_rust', name: '院子', kind: 'block', map: 'm_street', exits: {}, facilities: structuredClone(fac) },
    ],
    item: structuredClone(T_ITEMS),
    shop_type: [
      { id: 't_black', name: '黑市', catalog: ['weapon', 'consumable'], buys: ['weapon', 'consumable'], grade_max: 5, cash: 'only', shop_mult: 1, temper: 0, black: true },
      { id: 't_plat', name: '月台市集', catalog: ['weapon', 'consumable'], buys: ['weapon', 'consumable'], grade_max: 3, cash: true, shop_mult: 1, temper: 0, platform: true },
      { id: 't_gen', name: '雜貨店', catalog: ['weapon', 'consumable'], buys: ['weapon', 'consumable'], grade_max: 3, cash: true, shop_mult: 1, temper: 0 },
    ],
    shop: [
      { id: 's_black', type: 't_black', name: '夜港黑市', district: 'd_hive', block: 'b_market', facility: 'F1', owner: 'npc_ann', backer: 'f_alpha', fixed: ['i_pistol', 'i_rifle', 'i_rare', 'i_stim', 'i_med'] },
      { id: 's_street', type: 't_gen', name: '四十二番街的店', district: 'd_hive', block: 'b_market', facility: 'F2', owner: 'npc_ann', launder: 'street42', fixed: ['i_pistol', 'i_med'] },
      { id: 's_pier', type: 't_gen', name: '碼頭攤', district: 'd_hive', block: 'b_market', facility: 'F3', launder: 'pier_stall' },
      { id: 's_plat', type: 't_plat', name: '月台市', district: 'd_rust', block: 'b_yard', facility: 'F1', fixed: ['i_pistol', 'i_med', 'i_smg'] },
      { id: 's_ship', type: 't_gen', name: '賭船', district: 'd_rust', block: 'b_yard', facility: 'F2', launder: 'fortune_ship' },
      { id: 's_doujin', type: 't_gen', name: '同人夜市', district: 'd_rust', block: 'b_yard', facility: 'F3', launder: 'doujin_market' },
    ],
    faction: [{ id: 'rouge', name: '胭脂', short: '胭脂', class: 'street' }],
  }
  patch(c)
  return { id: 'econ_trade', content: c as unknown as ContentPack['content'] }
}
const T_METERS = [
  testMeter({ kind: 'favor', owner: 't', name: '好感', min: -100, max: 100, keyed: 'faction' }),
  testMeter({ kind: 'hostility', owner: 't', name: '敵對值', keyed: 'faction' }),
  testMeter({ kind: 'affinity', owner: 't', name: '親密度', keyed: 'npc', min: -100, max: 100 }),
  testMeter({ kind: 'rep', owner: 't', name: '街頭信譽', min: 0, max: 100, start: 0, keyed: 'none' }),
]
const makeTrade = (o: { pack?: ContentPack; flags?: Rec; seed?: number; time?: GameState['time'] } = {}) => {
  const { game } = makeGame({
    features: [meterFeature(...T_METERS), COND_STUBS, characterFeature, worldFeature, favorsFeature, tradeFeature], content: [METER_CONTENT, o.pack ?? T_PACK()], seed: o.seed ?? 7,
    pc: { hp: 40, attrs: { charm: 10 }, skills: { negotiate: 3 } } as never,
    patch: { time: o.time ?? { day: 3, hour: 10, minute: 0 }, money: { cred: 100000, cash: 100000 }, flags: o.flags ?? {} } as never,
  })
  return game
}
type TG = ReturnType<typeof makeTrade>
const setRep = (g: TG, v: number) => { (g.state.meters.rep ??= {})[METER_NONE_KEY] = v }
const setM = (g: TG, kind: string, key: string, v: number) => { (g.state.meters[kind] ??= {})[key] = v }
const owe = (g: TG, size: 'small' | 'mid' = 'small', who = 'npc_ann') => {
  const r = g.k.effects.resolve([{ kind: 'owed_to_pc', who, size }], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  g.commit(draft(r.changes, 'test.owe'))
}
const stat = (g: TG, id: string) => g.k.stats.stat(g.state, 'pc', id)
const standAt = (g: TG, block: string, fac: string) => { g.commit(arrive(g.k, g.state, block, fac)) }
const stockIds = (g: TG, shop: string) => stockOf(g.k, g.state, shop).map((r) => r.item).sort()

describe('M7-economy-gaps 七：規則與格式（1672）', () => {
  it('預設值：黑市（浮動 0.3、收贓 0.3、信譽一階、好感 20、IV 級一半、帶路用小人情）、月台市（×1.5、人情 300／1,500）、長期折扣（親密度 40、5%／10%、30 分鐘）、六個洗錢據點（0ik：多一個緋櫻銀行網內分行的兌換窗口）', () => {
    expect(DEFAULT_TRADE_RULES.black).toEqual({ fluctuate: 0.3, fence_ratio: 0.3, rep_min: 1, favor_min: 20, named_share: 0.5, escort: { size: 'small' } })
    expect(DEFAULT_TRADE_RULES.platform).toEqual({ cash_mult: 1.5, favor_small: 300, favor_mid: 1500 })
    expect(DEFAULT_TRADE_RULES.long).toEqual({ affinity_min: 40, success: 0.05, critical: 0.1, minutes: 30 })
    expect(Object.keys(DEFAULT_TRADE_RULES.launder).sort()).toEqual(['avenue_bank', 'doujin_market', 'fortune_ship', 'own_shop', 'pier_stall', 'street42'])
    expect(DEFAULT_TRADE_RULES.launder.fortune_ship).toMatchObject({ fee: 0.1, cap: 20000, favor: { faction: 'rouge', min: 30 } })
    expect(DEFAULT_TRADE_RULES.launder.street42).toMatchObject({ fee: 0.15, cap: 5000 })
    expect(DEFAULT_TRADE_RULES.launder.pier_stall).toMatchObject({ fee: 0.15, cap: 5000, hours: [20, 5] })
    expect(DEFAULT_TRADE_RULES.launder.doujin_market).toMatchObject({ fee: 0.2, cap: 2000, weekdays: [5] })
    expect(DEFAULT_TRADE_RULES.launder.own_shop).toMatchObject({ fee: 0.1, cap: 10000, own_shop: true })
  })

  it('資料只寫一部分：沒寫的欄位用預設（black 只寫 fluctuate，其他留著）；launder 整張表由資料換掉', () => {
    const g = makeTrade({ pack: T_PACK((c) => { c.trade_rule = [{ id: 'default', black: { fluctuate: 0.1 }, launder: { only: { name: '唯一據點', fee: 0.5, cap: 100 } } }] }) })
    expect(tradeRules(g.k).black).toEqual({ ...DEFAULT_TRADE_RULES.black, fluctuate: 0.1 })
    expect(Object.keys(tradeRules(g.k).launder)).toEqual(['only'])
  })

  it('格式不對在載入時擋下：浮動超過 1、帶路人情大小不認得、現金倍率 0、洗錢抽成超過 1、據點沒名字、營業時間不是兩個小時、黑市與月台市同時開', () => {
    const rule = (r: Rec) => () => makeTrade({ pack: T_PACK((c) => { c.trade_rule = [{ id: 'default', ...r }] }) })
    expect(rule({ black: { fluctuate: 2 } })).toThrow(/black\.fluctuate/)
    expect(rule({ black: { escort: { size: 'big' } } })).toThrow(/black\.escort/)
    expect(rule({ black: { nope: 1 } })).toThrow(/black\.nope/)
    expect(rule({ platform: { cash_mult: 0 } })).toThrow(/platform\.cash_mult/)
    expect(rule({ platform: { favor_small: 0.5 } })).toThrow(/platform\.favor_small/)
    expect(rule({ long: { success: 2 } })).toThrow(/long\.success/)
    expect(rule({ launder: { x: { name: '', fee: 0.1, cap: 10 } } })).toThrow(/launder\.x\.name/)
    expect(rule({ launder: { x: { name: 'x', fee: 2, cap: 10 } } })).toThrow(/launder\.x\.fee/)
    expect(rule({ launder: { x: { name: 'x', fee: 0.1, cap: 10, hours: [25, 3] } } })).toThrow(/launder\.x\.hours/)
    expect(rule({ launder: { x: { name: 'x', fee: 0.1, cap: 10, weekdays: [9] } } })).toThrow(/launder\.x\.weekdays/)
    const both = () => makeTrade({ pack: T_PACK((c) => { c.shop_type![0] = { ...c.shop_type![0]!, platform: true } }) })
    expect(both).toThrow(/black 與 platform/)
    const bad = () => makeTrade({ pack: T_PACK((c) => { c.shop![0] = { ...c.shop![0]!, launder: 7 } }) })
    expect(bad).toThrow(/launder/)
  })
})

describe('M7-economy-gaps 七：黑市的進出與帶路（1673）', () => {
  it('信譽不到熟面孔（15）進不去：原因寫出要哪一階；剛好 15 進得去；後台勢力好感不到 20 進不去、剛好 20 進得去', () => {
    const g = makeTrade()
    setM(g, 'favor', 'f_alpha', 50)
    setRep(g, 14)
    expect(blackAccess(g.k, g.state, 's_black')).toMatchObject({ ok: false, tier: 0, via: null })
    expect(blackAccess(g.k, g.state, 's_black')!.reason).toContain('熟面孔')
    expect(shopBlock(g.k, g.state, 's_black')).toContain('進不了夜港黑市')
    setRep(g, 15)
    expect(blackAccess(g.k, g.state, 's_black')).toMatchObject({ ok: true, tier: 1, via: 'rep', reason: null })
    expect(shopBlock(g.k, g.state, 's_black')).toBeNull()
    setM(g, 'favor', 'f_alpha', 19)
    expect(blackAccess(g.k, g.state, 's_black')!.reason).toContain('好感只有 19')
    setM(g, 'favor', 'f_alpha', 20)
    expect(blackAccess(g.k, g.state, 's_black')!.ok).toBe(true)
  })

  it('不是黑市的店 blackAccess 是 null、沒有限制；沒有後台勢力的黑市不看好感', () => {
    const g = makeTrade()
    expect(blackAccess(g.k, g.state, 's_street')).toBeNull()
    expect(shopBlock(g.k, g.state, 's_street')).toBeNull()
    const free = makeTrade({ pack: T_PACK((c) => { c.shop![0] = { ...c.shop![0]!, backer: undefined } }) })
    setRep(free, 15)
    expect(blackAccess(free.k, free.state, 's_black')!.ok).toBe(true)
  })

  it('沒有人欠你人情就請不動中間人；有欠一個小人情：帶路用掉那一個、當天進得去一次（不看信譽與好感）、隔天又進不去', () => {
    const g = makeTrade()
    expect(escortBlock(g.k, g.state, 's_black')).toContain('沒有人欠你小人情')
    expect(reasonOf(() => escortDraft(g.k, g.state, 's_black'))).toContain('沒有人欠你小人情')
    owe(g, 'small')
    expect(stat(g, 'favor_small')).toBe(1)
    expect(escortBlock(g.k, g.state, 's_black')).toBeNull()
    const r = g.commit(escortDraft(g.k, g.state, 's_black'))
    expect(r.find((x) => x.action === 'trade.escort')).toBeDefined()
    expect(stat(g, 'favor_small')).toBe(0)
    expect(blackAccess(g.k, g.state, 's_black')).toMatchObject({ ok: true, via: 'pass', tier: 1 })
    expect(shopBlock(g.k, g.state, 's_black')).toBeNull()
    g.state.time = { ...g.state.time, day: 4 }
    expect(blackAccess(g.k, g.state, 's_black')!.ok).toBe(false)
  })

  it('進得去的人、不是黑市的店不用帶路（原因寫清楚）；中人情不能拿來帶路（規則是小人情）', () => {
    const g = makeTrade()
    setRep(g, 20)
    setM(g, 'favor', 'f_alpha', 30)
    expect(escortBlock(g.k, g.state, 's_black')).toContain('不用人帶')
    expect(escortBlock(g.k, g.state, 's_street')).toContain('不是黑市')
    expect(escortBlock(g.k, g.state, 's_nothing')).toContain('沒有')
    const h = makeTrade()
    owe(h, 'mid')
    expect(escortBlock(h.k, h.state, 's_black')).toContain('沒有人欠你小人情')
  })
})

describe('M7-economy-gaps 七：黑市看得到什麼、浮動、收贓（1674、1675）', () => {
  const FIXED = ['i_pistol', 'i_rifle', 'i_rare', 'i_stim', 'i_med']
  const visible = (g: TG) => stockIds(g, 's_black').filter((id) => FIXED.includes(id)).filter((id) => {
    const it = T_ITEMS.find((x) => x.id === id)!
    return blackVisible(g.k, g.state, 's_black', { id, grade: it.grade, legal: it.legal, category: it.category })
  })
  const shelf = (g: TG) => tradeShopView(g.k, g.state, 's_black').shelf.map((r) => r.item).filter((id) => FIXED.includes(id)).sort()

  it('熟面孔：III 級以內與違禁的消耗品（違禁興奮劑 IV 級也看得到）；IV 級步槍與 V 級珍品看不到', () => {
    const g = makeTrade()
    setRep(g, 15)
    setM(g, 'favor', 'f_alpha', 50)
    expect(visible(g)).toEqual(['i_med', 'i_pistol', 'i_stim'])
    expect(shelf(g)).toEqual(['i_med', 'i_pistol', 'i_stim'])
    expect(tradeBuyBlock(g.k, g.state, 's_black', 'i_rifle')).toContain('信譽還看不到')
    expect(tradeBuyBlock(g.k, g.state, 's_black', 'i_rare')).toContain('信譽還看不到')
    expect(tradeBuyBlock(g.k, g.state, 's_black', 'i_pistol')).toBeNull()
  })

  it('有號（35）：多看一部分 IV 級（依存檔種子、店、第幾天固定，不動亂數游標）；V 級還是看不到；搶手（55）以上全部看得到', () => {
    const seen = new Set<boolean>()
    for (let seed = 1; seed <= 30; seed++) {
      const g = makeTrade({ seed })
      setRep(g, 35)
      setM(g, 'favor', 'f_alpha', 50)
      const cursor = g.state.rng.cursor
      const first = blackVisible(g.k, g.state, 's_black', { id: 'i_rifle', grade: 4, legal: 'free', category: 'weapon' })
      expect(blackVisible(g.k, g.state, 's_black', { id: 'i_rifle', grade: 4, legal: 'free', category: 'weapon' })).toBe(first)
      expect(g.state.rng.cursor).toBe(cursor)
      seen.add(first)
      expect(blackVisible(g.k, g.state, 's_black', { id: 'i_rare', grade: 5, legal: 'free', category: 'weapon' })).toBe(false)
    }
    expect(seen).toEqual(new Set([true, false]))
    const top = makeTrade()
    setRep(top, 55)
    setM(top, 'favor', 'f_alpha', 50)
    expect(visible(top)).toEqual(['i_med', 'i_pistol', 'i_rare', 'i_rifle', 'i_stim'])
  })

  it('named_share 0 時有號一件 IV 級都看不到、1 時全看得到', () => {
    for (const [share, want] of [[0, false], [1, true]] as const) {
      const g = makeTrade({ pack: T_PACK((c) => { c.trade_rule = [{ id: 'default', black: { named_share: share } }] }) })
      setRep(g, 35)
      setM(g, 'favor', 'f_alpha', 50)
      expect(blackVisible(g.k, g.state, 's_black', { id: 'i_rifle', grade: 4, legal: 'free', category: 'weapon' })).toBe(want)
    }
  })

  it('每天浮動：倍率在 1 ± 0.3 之內、同一天同一個東西固定、換一天或換東西不一樣；報價多一步 black_swing；一般的店沒有', () => {
    const g = makeTrade()
    setRep(g, 55)
    setM(g, 'favor', 'f_alpha', 50)
    const entry = g.k.content.get('shop', 's_black') as never
    const mults = new Set<number>()
    for (let d = 1; d <= 20; d++) {
      g.state.time = { ...g.state.time, day: d }
      const m = swingMult(g.k, g.state, entry, 'i_pistol')
      expect(m).toBeGreaterThanOrEqual(0.7)
      expect(m).toBeLessThanOrEqual(1.3)
      expect(swingMult(g.k, g.state, entry, 'i_pistol')).toBe(m)
      mults.add(m)
    }
    expect(mults.size).toBeGreaterThan(5)
    g.state.time = { ...g.state.time, day: 3 }
    const q = quote(g.k, g.state, 's_black', 'i_pistol', 'buy', { pay: 'cash' })
    const swing = swingMult(g.k, g.state, entry, 'i_pistol')
    expect(q.steps.find((s) => s.id === 'black_swing')).toMatchObject({ mult: swing })
    expect(q.steps.find((s2) => s2.id === 'black_swing')!.value).toBe(Math.round(100 * swing))
    expect(q.price).toBe(q.steps.at(-1)!.value)
    expect(quote(g.k, g.state, 's_street', 'i_pistol', 'buy').steps.some((s) => s.id === 'black_swing')).toBe(false)
    const flat = makeTrade({ pack: T_PACK((c) => { c.trade_rule = [{ id: 'default', black: { fluctuate: 0 } }] }) })
    expect(quote(flat.k, flat.state, 's_black', 'i_pistol', 'buy').steps.some((s) => s.id === 'black_swing')).toBe(false)
  })

  it('收贓：違禁品、有授權鎖的、別人登記過的、剛拆下來的都收，價錢是目錄價 × 0.3（再乘浮動）、不看一般的 buys、不算收購遞減；普通的東西照一般收購比例', () => {
    const g = makeTrade()
    setRep(g, 55)
    setM(g, 'favor', 'f_alpha', 50)
    const entry = g.k.content.get('shop', 's_black') as never
    g.state.inventory.push({ id: 'i_hot', qty: 1 }, { id: 'i_pistol', qty: 1 }, { id: 'i_pistol', qty: 1, data: { uid: 'u_lock', locked: true } }, { id: 'i_pistol', qty: 1, data: { uid: 'u_reg', registered_to: 'npc_x' } }, { id: 'i_pistol', qty: 1, data: { uid: 'u_cut', fresh_cut: true } })
    expect(isFenced(g.k, g.state, entry, 'i_hot')).toBe(true)
    expect(isFenced(g.k, g.state, entry, 'i_pistol')).toBe(false)
    for (const uid of ['u_lock', 'u_reg', 'u_cut']) expect(isFenced(g.k, g.state, entry, 'i_pistol', uid)).toBe(true)
    const swing = swingMult(g.k, g.state, entry, 'i_hot')
    const qh = quote(g.k, g.state, 's_black', 'i_hot', 'sell')
    expect(qh.steps.map((s) => s.id)).toEqual(['catalog', 'fence', 'black_swing'].filter((id) => id !== 'black_swing' || swing !== 1))
    expect(qh.price).toBe(Math.round(Math.round(400 * 0.3) * swing))
    const plain = quote(g.k, g.state, 's_black', 'i_pistol', 'sell')
    expect(plain.steps.some((s) => s.id === 'fence')).toBe(false)
    expect(plain.steps.some((s) => s.id === 'ratio')).toBe(true)
    // 一般的店不收贓：那一類東西照 buys 與一般比例
    expect(isFenced(g.k, g.state, g.k.content.get('shop', 's_street') as never, 'i_hot')).toBe(false)
  })

  it('真的賣贓物：付現金晶片收進來、東西離開背包、收購遞減的計數沒有動（同一類普通東西接著賣還是第一件的價）', () => {
    const g = makeTrade()
    setRep(g, 55)
    setM(g, 'favor', 'f_alpha', 50)
    g.state.inventory.push({ id: 'i_hot', qty: 2 }, { id: 'i_pistol', qty: 1 })
    const before = quote(g.k, g.state, 's_black', 'i_pistol', 'sell').price
    const cash = g.state.money.cash
    const plan = planCheckout(g.k, g.state, 's_black', { sell: [{ item: 'i_hot', qty: 2 }], pay: 'cash' })
    expect(plan.problems).toEqual([])
    g.commit(checkout(g.k, g.state, 's_black', { sell: [{ item: 'i_hot', qty: 2 }], pay: 'cash' }))
    expect(g.state.money.cash).toBeGreaterThan(cash)
    expect(g.state.inventory.some((s) => s.id === 'i_hot')).toBe(false)
    expect(quote(g.k, g.state, 's_black', 'i_pistol', 'sell').price).toBe(before)
  })

  it('不是黑市的店不收違禁品以外不在 buys 裡的東西（沒有被收贓破例）；月台市不收東西作價', () => {
    const g = makeTrade()
    g.state.inventory.push({ id: 'i_hot', qty: 1 })
    expect(sellBlock(g.k, g.state, 's_plat', 'i_hot')).toContain('月台市不收東西')
  })
})

describe('M7-economy-gaps 七：洗錢（1676、1677）', () => {
  const launderAt = (_g: TG, site: string, to: 'cred' | 'cash', amount: number) => ({ site, to, amount })

  it('街頭店（四十二番街）：站在那間店的設施上才洗得了；現金晶片 1,000 換成帳戶 850（抽成 15%）、報告 trade.launder、兩種錢分開記', () => {
    const g = makeTrade()
    const o = launderAt(g, 'street42', 'cred', 1000)
    expect(launderBlock(g.k, g.state, o)).toContain('你不在四十二番街的店')
    standAt(g, 'b_market', 'F2')
    expect(launderBlock(g.k, g.state, o)).toBeNull()
    const [cash0, cred0] = [g.state.money.cash, g.state.money.cred]
    const d = launderDraft(g.k, g.state, o)
    expect(d.action).toBe('trade.launder')
    expect(d.kind).toBe('deal')
    g.commit(d)
    expect(cash0 - g.state.money.cash).toBe(1000)
    expect(g.state.money.cred - cred0).toBe(850)
    expect(launderedThisWeek(g.k, g.state, 'street42')).toBe(1000)
    // 反方向：帳戶換成現金晶片
    g.commit(launderDraft(g.k, g.state, launderAt(g, 'street42', 'cash', 200)))
    expect(launderedThisWeek(g.k, g.state, 'street42')).toBe(1200)
  })

  it('每週上限：5,000 洗滿之後再洗被擋、寫出還剩多少；換一週歸零', () => {
    const g = makeTrade()
    standAt(g, 'b_market', 'F2')
    g.commit(launderDraft(g.k, g.state, launderAt(g, 'street42', 'cred', 4000)))
    expect(launderBlock(g.k, g.state, launderAt(g, 'street42', 'cred', 1001))).toContain('還能洗 1,000')
    g.commit(launderDraft(g.k, g.state, launderAt(g, 'street42', 'cred', 1000)))
    expect(launderBlock(g.k, g.state, launderAt(g, 'street42', 'cred', 1))).toContain('還能洗 0')
    expect(launderRows(g.k, g.state).find((r) => r.id === 'street42')).toMatchObject({ used: 5000, left: 0, cap: 5000 })
    g.state.time = { ...g.state.time, day: g.state.time.day + 7 }
    expect(launderedThisWeek(g.k, g.state, 'street42')).toBe(0)
    expect(launderBlock(g.k, g.state, launderAt(g, 'street42', 'cred', 1000))).toBeNull()
  })

  it('金額格式與錢不夠：0、小數、負的被擋；現金晶片不夠被擋；不認得的據點被擋', () => {
    const g = makeTrade()
    standAt(g, 'b_market', 'F2')
    for (const amount of [0, 1.5, -5, Number.NaN]) expect(launderBlock(g.k, g.state, launderAt(g, 'street42', 'cred', amount))).toContain('金額')
    g.state.money.cash = 100
    expect(launderBlock(g.k, g.state, launderAt(g, 'street42', 'cred', 500))).toContain('現金晶片不夠')
    expect(launderBlock(g.k, g.state, launderAt(g, 'nowhere', 'cred', 5))).toContain('沒有')
    expect(launderBlock(g.k, g.state, { site: 'street42', to: 'gold' as never, amount: 5 })).toContain('洗成什麼')
  })

  it('碼頭攤：只在 20:00～05:00（跨午夜）營業；同人夜市：只有週六（第 5 天）', () => {
    const night = makeTrade({ time: { day: 3, hour: 21, minute: 0 } })
    standAt(night, 'b_market', 'F3')
    expect(launderBlock(night.k, night.state, launderAt(night, 'pier_stall', 'cred', 100))).toBeNull()
    night.state.time = { ...night.state.time, hour: 3 }
    expect(launderBlock(night.k, night.state, launderAt(night, 'pier_stall', 'cred', 100))).toBeNull()
    night.state.time = { ...night.state.time, hour: 5 }
    expect(launderBlock(night.k, night.state, launderAt(night, 'pier_stall', 'cred', 100))).toContain('只在 20:00～5:00')
    night.state.time = { ...night.state.time, hour: 19 }
    expect(launderBlock(night.k, night.state, launderAt(night, 'pier_stall', 'cred', 100))).toContain('只在')
    const mon = makeTrade({ time: { day: 3, hour: 10, minute: 0 } })
    standAt(mon, 'b_yard', 'F3')
    expect(launderBlock(mon.k, mon.state, launderAt(mon, 'doujin_market', 'cred', 100))).toContain('今天沒開')
    const sat = makeTrade({ time: { day: 5, hour: 10, minute: 0 } })
    standAt(sat, 'b_yard', 'F3')
    expect(launderBlock(sat.k, sat.state, launderAt(sat, 'doujin_market', 'cred', 100))).toBeNull()
    expect(launderBlock(sat.k, sat.state, launderAt(sat, 'doujin_market', 'cred', 2001))).toContain('還能洗 2,000')
  })

  it('賭船：胭脂好感 30 以上才洗；抽成 10%、上限 20,000', () => {
    const g = makeTrade()
    standAt(g, 'b_yard', 'F2')
    setM(g, 'favor', 'rouge', 29)
    expect(launderBlock(g.k, g.state, launderAt(g, 'fortune_ship', 'cred', 1000))).toContain('好感只有 29')
    setM(g, 'favor', 'rouge', 30)
    expect(launderBlock(g.k, g.state, launderAt(g, 'fortune_ship', 'cred', 20000))).toBeNull()
    const cred0 = g.state.money.cred
    g.commit(launderDraft(g.k, g.state, launderAt(g, 'fortune_ship', 'cred', 10000)))
    expect(g.state.money.cred - cred0).toBe(9000)
  })

  it('自己的店面：站在自己的店裡（條件 at_own_shop）就洗得了、抽成 10%、上限 10,000；不在店裡被擋', () => {
    const g = makeTrade()
    expect(launderBlock(g.k, g.state, launderAt(g, 'own_shop', 'cred', 1000))).toContain('自己的店面裡')
    g.state.flags.at_bar = true
    expect(launderBlock(g.k, g.state, launderAt(g, 'own_shop', 'cred', 1000))).toBeNull()
    const cred0 = g.state.money.cred
    g.commit(launderDraft(g.k, g.state, launderAt(g, 'own_shop', 'cred', 1000)))
    expect(g.state.money.cred - cred0).toBe(900)
    expect(launderBlock(g.k, g.state, launderAt(g, 'own_shop', 'cred', 9001))).toContain('還能洗 9,000')
  })

  it('沒有人註冊 at_own_shop 時自己的店面據點洗不了、也不炸；launderRows 列出每個據點與現在的原因', () => {
    const { game } = makeGame({ features: [meterFeature(...T_METERS), characterFeature, worldFeature, tradeFeature], content: [METER_CONTENT, T_PACK()], seed: 7, patch: { money: { cred: 1000, cash: 1000 } } })
    expect(launderBlock(game.k, game.state, { site: 'own_shop', to: 'cred', amount: 10 })).toContain('自己的店面')
    const rows = launderRows(game.k, game.state)
    expect(rows.map((r) => r.id).sort()).toEqual(['avenue_bank', 'doujin_market', 'fortune_ship', 'own_shop', 'pier_stall', 'street42'])
    expect(rows.every((r) => r.block !== null)).toBe(true)
  })

  it('0ip-B：兌換窗口（exchange: true）的原因句寫「換」、不寫「洗」；洗錢據點照舊寫「洗」', () => {
    const { game } = makeGame({ features: [meterFeature(...T_METERS), characterFeature, worldFeature, tradeFeature], content: [METER_CONTENT, T_PACK()], seed: 7, patch: { money: { cred: 1000, cash: 1000 } } })
    const ex = launderBlock(game.k, game.state, { site: 'avenue_bank', to: 'cred', amount: 10 }) ?? ''
    expect(ex).not.toMatch(/洗/)
    const wash = launderBlock(game.k, game.state, { site: 'pier_stall', to: 'cred', amount: 10 }) ?? ''
    expect(wash).toMatch(/洗|你不在/)
  })

  it('0gf：launderRows 列出營業時間與是不是自己的店面；沒有這個世界的目前沒有的字樣（畫面據此不列去不了的據點）', () => {
    const { game } = makeGame({ features: [meterFeature(...T_METERS), characterFeature, worldFeature, tradeFeature], content: [METER_CONTENT, T_PACK()], seed: 7, patch: { money: { cred: 1000, cash: 1000 } } })
    const rows = launderRows(game.k, game.state)
    expect(rows.find((r) => r.id === 'own_shop')!.ownShop).toBe(true)
    expect(rows.filter((r) => r.id !== 'own_shop').every((r) => !r.ownShop)).toBe(true)
    expect(rows.find((r) => r.id === 'pier_stall')!.hours).toEqual([20, 5])
    expect(rows.every((r) => !(r.block ?? '').includes('這個世界目前沒有'))).toBe(true)
  })
})

describe('M7-economy-gaps 七：長期折扣（1678）', () => {
  /** 把游標撥到讓這次談得到想要的結果。 */
  const rolled = (g: TG, want: 'success' | 'critical' | 'fail' | 'fumble') => {
    for (let c = 0; c < 400; c++) {
      g.state.rng.cursor = c
      const d = negotiateLong(g.k, g.state, 's_street')
      if (d.outcome.result === want) { g.state.rng.cursor = c; return }
    }
    throw new Error(`找不到 ${want} 的骰面`)
  }
  const ready = () => {
    const g = makeTrade()
    setM(g, 'affinity', 'npc_ann', 40)
    return g
  }

  it('店主親密度不到 40 談不起（39 不行、40 行）、沒有店主的店談不起、今天談過一次明天再來', () => {
    const g = makeTrade()
    setM(g, 'affinity', 'npc_ann', 39)
    expect(longBlock(g.k, g.state, 's_street')).toContain('親密度只有 39')
    setM(g, 'affinity', 'npc_ann', 40)
    expect(longBlock(g.k, g.state, 's_street')).toBeNull()
    expect(longBlock(g.k, g.state, 's_pier')).toContain('沒有店主')
    expect(reasonOf(() => negotiateLong(g.k, g.state, 's_pier'))).toContain('沒有店主')
    g.commit(negotiateLong(g.k, g.state, 's_street'))
    expect(longBlock(g.k, g.state, 's_street')).toContain('今天已經')
    g.state.time = { ...g.state.time, day: 4 }
    expect(longBlock(g.k, g.state, 's_street')).toBeNull()
  })

  it('成功折 5%、大成功折 10%（記在店上、永久、報價與畫面都看得到）；失敗沒有；擲一次、亂數前進 1、花 30 分鐘', () => {
    for (const [want, pct] of [['success', 0.05], ['critical', 0.1], ['fail', 0]] as const) {
      const g = ready()
      const before = quote(g.k, g.state, 's_street', 'i_pistol', 'buy').discount.total
      rolled(g, want)
      const t0 = toMinutes(g.state.time)
      const cursor = g.state.rng.cursor
      const d = negotiateLong(g.k, g.state, 's_street')
      expect(d.action).toBe('trade.long')
      g.commit(d)
      expect(g.state.rng.cursor).toBe(cursor + 1)
      expect(toMinutes(g.state.time) - t0).toBe(30)
      expect(quote(g.k, g.state, 's_street', 'i_pistol', 'buy').discount.long ?? 0).toBe(pct)
      expect(quote(g.k, g.state, 's_street', 'i_pistol', 'buy').price).toBe(Math.round(100 * (1 - before - pct)))
      expect(tradeShopView(g.k, g.state, 's_street').long.pct).toBe(pct)
      g.state.time = { ...g.state.time, day: g.state.time.day + 30 }
      expect(quote(g.k, g.state, 's_street', 'i_pistol', 'buy').discount.long ?? 0).toBe(pct)
    }
  })

  it('大失敗：店主的親密度 −3；已經有更大的折扣不會被小的蓋掉（取比較大的）', () => {
    const g = ready()
    rolled(g, 'fumble')
    g.commit(negotiateLong(g.k, g.state, 's_street'))
    expect(meterOf(g.k, g.state, 'affinity', 'npc_ann')).toBe(37)
    const h = ready()
    rolled(h, 'critical')
    h.commit(negotiateLong(h.k, h.state, 's_street'))
    h.state.time = { ...h.state.time, day: h.state.time.day + 1 }
    rolled(h, 'success')
    const d = negotiateLong(h.k, h.state, 's_street')
    expect(d.outcome.summary).toContain('更大的長期折扣')
    h.commit(d)
    expect(tradeShopView(h.k, h.state, 's_street').long.pct).toBe(0.1)
  })

  it('長期折扣和好感、親密度的折扣合計仍夾在上限 30%', () => {
    const g = ready()
    rolled(g, 'critical')
    g.commit(negotiateLong(g.k, g.state, 's_street'))
    setM(g, 'affinity', 'npc_ann', 100)
    setM(g, 'favor', 'f_alpha', 100)
    const d = quote(g.k, g.state, 's_street', 'i_pistol', 'buy').discount
    expect(d.total).toBeLessThanOrEqual(0.3 + 1e-9)
    expect(d.long).toBe(0.1)
  })
})

describe('M7-economy-gaps 七：月台市集——人情加現金晶片（1679）', () => {
  const plat = () => {
    const g = makeTrade()
    return g
  }

  it('帳戶不收（原因寫出來）；現金晶片價 × 1.5（報價多一步 platform）；shelf 的 price 是付人情時的面額價、price_cash 是現金價', () => {
    const g = plat()
    expect(payBlock(g.k, g.state, 's_plat', 'cred')).toContain('月台市不收帳戶')
    expect(payBlock(g.k, g.state, 's_plat', 'cash')).toBeNull()
    expect(quote(g.k, g.state, 's_plat', 'i_pistol', 'buy', { pay: 'cash' }).price).toBe(150)
    expect(quote(g.k, g.state, 's_plat', 'i_pistol', 'buy', { pay: 'cash' }).steps.find((s) => s.id === 'platform')).toMatchObject({ mult: 1.5 })
    expect(quote(g.k, g.state, 's_plat', 'i_pistol', 'buy').price).toBe(100)
    expect(quote(g.k, g.state, 's_plat', 'i_pistol', 'buy', { pay: 'favor' }).steps.some((s) => s.id === 'platform')).toBe(false)
    const row = tradeShopView(g.k, g.state, 's_plat').shelf.find((r) => r.item === 'i_pistol')!
    expect(row).toMatchObject({ price: 100, price_cash: 150 })
    // 一般的店沒有 price_cash，也不加價
    expect(tradeShopView(g.k, g.state, 's_street').shelf[0]!.price_cash).toBeUndefined()
    expect(quote(g.k, g.state, 's_street', 'i_pistol', 'buy', { pay: 'cash' }).price).toBe(100)
  })

  it('用現金晶片買：付 150；用帳戶買被擋', () => {
    const g = plat()
    const cash0 = g.state.money.cash
    g.commit(checkout(g.k, g.state, 's_plat', { buy: [{ item: 'i_pistol', qty: 1 }], pay: 'cash' }))
    expect(cash0 - g.state.money.cash).toBe(150)
    expect(g.state.inventory.some((s) => s.id === 'i_pistol')).toBe(true)
    expect(planCheckout(g.k, g.state, 's_plat', { buy: [{ item: 'i_pistol', qty: 1 }], pay: 'cred' }).problems.join()).toContain('月台市不收帳戶')
  })

  it('用人情買：小人情 300、中人情 1,500 的面額、不找零；數量不夠、面額不夠、格式不對都被擋；成功用掉那幾個人情', () => {
    const g = plat()
    owe(g, 'small')
    const cart = (favors: Rec) => ({ buy: [{ item: 'i_pistol', qty: 1 }], pay: 'favor' as const, favors })
    expect(planCheckout(g.k, g.state, 's_plat', cart({ small: 1 })).problems).toEqual([])
    expect(planCheckout(g.k, g.state, 's_plat', cart({ small: 1 })).favor).toEqual({ small: 1, mid: 0, value: 300 })
    expect(planCheckout(g.k, g.state, 's_plat', cart({ small: 2 })).problems.join()).toContain('小人情只有 1 個')
    expect(planCheckout(g.k, g.state, 's_plat', cart({ mid: 1 })).problems.join()).toContain('中人情只有 0 個')
    expect(planCheckout(g.k, g.state, 's_plat', cart({ small: -1 })).problems.join()).toContain('favors')
    expect(planCheckout(g.k, g.state, 's_plat', cart({})).problems.join()).toContain('面額不夠')
    const dear = { buy: [{ item: 'i_smg', qty: 1 }], pay: 'favor' as const, favors: { small: 1 } }
    expect(planCheckout(g.k, g.state, 's_plat', dear).problems.join()).toContain('面額不夠')
    const cash0 = g.state.money.cash
    const cred0 = g.state.money.cred
    g.commit(checkout(g.k, g.state, 's_plat', cart({ small: 1 })))
    expect(stat(g, 'favor_small')).toBe(0)
    expect(g.state.money.cash).toBe(cash0)
    expect(g.state.money.cred).toBe(cred0)
    expect(g.state.inventory.some((s) => s.id === 'i_pistol')).toBe(true)
  })

  it('不收人情的店：一般的店付人情被擋；付人情的這一車不能同時賣東西', () => {
    const g = plat()
    owe(g, 'small')
    expect(favorPayBlock(g.k, 's_street')).toContain('只有月台市集收')
    expect(planCheckout(g.k, g.state, 's_street', { buy: [{ item: 'i_pistol', qty: 1 }], pay: 'favor', favors: { small: 1 } }).problems.join()).toContain('不收人情')
    g.state.inventory.push({ id: 'i_med', qty: 1 })
    expect(planCheckout(g.k, g.state, 's_plat', { buy: [{ item: 'i_pistol', qty: 1 }], sell: [{ item: 'i_med', qty: 1 }], pay: 'favor', favors: { small: 1 } }).problems.join()).toContain('不能賣東西')
  })

  it('shopView.platform：面額、現在欠你的各有幾個；不是月台市是 null', () => {
    const g = plat()
    owe(g, 'small')
    owe(g, 'mid', 'npc_ann')
    expect(tradeShopView(g.k, g.state, 's_plat').platform).toMatchObject({ cash_mult: 1.5, favor_small: 300, favor_mid: 1500, have_small: 1, have_mid: 1, block: null })
    expect(tradeShopView(g.k, g.state, 's_street').platform).toBeNull()
    expect(tradeShopView(g.k, g.state, 's_black').black).not.toBeNull()
    expect(tradeShopView(g.k, g.state, 's_street').black).toBeNull()
  })
})
