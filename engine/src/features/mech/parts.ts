// L6 功能 mech：整備用到的零件與殘件（背包裡找、配、扣）、板材與輔助槽怎麼算進數字。
// CRAFTING 15.3（一次修理吃的零件、機甲殘件一件抵兩件）、15.4（板槽與輔助槽）；ITEMS 14.1；工單 M6-mech-garage。
//
// 零件是內容種類 part 的一筆（type、grade、brand），背包裡一疊的 id 就是它的 id；殘件是物品（item）的一筆，帶 kind: 'mech_scrap'、frame（骨架 id）、grade
// （物品 id 慣例 mech_scrap_<骨架 id>，掉落在 features/enemies）。這裡只讀內容與背包，不改狀態：回傳「要扣哪些」，由呼叫的人寫成 item 變更。

import type { Change, ContentEntry, GameState, Kernel } from '../../core'
import { isRecord } from '../../core'
import type { MechFrame } from './model'
import { frameOf, mechRules } from './model'
import type { MechUnit } from './own'

/** 輔助槽認得的四種零件（其他類型放不進去）。 */
export const AUX_TYPES = ['sensor', 'power', 'actuator', 'neuron', 'spirit_chip'] as const
export type AuxType = (typeof AUX_TYPES)[number]
export const isAuxType = (v: unknown): v is AuxType => (AUX_TYPES as readonly unknown[]).includes(v)

type PartLite = ContentEntry & { name?: unknown; type?: unknown; grade?: unknown; brand?: unknown; price?: unknown }
type ItemLite = ContentEntry & { name?: unknown; kind?: unknown; frame?: unknown; grade?: unknown; price?: unknown }

export interface PartInfo { id: string; name: string; type: string; grade: number; brand: string | undefined; price: number }

const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v : undefined)

/** 一件零件的資料（內容的 part；查不到或格式不對是 undefined）。 */
export function partInfo(k: Pick<Kernel, 'content'>, id: string | null | undefined): PartInfo | undefined {
  if (!id || !k.content.hasKind('part')) return undefined
  const e = k.content.get<PartLite>('part', id)
  if (!e || !text(e.type) || typeof e.grade !== 'number' || !Number.isFinite(e.grade)) return undefined
  return { id, name: text(e.name) ?? id, type: e.type as string, grade: e.grade, brand: text(e.brand), price: typeof e.price === 'number' ? e.price : 0 }
}

export interface ScrapInfo { id: string; name: string; frame: string; grade: number; brand: string | undefined }

/** 一件機甲殘件的資料（物品：kind 是 mech_scrap；grade 寫在物品上，沒寫看骨架）。 */
export function scrapInfo(k: Pick<Kernel, 'content'>, id: string): ScrapInfo | undefined {
  if (!k.content.hasKind('item')) return undefined
  const e = k.content.get<ItemLite>('item', id)
  if (!e || e.kind !== 'mech_scrap') return undefined
  const frame = text(e.frame)
  if (!frame) return undefined
  const f = frameOf(k, frame)
  const grade = typeof e.grade === 'number' && Number.isFinite(e.grade) ? e.grade : f?.grade
  if (grade === undefined) return undefined
  return { id, name: text(e.name) ?? id, frame, grade, brand: f?.brand }
}

/** 骨架價：frame_price，沒寫就是目錄價 × 0.002（ITEMS 14.1），再沒有是 0。 */
export function framePrice(f: Pick<MechFrame, 'frame_price' | 'price'> | undefined): number {
  if (!f) return 0
  if (typeof f.frame_price === 'number' && Number.isFinite(f.frame_price)) return f.frame_price
  return typeof f.price === 'number' && Number.isFinite(f.price) ? Math.round(f.price * 0.002) : 0
}

/** 骨架原本掛著的武器 id：stock，不超過武器掛點數（沒寫是空的）。 */
export const stockWeapons = (f: Pick<MechFrame, 'stock' | 'hardpoints'>): string[] => (f.stock ?? []).slice(0, f.hardpoints[0])

/** 機甲武器的名字（查不到用 id）。 */
export const weaponName = (k: Pick<Kernel, 'content'>, id: string): string => (k.content.hasKind('mech_weapon') ? (k.content.get<ContentEntry & { name?: string }>('mech_weapon', id)?.name ?? id) : id)

/** 機甲武器的價（mech_weapon 的 price；查不到是 0）。 */
export function weaponPrice(k: Pick<Kernel, 'content'>, id: string): number {
  const e = k.content.hasKind('mech_weapon') ? k.content.get<ContentEntry & { price?: unknown }>('mech_weapon', id) : undefined
  return typeof e?.price === 'number' && Number.isFinite(e.price) ? e.price : 0
}

/** 修理係數：骨架的 repair_coef，沒寫是 1。 */
export const repairCoef = (f: Pick<MechFrame, 'repair_coef'> | undefined): number => (typeof f?.repair_coef === 'number' && f.repair_coef >= 0 ? f.repair_coef : 1)

// ---- 板材與輔助槽 ----

/** 這具機甲板槽的板材加的耐久（板材 I～IV 級各加 plate_hp 的數字；連同骨架不超過同級精英生命 × cap_mult，夾在骨架之後剩下的空間）。 */
export function plateBonus(k: Pick<Kernel, 'content'>, m: Pick<MechUnit, 'frame' | 'grade' | 'mounts'>, extraPlates: ReadonlyArray<string | null> = m.mounts.plates): number {
  const rules = mechRules(k)
  let sum = 0
  for (const id of extraPlates) {
    const part = partInfo(k, id)
    if (!part || part.type !== 'plate') continue
    sum += rules.plate_hp[Math.max(0, Math.min(rules.plate_hp.length - 1, Math.floor(part.grade) - 1))]!
  }
  const frame = frameOf(k, m.frame)
  if (!frame) return sum
  return Math.max(0, Math.min(sum, plateCap(k, m.grade) - frame.durability))
}

/** 這一級機體耐久的上限（板材連同骨架）：同級精英生命 × cap_mult，往下取整。 */
export function plateCap(k: Pick<Kernel, 'content'>, grade: number): number {
  const rules = mechRules(k)
  return Math.floor(rules.elite_hp[Math.max(0, Math.min(rules.elite_hp.length - 1, grade - 1))]! * rules.cap_mult + 1e-9)
}

/** 輔助槽裡裝了哪幾種零件（類型，同一種只算一件，照 AUX_TYPES 的順序）。 */
export function auxTypes(k: Pick<Kernel, 'content'>, m: Pick<MechUnit, 'mounts'>): AuxType[] {
  const have = new Set<string>()
  for (const id of m.mounts.aux) {
    const p = partInfo(k, id)
    if (p && isAuxType(p.type)) have.add(p.type)
  }
  return AUX_TYPES.filter((t) => have.has(t))
}

// ---- 背包裡找零件 ----

export interface Need {
  type: string
  /** 等級至少是這個 */
  grade: number
  /** 授權鎖的骨架只吃這個牌子 */
  brand?: string
  /** 這一件是給什麼用的（給玩家看：「致動器」「第 2 件板材」） */
  label: string
}

export interface Filled {
  need: Need
  /** 用背包裡的零件、用殘件，或沒有 */
  by: 'part' | 'scrap' | null
  /** 零件或殘件的 id */
  id?: string
  name?: string
  /**
   * 這一件的目錄價（給畫面顯示的參考，不進大修與修理的總價算式；M7-gaps-feature 第 4 項，暫定）：
   * by 是 part／scrap：用到的那件零件、殘件的目錄價；by 是 null（缺的）：內容裡能補上這一格（種類相同、等級夠、牌子對）的零件裡目錄價最便宜的那一件，一件都沒有就不給。
   */
  price?: number
}

/** 一件殘件的目錄價（物品的 price；沒寫是 0）。 */
function scrapPrice(k: Pick<Kernel, 'content'>, id: string): number {
  const e = k.content.get<ItemLite>('item', id)
  return typeof e?.price === 'number' && Number.isFinite(e.price) ? e.price : 0
}

/** 缺的那一格的參考價：內容的 part 裡能補上它的最便宜那一件的目錄價；沒有能補的是 undefined。 */
function cheapestFor(k: Pick<Kernel, 'content'>, need: Need): number | undefined {
  if (!k.content.hasKind('part')) return undefined
  let best: number | undefined
  for (const e of k.content.list<PartLite>('part')) {
    const p = partInfo(k, e.id)
    if (!p || p.type !== need.type || p.grade < need.grade || (need.brand !== undefined && p.brand !== need.brand)) continue
    if (best === undefined || p.price < best) best = p.price
  }
  return best
}

const countOf = (state: Pick<GameState, 'inventory'>, id: string): number => state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)

/**
 * 把一串需求配給背包：先用零件（等級夠、牌子對、最低的那一級先用），配不到的用機甲殘件（一件抵兩件；殘件的級夠、牌子對）。
 * 殘件算成一件換兩個需求，沒用滿的那一半不退（用掉一件就是一件）。
 */
export function fillNeeds(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'inventory'>, needs: Need[]): { filled: Filled[]; changes: Change[]; missing: Need[]; scraps: number } {
  const ids = [...new Set(state.inventory.map((s) => s.id))]
  const left = new Map<string, number>()
  for (const id of ids) left.set(id, countOf(state, id))
  const parts = ids.map((id) => partInfo(k, id)).filter((p): p is PartInfo => !!p).sort((a, b) => a.grade - b.grade || (a.id < b.id ? -1 : 1))
  const scraps = ids.map((id) => scrapInfo(k, id)).filter((s): s is ScrapInfo => !!s).sort((a, b) => a.grade - b.grade || (a.id < b.id ? -1 : 1))
  const half = new Map<string, number>()
  const used = new Map<string, number>()
  const filled: Filled[] = []
  const missing: Need[] = []
  for (const need of needs) {
    const part = parts.find((p) => p.type === need.type && p.grade >= need.grade && (need.brand === undefined || p.brand === need.brand) && (left.get(p.id) ?? 0) > 0)
    if (part) {
      left.set(part.id, (left.get(part.id) ?? 0) - 1)
      used.set(part.id, (used.get(part.id) ?? 0) + 1)
      filled.push({ need, by: 'part', id: part.id, name: part.name, price: part.price })
      continue
    }
    // 先用已經拆開一半的殘件，再拆新的
    const fits = (s: ScrapInfo): boolean => s.grade >= need.grade && (need.brand === undefined || s.brand === need.brand)
    const open = scraps.find((s) => fits(s) && (half.get(s.id) ?? 0) > 0)
    if (open) {
      half.set(open.id, (half.get(open.id) ?? 0) - 1)
      filled.push({ need, by: 'scrap', id: open.id, name: open.name, price: scrapPrice(k, open.id) })
      continue
    }
    const fresh = scraps.find((s) => fits(s) && (left.get(s.id) ?? 0) > 0)
    if (fresh) {
      left.set(fresh.id, (left.get(fresh.id) ?? 0) - 1)
      used.set(fresh.id, (used.get(fresh.id) ?? 0) + 1)
      half.set(fresh.id, (half.get(fresh.id) ?? 0) + 1)
      filled.push({ need, by: 'scrap', id: fresh.id, name: fresh.name, price: scrapPrice(k, fresh.id) })
      continue
    }
    const ref = cheapestFor(k, need)
    filled.push({ need, by: null, ...(ref !== undefined ? { price: ref } : {}) })
    missing.push(need)
  }
  const changes: Change[] = [...used.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([id, qty]) => ({ op: 'item', id, qty: -qty }))
  const scrapCount = [...used.keys()].filter((id) => scraps.some((s) => s.id === id)).reduce((n, id) => n + (used.get(id) ?? 0), 0)
  return { filled, changes, missing, scraps: scrapCount }
}

/** 需求缺的句子：「缺致動器（III 級以上）。」 */
export const missingText = (needs: Need[]): string => `缺${needs.map((n) => `${n.label}（${n.grade} 級以上）`).join('、')}。`

/** 背包裡有幾件這個 id。 */
export const bagCount = (state: Pick<GameState, 'inventory'>, id: string): number => countOf(state, id)

/** 授權鎖：這一具的骨架牌子在 locked_brands 裡，零件只吃同牌子的。 */
export function brandLock(k: Pick<Kernel, 'content'>, frame: Pick<MechFrame, 'brand'> | undefined): string | undefined {
  const brand = frame?.brand
  return brand && mechRules(k).locked_brands.includes(brand) ? brand : undefined
}

/** 招牌有沒有這一條（字串、{ id } 或 { 鍵: true }）。 */
export function hasTrait(frame: Pick<MechFrame, 'traits'> | undefined, id: string): boolean {
  for (const t of frame?.traits ?? []) {
    if (t === id) return true
    if (isRecord(t) && (t.id === id || t[id] === true)) return true
  }
  return false
}
