// L6 功能 live 的收播閒話（M7-media-followups CR；MEDIA 13.3 節；dev/adr/0026 第七節；暫定）。
// 直播收播時，照這一場的級（冷清、熱、爆；viewers.tier）查規則表 live_rule.buzz：大於 0 就放一則關於主角的閒話（核心的效果 buzz，來源 from: 'live'）。
//   只做直播收播（使用者 2026-12-05 對 CR 的裁決：戰場成名、偶像等其他來源不做）；不進頻道的直播（館的內場）不放。
//   同一句還有人在傳的時候不再放一則（字是固定的，再放只是同一句寫兩次）。
//   字是固定的一句、不帶數字；產生的區是開播時所在的區（查不到這一區就當全城）；成人的直播與館的標籤跟著閒話走（內容篩選認它）。
// 效果走 k.effects（內建的來源）；沒有人註冊 buzz（不是整組功能的世界）、驗不過的不放，不擋收播。

import type { Change, GameState, Kernel } from '../../core'
import { buzzList, effectCtx } from '../../core'
import type { SettledBuzz, Viewers } from './model'
import { liveRules } from './model'

const TEXT_HOT = (name: string): string => `${name}的直播很熱，有人在傳。`
const TEXT_BLAST = (name: string): string => `${name}的直播爆了，整個城都在傳。`

/** 這一場要放的閒話（沒有就是 null）：看級與規則表、有沒有進頻道。純函式。 */
export function buzzOfSettle(
  k: Kernel, state: GameState,
  o: { tier: Viewers['tier']; toChannel: boolean; by: string; where?: { district?: string }; adult: boolean; tags: readonly string[] },
): SettledBuzz | null {
  if (!o.toChannel) return null
  const heat = liveRules(k).buzz[o.tier]
  if (!(heat >= 1 && heat <= 3)) return null
  const name = state.actors[o.by]?.name ?? '你'
  const text = o.tier === 'blast' ? TEXT_BLAST(name) : TEXT_HOT(name)
  const district = o.where?.district
  const tags = [...new Set(o.tags)].slice(0, 8)
  return { heat, text, ...(district ? { district } : {}), ...(o.adult ? { adult: true as const } : {}), ...(tags.length > 0 ? { tags } : {}) }
}

/** 把一則閒話經效果 buzz 變成變更（內建的來源）；同一句直播的閒話還在傳時是空的；沒有這個效果、驗不過（區查不到之類）時先去掉區再試，還是不行就是空的。 */
export function buzzChanges(k: Kernel, state: GameState, b: SettledBuzz): Change[] {
  if (!k.effects.has('buzz')) return []
  if (buzzList(state, { pc: true }).some((x) => x.source === 'live' && x.text === b.text)) return []
  const ctx = effectCtx(k, state, { source: 'builtin' })
  const make = (withDistrict: boolean) => ({
    kind: 'buzz', text: b.text, pc: true, heat: b.heat, from: 'live', ...(withDistrict && b.district ? { district: b.district } : {}),
    ...(b.adult ? { adult: true } : {}), ...(b.tags ? { tags: [...b.tags] } : {}),
  })
  for (const e of b.district ? [make(true), make(false)] : [make(false)]) {
    if (k.effects.validate([e], ctx).length > 0) continue
    const res = k.effects.resolve([e], ctx)
    if (res.errors.length === 0) return res.changes
  }
  return []
}
