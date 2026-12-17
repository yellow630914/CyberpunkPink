// 0jv（待修 0jv-1、0jv-3）：不變式 3700：
//   ① 歡場任務點 3c「代班」掛在夢露身上（at npc 夢露），人在半夢店內點「帶我去」會走到夢露旁（她在櫃台排班）。
//   ② 特攻姬勢力的簡稱就是全名「特攻姬」（FACTIONS 名單簡稱欄），引擎描述好感等變更時不再出現「（特攻）」。
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, any>>> }

describe('0jv：代班掛夢露、特攻姬的簡稱', () => {
  it('① 3c 的 at 是夢露', () => {
    const q = FORMAL.content.quest!.find((x) => x.id === 'org_pleasure')!
    const n = q.nodes.find((x: Record<string, any>) => x.id === '3c') as Record<string, any>
    expect(n.at).toEqual({ where: 'npc', npc: 'npc_monroe' })
  })
  it('② tokko 的 short 是「特攻姬」', () => {
    const f = (FORMAL.content.faction as Array<Record<string, any>>).find((x) => x.id === 'tokko')!
    expect(f.short).toBe('特攻姬')
    expect(f.name).toBe('特攻姬')
  })
})
