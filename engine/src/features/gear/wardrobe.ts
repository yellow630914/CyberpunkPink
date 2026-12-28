// L6 裝備：被要求的穿著（M6-dress；EVENTS 2.4.2；EQUIPMENT 第 10 節）。鎖、收納、疊鎖、換上與換回的算法（純函式，不碰登錄表；登記在 dress.ts）。
//
// 格位 id（W87）：設計書的 id → 引擎的格
//   穿著 head face upper lower outer armor hands shoes underwear_top underwear_bottom：同名（WEAR_SLOTS）
//   neck → 飾品的 neck；legs → 飾品的 leg；misc → 通用三格 any1、any2、any3（條件「任一」、效果「第一格沒鎖的空格」）
//   風格 id（sakuramachi 這類）只是設計圖與飾品上的標籤字串（style.tag），引擎沒有一張風格表，條件直接比字串
// 狀態（每個角色自己的 actor.ext.gear）：locks（鎖）與 stash（收納：原本穿的）；形狀見 model.ts。
//   原本穿的那一件只收一次，記在最底（同一格上最早的那一道鎖要它的時候）；東西還在背包裡，只是標成收納（不能穿、不能染、不能賣、不能用，重量照算）。
//   借來的衣物（事件提供）不在背包：uid 是 lent#…，讀的時候還原成一疊；after: keep 到期才真的進背包。
// 這個檔只算「換成什麼」，變更是 gear.wardrobe（dress.ts 註冊）：slots（要改的格）加整份 locks、stash、dress_seq。

import type { ActorId, BlueprintEntry, Change, GameState, ItemEntry, Kernel } from '../../core'
import { WEAR_SLOTS, clone, countItem, isRecord, toMinutes } from '../../core'
import type { Gear, LockUntil, StashEntry, WardrobeLock } from './model'
import { ACCESSORY_SLOTS, GENERIC_ACCESSORY_SLOTS, LENT_ACC_PREFIX, blueprintOf, clothingBlueprint, clothingStack, fitQuick, gearOf, lentUid, quickCapacity, stackOf, sumQty, wearsOnAccessorySlot, wornStack } from './model'
import { pieceLook, styleSpec } from './look'
import { slotsTaken } from './numbers'

type Rec = Record<string, unknown>

// ---- 格位的對照 ----

/** 條件與效果收的格位 id（W87）。 */
export const DESIGN_SLOTS: readonly string[] = [...WEAR_SLOTS, 'neck', 'legs', 'misc']
const GENERIC: readonly string[] = GENERIC_ACCESSORY_SLOTS

/** 設計書的格位 id → 引擎的格（misc 是通用三格）。不認得的是空的。也收引擎自己的飾品格名（any1、leg）。 */
export function engineSlots(design: string): string[] {
  if ((WEAR_SLOTS as readonly string[]).includes(design)) return [design]
  if (design === 'neck') return ['neck']
  if (design === 'legs' || design === 'leg') return ['leg']
  if (design === 'misc') return [...GENERIC]
  if (GENERIC.includes(design)) return [design]
  return []
}

/** 引擎的格 → 設計書的格位 id。 */
export const designOf = (slot: string): string => (slot === 'leg' ? 'legs' : GENERIC.includes(slot) ? 'misc' : slot)
export const isAccSlot = (slot: string): boolean => (ACCESSORY_SLOTS as readonly string[]).includes(slot)
const refOf = (g: Gear, slot: string): string | undefined => (isAccSlot(slot) ? (g.acc as Record<string, string | undefined>)[slot] : (g.worn as Record<string, string | undefined>)[slot])

function setRef(g: Gear, slot: string, v: string | null): void {
  const bag = (isAccSlot(slot) ? g.acc : g.worn) as Record<string, string>
  if (v === null) delete bag[slot]
  else bag[slot] = v
}

/** 全部會被鎖的引擎格（穿著 10 格加飾品 5 格）。 */
export const ALL_SLOTS: readonly string[] = [...WEAR_SLOTS, ...ACCESSORY_SLOTS]

/** 設計書格位 id 的中文名（句子用）。 */
export const SLOT_NAME: Record<string, string> = {
  head: '頭部', face: '面部', upper: '上身', lower: '下身', outer: '外套', armor: '護甲', hands: '手', shoes: '鞋', underwear_top: '內衣', underwear_bottom: '內褲', neck: '頸', legs: '腿', misc: '通用飾品',
}

/** 一組設計書的格位 id 展開成引擎的格（不認得的丟掉，去重）。 */
export function expandSlots(design: unknown): string[] {
  const list = Array.isArray(design) ? design : design === undefined ? [] : [design]
  return [...new Set(list.flatMap((d) => (typeof d === 'string' ? engineSlots(d) : [])))]
}

// ---- 鎖的查詢 ----

/** 這一格現在管事的鎖（同一格有好幾道時 seq 最大的）。 */
export function topLockOf(g: Gear, slot: string): WardrobeLock | undefined {
  let best: WardrobeLock | undefined
  for (const l of g.locks ?? []) if (l.slots.includes(slot) && (!best || l.seq > best.seq)) best = l
  return best
}

const isNpcName = (v: unknown): v is { name: string } => isRecord(v) && typeof v.name === 'string'

/** 要求者的名字（by 是 NPC、勢力、'contract'、'shift' 或一把文字）。 */
export function byName(k: Kernel, state: GameState, by: string, actor?: ActorId): string {
  if (by === 'contract') return actor && actor !== state.pc ? '你' : '持約人'
  if (by === 'shift') return '雇主'
  const npc = k.content.get('npc', by)
  if (isNpcName(npc)) return npc.name
  const f = k.content.get('faction', by)
  if (isNpcName(f)) return f.name
  const a = state.actors[by]
  return a ? a.name : by.replace(/^\$/, '')
}

/** 一件東西的名字（成品、借來的、飾品）。 */
export function pieceName(k: Kernel, state: GameState, id: string): string {
  const stack = wornStack(state, id)
  const bp = stack ? blueprintOf(k, stack) : undefined
  if (bp) return bp.name
  const item = k.content.get<ItemEntry>('item', id)
  if (item) return item.name
  const b = k.content.get<BlueprintEntry>('blueprint', id)
  return b ? b.name : id
}

const nameOfActor = (state: GameState, actor: ActorId): string => (actor === state.pc ? '你' : (state.actors[actor]?.name ?? actor))

/** 期限的一句話（接在「要你穿著這一身，」後面）。 */
export function untilPhrase(until: readonly LockUntil[]): string {
  const one = (u: LockUntil): string => {
    switch (u.k) {
      case 'time': return `到 ${formatTotal(u.at)}`
      case 'scene': return '到這件事結束'
      case 'node': return '到這一步結束'
      case 'quest': return '到這條線結束'
      case 'shift': return '到下班'
      case 'contract': return '到契約解除'
      case 'manual': return '直到解除'
    }
  }
  return [...new Set(until.map(one))].join('，或')
}

function formatTotal(total: number): string {
  const day = Math.floor(total / 1440) + 1
  const h = Math.floor((total % 1440) / 60)
  const m = total % 60
  return `第 ${day} 天 ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

/** 這道鎖給玩家看的原因句：寫了 reason 用它，沒寫是「（要求者）要你穿著這一身，（期限）。」 */
export function lockReason(k: Kernel, state: GameState, actor: ActorId, l: WardrobeLock): string {
  if (l.reason) return l.reason
  return `${byName(k, state, l.by, actor)}要${nameOfActor(state, actor)}穿著這一身，${untilPhrase(l.until)}。`
}

/** 這幾格裡有被鎖住的：回傳最前面那一格的原因（管事的那道鎖的）；都沒鎖是 null。 */
export function lockBlock(k: Kernel, state: GameState, actor: ActorId, g: Gear, slots: readonly string[]): string | null {
  for (const s of slots) {
    const l = topLockOf(g, s)
    if (l) return lockReason(k, state, actor, l)
  }
  return null
}

/** 被收進收納的東西（成品的 uid、飾品的物品 id）：不能穿、染、賣、用。回傳是哪一道鎖收的；沒有是 undefined。 */
export function stashedBy(g: Gear, what: string): StashEntry | undefined {
  return (g.stash ?? []).find((e) => e.item === what)
}

/** 這一件（成品的 uid）現在能不能動（染色、改造、賣掉用）：收進收納的、穿在被鎖住的格上的回傳原因；沒事是 null。 */
export function itemLockBlock(k: Kernel, state: GameState, what: string): string | null {
  for (const a of Object.values(state.actors)) {
    const g = gearOf(state, a.id)
    if (!g.locks?.length) continue
    const e = stashedBy(g, what)
    if (e) {
      const l = g.locks.find((x) => x.id === e.lock)
      return `${pieceName(k, state, what)}被收起來了。${l ? lockReason(k, state, a.id, l) : ''}`
    }
    const slots = ALL_SLOTS.filter((x) => refOf(g, x) === what)
    const why = lockBlock(k, state, a.id, g, slots)
    if (why) return why
  }
  return null
}

/**
 * 掛點 item.block 的回答（ADR 0022 F3；賣、改造、染色、給、丟、寄放都問）：這一件現在能不能動。
 * 指名 uid 的：收進收納的、穿在被鎖住的格上的回傳原因（itemLockBlock）。沒指名的（一種東西，例：飾品）：扣掉被收起來的與穿在被鎖住的格上的幾件，
 * 沒有綁住的備用件才放行（背包裡這一種沒有實例資料的件數 ≤ 被綁住的件數就擋）。沒事是 null。
 */
export function itemUseBlock(k: Kernel, state: GameState, item: string, uid?: string): string | null {
  const why = itemLockBlock(k, state, uid ?? item)
  if (!why || uid !== undefined) return why
  const plain = state.inventory.reduce((n, st) => (st.id === item && st.data?.uid === undefined ? n + st.qty : n), 0)
  let tied = stashedCount(state, item)
  for (const a of Object.values(state.actors)) {
    const g = gearOf(state, a.id)
    if (!g.locks?.length) continue
    tied += ALL_SLOTS.filter((x) => refOf(g, x) === item && topLockOf(g, x) !== undefined).length
  }
  return plain > 0 && tied >= plain ? why : null
}

/** 全隊每個人的收納裡，這一件（uid 或物品 id）被收起來幾件。 */
export function stashedCount(state: GameState, what: string): number {
  let n = 0
  for (const a of Object.values(state.actors)) for (const e of gearOf(state, a.id).stash ?? []) if (e.item === what) n += 1
  return n
}

/** 這個人身上的穿著格有沒有被鎖：給畫面的快照。 */
export function wardrobeSlots(g: Gear): Record<string, { lock: string; seq: number }> {
  const out: Record<string, { lock: string; seq: number }> = {}
  for (const s of ALL_SLOTS) {
    const l = topLockOf(g, s)
    if (l) out[s] = { lock: l.id, seq: l.seq }
  }
  return out
}

// ---- 期限 ----

export interface UntilCtx {
  now: number
  id?: string
  quest?: string
  node?: string
}

/** quest-run 給任務點的 dress 的 id：quest:<線>:<點>。 */
export function questNodeOfId(id: string | undefined): { quest: string; node: string } | null {
  if (!id || !id.startsWith('quest:')) return null
  const rest = id.slice('quest:'.length)
  const i = rest.indexOf(':')
  return i > 0 && i < rest.length - 1 ? { quest: rest.slice(0, i), node: rest.slice(i + 1) } : null
}

/** 效果的 until（字串、{ hours }、{ node }、陣列）換成存起來的樣子；有問題回傳問題。 */
export function normalizeUntil(raw: unknown, c: UntilCtx): { until: LockUntil[]; problems: string[] } {
  const list = Array.isArray(raw) ? raw : [raw]
  const out: LockUntil[] = []
  const problems: string[] = []
  const fromId = questNodeOfId(c.id)
  if (list.length === 0 || (Array.isArray(raw) && raw.length === 0)) return { until: [], problems: ['until 要寫期限（scene、shift、node、quest、contract、manual、{ hours }、{ node }，或它們的陣列）'] }
  for (const u of list) {
    if (u === 'scene' || u === 'shift' || u === 'contract' || u === 'manual') out.push({ k: u })
    else if (u === 'node') {
      const quest = c.quest ?? fromId?.quest
      const node = c.node ?? fromId?.node
      if (node === undefined) problems.push('until: node 要寫明 node（任務點 id；quest 也寫上更準），或 id 是 quest:<線>:<點>')
      else out.push({ k: 'node', ...(quest !== undefined ? { quest } : {}), node })
    } else if (u === 'quest') {
      const quest = c.quest ?? fromId?.quest
      if (quest === undefined) problems.push('until: quest 要寫明 quest（任務線 id），或 id 是 quest:<線>:<點>')
      else out.push({ k: 'quest', quest })
    } else if (isRecord(u) && typeof u.hours === 'number' && Number.isFinite(u.hours) && u.hours > 0 && u.hours <= 24 * 365) {
      out.push({ k: 'time', at: c.now + Math.round(u.hours * 60) })
    } else if (isRecord(u) && typeof u.node === 'string' && u.node) {
      out.push({ k: 'node', ...(c.quest !== undefined ? { quest: c.quest } : {}), node: u.node })
    } else problems.push(`until 的 ${JSON.stringify(u)} 不認得（可以寫 scene、shift、node、quest、contract、manual、{ hours: N }、{ node: id }）`)
  }
  return { until: out, problems }
}

// ---- 換上 ----

export interface DressSpec {
  actor: ActorId
  id?: string
  items?: Array<{ item: string; slot?: string }>
  pick?: Rec
  fallback_items?: Array<{ item: string; slot?: string }>
  strip?: string[]
  by: string
  reason?: string
  until: unknown
  after?: 'return' | 'keep'
  lock?: boolean
  /** 事件的標籤（帶 pc_unwilling 而那個標籤被關掉時只換不鎖） */
  tags?: string[]
  quest?: string
  node?: string
}

export interface Plan {
  changes: Change[]
  lines: string[]
  /** 真的換了、記了鎖（落空是 false） */
  applied: boolean
  /** 鎖的 id（沒鎖是 null） */
  lock: string | null
}

interface Place {
  slots: string[]
  /** 成品的 uid 或飾品的物品 id */
  id: string
  lent: boolean
  name: string
}

const heavyOf = (k: Kernel, state: GameState, uid: string | undefined): boolean => {
  if (!uid) return false
  const bp = blueprintOf(k, wornStack(state, uid))
  return bp?.kind === 'armor' && bp.weight_class === 'heavy'
}

/** 飾品要放哪一格：物品的 acc: 標籤，其餘是通用格（沒鎖又空的第一格，其次沒鎖的第一格，最後第一格）。 */
function accTarget(item: ItemEntry & Rec, g: Gear, want?: string): string {
  const tags = item.tags ?? []
  const asked = want ? engineSlots(want) : []
  if (asked.length === 1) return asked[0]!
  if (tags.includes('acc:neck')) return 'neck'
  if (tags.includes('acc:leg')) return 'leg'
  const free = GENERIC.find((s) => !g.acc[s as 'any1'] && !topLockOf(g, s)) ?? GENERIC.find((s) => !topLockOf(g, s)) ?? GENERIC[0]!
  return free
}

/** 背包裡的飾品還有幾個沒戴著、沒收起來（挑出來穿用）。 */
function accFree(state: GameState, id: string): number {
  let used = 0
  for (const a of Object.values(state.actors)) {
    const g = gearOf(state, a.id)
    used += ACCESSORY_SLOTS.filter((s) => g.acc[s] === id).length
    used += (g.stash ?? []).filter((e) => e.item === id).length
  }
  return countItem(state.inventory, id) - used
}

/** 背包裡的服裝物品（佔穿著格的那種）還有幾件沒穿著、沒收起來：每個人穿著算一件（連身佔兩格也只算一件），收納裡的每 covers 格算一件。 */
function plainFree(state: GameState, id: string, coversLen: number): number {
  let used = 0
  for (const a of Object.values(state.actors)) {
    const g = gearOf(state, a.id)
    if (WEAR_SLOTS.some((w) => g.worn[w] === id)) used += 1
    used += Math.ceil((g.stash ?? []).filter((e) => e.item === id).length / Math.max(1, coversLen))
  }
  return countItem(state.inventory, id) - used
}

/** 借來的那一件（uid）真的進背包時的變更：成品帶 uid 與零件；服裝物品（沒有實例資料）只加一件。找不到回 undefined。 */
function lentGive(k: Kernel, state: GameState, uid: string): Change | undefined {
  const stack = wornStack(state, uid)
  if (!stack) return undefined
  if (!k.content.get('blueprint', stack.id) && clothingBlueprint(k, stack.id)) return { op: 'item', id: stack.id, qty: 1 }
  const bp = blueprintOf(k, stack)
  return bp ? { op: 'item', id: stack.id, qty: 1, data: { uid, parts: clone((bp.stock ?? {}) as Rec) } } : undefined
}

interface Clause {
  item?: string | string[]
  style?: string | string[] | { tag: string; value_min?: number }
  tag?: string | string[]
  slot?: string | string[]
}

const asList = (v: unknown): string[] => (typeof v === 'string' ? [v] : Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** 一件東西的風格與標籤（成品讀設計圖與零件；飾品讀物品）。 */
export function pieceFacts(k: Kernel, state: GameState, id: string): { id: string; tag: string | null; value: number; tags: string[] } | null {
  const stack = wornStack(state, id)
  const bp = stack ? blueprintOf(k, stack) : undefined
  if (stack && bp) {
    const look = pieceLook(k, stack, bp)
    return { id: stack.id, tag: look.tag, value: look.value, tags: asList((bp as unknown as Rec).tags) }
  }
  const item = k.content.get<ItemEntry & Rec>('item', id)
  if (!item) return null
  const spec = styleSpec(item.style)
  const s = spec && spec !== 'from_skin' ? spec : null
  return { id, tag: s?.tag ?? null, value: s?.value ?? 0, tags: asList(item.tags) }
}

/** 子句的 item、style、tag 三項（slot 另外判斷）：一件東西符不符合。 */
export function matchFacts(f: { id: string; tag: string | null; value: number; tags: string[] }, c: Clause): boolean {
  if (c.item !== undefined && !asList(c.item).includes(f.id)) return false
  if (c.style !== undefined) {
    const s = c.style
    if (isRecord(s)) {
      if (f.tag !== s.tag || (typeof s.value_min === 'number' && f.value < s.value_min)) return false
    } else if (f.tag === null || !asList(s).includes(f.tag)) return false
  }
  if (c.tag !== undefined && !asList(c.tag).some((t) => f.tags.includes(t))) return false
  return true
}

/** pick 從背包挑得到的候選（成品的 uid 與飾品的物品 id），好的在前（風格值大、再照 id）。 */
export function pickCandidates(k: Kernel, state: GameState, pick: Rec): Array<{ id: string; slots: string[]; name: string; acc: boolean }> {
  const want = new Set(expandSlots(pick.slot))
  const out: Array<{ id: string; slots: string[]; name: string; acc: boolean; value: number }> = []
  for (const s of state.inventory) {
    const uid = typeof s.data?.uid === 'string' ? s.data.uid : undefined
    if (uid) {
      const bp = blueprintOf(k, s)
      if (bp?.kind !== 'armor' || !(bp.covers ?? []).some((c) => want.has(c)) || stashedCount(state, uid) > 0) continue
      const f = pieceFacts(k, state, uid)
      if (f && matchFacts(f, pick as Clause)) out.push({ id: uid, slots: [...(bp.covers ?? [])], name: bp.name, acc: false, value: f.value })
    } else {
      const item = k.content.get<ItemEntry & Rec>('item', s.id)
      if (!item || out.some((o) => o.id === s.id)) continue
      // 服裝物品（寫了 covers；M7-small-18）：佔 covers 的格，穿著格記物品 id（和 equip 一樣）
      const cover = clothingBlueprint(k, s.id)
      if (cover) {
        const covers = [...(cover.covers ?? [])]
        if (!covers.some((c) => want.has(c)) || plainFree(state, s.id, covers.length) < 1) continue
        const f = pieceFacts(k, state, s.id)
        if (f && matchFacts(f, pick as Clause)) out.push({ id: s.id, slots: covers, name: item.name, acc: false, value: f.value })
        continue
      }
      // 飾品，與戴在飾品格的服裝（襪；標籤 acc:leg、acc:neck）
      if (!wearsOnAccessorySlot(item) || accFree(state, s.id) < 1) continue
      const tags = item.tags ?? []
      const slots = tags.includes('acc:neck') ? ['neck'] : tags.includes('acc:leg') ? ['leg'] : [...GENERIC]
      if (!slots.some((x) => want.has(x))) continue
      const f = pieceFacts(k, state, s.id)
      if (f && matchFacts(f, pick as Clause)) out.push({ id: s.id, slots, name: item.name, acc: true, value: f.value })
    }
  }
  return out.sort((a, b) => b.value - a.value || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)).map(({ value: _v, ...rest }) => (void _v, rest))
}

/** 要不要鎖：lock: false、存檔規則 dress_lock 關著、（對主角）事件帶 pc_unwilling 而那個標籤被關掉時只換不鎖。 */
export function lockingOn(state: GameState, spec: Pick<DressSpec, 'lock' | 'tags' | 'actor'>, rules: { dress_lock: boolean }): boolean {
  if (spec.lock === false || !rules.dress_lock) return false
  if (spec.actor === state.pc && (spec.tags ?? []).includes('pc_unwilling') && state.rules.contentOff.includes('pc_unwilling')) return false
  return true
}

/**
 * 從鎖的清單把一批鎖拿掉（改的是 g 這份複本）：每一格如果是被拿掉的那道在管，換成下面還在的那道放的；全部都沒了才換回收納裡原本的（東西不在了就留空）。
 * 回傳每道鎖給玩家看的句子（換回了什麼）與要接在後面的背包變更（after: keep 的借來衣物進背包）。how：expire 期限到、undress 手動解除、replace 同一個 id 換新的（不記句子、借來的收回）。
 */
export function dropLocks(k: Kernel, state: GameState, actor: ActorId, g: Gear, ids: readonly string[], how: 'expire' | 'undress' | 'replace'): { lines: string[]; items: Change[]; names: string[] } {
  const out = { lines: [] as string[], items: [] as Change[], names: [] as string[] }
  const removed = (g.locks ?? []).filter((l) => ids.includes(l.id)).sort((a, b) => b.seq - a.seq)
  if (removed.length === 0) return out
  const gone = new Set(removed.map((l) => l.id))
  const remaining = (g.locks ?? []).filter((l) => !gone.has(l.id))
  const topOf = (list: WardrobeLock[], s: string): WardrobeLock | undefined => list.reduce<WardrobeLock | undefined>((b, l) => (l.slots.includes(s) && (!b || l.seq > b.seq) ? l : b), undefined)
  const stash = [...(g.stash ?? [])]
  const back = new Map<string, string[]>()
  const missing = new Map<string, string[]>()
  const slots = [...new Set(removed.flatMap((l) => l.slots))]
  const before = clone(g)
  for (const s of slots) {
    const was = topOf(before.locks ?? [], s)
    if (!was || !gone.has(was.id)) continue
    const now = topOf(remaining, s)
    if (now) {
      const v = now.put[s]
      setRef(g, s, typeof v === 'string' ? v : null)
      if (typeof v === 'string') {
        const list = back.get(was.id) ?? []
        if (!list.includes(pieceName(k, state, v))) list.push(pieceName(k, state, v))
        back.set(was.id, list)
      }
      continue
    }
    const i = stash.findIndex((e) => e.slot === s)
    if (i < 0) {
      setRef(g, s, null)
      continue
    }
    const e = stash.splice(i, 1)[0]!
    // 收起來的原本那一件還在背包裡：飾品看份數；穿著格是成品，或寫了 covers 的服裝物品（M7-small-16）
    const live = isAccSlot(s) ? countItem(state.inventory, e.item) > 0 : (stackOf(state, e.item) ?? clothingStack(k, state, e.item)) !== undefined
    if (live) {
      setRef(g, s, e.item)
      const list = back.get(was.id) ?? []
      if (!list.includes(pieceName(k, state, e.item))) list.push(pieceName(k, state, e.item))
      back.set(was.id, list)
    } else {
      setRef(g, s, null)
      const list = missing.get(was.id) ?? []
      const nm = pieceName(k, state, e.item)
      list.push(nm === e.item ? '那一件' : nm) // 東西已經不在背包，查不到名字就不報出內部編號
      missing.set(was.id, list)
    }
  }
  // 沒有任何一道鎖管的收納（那一格已經沒有鎖了）整理掉；還有鎖的收納改記最底的那一道
  g.stash = stash.filter((e) => remaining.some((l) => l.slots.includes(e.slot))).map((e) => ({ ...e, lock: [...remaining].filter((l) => l.slots.includes(e.slot)).sort((a, b) => a.seq - b.seq)[0]!.id }))
  g.locks = remaining
  for (const l of removed) {
    const names = [...new Set([...Object.values(l.put).filter((v): v is string => typeof v === 'string').map((id) => pieceName(k, state, id))])]
    out.names.push(...names)
    if (how !== 'replace' && l.after === 'keep') {
      for (const u of l.lent) {
        if (u.startsWith(LENT_ACC_PREFIX)) out.items.push({ op: 'item', id: u.split('#')[2]!, qty: 1 })
        else {
          const give = lentGive(k, state, u)
          if (give) out.items.push(give)
        }
      }
    }
    if (how === 'replace') continue
    const by = byName(k, state, l.by, actor)
    const worn = names.length > 0 ? names.join('、') : '那一身'
    const backs = back.get(l.id) ?? []
    const lost = missing.get(l.id) ?? []
    const kept = l.after === 'keep' && l.lent.length > 0 ? `${l.lent.map((u) => pieceName(k, state, u.startsWith(LENT_ACC_PREFIX) ? u.split('#')[2]! : u)).join('、')}給你留下了，` : ''
    const prefix = how === 'expire' ? `${by}要${nameOfActor(state, actor)}穿的${worn}時間到了，` : `${by}要${nameOfActor(state, actor)}穿的${worn}解除了，`
    const tail = backs.length > 0 ? `換回${backs.join('、')}。` : '脫下了。'
    out.lines.push(`${prefix}${kept}${tail}`)
    for (const n of lost) out.lines.push(`原本的${n}已經不在了，那一格留空。`)
  }
  if (!g.locks.length) delete g.locks
  if (!g.stash.length) delete g.stash
  return out
}

/** gear.wardrobe 的變更（只寫和 before 不一樣的格；locks、stash、dress_seq 整份換掉）。 */
export function wardrobeChange(actor: ActorId, before: Gear, after: Gear): Change {
  const slots: Array<{ group: 'worn' | 'acc'; slot: string; item: string | null }> = []
  for (const s of ALL_SLOTS) {
    const a = refOf(before, s)
    const b = refOf(after, s)
    if (a !== b) slots.push({ group: isAccSlot(s) ? 'acc' : 'worn', slot: s, item: b ?? null })
  }
  return { op: 'gear.wardrobe', id: actor, slots, locks: clone(after.locks ?? []), stash: clone(after.stash ?? []), dress_seq: after.dress_seq ?? 0 }
}

/** 換了穿著之後快取格可能變少（護甲格換了）：超出的收回背包（在複本上算，放不下才多一筆 gear.quick）。 */
export function quickTrim(k: Kernel, state: GameState, actor: ActorId, after: Gear): { change: Change | null; line: string | null } {
  const cap = quickCapacity(k, state, after)
  if (sumQty(after.quick) <= cap) return { change: null, line: null }
  const items = fitQuick(after.quick, cap, (item) => countItem(state.inventory, item))
  return { change: { op: 'gear.quick', id: actor, items }, line: `快取格只剩 ${cap} 格，放不下的東西收回背包了。` }
}

/** 換上（效果 dress）。對象沒有穿著格位時整筆落空、記一行。 */
export function planDress(k: Kernel, state: GameState, spec: DressSpec, rules: { dress_lock: boolean }): Plan {
  const actor = spec.actor
  const name = nameOfActor(state, actor)
  if (!state.actors[actor]) return { changes: [], lines: [`${actor} 沒有穿著格位，這一身換不上去。`], applied: false, lock: null }
  const before = gearOf(state, actor)
  const g = gearOf(state, actor)
  const lines: string[] = []
  const items: Change[] = []
  const now = toMinutes(state.time)
  const seq = Math.max(g.dress_seq ?? 0, ...(g.locks ?? []).map((l) => l.seq)) + 1
  g.dress_seq = seq
  const id = spec.id ?? `dress_${seq}`
  const locking = lockingOn(state, { ...spec, actor }, rules)
  const by = byName(k, state, spec.by, actor)

  // 同一個人身上同一個 id 再 dress：換新的，不疊
  if ((g.locks ?? []).some((l) => l.id === id)) dropLocks(k, state, actor, g, [id], 'replace')

  // 事件給的衣物與挑的
  const places: Place[] = []
  const lentList: string[] = []
  let n = 0
  const addItems = (list: Array<{ item: string; slot?: string }>): void => {
    for (const it of list) {
      const bp = k.content.get<BlueprintEntry>('blueprint', it.item)
      if (bp?.kind === 'armor' && (bp.covers ?? []).length > 0) {
        const uid = lentUid(seq, n++, it.item)
        places.push({ slots: [...(bp.covers ?? [])], id: uid, lent: true, name: bp.name })
        lentList.push(uid)
        continue
      }
      const item = k.content.get<ItemEntry & Rec>('item', it.item)
      // 服裝物品（寫了 covers；M7-small-18）：借來的那一件的 uid 是 lent#…#物品 id，讀的時候照服裝物品穿（blueprintOf）
      const cover = item ? clothingBlueprint(k, it.item) : undefined
      if (item && cover) {
        const uid = lentUid(seq, n++, it.item)
        places.push({ slots: [...(cover.covers ?? [])], id: uid, lent: true, name: item.name })
        lentList.push(uid)
        continue
      }
      if (item && wearsOnAccessorySlot(item)) {
        const slot = accTarget(item, g, it.slot)
        places.push({ slots: [slot], id: it.item, lent: true, name: item.name })
        lentList.push(`${LENT_ACC_PREFIX}${slot}#${it.item}`)
        continue
      }
      lines.push(`${it.item} 查不到，這一件沒有換上。`)
    }
  }
  if (spec.items?.length) addItems(spec.items)
  if (spec.pick) {
    const cands = pickCandidates(k, state, spec.pick)
    const chosen = typeof spec.pick.uid === 'string' ? cands.find((c) => c.id === spec.pick!.uid) : undefined
    const c = chosen ?? cands[0]
    if (c) {
      if (c.acc) {
        const slot = c.slots.length === 1 ? c.slots[0]! : (GENERIC.find((s) => !g.acc[s as 'any1'] && !topLockOf(g, s)) ?? GENERIC.find((s) => !topLockOf(g, s)) ?? GENERIC[0]!)
        places.push({ slots: [slot], id: c.id, lent: false, name: c.name })
      } else places.push({ slots: c.slots, id: c.id, lent: false, name: c.name })
    } else if (spec.fallback_items?.length) addItems(spec.fallback_items)
    else lines.push(`${by}要${name}穿${pickText(spec.pick)}，${name === '你' ? '你' : name}沒有。`)
  }
  const strip = expandSlots(spec.strip)
  if (places.length === 0 && strip.length === 0) return { changes: [], lines: lines.length > 0 ? lines : [`${by}沒有要${name}換什麼。`], applied: false, lock: null }

  // 每一格要放的東西（null 是鎖成空的）；被取代的連身類另一格、重甲與外套互斥的格一起收起來
  const put: Record<string, string | null> = {}
  for (const p of places) for (const s of p.slots) put[s] = p.id
  for (const s of strip) if (!(s in put)) put[s] = null
  for (const s of Object.keys(put)) {
    const cur = refOf(g, s)
    if (!cur || isAccSlot(s) || cur === put[s]) continue
    for (const w of WEAR_SLOTS) if ((g.worn as Rec)[w] === cur && !(w in put)) put[w] = null
  }
  const armorIn = places.filter((p) => !isAccSlot(p.slots[0]!) && p.slots.includes('armor'))
  if (armorIn.some((p) => heavyOf(k, state, p.id)) && g.worn.outer && !('outer' in put)) put.outer = null
  if (places.some((p) => p.slots.includes('outer')) && heavyOf(k, state, g.worn.armor) && !('armor' in put)) put.armor = null

  // 不鎖的只換沒被鎖住的格（鎖住的格不能換）
  if (!locking) for (const s of Object.keys(put)) if (topLockOf(g, s)) delete put[s]
  if (Object.keys(put).length === 0) return { changes: [], lines: [...lines, `${by}要${name}換的那幾格現在都被鎖著，沒有換成。`], applied: false, lock: null }
  const slots = Object.keys(put)
  const lock: WardrobeLock | null = locking
    ? {
      id, slots, put: { ...put }, by: spec.by, ...(spec.reason ? { reason: spec.reason } : {}),
      until: normalizeUntil(spec.until, { now, id, ...(spec.quest !== undefined ? { quest: spec.quest } : {}), ...(spec.node !== undefined ? { node: spec.node } : {}) }).until,
      after: spec.after === 'keep' ? 'keep' : 'return', lent: lentList, since: now, seq,
    }
    : null

  // 原本穿的收進收納（只收一次：這一格還沒有任何一道鎖的時候，現在穿的就是原本的）
  const stash = [...(g.stash ?? [])]
  if (lock) {
    for (const s of slots) {
      const cur = refOf(g, s)
      if (cur && !(g.locks ?? []).some((l) => l.slots.includes(s))) stash.push({ slot: s, item: cur, lock: id })
    }
  }
  for (const s of slots) setRef(g, s, put[s] ?? null)
  if (lock) {
    g.locks = [...(g.locks ?? []), lock].sort((a, b) => a.seq - b.seq)
    g.stash = stash
  } else {
    // 不鎖：只換上、不自動換回；借來的衣物就留給對方（真的進背包），原本的留在背包裡
    for (const p of places) {
      if (!p.lent) continue
      if (isAccSlot(p.slots[0]!)) items.push({ op: 'item', id: p.id, qty: 1 })
      else {
        const give = lentGive(k, state, p.id)
        if (give) items.push(give)
      }
    }
    if (stash.length > 0) g.stash = stash
  }
  if (!g.locks?.length) delete g.locks
  if (!g.stash?.length) delete g.stash

  const wear = places.length > 0 ? places.map((p) => p.name).join('、') : null
  const strips = strip.map((s) => designOf(s))
  if (lock) {
    const reason = lockReason(k, state, actor, lock)
    lines.push(wear ? reason : `${by}要${name}把${[...new Set(strips)].map((x) => SLOT_NAME[x] ?? x).join('、')}空著，${untilPhrase(lock.until)}。`)
  } else lines.push(wear ? `${by}幫${name}換上了${wear}。` : `${by}幫${name}脫掉了身上的東西。`)

  const changes: Change[] = [...items, wardrobeChange(actor, before, g)]
  const trim = quickTrim(k, state, actor, g)
  if (trim.change) {
    changes.push(trim.change)
    lines.push(trim.line!)
  }
  return { changes, lines, applied: true, lock: lock ? id : null }
}

function pickText(pick: Rec): string {
  const s = pick.style
  const tag = isRecord(s) ? s.tag : s
  return typeof tag === 'string' ? `${tag}的那一類` : '指定的那一件'
}

/** 解除哪幾把鎖：id、全部、或 id 以 prefix 開頭的；except 是不算的鎖 id。 */
export interface UndressWhich { id?: string; all?: boolean; prefix?: string; except?: readonly string[] }

/** 解除（效果 undress）：{ id }、全部或 { prefix }（except 除外）。回傳變更與句子；沒有可以解除的是 applied: false。 */
export function planUndress(k: Kernel, state: GameState, actor: ActorId, which: UndressWhich): Plan {
  if (!state.actors[actor]) return { changes: [], lines: [], applied: false, lock: null }
  const before = gearOf(state, actor)
  const g = gearOf(state, actor)
  const ids = (g.locks ?? [])
    .filter((l) => !(which.except ?? []).includes(l.id) && (which.all === true || l.id === which.id || (which.prefix !== undefined && l.id.startsWith(which.prefix))))
    .map((l) => l.id)
  if (ids.length === 0) return { changes: [], lines: [], applied: false, lock: null }
  const r = dropLocks(k, state, actor, g, ids, 'undress')
  const changes: Change[] = [...r.items, wardrobeChange(actor, before, g)]
  const trim = quickTrim(k, state, actor, g)
  if (trim.change) {
    changes.push(trim.change)
    r.lines.push(trim.line!)
  }
  return { changes, lines: r.lines, applied: true, lock: null }
}

/** 一道鎖加上疊在下面的、收納裡的：畫面的每一格（鎖住沒有、誰要求的、到什麼時候、下面疊著什麼、收納了什麼）。 */
export interface DressSlotView {
  slot: string
  /** 設計書的格位 id */
  design: string
  /** 現在放著的（成品 uid、飾品物品 id；空的是 null）與它的名字 */
  item: string | null
  name: string | null
  locked: boolean
  lock: string | null
  by: string | null
  by_name: string | null
  until: string | null
  reason: string | null
  /** 疊在下面的鎖（新的在前）：每一道在這一格放的東西 */
  under: Array<{ lock: string; by_name: string; item: string | null; name: string | null }>
  /** 這一格原本穿的（收納裡的） */
  stashed: { item: string; name: string } | null
}

export interface DressView {
  actor: ActorId
  slots: DressSlotView[]
  /** 手上帶著的（主手、副手、近戰；0gz③：名冊要看得到夥伴的槍）。不受穿著鎖管 */
  carry: Array<{ slot: string; item: string; name: string }>
  /** 被別的東西佔著的攜帶格（摺起來背著的機甲）：那一格的武器留在背包、戰鬥裡不帶（carry 裡還記著，放下機甲就回來）。name 給玩家看（fix-v017 F14） */
  taken: Array<{ slot: string; by: string; name: string }>
  locks: Array<{ id: string; by: string; by_name: string; slots: string[]; until: string; reason: string; after: 'return' | 'keep'; since: number; seq: number; lent: string[] }>
  stash: Array<{ slot: string; item: string; name: string; lock: string }>
}

export function dressView(k: Kernel, state: GameState, actor: ActorId): DressView {
  const g = gearOf(state, actor)
  const nameOf = (id: string | null | undefined): string | null => (id ? pieceName(k, state, id) : null)
  const slots = ALL_SLOTS.map((slot): DressSlotView => {
    const mine = (g.locks ?? []).filter((l) => l.slots.includes(slot)).sort((a, b) => b.seq - a.seq)
    const top = mine[0]
    const cur = refOf(g, slot) ?? null
    const stashed = (g.stash ?? []).find((e) => e.slot === slot)
    return {
      slot, design: designOf(slot), item: cur, name: nameOf(cur), locked: !!top, lock: top?.id ?? null,
      by: top?.by ?? null, by_name: top ? byName(k, state, top.by, actor) : null, until: top ? untilPhrase(top.until) : null, reason: top ? lockReason(k, state, actor, top) : null,
      under: mine.slice(1).map((l) => ({ lock: l.id, by_name: byName(k, state, l.by, actor), item: l.put[slot] ?? null, name: nameOf(l.put[slot]) })),
      stashed: stashed ? { item: stashed.item, name: pieceName(k, state, stashed.item) } : null,
    }
  })
  return {
    actor, slots,
    carry: Object.entries(g.carry ?? {}).filter((e): e is [string, string] => typeof e[1] === 'string').map(([slot, item]) => ({ slot, item, name: pieceName(k, state, item) })),
    taken: slotsTaken(k, state, actor).map((t) => ({ slot: t.slot, by: t.by, name: t.name })),
    locks: (g.locks ?? []).map((l) => ({ id: l.id, by: l.by, by_name: byName(k, state, l.by, actor), slots: [...l.slots], until: untilPhrase(l.until), reason: lockReason(k, state, actor, l), after: l.after, since: l.since, seq: l.seq, lent: [...l.lent] })),
    stash: (g.stash ?? []).map((e) => ({ slot: e.slot, item: e.item, name: pieceName(k, state, e.item), lock: e.lock })),
  }
}
