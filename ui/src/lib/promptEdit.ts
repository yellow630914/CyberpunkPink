import type { CleanTag, PromptCustom, PromptDefaults, Promptset, RegexRule, SwitchableHardId } from '@engine/src'
import { BUILTIN_REGEX, PROMPT_ID_PATTERN, effectiveRegex } from '@engine/src'

/**
 * 提示詞組的編輯（AI 工坊）：每個函式收一份提示詞組、回一份新的（原物件不動）。
 * 這裡只管「把玩家改的那一格寫進正確的位置」（段落的差異、前後段、硬規則的開關、文風、自訂條目、正則、清理）；
 * 寫進去的字對不對、變數在不在字典裡、段落存不存在，都是引擎的檢查（checkPrompts），這裡不判斷。
 */
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const sameJson = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

/** 一個任務的設定拿掉所有空的東西之後如果什麼都沒剩，整筆刪掉（和引擎 pruneTask 同一個意思）。 */
function prune(set: Promptset, key: string): void {
  const t = set.tasks[key]
  if (t && (t.rules?.diff.length ?? 0) === 0 && t.pre === undefined && t.post === undefined && t.recipe === undefined && t.retries === undefined && t.lore === undefined) delete set.tasks[key]
}

function taskOf(set: Promptset, key: string): Promptset['tasks'][string] {
  return (set.tasks[key] ??= { rules: { diff: [] } })
}

/** 玩家寫的這一段（沒寫是 undefined）。 */
export function sectionText(set: Promptset, key: string, at: string): string | undefined {
  const diff = set.tasks[key]?.rules.diff ?? []
  for (let i = diff.length - 1; i >= 0; i--) if (diff[i]!.at === at) return diff[i]!.replace
  return undefined
}

/** 改一段任務規則；text 是 null 就是拿掉（恢復預設）。 */
export function withSection(set: Promptset, key: string, at: string, text: string | null): Promptset {
  const out = copy(set)
  if (text === null) {
    if (!out.tasks[key]) return out
    out.tasks[key]!.rules.diff = out.tasks[key]!.rules.diff.filter((d) => d.at !== at)
    prune(out, key)
    return out
  }
  const t = taskOf(out, key)
  t.rules.diff = [...t.rules.diff.filter((d) => d.at !== at), { at, replace: text }]
  return out
}

/** 改前段或後段自訂；text 是 null 就是用預設的。 */
export function withPrePost(set: Promptset, key: string, field: 'pre' | 'post', text: string | null): Promptset {
  const out = copy(set)
  if (text === null) {
    if (out.tasks[key]) { delete out.tasks[key]![field]; prune(out, key) }
    return out
  }
  taskOf(out, key)[field] = text
  return out
}

/**
 * 改一個鍵的世界書範圍（PROMPTS 第 9 節；tasks[鍵].lore）：modes 是收哪幾種注入方式（不寫是全部），maxChars 是合計上限（字，不寫是不限）。
 * lore 是 null 或兩欄都沒有就拿掉（原本寫的 match 照留；整筆任務空了也拿掉）。
 */
export function withTaskLore(set: Promptset, key: string, lore: { modes?: string[]; maxChars?: number } | null): Promptset {
  const out = copy(set)
  const t = out.tasks[key]
  const match = (t?.lore as { match?: unknown } | undefined)?.match
  const next: Record<string, unknown> = {}
  if (lore?.modes !== undefined) next.modes = [...lore.modes]
  if (lore?.maxChars !== undefined) next.maxChars = lore.maxChars
  if (Object.keys(next).length === 0) {
    if (!t) return out
    if (match === undefined) delete t.lore
    else t.lore = { match }
    prune(out, key)
    return out
  }
  if (match !== undefined) next.match = match
  taskOf(out, key).lore = next
  return out
}

/** 一個任務（提示詞組的鍵）有沒有被改過：段落、前後段、配方、世界書。 */
export function taskChanged(set: Promptset, key: string): boolean {
  const t = set.tasks[key]
  return !!t && (t.rules.diff.length > 0 || t.pre !== undefined || t.post !== undefined || t.recipe !== undefined || t.lore !== undefined)
}

/** 一個任務全部恢復預設（段落、前後段、配方都拿掉；自動重試是設定的事，不動）。 */
export function withoutTask(set: Promptset, key: string): Promptset {
  const out = copy(set)
  const t = out.tasks[key]
  if (t) { t.rules.diff = []; delete t.pre; delete t.post; delete t.recipe; delete t.lore; prune(out, key) }
  return out
}

/** 硬規則的開關（H5 沒有；呼叫的人傳不進來）。開著就是拿掉那一格。 */
export function withHard(set: Promptset, id: SwitchableHardId, on: boolean): Promptset {
  const out = copy(set)
  if (on) delete out.hard[id]
  else out.hard[id] = false
  return out
}

// ---- 文風 ----
// 有效的清單、改幾欄、排序是引擎的規則（studio 的 styleRows、withStyle、moveStyle；M7-engine-followups 第 11 項），畫面直接用引擎的。這裡只留新增與刪除。

/** 新增一種文風（寫了就是玩家自己的）。回傳新的組與新的 id。 */
export function withNewStyle(set: Promptset, defaults: Pick<PromptDefaults, 'styles'>, name = '新的文風'): { set: Promptset; id: string } {
  const taken = new Set([...set.styles.map((s) => s.id), ...defaults.styles.map((s) => s.id)])
  let n = 1
  while (taken.has(`style_${n}`)) n++
  const id = `style_${n}`
  const out = copy(set)
  out.styles.push({ id, name, text: '', on: true, applies: ['narrate'] })
  return { set: out, id }
}

/** 刪掉玩家新增的文風（預設的只能關，不能刪）。 */
export function withoutStyle(set: Promptset, id: string): Promptset {
  const out = copy(set)
  out.styles = out.styles.filter((s) => s.id !== id)
  return out
}

// ---- 共用區塊與變數 ----

export function withShared(set: Promptset, key: string, text: string | null): Promptset {
  const out = copy(set)
  if (text === null) delete out.shared[key]
  else out.shared[key] = text
  return out
}

export function withVar(set: Promptset, key: string, text: string | null): Promptset {
  const out = copy(set)
  if (text === null) delete out.vars[key]
  else out.vars[key] = text
  return out
}

// ---- 自訂條目 ----

/** 新增一條自訂條目；回傳新的組與新的 id。 */
export function withNewCustom(set: Promptset, init: Partial<Omit<PromptCustom, 'id'>> = {}): { set: Promptset; id: string } {
  const taken = new Set(set.custom.map((c) => c.id))
  let n = 1
  while (taken.has(`custom_${n}`)) n++
  const id = `custom_${n}`
  const out = copy(set)
  out.custom.push({ id, name: init.name ?? `自訂條目 ${n}`, text: init.text ?? '', on: init.on ?? true, tasks: init.tasks ?? [], position: init.position ?? 'system', ...(init.adult ? { adult: true } : {}) })
  return { set: out, id }
}

export function withCustom(set: Promptset, id: string, patch: Partial<Omit<PromptCustom, 'id'>>): Promptset {
  const out = copy(set)
  const c = out.custom.find((x) => x.id === id)
  if (!c) return out
  Object.assign(c, patch)
  if (patch.adult === false) delete c.adult
  return out
}

export function withoutCustom(set: Promptset, id: string): Promptset {
  const out = copy(set)
  out.custom = out.custom.filter((c) => c.id !== id)
  return out
}

// ---- 正則 ----

/** 正則的有效清單（內建的兩條在最前面，開不開看提示詞組）。 */
export const regexRows = (set: Promptset): RegexRule[] => effectiveRegex(set.regex)

/** 內建的兩條只能開關：寫一筆 builtin 的紀錄，只看它的 on。 */
export function withBuiltinRegex(set: Promptset, builtin: 'think' | 'net', on: boolean): Promptset {
  const out = copy(set)
  const b = BUILTIN_REGEX.find((r) => r.builtin === builtin)!
  const e = out.regex.find((r) => r.builtin === builtin)
  if (e) e.on = on
  else out.regex.push({ id: b.id, builtin, find: '', replace: '', on })
  return out
}

export function withNewRegex(set: Promptset): { set: Promptset; id: string } {
  const taken = new Set(set.regex.map((r) => r.id))
  let n = 1
  while (taken.has(`regex_${n}`)) n++
  const id = `regex_${n}`
  const out = copy(set)
  out.regex.push({ id, name: `正則 ${n}`, find: '', replace: '', on: true })
  return { set: out, id }
}

export function withRegex(set: Promptset, id: string, patch: Partial<Omit<RegexRule, 'id' | 'builtin'>>): Promptset {
  const out = copy(set)
  const r = out.regex.find((x) => x.id === id && !x.builtin)
  if (r) Object.assign(r, patch)
  return out
}

export function withoutRegex(set: Promptset, id: string): Promptset {
  const out = copy(set)
  out.regex = out.regex.filter((r) => r.id !== id || r.builtin)
  return out
}

// ---- 輸出清理 ----

/** 清理的有效清單（提示詞組沒寫用預設的）。 */
export const cleanRows = (set: Promptset, defaults: Pick<PromptDefaults, 'clean'>): CleanTag[] => (set.clean ?? defaults.clean).map((t) => ({ ...t }))

/** 換整份清理清單；和預設一樣就拿掉（沒寫＝跟著預設）。 */
export function withClean(set: Promptset, defaults: Pick<PromptDefaults, 'clean'>, list: CleanTag[]): Promptset {
  const out = copy(set)
  if (sameJson(list, defaults.clean)) delete out.clean
  else out.clean = copy(list)
  return out
}

// 比較的列單獨恢復預設：引擎的 CompareRow.restorable 與 CompareRow.restore（M7-engine-followups 第 11 項）。

/** id 合不合引擎的格式（自訂條目、文風的 id 才用；畫面不讓玩家自己打 id，所以只用在檢查提示）。 */
export const idOk = (id: string): boolean => PROMPT_ID_PATTERN.test(id)
