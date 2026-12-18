// L6 功能 scene 的場景被動的第三個來源（0kn-S3；dev/work/0kn-scene-items.md 的 F、G、H 類、機制 3）：
// 穿著的飾品（以及之後會預裝的道具）寫 `scene_passive`，格式與用法和共鳴、被動夜課技能的 scene 相同（opening、per_round、link_bonus、first_link_fit、
// keep_extra_links、load_cap、on…；night.ts 的 mergeScene 一起併進 resonanceOf）。這裡只宣告掛點 scene.passives：誰穿著什麼是 gear 的事，scene 不 import gear。
// 沒有穿著（拿下來、在背包裡）就沒有人回答，所以不算。

import type { ActorId, GameState, Kernel } from '../../core'
import { isRecord } from '../../core'

/** 掛點 scene.passives 的一筆：id 是來源的物品 id，scene 是物品的 scene_passive 原樣（格式由 night.ts 檢查與讀）。 */
export interface ScenePassiveEntry { id: string; scene: Record<string, unknown> }

declare module '../../core' {
  interface HookMap {
    /**
     * 成人場景問一個人身上有哪些「場景被動」（掛點由 features/scene 宣告；gear 回答戴著的飾品、之後預裝的道具回答預裝的）：
     * 回傳 [{ id: 物品 id, scene: 那件物品的 scene_passive }]。沒有人回答時只有共鳴與學會的被動技能。
     */
    'scene.passives': [{ state: GameState; actor: ActorId }, ScenePassiveEntry[] | void]
  }
}

/** 問一個人身上所有的場景被動來源（所有回答合起來；格式不對的略過，載入時另外檢查）。沒有 hooks 時是空的。 */
export function scenePassivesOf(k: Partial<Pick<Kernel, 'hooks'>>, state: GameState, actor: ActorId): ScenePassiveEntry[] {
  if (!k.hooks) return []
  const out: ScenePassiveEntry[] = []
  for (const h of k.hooks.run('scene.passives', { state, actor })) {
    const list = h.result as unknown
    if (!Array.isArray(list)) continue
    for (const e of list) if (isRecord(e) && typeof e.id === 'string' && isRecord(e.scene)) out.push({ id: e.id, scene: e.scene })
  }
  return out
}
