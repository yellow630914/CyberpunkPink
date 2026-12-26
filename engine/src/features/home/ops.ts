// L6 功能 home 的入口：租、退、買斷、賣回、搬家（設成家）、升級、改裝、補繳。
// 改狀態的入口都是「匯出一個純函式，回傳報告草稿」，不成立丟 ActionBlocked（原因一句一條）：介面交給 Game.commit。
// 規格：DOWNTIME 7.1、7.2、7.3 節、第 5、8 節；dev/adr/0020 第十節、V46、V50；dev/work/M5-home-base.md。

import type { Change, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, formatAmount } from '../../core'
import { carryOver, depotFlush, flushedLines, gatherInto, gatheredLine } from './depot'
import { activityBlock, draftOf } from './draft'
import type { Base, HomeState, Pool } from './model'
import {
  POOL_NAME, billPayOf, buyPriceOf, depositOf, homeRules, isText, launderTip, maxLevelOf, modEntry, nowOf, payFor, payKindOf, priceMultOf, readHome, residenceEntry, residencePools, weeklyCharge,
  storeReleaseChanges, weeksText, writeHome,
} from './model'

// ---- 共用 ----

const nameOf = (k: Pick<Kernel, 'content'>, b: Pick<Base, 'residence'>): string => residenceEntry(k, b.residence)?.name ?? b.residence

/** 改完之後把家的旗標對回 main（只有 main 是家）；沒有 main 就挑第一處。 */
export function settleMain(h: HomeState): void {
  const ids = Object.keys(h.bases)
  if (!h.main || !h.bases[h.main]) h.main = ids[0] ?? null
  for (const id of ids) h.bases[id]!.home = id === h.main
}

/** 把一處拿掉（退租、賣掉）；拿掉的是家就由剩下的第一處接著當家。 */
function dropBase(h: HomeState, id: string): void {
  delete h.bases[id]
  if (h.main === id) h.main = null
  settleMain(h)
}

/** 挑一處：給了 id 就是它，沒給是家。找不到回 null。 */
function pick(h: HomeState, id?: string): Base | null {
  return id ? (h.bases[id] ?? null) : (h.main ? (h.bases[h.main] ?? null) : null)
}

const insideBlock = (h: HomeState, b: Base): string | null => (h.inside?.base === b.id ? '你還在家裡面，先出門。' : null)

// ---- 租 ----

export interface RentOpts {
  pay?: Pool
  /** 用假身分租：隱蔽 +2（V50；不影響別的） */
  fakeId?: boolean
}

/** 租（或買）這一處之前共同的檢查：住處在不在、有沒有位子、付哪一種錢、條件。回傳原因；行是 null。 */
function takeBlock(k: Kernel, state: GameState, id: string, action: string): string | null {
  const r = residenceEntry(k, id)
  if (!r) return `沒有 ${id} 這個住處。`
  const act = activityBlock(k, state, action)
  if (act) return act
  const h = readHome(state)
  const have = h.bases[id]
  if (have) return have.owned ? `你已經買下${r.name}了。` : `你已經租著${r.name}了。`
  const rules = homeRules(k)
  if (Object.keys(h.bases).length >= 1 + rules.safe_max) return `你已經有一個家和 ${rules.safe_max} 處安全屋了（最多這麼多），要再租先退掉一處。`
  if (payKindOf(r) === 'favor') return '這個地方要用人情付，還沒有開放。'
  if (r.requires !== undefined) {
    const ctx = { state, stats: k.stats, timeRules: k.timeRules }
    if (!k.conditions.test(r.requires, ctx)) {
      const why = k.conditions.explain(r.requires, ctx)
      return why ? `${r.name}還租不到：${why}。` : `${r.name}還租不到：條件沒有到。`
    }
  }
  return null
}

/** 租這一間現在行不行；行是 null。 */
export function rentBlock(k: Kernel, state: GameState, id: string, opts: RentOpts = {}): string | null {
  const block = takeBlock(k, state, id, 'home.rent')
  if (block) return block
  const r = residenceEntry(k, id)!
  const deposit = depositOf(k, r)
  const pools = residencePools(r)
  if (opts.pay && !pools.includes(opts.pay)) return `${r.name}${opts.pay === 'cash' ? '不收現金' : '只收現金'}。`
  if (deposit > 0 && payFor(state.money, deposit, opts.pay, pools) === null) {
    return `押金要 ${formatAmount(deposit)}（${weeksText(homeRules(k).deposit_weeks)}房租），${pools.map((p) => `${POOL_NAME[p]}有 ${formatAmount(state.money[p])}`).join('、')}，不夠。${launderTip(state.money, pools)}`
  }
  return null
}

export function newBase(r: NonNullable<ReturnType<typeof residenceEntry>>, over: Partial<Base>): Base {
  return {
    id: r.id, residence: r.id, district: r.district, block: r.block, ...(r.facility !== undefined ? { facility: r.facility } : {}),
    level: r.level, max_level: maxLevelOf(r), home: false, owned: false, rent_weekly: r.rent, deposit: 0, pool: 'cred', arrears: 0, locked: false,
    conceal: r.conceal ?? 0, mods: [], exposed_to: [], construction: null, furniture: [], pending: [], rooms: {}, stash: {}, safe_cash: 0, residents: [], staff: [], visitors: [], asked: {}, ...over,
  }
}

/** 租一個地方：付押金（週租 × deposit_weeks；收現金的住處照它收的錢付）。第一處是家，之後是安全屋（最多 safe_max 處）。 */
export function rentDraft(k: Kernel, state: GameState, id: string, opts: RentOpts = {}): ReportDraft {
  const block = rentBlock(k, state, id, opts)
  if (block) throw new ActionBlocked(block)
  const r = residenceEntry(k, id)!
  const deposit = depositOf(k, r)
  const pool = payFor(state.money, deposit, opts.pay, residencePools(r)) ?? residencePools(r)[0]!
  const h = readHome(state)
  const first = Object.keys(h.bases).length === 0
  h.bases[id] = newBase(r, { home: first, deposit, pool, ...(opts.fakeId ? { fake_id: true } : {}) })
  if (first) h.main = id
  settleMain(h)
  // 有家的那一刻：寄放處的東西自動搬進來（7.13）
  const lines = first ? flushedLines(depotFlush(k, state, h, h.bases[id]!)) : []
  const changes: Change[] = [...(deposit > 0 ? [{ op: pool, delta: -deposit } as Change] : []), writeHome(h)]
  const text = `你租下了${r.name}${first ? '' : '，當安全屋'}，每週房租 ${formatAmount(r.rent)}${deposit > 0 ? `，先付了押金 ${formatAmount(deposit)}（${POOL_NAME[pool]}）` : ''}。${lines.join('')}`
  return draftOf(state, 'home.rent', changes, 'rented', text, { data: { residence: id, deposit, pool, home: first } })
}

// ---- 退掉一處的時候，那一處的東西去哪裡（DOWNTIME 7.2「退租與賣掉」、7.13 寄放處） ----

/**
 * 退租或賣掉一處之前，把它的家具、箱子裡的東西、保險箱的現金安頓好（改的是 h；呼叫之後才 dropBase）。回傳報告的句子。
 *   - 退掉的是家、還有別的住處：剩下的第一處接任當家，舊家的東西照搬家走（家具進新家的待擺放、箱子連內容、現金；請人搬家的錢不收，退租不是搬家）；
 *   - 退掉的是家、沒有別的住處：一切收進寄放處；
 *   - 退掉的是安全屋：那一處的東西收進寄放處，然後因為已經有家，立刻搬進家裡。
 */
function releaseStuff(k: Kernel, state: GameState, h: HomeState, b: Base): string[] {
  const others = Object.values(h.bases).filter((x) => x.id !== b.id)
  const lines: string[] = []
  if (b.home && others.length > 0) {
    const to = others[0]!
    const c = carryOver(k, state, h, b, to)
    if (c.moved > 0) lines.push(`舊家的 ${c.moved} 件家具連同箱子裡的東西一起搬去${nameOf(k, to)}了，先放在待擺放清單裡。`)
    if (c.hidden.depot > 0) lines.push(`暗格裡有 ${c.hidden.depot} 種東西新家放不下，先放進寄放處了。`)
    return lines
  }
  const line = gatheredLine(gatherInto(h.depot, b))
  if (line) lines.push(line)
  const home = h.main && h.main !== b.id ? h.bases[h.main] : undefined
  if (home) lines.push(...flushedLines(depotFlush(k, state, h, home)))
  return lines
}

// ---- 退租 ----

/** 現在能不能退租；能是 null。不寫 base 是家。 */
export function leaveBlock(k: Kernel, state: GameState, base?: string): string | null {
  const h = readHome(state)
  const b = pick(h, base)
  if (!b) return base ? `你沒有租 ${base} 這個住處。` : '你現在沒有租任何住處。'
  if (b.owned) return `${nameOf(k, b)}是你買下的，要賣掉，不能退租。`
  return insideBlock(h, b) ?? activityBlock(k, state, 'home.leave')
}

/** 退租：押金退回去（用什麼錢付的就退什麼錢）。不寫 base 是家；家退掉了，剩下的第一處接著當家。 */
export function leaveDraft(k: Kernel, state: GameState, base?: string): ReportDraft {
  const block = leaveBlock(k, state, base)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = pick(h, base)!
  const name = nameOf(k, b)
  const lines = releaseStuff(k, state, h, b)
  dropBase(h, b.id)
  const changes: Change[] = [...(b.deposit > 0 ? [{ op: b.pool, delta: b.deposit } as Change] : []), ...storeReleaseChanges(state, b), writeHome(h)]
  const text = `你退租了${name}${b.deposit > 0 ? `，拿回押金 ${formatAmount(b.deposit)}（${POOL_NAME[b.pool]}）` : ''}。${lines.join('')}`
  return draftOf(state, 'home.leave', changes, 'left', text, { data: { residence: b.residence, refund: b.deposit, pool: b.pool } })
}

// ---- 買斷與賣回 ----

export interface BuyOpts {
  pay?: Pool
}

/** 買斷這一處現在行不行（租著的升成自己的，或直接買一處新的）；行是 null。 */
export function buyBlock(k: Kernel, state: GameState, id: string, opts: BuyOpts = {}): string | null {
  const r = residenceEntry(k, id)
  if (!r) return `沒有 ${id} 這個住處。`
  const h = readHome(state)
  const have = h.bases[id]
  const price = buyPriceOf(k, r)
  if (price === null) return `${r.name}不賣。`
  if (have?.owned) return `你已經買下${r.name}了。`
  const act = activityBlock(k, state, 'home.buy')
  if (act) return act
  if (!have) {
    const taken = takeBlock(k, state, id, 'home.buy')
    if (taken) return taken
  }
  const pools = residencePools(r)
  if (pools.length === 0) return '這個地方要用人情付，還沒有開放。'
  if (opts.pay && !pools.includes(opts.pay)) return `${r.name}${opts.pay === 'cash' ? '不收現金' : '只收現金'}。`
  // 租著的先把押金退回去：押金和買價同一種錢時，退的錢可以拿來付
  const refund = have && have.deposit > 0 ? { pool: have.pool, amount: have.deposit } : null
  const afford = (p: Pool): boolean => state.money[p] + (refund && refund.pool === p ? refund.amount : 0) >= price
  const pool = opts.pay ?? pools.find(afford)
  if (!pool || !afford(pool)) return `買斷${r.name}要 ${formatAmount(price)}，${pools.map((p) => `${POOL_NAME[p]}有 ${formatAmount(state.money[p])}`).join('、')}，不夠。${launderTip(state.money, pools)}`
  return null
}

/** 買斷：價錢是買斷價（沒寫是週租 × buy_weeks）。之後每週付管理費；租著的押金退回去。 */
export function buyDraft(k: Kernel, state: GameState, id: string, opts: BuyOpts = {}): ReportDraft {
  const block = buyBlock(k, state, id, opts)
  if (block) throw new ActionBlocked(block)
  const r = residenceEntry(k, id)!
  const price = buyPriceOf(k, r)!
  const h = readHome(state)
  const have = h.bases[id]
  const pools = residencePools(r)
  const refund = have && have.deposit > 0 ? { pool: have.pool, amount: have.deposit } : null
  const afford = (p: Pool): boolean => state.money[p] + (refund && refund.pool === p ? refund.amount : 0) >= price
  const pool = opts.pay ?? pools.find(afford)!
  const changes: Change[] = []
  if (refund) changes.push({ op: refund.pool, delta: refund.amount } as Change)
  if (price > 0) changes.push({ op: pool, delta: -price } as Change)
  let flush: string[] = []
  if (have) Object.assign(have, { owned: true, deposit: 0, pool, buy_price: price })
  else {
    const first = Object.keys(h.bases).length === 0
    h.bases[id] = newBase(r, { home: first, owned: true, pool, buy_price: price })
    if (first) {
      h.main = id
      // 有家的那一刻：寄放處的東西自動搬進來（7.13）
      flush = flushedLines(depotFlush(k, state, h, h.bases[id]!))
    }
  }
  settleMain(h)
  changes.push(writeHome(h))
  const fee = weeklyCharge(k, h.bases[id]!)
  const text = `你買下了${r.name}，花了 ${formatAmount(price)}（${POOL_NAME[pool]}）${refund ? `，押金 ${formatAmount(refund.amount)} 退回${POOL_NAME[refund.pool]}` : ''}。之後每週只付管理費 ${formatAmount(fee)}。${flush.join('')}`
  return draftOf(state, 'home.buy', changes, 'bought', text, { kind: 'deal', data: { residence: id, price, pool, refund: refund?.amount ?? 0, fee } })
}

/** 賣掉買下的住處：買價的 sell_ratio（預設 70%）。不寫 base 是家。 */
export function sellBlock(k: Kernel, state: GameState, base?: string): string | null {
  const h = readHome(state)
  const b = pick(h, base)
  if (!b) return base ? `你沒有 ${base} 這個住處。` : '你現在沒有任何住處。'
  if (!b.owned) return `${nameOf(k, b)}是租的，不是你的：要用退租。`
  return insideBlock(h, b) ?? activityBlock(k, state, 'home.sell')
}

export function sellDraft(k: Kernel, state: GameState, base?: string): ReportDraft {
  const block = sellBlock(k, state, base)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = pick(h, base)!
  const name = nameOf(k, b)
  const price = Math.round((b.buy_price ?? 0) * homeRules(k).sell_ratio)
  const lines = releaseStuff(k, state, h, b)
  dropBase(h, b.id)
  const changes: Change[] = [...(price > 0 ? [{ op: b.pool, delta: price } as Change] : []), ...storeReleaseChanges(state, b), writeHome(h)]
  const text = `你把${name}賣了，拿到 ${formatAmount(price)}（${POOL_NAME[b.pool]}）。${lines.join('')}`
  return draftOf(state, 'home.sell', changes, 'sold', text, { kind: 'deal', data: { residence: b.residence, price, pool: b.pool } })
}

// ---- 搬家（把另一處設成家） ----

export interface MoveOpts {
  /** 請人搬：每件家具付 move_hired_each、花半天（move_hired_hours）；沒有請就是自己搬，花 move_self_hours */
  hire?: boolean
}

/** 這一處有幾件家具（請人搬家按件數收費；固定設備、還沒擺的〔待擺放〕也算一件）。 */
export const furnitureCount = (_state: Pick<GameState, 'ext'>, base: Base): number => base.furniture.length + base.pending.length

/** 把這一處設成家現在行不行；行是 null。 */
export function setMainBlock(k: Kernel, state: GameState, id: string, opts: MoveOpts = {}): string | null {
  const h = readHome(state)
  const b = h.bases[id]
  if (!b) return `你沒有 ${id} 這個住處。`
  if (h.main === id) return `${nameOf(k, b)}已經是你的家了。`
  if (h.inside) return '你還在家裡面，先出門。'
  const act = activityBlock(k, state, 'home.move')
  if (act) return act
  if (b.locked) return `${nameOf(k, b)}的門鎖被換掉了，付清欠的房租才搬得進去。`
  if (opts.hire) {
    const cost = homeRules(k).move_hired_each * furnitureCount(state, h.bases[h.main ?? ''] ?? b)
    if (cost > 0 && state.money.cred + state.money.cash < cost) return `請人搬家要 ${formatAmount(cost)}，錢不夠。`
  }
  return null
}

/** 搬家：把另一處設成家（原來的家變安全屋）。自己搬花 8 小時；請人搬付「每件家具 50」、花半天。 */
export function setMainDraft(k: Kernel, state: GameState, id: string, opts: MoveOpts = {}): ReportDraft {
  const block = setMainBlock(k, state, id, opts)
  if (block) throw new ActionBlocked(block)
  const rules = homeRules(k)
  const h = readHome(state)
  const from = h.main ? h.bases[h.main] : undefined
  const cost = opts.hire ? rules.move_hired_each * (from ? furnitureCount(state, from) : 0) : 0
  const pool = cost > 0 ? payFor(state.money, cost) : null
  if (cost > 0 && pool === null) throw new ActionBlocked(`請人搬家要 ${formatAmount(cost)}，錢不夠。`)
  const hours = opts.hire ? rules.move_hired_hours : rules.move_self_hours
  // 住戶與家務跟著搬到新的家（訪客不跟：他們是舊地方的客人）；曝光到搬家為止（DOWNTIME 7.10：被找到的是舊的地址）
  // 家具與箱子也跟著搬（DOWNTIME 7.2，使用者 2026-12-02）：舊家的家具全部收進新家的「待擺放」清單（保留 uid 與實例資料），箱子裡的東西與保險箱的現金一起搬；
  // 暗格裡的東西也跟著走（使用者 2026-12-02「都跟著走」）：先進新家的暗格、放不下的進新家的儲物格、再放不下進寄放處（depot.ts 的 carryOver）
  let moved = 0
  let hiddenLost = 0
  if (from && from.id !== id) {
    const to = h.bases[id]!
    to.residents = from.residents
    // 雇來的店長是店面的：店面搬不走（DOWNTIME 7.2），他不跟著搬（M5-shop）
    to.staff = from.store ? from.staff.filter((x) => x.job !== 'manager') : from.staff
    to.asked = from.asked
    from.residents = []
    from.staff = []
    from.asked = {}
    from.visitors = []
    const c = carryOver(k, state, h, from, to)
    moved = c.moved
    hiddenLost = c.hidden.depot
  }
  for (const b of Object.values(h.bases)) b.exposed_to = []
  h.main = id
  settleMain(h)
  // 有家的那一刻（把安全屋設成家）：寄放處的東西自動搬進來（7.13）
  const flush = flushedLines(depotFlush(k, state, h, h.bases[id]!))
  const changes: Change[] = [...(pool && cost > 0 ? [{ op: pool, delta: -cost } as Change] : []), { op: 'time', minutes: hours * 60 }, writeHome(h)]
  const text = `你搬進了${nameOf(k, h.bases[id]!)}${opts.hire ? `，請人搬花了 ${formatAmount(cost)}、${hours} 小時` : `，自己搬花了 ${hours} 小時`}。這裡現在是你的家。${moved > 0 ? `舊家的 ${moved} 件家具連同箱子裡的東西一起搬來了，先放在待擺放清單裡，等你重新擺。` : ''}${hiddenLost > 0 ? `舊家暗格裡有 ${hiddenLost} 種東西這裡放不下，先放進寄放處了。` : ''}${flush.join('')}`
  return draftOf(state, 'home.move', changes, 'moved', text, { data: { to: id, from: from?.id ?? null, hired: opts.hire === true, cost, hours, moved } })
}

// ---- 升級 ----

export interface UpgradeOpts {
  pay?: Pool
  /** 升到三級要選一樓店面的種類（這一張只存著；M5-shop 用） */
  shop?: string
}

/** 升級的錢（乘那一區的 price_mult、四捨五入）。 */
export function upgradeCostOf(k: Kernel, b: Pick<Base, 'district' | 'level'>): { cost: number; days: number } | null {
  const u = homeRules(k).upgrades[String(b.level + 1)]
  return u ? { cost: Math.round(u.cost * priceMultOf(k, b.district)), days: u.days } : null
}

export function upgradeBlock(k: Kernel, state: GameState, id: string, opts: UpgradeOpts = {}): string | null {
  const h = readHome(state)
  const b = h.bases[id]
  if (!b) return `你沒有 ${id} 這個住處。`
  const name = nameOf(k, b)
  if (b.construction) return `${name}還在施工，完工之前不能再動。`
  if (b.level === 0) return `${name}是一間只能睡的地方（0 級），不能升級。`
  if (b.level >= b.max_level) return `${name}已經是它的上限 ${b.max_level} 級了。`
  const up = upgradeCostOf(k, b)
  if (!up) return `沒有升到 ${b.level + 1} 級的辦法。`
  const act = activityBlock(k, state, 'home.upgrade')
  if (act) return act
  if (b.level + 1 === 3) {
    const r = residenceEntry(k, b.residence)
    if (!isText(opts.shop)) return '升到三級要先選一樓店面的種類。'
    if (r?.shop_ok && !r.shop_ok.includes(opts.shop)) return r.shop_ok.length > 0 ? `${name}的一樓開不了「${opts.shop}」，只能開：${r.shop_ok.join('、')}。` : `${name}的一樓開不了店。`
  }
  if (payFor(state.money, up.cost, opts.pay) === null) return `升級要 ${formatAmount(up.cost)}，帳戶有 ${formatAmount(state.money.cred)}、現金有 ${formatAmount(state.money.cash)}，不夠。${launderTip(state.money)}`
  return null
}

/** 升級：付錢、開工；工期到了（time.passed）等級 +1，工期內新的房間不能用。 */
export function upgradeDraft(k: Kernel, state: GameState, id: string, opts: UpgradeOpts = {}): ReportDraft {
  const block = upgradeBlock(k, state, id, opts)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = h.bases[id]!
  const up = upgradeCostOf(k, b)!
  const pool = payFor(state.money, up.cost, opts.pay)!
  const to = b.level + 1
  b.construction = { to, done_at: nowOf(state) + up.days * 1440 }
  if (to === 3 && isText(opts.shop)) b.shop = opts.shop
  const changes: Change[] = [...(up.cost > 0 ? [{ op: pool, delta: -up.cost } as Change] : []), writeHome(h)]
  const text = `你開始把${nameOf(k, b)}升到 ${to} 級，付了 ${formatAmount(up.cost)}（${POOL_NAME[pool]}），工期 ${up.days} 天；施工期間新的房間不能用，原本的照舊。`
  return draftOf(state, 'home.upgrade', changes, 'started', text, { data: { base: id, to, cost: up.cost, days: up.days, ...(b.shop ? { shop: b.shop } : {}) } })
}

// ---- 改裝 ----

export interface ModOpts {
  pay?: Pool
}

export function addModBlock(k: Kernel, state: GameState, id: string, mod: string, opts: ModOpts = {}): string | null {
  const h = readHome(state)
  const b = h.bases[id]
  if (!b) return `你沒有 ${id} 這個住處。`
  const m = modEntry(k, mod)
  if (!m) return `沒有 ${mod} 這種改裝。`
  const name = nameOf(k, b)
  if (b.mods.includes(mod)) return `${name}已經裝了${m.name}。`
  if (b.construction) return `${name}還在施工，完工之前不能再動。`
  const act = activityBlock(k, state, 'home.mod')
  if (act) return act
  if (payFor(state.money, m.cost, opts.pay) === null) return `裝${m.name}要 ${formatAmount(m.cost)}，帳戶有 ${formatAmount(state.money.cred)}、現金有 ${formatAmount(state.money.cash)}，不夠。${launderTip(state.money)}`
  return null
}

/** 改裝：一項一項加，不改等級；付錢、開工，工期到了才生效。 */
export function addModDraft(k: Kernel, state: GameState, id: string, mod: string, opts: ModOpts = {}): ReportDraft {
  const block = addModBlock(k, state, id, mod, opts)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = h.bases[id]!
  const m = modEntry(k, mod)!
  const pool = payFor(state.money, m.cost, opts.pay)!
  b.construction = { to: mod, done_at: nowOf(state) + m.days * 1440 }
  const changes: Change[] = [...(m.cost > 0 ? [{ op: pool, delta: -m.cost } as Change] : []), writeHome(h)]
  const text = `你請人替${nameOf(k, b)}加裝${m.name}，付了 ${formatAmount(m.cost)}（${POOL_NAME[pool]}），工期 ${m.days} 天。`
  return draftOf(state, 'home.mod', changes, 'started', text, { kind: 'deal', data: { base: id, mod, cost: m.cost, days: m.days } })
}

// ---- 補繳 ----

/** 欠繳的房租（欠繳的週數 × 每週的錢）。 */
export const arrearsOwed = (k: Kernel, b: Base): number => b.arrears * weeklyCharge(k, b)

export function payArrearsBlock(k: Kernel, state: GameState, base?: string, opts: { pay?: Pool } = {}): string | null {
  const h = readHome(state)
  const b = pick(h, base)
  if (!b) return base ? `你沒有 ${base} 這個住處。` : '你現在沒有任何住處。'
  if (b.arrears <= 0) return `${nameOf(k, b)}沒有欠房租。`
  const act = activityBlock(k, state, 'home.arrears')
  if (act) return act
  const r = residenceEntry(k, b.residence)
  const owed = arrearsOwed(k, b)
  const pools = r ? residencePools(r) : (['cred', 'cash'] as Pool[])
  if (opts.pay && !pools.includes(opts.pay)) return `${nameOf(k, b)}${opts.pay === 'cash' ? '不收現金' : '只收現金'}。`
  if (payFor(state.money, owed, opts.pay, pools) === null) return `補繳要 ${formatAmount(owed)}（${b.arrears} 週），${pools.map((p) => `${POOL_NAME[p]}有 ${formatAmount(state.money[p])}`).join('、')}，不夠。${launderTip(state.money, pools)}`
  return null
}

/** 補繳：把欠的房租一次付清，欠繳歸零、門鎖立刻打開（不用等到下個週一）。 */
export function payArrearsDraft(k: Kernel, state: GameState, base?: string, opts: { pay?: Pool } = {}): ReportDraft {
  const block = payArrearsBlock(k, state, base, opts)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = pick(h, base)!
  const r = residenceEntry(k, b.residence)
  const owed = arrearsOwed(k, b)
  const pool = payFor(state.money, owed, opts.pay, r ? residencePools(r) : undefined)!
  const weeks = b.arrears
  const wasLocked = b.locked
  b.arrears = 0
  b.locked = false
  // 帳單功能有銷帳入口時，把累積的欠款扣掉同一個數（不然下一週付清時帳單會把它又轉成債，重複收）
  const writeoff: Change[] = owed > 0 && k.changes.ops().includes('bills.writeoff') ? [{ op: 'bills.writeoff', amount: owed } as Change] : []
  const changes: Change[] = [...(owed > 0 ? [{ op: pool, delta: -owed } as Change] : []), ...writeoff, writeHome(h)]
  const text = `你補繳了${nameOf(k, b)}欠的 ${weeks} 週房租 ${formatAmount(owed)}（${POOL_NAME[pool]}）${wasLocked ? '，門鎖立刻換回來了' : ''}。`
  return draftOf(state, 'home.arrears', changes, 'paid', text, { data: { base: b.id, weeks, amount: owed, pool, unlocked: wasLocked } })
}

// ---- 每週帳單（bill.collect、bill.settled 的處理；掛在 index.ts） ----

/** 帳單項目的 id：家是 rent（M2 以來都叫這個），安全屋是 rent:<id>。 */
export const rentLineId = (h: HomeState, b: Pick<Base, 'id'>): string => (h.main === b.id ? 'rent' : `rent:${b.id}`)

type RentLine = { id: string; owner: string; name: string; kind: 'due'; amount: number; order: number; pay: 'cred' | 'cash' | 'either'; behind?: number }

/** 帳單裡每一處一項：租的是房租、買斷的是管理費；金額是 0 的不收。 */
export function rentLines(k: Kernel, state: GameState): RentLine[] {
  const h = readHome(state)
  const rules = homeRules(k)
  const out: RentLine[] = []
  for (const b of Object.values(h.bases)) {
    const amount = weeklyCharge(k, b)
    if (amount <= 0) continue
    const r = residenceEntry(k, b.residence)
    out.push({ id: rentLineId(h, b), owner: 'home', name: `${nameOf(k, b)}的${b.owned ? '管理費' : '房租'}`, kind: 'due', amount, order: rules.rent_order, pay: r ? billPayOf(r) : 'cred', ...(b.arrears > 0 ? { behind: b.arrears } : {}) })
  }
  return out
}

/** 一週結算之後每一處的後果：沒付成就累計欠繳週數，欠到 lock_weeks 週門鎖被換掉；付清（這一週付成了）歸零、門鎖開。回傳要套的變更。 */
export function rentSettled(
  k: Kernel, state: GameState, lines: Array<{ id: string; owner: string; paid: number; unpaid: number; skipped?: true }>, extra?: (h: HomeState) => boolean,
): Change[] {
  const h = readHome(state)
  const rules = homeRules(k)
  // 同一份家園狀態只寫一次（state.ext.home 是整份換掉的）：別的後果（家務沒付成就不再來）由 extra 在同一份上改
  let touched = extra ? extra(h) : false
  for (const b of Object.values(h.bases)) {
    const line = lines.find((l) => l.owner === 'home' && l.id === rentLineId(h, b))
    if (!line || line.skipped) continue
    if (line.unpaid > 0) {
      b.arrears += 1
      b.locked = b.arrears >= rules.lock_weeks
      touched = true
    } else if (b.arrears !== 0 || b.locked) {
      b.arrears = 0
      b.locked = false
      touched = true
    }
  }
  return touched ? [writeHome(h)] : []
}

/** 工期到了的住處（done_at 不晚於 now）。 */
export const finishedBases = (h: HomeState, now: number): Base[] => Object.values(h.bases).filter((b) => b.construction && b.construction.done_at <= now)

