// L6 角色：三條軌與餘韻的效果 hp、load、sink、afterglow（EVENTS 2.4 節；AI_TASKS 2.5 節）。落在 ctx.actor 身上，轉成核心的 actor.track 變更。
//
// 夾哪幾條看 ctx.level（核心算好的）與 ctx.combat（事件標了 combat 就不受「不會讓人倒下或瀕死」限制）：
//
// | 效果 | 內建（builtin） | 只擋格式的底線（floor） | 照上限（cap） |
// |---|---|---|---|
// | hp 扣 | 照寫的算（可以到 0） | 戰鬥外最少剩 1 | 戰鬥外最少剩 1 |
// | load 加 | 照寫的算 | 照寫的算 | 加完最多到感載上限 − 1 |
// | afterglow 加 | 最多疊到承受層數 | 最多疊到承受層數 | 一件事最多 +1 層，加完最多到承受層數 − 1 |
// | sink | 照寫的算 | 照寫的算 | 一件事合計 ±3 |
//
// 已經在邊界上時整筆拿掉並提醒。往回走的那一邊（補血不超過上限、其餘不低於 0）不論哪一級都照實際能動的量算，不另外提醒。
// ctx.state 是「這一批前面幾筆都套上去之後」的狀態，所以拆成幾筆給，結果和合成一筆一樣。

import type { Change, ClampNote, Effect, EffectBudget, EffectDef, EffectGuide, EffectStepCtx, Kernel } from '../../core'
import { isSafeInt, sinkRise, sinkStepOf } from '../../core'
import { OWNER } from './stats'

type TrackEffect = Effect & { amount: number }
type TrackKind = 'hp' | 'load' | 'sink' | 'afterglow'
type Bound = { to: number; limit?: number; notice?: string }

interface TrackSpec {
  kind: TrackKind
  /** 給 AI 看的寫法（EffectDef.guide；待修 #23） */
  guide: EffectGuide
  /** 一件事合計的上限（只在照上限夾的時候有） */
  budget?(e: TrackEffect, ctx: EffectStepCtx): Pick<EffectBudget, 'min' | 'max' | 'notice'> | null
  /** 照當下的狀態，這一筆實際可以是多少；有 notice 就是被夾了要提醒，沒有就是照實際能動的量、不提醒 */
  bound(amount: number, ctx: EffectStepCtx, k: Kernel): Bound
  describe(amount: number): string
}

const current = (ctx: EffectStepCtx, kind: TrackKind): number => ctx.state.actors[ctx.actor]?.[kind] ?? 0
/** 這一筆要不要受「不會讓人倒下或瀕死」限制 */
const guarded = (ctx: EffectStepCtx, levels: Array<EffectStepCtx['level']>): boolean => !ctx.combat && levels.includes(ctx.level)
/** 往回走的量不超過現在有的 */
const notBelowZero = (amount: number, now: number): Bound => ({ to: Math.max(amount, -now) })

const SPECS: TrackSpec[] = [
  {
    kind: 'hp',
    guide: { name: '生命', fields: { amount: '整數，正的回復、負的受傷' } },
    bound: (amount, ctx, k) => {
      const hp = current(ctx, 'hp')
      if (amount > 0) return { to: Math.min(amount, Math.max(0, k.stats.stat(ctx.state, ctx.actor, 'max_hp') - hp)) }
      // 格式的底線：AI 交出的結果在戰鬥外不會讓人倒下，扣完最少剩 1；原本就只剩 1 以下時不能再扣（設定關著也照擋）
      if (!guarded(ctx, ['floor', 'cap'])) return notBelowZero(amount, hp)
      const to = Math.max(amount, Math.min(0, 1 - hp))
      return to === amount ? { to } : { to, limit: 1, notice: to === 0 ? '你已經只剩一口氣了，這一下不會再傷到你。' : '這一下本來會讓你倒下，實際只剩一口氣。' }
    },
    describe: (n) => (n < 0 ? '生命：受了一點傷' : '生命：恢復了一些'),
  },
  {
    kind: 'load',
    guide: { name: '感載', fields: { amount: '整數，正的加、負的減' } },
    bound: (amount, ctx, k) => {
      const load = current(ctx, 'load')
      if (amount < 0) return notBelowZero(amount, load)
      // 不會讓人過載：加完最多到上限 − 1
      if (!guarded(ctx, ['cap'])) return { to: amount }
      const room = Math.max(0, k.stats.stat(ctx.state, ctx.actor, 'load_cap') - 1 - load)
      const to = Math.min(amount, room)
      return to === amount ? { to } : { to, limit: load + room, notice: to === 0 ? '你的感載已經繃到極限，這一下沒有再往上加。' : '這一下本來會讓你過載，實際只推到快撐不住的邊緣。' }
    },
    describe: (n) => (n > 0 ? '感載：往上衝了一截' : '感載：緩了下來'),
  },
  {
    kind: 'sink',
    guide: { name: '沉溺', fields: { amount: '整數，正的往下陷、負的往回拉' } },
    budget: (e, ctx) => (ctx.level !== 'cap' ? null : {
      min: -3, max: 3,
      notice: (to) => (to === 0 ? (e.amount > 0 ? '這一次已經往下陷得夠多了，這一筆沒有再算。' : '這一次已經往回拉得夠多了，這一筆沒有再算。') : e.amount > 0 ? '一次只會往下陷一點點，實際沒有那麼多。' : '一次只能往回拉一點點，實際沒有那麼多。'),
    }),
    // 往下降（amount < 0）不低於 sink_floor（義體、藥、調校把沉溺墊在下限上）：max(amount, 下限 − 現在)；已經在下限上（或比它低）的整筆拿掉並提醒。
    // 下限是 0（沒有人加）時就是不低於 0，和以前一樣、不提醒；只降到一半被下限擋住的照實際能動的量算，另外提醒一句「只拉到 N」（M4-followups-2 第 1 項）
    bound: (amount, ctx, k) => {
      // 往上加的那一邊：帶著 sink_resist 的人（調校）每次少 1 點、最少 1（M4-core-gaps 第 13 項；戰鬥裡的同一條在 run.gainSink）
      // 特質的衍生數值 sink_gain（沉溺每次上升 ±1，最少 1；M7-perk-stats）和 sink_resist 相加（核心的 sinkStepOf）
      if (amount >= 0) return { to: amount > 0 ? sinkRise(amount, sinkStepOf(k.stats, ctx.state, ctx.actor, k.passives.unitTags(ctx.state, ctx.actor))) : amount }
      const now = current(ctx, 'sink')
      const floor = k.stats.stat(ctx.state, ctx.actor, 'sink_floor')
      if (floor <= 0) return notBelowZero(amount, now)
      const to = Math.min(0, Math.max(amount, floor - now))
      // 說清楚是「往回拉的那一筆」、下限多少、哪幾件造成的（0f3；來源取 sink_floor 的每一筆加項的名字：義體、藥、調校……）
      const by = floorSources(k, ctx)
      if (to === 0) return { to, limit: floor, notice: `沉溺往回拉的這一筆沒有算：你的沉溺下限是 ${floor}${by}，已經沒有再往下拉的空間。` }
      return to === amount ? { to } : { to, limit: floor, notice: `沉溺往回拉的這一筆只拉到 ${floor}：下限是 ${floor}${by}。` }
    },
    describe: (n) => (n > 0 ? '沉溺：往下陷了一點' : '沉溺：往回拉一點'),
  },
  {
    kind: 'afterglow',
    guide: { name: '餘韻', fields: { amount: '整數，正的疊一層、負的退一層' } },
    // AI 給的一件事最多 +1 層
    budget: (_e, ctx) => (!guarded(ctx, ['cap']) ? null : {
      min: -Infinity, max: 1,
      notice: (to) => (to === 0 ? '餘韻一次最多疊一層，這一筆沒有再往上疊。' : '餘韻一次最多疊一層，實際只多了一層。'),
    }),
    bound: (amount, ctx, k) => {
      const now = current(ctx, 'afterglow')
      if (amount < 0) return notBelowZero(amount, now)
      const cap = k.stats.stat(ctx.state, ctx.actor, 'afterglow_cap')
      // 內建的可以疊滿，但不會超過承受層數
      if (!guarded(ctx, ['cap'])) return { to: Math.min(amount, Math.max(0, cap - now)) }
      // 不能疊滿：加完最多到上限 − 1
      const room = Math.max(0, cap - 1 - now)
      const to = Math.min(amount, room)
      return to === amount ? { to } : { to, limit: now + room, notice: to === 0 ? '你身上的餘韻已經快疊滿了，這一下沒有再往上疊。' : '這一下本來會讓餘韻疊滿，實際只疊到快滿的地方。' }
    },
    describe: (n) => (n > 0 ? '餘韻：又疊了一層上去' : '餘韻：退了下來'),
  },
]

/** 沉溺下限的來源（給提醒用）：「（來自：A（3）、B（2））」；數字放括號裡，名字本身結尾是數字（蜂巢通用型-100）時才不會黏在一起；每一筆加項帶自己的名字，同名的併起來、最多列三件。查不到來源回空字串。 */
function floorSources(k: Kernel, ctx: EffectStepCtx): string {
  const sum = new Map<string, number>()
  for (const p of k.stats.statParts(ctx.state, ctx.actor, 'sink_floor')) if (p.source !== 'base' && p.value > 0) sum.set(p.label, (sum.get(p.label) ?? 0) + p.value)
  const list = [...sum].map(([name, n]) => `${name}（${n}）`)
  if (list.length === 0) return ''
  return `（來自：${list.slice(0, 3).join('、')}${list.length > 3 ? ` 等 ${list.length} 件` : ''}）`
}

function toDef(spec: TrackSpec, k: Kernel): EffectDef<TrackEffect> {
  return {
    kind: spec.kind, owner: OWNER,
    guide: spec.guide,
    validate: (raw) => (isSafeInt(raw.amount) && raw.amount !== 0 ? [] : ['amount 要是不為 0 的整數（不能大到失真）']),
    budget: (e, ctx) => {
      const b = spec.budget?.(e, ctx)
      return b ? { ...b, group: `${spec.kind}:${ctx.actor}`, amount: e.amount, resize: (amount) => ({ ...e, amount }) } : null
    },
    clamp: (e, ctx) => {
      const r = spec.bound(e.amount, ctx, k)
      const effect = r.to === 0 ? null : r.to === e.amount ? e : { ...e, amount: r.to }
      const note: Omit<ClampNote, 'path'> | undefined = r.notice ? { from: e.amount, to: r.to, limit: r.limit, notice: r.notice } : undefined
      return note ? { effect, note } : { effect }
    },
    toChanges: (e, ctx): Change[] => [{ op: 'actor.track', id: ctx.actor, track: spec.kind, delta: e.amount }],
    describe: (e) => spec.describe(e.amount),
  }
}

export function installEffects(k: Kernel): void {
  for (const spec of SPECS) k.effects.register(toDef(spec, k))
}
