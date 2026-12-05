// L6 功能 npcs：一個人的人物卡資料（M6-npc-rel；唯讀）：三段描述（npcDescOf：base ?? 內容原文，後面接 add）、關係標籤、等確認的提議、下一道好感度門檻。
// 畫面與給 AI 的人物資料讀這裡，不自己組描述、不自己讀 state.ext.npcs。

import type { GameState, Kernel } from '../../core'
import type { DescView } from './desc'
import { npcDescOf } from './desc'
import type { Npc, RelPending } from './model'
import { npcOf, readNpcs } from './model'
import { npcLookText } from './generate'
import type { GateView } from './templates'
import { gateView } from './templates'
import { relTagOf, relTags } from './rel'

export interface NpcView {
  id: string
  name: string
  source: Npc['source']
  /** 固定 NPC 才有（三段：外觀、穿著、性格） */
  desc: DescView | null
  /** 關係標籤（沒有是 null） */
  rel: { id: string; name: string } | null
  /** 等玩家確認的標籤提議（沒有是 null） */
  pending: RelPending | null
  /** 下一道好感度門檻（只給 at 與一句說明，不給條件）；沒有門檻擋著是 undefined */
  gate?: GateView
  /** 生成時組好外貌句子的人才有（NPC-GEN-1；NPC_SYSTEM 13.9～13.11）：部位的句子一段、這一週的穿著一段。畫面照它顯示（UI-NPC-LOOK-1） */
  look?: { body: string; outfit: string }
}

export function npcView(k: Kernel, state: GameState, id: string): NpcView | undefined {
  const n = npcOf(k, state, id)
  if (!n) return undefined
  const tag = relTagOf(state, id)
  const gate = gateView(k, state, id)
  const look = n.source === 'gen' ? npcLookText(k, state, n) : null
  return {
    id, name: state.actors[id]?.name ?? n.name, source: n.source, desc: npcDescOf(k, state, id),
    rel: tag === null ? null : { id: tag, name: relTags(k).find((t) => t.id === tag)?.name ?? tag },
    pending: readNpcs(state).rel_pending?.find((p) => p.npc === id) ?? null,
    ...(gate ? { gate } : {}),
    ...(look && look.body !== '' ? { look } : {}),
  }
}
