// L6 功能 contract 的效果與條件（dev/work/M4-contract.md「新的格式與鍵」）。效果都只有內建的來源收（ai: false）：AI 與玩家要的簽不了契約、也塞不進指令。
//   效果 contract_sign  { holder, type, orders?, debt?, days?, relation?, rules?, report_weekday? }：簽。holder 寫成 { kind, name, faction?, npc?, place?, freq? }，或寫成勢力、人物的 id；
//                       債務契約要寫 debt。身上已經有管理級的契約、或不是主角：整筆落空並提醒。
//   效果 contract_end   { how }：解約（清掉 mine 與佇列、身分改回去、滿意歸零）。沒有契約是落空。
//   效果 order          { order_kind, place?, hours? }（工單寫 kind：效果自己的 kind 是效果的名字，所以指令的種類寫在 order_kind）：直接塞一條指令（事件用）；契約支配關掉時只收差事、工作、回報，戀人不收出借。沒有契約是落空。
//   效果 order_done     { order_kind?, order? }：把一條照做中或強制的指令收尾（和 completeDraft 同一套；事件做完之後用）。
//   效果 bridge_right   { holder, level: read／limit, source }：記一筆讀取或限制級的橋權（只有紀錄，掃橋時顯示）。
//   效果 contract_hold { npc｜gen, type, debt?, days?, orders?, origin? }：主角成為他的持約人（M4-contract-holder）：建 held[npc]、他的身分改成 bound、有人註冊 roster_add 就放進名冊。
//                       他不是在場的角色、是主角自己、或已經持有：整筆落空並提醒。債務契約一定要寫 debt。
//                       寫 gen（同掛點 npc.spawn）是生一位新的人再簽（0mq；傳奇「白槌之夜」擴張的三位）。
//   效果 contract_release { npc, stay? }：解約：held 拿掉、他的身分改回去、旗標 released:<npc>；沒有 stay 時之後的報告帶觸發點 released。沒有持有就落空。
//   效果 contract_term  { op: add／remove, rule?, npc? }（M7-engine-H BN15）：加或拿掉一條規矩。npc 寫了是主角持有的他那一份，沒寫是主角身上的。
//                       add 沒寫 rule 是持約人自己加一條：宵禁 22:00（已經有宵禁就落空）；remove 沒寫 rule 拿掉最後加的那一條，rule 只寫 kind 拿掉那一種的第一條。
//                       指定的服裝（rule.dress）不收：那要在簽約時給（contract_sign 的 rules），這裡只收要求（wearing）。對不上（沒有契約、重複、沒有那一條）整筆落空並提醒。
//   效果 order_state    { to: forced／delay／cancel／now, hours?, order?, order_kind?, npc? }（BN15）：改主角身上一條還沒了結的指令。沒寫 order、order_kind 是走到了的那一條，
//                       沒有就是最早送達的那一條。forced：改成強制（主角非自願關掉時只有差事與工作改得了）；delay：期限多 hours 小時（預設 24）；
//                       cancel：取消（了結、不算照做也不扣滿意，outcome.result 是 cancelled）；now：現在就要做（送達的變照做中、不指定地方、期限最多再兩小時）。
//                       now 先找剛逾期的那一條（了結還不到 RECALL_HOURS 小時，M7-engine-I BR3）：拉回照做中、種類照原本的、期限是現在起兩小時；逾期扣的滿意與處置不退。
//                       npc 寫了只收 cancel：清掉主角持有的他那一份的工作安排。
//   效果 contract_relation { to: 主僕關係／up, npc? }（BN15）：改主僕關係。npc 寫了是主角持有的他（照面板的限制：親密度不到 relation_min 只能名實相符）；
//                       沒寫是主角身上那一份（持約人決定，不看親密度）。up 是往上一階：名實相符 → 夥伴，其餘 → 戀人。
//   條件 contract       { side: bound／holder, type?, holder_kind?, npc? }：bound 是主角身上有管理級的契約；holder 是主角持有的（npc 寫了就是持有他）。
//   條件 order_pending  { order_kind? }（工單寫 kind?：條件自己的 kind 是條件的名字，所以指令的種類寫在 order_kind）：佇列裡有還沒了結的指令。

import type { Change, Condition, ConditionCtx, Effect, EffectCtx, EffectStepCtx, GameState, Kernel } from '../../core'
import { contentAllowed, isRecord, isSafeInt, spawnGenProblems } from '../../core'
import { ruleDressProblem } from './dress'
import { completePlan, endPlan, pushOrderPlan, resolveHolder, signPlan } from './plans'
import { holdNewPlan, holdPlan, nameOf, releasePlan } from './held'
import { relationBlock, ruleProblem, sameRule } from './holder'
import type { Contract, ContractExt, ContractRule, ContractType, Holder, Order, OrderKind, Place, Relation, RightLevel } from './model'
import {
  CONTRACT_CONDITION, END_EFFECT, HOLD_EFFECT, HOLDER_KINDS, RELEASE_EFFECT, ORIGIN_LEN, ORDER_DONE_EFFECT, ORDER_EFFECT, ORDER_KINDS, ORDER_NAME, placeProblems, ORDER_STATE_EFFECT, OWNER, PENDING_CONDITION, RELATIONS,
  RELATION_EFFECT, RELATION_NAME, RIGHT_EFFECT, RIGHT_LEVELS, RULE_EFFECT, RULE_TYPES, SIGN_EFFECT, CONTRACT_TYPES, allowedKinds, contractRules, deriveWeekday, extChange, extOf, forceable, isActive,
  isContractType, isOrderKind, isRelation, isRuleType, isText, nowOf, pcOf, ruleText, trimRecords,
} from './model'

const unknownFields = (raw: Record<string, unknown>, allowed: readonly string[]): string[] =>
  Object.keys(raw).filter((f) => f !== 'kind' && f !== 'asked' && !allowed.includes(f)).map((f) => `${f}：沒有這個欄位（可以寫：${allowed.join('、')}）`)

interface SignEffect extends Effect {
  holder: unknown
  type: ContractType
  orders?: OrderKind[]
  debt?: number
  days?: number
  relation?: Relation
  rules?: ContractRule[]
  report_weekday?: number
}
interface EndEffect extends Effect { how: string }
interface OrderEffect extends Effect { order_kind: OrderKind; place?: Place; hours?: number }
interface DoneEffect extends Effect { order_kind?: OrderKind; order?: string }
interface RightEffect extends Effect { holder: unknown; level: RightLevel; source: string }
interface HoldEffect extends Effect { npc?: string; gen?: Record<string, unknown>; type: ContractType; orders?: OrderKind[]; debt?: number; days?: number; origin?: string }
interface ReleaseEffect extends Effect { npc: string; stay?: boolean }
interface RuleEffect extends Effect { op: 'add' | 'remove'; rule?: ContractRule; npc?: string }
interface OrderStateEffect extends Effect { to: (typeof ORDER_STATE_TO)[number]; hours?: number; order?: string; order_kind?: OrderKind; npc?: string }
interface RelationEffect extends Effect { to: Relation | 'up'; npc?: string }
interface ContractCondition extends Condition { side: 'bound' | 'holder'; type?: ContractType; holder_kind?: Holder['kind']; npc?: string }
interface PendingCondition extends Condition { order_kind?: OrderKind }

export function installEffects(k: Kernel): void {
  // ---- contract_sign ----
  k.effects.register<SignEffect>({
    kind: SIGN_EFFECT, owner: OWNER, ai: false,
    validate(raw, ctx: EffectCtx) {
      const p: string[] = []
      const r = resolveHolder(k, ctx.state, raw.holder)
      // 只驗格式時存檔裡的角色查不到：寫成 id 的持約人只要是字串（M7-engine-H BO10）
      if (r.problem && !(ctx.formatOnly && isText(raw.holder))) p.push(`holder：${r.problem}`)
      if (!isContractType(raw.type)) p.push(`type 只能是 ${CONTRACT_TYPES.join('、')}`)
      if (raw.orders !== undefined && !(Array.isArray(raw.orders) && raw.orders.every(isOrderKind))) p.push(`orders 要是指令種類的陣列（${ORDER_KINDS.join('、')}）`)
      if (raw.debt !== undefined && !(isSafeInt(raw.debt) && raw.debt >= 0)) p.push('debt 要是 0 以上的整數')
      if (raw.type === 'debt' && !(isSafeInt(raw.debt) && raw.debt > 0)) p.push('債務契約要寫 debt（大於 0 的整數）')
      if (raw.type !== 'debt' && raw.debt !== undefined) p.push('只有債務契約有 debt')
      if (raw.days !== undefined && !(isSafeInt(raw.days) && raw.days >= 1 && raw.days <= 36500)) p.push('days 要是 1～36500 的整數')
      if (raw.relation !== undefined && !isRelation(raw.relation)) p.push(`relation 只能是 ${RELATIONS.join('、')}`)
      if (raw.rules !== undefined) {
        if (!Array.isArray(raw.rules)) p.push('rules 要是 { kind, value } 的陣列')
        else raw.rules.forEach((x, i) => {
          if (!isRecord(x) || !isRuleType(x.kind)) p.push(`rules[${i}].kind 只能是 ${RULE_TYPES.join('、')}`)
          else if (!(isText(x.value) || (typeof x.value === 'number' && Number.isFinite(x.value)))) p.push(`rules[${i}].value 要是字串或數字`)
          else if (ruleDressProblem(x)) p.push(`rules[${i}]：${ruleDressProblem(x)}`)
        })
      }
      if (raw.report_weekday !== undefined && !(isSafeInt(raw.report_weekday) && raw.report_weekday >= 0 && raw.report_weekday <= 6)) p.push('report_weekday 要是 0～6（0 是週一）')
      return [...p, ...unknownFields(raw, ['holder', 'type', 'orders', 'debt', 'days', 'relation', 'rules', 'report_weekday'])]
    },
    clamp(e, ctx: EffectStepCtx) {
      if (ctx.actor !== pcOf(ctx.state)) return { effect: null, note: { from: e.type, to: null, notice: '只有你自己能簽成契約人，這一筆沒有算。' } }
      if (extOf(ctx.state).mine) return { effect: null, note: { from: e.type, to: null, notice: '你身上已經有一份管理級的契約了，這一份沒有簽成。' } }
      return { effect: e }
    },
    toChanges: (e, ctx) => signPlan(k, ctx.state, ctx.actor, { ...e, holder: resolveHolder(k, ctx.state, e.holder).holder!, weekday: deriveWeekday(ctx.state) })?.changes ?? [],
    describe: (e, ctx) => signPlan(k, ctx.state, ctx.actor, { ...e, holder: resolveHolder(k, ctx.state, e.holder).holder!, weekday: deriveWeekday(ctx.state) })?.text ?? '什麼也沒有簽。',
  })

  // ---- contract_end ----
  k.effects.register<EndEffect>({
    kind: END_EFFECT, owner: OWNER, ai: false,
    validate: (raw) => [...(isText(raw.how) && raw.how.length <= 40 ? [] : ['how 要是一句短的代號（例：payoff、expired、released）']), ...unknownFields(raw, ['how'])],
    clamp: (e, ctx) => (extOf(ctx.state).mine && ctx.actor === pcOf(ctx.state) ? { effect: e } : { effect: null }),
    toChanges: (e, ctx) => endPlan(ctx.state, ctx.actor, e.how)?.changes ?? [],
    describe: (e, ctx) => endPlan(ctx.state, ctx.actor, e.how)?.text ?? '身上沒有契約可以解。',
  })

  // ---- order ----
  const orderProblem = (ctx: EffectStepCtx, kind: OrderKind): string | null => {
    const c = extOf(ctx.state).mine
    if (!c) return '你身上沒有管理級的契約，沒有人能下指令。'
    if (!allowedKinds(ctx.state, c, !ctx.state.rules.contentOff.includes('contract_dom')).includes(kind)) return `「${ORDER_NAME[kind]}」這一類的指令現在不會出現。`
    return null
  }
  k.effects.register<OrderEffect>({
    kind: ORDER_EFFECT, owner: OWNER, ai: false,
    validate(raw) {
      const p: string[] = []
      if (!isOrderKind(raw.order_kind)) p.push(`order_kind 只能是 ${ORDER_KINDS.join('、')}`)
      if (raw.place !== undefined) p.push(...placeProblems(raw.place, 'place'))
      if (raw.hours !== undefined && !(typeof raw.hours === 'number' && Number.isFinite(raw.hours) && raw.hours > 0 && raw.hours <= 24 * 90)) p.push('hours 要是大於 0 的小時數')
      return [...p, ...unknownFields(raw, ['order_kind', 'place', 'hours'])]
    },
    clamp: (e, ctx) => (orderProblem(ctx, e.order_kind) ? { effect: null } : { effect: e }),
    toChanges: (e, ctx) => pushOrderPlan(k, ctx.state, { kind: e.order_kind, now: nowOf(ctx.state), ...(e.place ? { place: e.place } : {}), ...(e.hours !== undefined ? { hours: e.hours } : {}) })?.changes ?? [],
    describe: (e, ctx) => pushOrderPlan(k, ctx.state, { kind: e.order_kind, now: nowOf(ctx.state), ...(e.place ? { place: e.place } : {}), ...(e.hours !== undefined ? { hours: e.hours } : {}) })?.text ?? '沒有人下指令。',
  })

  // ---- order_done ----
  const doneTarget = (ctx: EffectStepCtx, e: DoneEffect) => {
    const c = extOf(ctx.state).mine
    return c?.queue.filter((o) => (o.state === 'doing' || o.state === 'forced') && (e.order === undefined || o.id === e.order) && (e.order_kind === undefined || o.kind === e.order_kind)).sort((a, b) => a.issued - b.issued)[0]
  }
  k.effects.register<DoneEffect>({
    kind: ORDER_DONE_EFFECT, owner: OWNER, ai: false,
    validate(raw) {
      const p: string[] = []
      if (raw.order_kind !== undefined && !isOrderKind(raw.order_kind)) p.push(`order_kind 只能是 ${ORDER_KINDS.join('、')}`)
      if (raw.order !== undefined && !isText(raw.order)) p.push('order 要是指令的 id')
      return [...p, ...unknownFields(raw, ['order_kind', 'order'])]
    },
    clamp: (e, ctx) => (doneTarget(ctx, e) ? { effect: e } : { effect: null }),
    toChanges: (e, ctx) => {
      const t = doneTarget(ctx, e)
      return t ? (completePlan(k, ctx.state, ctx.actor, t.id)?.changes ?? []) : []
    },
    describe: (e, ctx) => {
      const t = doneTarget(ctx, e)
      return t ? (completePlan(k, ctx.state, ctx.actor, t.id)?.lines[0] ?? '') : '沒有進行中的指令可以收尾。'
    },
  })

  // ---- bridge_right ----
  k.effects.register<RightEffect>({
    kind: RIGHT_EFFECT, owner: OWNER, ai: false,
    validate(raw, ctx) {
      const p: string[] = []
      const r = resolveHolder(k, ctx.state, raw.holder)
      // 只驗格式時存檔裡的角色查不到：寫成 id 的持約人只要是字串（M7-engine-H BO10）
      if (r.problem && !(ctx.formatOnly && isText(raw.holder))) p.push(`holder：${r.problem}`)
      if (!(RIGHT_LEVELS as readonly unknown[]).includes(raw.level)) p.push(`level 只能是 ${RIGHT_LEVELS.join('、')}（管理級是契約，用 ${SIGN_EFFECT}）`)
      if (!(isText(raw.source) && raw.source.length <= 40)) p.push('source 要是一句短的代號（例：loan、insurance、subscription）')
      return [...p, ...unknownFields(raw, ['holder', 'level', 'source'])]
    },
    clamp(e, ctx) {
      const h = resolveHolder(k, ctx.state, e.holder).holder
      if (!h) return { effect: null }
      const dup = extOf(ctx.state).rights.some((r) => r.level === e.level && r.source === e.source && r.holder.kind === h.kind && r.holder.name === h.name)
      return { effect: dup ? null : e }
    },
    toChanges(e, ctx) {
      const ext = extOf(ctx.state)
      ext.rights.push({ holder: resolveHolder(k, ctx.state, e.holder).holder!, level: e.level, source: e.source })
      return [extChange(ext)]
    },
    describe: (e, ctx) => `${resolveHolder(k, ctx.state, e.holder).holder?.name ?? '有人'}拿到了你的${e.level === 'read' ? '讀取' : '限制'}級橋權。`,
  })

  // ---- contract_hold ----
  const holdOf = (ctx: Pick<EffectCtx, 'state' | 'actor'>, { gen, npc, ...e }: HoldEffect) =>
    gen ? holdNewPlan(k, ctx.state, ctx.actor, gen, e) : npc !== undefined ? holdPlan(k, ctx.state, ctx.actor, { ...e, npc }) : null
  k.effects.register<HoldEffect>({
    kind: HOLD_EFFECT, owner: OWNER, ai: false,
    validate(raw) {
      const p: string[] = []
      if (raw.gen !== undefined) {
        if (raw.npc !== undefined) p.push('npc（已經有的人）與 gen（生一位新的）只能寫一個')
        p.push(...spawnGenProblems(raw.gen, 'gen'))
      } else if (!isText(raw.npc)) p.push('npc 要是角色的 id（或寫 gen 生一位新的）')
      if (!isContractType(raw.type)) p.push(`type 只能是 ${CONTRACT_TYPES.join('、')}`)
      if (raw.orders !== undefined && !(Array.isArray(raw.orders) && raw.orders.every(isOrderKind))) p.push(`orders 要是指令種類的陣列（${ORDER_KINDS.join('、')}）`)
      if (raw.debt !== undefined && !(isSafeInt(raw.debt) && raw.debt >= 0)) p.push('debt 要是 0 以上的整數')
      if (raw.type === 'debt' && !(isSafeInt(raw.debt) && raw.debt > 0)) p.push('債務契約要寫 debt（大於 0 的整數）')
      if (raw.type !== 'debt' && raw.debt !== undefined) p.push('只有債務契約有 debt')
      if (raw.days !== undefined && !(isSafeInt(raw.days) && raw.days >= 1 && raw.days <= 36500)) p.push('days 要是 1～36500 的整數')
      if (raw.origin !== undefined && !(isText(raw.origin) && raw.origin.length <= ORIGIN_LEN)) p.push(`origin 要是一句話（最多 ${ORIGIN_LEN} 個字）`)
      return [...p, ...unknownFields(raw, ['npc', 'gen', 'type', 'orders', 'debt', 'days', 'origin'])]
    },
    clamp(e, ctx: EffectStepCtx) {
      if (ctx.actor !== pcOf(ctx.state)) return { effect: null, note: { from: e.type, to: null, notice: '只有你自己能成為持約人，這一筆沒有算。' } }
      if (e.gen) return holdOf(ctx, e) ? { effect: e } : { effect: null, note: { from: e.type, to: null, notice: '找不到合適的人，沒有簽成。' } }
      if (e.npc === undefined || e.npc === ctx.actor || !ctx.state.actors[e.npc]) return { effect: null, note: { from: e.type, to: null, notice: '找不到這個人，沒有簽成。' } }
      if (extOf(ctx.state).held[e.npc]) return { effect: null, note: { from: e.type, to: null, notice: '你已經是對方的持約人了，這一份沒有再簽。' } }
      return { effect: e }
    },
    toChanges: (e, ctx) => holdOf(ctx, e)?.changes ?? [],
    describe: (e, ctx) => holdOf(ctx, e)?.text ?? '什麼也沒有簽。',
  })

  // ---- contract_release ----
  k.effects.register<ReleaseEffect>({
    kind: RELEASE_EFFECT, owner: OWNER, ai: false,
    validate(raw) {
      const p: string[] = []
      if (!isText(raw.npc)) p.push('npc 要是角色的 id')
      if (raw.stay !== undefined && typeof raw.stay !== 'boolean') p.push('stay 要是布林值')
      return [...p, ...unknownFields(raw, ['npc', 'stay'])]
    },
    clamp: (e, ctx) => (ctx.actor === pcOf(ctx.state) && Object.hasOwn(extOf(ctx.state).held, e.npc) ? { effect: e } : { effect: null }),
    toChanges: (e, ctx) => releasePlan(ctx.state, e.npc, { stay: e.stay === true, note: true })?.changes ?? [],
    describe: (e, ctx) => releasePlan(ctx.state, e.npc, { stay: e.stay === true })?.text ?? '對方不是你持有契約的人。',
  })

  installChangeEffects(k)

  // ---- 條件 ----
  k.conditions.register<ContractCondition>({
    kind: CONTRACT_CONDITION, owner: OWNER,
    validate(raw) {
      const p: string[] = []
      if (raw.side !== 'bound' && raw.side !== 'holder') p.push("side 只能是 'bound'（主角是契約人）或 'holder'（主角是持約人）")
      if (raw.type !== undefined && !isContractType(raw.type)) p.push(`type 只能是 ${CONTRACT_TYPES.join('、')}`)
      if (raw.holder_kind !== undefined && !(HOLDER_KINDS as readonly unknown[]).includes(raw.holder_kind)) p.push(`holder_kind 只能是 ${HOLDER_KINDS.join('、')}`)
      if (raw.npc !== undefined && !isText(raw.npc)) p.push('npc 要是角色的 id')
      return p
    },
    test(c, { state }: ConditionCtx) {
      const ext = extOf(state)
      if (c.side === 'bound') {
        const m = ext.mine
        // npc 在契約人這一邊也收（M4-followups-2 第 11 項）：持約人是這個人（個人持約人的 holder.npc；勢力持約人沒有 npc，指定 npc 就不成立）
        return !!m && (c.type === undefined || m.type === c.type) && (c.holder_kind === undefined || m.holder.kind === c.holder_kind) && (c.npc === undefined || m.holder.npc === c.npc)
      }
      return Object.entries(ext.held).some(([id, h]) => (c.npc === undefined || id === c.npc) && (c.type === undefined || h.type === c.type) && (c.holder_kind === undefined || h.holder.kind === c.holder_kind))
    },
  })

  k.conditions.register<PendingCondition>({
    kind: PENDING_CONDITION, owner: OWNER,
    validate: (raw) => (raw.order_kind === undefined || isOrderKind(raw.order_kind) ? [] : [`order_kind 只能是 ${ORDER_KINDS.join('、')}`]),
    test: (c, { state }: ConditionCtx) => !!extOf(state).mine?.queue.some((o) => isActive(o) && (c.order_kind === undefined || o.kind === c.order_kind)),
  })
}

// ---- 改契約本身的效果（M7-engine-H BN15；dev/adr/0054 第四節） ----

const ORDER_STATE_TO = ['forced', 'delay', 'cancel', 'now'] as const
/** 持約人自己加一條時的預設規矩。 */
const DEFAULT_RULE: ContractRule = { kind: 'curfew', value: 22 }
/** order_state now：期限最多再幾分鐘。 */
const NOW_MINUTES = 120
const DELAY_HOURS_MAX = 24 * 30

/** 一個效果算好的結果：成了是改過的 ext 與那一句話，不成是原因。 */
type Plan = { ext: ContractExt; text: string } | { why: string }
const failed = (p: Plan): p is { why: string } => 'why' in p
const noteOf = (from: string, p: { why: string }) => ({ effect: null, note: { from, to: null, notice: p.why } })

/** 效果落在主角身上那一份（mine）或主角持有的他那一份（held[npc]，主角要是效果的對象）。 */
function contractIn(ext: ContractExt, state: GameState, actor: string, npc: string | undefined): Contract | undefined {
  if (npc === undefined) return ext.mine ?? undefined
  return actor === pcOf(state) && Object.hasOwn(ext.held, npc) ? ext.held[npc] : undefined
}

function rulePlan(k: Kernel, state: GameState, actor: string, e: RuleEffect): Plan {
  const ext = extOf(state)
  const c = contractIn(ext, state, actor, e.npc)
  if (!c) return { why: e.npc === undefined ? '你身上沒有管理級的契約，沒有規矩可以改。' : '對方不是你持有契約的人，規矩沒有改。' }
  const who = e.npc === undefined ? c.holder.name : null
  if (e.op === 'add') {
    const rule = e.rule ? { kind: e.rule.kind, value: e.rule.value, ...(e.rule.wearing ? { wearing: JSON.parse(JSON.stringify(e.rule.wearing)) as ContractRule['wearing'] } : {}) } : DEFAULT_RULE
    if (!e.rule && c.rules.some((r) => r.kind === 'curfew')) return { why: '契約上已經有宵禁了，這一次沒有再加規矩。' }
    if (c.rules.some((r) => sameRule(r, rule))) return { why: '這一條規矩已經寫在契約上了。' }
    c.rules.push(rule)
    return { ext, text: who ? `${who}在契約上加了一條規矩：${ruleText(k, rule)}。` : `你在${nameOf(state, e.npc!)}的契約上加了一條規矩：${ruleText(k, rule)}。` }
  }
  const at = e.rule ? c.rules.findIndex((r) => r.kind === e.rule!.kind && (e.rule!.value === undefined || r.value === e.rule!.value)) : c.rules.length - 1
  if (at < 0) return { why: '契約上沒有這一條規矩可以拿掉。' }
  const [gone] = c.rules.splice(at, 1)
  return { ext, text: who ? `${who}把契約上的一條規矩拿掉了：${ruleText(k, gone!)}。` : `你把${nameOf(state, e.npc!)}契約上的一條規矩拿掉了：${ruleText(k, gone!)}。` }
}

/** order_state now 拉得回來的「剛逾期」：逾期了結（強制的逾期或作廢）還不到這麼多小時的（M7-engine-I BR3；dev/adr/0056 第十節）。 */
export const RECALL_HOURS = 24

/** 剛逾期的那一條（BR3）：狀態 overdue、了結還不到 RECALL_HOURS 小時，最晚了結的那一條；寫了 order、order_kind 照寫的篩。 */
function recallTarget(c: Contract, e: Pick<OrderStateEffect, 'order' | 'order_kind'>, now: number): Order | undefined {
  const since = now - RECALL_HOURS * 60
  return c.queue
    .filter((o) => o.state === 'overdue' && o.closed !== undefined && o.closed >= since && o.closed <= now && (e.order === undefined || o.id === e.order) && (e.order_kind === undefined || o.kind === e.order_kind))
    .sort((a, b) => b.closed! - a.closed! || b.issued - a.issued)[0]
}

/**
 * order_state 對到的那一條：寫了 order、order_kind 照寫的；沒寫是走到了的那一條，沒有就是最早送達的。
 * to: now 先找剛逾期的那一條（BR3：ct_overdue_report 的「那條指令立刻進行」；逾期時引擎已經把它了結了），沒有才找還沒了結的。
 */
function stateTarget(c: Contract, e: Pick<OrderStateEffect, 'to' | 'order' | 'order_kind'>, now: number): Order | undefined {
  if (e.to === 'now') {
    const back = recallTarget(c, e, now)
    if (back) return back
  }
  const live = c.queue.filter((o) => isActive(o) && (e.order === undefined || o.id === e.order) && (e.order_kind === undefined || o.kind === e.order_kind)).sort((a, b) => a.issued - b.issued)
  return live.find((o) => o.arrived) ?? live[0]
}

function orderStatePlan(k: Kernel, state: GameState, actor: string, e: OrderStateEffect): Plan {
  const ext = extOf(state)
  if (e.npc !== undefined) {
    const h = contractIn(ext, state, actor, e.npc)
    if (!h) return { why: '對方不是你持有契約的人。' }
    if ((h as { job?: string }).job === undefined) return { why: `${nameOf(state, e.npc)}現在沒有安排工作，沒有東西可以取消。` }
    delete (ext.held[e.npc] as { job?: string }).job
    return { ext, text: `${nameOf(state, e.npc)}的工作安排取消了。` }
  }
  const c = ext.mine
  if (!c || actor !== pcOf(state)) return { why: '你身上沒有管理級的契約，沒有指令可以改。' }
  const now = nowOf(state)
  const o = stateTarget(c, e, now)
  if (!o) return { why: '沒有還沒了結的指令可以改。' }
  const name = ORDER_NAME[o.kind]
  if (e.to === 'forced') {
    if (o.state === 'forced') return { why: `這一條${name}已經是強制的了。` }
    if (!forceable(o.kind, contentAllowed(state.rules, 'pc_unwilling'))) return { why: `「${name}」這一類的指令不會被強制（「主角非自願」關著）。` }
    o.state = 'forced'
    return { ext, text: `${c.holder.name}把這一條${name}改成強制的了，橋會盯著你做完。` }
  }
  if (e.to === 'delay') {
    const hours = e.hours ?? 24
    o.deadline += Math.round(hours * 60)
    return { ext, text: `這一條${name}的期限多寬限了 ${hours} 小時。` }
  }
  if (e.to === 'cancel') {
    const text = `${c.holder.name}取消了這一條${name}。`
    o.state = 'done'
    o.closed = now
    o.outcome = { result: 'cancelled', text }
    trimRecords(c, contractRules(k).keep_records)
    return { ext, text }
  }
  // now：現在就要做；剛逾期的那一條拉回照做中（種類照原本的；逾期時扣的滿意與處置不退）
  if (o.state === 'overdue') {
    o.state = 'doing'
    delete o.closed
    delete o.lapsed
    delete o.outcome
    delete o.place
    o.deadline = now + NOW_MINUTES
    return { ext, text: `${c.holder.name}把那一條過了期限的${name}叫了回來：你現在就要去做。` }
  }
  if (o.state === 'sent') o.state = 'doing'
  delete o.place
  o.deadline = Math.min(o.deadline, now + NOW_MINUTES)
  return { ext, text: `${c.holder.name}要你現在就去做這一條${name}。` }
}

const UP: Record<Relation, Relation | null> = { formal: 'partner', partner: 'lover', play: 'lover', intense: 'lover', lover: null }

function relationPlan(k: Kernel, state: GameState, actor: string, e: RelationEffect): Plan {
  const ext = extOf(state)
  const c = contractIn(ext, state, actor, e.npc)
  if (!c) return { why: e.npc === undefined ? '你身上沒有管理級的契約。' : '對方不是你持有契約的人。' }
  const to = e.to === 'up' ? UP[c.relation] : e.to
  if (!to) return { why: '你們已經是戀人了，沒有再往上的關係。' }
  if (to === c.relation) return { why: `你們已經是「${RELATION_NAME[to]}」了。` }
  if (e.npc !== undefined) {
    const why = relationBlock(k, state, e.npc, to)
    if (why) return { why }
  }
  c.relation = to
  return { ext, text: e.npc === undefined ? `${c.holder.name}和你之間改成「${RELATION_NAME[to]}」。` : `你和${nameOf(state, e.npc)}之間改成「${RELATION_NAME[to]}」。` }
}

const changesOf = (p: Plan): Change[] => (failed(p) ? [] : [extChange(p.ext)])
const textOf = (p: Plan): string => (failed(p) ? p.why : p.text)

function installChangeEffects(k: Kernel): void {
  // ---- contract_term（M7-engine-I GH-4 改名；內容種類 contract_rule 不變） ----
  k.effects.register<RuleEffect>({
    kind: RULE_EFFECT, owner: OWNER, ai: false,
    validate(raw) {
      const p: string[] = []
      if (raw.op !== 'add' && raw.op !== 'remove') p.push('op 只能是 add（加一條）或 remove（拿掉一條）')
      if (raw.rule !== undefined) {
        const r = raw.rule as unknown
        if (!isRecord(r)) p.push('rule 要是 { kind, value, wearing? }')
        else if (r.dress !== undefined) p.push('rule.dress（指定的服裝）要在簽約時給（contract_sign 的 rules）；這個效果只收要求（wearing）')
        else if (raw.op === 'remove') {
          if (!isRuleType(r.kind)) p.push(`rule.kind 只能是 ${RULE_TYPES.join('、')}`)
          else if (r.value !== undefined && !(isText(r.value) || (typeof r.value === 'number' && Number.isFinite(r.value)))) p.push('rule.value 要是字串或數字（拿掉時可以不寫：拿掉那一種的第一條）')
        } else {
          const bad = ruleProblem(r)
          if (bad) p.push(`rule：${bad}`)
        }
      }
      if (raw.npc !== undefined && !isText(raw.npc)) p.push('npc 要是角色的 id（主角持有的那個人）')
      return [...p, ...unknownFields(raw, ['op', 'rule', 'npc'])]
    },
    clamp(e, ctx: EffectStepCtx) {
      const plan = rulePlan(k, ctx.state, ctx.actor, e)
      return failed(plan) ? noteOf(e.op, plan) : { effect: e }
    },
    toChanges: (e, ctx) => changesOf(rulePlan(k, ctx.state, ctx.actor, e)),
    describe: (e, ctx) => textOf(rulePlan(k, ctx.state, ctx.actor, e)),
  })

  // ---- order_state ----
  k.effects.register<OrderStateEffect>({
    kind: ORDER_STATE_EFFECT, owner: OWNER, ai: false,
    validate(raw) {
      const p: string[] = []
      if (!(ORDER_STATE_TO as readonly unknown[]).includes(raw.to)) p.push(`to 只能是 ${ORDER_STATE_TO.join('、')}`)
      if (raw.hours !== undefined && raw.to !== 'delay') p.push('hours 只有 to: delay 用得到')
      else if (raw.hours !== undefined && !(typeof raw.hours === 'number' && Number.isFinite(raw.hours) && raw.hours > 0 && raw.hours <= DELAY_HOURS_MAX)) p.push(`hours 要是大於 0、最多 ${DELAY_HOURS_MAX} 的小時數`)
      if (raw.order !== undefined && !isText(raw.order)) p.push('order 要是指令的 id')
      if (raw.order_kind !== undefined && !isOrderKind(raw.order_kind)) p.push(`order_kind 只能是 ${ORDER_KINDS.join('、')}`)
      if (raw.npc !== undefined) {
        if (!isText(raw.npc)) p.push('npc 要是角色的 id（主角持有的那個人）')
        else if (raw.to !== 'cancel') p.push('寫了 npc（主角持有的人）只收 to: cancel（清掉他的工作安排）')
        if (raw.order !== undefined || raw.order_kind !== undefined) p.push('寫了 npc 就不寫 order、order_kind（持約人那一面沒有指令的佇列）')
      }
      return [...p, ...unknownFields(raw, ['to', 'hours', 'order', 'order_kind', 'npc'])]
    },
    clamp(e, ctx: EffectStepCtx) {
      const plan = orderStatePlan(k, ctx.state, ctx.actor, e)
      return failed(plan) ? noteOf(e.to, plan) : { effect: e }
    },
    toChanges: (e, ctx) => changesOf(orderStatePlan(k, ctx.state, ctx.actor, e)),
    describe: (e, ctx) => textOf(orderStatePlan(k, ctx.state, ctx.actor, e)),
  })

  // ---- contract_relation ----
  k.effects.register<RelationEffect>({
    kind: RELATION_EFFECT, owner: OWNER, ai: false,
    validate(raw) {
      const p: string[] = []
      if (!(raw.to === 'up' || isRelation(raw.to))) p.push(`to 只能是 ${RELATIONS.join('、')} 或 up（往上一階）`)
      if (raw.npc !== undefined && !isText(raw.npc)) p.push('npc 要是角色的 id（主角持有的那個人）')
      return [...p, ...unknownFields(raw, ['to', 'npc'])]
    },
    clamp(e, ctx: EffectStepCtx) {
      const plan = relationPlan(k, ctx.state, ctx.actor, e)
      return failed(plan) ? noteOf(e.to, plan) : { effect: e }
    },
    toChanges: (e, ctx) => changesOf(relationPlan(k, ctx.state, ctx.actor, e)),
    describe: (e, ctx) => textOf(relationPlan(k, ctx.state, ctx.actor, e)),
  })
}
