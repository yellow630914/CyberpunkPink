// L7 外殼：照一份已經提交的報告重組寫正文的輸入（重寫、續寫；v0.1.8 F3；dev/adr/0149）。
//
// 要和第一次寫的那一份一樣齊（narrated.ts 的 narrateInputOf、自由行動的 narrateInput、戰鬥的那一份）：
//   照抄報告的  結果、摘要、經過、原話、story、next、留在內海外面的隊友（narration.outside）、網內的地點與跨界（narration.net）
//   重算的      做的人、主角與視角、第幾天、醒來的時刻、涉及的人、稱呼、化身、網內的存在、身邊的人（照那一份的時間與地點；past.ts）
//   補不回來的  對戰的兩邊、事件以外看當時狀態才知道的對象（委託裡出過場的人、輿論戰的對手）

import type { ActionInput, ActorId, Degree, GameState, Report, ReportDraft } from '../core/types'
import type { Kernel } from '../core/kernel'
import { OUTCOME_NAME } from '../core/battle/step'
import { DEGREE_NAME, VERDICT_NAME } from '../core/rules/check'
import { clone } from '../core/util/clone'
import { isRecord } from '../core/util/sanitize'
import { toMinutes } from '../core/util/time'
import { clipBeats } from './battle'
import type { NarrateInput } from './ai/freeAction'
import { bystandersPart, giftPart, nextPart, relateCastAnswers, stayPart, storyPart } from './ai/freeAction'
import { castOfReport, lineOfReport } from './ai/flow'
import { netFrameOf, netReportPart, netWhoOf } from './ai/net'
import { avatarTextFor, bystandersFor, callsFor, narrateFrame, peopleFor, personFor, saidHere } from './ai/people'
import { wakePart } from './narrated'
import { pastInfoOf, pastNetOf, pastState } from './past'

/** relate.cast 的回答只看草稿的報告（任務的由 castOfReport 問）：過去的報告拿來問也是同一個答案。 */
const DRAFT_ONLY: readonly string[] = ['work.shift']

/** 選了事件選項的那一份：同一件事件開頭的那一份記著登場的人（臨時角色不算）。 */
function eventCast(state: GameState, report: Report): ActorId[] {
  const event = report.timeline.find((b) => b.tag === 'event.choose')?.data
  if (!isRecord(event)) return []
  const at = state.reports.findIndex((r) => r.id === report.id)
  for (let i = at - 1; i >= 0; i--) {
    const open = state.reports[i]!.timeline.find((b) => b.tag === 'event.open')?.data
    if (!isRecord(open) || open.event !== event.event) continue
    return isRecord(open.cast) ? Object.values(open.cast).filter((id): id is string => typeof id === 'string' && state.actors[id] !== undefined && state.actors[id]!.ext?.event_temp !== true) : []
  }
  return []
}

/** 自由行動的報告（帶結構化輸入與骰面）：行動的定義、輸入、判定的那一拍。別的報告是 undefined。 */
function actionOf(k: Kernel, r: Report) {
  const def = r.action ? k.actions.get(r.action) : undefined
  const beat = r.timeline.find((b) => b.roll !== undefined && b.tag === undefined)
  return def && beat?.roll && isRecord(r.args) && r.args.kind === r.action ? { def, input: r.args as unknown as ActionInput, beat, roll: beat.roll } : undefined
}

/**
 * 重寫、續寫的輸入。mode 是 new（重寫一段新的）、rewrite、continue。開場白不走這裡（openingInputOf）。
 * 前文只到這一份之前（at）；組提示詞時讀的狀態也是那時的（past）。
 */
export function narrateInputOfReport(k: Kernel, state: GameState, report: Report, mode: string): NarrateInput {
  const past = pastState(k, state, report)
  const start: GameState = { ...past, time: report.time.start }
  const crowd = pastInfoOf(past)?.crowd === true
  const outside = report.narration?.outside
  const act = actionOf(k, report)
  const pc = state.pc

  const told = castOfReport(k, state, report)
  const asked = DRAFT_ONLY.includes(report.action ?? '') ? relateCastAnswers(k, { state, action: report.action!, draft: clone(report) as unknown as ReportDraft }) : []
  const cast = [...new Set([...told, ...asked, ...eventCast(state, report)])].filter((id) => id !== pc)
  // 話裡叫到的人要看得到才算在場：身邊還是那時的人才問得出來
  const said = act && crowd ? saidHere(k, past, act.input.text, [act.input.target, report.actor]) : []
  // 自由行動的隊伍不含留在內海外面的人（和第一次寫一樣）
  const mates = act ? past.party.filter((id) => !outside?.includes(id)) : past.party
  const ids = [...(pc ? [pc] : []), ...(report.actor ? [report.actor] : []), ...report.party.map((p) => p.id).filter((id) => !act || !outside?.includes(id)), ...cast, ...said, ...mates]
  const people = peopleFor(k, past, ids, { adult: report.adult === true })

  const net = pastNetOf(k, state, report)
  const beings = netFrameOf(k, past, { who: crowd ? netWhoOf(k, past, ids) : ids }).beings
  for (const b of beings) if (cast.includes(b.id) && !people.some((p) => p.id === b.id)) people.push({ id: b.id, name: b.name })
  const inNet = net.places.length > 0 || report.timeline.some((b) => b.layer === 'net')
  const avatar = pc && inNet ? avatarTextFor(state, pc) : undefined
  const actor = report.actor ? state.actors[report.actor]?.name : undefined
  // 成人場景的報告隊伍是空的：上場的人（每一拍做動作的人）給世界書當對象，和第一次寫一樣
  const scene = report.action === 'scene.end' ? report.timeline.flatMap((b) => (b.actor && b.actor !== pc && state.actors[b.actor] ? [b.actor] : [])) : []
  const subjects = [...new Set([...cast, ...said, ...scene, ...(report.adult ? report.party.map((p) => p.id).filter((id) => id !== pc) : [])])]
  const line = lineOfReport(report)

  const shared = {
    ...narrateFrame(start),
    ...(avatar !== undefined ? { avatar } : {}),
    ...(people.length > 0 ? { people } : {}),
    ...netReportPart({ ...net, refs: [], beings }),
  }
  const calls = report.party.filter((p) => p.id !== pc).flatMap((p) => { const c = callsFor(state, p.id); return Object.keys(c).length > 0 ? [{ id: p.id, name: p.name, ...c }] : [] })
  const target = act?.input.target
  return {
    mode,
    report: act
      ? {
          kind: report.kind, action: act.def.name, ...(actor ? { actor } : {}), ...(report.input ? { input: report.input } : {}), ...giftPart(k, act.input),
          ...(target && state.actors[target] ? { target: personFor(state, target) } : {}),
          degree: DEGREE_NAME[report.outcome.result as Degree] ?? report.outcome.result, verdict: VERDICT_NAME[act.roll.verdict], reason: act.beat.text, twist: act.beat.twist ?? '',
          minutes: toMinutes(report.time.end) - toMinutes(report.time.start),
          ...shared,
          ...stayPart(k, past, report.input, report.changes),
        }
      : {
          kind: report.kind, ...(report.action ? { action: report.action } : {}), ...(actor ? { actor } : {}), ...(report.input ? { input: report.input } : {}),
          outcome: report.outcome.result, ...(report.action === 'battle.end' && Object.hasOwn(OUTCOME_NAME, report.outcome.result) ? { result: OUTCOME_NAME[report.outcome.result as keyof typeof OUTCOME_NAME] } : {}),
          summary: report.outcome.summary, party: clone(report.party), timeline: clipBeats(report.timeline.map((b) => b.text)),
          ...(report.adult === true ? { adult: true } : {}),
          ...(calls.length > 0 ? { calls } : {}),
          ...wakePart(start, report),
          ...shared,
          ...nextPart(report.narration?.next),
        },
    results: [...(report.narration?.results ?? [])],
    // 前文只到這一份之前：它自己的舊正文與之後發生的事不進「上一段」與「之後」（r54 R1-3）；組提示詞讀那時的狀態
    at: report.id, past: true,
    ...storyPart(report.narration?.story),
    ...(outside ? { outside: [...outside] } : {}),
    ...(subjects.length > 0 ? { cast: subjects } : {}),
    ...(line ? { line } : {}),
    ...(crowd ? bystandersPart(bystandersFor(k, past, [...(pc ? [pc] : []), ...past.party, ...ids])) : {}),
  }
}
