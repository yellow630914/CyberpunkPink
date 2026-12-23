// 0lt（r51）：所在地那一行帶街區名與店名（4421）。
import { describe, expect, it } from 'vitest'
import type { ContentPack, GameState } from '../../src'
import { registerBuiltinData } from '../../src/shell/ai/promptData'
import { worldFeature } from '../../src/features/world'
import { makeGame } from '../../src/testkit'

const pack = { id: 'lp', content: {
  special_map: [{ id: 'm', kind: 'street', size: [5, 3], sheets: [{ id: 'street', name: 'A', size: [5, 3], spots: [{ id: '!1', at: [2, 1], cover: 'sparse' }, { id: '!2', at: [3, 1], cover: 'dense' }], layout: ['#####', 'EF12#', '#####'], cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '西口' }, { id: 'F1', at: [1, 1], mark: 'F', name: '店' }] }] }],
  facility_type: [{ id: 'fac_x', name: '店' }], district: [{ id: 'd', name: '蜂巢', grade: 1, blocks: ['b_a', 'b_b'] }],
  block: [{ id: 'b_a', district: 'd', name: '天井市場', kind: 'block', map: 'm', exits: { E1: { to: 'b_b', arrive: 'E1' } }, facilities: { F1: { type: 'fac_x', name: '阿蓮雜貨' } } }, { id: 'b_b', district: 'd', name: '四號塔', kind: 'block', map: 'm', exits: { E1: { to: 'b_a', arrive: 'E1' } }, facilities: { F1: { type: 'fac_x', name: '小店' } } }],
} } as unknown as ContentPack

describe('不變式 4421：所在地那一行帶街區名與店名', () => {
  const { game: g } = makeGame({ features: [worldFeature], content: [pack] })
  registerBuiltinData(g.k)
  const at = (location: Record<string, string>): string | undefined => g.k.prompts.data.get('here')!.rows({ ...g.state, location } as GameState, { task: 'narrate', target: 'narrate', who: [], adult: false, scan: '' }).find((r) => r.startsWith('在：'))
  it('在店裡兩個都寫；在街上只有街區名；查不到名字照舊只有代號', () => {
    expect(at({ district: 'd', block: 'b_a', facility: 'F1' })).toBe('在：d / b_a / F1（天井市場・阿蓮雜貨）')
    expect(at({ district: 'd', block: 'b_a' })).toBe('在：d / b_a（天井市場）')
    expect(at({ district: 'd', block: 'b_none', facility: 'F1' })).toBe('在：d / b_none / F1')
  })
})
