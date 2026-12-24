// L6 功能 trade 的黑市與洗錢（M7-economy-gaps；TRADE 第 6 節、第 7 節）。
//   進出（6.2）：shop_type.black 的店要「街頭信譽 ≥ black.rep_min 階（熟面孔）」而且「後台勢力好感 ≥ black.favor_min」（沒有後台勢力不看）；
//     請中間人帶路（escortDraft）：用掉一個欠你的小人情（black.escort.size），當天進得去一次（state.ext.trade.passes[店] = 今天；不看信譽與好感）。
//   看得到什麼（6.2 的表）：熟面孔看 III 級以內（與違禁的消耗品）；有號再多看 IV 級的一部分（black.named_share，依存檔種子、店、第幾天、物品固定亂數）；搶手以上全部。
//     看不到的東西不上架（stockOf 的結果不變；shopView 不列、buyBlock 擋）。帶路進來的人照 rep_min 那一階看。
//   洗錢（7）：launderBlock／launderDraft。據點是 trade_rule.launder 的一筆（站在 shop.launder 是它的店的設施上，或 own_shop 的據點站在自己的店裡）；
//     營業時間、星期、勢力好感；方向 to: 'cred'（現金晶片換成帳上的錢）或 'cash'；抽成 fee；每週上限 cap（記 state.ext.trade.laundered，換週歸零）。
// 讀別人的只經由量表（rep、favor）、條件（has_favor、at_own_shop）、核心的 REP_TIERS。不 import 別的功能。

import type { Change, Condition, ContentEntry, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, REP_TIERS, REP_TIER_NAME, clone, districtShopClosed, formatAmount, meterOf, repTierOf, toMinutes, weekdayOf, weeklyRule } from '../../core'
import type { LaunderSite, ShopEntry, TradeItem } from './model'
import { facilityTypeOf, round, shopEntry, shopTypeOf, shopsAt, tradeChange, tradeOf, tradeRules } from './model'

export const ESCORT_ACTION = 'trade.escort'
export const LAUNDER_ACTION = 'trade.launder'

const hasCondition = (k: Pick<Kernel, 'conditions'>, kind: string): boolean => k.conditions.kinds().includes(kind)
const nameOfFaction = (k: Pick<Kernel, 'content'>, id: string): string => {
  const f = k.content.get<ContentEntry & { short?: string; name?: string }>('faction', id)
  return f?.short ?? f?.name ?? id
}
const tierName = (tier: number): string => REP_TIER_NAME[REP_TIERS[Math.max(0, Math.min(REP_TIERS.length - 1, tier))]!]

// ---- 進出 ----

export interface BlackAccess {
  ok: boolean
  /** 進不去的原因（一句）；進得去是 null */
  reason: string | null
  /** 街頭信譽的階（0～5）；今天有人帶時至少是 rep_min 那一階 */
  tier: number
  via: 'rep' | 'pass' | null
}

/** 街頭信譽的階；量表沒有人定義是 0。 */
const repTier = (k: Kernel, state: GameState): number => (k.meters.has('rep') ? repTierOf(meterOf(k, state, 'rep')) : 0)

/** 這間店進不進得去；不是黑市是 null。 */
export function blackAccess(k: Kernel, state: GameState, shop: string | ShopEntry): BlackAccess | null {
  const entry = shopEntry(k, shop)
  const type = entry ? shopTypeOf(k, entry) : undefined
  if (!entry || !type || type.black !== true) return null
  const r = tradeRules(k).black
  const tier = repTier(k, state)
  if (tradeOf(state).passes[entry.id] === state.time.day) return { ok: true, reason: null, tier: Math.max(tier, r.rep_min), via: 'pass' }
  if (tier < r.rep_min) return { ok: false, reason: `你的街頭信譽（${tierName(tier)}）進不了${entry.name}，要「${tierName(r.rep_min)}」以上，或請中間人帶你進去一次。`, tier, via: null }
  if (entry.backer) {
    const favor = meterOf(k, state, 'favor', entry.backer)
    if (favor < r.favor_min) return { ok: false, reason: `${nameOfFaction(k, entry.backer)}對你的好感只有 ${favor}，${entry.name}要 ${r.favor_min} 以上才讓你進去。`, tier, via: null }
  }
  return { ok: true, reason: null, tier, via: 'rep' }
}

/** 進不去的那一句（進得去、不是黑市是 null）；shopBlock 用。 */
export const blackBlock = (k: Kernel, state: GameState, shop: string | ShopEntry): string | null => blackAccess(k, state, shop)?.reason ?? null

/** 帶路：這間店今天請不請得動中間人（用掉一個欠你的小人情）；null 是請得動。 */
export function escortBlock(k: Kernel, state: GameState, shop: string | ShopEntry): string | null {
  const entry = shopEntry(k, shop)
  if (!entry) return `沒有 ${String(shop)} 這間店。`
  const access = blackAccess(k, state, entry)
  if (!access) return `${entry.name}不是黑市，不用人帶。`
  if (access.ok) return `你進得去${entry.name}，不用人帶。`
  const size = tradeRules(k).black.escort.size
  if (!hasCondition(k, 'has_favor')) return '現在沒有人情可以用。'
  if (!k.conditions.test({ kind: 'has_favor', size, dir: 'owed_to_pc' } as Condition, { state, stats: k.stats, timeRules: k.timeRules, ...(state.pc ? { actor: state.pc } : {}) })) {
    return `沒有人欠你${size === 'small' ? '小' : '中'}人情，請不動中間人帶路。`
  }
  return null
}

/** 請中間人帶你進黑市一次（當天有效）：用掉一個小人情，記到今天。報告 trade.escort（kind action）。 */
export function escortDraft(k: Kernel, state: GameState, shop: string | ShopEntry): ReportDraft {
  const why = escortBlock(k, state, shop)
  if (why) throw new ActionBlocked(why)
  const entry = shopEntry(k, shop)!
  const rules = tradeRules(k)
  const trade = tradeOf(state)
  trade.passes[entry.id] = state.time.day
  const size = rules.black.escort.size
  const text = `你用掉一個${size === 'small' ? '小' : '中'}人情，請中間人帶你進了${entry.name}（今天有效）。`
  const changes: Change[] = [{ op: 'favor.spend', dir: 'owed_to_pc', size }, tradeChange(state, trade, rules.decay_recover)]
  return {
    kind: 'action', action: ESCORT_ACTION, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: ESCORT_ACTION, data: { shop: entry.id } }],
    changes, outcome: { result: 'escorted', summary: text }, narration: { results: [text] },
  }
}

// ---- 看得到什麼 ----

/** 這個物品在這間黑市對你看不看得到（不是黑市都看得到）：熟面孔 III 級以內與違禁的消耗品；有號再加一部分 IV 級；搶手以上全部。 */
export function blackVisible(k: Kernel, state: GameState, shop: string | ShopEntry, it: Pick<TradeItem, 'id' | 'grade' | 'legal' | 'category'>): boolean {
  const entry = shopEntry(k, shop)
  const access = blackAccess(k, state, shop)
  if (!entry || !access) return true
  const tier = access.tier
  if (tier >= 3) return true
  if (it.grade <= 3 || (it.legal === 'banned' && it.category === 'consumable')) return true
  if (tier < 2 || it.grade > 4) return false
  const u = hashUnit(`${state.rng.seed}/trade/black_view/${entry.id}/${state.time.day}/${it.id}`)
  return u < tradeRules(k).black.named_share
}

/** 一個字串固定對到 [0, 1) 的數（FNV-1a）；不動亂數游標。 */
function hashUnit(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h / 0x100000000
}

/** 看不到的那一句（給 buyBlock）。 */
export const hiddenReason = (name: string): string => `你的信譽還看不到${name}（黑市的貨要信譽夠高才看得到）。`

// ---- 洗錢（TRADE 7） ----

export interface LaunderOpts {
  /** 洗錢據點的 id（trade_rule.launder 的鍵） */
  site: string
  /** 洗成什麼：cred（現金晶片換成帳上的錢）或 cash（帳上的錢換成現金晶片） */
  to: 'cred' | 'cash'
  /** 拿來源的錢洗多少（抽成之前） */
  amount: number
}

export interface LaunderRow {
  id: string
  name: string
  fee: number
  cap: number
  /** 這一週已經洗了多少、還剩多少 */
  used: number
  left: number
  /** 現在洗不了的原因；洗得了是 null */
  block: string | null
  /** 在哪幾間店洗（「區・街區的店名」）；自己的店面據點或沒有哪間店設成這個據點是空的 */
  places: string[]
  /** 營業時間 [開, 關]（整點，跨午夜時開比關大）；全天營業是 null */
  hours: [number, number] | null
  /** 銀行的兌換窗口（不是洗錢；畫面寫「兌換」） */
  exchange: boolean
  /** 站在自己的店面裡才洗得了的據點（沒有固定的店，places 是空的，但不是「沒地方」） */
  ownShop: boolean
  /** 人現在站著的設施上就是這個據點的店時，那間店的 id（畫面可以直接打開它）；不是是 null */
  here: string | null
}

const weekOf = (k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'time'>): number => {
  const r = weeklyRule(k.timeRules)
  return Math.floor((toMinutes(state.time) - r.offset) / r.every)
}

/** 這一週這個據點洗了多少（換週了是 0）。 */
export function launderedThisWeek(k: Pick<Kernel, 'timeRules'>, state: GameState, site: string): number {
  const rec = tradeOf(state).laundered[site]
  return rec && rec.week === weekOf(k, state) ? rec.amount : 0
}

/** 人站的地方對得到這個據點嗎：站在 shop.launder 是它的店的設施上；own_shop 的據點是站在自己的店裡（條件 at_own_shop）。 */
function placeBlock(k: Kernel, state: GameState, id: string, site: LaunderSite): string | null {
  if (site.own_shop === true) {
    const ok = hasCondition(k, 'at_own_shop') && k.conditions.test({ kind: 'at_own_shop' } as Condition, { state, stats: k.stats, timeRules: k.timeRules, ...(state.pc ? { actor: state.pc } : {}) })
    return ok ? null : `${site.name}要站在自己的店面裡才洗得了。`
  }
  const { block, facility } = state.location
  const here = facility ? shopsAt(k, block, facility).some((s) => s.launder === id) : false
  if (here) return null
  const at = launderPlaces(k, id)
  return at.length > 0 ? `你不在${site.name}：要到${at.join('、')}。` : `${site.name}現在沒有開張的店面，${site.exchange === true ? '換' : '洗'}不了。`
}

const siteShop = (k: Kernel, state: GameState, id: string): ShopEntry | undefined => {
  const { block, facility } = state.location
  return facility ? shopsAt(k, block, facility).find((s) => s.launder === id) : undefined
}
const hereShop = (k: Kernel, state: GameState, id: string): string | null => siteShop(k, state, id)?.id ?? null

/** 區域狀態讓腳下這間洗錢的店關門（火拼、掃蕩……）：和買賣同一條規則、同一句話（checkout.ts 的 shopBlock）。 */
function shutBlock(k: Kernel, state: GameState, id: string): string | null {
  const shop = siteShop(k, state, id)
  if (!shop) return null
  const type = facilityTypeOf(k, shop)
  const s = districtShopClosed(k, state, { id: shop.id, district: shop.district, ...(shop.block ? { block: shop.block } : {}), ...(type ? { type } : {}), ...(shop.backer ? { backer: shop.backer } : {}) })
  return s ? `${s.name}：${shop.name}今天沒開門。` : null
}

/** 這個洗錢據點在哪幾間店（內容的 shop.launder 指它的）：「區名・街區名的店名」。 */
export function launderPlaces(k: Pick<Kernel, 'content'>, id: string): string[] {
  const out: string[] = []
  for (const s of k.content.list<{ id: string; name?: string; block?: string; launder?: string }>('shop')) {
    if (s.launder !== id) continue
    const b = typeof s.block === 'string' ? k.content.get<{ id: string; name?: string; district?: string }>('block', s.block) : undefined
    const d = typeof b?.district === 'string' ? k.content.get<{ id: string; name?: string }>('district', b.district) : undefined
    out.push(`${d?.name ? `${d.name}・` : ''}${b?.name ?? s.block ?? '?'}的${s.name ?? s.id}`)
  }
  return out
}

/** 這個據點現在洗不洗得了（和金額無關）：所在位置、區域狀態關門、星期、營業時間、勢力好感。 */
function siteBlock(k: Kernel, state: GameState, id: string, site: LaunderSite): string | null {
  const place = placeBlock(k, state, id, site)
  if (place) return place
  const shut = shutBlock(k, state, id)
  if (shut) return shut
  if (site.weekdays && !site.weekdays.includes(weekdayOf(state.time, k.timeRules))) return `${site.name}今天沒開。`
  if (site.hours) {
    const [from, to] = site.hours
    const h = state.time.hour
    const open = from <= to ? h >= from && h < to : h >= from || h < to
    if (!open) return `${site.name}只在 ${from}:00～${to}:00 做。`
  }
  if (site.favor) {
    const favor = meterOf(k, state, 'favor', site.favor.faction)
    if (favor < site.favor.min) return `${nameOfFaction(k, site.favor.faction)}對你的好感只有 ${favor}，${site.name}要 ${site.favor.min} 以上。`
  }
  return null
}

/** 每一個據點的現況（給畫面；不管人站在哪）。 */
export function launderRows(k: Kernel, state: GameState): LaunderRow[] {
  return Object.entries(tradeRules(k).launder).map(([id, site]) => {
    const used = launderedThisWeek(k, state, id)
    return { id, name: site.name, fee: site.fee, cap: site.cap, used, left: Math.max(0, site.cap - used), block: siteBlock(k, state, id, site), places: launderPlaces(k, id), ownShop: site.own_shop === true, exchange: site.exchange === true, hours: site.hours ? [site.hours[0], site.hours[1]] : null, here: hereShop(k, state, id) }
  })
}

/** 洗得了嗎：回傳原因（一句）；洗得了是 null。 */
export function launderBlock(k: Kernel, state: GameState, o: LaunderOpts): string | null {
  if (state.battle) return '戰鬥中不能洗錢或兌換。'
  const site = tradeRules(k).launder[o.site]
  if (!site) return `沒有「${String(o.site)}」這個洗錢據點。`
  if (o.to !== 'cred' && o.to !== 'cash') return '要選洗成什麼：帳上的錢（cred）或現金晶片（cash）。'
  if (!Number.isSafeInteger(o.amount) || o.amount < 1) return '金額要是 1 以上的整數。'
  const why = siteBlock(k, state, o.site, site)
  if (why) return why
  const from = o.to === 'cred' ? 'cash' : 'cred'
  const left = site.cap - launderedThisWeek(k, state, o.site)
  if (o.amount > left) return `${site.name}這一週還能${site.exchange === true ? '換' : '洗'} ${formatAmount(Math.max(0, left))}（上限 ${formatAmount(site.cap)}）。`
  if (state.money[from] < o.amount) return `${from === 'cash' ? '現金晶片' : '帳戶'}不夠：要${site.exchange === true ? '換' : '洗'} ${formatAmount(o.amount)}，你只有 ${formatAmount(state.money[from])}。`
  return null
}

/**
 * 洗錢：來源的錢扣 amount，另一種錢收進 amount 扣掉抽成（fee，四捨五入；至少抽 0）。
 * 兩種錢分開記（op cash、op cred 各一筆）；這一週的累計記進 state.ext.trade.laundered。報告 trade.launder（kind deal）。
 */
export function launderDraft(k: Kernel, state: GameState, o: LaunderOpts): ReportDraft {
  const why = launderBlock(k, state, o)
  if (why) throw new ActionBlocked(why)
  const rules = tradeRules(k)
  const site = rules.launder[o.site]!
  const from = o.to === 'cred' ? 'cash' : 'cred'
  const cut = round(o.amount * site.fee)
  const got = o.amount - cut
  const trade = tradeOf(state)
  trade.laundered[o.site] = { week: weekOf(k, state), amount: launderedThisWeek(k, state, o.site) + o.amount }
  const changes: Change[] = [{ op: from, delta: -o.amount }, { op: o.to, delta: got }, tradeChange(state, trade, rules.decay_recover)]
  const name = { cash: '現金晶片', cred: '帳戶' }
  const summary = `在${site.name}${site.exchange === true ? '兌換' : '洗錢'}：${name[from]} ${formatAmount(o.amount)} 換成${name[o.to]} ${formatAmount(got)}（抽成 ${formatAmount(cut)}）。`
  return {
    kind: 'deal', action: LAUNDER_ACTION, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text: summary, tag: LAUNDER_ACTION, data: { site: o.site, to: o.to, amount: o.amount, got, cut } }],
    changes, outcome: { result: 'laundered', summary }, narration: { results: [summary] },
  }
}
