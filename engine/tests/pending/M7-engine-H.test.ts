// dev/work/M7-engine-H.md 第 5 節「給下游」的驗收測試：工單做完之前照預期失敗。跑法：npx vitest run -c vitest.pending.config.ts tests/pending/M7-engine-H.test.ts
// 做完把這個檔搬到 tests/features/（npcs 那一條給 NPC-GEN-1 之後接手的人；契約面板的談判按鈕在 ui/ 另寫）。
// 規格：dev/adr/0054 第二、三節；LEWD_SYSTEM 第 7 節；NPC_SYSTEM 第 13 節（生成的人也有 faction）。

import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { allFeatures } from '../../src/features'
import { contractBind, holderWhere, npcFaction } from '../../src/features/contract'
import { CORE_PACK } from '../../data'
import { makeGame } from '../../src/testkit'

const PACK: ContentPack = { id: 'engine_h_pending', content: { npc: [{ id: 'npc_pend_x', name: '測試人', kind: 'citizen', faction: 'hizakura' }] } as unknown as ContentPack['content'] }
const full = () => makeGame({ features: allFeatures(), content: [CORE_PACK, PACK] } as never).game

describe('npcs 回答 contract.npc_faction（M7-engine-H BN13 的下游；NPC-GEN-1 之後）', () => {
  it('固定的 NPC：npcs 用 npcOf 的 faction 回答（不是 contract 自己退回去看內容）', () => {
    const g = full()
    const answers = g.k.hooks.run('contract.npc_faction' as never, { state: g.state, npc: 'npc_pend_x' } as never) as Array<{ owner: string; result: unknown }>
    expect(answers.find((a) => a.owner === 'npcs')?.result).toBe('hizakura')
    expect(npcFaction(g.k, g.state, 'npc_pend_x')).toBe('hizakura')
  })

  it('個人持約人：觸發點的 where.faction、契約範圍的 $faction 是他的勢力', () => {
    const g = full()
    const c = { holder: { kind: 'person' as const, name: '測試人', npc: 'npc_pend_x' }, relation: 'formal' as const }
    expect(holderWhere(g.k, g.state, c as never)).toMatchObject({ holder: 'person', faction: 'hizakura', npc: 'npc_pend_x' })
    // 主角是持約人那一方：持有的人的勢力（他要在 state.actors 裡；這裡只驗沒有持有時不答）
    expect(contractBind(g.k, g.state, { scope: 'contract', point: 'daily', event: { id: 'x' } })).toBeUndefined()
  })
})
