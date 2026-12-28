// L6 功能 npcs：對話選單的話題（M6-npc-rel；dev/adr/0021 第十三節）。
// 掛點 npcs.topics { state, npc } → Array<{ id, label, block?, act }> | void（npcs 宣告、問；任務線的功能回答：這個人現在有哪些「談那件事」之類的話題）。
//   id 是話題的識別（同一個人不重複），label 是選單上的字，block 是灰掉的原因（給玩家看的完整句子），act 是回答的功能自己的入口識別（npcs 只把它交出去，選了之後由回答的功能處理）。
// 互動清單（interactions）把回答列在最後：kind 是 npc_topic、topic 帶 { id, act }；沒有人回答時清單和以前一樣。
// 回答的格式不對（不是陣列、少欄位）整筆略過，不讓一個壞回答弄壞選單。

import type { GameState, Kernel } from '../../core'
import { isRecord } from '../../core'

export const TOPIC_KIND = 'npc_topic'

export interface Topic {
  id: string
  label: string
  /** 灰掉的原因（完整的句子）；可以談是沒有 */
  block?: string
  /** 回答的功能自己的入口識別 */
  act: string
}

declare module '../../core' {
  interface HookMap {
    /**
     * 對話選單的話題（npcs 宣告、問；M6-npc-rel）：回這個人現在有哪些話題 { id, label, block?, act }。
     * block 是灰掉的原因；act 是回答的功能自己的入口識別（npcs 只把它交出去）。回答要從狀態導出，唯讀。
     */
    'npcs.topics': [{ state: GameState; npc: string }, Topic[] | void]
    /**
     * 現在在找誰（npcs 宣告、問；v0.1.7）：回主角現在有事要當面找的人的 id（任務開頭或進行中的任務點掛在他身上）。
     * 他在這一塊街上時，視野外也列在附近的人（和約好見面的人同一個做法）。回答要從狀態導出，唯讀。
     */
    'npcs.sought': [{ state: GameState }, string[] | void]
  }
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/** 現在有事要當面找的人（掛點 npcs.sought 的回答合起來）。 */
export function soughtIds(k: Pick<Kernel, 'hooks'>, state: GameState): Set<string> {
  const out = new Set<string>()
  for (const { result } of k.hooks.run('npcs.sought', { state })) if (Array.isArray(result)) for (const id of result as unknown[]) if (isText(id)) out.add(id)
  return out
}

/** 這個人現在的話題：每個回答的功能各給一串，照註冊順序接起來，同 id 只留第一個。 */
export function topicsOf(k: Pick<Kernel, 'hooks'>, state: GameState, npc: string): Topic[] {
  const out: Topic[] = []
  const seen = new Set<string>()
  for (const { result } of k.hooks.run('npcs.topics', { state, npc })) {
    if (!Array.isArray(result)) continue
    for (const t of result as unknown[]) {
      if (!isRecord(t) || !isText(t.id) || !isText(t.label) || !isText(t.act) || (t.block !== undefined && !isText(t.block)) || seen.has(t.id)) continue
      seen.add(t.id)
      out.push({ id: t.id, label: t.label, act: t.act, ...(t.block !== undefined ? { block: t.block } : {}) })
    }
  }
  return out
}
