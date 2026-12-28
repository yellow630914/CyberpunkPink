// L7 外殼：開場白（0cw；dev/adr/0095；AI_TASKS 3.25 節；使用者 2026-12-10「開局時連續跳出的好幾則日誌合成一份開場白，交給 AI 寫一段開場正文」）。
//
// 開局（Game.newGame 的 setup）提交的幾份報告——建角、出身帶來的夥伴進名冊、進門……——合成一份寫正文的請求（模式 opening）：
//   <report>   摘要是那幾份的摘要照順序接起來（joinSentences），timeline 是它們的拍照順序接起來；kind、outcome 是第一份（錨）的，action 是 opening；
//              people 是主角、每一份的 actor 與隊伍、每一份的對象（掛點 relate.cast）、掛點 narrate.opening 回的人（例：出身帶來的夥伴、出身線開頭差人來找你的那一位）；
//              出身帶來的夥伴不在主角這一處（屋裡）時多一欄 where：「現在在 …」（0i8 改成自然的位置描述）（0h9；whereabouts.ts 的 awayNote，照出沒表算，不改出沒規則）；
//              next 是 narrate.opening 回的「下一步才會遇到、還沒發生的事」（有才有；例：出門時會彈出的出身線開頭那一幕）。
//   <story>    narrate.opening 回的「玩家在畫面上讀過、或自己寫的內容文字」（例：建角畫面的出身一句話、玩家寫的背景；原樣照抄）。
//   <results>  那幾份的定案結果照順序接起來。
//   <bystanders> 照一般的算法（排除上面每一個人）。
// 正文寫回錨（第一份），其餘記在錨的 narration.covers（Game 在開始寫之前記上）。這裡只組輸入，不碰狀態；字原樣照抄，不篩選、不改寫（最高準則）。

import type { Kernel } from '../core/kernel'
import type { OpeningAnswer, OpeningQuery } from '../core/state/hooks'
import type { GameState, Report, ReportDraft } from '../core/types'
import { clone, readGuard } from '../core/util/clone'
import { isRecord } from '../core/util/sanitize'
import { joinSentences } from '../core/util/text'
import { clipBeats } from './battle'
import type { NarrateInput } from './ai/freeAction'
import { bystandersPart, relateCastAnswers, storyPart } from './ai/freeAction'
import { bystandersFor, narrateFrame, peopleFor } from './ai/people'
import { joinedIn } from '../features/roster'
import { awayNote } from './whereabouts'

/** 開場白的寫正文模式（NARRATE_MODES.opening）；也是錨的 narration.covers.mode。 */
export const OPENING_MODE = 'opening'
/** 開場白的請求裡 <report> 的 action（合成的那一份沒有自己的報告 action）。 */
export const OPENING_ACTION = 'opening'
/** 開新遊戲那一份（system，畫面不列）：不算進開場白。 */
const NEW_GAME_ACTION = 'game.new'

/**
 * 開局提交的報告裡要合成開場白的那幾份，照順序：去掉開新遊戲那一份、被收回的、已經有正文的、自己有散文槽的
 * （texts 指到自己：那一份自己寫正文，例：事件的開頭），其餘都算。第一份是錨（正文寫回它）。沒有就是空的。
 */
export function openingReports(reports: readonly Report[]): Report[] {
  return reports.filter((r) => r.action !== NEW_GAME_ACTION && !r.retracted && !r.narration?.text && !(r.texts ?? []).some((t) => t.ref === r.id))
}

/** narrate.opening 的回答接起來（照功能安裝的順序；空字串的一段略過、人去重）。 */
export interface OpeningParts {
  story: string[]
  next: string[]
  people: string[]
}

const isLines = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string')

/**
 * 問掛點 narrate.opening（OpeningQuery）：每個回答都收，接起來。回答要是 { story?, next?, people? }（每一欄是字串陣列），不是就丟錯點名是誰；
 * 處理函式只讀（嚴格模式替它把關：改了狀態丟錯）。
 */
export function openingAnswers(k: Kernel, state: GameState, reports: readonly Report[]): OpeningParts {
  const out: OpeningParts = { story: [], next: [], people: [] }
  if (k.hooks.owners('narrate.opening').length === 0) return out
  const changed = k.strict ? readGuard(state) : null
  const q: OpeningQuery = { state, reports: [...reports] }
  const answers = k.hooks.run('narrate.opening', q)
  const paths = changed?.() ?? []
  if (paths.length) throw new Error(`narrate.opening 的掛鉤直接改了狀態：${paths.join('、')}`)
  for (const { owner, result } of answers) {
    if (result === undefined || result === null) continue
    const a = result as OpeningAnswer
    if (!isRecord(a) || (a.story !== undefined && !isLines(a.story)) || (a.next !== undefined && !isLines(a.next)) || (a.people !== undefined && !(isLines(a.people) && a.people.every((x) => x !== '')))) {
      throw new Error(`narrate.opening（${owner}）回的格式不對：要是 { story?, next?, people? }，每一欄是字串的陣列`)
    }
    out.story.push(...(a.story ?? []).filter((x) => x.trim() !== ''))
    out.next.push(...(a.next ?? []).filter((x) => x.trim() !== ''))
    for (const id of a.people ?? []) if (!out.people.includes(id)) out.people.push(id)
  }
  return out
}

/**
 * 開場白的寫正文輸入（模式預設 opening；續寫、依意圖重寫照它們自己的模式，內容一樣）。covered 是要合成的那幾份（openingReports；第一份是錨），
 * state 是現在的狀態（人與名字照它查）。字原樣照抄，不篩選、不改寫。
 */
export function openingInputOf(k: Kernel, state: GameState, covered: readonly Report[], mode: string = OPENING_MODE): NarrateInput {
  const anchor = covered[0]
  if (!anchor) throw new Error('開場白沒有要合成的報告')
  const adult = covered.some((r) => r.adult === true)
  const parts = openingAnswers(k, state, covered)
  // 每一份的對象（relate.cast；和寫正文的 narrateInputOf 同一個問法，draft 是那一份已經提交的報告）
  const cast = covered.flatMap((r) => relateCastAnswers(k, { state, action: r.action ?? '', draft: clone(r) as unknown as ReportDraft }))
  const doers = covered.flatMap((r) => [...(r.actor ? [r.actor] : []), ...r.party.map((p) => p.id)])
  const ids = [...(state.pc ? [state.pc] : []), ...doers, ...cast, ...parts.people]
  // 出身帶來的夥伴照出沒表在別處過日子，不一定在主角屋裡（0h9；使用者 2026-12-11）：不在這一處的夥伴多一欄 where（現在在哪），開場白照它寫
  const partners = k.features.includes('roster') ? joinedIn(covered) : []
  const people = peopleFor(k, state, ids, { adult }).map((p) => {
    const where = partners.includes(p.id) ? awayNote(k, state, p.id) : undefined
    return where ? { ...p, where } : p
  })
  const actor = anchor.actor ? state.actors[anchor.actor]?.name : undefined
  return {
    mode,
    report: {
      kind: anchor.kind, action: OPENING_ACTION, ...(actor ? { actor } : {}),
      outcome: anchor.outcome.result, summary: joinSentences(covered.map((r) => r.outcome.summary)), party: [],
      timeline: clipBeats(covered.flatMap((r) => r.timeline.map((b) => b.text))),
      ...(adult ? { adult: true } : {}),
      ...narrateFrame(state),
      ...(people.length > 0 ? { people } : {}),
      ...(parts.next.length > 0 ? { next: parts.next } : {}),
    },
    results: covered.flatMap((r) => r.narration?.results ?? []),
    // 合成的那幾份從錨開始排在後面：前文只到錨之前（r54 R1-3）
    at: anchor.id,
    ...storyPart(parts.story),
    ...(cast.length > 0 ? { cast: [...new Set(cast)] } : {}),
    // 開場都在現實：之後在內海裡重寫，隊友照樣不算留在外面（v0.1.8 R1）
    ...(state.party.some((id) => id !== state.pc) ? { outside: [] } : {}),
    ...bystandersPart(bystandersFor(k, state, [...ids, ...state.party])),
  }
}

/**
 * 一份寫著（或要寫）開場白的報告合成的那幾份：自己加上 narration.covers 記的、現在還在日誌裡的（封存掉的略過）。
 * 不是開場白的報告是 null。重寫、續寫照它重組輸入（openingInputOf）。
 */
export function openingCovered(state: GameState, report: Report): Report[] | null {
  const m = report.narration?.covers
  if (!m || m.mode !== OPENING_MODE) return null
  const rest = m.reports.map((id) => state.reports.find((r) => r.id === id)).filter((r): r is Report => r !== undefined && !r.retracted)
  return [report, ...rest]
}
