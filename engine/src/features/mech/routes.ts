// L6 功能 mech：通用備援路線與重啟核心（ITEMS 14.6「通用備援路線一、二」；dev/adr/0021 W17～W19；工單 M6-mech-garage）。
//
//   一、墳場修殘骸（yard）：站在設施種類 mech_service: 'yard' 的地方，這一週的三具（週一換；固定亂數「存檔種子＋週」從 mech_rule.routes.yard.pool 抽，最高 max_grade 級）；
//        要街頭信譽 rep_min 階以上（量表 rep 有人定義才問）；價 ＝ 骨架價 × price_mult；給的是 overhauled: false、echo: true、損毀的殘骸，落在整備坑。
//   二、退役標售（retire）：每季（quarter_days 天）第一個週五那一天才列；擔保：信譽 rep_min 階以上、而且任一位中間人（guarantors）親密度 affinity_min 以上（量表有人定義才問；
//        沒寫中間人只看信譽）；價 ＝ 骨架價 × price_mult；給的是 overhauled: true、去武裝、registered: true。一次標售只買得了一台。
//        黑市拍賣：效果 mech_auction { frame, grade }（ai: false；事件給）開一筆有效 days 天的出價（W19）；起標價 ＝ 骨架價 × start_mult；交涉（主角，skill、dc）成功最多壓 max_discount；
//        買下 → 骨架的牌子對到的勢力敵對值 +hostility；給的是 overhauled: false、echo: true。
//   共同：機師買的時候指定；已經有一具接著核心的、或在 routes.exclude 裡的不能選；全隊沒有可以選的人 → 路線不開（「沒有還沒有機甲的機師。」）。
//   重啟核心 mech.reboot：echo 還在的那一具，同步檢定 DC 10 ＋ 級 × 2；成功拿掉 echo，失敗當天不能再試（retry.reboot）。
// 報告（kind action）：mech.buy、mech.reboot。狀態只經由變更 mech.put、mech.patch、mech.offers。

import type { ActorId, Change, Effect, EffectCtx, GameState, Kernel, ReportDraft, TimelineBeat } from '../../core'
import { ActionBlocked, DEGREE_NAME, REP_TIERS, REP_TIER_NAME, clone, deriveRng, formatAmount, formatDuration, meterOf, repTierOf, toMinutes, weekdayOf } from '../../core'
import type { Pool } from './garage_common'
import { checkDc, frameName, moneyBlock, nameOf, passed, payPool, rollOnce, rollSync, servicesHere, weekOf } from './garage_common'
import { pilotSync } from './loadout'
import type { MechFrame } from './model'
import { FRAME_KIND, OWNER, frameOf, mechRules } from './model'
import type { MechOffers, MechUnit } from './own'
import { CLEAR, mechOf, pilotMech, readMech, seizedText, stateFor } from './own'
import { framePrice } from './parts'

export const BUY_ACTION = 'mech.buy'
export const REBOOT_ACTION = 'mech.reboot'
export const AUCTION_EFFECT = 'mech_auction'
export const ROUTES = ['yard', 'retire', 'auction'] as const
export type RouteId = (typeof ROUTES)[number]

const round = (n: number): number => Math.round(n + 1e-9)
const FRIDAY = 4
const MINUTES_PER_DAY = 1440

// ---- 誰能當機師、信譽與親密度 ----

/** 可以選的機師：主角與隊上的人，還沒有接著核心的機甲、不在 routes.exclude。 */
export function routePilots(k: Kernel, state: GameState): Array<{ id: ActorId; name: string }> {
  const ex = mechRules(k).routes.exclude
  const ids = [...(state.pc ? [state.pc] : []), ...state.party]
  return [...new Set(ids)].filter((id) => state.actors[id] && !ex.includes(id) && !pilotMech(state, id)).map((id) => ({ id, name: nameOf(state, id) }))
}

/** 街頭信譽的階（0～5）；量表沒有人定義是 null（不問）。 */
const repTier = (k: Kernel, state: GameState): number | null => (k.meters.has('rep') ? repTierOf(meterOf(k, state, 'rep')) : null)
const repName = (tier: number): string => REP_TIER_NAME[REP_TIERS[Math.max(0, Math.min(REP_TIERS.length - 1, tier))]!]

function repBlock(k: Kernel, state: GameState, min: number, who: string): string | null {
  const t = repTier(k, state)
  return t === null || t >= min ? null : `街頭信譽要「${repName(min)}」以上，${who}才肯賣（你現在是「${repName(t)}」）。`
}

// ---- 墳場：這一週的三具 ----

export interface RouteOffer {
  route: RouteId
  /** 買的時候帶的 key：墳場是位置（0～2）、標售是骨架 id、拍賣是出價的 id */
  key: string
  frame: string
  name: string
  grade: number
  /** 開價（拍賣是起標價，交涉成功會壓低） */
  price: number
  /** 拍賣：截止的總分鐘 */
  until?: number
  /** 這一筆現在買不了的原因；買得了是 null */
  block: string | null
}

export interface RouteView {
  /** 整條路線現在不開的原因；開著是 null（開著的路線也可能有灰掉的項目） */
  block: string | null
  offers: RouteOffer[]
}

export interface RouteOffers {
  pilots: Array<{ id: ActorId; name: string }>
  yard: RouteView
  retire: RouteView
  auction: RouteView
}

const NO_PILOT = '沒有還沒有機甲的機師。'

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
  if (!servicesHere(k, state).some((s) => s.service === 'yard')) return { block: '要站在機甲墳場的整備坑才看得到殘骸。', offers: [] }
  const week = weekOf(k, state)
  const sold = offersOf(state).yard?.week === week ? offersOf(state).yard!.sold : []
  const rep = repBlock(k, state, r.rep_min, '墳場的人')
  const offers = yardWeek(k, state, week).map((f, i): RouteOffer => {
    const price = round(framePrice(f) * r.price_mult)
    return { route: 'yard', key: String(i), frame: f.id, name: f.name, grade: f.grade, price, block: sold.includes(i) ? '這一具這一週已經賣掉了。' : null }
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
  if (!when.today) return { block: `退役標售只在每季第一個週五（下一次是第 ${when.next} 天）。`, offers: [] }
  const bought = offersOf(state).retire?.day === day
  const guarantee = guaranteeBlock(k, state)
  const offers = r.pool.map((id) => frameOf(k, id)).filter((f): f is MechFrame => !!f && f.grade <= r.max_grade).map((f): RouteOffer => ({
    route: 'retire', key: f.id, frame: f.id, name: f.name, grade: f.grade, price: round(framePrice(f) * r.price_mult),
    block: bought ? '這一次標售已經標下一台了。' : guarantee,
  }))
  return { block: pilots === 0 ? NO_PILOT : null, offers }
}

function auctionView(k: Kernel, state: GameState, pilots: number): RouteView {
  const r = mechRules(k).routes.auction
  const now = toMinutes(state.time)
  const offers = (offersOf(state).auctions ?? []).filter((a) => a.until >= now).map((a): RouteOffer => {
    const f = frameOf(k, a.frame)
    return { route: 'auction', key: a.id, frame: a.frame, name: f?.name ?? a.frame, grade: a.grade, price: round(framePrice(f) * r.start_mult), until: a.until, block: f ? null : '這筆出價的骨架查不到。' }
  })
  return { block: pilots === 0 ? NO_PILOT : null, offers }
}

/** 三條備援路線現在列什麼、灰什麼（唯讀）。 */
export function routeOffers(k: Kernel, state: GameState): RouteOffers {
  const pilots = routePilots(k, state)
  return { pilots, yard: yardView(k, state, pilots.length), retire: retireView(k, state, pilots.length), auction: auctionView(k, state, pilots.length) }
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
  if (!state.actors[pilot]) return { why: `查不到 ${pilot} 這個人。` }
  if (!pilots.some((p) => p.id === pilot)) return { why: mechRules(k).routes.exclude.includes(pilot) ? `${nameOf(state, pilot)}只開自己的機甲。` : `${nameOf(state, pilot)}已經有一具機甲了。` }
  const frame = frameOf(k, offer.frame)
  if (!frame) return { why: `查不到機甲骨架「${offer.frame}」。` }
  if (o.route === 'auction' && !state.pc) return { why: '還沒有主角。' }
  const pay = o.route === 'auction' ? undefined : moneyBlock(state, offer.price, o.pay, '價款')
  if (pay) return { why: pay }
  // 拍賣的價要交涉完才知道；先擋最便宜也付不起的
  if (o.route === 'auction') {
    const floor = round(offer.price * (1 - mechRules(k).routes.auction.max_discount))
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

function newUnit(state: GameState, frame: MechFrame, pilot: ActorId, seq: number, mode: 'wreck' | 'retired'): MechUnit {
  const hardpoints = frame.hardpoints
  const empty = (n: number): Array<string | null> => Array.from({ length: n }, () => null)
  const base = { id: `m${seq}`, frame: frame.id, grade: frame.grade, core: `core_${seq}`, pilot, where: 'yard' as const, broken: [], upkeep_owed: 0, since: toMinutes(state.time) }
  if (mode === 'retired') {
    return { ...base, overhauled: true, durability_now: frame.durability, state: stateFor(frame.durability, frame.durability), mounts: { weapons: empty(hardpoints[0]), plates: empty(hardpoints[1]), aux: empty(hardpoints[2]) }, registered: true }
  }
  return { ...base, overhauled: false, durability_now: 0, state: 'wrecked', mounts: { weapons: empty(hardpoints[0]), plates: empty(hardpoints[1]), aux: empty(hardpoints[2]) }, echo: true }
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
  const who = nameOf(state, pilot)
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
    if (o.haggle !== false) {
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
  const unit = newUnit(state, frame, pilot, seq, o.route === 'retire' ? 'retired' : 'wreck')
  changes.push({ op: 'mech.put', unit, seq }, { op: 'mech.offers', offers })
  if (price > 0) changes.push({ op: payPool(state.money, price, o.pay)!, delta: -price })
  const head = o.route === 'yard' ? `${who}在墳場花 C$${formatAmount(price)} 買下一具${frame.name}殘骸（${frame.grade} 級），要重啟核心、大修才開得動。`
    : o.route === 'retire' ? `${who}在退役標售標下一台${frame.name}（${frame.grade} 級）：C$${formatAmount(price)}，登記在案、去了武裝，整台給你。`
      : `${who}在黑市拍下一具${frame.name}（${frame.grade} 級）：C$${formatAmount(price)}，核心殘響還在，要重啟、大修。`
  lines.unshift(head)
  beats.unshift({ layer: 'meat', actor: pilot, text: head, tag: BUY_ACTION, data: { route: o.route, key: offer.key, frame: frame.id, pilot, price, id: unit.id } })
  return { kind: 'action', action: BUY_ACTION, location: clone(state.location), actor: state.pc ?? pilot, party: [], timeline: beats, changes, outcome: { result: 'bought', summary: lines.join('') }, narration: { results: lines } }
}

// ---- 黑市拍賣：效果 ----

interface AuctionEffect extends Effect { frame: string; grade: number }
const AUCTION_FIELDS = ['kind', 'asked', 'frame', 'grade']

export function installRoutes(k: Kernel): void {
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
      return `黑市有人出一具${f?.name ?? e.frame}（${e.grade} 級），${a.days} 天內有效。`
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
  const who = nameOf(state, m.pilot)
  const name = frameName(k, m)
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
