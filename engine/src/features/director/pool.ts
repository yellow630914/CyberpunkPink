// L6 功能 director 的掛點 director.pool（M6-director-seams；dev/adr/0021 第五節、W34）：別的功能交給導演的「合成候選」。
// 導演每次幫一個範圍挑候選時問一次 { state, scope, point }，回答 EventLike[]：不擋的通知事件的子集，沒有寫在資料裡，由那個功能當場合成
// （例：任務線的 bond 開頭，一條線一筆，notice 是 start_quest）。導演把回答換成不擋的事件，和資料裡的事件過同一條流程：
// 內容篩選、where、when、requires、權重、類型平衡；放行就是不擋的通知（效果當場結算、一份 event.notice）。
// 沒有人回答（沒裝那個功能、或沒有東西要給）時候選和以前逐位元組一樣。回答的格式不對的一筆略過，不丟錯。

import type { GameState, Kernel } from '../../core'
import { isRecord, isSafeInt } from '../../core'
import type { EventEntry, Scope } from './model'
import { EVENT_KIND, eventProblems } from './model'

/** 別的功能交給導演的一件合成候選。 */
export interface EventLike {
  /** 要以「<功能>:」開頭（例：quest:bond:shiori），不能和資料裡的事件 id 撞 */
  id: string
  /** 回答的那個範圍（導演問的那一個） */
  scope: string
  triggers: string[]
  weight: number
  requires?: EventEntry['requires']
  where?: EventEntry['where']
  when?: EventEntry['when']
  tags?: string[]
  /** 被挑中時當場結算的效果（照不擋的通知處理） */
  notice: Array<Record<string, unknown>>
  /** 選填：通知的一句話（沒寫就用 id） */
  text?: string
  /** 選填：同一件幾天內不重複；不寫就沒有冷卻（範圍的 repeat_days 不套用） */
  repeat_days?: number
  category?: EventEntry['category']
  adult?: boolean
}

declare module '../../core' {
  interface HookMap {
    /**
     * 導演為一個範圍挑候選時問一次：有沒有合成的候選要放進這一次的候選裡。回傳 EventLike[]（沒有就不回答）。
     * 回答的格式不對的一筆略過；id 和資料裡的事件重複的略過（同一個 id 先答的算）。
     */
    'director.pool': [{ state: GameState; scope: string; point: string }, EventLike[] | void]
  }
}

/** 合成候選的 id：功能 id、冒號、之後至少一個字。 */
const POOL_ID = /^[a-z][a-z0-9_]*:\S+$/

const pooled = new WeakSet<object>()

/** 這件候選是合成的（不在資料裡）。 */
export const isPooled = (e: object): boolean => pooled.has(e)

function normal(k: Kernel, raw: unknown, scope: string): EventEntry | null {
  if (!isRecord(raw) || typeof raw.id !== 'string' || !POOL_ID.test(raw.id) || raw.scope !== scope) return null
  if (k.content.get(EVENT_KIND, raw.id)) return null
  if (!Array.isArray(raw.notice) || !raw.notice.every(isRecord)) return null
  if (raw.repeat_days !== undefined && !(isSafeInt(raw.repeat_days) && raw.repeat_days >= 0)) return null
  if (raw.text !== undefined && (typeof raw.text !== 'string' || raw.text.trim().length === 0)) return null
  // 表頭的格式照事件的檢查（scope、triggers、where、when、requires、weight、tags、category、adult）
  const entry: Record<string, unknown> = {
    id: raw.id, scope: raw.scope, triggers: raw.triggers, weight: raw.weight, blocking: false, effects: raw.notice, repeat_days: raw.repeat_days ?? 0,
    ...(raw.requires !== undefined ? { requires: raw.requires } : {}), ...(raw.where !== undefined ? { where: raw.where } : {}), ...(raw.when !== undefined ? { when: raw.when } : {}),
    ...(raw.tags !== undefined ? { tags: raw.tags } : {}), ...(raw.text !== undefined ? { text: raw.text } : {}), ...(raw.category !== undefined ? { category: raw.category } : {}),
    ...(raw.adult !== undefined ? { adult: raw.adult } : {}),
  }
  if (raw.weight === undefined || eventProblems(k, entry).length > 0) return null
  pooled.add(entry)
  return entry as unknown as EventEntry
}

/** 這個範圍、這個觸發點，別的功能交給導演的合成候選（已經換成不擋的事件、格式不對與重複的略過）。 */
export function poolEvents(k: Kernel, state: GameState, scope: Scope, point: string): EventEntry[] {
  const out: EventEntry[] = []
  for (const { result } of k.hooks.run('director.pool', { state, scope: scope.id, point })) {
    if (!Array.isArray(result)) continue
    for (const raw of result) {
      const e = normal(k, raw, scope.id)
      if (e && !out.some((x) => x.id === e.id)) out.push(e)
    }
  }
  return out
}
