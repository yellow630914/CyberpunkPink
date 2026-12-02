// L5 行動核心：文字槽的登錄表（dev/adr/0020 第十一節；dev/work/M5-core-ai.md）。
//
// 文字槽：功能在狀態裡放一段程式寫好的字（素材的標題、貼文、彈幕、目標的說法），並宣告「這一槽可以被 AI 重寫」：給 AI 什麼、每一欄最長幾個字、怎麼寫回去。
// 報告上多一個代辦 Report.texts（功能在自己的草稿上寫 { slot, ref }），外殼在那一份提交成功之後背景執行（Game），寫回去用一份 system 的報告（action: text.fill）：
// 不進回退步數、不推進亂數、不帶觸發點、不算一個回合。AI 關著、被拒絕、驗證不過，原本的字留著。
// 文字槽改不了任何數字：apply 只能回 TEXT_CHANGE_OPS 這三種變更，而且外殼套用之前後把狀態裡所有的數字與布林攤平比對（numericDiff），變了整份丟掉。
// input、apply、adult 都是純函式（apply 回傳變更，不直接改狀態）。

import type { Change, GameState } from '../types'
import type { Probe } from '../state/probe'
import { isRecord } from '../util/sanitize'

/** 一欄的長度限制：max 是字數上限（超過算驗證不過，不截斷）；lines 是「幾句」的範圍（寫了，這一欄就是字串陣列，每一句各自不超過 max；彈幕）。 */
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
  /** 給 AI 的一句說明：這一格是什麼、要寫成什麼樣 */
  describe: string
  /** 每一欄的字數上限（與句數）。一格多欄時各欄各驗，有一欄不過整格不寫回 */
  limits: Record<string, TextLimit>
  /**
   * 這一格現在要給 AI 的上下文與「可以出現的名字」（稱呼也算）。null：這一格已經不在了，不用寫（背景任務回來時也會再問一次）。
   * 上下文裡玩家自己寫的字（片的標題與簡介、稱呼、化身描述）原樣放進去，不篩選、不改寫。
   */
  input(state: GameState, ref: string): { context: Record<string, unknown>; names: string[] } | null
  /** 這一格要不要走成人路由（沒寫是 false；例：親密類素材的標題、成人直播的彈幕） */
  adult?(state: GameState, ref: string): boolean
  /** 把 AI 交的字寫回去：只能回 TEXT_CHANGE_OPS 裡的變更，而且不能動任何數字 */
  apply(state: GameState, ref: string, out: TextOut): Change[]
}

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
  for (const key of Object.keys(raw)) if (!(key in limits)) problems.push(`${key}：沒有這一欄，只能交文字（可以有的欄：${Object.keys(limits).join('、')}）`)
  const out: TextOut = {}
  for (const [key, lim] of Object.entries(limits)) {
    const v = raw[key]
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
  // 名字：先把可以出現的名字拿掉（長的先，免得短的名字吃掉長名字的一截），剩下的不能再有已知角色的名字
  const allowed = [...new Set(o.names ?? [])].filter((n) => n).sort((a, b) => b.length - a.length)
  const strangers = [...new Set(o.roster ?? [])].filter((n) => n.length >= 2 && !allowed.includes(n))
  if (strangers.length > 0) {
    for (const [key, v] of Object.entries(out)) {
      let text = (Array.isArray(v) ? v : [v]).join('\n')
      for (const n of allowed) text = text.split(n).join('　')
      const hit = strangers.filter((n) => text.includes(n))
      if (hit.length) problems.push(`${key}：不能出現清單以外的角色 ${hit.map((n) => `「${n}」`).join('、')}`)
    }
  }
  return problems.length ? { out: {}, problems } : { out, problems }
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

/**
 * 兩份狀態裡「所有的數字與布林」有沒有不一樣（文字槽的提交不能改任何數字）：把兩邊的每一個數字與布林依路徑對起來比，
 * 只有字串（與 null）的差別不算；多出來或少掉的東西只要裡面有數字或布林就算不一樣。回傳不一樣的路徑（最多 max 條），沒有就是空的。
 * 兩個例外：流水號 seq.report（提交一份報告就加一）、報告紀錄裡 keptReports 以後的（這一次新提交的報告自己：時間、結果）。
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
      for (let i = 0; i < keptReports; i++) { path.push(String(i)); walk(ra[i], rb[i]); path.pop() }
    } else if (k === 'seq') {
      const sa = (a[k] ?? {}) as Record<string, unknown>, sb = (b[k] ?? {}) as Record<string, unknown>
      for (const s of new Set([...Object.keys(sa), ...Object.keys(sb)])) if (s !== 'report') { path.push(s); walk(sa[s], sb[s]); path.pop() }
    } else walk(a[k], b[k])
    path.pop()
  }
  return out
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
    const keys = Object.keys(def.limits ?? {})
    if (keys.length === 0) throw new Error(`文字槽 ${def.id}：limits 要至少有一欄`)
    for (const [key, l] of Object.entries(def.limits)) {
      if (!Number.isInteger(l.max) || l.max < 1) throw new Error(`文字槽 ${def.id}：${key} 的 max 要是正整數`)
      if (l.lines && !(l.lines.length === 2 && Number.isInteger(l.lines[0]) && Number.isInteger(l.lines[1]) && l.lines[0] >= 1 && l.lines[0] <= l.lines[1])) throw new Error(`文字槽 ${def.id}：${key} 的 lines 要是 [最少, 最多]，1 ≤ 最少 ≤ 最多`)
    }
    if (typeof def.input !== 'function' || typeof def.apply !== 'function') throw new Error(`文字槽 ${def.id}：要有 input 與 apply（純函式）`)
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
