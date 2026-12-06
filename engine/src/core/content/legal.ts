// L2 內容：沒寫合法性時照等級推（ITEMS 1.1 節），與零件的防掃描怎麼認（EQUIPMENT 6.3 節；ITEMS 第 9 節的欄位對照）。M7-small-10，dev/adr/0065。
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
 * - 外皮（`type: 'skin'`）一律自由；帶防掃描的（partAntiScan）照等級。
 * - 其餘照等級（V 級照 IV 級違禁）。
 */
export function partDefaultLegal(p: { grade?: unknown; material?: unknown; type?: unknown; stats?: unknown; traits?: unknown }): Legal {
  if (p.material === 'bio') return 'free'
  if (p.type === 'skin' && !partAntiScan(p)) return 'free'
  return gradeLegal(p.grade)
}

/**
 * 設計圖沒寫 legal 時的值：槽（`require` 與 `optional`）至少一個、每一個都只收生體（`material: 'bio'`）的一律自由——做出來一定是全生體，
 * 成品照 productOf 本來就是自由（CRAFTING 3.4、8.1 節），設計圖自己也不該比它做出來的東西嚴。其餘照等級。
 */
export function blueprintDefaultLegal(bp: { grade?: unknown; require?: unknown; optional?: unknown }): Legal {
  const slots = [...(Array.isArray(bp.require) ? bp.require : []), ...(Array.isArray(bp.optional) ? bp.optional : [])]
  const bio = (s: unknown): boolean => typeof s === 'object' && s !== null && (s as { material?: unknown }).material === 'bio'
  if (slots.length > 0 && slots.every(bio)) return 'free'
  return gradeLegal(bp.grade)
}

/** 物品沒寫 legal 時的值：照等級（物品沒有材質與外皮的分別）。 */
export function itemDefaultLegal(e: { grade?: unknown }): Legal {
  return gradeLegal(e.grade)
}
