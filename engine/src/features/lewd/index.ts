// L6 功能：橋參數、傾向、豔名（LEWD_SYSTEM 第 1、1.1、5、9 節；CORE_RULES 4.2 節；DATA 第 8 節；dev/adr/0016 第三節、G10、G14；dev/work/M2-lewd.md）。
//
// 橋參數是硬體（敏感度、耐受、慾求、馴化，各 0～100，存在 actor.ext.bridge；沒有橋的人是 null）；傾向是這個人喜歡什麼（actor.ext.tendency：
// 四條軸有等級、標籤只有沒有／潛在／有／深）；豔名是每一區各自記的量表。這個功能沒有自己的報告：改狀態都走效果與核心的 actor.ext 變更。
// 自己的狀態只有 state.ext.lewd：這一週各區照 fame_weekly 加了幾點（fame.ts）。
//
// 接上核心的地方：
//   內容  tendency_tag（{ id, name, axis }，清單是內容）、lewd_rule（id: default，蓋掉內建的規則數字）
//   效果  bridge（{ param, amount }；AI 的一件事最多一項 +1（−1 同）、超過 0～100 夾住、沒有橋的人落空並提醒）
//         tendency（{ tag, to? }；沒有／潛在 → 有，那一軸累積一點；有或深 → 那一軸累積一點；點數到門檻軸升一級；to: 'deep' 只有內建的收，AI 與玩家要的整筆拿掉；
//                   玩家在內容篩選關掉的標籤整筆拿掉並提醒）
//         fame_weekly（{ amount, key? }；算進每區每週上限的豔名：有人看的成人場景、成人階段的打工；只有內建的收；fame.ts）
//   條件  bridge（{ param, min?, max? }，看有效值）、has_bridge、tendency_tag（{ tag, state? }，預設有或深）、tendency_axis（{ axis, min?, max? }）；看誰：ctx.actor ?? 主角
//   量表  fame（豔名：照區、0～100、AI 的上限 ±5）；往上加的量乘區的 fame_mult，再乘 (1 + 主角的 fame_gain_pct ÷ 100)
//   衍生  fame_gain_pct（豔名的上升多幾 %：基礎 0、0～300；調校的 fame_double 給 +100；M7-tuning-engine E10）
//   衍生  bridge_sensitivity、bridge_tolerance、bridge_craving、bridge_docility：基礎是 ext.bridge 的值（0～100），義體、藥物、調校用被動效果（k.passives）或 addStatProvider 加上去；
//         有效值就是這個數字（0～200，來源合計不另外夾；dev/adr/0019 P14）：核心的戰鬥單位、角色的感載上限、場景、bridgeOf 都讀它
//         afterglow_cap 加一個 provider：耐受的效力每 40 點 +1 層。感載上限那一半（耐受 ÷ 2）角色的功能已經算了，這裡不碰
//   檢定  修正：帶 infiltrate 標籤的檢定，主角在這一區的豔名每 25 點 −1，身上有 masked 時沒有（ADR G10）
//   戰鬥  unit.ready：有橋的人慾求高於 60，開戰帶著（慾求 − 60）÷ 4 點感載，最多到感載上限的一半（ADR G14）
//   建角  creation.step 的 lifepath（第 5 步）：出身資料多讀 tendency?（軸與標籤）、fame?（區 → 豔名），回答生命軌跡的傾向、軸、橋參數與自己挑的潛在性癖（creation.ts）
//   掛鉤  report.before：報告裡新增主角而沒有 bridge 這一欄，補預設值；save.loaded：讀進來的主角沒有 bridge 這一欄也補（有欄位而是 null 的是沒有橋，不動）
//         image.subject：主角在這一區的豔名到門檻時給生圖的氣質（allure；subject.ts，0ek-8）

import type { Change, Condition, Effect, Feature, Kernel } from '../../core'
import { ContentError, clone, contentAllowed, districtMods, hasHabit, isRecord, isSafeInt, meterOf } from '../../core'
import { answerCreation, originProblems } from './creation'
import { answerSubject } from './subject'
import { installFame } from './fame'
import type { Axis, BridgeParam, TagEntry, TagState } from './model'

/** 豔名的上升多幾 %（主角身上的衍生數值；調校的 fame_double 給 +100）。名字是約定：tuning 照字串給，不 import 這裡。 */
export const FAME_GAIN_STAT = 'fame_gain_pct'
export const FAME_GAIN_MAX = 300
export { ALLURE_ROWS, allureOf } from './subject'
export { FAME_WEEKLY, LEWD_EXT, fameThisWeek } from './fame'
import {
  AXES, AXIS_NAME, BRIDGE_EFFECTIVE_MAX, BRIDGE_PARAMS, INFILTRATE_TAG, MASKED, OWNER, PARAM_NAME, RULE_KIND, TAG_KIND, TOLERANCE_POWER_STAT, baseBridge, bridgeOf, bridgePowerOf, hasCondition, isAxis, isParam, lewdRules,
  paramStatId, readBridge, ruleProblems, stepTendency, tagProblems, tagStateOf, tendencyOf,
} from './model'

export {
  AXES, AXIS_NAME, BRIDGE_EFFECTIVE_MAX, BRIDGE_PARAMS, DEFAULT_LEWD_RULES, INFILTRATE_TAG, MASKED, PARAM_NAME, RULE_KIND, TAG_KIND, TAG_STATES,
  baseBridge, bridgeOf, bridgeParamEffect, bridgePowerOf, emptyTendency, hasCondition, hasTag, lewdRules, paramStatId, powerOf, readBridge, stepTendency, stepTendencyFree, tagStateOf, tendencyOf,
} from './model'
export type { Axis, BridgeParam, BridgeParamView, BridgeRecord, BridgeView, LewdRules, TagEntry, TagState, TendencyRecord, TendencyStep } from './model'

interface BridgeEffect extends Effect { param: BridgeParam; amount: number }
interface TendencyEffect extends Effect { tag: string; to?: 'deep' }

const signed = (n: number): string => (n > 0 ? `+${n}` : `−${-n}`)
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const rangeOk = (raw: Record<string, unknown>): string[] => (['min', 'max'] as const).filter((f) => raw[f] !== undefined && typeof raw[f] !== 'number').map((f) => `${f} 要是數字`)
const inRange = (v: number, c: { min?: number; max?: number }): boolean => (c.min === undefined || v >= c.min) && (c.max === undefined || v <= c.max)

export const lewdFeature: Feature = {
  id: OWNER,
  install(k: Kernel) {
    k.content.defineKind({ kind: TAG_KIND, owner: OWNER, validate: tagProblems })
    k.content.defineKind({ kind: RULE_KIND, owner: OWNER, overridable: true, validate: ruleProblems })

    // ---- 豔名（LEWD_SYSTEM 第 5 節）：照區、0～100、AI 一件事最多 ±5 ----
    k.meters.define({ kind: 'fame', owner: OWNER, name: '豔名', min: 0, max: 100, start: 0, keyed: 'district', cap: { down: 5, up: 5 },
      // 區域狀態的 fame_mult（祭典等；DOWNTIME 6.2 節）：只算往上加的；量表的鍵就是區，所以看那一區的狀態（不是主角所在的區）
      // 主角的 fame_gain_pct（調校的 fame_double 給 +100）再乘上去，也只算往上加的（M7-tuning-engine E10；dev/adr/0059）
      adjust: (state, key, delta) => (delta > 0 ? delta * districtMods(k, state, { district: key }).fame_mult * (1 + fameGainPct(state) / 100) : delta),
    })
    k.stats.defineStat({ id: FAME_GAIN_STAT, owner: OWNER, name: '豔名的上升（%）', base: () => 0, min: 0, max: FAME_GAIN_MAX })
    const fameGainPct = (state: Parameters<Kernel['stats']['stat']>[0]): number => (state.pc && state.actors[state.pc] ? k.stats.stat(state, state.pc, FAME_GAIN_STAT) : 0)

    installFame(k)

    // ---- 衍生數值 ----
    for (const p of BRIDGE_PARAMS) {
      k.stats.defineStat({
        id: paramStatId(p), owner: OWNER, name: PARAM_NAME[p], max: BRIDGE_EFFECTIVE_MAX,
        base: (state, actor) => readBridge(state.actors[actor]?.ext.bridge, lewdRules(k))?.[p] ?? 0,
      })
    }
    // 耐受的效力（0ic）：和承受層數一樣，超過 100 的部分邊際遞減。感載上限 = 20 ＋ 耐受 ÷ 2 ＋ …（CORE_RULES 4.2 節「耐受是橋參數，見 LEWD_SYSTEM 第 1 節」，
    // LEWD_SYSTEM 第 1 節的橋參數「超過 100 的邊際遞減」）：features/character 的感載上限讀這個，不讀原值。沒有橋的人沒有遞減，照有效值
    k.stats.defineStat({
      id: TOLERANCE_POWER_STAT, owner: OWNER, name: '耐受的效力', min: 0,
      base: (state, actor) => bridgePowerOf(k, state, actor, 'tolerance') ?? (k.stats.hasStat(paramStatId('tolerance')) ? k.stats.stat(state, actor, paramStatId('tolerance')) : 0),
    })
    // 耐受每 40 點承受層數 +1（CORE_RULES 4.2 節）；機制用效力（超過 100 的部分遞減）。感載上限那一半角色的功能已經算了
    // 只算耐受這一項（bridgePowerOf；0dj）：數字和 bridgeOf(...).tolerance.power 一樣，不必把四項的衍生數值都算一遍
    k.stats.addStatProvider('afterglow_cap', OWNER, (state, actor) => {
      const power = bridgePowerOf(k, state, actor, 'tolerance')
      const layers = power !== null ? Math.floor(power / lewdRules(k).tolerance_per_layer) : 0
      return layers > 0 ? [{ label: '耐受', value: layers, source: 'bridge' }] : []
    })

    // ---- 豔名「被認出來」（ADR G10）：帶 infiltrate 標籤的檢定，這一區的豔名每 25 點 −1；戴著面具不算 ----
    k.stats.addCheckModifier(OWNER, (state, actor, ctx) => {
      if (actor !== state.pc || !ctx.tags.includes(INFILTRATE_TAG) || hasCondition(state, state.actors[actor], MASKED)) return []
      const r = lewdRules(k)
      const penalty = Math.floor(meterOf(k, state, 'fame') / r.fame_step) * r.fame_penalty
      return penalty > 0 ? [{ label: '被認出來', value: -penalty, source: 'fame' }] : []
    })

    // ---- 慾求高於 60 開戰就帶著感載（ADR G14）：不超過感載上限的一半。取「至少這麼多」而不是再加，連打幾場不會越堆越高 ----
    k.battle.on('unit.ready', OWNER, ({ run, unit }) => {
      if (!unit.actor || !unit.load) return
      const v = bridgeOf(k, run.state, unit.actor)
      if (!v) return
      const r = lewdRules(k)
      const carried = Math.min(Math.floor((v.craving.power - r.craving_threshold) / r.craving_divisor), Math.floor(unit.load.max / 2))
      if (carried > unit.load.now) unit.load.now = carried
    })

    // ---- 效果：bridge ----
    k.effects.register<BridgeEffect>({
      kind: 'bridge', owner: OWNER,
      guide: { name: '橋參數', fields: { param: 'sensitivity、tolerance、craving、docility 其中一個（必填）', amount: '整數，正的加、負的減' } },
      validate: (raw) => [
        ...(isParam(raw.param) ? [] : [`param 要是 ${BRIDGE_PARAMS.join('、')} 其中一個`]),
        ...(isSafeInt(raw.amount) ? [] : ['amount 要是整數']),
      ],
      // AI 的一件事最多一項 +1（往下同樣最多 −1）：同一個方向的所有筆加起來才比，超過的從最後幾筆往回扣
      budget(e, ctx) {
        if (ctx.level !== 'cap' || e.amount === 0) return null
        return {
          group: e.amount > 0 ? 'bridge:up' : 'bridge:down', amount: e.amount,
          min: e.amount > 0 ? -Infinity : -1, max: e.amount > 0 ? 1 : Infinity,
          resize: (to) => ({ ...e, amount: to }),
          notice: (to) => (to === 0 ? '一件事最多只收一項橋參數的變化（一點），這一筆沒有算。' : `一件事最多只收一項橋參數的變化（一點），這一筆只算了 ${Math.abs(to)} 點。`),
        }
      },
      // 沒有橋的人落空；加減之後夾在 0～100（到頭的不提醒，整筆拿掉）
      clamp(e, ctx) {
        const base = baseBridge(k, ctx.state, ctx.actor)
        if (!base) return { effect: null, note: { from: e.amount, to: 0, notice: '這個人沒有橋，橋參數的變化沒有地方落，所以沒有算。' } }
        const to = Math.max(0, Math.min(100, base[e.param] + e.amount)) - base[e.param]
        return { effect: to === 0 ? null : to === e.amount ? e : { ...e, amount: to } }
      },
      // 只改這一項參數：ext.bridge 裡別人的鍵（橋的容量 capacity 這類）原樣留著
      toChanges: (e, ctx): Change[] => {
        const base = baseBridge(k, ctx.state, ctx.actor)!
        const raw = ctx.state.actors[ctx.actor]?.ext.bridge
        return [{ op: 'actor.ext', id: ctx.actor, key: 'bridge', value: { ...(isRecord(raw) ? clone(raw) : {}), ...base, [e.param]: base[e.param] + e.amount } }]
      },
      describe: (e) => `橋參數：${PARAM_NAME[e.param]} ${signed(e.amount)}`,
    })

    // ---- 效果：tendency ----
    const tagName = (tag: string): string => k.content.get<TagEntry>(TAG_KIND, tag)?.name ?? tag
    k.effects.register<TendencyEffect>({
      kind: 'tendency', owner: OWNER,
      guide: { name: '傾向', fields: { tag: '傾向標籤的 id（必填）' } },
      validate: (raw, ctx) => [
        ...(isText(raw.tag) ? (ctx.content.has(TAG_KIND, raw.tag) ? [] : [`tag：查不到 ${raw.tag} 這個傾向標籤`]) : ['tag 要是傾向標籤的 id']),
        ...(raw.to === undefined || raw.to === 'deep' ? [] : ["to 只能是 'deep'（沒寫就是一般的累積）"]),
      ],
      // 一件事同一個標籤最多長一點（EVENTS 2.4 節「一個標籤一點」；每個標籤各一組，拆成幾筆給也一樣；B036）。內建的照寫的算
      budget: (e, ctx) => (ctx.level === 'cap'
        ? { group: `tendency:${e.tag}`, amount: 1, min: -Infinity, max: 1, resize: () => e, notice: () => `同一件事裡「${tagName(e.tag)}」這個傾向最多長一點，多的沒有算。` }
        : null),
      clamp(e, ctx) {
        const drop = (notice: string) => ({ effect: null, note: { from: e.tag, to: null, limit: 'tendency', notice } })
        // 內容篩選關掉的標籤不會長（LEWD_SYSTEM 1.1、第 9 節）
        if (!contentAllowed(ctx.state.rules, e.tag)) return drop(`「${tagName(e.tag)}」這個題材被你的內容篩選關掉了，所以沒有算。`)
        const rules = lewdRules(k)
        const t = tendencyOf(ctx.state, ctx.actor, rules)
        const axis = k.content.require<TagEntry>(TAG_KIND, e.tag).axis
        if (e.to === 'deep') {
          // 「有」變成「深」只能由內建的事件明寫（AI 給的、玩家要求的都不收）
          if (ctx.level !== 'builtin') return drop(`傾向變成「深」只能由事件寫明，「${tagName(e.tag)}」這一筆沒有算。`)
          const st = tagStateOf(t, e.tag)
          if (st === 'deep') return { effect: null }
          if (st !== 'has') return drop(`你還沒有「${tagName(e.tag)}」這個傾向，沒辦法直接變成「深」，所以沒有算。`)
        }
        return { effect: stepTendency(t, e.tag, axis, rules, e.to) ? e : null }
      },
      toChanges(e, ctx): Change[] {
        const rules = lewdRules(k)
        const axis = k.content.require<TagEntry>(TAG_KIND, e.tag).axis
        const step = stepTendency(tendencyOf(ctx.state, ctx.actor, rules), e.tag, axis, rules, e.to)!
        return [{ op: 'actor.ext', id: ctx.actor, key: 'tendency', value: step.next }]
      },
      describe(e, ctx) {
        const rules = lewdRules(k)
        const axis = k.content.require<TagEntry>(TAG_KIND, e.tag).axis
        const step = stepTendency(tendencyOf(ctx.state, ctx.actor, rules), e.tag, axis, rules, e.to)!
        const name = tagName(e.tag)
        const head = step.did === 'deep' ? `傾向：「${name}」變成了「深」` : step.did === 'new' ? `傾向：多了「${name}」` : step.did === 'reveal' ? `傾向：「${name}」被揭開了` : `傾向：${AXIS_NAME[axis]}累積了一點（${name}）`
        return step.levelUp === null ? head : `${head}，${AXIS_NAME[axis]}升到 ${step.levelUp} 級`
      },
    })

    // ---- 條件（看誰：ctx.actor ?? 主角）----
    const whose = (ctx: { state: { pc: string | null }; actor?: string }) => ctx.actor ?? ctx.state.pc ?? ''
    k.conditions.register<Condition & { param: BridgeParam; min?: number; max?: number }>({
      kind: 'bridge', owner: OWNER,
      validate: (raw) => [...(isParam(raw.param) ? [] : [`param 要是 ${BRIDGE_PARAMS.join('、')} 其中一個`]), ...rangeOk(raw)],
      // 看有效值；沒有橋的人不成立
      test: (c, ctx) => {
        const v = bridgeOf(k, ctx.state, whose(ctx))
        return !!v && inRange(v[c.param].value, c)
      },
    })
    k.conditions.register({ kind: 'has_bridge', owner: OWNER, validate: () => [], test: (_c, ctx) => baseBridge(k, ctx.state, whose(ctx)) !== null })
    k.conditions.register<Condition & { tag: string; state?: TagState | 'none' }>({
      kind: 'tendency_tag', owner: OWNER,
      validate: (raw) => [
        ...(isText(raw.tag) ? [] : ['tag 要是傾向標籤的 id']),
        ...(raw.state === undefined || ['latent', 'has', 'deep', 'none'].includes(raw.state as string) ? [] : ["state 要是 'latent'、'has'、'deep'、'none' 其中一個（沒寫是有或深）"]),
      ],
      test: (c, ctx) => {
        const raw = tagStateOf(tendencyOf(ctx.state, whose(ctx), lewdRules(k)), c.tag)
        // 暫時的習慣 habit:<傾向>（EVENTS 2.4 節；M7-engine-B）：一週內那個標籤視為「有」（深的照深）
        const st = raw !== 'deep' && hasHabit(ctx.state, whose(ctx), c.tag) ? 'has' : raw
        return c.state === undefined ? st === 'has' || st === 'deep' : c.state === 'none' ? st === null : st === c.state
      },
      // 名字從內容種類 tendency_tag 查，查不到用通用句，不露 id（M6 收尾修正批・乙 10）
      describe: (c) => {
        const name = k.content.hasKind(TAG_KIND) ? (k.content.get<TagEntry>(TAG_KIND, c.tag)?.name ?? null) : null
        const subject = name ? `「${name}」` : '指定'
        return c.state === 'none' ? `不能有${subject}的傾向` : c.state === 'latent' ? `要有${subject}的傾向在心底隱隱作動` : c.state === 'deep' ? `要有${subject}的傾向，而且很深` : `要有${subject}的傾向`
      },
    })
    k.conditions.register<Condition & { axis: Axis; min?: number; max?: number }>({
      kind: 'tendency_axis', owner: OWNER,
      validate: (raw) => [...(isAxis(raw.axis) ? [] : [`axis 要是 ${AXES.join('、')} 其中一個`]), ...rangeOk(raw)],
      test: (c, ctx) => inRange(tendencyOf(ctx.state, whose(ctx), lewdRules(k)).axes[c.axis], c),
    })

    const defaultBridge = (): Record<BridgeParam, number> => {
      const v = lewdRules(k).default_bridge
      return { sensitivity: v, tolerance: v, craving: v, docility: v }
    }

    // ---- 開新局、讀檔：主角沒有 bridge 這一欄就補預設（建角給的值已經寫在欄位裡；null 是沒有橋，不動）----
    k.hooks.on('report.before', OWNER, ({ draft }) => {
      const out: Change[] = []
      for (const c of draft.changes) {
        const a = c.op === 'actor.add' ? (c.actor as { id: string; role: string; ext: Record<string, unknown> }) : null
        if (a && a.role === 'pc' && a.ext?.bridge === undefined) out.push({ op: 'actor.ext', id: a.id, key: 'bridge', value: defaultBridge() })
      }
      return out.length ? out : undefined
    })
    k.hooks.on('save.loaded', OWNER, ({ state }) => {
      const pc = state.pc ? state.actors[state.pc] : undefined
      return pc && pc.ext.bridge === undefined ? [{ op: 'actor.ext', id: pc.id, key: 'bridge', value: defaultBridge() }] : undefined
    })

    // ---- 生圖的人物資料（0ek-8）：主角在這一區的豔名換成氣質（allure；subject.ts） ----
    k.hooks.on('image.subject', OWNER, ({ state, subject }) => answerSubject(k, state, subject))

    // ---- 建角的第 5 步（M4-creation-lifepath）：出身的固定傾向與豔名、生命軌跡的傾向與橋參數、自己挑的潛在性癖（掛點 creation.step 由 features/creation 宣告，這裡只認名字；creation.ts） ----
    ;(k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (payload: never) => unknown) => void)('creation.step', OWNER, ((p: Parameters<typeof answerCreation>[1]) => answerCreation(k, p)) as never)
  },

  // 出身資料多讀的兩欄（tendency、fame）格式要對
  ready(k: Kernel) {
    const problems = originProblems(k)
    if (problems.length > 0) throw new ContentError(problems)
  },
}
