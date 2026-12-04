// studio/prompts：三方比較（PROMPTS 2.7、13.3、13.4；dev/work/M7-core-prompts.md「第 23 張」）。
// 舊預設（提示詞組的 basedOn 對到的那一版）、新預設（現在這一版）、玩家的提示詞組，逐段給出：
//   unchanged 沒改／player 玩家改了／default 預設改了／both 兩邊都改（兩邊改成不一樣的才是衝突，conflict: true）。
// 同時給「套用新預設、保留我的」的合併結果（merged：新的提示詞組，原物件不動）。
//
// 比的單位（一個單位一列，key 是穩定的字串，畫面拿它存「這一條選哪邊」）：
//   section 任務的段落（tasks.<任務>.section.<段落 id>）、前段與後段自訂的預設（tasks.<任務>.pre／.post）、硬規則與任務的硬規則文字與內容界線
//   （只有預設會改，玩家只能開關）、文風（一種一個欄位一列）、共用區塊與變數的預設值、自訂條目與正則（玩家自己的，預設沒有）、輸出清理（一個標籤一列）。
// 規則：玩家的值是「寫了就是寫的，沒寫就是舊預設的」；沒改過的、預設改了的，合併時拿掉玩家那一格（改成跟著新預設）；玩家改了、預設沒變的保留；
// 兩邊都改的：沒給選擇就保留玩家的（open，列進 open；basedOn 也不動，下次還會列出來），給了 resolve[key] 就照選。
// basedOn 沒寫或找不到那一版舊預設（baseMissing）：當成玩家照現在這一版改的，只列「玩家改了」，不會有預設改了的列。純函式；不做詞表檢查。

import { clone } from '../../core'
import type { CleanTag, PromptDefaults, Promptset, PromptStyle, RegexRule } from '../../shell'
import { BUILTIN_REGEX, HARD_IDS, effectiveRegex } from '../../shell'
import { sameJson } from '../world/diff'
import type { PromptsCtx } from './ctx'

export type CompareStatus = 'unchanged' | 'player' | 'default' | 'both'
export type CompareGroup = 'section' | 'hard' | 'style' | 'shared' | 'custom' | 'regex' | 'clean'
export type CompareKind =
  | 'section' | 'task_pre' | 'task_post' | 'hard' | 'task_hard' | 'limit' | 'style' | 'shared' | 'var' | 'custom' | 'regex' | 'clean'
/** 合併時這一列怎麼處理：none 沒事、mine 保留玩家的、theirs 換成新預設、open 衝突還沒選（先保留玩家的）。 */
export type CompareResolution = 'none' | 'mine' | 'theirs' | 'open'

export const COMPARE_GROUP_LABEL: Record<CompareGroup, string> = {
  section: '任務的段落', hard: '硬規則與內容界線', style: '文風', shared: '共用區塊與變數', custom: '自訂條目', regex: '正則', clean: '輸出清理',
}

export interface CompareRow {
  /** 穩定的鍵（tasks.narrate.section.role、hard.H16、styles.neon_noir.text……）；resolve 用它 */
  key: string
  group: CompareGroup
  kind: CompareKind
  /** 給人看的位置（`narrate／role`） */
  label: string
  /** 這一列屬於哪個任務（提示詞組裡的鍵）與哪一段 */
  task?: string
  section?: string
  status: CompareStatus
  /** 兩邊都改、而且改得不一樣：要玩家選 */
  conflict: boolean
  /** 舊預設、新預設、玩家的（文字；那一邊沒有這一格是 undefined） */
  base?: string
  theirs?: string
  mine?: string
  resolution: CompareResolution
  /** 硬規則：玩家把這一條關掉了 */
  playerOff?: true
}

export interface PromptCompare {
  /** 提示詞組照哪一版改的（basedOn 的版號；沒寫或找不到是 null） */
  from: string | null
  /** 現在這一版預設的版號 */
  to: string
  /** basedOn 沒寫或找不到舊版：只能把玩家的改動列成「玩家改了」 */
  baseMissing: boolean
  /** 預設從 from 到 to 有沒有改過（版號不同） */
  defaultsChanged: boolean
  rows: CompareRow[]
  counts: Record<CompareStatus, number> & { conflict: number; open: number }
  /** 套用新預設、保留我的之後的提示詞組（深拷貝；原物件不動） */
  merged: Promptset
  /** 還沒選的衝突（merged 保留了玩家的） */
  open: CompareRow[]
}

interface Atom {
  key: string
  group: CompareGroup
  kind: CompareKind
  label: string
  task?: string
  section?: string
  base: unknown
  theirs: unknown
  mine: unknown
  show?: (v: unknown) => string | undefined
  /** 把玩家的這一格拿掉（跟著新預設）；玩家沒有可拿的就不用寫 */
  clear?: (s: Promptset) => void
  playerOff?: true
}

const same = sameJson
const empty = (v: unknown): boolean => v === undefined || v === ''

const showValue = (v: unknown): string | undefined => (v === undefined ? undefined : typeof v === 'string' ? v : JSON.stringify(v))

function pruneTask(set: Promptset, key: string): void {
  const t = set.tasks[key]
  if (t && t.rules.diff.length === 0 && t.pre === undefined && t.post === undefined && t.recipe === undefined && t.retries === undefined && t.lore === undefined) delete set.tasks[key]
}

const union = <T>(...lists: ReadonlyArray<Iterable<T>>): T[] => [...new Set(lists.flatMap((l) => [...l]))]

const STYLE_FIELDS = ['name', 'text', 'on', 'applies', 'adult'] as const
const STYLE_FIELD_LABEL: Record<(typeof STYLE_FIELDS)[number], string> = { name: '名字', text: '內容', on: '開關', applies: '套用到', adult: '成人向' }

const styleField = (s: Partial<PromptStyle> | undefined, f: (typeof STYLE_FIELDS)[number]): unknown => (f === 'adult' ? (s?.adult === true ? true : undefined) : s?.[f])

const cleanShow = (v: unknown): string | undefined => {
  const t = v as { mode?: string; on?: boolean } | undefined
  return t ? `${t.mode === 'strip' ? '整段剝掉' : '只剝標籤'}${t.on === false ? '（停用）' : ''}` : undefined
}
const cleanOf = (list: readonly CleanTag[] | undefined, tag: string): { mode: string; on: boolean } | undefined => {
  const t = list?.find((x) => x.tag === tag)
  return t ? { mode: t.mode, on: t.on } : undefined
}

/** 比一份提示詞組（見檔頭）。resolve：衝突列的 key → 選哪邊；沒給的衝突保留玩家的、列進 open。 */
export function comparePrompts(ctx: Pick<PromptsCtx, 'defaults' | 'defaultsAt'>, set: Promptset, resolve: Readonly<Record<string, 'mine' | 'theirs'>> = {}): PromptCompare {
  const N: PromptDefaults = ctx.defaults
  const found = set.basedOn ? ctx.defaultsAt(set.basedOn) : null
  const B: PromptDefaults = found ?? N
  const baseMissing = found === null
  const atoms: Atom[] = []
  const finishers: Array<(s: Promptset) => void> = []
  const push = (a: Atom): void => {
    if (empty(a.base) && empty(a.theirs) && empty(a.mine)) return
    atoms.push(a)
  }

  // ---- 任務的段落、前段與後段、任務自己的硬規則文字
  const taskKeys = union(Object.keys(N.tasks), Object.keys(B.tasks), Object.keys(set.tasks))
  for (const k of taskKeys) {
    const diff = set.tasks[k]?.rules.diff ?? []
    const sections = union(Object.keys(N.tasks[k]?.sections ?? {}), Object.keys(B.tasks[k]?.sections ?? {}), diff.map((d) => d.at))
    for (const s of sections) {
      const base = B.tasks[k]?.sections[s]
      const mineDiff = [...diff].reverse().find((d) => d.at === s)
      push({
        key: `tasks.${k}.section.${s}`, group: 'section', kind: 'section', label: `${k}／${s}`, task: k, section: s,
        base, theirs: N.tasks[k]?.sections[s], mine: mineDiff ? mineDiff.replace : base,
        clear: (m) => {
          const t = m.tasks[k]
          if (!t) return
          t.rules.diff = t.rules.diff.filter((d) => d.at !== s)
          pruneTask(m, k)
        },
      })
    }
    for (const f of ['pre', 'post'] as const) {
      const base = B.tasks[k]?.[f]
      push({
        key: `tasks.${k}.${f}`, group: 'custom', kind: f === 'pre' ? 'task_pre' : 'task_post', label: `${k}／${f === 'pre' ? '前段自訂' : '後段自訂'}`, task: k,
        base, theirs: N.tasks[k]?.[f], mine: set.tasks[k]?.[f] ?? base,
        clear: (m) => {
          const t = m.tasks[k]
          if (!t) return
          delete t[f]
          pruneTask(m, k)
        },
      })
    }
    for (const h of HARD_IDS) {
      const base = B.tasks[k]?.hard[h]
      push({ key: `tasks.${k}.hard.${h}`, group: 'hard', kind: 'task_hard', label: `${k}／${h}`, task: k, base, theirs: N.tasks[k]?.hard[h], mine: base })
    }
  }

  // ---- 硬規則與內容界線（玩家只能開關；文字只有預設會改）
  for (const h of HARD_IDS) {
    const base = B.hard[h]
    push({
      key: `hard.${h}`, group: 'hard', kind: 'hard', label: h, base, theirs: N.hard[h], mine: base,
      ...(set.hard[h as keyof Promptset['hard']] === false ? { playerOff: true as const } : {}),
    })
  }
  for (const tag of union(Object.keys(N.limits), Object.keys(B.limits))) {
    push({ key: `limits.${tag}`, group: 'hard', kind: 'limit', label: `內容界線／${tag}`, base: B.limits[tag], theirs: N.limits[tag], mine: B.limits[tag] })
  }

  // ---- 共用區塊、變數的預設值
  for (const k of union(Object.keys(N.shared), Object.keys(B.shared), Object.keys(set.shared))) {
    push({
      key: `shared.${k}`, group: 'shared', kind: 'shared', label: `共用區塊／${k}`, base: B.shared[k], theirs: N.shared[k], mine: set.shared[k] ?? B.shared[k],
      clear: (m) => { delete m.shared[k] },
    })
  }
  for (const k of union(Object.keys(N.vars), Object.keys(B.vars), Object.keys(set.vars))) {
    push({
      key: `vars.${k}`, group: 'shared', kind: 'var', label: `變數／${k}`, base: B.vars[k], theirs: N.vars[k], mine: set.vars[k] ?? B.vars[k],
      clear: (m) => { delete m.vars[k] },
    })
  }

  // ---- 文風（一種一個欄位一列；提示詞組寫的是「蓋過那一欄」）
  const styleIds = union(N.styles.map((s) => s.id), B.styles.map((s) => s.id), set.styles.map((s) => s.id))
  for (const id of styleIds) {
    const b = B.styles.find((s) => s.id === id), n = N.styles.find((s) => s.id === id), o = set.styles.find((s) => s.id === id)
    const name = o?.name ?? n?.name ?? b?.name ?? id
    for (const f of STYLE_FIELDS) {
      const base = styleField(b, f)
      const written = o?.[f] // 提示詞組寫了這一欄（成人向寫 false 是「不是成人向」）
      push({
        key: `styles.${id}.${f}`, group: 'style', kind: 'style', label: `${name}／${STYLE_FIELD_LABEL[f]}`, section: id,
        base, theirs: styleField(n, f), mine: written !== undefined ? styleField(o, f) : base,
        clear: (m) => {
          const e = m.styles.find((s) => s.id === id)
          if (e) delete (e as Record<string, unknown>)[f]
        },
      })
    }
  }

  // ---- 自訂條目與正則（玩家自己的；預設裡沒有）
  for (const c of set.custom) {
    push({ key: `custom.${c.id}`, group: 'custom', kind: 'custom', label: `自訂／${c.name}`, base: undefined, theirs: undefined, mine: c, show: (v) => (v === undefined ? undefined : c.text) })
  }
  const effective: RegexRule[] = effectiveRegex(set.regex)
  for (const b of BUILTIN_REGEX) {
    const mine = effective.find((r) => r.builtin === b.builtin)
    push({ key: `regex.${b.id}`, group: 'regex', kind: 'regex', label: `正則／${b.name ?? b.id}`, base: b.on, theirs: b.on, mine: mine?.on ?? b.on, show: (v) => (v === false ? '停用' : '啟用') })
  }
  for (const r of set.regex.filter((x) => !x.builtin)) {
    push({
      key: `regex.${r.id}`, group: 'regex', kind: 'regex', label: `正則／${r.name ?? r.id}`, base: undefined, theirs: undefined, mine: r,
      show: (v) => (v === undefined ? undefined : `/${r.find}/${r.flags ?? ''} → ${r.replace}${r.on ? '' : '（停用）'}`),
    })
  }

  // ---- 輸出清理（一個標籤一列；提示詞組寫了就是整份清單）
  for (const tag of union(N.clean.map((t) => t.tag), B.clean.map((t) => t.tag), (set.clean ?? []).map((t) => t.tag))) {
    const base = cleanOf(B.clean, tag)
    push({
      key: `clean.${tag}`, group: 'clean', kind: 'clean', label: `清理／${tag}`, base, theirs: cleanOf(N.clean, tag), mine: set.clean ? cleanOf(set.clean, tag) : base, show: cleanShow,
      clear: (m) => {
        if (!m.clean) return
        const to = N.clean.find((t) => t.tag === tag)
        const i = m.clean.findIndex((t) => t.tag === tag)
        if (to) {
          if (i >= 0) m.clean[i] = { ...to }
          else m.clean.push({ ...to })
        } else if (i >= 0) m.clean.splice(i, 1)
      },
    })
  }
  finishers.push((m) => {
    if (m.clean && same(m.clean, N.clean)) delete m.clean
  })

  // ---- 分類、合併
  const merged = clone(set)
  const rows: CompareRow[] = atoms.map((a): CompareRow => {
    const pChanged = !same(a.mine, a.base), nChanged = !same(a.theirs, a.base)
    const status: CompareStatus = !pChanged && !nChanged ? 'unchanged' : pChanged && !nChanged ? 'player' : !pChanged && nChanged ? 'default' : 'both'
    const conflict = status === 'both' && !same(a.mine, a.theirs)
    const pick = resolve[a.key]
    const resolution: CompareResolution = conflict ? (pick ?? 'open') : status === 'default' ? 'theirs' : status === 'unchanged' ? 'none' : 'mine'
    if (resolution === 'theirs') a.clear?.(merged)
    const show = a.show ?? showValue
    const base = show(a.base), theirs = show(a.theirs), mine = show(a.mine)
    return {
      key: a.key, group: a.group, kind: a.kind, label: a.label, ...(a.task !== undefined ? { task: a.task } : {}), ...(a.section !== undefined ? { section: a.section } : {}),
      status, conflict, ...(base !== undefined ? { base } : {}), ...(theirs !== undefined ? { theirs } : {}), ...(mine !== undefined ? { mine } : {}), resolution,
      ...(a.playerOff ? { playerOff: true as const } : {}),
    }
  })
  for (const f of finishers) f(merged)
  const open = rows.filter((r) => r.resolution === 'open')
  if (open.length === 0) merged.basedOn = `defaults@${N.version}`
  const counts = { unchanged: 0, player: 0, default: 0, both: 0, conflict: 0, open: open.length }
  for (const r of rows) {
    counts[r.status]++
    if (r.conflict) counts.conflict++
  }
  const from = found ? found.version : null
  return { from, to: N.version, baseMissing, defaultsChanged: from !== null && from !== N.version, rows, counts, merged, open }
}

/** 改過的列（不含沒改的）。 */
export const changedRows = (c: PromptCompare): CompareRow[] => c.rows.filter((r) => r.status !== 'unchanged')

/** 照畫面的分組排好（任務的段落、硬規則……）。 */
export function rowsByGroup(c: PromptCompare, onlyChanged = true): Array<{ group: CompareGroup; label: string; rows: CompareRow[] }> {
  const order = Object.keys(COMPARE_GROUP_LABEL) as CompareGroup[]
  return order
    .map((group) => ({ group, label: COMPARE_GROUP_LABEL[group], rows: c.rows.filter((r) => r.group === group && (!onlyChanged || r.status !== 'unchanged')) }))
    .filter((g) => g.rows.length > 0)
}

/**
 * 「套用新預設、保留我的」：同 comparePrompts，只回合併的部分。applied 是換成新預設的列、open 是還沒選的衝突（merged 保留了玩家的，basedOn 不動）。
 */
export function mergeNewDefaults(
  ctx: Pick<PromptsCtx, 'defaults' | 'defaultsAt'>, set: Promptset, resolve: Readonly<Record<string, 'mine' | 'theirs'>> = {},
): { set: Promptset; applied: CompareRow[]; open: CompareRow[]; basedOn: string | undefined } {
  const c = comparePrompts(ctx, set, resolve)
  return { set: c.merged, applied: c.rows.filter((r) => r.resolution === 'theirs'), open: c.open, basedOn: c.merged.basedOn }
}
