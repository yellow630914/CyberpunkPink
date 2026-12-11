// L6 功能 home：儲物（M5-home-furnish；DOWNTIME 7.7 節；dev/adr/0020 第十節、V49）。
// 每件儲物家具（置物箱、衣櫃、鐵皮櫃、倉庫貨架、保險箱）一格，容量以「種」算（物品 id 加實例資料不一樣就算不同種，數量不限）；
// 倉庫用途的房間容量 +25%（捨去）；保險箱可以放現金晶片（safe_cash，不算身上的錢）；暗格是改裝（stash），容量在規則表 hidden_slots（4 種），在大門以外任何一格都能開。
// 存取要人在那一處的地圖裡、站在那件家具旁邊（設計書沒寫保險箱要不要站旁邊：先都要）。零級的地方沒有版面，也就沒有儲物。
// 存取不出報告（DOWNTIME 第 8 節）：做成 kind system 的報告 home.stash，摘要一句。純函式。

import type { Change, GameState, ItemStack, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, clone, findByUid, formatAmount, isRecord, productOf, stackPart } from '../../core'
import { insideOf } from './enter'
import type { FurnDef } from './furn'
import { defOfRow, isBox, layoutAt, roomAtCell, rowCells } from './furn'
import type { Base, FurnitureRow } from './model'
import { homeRules, modEntry, readHome, residenceEntry, writeHome } from './model'
import { activityBlock, draftOf } from './draft'
import { pickBase, roomsInfo } from './rooms'

export const STASH_ACTION = 'home.stash'
export const HIDDEN = 'hidden'

/** 背包裡要擺的那一疊：指名了就那一疊；沒指名先拿沒有實例資料的，再拿第一疊有的。 */
export function pickStack(inv: readonly ItemStack[], item: string, stack?: string): ItemStack | undefined {
  if (stack !== undefined) return findByUid(inv, item, stack)
  return inv.find((s) => s.id === item && !s.data) ?? inv.find((s) => s.id === item)
}

/**
 * 身上穿著、戴著、帶著的東西（0fj、0id：夥伴也算，不管人在不在身邊）：讀每個隊員 actor.ext.gear 的 worn／acc／carry（gear 功能的資料格式，和 trade 一樣只認格式、不 import）。
 * 值是物品 id（沒有實例資料的那一疊）或成品的 uid；連身衣佔兩格，同一件算一件。存進箱子前先擋掉，不要存了之後才由裝備把格子清掉、寫「脫下來了」。
 */
function wornValues(state: GameState): string[] {
  const out: string[] = []
  // 所有角色的穿著都算（夥伴不論這一刻在不在身邊，例如留在賭船上的）：gear/stale.ts 清「已經不在背包」的格子也是看全部角色，這裡的擋法要和它一致
  for (const id of new Set<string>([...state.party, ...(state.pc ? [state.pc] : []), ...Object.keys(state.actors)])) {
    const gear = state.actors[id]?.ext.gear
    if (!isRecord(gear)) continue
    const mine = new Set<string>()
    for (const group of ['worn', 'acc', 'carry'] as const) {
      const slots = gear[group]
      if (isRecord(slots)) for (const v of Object.values(slots)) if (typeof v === 'string') mine.add(v)
    }
    out.push(...mine)
  }
  return out
}
const wornCountOf = (state: GameState, value: string): number => wornValues(state).filter((v) => v === value).length

/** 背包裡的東西不只物品：設計圖（武器框、護甲）、零件、構裝、SKIN、快駭、甲板都有名字，不露代號（0i7）。 */
const NAME_KINDS = ['item', 'blueprint', 'part', 'construct', 'skin', 'quickhack', 'deck'] as const
const itemName = (k: Pick<Kernel, 'content'>, id: string): string => {
  for (const kind of NAME_KINDS) {
    if (!k.content.hasKind(kind) || !k.content.has(kind, id)) continue
    const n = (k.content.get(kind, id) as { name?: unknown }).name
    if (typeof n === 'string' && n) return n
  }
  return id
}

/**
 * 這一疊是活的嗎（DOWNTIME 7.7：生體件不能放進箱子，它是活的）：零件（內容的或內嵌的未登錄零件）材質是 bio、物品的貿易類別或標籤是 bio、
 * 組裝成品（背包裡 id 是設計圖）的零件全是生體件。
 */
export function isLiving(k: Pick<Kernel, 'content'>, s: Pick<ItemStack, 'id' | 'data'>): boolean {
  const part = stackPart(k.content, { id: s.id, qty: 1, ...(s.data ? { data: s.data } : {}) })
  if (part) return part.material === 'bio'
  if (k.content.hasKind('item') && k.content.has('item', s.id)) {
    const it = k.content.get('item', s.id) as { trade_category?: unknown; tags?: unknown }
    return it.trade_category === 'bio' || (Array.isArray(it.tags) && it.tags.includes('bio'))
  }
  if (k.content.hasKind('blueprint') && k.content.has('blueprint', s.id)) return productOf(k.content, s.id, s.data)?.allBio === true
  return false
}

/** 生體件放不進箱子（暗格、保險箱也一樣）的那一句。 */
export const livingReason = (k: Pick<Kernel, 'content'>, item: string): string => `${itemName(k, item)}是活的生體件，不能放進箱子。`

const canon = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((key) => `${JSON.stringify(key)}:${canon((v as Record<string, unknown>)[key])}`).join(',')}}`
  return JSON.stringify(v) ?? 'null'
}

/** 「一種」的鍵：物品 id 加實例資料（沒有資料就只有 id）。 */
export const kindKey = (s: Pick<ItemStack, 'id' | 'data'>): string => (s.data ? `${s.id}#${canon(s.data)}` : s.id)

/** 一個儲物格。 */
export interface Box {
  /** 儲物家具的 uid，或 'hidden'（暗格） */
  id: string
  kind: 'box' | 'safe' | 'hidden'
  name: string
  item?: string
  row?: FurnitureRow
  def?: FurnDef
  /** 在哪一間房（區塊的字母） */
  room?: string
  /** 還在「待擺放」清單裡（搬家帶過來、還沒擺）：沒有位置，人在這一處的地圖裡就拿得到，不用站在旁邊 */
  pending?: true
}

/** 暗格的容量：蓋好的改裝裡有 effect.key 是 stash 的；沒有是 null。 */
export function hiddenCapacity(k: Kernel, b: Pick<Base, 'mods'>): number | null {
  for (const id of b.mods) {
    const m = modEntry(k, id)
    if (m && m.effect.key === 'stash') return typeof m.effect.value === 'number' && m.effect.value > 0 ? Math.floor(m.effect.value) : homeRules(k).hidden_slots
  }
  return null
}

/** 這一處所有的儲物格（儲物家具照擺的順序，暗格在最後）。 */
export function boxesOf(k: Kernel, _state: Pick<GameState, 'ext' | 'rules'>, b: Base): Box[] {
  const layout = layoutAt(k, b, b.level, homeRules(k).slots_default)
  const out: Box[] = []
  for (const row of b.furniture) {
    const def = defOfRow(k, row)
    if (!isBox(def)) continue
    const room = layout ? roomAtCell(layout, row.sheet, row.x, row.y)?.zone : undefined
    out.push({ id: row.uid, kind: def.safe ? 'safe' : 'box', name: def.name, item: row.item, row, def, ...(room ? { room } : {}) })
  }
  // 待擺放的箱子（搬家帶過來的）：內容照樣在、可以取用
  for (const p of b.pending) {
    const def = defOfRow(k, p)
    if (!isBox(def)) continue
    out.push({ id: p.uid, kind: def.safe ? 'safe' : 'box', name: def.name, item: p.item, def, pending: true })
  }
  if (hiddenCapacity(k, b) !== null) out.push({ id: HIDDEN, kind: 'hidden', name: '暗格' })
  return out
}

/** 一個格子的容量（種）：倉庫用途的房間裡的置物格 +store_bonus（捨去）；保險箱與暗格照寫的。 */
export function capacityOf(k: Kernel, state: GameState, b: Base, box: Box, rooms = roomsInfo(k, state, b)): number {
  if (box.kind === 'hidden') return hiddenCapacity(k, b) ?? 0
  const cap = box.def!.storage
  if (box.kind === 'safe') return cap
  const store = box.room ? rooms.find((r) => r.zone === box.room)?.use?.id === 'storeroom' : false
  return store ? Math.floor(cap * (1 + homeRules(k).store_bonus) + 1e-9) : cap
}

/** 一個格子裡的東西（沒有是空陣列）。 */
export const stacksOf = (b: Base, box: string): ItemStack[] => b.stash[box] ?? []

/** 這一處的儲物裡某件物品一共有幾個（所有格子，含保險箱與暗格）。 */
export function stashCount(b: Pick<Base, 'stash'>, item: string): number {
  let n = 0
  for (const list of Object.values(b.stash)) for (const s of list) if (s.id === item) n += s.qty
  return n
}

// ---- 給組裝的：箱子算背包的延伸（M5-home-links；DOWNTIME 7.7） ----

/** 一疊的指名編號：有實例資料 uid 的用它，沒有的用「箱子的 id:那一種的鍵」（同一個箱子裡一種只有一疊，所以不會重複）。 */
export function stockUid(box: string, s: ItemStack): string {
  return typeof s.data?.uid === 'string' && s.data.uid ? s.data.uid : `${box}:${kindKey(s)}`
}

/** 這一處不在保險箱與暗格的箱子裡的每一疊（帶 data.uid，給 craft.stock 的回答與 home_take 用）。 */
export function craftStock(k: Kernel, state: GameState, b: Base): ItemStack[] {
  const out: ItemStack[] = []
  for (const box of boxesOf(k, state, b)) {
    if (box.kind !== 'box') continue
    for (const s of stacksOf(b, box.id)) out.push({ id: s.id, qty: s.qty, data: { ...(s.data ? clone(s.data) : {}), uid: stockUid(box.id, s) } })
  }
  return out
}

/** 從箱子拿走 uid 指名的那一疊的 qty 個（最多拿到它有的；找不到回 0）。改的是傳進來的 base（readHome 的複製品）。回傳實際拿走的個數。 */
export function takeStock(k: Kernel, state: GameState, b: Base, uid: string, qty: number): number {
  for (const box of boxesOf(k, state, b)) {
    if (box.kind !== 'box') continue
    const list = stacksOf(b, box.id)
    const s = list.find((x) => stockUid(box.id, x) === uid)
    if (!s) continue
    const take = Math.min(qty, s.qty)
    s.qty -= take
    if (s.qty <= 0) {
      b.stash[box.id] = list.filter((x) => x !== s)
      if (b.stash[box.id]!.length === 0) delete b.stash[box.id]
    }
    return take
  }
  return 0
}

/** 這一處指名的那一疊還有幾個（不在保險箱與暗格的箱子裡）。 */
export function stockLeft(k: Kernel, state: GameState, b: Base, uid: string): number {
  return craftStock(k, state, b).find((s) => s.data?.uid === uid)?.qty ?? 0
}

// ---- 站的位置 ----

/** 人現在在這一處的地圖裡站的那一格；不在是 null。 */
function standing(state: GameState, b: Base): { sheet: string; x: number; y: number } | null {
  const inside = insideOf(state)
  const at = state.maps.at
  return inside && inside.base === b.id && at && at.map === inside.map ? { sheet: at.sheet, x: at.x, y: at.y } : null
}

/** 站在家具旁邊（四鄰格）。 */
export function adjacentTo(k: Kernel, row: FurnitureRow, at: { sheet: string; x: number; y: number }): boolean {
  if (row.sheet !== at.sheet) return false
  return rowCells(k, row).some((c) => Math.abs(c.x - at.x) + Math.abs(c.y - at.y) === 1)
}

function reachBlock(k: Kernel, state: GameState, b: Base, box: Box): string | null {
  const at = standing(state, b)
  if (!at) return '要在家的地圖裡才能存取，先進門。'
  if (box.kind === 'hidden') {
    const layout = layoutAt(k, b, b.level, homeRules(k).slots_default)
    return layout?.sheets[at.sheet]?.markerAt(at.x, at.y)?.mark === 'E' ? '大門口不能開暗格，走進屋裡再開。' : null
  }
  if (box.pending) return null
  return adjacentTo(k, box.row!, at) ? null : `要站在${box.name}旁邊才能存取。`
}

// ---- 看 ----

export interface StashStackView {
  /** 這一種的鍵（kindKey）：拿出來時指名用 */
  key: string
  item: string
  name: string
  qty: number
  data?: Record<string, unknown>
}

export interface StashBoxView {
  id: string
  kind: Box['kind']
  name: string
  item?: string
  room?: string
  /** 容量與用掉的種數 */
  capacity: number
  used: number
  stacks: StashStackView[]
  /** 人現在拿得到這一格（在地圖裡、站在旁邊） */
  reachable: boolean
}

export interface StashView {
  base: string
  boxes: StashBoxView[]
  /** 置物格的容量合計（種）、保險箱的、暗格的 */
  kinds: number
  safe: number
  hidden: number
  /** 保險箱裡的現金晶片 */
  safe_cash: number
  /** 這一處有沒有保險箱 */
  has_safe: boolean
}

/** 儲物的畫面資料：每個格子的容量、用掉幾種、裡面有什麼、現在拿不拿得到。base 不寫是人在的那一處，再沒有是家。 */
export function stashView(k: Kernel, state: GameState, baseId?: string): StashView | null {
  const b = pickBase(state, baseId)
  if (!b) return null
  const rooms = roomsInfo(k, state, b)
  const boxes = boxesOf(k, state, b).map((box): StashBoxView => ({
    id: box.id, kind: box.kind, name: box.name, ...(box.item ? { item: box.item } : {}), ...(box.room ? { room: box.room } : {}),
    capacity: capacityOf(k, state, b, box, rooms), used: stacksOf(b, box.id).length,
    stacks: stacksOf(b, box.id).map((s) => ({ key: kindKey(s), item: s.id, name: itemName(k, s.id), qty: s.qty, ...(s.data ? { data: clone(s.data) } : {}) })),
    reachable: reachBlock(k, state, b, box) === null,
  }))
  const sum = (kind: Box['kind']): number => boxes.filter((x) => x.kind === kind).reduce((n, x) => n + x.capacity, 0)
  return { base: b.id, boxes, kinds: sum('box'), safe: sum('safe'), hidden: sum('hidden'), safe_cash: b.safe_cash, has_safe: boxes.some((x) => x.kind === 'safe') }
}

// ---- 放進去 ----

export interface StashPutReq {
  base?: string
  /** 哪個格子：儲物家具的 uid 或 'hidden' */
  box: string
  item: string
  qty?: number
  /** 背包裡有實例資料的那一疊用 data.uid 指名 */
  stack?: string
}

function boxBlock(k: Kernel, state: GameState, b: Base, id: string): { box: Box } | { reason: string } {
  const box = boxesOf(k, state, b).find((x) => x.id === id)
  if (!box) return { reason: id === HIDDEN ? `${residenceEntry(k, b.residence)?.name ?? b.id}沒有暗格。` : '這一處沒有這個儲物格。' }
  return { box }
}

const qtyOf = (n: number | undefined): number => (n === undefined ? 1 : n)

export function stashPutBlock(k: Kernel, state: GameState, req: StashPutReq): string | null {
  const b = pickBase(state, req.base)
  if (!b) return '你沒有可以存東西的住處。'
  const act = activityBlock(k, state, STASH_ACTION)
  if (act) return act
  const found = boxBlock(k, state, b, req.box)
  if ('reason' in found) return found.reason
  const { box } = found
  const qty = qtyOf(req.qty)
  if (!Number.isInteger(qty) || qty <= 0) return '數量要是 1 以上的整數。'
  const reach = reachBlock(k, state, b, box)
  if (reach) return reach
  const stack = pickStack(state.inventory, req.item, req.stack)
  if (!stack) return `背包裡沒有${itemName(k, req.item)}。`
  if (stack.qty < qty) return `背包裡的${itemName(k, req.item)}只有 ${stack.qty} 個。`
  if (isLiving(k, stack)) return livingReason(k, stack.id)
  // 穿著、戴著、帶著的不能存（0fj）：先脫下來；有帶實例資料的那一件看它的 uid，沒有的看這一種穿了幾件、背包裡剩下可以放的有幾個
  const uid = typeof stack.data?.uid === 'string' ? stack.data.uid : undefined
  if (uid !== undefined ? wornCountOf(state, uid) > 0 : qty > stack.qty - wornCountOf(state, stack.id)) {
    const free = uid !== undefined ? 0 : Math.max(0, stack.qty - wornCountOf(state, stack.id))
    return free > 0 ? `${itemName(k, req.item)}有 ${stack.qty - free} 個穿在身上，能放的只有 ${free} 個；其餘的先脫下來。` : `${itemName(k, req.item)}正穿戴在身上，先脫下來才能放進箱子。`
  }
  const have = stacksOf(b, box.id)
  const key = kindKey(stack)
  if (!have.some((s) => kindKey(s) === key)) {
    const cap = capacityOf(k, state, b, box)
    if (have.length + 1 > cap) return `${box.name}放不下了（${have.length}／${cap} 種）。`
  }
  return null
}

/** 把背包裡的東西放進儲物格；同一種（id 加實例資料一樣）併成一疊，不佔新的一種。 */
export function stashPutDraft(k: Kernel, state: GameState, req: StashPutReq): ReportDraft {
  const block = stashPutBlock(k, state, req)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = h.bases[pickBase(state, req.base)!.id]!
  const stack = pickStack(state.inventory, req.item, req.stack)!
  const qty = qtyOf(req.qty)
  const list = (b.stash[req.box] ??= [])
  const key = kindKey(stack)
  const into = list.find((s) => kindKey(s) === key)
  if (into) into.qty += qty
  else list.push({ id: stack.id, qty, ...(stack.data ? { data: clone(stack.data) } : {}) })
  const take: Change = typeof stack.data?.uid === 'string' ? { op: 'item', id: stack.id, qty: -qty, data: { uid: stack.data.uid } } : { op: 'item', id: stack.id, qty: -qty }
  const boxName = boxesOf(k, state, b).find((x) => x.id === req.box)!.name
  const text = `你把${itemName(k, stack.id)} ×${qty} 放進${boxName}。`
  return draftOf(state, STASH_ACTION, [take, writeHome(h)], 'put', text, { kind: 'system', data: { base: b.id, box: req.box, item: stack.id, qty } })
}

// ---- 拿出來 ----

export interface StashTakeReq {
  base?: string
  box: string
  item: string
  qty?: number
  /** 那一種的鍵（stashView 的 stacks[].key）；沒寫就是這個物品沒有實例資料的那一種，再沒有就是第一種 */
  key?: string
}

function takeFrom(b: Base, req: StashTakeReq): ItemStack | undefined {
  const list = stacksOf(b, req.box)
  if (req.key !== undefined) return list.find((s) => kindKey(s) === req.key && s.id === req.item)
  return list.find((s) => s.id === req.item && !s.data) ?? list.find((s) => s.id === req.item)
}

export function stashTakeBlock(k: Kernel, state: GameState, req: StashTakeReq): string | null {
  const b = pickBase(state, req.base)
  if (!b) return '你沒有可以存東西的住處。'
  const act = activityBlock(k, state, STASH_ACTION)
  if (act) return act
  const found = boxBlock(k, state, b, req.box)
  if ('reason' in found) return found.reason
  const qty = qtyOf(req.qty)
  if (!Number.isInteger(qty) || qty <= 0) return '數量要是 1 以上的整數。'
  const reach = reachBlock(k, state, b, found.box)
  if (reach) return reach
  const s = takeFrom(b, req)
  if (!s) return `${found.box.name}裡沒有${itemName(k, req.item)}。`
  if (s.qty < qty) return `${found.box.name}裡的${itemName(k, req.item)}只有 ${s.qty} 個。`
  return null
}

/** 從儲物格拿回背包。 */
export function stashTakeDraft(k: Kernel, state: GameState, req: StashTakeReq): ReportDraft {
  const block = stashTakeBlock(k, state, req)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = h.bases[pickBase(state, req.base)!.id]!
  const s = takeFrom(b, req)!
  const qty = qtyOf(req.qty)
  const data = s.data ? clone(s.data) : undefined
  s.qty -= qty
  if (s.qty <= 0) {
    b.stash[req.box] = stacksOf(b, req.box).filter((x) => x !== s)
    if (b.stash[req.box]!.length === 0) delete b.stash[req.box]
  }
  const give: Change = { op: 'item', id: req.item, qty, ...(data ? { data } : {}) }
  const boxName = boxesOf(k, state, b).find((x) => x.id === req.box)!.name
  const text = `你從${boxName}拿出${itemName(k, req.item)} ×${qty}。`
  return draftOf(state, STASH_ACTION, [give, writeHome(h)], 'take', text, { kind: 'system', data: { base: b.id, box: req.box, item: req.item, qty } })
}

// ---- 保險箱的現金晶片 ----

export interface StashCashReq {
  base?: string
  /** 正的是從身上的現金放進保險箱，負的是拿出來 */
  amount: number
  /** 站在哪一個保險箱旁邊（uid）；沒寫是任何一個站得到旁邊的 */
  box?: string
}

function safeNear(k: Kernel, state: GameState, b: Base, id?: string): { box?: Box; reason?: string } {
  const safes = boxesOf(k, state, b).filter((x) => x.kind === 'safe' && (id === undefined || x.id === id))
  if (safes.length === 0) return { reason: '這一處沒有保險箱。' }
  const near = safes.find((x) => reachBlock(k, state, b, x) === null)
  return near ? { box: near } : { reason: reachBlock(k, state, b, safes[0]!) ?? '要站在保險箱旁邊才能存取。' }
}

export function stashCashBlock(k: Kernel, state: GameState, req: StashCashReq): string | null {
  const b = pickBase(state, req.base)
  if (!b) return '你沒有可以存東西的住處。'
  const act = activityBlock(k, state, STASH_ACTION)
  if (act) return act
  if (!Number.isInteger(req.amount) || req.amount === 0) return '金額要是不為 0 的整數。'
  const near = safeNear(k, state, b, req.box)
  if (near.reason) return near.reason
  if (req.amount > 0 && state.money.cash < req.amount) return `身上的現金只有 ${formatAmount(state.money.cash)}，放不進 ${formatAmount(req.amount)}。`
  if (req.amount < 0 && b.safe_cash < -req.amount) return `保險箱裡的現金只有 ${formatAmount(b.safe_cash)}。`
  return null
}

/** 把現金晶片放進（正）或拿出（負）保險箱：保險箱裡的不算身上的錢，戰敗、被搶、被捕沒收都動不到。 */
export function stashCashDraft(k: Kernel, state: GameState, req: StashCashReq): ReportDraft {
  const block = stashCashBlock(k, state, req)
  if (block) throw new ActionBlocked(block)
  const h = readHome(state)
  const b = h.bases[pickBase(state, req.base)!.id]!
  b.safe_cash += req.amount
  const text = req.amount > 0 ? `你把 ${formatAmount(req.amount)} 的現金晶片放進保險箱。` : `你從保險箱拿出 ${formatAmount(-req.amount)} 的現金晶片。`
  return draftOf(state, STASH_ACTION, [{ op: 'cash', delta: -req.amount }, writeHome(h)], req.amount > 0 ? 'cash_in' : 'cash_out', text, { kind: 'system', data: { base: b.id, amount: req.amount } })
}
