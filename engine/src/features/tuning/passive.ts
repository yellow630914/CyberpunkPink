// L6 功能 tuning 的被動效果與場景的身體（來源 tuning；dev/adr/0019 第二節與 P65；dev/work/M4-tuning.md 第 3、4 點）。
// 裝著的每一個調校給 effects 的每一筆（label 預設是調校的名字）。requires 不成立（裝不穩）的：正的那幾筆不算、負的照算。
// flags 各自接到現有的地方：
//   no_full_sync   一筆 { stat: 'sync_cap_max', amount: -1 }（核心的衍生數值「最高檔」：最高到深檔，不再借 sync_cap_bonus 的 −1；負的，裝不穩也算；M4-core-gaps 第 10 項）
//   no_load_decay  戰鬥的修正 decay（battle.ts，只在現實的戰場）
//   sink_weekly    一筆 { stat: 'sink_weekly_gain', amount: 1 }（反面，裝不穩也算；每週一沉溺加這個衍生數值的量，weekly.ts；M7-small-5）
//   sink_resist、afterglow_double   各給一筆 { unit_tag }（核心的標籤 SINK_RESIST、AFTERGLOW_DOUBLE：戰鬥與 sink 效果讀；正的，裝不穩不算；M4-core-gaps 第 8、13 項）
//   hp_to_load     戰鬥的掛點 damage.hp（battle.ts：兩成生命傷害換成感載；M4-core-gaps 第 11 項）
// M7-tuning-engine（dev/adr/0059 第二、三節）：
//   target 與 $target  effects、cons 字串裡的 $target 換成那一槽指定的人（ext.tuning.targets）；這一槽沒有指定的人時，用到 $target 的那幾筆不算
//   cons           反面的被動效果：數字正負照寫，裝不穩也算
//   fame_double    一筆 { stat: 'fame_gain_pct', amount: 100 }（反面，裝不穩也算；features/lewd 的豔名讀）
//   no_intimacy_anchor、afterglow_none   各給一個單位標籤（核心的 NO_INTIMACY_ANCHOR、AFTERGLOW_NONE；反面，裝不穩也算）
//   guard_target、partner_overload       戰鬥掛點（battle.ts）
// 只讀 actor.ext.tuning、調校的內容與條件（has_bridge、tendency_axis、tendency_tag），不讀任何衍生數值。
// 沒有橋的人什麼都不給（調校槽在橋上）。

import type { ActorId, GameState, Kernel, PassiveEffect } from '../../core'
import { AFTERGLOW_DOUBLE, AFTERGLOW_NONE, NO_INTIMACY_ANCHOR, SINK_RESIST, SINK_WEEKLY_STAT, SYNC_CAP_MAX_STAT, isRecord } from '../../core'
import type { TuningEntry, TuningFlag } from './model'
import { FAME_GAIN_STAT, NEGATIVE_FLAGS, entryOf, hasBridge, installedIds, isPositiveEffect, readExt, stableOf, tuningRules, usesTarget, withTarget } from './model'

export interface InstalledTuning {
  entry: TuningEntry
  stable: boolean
  /** 這一槽指定的人（沒有指定是 undefined） */
  target?: string
}

/** 這個人現在裝著、而且查得到內容的調校（槽的順序），附上裝得穩不穩與指定的人。沒有橋是空的。 */
export function installedEntries(k: Kernel, state: GameState, actor: ActorId): InstalledTuning[] {
  if (!hasBridge(k, state, actor)) return []
  const out: InstalledTuning[] = []
  const ext = readExt(state, actor, tuningRules(k).slots)
  for (const id of installedIds(ext)) {
    const entry = entryOf(k, id)
    const target = ext.targets[id]
    if (entry) out.push({ entry, stable: stableOf(k, state, actor, entry), ...(target !== undefined ? { target } : {}) })
  }
  return out
}

/** 現在生效的開關：負的永遠算，正的要裝得穩才算。 */
export function activeFlags(k: Kernel, state: GameState, actor: ActorId): Set<TuningFlag> {
  const out = new Set<TuningFlag>()
  for (const { entry, stable } of installedEntries(k, state, actor)) {
    for (const f of entry.flags ?? []) if (stable || NEGATIVE_FLAGS.includes(f)) out.add(f)
  }
  return out
}

/**
 * 帶著某個對人的開關、而且那一槽有指定的人的：回傳那幾個人（guard_target、partner_overload 用；正面的開關要裝得穩）。
 */
export function flagTargets(k: Kernel, state: GameState, actor: ActorId, flag: TuningFlag): string[] {
  const out: string[] = []
  for (const { entry, stable, target } of installedEntries(k, state, actor)) {
    if (target === undefined || !(entry.flags ?? []).includes(flag)) continue
    if (!stable && !NEGATIVE_FLAGS.includes(flag)) continue
    if (!out.includes(target)) out.push(target)
  }
  return out
}

/** 一筆被動效果換掉 $target；這一槽沒有指定的人而且用到了 $target 的回傳 null（不算）。 */
const targeted = (e: PassiveEffect, target: string | undefined): PassiveEffect | null => (usesTarget(e) ? (target === undefined ? null : withTarget(e, target)) : e)

export function tuningPassives(k: Kernel, state: GameState, actor: ActorId): PassiveEffect[] {
  const out: PassiveEffect[] = []
  for (const { entry, stable, target } of installedEntries(k, state, actor)) {
    for (const e of entry.effects ?? []) {
      if (!isRecord(e)) continue
      if (!stable && isPositiveEffect(e as PassiveEffect)) continue
      const t = targeted(e as PassiveEffect, target)
      if (t) out.push({ label: entry.name, ...t })
    }
    // 反面的被動效果：數字正負照寫，裝不穩也算
    for (const e of entry.cons ?? []) {
      if (!isRecord(e)) continue
      const t = targeted(e as PassiveEffect, target)
      if (t) out.push({ label: entry.name, ...t })
    }
    const flags = entry.flags ?? []
    if (flags.includes('no_full_sync')) out.push({ stat: SYNC_CAP_MAX_STAT, amount: -1, label: entry.name })
    // 反面的開關（裝不穩也算）
    if (flags.includes('fame_double')) out.push({ stat: FAME_GAIN_STAT, amount: 100, label: entry.name })
    if (flags.includes('sink_weekly')) out.push({ stat: SINK_WEEKLY_STAT, amount: 1, label: entry.name })
    if (flags.includes('no_intimacy_anchor')) out.push({ unit_tag: NO_INTIMACY_ANCHOR, label: entry.name })
    if (flags.includes('afterglow_none')) out.push({ unit_tag: AFTERGLOW_NONE, label: entry.name })
    // 正面的開關：裝得穩才給（和 activeFlags 同一個規矩）
    if (stable && flags.includes('sink_resist')) out.push({ unit_tag: SINK_RESIST, label: entry.name })
    if (stable && flags.includes('afterglow_double')) out.push({ unit_tag: AFTERGLOW_DOUBLE, label: entry.name })
  }
  return out
}

/** 場景問身體的回答：裝著的調校的 scene.sensitivity（只在現實層；內海用的是化身）。 */
export function tuningBody(k: Kernel, state: GameState, actor: ActorId, layer: string): { sensitivity: Record<string, number> } | undefined {
  if (layer !== 'meat') return undefined
  const sens: Record<string, number> = {}
  for (const { entry } of installedEntries(k, state, actor)) {
    const s = entry.scene?.sensitivity
    if (!isRecord(s)) continue
    for (const [part, n] of Object.entries(s)) if (typeof n === 'number' && Number.isFinite(n) && n !== 0) sens[part] = (sens[part] ?? 0) + n
  }
  return Object.keys(sens).length > 0 ? { sensitivity: sens } : undefined
}

/** 掃橋時「藏沉溺的手段」（M4-security-m4：掛點 scan.person 的 hide；調校算一種）：裝著的調校裡有給負的 sink_shown 的（冰后這類），算 1。 */
export function hideOf(k: Kernel, state: GameState, actor: ActorId): number {
  return tuningPassives(k, state, actor).some((e) => (e as { stat?: unknown }).stat === 'sink_shown' && typeof (e as { amount?: unknown }).amount === 'number' && (e as { amount: number }).amount < 0) ? 1 : 0
}
