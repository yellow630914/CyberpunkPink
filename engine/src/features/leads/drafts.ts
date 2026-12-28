// L6 功能 leads 的行動與報告草稿：讀牆報、向中間人買、線人帶來的、走到那一格找到的。
// 改狀態的入口都是匯出一個純函式、回傳報告草稿，不成立丟 ActionBlocked（原因一句一條）：介面交給 Game.commit。

import type { Change, ContentEntry, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, clone, formatAmount, hash32 } from '../../core'
import type { KnowPlan } from './know'
import { knowPlan, pickUnknown } from './know'
import { BUY_ACTION, INFO_FUNCTION, KNOWN_ACTION, READ_ACTION, districtOf, isText, leadOf, leadRules } from './model'
import { leadBoard } from './views'


const plain = (text: string): string => (/[。！？]$/.test(text) ? text : `${text}。`)

function draft(state: GameState, kind: ReportDraft['kind'], action: string, text: string, plan: KnowPlan, from: string, extra: Change[] = []): ReportDraft {
  // 效果的白話行和開頭那句講的是同一則提示時不再寫一次（例：info 線索的記憶就是提示本身；0kb）
  const hint = plan.lead.hint.trim()
  const lines = [text, ...plan.lines.filter((l) => !(hint && text.includes(hint) && l.includes(hint.slice(0, 20)))).map(plain)]
  return {
    kind, action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: action, data: { lead: plan.lead.id, from } }],
    changes: [...extra, ...plan.changes], outcome: { result: 'ok', summary: lines.join('') }, narration: { results: lines },
  }
}

// ---- 牆報 ----

/** 讀牆報：得知牆報上的一條（from board）。不在牆報上（不是這一批公開的、已經知道的）丟 ActionBlocked。 */
export function readLeadDraft(k: Kernel, state: GameState, id: string): ReportDraft {
  const lead = leadOf(k, id)
  if (!lead) throw new ActionBlocked('沒有這一條線索。')
  const district = districtOf(lead)
  if (!district || !leadBoard(k, state, { district }).some((b) => b.id === id)) throw new ActionBlocked('牆報上沒有這一條，或你已經讀過了。')
  const plan = knowPlan(k, state, id, 'board')
  if (!plan) throw new ActionBlocked('這一條你已經知道了。')
  return draft(state, 'action', READ_ACTION, `牆報上寫著：${lead.hint}`, plan, 'board')
}

// ---- 中間人 ----

/** 這裡是不是賣情報的地方：站在設施上、設施種類的 functions 有 info。 */
export function sellsInfo(k: Kernel, state: GameState): boolean {
  const { block, facility } = state.location
  if (!block || !facility || !k.content.hasKind('block') || !k.content.hasKind('facility_type')) return false
  const b = k.content.get<ContentEntry & { facilities?: Record<string, { type?: unknown }> }>('block', block)
  const type = b?.facilities?.[facility]?.type
  if (!isText(type)) return false
  const f = k.content.get<ContentEntry & { functions?: unknown }>('facility_type', type)?.functions
  return Array.isArray(f) && f.includes(INFO_FUNCTION)
}

/** 價錢從哪裡付：先帳戶，不夠再用現金（和競技場的報名費同一個付法）；付不起是 null；免費是 'free'。 */
function payFrom(state: GameState, fee: number): 'cred' | 'cash' | 'free' | null {
  if (fee <= 0) return 'free'
  if (state.money.cred >= fee) return 'cred'
  return state.money.cash >= fee ? 'cash' : null
}

/** 腳下這一間今天沒開門（火拼、掃蕩……）：問掛點 world.enter_facility（和進門、買賣同一句；不 import world 與 trade）；沒關是 null。已經因為任務點進到裡面的人也一樣，任務點自己不看這一句。 */
function shutToday(k: Pick<Kernel, 'hooks'>, state: GameState): string | null {
  const { block, facility } = state.location
  if (!block || !facility) return null
  return k.hooks.run('world.enter_facility', { state, block, facility }).map((h) => h.result).find((r): r is string => typeof r === 'string' && r !== '') ?? null
}

/** 這裡現在能不能買一條線索：不能的原因（一句）；能是 null。 */
export function buyBlock(k: Kernel, state: GameState): string | null {
  if (!sellsInfo(k, state)) return '這裡沒有人賣消息。'
  const shut = shutToday(k, state)
  if (shut) return shut
  const act = k.activity.blockOf(state, `commit:${BUY_ACTION}`)
  if (act) return act
  const fee = leadRules(k).fixer_price
  if (!payFrom(state, fee)) return `錢不夠：一條消息要 ${formatAmount(fee)}。`
  if (!pickUnknown(k, state, state.location.district, 'fixer', true)) return '這一區的中間人現在沒有消息可賣。'
  return null
}

/** 向中間人買一條：扣 fixer_price，得知這一區這一批一條 source 是 fixer 的（from fixer）。錢不夠、沒得買丟 ActionBlocked。 */
export function buyLeadDraft(k: Kernel, state: GameState): ReportDraft {
  const why = buyBlock(k, state)
  if (why) throw new ActionBlocked(why)
  const fee = leadRules(k).fixer_price
  const lead = pickUnknown(k, state, state.location.district, 'fixer', true)!
  const plan = knowPlan(k, state, lead.id, 'fixer')
  if (!plan) throw new ActionBlocked('這一條你已經知道了。')
  const pay = payFrom(state, fee)
  const money: Change[] = pay === 'cred' ? [{ op: 'cred', delta: -fee }] : pay === 'cash' ? [{ op: 'cash', delta: -fee }] : []
  const text = fee > 0 ? `付了 ${formatAmount(fee)}（${pay === 'cash' ? '現金' : '帳戶'}），中間人透了一條消息：${lead.hint}` : `中間人透了一條消息：${lead.hint}`
  return draft(state, 'action', BUY_ACTION, text, plan, 'fixer', money)
}

// ---- 線人 ----

/** 線人帶素材的那一週，照 informant_pct 順便給一條（from informant）。沒有可揭的、沒擲中回傳 null。 */
export function informantDraft(k: Kernel, state: GameState, reportId: string | number): ReportDraft | null {
  const pct = leadRules(k).informant_pct
  if (pct <= 0 || (hash32(state.rng.seed, 'lead_informant', reportId) >>> 0) % 100 >= pct) return null
  const lead = pickUnknown(k, state, state.location.district, 'informant')
  const plan = lead ? knowPlan(k, state, lead.id, 'informant') : null
  if (!plan) return null
  return draft(state, 'system', KNOWN_ACTION, `線人順便遞來一條消息：${plan.lead.hint}`, plan, 'informant')
}

