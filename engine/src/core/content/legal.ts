// L2 內容：沒寫合法性時照等級推（ITEMS 1.1 節），與零件的防掃描怎麼認（EQUIPMENT 6.3 節；ITEMS 第 9 節的欄位對照）。M7-small-10，dev/adr/0065。
// 服裝一律自由與服裝怎麼認（物品 category clothing、設計圖 kind armor 且基礎護甲 0）：M7-small-11，dev/adr/0066（使用者 2026-12-06 S10-2）。
// 讀的人：provisional.ts 的 fillItem／fillBlueprint／fillPart——物品、設計圖、零件沒寫 legal 的，存進登錄表時照這裡補，
// 之後 trade、auction、home、npcs、security、條件 has_item（stackLegal）讀到的都是登錄表裡這一個值。寫了的 legal 永遠照寫的，這裡不碰。
// 這一檔不 import 別的內容模組的值（kinds.ts 與 product.ts 都 import provisional.ts，避免繞圈）。

import type { LEGALITIES } from './kinds'

type Legal = (typeof LEGALITIES)[number]

/**
 * 等級 → 合法性（ITEMS 1.1 節「沒寫的照等級」：I 自由、II 自由、III 許可、IV 違禁）。索引 0 是 I 級。
 * V 級照 IV 級違禁：ITEMS 1.1 節對 V 級的獎勵零件明寫；物品與設計圖的 V 級（CRAFTING 第 4 節「原型，不在市面上」）同一張表，dev/adr/0065 第一節。
 */
export const GRADE_LEGAL: readonly Legal[] = ['free', 'free', 'permit', 'banned', 'banned']

/** 照等級推：等級不是 1～5 的數字時當 I 級（和 provisional.ts 補的等級同一個保底）；小數無條件捨去。 */
export function gradeLegal(grade: unknown): Legal {
  const g = typeof grade === 'number' && grade >= 1 && grade <= 5 ? Math.floor(grade) : 1
  return GRADE_LEGAL[g - 1]!
}

/**
 * 零件 traits 裡算「掃不到」的特性：`scan_immune`（ITEMS 第 9 節「掃不到」的寫法，轉換器寫的）與 `scan_proof`（EQUIPMENT 6.3 節，引擎原本的掃描讀的）。
 * 數字的「防掃描」寫在 `stats.scan_block`（ITEMS 第 9 節：防掃描 → scan_block 1）。
 */
export const SCAN_TRAITS = ['scan_immune', 'scan_proof'] as const

/** 這個零件自己帶防掃描（不看材質）：`stats.scan_block` 大於 0，或 `traits` 有 SCAN_TRAITS 其中一個。 */
export function partAntiScan(p: { stats?: unknown; traits?: unknown }): boolean {
  const stats = p.stats
  if (typeof stats === 'object' && stats !== null && !Array.isArray(stats)) {
    const v = (stats as Record<string, unknown>).scan_block
    if (typeof v === 'number' && v > 0) return true
  }
  return Array.isArray(p.traits) && p.traits.some((t) => (SCAN_TRAITS as readonly unknown[]).includes(t))
}

/** 掃描器掃不到這個零件（EQUIPMENT 6.3 節）：生體件（`material: 'bio'`，不必另外帶防掃描），或帶防掃描（partAntiScan）。一件東西要每個零件都掃不到才掃不到，由讀的人判斷。 */
export function partUnscannable(p: { material?: unknown; stats?: unknown; traits?: unknown }): boolean {
  return p.material === 'bio' || partAntiScan(p)
}

/**
 * 零件沒寫 legal 時的值（ITEMS 1.1 節）：
 * - 生體件（`material: 'bio'`）一律自由（CRAFTING 8.1 節：掃描不到，法律上不算義體）。
 * - 外皮（`type: 'skin'`）一律自由；帶防掃描的（partAntiScan）照等級——和別的東西同一張 GRADE_LEGAL，II 級是自由（使用者 2026-12-06 S10-1，dev/adr/0066）。
 * - 其餘照等級（V 級照 IV 級違禁）。
 */
export function partDefaultLegal(p: { grade?: unknown; material?: unknown; type?: unknown; stats?: unknown; traits?: unknown }): Legal {
  if (p.material === 'bio') return 'free'
  if (p.type === 'skin' && !partAntiScan(p)) return 'free'
  return gradeLegal(p.grade)
}

/** 物品算服裝的類別（ITEMS 第 7.1 節的成品服裝；欄位表 item.json 的 category）。飾品（accessory）、成人道具（toy）、物品的護甲（armor）都不算。 */
export const CLOTHING_ITEM_CATEGORY = 'clothing'

/** 這件物品是服裝：`category: 'clothing'`。 */
export function itemIsClothing(e: { category?: unknown }): boolean {
  return e.category === CLOTHING_ITEM_CATEGORY
}

/**
 * 服裝物品能佔的穿著格（M7-small-16；dev/adr/0071）：穿著 10 格扣掉護甲格（ITEMS 7.1 節「穿著 10 格，護甲格除外」）。
 * 等於 product.ts 的 WEAR_SLOTS 去掉 armor；這一檔不 import 別的內容模組的值，所以照抄一份（tests/features/M7-small-16.test.ts 鎖兩邊一致）。
 */
export const CLOTHING_WEAR_SLOTS = ['head', 'face', 'upper', 'lower', 'outer', 'hands', 'shoes', 'underwear_top', 'underwear_bottom'] as const

/** 服裝物品才能寫的三欄（M7-small-16）：佔哪幾個穿著格、曝露度、長外套。 */
export const CLOTHING_WEAR_FIELDS = ['covers', 'exposure', 'long'] as const

/**
 * 物品上「怎麼穿」的欄位格式（M7-small-16；dev/adr/0071）：
 *   covers    穿著格的陣列（CLOTHING_WEAR_SLOTS 裡的，至少一格、不重複）；寫了 features/gear 的 equip 才收這件衣服
 *   exposure  0～3 的整數（上身、下身、連身、內衣、內褲；ITEMS 7.1 節「曝露度」欄）
 *   long      true 是長外套（扣上時連下身也蓋住；EQUIPMENT 第 5 節）
 * 三欄都只有服裝（category clothing）能寫。風格 style 照舊由 features/gear 在 ready 檢查（飾品也寫）。
 */
export function clothingWearProblems(e: { category?: unknown; covers?: unknown; exposure?: unknown; long?: unknown }): string[] {
  const p: string[] = []
  const slots = CLOTHING_WEAR_SLOTS as readonly unknown[]
  if (e.covers !== undefined && !(Array.isArray(e.covers) && e.covers.length > 0 && e.covers.every((s) => slots.includes(s)) && new Set(e.covers).size === e.covers.length)) {
    p.push(`covers 要是穿著格的陣列（${CLOTHING_WEAR_SLOTS.join('、')}；至少一格、不重複；服裝不佔護甲格）`)
  }
  if (e.exposure !== undefined && !(typeof e.exposure === 'number' && Number.isInteger(e.exposure) && e.exposure >= 0 && e.exposure <= 3)) p.push('exposure 要是 0～3 的整數')
  if (e.long !== undefined && typeof e.long !== 'boolean') p.push('long 要是 true 或 false')
  if (!itemIsClothing(e)) for (const f of CLOTHING_WEAR_FIELDS) if (e[f] !== undefined) p.push(`${f} 只有服裝（category: clothing）能寫`)
  return p
}

/**
 * 這張設計圖做出來的是服裝：護甲設計圖（`kind: 'armor'`）而且基礎護甲 `armor` 是 0——ITEMS 3.3 節「護甲 0 的衣服、面具、手環、帽子是日用品」。
 * 基礎護甲 1 的（防彈衣、重甲、裝甲制服）是護甲，照等級。只看這兩欄：佔哪些穿著格（covers）、重量級都不管（dev/adr/0066 第二節）。
 */
export function blueprintIsClothing(bp: { kind?: unknown; armor?: unknown }): boolean {
  return bp.kind === 'armor' && bp.armor === 0
}

/**
 * 設計圖沒寫 legal 時的值：
 * - 槽（`require` 與 `optional`）至少一個、每一個都只收生體（`material: 'bio'`）的一律自由——做出來一定是全生體，
 *   成品照 productOf 本來就是自由（CRAFTING 3.4、8.1 節），設計圖自己也不該比它做出來的東西嚴。
 * - 服裝（blueprintIsClothing）一律自由（ITEMS 1.1 節「服裝一律自由」）。成品照舊看設計圖與零件裡最嚴的（productOf），裝了許可的纖維就是許可。
 * - 其餘照等級。
 */
export function blueprintDefaultLegal(bp: { grade?: unknown; kind?: unknown; armor?: unknown; require?: unknown; optional?: unknown }): Legal {
  const slots = [...(Array.isArray(bp.require) ? bp.require : []), ...(Array.isArray(bp.optional) ? bp.optional : [])]
  const bio = (s: unknown): boolean => typeof s === 'object' && s !== null && (s as { material?: unknown }).material === 'bio'
  if (slots.length > 0 && slots.every(bio)) return 'free'
  if (blueprintIsClothing(bp)) return 'free'
  return gradeLegal(bp.grade)
}

/** 物品算飾品的類別（ITEMS 7.2 節）。 */
export const ACCESSORY_ITEM_CATEGORY = 'accessory'

/**
 * 物品沒寫 legal 時的值：服裝（itemIsClothing）一律自由（ITEMS 1.1 節）；飾品（`category: 'accessory'`）也自由——
 * ITEMS 7.2 節「飾品多半自由……沒有許可以上的飾品」（會定位、放電、擋掃描的登記，要寫明；總指揮 2026-12-06，M7-small-11 的 S11-1）；其餘照等級。
 */
export function itemDefaultLegal(e: { grade?: unknown; category?: unknown }): Legal {
  if (itemIsClothing(e)) return 'free'
  if (e.category === ACCESSORY_ITEM_CATEGORY) return 'free'
  return gradeLegal(e.grade)
}
