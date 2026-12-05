// 驗收測試：dev/work/M7-skill-mech-a.md（不變式 2589～2608；dev/adr/0058）。
// AUDIT-skills 第 7 節的戰鬥判定能力 K1～K21（K18、K26 做不了，見工單）、K31 的核對；IMP-28 IP2、IP3（K9、K10、開震動）；DOC-NL-1 NL1-3、NL1-6。
// 內容一律是測試自帶的最小假資料（狀態、技能、物品、設計圖）；偶像的共鳴用 tests/fixtures/skills 的偶像樹。骰面用 fixDice 釘死。

import { describe, expect, it } from 'vitest'
import type { BattleInput, BattleSetup, BattleUnit, Condition, ContentPack, Feature, ItemStack, Kernel, TimelineBeat } from '../../src'
import { BattleRun, OVERLOADS, OVERLOAD_ROUND, STATUS_TRIGGERS, STATUS_UNTILS, advance, clone, coverBaseLevel, coverLevel, createKernel, cutUntil, losingTurn, overloadedIn, performAction, readyFeatures, setupBattle } from '../../src'
import { abilitiesFeature } from '../../src/features/abilities'
import { needsBlocks, whenBlocks } from '../../src/features/abilities/conditions'
import { FEATURE_MOD_KINDS } from '../../src/features/abilities/types'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { gearFeature } from '../../src/features/gear'
import { hackFeature } from '../../src/features/hack'
import { lewdFeature } from '../../src/features/lewd'
import { BODY_ACTION, breakOne, netcombatFeature, pinBlocks, pinDc, pinUnit } from '../../src/features/netcombat'
import { MARK_TOKENS } from '../../src/features/netcombat/admin'
import { DEFAULT_BODY_RULES } from '../../src/features/netcombat/model'
import { shiftLimit } from '../../src/features/netcombat/sync'
import { nightclassFeature } from '../../src/features/nightclass'
import { sceneFeature } from '../../src/features/scene'
import { VS_CONDS, withVs } from '../../src/features/scene/skills'
import { summonsFeature } from '../../src/features/summons'
import { fixDice, laceUnit, makeActor, makeGame, makeState, netAvatar } from '../../src/testkit'
import { NET_TREES_B, netPack } from '../fixtures/skills'
import { TEST_STATUSES, arena, duel, foe, one } from '../helpers/battle'
import type { Arena } from '../helpers/battle'

type Rec = Record<string, any>

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const MA_STATUSES: Rec[] = [
  // 看錯人囉的鏡像（K3）：下一次被敵人攻擊就用掉；沒打中就回敬 3 點感載
  { id: 'tst_mirror', name: '鏡像', desc: '下一次被攻擊沒打中就回敬一下。', until: 'next_attacked', kind: 'buff', on_missed: [{ op: 'load', amount: 3, exact: true, who: 'attacker' }] },
  // 兩次的鏡像（M7-small-8、MA14）：on_missed 寫 charges，沒打中也算一次
  { id: 'tst_mirror2', name: '雙鏡', desc: '被攻擊沒打中就回敬一下，兩次。', until: 'battle_end', kind: 'buff', charges: 2, on_missed: [{ op: 'load', amount: 3, exact: true, who: 'attacker' }] },
  // 傀儡（K5）：下一次單點攻擊改打 aim
  { id: 'tst_puppet', name: '傀儡', desc: '下一次攻擊改打指定的人。', until: 'next_attack', kind: 'debuff', hijack: true },
  // 精英被重創時用（combat 的 wounds）
  { id: 'limb_hurt', name: '肢體受創', desc: '那隻手或腳的檢定 −2，到戰鬥結束。', mods: { hit: -2 }, until: 'battle_end', kind: 'wound' },
]
const EXTRA_STATUSES: Rec[] = [
  { id: 'focused', name: '被集火', desc: '被集火：全隊打他命中 +1。', mods: { hit_against: 1 }, until: 'source_turn_start', turns: 1, kind: 'mark' },
  { id: 'pacified', name: '被安撫', desc: '被安撫：這個回合不攻擊。', until: 'own_turn_end', turns: 1, kind: 'control' },
  { id: 'drowsy', name: '昏沉', desc: '昏沉：下個回合行動點 −1。', turn_start: { ap: -1 }, once: true, until: 'battle_end', kind: 'debuff' },
  ...(['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: `一類構裝（${s}）被干擾，停用一回合。`, until: 'own_turn_end', turns: 1, kind: 'debuff' })),
]
const SKILLS = [
  { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' }, { id: 'brawl', name: '格鬥', attr: 'body', desc: '格鬥。' },
  { id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' }, { id: 'sync', name: '同步', attr: 'resolve', desc: '同步。' },
  { id: 'composure', name: '定力', attr: 'resolve', desc: '定力。' }, { id: 'seduce', name: '誘惑', attr: 'charm', desc: '誘惑。' },
  { id: 'negotiate', name: '交涉', attr: 'charm', desc: '交涉。' }, { id: 'perform', name: '表演', attr: 'charm', desc: '表演。' },
]
const ITEMS = [{ id: 'it_ma_tie', name: '束帶', desc: '束帶。', category: 'consumable', grade: 1, size: 1, legal: 'free', tags: ['restraint'] }]

const TREE = { id: 'tma', name: '測試', tree: '測試樹', category: 'meat', signature: 'sk_ma_root', domains: { meat: 'strong', net: 'strong', opinion: 'none' }, resonance: [] }
const sk = (id: string, more: Rec = {}): Rec => ({
  id, name: id, path: 'tma', category: 'meat', tier: 1, layer: id === 'sk_ma_root' ? 'signature' : 'front', kind: 'active', cap: 1, xp: 20, cells: 1,
  ...(id === 'sk_ma_root' ? {} : { after: 'sk_ma_root' }), text: `${id}。`, net: null, opinion: null, ...more,
})
const TAKE_FREE = { ap: 0 }
const ABILITIES: Rec[] = [
  // K20：縫合手（除錯是手術刀的 id）
  sk('sk_ma_root', { use: { ap: 1 }, meat: { target: 'self', do: [{ op: 'heal', amount: 1 }] } }),
  sk('sk_ma_heal2', { use: { ap: 1, per_turn: 3 }, meat: { target: 'self', do: [{ op: 'heal', amount: 1 }] } }),
  sk('sk_ma_suture', { kind: 'passive', meat: { mods: [{ kind: 'heal_dealt', value: 3, tags: ['sk_ma_root'] }] } }),
  // K21：媚態（你造成的快感傷害 +N）
  sk('sk_ma_charm', { kind: 'passive', meat: { mods: [{ kind: 'dealt_bonus', value: 2, tags: ['pleasure'] }] } }),
  // 開震動：快感的那一下 −8
  sk('sk_ma_vibe', { kind: 'reaction', use: TAKE_FREE, meat: { trigger: { on: 'damaged', who: 'self', type: 'pleasure' }, react: { damage: -8 } } }),
  // K3：沒打中之後回敬
  sk('sk_ma_miss', { kind: 'reaction', use: TAKE_FREE, meat: { trigger: { on: 'attacked', who: 'self' }, react: { on_miss: [{ op: 'load', amount: 4, exact: true, who: 'attacker' }] } } }),
  // K4：被攻擊時對方劣勢
  sk('sk_ma_dodge', { kind: 'reaction', use: TAKE_FREE, meat: { trigger: { on: 'attacked', who: 'self' }, react: { adv: -1 } } }),
  // K9：抵抗勸降與制伏 +3（我很清醒）
  sk('sk_ma_resist', { kind: 'passive', meat: { mods: [{ kind: 'resist', value: 3, tags_any: ['subdue', 'persuade'] }] } }),
  // K10：牽著走（DATA 3.1 的範例）
  sk('sk_ma_leash', { use: { ap: 1 }, meat: { target: 'enemy', needs: { overloaded: 'battle' }, do: [{ op: 'subdue', bonus: 4 }] } }),
  // K11、K12、K10（對手）：修正的 when
  sk('sk_ma_watch', { kind: 'passive', meat: { mods: [{ kind: 'hit', value: 1, when: { other_attacked_me: true } }, { kind: 'damage', value: 1, when: { other_tag: 'lace:' } }, { kind: 'evade', value: 1, when: { other_overloaded: 'battle' } }] } }),
  // K14：這一回合同一組（沒有組寫技能 id）用到第二次
  sk('sk_ma_twice', { kind: 'passive', meat: { mods: [{ kind: 'hit', value: 2, when: { turn_use: { group: 'sk_ma_heal2', min: 2 } } }] } }),
  // K13：代理（一份：一個人用掉，大家的都結束）；K3：到下一次被攻擊的 buff
  sk('sk_ma_proxy', {
    use: { ap: 1 },
    meat: {
      target: 'ally',
      do: [
        { op: 'buff', who: 'self', id: 'proxy', name: '代理', until: 'next_attack', shared: true, mods: [{ kind: 'hit', value: 2 }] },
        { op: 'buff', who: 'target', id: 'proxy', name: '代理', until: 'next_attack', shared: true, mods: [{ kind: 'hit', value: 2 }] },
      ],
    },
  }),
  sk('sk_ma_solo', { use: { ap: 1 }, meat: { target: 'ally', do: [{ op: 'buff', who: 'self', id: 'solo', name: '各自', until: 'next_attack', mods: [{ kind: 'hit', value: 1 }] }, { op: 'buff', who: 'target', id: 'solo', name: '各自', until: 'next_attack', mods: [{ kind: 'hit', value: 1 }] }] } }),
  sk('sk_ma_guarded', { use: { ap: 1 }, meat: { target: 'self', do: [{ op: 'buff', id: 'guarded', name: '擋一下', until: 'next_attacked', mods: [{ kind: 'evade', value: 3 }] }] } }),
  // K15：護航編隊（只在第一回合）
  sk('sk_ma_escort', { kind: 'stance', use: TAKE_FREE, meat: { stance_rounds: 1, mods: [{ kind: 'evade', value: 2 }], do_off: [{ op: 'heal', amount: 2, who: 'self' }] } }),
  // K16：安可、絕唱（開關時選人）
  sk('sk_ma_song', {
    kind: 'stance', use: TAKE_FREE,
    meat: {
      stance_picks: { on: [{ key: 'mate', label: '給誰', kind: 'ally' }], off: [{ key: 'foe', label: '灌給誰', kind: 'foe', required: true }] },
      do_on: [{ op: 'ap', amount: 1, over_cap: true, who: 'pick:mate' }], do_off: [{ op: 'load', amount: 5, exact: true, who: 'pick:foe' }],
    },
  }),
  sk('sk_ma_once', { use: { ap: 1 }, meat: { target: 'self', do: [{ op: 'branch', once: 'first', do: [{ op: 'heal', amount: 5 }], else: [{ op: 'heal', amount: 1 }] }] } }),
  // K7：還不准睡（兩欄都寫，現實欄不會拔線）
  sk('sk_ma_awake', { kind: 'reaction', use: TAKE_FREE, meat: { trigger: { on: 'out_before', who: 'ally' }, react: { jack_out: true } }, net: { trigger: { on: 'out_before', who: 'ally' }, react: { jack_out: true } } }),
]
const STATUS_PACK: ContentPack = { id: 'ma_status', content: { battle_status: [...TEST_STATUSES, ...MA_STATUSES], item: ITEMS } } as unknown as ContentPack
const ABILITY_PACK: ContentPack = { id: 'ma_ability', content: { path: [TREE], ability: ABILITIES } } as unknown as ContentPack
const SRC = { kind: 'ability' as const, id: 'sk_ma_root', name: '測試' }

/** 測試自己的修正：照單位的標籤回答核心的幾種新修正。 */
const MODS: Feature = {
  id: 'ma_mods',
  install(k) {
    k.battle.modifier('ma_mods', (q) => {
      const has = (t: string): boolean => q.unit.tags.includes(t)
      switch (q.kind) {
        case 'resist': return has('t.resist') ? [{ label: '測試抵抗', value: 2 }] : []
        case 'hit_adv': return has('t.adv') ? [{ label: '測試優勢', value: 1 }] : []
        case 'hit_adv_against': return has('t.blur') ? [{ label: '測試劣勢', value: -1 }] : []
        case 'cover_taken_pct': return has('t.wall') ? [{ label: '值機', value: -50 }] : []
        case 'no_tether': return has('t.backup') ? [{ label: '備份', value: 1 }] : []
        case 'wound_grade': return has('t.surgeon') && q.tags.includes('net_break') ? [{ label: '主刀', value: -1 }] : []
        default: return []
      }
    })
  },
}

// ===================================================================================================================
// 現實的場地：a1、a2 對 f1、f2（先攻固定）
// ===================================================================================================================

const quiet = { ap: { now: 0, max: 0, regen: 0 } }
const me = (equipped: string[], i: number, o: Rec = {}) =>
  one({ weapon: 'pistol', armor: 0, ...quiet, initBonus: 500 - i * 100, quick: [{ item: 'it_ma_tie', qty: 2 }], ext: { abilities: { equipped, tiers: { tma: 1 } } }, ...o } as never, i)
const them = (i: number, o: Rec = {}) => foe('minion', { armor: 0, evade: 10, hp: { now: 100, max: 100 }, dmgMult: { hp: 1, load: 1 }, initBonus: 200 - i * 50, ...quiet, ...o } as never)
interface WorldOpts { cover?: { ally: number[]; foe: number[] }; a1?: Rec; a2?: Rec; f1?: Rec; f2?: Rec }
function world(eq1: string[] = [], eq2: string[] = [], o: WorldOpts = {}): Arena {
  return arena(duel([me(eq1, 1, o.a1), me(eq2, 2, o.a2)], [them(1, o.f1), them(2, o.f2)], o.cover), [combatFeature, abilitiesFeature, MODS], (k) => {
    k.content.loadPack(STATUS_PACK)
    k.content.loadPack(ABILITY_PACK)
    readyFeatures(k)
  })
}
/** 骰面：先給的幾顆，後面全是 4（傷害骰 4 點、手槍的遮蔽倍率 0.25 剛好整除）。 */
const dice = (...v: number[]): number[] => [...v, ...Array(400).fill(4)]
const act = (a: Arena, id: string) => a.k.battle.getAction(id)!
const use = (a: Arena, run: BattleRun, u: BattleUnit, id: string, target: string | null = null, input: Partial<BattleInput> = {}): void => {
  act(a, id).run(run, u, target ? { unit: target } : null, { action: id, ...input })
}
const ids = (u: BattleUnit): string[] => u.statuses.map((s) => s.id)
const buffIds = (u: BattleUnit): string[] => (((u.ext.abilities as Rec | undefined)?.buffs as Array<{ id: string }> | undefined) ?? []).map((b) => b.id)
const hitBeat = (beats: readonly TimelineBeat[]): TimelineBeat => beats.find((b) => b.tag === 'hit' || b.tag === 'miss' || b.tag === 'crit')!
const lastRoll = (beats: readonly TimelineBeat[], word: string) => [...beats].reverse().find((b) => b.roll && b.text.includes(word))!.roll!
const sum = (parts: Array<{ value: number }>): number => parts.reduce((s, p) => s + p.value, 0)
const toRound = (run: BattleRun, round: number): void => {
  for (let i = 0; i < 40 && run.battle.round < round; i++) advance(run)
  expect(run.battle.round).toBe(round)
}
const fmt = (k: Kernel, entry: Rec): string => k.content.validate('ability', [entry]).join('\n')

// ===================================================================================================================
// 內海的場地（netcombat 與偶像樹）
// ===================================================================================================================

const NET_BASE: Feature[] = [combatFeature, deckFeature, netcombatFeature, hackFeature, summonsFeature, abilitiesFeature, MODS]
const NET_RULES: ContentPack = { id: 'ma_net_rules', content: { skill: SKILLS, battle_status: [...TEST_STATUSES, ...EXTRA_STATUSES, ...MA_STATUSES], item: ITEMS } } as unknown as ContentPack
const NETX = (o: Rec = {}) => ({ sync: 'standard', sync_max: 'full', broken: [] as string[], ...o })
const DECK = () => ({ grade: 2, firewall: 12, slots: [] as string[], constructs: [] as unknown[] })
const avatar = (i: number, tiers: Record<string, number>, equipped: string[], o: Rec = {}) => {
  const { ext, ...rest } = o
  return netAvatar(i, 1, { ap: { now: 20, max: 20, regen: 3 }, skills: { interface: 4, composure: 2, seduce: 2, negotiate: 2, perform: 2 }, ext: { abilities: { equipped, tiers }, net: NETX(), deck: DECK(), ...(ext ?? {}) }, ...rest } as never)
}
const lace = (o: Rec = {}) => laceUnit('minion', 1, { evade: 0, ap: { now: 0, max: 0, regen: 0 }, ext: { net: NETX(), deck: DECK() }, ...o } as never)
const rawU = (u: unknown) => ({ from: 'unit', unit: u as Rec })
function netWorld(allies: unknown[], foes: unknown[], more: Partial<BattleSetup> = {}): Arena {
  const k = createKernel(NET_BASE)
  k.content.loadPack(NET_RULES)
  k.content.loadPack(netPack([NET_TREES_B.idol!], 'ma_idol') as unknown as ContentPack)
  k.content.loadPack(ABILITY_PACK)
  readyFeatures(k)
  const state = makeState()
  const setup = { mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: allies.map(rawU), foes: foes.map(rawU), field: { trace: 20 }, origin: { escapable: true }, ...more } as BattleSetup
  const battle = clone(setupBattle(k, state, setup).battle)
  state.battle = battle
  return {
    k, state, battle,
    run: (d) => (d ? fixDice(new BattleRun(k, state, battle), d) : new BattleRun(k, state, battle)),
    ally: (i) => battle.units[`a${i}`]!,
    foe: (i) => battle.units[`f${i}`]!,
  }
}
const mine = (i: number, equipped: string[] = [], o: Rec = {}) => avatar(i, { tma: 1 }, equipped, o)
const turnTo = (a: Arena, id: string): BattleUnit => {
  const b = a.battle
  b.turn = b.order.indexOf(id)
  const u = b.units[id]!
  u.ap.now = u.ap.max
  u.control = 'player'
  return u
}
function doAct(a: Arena, who: string, input: BattleInput): TimelineBeat[] {
  const run = a.run(dice())
  performAction(run, run.unit(who), a.k.battle.getAction(input.action)!, input.target ?? null, input)
  run.settle()
  return run.beats
}
const setGear = (u: BattleUnit, gear: string): void => {
  u.tags = [...u.tags.filter((t) => !t.startsWith('sync:')), `sync:${gear}`]
  ;(u.ext.net as Rec).sync = gear
}
const I = (name: string): string => `sk_idol_${name}`
const LINK = `${I('cheer_on')}.link`

// ===================================================================================================================
// 2589 遮蔽：倍率再乘、暫時升降、一次兩格（K1、K2）
// ===================================================================================================================

describe('2589 遮蔽：cover_mult、cover 的 rounds 與 also（K1、K2）', () => {
  const coverHits = (run: BattleRun): number[] => run.beats.filter((b) => b.tag === 'cover.hit').map((b) => b.data!.amount as number)

  it('「2589」attack 的 cover_mult：打在遮蔽上的傷害是武器的倍率再乘（破冰 ×2）', () => {
    const once = (mult?: number): number[] => {
      const a = world([], [], { cover: { ally: [0, 0, 0, 0], foe: [2, 2, 0, 0] } })
      const run = a.run(dice(15))
      run.effects([{ op: 'attack', ...(mult ? { cover_mult: mult } : {}) }], { user: a.ally(1), target: { unit: 'f1' }, source: SRC })
      return coverHits(run)
    }
    const base = once()
    expect(base).toHaveLength(1)
    expect(base[0]).toBeGreaterThan(0)
    expect(once(2)).toEqual([base[0]! * 2])
  })

  it('「2589」cover 的 rounds：暫時升一級（本身的級數不動），到第 rounds 輪結束拿掉；also 再做選的相鄰一格', () => {
    const a = world()
    const run = a.run(dice())
    const [c1, c2, , c4] = a.battle.cover.ally
    run.effects([{ op: 'cover', levels: 1, rounds: 2, also: 'also' }], { user: a.ally(1), target: { unit: 'a1' }, source: SRC, pick: { also: 2 } })
    expect(c1!.level).toBe(0)
    expect(coverBaseLevel(c1!)).toBe(0)
    expect(coverLevel(c1!)).toBe(1)
    expect(c1!.shift).toEqual({ levels: 1, until: 2 })
    expect(coverLevel(c2!)).toBe(1)
    expect(run.beats.some((b) => b.tag === 'field' && b.data?.kind === 'shift')).toBe(true)
    // 選的不相鄰：只做目標那一格
    const b = world()
    const runB = b.run(dice())
    runB.effects([{ op: 'cover', levels: 1, rounds: 1, also: 'also' }], { user: b.ally(2), target: { unit: 'a2' }, source: SRC, pick: { also: 4 } })
    expect(b.battle.cover.ally[3]!.shift).toBeUndefined()
    expect(coverLevel(b.battle.cover.ally[1]!)).toBe(1)
    expect(c4!.shift).toBeUndefined()
    // 第 2 輪結束時恢復原狀
    toRound(run, 2)
    expect(coverLevel(c1!)).toBe(1)
    toRound(run, 3)
    expect(c1!.shift).toBeUndefined()
    expect(coverLevel(c1!)).toBe(0)
    expect(run.beats.some((x) => x.data?.kind === 'unshift')).toBe(true)
  })

  it('「2589」cover 的 rounds 降級（灌流的節點干擾 −2 一回合）：這一輪算暴露，本身的掩體與耐久不動', () => {
    const a = world([], [], { cover: { ally: [0, 0, 0, 0], foe: [2, 0, 0, 0] } })
    const run = a.run(dice())
    const c = a.battle.cover.foe[0]!
    const hp = c.hp
    run.effects([{ op: 'cover', levels: -2, rounds: 1 }], { user: a.ally(1), target: { unit: 'f1' }, source: SRC })
    expect(coverLevel(c)).toBe(0)
    expect(c.level).toBe(2)
    expect(c.hp).toBe(hp)
    expect(c.shift).toEqual({ levels: -2, until: 1 })
  })
})

// ===================================================================================================================
// 2590 造的人與 cover_taken_pct（K2：值機）
// ===================================================================================================================

describe('2590 遮蔽記造的人；cover_taken_pct（K2）', () => {
  it('「2590」效果 cover 升起來的格子記做的人；那一格受傷時照他的 cover_taken_pct 乘（−50 減半）；別人造的照吃', () => {
    const a = world([], [], { a1: { tags: ['t.wall'] } })
    const run = a.run(dice())
    run.effects([{ op: 'cover', levels: 2 }], { user: a.ally(1), target: { unit: 'a1' }, source: SRC })
    expect(a.battle.cover.ally[0]!.by).toBe('a1')
    run.hurtCover('ally', 1, 10, a.foe(1))
    expect(run.beats.filter((b) => b.tag === 'cover.hit').at(-1)!.data!.amount).toBe(5)
    run.raiseCover('ally', 2, 2, undefined, undefined, a.ally(2))
    expect(a.battle.cover.ally[1]!.by).toBe('a2')
    run.hurtCover('ally', 2, 10, a.foe(1))
    expect(run.beats.filter((b) => b.tag === 'cover.hit').at(-1)!.data!.amount).toBe(10)
    // 沒帶 by 保留原本的；拆成暴露清掉
    run.raiseCover('ally', 1, 0)
    expect(a.battle.cover.ally[0]!.by).toBe('a1')
    run.lowerCover('ally', 1, 2)
    expect(a.battle.cover.ally[0]!.by).toBeUndefined()
  })
})

// ===================================================================================================================
// 2591 斷路 net.cut（K1）
// ===================================================================================================================

describe('2591 效果 net.cut（K1：改寫地形、封鎖）', () => {
  it('「2591」目標那一格斷路 rounds 輪（沒寫是這一輪）；row 是整排；目標可以是格子；長的留著', () => {
    const a = netWorld([mine(1)], [lace(), lace()])
    const run = a.run(dice())
    run.effects([{ op: 'net.cut', rounds: 2 }], { user: a.ally(1), target: { unit: 'f1' }, source: SRC })
    expect(cutUntil(a.battle, 'foe', 1)).toBe(2)
    expect(cutUntil(a.battle, 'foe', 2)).toBeUndefined()
    run.effects([{ op: 'net.cut' }], { user: a.ally(1), target: { side: 'foe', slot: 3 }, source: SRC })
    expect(cutUntil(a.battle, 'foe', 3)).toBe(1)
    run.effects([{ op: 'net.cut', row: true }], { user: a.ally(1), target: { unit: 'f2' }, source: SRC })
    expect([1, 2, 3, 4].map((s) => cutUntil(a.battle, 'foe', s))).toEqual([2, 1, 1, 1])
    expect(cutUntil(a.battle, 'ally', 1)).toBeUndefined()
  })

  it('「2591」格式：rounds 是 1 以上的整數、row 只能 true、不認得的欄位擋下', () => {
    const a = netWorld([mine(1)], [lace()])
    expect(a.k.battle.effectProblems([{ op: 'net.cut', rounds: 2, row: true }])).toEqual([])
    expect(a.k.battle.effectProblems([{ op: 'net.cut', rounds: 0 }]).join()).toContain('rounds')
    expect(a.k.battle.effectProblems([{ op: 'net.cut', row: false }]).join()).toContain('row')
    expect(a.k.battle.effectProblems([{ op: 'net.cut', slot: 2 }]).join()).toContain('slot')
    expect(a.k.battle.effectProblems([{ op: 'net.untether' }])).toEqual([])
    expect(a.k.battle.effectProblems([{ op: 'net.untether', rounds: 1 }]).join()).toContain('rounds')
  })
})

// ===================================================================================================================
// 2592 命中的優勢與劣勢（K4）
// ===================================================================================================================

describe('2592 命中的優勢與劣勢（K4：看錯人囉）', () => {
  it('「2592」attack 的 adv：正的擲兩次取高、負的取低；命中那一拍帶 rolls 與 adv', () => {
    const a = world()
    const run = a.run(dice(3, 17))
    run.effects([{ op: 'attack', adv: 1 }], { user: a.ally(1), target: { unit: 'f1' }, source: SRC })
    expect(hitBeat(run.beats).data).toMatchObject({ natural: 17, rolls: [3, 17], adv: 1 })
    const b = world()
    const runB = b.run(dice(3, 17))
    runB.effects([{ op: 'attack', adv: -1 }], { user: b.ally(1), target: { unit: 'f1' }, source: SRC })
    expect(hitBeat(runB.beats).data).toMatchObject({ natural: 3, rolls: [3, 17], adv: -1 })
  })

  it('「2592」修正 hit_adv（攻擊的人）與 hit_adv_against（被打的人）加起來只看正負；抵銷成 0 只擲一次；命中率照 1−(1−p)² 與 p²', () => {
    const a = world([], [], { a1: { tags: ['t.adv'] }, f1: { tags: ['t.blur'] } })
    const run = a.run(dice(12))
    run.attack(a.ally(1), a.foe(1))
    expect(hitBeat(run.beats).data).toMatchObject({ natural: 12 })
    expect(hitBeat(run.beats).data).not.toHaveProperty('rolls')
    const runB = a.run(dice(5, 9))
    runB.attack(a.ally(1), a.foe(2))
    expect(hitBeat(runB.beats).data).toMatchObject({ natural: 9, rolls: [5, 9], adv: 1 })
    // 命中率
    const v = a.run()
    const p = v.hitChance(a.ally(2), a.foe(2))
    const q = p / 100
    const clamp = (x: number) => Math.max(5, Math.min(95, x))
    expect(v.hitChance(a.ally(2), a.foe(2), undefined, { adv: 1 })).toBe(clamp(Math.round((1 - (1 - q) * (1 - q)) * 100)))
    expect(v.hitChance(a.ally(2), a.foe(2), undefined, { adv: -1 })).toBe(clamp(Math.round(q * q * 100)))
    // 被打的人的 hit_adv_against −1：和 adv −1 一樣取低；再給 adv +1 抵銷成照常
    expect(v.hitChance(a.ally(2), a.foe(1))).toBe(clamp(Math.round(q * q * 100)))
    expect(v.hitChance(a.ally(2), a.foe(1), undefined, { adv: 1 })).toBe(p)
  })

  it('「2592」反應的 adv：被攻擊時給攻擊的人劣勢（−1 取低）', () => {
    const a = world([], ['sk_ma_dodge'])
    const run = a.run(dice(17, 3))
    run.attack(a.foe(1), a.ally(2))
    expect(hitBeat(run.beats).data).toMatchObject({ natural: 3, rolls: [17, 3], adv: -1 })
  })
})

// ===================================================================================================================
// 2593 被攻擊沒打中之後、到下一次被攻擊（K3）
// ===================================================================================================================

describe('2593 on_missed、until next_attacked、反應的 on_miss（K3：非請勿看、看錯人囉）', () => {
  it('「2593」狀態 on_missed：沒打中才回敬（做的人是帶著的人、attacker 是打他的人）；next_attacked 不管中不中，被敵人打一次就用掉', () => {
    const a = world([], [], { a1: { evade: 100 } })
    const run = a.run(dice(5))
    run.applyStatus(a.ally(1), 'tst_mirror', { by: a.ally(1) })
    const before = a.foe(1).load!.now
    run.attack(a.foe(1), a.ally(1))
    expect(a.foe(1).load!.now - before).toBe(3)
    expect(ids(a.ally(1))).not.toContain('tst_mirror')
    // 打中：不回敬，一樣用掉
    const runB = a.run(dice(20))
    runB.applyStatus(a.ally(1), 'tst_mirror', { by: a.ally(1) })
    const mid = a.foe(1).load!.now
    runB.attack(a.foe(1), a.ally(1))
    expect(a.foe(1).load!.now).toBe(mid)
    expect(ids(a.ally(1))).not.toContain('tst_mirror')
    // 隊友打他不算「被攻擊」
    const runC = a.run(dice(5))
    runC.applyStatus(a.ally(1), 'tst_mirror', { by: a.ally(1) })
    runC.attack(a.ally(2), a.ally(1))
    expect(ids(a.ally(1))).toContain('tst_mirror')
    expect(STATUS_UNTILS).toContain('next_attacked')
    expect(STATUS_TRIGGERS).toContain('missed')
  })

  it('M7-small-8（MA14）：on_missed 的次數句說清楚「沒打中也算一次」；其他觸發的句子不變', () => {
    const a = world([], [], { a1: { evade: 100 } })
    const run = a.run(dice(5))
    run.applyStatus(a.ally(1), 'tst_mirror2', { by: a.ally(1) })
    run.attack(a.foe(1), a.ally(1))
    const beat = run.beats.filter((b) => b.tag === 'status' && b.data?.trigger === 'missed').at(-1)!
    expect(beat.text).toContain('（這一層還能再發動 1 次；沒打中也算一次）')
    expect(beat.data).toMatchObject({ charges: 1 })
  })

  it('「2593」反應的 on_miss：被攻擊時記下，那一擊沒打中才做（目標是攻擊的人）；打中不做', () => {
    const a = world([], ['sk_ma_miss'], { a2: { evade: 100 } })
    const run = a.run(dice(5))
    const before = a.foe(1).load!.now
    run.attack(a.foe(1), a.ally(2))
    expect(a.foe(1).load!.now - before).toBe(4)
    expect(run.beats.some((b) => b.data?.on_miss === true && b.data?.ability === 'sk_ma_miss')).toBe(true)
    const b = world([], ['sk_ma_miss'], { a2: { evade: 100 } })
    const runB = b.run(dice(20))
    const was = b.foe(1).load!.now
    runB.attack(b.foe(1), b.ally(2))
    expect(b.foe(1).load!.now).toBe(was)
  })

  it('「2593」buff 的 until next_attacked：被敵人攻擊一次（中不中都算）就結束', () => {
    const a = world(['sk_ma_guarded'])
    const run = a.run(dice(5))
    use(a, run, a.ally(1), 'sk_ma_guarded')
    expect(buffIds(a.ally(1))).toContain('guarded')
    run.attack(a.foe(1), a.ally(1))
    expect(buffIds(a.ally(1))).not.toContain('guarded')
  })
})

// ===================================================================================================================
// 2594 改打與標記（K5：傀儡）
// ===================================================================================================================

describe('2594 狀態的 hijack 與效果 status 的 aim；標記是代幣（K5）', () => {
  it('「2594」帶 hijack 的人下一次單點攻擊改打 aim（可以是他自己的隊友），記一拍、用掉一層；反應的一擊不改', () => {
    const a = world()
    const run = a.run(dice(15))
    run.effects([{ op: 'status', status: 'tst_puppet', aim: 'pick:to' }], { user: a.ally(1), target: { unit: 'f1' }, source: SRC, pick: { to: 'f2' } })
    expect(a.foe(1).statuses.find((s) => s.id === 'tst_puppet')!.aim).toBe('f2')
    run.attack(a.foe(1), a.ally(1))
    expect(run.beats.some((b) => b.data?.hijack === 'f2' && b.data?.from === 'a1')).toBe(true)
    expect(hitBeat(run.beats).data).toMatchObject({ target: 'f2' })
    expect(ids(a.foe(1))).not.toContain('tst_puppet')
    // 反應的一擊（tags 帶 reaction）不改
    const runB = a.run(dice(15))
    runB.effects([{ op: 'status', status: 'tst_puppet', aim: 'user' }], { user: a.ally(2), target: { unit: 'f1' }, source: SRC })
    runB.attack(a.foe(1), a.ally(1), { tags: ['reaction'] })
    expect(runB.beats.some((b) => b.data?.hijack !== undefined)).toBe(false)
    expect(hitBeat(runB.beats).data).toMatchObject({ target: 'a1' })
  })

  it('「2594」內海的標記是代幣（種類 mark）：needs.status_kind mark 看得到；驅散 kinds mark 拿得掉', () => {
    const a = netWorld([mine(1)], [lace(), lace()])
    const run = a.run(dice())
    ;(a.foe(1).ext.net as Rec).marked = { by: 'a1', bonus: 2, side: 'ally' }
    expect(MARK_TOKENS).toBe('net_mark')
    expect(needsBlocks(run, a.foe(1), { status_kind: 'mark' })).toEqual([])
    expect(needsBlocks(run, a.foe(2), { status_kind: 'mark' })).toHaveLength(1)
    run.effects([{ op: 'unstatus', kinds: ['mark'] }], { user: a.ally(1), target: { unit: 'f1' }, source: SRC })
    expect((a.foe(1).ext.net as Rec).marked).toBeUndefined()
  })
})

// ===================================================================================================================
// 2595 不會被扣線（K6：備份）
// ===================================================================================================================

describe('2595 net.untether 與修正 no_tether（K6）', () => {
  it('「2595」打輸而對面有 tether：拿到 net.untether 的人、no_tether 大於 0 的人不被扣線，其餘照扣', () => {
    const a = netWorld([mine(1), mine(2, [], { tags: ['t.backup'] }), mine(3)], [lace({ tags: ['lace', 'lace:pink', 'tether'] })])
    const run = a.run(dice())
    run.effects([{ op: 'net.untether' }], { user: a.ally(1), target: { unit: 'a1' }, source: SRC })
    expect((a.ally(1).ext.net as Rec).no_tether).toBe(true)
    for (const i of [1, 2, 3]) run.setOut(a.ally(i), 'down')
    expect(a.battle.result!.outcome).toBe('lose')
    const tether = run.beats.filter((b) => b.tag === 'tether' && b.data?.tethered === true)
    expect(tether).toHaveLength(1)
    expect(tether[0]!.data).toMatchObject({ units: ['a3'] })
    expect((a.ally(1).ext.net as Rec).tethered).toBeUndefined()
    expect((a.ally(3).ext.net as Rec).tethered).toBe(true)
  })

  it('「2595」net.untether { pin: true } 這一場也不會被釘住：釘住的條件多一條，net.pin 與行動都不做；只寫 untether 的照樣釘得住', () => {
    const a = netWorld([mine(1), mine(2)], [lace()])
    const run = a.run(dice(20, 20))
    run.effects([{ op: 'net.untether', pin: true }], { user: a.ally(1), target: { unit: 'a1' }, source: SRC })
    run.effects([{ op: 'net.untether' }], { user: a.ally(2), target: { unit: 'a2' }, source: SRC })
    expect((a.ally(1).ext.net as Rec).no_pin).toBe(true)
    expect((a.ally(2).ext.net as Rec).no_pin).toBeUndefined()
    for (const i of [1, 2]) a.ally(i).layers = a.ally(i).layersMax
    expect(pinBlocks(1, a.ally(1))).toContain('他的意識有備份：這一場釘不住。')
    expect(pinUnit(run, a.foe(1), a.ally(1))).toBe(false)
    expect(a.ally(1).out).toBeFalsy()
    a.ally(2).slot = 1
    expect(pinBlocks(1, a.ally(2))).toEqual([])
    expect(a.foe(1).slot).toBe(1)
    expect(pinUnit(run, a.foe(1), a.ally(2))).toBe(true)
    expect(a.ally(2).out).toBe('pinned')
    expect(a.k.battle.effectProblems([{ op: 'net.untether', pin: 'yes' }]).join()).toContain('pin 要是 true 或 false')
    expect(a.k.battle.effectProblems([{ op: 'net.untether', pin: true }])).toEqual([])
  })
})

// ===================================================================================================================
// 2596 倒下改成拔線（K7：還不准睡）
// ===================================================================================================================

describe('2596 out.before 的 out.as 與反應的 jack_out（K7）', () => {
  it('「2596」內海裡隊友倒下：反應 jack_out 讓他改成拔線退出（out 是 jacked_out），記一拍', () => {
    const a = netWorld([mine(1, ['sk_ma_awake']), mine(2), mine(3)], [lace()])
    const run = a.run(dice())
    run.setOut(a.ally(2), 'down')
    expect(a.ally(2).out).toBe('jacked_out')
    expect(run.beats.some((b) => b.text.includes('強制斷線'))).toBe(true)
  })

  it('「2596」現實的倒下不改（jack_out 只在內海）', () => {
    const a = world(['sk_ma_awake'])
    const run = a.run(dice())
    run.setOut(a.ally(2), 'down')
    expect(a.ally(2).out).toBe('down')
  })
})

// ===================================================================================================================
// 2597 破損一律算輕的（K8：主刀）
// ===================================================================================================================

describe('2597 破損問修正 wound_grade（標籤 net_break；K8）', () => {
  it('「2597」本來就有破損再中一次是重的；wound_grade 小於 0 的人一律算輕的', () => {
    const a = netWorld([mine(1, [], { ext: { net: NETX({ dice_loss: 1 }) } }), mine(2, [], { tags: ['t.surgeon'], ext: { net: NETX({ dice_loss: 1 }) } })], [lace()])
    const run = a.run(dice())
    breakOne(run, a.ally(1), a.foe(1))
    breakOne(run, a.ally(2), a.foe(1))
    const beats = run.beats.filter((b) => b.tag === 'break')
    expect(beats.map((b) => [b.data!.target, b.data!.heavy])).toEqual([['a1', true], ['a2', false]])
    expect((a.ally(2).ext.net as Rec).heavy).toBeUndefined()
  })
})

// ===================================================================================================================
// 2598 抵抗（K9：我很清醒、咬牙忍住）
// ===================================================================================================================

describe('2598 run.save 帶 other 時，other 的 resist 加在 DC 上（K9）', () => {
  it('「2598」勸降：對他擲、標籤對得上才加；沒有 other 不加；效果 check 對人擲也帶 other', () => {
    const a = world(['sk_ma_resist'])
    const run = a.run(dice(10, 10, 10, 10))
    expect(run.save(a.foe(1), 'charm', undefined, 10, '勸降', [], ['persuade'], a.ally(1)).roll.dc).toBe(13)
    expect(run.save(a.foe(1), 'charm', undefined, 10, '勸降', [], ['pin'], a.ally(1)).roll.dc).toBe(10)
    expect(run.save(a.foe(1), 'charm', undefined, 10, '勸降', [], ['persuade']).roll.dc).toBe(10)
    run.effects([{ op: 'check', attr: 'charm', vs: 10, tags: ['persuade'], label: '蠱惑' }], { user: a.foe(1), target: { unit: 'a1' }, source: SRC })
    expect(lastRoll(run.beats, '蠱惑').dc).toBe(13)
  })

  it('「2598」釘住（內海）與制伏（現實）都對被釘、被綁的人擲：他的 resist 加在 DC 上', () => {
    const a = netWorld([mine(1)], [lace({ tags: ['lace', 't.resist'] })])
    const f = a.foe(1)
    f.layers = f.layersMax
    const run = a.run(dice(2))
    pinUnit(run, a.ally(1), f)
    expect(lastRoll(run.beats, '釘住').dc).toBe(pinDc(run, f) + 2)
    const b = world([], [], { f1: { tags: ['t.resist'] } })
    const runB = b.run(dice(2))
    runB.overload(b.foe(1))
    runB.effects([{ op: 'subdue' }], { user: b.ally(1), target: { unit: 'f1' }, source: SRC })
    const d = runB.n.subdueDc
    expect(lastRoll(runB.beats, '制伏').dc).toBe(d.base + d.perGrade + 2)
  })
})

// ===================================================================================================================
// 2599 過載的紀錄、needs.overloaded、效果 subdue（K10：灌頂、黑冰、牽著走）
// ===================================================================================================================

describe('2599 過載的紀錄與效果 subdue（K10）', () => {
  it('「2599」run.overload 記這一場的次數與最後一輪；needs.overloaded、when.other_overloaded 照它（這一輪、這一場）', () => {
    const a = world()
    const run = a.run(dice())
    const f = a.foe(1)
    const u = a.ally(1)
    expect(needsBlocks(run, f, { overloaded: 'battle' })).toEqual([`${f.name}這一場要過載過才能用。`])
    expect(whenBlocks(run, u, { other_overloaded: 'round' }, f)).toEqual(['對手這一回合要過載過才能用。'])
    run.overload(f)
    expect(f.uses[OVERLOADS]).toBe(1)
    expect(f.uses[OVERLOAD_ROUND]).toBe(1)
    expect(needsBlocks(run, f, { overloaded: 'battle' })).toEqual([])
    expect(whenBlocks(run, u, { other_overloaded: 'round' }, f)).toEqual([])
    expect(overloadedIn(f, 2, 'round')).toBe(false)
    expect(overloadedIn(f, 2, 'battle')).toBe(true)
    expect(whenBlocks(run, u, { other_overloaded: 'battle' }, a.foe(2))).toEqual(['對手這一場要過載過才能用。'])
  })

  it('「2599」這一擊讓目標過載：AttackResult.overloaded 與效果的 last.overloaded（黑冰的 if: overloaded）', () => {
    const a = world([], [], { f1: { load: { now: 49, max: 50 } } })
    const run = a.run(dice(15))
    const last = run.effects([{ op: 'attack', type: 'pleasure' }], { user: a.ally(1), target: { unit: 'f1' }, source: SRC })
    expect(last.hit).toBe(true)
    expect(last.overloaded).toBe(true)
    const runB = a.run(dice(15))
    const lastB = runB.effects([{ op: 'attack' }], { user: a.ally(1), target: { unit: 'f2' }, source: SRC })
    // 沒灌滿：不寫 false、拿掉（noteAttack 的形狀照 S11 那條既有測試；overload_extra 讀 undefined）
    expect(lastB.overloaded).toBeUndefined()
  })

  it('「2599」效果 subdue：條件照行動（過載失去回合、近身、束帶）；不成立記一拍不擲；成立擲制伏，bonus 是這一次的加值', () => {
    const a = world()
    const run = a.run(dice(18))
    const f = a.foe(1)
    const l1 = run.effects([{ op: 'subdue', bonus: 4 }], { user: a.ally(1), target: { unit: 'f1' }, source: SRC })
    expect(l1.ok).toBe(false)
    expect(run.beats.some((b) => Array.isArray(b.data?.blocked) && (b.data!.blocked as string[]).includes('對方沒有在過載、失去回合。'))).toBe(true)
    run.overload(f)
    expect(losingTurn(f)).toBe(true)
    const l2 = run.effects([{ op: 'subdue', bonus: 4 }], { user: a.ally(1), target: { unit: 'f1' }, source: SRC })
    expect(l2.ok).toBe(true)
    expect(f.out).toBe('subdued')
    expect(lastRoll(run.beats, '制伏').parts).toContainEqual(expect.objectContaining({ label: '測試', value: 4 }))
  })

  it('「2599」牽著走（DATA 3.1 的範例）：needs.overloaded battle 擋沒過載過的敵人；過載過就用得出、制伏 +4', () => {
    const a = world(['sk_ma_leash'])
    const run = a.run(dice(18))
    const blocksOf = (id: string): string => (act(a, 'sk_ma_leash').targets!(run, a.ally(1)).find((t) => (t.target as { unit?: string }).unit === id)?.blocks ?? []).join()
    expect(blocksOf('f1')).toContain('這一場要過載過才能用')
    run.overload(a.foe(1))
    expect(blocksOf('f1')).not.toContain('過載過')
    use(a, run, a.ally(1), 'sk_ma_leash', 'f1')
    expect(a.foe(1).out).toBe('subdued')
    expect(lastRoll(run.beats, '制伏').parts).toContainEqual(expect.objectContaining({ value: 4 }))
  })
})

// ===================================================================================================================
// 2600 修正的 when：對手的標籤、這一回合攻擊過自己、同一組第幾次（K11、K12、K14）
// ===================================================================================================================

describe('2600 when.other_tag、other_attacked_me、turn_use（K11、K12、K14）', () => {
  it('「2600」other_tag：結尾是冒號的比對開頭（任何一種蕾絲），其餘要一樣；修正照它算', () => {
    const a = world(['sk_ma_watch'], [], { f1: { tags: ['lace', 'lace:pink'] } })
    const run = a.run(dice())
    const u = a.ally(1)
    expect(whenBlocks(run, u, { other_tag: 'lace:' }, a.foe(1))).toEqual([])
    expect(whenBlocks(run, u, { other_tag: ['lace:white', 'lace:pink'] }, a.foe(1))).toEqual([])
    expect(whenBlocks(run, u, { other_tag: 'lace:white' }, a.foe(1))).toHaveLength(1)
    expect(whenBlocks(run, u, { other_tag: 'lace:' }, a.foe(2))).toEqual(['對手要帶著「lace:」標籤才能用。'])
    expect(sum(run.mods('damage', u, a.foe(1)))).toBe(1)
    expect(sum(run.mods('damage', u, a.foe(2)))).toBe(0)
  })

  it('「2600」other_attacked_me：對手這一輪攻擊過自己才算（下一輪就不算）', () => {
    const a = world(['sk_ma_watch'])
    const run = a.run(dice(5))
    const u = a.ally(1)
    expect(whenBlocks(run, u, { other_attacked_me: true }, a.foe(1))).toEqual(['對手這一回合要攻擊過自己才能用。'])
    run.attack(a.foe(1), u)
    expect(whenBlocks(run, u, { other_attacked_me: true }, a.foe(1))).toEqual([])
    expect(whenBlocks(run, u, { other_attacked_me: true }, a.foe(2))).toHaveLength(1)
    expect(sum(run.mods('hit', u, a.foe(1)))).toBe(1)
    toRound(run, 2)
    expect(whenBlocks(run, u, { other_attacked_me: true }, a.foe(1))).toHaveLength(1)
  })

  it('「2600」turn_use：這一回合同一組（沒有組寫技能 id）用到第 min 次才算；計數在效果之前加', () => {
    const a = world(['sk_ma_heal2', 'sk_ma_twice'])
    const run = a.run(dice())
    const u = a.ally(1)
    use(a, run, u, 'sk_ma_heal2')
    expect(whenBlocks(run, u, { turn_use: { group: 'sk_ma_heal2', min: 2 } })).toEqual(['這一回合要已經用到第 2 次才算（現在第 1 次）。'])
    expect(sum(run.mods('hit', u, a.foe(1)))).toBe(0)
    use(a, run, u, 'sk_ma_heal2')
    expect(whenBlocks(run, u, { turn_use: { group: 'sk_ma_heal2', min: 2 } })).toEqual([])
    expect(sum(run.mods('hit', u, a.foe(1)))).toBe(2)
    // 組的計數
    u.uses['turn:group:tease'] = 2
    expect(whenBlocks(run, u, { turn_use: { group: 'tease', min: 2 } })).toEqual([])
  })
})

// ===================================================================================================================
// 2601 「下一次」用掉就沒有的 buff（K13：已由 M7-DD3 完成；代理的 shared）
// ===================================================================================================================

describe('2601 buff 的 until next_attack 與 shared（K13）', () => {
  it('「2601」（M7-DD3 已做）until next_attack：帶著的人下一次攻擊之後結束', () => {
    const a = world(['sk_ma_solo'])
    const run = a.run(dice(15))
    use(a, run, a.ally(1), 'sk_ma_solo', 'a2')
    expect(buffIds(a.ally(1))).toContain('solo')
    expect(buffIds(a.ally(2))).toContain('solo')
    run.attack(a.ally(2), a.foe(1))
    expect(buffIds(a.ally(2))).not.toContain('solo')
    // 不是一份的：別人的還在
    expect(buffIds(a.ally(1))).toContain('solo')
  })

  it('「2601」shared：同一個人給的同 id 的 buff 是一份，一個人用掉，大家的都結束', () => {
    const a = world(['sk_ma_proxy'])
    const run = a.run(dice(15))
    use(a, run, a.ally(1), 'sk_ma_proxy', 'a2')
    expect(buffIds(a.ally(1))).toContain('proxy')
    expect(buffIds(a.ally(2))).toContain('proxy')
    run.attack(a.ally(2), a.foe(1))
    expect(buffIds(a.ally(2))).not.toContain('proxy')
    expect(buffIds(a.ally(1))).not.toContain('proxy')
  })

  it('「2601」格式：shared 只能 true，要和「到某件事發生」的 until 一起寫', () => {
    const k = world().k
    const buff = (more: Rec) => sk('sk_bad', { use: { ap: 1 }, meat: { target: 'self', do: [{ op: 'buff', id: 'x', name: 'x', mods: [{ kind: 'hit', value: 1 }], ...more }] } })
    expect(fmt(k, buff({ until: 'next_attacked', shared: true }))).toBe('')
    expect(fmt(k, buff({ turns: 2, shared: true }))).toContain('shared：要和 until')
    expect(fmt(k, buff({ until: 'next_attack', shared: 1 }))).toContain('shared：只能是 true')
  })
})

// ===================================================================================================================
// 2602 姿態的時限、開關時選人、這一場只做一次（K15、K16）
// ===================================================================================================================

describe('2602 stance_rounds、stance_picks、branch 的 once（K15、K16）', () => {
  it('「2602」stance_rounds 1：第 1 輪開的到第 2 輪開始自動收起（記一拍、做 do_off、不花行動點）', () => {
    const a = world(['sk_ma_escort'])
    const run = a.run(dice())
    const u = a.ally(1)
    use(a, run, u, 'sk_ma_escort')
    expect(u.stance).toBe('sk_ma_escort')
    expect(sum(run.mods('evade', u))).toBeGreaterThanOrEqual(2)
    u.hp!.now = u.hp!.max - 5
    toRound(run, 2)
    expect(u.stance).toBeUndefined()
    expect(u.hp!.now).toBe(u.hp!.max - 3)
    expect(run.beats.some((b) => b.data?.ability === 'sk_ma_escort' && b.data?.expired === true)).toBe(true)
  })

  it('「2602」開打就帶著的姿態從第 1 輪算', () => {
    const a = world(['sk_ma_escort'], [], { a1: { stance: 'sk_ma_escort' } })
    const run = a.run(dice())
    expect(a.ally(1).stance).toBe('sk_ma_escort')
    toRound(run, 2)
    expect(a.ally(1).stance).toBeUndefined()
  })

  it('「2602」stance_picks：開時選 on 的人；收起自己時選 off 的人；換成別的姿態時是原本那一個的 off 加上新的 on', () => {
    const a = world(['sk_ma_song', 'sk_ma_escort'])
    const run = a.run(dice())
    const u = a.ally(1)
    const keys = (id: string) => act(a, id).picks!(run, u).map((p) => [p.key, p.kind, p.required])
    expect(keys('sk_ma_song')).toEqual([['mate', 'ally', false]])
    const ap = a.ally(2).ap.now
    use(a, run, u, 'sk_ma_song', null, { pick: { mate: 'a2' } })
    expect(a.ally(2).ap.now).toBe(ap + 1)
    expect(keys('sk_ma_song')).toEqual([['foe', 'foe', true]])
    expect(keys('sk_ma_escort')).toEqual([['foe', 'foe', true]])
    const load = a.foe(2).load!.now
    use(a, run, u, 'sk_ma_escort', null, { pick: { foe: 'f2' } })
    expect(u.stance).toBe('sk_ma_escort')
    expect(a.foe(2).load!.now - load).toBe(5)
  })

  it('「2602」branch 的 once：這一場做的人只做一次 do，之後做 else；可以只寫 once', () => {
    const a = world(['sk_ma_once'])
    const run = a.run(dice())
    const u = a.ally(1)
    u.hp!.now = u.hp!.max - 10
    use(a, run, u, 'sk_ma_once')
    expect(u.hp!.now).toBe(u.hp!.max - 5)
    expect(u.uses['once:sk_ma_once:first']).toBe(1)
    use(a, run, u, 'sk_ma_once')
    expect(u.hp!.now).toBe(u.hp!.max - 4)
    const k = a.k
    const branch = (more: Rec) => sk('sk_bad', { use: { ap: 1 }, meat: { target: 'self', do: [{ op: 'branch', do: [{ op: 'heal', amount: 1 }], ...more }] } })
    expect(fmt(k, branch({ once: 'x' }))).toBe('')
    expect(fmt(k, branch({ once: '' }))).toContain('once：要是一個名字')
    expect(fmt(k, branch({}))).toContain('needs、when：至少要寫一個')
  })
})

// ===================================================================================================================
// 2603 應援：分擔在那一擊裡、全員同步補完（K17、K19）
// ===================================================================================================================

describe('2603 應援的分擔與全員同步（K17、K19）', () => {
  const idol = (tier: number, ids: string[]) => avatar(1, { idol: tier }, ids)
  const team = (tier: number, ids: string[]) => netWorld([idol(tier, ids), avatar(2, {}, []), avatar(3, {}, [])], [lace()])
  const ALL_SYNC = [I('cheer_on'), I('march'), I('encore'), I('chorus'), I('swan_song'), I('all_sync')]

  it('「2603」K17：被接上的隊友這一下就過載的也攔得到——剩 6 點的人吃 10 點，加上去的只有 5、不過載；偶像承受另一半', () => {
    const a = team(3, [I('cheer_on'), I('march')])
    turnTo(a, 'a1')
    doAct(a, 'a1', { action: LINK, pick: { 'link:a2': true } })
    const m = a.ally(2)
    m.load!.now = m.load!.max - 6
    const run = a.run()
    run.addLoad(m, 10, undefined, { exact: true })
    expect(m.load!.now).toBe(m.load!.max - 1)
    expect(m.uses[OVERLOADS]).toBeUndefined()
    expect(a.ally(1).load!.now).toBe(5)
    expect(run.beats.some((b) => b.data?.shared === 5 && b.data?.now === true)).toBe(true)
  })

  it('「2603」K19：全員同步的隊友不能自己換檔（每回合 0 次）；沒接上的照舊', () => {
    const a = team(5, ALL_SYNC)
    turnTo(a, 'a1')
    doAct(a, 'a1', { action: LINK, pick: { 'link:a2': true } })
    expect(shiftLimit(a.run(), a.ally(2))).toBe(1)
    doAct(a, 'a1', { action: I('all_sync') })
    expect(shiftLimit(a.run(), a.ally(2))).toBe(0)
    expect(shiftLimit(a.run(), a.ally(3))).toBe(1)
  })

  it('「2603」K19：隊友過載時的沉溺照偶像那一檔補差（全檔 +2；比較少的不扣）', () => {
    const a = team(5, ALL_SYNC)
    turnTo(a, 'a1')
    doAct(a, 'a1', { action: LINK, pick: { 'link:a2': true } })
    doAct(a, 'a1', { action: I('all_sync') })
    setGear(a.ally(1), 'full')
    const gain = (i: number): number => {
      const u = a.ally(i)
      const before = u.sink
      a.run().overload(u)
      return u.sink - before
    }
    expect(gain(2) - gain(3)).toBe(2)
  })

  it('「2603」K19（已有，核對）：跟著偶像那一檔的數字不看隊友自己的敏感度與同步基本功', () => {
    const a = team(5, ALL_SYNC)
    turnTo(a, 'a1')
    doAct(a, 'a1', { action: LINK, pick: { 'link:a2': true } })
    doAct(a, 'a1', { action: I('all_sync') })
    setGear(a.ally(1), 'deep')
    const pct = (): number => sum(a.run().mods('load_taken_pct', a.ally(2)))
    const first = pct()
    expect(first).toBe(50)
    a.ally(2).sensitivity = 90
    a.ally(2).skills.sync = 0
    expect(pct()).toBe(first)
  })
})

// ===================================================================================================================
// 2604 修正限定某一個技能、造成的傷害加減（K20、K21）
// ===================================================================================================================

describe('2604 技能的回復帶技能 id、修正 dealt_bonus（K20、K21）', () => {
  it('「2604」K20：技能的 heal、vent 帶 [skill, 技能 id]：heal_dealt 可以只限手術刀那一個技能', () => {
    const a = world(['sk_ma_root', 'sk_ma_heal2', 'sk_ma_suture'])
    const run = a.run(dice())
    const u = a.ally(1)
    u.hp!.now = u.hp!.max - 10
    use(a, run, u, 'sk_ma_root')
    expect(u.hp!.now).toBe(u.hp!.max - 6)
    use(a, run, u, 'sk_ma_heal2')
    expect(u.hp!.now).toBe(u.hp!.max - 5)
  })

  it('「2604」K21：dealt_bonus 在每一筆傷害受傷之前問（標籤是傷害類型與那一下的標籤）：快感 +2，神經不加；效果直接打的快感也算', () => {
    const a = world(['sk_ma_charm'])
    const run = a.run(dice())
    const f = a.foe(1)
    const before = f.load!.now
    run.effects([{ op: 'load', amount: 4, type: 'pleasure', exact: true }], { user: a.ally(1), target: { unit: 'f1' }, source: SRC })
    expect(f.load!.now - before).toBe(6)
    const mid = f.load!.now
    run.effects([{ op: 'load', amount: 4, type: 'neural', exact: true }], { user: a.ally(1), target: { unit: 'f1' }, source: SRC })
    expect(f.load!.now - mid).toBe(4)
    expect(FEATURE_MOD_KINDS).toContain('dealt_bonus')
    expect(fmt(a.k, sk('sk_ok', { kind: 'passive', meat: { mods: [{ kind: 'dealt_bonus', value: '1d6', tags: ['pleasure'] }] } }))).toBe('')
  })
})

// ===================================================================================================================
// 2605 受到一筆傷害之前的反應（開震動）
// ===================================================================================================================

describe('2605 反應的 on: damaged 與 trigger.type（開震動）', () => {
  it('「2605」快感的那一下 −8（最少 0）；別的類型不觸發；效果直接打的快感也算', () => {
    const a = world(['sk_ma_vibe'])
    const run = a.run(dice())
    const u = a.ally(1)
    const before = u.load!.now
    run.effects([{ op: 'load', amount: 10, type: 'pleasure', exact: true }], { user: a.foe(1), target: { unit: 'a1' }, source: SRC })
    expect(u.load!.now - before).toBe(2)
    const b = world(['sk_ma_vibe'])
    const runB = b.run(dice())
    const was = b.ally(1).load!.now
    runB.effects([{ op: 'load', amount: 10, type: 'neural', exact: true }], { user: b.foe(1), target: { unit: 'a1' }, source: SRC })
    expect(b.ally(1).load!.now - was).toBe(10)
    const c = world(['sk_ma_vibe'])
    const runC = c.run(dice())
    const at = c.ally(1).load!.now
    runC.effects([{ op: 'load', amount: 5, type: 'pleasure', exact: true }], { user: c.foe(1), target: { unit: 'a1' }, source: SRC })
    expect(c.ally(1).load!.now).toBe(at)
  })

  it('「2605」格式：type 是傷害類型（或陣列），只有 attacked、hit、after、damaged 用；damaged 的 react 只收 damage', () => {
    const k = world().k
    const r = (trigger: Rec, react: Rec) => sk('sk_r', { kind: 'reaction', use: TAKE_FREE, meat: { trigger, react } })
    expect(fmt(k, r({ on: 'attacked', who: 'self', type: ['pleasure', 'neural'] }, { evade: 2 }))).toBe('')
    expect(fmt(k, r({ on: 'damaged', who: 'self', type: 'cold' }, { damage: -2 }))).toContain('meat.trigger.type 要是傷害類型')
    expect(fmt(k, r({ on: 'overload', who: 'self', type: 'pleasure' }, { prevent: true }))).toContain('meat.trigger.type 只有')
    expect(fmt(k, r({ on: 'damaged', who: 'self' }, { evade: 2 }))).not.toBe('')
  })
})

// ===================================================================================================================
// 2606 條件 has_outfit（IP2、NL1-6）
// ===================================================================================================================

describe('2606 條件 has_outfit { style?, min? }（IMP-28 IP2、DOC-NL-1 NL1-6）', () => {
  const bp = (id: string, kind: string, more: Rec): Rec => ({ id, kind, name: id, desc: `${id}。`, brand: 'starbelle', grade: 1, legal: 'register', price: 100, size: 1, weight: 1, require: [], optional: [], ...more })
  const garment = (id: string, covers: string[], more: Rec = {}): Rec => bp(id, 'armor', { armor: 0, covers, weight_class: 'light', require: [{ type: 'fiber' }], ...more })
  const part = (id: string, type: string, stats: Rec = {}, more: Rec = {}): Rec => ({ id, name: id, type, material: 'mech', brand: 'starbelle', grade: 1, price: 100, legal: 'free', cells: 1, stats, weight: 1, size: 1, state: 'new', ...more })
  const PACK: ContentPack = {
    id: 'ma_outfit',
    content: {
      blueprint: [
        garment('bp_shirt', ['upper'], { style: { tag: 'street', value: 1 } }),
        garment('bp_dress', ['upper', 'lower'], { style: 'from_skin', exposure: 'from_skin', require: [{ type: 'fiber' }, { type: 'skin' }] }),
      ],
      part: [part('pt_fiber0', 'fiber', {}, { weight: 0 }), part('pt_skin_maid', 'skin', { style: 3, exposure: 1 }, { style_tag: 'maid', weight: 0 })],
      item: [
        { id: 'it_choker', name: '項圈', desc: '一條項圈。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:neck'], weight: 1, style: { tag: 'street', value: 1 } },
        { id: 'it_kit', name: '換裝包', desc: '一夜限定的換裝包。', category: 'consumable', grade: 1, size: 1, legal: 'free', weight: 1 },
      ],
    },
  } as unknown as ContentPack
  const made = (uid: string, blueprint: string, parts: Rec): ItemStack => ({ id: blueprint, qty: 1, data: { uid, parts } })
  const game = (inventory: ItemStack[]) => makeGame({ features: [characterFeature, gearFeature], content: [PACK], patch: { inventory } }).game
  const test = (g: ReturnType<typeof game>, c: Rec): boolean => g.k.conditions.test(c as Condition, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })

  it('「2606」背包裡任何一件服裝（護甲與服裝的成品）；寫了 style 要是那個風格（外皮的風格也算）；min 是件數；飾品不算', () => {
    expect(test(game([]), { kind: 'has_outfit' })).toBe(false)
    expect(test(game([{ id: 'it_choker', qty: 1 }]), { kind: 'has_outfit' })).toBe(false)
    expect(test(game([{ id: 'it_choker', qty: 1 }]), { kind: 'has_outfit', style: 'street' })).toBe(false)
    const g = game([made('s1', 'bp_shirt', { fiber: 'pt_fiber0' }), made('d1', 'bp_dress', { fiber: 'pt_fiber0', skin: 'pt_skin_maid' })])
    expect(test(g, { kind: 'has_outfit' })).toBe(true)
    expect(test(g, { kind: 'has_outfit', style: 'street' })).toBe(true)
    expect(test(g, { kind: 'has_outfit', style: 'maid' })).toBe(true)
    expect(test(g, { kind: 'has_outfit', style: 'idol' })).toBe(false)
    expect(test(g, { kind: 'has_outfit', min: 2 })).toBe(true)
    expect(test(g, { kind: 'has_outfit', style: 'maid', min: 2 })).toBe(false)
  })

  it('「2606」實例資料寫了風格的道具（data.style、data.styles：換裝包、快速換裝）也算那個風格的服裝', () => {
    const g = game([{ id: 'it_kit', qty: 1, data: { styles: ['magical_girl', 'idol'] } }, { id: 'it_kit', qty: 2, data: { style: 'maid' } }])
    expect(test(g, { kind: 'has_outfit', style: 'magical_girl' })).toBe(true)
    expect(test(g, { kind: 'has_outfit', style: 'idol' })).toBe(true)
    expect(test(g, { kind: 'has_outfit', style: 'maid', min: 2 })).toBe(true)
    expect(test(g, { kind: 'has_outfit', style: 'street' })).toBe(false)
    expect(test(game([{ id: 'it_kit', qty: 1 }]), { kind: 'has_outfit' })).toBe(false)
  })

  it('「2606」格式：style 是字串、min 是 1 以上的整數、不認得的欄位擋下', () => {
    const g = game([])
    expect(g.k.conditions.validate({ kind: 'has_outfit' } as Condition, 'c')).toEqual([])
    expect(g.k.conditions.validate({ kind: 'has_outfit', style: 'maid', min: 2 } as Condition, 'c')).toEqual([])
    expect(g.k.conditions.validate({ kind: 'has_outfit', style: 3 } as unknown as Condition, 'c').join()).toContain('style')
    expect(g.k.conditions.validate({ kind: 'has_outfit', min: 0 } as unknown as Condition, 'c').join()).toContain('min')
    expect(g.k.conditions.validate({ kind: 'has_outfit', tag: 'x' } as unknown as Condition, 'c').join()).toContain('tag')
  })
})

// ===================================================================================================================
// 2607 場景看對象的四種條件（NL1-3）
// ===================================================================================================================

describe('2607 scene_vs_favorite、scene_vs_contracted、scene_vs_look、scene_vs_beast（DOC-NL-1 NL1-3）', () => {
  /** look、beast 的替身（真的在 features/npcs、features/cyberware）：look 讀 ext.look_<field>、beast 讀 ext.beast；記下問的是誰。 */
  const asked: Array<{ kind: string; who: unknown }> = []
  const STUB: Feature = {
    id: 'ma_scene_stub',
    install(k: Kernel) {
      k.conditions.register<Condition & { field: string; value?: string; who?: string }>({
        kind: 'look', owner: 'ma_scene_stub',
        validate: (raw) => (typeof raw.value === 'string' ? [] : ['value 要是詞條（字串）']),
        test: (c, { state }) => {
          asked.push({ kind: 'look', who: c.who })
          return state.actors[c.who ?? '']?.ext[`look_${c.field}`] === c.value
        },
      })
      k.conditions.register<Condition & { who?: string }>({
        kind: 'beast', owner: 'ma_scene_stub', validate: () => [],
        test: (c, { state }) => {
          asked.push({ kind: 'beast', who: c.who })
          return state.actors[c.who ?? '']?.ext.beast === true
        },
      })
    },
  }
  const BRIDGE = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
  const ann = 'npc_ann'
  const bea = 'npc_bea'
  const ab = [{ id: 'a', upper: true }, { id: 'b', upper: false }]
  const abc = [...ab, { id: 'c', upper: false }]
  const POSITIONS = [
    { id: 'pos_face', name: '面對面', people: 2, roles: ab, mult: { a: 1, b: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: [{ from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['b', 'hand_l'], to: ['a', 'chest'] }] },
    { id: 'pos_tri', name: '夾在中間', people: 3, roles: abc, mult: { a: 1, b: 1, c: 1 }, initiative_drift: 0, tags: [], unlocked_by: null, links: [{ from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['c', 'chest'] }] },
  ]
  const game = (stub = true) => makeGame({
    features: [characterFeature, lewdFeature, sceneFeature, nightclassFeature, ...(stub ? [STUB] : [])],
    content: [{ id: 'ma_positions', content: { position: POSITIONS } } as unknown as ContentPack],
    pc: { ext: { bridge: BRIDGE } },
    actors: [
      makeActor({ id: ann, name: '安', role: 'npc', ext: { bridge: { ...BRIDGE }, scene: { skills: [] }, sex_record: { partners: 1, times: 3, service_times: 0, people: {}, positions: [], tags: [], favorite: 'pc' }, identity: { class: 'bound' }, look_build: '豐滿' } }),
      makeActor({ id: bea, name: '貝', role: 'npc', ext: { bridge: { ...BRIDGE }, scene: { skills: [] }, beast: true } }),
    ],
  }).game
  type G = ReturnType<typeof game>
  const test = (g: G, c: Rec): boolean => g.k.conditions.test(c as Condition, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })
  const begin = (g: G, s: Rec) => g.launch('scene', { nature: 'mutual', ...s }, { by: 'test' })

  it('「2607」四種都登記、都是 vs 自動填的那一種；場景以外不成立', () => {
    const g = game()
    for (const kind of ['scene_vs_favorite', 'scene_vs_contracted', 'scene_vs_look', 'scene_vs_beast']) {
      expect(g.k.conditions.kinds()).toContain(kind)
      expect(VS_CONDS).toContain(kind)
    }
    expect(withVs({ kind: 'not', of: { kind: 'scene_vs_contracted' } } as Condition, bea)).toEqual({ kind: 'not', of: { kind: 'scene_vs_contracted', vs: bea } })
    expect(test(g, { kind: 'scene_vs_favorite', is: 'me' })).toBe(false)
  })

  it('「2607」一對一：對方最喜歡的人是你、對方是契約人、對方的體型、對方有沒有獸化改造（轉給 look、beast，who 是對方）', () => {
    const g = game()
    begin(g, { with: [ann] })
    expect(test(g, { kind: 'scene_vs_favorite', is: 'me' })).toBe(true)
    expect(test(g, { kind: 'scene_vs_favorite', is: 'not_me' })).toBe(false)
    expect(test(g, { kind: 'scene_vs_contracted' })).toBe(true)
    asked.length = 0
    expect(test(g, { kind: 'scene_vs_look', field: 'build', value: '豐滿' })).toBe(true)
    expect(test(g, { kind: 'scene_vs_look', field: 'build', value: '纖細' })).toBe(false)
    expect(test(g, { kind: 'scene_vs_beast' })).toBe(false)
    expect(asked.map((x) => x.who)).toEqual([ann, ann, ann])
  })

  it('「2607」多人：vs 給了就只看那一個人（技能的 needs 由場景自動填這一次的對象）；沒有最喜歡的人算 not_me', () => {
    const g = game()
    begin(g, { with: [ann, bea], mode: 'full' })
    expect(test(g, withVs({ kind: 'scene_vs_favorite', is: 'me' } as Condition, ann))).toBe(true)
    expect(test(g, withVs({ kind: 'scene_vs_favorite', is: 'me' } as Condition, bea))).toBe(false)
    expect(test(g, withVs({ kind: 'scene_vs_favorite', is: 'not_me' } as Condition, bea))).toBe(true)
    expect(test(g, withVs({ kind: 'scene_vs_contracted' } as Condition, bea))).toBe(false)
    expect(test(g, withVs({ kind: 'scene_vs_beast' } as Condition, bea))).toBe(true)
    expect(test(g, withVs({ kind: 'scene_vs_beast' } as Condition, ann))).toBe(false)
    expect(test(g, withVs({ kind: 'scene_vs_look', field: 'build', value: '豐滿' } as Condition, bea))).toBe(false)
  })

  it('「2607」格式：is 只能 me、not_me；scene_vs_look 要有 field，其餘照 look 檢查；沒有人登記 look、beast 時說要哪個功能', () => {
    const g = game()
    const v = (c: Rec): string => g.k.conditions.validate(c as Condition, 'c').join()
    expect(v({ kind: 'scene_vs_favorite', is: 'me' })).toBe('')
    expect(v({ kind: 'scene_vs_favorite', is: 'yes' })).toContain('is 要是 me')
    expect(v({ kind: 'scene_vs_contracted' })).toBe('')
    expect(v({ kind: 'scene_vs_look', field: 'build', value: '豐滿' })).toBe('')
    expect(v({ kind: 'scene_vs_look', value: '豐滿' })).toContain('要有 field')
    expect(v({ kind: 'scene_vs_look', field: 'build', value: 3 })).toContain('value 要是詞條')
    expect(v({ kind: 'scene_vs_beast' })).toBe('')
    const bare = game(false)
    expect(bare.k.conditions.validate({ kind: 'scene_vs_look', field: 'build', value: '豐滿' } as Condition, 'c').join()).toContain('features/npcs')
    expect(bare.k.conditions.validate({ kind: 'scene_vs_beast' } as Condition, 'c').join()).toContain('features/cyberware')
  })
})

// ===================================================================================================================
// 2608 格式：新鍵寫得進去、寫錯擋下；K31 的核對
// ===================================================================================================================

describe('2608 新鍵的格式（技能、效果、戰鬥狀態）與 K31 的核對', () => {
  it('「2608」技能：when 的四個新鍵、needs.overloaded、反應的 adv、on_miss、jack_out、姿態的兩個鍵', () => {
    const k = world().k
    expect(fmt(k, sk('sk_ok', { kind: 'passive', meat: { mods: [{ kind: 'hit', value: 1, when: { other_tag: ['lace:'], other_attacked_me: true, other_overloaded: 'round', turn_use: { group: 'tease', min: 2 } } }] } }))).toBe('')
    const bad = fmt(k, sk('sk_bad', { kind: 'passive', meat: { mods: [{ kind: 'hit', value: 1, when: { other_tag: '', other_attacked_me: false, other_overloaded: 'turn', turn_use: { group: 'x', min: 0 } } }] } }))
    for (const key of ['other_tag', 'other_attacked_me', 'other_overloaded', 'turn_use']) expect(bad).toContain(key)
    expect(fmt(k, sk('sk_bad', { use: { ap: 1 }, meat: { target: 'enemy', needs: { overloaded: 'day' }, do: [{ op: 'subdue' }] } }))).toContain('overloaded 只能是')
    const r = (react: Rec, on = 'attacked') => sk('sk_r', { kind: 'reaction', use: TAKE_FREE, meat: { trigger: { on, who: 'self' }, react } })
    expect(fmt(k, r({ adv: 0 }))).toContain('meat.react.adv')
    expect(fmt(k, r({ on_miss: [{ op: 'nope' }] }))).not.toBe('')
    expect(fmt(k, r({ jack_out: 1 }, 'out_before'))).toContain('jack_out 只能是 true')
    expect(fmt(k, r({ jack_out: true }))).not.toBe('')
    expect(fmt(k, sk('sk_bad', { use: { ap: 1 }, meat: { target: 'self', stance_rounds: 1, do: [{ op: 'heal', amount: 1 }] } }))).toContain('stance_rounds 只有姿態')
    expect(fmt(k, sk('sk_bad', { kind: 'stance', use: TAKE_FREE, meat: { stance_rounds: 0 } }))).toContain('stance_rounds 要是 1 以上的整數')
    expect(fmt(k, sk('sk_bad', { kind: 'stance', use: TAKE_FREE, meat: { stance_picks: { on: [{ key: 'x', label: 'x', kind: 'slot' }] } } }))).toContain('kind 只能是 foe、ally')
  })

  it('「2608」效果：attack 的 cover_mult、adv；cover 的 rounds、also；status 的 aim；subdue 的 bonus', () => {
    const k = world().k
    const p = (e: Rec): string => k.battle.effectProblems([e]).join()
    expect(p({ op: 'attack', cover_mult: 2, adv: -1 })).toBe('')
    expect(p({ op: 'cover', levels: 1, rounds: 2, also: 'also' })).toBe('')
    expect(p({ op: 'cover', levels: 1, rounds: 0 })).toContain('rounds')
    expect(p({ op: 'status', status: 'tst_puppet', aim: 'pick:to' })).toBe('')
    expect(p({ op: 'status', status: 'tst_puppet', aim: 'f2' })).toContain('aim')
    expect(p({ op: 'subdue', bonus: 4 })).toBe('')
    expect(p({ op: 'subdue', bonus: 0 })).toContain('bonus')
    expect(p({ op: 'subdue', dc: 3 })).toContain('dc')
  })

  it('「2608」戰鬥狀態：on_missed、hijack、until next_attacked 寫得進去；hijack 不是布林擋下', () => {
    const k = createKernel([combatFeature])
    const v = (e: Rec): string => k.content.validate('battle_status', [e]).join()
    expect(v({ id: 'x_ok', name: 'x', desc: 'x。', until: 'next_attacked', kind: 'buff', on_missed: [{ op: 'load', amount: 1, who: 'attacker' }], hijack: true })).toBe('')
    expect(v({ id: 'x_bad', name: 'x', desc: 'x。', until: 'battle_end', kind: 'debuff', hijack: 'yes' })).toContain('hijack')
  })

  it('「2608」K31（M6-construct 已做，核對）：編隊不用寫效果——內海的啟動構裝體行動照條件 ability 看學了沒有', () => {
    const a = netWorld([mine(1)], [lace()])
    expect(a.k.battle.getAction(BODY_ACTION)).toBeDefined()
    expect(DEFAULT_BODY_RULES.ability).toBe('sk_pilot_formation')
    expect(a.k.conditions.kinds()).toContain('ability')
  })
})
