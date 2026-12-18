// L5 行動核心：主動行動的三段式（做法照搬 ElondiaRPG 的 actions.ts，程式照新的分層重寫）。
//
//   第一段 prepareAction   擲骰並存起來（骰面從存檔的亂數狀態導出，不改狀態）
//   第二段 sanitizeJudgment AI（或退路）給判定；程式驗格式、夾在上限內
//   第三段 buildActionReport 把判定與驗過、夾過的效果組成報告草稿；由呼叫的人交給 commitReport
//
// 三段都是純函式，不改狀態。中間要不要問 AI、問哪個模型，是 L7 任務鏈的事。

import type { ActionInput, ActorId, AttrId, Change, CheckRoll, ClampNote, Degree, GameState, Grade, PartySnapshot, ReportDraft, SkillId } from '../types'
import { ATTR_IDS } from '../types'
import { clone } from '../util/clone'
import { clamp, isRecord, isSafeInt, str } from '../util/sanitize'
import { deriveRng } from '../util/rng'
import { joinSentences, sentenceInLine } from '../util/text'
import { formatDuration, toMinutes } from '../util/time'
import type { RulesKernel } from '../rules/kernel'
import { DEGREE_NAME, checkParts, computeDegree, dcFor, makeCheck, verdictOf } from '../rules/check'
import type { Effect, ResolvedEffects } from '../rules/effects'
import { askedMatches } from '../rules/effects'
import { areaGrade, effectCtx } from '../rules/grades'
import { actionTargetBlock } from '../state/hooks'
import type { ActionKindDef, ActionRegistry, HintCtx } from './kinds'

/** 判定的 DC 預設在參考值 ±3 之內（AI_TASKS 4.1 節）。 */
export const DC_WINDOW = 3
export const DEGREES: readonly Degree[] = ['critical', 'success', 'fail', 'fumble']

export interface ActionKernel extends RulesKernel {
  actions: ActionRegistry
}

/** 第一段的結果：擲好的骰與這次行動的條件。放在任務鏈的草稿裡，不進存檔。 */
export interface ActionPending {
  input: ActionInput
  actor: ActorId
  attr: AttrId
  skill?: SkillId
  /** 參考 DC（已經加上難度的偏移） */
  refDc: number
  /** 照參考 DC 算的檢定（AI 關閉時直接用它） */
  roll: CheckRoll
  /** 重擲過幾次 */
  reroll: number
  /** 每一次重擲之前的骰面 */
  history: number[]
  minutes: number
  maxMinutes: number
  /** 上限用的等級 */
  grade: Grade
  /** 視窗（掛點 action.window）替玩家選了：原本送出的行動、原因（給玩家看的一句）與誰替他選的；沒有就是沒有這個欄位 */
  replaced?: { from: ActionInput; why: string; owner: string }
}

/** 一個視窗的結果（actionWindow）：插進來的選項（每個帶是誰插的）與替玩家選的（有的話）。 */
export interface ActionWindow {
  options: Array<{ id: string; label: string; input: ActionInput; owner: string }>
  replace?: { input: ActionInput; why: string; owner: string }
}

/**
 * 問掛點 action.window：玩家要做 input 這個行動時，有沒有功能要插一個選項、或替他選（妖精的吻擴散階段）。
 * options 給畫面列出來；replace 只收和原本同一種行動（kind 一樣）、沒有被 block 擋住、而且和原本的不一樣的（第一個合格的算數）。純函式，不改狀態。
 */
export function actionWindow(k: Pick<ActionKernel, 'hooks' | 'actions'>, state: GameState, input: ActionInput): ActionWindow {
  const out: ActionWindow = { options: [] }
  for (const h of k.hooks.run('action.window', { state, input: clone(input) })) {
    const a = h.result
    if (!isRecord(a)) continue
    const o = a.option
    if (isRecord(o) && typeof o.id === 'string' && o.id && typeof o.label === 'string' && o.label && isRecord(o.input) && typeof o.input.kind === 'string' && k.actions.get(o.input.kind)) {
      out.options.push({ id: o.id, label: o.label, input: clone(o.input as unknown as ActionInput), owner: h.owner })
    }
    const r = a.replace
    if (!out.replace && isRecord(r) && typeof r.why === 'string' && r.why && isRecord(r.input) && typeof r.input.kind === 'string') {
      const to = r.input as unknown as ActionInput
      const def = k.actions.get(to.kind)
      // 只能換成同一種行動（M4 收尾修正批 應修 2）：Game.act 照原本的種類選任務鏈（adult_action 的路由、活動的放行不會再問一次），換種類會繞過它們
      if (def && to.kind === input.kind && !def.block?.(state, to) && JSON.stringify(to) !== JSON.stringify(input)) out.replace = { input: clone(to), why: r.why, owner: h.owner }
    }
  }
  return out
}

/** 判定的結果（AI_TASKS 4.1 節的 submit_judgment）。 */
export interface Judgment {
  degree: Degree
  attr: AttrId
  skill?: SkillId
  dc: number
  /** 理由 */
  reason: string
  /** 轉折一句 */
  twist: string
  minutes: number
  /** 這次的結果會不會帶出一個新的人 */
  newPerson: boolean
  /** 玩家的原話：超出預設時才附 */
  asked?: string
  /** 照這份判定重算的檢定（屬性、基本功或 DC 換了，合計就不一樣） */
  roll: CheckRoll
}

export class ActionBlocked extends Error {
  constructor(public readonly reason: string) {
    super(reason)
    this.name = 'ActionBlocked'
  }
}

const purposeOf = (state: GameState, input: ActionInput) => `action/${input.kind}/${state.seq.chain}`

/** 第一段：擲骰。reroll 是重擲的次數（0 是第一次）；history 是之前每一次的骰面。 */
export function prepareAction(k: ActionKernel, state: GameState, input: ActionInput, reroll = 0, history: number[] = []): ActionPending {
  // 視窗（掛點 action.window）：有功能替玩家選了，這一次擲的是換掉之後的行動；重擲照同一個換法（問的是原本送出的那一個，所以結果一樣）
  const win = actionWindow(k, state, input)
  const replaced = win.replace ? { from: clone(input), why: win.replace.why, owner: win.replace.owner } : undefined
  if (win.replace) input = win.replace.input
  const def = k.actions.get(input.kind)
  if (!def) throw new Error(`沒有 ${input.kind} 這種行動`)
  if (!state.pc || !state.actors[state.pc]) throw new ActionBlocked('還沒有主角。')
  const blocked = def.block?.(state, input)
  if (blocked) throw new ActionBlocked(blocked)
  // 指定了對象：問掛點 action.target（dev/adr/0023 P6；對象是主角、隊友或沒有對象時不問，沒有人回答時和以前一樣）
  const far = actionTargetBlock(k, state, input)
  if (far) throw new ActionBlocked(far)
  const actor = state.pc
  const attr = input.attr ?? def.attr
  const skill = input.skill ?? def.skill
  const refDc = dcFor(typeof def.dc === 'function' ? def.dc(state, input) : def.dc, state.rules)
  const roll = rollFor(k, state, def, input, actor, attr, skill, refDc, reroll, history)
  return { input: clone(input), actor, attr, ...(skill ? { skill } : {}), refDc, roll, reroll, history: [...history], minutes: def.minutes, maxMinutes: def.maxMinutes, grade: areaGrade(k, state), ...(replaced ? { replaced } : {}) }
}

function rollFor(k: ActionKernel, state: GameState, def: ActionKindDef, input: ActionInput, actor: ActorId, attr: AttrId, skill: SkillId | undefined, dc: number, reroll: number, history: number[]): CheckRoll {
  const natural = naturalOf(state, input, reroll)
  const parts = checkParts(k.stats, state, actor, { attr, skill, tags: def.tags ?? [], target: input.target }, input.situation)
  return { ...makeCheck({ natural, parts, dc, attr, skill }), ...(reroll ? { rerolls: reroll, history: [...history] } : {}) }
}

function naturalOf(state: GameState, input: ActionInput, reroll: number): number {
  return deriveRng(state.rng, purposeOf(state, input), reroll).int(1, 20)
}

/** 重擲：換一顆骰子，舊的骰面記進 history（玩家不能藏起來）。 */
export function rerollAction(k: ActionKernel, state: GameState, pending: ActionPending): ActionPending {
  const history = [...pending.history, pending.roll.natural]
  // 被「替你選」換過的：從原本送出的那一個再問一次視窗（回答由狀態導出，換法不變），換不出來才用換過的那一個；兩種都把原因與原本的行動帶下去（M4 收尾修正批 應修 2）
  if (pending.replaced) {
    const again = prepareAction(k, state, pending.replaced.from, pending.reroll + 1, history)
    if (again.replaced) return again
    return { ...prepareAction(k, state, pending.input, pending.reroll + 1, history), replaced: clone(pending.replaced) }
  }
  return prepareAction(k, state, pending.input, pending.reroll + 1, history)
}

/**
 * AI 寫的 skill 是不是「不用基本功」（0av；照 dev/adr/0087 的正規化原則：只有一種讀法才換）：null、空字串（含只有空白）、"none"（不分大小寫、頭尾空白不算）。
 * 這一局真的有一項 id 叫 none 的基本功時，"none" 照那一項算，不換。
 */
function noSkill(k: ActionKernel, raw: unknown): boolean {
  if (raw === null) return true
  if (typeof raw !== 'string') return false
  const t = raw.trim()
  if (t === '') return true
  return t.toLowerCase() === 'none' && !k.content.has('skill', t)
}

/** 退路的判定：照骰值與參考 DC，轉折留空（AI_TASKS 4.1 節）。 */
export function fallbackJudgment(pending: ActionPending): Judgment {
  return {
    degree: pending.roll.degree, attr: pending.attr, ...(pending.skill ? { skill: pending.skill } : {}), dc: pending.refDc,
    reason: '', twist: '', minutes: pending.minutes, newPerson: false, roll: clone(pending.roll),
  }
}

export interface JudgeOpts {
  /** 設定「玩家要求的結果也夾值」 */
  clampAsked: boolean
}

export interface SanitizedJudgment {
  judgment: Judgment | null
  /** 格式錯誤：有任何一筆，這一步算失敗（重試或走退路） */
  errors: string[]
  clamps: ClampNote[]
}

/**
 * 第二段：把 AI 交出的判定清乾淨。格式與封閉清單不合是錯誤；超出預設的三條（DC 在參考值 ±3、時間在上限內、
 * 成功程度照骰值）被夾住，不算錯誤。設定關著、asked 又對得上玩家輸入時，這三條不夾。
 * 格式的底線不論開關都擋（EVENTS 2.4 節）：DC 與時間四捨五入之後要是安全整數，時間加上去之後也不能大到失真。
 */
export function sanitizeJudgment(k: ActionKernel, state: GameState, pending: ActionPending, raw: unknown, opts: JudgeOpts): SanitizedJudgment {
  const def = k.actions.get(pending.input.kind)!
  const errors: string[] = []
  const clamps: ClampNote[] = []
  if (!isRecord(raw)) return { judgment: null, errors: ['judgment：要是一個物件'], clamps }

  if (!DEGREES.includes(raw.degree as Degree)) errors.push(`judgment.degree：只能是 ${DEGREES.join('、')}（拿到 ${JSON.stringify(raw.degree)}）`)
  const attr = raw.attr === undefined ? pending.attr : (raw.attr as AttrId)
  if (!(ATTR_IDS as readonly unknown[]).includes(attr)) errors.push(`judgment.attr：只能是 ${ATTR_IDS.join('、')}（拿到 ${JSON.stringify(raw.attr)}）`)
  const skill = raw.skill === undefined ? pending.skill : noSkill(k, raw.skill) ? undefined : (raw.skill as SkillId)
  if (skill !== undefined && (typeof skill !== 'string' || (k.content.list('skill').length > 0 && !k.content.has('skill', skill)))) errors.push(`judgment.skill：沒有 ${JSON.stringify(raw.skill)} 這項基本功`)
  if (raw.dc !== undefined && !(typeof raw.dc === 'number' && isSafeInt(Math.round(raw.dc)))) errors.push('judgment.dc：要是數字（不能是無限、非數，也不能大到失真）')
  if (raw.minutes !== undefined && !(typeof raw.minutes === 'number' && raw.minutes >= 0 && isSafeInt(Math.round(raw.minutes)) && isSafeInt(toMinutes(state.time) + Math.round(raw.minutes)))) errors.push('judgment.minutes：要是 0 以上的數字（不能是無限、非數，也不能大到失真）')
  for (const f of ['reason', 'twist'] as const) if (raw[f] !== undefined && typeof raw[f] !== 'string') errors.push(`judgment.${f}：要是字串`)
  if (raw.asked !== undefined && typeof raw.asked !== 'string') errors.push('judgment.asked：要是玩家輸入裡的一段字')
  if (errors.length) return { judgment: null, errors, clamps }

  // 玩家明說要的（附 asked 而且對得上輸入），設定關著時不受三條限制
  // asked 對玩家的話：原文對不上再比繁簡不分的比對鍵（k.textFold；dev/adr/0129）
  const free = !opts.clampAsked && askedMatches(raw.asked, pending.input.text, k.textFold)

  let dc = raw.dc === undefined ? pending.refDc : Math.round(raw.dc as number)
  if (!free && Math.abs(dc - pending.refDc) > DC_WINDOW) {
    const to = clamp(dc, pending.refDc - DC_WINDOW, pending.refDc + DC_WINDOW)
    clamps.push({ path: 'judgment.dc', from: dc, to, limit: `${pending.refDc}±${DC_WINDOW}`, notice: '這件事的難度被拉回平常的範圍。' })
    dc = to
  }

  let minutes = raw.minutes === undefined ? pending.minutes : Math.round(raw.minutes as number)
  if (!free && minutes > pending.maxMinutes) {
    clamps.push({ path: 'judgment.minutes', from: minutes, to: pending.maxMinutes, limit: pending.maxMinutes, notice: `這件事最多花 ${formatDuration(pending.maxMinutes)}。` })
    minutes = pending.maxMinutes
  }

  // 屬性、基本功或 DC 換了：用同一顆骰重算
  const parts = checkParts(k.stats, state, pending.actor, { attr, skill, tags: def.tags ?? [], target: pending.input.target }, pending.input.situation)
  const check = makeCheck({ natural: pending.roll.natural, parts, dc, attr, skill })
  let degree = raw.degree as Degree
  const byDie = computeDegree(check.natural, check.total, dc)
  if (!free && degree !== byDie) {
    clamps.push({ path: 'judgment.degree', from: degree, to: byDie, notice: `結果照骰子算：${DEGREE_NAME[byDie]}。` })
    degree = byDie
  }
  // 成功程度換了（免夾的判定照玩家要的給），主持人的走向跟著成功程度走，不留在骰值那一邊
  const roll: CheckRoll = { ...check, degree, verdict: verdictOf(degree, check.margin), ...(pending.reroll ? { rerolls: pending.reroll, history: [...pending.history] } : {}) }
  const asked = str(raw.asked, 400)
  return {
    judgment: {
      degree, attr, ...(skill ? { skill } : {}), dc, reason: str(raw.reason, 600), twist: str(raw.twist, 300), minutes,
      newPerson: raw.new_person === true || raw.newPerson === true, ...(asked ? { asked } : {}), roll,
    },
    errors, clamps,
  }
}

/** 參考範圍與退路共用的情境：成功程度是判定定案的那一個（夾過的），narrow 只在成功而且差距不到 3 時為真。 */
function hintCtx(state: GameState, pending: ActionPending, judgment: Judgment): HintCtx {
  return { state, input: pending.input, actor: pending.actor, degree: judgment.degree, narrow: judgment.degree === 'success' && judgment.roll.margin < 3, grade: pending.grade }
}

/** 參考範圍：這種行動、這個成功程度、這一區的等級，平常會拿到什麼。種類沒有定義就是空的。 */
export function rewardHint(k: ActionKernel, state: GameState, pending: ActionPending, judgment: Judgment): Effect[] {
  const def = k.actions.get(pending.input.kind)!
  return def.hint?.(hintCtx(state, pending, judgment)) ?? []
}

/** 一種成功程度大概會怎樣（degreeOutcomes）。 */
export interface DegreeOutcome {
  degree: Degree
  /** 白話：大成功、成功、失敗、大失敗 */
  name: string
  /** 照參考範圍算的白話幾行（「拿到：現金 12」）；沒有參考範圍、或驗不過，是空的 */
  lines: string[]
}

/**
 * 每一種成功程度大概會怎樣（判定卡；M7-live-text、dev/adr/0032 第四節）：照行動種類的參考範圍（ActionKindDef.hint），用內建的來源驗過、寫成白話的幾行。
 * **只是參考**：AI 算回報可以不照它（hint 本來就是給 AI 的預設，不是上限）。種類沒有 hint 每一種都是空的；hint 丟錯或驗不過的那一種是空的。
 * 純函式：不改狀態、不碰亂數（成功時差距算「不窄」）。
 */
export function degreeOutcomes(k: ActionKernel, state: GameState, pending: ActionPending): DegreeOutcome[] {
  const def = k.actions.get(pending.input.kind)
  return DEGREES.map((degree) => {
    let lines: string[] = []
    if (def?.hint) {
      try {
        const effects = def.hint({ state, input: pending.input, actor: pending.actor, degree, narrow: false, grade: pending.grade })
        const r = k.effects.resolve(effects, effectCtx(k, state, { source: 'builtin', actor: pending.actor, grade: pending.grade }), 'hint')
        if (r.errors.length === 0) lines = [...r.lines]
      } catch {
        lines = []
      }
    }
    return { degree, name: DEGREE_NAME[degree], lines }
  })
}

/**
 * 行動種類自己給的退路效果（ActionKindDef.fallback）；種類沒寫就是 null（呼叫的人用預設的 fallbackReward）。
 * hint 是這一次已經算好的參考範圍。回傳的效果要照內建的來源驗與夾（EffectSource 'builtin'）。
 */
export function kindFallback(k: ActionKernel, state: GameState, pending: ActionPending, judgment: Judgment, hint: Effect[]): Effect[] | null {
  const def = k.actions.get(pending.input.kind)
  return def?.fallback ? def.fallback({ ...hintCtx(state, pending, judgment), hint }) : null
}

/**
 * 這次行動的起手變更（ActionKindDef.prelude）與套過之後的狀態（沒有起手變更就是原本那一份，不複製）。
 * 算回報用 after 驗證；報告把 changes 排在最前面（buildActionReport）。
 */
export function actionPrelude(k: ActionKernel, state: GameState, input: ActionInput): { changes: Change[]; after: GameState } {
  const changes = k.actions.get(input.kind)?.prelude?.(state, input) ?? []
  if (changes.length === 0) return { changes, after: state }
  const after = clone(state)
  k.changes.applyAll(after, changes)
  return { changes, after }
}

/** 這種行動算回報只照規則、不問 AI（ActionKindDef.rewardByRules）。 */
export function rewardByRules(k: ActionKernel, kind: string): boolean {
  return k.actions.get(kind)?.rewardByRules === true
}

/** 算回報的退路：照參考範圍的一半，物品給模板的標準品（AI_TASKS 4.1 節）。數量類的欄位（amount）減半，其他原樣。 */
export function fallbackReward(hint: Effect[]): Effect[] {
  return hint
    .map((e) => (typeof e.amount === 'number' ? { ...e, amount: Math.trunc(e.amount / 2) } : { ...e }))
    .filter((e) => e.amount !== 0)
}

/** 隊伍的快照：每個人的 hp、load、sink 各一組 [前, 後, 上限]。上限的衍生數值還沒有功能註冊時記 0。 */
export function partySnapshot(k: RulesKernel, before: GameState, after: GameState): PartySnapshot[] {
  const cap = (s: GameState, id: ActorId, stat: string) => (k.stats.hasStat(stat) ? k.stats.stat(s, id, stat) : 0)
  return after.party.filter((id) => after.actors[id]).map((id) => {
    const b = before.actors[id] ?? after.actors[id]!, a = after.actors[id]!
    return {
      id, name: a.name,
      hp: [b.hp, a.hp, cap(after, id, 'max_hp')], load: [b.load, a.load, cap(after, id, 'load_cap')], sink: [b.sink, a.sink, cap(after, id, 'sink_cap')],
      afterglow: a.afterglow,
    }
  })
}

export interface ActionResult {
  pending: ActionPending
  judgment: Judgment
  /** 驗過、夾過的回報 */
  reward: ResolvedEffects
  /** 判定被夾的那幾筆 */
  judgeClamps?: ClampNote[]
  /** AI 的正文（沒有就只有摘要） */
  text?: string
  /** 正文漏寫的那幾行定案的結果 */
  uncovered?: number[]
  /** 正文沒過格式檢查（試到最後存的是最後一次的原文；ReportNarration.unchecked） */
  unchecked?: string[]
  /** 其他步驟要一起套用的變更（算關係、新的人……） */
  extraChanges?: Change[]
  /** 其他步驟的定案結果（接在回報後面） */
  extraLines?: string[]
  chain?: string
}

/** 這次行動除了回報以外要套的變更：判定花的時間、亂數的游標。算回報時當成 EffectCtx.tail 一起驗。 */
export function actionTailChanges(judgment: Pick<Judgment, 'minutes'>): Change[] {
  return [...(judgment.minutes > 0 ? [{ op: 'time', minutes: judgment.minutes }] : []), { op: 'rng', advance: 1 }]
}

/**
 * 一次行動總共花的分鐘（EVENTS 2.4 節：判定的時間加上結算裡的 time；0fp）：判定的 minutes 加上結算裡每一筆 time 效果定案的分鐘（照 time 自己的 toChanges 算）。
 * 時鐘實際走的就是這麼多（判定的那一段由 actionTailChanges 套、time 的那幾段跟著結算套）；寫正文的 report.minutes 與結果的「時間：一共過了」都用它。
 */
export function actionMinutes(k: RulesKernel, state: GameState, judgment: Pick<Judgment, 'minutes'>, reward: Pick<ResolvedEffects, 'effects'>): number {
  const ctx = effectCtx(k, state, { source: 'builtin' })
  let total = judgment.minutes
  for (const e of reward.effects) {
    if (e.kind !== 'time') continue
    for (const c of k.effects.render(e, ctx)?.changes ?? []) if (c.op === 'time' && isSafeInt(c.minutes)) total += c.minutes
  }
  return total
}

/**
 * 結果裡的時間寫成這一次總共花的（0fp；dev/adr/0112）：結算裡 time 的那幾行（「時間：過了X」，只寫判定以外多花的）換成一行
 * 「時間：一共過了 <判定的時間加上這幾筆>」，放在第一行原本的位置——不然判定的時間不在任何一行裡，結果寫「過了 1 小時」、時鐘卻走了 2 小時 30 分鐘。
 * 結算沒有 time、或有一筆對不到那一行（照 time 自己的 describe 再寫一次比對），原樣回傳同一份。只換字，變更不動。
 */
export function foldActionTime(k: RulesKernel, state: GameState, reward: ResolvedEffects, judgment: Pick<Judgment, 'minutes'>): ResolvedEffects {
  const times = reward.effects.filter((e) => e.kind === 'time')
  if (times.length === 0) return reward
  const ctx = effectCtx(k, state, { source: 'builtin' })
  const at: number[] = []
  for (const e of times) {
    const line = k.effects.render(e, ctx)?.line
    const i = line ? reward.lines.findIndex((l, j) => l === line && !at.includes(j)) : -1
    if (i < 0) return reward
    at.push(i)
  }
  const first = Math.min(...at)
  const total = `時間：一共過了 ${formatDuration(actionMinutes(k, state, judgment, reward))}`
  return { ...reward, lines: reward.lines.flatMap((l, i) => (i === first ? [total] : at.includes(i) ? [] : [l])) }
}

/** 第三段：組出報告草稿。交給 commitReport 才會改狀態。 */
export function buildActionReport(k: ActionKernel, state: GameState, r: ActionResult): ReportDraft {
  const def = k.actions.get(r.pending.input.kind)!
  const actor = state.actors[r.pending.actor]!
  const j = r.judgment
  const changes: Change[] = [...actionPrelude(k, state, r.pending.input).changes, ...r.reward.changes, ...(r.extraChanges ?? []), ...actionTailChanges(j)]
  const after = clone(state)
  k.changes.applyAll(after, changes)
  // 這一次的行動是被「替你選」換過的（掛點 action.window 的 replace；例：妖精的吻擴散）：原因進報告，玩家看得到發生了什麼（M4 收尾修正批 應修 2）
  const override = r.pending.replaced ? r.pending.replaced.why.replace(/。$/, '') : null
  const lines = [...(override ? [override] : []), ...r.reward.lines, ...(r.extraLines ?? [])]
  const rollLine = `骰 ${j.roll.natural}，合計 ${j.roll.total}，對 DC ${j.roll.dc}`
  // 摘要照不變式 1252 接句子（行尾已經有句號的不再補；U26）；轉折和某一行結果是同一句（例：轉折「X。」、傳聞「聽到一則傳聞：X」）只寫那一行
  const twist = j.twist && !lines.some((l) => sentenceInLine(j.twist, l)) ? j.twist : ''
  const summary = `${actor.name}：${def.name}，${DEGREE_NAME[j.degree]}（${rollLine}）。${joinSentences([twist, ...lines])}`
  const clamps = [...(r.judgeClamps ?? []), ...r.reward.clamps]
  return {
    kind: def.reportKind, action: def.id, location: clone(state.location), actor: r.pending.actor,
    ...(r.pending.input.text ? { input: r.pending.input.text } : {}),
    args: clone(r.pending.input),
    party: partySnapshot(k, state, after),
    timeline: [
      ...(r.pending.replaced ? [{ layer: 'meat' as const, actor: r.pending.actor, text: r.pending.replaced.why, tag: 'action.override', data: { from: clone(r.pending.replaced.from), owner: r.pending.replaced.owner } }] : []),
      { layer: 'meat', actor: r.pending.actor, text: j.reason || def.name, roll: j.roll, ...(j.twist ? { twist: j.twist } : {}) },
    ],
    changes,
    outcome: { result: j.degree, summary },
    ...(clamps.length ? { clamps } : {}),
    narration: { results: lines, ...(r.text ? { text: r.text } : {}), ...(r.uncovered?.length ? { uncovered: r.uncovered } : {}), ...(r.text && r.unchecked?.length ? { unchecked: [...r.unchecked] } : {}) },
    ...(r.chain ? { chain: r.chain } : {}),
  }
}
