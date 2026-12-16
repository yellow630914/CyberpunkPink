// L6 功能 leads 的效果 clue 與條件 lead。
//   效果 clue { from?, district?, lead? }：寫了 lead 就揭那一條（查不到的是錯誤）；沒寫就從那一區（district，沒寫是所在的區）這一批還沒得知的挑一條（固定亂數）；
//         沒有可揭的退回成一則傳聞（用登錄表跑 rumor；沒有 rumor 就一句「沒什麼新消息。」，沒有新的已知）。
//         from 是得知的管道（記進 known.from；沒寫是 event）；from 是 ask 時每天一次（asked 記今天）。
//   條件 lead { id, status }：status 是 known（已知，預設）、done（做完）、gone（過期）、active（已知、還沒做、沒過期）。

import type { Change, Condition, Effect, EffectCtx, GameState, Kernel } from '../../core'
import { effectCtx } from '../../core'
import { ASK_OP, knowPlan, pickUnknown } from './know'
import type { LeadSource, LeadStatus } from './model'
import { KIND, STATUSES, isText, leadOf, leadRules, readLeads } from './model'

export interface ClueEffect extends Effect {
  from?: string
  district?: string
  lead?: string
}

export const CLUE = 'clue'
export const NO_NEWS = '沒什麼新消息。'
const FROM_MAX = 40
const ASK_FROM = 'ask'
const PREFER: Record<string, LeadSource> = { ask: 'ask', informant: 'informant', bridge: 'bridge', fixer: 'fixer' }

const districtHere = (e: ClueEffect, state: GameState): string | null => e.district ?? state.location.district ?? null

/** 這一筆實際會怎樣：揭哪一條（有計畫）、或退回傳聞。 */
function planOf(k: Kernel, state: GameState, e: ClueEffect) {
  const lead = e.lead !== undefined ? leadOf(k, e.lead) : null
  const plan = lead ? knowPlan(k, state, lead.id, e.from ?? 'event') : null
  return plan
}

function rumorFallback(k: Kernel, ctx: EffectCtx, e: ClueEffect): { changes: Change[]; line: string } {
  if (!k.effects.has('rumor')) return { changes: [], line: NO_NEWS }
  const res = k.effects.resolve([{ kind: 'rumor', ...(e.district !== undefined ? { district: e.district } : {}) }], effectCtx(k, ctx.state, { source: 'builtin' }))
  if (res.errors.length > 0) return { changes: [], line: NO_NEWS }
  return { changes: res.changes, line: res.lines[0] ?? NO_NEWS }
}

export function registerClue(k: Kernel): void {
  k.effects.register<ClueEffect>({
    kind: CLUE,
    owner: 'leads',
    guide: { name: '線索', fields: { lead: '線索的 id（選填，不寫是這一區這一批還沒得知的挑一條）', district: '區的 id（選填，不寫是現在這一區）' } },
    validate(raw, ctx) {
      const p = Object.keys(raw).filter((f) => !['kind', 'asked', 'from', 'district', 'lead'].includes(f)).map((f) => `${f}：沒有這個欄位（可以寫：from、district、lead）`)
      if (raw.from !== undefined && !(isText(raw.from) && [...raw.from].length <= FROM_MAX)) p.push(`from 要是得知的管道（最多 ${FROM_MAX} 字）`)
      if (raw.district !== undefined) {
        if (!isText(raw.district)) p.push('district 要是區的 id')
        else if (k.content.hasKind('district') && !k.content.has('district', raw.district)) p.push(`district：查不到區 ${raw.district}`)
      }
      if (raw.lead !== undefined) {
        if (!isText(raw.lead)) p.push('lead 要是線索的 id')
        else if (!ctx.formatOnly && !k.content.has(KIND, raw.lead)) p.push(`lead：查不到線索 ${raw.lead}`)
      }
      return p
    },
    clamp(e, ctx) {
      // 每一層都會被叫到：已經挑好 lead 的原樣回傳
      const from = e.from ?? 'event'
      if (from === ASK_FROM) {
        const rules = leadRules(k)
        if (rules.ask_per_day <= 0 || readLeads(ctx.state).asked === ctx.state.time.day) {
          return { effect: null, note: { from: CLUE, to: null, notice: rules.ask_per_day <= 0 ? '現在打聽不到線索。' : '今天已經打聽過了，明天再來。' } }
        }
      }
      if (e.lead !== undefined) {
        const s = readLeads(ctx.state)
        if (s.known[e.lead] || s.done[e.lead] !== undefined || s.gone[e.lead] !== undefined) {
          return { effect: null, note: { from: CLUE, to: null, notice: '這一條線索你已經知道了。' } }
        }
        return { effect: e }
      }
      const pick = pickUnknown(k, ctx.state, districtHere(e, ctx.state), PREFER[from])
      return { effect: pick ? { ...e, lead: pick.id } : e }
    },
    toChanges(e, ctx) {
      const out: Change[] = []
      if ((e.from ?? 'event') === ASK_FROM) out.push({ op: ASK_OP, day: ctx.state.time.day })
      const plan = planOf(k, ctx.state, e)
      if (plan) out.push(...plan.changes)
      else out.push(...rumorFallback(k, ctx, e).changes)
      return out
    },
    describe(e, ctx) {
      const plan = planOf(k, ctx.state, e)
      if (!plan) return rumorFallback(k, ctx, e).line
      return plan.lines.length > 0 ? `得知線索：${plan.lead.hint}（${plan.lines.join('、')}）` : `得知線索：${plan.lead.hint}`
    },
  })
}

interface LeadCond extends Condition {
  kind: 'lead'
  id: string
  status?: LeadStatus
}

export function registerCondition(k: Kernel): void {
  k.conditions.register<LeadCond>({
    kind: 'lead', owner: 'leads',
    validate(raw) {
      const p: string[] = Object.keys(raw).filter((f) => !['kind', 'id', 'status'].includes(f)).map((f) => `${f}：沒有這個欄位`)
      if (!isText(raw.id)) p.push('id 要是線索的 id')
      if (raw.status !== undefined && !(STATUSES as readonly unknown[]).includes(raw.status)) p.push(`status 要是 ${STATUSES.join('、')} 其中一個（known 已知、done 做完、gone 過期、active 已知而且還沒做、沒過期）`)
      return p
    },
    test(c, { state }) {
      const s = readLeads(state)
      switch (c.status ?? 'known') {
        case 'known': return s.known[c.id] !== undefined
        case 'done': return s.done[c.id] !== undefined
        case 'gone': return s.gone[c.id] !== undefined
        default: return s.known[c.id] !== undefined && s.done[c.id] === undefined && s.gone[c.id] === undefined
      }
    },
    describe(c) {
      const lead = k.content.hasKind(KIND) ? leadOf(k, c.id) : undefined
      const name = lead?.hint ?? c.id
      const status = c.status ?? 'known'
      return status === 'done' ? `做完了線索「${name}」` : status === 'gone' ? `線索「${name}」已經過期` : status === 'active' ? `線索「${name}」已知、還沒做、沒過期` : `知道線索「${name}」`
    },
  })
}
