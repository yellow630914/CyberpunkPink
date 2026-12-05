// L6 功能 commission：事件效果 commission_mod（M7-engine-I GH-11；dev/adr/0056 第八節）。
// 委託副本內的事件改後面一個階段的難度、場景的開場，或讓雇主不滿。取代內容原本寫的旗標 cm:extra_elite、cm:extra_minion、cm:suppress_elites、
// cm:last_stage_harder、cm:client_upset、cm:fit_start、cm:goal_start（那些旗標沒有人讀）。只在副本裡（state.ext.commission 有、還沒做完）。
//
//   { extra_elite?: 1～4, extra_minion?: 1～4, suppress_elites?: 1～4, harder?: true, fit_start?: −50～50, goal_start?: 1～100, client_upset?: true, stage?: next | last }
//
//   extra_elite、extra_minion   那一段現實面的主遭遇多幾個精英、雜兵（目標勢力；放在這一段遭遇的那個保全崗）
//   suppress_elites             主遭遇多幾個鎮溺隊（SUPPRESS_FACTION）的精英
//   harder                      那一段變難一級：和警戒滿格同一個效果（遭遇的等級 + hard_grade_up，最高 V；內海與輿論面的 setup.grade 也升），兩個都有只算一次
//   fit_start、goal_start      那一段的場景（目標是 scene 的現實面）開場契合加減、目的進度起始
//   client_upset                雇主不滿：收尾的評價 −1（rating_parts.client），result 帶 client_upset: true（給背刺檢查與中間人讀）；不看 stage
//   stage                       next 是下一個階段，last（預設）是最後一個階段；last 而現在就在最後一個階段：還沒開打的部分照算，已經開打的那一類不算
//
// 同一段好幾筆的數字相加（遭遇最多多出 MOD_MAX 個，契合夾在 −50～50，目的進度夾在 0～100）。
// 對不上的那一類（沒有那一段、那一段沒有現實面或場景、已經開打）去掉並提醒；全部對不上整筆落空。
// 怎麼算都在 planMod（純函式）：clamp、toChanges、describe 看的是同一份狀態，算出來的一樣。

import type { Effect, Kernel } from '../../core'
import { clone, isSafeInt } from '../../core'
import type { EventMod, Run } from './model'
import { OWNER, readRun, runChange, stagesOf } from './model'

export const MOD_EFFECT = 'commission_mod'
export const MOD_STAGES = ['next', 'last'] as const
export type ModStage = (typeof MOD_STAGES)[number]
/** 遭遇類的三個鍵，每一個最多幾個 */
export const MOD_MAX = 4
export const MOD_FIT_MAX = 50

export interface CommissionModEffect extends Effect {
  extra_elite?: number
  extra_minion?: number
  suppress_elites?: number
  harder?: true
  fit_start?: number
  goal_start?: number
  client_upset?: true
  stage?: ModStage
}

/** 作用在遭遇的鍵（那一段開地圖或開別的面時算） */
const FIGHT_KEYS = ['extra_elite', 'extra_minion', 'suppress_elites', 'harder'] as const
/** 作用在場景的鍵（那一段開場景時算） */
const SCENE_KEYS = ['fit_start', 'goal_start'] as const
export const MOD_KEYS = [...FIGHT_KEYS, ...SCENE_KEYS, 'client_upset'] as const
const FIELDS = ['kind', 'asked', ...MOD_KEYS, 'stage'] as const

type StagedKey = (typeof FIGHT_KEYS)[number] | (typeof SCENE_KEYS)[number]

const KEY_TEXT: Record<StagedKey, (v: number | true) => string> = {
  extra_elite: (v) => `遭遇多 ${v} 個精英`,
  extra_minion: (v) => `遭遇多 ${v} 個雜兵`,
  suppress_elites: (v) => `多 ${v} 個鎮溺隊的精英`,
  harder: () => '變難一級',
  fit_start: (v) => `場景的開場契合 ${(v as number) > 0 ? '+' : ''}${v}`,
  goal_start: (v) => `場景的目的進度從 ${v} 起算`,
}

/** 一個效果的計畫：成了是新的副本狀態、生效的那一筆、被去掉的鍵與一句白話；不成是原因。 */
export type ModPlan = { ok: true; run: Run; mod: EventMod | null; dropped: string[]; notice: string; line: string } | { ok: false; why: string }

const has = (e: CommissionModEffect, key: (typeof MOD_KEYS)[number]): boolean => e[key] !== undefined

/** 照現在的副本算這一筆會做什麼（純函式；不改狀態）。 */
export function planMod(run: Run | null, e: CommissionModEffect): ModPlan {
  if (!run || run.step === 'done') return { ok: false, why: '現在不在委託的副本裡，這一筆沒有作用。' }
  const total = stagesOf(run)
  const cur = run.stage
  const want: ModStage = e.stage ?? 'last'
  const target = want === 'last' ? total : cur + 1
  const staged = [...FIGHT_KEYS, ...SCENE_KEYS].filter((key) => has(e, key))
  const dropped: string[] = []
  const why: string[] = []
  const keep: StagedKey[] = []
  if (staged.length > 0) {
    const st = target <= total ? run.def.stages[target - 1] : undefined
    const started = target === cur && (run.step === 'play' || run.step === 'done')
    for (const key of staged) {
      const fight = (FIGHT_KEYS as readonly string[]).includes(key)
      let no: string | null = null
      if (!st) no = '後面沒有階段了'
      else if (fight && key !== 'harder' && !st.faces.meat) no = `第 ${target} 階段沒有現實面`
      else if (fight && started) no = `第 ${target} 階段已經開打了`
      else if (!fight && st.faces.meat?.goal?.kind !== 'scene') no = `第 ${target} 階段沒有場景`
      else if (!fight && target === cur && run.scene === 'done') no = `第 ${target} 階段的場景已經做完了`
      if (no) {
        dropped.push(key)
        if (!why.includes(no)) why.push(no)
      } else keep.push(key)
    }
  }
  const upset = has(e, 'client_upset') && !run.client_upset
  if (has(e, 'client_upset') && run.client_upset) {
    dropped.push('client_upset')
    why.push('雇主已經不滿了')
  }
  if (keep.length === 0 && !upset) return { ok: false, why: `${why.join('；') || '沒有東西可以改'}，這一筆沒有作用。` }

  const next = clone(run)
  let mod: EventMod | null = null
  const parts: string[] = []
  if (keep.length > 0) {
    mod = { stage: target }
    for (const key of keep) {
      const v = e[key]!
      ;(mod as unknown as Record<string, unknown>)[key] = v
      parts.push(KEY_TEXT[key](v))
    }
    next.event_mods = [...(next.event_mods ?? []), mod]
  }
  if (upset) next.client_upset = true
  const lines: string[] = []
  if (parts.length > 0) lines.push(`${target === total ? '最後一個階段' : `第 ${target} 階段`}：${parts.join('、')}。`)
  if (upset) lines.push('雇主不滿意，收尾的評價會低一級。')
  const notice = why.length > 0 ? `${why.join('；')}，那一部分沒有算。` : ''
  return { ok: true, run: next, mod, dropped, notice, line: lines.join('') }
}

/** 欄位的問題（validate 用；也給參數表的範例檢查）。 */
export function modProblems(raw: Record<string, unknown>): string[] {
  const p = Object.keys(raw).filter((f) => !(FIELDS as readonly string[]).includes(f)).map((f) => `${f}：沒有這個欄位（可以寫：${[...MOD_KEYS, 'stage'].join('、')}）`)
  if (!MOD_KEYS.some((key) => raw[key] !== undefined)) p.push(`至少要寫一個：${MOD_KEYS.join('、')}`)
  for (const key of ['extra_elite', 'extra_minion', 'suppress_elites'] as const) {
    const v = raw[key]
    if (v !== undefined && !(isSafeInt(v) && v >= 1 && v <= MOD_MAX)) p.push(`${key} 要是 1～${MOD_MAX} 的整數`)
  }
  for (const key of ['harder', 'client_upset'] as const) if (raw[key] !== undefined && raw[key] !== true) p.push(`${key} 只能寫 true`)
  if (raw.fit_start !== undefined && !(isSafeInt(raw.fit_start) && raw.fit_start !== 0 && Math.abs(raw.fit_start) <= MOD_FIT_MAX)) p.push(`fit_start 要是 −${MOD_FIT_MAX}～${MOD_FIT_MAX}、不是 0 的整數`)
  if (raw.goal_start !== undefined && !(isSafeInt(raw.goal_start) && raw.goal_start >= 1 && raw.goal_start <= 100)) p.push('goal_start 要是 1～100 的整數')
  if (raw.stage !== undefined) {
    if (!(MOD_STAGES as readonly unknown[]).includes(raw.stage)) p.push('stage 只能是 next（下一個階段）或 last（最後一個階段）')
    else if (!MOD_KEYS.some((key) => key !== 'client_upset' && raw[key] !== undefined)) p.push('只寫 client_upset 時不寫 stage（雇主不滿看的是收尾）')
  }
  return p
}

export function registerModEffect(k: Kernel): void {
  k.effects.register<CommissionModEffect>({
    kind: MOD_EFFECT, owner: OWNER, ai: false,
    validate: (raw) => modProblems(raw),
    clamp(e, ctx) {
      const plan = planMod(readRun(ctx.state), e)
      if (!plan.ok) return { effect: null, note: { from: MOD_EFFECT, to: null, limit: MOD_EFFECT, notice: plan.why } }
      if (plan.dropped.length === 0) return { effect: e }
      const kept = { ...e } as Record<string, unknown>
      for (const key of plan.dropped) delete kept[key]
      return { effect: kept as CommissionModEffect, note: { from: plan.dropped.join('、'), to: null, limit: MOD_EFFECT, notice: plan.notice } }
    },
    toChanges(e, ctx) {
      const plan = planMod(readRun(ctx.state), e)
      return plan.ok ? [runChange(plan.run)] : []
    },
    describe(e, ctx) {
      const plan = planMod(readRun(ctx.state), e)
      return plan.ok ? plan.line : plan.why
    },
  })
}
