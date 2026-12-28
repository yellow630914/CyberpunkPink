// L6 功能 quest 的資料與純函式：內容種類的名字、規則表的預設、劇情計數器的定義、狀態 state.ext.quest 的形狀與讀法。不碰登錄表（登錄在 index.ts）。
// 規格：DATA 第 14 節（14.1、14.2、14.7、14.8、14.10）；dev/adr/0021 第四節、W20、W21、W35、W38；dev/work/M6-quest.md。
//
// 狀態 state.ext.quest（DATA 14.10）：active、done、closed、log、counter_log、orphans，另加 skipped（M6-quest-start：街區開頭的「現在不管」）、intro（街區開頭那一幕還等著回答的）、
// posted（牆報貼文第一次成立的時間，views.ts 的每日更新）、seq（日誌流水號）。讀的時候一律走 readStore／peekStore：缺欄位、壞掉的單筆都略過，不丟錯。
// 旗標在 state.flags（鍵 story:<名稱>）、計數器在 state.counters（鍵 story:<id>），不在這裡。

import type { ContentEntry, GameState, Kernel } from '../../core'
import { REP_TIER_MIN, clone, isRecord, isSafeInt, peekSealed, toMinutes } from '../../core'

export const OWNER = 'quest'
export const EXT = 'quest'
export const QUEST_KIND = 'quest'
export const RULE_KIND = 'story_rule'
export const COUNTER_KIND = 'counter'
/** 一條線開頭的報告 action（triggers.ts 發；牆報貼文的「接」灰掉原因看 commit:<它> 的活動擋，views.ts 也要用）。 */
export const START_ACTION = 'quest.start'

/** 旗標的鍵前綴（DATA 14.7）：資料裡寫名稱，引擎加 story:。 */
export const STORY_FLAG_PREFIX = 'story:'
export const storyFlag = (name: string): string => `${STORY_FLAG_PREFIX}${name}`
export const isFlagName = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9_]+$/.test(v)

/** 八種開頭（DATA 14.3；0cg 加了 door：走出家門）。 */
export const START_KINDS = ['auto', 'npc', 'block', 'event', 'board', 'rogue', 'bond', 'door'] as const
export type StartKind = (typeof START_KINDS)[number]
/** 任務點的種類（DATA 14.4）。 */
export const NODE_KINDS = ['story', 'check', 'choice', 'combat', 'netfight', 'opinion', 'commission'] as const
export type NodeKind = (typeof NODE_KINDS)[number]
/** 日誌的分組（DATA 14.2 的 line）。 */
export const LINES = ['origin', 'path', 'fixer', 'partner', 'rogue', 'faction', 'other', 'bond', 'legend'] as const
export type LineId = (typeof LINES)[number]
export const LINE_NAME: Record<LineId, string> = { origin: '出身', path: '路數', fixer: '中間人', partner: '夥伴', rogue: '流竄 AI', faction: '勢力', other: '其他', bond: '親密與鄰居', legend: '傳奇' }

/** 單次 counters 的上限（DATA 14.8：任務點與結局每個計數器每次 |delta| ≤ 2）。 */
export const COUNTER_DELTA_MAX = 2

// ---- 規則表 story_rule（DATA 14.1） ----

export interface StoryPrefix {
  prefix: string
  line: LineId
  name: string
  /** 只記旗標、沒有任務線（lg_：傳奇人物的伏筆）：不能當線的 id 的前綴 */
  flags_only?: boolean
}

export interface StoryRules {
  prefixes: StoryPrefix[]
  board_text_max: number
  retry_hours: number
  legend_hint: string
  log_max: number
  counter_log_max: number
  urgent_days: number
  /** 到信譽每一階要的信譽值（CORE_RULES 第 8 節：0、15、35、55、75、90；條件 rep 的階換成數字用） */
  rep_tiers: number[]
}

/** 內建的前綴（DATA 14.7）。世界包的 story_rule.prefixes 疊在後面（同一個前綴取資料的）。 */
export const DEFAULT_PREFIXES: StoryPrefix[] = [
  { prefix: 'org_', line: 'origin', name: '出身' },
  { prefix: 'pth_', line: 'path', name: '路數' },
  { prefix: 'fx_', line: 'fixer', name: '中間人' },
  { prefix: 'fd_', line: 'fixer', name: '中間人的日常' },
  { prefix: 'cp_', line: 'partner', name: '夥伴' },
  { prefix: 'rg_', line: 'rogue', name: '流竄 AI' },
  { prefix: 'fc_', line: 'faction', name: '勢力' },
  { prefix: 'oth_', line: 'other', name: '其他' },
  { prefix: 'ntr_', line: 'other', name: '奪' },
  { prefix: 'bq_', line: 'bond', name: '親密' },
  { prefix: 'nb_', line: 'bond', name: '鄰居' },
  { prefix: 'os_', line: 'bond', name: '一夜情' },
  { prefix: 'ex_', line: 'bond', name: '利益交換' },
  { prefix: 'vl_', line: 'bond', name: '反派' },
  { prefix: 'lg_', line: 'legend', name: '傳奇人物的伏筆', flags_only: true },
  { prefix: 'end_', line: 'legend', name: '傳奇與終章' },
]

export const DEFAULT_STORY_RULES: StoryRules = {
  prefixes: DEFAULT_PREFIXES,
  board_text_max: 40,
  retry_hours: 1,
  legend_hint: '這一趟會照你走到哪裡而不同。',
  log_max: 200,
  counter_log_max: 50,
  urgent_days: 3,
  rep_tiers: [...REP_TIER_MIN],
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isPosInt = (v: unknown): v is number => isSafeInt(v) && v >= 1

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.prefixes !== undefined) {
    if (!Array.isArray(e.prefixes)) p.push('prefixes 要是 [{ prefix, line, name }]')
    else {
      const seen = new Set<string>()
      e.prefixes.forEach((x, i) => {
        if (!isRecord(x)) return void p.push(`prefixes[${i}]：要是 { prefix, line, name }`)
        if (!(isText(x.prefix) && /^[a-z0-9]+_$/.test(x.prefix))) p.push(`prefixes[${i}].prefix 要是小寫英文加底線結尾（例：org_）`)
        else if (seen.has(x.prefix)) p.push(`prefixes[${i}].prefix：${x.prefix} 重複`)
        else seen.add(x.prefix)
        if (!(LINES as readonly unknown[]).includes(x.line)) p.push(`prefixes[${i}].line 只能是 ${LINES.join('、')}`)
        if (!isText(x.name)) p.push(`prefixes[${i}].name 要是名字`)
        if (x.flags_only !== undefined && typeof x.flags_only !== 'boolean') p.push(`prefixes[${i}].flags_only 要是 true 或 false`)
      })
    }
  }
  if (e.board_text_max !== undefined && !isPosInt(e.board_text_max)) p.push('board_text_max 要是 1 以上的整數')
  if (e.retry_hours !== undefined && !(typeof e.retry_hours === 'number' && Number.isFinite(e.retry_hours) && e.retry_hours > 0)) p.push('retry_hours 要是大於 0 的數字')
  if (e.legend_hint !== undefined && !isText(e.legend_hint)) p.push('legend_hint 要是一句話')
  if (e.log_max !== undefined && !isPosInt(e.log_max)) p.push('log_max 要是 1 以上的整數')
  if (e.counter_log_max !== undefined && !isPosInt(e.counter_log_max)) p.push('counter_log_max 要是 1 以上的整數')
  if (e.urgent_days !== undefined && !isPosInt(e.urgent_days)) p.push('urgent_days 要是 1 以上的整數')
  if (e.rep_tiers !== undefined) {
    const t = e.rep_tiers
    if (!(Array.isArray(t) && t.length === REP_TIER_MIN.length && t.every((n) => isSafeInt(n)) && t[0] === 0 && t.every((n, i) => i === 0 || n > (t[i - 1] as number)))) {
      p.push(`rep_tiers 要是 ${REP_TIER_MIN.length} 個由小到大的整數、第一個是 0（到每一階要的信譽值）`)
    }
  }
  return p
}

/** 現在生效的規則：資料 story_rule/default 蓋掉內建的預設；前綴是內建的加上資料裡的（同一個前綴取資料的）。 */
export function questRules(k: Pick<Kernel, 'content'>): StoryRules {
  const e = k.content.hasKind(RULE_KIND) ? k.content.get<ContentEntry & Partial<StoryRules>>(RULE_KIND, 'default') : undefined
  const d = DEFAULT_STORY_RULES
  const extra = Array.isArray(e?.prefixes) ? e.prefixes : []
  const own = new Set(extra.map((x) => x.prefix))
  return {
    prefixes: [...d.prefixes.filter((x) => !own.has(x.prefix)).map((x) => ({ ...x })), ...extra.map((x) => ({ ...x }))],
    board_text_max: e?.board_text_max ?? d.board_text_max,
    retry_hours: e?.retry_hours ?? d.retry_hours,
    legend_hint: e?.legend_hint ?? d.legend_hint,
    log_max: e?.log_max ?? d.log_max,
    counter_log_max: e?.counter_log_max ?? d.counter_log_max,
    urgent_days: e?.urgent_days ?? d.urgent_days,
    rep_tiers: e?.rep_tiers ? [...e.rep_tiers] : [...d.rep_tiers],
  }
}

/** 一個 id 的前綴（登記的前綴裡最長、而且是 id 開頭的那一個）；沒有登記是 undefined。 */
export function prefixOf(rules: Pick<StoryRules, 'prefixes'>, id: string): StoryPrefix | undefined {
  let best: StoryPrefix | undefined
  for (const x of rules.prefixes) if (id.startsWith(x.prefix) && (!best || x.prefix.length > best.prefix.length)) best = x
  return best
}

// ---- 劇情計數器（DATA 14.8） ----

export interface CounterDef {
  id: string
  name: string
  desc: string
  min: number
  max: number
  start: number
}

/** 內建的四個（STORY_QUESTS 1.2 節）；起始都是 0（使用者 2026-12-03）。內容種類 counter 同 id 的蓋掉它，沒有的是世界包新加的。 */
export const DEFAULT_COUNTERS: CounterDef[] = [
  { id: 'wall', name: '牆', desc: '牆：封死（−）到打開（＋）。傳奇終幕以 5 為界。', min: -6, max: 12, start: 0 },
  { id: 'hizakura', name: '緋櫻', desc: '緋櫻對這座城的掌握：鬆動（−）到鞏固（＋）。', min: -3, max: 3, start: 0 },
  { id: 'contract', name: '契約', desc: '契約制度：瓦解（−）到鞏固（＋）。', min: -3, max: 3, start: 0 },
  { id: 'truth', name: '真相', desc: '被公開的真相有幾件。', min: 0, max: 6, start: 0 },
]

export function counterProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.name !== undefined && !isText(e.name)) p.push('name 要是名字')
  if (e.desc !== undefined && typeof e.desc !== 'string') p.push('desc 要是一段說明')
  if (!isSafeInt(e.min)) p.push('min 要是整數')
  if (!isSafeInt(e.max)) p.push('max 要是整數')
  if (isSafeInt(e.min) && isSafeInt(e.max) && e.min >= e.max) p.push('min 要小於 max')
  if (e.start !== undefined) {
    if (!isSafeInt(e.start)) p.push('start 要是整數')
    else if (isSafeInt(e.min) && isSafeInt(e.max) && (e.start < e.min || e.start > e.max)) p.push(`start 要在範圍 ${e.min}～${e.max} 內`)
  }
  return p
}

const normalCounter = (e: ContentEntry & Partial<CounterDef>): CounterDef => {
  const min = e.min as number, max = e.max as number
  return { id: e.id, name: e.name ?? e.id, desc: e.desc ?? '', min, max, start: e.start ?? Math.min(max, Math.max(min, 0)) }
}

/** 每個計數器的定義：內建的四個，內容種類 counter 同 id 的蓋掉、沒有的加上。 */
export function counterDefs(k: Pick<Kernel, 'content'>): CounterDef[] {
  const data = k.content.hasKind(COUNTER_KIND) ? k.content.list<ContentEntry & Partial<CounterDef>>(COUNTER_KIND).map(normalCounter) : []
  const own = new Set(data.map((c) => c.id))
  return [...DEFAULT_COUNTERS.filter((c) => !own.has(c.id)).map((c) => ({ ...c })), ...data]
}

export function counterDef(k: Pick<Kernel, 'content'>, id: string): CounterDef | undefined {
  return counterDefs(k).find((c) => c.id === id)
}

// ---- 內容：任務線 ----

export interface QuestEntry extends ContentEntry {
  title?: string
  summary?: string
  line?: LineId
  tags?: string[]
  start?: Record<string, unknown>
  nodes?: Array<Record<string, unknown>>
  endings?: Array<Record<string, unknown>>
  exclusive?: string[][]
  missable?: Array<Record<string, unknown>>
  repeatable?: boolean
}

/** 結局的陣列；沒寫視為 [{ id: 'done' }]（DATA 14.2）。 */
export function endingsOf(e: QuestEntry): Array<{ id: string; title?: string; summary?: string; reward?: unknown; failed?: boolean }> {
  const list = Array.isArray(e.endings) ? e.endings.filter(isRecord) : []
  return (list.length > 0 ? list : [{ id: 'done' }]) as Array<{ id: string; title?: string; summary?: string; reward?: unknown; failed?: boolean }>
}

export const questEntries = (k: Pick<Kernel, 'content'>): QuestEntry[] => (k.content.hasKind(QUEST_KIND) ? k.content.list<QuestEntry>(QUEST_KIND) : [])
export const questEntry = (k: Pick<Kernel, 'content'>, id: string): QuestEntry | undefined => (k.content.hasKind(QUEST_KIND) ? k.content.get<QuestEntry>(QUEST_KIND, id) : undefined)

// ---- 狀態：state.ext.quest（DATA 14.10） ----

export interface ActiveQuest {
  /** 開始的總分鐘 */
  since: number
  /** 從哪種開頭開的 */
  via: string
  /** 只記有狀態的任務點（沒記＝還沒開著） */
  nodes: Record<string, 'open' | 'done' | 'closed'>
  /** 任務點 id → 選了的選項 label */
  picks: Record<string, string>
  /** 期限用的旗標 → 立起時的總分鐘 */
  clocks: Record<string, number>
  /** 傳奇的版本（M6-legend）：任務點 id → 版本 id */
  picked: Record<string, string>
  /** 期限已經處理過的任務點 id → 處理時的總分鐘（M6-quest-run；沒有就省略這個欄位） */
  expired?: Record<string, number>
  /** 進到這一點時已經套過 dress 的任務點 id（M6-quest-run；沒有就省略這個欄位） */
  dressed?: string[]
  /**
   * 走到成人場景前按了「先不做」的任務點（v0.1.7，Q6）：任務點 id → 那一次選的選項（沒選項是 null）與要照哪一支結算。
   * 再做同一個就照它走，不重擲、不重打（沒有就省略這個欄位；做完就拿掉）
   */
  held?: Record<string, HeldStep>
}
export interface HeldStep { option: string | null; branch: 'success' | 'fail' | 'alt' }
/** 開著的任務點視窗（M6-quest-run）：一個任務點一個視窗；wait 是已經開了戰鬥、輿論戰或委託、等它交回結果。 */
export interface QuestWindow {
  quest: string
  node: string
  step: 'open' | 'wait'
  /** choice 選了的選項 label（wait 時才有） */
  option?: string
  /** wait 時開出去的活動種類 */
  launched?: string
  /** launched 是 scene（成人場景）時：場景結束後這一點照哪一支結算（0ki；結果與結局獎勵等場景結束才給） */
  branch?: 'success' | 'fail' | 'alt'
}
/** 街區開頭的開頭那一幕（M6-quest-start）：等玩家回答「接下來」或「現在不管」；at 是走進來那一刻的總分鐘，queue 是同一次走進來還要問的其他線。 */
export interface QuestIntro { quest: string; at: number; queue: string[] }
export interface DoneQuest { ending: string; day: number; picks: Record<string, string> }
export type ClosedWhy = 'missed' | 'expired' | 'failed'
export interface ClosedQuest { why: ClosedWhy; day: number }
export type LogKind = 'start' | 'node' | 'ending' | 'closed' | 'deadline'
export interface LogEntry { seq: number; day: number; quest: string; node: string | null; kind: LogKind; branch: string | null; seen: boolean }
export interface CounterLogEntry { id: string; applied: number; source: string | null; day: number }
export interface Orphan { from: 'active' | 'done' | 'closed'; quest: string; node?: string; data: unknown }

export interface QuestStore {
  active: Record<string, ActiveQuest>
  done: Record<string, DoneQuest>
  closed: Record<string, ClosedQuest>
  log: LogEntry[]
  counter_log: CounterLogEntry[]
  orphans: Orphan[]
  /** 街區開頭按了「現在不管」的那一次進來的時間（M6-quest-start） */
  skipped: Record<string, number>
  /** 牆報貼文第一次成立的總分鐘（每天 08:00 更新） */
  posted: Record<string, number>
  /** 出身的中間人在動態上提過的路數線：線的 id → 那時的總分鐘（tips.ts；v0.1.6 決定⑨）；一條都沒提過就沒有這個欄位 */
  told?: Record<string, number>
  /** 日誌的流水號 */
  seq: number
  /** 開著的任務點視窗；沒有視窗就沒有這個欄位 */
  'window'?: QuestWindow
  /** 街區開頭那一幕還等著回答的；沒有就沒有這個欄位（M6-quest-start） */
  intro?: QuestIntro
}

export const emptyStore = (): QuestStore => ({ active: {}, done: {}, closed: {}, log: [], counter_log: [], orphans: [], skipped: {}, posted: {}, seq: 0 })

const own = (o: object, key: string): boolean => Object.prototype.hasOwnProperty.call(o, key)
const recordOf = (v: unknown): Record<string, unknown> => (isRecord(v) ? v : {})
const textMap = (v: unknown): Record<string, string> => Object.fromEntries(Object.entries(recordOf(v)).filter(([, x]) => typeof x === 'string')) as Record<string, string>
const numMap = (v: unknown): Record<string, number> => Object.fromEntries(Object.entries(recordOf(v)).filter(([, x]) => isSafeInt(x))) as Record<string, number>
const NODE_STATES = ['open', 'done', 'closed']
const CLOSED_WHY: readonly string[] = ['missed', 'expired', 'failed']
const LOG_KINDS: readonly string[] = ['start', 'node', 'ending', 'closed', 'deadline']

const isBranch = (v: unknown): v is HeldStep['branch'] => v === 'success' || v === 'fail' || v === 'alt'

function readActive(v: unknown): ActiveQuest | null {
  if (!isRecord(v) || !isSafeInt(v.since)) return null
  const expired = numMap(v.expired)
  const dressed = Array.isArray(v.dressed) ? v.dressed.filter((x): x is string => typeof x === 'string') : []
  const held: Record<string, HeldStep> = {}
  for (const [id, h] of Object.entries(recordOf(v.held))) if (isRecord(h) && isBranch(h.branch)) held[id] = { option: typeof h.option === 'string' ? h.option : null, branch: h.branch }
  return {
    since: v.since, via: typeof v.via === 'string' ? v.via : 'auto',
    nodes: Object.fromEntries(Object.entries(recordOf(v.nodes)).filter(([, x]) => NODE_STATES.includes(x as string))) as ActiveQuest['nodes'],
    picks: textMap(v.picks), clocks: numMap(v.clocks), picked: textMap(v.picked),
    ...(Object.keys(expired).length > 0 ? { expired } : {}), ...(dressed.length > 0 ? { dressed } : {}),
    ...(Object.keys(held).length > 0 ? { held } : {}),
  }
}

function readDone(v: unknown): DoneQuest | null {
  return isRecord(v) && typeof v.ending === 'string' && isSafeInt(v.day) ? { ending: v.ending, day: v.day, picks: textMap(v.picks) } : null
}

function readClosed(v: unknown): ClosedQuest | null {
  return isRecord(v) && CLOSED_WHY.includes(v.why as string) && isSafeInt(v.day) ? { why: v.why as ClosedWhy, day: v.day } : null
}

function readWindow(v: unknown): QuestWindow | null {
  if (!isRecord(v) || typeof v.quest !== 'string' || typeof v.node !== 'string' || (v.step !== 'open' && v.step !== 'wait')) return null
  return { quest: v.quest, node: v.node, step: v.step, ...(typeof v.option === 'string' ? { option: v.option } : {}), ...(typeof v.launched === 'string' ? { launched: v.launched } : {}), ...(isBranch(v.branch) ? { branch: v.branch } : {}) }
}

function readIntro(v: unknown): QuestIntro | null {
  if (!isRecord(v) || typeof v.quest !== 'string' || !isSafeInt(v.at)) return null
  return { quest: v.quest, at: v.at, queue: Array.isArray(v.queue) ? v.queue.filter((x): x is string => typeof x === 'string') : [] }
}

/** 存檔裡的任務線進度（乾淨的新物件，可以改了拿去寫；壞掉的單筆略過、不丟錯；沒有 ext.quest 是空的）。 */
export function readStore(state: Pick<GameState, 'ext'>): QuestStore {
  const raw = state.ext[EXT]
  if (!isRecord(raw)) return emptyStore()
  const s = emptyStore()
  for (const [id, v] of Object.entries(recordOf(raw.active))) {
    const a = readActive(v)
    if (a) s.active[id] = a
  }
  for (const [id, v] of Object.entries(recordOf(raw.done))) {
    const d = readDone(v)
    if (d) s.done[id] = d
  }
  for (const [id, v] of Object.entries(recordOf(raw.closed))) {
    const c = readClosed(v)
    if (c) s.closed[id] = c
  }
  if (Array.isArray(raw.log)) {
    for (const x of raw.log) {
      if (isRecord(x) && isSafeInt(x.seq) && isSafeInt(x.day) && typeof x.quest === 'string' && LOG_KINDS.includes(x.kind as string)) {
        s.log.push({ seq: x.seq, day: x.day, quest: x.quest, node: typeof x.node === 'string' ? x.node : null, kind: x.kind as LogKind, branch: typeof x.branch === 'string' ? x.branch : null, seen: x.seen === true })
      }
    }
  }
  if (Array.isArray(raw.counter_log)) {
    for (const x of raw.counter_log) {
      if (isRecord(x) && typeof x.id === 'string' && isSafeInt(x.applied) && isSafeInt(x.day)) s.counter_log.push({ id: x.id, applied: x.applied, source: typeof x.source === 'string' ? x.source : null, day: x.day })
    }
  }
  if (Array.isArray(raw.orphans)) {
    for (const x of raw.orphans) {
      if (isRecord(x) && ['active', 'done', 'closed'].includes(x.from as string) && typeof x.quest === 'string') s.orphans.push(clone({ from: x.from as Orphan['from'], quest: x.quest, ...(typeof x.node === 'string' ? { node: x.node } : {}), data: x.data ?? null }))
    }
  }
  s.skipped = numMap(raw.skipped)
  s.posted = numMap(raw.posted)
  const told = numMap(raw.told)
  if (Object.keys(told).length > 0) s.told = told
  s.seq = isSafeInt(raw.seq) ? raw.seq : s.log.reduce((m, x) => Math.max(m, x.seq), 0)
  const w = readWindow(raw['window'])
  if (w) s.window = w
  const i = readIntro(raw.intro)
  if (i) s.intro = i
  return s
}

/** 一個還沒有任何進度的存檔讀出來的空進度：唯讀共用，不可以改。 */
const EMPTY: QuestStore = Object.freeze(emptyStore()) as QuestStore

const peekRead = peekSealed(EXT, readStore)

/** 唯讀的讀法（視圖用）：沒有 ext.quest 就回共用的空進度；有的話照 readStore 清過，同一份進度只清一次（ext.quest 是凍結共用的；dev/adr/0146）。不可以改。 */
export const peekStore = (state: Pick<GameState, 'ext'>): QuestStore => (state.ext[EXT] === undefined ? EMPTY : peekRead(state))

/** 把進度寫回的變更（核心的 ext 變更整份換掉）。 */
export const storeChange = (store: QuestStore): { op: 'ext'; key: string; value: QuestStore } => ({ op: 'ext', key: EXT, value: store })

export type QuestRecord =
  | ({ status: 'active' } & ActiveQuest)
  | ({ status: 'done' } & DoneQuest)
  | ({ status: 'closed' } & ClosedQuest)

/** 一條線進行中的進度（和 readStore(state).active[id] 一樣）；不在進行中是 null。只讀這一條，不清整份進度。 */
export function activeOf(state: Pick<GameState, 'ext'>, id: string): ActiveQuest | null {
  const active = recordOf(recordOf(state.ext[EXT]).active)
  return own(active, id) ? readActive(active[id]) : null
}

/**
 * 一條線在存檔裡的進度；還沒開頭是 null。只讀這一條（結果和從 readStore 整份讀出來再找一樣）：
 * 畫面每走一步對每一條線各問一次，每次都清整份進度的話，線開得越多越慢（v0.1.7 越玩越慢）。
 */
export function questOf(state: Pick<GameState, 'ext'>, id: string): QuestRecord | null {
  const a = activeOf(state, id)
  if (a) return { status: 'active', ...a }
  const raw = recordOf(state.ext[EXT])
  const done = recordOf(raw.done), closed = recordOf(raw.closed)
  const d = own(done, id) ? readDone(done[id]) : null
  if (d) return { status: 'done', ...d }
  const c = own(closed, id) ? readClosed(closed[id]) : null
  return c ? { status: 'closed', ...c } : null
}

/**
 * 現在等著回答的開頭那一幕（M6-quest-start）：那條線還在、還沒開頭過（進行中、完成、錯過都算開過）才算；否則當作沒有。
 * 活動 quest 的 active 讀它。開頭的條件不在這裡查（走進來那一刻查過了，答「接下來」時再查一次）。
 */
export function introOf(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'ext'>): QuestIntro | null {
  const i = peekStore(state).intro
  if (!i || !questEntry(k, i.quest) || questOf(state, i.quest) !== null) return null
  return i
}

/** 日誌加一筆（只增不改；留最近 log_max 筆）。 */
export function pushLog(store: QuestStore, rules: Pick<StoryRules, 'log_max'>, entry: Omit<LogEntry, 'seq' | 'seen'> & { seen?: boolean }): void {
  store.seq += 1
  store.log.push({ ...entry, seq: store.seq, seen: entry.seen ?? false })
  if (store.log.length > rules.log_max) store.log.splice(0, store.log.length - rules.log_max)
}

export const nowMinutes = (state: Pick<GameState, 'time'>): number => toMinutes(state.time)
