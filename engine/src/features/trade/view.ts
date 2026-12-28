// L6 功能 trade 給畫面看的商店（UI 3.8 節：抬頭、貨架、背包裡這間店收的東西）。唯讀；改狀態走 checkout.ts。

import type { ContentEntry, DistrictStateRow, GameState, Kernel, StylePick } from '../../core'
import { MINUTES_PER_DAY, clone, dcFor, districtStateView, meterOf, toMinutes } from '../../core'
import type { Pay, Quote, ShopEntry } from './model'
import type { BargainView } from './bargain'
import type { ReserveState } from './extras'
import { pendingOrders, requiresBlock, reserveAskBlock, reserveBlock, reserveState } from './extras'
import { bargainView, temperOf } from './bargain'
import { blackAccess, blackVisible } from './black'
import type { BlackAccess } from './black'
import { buyBlock, dealBlock, favorPayBlock, payBlock, sellBlock, sellPrices, shopBlock } from './checkout'
import { longBlock } from './bargain'
import { licenseFee } from './license'
import {
  PAYS, categoryName, dealPrice, dealsToday, decayMult, discountOf, goodsOf, hostilityMarkup, hostilityOf, intakeCount, isCargo, isFenced, isProductId, itemOf, marketMult, marketOf, matches, plainCount, priced, quote, shopEntry, shopTypeOf, shopsAt, stockOf, windowDaysLeft, windowLimited,
  tradeCategoryOf, tradeOf, tradeRules, wornCount,
} from './model'

/** 貨架那一列的 fee_weekly 欄（帶授權鎖的成品才有；0i7，0ie 後續）。 */
const feeField = (k: Kernel, state: GameState, item: string): { fee_weekly?: number } => {
  const fee = licenseFee(k, state, item)
  return fee !== undefined ? { fee_weekly: fee } : {}
}

/** 主角名下欠你的小、中人情各有幾個（衍生數值 favor_small、favor_mid；沒有人註冊是 0）。 */
function favorHave(k: Kernel, state: GameState): { have_small: number; have_mid: number } {
  const have = (stat: string): number => (state.pc && state.actors[state.pc] && k.stats.hasStat(stat) ? Math.max(0, Math.floor(k.stats.stat(state, state.pc, stat))) : 0)
  return { have_small: have('favor_small'), have_mid: have('favor_mid') }
}

export interface ShelfRow {
  item: string
  name: string
  grade: number
  category: string
  /** 貿易類別（id 與名字；TRADE 4.1）與是不是貨物 */
  tradeCategory: string
  tradeCategoryName: string
  cargo: boolean
  legal: string
  tags: string[]
  /** 一個的價錢；拆解的每一步在 quote.steps */
  price: number
  quote: Quote
  /** 今天上架幾個、還剩幾個 */
  total: number
  left: number
  /** 和付款無關、選不了的原因（賣完了、整間店不做生意、無籍買不到登記類）；能買是 null */
  block: string | null
  /** 選了這一種錢做不做得成：每一種錢一句原因，行得通是 null */
  pay: Record<Pay, string | null>
  /** 月台市：付現金晶片的價（價錢已乘 cash_mult；price 是付人情時的面額價）；別的店沒有這一格 */
  price_cash?: number
  /** 買的時候要選風格（物品的 style_pick：選幾個、從哪幾個選；M7-tuning-core MA13）：購物車的列要帶 styles */
  style_pick?: StylePick
  /** 帶授權鎖的成品：每週要付的授權費（買下後每週帳單收；只顯示）。沒有授權鎖沒有這一格 */
  fee_weekly?: number
  /** 換櫥窗的限定款（這一期輪到的那一件；0ij）；不是限定款沒有這一格 */
  limited?: true
}

/** 店內機制（0ij）：訂做、預約、保固、換櫥窗。沒有的欄位是 null／false；notes 是畫面直接列的說明（一條一句）。 */
export interface ShopPerks {
  /** 訂做：幾天交貨；這間店還沒交貨的單（還有幾天） */
  order: { days: number; pending: Array<{ item: string; name: string; qty: number; days_left: number }> } | null
  /** 預約：DC（含難度）、這一週的狀態、現在能不能去約（原因；能約是 null）、買被擋的原因（約上了是 null） */
  reserve: { dc: number; state: ReserveState; ask_block: string | null; buy_block: string | null } | null
  /** 原廠保固：買到的構裝有一次免費修 */
  warranty: boolean
  /** 換櫥窗：幾天換一次、還有幾天換、這一期的限定款 */
  showcase: { days: number; days_left: number; limited: { item: string; name: string } | null } | null
  notes: string[]
}

export interface SellRow {
  item: string
  /** 帶實例資料的那一件（組裝的成品、零件；背包裡 data.uid）才有：每一件一列，賣的時候購物車的列要帶同一個 uid */
  uid?: string
  name: string
  /** 貿易類別（id 與名字）與是不是貨物 */
  tradeCategory: string
  tradeCategoryName: string
  cargo: boolean
  /** 能賣幾個（沒有實例資料的那幾疊，扣掉身上穿著的；帶 uid 的是那一疊的個數） */
  qty: number
  /** 賣第一個的價錢（收購遞減之後，同一個類別每多賣一個再低一點：prices 是照順序賣 qty 個每一個的價錢） */
  price: number
  prices: number[]
  /** 這間店這個貿易類別已經累計收了幾件（含每天回復）與再收一件的遞減倍率 */
  taken: number
  decay: number
  quote: Quote
  /** 這一個賣不賣得了；能賣是 null */
  block: string | null
}

/** 今天的一筆優惠（M7-ai-wiring-c；只往上加，不在 shelf 裡）。 */
export interface DealView {
  item: string
  name: string
  /** 折扣（%，0～20）、標題與店主口吻的一句話 */
  off: number
  title: string
  line: string
  /** 優惠價（一般買價 ×（100 − off）÷ 100 四捨五入，至少 1；買的時候購物車的列寫 deal: true） */
  price: number
  /** 原價：同一種付法、沒有這個優惠時的一般買價（畫面滑過價錢時給看） */
  normal: number
  /** 還剩幾個：沒賣是 1，賣掉了是 0 */
  left: number
  /** 買不了的原因（一句話）；能買是 null */
  block: string | null
  /** 買的時候要選風格（同 ShelfRow.style_pick） */
  style_pick?: StylePick
}

export interface ShopView {
  shop: { id: string; name: string; type: string; typeName: string; district: string; districtName: string }
  /** 店主與親密度；沒有指定店主是 null */
  keeper: { id: string; name: string; affinity: number } | null
  /** 後台勢力與好感、敵對值；獨立的店是 null */
  backer: { id: string; name: string; favor: number; hostility: number } | null
  /** 收哪幾種錢：no 不收現金、only 只收現金；accepts 每一種錢收不收（不收是原因） */
  cash: 'yes' | 'only' | 'no'
  pay: Record<Pay, string | null>
  scan_registered: boolean
  temper: number | null
  /** 這一區的行情（只列有寫的貿易類別；倍率已經夾在 0.5～2.5）：id、名字、倍率 */
  market: Array<{ category: string; name: string; mult: number }>
  /** 這間店所在那一區現在的區域狀態（名字、一句話、剩多久）；畫面列在行情旁邊（DOWNTIME 6.3 節） */
  districtStates: DistrictStateRow[]
  /** 黑市：進得去嗎、街頭信譽的階、怎麼進的；不是黑市是 null（M7-economy-gaps） */
  black: BlackAccess | null
  /** 月台市：付人情的規矩（面額、現在欠你的各有幾個、不收的原因）；不是月台市是 null */
  platform: { cash_mult: number; favor_small: number; favor_mid: number; have_small: number; have_mid: number; block: string | null } | null
  /** 長期折扣：已談成的幾成、現在談不談得起（原因） */
  long: { pct: number; block: string | null }
  /** 殺價：DC、今天殺到的倍率、每一種列得出來的殺法與原因 */
  bargain: BargainView
  /** 整間店不做你的生意的原因；做的話是 null */
  closed: string | null
  /** 現在的折扣（合計與兩個來源）與敵對值加價 */
  discount: { favor: number; keeper: number; total: number }
  markup: number
  shelf: ShelfRow[]
  /** 店內機制：訂做、預約、保固、換櫥窗（0ij） */
  perks: ShopPerks
  /** 今天的優惠（AI 填的；沒有是空陣列；M7-ai-wiring-c） */
  deals: DealView[]
  sell: SellRow[]
}

const nameOf = (k: Pick<Kernel, 'content'>, kind: string, id: string): string => {
  const e = k.content.get<ContentEntry & { name?: string; short?: string }>(kind, id)
  return (kind === 'faction' ? e?.short : undefined) ?? e?.name ?? id
}

/** 店內機制（訂做、預約、保固、換櫥窗）：沒有這些欄位的店 order／reserve／showcase 是 null、warranty 是 false、notes 是空的。 */
function perksOf(k: Kernel, state: GameState, entry: ShopEntry): ShopPerks {
  const notes: string[] = []
  const days = entry.order_days
  const order: ShopPerks['order'] = days === undefined ? null : {
    days,
    pending: pendingOrders(state, entry.id).map((o) => ({ item: o.item, name: itemOf(k, o.item)?.name ?? o.item, qty: o.qty, days_left: Math.max(0, Math.ceil((o.due - toMinutes(state.time)) / MINUTES_PER_DAY)) })),
  }
  if (order) notes.push(`這裡的貨是訂做的：買了要等 ${order.days} 天，到了會自己送進背包。`)
  const reserve: ShopPerks['reserve'] = entry.reserve_dc === undefined ? null : {
    dc: dcFor(entry.reserve_dc, state.rules), state: reserveState(k, state, entry), ask_block: reserveAskBlock(k, state, entry), buy_block: reserveBlock(k, state, entry),
  }
  if (reserve) notes.push(`要先預約才能買（交涉 DC ${reserve.dc}，一週約一次；約失敗要等下週）。`)
  if (entry.warranty === true) notes.push('原廠保固：售價已含一次原廠維修（只是說明，不另外記帳）。')
  if (entry.bug_die !== undefined) notes.push(`老攤的貨來路不明：每件有 1/${entry.bug_die} 機率藏著後門或追蹤器（只是說明，不另外發作）。`)
  const left = windowDaysLeft(state, entry)
  const lim = windowLimited(state, entry)
  const showcase: ShopPerks['showcase'] = left === null ? null : { days: entry.showcase!.days, days_left: left, limited: lim ? { item: lim, name: itemOf(k, lim)?.name ?? lim } : null }
  if (showcase) notes.push(`櫥窗每 ${showcase.days} 天換一次（還有 ${showcase.days_left} 天），限定款${showcase.limited ? `這一期是「${showcase.limited.name}」` : '這一期沒有'}。`)
  const req = entry.requires !== undefined ? requiresBlock(k, state, entry) : null
  if (req) notes.push(req)
  return { order, reserve, warranty: entry.warranty === true, showcase, notes }
}

/**
 * 開一間店的畫面：抬頭、貨架（今天的清單，每一列的價錢、拆解與選不了的原因）、背包裡這間店收的東西與收購價。
 * 不需要人站在店門口（人站在設施上時由 k.grid.usesOf 列「進店」；沒有世界也能直接開）。
 * 唯讀；整段包在 k.passives.reuseAll 裡：每一列的收購價都問隊上每個人的收入加成，同一個人的被動效果只算一次。
 */
export function shopView(k: Kernel, state: GameState, shop: string | ShopEntry): ShopView {
  return k.passives.reuseAll(state, () => buildShopView(k, state, shop))
}

function buildShopView(k: Kernel, state: GameState, shop: string | ShopEntry): ShopView {
  const entry = shopEntry(k, shop)
  if (!entry) throw new Error(`沒有 ${String(shop)} 這間店`)
  const type = shopTypeOf(k, entry)
  if (!type) throw new Error(`${entry.id}：查不到店的種類 ${entry.type}`)
  const rules = tradeRules(k)
  const closed = shopBlock(k, state, entry)
  const discount = discountOf(k, state, entry)
  const hostility = hostilityOf(k, state, entry)

  const limitedNow = windowLimited(state, entry)
  const shelf: ShelfRow[] = []
  for (const row of stockOf(k, state, entry)) {
    const it = itemOf(k, row.item)
    if (!priced(it)) continue
    if (!blackVisible(k, state, entry, it)) continue
    const q = quote(k, state, entry, row.item, 'buy', type.platform === true ? { pay: 'favor' } : {})
    const block = buyBlock(k, state, entry, row.item, 1)
    const pay = Object.fromEntries(PAYS.map((p) => [p, block ?? buyBlock(k, state, entry, row.item, 1, p)])) as Record<Pay, string | null>
    shelf.push({
      item: row.item, name: it.name, grade: it.grade, category: it.category, legal: it.legal, tags: it.tags ?? [],
      price: q.price, quote: q, total: row.total, left: row.left, block, pay,
      tradeCategory: tradeCategoryOf(k, it), tradeCategoryName: categoryName(k, tradeCategoryOf(k, it)), cargo: isCargo(it),
      ...(type.platform === true ? { price_cash: quote(k, state, entry, row.item, 'buy', { pay: 'cash' }).price } : {}),
      ...(it.style_pick ? { style_pick: clone(it.style_pick) } : {}),
      ...(isProductId(k, row.item) ? feeField(k, state, row.item) : {}),
      ...(row.item === limitedNow ? { limited: true as const } : {}),
    })
  }

  const deals: DealView[] = []
  for (const row of dealsToday(state, entry.id)) {
    const it = itemOf(k, row.item)
    const price = dealPrice(k, state, entry, row.item)
    if (!priced(it) || price === null) continue
    deals.push({ item: row.item, name: it.name, off: row.off, title: row.title, line: row.line, price, normal: quote(k, state, entry, row.item, 'buy').price, left: row.sold ? 0 : 1, block: dealBlock(k, state, entry, row.item, 1), ...(it.style_pick ? { style_pick: clone(it.style_pick) } : {}) })
  }

  const sell: SellRow[] = []
  const sellRow = (item: string, qty: number, uid?: string): SellRow | null => {
    const it = goodsOf(k, state, item, 'sell', uid)
    if (!priced(it) || !(matches(it, type.buys) || isFenced(k, state, entry, item, uid))) return null // 黑市收贓的不在 buys 裡（和 sellBlock 同一個判斷）
    const q = quote(k, state, entry, item, 'sell', uid !== undefined ? { uid } : {})
    const category = tradeCategoryOf(k, it)
    const taken = intakeCount(k, state, entry.id, category)
    const { prices } = sellPrices(k, state, entry, item, Math.max(1, qty), 0, uid)
    return {
      item, ...(uid !== undefined ? { uid } : {}), name: it.name, tradeCategory: category, tradeCategoryName: categoryName(k, category), cargo: isCargo(it), qty, price: q.price, prices: qty > 0 ? prices : [],
      taken, decay: isFenced(k, state, entry, item, uid) ? 1 : decayMult(rules, taken), quote: q, block: sellBlock(k, state, entry, item, 1, uid),
    }
  }
  const seen = new Set<string>()
  for (const s of state.inventory) {
    // 帶 uid 的實例各一列；其餘的同一種物品合成一列（沒有實例資料的那幾疊，扣掉身上穿著的）
    const uid = typeof s.data?.uid === 'string' ? s.data.uid : undefined
    if (uid === undefined && seen.has(s.id)) continue
    if (uid === undefined) seen.add(s.id)
    const row = sellRow(s.id, uid !== undefined ? s.qty : Math.max(0, plainCount(state, s.id) - wornCount(state, s.id)), uid)
    if (row) sell.push(row)
  }

  return {
    shop: { id: entry.id, name: entry.name, type: type.id, typeName: type.name, district: entry.district, districtName: nameOf(k, 'district', entry.district) },
    keeper: entry.owner ? { id: entry.owner, name: nameOf(k, 'npc', entry.owner), affinity: meterOf(k, state, 'affinity', entry.owner) } : null,
    backer: entry.backer ? { id: entry.backer, name: nameOf(k, 'faction', entry.backer), favor: meterOf(k, state, 'favor', entry.backer), hostility } : null,
    cash: type.cash === 'only' ? 'only' : type.cash ? 'yes' : 'no',
    pay: { cred: payBlock(k, state, entry, 'cred'), cash: payBlock(k, state, entry, 'cash') },
    scan_registered: type.scan_registered !== false,
    temper: temperOf(k, entry),
    market: Object.keys(marketOf(k, entry.district)).filter((c) => c in rules.categories).sort().map((c) => ({ category: c, name: categoryName(k, c), mult: marketMult(k, entry.district, c) })),
    districtStates: districtStateView(k, state, entry.district).rows,
    black: blackAccess(k, state, entry),
    platform: type.platform === true ? { cash_mult: rules.platform.cash_mult, favor_small: rules.platform.favor_small, favor_mid: rules.platform.favor_mid, ...favorHave(k, state), block: favorPayBlock(k, entry) } : null,
    long: { pct: tradeOf(state).long[entry.id]?.pct ?? 0, block: longBlock(k, state, entry) },
    bargain: bargainView(k, state, entry),
    closed,
    discount: { favor: discount.favor, keeper: discount.keeper, total: discount.total },
    markup: hostilityMarkup(rules, hostility),
    shelf, perks: perksOf(k, state, entry), deals, sell,
  }
}

/** 腳下的設施上、這一間店收這一件的價錢。 */
export interface SellHere {
  shop: string
  name: string
  /** 賣掉第一件拿到多少（照這間店現在的行情、收購遞減與折扣；拆解在 quote） */
  price: number
  quote: Quote
  /** 現在賣不成的原因（整間店不做生意、穿在身上……）；賣得成是 null */
  block: string | null
}

/**
 * 背包裡這一件東西（組裝的成品、零件要給 uid）站在這裡（腳下的設施）能賣多少：腳下設施上對得到的每一間會收這一類東西的店各一列，價錢高的在前。
 * 腳下沒有店、沒有一間店收這一類（全生體的成品、這種店不收的類別）是空的。畫面在製作與背包的成品旁邊寫「賣給這裡：C$…」用它（M4-fix-2）。
 */
export function sellHere(k: Kernel, state: GameState, item: string, uid?: string): SellHere[] {
  const { block, facility } = state.location
  if (!facility) return []
  const it = goodsOf(k, state, item, 'sell', uid)
  if (!priced(it) || it.no_sell === true) return []
  const out: SellHere[] = []
  for (const shop of shopsAt(k, block, facility)) {
    const type = shopTypeOf(k, shop)
    if (!type || !(matches(it, type.buys) || isFenced(k, state, shop, item, uid))) continue
    const q = quote(k, state, shop, item, 'sell', uid !== undefined ? { uid } : {})
    out.push({ shop: shop.id, name: shop.name, price: q.price, quote: q, block: sellBlock(k, state, shop, item, 1, uid) })
  }
  return out.sort((a, b) => b.price - a.price)
}
