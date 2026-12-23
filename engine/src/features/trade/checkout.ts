// L6 功能 trade 的購物車與結帳（TRADE 第 1 節「買與賣放進同一台購物車，一次結帳」、第 3.3 節、第 7 節、第 9 節、第 11 節；dev/work/M2-trade.md）。
// 改狀態的入口都是匯出一個純函式、回傳報告草稿：介面交給 Game.commit（或 commitNarrated）。任何一條不成立整車不結。

import type { Change, ContentEntry, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, chosenStyleProblems, clone, districtShopClosed, findByUid, formatAmount, isRecord, itemBlock, styleData, styleIds, toMinutes } from '../../core'
import type { BlueprintEntry, ProductData } from '../../core'
import { blackBlock, blackVisible, hiddenReason } from './black'
import { bugRolls, dueOf, permitBlock, requiresBlock, reserveBlock } from './extras'
import { licenseLock } from './license'
import type { OrderRow, Pay, Quote, ShopEntry, ShopTypeEntry, TradeItem } from './model'
import {
  PAYS, PAY_NAME, cargoResale, closedToday, comesWithOf, dealPrice, dealsToday, decayMult, facilityTypeOf, fenceable, goodsOf, hostilityOf, identityClass, intakeCount, isCargo, isFenced, isProductId, itemOf, matches, plainCount, priced, quote, shopEntry, shopHoursText, shopOpenNow, shopTypeOf, soldToday, stockOf,
  tradeCategoryOf, tradeChange, tradeOf, tradeRules, wornCount, wornUid,
} from './model'

export interface CartLine {
  item: string
  qty: number
  /** 賣帶實例資料的那一件（組裝的成品、零件）時指名是哪一件（背包裡 data.uid）；一般的東西不用寫，買的也不用 */
  uid?: string
  /** 買今天的優惠（M7-ai-wiring-c）：true 就是買優惠那一筆（不查架上、只能 1 個、照優惠價）；只對買有意義 */
  deal?: boolean
  /**
   * 買要選風格的東西（物品寫了 style_pick：一夜限定的換裝包、快速換裝；M7-tuning-core MA13）時選的風格，剛好 style_pick.count 個；
   * 結帳時寫進買到的那一疊的 data.style／data.styles（features/gear 的 has_outfit 讀）。同一樣東西選不同風格的是不同的列。只對買有意義
   */
  styles?: string[]
}
/** 付款方式：帳戶、現金晶片，或（只有月台市）人情。 */
export type CartPay = Pay | 'favor'
export interface Cart {
  buy?: CartLine[]
  sell?: CartLine[]
  /** 淨額照這一種錢結（月台市可以付人情 favor） */
  pay: CartPay
  /** 付人情時用掉哪幾種、各幾個（面額加起來要不少於這一車的價，不找零；M7-economy-gaps） */
  favors?: { small?: number; mid?: number }
}

const nameOfFaction = (k: Pick<Kernel, 'content'>, id: string): string => {
  const f = k.content.get<ContentEntry & { short?: string; name?: string }>('faction', id)
  return f?.short ?? f?.name ?? id
}
const itemName = (k: Pick<Kernel, 'content'>, id: string): string => itemOf(k, id)?.name ?? id

/** 一列的價錢怎麼算出來：每個一樣是「單價 × 個數」；收購遞減之後每個不一樣就把每一個列出來（太多只寫從多少降到多少）。 */
function priceLine(l: { qty: number; unit: number; total: number; prices: number[] }): string {
  if (l.prices.every((p) => p === l.prices[0])) return `${formatAmount(l.unit)} × ${l.qty} = ${formatAmount(l.total)}`
  const detail = l.prices.length <= 5 ? l.prices.map((p) => formatAmount(p)).join(' + ') : `${formatAmount(l.unit)} 起遞減到 ${formatAmount(l.prices[l.prices.length - 1]!)}`
  return `${detail} = ${formatAmount(l.total)}`
}

// ---- 做不成的原因（一條一句）----

/** 後台勢力敵對值太高、不做生意的那一句。 */
export function refuseReason(k: Pick<Kernel, 'content'>, shop: ShopEntry, at: number): string {
  return `這間店的後台勢力（${shop.backer ? nameOfFaction(k, shop.backer) : ''}）對你的敵對值已經到了 ${at} 以上，不做你的生意。`
}

/** 這間店現在做不做你的生意：後台勢力的敵對值到了門檻（預設 60）就不做；今天施壓大失敗被趕出來也不做（TRADE 第 5 節）。 */
export function shopBlock(k: Kernel, state: GameState, shop: string | ShopEntry): string | null {
  const entry = shopEntry(k, shop)
  if (!entry) return `沒有 ${String(shop)} 這間店。`
  if (!shopTypeOf(k, entry)) return `這間店的種類（${entry.type}）查不到。`
  // 區域狀態讓它關門（DOWNTIME 6.2 節：火拼、抗議、掃蕩）；狀態的「種類」是設施種類
  const type = facilityTypeOf(k, entry)
  const s = districtShopClosed(k, state, {
    id: entry.id, district: entry.district, ...(entry.block ? { block: entry.block } : {}), ...(type ? { type } : {}), ...(entry.backer ? { backer: entry.backer } : {}),
  })
  if (s) return `${s.name}：${entry.name}今天沒開門。`
  // 店自己的營業時段（shop.open；網內的夜間櫃台之類，0ct 後續）
  if (!shopOpenNow(k, state, entry)) return `${entry.name}現在沒有開。營業時間：${shopHoursText(entry)}。`
  // 進門的條件（shop.requires：好感、受邀、員工證、週六……；0ij）
  const barred = requiresBlock(k, state, entry)
  if (barred) return barred
  const rules = tradeRules(k)
  if (hostilityOf(k, state, entry) >= rules.hostility_refuse_at) return refuseReason(k, entry, rules.hostility_refuse_at)
  if (closedToday(state, entry.id)) return `你剛才在${entry.name}施壓失敗，被趕了出來，今天這間店不做你的生意。`
  // 黑市：進出要資格（M7-economy-gaps；TRADE 6.2）
  return blackBlock(k, state, entry)
}

/** 這間店收不收這種錢（TRADE 7、第 2 節的表）。 */
export function payBlock(k: Kernel, _state: GameState, shop: string | ShopEntry, pay: Pay): string | null {
  const entry = shopEntry(k, shop)
  const type = entry ? shopTypeOf(k, entry) : undefined
  if (!type) return '查不到這間店的種類。'
  if (type.platform === true && pay === 'cred') return '月台市不收帳戶，要用人情或現金晶片。'
  if (pay === 'cash' && type.cash === false) return '這間店不收現金晶片，要用帳戶。'
  if (pay === 'cred' && type.cash === 'only') return '這間店只收現金晶片。'
  return null
}

/** 這間店收不收人情（只有月台市集；TRADE 4.4）。 */
export function favorPayBlock(k: Kernel, shop: string | ShopEntry): string | null {
  const entry = shopEntry(k, shop)
  const type = entry ? shopTypeOf(k, entry) : undefined
  if (!type) return '查不到這間店的種類。'
  return type.platform === true ? null : '這間店不收人情，只有月台市集收。'
}

/** 登記類的東西：一定要用帳戶（那就是掃橋），而且無籍的人買不到（這間店不掃登記類就不管）。 */
function registeredBlock(state: GameState, type: ShopTypeEntry, it: TradeItem, pay?: Pay): string | null {
  if (it.legal !== 'register' || type.scan_registered === false) return null
  if (identityClass(state) === 'unregistered') return `你是無籍，這間店不賣登記類的${it.name}給你。`
  if (pay === 'cash') return `登記類的${it.name}一定要用帳戶買（買的時候要掃橋）。`
  return null
}

/**
 * 買 qty 個這樣東西做不做得成：null 是做得成，否則是一句話的原因（一次只講一條）。
 * pay 沒給就不查和付款有關的條件（畫面列貨架時先問一次，選了錢之後再問一次）。
 */
export function buyBlock(k: Kernel, state: GameState, shop: string | ShopEntry, item: string, qty = 1, pay?: Pay): string | null {
  const entry = shopEntry(k, shop)
  if (!entry) return `沒有 ${String(shop)} 這間店。`
  const type = shopTypeOf(k, entry)
  if (!type) return `這間店的種類（${entry.type}）查不到。`
  const shut = shopBlock(k, state, entry)
  if (shut) return shut
  const it = itemOf(k, item)
  if (!it) return `沒有 ${item} 這樣東西。`
  if (!priced(it)) return `${it.name}沒有定價，店不賣。`
  const row = stockOf(k, state, entry).find((r) => r.item === item)
  if (!row) return `今天的清單上沒有${it.name}。`
  if (!blackVisible(k, state, entry, it)) return hiddenReason(it.name)
  if (row.left <= 0) return `${it.name}今天賣完了，明天再來。`
  if (qty > row.left) return `${it.name}今天只剩 ${row.left} 個。`
  const reg = registeredBlock(state, type, it, pay)
  if (reg) return reg
  // 許可類的貨要出示執照、玻璃岸這類要先預約（0ij）
  const permit = permitBlock(k, state, type, it) ?? reserveBlock(k, state, entry)
  if (permit) return permit
  if (pay) return payBlock(k, state, entry, pay)
  return null
}

/**
 * 買今天的優惠做不做得成（購物車那一列寫 deal: true；M7-ai-wiring-c）：不查架上的清單與件數，改查今天有沒有這一筆、賣掉了沒有、是不是 1 個；
 * 其餘照一般的買（店開不開、看不看得到、登記類、付款方式）。null 是做得成，否則一句話的原因。
 */
export function dealBlock(k: Kernel, state: GameState, shop: string | ShopEntry, item: string, qty = 1, pay?: Pay): string | null {
  const entry = shopEntry(k, shop)
  if (!entry) return `沒有 ${String(shop)} 這間店。`
  const type = shopTypeOf(k, entry)
  if (!type) return `這間店的種類（${entry.type}）查不到。`
  const shut = shopBlock(k, state, entry)
  if (shut) return shut
  const it = itemOf(k, item)
  const name = it?.name ?? item
  const row = dealsToday(state, entry.id).find((r) => r.item === item)
  if (!it || !priced(it) || !row) return `今天這間店沒有「${name}」的優惠。`
  if (row.sold) return `今天的優惠「${name}」已經賣掉了。`
  if (qty !== 1) return `今天的優惠「${name}」只能買一個。`
  if (!blackVisible(k, state, entry, it)) return hiddenReason(it.name)
  const reg = registeredBlock(state, type, it, pay)
  if (reg) return reg
  const permit = permitBlock(k, state, type, it) ?? reserveBlock(k, state, entry)
  if (permit) return permit
  if (pay) return payBlock(k, state, entry, pay)
  return null
}

/**
 * 賣 qty 個這樣東西做不做得成（TRADE 3.3、第 2 節的「收」）。
 * 沒給 uid：賣沒有實例資料的那幾疊（扣掉身上穿著的）；給了 uid：賣背包裡 data.uid 是它的那一件（組裝的成品、零件），穿戴中的不能賣。
 */
export function sellBlock(k: Kernel, state: GameState, shop: string | ShopEntry, item: string, qty = 1, uid?: string): string | null {
  const entry = shopEntry(k, shop)
  if (!entry) return `沒有 ${String(shop)} 這間店。`
  const type = shopTypeOf(k, entry)
  if (!type) return `這間店的種類（${entry.type}）查不到。`
  const shut = shopBlock(k, state, entry)
  if (shut) return shut
  const it = goodsOf(k, state, item, 'sell', uid)
  if (!it) return `沒有 ${item} 這樣東西。`
  if (!priced(it)) return `${it.name}沒有定價，店不收。`
  if (it.no_sell === true) return it.trade_category === 'bio' ? `${it.name}是活的生體件，一般的店不收。` : `${it.name}不能賣。`
  if (type.platform === true) return '月台市不收東西作價（不以物易物）。'
  if (!matches(it, type.buys) && !(type.black === true && fenceable(it, uid !== undefined ? findByUid(state.inventory, item, uid)?.data : undefined))) return `這種店（${type.name}）不收${it.name}這一類的東西。`
  if (isCargo(it)) {
    if (cargoResale(k, state, entry, item)) return `${it.name}這一區就進得到，店家不收，要搬到別的區賣。`
    // 只因為是貨物才收的店（路邊攤、同人攤）吃不下超過自己等級的貨；本來就收那個類別的店不受限
    if (it.grade > type.grade_max && type.buys.includes('cargo') && !type.buys.some((c) => c === it.trade_category)) return `${it.name}太貴重，這種店（${type.name}）吃不下。`
  }
  // 別的功能說這一件動不得（例：穿著功能：鎖住的衣物、收起來的原本衣物；ADR 0022 F3 的核心掛點 item.block）
  const held = itemBlock(k, state, { actor: state.pc, item, ...(uid !== undefined ? { uid } : {}), use: 'sell' })
  if (held) return held
  // 指名是哪一件（帶實例資料的）：只看那一疊；核心的 item 變更用 data.uid 拿走它
  if (uid !== undefined) {
    const stack = findByUid(state.inventory, item, uid)
    if (!stack) return `背包裡沒有${it.name}（${uid}）這一件。`
    if (wornUid(state, uid)) return `${it.name}正穿戴在身上，先脫下來才能賣。`
    if (qty > stack.qty) return `那一件${it.name}只有 ${stack.qty} 個。`
    return null
  }
  const plain = plainCount(state, item)
  const worn = wornCount(state, item)
  const total = state.inventory.reduce((n, s) => (s.id === item ? n + s.qty : n), 0)
  const have = plain - worn
  if (total === 0) return `背包裡沒有${it.name}。`
  if (plain === 0) return `${it.name}是有記號的那一件（組裝的成品或零件），賣的時候要指名是哪一件。`
  if (have <= 0) return (it.category as string) === 'construct' ? `${it.name}現在裝在甲板上，先卸下來才能賣。` : `${it.name}正穿戴在身上，先脫下來才能賣。`
  if (qty > have) return `背包裡能賣的${it.name}只有 ${have} 個。`
  return null
}

// ---- 結帳 ----

export interface PricedLine {
  item: string
  /** 賣帶實例資料的那一件時的 uid */
  uid?: string
  name: string
  qty: number
  /** 第一個的價錢（收購遞減之後，後面的每一個可能更低：看 prices） */
  unit: number
  total: number
  /** 每一個的價錢（買的每個都一樣；賣的同一個貿易類別照順序遞減） */
  prices: number[]
  /** 第一個的拆解（買優惠的那一列是優惠前的一般買價的拆解，unit 才是優惠價） */
  quote: Quote
  /** 買今天的優惠的那一列 */
  deal?: true
  /** 買要選風格的東西時選的風格（CartLine.styles） */
  styles?: string[]
  /** 買帶授權鎖的成品時，買到的那一件要掛的鎖（掛點 trade.license 回答的；0ie）：結帳時寫進買到的那一件的 data.lock */
  lock?: Record<string, unknown>
}

export interface CheckoutPlan {
  /** 付人情時：用掉的各幾個與面額合計（月台市；M7-economy-gaps） */
  favor?: { small: number; mid: number; value: number }
  /** 不成立的每一條原因（空的就是結得了）；結帳丟的錯是第一條 */
  problems: string[]
  buy: PricedLine[]
  sell: PricedLine[]
  buyTotal: number
  sellTotal: number
  /** 買 − 賣：正的是要付、負的是收進來 */
  net: number
}

function merge(lines: CartLine[] | undefined, problems: string[], sell = false): CartLine[] {
  const by = new Map<string, CartLine>()
  for (const l of lines ?? []) {
    if (!isRecord(l) || typeof l.item !== 'string' || !l.item) { problems.push('購物車裡有一列沒有寫是哪樣東西。'); continue }
    if (!Number.isSafeInteger(l.qty) || l.qty < 1) { problems.push(`${l.item} 的數量要是 1 以上的整數。`); continue }
    if (l.uid !== undefined && (typeof l.uid !== 'string' || !l.uid || !sell)) { problems.push(`${l.item} 的 uid 只有賣帶記號的那一件時才寫，要是非空的字串。`); continue }
    if (l.deal !== undefined && (typeof l.deal !== 'boolean' || sell)) { problems.push(`${l.item} 的 deal 只有買的時候才寫，要是 true 或 false。`); continue }
    if (l.styles !== undefined && (sell || !Array.isArray(l.styles) || !l.styles.every((x) => typeof x === 'string'))) { problems.push(`${l.item} 的 styles 只有買要選風格的東西時才寫，要是風格的陣列。`); continue }
    const deal = l.deal === true
    // 一般的買與買優惠是不同的兩列（同一樣貨可以一列一般、一列優惠）；選了不同風格的也是不同的列
    const key = `${l.item}\u0000${l.uid ?? ''}\u0000${deal ? 'deal' : ''}\u0000${l.styles?.join('\u0001') ?? ''}`
    const old = by.get(key)
    if (old) old.qty += l.qty
    else by.set(key, { item: l.item, qty: l.qty, ...(l.uid !== undefined ? { uid: l.uid } : {}), ...(deal ? { deal: true } : {}), ...(l.styles !== undefined ? { styles: [...l.styles] } : {}) })
  }
  return [...by.values()]
}

/**
 * 賣 qty 個：每一個的價錢（收購遞減：已經先賣掉 before 件同類別，每個再多一件）。第一個的拆解一起回傳。
 * 降到 decay_max 之後價錢不再變，後面的直接沿用，不一個一個重算（qty 很大時省時間）。
 */
export function sellPrices(k: Kernel, state: GameState, shop: ShopEntry, item: string, qty: number, before = 0, uid?: string): { first: Quote; prices: number[] } {
  const rules = tradeRules(k)
  let floor = 0
  while (floor < 10_000 && decayMult(rules, floor) > decayMult(rules, floor + 1)) floor++
  const base = intakeCount(k, state, shop.id, tradeCategoryOf(k, goodsOf(k, state, item, 'sell', uid)!))
  const first = quote(k, state, shop, item, 'sell', { taken: before, ...(uid !== undefined ? { uid } : {}) })
  const prices = [first.price]
  for (let i = 1; i < qty; i++) {
    if (base + before + i - 1 >= floor) prices.push(prices[i - 1]!)
    else prices.push(quote(k, state, shop, item, 'sell', { taken: before + i, ...(uid !== undefined ? { uid } : {}) }).price)
  }
  return { first, prices }
}

/** 人情：數量與面額的檢查（衍生數值 favor_small、favor_mid 是主角名下欠你的各有幾個）；通過就把 plan.favor 填好。 */
function favorPlan(k: Kernel, state: GameState, cart: Cart, plan: CheckoutPlan): void {
  const raw = cart.favors
  const count = (v: unknown): number | null => (v === undefined ? 0 : typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 ? v : null)
  const small = isRecord(raw) ? count(raw.small) : null
  const mid = isRecord(raw) ? count(raw.mid) : null
  if (small === null || mid === null) {
    plan.problems.push('付人情要寫 favors：{ small, mid } 各用幾個（0 以上的整數）。')
    return
  }
  const have = (stat: string): number => (state.pc && state.actors[state.pc] && k.stats.hasStat(stat) ? Math.max(0, Math.floor(k.stats.stat(state, state.pc, stat))) : 0)
  if (small > have('favor_small')) plan.problems.push(`欠你的小人情只有 ${have('favor_small')} 個，不夠用 ${small} 個。`)
  else if (mid > have('favor_mid')) plan.problems.push(`欠你的中人情只有 ${have('favor_mid')} 個，不夠用 ${mid} 個。`)
  else {
    const rules = tradeRules(k).platform
    const value = small * rules.favor_small + mid * rules.favor_mid
    if (value < plan.buyTotal) plan.problems.push(`人情的面額不夠：這一車值 ${formatAmount(plan.buyTotal)}，你給的人情只值 ${formatAmount(value)}（小 ${formatAmount(rules.favor_small)}、中 ${formatAmount(rules.favor_mid)}，不找零）。`)
    else plan.favor = { small, mid, value }
  }
}

/** 這一車結不結得了：算出每一列的價錢、淨額與所有不成立的原因。不改任何東西。 */
export function planCheckout(k: Kernel, state: GameState, shop: string | ShopEntry, cart: Cart): CheckoutPlan {
  const entry = shopEntry(k, shop)
  const plan: CheckoutPlan = { problems: [], buy: [], sell: [], buyTotal: 0, sellTotal: 0, net: 0 }
  if (!entry) return { ...plan, problems: [`沒有 ${String(shop)} 這間店。`] }
  const shut = shopBlock(k, state, entry)
  if (shut) return { ...plan, problems: [shut] }
  const favorPay = cart.pay === 'favor'
  if (!(PAYS as readonly unknown[]).includes(cart.pay) && !favorPay) plan.problems.push('要選一種錢來付：帳戶或現金晶片。')
  const buy = merge(cart.buy, plan.problems)
  const sell = merge(cart.sell, plan.problems, true)
  if (buy.length + sell.length === 0 && plan.problems.length === 0) plan.problems.push('購物車是空的。')
  for (const b of buy) if (sell.some((s) => s.item === b.item)) plan.problems.push(`${itemName(k, b.item)}不能在同一車裡又買又賣。`)
  const pay = (PAYS as readonly unknown[]).includes(cart.pay) ? (cart.pay as Pay) : undefined
  if (pay) {
    const why = payBlock(k, state, entry, pay)
    if (why && !(buy.length === 0 && sell.length === 0)) plan.problems.push(why)
  }
  if (favorPay) {
    const why = favorPayBlock(k, entry)
    if (why) plan.problems.push(why)
    else if (sell.length > 0) plan.problems.push('付人情的這一車不能賣東西（月台市不收東西作價）。')
  }
  // 能算價錢的付款：帳戶、現金晶片，或人情（月台市的價錢不乘現金晶片的倍率）
  const priceable = pay !== undefined || (favorPay && sell.length === 0)

  for (const l of buy) {
    const why = l.deal === true ? dealBlock(k, state, entry, l.item, l.qty, pay) : buyBlock(k, state, entry, l.item, l.qty, pay)
    // 付款不收的那一句已經在上面講過一次
    if (why && !plan.problems.includes(why)) plan.problems.push(why)
    if (why) continue
    // 要選風格的東西（物品的 style_pick）：沒選、選錯的擋下；不用選的寫了 styles 也擋下（M7-tuning-core MA13）。
    // 沒寫 from 的要在風格表裡（M7-small-7；介面的清單是 styleChoices）
    const pick = itemOf(k, l.item)?.style_pick
    if (pick || l.styles !== undefined) {
      const bad = chosenStyleProblems(pick, l.styles, itemName(k, l.item), styleIds(k.content))
      if (bad.length) { plan.problems.push(...bad); continue }
    }
    if (!priceable) continue
    const styled = l.styles !== undefined ? { styles: [...l.styles] } : {}
    // 授權鎖（0ie）：帶授權鎖的成品照售價買下，買到的那一件掛上鎖（由掛點 trade.license 回答）
    const lock = isProductId(k, l.item) ? licenseLock(k, state, l.item) : undefined
    const licensed = lock ? { lock } : {}
    if (l.deal === true) {
      // 買優惠：價錢用 dealPrice（一般買價已經含殺價等，不再乘），只能 1 個
      const price = dealPrice(k, state, entry, l.item, pay ?? 'favor')
      if (price === null) { plan.problems.push(`今天這間店沒有「${itemName(k, l.item)}」的優惠。`); continue }
      plan.buy.push({ item: l.item, name: itemName(k, l.item), qty: l.qty, unit: price, total: price * l.qty, prices: Array<number>(l.qty).fill(price), quote: quote(k, state, entry, l.item, 'buy', pay ? { pay } : { pay: 'favor' }), deal: true, ...styled, ...licensed })
      continue
    }
    const q = quote(k, state, entry, l.item, 'buy', pay ? { pay } : { pay: 'favor' })
    plan.buy.push({ item: l.item, name: itemName(k, l.item), qty: l.qty, unit: q.price, total: q.price * l.qty, prices: Array<number>(l.qty).fill(q.price), quote: q, ...styled, ...licensed })
  }
  // 賣：同一個貿易類別照購物車的順序一件一件遞減（TRADE 3.2），先前累計收的件數（含每天回復）也算進去
  const taken: Record<string, number> = {}
  for (const l of sell) {
    const why = sellBlock(k, state, entry, l.item, l.qty, l.uid)
    if (why) { plan.problems.push(why); continue }
    const cat = tradeCategoryOf(k, goodsOf(k, state, l.item, 'sell', l.uid)!)
    const fenced = isFenced(k, state, entry, l.item, l.uid)
    const { first, prices } = sellPrices(k, state, entry, l.item, l.qty, taken[cat] ?? 0, l.uid)
    if (!fenced) taken[cat] = (taken[cat] ?? 0) + l.qty
    plan.sell.push({ item: l.item, ...(l.uid !== undefined ? { uid: l.uid } : {}), name: itemName(k, l.item), qty: l.qty, unit: first.price, total: prices.reduce((n, x) => n + x, 0), prices, quote: first })
  }
  plan.buyTotal = plan.buy.reduce((n, l) => n + l.total, 0)
  plan.sellTotal = plan.sell.reduce((n, l) => n + l.total, 0)
  plan.net = plan.buyTotal - plan.sellTotal
  if (plan.problems.length === 0 && pay && plan.net > 0 && state.money[pay] < plan.net) {
    plan.problems.push(`${PAY_NAME[pay]}不夠：這一車要付 ${formatAmount(plan.net)}，你的${PAY_NAME[pay]}只有 ${formatAmount(state.money[pay])}。`)
  }
  if (plan.problems.length === 0 && favorPay) favorPlan(k, state, cart, plan)
  return plan
}

/**
 * 結帳（TRADE 第 1 節）：買與賣一次結，淨額（買 − 賣）照選的那一種錢，另一種錢不動；買到的進背包、賣掉的從背包拿走、今天賣掉的數量記進 state.ext.trade。
 * 用帳戶買違禁品，後台勢力的敵對值當場加（TRADE 7；有人定義敵對值這張量表才加）。任何一條不成立整車不結：丟 ActionBlocked，原因是第一條。
 * 報告 trade.checkout（kind deal）：帳戶與現金的變更分開記。
 */
export function checkout(k: Kernel, state: GameState, shop: string | ShopEntry, cart: Cart): ReportDraft {
  const plan = planCheckout(k, state, shop, cart)
  if (plan.problems.length > 0) throw new ActionBlocked(plan.problems[0]!)
  const entry = shopEntry(k, shop)!
  const rules = tradeRules(k)
  const pay = cart.pay
  const changes: Change[] = []
  for (const l of plan.sell) changes.push({ op: 'item', id: l.item, qty: -l.qty, ...(l.uid !== undefined ? { data: { uid: l.uid } } : {}) })
  // 買到的：一般的東西疊在一起；組好的成品（貨架上的設計圖加原廠組合）一件一疊，各帶完整的 ProductData 與自己的 uid（核心的流水號 pr<N>）；
  // 選了風格的（style_pick）那一列是一疊，實例資料寫 data.style／data.styles（M7-tuning-core MA13）
  let minted = 0
  // 訂做的店（shop.order_days；0ij）：買了不當場進背包，記一筆訂單，到了交貨時間由 time.passed 送進背包（extras.ts 的 deliverDraft）
  const ordered: OrderRow[] = []
  for (const l of plan.buy) {
    const bp = isProductId(k, l.item) ? k.content.get<BlueprintEntry>('blueprint', l.item) : undefined
    if (!bp && entry.order_days !== undefined) {
      ordered.push({ shop: entry.id, item: l.item, qty: l.qty, at: toMinutes(state.time), due: dueOf(state, entry.order_days) })
      continue
    }
    if (!bp) {
      changes.push({ op: 'item', id: l.item, qty: l.qty, ...(l.styles?.length ? { data: styleData(l.styles) } : {}) })
      // 附送的東西（comes_with；買鎖附鑰匙，0kn-D2）：每買一件送一份，不另收錢
      for (const w of comesWithOf(k, l.item)) changes.push({ op: 'item', id: w, qty: l.qty })
      continue
    }
    for (let i = 0; i < l.qty; i++) {
      const data: ProductData = { uid: `pr${state.seq.uid + 1 + minted++}`, parts: clone(bp.stock ?? {}), quality: 'standard', state: 'new', ...(l.lock ? { lock: clone(l.lock) } : {}) }
      changes.push({ op: 'item', id: l.item, qty: 1, data: data as unknown as Record<string, unknown> })
    }
  }
  if (minted > 0) changes.push({ op: 'uid', advance: minted })
  if (pay === 'favor') {
    for (let i = 0; i < (plan.favor?.small ?? 0); i++) changes.push({ op: 'favor.spend', dir: 'owed_to_pc', size: 'small' })
    for (let i = 0; i < (plan.favor?.mid ?? 0); i++) changes.push({ op: 'favor.spend', dir: 'owed_to_pc', size: 'mid' })
  } else if (plan.net !== 0) changes.push({ op: pay, delta: -plan.net })

  // 狀態：今天賣掉的數量、收購遞減的累計件數；過期的紀錄順手清掉（寫回的方式見 tradeChange，殺價與被趕出去的紀錄原樣帶著）
  const day = state.time.day
  const trade = tradeOf(state)
  // 一般的買才記進今天架上賣掉的件數；買優惠不動架上的貨，只把那一筆優惠記成賣掉了（M7-ai-wiring-c）
  const shelfBought = plan.buy.filter((l) => l.deal !== true)
  if (shelfBought.length > 0) {
    const sold = { ...soldToday(state, entry.id) }
    for (const l of shelfBought) sold[l.item] = (sold[l.item] ?? 0) + l.qty
    trade.shops[entry.id] = { day, sold }
  }
  const dealBought = plan.buy.filter((l) => l.deal === true)
  if (dealBought.length > 0) {
    const today = trade.deals[entry.id]
    if (today && today.day === day) today.rows = today.rows.map((r) => (dealBought.some((l) => l.item === r.item) ? { ...r, sold: true } : r))
  }
  const byCategory: Record<string, number> = {}
  for (const l of plan.sell) {
    if (isFenced(k, state, entry, l.item, l.uid)) continue
    const cat = tradeCategoryOf(k, goodsOf(k, state, l.item, 'sell', l.uid)!)
    byCategory[cat] = (byCategory[cat] ?? 0) + l.qty
  }
  for (const [cat, n] of Object.entries(byCategory)) (trade.intake[entry.id] ??= {})[cat] = { n: intakeCount(k, state, entry.id, cat) + n, day }
  // 0ij：訂做的單、原廠保固、老攤的貨帶著的東西（每件擲 1d6）
  trade.orders.push(...ordered)
  if (entry.warranty === true) {
    if (k.content.hasKind('construct')) for (const l of plan.buy) if (k.content.has('construct', l.item)) trade.warranty[l.item] = (trade.warranty[l.item] ?? 0) + l.qty
  }
  const bugs = bugRolls(state, entry, plan.buy.map((l) => ({ item: l.item, qty: l.qty })))
  trade.bugs.push(...bugs.bugs)
  if (bugs.rolled > 0) changes.push({ op: 'rng', advance: bugs.rolled })
  changes.push(tradeChange(state, trade, rules.decay_recover))

  const timeline: ReportDraft['timeline'] = []
  const text: string[] = []
  const lines: string[] = []
  if (plan.buy.length > 0) {
    text.push(`${entry.order_days !== undefined ? '訂做了' : '買了'}${plan.buy.map((l) => `${l.name} ×${l.qty}${l.deal === true ? '（今天的優惠）' : ''}`).join('、')}${entry.order_days !== undefined ? `，${entry.order_days} 天後交貨` : ''}`)
    for (const l of plan.buy) {
      lines.push(`${entry.order_days !== undefined ? '訂做' : '買'} ${l.name}${l.deal === true ? '（今天的優惠）' : ''} ×${l.qty}：${formatAmount(l.unit)} × ${l.qty} = ${formatAmount(l.total)}`)
      if (entry.order_days === undefined && !isProductId(k, l.item)) for (const w of comesWithOf(k, l.item)) lines.push(`附送 ${itemName(k, w)} ×${l.qty}`)
    }
  }
  if (plan.sell.length > 0) {
    text.push(`賣了${plan.sell.map((l) => `${l.name} ×${l.qty}`).join('、')}`)
    for (const l of plan.sell) lines.push(`賣 ${l.name} ×${l.qty}：${priceLine(l)}`)
  }
  const favorText = plan.favor ? `${[plan.favor.small > 0 ? `${plan.favor.small} 個小人情` : '', plan.favor.mid > 0 ? `${plan.favor.mid} 個中人情` : ''].filter(Boolean).join('、')}（面額 ${formatAmount(plan.favor.value)}，不找零）` : ''
  const money = pay === 'favor' ? `用掉${favorText}` : plan.net > 0 ? `付了 ${formatAmount(plan.net)}（${PAY_NAME[pay]}）` : plan.net < 0 ? `收進 ${formatAmount(-plan.net)}（${PAY_NAME[pay]}）` : '帳面剛好打平'
  lines.push(`淨額：${money}`)

  // 用帳戶買違禁品：後台勢力當場加敵對值（每一種加 dirty_hostility 點）
  const dirty = pay === 'cred' ? plan.buy.filter((l) => itemOf(k, l.item)?.legal === 'banned') : []
  if (dirty.length > 0 && entry.backer && rules.dirty_hostility > 0 && k.meters.has('hostility')) {
    const delta = rules.dirty_hostility * dirty.length
    changes.push({ op: 'meter', kind: 'hostility', key: entry.backer, delta })
    lines.push(`用帳戶買了違禁品，${nameOfFaction(k, entry.backer)}對你的敵對值 +${delta}`)
  }

  const summary = `在${entry.name}${text.join('，')}；${money}。`
  timeline.push({
    layer: 'meat' as const, ...(state.pc ? { actor: state.pc } : {}), text: summary, tag: 'trade.checkout',
    data: {
      shop: entry.id, pay, net: plan.net, ...(plan.favor ? { favors: { small: plan.favor.small, mid: plan.favor.mid } } : {}),
      buy: plan.buy.map((l) => ({ item: l.item, qty: l.qty, unit: l.unit, ...(l.deal === true ? { deal: true } : {}), ...(l.styles ? { styles: [...l.styles] } : {}) })), sell: plan.sell.map((l) => ({ item: l.item, qty: l.qty, unit: l.unit, ...(l.uid !== undefined ? { uid: l.uid } : {}) })),
    },
  })
  return {
    kind: 'deal', action: 'trade.checkout', location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline, changes, outcome: { result: 'deal', summary }, narration: { results: lines },
  }
}
