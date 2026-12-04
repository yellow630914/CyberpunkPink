// L6 功能 live 的 AI 接縫（M5-ai-media；dev/adr/0020 第十一節；MEDIA 1.2 節的「目標的說法、彈幕」、1.3 節的「自訂輸入」；AI_TASKS 3.11、4.5 節）。
// 一個判讀、兩個文字槽，全都只「宣告」：AI 只挑清單裡的值、只換字，不改任何數字（核心與外殼各擋一層）。
//   判讀  live_plan   玩家寫的一段話 → 標籤（0～2 個）與表演方向（三種加「不特別」）。入口不變：介面拿結果交給 planOfPicks，當 slotStart 的 plan。
//                     數字照方向查表（directionMods），天生夾在 ±custom.check 檢定、±custom.heat 熱度以內，AI 不給數字。
//   文字槽  stream_goal  開播的報告（live.go）帶代辦：每個目標一句說法（句數剛好等於這一場的目標數：limits 是照狀態算的函式），換掉 GoalRow.text；目標的 id、種類、數字、次數都不在可以寫的欄位裡。
//           stream_chat  有亮點的那一份報告的一批彈幕（0～5 句、每句 20 字以內）：寫進 session.chat（最近 15 句，只給畫面）。
//                        ref 是 <場>@<報告 id>。亮點是別的功能的報告（戰鬥、場景、副本）裡的事，report.before 的回答放不了 texts，
//                        所以由介面（外殼）在報告之後對 liveChatRefs(state) 呼叫 Game.fillTexts('stream_chat', refs)（回報裡寫了缺的介面）。
// 這兩個文字槽寫回去用一次 ext 變更整份換 state.ext.live（apply 是純函式：先讀出新的複本再改）。

import type { Change, GameState, Kernel } from '../../core'
import type { IntentOption } from '../../core'
import { CHAT_DONE_KEEP, CHAT_KEEP, EVENT_NAME, EXT, OWNER, isText, liveValue, readLive, templateById } from './model'
import { isAdultSession } from './camera'
import type { Session } from './model'
import { SLOT_DIRECTIONS, SLOT_DIRECTION_NAME, SLOT_MAX_TAGS, SLOT_TAGS, SLOT_TAG_NAME } from './slotrules'
import type { SlotDirection } from './slotrules'

export const PLAN_INTENT = 'live_plan'
export const GOAL_SLOT = 'stream_goal'
export const CHAT_SLOT = 'stream_chat'
/** 方向欄裡「不特別」的值（plan 不帶 direction） */
export const NO_DIRECTION = 'none'

/**
 * 目標的說法：每句的字數上限（工單沒寫，暫定 30）。句數要剛好等於這一場的目標數，否則整格不寫回：limits 是函式，照這一場的目標數算（[n, n]）；
 * GOAL_LINES_MAX 是找不到這一場時的備用上限（M5 收尾修正批以前的固定範圍 [1, 10]）。
 */
export const GOAL_LINE_MAX = 30
export const GOAL_LINES_MAX = 10
/** 彈幕：每批句數與每句字數（0～5 句、每句 20 字以內；這一次沒有亮點可以說的就是 0 句：M5 收尾修正批把下限從 1 放寬成 0）。 */
export const CHAT_LINES: [number, number] = [0, 5]
export const CHAT_LINE_MAX = 20

const TAG_HINT: Record<string, string> = {
  funny: '玩笑、梗、整人', gentle: '安慰、陪伴、輕聲細語', provoke: '嗆聲、爭議、引戰', tech: '技術、設備、教學', nostalgia: '懷舊、老東西、回憶', edge: '擦邊、曖昧、打擦邊球', late: '深夜、失眠、陪你熬夜',
}
const DIRECTION_HINT: Record<SlotDirection, string> = {
  steady: '穩穩地播，不冒險', bold: '敢衝敢賭、搏出位', niche: '挑冷門、小眾的題材',
}

const tagOptions = (): IntentOption[] => SLOT_TAGS.map((id) => ({ id, name: SLOT_TAG_NAME[id], hint: TAG_HINT[id] ?? '' }))
const directionOptions = (): IntentOption[] => [
  ...SLOT_DIRECTIONS.map((id) => ({ id, name: SLOT_DIRECTION_NAME[id], hint: DIRECTION_HINT[id] })),
  { id: NO_DIRECTION, name: '不特別', hint: '沒有特別的方向' },
]

/** 判讀的結果換成 slotStart 的 plan（方向「不特別」不帶 direction）。不合格式的值丟掉（判讀已經驗過，這裡只是保險）。 */
export function planOfPicks(picks: Record<string, string[]> | undefined): { tags: string[]; direction?: string } {
  const tags = (picks?.tags ?? []).filter((t) => (SLOT_TAGS as readonly string[]).includes(t)).slice(0, SLOT_MAX_TAGS)
  const dir = (picks?.direction ?? [])[0]
  return { tags: [...new Set(tags)], ...(typeof dir === 'string' && (SLOT_DIRECTIONS as readonly string[]).includes(dir) ? { direction: dir } : {}) }
}

const nameOf = (state: GameState, id: string | null | undefined): string | null => (id && state.actors[id] ? state.actors[id]!.name : null)

/** 這一場可以出現的名字：主角與隊伍。 */
function namesFor(state: GameState): string[] {
  const out = [nameOf(state, state.pc), ...state.party.map((id) => nameOf(state, id))]
  return [...new Set(out.filter((n): n is string => typeof n === 'string' && n !== ''))]
}

const adultOf = (k: Kernel, s: Session): boolean => isAdultSession(s) || templateById(k, s.template)?.scope === 'adult'

/** 還沒補彈幕的亮點批次（ref，最近的最多 limit 個）：介面在報告之後交給 Game.fillTexts('stream_chat', …)。沒在直播、時段直播（沒有報告的亮點）是空的。 */
export function liveChatRefs(state: GameState, limit = 3): string[] {
  const s = readLive(state).session
  if (!s) return []
  const done = new Set(s.chat_done ?? [])
  const seen: string[] = []
  for (const h of s.highlights) if (isText(h.report) && !done.has(h.report) && !seen.includes(h.report)) seen.push(h.report)
  return seen.slice(-limit).map((r) => `${s.id}@${r}`)
}

export function installAi(k: Kernel): void {
  k.intents.define({
    id: PLAN_INTENT, owner: OWNER, name: '開播的判讀', describe: '把玩家寫的一段直播描述判成直播的標籤（最多兩個）與表演的方向。只挑清單裡的，沒有特別的就選「不特別」。',
    fields: () => ({
      tags: { name: '標籤', from: tagOptions(), min: 0, max: SLOT_MAX_TAGS },
      direction: { name: '表演的方向', from: directionOptions(), min: 1, max: 1 },
    }),
    fallback: () => ({ tags: [], direction: [NO_DIRECTION] }),
  })

  k.texts.define({
    id: GOAL_SLOT, owner: OWNER, name: '直播目標的說法', describe: '替一場直播的每一個直播目標各寫一句給觀眾看的說法（照順序、一個目標一句；意思要和原本的目標一樣，不要加新的條件）。',
    // 句數 = 這一場的目標數（直播的目標開播時就定了）；找不到這一場（input 也會回 null）給備用的範圍
    limits: (state, ref) => {
      const s = readLive(state).session
      const n = s && s.id === ref && s.goals.length > 0 ? s.goals.length : null
      return { goals: { max: GOAL_LINE_MAX, lines: n === null ? [1, GOAL_LINES_MAX] : [n, n] } }
    },
    input(state, ref) {
      const s = readLive(state).session
      if (!s || s.id !== ref || s.goals.length === 0) return null
      return { context: { 直播: templateById(k, s.template)?.name ?? s.template, 目標的數量: s.goals.length, 原本的說法: s.goals.map((g) => g.text) }, names: namesFor(state) }
    },
    adult: (state, ref) => { const s = readLive(state).session; return !!s && s.id === ref && adultOf(k, s) },
    apply(state, ref, out) {
      const l = readLive(state)
      const s = l.session
      const lines = out.goals as string[]
      if (!s || s.id !== ref || !Array.isArray(lines) || lines.length !== s.goals.length) return []
      s.goals = s.goals.map((g, i) => ({ ...g, text: lines[i]! }))
      return [{ op: 'ext', key: EXT, value: liveValue(l) } as Change]
    },
  })

  k.texts.define({
    id: CHAT_SLOT, owner: OWNER, name: '彈幕', describe: '替直播間寫一批觀眾的彈幕：短短一句、像真的觀眾在說話，只能提到 context 裡有的事。',
    limits: { lines: { max: CHAT_LINE_MAX, lines: CHAT_LINES } },
    input(state, ref) {
      const at = ref.indexOf('@')
      const s = readLive(state).session
      if (at < 0 || !s || s.id !== ref.slice(0, at)) return null
      const report = ref.slice(at + 1)
      const hits = s.highlights.filter((h) => h.report === report)
      if (hits.length === 0) return null
      const rep = state.reports.find((r) => r.id === report)
      const slot = s.mode === 'slot' ? { 標籤: (s.plan?.tags ?? []).map((t) => SLOT_TAG_NAME[t as keyof typeof SLOT_TAG_NAME] ?? t) } : {}
      return {
        context: {
          直播: templateById(k, s.template)?.name ?? s.template,
          亮點: hits.map((h) => (EVENT_NAME[h.event as keyof typeof EVENT_NAME] ?? '亮點')),
          ...(rep ? { 剛剛發生的事: rep.outcome.summary } : {}), ...slot,
        },
        names: namesFor(state),
      }
    },
    adult: (state, ref) => { const s = readLive(state).session; return !!s && s.id === ref.split('@')[0] && adultOf(k, s) },
    apply(state, ref, out) {
      const at = ref.indexOf('@')
      const l = readLive(state)
      const s = l.session
      const lines = out.lines as string[]
      if (at < 0 || !s || s.id !== ref.slice(0, at) || !Array.isArray(lines)) return []
      s.chat = [...(s.chat ?? []), ...lines].slice(-CHAT_KEEP)
      s.chat_done = [...(s.chat_done ?? []), ref.slice(at + 1)].slice(-CHAT_DONE_KEEP)
      return [{ op: 'ext', key: EXT, value: liveValue(l) } as Change]
    },
  })
}
