// L6 功能 cyberware 的授權鎖買法（CYBERWARE 第 5 節的三種買法；0es）。
// 買一件帶特性 license_lock 的義體成品（店裡的貨：設計圖加原廠組合）時，回答 trade 宣告的掛點 trade.license：三種買法各自的買價比例、每週訂閱費、一句說明、買到的那一件的 data.lock。
//   買斷    全額；沒有鎖（不寫 lock）。
//   訂閱    先不付（比例見規則表 license_upfront），每週付全額的 subscription_rate（帳單項目 2；lock.ts 的 subscriptionLines），沒付就鎖。lock: { kind: 'subscription', holder?, owed: 0 }；weekly 不寫（照成品價現算）。
//   契約    免費（比例見 license_upfront），代價是交出部分橋權。lock: { kind: 'contract', holder?, owed: 0 }。目前只做標記與說明：掃橋看得到、有授權鎖的東西要先解鎖才能改、破解可以拿掉；
//           企業遠端讀取、限制、接管三件事規格沒寫觸發的時機與後果，沒有做（dev/work/0es-part-traits.md 列出要定的事）。
// holder 是鎖握在誰手上：拿帶 license_lock 的零件的牌子，查得到同名的勢力就寫（破解失敗時那個勢力的敵對值加 crack_hostility）。
// 只對義體（設計圖 kind 是 cyberware）而且不是橋的成品有三種買法：武器、護甲的授權鎖要 gear 讀 lock 才有「功能停止」，橋鎖住會讓能力全停，這兩種還不給選（只有買斷）。

import type { BlueprintEntry, GameState, Kernel } from '../../core'
import { productOf, productPrice } from '../../core'
import { cyberRules } from './model'
import type { CyberLock, LockKind } from './lock'

export const LICENSE_TRAIT = 'license_lock'

/** 買法的種類（和 trade 的 LicenseKind 同一組字；兩邊不互相 import，這裡只認字） */
export const LICENSE_KINDS = ['buyout', 'subscription', 'contract'] as const
export type LicenseKind = (typeof LICENSE_KINDS)[number]

/** 兩種鎖給玩家看的說明（買的時候、成品的授權鎖檢視都用） */
export const LOCK_TEXT: Record<LockKind, string> = {
  subscription: '訂閱：不用先付，每週付全額的一小部分；沒付就鎖，功能停止，沉溺成本照算。付清欠款、破解或偽造授權才解得開。',
  contract: '契約：免費，但你交出部分橋權：企業可以遠端讀取、限制、或在指定情況下接管這件義體（現在只有標記，還沒有實際動作）。破解或偽造授權可以拿掉。',
}
export const BUYOUT_TEXT = '買斷：付全額，沒有授權鎖，也沒有每週的費用。'

/** 每週的訂閱費：成品價 × 規則表 subscription_rate 四捨五入（P11）。lock.ts 的 weeklyOf 與買的時候的報價共用這一個式子。 */
export const subscriptionWeekly = (k: Pick<Kernel, 'content'>, price: number): number => Math.max(0, Math.round(price * cyberRules(k).subscription_rate + 1e-9))

interface Answer {
  options: Array<{ kind: LicenseKind; mult: number; weekly: number; text: string; lock?: Record<string, unknown> }>
}

/** 掛點 trade.license：這件成品有哪幾種買法（沒有授權鎖、不是義體、是橋的不回答）。 */
export function licenseAnswer(k: Kernel, _state: GameState, item: string): Answer | undefined {
  const bp = k.content.get<BlueprintEntry>('blueprint', item)
  if (!bp || bp.kind !== 'cyberware' || bp.slot === 'bridge') return undefined
  const info = productOf(k.content, item)
  if (!info || !info.traits.includes(LICENSE_TRAIT)) return undefined
  const rules = cyberRules(k)
  const price = productPrice(k.content, item)
  // 鎖握在誰手上：帶授權鎖的零件的牌子（查得到同名的勢力才寫）；零件都沒有就看設計圖的牌子
  const brands = [...info.parts.filter((p) => p.part.traits?.includes(LICENSE_TRAIT)).map((p) => p.part.brand), bp.brand]
  const holder = k.content.hasKind('faction') ? brands.find((b) => typeof b === 'string' && k.content.has('faction', b)) : undefined
  const lock = (kind: LockKind): Record<string, unknown> => ({ kind, owed: 0, ...(holder ? { holder } : {}) })
  return {
    options: [
      { kind: 'buyout', mult: rules.license_upfront.buyout, weekly: 0, text: BUYOUT_TEXT },
      { kind: 'subscription', mult: rules.license_upfront.subscription, weekly: subscriptionWeekly(k, price), text: LOCK_TEXT.subscription, lock: lock('subscription') },
      { kind: 'contract', mult: rules.license_upfront.contract, weekly: 0, text: LOCK_TEXT.contract, lock: lock('contract') },
    ],
  }
}

/** 一筆 lock 紀錄的說明（畫面的授權鎖檢視用）。 */
export const lockText = (lock: Pick<CyberLock, 'kind'>): string => LOCK_TEXT[lock.kind]

type AnyHook = (name: string, owner: string, fn: (payload: never) => unknown) => void

/** 掛點 trade.license（features/trade 宣告的：這裡只認名字與格式，不 import）。 */
export function installLicenseHooks(k: Kernel): void {
  const on = k.hooks.on.bind(k.hooks) as unknown as AnyHook
  on('trade.license', 'cyberware', (({ state, item }: { state: GameState; item: string }) => licenseAnswer(k, state, item)) as never)
}
