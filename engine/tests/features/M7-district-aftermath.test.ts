// 驗收測試：dev/work/M7-district-aftermath.md（cpp-feature）。委託的餘波加區域狀態（DOWNTIME 6.1 節「委託的餘波」；COMMISSIONS 第 8 節）。
// 規格：commission_rule 多一欄 aftermath；委託做完（settleDone）時，對上的條目各加一筆區域狀態（效果 district_state，內建，source commission）。不變式 1517；dev/adr/0025。
// 內容用測試自帶的最小假資料（一種 gang_war、一種 t_net；weight 不寫＝不會被每週隨機抽到）。
// 做完搬到 engine/tests/features/M7-district-aftermath.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Effect } from '../../src'
import { districtStates, effectCtx } from '../../src'
import { DEFAULT_COMMISSION_RULES, aftermathEffects, commissionRules, ruleProblems } from '../../src/features/commission'
import type { RouteEntry } from '../../src/features/commission'
import { arrive } from '../../src/features/world'
import { makeWorldGame } from '../../src/testkit'

type Rec = Record<string, unknown>
const STATES = (rule?: Rec): ContentPack => ({
  id: 'ds_after',
  content: {
    district_state: [
      { id: 'gang_war', name: '火拼', text: '兩個勢力在街上開打。', days: [2, 5] },
      { id: 't_net', name: '斷網', text: '網路時好時壞。', days: [1, 2] },
    ] as never,
    ...(rule ? { commission_rule: [{ id: 'default', ...rule }] as never } : {}),
  } as unknown as ContentPack['content'], // 型別：條件展開在 exactOptionalPropertyTypes 下推成 undefined，轉型（判準不變）
})
const mk = (rule?: Rec) => {
  const { game } = makeWorldGame({ content: [STATES(rule)] })
  game.commit(arrive(game.k, game.state, 'tw_market', 'E1'))
  return game
}
const route = (...faces: Array<'meat' | 'net' | 'opinion'>): RouteEntry[] => faces.map((face, stage) => ({ stage, face, branch: 'b', kind: 'assault' as never }))

describe('M7-district-aftermath：委託的餘波（1517）', () => {
  it('預設一條：有階段走了現實、目標是街頭勢力 → 火拼（gang_war）', () => {
    expect(DEFAULT_COMMISSION_RULES.aftermath).toEqual([{ state: 'gang_war', faces: ['meat'], target_class: ['street'] }])
  })

  it('aftermathEffects：對上的條目各一筆效果 district_state（區是委託的區、source commission；沒寫 days 不帶）', () => {
    const g = mk()
    expect(aftermathEffects(g.k, g.state, { district: 'tw_hive', route: route('net', 'meat'), target_faction: 'f_gang' })).toEqual([
      { kind: 'district_state', state: 'gang_war', district: 'tw_hive', source: 'commission' },
    ])
  })

  it('對不上：沒有階段走現實、目標是企業、沒有目標勢力 → 空的', () => {
    const g = mk()
    expect(aftermathEffects(g.k, g.state, { district: 'tw_hive', route: route('net', 'opinion'), target_faction: 'f_gang' })).toEqual([])
    expect(aftermathEffects(g.k, g.state, { district: 'tw_hive', route: route('meat'), target_faction: 'f_corp' })).toEqual([])
    expect(aftermathEffects(g.k, g.state, { district: 'tw_hive', route: route('meat') })).toEqual([])
  })

  it('條目寫的狀態查不到（資料沒有那一種）：略過', () => {
    const { game: g } = makeWorldGame()
    expect(aftermathEffects(g.k, g.state, { district: 'tw_hive', route: route('meat'), target_faction: 'f_gang' })).toEqual([])
  })

  it('規則表可以蓋掉：faces、target_class 沒寫是不限；days 照寫的帶', () => {
    const g = mk({ aftermath: [{ state: 't_net', faces: ['net'], days: 2 }] })
    expect(commissionRules(g.k).aftermath).toEqual([{ state: 't_net', faces: ['net'], days: 2 }])
    expect(aftermathEffects(g.k, g.state, { district: 'tw_rust', route: route('net'), target_faction: 'f_corp' })).toEqual([
      { kind: 'district_state', state: 't_net', district: 'tw_rust', source: 'commission', days: 2 },
    ])
  })

  it('格式：aftermath 每一條 state 要是 id、faces 只能寫 meat／net／opinion、target_class 只能寫 corp／street／public、days 是 1～60 的整數', () => {
    expect(ruleProblems({ id: 'default', aftermath: [{ state: 'gang_war' }] })).toEqual([])
    expect(ruleProblems({ id: 'default', aftermath: [{ faces: ['meat'] }] }).join('')).toContain('aftermath')
    expect(ruleProblems({ id: 'default', aftermath: [{ state: 'x', faces: ['air'] }] }).join('')).toContain('aftermath')
    expect(ruleProblems({ id: 'default', aftermath: [{ state: 'x', target_class: ['alien'] }] }).join('')).toContain('aftermath')
    expect(ruleProblems({ id: 'default', aftermath: [{ state: 'x', days: 0 }] }).join('')).toContain('aftermath')
  })

  it('效果用內建的來源解得開，變成 district.add（區是委託的區，不是主角所在的區）', () => {
    const g = mk()
    const fx = aftermathEffects(g.k, g.state, { district: 'tw_rust', route: route('meat'), target_faction: 'f_gang' }) as Effect[]
    const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
    expect(g.k.effects.validate(fx, ctx)).toEqual([])
    const res = g.k.effects.resolve(fx, ctx)
    g.k.changes.applyAll(g.state, res.changes)
    expect(districtStates(g.k, g.state, 'tw_rust').map((s) => [s.id, s.source])).toEqual([['gang_war', 'commission']])
  })
})
