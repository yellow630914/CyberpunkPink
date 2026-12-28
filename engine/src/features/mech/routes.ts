// L6 功能 mech：通用備援路線與重啟核心（ITEMS 14.6「通用備援路線一、二」；dev/adr/0021 W17～W19；工單 M6-mech-garage）。
//
//   一、墳場修殘骸（yard）：站在設施種類 mech_service: 'yard' 的地方，這一週的三具（週一換；固定亂數「存檔種子＋週」從 mech_rule.routes.yard.pool 抽，最高 max_grade 級）；
//        要街頭信譽 rep_min 階以上（量表 rep 有人定義才問）；價 ＝ 骨架價 × price_mult；給的是 overhauled: false、echo: true、損毀的殘骸，掛著骨架原本的武器（stock，沒有壞），落在整備坑。
//   二、退役標售（retire）：每季（quarter_days 天）第一個週五那一天才列；擔保：信譽 rep_min 階以上、而且任一位中間人（guarantors）親密度 affinity_min 以上（量表有人定義才問；
//        沒寫中間人只看信譽）；價 ＝ 骨架價 × price_mult；給的是 overhauled: true、去武裝、registered: true。一次標售只買得了一台。
//        黑市拍賣：效果 mech_auction { frame, grade }（ai: false；事件給）開一筆有效 days 天的出價（W19）；起標價 ＝ 骨架價 × start_mult；交涉（主角，skill、dc）成功最多壓 max_discount；
//        買下 → 骨架的牌子對到的勢力敵對值 +hostility；給的是 overhauled: false、echo: true、武器全空。
//        多次出價（M7-economy-gaps）：一筆出價可以先「加價」再買。起手價 ＝ 起標價 × (1 − max_discount)（一階 bid_step × 起標價）；主角每加一階，固定亂數（mech.bid/<id>/<第幾輪>）擲對手的回應：
//        對手的預算 ＝ 起標價 × [rival_cap_min, rival_cap_max] 裡的一個固定值（存檔種子、出價 id；不給畫面）。主角的價再加一階就超過預算、這一輪擲不中 rival_chance、或已到 max_rounds → 對手退出，主角領先；否則對手追一階。
//        出過價之後：對手領先時買不了（要先加價）；主角領先時照目前的價成交（不再交涉）。沒出過價照舊：一口價起標價、可以交涉。
//   四、以機代酬（M7-economy-gaps；ITEMS 14.6 三）：回答 fixer 宣告的掛點 fixer.reward（phase offer；pay.ts）。
//   共同：機師買的時候指定；主角不受限，隊友要有機師路數（loadout.ts 的 pilotTier，和編隊同一個判斷）；已經有一具接著核心的、或在 routes.exclude 裡的不能選；全隊沒有可以選的人 → 路線不開（「沒有還沒有機甲的機師。」）。
//   重啟核心 mech.reboot：echo 還在的那一具，同步檢定 DC 10 ＋ 級 × 2；成功拿掉 echo，失敗當天不能再試（retry.reboot）。
// 報告（kind action）：mech.buy、mech.reboot。狀態只經由變更 mech.put、mech.patch、mech.offers。

import type { ActorId, Change, ContentEntry, Effect, EffectCtx, GameState, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, DEGREE_NAME, REP_TIERS, REP_TIER_NAME, clone, deriveRng, formatAmount, formatDuration, meterOf, repTierLabel, repTierOf, toMinutes, weekdayOf, entryWho } from '../../core'
import type { Pool } from './garage_common'
import { checkDc, moneyBlock, nameOf, passed, payPool, rollOnce, rollSync, servicesHere, upkeepAmount, weekOf } from './garage_common'
import { pilotSync, pilotTier } from './loadout'
import type { MechFrame } from './model'
import { FRAME_KIND, OWNER, frameOf, frameWord, mechRules, plainFrameName } from './model'
import type { MechOffers, MechUnit } from './own'
import { CLEAR, mechOf, pilotMech, readMech, seizedText, stateFor } from './own'
import { framePrice, stockWeapons, weaponName } from './parts'
import type { PayAsk } from './pay'
import { answerPay } from './pay'
import { overhaulCost, overhaulParts } from './repair'

export const BUY_ACTION = 'mech.buy'
export const REBOOT_ACTION = 'mech.reboot'
export const BID_ACTION = 'mech.bid'
export const AUCTION_EFFECT = 'mech_auction'
export const ROUTES = ['yard', 'retire', 'auction'] as const
export type RouteId = (typeof ROUTES)[number]

const round = (n: number): number => Math.round(n + 1e-9)
const FRIDAY = 4
const MINUTES_PER_DAY = 1440

// ---- 誰能當機師、信譽與親密度 ----

/** 開得了機甲的人：主角不受限（路數之後再學），其他人要有機師路數（mech_rule.pilot_path）。只管買的時候能選誰，任務寫好的機師與已經有的機甲不看。 */
const canPilot = (k: Kernel, state: GameState, id: ActorId): boolean => id === state.pc || pilotTier(k, state, id) > 0

/** 可以選的機師：主角與隊上有機師路數的人，還沒有接著核心的機甲、不在 routes.exclude。 */
export function routePilots(k: Kernel, state: GameState): Array<{ id: ActorId; name: string }> {
  const ex = mechRules(k).routes.exclude
  const ids = [...(state.pc ? [state.pc] : []), ...state.party]
  return [...new Set(ids)].filter((id) => state.actors[id] && !ex.includes(id) && !pilotMech(state, id) && canPilot(k, state, id)).map((id) => ({ id, name: nameOf(state, id) }))
}

/** 街頭信譽的階（0～5）；量表沒有人定義是 null（不問）。 */
const repTier = (k: Kernel, state: GameState): number | null => (k.meters.has('rep') ? repTierOf(meterOf(k, state, 'rep')) : null)
const repName = (tier: number): string => REP_TIER_NAME[REP_TIERS[Math.max(0, Math.min(REP_TIERS.length - 1, tier))]!]

function repBlock(k: Kernel, state: GameState, min: number, who: string): string | null {
  const t = repTier(k, state)
  return t === null || t >= min ? null : `街頭信譽要「${repTierLabel(min)}」以上，${who}才肯賣（你現在 ${meterOf(k, state, 'rep')}，${repName(t)}）。`
}

// ---- 墳場：這一週的三具 ----

export interface RouteOffer {
  route: RouteId
  /** 買的時候帶的 key：墳場是位置（0～2）、標售是骨架 id、拍賣是出價的 id */
  key: string
  frame: string
  name: string
  grade: number
  /** 買到的時候掛著的武器：墳場的殘骸是骨架原本的；標售與拍賣的不帶武器，是空的 */
  weapons: Array<{ id: string; name: string }>
  /** 開價（拍賣是起標價，交涉成功會壓低） */
  price: number
  /** 沒大修的（墳場、拍賣）：買下之後大修約多少（照店裡修、主角當機師估；零件另計）；大修過的沒有這一格 */
  overhaul?: number
  /** 沒大修的：大修另外要幾件零件、照最便宜的買齊約多少 */
  parts?: { count: number; price: number }
  /** 每週的整備費（取得的下一個週一起算；帶器靈的另有訂閱，不在這裡） */
  upkeep: number
  /** 拍賣：截止的總分鐘 */
  until?: number
  /** 現在照這個價買會付哪一種錢（先帳戶，帳戶不夠整筆改用現金）；兩種都不夠是 null */
  pay: Pool | null
  /** 這一筆現在買不了的原因；買得了是 null */
  block: string | null
  /** 拍賣：多次出價的現況（沒出過價沒有這一格；price 是目前的價）。對手的預算不給畫面 */
  bid?: { price: number; top: 'pc' | 'rival'; rounds: number; rounds_left: number; out: boolean }
  /** 拍賣：下一次加價是多少（已經領先或加不了是 null） */
  next_bid?: number | null
}

export interface RouteView {
  /** 整條路線現在不開的原因；開著是 null（開著的路線也可能有灰掉的項目） */
  block: string | null
  offers: RouteOffer[]
}

export interface RouteOffers {
  /** 沒有人可以接新機甲的原因（路線開著時，它的 block 也是這一句）；有人可以接是 null */
  no_pilot: string | null
  /** sync 是機師的同步級數；機甲要的同步就是它的級 */
  pilots: Array<{ id: ActorId; name: string; sync: number }>
  yard: RouteView
  retire: RouteView
  auction: RouteView
}

const NO_PILOT = '你已經有機甲了，隊上也沒有別的機師可以接。'
const armed = (k: Kernel, f: MechFrame): RouteOffer['weapons'] => stockWeapons(f).map((id) => ({ id, name: weaponName(k, id) }))

/** 買下的這一具大修約多少（買到的就是損毀的殘骸，和買之後的大修報價同一個算法）。 */
function overhaulOf(k: Kernel, state: GameState, frame: MechFrame, weapons: string[], where: 'yard' | 'shop'): Pick<RouteOffer, 'overhaul' | 'parts'> {
  const unit = newUnit(state, frame, state.pc ?? '', readMech(state).seq + 1, 'wreck', weapons)
  return { overhaul: overhaulCost(k, state, unit, where), parts: overhaulParts(k, state, unit) }
}

const upkeepOf = (k: Kernel, f: MechFrame): number => upkeepAmount(k, { frame: f.id, grade: f.grade })

function yardPool(k: Kernel): MechFrame[] {
  const r = mechRules(k).routes.yard
  return r.pool.map((id) => frameOf(k, id)).filter((f): f is MechFrame => !!f && f.grade <= r.max_grade)
}

/** 這一週墳場的三具（骨架；固定亂數：存檔種子＋週；同一個存檔同一週一樣）。 */
export function yardWeek(k: Kernel, state: GameState, week: number = weekOf(k, state)): MechFrame[] {
  const pool = yardPool(k)
  const r = mechRules(k).routes.yard
  const rng = deriveRng({ seed: state.rng.seed, cursor: 0 }, `mech.yard/${week}`)
  const bag = [...pool]
  const out: MechFrame[] = []
  while (out.length < r.count && bag.length) out.push(...bag.splice(rng.int(0, bag.length - 1), 1))
  return out
}

/** 這一天是不是退役標售的日子（每季第一個週五）；回傳下一次的第幾天。 */
export function retireDay(k: Kernel, day: number): { today: boolean; next: number } {
  const qd = Math.max(1, mechRules(k).routes.retire.quarter_days)
  const firstFriday = (q: number): number => {
    const start = q * qd + 1
    const wd = weekdayOf({ day: start, hour: 0, minute: 0 }, k.timeRules)
    return start + ((FRIDAY - wd + 7) % 7)
  }
  const q = Math.floor((day - 1) / qd)
  const f = firstFriday(q)
  return { today: day === f, next: day <= f ? f : firstFriday(q + 1) }
}

const offersOf = (state: GameState): MechOffers => readMech(state).offers ?? {}

function yardView(k: Kernel, state: GameState, pilots: number): RouteView {
  const r = mechRules(k).routes.yard
  const rep = repBlock(k, state, r.rep_min, '墳場的人')
  // 人不在場、日子不對時把信譽的門檻一起說，不讓人白跑一趟才知道（v0.1.7 E-5c）
  if (!servicesHere(k, state).some((s) => s.service === 'yard')) return { block: `要站在機甲墳場的整備坑才看得到殘骸。${rep ?? ''}`, offers: [] }
  const week = weekOf(k, state)
  const sold = offersOf(state).yard?.week === week ? offersOf(state).yard!.sold : []
  const offers = yardWeek(k, state, week).map((f, i): RouteOffer => {
    const price = round(framePrice(f) * r.price_mult)
    return { route: 'yard', key: String(i), frame: f.id, name: f.name, grade: f.grade, weapons: armed(k, f), price, ...overhaulOf(k, state, f, stockWeapons(f), 'yard'), upkeep: upkeepOf(k, f), pay: payPool(state.money, price), block: sold.includes(i) ? '這一具這一週已經賣掉了。' : null }
  })
  return { block: pilots === 0 ? NO_PILOT : rep, offers }
}

function guaranteeBlock(k: Kernel, state: GameState): string | null {
  const r = mechRules(k).routes.retire
  const rep = repBlock(k, state, r.rep_min, '標售會')
  if (rep) return `沒有人擔保：${rep}`
  if (r.guarantors.length && k.meters.has('affinity')) {
    const ok = r.guarantors.some((id) => meterOf(k, state, 'affinity', id) >= r.affinity_min)
    if (!ok) return `沒有人擔保：要有一位中間人對你的親密度至少 ${r.affinity_min}。`
  }
  return null
}

function retireView(k: Kernel, state: GameState, pilots: number): RouteView {
  const r = mechRules(k).routes.retire
  const day = state.time.day
  const when = retireDay(k, day)
  if (!when.today) return { block: `退役標售只在每季第一個週五（下一次是第 ${when.next} 天）。${repBlock(k, state, r.rep_min, '標售會') ?? ''}`, offers: [] }
  const bought = offersOf(state).retire?.day === day
  const guarantee = guaranteeBlock(k, state)
  const offers = r.pool.map((id) => frameOf(k, id)).filter((f): f is MechFrame => !!f && f.grade <= r.max_grade).map((f): RouteOffer => {
    const price = round(framePrice(f) * r.price_mult)
    return { route: 'retire', key: f.id, frame: f.id, name: f.name, grade: f.grade, weapons: [], price, upkeep: upkeepOf(k, f), pay: payPool(state.money, price), block: bought ? '這一次標售已經標下一台了。' : guarantee }
  })
  return { block: pilots === 0 ? NO_PILOT : null, offers }
}

/** 一筆拍賣的起標價、一階與起手價（M7-economy-gaps）。 */
export function auctionPrices(k: Kernel, frame: string): { start: number; step: number; floor: number } {
  const a = mechRules(k).routes.auction
  const start = round(framePrice(frameOf(k, frame)) * a.start_mult)
  return { start, step: Math.max(1, round(start * a.bid_step)), floor: round(start * (1 - a.max_discount)) }
}

/** 對手的預算：起標價 × 區間內的一個固定值（存檔種子、出價 id；同一個存檔同一筆一樣；不存、不給畫面）。 */
function rivalCap(k: Kernel, state: GameState, id: string, start: number): number {
  const a = mechRules(k).routes.auction
  const u = deriveRng({ seed: state.rng.seed, cursor: 0 }, `mech.bid/${id}/cap`).next()
  return round(start * (a.rival_cap_min + u * (a.rival_cap_max - a.rival_cap_min)))
}

function auctionView(k: Kernel, state: GameState, pilots: number): RouteView {
  const r = mechRules(k).routes.auction
  const now = toMinutes(state.time)
  const offers = (offersOf(state).auctions ?? []).filter((a) => a.until >= now).map((a): RouteOffer => {
    const f = frameOf(k, a.frame)
    const p = auctionPrices(k, a.frame)
    const bid = a.bid
    return {
      route: 'auction', key: a.id, frame: a.frame, name: f?.name ?? a.frame, grade: a.grade, weapons: [], price: p.start, upkeep: f ? upkeepOf(k, f) : 0, pay: payPool(state.money, bid?.price ?? p.start), until: a.until, block: f ? null : '這筆出價的骨架查不到。',
      ...(f ? overhaulOf(k, state, f, [], 'shop') : {}),
      ...(bid ? { bid: { price: bid.price, top: bid.top, rounds: bid.rounds, rounds_left: Math.max(0, r.max_rounds - bid.rounds), out: bid.out === true } } : {}),
      next_bid: bid ? (bid.top === 'pc' ? null : bid.price + p.step) : p.floor,
    }
  })
  return { block: pilots === 0 ? NO_PILOT : null, offers }
}

/** 三條備援路線現在列什麼、灰什麼（唯讀）。 */
export function routeOffers(k: Kernel, state: GameState): RouteOffers {
  const pilots = routePilots(k, state)
  return { no_pilot: pilots.length ? null : NO_PILOT, pilots: pilots.map((p) => ({ ...p, sync: pilotSync(k, state, p.id) })), yard: yardView(k, state, pilots.length), retire: retireView(k, state, pilots.length), auction: auctionView(k, state, pilots.length) }
}

// ---- 買 ----

export interface BuyOpts {
  route: RouteId
  key: string
  /** 機師；沒指定的話主角還沒有機甲就是主角、否則第一位可以選的 */
  pilot?: ActorId
  pay?: Pool
  /** 拍賣：要不要交涉（預設要；不交涉照起標價） */
  haggle?: boolean
}

/** 這個人不在可以選的機師裡的原因。 */
function pilotWhy(k: Kernel, state: GameState, pilot: ActorId): string {
  const who = entryWho(state, pilot)
  const { pilot_path: path, routes } = mechRules(k)
  if (routes.exclude.includes(pilot)) return `${who}只開自己的機甲。`
  if (pilotMech(state, pilot)) return `${who}已經有一具機甲了。`
  if (canPilot(k, state, pilot)) return `${who}不在隊上。`
  const name = k.content.hasKind('path') ? k.content.get<ContentEntry & { name?: string }>('path', path)?.name : undefined
  return `${who}沒有${name ?? '機師'}路數，開不了機甲。`
}

interface BuyPlan { offer: RouteOffer; frame: MechFrame; pilot: ActorId }

function planBuy(k: Kernel, state: GameState, o: BuyOpts): BuyPlan | { why: string } {
  if (state.battle) return { why: '戰鬥中不能買機甲。' }
  const doing = k.activity.blockOf(state, `commit:${BUY_ACTION}`)
  if (doing) return { why: doing }
  if (!(ROUTES as readonly unknown[]).includes(o.route)) return { why: `沒有「${String(o.route)}」這條路線（${ROUTES.join('、')}）。` }
  const pilots = routePilots(k, state)
  if (!pilots.length) return { why: NO_PILOT }
  const view = routeOffers(k, state)[o.route]
  if (view.block) return { why: view.block }
  const offer = view.offers.find((x) => x.key === o.key)
  if (!offer) return { why: o.route === 'auction' ? '沒有這一筆出價（也許已經過期了）。' : '這一筆現在沒有在賣。' }
  if (offer.block) return { why: offer.block }
  const pilot = o.pilot ?? (pilots.find((p) => p.id === state.pc) ?? pilots[0]!).id
  if (!state.actors[pilot]) return { why: '查不到這個人。' }
  if (!pilots.some((p) => p.id === pilot)) return { why: pilotWhy(k, state, pilot) }
  const frame = frameOf(k, offer.frame)
  if (!frame) return { why: `查不到機甲骨架「${offer.frame}」。` }
  if (o.route === 'auction' && !state.pc) return { why: '還沒有主角。' }
  const pay = o.route === 'auction' ? undefined : moneyBlock(state, offer.price, o.pay, '價款')
  if (pay) return { why: pay }
  if (o.route === 'auction') {
    // 出過價：對手領先時買不了；主角領先照目前的價（不交涉）。沒出過價：價要交涉完才知道，先擋最便宜也付不起的
    if (offer.bid?.top === 'rival') return { why: `對手領先中（C$${formatAmount(offer.bid.price)}），要先加價。` }
    const floor = offer.bid ? offer.bid.price : auctionPrices(k, offer.frame).floor
    const w = moneyBlock(state, floor, o.pay, '價款')
    if (w) return { why: w }
  }
  return { offer, frame, pilot }
}

/** 買得了嗎：回傳原因；買得了是 null。 */
export function buyBlock(k: Kernel, state: GameState, o: BuyOpts): string | null {
  const p = planBuy(k, state, o)
  return 'why' in p ? p.why : null
}

function newUnit(state: GameState, frame: MechFrame, pilot: ActorId, seq: number, mode: 'wreck' | 'retired', weapons: string[]): MechUnit {
  const slots = (n: number, list: string[] = []): Array<string | null> => Array.from({ length: n }, (_, i) => list[i] ?? null)
  const mounts = { weapons: slots(frame.hardpoints[0], weapons), plates: slots(frame.hardpoints[1]), aux: slots(frame.hardpoints[2]) }
  const base = { id: `m${seq}`, frame: frame.id, grade: frame.grade, core: `core_${seq}`, pilot, where: 'yard' as const, broken: [], upkeep_owed: 0, since: toMinutes(state.time) }
  if (mode === 'retired') {
    return { ...base, overhauled: true, durability_now: frame.durability, state: stateFor(frame.durability, frame.durability), mounts, registered: true }
  }
  return { ...base, overhauled: false, durability_now: 0, state: 'wrecked', mounts, echo: true }
}

/** 買一台。不成立丟 ActionBlocked。報告 mech.buy；拍賣的交涉擲一次（purpose mech.bid/<id>）。 */
export function buyDraft(k: Kernel, state: GameState, o: BuyOpts): ReportDraft {
  const p = planBuy(k, state, o)
  if ('why' in p) throw new ActionBlocked(p.why)
  const { offer, frame, pilot } = p
  const rules = mechRules(k)
  const store = readMech(state)
  const seq = store.seq + 1
  const offers: MechOffers = clone(store.offers ?? {})
  const changes: Change[] = []
  const beats: TimelineBeat[] = []
  const lines: string[] = []
  const who = entryWho(state, pilot)
  let price = offer.price
  if (o.route === 'yard') {
    const week = weekOf(k, state)
    const sold = offers.yard?.week === week ? offers.yard.sold : []
    offers.yard = { week, sold: [...sold, Number(offer.key)] }
  } else if (o.route === 'retire') {
    offers.retire = { day: state.time.day }
  } else {
    const a = rules.routes.auction
    offers.auctions = (offers.auctions ?? []).filter((x) => x.id !== offer.key)
    if (offer.bid) {
      price = offer.bid.price
      lines.push(`照你喊到的價 C$${formatAmount(price)} 成交。`)
    } else if (o.haggle !== false) {
      const roll = rollOnce(k, state, state.pc!, a.skill, a.dc, `mech.bid/${offer.key}`, ['negotiate'])
      changes.push({ op: 'rng', advance: 1 })
      beats.push({ layer: 'meat', actor: state.pc!, text: `交涉：${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`, roll, tag: 'mech.roll', data: { degree: roll.degree } })
      if (passed(roll)) {
        // 壓價：差一點五成、差三點再多五成，最多 max_discount（暫定；工單只寫「成功最多壓兩成」）
        const cut = Math.min(a.max_discount, 0.05 * (1 + Math.floor(Math.max(0, roll.margin) / 3)))
        price = round(offer.price * (1 - cut))
        lines.push(`交涉成功，壓下 ${Math.round(cut * 100)}%。`)
      } else lines.push('交涉沒談成，照起標價。')
    }
    const w = moneyBlock(state, price, o.pay, '價款')
    if (w) throw new ActionBlocked(w)
    if (a.hostility !== 0 && frame.brand && k.meters.has('hostility')) changes.push({ op: 'meter', kind: 'hostility', key: frame.brand, delta: a.hostility })
  }
  const unit = newUnit(state, frame, pilot, seq, o.route === 'retire' ? 'retired' : 'wreck', offer.weapons.map((w) => w.id))
  changes.push({ op: 'mech.put', unit, seq }, { op: 'mech.offers', offers })
  // 錢只從一種付：指定的，沒指定就先帳戶、帳戶不夠整筆改用現金；紀錄寫明是哪一種
  const pool = payPool(state.money, price, o.pay)!
  if (price > 0) changes.push({ op: pool, delta: -price })
  const paid = `C$${formatAmount(price)}${price > 0 ? `（${pool === 'cred' ? '從帳戶付' : '付現金'}）` : ''}`
  const head = o.route === 'yard' ? `${who}在墳場花 ${paid} 買下一具${plainFrameName(frame)}殘骸（${frame.grade} 級），${offer.weapons.length ? `掛著${offer.weapons.map((w) => w.name).join('、')}` : '沒有武器'}，要重啟核心、大修才開得動。`
    : o.route === 'retire' ? `${who}在退役標售標下一台${plainFrameName(frame)}（${frame.grade} 級）：${paid}，登記在案，沒有武器，整台給你。`
      : `${who}在黑市拍下一具${plainFrameName(frame)}（${frame.grade} 級）：${paid}，核心殘響還在，沒有武器，要重啟、大修。`
  // 買到的一律停在整備坑（不用馬上背走，也不佔主武器格；fix-v017 F14）
  lines.unshift(head, '機甲先停在機甲墳場的整備坑。')
  beats.unshift({ layer: 'meat', actor: pilot, text: head, tag: BUY_ACTION, data: { route: o.route, key: offer.key, frame: frame.id, pilot, price, pay: pool, id: unit.id } })
  return { kind: 'action', action: BUY_ACTION, location: clone(state.location), actor: state.pc ?? pilot, party: [], timeline: beats, changes, outcome: { result: 'bought', summary: lines.join('') }, narration: { results: lines } }
}

// ---- 黑市拍賣：加價（M7-economy-gaps） ----

export interface BidOpts {
  /** 出價的 id（routeOffers().auction.offers[].key） */
  key: string
  pay?: Pool
}

interface BidPlan { offer: RouteOffer; price: number; step: number; start: number }

function planBid(k: Kernel, state: GameState, o: BidOpts): BidPlan | { why: string } {
  if (state.battle) return { why: '戰鬥中不能出價。' }
  const doing = k.activity.blockOf(state, `commit:${BID_ACTION}`)
  if (doing) return { why: doing }
  if (!state.pc) return { why: '還沒有主角。' }
  if (!routePilots(k, state).length) return { why: NO_PILOT }
  const offer = routeOffers(k, state).auction.offers.find((x) => x.key === o.key)
  if (!offer) return { why: '沒有這一筆出價（也許已經過期了）。' }
  if (offer.block) return { why: offer.block }
  if (offer.bid?.top === 'pc') return { why: '現在最高價是你的，等對手回應或直接買下。' }
  const p = auctionPrices(k, offer.frame)
  const price = offer.next_bid ?? p.floor
  const w = moneyBlock(state, price, o.pay, '價款')
  if (w) return { why: w }
  return { offer, price, step: p.step, start: p.start }
}

/** 加價得了嗎：回傳原因；加得了是 null。 */
export function bidBlock(k: Kernel, state: GameState, o: BidOpts): string | null {
  const p = planBid(k, state, o)
  return 'why' in p ? p.why : null
}

/**
 * 加價一階（第一次是起手價）。加完當場擲對手的回應（固定亂數 mech.bid/<id>/<第幾輪>；擲一次、亂數前進 1）：
 * 主角的價再加一階超過對手的預算、這一輪擲不中、或已到 max_rounds → 對手退出（out），主角領先；否則對手追一階、對手領先。不付錢，買走 buyDraft。報告 mech.bid。
 */
export function bidDraft(k: Kernel, state: GameState, o: BidOpts): ReportDraft {
  const p = planBid(k, state, o)
  if ('why' in p) throw new ActionBlocked(p.why)
  const a = mechRules(k).routes.auction
  const rounds = (p.offer.bid?.rounds ?? 0) + 1
  const counter = p.price + p.step
  const u = deriveRng(state.rng, `mech.bid/${p.offer.key}/${rounds}`).next()
  const out = counter > rivalCap(k, state, p.offer.key, p.start) || rounds >= a.max_rounds || u >= a.rival_chance
  const offers: MechOffers = clone(readMech(state).offers ?? {})
  offers.auctions = (offers.auctions ?? []).map((x) => (x.id === p.offer.key ? { ...x, bid: out ? { price: p.price, top: 'pc' as const, rounds, out: true } : { price: counter, top: 'rival' as const, rounds } } : x))
  const name = plainFrameName(p.offer)
  const mine = `你喊 C$${formatAmount(p.price)} 要${name}（${p.offer.grade} 級）。`
  const reply = out ? `對手沒有再跟，現在最高價是你的 C$${formatAmount(p.price)}（可以買下了）。` : `對手追到 C$${formatAmount(counter)}，領先中（${rounds}/${a.max_rounds} 輪）。`
  const text = mine + reply
  const beats: TimelineBeat[] = [
    { layer: 'meat', actor: state.pc!, text: mine, tag: BID_ACTION, data: { key: p.offer.key, price: p.price, rounds } },
    { layer: 'meat', text: reply, tag: 'mech.rival', data: { key: p.offer.key, out, price: out ? p.price : counter } },
  ]
  const changes: Change[] = [{ op: 'rng', advance: 1 }, { op: 'mech.offers', offers }]
  return { kind: 'action', action: BID_ACTION, location: clone(state.location), actor: state.pc!, party: [], timeline: beats, changes, outcome: { result: out ? 'leading' : 'outbid', summary: text }, narration: { results: [text] } }
}

// ---- 黑市拍賣：效果 ----

interface AuctionEffect extends Effect { frame: string; grade: number }
const AUCTION_FIELDS = ['kind', 'asked', 'frame', 'grade']

export function installRoutes(k: Kernel): void {
  // 掛點 fixer.reward（fixer 宣告；這裡只認名字與格式）：以機代酬（M7-economy-gaps）
  ;(k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (p: PayAsk) => unknown) => void)('fixer.reward', OWNER, (ask) => answerPay(k, ask))
  k.effects.register<AuctionEffect>({
    kind: AUCTION_EFFECT, owner: OWNER, ai: false,
    validate(raw, ctx: EffectCtx) {
      const p: string[] = []
      for (const key of Object.keys(raw)) if (!AUCTION_FIELDS.includes(key)) p.push(`${key}：沒有這個欄位（可以寫的：frame、grade）`)
      if (typeof raw.frame !== 'string' || !raw.frame.trim()) p.push('frame 要是骨架的 id')
      else if (ctx.content.hasKind(FRAME_KIND) && !ctx.content.has(FRAME_KIND, raw.frame)) p.push(`frame：查不到機甲骨架「${raw.frame}」`)
      if (!(typeof raw.grade === 'number' && Number.isInteger(raw.grade) && raw.grade >= 1 && raw.grade <= 5)) p.push('grade 要是 1～5 的整數')
      return p
    },
    toChanges(e, ctx) {
      const a = mechRules(k).routes.auction
      const cur = readMech(ctx.state)
      const offers: MechOffers = clone(cur.offers ?? {})
      const now = toMinutes(ctx.state.time)
      const open = (offers.auctions ?? []).filter((x) => x.until >= now)
      if (open.length >= a.max_open) return []
      const seq = (offers.seq ?? 0) + 1
      offers.seq = seq
      offers.auctions = [...open, { id: `bid${seq}`, frame: e.frame, grade: e.grade, until: now + a.days * MINUTES_PER_DAY }]
      return [{ op: 'mech.offers', offers }]
    },
    describe(e, ctx) {
      const a = mechRules(k).routes.auction
      const open = (offersOf(ctx.state).auctions ?? []).filter((x) => x.until >= toMinutes(ctx.state.time)).length
      if (open >= a.max_open) return `黑市拍賣的出價已經滿了（${a.max_open} 筆），這一筆落空。`
      const f = ctx.content.hasKind(FRAME_KIND) ? ctx.content.get<MechFrame>(FRAME_KIND, e.frame) : undefined
      return `黑市有人出一具${f ? plainFrameName(f) : e.frame}（${e.grade} 級），${a.days} 天內有效。`
    },
  })
}

// ---- 重啟核心 ----

export interface RebootOpts {
  id: string
}

function planReboot(k: Kernel, state: GameState, o: RebootOpts): { m: MechUnit; dc: number } | { why: string } {
  if (state.battle) return { why: '戰鬥中不能重啟核心。' }
  const doing = k.activity.blockOf(state, `commit:${REBOOT_ACTION}`)
  if (doing) return { why: doing }
  const m = mechOf(state, o.id)
  if (!m) return { why: `沒有 ${o.id} 這具機甲。` }
  if (m.where === 'seized') return { why: `這具機甲${seizedText(k, m)}，拿不到。` }
  if (m.core === undefined) return { why: '這具骨架沒有接著核心。' }
  if (m.echo !== true) return { why: '核心沒有殘響，不用重啟。' }
  if (m.retry?.reboot === state.time.day) return { why: '今天已經試過重啟了，明天才能再試。' }
  return { m, dc: checkDc(k, state, m.grade) }
}

export function rebootBlock(k: Kernel, state: GameState, o: RebootOpts): string | null {
  const p = planReboot(k, state, o)
  return 'why' in p ? p.why : null
}

/** 重啟核心：同步檢定；成功拿掉殘響，失敗當天不能再試。報告 mech.reboot（outcome.result：rebooted 或 failed）。 */
export function rebootDraft(k: Kernel, state: GameState, o: RebootOpts): ReportDraft {
  const p = planReboot(k, state, o)
  if ('why' in p) throw new ActionBlocked(p.why)
  const { m, dc } = p
  const roll = rollSync(k, state, m.pilot, dc, `${REBOOT_ACTION}/${m.id}`, pilotSync(k, state, m.pilot), ['sync', 'reboot'])
  const ok = passed(roll)
  const minutes = mechRules(k).patch.minutes
  const changes: Change[] = [{ op: 'rng', advance: 1 }, { op: 'time', minutes }]
  const who = entryWho(state, m.pilot)
  const name = frameWord(k, m)
  let text: string
  if (ok) {
    const { reboot: _gone, ...rest } = m.retry ?? {}
    changes.push({ op: 'mech.patch', id: m.id, patch: { echo: CLEAR, retry: Object.keys(rest).length ? rest : CLEAR } })
    text = `${who}重啟${name}的核心，殘響散了，同步接得住了（${formatDuration(minutes)}）。`
  } else {
    changes.push({ op: 'mech.patch', id: m.id, patch: { retry: { ...(m.retry ?? {}), reboot: state.time.day } } })
    text = `${who}重啟${name}的核心，殘響還在，同步沒接穩。今天不能再試（${formatDuration(minutes)}）。`
  }
  const beats: TimelineBeat[] = [
    { layer: 'meat', actor: m.pilot, text, tag: REBOOT_ACTION, data: { id: m.id, ok } },
    { layer: 'meat', actor: m.pilot, text: `同步：${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`, roll, tag: 'mech.roll', data: { degree: roll.degree } },
  ]
  return { kind: 'action', action: REBOOT_ACTION, location: clone(state.location), actor: m.pilot, party: [], timeline: beats, changes, outcome: { result: ok ? 'rebooted' : 'failed', summary: text }, narration: { results: [text] } }
}
