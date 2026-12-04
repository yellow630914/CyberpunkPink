// L7 外殼：匯入的酒館預設在送出時的轉接層（M7-st-chat；PROMPTS 2.6「排法」「對話紀錄的轉接」、2.9；dev/adr/0024 D7 與「實作補記：M7-st-chat」）。
//
// 提示詞組的 imported（第 27 張 M7-st-import 的 StBlock 加 on）開著、至少一條條目、任務是寫正文（narrate、polish）時，組裝（compose.ts）呼叫 composeSt：
//   system   ＝ 開頭那一段連續的 system 條目 → 橋接句 ST_BRIDGE → 本遊戲原本的 system（H5 仍在最後）
//   messages ＝ 前段其餘的條目 → 對話紀錄（最近 ST_HISTORY_FLOORS 份有正文的報告；深度注入插在裡面）→ 這一步的 user → late 的條目 → 本次要求（→ 預填）
// 相鄰同角色的訊息合成一則（compose.ts 的 requestMessages）；第一則是 assistant 時最前面補 ST_FIRST_USER。
// 巨集（stMacros）只算匯入的條目與預填的字，照它們在請求裡的最後順序；變數只活在這一份請求。
// 最高準則（使用者 2026-12-04）：匯入的字照原樣送出，不掃詞、不剔除、不改寫；條目與替換字串都當字面文字，不執行任何東西。
// 外殼不 import studio：StChatBlock 和 studio/st/types.ts 的 StBlock 加 on 同形狀，由 readImported 讀（壞掉的條目丟掉、不丟錯）。

import type { GameState, Report } from '../../core/types'
import type { Kernel } from '../../core/kernel'
import { clone } from '../../core/util/clone'
import type { Rng } from '../../core/util/rng'
import { deriveRng, roll } from '../../core/util/rng'
import { isRecord } from '../../core/util/sanitize'
import type { PromptBlock } from './compose'
import type { Promptset, RegexRule } from './promptset'
import { PROMPT_TEXT_MAX } from './promptset'
import type { TaskParams } from './provider'
import { applyRegex, regexApplies } from './regex'
import { sanitizeTaskParams } from './settings'
import type { TaskPrompt } from './tasks'

/** 前段條目之後接的固定橋接句（PROMPTS 2.6「排法」原文）。 */
export const ST_BRIDGE = '以上是玩家匯入的寫作預設，負責文風、修辭、節奏與篇幅；以下的世界事實、角色、結果與格式以本遊戲為準。'
/** 預填改成指示時那一行的開頭（PROMPTS 2.6「預填」；後面換行接預填的字）。 */
export const ST_PREFILL_LEAD = '請以下面這段開頭寫：'
/** `{{char}}` 在這一次沒有對象時的值（**暫定**；等使用者）。 */
export const ST_CHAR_FALLBACK = '主持人'
/** 合完第一則是 assistant 時，最前面補的那一則 user（**暫定**）。 */
export const ST_FIRST_USER = '（開始）'
/** 對話紀錄取最近幾份有正文的報告（和試跑的 RECENT_FLOORS 一樣；PROMPTS 2.6「取最近幾樓」、2.8）。另外寫一個常數是為了不讓 compose 依賴 promptRuntime。 */
export const ST_HISTORY_FLOORS = 5
/** 匯入區塊最多讀幾條條目（和匯入的上限一樣，PROMPTS 2.6「支援的格式與上限」）。 */
export const ST_ENTRIES_MAX = 1000
/** 行動摘要沒有別的名字時，報告種類的中文名（**暫定**）。 */
export const ST_KIND_NAME: Readonly<Record<string, string>> = {
  gig: '委託', combat: '戰鬥', netrun: '竄網', action: '行動', event: '事件', broadcast: '直播', deal: '交易', social: '社交', downtime: '日常', system: '系統',
}

export type StChatRole = 'system' | 'user' | 'assistant'
export type StChatPlace = 'front' | 'late' | { depth: number }

/** 一條條目（studio/st/types.ts 的 StEntry 同形狀）。 */
export interface StChatEntry {
  id: string
  name: string
  role: StChatRole
  text: string
  on: boolean
  place: StChatPlace
  marker?: string
  group?: { name: string; exclusive: boolean }
}

/** 讀好的匯入區塊。sampling 已經對到 TaskParams（params）。 */
export interface StChatBlock {
  name: string
  on: boolean
  entries: StChatEntry[]
  prefill?: { text: string }
  params?: TaskParams
}

/** 組好的轉接（ComposedPrompt.st）：system 最前面那幾塊、本次要求之前的訊息、預填、取樣。 */
export interface StComposed {
  name: string
  /** system 最前面的塊：st.entry:<id>（開頭那一段 system 條目）與 st.bridge；空的是前段一條都沒送出 */
  system: PromptBlock[]
  /** 本次要求之前的訊息，照順序（還沒合併；role 是送出時的角色）：st.start、st.entry:<id>、st.history:<報告>:user|assistant、st.turn */
  before: PromptBlock[]
  /** 預填（巨集算過、不是空的） */
  prefill?: string
  /** 匯入的取樣（paramsFor 的第三個參數） */
  params?: TaskParams
  /** `{{lastUserMessage}}` 的值（這一步的 user，套過 store 的輸入正則） */
  lastUserMessage: string
}

// ---------------------------------------------------------------------------------------------
// 讀匯入區塊

function readEntry(v: unknown): StChatEntry | undefined {
  if (!isRecord(v) || typeof v.id !== 'string' || v.id === '' || typeof v.text !== 'string' || v.text.length > PROMPT_TEXT_MAX) return undefined
  const role: StChatRole = v.role === 'user' || v.role === 'assistant' ? v.role : 'system'
  const p = v.place
  const place: StChatPlace = p === 'late' ? 'late'
    : isRecord(p) && typeof p.depth === 'number' && Number.isSafeInteger(p.depth) && p.depth >= 0 ? { depth: p.depth } : 'front'
  const e: StChatEntry = { id: v.id, name: typeof v.name === 'string' && v.name ? v.name : v.id, role, text: v.text, on: v.on === true, place }
  if (typeof v.marker === 'string' && v.marker) e.marker = v.marker
  if (isRecord(v.group) && typeof v.group.name === 'string') e.group = { name: v.group.name, exclusive: v.group.exclusive === true }
  return e
}

/** 匯入的取樣（StSampling）對到 TaskParams；範圍外的那一欄不用（sanitizeTaskParams）。 */
export function stParams(sampling: unknown): TaskParams | undefined {
  if (!isRecord(sampling)) return undefined
  return sanitizeTaskParams({
    effort: sampling.effort, temperature: sampling.temperature, maxTokens: sampling.max_tokens,
    topP: sampling.top_p, topK: sampling.top_k, frequencyPenalty: sampling.frequency_penalty, presencePenalty: sampling.presence_penalty,
  })
}

/**
 * 讀 Promptset.imported：不是物件、沒有 entries 陣列回 null。條目：id 是不空的字、text 是字（超過 PROMPT_TEXT_MAX 的丟掉）、role 不是 user／assistant 一律 system、
 * on 是 === true、place 是 front、late 或 { depth: 0 以上的整數 }（其他當 front）；最多 ST_ENTRIES_MAX 條。radio 組（group.exclusive）開著不只一條時只留順序最前的。
 */
export function readImported(raw: unknown): StChatBlock | null {
  if (!isRecord(raw) || !Array.isArray(raw.entries)) return null
  const entries: StChatEntry[] = []
  for (const v of raw.entries) {
    if (entries.length >= ST_ENTRIES_MAX) break
    const e = readEntry(v)
    if (e) entries.push(e)
  }
  const radio = new Set<string>()
  for (const e of entries) {
    if (!e.on || !e.group?.exclusive) continue
    if (radio.has(e.group.name)) e.on = false
    else radio.add(e.group.name)
  }
  const pre = isRecord(raw.prefill) && typeof raw.prefill.text === 'string' && raw.prefill.text.length <= PROMPT_TEXT_MAX ? { text: raw.prefill.text } : undefined
  const params = stParams(raw.sampling)
  return { name: typeof raw.name === 'string' ? raw.name : '', on: raw.on === true, entries, ...(pre ? { prefill: pre } : {}), ...(params ? { params } : {}) }
}

/** 這一份提示詞組的匯入在這個任務生效（開著、至少一條條目、寫正文）時回讀好的區塊，否則 null。 */
export function stActive(set: Pick<Promptset, 'imported'> | null | undefined, prose: boolean): StChatBlock | null {
  if (!prose) return null
  const b = readImported(set?.imported)
  return b && b.on && b.entries.length > 0 ? b : null
}

// ---------------------------------------------------------------------------------------------
// 給畫面的開關（第 29 張 M7-ui-st；介面不自己判 radio）

/**
 * 換一條條目的開關，回新的提示詞組（原物件不動）。打開的是 radio 組（group.exclusive）的條目時，同組其他條目關掉；menu 組可以複選。
 * 沒有匯入或沒有這一條時原樣回傳一份複本。
 */
export function setStEntry<T extends { imported?: unknown }>(set: T, id: string, on: boolean): T {
  const out = clone(set)
  const imp = out.imported
  if (!isRecord(imp) || !Array.isArray(imp.entries)) return out
  const list = imp.entries as unknown[]
  const hit = list.find((e): e is Record<string, unknown> => isRecord(e) && e.id === id)
  if (!hit) return out
  hit.on = on
  const g = hit.group
  if (on && isRecord(g) && g.exclusive === true) {
    for (const e of list) {
      if (e !== hit && isRecord(e) && isRecord(e.group) && e.group.exclusive === true && e.group.name === g.name) e.on = false
    }
  }
  return out
}

/** 整份匯入的開關，回新的提示詞組（原物件不動）。沒有匯入時原樣回傳一份複本。 */
export function setStImported<T extends { imported?: unknown }>(set: T, on: boolean): T {
  const out = clone(set)
  if (isRecord(out.imported)) out.imported.on = on
  return out
}

// ---------------------------------------------------------------------------------------------
// 行動摘要與這一步的 user

/** 看起來是 id 的字（小寫英數與 _ . : -）：行動摘要不拿它當名字。 */
const ID_LIKE = /^[a-z0-9_.:-]+$/

/**
 * 行動摘要一行（PROMPTS 2.6「取最近幾樓」：沒有原話時）：`（名字）`。名字依序是行動種類的名字（k.actions）、事件的名字（內容種類 event）、
 * 看起來不是 id 的 action 原字、報告種類的中文名（ST_KIND_NAME）；都沒有是空字串。
 */
export function stActionLine(k: Kernel | undefined, action: unknown, kind: unknown): string {
  const a = typeof action === 'string' ? action.trim() : ''
  let name = ''
  if (a && k) name = k.actions.get(a)?.name ?? ''
  if (!name && a && k) {
    const e = k.content.get('event', a) as { name?: unknown } | undefined
    if (typeof e?.name === 'string') name = e.name
  }
  if (!name && a && !ID_LIKE.test(a)) name = a
  if (!name && typeof kind === 'string') name = ST_KIND_NAME[kind] ?? ''
  return name ? `（${name}）` : ''
}

/** 對話紀錄裡一份報告的 user：玩家的原話（去頭尾空白），沒有就是行動摘要。 */
export function reportUserLine(k: Kernel | undefined, r: Pick<Report, 'input' | 'action' | 'kind'>): string {
  const own = typeof r.input === 'string' ? r.input.trim() : ''
  return own || stActionLine(k, r.action, r.kind)
}

/**
 * 寫正文與潤色的 build 給的 TaskPrompt.chat：user ＝ report.input → direction → 行動摘要（report.action、report.kind）；char ＝ report.target.name。
 * 不是寫正文的格式（沒有 report）時回空的。
 */
export function stChatOf(k: Kernel | undefined, input: { report?: unknown; direction?: unknown }): NonNullable<TaskPrompt['chat']> {
  const r = isRecord(input.report) ? input.report : {}
  const own = typeof r.input === 'string' ? r.input.trim() : ''
  const dir = typeof input.direction === 'string' ? input.direction.trim() : ''
  const user = own || dir || stActionLine(k, r.action, r.kind)
  const t = r.target
  const char = isRecord(t) && typeof t.name === 'string' ? t.name : ''
  return { ...(user ? { user } : {}), ...(char ? { char } : {}) }
}

// ---------------------------------------------------------------------------------------------
// 巨集

/** 巨集算的時候用的值。vars 是這一份請求的變數（setvar／getvar）。 */
export interface StMacroCtx {
  user: string
  char: string
  lastUserMessage: string
  time: string
  date: string
  vars: Map<string, string>
  rng: Rng
}

const TRIM_RE = /(?:\r?\n)*\{\{trim\}\}(?:\r?\n)*/gi
const TOKEN_RE = /\{\{|\}\}/g
const isNum = (s: string): boolean => s.trim() !== '' && Number.isFinite(Number(s))

/** 從 i（指著 `{{`）找到配對的 `}}` 之後的位置；沒有配對回 -1。 */
function closeOf(src: string, i: number): number {
  let depth = 0
  TOKEN_RE.lastIndex = i
  for (let m = TOKEN_RE.exec(src); m; m = TOKEN_RE.exec(src)) {
    depth += m[0] === '{{' ? 1 : -1
    if (depth === 0) return m.index + 2
  }
  return -1
}

/** 兩段：`名::值`（值裡可以再有 ::）。 */
function pair(rest: string): [string, string] | null {
  const at = rest.indexOf('::')
  return at < 0 ? null : [rest.slice(0, at).trim(), rest.slice(at + 2)]
}

/** 一個巨集的值；認不得的回 null（原樣留著）。 */
function macro(body: string, c: StMacroCtx): string | null {
  switch (body.trim().toLowerCase()) {
    case 'user': return c.user
    case 'char': return c.char
    case 'lastusermessage': return c.lastUserMessage
    case 'time': return c.time
    case 'date': return c.date
    case 'newline': return '\n'
    case 'noop': case 'trim': return ''
  }
  const m = /^\s*([a-z]+)(::|:|\s+)([\s\S]*)$/i.exec(body)
  if (!m) return null
  const name = m[1]!.toLowerCase(), sep = m[2]!, rest = m[3]!
  if (name === 'random') {
    const opts = sep === '::' ? rest.split('::') : rest.split(',').map((s) => s.trim())
    return c.rng.pick(opts)
  }
  if (name === 'roll') {
    const arg = rest.trim()
    try {
      return String(roll(c.rng, /^\d+$/.test(arg) ? `1d${arg}` : arg).total)
    } catch {
      return ''
    }
  }
  if (sep !== '::') return null
  switch (name) {
    case 'getvar': return c.vars.get(rest.trim()) ?? ''
    case 'setvar': {
      const p = pair(rest)
      if (!p) return null
      c.vars.set(p[0], p[1])
      return ''
    }
    case 'addvar': {
      const p = pair(rest)
      if (!p) return null
      const cur = c.vars.get(p[0]) ?? ''
      c.vars.set(p[0], isNum(p[1]) && (cur.trim() === '' || isNum(cur)) ? String(Number(cur.trim() === '' ? 0 : cur) + Number(p[1])) : cur + p[1])
      return ''
    }
    case 'incvar': {
      const key = rest.trim()
      const cur = c.vars.get(key) ?? ''
      if (cur.trim() !== '' && !isNum(cur)) return ''
      const n = String(Number(cur.trim() === '' ? 0 : cur) + 1)
      c.vars.set(key, n)
      return n
    }
  }
  return null
}

/**
 * 算一段字裡的酒館巨集（PROMPTS 2.6 對應表「巨集」、2.9）：先拿掉 `{{trim}}` 與它前後的換行；之後由左到右、裡面的先算；
 * `{{// …}}` 是註解（整段拿掉，裡面的不算）；認不得的、`{{` 沒有收尾的原樣留著。名字不分大小寫。結果不再掃一次。
 */
export function stMacros(text: string, c: StMacroCtx): string {
  if (!text.includes('{{')) return text
  const src = text.replace(TRIM_RE, '')
  const stack: string[] = ['']
  let i = 0
  while (i < src.length) {
    TOKEN_RE.lastIndex = i
    const m = TOKEN_RE.exec(src)
    if (!m) break
    stack[stack.length - 1] += src.slice(i, m.index)
    i = m.index + 2
    if (m[0] === '{{') {
      if (src.startsWith('//', i)) {
        const end = closeOf(src, m.index)
        if (end > 0) { i = end; continue }
      }
      stack.push('')
    } else if (stack.length > 1) {
      const body = stack.pop()!
      stack[stack.length - 1] += macro(body, c) ?? `{{${body}}}`
    } else {
      stack[0] += '}}'
    }
  }
  stack[stack.length - 1] += src.slice(i)
  while (stack.length > 1) {
    const b = stack.pop()!
    stack[stack.length - 1] += `{{${b}`
  }
  return stack[0]!
}

// ---------------------------------------------------------------------------------------------
// 對話紀錄與正則

/** 正則的深度條件（minDepth／maxDepth；沒寫是不限）。 */
const inDepth = (r: RegexRule, depth: number): boolean => !(r.minDepth !== undefined && depth < r.minDepth) && !(r.maxDepth !== undefined && depth > r.maxDepth)

/**
 * 對話紀錄的一則照深度套提示詞組的正則（內建的兩條不套；PROMPTS 6.8、2.6 對應表「正則」）：
 * user 套 places 有 input、scope 是 store（不看深度）或 prompt（看深度）的；assistant 套 places 有 output（沒寫也算）、scope 是 prompt 的（看深度）。
 * display 的不套。照正則的順序；替換字串照 applyRegex（JS 的 `$1`；不算巨集）。depth 是 null 時只套 store 的（{{lastUserMessage}}）。
 */
export function stHistoryRegex(text: string, role: 'user' | 'assistant', depth: number | null, rules: readonly RegexRule[], task: string): string {
  let out = text
  for (const r of rules) {
    if (r.builtin) continue
    if (role === 'user') {
      const store = { task, place: 'input' as const, scope: 'store' as const }
      const prompt = { task, place: 'input' as const, scope: 'prompt' as const }
      if (regexApplies(r, store)) out = applyRegex(out, [r], store)
      else if (depth !== null && regexApplies(r, prompt) && inDepth(r, depth)) out = applyRegex(out, [r], prompt)
    } else {
      const prompt = { task, place: 'output' as const, scope: 'prompt' as const }
      if (depth !== null && regexApplies(r, prompt) && inDepth(r, depth)) out = applyRegex(out, [r], prompt)
    }
  }
  return out
}

/** 最近 n 份有正文、沒被收回的報告（舊到新）。 */
function recentProse(state: GameState | undefined, n: number): Report[] {
  const out: Report[] = []
  const list = Array.isArray(state?.reports) ? state!.reports : []
  for (let i = list.length - 1; i >= 0 && out.length < n; i--) {
    const r = list[i]!
    if (r.retracted || typeof r.narration?.text !== 'string' || r.narration.text.trim() === '') continue
    out.push(r)
  }
  return out.reverse()
}

// ---------------------------------------------------------------------------------------------
// 組裝

export interface StComposeIn {
  k?: Kernel
  state?: GameState
  block: StChatBlock
  /** 任務的 id（正則的 tasks 照它比） */
  task: string
  /** 提示詞組裡的鍵（亂數的用途照它） */
  target: string
  chat: TaskPrompt['chat']
  /** 這一份的變數（player、time、date 從這裡拿） */
  vars: Readonly<Record<string, string>>
  regex: readonly RegexRule[]
}

type Msg = PromptBlock & { role: 'user' | 'assistant' }

const msg = (id: string, role: 'user' | 'assistant', text: string, source: PromptBlock['source']): Msg => ({ id, where: 'messages', source, role, text })

/**
 * 組轉接（見檔頭）。巨集的順序：前段條目（照條目的順序；開頭那一段 system 是它的前綴）→ 深度條目（照插的位置，同一個位置照條目的順序）→ late → 預填。
 * 空的（巨集算完只剩空白）、關著的、槽位不送。
 */
export function composeSt(o: StComposeIn): StComposed {
  const { block, task } = o
  const ctx: StMacroCtx = {
    user: o.vars.player ?? '', char: o.chat?.char || ST_CHAR_FALLBACK, time: o.vars.time ?? '', date: o.vars.date ?? '',
    lastUserMessage: stHistoryRegex(o.chat?.user ?? '', 'user', null, o.regex, task), vars: new Map(),
    rng: deriveRng(o.state?.rng ?? { seed: 0, cursor: 0 }, `st_macros/${o.target}`),
  }
  const sendable = (e: StChatEntry): boolean => e.on && !e.marker
  const evalText = (e: StChatEntry): string | null => {
    const t = stMacros(e.text, ctx)
    return t.trim() === '' ? null : t
  }
  const asMsg = (e: StChatEntry, text: string): Msg => msg(`st.entry:${e.id}`, e.role === 'assistant' ? 'assistant' : 'user', text, 'imported')

  // ---- 對話紀錄（只有開著的 chatHistory 槽位才帶）
  let history: Msg[] = []
  if (block.entries.some((e) => e.on && e.marker === 'chatHistory')) {
    const raw: Msg[] = []
    for (const r of recentProse(o.state, ST_HISTORY_FLOORS)) {
      const u = reportUserLine(o.k, r)
      if (u) raw.push(msg(`st.history:${r.id}:user`, 'user', u, 'history'))
      raw.push(msg(`st.history:${r.id}:assistant`, 'assistant', r.narration!.text!, 'history'))
    }
    const turn = o.chat?.user ?? ''
    if (turn.trim() !== '') raw.push(msg('st.turn', 'user', turn, 'history'))
    history = raw.map((m, i) => ({ ...m, text: stHistoryRegex(m.text, m.role, raw.length - 1 - i, o.regex, task) })).filter((m) => m.text.trim() !== '')
  }

  // ---- 前段：開頭那一段 system 進 system，其餘進 messages
  const system: PromptBlock[] = []
  const front: Msg[] = []
  let run = true, anyFront = false
  for (const e of block.entries) {
    if (e.place !== 'front' || !sendable(e)) continue
    const t = evalText(e)
    if (t === null) continue
    anyFront = true
    if (run && e.role === 'system') system.push({ id: `st.entry:${e.id}`, where: 'system', source: 'imported', text: t })
    else {
      run = false
      front.push(asMsg(e, t))
    }
  }
  if (anyFront) system.push({ id: 'st.bridge', where: 'system', source: 'engine', text: ST_BRIDGE })

  // ---- 深度注入：插在對話紀錄從尾端往前數 depth 則的位置（比對話紀錄深的排在最前面）
  const at = (e: StChatEntry): number => Math.max(0, history.length - (e.place as { depth: number }).depth)
  const deep = block.entries.filter((e) => typeof e.place === 'object' && sendable(e))
    .map((e, i) => ({ e, i, pos: at(e) })).sort((a, b) => a.pos - b.pos || a.i - b.i)
  const inserts = new Map<number, Msg[]>()
  for (const { e, pos } of deep) {
    const t = evalText(e)
    if (t === null) continue
    inserts.set(pos, [...(inserts.get(pos) ?? []), asMsg(e, t)])
  }
  const middle: Msg[] = []
  for (let i = 0; i <= history.length; i++) {
    middle.push(...(inserts.get(i) ?? []))
    if (i < history.length) middle.push(history[i]!)
  }

  // ---- late、預填
  const late: Msg[] = []
  for (const e of block.entries) {
    if (e.place !== 'late' || !sendable(e)) continue
    const t = evalText(e)
    if (t !== null) late.push(asMsg(e, t))
  }
  const pre = block.prefill ? stMacros(block.prefill.text, ctx) : ''

  const before: PromptBlock[] = [...front, ...middle, ...late]
  if (before[0]?.role === 'assistant') before.unshift(msg('st.start', 'user', ST_FIRST_USER, 'engine'))
  return {
    name: block.name, system, before, ...(pre.trim() !== '' ? { prefill: pre } : {}), ...(block.params ? { params: { ...block.params } } : {}),
    lastUserMessage: ctx.lastUserMessage,
  }
}
