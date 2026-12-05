// L6 contract 的服裝規矩（M6-dress；LEWD_SYSTEM 7.4 節、7.8 節；EVENTS 2.4.2 節；W89）。規矩的資料多兩個欄位：
//   dress    指定：持約人給一套（dress 效果的參數：items、pick、fallback_items、strip、reason、after、lock）。規矩生效時換上並鎖住，until 固定 contract、id 是 ct_<規矩的 value>；
//            規矩撤掉或解約時換回。主角是契約人時帶標籤 pc_unwilling（被關掉時只換不鎖）；契約支配（contract_dom）被篩選關掉時不指定。
//   wearing  要求：要穿某一類（條件 wearing 的寫法），只是條件、不鎖（ruleWearingMet 問成不成立）。
// contract 不 import gear：只認效果 dress、undress 與條件 wearing 的名字；鎖的 id 是 ct_ 開頭的就是這裡發的。
// 解約、期滿、還清、撤掉規矩的路徑很多，不一條一條接：每份報告提交之後（report.after）看一次，身上有 ct_ 的鎖而規矩已經不在了就發 undress（dressOff）。
// 抗拒（使用者 2026-12-04 第二批裁決 3；LEWD_SYSTEM 7.4、EVENTS 2.4.2「抗拒成功就不鎖」）：主角是被約人、簽約的那一刻，每一條指定的服裝先擲一次抗拒——
//   和指令同一套（定力檢定 resolve＋composure，標籤 resist_contract，DC 照 resistPlan）；成功：這一條沒能逼你穿上（不換、不鎖，規矩還留在契約上，這一次不再擲）；失敗：照舊換上並鎖住。
//   主角非自願（pc_unwilling）被關掉時不用擲（本來就只換不鎖）。持約人是主角（指定給契約人）不擲：被約的是別人。**暫定**：設計書沒寫數字，沿用指令的抗拒 DC；成功算「不穿」而不是「穿了不鎖」。

import type { ActorId, Change, Condition, Effect, GameState, Kernel, ReportDraft } from '../../core'
import { DEGREE_NAME, contentAllowed, effectCtx, isRecord, rollCheck } from '../../core'
import { RESIST_ATTR, RESIST_SKILL, CONTRACT_RESIST_TAGS, draftOf, resistPlan } from './draft'
import type { Contract, ContractRule } from './model'
import { extOf, pcOf } from './model'

export const RULE_LOCK_PREFIX = 'ct_'
export const DRESS_ACTION = 'contract.dress'
export const UNDRESS_ACTION = 'contract.undress'

/** 指定的服裝在那個人身上的鎖 id。 */
export const dressLockId = (r: Pick<ContractRule, 'value'>): string => `${RULE_LOCK_PREFIX}${String(r.value)}`

const domOff = (state: GameState): boolean => state.rules.contentOff.includes('contract_dom')

/** 內建的效果（來源 builtin）能不能用、會變成什麼（和 plans.ts 的 builtinFx 同一個做法；那邊 import 這裡，不能反過來）。 */
function fxOf(k: Kernel, state: GameState, actor: ActorId, fx: Effect[]): { ok: boolean; changes: Change[]; lines: string[] } {
  const none = { ok: false, changes: [] as Change[], lines: [] as string[] }
  if (fx.some((e) => !k.effects.has(e.kind))) return none
  const ctx = effectCtx(k, state, { source: 'builtin', actor })
  if (k.effects.validate(fx, ctx).length > 0) return none
  const res = k.effects.resolve(fx, ctx)
  return res.errors.length > 0 ? none : { ok: true, changes: res.changes, lines: res.lines }
}

/** 規矩的指定與要求寫得對不對（簽、調整時擋）。 */
export function ruleDressProblem(r: unknown): string | null {
  const x = r as Record<string, unknown> | null
  if (!x || typeof x !== 'object') return null
  if (x.dress !== undefined && (!isRecord(x.dress) || x.kind !== 'dress')) return '指定的服裝（dress）只能寫在種類是 dress 的規矩上，而且要是 { items?, pick?, strip?, ... }。'
  if (x.wearing !== undefined && !(isRecord(x.wearing) || (Array.isArray(x.wearing) && x.wearing.length > 0))) return '要求的服裝（wearing）要是條件 wearing 的子句（或子句的陣列）。'
  if (x.wearing !== undefined && x.kind !== 'dress') return '要求的服裝（wearing）只能寫在種類是 dress 的規矩上。'
  return null
}

/** 要求（wearing）現在成立嗎（沒寫要求、沒有人登記 wearing 就當成立）。actor 是被約的人。 */
export function ruleWearingMet(k: Kernel, state: GameState, r: ContractRule, actor: ActorId): boolean {
  if (r.wearing === undefined || !k.conditions.kinds().includes('wearing')) return true
  const clauses = Array.isArray(r.wearing) ? r.wearing : [r.wearing]
  const cond = { kind: 'wearing', all: clauses.map((c) => ({ ...(c as Record<string, unknown>), actor })) } as Condition
  return k.conditions.test(cond, { state, actor, stats: k.stats, timeRules: k.timeRules })
}

/**
 * 一批規矩裡指定的服裝換上：回傳變更與句子。actor 是被約的人；主角自己是契約人（被強制）而且給了 contract（簽約）時，每一條先擲抗拒，成功的那一條不換不鎖（見檔頭）。
 * 有擲的才推進亂數（一筆 rng 變更）。
 */
export function dressRules(k: Kernel, state: GameState, actor: ActorId, rules: readonly ContractRule[], contract?: Contract): { changes: Change[]; lines: string[] } {
  const out = { changes: [] as Change[], lines: [] as string[] }
  if (domOff(state)) return out
  const resists = contract !== undefined && actor === pcOf(state) && contentAllowed(state.rules, 'pc_unwilling')
  let rolled = false
  for (const r of rules) {
    if (r.kind !== 'dress' || !r.dress) continue
    let resistLine: string | null = null
    if (resists) {
      const plan = resistPlan(k, state, actor, contract)
      const roll = rollCheck(k.stats, state, { actor, attr: RESIST_ATTR, skill: RESIST_SKILL, dc: plan.dc, purpose: `${DRESS_ACTION}/${String(r.value)}`, tags: CONTRACT_RESIST_TAGS })
      rolled = true
      const detail = `（定力檢定：骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}，${DEGREE_NAME[roll.degree]}）`
      if (roll.degree === 'success' || roll.degree === 'critical') {
        out.lines.push(`${contract.holder.name}要你穿指定的服裝，你頂住了橋的拉扯，沒有換上。${detail}`)
        continue
      }
      resistLine = `${contract.holder.name}要你穿指定的服裝，你沒能頂住，只好照辦。${detail}`
    }
    if (resistLine) out.lines.push(resistLine)
    const e = { ...r.dress, kind: 'dress', id: dressLockId(r), actor, by: 'contract', until: 'contract', ...(actor === pcOf(state) ? { tags: ['pc_unwilling'] } : {}) }
    const fx = fxOf(k, state, actor, [e])
    if (!fx.ok) continue
    out.changes.push(...fx.changes)
    out.lines.push(...fx.lines)
  }
  if (rolled) out.changes.push({ op: 'rng', advance: 1 })
  return out
}

/** 現在有效的指定服裝的鎖：{ 角色: 鎖的 id 清單 }（主角的契約加上主角持有的人的契約）。 */
function liveLocks(state: GameState): Map<ActorId, Set<string>> {
  const ext = extOf(state)
  const out = new Map<ActorId, Set<string>>()
  const add = (actor: ActorId, rules: readonly ContractRule[]): void => {
    const set = out.get(actor) ?? new Set<string>()
    for (const r of rules) if (r.kind === 'dress' && r.dress) set.add(dressLockId(r))
    out.set(actor, set)
  }
  const pc = pcOf(state)
  if (pc && ext.mine) add(pc, ext.mine.rules)
  for (const [npc, h] of Object.entries(ext.held)) add(npc, h.rules)
  return out
}

/**
 * 每份報告提交之後：身上有 ct_ 開頭的鎖、而那條規矩已經不在了（解約、期滿、撤掉）：換回。
 * 問 gear 的條件 dress_locked（except 是還在的規矩的鎖），成立就對那個人發一筆 undress { prefix, except }；不讀別的功能的存檔。
 */
export function dressOff(k: Kernel, state: GameState): ReportDraft[] {
  if (!k.effects.has('undress') || !k.conditions.kinds().includes('dress_locked')) return []
  const live = liveLocks(state)
  const changes: Change[] = []
  const lines: string[] = []
  for (const actor of Object.keys(state.actors)) {
    const except = [...(live.get(actor) ?? [])]
    const cond = { kind: 'dress_locked', actor, prefix: RULE_LOCK_PREFIX, except } as Condition
    if (!k.conditions.test(cond, { state, actor, stats: k.stats, timeRules: k.timeRules })) continue
    const fx = fxOf(k, state, actor, [{ kind: 'undress', prefix: RULE_LOCK_PREFIX, except, actor }])
    if (!fx.ok) continue
    changes.push(...fx.changes)
    lines.push(...fx.lines)
  }
  return changes.length > 0 ? [draftOf(state, 'action', UNDRESS_ACTION, changes, lines, 'ok')] : []
}
