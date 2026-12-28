// L6 裝備：算出來的數字。全身的護甲（COMBAT_SYSTEM 第 4 節）、一把組好的武器（第 5 節）、藏匿量與掃描（EQUIPMENT 6.1、6.3 節）。

import type { BattleWeapon, GameState, ItemEntry, ItemStack, Kernel, WeaponClassEntry } from '../../core'
import { attrMod, clone, gradeDice, mergeWeaponFx, partUnscannable, partsFx, productOf, productPrice, weaponFromClass } from '../../core'

/** 半顆骰換成固定傷害的倍數：一顆 d6 平均 3.5，半顆照 CORE_RULES 7.4 節算 +2（0.5 × 4） */
const DICE_FLAT = 4
import type { BlueprintEntry, Gear } from './model'
import { CARRY_SLOTS, blueprintOf, gearOf, num, partStat, partsOf, productOfStack, stackOf, wornPieces } from './model'

// ---- 被別的功能佔掉的攜帶格（機甲摺起來背著佔主武器格；ITEMS 14.1） ----

declare module '../../core' {
  interface HookMap {
    /**
     * 問：這個人身上有哪幾個攜帶格被別的功能佔掉了（slot 是攜帶格 main、side、melee；by 是誰佔的，name 給玩家看，size 是佔的大小）。
     * 被佔的格不能再帶武器（穿戴時擋下），帶進戰鬥時那一格的武器也不帶。沒有人回答就是都沒有被佔。mech 回答（摺起來背著的機甲）。
     */
    'gear.slots_taken': [{ state: GameState; actor: string }, Array<{ slot: string; by: string; name: string; size: number }> | void]
  }
}

/** 被別的功能佔掉的攜帶格（合起來的回答；格式不對的略過）。 */
export function slotsTaken(k: Kernel, state: GameState, actor: string): Array<{ slot: string; by: string; name: string; size: number }> {
  return k.hooks.run('gear.slots_taken', { state, actor }).flatMap((r) => (Array.isArray(r.result) ? r.result : [])).filter((t) => typeof t.slot === 'string' && typeof t.name === 'string')
}

// ---- 護甲 ----

/**
 * 一件 ＝ 設計圖的基礎 ＋ 纖維 ＋ 最好的一塊板材 ＋ 其他每塊板材的一半（還沒捨去）。
 * 再加上零件以外給的護甲（零件的 drawback、怪癖、精工的 bonus：核心 productOf 的 stats 扣掉每個零件自己的 stats）；全部加起來最少 0。
 */
export function pieceArmor(k: Kernel, stack: ItemStack, bp: BlueprintEntry): number {
  const info = productOfStack(k, stack)
  const fitted = info?.parts ?? partsOf(k, stack)
  let fiber = 0
  let own = 0
  const plates: number[] = []
  for (const { type, part } of fitted) {
    own += partStat(part, 'armor')
    if (type === 'fiber') fiber += partStat(part, 'armor')
    else if (type === 'plate') plates.push(partStat(part, 'armor'))
  }
  plates.sort((a, b) => b - a)
  const extra = info ? (info.stats.armor ?? 0) - own : 0
  return Math.max(0, num(bp.armor) + fiber + (plates[0] ?? 0) + plates.slice(1).reduce((n, v) => n + v / 2, 0) + extra)
}

/** 身上最高的那一件（不疊；佔頭的那一件不算在這裡）與頭盔（佔 head 的那一件，值大於 0 就 +1）。 */
function armorSplit(k: Kernel, state: GameState, actor: string): { body: number; helmet: number } {
  const gear = gearOf(state, actor)
  const headUid = gear.worn.head
  let body = 0
  let helmet = 0
  for (const p of wornPieces(k, state, gear)) {
    const v = pieceArmor(k, p.stack, p.bp)
    if (p.uid === headUid) helmet = v > 0 ? 1 : 0
    else body = Math.max(body, v)
  }
  return { body, helmet }
}

/**
 * 全身的護甲：身上最高的那一件（不疊；佔頭的那一件不算在這裡）＋ 頭盔（佔 head 的那一件，值大於 0 就 +1，最多 +1），最後無條件捨去。
 * 義體上的板材值在 M4。同時註冊成衍生數值 armor（index.ts），戰鬥的單位讀那一個。
 */
export function armorOf(k: Kernel, state: GameState, actor: string): number {
  const { body, helmet } = armorSplit(k, state, actor)
  return Math.floor(body + helmet)
}

/**
 * 全身的護甲裡「身上那一件」的份（捨去之後；不含頭盔）。軀幹的重創只讓這一件失效（COMBAT_SYSTEM 第 6 節）：
 * 註冊成衍生數值 armor_body（index.ts），戰鬥的重創功能用 id 讀它，不直接用裝備。
 */
export function bodyArmorOf(k: Kernel, state: GameState, actor: string): number {
  return Math.floor(armorSplit(k, state, actor).body)
}

// ---- 武器 ----

/** actor 是 null 是目錄預覽（0bb）：只算零件與類型給的數字，不含這個人的屬性與技能 */
function buildWeapon(k: Kernel, state: GameState, actor: string | null, stack: ItemStack, bp: BlueprintEntry): BattleWeapon {
  const uid = typeof stack.data?.uid === 'string' ? stack.data.uid : bp.id
  const cls = k.content.require<WeaponClassEntry>('weapon_class', bp.class ?? '')
  // 零件、零件的 drawback、帶著的怪癖與精工的 bonus 都在 productOf 的 stats 裡
  const info = productOfStack(k, stack)
  const parts = info?.parts ?? partsOf(k, stack)
  const sum = (key: string) => (info ? info.stats[key] ?? 0 : parts.reduce((n, p) => n + partStat(p.part, key), 0))
  const melee = cls.traits.includes('melee')
  // 決定傷害的零件：槍是槍管，近戰是刃；有好幾個時看最高的等級
  const damagePart = melee ? 'blade' : 'barrel'
  const gradeExtra = parts.filter((p) => p.type === damagePart).reduce((n, p) => Math.max(n, gradeDice(p.part.grade)), 0)
  // 零件的 damage_dice（ITEMS 2.13 節「傷害 +1d6」）：整數加骰；小數是半顆骰，照 CORE_RULES 7.4 節換成固定傷害（半顆 ＝ +2）。
  // 骰數加完最少 1 顆（M7-engine-D）
  const dd = sum('damage_dice')
  const wholeDice = Math.trunc(dd)
  const halfFlat = Math.round((dd - wholeDice) * DICE_FLAT)
  const a = actor === null ? null : state.actors[actor]!
  const w = weaponFromClass(k.content, cls.id, {
    id: uid, item: uid, name: bp.name,
    // 命中：DATA 7.2 寫 hit、ITEMS 2.13 寫 accuracy，兩個都讀（M7-engine-D）
    hit: (actor === null || a === null ? 0 : attrMod(k.stats.effectiveAttr(state, actor, cls.attr)) + (a.skills[cls.skill] ?? 0)) + sum('hit') + sum('accuracy'),
    extraDice: gradeExtra + wholeDice,
    flat: sum('damage') + halfFlat + (melee && actor !== null ? attrMod(k.stats.effectiveAttr(state, actor, 'body')) : 0),
    pierce: sum('pierce'),
    range: [cls.range[0], cls.range[1] + sum('range_far')],
    ...(cls.mag ? { mag: cls.mag + sum('mag') } : {}),
    // 成品的特性（設計圖的加零件的）：smart、unhackable 給快駭的鎖槍判定（features/hack；0km-W19，不變式 3970）；類型自己的 traits 由 weaponFromClass 合併
    ...(info && info.traits.length > 0 ? { traits: [...info.traits] } : {}),
  })
  w.dice = Math.max(1, w.dice)
  if (w.far) w.far.dice = Math.max(1, w.far.dice)
  // 遮蔽倍率（ITEMS 2.13 節「遮蔽倍率 +0.5」）加在類型的上面，最少 0
  const cover = sum('cover_mult')
  if (cover) w.coverMult = Math.max(0, w.coverMult + cover)
  // 零件的附帶效果（卡彈、炸膛、傷害類型、護甲倍率、命中後、無聲……）照零件的順序合起來：戰鬥的 combat/fx.ts 讀 ext.fx
  // 零件的「壓制 DC」（stats.suppress_dc，ITEMS 2.13 節）是 fx 的鍵：合進 ext.fx，掃射與技能的壓制讀它（M7-DD3，GD2）
  const sdc = sum('suppress_dc')
  const fx = mergeWeaponFx(info ? info.fx : partsFx(parts), sdc ? { suppress_dc: sdc } : undefined)
  if (fx) w.ext = { ...w.ext, fx: clone(fx) }
  return w
}

/** 背包裡這一件組好的武器，換成戰鬥裡的數字。找不到、或它不是武器就丟錯。 */
export function weaponOf(k: Kernel, state: GameState, actor: string, uid: string): BattleWeapon {
  if (!state.actors[actor]) throw new Error(`沒有 ${actor} 這個角色。`)
  const stack = stackOf(state, uid)
  if (!stack) throw new Error('背包裡沒有這一件。')
  const bp = blueprintOf(k, stack)
  if (bp?.kind !== 'weapon') throw new Error('這一件不是武器。')
  return buildWeapon(k, state, actor, stack, bp)
}

/**
 * 一件設計圖的原廠組合（零件用 stock）的數字，目錄與商店的詳情用（0bb）：武器是戰鬥裡的數字（命中只含零件給的，不含這個人的屬性與技能）、護甲是這一件的護甲值。
 * 武器與護甲另帶戰鬥數字；其他種類（義體……）只有 product；查不到設計圖是空的。
 */
export function stockFacts(k: Kernel, state: GameState, bpId: string): { weapon?: BattleWeapon; armor?: number; product?: { weight: number; price: number; legal: string } } {
  const bp = k.content.get<BlueprintEntry>('blueprint', bpId)
  if (!bp) return {}
  const stack: ItemStack = { id: bpId, qty: 1 }
  try {
    // 原廠成品的重量、參考價與合法性（待修 0i3 A；0ik⑬ 加合法性並擴到所有種類）：商店的設計圖詳情、診所的說明和買回去的成品是同一組數字——
    // 設計圖自己寫的 price、legal 是設計時的底，零件湊起來的成品才是實際（蜜月三處不一：自由對登記、1,300 對 2,424），以組好的成品為準
    const product = productOf(k.content, bpId)
    const prod = product ? { product: { weight: Math.round(product.weight * 100) / 100, price: productPrice(k.content, bpId), legal: product.legal } } : {}
    if (bp.kind === 'weapon') return { weapon: buildWeapon(k, state, null, stack, bp), ...prod }
    if (bp.kind === 'armor') return { armor: pieceArmor(k, stack, bp), ...prod }
    return prod
  } catch {
    return {}
  }
}

/** 攜帶格裡的武器：主武器、副武器、近戰的順序（背包裡已經不在的略過）。被別的功能佔掉的格也在裡面；要「這個人現在真的帶著的」用 heldWeapons。 */
export function carriedWeapons(k: Kernel, state: GameState, gear: Gear): Array<{ uid: string; stack: ItemStack; bp: BlueprintEntry; slot: string }> {
  const out: Array<{ uid: string; stack: ItemStack; bp: BlueprintEntry; slot: string }> = []
  for (const slot of CARRY_SLOTS) {
    const uid = gear.carry[slot]
    const stack = uid ? stackOf(state, uid) : undefined
    const bp = blueprintOf(k, stack)
    if (uid && stack && bp?.kind === 'weapon') out.push({ uid, stack, bp, slot })
  }
  return out
}

/**
 * 這個人現在真的帶著的武器：攜帶格裡的，扣掉被別的功能佔掉的格（摺起來背著的機甲佔主武器格：那一把留在背包，放下機甲就回來）。
 * 戰鬥、給 AI 的隨身武器、被動效果、藏匿、掃描、別人看到的樣子、重量、角色頁都問這一份（fix-v017 F14：角色頁寫「露出來：霰彈槍」，戰鬥裡卻沒有）。
 */
export function heldWeapons(k: Kernel, state: GameState, actor: string): Array<{ uid: string; stack: ItemStack; bp: BlueprintEntry; slot: string }> {
  const taken = new Set(slotsTaken(k, state, actor).map((t) => t.slot))
  return carriedWeapons(k, state, gearOf(state, actor)).filter((w) => !taken.has(w.slot))
}

export function carriedBattleWeapons(k: Kernel, state: GameState, actor: string): BattleWeapon[] {
  return heldWeapons(k, state, actor).map((w) => buildWeapon(k, state, actor, w.stack, w.bp))
}

// ---- 藏匿與掃描 ----

const byUid = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

/**
 * 藏匿量（EQUIPMENT 6.1 節）＝ 基本量 ＋ 內藏槽 ＋ 戴著的每一個飾品的 conceal。
 * 基本量 ＝ 身上每一件設計圖的 conceal 裡最大的那個（佔外套格的那一件，外套敞開時先減半、無條件捨去、最少 1），一件都沒有就是 1。
 * 內藏槽 ＝ 身上每一件設計圖的 conceal_add 加起來（裝甲制服的 +2）：疊在上面，不取最大，外套敞開也不減半。
 * 要藏的是攜帶格裡的武器（被機甲佔掉的格不算，heldWeapons）：照 size 由小到大（一樣大照 uid）一件一件放，加起來不超過藏匿量的藏好了（hidden），放不下的露在外面（shown）。
 * 大小 4 的藏不了（6.1 節的大小表，沒有例外）：藏匿量再大也一律露在外面，也不佔藏匿量。
 */
export function concealment(k: Kernel, state: GameState, actor: string): { capacity: number; hidden: string[]; shown: string[] } {
  const gear = gearOf(state, actor)
  let base = 0
  let added = 0
  for (const p of wornPieces(k, state, gear)) {
    added += Math.floor(num(p.bp.conceal_add))
    const c = Math.floor(num(p.bp.conceal))
    if (c <= 0) continue
    base = Math.max(base, p.slots.includes('outer') && gear.coat === 'open' ? Math.max(1, Math.floor(c / 2)) : c)
  }
  if (base === 0) base = 1
  const capacity = Object.values(gear.acc).reduce((n, id) => n + num(k.content.get<ItemEntry>('item', id as string)?.conceal), base + added)

  const hidden: string[] = []
  const shown: string[] = []
  let used = 0
  for (const w of [...heldWeapons(k, state, actor)].sort((a, b) => a.bp.size - b.bp.size || byUid(a.uid, b.uid))) {
    if (w.bp.size < 4 && used + w.bp.size <= capacity) {
      hidden.push(w.uid)
      used += w.bp.size
    } else shown.push(w.uid)
  }
  return { capacity, hidden: hidden.sort(byUid), shown: shown.sort(byUid) }
}

/**
 * 掃描看的是攜帶格裡的武器本身，回傳掃得到的 uid（照字串順序）。強度 0 不掃；1 只掃大小 2 以上的；2 以上掃全部。
 * 一件東西的每一個零件都掃不到才掃不到——生體件（material: 'bio'）本身掃不到（6.3 節），其他的零件要帶防掃描
 * （stats.scan_block 大於 0、traits 的 scan_immune 或 scan_proof；核心的 partUnscannable，ADR 0065）；
 * 只要有一個掃得到的零件，整件就掃得到（沒有零件的當成掃得到）。
 */
export function scanFinds(k: Kernel, state: GameState, actor: string, strength: number): string[] {
  if (!(strength >= 1)) return []
  const out: Array<{ uid: string; size: number }> = []
  for (const w of heldWeapons(k, state, actor)) {
    if (strength < 2 && w.bp.size < 2) continue
    const parts = partsOf(k, w.stack)
    if (parts.length > 0 && parts.every((p) => partUnscannable(p.part))) continue
    out.push({ uid: w.uid, size: w.bp.size })
  }
  // 身上的防掃描（被動的數值 scan_block，0km-W12：屏蔽袋、護頸套這一類）：掃描掃不到最小的那 N 把小型武器（大小 1 以下；一樣大照 uid）
  const block = k.stats.hasStat(SCAN_BLOCK_STAT) ? Math.max(0, Math.floor(k.stats.stat(state, actor, SCAN_BLOCK_STAT))) : 0
  if (block > 0) {
    const hide = new Set(out.filter((w) => w.size <= SCAN_BLOCK_SIZE).sort((a, b) => a.size - b.size || byUid(a.uid, b.uid)).slice(0, block).map((w) => w.uid))
    return out.filter((w) => !hide.has(w.uid)).map((w) => w.uid).sort(byUid)
  }
  return out.map((w) => w.uid).sort(byUid)
}

/** 身上的防掃描（被動的數值）：每 1 點讓掃描漏掉一把小型武器。數值由 gear 的 index 定義，別的功能（義體的掃描）也讀它。 */
export const SCAN_BLOCK_STAT = 'scan_block'
/** 防掃描蓋得住的武器大小上限。 */
export const SCAN_BLOCK_SIZE = 1
