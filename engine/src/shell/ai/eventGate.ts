// L7 外殼：事件的 adult_scene.gate: ai 走 scene_gate（M4-followups-2 第 7 項；DATA 第 4 節的 adult_scene.gate；dev/adr/0019 M4-core-scene-ai 補記「缺的接口」(4)）。
//
// 事件資料的 adult_scene 寫 gate: 'ai' 時，不是照寫的性質直接開場景，而是先問 scene_gate（進不進、性質與目的、分圈）。這裡是給「寫正文的鏈」（narrated）多的兩步：
//   gate（AI：scene_gate）→ setup（程式：把答案換進報告的 launch）。報告草稿裡 launch 的 scene 帶 gate: 'ai' 才走；AI 關著、sceneAi 是 off、
//   scene_gate 被拒絕或交不出合格的結果（走退路）時，launch 一個字不動，等於 gate: fixed 的 M2 做法（AI 關閉時行為不變）。
//   AI 說不進：拿掉那一筆 launch（事件照常結算，只是沒有場景）；AI 說進：照它給的性質、目的、分圈開（驗得過 startProblems 才換，驗不過維持原樣）。
// 輸入照 adult_action 那一條鏈的 GateInput 一樣的形狀（共用 gateInput）。

import type { ActorId, GameState, Kernel, Launch, ReportDraft } from '../../core'
import { clone, contentAllowed, isRecord, meterOf, thenOf } from '../../core'
import type { Goal, Nature, SceneSetup } from '../../features/scene'
import { GOALS, GOAL_NAME, NATURE_FILTER, NATURE_NAME, startProblems, tendencyTagIds } from '../../features/scene'
import { gearOf, kitAfterJoin } from '../../features/gear'
import { afterStateOf } from './net'
import { callsFor } from './people'
import type { GateFixed, GateInput, GateOutput } from './sceneTasks'
import { GATE_NATURES } from './sceneTasks'

/**
 * 算關係看的狀態（待修 #26）：草稿自己生了人（changes 有 actor.add；例：打工第一次上班才生的雇主）時，鏈開始時的狀態裡還沒有他，
 * 算關係會看不到。這時換成「套過草稿的變更」的一份：套用時算關係交的變更本來就接在草稿的變更後面，所以人選、描述、親密度的夾值照那個時候的狀態算才對。
 * 草稿沒有生人是原本的狀態（不複製）。套不起來（變更只在真正套用時才有的前提）退回原本的狀態。同一份草稿與同一份狀態只算一次。
 */
const castStates = new WeakMap<ReportDraft, { state: GameState; at: GameState }>()
export function castStateOf(k: Kernel, state: GameState, draft: ReportDraft): GameState {
  if (!draft.changes.some((c) => c.op === 'actor.add')) return state
  const hit = castStates.get(draft)
  if (hit && hit.state === state) return hit.at
  let at = state
  try {
    at = clone(state)
    k.changes.applyAll(at, clone(draft.changes))
  } catch {
    at = state
  }
  castStates.set(draft, { state, at })
  return at
}

/**
 * 組提示詞讀的狀態（鏈開始時的那一份）加上這一份草稿剛生出來的人：注入資料 gender 才查得到他們（長局 L10、Q7），
 * 以及這一份草稿讓他進名冊的人身上的起始裝備（kitState），其餘照舊。都沒有是 null。
 */
export function newcomerState(k: Kernel, state: GameState, draft: ReportDraft): GameState | null {
  const at = castStateOf(k, state, draft)
  const added = at === state ? null : { ...state, actors: { ...at.actors, ...state.actors } }
  return kitState(k, state, draft, added ?? state) ?? added
}

/**
 * 進名冊的那一步：起始裝備要等這一份套用之後才穿上（gear 的 report.after），寫這一步的請求讀不到，只剩人物卡的平常打扮，和馬上穿在身上的不是同一雙鞋（L10 ⑦d 的奈奈）。
 * 只換那幾個人的 ext.gear 與背包。沒有人加入、沒有東西給是 null。
 */
function kitState(k: Kernel, state: GameState, draft: ReportDraft, base: GameState): GameState | null {
  if (!k.features.includes('gear') || !draft.changes.some((c) => c.op === 'roster.join')) return null
  try {
    const after = clone(afterStateOf(k, state, draft))
    const kit = kitAfterJoin(k, after, draft.changes)
    if (!kit) return null
    k.changes.applyAll(after, kit.flatMap((r) => r.changes))
    const actors = { ...base.actors }
    for (const c of draft.changes) {
      const a = c.op === 'roster.join' && typeof c.who === 'string' ? actors[c.who] : undefined
      if (a) actors[a.id] = { ...a, ext: { ...a.ext, gear: gearOf(after, a.id) } }
    }
    return { ...base, actors, inventory: after.inventory }
  } catch {
    return null
  }
}

/** 這份報告有沒有要問 scene_gate 的場景（launch 的 scene 帶 gate: ai）。 */
export const hasAiGate = (draft: ReportDraft): boolean => (draft.launch ?? []).some(isAiGate)

const isAiGate = (l: Launch): boolean => l.kind === 'scene' && isRecord(l.setup) && l.setup.gate === 'ai'

/** 場景設定裡主角以外的人（circles 展開；沒有就是 with）。 */
function castOf(spec: Record<string, unknown>, pc: ActorId | null): ActorId[] {
  const ids: string[] = Array.isArray(spec.circles) ? (spec.circles as unknown[]).flatMap((c) => (Array.isArray(c) ? c.filter((x): x is string => typeof x === 'string') : [])) : Array.isArray(spec.with) ? (spec.with as unknown[]).filter((x): x is string => typeof x === 'string') : []
  return [...new Set(ids)].filter((id) => id !== pc)
}

/** scene_gate 的輸入（adult_action 的 gateInputOf 與事件共用）：在場的人、可選的性質與目的（依內容篩選刪過）、觸發它的東西。 */
export function gateInput(k: Kernel, state: GameState, o: { cast: ActorId[]; trigger: GateInput['trigger']; forced: boolean; fixed?: GateFixed }): GateInput {
  return {
    pc: { id: state.pc!, name: state.actors[state.pc!]!.name },
    cast: o.cast.filter((id) => !!state.actors[id]).map((id) => ({
      id, name: state.actors[id]!.name, ...callsFor(state, id), affinity: meterOf(k, state, 'affinity', id),
      tags: tendencyTagIds(state.actors[id]).filter((t) => contentAllowed(state.rules, t)).map((t) => (k.content.get('tendency_tag', t)?.name as string | undefined) ?? t),
    })),
    trigger: o.trigger,
    // 清單已經依內容篩選刪過：被關掉的性質根本不在裡面
    natures: GATE_NATURES.filter((n) => { const f = NATURE_FILTER[n]; return !f || contentAllowed(state.rules, f.tag) }).map((n) => ({ id: n, name: NATURE_NAME[n] })),
    goals: GOALS.map((g) => ({ id: g, name: GOAL_NAME[g] })),
    forced: o.forced,
    ...(o.fixed ? { fixed: o.fixed } : {}),
  }
}

/**
 * 資料寫明「這個結果走向場景」而這一拍是失敗（待修 0bt）：`when: fail`（開得了就是失敗的那一拍）、或 `when: always` 而結果是失敗。
 * DATA 第 4 節：`when` 是哪一種結果走向場景、`gate` 才是要不要進；scene_gate 的前提寫「觸發它的那件事成了」，失敗的那一拍要另外說明，否則「大失敗」會被讀成不進的理由。
 * 只是把資料寫的事實告訴它；進不進仍由它判斷（對方的關係、傾向、情境）。
 */
const leadsHere = (when: unknown, result: string): boolean => when === 'fail' || (when === 'always' && /^(fail|fumble)/.test(result))

/**
 * 任務點或任務選項寫的場景（origin.ext.quest；待修 0bu Q6）：場景有開出來，就是這個結果本來就走向它（`when` 對得上才會有這一筆 launch）。
 * 不是失敗那一拍時，<trigger> 也要說一聲：只有結果的摘要，AI 看不出這一步是寫好要進場景的。事件的場景不加（成功那一拍照舊一個字不多）。
 */
const questLeads = (l: Launch, result: string): boolean => isRecord(l.origin?.ext) && typeof l.origin.ext.quest === 'string' && !/^(fail|fumble)/.test(result)

/** 事件結算那一份報告帶的第一筆要問 scene_gate 的場景，換成 scene_gate 的輸入。 */
export function eventGateInput(k: Kernel, state: GameState, draft: ReportDraft): GateInput {
  const l = (draft.launch ?? []).find(isAiGate)
  if (!l || !state.pc) throw new Error('這份報告沒有要問 scene_gate 的場景。')
  const spec = l.setup as Record<string, unknown>
  const nature = typeof spec.nature === 'string' ? (spec.nature as Nature) : undefined
  const fixed: GateFixed | undefined = nature
    ? {
      nature, ...(typeof spec.role === 'string' ? { role: spec.role as GateFixed['role'] } : {}), ...(typeof spec.goal === 'string' && spec.goal !== 'none' ? { goal: spec.goal as Goal } : {}),
      ...(typeof spec.place === 'string' ? { place: spec.place } : {}), ...(Array.isArray(spec.with) ? { with: spec.with as string[] } : {}), ...(Array.isArray(spec.circles) ? { circles: spec.circles as string[][] } : {}),
    }
    : undefined
  // 場景的對象可能是這份草稿自己請來的（任務場景的固定 NPC 經 director.cast 到場，actor.add 排在草稿的變更裡；待修 0bu Q7）：看套過草稿的狀態
  const at = castStateOf(k, state, draft)
  return gateInput(k, at, {
    cast: castOf(spec, state.pc),
    trigger: {
      action: '事件', degree: draft.outcome.result, summary: draft.outcome.summary, ...(typeof spec.place === 'string' ? { place: spec.place } : {}),
      ...(leadsHere(spec.when, draft.outcome.result) ? { leads: true as const } : questLeads(l, draft.outcome.result) ? { leadsOk: true as const } : {}),
    },
    forced: nature === 'forced', ...(fixed ? { fixed } : {}),
  })
}

/** setup 那一步的結果：換過的 launch（整份）；沒有要換（AI 沒交、驗不過）是 null。 */
export interface EventGateResult {
  launch: Launch[] | null
  note?: string
}

/**
 * 把 scene_gate 的答案換進報告的 launch：不進就拿掉那一筆；進就把性質、目的、分圈換進設定（gate 改成 fixed，其餘的鍵原樣）。
 * 換進去的設定要過 startProblems，過不了維持原樣（走照寫的）。gate 是 undefined（AI 沒交、走了退路）回傳 null：launch 不動。
 */
export function applyGate(k: Kernel, state: GameState, draft: ReportDraft, gate: GateOutput | undefined): EventGateResult {
  if (!gate) return { launch: null }
  const launch = (draft.launch ?? []).map((l) => ({ ...l }))
  const out: Launch[] = []
  for (const l of launch) {
    if (!isAiGate(l)) { out.push(l); continue }
    // 不進場景：場景做完才接續的那幾段（origin.then；M7-small-5）改成馬上開，不跟著場景一起不見
    if (!gate.enter || !gate.nature) { out.push(...thenOf(l.origin)); continue }
    const spec = l.setup as Record<string, unknown>
    const setup = { ...spec, nature: gate.nature, gate: 'fixed', ...(gate.goal ? { goal: gate.goal } : {}), ...(gate.circles ? { circles: gate.circles } : {}) } as SceneSetup
    if (startProblems(k, castStateOf(k, state, draft), setup).problems.length > 0) {
      out.push({ ...l, setup: { ...spec, gate: 'fixed' } })
      continue
    }
    out.push({ ...l, setup })
  }
  return { launch: out, note: gate.enter ? undefined : gate.reason }
}
