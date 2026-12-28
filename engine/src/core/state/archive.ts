// L3 狀態核心：日誌的封存（ES；M7-log-memory；dev/adr/0034；GAME_DESIGN 第 9 節「日誌的封存」）。做法照 ElondiaRPG 的 stores/logArchive.ts。
//
// - 完整的報告只留最近 keep 則（設定「完整保留最近幾則日誌」，預設 200，50～5000）；可以封存的達到 ARCHIVE_BATCH（50）則時，一次全部整理成精簡的紀錄。
// - 精簡的紀錄（LogArchiveEntry）留時間、地點、簡述、玩家寫的那一句、AI 寫的正文與思考、用掉的 token；隊伍快照、拍子、變更拿掉。
// - 用量另外合計：封存的那幾則的 usage 加進 logArchive.usage，「日誌＋封存」的合計不會因為封存變少（logUsage）。
// - **不封存的**（archiveKeepIds；有疑慮的一律留整則）：最近 keep 則；每一種 action 最新的那一則（「最近一次的某某」的讀者：每週結算、
//   進副本、開場景、進網內……）；前文（AI 看得到的過去）會讀的那幾則；進行中的戰鬥的每一步；功能用掛點 log.keep 說還要的；外殼另外給的
//   （還在寫正文、還有插圖工作、最新一條鏈的報告）。整理本身只在沒有活動、沒有戰鬥、沒有鏈在跑的時候做（外殼的 Game.archiveLog）。
// - 整份換狀態（回退、重試最新一樓、回到快照）時，現在的封存跟著走（carryArchive）：快照與回退那一份裡已經封存的報告拿掉，
//   這之後才發生、又已經封存的：回退是撤銷了（拿掉那一筆封存），回到快照是被收回的經歷（標 retracted）。
// - 快照（state.snapshots 的 raw）裡的報告不重寫：回去時照上面一條拿掉。
// - 寫好的封存不再改（v0.1.7 E-13）：每一次都是整份換新的，裡面沿用的筆是同一個物件；整份凍結、登記成共用（sealArchive → util/clone 的 shareFrozen），
//   複製整份狀態（提交、回退、畫面快照）時放同一份，不逐筆複製。想原地改會丟 TypeError。
// - 快照存成文字時封存只留「那一刻封存到第幾筆」（LogArchive.held；holdArchive）：封存只會往後加，前 held 筆就是那一刻的封存，回去時從現在的封存認回來。
// 純函式（archiveReports、carryArchive 直接改傳進來的狀態）；不用亂數、不看時鐘。

import type { GameState, LogArchive, LogArchiveEntry, Report, TokenTally } from '../types'
import { REPORT_KINDS } from '../types'
import { clone, isShared, shareFrozen } from '../util/clone'
import { isRecord } from '../util/sanitize'
import { isValidTime } from '../util/time'
import type { StateKernel } from './kernel'
import { guardHooks } from './commit'
import { addTokens, readTally, tokensEmpty, zeroTokens } from './tokens'

/** 完整保留最近幾則（預設、下限、上限；ElondiaRPG SAVES 第 6 節）。 */
export const LOG_KEEP_DEFAULT = 200
export const LOG_KEEP_MIN = 50
export const LOG_KEEP_MAX = 5000
/** 可以封存的累積到這麼多則才整理一次（不必每走一步都整理）。 */
export const ARCHIVE_BATCH = 50
/**
 * 前文會讀到的報告最多幾則：寫正文的注入配方 continuity 最多 RECIPE_MAX_COUNT（shell/ai/recipe.ts，50）行、酒館模式的對話紀錄
 * ST_HISTORY_FLOORS（shell/ai/stchat.ts，5）樓。核心不 import 外殼，所以寫成常數，測試對照那兩個（不變式 2054）。
 */
export const LOG_CONTEXT_KEEP = 50

export { addTokens, readTally, tokensEmpty, zeroTokens } from './tokens'

/** 設定「完整保留最近幾則」：整數夾在 50～5000；不是有限的數字回預設 200。小數四捨五入。 */
export function logKeepOf(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return LOG_KEEP_DEFAULT
  return Math.max(LOG_KEEP_MIN, Math.min(LOG_KEEP_MAX, Math.round(raw)))
}

/** state.logArchive 的格式問題（讀檔的結構檢查用）。沒問題是空陣列。 */
export function logArchiveProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['logArchive：要是 { entries, usage }']
  const p: string[] = []
  if (!Array.isArray(v.entries)) p.push('logArchive.entries：要是一個陣列')
  else {
    const seen = new Set<string>()
    v.entries.forEach((e, i) => {
      const bad = entryProblems(e)
      if (bad) p.push(`logArchive.entries.${i}：${bad}`)
      else if (seen.has((e as LogArchiveEntry).id)) p.push(`logArchive.entries.${i}：id 重複`)
      else seen.add((e as LogArchiveEntry).id)
    })
  }
  if (readTally(v.usage) === null) p.push('logArchive.usage：四種用量要是 0 以上的整數')
  return p.slice(0, 5)
}

function entryProblems(e: unknown): string | null {
  if (!isRecord(e)) return '要是一個物件'
  if (typeof e.id !== 'string' || !e.id) return '要有 id'
  if (typeof e.kind !== 'string' || !(REPORT_KINDS as readonly string[]).includes(e.kind)) return 'kind 不是報告的種類'
  if (!isRecord(e.time) || !isValidTime(e.time.start) || !isValidTime(e.time.end)) return 'time 要有合法的 start 與 end'
  if (!isRecord(e.location)) return 'location 要是一個物件'
  if (typeof e.summary !== 'string') return 'summary 要是文字'
  for (const k of ['action', 'input', 'chain', 'text'] as const) if (e[k] !== undefined && typeof e[k] !== 'string') return `${k} 要是文字`
  if (e.unchecked !== undefined && !(Array.isArray(e.unchecked) && e.unchecked.every((x) => typeof x === 'string'))) return 'unchecked 要是文字的陣列'
  if (e.covers !== undefined && !(Array.isArray(e.covers) && e.covers.every((x) => typeof x === 'string'))) return 'covers 要是報告 id 的陣列'
  if (e.thinking !== undefined && !(isRecord(e.thinking) && Object.entries(e.thinking).every(([k, x]) => (k === 'judge' || k === 'text') && typeof x === 'string'))) return 'thinking 只能有 judge、text 兩個字串'
  if (e.usage !== undefined && readTally(e.usage) === null) return 'usage 的四種用量要是 0 以上的整數'
  if (e.adult !== undefined && e.adult !== true) return 'adult 只能是 true'
  if (e.retracted !== undefined && e.retracted !== true) return 'retracted 只能是 true'
  return null
}

/** 封存寫進狀態之前收成唯讀的共用份（見檔頭）。 */
export function sealArchive(a: LogArchive): LogArchive {
  return shareFrozen(a)
}

/**
 * state.logArchive 的唯讀版：壞掉、沒有的當空的；不合格的筆略過。回傳的物件與陣列是新的，裡面的筆不可以改
 * （凍結過的封存直接用同一筆，不再逐筆驗、逐筆複製；還沒凍結的照舊驗過、複製）。
 */
export function logArchiveOf(state: Pick<GameState, 'logArchive'>): LogArchive {
  const raw = (state as { logArchive?: unknown }).logArchive
  if (!isRecord(raw)) return { entries: [], usage: zeroTokens() }
  if (isShared(raw)) {
    const a = raw as unknown as LogArchive
    return { entries: [...a.entries], usage: { ...a.usage } }
  }
  const entries = Array.isArray(raw.entries) ? raw.entries.filter((e) => entryProblems(e) === null) as LogArchiveEntry[] : []
  return { entries: clone(entries), usage: readTally(raw.usage) ?? zeroTokens() }
}

/** 一份報告整理成封存的一筆（原樣照抄，不篩選）。 */
export function archiveEntryOf(r: Report): LogArchiveEntry {
  const n = r.narration
  const text = typeof n?.text === 'string' && n.text !== '' ? n.text : undefined
  const thinking = n?.thinking && (typeof n.thinking.judge === 'string' || typeof n.thinking.text === 'string')
    ? { ...(typeof n.thinking.judge === 'string' ? { judge: n.thinking.judge } : {}), ...(typeof n.thinking.text === 'string' ? { text: n.thinking.text } : {}) }
    : undefined
  const usage = readTally(n?.usage)
  return {
    id: r.id, kind: r.kind, ...(r.action !== undefined ? { action: r.action } : {}), time: clone(r.time), location: clone(r.location),
    summary: typeof r.outcome?.summary === 'string' ? r.outcome.summary : '',
    ...(typeof r.input === 'string' && r.input !== '' ? { input: r.input } : {}),
    ...(typeof r.chain === 'string' && r.chain !== '' ? { chain: r.chain } : {}),
    ...(text !== undefined ? { text, ...(n?.unchecked?.length ? { unchecked: [...n.unchecked] } : {}), ...(n?.covers?.reports.length ? { covers: [...n.covers.reports] } : {}) } : {}),
    ...(thinking ? { thinking } : {}),
    ...(usage && !tokensEmpty(usage) ? { usage } : {}),
    ...(r.adult === true ? { adult: true as const } : {}),
    ...(r.retracted === true ? { retracted: true as const } : {}),
  }
}

const hasText = (r: Report): boolean => typeof r.narration?.text === 'string' && r.narration.text.trim() !== ''

/**
 * 核心的「不封存」規則（見檔頭）：回傳 id 的集合。keep 是設定的保留數（照 logKeepOf 夾過）。
 * 前文的三條照外殼的讀法（shell/ai/promptData.ts 的 continuity、shell/ai/stchat.ts 的 recentProse）：
 * 沒被收回、不是 system、摘要不是空的最新 LOG_CONTEXT_KEEP 則（continuity 的「之後」）；其中最新一則有正文的（continuity 的「上一段的結尾」）；
 * 沒被收回、有正文的最新 LOG_CONTEXT_KEEP 則（酒館模式的對話紀錄）。
 */
export function archiveKeepIds(state: Pick<GameState, 'reports' | 'battle'>, keep: number): Set<string> {
  const reports = state.reports
  const ids = new Set<string>()
  const n = logKeepOf(keep)
  for (let i = Math.max(0, reports.length - n); i < reports.length; i++) ids.add(reports[i]!.id)
  const actions = new Set<string>()
  let after = 0, prose = 0, tail = false
  for (let i = reports.length - 1; i >= 0; i--) {
    const r = reports[i]!
    const action = r.action ?? ''
    if (!actions.has(action)) {
      actions.add(action)
      ids.add(r.id)
    }
    if (r.retracted) continue
    if (r.kind !== 'system') {
      if (after < LOG_CONTEXT_KEEP && typeof r.outcome?.summary === 'string' && r.outcome.summary !== '') {
        after++
        ids.add(r.id)
      }
      if (!tail && typeof r.narration?.text === 'string' && r.narration.text !== '') {
        tail = true
        ids.add(r.id)
      }
    }
    if (prose < LOG_CONTEXT_KEEP && hasText(r)) {
      prose++
      ids.add(r.id)
    }
  }
  for (const id of state.battle?.steps ?? []) ids.add(id)
  return ids
}

/** 掛點 log.keep 的回答（功能說「這幾則我還要讀」）：只收字串，其餘略過。唯讀。 */
export function logKeepAnswers(k: StateKernel, state: GameState): Set<string> {
  const out = new Set<string>()
  for (const { result } of guardHooks(k, state, 'log.keep', () => k.hooks.run('log.keep', { state }))) {
    if (!Array.isArray(result)) continue
    for (const id of result) if (typeof id === 'string' && id) out.add(id)
  }
  return out
}

export interface ArchiveOpts {
  /** 設定的保留數（照 logKeepOf 夾） */
  keep: number
  /** 另外不封存的報告 id（掛點 log.keep 的回答、外殼的執行期資訊） */
  protect?: Iterable<string>
}

/** 現在可以封存的報告（照舊到新）。不改狀態。 */
export function archiveCandidates(state: Pick<GameState, 'reports' | 'battle'>, opts: ArchiveOpts): Report[] {
  if (state.reports.length - logKeepOf(opts.keep) < ARCHIVE_BATCH) return []
  const keep = archiveKeepIds(state, opts.keep)
  for (const id of opts.protect ?? []) keep.add(id)
  return state.reports.filter((r) => !keep.has(r.id))
}

/**
 * 整理一次：可以封存的達到 ARCHIVE_BATCH 則時全部整理成精簡的紀錄（接在封存的最後），它們的 usage 加進封存的合計。
 * 回傳封存了幾則（沒整理是 0）。直接改 state（reports 與 logArchive）；其餘不動。
 */
export function archiveReports(state: GameState, opts: ArchiveOpts): number {
  const list = archiveCandidates(state, opts)
  if (list.length < ARCHIVE_BATCH) return 0
  const gone = new Set(list.map((r) => r.id))
  const archive = logArchiveOf(state)
  let usage = archive.usage
  for (const r of list) {
    const e = archiveEntryOf(r)
    archive.entries.push(e)
    if (e.usage) usage = addTokens(usage, e.usage)
  }
  state.reports = state.reports.filter((r) => !gone.has(r.id))
  state.logArchive = sealArchive({ entries: archive.entries, usage })
  return list.length
}

/**
 * 整份換狀態時保留現在的封存（回退步數、重試最新一樓用 undo；回到快照用 rewind）。直接改 next（reports 與 logArchive）。
 * - next 裡已經在 current 封存了的報告拿掉（next 的報告因此仍是 current 的報告的開頭一段，位置對得上）。
 * - current 封存了、next 裡沒有、next 的封存也沒有的那幾筆，是 next 那一刻之後才發生的：undo 是撤銷了，拿掉；rewind 是被收回的經歷，標 retracted
 *   （和沒封存的報告一樣：回退拿掉、回到快照標收回）。
 * - 封存的用量合計：next 原本的，加上搬進來的那幾筆（從 next 的報告拿掉的、標收回留下的）的 usage。所以 logUsage(next).total 和換之前一樣（不變式 2053）。
 */
export function carryArchive(current: Pick<GameState, 'logArchive'>, next: GameState, mode: 'undo' | 'rewind'): void {
  const cur = logArchiveOf(current)
  const was = logArchiveOf(next)
  // 快照只記「那一刻封存到第幾筆」的（holdArchive）：封存只往後加，前 held 筆就是它那一刻的封存
  const held = heldOf(next)
  const wasIds = new Set((held === null ? was.entries : cur.entries.slice(0, held)).map((e) => e.id))
  const inNext = new Set(next.reports.map((r) => r.id))
  const archived = new Set(cur.entries.map((e) => e.id))
  const entries: LogArchiveEntry[] = []
  let usage = was.usage
  for (const e of cur.entries) {
    const kept = wasIds.has(e.id) ? e : inNext.has(e.id) ? e : mode === 'rewind' ? { ...e, retracted: true as const } : null
    if (!kept) continue
    entries.push(kept)
    if (!wasIds.has(e.id) && kept.usage) usage = addTokens(usage, kept.usage)
  }
  if (next.reports.some((r) => archived.has(r.id))) next.reports = next.reports.filter((r) => !archived.has(r.id))
  next.logArchive = sealArchive({ entries, usage })
}

/** 快照的封存記的筆數（LogArchive.held）；整份帶著的（舊存檔裡的快照、回退那一份）是 null。 */
function heldOf(state: Pick<GameState, 'logArchive'>): number | null {
  const held = (state.logArchive as { held?: unknown } | undefined)?.held
  return typeof held === 'number' && Number.isSafeInteger(held) && held > 0 ? held : null
}

/**
 * 快照存成文字時用的封存：不帶每一筆，只記那一刻封存到第幾筆與合計（carryArchive 回去時認回來）。沒有封存過的原樣。
 * 委託中同時留著入口、階段、開打前幾份快照，每份都抄一次整份封存會讓存檔大好幾倍。
 */
export function holdArchive(state: Pick<GameState, 'logArchive'>): LogArchive {
  const { entries, usage } = logArchiveOf(state)
  return entries.length > 0 ? { entries: [], usage, held: entries.length } : { entries, usage }
}

/** logUsage 的結果：日誌裡（還是完整的報告）的、封存的、兩個加起來。 */
export interface LogUsage {
  reports: TokenTally
  archived: TokenTally
  total: TokenTally
}

/** 本局的 token 合計（存檔裡記得到的：日誌的每一則與封存）。total 不會因為封存變少（不變式 2052）。 */
export function logUsage(state: Pick<GameState, 'reports' | 'logArchive'>): LogUsage {
  let reports = zeroTokens()
  for (const r of state.reports) if (r.narration?.usage) reports = addTokens(reports, r.narration.usage)
  const raw = (state as { logArchive?: unknown }).logArchive
  const archived = (isRecord(raw) ? readTally(raw.usage) : null) ?? zeroTokens()
  return { reports, archived, total: addTokens(reports, archived) }
}
