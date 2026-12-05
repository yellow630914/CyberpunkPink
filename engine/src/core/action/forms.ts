// L5 行動核心：填表的登錄表（dev/adr/0027 第一節；dev/work/M7-ai-wiring.md；AI_TASKS 4.3、4.4 節的 commission_gen、npc_act、flavor_roster、flavor_shop、npc_news）。
//
// 填表是判讀（intents）與文字槽（texts）之外的第三個接縫：功能宣告一張表——每一欄是「從清單挑」「範圍裡的整數」「一段字」，或幾列同樣的欄（rows）——
// AI 照表交一份，引擎只驗格式與範圍（不做內容過濾、不比對詞表），功能可以再加自己的檢查（refine）。表的 id 就是 AI 任務的 id（外殼替每一張表註冊一個任務，
// 模型大小、分組、提示詞組的鍵都照它），所以 AI 工坊裡每一張表是一頁。
//
// 兩種用法：
//   讀（Game.readForm）：預先問，唯讀；功能的入口收這一份結果，入口自己再用 k.forms.check 驗一次（照 pr_move 的做法）。
//   填（報告的 forms 代辦、Game.fillForms）：背景補，回來之後由外殼用一份 system 的報告（action: form.fill）寫回去；apply 只能回 FORM_CHANGE_OPS 的變更；
//     沒寫 numbers: true 的表，寫回前後狀態的數字與布林一個都不能變（和文字槽同一個比對）。不進回退步數、不推進亂數、不帶觸發點。
//     numbers 也可以是路徑樣式的清單（窄版放行；M7-engine-followups 第二輪第 13 項）：只有比對得上的路徑可以變，其餘照舊一個都不能變（numbersAllow）。
// fields、input、fallback、refine、adult、apply 都是純函式（apply 回傳變更，不直接改狀態）。AI 關著、被關掉、逾時、被拒絕、驗證不過，一律走 fallback。

import type { DescRef } from './describe'
import type { Change, GameState } from '../types'
import type { Probe } from '../state/probe'
import { isRecord } from '../util/sanitize'
import type { IntentOption } from './intents'
import { strangerNames, textLength } from './texts'

/** 呼叫一張表時帶的情境（讀：功能自己定的形狀；填：{ ref }）。 */
export type FormCtx = Record<string, unknown>

/** 從清單挑：交一串清單裡的 id（去重之後數量在 min～max）。 */
export interface FormPick {
  type: 'pick'
  name: string
  from: IntentOption[]
  min: number
  max: number
}
/** 範圍裡的整數（兩端都含）。 */
export interface FormInt {
  type: 'int'
  name: string
  min: number
  max: number
}
/** 一段字（max 是字數上限，超過算不過，不截斷）；寫了 lines 就是一串字（句數在範圍內，每一句不能是空的）。optional：可以不交或交空字串。 */
export interface FormText {
  type: 'text'
  name: string
  max: number
  lines?: [number, number]
  optional?: boolean
}
export type FormLeaf = FormPick | FormInt | FormText
/** 幾列同樣的欄（只有一層：列裡的欄不能再是 rows）。 */
export interface FormRows {
  type: 'rows'
  name: string
  min: number
  max: number
  of: Record<string, FormLeaf>
}
export type FormFieldDef = FormLeaf | FormRows
export type FormFields = Record<string, FormFieldDef>
/** 一份填好的表：每一欄的值（pick 是 string[]、int 是 number、text 是 string 或 string[]、rows 是一串物件）。 */
export type FormOut = Record<string, unknown>

/**
 * 給 AI 的這一次：變動後段的各段（[標籤, 內容]，照規格的標籤寫）、可以出現的名字（寫了就檢查 text 欄裡不能出現清單以外的角色）、這一次涉及的人（注入配方與場景層挑資料用）。
 * where、factions（M7-context-core）：這一次講的地方（例：委託所在的區）與勢力（例：對手），場景層挑地點與勢力時排在最前面。
 */
export interface FormInput {
  sections: Array<[string, string]>
  names?: string[]
  who?: string[]
  where?: DescRef[]
  factions?: string[]
}

/** 表的 id：小寫英文開頭，小寫英數與底線，2～40 字（也是 AI 任務的 id）。 */
export const FORM_ID_PATTERN = /^[a-z][a-z0-9_]{1,39}$/
/** 填回去的那一份報告的 action。 */
export const FORM_FILL_ACTION = 'form.fill'
/** 填的 apply 可以回的變更種類（和文字槽同一組）。 */
export const FORM_CHANGE_OPS: readonly string[] = ['ext', 'actor.ext', 'narration']

export interface FormDef {
  id: string
  /** 誰登記的（功能 id） */
  owner: string
  /** 中文名（AI 工坊的頁名、任務鏈的步驟） */
  name: string
  /** AI 工坊的分組（外殼的 TASK_GROUPS：pr、on_demand、media……）；外殼不認得的歸「其他」 */
  group?: string
  /** 模型大小：L 大、M 中、S 小（AI_TASKS 第 4 節） */
  size: 'L' | 'M' | 'S'
  /** 結構化輸出的名字（submit_commission……） */
  submit: string
  /** 規則的第一段（role）的程式退路：這張表要 AI 做什麼。預設資料、提示詞組可以蓋 */
  describe: string
  /** 規則的條列（framework）的程式退路 */
  rules?: readonly string[]
  /** 適用的硬規則（H1～H17，不含 H5；H5 引擎一定接）。沒寫用 H1、H6～H11（外殼的 FORM_HARD_DEFAULT） */
  hard?: readonly string[]
  /** 每一欄（照狀態算）。純函式 */
  fields(state: GameState, ctx: FormCtx): FormFields
  /** 這一次給 AI 的變動後段。null：這一次問不了（對象不在了），讀直接回退路、填直接丟掉。純函式 */
  input(state: GameState, ctx: FormCtx): FormInput | null
  /** AI 不可用時的值；null 是「沒有東西」（讀回 null、填不寫回）。不是 null 的話要自己過得了 check。純函式 */
  fallback(state: GameState, ctx: FormCtx): FormOut | null
  /** 格式驗過之後，功能自己的檢查（例：選項的結果不能重複）：每條一句話，重試時原樣帶回給 AI。純函式 */
  refine?(state: GameState, ctx: FormCtx, out: FormOut): string[]
  /** 這一次要不要走成人路由（沒寫是 false）。純函式 */
  adult?(state: GameState, ctx: FormCtx): boolean
  /** 填：把驗過的值寫回去（ctx 是 { ref }）。只能回 FORM_CHANGE_OPS 的變更。沒寫的表只能讀 */
  apply?(state: GameState, ref: string, out: FormOut): Change[]
  /**
   * 填的 apply 可以動數字（例：今天的貨的價錢）；沒寫的表寫回前後數字與布林一個都不能變。
   * true 是哪裡都可以動；路徑樣式的清單是只有比對得上的地方可以動（窄版放行，numbersAllow）：以點分段，`*` 是剛好一段、
   * 結尾的 `**` 是那一段之下全部（含它自己）、`{ref}` 換成這一格的 ref。例：npc_news 是 `['actors.{ref}.ext.npc_news.**']`。
   */
  numbers?: boolean | readonly string[]
  /**
   * 填的 apply 另外可以回的變更種類（M7-log-memory；dev/adr/0034 第五節）：只能是這個功能自己的變更（op 以「功能 id.」開頭，例：npcs 的 `npcs.memory.summary`），
   * 用在 FORM_CHANGE_OPS 寫不了的那一格（`ext` 整份換掉太大、而且會蓋掉同時的別的改動）。數字的比對照舊（numbers）。沒寫就只有 FORM_CHANGE_OPS
   */
  ops?: readonly string[]
}

/** 窄版放行的一個樣式合不合格：以點分段，每段是英數、底線、連字號，或 `*`、`{ref}`；`**` 只能在結尾；不能只有 `**`。 */
export const NUMBERS_PATH_PATTERN = /^(?:[A-Za-z0-9_-]+|\*|\{ref\})(?:\.(?:[A-Za-z0-9_-]+|\*|\{ref\}))*(?:\.\*\*)?$/

/**
 * 窄版放行（FormDef.numbers 是清單時）：給一條 numericDiff 回的路徑，回它在不在放行的範圍裡。ref 代進 `{ref}`。
 * 樣式不合格的那一條當作不存在（define 已經擋過，這裡只是保險）。
 */
export function numbersAllow(patterns: readonly string[], ref: string): (path: string) => boolean {
  const compiled = patterns.filter((p) => typeof p === 'string' && NUMBERS_PATH_PATTERN.test(p)).map((p) => {
    const deep = p.endsWith('.**')
    const segs = (deep ? p.slice(0, -3) : p).split('.').map((x) => (x === '{ref}' ? ref : x))
    return { segs, deep }
  })
  return (path: string) => {
    const parts = path.split('.')
    return compiled.some(({ segs, deep }) => {
      if (deep ? parts.length < segs.length : parts.length !== segs.length) return false
      return segs.every((x, i) => x === '*' || x === parts[i])
    })
  }
}

export interface FormCheck {
  /** 通過時每一欄的值（去重、去頭尾空白之後）；有問題時是空的物件 */
  out: FormOut
  problems: string[]
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v)

/** 一張表的欄位格式問題（每條一句話）：登記與每一次問的時候都用。 */
export function formFieldsProblems(fields: unknown): string[] {
  if (!isRecord(fields) || Object.keys(fields).length === 0) return ['fields 要至少有一欄']
  const p: string[] = []
  const leaf = (at: string, f: unknown): void => {
    if (!isRecord(f)) return void p.push(`${at}：要是一欄`)
    if (typeof f.name !== 'string' || f.name.trim() === '') p.push(`${at}.name 要是不空的文字`)
    if (f.type === 'pick') {
      if (!Array.isArray(f.from) || f.from.some((o) => !isRecord(o) || typeof o.id !== 'string' || o.id === '' || typeof o.name !== 'string')) p.push(`${at}.from 要是 { id, name } 的陣列`)
      if (!isInt(f.min) || !isInt(f.max) || f.min < 0 || f.min > f.max) p.push(`${at} 的 min、max 要是 0 ≤ min ≤ max 的整數`)
    } else if (f.type === 'int') {
      if (!isInt(f.min) || !isInt(f.max) || f.min > f.max) p.push(`${at} 的 min、max 要是 min ≤ max 的整數`)
    } else if (f.type === 'text') {
      if (!isInt(f.max) || f.max < 1) p.push(`${at}.max 要是正整數`)
      const l = f.lines
      if (l !== undefined && !(Array.isArray(l) && l.length === 2 && isInt(l[0]) && isInt(l[1]) && l[0] >= 0 && l[0] <= l[1])) p.push(`${at}.lines 要是 [最少, 最多]，0 ≤ 最少 ≤ 最多`)
    } else p.push(`${at}.type 要是 pick、int、text${at.includes('.of.') ? '' : ' 或 rows'}`)
  }
  for (const [key, f] of Object.entries(fields)) {
    if (isRecord(f) && f.type === 'rows') {
      if (!isInt(f.min) || !isInt(f.max) || f.min < 0 || f.min > f.max) p.push(`${key} 的 min、max 要是 0 ≤ min ≤ max 的整數`)
      if (typeof f.name !== 'string' || f.name.trim() === '') p.push(`${key}.name 要是不空的文字`)
      if (!isRecord(f.of) || Object.keys(f.of).length === 0) p.push(`${key}.of 要至少有一欄`)
      else for (const [sub, g] of Object.entries(f.of)) leaf(`${key}.of.${sub}`, g)
    } else leaf(key, f)
  }
  return p
}

/** 驗一欄（不是 rows）。回傳 [值, 問題]；值是 undefined 表示這一欄不收。 */
function checkLeaf(at: string, f: FormLeaf, present: boolean, v: unknown, problems: string[]): unknown {
  if (f.type === 'pick') {
    const got = present ? v ?? [] : []
    if (!Array.isArray(got) || got.some((x) => typeof x !== 'string')) return void problems.push(`${at}：期望一個字串陣列（清單裡的 id）`)
    const list = [...new Set(got as string[])]
    const ids = new Set(f.from.map((o) => o.id))
    const bad = list.filter((x) => !ids.has(x))
    if (bad.length) problems.push(`${at}：${bad.map((x) => JSON.stringify(x)).join('、')} 不在清單裡（可以挑：${f.from.map((o) => o.id).join('、')}）`)
    if (list.length < f.min || list.length > f.max) problems.push(`${at}：要挑 ${f.min === f.max ? f.min : `${f.min}～${f.max}`} 個，拿到 ${list.length} 個`)
    return list
  }
  if (f.type === 'int') {
    if (!present) return void problems.push(`${at}：少了這一欄（${f.min}～${f.max} 的整數）`)
    if (!isInt(v)) return void problems.push(`${at}：要是整數`)
    if (v < f.min || v > f.max) problems.push(`${at}：要在 ${f.min}～${f.max} 之間，拿到 ${v}`)
    return v
  }
  if (f.lines) {
    const [lo, hi] = f.lines
    if (!present && f.optional) return []
    if (!present) return void problems.push(`${at}：少了這一欄`)
    if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) return void problems.push(`${at}：期望一個字串陣列（${lo === hi ? lo : `${lo}～${hi}`} 句）`)
    const lines = (v as string[]).map((x) => x.trim())
    if (lines.length < lo || lines.length > hi) problems.push(`${at}：要 ${lo === hi ? lo : `${lo}～${hi}`} 句，拿到 ${lines.length} 句`)
    lines.forEach((x, i) => {
      if (x === '') problems.push(`${at}[${i}]：不能是空的`)
      else if (textLength(x) > f.max) problems.push(`${at}[${i}]：${textLength(x)} 字，超過 ${f.max} 字`)
    })
    return lines
  }
  if (!present) {
    if (f.optional) return ''
    return void problems.push(`${at}：少了這一欄`)
  }
  if (typeof v !== 'string') return void problems.push(`${at}：期望一個字串`)
  const s = v.trim()
  if (s === '' && !f.optional) problems.push(`${at}：不能是空的`)
  else if (textLength(s) > f.max) problems.push(`${at}：${textLength(s)} 字，超過 ${f.max} 字`)
  return s
}

/** 收一份值裡的每一段字（名字的檢查用）。 */
function textsOf(fields: FormFields, out: FormOut): Array<[string, string]> {
  const list: Array<[string, string]> = []
  const leafText = (at: string, f: FormLeaf, v: unknown): void => {
    if (f.type !== 'text') return
    const t = Array.isArray(v) ? v.join('\n') : typeof v === 'string' ? v : ''
    if (t) list.push([at, t])
  }
  for (const [key, f] of Object.entries(fields)) {
    if (f.type === 'rows') (Array.isArray(out[key]) ? out[key] as FormOut[] : []).forEach((row, i) => { for (const [sub, g] of Object.entries(f.of)) leafText(`${key}[${i}].${sub}`, g, row[sub]) })
    else leafText(key, f, out[key])
  }
  return list
}

/**
 * 驗一份表（純函式；只驗格式與範圍，不看字的內容）：raw 是物件；不能有表以外的欄（只認自己的鍵：Object.hasOwn）；每一欄照它的種類驗；
 * rows 的每一列也不能有多的欄。pick 重複的 id 先去重再比；字的長度照字（碼位）算，超過算不過、不截斷。
 * names／roster：寫了 names 時，字裡去掉 names 之後不能再出現 roster 裡的名字（和文字槽同一條；名字只比已經在狀態裡的角色）。
 */
export function checkFormOut(fields: FormFields, raw: unknown, o: { names?: readonly string[]; roster?: readonly string[] } = {}): FormCheck {
  const problems: string[] = []
  if (!isRecord(raw)) return { out: {}, problems: ['(root)：期望一個物件，每一欄照 <fields> 寫'] }
  for (const key of Object.keys(raw)) if (!Object.hasOwn(fields, key)) problems.push(`${key}：沒有這一欄（可以有的欄：${Object.keys(fields).join('、')}）`)
  const out: FormOut = {}
  for (const [key, f] of Object.entries(fields)) {
    const present = Object.hasOwn(raw, key) && raw[key] !== undefined && raw[key] !== null
    if (f.type !== 'rows') {
      const v = checkLeaf(key, f, present, present ? raw[key] : undefined, problems)
      if (v !== undefined) out[key] = v
      continue
    }
    const got = present ? raw[key] : []
    if (!Array.isArray(got)) { problems.push(`${key}：期望一串物件（${f.min}～${f.max} 列）`); continue }
    if (got.length < f.min || got.length > f.max) problems.push(`${key}：要 ${f.min === f.max ? f.min : `${f.min}～${f.max}`} 列，拿到 ${got.length} 列`)
    const rows: FormOut[] = []
    got.forEach((row, i) => {
      const at = `${key}[${i}]`
      if (!isRecord(row)) return void problems.push(`${at}：要是一個物件`)
      for (const sub of Object.keys(row)) if (!Object.hasOwn(f.of, sub)) problems.push(`${at}.${sub}：沒有這一欄（可以有的欄：${Object.keys(f.of).join('、')}）`)
      const r: FormOut = {}
      for (const [sub, g] of Object.entries(f.of)) {
        const has = Object.hasOwn(row, sub) && row[sub] !== undefined && row[sub] !== null
        const v = checkLeaf(`${at}.${sub}`, g, has, has ? row[sub] : undefined, problems)
        if (v !== undefined) r[sub] = v
      }
      rows.push(r)
    })
    out[key] = rows
  }
  if (problems.length === 0 && o.names && o.roster) {
    for (const [at, text] of textsOf(fields, out)) {
      const hit = strangerNames(text, o.names, o.roster)
      if (hit.length) problems.push(`${at}：不能出現清單以外的角色 ${hit.map((n) => `「${n}」`).join('、')}`)
    }
  }
  return problems.length ? { out: {}, problems } : { out, problems }
}

export class FormRegistry {
  private defs = new Map<string, FormDef>()

  constructor(private probe: Probe) {}

  /** 登記一張表。id 不合 FORM_ID_PATTERN、重複、缺必要的欄位都丟錯；填的表（有 apply）要是函式。 */
  define(def: FormDef): void {
    if (typeof def.id !== 'string' || !FORM_ID_PATTERN.test(def.id)) throw new Error(`填表的 id 不合格：${String(def.id)}（小寫英文開頭，小寫英數與底線，2～40 字）`)
    const old = this.defs.get(def.id)
    if (old) throw new Error(`填表重複登記：${def.id}（已經由 ${old.owner} 登記）`)
    if (typeof def.name !== 'string' || def.name.trim() === '') throw new Error(`填表 ${def.id}：要有 name`)
    if (typeof def.describe !== 'string' || def.describe.trim() === '') throw new Error(`填表 ${def.id}：要有 describe`)
    if (typeof def.submit !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/.test(def.submit)) throw new Error(`填表 ${def.id}：submit 要是小寫英數與底線的名字`)
    if (def.size !== 'L' && def.size !== 'M' && def.size !== 'S') throw new Error(`填表 ${def.id}：size 要是 L、M、S`)
    if (typeof def.fields !== 'function' || typeof def.input !== 'function' || typeof def.fallback !== 'function') throw new Error(`填表 ${def.id}：要有 fields、input、fallback（都是純函式）`)
    if (def.apply !== undefined && typeof def.apply !== 'function') throw new Error(`填表 ${def.id}：apply 要是函式`)
    if (def.numbers !== undefined && typeof def.numbers !== 'boolean') {
      const list = def.numbers as unknown
      if (!Array.isArray(list) || list.length === 0 || !list.every((p) => typeof p === 'string' && NUMBERS_PATH_PATTERN.test(p))) {
        throw new Error(`填表 ${def.id}：numbers 要是布林，或路徑樣式的清單（以點分段；* 一段、結尾 ** 那一段之下全部、{ref} 換成這一格）`)
      }
    }
    if (def.ops !== undefined) {
      const ops = def.ops as unknown
      if (!Array.isArray(ops) || !ops.every((op) => typeof op === 'string' && op.startsWith(`${def.owner}.`) && op.length > def.owner.length + 1)) {
        throw new Error(`填表 ${def.id}：ops 只能是這個功能自己的變更（op 以「${def.owner}.」開頭）`)
      }
    }
    this.defs.set(def.id, def)
    this.probe.emit('core/action/forms', 'registry.register', { registry: 'forms', id: def.id, owner: def.owner })
  }

  get(id: string): FormDef | undefined {
    return this.defs.get(id)
  }

  list(): FormDef[] {
    return [...this.defs.values()]
  }

  /**
   * 照狀態算出欄位，驗一份值：欄位自己的格式（formFieldsProblems；功能寫壞的欄位丟錯，點名是哪一張表）→ checkFormOut → refine。純函式，不改任何東西。
   */
  check(def: FormDef, state: GameState, ctx: FormCtx, raw: unknown, o: { names?: readonly string[]; roster?: readonly string[] } = {}): FormCheck {
    const fields = def.fields(state, ctx)
    const bad = formFieldsProblems(fields)
    if (bad.length > 0) throw new Error(`填表 ${def.id}：fields 格式不對（${bad[0]}）`)
    const r = checkFormOut(fields, raw, o)
    if (r.problems.length > 0 || !def.refine) return r
    const more = def.refine(state, ctx, r.out)
    return Array.isArray(more) && more.length > 0 ? { out: {}, problems: more.map(String) } : r
  }
}

/** 一份填的 apply 回傳的變更有沒有不該有的：不是陣列、不是變更、種類不在 FORM_CHANGE_OPS（加上表自己宣告的 ops）裡。沒問題是空陣列。 */
export function formChangeProblems(changes: unknown, ops: readonly string[] = []): string[] {
  if (!Array.isArray(changes)) return ['apply 要回傳一串變更']
  const allowed = [...FORM_CHANGE_OPS, ...ops]
  const bad: string[] = []
  changes.forEach((c, i) => {
    if (!isRecord(c) || typeof c.op !== 'string') bad.push(`changes[${i}]：不是一筆變更`)
    else if (!allowed.includes(c.op)) bad.push(`changes[${i}]：${c.op} 不是填表可以做的變更（只有 ${allowed.join('、')}）`)
  })
  return bad
}
