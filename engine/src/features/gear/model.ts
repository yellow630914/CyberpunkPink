// L6 裝備：身上的四層怎麼記（actor.ext.gear），以及讀它們的小工具（EQUIPMENT 第 1～4 節）。
// 穿上、帶上之後東西還在背包裡，Gear 只記哪一格放的是哪一件。
// 設計圖、零件的格式與讀零件的小工具在核心（core/content/product.ts；M4-core-product，dev/adr/0019 第一節）：這裡只留 gear 自己的名字。

import type { ActorId, BlueprintEntry, CarrySlot, FittedPart, GameState, ItemEntry, ItemStack, Kernel, PartEntry, PartNeed, WearSlot } from '../../core'
import type { ProductInfo } from '../../core'
import { BLUEPRINT_KINDS, CARRY_SLOTS, WEAR_SLOTS, WEIGHT_CLASSES, blueprintOf as blueprintOfContent, isRecord, itemIsClothing, partsOf as partsOfContent, productOf, stackOf } from '../../core'

// 設計圖與零件的格式搬進核心之後，gear 照舊從這裡拿這些名字
export { BLUEPRINT_KINDS, CARRY_SLOTS, WEAR_SLOTS, WEIGHT_CLASSES, stackOf }
export type { BlueprintEntry, CarrySlot, PartEntry, PartNeed, WearSlot }

export const OWNER = 'gear'

/** 飾品 5 格（EQUIPMENT 第 3 節）：頸、腿、通用 ×3。 */
export const ACCESSORY_SLOTS = ['neck', 'leg', 'any1', 'any2', 'any3'] as const
/** 通用的三格（存檔規則可以多給的部分先不做：dev/adr/0013 D10）。 */
export const GENERIC_ACCESSORY_SLOTS = ['any1', 'any2', 'any3'] as const
/** 快取格：每個人 2 格，上限 8（EQUIPMENT 4.1 節）。 */
export const QUICK_BASE = 2
export const QUICK_MAX = 8

export type AccessorySlot = (typeof ACCESSORY_SLOTS)[number]
export type GearGroup = 'worn' | 'acc' | 'carry'

export const GROUP_SLOTS: Record<GearGroup, readonly string[]> = { worn: WEAR_SLOTS, acc: ACCESSORY_SLOTS, carry: CARRY_SLOTS }
/** 攜帶格的名字（給玩家看）。 */
export const CARRY_NAMES: Record<CarrySlot, string> = { main: '主武器', side: '副武器', melee: '近戰' }

/**
 * 一道鎖的期限（存起來的樣子；效果 dress 的 until 在套用時換成這個）：
 *   time   { at }  到哪個總分鐘（{ hours: N } 換成 since + N 小時）
 *   scene  一次觸發（事件、它開的戰鬥、成人場景、接上的戰敗事件）走完
 *   node   任務點結束（quest 與 node 都沒寫就是「套用那一刻開著的那一點」，由呼叫的人在效果裡寫明）；done 是已經看到那一拍、只等獨佔的活動結束
 *   quest  任務線結束
 *   shift、contract、manual  只能由 undress 解除
 */
export type LockUntil =
  | { k: 'time'; at: number }
  | { k: 'scene' }
  | { k: 'node'; quest?: string; node: string; done?: true }
  | { k: 'quest'; quest: string; done?: true }
  | { k: 'shift' }
  | { k: 'contract' }
  | { k: 'manual' }

/**
 * 一道穿著的鎖（M6-dress；EVENTS 2.4.2）。同一格的疊鎖照 seq，最新的管。
 * put：這一道在每一格放的東西（成品的 uid、飾品的物品 id，null 是鎖成空的）；lent：其中借來的（不在背包的成品 uid，或 'acc#格#物品 id'）。
 */
export interface WardrobeLock {
  id: string
  slots: string[]
  put: Record<string, string | null>
  by: string
  reason?: string
  until: LockUntil[]
  after: 'return' | 'keep'
  lent: string[]
  since: number
  seq: number
}

/** 收納：原本穿的（記哪一格、哪一件；東西還在背包裡，只是不能穿、不能賣、不能用，重量照算）。lock 是最先收它的那一道鎖。 */
export interface StashEntry {
  slot: string
  item: string
  lock: string
}

export interface Gear {
  worn: Partial<Record<WearSlot, string>>
  acc: Partial<Record<AccessorySlot, string>>
  carry: Partial<Record<CarrySlot, string>>
  quick: Array<{ item: string; qty: number }>
  coat: 'open' | 'closed'
  /** 內海化身的 SKIN 染過的顏色（SKIN 的 id → 顏色；SKIN 是沒有實例資料的疊，顏色記在人身上；M4 收尾修正批）。沒染過的 SKIN 沒有這一筆 */
  skin_dye?: Record<string, { primary_color?: string; secondary_color?: string }>
  /** 被要求穿的鎖（沒有就沒有這個欄位；M6-dress） */
  locks?: WardrobeLock[]
  /** 收納（沒有就沒有這個欄位） */
  stash?: StashEntry[]
  /** 鎖的流水號（只增不減；疊鎖的先後與借來的衣物的 uid 用） */
  dress_seq?: number
  /** 有期限的飾品（物品的 expires_days）第一次戴上的總分鐘（物品 id → 分鐘；0km-W14，expiry.ts）。到期褪掉時清掉 */
  since?: Record<string, number>
}

export function emptyGear(): Gear {
  return { worn: {}, acc: {}, carry: {}, quick: [], coat: 'open' }
}

/** 把存檔裡的東西整理成 Gear：不認得的格、壞掉的資料直接丟掉。回傳全新的物件。 */
export function gearFromRaw(raw: unknown): Gear {
  const g = emptyGear()
  if (!isRecord(raw)) return g
  for (const group of ['worn', 'acc', 'carry'] as const) {
    const src = raw[group]
    if (!isRecord(src)) continue
    for (const slot of GROUP_SLOTS[group]) if (typeof src[slot] === 'string' && src[slot]) (g[group] as Record<string, string>)[slot] = src[slot] as string
  }
  if (Array.isArray(raw.quick)) {
    for (const q of raw.quick) if (isRecord(q) && typeof q.item === 'string' && Number.isSafeInteger(q.qty) && (q.qty as number) > 0) g.quick.push({ item: q.item, qty: q.qty as number })
  }
  if (raw.coat === 'closed') g.coat = 'closed'
  if (isRecord(raw.skin_dye)) {
    const out: NonNullable<Gear['skin_dye']> = {}
    for (const [id, v] of Object.entries(raw.skin_dye)) {
      if (!isRecord(v)) continue
      const one: { primary_color?: string; secondary_color?: string } = {}
      if (typeof v.primary_color === 'string' && v.primary_color) one.primary_color = v.primary_color
      if (typeof v.secondary_color === 'string' && v.secondary_color) one.secondary_color = v.secondary_color
      if (Object.keys(one).length > 0) out[id] = one
    }
    if (Object.keys(out).length > 0) g.skin_dye = out
  }
  const locks = readLocks(raw.locks)
  if (locks.length > 0) g.locks = locks
  const stash = readStash(raw.stash)
  if (stash.length > 0) g.stash = stash
  if (Number.isSafeInteger(raw.dress_seq) && (raw.dress_seq as number) > 0) g.dress_seq = raw.dress_seq as number
  if (isRecord(raw.since)) {
    const since: Record<string, number> = {}
    for (const [id, at] of Object.entries(raw.since)) if (typeof at === 'number' && Number.isFinite(at)) since[id] = at
    if (Object.keys(since).length > 0) g.since = since
  }
  return g
}

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0

function readUntil(v: unknown): LockUntil | null {
  if (!isRecord(v)) return null
  switch (v.k) {
    case 'time': return typeof v.at === 'number' && Number.isFinite(v.at) ? { k: 'time', at: v.at } : null
    case 'scene': case 'shift': case 'contract': case 'manual': return { k: v.k }
    case 'node': return isStr(v.node) ? { k: 'node', ...(isStr(v.quest) ? { quest: v.quest } : {}), node: v.node, ...(v.done === true ? { done: true as const } : {}) } : null
    case 'quest': return isStr(v.quest) ? { k: 'quest', quest: v.quest, ...(v.done === true ? { done: true as const } : {}) } : null
    default: return null
  }
}

function readLocks(raw: unknown): WardrobeLock[] {
  if (!Array.isArray(raw)) return []
  const out: WardrobeLock[] = []
  for (const l of raw) {
    if (!isRecord(l) || !isStr(l.id) || !Array.isArray(l.slots) || !isRecord(l.put) || !isStr(l.by)) continue
    const slots = l.slots.filter(isStr)
    const put: Record<string, string | null> = {}
    for (const s of slots) put[s] = isStr(l.put[s]) ? (l.put[s] as string) : null
    const until = Array.isArray(l.until) ? l.until.map(readUntil).filter((u): u is LockUntil => u !== null) : []
    out.push({
      id: l.id, slots, put, by: l.by, ...(isStr(l.reason) ? { reason: l.reason } : {}), until: until.length > 0 ? until : [{ k: 'manual' }],
      after: l.after === 'keep' ? 'keep' : 'return', lent: Array.isArray(l.lent) ? l.lent.filter(isStr) : [],
      since: typeof l.since === 'number' && Number.isFinite(l.since) ? l.since : 0, seq: Number.isSafeInteger(l.seq) ? (l.seq as number) : 0,
    })
  }
  return out.sort((a, b) => a.seq - b.seq)
}

function readStash(raw: unknown): StashEntry[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((e): e is Record<string, unknown> => isRecord(e) && isStr(e.slot) && isStr(e.item) && isStr(e.lock)).map((e) => ({ slot: e.slot as string, item: e.item as string, lock: e.lock as string }))
}

// ---- 借來的衣物（M6-dress）：事件提供、不在背包的成品。uid 是 lent#流水號#序號#設計圖 id；讀的時候從 uid 還原成一疊（沒有零件、沒有染色） ----

export const LENT_PREFIX = 'lent#'
/** 借來的飾品在 lent 清單裡的寫法：acc#格#物品 id。 */
export const LENT_ACC_PREFIX = 'acc#'

export const lentUid = (seq: number, n: number, blueprint: string): string => `${LENT_PREFIX}${seq}#${n}#${blueprint}`
export const isLentUid = (uid: string): boolean => uid.startsWith(LENT_PREFIX)

/** 借來的那一件還原成一疊（不在背包）；不是借來的 uid 是 undefined。 */
export function lentStack(uid: string): ItemStack | undefined {
  if (!isLentUid(uid)) return undefined
  const rest = uid.slice(LENT_PREFIX.length)
  const a = rest.indexOf('#')
  const b = a < 0 ? -1 : rest.indexOf('#', a + 1)
  if (b < 0) return undefined
  const id = rest.slice(b + 1)
  return id ? { id, qty: 1, data: { uid } } : undefined
}

/**
 * 背包裡的成品，找不到再看是不是借來的，再找不到是穿著的服裝物品（格子裡記物品 id，和飾品一樣；M7-small-16）。身上穿著的東西都經這個找。
 * 服裝物品回背包裡那一疊（沒有 uid 的那一疊）；它是不是真的能穿由 blueprintOf 判斷（寫了 covers 的服裝才有設計圖）。
 */
export function wornStack(state: Pick<GameState, 'inventory'>, uid: string): ItemStack | undefined {
  return stackOf(state, uid) ?? lentStack(uid) ?? plainStack(state, uid)
}

/** 背包裡這個物品 id、沒有 uid 的那一疊（服裝、飾品這類不組裝的東西）；沒有是 undefined。 */
export function plainStack(state: Pick<GameState, 'inventory'>, id: string): ItemStack | undefined {
  return state.inventory.find((s) => s.id === id && s.qty > 0 && (s.data === undefined || s.data.uid === undefined))
}

type Rec = Record<string, unknown>

/**
 * 服裝物品當成一張設計圖讀（M7-small-16；dev/adr/0072）：category clothing、寫了 covers 的物品，
 * 穿脫、外觀（style、exposure、long）、重量、護甲（0）、生圖都照「護甲 0、沒有槽的護甲設計圖」那一套走，不另寫一份。
 * id 是物品的 id；沒有零件、沒有牌子，重量讀物品的 weight（沒寫 0），重量級一律輕。不是服裝、沒寫 covers 的回 undefined。
 * 同一筆物品回同一個物件（照登錄表裡的那一筆快取）。
 */
const clothingBps = new WeakMap<object, BlueprintEntry>()
export function clothingBlueprint(k: Pick<Kernel, 'content'>, id: string): BlueprintEntry | undefined {
  const item = k.content.get<ItemEntry & Rec>('item', id)
  if (!item || !itemIsClothing(item) || !Array.isArray(item.covers) || item.covers.length === 0) return undefined
  const hit = clothingBps.get(item)
  if (hit) return hit
  const bp = {
    id: item.id, kind: 'armor', name: item.name, desc: item.desc ?? '', brand: '', grade: item.grade, legal: item.legal, price: item.price ?? 0,
    size: item.size, weight: typeof item.weight === 'number' ? item.weight : 0, require: [], optional: [],
    // 護甲：ITEMS 7.1 節「小屬性」的「護甲 +1」（家政課女僕服等少數件）寫在物品的 armor，沒寫 0（M7-small-18）
    armor: typeof item.armor === 'number' && Number.isFinite(item.armor) && item.armor > 0 ? item.armor : 0, covers: [...item.covers] as WearSlot[], weight_class: 'light',
    // 藏匿量：「藏匿量 N」寫在物品的 conceal；經 concealment 照設計圖的 conceal 算（外套敞開時減半；M7-small-18）
    ...(typeof item.conceal === 'number' && item.conceal > 0 ? { conceal: item.conceal } : {}),
    // 透明質地的外套：扣上也不蓋住底下（look.ts 不把它當外套）
    ...(item.see_through === true ? { see_through: true } : {}),
    ...(item.style !== undefined ? { style: item.style } : {}),
    ...(item.exposure !== undefined ? { exposure: item.exposure } : {}),
    ...(item.long === true ? { long: true } : {}),
    ...(item.tags ? { tags: [...item.tags] } : {}),
  } as unknown as BlueprintEntry
  clothingBps.set(item, bp)
  return bp
}

/** 戴在飾品格的服裝（襪；ITEMS 7.1 節「襪放在腿的飾品格」）：服裝而且標籤寫了 acc:neck 或 acc:leg。 */
export function clothingOnAccessorySlot(item: Pick<ItemEntry, 'category' | 'tags'> | undefined): boolean {
  return !!item && itemIsClothing(item) && (item.tags ?? []).some((t) => t === 'acc:neck' || t === 'acc:leg')
}

/** 戴得上飾品格的物品：飾品、攝影臂（0ic），或戴在飾品格的服裝（M7-small-16）。 */
export function wearsOnAccessorySlot(item: (Pick<ItemEntry, 'category' | 'tags'> & { camera?: unknown }) | undefined): boolean {
  // 攝影臂（物品寫 camera: arm，category tool）也戴在通用格（EQUIPMENT 第 3 節、ITEMS 第 6 節；0ic）
  return !!item && (item.category === 'accessory' || item.camera === 'arm' || clothingOnAccessorySlot(item))
}

/** 背包裡一件穿得上的服裝物品（寫了 covers；M7-small-16）：回背包裡那一疊；不是、或背包裡沒有是 undefined。 */
export function clothingStack(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'inventory'>, id: string): ItemStack | undefined {
  return clothingBlueprint(k, id) ? plainStack(state, id) : undefined
}

/** 一個角色身上的四層。沒穿過東西的人是空的；回傳的是複本，改它不會改到狀態。 */
export function gearOf(state: GameState, actor: ActorId): Gear {
  return gearFromRaw(state.actors[actor]?.ext.gear)
}

/** 一筆「放進或拿掉一格」套在 Gear 上（變更的 apply 與穿脫前的預演共用）。 */
export function setSlot(g: Gear, group: GearGroup, slot: string, item: string | null): void {
  const bag = g[group] as Record<string, string>
  if (item === null) delete bag[slot]
  else bag[slot] = item
}

export const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0)
const stat = (p: PartEntry, key: string): number => (typeof p.stats?.[key] === 'number' && Number.isFinite(p.stats[key]) ? p.stats[key]! : 0)
export { stat as partStat }

/** 這一疊的設計圖（stack.id 是設計圖的 id）；服裝物品（寫了 covers）是它當成的那一張（clothingBlueprint；M7-small-16）。 */
export function blueprintOf(k: Kernel, stack: ItemStack | undefined): BlueprintEntry | undefined {
  return blueprintOfContent(k.content, stack) ?? (stack ? clothingBlueprint(k, stack.id) : undefined)
}

/** 一件成品裝著的零件（找不到的零件 id 略過；內嵌的零件也讀得到：經核心的 partOf）。type 是裝在哪一類（parts 的鍵）。 */
export function partsOf(k: Kernel, stack: ItemStack): FittedPart[] {
  return partsOfContent(k.content, stack.data)
}

/**
 * 這一疊成品合起來是什麼（核心的 productOf：零件、drawback、quirk、精工的 bonus 都在 stats 裡）；不是成品、查不到設計圖是 undefined。
 * 服裝物品（寫了 covers；M7-small-16）是一件沒有零件的成品：設計圖是 clothingBlueprint，重量是物品的重量，stats 是空的。
 */
export function productOfStack(k: Kernel, stack: ItemStack | undefined): ProductInfo | undefined {
  if (!stack) return undefined
  const info = productOf(k.content, stack.id, stack.data)
  if (info) return info
  const bp = clothingBlueprint(k, stack.id)
  return bp ? { bp, parts: [], missing: [], grade: bp.grade, legal: bp.legal, brands: [], seams: 0, allBio: false, weight: bp.weight, stats: {}, affinity: {}, quirks: [], traits: [] } : undefined
}

export interface WornPiece {
  uid: string
  stack: ItemStack
  bp: BlueprintEntry
  /** 它佔著的穿著格 */
  slots: WearSlot[]
}

/** 身上穿著的每一件（連身類只算一件；背包裡已經不在的、設計圖不是護甲的略過）。 */
export function wornPieces(k: Kernel, state: GameState, gear: Gear): WornPiece[] {
  const out = new Map<string, WornPiece>()
  for (const slot of WEAR_SLOTS) {
    const uid = gear.worn[slot]
    if (!uid) continue
    const have = out.get(uid)
    if (have) {
      have.slots.push(slot)
      continue
    }
    const stack = wornStack(state, uid)
    const bp = blueprintOf(k, stack)
    if (stack && bp?.kind === 'armor') out.set(uid, { uid, stack, bp, slots: [slot] })
  }
  return [...out.values()]
}

/** 快取格的格數：每個人 2 ＋ 身上每一件設計圖的 quick ＋ 戴著的每一個飾品的 quick，最多 8（EQUIPMENT 4.1 節）。 */
export function quickCapacity(k: Kernel, state: GameState, gear: Gear): number {
  let n = QUICK_BASE
  for (const p of wornPieces(k, state, gear)) n += Math.floor(num(p.bp.quick))
  for (const id of Object.values(gear.acc)) n += Math.floor(num(k.content.get<ItemEntry>('item', id as string)?.quick))
  return Math.min(QUICK_MAX, n)
}

export const sumQty = (list: ReadonlyArray<{ qty: number }>): number => list.reduce((n, q) => n + q.qty, 0)

/** 快取格照順序放，放不下的（超過格數、背包裡不夠的）去掉。 */
export function fitQuick(list: ReadonlyArray<{ item: string; qty: number }>, cap: number, have: (item: string) => number): Array<{ item: string; qty: number }> {
  const out: Array<{ item: string; qty: number }> = []
  const used = new Map<string, number>()
  let room = cap
  for (const e of list) {
    const q = Math.min(e.qty, room, have(e.item) - (used.get(e.item) ?? 0))
    if (q <= 0) continue
    out.push({ item: e.item, qty: q })
    used.set(e.item, (used.get(e.item) ?? 0) + q)
    room -= q
  }
  return out
}
