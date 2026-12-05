// L6 功能 channel 的「待處理的事件」（MEDIA 4.7、UI 6.2；M7-media-gaps 第一節；暫定）：範圍 channel（每一集的觸發點 episode、每週的 channel_week）抽到的事件，
// 現在有哪些在等處理——開著的事件視窗、另一個活動佔著而延後的、排隊的通知。給頻道畫面的事件塊與工具列的徽章。
// 事件由導演抽與放行（channel 不 import 導演）：這裡問導演的唯讀掛點 director.pending（字串名字）；沒有人回答（沒裝導演）是空陣列。
// 「處理」就是現在的事件視窗（導演的 eventView、chooseOption）；排隊的由導演照回合放行，這裡只列、不改任何東西。

import type { GameState, Kernel } from '../../core'
import { isRecord } from '../../core'
import { EPISODE_SCOPE } from './episode'

export interface ChannelEvent {
  id: string
  name: string
  /** open 事件視窗開著（處理它）、deferred 延後等放行、notice 排隊的通知 */
  state: 'open' | 'deferred' | 'notice'
  trigger: string | null
  since: number | null
  until: number | null
  minutes_left: number | null
  text?: string
}

type AnyHook = (name: string, payload: unknown) => Array<{ owner: string; result: unknown }>

const STATES: readonly string[] = ['open', 'deferred', 'notice']
const orNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** 頻道現在有哪些事件在等處理（open 在最前，其餘照排進去的時刻）。沒有人回答、回答的格式不對的略過。 */
export function channelEvents(k: Kernel, state: GameState): ChannelEvent[] {
  const out: ChannelEvent[] = []
  for (const { result } of (k.hooks.run as unknown as AnyHook).call(k.hooks, 'director.pending', { state, scope: EPISODE_SCOPE })) {
    if (!isRecord(result) || !Array.isArray(result.events)) continue
    for (const e of result.events) {
      if (!isRecord(e) || typeof e.id !== 'string' || typeof e.state !== 'string' || !STATES.includes(e.state)) continue
      out.push({
        id: e.id, name: typeof e.name === 'string' ? e.name : e.id, state: e.state as ChannelEvent['state'], trigger: typeof e.trigger === 'string' ? e.trigger : null,
        since: orNull(e.since), until: orNull(e.until), minutes_left: orNull(e.minutes_left), ...(typeof e.text === 'string' ? { text: e.text } : {}),
      })
    }
    break
  }
  return out
}

/** 工具列頻道的徽章：在等處理的事件有幾件。 */
export const channelEventCount = (k: Kernel, state: GameState): number => channelEvents(k, state).length
