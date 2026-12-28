// L7 外殼：「結算之後寫正文」的通用任務鏈 narrated（dev/adr/0016 第二節；工單 M2-core-shell）。
//
//   給定的草稿（功能用純函式算好的結算）→ 寫正文（narrate；草稿帶 adult 時走成人路由）→（潤色）→ 套用
//
// 功能只交報告草稿，不各開一條鏈：M2 的移動、交易、休息、事件、打工、副本的階段、場景的結束都走 Game.commitNarrated。
// 草稿原樣套用，只多一段正文（narration.text）；AI 關著、或設定關掉寫正文時沒有正文，其餘完全一樣。
// 要 judge 的（NPC 互動、事件的「我要做別的」）不走這條，走自己的鏈（free_action）。

import type { Kernel } from '../core/kernel'
import type { ActorId, GameState, ReportDraft, ReportNarration } from '../core/types'
import { clone } from '../core/util/clone'
import { isRecord } from '../core/util/sanitize'
import { fromMinutes, toMinutes } from '../core/util/time'
import { clipBeats } from './battle'
import type { ChainCtx, ChainDef, ChainTemplate } from './ai/chain'
import type { NarrateInput, NarrateOutput } from './ai/freeAction'
import { bystandersPart, nextPart, proseFields, recordFields, relateCastAnswers, storyPart } from './ai/freeAction'
import { afterStateOf, draftNetOf, netReportPart } from './ai/net'
import { avatarTextFor, bystandersFor, callsFor, inNetNow, leftOutside, narrateFrame, peopleFor, staysOut } from './ai/people'
import { lineOfReport, msgOpener } from './ai/flow'
import { hereTimeRow } from './ai/promptData'
import { questHere } from '../features/quest'
import { proseState } from './arrival'
import { awayNote } from './whereabouts'
import { NET_ACTIVITIES } from '../features/scene'
import type { GateOutput } from './ai/sceneTasks'
import { sceneAiOf } from './ai/settings'
import type { EventGateResult } from './ai/eventGate'
import { applyGate, castStateOf, eventGateInput, newcomerState } from './ai/eventGate'

/** 這條鏈的 id。 */
export const NARRATED_CHAIN = 'narrated'

export const NARRATED_TEMPLATE: ChainTemplate = {
  chain: NARRATED_CHAIN,
  name: '有正文的結果',
  steps: [
    { id: 'text', kind: 'ai', task: 'narrate' },
    { id: 'apply', kind: 'apply' },
  ],
}

/**
 * 事件的 adult_scene.gate: ai（M4-followups-2 第 7 項）走的版本：寫正文之前多 gate（scene_gate）與 setup（把答案換進 launch）兩步。
 * 草稿的 launch 有帶 gate: ai 的場景才走這一條（Game.commitNarrated 照 hasAiGate 挑）；其餘照舊走 narrated，步驟一個都沒多。設定裡的代號一樣是 narrated（潤色的開關共用）。
 */
export const NARRATED_GATE_CHAIN = 'narrated_gate'
export const NARRATED_GATE_TEMPLATE: ChainTemplate = {
  chain: NARRATED_GATE_CHAIN,
  name: '有正文的結果（先判進不進場景）',
  steps: [
    { id: 'gate', kind: 'ai', task: 'scene_gate' },
    { id: 'setup', kind: 'code', run: 'gate_setup', needs: ['gate'] },
    { id: 'text', kind: 'ai', task: 'narrate', needs: ['setup'] },
    { id: 'apply', kind: 'apply' },
  ],
}

/** 這條鏈的輸入。mode 是寫正文的模式（new、continue、rewrite……，AI_TASKS 3.1 節），由呼叫的功能決定。 */
export interface NarratedInput {
  draft: ReportDraft
  mode: string
  /** 玩家寫的寫法指令（戰敗事件的正文；最多 200 字）：原樣放進寫正文的 <direction>，不篩選、不改寫、不提示（使用者 2026-11-25） */
  direction?: string
}

/**
 * 睡一覺的報告多一個鍵 wake（0ht；中午睡也寫「醒來天亮了」）：醒來的時刻與時段「第 3 天 15:00，下午」（睡之前的時間加上草稿的 time 變更；
 * 請求的 here 是睡之前的時刻）。定案的結果（睡覺那一句）也帶「醒來時是下午」。只有睡一覺的報告有；別的報告請求不變。
 */
export function wakePart(state: GameState, draft: Pick<ReportDraft, 'action' | 'changes'>): { wake?: string } {
  if (draft.action !== 'rest.sleep' || !state.time) return {}
  const slept = draft.changes.reduce((sum, c) => (c.op === 'time' && typeof c.minutes === 'number' ? sum + c.minutes : sum), 0)
  const row = hereTimeRow({ ...state, time: fromMinutes(toMinutes(state.time) + slept) })
  return row ? { wake: row.replace(/^時間：/, '') } : {}
}

/**
 * 這一份寫的是內海時，沒跟進去、留在外面的隊友（r53 甲 6：潛入那一步的狀態還在現實，奈奈沒有橋卻寫成跟著走）：開始時在內海（含登出的那一份）照開始時算；
 * 這一份才進去（dive.enter）照套過變更的狀態算；接著開的活動是內海（委託選內海面）時照它限定的人。都不是就是空的。
 */
export function outsideOf(k: Kernel, state: GameState, draft: ReportDraft): ActorId[] {
  if (!Array.isArray(state.party) || !state.party.some((id) => id !== state.pc)) return []
  if (inNetNow(k, state)) return leftOutside(k, state)
  const at = afterStateOf(k, state, draft)
  if (inNetNow(k, at)) return leftOutside(k, at)
  const into = draft.launch?.find((l) => (NET_ACTIVITIES as readonly string[]).includes(l.kind))
  return into ? staysOut(at, isRecord(into.setup) ? into.setup.party : undefined) : []
}

/** 一份草稿的 recordFields：名單與地點和它的寫正文請求同一份（outsideOf、draftNetOf）。 */
export const recordDraft = (ctx: Pick<ChainCtx, 'k' | 'state' | 'settings'>, draft: ReportDraft): Pick<ReportNarration, 'outside' | 'net'> =>
  recordFields(ctx, draft, { outside: () => outsideOf(ctx.k, ctx.state, draft), net: () => draftNetOf(ctx.k, ctx.state, draft, null) })

/** 對象可能在別處的報告（action 的開頭）：委託結束（出過場的人）、輿論戰（對手）。 */
const AWAY_ACTIONS: readonly string[] = ['commission.', 'opinion.']

/**
 * 寫正文收到的輸入：報告的摘要（成人的報告帶 adult）、定案的結果、玩家的寫法指令（有才有）。戰鬥結束與場景結束的鏈也用它。
 * report.people（shell/ai/people.ts 的 peopleFor；M7-context-core）：主角、報告的 actor 與隊伍裡每個人，再接掛點 relate.cast 的回答（這一份的對象：
 * 事件登場的人、任務的對象……；0cn，dev/adr/0091），每人只有 id、名字與關係標籤；外觀與描述在場景層（寫正文的 build 照 people 填 who）。
 * 對象照「套過草稿的狀態」查（castStateOf：這一步才請到場的固定 NPC 也在；還不是角色的固定 NPC 照 npcs 查名字）。
 * bystanders（M6-people-core；dev/adr/0023 P10）：身邊看得到、沒參與這件事的人（排除主角、隊伍、報告的 actor 與 party、relate.cast 回答的對象），最多 4 位；沒有就沒有這個鍵；走進新地方時看到了的地方（arrivalState）。
 * story（0cn；dev/adr/0091）：草稿的 narration.story（功能寫的、玩家在畫面上剛讀到的那段內容文字）原樣照抄，進寫正文的 <story>；沒有就沒有這個鍵。
 * report.next（0e1；dev/adr/0101）：草稿的 narration.next（這一步之後才會發生的事，例：任務這一步開出來的下一個任務點）原樣照抄；沒有就沒有這個鍵。
 * report.input（FIX-scene-said；dev/adr/0079）：草稿的 input（玩家的原話；成人場景結束是整場說過的話，一行一句）原樣放進來，和自由行動的寫正文同一個鍵；
 * 草稿沒有 input 就沒有這個鍵（請求和以前逐位元組相同）。
 * report.net（0cv；dev/adr/0098）：掛點 ai.net 的回答（shell/ai/net.ts）：主角在網內時的地點（where，外到內）與網內的存在（beings：流竄 AI 的名字與設定）；
 * 照套過草稿的狀態問（這一份結束時在網內），那時不在網內就照開始時問（離開網內的那一份；draftNetOf）；who 是 people 與 relate.cast 的對象，
 * 再接身邊看得到的人。對象是網內的存在時也列進 people（只有 id 與名字），所以不會在 <bystanders>。
 * 沒有人回答就沒有這個鍵（請求和以前逐位元組相同）。
 */
export function narrateInputOf(k: Kernel, state: GameState, draft: ReportDraft, mode: string, direction?: string): NarrateInput {
  const actor = draft.actor ? state.actors[draft.actor]?.name : undefined
  // 玩家寫的稱呼（出場的 NPC：你怎麼叫他、他怎麼叫你）與化身的外觀描述（這一份報告發生在內海才給）原樣進角色資料（M4-followups-2 第 2 項）
  const calls = draft.party.filter((p) => p.id !== state.pc).flatMap((p) => { const c = callsFor(state, p.id); return Object.keys(c).length > 0 ? [{ id: p.id, name: p.name, ...c }] : [] })
  const avatar = state.pc && draft.timeline.some((b) => b.layer === 'net') ? avatarTextFor(state, state.pc) : undefined
  // 這一份的對象（掛點 relate.cast；0cn）：照套過草稿的狀態問（和算關係的 draftCast 同一份），人也照它查
  const at = castStateOf(k, state, draft)
  const cast = relateCastAnswers(k, { state: at, action: draft.action ?? '', draft: clone(draft) })
  // 隊伍（0hm）：很多報告的 party 是空的（休息、事件、打工、副本……），隊友在請求裡就沒有任何一處；現在的隊伍（state.party）也列進來
  const found = peopleFor(k, at, [...(state.pc ? [state.pc] : []), ...(draft.actor ? [draft.actor] : []), ...draft.party.map((p) => p.id), ...cast, ...state.party], { adult: !!draft.adult })
  // 網內的地點與存在（掛點 ai.net；0cv）：結束時在網內照結束時，否則照開始時（draftNetOf）；這一份的對象是網內的存在（例：搭話的流竄 AI）時也列進 people
  const net = draftNetOf(k, state, draft, [...found.map((p) => p.id), ...cast])
  const outside = outsideOf(k, state, draft)
  // 世界書的對象（v0.1.7 B1）：relate.cast 的回答；成人的報告裡上場的人全部是對象（隊友也是）。其餘不是隊友的人組裝時從 people 補
  const subjects = [...new Set([...cast, ...(draft.adult ? draft.party.map((p) => p.id) : [])])].filter((id) => id !== state.pc)
  const told = lineOfReport(draft)
  const msg = told?.start ? msgOpener(k, state, draft) : undefined
  const line = told && msg !== undefined ? { ...told, msg } : told
  // 對象人不在主角這一處時寫他現在在哪（v0.1.7 B5）；只有寫的是遠處的人的報告（委託結束、輿論戰）才看：事件、任務、打工的對象就在眼前
  const placed = AWAY_ACTIONS.some((a) => (draft.action ?? '').startsWith(a)) ? found.map((p) => {
    const where = cast.includes(p.id) && !at.party.includes(p.id) && !questHere(k, at).includes(p.id) ? awayNote(k, at, p.id) : undefined
    return where ? { ...p, where } : p
  }) : found
  const people = [...placed, ...net.beings.filter((b) => cast.includes(b.id) && !found.some((p) => p.id === b.id)).map((b) => ({ id: b.id, name: b.name }))]
  return {
    mode,
    report: {
      kind: draft.kind, ...(draft.action ? { action: draft.action } : {}), ...(actor ? { actor } : {}), ...(draft.input ? { input: draft.input } : {}),
      outcome: draft.outcome.result, summary: draft.outcome.summary, party: draft.party, timeline: clipBeats(draft.timeline.map((b) => b.text)),
      ...(draft.adult ? { adult: true } : {}),
      ...narrateFrame(state),
      ...wakePart(state, draft),
      ...(calls.length > 0 ? { calls } : {}), ...(avatar !== undefined ? { avatar } : {}),
      ...(people.length > 0 ? { people } : {}),
      ...nextPart(draft.narration?.next),
      ...netReportPart(net),
    },
    // 定案的結果：功能自己寫在草稿上的（narration.results）；沒有就是沒有，正文只照報告的摘要與經過寫
    results: draft.narration?.results ?? [],
    ...storyPart(draft.narration?.story),
    ...(direction ? { direction } : {}),
    ...(outside.length > 0 ? { outside } : {}),
    ...(subjects.length > 0 ? { cast: subjects } : {}),
    ...(line ? { line } : {}),
    ...bystandersPart(bystandersFor(k, proseState(k, state, draft) ?? state, [...(state.pc ? [state.pc] : []), ...state.party, ...(draft.actor ? [draft.actor] : []), ...draft.party.map((p) => p.id), ...cast])),
  }
}

function narrateInput(ctx: ChainCtx, mode: string): NarrateInput {
  const { draft, direction } = ctx.input as NarratedInput
  return narrateInputOf(ctx.k, ctx.state, draft, mode, direction)
}

export function narratedChain(withGate = false): ChainDef {
  return {
    template: withGate ? NARRATED_GATE_TEMPLATE : NARRATED_TEMPLATE,
    code: NARRATED_CHAIN,
    takes: 'draft',
    hasText: true,
    codeSteps: {
      // scene_gate 交回來的（status 是 done）才換進 launch；走了退路（AI 關著、被拒絕、交不出合格的結果）launch 不動，等於 gate: fixed
      gate_setup: (ctx): EventGateResult => {
        const { draft } = ctx.input as NarratedInput
        if (ctx.records.gate?.status !== 'done') return { launch: null }
        return applyGate(ctx.k, ctx.state, draft, ctx.draft.gate as GateOutput | undefined)
      },
    },
    softFail: (step) => step.task === 'scene_gate',
    // 記憶被抹掉的報告（outcome.amnesia）不寫正文：結果本來就只有兩句（M4-followups-2 第 7 項）
    aiEnabled: (step, ctx) => {
      const amnesia = (ctx.input as NarratedInput).draft.outcome.amnesia === true
      if (step.task === 'scene_gate') return sceneAiOf(ctx.settings) !== 'off'
      if (step.task === 'narrate') return ctx.settings.narrate && !amnesia
      if (step.task === 'polish') return ctx.settings.narrate && !amnesia && !!(ctx.draft.text as NarrateOutput | undefined)?.text
      return true
    },
    // 草稿帶 adult：寫正文走成人路由（請求帶 adult 記號）；其餘規則不因它而不同
    adult: (ctx) => !!(ctx.input as NarratedInput).draft.adult,
    // 走進新的地方的那一份：寫正文讀的所在地是去處（和 draftChains 同一條；例 潛入裡走到另一個街區、登出回到身體）
    promptState: (step, ctx, state) => {
      const { draft } = ctx.input as NarratedInput
      const joined = newcomerState(ctx.k, state, draft)
      return (step.task === 'narrate' || step.task === 'polish' ? proseState(ctx.k, state, draft, joined ?? state) : null) ?? joined
    },
    aiInput: (step, ctx) => {
      const { mode, draft } = ctx.input as NarratedInput
      if (step.task === 'scene_gate') return eventGateInput(ctx.k, ctx.state, draft)
      if (step.task === 'narrate') return narrateInput(ctx, step.mode ?? mode)
      if (step.task === 'polish') return { ...narrateInput(ctx, 'polish'), text: (ctx.draft.text as NarrateOutput).text ?? '' }
      throw new Error(`narrated 這條鏈不認得 ${String(step.task)} 這個任務`)
    },
    apply: (ctx) => {
      const { draft } = ctx.input as NarratedInput
      const text = (ctx.draft.polish as NarrateOutput | undefined) ?? (ctx.draft.text as NarrateOutput | undefined)
      const out = clone(draft)
      const gated = ctx.draft.setup as EventGateResult | undefined
      if (gated?.launch) {
        if (gated.launch.length > 0) out.launch = clone(gated.launch)
        else delete out.launch
      }
      const wrote = { ...proseFields(text), ...recordDraft(ctx, draft) }
      if (Object.keys(wrote).length > 0) out.narration = { ...out.narration, ...wrote }
      return out
    },
  }
}
