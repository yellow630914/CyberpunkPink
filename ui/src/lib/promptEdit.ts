import type { CleanTag, CompareRow, PromptCustom, PromptDefaults, PromptStyle, Promptset, RegexRule, SwitchableHardId } from '@engine/src'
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
  if (t && t.rules.diff.length === 0 && t.pre === undefined && t.post === undefined && t.recipe === undefined && t.retries === undefined && t.lore === undefined) delete set.tasks[key]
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

/** 文風一列：預設與提示詞組合起來的樣子，加上有沒有被提示詞組蓋過。 */
export interface StyleRow extends PromptStyle {
  /** 預設裡沒有，是玩家新增的 */
  mine: boolean
  /** 提示詞組寫了這一種的哪幾欄 */
  changed: string[]
}

/** 文風的有效清單：提示詞組寫的順序在前，沒寫到的預設接在後面（引擎的規矩）。 */
export function styleRows(set: Promptset, defaults: Pick<PromptDefaults, 'styles'>): StyleRow[] {
  const ids = [...set.styles.map((s) => s.id), ...defaults.styles.map((s) => s.id).filter((id) => !set.styles.some((s) => s.id === id))]
  const out: StyleRow[] = []
  for (const id of ids) {
    const d = defaults.styles.find((s) => s.id === id)
    const o = set.styles.find((s) => s.id === id)
    const base: PromptStyle = d ?? { id, name: id, text: '', on: true, applies: ['narrate'] }
    const changed = d ? (['name', 'text', 'on', 'applies', 'adult'] as const).filter((f) => o?.[f] !== undefined && !sameJson(o[f], d[f] ?? (f === 'adult' ? false : undefined))) : []
    out.push({ ...base, ...(o ? Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) : {}), id, mine: !d, changed: [...changed] })
  }
  return out
}

/** 改一種文風的一些欄位；預設有的只寫被改的欄位，值和預設一樣就拿掉那一欄。 */
export function withStyle(set: Promptset, defaults: Pick<PromptDefaults, 'styles'>, id: string, patch: Partial<Omit<PromptStyle, 'id'>>): Promptset {
  const out = copy(set)
  const d = defaults.styles.find((s) => s.id === id)
  let e = out.styles.find((s) => s.id === id)
  if (!e) out.styles.push((e = { id }))
  const rec = e as unknown as Record<string, unknown>
  for (const [k, v] of Object.entries(patch)) {
    if (d && sameJson(v, (d as unknown as Record<string, unknown>)[k])) delete rec[k]
    else rec[k] = v
  }
  // 預設的文風沒有任何欄位被蓋過、而且排序也沒有被動過時，留著也沒壞處；排序由 moveStyle 管
  return out
}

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

/** 文風往前或往後一格：把有效的順序整份寫進提示詞組。 */
export function moveStyle(set: Promptset, defaults: Pick<PromptDefaults, 'styles'>, id: string, dir: -1 | 1): Promptset {
  const rows = styleRows(set, defaults)
  const i = rows.findIndex((r) => r.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= rows.length) return set
  const order = rows.map((r) => r.id)
  ;[order[i], order[j]] = [order[j]!, order[i]!]
  const out = copy(set)
  out.styles = order.map((x) => out.styles.find((s) => s.id === x) ?? { id: x })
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

// ---- 比較的列：單獨恢復預設 ----

/** 這一列能不能單獨恢復預設（引擎的 comparePrompts 只給整組合併，單列的恢復在這裡照列的種類做）。 */
export function canRestore(row: Pick<CompareRow, 'kind' | 'status' | 'conflict'>): boolean {
  if (row.status === 'unchanged' || row.status === 'default') return false
  return ['section', 'task_pre', 'task_post', 'hard', 'shared', 'var', 'style', 'custom', 'regex', 'clean'].includes(row.kind)
}

/** 把比較的一列恢復成預設（custom、regex 是玩家自己的：恢復就是刪掉；硬規則是重新打開）。 */
export function restoreRow(set: Promptset, defaults: Pick<PromptDefaults, 'styles' | 'clean'>, row: Pick<CompareRow, 'key' | 'kind' | 'task' | 'section'>): Promptset {
  const key = row.key
  switch (row.kind) {
    case 'section': return withSection(set, row.task!, row.section!, null)
    case 'task_pre': return withPrePost(set, row.task!, 'pre', null)
    case 'task_post': return withPrePost(set, row.task!, 'post', null)
    case 'hard': return withHard(set, key.slice('hard.'.length) as SwitchableHardId, true)
    case 'shared': return withShared(set, key.slice('shared.'.length), null)
    case 'var': return withVar(set, key.slice('vars.'.length), null)
    case 'style': {
      const [, id, field] = /^styles\.(.+)\.([a-z]+)$/.exec(key) ?? []
      if (!id || !field) return set
      const out = copy(set)
      const e = out.styles.find((s) => s.id === id)
      if (e) delete (e as unknown as Record<string, unknown>)[field]
      return out
    }
    case 'custom': return withoutCustom(set, key.slice('custom.'.length))
    case 'regex': {
      const id = key.slice('regex.'.length)
      const b = BUILTIN_REGEX.find((r) => r.id === id)
      if (b) return withBuiltinRegex(set, b.builtin!, b.on)
      return withoutRegex(set, id)
    }
    case 'clean': {
      const tag = key.slice('clean.'.length)
      const list = cleanRows(set, defaults)
      const to = defaults.clean.find((t) => t.tag === tag)
      const i = list.findIndex((t) => t.tag === tag)
      if (to) { if (i >= 0) list[i] = { ...to }; else list.push({ ...to }) }
      else if (i >= 0) list.splice(i, 1)
      return withClean(set, defaults, list)
    }
    default: return set
  }
}

/** id 合不合引擎的格式（自訂條目、文風的 id 才用；畫面不讓玩家自己打 id，所以只用在檢查提示）。 */
export const idOk = (id: string): boolean => PROMPT_ID_PATTERN.test(id)
