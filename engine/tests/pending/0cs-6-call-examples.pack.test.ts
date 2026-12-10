// 驗收測試（目前會失敗）：0cs-6 整張的驗收，讀正式包（engine/packs/base/pack.json；重建前用環境變數 CPP_0CS_PACK 指到暫存包）。
// 工單：dev/work/0cs-6-call-examples.md「整張的驗收」1～3。
// 不變式（待編號）：正式包的稱呼範例都是 1～CALL_MAX 字、id 是 call_ 開頭；玩家寫的稱呼只看字數，原樣存、原樣交給 AI（最高準則）。
// 第 3 項現在就會過（只用已有的稱呼功能）：它是最高準則的回歸，6A～6C 不可以讓它變紅。
// 6A～6C 做完、正式包重建之後搬到 engine/tests/features/0cs-6-call-examples.pack.test.ts（輔助搬到 tests/helpers/0cs-pack.ts）。

import { describe, expect, it } from 'vitest'
import type { Game } from '../../src'
import { CALL_MAX, callExamples, callNamesDraft, callNamesOf } from '../../src/features/npcs'
import { personFor } from '../../src/shell/ai/people'
import { applyEffects, listOf, packGame } from './fixtures/0cs-pack'

const NPC = 'npc_lian' // 蜂巢中庭的阿蓮（中間人 fx_alian 本人）
const relationsRow = (g: Game, id: string): string => g.k.prompts.data.get('relations')!.rows(g.state, { task: 'relate', target: 'relate', who: [id], adult: false, scan: '' } as never)[0] ?? ''

describe('0cs-6 整張：正式包', () => {
  it('1. 正式包有 24 筆 call_example；兩邊（them＋both、me＋both）各 ≥ 10；每筆 1～CALL_MAX 字、id 是 call_ 開頭', () => {
    const list = listOf('call_example')
    expect(list).toHaveLength(24)
    expect(list.filter((e) => e.side === 'them' || e.side === 'both').length).toBeGreaterThanOrEqual(10)
    expect(list.filter((e) => e.side === 'me' || e.side === 'both').length).toBeGreaterThanOrEqual(10)
    for (const e of list) {
      expect(e.id).toMatch(/^call_/)
      expect(String(e.text).length).toBeGreaterThanOrEqual(1)
      expect(String(e.text).length).toBeLessThanOrEqual(CALL_MAX)
    }
  })

  it('2. 開新遊戲、認識一位 NPC：callExamples 兩邊都列得出來；存其中一個，callNamesOf、personFor、relations 那一行都是它', () => {
    const g = packGame(1)
    applyEffects(g, [{ kind: 'meet', npc: NPC } as never])
    const them = callExamples(g.k, g.state, 'them')
    const me = callExamples(g.k, g.state, 'me')
    expect(them.length).toBeGreaterThan(0)
    expect(me.length).toBeGreaterThan(0)
    g.commit(callNamesDraft(g.k, g.state, NPC, { call_them: them[0]!.text, call_me: me[0]!.text }))
    expect(callNamesOf(g.state, NPC)).toEqual({ call_them: them[0]!.text, call_me: me[0]!.text })
    expect(personFor(g.state, NPC)).toMatchObject({ call_them: them[0]!.text, call_me: me[0]!.text })
    expect(relationsRow(g, NPC)).toContain(`你叫他「${them[0]!.text}」`)
    expect(relationsRow(g, NPC)).toContain(`他叫你「${me[0]!.text}」`)
  })

  it('3. 玩家自己寫、不在範例裡的稱呼：原樣存、原樣用', () => {
    const g = packGame(1)
    applyEffects(g, [{ kind: 'meet', npc: NPC } as never])
    const mine = '＜阿蓮大人＞♡'
    expect(listOf('call_example').map((e) => e.text)).not.toContain(mine)
    g.commit(callNamesDraft(g.k, g.state, NPC, { call_them: mine }))
    expect(callNamesOf(g.state, NPC).call_them).toBe(mine)
    expect(personFor(g.state, NPC).call_them).toBe(mine)
    expect(relationsRow(g, NPC)).toContain(`你叫他「${mine}」`)
  })
})
