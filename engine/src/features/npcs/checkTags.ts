// L6 功能 npcs：檢定的情境標籤 target:*（M7-perk-stats；CHARACTER 4.5「怎麼讀」；AUDIT-skills AQ1、AQ2；dev/adr/0041 第三節）。
//
// 擲檢定時 ctx.target 是一個有勢力的 NPC（npcOf 讀到的 faction；沒寫勢力的人不猜）就發：
//   target:<勢力類別>  corp、street、public（看得懂合約對 target:corp、幫派有面子對 target:street）
//   target:authority   類別是 corp 或 public 的另加（看起來可靠：市警與企業）
//   target:<勢力 id>   勢力本身（target:police、target:hizakura）
//   target:outsider    旗標有 outsider 的人（外地人；0km-W14，翻譯耳夾「對外地人交涉 +1」）。不看勢力：沒勢力的外地人也發
// 只答自己知道的；不擲骰、不改狀態。

import type { FactionEntry, Kernel } from '../../core'
import { npcOf } from './model'

export const TARGET_TAG_PREFIX = 'target:'
export const AUTHORITY_TAG = 'target:authority'
/** NPC 旗標 outsider（外地人）對應的標籤。 */
export const OUTSIDER_FLAG = 'outsider'
export const OUTSIDER_TAG = 'target:outsider'

export function installCheckTags(k: Kernel): void {
  k.stats.addCheckTags('npcs', (state, _actor, ctx) => {
    if (!ctx.target) return []
    const n = npcOf(k, state, ctx.target)
    const out = n?.flags.includes(OUTSIDER_FLAG) ? [OUTSIDER_TAG] : []
    const f = n?.faction !== undefined ? k.content.get<FactionEntry>('faction', n.faction) : undefined
    if (!f) return out
    return [`${TARGET_TAG_PREFIX}${f.class}`, ...(f.class === 'corp' || f.class === 'public' ? [AUTHORITY_TAG] : []), `${TARGET_TAG_PREFIX}${f.id}`, ...out]
  })
}
