// L6 裝備：身上的四層怎麼記（actor.ext.gear），以及讀它們的小工具（EQUIPMENT 第 1～4 節）。
// 穿上、帶上之後東西還在背包裡，Gear 只記哪一格放的是哪一件。
// 設計圖、零件的格式與讀零件的小工具在核心（core/content/product.ts；M4-core-product，dev/adr/0019 第一節）：這裡只留 gear 自己的名字。

import type { ActorId, BlueprintEntry, CarrySlot, FittedPart, GameState, ItemEntry, ItemStack, Kernel, PartEntry, PartNeed, WearSlot } from '../../core'
import type { ProductInfo } from '../../core'
import { BLUEPRINT_KINDS, CARRY_SLOTS, WEAR_SLOTS, WEIGHT_CLASSES, blueprintOf as blueprintOfContent, isRecord, partsOf as partsOfContent, productOf, stackOf } from '../../core'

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

/** 背包裡的成品，找不到再看是不是借來的。身上穿著的東西都經這個找。 */
export function wornStack(state: Pick<GameState, 'inventory'>, uid: string): ItemStack | undefined {
  return stackOf(state, uid) ?? lentStack(uid)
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

/** 這一疊的設計圖（stack.id 是設計圖的 id）。 */
export function blueprintOf(k: Kernel, stack: ItemStack | undefined): BlueprintEntry | undefined {
  return blueprintOfContent(k.content, stack)
}

/** 一件成品裝著的零件（找不到的零件 id 略過；內嵌的零件也讀得到：經核心的 partOf）。type 是裝在哪一類（parts 的鍵）。 */
export function partsOf(k: Kernel, stack: ItemStack): FittedPart[] {
  return partsOfContent(k.content, stack.data)
}

/** 這一疊成品合起來是什麼（核心的 productOf：零件、drawback、quirk、精工的 bonus 都在 stats 裡）；不是成品、查不到設計圖是 undefined。 */
export function productOfStack(k: Kernel, stack: ItemStack | undefined): ProductInfo | undefined {
  return stack ? productOf(k.content, stack.id, stack.data) : undefined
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
