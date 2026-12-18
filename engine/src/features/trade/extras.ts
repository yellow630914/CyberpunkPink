// L6 功能 trade 的店內機制（0ij；SITES 13.3、13.5、13.6、13.9 節；TRADE 第 2 節「構裝與 SKIN 上架、店的營業時段」之後的幾條）：
//   條件店  shop.requires：核心的條件（好感、旗標、時間……）全部成立才進得去；不成立 shopBlock 說缺什麼（requiresBlock）
//   許可    shop_type.scan_permit：許可類的貨買的時候要出示執照（背包裡有帶 license 或 license:<貨的 id> 標籤的物品；和 security 的 hasLicense 同一個約定）；沒有就擋（permitBlock）
//   預約    shop.reserve_dc：買要先預約；預約是一次交涉檢定（reserve.ts 的 reserveDraft，報告 trade.reserve），成功這一週買得了、失敗要等下週（reserveBlock）
//   訂做    shop.order_days：買了不當場拿到，記一筆訂單，到時候由 time.passed 自動進背包（deliverDraft）
//   保固    shop.warranty：買到的構裝記一次免費修（warrantyOf；修的那一邊要問，見 dev/work/0ij-a.md）
//   老攤    shop.bug_die：每件買的擲 1d(bug_die)，擲到 1 記成帶著後門或追蹤器（bugRolls；只記，不發作）
// 這個檔不碰登錄表；進入點在 checkout.ts（shopBlock、buyBlock、checkout）、index.ts（time.passed）、view.ts（畫面）。

import type { Change, Condition, GameState, GameTime, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { MINUTES_PER_DAY, clone, dcFor, deriveRng, toMinutes, weeklyRule } from '../../core'
import type { BugRow, OrderRow, ShopEntry, ShopTypeEntry, TradeItem } from './model'
import { comesWithOf, itemOf, shopEntry, tradeChange, tradeOf, tradeRules } from './model'

export const RESERVE_ACTION = 'trade.reserve'
export const DELIVER_ACTION = 'trade.deliver'
/** 預約的檢定：魅力＋交涉（和殺價的講價同一組）。 */
export const RESERVE_ATTR = 'charm'
export const RESERVE_SKILL = 'negotiate'

const ctxOf = (k: Kernel, state: GameState) => ({ state, stats: k.stats, timeRules: k.timeRules })
const asList = (r: ShopEntry['requires']): Condition[] => (r === undefined ? [] : (Array.isArray(r) ? r : [r]) as Condition[])

// ---- 條件店 ----

/** 這間店的進門條件現在擋住的原因（一句完整的話）；沒寫條件、全部成立是 null。條件丟錯、說不出原因的當作擋住。 */
export function requiresBlock(k: Kernel, state: GameState, shop: ShopEntry): string | null {
  const list = asList(shop.requires)
  if (list.length === 0) return null
  const cond: Condition = { kind: 'all', of: list }
  try {
    const ctx = ctxOf(k, state)
    if (k.conditions.test(cond, ctx)) return null
    return `${shop.name}不接待你：${k.conditions.explain(cond, ctx) ?? '進門的條件還沒有成立'}。`
  } catch {
    return `${shop.name}不接待你：進門的條件現在查不了。`
  }
}

// ---- 許可 ----

/** 持有這件貨的執照：背包裡有帶 license 標籤、或 license:<貨的 id> 標籤的物品（security 的 hasLicense 同一個約定）。 */
export function hasPermit(k: Kernel, state: GameState, item: string): boolean {
  try {
    return k.conditions.test({ kind: 'any', of: [{ kind: 'has_item', tag: 'license' }, { kind: 'has_item', tag: `license:${item}` }] }, ctxOf(k, state))
  } catch {
    return false
  }
}

/** 許可類的貨沒有執照買不了（這種店 scan_permit: true 才查；現實的店與暗礁不查）：一句話的原因；查過了或不用查是 null。 */
export function permitBlock(k: Kernel, state: GameState, type: ShopTypeEntry, it: TradeItem): string | null {
  if (type.scan_permit !== true || it.legal !== 'permit') return null
  if (hasPermit(k, state, it.id)) return null
  return `${it.name}是許可類的貨，買的時候要出示執照，你沒有。到貞網局・派出所的許可申請窗口辦一張。`
}

// ---- 預約 ----

/** 現在是第幾週（週一 06:00 起算，和洗錢的上限同一個算法）。 */
export function weekOf(k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'time'>): number {
  const r = weeklyRule(k.timeRules)
  return Math.floor((toMinutes(state.time) - r.offset) / r.every)
}

export type ReserveState = 'none' | 'ok' | 'failed'
/** 這間店這一週的預約：還沒約（none）、約上了（ok）、約失敗了要等下週（failed）。 */
export function reserveState(k: Pick<Kernel, 'timeRules'>, state: GameState, shop: ShopEntry): ReserveState {
  const rec = tradeOf(state).reserve[shop.id]
  if (!rec || rec.week !== weekOf(k, state)) return 'none'
  return rec.ok ? 'ok' : 'failed'
}

/** 買要先預約：沒預約（或這週約失敗）的原因；不用預約、已經約上了是 null。 */
export function reserveBlock(k: Kernel, state: GameState, shop: ShopEntry): string | null {
  if (shop.reserve_dc === undefined) return null
  const st = reserveState(k, state, shop)
  if (st === 'ok') return null
  if (st === 'failed') return `${shop.name}這一週的預約沒約上，要等下週再約。`
  return `${shop.name}要先預約才能買（交涉 DC ${dcFor(shop.reserve_dc, state.rules)}）；訪客只能看。`
}

/** 現在能不能去約：店沒開、不用預約、這週已經約過了的原因（一句話）；能約是 null。店開不開由呼叫的人先問（shopBlock），這裡不重複。 */
export function reserveAskBlock(k: Kernel, state: GameState, shop: ShopEntry): string | null {
  if (shop.reserve_dc === undefined) return `${shop.name}不用預約。`
  if (!state.pc || !state.actors[state.pc]) return '沒有主角，沒辦法預約。'
  const st = reserveState(k, state, shop)
  if (st === 'ok') return `${shop.name}這一週已經預約上了，直接買就好。`
  if (st === 'failed') return `${shop.name}這一週的預約沒約上，要等下週再約。`
  return null
}

// ---- 訂做 ----

/** 這間店的貨是訂做的（買了要等幾天交貨）；不是 undefined。 */
export const orderDays = (shop: ShopEntry): number | undefined => shop.order_days

/** 下一張訂單的交貨時間（遊戲的總分鐘）：現在加 days 天。 */
export const dueOf = (state: Pick<GameState, 'time'>, days: number): number => toMinutes(state.time) + days * MINUTES_PER_DAY

/** 還沒交貨的訂單（照交貨時間排）；只看某間店就給店的 id。 */
export function pendingOrders(state: Pick<GameState, 'ext'>, shop?: string): OrderRow[] {
  return tradeOf(state).orders.filter((o) => shop === undefined || o.shop === shop).sort((a, b) => a.due - b.due)
}

/**
 * 到了交貨時間的訂單送進背包（time.passed；每一筆各生效一次）：回傳報告 trade.deliver（kind downtime）；沒有到時間的是 null。
 * 訂單查不到的物品（內容換了）照樣送（背包照內容 id 記），不當作錯。
 */
export function deliverDraft(k: Kernel, state: GameState, to: GameTime): ReportDraft | null {
  const toM = toMinutes(to)
  const trade = tradeOf(state)
  const due = trade.orders.filter((o) => o.due <= toM).sort((a, b) => a.due - b.due)
  if (due.length === 0) return null
  trade.orders = trade.orders.filter((o) => o.due > toM)
  const changes: Change[] = due.map((o) => ({ op: 'item', id: o.item, qty: o.qty }) as Change)
  // 訂做的東西到了，附送的（comes_with；0kn-D2）一起進背包
  for (const o of due) for (const w of comesWithOf(k, o.item)) changes.push({ op: 'item', id: w, qty: o.qty })
  changes.push(tradeChange(state, trade, tradeRules(k).decay_recover))
  const beats: TimelineBeat[] = due.map((o) => {
    const shop = shopEntry(k, o.shop)
    const what = `${itemOf(k, o.item)?.name ?? o.item} ×${o.qty}`
    return { layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text: `${shop?.name ?? '訂做的店'}把訂做的${what}送來了。`, tag: DELIVER_ACTION, data: { shop: o.shop, item: o.item, qty: o.qty } }
  })
  const summary = `訂做的東西到了：${due.map((o) => `${itemOf(k, o.item)?.name ?? o.item} ×${o.qty}`).join('、')}。`
  return {
    kind: 'downtime', action: DELIVER_ACTION, location: clone(state.location), party: [], timeline: beats, changes,
    outcome: { result: 'delivered', summary }, narration: { results: [summary] },
  }
}

// ---- 保固 ----

/** 這個構裝還有幾件有一次免費修（沒有是 0）。修的那一邊問它；用掉一次要自己寫回 state.ext.trade.warranty。 */
export const warrantyOf = (state: Pick<GameState, 'ext'>, item: string): number => tradeOf(state).warranty[item] ?? 0

// ---- 老攤的後門與追蹤器 ----

/**
 * 每件買的擲 1d(bug_die)，擲到 1 就帶著後門或追蹤器（另一個骰決定哪一種）；亂數照 state.rng 的游標（用途帶店與物品、第幾件），所以同一份存檔重放結果一樣。
 * 回傳帶著東西的那幾件（只記；怎麼發作是用到它的功能的事）與擲了幾顆（呼叫的人把游標推進這麼多）。
 */
export function bugRolls(state: GameState, shop: ShopEntry, lines: Array<{ item: string; qty: number }>): { bugs: BugRow[]; rolled: number } {
  const die = shop.bug_die
  if (die === undefined) return { bugs: [], rolled: 0 }
  const bugs: BugRow[] = []
  let rolled = 0
  for (const l of lines) {
    for (let i = 0; i < l.qty; i++) {
      const rng = deriveRng(state.rng, `trade/bug/${shop.id}/${l.item}`, rolled)
      rolled += 1
      if (rng.int(1, die) !== 1) continue
      bugs.push({ item: l.item, kind: rng.int(0, 1) === 0 ? 'backdoor' : 'tracker', shop: shop.id, day: state.time.day })
    }
  }
  return { bugs, rolled }
}
