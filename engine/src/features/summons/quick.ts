// L6 功能 summons：快取格裡的無人機變成這一場的型號（M7-engine-D；COMBAT_SYSTEM 9.1 節「放出：從快取格放一台」；dev/adr/0039 第二節）。
// 物品的 drone 欄（核心 ItemEntry.drone：kind、grade、net?、ram?）就是一個型號。開打時（unit.ready）有角色的單位，
// 快取格（unit.quick，裝備的 loadout 帶進來的；內海只帶 drone.net 的）裡每一件變成一台 DroneDef，接在 ext.summons.drones 原本的後面
// （原本的索引不變，`drone:<索引>` 的記錄照舊）。同一個單位只做一次（ext.summons.quick）。
// 無人機不是消耗品：放出、收回、被擊落都不動快取格，所以戰後裝備的結算不扣（unit.quick 沒變）。不 import 別的功能。

import type { ItemEntry, Kernel } from '../../core'
import { isRecord } from '../../core'
import type { DroneDef, SummonsExt } from './drones'
import { OWNER } from './drones'

/** 快取格裡的無人機物品變成型號：qty 幾件就幾台；名字是物品的名字、item 是物品 id；net 只有 true 才寫、ram 大於 0 才寫。 */
export function quickDrones(content: Pick<Kernel['content'], 'get'>, quick: ReadonlyArray<{ item: string; qty: number }>): DroneDef[] {
  const out: DroneDef[] = []
  for (const q of quick) {
    const e = content.get<ItemEntry>('item', q.item)
    const d = e?.drone
    if (!e || !isRecord(d)) continue
    const def: DroneDef = { kind: d.kind, grade: d.grade, name: e.name, item: e.id, ...(d.net === true ? { net: true as const } : {}), ...(typeof d.ram === 'number' && d.ram > 0 ? { ram: d.ram } : {}) }
    for (let i = 0; i < Math.max(0, Math.floor(q.qty)); i++) out.push({ ...def })
  }
  return out
}

export function installQuickDrones(k: Kernel): void {
  k.battle.on('unit.ready', OWNER, ({ run, unit }) => {
    if (!unit.actor) return
    const cur = (isRecord(unit.ext.summons) ? unit.ext.summons : {}) as SummonsExt
    if (cur.quick) return
    const add = quickDrones(run.k.content, unit.quick)
    if (!add.length) return
    unit.ext.summons = { ...cur, drones: [...(Array.isArray(cur.drones) ? cur.drones : []), ...add], quick: true }
  })
}
