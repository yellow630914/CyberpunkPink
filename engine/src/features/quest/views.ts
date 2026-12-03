// L6 功能 quest 的三個視圖（DATA 14.11）：日誌 questLog、牆報 boardPosts、地圖標記 questMarkers。都是純函式：只讀狀態與內容，不改任何東西，不洩漏還沒成立的開啟點、沒開著的任務點、旗標與計數器。
// M6-quest 先做「開頭」的那一半（開啟點）；M6-quest-run 補回報點（開著的任務點）、期限（remaining_days、urgent）與已錯過的任務點。
// 加上牆報貼文「第一次成立」的記錄：每天 08:00 寫進 state.ext.quest.posted（run.ts 的 tick 呼叫 applyPosted），視圖只讀。

import type { ContentEntry, GameState, GameTime, Kernel } from '../../core'
import { compareText, isRecord, tagsAllowed, toMinutes } from '../../core'
import { deadlineView } from './deadline'
import type { DeadlineView } from './deadline'
import { blockedFlags } from './exclusive'
import type { ClosedWhy, LineId, QuestEntry, QuestStore } from './model'
import { LINES, LINE_NAME, peekStore, questEntries, questEntry, readStore, storeChange } from './model'
import { availability, compiledNode, nodeList } from './nodes'
import { startBlock } from './start'

type Raw = Record<string, unknown>

/** 現在這一塊街區（或設施）：地圖標記與牆報視圖的參數。rogue_doors 是這裡看得到的流竄 AI 的入口（它們的 id；由世界或網路那邊的功能算好給進來）。 */
export interface QuestPlace {
  block?: string
  district?: string
  facility?: string
  rogue_doors?: readonly string[]
}

/** 解出來的位置（日誌的 where、標記的 where）。 */
export interface QuestWhere {
  kind: 'block' | 'bridge' | 'net' | 'npc' | 'site' | 'area' | 'district' | 'board' | 'rogue'
  id: string
  name: string
  facility?: string
}

const nameOf = (k: Kernel, kind: string, id: string): string => {
  const e = k.content.hasKind(kind) ? (k.content.get(kind, id) as (ContentEntry & { name?: unknown }) | undefined) : undefined
  return typeof e?.name === 'string' && e.name.trim() ? e.name : id
}

/** 照 at（DATA 14.4）解出地名；格式壞的是 null。net 寫內海的區名，不給座標；npc 是「跟著 <名字>」。 */
export function whereOf(k: Kernel, at: unknown): QuestWhere | null {
  if (!isRecord(at)) return null
  const w = at.where
  const pick = (key: string): string | null => (typeof at[key] === 'string' && (at[key] as string).length > 0 ? (at[key] as string) : null)
  switch (w) {
    case 'block': {
      const id = pick('block')
      if (!id) return null
      const fac = pick('facility')
      return { kind: 'block', id, name: nameOf(k, 'block', id), ...(fac ? { facility: fac } : {}) }
    }
    case 'bridge': { const id = pick('bridge'); return id ? { kind: 'bridge', id, name: nameOf(k, 'block', id) } : null }
    case 'net': { const id = pick('net'); return id ? { kind: 'net', id, name: nameOf(k, 'block', id) } : null }
    case 'npc': { const id = pick('npc'); return id ? { kind: 'npc', id, name: `跟著 ${nameOf(k, 'npc', id)}` } : null }
    case 'site': { const id = pick('site'); return id ? { kind: 'site', id, name: nameOf(k, 'site', id) } : null }
    case 'area': { const id = pick('area'); return id ? { kind: 'area', id, name: nameOf(k, 'area', id) } : null }
    default: return null
  }
}

// ---- 日誌 ----

export interface OpenNodeView {
  node: string
  title: string
  where: QuestWhere | null
  /** 還要帶的隊友（已經在隊裡的不列）；沒有寫 allies 或都在隊裡就沒有這個欄位 */
  allies?: Array<{ id: string; name: string }>
  /** 期限（有 deadline、計時開始了才有）：days 是 remaining_days（到期前 urgent_days 天起 urgent），city_event 是大事的名字 */
  deadline?: DeadlineView
}
/** 錯過的任務點（只標「已錯過」，不給內容）。 */
export interface MissedNodeView { node: string; title: string; why: string }
export interface DoneNodeView { node: string; title: string; day: number; branch: string | null }

export interface QuestLogEntry {
  id: string
  title: string
  summary: string
  line: LineId
  status: 'active' | 'done' | 'closed'
  /** 開始的總分鐘（進行中的；完成與錯過的給 null，改看 day） */
  since: number | null
  /** 完成或停住的那一天（進行中的是 null） */
  day: number | null
  /** 有沒有沒看過的日誌條目 */
  new: boolean
  /** 完成的：結局的 id 與名字 */
  ending?: { id: string; title: string }
  /** 停住的：白話的原因 */
  why?: string
  /** 開著的任務點（只有 active 給） */
  open: OpenNodeView[]
  /** 做完的任務點（active 與 done 給；closed 只標已錯過，不給內容） */
  done: DoneNodeView[]
  /** 錯過的任務點（active 與 done 給；日誌標「已錯過」） */
  missed: MissedNodeView[]
}

export interface QuestLogGroup { line: LineId; name: string; quests: QuestLogEntry[] }

const WHY: Record<ClosedWhy, string> = { missed: '已錯過', expired: '期限到了，沒趕上', failed: '沒有成功' }

const titleOf = (e: QuestEntry): string => (typeof e.title === 'string' && e.title.trim() ? e.title : e.id)
const nodeOf = (e: QuestEntry, id: string): Raw | undefined => (Array.isArray(e.nodes) ? e.nodes.find((n) => isRecord(n) && n.id === id) : undefined)

function alliesLeft(k: Kernel, state: GameState, raw: unknown): Array<{ id: string; name: string }> {
  if (!Array.isArray(raw)) return []
  const hasCond = k.conditions.kinds().includes('in_party')
  const ctx = { state, stats: k.stats, timeRules: k.timeRules, actor: state.pc ?? '' }
  const out: Array<{ id: string; name: string }> = []
  for (const id of raw) {
    if (typeof id !== 'string') continue
    if (hasCond && k.conditions.test({ kind: 'in_party', who: id }, ctx)) continue
    out.push({ id, name: nameOf(k, 'npc', id) })
  }
  return out
}

/** 日誌視圖：依 line 分組（照 LINES 的順序、沒有的組不給），每條 active、done、closed 的線一筆，過內容篩選；內容裡不存在的線（孤兒）不給。 */
export function questLog(k: Kernel, state: GameState): QuestLogGroup[] {
  const store = peekStore(state)
  const groups = new Map<LineId, QuestLogEntry[]>()
  const put = (e: QuestEntry, row: QuestLogEntry): void => {
    const list = groups.get(row.line) ?? []
    list.push(row)
    groups.set(row.line, list)
    void e
  }
  const base = (e: QuestEntry): Pick<QuestLogEntry, 'id' | 'title' | 'summary' | 'line' | 'new'> => ({
    id: e.id, title: titleOf(e), summary: typeof e.summary === 'string' ? e.summary : '', line: (LINES as readonly unknown[]).includes(e.line) ? (e.line as LineId) : 'other',
    new: store.log.some((x) => x.quest === e.id && !x.seen),
  })
  const missedNodes = (e: QuestEntry, nodes: Record<string, string>): MissedNodeView[] => Object.entries(nodes)
    .filter(([, st]) => st === 'closed')
    .map(([nid]) => ({ node: nid, title: (nodeOf(e, nid)?.title as string | undefined) ?? nid, why: '已錯過' }))
  // 完成的線不再記每個點的狀態：錯過的點由日誌（kind closed、有 node）補回
  const closedFromLog = (quest: string): Record<string, string> => Object.fromEntries(store.log.filter((x) => x.quest === quest && x.kind === 'closed' && x.node !== null).map((x) => [x.node as string, 'closed']))
  const doneNodes = (e: QuestEntry): DoneNodeView[] => store.log
    .filter((x) => x.quest === e.id && x.kind === 'node' && x.node !== null)
    .map((x) => ({ node: x.node as string, title: nodeOf(e, x.node as string)?.title as string ?? (x.node as string), day: x.day, branch: x.branch }))
  const ids = [...Object.keys(store.active), ...Object.keys(store.done), ...Object.keys(store.closed)]
  for (const id of ids) {
    const e = questEntry(k, id)
    if (!e || !tagsAllowed(state.rules, e.tags)) continue
    const a = Object.prototype.hasOwnProperty.call(store.active, id) ? store.active[id] : undefined
    if (a) {
      const open: OpenNodeView[] = []
      const blocked = blockedFlags(e, state)
      for (const [nid, st] of Object.entries(a.nodes)) {
        if (st !== 'open') continue
        const n = nodeOf(e, nid)
        if (!n) continue
        // 第一次被看到之後就一直列著（requires 暫時不成立，例如鐘點，不撤掉）；被互斥、期限、題材關掉的不列
        const av = availability(k, state, e, a, n, blocked)
        if (!av.open && av.why !== 'requires') continue
        const c = compiledNode(k, n)
        const allies = alliesLeft(k, state, n.allies)
        const dl = c.deadline ? deadlineView(k, state, a, nid, c.deadline) : null
        open.push({ node: nid, title: typeof n.title === 'string' ? n.title : nid, where: whereOf(k, n.at), ...(allies.length > 0 ? { allies } : {}), ...(dl ? { deadline: dl } : {}) })
      }
      put(e, { ...base(e), status: 'active', since: a.since, day: null, open, done: doneNodes(e), missed: missedNodes(e, a.nodes) })
      continue
    }
    const d = Object.prototype.hasOwnProperty.call(store.done, id) ? store.done[id] : undefined
    if (d) {
      const ending = Array.isArray(e.endings) ? e.endings.find((x) => isRecord(x) && x.id === d.ending) : undefined
      const endTitle = isRecord(ending) && typeof ending.title === 'string' ? ending.title : d.ending
      put(e, { ...base(e), status: 'done', since: null, day: d.day, ending: { id: d.ending, title: endTitle }, open: [], done: doneNodes(e), missed: missedNodes(e, closedFromLog(e.id)) })
      continue
    }
    const c = store.closed[id]
    if (c) put(e, { ...base(e), status: 'closed', since: null, day: c.day, why: WHY[c.why], open: [], done: [], missed: [] })
  }
  const out: QuestLogGroup[] = []
  for (const line of LINES) {
    const list = groups.get(line)
    if (!list || list.length === 0) continue
    // 進行中的在前，新的在上；然後完成、錯過
    const rank = { active: 0, done: 1, closed: 2 } as const
    list.sort((x, y) => rank[x.status] - rank[y.status] || (y.since ?? y.day ?? 0) - (x.since ?? x.day ?? 0) || compareText(x.id, y.id))
    out.push({ line, name: LINE_NAME[line], quests: list })
  }
  return out
}

// ---- 牆報 ----

export interface BoardPost { quest: string; text: string; district: string; block?: string; since: number }

const boardStart = (e: QuestEntry): Raw | null => (isRecord(e.start) && e.start.kind === 'board' ? e.start : null)

/** 一則牆報貼文貼在這個地方嗎：寫了 block 就比街區，沒寫就比區。 */
function boardHere(start: Raw, place: QuestPlace): boolean {
  if (typeof start.block === 'string') return place.block === start.block
  return typeof start.district === 'string' && place.district === start.district
}

/** 牆報視圖：place 所在區或街區的貼文（start.kind: board、開頭的條件現在成立、沒開頭、沒錯過、題材沒關）；新的在上。 */
export function boardPosts(k: Kernel, state: GameState, place: QuestPlace): BoardPost[] {
  const store = peekStore(state)
  const now = toMinutes(state.time)
  const out: BoardPost[] = []
  for (const e of questEntries(k)) {
    const s = boardStart(e)
    if (!s || !boardHere(s, place) || startBlock(k, state, e.id) !== null) continue
    const district = typeof s.district === 'string' ? s.district : (place.district ?? '')
    out.push({
      quest: e.id, text: typeof s.text === 'string' ? s.text : '', district, ...(typeof s.block === 'string' ? { block: s.block } : {}),
      since: Object.prototype.hasOwnProperty.call(store.posted, e.id) ? (store.posted[e.id] as number) : now,
    })
  }
  return out.sort((a, b) => b.since - a.since || compareText(a.quest, b.quest))
}

/**
 * 每天 08:00 的更新（直接改傳進來的進度 store）：現在貼得出來的、還沒記的記下 at（第一次成立的時間）；已經不成立的清掉（之後再成立算新的）。
 * 有變回傳 true。run.ts 的 tick 呼叫它，和別的進度變更合成一個 ext 變更。
 */
export function applyPosted(k: Kernel, state: GameState, store: QuestStore, at: GameTime): boolean {
  const when = toMinutes(at)
  let changed = false
  for (const e of questEntries(k)) {
    if (!boardStart(e)) continue
    const shows = startBlock(k, state, e.id) === null
    const has = Object.prototype.hasOwnProperty.call(store.posted, e.id)
    if (shows && !has) { store.posted[e.id] = when; changed = true }
    else if (!shows && has) { delete store.posted[e.id]; changed = true }
  }
  return changed
}

/** applyPosted 的變更版：沒有變就是 []。 */
export function postedChanges(k: Kernel, state: GameState, at: GameTime): ReturnType<typeof storeChange>[] {
  const store = readStore(state)
  return applyPosted(k, state, store, at) ? [storeChange(store)] : []
}

// ---- 地圖標記 ----

export interface QuestMarker {
  quest: string
  node?: string
  role: 'start' | 'report'
  where: QuestWhere
  status: 'available' | 'active' | 'urgent'
  priority: 'quest'
  title: string
}

/** 這個地方是不是 at（block、bridge、net 比街區；寫了 facility 也要比設施）。 */
function placeIs(place: QuestPlace, where: QuestWhere | null): boolean {
  if (!where || place.block === undefined) return false
  if (where.kind !== 'block' && where.kind !== 'bridge' && where.kind !== 'net') return false
  if (place.block !== where.id) return false
  return where.facility === undefined || place.facility === where.facility
}

/**
 * 地圖標記視圖：place 這一塊街區（或設施）上的開啟點與回報點。
 * 開啟點：place 上現在開得了頭的線。npc：start.where 指到這裡（沒寫 start.where 的要有人註冊 npc_here 條件、而且那個人現在在這裡）；block：start.block 是這裡；board：貼文貼在這裡；rogue：place.rogue_doors 有那個流竄 AI。
 * 回報點（M6-quest-run）：線在進行、這一點開著（nodes 是 open、requires 成立、沒被關）的任務點，照 at 解出來的位置；block、bridge 比街區（寫了 facility 也比設施）；
 * npc 標在那個人所在的格子（要有人註冊 npc_here、那個人現在在這裡；她在隊上是「跟著走」，不標）；net 不標；site、area 由 M6-sites 補。
 * status：開啟點 available；回報點 active，有期限而且剩 urgent_days 天內 urgent。條件沒成立的不給（不劇透、不留殘影）。
 * 同一格多條線：開啟點在前、回報點在後，再按 since 新的在上。
 */
export function questMarkers(k: Kernel, state: GameState, place: QuestPlace): QuestMarker[] {
  const out: QuestMarker[] = []
  const store = peekStore(state)
  const hasHere = k.conditions.kinds().includes('npc_here')
  for (const e of questEntries(k)) {
    const s = isRecord(e.start) ? e.start : null
    if (!s || startBlock(k, state, e.id) !== null) continue
    let where: QuestWhere | null = null
    switch (s.kind) {
      case 'npc': {
        const npc = typeof s.npc === 'string' ? s.npc : ''
        if (s.where !== undefined) { const w = whereOf(k, s.where); if (placeIs(place, w)) where = w }
        else if (hasHere && npc && place.block !== undefined) {
          const ctx = { state, stats: k.stats, timeRules: k.timeRules, actor: state.pc ?? '' }
          if (k.conditions.test({ kind: 'npc_here', npc }, ctx)) where = { kind: 'block', id: place.block, name: nameOf(k, 'block', place.block) }
        }
        break
      }
      case 'block': {
        const w = whereOf(k, { where: 'block', block: s.block, ...(typeof s.facility === 'string' ? { facility: s.facility } : {}) })
        if (placeIs(place, w)) where = w
        break
      }
      case 'board':
        if (boardHere(s, place) && place.block !== undefined) where = { kind: 'board', id: place.block, name: nameOf(k, 'block', place.block) }
        break
      case 'rogue':
        if (typeof s.rogue === 'string' && place.rogue_doors?.includes(s.rogue) && place.block !== undefined) where = { kind: 'rogue', id: s.rogue, name: nameOf(k, 'npc', s.rogue) }
        break
    }
    if (where) out.push({ quest: e.id, role: 'start', where, status: 'available', priority: 'quest', title: titleOf(e) })
  }
  // 回報點
  const since = new Map<string, number>()
  for (const [qid, a] of Object.entries(store.active)) {
    const e = questEntry(k, qid)
    if (!e || !tagsAllowed(state.rules, e.tags)) continue
    const blocked = blockedFlags(e, state)
    for (const n of nodeList(e)) {
      const c = compiledNode(k, n)
      if (a.nodes[c.id] !== 'open' || !availability(k, state, e, a, n, blocked).open) continue
      let where: QuestWhere | null = null
      const at = isRecord(c.raw.at) ? c.raw.at : null
      if (at?.where === 'npc') {
        const npc = typeof at.npc === 'string' ? at.npc : ''
        const ctx = { state, stats: k.stats, timeRules: k.timeRules, actor: state.pc ?? '' }
        if (hasHere && npc && place.block !== undefined && !state.party.includes(npc) && k.conditions.test({ kind: 'npc_here', npc }, ctx)) where = { kind: 'npc', id: npc, name: nameOf(k, 'npc', npc) }
      } else {
        const w = whereOf(k, at)
        if (w && w.kind !== 'net' && placeIs(place, w)) where = w
      }
      if (!where) continue
      const dl = c.deadline ? deadlineView(k, state, a, c.id, c.deadline) : null
      out.push({ quest: qid, node: c.id, role: 'report', where, status: dl?.urgent ? 'urgent' : 'active', priority: 'quest', title: `${titleOf(e)}：${c.title}` })
      since.set(`${qid}:${c.id}`, a.since)
    }
  }
  const rank = (m: QuestMarker): number => (m.role === 'start' ? 0 : 1)
  return out.sort((a, b) => rank(a) - rank(b)
    || (since.get(`${b.quest}:${b.node}`) ?? 0) - (since.get(`${a.quest}:${a.node}`) ?? 0)
    || compareText(a.quest, b.quest) || compareText(a.node ?? '', b.node ?? ''))
}
