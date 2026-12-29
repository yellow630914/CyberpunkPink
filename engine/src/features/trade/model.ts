// L6 功能 trade 的資料與純函式：規則、內容的格式、狀態的形狀、今天的清單、價格與拆解。不碰登錄表（登記在 index.ts）。
// 規格：TRADE 第 1 節（每天的清單、購物車）、第 2 節（種類的表與件數）、第 3 節（3.1～3.3）、第 7 節（付款）、第 9 節（折扣與加價）、第 11、12 節；
// LIFE 1.1 節；dev/adr/0016 第三節；dev/work/M2-trade.md。
//
// 內容種類：
//   shop_type   { id, name, catalog: [物品的類別或標籤], buys: [...], grade_max, cash: boolean | 'only', scan_registered?, shop_mult, temper?: number | null }
//   shop        { id, type, name, district, block?, facility?, owner?: npc, backer?: faction, fixed?: [物品 id], fixed_products?: [設計圖 id], fixed_constructs?: [構裝 id], fixed_skins?: [SKIN id], open?: { time?, weekday? }, brand?: 牌子 id | [牌子 id] }
//               fixed_constructs、fixed_skins（0ct 後續；網內的店）：貨架上固定放的構裝與 SKIN（內容種類 construct、skin；背包裡 id 就是它們的 id）。constructItem、skinItem 把它們當成一個物品看（類別 construct、skin，
//               價錢照內容的 price；沒有定價的不上架）；只買不收（賣的那一側查不到，TRADE 沒有收構裝與 SKIN）。件數照規則 stock_by_category（構裝、SKIN 是程式與檔案，一天 20 個，等於不缺貨）。
//               fixed_quickhacks（0ku-QH）：貨架上固定放的快駭程式（內容種類 quickhack；類別 quickhack、貿易類別 electronics，件數同構裝）。快駭程式一個 id 一疊、跑幾級看主控與甲板，所以標價與合法性照它最低那一級（price、legal 逐級寫的取最低級那一個）；只買不收。
//               open（0ct 後續）：這間店開的時段與星期（寫法同街區設施的 open：time 是時段 id 的陣列、weekday 是 0～6 的陣列）；不在時段內時整間店不做生意（shopBlock）。沒寫是全天。
//               brand（M7-small-14）：只賣這些牌子的貨（原廠直營「自家的成品」）；商品池只收同牌子的成品（設計圖的 brand）與自己帶 brand 欄的物品，沒寫 brand 的店不篩；fixed 與 fixed_products 照舊不管牌子
//               fixed_products：貨架上固定放的成品（M4-craft）：設計圖加它的原廠組合（stock），價錢是核心的 productPrice；買到的那一疊帶完整的 ProductData
//               商品池（candidatesOf）也把有 stock 的設計圖成品算進去（M7-small-13）：武器 weapon、護甲 armor、護甲 0 的服裝 clothing、義體 mech 比對 catalog，等級不超過 grade_max；件數武器與護甲照類別的規則、義體 1 個
//               0ij（條件店與店內機制；細節在 extras.ts 的檔頭）：requires（進門的核心條件，一個或陣列）、order_days（訂做幾天交貨）、reserve_dc（預約的交涉 DC）、warranty（原廠保固）、bug_die（老攤的骰）、showcase（{ days, limited }：換櫥窗）；shop_type.scan_permit（許可類的貨買的時候查執照）
//   trade_rule  { id: 'default', ... }（規則的數字，蓋掉下面的 DEFAULT_TRADE_RULES）
// 物品多讀的欄位：price（沒有就不上架也不收）、trade_category?（貿易類別；沒寫的照 category 與 tags 推）、cargo?: true（貨物）、no_sell?（不能賣）。
// 組裝出來的成品（背包裡 id 是設計圖、data 是 ProductData 的一疊；M4-craft）不是 item 的一筆：productItem 把設計圖當成一個物品看（類別照設計圖的種類：武器、護甲、義體是 part），
// 買的價錢是 productPrice，賣的價錢只算零件（TRADE 8.3 節：收購成品時只算零件，不算組裝的那兩成與型係數）。
// 「物品的類別或標籤」的比對：物品的 category、tags 裡的任何一個、trade_category，有一個相同就算。
// 區多讀的欄位：district.market?: { [貿易類別]: 倍率 }（TRADE 4.2；寫在區的資料裡，夾在 0.5～2.5）。
//
// 狀態 state.ext.trade（空的欄位不寫）：
//   shops    { [商店 id]: { day, sold: { [物品 id]: 今天賣掉幾個 } } }。清單本身不存：每次用（存檔種子、店、第幾天）重算，結果一樣；day 不是今天的紀錄當作沒有賣過（跨日重抽）
//   intake   { [商店 id]: { [貿易類別]: { n, day } } }：收購遞減（TRADE 3.2）；記的是 day 那天的累計，之後每天回復 decay_recover 件
//   bargains { [商店 id]: { day, mult, method, degree } }：今天整車殺過價（每間店每天一次）與殺到的倍率（TRADE 第 5 節）
//   closed   { [商店 id]: day }：施壓大失敗被趕出去，day 那天不做你的生意
//   passes   { [商店 id]: day }：黑市請中間人帶路進去一次，day 那天有效（M7-economy-gaps；TRADE 6.2）
//   long     { [商店 id]: { pct, day } }：長期折扣（談成的幾成，取大的；永久）與最近一次談的那一天（每間店每天談一次；TRADE 第 5 節）
//   laundered { [洗錢據點 id]: { week, amount } }：這一週洗了多少（換週歸零；TRADE 7）
//   deals    { [商店 id]: { day, rows: [{ item, off, title, line, sold }] } }：今天的優惠（M7-ai-wiring-c；AI 的 flavor_shop 填，只往上加：每筆另外 1 個，不動架上的貨；跨日清掉）
//   orders   [{ shop, item, qty, at, due }]：訂做的訂單（0ij；at、due 是遊戲的總分鐘；到期由 time.passed 送進背包）
//   reserve  { [商店 id]: { week, ok } }：預約（0ij；week 是週一 06:00 起算的第幾週，只認這一週）
//   warranty { [構裝 id]: 還有幾次免費修 }（0ij；只記，修的那一邊要問）
//   bugs     [{ item, kind: 'backdoor' | 'tracker', shop, day }]：老攤買到的後門與追蹤器（0ij；只記，不發作）
// M7-economy-gaps 多讀：shop_type.black（黑市：進出要資格、價格每天浮動、收贓）、shop_type.platform（月台市集：人情與現金晶片）、shop.launder（洗錢據點 id）；規則 black、platform、long、launder。

import type { ActorId, BlueprintEntry, Change, ContentEntry, Degree, GameState, ItemEntry, ItemStack, Kernel, PartEntry } from '../../core'
import { QUALITY_PRICE_MULT, SEGMENT_IDS, USED_PRICE_MULT, blueprintIsClothing, deriveRng, districtPriceMults, districtShopClosed, findByUid, fittedPrice, incomeMult, isRecord, meterOf, productOf, productPrice, readProduct, segmentOf, segmentWeekdayOf, stackPart } from '../../core'

export const OWNER = 'trade'
export const EXT = 'trade'
export const SHOP_TYPE_KIND = 'shop_type'
export const SHOP_KIND = 'shop'
export const RULE_KIND = 'trade_rule'
/** 構裝與 SKIN 的內容種類（features/deck 定義；這裡只讀名字、價錢、等級與合法性，不 import deck） */
export const CONSTRUCT_KIND = 'construct'
export const SKIN_KIND = 'skin'
/** 快駭程式的內容種類（features/hack 定義；0ku-QH：商店賣它，這裡只讀名字、價錢、等級與合法性，不 import hack） */
export const QUICKHACK_KIND = 'quickhack'
/** 算電子的零件類型：晶片、軟體、感測器、電源（TRADE 2 節「電器街」） */
const ELECTRONIC_PARTS: ReadonlySet<string> = new Set(['chip', 'software', 'sensor', 'power'])

export type Pay = 'cred' | 'cash'
export const PAYS: readonly Pay[] = ['cred', 'cash']
export const PAY_NAME: Record<Pay, string> = { cred: '帳戶', cash: '現金晶片' }

// ---- 規則（TRADE 3.2、9、2；數字沒寫的照 dev/adr 與工單） ----

export interface TradeRules {
  /** 收購比例（TRADE 3.2：40%，存檔規則可調） */
  buy_ratio: number
  /** 收購的區倍率打幾折：1 + (區倍率 − 1) × 這個數（0.25） */
  sell_area_slope: number
  /** 折扣合計上限（30%） */
  discount_cap: number
  /** 後台勢力的好感：每一段的下限與折扣（TRADE 9：0～19 無、20 起 3%、40 起 6%、60 起 10%、80 起 15%） */
  favor_bands: number[]
  favor_discounts: number[]
  /** 店主親密度：每點折扣多少、最多折多少（0.2%、10%） */
  keeper_per_point: number
  keeper_cap: number
  /** 後台勢力對你的敵對值加價：[這個值以上, 倍率]，由小到大，取最後一個達到的（FACTIONS 6.1 節：20～39 ×1.1、40～59 ×1.2）；沒有達到的是 ×1 */
  hostility_markups: Array<[number, number]>
  /** 這個值以上不做生意（60：追捕） */
  hostility_refuse_at: number
  /** 用帳戶買違禁品，後台勢力的敵對值當場加多少（TRADE 7 只寫「當場加」，數字沒寫：暫定每一種 3 點） */
  dirty_hostility: number
  /** 每天上架幾種（含 fixed 以外的抽選）：[最少, 最多] */
  list_size: [number, number]
  /** 賣零件的店每天另外上架幾種單顆零件：[最少, 最多]（不佔 list_size；店的種類寫了 part_list 就用它的） */
  part_list_size: [number, number]
  /** 賣設計圖授權的店每天另外上架幾張：[最少, 最多]（也不佔 list_size） */
  licence_list_size: [number, number]
  /** 貨物每天進幾件，照等級：[I 級的 [最少, 最多], II 級的, III 級以上的]（TRADE 4.3；貴的貨進得少，跑貨才不會比委託好賺） */
  cargo_stock: Array<[number, number]>
  /** 每種東西上架幾個（TRADE 2 最後一條）：先看標籤、再看類別、最後是 default */
  stock_by_tag: Record<string, [number, number]>
  stock_by_category: Record<string, [number, number]>
  stock_default: [number, number]
  /** 貿易類別（TRADE 4.1）：id → 名字 */
  categories: Record<string, string>
  /** 物品沒寫 trade_category 時照什麼推：先看標籤、再看類別；都沒對上就是 category_default */
  category_by_tag: Record<string, string>
  category_by_category: Record<string, string>
  category_default: string
  /** 行情（區的 market）的整體幅度（1 + (行情 − 1) × market_scale）與夾值（TRADE 3.2：0.5～2.5） */
  market_scale: number
  market_min: number
  market_max: number
  /** 貨物的收購比例（TRADE 4.3：90%） */
  cargo_ratio: number
  /** 收購遞減（TRADE 3.2）：每多收一件 −3%、最多 −50%、每天回復 5 件 */
  decay_step: number
  decay_max: number
  decay_recover: number
  /** 殺價（TRADE 第 5 節）：DC = bargain_dc − ⌊店主親密度 ÷ bargain_affinity_step⌋ ＋ 店的脾氣 */
  bargain_dc: number
  bargain_affinity_step: number
  /** 撒嬌要這一區的豔名到這個值；傾向相合時 +bargain_tendency_bonus */
  bargain_fame_min: number
  bargain_tendency_bonus: number
  /** 施壓大失敗：店主後台勢力的敵對值加多少 */
  bargain_pressure_hostility: number
  /** 結果的表：價格倍率與店主親密度的變化 */
  bargain_results: Record<'critical' | 'success' | 'fail' | 'fumble', { mult: number; affinity: number }>
  /** 黑市（M7-economy-gaps；TRADE 第 6 節）：每天浮動的幅度、收贓的收購比例、進去要的街頭信譽階與後台勢力好感、帶路用掉的人情大小、信譽「有號」看得到的 IV 級的比例 */
  black: BlackRules
  /** 月台市集（TRADE 4.4）：付現金晶片的倍率、人情的面額（小、中） */
  platform: PlatformRules
  /** 長期折扣（TRADE 第 5 節） */
  long: LongRules
  /** 洗錢據點（TRADE 7）：id → 規則 */
  launder: Record<string, LaunderSite>
}

export interface BlackRules {
  fluctuate: number
  fence_ratio: number
  rep_min: number
  favor_min: number
  named_share: number
  escort: { size: 'small' | 'mid' }
}
export interface PlatformRules {
  cash_mult: number
  favor_small: number
  favor_mid: number
}
export interface LongRules {
  affinity_min: number
  success: number
  critical: number
  minutes: number
}
export interface LaunderSite {
  name: string
  /** 抽成（0～1）與每週上限 */
  fee: number
  cap: number
  /** 營業時間 [起, 訖]（小時，起 > 訖是跨午夜）與星期（0＝週一）；沒寫是不限 */
  hours?: [number, number]
  weekdays?: number[]
  /** 勢力好感至少多少 */
  favor?: { faction: string; min: number }
  /** 站在自己的店面裡就能洗（不用有店在腳下） */
  own_shop?: boolean
  /** 銀行的兌換窗口（0ik④；使用者 2026-12-11：網內銀行分行只換現金晶片）：同一套帳戶與現金晶片互換、照抽成與上限，但不算洗錢——報告與畫面寫「兌換」 */
  exchange?: boolean
}

/** 貿易類別（TRADE 4.1）的預設清單。 */
export const DEFAULT_TRADE_CATEGORIES: Record<string, string> = {
  food: '食物', daily: '日用', medicine: '藥', ammo: '彈藥', weapon: '武器', apparel: '護甲與服裝', mech: '機械義體與零件', bio: '生體件',
  electronics: '電子', fuel: '燃料', luxury: '奢侈品', material: '素材與帶子', furniture: '家具', adult: '成人道具',
}

export const DEFAULT_TRADE_RULES: TradeRules = {
  buy_ratio: 0.4, sell_area_slope: 0.25, discount_cap: 0.3,
  favor_bands: [20, 40, 60, 80], favor_discounts: [0.03, 0.06, 0.1, 0.15],
  keeper_per_point: 0.002, keeper_cap: 0.1,
  hostility_markups: [[20, 1.1], [40, 1.2]], hostility_refuse_at: 60, dirty_hostility: 3,
  list_size: [6, 10], part_list_size: [4, 6], licence_list_size: [1, 2], cargo_stock: [[2, 5], [1, 2], [1, 1]],
  stock_by_tag: { food: [20, 20] },
  stock_by_category: { weapon: [1, 1], armor: [1, 1], clothing: [1, 1], accessory: [1, 1], blueprint: [1, 1], misc: [20, 20], construct: [20, 20], skin: [20, 20], quickhack: [20, 20] },
  stock_default: [2, 5],
  categories: DEFAULT_TRADE_CATEGORIES,
  category_by_tag: { food: 'food', medical: 'medicine', luxury: 'luxury', electronics: 'electronics', fuel: 'fuel', furniture: 'furniture' },
  category_by_category: {
    weapon: 'weapon', armor: 'apparel', clothing: 'apparel', accessory: 'apparel', ammo: 'ammo', consumable: 'daily', tool: 'daily', part: 'mech',
    blueprint: 'material', cargo: 'daily', misc: 'daily', toy: 'adult',
  },
  category_default: 'daily',
  market_scale: 1, market_min: 0.5, market_max: 2.5,
  cargo_ratio: 0.9,
  decay_step: 0.03, decay_max: 0.5, decay_recover: 5,
  bargain_dc: 13, bargain_affinity_step: 25, bargain_fame_min: 30, bargain_tendency_bonus: 2, bargain_pressure_hostility: 5,
  bargain_results: {
    critical: { mult: 0.8, affinity: 2 }, success: { mult: 0.9, affinity: 0 }, fail: { mult: 1, affinity: 0 }, fumble: { mult: 1.1, affinity: -3 },
  },
  black: { fluctuate: 0.3, fence_ratio: 0.5, rep_min: 1, favor_min: 20, named_share: 0.5, escort: { size: 'small' } },
  platform: { cash_mult: 1.5, favor_small: 300, favor_mid: 1500 },
  long: { affinity_min: 40, success: 0.05, critical: 0.1, minutes: 30 },
  launder: {
    fortune_ship: { name: '賭船「福星」', fee: 0.1, cap: 20000, favor: { faction: 'rouge', min: 30 } },
    street42: { name: '四十二番街的店', fee: 0.15, cap: 5000 },
    pier_stall: { name: '夜市碼頭的洗錢攤', fee: 0.15, cap: 5000, hours: [20, 5] },
    doujin_market: { name: '同人夜市', fee: 0.2, cap: 2000, weekdays: [5] },
    own_shop: { name: '自己的店面', fee: 0.1, cap: 10000, own_shop: true },
    avenue_bank: { name: '緋櫻銀行網內分行', fee: 0.05, cap: 20000, exchange: true },
  },
}

const num = (v: unknown, min: number, max = Infinity): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max
const int = (v: unknown, min: number): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= min
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const range = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && int(v[0], 1) && int(v[1], 1) && (v[0] as number) <= (v[1] as number)
const rangeMap = (v: unknown): boolean => isRecord(v) && Object.values(v).every(range)

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  const ratios: Array<keyof TradeRules> = ['buy_ratio', 'sell_area_slope', 'discount_cap', 'keeper_per_point', 'keeper_cap']
  for (const f of ratios) if (e[f] !== undefined && !num(e[f], 0, 1)) p.push(`${f} 要是 0～1 的數字`)
  if (e.hostility_markups !== undefined) {
    const m = e.hostility_markups
    if (!(Array.isArray(m) && m.every((x, i) => Array.isArray(x) && x.length === 2 && int(x[0], 0) && num(x[1], 1) && (i === 0 || (x[0] as number) > ((m[i - 1] as unknown[])[0] as number))))) {
      p.push('hostility_markups 要是 [敵對值, 倍率] 的陣列，敵對值是遞增的整數、倍率是 1 以上的數字')
    }
  }
  if (e.hostility_refuse_at !== undefined && !int(e.hostility_refuse_at, 0)) p.push('hostility_refuse_at 要是 0 以上的整數')
  if (e.dirty_hostility !== undefined && !int(e.dirty_hostility, 0)) p.push('dirty_hostility 要是 0 以上的整數')
  if (e.favor_bands !== undefined || e.favor_discounts !== undefined) {
    const b = e.favor_bands ?? DEFAULT_TRADE_RULES.favor_bands
    const d = e.favor_discounts ?? DEFAULT_TRADE_RULES.favor_discounts
    if (!(Array.isArray(b) && b.every((x, i) => int(x, 0) && (i === 0 || x > (b[i - 1] as number))))) p.push('favor_bands 要是遞增的整數')
    else if (!(Array.isArray(d) && d.length === b.length && d.every((x) => num(x, 0, 1)))) p.push('favor_discounts 要和 favor_bands 一樣長（預設四個），每個是 0～1 的數字')
  }
  if (e.cargo_stock !== undefined && !(Array.isArray(e.cargo_stock) && e.cargo_stock.length === 3 && e.cargo_stock.every(range))) p.push('cargo_stock 要是三組 [最少, 最多]（I 級、II 級、III 級以上）')
  for (const f of ['list_size', 'part_list_size', 'licence_list_size'] as const) if (e[f] !== undefined && !range(e[f])) p.push(`${f} 要是 [最少, 最多]：兩個 1 以上的整數`)
  if (e.stock_default !== undefined && !range(e.stock_default)) p.push('stock_default 要是 [最少, 最多]')
  for (const f of ['stock_by_tag', 'stock_by_category'] as const) if (e[f] !== undefined && !rangeMap(e[f])) p.push(`${f} 要是 { 名稱: [最少, 最多] }`)

  // 行情、貨物、收購遞減、殺價（M2-market）
  const cats = e.categories !== undefined ? e.categories : DEFAULT_TRADE_CATEGORIES
  if (!(isRecord(cats) && Object.keys(cats).length > 0 && Object.values(cats).every(isText))) p.push('categories 要是 { 貿易類別 id: 名字 }（至少一種）')
  const catIds = isRecord(cats) ? Object.keys(cats) : Object.keys(DEFAULT_TRADE_CATEGORIES)
  for (const f of ['category_by_tag', 'category_by_category'] as const) {
    if (e[f] === undefined) continue
    const m = e[f]
    if (!(isRecord(m) && Object.values(m).every((v) => isText(v) && catIds.includes(v)))) p.push(`${f} 要是 { 標籤或類別: 貿易類別 id }，貿易類別要在 categories 裡`)
  }
  if (e.category_default !== undefined && !(isText(e.category_default) && catIds.includes(e.category_default))) p.push('category_default 要是 categories 裡的貿易類別 id')
  if (e.market_scale !== undefined && !num(e.market_scale, 0)) p.push('market_scale 要是 0 以上的數字')
  for (const f of ['market_min', 'market_max'] as const) if (e[f] !== undefined && !(num(e[f], 0) && (e[f] as number) > 0)) p.push(`${f} 要是大於 0 的倍率`)
  if (typeof e.market_min === 'number' && typeof e.market_max === 'number' && e.market_min > e.market_max) p.push('market_min 不能比 market_max 大')
  if (e.cargo_ratio !== undefined && !num(e.cargo_ratio, 0, 1)) p.push('cargo_ratio 要是 0～1 的數字')
  for (const f of ['decay_step', 'decay_max'] as const) if (e[f] !== undefined && !num(e[f], 0, 1)) p.push(`${f} 要是 0～1 的數字`)
  if (e.decay_recover !== undefined && !int(e.decay_recover, 0)) p.push('decay_recover 要是 0 以上的整數')
  for (const f of ['bargain_dc', 'bargain_fame_min', 'bargain_tendency_bonus', 'bargain_pressure_hostility'] as const) if (e[f] !== undefined && !(typeof e[f] === 'number' && Number.isSafeInteger(e[f]))) p.push(`${f} 要是整數`)
  if (e.bargain_affinity_step !== undefined && !int(e.bargain_affinity_step, 1)) p.push('bargain_affinity_step 要是 1 以上的整數')
  if (e.bargain_results !== undefined) {
    const r = e.bargain_results
    const keys = ['critical', 'success', 'fail', 'fumble']
    if (!(isRecord(r) && keys.every((d) => isRecord(r[d]) && num((r[d] as Rec).mult, 0.01) && typeof (r[d] as Rec).affinity === 'number' && Number.isSafeInteger((r[d] as Rec).affinity)))) {
      p.push('bargain_results 要有 critical、success、fail、fumble 四項，每項是 { mult: 大於 0 的倍率, affinity: 整數 }')
    }
  }
  p.push(...tradeExtraProblems(e))
  return p
}
type Rec = Record<string, unknown>

/** 黑市、月台市、長期折扣、洗錢據點（M7-economy-gaps）的格式問題。 */
function tradeExtraProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  const keysOf = (name: string, v: unknown, allowed: readonly string[]): v is Rec => {
    if (!isRecord(v)) { p.push(`${name} 要是 { ${allowed.join('、')} }`); return false }
    for (const key of Object.keys(v)) if (!allowed.includes(key)) p.push(`${name}.${key}：沒有這個欄位（可以寫的：${allowed.join('、')}）`)
    return true
  }
  const unit = (v: unknown): boolean => num(v, 0, 1)
  if (e.black !== undefined && keysOf('black', e.black, ['fluctuate', 'fence_ratio', 'rep_min', 'favor_min', 'named_share', 'escort'])) {
    const b = e.black
    for (const f of ['fluctuate', 'fence_ratio', 'named_share']) if (b[f] !== undefined && !unit(b[f])) p.push(`black.${f} 要是 0～1 的數字`)
    if (b.rep_min !== undefined && !(int(b.rep_min, 0) && (b.rep_min as number) <= 5)) p.push('black.rep_min 要是 0～5 的整數（街頭信譽的階）')
    if (b.favor_min !== undefined && !(int(b.favor_min, 0) && (b.favor_min as number) <= 100)) p.push('black.favor_min 要是 0～100 的整數')
    if (b.escort !== undefined && !(isRecord(b.escort) && (b.escort.size === 'small' || b.escort.size === 'mid') && Object.keys(b.escort).every((x) => x === 'size'))) p.push("black.escort 要是 { size: 'small' 或 'mid' }")
  }
  if (e.platform !== undefined && keysOf('platform', e.platform, ['cash_mult', 'favor_small', 'favor_mid'])) {
    const b = e.platform
    if (b.cash_mult !== undefined && !(num(b.cash_mult, 0) && (b.cash_mult as number) > 0)) p.push('platform.cash_mult 要是大於 0 的倍率')
    for (const f of ['favor_small', 'favor_mid']) if (b[f] !== undefined && !int(b[f], 1)) p.push(`platform.${f} 要是 1 以上的整數（人情的面額）`)
  }
  if (e.long !== undefined && keysOf('long', e.long, ['affinity_min', 'success', 'critical', 'minutes'])) {
    const b = e.long
    if (b.affinity_min !== undefined && !(int(b.affinity_min, 0) && (b.affinity_min as number) <= 100)) p.push('long.affinity_min 要是 0～100 的整數')
    for (const f of ['success', 'critical']) if (b[f] !== undefined && !unit(b[f])) p.push(`long.${f} 要是 0～1 的數字`)
    if (b.minutes !== undefined && !(int(b.minutes, 0) && (b.minutes as number) <= 1440)) p.push('long.minutes 要是 0～1440 的整數（分鐘）')
  }
  if (e.launder !== undefined) {
    if (!isRecord(e.launder)) p.push('launder 要是 { 洗錢據點 id: { name, fee, cap, … } }')
    else {
      for (const [id, v] of Object.entries(e.launder)) {
        const at = `launder.${id}`
        if (!keysOf(at, v, ['name', 'fee', 'cap', 'hours', 'weekdays', 'favor', 'own_shop', 'exchange'])) continue
        if (!isText(v.name)) p.push(`${at}.name 要有名字`)
        if (!unit(v.fee)) p.push(`${at}.fee 要是 0～1 的數字（抽成）`)
        if (!int(v.cap, 1)) p.push(`${at}.cap 要是 1 以上的整數（每週上限）`)
        if (v.hours !== undefined && !(Array.isArray(v.hours) && v.hours.length === 2 && v.hours.every((h) => int(h, 0) && (h as number) <= 23))) p.push(`${at}.hours 要是 [起, 訖]：兩個 0～23 的整數`)
        if (v.weekdays !== undefined && !(Array.isArray(v.weekdays) && v.weekdays.length > 0 && v.weekdays.every((d) => int(d, 0) && (d as number) <= 6))) p.push(`${at}.weekdays 要是 0～6 的整數陣列（0 是週一）`)
        if (v.favor !== undefined && !(isRecord(v.favor) && isText(v.favor.faction) && int(v.favor.min, 0) && Object.keys(v.favor).every((x) => x === 'faction' || x === 'min'))) p.push(`${at}.favor 要是 { faction, min }`)
        if (v.own_shop !== undefined && typeof v.own_shop !== 'boolean') p.push(`${at}.own_shop 要是 true 或 false`)
        if (v.exchange !== undefined && typeof v.exchange !== 'boolean') p.push(`${at}.exchange 要是 true 或 false`)
      }
    }
  }
  return p
}

/** 規則：內容 trade_rule/default 蓋掉預設（沒寫的欄位用預設）。 */
export function tradeRules(k: Pick<Kernel, 'content'>): TradeRules {
  const e = k.content.get<ContentEntry & Partial<TradeRules>>(RULE_KIND, 'default')
  if (!e) return DEFAULT_TRADE_RULES
  const { id: _id, ...rest } = e
  const r = rest as Partial<TradeRules>
  return {
    ...DEFAULT_TRADE_RULES, ...r,
    black: { ...DEFAULT_TRADE_RULES.black, ...(r.black ?? {}) }, platform: { ...DEFAULT_TRADE_RULES.platform, ...(r.platform ?? {}) },
    long: { ...DEFAULT_TRADE_RULES.long, ...(r.long ?? {}) }, launder: r.launder ?? DEFAULT_TRADE_RULES.launder,
  }
}

// ---- 內容 ----

export interface ShopTypeEntry extends ContentEntry {
  name: string
  catalog: string[]
  buys: string[]
  grade_max: number
  /** 每天上架幾種單顆零件：[最少, 最多]；沒寫照規則 part_list_size。catalog 收得到零件的店才有用 */
  part_list?: [number, number]
  cash: boolean | 'only'
  scan_registered?: boolean
  /** 許可類的貨買的時候要出示執照（0ij；SITES 13.1「許可的貨要出示許可」）：沒寫是不查（現實的店照舊）；網內有貞網局的地方才寫 true */
  scan_permit?: boolean
  shop_mult: number
  temper?: number | null
  /** 黑市（進出要資格、價格每天浮動、收贓；M7-economy-gaps） */
  black?: boolean
  /** 月台市集（人情與現金晶片；M7-economy-gaps） */
  platform?: boolean
}

export interface ShopEntry extends ContentEntry {
  type: string
  name: string
  district: string
  block?: string
  facility?: string
  owner?: string
  backer?: string
  fixed?: string[]
  /** 貨架上固定放的成品：設計圖的 id（要有 stock）；M4-craft */
  fixed_products?: string[]
  /** 貨架上固定放的構裝：構裝（construct）的 id（0ct 後續） */
  fixed_constructs?: string[]
  /** 貨架上固定放的 SKIN：SKIN（skin）的 id（0ct 後續） */
  fixed_skins?: string[]
  /** 貨架上固定放的快駭程式：快駭程式（quickhack）的 id（0ku-QH；價錢與合法性照它最低那一級） */
  fixed_quickhacks?: string[]
  /** 開的時段與星期（0ct 後續）：time 是時段 id（dawn、morning、noon、afternoon、prime、late）、weekday 是 0～6；兩個都寫是都要對上；沒寫是全天 */
  open?: { time?: string[]; weekday?: number[] }
  /** 只賣這個（些）牌子的貨（原廠直營；M7-small-14）：牌子 id 或牌子 id 的陣列；沒寫不分牌子 */
  brand?: string | string[]
  /** 這間店是洗錢據點：規則 launder 的 id（M7-economy-gaps） */
  launder?: string
  /** 進得去的條件（0ij；核心的條件，一個或一個陣列，全部成立才進得去）：冠冕區接待處（好感＋受邀）、禮拜亭後堂、特攻姬聚會場、員工福利社。不成立 shopBlock 說缺什麼 */
  requires?: Record<string, unknown> | Array<Record<string, unknown>>
  /** 訂做（0ij；SITES 13.5 同人社團）：買了不是當場拿到，要等這麼多天才交貨（到時候自動進背包；state.ext.trade.orders） */
  order_days?: number
  /** 買要先預約（0ij；SITES 13.3 玻璃岸藝廊）：交涉檢定的 DC，成功這一週買得了，失敗要等下週（reserveDraft；state.ext.trade.reserve） */
  reserve_dc?: number
  /** 原廠保固（0ij；SITES 13.6 夜鶯原廠櫃台）：買到的構裝記一次免費修（state.ext.trade.warranty；修的那一邊要問） */
  warranty?: boolean
  /** 老攤（0ij；SITES 13.5 蚌殼市）：每件買的擲 1d(這個數)，擲到 1 帶著後門或追蹤器（只記，state.ext.trade.bugs） */
  bug_die?: number
  /** 換櫥窗（0ij；SITES 13.3 皮店）：每隔 days 天換一次，限定款（skin id 的陣列）每期輪流上架一件 */
  showcase?: { days: number; limited: string[] }
}

const idList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)

export function shopTypeProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (!idList(e.catalog)) p.push('catalog 要是物品類別或標籤的陣列')
  if (!idList(e.buys)) p.push('buys 要是物品類別或標籤的陣列（不收東西就寫空陣列）')
  if (!(int(e.grade_max, 1) && (e.grade_max as number) <= 5)) p.push('grade_max 要是 1～5')
  if (e.part_list !== undefined && !range(e.part_list)) p.push('part_list 要是 [最少, 最多]：兩個 1 以上的整數')
  if (!(typeof e.cash === 'boolean' || e.cash === 'only')) p.push("cash 要是 true、false 或 'only'")
  if (e.scan_registered !== undefined && typeof e.scan_registered !== 'boolean') p.push('scan_registered 要是 true 或 false')
  if (e.scan_permit !== undefined && typeof e.scan_permit !== 'boolean') p.push('scan_permit 要是 true 或 false')
  if (!(typeof e.shop_mult === 'number' && Number.isFinite(e.shop_mult) && e.shop_mult > 0)) p.push('shop_mult 要是大於 0 的倍率')
  if (e.temper !== undefined && e.temper !== null && !(typeof e.temper === 'number' && Number.isFinite(e.temper))) p.push('temper 要是數字或 null')
  for (const f of ['black', 'platform'] as const) if (e[f] !== undefined && typeof e[f] !== 'boolean') p.push(`${f} 要是 true 或 false`)
  if (e.black === true && e.platform === true) p.push('black 與 platform 不能同時是 true（黑市只收現金晶片，月台市另有人情）')
  return p
}

/** shop.open 的格式：{ time?: [時段 id], weekday?: [0～6] }，至少寫一個、不能是空陣列。 */
function openProblems(o: unknown): string[] {
  if (!isRecord(o)) return ['open 要是 { time?: [時段], weekday?: [星期] }']
  const p: string[] = []
  const keys = Object.keys(o)
  for (const key of keys) if (key !== 'time' && key !== 'weekday') p.push(`open.${key} 不認得（只有 time、weekday）`)
  if (keys.length === 0) p.push('open 至少寫 time 或 weekday 一個（全天不用寫 open）')
  if (o.time !== undefined && !(Array.isArray(o.time) && o.time.length > 0 && o.time.every((t) => (SEGMENT_IDS as readonly unknown[]).includes(t)))) p.push(`open.time 要是時段 id 的陣列（${SEGMENT_IDS.join('、')}）`)
  if (o.weekday !== undefined && !(Array.isArray(o.weekday) && o.weekday.length > 0 && o.weekday.every((d) => int(d, 0) && (d as number) <= 6))) p.push('open.weekday 要是 0～6 的陣列')
  return p
}

const SEGMENT_NAME: Record<string, string> = { dawn: '清晨', morning: '上午', noon: '中午', afternoon: '下午', prime: '黃金時段', late: '深夜' }
const WEEKDAY_NAME = ['週一', '週二', '週三', '週四', '週五', '週六', '週日']

/** 營業時段的字（給「現在沒開」的原因用）：時段與星期照順序用「、」接；兩樣都寫是「週六的深夜」。 */
export function shopHoursText(shop: ShopEntry): string {
  const o = shop.open
  const times = o?.time ? SEGMENT_IDS.filter((t) => o.time!.includes(t)).map((t) => SEGMENT_NAME[t] ?? t).join('、') : ''
  const days = o?.weekday ? WEEKDAY_NAME.filter((_, i) => o.weekday!.includes(i)).join('、') : ''
  return days && times ? `${days}的${times}` : days ? `${days}全天` : times || '全天'
}

/** 這間店現在在不在營業時段內（shop.open；沒寫是全天）。 */
export function shopOpenNow(k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'time'>, shop: ShopEntry): boolean {
  const o = shop.open
  if (!o) return true
  if (o.time && !o.time.includes(segmentOf(state.time, k.timeRules))) return false
  if (o.weekday && !o.weekday.includes(segmentWeekdayOf(state.time, k.timeRules))) return false
  return true
}

export function shopProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.type)) p.push('要有 type（shop_type 的 id）')
  if (!isText(e.name)) p.push('要有 name')
  if (!isText(e.district)) p.push('要有 district（區的 id）')
  if (e.block !== undefined && !isText(e.block)) p.push('block 要是街區的 id')
  if (e.facility !== undefined && !isText(e.facility)) p.push('facility 要是設施的標記 id')
  if (e.facility !== undefined && e.block === undefined) p.push('寫了 facility 就要寫 block（設施的標記 id 在每一塊街區都會重複）')
  if (e.owner !== undefined && !isText(e.owner)) p.push('owner 要是 NPC 的 id')
  if (e.backer !== undefined && !isText(e.backer)) p.push('backer 要是勢力的 id')
  if (e.fixed !== undefined && !idList(e.fixed)) p.push('fixed 要是物品 id 的陣列')
  if (e.fixed_products !== undefined && !idList(e.fixed_products)) p.push('fixed_products 要是設計圖 id 的陣列（組好的成品放在貨架上）')
  if (e.fixed_constructs !== undefined && !idList(e.fixed_constructs)) p.push('fixed_constructs 要是構裝 id 的陣列')
  if (e.fixed_skins !== undefined && !idList(e.fixed_skins)) p.push('fixed_skins 要是 SKIN id 的陣列')
  if (e.fixed_quickhacks !== undefined && !idList(e.fixed_quickhacks)) p.push('fixed_quickhacks 要是快駭程式 id 的陣列')
  if (e.open !== undefined) p.push(...openProblems(e.open))
  if (e.requires !== undefined && !(isRecord(e.requires) || (Array.isArray(e.requires) && e.requires.length > 0 && e.requires.every(isRecord)))) p.push('requires 要是一個條件或條件的陣列（至少一個；每個是 { kind, … }）')
  if (e.order_days !== undefined && !(int(e.order_days, 1) && (e.order_days as number) <= 60)) p.push('order_days 要是 1～60 的整數（訂做要等幾天）')
  if (e.reserve_dc !== undefined && !(int(e.reserve_dc, 1) && (e.reserve_dc as number) <= 40)) p.push('reserve_dc 要是 1～40 的整數（預約的交涉 DC）')
  if (e.warranty !== undefined && typeof e.warranty !== 'boolean') p.push('warranty 要是 true 或 false')
  if (e.bug_die !== undefined && !(int(e.bug_die, 2) && (e.bug_die as number) <= 100)) p.push('bug_die 要是 2～100 的整數（每件擲 1d 幾，擲到 1 帶著後門或追蹤器）')
  if (e.showcase !== undefined) {
    const w = e.showcase
    if (!isRecord(w)) p.push('showcase 要是 { days, limited }')
    else {
      for (const key of Object.keys(w)) if (key !== 'days' && key !== 'limited') p.push(`showcase.${key} 不認得（只有 days、limited）`)
      if (!(int(w.days, 1) && (w.days as number) <= 60)) p.push('showcase.days 要是 1～60 的整數（幾天換一次櫥窗）')
      if (!(idList(w.limited) && w.limited.length > 0)) p.push('showcase.limited 要是 SKIN id 的陣列（至少一個；每期輪流上架一件）')
    }
  }
  if (e.launder !== undefined && !isText(e.launder)) p.push('launder 要是洗錢據點的 id（規則 trade_rule 的 launder 裡的鍵）')
  if (e.brand !== undefined && !(isText(e.brand) || (Array.isArray(e.brand) && e.brand.length > 0 && e.brand.every(isText)))) p.push('brand 要是牌子的 id，或牌子 id 的陣列（至少一個；只賣這些牌子的貨）')
  return p
}

/** 站在這一塊街區的這個設施標記上對得到哪幾間店（shop.block 與 shop.facility 都對得上）。 */
export function shopsAt(k: Pick<Kernel, 'content'>, block: string | undefined, marker: string): ShopEntry[] {
  if (!block) return []
  return k.content.list<ShopEntry>(SHOP_KIND).filter((s) => s.block === block && s.facility === marker)
}
export const shopEntry = (k: Pick<Kernel, 'content'>, shop: string | ShopEntry): ShopEntry | undefined => (typeof shop === 'string' ? k.content.get<ShopEntry>(SHOP_KIND, shop) : shop)
export const shopTypeOf = (k: Pick<Kernel, 'content'>, shop: ShopEntry): ShopTypeEntry | undefined => k.content.get<ShopTypeEntry>(SHOP_TYPE_KIND, shop.type)

// ---- 物品 ----

export interface TradeItem extends ItemEntry {
  trade_category?: string
  cargo?: boolean
  no_sell?: boolean
  /** 買這件東西時一起送進背包的物品 id（每買一件送一份；買鎖附鑰匙，0kn-D2）。價錢只算這一件，附送的不另收、不記進架上賣掉的數量 */
  comes_with?: string[]
}

/** 買了這件東西會一起拿到的物品（comes_with）；沒寫是空的。查不到的 id 載入時 ready 就擋下，這裡不再查。 */
export function comesWithOf(k: Pick<Kernel, 'content'>, id: string): string[] {
  const list = k.content.get<TradeItem>('item', id)?.comes_with
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string' && x !== '') : []
}

/** 設計圖的種類對到物品的類別（成品進交易時；貿易類別再照類別推：武器 weapon、護甲 apparel、義體 mech）。 */
const PRODUCT_CATEGORY: Record<string, ItemEntry['category']> = { weapon: 'weapon', armor: 'armor', cyberware: 'part' }

/**
 * 賣一件成品的底價（TRADE 8.3 節：收購成品時只算零件）：每個零件目錄價的合計，二手與品質照核心的係數（USED_PRICE_MULT、QUALITY_PRICE_MULT），
 * 不乘 1.2 與型係數（那是組裝與通路的加價，productPrice 才有）。所以「買零件、組起來、賣掉」不賺錢。
 */
export function productSellBase(k: Pick<Kernel, 'content'>, id: string, data?: unknown): number {
  const info = productOf(k.content, id, data)
  if (!info) return 0
  const d = readProduct(data, k.content)
  // 每個零件照實際狀態算（二手的零件 ×0.5：fittedPrice；整件是二手時不重複折）：帶二手零件的成品照實際狀態賣（M4 收尾修正批）
  const sum = info.parts.reduce((n, p) => n + fittedPrice(p.part, d.state), 0)
  return Math.round(sum * (d.state === 'used' ? USED_PRICE_MULT : 1) * (QUALITY_PRICE_MULT[d.quality ?? 'standard'] ?? 1) + 1e-9)
}

/**
 * 一件成品（設計圖加零件）當成一個物品：名字、等級、合法性照設計圖與零件裡最嚴的；買的價是 productPrice，賣的價是 productSellBase。
 * data 是背包那一疊的 data；沒給（貨架上）就用設計圖的原廠組合 stock。沒有零件（也沒有 stock）、查不到設計圖是 undefined。
 * 全生體的成品不能賣（TRADE 3.3 節：生體件是活的，只有冷庫收）。
 */
export function productItem(k: Pick<Kernel, 'content'>, id: string, data?: unknown, side: 'buy' | 'sell' = 'buy'): (TradeItem & { price: number }) | undefined {
  const bp = k.content.get<BlueprintEntry>('blueprint', id)
  const info = bp ? productOf(k.content, id, data) : undefined
  if (!bp || !info || info.parts.length === 0) return undefined
  return {
    id, name: bp.name, desc: bp.desc, category: PRODUCT_CATEGORY[bp.kind] ?? 'misc', grade: bp.grade, size: bp.size, weight: info.weight,
    legal: info.legal as ItemEntry['legal'], price: side === 'sell' ? productSellBase(k, id, data) : productPrice(k.content, id, data), tags: ['product', bp.kind],
    ...(info.allBio ? { trade_category: 'bio', no_sell: true } : {}),
  }
}

/** 這個 id 是組裝的成品（有這張設計圖、而且不是一筆物品）。 */
export const isProductId = (k: Pick<Kernel, 'content'>, id: string): boolean => !k.content.has('item', id) && k.content.has('blueprint', id)

/**
 * 單獨一件零件（背包裡帶實例資料的那一疊；M4-part-unreg）當成一個物品：核心的 stackPart 讀得到的（內容的零件帶 data.state、或內嵌的未登錄零件），類別當 part；
 * 目錄價是那個零件的價錢，狀態不是 new 的 ×0.5（二手價；0019 P11、P68）。內嵌的（未登錄）零件不進任何貨架。
 * 沒有實例資料的（貨架上的、買來的、任務給的）就是內容裡的那一顆；目錄價照內容（沒寫的載入時補暫定價；不該賣的寫 no_shelf）。
 * 給 catalog 比對用：標籤多一個 `part:<類型>`（槍店只收 part:barrel 這類）；晶片、軟體、感測器、電源的貿易類別是電子（TRADE 2 節「電器街」）。
 */
export function partItem(k: Pick<Kernel, 'content'>, id: string, data?: unknown): (TradeItem & { price: number }) | undefined {
  if (data !== undefined && !isRecord(data)) return undefined
  const part = stackPart(k.content, { id, qty: 1, ...(data !== undefined ? { data } : {}) })
  if (!part) return undefined
  return {
    id, name: part.name, desc: typeof part.desc === 'string' ? part.desc : '', category: 'part', grade: part.grade, size: part.size, weight: part.weight, legal: part.legal as ItemEntry['legal'],
    // 內容裡本來就寫好狀態的（同人件、生體件）目錄價已經是那個價；疊上另外記了狀態的（拆下來的二手件、內嵌的）才折
    price: Math.round(part.price * (part.state === 'new' || data === undefined ? 1 : USED_PRICE_MULT) + 1e-9), tags: ['part', `part:${part.type}`],
    ...(ELECTRONIC_PARTS.has(part.type) ? { trade_category: 'electronics' } : {}),
  }
}

interface ProgramLike extends ContentEntry {
  name?: unknown
  desc?: unknown
  class?: unknown
  grade?: unknown
  legal?: unknown
  price?: unknown
  brand?: unknown
  adult?: unknown
  /** 快駭程式有哪幾級（價錢與合法性可以逐級寫；店裡照最低那一級） */
  grades?: unknown
}
const LEGALS: readonly string[] = ['free', 'register', 'permit', 'banned']

/**
 * 一件構裝或一套 SKIN（內容種類 construct、skin）當成一個物品看（0ct 後續；網內的店賣它們）：類別 construct 或 skin、名字、等級、合法性（SKIN 一律自由）、標籤（類、牌子；成人向的 SKIN 多一個 adult）。
 * 買的那一側構裝與 SKIN 都看得到；賣的那一側只有構裝（0ip-B：背包裡備用的構裝，網內的店收；SKIN 照舊只買不收）。沒有定價（price 是 null 或沒寫：預設化身、獎品與活動送的）時沒有 price 這一欄，priced 會擋掉。
 * 買到的就是背包裡 id 是構裝或 SKIN 的那一疊（和建角買的一樣；features/deck 的裝上與穿上照舊）。
 */
export function programItem(k: Pick<Kernel, 'content'>, id: string, side: 'buy' | 'sell' = 'buy'): TradeItem | undefined {
  for (const kind of [CONSTRUCT_KIND, SKIN_KIND, QUICKHACK_KIND] as const) {
    if (side === 'sell' && kind !== CONSTRUCT_KIND) continue
    if (!k.content.hasKind(kind)) continue
    const e = k.content.get<ProgramLike>(kind, id)
    if (!e) continue
    const name = typeof e.name === 'string' && e.name ? e.name : id
    // 快駭程式一個 id 一疊、跑幾級看主控與甲板：店裡照它最低那一級（價錢與合法性逐級寫的取最低那一級的，grades 照 price、legal 的順序）
    const low = kind === QUICKHACK_KIND && Array.isArray(e.grades) && e.grades.length > 0 ? Math.min(...(e.grades as number[])) : undefined
    const at = (v: unknown): unknown => (Array.isArray(v) ? v[Array.isArray(e.grades) && low !== undefined ? (e.grades as number[]).indexOf(low) : 0] : v)
    const grade = low ?? (typeof e.grade === 'number' && Number.isFinite(e.grade) ? e.grade : 1)
    const legalRaw = kind === SKIN_KIND ? undefined : at(e.legal)
    const legal = typeof legalRaw === 'string' && LEGALS.includes(legalRaw) ? legalRaw : 'free'
    const priceRaw = at(e.price)
    const tags = [kind, ...(typeof e.class === 'string' ? [e.class] : []), ...(typeof e.brand === 'string' ? [e.brand] : []), ...(e.adult === true ? ['adult'] : [])]
    return {
      id, name, desc: typeof e.desc === 'string' ? e.desc : '', category: kind as ItemEntry['category'], grade, size: 0, legal: legal as ItemEntry['legal'],
      ...(typeof priceRaw === 'number' && Number.isFinite(priceRaw) ? { price: priceRaw } : {}), tags, trade_category: kind === SKIN_KIND ? 'apparel' : 'electronics',
    }
  }
  return undefined
}

/** 物品；組裝的成品（id 是設計圖）、單獨一件零件（帶實例資料）當成一個物品看（side 與 data 決定價錢，見 productItem、partItem）。 */
export const itemOf = (k: Pick<Kernel, 'content'>, id: string, data?: unknown, side: 'buy' | 'sell' = 'buy'): TradeItem | undefined =>
  k.content.get<TradeItem>('item', id) ?? productItem(k, id, data, side) ?? partItem(k, id, data) ?? programItem(k, id, side)

/** 同上，賣的時候背包裡那一件（uid）的資料也一起看。 */
export function goodsOf(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'inventory'>, id: string, side: 'buy' | 'sell', uid?: string): TradeItem | undefined {
  return itemOf(k, id, uid !== undefined ? findByUid(state.inventory, id, uid)?.data : undefined, side)
}
/** 有定價才上架也才收：目錄價是 0 以上的整數（0 算有定價）。 */
export const priced = (it: TradeItem | undefined): it is TradeItem & { price: number } => !!it && typeof it.price === 'number' && Number.isFinite(it.price) && it.price >= 0

/** 物品屬不屬於「類別或標籤」的清單：category、tags、trade_category 任何一個相同。 */
export function matches(it: TradeItem, list: readonly string[]): boolean {
  return list.some((c) => it.category === c || it.trade_category === c || (it.tags ?? []).includes(c))
}

// ---- 狀態 ----

export interface ShopDay {
  day: number
  sold: Record<string, number>
}
/** 收購遞減：day 那天累計收了 n 件（之後每天回復 decay_recover 件）。 */
export interface Intake {
  n: number
  day: number
}
/** 今天整車殺過價：倍率（買的乘、賣的除以）、用什麼殺、判定的成功程度。 */
export interface BargainRec {
  day: number
  mult: number
  method: string
  degree: Degree
}
/** 長期折扣：談成的幾成（取大的）與最近一次談的那一天。 */
export interface LongRec {
  pct: number
  day: number
}
/** 洗錢：第幾週、這一週洗了多少（兩種方向合計的來源金額）。 */
export interface LaunderRec {
  week: number
  amount: number
}
/** 今天的一筆優惠：哪一樣貨、折幾 %（0～20）、標題、一句話、賣掉了沒有（每筆 1 個）。 */
export interface DealRow {
  item: string
  off: number
  title: string
  line: string
  sold: boolean
}
/** 訂做的一筆（0ij）：哪間店的哪樣東西幾個，什麼時候下的單（at）、什麼時候交貨（due；都是遊戲的總分鐘）。到了 due 由 time.passed 送進背包。 */
export interface OrderRow {
  shop: string
  item: string
  qty: number
  at: number
  due: number
}
/** 預約：這一週（週一 06:00 起算的第幾週）的結果，ok 是預約上了；沒上（失敗）要等下週才能再約。 */
export interface ReserveRec {
  week: number
  ok: boolean
}
/** 老攤的貨帶著的東西（0ij）：哪一樣、後門還是追蹤器、哪間店、哪一天買的。只記；怎麼發作是用到它的功能的事。 */
export interface BugRow {
  item: string
  kind: 'backdoor' | 'tracker'
  shop: string
  day: number
}
export const BUG_KINDS: readonly string[] = ['backdoor', 'tracker']
export interface TradeState {
  shops: Record<string, ShopDay>
  intake: Record<string, Record<string, Intake>>
  bargains: Record<string, BargainRec>
  closed: Record<string, number>
  passes: Record<string, number>
  long: Record<string, LongRec>
  laundered: Record<string, LaunderRec>
  deals: Record<string, { day: number; rows: DealRow[] }>
  /** 訂做還沒交貨的（0ij） */
  orders: OrderRow[]
  /** 預約：{ 店 id: 這一週的結果 }（0ij） */
  reserve: Record<string, ReserveRec>
  /** 還沒用掉的保固：{ 構裝 id: 幾件還有一次免費修 }（0ij） */
  warranty: Record<string, number>
  /** 老攤買到的帶著後門或追蹤器的貨（0ij） */
  bugs: BugRow[]
}

const DEGREES_ALL: readonly string[] = ['critical', 'success', 'fail', 'fumble']

export const emptyTrade = (): TradeState => ({ shops: {}, intake: {}, bargains: {}, closed: {}, passes: {}, long: {}, laundered: {}, deals: {}, orders: [], reserve: {}, warranty: {}, bugs: [] })

export function tradeOf(state: Pick<GameState, 'ext'>): TradeState {
  const raw = state.ext[EXT]
  const out = emptyTrade()
  if (!isRecord(raw)) return out
  if (isRecord(raw.shops)) {
    for (const [id, v] of Object.entries(raw.shops)) {
      if (!isRecord(v) || !int(v.day, 0) || !isRecord(v.sold)) continue
      const sold: Record<string, number> = {}
      for (const [item, n] of Object.entries(v.sold)) if (int(n, 1)) sold[item] = n
      out.shops[id] = { day: v.day, sold }
    }
  }
  if (isRecord(raw.intake)) {
    for (const [id, cats] of Object.entries(raw.intake)) {
      if (!isRecord(cats)) continue
      const m: Record<string, Intake> = {}
      for (const [cat, v] of Object.entries(cats)) if (isRecord(v) && int(v.n, 1) && int(v.day, 0)) m[cat] = { n: v.n, day: v.day }
      if (Object.keys(m).length > 0) out.intake[id] = m
    }
  }
  if (isRecord(raw.bargains)) {
    for (const [id, v] of Object.entries(raw.bargains)) {
      if (isRecord(v) && int(v.day, 0) && num(v.mult, 0.01) && typeof v.method === 'string' && DEGREES_ALL.includes(v.degree as string)) {
        out.bargains[id] = { day: v.day, mult: v.mult, method: v.method, degree: v.degree as Degree }
      }
    }
  }
  if (isRecord(raw.closed)) for (const [id, d] of Object.entries(raw.closed)) if (int(d, 0)) out.closed[id] = d
  if (isRecord(raw.passes)) for (const [id, d] of Object.entries(raw.passes)) if (int(d, 0)) out.passes[id] = d
  if (isRecord(raw.long)) for (const [id, v] of Object.entries(raw.long)) if (isRecord(v) && num(v.pct, 0, 1) && int(v.day, 0)) out.long[id] = { pct: v.pct, day: v.day }
  if (isRecord(raw.laundered)) for (const [id, v] of Object.entries(raw.laundered)) if (isRecord(v) && Number.isSafeInteger(v.week) && int(v.amount, 0)) out.laundered[id] = { week: v.week as number, amount: v.amount as number }
  if (isRecord(raw.deals)) {
    for (const [id, v] of Object.entries(raw.deals)) {
      if (!isRecord(v) || !int(v.day, 0) || !Array.isArray(v.rows)) continue
      const rows: DealRow[] = []
      for (const r of v.rows) {
        // 格式不對的那一筆丟掉
        if (isRecord(r) && typeof r.item === 'string' && r.item !== '' && int(r.off, 0) && (r.off as number) <= 20 && typeof r.title === 'string' && typeof r.line === 'string' && typeof r.sold === 'boolean') {
          rows.push({ item: r.item, off: r.off as number, title: r.title, line: r.line, sold: r.sold })
        }
      }
      if (rows.length > 0) out.deals[id] = { day: v.day as number, rows }
    }
  }
  if (Array.isArray(raw.orders)) {
    for (const r of raw.orders) {
      if (isRecord(r) && isText(r.shop) && isText(r.item) && int(r.qty, 1) && int(r.at, 0) && int(r.due, 0)) out.orders.push({ shop: r.shop, item: r.item, qty: r.qty as number, at: r.at as number, due: r.due as number })
    }
  }
  if (isRecord(raw.reserve)) for (const [id, v] of Object.entries(raw.reserve)) if (isRecord(v) && Number.isSafeInteger(v.week) && typeof v.ok === 'boolean') out.reserve[id] = { week: v.week as number, ok: v.ok }
  if (isRecord(raw.warranty)) for (const [id, n] of Object.entries(raw.warranty)) if (int(n, 1)) out.warranty[id] = n
  if (Array.isArray(raw.bugs)) {
    for (const r of raw.bugs) {
      if (isRecord(r) && isText(r.item) && BUG_KINDS.includes(r.kind as string) && isText(r.shop) && int(r.day, 0)) out.bugs.push({ item: r.item, kind: r.kind as BugRow['kind'], shop: r.shop, day: r.day as number })
    }
  }
  return out
}

/**
 * 把整份狀態寫回去的那一筆變更：過期的紀錄順手清掉（清單每天重抽；殺價與被趕出去只管當天；收購遞減回復到 0 的拿掉），空的欄位不寫，全空就是 null。
 * 所有改 state.ext.trade 的地方都走這裡，不會互相蓋掉。
 */
export function tradeChange(state: Pick<GameState, 'time'>, trade: TradeState, recover: number): Change {
  const today = state.time.day
  const value: Record<string, unknown> = {}
  const shops = Object.fromEntries(Object.entries(trade.shops).filter(([, v]) => v.day === today))
  const intake: Record<string, Record<string, Intake>> = {}
  for (const [shop, cats] of Object.entries(trade.intake)) {
    const kept = Object.fromEntries(Object.entries(cats).filter(([, v]) => v.n - recover * Math.max(0, today - v.day) > 0))
    if (Object.keys(kept).length > 0) intake[shop] = kept
  }
  const bargains = Object.fromEntries(Object.entries(trade.bargains).filter(([, v]) => v.day >= today))
  const closed = Object.fromEntries(Object.entries(trade.closed).filter(([, d]) => d >= today))
  const passes = Object.fromEntries(Object.entries(trade.passes).filter(([, d]) => d >= today))
  const deals = Object.fromEntries(Object.entries(trade.deals).filter(([, v]) => v.day === today && v.rows.length > 0))
  if (Object.keys(passes).length > 0) value.passes = passes
  if (Object.keys(deals).length > 0) value.deals = deals
  if (Object.keys(trade.long).length > 0) value.long = trade.long
  if (Object.keys(trade.laundered).length > 0) value.laundered = trade.laundered
  if (trade.orders.length > 0) value.orders = trade.orders
  if (Object.keys(trade.reserve).length > 0) value.reserve = trade.reserve
  if (Object.keys(trade.warranty).length > 0) value.warranty = trade.warranty
  if (trade.bugs.length > 0) value.bugs = trade.bugs
  if (Object.keys(shops).length > 0) value.shops = shops
  if (Object.keys(intake).length > 0) value.intake = intake
  if (Object.keys(bargains).length > 0) value.bargains = bargains
  if (Object.keys(closed).length > 0) value.closed = closed
  return { op: 'ext', key: EXT, value: Object.keys(value).length > 0 ? value : null }
}

/** 今天這間店每樣東西賣掉了幾個。 */
export function soldToday(state: GameState, shop: string): Record<string, number> {
  const d = tradeOf(state).shops[shop]
  return d && d.day === state.time.day ? d.sold : {}
}

/** 今天這間店的優惠（M7-ai-wiring-c）：不是今天的紀錄當作沒有。 */
export function dealsToday(state: GameState, shop: string): DealRow[] {
  const d = tradeOf(state).deals[shop]
  return d && d.day === state.time.day ? d.rows : []
}

/**
 * 今天這間店這一樣貨的優惠價：一般買價（好感、殺價、區、行情都已經在裡面）×（100 − 折扣）÷ 100 四捨五入，至少 1。
 * 今天沒有這一筆、這樣東西沒有定價是 null；賣掉了也回價錢（賣沒賣掉另外看 dealsToday）。pay 沒給是不加現金晶片那一步的價（月台市的人情價）。
 * 畫面（shopView）與結帳都用它，算法只寫在這裡。
 */
export function dealPrice(k: Kernel, state: GameState, shop: string | ShopEntry, item: string, pay?: Pay | 'favor'): number | null {
  const entry = shopEntry(k, shop)
  if (!entry) return null
  const row = dealsToday(state, entry.id).find((r) => r.item === item)
  if (!row || !priced(itemOf(k, item)) || !shopTypeOf(k, entry)) return null
  const normal = quote(k, state, entry, item, 'buy', pay ? { pay } : {}).price
  const price = Math.max(1, Math.round((normal * (100 - row.off)) / 100))
  // 便宜的貨（3 元打 85 折）四捨五入會回到原價：有打折就至少便宜 1 元（r47 困惑：優惠和架上一樣價），但不低於 1
  return row.off > 0 && normal > 1 ? Math.min(price, normal - 1) : price
}

// ---- 今天的清單 ----

export interface StockRow {
  item: string
  /** 今天上架的數量 */
  total: number
  /** 今天賣掉了幾個 */
  sold: number
  /** 還剩幾個（0 是賣完了，等明天） */
  left: number
}

function stockRange(rules: TradeRules, it: TradeItem): [number, number] {
  if (isCargo(it)) return rules.cargo_stock[Math.min(Math.max(it.grade, 1), 3) - 1]!
  for (const t of it.tags ?? []) if (rules.stock_by_tag[t]) return rules.stock_by_tag[t]!
  // 一件成品一個（TRADE 2 節「裝備每件 1 個」）：武器與護甲照類別的規則（沒寫是 1）；義體成品的 category 是 part，不然會照零件算 2～5 個（M7-small-13）
  if ((it.tags ?? []).includes('product')) return it.category === 'part' ? [1, 1] : (rules.stock_by_category[it.category] ?? [1, 1])
  return rules.stock_by_category[it.category] ?? rules.stock_default
}

/** 店的 brand（牌子 id 或牌子 id 的陣列）→ 牌子的清單；沒寫、或寫得不對（載入時擋了）就是 undefined（不篩）。 */
export function brandList(brand: unknown): string[] | undefined {
  if (isText(brand)) return [brand]
  return Array.isArray(brand) && brand.length > 0 && brand.every(isText) ? (brand as string[]) : undefined
}

/**
 * 設計圖做出的成品進商品池時，比對 catalog 用的類別（M7-small-13；TRADE 2 節）：武器 weapon、護甲 armor、護甲 0 的服裝 clothing（ITEMS 3.3 節）、義體 mech。
 * 只用在比對：成品的 category（productItem：義體是 part）與件數照舊，不然槍店的 `part` 會把義體也列進來。
 */
export function productPoolCategory(bp: Pick<BlueprintEntry, 'kind' | 'armor'>): string {
  return blueprintIsClothing(bp) ? 'clothing' : bp.kind === 'cyberware' ? 'mech' : bp.kind
}

/**
 * 這種店的商品池：照 catalog 比對、不超過 grade_max、有定價的東西（照 id 排好，亂數才穩定）。
 * 物品與「有 stock 的設計圖做出的成品」（productItem：標價是 productPrice）同一套篩選，成品用 productPoolCategory 比對 catalog（M7-small-13；
 * 沒有 stock 的設計圖定不了價，不進池）。不另外看合法性：正規店的「只賣到許可」由 grade_max 擋（暫定，TRADE 2 節）。
 * 貨物只有店寫在 `fixed` 才賣（產地的店；TRADE 4.3），不從池子抽，catalog 寫了 cargo 的除外。設計圖授權（寫了 teaches）另外抽（licenceCandidatesOf）。
 * 家具（trade_category 是 furniture，category 是 misc）只進 catalog 寫了 furniture 的店：扭蛋店收 misc 不會收到床與保險箱。設計圖 `no_shelf: true`（任務結局的限定品）不上架。
 * brand（店的 `brand`，M7-small-14）：店有寫牌子時只收同牌子的——成品比設計圖的 brand，物品比它自己的 `brand` 欄（物品現在沒有這一欄，所以沒有牌子的物品不收）；
 * 店沒寫（undefined）不篩，和以前一樣。
 */
export function candidatesOf(k: Pick<Kernel, 'content'>, type: ShopTypeEntry, brand?: string | readonly string[]): Array<TradeItem & { price: number }> {
  const brands = brandList(brand)
  const items = k.content.list<TradeItem>('item')
    .filter((it): it is TradeItem & { price: number } => priced(it) && it.grade <= type.grade_max && !isLicence(it) && !(isCargo(it) && !type.catalog.includes('cargo')) && !(it.trade_category === 'furniture' && !type.catalog.includes('furniture')) && matches(it, type.catalog) && (brands === undefined || brands.includes((it as { brand?: unknown }).brand as string)))
  const products = (k.content.hasKind('blueprint') ? k.content.list<BlueprintEntry>('blueprint') : [])
    .filter((bp) => bp.grade <= type.grade_max && (bp as { no_shelf?: unknown }).no_shelf !== true && !k.content.has('item', bp.id) && (brands === undefined || brands.includes(bp.brand)))
    .flatMap((bp) => {
      const it = productItem(k, bp.id)
      return priced(it) && matches({ ...it, category: productPoolCategory(bp) as ItemEntry['category'], tags: ['product'] }, type.catalog) ? [it] : []
    })
  return [...items, ...products].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/**
 * 這種店賣的單顆零件（內容種類 part）：catalog 收得到（`part` 全收、`part:<類型>` 只收那一類、`electronics` 收電子的）、不超過 grade_max、沒寫 no_shelf；
 * 店有寫 brand 時只收同牌子的。照 id 排好。和 candidatesOf 分開：七百多顆放進同一個池子會把槍與義體擠下架，所以零件有自己的幾格（part_list）。
 */
export function partCandidatesOf(k: Pick<Kernel, 'content'>, type: ShopTypeEntry, brand?: string | readonly string[]): Array<TradeItem & { price: number }> {
  if (!k.content.hasKind('part')) return []
  const brands = brandList(brand)
  return k.content.list<PartEntry>('part')
    .filter((p) => p.grade <= type.grade_max && (p as { no_shelf?: unknown }).no_shelf !== true && !k.content.has('item', p.id) && (brands === undefined || brands.includes(p.brand)))
    .flatMap((p) => {
      const it = partItem(k, p.id)
      return priced(it) && matches(it, type.catalog) ? [it] : []
    })
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/**
 * 這種店賣的設計圖授權（物品類別 blueprint、寫了 teaches；TRADE 2 節「I～II 的設計圖授權」）：catalog 收得到（`blueprint` 全收、`blueprint:<種類或 doujin>` 只收那些）；
 * 店有寫 brand 時只收同牌子的。和零件一樣自己抽幾張（licence_list_size），不佔原本的貨。
 */
export function licenceCandidatesOf(k: Pick<Kernel, 'content'>, type: ShopTypeEntry, brand?: string | readonly string[]): Array<TradeItem & { price: number }> {
  const brands = brandList(brand)
  return k.content.list<TradeItem>('item')
    .filter((it): it is TradeItem & { price: number } => isLicence(it) && priced(it) && it.grade <= type.grade_max && matches(it, type.catalog) && (brands === undefined || brands.includes((it as { brand?: string }).brand ?? '')))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}
const isLicence = (it: TradeItem): boolean => typeof (it as { teaches?: unknown }).teaches === 'string'

/** 換櫥窗（0ij）：今天是第幾期（每 showcase.days 天一期）；沒有 showcase 是 null。 */
export function windowPeriod(state: Pick<GameState, 'time'>, shop: ShopEntry): number | null {
  return shop.showcase ? Math.floor(state.time.day / shop.showcase.days) : null
}
/** 換櫥窗：這一期輪到上架的限定款（SKIN id；亂數只看存檔種子、店、第幾期）。沒有 showcase 是 undefined。 */
export function windowLimited(state: Pick<GameState, 'rng' | 'time'>, shop: ShopEntry): string | undefined {
  const w = shop.showcase
  if (!w || w.limited.length === 0) return undefined
  const rng = deriveRng({ seed: state.rng.seed, cursor: 0 }, `trade/showcase/${shop.id}`, windowPeriod(state, shop)!)
  return w.limited[rng.int(0, w.limited.length - 1)]
}
/** 換櫥窗：還有幾天換下一期（今天就是新的一期的第一天算 days）。沒有 showcase 是 null。 */
export function windowDaysLeft(state: Pick<GameState, 'time'>, shop: ShopEntry): number | null {
  const p = windowPeriod(state, shop)
  return p === null ? null : (p + 1) * shop.showcase!.days - state.time.day
}

/**
 * 今天這間店的清單（TRADE 第 1、2 節）：亂數只看（存檔種子、店、第幾天），所以同一天看幾次都一樣、隔天重抽。
 * 一般商品從這種店的商品池抽 list_size 種、每種的件數照 stock_*，加上 fixed（沒有定價的不上）。買掉的從今天的紀錄扣，買完了等明天。
 * 店的種類查不到、或商品池是空的（又沒有 fixed）就是空的清單。
 */
export function stockOf(k: Pick<Kernel, 'content'>, state: GameState, shop: string | ShopEntry): StockRow[] {
  const entry = shopEntry(k, shop)
  const type = entry ? shopTypeOf(k, entry) : undefined
  if (!entry || !type) return []
  const rules = tradeRules(k)
  const day = state.time.day
  // 游標固定成 0：清單不受之後擲過幾顆骰影響（只看種子、店、第幾天）
  const rng = deriveRng({ seed: state.rng.seed, cursor: 0 }, `trade/stock/${entry.id}`, day)
  const pool = candidatesOf(k, type, entry.brand)
  const order = pool.map((_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = rng.int(0, i)
    ;[order[i], order[j]] = [order[j]!, order[i]!]
  }
  const want = Math.min(pool.length, rng.int(rules.list_size[0], rules.list_size[1]))
  const picked = order.slice(0, want).map((i) => pool[i]!)
  const chosen = new Map<string, TradeItem & { price: number }>()
  for (const id of entry.fixed ?? []) {
    const it = itemOf(k, id)
    if (priced(it)) chosen.set(id, it)
  }
  for (const id of entry.fixed_products ?? []) {
    const it = productItem(k, id)
    if (priced(it)) chosen.set(id, it)
  }
  for (const id of [...(entry.fixed_constructs ?? []), ...(entry.fixed_skins ?? []), ...(entry.fixed_quickhacks ?? [])]) {
    const it = programItem(k, id)
    if (priced(it)) chosen.set(id, it)
  }
  // 換櫥窗的限定款（0ij）：這一期輪到的那一件
  const limited = windowLimited(state, entry)
  const limitedItem = limited ? programItem(k, limited) : undefined
  if (limited && priced(limitedItem)) chosen.set(limited, limitedItem)
  for (const it of picked) if (!chosen.has(it.id)) chosen.set(it.id, it)
  const sold = soldToday(state, entry.id)
  const goods = [...chosen.values()]
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map((it) => {
      const [lo, hi] = stockRange(rules, it)
      const total = rng.int(lo, hi)
      const n = sold[it.id] ?? 0
      return { item: it.id, total, sold: Math.min(n, total), left: Math.max(0, total - n) }
    })
  // 單顆零件與設計圖授權排在後面，各自抽（另一條亂數：加了它們，原本的貨與件數都不變）
  const draw = (pool: Array<TradeItem & { price: number }>, stream: string, [least, most]: [number, number]): StockRow[] => {
    if (pool.length === 0) return []
    const r = deriveRng({ seed: state.rng.seed, cursor: 0 }, `trade/${stream}/${entry.id}`, day)
    const n = Math.min(pool.length, r.int(least, most))
    for (let i = 0; i < n; i++) {
      const j = r.int(i, pool.length - 1)
      ;[pool[i], pool[j]] = [pool[j]!, pool[i]!]
    }
    return pool.slice(0, n).sort((a, b) => a.grade - b.grade || (a.id < b.id ? -1 : 1)).map((it) => {
      const total = r.int(...stockRange(rules, it))
      const gone = sold[it.id] ?? 0
      return { item: it.id, total, sold: Math.min(gone, total), left: Math.max(0, total - gone) }
    })
  }
  const fresh = (list: Array<TradeItem & { price: number }>) => list.filter((it) => !chosen.has(it.id))
  return [
    ...goods,
    ...draw(fresh(partCandidatesOf(k, type, entry.brand)), 'parts', type.part_list ?? rules.part_list_size),
    ...draw(fresh(licenceCandidatesOf(k, type, entry.brand)), 'licences', rules.licence_list_size),
  ]
}

// ---- 價格與拆解（TRADE 3.2、9） ----

export interface QuoteStep {
  id: 'catalog' | 'shop' | 'district' | 'category' | 'district_state' | 'discount' | 'hostility' | 'ratio' | 'sell_district' | 'decay' | 'sell_bonus' | 'bargain' | 'black_swing' | 'fence' | 'platform' | 'income'
  name: string
  /** 這一步乘多少（目錄價那一步是 1） */
  mult: number
  /** 到這一步為止的數字（每一步四捨五入） */
  value: number
}

export interface Discount {
  /** 後台勢力的好感折的 */
  favor: number
  /** 店主的親密度折的 */
  keeper: number
  /** 合計（夾在上限內） */
  total: number
  /** 沒夾之前的合計 */
  raw: number
  /** 長期折扣談成的幾成（M7-economy-gaps；沒談過就沒有這一格） */
  long?: number
}

export interface Quote {
  item: string
  side: 'buy' | 'sell'
  /** 一個的價錢（最後一步的數字） */
  price: number
  steps: QuoteStep[]
  discount: Discount
}

/** 四捨五入（先消掉浮點的尾巴：108 × 0.9 = 97.2、0.5 往上）。 */
export const round = (x: number): number => Math.round(Number(x.toFixed(6)))

/** 後台勢力的好感折幾成（TRADE 9 的表）。 */
export function favorDiscount(rules: TradeRules, favor: number): number {
  let d = 0
  rules.favor_bands.forEach((from, i) => { if (favor >= from) d = rules.favor_discounts[i] ?? d })
  return d
}

/** 折扣：後台勢力的好感加店主的親密度（每點 0.2%、最多 10%），合計最多 30%；沒有後台勢力或店主就是 0。 */
export function discountOf(k: Pick<Kernel, 'content' | 'meters'>, state: GameState, shop: ShopEntry): Discount {
  const rules = tradeRules(k)
  const favor = shop.backer ? favorDiscount(rules, meterOf(k, state, 'favor', shop.backer)) : 0
  const keeper = shop.owner ? Math.min(rules.keeper_cap, Math.max(0, meterOf(k, state, 'affinity', shop.owner)) * rules.keeper_per_point) : 0
  const long = tradeOf(state).long[shop.id]?.pct ?? 0
  const raw = favor + keeper + long
  return { favor, keeper, raw, total: Math.min(rules.discount_cap, raw), ...(long > 0 ? { long } : {}) }
}

/** 後台勢力對你的敵對值（沒有後台勢力是 0）。 */
export const hostilityOf = (k: Pick<Kernel, 'meters'>, state: GameState, shop: ShopEntry): number => (shop.backer ? meterOf(k, state, 'hostility', shop.backer) : 0)

/** 這個敵對值的加價倍率（規則 hostility_markups，取最後一個達到的；沒有達到的是 1）。 */
export function hostilityMarkup(rules: Pick<TradeRules, 'hostility_markups'>, hostility: number): number {
  let mult = 1
  for (const [at, m] of rules.hostility_markups) if (hostility >= at) mult = m
  return mult
}

/** 這間店所在設施的種類（區域狀態說的「店的種類」，例：black_market；不是 shop_type）。店沒寫 block 或 facility 時是 undefined。 */
export function facilityTypeOf(k: Pick<Kernel, 'content'>, shop: ShopEntry): string | undefined {
  if (!shop.block || !shop.facility) return undefined
  const t = (k.content.get<ContentEntry & { facilities?: Record<string, { type?: unknown } | undefined> }>('block', shop.block)?.facilities?.[shop.facility])?.type
  return typeof t === 'string' ? t : undefined
}

/** 區域狀態讓這間店關門的那一句（DOWNTIME 6.2 節：火拼、抗議、掃蕩）；沒關是 null。只看區域狀態，不看營業時段、資格、敵對值。買賣、洗錢、指路都讀這一句。 */
export function districtShut(k: Kernel, state: GameState, shop: ShopEntry): string | null {
  // 狀態的「種類」是設施種類
  const type = facilityTypeOf(k, shop)
  const s = districtShopClosed(k, state, {
    id: shop.id, district: shop.district, ...(shop.block ? { block: shop.block } : {}), ...(type ? { type } : {}), ...(shop.backer ? { backer: shop.backer } : {}),
  })
  return s ? `${s.name}：${shop.name}今天沒開門。` : null
}

/** 一塊街區的這個設施因為區域狀態沒開的原因（指路、城市地圖）：裡面的店全都被關了才算，一間一句；還有店開著、沒有店是 null。 */
export function facilityShut(k: Kernel, state: GameState, block: string, marker: string): string | null {
  const why = shopsAt(k, block, marker).map((s) => districtShut(k, state, s))
  return why.length > 0 && why.every((w) => w !== null) ? why.join('') : null
}

const districtMult = (k: Pick<Kernel, 'content'>, shop: ShopEntry): number => {
  const m = k.content.get<ContentEntry & { price_mult?: unknown }>('district', shop.district)?.price_mult
  return typeof m === 'number' && Number.isFinite(m) && m > 0 ? m : 1
}

// ---- 貿易類別、行情、貨物（TRADE 4.1～4.3） ----

/** 物品屬於哪一個貿易類別：寫了 trade_category 就照寫的；否則先看標籤、再看類別（規則 category_by_tag、category_by_category），都沒對上是 category_default。 */
export function tradeCategoryOf(k: Pick<Kernel, 'content'>, it: TradeItem): string {
  if (typeof it.trade_category === 'string' && it.trade_category) return it.trade_category
  const rules = tradeRules(k)
  for (const t of it.tags ?? []) if (rules.category_by_tag[t]) return rules.category_by_tag[t]!
  return rules.category_by_category[it.category] ?? rules.category_default
}

export const categoryName = (k: Pick<Kernel, 'content'>, id: string): string => tradeRules(k).categories[id] ?? id

/** 貨物（TRADE 4.3）：寫了 cargo: true，或物品的類別就是 cargo。 */
export const isCargo = (it: TradeItem): boolean => it.cargo === true || it.category === 'cargo'

/** 這一區的行情表（沒寫的是空的）：只留貿易類別查得到、倍率是正數的。 */
export function marketOf(k: Pick<Kernel, 'content'>, district: string | undefined): Record<string, number> {
  const raw = district ? k.content.get<ContentEntry & { market?: unknown }>('district', district)?.market : undefined
  const out: Record<string, number> = {}
  if (!isRecord(raw)) return out
  for (const [cat, m] of Object.entries(raw)) if (typeof m === 'number' && Number.isFinite(m) && m > 0) out[cat] = m
  return out
}

/** 一個行情值換成實際的倍率：整體幅度（market_scale）之後夾在 market_min～market_max（預設 0.5～2.5）。 */
export function clampMarket(rules: Pick<TradeRules, 'market_scale' | 'market_min' | 'market_max'>, m: number): number {
  const v = 1 + (m - 1) * rules.market_scale
  return Number(Math.min(rules.market_max, Math.max(rules.market_min, v)).toFixed(6))
}

/** 只夾、不套 market_scale：行情與區域狀態合起來的上下限（market_min～market_max）。 */
const clampTotal = (rules: Pick<TradeRules, 'market_min' | 'market_max'>, v: number): number => Number(Math.min(rules.market_max, Math.max(rules.market_min, v)).toFixed(6))

/** 這一區這個貿易類別的行情倍率（沒寫是 1）。區域狀態（DOWNTIME 第 6 節）的倍率是報價的另一步（district_state），不在這裡。 */
export function marketMult(k: Pick<Kernel, 'content'>, district: string | undefined, category: string): number {
  const m = marketOf(k, district)[category]
  return m === undefined ? 1 : clampMarket(tradeRules(k), m)
}

/**
 * 類別的行情（TRADE 4.2）：這間店所在的區、這個物品的貿易類別的行情倍率，夾在 0.5～2.5；買與賣都乘。
 * 區域狀態的倍率（斷貨、拋售……）不算在這裡：報價的下一步 district_state 另外算（合起來再夾一次）。
 */
export function categoryMult(k: Pick<Kernel, 'content'>, _state: GameState, shop: ShopEntry, item: TradeItem): number {
  return marketMult(k, shop.district, tradeCategoryOf(k, item))
}

// ---- 收購遞減（TRADE 3.2） ----

/** 今天這間店這個貿易類別已經累計收了幾件：記下來的件數，扣掉過了幾天 × 每天回復的件數。 */
export function intakeCount(k: Pick<Kernel, 'content'>, state: GameState, shop: string, category: string): number {
  const rec = tradeOf(state).intake[shop]?.[category]
  if (!rec) return 0
  return Math.max(0, rec.n - tradeRules(k).decay_recover * Math.max(0, state.time.day - rec.day))
}

/** 已經收了 taken 件之後，再收一件的倍率：1 − 每件的折數 × taken，最多折 decay_max。 */
export function decayMult(rules: Pick<TradeRules, 'decay_step' | 'decay_max'>, taken: number): number {
  return Number((1 - Math.min(rules.decay_max, rules.decay_step * Math.max(0, taken))).toFixed(6))
}

// ---- 今天的殺價、被趕出去 ----

/** 今天這間店整車殺過的價；沒殺過是 null。 */
export function bargainToday(state: GameState, shop: string): BargainRec | null {
  const b = tradeOf(state).bargains[shop]
  return b && b.day === state.time.day ? b : null
}

/** 今天因為施壓大失敗被這間店趕出來了嗎。 */
export const closedToday = (state: GameState, shop: string): boolean => tradeOf(state).closed[shop] === state.time.day

// ---- 黑市（M7-economy-gaps；TRADE 第 6 節） ----

/** 這一天這間黑市這樣東西的浮動倍率：1 ± fluctuate，亂數只看（存檔種子、店、第幾天、物品）。 */
export function swingMult(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'rng' | 'time'>, shop: ShopEntry, item: string): number {
  const f = tradeRules(k).black.fluctuate
  if (f <= 0) return 1
  const u = deriveRng({ seed: state.rng.seed, cursor: 0 }, `trade/swing/${shop.id}/${item}`, state.time.day).next()
  return Number((1 + (u * 2 - 1) * f).toFixed(6))
}

/** 黑市收贓收的東西：違禁品、有授權鎖的戰利品（data.locked）、別人登記過的東西（data.registered_to）、剛拆下來的義體（data.fresh_cut）。data 是賣的那一疊的資料。 */
export function fenceable(it: Pick<TradeItem, 'legal'>, data?: unknown): boolean {
  if (it.legal === 'banned') return true
  if (!isRecord(data)) return false
  return data.locked === true || isText(data.registered_to) || data.fresh_cut === true
}

/** 這一件賣給這間店是不是收贓（黑市才有；收購比例 fence_ratio，不看一般的 buys 與收購遞減）。 */
export function isFenced(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'inventory'>, shop: ShopEntry, item: string, uid?: string): boolean {
  if (shopTypeOf(k, shop)?.black !== true) return false
  const it = goodsOf(k, state, item, 'sell', uid)
  return !!it && fenceable(it, uid !== undefined ? findByUid(state.inventory, item, uid)?.data : undefined)
}

export interface QuoteOpts {
  /** 買：用什麼付（月台市的現金晶片多一步 platform；沒給或付人情不加） */
  pay?: 'cash' | 'cred' | 'favor'
  /** 收購：這一車裡同一個貿易類別已經先賣掉幾件（照順序遞減；沒給是 0） */
  taken?: number
  /** 收購：賣的是背包裡帶記號的那一件（成品；data.uid）時指名，價錢才看得到它的零件 */
  uid?: string
}

/**
 * 一個東西在這間店的價錢與拆解（TRADE 3.2）。
 *   買：目錄價 → 店家倍率 → 區倍率 → 類別的行情 → 區域狀態 → 折扣 → 敵對值的加價 →（今天殺過價才有）殺價的倍率
 *   賣：目錄價 → 收購比例（貨物 90%）→ 收購的區倍率（1 + (區倍率 − 1) × 0.25）→ 類別的行情 → 區域狀態 →（收過同類才有）收購遞減 → 折扣加成（1 + 折扣 ÷ 2）→（今天殺過價才有）殺價的倍率的倒數
 * 區域狀態（DOWNTIME 6.2 節、TRADE 4.2 節）：這間店所在的區與街區現在對上的每個狀態的倍率相乘；沒有就不加這一步。
 * 這一步的倍率 ＝ 夾在 market_min～market_max 的（類別的行情 × 狀態的倍率）÷ 類別的行情：行情與狀態合起來仍不出上下限。
 * 每一步四捨五入。沒有定價的東西、店的種類查不到丟錯（呼叫的人要先確認）。
 * 收購遞減回傳的是「再收一件」的價錢：這間店這個類別已經累計收的件數（含回復）加上 opts.taken。
 */
export function quote(k: Kernel, state: GameState, shop: string | ShopEntry, item: string, side: 'buy' | 'sell', opts: QuoteOpts = {}): Quote {
  const entry = shopEntry(k, shop)
  if (!entry) throw new Error(`沒有 ${String(shop)} 這間店`)
  const type = shopTypeOf(k, entry)
  if (!type) throw new Error(`${entry.id}：查不到店的種類 ${entry.type}`)
  const it = goodsOf(k, state, item, side, opts.uid)
  if (!priced(it)) throw new Error(`${item} 沒有定價`)
  const rules = tradeRules(k)
  const discount = discountOf(k, state, entry)
  const steps: QuoteStep[] = [{ id: 'catalog', name: '目錄價', mult: 1, value: it.price }]
  let v = it.price
  const push = (id: QuoteStep['id'], name: string, mult: number): void => {
    v = round(v * mult)
    steps.push({ id, name, mult, value: v })
  }
  const area = districtMult(k, entry)
  const cat = categoryMult(k, state, entry, it)
  const bargain = bargainToday(state, entry.id)
  // 區域狀態的「店的種類」是設施種類（店沒寫 block 或 facility 時沒有）；二手是賣的那一疊的 data.state
  const facilityType = facilityTypeOf(k, entry)
  const stackData = side === 'sell' && opts.uid !== undefined ? findByUid(state.inventory, item, opts.uid)?.data : undefined
  const usedData = isRecord(stackData) ? stackData.state : undefined
  /** 類別的行情之後的區域狀態（DOWNTIME 6.2 節）：每個對上的狀態相乘，合起來連同行情夾在上下限內；沒有對上的就沒有這一步。 */
  const pushDistrictState = (): void => {
    const rows = districtPriceMults(k, state, { district: entry.district, ...(entry.block ? { block: entry.block } : {}) }, {
      category: tradeCategoryOf(k, it), ...(it.legal !== undefined ? { legal: it.legal } : {}), item_category: it.category, tags: it.tags ?? [],
      used: side === 'sell' && usedData === 'used',
      ...(facilityType !== undefined ? { shop_type: facilityType } : {}),
    })
    const ds = rows.reduce((m, r) => m * r.mult, 1)
    if (rows.length === 0 || ds === 1) return
    push('district_state', `區域狀態：${rows.map((r) => r.state.name).join('、')}`, Number((clampTotal(rules, cat * ds) / cat).toFixed(6)))
  }
  const black = type.black === true
  const swing = black ? swingMult(k, state, entry, item) : 1
  const pushSwing = (): void => { if (swing !== 1) push('black_swing', '黑市浮動', swing) }
  const fenced = side === 'sell' && black && fenceable(it, stackData)
  if (side === 'buy') {
    // 貨物是整箱批發：黑市不加自己的倍率（1.3 會把跑違禁品的差價吃光；TRADE 4.3）
    push('shop', '店家倍率', isCargo(it) && black ? 1 : type.shop_mult)
    push('district', '區倍率', area)
    push('category', '類別的行情', cat)
    pushDistrictState()
    pushSwing()
    if (type.platform === true && opts.pay === 'cash') push('platform', '現金晶片加價', rules.platform.cash_mult)
    push('discount', '折扣', 1 - discount.total)
    push('hostility', '敵對值的加價', hostilityMarkup(rules, hostilityOf(k, state, entry)))
    if (bargain) push('bargain', '殺價', bargain.mult)
  } else if (fenced) {
    push('fence', '收贓', rules.black.fence_ratio)
    pushSwing()
    if (bargain) push('bargain', '殺價', Number((1 / bargain.mult).toFixed(6)))
  } else {
    push('ratio', '收購比例', isCargo(it) ? rules.cargo_ratio : rules.buy_ratio)
    push('sell_district', '收購的區倍率', 1 + (area - 1) * rules.sell_area_slope)
    push('category', '類別的行情', cat)
    pushDistrictState()
    pushSwing()
    const decay = decayMult(rules, intakeCount(k, state, entry.id, tradeCategoryOf(k, it)) + Math.max(0, opts.taken ?? 0))
    if (decay < 1) push('decay', '收購遞減', decay)
    push('sell_bonus', '折扣加成', 1 + discount.total / 2)
    if (bargain) push('bargain', '殺價', Number((1 / bargain.mult).toFixed(6)))
  }
  // 收入加成（M7-perk-stats；CHARACTER 5.2 節「某個場合的收入 +15%」）：賣東西是主角的收入，場合是 trade、這間店的設施種類、黑市的店另加 black_market
  // （黑市熟客、黑市門路；這一項看隊上最高的一個）。合計不是 0 才有這一步，最後乘（殺價之後）
  if (side === 'sell') {
    const m = incomeMult(crewIncome(k), state, state.pc, ['trade', facilityType, black ? 'black_market' : undefined])
    if (m !== 1) push('income', '收入加成', Number(m.toFixed(6)))
  }
  return { item, side, price: v, steps, discount }
}

/**
 * 這種貨在這一區買了轉手賣給這間店就有賺嗎（TRADE 4.3）：有的話店家不收，要搬到別的區。看同一區固定進這種貨的店今天的買價；
 * 黑市的價錢每天浮動，囤一天就能賺，所以黑市進的貨在同一區一律不收。買價比較高的（賣了是虧的）照收。
 */
export function cargoResale(k: Kernel, state: GameState, shop: ShopEntry, item: string): boolean {
  const here = k.content.list<ShopEntry>(SHOP_KIND).filter((s) => s.district === shop.district && (s.fixed ?? []).includes(item))
  if (here.length === 0) return false
  const back = quote(k, state, shop, item, 'sell').price
  return here.some((s) => shopTypeOf(k, s)?.black === true || quote(k, state, s, item, 'buy').price < back)
}

/** 黑市收入的加成（黑市門路）看隊上最高的一個，不加總（使用者 2026-12-28；G13）；別的場合照問的那個人。給 incomeMult 用的讀法。 */
const BLACK_INCOME = 'income_pct.black_market'
const crewIncome = (k: Pick<Kernel, 'stats'>): Pick<Kernel['stats'], 'stat' | 'hasStat'> => ({
  hasStat: (id) => k.stats.hasStat(id),
  stat: (state, actor, id) => {
    const mine = k.stats.stat(state, actor, id)
    if (id !== BLACK_INCOME) return mine
    return state.party.reduce((best, mate) => {
      const v = mate !== actor && Object.hasOwn(state.actors, mate) ? k.stats.stat(state, mate, id) : 0
      return v > 0 ? Math.max(best, v) : best
    }, mine)
  },
})

// ---- 身上的東西 ----

/** 背包裡沒有實例資料的那幾疊一共有幾個（賣只賣這些：核心的 item 變更先拿沒有實例資料的，不會拿錯那一件）。 */
export function plainCount(state: GameState, item: string): number {
  return state.inventory.reduce((n: number, s: ItemStack) => (s.id === item && !s.data ? n + s.qty : n), 0)
}

/** 有穿著格的人：隊員、主角，與所有留在名冊上的角色（夥伴不在隊上、留在別處時，身上的東西一樣不能賣；0i8，和 home 的 stash 一致） */
function wearers(state: GameState): Set<ActorId> {
  return new Set<ActorId>([...state.party, ...(state.pc ? [state.pc] : []), ...Object.keys(state.actors)])
}

/**
 * 身上穿著、戴著、帶著的這個物品有幾件：讀每個隊員 actor.ext.gear 的 worn／acc／carry（gear 功能的資料格式，和 actor.ext.identity 一樣是共用的慣例，
 * 這裡只認格式、不 import）。
 */
export function wornCount(state: GameState, item: string): number {
  let n = 0
  for (const id of wearers(state)) {
    const gear = state.actors[id]?.ext.gear
    if (!isRecord(gear)) continue
    for (const group of ['worn', 'acc', 'carry'] as const) {
      const slots = gear[group]
      if (isRecord(slots)) for (const v of Object.values(slots)) if (v === item) n++
    }
  }
  // 構裝裝在甲板的槽上時還是背包裡的那一疊（deck 功能的 actor.ext.deck.slots；同樣只認格式）：裝著的不算備用，賣不掉（0ip-B）
  for (const id of wearers(state)) {
    const deck = state.actors[id]?.ext.deck
    if (isRecord(deck) && Array.isArray(deck.slots)) for (const v of deck.slots) if (v === item) n++
  }
  return n
}

/** 這一件（帶實例資料的成品或零件，背包裡 data.uid）正穿著、戴著或帶著嗎：同樣讀每個隊員 actor.ext.gear 的 worn／acc／carry，值是 uid。 */
export function wornUid(state: GameState, uid: string): boolean {
  for (const id of wearers(state)) {
    const gear = state.actors[id]?.ext.gear
    if (!isRecord(gear)) continue
    for (const group of ['worn', 'acc', 'carry'] as const) {
      const slots = gear[group]
      if (isRecord(slots) && Object.values(slots).includes(uid)) return true
    }
  }
  return false
}

/** 主角的身分（actor.ext.identity.class；沒寫就是市民）。 */
export function identityClass(state: GameState): string {
  const raw = state.pc ? state.actors[state.pc]?.ext.identity : undefined
  return isRecord(raw) && typeof raw.class === 'string' ? raw.class : 'citizen'
}
