// L3 狀態核心：指南的紀錄（UI 3.6 節；M7-engine-followups 第二輪第 1 項；dev/adr/0030 第一節）。
//
// 指南是「第一次碰到一個系統時收進備忘錄」的說明卡。內容（標題、頁、分類）現在在介面的資料（docs/content/GUIDES.md 產生的），
// 引擎只記這一局收過哪幾張（got）、打開看過哪幾張（seen），記在存檔裡（state.guides，選填、不升存檔版本）。
// 只經由變更 guide 改（外殼的 Game.markGuide 用一份 system 報告 guide.mark 提交：不算回合、不進回退步數、不推進亂數）；
// 撤退與戰敗重來（rewind）、回退步數（undo）都保留指南的紀錄：那是玩家學到的東西，不是這一局的經歷。
// 讀的人一律經 guideLog（壞掉的當空的）。

import type { Change, GameState } from '../types'
import { isRecord } from '../util/sanitize'
import type { ChangeRegistry } from './changes'

/** 指南的 id：小寫英文開頭，小寫英數與底線，1～64 字（例：g_check）。 */
export const GUIDE_ID_RE = /^[a-z][a-z0-9_]{0,63}$/
/** 一局最多記幾張（防壞資料灌爆存檔；設計書的指南是 55 張） */
export const GUIDE_MAX = 500

export type GuideMark = 'got' | 'seen'

/** 指南的紀錄：收過的（照收的順序）、看過的（照看的順序；看過的一定也收過）。 */
export interface GuideLog {
  got: string[]
  seen: string[]
}

export interface GuideChange extends Change {
  op: 'guide'
  id: string
  mark: GuideMark
}

/** 變更 guide 的報告 action（外殼的 Game.markGuide 提交的那一份 system 報告）。 */
export const GUIDE_ACTION = 'guide.mark'

/**
 * state.guides 的唯讀版（回傳新物件）：沒有、不是物件的當空的；不合格的 id、重複的略過；看過的一定也算收過（補進 got 的最後）。
 */
export function guideLog(state: Pick<GameState, 'guides'>): GuideLog {
  const raw = state.guides as unknown
  const pick = (v: unknown): string[] => {
    if (!Array.isArray(v)) return []
    const out: string[] = []
    for (const x of v) if (typeof x === 'string' && GUIDE_ID_RE.test(x) && !out.includes(x) && out.length < GUIDE_MAX) out.push(x)
    return out
  }
  if (!isRecord(raw)) return { got: [], seen: [] }
  const got = pick(raw.got)
  const seen = pick(raw.seen)
  for (const id of seen) if (!got.includes(id) && got.length < GUIDE_MAX) got.push(id)
  return { got, seen: seen.filter((id) => got.includes(id)) }
}

/** 這一則記上去會不會改到紀錄（id 合格、還沒記過、沒滿）。 */
export function guideWouldChange(log: GuideLog, id: string, mark: GuideMark): boolean {
  if (typeof id !== 'string' || !GUIDE_ID_RE.test(id)) return false
  if (mark === 'got') return !log.got.includes(id) && log.got.length < GUIDE_MAX
  return !log.seen.includes(id) && (log.got.includes(id) || log.got.length < GUIDE_MAX)
}

/** 把一則記進紀錄（回新物件；不改傳進來的）：seen 也補 got。 */
export function withGuide(log: GuideLog, id: string, mark: GuideMark): GuideLog {
  const got = [...log.got], seen = [...log.seen]
  if (!got.includes(id) && got.length < GUIDE_MAX) got.push(id)
  if (mark === 'seen' && got.includes(id) && !seen.includes(id)) seen.push(id)
  return { got, seen }
}

/** 變更 guide（核心註冊）：{ op: 'guide', id, mark: 'got' | 'seen' }；已經記過的照樣合法（不重複記）。 */
export function registerGuideChanges(changes: ChangeRegistry): void {
  changes.register<GuideChange>({
    op: 'guide', owner: 'core',
    validate: (_s, c) => [
      ...(typeof c.id === 'string' && GUIDE_ID_RE.test(c.id) ? [] : ['id 要是指南的 id（小寫英文開頭，小寫英數與底線）']),
      ...(c.mark === 'got' || c.mark === 'seen' ? [] : ['mark 要是 got 或 seen']),
    ],
    apply: (state, c) => { state.guides = withGuide(guideLog(state), c.id, c.mark) },
    describe: () => null,
  })
}

/**
 * 回到更早的狀態（rewind）時保留指南的紀錄：現在記著、那一份沒有的，各給一筆 guide 變更（先 got 再 seen，照現在的順序）。
 */
export function guideCarryChanges(current: Pick<GameState, 'guides'>, restored: Pick<GameState, 'guides'>): GuideChange[] {
  const now = guideLog(current), then = guideLog(restored)
  const out: GuideChange[] = []
  for (const id of now.got) if (!then.got.includes(id)) out.push({ op: 'guide', id, mark: 'got' })
  for (const id of now.seen) if (!then.seen.includes(id)) out.push({ op: 'guide', id, mark: 'seen' })
  return out
}
