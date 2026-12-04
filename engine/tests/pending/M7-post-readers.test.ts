// 驗收測試：dev/work/M7-post-readers.md（cpp-feature）。讀閒話的兩個地方：事件效果 rumor 沒寫字時挑一則閒話當那一行的字；和 NPC 聊天可能聽到一則。
// 規格：dev/adr/0026 第八節；NPC_SYSTEM 6.1 節；EVENTS 2.4 節；不變式 1556、1557。
// 用假世界（makeCityGame：主角在蜂巢 tw_hive 的塔下 tw_tower；街坊小周 npc_tw_friend 在這裡）。閒話用核心的效果 buzz（內建）放。
// 做完搬到 engine/tests/features/M7-post-readers.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Effect, ReportDraft } from '../../src'
import { buzzList, effectCtx, hash32 } from '../../src'
import { RUMOR_HEARD } from '../../src/features/director'
import { DEFAULT_INTERACT_RULES, interactRuleProblems, interactRules, npcOf, tableEffects } from '../../src/features/npcs'
import { makeCityGame } from '../../src/testkit'

type G = ReturnType<typeof makeCityGame>['game']
type Rec = Record<string, any>

const resolve = (g: G, effects: Effect[], source: 'builtin' | 'ai' = 'builtin') => g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source }))
function apply(g: G, effects: Effect[], source: 'builtin' | 'ai' = 'builtin') {
  const r = resolve(g, effects, source)
  expect(r.errors).toEqual([])
  g.commit({ kind: 'system', action: 'test.effect', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '效果。' } } as ReportDraft)
  return r
}
const buzz = (g: G, text: string, extra: Rec = {}) => apply(g, [{ kind: 'buzz', text, npc: 'npc_tw_friend', ...extra }])
const heard = (g: G) => g.state.counters[RUMOR_HEARD] ?? 0
const pickOf = (g: G, n: number, district = 'tw_hive') => {
  const c = buzzList(g.state, { district })
  return c[(hash32(g.state.rng.seed, 'rumor', n) >>> 0) % c.length]!.text
}

// ===================================================================================================================
describe('事件效果 rumor 讀閒話（1556）', () => {
  it('沒寫 text：從傳到主角所在那一區的閒話裡挑一則（hash32(種子, rumor, 計數器的值) 對候選數取餘）；效果與那一行都帶那句字；計數器照加', () => {
    const { game: g } = makeCityGame()
    buzz(g, '甲。')
    buzz(g, '乙。', { heat: 2 })
    buzz(g, '別區的。', { district: 'tw_rust' })
    expect(buzzList(g.state, { district: 'tw_hive' }).map((b) => b.text)).toEqual(['乙。', '甲。'])
    const n = heard(g)
    const want = pickOf(g, n)
    const r = apply(g, [{ kind: 'rumor' }])
    expect(r.effects).toEqual([{ kind: 'rumor', text: want }])
    expect(r.lines).toEqual([`聽到一則傳聞：${want}`])
    expect(heard(g)).toBe(n + 1)
  })

  it('同一批兩筆：第二筆看第一筆加過的計數器；寫了 district 挑那一區的；AI 寫的一樣挑', () => {
    const { game: g } = makeCityGame()
    buzz(g, '甲。')
    buzz(g, '乙。')
    buzz(g, '丙。', { heat: 3 })
    buzz(g, '別區的。', { district: 'tw_rust' })
    const n = heard(g)
    const [w1, w2] = [pickOf(g, n), pickOf(g, n + 1)]
    expect(apply(g, [{ kind: 'rumor' }, { kind: 'rumor' }]).effects.map((e) => e.text)).toEqual([w1, w2])
    // 鏽帶：別區的（熱度 1，只在那一區）加上全城的丙
    const m = heard(g)
    expect(apply(g, [{ kind: 'rumor', district: 'tw_rust' }]).effects[0]!.text).toBe(pickOf(g, m, 'tw_rust'))
    expect(buzzList(g.state, { district: 'tw_rust' }).map((b) => b.text).sort()).toEqual(['丙。', '別區的。'].sort())
    const k = heard(g)
    expect(apply(g, [{ kind: 'rumor' }], 'ai').effects[0]!.text).toBe(pickOf(g, k))
  })

  it('寫了 text 照舊；沒有閒話時照舊是「聽到一則傳聞。」；內容篩選關掉的標籤不挑', () => {
    const { game: g } = makeCityGame()
    expect(apply(g, [{ kind: 'rumor' }]).lines).toEqual(['聽到一則傳聞。'])
    buzz(g, '關掉的。', { tags: ['tg_off'] })
    g.state.rules = { ...g.state.rules, contentOff: ['tg_off'] } as never
    const r = apply(g, [{ kind: 'rumor' }])
    expect(r.effects).toEqual([{ kind: 'rumor' }])
    expect(r.lines).toEqual(['聽到一則傳聞。'])
    buzz(g, '有的。')
    expect(apply(g, [{ kind: 'rumor', text: '自己寫的。' }]).lines).toEqual(['聽到一則傳聞：自己寫的。'])
    expect(apply(g, [{ kind: 'rumor' }]).lines).toEqual(['聽到一則傳聞：有的。'])
  })
})

// ===================================================================================================================
describe('和 NPC 聊天聽到一則傳聞（1557）', () => {
  const withPct = (pct: number): ContentPack => ({ id: `rumor_pct_${pct}`, content: { npc_interact_rule: [{ id: 'default', chat: { rumor_pct: pct } }] } })
  const chat = (g: G, degree: 'critical' | 'success' | 'fail' | 'fumble') => {
    const n = npcOf(g.k, g.state, 'npc_tw_friend')!
    return tableEffects(g.k, g.state, 'npc_chat', n, { kind: 'npc_chat', target: n.id } as never, degree)
  }
  const hasRumor = (fx: Effect[]) => fx.some((e) => e.kind === 'rumor')

  it('規則表多一欄 chat.rumor_pct（預設 50，0～100 的整數）', () => {
    expect(DEFAULT_INTERACT_RULES.chat.rumor_pct).toBe(50)
    expect(interactRuleProblems({ id: 'default', chat: { rumor_pct: 101 } })).not.toEqual([])
    expect(interactRuleProblems({ id: 'default', chat: { rumor_pct: 30 } })).toEqual([])
  })

  it('有閒話傳到這一區：大成功一定有（沒有字的 rumor）；成功照 hash32(種子, chat_rumor, 人, 天) 對 100 取餘比 rumor_pct；失敗與大失敗沒有', () => {
    const { game: g } = makeCityGame()
    expect(hasRumor(chat(g, 'critical'))).toBe(false)
    buzz(g, '甲。')
    expect(chat(g, 'critical')).toContainEqual({ kind: 'rumor' })
    const roll = (hash32(g.state.rng.seed, 'chat_rumor', 'npc_tw_friend', g.state.time.day) >>> 0) % 100
    expect(hasRumor(chat(g, 'success'))).toBe(roll < interactRules(g.k).chat.rumor_pct)
    expect(hasRumor(chat(g, 'fail'))).toBe(false)
    expect(hasRumor(chat(g, 'fumble'))).toBe(false)
    // 結果固定：同一天問兩次一樣
    expect(chat(g, 'success')).toEqual(chat(g, 'success'))
  })

  it('rumor_pct 0 時只有大成功有、100 時成功也一定有；親密度那一筆照舊', () => {
    const zero = makeCityGame({ content: [withPct(0)] }).game
    buzz(zero, '甲。')
    expect(hasRumor(chat(zero, 'success'))).toBe(false)
    expect(hasRumor(chat(zero, 'critical'))).toBe(true)
    const all = makeCityGame({ content: [withPct(100)] }).game
    buzz(all, '甲。')
    expect(chat(all, 'success')).toContainEqual({ kind: 'rumor' })
    expect(chat(all, 'success').filter((e) => e.kind !== 'rumor')).toEqual(chat(makeCityGame().game, 'success'))
  })

  it('今天已經聊過、閒話只在別區、rumor 沒有人註冊：都沒有', () => {
    const { game: g } = makeCityGame({ content: [withPct(100)] })
    buzz(g, '別區的。', { district: 'tw_rust' })
    expect(hasRumor(chat(g, 'critical'))).toBe(false)
    buzz(g, '這一區的。')
    expect(hasRumor(chat(g, 'critical'))).toBe(true)
    g.commit({ kind: 'system', action: 'test.give', location: {}, party: [], timeline: [], changes: [{ op: 'npcs.did', npc: 'npc_tw_friend', what: 'chat', day: g.state.time.day } as never], outcome: { result: 'ok', summary: '測試。' } } as ReportDraft)
    expect(hasRumor(chat(g, 'critical'))).toBe(false)
    const none = makeCityGame({ without: ['director'], content: [withPct(100)] }).game
    expect(none.k.effects.has('rumor')).toBe(false)
    buzz(none, '甲。')
    expect(hasRumor(chat(none, 'critical'))).toBe(false)
  })
})
