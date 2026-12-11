// L6 功能 npcs：誘惑成功之後，引擎先判斷「有沒有可能」進成人場景（0g8；NPC_SYSTEM 6.5 節、LEWD_SYSTEM 3.1 節、AI_TASKS 3.5 節）。
//
// 規格（6.5 節）：誘惑成功時，引擎判斷「可能」——雙方都在可以發生的地方、對方的親密度 20 以上或對方的傾向與情境相合、內容篩選允許——才送 scene_gate。
// 可能與否只由這裡決定（純函式、不改狀態）；外殼（shell/ai/sceneChains.ts）只照結果決定問不問 AI、不可能時日誌寫哪一句。
//
// 這一份實作的讀法（暫定，規格只寫了條件的名字）：
//   親密度   對方對主角的親密度 ≥ SCENE_AFFINITY（20）。看這一次行動開始之前的值（這一次誘惑自己加的 +3 不算進來）。
//   傾向相合 對方「有」或「深」的傾向標籤（心底的「潛在」本人還沒察覺，不算）當中，至少有一個也是主角的：
//              ① 主角的傾向標籤（有或深；條件 tendency_tag）——和場景契合同一個讀法（scene 的 fit 數的就是雙方共有的標籤）；
//              ② 主角現在看得到的穿著風格（條件 style；扮相軸的標籤直接用服裝風格，LEWD_SYSTEM 1.1 節）。
//            讀的是實際的狀態，不看主角「知不知道」對方的傾向（知道與否只影響檢定的難度，6.2 節）。
//   雙方在可以發生的地方／內容篩選允許：互動本來就要相鄰才能做（interactBlock），內容篩選關掉的題材誘惑按鈕本來就灰掉、scene_gate 的清單也已經刪過，這裡不再重複。
//
// 只判斷誘惑（npc_seduce、資料裡的 flirt）而且對象是這個功能認得的人；行動或事件明寫了場景設定的（性交易、場所的工作、寫好的事件）不走這裡。
// 不 import 別的功能：別人的資料只經由條件（tendency_tag、style）讀。

import type { ActionInput, Condition, GameState, Kernel } from '../../core'
import { meterOf } from '../../core'
import { AFFINITY, npcOf } from './model'

/** 誘惑的種類（NPC 互動的 npc_seduce，與資料裡通用的 flirt）。 */
export const SEDUCE_KINDS: readonly string[] = ['npc_seduce', 'flirt']

/** 親密度到幾點以上就算有可能（NPC_SYSTEM 6.5 節：20）。 */
export const SCENE_AFFINITY = 20

export interface SeduceGate {
  possible: boolean
  /** 憑什麼可能：親密度、傾向（兩個都成立算親密度）；不可能時沒有 */
  via?: 'affinity' | 'tendency'
  /** 不可能時給玩家看的完整句子（日誌用；不寫出對方有哪些傾向） */
  reason?: string
  /** 判斷的對象 */
  npc: string
  affinity: number
}

/** 主角和對方共有的傾向（對方有或深的標籤，主角也有、或穿著那個風格）。沒有人註冊那兩個條件就都不成立。 */
export function sharedTendency(k: Kernel, state: GameState, npcId: string): string[] {
  const n = npcOf(k, state, npcId)
  if (!n || !state.pc) return []
  const kinds = k.conditions.kinds()
  const ctx = { state, stats: k.stats, timeRules: k.timeRules, actor: state.pc }
  const hit = (c: Condition): boolean => k.conditions.test(c, ctx)
  return Object.entries(n.tendencies.tags)
    .filter(([, st]) => st === 'has' || st === 'deep')
    .map(([tag]) => tag)
    .filter((tag) => (kinds.includes('tendency_tag') && hit({ kind: 'tendency_tag', tag } as Condition)) || (kinds.includes('style') && hit({ kind: 'style', tag } as Condition)))
    .sort()
}

/**
 * 這一次誘惑「有沒有可能」進場景。傳進來的狀態是這一次行動開始之前的（對象還不是角色時，已經先套上起手的「認識」）。
 * 不是誘惑、對象不是這個功能認得的人（沒有指定、查不到、就是主角自己）時回 null：不在這裡判斷，外殼照原本的做法。
 */
export function seduceGate(k: Kernel, state: GameState, input: ActionInput): SeduceGate | null {
  if (!SEDUCE_KINDS.includes(input.kind) || typeof input.target !== 'string' || input.target === state.pc) return null
  const n = npcOf(k, state, input.target)
  if (!n) return null
  const affinity = meterOf(k, state, AFFINITY, n.id)
  if (affinity >= SCENE_AFFINITY) return { possible: true, via: 'affinity', npc: n.id, affinity }
  if (sharedTendency(k, state, n.id).length > 0) return { possible: true, via: 'tendency', npc: n.id, affinity }
  return {
    possible: false, npc: n.id, affinity,
    reason: `${n.name}和你還不夠熟（親密度 ${affinity}，要到 ${SCENE_AFFINITY} 以上），你們也沒有對得上的傾向。`,
  }
}
