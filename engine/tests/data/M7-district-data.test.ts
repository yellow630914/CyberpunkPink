// 驗收測試：dev/work/M7-district-data.md（cpp-data）。區域狀態的資料：DOWNTIME 6.2 節的 15 種（斷貨、清倉分兩筆，共 16 筆）與規則表 district_state_rule。
// 格式的真相是核心的 districtStateProblems（engine/src/core/rules/district.ts）與欄位表（engine/data/schemas/district_state.json）；不變式 1502；dev/adr/0025。
// 資料到齊之前這個檔照預期失敗；做完搬到 engine/tests/data/M7-district-data.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import type { DistrictStateDef } from '../../src'
import { DEFAULT_DISTRICT_STATE_RULE, Game, districtStateProblems, districtStateRule } from '../../src'
import { allFeatures } from '../../src/features'
import { CORE_PACK, RULES_PACK, SOURCES_M7_DISTRICT } from '../../data'
import { makeWorldGame } from '../../src/testkit'

type Rec = Record<string, unknown>
const game = () => new Game({ features: allFeatures(), content: [CORE_PACK] })
const states = (): DistrictStateDef[] => (CORE_PACK.content.district_state ?? []) as unknown as DistrictStateDef[]
const byId = (id: string): DistrictStateDef => {
  const s = states().find((x) => x.id === id)
  if (!s) throw new Error(`CORE_PACK 沒有 district_state/${id}`)
  return s
}

/** 工單的表：id → 名字、天數、出現在哪幾區（undefined 是「任何」）、每週隨機的權重。 */
const TABLE: Array<[string, string, [number, number], string[] | undefined, number]> = [
  ['blockade', '封鎖', [1, 3], undefined, 1],
  ['checkpoint', '臨檢', [2, 4], ['hive', 'sakuramachi', 'kabuki42'], 2],
  ['martial_law', '戒嚴', [3, 7], ['crown'], 1],
  ['gang_war', '火拼', [2, 5], ['oldport', 'hive', 'sakuramachi', 'rustbelt'], 2],
  ['protest', '抗議', [1, 3], ['sakuramachi', 'kabuki42'], 1],
  ['blackout', '斷電', [1, 2], ['hive', 'oldport'], 1],
  ['flood', '淹水', [3, 7], ['under'], 1],
  ['sandstorm', '沙暴', [2, 5], ['rustbelt'], 1],
  ['festival', '祭典', [1, 3], ['sakuramachi', 'kabuki42', 'hive'], 1],
  ['shipment', '貨到港', [2, 4], ['oldport'], 1],
  ['shortage', '斷貨', [3, 6], undefined, 1],
  ['clearance', '清倉', [2, 4], undefined, 1],
  ['worm_tide', '蠕蟲潮', [3, 6], ['kabuki42', 'oldport', 'under'], 1],
  ['throttle', '降流', [2, 4], undefined, 1],
  ['sink_sweep', '鎮溺隊清查', [2, 4], undefined, 1],
  ['raid', '掃蕩', [1, 2], ['oldport'], 1],
]
const EIGHT = ['hive', 'kabuki42', 'sakuramachi', 'crown', 'oldport', 'glass_shore', 'rustbelt', 'under']

describe('M7-district-data：區域狀態的資料（1502）', () => {
  it('CORE_PACK 有 16 筆，id、名字、天數、出現的區、權重照工單的表；都在規則包（RULES_PACK）', () => {
    expect(states().map((s) => s.id).sort()).toEqual(TABLE.map((r) => r[0]).sort())
    for (const [id, name, days, districts, weight] of TABLE) {
      const s = byId(id)
      expect(s.name, id).toBe(name)
      expect(s.days, id).toEqual(days)
      expect(s.districts, id).toEqual(districts)
      expect(s.weight ?? 0, id).toBe(weight)
      expect(Array.from(s.text).length, id).toBeLessThanOrEqual(80)
      expect(s.text.endsWith('。'), `${id} 的 text 要是一句完整的話`).toBe(true)
    }
    expect(RULES_PACK.content.district_state?.length).toBe(16)
  })

  it('每一筆過核心的格式檢查；districts 只寫八區；整包載入沒有錯、引用都找得到', () => {
    for (const s of states()) {
      expect(districtStateProblems(s as unknown as Rec), s.id).toEqual([])
      for (const d of s.districts ?? []) expect(EIGHT, `${s.id} 的 districts`).toContain(d)
    }
    expect(() => game()).not.toThrow()
    expect(game().k.content.checkRefs()).toEqual([])
  })

  it('規則表 district_state_rule/default：counts [2, 5, 3]、ai_max_hours 72（等於核心的預設）', () => {
    const rows = (CORE_PACK.content.district_state_rule ?? []) as unknown as Rec[]
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ id: 'default', counts: [2, 5, 3], ai_max_hours: 72 })
    expect(districtStateRule(game().k.content)).toEqual(DEFAULT_DISTRICT_STATE_RULE)
  })

  it('數字照 DOWNTIME 6.2 節（工單的表）：封鎖、臨檢、戒嚴、火拼、抗議、斷電', () => {
    expect(byId('blockade').bridges).toEqual({ close: 1, dc: 16, fee: [50, 200] })
    expect(byId('checkpoint')).toMatchObject({ scan: 1, hostility_mult: 1.5 })
    expect(byId('martial_law')).toMatchObject({ ai: false, scan: 2, bridges: { close: 'all', dc: 20, fee: null }, goods: [{ mult: 1.5, legal: ['banned'], types: ['black_market'] }] })
    expect(byId('gang_war')).toMatchObject({
      events: [{ mult: 2, scopes: ['street'], tags: ['combat'] }], trade: { weapon: 1.3, ammo: 1.3, medicine: 1.3 }, shops: [{ close: 0.2 }], work_mult: 0.8,
    })
    expect(byId('protest')).toMatchObject({ checks: [{ amount: 2, skills: ['stealth'] }], no_drive: true, shops: [{ close: 1, faction: '$faction' }], live_audience: 1.3 })
    expect(byId('blackout')).toMatchObject({ power_out: true, trade: { electronics: 1.2 }, events: [{ mult: 1.5, when: 'night' }] })
  })

  it('數字照 DOWNTIME 6.2 節（工單的表）：淹水、沙暴、祭典、貨到港、斷貨、清倉、蠕蟲潮、降流、清查、掃蕩', () => {
    expect(byId('flood')).toMatchObject({ tags: ['flood'] })
    expect(byId('sandstorm')).toMatchObject({ travel_mult: 2, no_drive: true, trade: { fuel: 1.3 } })
    expect(byId('festival')).toMatchObject({ trade: { food: 1.2, luxury: 1.2, apparel: 1.2 }, fame_mult: 1.5, events: [{ mult: 2, tags: ['pickpocket'] }], work_mult: 1.2 })
    expect(byId('shipment').goods).toEqual([{ mult: 0.75, legal: ['banned'], types: ['black_market'] }, { mult: 0.8, tags: ['cyberware'], used: true }])
    expect(byId('shortage')).toMatchObject({ exclusive: 'trade_pick', trade: { $category: 1.5 } })
    expect(byId('clearance')).toMatchObject({ exclusive: 'trade_pick', trade: { $category: 0.7 } })
    expect(byId('worm_tide')).toMatchObject({ malware_mult: 2, clean_fee: 1.5 })
    expect(byId('throttle')).toMatchObject({ reach_mult: 0.7, live_audience: 0.7 })
    expect(byId('sink_sweep')).toMatchObject({ sink_check: 60 })
    expect(byId('raid')).toMatchObject({ shops: [{ close: 1, types: ['black_market'] }], scan: 1 })
  })

  it('斷貨與清倉的 category 是交易規則的十三個貿易類別（照 trade_rule 的順序，name 是中文名）；trade 的鍵都是貿易類別或 $category', () => {
    const g = game()
    const cats = (g.k.content.get('trade_rule', 'default') as unknown as { categories: Record<string, string> }).categories
    const want = Object.entries(cats).map(([id, name]) => ({ id, name }))
    expect(byId('shortage').vars?.category).toEqual(want)
    expect(byId('clearance').vars?.category).toEqual(want)
    for (const s of states()) for (const key of Object.keys(s.trade ?? {})) expect(key === '$category' || key in cats, `${s.id} 的 trade.${key}`).toBe(true)
  })

  it('抗議的 faction 是資料裡全部的企業勢力（class corp，照 id 排；不寫 name，畫面用短名）', () => {
    const corps = ((CORE_PACK.content.faction ?? []) as unknown as Array<{ id: string; class?: string }>).filter((f) => f.class === 'corp').map((f) => f.id).sort()
    expect(corps.length).toBeGreaterThan(0)
    expect(byId('protest').vars?.faction).toEqual(corps.map((id) => ({ id })))
  })

  it('每一筆都有出處（SOURCES_M7_DISTRICT 的鍵：district_state/<id> 與 district_state_rule）', () => {
    for (const s of states()) expect(SOURCES_M7_DISTRICT[`district_state/${s.id}`], s.id).toBeTruthy()
    expect(SOURCES_M7_DISTRICT.district_state_rule).toBeTruthy()
  })

  it('測試世界載入資料的區域狀態（districtStates: true）照常開局；假世界的區（tw_hive、tw_rust）不在 districts 裡，只抽得到沒寫 districts 的那幾種', () => {
    const { game: g } = makeWorldGame({ districtStates: true })
    expect(g.k.content.list('district_state')).toHaveLength(16)
  })
})
