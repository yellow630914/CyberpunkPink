// L6 功能 bodywork 的生殖器手術（CHARACTER 1.3、1.4 節；dev/work/M7-ts-bodywork.md）：裝、拆、換。
// 一律問核心的 bodyPatch：義體擋（body.block）的原因、格式的句子、性別照表換都從那裡來。報告只寫結果與休養，不寫過程（H16）。

import type { BodyPatch, Change, GameState, GenderId, Kernel, OrganId, ReportDraft } from '../../core'
import { ActionBlocked, BODY_UNAVAILABLE, ORGANS, ORGAN_IDS, bodyOf, bodyPatch, contentAllowed, genderLabel, isRecord, organKey, planBody } from '../../core'
import type { PayOpts } from './course'
import { bodyworkHere, draftOf, payChange, standingProblem } from './course'
import { BODY_CHANGE_POINT, MINUTES_PER_DAY, RECOVERY, SURGERY_ACTION, bodyworkRule, nowOf, readBodywork, stayText } from './model'

export interface SurgeryPlan {
  organs: OrganId[]
  /** 新裝的器官一定要寫完整的 size 與 shape；拆掉的不用寫 */
  private?: Partial<Record<OrganId, { size?: string; shape?: string }>>
}

export interface SurgeryQuote {
  kind: 'add' | 'remove' | 'swap'
  price: number
  minutes: number
  /** 排好的（陰莖在前） */
  organs: OrganId[]
  /** 做完的性別（核心照 CHARACTER 1.3 的表算的） */
  gender: GenderId
  from: 'penis' | 'vulva' | 'both'
  to: 'penis' | 'vulva' | 'both'
}

/** 手術的篩選（只看標籤）：規則表的 requires_tags 都開著才提供。 */
export function surgeryOffered(k: Kernel, state: GameState): boolean {
  return bodyworkRule(k).surgery.requires_tags.every((t) => contentAllowed(state.rules, t))
}

/** 主角還在術後休養到什麼時候（沒有或已經過了是 null）。 */
export function recoveryUntil(state: GameState): number | null {
  const c = state.pc ? state.actors[state.pc]?.conditions.find((x) => x.id === RECOVERY) : undefined
  return c && typeof c.until === 'number' && c.until > nowOf(state) ? c.until : null
}

interface Built {
  quote: SurgeryQuote
  patch: BodyPatch
  changes: Change[]
  before: 'penis' | 'vulva' | 'both'
}

function build(k: Kernel, state: GameState, plan: SurgeryPlan): Built | string {
  const rule = bodyworkRule(k)
  if (!bodyworkHere(k, state)) return '這裡沒有做身體療程的地方。'
  if (!surgeryOffered(k, state)) return '你在內容篩選裡關掉了這一類，這一項不提供。'
  const why = standingProblem(k, state, rule, 'surgery')
  if (why) return why
  if (readBodywork(state).course) return '療程還在進行，先做完或停掉才能動手術。'
  if (recoveryUntil(state) !== null) return '你還在術後休養，休養完再來。'
  const pc = state.pc
  const sheet = pc ? bodyOf(k, state, pc) : null
  if (!pc || !sheet) return BODY_UNAVAILABLE
  const organs = isRecord(plan) ? plan.organs : undefined
  if (Array.isArray(organs) && organs.length === 0) return '至少要留一種性器官。'
  const format = planBody(sheet, { organs: organs as OrganId[] })
  if (typeof format === 'string') return format
  const after = format.organs
  const before = organKey(sheet.organs)
  if (organKey(after) === before) return '器官沒有要改的地方。'
  const added = after.filter((o) => !sheet.organs.includes(o))
  const removed = sheet.organs.filter((o) => !after.includes(o))
  const priv: NonNullable<BodyPatch['private']> = {}
  for (const o of added) {
    const given = plan.private?.[o]
    if (!isRecord(given) || typeof given.size !== 'string' || typeof given.shape !== 'string') return `要先選${ORGANS[o].name}的大小與類型。`
    priv[o] = { size: given.size, shape: given.shape }
  }
  for (const o of removed) priv[o] = null
  const patch: BodyPatch = { organs: [...after], private: priv }
  const changes = bodyPatch(k, state, pc, patch)
  if (typeof changes === 'string') return changes
  const next = planBody(sheet, patch)
  if (typeof next === 'string') return next
  const kind = removed.length === 0 ? 'add' : added.length === 0 ? 'remove' : 'swap'
  return {
    before, patch, changes,
    quote: { kind, price: rule.surgery.price[kind], minutes: rule.surgery.minutes, organs: [...after], gender: next.gender as GenderId, from: before, to: organKey(after) },
  }
}

/** 這一次手術的報價；不成立回傳原因（一句）。不查錢夠不夠。順序見工單。 */
export function surgeryQuote(k: Kernel, state: GameState, plan: SurgeryPlan): SurgeryQuote | string {
  const b = build(k, state, plan)
  return typeof b === 'string' ? b : b.quote
}

const ORGAN_NAMES = (list: readonly OrganId[]): string => ORGAN_IDS.filter((o) => list.includes(o)).map((o) => ORGANS[o].name).join('、')

/** 做手術：付錢、照 bodyPatch 改身體（性別跟著換）、掛「術後休養」、時間走 minutes。不成立丟 ActionBlocked（不扣錢、不走時間）。 */
export function surgeryDraft(k: Kernel, state: GameState, plan: SurgeryPlan, o: PayOpts = {}): ReportDraft {
  const b = build(k, state, plan)
  if (typeof b === 'string') throw new ActionBlocked(b)
  const rule = bodyworkRule(k)
  const q = b.quote
  const here = bodyworkHere(k, state)!
  const pc = state.pc!
  const sheet = bodyOf(k, state, pc)!
  const changes: Change[] = payChange(state, q.price, o, '手術')
  changes.push(...b.changes)
  changes.push({ op: 'actor.condition', id: pc, condition: RECOVERY, until: nowOf(state) + q.minutes + rule.surgery.recovery_days * MINUTES_PER_DAY, by: 'bodywork' } as Change)
  changes.push({ op: 'time', minutes: q.minutes } as Change)
  const added = q.organs.filter((x) => !sheet.organs.includes(x))
  const removed = sheet.organs.filter((x) => !q.organs.includes(x))
  const lines = [`你在${here.name}待了 ${stayText(q.minutes)}。`]
  lines.push(
    q.kind === 'add' ? `醒來之後，身體多了${ORGAN_NAMES(added)}，一切平順，只是還不習慣。`
      : q.kind === 'remove' ? `醒來之後，${ORGAN_NAMES(removed)}不在了，那個位置安安靜靜的，身體正在適應。`
        : `醒來之後，${ORGAN_NAMES(removed)}換成了${ORGAN_NAMES(added)}，身體還在適應新的感覺。`,
  )
  if (q.gender !== sheet.gender) lines.push(`你現在是${genderLabel(q.gender)}。`)
  lines.push(`接下來要休養 ${rule.surgery.recovery_days} 天，休養完才能再動手術。`)
  const text = lines.join('')
  const draft = draftOf(state, SURGERY_ACTION, 'downtime', changes, q.kind, text, {
    triggers: [{ point: BODY_CHANGE_POINT, where: { field: 'organs', from: b.before, to: q.to, kind: 'surgery' } }],
  })
  draft.timeline = lines.map((t, i) => ({ layer: 'meat' as const, actor: pc, text: t, tag: i === 0 ? SURGERY_ACTION : 'bodywork.note' }))
  draft.narration = { results: lines }
  return draft
}
