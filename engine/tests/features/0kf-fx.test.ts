// 工單 0kf：特效檢查（dev/reports/fx/fx-check.md）的引擎這一半。UI 這一半在 ui/tests/fixui/0kf-fx-ui.test.ts。
// 引擎只負責「線索」：感載與傷害分開記、遮蔽／防火牆記哪一格、開播那一擲的大成功、時段直播的打賞、接委託與出發的任務開始。
// 跑法：npx vitest run tests/features/0kf-fx.test.ts
import { describe, expect, it } from 'vitest'
import type { CheckRoll, FxBattleCue, FxCheckCue, FxCue, FxLiveCue, FxTransitionCue, Report, ReportKind, TimelineBeat } from '../../src'
import { fxOf } from '../../src'
import { makeKernel, makeState } from '../../src/testkit'

let n = 0
function rep(o: { kind?: ReportKind; timeline?: TimelineBeat[]; changes?: unknown[]; action?: string } = {}): Report {
  const t = { day: 3, hour: 12, minute: 0 }
  return {
    id: `k${++n}`, kind: o.kind ?? 'action', ...(o.action ? { action: o.action } : {}), time: { start: t, end: t }, location: { district: 'neon', block: 'street', scene: '街上' },
    party: [], timeline: o.timeline ?? [], changes: (o.changes ?? []) as Report['changes'], outcome: { result: 'ok', summary: '' },
  }
}
function beat(tag: string, data?: Record<string, unknown>, degree?: CheckRoll['degree']): TimelineBeat {
  return { layer: 'meat', text: tag, tag, ...(data ? { data } : {}), ...(degree ? { roll: { degree } as CheckRoll } : {}) }
}
const battleOf = (cues: readonly FxCue[]): FxBattleCue[] => cues.filter((c): c is FxBattleCue => c.family === 'battle')

describe('0kf 不變式 3774：感載上升和扣血分開記（卡上不冒負數）', () => {
  it('命中接著一拍感載 +24：傷害不含感載，感載記在 load', () => {
    const r = rep({ kind: 'combat', timeline: [
      beat('hit', { attacker: 'a1', target: 'f1', type: 'neural', amount: 0 }),
      beat('load', { target: 'f1', amount: 24, now: 24, by: 'a1' }),
    ] })
    const [c] = battleOf(fxOf(makeKernel(), makeState(), [r]))
    expect(c).toMatchObject({ result: 'hit', targets: ['f1'], load: 24 })
    expect(c!.amount ?? 0).toBe(0)
  })

  it('同一擊既有傷害又有感載：兩個數字各記各的', () => {
    const r = rep({ kind: 'combat', timeline: [
      beat('hit', { attacker: 'a1', target: 'f1', type: 'pleasure' }),
      beat('damage', { target: 'f1', type: 'pleasure', amount: 5 }),
      beat('load', { target: 'f1', amount: 11 }),
    ] })
    const [c] = battleOf(fxOf(makeKernel(), makeState(), [r]))
    expect(c).toMatchObject({ amount: 5, load: 11 })
  })

  it('沒有感載的一擊沒有 load 欄位；範圍的一擊每個對象各記各的感載，合計在 load', () => {
    const plain = rep({ kind: 'combat', timeline: [beat('hit', { attacker: 'a1', target: 'f1' }), beat('damage', { target: 'f1', amount: 4 })] })
    const [p] = battleOf(fxOf(makeKernel(), makeState(), [plain]))
    expect(p).toMatchObject({ amount: 4 })
    expect('load' in p!).toBe(false)
    const area = rep({ kind: 'combat', timeline: [
      beat('hit', { attacker: 'a1', target: 'f1', type: 'pleasure', area: true }), beat('load', { target: 'f1', amount: 6 }),
      beat('hit', { attacker: 'a1', target: 'f2', type: 'pleasure', area: true }), beat('load', { target: 'f2', amount: 9 }),
    ] })
    const [a] = battleOf(fxOf(makeKernel(), makeState(), [area]))
    expect(a!.hits!.map((h) => [h.unit, h.load])).toEqual([['f1', 6], ['f2', 9]])
    expect(a!.load).toBe(15)
  })
})

describe('0kf 不變式 3775：打到遮蔽／防火牆，線索記被打的那一格', () => {
  it('cover.hit、cover.break、cover.raise 帶 cell（side 與 slot），結果照聲音槽；不再靠出手的單位', () => {
    const r = rep({ kind: 'combat', timeline: [
      beat('cover.hit', { side: 'foe', slot: 2, amount: 7, by: 'a1' }),
      beat('cover.break', { side: 'foe', slot: 2, level: 0, by: 'a1' }),
      beat('cover.raise', { side: 'ally', slot: 3, level: 2 }),
    ] })
    const cues = battleOf(fxOf(makeKernel(), makeState(), [r]))
    expect(cues.map((c) => [c.result, c.cell])).toEqual([
      ['cover_hit', { side: 'foe', slot: 2 }], ['cover_break', { side: 'foe', slot: 2 }], ['cover_raise', { side: 'ally', slot: 3 }],
    ])
    expect(cues[0]).toMatchObject({ amount: 7, actor: 'a1', targets: [] })
  })
  it('格子資料不合格（沒有 side、slot 不是整數）就不帶 cell', () => {
    const r = rep({ kind: 'combat', timeline: [beat('cover.hit', { side: 'mid', slot: 1, amount: 3 }), beat('cover.hit', { side: 'foe', slot: 1.5, amount: 3 })] })
    for (const c of battleOf(fxOf(makeKernel(), makeState(), [r]))) expect(c.cell).toBeUndefined()
  })
})

describe('0kf 不變式 3776：開播那一擲的成功程度照一般的檢定出', () => {
  it('開播那一拍（live.start）帶大成功：轉場之後接一個 check critical；大失敗也出', () => {
    for (const degree of ['critical', 'fumble'] as const) {
      const r = rep({ kind: 'broadcast', timeline: [beat('live.start', { mode: 'slot', kind: 'chat', hours: 2 }, degree)] })
      const cues = fxOf(makeKernel(), makeState(), [r])
      expect(cues.map((c) => [c.family, c.family === 'transition' ? (c as FxTransitionCue).act : (c as FxCheckCue).act])).toEqual([['transition', 'live'], ['check', degree]])
      expect((cues[0] as FxTransitionCue).degree).toBe(degree)
    }
  })
  it('system 的報告（任務開始之類）不另外出檢定', () => {
    const r = rep({ kind: 'system', timeline: [beat('quest.start', { quest: 'q1' }, 'critical')] })
    expect(fxOf(makeKernel(), makeState(), [r]).map((c) => c.family)).toEqual(['transition'])
  })
})

describe('0kf 不變式 3777：時段直播的打賞（收播那一拍）出斗內', () => {
  it('收播那一拍帶 mode slot、tips 與 heat：出一個 tip，金額是 tips，熱度 3 以上算大的', () => {
    const r = rep({ kind: 'broadcast', changes: [{ op: 'live.close' }], timeline: [beat('live.end', { mode: 'slot', tips: 40, heat: 6, goals_done: 0 })] })
    const tips = fxOf(makeKernel(), makeState(), [r]).filter((c): c is FxLiveCue => c.family === 'live')
    expect(tips).toHaveLength(1)
    expect(tips[0]).toMatchObject({ act: 'tip', amount: 40, heat: 6, size: 'big', slot: 'sfx_live_tip_big' })
  })
  it('熱度低是小的；沒有打賞（0）不出；掛在活動上的直播不走這條（照 live.add）', () => {
    const small = rep({ kind: 'broadcast', changes: [{ op: 'live.close' }], timeline: [beat('live.end', { mode: 'slot', tips: 8, heat: 1 })] })
    expect(fxOf(makeKernel(), makeState(), [small]).filter((c): c is FxLiveCue => c.family === 'live')[0]).toMatchObject({ act: 'tip', size: 'small', slot: 'sfx_live_tip' })
    const none = rep({ kind: 'broadcast', changes: [{ op: 'live.close' }], timeline: [beat('live.end', { mode: 'slot', tips: 0, heat: 0 })] })
    expect(fxOf(makeKernel(), makeState(), [none]).filter((c) => c.family === 'live')).toEqual([])
    const act = rep({ kind: 'broadcast', changes: [{ op: 'live.close' }], timeline: [beat('live.end', { mode: 'activity', tips: 99, heat: 9 })] })
    expect(fxOf(makeKernel(), makeState(), [act]).filter((c) => c.family === 'live')).toEqual([])
  })
})

describe('0kf 不變式 3778：接委託與委託出發也有任務開始', () => {
  it('fixer.accept、fixer.go 的報告各出一個 quest 轉場；別的中間人動作（談價、偵察）沒有', () => {
    for (const action of ['fixer.accept', 'fixer.go']) {
      const cues = fxOf(makeKernel(), makeState(), [rep({ kind: 'gig', action })])
      expect(cues.map((c) => [c.family, (c as FxTransitionCue).act]), action).toEqual([['transition', 'quest']])
      expect(cues[0]!.slot).toBe('sfx_quest_start')
    }
    for (const action of ['fixer.haggle', 'fixer.scout', 'fixer.drop']) expect(fxOf(makeKernel(), makeState(), [rep({ kind: 'gig', action })]), action).toEqual([])
  })
})

describe('0kf 不變式 3779：倒下與最後一擊都有提示（介面靠殘影播）', () => {
  it('命中之後倒下：兩個提示，倒下的對象是被打倒的人；最後一個敵人也一樣', () => {
    const r = rep({ kind: 'combat', timeline: [
      beat('hit', { attacker: 'a1', target: 'f1', type: 'physical' }), beat('damage', { target: 'f1', amount: 99, type: 'physical' }), beat('down', { target: 'f1', by: 'a1' }),
    ] })
    const cues = battleOf(fxOf(makeKernel(), makeState(), [r]))
    expect(cues.map((c) => [c.result, c.targets])).toEqual([['hit', ['f1']], ['down', ['f1']]])
  })
})
