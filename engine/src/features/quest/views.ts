// L6 功能 quest 的三個視圖（DATA 14.11）：日誌 questLog、牆報 boardPosts、地圖標記 questMarkers。都是純函式：只讀狀態與內容，不改任何東西，不洩漏還沒成立的開啟點、沒開著的任務點、旗標與計數器。
// M6-quest 先做「開頭」的那一半（開啟點）；M6-quest-run 補回報點（開著的任務點）、期限（remaining_days、urgent）與已錯過的任務點。
// 加上牆報貼文「第一次成立」的記錄：每天 08:00 寫進 state.ext.quest.posted（run.ts 的 tick 呼叫 applyPosted），視圖只讀。

import type { Condition, ContentEntry, GameState, GameTime, Kernel } from '../../core'
import type { PeopleOpt, SheetDef } from '../../core'
import { Sheet, compareText, gridHere, isRecord, markersInLayout, peopleIn, pointKey, sightOf, standCells, tagsAllowed, toMinutes } from '../../core'
import { deadlineView } from './deadline'
import type { DeadlineView } from './deadline'
import { blockedFlags, nodeBlocked } from './exclusive'
import type { ClosedWhy, LineId, QuestEntry, QuestStore } from './model'
import { LINES, LINE_NAME, START_ACTION, peekStore, questEntries, questEntry, readStore, storeChange } from './model'
import { explainOnce } from './convert'
import { facilityHint, npcHint } from './hint'
import { NO_PLAY, availability, cityEventsOf, cityWaitText, compiledNode, insideFacility, nodeList, stepBlock, waitForOf } from './nodes'
import { startBlock } from './start'

type Raw = Record<string, unknown>

/** 現在這一塊街區（或設施）：地圖標記與牆報視圖的參數。rogue_doors 是這裡看得到的流竄 AI 的入口（它們的 id；由世界或網路那邊的功能算好給進來）。 */
export interface QuestPlace {
  block?: string
  district?: string
  facility?: string
  rogue_doors?: readonly string[]
  /** 站在要地、任務區域、固定子網（或群落）裡時：那一處的 id 與站的這一層（圖的 id；M6-sites）。這時 block 還是門外的街區，標記只看這幾個 */
  site?: string
  area?: string
  net?: string
  floor?: string
}

/** 解出來的位置（日誌的 where、標記的 where）。 */
export interface QuestWhere {
  kind: 'block' | 'bridge' | 'net' | 'npc' | 'site' | 'area' | 'district' | 'board' | 'rogue' | 'home'
  id: string
  name: string
  facility?: string
  /** site、area、net 的任務點寫了 floor：層名（site 的 floors[].name，沒有就圖的 name；好幾層用「、」接起來） */
  floor?: string
  /** site、area、net 的任務點寫了 marker：那一格的標記 id（畫面標在那一格；沒寫標在這一層掃描順序第一個 E） */
  marker?: string
  /**
   * 在哪、幾點的提示（0g9；hint.ts）：跟著人走的是那個人的出沒表（「平常：19:00～03:00 在半夢（中城段・北）」），
   * 街區裡的一間營業時間有限的設施是「營業 19:00～07:00」（有小地圖的店後面接「；沒開的時候進不去，這一步要進店才做得了」）。查不到資料、一直開的沒有這個欄位。畫面接在 name 後面一行小字。
   */
  hint?: string
}

export const nameOf = (k: Kernel, kind: string, id: string): string => {
  const e = k.content.hasKind(kind) ? (k.content.get(kind, id) as (ContentEntry & { name?: unknown }) | undefined) : undefined
  return typeof e?.name === 'string' && e.name.trim() ? e.name : id
}

const asRec = (v: unknown): Raw | null => (isRecord(v) ? v : null)

/** 標記蓋在人身上時的 where：{ kind: 'npc', id, name }（name 是人名，不加「跟著」；日誌的 whereOf 才加）；有出沒表多一行 hint（0g9）。 */
function npcWhere(k: Kernel, npc: string, state: GameState): QuestWhere {
  const hint = state.party.includes(npc) ? undefined : npcHint(k, npc)
  return { kind: 'npc', id: npc, name: nameOf(k, 'npc', npc), ...(hint ? { hint } : {}) }
}

/** 固定子網（net_map）與群落（net_site）的內容；都不是就是 null（網內的街區）。 */
function netEntry(k: Kernel, id: string): { kind: string; e: Raw } | null {
  for (const kind of ['net_map', 'net_site']) {
    const e = k.content.hasKind(kind) ? asRec(k.content.get(kind, id)) : null
    if (e) return { kind, e }
  }
  return null
}

/** 這一處的地圖（special_map）的圖與樓層的資料：site、area 讀 floors 與 map；固定子網讀 map；群落讀 colony.map（沒有就讀 map）。 */
function floorSource(k: Kernel, kind: 'site' | 'area' | 'net', id: string): { floors: Raw[]; sheets: Raw[]; mapId: string | null } | null {
  const hit = kind === 'net' ? netEntry(k, id)?.e : k.content.hasKind(kind) ? asRec(k.content.get(kind, id)) : null
  if (!hit) return null
  const colony = asRec(hit.colony)
  const mapId = typeof colony?.map === 'string' ? colony.map : hit.map
  const map = typeof mapId === 'string' && k.content.hasKind('special_map') ? asRec(k.content.get('special_map', mapId)) : null
  return { floors: Array.isArray(hit.floors) ? hit.floors.filter(isRecord) : [], sheets: Array.isArray(map?.sheets) ? (map!.sheets as unknown[]).filter(isRecord) : [], mapId: map && typeof mapId === 'string' ? mapId : null }
}

/** at.floor（整數第幾層、圖的 id、或它們的陣列）換成圖的 id 的清單；沒寫 floor 是 null（不限哪一層）。查不到的整數／id 原樣（字串）或略過（整數）。 */
function floorIds(k: Kernel, kind: 'site' | 'area' | 'net', id: string, floor: unknown): string[] | null {
  if (floor === undefined) return null
  const src = floorSource(k, kind, id)
  const one = (f: unknown): string[] => {
    if (typeof f === 'string' && f) return [f]
    if (typeof f === 'number') {
      const sheet = src?.floors[f - 1]?.id ?? src?.sheets[f - 1]?.id
      return typeof sheet === 'string' ? [sheet] : []
    }
    return []
  }
  return Array.isArray(floor) ? floor.flatMap(one) : one(floor)
}

/** 圖的 id 對成層名：site 的 floors[].name，沒有就圖的 name，再沒有就 id。 */
function floorName(k: Kernel, kind: 'site' | 'area' | 'net', id: string, sheet: string): string {
  const src = floorSource(k, kind, id)
  const named = (rows: Raw[] | undefined) => {
    const n = rows?.find((r) => r.id === sheet)?.name
    return typeof n === 'string' && n.trim() ? n : null
  }
  return named(src?.floors) ?? named(src?.sheets) ?? sheet
}

/** site、area、net 的 at 寫了 floor、marker 時，QuestWhere 多帶的欄位。 */
function floorExtras(k: Kernel, kind: 'site' | 'area' | 'net', id: string, at: Raw): Pick<QuestWhere, 'floor' | 'marker'> {
  const ids = floorIds(k, kind, id, at.floor)
  return {
    ...(ids && ids.length > 0 ? { floor: ids.map((x) => floorName(k, kind, id, x)).join('、') } : {}),
    ...(typeof at.marker === 'string' && at.marker ? { marker: at.marker } : {}),
  }
}

/** net 的地名：固定子網（net_map）、群落（net_site）、網內的街區（block），有人定義那個種類才查；都查不到是 id。 */
function netName(k: Kernel, id: string): string {
  const n = netEntry(k, id)
  return n && typeof n.e.name === 'string' && n.e.name.trim() ? n.e.name : nameOf(k, 'block', id)
}

/** 照 at（DATA 14.4）解出地名；格式壞的是 null。net 寫內海的地名（固定子網、群落、網內的街區），不給座標；npc 是「跟著 <名字>」。site、area、net 寫了 floor／marker 時多帶層名與標記。給 state 時，人已經在那間店裡就不寫「要進店才做得了」（4406）。 */
export function whereOf(k: Kernel, at: unknown, state?: GameState): QuestWhere | null {
  if (!isRecord(at)) return null
  const w = at.where
  const pick = (key: string): string | null => (typeof at[key] === 'string' && (at[key] as string).length > 0 ? (at[key] as string) : null)
  switch (w) {
    case 'block': {
      const id = pick('block')
      if (!id) return null
      const fac = pick('facility')
      const hint = fac ? facilityHint(k, id, fac, state !== undefined && insideFacility(k, state, id, fac)) : undefined
      return { kind: 'block', id, name: nameOf(k, 'block', id), ...(fac ? { facility: fac } : {}), ...(hint ? { hint } : {}) }
    }
    case 'bridge': { const id = pick('bridge'); return id ? { kind: 'bridge', id, name: nameOf(k, 'block', id) } : null }
    case 'net': { const id = pick('net'); return id ? { kind: 'net', id, name: netName(k, id), ...floorExtras(k, 'net', id, at) } : null }
    case 'npc': {
      const id = pick('npc')
      if (!id) return null
      // 他已經在隊上：作息說的是他平常在哪，現在跟著你走，不附（v0.1.6 S4）
      const hint = state?.party.includes(id) ? undefined : npcHint(k, id)
      return { kind: 'npc', id, name: `跟著 ${nameOf(k, 'npc', id)}`, ...(hint ? { hint } : {}) }
    }
    case 'site': { const id = pick('site'); return id ? { kind: 'site', id, name: nameOf(k, 'site', id), ...floorExtras(k, 'site', id, at) } : null }
    case 'area': { const id = pick('area'); return id ? { kind: 'area', id, name: nameOf(k, 'area', id), ...floorExtras(k, 'area', id, at) } : null }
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
  /**
   * 開著、但現在還做不了（requires 暫時不成立：不在家、時間、親密度……）時，還缺什麼（引擎的說明句，一條一句接起來；0i2）。
   * 內海戰的任務點還會寫誰沒有橋、沒有甲板、沒裝武器構裝（v0.1.6 S4）。只列非旗標的條件（旗標是前面的任務點，沒做完這一點不會開著）；沒有說明句的條件不列；做得了的點沒有這個欄位。
   */
  waiting?: string
  /** 這一點是「等別處做完」（wait_for；0jn）：按它沒有用，waiting 是它在等什麼（例：打工那一班遇到的事件）；畫面可以在那件事發生的地方（打工視窗）提醒 */
  awaits?: true
  /** 期限（有 deadline、計時開始了才有）：days 是 remaining_days（到期前 urgent_days 天起 urgent），city_event 是大事的名字 */
  deadline?: DeadlineView
}
/** 下一步（0hw，0ga P5）：進行中、手上沒有開著的任務點時，還沒開的那一點只差時間、親密度這類條件（前面的任務點都做完了）；why 是引擎的說明句。 */
export interface NextNodeView {
  node: string
  title: string
  why: string
  /** 這一點寫在哪（有 at）；缺的是「在自己的住處」而沒寫在哪的是回家（0ih：下一步也要有「回家」可以帶路）；都沒有就沒這個欄位 */
  where?: QuestWhere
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
  /** 這條線的日誌條目是不是都看過了（new 的反面；動作 seeQuest 之後是 true，存進存檔） */
  seen: boolean
  /** 完成的：結局的 id 與名字 */
  ending?: { id: string; title: string }
  /** 停住的：白話的原因 */
  why?: string
  /** 開著的任務點（只有 active 給） */
  open: OpenNodeView[]
  /** 手上沒有開著的任務點時：接下來可能開的（最多 2 點）；有開著的、或沒有可寫的就沒有這個欄位（只有 active 給） */
  next?: NextNodeView[]
  /** 做完的任務點（active 與 done 給；closed 只標已錯過，不給內容） */
  done: DoneNodeView[]
  /** 錯過的任務點（active 與 done 給；日誌標「已錯過」） */
  missed: MissedNodeView[]
}

export interface QuestLogGroup { line: LineId; name: string; quests: QuestLogEntry[] }

const WHY: Record<ClosedWhy, string> = { missed: '已錯過', expired: '期限到了，沒趕上', failed: '任務失敗' }

const titleOf = (e: QuestEntry): string => (typeof e.title === 'string' && e.title.trim() ? e.title : e.id)
const nodeOf = (e: QuestEntry, id: string): Raw | undefined => (Array.isArray(e.nodes) ? e.nodes.find((n) => isRecord(n) && n.id === id) : undefined)

/** 條件裡有沒有看任務旗標（前面的任務點還沒做完才不成立的那種）。城市大事的旗標（city_event:…）是等日子，不算（v0.1.7 C2b）。 */
const needsFlag = (c: { kind?: unknown; of?: unknown }): boolean => (c.kind === 'flag' && cityEventsOf(c).length === 0) || (Array.isArray(c.of) ? c.of.some((x) => isRecord(x) && needsFlag(x)) : isRecord(c.of) && needsFlag(c.of))

/** 這一步的玩法現在做不了的原因（內海戰沒有橋、沒有甲板、沒裝武器構裝……；v0.1.6 S4）；玩法沒裝的不寫。 */
function playWait(k: Kernel, state: GameState, c: ReturnType<typeof compiledNode>, blocked: ReadonlySet<string>): string | null {
  const why = stepBlock(k, state, c, blocked)
  return why === NO_PLAY ? null : why
}

/** 幾個小時寫成話：滿兩週的整週數寫週，整天寫天，其他寫小時。 */
const spanText = (hours: number): string => (hours >= 336 && hours % 168 === 0 ? `${hours / 168} 週` : hours % 24 === 0 ? `${hours / 24} 天` : `${hours} 小時`)

/**
 * 做完的任務點排了日子才會成立的旗標（結果的 `later`：借錢之後八週、三天後再見面）→「做完『某一點』之後要等多久」（v0.1.7 F19）。
 * 只讀這條線自己的內容與走過的點（選擇點只看選了的那一個選項），不讀 later 的存檔。
 */
function laterWaits(k: Kernel, e: QuestEntry, a: { nodes: Record<string, string>; picks: Record<string, string> }): Map<string, string> {
  const out = new Map<string, string>()
  for (const n of nodeList(e)) {
    const c = compiledNode(k, n)
    if (a.nodes[c.id] !== 'done') continue
    const picked = c.options.find((o) => o.label === a.picks[c.id])
    for (const h of picked ? [c, picked] : [c]) {
      for (const o of [h.success, h.fail, h.alt, ...h.extra.map((x) => x.outcome)]) {
        for (const l of o?.later ?? []) {
          const hours = l.after_hours
          if (typeof hours !== 'number' || hours <= 0) continue
          const flags = Array.isArray(l.flags) ? l.flags : isRecord(l.flags) ? Object.keys(l.flags) : []
          for (const f of flags) if (typeof f === 'string') out.set(f, `做完「${c.title}」之後要等 ${spanText(hours)}`)
        }
      }
    }
  }
  return out
}

/** 這個不成立的條件缺的只是在等日子的旗標時，要等多久（laterWaits 的那句話）；缺別的旗標是 null。any 有一個等得到就算，all 要每一個不成立的都等得到。 */
function laterWhy(k: Kernel, x: unknown, waits: ReadonlyMap<string, string>, ctx: Parameters<Kernel['conditions']['test']>[1]): string | null {
  if (!isRecord(x) || waits.size === 0) return null
  if (x.kind === 'flag') return (typeof x.key === 'string' ? waits.get(x.key) : undefined) ?? null
  if ((x.kind !== 'any' && x.kind !== 'all') || !Array.isArray(x.of)) return null
  const rows = x.of.filter((y) => !k.conditions.test(y as never, ctx)).map((y) => laterWhy(k, y, waits, ctx))
  const hit = rows.filter((y): y is string => y !== null)
  return hit.length === 0 || (x.kind === 'all' && hit.length < rows.length) ? null : [...new Set(hit)].join('；')
}

/** 沒成立的條件的說明句；等城市大事的加上要等多久（cityWaitText）。 */
function explainCity(k: Kernel, state: GameState, requires: readonly Condition[], x: Condition): string | null {
  const why = explainOnce(k, x, { state, stats: k.stats, timeRules: k.timeRules })
  return why ? `${why}${cityWaitText(k, state, requires, x)}` : why
}

/** 還沒開的任務點裡，前面的都做完了、只差別的條件（時間、親密度、信譽……，與做完之後排好日子的旗標）的：給日誌寫「下一步」。照任務點的順序，最多 2 點。 */
function nextNodes(k: Kernel, state: GameState, e: QuestEntry, a: { nodes: Record<string, string>; picks: Record<string, string> }, blocked: ReadonlySet<string>): NextNodeView[] {
  const out: NextNodeView[] = []
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  const waits = laterWaits(k, e, a)
  for (const n of nodeList(e)) {
    const c = compiledNode(k, n)
    if (a.nodes[c.id] !== undefined || nodeBlocked(e, c, state, blocked)) continue
    const failing = c.requires.filter((x) => !k.conditions.test(x, ctx))
    const wait = new Map(failing.map((x) => [x, laterWhy(k, x, waits, ctx)]))
    if (failing.length === 0 || failing.some((x) => !wait.get(x) && needsFlag(x as { kind?: unknown; of?: unknown }))) continue
    const why = failing.map((x) => wait.get(x) ?? explainCity(k, state, c.requires, x)).filter((x): x is string => typeof x === 'string' && x !== '')
    if (why.length === 0) continue
    const homeFail = failing.some((x) => homeFailing(k, x as { kind?: unknown; of?: unknown }, ctx))
    const play = playWait(k, state, c, blocked)
    if (play) why.push(play.replace(/。$/, ''))
    const where = whereOf(k, n.at, state) ?? (homeFail ? HOME_WHERE : null)
    out.push({ node: c.id, title: typeof n.title === 'string' ? n.title : c.id, why: why.join('；'), ...(where ? { where } : {}) })
    if (out.length >= 2) break
  }
  return out
}

/** 回家的下一步：沒寫在哪的任務點缺的是「在自己的住處」時，日誌的 where（id 'main' 是家；畫面帶路用引擎的 routeToHome）。
 * 任務點列在街區地圖上（hereMatches），進了住處的地圖不列，所以名字寫的是街上那一格，不寫「回家」（那是進門的按鈕；r53 甲 10）。 */
export const HOME_WHERE: QuestWhere = { kind: 'home', id: 'main', name: '家門口（街上那一格）' }

/** 這個條件現在不成立的部分裡，有沒有「在自己的住處」（at_home；all 往裡面找）。 */
function homeFailing(k: Kernel, c: { kind?: unknown; of?: unknown }, ctx: Parameters<Kernel['conditions']['test']>[1]): boolean {
  if (k.conditions.test(c as never, ctx)) return false
  if (c.kind === 'at_home') return true
  return c.kind === 'all' && Array.isArray(c.of) && c.of.some((x) => isRecord(x) && homeFailing(k, x, ctx))
}

/** 開著的任務點現在做不了時，缺什麼：非旗標的條件的說明句（接起來）；缺「在家」記 home。都沒有說明句的給 null why。 */
function waitingOf(k: Kernel, state: GameState, requires: readonly unknown[]): { why: string | null; home: boolean } {
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  const failing = requires.filter((x) => isRecord(x) && !k.conditions.test(x as never, ctx))
  const why = failing.filter((x) => !needsFlag(x as { kind?: unknown; of?: unknown })).map((x) => explainCity(k, state, requires as readonly Condition[], x as unknown as Condition)).filter((x): x is string => typeof x === 'string' && x !== '')
  return { why: why.length > 0 ? why.join('；') : null, home: failing.some((x) => homeFailing(k, x as { kind?: unknown; of?: unknown }, ctx)) }
}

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
  const base = (e: QuestEntry): Pick<QuestLogEntry, 'id' | 'title' | 'summary' | 'line' | 'new' | 'seen'> => {
    const fresh = store.log.some((x) => x.quest === e.id && !x.seen)
    return {
    id: e.id, title: titleOf(e), summary: typeof e.summary === 'string' ? e.summary : '', line: (LINES as readonly unknown[]).includes(e.line) ? (e.line as LineId) : 'other',
      new: fresh, seen: !fresh,
    }
  }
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
        // 還做不了的點：缺什麼（waiting）；缺的是「在自己的住處」而這一點沒寫在哪的，下一步就是回家（where 是 home，畫面照它帶路；0i2）
        const wait = av.open ? null : waitingOf(k, state, c.requires)
        const where = whereOf(k, n.at, state) ?? (wait?.home ? HOME_WHERE : null)
        // 等別處立旗標才算做完的點（0jn wait_for）：還缺的就是它寫的那句話
        const waitFor = waitForOf(n)
        const waiting = waitFor ? waitFor.text : [wait?.why, playWait(k, state, c, blocked)].filter(Boolean).join('；')
        open.push({ node: nid, title: typeof n.title === 'string' ? n.title : nid, where, ...(waiting ? { waiting } : {}), ...(waitFor ? { awaits: true as const } : {}), ...(allies.length > 0 ? { allies } : {}), ...(dl ? { deadline: dl } : {}) })
      }
      const next = open.length === 0 ? nextNodes(k, state, e, a, blocked) : []
      put(e, { ...base(e), status: 'active', since: a.since, day: null, open, ...(next.length > 0 ? { next } : {}), done: doneNodes(e), missed: missedNodes(e, a.nodes) })
      continue
    }
    const d = Object.prototype.hasOwnProperty.call(store.done, id) ? store.done[id] : undefined
    if (d) {
      const ending = Array.isArray(e.endings) ? e.endings.find((x) => isRecord(x) && x.id === d.ending) : undefined
      // 結局沒有名字（線沒列結局、結果寫 complete: true）：只寫「已完成」，不露結局的 id（v0.1.7）
      const endTitle = isRecord(ending) && typeof ending.title === 'string' && ending.title.trim() !== '' ? ending.title : '已完成'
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

/** 失效的進度（讀檔時內容裡已經沒有的線或任務點，由 orphanChanges 搬走的）：一筆一句的資料；node 是整條線不見時的 null。 */
export function questOrphans(state: Pick<GameState, 'ext'>): Array<{ quest: string; node: string | null; from: 'active' | 'done' | 'closed' }> {
  return peekStore(state).orphans.map((o) => ({ quest: o.quest, node: o.node ?? null, from: o.from }))
}

// ---- 牆報 ----

/**
 * block：這則現在接不了的原因（一句完整的話；接得了是 null；和 GridUse.block 同一個慣例）：開頭的條件沒成立（startBlock），或視窗、活動擋著（接的時候會被擋的那一句）。畫面照它灰掉「接」。
 * pinned：貼文只貼在某一塊街區時那塊街區的 id（原本叫 block；M6 收尾丙 8 讓出名字）；整區的沒有。
 */
export interface BoardPost { quest: string; text: string; district: string; pinned?: string; since: number; block: string | null }

const boardStart = (e: QuestEntry): Raw | null => (isRecord(e.start) && e.start.kind === 'board' ? e.start : null)

/** 這塊街區有沒有牆報板。 */
function hasBoard(k: Kernel, block: string): boolean {
  const b = k.content.hasKind('block') ? (k.content.get('block', block) as { facilities?: unknown } | undefined) : undefined
  return isRecord(b?.facilities) && Object.values(b.facilities).some((f) => isRecord(f) && isBoardType(k, f.type))
}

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
      quest: e.id, text: typeof s.text === 'string' ? s.text : '', district, ...(typeof s.block === 'string' ? { pinned: s.block } : {}),
      since: Object.prototype.hasOwnProperty.call(store.posted, e.id) ? (store.posted[e.id] as number) : now,
      block: k.activity.blockOf(state, `commit:${START_ACTION}`),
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

/** 地圖標記。where.marker 有寫：標在那一格；沒寫：標在這一層掃描順序第一個 E（畫面照做；M6-sites）。 */
export interface QuestMarker {
  quest: string
  node?: string
  role: 'start' | 'report'
  where: QuestWhere
  status: 'available' | 'active' | 'urgent'
  priority: 'quest'
  title: string
  /**
   * 格子座標（任務點在格子圖上時；M6 收尾丙 8）：map 是 special_map 的 id、sheet 是那張圖（層）、x、y 是格子。
   * 街區與橋接區：設施的格子（start.facility／at.facility、牆報板、流竄 AI 的門）；要地、區域、固定子網與群落：where.marker 那一格，沒寫是這一層掃描順序第一個 E。
   * 查不到格子（沒有設施、npc 跟著走、圖不在）沒有這個欄位。
   */
  at?: MarkerAt
}
export interface MarkerAt { map: string; sheet: string; x: number; y: number }

/** 固定子網與群落（要標的 net）；網內的街區不是（照舊不標）。 */
const isNetPlace = (k: Kernel, id: string): boolean => netEntry(k, id) !== null

/**
 * 這個地方是不是 at：block、bridge、net（網內的街區）比街區（寫了 facility 也要比設施；place 只給街區、沒給 facility 時，街區上各設施的點都算）；
 * site、area、net（固定子網、群落）比 place 的那一處，寫了 floor 的要站在那一層（at 是原本的寫法，floor 在裡面；M6-sites）。
 */
function placeIs(k: Kernel, place: QuestPlace, where: QuestWhere | null, at: unknown): boolean {
  if (!where) return false
  if (where.kind === 'site' || where.kind === 'area' || (where.kind === 'net' && isNetPlace(k, where.id))) {
    if (place[where.kind] !== where.id) return false
    const floors = isRecord(at) ? floorIds(k, where.kind, where.id, at.floor) : null
    return floors === null || (place.floor !== undefined && floors.includes(place.floor))
  }
  if (place.block === undefined) return false
  if (where.kind !== 'block' && where.kind !== 'bridge' && where.kind !== 'net') return false
  if (place.block !== where.id) return false
  // 只問街區（place.facility 沒給）：這塊街區各設施上的任務點也一起回（M7-gaps-feature 第 3 項；at 是設施在街區圖上的 F 格，markerAt 照 where.facility 找）
  return where.facility === undefined || place.facility === undefined || place.facility === where.facility
}

/**
 * 寫在街區上、但不是問的那一塊（那一間）：不用算條件就知道不標（placeIs 一定是 false）。別的寫法回 false，照舊算。
 * 走一步會替每一間關著的店各問一次標記，大半的線都不在那裡（v0.1.8 P2）。
 */
const elsewhere = (place: QuestPlace, at: unknown): boolean =>
  isRecord(at) && at.where === 'block' && (place.block !== at.block || (place.facility !== undefined && typeof at.facility === 'string' && at.facility !== '' && at.facility !== place.facility))

/** 這種開頭在問的地方一定不標（沒有標記的開頭種類也是）：先看它，才算開頭的條件。 */
function startElsewhere(place: QuestPlace, s: Raw): boolean {
  switch (s.kind) {
    case 'npc': return s.where === undefined ? place.block === undefined || place.facility !== undefined : elsewhere(place, s.where)
    case 'block': return elsewhere(place, { where: 'block', block: s.block, facility: s.facility })
    case 'board': return !boardHere(s, place)
    case 'rogue': return typeof s.rogue !== 'string' || !place.rogue_doors?.includes(s.rogue)
    default: return true
  }
}

/**
 * 沒有任何標記的一層要標任務時的那一格：站得了人的地板裡，從最多個樓梯口一到就看得到的（地圖只畫看過的格子，標在看不到的地方等於沒標）；
 * 一樣多時離圖中心近的先，再照掃描順序。只看版面，同一張圖只算一次。
 */
const MIDDLE = new WeakMap<object, [number, number] | null>()
function middleOf(sheet: Raw): [number, number] | null {
  const kept = MIDDLE.get(sheet)
  if (kept !== undefined) return kept
  let best: { at: [number, number]; seen: number; far: number } | null = null
  if (Array.isArray(sheet.layout) && Array.isArray(sheet.size)) {
    const def = sheet as unknown as SheetDef
    const s = new Sheet(def)
    const views = (def.links ?? []).flatMap((l) => l.at.map(([x, y]) => s.visibleFrom({ x, y }, sightOf(def))))
    for (const at of standCells(s)) {
      const seen = views.filter((v) => v.has(pointKey(at[0], at[1]))).length
      const far = Math.abs(at[0] - (s.w - 1) / 2) + Math.abs(at[1] - (s.h - 1) / 2)
      if (best === null || seen > best.seen || (seen === best.seen && far < best.far)) best = { at, seen, far }
    }
  }
  MIDDLE.set(sheet, best?.at ?? null)
  return best?.at ?? null
}

/**
 * 一張圖（sheet）上找格子：先看 cells 的 id（標記）、再看版面掃描出來的 id；沒給 marker 時取第一個 E（沒有 E 取 cells 第一個）；
 * 這一層一個標記都沒有（九號塔的 2F、3F）取一到這一層就看得到、離中間近的一格（middleOf），地圖上才看得到「!」（v0.1.7 重驗 F25）。
 */
function cellOn(sheet: Raw, marker?: string): [number, number] | null {
  const cells = (Array.isArray(sheet.cells) ? sheet.cells : []).filter(isRecord).filter((c) => Array.isArray(c.at) && c.at.length === 2 && typeof c.at[0] === 'number' && typeof c.at[1] === 'number') as unknown as Array<{ id?: unknown; at: [number, number]; mark?: unknown; rogue_door?: unknown }>
  if (marker !== undefined) {
    const m = cells.find((c) => c.id === marker)
    if (m) return m.at
    const scanned = Array.isArray(sheet.layout) ? markersInLayout(sheet as unknown as SheetDef).find((c) => c.id === marker) : undefined
    return scanned ? scanned.at : null
  }
  const first = cells.find((c) => c.mark === 'E') ?? cells[0]
  return first ? first.at : middleOf(sheet)
}

const sheetsOf = (map: Raw | null): Raw[] => (Array.isArray(map?.sheets) ? (map!.sheets as unknown[]).filter(isRecord) : [])

/** 這個標記在格子圖上的座標（QuestMarker.at）；放不到格子上是 undefined。 */
/** 這一種設施是牆報板嗎：設施種類（facility_type）有 board: true（W32）。查不到是 false。 */
export function isBoardType(k: Pick<Kernel, 'content'>, type: unknown): boolean {
  if (typeof type !== 'string' || !k.content.hasKind('facility_type')) return false
  return (k.content.get('facility_type', type) as { board?: unknown } | undefined)?.board === true
}

function markerAt(k: Kernel, place: QuestPlace, where: QuestWhere, rawAt: unknown): MarkerAt | undefined {
  const out = (map: string, sheet: Raw, pt: [number, number] | null): MarkerAt | undefined => (pt ? { map, sheet: String(sheet.id), x: pt[0], y: pt[1] } : undefined)
  if (where.kind === 'site' || where.kind === 'area' || where.kind === 'net') {
    const kind = where.kind
    const src = floorSource(k, kind, where.id)
    if (!src?.mapId) return undefined
    const wanted = place.floor ?? floorIds(k, kind, where.id, isRecord(rawAt) ? rawAt.floor : undefined)?.[0]
    const sheet = src.sheets.find((x) => x.id === wanted) ?? src.sheets[0]
    return sheet ? out(src.mapId, sheet, cellOn(sheet, where.marker)) : undefined
  }
  // 街區、橋接區、牆報、流竄 AI 的門：都在這一塊街區的圖上
  if (place.block === undefined || !k.content.hasKind('block')) return undefined
  const block = asRec(k.content.get('block', place.block))
  const mapId = typeof block?.map === 'string' ? block.map : null
  const map = mapId && k.content.hasKind('special_map') ? asRec(k.content.get('special_map', mapId)) : null
  const sheet = sheetsOf(map)[0]
  if (!mapId || !sheet) return undefined
  if (where.kind === 'board') {
    const fac = asRec(block?.facilities) ?? {}
    const board = Object.entries(fac).find(([, f]) => isRecord(f) && isBoardType(k, f.type))
    return board ? out(mapId, sheet, cellOn(sheet, board[0])) : undefined
  }
  if (where.kind === 'rogue') {
    const door = (Array.isArray(sheet.cells) ? sheet.cells : []).find((c) => isRecord(c) && c.rogue_door === where.id) as { at?: unknown } | undefined
    return door && Array.isArray(door.at) && door.at.length === 2 ? out(mapId, sheet, door.at as [number, number]) : undefined
  }
  if ((where.kind === 'block' || where.kind === 'bridge') && where.facility !== undefined) return out(mapId, sheet, cellOn(sheet, where.facility))
  return undefined
}

/**
 * 地圖標記視圖：place 這一塊街區（或設施）上的開啟點與回報點。
 * 開啟點：place 上現在開得了頭的線。npc：start.where 指到這裡；沒寫 start.where 的要有人註冊 npc_here 條件、而且那個人和主角在同一處，標在人身上（where 是 { kind: 'npc' }，只在問街區時給；畫面照 gridView().people 找那個人的格子）；block：start.block 是這裡；board：貼文貼在這裡；rogue：place.rogue_doors 有那個流竄 AI。
 * 回報點（M6-quest-run）：線在進行、這一點開著（nodes 是 open、requires 成立、沒被關）的任務點，照 at 解出來的位置；block、bridge 比街區（寫了 facility 也比設施）；
 * npc 標在那個人所在的格子（要有人註冊 npc_here、那個人現在在這裡；她在隊上是「跟著走」，不標）；
 * site、area、固定子網與群落（M6-sites）：place 是那一處（寫了 floor 的任務點要站在那一層；place.floor 是圖的 id）就給，where 帶層名 floor 與 marker；網內的街區照舊不標。
 * status：開啟點 available；回報點 active，有期限而且剩 urgent_days 天內 urgent。條件沒成立的不給（不劇透、不留殘影）。
 * 同一格多條線：開啟點在前、回報點在後，再按 since 新的在上。
 * o.people：這張圖上站著誰（畫面已經算好的 gridPeople；同 gridView 的 PeopleOpt）。給了就不必每問一個人各排一次，結果一樣。
 */
export function questMarkers(k: Kernel, state: GameState, place: QuestPlace, o: PeopleOpt = {}): QuestMarker[] {
  const out: QuestMarker[] = []
  const store = peekStore(state)
  const hasHere = k.conditions.kinds().includes('npc_here')
  /** 他和主角在同一處（條件 npc_here）：站在格子圖上、又給了 people 就看那一份，其餘問條件 */
  const isHere = (npc: string): boolean => (o.people !== undefined && gridHere(k, state) !== null
    ? npc !== state.pc && (state.party.includes(npc) || peopleIn(k, state, o).some((p) => p.id === npc))
    : k.conditions.test({ kind: 'npc_here', npc }, { state, stats: k.stats, timeRules: k.timeRules, actor: state.pc ?? '' }))
  for (const e of questEntries(k)) {
    const s = isRecord(e.start) ? e.start : null
    if (!s || startElsewhere(place, s) || startBlock(k, state, e.id) !== null) continue
    let where: QuestWhere | null = null
    switch (s.kind) {
      case 'npc': {
        const npc = typeof s.npc === 'string' ? s.npc : ''
        if (s.where !== undefined) {
          const w = whereOf(k, s.where, state)
          // 開頭寫了地點的：提示寫這個人什麼時候在那一塊（v0.1.7；以前只寫店的營業時間，不知道哪個時段等得到他）
          const hint = w?.kind === 'block' && npc && !state.party.includes(npc) ? npcHint(k, npc, w.id) : undefined
          if (w && placeIs(k, place, w, s.where)) where = hint ? { ...w, hint } : w
        } else if (hasHere && npc && place.block !== undefined) {
          // 開啟點蓋在人身上（P9）：同一處就標（npc_here），只在問街區那一次給（問設施時不重複）
          if (place.facility === undefined && isHere(npc)) where = npcWhere(k, npc, state)
        }
        break
      }
      case 'block': {
        const raw = { where: 'block', block: s.block, ...(typeof s.facility === 'string' ? { facility: s.facility } : {}) }
        const w = whereOf(k, raw, state)
        if (placeIs(k, place, w, raw)) where = w
        break
      }
      case 'board':
        // 沒釘街區（整區的貼文）：只標這一區真的有牆報板的街區，不是每一塊都標（v016-S6）
        if (boardHere(s, place) && place.block !== undefined && (typeof s.block === 'string' || hasBoard(k, place.block))) where = { kind: 'board', id: place.block, name: nameOf(k, 'block', place.block) }
        break
      case 'rogue':
        if (typeof s.rogue === 'string' && place.rogue_doors?.includes(s.rogue) && place.block !== undefined) where = { kind: 'rogue', id: s.rogue, name: nameOf(k, 'rogue_ai', s.rogue) }
        break
    }
    // 開頭只在幾點到幾點成立（requires.hours）：標記寫出時間，免得過了就不見、看不出為什麼（長局 L8-④）
    const hours = isRecord(s.requires) ? s.requires.hours : undefined
    if (where && where.hint === undefined && Array.isArray(hours) && hours.length === 2) where = { ...where, hint: `只在 ${hours[0]} 點到 ${hours[1]} 點` }
    if (where) {
      const at = markerAt(k, place, where, s.kind === 'npc' ? s.where : s.kind === 'block' ? { where: 'block', block: s.block, ...(typeof s.facility === 'string' ? { facility: s.facility } : {}) } : undefined)
      out.push({ quest: e.id, role: 'start', where, status: 'available', priority: 'quest', title: titleOf(e), ...(at ? { at } : {}) })
    }
  }
  // 回報點
  const since = new Map<string, number>()
  for (const [qid, a] of Object.entries(store.active)) {
    const e = questEntry(k, qid)
    if (!e || !tagsAllowed(state.rules, e.tags)) continue
    const blocked = blockedFlags(e, state)
    for (const n of nodeList(e)) {
      const c = compiledNode(k, n)
      const at = isRecord(c.raw.at) ? c.raw.at : null
      if (a.nodes[c.id] !== 'open' || elsewhere(place, at) || !availability(k, state, e, a, n, blocked).open) continue
      let where: QuestWhere | null = null
      if (at?.where === 'npc') {
        const npc = typeof at.npc === 'string' ? at.npc : ''
        if (hasHere && npc && place.block !== undefined && !state.party.includes(npc) && isHere(npc)) where = npcWhere(k, npc, state)
      } else {
        const w = whereOf(k, at, state)
        if (w && (w.kind !== 'net' || isNetPlace(k, w.id)) && placeIs(k, place, w, at)) where = w
      }
      if (!where) continue
      const dl = c.deadline ? deadlineView(k, state, a, c.id, c.deadline) : null
      const cell = markerAt(k, place, where, at)
      out.push({ quest: qid, node: c.id, role: 'report', where, status: dl?.urgent ? 'urgent' : 'active', priority: 'quest', title: `${titleOf(e)}：${c.title}${waitForOf(c.raw) ? `（還缺：${waitForOf(c.raw)!.text}）` : ''}`, ...(cell ? { at: cell } : {}) })
      since.set(`${qid}:${c.id}`, a.since)
    }
  }
  const rank = (m: QuestMarker): number => (m.role === 'start' ? 0 : 1)
  return out.sort((a, b) => rank(a) - rank(b)
    || (since.get(`${b.quest}:${b.node}`) ?? 0) - (since.get(`${a.quest}:${a.node}`) ?? 0)
    || compareText(a.quest, b.quest) || compareText(a.node ?? '', b.node ?? ''))
}
