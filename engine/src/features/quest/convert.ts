// L6 功能 quest：條件與效果的寫法轉換（W20；DATA 14.5、14.6；EVENTS 2.2、2.4）。
//
// 任務線的資料寫法和引擎原生的不同：條件是鍵值物件（`{ flags: [...], counters: {...}, rep: {...} }`）、效果是陣列（`["cash", 72]`）；
// 引擎的條件是 `{ kind, ... }`、效果也是 `{ kind, ... }`。轉換集中在這裡，載入時查一次（questProblems），執行時用同一份（執行器、視圖）。世界編輯器匯出的資料也走這個轉換。
//
// 每個函式都是純函式：不改傳進來的資料。回傳 { …, problems }：problems 空的才算轉得過；訊息開頭是 path（欄位位置，例 nodes[1].requires.counters.wall），載入時由呼叫的人加上「quest/<id>：」。
// opts.refs（預設 true）：要不要查「要看別的內容」的東西（計數器有沒有宣告、npc 與勢力查不查得到、效果的種類有沒有人註冊與它自己的參數檢查）。
// 內容先載入、功能後註冊的順序下，載入那一步（validate）傳 refs: false 只查寫法，內容都進來之後（ready）再傳 true 全查。

import type { Condition, Effect, GameState, Kernel } from '../../core'
import { blankState, effectCtx, isRecord, isSafeInt, joinSentences } from '../../core'
import type { QuestEntry } from './model'
import { counterDef, isFlagName, questEntries, questRules, storyFlag } from './model'
import { usesPcToken } from './roles'
import { deckNeed } from './sources'

export interface ConvertOpts {
  /** 要不要查看別的內容的項目（預設 true） */
  refs?: boolean
  /** 這份結果屬於哪個任務點：結果裡的 dress 效果沒寫 until 就預設到這個任務點結束，並帶上 quest、node（DATA 14.4；M6 收尾丙 9） */
  at?: { quest: string; node: string }
}

export interface ConvertedRequires { conditions: Condition[]; problems: string[] }

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

/** 條件的組合：全部成立才算；沒有條件是 undefined（永遠成立）。 */
export function allOf(conds: readonly Condition[]): Condition | undefined {
  return conds.length === 0 ? undefined : { kind: 'all', of: [...conds] }
}

/** 一串轉好的條件現在成不成立（呼叫的人給狀態；沒有條件算成立）。 */
export function requiresHold(k: Kernel, state: GameState, conds: readonly Condition[]): boolean {
  const c = allOf(conds)
  return c === undefined || k.conditions.test(c, { state, stats: k.stats, timeRules: k.timeRules })
}

/** 現在擋住的原因（一句完整的話）；成立回傳 null；條件沒有說明句時退回 fallback。 */
export function requiresWhy(k: Kernel, state: GameState, conds: readonly Condition[], fallback = '條件還沒有成立。'): string | null {
  const c = allOf(conds)
  if (c === undefined) return null
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  if (k.conditions.test(c, ctx)) return null
  return explainOnce(k, c, ctx) ?? fallback
}

/**
 * 條件的說明句，「，或」接起來的幾段相同的只留一段（0ki）：any 的每一條都沒寫 text 時，說明句是核心的通用句（例：兩個旗標都是「還沒有發生過需要的那件事」），
 * 接起來變成「還沒有發生過需要的那件事，或還沒有發生過需要的那件事」。核心的 explain 不動（L4）；任務這邊讀說明句的地方都走這裡。
 * 登記的人沒寫說明句的三種（ownText；v0.1.7 C8d、C2b）與 has_deck（deckNeed：連哪裡買得到；v0.1.8 G4）在這裡補，備忘錄的「還缺」才不會整段跳過。
 */
export function explainOnce(k: Kernel, cond: Condition, ctx: Parameters<Kernel['conditions']['explain']>[1]): string | null {
  if (cond.kind === 'all' && Array.isArray(cond.of)) {
    const c = (cond.of as Condition[]).find((x) => !k.conditions.test(x, ctx))
    return c ? explainOnce(k, c, ctx) : null
  }
  const own = cityComing(k, cond, ctx) ?? (cond.kind === 'has_deck' && cond.weapon !== true ? deckNeed(k, ctx.state) : ownText(k, cond))
  if (own !== undefined) return k.conditions.test(cond, ctx) ? null : own
  const why = k.conditions.explain(cond, ctx)
  if (why === null) return null
  const parts = why.split('，或')
  return parts.length < 2 ? why : [...new Set(parts)].join('，或')
}

/** 要等的大事（旗標 city_event:<id>）已經在預告：借條件 city_event 的說明句寫還有幾天（v0.1.7 重驗）；沒在預告是 undefined。 */
function cityComing(k: Kernel, c: Condition, ctx: Parameters<Kernel['conditions']['explain']>[1]): string | undefined {
  if (c.kind !== 'flag' || !isText(c.key) || c.text !== undefined || !c.key.startsWith('city_event:') || !k.conditions.kinds().includes('city_event')) return undefined
  const event = c.key.slice('city_event:'.length)
  return k.conditions.test({ kind: 'city_event', event, phase: 'soon' } as Condition, ctx) ? k.conditions.explain({ kind: 'city_event', event } as Condition, ctx) ?? undefined : undefined
}

/** 說明句：軌道（沉溺……）的上下限、要先認識某人、等城市的大事開始；別的條件是 undefined。 */
function ownText(k: Kernel, c: Condition): string | undefined {
  const nameIn = (kind: string, id: unknown): string | undefined => {
    const name = isText(id) && k.content.hasKind(kind) ? k.content.get<{ id: string; name?: unknown }>(kind, id)?.name : undefined
    return isText(name) ? name : undefined
  }
  if (c.kind === 'track' && typeof c.track === 'string' && c.track in TRACK_LABEL) {
    const parts = [...(isNum(c.min) ? [`${c.min} 以上`] : []), ...(isNum(c.max) ? [`${c.max} 以下`] : [])]
    return parts.length > 0 ? `${TRACK_LABEL[c.track]}要在 ${parts.join('、')}` : undefined
  }
  if (c.kind === 'knows') {
    const name = nameIn('npc', c.npc)
    return name !== undefined ? `要先認識${name}` : undefined
  }
  if (c.kind === 'flag' && isText(c.key) && c.text === undefined && (c.eq === undefined || c.eq === true) && c.key.startsWith('city_event:')) {
    const name = nameIn('city_event', c.key.slice('city_event:'.length))
    return name !== undefined ? `要等「${name}」開始` : undefined
  }
  return undefined
}

// ---- 條件 ----

/**
 * 條件說明句補名字（ADR 0022 F10）：讀任務點旗標的 flag 條件補「要先完成『<任務點標題>』」。
 * 從任務線的原始資料裡找「結果的 set_flags 寫了這個旗標」的第一個任務點；找不到（旗標是事件、世界包寫的）不補，核心的通用句不露鍵名。
 */
function flagText(k: Kernel, name: string): string | undefined {
  // 七個出身的開場線都立 org_done：不指定是哪一個任務點（以前寫第一條線的，櫻町出身讀到「要先完成『回到四號塔』」；0ll-B）
  if (name in SHARED_FLAG_TEXT) return SHARED_FLAG_TEXT[name]
  const title = allWriters(k).get(name)
  if (title !== undefined) return `要先完成『${title}』`
  // 0ip-B：旗標是事件發的委託做完時才立的（start_commission 的 on_done 寫 flag story:<名字>）：寫「做完『<事件名>』的委託」；不是任務點、也不是委託，才用核心的通用句
  const ev = commissionWriters(k).get(name)
  if (ev !== undefined) return `要先做完『${ev.title}』的委託${commissionSource(k, ev.event)}`
  return WORLD_FLAG_TEXT[name]
}

/** 世界旗標（不是任務點、也不是委託寫的：引擎立的）的說明句；旗標名不含 story: 前綴。 */
const WORLD_FLAG_TEXT: Record<string, string> = { wall_crossed: '要先越過牆' }
/** 好幾條線都會立的旗標：說明句固定，不找「第一個寫的任務點」。 */
const SHARED_FLAG_TEXT: Record<string, string> = { org_done: '要先走完你出身的開場任務' }

const TRACK_LABEL: Record<string, string> = { hp: '生命', load: '感載', sink: '沉溺', afterglow: '餘韻' }

/**
 * 這件委託從哪裡接（0ir：夜后的門只寫「要先做完『牆薄一點』的委託」，玩家不知道去哪接）：事件的條件與觸發寫成一句話，
 * 例「（沉溺到 100 以上，夜后每天早上有機會用耳語通知把它送來）」。事件的資料沒給可以寫的條件就不寫（回空字串）。
 */
function commissionSource(k: Kernel, ev: Record<string, unknown>): string {
  const reqs = (Array.isArray(ev.requires) ? ev.requires : ev.requires ? [ev.requires] : []).filter(isRecord)
  const tracks = reqs.filter((r) => r.kind === 'track' && isNum(r.min) && typeof r.track === 'string').map((r) => `${TRACK_LABEL[r.track as string] ?? String(r.track)}到 ${r.min} 以上`)
  const lure = reqs.find((r) => r.kind === 'lure_open' && isText(r.ai))
  const who = lure ? (k.content.get<{ id: string; name?: unknown }>('rogue_ai', lure.ai as string)?.name) : undefined
  const trig = Array.isArray(ev.triggers) ? ev.triggers : []
  if (!isText(who) && tracks.length === 0) return ''
  const when = trig.includes('daily') ? '每天早上有機會' : '有機會'
  return `（${tracks.length ? `${tracks.join('、')}，` : ''}${isText(who) ? who : '對方'}${when}用耳語通知把它送來，收到後打開看就接得到）`
}

/** 事件裡 start_commission 的 on_done 立的旗標 → 事件的名字；照事件那一串內容的身分快取。 */
const COMMISSION_FLAGS = new WeakMap<Kernel, { events: readonly unknown[]; map: Map<string, { title: string; event: Record<string, unknown> }> }>()
function commissionWriters(k: Kernel): Map<string, { title: string; event: Record<string, unknown> }> {
  if (!k.content.hasKind('event')) return new Map()
  const list = k.content.list<{ id: string; name?: unknown }>('event')
  const hit = COMMISSION_FLAGS.get(k)
  if (hit && hit.events.length === list.length && hit.events.every((e, i) => e === list[i])) return hit.map
  const map = new Map<string, { title: string; event: Record<string, unknown> }>()
  const prefix = storyFlag('')
  let current: Record<string, unknown> = {}
  const walk = (v: unknown, title: string, inDone: boolean): void => {
    if (Array.isArray(v)) { for (const x of v) walk(x, title, inDone); return }
    if (!isRecord(v)) return
    if (inDone && v.kind === 'flag' && typeof v.key === 'string' && v.key.startsWith(prefix) && v.value !== false) {
      const name = v.key.slice(prefix.length)
      if (!map.has(name)) map.set(name, { title, event: current })
    }
    for (const [key, x] of Object.entries(v)) walk(x, title, inDone || (key === 'on_done' && v.kind === 'start_commission'))
  }
  for (const e of list) if (isText(e.name)) { current = e as Record<string, unknown>; walk(e, e.name, false) }
  COMMISSION_FLAGS.set(k, { events: [...list], map })
  return map
}

/**
 * 全部任務線合起來的「旗標 → 第一個寫它的任務點標題」（先任務線的順序、再任務點的順序）：照任務線那一串內容的身分快取（0bh；0ba 只快取了每一條線的，
 * 每問一個旗標還是要把任務線的清單複製、逐條查一遍）。任務線的清單換了（增、刪、取代）就重算。
 */
const MERGED = new WeakMap<Kernel, { entries: QuestEntry[]; map: Map<string, string> }>()
function allWriters(k: Kernel): Map<string, string> {
  const list = questEntries(k)
  const hit = MERGED.get(k)
  if (hit && hit.entries.length === list.length && hit.entries.every((e, i) => e === list[i])) return hit.map
  const map = new Map<string, string>()
  for (const e of list) for (const [f, title] of flagWriters(e)) if (!map.has(f)) map.set(f, title)
  MERGED.set(k, { entries: list, map })
  return map
}

/** 內容那一筆（唯讀的資料）→ 旗標 → 第一個寫它的任務點標題。內容換了就是另一個物件，舊的由 WeakMap 自己放掉。 */
const WRITERS = new WeakMap<object, Map<string, string>>()
function flagWriters(e: QuestEntry): Map<string, string> {
  let m = WRITERS.get(e)
  if (m) return m
  m = new Map()
  const out = m
  const collect = (v: unknown, title: string): void => {
    if (Array.isArray(v)) { for (const x of v) collect(x, title); return }
    if (!isRecord(v)) return
    if (Array.isArray(v.set_flags)) for (const f of v.set_flags) if (typeof f === 'string' && !out.has(f)) out.set(f, title)
    for (const x of Object.values(v)) collect(x, title)
  }
  for (const n of Array.isArray(e.nodes) ? e.nodes : []) if (isRecord(n) && isText(n.title)) collect(n, n.title)
  WRITERS.set(e, m)
  return m
}

const flagCondOf = (k: Kernel, name: string): Condition => {
  const text = flagText(k, name)
  return { kind: 'flag', key: storyFlag(name), ...(text !== undefined ? { text } : {}) }
}
const flagCond = (name: string): Condition => ({ kind: 'flag', key: storyFlag(name) })
const notCond = (of: Condition): Condition => ({ kind: 'not', of })

/** { min?, max?, eq? } 的檢查：回傳 { min, max }（eq 轉成 min＝max）；有任何一處不合格回傳 null（訊息已寫進 problems）。 */
function rangeOf(raw: unknown, path: string, problems: string[]): { min?: number; max?: number } | null {
  const mine: string[] = []
  if (!isRecord(raw)) { problems.push(`${path}：要是 { min?, max?, eq? }`); return null }
  const bad = Object.keys(raw).filter((x) => x !== 'min' && x !== 'max' && x !== 'eq')
  if (bad.length > 0) mine.push(`${path}：不收 ${bad.join('、')}（只有 min、max、eq）`)
  for (const key of ['min', 'max', 'eq'] as const) if (raw[key] !== undefined && !isNum(raw[key])) mine.push(`${path}.${key}：要是數字`)
  if (raw.eq !== undefined && (raw.min !== undefined || raw.max !== undefined)) mine.push(`${path}：eq 不能和 min、max 一起寫`)
  if (raw.min === undefined && raw.max === undefined && raw.eq === undefined) mine.push(`${path}：要寫 min、max 或 eq`)
  if (isNum(raw.min) && isNum(raw.max) && raw.min > raw.max) mine.push(`${path}：min 比 max 大，不可能成立`)
  problems.push(...mine)
  if (mine.length > 0) return null
  if (isNum(raw.eq)) return { min: raw.eq, max: raw.eq }
  return { ...(isNum(raw.min) ? { min: raw.min } : {}), ...(isNum(raw.max) ? { max: raw.max } : {}) }
}

/** 信譽的階（0～5）換成信譽值：min 是到那一階要的值；max 是下一階的前一點（最高階沒有上限）。 */
function repRange(raw: unknown, tiers: readonly number[], path: string, problems: string[]): { min?: number; max?: number } | null {
  if (!isRecord(raw)) { problems.push(`${path}：要是 { min?, max? }（信譽的階 0～5）`); return null }
  const bad = Object.keys(raw).filter((x) => x !== 'min' && x !== 'max')
  if (bad.length > 0) problems.push(`${path}：不收 ${bad.join('、')}（只有 min、max）`)
  const out: { min?: number; max?: number } = {}
  const top = tiers.length - 1
  for (const key of ['min', 'max'] as const) {
    const v = raw[key]
    if (v === undefined) continue
    if (!(isSafeInt(v) && v >= 0 && v <= top)) { problems.push(`${path}.${key}：要是信譽的階 0～${top}（0 無名、1 熟面孔、2 有號、3 搶手、4 頂尖、5 傳說）`); continue }
    if (key === 'min') out.min = tiers[v]!
    else if (v < top) out.max = tiers[v + 1]! - 1
  }
  if (raw.min === undefined && raw.max === undefined) problems.push(`${path}：要寫 min 或 max`)
  if (isSafeInt(raw.min) && isSafeInt(raw.max) && raw.min > raw.max) problems.push(`${path}：min 比 max 大，不可能成立`)
  return out
}

/** 「要在 N 以上」「要在 N 以下」「要在 a 到 b 之間」（counter 條件的 text；eq 轉成 min＝max 之後是「要剛好是 N」）。 */
function rangeWords(r: { min?: number; max?: number }): string {
  if (r.min !== undefined && r.max !== undefined) return r.min === r.max ? `要剛好是 ${r.min}` : `要在 ${r.min} 到 ${r.max} 之間`
  return r.min !== undefined ? `要在 ${r.min} 以上` : r.max !== undefined ? `要在 ${r.max} 以下` : '要符合條件'
}

/** 每一組 { 計數器: { min, max, eq } } 轉成核心 counter 條件（鍵 story:<id>）；範圍和宣告的範圍對不上（不可能成立）是錯誤。 */
function counterConds(k: Kernel, raw: unknown, path: string, problems: string[], refs: boolean): Condition[] {
  if (!isRecord(raw) || Object.keys(raw).length === 0) { problems.push(`${path}：要是 { 計數器: { min?, max?, eq? } }`); return [] }
  const out: Condition[] = []
  for (const [id, v] of Object.entries(raw)) {
    const r = rangeOf(v, `${path}.${id}`, problems)
    if (!isFlagName(id)) problems.push(`${path}.${id}：計數器的 id 要是小寫英文、數字、底線`)
    if (refs && isFlagName(id)) {
      const def = counterDef(k, id)
      if (!def) problems.push(`${path}.${id}：沒有宣告這個計數器（內建的有 wall、hizakura、contract、truth；其餘要有內容種類 counter 的一筆）`)
      else if (r && ((r.min !== undefined && r.min > def.max) || (r.max !== undefined && r.max < def.min))) problems.push(`${path}.${id}：不可能成立（${def.id} 的範圍是 ${def.min}～${def.max}）`)
    }
    if (r) {
      const def = isFlagName(id) ? counterDef(k, id) : undefined
      out.push({ kind: 'counter', key: `story:${id}`, ...r, ...(def ? { text: `${def.name}${rangeWords(r)}` } : {}) })
    }
  }
  return out
}

function nameList(raw: unknown, path: string, problems: string[], what = '旗標'): string[] {
  if (!Array.isArray(raw) || raw.length === 0) { problems.push(`${path}：要是${what}名的陣列（至少一個）`); return [] }
  const out: string[] = []
  raw.forEach((n, i) => {
    if (typeof n === 'string' && n.startsWith('story:')) problems.push(`${path}[${i}]：不寫 story:（引擎加），拿到 ${n}`)
    else if (!isFlagName(n)) problems.push(`${path}[${i}]：${what}名要是小寫英文、數字、底線（拿到 ${JSON.stringify(n)}）`)
    else out.push(n)
  })
  return out
}

/** 傾向的等級：「無」是沒有也沒有深（潛在的也算沒有）、「有」是有或深、「深」是深。 */
const TENDENCY: Record<string, (tag: string) => Condition> = {
  無: (tag) => notCond({ kind: 'tendency_tag', tag }),
  有: (tag) => ({ kind: 'tendency_tag', tag }),
  深: (tag) => ({ kind: 'tendency_tag', tag, state: 'deep' }),
}

/** 鐘點的範圍 [from, to)：from 大於 to 是跨午夜，拆成 any 兩段。 */
function hourConds(raw: unknown, path: string, problems: string[]): Condition[] {
  if (!(Array.isArray(raw) && raw.length === 2 && isSafeInt(raw[0]) && isSafeInt(raw[1]) && raw[0] >= 0 && raw[0] <= 23 && raw[1] >= 0 && raw[1] <= 24)) {
    problems.push(`${path}：要是 [起, 迄] 兩個鐘點（起 0～23、迄 0～24；[20, 2] 是跨午夜）`)
    return []
  }
  const [from, to] = raw as [number, number]
  if (from === to) { problems.push(`${path}：起和迄一樣（[${from}, ${to}]），分不出是整天還是沒有；整天不用寫 hours`); return [] }
  if (from < to) return [{ kind: 'hour_range', from, to }]
  return [{ kind: 'any', of: [{ kind: 'hour_range', from, to: 24 }, { kind: 'hour_range', from: 0, to }] }]
}

const MESSAGE_KEYS = new Set(['flags', 'flags_none', 'flags_any', 'counters', 'counters_any', 'rep', 'immersion', 'affinity', 'favor', 'hostility', 'tendency', 'weekday', 'hours', 'allies', 'roster', 'city_event', 'city_event_none', 'all'])

/** 量表條件（affinity、favor、hostility）：{ "<id>": { min?, max? } } 每個鍵一條 `{ kind, key, min, max }`。 */
function meterConds(k: Kernel, kind: string, raw: unknown, path: string, problems: string[], refs: boolean): Condition[] {
  if (!k.conditions.kinds().includes(kind)) { problems.push(`${path}：條件 ${kind} 還沒有人註冊（對應的功能沒裝）`); return [] }
  if (!isRecord(raw) || Object.keys(raw).length === 0) { problems.push(`${path}：要是 { "<id>": { min?, max? } }`); return [] }
  const out: Condition[] = []
  const contentKind = kind === 'affinity' ? 'npc' : 'faction'
  for (const [id, v] of Object.entries(raw)) {
    const r = rangeOf(v, `${path}.${id}`, problems)
    if (refs && k.content.hasKind(contentKind) && !k.content.has(contentKind, id)) problems.push(`${path}.${id}：查不到${contentKind === 'npc' ? '人' : '勢力'} ${id}`)
    if (r) out.push({ kind, key: id, ...r })
  }
  return out
}

/**
 * 任務線的 `requires`（DATA 14.5 的鍵值物件）→ 核心條件的陣列（全部成立才算）。W20 的對照：
 * flags／flags_none／flags_any → flag（鍵加 story:）的各一條／各自的 not／一個 any；counters → counter（鍵 story:<id>，eq 轉 min＝max）；counters_any → 每一組一個 all，再包一個 any；
 * rep（階換成信譽值）→ rep；immersion → track { track: 'sink' }；affinity、favor、hostility → 同名的量表條件（每個鍵一條）；tendency → tendency_tag（無＝not、有、深＝state deep）；
 * weekday → time { weekday }；hours → hour_range（跨午夜拆成 any）；allies → 每人一個 in_party；roster → in_roster（false 用 not）；city_event／city_event_none → 有人註冊 city_event 才轉；
 * { all: [核心條件] } 原樣收；其餘的鍵當成條件種類：值是物件展開成 { kind: 鍵, ...值 }、true 是 { kind: 鍵 }、false 是它的 not；條件種類查不到是錯誤。
 */
export function convertRequires(k: Kernel, raw: unknown, opts: ConvertOpts & { path?: string } = {}): ConvertedRequires {
  const path = opts.path ?? 'requires'
  const refs = opts.refs !== false
  const problems: string[] = []
  const out: Condition[] = []
  if (raw === undefined) return { conditions: out, problems }
  if (!isRecord(raw)) return { conditions: out, problems: [`${path}：要是鍵值物件（flags、counters、rep……）`] }
  const kinds = new Set(k.conditions.kinds())
  for (const [key, v] of Object.entries(raw)) {
    const at = `${path}.${key}`
    switch (key) {
      case 'flags': out.push(...nameList(v, at, problems).map((n) => flagCondOf(k, n))); break
      case 'flags_none': out.push(...nameList(v, at, problems).map((n) => notCond(flagCond(n)))); break
      case 'flags_any': {
        const names = nameList(v, at, problems)
        if (names.length > 0) out.push({ kind: 'any', of: names.map((n) => flagCondOf(k, n)) })
        break
      }
      case 'counters': out.push(...counterConds(k, v, at, problems, refs)); break
      case 'counters_any': {
        if (!Array.isArray(v) || v.length === 0) { problems.push(`${at}：要是 [{ 計數器: { min?, max?, eq? } }, …]（其中一組成立）`); break }
        const groups = v.map((g, i) => counterConds(k, g, `${at}[${i}]`, problems, refs)).filter((g) => g.length > 0)
        if (groups.length > 0) out.push({ kind: 'any', of: groups.map((g) => (g.length === 1 ? g[0]! : { kind: 'all', of: g })) })
        break
      }
      case 'rep': {
        if (!kinds.has('rep')) { problems.push(`${at}：條件 rep 還沒有人註冊（街頭信譽的功能沒裝）`); break }
        const r = repRange(v, questRules(k).rep_tiers, at, problems)
        if (r) out.push({ kind: 'rep', ...r })
        break
      }
      case 'immersion': {
        const r = rangeOf(v, at, problems)
        if (r) out.push({ kind: 'track', track: 'sink', ...r })
        break
      }
      case 'affinity': case 'favor': case 'hostility': out.push(...meterConds(k, key, v, at, problems, refs)); break
      case 'tendency': {
        if (!kinds.has('tendency_tag')) { problems.push(`${at}：條件 tendency_tag 還沒有人註冊（傾向的功能沒裝）`); break }
        if (!isRecord(v) || Object.keys(v).length === 0) { problems.push(`${at}：要是 { "<標籤>": "無" | "有" | "深" }`); break }
        for (const [tag, level] of Object.entries(v)) {
          const make = typeof level === 'string' ? TENDENCY[level] : undefined
          if (!make) problems.push(`${at}.${tag}：要是 無、有、深（拿到 ${JSON.stringify(level)}）`)
          else out.push(make(tag))
          if (refs && k.content.hasKind('tendency_tag') && !k.content.has('tendency_tag', tag)) problems.push(`${at}.${tag}：查不到傾向標籤 ${tag}`)
        }
        break
      }
      case 'weekday': {
        const days = Array.isArray(v) ? v : [v]
        if (!(days.length > 0 && days.every((d) => isSafeInt(d) && d >= 0 && d <= 6))) problems.push(`${at}：要是 0～6（0 週一、6 週日）或它的陣列`)
        else out.push({ kind: 'time', weekday: days })
        break
      }
      case 'hours': out.push(...hourConds(v, at, problems)); break
      case 'allies': {
        const names = nameList(v, at, problems, '隊友的 id')
        for (const [i, who] of names.entries()) {
          out.push({ kind: 'in_party', who })
          if (refs && k.content.hasKind('npc') && !k.content.has('npc', who)) problems.push(`${at}[${i}]：查不到人 ${who}`)
        }
        break
      }
      case 'roster': {
        if (!isRecord(v) || Object.keys(v).length === 0) { problems.push(`${at}：要是 { "<npc id>": true | false }`); break }
        for (const [who, on] of Object.entries(v)) {
          if (typeof on !== 'boolean') { problems.push(`${at}.${who}：要是 true 或 false`); continue }
          out.push(on ? { kind: 'in_roster', who } : notCond({ kind: 'in_roster', who }))
          if (refs && k.content.hasKind('npc') && !k.content.has('npc', who)) problems.push(`${at}.${who}：查不到人 ${who}`)
        }
        break
      }
      case 'city_event': case 'city_event_none': {
        if (!kinds.has('city_event')) { problems.push(`${at}：條件 city_event 還沒有人註冊（城市大事的功能沒裝）`); break }
        const ids = Array.isArray(v) ? v : [v]
        if (!(ids.length > 0 && ids.every(isText))) { problems.push(`${at}：要是大事的 id 或它的陣列`); break }
        const any: Condition = ids.length === 1 ? { kind: 'city_event', event: ids[0] } : { kind: 'any', of: ids.map((id) => ({ kind: 'city_event', event: id })) }
        out.push(key === 'city_event' ? any : notCond(any))
        break
      }
      case 'all': {
        if (!Array.isArray(v)) { problems.push(`${at}：要是核心條件（{ kind, ... }）的陣列`); break }
        v.forEach((c, i) => { if (isRecord(c)) out.push(c as Condition); else problems.push(`${at}[${i}]：要是 { kind, ... }`) })
        break
      }
      default: {
        if (MESSAGE_KEYS.has(key)) break
        if (!kinds.has(key)) { problems.push(`${at}：不認得這個條件（鍵不是 14.5 節的那幾個，也不是已註冊的條件種類）`); break }
        if (v === true) out.push({ kind: key })
        else if (v === false) out.push(notCond({ kind: key }))
        else if (isRecord(v)) {
          if (v.kind !== undefined) problems.push(`${at}：值裡不用寫 kind（鍵就是條件種類）`)
          else out.push({ kind: key, ...v })
        } else problems.push(`${at}：要是物件（{ kind: ${key}, ...值 }）、true 或 false`)
      }
    }
  }
  // 轉出來的每一條都要符合那個條件種類自己的格式
  out.forEach((c, i) => {
    for (const m of k.conditions.validate(c, `${path}[${i}]`)) problems.push(m)
  })
  return { conditions: out, problems }
}

// ---- 效果 ----

/**
 * 效果的陣列寫法 → 位置參數的名字（EVENTS 2.4 的每一種；暫定，總指揮同步進 DATA 14.6）。
 * `["cash", 72]` → { kind: 'cash', amount: 72 }；`["affinity", "npc_lian", 5]` → { kind: 'affinity', key: 'npc_lian', amount: 5 }。
 * 'object'：第二個元素是物件，整個展開（`["relation_tag", { npc, tag }]`）。表上沒有的種類只能寫物件 `{ kind, ... }`。
 * 少寫的參數由欄位的預設補（EFFECT_DEFAULTS）；多寫的是錯誤。
 */
export const EFFECT_ARGS: Readonly<Record<string, readonly string[] | 'object'>> = {
  // 數字
  cred: ['amount'], cash: ['amount'], hp: ['amount'], load: ['amount'], sink: ['amount'], afterglow: ['amount'], xp: ['amount'],
  time: ['hours'],
  // 量表（key 是人、勢力、區的 id；不分對象的量表沒有 key）
  affinity: ['key', 'amount'], loyalty: ['key', 'amount'], favor: ['key', 'amount'], hostility: ['key', 'amount'], standing: ['key', 'amount'], popularity: ['key', 'amount'], fame: ['key', 'amount'],
  hostility_floor: ['key', 'amount', 'days'],
  rep: ['amount'], insight: ['amount'], neighborhood: ['amount'], credibility: ['amount'], satisfaction: ['amount'], heat: ['amount'], highlight: ['amount'],
  // 東西與旗標（零件、構裝、SKIN、快駭也寫 item：背包種類都收；M7-engine-D，沒有 part 這個效果）
  item: ['id', 'qty'], flag: ['key', 'value'],
  // 角色與關係
  bridge: ['param', 'amount'], tendency: ['tag', 'to'], perk: ['id', 'remove'],
  meet: ['npc'], npc_known: ['npc', 'fact'], gate_clear: ['npc'], roster_add: ['who', 'source'],
  owed: ['who', 'size'], owed_to_pc: ['who', 'size'], record_leak: ['faction'],
  // 任務與大事
  start_quest: ['quest'], city_event: ['event'], counters: ['values', 'source'],
  // 結構複雜的：物件寫法
  relation_tag: 'object', npc_desc: 'object', dress: 'object', undress: 'object', start_commission: 'object', move: 'object', fight: 'object', start: 'object', memory: 'object',
  feed: 'object', later: 'object', district_state: 'object', condition: 'object', order: 'object', commission_link: 'object',
}

/** 少寫的位置參數的預設。 */
export const EFFECT_DEFAULTS: Readonly<Record<string, Record<string, unknown>>> = {
  item: { qty: 1 }, flag: { value: true },
}

/** 載入時不問效果自己的 validate 的種類：它的檢查要看狀態（有沒有這個特質），用空白的狀態跑會誤報。 */
const STATE_DEPENDENT = new Set(['perk'])

export interface ConvertedEffect { effect: Effect | null; problems: string[] }

/** 一筆效果：物件寫法原樣收（要有 kind）、陣列寫法照 EFFECT_ARGS 轉。 */
export function convertEffect(raw: unknown, path = 'effects[0]'): ConvertedEffect {
  if (isRecord(raw)) return isText(raw.kind) ? { effect: { ...raw } as Effect, problems: [] } : { effect: null, problems: [`${path}.kind：要是效果的種類`] }
  if (!Array.isArray(raw)) return { effect: null, problems: [`${path}：要是 ["種類", 參數…] 或 { kind, … }`] }
  const kind = raw[0]
  if (!isText(kind)) return { effect: null, problems: [`${path}[0]：要是效果的種類`] }
  const spec = EFFECT_ARGS[kind]
  if (spec === undefined) return { effect: null, problems: [`${path}：${kind} 沒有位置參數的寫法，請寫成 { kind: "${kind}", … }`] }
  if (spec === 'object') {
    if (raw.length === 2 && isRecord(raw[1]) && raw[1].kind === undefined) return { effect: { kind, ...raw[1] }, problems: [] }
    return { effect: null, problems: [`${path}：${kind} 要寫成 ["${kind}", { … }]（第二個是物件）`] }
  }
  const args = raw.slice(1)
  if (args.length > spec.length) return { effect: null, problems: [`${path}：${kind} 最多 ${spec.length} 個參數（${spec.join('、')}），拿到 ${args.length} 個`] }
  const effect: Effect = { kind, ...(EFFECT_DEFAULTS[kind] ?? {}) }
  args.forEach((v, i) => { effect[spec[i]!] = v })
  return { effect, problems: [] }
}

/** 效果自己的格式檢查用的情境（空白的狀態；有的 validate 會讀狀態，丟錯的略過）。 */
function validateEffects(k: Kernel, effects: Effect[], path: string, at?: { quest: string; node: string }): string[] {
  const out: string[] = []
  let ctx
  try { ctx = effectCtx(k, blankState(0), { source: 'builtin' }) } catch { return out }
  effects.forEach((e, i) => {
    // item 的格式（id 查得到、數量、風格）和狀態無關，載入時照它自己的檢查查（DATA 14.12：效果都在清單內、參數合法）；背包夠不夠才看狀態，用 formatOnly 略過。
    // 設計圖的 id 已經在 convertEffects 換成 gear_give；還留在 item 的是換不了的（拿走成品），執行時整步會被擋下，所以這裡就報
    if (e.kind === 'item' && typeof e.id === 'string') {
      if (e.id.startsWith('$')) return
      if (!k.content.bagEntry(e.id)) {
        out.push(`${path}[${i}]：${at ? `任務線 ${at.quest} 的任務點「${at.node}」` : '這一筆結果'}給的物品 ${e.id} 查不到（背包放得下的種類裡沒有這個 id；組好的武器、義體、防具用 gear_give 給）`)
        return
      }
      out.push(...k.effects.validate([e], { ...ctx!, formatOnly: true }, `${path}[${i}]`))
      return
    }
    if (STATE_DEPENDENT.has(e.kind)) return
    // 含 $pc.corp 等主角代號的效果要等結算時換成 id 才驗得完整（事件同樣；種類有沒有人註冊在 convertEffects 查）
    if (usesPcToken(e)) return
    try { out.push(...k.effects.validate([e], ctx, `${path}[${i}]`)) } catch { /* 要看狀態的檢查在空白狀態上做不了：略過 */ }
  })
  return out
}

export interface ConvertedEffects { effects: Effect[]; problems: string[] }

/** 效果的陣列（任務點結果的 effects、結局的 reward.effects、on_expire）：每一筆轉好；refs 時查種類有沒有人註冊與它自己的參數。 */
/** 任務點結果裡的 dress：沒寫 until 就是「這個任務點結束」，自動帶 quest、node（寫了的不動）。 */
export function dressAt(e: Effect, at: { quest: string; node: string }): Effect {
  if (e.kind !== 'dress') return e
  return { ...e, ...(e.until === undefined ? { until: 'node' } : {}), ...(e.quest === undefined ? { quest: at.quest } : {}), ...(e.node === undefined ? { node: at.node } : {}) }
}

/**
 * item 寫了設計圖的 id：換成 gear_give（給一件組好的成品；fix-long T1）。核心的 item 只收背包種類，照原樣送出去整步都會被擋；
 * 以前載入檢查放行這個寫法，已經做好的世界包與匯出的任務可能就是這樣寫的。拿走（qty 是負的）與背包種類裡有同一個 id 的不換。
 */
function productGift(k: Kernel, e: Effect): Effect {
  if (e.kind !== 'item' || typeof e.id !== 'string' || (typeof e.qty === 'number' && e.qty < 0)) return e
  if (k.content.bagEntry(e.id) || !k.content.hasKind('blueprint') || !k.content.has('blueprint', e.id) || !k.effects.has('gear_give')) return e
  return { ...e, kind: 'gear_give' }
}

export function convertEffects(k: Kernel, raw: unknown, opts: ConvertOpts & { path?: string } = {}): ConvertedEffects {
  const path = opts.path ?? 'effects'
  if (raw === undefined) return { effects: [], problems: [] }
  if (!Array.isArray(raw)) return { effects: [], problems: [`${path}：要是效果的陣列`] }
  const problems: string[] = []
  const effects: Effect[] = []
  raw.forEach((r, i) => {
    const c = convertEffect(r, `${path}[${i}]`)
    problems.push(...c.problems)
    if (c.effect) effects.push(productGift(k, opts.at ? dressAt(c.effect, opts.at) : c.effect))
  })
  if (opts.refs !== false) {
    effects.forEach((e, i) => { if (!k.effects.has(e.kind)) problems.push(`${path}[${i}].kind：效果 ${e.kind} 還沒有人註冊（對應的功能沒裝，或打錯了）`) })
    problems.push(...validateEffects(k, effects.filter((e) => k.effects.has(e.kind)), path, opts.at))
  }
  return { effects, problems }
}

// ---- 結果 ----

/** 一份結果（success、fail、alt、extra、結局的 reward、期限的 on_expire）轉成執行器吃的樣子（M6-quest-run 只吃這一份）。 */
export interface Outcome {
  /** 旗標名（不含 story:） */
  flags: string[]
  /** 計數器 id → ±n */
  counters: Record<string, number>
  /** 轉好的效果（{ kind, … }） */
  effects: Effect[]
  /** 歷練點（0 是沒有） */
  xp: number
  feed: Array<Record<string, unknown>>
  later: Array<Record<string, unknown>>
  /** 走完整條線：true 或結局 id；沒有是 null */
  complete: string | true | null
  /** 期限 on_expire 用：結算它並關掉這一點 */
  close: boolean
  /** 一句話（給畫面與寫正文用，選填） */
  text?: string
  /** 條件成立才接在 text 後面的段落（0by；DATA 14.6 的 `text_if`） */
  text_if?: TextIf[]
  /** 只有 fail 能寫（check.ts 擋）：照付代價，任務點不算做完，之後可以再做（DATA 14.6） */
  retry?: boolean
}

/** 條件分支的敘事（0by）：`{ requires, text }`，requires 成立時接在 `text` 後面；寫法同 `check.dc_if`（條件用任務線的條件語言，14.5）。 */
export interface TextIf { requires: Condition[]; text: string }

export interface ConvertedTextIf { items: TextIf[]; problems: string[] }

/** `text_if` 的寫法：`[{ requires, text }]`；每一項都要寫 requires（沒有條件的字直接寫在 text）與一句話 text。 */
export function convertTextIf(k: Kernel, raw: unknown, opts: ConvertOpts & { path?: string } = {}): ConvertedTextIf {
  const path = opts.path ?? 'text_if'
  if (raw === undefined) return { items: [], problems: [] }
  if (!Array.isArray(raw)) return { items: [], problems: [`${path}：要是 [{ requires, text }]`] }
  const items: TextIf[] = []
  const problems: string[] = []
  raw.forEach((x, i) => {
    const at = `${path}[${i}]`
    if (!isRecord(x)) return void problems.push(`${at}：要是 { requires, text }`)
    for (const key of Object.keys(x)) if (key !== 'requires' && key !== 'text') problems.push(`${at}.${key}：不認得（text_if 的每一項只有 requires、text）`)
    if (x.requires === undefined) problems.push(`${at}.requires：要寫條件（沒有條件的字直接寫在 text）`)
    const r = convertRequires(k, x.requires, { ...opts, path: `${at}.requires` })
    problems.push(...r.problems)
    if (!isText(x.text)) return void problems.push(`${at}.text：要是一句話`)
    items.push({ requires: r.conditions, text: x.text })
  })
  return { items, problems }
}

/**
 * 玩家讀到的文字（0by）：`base`（text）之後，接上 requires 現在成立的 `text_if` 段落（照寫的順序）。
 * 一段都不成立時就是 base 原樣（不加標點）；有接上時句子之間補句號。base 與段落都沒有是 undefined。
 */
export function textWith(k: Kernel, state: GameState, base: string | undefined, textIf: readonly TextIf[] | undefined): string | undefined {
  const hit = (textIf ?? []).filter((t) => requiresHold(k, state, t.requires)).map((t) => t.text)
  if (hit.length === 0) return base
  return joinSentences([...(base !== undefined ? [base] : []), ...hit])
}

export const emptyOutcome = (): Outcome => ({ flags: [], counters: {}, effects: [], xp: 0, feed: [], later: [], complete: null, close: false })

export interface ConvertedOutcome { outcome: Outcome; problems: string[] }

const OUTCOME_KEYS = ['set_flags', 'counters', 'effects', 'xp', 'feed', 'later', 'complete', 'text', 'text_if', 'retry']

/** feed、later 的寫法：一筆物件或物件的陣列；有人註冊同名效果時問它的格式（refs）。 */
export function convertFeed(k: Kernel, kind: 'feed' | 'later', raw: unknown, opts: ConvertOpts & { path?: string } = {}): { items: Array<Record<string, unknown>>; problems: string[] } {
  const path = opts.path ?? kind
  if (raw === undefined) return { items: [], problems: [] }
  const list = Array.isArray(raw) ? raw : [raw]
  const problems: string[] = []
  const items: Array<Record<string, unknown>> = []
  list.forEach((x, i) => {
    const at = Array.isArray(raw) ? `${path}[${i}]` : path
    if (!isRecord(x)) return void problems.push(`${at}：要是物件`)
    items.push({ ...x })
  })
  if (opts.refs !== false && k.effects.has(kind)) problems.push(...validateEffects(k, items.map((x) => ({ kind, ...x })), path))
  return { items, problems }
}

/**
 * 一份結果：set_flags（旗標名的陣列）、counters（{ id: ±整數 }）、effects、xp、feed、later、complete（true 或結局 id）、text、retry（只有 fail 讀，check.ts 擋）。
 * expire 為 true 時另收 close（期限的 on_expire）。不收別的鍵。delta 的上限（|delta| ≤ 2）是任務線載入檢查的事（check.ts），不在這裡。
 */
export function convertOutcome(k: Kernel, raw: unknown, opts: ConvertOpts & { path?: string; expire?: boolean } = {}): ConvertedOutcome {
  const path = opts.path ?? 'outcome'
  const out = emptyOutcome()
  const problems: string[] = []
  if (raw === undefined) return { outcome: out, problems }
  if (!isRecord(raw)) return { outcome: out, problems: [`${path}：要是 { set_flags?, counters?, effects?, xp?, feed?, later?, complete? }`] }
  const allowed = opts.expire ? [...OUTCOME_KEYS, 'close'] : OUTCOME_KEYS
  for (const key of Object.keys(raw)) if (!allowed.includes(key)) problems.push(`${path}.${key}：不認得（結果只有 ${allowed.join('、')}）`)
  if (raw.set_flags !== undefined) out.flags = nameList(raw.set_flags, `${path}.set_flags`, problems)
  if (raw.counters !== undefined) {
    if (!isRecord(raw.counters) || Object.keys(raw.counters).length === 0) problems.push(`${path}.counters：要是 { "<計數器>": ±整數 }`)
    else {
      for (const [id, d] of Object.entries(raw.counters)) {
        if (!isFlagName(id)) problems.push(`${path}.counters.${id}：計數器的 id 要是小寫英文、數字、底線`)
        else if (!(isSafeInt(d) && d !== 0)) problems.push(`${path}.counters.${id}：要是非 0 的整數（拿到 ${JSON.stringify(d)}）`)
        else {
          out.counters[id] = d
          if (opts.refs !== false && !counterDef(k, id)) problems.push(`${path}.counters.${id}：沒有宣告這個計數器`)
        }
      }
    }
  }
  const fx = convertEffects(k, raw.effects, { ...opts, path: `${path}.effects` })
  out.effects = fx.effects
  problems.push(...fx.problems)
  if (raw.xp !== undefined) {
    if (isSafeInt(raw.xp) && raw.xp >= 0) out.xp = raw.xp
    else problems.push(`${path}.xp：要是 0 以上的整數`)
  }
  for (const kind of ['feed', 'later'] as const) {
    const f = convertFeed(k, kind, raw[kind], { ...opts, path: `${path}.${kind}` })
    out[kind] = f.items
    problems.push(...f.problems)
  }
  if (raw.complete !== undefined) {
    if (raw.complete === true || isText(raw.complete)) out.complete = raw.complete
    else problems.push(`${path}.complete：要是 true 或結局的 id`)
  }
  if (raw.close !== undefined) {
    if (typeof raw.close === 'boolean') out.close = raw.close
    else problems.push(`${path}.close：要是 true 或 false`)
  }
  if (raw.text !== undefined) {
    if (isText(raw.text)) out.text = raw.text
    else problems.push(`${path}.text：要是一句話`)
  }
  if (raw.text_if !== undefined) {
    const t = convertTextIf(k, raw.text_if, { ...opts, path: `${path}.text_if` })
    out.text_if = t.items
    problems.push(...t.problems)
  }
  if (raw.retry !== undefined) {
    if (typeof raw.retry !== 'boolean') problems.push(`${path}.retry：要是 true 或 false`)
    else if (raw.retry) out.retry = true
  }
  return { outcome: out, problems }
}

/** extra 的一筆：`{ requires, …結果的欄位 }`（隊友的反應；結算完之後 requires 成立的每一筆再套一次）。 */
export interface ExtraOutcome { requires: Condition[]; outcome: Outcome }

export function convertExtra(k: Kernel, raw: unknown, opts: ConvertOpts & { path?: string } = {}): { extra: ExtraOutcome; problems: string[] } {
  const path = opts.path ?? 'extra[0]'
  const empty = { requires: [], outcome: emptyOutcome() }
  if (!isRecord(raw)) return { extra: empty, problems: [`${path}：要是 { requires, …結果的欄位 }`] }
  const { requires, tags, ...rest } = raw
  const r = convertRequires(k, requires, { ...opts, path: `${path}.requires` })
  const o = convertOutcome(k, rest, { ...opts, path })
  const tagProblems = tags !== undefined && !(Array.isArray(tags) && tags.every(isText)) ? [`${path}.tags：要是標籤的陣列`] : []
  return { extra: { requires: r.conditions, outcome: o.outcome }, problems: [...r.problems, ...o.problems, ...tagProblems] }
}

/** 一份轉好的結果推了哪些計數器、各多少（結果的 counters 欄位加上效果 counters 的 values；B075：兩種寫法都算）。 */
export function outcomePushes(o: Outcome): Record<string, number> {
  const out: Record<string, number> = { ...o.counters }
  for (const e of o.effects) {
    if (e.kind === 'counters' && isRecord(e.values)) for (const [id, d] of Object.entries(e.values)) if (isSafeInt(d)) out[id] = (out[id] ?? 0) + d
  }
  return out
}

/** 一份轉好的結果裡寫了哪些旗標（set_flags 加上效果 flag 寫的 story: 旗標）。 */
export function outcomeFlags(o: Outcome): string[] {
  const names = [...o.flags]
  for (const e of o.effects) if (e.kind === 'flag' && typeof e.key === 'string' && e.key.startsWith('story:') && e.value !== false && e.value !== null) names.push(e.key.slice('story:'.length))
  return [...new Set(names)]
}

/** 一串轉好的條件裡讀了哪些 story: 旗標與計數器（遞迴進 all、any、not）。 */
export function conditionReads(conds: readonly Condition[]): { flags: string[]; counters: string[] } {
  const flags = new Set<string>(), counters = new Set<string>()
  const walk = (c: unknown): void => {
    if (!isRecord(c)) return
    if (Array.isArray(c.of)) c.of.forEach(walk)
    else if (isRecord(c.of)) walk(c.of)
    if (c.kind === 'flag' && typeof c.key === 'string' && c.key.startsWith('story:')) flags.add(c.key.slice('story:'.length))
    if (c.kind === 'counter' && typeof c.key === 'string' && c.key.startsWith('story:')) counters.add(c.key.slice('story:'.length))
  }
  conds.forEach(walk)
  return { flags: [...flags], counters: [...counters] }
}
