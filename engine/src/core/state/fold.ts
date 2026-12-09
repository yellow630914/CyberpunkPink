// L3 狀態核心：一段活動結束時把每一步的報告收掉（FIX-scene-log；dev/adr/0082；dev/待修清單 0e）。
//
// 規格：成人場景、輿論戰和戰鬥一樣，進行中每一步照常提交（畫面看得到每一步），結束時日誌只留結束的那一份，
// 整場的經過接進它的 timeline，寫正文整場一次（PROMPTS 5.5 節 scene_turn、7.4 節第 2 點、11.1 節；AI_TASKS 3.6、3.9、3.11 節；UI.md 3.2 節）。
// 戰鬥照舊走 battle 變更的 fold（dev/adr/0011，步數記在 state.battle.steps）；別的活動用這裡的通用做法：
//   - 每一步的草稿帶 Report.fold = foldKey(種類, 活動的 id)；
//   - 結束的那一份不帶 fold，timeline 前面接 foldBeats(state, key)（收掉的那幾步的經過；功能可以只挑幾份），changes 帶 foldChange(key)；
//   - 套用 report.fold 時，state.reports 裡帶這個鍵的報告全部拿掉（套用時這一份還沒進 reports，所以不會收到自己）。
// 收進來的拍子（foldBeat）只留層、誰、字與轉折，tag 換成 FOLD_TAG、不帶 data 與 roll：聽報告 timeline 的功能（直播的事件、任務目標……）
// 在每一步已經聽過一次，結束那一份不會再算一次；畫面要分「整場的經過」和「結束這一步自己的拍子」看 tag。
// AI 關著時日誌顯示的戰報（PROMPTS 11.1 節）：foldDigest 把結束那一份的 timeline 整理成一行一拍，網內的拍子前面加「〔網〕」。
//
// 收掉的 id 找得到收它的那一份（待修 0af；dev/adr/0084）：提交時 commitReport 用 foldRefsOf 記下這一份收掉了哪幾份（Report.folded：id 與任務鏈），
// 別的地方存著的報告 id（媒體素材的 source.report、任務鏈的樓層對到的報告……）不改，查的時候經 resolveReport、resolveChainReport 找到結束那一份。
// 戰鬥（battle fold）與 report.fold 一樣記。
// 純函式；不用亂數、不看時鐘。

import type { Change, FoldedRef, GameState, Report, TimelineBeat, TokenTally } from '../types'
import { addTokens, readTally, tokensEmpty, zeroTokens } from './tokens'

/** 變更的種類：收掉帶同一個 fold 鍵的報告（coreChanges.ts 註冊）。 */
export const FOLD_OP = 'report.fold'
/** 收進結束那一份的拍子的 tag（原本的 tag 與 data 不留）。 */
export const FOLD_TAG = 'fold'
/** 收進來的拍子太多時留頭尾（和戰鬥的 TIMELINE_KEEP 同一組數字；core/battle/step.ts）。 */
export const FOLD_KEEP = { head: 60, tail: 140 }
/** AI 關著時的戰報裡，網內那幾拍前面的標記（PROMPTS 6.3、11.1 節；外殼 shell/ai/regex.ts 的 NET_MARK 是同一個字）。 */
export const NET_BEAT_MARK = '〔網〕'

/** 一段活動的 fold 鍵：種類（scene、opinion……）加活動的 id。 */
export function foldKey(kind: string, id: string): string {
  return `${kind}:${id}`
}

/** 現在還在日誌裡、帶這個鍵的報告（照時間順序）。 */
export function foldedOf(state: Pick<GameState, 'reports'>, key: string): Report[] {
  return state.reports.filter((r) => r.fold === key)
}

/** 一拍收進結束那一份的樣子：層、誰、字、轉折；tag 是 FOLD_TAG。 */
export function foldBeat(b: TimelineBeat): TimelineBeat {
  return { layer: b.layer, ...(b.actor !== undefined ? { actor: b.actor } : {}), text: b.text, ...(b.twist !== undefined ? { twist: b.twist } : {}), tag: FOLD_TAG }
}

/**
 * 結束那一份要接在前面的拍子：帶這個鍵的報告（only 給了就只挑它說要的）每一拍照順序收成 foldBeat，字是空的不收。
 * 超過 keep 的頭尾（預設 FOLD_KEEP）時中間換成一拍「（中間略過 n 拍）」。
 */
export function foldBeats(state: Pick<GameState, 'reports'>, key: string, o: { only?: (r: Report) => boolean; keep?: { head: number; tail: number } } = {}): TimelineBeat[] {
  const beats = foldedOf(state, key).filter((r) => (o.only ? o.only(r) : true)).flatMap((r) => r.timeline).filter((b) => b.text !== '').map(foldBeat)
  const { head, tail } = o.keep ?? FOLD_KEEP
  if (beats.length <= head + tail) return beats
  const skipped = beats.length - head - tail
  return [...beats.slice(0, head), { layer: beats[head]!.layer, text: `（中間略過 ${skipped} 拍）`, tag: FOLD_TAG }, ...beats.slice(-tail)]
}

/** 結束那一份帶的變更：收掉帶這個鍵的報告。 */
export function foldChange(key: string): Change {
  return { op: FOLD_OP, key }
}

/** 這一份是不是收掉了一段活動的結束（帶 report.fold，或戰鬥的 battle 變更帶 fold）。 */
export function isFoldEnd(r: Pick<Report, 'changes'>): boolean {
  return r.changes.some((c) => c.op === FOLD_OP || (c.op === 'battle' && c.fold === true))
}

/**
 * 一份報告收掉了哪幾份（待修 0af；dev/adr/0084）：before 的 reports 有、after 沒有的，照 before 的順序；每一份記 id 與任務鏈（有才有），
 * 它自己收過的（folded）攤平接在它後面（收掉一份結束的報告時，它收過的那幾份一樣找得到這一份）；同一個 id 只記一次。
 * commitReport 用「套用前」與「套用後」的狀態呼叫它（不必知道是哪一種變更收的：report.fold、戰鬥的 battle fold 都一樣）。沒收任何一份是 []。
 */
export function foldRefsOf(before: Pick<GameState, 'reports'>, after: Pick<GameState, 'reports'>): FoldedRef[] {
  if (after.reports.length >= before.reports.length && before.reports.every((r, i) => after.reports[i]?.id === r.id)) return []
  const kept = new Set(after.reports.map((r) => r.id))
  const out: FoldedRef[] = []
  const seen = new Set<string>()
  const add = (id: string, chain: unknown): void => {
    if (seen.has(id)) return
    seen.add(id)
    out.push({ id, ...(typeof chain === 'string' && chain !== '' ? { chain } : {}) })
  }
  for (const r of before.reports) {
    if (kept.has(r.id)) continue
    add(r.id, r.chain)
    for (const f of Array.isArray(r.folded) ? r.folded : []) if (f && typeof f.id === 'string' && f.id !== '') add(f.id, f.chain)
  }
  return out
}

/**
 * 收掉的那幾份用掉的 token 加起來（待修 #24；dev/adr/0087 第六節）：before 的 reports 有、after 沒有的，每一份的 narration.usage（它收過的已經併在它自己的 usage 裡，
 * 所以只加直接被收的這幾份，不會算兩次）。commitReport 把它併進收它的那一份，日誌與封存的合計（logUsage().total）因此不因收合變少（dev/adr/0034「合計不變」）。
 * 沒收任何一份、或收掉的都沒有用量是 null。
 */
export function foldedUsageOf(before: Pick<GameState, 'reports'>, after: Pick<GameState, 'reports'>): TokenTally | null {
  const kept = new Set(after.reports.map((r) => r.id))
  let sum = zeroTokens()
  for (const r of before.reports) if (!kept.has(r.id) && readTally(r.narration?.usage)) sum = addTokens(sum, r.narration!.usage)
  return tokensEmpty(sum) ? null : sum
}

/** 收掉這一份報告（id）的那一份（待修 0af）：還在 reports 裡、folded 有這個 id 的；沒有（沒被收、收它的那一份封存了、舊存檔沒記）是 undefined。 */
export function foldedInto(state: Pick<GameState, 'reports'>, id: string): Report | undefined {
  return state.reports.find((r) => Array.isArray(r.folded) && r.folded.some((f) => f?.id === id))
}

/**
 * 照 id 找報告（待修 0af）：還在 reports 裡就是它；被一段活動的結束收掉了，是收它的那一份；都找不到是 undefined。
 * 別的地方存著的報告 id（媒體素材的 source.report 指到戰鬥的最後一步……）一律經它找，不必在收的時候改那些 id。
 */
export function resolveReport(state: Pick<GameState, 'reports'>, id: string): Report | undefined {
  return state.reports.find((r) => r.id === id) ?? foldedInto(state, id)
}

/**
 * 照任務鏈找報告（待修 0af）：這一條鏈做出來的那一份（Report.chain 是它的第一份）；那一份被收掉了，是收它的那一份；都找不到是 undefined。
 * 任務鏈列（state.chains 的每一樓）要對到日誌的哪一則用它：一段活動每一步的鏈，收掉之後對到結束的那一則。
 */
export function resolveChainReport(state: Pick<GameState, 'reports'>, chain: string): Report | undefined {
  return state.reports.find((r) => r.chain === chain) ?? state.reports.find((r) => Array.isArray(r.folded) && r.folded.some((f) => f?.chain === chain))
}

/**
 * AI 關著時的戰報（PROMPTS 11.1 節；UI.md 3.2 節）：收掉一段活動的結束那一份，timeline 每一拍一行（空的不收），網內的拍子前面加 NET_BEAT_MARK。
 * 不是結束的那一份、或沒有任何一拍是 null。畫面在這一份沒有正文時顯示它。
 */
export function foldDigest(r: Pick<Report, 'changes' | 'timeline'>): string[] | null {
  if (!isFoldEnd(r)) return null
  const lines = r.timeline.filter((b) => b.text.trim() !== '').map((b) => (b.layer === 'net' ? `${NET_BEAT_MARK}${b.text}` : b.text))
  return lines.length > 0 ? lines : null
}
