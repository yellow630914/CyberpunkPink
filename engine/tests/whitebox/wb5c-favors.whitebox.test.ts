// 白箱第 5c 批（W5c-18～W5c-20）：features/favors 沒走到的分支（兩種變更的格式與描述、favor_spend 的退路、has_favor 的描述、讀存檔的容錯、被討的錯誤路徑、規則表）。
// 不變式：見 dev/work/whitebox-5c.md「新不變式（4185～4232）」。範圍：dev/work/whitebox-plan.md 第 5 批「其餘」；起點 dev/reports/whitebox/coverage-0.md。
// 規格：FIXER 第 8 節（人情）；EVENTS 2.4 節的 owed、owed_to_pc；TRADE 4.4 節（人情作價）；dev/work/M2-favors.md。內容一律是測試自帶的假資料。

import { describe, expect, it } from 'vitest'
import type { ContentPack, ReportDraft } from '../../src'
import { ActionBlocked, ChangeError, effectCtx } from '../../src'
import { call, favorPrice, favorRules, favorsFeature, favorsOf, spend, spendBlock } from '../../src/features/favors'
import { favorCount, favorRuleProblems } from '../../src/features/favors/model'
import { makeGame } from '../../src/testkit'

const PACK: ContentPack = {
  id: 'favors_wb5c',
  content: { faction: [{ id: 'hizakura', name: '緋櫻重工', short: '緋櫻', class: 'corp' }], npc: [{ id: 'npc_a', name: '阿甲' }] },
} as never
type G = ReturnType<typeof makeGame>['game']
const game = (o: { pc?: false } = {}): G => makeGame({ features: [favorsFeature], content: [PACK], ...(o.pc === false ? { pc: false as const } : {}) }).game
const draft = (changes: ReportDraft['changes']): ReportDraft => ({ kind: 'event', action: 'test.give', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const problems = (g: G, change: Record<string, unknown>): string[] => {
  try {
    g.k.changes.applyAll(structuredClone(g.state), [change as never])
    return []
  } catch (e) {
    expect(e).toBeInstanceOf(ChangeError)
    return (e as ChangeError).problems
  }
}
const add = (g: G, dir: string, who: string, size: string) => g.commit(draft([{ op: 'favor.add', dir, who, size } as never]))

describe('W5c-18 人情兩種變更的格式與描述（FIXER 第 8 節；dev/work/M2-favors.md）', () => {
  it('favor.add：沒有主角、dir、who（空的、登場角色代號沒換掉）、size、note（空的或超過 80 字）、at 的形狀各一條', () => {
    expect(problems(game({ pc: false }), { op: 'favor.add', dir: 'owed_to_pc', who: 'npc_a', size: 'small' }).join()).toContain('還沒有主角，人情沒有地方記')
    const g = game()
    const p = problems(g, { op: 'favor.add', dir: 'sideways', who: '', size: 'huge', note: '', at: { day: 1 } }).join('\n')
    expect(p).toContain('dir 只能是 owed_to_pc、owed_by_pc')
    expect(p).toContain('who 要是人或勢力的 id')
    expect(p).toContain('size 只能是 small、mid、big')
    expect(p).toContain('note 要是一句話（80 字以內）')
    expect(p).toContain('at 要是 { day, hour, minute }')
    expect(problems(g, { op: 'favor.add', dir: 'owed_to_pc', who: '$a', size: 'small' }).join()).toContain('登場角色的代號 $a 還沒有換成真的人')
    expect(problems(g, { op: 'favor.add', dir: 'owed_to_pc', who: 'npc_a', size: 'small', note: '字'.repeat(81) }).join()).toContain('80 字以內')
  })

  it('favor.add 寫了 at 與 note 照記；描述照方向寫、名字依序用角色、變更帶的 name，都沒有寫白話、不露代號', () => {
    const g = game()
    g.commit(draft([{ op: 'favor.add', dir: 'owed_by_pc', who: 'npc_a', size: 'mid', note: '幫過忙', at: { day: 1, hour: 2, minute: 3 } } as never]))
    expect(favorsOf(g.state).owed_by_pc[0]).toMatchObject({ who: 'npc_a', size: 'mid', note: '幫過忙', at: { day: 1, hour: 2, minute: 3 } })
    expect(g.k.changes.describe(g.state, [{ op: 'favor.add', dir: 'owed_to_pc', who: 'x', name: '某人', size: 'big' } as never])).toEqual(['人情：記下某人欠你一個大人情'])
    expect(g.k.changes.describe(g.state, [{ op: 'favor.add', dir: 'owed_by_pc', who: 'x', size: 'small' } as never])).toEqual(['人情：記下你欠某個幫過你的人一個小人情'])
  })

  it('favor.spend：dir 寫錯、沒指定哪一筆又沒寫大小、指定的 id 沒有、這個大小（加對象）沒有；描述兩個方向，查不到那一筆不描述', () => {
    const g = game()
    expect(problems(g, { op: 'favor.spend', dir: 'x', size: 'small' }).join()).toContain('dir 只能是')
    expect(problems(g, { op: 'favor.spend' }).join()).toContain('要指定哪一筆（id），或這個大小（size）加上對象')
    expect(problems(g, { op: 'favor.spend', id: 'fv_9' }).join()).toContain('沒有 fv_9 這一筆人情')
    expect(problems(g, { op: 'favor.spend', size: 'big', who: 'npc_a' }).join()).toContain('沒有這個大小、這個對象的人情可以用掉')
    expect(problems(g, { op: 'favor.spend', size: 'big' }).join()).toContain('沒有這個大小的人情可以用掉')
    add(g, 'owed_to_pc', 'npc_a', 'small')
    add(g, 'owed_by_pc', 'npc_a', 'mid')
    expect(g.k.changes.describe(g.state, [{ op: 'favor.spend', who: 'npc_a', size: 'small' } as never])).toEqual(['人情：用掉阿甲欠你的一個小人情'])
    // 沒寫對象：說明是用掉之後才問的，帳上看不出是哪一筆，不指名（fix-long T10）
    expect(g.k.changes.describe(g.state, [{ op: 'favor.spend', size: 'small' } as never])).toEqual(['人情：用掉別人欠你的一個小人情'])
    expect(g.k.changes.describe(g.state, [{ op: 'favor.spend', dir: 'owed_by_pc', who: 'npc_a', size: 'mid' } as never])).toEqual(['人情：還清你欠阿甲的一個中人情'])
    expect(g.k.changes.describe(g.state, [{ op: 'favor.spend', id: 'fv_99' } as never])).toEqual([])
  })
})

describe('W5c-19 favor_spend、has_favor 與讀存檔（EVENTS 2.4；dev/adr/0015 E2）', () => {
  it('favor_spend 的格式；手上沒有那一筆時整筆拿掉、不讓結算失敗；兩個方向的描述', () => {
    const g = game()
    const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
    expect(g.k.effects.validate([{ kind: 'favor_spend', dir: 'x', size: 'huge', who: 3 }] as never, ctx).join('\n')).toMatch(/dir 只能是[\s\S]*size 只能是[\s\S]*who 要是人或勢力的 id/)
    const none = g.k.effects.resolve([{ kind: 'favor_spend', size: 'small' }] as never, ctx)
    expect(none.errors).toEqual([])
    expect(none.changes).toEqual([])
    add(g, 'owed_to_pc', 'npc_a', 'small')
    add(g, 'owed_by_pc', 'hizakura', 'big')
    const r1 = g.k.effects.resolve([{ kind: 'favor_spend', size: 'small', who: 'npc_a' }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r1.lines).toEqual(['人情：用掉別人欠你的一個小人情'])
    const r2 = g.k.effects.resolve([{ kind: 'favor_spend', dir: 'owed_by_pc', size: 'big' }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r2.lines).toEqual(['人情：還清你欠別人的一個大人情'])
    expect(r2.changes).toHaveLength(1)
  })

  it('has_favor：格式三條；沒有主角不成立；說明句兩個方向、有沒有寫大小', () => {
    const g = game()
    expect(g.k.conditions.validate({ kind: 'has_favor', dir: 'x', who: 3, size: 'huge' } as never, 'when').join('\n')).toMatch(/dir 只能是[\s\S]*who 要是[\s\S]*size 只能是/)
    const ctx = { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules }
    expect(g.k.conditions.explain({ kind: 'has_favor', dir: 'owed_to_pc', size: 'big' } as never, ctx)).toBe('要有人欠你一個大人情')
    expect(g.k.conditions.explain({ kind: 'has_favor', dir: 'owed_by_pc' } as never, ctx)).toBe('要欠別人一個人情')
    const noPc = game({ pc: false })
    expect(noPc.k.conditions.test({ kind: 'has_favor', dir: 'owed_to_pc' } as never, { state: noPc.state, stats: noPc.k.stats, timeRules: noPc.k.timeRules })).toBe(false)
    expect(favorCount(noPc.state, 'small')).toBe(0)
  })

  it('favorsOf：不是物件、清單不是陣列、壞的一筆、seq 負數都當沒有', () => {
    expect(favorsOf({ ext: { favors: 'x' } } as never)).toEqual({ owed_to_pc: [], owed_by_pc: [], seq: 0 })
    const r = favorsOf({ ext: { favors: { owed_to_pc: [{ id: 'fv_1', who: 'a', size: 'small', at: {} }, { id: 'fv_2', who: 'a', size: 'huge', at: {} }, 'x'], owed_by_pc: 'x', seq: -1 } } } as never)
    expect(r.owed_to_pc.map((f) => f.id)).toEqual(['fv_1'])
    expect(r.owed_by_pc).toEqual([])
    expect(r.seq).toBe(0)
  })
})

describe('W5c-20 用掉與被討的錯誤路徑、規則表（FIXER 第 8 節；TRADE 4.4）', () => {
  it('用掉：沒有主角、指定的 id 沒有、沒說大小；對象欠的大小頂不了時寫他欠的是哪幾種', () => {
    expect(spendBlock(game({ pc: false }).k, game({ pc: false }).state, { size: 'small' })).toBe('還沒有主角。')
    const g = game()
    expect(spendBlock(g.k, g.state, { id: 'fv_1' })).toBe('沒有這一筆人情（可能已經用掉了）。')
    expect(spendBlock(g.k, g.state, {})).toBe('要說用在多大的事上（小、中、大）。')
    add(g, 'owed_to_pc', 'hizakura', 'small')
    expect(spendBlock(g.k, g.state, { who: 'hizakura', size: 'big' })).toBe('緋櫻欠你的人情是小的，頂不了一個大人情。')
    expect(spendBlock(g.k, g.state, { who: 'npc_a', size: 'small' })).toBe('阿甲沒有欠你人情。')
    const r = spend(g.k, g.state, { id: 'fv_1' })
    expect(r.outcome.summary).toBe('你用掉了緋櫻欠你的一個小人情。')
  })

  it('被討：沒有主角、沒有這一筆、回答不是 do 或 refuse 丟錯；沒有人定義 rep 時拒絕只留著那一筆', () => {
    const noPc = game({ pc: false })
    expect(() => call(noPc.k, noPc.state, 'fv_1', 'do')).toThrow(ActionBlocked)
    const g = game()
    expect(() => call(g.k, g.state, 'fv_1', 'do')).toThrow('你沒有欠這一筆人情（可能已經還掉了）。')
    add(g, 'owed_by_pc', 'npc_a', 'mid')
    expect(() => call(g.k, g.state, 'fv_1', 'maybe' as never)).toThrow(/只能是 do 或 refuse/)
    const r = call(g.k, g.state, 'fv_1', 'refuse')
    expect(r.changes).toEqual([])
    expect(r.outcome.summary).toBe('你回絕了阿甲。這一筆人情還欠著。')
  })

  it('規則表的格式；作價大的是 null', () => {
    expect(favorRuleProblems({ price: 3 })).toEqual(['price 要是 { small, mid }（大的不作價）'])
    expect(favorRuleProblems({ price: { big: 1, small: -1 }, refuse_rep: 1 })).toEqual([
      'price.big：人情只有小與中作價，大的不作價', 'price.small 要是 0 以上的整數', 'refuse_rep 要是 0 或負的整數（拒絕被討的信譽變化）',
    ])
    const g = game()
    expect(favorPrice(g.k, 'big')).toBeNull()
    expect(favorRules(g.k).refuse_rep).toBe(-3)
  })
})
