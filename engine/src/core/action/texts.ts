// L5 行動核心：文字槽的登錄表（dev/adr/0020 第十一節；dev/work/M5-core-ai.md）。
//
// 文字槽：功能在狀態裡放一段程式寫好的字（素材的標題、貼文、彈幕、目標的說法），並宣告「這一槽可以被 AI 重寫」：給 AI 什麼、每一欄最長幾個字、怎麼寫回去。
// 報告上多一個代辦 Report.texts（功能在自己的草稿上寫 { slot, ref }），外殼在那一份提交成功之後背景執行（Game），寫回去用一份 system 的報告（action: text.fill）：
// 不進回退步數、不推進亂數、不帶觸發點、不算一個回合。AI 關著、被拒絕、驗證不過，原本的字留著。
// 文字槽改不了任何數字：apply 只能回 TEXT_CHANGE_OPS 這三種變更，而且外殼套用之前後把狀態裡所有的數字與布林攤平比對（numericDiff），變了整份丟掉。
// input、apply、adult 都是純函式（apply 回傳變更，不直接改狀態）。

import type { Change, GameState, Report } from '../types'
import type { Probe } from '../state/probe'
import { isRecord } from '../util/sanitize'

/**
 * 一欄的長度限制：max 是字數上限（超過算驗證不過，不截斷）；lines 是「幾句」的範圍（寫了，這一欄就是字串陣列，每一句各自不超過 max；彈幕）。
 * 最少可以是 0（[0, n]：這一次可以一句都不寫，交空陣列；M5 收尾修正批）；每一句各自不能是空字串的規則不變。
 */
export interface TextLimit {
  max: number
  lines?: [number, number]
}

/** apply 收到的、AI 交出的字：每一欄一個字串（沒有 lines 的欄）或一串字串（有 lines 的欄）。 */
export type TextOut = Record<string, string | string[]>

export interface TextSlotDef {
  id: string
  /** 誰登記的（功能 id） */
  owner: string
  /** 中文名（AI 工坊一個槽一頁的頁名；PROMPTS 2.3「項目名是功能宣告的名字」）。沒寫照 id 顯示；寫了要是不空的文字 */
  name?: string
  /** 給 AI 的一句說明：這一格是什麼、要寫成什麼樣 */
  describe: string
  /**
   * 每一欄的字數上限（與句數）。一格多欄時各欄各驗，有一欄不過整格不寫回。
   * 可以寫成函式：照狀態與這一格的 ref 算（例：直播的目標句數要剛好等於這一場的目標數；M5 收尾修正批）。函式要是純函式；
   * 丟錯或回壞格式，這一格當「現在寫不了」丟掉（外殼的探針記 text.skip）。用 limitsOf 取出現在的限制。
   */
  limits: Record<string, TextLimit> | ((state: GameState, ref: string) => Record<string, TextLimit>)
  /**
   * 這一格現在要給 AI 的上下文與「可以出現的名字」（稱呼也算）。null：這一格已經不在了，不用寫（背景任務回來時也會再問一次）。
   * 上下文裡玩家自己寫的字（片的標題與簡介、稱呼、化身描述）原樣放進去，不篩選、不改寫。
   */
  input(state: GameState, ref: string): { context: Record<string, unknown>; names: string[] } | null
  /** 這一格要不要走成人路由（沒寫是 false；例：親密類素材的標題、成人直播的彈幕） */
  adult?(state: GameState, ref: string): boolean
  /** 把 AI 交的字寫回去：只能回 TEXT_CHANGE_OPS 裡的變更，而且不能動任何數字 */
  apply(state: GameState, ref: string, out: TextOut): Change[]
  /**
   * 散文槽（dev/adr/0027 第三節；PROMPTS 5.2 節的 event_open、defeat_cliffhanger、pitch……）：寫了，這一格不走通用的 text 任務，
   * 改走寫正文（narrate）的這個模式——用寫正文的規則、文風與成人路由，input 的 context 當成 <report>。limits 只能有一欄 text、不能有 lines
   * （寫正文交的是一段字；外殼把它當 { text } 交給 apply）。開關另外看設定的 narrate（寫正文關著時散文槽也不寫）。
   */
  narrate?: { mode: string }
}

/** 散文槽的模式：小寫英文開頭，小寫英數與底線，2～40 字。new 與 polish 不收（那是任務鏈的）。 */
export const PROSE_MODE_PATTERN = /^[a-z][a-z0-9_]{1,39}$/

/** 文字槽的 apply 可以回傳的變更種類（其他一律整份丟掉）。 */
export const TEXT_CHANGE_OPS: readonly string[] = ['ext', 'actor.ext', 'narration']

/** 寫回去的那一份報告的 action。 */
export const TEXT_FILL_ACTION = 'text.fill'

/** 字數：照字（碼位）算，一個中文字、一個符號都是一個。 */
export const textLength = (s: string): number => Array.from(s).length

export interface TextCheck {
  /** 通過時每一欄的字（去掉頭尾空白）；有問題時是空的物件 */
  out: TextOut
  /** 每一條一句話，引用欄位的名字，重試時原樣帶回給 AI */
  problems: string[]
}

/**
 * 驗 AI 交的字（純函式）。raw 是 { 欄: 字串 | 字串陣列 }：不能有 limits 以外的欄（多的欄位，例如夾帶的數字，整份不收）、每一欄都要有、不能是空的、
 * 長度與句數都在限制內（超過不截斷，算不過）、不含清單以外的具名角色。
 * names 是這一格可以出現的名字；roster 是遊戲裡所有已知的名字：文字裡去掉 names 之後，不能再出現 roster 裡的名字（AI_TASKS 4.5 節）。
 */
export function checkTextOut(limits: Record<string, TextLimit>, raw: unknown, o: { names?: readonly string[]; roster?: readonly string[] } = {}): TextCheck {
  const problems: string[] = []
  if (!isRecord(raw)) return { out: {}, problems: ['(root)：期望一個物件，每一欄一段字'] }
  // 多的欄：只認 limits 自己的鍵（Object.hasOwn；原型上的 constructor、toString、__proto__ 不算它的欄，JSON.parse 產生的自有鍵 __proto__ 也擋）
  for (const key of Object.keys(raw)) if (!Object.hasOwn(limits, key)) problems.push(`${key}：沒有這一欄，只能交文字（可以有的欄：${Object.keys(limits).join('、')}）`)
  const out: TextOut = {}
  for (const [key, lim] of Object.entries(limits)) {
    const v = Object.hasOwn(raw, key) ? raw[key] : undefined
    if (v === undefined) { problems.push(`${key}：少了這一欄`); continue }
    if (lim.lines) {
      const [lo, hi] = lim.lines
      if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) { problems.push(`${key}：期望一個字串陣列（${lo === hi ? lo : `${lo}～${hi}`} 句）`); continue }
      const lines = v.map((x: string) => x.trim())
      if (lines.length < lo || lines.length > hi) problems.push(`${key}：要 ${lo === hi ? lo : `${lo}～${hi}`} 句，拿到 ${lines.length} 句`)
      lines.forEach((x, i) => {
        if (x === '') problems.push(`${key}[${i}]：不能是空的`)
        else if (textLength(x) > lim.max) problems.push(`${key}[${i}]：${textLength(x)} 字，超過 ${lim.max} 字`)
      })
      out[key] = lines
    } else {
      if (typeof v !== 'string') { problems.push(`${key}：期望一個字串`); continue }
      const s = v.trim()
      if (s === '') problems.push(`${key}：不能是空的`)
      else if (textLength(s) > lim.max) problems.push(`${key}：${textLength(s)} 字，超過 ${lim.max} 字`)
      out[key] = s
    }
  }
  // 名字：清單以外的角色出現在文字裡（strangerNames）
  if (o.roster && o.roster.length > 0) {
    for (const [key, v] of Object.entries(out)) {
      const hit = strangerNames((Array.isArray(v) ? v : [v]).join('\n'), o.names ?? [], o.roster)
      if (hit.length) problems.push(`${key}：不能出現清單以外的角色 ${hit.map((n) => `「${n}」`).join('、')}`)
    }
  }
  return problems.length ? { out: {}, problems } : { out, problems }
}

/**
 * 一段字裡出現的「清單以外的角色」（純函式；文字槽與填表共用）：roster 裡、不在 names 裡、至少兩個字的名字，
 * 只有「被某一個可以出現的名字的出現位置完整蓋住」的出現才算沒事
 * （可以出現「安娜貝爾」時，裡面的「安娜」不算；可以出現「安娜」時，「安娜貝爾」「小安娜」整個都不算；B045）。照 roster 的順序回傳，不重複。
 */
export function strangerNames(text: string, names: readonly string[], roster: readonly string[]): string[] {
  const allowed = [...new Set(names)].filter((n) => n)
  const strangers = [...new Set(roster)].filter((n) => n.length >= 2 && !allowed.includes(n))
  if (strangers.length === 0) return []
  const covers = allowed.flatMap((a) => occurrences(text, a).map((at): [number, number] => [at, at + a.length]))
  return strangers.filter((n) => occurrences(text, n).some((at) => !covers.some(([from, to]) => from <= at && at + n.length <= to)))
}

/** name 在 text 裡每一次出現的起點（會重疊的也算：「安安安」裡的「安安」有兩次）。 */
function occurrences(text: string, name: string): number[] {
  const at: number[] = []
  for (let i = text.indexOf(name); i >= 0; i = text.indexOf(name, i + 1)) at.push(i)
  return at
}

/** 一份 limits 的格式問題（每條一句話）：至少一欄；每欄 max 是正整數；lines 是 [最少, 最多]，0 ≤ 最少 ≤ 最多。沒問題是空陣列。 */
export function limitsProblems(limits: unknown): string[] {
  if (!isRecord(limits)) return ['limits 要至少有一欄，寫成 { 欄: { max, lines? } }']
  const entries = Object.entries(limits)
  if (entries.length === 0) return ['limits 要至少有一欄']
  const p: string[] = []
  for (const [key, l] of entries) {
    if (!isRecord(l) || !Number.isInteger(l.max) || (l.max as number) < 1) { p.push(`${key} 的 max 要是正整數`); continue }
    const lines = l.lines
    if (lines !== undefined && !(Array.isArray(lines) && lines.length === 2 && Number.isInteger(lines[0]) && Number.isInteger(lines[1]) && lines[0] >= 0 && lines[0] <= lines[1])) p.push(`${key} 的 lines 要是 [最少, 最多]，0 ≤ 最少 ≤ 最多`)
  }
  return p
}

/**
 * 這一格現在的限制：limits 是物件就是它自己；是函式就照狀態與 ref 算。算出來的東西要過 limitsProblems（和登記時同一套）。
 * 函式丟錯、回壞格式都丟 Error（訊息點名是哪一個文字槽）：外殼接住，這一格當「現在寫不了」丟掉、探針記 text.skip。純函式，不改任何東西。
 */
export function limitsOf(def: Pick<TextSlotDef, 'id' | 'limits'>, state: GameState, ref: string): Record<string, TextLimit> {
  let limits: unknown
  try {
    limits = typeof def.limits === 'function' ? def.limits(state, ref) : def.limits
  } catch (e) {
    throw new Error(`文字槽 ${def.id}：算 limits 時丟了錯（${(e as Error)?.message ?? String(e)}）`)
  }
  const bad = limitsProblems(limits)
  if (bad.length > 0) throw new Error(`文字槽 ${def.id}：limits 格式不對（${bad[0]}）`)
  return limits as Record<string, TextLimit>
}

/** 一份文字槽的 apply 回傳的變更有沒有不該有的：不是陣列、不是變更、種類不在 TEXT_CHANGE_OPS 裡。沒問題是空陣列。 */
export function textChangeProblems(changes: unknown): string[] {
  if (!Array.isArray(changes)) return ['apply 要回傳一串變更']
  const bad: string[] = []
  changes.forEach((c, i) => {
    if (!isRecord(c) || typeof c.op !== 'string') bad.push(`changes[${i}]：不是一筆變更`)
    else if (!TEXT_CHANGE_OPS.includes(c.op)) bad.push(`changes[${i}]：${c.op} 不是文字槽可以做的變更（只有 ${TEXT_CHANGE_OPS.join('、')}）`)
  })
  return bad
}

// ---- 不能動數字：攤平比對 ----

const isNumeric = (v: unknown): boolean => typeof v === 'number' || typeof v === 'boolean'
const isBranch = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null

/** 這個值裡有沒有任何數字或布林（任何深度）。 */
function hasNumeric(v: unknown): boolean {
  if (isNumeric(v)) return true
  if (!isBranch(v)) return false
  return Array.isArray(v) ? v.some(hasNumeric) : Object.values(v).some(hasNumeric)
}

/** 一份報告拿掉 narration.usage 的淺複製（numericDiff 不比它）；沒有 usage 的原樣回傳。 */
function withoutUsage(r: unknown): unknown {
  if (!isBranch(r) || !isBranch(r.narration) || !('usage' in r.narration)) return r
  const { usage: _u, ...narration } = r.narration
  return { ...r, narration }
}

/**
 * 兩份狀態裡「所有的數字與布林」有沒有不一樣（文字槽的提交不能改任何數字）：把兩邊的每一個數字與布林依路徑對起來比，
 * 只有字串（與 null）的差別不算；多出來或少掉的東西只要裡面有數字或布林就算不一樣。回傳不一樣的路徑（最多 max 條），沒有就是空的。
 * 三個例外：流水號 seq.report（提交一份報告就加一）、報告紀錄裡 keptReports 以後的（這一次新提交的報告自己：時間、結果）、
 * 報告的 narration.usage（這一則用掉的 token：AI 的帳，不是遊戲的數字；M7-log-memory，dev/adr/0034 第四節）。
 * 不複製任何東西、不替每個路徑配字串：成本是走一遍兩份狀態（只在不一樣時才組路徑）。
 */
export function numericDiff(before: unknown, after: unknown, keptReports: number, max = 8): string[] {
  const out: string[] = []
  const path: string[] = []
  const walk = (a: unknown, b: unknown): void => {
    if (out.length >= max) return
    if (isNumeric(a) || isNumeric(b)) {
      if (!(isNumeric(a) && isNumeric(b) && Object.is(a, b))) out.push(path.join('.') || '(root)')
      return
    }
    const ba = isBranch(a), bb = isBranch(b)
    if (!ba || !bb) {
      // 一邊是字串、null 或沒有；另一邊是一塊東西：那一塊裡不能有數字
      if ((ba && hasNumeric(a)) || (bb && hasNumeric(b))) out.push(path.join('.') || '(root)')
      return
    }
    if (Array.isArray(a) !== Array.isArray(b)) {
      if (hasNumeric(a) || hasNumeric(b)) out.push(path.join('.') || '(root)')
      return
    }
    if (Array.isArray(a)) {
      const bArr = b as unknown as unknown[]
      const n = Math.max(a.length, bArr.length)
      for (let i = 0; i < n; i++) { path.push(String(i)); walk(a[i], bArr[i]); path.pop() }
      return
    }
    const ao = a as Record<string, unknown>, bo = b as Record<string, unknown>
    for (const k of new Set([...Object.keys(ao), ...Object.keys(bo)])) { path.push(k); walk(ao[k], bo[k]); path.pop() }
  }
  const a = before as Record<string, unknown>, b = after as Record<string, unknown>
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    path.push(k)
    if (k === 'reports') {
      const ra = (a[k] as unknown as unknown[]) ?? [], rb = (b[k] as unknown as unknown[]) ?? []
      for (let i = 0; i < keptReports; i++) { path.push(String(i)); walk(withoutUsage(ra[i]), withoutUsage(rb[i])); path.pop() }
    } else if (k === 'seq') {
      const sa = (a[k] ?? {}) as Record<string, unknown>, sb = (b[k] ?? {}) as Record<string, unknown>
      for (const s of new Set([...Object.keys(sa), ...Object.keys(sb)])) if (s !== 'report') { path.push(s); walk(sa[s], sb[s]); path.pop() }
    } else walk(a[k], b[k])
    path.pop()
  }
  return out
}

/** 散文槽的限制合不合格：只有一欄 text、沒有 lines。 */
export function proseLimitsOk(limits: Record<string, TextLimit>): boolean {
  const keys = Object.keys(limits)
  return keys.length === 1 && keys[0] === 'text' && limits.text!.lines === undefined
}

/** 寫一份報告的正文的散文槽（reportProse）。 */
export interface ReportProseSpec {
  /** 畫面上的中文名字（不變式 1478） */
  name?: string
  id: string
  owner: string
  /** 這一格寫什麼（AI 工坊的說明；散文槽的規則照寫正文） */
  describe: string
  /** 寫正文的模式（event_open、defeat_cliffhanger、pitch……；不能是 new、polish） */
  mode: string
  /** 這一段最多幾個字（超過算驗證不過） */
  max: number
  /** 給寫正文的 <report>：這一份報告與現在的狀態 → 上下文；回 null 是這一份現在不寫（不是這個功能的報告、對象不在了）。純函式。玩家寫的字原樣放 */
  context(state: GameState, report: Report): Record<string, unknown> | null
  /** 要不要走成人路由；沒寫照報告自己的 adult。純函式 */
  adult?(state: GameState, report: Report): boolean
}

/**
 * 一個寫「報告自己的正文」的散文槽（dev/adr/0027 第三節）：ref 是報告的 id——功能在草稿的 texts 寫 { slot, ref: REPORT_SELF }，提交時換成這一份的 id。
 * 寫回去是 narration 變更（只換那一份的 narration.text；結果與數字都不動）。那一份不在了（回退）、被收回、context 回 null：這一格不寫。
 * 畫面照舊：那一份有正文顯示正文，沒有（AI 關著、失敗、還沒回來）顯示模板寫的摘要。
 */
export function reportProse(spec: ReportProseSpec): TextSlotDef {
  const find = (s: GameState, ref: string): Report | undefined => s.reports.find((r) => r.id === ref && !r.retracted)
  return {
    id: spec.id, owner: spec.owner, ...(spec.name ? { name: spec.name } : {}), describe: spec.describe, narrate: { mode: spec.mode }, limits: { text: { max: spec.max } },
    input: (s, ref) => {
      const r = find(s, ref)
      const context = r ? spec.context(s, r) : null
      return context ? { context, names: [] } : null
    },
    adult: (s, ref) => {
      const r = find(s, ref)
      return !!r && (spec.adult ? spec.adult(s, r) === true : r.adult === true)
    },
    apply: (s, ref, out) => (find(s, ref) && typeof out.text === 'string' && out.text !== '' ? [{ op: 'narration', report: ref, text: out.text }] : []),
  }
}

export class TextRegistry {
  private defs = new Map<string, TextSlotDef>()

  constructor(private probe: Probe) {}

  /** 登記一個文字槽。id 重複丟錯；limits 要至少一欄、字數上限與句數的範圍要合理。 */
  define(def: TextSlotDef): void {
    const old = this.defs.get(def.id)
    if (old) throw new Error(`文字槽重複登記：${def.id}（已經由 ${old.owner} 登記）`)
    if (typeof def.id !== 'string' || !def.id) throw new Error('文字槽要有 id')
    if (typeof def.describe !== 'string' || !def.describe) throw new Error(`文字槽 ${def.id}：要有 describe`)
    if (def.name !== undefined && (typeof def.name !== 'string' || def.name.trim() === '')) throw new Error(`文字槽 ${def.id}：name 要是不空的文字`)
    // limits 寫成函式時，登記只驗它是函式（每一次問的時候才驗它回的東西：limitsOf）
    if (typeof def.limits !== 'function') {
      const bad = limitsProblems(def.limits)
      if (bad.length > 0) throw new Error(`文字槽 ${def.id}：${bad[0]}`)
    }
    if (typeof def.input !== 'function' || typeof def.apply !== 'function') throw new Error(`文字槽 ${def.id}：要有 input 與 apply（純函式）`)
    if (def.narrate !== undefined) {
      const mode = isRecord(def.narrate) ? def.narrate.mode : undefined
      if (typeof mode !== 'string' || !PROSE_MODE_PATTERN.test(mode) || mode === 'new' || mode === 'polish') throw new Error(`文字槽 ${def.id}：narrate.mode 要是小寫英數與底線的模式名（不能是 new、polish）`)
      // 散文槽只有一欄 text、沒有句數（寫正文交一段字）；limits 寫成函式時每一次問的時候外殼再驗
      if (typeof def.limits !== 'function' && !proseLimitsOk(def.limits)) throw new Error(`文字槽 ${def.id}：散文槽的 limits 只能有一欄 text，而且不能有 lines`)
    }
    this.defs.set(def.id, def)
    this.probe.emit('core/action/texts', 'registry.register', { registry: 'texts', id: def.id, owner: def.owner })
  }

  get(id: string): TextSlotDef | undefined {
    return this.defs.get(id)
  }

  list(): TextSlotDef[] {
    return [...this.defs.values()]
  }
}
