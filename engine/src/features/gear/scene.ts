// L6 裝備回答成人場景的兩個掛點（0kn-S3；掛點由 features/scene 宣告，這裡只認名字與格式，不 import）：
//   scene.passives  戴著的飾品寫了 scene_passive 的：原樣交給場景（寫法同共鳴；開場、per_round、link_bonus、first_link_fit、on…）。
//   scene.body      戴著的飾品寫了 part_sense（{ 部位 id: 加減 }，穿孔類）的：部位的敏感度加減；{ pick: n } 由場景落在這個人最敏感的部位上。
// 沒戴著（拿下來、在背包裡）不回答。只在現實（meat）回答 scene.body：內海用的是化身（和義體一樣）。
// 預裝的道具（ITEMS 7.3 節規則 2）還沒有「裝上了」的紀錄，所以這裡只認戴在飾品格的；預裝的機制做好時用同一個掛點回答。

import type { ActorId, GameState, ItemEntry, Kernel } from '../../core'
import { isRecord } from '../../core'
import { gearOf } from './model'

type AnyHook = (name: string, owner: string, fn: (payload: never) => unknown) => void
type Rec = ItemEntry & Record<string, unknown>

/** 這個人戴著的飾品（有 gear 資料的才有；一件寫在兩格也只算一次）。 */
function wornAccessories(k: Pick<Kernel, 'content'>, state: GameState, actor: ActorId): Rec[] {
  if (!state.actors[actor]?.ext.gear) return []
  const out: Rec[] = []
  for (const id of new Set(Object.values(gearOf(state, actor).acc))) {
    const item = typeof id === 'string' ? k.content.get<Rec>('item', id) : undefined
    if (item) out.push(item)
  }
  return out
}

/** 掛點 scene.passives 的回答：戴著的飾品的 scene_passive。 */
export function scenePassives(k: Pick<Kernel, 'content'>, state: GameState, actor: ActorId): Array<{ id: string; scene: Record<string, unknown> }> | undefined {
  const out = wornAccessories(k, state, actor).filter((i) => isRecord(i.scene_passive)).map((i) => ({ id: i.id, scene: i.scene_passive as Record<string, unknown> }))
  return out.length > 0 ? out : undefined
}

/** 掛點 scene.body 的回答：戴著的飾品的 part_sense 加起來（格式不對的略過，載入時另外檢查）。 */
export function sceneBody(k: Pick<Kernel, 'content'>, state: GameState, actor: ActorId, layer: string): { sensitivity: Record<string, number> } | undefined {
  if (layer !== 'meat') return undefined
  const sensitivity: Record<string, number> = {}
  for (const item of wornAccessories(k, state, actor)) {
    if (!isRecord(item.part_sense)) continue
    for (const [part, n] of Object.entries(item.part_sense)) if (typeof n === 'number' && Number.isFinite(n) && n !== 0) sensitivity[part] = (sensitivity[part] ?? 0) + n
  }
  return Object.keys(sensitivity).length > 0 ? { sensitivity } : undefined
}

export function installScene(k: Kernel, owner: string): void {
  const on = k.hooks.on.bind(k.hooks) as unknown as AnyHook
  on('scene.passives', owner, (({ state, actor }: { state: GameState; actor: string }) => scenePassives(k, state, actor)) as never)
  on('scene.body', owner, (({ state, actor, layer }: { state: GameState; actor: string; layer: string }) => sceneBody(k, state, actor, layer)) as never)
}
