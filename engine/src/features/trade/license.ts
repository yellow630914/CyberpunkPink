// L6 功能 trade 的授權鎖買法（CYBERWARE 第 5 節「企業出的義體有三種買法」；0es）。
// 買一件成品時，如果它帶授權鎖，店要讓玩家選：買斷（全額）、訂閱（先不付，每週付全額的 3%）、契約（免費，交出部分橋權）。
// 哪些成品有這三種買法、每一種買價乘多少、每週付多少、鎖的紀錄怎麼寫，都是別的功能的事（義體是 cyberware，規則表 cyber_rule）：
// 這裡只宣告掛點 trade.license，請它們回答，自己不認得「授權鎖」是什麼。沒有人回答就只有買斷（照原價，不寫 lock）。

import type { GameState, Kernel } from '../../core'
import { isRecord } from '../../core'

export const LICENSE_KINDS = ['buyout', 'subscription', 'contract'] as const
export type LicenseKind = (typeof LICENSE_KINDS)[number]
export const LICENSE_NAME: Record<LicenseKind, string> = { buyout: '買斷', subscription: '訂閱', contract: '契約' }

/** 一種買法（掛點 trade.license 回答的一項）。 */
export interface LicenseOption {
  kind: LicenseKind
  /** 買價乘多少（店裡算好的價錢最後一步；買斷是 1） */
  mult: number
  /** 買了之後每週要付多少（訂閱；買斷與契約是 0） */
  weekly: number
  /** 給玩家看的一句說明（代價是什麼） */
  text: string
  /** 買到的那一件成品的 data.lock（買斷不寫）：格式由回答的功能定，trade 原樣放進成品資料 */
  lock?: Record<string, unknown>
}

declare module '../../core' {
  interface HookMap {
    /** 買一件成品（設計圖的 id，原廠組合）時問：它有哪幾種買法。回傳 { options }（至少有買斷）；沒有授權鎖的不回傳。 */
    'trade.license': [{ state: GameState; item: string }, { options: LicenseOption[] } | void]
  }
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0

/** 這件成品現在有哪幾種買法（整理過：格式不對的略過；沒有人回答、或只有一種買法時回傳空陣列＝不用選，照原價買）。 */
export function licenseOptions(k: Kernel, state: GameState, item: string): LicenseOption[] {
  for (const { result } of k.hooks.run('trade.license', { state, item })) {
    if (!isRecord(result) || !Array.isArray(result.options)) continue
    const seen = new Set<string>()
    const out: LicenseOption[] = []
    for (const o of result.options as unknown[]) {
      if (!isRecord(o) || !(LICENSE_KINDS as readonly unknown[]).includes(o.kind) || seen.has(o.kind as string) || !isNum(o.mult)) continue
      seen.add(o.kind as string)
      out.push({
        kind: o.kind as LicenseKind, mult: o.mult, weekly: isNum(o.weekly) ? Math.round(o.weekly) : 0, text: typeof o.text === 'string' ? o.text : '',
        ...(isRecord(o.lock) ? { lock: JSON.parse(JSON.stringify(o.lock)) as Record<string, unknown> } : {}),
      })
    }
    if (out.length > 1) return out
  }
  return []
}

/** 玩家選的那一種（沒選是買斷）；沒有這種買法是 undefined。沒有選擇（空陣列）時買斷是「沒有授權鎖的原價」，回傳 null。 */
export function licensePick(options: readonly LicenseOption[], kind: LicenseKind | undefined): LicenseOption | null | undefined {
  if (options.length === 0) return kind === undefined || kind === 'buyout' ? null : undefined
  return options.find((o) => o.kind === (kind ?? 'buyout'))
}
