// 碎片的清單與內容篩選（M6-evergleam-foes；CYBERSPACE 8.9 節「每一位…內容篩選關掉牠，牠的敵人就不出現」、dev/adr/0021 W78）。
//
// 篩選的規則（給 deep 與 evergleam 照抄：它們不 import enemies，從 k.content 讀 enemy 的 fragment 欄位自己過濾）：
//   1. fragment.source 是 null（原點的首領）：一律出現。
//   2. 內容裡有 rogue_ai 這個種類、而且查得到 source 那一筆：filter 與 tag（有寫的話）都沒被玩家關掉（state.rules.contentOff 不含）才出現——和 features/lure 的 allowed 同一個算法。
//   3. 查不到 rogue_ai（沒裝 lure、或沒有那一筆）：source 這個字串本身沒被關掉才出現（contentOff 裡寫流竄 AI 的 id，例 npc_spotlight）。
// 被篩掉的碎片不出現在遭遇的抽法裡（fragmentsFor）；enemy_pick 一律不挑碎片（pick.ts：碎片是園區與海域自己指名的，不是勢力的制式兵種）。
// 篩選只管「這一筆出不出現」；對象的性別篩選（雙形象）照舊在 forms.ts。

import type { ContentEntry, GameState, Kernel } from '../../core'
import { contentAllowed } from '../../core'
import type { EnemyFragment } from './fragment'
import { fragmentOf } from './fragment'
import type { EnemyEntry } from './kinds'
import { resolveEnemy } from './kinds'

type Cx = Pick<Kernel, 'content'>
type RogueAiLite = ContentEntry & { filter?: unknown; tag?: unknown }

/** 這個流竄 AI 現在沒被內容篩選關掉（規則見檔頭）。source 是 null 一律 true。 */
export function fragmentSourceAllowed(k: Cx, state: Pick<GameState, 'rules'>, source: string | null): boolean {
  if (source === null) return true
  const ai = k.content.hasKind('rogue_ai') ? k.content.get<RogueAiLite>('rogue_ai', source) : undefined
  if (!ai) return contentAllowed(state.rules, source)
  const ok = (t: unknown) => typeof t !== 'string' || contentAllowed(state.rules, t)
  return ok(ai.filter) && ok(ai.tag)
}

/** 這一筆碎片現在出不出現（不是碎片回傳 true：它不受這個篩選管）。 */
export function fragmentAllowed(k: Cx, state: Pick<GameState, 'rules'>, e: EnemyEntry): boolean {
  const f = fragmentOf(e)
  return f === undefined || fragmentSourceAllowed(k, state, f.source)
}

export interface FragmentQuery {
  axis?: NonNullable<EnemyFragment['axis']>
  zone?: EnemyFragment['zone']
  /** true 只要標「主」的、false 只要不是的；不寫都要 */
  lord?: boolean
}

/**
 * 過篩選之後的碎片清單（已經 resolveEnemy：form_a／form_b 轉成 forms 了；照 id 排好）：符合 axis、zone、lord 的（沒寫的條件不看）。
 * 沒有敵人這個內容種類是空的。
 */
export function fragmentsFor(k: Cx, state: Pick<GameState, 'rules'>, q: FragmentQuery = {}): EnemyEntry[] {
  if (!k.content.hasKind('enemy')) return []
  const out: EnemyEntry[] = []
  for (const raw of k.content.list<EnemyEntry>('enemy')) {
    const e = resolveEnemy(k.content, raw.id)
    const f = fragmentOf(e)
    if (!f || !fragmentSourceAllowed(k, state, f.source)) continue
    if (q.axis !== undefined && f.axis !== q.axis) continue
    if (q.zone !== undefined && f.zone !== q.zone) continue
    if (q.lord !== undefined && f.lord !== q.lord) continue
    out.push(e)
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}
