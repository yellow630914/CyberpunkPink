import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import type { KindInfo } from '@engine/src'
import { battleEffectKinds, commonFirst, outcomeKinds, paramIndex } from '@engine/src'
import { useEngine } from '../stores/engine'
import { PARAM_TABLE_LIST } from './paramTables'

/** 效果清單寫在哪裡：一般的事件效果、事件選項的結果（多開戰、接下一件事件、開活動）、戰鬥的效果 */
export type EffectUse = 'event' | 'outcome' | 'battle'

const PARAMS = paramIndex(PARAM_TABLE_LIST)
const BATTLE = PARAM_TABLE_LIST.filter((t) => t.of === 'battle')
/** 登錄表在遊戲裡（studio.effectKinds）；介面拿不到內核，把那份清單包成登錄表的樣子交給引擎排 */
const sourceOf = (list: readonly KindInfo[]): Parameters<typeof outcomeKinds>[0] =>
  ({ effects: { list: () => list.map((k) => ({ kind: k.kind, owner: k.owner, ...(k.ai !== undefined ? { ai: k.ai } : {}) })) } }) as unknown as Parameters<typeof outcomeKinds>[0]

let last: { from: readonly KindInfo[]; event: KindInfo[]; outcome: KindInfo[] } | null = null
let battle: KindInfo[] | null = null

/** 這裡能選的效果種類，常用的在前。整份只算一次，每一格共用 */
export function useEffectKinds(use: () => EffectUse): ComputedRef<readonly KindInfo[]> {
  const eng = useEngine()
  return computed(() => {
    if (use() === 'battle') return (battle ??= battleEffectKinds({ battle: { effectIds: () => BATTLE.map((t) => t.kind), getEffect: () => undefined } } as unknown as Parameters<typeof battleEffectKinds>[0], PARAMS))
    if (!last || last.from.length === 0) { const from = eng.studio.effectKinds(); last = { from, event: commonFirst(from), outcome: outcomeKinds(sourceOf(from), PARAMS) } }
    return last[use() as 'event' | 'outcome']
  })
}
