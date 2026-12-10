// 驗收測試（目前會失敗）：0cw 出身線的「找你的人」（讀正式包；總指揮照 docs/content/QUESTS.md 重建正式包之後才會過）。
// 工單：dev/work/0cw-opening-narration.md（「總指揮：重建正式包」）。設計：dev/adr/0095。
// 過了之後搬到 engine/tests/shell/0cw-opening-narration.pack.test.ts。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

/** 使用者 2026-12-10（0cw）：蜂巢與企業是阿蓮，車族瑪拉，歡場夢露，舊港陸伯，櫻町千早，地下伊萊莎。 */
const EXPECTED: Record<string, string> = {
  hive: 'npc_lian', corp: 'npc_lian', nomad: 'npc_mara', pleasure: 'npc_monroe',
  oldport: 'npc_lubo', sakura: 'npc_chihaya', under: 'npc_eliza_varga',
}

describe('0cw 正式包：出身線的 door 開頭帶找你的人（start.npc）', () => {
  it('七條 org_* 的 start 是 door，npc 照使用者指定', () => {
    for (const [origin, npc] of Object.entries(EXPECTED)) {
      const q = FORMAL.content.quest!.find((x) => x.id === `org_${origin}`)
      expect(q, origin).toBeDefined()
      expect(q!.start.kind, origin).toBe('door')
      expect(q!.start.npc, origin).toBe(npc)
      // 找你的人是正式包裡的 NPC
      expect(FORMAL.content.npc!.some((n) => n.id === npc), npc).toBe(true)
    }
  })
})
