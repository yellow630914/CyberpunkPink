// L6 功能 director 的掛點 director.pending（M7-media-gaps，dev/work/M7-media-gaps.md 第一節；MEDIA 4.7、UI 6.2；暫定）：唯讀地問「某個範圍現在有哪些事件在等處理」。
// 頻道畫面的「待處理的事件」塊與工具列徽章（channel 的 channelEvents）問 { state, scope: 'channel' }；channel 不 import 導演，沒有人回答就是空的。
//
//   open      事件視窗開著、而且那件事件的範圍是這個 scope（資料裡的事件看內容的 scope；內嵌的事件看那一筆自己寫的 scope）。視窗不會過期，也沒記觸發點與時刻，所以都是 null
//   deferred  另一個活動佔著時排隊的擋住型事件（state.ext.director.deferred），scope 相同而且還沒過期
//   notice    排隊等著的通知（state.ext.director.notices），同上；帶事件的 text（有寫才有）
//   排序：open 最前，其餘照排進去的時刻（舊的在前），同時的照事件 id。事件內容查不到（資料被換掉、拿掉）的略過
// 純函式：不寫存檔、不擲骰。「處理」就是現在的事件視窗（eventView、chooseOption）；排隊的由導演照回合放行，介面只列。

import type { GameState, Kernel } from '../../core'
import { isRecord, toMinutes } from '../../core'
import type { EventEntry, Queued } from './model'
import { EVENT_KIND, directorOf } from './model'
import { openEventOf } from './run'

export interface PendingEvent {
  id: string
  name: string
  state: 'open' | 'deferred' | 'notice'
  trigger: string | null
  /** 排進去的時刻（總分鐘）；開著的事件視窗是 null */
  since: number | null
  /** 到這一刻還沒放行就作廢（總分鐘）；開著的事件視窗是 null */
  until: number | null
  /** 還剩幾分鐘；開著的事件視窗是 null */
  minutes_left: number | null
  /** 通知的內文（事件有寫才有） */
  text?: string
  /** 找上家門的：主角回到自己的住處才會放行（F22） */
  home?: true
}

export interface ScopePending {
  scope: string
  events: PendingEvent[]
}

declare module '../../core' {
  interface HookMap {
    /** 唯讀：這個範圍現在有哪些事件在等處理（見 pending.ts 檔頭）。導演回答；範圍沒有任何一件也回答（events 空）。 */
    'director.pending': [{ state: GameState; scope: string }, ScopePending | void]
  }
}

const eventOf = (k: Pick<Kernel, 'content'>, id: string): EventEntry | undefined => (k.content.hasKind(EVENT_KIND) ? k.content.get<EventEntry>(EVENT_KIND, id) : undefined)
const nameOf = (e: { id: string; name?: unknown } | undefined, fallback: string): string => (typeof e?.name === 'string' && e.name.length > 0 ? e.name : fallback)

/** 這個範圍現在在等處理的事件（見檔頭）。 */
export function pendingOf(k: Pick<Kernel, 'content'>, state: GameState, scope: string): PendingEvent[] {
  const out: PendingEvent[] = []
  const now = toMinutes(state.time)

  const open = openEventOf(state)
  if (open) {
    const inlineScope = isRecord(open.inline) && typeof open.inline.scope === 'string' ? open.inline.scope : undefined
    const entry = inlineScope === undefined ? eventOf(k, open.event) : undefined
    const at = inlineScope ?? entry?.scope
    if (at === scope) {
      const name = isRecord(open.inline) && typeof open.inline.name === 'string' ? open.inline.name : nameOf(entry, open.event)
      out.push({ id: open.event, name, state: 'open', trigger: null, since: null, until: null, minutes_left: null })
    }
  }

  const d = directorOf(state)
  const rows: Array<[PendingEvent['state'], Queued]> = [...d.deferred.map((q): [PendingEvent['state'], Queued] => ['deferred', q]), ...d.notices.map((q): [PendingEvent['state'], Queued] => ['notice', q])]
  const waiting: PendingEvent[] = []
  for (const [kind, q] of rows) {
    if (q.scope !== scope || q.until <= now) continue
    const e = eventOf(k, q.event)
    if (!e) continue
    waiting.push({
      id: q.event, name: nameOf(e, q.event), state: kind, trigger: q.trigger, since: q.from, until: q.until, minutes_left: q.until - now, ...(q.home ? { home: q.home } : {}),
      ...(kind === 'notice' && typeof e.text === 'string' && e.text.trim().length > 0 ? { text: e.text } : {}),
    })
  }
  waiting.sort((a, b) => (a.since! - b.since!) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  return [...out, ...waiting]
}

/** 回答掛點 director.pending（index.ts 的 install 呼叫）。 */
export function installPending(k: Kernel, owner: string): void {
  k.hooks.on('director.pending', owner, ({ state, scope }) => (typeof scope === 'string' ? { scope, events: pendingOf(k, state, scope) } : undefined))
}
