// L7 外殼：功能算好的報告草稿走的那幾條任務鏈（AI_TASKS 第 3 節；dev/adr/0029；dev/work/M7-chains.md）。
//
//   （進不進場景）→（算關係）→（寫正文）→（潤色）→ 套用
//
// 功能用純函式算好結算（報告草稿），交給 Game.commitNarrated；外殼照核心的路由表（k.chainRoutes，功能登記「我的哪一種報告走哪一條」）挑一條：
//   移動 move、交易 trade、日常 daily（喘口氣與所有日常小動作）、睡一覺 rest_long、事件的選項 event、輿論戰的一步 pr_round、輿論戰結束 pr_end、
//   接委託 commission_accept、委託的一個階段 gig_stage、委託結束 gig_end、收播 stream_end、打工的一班 work_shift。
// 沒登記的照舊走通用的 narrated（narrated.ts）。每一條只是這幾個可選步驟的組合，草稿原樣套用：
//   - 進不進場景（scene_gate）：草稿的 launch 帶 gate: ai 的場景才跑（hasAiGate），答案換進 launch（和 narrated_gate 同一套）；
//   - 算關係（relate）：這一次有具名的 NPC 才跑（草稿的 actor 與 party，加上掛點 relate.cast 的回答）；交的變更與句子接在草稿後面；
//   - 寫正文（narrate）：這一份要寫（writes）才跑；AI 關著、設定關掉、記憶被抹掉的報告不寫。
// AI 全部關著時，套用的草稿和功能交的逐位元組相同（只多任務鏈的紀錄）；寫不寫正文、算不算一樓只看草稿，不看設定（固定種子可重現）。

import type { Kernel } from '../core/kernel'
import type { GameState, ReportDraft, ReportLocation } from '../core/types'
import { clone } from '../core/util/clone'
import { joinSentences } from '../core/util/text'
import { clipBeats } from './battle'
import type { ChainCtx, ChainDef, ChainTemplate, StepTemplate } from './ai/chain'
import type { NarrateOutput, RelateInput, RelateOutput } from './ai/freeAction'
import { proseFields, relateCast, relateCastAnswers, relateEnabled } from './ai/freeAction'
import type { GateOutput } from './ai/sceneTasks'
import type { AiSettings } from './ai/settings'
import { sceneAiOf } from './ai/settings'
import type { EventGateResult } from './ai/eventGate'
import { applyGate, eventGateInput, hasAiGate } from './ai/eventGate'
import type { NarratedInput } from './narrated'
import { narrateInputOf } from './narrated'

/** 一條草稿鏈的寫法。 */
export interface DraftChainSpec {
  /** 鏈的 id（路由表的 chain） */
  chain: string
  /** AI 工坊任務鏈分頁的名字 */
  name: string
  /** 設定裡的代號（潤色的開關；AiSettings.polish 的鍵） */
  code: string
  /** 有沒有「進不進場景」（scene_gate 與把答案換進 launch 兩步）；只在草稿帶 gate: ai 的場景時跑 */
  gate?: boolean
  /** 有沒有「算關係」這一步 */
  relate?: boolean
  /**
   * 算關係不再給草稿已經給過親密度的人加一次（0bp）：功能的結算自己就是這件事的親密度（規則表、有零頭與升階要接著用），
   * 算關係對同一個人交的 amount 不算（標籤與共同記憶照收）；草稿沒給那個人親密度時算關係的照算。沒寫是照舊相加（事件的結果加上 AI 的判斷；dev/adr/0088 第五節）。
   */
  relateYieldsAffinity?: boolean
  /** 寫正文：mode 是寫正文的模式（沒寫照呼叫的那一個，平常是 new）；false 是這條鏈沒有寫正文 */
  text: { mode?: string } | false
  /** 這一份要不要寫正文（沒寫是每一份都寫）：只看草稿與鏈開始時的狀態，不看設定。純函式 */
  writes?(state: GameState, draft: ReportDraft): boolean
  /** 這條鏈的報告算不算新的一樓（沒寫：有寫正文的那幾份算）。散文槽寫正文的報告（接委託）沒有寫正文這一步，但算一樓 */
  floor?: boolean
  /** 寫正文另外要看的設定開關（交易的 trade_text：關掉只留一行紀錄） */
  textSetting?: 'trade_text'
  /** 照設計不寫正文時給玩家看的原因（一句話；Game.textInfo 的 why；M7-engine-followups-3 第 8 項）。只寫不寫正文、或有時不寫的鏈 */
  quiet?: string
}

/** 寫正文的 when 名字（模板裡的）。 */
const WRITES = 'writes'
/** 進不進場景的 when 名字。 */
const AI_GATE = 'ai_gate'
/** 算關係的 when 名字。 */
const CAST_PRESENT = 'cast_present'

/** 照寫法組出模板：每一步只依賴前面的步驟；判定類的任務不在這幾條鏈上（AI_TASKS 2.2 節）。 */
export function draftTemplate(spec: DraftChainSpec): ChainTemplate {
  const steps: StepTemplate[] = []
  const done: string[] = []
  if (spec.gate) {
    steps.push({ id: 'gate', kind: 'ai', task: 'scene_gate', when: AI_GATE }, { id: 'setup', kind: 'code', run: 'gate_setup', needs: ['gate'] })
    done.push('setup')
  }
  if (spec.relate) {
    steps.push({ id: 'relate', kind: 'ai', task: 'relate', when: CAST_PRESENT, ...(done.length ? { needs: [...done] } : {}) })
    done.push('relate')
  }
  if (spec.text) {
    steps.push({
      id: 'text', kind: 'ai', task: 'narrate', ...(done.length ? { needs: [...done] } : {}),
      ...(spec.writes ? { when: WRITES } : {}), ...(spec.text.mode ? { mode: spec.text.mode } : {}),
    })
  }
  steps.push({ id: 'apply', kind: 'apply' })
  return { chain: spec.chain, name: spec.name, steps }
}

/** 走到這一條鏈的報告草稿：最後一筆 location 變更的去處（沒有就是 null）。 */
function destination(draft: ReportDraft): ReportLocation | null {
  for (let i = draft.changes.length - 1; i >= 0; i--) {
    const c = draft.changes[i] as { op: string; to?: unknown }
    if (c.op === 'location' && c.to && typeof c.to === 'object') return c.to as ReportLocation
  }
  return null
}

/**
 * 走進新的地方（AI_TASKS 3.2 節第 3 步「只在走進新的街區或設施時寫」）：草稿把人帶到另一區、另一個街區或另一個設施。
 * 從設施走回同一個街區、在同一個街區裡走動、搭車還沒到站，都不算。
 */
export function entersNewPlace(state: GameState, draft: ReportDraft): boolean {
  const to = destination(draft)
  if (!to) return false
  const from = state.location
  return (!!to.facility && to.facility !== from.facility) || (!!to.block && to.block !== from.block) || (!!to.district && to.district !== from.district)
}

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

/** 這一次算關係看的人：草稿的 actor 與 party，再接掛點 relate.cast 的回答（relateCast：去重、只留 NPC、最多 8 位）。 */
export function draftCast(k: Kernel, state: GameState, draft: ReportDraft): RelateInput['cast'] {
  const at = castStateOf(k, state, draft)
  return relateCast(at, [draft.actor, ...draft.party.map((p) => p.id), ...relateCastAnswers(k, { state: at, action: draft.action ?? '', draft: clone(draft) })])
}

/** 草稿裡已經有親密度變更的人（量表 affinity 的 meter 變更的 key；0bp）。 */
export function settledAffinity(draft: ReportDraft): string[] {
  const out = new Set<string>()
  for (const c of draft.changes) {
    const m = c as { op?: unknown; kind?: unknown; key?: unknown }
    if (m.op === 'meter' && m.kind === 'affinity' && typeof m.key === 'string') out.add(m.key)
  }
  return [...out]
}

const inputOf = (ctx: ChainCtx): NarratedInput => ctx.input as NarratedInput
const relateOf = (ctx: ChainCtx): RelateOutput | undefined => ctx.draft.relate as RelateOutput | undefined

/** 草稿接上算關係交的（變更接在後面、句子接在結果與摘要後面）；沒有算關係就是原本的那一份。 */
function withRelate(draft: ReportDraft, rel: RelateOutput | undefined): ReportDraft {
  if (!rel || (rel.changes.length === 0 && rel.lines.length === 0)) return draft
  const out = clone(draft)
  if (rel.changes.length) out.changes = [...out.changes, ...clone(rel.changes)]
  if (rel.lines.length) {
    out.narration = { ...out.narration, results: [...(out.narration?.results ?? []), ...rel.lines] }
    // 接句子照不變式 1252（行尾已經有句號、刪節號的不再補；U26）
    out.outcome = { ...out.outcome, summary: `${out.outcome.summary}${joinSentences(rel.lines)}` }
  }
  return out
}

/** 照寫法做一條草稿鏈。 */
export function draftChain(spec: DraftChainSpec): ChainDef {
  const template = draftTemplate(spec)
  const writes = (ctx: ChainCtx): boolean => !spec.writes || spec.writes(ctx.state, inputOf(ctx).draft)
  const cast = (ctx: ChainCtx): RelateInput['cast'] => draftCast(ctx.k, ctx.state, inputOf(ctx).draft)
  const textOn = (s: AiSettings, ctx: ChainCtx): boolean => s.narrate && inputOf(ctx).draft.outcome.amnesia !== true && (spec.textSetting ? s[spec.textSetting] : true)
  return {
    template,
    code: spec.code,
    takes: 'draft',
    ...(spec.quiet ? { quiet: spec.quiet } : {}),
    hasText: spec.floor !== undefined ? spec.floor : spec.text ? writes : false,
    codeSteps: {
      // 和 narrated_gate 同一套：scene_gate 交回來的（status 是 done）才換進 launch；走了退路 launch 不動
      gate_setup: (ctx): EventGateResult => {
        if (ctx.records.gate?.status !== 'done') return { launch: null }
        return applyGate(ctx.k, ctx.state, inputOf(ctx).draft, ctx.draft.gate as GateOutput | undefined)
      },
    },
    whens: {
      [AI_GATE]: (ctx) => hasAiGate(inputOf(ctx).draft) && !!ctx.state.pc,
      // 算關係要等管人的功能（npcs：好感、關係標籤、共同記憶的效果是它登記的）
      [CAST_PRESENT]: (ctx) => ctx.k.features.includes('npcs') && cast(ctx).length > 0,
      [WRITES]: writes,
    },
    softFail: (step) => step.task === 'scene_gate',
    aiEnabled: (step, ctx) => {
      if (step.task === 'scene_gate') return sceneAiOf(ctx.settings) !== 'off'
      if (step.task === 'relate') return relateEnabled && cast(ctx).length > 0
      if (step.task === 'narrate') return textOn(ctx.settings, ctx)
      if (step.task === 'polish') return textOn(ctx.settings, ctx) && !!(ctx.draft.text as NarrateOutput | undefined)?.text
      return true
    },
    adult: (ctx) => !!inputOf(ctx).draft.adult,
    aiInput: (step, ctx) => {
      const { draft, mode, direction } = inputOf(ctx)
      if (step.task === 'scene_gate') return eventGateInput(ctx.k, ctx.state, draft)
      if (step.task === 'relate') {
        return {
          cast: cast(ctx),
          report: {
            ...(draft.action ? { action: draft.action } : {}), outcome: draft.outcome.result, summary: draft.outcome.summary,
            ...(draft.narration?.results?.length ? { results: draft.narration.results } : {}), timeline: clipBeats(draft.timeline.map((b) => b.text)),
          },
          state: castStateOf(ctx.k, ctx.state, draft),
          ...(spec.relateYieldsAffinity ? { settled: settledAffinity(draft) } : {}),
        } satisfies RelateInput
      }
      const merged = withRelate(draft, relateOf(ctx))
      if (step.task === 'narrate') return narrateInputOf(ctx.k, ctx.state, merged, step.mode ?? mode, direction)
      if (step.task === 'polish') return { ...narrateInputOf(ctx.k, ctx.state, merged, 'polish', direction), text: (ctx.draft.text as NarrateOutput).text ?? '' }
      throw new Error(`${spec.chain} 這條鏈不認得 ${String(step.task)} 這個任務`)
    },
    apply: (ctx) => {
      const out = clone(withRelate(inputOf(ctx).draft, relateOf(ctx)))
      const gated = ctx.draft.setup as EventGateResult | undefined
      if (gated?.launch) {
        if (gated.launch.length > 0) out.launch = clone(gated.launch)
        else delete out.launch
      }
      const text = (ctx.draft.polish as NarrateOutput | undefined) ?? (ctx.draft.text as NarrateOutput | undefined)
      if (text?.text) out.narration = { ...out.narration, ...proseFields(text) }
      return out
    },
  }
}

/**
 * 改過名字的草稿鏈：舊 id → 新 id（dev/adr/0033）。只拿來在功能登記到舊 id 時給一句好懂的錯（Game 建遊戲時檢查路由），不當別名：
 * 路由表、AI 工坊的「用在哪」、新的任務鏈紀錄都只有新 id；舊存檔的任務鏈紀錄（state.chains 的 detail.chain）照原樣留著，只是紀錄。
 */
export const RENAMED_CHAINS: Readonly<Record<string, string>> = { rest_short: 'daily' }

/**
 * AI_TASKS 第 3 節那幾條草稿鏈（dev/adr/0029 第三節）。功能用 k.chainRoutes.route 把自己的報告接過來（dev/work/M7-chains-a.md）。
 * 暫定的地方（等使用者；dev/work/M7-chains.md）：喘口氣與輿論戰的一步不寫正文、也不算一樓；移動只在走進新的地方時寫；接委託的正文只有中間人的開場（散文槽）。
 */
export const DRAFT_CHAIN_SPECS: readonly DraftChainSpec[] = [
  // 3.2 移動：只在走進新的街區或設施時寫一段短的；其餘的移動不寫，也不算一樓
  { chain: 'move', name: '移動', code: 'move', text: {}, writes: entersNewPlace, quiet: '在同一個地方走動不寫正文，併進上一樓；走進新的街區或設施才寫。' },
  // 3.3 交易：短篇；設定 trade_text 可以關掉，只留一行紀錄
  { chain: 'trade', name: '交易', code: 'trade', text: {}, textSetting: 'trade_text' },
  // 3.4 日常：喘口氣與所有日常小動作（進出家門、設定、記帳、整理委託板……；AI_TASKS 3.24 節）。不叫 AI、不寫正文、不算一樓，只留一行紀錄。
  // 原本叫 rest_short（喘口氣），M7-engine-followups-3 改名（dev/adr/0033）：鏈的 id 只在程式裡，舊 id 沒有別名，見 RENAMED_CHAINS
  { chain: 'daily', name: '日常', code: 'daily', text: false, quiet: '日常的小動作不寫正文，併進上一樓。' },
  // 3.4 睡一覺：醒來的一段（重逢的近況 npc_news 是填表代辦，不在鏈上等；dev/adr/0027 第一節）
  { chain: 'rest_long', name: '睡一覺', code: 'rest', text: {} },
  // 3.12 事件的選項（戰敗的後半、俘虜的收尾也走它）：進不進場景 → 算關係 → 寫正文
  { chain: 'event', name: '事件的選項', code: 'event', gate: true, relate: true, text: {} },
  // 3.11 輿論戰的一步：結算寫進戰役狀態，不寫正文（對手的一句公關說法是散文槽 pr_line）
  { chain: 'pr_round', name: '輿論戰的一步', code: 'pr', text: false, quiet: '輿論戰的每一步不寫正文，併進上一樓；整場結束時才寫一段。' },
  // 3.11 戰役結束：算關係（有具名的對手時）→ 寫正文（整場一次）
  { chain: 'pr_end', name: '輿論戰結束', code: 'pr', relate: true, text: {} },
  // 3.17 接委託：中間人的開場是散文槽 commission_pitch（寫在這一份的正文），鏈上不另寫
  { chain: 'commission_accept', name: '接委託', code: 'commission', text: false, floor: true, quiet: '接委託不另寫正文：中間人的開場是另外寫的一段。' },
  // 3.18 委託的一個階段：這個階段的經過
  { chain: 'gig_stage', name: '委託的一個階段', code: 'commission', text: {} },
  // 3.18 委託結束：算關係 → 寫正文（gig：一場團的尾聲）
  { chain: 'gig_end', name: '委託結束', code: 'commission', relate: true, text: { mode: 'gig' } },
  // 3.21 收播：寫正文（broadcast，短篇）
  { chain: 'stream_end', name: '收播', code: 'live', text: { mode: 'broadcast' } },
  // 3.13 打工的一班：算關係（雇主、帶去的夥伴）→ 寫正文。判定與小費的算回報照 dev/adr/0016 G15 仍由程式（等使用者；dev/work/M7-chains.md 題 1）
  // 雇主的親密度是規則表算的獨立一筆（DOWNTIME 4.2a：零頭、升階都接著它），算關係對同一個人不再加第二次（0bp）
  { chain: 'work_shift', name: '打工的一班', code: 'work', relate: true, relateYieldsAffinity: true, text: {} },
]

/** 上面每一條的 ChainDef（Game 建構時登記）。 */
export function draftChains(): ChainDef[] {
  return DRAFT_CHAIN_SPECS.map(draftChain)
}
