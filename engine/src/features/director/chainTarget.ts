// L6 功能 director：chain 指到的下一件是哪一筆（M7-small-5；dev/adr/0060 第三節）。
//
// 一般的事件：資料裡的 event。查不到時問掛點 director.chain_target：別的功能用內嵌的整筆回答（戰敗事件 chain 到另一件戰敗事件：
// features/defeat 在有等待中的戰敗時，把那一件組成內嵌的事件交回來）。回答的是 { inline }，事件視窗照內嵌的開（存進 open.inline，讀檔照樣在）。
// 載入時（ready）沒有狀態，只查資料裡的 event；內嵌的事件（戰敗開的那一件）在開的那一刻帶真的狀態查，問得到掛點。

import type { GameState, Kernel } from '../../core'
import { clone, isRecord } from '../../core'
import type { EventBodyFields } from './body'
import { EVENT_KIND } from './model'

declare module '../../core' {
  interface HookMap {
    /**
     * chain 指到的 id 不是資料裡的事件時問一次（M7-small-5；dev/adr/0060 第三節）：這一件是誰的、組成內嵌的事件交回來。
     * version 是前一件的版本（下一件盡量照它）。回答 { inline }（一筆事件的內文：id、name、text／stages／versions、cast、tags……），
     * 第一個合格的回答算數；沒有人回答就是查不到。戰敗（features/defeat）在有等待中的戰敗、id 是戰敗事件時回答。處理函式只讀，不改狀態。
     */
    'director.chain_target': [{ state: GameState; event: string; version?: string }, { inline: Record<string, unknown> } | void]
  }
}

export interface ChainTarget {
  entry: EventBodyFields
  /** 掛點回答的內嵌整筆（資料裡的事件沒有這個欄位） */
  inline?: Record<string, unknown>
}

/** chain 指到的那一件：資料裡的事件優先；查不到而且有狀態時問 director.chain_target。都沒有是 undefined。 */
export function chainTargetOf(k: Pick<Kernel, 'content' | 'hooks'>, state: GameState | undefined, id: string, version?: string): ChainTarget | undefined {
  const found = k.content.get<EventBodyFields>(EVENT_KIND, id)
  if (found) return { entry: found }
  if (!state) return undefined
  for (const { result } of k.hooks.run('director.chain_target', { state, event: id, ...(version !== undefined ? { version } : {}) })) {
    if (isRecord(result) && isRecord(result.inline) && typeof result.inline.id === 'string' && result.inline.id) {
      const inline = clone(result.inline)
      return { entry: inline as unknown as EventBodyFields, inline }
    }
  }
  return undefined
}
