// 驗收測試：dev/work/0km-plan.md G1、G2、G5、G7、G9 與 3.7、3.8、3.11、3.13、3.15、3.19、3.22（工單 0km-W2：構裝管線的引擎部分）。
// 規格：0km-plan G1（構裝的新鍵）、G2（事件掛點）、G5（檔位）、G7（子網）、G9（vs 與 vs_overlay）；docs/systems/DATA.md「構裝的新鍵（0km-W2）」；dev/adr/0126。
// 新的不變式 3889～3896（dev/invariants.md）：
//   1. 構裝的 mods 只在「用得上」時算：武器構裝要拿在手上、問修正時有帶武器的話要是這一把；防護構裝開著就算；被動工具裝著就算；破損的、檔位不夠（min_gear）的不算。
//      進階在深檔以上、終極在全檔才算（和以前一樣）；gear_mods 的 deep 在深檔與全檔都算、full 只在全檔再加上去；vs 看對手的單位標籤、subnet 看戰場、mod_tags 看情境標籤，條件不合的整塊不算。
//   2. min_gear 的構裝：武器的攻擊與打牆、工具的 net_tool 在檔位不夠時灰掉（寫原因）；防護與修正在檔位不夠時不給（防護構裝不給護甲）。
//   3. 戰場在內海開打時記 field['subnet:<faction>']（origin.ext.subnet 優先，沒有是 origin.faction）；效果的 subnet、一塊的 subnet 看它。
//   4. do（命中時）的 last 有 downed 與 fumble 的紀錄（if: downed）；on_attack 每次用這一把攻擊之後做（命中與否，if: hit／miss／fumble，when_tags 對這一擊帶的標籤），範圍的一擊只做一次（被波及的不算）。
//   5. on_turn_start 在自己的回合開始做（失去的回合不做）；on_overload 在過載之後做（amount: 'spent' 是閃斷之前的 RAM；once 每場一次）；start_status 開打時掛上；on_activate 在構裝體啟動時做。
//   6. unit_tags 是用得上的構裝給單位的標籤（拿掉、破損、換檔之後重算）；area、jam_immune、vs_overlay 蓋在武器上（進階、終極照檔位）。
//   7. jam_turns 決定干擾停用幾個回合、jam_count 一次停用幾類；jam_immune 的武器不被「停用武器」擋住攻擊（破損照舊）。
//   8. net.pin 的 auto: true 不擲釘住的檢定（餘韻要滿等條件照舊）；單位標籤 no_pin 釘不住；貞潔鎖的單位標籤 no_sink:pleasure 讓快感不加沉溺。
// 內容都是測試自帶的最小假資料（真正的構裝資料是 W5 的）。

import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, ContentPack, Feature, GameState, Kernel } from '../../src'
import { BattleRun, battleOptions, clone, createKernel, performAction, readyFeatures, setupBattle } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { constructProblems } from '../../src/features/deck/model'
import { breakOne, fixOne, mountBody, netcombatFeature, pinBlocks, setGear } from '../../src/features/netcombat'
import { characterFeature } from '../../src/features/character'
import { installDraft } from '../../src/features/deck'
import { BATTLE_SETUPS, fixDice, laceUnit, makeGame, makeState, netAvatar, netWeapon, wearDeck } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 假資料 ----

const STATUSES = [
  ...(['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: `一類構裝（${s}）被干擾，停用一回合。`, until: 'own_turn_end', turns: 1, kind: 'debuff' })),
  { id: 'w2_buff', name: '測試強化', desc: '測試用的強化。', until: 'battle_end', kind: 'buff' },
  { id: 'chaste', name: '貞潔', desc: '不能用快感型的技能與誘惑。', no_tags: ['pleasure', 'tease'], until: 'battle_end', kind: 'debuff' },
  { id: 'body_heavy', name: '重', desc: '不能換位。', until: 'battle_end', kind: 'debuff', no_move: true },
]
const SKILLS = [
  { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' },
  { id: 'brawl', name: '格鬥', attr: 'body', desc: '格鬥。' },
  { id: 'sync', name: '同步', attr: 'resolve', desc: '同步。' },
]
const WEAPON_CLASSES = [
  { id: 'rifle', name: '步槍', dice: 4, type: 'physical', range: [3, 7], mag: 3, cover_mult: 0.5, pierce: 2, traits: ['long'], attr: 'reflex', skill: 'firearms' },
  { id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' },
  { id: 'heavy', name: '重武器', dice: 5, type: 'physical', range: [2, 7], mag: 2, cover_mult: 1, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms', area: { cells: 2 } },
]
const cs = (id: string, cls: string, o: Rec = {}) => ({ id, class: cls, name: id, grade: 1, legal: 'free', ...o })
const gunC = (id: string, o: Rec = {}) => cs(id, 'weapon', { archetype: 'rifle', type: 'neural', ram: 1, ...o })
const RAM = (n: number, who = 'self') => ({ op: 'net.ram', amount: n, who })

const pack = (construct: Rec[], more: Rec = {}): ContentPack =>
  ({ id: 'w2_test', content: { battle_status: STATUSES, skill: SKILLS, weapon_class: WEAPON_CLASSES, construct, ...more } }) as unknown as ContentPack

// ---- 單位與戰場 ----

const DECK = (constructs: Array<{ id: string; class: string }> = []) => ({ grade: 2, firewall: 12, slots: [] as string[], constructs: constructs.map((c) => ({ grade: 1, ...c })) })
const NET = (o: Rec = {}) => ({ sync: 'standard', sync_max: 'full', broken: [] as string[], ...o })
const gun = (id: string, o: Rec = {}) => netWeapon(30, 4, { id, name: id, class: 'rifle', traits: ['long'], range: [1, 7], ...o })
const ally = (constructs: Array<{ id: string; class: string }>, weapons: Array<ReturnType<typeof gun>>, o: Rec = {}) =>
  netAvatar(1, 1, { weapons, ext: { net: NET(), deck: DECK(constructs) }, ...o } as never)
const lace = (o: Rec = {}) => laceUnit('minion', 1, { ext: { net: NET(), deck: DECK() }, ...o } as never)
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })
const setup = (allies: unknown[], foes: unknown[], more: Partial<BattleSetup> = {}): BattleSetup =>
  ({ mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: allies.map(raw), foes: foes.map(raw), ...more }) as BattleSetup

interface Arena {
  k: Kernel
  state: GameState
  battle: ReturnType<typeof setupBattle>['battle']
  run(dice?: number[]): BattleRun
  a(i: number): BattleUnit
  f(i: number): BattleUnit
}

/** 測試自己的兩個行動：技能的 action_tags（快感型 pleasure、誘惑 tease）會變成行動的標籤；這裡直接給。 */
const TAGGED: Feature = {
  id: 'w2_tagged',
  install(k) {
    for (const tag of ['pleasure', 'tease', 'plain']) k.battle.action({ id: `w2_${tag}`, owner: 'w2_tagged', name: tag, desc: tag, group: 'skill', icon: 'tool', tags: [tag], modes: ['net'], target: 'none', cost: () => ({ ap: 0 }), run: () => undefined })
  },
}

function arena(s: BattleSetup, construct: Rec[], more: Rec = {}): Arena {
  const k = createKernel([deckFeature, netcombatFeature, combatFeature, TAGGED])
  k.content.loadPack(pack(construct, more))
  readyFeatures(k)
  const state = makeState({})
  const battle = clone(setupBattle(k, state, s).battle)
  state.battle = battle
  return {
    k, state, battle,
    run: (dice) => (dice ? fixDice(new BattleRun(k, state, battle), dice) : new BattleRun(k, state, battle)),
    a: (i) => battle.units[`a${i}`]!,
    f: (i) => battle.units[`f${i}`]!,
  }
}

/** 構裝給的那幾筆的合計（檔位自己的加減不算）。 */
const sum = (parts: Array<{ value: number; source?: string }>): number => parts.filter((p) => p.source === 'construct').reduce((s, p) => s + p.value, 0)
const all = (parts: Array<{ value: number }>): number => parts.reduce((s, p) => s + p.value, 0)
const turnTo = (a: Arena, id: string): BattleUnit => {
  const b = a.battle
  b.turn = b.order.indexOf(id)
  const u = b.units[id]!
  u.ap.now = u.ap.max
  u.control = 'player'
  return u
}
const SRC = { kind: 'item', id: 'x', name: 'x' } as const
const blocksOf = (a: Arena, id: string, uid = 'a1'): string[] => battleOptions(a.k, a.state)!.actions.find((x) => x.id === id && uid)!.blocks

// ---- 一、格式（G1）----

describe('構裝的新鍵：格式檢查（G1）', () => {
  const k = createKernel([deckFeature, netcombatFeature, combatFeature])
  k.content.loadPack(pack([]))
  readyFeatures(k)
  const base = { name: '測試', grade: 1, legal: 'free' }
  const ok = (e: Rec): string[] => constructProblems(k, { ...base, ...e })

  it('基本的一塊收所有新鍵，進階與終極收一樣的鍵（target、min_gear、admin 只有基本的一塊）', () => {
    const block = {
      do: [RAM(1)], mods: { hit: 1 }, mod_tags: ['pin'], start_status: ['w2_buff', { status: 'w2_buff', turns: 2 }],
      on_attack: [{ op: 'net.ram', amount: 1, who: 'self', if: 'hit', when_tags: ['sweep'] }], on_turn_start: [RAM(1)],
      on_overload: [RAM(1)], gear_mods: { deep: { armor: 2 }, full: { armor: 1 } }, vs: ['pleasure_foe'], subnet: ['nightingale', 'kunlun'],
      vs_overlay: { kinds: ['wall', 'node'], cover_mult: 2 }, area: { cells: 2 }, jam_immune: true, jam_turns: 2, jam_count: 2, unit_tags: ['no_pin'],
    }
    expect(ok({ class: 'weapon', archetype: 'rifle', type: 'neural', ram: 1, min_gear: 'deep', ...block, advanced: block, ultimate: { ...block, on_overload: { once: true, do: [RAM(1)] } } })).toEqual([])
    expect(ok({ class: 'body', on_activate: [RAM(1)], area: { cells: 3 }, weapon: { name: '拳', dice: 2, type: 'neural', ram: 1, do: [RAM(-1, 'target')], area: { cells: 2 } } })).toEqual([])
    expect(ok({ class: 'tool', ap: 1, ram: 0, target: 'foe', do: [{ op: 'net.ram', amount: -1, who: 'target', vs: ['pleasure_foe'], subnet: 'kunlun' }] })).toEqual([])
  })

  it('壞的格式一條一個原因', () => {
    expect(ok({ class: 'defense', guard: 1, advanced: { min_gear: 'deep' } })).toEqual(['advanced.min_gear 只有基本的一塊（構裝本身）能寫，進階與終極不收'])
    expect(ok({ class: 'defense', guard: 1, ultimate: { zap: 1 } })).toEqual([expect.stringMatching(/^ultimate\.zap 不是可以用的鍵/)])
    expect(ok({ class: 'defense', guard: 1, min_gear: 'full', gear_mods: { deep: { armor: 2 }, mid: { armor: 1 } }, vs: [], subnet: 3, mod_tags: [] })).toEqual([
      expect.stringContaining('mod_tags'), expect.stringContaining('gear_mods.mid'), expect.stringContaining('vs 要是'), expect.stringContaining('subnet 要是'),
    ])
    expect(ok({ class: 'defense', guard: 1, min_gear: 'shallow' })).toEqual(['min_gear 只能是 deep、full'])
    expect(ok({ class: 'defense', guard: 1, area: { cells: 2 }, jam_turns: 2, vs_overlay: { cover_mult: 2 }, on_activate: [RAM(1)] })).toEqual([
      expect.stringContaining('on_activate 只有構裝體'), expect.stringContaining('vs_overlay 只有武器'), expect.stringContaining('area 只有武器'), expect.stringContaining('jam_turns 只有武器'),
    ])
    expect(ok({ class: 'weapon', archetype: 'rifle', type: 'neural', ram: 1, area: { cells: 4 }, jam_turns: 9, jam_count: 0, vs_overlay: { kinds: ['sky'], cover_mult: -1 }, jam_immune: 1 })).toEqual([
      expect.stringContaining('vs_overlay 要是'), expect.stringContaining('area 要是'), expect.stringContaining('jam_immune 要是布林值'), expect.stringContaining('jam_turns 要是 1～6'), expect.stringContaining('jam_count 要是 1～3'),
    ])
    const bad = ok({ class: 'tool', ap: 1, ram: 0, on_overload: { once: 1, do: 3 }, start_status: [3], on_turn_start: [{ op: 'no_such_op' }], do: [{ op: 'net.ram', amount: 1, who: 'self', when_tags: ['x'] }] })
    for (const part of ['do[0].when_tags 只有 on_attack', 'start_status[0]', 'on_turn_start', 'on_overload.once', 'on_overload.do']) expect(bad.some((m) => m.includes(part)), part).toBe(true)
    // 構裝體武器的 area 和 do 的格式
    const body = ok({ class: 'body', weapon: { name: '拳', dice: 2, type: 'neural', ram: 1, area: { cells: 1 }, do: 3 } })
    expect(body.some((m) => m.includes('weapon.do'))).toBe(true)
    expect(body.some((m) => m.includes('weapon.area'))).toBe(true)
  })

  it('admin 收九種管理行動的名字（rewrite、scramble 給 W4），別的名字不收；值是數字、數字陣列或欄位表', () => {
    expect(ok({ class: 'hack', admin: { rewrite: { ram: 2 }, scramble: [1, 2], crack: 2, mark: { amount: 1, targets: 2 } } })).toEqual([])
    expect(ok({ class: 'hack', admin: { nuke: 1, crack: 'x' } })).toEqual([expect.stringContaining('admin.nuke'), expect.stringContaining('admin.crack')])
    expect(ok({ class: 'hack', admin: 3 })).toEqual([expect.stringContaining('admin 要是')])
  })
})

// ---- 二、修正（G1、G5、G9）----

describe('構裝的 mods 什麼時候算', () => {
  const C = [
    gunC('w2_a', { mods: { hit: 3 }, advanced: { mods: { hit: 2 } }, ultimate: { mods: { hit: 1 } } }),
    gunC('w2_b', { mods: { hit: 10, evade: 5 } }),
    cs('w2_shield', 'defense', { guard: 3, mods: { evade: 1 }, gear_mods: { deep: { armor: 2 }, full: { armor: 1 } } }),
    cs('w2_pass', 'tool', { ap: 0, ram: 0, passive: true, mods: { evade: 2 } }),
    cs('w2_act', 'tool', { ap: 1, ram: 0, target: 'none', mods: { evade: 9 } }),
  ]
  const mk = (o: Rec = {}) => arena(setup([ally([{ id: 'w2_a', class: 'weapon' }, { id: 'w2_b', class: 'weapon' }, { id: 'w2_shield', class: 'defense' }, { id: 'w2_pass', class: 'tool' }, { id: 'w2_act', class: 'tool' }], [gun('w2_a'), gun('w2_b')], o)], [lace()]), C)

  it('武器構裝：拿在手上、而且用這一把才算；防護開著就算；被動工具照舊；不是被動的工具不算', () => {
    const a = mk()
    const u = a.a(1)
    const run = a.run()
    // 手上是 w2_a：它的 hit +3；w2_b 沒拿在手上，它的 hit +10 與 evade +5 不算
    expect(sum(run.mods('hit', u))).toBe(3)
    expect(sum(run.mods('hit', u, a.f(1), u.weapons[0]))).toBe(3)
    // 問的是另一把武器：手上那一把的 +3 不算
    expect(sum(run.mods('hit', u, a.f(1), u.weapons[1]))).toBe(0)
    // 防護 +1、被動工具 +2，主動的工具與沒拿的武器不算
    expect(sum(run.mods('evade', u))).toBe(3)
    // 換一把拿
    u.wield = 1
    expect(sum(run.mods('hit', u))).toBe(10)
    expect(sum(run.mods('evade', u))).toBe(1 + 2 + 5)
  })

  it('進階在深檔以上、終極在全檔才算；gear_mods 的 deep 在深檔與全檔都算、full 在全檔再加上去（標籤的名字帶檔位）', () => {
    const a = mk()
    const u = a.a(1)
    const run = a.run()
    const armor = (): number => sum(run.mods('armor', u))
    expect(armor()).toBe(0)
    setGear(run, u, 'deep')
    expect(sum(run.mods('hit', u))).toBe(3 + 2)
    expect(armor()).toBe(2)
    expect(run.mods('armor', u).map((p) => p.label)).toEqual(['w2_shield（深檔）'])
    setGear(run, u, 'full')
    expect(sum(run.mods('hit', u))).toBe(3 + 2 + 1)
    expect(armor()).toBe(3)
    setGear(run, u, 'shallow')
    expect(sum(run.mods('hit', u))).toBe(3)
    expect(armor()).toBe(0)
  })

  it('破損的構裝不給 mods（武器、防護、工具都一樣）', () => {
    const a = mk()
    const u = a.a(1)
    const run = a.run()
    expect(breakOne(run, u, undefined, 'w2_a')).toBe('w2_a')
    expect(sum(run.mods('hit', u))).toBe(0)
    breakOne(run, u, undefined, 'w2_pass')
    breakOne(run, u, undefined, 'w2_shield')
    expect(sum(run.mods('evade', u))).toBe(0)
    fixOne(run, u, 'w2_shield')
    expect(sum(run.mods('evade', u))).toBe(1)
  })

  it('vs：對手有其中一個單位標籤才算；沒有對手的問法不算', () => {
    const a = arena(setup([ally([{ id: 'w2_v', class: 'weapon' }], [gun('w2_v')])], [lace({ tags: ['pleasure_foe'] }), lace()]), [gunC('w2_v', { mods: { dice: 1 }, vs: ['pleasure_foe'] })])
    const run = a.run()
    expect(sum(run.mods('dice', a.a(1), a.f(1)))).toBe(1)
    expect(sum(run.mods('dice', a.a(1), a.f(2)))).toBe(0)
    expect(sum(run.mods('dice', a.a(1)))).toBe(0)
  })

  it('mod_tags：情境的標籤有其中一個才算（貞潔鎖 III 的 resist 只對釘住）', () => {
    const a = arena(setup([ally([{ id: 'w2_lock', class: 'defense' }], [gun('x')])], [lace()]), [cs('w2_lock', 'defense', { guard: 1, mods: { resist: 4 }, mod_tags: ['pin'] })])
    const run = a.run()
    expect(sum(run.mods('resist', a.a(1), a.f(1), undefined, ['pin']))).toBe(4)
    expect(sum(run.mods('resist', a.a(1), a.f(1), undefined, ['other']))).toBe(0)
    expect(sum(run.mods('resist', a.a(1), a.f(1)))).toBe(0)
  })
})

// ---- 三、檔位（G5）----

describe('min_gear 與 gear_mods', () => {
  const C = [
    gunC('w2_dg', { min_gear: 'deep' }),
    cs('w2_dt', 'tool', { ap: 1, ram: 0, target: 'none', min_gear: 'deep', do: [RAM(1)] }),
    cs('w2_dd', 'defense', { guard: 4, min_gear: 'deep', mods: { evade: 2 } }),
    cs('w2_ft', 'tool', { ap: 1, ram: 0, passive: true, min_gear: 'full', mods: { evade: 1 } }),
  ]
  const mk = () => arena(setup([ally([{ id: 'w2_dg', class: 'weapon' }, { id: 'w2_dt', class: 'tool' }, { id: 'w2_dd', class: 'defense' }, { id: 'w2_ft', class: 'tool' }], [gun('w2_dg')], { armor: 4 })], [lace()], { cover: { ally: [0, 0, 0, 0], foe: [2, 2, 2, 2] } }), C)

  it('武器：淺檔與標準檔攻擊與打牆灰掉並寫原因，深檔以上才能用（武器上多一個 min_gear:<檔> 的特性）', () => {
    const a = mk()
    turnTo(a, 'a1')
    expect(a.a(1).weapons[0]!.traits).toContain('min_gear:deep')
    for (const id of ['net_attack', 'net_hit_wall']) expect(blocksOf(a, id), id).toEqual([expect.stringMatching(/要深檔以上才能用（現在是標準檔）/)])
    setGear(a.run(), a.a(1), 'deep')
    for (const id of ['net_attack', 'net_hit_wall']) expect(blocksOf(a, id), id).toEqual([])
  })

  it('工具：net_tool 灰掉寫原因，深檔以上才能用', () => {
    const a = mk()
    turnTo(a, 'a1')
    expect(blocksOf(a, 'net_tool:w2_dt')).toEqual([expect.stringMatching(/要深檔以上才能用/)])
    setGear(a.run(), a.a(1), 'full')
    expect(blocksOf(a, 'net_tool:w2_dt')).toEqual([])
  })

  it('防護與被動的修正：檔位不夠時不給（防護構裝不給護甲，剩下的是比較低的那一件或 0）', () => {
    const a = mk()
    const u = a.a(1)
    const run = a.run()
    expect(sum(run.mods('evade', u))).toBe(0)
    expect(all(run.mods('armor', u))).toBe(-4)
    setGear(run, u, 'deep')
    expect(sum(run.mods('evade', u))).toBe(2)
    expect(all(run.mods('armor', u))).toBe(0)
    setGear(run, u, 'full')
    expect(sum(run.mods('evade', u))).toBe(3)
  })
})

// ---- 四、子網（G7）----

describe('子網的牌子（G7）', () => {
  const C = [gunC('w2_s', { mods: { trace_round: 1, hit: 1 }, subnet: 'nightingale' }), gunC('w2_t', { mods: { hit: 5 }, subnet: ['kunlun', 'hizakura'] })]
  const mk = (origin: Rec = {}) => arena(setup([ally([{ id: 'w2_s', class: 'weapon' }, { id: 'w2_t', class: 'weapon' }], [gun('w2_s'), gun('w2_t')])], [lace()], { origin } as never), C)

  it('開打時照 origin.faction 記 subnet:<faction>；origin.ext.subnet 優先；現實的戰鬥不記', () => {
    expect(mk({ faction: 'nightingale' }).battle.field['subnet:nightingale']).toBe(true)
    const b = mk({ faction: 'nightingale', ext: { subnet: 'kunlun' } })
    expect(b.battle.field['subnet:kunlun']).toBe(true)
    expect(b.battle.field['subnet:nightingale']).toBeUndefined()
    expect(Object.keys(mk().battle.field).filter((x) => x.startsWith('subnet:'))).toEqual([])
  })

  it('一塊的 subnet：在這個子網才算（一個 id 或一串 id）', () => {
    const night = mk({ faction: 'nightingale' })
    expect(sum(night.run().mods('hit', night.a(1)))).toBe(1)
    const kun = mk({ faction: 'kunlun' })
    expect(sum(kun.run().mods('hit', kun.a(1)))).toBe(0)
    kun.a(1).wield = 1
    expect(sum(kun.run().mods('hit', kun.a(1)))).toBe(5)
    const none = mk()
    expect(sum(none.run().mods('hit', none.a(1)))).toBe(0)
  })

  it('效果上的 subnet：不在這個子網就略過這一筆', () => {
    const a = arena(setup([ally([{ id: 'w2_s', class: 'weapon' }], [gun('w2_s')])], [lace()], { origin: { faction: 'nightingale' } } as never), [
      gunC('w2_s', { on_turn_start: [{ op: 'net.ram', amount: 1, who: 'self', subnet: 'nightingale' }, { op: 'net.ram', amount: 2, who: 'self', subnet: 'kunlun' }] }),
    ])
    const u = a.a(1)
    u.pools.ram!.now = 0
    a.k.battle.emit('turn.start', { run: a.run(), unit: u })
    expect(u.pools.ram!.now).toBe(1)
  })
})

// ---- 五、事件（G2）----

describe('do 與 on_attack', () => {
  /** 把一擊的骰面釘死：自然骰 natural（opts.natural），傷害骰讓核心擲。 */
  const hit = (a: Arena, o: Rec = {}) => a.run().attack(a.a(1), a.f(1), { spend: 0, natural: 15, ...o } as never)

  it('do 的 last 有 downed：打倒他的那一擊 if: downed 才做', () => {
    const a = arena(setup([ally([{ id: 'w2_d', class: 'weapon' }], [gun('w2_d', { dice: 8, flat: 20 })], { armor: 0 })], [lace({ layers: 3, layersMax: 3, armor: 0 }), lace()]), [
      gunC('w2_d', { do: [{ op: 'net.ram', amount: 3, who: 'self', if: 'downed' }, { op: 'net.ram', amount: 1, who: 'self', if: 'hit' }] }),
    ])
    a.a(1).pools.ram!.now = 0
    a.f(1).load!.now = a.f(1).load!.max - 1
    const r = hit(a)
    expect(r.downed).toBe(true)
    expect(a.a(1).pools.ram!.now).toBe(4)
    // 沒打倒：只有 hit 那一筆
    a.a(1).pools.ram!.now = 0
    a.f(2).armor = 0
    const r2 = a.run().attack(a.a(1), a.f(2), { spend: 0, natural: 15 })
    expect(r2.downed).toBe(false)
    expect(a.a(1).pools.ram!.now).toBe(1)
  })

  it('on_attack：命中與否都做；if 看 hit、miss、fumble；when_tags 對這一擊帶的標籤；範圍的一擊只做一次', () => {
    const C = [gunC('w2_o', {
      on_attack: [
        { op: 'net.ram', amount: 1, who: 'self' },
        { op: 'net.ram', amount: 10, who: 'self', if: 'miss' },
        { op: 'net.ram', amount: 100, who: 'self', if: 'fumble' },
        { op: 'net.ram', amount: 1000, who: 'self', when_tags: ['sweep'] },
      ],
    })]
    const mk = () => {
      const a = arena(setup([ally([{ id: 'w2_o', class: 'weapon' }], [gun('w2_o')])], [lace(), lace(), lace()]), C)
      a.a(1).pools.ram!.now = 0
      a.a(1).pools.ram!.max = 9999
      return a
    }
    const a = mk()
    hit(a)
    expect(a.a(1).pools.ram!.now).toBe(1)
    // 自然 1：失手而且 fumble，三筆都做
    const b = mk()
    hit(b, { natural: 1 })
    expect(b.a(1).pools.ram!.now).toBe(1 + 10 + 100)
    // 帶 sweep 標籤
    const c = mk()
    hit(c, { tags: ['sweep'] })
    expect(c.a(1).pools.ram!.now).toBe(1 + 1000)
    // 範圍的一擊：目標與被波及的人都中，on_attack 只做一次（do 每個命中的人各做一次，見下一條）
    const d = mk()
    d.a(1).weapons[0]!.area = { cells: 3 }
    d.a(1).pools.ram!.now = 0
    d.run().attack(d.a(1), d.f(2), { spend: 0, natural: 15, area: { slots: [d.f(1).slot, d.f(3).slot] } })
    expect(d.a(1).pools.ram!.now).toBe(1)
  })

  it('範圍的一擊：武器構裝的 do 每個命中的人各做一次', () => {
    const a = arena(setup([ally([{ id: 'w2_do', class: 'weapon' }], [gun('w2_do')])], [lace(), lace(), lace()]), [gunC('w2_do', { do: [{ op: 'net.ram', amount: 1, who: 'self' }] })])
    a.a(1).pools.ram!.now = 0
    a.run().attack(a.a(1), a.f(2), { spend: 0, natural: 15, area: { slots: [a.f(1).slot, a.f(3).slot] } })
    expect(a.a(1).pools.ram!.now).toBe(3)
  })

  it('一塊的 vs 擋住整塊的 do 與 on_attack；效果自己的 vs 擋住那一筆', () => {
    const a = arena(setup([ally([{ id: 'w2_vs', class: 'weapon' }], [gun('w2_vs')])], [lace({ tags: ['pleasure_foe'] }), lace()]), [
      gunC('w2_vs', { do: [{ op: 'net.ram', amount: 1, who: 'self', vs: ['pleasure_foe'] }, { op: 'net.ram', amount: 10, who: 'self' }] }),
    ])
    a.a(1).pools.ram!.max = 9999
    a.a(1).pools.ram!.now = 0
    a.run().attack(a.a(1), a.f(1), { spend: 0, natural: 15 })
    expect(a.a(1).pools.ram!.now).toBe(11)
    a.a(1).pools.ram!.now = 0
    a.run().attack(a.a(1), a.f(2), { spend: 0, natural: 15 })
    expect(a.a(1).pools.ram!.now).toBe(10)
  })

  it('進階的 do 在深檔以上接在後面，終極在全檔（和以前一樣）', () => {
    const a = arena(setup([ally([{ id: 'w2_t', class: 'weapon' }], [gun('w2_t')])], [lace()]), [gunC('w2_t', { do: [RAM(1)], advanced: { do: [RAM(10)], on_attack: [RAM(100)] }, ultimate: { do: [RAM(1000)] } })])
    const run = a.run()
    const total = (): number => {
      a.a(1).pools.ram!.now = 0
      a.a(1).pools.ram!.max = 9999
      hit(a)
      return a.a(1).pools.ram!.now
    }
    expect(total()).toBe(1)
    setGear(run, a.a(1), 'deep')
    expect(total()).toBe(1 + 10 + 100)
    setGear(run, a.a(1), 'full')
    expect(total()).toBe(1 + 10 + 100 + 1000)
  })
})

describe('on_turn_start、on_overload、start_status、on_activate', () => {
  it('on_turn_start：自己的回合開始做（失去的回合不做）；沒拿在手上的武器、破損的不做', () => {
    const C = [gunC('w2_t', { on_turn_start: [RAM(2)] }), gunC('w2_u', { on_turn_start: [RAM(100)] }), cs('w2_g', 'defense', { guard: 1, on_turn_start: [RAM(10)] })]
    const a = arena(setup([ally([{ id: 'w2_t', class: 'weapon' }, { id: 'w2_u', class: 'weapon' }, { id: 'w2_g', class: 'defense' }], [gun('w2_t'), gun('w2_u')])], [lace()]), C)
    const u = a.a(1)
    u.pools.ram!.now = 0
    u.pools.ram!.max = 9999
    const emit = (lost?: boolean) => a.k.battle.emit('turn.start', { run: a.run(), unit: u, ...(lost ? { lost } : {}) })
    emit()
    expect(u.pools.ram!.now).toBe(12)
    emit(true)
    expect(u.pools.ram!.now).toBe(12)
    breakOne(a.run(), u, undefined, 'w2_g')
    emit()
    expect(u.pools.ram!.now).toBe(14)
  })

  it('on_overload：過載之後做；amount: spent 是閃斷之前的 RAM（pct 是幾 %）；once 每場一次', () => {
    const C = [cs('w2_fuse', 'defense', { guard: 1, on_overload: { once: true, do: [{ op: 'net.ram', amount: 'spent', pct: 50, who: 'self' }] } }), cs('w2_judge', 'defense', { guard: 1, on_overload: [RAM(1)] })]
    const a = arena(setup([ally([{ id: 'w2_fuse', class: 'defense' }, { id: 'w2_judge', class: 'defense' }], [gun('x')])], [lace()]), C)
    const u = a.a(1)
    u.pools.ram!.now = 5
    u.pools.ram!.max = 9
    u.layers = 0
    a.run().overload(u)
    // 閃斷把 RAM 歸零，熔斷保險回到一半（5 的一半進位是 3），審判再 +1
    expect(u.pools.ram!.now).toBe(3 + 1)
    u.statuses = []
    u.pools.ram!.now = 6
    a.run().overload(u)
    // 第二次過載：once 的不做，只剩審判的 +1
    expect(u.pools.ram!.now).toBe(1)
  })

  it('on_overload 只在用得上時做（破損的不做）', () => {
    const a = arena(setup([ally([{ id: 'w2_judge', class: 'defense' }], [gun('x')])], [lace()]), [cs('w2_judge', 'defense', { guard: 1, on_overload: [RAM(1)] })])
    const u = a.a(1)
    breakOne(a.run(), u, undefined, 'w2_judge')
    u.pools.ram!.now = 5
    a.run().overload(u)
    expect(u.pools.ram!.now).toBe(0)
  })

  it('net.ram 的 pct：公式結果的幾 %（無條件進位），負的也一樣', () => {
    const a = arena(setup([ally([], [gun('x')])], [lace()]), [])
    const u = a.a(1)
    u.pools.ram!.now = 0
    u.pools.ram!.max = 20
    a.run().effects([{ op: 'net.ram', amount: 7, pct: 50, who: 'self' }], { user: u, source: SRC })
    expect(u.pools.ram!.now).toBe(4)
    a.run().effects([{ op: 'net.ram', amount: -7, pct: 50, who: 'self' }], { user: u, source: SRC })
    expect(u.pools.ram!.now).toBe(0)
    expect(a.k.battle.effectProblems([{ op: 'net.ram', amount: 1, pct: 0 }])).toEqual([expect.stringContaining('pct')])
  })

  it('start_status：開打時掛上（{ status, turns? } 也行）；用不上的（破損、檔位不夠）不掛；進階看檔位', () => {
    const C = [
      cs('w2_s1', 'defense', { guard: 1, start_status: ['w2_buff'], advanced: { start_status: [{ status: 'jam_tool', turns: 3 }] } }),
      cs('w2_s2', 'defense', { guard: 1, min_gear: 'deep', start_status: ['jam_defense'] }),
      cs('w2_s3', 'defense', { guard: 1, start_status: ['nope_status'] }),
    ]
    const a = arena(setup([ally([{ id: 'w2_s1', class: 'defense' }, { id: 'w2_s2', class: 'defense' }, { id: 'w2_s3', class: 'defense' }], [gun('x')], { ext: { net: NET({ sync: 'deep' }), deck: DECK([{ id: 'w2_s1', class: 'defense' }, { id: 'w2_s2', class: 'defense' }, { id: 'w2_s3', class: 'defense' }]) } })], [lace()]), C)
    expect(a.a(1).statuses.map((s) => s.id).sort()).toEqual(['jam_defense', 'jam_tool', 'w2_buff'])
    expect(a.a(1).statuses.find((s) => s.id === 'jam_tool')!.until).toMatchObject({ turns: 3 })
    const b = arena(setup([ally([{ id: 'w2_s1', class: 'defense' }, { id: 'w2_s2', class: 'defense' }], [gun('x')])], [lace()]), C)
    expect(b.a(1).statuses.map((s) => s.id)).toEqual(['w2_buff'])
    // 查不到的狀態：開打不丟錯，載入檢查的警告提醒
    expect(netcombatFeature.warnings!(b.k)).toEqual([expect.stringContaining('w2_s3 的 start_status 寫了 nope_status')])
  })

  it('on_activate 與構裝體武器的 area、do：啟動時做 on_activate；構裝體的武器帶 area；命中時做武器的 do', () => {
    const C = [
      cs('w2_body', 'body', {
        durability: 8, guard_bonus: 1, needs: [], on_activate: [RAM(4)], area: { cells: 3 },
        weapon: { name: '鐵拳', dice: 2, type: 'neural', ram: 1, range: [1, 5], do: [{ op: 'net.ram', amount: 2, who: 'self' }], area: { cells: 2 } },
      }),
    ]
    const a = arena(setup([ally([{ id: 'w2_body', class: 'body' }], [gun('x')], { skills: { sync: 2 } })], [lace(), lace(), lace()]), C)
    const u = a.a(1)
    u.pools.ram!.now = 0
    u.pools.ram!.max = 50
    const run = a.run()
    mountBody(run, u)
    expect(u.pools.ram!.now).toBe(4)
    expect(u.hull!.name).toBe('w2_body')
    const w = u.weapons[0]!
    expect(w.id).toBe('w2_body:weapon')
    expect(w.area).toEqual({ cells: 3 })
    u.pools.ram!.now = 0
    a.run().attack(u, a.f(2), { spend: 0, natural: 15, weapon: w })
    expect(u.pools.ram!.now).toBe(2)
  })
})

// ---- 六、屬性：unit_tags、area、jam_immune、vs_overlay ----

describe('unit_tags', () => {
  const C = [
    cs('w2_lock', 'defense', { guard: 1, unit_tags: ['breaker_first'], advanced: { unit_tags: ['no_pin'] } }),
    gunC('w2_wg', { unit_tags: ['w2_wield'] }),
    gunC('w2_other', {}),
  ]
  const mk = () => arena(setup([ally([{ id: 'w2_lock', class: 'defense' }, { id: 'w2_wg', class: 'weapon' }, { id: 'w2_other', class: 'weapon' }], [gun('w2_other'), gun('w2_wg')])], [lace()]), C)

  it('用得上的構裝給單位標籤；進階看檔位；破損、換武器、換檔之後重算', () => {
    const a = mk()
    const u = a.a(1)
    const run = a.run()
    expect(u.tags).toContain('breaker_first')
    expect(u.tags).not.toContain('no_pin')
    expect(u.tags).not.toContain('w2_wield')
    setGear(run, u, 'deep')
    expect(u.tags).toContain('no_pin')
    setGear(run, u, 'standard')
    expect(u.tags).not.toContain('no_pin')
    breakOne(run, u, undefined, 'w2_lock')
    expect(u.tags).not.toContain('breaker_first')
    fixOne(run, u, 'w2_lock')
    expect(u.tags).toContain('breaker_first')
    // 武器構裝的標籤要拿在手上（換拿之後，自己的回合開始時重算）
    u.wield = 1
    a.k.battle.emit('turn.start', { run, unit: u })
    expect(u.tags).toContain('w2_wield')
    u.wield = 0
    a.k.battle.emit('turn.start', { run, unit: u })
    expect(u.tags).not.toContain('w2_wield')
  })

  it('原本就有的標籤不被拿掉；沒有這個構裝的單位沒有多出標籤', () => {
    const a = arena(setup([ally([{ id: 'w2_lock', class: 'defense' }], [gun('x')], { tags: ['netrunner', 'breaker_first'] })], [lace()]), C)
    const u = a.a(1)
    breakOne(a.run(), u, undefined, 'w2_lock')
    expect(u.tags).toContain('breaker_first')
    expect(a.f(1).tags).not.toContain('breaker_first')
  })

  it('no_pin：釘不住（pinBlocks）', () => {
    const a = mk()
    const t = a.f(1)
    t.layers = t.layersMax
    expect(pinBlocks(1, t)).toEqual([])
    t.tags = [...t.tags, 'no_pin']
    expect(pinBlocks(1, t)).toEqual([expect.stringContaining('釘不住')])
  })

  it('no_sink:pleasure：快感不加沉溺，別種傷害照加（貞潔鎖）', () => {
    const a = arena(setup([ally([{ id: 'w2_lock', class: 'defense' }], [gun('x')])], [lace()]), [cs('w2_lock', 'defense', { guard: 1, unit_tags: ['no_sink:pleasure'] })])
    const u = a.a(1)
    expect(a.run().gainSink(u, 2, { type: 'pleasure' })).toBe(0)
    expect(u.sink).toBe(0)
    expect(a.run().gainSink(u, 2, { type: 'neural' })).toBeGreaterThan(0)
    expect(u.sink).toBeGreaterThan(0)
  })
})

describe('area、jam_immune、vs_overlay 蓋在武器上', () => {
  it('area：武器構裝寫的 area 蓋在武器上（取原型的與資料的大的）；進階、終極照檔位；沒寫 area 的構裝不碰別人給的', () => {
    const C = [gunC('w2_ar', { area: { cells: 2 }, ultimate: { area: { cells: 3 } } }), gunC('w2_none', { archetype: 'heavy' }), gunC('w2_patched', {})]
    const a = arena(setup([ally([{ id: 'w2_ar', class: 'weapon' }, { id: 'w2_none', class: 'weapon' }, { id: 'w2_patched', class: 'weapon' }], [gun('w2_ar'), gun('w2_none', { area: { cells: 2 } }), gun('w2_patched', { area: { cells: 3 } })])], [lace()]), C)
    const u = a.a(1)
    const run = a.run()
    const area = (i: number) => u.weapons[i]!.area
    expect(area(0)).toEqual({ cells: 2 })
    expect(area(1)).toEqual({ cells: 2 })
    expect(area(2)).toEqual({ cells: 3 })
    setGear(run, u, 'full')
    expect(area(0)).toEqual({ cells: 3 })
    setGear(run, u, 'standard')
    expect(area(0)).toEqual({ cells: 2 })
    expect(area(2)).toEqual({ cells: 3 })
  })

  /** 一擊（或打牆）打在遮蔽上的傷害：攔下 hurtCover 看傳進來的數。 */
  const coverHit = (a: Arena, how: 'attack' | 'wall'): number => {
    const run = fixDice(a.run(), [3, 3, 3, 3, 3, 3, 3, 3])
    const seen: number[] = []
    run.hurtCover = (_side, _slot, dmg) => void seen.push(dmg)
    if (how === 'attack') run.attack(a.a(1), a.f(1), { spend: 0, natural: 15 })
    else performAction(run, run.unit('a1'), a.k.battle.getAction('net_hit_wall')!, { side: 'foe', slot: 1 }, { action: 'net_hit_wall', target: { side: 'foe', slot: 1 } })
    return seen[0] ?? 0
  }
  const COVER = { ally: [0, 0, 0, 0], foe: [2, 2, 2, 2] }
  const mkOv = (o: Rec) => arena(setup([ally([{ id: 'w2_ov', class: 'weapon' }], [gun('w2_ov', { coverMult: 1, dice: 2 })])], [lace()], { cover: COVER }), [gunC('w2_ov', o)])

  it('vs_overlay 的 node：打人時目標那一格遮蔽吃的傷害乘上去；kinds 沒寫兩個都算；進階看檔位', () => {
    const base = coverHit(mkOv({}), 'attack')
    expect(base).toBeGreaterThan(0)
    const x2 = mkOv({ vs_overlay: { kinds: ['node'], cover_mult: 2 } })
    expect(coverHit(x2, 'attack')).toBe(base * 2)
    expect(x2.a(1).weapons[0]!.traits).toContain('node_mult:2')
    // 只寫 wall 的不影響打人
    expect(coverHit(mkOv({ vs_overlay: { kinds: ['wall'], cover_mult: 2 } }), 'attack')).toBe(base)
    expect(mkOv({ vs_overlay: { cover_mult: 3 } }).a(1).weapons[0]!.traits).toEqual(expect.arrayContaining(['node_mult:3', 'wall_mult:3']))
    // 進階：深檔以上才有
    const adv = mkOv({ advanced: { vs_overlay: { kinds: ['node'], cover_mult: 2 } } })
    expect(coverHit(adv, 'attack')).toBe(base)
    setGear(adv.run(), adv.a(1), 'deep')
    expect(coverHit(adv, 'attack')).toBe(base * 2)
  })

  it('vs_overlay 的 wall：打牆的倍率乘上去（只寫 node 的不影響打牆）', () => {
    const d1 = coverHit(mkOv({}), 'wall')
    expect(d1).toBeGreaterThan(0)
    expect(coverHit(mkOv({ vs_overlay: { kinds: ['wall'], cover_mult: 2 } }), 'wall')).toBe(d1 * 2)
    expect(coverHit(mkOv({ vs_overlay: { kinds: ['node'], cover_mult: 2 } }), 'wall')).toBe(d1)
  })

  it('jam_immune：武器被「停用武器」之後還能攻擊；沒寫的被擋；破損照舊', () => {
    const C = [gunC('w2_im', { jam_immune: true }), gunC('w2_no', {})]
    // 最後一件攻擊構裝不壞（fix-v015b R3），所以要看破損的那一次多帶一把
    const mk = (id: string, more: string[] = []) => {
      const ids = [id, ...more]
      const a = arena(setup([ally(ids.map((x) => ({ id: x, class: 'weapon' })), ids.map((x) => gun(x)))], [lace()]), C)
      turnTo(a, 'a1')
      a.run().applyStatus(a.a(1), 'jam_weapon')
      return a
    }
    expect(blocksOf(mk('w2_im'), 'net_attack')).toEqual([])
    expect(blocksOf(mk('w2_no'), 'net_attack')).toEqual([expect.stringContaining('干擾停用')])
    const b = mk('w2_im', ['w2_no'])
    breakOne(b.run(), b.a(1), undefined, 'w2_im')
    expect(blocksOf(b, 'net_attack')).toEqual([expect.stringContaining('破損')])
  })
})

// ---- 七、干擾（G1 jam_turns、jam_count）----

describe('jam_turns 與 jam_count', () => {
  const jamGun = (o: Rec = {}) => gunC('w2_jam', { type: 'jam', ...o })
  const shoot = (a: Arena, tags: string[]) => a.run().attack(a.a(1), a.f(1), { spend: 0, natural: 15, tags })
  const mk = (o: Rec = {}) => arena(setup([ally([{ id: 'w2_jam', class: 'weapon' }], [gun('w2_jam', { traits: ['jam'] })])], [lace()]), [jamGun(o)])

  it('沒寫停用一回合；jam_turns 讓它停用幾個回合；進階看檔位', () => {
    const a = mk()
    shoot(a, ['jam:tool'])
    expect(a.f(1).statuses.find((s) => s.id === 'jam_tool')!.until).toMatchObject({ turns: 1 })
    const b = mk({ jam_turns: 2 })
    shoot(b, ['jam:tool'])
    expect(b.f(1).statuses.find((s) => s.id === 'jam_tool')!.until).toMatchObject({ turns: 2 })
    const c = mk({ advanced: { jam_turns: 3 } })
    shoot(c, ['jam:tool'])
    expect(c.f(1).statuses.find((s) => s.id === 'jam_tool')!.until).toMatchObject({ turns: 1 })
    setGear(c.run(), c.a(1), 'deep')
    c.f(1).statuses = []
    shoot(c, ['jam:tool'])
    expect(c.f(1).statuses.find((s) => s.id === 'jam_tool')!.until).toMatchObject({ turns: 3 })
  })

  it('jam_count：一次停用好幾類（標籤裡寫幾類停幾類，最多 count 類；沒寫只停第一類）', () => {
    const one = mk()
    shoot(one, ['jam:tool', 'jam:defense'])
    expect(one.f(1).statuses.map((s) => s.id)).toEqual(['jam_tool'])
    const two = mk({ jam_count: 2 })
    shoot(two, ['jam:tool', 'jam:defense', 'jam:weapon'])
    expect(two.f(1).statuses.map((s) => s.id).sort()).toEqual(['jam_defense', 'jam_tool'])
    const none = mk({ jam_count: 2 })
    shoot(none, [])
    expect(none.f(1).statuses.map((s) => s.id)).toEqual(['jam_weapon'])
  })
})

// ---- 八、net.pin auto ----

describe('net.pin { auto: true }', () => {
  const mk = () => {
    const a = arena(setup([ally([], [gun('x')])], [lace()]), [])
    const t = a.f(1)
    t.layers = t.layersMax
    return a
  }
  const pin = (a: Arena, e: Rec, dice: number[]): boolean => {
    const run = fixDice(a.run(), dice)
    return !!run.effects([{ op: 'net.pin', who: 'target', ...e }], { user: a.a(1), target: { unit: 'f1' }, source: SRC }).ok
  }

  it('auto 不擲檢定（沒有骰面可擲也成功）；餘韻沒滿、不在近身、no_pin 的照舊釘不住', () => {
    expect(pin(mk(), { auto: true }, [])).toBe(true)
    const full = mk()
    pin(full, { auto: true }, [])
    expect(full.f(1).out).toBe('pinned')
    const low = mk()
    low.f(1).layers = 0
    expect(pin(low, { auto: true }, [])).toBe(false)
    const far = mk()
    far.f(1).slot = 2
    expect(pin(far, { auto: true }, [])).toBe(false)
    const np = mk()
    np.f(1).tags = [...np.f(1).tags, 'no_pin']
    expect(pin(np, { auto: true }, [])).toBe(false)
  })

  it('不寫 auto 還是要擲檢定；格式檢查 auto 要是布林值', () => {
    const a = mk()
    expect(() => pin(a, {}, [])).toThrow(/骰面用完了/)
    expect(a.k.battle.effectProblems([{ op: 'net.pin', auto: 1 }])).toEqual([expect.stringContaining('auto 要是布林值')])
    expect(a.k.battle.effectProblems([{ op: 'net.pin', auto: true }])).toEqual([])
  })
})

// ---- 九、貞潔狀態（chaste）----

describe('貞潔鎖：chaste 狀態（no_tags）', () => {
  it('帶著 chaste 的人不能做標籤是 pleasure、tease 的行動（技能的 action_tags 會變成行動的標籤），別的行動照做；沒有狀態都做得了', () => {
    const a = arena(setup([ally([{ id: 'w2_lock', class: 'defense' }], [gun('x')])], [lace()]), [cs('w2_lock', 'defense', { guard: 1, start_status: ['chaste'] })])
    turnTo(a, 'a1')
    expect(a.a(1).statuses.map((s) => s.id)).toEqual(['chaste'])
    expect(blocksOf(a, 'w2_pleasure')).toEqual([expect.stringContaining('貞潔')])
    expect(blocksOf(a, 'w2_tease')).toEqual([expect.stringContaining('貞潔')])
    expect(blocksOf(a, 'w2_plain')).toEqual([])
    const free = arena(setup([ally([], [gun('x')])], [lace()]), [])
    turnTo(free, 'a1')
    expect(blocksOf(free, 'w2_pleasure')).toEqual([])
  })
})

// ---- 十、和 features/deck 一起：角色帶著構裝進場 ----

describe('角色帶構裝進場（features/deck 的 loadout）', () => {
  it('武器的 min_gear、area、jam_immune、vs_overlay 與防護的 unit_tags、start_status 都在開打時就位；進階跟著換檔', () => {
    const construct = [
      gunC('w2_real', { archetype: 'rifle', min_gear: 'deep', area: { cells: 2 }, jam_immune: true, vs_overlay: { kinds: ['wall'], cover_mult: 2 }, ultimate: { area: { cells: 3 } } }),
      cs('w2_real_lock', 'defense', { guard: 2, unit_tags: ['no_pin'], start_status: ['chaste'] }),
    ]
    const t = makeGame({
      features: [characterFeature, deckFeature, netcombatFeature, combatFeature], content: [pack(construct, { deck: [{ id: 'dk_ii', name: '二級甲板', desc: '二級甲板。', grade: 2, slots: 6, firewall: 12, legal: 'free', ram: { max: 2, regen: 1 } }] })], seed: 11,
      pc: { attrs: { reflex: 14, body: 12, charm: 12, resolve: 13, intellect: 12 }, skills: { firearms: 2, sync: 3 }, ext: { bridge: { sensitivity: 40 } } },
      patch: { inventory: [{ id: 'dk_ii', qty: 1, data: { uid: 'D1' } }, { id: 'w2_real', qty: 1 }, { id: 'w2_real_lock', qty: 1 }] as never },
    })
    const g = t.game
    g.commit(wearDeck(g.k, g.state, 'pc', 'D1'))
    for (const item of ['w2_real', 'w2_real_lock']) g.commit(installDraft(g.k, g.state, 'pc', item))
    g.startBattle({ ...BATTLE_SETUPS.net(), allies: [{ from: 'actor', id: 'pc' }], foes: [raw(lace())] } as never)
    const u = g.battle!.units.a1!
    const w = u.weapons[0]!
    expect(w.id).toBe('w2_real')
    expect(w.area).toEqual({ cells: 2 })
    expect(w.traits).toEqual(expect.arrayContaining(['min_gear:deep', 'jam_immune', 'wall_mult:2']))
    expect(u.tags).toContain('no_pin')
    expect(u.statuses.map((s) => s.id)).toEqual(['chaste'])
    // 深檔還是 2 格，全檔（終極）變 3 格
    const run = new BattleRun(g.k, g.state, g.battle!)
    setGear(run, u, 'deep')
    expect(w.area).toEqual({ cells: 2 })
    setGear(run, u, 'full')
    expect(w.area).toEqual({ cells: 3 })
  })
})
