// L6 功能 transit：途中改目的地、車上能做的事（M7-engine-followups 第二輪第 3 項；DISTRICTS 1.2.1「目的地只是預設」「車上能做的事」；UI 3.14）。
//
//   destBlock／setDest  途中換目的地（或不選）：只改這一趟記的 dest（變更 transit.trip），不花時間、不擲骰、不付錢。報告 transit.dest。
//   rideUses            這一趟現在能做的事，一列一件：transit 自己的（等車、坐一站、下車、換目的地）、車上能做的主動行動（RIDE_ACTION_KINDS 裡有登記的：
//                       主動行動 free、打聽 rumor，走 Game.act；活動 ride 放行 chain:free_action），再接別的功能回答掛點 transit.ride_uses 的（開直播、看帶子、
//                       整理背包、輕軌與渡輪的「看窗外」……；transit 不 import 它們）。做不到的帶原因（block）。
// 都是純函式：唯讀，不寫存檔。

import type { GameState, Kernel, ReportDraft } from '../../core'
import { ActionBlocked, clone, isRecord } from '../../core'
import type { LineEntry, LineKind, Trip } from './model'
import { OWNER, lineEntry, stopIndex, stopsBetween, transitOf } from './model'
import { advanceBlock, alightBlock, waitBlock } from './trip'

/** 換目的地的報告 action。 */
export const DEST_ACTION = 'transit.dest'

/** 車上能做的主動行動（行動種類的 id；有登記的才列）：主動行動、打聽（DISTRICTS 1.2.1；暫定，之後要多可以搬進 transit_rule）。 */
export const RIDE_ACTION_KINDS: readonly string[] = ['free', 'rumor']

/** 別的功能回答 transit.ride_uses 的一件事。 */
export interface RideUseAnswer {
  /** 穩定的 id（例：live.start、media.tape、gear.sort、world.window）；同一個 id 只留第一個 */
  id: string
  name: string
  /** 做不到的原因（完整的句子）；做得到是 null 或不寫 */
  block?: string | null
  /** 大概花幾分鐘（給畫面顯示；不寫是不知道） */
  minutes?: number
  /** 一句說明（選填） */
  hint?: string
}

/** 這一趟現在能做的一件事（rideUses）。 */
export interface RideUse {
  id: string
  name: string
  /** 誰給的（transit、或回答掛點的功能 id）：介面照 owner 與 id 找對應的入口 */
  owner: string
  /** 怎麼做：draft＝呼叫那個功能的函式（transit 的照 id：transit.wait→wait、transit.advance→advance、transit.alight→alight、transit.dest→setDest）；action＝主動行動（Game.act，kind 是行動種類） */
  how: 'draft' | 'action'
  /** how 是 action 時的行動種類 id */
  kind?: string
  block: string | null
  minutes?: number
  hint?: string
}

declare module '../../core' {
  interface HookMap {
    /**
     * 問：這一趟車上，你的功能現在能做哪幾件事（M7-engine-followups 第二輪第 3 項）。line、kind 是線與種類（輕軌 light_rail、渡輪 ferry 才有「看窗外」），
     * phase 是在月台上（platform）還是車上（aboard），stop 是現在停的那一站的 id。回答一個陣列（見 RideUseAnswer）；做的時候別忘了活動 ride 的放行
     * （k.activity.allow('ride', 前綴)）。唯讀。
     */
    'transit.ride_uses': [{ state: GameState; line: string; kind: LineKind; phase: Trip['phase']; stop: string }, RideUseAnswer[] | void]
  }
}

const ID_RE = /^[a-z][a-z0-9_.:-]{0,63}$/

function tripNow(k: Kernel, state: GameState): { trip: Trip; line: LineEntry } | string {
  const trip = transitOf(state).trip
  if (!trip) return '你沒有在搭車。'
  const line = lineEntry(k, trip.line)
  return line ? { trip, line } : `這一趟的線 ${trip.line} 已經不存在了。`
}

/**
 * 換不了目的地的原因（一條一句，照順序回第一條）；換得了是 null。dest 是站的 id，null 是不選目的地。
 * 沒在搭車、這條線沒有這一站、那一站已經過了（照這一趟的方向開不到；環線都開得到）、就是現在停的這一站、和原本的一樣。
 */
export function destBlock(k: Kernel, state: GameState, dest: string | null): string | null {
  const t = tripNow(k, state)
  if (typeof t === 'string') return t
  const { trip, line } = t
  if (dest === null) return trip.dest === null ? '你本來就沒有選目的地。' : null
  if (typeof dest !== 'string' || !dest) return `${line.name}沒有這一站。`
  const idx = stopIndex(line, dest)
  if (idx < 0) return `${line.name}沒有 ${dest} 這一站。`
  const name = line.stops[idx]!.name
  if (idx === trip.at) return `車就停在${name}站，要去的話直接下車。`
  if (stopsBetween(line, trip.at, trip.dir, idx) === null) return `${name}站已經過了，這班車照這個方向開不到那裡。`
  if (trip.dest === dest) return `${name}站本來就是你的目的地。`
  return null
}

/** 途中換目的地（報告 transit.dest）：只改這一趟記的 dest；不花時間、不擲骰、不付錢。不成立時丟 ActionBlocked。 */
export function setDest(k: Kernel, state: GameState, dest: string | null): ReportDraft {
  const block = destBlock(k, state, dest)
  if (block) throw new ActionBlocked(block)
  const { trip, line } = tripNow(k, state) as { trip: Trip; line: LineEntry }
  const name = dest === null ? null : line.stops[stopIndex(line, dest)]!.name
  const text = name === null ? '你不再特別要去哪一站，看到哪裡想下就下。' : `你改了主意，打算在${name}站下車。`
  return {
    kind: 'action', action: DEST_ACTION, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'meat', ...(state.pc ? { actor: state.pc } : {}), text, tag: DEST_ACTION, data: { line: line.id, from: trip.dest, to: dest } }],
    changes: [{ op: 'transit.trip', trip: { ...clone(trip), dest } }],
    outcome: { result: 'changed', summary: text },
  }
}

/** 一般的「換目的地」能不能按（不指定哪一站）：沒在搭車、或前面已經沒有能去的站（終點站）。 */
function destAnyBlock(k: Kernel, state: GameState): string | null {
  const t = tripNow(k, state)
  if (typeof t === 'string') return t
  const { trip, line } = t
  const ahead = line.stops.some((_, i) => i !== trip.at && stopsBetween(line, trip.at, trip.dir, i) !== null)
  return ahead ? null : '前面已經沒有站了。'
}

/**
 * 這一趟現在能做的事（見檔頭）。沒在搭車是空陣列。順序：transit 自己的（月台上：等車、下車、換目的地；車上：坐一站、下車、換目的地）、
 * 主動行動（RIDE_ACTION_KINDS 有登記的，block 照活動的放行 chain:free_action）、別的功能的回答（照登記的順序；格式不對的、id 重複的丟掉）。
 */
export function rideUses(k: Kernel, state: GameState): RideUse[] {
  const t = tripNow(k, state)
  if (typeof t === 'string') return []
  const { trip, line } = t
  const out: RideUse[] = []
  const own = (id: string, name: string, block: string | null): void => void out.push({ id, name, owner: OWNER, how: 'draft', block })
  if (trip.phase === 'platform') own('transit.wait', '等車', waitBlock(k, state))
  else own('transit.advance', '坐一站', advanceBlock(k, state))
  own('transit.alight', '下車', alightBlock(k, state))
  own(DEST_ACTION, '換目的地', destAnyBlock(k, state))

  const act = k.activity.blockOf(state, 'chain:free_action')
  for (const id of RIDE_ACTION_KINDS) {
    const def = k.actions.get(id)
    if (!def) continue
    out.push({ id: `action:${id}`, name: def.name, owner: OWNER, how: 'action', kind: id, block: act, minutes: def.minutes })
  }

  const seen = new Set(out.map((u) => u.id))
  const stop = line.stops[trip.at]?.id ?? ''
  for (const { owner, result } of k.hooks.run('transit.ride_uses', { state, line: line.id, kind: line.kind, phase: trip.phase, stop })) {
    if (!Array.isArray(result)) continue
    for (const a of result as unknown[]) {
      if (!isRecord(a) || typeof a.id !== 'string' || !ID_RE.test(a.id) || typeof a.name !== 'string' || !a.name.trim() || seen.has(a.id)) continue
      if (a.block !== undefined && a.block !== null && typeof a.block !== 'string') continue
      seen.add(a.id)
      out.push({
        id: a.id, name: a.name, owner, how: 'draft', block: typeof a.block === 'string' && a.block.trim() ? a.block : null,
        ...(typeof a.minutes === 'number' && Number.isSafeInteger(a.minutes) && a.minutes >= 0 ? { minutes: a.minutes } : {}),
        ...(typeof a.hint === 'string' && a.hint.trim() ? { hint: a.hint } : {}),
      })
    }
  }
  return out
}
