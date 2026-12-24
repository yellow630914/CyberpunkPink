// L6 裝備：給組好的成品（效果 gear_give；任務、事件、委託……的獎勵）。dev/work/fix-long.md T1。
// 核心的 item 效果只給背包種類（物品、零件、構裝……）；武器、義體、防具是設計圖做成的成品，要照原廠零件組好、一件一疊才用得了，走這個效果。
// 內建的來源才收（ai: false）。寫法 { kind: 'gear_give', id: 設計圖的 id, qty: 1～100 的整數 }；設計圖要有完整的原廠零件（stock）。
// 給出來的和商店買到的一樣（核心的 stockProductChange；uid 是核心的流水號 pr<N>），放進背包，不自動穿上、裝上。

import type { BlueprintEntry, Change, ContentRegistry, Effect, Kernel } from '../../core'
import { ITEM_MAX_PER_KIND, isSafeInt, productOf, stockProductChange } from '../../core'
import { OWNER } from './model'

export const GIVE_KIND = 'gear_give'

interface GiveEffect extends Effect {
  id: string
  qty: number
}

function giveProblems(content: ContentRegistry, raw: Record<string, unknown>): string[] {
  const p: string[] = []
  const bp = typeof raw.id === 'string' && raw.id ? content.get<BlueprintEntry>('blueprint', raw.id) : undefined
  if (typeof raw.id !== 'string' || !raw.id) p.push('id 要是設計圖的 id')
  else if (!bp) p.push(`沒有 ${raw.id} 這張設計圖`)
  else {
    const info = productOf(content, bp.id, { parts: bp.stock ?? {} })
    if (!bp.stock || !info || info.parts.length === 0 || info.missing.length > 0) p.push(`設計圖 ${bp.id} 沒有完整的原廠零件（stock），組不出成品`)
  }
  // 一件一疊：和 item 效果同一個天花板（防呆），免得一筆寫錯的數字塞爆背包
  if (!isSafeInt(raw.qty) || raw.qty < 1 || raw.qty > ITEM_MAX_PER_KIND) p.push(`qty 要是 1～${ITEM_MAX_PER_KIND} 的整數`)
  return p
}

export function installGive(k: Kernel): void {
  k.effects.register<GiveEffect>({
    kind: GIVE_KIND, owner: OWNER, ai: false,
    validate: (raw, ctx) => giveProblems(ctx.content, raw),
    toChanges(e, ctx) {
      const bp = ctx.content.get<BlueprintEntry>('blueprint', e.id)!
      const first = ctx.state.seq.uid + 1
      const items = Array.from({ length: e.qty }, (_, i): Change => stockProductChange(bp, `pr${first + i}`))
      return [...items, { op: 'uid', advance: e.qty }]
    },
    describe: (e, ctx) => `得到 ${ctx.content.get<BlueprintEntry>('blueprint', e.id)?.name ?? e.id}${e.qty > 1 ? ` ×${e.qty}` : ''}`,
  })
}
