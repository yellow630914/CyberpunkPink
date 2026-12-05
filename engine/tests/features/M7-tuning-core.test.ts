// 驗收測試：dev/work/M7-tuning-core.md（cpp-architect；不變式 2637～2642；dev/adr/0061）。M7-tuning-engine 與 M7-skill-mech-a 交接後的引擎收尾：
// TE-1 戰鬥的豁免算齊被動的 { check }、MA6 兩種抵抗的名字、MA9 制伏放掉「失去回合」、MA13 換裝道具寫實例的風格、MA17 暫時的遮蔽只留核心一種。
// 下游 B（netcombat 的群眾回答 audience）與 C、MA15（tease、afterglow_none 搬回核心）的驗收在 tests/features/M7-tuning-engine-crowd.test.ts、
// tests/features/M7-tuning-engine-battle.test.ts（原本在 tests/pending）。內容一律用測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, ContentPack, Feature, Game, Kernel, ReportDraft } from '../../src'
import {
  ActionBlocked, BattleRun, NET_TAG, RESIST_CONTROL, RESIST_LURE, RESIST_TAGS, STYLE_PICK_MAX, advance, beginTurn, chosenStyleProblems, clone, coverAt, coverLevel, createKernel,
  effectCtx, readyFeatures, setupBattle, styleData, stylePickProblems,
} from '../../src'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { SUBDUE_WAIVES } from '../../src/features/combat/tactics'
import { deckFeature } from '../../src/features/deck'
import { lendDraft } from '../../src/features/deck/lend'
import { gearFeature } from '../../src/features/gear'
import { lewdFeature } from '../../src/features/lewd'
import { mechFeature } from '../../src/features/mech'
import { checkout, planCheckout, shopView, tradeFeature } from '../../src/features/trade'
import { tuningFeature } from '../../src/features/tuning'
import { worldFeature } from '../../src/features/world'
import { TEST_NET_COMBAT, enemyUnit, laceUnit, makeActor, makeGame } from '../../src/testkit'
import type { Arena } from '../helpers/battle'
import { TEST_STATUSES, arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>
const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0)

// =================================================================================================================================
// TE-1：戰鬥的豁免算齊被動效果的 { check }
// =================================================================================================================================

const TUNINGS: Rec[] = [
  // 聚光（tools/import 的 tn_spotlight 的寫法）：被注視 +2、觀眾越多越高；沒人看定力 −2
  { id: 'tn_spot', name: '聚光', desc: '被看著就發光。', effects: [{ check: { tags: ['watched'] }, amount: 2 }, { check: { tags: ['audience:1'] }, amount: 1 }, { check: { tags: ['audience:2'] }, amount: 1 }], cons: [{ check: { skills: ['composure'] }, amount: -2, if: [{ kind: 'not', of: { kind: 'watched' } }] }] },
  // 共鳴（tn_resonance 的寫法）：帶潛 +2、開著機甲時操縱與同步 +2
  { id: 'tn_echo', name: '共鳴', desc: '和一個人連在一起。', target: 'ally', effects: [{ check: { tags: ['carry'] }, amount: 2 }, { check: { skills: ['piloting', 'sync'] }, amount: 2, if: [{ kind: 'mech_active' }] }] },
  // 只對一個人：對他的檢定 +4
  { id: 'tn_dog', name: '忠犬', desc: '眼裡只有一個人。', target: 'person', effects: [{ check: { vs: '$target' }, amount: 4 }] },
  // per 照感載：每 10 點定力 +1
  { id: 'tn_heat', name: '餘熱', desc: '越燙越穩。', effects: [{ check: { skills: ['composure'] }, per: { track: 'load', every: 10, amount: 1 } }] },
  // 看檢定用的屬性
  { id: 'tn_grit', name: '咬牙', desc: '體格撐著。', effects: [{ check: { attrs: ['body'] }, amount: 1 }] },
  // 抵抗標籤
  { id: 'tn_cold', name: '冷淡', desc: '不吃這套。', effects: [{ check: { tags: ['resist_lure'] }, amount: 3 }, { check: { tags: ['resist_control'] }, amount: 1 }] },
]
const TPACK: ContentPack = { id: 'tuning_core_t', content: { battle_status: structuredClone(TEST_STATUSES), tuning: structuredClone(TUNINGS) } as unknown as ContentPack['content'] }

const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 40 }
const buddy = () => makeActor({ id: 'npc_buddy', name: '小白', role: 'companion', age: 26, gender: 'female', ext: { bridge: { ...BRIDGE } } } as never)

/** 有人在看：假的功能照 AUD.tier 回答主角（undefined 是不答）。 */
const AUD: { tier: number | undefined } = { tier: undefined }
const audience: Feature = { id: 't_core_aud', install(k) { k.hooks.on('audience', 't_core_aud', ({ actor }) => (actor === 'pc' && AUD.tier !== undefined ? { tier: AUD.tier, by: 'aud' } : undefined)) } }

const tg = () => makeGame({
  features: [characterFeature, worldFeature, lewdFeature, deckFeature, tuningFeature, combatFeature, mechFeature, audience], content: [TPACK], seed: 7,
  pc: { hp: 40, skills: { composure: 1, perform: 2, piloting: 1, sync: 1, brawl: 1 }, ext: { bridge: { ...BRIDGE } } },
  actors: [buddy()],
  patch: { time: { day: 3, hour: 10, minute: 0 } },
} as never).game
type G = ReturnType<typeof tg>

const draft = (changes: ReportDraft['changes']): ReportDraft => ({ kind: 'action', action: 'test.effect', location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const fx = (g: Game, effects: Rec[]): void => {
  const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor: 'pc' })
  expect(g.k.effects.validate(effects as never, ctx)).toEqual([])
  const res = g.k.effects.resolve(effects as never, ctx)
  expect(res.errors).toEqual([])
  g.commit(draft(res.changes))
}

const fight = (g: G, mode: 'meat' | 'net' = 'meat') => {
  const setup = { mode, grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }, { from: 'actor', id: 'npc_buddy' }], foes: [{ from: 'unit', unit: (mode === 'net' ? laceUnit() : enemyUnit('minion', 1)) as never }] } as BattleSetup
  const battle = clone(setupBattle(g.k, g.state, setup).battle)
  const run = new BattleRun(g.k, g.state, battle, Array(64).fill(10))
  const byActor = (id: string) => Object.values(run.battle.units).find((u) => u.actor === id)!
  return { run, pc: byActor('pc'), bud: byActor('npc_buddy'), foe: run.battle.units.f1 as BattleUnit }
}
type W = ReturnType<typeof fight>
/** 擲一次豁免，回傳某一個名字的那幾項。 */
const saveParts = (w: W, u: BattleUnit, attr: string, skill: string | undefined, label: string, other?: BattleUnit): number[] =>
  w.run.save(u, attr as never, skill as never, 10, '測試豁免', [], [], other).roll.parts.filter((p) => p.label === label).map((p) => p.value)

describe('不變式 2637：戰鬥的豁免算被動效果的 { check }——情境標籤、基本功、屬性、對象都看得到；per 用單位這一場的軌道值（TE-1）', () => {
  it('聚光：被注視時豁免 +2、觀眾越多越高（最多 +4）；沒人看時定力的豁免 −2、表演的豁免不加', () => {
    const g = tg()
    fx(g, [{ kind: 'tuning', id: 'tn_spot' }])
    const w = fight(g)
    AUD.tier = undefined
    expect(saveParts(w, w.pc, 'charm', 'perform', '聚光')).toEqual([])
    expect(saveParts(w, w.pc, 'resolve', 'composure', '聚光')).toEqual([-2])
    AUD.tier = 0
    expect(sum(saveParts(w, w.pc, 'charm', 'perform', '聚光'))).toBe(2)
    expect(saveParts(w, w.pc, 'resolve', 'composure', '聚光')).toEqual([2])
    AUD.tier = 2
    expect(sum(saveParts(w, w.pc, 'charm', 'perform', '聚光'))).toBe(4)
    // 沒裝的人不加
    expect(saveParts(w, w.bud, 'charm', 'perform', '聚光')).toEqual([])
    AUD.tier = undefined
  })

  it('共鳴的機甲：開著機甲（條件 mech_active，state.battle 裡他的單位掛著 mech 的機體）時操縱與同步的豁免 +2；別的基本功、沒開機甲不加', () => {
    const g = tg()
    fx(g, [{ kind: 'tuning', id: 'tn_echo', target: 'npc_buddy' }])
    const w = fight(g)
    g.state.battle = w.run.battle
    expect(saveParts(w, w.pc, 'reflex', 'piloting', '共鳴')).toEqual([])
    w.pc.hull = { owner: 'mech', name: '機甲', hp: { now: 30, max: 30 }, armor: 0 } as never
    expect(saveParts(w, w.pc, 'reflex', 'piloting', '共鳴')).toEqual([2])
    expect(saveParts(w, w.pc, 'resolve', 'sync', '共鳴')).toEqual([2])
    expect(saveParts(w, w.pc, 'resolve', 'composure', '共鳴')).toEqual([])
    g.state.battle = null as never
  })

  it('共鳴的帶潛：借出成立、在內海的戰鬥裡（net 由戰場發），帶的人與被帶的人的豁免都 +2；現實的戰鬥不加', () => {
    const DECK_PACK = {
      id: 'tune_core_deck',
      content: {
        deck: [{ id: 'dk_ii', name: '二號甲板', desc: '甲板。', grade: 2, slots: 4, firewall: 12, legal: 'free', ram: { max: 3, regen: 1 } }],
        construct: [{ id: 'cs_g1', class: 'defense', name: '守一', grade: 1, legal: 'free', guard: 1 }],
      },
    } as unknown as ContentPack
    const g = makeGame({
      features: [characterFeature, lewdFeature, deckFeature, tuningFeature, mechFeature, TEST_NET_COMBAT], content: [TPACK, DECK_PACK], seed: 7, actors: [buddy()],
      pc: { hp: 40, ext: { bridge: { ...BRIDGE }, deck: { uid: 'D1', slots: ['cs_g1'] } } } as never, patch: { inventory: [{ id: 'dk_ii', qty: 1, data: { uid: 'D1' } }, { id: 'cs_g1', qty: 1 }] as never },
    } as never).game
    fx(g, [{ kind: 'tuning', id: 'tn_echo', target: 'npc_buddy' }])
    g.commit(lendDraft(g.k, g.state, 'pc', 'npc_buddy', ['cs_g1']))
    const net = fight(g as never, 'net')
    expect(net.run.checkTags(net.pc)).toEqual(expect.arrayContaining([NET_TAG, 'carry']))
    expect(saveParts(net, net.pc, 'resolve', 'composure', '共鳴')).toEqual([2])
    const meat = fight(g as never, 'meat')
    expect(saveParts(meat, meat.pc, 'resolve', 'composure', '共鳴')).toEqual([])
  })

  it('對象（check.vs）：對指定的那個人擲的豁免（run.save 的 other）+4；對別人、沒有對象不加', () => {
    const g = tg()
    fx(g, [{ kind: 'tuning', id: 'tn_dog', target: 'npc_buddy' }])
    const w = fight(g)
    expect(saveParts(w, w.pc, 'resolve', 'composure', '忠犬', w.bud)).toEqual([4])
    expect(saveParts(w, w.pc, 'resolve', 'composure', '忠犬', w.foe)).toEqual([])
    expect(saveParts(w, w.pc, 'resolve', 'composure', '忠犬')).toEqual([])
  })

  it('per：照單位這一場的感載（不是戰鬥外角色的軌道值）；屬性（check.attrs）照這次豁免用的屬性', () => {
    const g = tg()
    fx(g, [{ kind: 'tuning', id: 'tn_heat' }, { kind: 'tuning', id: 'tn_grit' }])
    const w = fight(g)
    w.pc.load!.now = 25
    expect(saveParts(w, w.pc, 'resolve', 'composure', '餘熱')).toEqual([2])
    w.pc.load!.now = 5
    expect(saveParts(w, w.pc, 'resolve', 'composure', '餘熱')).toEqual([])
    expect(saveParts(w, w.pc, 'body', 'brawl', '咬牙')).toEqual([1])
    expect(saveParts(w, w.pc, 'reflex', undefined, '咬牙')).toEqual([])
  })
})

// =================================================================================================================================
// MA6、MA15：兩種抵抗
// =================================================================================================================================

describe('不變式 2638：兩種抵抗的名字——抵抗標籤 resist_* 是被動 { check } 的標籤，抵抗修正（mod resist）加在對方的 DC 上（MA6、MA15）', () => {
  it('RESIST_TAGS：控制類快駭 → resist_control、勸降與誘惑攻擊 → resist_lure；常數與字串一致', () => {
    expect(RESIST_TAGS).toEqual({ 'hack:control': RESIST_CONTROL, persuade: RESIST_LURE, tease: RESIST_LURE })
    expect(RESIST_CONTROL).toBe('resist_control')
  })

  it('狀態的豁免帶對應的抵抗標籤：豁免的標籤是 tease（誘惑攻擊）時帶 resist_lure、控制類的狀態帶 resist_control，被動的加值算進豁免', () => {
    const g = tg()
    fx(g, [{ kind: 'tuning', id: 'tn_cold' }])
    const cold = (status: string, tags: string[]): number[] => {
      const w = fight(g)
      w.run.applyStatus(w.pc, status, { by: w.foe, save: { attr: 'resolve', skill: 'composure', dc: 10, tags } })
      return w.run.beats.filter((b) => b.roll).flatMap((b) => b.roll!.parts.filter((p) => p.label === '冷淡').map((p) => p.value))
    }
    expect(cold('suppressed', ['tease'])).toEqual([3])
    expect(cold('suppressed', [])).toEqual([])
    expect(cold('frozen', [])).toEqual([1])
  })
})

// =================================================================================================================================
// MA9：制伏放掉「失去回合」
// =================================================================================================================================

const SKILLS = [{ id: 'brawl', name: '格鬥', attr: 'body', desc: '格鬥。' }, { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' }, { id: 'composure', name: '定力', attr: 'resolve', desc: '定力。' }]
const TIE = { id: 'it_core_tie', name: '束帶', desc: '束帶。', category: 'consumable', grade: 1, size: 1, legal: 'free', tags: ['restraint'] }
const SRC = { kind: 'ability' as const, id: 'sk_x', name: '測試' }
const quiet = { ap: { now: 0, max: 0, regen: 0 } }
const field = (o: { tie?: boolean; cover?: { ally: number[]; foe: number[] } } = {}): Arena =>
  arena(duel([
    one({ weapon: 'pistol', ...quiet, initBonus: 400, ...(o.tie === false ? {} : { quick: [{ item: 'it_core_tie', qty: 2 }] }) } as never, 1),
    one({ weapon: 'pistol', ...quiet, initBonus: 300 } as never, 2),
  ], [foe('minion', { hp: { now: 100, max: 100 }, initBonus: 100, ...quiet } as never)], o.cover), [combatFeature], (k: Kernel) => {
    k.content.loadPack({ id: 'core_t', content: { skill: SKILLS, battle_status: TEST_STATUSES, item: [TIE] } } as unknown as ContentPack)
    readyFeatures(k)
  })
const blockedWith = (run: BattleRun, why: string): boolean => run.beats.some((b) => Array.isArray(b.data?.blocked) && (b.data!.blocked as string[]).includes(why))

describe('不變式 2639：效果 subdue 的 waive——lose_turn 放掉「對方過載、失去回合」那一條；束帶、近身照舊（MA9）', () => {
  it('沒過載的對手：不寫 waive 擋下；waive: [lose_turn] 擲制伏、過了就退出；沒有束帶照樣擋', () => {
    const a = field()
    const run = a.run([18, ...Array(40).fill(10)])
    expect(run.effects([{ op: 'subdue' }], { user: a.ally(1), target: { unit: 'f1' }, source: SRC }).ok).toBe(false)
    expect(blockedWith(run, '對方沒有在過載、失去回合。')).toBe(true)
    expect(a.foe(1).out).toBeFalsy()
    const l = run.effects([{ op: 'subdue', bonus: 4, waive: ['lose_turn'] }], { user: a.ally(1), target: { unit: 'f1' }, source: SRC })
    expect(l.ok).toBe(true)
    expect(a.foe(1).out).toBe('subdued')
    const b = field({ tie: false })
    const rb = b.run([18, ...Array(40).fill(10)])
    rb.effects([{ op: 'subdue', waive: ['lose_turn'] }], { user: b.ally(1), target: { unit: 'f1' }, source: SRC })
    expect(blockedWith(rb, '快取格裡沒有束帶或鎖橋器。')).toBe(true)
    expect(blockedWith(rb, '對方沒有在過載、失去回合。')).toBe(false)
    expect(b.foe(1).out).toBeFalsy()
  })

  it('格式：waive 是 SUBDUE_WAIVES 裡的、不重複、至少一個', () => {
    const k = createKernel([combatFeature])
    const p = (e: Rec) => k.battle.effectProblems([{ op: 'subdue', ...e }]).join('\n')
    expect(SUBDUE_WAIVES).toEqual(['lose_turn'])
    expect(p({ waive: ['lose_turn'] })).toBe('')
    expect(p({ waive: [] })).toContain('waive')
    expect(p({ waive: 'lose_turn' })).toContain('waive')
    expect(p({ waive: ['near'] })).toContain('near')
    expect(p({ waive: ['lose_turn', 'lose_turn'] })).toContain('waive')
  })
})

// =================================================================================================================================
// MA17：暫時的遮蔽升降只留核心一種
// =================================================================================================================================

describe('不變式 2640：cover 的 until——暫時的升降照做的人的回合拿掉（own_turn_start／own_turn_end、自己回合裡給的這一次結束不算、退出時拿掉）；cover_temp 不在了（MA17）', () => {
  const temp = (until: string): Rec => ({ op: 'cover', who: 'self', levels: 1, until })
  const eff = (a: Arena, slot = 1): number => coverLevel(coverAt(a.battle, 'ally', slot))
  const start = (a: Arena, run: BattleRun, id: string): void => {
    a.battle.order = ['a1', 'a2', 'f1']
    a.battle.turn = a.battle.order.indexOf(id)
    beginTurn(run, a.battle.units[id]!)
  }

  it('own_turn_end、在自己的回合裡給：這個回合結束（advance）不算，下一個自己的回合結束才拿掉；那一格本身的級數不動', () => {
    const a = field()
    const run = a.run()
    start(a, run, 'a1')
    run.effects([temp('own_turn_end')], { user: a.ally(1), target: { unit: 'a1' }, source: SRC })
    expect(eff(a)).toBe(1)
    expect(coverAt(a.battle, 'ally', 1).level).toBe(0)
    advance(run)
    expect(eff(a)).toBe(1)
    advance(run)
    advance(run)
    expect(a.battle.order[a.battle.turn]).toBe('a1')
    expect(eff(a)).toBe(1)
    advance(run)
    expect(eff(a)).toBe(0)
  })

  it('own_turn_start、在別人的回合裡給：輪到他（beginTurn）時拿掉，那一格變回暴露的；別人的回合開始不算', () => {
    const a = field()
    const run = a.run()
    start(a, run, 'a2')
    run.effects([temp('own_turn_start')], { user: a.ally(1), target: { unit: 'a1' }, source: SRC })
    expect(eff(a)).toBe(1)
    expect(run.isExposed(a.ally(1))).toBe(false)
    advance(run)
    expect(a.battle.order[a.battle.turn]).toBe('f1')
    expect(eff(a)).toBe(1)
    advance(run)
    expect(a.battle.order[a.battle.turn]).toBe('a1')
    expect(eff(a)).toBe(0)
    expect(run.isExposed(a.ally(1))).toBe(true)
    expect(run.beats.some((b) => b.tag === 'field' && (b.data as Rec | undefined)?.kind === 'unshift')).toBe(true)
  })

  it('做的人退出戰鬥：他給的暫時升降當場拿掉；別人退出不影響', () => {
    const a = field()
    const run = a.run()
    run.effects([temp('own_turn_start')], { user: a.ally(1), target: { unit: 'a1' }, source: SRC })
    run.setOut(a.ally(2), 'down', a.foe(1))
    expect(eff(a)).toBe(1)
    run.setOut(a.ally(1), 'down', a.foe(1))
    expect(eff(a)).toBe(0)
  })

  it('照輪的（rounds）不受影響；rounds 與 until 只能寫一個；cover_temp 這個效果不在了', () => {
    const a = field()
    const run = a.run()
    run.effects([{ op: 'cover', who: 'self', levels: 1, rounds: 1 }], { user: a.ally(1), target: { unit: 'a1' }, source: SRC })
    expect(coverAt(a.battle, 'ally', 1).shift).toEqual({ levels: 1, until: 1 })
    const p = (e: Rec) => a.k.battle.effectProblems([e]).join('\n')
    expect(p({ op: 'cover', levels: 1, until: 'own_turn_start' })).toBe('')
    expect(p({ op: 'cover', levels: 1, rounds: 1, until: 'own_turn_end' })).toContain('rounds、until 只能寫一個')
    expect(p({ op: 'cover', levels: 1, until: 'round_end' })).toContain('until')
    expect(p({ op: 'cover_temp', levels: 1 })).toContain('cover_temp')
  })
})

// =================================================================================================================================
// MA13：拿到的時候選風格
// =================================================================================================================================

const toy = (id: string, more: Rec = {}): Rec => ({ id, name: id, desc: `${id}。`, category: 'toy', grade: 1, size: 0, legal: 'free', price: 100, ...more })
const STYLE_ITEMS: Rec[] = [
  toy('it_t_swap', { name: '一夜限定', style_pick: { count: 1, from: ['maid', 'idol', 'nurse'] } }),
  toy('it_t_wardrobe', { name: '快速換裝', price: 600, style_pick: { count: 3 } }),
  toy('it_t_plain', { name: '圍裙' }),
]
const MAP = {
  id: 'm_tstreet', kind: 'street', size: [6, 3],
  sheets: [{ id: 'street', name: '街', size: [6, 3], layout: ['#F...#', 'E.12.E', '######'], cells: [{ id: 'F1', at: [1, 0], mark: 'F', name: '攤位' }, { id: 'E1', at: [0, 1], mark: 'E', name: '西口' }, { id: 'E2', at: [5, 1], mark: 'E', name: '東口' }], spots: [{ id: '!1', at: [2, 1], cover: 'sparse' }, { id: '!2', at: [3, 1], cover: 'dense' }] }],
}
const SHOP_PACK = (): ContentPack => ({
  id: 'style_t',
  content: {
    special_map: [structuredClone(MAP)],
    facility_type: [{ id: 'fac_shop', name: '商店' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, price_mult: 1, blocks: ['b_market'] }],
    block: [{ id: 'b_market', district: 'd_hive', name: '市場', kind: 'block', map: 'm_tstreet', exits: {}, facilities: { F1: { type: 'fac_shop', name: '服裝店' } } }],
    item: structuredClone(STYLE_ITEMS),
    shop_type: [{ id: 't_dress', name: '服裝店', catalog: ['toy'], buys: ['toy'], grade_max: 3, cash: true, shop_mult: 1, temper: 0 }],
    shop: [{ id: 's_dress', type: 't_dress', name: '服裝店', district: 'd_hive', block: 'b_market', facility: 'F1' }],
  } as unknown as ContentPack['content'],
})
const shopGame = () => makeGame({ features: [worldFeature, gearFeature, tradeFeature], content: [SHOP_PACK()], seed: 3, patch: { money: { cred: 5000, cash: 0 } } } as never).game
const outfit = (g: Game, style?: string): boolean => g.k.conditions.test({ kind: 'has_outfit', ...(style ? { style } : {}) } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })

describe('不變式 2641：物品的 style_pick——拿到的時候選 count 個風格，寫進那一疊的 data.style（一個）或 data.styles（兩個以上）（MA13）', () => {
  it('格式：count 1～3、from 不重複而且夠選、不認得的欄位擋下；選的風格要剛好 count 個、不重複、在 from 裡', () => {
    expect(STYLE_PICK_MAX).toBe(3)
    expect(stylePickProblems({ count: 1 })).toEqual([])
    expect(stylePickProblems({ count: 0 }).join()).toContain('count')
    expect(stylePickProblems({ count: 4 }).join()).toContain('count')
    expect(stylePickProblems({ count: 2, from: ['maid'] }).join()).toContain('不夠選')
    expect(stylePickProblems({ count: 1, from: ['maid', 'maid'] }).join()).toContain('重複')
    expect(stylePickProblems({ count: 1, any: true }).join()).toContain('any')
    const pick = { count: 1, from: ['maid', 'idol'] }
    expect(chosenStyleProblems(pick, ['maid'], '換裝包')).toEqual([])
    expect(chosenStyleProblems(pick, ['ninkyo'], '換裝包').join()).toContain('ninkyo')
    expect(chosenStyleProblems(pick, ['maid', 'idol'], '換裝包').join()).toContain('要選 1 個')
    expect(chosenStyleProblems(undefined, ['maid'], '圍裙')).toEqual(['圍裙不用選風格。'])
    expect(styleData(['maid'])).toEqual({ style: 'maid' })
    expect(styleData(['maid', 'idol', 'nurse'])).toEqual({ styles: ['maid', 'idol', 'nurse'] })
  })

  it('內容載入時查 style_pick 的格式', () => {
    const g = shopGame()
    expect(g.k.content.validate('item', [toy('it_bad', { style_pick: { count: 9 } })]).join()).toContain('style_pick.count')
  })

  it('trade：架上的那一列帶 style_pick；買的時候沒選、選錯擋下；選好的寫進 data.style、has_outfit 讀得到；不用選的東西寫了 styles 擋下', () => {
    const g = shopGame()
    const view = shopView(g.k, g.state, 's_dress')
    expect(view.shelf.find((r) => r.item === 'it_t_swap')!.style_pick).toEqual({ count: 1, from: ['maid', 'idol', 'nurse'] })
    expect(view.shelf.find((r) => r.item === 'it_t_plain')!.style_pick).toBeUndefined()
    expect(planCheckout(g.k, g.state, 's_dress', { buy: [{ item: 'it_t_swap', qty: 1 }], pay: 'cred' }).problems).toEqual(['一夜限定要選 1 個風格。'])
    expect(planCheckout(g.k, g.state, 's_dress', { buy: [{ item: 'it_t_swap', qty: 1, styles: ['ninkyo'] }], pay: 'cred' }).problems.join()).toContain('ninkyo')
    expect(planCheckout(g.k, g.state, 's_dress', { buy: [{ item: 'it_t_plain', qty: 1, styles: ['maid'] }], pay: 'cred' }).problems).toEqual(['圍裙不用選風格。'])
    expect(planCheckout(g.k, g.state, 's_dress', { sell: [{ item: 'it_t_plain', qty: 1, styles: ['maid'] }], pay: 'cred' }).problems.join()).toContain('styles')
    expect(() => checkout(g.k, g.state, 's_dress', { buy: [{ item: 'it_t_swap', qty: 1 }], pay: 'cred' })).toThrow(ActionBlocked)
    expect(outfit(g, 'maid')).toBe(false)
    g.commit(checkout(g.k, g.state, 's_dress', { buy: [{ item: 'it_t_swap', qty: 1, styles: ['maid'] }], pay: 'cred' }))
    expect(g.state.inventory.find((s) => s.id === 'it_t_swap')).toEqual({ id: 'it_t_swap', qty: 1, data: { style: 'maid' } })
    expect(outfit(g, 'maid')).toBe(true)
    expect(outfit(g, 'idol')).toBe(false)
  })

  it('trade：快速換裝選三個寫進 data.styles，三個風格都算；選不同風格的是不同的列、不同的一疊', () => {
    const g = shopGame()
    g.commit(checkout(g.k, g.state, 's_dress', { buy: [{ item: 'it_t_wardrobe', qty: 1, styles: ['maid', 'idol', 'ronin'] }], pay: 'cred' }))
    expect(g.state.inventory.find((s) => s.id === 'it_t_wardrobe')!.data).toEqual({ styles: ['maid', 'idol', 'ronin'] })
    expect(['maid', 'idol', 'ronin'].map((s) => outfit(g, s))).toEqual([true, true, true])
    const plan = planCheckout(g.k, g.state, 's_dress', { buy: [{ item: 'it_t_swap', qty: 1, styles: ['maid'] }, { item: 'it_t_swap', qty: 1, styles: ['idol'] }], pay: 'cred' })
    expect(plan.buy.map((l) => l.styles)).toEqual([['maid'], ['idol']])
  })

  it('核心的效果 item 的 styles：拿到時寫進實例資料；沒寫照舊（沒有風格）；不用選的、失去的、選錯的擋下', () => {
    const g = shopGame()
    const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor: 'pc' })
    const problems = (e: Rec) => g.k.effects.validate([{ kind: 'item', ...e }] as never, ctx).join()
    expect(problems({ id: 'it_t_swap', qty: 1, styles: ['nurse'] })).toBe('')
    expect(problems({ id: 'it_t_swap', qty: 1 })).toBe('')
    expect(problems({ id: 'it_t_swap', qty: 1, styles: ['maid', 'idol'] })).toContain('styles')
    expect(problems({ id: 'it_t_plain', qty: 1, styles: ['maid'] })).toContain('不用選風格')
    expect(problems({ id: 'it_t_swap', qty: -1, styles: ['maid'] })).toContain('拿到')
    const res = g.k.effects.resolve([{ kind: 'item', id: 'it_t_swap', qty: 1, styles: ['nurse'] }] as never, ctx)
    expect(res.changes).toContainEqual({ op: 'item', id: 'it_t_swap', qty: 1, data: { style: 'nurse' } })
    g.commit(draft(res.changes))
    expect(outfit(g, 'nurse')).toBe(true)
  })
})
