// 驗收測試：0km-AP（0kn M 類的「算數」標籤、三件飾品的場後代價捨棄、藥與道具的近似、五個能力）。
// 不變式 3941–3948（dev/invariants.md）。
// 使用者 2026-12-18 的決定：帶標籤不難就做；3 件飾品的場後代價直接捨棄；藥與道具都照建議近似；能力都照建議近似。
//
// 一、場景的「算數」標籤（features/scene：grants）
//    狀態 scene.state.grants（grants_to: 'by' 給放的人）、效果 scene.effect.fx 的 grant、掛載 grants（S4，早就有）、戴著的飾品 scene_passive.grants，
//    四個來源都進同一個 Play.grantsOf；詞彙：beast（獸化）、skin（SKIN）、tag:<傾向標籤>、style:<風格>（style:@pick 換成背包裡那件道具的實例資料選的風格）。
//    條件 beast、tendency_tag（非 deep）、scene_skin、風格（wears）讀它；格式寫錯載入時擋下。
// 二、戰鬥：火花帶餘韻再 +1（spark_edge → spark_glow）、犰狳開場 5 點感載（armadillo_load）。資料：鏽水抵抗壓制、醫療包補充三分之一價不做、諦聽只留「失去回合的人」。
// 三、兩件飾品的場後代價已決定捨棄（心跳頸圈、換臉戒；翻譯耳夾後來被 0km-CV 刪掉）：資料裡沒有，留下的缺口寫「已決定捨棄」。
// 四、五個能力：偽裝（內海第一回合第一次攻擊命中 +2）、好演員（表演相關 +2）、千面（內海第一回合有橋的敵人失去回合，每場一次）；聚光維持待做（讀人 0km-CV 寫上了）。
// 內容：場景用測試自帶的最小假道具；戰鬥與資料用正式的 battle_statuses.json、abilities.json、packs/base/pack.json。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import abilitiesJson from '../../data/rules/abilities.json'
import statusesJson from '../../data/rules/battle_statuses.json'
import type { BattleInput, BattleSetup, BattleUnit, ContentPack, Feature, GameState, Kernel } from '../../src'
import { BattleBlocked, BattleRun, LOSE_TURN, battleAct, beginTurn, clone, createKernel, performAction, readyFeatures, setupBattle } from '../../src'
import { abilitiesFeature } from '../../src/features/abilities'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { gearFeature } from '../../src/features/gear'
import { hackFeature } from '../../src/features/hack'
import { lewdFeature } from '../../src/features/lewd'
import { netcombatFeature } from '../../src/features/netcombat'
import { nightclassFeature } from '../../src/features/nightclass'
import type { Dice, SceneInput, SceneRaw } from '../../src/features/scene'
import { Play, readSceneDef, resonanceOf, sceneAct, sceneFeature, sceneRawOf } from '../../src/features/scene'
import { summonsFeature } from '../../src/features/summons'
import type { ActorOverrides } from '../../src/testkit'
import { fixDice, laceUnit, makeActor, makeGame, makeState, netAvatar } from '../../src/testkit'
import { NET_TREES_B, netPack } from '../fixtures/skills'

type Rec = Record<string, any>

// ======================================================================
// 一、場景的算數標籤
// ======================================================================

const ab = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
const POSITIONS = [{
  id: 'pos_face', name: '面對面', people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null,
  links: [{ from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['b', 'mouth'], to: ['a', 'mouth'] }],
}]
const toy = (id: string, scene: Rec) => ({ id, name: id, desc: `${id}。`, category: 'toy', grade: 1, size: 0, legal: 'free', scene })
const acc = (id: string, more: Rec) => ({ id, name: id, desc: `${id}。`, category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:neck'], ...more })
const ON = { ap: 1, on_use: { fit: 2 } }
const ITEMS = [
  toy('it_ap_doll', { ...ON, state: { id: 'dolled', grants: ['tag:tg_doll'] } }),
  toy('it_ap_hood', { ...ON, state: { id: 'hooded', grants: ['skin'], grants_to: 'by' } }),
  toy('it_ap_wardrobe', { ...ON, state: { id: 'dressed', grants: ['style:@pick'], grants_to: 'by' } }),
  toy('it_ap_fixed', { ...ON, state: { id: 'dressed2', grants: ['style:cosplay'], grants_to: 'by' } }),
  toy('it_ap_form', { use: 'item', ap: 1, effect: { circle_fit: 3, fx: [{ kind: 'grant', on: 'self', tag: 'beast' }] }, self_ok: true }),
  toy('it_ap_plain', { ...ON, state: { id: 'plain' } }),
  acc('acc_ap_ring', { scene_passive: { grants: ['skin'] } }),
  acc('acc_ap_none', { scene_passive: { opening: { fit: 1 } } }),
]
const PACK = { id: 'ap_test', content: { item: ITEMS, position: POSITIONS } } as unknown as ContentPack
const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
type Game = ReturnType<typeof makeGame>['game']
const ann = 'npc_ann'
const dice: Dice = { int: (a: number) => a }

function game(o: { pc?: ActorOverrides; worn?: Record<string, string>; items?: Array<string | Rec> } = {}): Game {
  const a = makeActor({ id: ann, name: '安', role: 'npc', ext: { bridge: { ...BRIDGE }, scene: { skills: [] } } })
  const g = makeGame({
    features: [characterFeature, gearFeature, lewdFeature, sceneFeature, nightclassFeature],
    content: [PACK],
    pc: { ...o.pc, ext: { bridge: BRIDGE, scene: { skills: [] }, ...(o.worn ? { gear: { acc: o.worn } } : {}), ...(o.pc?.ext ?? {}) } },
    actors: [a],
  }).game
  g.state.money.cash = 100
  for (const id of new Set(Object.values(o.worn ?? {}))) g.state.inventory.push({ id, qty: 1 })
  for (const it of o.items ?? []) g.state.inventory.push(typeof it === 'string' ? { id: it, qty: 1 } : (it as never))
  return g
}
const raw = (g: Game): SceneRaw => sceneRawOf(g.state)!
const begin = (g: Game): Play => {
  g.launch('scene', { with: [ann], nature: 'mutual', start_position: 'pos_face' }, { by: 'test' })
  return new Play(g.k, g.state, raw(g), dice)
}
const use = (id: string, target?: string): SceneInput => ({ kind: 'item', id, ...(target ? { target } : {}) }) as SceneInput
const doIt = (p: Play, input: SceneInput): void => {
  expect(p.blocks(p.s.seats.find((x) => x.id === p.state.pc)!.id, input), JSON.stringify(input)).toEqual([])
  p.perform(p.state.pc!, input)
}
const pcOf = (g: Game): string => g.state.pc!

describe('0km-AP 場景：算數標籤（grants）的格式', () => {
  const why = (scene: Rec): string => {
    const r = readSceneDef({ ap: 1, ...(scene.effect ? { use: 'item', self_ok: true } : { on_use: { fit: 1 } }), ...scene }, true)
    return 'problems' in r ? r.problems.join('｜') : ''
  }
  it('假道具全部載得進去', () => {
    expect(() => game()).not.toThrow()
  })
  it('state.grants 是文字清單、grants_to 只能是 by 而且要有 grants；fx grant 一定要有 tag', () => {
    expect(why({ state: { id: 'x', grants: ['skin'] } })).toBe('')
    expect(why({ state: { id: 'x', grants: ['skin'], grants_to: 'by' } })).toBe('')
    expect(why({ state: { id: 'x', grants: 'skin' } })).toMatch(/grants/)
    expect(why({ state: { id: 'x', grants: [] } })).toMatch(/grants/)
    expect(why({ state: { id: 'x', grants: [3] } })).toMatch(/grants/)
    expect(why({ state: { id: 'x', grants: ['skin'], grants_to: 'to' } })).toMatch(/grants_to/)
    expect(why({ state: { id: 'x', grants_to: 'by' } })).toMatch(/grants/)
  })
  it('效果的 fx grant 一定要有 tag：沒寫整包載不進來', () => {
    const load = (fx: Rec) => () => makeGame({
      features: [characterFeature, gearFeature, lewdFeature, sceneFeature, nightclassFeature],
      content: [{ id: 'ap_bad', content: { item: [toy('it_ap_bad', { use: 'item', ap: 1, effect: { fx: [fx] }, self_ok: true })], position: POSITIONS } } as unknown as ContentPack],
    })
    expect(load({ kind: 'grant', on: 'self', tag: 'beast' })).not.toThrow()
    expect(load({ kind: 'grant', on: 'self' })).toThrow(/tag/)
  })
})

describe('0km-AP 場景：狀態、效果、飾品的標籤都算數', () => {
  it('狀態 grants：落在對方身上的標籤讓 tendency_tag 條件成立（人偶 tg_doll）；沒放之前、放的人自己都不成立', () => {
    const g = game({ items: ['it_ap_doll'] })
    const p = begin(g)
    const doll = (who: string) => p.testCond({ kind: 'tendency_tag', tag: 'tg_doll' } as never, who)
    expect(doll(ann)).toBe(false)
    doIt(p, use('it_ap_doll', ann))
    expect(doll(ann)).toBe(true)
    expect(doll(pcOf(g))).toBe(false)
    expect(p.granted(ann, 'tag:tg_doll')).toBe(true)
  })

  it('grants_to: by：標籤給放的人（戴 SKIN 的是自己），不給被放的人', () => {
    const g = game({ items: ['it_ap_hood'] })
    const p = begin(g)
    const skin = (who: string) => p.testCond({ kind: 'scene_skin' } as never, who)
    expect(skin(pcOf(g))).toBe(false)
    doIt(p, use('it_ap_hood', ann))
    expect(skin(pcOf(g))).toBe(true)
    expect(skin(ann)).toBe(false)
  })

  it('沒有 grants 的狀態什麼都不給', () => {
    const g = game({ items: ['it_ap_plain'] })
    const p = begin(g)
    doIt(p, use('it_ap_plain', ann))
    expect(p.grantsOf(ann)).toEqual([])
    expect(p.grantsOf(pcOf(g))).toEqual([])
  })

  it('效果 fx grant：獸化（beast）讓 beast 條件成立，到效果結束；對別人沒有影響', () => {
    const g = game({ items: ['it_ap_form'] })
    const p = begin(g)
    const beast = (who: string) => p.testCond({ kind: 'beast', who } as never, pcOf(g))
    expect(beast(pcOf(g))).toBe(false)
    doIt(p, use('it_ap_form'))
    expect(beast(pcOf(g))).toBe(true)
    expect(beast(ann)).toBe(false)
  })

  it('style:@pick：換成放的人那件道具實例資料選的風格（data.style 或 data.styles）；沒有選就沒有；固定風格直接給', () => {
    const one = game({ items: [{ id: 'it_ap_wardrobe', qty: 1, data: { style: 'vtuber' } }] })
    const p1 = begin(one)
    expect(p1.wears(pcOf(one), 'vtuber')).toBe(false)
    doIt(p1, use('it_ap_wardrobe', ann))
    expect(p1.wears(pcOf(one), 'vtuber')).toBe(true)
    expect(p1.wears(pcOf(one), 'cosplay')).toBe(false)
    expect(p1.wears(ann, 'vtuber')).toBe(false)

    const many = game({ items: [{ id: 'it_ap_wardrobe', qty: 1, data: { styles: ['vtuber', 'cosplay'] } }] })
    const p2 = begin(many)
    doIt(p2, use('it_ap_wardrobe', ann))
    expect(['vtuber', 'cosplay'].map((s) => p2.wears(pcOf(many), s))).toEqual([true, true])

    const none = game({ items: ['it_ap_wardrobe'] })
    const p3 = begin(none)
    doIt(p3, use('it_ap_wardrobe', ann))
    expect(p3.grantsOf(pcOf(none))).toEqual([])

    const fixed = game({ items: ['it_ap_fixed'] })
    const p4 = begin(fixed)
    doIt(p4, use('it_ap_fixed', ann))
    expect(p4.wears(pcOf(fixed), 'cosplay')).toBe(true)
  })

  it('戴著的飾品 scene_passive.grants：skin 讓 scene_skin 成立；resonanceOf 的 grants 看得到；沒戴、戴別的就沒有', () => {
    const on = game({ worn: { neck: 'acc_ap_ring' } })
    const p = begin(on)
    expect(resonanceOf(on.k, on.state, pcOf(on), false).grants).toContain('skin')
    expect(p.testCond({ kind: 'scene_skin' } as never, pcOf(on))).toBe(true)
    expect(p.testCond({ kind: 'scene_skin' } as never, ann)).toBe(false)

    const other = game({ worn: { neck: 'acc_ap_none' } })
    expect(resonanceOf(other.k, other.state, pcOf(other), false).grants).toEqual([])
    expect(begin(other).testCond({ kind: 'scene_skin' } as never, pcOf(other))).toBe(false)

    const bag = game({ items: ['acc_ap_ring'] })
    expect(begin(bag).testCond({ kind: 'scene_skin' } as never, pcOf(bag))).toBe(false)
  })

  it('存讀檔之後狀態的標籤還在（grants 是狀態的一部分，記在場景的資料裡）', () => {
    const g = game({ items: ['it_ap_doll'] })
    const p = begin(g)
    doIt(p, use('it_ap_doll', ann))
    g.commit(sceneAct(g.k, g.state, use('it_ap_doll', ann), { dice }))
    const again = new Play(g.k, g.state, JSON.parse(JSON.stringify(raw(g))) as SceneRaw, dice)
    expect(again.granted(ann, 'tag:tg_doll')).toBe(true)
  })
})

// ======================================================================
// 二、戰鬥狀態與藥的資料
// ======================================================================

const STATUSES = statusesJson as unknown as Rec[]
const statusOf = (id: string): Rec => STATUSES.find((s) => s.id === id)!
const PACKJSON = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: Record<string, Rec[]> }
const itemOf = (id: string): Rec => PACKJSON.content.item!.find((x) => x.id === id)!

const SKILLS = [
  { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' }, { id: 'brawl', name: '格鬥', attr: 'body', desc: '格鬥。' },
  { id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' }, { id: 'sync', name: '同步', attr: 'resolve', desc: '同步。' },
  { id: 'composure', name: '定力', attr: 'resolve', desc: '定力。' }, { id: 'seduce', name: '誘惑', attr: 'charm', desc: '誘惑。' },
  { id: 'negotiate', name: '交涉', attr: 'charm', desc: '交涉。' }, { id: 'perform', name: '表演', attr: 'charm', desc: '表演。' },
]
const RULES: ContentPack = { id: 'ap_rules', content: { skill: SKILLS, battle_status: clone(statusesJson) } } as unknown as ContentPack
const BASE: Feature[] = [combatFeature, deckFeature, netcombatFeature, hackFeature, summonsFeature, abilitiesFeature]
const NET = () => ({ sync: 'standard', sync_max: 'full', broken: [] as string[] })
const DECK = () => ({ grade: 2, firewall: 12, slots: [] as string[], constructs: [] as unknown[] })
const equip = (tiers: Record<string, number>, ...ids: string[]) => ({ abilities: { equipped: ids, tiers } })
const avatar = (i: number, tiers: Record<string, number>, ids: string[], o: Rec = {}) =>
  netAvatar(i, 1, { ap: { now: 20, max: 20, regen: 3 }, skills: { interface: 4, composure: 2, seduce: 2, negotiate: 2, perform: 2 }, ext: { ...equip(tiers, ...ids), net: NET(), deck: DECK() }, ...o } as never)
const lace = (o: Rec = {}) => laceUnit('minion', 1, { evade: 0, armor: 0, sensitivity: 50, load: { now: 0, max: 500 }, ap: { now: 0, max: 0, regen: 0 }, ext: { net: NET(), deck: DECK() }, ...o } as never)
const rawUnit = (u: unknown) => ({ from: 'unit', unit: u as Rec })
const setup = (allies: unknown[], foes: unknown[]): BattleSetup =>
  ({ mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: allies.map(rawUnit), foes: foes.map(rawUnit), field: { trace: 20 }, origin: { escapable: true } }) as BattleSetup

interface Arena {
  k: Kernel
  state: GameState
  battle: ReturnType<typeof setupBattle>['battle']
  run(dice?: number[]): BattleRun
  a(i: number): BattleUnit
  f(i: number): BattleUnit
}
function arena(s: BattleSetup, trees = [NET_TREES_B.socialite!]): Arena {
  const k = createKernel([...BASE])
  k.content.loadPack(RULES)
  k.content.loadPack(netPack(trees, 'ap_net') as unknown as ContentPack)
  readyFeatures(k)
  const state = makeState()
  const battle = clone(setupBattle(k, state, s).battle)
  state.battle = battle
  return {
    k, state, battle,
    run: (d) => (d ? fixDice(new BattleRun(k, state, battle), d) : new BattleRun(k, state, battle)),
    a: (i) => battle.units[`a${i}`]!,
    f: (i) => battle.units[`f${i}`]!,
  }
}
const FILL = Array(300).fill(3)
function doAct(a: Arena, who: string, input: BattleInput, d: number[] = []): void {
  const run = a.run([...d, ...FILL])
  const u = run.unit(who)
  u.ap.now = u.ap.max
  performAction(run, u, a.k.battle.getAction(input.action)!, input.target ?? null, input)
  run.settle()
}
const statusIds = (u: BattleUnit): string[] => u.statuses.map((s) => s.id)
const dmg = (a: Arena, u: BattleUnit, foe: BattleUnit): number => {
  const r = a.run()
  return r.mods('damage', r.unit(u.id), r.unit(foe.id), undefined, ['type:neural']).reduce((s, p) => s + p.value, 0)
}

describe('0km-AP 戰鬥：火花帶著餘韻再 +1', () => {
  const stage = (layers: number): Arena => {
    const a = arena(setup([avatar(1, {}, [])], [lace()]))
    a.a(1).layers = layers
    a.run().applyStatus(a.a(1), 'spark_edge')
    return a
  }
  it('資料：spark_edge 每回合開始看餘韻給 spark_glow；spark_glow 神經與快感傷害 +1、撐自己這一個回合', () => {
    expect(statusOf('spark_edge')).toMatchObject({ mods: { damage: 2 }, until: 'battle_end' })
    // 只用核心的效果（status、unstatus、公式 layers）：每回合先給，沒有餘韻（1 − layers 為正）就收回；不依賴任何功能的 op
    expect(statusOf('spark_edge').on_turn_start).toEqual([{ op: 'status', status: 'spark_glow' }, { op: 'unstatus', kinds: ['tag:spark_glow'], count: '1+layers*-1' }])
    expect(statusOf('spark_glow')).toMatchObject({ mods: { damage: 1 }, mod_tags: { damage: ['type:neural', 'type:pleasure'] }, until: 'own_turn_end', turns: 1, tags: ['spark_glow'] })
  })
  it('沒有餘韻：回合開始沒有 spark_glow，神經傷害只有 +2', () => {
    const a = stage(0)
    expect(beginTurn(a.run(), a.a(1))).toBe(true)
    expect(statusIds(a.a(1))).not.toContain('spark_glow')
    expect(dmg(a, a.a(1), a.f(1))).toBe(2)
  })
  it('帶著餘韻：回合開始多一個 spark_glow，神經傷害 +3；餘韻幾層都一樣是 +1（固定）', () => {
    for (const layers of [1, 3]) {
      const a = stage(layers)
      beginTurn(a.run(), a.a(1))
      expect(statusIds(a.a(1)), `${layers}`).toContain('spark_glow')
      expect(dmg(a, a.a(1), a.f(1)), `${layers}`).toBe(3)
    }
  })
  it('不是神經與快感的傷害不加（mod_tags）', () => {
    const a = stage(1)
    beginTurn(a.run(), a.a(1))
    const r = a.run()
    const total = r.mods('damage', r.unit('a1'), r.unit('f1'), undefined, ['type:physical']).reduce((s, p) => s + p.value, 0)
    expect(total).toBe(0)
  })
})

describe('0km-AP 戰鬥：犰狳開場 5 點感載', () => {
  it('資料：armadillo_load 回合開始 +5 感載，只做一次（once）、撐到戰鬥結束', () => {
    expect(statusOf('armadillo_load')).toMatchObject({ turn_start: { load: 5 }, once: true, until: 'battle_end' })
  })
  it('第一個回合開始 +5；之後的回合不再加', () => {
    const a = arena(setup([avatar(1, {}, [])], [lace()]))
    a.run().applyStatus(a.a(1), 'armadillo_load')
    const before = a.a(1).load!.now
    beginTurn(a.run(), a.a(1))
    expect(a.a(1).load!.now - before).toBe(5)
    beginTurn(a.run(), a.a(1))
    expect(a.a(1).load!.now - before).toBe(5)
  })
})

describe('0km-AP 資料：藥與道具照近似寫、說明是一句玩家看得懂的話', () => {
  it('火花：說明「帶著餘韻時再 +1」；犰狳：效果掛 armadillo_load', () => {
    expect(itemOf('drug_spark').desc).toMatch(/帶著餘韻時再 \+1/)
    expect((itemOf('drug_spark').drug as Rec).effects).toEqual([{ battle_status: 'spark_edge' }])
    expect((itemOf('drug_armadillo').drug as Rec).effects).toContainEqual({ battle_status: 'armadillo_load' })
  })
  it('鏽水：抵抗壓制（resist:suppressed）的檢定 +2，不再是恐懼與威嚇的定力', () => {
    const eff = (itemOf('drug_rust_water').drug as Rec).effects as Rec[]
    expect(eff).toContainEqual({ check: { tags: ['resist:suppressed'] }, amount: 2, label: '鏽水（抵抗壓制）' })
    expect(JSON.stringify(eff)).not.toMatch(/resist:fear|resist:intimidate/)
    expect(itemOf('drug_rust_water').desc).toMatch(/抵抗壓制/)
  })
  it('諦聽：只留打給正在失去回合的人（needs status lose_turn）', () => {
    const use = itemOf('drug_listener').use as Rec
    expect(use.needs).toEqual({ status: ['lose_turn'] })
    expect(use.modes).toEqual(['meat'])
    expect(itemOf('drug_listener').desc).toMatch(/失去回合/)
  })
  it('醫療包：補充三分之一價不做（說明裡沒有）', () => {
    const med = PACKJSON.content.item!.filter((x) => /醫療包/.test(String(x.name)))
    expect(med.length).toBeGreaterThan(0)
    for (const m of med) expect(String(m.desc)).not.toMatch(/三分之一/)
  })
})

describe('0km-AP 資料：兩件飾品的場後代價已決定捨棄', () => {
  it('心跳頸圈、換臉戒：說明與資料都沒有「代價」；換臉戒的 SKIN 算數', () => {
    for (const id of ['acc_monitor_choker', 'acc_hologram_ring']) {
      const it = itemOf(id)
      expect(it, id).toBeDefined()
      expect(String(it.desc), id).not.toMatch(/代價/)
      expect(JSON.stringify(it), id).not.toMatch(/after_scene|post_scene|場後/)
    }
    expect(itemOf('acc_hologram_ring').scene_passive).toEqual({ grants: ['skin'] })
  })
})

// ======================================================================
// 三、五個能力
// ======================================================================

const FORMAL = new Map((abilitiesJson as unknown as Rec[]).map((a) => [a.id as string, a]))
const S = (name: string): string => `sk_socialite_${name}`

describe('0km-AP 能力：資料', () => {
  it('偽裝：meat 與 net 都是第一回合第一次攻擊命中 +2（meat 另有戰鬥外的 out）；use 兩邊各 1 點行動點', () => {
    const d = FORMAL.get(S('disguise'))!
    const mods = [{ kind: 'hit', value: 2, when: { first_round: true, first_attack: true } }]
    // 0kq-XB（使用者 2026-12-18）：現實多了戰鬥外的 meat.out（infiltrate 檢定 +2），開打後的 mods 照舊
    expect(d.meat).toEqual({ mods, out: { check: { tags: ['infiltrate'], value: 2 } } })
    expect(d.net).toEqual({ mods })
    expect(d.use).toEqual({ meat: { ap: 1 }, net: { ap: 1 } })
  })
  it('好演員：表演相關的檢定 +2（meat）', () => {
    const d = FORMAL.get(S('good_actor'))!
    // 戰鬥外的表演檢定走 out_mods（v0.1.9-hotfix I2）
    expect(d.meat).toEqual({ mods: [{ kind: 'save', value: 2, tags: ['perform'] }], out_mods: [{ skill: 'perform', value: 2 }] })
    expect(d.text).toBe('表演相關的檢定 +2。')
  })
  it('千面：內海第一回合、有橋的敵人失去回合，每場一次、不花行動點', () => {
    const d = FORMAL.get(S('everyone'))!
    expect(d.net).toEqual({ target: 'enemy', needs: { bridged: true }, do: [{ op: 'status', status: 'lose_turn' }] })
    expect((d.use as Rec).net).toEqual({ ap: 0, per_fight: 1, first_round: true })
  })
  it('聚光的內海欄沒有 pending 了（0kq-XB 清掉）：只剩說明文字；讀人 0km-CV 寫上了（見 0km-CV.test.ts）', () => {
    const net = FORMAL.get('sk_streamer_spotlight')!.net as Rec
    expect(net.pending).toBeUndefined()
    expect(Object.keys(net)).toEqual(['text'])
  })
})

describe('0km-AP 能力：內海', () => {
  const hitMods = (a: Arena, id: string): number => {
    const r = a.run()
    return r.mods('hit', r.unit(id), r.unit('f1'), undefined, []).reduce((s, p) => s + p.value, 0)
  }
  const socialite = (ids: string[]) => avatar(1, { socialite: 5 }, ids, { attrs: { body: 10, reflex: 15, tech: 10, intellect: 10, resolve: 12, charm: 14 } })

  it('偽裝：開著的話第一回合第一次攻擊命中 +2；打過一次、或過了第一回合就沒有；沒開著沒有', () => {
    const a = arena(setup([socialite([S('disguise')])], [lace()]))
    const base = hitMods(a, 'a1')
    doAct(a, 'a1', { action: S('disguise') })
    expect(a.a(1).stance).toBe(S('disguise'))
    expect(hitMods(a, 'a1') - base).toBe(2)
    // 攻擊一次之後
    doAct(a, 'a1', { action: 'net_attack', target: { unit: 'f1' } } as BattleInput, [19])
    expect(hitMods(a, 'a1') - base).toBe(0)
    // 另一場：過了第一回合
    const b = arena(setup([socialite([S('disguise')])], [lace()]))
    const bBase = hitMods(b, 'a1')
    doAct(b, 'a1', { action: S('disguise') })
    b.battle.round = 2
    expect(hitMods(b, 'a1') - bBase).toBe(0)
    // 沒開著
    const c = arena(setup([socialite([S('disguise')])], [lace()]))
    expect(hitMods(c, 'a1') - bBase).toBe(0)
  })

  const turnTo = (a: Arena, id: string): void => {
    a.battle.turn = a.battle.order.indexOf(id)
    const u = a.battle.units[id]!
    u.ap.now = u.ap.max
    u.control = 'player'
  }
  const reasons = (a: Arena, input: BattleInput): string[] => {
    try { battleAct(a.k, a.state, input); return [] } catch (e) { if (e instanceof BattleBlocked) return e.reasons; throw e }
  }
  const EVERYONE = (f = 'f1'): BattleInput => ({ action: S('everyone'), target: { unit: f } }) as BattleInput

  it('千面：第一回合有橋的敵人失去回合，不花行動點；輪到他時直接跳過；沒有橋的不行', () => {
    const a = arena(setup([socialite([S('everyone')])], [lace(), lace({ load: undefined })]))
    turnTo(a, 'a1')
    const ap0 = a.a(1).ap.now
    expect(reasons(a, EVERYONE('f2')).join('')).toMatch(/橋/)
    expect(reasons(a, EVERYONE('f1'))).toEqual([])
    doAct(a, 'a1', EVERYONE('f1'))
    expect(statusIds(a.f(1))).toEqual([LOSE_TURN])
    expect(a.f(2).statuses).toEqual([])
    expect(a.a(1).ap.now).toBe(ap0)
    expect(beginTurn(a.run(), a.f(1))).toBe(false)
    expect(beginTurn(a.run(), a.f(1))).toBe(true)
  })

  it('千面：每場一次；過了第一回合不能用', () => {
    const a = arena(setup([socialite([S('everyone')])], [lace(), lace()]))
    turnTo(a, 'a1')
    expect(reasons(a, EVERYONE('f1'))).toEqual([])
    doAct(a, 'a1', EVERYONE('f1'))
    turnTo(a, 'a1')
    expect(reasons(a, EVERYONE('f2'))).toEqual(['這一場已經用過了。'])
    const b = arena(setup([socialite([S('everyone')])], [lace()]))
    turnTo(b, 'a1')
    b.battle.round = 2
    expect(reasons(b, EVERYONE())).toEqual(['只能在第一回合用。'])
    expect(statusIds(b.f(1))).toEqual([])
  })
})
