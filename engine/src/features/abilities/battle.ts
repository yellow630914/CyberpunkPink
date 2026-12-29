// 把裝著的技能帶進現實戰鬥（dev/work/M1-abilities.md 第四節；dev/work/M1b-skill-format.md）：
// 單位上的資料（unit.ready）、主動技能與姿態變成行動（ready 裡照內容註冊）、掮客招牌的「指揮」與「叫人」、
// 被動與共鳴變成修正（mods.ts）、反應（reactions.ts）、花費的減免是 action_ap 的修正（次數在 action.done 記）。
// 不 import 別的功能：技能自己用 run.attack 與 run.effects，不呼叫 features/combat 的行動。

import type { BattleActionDef, BattleInput, BenchEntry, BattlePick, BattlePickOption, BattleRun, BattleTarget, BattleTargetKind, BattleTargetOption, BattleUnit, BattleView, BattleWeapon, Kernel, RollPart } from '../../core'
import type { AttackResult } from '../../core'
import { BATTLE_SLOTS, BURST_TAG, BattleBlocked, WOUND_PARTS, coverAt, gradeDice, noteAttack, onField, otherSide, poolName, poolShort, unitAt, unitsOf, wielded } from '../../core'
import { aiDefsOf, registerAiStance } from './ai'
import type { Layer } from './column'
import { OVERCLOCK, colIn, colOf, gearBlocks, layerOf, liveCols } from './column'
import { companionAbilities, pathRows } from './companion'
import { endChanges, favorLines } from './end'
import { needsBlocks, rangeBlock, weaponKindName, whenBlocks, heldGun } from './conditions'
import { applySet, withStop } from './format'
import { instinctAction, registerInstinct, setupInstinct } from './instinct'
import { treeTierOf } from './learn'
import { featureTotal } from './mods'
import { netWeaponBlocks } from './netweapon'
import { startOnStart } from './onstart'
import { ransomChanges, registerRansom } from './ransom'
import { DISSECT_DAILY, DISSECT_TAG, dailyKindOf } from './daily'
import { carryStance, startOutStance } from './out'
import { startPrep, bringPrep } from './prep'
import { suppressAfter } from './suppress'
import { adminNeed, bumpUses, costOf, setupResources, usageBlocks, useOf } from './use'
import { flowTierOf } from './stats'
import { syncWallet } from './wallet'
import { teaseEntry, teaseOf } from './social'
import type { AbilityEntry, AbilityUse, ChooseEntry, MeatDef, PathEntry, PickDecl, UnitAbilities } from './types'
import { OWNER } from './types'
import { equippedOf, hasAbility, isRec, tierIn, unitAbilities } from './unitdata'
import { linkAction, registerLink } from './link'
import { abilityEntry, allAbilities, liveEquipped } from './outside'

export { unitAbilities }

// ---- 花費的減免（meat.cost、meat.weapon_cost） ----
// 裝著的被動技能讓「指定的主動技能」（cost.ability）或「用帶某個特性的武器攻擊一次」（weapon_cost.trait）改成只花 N 點。
// 做成花費的修正（action_ap）：核心問一個行動要花多少時，帶著行動的 id、行動的標籤（weapon_attack：用手上的武器攻擊一次）、
// 手上那一把武器與行動自己算的原價；這裡回答差幾點。不改武器、也不改行動：射擊是哪個功能的哪個行動，這裡不用知道。
// 寫了 per_turn 的只有每個回合的前幾次：用掉幾次記在 uses['turn:<被動技能 id>.discount']（核心每個回合開始清掉 'turn:' 開頭的鍵），
// 在行動做完的掛點（action.done）加一。同一個技能的 cost 與 weapon_cost 共用這個計數（定點射：要害射擊與狙擊槍的一槍合起來每回合省一次）。
// 監視的自動射擊、反應、技能裡附帶的攻擊不是「花了行動點的行動」，不經過這兩個地方，所以不會用掉次數。

const discountKey = (ab: AbilityEntry): string => `turn:${ab.id}.discount`

interface Discount {
  /** 給減免的那個被動技能 */
  by: AbilityEntry
  /** 改成花這麼多 */
  ap: number
  /** 每回合幾次；沒寫是每一次都算 */
  perTurn?: number
}

/**
 * 這一個行動套得上的減免裡最划算的那一筆（改完之後最便宜的；同一個行動不會疊兩筆）。
 * tags 是核心問花費時帶的標籤（行動的 id 在裡面），weapon 是手上那一把，base 是行動自己算的原價。
 * 每回合型的：這回合的次數用完了、或沒有比原價便宜，就不算。
 */
function discountFor(view: Pick<BattleView, 'k' | 'mode'>, u: BattleUnit, tags: readonly string[], weapon: BattleWeapon | undefined, base: number | undefined): Discount | undefined {
  if (base === undefined) return undefined
  let best: Discount | undefined
  for (const by of equippedOf(view, u)) {
    const m = colIn(view, u, by)
    const c = m?.cost && tags.includes(m.cost.ability) ? m.cost
      : m?.weapon_cost && tags.includes('weapon_attack') && weapon?.traits.includes(m.weapon_cost.trait) ? m.weapon_cost
        : undefined
    if (!c) continue
    if (c.per_turn !== undefined && ((u.uses[discountKey(by)] ?? 0) >= c.per_turn || c.ap >= base)) continue
    if (!best || c.ap < best.ap) best = { by, ap: c.ap, ...(c.per_turn !== undefined ? { perTurn: c.per_turn } : {}) }
  }
  return best
}

// ---- 條件 ----

/** attack 的條件：要拿著槍、彈匣夠。有 min_mag 時「彈匣空了」併進「彈匣裡要有幾格」那一條。 */
function attackBlocks(view: Pick<BattleView, 'k'>, u: BattleUnit, atk: NonNullable<MeatDef['attack']>, layer: Layer = 'meat'): string[] {
  // 內海：用裝著的攻擊構裝（沒有彈匣，近戰的構裝也行）；彈匣的條件是現實的（格式擋了 spend、min_mag）
  if (layer === 'net') return wielded(u) ? [] : ['手上沒有攻擊構裝。']
  // 機甲的近戰武器、拳頭也行（any_weapon）；每一件各打一次（each_weapon）要有一件還能用的
  if (atk.each_weapon) return liveWeapons(u).length ? [] : ['沒有還能用的武器。']
  if (typeof atk.any_weapon === 'string') return typedWeapon(u, atk.any_weapon) ? [] : [`沒有還能用的${weaponKindName(view, atk.any_weapon)}武器。`]
  if (atk.any_weapon) return wielded(u) ? [] : ['手上沒有武器。']
  const w = heldGun(u)
  if (!w) return ['要拿著槍才能用。']
  if (atk.min_mag !== undefined) return (w.mag?.now ?? 0) < atk.min_mag ? [`彈匣裡要有 ${atk.min_mag} 格以上才能連射。`] : []
  // 花固定幾格（點放）：彈匣裡要有那麼多；不花彈匣的（火力牆）看有沒有彈
  if (typeof atk.spend === 'number' && !atk.free_mag) return w.mag && w.mag.now < atk.spend ? [`彈匣裡要有 ${atk.spend} 格以上才能用。`] : []
  return w.mag && w.mag.now < 1 ? ['彈匣空了，要先換彈。'] : []
}

/** 機體上每一件還能用的武器（沒被打掉的、彈匣不空的）：each_weapon 各打一次。沒有機體時就是身上拿得出手的。 */
const liveWeapons = (u: BattleUnit): BattleWeapon[] => u.weapons.filter((w) => !u.hull?.off?.includes(w.id) && !(w.mag && w.mag.now < 1))

/** 機體上第一件還能用的、類型或特性是 kind 的武器（撞過去！的 melee）。 */
const typedWeapon = (u: BattleUnit, kind: string): BattleWeapon | undefined => liveWeapons(u).find((w) => w.class === kind || w.traits.includes(kind))

/**
 * 這一次實際用的 meat：別的裝著的技能的 alter 改在上面（路徑照那個技能 meat 裡的）。
 * 有 as_pick 的要玩家這一步開了那個選項（input.pick[key] 是 true）才算；沒給 input（問條件、問目標時）一律不算 as_pick 的。
 */
function effectiveMeat(view: Pick<BattleView, 'k' | 'mode'>, u: BattleUnit, ab: AbilityEntry, input?: BattleInput): MeatDef {
  const base = colOf(ab, layerOf(view))!
  let m: Record<string, unknown> | undefined
  for (const other of equippedOf(view, u)) {
    for (const alt of colIn(view, u, other)?.alter ?? []) {
      if (alt.ability !== ab.id) continue
      if (alt.as_pick && input?.pick?.[alt.as_pick.key] !== true) continue
      if (alt.when && whenBlocks(view as BattleView, u, alt.when).length) continue
      m = applySet(m ?? (base as Record<string, unknown>), alt.set)
    }
  }
  return (m ?? base) as MeatDef
}

const TARGET_KIND = {
  enemy: 'foe', ally: 'ally', self: 'none', none: 'none', ally_slot: 'ally_slot', enemy_slot: 'foe_slot', foe_slot: 'foe_slot',
  ally_or_self: 'unit', near: 'unit', downed_near: 'unit', own_overlay: 'overlay', foe_overlay: 'overlay',
  any_slot: 'mixed', foe_any: 'mixed', pinned_near: 'unit',
} as const

/** 一欄的目標在核心是哪一種（誘惑攻擊、誘導打的是敵人）。 */
const kindOfCol = (m: MeatDef): BattleTargetKind => TARGET_KIND[m.tease || m.lure ? 'enemy' : (m.target ?? 'none')] ?? 'none'

/** 目標是人的技能：現在可以選的候選（不看 needs 與距離）。 */
function candidates(view: BattleView, u: BattleUnit, m: MeatDef): BattleUnit[] {
  const b = view.battle
  switch (m.target) {
    case 'enemy': return unitsOf(b, otherSide(u.side))
    case 'ally': return unitsOf(b, u.side).filter((t) => t.id !== u.id)
    case 'ally_or_self':
    case 'near': return unitsOf(b, u.side)
    // 倒下的：生命歸零（down）與餘韻疊滿昏過去（burnout）都列出來；昏過去的選不了（targetsOf 寫出原因），拉回來只收 down
    case 'downed_near': return Object.values(b.units).filter((t) => t.side === u.side && (t.out === 'down' || t.out === 'burnout') && t.id !== u.id && t.slot >= 1)
    // 被釘住的隊友（內海；拉回來的內海欄，M7-skill-keys K11）
    case 'pinned_near': return Object.values(b.units).filter((t) => t.side === u.side && t.out === 'pinned' && t.id !== u.id && t.slot >= 1)
    // 敵方的人（敵方掛著的一台另外列：targetsOf）
    case 'foe_any': return unitsOf(b, otherSide(u.side))
    default: return []
  }
}

const pathName = (view: Pick<BattleView, 'k'>, id: string): string => view.k.content.get<PathEntry>('path', id)?.name ?? id

const adjacentTo = (u: BattleUnit, t: BattleUnit): boolean => Math.abs(t.slot - u.slot) === 1

function targetsOf(view: BattleView, u: BattleUnit, m: MeatDef): BattleTargetOption[] {
  const atk = m.attack
  const needsUnit = !!(m.attack || m.apply)
  switch (m.target) {
    case 'enemy':
    case 'ally':
    case 'ally_or_self':
    case 'near':
    case 'downed_near':
    case 'pinned_near':
    case 'foe_any': {
      const people = candidates(view, u, m).map((t): BattleTargetOption => {
        const blocks: string[] = []
        if (m.target === 'near' && t.id !== u.id && !adjacentTo(u, t)) blocks.push(`${t.name}不在相鄰的格子，只能對自己或相鄰的隊友用。`)
        if (m.target === 'downed_near' && !adjacentTo(u, t)) blocks.push(`${t.name}不在相鄰的格子，只能對相鄰倒下的隊友用。`)
        if (m.target === 'pinned_near' && !adjacentTo(u, t)) blocks.push(`${t.name}不在相鄰的格子，只能對相鄰被釘住的隊友用。`)
        if (m.target === 'downed_near' && t.out === 'burnout') blocks.push(`${t.name}是餘韻疊滿再過載才昏過去的，不是因為生命值歸零倒下，這一招拉不回來。`)
        blocks.push(...needsBlocks(view, t, m.needs))
        const far = rangeBlock(u, t.slot, m.range)
        if (far) blocks.push(far)
        // 幾種用法挑一種：每一種對這個人的條件都不成立，這個人就選不了
        if (m.choose?.length && m.choose.every((c) => needsBlocks(view, t, c.needs).length > 0)) blocks.push(...new Set(m.choose.flatMap((c) => needsBlocks(view, t, c.needs))))
        const w = wielded(u)
        return {
          target: { unit: t.id }, blocks,
          ...(m.target === 'enemy' && atk && w ? { hint: { hit: view.hitChance(u, t, w, { aimed: atk.aimed, hit: atk.hit, tags: ['skill'] }) } } : {}),
        }
      })
      if (m.target !== 'foe_any') return people
      // 敵方的人或敵方沒被擊落的一台（收買：一隻雜兵蕾絲或一個守衛程式；needs 只看人）
      const things = view.battle.overlays
        .filter((o) => !o.down && o.side !== u.side)
        .map((o): BattleTargetOption => ({ target: { overlay: o.id }, blocks: rangeBlock(u, o.slot, m.range) ? [rangeBlock(u, o.slot, m.range)!] : [] }))
      return [...people, ...things]
    }
    case 'any_slot': {
      // 任何一方的一格（改寫地形）：用法寫了 side 的，那一方的格子才有用法可選；一種都用不上的格子灰掉
      const sides = [otherSide(u.side), u.side] as const
      return sides.flatMap((side) => Array.from({ length: BATTLE_SLOTS }, (_, i) => i + 1).map((slot) => {
        const blocks: string[] = []
        if (needsUnit && !unitAt(view.battle, side, slot)) blocks.push('那一格沒有人。')
        const far = side !== u.side ? rangeBlock(u, slot, m.range) : null
        if (far) blocks.push(far)
        if (m.choose?.length && m.choose.every((c) => c.side !== undefined && c.side !== (side === u.side ? 'ally' : 'foe'))) blocks.push(`${side === u.side ? '我方' : '敵方'}的格子沒有用法可以選。`)
        return { target: { side, slot }, blocks }
      }))
    }
    case 'ally_slot':
    case 'enemy_slot':
    case 'foe_slot': {
      const side = m.target === 'ally_slot' ? u.side : otherSide(u.side)
      return Array.from({ length: BATTLE_SLOTS }, (_, i) => i + 1).map((slot) => ({
        target: { side, slot },
        blocks: [...(needsUnit && !unitAt(view.battle, side, slot) ? ['那一格沒有人。'] : []), ...(rangeBlock(u, slot, m.range) ? [rangeBlock(u, slot, m.range)!] : [])],
      }))
    }
    case 'own_overlay':
    case 'foe_overlay': {
      const mine = m.target === 'own_overlay'
      return view.battle.overlays
        .filter((o) => !o.down && (mine ? o.side === u.side && o.owner === u.id : o.side !== u.side))
        .map((o) => ({ target: { overlay: o.id }, blocks: rangeBlock(u, o.slot, m.range) ? [rangeBlock(u, o.slot, m.range)!] : [] }))
    }
    default:
      return []
  }
}

function unitOfTarget(run: BattleRun, u: BattleUnit, m: MeatDef, target: BattleTarget | null): BattleUnit | undefined {
  if (m.target === 'self') return u
  if (!target) return undefined
  if ('unit' in target) return run.unit(target.unit)
  if ('slot' in target && 'side' in target) return unitAt(run.battle, target.side, target.slot)
  return undefined
}

/**
 * 主動技能的 attack：照鍵組出 run.attack 的選項，打完之後的壓制（suppress.ts）。回傳最後一擊的結果（沒有打的是 undefined；each_weapon 是最後一件的）。
 * M6-mech-skills：each_weapon 機體每一件還能用的武器各打一次（各擲命中，hit 每一下都算）；any_weapon 手上拿什麼就用什麼（近戰也行）；cover_double 這一擊對遮蔽的傷害加倍（用一份遮蔽倍率乘二的武器複本打，彈匣還是同一份）。
 */
function doAttack(run: BattleRun, u: BattleUnit, ab: AbilityEntry, m: MeatDef, target: BattleUnit, part: unknown, spentRam?: number): AttackResult | undefined {
  const atk = m.attack!
  const w = wielded(u)
  // 花掉的格數：spend 'all' 是彈匣現在的全部（內海：行動做完才知道實際花掉的 RAM，spentRam），數字是那麼多格，沒寫是 1 格；free_mag 的格數照算（傷害、壓制），只是不扣彈匣
  const spent = atk.spend === 'all' ? (spentRam ?? w?.mag?.now ?? 1) : typeof atk.spend === 'number' ? atk.spend : 1
  const weapons = atk.each_weapon ? liveWeapons(u) : typeof atk.any_weapon === 'string' ? [typedWeapon(u, atk.any_weapon)] : [undefined]
  let result: AttackResult | undefined
  // 壓制的 DC 加開火那一把的 suppress_dc（each_weapon 是最後一件）
  let fired: BattleWeapon | undefined
  for (const each of weapons) {
    if (result && (target.out || u.out)) break
    const base = each ?? w
    fired = base
    const weapon = atk.cover_double && base ? { ...base, coverMult: base.coverMult * 2 } : each
    // free_mag 不扣彈匣，核心看不到花了幾格：照算的格數 2 以上、武器有彈匣，自己帶 burst（M7-DD3，GD3；扣彈匣的由核心標）
    const burst = atk.free_mag && spent >= 2 && !!base?.mag
    const tags = m.tags?.includes(OVERCLOCK) ? ['skill', OVERCLOCK] : ['skill']
    result = run.attack(u, target, {
      aimed: atk.aimed, hit: atk.hit, label: ab.name, tags: burst ? [...tags, BURST_TAG] : tags,
      ...(weapon ? { weapon } : {}),
      ...(atk.spend !== undefined ? { spend: atk.free_mag ? 0 : spent } : {}),
      ...(atk.dice === 'spent_minus_1' ? { dice: spent - 1 } : {}),
      ...(typeof part === 'string' ? { part } : {}),
    })
  }
  if (result && atk.suppress && !atk.suppress.auto && !result.aborted) suppressAfter(run, u, target, atk.suppress, spent, fired)
  return result
}

/** 換位子：選的隊友和另一名相鄰的隊友交換位置，不花他們的行動點。 */
function doSwap(run: BattleRun, u: BattleUnit, target: BattleUnit, withId: unknown): void {
  const mate = typeof withId === 'string' ? run.battle.units[withId] : undefined
  if (!mate || mate.id === u.id || mate.id === target.id || mate.side !== u.side || !onField(mate) || Math.abs(mate.slot - target.slot) !== 1) throw new BattleBlocked(['要選兩名相鄰的隊友。'])
  run.move(target, mate.slot)
}

/** 主動技能的圖示：瞄準過的一槍是準星（aim），把彈匣打光的是連射（burst），其餘是技能的晶片（skill）。 */
const iconOf = (m: MeatDef): string => (m.attack?.spend === 'all' ? 'burst' : m.attack?.aimed ? 'aim' : 'skill')

// ---- 目標以外要選的 ----

/**
 * 宣告的 pick 的選項：場上的人或格子。技能的目標是人的時候，選的人不能就是目標自己（「另一個敵人」「和誰對調」）：
 * 每個選項只對「不是它自己」的目標適用（for），宣告與行動才對得上。
 */
function declaredOptions(view: BattleView, u: BattleUnit, kind: 'foe' | 'ally' | 'ally_slot' | 'foe_slot', adjacent = false, targets: BattleUnit[] = [], decl?: Pick<PickDecl, 'needs' | 'range'>): BattlePickOption[] {
  const b = view.battle
  const apart = (t: BattleUnit): Pick<BattlePickOption, 'for'> => (targets.length ? { for: targets.filter((x) => x.id !== t.id).map((x): BattleTarget => ({ unit: x.id })) } : {})
  // 宣告裡的條件（needs、range）：不符合的選項灰掉，寫出原因（傾城的第二個目標：有橋、距離 2 以內）
  const declared = (t: BattleUnit): string[] => [...needsBlocks(view, t, decl?.needs), ...(rangeBlock(u, t.slot, decl?.range) ? [rangeBlock(u, t.slot, decl?.range)!] : [])]
  if (kind === 'foe') return unitsOf(b, otherSide(u.side)).map((t) => ({ value: t.id, label: t.name, blocks: declared(t), at: { unit: t.id } as BattleTarget, ...apart(t) }))
  if (kind === 'ally') {
    return unitsOf(b, u.side).filter((t) => t.id !== u.id).map((t) => ({
      value: t.id, label: t.name, blocks: [...(adjacent && !adjacentTo(u, t) ? [`${t.name}不在相鄰的格子，只能選和自己相鄰的隊友。`] : []), ...declared(t)], at: { unit: t.id } as BattleTarget, ...apart(t),
    }))
  }
  const side = kind === 'ally_slot' ? u.side : otherSide(u.side)
  return Array.from({ length: BATTLE_SLOTS }, (_, i) => i + 1).map((slot) => ({ value: slot, label: `第 ${slot} 格`, blocks: [], at: { side, slot } as BattleTarget }))
}

/**
 * 單位上 ext.summons.drones 的每一台（pick 的 kind 是 drone：選放出哪一台）。值是第幾台（給 drone.deploy 的 drone 讀），
 * 這一場已經放出去、被擊落的灰掉（狀態記在操作者的 uses['drone:<索引>']，1 是放出去了、2 是被擊落了：features/summons 寫的，這裡只讀資料不 import）。
 */
function droneOptions(u: BattleUnit): BattlePickOption[] {
  const s = u.ext.summons
  const list = isRec(s) && Array.isArray(s.drones) ? s.drones : []
  return list.filter(isRec).map((d, i) => ({
    value: i, label: typeof d.name === 'string' ? d.name : String(d.kind ?? `第 ${i + 1} 台`),
    blocks: u.uses[`drone:${i}`] === 1 ? ['這一台已經放出去了。'] : u.uses[`drone:${i}`] === 2 ? ['這一台被擊落了，這一場不能再放。'] : [],
  }))
}

/**
 * 敵方沒被擊落的每一台掛著的東西（pick 的 kind 是 foe_overlay：管理員接管哪一台）。值是那一台的 id（核心 who: 'foe_overlay' 讀 pick.overlay），
 * at 指到那一台；畫面用 choice 列出。
 */
function overlayOptions(view: BattleView, u: BattleUnit): BattlePickOption[] {
  return view.battle.overlays
    .filter((o) => !o.down && o.side !== u.side)
    .map((o) => ({ value: o.id, label: o.name, blocks: [], at: { overlay: o.id } as BattleTarget }))
}

/**
 * 候補（pick 的 kind 是 bench）：view.bench 列出來的每一個人，值是候補的 id；現在叫不了的列著並帶原因（blocks）。
 * 增援的效果 call_in 讀 pick[key] 去叫他（run.callIn）。
 */
function benchOptions(view: BattleView, u: BattleUnit, path?: string): BattlePickOption[] {
  return benchOf(view, u, path).map((b) => ({ value: b.id, label: b.name, blocks: [...b.blocks] }))
}

/** 候補（可以只列名冊上帶某條路數的人：pick 的 path；名冊的人是 { from: 'actor', id }，路數看角色的 ext.paths）。 */
export function benchOf(view: Pick<BattleView, 'bench' | 'state'>, u: BattleUnit, path?: string): BenchEntry[] {
  const list = view.bench(u.side)
  if (path === undefined) return list
  return list.filter((b) => {
    const id = b.ref.from === 'actor' && typeof b.ref.id === 'string' ? b.ref.id : b.id
    return pathRows(view.state, id).some((r) => r.path === path)
  })
}

/** 這個技能有 bench 的選擇、而且名冊上現在一個叫得到的人都沒有：灰掉並寫原因（沒有人可以選，行動沒有意義）。 */
function benchBlocks(view: BattleView, u: BattleUnit, m: MeatDef): string[] {
  const decl = m.picks?.find((d) => d.kind === 'bench' && (d.required ?? true))
  if (!decl) return []
  const list = benchOf(view, u, decl.path)
  if (!list.length) return [decl.path ? `名冊上沒有帶「${pathName(view, decl.path)}」路數的人可以叫來。` : '名冊上沒有可以叫來的人。']
  if (list.every((b) => b.blocks.length > 0)) return ['名冊上的人現在都叫不來（看每個人旁邊的原因）。']
  return []
}

/** 一個數字加千分位（「3,600」）。 */
const grouped = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')

/** 用法自己的價錢寫在名字後面的那一段（「900 C$」「3 RAM」）：只列這一項自己寫的鍵（M7-skill-keys K2）。 */
function priceText(cost: Record<string, number>, own: Pick<AbilityUse, 'ap' | 'ram' | 'cash' | 'favor'>): string {
  const parts: string[] = []
  if (own.cash !== undefined) parts.push(`${grouped(cost.cash ?? 0)} C$`)
  if (own.ram !== undefined) parts.push(`${cost.ram ?? 0} RAM`)
  if (own.ap !== undefined) parts.push(`${cost.ap} 點行動點`)
  if (own.favor !== undefined) parts.push(`1 個${poolName(`favor_${own.favor}`)}`)
  return parts.join('、')
}

/**
 * 幾種用法挑一種：選項的條件（when）灰掉自己的原因；目標的條件（needs）照選的那個人判斷，不符合的人各有原因（off：選了他這一項灰掉、寫原因）；
 * 目標是任何一方的一格（any_slot）時，寫了 side 的只對那一方的格子適用（for）。
 * 有自己的價錢的（choose[].use；給了 ab 才算）：名字後面接算好的價錢，付不起的灰掉並寫缺多少（M7-skill-keys K2）。
 */
function chooseOptions(view: BattleView, u: BattleUnit, m: MeatDef, ab?: AbilityEntry): BattlePickOption[] {
  const units = candidates(view, u, m)
  const slotsOf = (side: 'ally' | 'foe'): BattleTarget[] => Array.from({ length: BATTLE_SLOTS }, (_, i): BattleTarget => ({ side: side === 'ally' ? u.side : otherSide(u.side), slot: i + 1 }))
  return (m.choose ?? []).map((c) => {
    const blocks = whenBlocks(view, u, c.when)
    let label = c.label
    if (ab && c.use) {
      const cost = costOf(view, u, ab, c.use)
      const price = priceText(cost, c.use)
      if (price) label = `${c.label}（${price}）`
      for (const [pool, v] of Object.entries(cost)) {
        if (pool === 'ap' || !(pool in c.use || (pool.startsWith('favor_') && c.use.favor !== undefined))) continue
        const have = u.pools[pool]?.now ?? 0
        if (v > have) blocks.push(poolShort(pool, v, have))
      }
      if (c.use.ap !== undefined && cost.ap > u.ap.now) blocks.push(`行動點不夠（要 ${cost.ap} 點，現在 ${u.ap.now} 點）。`)
    }
    const whys = c.needs ? units.map((t) => ({ target: { unit: t.id } as BattleTarget, blocks: needsBlocks(view, t, c.needs) })) : []
    return {
      value: c.key, label, blocks,
      ...(c.needs ? { for: whys.filter((x) => x.blocks.length === 0).map((x) => x.target), off: whys.filter((x) => x.blocks.length > 0) } : {}),
      ...(m.target === 'any_slot' && c.side ? { for: slotsOf(c.side) } : {}),
    }
  })
}

/** 這一步選的那一個用法（choose 裡 key 等於 pick[choiceKey] 的那一項）；沒選、沒有用法是 undefined。 */
const chosenEntry = (m: MeatDef | null | undefined, input?: BattleInput): ChooseEntry | undefined => (m?.choose?.length ? m.choose.find((c) => c.key === input?.pick?.[choiceKey(m)]) : undefined)

/** 這個技能會打出瞄準過的一擊（attack.aimed，或 do 裡有 aimed 的 attack）：打出重創時部位由玩家選（pick.part）。 */
const wantsPart = (m: MeatDef, layer: Layer = 'meat'): boolean => layer === 'meat' && !!(m.attack?.aimed || m.do?.some((e) => e.op === 'attack' && e.aimed === true) || m.choose?.some((c) => c.do.some((e) => e.op === 'attack' && e.aimed === true)))

/** 技能的目標是人、選的也是人（foe、ally）時，選的不能是目標自己：回傳可以當目標的那些人（沒有這回事就是空的）。 */
function pickTargets(view: BattleView, u: BattleUnit, m: MeatDef, kind: string): BattleUnit[] {
  return (kind === 'foe' || kind === 'ally') && m.target && ['enemy', 'ally', 'ally_or_self', 'near', 'downed_near'].includes(m.target) ? candidates(view, u, m) : []
}

const choiceKey = (m: MeatDef): string => m.picks?.find((p) => p.kind === 'choice')?.key ?? 'choice'

/**
 * 主動技能除了目標還要選的東西：瞄準過的一槍可以指定部位（pick.part）；換位子要選另一名相鄰的隊友（pick.with）；
 * meat.picks 宣告的；meat.choose 的用法（一個 choice）；別的技能的 alter 用 as_pick 多出來的開關。
 */
function picksOf(view: BattleView, u: BattleUnit, ab: AbilityEntry, m: MeatDef): BattlePick[] {
  const out: BattlePick[] = []
  if (wantsPart(m, layerOf(view))) {
    // 瞄準過的射擊打出重創時，部位由攻擊者選（COMBAT_SYSTEM 第 6 節）；不選就照擲的
    out.push({ key: 'part', label: '瞄準哪個部位', kind: 'choice', required: false, options: WOUND_PARTS.map((p) => ({ value: p.id, label: p.name, blocks: [] })) })
  }
  if (m.free_move?.swap_adjacent_pair) {
    const mates = unitsOf(view.battle, u.side).filter((t) => t.id !== u.id)
    const options = mates
      .map((mate) => ({ mate, near: mates.filter((t) => t.id !== mate.id && Math.abs(t.slot - mate.slot) === 1).map((t): BattleTarget => ({ unit: t.id })) }))
      .filter((x) => x.near.length > 0)
      .map((x) => ({ value: x.mate.id, label: x.mate.name, blocks: [], at: { unit: x.mate.id } as BattleTarget, for: x.near }))
    out.push({ key: 'with', label: '和誰交換', kind: 'ally', required: true, options })
  }
  for (const d of m.picks ?? []) {
    // 只有選了某個用法才要選的（for_choice）：宣告帶 when，畫面的「還缺什麼」照它（核心 pickProblems）
    const when = d.for_choice !== undefined ? { when: { key: choiceKey(m), value: d.for_choice } } : {}
    if (d.kind === 'choice') out.push({ key: d.key, label: d.label, kind: 'choice', required: d.required ?? true, options: chooseOptions(view, u, m, ab) })
    else if (d.kind === 'drone') out.push({ key: d.key, label: d.label, kind: 'choice', required: d.required ?? true, options: droneOptions(u), ...when })
    else if (d.kind === 'foe_overlay') out.push({ key: d.key, label: d.label, kind: 'choice', required: d.required ?? true, options: overlayOptions(view, u), ...when })
    else if (d.kind === 'bench') out.push({ key: d.key, label: d.label, kind: 'choice', required: d.required ?? true, options: benchOptions(view, u, d.path), ...when })
    else out.push({ key: d.key, label: d.label, kind: d.kind, required: d.required ?? true, options: declaredOptions(view, u, d.kind, d.adjacent === true, d.apart ? pickTargets(view, u, m, d.kind) : [], d), ...when })
  }
  if (m.choose?.length && !m.picks?.some((p) => p.kind === 'choice')) out.push({ key: 'choice', label: '用法', kind: 'choice', required: true, options: chooseOptions(view, u, m, ab) })
  for (const other of equippedOf(view, u)) {
    for (const alt of colIn(view, u, other)?.alter ?? []) {
      if (alt.ability === ab.id && alt.as_pick) out.push({ key: alt.as_pick.key, label: alt.as_pick.label, kind: 'toggle', required: false, options: [{ value: true, label: alt.as_pick.label, blocks: [] }] })
    }
  }
  return out
}

/**
 * 做的時候照宣告查：一定要選的有沒有選、選的在不在選項裡、選的用法條件成不成立。
 * 用法自己的價錢（choose[].use）不在這裡查：做到這裡時核心已經照這一步的花費檢查並扣掉了（performAction），再查一次會把剛付掉的錢當成不夠。
 */
function checkPicks(run: BattleRun, u: BattleUnit, m: MeatDef, input: BattleInput, target: BattleUnit | undefined, at?: BattleTarget | null): void {
  for (const d of m.picks ?? []) {
    // 只有選了某個用法才要選的：選的不是那個用法就不看它（M7-skill-keys K13）
    if (d.for_choice !== undefined && input.pick?.[choiceKey(m)] !== d.for_choice) continue
    const options = d.kind === 'choice' ? chooseOptions(run, u, m) : d.kind === 'drone' ? droneOptions(u) : d.kind === 'foe_overlay' ? overlayOptions(run, u) : d.kind === 'bench' ? benchOptions(run, u, d.path) : declaredOptions(run, u, d.kind, d.adjacent === true, [], d)
    const v = input.pick?.[d.key]
    if (d.apart && v !== undefined && target && v === target.id && pickTargets(run, u, m, d.kind).length) throw new BattleBlocked([`${d.label}不能選${target.name}（和目標是同一個人）。`])
    if (v === undefined) {
      if ((d.required ?? true) && options.length) throw new BattleBlocked([`要選${d.label}。`])
      continue
    }
    const picked = options.find((o) => o.value === v)
    if (!picked) throw new BattleBlocked([`${d.label}：沒有這個選項。`])
    if (picked.blocks.length) throw new BattleBlocked(picked.blocks)
  }
  if (m.choose?.length) {
    const key = choiceKey(m)
    const v = input.pick?.[key]
    const decl = m.picks?.find((p) => p.kind === 'choice')
    if (v === undefined) {
      if (decl?.required === false) return
      throw new BattleBlocked(['要選用法。'])
    }
    const entry = m.choose.find((c) => c.key === v)
    if (!entry) throw new BattleBlocked(['用法：沒有這個選項。'])
    const why = [...whenBlocks(run, u, entry.when), ...(target ? needsBlocks(run, target, entry.needs) : [])]
    // 目標是任何一方的一格：寫了 side 的用法只能選那一方的格子（改寫地形：防爆門放在我方、引爆與拆掩體在敵方）
    if (m.target === 'any_slot' && entry.side && at && 'side' in at && (at.side === u.side ? 'ally' : 'foe') !== entry.side) why.push(`「${entry.label}」只能選${entry.side === 'ally' ? '我方' : '敵方'}的格子。`)
    if (why.length) throw new BattleBlocked(why)
  }
}

// ---- 行動 ----

/** 管理行動的消耗：先走效果 net.admin_spend（次數不夠它丟 BattleBlocked；features/netcombat 註冊，這裡不 import）。 */
function payAdmin(run: BattleRun, u: BattleUnit, ab: AbilityEntry, layer: Layer): void {
  const n = adminNeed(ab, layer)
  if (n > 0) run.effects([{ op: 'net.admin_spend', who: 'self', n, amount: n }], { user: u, target: { unit: u.id }, source: { kind: 'ability', id: ab.id, name: ab.name }, n: { tier: tierIn(u, ab.path) } })
}

/** 這個技能的欄裡，當成行動的有哪幾層（主動技能：有目標、效果清單或用法的那一欄；pending 的不算）。 */
function actionLayers(ab: AbilityEntry): Layer[] {
  return (['meat', 'net'] as const).filter((l) => {
    const m = colOf(ab, l)
    return (ab.kind === 'active' || m?.action === true) && !!m && !m.pending && !!(m.target || m.do || m.choose)
  })
}

/** 行動圓環上的圖示（兩欄都有時先看現實那一欄）。 */
function iconFor(ab: AbilityEntry): string {
  const m = ab.meat && !ab.meat.pending ? ab.meat : ab.net
  return m ? iconOf(m) : 'skill'
}

/**
 * 主動技能的行動。兩欄都有的技能是同一個行動，執行時照戰場選欄與選 use（layers 是有欄的那幾層，也是行動的 modes）；
 * 專屬構裝（unique）淺檔、帶 overclock 標籤的行動淺檔都灰掉並寫原因（欄本身不被拿掉：column.ts 的 gearBlocks）。
 */
function skillAction(ab: AbilityEntry, order: number, layers: Layer[]): BattleActionDef {
  const m0 = colOf(ab, layers[0]!)!
  const colNow = (v: Pick<BattleView, 'mode'>): MeatDef | null => {
    const l = layerOf(v)
    return layers.includes(l) ? colOf(ab, l) : null
  }
  const hasPicks = (v: Pick<BattleView, 'k' | 'mode'>, u: BattleUnit): boolean => {
    const m = colNow(v)
    return !!(m && (wantsPart(m, layerOf(v)) || m.free_move?.swap_adjacent_pair || m.picks || m.choose || equippedOf(v, u).some((o) => colIn(v, u, o)?.alter?.some((a) => a.ability === ab.id && a.as_pick))))
  }
  const blocksOf = (v: BattleView, u: BattleUnit): string[] => {
    const m = colNow(v) ? effectiveMeat(v, u, ab) : undefined
    if (!m) return ['這個技能在這個戰場沒有效果。']
    return [...usageBlocks(v, u, ab), ...gearBlocks(u, m), ...whenBlocks(v, u, m.when), ...(m.attack ? attackBlocks(v, u, m.attack, layerOf(v)) : []), ...netWeaponBlocks(v, u, m), ...benchBlocks(v, u, m)]
  }
  const actionTags = [...new Set(layers.flatMap((l) => [...(colOf(ab, l)?.action_tags ?? []), ...(colOf(ab, l)?.tags?.includes(OVERCLOCK) ? [OVERCLOCK] : [])]))]
  return {
    id: ab.id, owner: OWNER, name: ab.name, desc: ab.text, group: 'skill', icon: iconFor(ab), modes: [...layers],
    ...(actionTags.length ? { tags: actionTags } : {}),
    // 目標種類：註冊時寫第一層的；實際照這一場的戰場選欄回答（M7-skill-keys K1：現實欄與內海欄可以不同，例：撞過去！現實打一台、內海打人）
    target: kindOfCol(m0), order,
    targetIn: (v) => {
      const m = colNow(v)
      return m ? kindOfCol(m) : kindOfCol(m0)
    },
    has: (v, u) => hasAbility(u, ab.id) && !!colNow(v),
    // 技能自己的消耗（行動點、RAM、現金、人情；照戰場選 use.meat 或 use.net）；選了有自己價錢的用法，蓋過同名的鍵（choose[].use）；
    // 別的被動技能給的減免（meat.cost）是花費的修正，核心會加上去
    cost: (v, u, input) => costOf(v, u, ab, colNow(v) ? chosenEntry(effectiveMeat(v, u, ab, input), input)?.use : undefined),
    blocks: (v, u) => blocksOf(v, u),
    targets: (v, u) => (colNow(v) ? targetsOf(v, u, effectiveMeat(v, u, ab)) : []),
    picks: (v, u) => (hasPicks(v, u) ? picksOf(v, u, ab, effectiveMeat(v, u, ab)) : []),
    // 敵人的招牌行動（與寫了 ai 的技能）：AI 用的分數與目標
    ...aiDefsOf(ab, { meat: (v, u) => effectiveMeat(v, u, ab), blocks: blocksOf, targets: targetsOf, picks: (v, u, m) => picksOf(v, u, ab, m) }),
    run(run, u, target, input) {
      const layer = layerOf(run)
      // 隊伍共用的現金與人情：這一步的花費已經從自己的池扣了，先同步給隊友（效果裡的反應才不會再花一次）
      syncWallet(run)
      bumpUses(u, ab, layer, run)
      payAdmin(run, u, ab, layer)
      run.say(`${u.name}：${withStop(ab.name)}`, 'skill', { unit: u.id, ability: ab.id }, u)
      const m = effectiveMeat(run, u, ab, input)
      const t = unitOfTarget(run, u, m, target)
      if ((m.attack || m.apply || m.free_move) && !t) throw new BattleBlocked(['那一格沒有人。'])
      checkPicks(run, u, m, input, t, target)
      // 花掉全部 RAM 的技能：攻擊與效果要代「實際花了多少」（RAM 的減免之後），行動做完才知道（action.done 的 cost.ram），攻擊與效果留到那時再做
      const allRam = useOf(ab, layer).ram_all_min !== undefined
      const attacked = m.attack && !allRam ? doAttack(run, u, ab, m, t!, input.pick?.part) : undefined
      // 給的那一刻的樹階記在狀態上（M7-DD2：狀態自己的效果照給的人的階算）
      for (const a of m.apply ?? []) run.applyStatus(t!, a.status, { by: u, ...(a.until ? { until: a.until } : {}), n: { tier: tierIn(u, ab.path) } })
      if (m.free_move?.swap_adjacent_pair) doSwap(run, u, t!, input.pick?.with)
      if (!allRam) skillEffects(run, u, ab, m, target, input, undefined, attacked)
    },
  }
}

/** 效果清單：do，再加選的那一種用法的 do；同一個 last 傳下去（打倒了再…）。spent 是花掉全部 RAM 的技能實際花的點數。 */
function skillEffects(run: BattleRun, u: BattleUnit, ab: AbilityEntry, m: MeatDef, target: BattleTarget | null, input: BattleInput, spent?: number, attacked?: AttackResult): void {
  // 導流技能（col.flow）：公式裡的 tier 是導流階（衍生數值 flow_tier），夾在 cap 以內
  const tier = m.flow ? Math.min(flowTierOf(run, u), m.flow.cap ?? Number.POSITIVE_INFINITY) : tierIn(u, ab.path)
  const base = {
    user: u, target: m.target === 'self' ? { unit: u.id } : target, source: { kind: 'ability' as const, id: ab.id, name: ab.name }, pick: input.pick ?? {},
    n: { tier, ...(spent !== undefined ? { spent } : {}) }, last: {},
  }
  // 技能自己的 attack 先打過了：它的結果寫進 last（do 裡的 if: hit、miss 看得到；撞過去！命中才推一格）
  if (attacked) noteAttack(base.last, attacked)
  if (m.do?.length) run.effects(m.do, base)
  const entry = m.choose?.find((c) => c.key === input.pick?.[choiceKey(m)])
  if (entry) run.effects(entry.do, base)
}

/** 姿態這一次是第幾輪開的（M7-skill-mech-a K15：stance_rounds 從開打帶進來的算第 1 輪）。 */
const STANCE_SINCE = 'stance_since'

/**
 * 姿態的時限（M7-skill-mech-a K15，護航編隊「只在第一回合」）：每一輪開始時，開著的姿態寫了 stance_rounds，
 * 而這一輪已經超過「開的那一輪 + stance_rounds − 1」（開打帶進來的從第 1 輪算），自動收起（記一拍、做 do_off；不花行動點）。
 */
function expireStances(run: BattleRun): void {
  for (const u of Object.values(run.battle.units)) {
    if (!u.stance || u.out) continue
    const ab = abilityEntry(run.k, u.stance)
    const m = ab ? colOf(ab, layerOf(run)) : null
    if (!ab || !m?.stance_rounds) continue
    const since = u.uses[STANCE_SINCE] ?? 1
    if (run.battle.round <= since + m.stance_rounds - 1) continue
    delete u.stance
    delete u.uses[STANCE_SINCE]
    run.say(`${u.name}：${ab.name}的時間到了，收起來。`, 'skill', { unit: u.id, ability: ab.id, stance: 'off', expired: true }, u)
    if (m.do_off?.length) run.effects(m.do_off, { user: u, target: { unit: u.id }, source: { kind: 'ability', id: ab.id, name: ab.name }, n: { tier: tierIn(u, ab.path) } })
  }
}

/**
 * 姿態：開、關、換都花 use.ap；同時只能開一個（開另一個時前一個關掉）；開著的記在 unit.stance。
 * 兩欄都有的姿態是同一個行動，照戰場選欄（開關的效果、條件、消耗）；專屬構裝的姿態淺檔開不了。
 */
function stanceAction(ab: AbilityEntry, order: number, layers: Layer[]): BattleActionDef {
  const colNow = (v: Pick<BattleView, 'mode'>): MeatDef | null => {
    const l = layerOf(v)
    return layers.includes(l) ? colOf(ab, l) : null
  }
  const run1 = (run: BattleRun, u: BattleUnit, list: Array<Record<string, unknown>> | undefined, of: AbilityEntry, pick?: Record<string, unknown>): void => {
    if (list?.length) run.effects(list, { user: u, target: { unit: u.id }, source: { kind: 'ability', id: of.id, name: of.name }, n: { tier: tierIn(u, of.path) }, ...(pick ? { pick } : {}) })
  }
  // 開、關時要選的人（M7-skill-mech-a K16）：收起自己是自己的 off；開這一個時是開著的那一個的 off 加上這一個的 on
  const stancePicks = (v: BattleView, u: BattleUnit): BattlePick[] => {
    const m = colNow(v)
    if (!m) return []
    const prev = u.stance && u.stance !== ab.id ? abilityEntry(v.k, u.stance) : undefined
    const decls = u.stance === ab.id ? (m.stance_picks?.off ?? []) : [...((prev && colOf(prev, layerOf(v))?.stance_picks?.off) ?? []), ...(m.stance_picks?.on ?? [])]
    return decls.map((d) => ({ key: d.key, label: d.label, kind: d.kind as 'foe' | 'ally', required: d.required ?? false, options: declaredOptions(v, u, d.kind as 'foe' | 'ally', d.adjacent === true, [], d) }))
  }
  return {
    id: ab.id, owner: OWNER, name: ab.name, desc: ab.text, group: 'skill', icon: 'skill', modes: [...layers], target: 'none', order,
    has: (v, u) => hasAbility(u, ab.id) && !!colNow(v),
    cost: (v, u) => costOf(v, u, ab),
    picks: (v, u) => stancePicks(v, u),
    // 關掉自己開著的不看條件；開的時候才看次數與條件
    blocks: (v, u) => {
      const m = colNow(v)
      return u.stance === ab.id || !m ? [] : [...usageBlocks(v, u, ab), ...gearBlocks(u, m), ...whenBlocks(v, u, m.when)]
    },
    run(run, u, _target, input) {
      const layer = layerOf(run)
      const m = colOf(ab, layer)!
      const pick = input?.pick ?? {}
      syncWallet(run)
      if (u.stance === ab.id) {
        delete u.stance
        delete u.uses[STANCE_SINCE]
        run.say(`${u.name}：收起${ab.name}。`, 'skill', { unit: u.id, ability: ab.id, stance: 'off' }, u)
        run1(run, u, m.do_off, ab, pick)
        return
      }
      const prev = u.stance ? abilityEntry(run.k, u.stance) : undefined
      if (prev) {
        run.say(`${u.name}：收起${prev.name}。`, 'skill', { unit: u.id, ability: prev.id, stance: 'off' }, u)
        run1(run, u, colOf(prev, layer)?.do_off, prev, pick)
      }
      bumpUses(u, ab, layer, run)
      payAdmin(run, u, ab, layer)
      u.stance = ab.id
      u.uses[STANCE_SINCE] = run.battle.round
      run.say(`${u.name}：進入${ab.name}。`, 'skill', { unit: u.id, ability: ab.id, stance: 'on' }, u)
      run1(run, u, m.do_on, ab, pick)
    },
  }
}

// ---- 掮客的招牌：指揮與叫人 ----

function giveApAction(ab: AbilityEntry, order: number, layer: Layer = 'meat'): BattleActionDef {
  const net = layer === 'net'
  const id = net ? `${ab.id}.command` : `${ab.id}.give_ap`
  // 每回合最多讓幾點：現實是 1 ＋ 人面階數的一半（無條件捨去）＋ 修正（號令：+1）；內海是欄寫的 command.max（人面：1 點）＋ 修正
  const limit = (v: BattleView, u: BattleUnit) => (net ? colOf(ab, 'net')?.command?.max ?? 1 : 1 + Math.floor(tierIn(u, ab.path) / 2)) + featureTotal(v, u, 'give_ap_cap')
  return {
    id, owner: OWNER, name: '指揮', desc: '把自己的行動點讓給一名隊友，1 點換 1 點。', group: 'skill', icon: 'skill', modes: [layer], target: 'ally', order,
    has: (v, u) => hasAbility(u, ab.id) && (layerOf(v) !== layer || !!colIn(v, u, ab)),
    cost: () => ({ ap: 1 }),
    blocks: (v, u) => ((u.uses[`turn:${id}`] ?? 0) >= limit(v, u) ? [`這一回合已經讓了 ${limit(v, u)} 點，不能再讓。`] : []),
    targets: (v, u) => unitsOf(v.battle, u.side).filter((t) => t.id !== u.id).map((t) => ({ target: { unit: t.id }, blocks: t.ap.now >= t.ap.max ? ['他的行動點已經滿了。'] : [] })),
    run(run, u, target) {
      if (!target || !('unit' in target)) return
      const t = run.unit(target.unit)
      u.uses[`turn:${id}`] = (u.uses[`turn:${id}`] ?? 0) + 1
      t.ap.now = Math.min(t.ap.max, t.ap.now + 1)
      run.say(`${u.name}：指揮，把 1 點行動點讓給 ${t.name}。`, 'skill', { unit: u.id, ability: ab.id, to: t.id }, u)
      // 開著的姿態有 on_give_ap（號令）：拿到行動點的人多一段修正
      const stance = u.stance ? abilityEntry(run.k, u.stance) : undefined
      const list = stance ? colOf(stance, layerOf(run))?.on_give_ap : undefined
      if (stance && list?.length) run.effects(list, { user: u, target: { unit: t.id }, source: { kind: 'ability', id: stance.id, name: stance.name }, n: { tier: tierIn(u, stance.path) } })
    },
  }
}

/**
 * 叫人的支援射擊：名冊上的人開一槍，走一般的攻擊（`run.attack`：自然 1／20、要害、傷到那一格的遮蔽、hit／miss／crit 的紀錄都和別的射擊一樣）。
 * 數字是 SKILL_TREES 人面的叫人的暫定值：命中加值 4 ＋ 場景的等級 × 2，傷害 3 ＋ 等級骰顆 d6 的物理傷害（dev/adr/0013 D12）。
 * 命中再加修正 call_hit（人脈：+2）。
 * 用一把臨時的武器：不扣距離（和無人機一樣）、不吃彈匣、打遮蔽的倍率照手槍（×0.25，同為 3d6 的基礎）。
 */
function supportWeapon(run: BattleRun, u: BattleUnit): BattleWeapon {
  return {
    id: 'support', name: '支援', class: 'support', dice: 3 + gradeDice(run.battle.grade), flat: 0, type: 'physical', range: [1, 7], pierce: 0,
    hit: 4 + run.battle.grade * 2 + featureTotal(run, u, 'call_hit'), attr: 'charm', skill: 'streetwise', coverMult: 0.25, traits: [],
  }
}

const CALL_NAME: Record<string, string> = {
  cover_up: '補遮蔽：替我方一格補一級遮蔽', cover_down: '拆遮蔽：拆掉敵方一格的一級遮蔽', shot: '支援射擊：朝一個敵人開一槍',
  heal: '回復：替一名隊友回復生命', vent: '排感載：替一名隊友排掉感載',
}

function callAction(ab: AbilityEntry, order: number): BattleActionDef {
  const id = `${ab.id}.call`
  // 叫人的選項與數字可以被別的技能改（我有認識的人：alter 多兩個選項）；每場次數吃修正 call_uses（派工網、人脈）
  const callOf = (v: Pick<BattleView, 'k' | 'mode'>, u: BattleUnit, input?: BattleInput) => effectiveMeat(v, u, ab, input).call ?? ab.meat!.call!
  const times = (v: BattleView, u: BattleUnit) => Math.max(0, Math.ceil(tierIn(u, ab.path) / 2) + featureTotal(v, u, 'call_uses'))
  const slots = (side: 'ally' | 'foe'): BattleTarget[] => Array.from({ length: BATTLE_SLOTS }, (_, i) => ({ side, slot: i + 1 }))
  const mates = (v: BattleView, u: BattleUnit): BattleUnit[] => unitsOf(v.battle, u.side).filter((t) => t.id !== u.id)
  return {
    id, owner: OWNER, name: '叫人', desc: '叫一個沒有上場的人出手一次：替我方一格補一級遮蔽、拆掉敵方一格的一級遮蔽，或支援射擊。', group: 'skill', icon: 'skill', modes: ['meat'], order,
    // 目標有三種（我方的格、敵方的格、一個敵人或隊友），看選了哪一件事（pick.option）；列出來讓核心驗：不在這張表上的目標直接擋下
    target: 'mixed',
    targets: (v, u) => {
      const call = callOf(v, u)
      return [
        ...(call.options.includes('cover_up') ? slots(u.side).map((target) => ({ target, blocks: [] as string[] })) : []),
        // 敵方的格只有拆遮蔽用得到：沒有遮蔽的格列出來、寫出原因
        ...(call.options.includes('cover_down') ? slots(otherSide(u.side)).map((target) => ({ target, blocks: 'slot' in target && coverAt(v.battle, target.side, target.slot).level < 1 ? ['這一格沒有遮蔽可以拆。'] : [] })) : []),
        ...(call.options.includes('shot') ? unitsOf(v.battle, otherSide(u.side)).map((t) => ({ target: { unit: t.id } as BattleTarget, blocks: [] as string[] })) : []),
        ...(call.options.includes('heal') || call.options.includes('vent') ? mates(v, u).map((t) => ({ target: { unit: t.id } as BattleTarget, blocks: [] as string[] })) : []),
      ]
    },
    // 叫人做哪一件事（pick.option）：每一件事各自適用的目標寫在 for
    picks: (v, u): BattlePick[] => [{
      key: 'option', label: '叫人做什麼', kind: 'choice', required: true,
      options: callOf(v, u).options.map((o) => ({
        value: o, label: CALL_NAME[o] ?? o, blocks: [],
        for: o === 'cover_up' ? slots(u.side)
          : o === 'cover_down' ? slots(otherSide(u.side)).filter((t) => 'slot' in t && coverAt(v.battle, t.side, t.slot).level >= 1)
            : o === 'heal' ? mates(v, u).map((t): BattleTarget => ({ unit: t.id }))
              : o === 'vent' ? mates(v, u).filter((t) => !!t.load).map((t): BattleTarget => ({ unit: t.id }))
                : unitsOf(v.battle, otherSide(u.side)).map((t): BattleTarget => ({ unit: t.id })),
      })),
    }],
    has: (_v, u) => hasAbility(u, ab.id),
    cost: (_v, u) => ({ ap: callOf(_v, u).ap }),
    blocks: (v, u) => ((u.uses[id] ?? 0) >= times(v, u) ? [`這一場叫人的次數用完了（${times(v, u)} 次）。`] : []),
    run(run, u, _target, input) {
      const call = callOf(run, u, input)
      const option = input.pick?.option
      const t = input.target
      const bad = new BattleBlocked(['叫人要選一件事：補遮蔽、拆遮蔽，或支援射擊。'])
      if (typeof option !== 'string' || !(call.options as string[]).includes(option) || !t) throw bad
      let text = ''
      if (option === 'cover_up') {
        if (!('side' in t) || t.side !== u.side || t.slot < 1 || t.slot > BATTLE_SLOTS) throw bad
        run.raiseCover(t.side, t.slot, 1)
        text = `${u.name}：叫人，替我方第 ${t.slot} 格補了一級遮蔽。`
      } else if (option === 'cover_down') {
        if (!('side' in t) || t.side === u.side || t.slot < 1 || t.slot > BATTLE_SLOTS || coverAt(run.battle, t.side, t.slot).level < 1) throw bad
        run.lowerCover(t.side, t.slot, 1, u)
        text = `${u.name}：叫人，拆掉敵方第 ${t.slot} 格的一級遮蔽。`
      } else if (option === 'shot') {
        if (!('unit' in t)) throw bad
        const foe = run.battle.units[t.unit]
        if (!foe || foe.side === u.side || !onField(foe)) throw bad
        // 先記下這一次叫人，再開槍：命中與否、要害與遮蔽的紀錄由攻擊自己寫（hit／miss／crit，帶檢定的擲骰）
        u.uses[id] = (u.uses[id] ?? 0) + 1
        run.say(`${u.name}：叫人，支援射擊 ${foe.name}。`, 'support', { unit: u.id, option, target: foe.id }, u)
        run.attack(u, foe, { weapon: supportWeapon(run, u), label: '射擊', spend: 0 })
        return
      } else if (option === 'heal' || option === 'vent') {
        // 認識的醫生、藥商：替一名隊友回復生命或排感載（數字在這個技能的 call.heal、call.vent）
        if (!('unit' in t)) throw bad
        const mate = run.battle.units[t.unit]
        if (!mate || mate.side !== u.side || mate.id === u.id || !onField(mate)) throw bad
        if (option === 'vent' && !mate.load) throw new BattleBlocked([`${mate.name}沒有橋，沒有感載可以排。`])
        u.uses[id] = (u.uses[id] ?? 0) + 1
        run.say(`${u.name}：叫人，替 ${mate.name} ${option === 'heal' ? '回復生命' : '排掉感載'}。`, 'support', { unit: u.id, option, target: mate.id }, u)
        run.effects([{ op: option, amount: call[option]! }], { user: u, target: { unit: mate.id }, source: { kind: 'ability', id: ab.id, name: '叫人' }, n: { tier: tierIn(u, ab.path) } })
        return
      } else throw bad
      u.uses[id] = (u.uses[id] ?? 0) + 1
      run.say(text, 'support', { unit: u.id, option }, u)
    },
  }
}

/**
 * 遠端叫人（內海版的叫人；M3-skill-net-b）：叫名冊上帶 remote_call.path 路數的人在網外出一次手，他不進場。
 * hack：對一個敵人丟一次他的快駭（智識加介面對防火牆，加他的路數階數；過了造成 2d6 感載）；wall：替我方一格補一級防火牆；vent：替一名隊友排感載。
 * 每場次數是 remote_call.per_fight 加修正 remote_uses（派工網、人脈）。
 */
function remoteCallAction(ab: AbilityEntry, order: number): BattleActionDef {
  const id = `${ab.id}.remote_call`
  const callOf = (v: Pick<BattleView, 'k' | 'mode'>, u: BattleUnit, input?: BattleInput) => effectiveMeat(v, u, ab, input).remote_call ?? ab.net!.remote_call!
  const times = (v: BattleView, u: BattleUnit) => Math.max(0, callOf(v, u).per_fight + featureTotal(v, u, 'remote_uses'))
  const runners = (v: BattleView, u: BattleUnit): BenchEntry[] => benchOf(v, u, callOf(v, u).path)
  const slots = (side: 'ally' | 'foe'): BattleTarget[] => Array.from({ length: BATTLE_SLOTS }, (_, i) => ({ side, slot: i + 1 }))
  const mates = (v: BattleView, u: BattleUnit): BattleUnit[] => unitsOf(v.battle, u.side).filter((t) => t.id !== u.id)
  const NAME: Record<string, string> = { hack: '快駭：對一個敵人丟一次他的快駭', wall: '補防火牆：替我方一格補一級防火牆', vent: '排感載：替一名隊友排掉感載' }
  const tierOf = (v: Pick<BattleView, 'state' | 'k'>, e: BenchEntry, path: string): number => {
    const who = e.ref.from === 'actor' && typeof e.ref.id === 'string' ? e.ref.id : e.id
    return pathRows(v.state, who).find((r) => r.path === path)?.tier ?? 1
  }
  return {
    id, owner: OWNER, name: '遠端叫人', desc: '遠端叫名冊上的潛網者出手一次：丟一次快駭，或替我方一格補一級防火牆。', group: 'skill', icon: 'skill', modes: ['net'], order,
    target: 'mixed',
    has: (v, u) => hasAbility(u, ab.id) && !!colIn(v, u, ab)?.remote_call,
    cost: (v, u) => ({ ap: callOf(v, u).ap }),
    blocks: (v, u) => {
      const why: string[] = []
      if ((u.uses[id] ?? 0) >= times(v, u)) why.push(`這一場遠端叫人的次數用完了（${times(v, u)} 次）。`)
      const list = runners(v, u)
      if (!list.length) why.push(`名冊上沒有帶「${pathName(v, callOf(v, u).path)}」路數的人可以叫。`)
      else if (list.every((b) => b.blocks.length > 0)) why.push('名冊上的潛網者現在都叫不來（看每個人旁邊的原因）。')
      return why
    },
    targets: (v, u) => {
      const call = callOf(v, u)
      return [
        ...(call.options.includes('wall') ? slots(u.side).map((target) => ({ target, blocks: [] as string[] })) : []),
        ...(call.options.includes('hack') ? unitsOf(v.battle, otherSide(u.side)).map((t) => ({ target: { unit: t.id } as BattleTarget, blocks: [] as string[] })) : []),
        ...(call.options.includes('vent') ? mates(v, u).map((t) => ({ target: { unit: t.id } as BattleTarget, blocks: [] as string[] })) : []),
      ]
    },
    picks: (v, u): BattlePick[] => {
      const call = callOf(v, u)
      return [
        { key: 'runner', label: '叫誰', kind: 'choice', required: true, options: runners(v, u).map((b) => ({ value: b.id, label: b.name, blocks: [...b.blocks] })) },
        {
          key: 'option', label: '叫他做什麼', kind: 'choice', required: true,
          options: call.options.map((o) => ({
            value: o, label: NAME[o] ?? o, blocks: [],
            for: o === 'wall' ? slots(u.side) : o === 'vent' ? mates(v, u).filter((t) => !!t.load).map((t): BattleTarget => ({ unit: t.id })) : unitsOf(v.battle, otherSide(u.side)).map((t): BattleTarget => ({ unit: t.id })),
          })),
        },
      ]
    },
    run(run, u, _target, input) {
      const call = callOf(run, u, input)
      const bad = new BattleBlocked(['遠端叫人要選叫誰，和他做什麼：快駭一個敵人，或替我方一格補防火牆。'])
      const option = input.pick?.option
      const t = input.target
      const runner = runners(run, u).find((b) => b.id === input.pick?.runner)
      if (typeof option !== 'string' || !(call.options as string[]).includes(option) || !t || !runner) throw bad
      if (runner.blocks.length) throw new BattleBlocked(runner.blocks)
      const tier = tierOf(run, runner, call.path)
      const source = { kind: 'ability' as const, id: ab.id, name: '遠端叫人' }
      if (option === 'wall') {
        if (!('side' in t) || t.side !== u.side || t.slot < 1 || t.slot > BATTLE_SLOTS) throw bad
        u.uses[id] = (u.uses[id] ?? 0) + 1
        run.say(`${u.name}：遠端叫人，${runner.name}替我方第 ${t.slot} 格補了一級防火牆。`, 'support', { unit: u.id, option, runner: runner.id }, u)
        run.raiseCover(t.side, t.slot, 1)
        return
      }
      if (!('unit' in t)) throw bad
      const target = run.battle.units[t.unit]
      if (option === 'hack') {
        if (!target || target.side === u.side || !onField(target)) throw bad
        u.uses[id] = (u.uses[id] ?? 0) + 1
        run.say(`${u.name}：遠端叫人，${runner.name}朝 ${target.name} 丟了一次快駭。`, 'support', { unit: u.id, option, runner: runner.id, target: target.id }, u)
        run.effects([
          { op: 'check', attr: 'intellect', skill: 'interface', vs: { firewall: true }, bonus: 'tier', tags: ['hack'], label: `${runner.name}的快駭`, stop: true },
          { op: 'load', amount: '2d6', type: 'neural' },
        ], { user: u, target: { unit: target.id }, source, pick: {}, n: { tier }, last: {} })
        return
      }
      if (!target || target.side !== u.side || target.id === u.id || !onField(target)) throw bad
      if (!target.load) throw new BattleBlocked([`${target.name}沒有橋，沒有感載可以排。`])
      u.uses[id] = (u.uses[id] ?? 0) + 1
      run.say(`${u.name}：遠端叫人，${runner.name}替 ${target.name} 排掉感載。`, 'support', { unit: u.id, option, runner: runner.id, target: target.id }, u)
      run.effects([{ op: 'vent', amount: call.vent! }], { user: u, target: { unit: target.id }, source, pick: {}, n: { tier }, last: {} })
    },
  }
}

/** 內容載入之後：照內容註冊行動。 */
export function registerActions(k: Kernel): void {
  // 夜課延伸的技能（night:<id>）也要有行動（被動的沒有行動，照一般的技能處理）
  allAbilities(k).forEach((ab, order) => {
    const m = ab.meat && !ab.meat.pending ? ab.meat : null
    // 誘惑攻擊：主動技能的行動就是一次誘惑攻擊；被動（入戲）多一個基本的誘惑攻擊行動（social.ts 把它們改寫成一般的技能行動）。
    // 現實欄寫 tease、內海欄寫 lure（兩欄各自改寫；M3-skill-net-b）
    if (teaseOf(ab.meat) || teaseOf(ab.net)) {
      const entry = teaseEntry(ab)
      const layers = actionLayers(entry)
      if (layers.length) {
        const def = skillAction(entry, order, layers)
        k.battle.action(ab.kind === 'passive' ? { ...def, id: `${ab.id}.tease` } : def)
      }
    } else {
      const layers = actionLayers(ab)
      if (layers.length) k.battle.action(skillAction(ab, order, layers))
    }
    // 姿態：有欄（沒有 pending）的那幾層
    if (ab.kind === 'stance') {
      const layers = (['meat', 'net'] as const).filter((l) => { const c = colOf(ab, l); return !!c && !c.pending })
      if (layers.length) k.battle.action(stanceAction(ab, order, layers))
    }
    // 掮客招牌的指揮與叫人、戰鬥直覺的重分配：現實的東西；內海版是 command 與 remote_call、偶像招牌的 link
    if (m?.give_ap) k.battle.action(giveApAction(ab, order))
    if (m?.call) k.battle.action(callAction(ab, order))
    if (m?.instinct) k.battle.action(instinctAction(ab, order))
    const n = ab.net && !ab.net.pending ? ab.net : null
    if (n?.command) k.battle.action(giveApAction(ab, order, 'net'))
    if (n?.remote_call) k.battle.action(remoteCallAction(ab, order))
    if (n?.link) k.battle.action(linkAction(ab, order))
  })
}

// ---- 掛點與修正 ----

/** 一個資源池加減上限與每回合回復：池有就加（現在的也跟著加，不超過上限）；沒有而且是加上限就新開一個。 */
function bumpPool(unit: BattleUnit, id: string, d: { max?: number; regen?: number }): void {
  const max = d.max ?? 0
  const regen = d.regen ?? 0
  // 感載（load）不是資源池：它的上限是單位自己的 load.max。池名寫 load 就是加減感載上限（有橋的人才有；現在的感載不動；這才是真的我）
  if (id === 'load') {
    if (unit.load && max) unit.load.max = Math.max(1, unit.load.max + max)
    return
  }
  const pool = unit.pools[id]
  if (pool) {
    pool.max = Math.max(0, pool.max + max)
    pool.now = Math.min(pool.max, Math.max(0, pool.now + max))
    pool.regen = Math.max(0, pool.regen + regen)
  } else if (max > 0) unit.pools[id] = { now: max, max, regen: Math.max(0, regen) }
}

/**
 * 裝著的被動技能給的標籤（meat.tags）與池的加減（meat.pool），以及共鳴給的池（effect.pool）與感載上限（effect.load_max）：開打時一次。
 * 共鳴：這棵樹的階數到了 N，tier <= N 的共鳴都生效（要裝著這棵樹的招牌才算，和其他共鳴一樣）。
 */
function applyPassives(run: BattleRun, unit: BattleUnit): void {
  // 照戰場選欄（內海戰鬥讀 net 欄，現實讀 meat 欄）；專屬構裝淺檔不算、pending 不算
  for (const { m } of liveCols(run, unit)) {
    // overclock 是行動的標籤（淺檔做不了），不是單位的標籤
    for (const t of m.tags ?? []) if (t !== OVERCLOCK && !unit.tags.includes(t)) unit.tags.push(t)
    for (const [id, d] of Object.entries(m.pool ?? {})) bumpPool(unit, id, d)
  }
  // 日常技能（daily.kind 是 dissect 的解剖）：現實與內海的戰場都有標籤 dissect（沒有 net.tags 的現實欄也一樣）
  if (equippedOf(run, unit).some((ab) => dailyKindOf(ab) === DISSECT_DAILY) && !unit.tags.includes(DISSECT_TAG)) unit.tags.push(DISSECT_TAG)
  const d = unitAbilities(unit)
  if (!d.equipped.length) return
  for (const p of run.k.content.list<PathEntry>('path')) {
    if (!d.equipped.includes(p.signature)) continue
    const tier = d.tiers[p.id] ?? 1
    for (const r of p.resonance) {
      if (r.tier > tier) continue
      // effect 兩個戰場都算；net 只在內海戰鬥算（媒體型現實沒有效果）
      for (const f of [r.effect, run.mode.layer === 'net' ? r.net : undefined]) {
        if (!f) continue
        for (const [id, pool] of Object.entries(f.pool ?? {})) bumpPool(unit, id, pool)
        if (f.load_max && unit.load) unit.load.max = Math.max(1, unit.load.max + f.load_max)
        if (f.hp_max && unit.hp) {
          unit.hp.max = Math.max(1, unit.hp.max + f.hp_max)
          unit.hp.now = Math.min(unit.hp.max, Math.max(1, unit.hp.now + f.hp_max))
        }
      }
    }
  }
}

/**
 * 管理行動的基數（內海）：裝著的技能這一欄的 admin（'tier' 是那棵樹的階數）加起來，寫成 unit.ext.net.admin。
 * 和別人寫的合併，不整個蓋掉 unit.ext.net（netcombat 的檔位、破損在同一個物件裡）；單位原本就有基數（敵人的資料）時加在它上面。
 */
function applyAdmin(run: BattleRun, unit: BattleUnit): void {
  if (run.mode.layer !== 'net') return
  let n = 0
  for (const { ab, m } of liveCols(run, unit)) {
    if (m.admin === 'tier') n += tierIn(unit, ab.path)
    else if (typeof m.admin === 'number') n += m.admin
  }
  if (n === 0) return
  const cur = isRec(unit.ext.net) ? unit.ext.net : {}
  unit.ext.net = { ...cur, admin: (typeof cur.admin === 'number' ? cur.admin : 0) + n }
}

export function registerBattle(k: Kernel): void {
  // 姿態的時限（M7-skill-mech-a K15）
  k.battle.on('round.start', OWNER, ({ run }) => expireStances(run))
  registerLink(k)
  registerInstinct(k)
  registerAiStance(k)
  // 單位剛組好：照開打那一刻填上裝著的技能與每棵樹的階；已經有資料的單位不動
  k.battle.on('unit.ready', OWNER, ({ run, unit }) => {
    if (!isRec(unit.ext.abilities) && unit.actor) {
      // 夥伴（有 ext.paths）：路數那棵樹、階數以內的加上自己學的，全部算裝著（G4；ADR 0147）；其他人照自己學的與裝的
      const mate = companionAbilities(k, run.state, unit.actor)
      if (mate) unit.ext.abilities = mate
      else {
        const mine = run.state.actors[unit.actor]?.ext.abilities
        const r = isRec(mine) ? mine : {}
        const tiers: Record<string, number> = {}
        if (isRec(r.spent)) for (const [path, v] of Object.entries(r.spent)) if (typeof v === 'number') tiers[path] = treeTierOf(v)
        // 夜課延伸的技能要還算數（標籤沒被篩選關掉、還學會著）才帶進戰鬥
        const equipped = Array.isArray(r.equipped) ? r.equipped.filter((x): x is string => typeof x === 'string') : []
        unit.ext.abilities = { equipped: liveEquipped(k, run.state, unit.actor, equipped), tiers } satisfies UnitAbilities
      }
    }
    carryStance(run, unit)
    applyPassives(run, unit)
    applyAdmin(run, unit)
    setupResources(run, unit)
    bringPrep(run, unit)
    // 戰鬥直覺：開打時的分配（在擲先攻之前，先攻的修正才讀得到）
    setupInstinct(run, unit)
  })

  // 開打：預備帶進來的 do 做一次；裝著的技能的開戰效果（on_start）做一次
  k.battle.on('battle.start', OWNER, ({ run }) => {
    startPrep(run)
    startOnStart(run)
    startOutStance(run)
  })

  // 戰鬥結束：現金與人情的差額、每件委託的次數、用掉的預備
  k.battle.onEnd(OWNER, ({ k: bk, state, battle, outcome }) => {
    // 輸了而且隊上有人裝著保釋：記下「被贖回」的贖金（戰敗的功能經 defeat.options 問）
    const spent = endChanges(state, battle, bk)
    const changes = [...spent, ...ransomChanges(bk, state, battle, outcome)]
    const lines = favorLines(bk, state, spent)
    return changes.length ? { changes, ...(lines.length ? { lines } : {}) } : undefined
  })
  registerRansom(k)

  // 花費的減免：指定的主動技能、用帶某個特性的武器攻擊一次（見上面「花費的減免」）
  k.battle.modifier(OWNER, (q) => {
    if (q.kind !== 'action_ap') return []
    const d = discountFor(q.view, q.unit, q.tags, q.weapon, q.base)
    return d ? [{ label: d.by.name, value: d.ap - q.base!, source: 'skill' }] : []
  })

  // 一個花了行動點的行動做完：這一次算的是每回合型的減免，就用掉一次。
  // 這時候次數還沒加，照同樣的條件再問一次，拿到的就是扣行動點時用的那一筆
  k.battle.on('action.done', OWNER, ({ run, unit, tags, weapon, base }) => {
    const d = discountFor(run, unit, tags, weapon, base.ap)
    if (d?.perTurn !== undefined) unit.uses[discountKey(d.by)] = (unit.uses[discountKey(d.by)] ?? 0) + 1
  })

  // 隊伍共用的現金與人情：每個行動做完，把這一步花的同步給隊友（wallet.ts）
  k.battle.on('action.done', OWNER, ({ run }) => syncWallet(run), -50)

  // 花掉全部 RAM 的技能：行動做完才知道實際花了多少（RAM 的減免之後的 cost.ram），效果在這裡做（skillAction 的 run 不做）
  k.battle.on('action.done', OWNER, ({ run, unit, action, target, input, cost }) => {
    const ab = abilityEntry(run.k, action)
    if (!ab || !colOf(ab, layerOf(run)) || useOf(ab, layerOf(run)).ram_all_min === undefined || !hasAbility(unit, ab.id) || run.over || unit.out) return
    const m = effectiveMeat(run, unit, ab, input)
    const spent = cost.ram ?? 0
    let attacked: AttackResult | undefined
    if (m.attack) {
      const t = unitOfTarget(run, unit, m, target)
      if (t) attacked = doAttack(run, unit, ab, m, t, input.pick?.part, spent)
    }
    // 這一擊的結果寫進 last（黑冰的 if: overloaded 要讀；DATA-3）
    skillEffects(run, unit, ab, m, target, input, spent, attacked)
  })

  // 共鳴：這棵樹的階數到了 N，tier <= N 的共鳴都生效（要裝著這棵樹的招牌才算）
  k.battle.modifier(OWNER, (q) => {
    if (q.kind !== 'initiative' && q.kind !== 'move_ap') return []
    const d = unitAbilities(q.unit)
    if (!d.equipped.length) return []
    const out: RollPart[] = []
    for (const p of k.content.list<PathEntry>('path')) {
      if (!d.equipped.includes(p.signature)) continue
      const tier = d.tiers[p.id] ?? 1
      for (const r of p.resonance) {
        if (r.tier > tier) continue
        for (const f of [r.effect, q.view.mode.layer === 'net' ? r.net : undefined]) {
          if (!f) continue
          if (q.kind === 'initiative' && typeof f.initiative === 'number') out.push({ label: p.tree, value: f.initiative, source: 'skill' })
          if (q.kind === 'move_ap' && f.free_move && (q.unit.uses.free_move ?? 0) < f.free_move.per_fight) out.push({ label: p.tree, value: -1, source: 'skill' })
        }
      }
    }
    return out
  })

  // 自己換位用掉了「每場第一次換位不花行動點」
  k.battle.on('moved', OWNER, ({ run, unit, by }) => {
    if (by === 'action' && run.current()?.id === unit.id) unit.uses.free_move = (unit.uses.free_move ?? 0) + 1
  })

}
