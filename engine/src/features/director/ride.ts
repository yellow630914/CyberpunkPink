// L6 功能 director 回答 transit 的「車上能做的事」（掛點 transit.ride_uses；M7-engine-followups-feature 第二節、DISTRICTS 1.2.1、UI 3.14；dev/adr/0030 第六節）：看窗外。
//   director.window  輕軌與渡輪在車上（phase aboard）才看得到外面：揭開那一站所在區的一則傳聞（效果 rumor，district 是那一站的街區所在的區）；
//                    同一站同一天只看一次（記在 state.ext.director.window）；不花時間、不擲骰。
//   做不到的原因：這條線看不到外面（地鐵、公車）、車還沒開（在月台上）、這一站的窗外已經看過了。
// 掛點的型別在 transit 的 declare module 裡，這裡不 import transit：形狀照抄，內容的 transit_line 與 block 只靠 k.content 讀。
// 活動 ride 放行 commit:director.window（車上的活動：transit 自己的清單沒有它）。

import type { Change, ContentEntry, GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, clone, effectCtx, isRecord } from '../../core'
import { EXT, OWNER, directorOf } from './model'

export const WINDOW_ACTION = 'director.window'
export const WINDOW_USE = 'director.window'
/** 看得到外面的線種 */
export const WINDOW_KINDS: readonly string[] = ['light_rail', 'ferry']

/** 看窗外的位置：哪一條線、什麼種類、現在停哪一站、在月台上還是車上。 */
export interface WindowAt {
  line: string
  kind: string
  stop: string
  phase?: string
}

const keyOf = (state: GameState, at: Pick<WindowAt, 'line' | 'stop'>): string => `${at.line}:${at.stop}:${state.time.day}`

/** 今天看過的那幾站（舊日子的不算）。 */
function seenToday(state: GameState): string[] {
  const suffix = `:${state.time.day}`
  return (directorOf(state).window ?? []).filter((x) => x.endsWith(suffix))
}

/** 看不了窗外的原因（一句；看得了是 null）。 */
export function windowBlock(state: GameState, at: WindowAt): string | null {
  if (!WINDOW_KINDS.includes(at.kind)) return '這條線看不到外面。'
  if (at.phase !== undefined && at.phase !== 'aboard') return '車還沒開。'
  if (seenToday(state).includes(keyOf(state, at))) return '這一站的窗外你已經看過了。'
  return null
}

/** 那一站所在的區（讀內容的 transit_line 與 block；查不到是 undefined）。 */
function districtOf(k: Pick<Kernel, 'content'>, at: WindowAt): string | undefined {
  if (!k.content.hasKind('transit_line')) return undefined
  const line = k.content.get<ContentEntry & Record<string, unknown>>('transit_line', at.line)
  const stops = isRecord(line) && Array.isArray(line.stops) ? (line.stops as unknown[]) : []
  const stop = stops.find((s): s is Record<string, unknown> => isRecord(s) && s.id === at.stop)
  const block = typeof stop?.block === 'string' ? stop.block : undefined
  if (!block || !k.content.hasKind('block')) return undefined
  const d = k.content.get<ContentEntry & Record<string, unknown>>('block', block)?.district
  return typeof d === 'string' && d.trim() ? d : undefined
}

/**
 * 看窗外（報告 director.window）：一個 rumor 效果，區是那一站所在的區；不花時間、不擲骰。不成立丟 ActionBlocked。
 * at 的 phase 不給就不查（呼叫的人已經確定在車上）。
 */
export function windowDraft(k: Kernel, state: GameState, at: WindowAt): ReportDraft {
  const block = windowBlock(state, at)
  if (block) throw new ActionBlocked(block)
  const district = districtOf(k, at)
  const r = k.effects.resolve([{ kind: 'rumor', ...(district !== undefined ? { district } : {}) }], effectCtx(k, state, { source: 'builtin' }))
  if (r.errors.length > 0) throw new ActionBlocked('現在聽不到窗外的消息。')
  const d = directorOf(state)
  d.window = [...seenToday(state), keyOf(state, at)]
  const changes: Change[] = [...r.changes, { op: 'ext', key: EXT, value: clone(d) as unknown as Record<string, unknown> }]
  const text = `你望著窗外。${r.lines.join('')}`
  return {
    kind: 'action', action: WINDOW_ACTION, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: WINDOW_ACTION, data: { line: at.line, stop: at.stop, ...(district !== undefined ? { district } : {}) } }],
    changes,
    ...(r.clamps.length > 0 ? { clamps: r.clamps } : {}),
    outcome: { result: 'changed', summary: text },
  }
}

interface RideAsk { state: GameState; line: string; kind: string; phase: string; stop: string }
interface RideAnswer { id: string; name: string; block?: string | null; minutes?: number; hint?: string }

/** 回答掛點 transit.ride_uses（index.ts 的 install 呼叫）：一列看窗外，做不到的帶原因。 */
export function installRide(k: Kernel): void {
  const onHook = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (p: RideAsk) => RideAnswer[] | undefined) => void
  onHook('transit.ride_uses', OWNER, (q) => [{
    id: WINDOW_USE, name: '看窗外', block: windowBlock(q.state, { line: q.line, kind: q.kind, stop: q.stop, phase: q.phase }), minutes: 0, hint: '輕軌與渡輪上看得到外面；同一站看一次。',
  }])
  k.activity.allow('ride', `commit:${WINDOW_ACTION}`, OWNER)
}
