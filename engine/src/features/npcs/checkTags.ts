// L6 功能 npcs：檢定的情境標籤 target:*（M7-perk-stats；CHARACTER 4.5「怎麼讀」；AUDIT-skills AQ1、AQ2；dev/adr/0041 第三節）。
//
// 擲檢定時 ctx.target 是一個有勢力的 NPC（npcOf 讀到的 faction；沒寫勢力的人不猜）就發：
//   target:<勢力類別>  corp、street、public（看得懂合約對 target:corp、幫派有面子對 target:street）
//   target:authority   類別是 corp 或 public 的另加（看起來可靠：市警與企業）
//   target:<勢力 id>   勢力本身（target:police、target:hizakura）
// 只答自己知道的；不擲骰、不改狀態。

import type { FactionEntry, Kernel } from '../../core'
import { npcOf } from './model'

export const TARGET_TAG_PREFIX = 'target:'
export const AUTHORITY_TAG = 'target:authority'

export function installCheckTags(k: Kernel): void {
  k.stats.addCheckTags('npcs', (state, _actor, ctx) => {
    if (!ctx.target) return []
    const n = npcOf(k, state, ctx.target)
    const f = n?.faction !== undefined ? k.content.get<FactionEntry>('faction', n.faction) : undefined
    if (!f) return []
    return [`${TARGET_TAG_PREFIX}${f.class}`, ...(f.class === 'corp' || f.class === 'public' ? [AUTHORITY_TAG] : []), `${TARGET_TAG_PREFIX}${f.id}`]
  })
}
