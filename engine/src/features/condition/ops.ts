// L6 功能 condition：得到、拿掉、到期的變更（效果、時間、休息、戰鬥、場景共用；M7-engine-B；dev/adr/0038）。

import type { ActorId, Change, Effect, GameState, Kernel, PassiveEffect } from '../../core'
import { clone, effectCtx, fromMinutes, hasLiveCondition, isRecord, liveConditions } from '../../core'
import type { CondMeta, CondRef, Duration, LiveEntry } from './model'
import { OWNER, displayName, endsAt, mainEffect, nowOf, readExt, rowOfId, writeExt } from './model'

/** 事件寫的覆寫（效果 condition 的欄位）。 */
export interface Overrides {
  hours?: number
  days?: number
  until?: Duration['until']
  skills?: string[]
  amount?: number
  effects?: PassiveEffect[]
  once?: PassiveEffect[]
  /** 只對這個人的檢定（M7-DD7，GNS-1） */
  vs?: ActorId
}

/** 內建的身分跑一串效果（on_gain、on_end）：查不到或格式不對的那一筆略過；整批失敗就什麼都不做。 */
export function runEffects(k: Kernel, state: GameState, actor: ActorId, effects: readonly Effect[] | undefined): { changes: Change[]; lines: string[] } {
  if (!effects?.length) return { changes: [], lines: [] }
  const ctx = effectCtx(k, state, { source: 'builtin', actor })
  const valid = clone(effects as Effect[]).filter((e) => typeof e.kind === 'string' && k.effects.has(e.kind) && k.effects.validate([e], ctx).length === 0)
  if (valid.length === 0) return { changes: [], lines: [] }
  const res = k.effects.resolve(valid, ctx)
  return res.errors.length > 0 ? { changes: [], lines: [] } : { changes: res.changes, lines: res.lines }
}

/** 事件覆寫之後的被動效果（只回傳和表上不一樣的那一份；沒有覆寫是 {}）。 */
export function overriddenEffects(ref: CondRef, o: Overrides): Pick<CondMeta, 'effects' | 'once'> {
  const out: Pick<CondMeta, 'effects' | 'once'> = {}
  if (o.effects) out.effects = clone(o.effects)
  if (o.once) out.once = clone(o.once)
  if (o.skills === undefined && o.amount === undefined) return out
  const base = { effects: out.effects ?? clone(ref.row.effects ?? []), once: out.once ?? clone(ref.row.once ?? []) }
  const main = mainEffect(base)
  if (!main) return out
  const target = base[main.list][main.index] as PassiveEffect & { check?: unknown; amount?: number; per?: unknown }
  const next: Record<string, unknown> = { ...target }
  if (o.skills) next.check = { skills: [...o.skills] }
  if (o.amount !== undefined) {
    delete next.per
    next.amount = o.amount
  }
  base[main.list][main.index] = next as unknown as PassiveEffect
  out[main.list] = base[main.list]
  return out
}

/** 這次用的時間：事件寫了 hours、days、until 任何一個就整個照事件的，沒寫照表。 */
export const durationOf = (ref: CondRef, o: Overrides): Duration =>
  o.hours !== undefined || o.days !== undefined || o.until !== undefined
    ? { ...(o.hours !== undefined ? { hours: o.hours } : {}), ...(o.days !== undefined ? { days: o.days } : {}), ...(o.until !== undefined ? { until: o.until } : {}) }
    : clone(ref.row.duration)

export interface GainPlan {
  changes: Change[]
  /** 本來就在身上（只重算時間） */
  regain: boolean
  dur: Duration
  until?: number
  /** 這一次記下了「到期時換成下一個」 */
  again: boolean
}

/**
 * 得到一個狀態（或再得一次）：寫 actor.condition（until 照時間）與 actor.ext.condition。再得一次只重算時間、不疊（EVENTS 2.4.1 節）；
 * 覆寫照這一次寫的，「下一次」用過的不回來；表上有 again 的列再得一次時記下。第一次得到才跑 on_gain。
 * at：從哪一刻算時間（預設現在；酒意到期換宿醉從到期的那一刻算）。
 */
export function gainPlan(k: Kernel, state: GameState, actor: ActorId, ref: CondRef, o: Overrides = {}, at?: number): GainPlan {
  const now = nowOf(state)
  const from = at ?? now
  const dur = durationOf(ref, o)
  const until = endsAt(k, fromMinutes(from), dur)
  const live = hasLiveCondition(state, actor, ref.id, now)
  const liveIds = new Set(liveConditions(state, actor, now).map((c) => c.id))
  // 附註只留身上還在的（拿掉狀態時不清附註，在這裡順手清）
  const ext = Object.fromEntries(Object.entries(readExt(state, actor)).filter(([id]) => liveIds.has(id)))
  const old = live ? ext[ref.id] : undefined
  const again = !!ref.row.again && (live || old?.again === true)
  const meta: CondMeta = {
    since: old?.since ?? from, dur: clone(dur), ...overriddenEffects(ref, o), ...(old?.used ? { used: true as const } : {}), ...(again ? { again: true as const } : {}),
    ...(o.vs ? { vs: o.vs } : {}),
  }
  ext[ref.id] = meta
  const changes: Change[] = [
    { op: 'actor.condition', id: actor, condition: ref.id, ...(until !== undefined ? { until } : {}), by: OWNER, note: displayName(k, ref).slice(0, 40) },
    writeExt(actor, ext),
  ]
  if (!live) changes.push(...runEffects(k, state, actor, ref.row.on_gain).changes)
  return { changes, regain: live, dur, ...(until !== undefined ? { until } : {}), again }
}

/** 拿掉（事件的 end: true）：不跑 on_end（那是到期才跑的）。身上沒有是空的。 */
export function removeChanges(state: GameState, actor: ActorId, id: string, note?: string): Change[] {
  if (!hasLiveCondition(state, actor, id, nowOf(state)) && !(state.actors[actor]?.conditions ?? []).some((c) => isRecord(c) && c.id === id)) return []
  return [{ op: 'actor.condition', id: actor, condition: id, remove: true, by: OWNER, ...(note ? { note } : {}) }]
}

/**
 * 到期（時間、休息、戰鬥、場景）：拿掉、跑 on_end；記了 again 的換成下一個（從到期的那一刻算它的時間，算出來已經過了就不給）。
 * note：寫在拿掉那一筆的記號（休息的寫 REST_NOTE，報告前補一行用）。
 */
export function expire(k: Kernel, state: GameState, actor: ActorId, entries: ReadonlyArray<Pick<LiveEntry, 'row' | 'id' | 'tag' | 'meta' | 'until'>>, note?: string): { changes: Change[]; lines: string[]; ended: Array<{ id: string; why: 'time' | 'again' | 'event' }> } {
  const changes: Change[] = []
  const lines: string[] = []
  const ended: Array<{ id: string; why: 'time' | 'again' | 'event' }> = []
  for (const e of entries) {
    const name = displayName(k, e)
    changes.push({ op: 'actor.condition', id: actor, condition: e.id, remove: true, by: OWNER, ...(note ? { note } : {}) })
    const fx = runEffects(k, state, actor, e.row.on_end)
    changes.push(...fx.changes)
    const next = e.meta?.again && e.row.again ? rowOfId(k, e.row.again) : null
    let line = `${name}退了。`
    let why: 'time' | 'again' | 'event' = note ? 'event' : 'time'
    if (next) {
      const at = e.until ?? nowOf(state)
      const plan = gainPlan(k, state, actor, next, {}, at)
      if (plan.until === undefined || plan.until > nowOf(state)) {
        changes.push(...plan.changes)
        line = `${name}退了，接著是${displayName(k, next)}。`
        why = 'again'
      }
    }
    lines.push(line, ...fx.lines)
    ended.push({ id: e.id, why })
  }
  return { changes, lines, ended }
}

