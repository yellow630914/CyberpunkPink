// L6 功能：交易（商店、今天的清單、價格與拆解、購物車與結帳、兩種錢；TRADE 第 1、2、3（3.1～3.3）、7、9、11、12 節；LIFE 1.1 節；UI 3.8 節；
// dev/adr/0016 第三節；dev/work/M2-trade.md）。
//
// 每間店每天一張清單（亂數只看存檔種子、店、第幾天）；價格是一步一步的拆解；買與賣同一台購物車一次結；
// 買到的東西真的進引擎的背包。
// 區與區的行情、貨物、收購遞減、殺價（TRADE 3.2、4.1～4.3、第 5 節；dev/work/M2-market.md）：行情是區的資料 district.market、貿易類別沒寫的照物品推；
// 貨物收購 90%；同一間店同一個類別每多收一件 −3%（最多 −50%、每天回復 5 件）；殺價是主動行動 bargain（資料寫 owner: 'trade'）。
// 構裝與 SKIN 上架（0ct 後續）：shop.fixed_constructs、fixed_skins（內容種類 construct、skin；價錢是它們自己的 price，只買不收，model.ts 的 programItem）；
// 店的營業時段 shop.open { time?, weekday? }（shopOpenNow；不在時段內 shopBlock 說原因）。
// 組裝的成品（M4-craft）：背包裡 id 是設計圖、data 是核心 ProductData 的一疊，在這裡當成一個物品看（model.ts 的 productItem）：店買進時照零件的目錄價合計
// （TRADE 8.3 節：收購成品時只算零件，不算組裝的那兩成與型係數；二手、品質照核心的係數）乘收購比例等一串倍率，賣的時候要指名 uid；全生體的成品不收；
// 貨架上可以固定放成品（shop.fixed_products：設計圖加它的原廠組合，標價是核心的 productPrice），買到的那一疊帶完整的 ProductData 與自己的 uid（pr<流水號>）。
// 授權鎖（0es、0ie；license.ts）：買帶授權鎖的成品一律照售價買下；問掛點 trade.license（cyberware 回答）買到的那一件要掛什麼鎖，結帳時寫進買到的那一件的 data.lock（沒有買法的選擇）。
// M7-economy-gaps 接上：黑市（shop_type.black：進出要街頭信譽與後台勢力好感、請中間人帶路 escortDraft、看得到的貨看信譽、每天 ±30% 浮動 black_swing、收贓 fence；black.ts、model.ts）、
// 洗錢（launderDraft；trade_rule.launder 的據點）、長期折扣（negotiateLong；discountOf 多 long）、月台市集（shop_type.platform：付人情 Cart.pay: 'favor' 與 Cart.favors、現金晶片 ×1.5 的 platform 一步、不收帳戶與東西）。
// M7-ai-wiring-c 接上：AI 的今天優惠（deals.ts：填表 flavor_shop，候選的挑貨、打折、一句話；ShopView.deals、dealPrice、購物車的 deal: true）。
// 這個功能不做：二手與同人與鑑定、服務（3.4）、以物易物（使用者取消）、黑市的後門與追蹤器、挑毛病（M2 沒有二手件）、殺價的出價、區域狀態之外的稽查事件。
//
// 接上核心的地方：
//   內容  shop_type、shop、trade_rule（id: default，蓋掉內建的數字；格式見 model.ts）；多讀的欄位：item.price、item.trade_category、item.cargo、item.no_sell、district.market；
//         action_kind 裡 owner 是 trade 的那一筆（bargain）
//   讀的  meterOf：favor、hostility（後台勢力）、affinity（店主）、fame（這一區）；k.conditions：has_favor、tendency_tag（沒有人註冊，那一種殺法就不列）；
//         district.price_mult；actor.ext.identity；actor.ext.gear（身上穿著的不能賣，只認格式）
//   效果  bargain：{ shop, method, degree }（殺價的結果，只收表裡的四種）
//   格子  usesOf：人站在對得到店的設施上，列「進店」（後台勢力不做你的生意時灰掉並寫原因）
//   狀態  state.ext.trade：今天每間店賣掉了幾個、收購遞減的累計件數、今天殺過價的倍率、被趕出去的店（只經由結帳與殺價的報告裡的 ext 變更寫）
// 報告：trade.checkout（kind deal；帳戶與現金分開記）；殺價是 bargain（kind action，走主動行動自己的報告）。
// 對外：stockOf、quote、shopView、checkout、planCheckout、buyBlock、sellBlock、payBlock、shopBlock、shopsAt；
//       tradeCategoryOf、marketMult、routesHint、bargainDc、bargainBlock、bargainView、bargainInput、bargainByFavor。

import type { ContentEntry, Feature, GameState, GridUse, Kernel } from '../../core'
import { ContentError, isRecord } from '../../core'
import { registerBargainEffect, registerBargainKind } from './bargain'
import { registerDeals } from './deals'
import { shopBlock } from './checkout'
import { deliverDraft } from './extras'
import type { ShopEntry, ShopTypeEntry, TradeItem } from './model'
import { CONSTRUCT_KIND, OWNER, QUICKHACK_KIND, RULE_KIND, SHOP_KIND, SHOP_TYPE_KIND, SKIN_KIND, productItem, ruleProblems, shopProblems, shopTypeProblems, shopsAt, tradeRules, facilityShut } from './model'

export {
  BARGAIN_EFFECT, BARGAIN_KIND, BARGAIN_METHODS, LONG_ACTION, METHOD_IDS, bargainBlock, bargainByFavor, bargainDc, bargainInput, bargainOutcome, bargainView, longBlock, longDc, negotiateLong, routesHint, temperOf,
} from './bargain'
export {
  ESCORT_ACTION, LAUNDER_ACTION, blackAccess, blackBlock, blackVisible, escortBlock, escortDraft, launderBlock, launderDraft, launderRows, launderedThisWeek,
} from './black'
export type { BlackAccess, LaunderOpts, LaunderRow } from './black'
export type { BargainInput, BargainMethod, BargainOption, BargainOutcome, BargainView, RouteRow, RoutesHint } from './bargain'
export { DEALS_FORM, DEALS_MAX, DEAL_CANDIDATES, DEAL_OFF_MAX, dealCandidates } from './deals'
export { buyBlock, checkout, dealBlock, favorPayBlock, payBlock, planCheckout, refuseReason, sellBlock, sellPrices, shopBlock } from './checkout'
export type { Cart, CartLine, CartPay, CheckoutPlan, PricedLine } from './checkout'
export {
  DEFAULT_TRADE_CATEGORIES, DEFAULT_TRADE_RULES, PAY_NAME, bargainToday, candidatesOf, categoryMult, categoryName, clampMarket, closedToday, dealPrice, dealsToday, decayMult, discountOf, districtShut, facilityShut, favorDiscount,
  comesWithOf, fenceable, goodsOf, hostilityMarkup, intakeCount, isFenced, isCargo, isProductId, marketMult, marketOf, matches, plainCount, productItem, productPoolCategory, productSellBase, programItem, quote, round, shopHoursText, shopOpenNow, soldToday, stockOf, swingMult, tradeCategoryOf, tradeOf, tradeRules, windowDaysLeft, windowLimited, windowPeriod, wornCount, wornUid,
} from './model'
export type { BargainRec, BugRow, OrderRow, ReserveRec, DealRow, BlackRules, Discount, Intake, LaunderRec, LaunderSite, LongRec, LongRules, Pay, PlatformRules, Quote, QuoteOpts, QuoteStep, ShopEntry, ShopTypeEntry, StockRow, TradeItem, TradeRules, TradeState } from './model'
export { localOffer } from './offer'
export type { LocalOffer } from './offer'
export { sellHere, shopView } from './view'
export type { DealView, SellHere, SellRow, ShelfRow, ShopView } from './view'
export { licenseFee, licenseLock } from './license'
export {
  DELIVER_ACTION, RESERVE_ACTION, bugRolls, deliverDraft, dueOf, hasPermit, pendingOrders, permitBlock, requiresBlock, reserveAskBlock, reserveBlock, reserveState, warrantyOf, weekOf,
} from './extras'
export type { ReserveState } from './extras'
export { reserveBlockNow, reserveDraft } from './reserve'

export { brandList, shopProblems, shopsAt } from './model'

export const tradeFeature: Feature = {
  id: OWNER,
  install(k: Kernel) {
    // 交易的報告走任務鏈 trade（設定 trade_text 關掉時不寫正文，那是鏈的事；M7-chains-a）
    k.chainRoutes.route({ action: 'trade.*', chain: 'trade', owner: OWNER })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })
    k.content.defineKind<ShopTypeEntry>({ kind: SHOP_TYPE_KIND, owner: OWNER, overridable: true, validate: shopTypeProblems })
    k.content.defineKind<ShopEntry>({
      kind: SHOP_KIND, owner: OWNER, validate: shopProblems,
      refs: (e) => [
        [SHOP_TYPE_KIND, e.type], ['district', e.district],
        ...(e.block !== undefined ? [['block', e.block] as [string, string]] : []),
        ...(e.owner !== undefined ? [['npc', e.owner] as [string, string]] : []),
        ...(e.backer !== undefined ? [['faction', e.backer] as [string, string]] : []),
        ...(e.fixed ?? []).map((i): [string, string] => ['item', i]),
        ...(e.fixed_products ?? []).map((i): [string, string] => ['blueprint', i]),
        ...(e.fixed_constructs ?? []).map((i): [string, string] => [CONSTRUCT_KIND, i]),
        ...(e.fixed_skins ?? []).map((i): [string, string] => [SKIN_KIND, i]),
        ...(e.fixed_quickhacks ?? []).map((i): [string, string] => [QUICKHACK_KIND, i]),
        ...(e.showcase?.limited ?? []).map((i): [string, string] => [SKIN_KIND, i]),
      ],
    })

    // ---- 站在設施上：列「進店」 ----
    // 只有人「在這一間」（location.facility 就是這個標記）才列：站在有小地圖的門（街上的 F）上不列；店裡由核心轉過來的那一次 location.facility 就是它（0r）
    k.grid.usesOf(OWNER, (ctx, marker): GridUse[] =>
      ctx.state.location.facility !== marker.id ? [] : shopsAt(ctx.k, ctx.state.location.block, marker.id).map((s) => ({ id: `trade.shop:${s.id}`, name: `進店：${s.name}`, block: shopBlock(ctx.k as Kernel, ctx.state, s) })))

    // ---- 進門（掛點 world.enter_facility，world 宣告；不 import world，照名字掛）：區域狀態（火拼、抗議、掃蕩）讓裡面的店全關了，門也進不去 ----
    ;(k.hooks.on as unknown as (name: string, owner: string, fn: (p: { state: GameState; block: string; facility: string }) => string | undefined) => void).call(
      k.hooks, 'world.enter_facility', OWNER, ({ state, block, facility }) => facilityShut(k, state, block, facility) ?? undefined)

    // ---- 殺價的結果（效果 bargain；行動種類 bargain 在 ready 照資料註冊）----
    registerBargainEffect(k)

    // ---- 今天的優惠（AI 的填表 flavor_shop；M7-ai-wiring-c）----
    registerDeals(k)

    // ---- 訂做的東西到了（shop.order_days；0ij）：到了交貨時間自動進背包，一份 trade.deliver（順序 19：later 18 之後、導演 20 之前）----
    k.hooks.on('time.passed', OWNER, ({ state, to }) => {
      const draft = deliverDraft(k, state, to)
      return draft ? [draft] : undefined
    }, 19)
  },

  ready(k: Kernel) {
    // 設施的標記要真的在那一塊街區上（block 是 world 的內容種類；沒有裝世界、查不到的不檢查：引用的檢查另外會講）
    const problems: string[] = []
    for (const s of k.content.list<ShopEntry>(SHOP_KIND)) {
      if (s.block === undefined) continue
      const b = k.content.get<ContentEntry & { district?: unknown; facilities?: Record<string, unknown> }>('block', s.block)
      if (!b) continue
      if (b.district !== undefined && b.district !== s.district) problems.push(`shop/${s.id}：district 是 ${s.district}，可是街區 ${s.block} 在 ${String(b.district)}`)
      if (s.facility !== undefined && !(b.facilities && s.facility in b.facilities)) problems.push(`shop/${s.id}：街區 ${s.block} 沒有 ${s.facility} 這個設施`)
    }
    // 進門的條件（shop.requires；0ij）：照核心條件的格式檢查（種類不存在、欄位多寫都算錯）
    for (const s of k.content.list<ShopEntry>(SHOP_KIND)) {
      if (s.requires === undefined) continue
      const list = Array.isArray(s.requires) ? s.requires : [s.requires]
      list.forEach((c, i) => { for (const m of k.conditions.validate(c, `requires[${i}]`)) problems.push(`shop/${s.id}：${m}`) })
    }
    // 貨架上固定放的成品要有原廠組合（stock），不然定不了價（M4-craft）
    for (const s of k.content.list<ShopEntry>(SHOP_KIND)) {
      for (const id of s.fixed_products ?? []) {
        if (k.content.has('blueprint', id) && !productItem(k, id)) problems.push(`shop/${s.id}：fixed_products 的設計圖 ${id} 沒有原廠組合（stock），定不了價`)
      }
    }

    // 行情與貿易類別（M2-market）：區的 market 是 { 貿易類別: 倍率 }（倍率是正數；太大太小在報價時夾，不算錯）；物品寫的 trade_category 要查得到、cargo 是布林值
    const cats = tradeRules(k).categories
    for (const d of k.content.list<ContentEntry & { market?: unknown }>('district')) {
      if (d.market === undefined) continue
      if (!isRecord(d.market)) { problems.push(`district/${d.id}：market 要是 { 貿易類別: 倍率 }`); continue }
      for (const [cat, m] of Object.entries(d.market)) {
        if (!(cat in cats)) problems.push(`district/${d.id}：market 的 ${cat} 不是貿易類別（${Object.keys(cats).join('、')}）`)
        if (!(typeof m === 'number' && Number.isFinite(m) && m > 0)) problems.push(`district/${d.id}：market.${cat} 要是大於 0 的倍率`)
      }
    }
    for (const it of k.content.list<TradeItem>('item')) {
      if (it.trade_category !== undefined && !(typeof it.trade_category === 'string' && it.trade_category in cats)) problems.push(`item/${it.id}：trade_category ${String(it.trade_category)} 不是貿易類別（${Object.keys(cats).join('、')}）`)
      if (it.cargo !== undefined && typeof it.cargo !== 'boolean') problems.push(`item/${it.id}：cargo 要是 true 或 false`)
      // 買了附送的東西（comes_with；0kn-D2）：不空的 id 陣列、每個都查得到、不附送自己
      if (it.comes_with !== undefined) {
        if (!Array.isArray(it.comes_with) || it.comes_with.length === 0 || !it.comes_with.every((x) => typeof x === 'string' && x !== '')) problems.push(`item/${it.id}：comes_with 要是物品 id 的陣列（買了一起送的東西；不能是空的）`)
        else for (const w of it.comes_with) {
          if (w === it.id) problems.push(`item/${it.id}：comes_with 不能附送自己`)
          else if (!k.content.has('item', w)) problems.push(`item/${it.id}：comes_with 的 ${w} 不是物品`)
        }
      }
    }
    if (problems.length > 0) throw new ContentError(problems)

    // 資料裡 owner 是 trade 的行動種類（殺價）
    registerBargainKind(k)
  },
}
