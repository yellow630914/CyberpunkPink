// L3 狀態核心：報告的地名（0im ②；dev/adr/0116；GAME_DESIGN 第 9 節 location）。
//
// 報告的 location 是草稿從 state.location 複製的：區、街區、設施（竄網時另有 subnet）。人在牆外的活動（暗礁、沉船帶、深海、群落）或委託的現實副本裡時，
// state.location 還是走進去之前的接入點或店（例：內海・鯨落・蚌殼市的老攤、阿蓮雜貨），日誌每一則的地點就寫成那裡（使用者 2026-12-11：牆外寫牆外地名）。
// 這裡問掛點 report.where（每個回答都收，取 rank 最大的）：管那件事的功能回答「這裡叫什麼」，提交時（commit.ts）寫進 report.location.label。
// district、block、facility、subnet 一個字都不動：任務的「走進」、契約的禁區、共同記憶、居家的觸發點照舊用它們比。
// 一般的現實與一般的子網沒有人回答：報告和以前逐位元組相同。

import type { GameState, ReportDraft, ReportLocation } from '../types'
import { readGuard } from '../util/clone'
import { isRecord } from '../util/sanitize'
import { ChangeError } from './changes'
import type { HookBus, ReportWhereAnswer } from './hooks'

/** 一個回答的格式檢查：rank 是有限的數字、label 是文字的陣列；去掉頭尾空白、拿掉空的格子，全空回 null（當沒回答）。格式不對丟 ChangeError，點名是誰回的。 */
function answerOf(owner: string, v: unknown): ReportWhereAnswer | null {
  if (!isRecord(v) || typeof v.rank !== 'number' || !Number.isFinite(v.rank) || !Array.isArray(v.label) || !v.label.every((x) => typeof x === 'string')) {
    throw new ChangeError([`report.where（${owner}）回的格式不對：要是 { rank: 數字, label: 文字的陣列 }`])
  }
  const label = (v.label as string[]).map((x) => x.trim()).filter((x) => x !== '')
  return label.length > 0 ? { rank: v.rank, label } : null
}

/**
 * 問掛點 report.where，不替它把關（提交時 commit.ts 在 report.before 的同一個嚴格模式檢查裡呼叫）：rank 最大的回答的 label，同 rank 取先安裝的；沒有人回答是 null。
 */
export function pickReportLabel(k: { hooks: HookBus }, state: GameState, draft?: ReportDraft): string[] | null {
  if (k.hooks.owners('report.where').length === 0) return null
  let best: ReportWhereAnswer | null = null
  for (const { owner, result } of k.hooks.run('report.where', { state, ...(draft ? { draft } : {}) })) {
    const a = answerOf(owner, result)
    if (a && (!best || a.rank > best.rank)) best = a
  }
  return best ? [...best.label] : null
}

/**
 * 現在這一刻的地名（掛點 report.where；畫面與測試用：例 狀態列要和日誌寫同一個地方）：同 pickReportLabel，嚴格模式另外檢查處理函式沒有改狀態。
 * 沒有人回答是 null（地點照 state.location 寫）。
 */
export function reportLabelOf(k: { hooks: HookBus; strict?: boolean }, state: GameState, draft?: ReportDraft): string[] | null {
  if (k.hooks.owners('report.where').length === 0) return null
  const changed = k.strict ? readGuard(state) : null
  const out = pickReportLabel(k, state, draft)
  const paths = changed?.() ?? []
  if (paths.length) throw new Error(`report.where 的掛鉤直接改了狀態：${paths.join('、')}`)
  return out
}

/**
 * location 換上這個 label（null 是拿掉 label）。回傳新的物件、不改傳進來的；本來就沒有 label、也不要加時回傳原本那一個（沒有人回答時報告逐位元組不變）。
 * 不是物件的 location 原樣回傳（壞草稿交給後面的檢查）。
 */
export function labeledLocation(loc: ReportLocation, label: string[] | null): ReportLocation {
  if (!isRecord(loc)) return loc
  if (label === null && !('label' in loc)) return loc
  const { label: _old, ...rest } = loc
  void _old
  return label === null ? rest : { ...rest, label: [...label] }
}
