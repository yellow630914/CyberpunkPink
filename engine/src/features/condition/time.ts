// L6 功能 condition：被動效果與到期（M7-engine-B；EVENTS 2.4.1 節；dev/adr/0038）。
//   被動    來源 condition：身上還沒到期的每一筆的 effects（label 是名字）與還沒用掉的 once（label 是「名字（下一次）」）
//   time.passed  until 到了的拿掉（不管是誰放的，只要對得到狀態表）、跑 on_end、記了 again 的換成下一個；每個人一份 condition.end 報告
//   rest.done    主角與隊伍：任何休息拿掉 until: rest 的，長休再拿掉 until: sleep 的（拿掉那一筆帶 note: rest）
//   report.before  (1) 這一份報告的檢定用了「名字（下一次）」那一份：記用掉；once 全部用完、沒有別的效果的整個拿掉；
//                  (2) 這一份報告裡休息拿掉的（note: rest）補一行「腿軟退了。」
//   battle.start   我方有 battle_status 的狀態的人：開打時掛上那個戰鬥狀態
//   battle 結束    我方 until: battle 的拿掉（結束報告多一行）
//   activity.end（scene）主角與對象 until: scene 的拿掉

import type { ActorId, Change, GameState, Kernel, PassiveEffect, ReportBeforeAnswer, ReportDraft, TimelineBeat } from '../../core'
import { clone, isRecord, statusRuleOf } from '../../core'
import type { CondMeta, LiveEntry } from './model'
import { END_ACTION, EXT, ONCE_SUFFIX, OWNER, REST_NOTE, displayName, effectsOf, endKindOf, ifKnown, liveEntries, nowOf, readExt, rowOfId, writeExt } from './model'
import { expire } from './ops'

/** 被動效果的來源 condition。 */
export function conditionPassives(k: Kernel, state: GameState, actor: ActorId): PassiveEffect[] {
  const out: PassiveEffect[] = []
  for (const e of liveEntries(k, state, actor)) {
    const name = displayName(k, e)
    const { effects, once } = effectsOf(e)
    // 只對某個人的（vs；M7-DD7，GNS-1）：只留檢定的那幾筆，每一筆帶 check.vs（核心只在檢定的對象是他時算）
    const vs = e.meta?.vs
    const narrow = (x: PassiveEffect): PassiveEffect | null => {
      if (vs === undefined) return clone(x)
      if (!('check' in x)) return null
      return { ...clone(x), check: { ...clone(x.check), vs } } as PassiveEffect
    }
    // if 用到沒人登記的條件種類（拿掉了那個功能）的那一筆不生效
    for (const x of effects) {
      const y = ifKnown(k, x.if) ? narrow(x) : null
      if (y) out.push({ ...y, label: x.label ?? name } as PassiveEffect)
    }
    for (const x of once) {
      const y = ifKnown(k, x.if) ? narrow(x) : null
      if (y) out.push({ ...y, label: `${name}${ONCE_SUFFIX}` } as PassiveEffect)
    }
  }
  return out
}

/** 身上對得到狀態表、而且 until 已經到了的每一筆（還沒被清掉的）。 */
function dueEntries(k: Kernel, state: GameState, actor: ActorId): LiveEntry[] {
  const a = state.actors[actor]
  if (!a || !Array.isArray(a.conditions)) return []
  const now = nowOf(state)
  const ext = readExt(state, actor)
  const seen = new Set<string>()
  const out: LiveEntry[] = []
  for (const c of a.conditions) {
    if (!isRecord(c) || typeof c.id !== 'string' || seen.has(c.id) || typeof c.until !== 'number' || c.until > now) continue
    // 同一個 id 還有一筆沒過期的（不該發生）：不算到期
    if (a.conditions.some((x) => isRecord(x) && x.id === c.id && (x.until === undefined || (typeof x.until === 'number' && x.until > now)))) continue
    const ref = rowOfId(k, c.id)
    if (!ref) continue
    seen.add(c.id)
    out.push({ ...ref, until: c.until, meta: ext[c.id] ?? null })
  }
  return out.sort((x, y) => (x.until ?? 0) - (y.until ?? 0))
}

/** time.passed：每個人一份 condition.end。 */
export function timePassed(k: Kernel, state: GameState): ReportDraft[] {
  const out: ReportDraft[] = []
  for (const actor of Object.keys(state.actors)) {
    const due = dueEntries(k, state, actor)
    if (due.length === 0) continue
    const r = expire(k, state, actor, due)
    const beats: TimelineBeat[] = r.lines.map((text, i) => ({
      layer: 'meat' as const, actor, text, tag: END_ACTION, ...(r.ended[i] ? { data: { condition: r.ended[i]!.id, why: r.ended[i]!.why } } : {}),
    }))
    out.push({
      kind: 'downtime', action: END_ACTION, location: clone(state.location), actor, party: [], timeline: beats, changes: r.changes,
      outcome: { result: r.ended.some((x) => x.why === 'again') ? 'again' : 'ended', summary: r.lines.join('') }, narration: { results: r.lines },
    })
  }
  return out
}

const restParty = (state: GameState): ActorId[] => [...new Set([state.pc, ...state.party].filter((x): x is string => !!x && !!state.actors[x]))]

/** rest.done：任何休息拿掉 rest 型，長休再拿掉 sleep 型。 */
export function restDone(k: Kernel, state: GameState, kind: string): Change[] | undefined {
  const changes: Change[] = []
  for (const actor of restParty(state)) {
    const ended = liveEntries(k, state, actor).filter((e) => {
      const end = endKindOf(e)
      return end === 'rest' || (end === 'sleep' && kind === 'sleep')
    })
    if (ended.length > 0) changes.push(...expire(k, state, actor, ended, REST_NOTE).changes)
  }
  return changes.length > 0 ? changes : undefined
}

/** 這一份報告裡這個人那一格 ext 最後的值（報告自己有改就用它，沒有就用現在的）：寫回去時不蓋掉同一份報告前面的效果寫的。 */
function extBase(state: GameState, draft: ReportDraft, actor: ActorId): Record<string, CondMeta> {
  let last: unknown
  let found = false
  for (const c of draft.changes) {
    if (c.op === 'actor.ext' && c.id === actor && c.key === EXT) {
      last = c.value
      found = true
    }
  }
  if (!found) return readExt(state, actor)
  return isRecord(last) ? (clone(last) as unknown as Record<string, CondMeta>) : {}
}

/** report.before：「下一次」用掉了、休息拿掉的補一行。 */
export function reportBefore(k: Kernel, state: GameState, draft: ReportDraft): ReportBeforeAnswer | undefined {
  const changes: Change[] = []
  const lines: string[] = []

  // (1) 下一次檢定
  const usedBy = new Map<ActorId, Set<string>>()
  for (const beat of draft.timeline ?? []) {
    if (!beat.roll) continue
    const who = beat.actor ?? draft.actor ?? state.pc
    if (!who) continue
    for (const part of beat.roll.parts) {
      if (part.source !== OWNER || !part.label.endsWith(ONCE_SUFFIX)) continue
      if (!usedBy.has(who)) usedBy.set(who, new Set())
      usedBy.get(who)!.add(part.label.slice(0, -ONCE_SUFFIX.length))
    }
  }
  for (const [who, names] of usedBy) {
    if (!state.actors[who]) continue
    // 這一份報告自己又給了同一個狀態（再得一次）的不算用掉：時間已經重算
    const regained = new Set(draft.changes.filter((c) => c.op === 'actor.condition' && c.id === who && c.remove !== true).map((c) => String(c.condition)))
    let ext: Record<string, CondMeta> | null = null
    for (const e of liveEntries(k, state, who)) {
      const name = displayName(k, e)
      if (!names.has(name) || regained.has(e.id)) continue
      const { effects, once } = effectsOf(e)
      if (once.length === 0) continue
      if (effects.length === 0 && !e.row.battle_status) {
        changes.push({ op: 'actor.condition', id: who, condition: e.id, remove: true, by: OWNER })
      } else {
        ext ??= extBase(state, draft, who)
        ext[e.id] = { ...(ext[e.id] ?? e.meta ?? { since: nowOf(state), dur: clone(e.row.duration) }), used: true }
      }
      lines.push(`${whoPrefix(state, who)}「${name}」的那一下用掉了。`)
    }
    if (ext) changes.push(writeExt(who, ext))
  }

  // (2) 休息拿掉的
  if (draft.action !== END_ACTION) {
    for (const c of draft.changes) {
      if (c.op !== 'actor.condition' || c.remove !== true || c.by !== OWNER || c.note !== REST_NOTE) continue
      const ref = rowOfId(k, String(c.condition))
      if (ref) lines.push(`${whoPrefix(state, String(c.id))}${displayName(k, ref)}退了。`)
    }
  }
  return changes.length > 0 || lines.length > 0 ? { changes, lines } : undefined
}

const whoPrefix = (state: GameState, who: ActorId): string => (who === state.pc ? '' : `${state.actors[who]?.name ?? who}：`)

/** 戰鬥開打：我方有 battle_status 的狀態的人掛上那個戰鬥狀態。 */
export function installBattle(k: Kernel): void {
  k.battle.on('battle.start', OWNER, ({ run }) => {
    for (const u of Object.values(run.battle.units)) {
      if (u.side !== 'ally' || !u.actor || !run.state.actors[u.actor]) continue
      for (const e of liveEntries(k, run.state, u.actor)) {
        const id = e.row.battle_status
        if (id && statusRuleOf(k.content, id)) run.applyStatus(u, id)
      }
    }
  })
  k.battle.onEnd(OWNER, ({ state, battle }) => {
    const changes: Change[] = []
    const lines: string[] = []
    const seen = new Set<string>()
    for (const u of Object.values(battle.units)) {
      if (u.side !== 'ally' || !u.actor || seen.has(u.actor) || !state.actors[u.actor]) continue
      seen.add(u.actor)
      const ended = liveEntries(k, state, u.actor).filter((e) => endKindOf(e) === 'battle')
      if (ended.length === 0) continue
      const r = expire(k, state, u.actor, ended)
      changes.push(...r.changes)
      lines.push(...r.lines.map((l) => `${whoPrefix(state, u.actor!)}${l}`))
    }
    return changes.length > 0 ? { changes, lines } : undefined
  })
}

/** 成人場景結束：主角與對象 until: scene 的拿掉。 */
export function sceneEnded(k: Kernel, state: GameState, result: Record<string, unknown>): { changes: Change[]; lines: string[] } | undefined {
  const who = [...new Set([state.pc, typeof result.with === 'string' ? result.with : null].filter((x): x is string => !!x && !!state.actors[x]))]
  const changes: Change[] = []
  const lines: string[] = []
  for (const actor of who) {
    const ended = liveEntries(k, state, actor).filter((e) => endKindOf(e) === 'scene')
    if (ended.length === 0) continue
    const r = expire(k, state, actor, ended)
    changes.push(...r.changes)
    lines.push(...r.lines.map((l) => `${whoPrefix(state, actor)}${l}`))
  }
  return changes.length > 0 ? { changes, lines } : undefined
}
