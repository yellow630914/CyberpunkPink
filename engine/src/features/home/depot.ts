// L6 功能 home：寄放處（B049；DOWNTIME 7.13 節「寄放處」、7.2 節「退租與賣掉」、7.7 節「容量變小不擋玩家」；UI 第 12 節；dev/work/M5-fix-bugs.md B049）。
// 寄放處是存檔上的一份清單（HomeState.depot：家具、東西、現金），不是家具、不佔地圖、不在任何一處住處裡，沒有上限、不收費。
// 進去的路（都不擋玩家）：箱子超載時多出來的（overflowOf）、退掉家而沒有別的住處時舊家的一切（gatherInto）、退掉安全屋時那一處的一切；
// 出來的路：有家的那一刻自動搬進來（depotFlush：租、買的第一處、把安全屋設成家、退掉安全屋之後）、人在家裡時玩家自己取用（depotTakeDraft、depotCashDraft）。
// 純函式：資料操作都改傳進來的 HomeState／Base（readHome 的複製品），要提交的報告由呼叫的入口用 writeHome 寫回。
// 設計書沒寫、先這樣讀的（暫定）：
//   - 暗格的內容搬家時：先進新家的暗格（有暗格而且放得下的種）、放不下的進新家的儲物格（擺好與待擺放的箱子都算，從第一個放得下的起）、再放不下進寄放處；
//   - 寄放處的東西放進家裡的箱子只算一般的儲物箱（不含保險箱與暗格）；
//   - 取用要「人在家裡（家的地圖裡）」；取到背包，或直接放進家裡的某個箱子（含保險箱與暗格），不必站在旁邊，容量照 7.7 節。

import type { Change, GameState, ItemStack, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, clone, formatAmount } from '../../core'
import { activityBlock, draftOf } from './draft'
import { insideOf } from './enter'
import { furnDef } from './furn'
import type { Base, Depot, HomeState, PendingFurn } from './model'
import { readHome, writeHome } from './model'
import { roomsInfo } from './rooms'
import type { Box } from './stash'
import { HIDDEN, boxesOf, capacityOf, isLiving, kindKey, livingReason } from './stash'

/** 寄放處取用的報告（kind system，不花時間；DOWNTIME 第 8 節報告表要補）。 */
export const DEPOT_ACTION = 'home.depot'

const itemName = (k: Pick<Kernel, 'content'>, id: string): string => {
  const n = k.content.hasKind('item') && k.content.has('item', id) ? (k.content.get('item', id) as { name?: unknown }).name : undefined
  return typeof n === 'string' && n ? n : id
}
const money = (n: number): string => `C$${formatAmount(n)}`

// ---- 數量 ----

export const depotCounts = (d: Depot): { furniture: number; kinds: number } => ({ furniture: d.furniture.length, kinds: d.stacks.length })
export const depotEmpty = (d: Depot): boolean => d.furniture.length === 0 && d.stacks.length === 0 && d.cash === 0

/** 把一疊東西併進寄放處（id 加實例資料一樣的併成一疊）。 */
export function depotAddStack(d: Depot, s: ItemStack): void {
  const key = kindKey(s)
  const into = d.stacks.find((x) => kindKey(x) === key)
  if (into) into.qty += s.qty
  else d.stacks.push(clone(s))
}

// ---- 家具的編號：搬到別處時 uid 會撞 ----

/** 這一處已經有這個 uid（擺好的或待擺放的）。 */
const uidTaken = (b: Base, uid: string): boolean => b.furniture.some((f) => f.uid === uid) || b.pending.some((p) => p.uid === uid)

/** 一件待擺放的家具搬進這一處：uid 沒撞就保留，撞了換一個新的（回傳最後用的 uid，箱子的內容要跟著改鍵）。 */
function adopt(h: HomeState, b: Base, pf: PendingFurn): string {
  let uid = pf.uid
  while (uidTaken(b, uid)) {
    h.seq += 1
    uid = `f${h.seq}`
  }
  b.pending.push({ ...clone(pf), uid })
  return uid
}

// ---- 放進箱子 ----

interface Fitter {
  /** 放進一般的儲物箱（不含保險箱與暗格）；放不下回 false */
  box(s: ItemStack): boolean
  /** 放進暗格；沒有暗格或放不下回 false */
  hidden(s: ItemStack): boolean
  /** 家裡有沒有保險箱（擺好或待擺放的都算） */
  hasSafe: boolean
}

/** 這一處現在的箱子與容量只算一次（填的過程中家具不變）。 */
function fitterOf(k: Kernel, state: GameState, b: Base): Fitter {
  const rooms = roomsInfo(k, state, b)
  const boxes = boxesOf(k, state, b).map((box) => ({ box, cap: capacityOf(k, state, b, box, rooms) }))
  const tryPut = (id: string, cap: number, s: ItemStack): boolean => {
    const list = b.stash[id] ?? []
    const key = kindKey(s)
    const same = list.find((x) => kindKey(x) === key)
    if (same) {
      same.qty += s.qty
      return true
    }
    if (list.length + 1 > cap) return false
    b.stash[id] = [...list, clone(s)]
    return true
  }
  return {
    box: (s) => boxes.some(({ box, cap }) => box.kind === 'box' && tryPut(box.id, cap, s)),
    hidden: (s) => boxes.some(({ box, cap }) => box.kind === 'hidden' && tryPut(box.id, cap, s)),
    hasSafe: boxes.some(({ box }) => box.kind === 'safe'),
  }
}

// ---- 進寄放處 ----

export interface Gathered {
  furniture: number
  kinds: number
  cash: number
}

/** 把一處的一切收進寄放處：家具（擺好的、待擺放的，含固定設備；保留 uid 與實例資料）、箱子裡的東西（含暗格）、保險箱的現金。這一處清空。 */
export function gatherInto(d: Depot, b: Base): Gathered {
  const before = d.stacks.length
  const rows: PendingFurn[] = [...b.pending, ...b.furniture.map((r): PendingFurn => ({ uid: r.uid, item: r.item, ...(r.data ? { data: clone(r.data) } : {}) }))]
  d.furniture.push(...clone(rows))
  for (const stacks of Object.values(b.stash)) for (const s of stacks) depotAddStack(d, s)
  const cash = b.safe_cash
  d.cash += cash
  b.furniture = []
  b.pending = []
  b.stash = {}
  b.safe_cash = 0
  b.rooms = {}
  return { furniture: rows.length, kinds: d.stacks.length - before, cash }
}

/** 一句「家具 N 件、東西 N 種、現金 C$X 收進了寄放處。」；什麼都沒有是 null。 */
export function gatheredLine(g: Gathered): string | null {
  const parts = [g.furniture > 0 ? `家具 ${g.furniture} 件` : '', g.kinds > 0 ? `東西 ${g.kinds} 種` : '', g.cash > 0 ? `現金 ${money(g.cash)}` : ''].filter(Boolean)
  return parts.length > 0 ? `${parts.join('、')}收進了寄放處。` : null
}

/**
 * 容量變小不擋玩家（7.7 節）：每一個已經擺好的箱子，種數超過「現在的」容量時，從最後放進去的種類起拿出來放進寄放處，直到放得下。
 * b 要是改完之後的樣子（家具、房間用途都已經改好）：容量用改完之後的算。待擺放的箱子（沒有位置）不檢查，擺好時才查。回傳報告的句子（一個箱子一句）。
 */
export function overflowOf(k: Kernel, state: GameState, b: Base, d: Depot): string[] {
  const rooms = roomsInfo(k, state, b)
  const lines: string[] = []
  for (const box of boxesOf(k, state, b)) {
    if (box.pending || box.kind === 'hidden') continue
    const list = b.stash[box.id]
    if (!list) continue
    const cap = capacityOf(k, state, b, box, rooms)
    if (list.length <= cap) continue
    const out = list.splice(cap)
    if (list.length === 0) delete b.stash[box.id]
    for (const s of out) depotAddStack(d, s)
    lines.push(`${box.name}放不下的 ${out.length} 種，先放進寄放處了。`)
  }
  return lines
}

// ---- 搬家（舊家的一切跟著走，不經寄放處；退掉家而還有別的住處時也是） ----

export interface Carried {
  /** 搬過去的家具件數（含固定設備與待擺放的） */
  moved: number
  /** 暗格的內容去了哪：新家的暗格、新家的儲物格、寄放處（種數） */
  hidden: { hidden: number; boxes: number; depot: number }
}

/**
 * 舊家的東西搬到新家：家具全部收起來進新家的待擺放（保留 uid 與實例資料；uid 撞了換新的），箱子連內容一起搬，保險箱的現金進新家的保險箱現金；
 * 暗格的內容照 depot.ts 檔頭的讀法（新家的暗格、新家的儲物格、寄放處）。改的是傳進來的 h 上的兩處。
 */
export function carryOver(k: Kernel, state: GameState, h: HomeState, from: Base, to: Base): Carried {
  const moved = from.furniture.length + from.pending.length
  const rows: PendingFurn[] = [...from.pending, ...from.furniture.map((r): PendingFurn => ({ uid: r.uid, item: r.item, ...(r.data ? { data: clone(r.data) } : {}) }))]
  const remap = new Map<string, string>()
  for (const pf of rows) remap.set(pf.uid, adopt(h, to, pf))
  const hiddenStacks = from.stash[HIDDEN] ?? []
  for (const [box, stacks] of Object.entries(from.stash)) {
    if (box === HIDDEN) continue
    const key = remap.get(box) ?? box
    to.stash[key] = [...(to.stash[key] ?? []), ...stacks]
  }
  to.safe_cash += from.safe_cash
  from.stash = {}
  from.safe_cash = 0
  from.furniture = []
  from.pending = []
  from.rooms = {}
  const out: Carried['hidden'] = { hidden: 0, boxes: 0, depot: 0 }
  if (hiddenStacks.length > 0) {
    const fit = fitterOf(k, state, to)
    for (const s of hiddenStacks) {
      if (fit.hidden(s)) out.hidden += 1
      else if (fit.box(s)) out.boxes += 1
      else {
        depotAddStack(h.depot, s)
        out.depot += 1
      }
    }
  }
  return { moved, hidden: out }
}

// ---- 有家之後自動搬進來 ----

export interface Flushed {
  furniture: number
  kinds: number
  cash: number
  /** 沒搬完的 */
  left: { kinds: number; cash: number }
}

/**
 * 有家的那一刻（租或買的第一處、把安全屋設成家、退掉安全屋之後）：寄放處的家具進家的待擺放（保留實例）、東西放進家裡的箱子（每一種挑第一個放得下的，放不下的留著）、
 * 現金進保險箱（沒有保險箱就留著）。改的是 h.depot 與傳進來的家 b。
 */
export function depotFlush(k: Kernel, state: GameState, h: HomeState, b: Base): Flushed {
  const d = h.depot
  const out: Flushed = { furniture: 0, kinds: 0, cash: 0, left: { kinds: 0, cash: 0 } }
  if (depotEmpty(d)) return out
  // 家具先搬：待擺放的箱子也算家裡的箱子，下面的東西可以放進去
  for (const pf of d.furniture) adopt(h, b, pf)
  out.furniture = d.furniture.length
  d.furniture = []
  const fit = fitterOf(k, state, b)
  const left: ItemStack[] = []
  for (const s of d.stacks) {
    if (fit.box(s)) out.kinds += 1
    else left.push(s)
  }
  d.stacks = left
  if (d.cash > 0 && fit.hasSafe) {
    b.safe_cash += d.cash
    out.cash = d.cash
    d.cash = 0
  }
  out.left = { kinds: d.stacks.length, cash: d.cash }
  return out
}

/** 「寄放處的東西搬進新家了：家具 N 件、東西 N 種。」加沒搬完的「還剩…留在寄放處。」；沒有東西可搬是空陣列。 */
export function flushedLines(f: Flushed): string[] {
  const out: string[] = []
  if (f.furniture > 0 || f.kinds > 0 || f.cash > 0) out.push(`寄放處的東西搬進新家了：家具 ${f.furniture} 件、東西 ${f.kinds} 種${f.cash > 0 ? `、現金 ${money(f.cash)}` : ''}。`)
  const rest = [f.left.kinds > 0 ? `東西 ${f.left.kinds} 種` : '', f.left.cash > 0 ? `現金 ${money(f.left.cash)}` : ''].filter(Boolean)
  if (rest.length > 0) out.push(`還剩${rest.join('、')}留在寄放處。`)
  return out
}

// ---- 看 ----

export interface DepotView {
  furniture: Array<{ uid: string; item: string; name: string }>
  stacks: Array<{ item: string; name: string; qty: number; data?: Record<string, unknown>; key: string }>
  cash: number
  counts: { furniture: number; kinds: number }
  empty: boolean
  /** 現在拿得出來嗎：人在家裡（家的地圖裡）才行 */
  can_take: boolean
  /** 拿不出來的原因（完整一句）；拿得出來是 null */
  why: string | null
}

const NO_HOME = '你現在沒有家：寄放處的東西要等有了住處才拿得出來。'
const NOT_INSIDE = '要回到家裡才拿得出寄放處的東西。'

/** 取用的門檻：有家、人在家的地圖裡；回原因。 */
function takeGate(state: GameState): string | null {
  const h = readHome(state)
  if (!h.main || !h.bases[h.main]) return NO_HOME
  const inside = insideOf(state)
  return inside && inside.base === h.main ? null : NOT_INSIDE
}

/** 寄放處的畫面資料（主畫面的儲物面板、家具分頁的寄放處入口、箱子面板下方的「寄放處」一列）。 */
export function depotView(k: Kernel, state: GameState): DepotView {
  const d = readHome(state).depot
  const why = takeGate(state)
  return {
    furniture: d.furniture.map((f) => ({ uid: f.uid, item: f.item, name: furnDef(k, f.item)?.name ?? itemName(k, f.item) })),
    stacks: d.stacks.map((s) => ({ item: s.id, name: itemName(k, s.id), qty: s.qty, ...(s.data ? { data: clone(s.data) } : {}), key: kindKey(s) })),
    cash: d.cash, counts: depotCounts(d), empty: depotEmpty(d), can_take: why === null, why,
  }
}

// ---- 取用 ----

export interface DepotTakeReq {
  /** 哪一種：物品的 id；有好幾種（實例資料不同）時用 key 指名 */
  item?: string
  /** depotView 的 stacks[].key */
  key?: string
  /** 沒寫是 1 */
  qty?: number
  /** 'bag'（背包）或家裡某個儲物格的 id（儲物家具的 uid 或 'hidden'） */
  to: 'bag' | string
}

function pickDepotStack(d: Depot, req: Pick<DepotTakeReq, 'item' | 'key'>): ItemStack | undefined {
  if (req.key !== undefined) return d.stacks.find((s) => kindKey(s) === req.key && (req.item === undefined || s.id === req.item))
  if (req.item === undefined) return undefined
  return d.stacks.find((s) => s.id === req.item && !s.data) ?? d.stacks.find((s) => s.id === req.item)
}

function boxTarget(k: Kernel, state: GameState, home: Base, id: string): { box: Box; cap: number } | { reason: string } {
  const box = boxesOf(k, state, home).find((x) => x.id === id)
  if (!box) return { reason: id === HIDDEN ? '家裡沒有暗格。' : '家裡沒有這個儲物格。' }
  return { box, cap: capacityOf(k, state, home, box) }
}

export function depotTakeBlock(k: Kernel, state: GameState, req: DepotTakeReq): string | null {
  const act = activityBlock(k, state, DEPOT_ACTION)
  if (act) return act
  const gate = takeGate(state)
  if (gate) return gate
  const h = readHome(state)
  const qty = req.qty === undefined ? 1 : req.qty
  if (!Number.isInteger(qty) || qty <= 0) return '數量要是 1 以上的整數。'
  const s = pickDepotStack(h.depot, req)
  if (!s) return req.item !== undefined ? `寄放處裡沒有${itemName(k, req.item)}。` : '要說是寄放處的哪一種東西。'
  if (s.qty < qty) return `寄放處裡的${itemName(k, s.id)}只有 ${s.qty} 個。`
  if (req.to === 'bag') return null
  if (isLiving(k, s)) return livingReason(k, s.id)
  const home = h.bases[h.main!]!
  const t = boxTarget(k, state, home, req.to)
  if ('reason' in t) return t.reason
  const list = home.stash[req.to] ?? []
  if (!list.some((x) => kindKey(x) === kindKey(s)) && list.length + 1 > t.cap) return `${t.box.name}放不下了（${list.length}／${t.cap} 種）。`
  return null
}

/** 把寄放處的一疊東西拿出來：放進背包，或直接放進家裡的某個箱子（不必站在旁邊）。 */
export function depotTakeDraft(k: Kernel, state: GameState, req: DepotTakeReq): ReportDraft {
  const block = depotTakeBlock(k, state, req)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const d = h.depot
  const s = pickDepotStack(d, req)!
  const qty = req.qty === undefined ? 1 : req.qty
  const data = s.data ? clone(s.data) : undefined
  const id = s.id
  s.qty -= qty
  if (s.qty <= 0) d.stacks = d.stacks.filter((x) => x !== s)
  const changes: Change[] = []
  let where: string
  if (req.to === 'bag') {
    changes.push({ op: 'item', id, qty, ...(data ? { data } : {}) })
    where = '放進了背包'
  } else {
    const home = h.bases[h.main!]!
    const list = (home.stash[req.to] ??= [])
    const key = kindKey({ id, ...(data ? { data } : {}) })
    const into = list.find((x) => kindKey(x) === key)
    if (into) into.qty += qty
    else list.push({ id, qty, ...(data ? { data } : {}) })
    where = `放進了${boxesOf(k, state, home).find((x) => x.id === req.to)!.name}`
  }
  changes.push(writeHome(h))
  const text = `你從寄放處拿出${itemName(k, id)} ×${qty}，${where}。`
  return draftOf(state, DEPOT_ACTION, changes, 'take', text, { kind: 'system', data: { item: id, qty, to: req.to } })
}

// ---- 現金：存進保險箱才算你的錢 ----

export interface DepotCashReq {
  /** 存多少；沒寫是全部 */
  amount?: number
}

export function depotCashBlock(k: Kernel, state: GameState, req: DepotCashReq = {}): string | null {
  const act = activityBlock(k, state, DEPOT_ACTION)
  if (act) return act
  const gate = takeGate(state)
  if (gate) return gate
  const h = readHome(state)
  if (h.depot.cash <= 0) return '寄放處裡沒有現金。'
  const amount = req.amount === undefined ? h.depot.cash : req.amount
  if (!Number.isInteger(amount) || amount <= 0) return '金額要是 1 以上的整數。'
  if (amount > h.depot.cash) return `寄放處裡的現金只有 ${money(h.depot.cash)}。`
  const home = h.bases[h.main!]!
  if (!boxesOf(k, state, home).some((x) => x.kind === 'safe')) return '家裡沒有保險箱：寄放處的現金要存進保險箱才算你的錢。'
  return null
}

/** 把寄放處的現金存進家裡的保險箱（不能直接領出來花）。 */
export function depotCashDraft(k: Kernel, state: GameState, req: DepotCashReq = {}): ReportDraft {
  const block = depotCashBlock(k, state, req)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const amount = req.amount === undefined ? h.depot.cash : req.amount
  h.depot.cash -= amount
  h.bases[h.main!]!.safe_cash += amount
  const text = `你把寄放處的 ${money(amount)} 現金存進了保險箱。`
  return draftOf(state, DEPOT_ACTION, [writeHome(h)], 'cash', text, { kind: 'system', data: { amount } })
}
