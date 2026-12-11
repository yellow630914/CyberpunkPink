// L6 功能 cyberware 的授權鎖（CYBERWARE 第 5 節；0es、0ie）。
// 帶特性 license_lock 的義體成品（店裡的貨：設計圖加原廠組合）一律照售價買下，沒有買斷、訂閱、契約的選擇（使用者 2026-12-11，0ie）；
// 買下時掛上授權鎖 lock: { kind: 'subscription', holder?, owed: 0 }，之後每週帳單收授權費（成品價 × 規則表 subscription_rate，帳單項目 2；lock.ts 的 subscriptionLines）。
// 沒付成就鎖、功能停止（沉溺成本照算），欠的記在 lock.owed；付清欠款（crack.ts 的補繳）解鎖。欠款時所有有授權鎖的件一起鎖（lock.ts 的 subscriptionPieces）。
// 回答 trade 宣告的掛點 trade.license：這一件買了要掛什麼鎖。
// holder 是鎖握在誰手上：拿帶 license_lock 的零件的牌子，查得到同名的勢力就寫（破解失敗時那個勢力的敵對值加 crack_hostility）。
// 只對義體（設計圖 kind 是 cyberware）而且不是橋的成品掛鎖：武器、護甲的授權鎖要 gear 讀 lock 才有「功能停止」，橋鎖住會讓能力全停，這兩種還不掛（dev/work/0es-part-traits.md 第三節 5）。

import type { BlueprintEntry, GameState, Kernel } from '../../core'
import { productOf, productPrice } from '../../core'
import { cyberRules } from './model'

export const LICENSE_TRAIT = 'license_lock'

/** 授權鎖給玩家看的說明（成品的授權鎖檢視用） */
export const LOCK_TEXT = '授權鎖：每週付一小部分的授權費；沒付就鎖，功能停止，沉溺成本照算。付清欠款、破解或偽造授權才解得開。'

/** 每週的授權費：成品價 × 規則表 subscription_rate 四捨五入（P11）。lock.ts 的 weeklyOf 共用這一個式子。 */
export const subscriptionWeekly = (k: Pick<Kernel, 'content'>, price: number): number => Math.max(0, Math.round(price * cyberRules(k).subscription_rate + 1e-9))

/** 掛點 trade.license：買這件成品要掛的鎖（沒有授權鎖、不是義體、是橋的不回答）。 */
export function licenseAnswer(k: Kernel, _state: GameState, item: string): { lock: Record<string, unknown>; fee_weekly: number } | undefined {
  const bp = k.content.get<BlueprintEntry>('blueprint', item)
  if (!bp || bp.kind !== 'cyberware' || bp.slot === 'bridge') return undefined
  const info = productOf(k.content, item)
  if (!info || !info.traits.includes(LICENSE_TRAIT)) return undefined
  // 鎖握在誰手上：帶授權鎖的零件的牌子（查得到同名的勢力才寫）；零件都沒有就看設計圖的牌子
  const brands = [...info.parts.filter((p) => p.part.traits?.includes(LICENSE_TRAIT)).map((p) => p.part.brand), bp.brand]
  const holder = k.content.hasKind('faction') ? brands.find((b) => typeof b === 'string' && k.content.has('faction', b)) : undefined
  // fee_weekly：貨架上寫「每週授權費」用，和帳單同一個式子（成品價 × subscription_rate）；結帳不讀它
  return { lock: { kind: 'subscription', owed: 0, ...(holder ? { holder } : {}) }, fee_weekly: subscriptionWeekly(k, productPrice(k.content, item)) }
}

type AnyHook = (name: string, owner: string, fn: (payload: never) => unknown) => void

/** 掛點 trade.license（features/trade 宣告的：這裡只認名字與格式，不 import）。 */
export function installLicenseHooks(k: Kernel): void {
  const on = k.hooks.on.bind(k.hooks) as unknown as AnyHook
  on('trade.license', 'cyberware', (({ state, item }: { state: GameState; item: string }) => licenseAnswer(k, state, item)) as never)
}
