// studio/prompts：靜態檢查（PROMPTS 2.10；dev/work/M7-studio-prompts.md）。只提醒、不擋存檔，也不改提示詞組。
// **不做詞表檢查**（使用者 2026-12-04）：不比對任何文字的內容，只看結構（變數字典、段落、任務與文風的 id、正則的語法與長度、字數、版本）。
// 每一條有位置（path；任務與段落 id）與一句白話。純函式。

import type { PromptDefaults, Promptset } from '../../shell'
import { hardOff, sanitizeRecipeTune, varsIn } from '../../shell'
import type { PromptsCtx } from './ctx'
import { hasTarget, taskIdOf } from './ctx'
import { PROMPT_BUDGETS } from './preview'
import { promptTexts } from './texts'
import { outsideVarsOf } from './vars'

export type ProblemLevel = 'error' | 'warning' | 'info'

export type PromptProblemCode =
  | 'unknown_var' | 'empty_section' | 'regex_syntax' | 'regex_slow' | 'regex_long' | 'unknown_task' | 'unknown_section' | 'unknown_style'
  | 'over_budget' | 'lore_over_budget' | 'based_on_old' | 'based_on_unknown' | 'hard_off' | 'volatile_in_pre' | 'volatile_in_rules' | 'scene_fields_unknown'

export interface PromptProblem {
  level: ProblemLevel
  code: PromptProblemCode
  /** 哪個任務（提示詞組的鍵；沒有任務的問題沒有這一欄） */
  task?: string
  /** 哪一段（段落 id、自訂條目或文風的 id、共用區塊的名字） */
  section?: string
  /** 提示詞組裡的位置（`tasks.narrate.rules.diff[0]`、`regex[1].find`、`custom[0].tasks`……） */
  path: string
  /** 一句白話 */
  message: string
}

/** 正則的樣式太長（字）：超過就提醒（寫進 Promptset 時的上限是 4000）。 */
export const REGEX_LONG = 1_000
/** 文風的分類（styles[].applies 除了任務的鍵之外可以寫的字；PROMPTS 6.6 節）。 */
export const STYLE_CATEGORIES: readonly string[] = ['narrate', 'adult', 'judge', 'media']

/** 巢狀的重複（`(a+)+`、`(.*)*`、`(\w+\s*)*`）：長一點的輸入會讓比對卡很久。只看樣式的語法，不跑。回傳原因，沒有疑慮是 null。 */
export function slowRegexReason(source: string): string | null {
  // 一組括號裡面有 + 或 *（或 {n,}），括號後面又接 + * {n,}
  if (/\((?:[^()\\]|\\.)*(?:[+*]|\{\d+,\d*\})(?:[^()\\]|\\.)*\)\s*(?:[+*]|\{\d+,\d*\})/.test(source)) return '括號裡有重複、括號外又接重複（例如 (a+)+）'
  const wild = source.match(/(?:\.\*|\.\+)/g)
  if (wild && wild.length >= 4) return `有 ${wild.length} 個「.*」或「.+」`
  return null
}

const semver = (v: string): [number, number, number] | null => {
  const m = /^(?:defaults@)?(\d+)\.(\d+)\.(\d+)$/.exec(v)
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null
}
const older = (a: [number, number, number], b: [number, number, number]): boolean => a[0] !== b[0] ? a[0] < b[0] : a[1] !== b[1] ? a[1] < b[1] : a[2] < b[2]

/** 預設資料這一版給的城市常駐字數（提示詞組沒寫就看預設）。 */
const effectiveCity = (set: Promptset, defaults: PromptDefaults): string => set.shared.city ?? defaults.shared.city ?? ''

/**
 * 檢查一份提示詞組。回傳每一條問題（只提醒，不擋；錯誤也一樣照樣存、照樣用）。
 * 檢查的項目：字典外的變數（錯誤）、空段落、正則編不過或太慢或太長（編不過是錯誤）、任務不存在（自訂條目、正則、提示詞組裡的任務與文風的套用對象）、
 * 段落 id 不存在、文風 id 不存在、字數超過預算（城市常駐）、basedOn 比現在的預設舊或找不到、硬規則關掉了哪幾條、前段用了每次都不同的變數、
 * 任務規則的段落（預設資料或提示詞組的差異）用了每次都不同的變數（volatile_in_rules）、配方勾了沒登記的描述欄位（scene_fields_unknown）。
 */
export function checkPrompts(ctx: PromptsCtx, set: Promptset): PromptProblem[] {
  const out: PromptProblem[] = []
  const add = (p: PromptProblem): void => void out.push(p)

  // ---- 字典外的變數、前段的變動變數、空段落
  const volatile = new Set(ctx.vars().filter((r) => r.volatile).map((r) => r.id))
  // 任務規則的段落用了每次不同的變數：字典標 volatile 的（含任務自己給的），或預設資料列在那個任務的 volatile 清單裡的
  const volatileFor = (key: string): Set<string> => new Set([
    ...volatile, ...ctx.vars(taskIdOf(key)).filter((r) => r.volatile).map((r) => r.id), ...(ctx.defaults.tasks[key]?.volatile ?? []), ...(ctx.defaults.tasks[taskIdOf(key)]?.volatile ?? []),
  ])
  const rulesProblem = (id: string, task: string, section: string | undefined, path: string): PromptProblem => ({
    level: 'warning', code: 'volatile_in_rules', task, ...(section !== undefined ? { section } : {}), path,
    message: `任務規則的段落用了每次都不同的變數「{{${id}}}」，每次請求都會讓 system 不一樣、快取重建；建議改用預設資料的 volatile（每次那一層的 <${id}>）。`,
  })
  // 預設資料的規則段落（提示詞組沒有換掉的那幾段）
  for (const [key, td] of Object.entries(ctx.defaults.tasks)) {
    const replaced = new Set((set.tasks[key]?.rules.diff ?? []).map((d) => d.at))
    for (const [section, text] of Object.entries(td.sections)) {
      if (replaced.has(section) || typeof text !== 'string') continue
      for (const id of varsIn(text).filter((x) => volatileFor(key).has(x))) add(rulesProblem(id, key, section, `defaults.tasks.${key}.sections.${section}`))
    }
  }
  for (const t of promptTexts(set)) {
    for (const v of outsideVarsOf(ctx, t)) add({ level: 'error', code: 'unknown_var', ...(v.task !== undefined ? { task: v.task } : {}), ...(v.section !== undefined ? { section: v.section } : {}), path: v.path, message: v.message })
    if (t.front) {
      for (const id of varsIn(t.text).filter((x) => volatile.has(x))) {
        add({
          level: 'warning', code: 'volatile_in_pre', ...(t.task !== undefined ? { task: t.task } : {}), ...(t.section !== undefined ? { section: t.section } : {}), path: t.path,
          message: `前段用了每次都不同的變數「{{${id}}}」，每次請求都會讓快取重建；建議移到後段。`,
        })
      }
    }
    if (t.kind === 'section' && t.task !== undefined) {
      for (const id of varsIn(t.text).filter((x) => volatileFor(t.task!).has(x))) add(rulesProblem(id, t.task, t.section, t.path))
    }
    const where = t.kind === 'custom' ? '這一條自訂' : t.kind === 'style' ? '這一種文風' : t.kind === 'shared' ? '這個共用區塊' : '這一段'
    const skip = t.kind === 'pre' || t.kind === 'post' // 前後段自訂寫成空的就是「不送」，不提醒
    if (!skip && t.text.trim() === '') {
      const on = t.kind === 'custom' ? set.custom.find((c) => c.id === t.section)?.on !== false : t.kind === 'style' ? set.styles.find((s) => s.id === t.section)?.on !== false : true
      if (on) add({ level: 'warning', code: 'empty_section', ...(t.task !== undefined ? { task: t.task } : {}), ...(t.section !== undefined ? { section: t.section } : {}), path: t.path, message: `${where}是空的，送出時整段不送。` })
    }
  }

  // ---- 任務與段落 id
  for (const [k, t] of Object.entries(set.tasks)) {
    if (!hasTarget(ctx, k)) {
      add({ level: 'warning', code: 'unknown_task', task: k, path: `tasks.${k}`, message: `「${k}」不是這一版有的任務、文字槽或判讀，這一組對它的修改用不到。` })
      continue
    }
    const known = ctx.tasks.get(taskIdOf(k))?.sections ?? []
    t.rules.diff.forEach((d, i) => {
      if (!known.includes(d.at)) {
        add({ level: 'warning', code: 'unknown_section', task: k, section: d.at, path: `tasks.${k}.rules.diff[${i}].at`, message: `${k} 沒有「${d.at}」這一段（有：${known.join('、') || '沒有'}），這一筆修改送不出去。` })
      }
    })
  }

  // ---- 配方勾的描述欄位（沒登記的描述 kind、描述裡沒有的欄位 id）
  if (ctx.describers) {
    const known = new Map(ctx.describers.map((d) => [d.kind, new Set(d.fields.map((f) => f.id))]))
    for (const [k, t] of Object.entries(set.tasks)) {
      for (const [item, tune] of Object.entries(sanitizeRecipeTune((t as { recipe?: unknown }).recipe))) {
        for (const [kind, ids] of Object.entries(tune.fields ?? {})) {
          const fields = known.get(kind)
          const path = `tasks.${k}.recipe.${item}.fields.${kind}`
          if (!fields) {
            add({ level: 'warning', code: 'scene_fields_unknown', task: k, section: kind, path, message: `${k} 的配方勾了「${kind}」這種描述，這一版沒有（有：${[...known.keys()].join('、') || '沒有'}），這一筆不會送。` })
            continue
          }
          for (const id of ids.filter((x) => !fields.has(x))) {
            add({ level: 'warning', code: 'scene_fields_unknown', task: k, section: kind, path: `${path}[${id}]`, message: `${k} 的配方在「${kind}」勾了「${id}」，這種描述沒有這個欄位，會被略過。` })
          }
        }
      }
    }
  }

  // ---- 自訂條目的目標任務
  set.custom.forEach((c, i) => {
    c.tasks.forEach((target, j) => {
      if (!hasTarget(ctx, target)) {
        add({ level: 'warning', code: 'unknown_task', task: target, section: c.id, path: `custom[${i}].tasks[${j}]`, message: `自訂「${c.name}」指定的任務「${target}」不存在，這一條不會送給它。` })
      }
    })
  })

  // ---- 文風：id 不存在、套用對象不存在
  const styleIds = new Set(ctx.defaults.styles.map((s) => s.id))
  set.styles.forEach((s, i) => {
    if (!styleIds.has(s.id) && (typeof s.text !== 'string' || s.text === '')) {
      add({ level: 'warning', code: 'unknown_style', section: s.id, path: `styles[${i}].id`, message: `預設裡沒有叫「${s.id}」的文風，這一筆又沒有寫內容，不會有任何作用。` })
    }
    ;(s.applies ?? []).forEach((a, j) => {
      if (!STYLE_CATEGORIES.includes(a) && !hasTarget(ctx, a)) {
        add({ level: 'warning', code: 'unknown_task', task: a, section: s.id, path: `styles[${i}].applies[${j}]`, message: `文風「${s.name ?? s.id}」要套用到的「${a}」不是分類（${STYLE_CATEGORIES.join('、')}）也不是這一版有的任務，不會送出。` })
      }
    })
  })

  // ---- 正則（只看語法與長度，不跑）
  set.regex.forEach((r, i) => {
    if (!r.builtin) {
      const base = { section: r.id, path: `regex[${i}].find` }
      let ok = true
      try {
        new RegExp(r.find, [...new Set(`g${r.flags ?? ''}`.split(''))].join(''))
      } catch (e) {
        ok = false
        add({ level: 'error', code: 'regex_syntax', ...base, message: `正則「${r.name ?? r.id}」編不過（${(e as Error).message}），送出時會被跳過。` })
      }
      if (r.find.length > REGEX_LONG) add({ level: 'warning', code: 'regex_long', ...base, message: `正則「${r.name ?? r.id}」的樣式有 ${r.find.length} 字，超過 ${REGEX_LONG} 字；太長的樣式很難維護，也容易比對得很慢。` })
      const slow = ok ? slowRegexReason(r.find) : null
      if (slow) add({ level: 'warning', code: 'regex_slow', ...base, message: `正則「${r.name ?? r.id}」可能很慢：${slow}。文字一長就會卡住。` })
    }
    ;(r.tasks ?? []).forEach((target, j) => {
      if (!hasTarget(ctx, target)) add({ level: 'warning', code: 'unknown_task', task: target, section: r.id, path: `regex[${i}].tasks[${j}]`, message: `正則「${r.name ?? r.id}」套用的任務「${target}」不存在。` })
    })
  })

  // ---- 字數預算：城市常駐
  const city = effectiveCity(set, ctx.defaults)
  if (city.length > PROMPT_BUDGETS.city) {
    add({ level: 'warning', code: 'over_budget', section: 'city', path: 'shared.city', message: `城市常駐有 ${city.length} 字，超過 ${PROMPT_BUDGETS.city} 字的預算（不會被截斷，每個任務都會帶）。` })
  }

  // ---- basedOn
  if (set.basedOn) {
    const mine = semver(set.basedOn), now = semver(ctx.defaults.version)
    if (ctx.defaultsAt(set.basedOn) === null) {
      add({ level: 'info', code: 'based_on_unknown', path: 'basedOn', message: `找不到「${set.basedOn}」這一版預設，三方比較只能把你的修改都當成你改的。` })
    } else if (mine && now && older(mine, now)) {
      add({ level: 'info', code: 'based_on_old', path: 'basedOn', message: `這一組是照 ${set.basedOn.replace('defaults@', '')} 的預設改的，現在的預設是 ${ctx.defaults.version}；可以用「套用新預設」。` })
    }
  }

  // ---- 硬規則關掉了哪幾條
  const off = hardOff(set)
  if (off.length) add({ level: 'info', code: 'hard_off', path: 'hard', message: `關掉了 ${off.join('、')} 這 ${off.length} 條硬規則（只是不送那一句，AI 交回來的數字照樣會檢查）。` })
  return out
}

/** 各種嚴重度有幾條。 */
export const problemCounts = (list: readonly PromptProblem[]): Record<ProblemLevel, number> => ({
  error: list.filter((p) => p.level === 'error').length, warning: list.filter((p) => p.level === 'warning').length, info: list.filter((p) => p.level === 'info').length,
})
