// 0lp（r49 小修）：上一段的結尾標出它在哪（4411）、只在某一間店發生的事件不跳在別的店（4409）。
import { describe, expect, it } from 'vitest'
import type { ContentPack, GameState, ReportDraft } from '../../src'
import { registerBuiltinData } from '../../src/shell/ai/promptData'
import { matchesWhere } from '../../src/features/director/model'
import type { EventEntry } from '../../src/features/director/model'
import { worldFeature } from '../../src/features/world'
import { makeGame } from '../../src/testkit'
import { listOf } from '../helpers/0cs-pack'

const pack = { id: 'lp', content: {
  special_map: [{ id: 'm', kind: 'street', size: [5, 3], sheets: [{ id: 'street', name: 'A', size: [5, 3], spots: [{ id: '!1', at: [2, 1], cover: 'sparse' }, { id: '!2', at: [3, 1], cover: 'dense' }], layout: ['#####', 'EF12#', '#####'], cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '西口' }, { id: 'F1', at: [1, 1], mark: 'F', name: '店' }] }] }],
  facility_type: [{ id: 'fac_x', name: '店' }], district: [{ id: 'd', name: '蜂巢', grade: 1, blocks: ['b_a', 'b_b'] }],
  block: [{ id: 'b_a', district: 'd', name: '天井市場', kind: 'block', map: 'm', exits: { E1: { to: 'b_b', arrive: 'E1' } }, facilities: { F1: { type: 'fac_x', name: '阿蓮雜貨' } } }, { id: 'b_b', district: 'd', name: '四號塔', kind: 'block', map: 'm', exits: { E1: { to: 'b_a', arrive: 'E1' } }, facilities: { F1: { type: 'fac_x', name: '小店' } } }],
} } as unknown as ContentPack

describe('不變式 4411：上一段的結尾標出它在哪', () => {
  const { game: g } = makeGame({ features: [worldFeature], content: [pack] })
  registerBuiltinData(g.k)
  const first = (at: Record<string, string>): string => g.k.prompts.data.get('continuity')!.rows({ ...g.state, location: at } as GameState, { task: 'narrate', target: 'narrate', who: [], adult: false, scan: '' })[0]!
  const prose = (text: string, location: Record<string, string>, changes: unknown[] = []): void => {
    g.commit({ kind: 'action', action: 'x', location, party: [], timeline: [], changes, outcome: { result: 'ok', summary: 's' }, narration: { text, results: [] } } as unknown as ReportDraft)
  }
  it('換了街區、離開那間店才標；同一個地方照舊；走進新地方的那一段算在到了的地方', () => {
    prose('攤子收了。', { district: 'd', block: 'b_a' })
    expect(first({ district: 'd', block: 'b_a' })).toBe('上一段的結尾：攤子收了。')
    expect(first({ district: 'd', block: 'b_b' })).toBe('上一段的結尾（那一段在天井市場，現在已經離開那裡）：攤子收了。')
    prose('門鈴響了。', { district: 'd', block: 'b_a', facility: 'F1' })
    expect(first({ district: 'd', block: 'b_a' })).toBe('上一段的結尾（那一段在阿蓮雜貨，現在已經離開那裡）：門鈴響了。')
    prose('到了塔下。', { district: 'd', block: 'b_a' }, [{ op: 'location', to: { district: 'd', block: 'b_b' } }])
    expect(first({ district: 'd', block: 'b_b' })).toBe('上一段的結尾：到了塔下。')
    expect(first({ district: 'd', block: 'b_a' })).toContain('那一段在四號塔')
  })
})

describe('不變式 4409：寫明在某一間店的事件只在那一間店開', () => {
  const where = (id: string): EventEntry['where'] => (listOf('event').find((e) => e.id === id) as unknown as EventEntry).where
  const shop = { district: 'oldport', block: 'b_oldport_night_market', facility: 'weapon_shop' }
  it('過載的舞池與後台、半夢的包廂、井的再戰：進別的店對不上，進那一間對得上；在過載打工（站的那一格是 F2）也對得上', () => {
    const mid = { district: 'kabuki42', block: 'b_kabuki42_mid_north' }
    for (const id of ['ev_ad_venue_overload_floor', 'ev_ad_venue_overload_dj', 'ev_ad_venue_ruri_exec', 'ev_ad_venue_well_rematch']) expect(matchesWhere(where(id), shop, { ...shop, facility: 'F1' }), id).toBe(false)
    expect(matchesWhere(where('ev_ad_venue_overload_floor'), { ...mid, facility: 'club_bar', marker: 'F2' }, { ...mid, facility: 'F2' })).toBe(true)
    expect(matchesWhere(where('ev_ad_venue_overload_dj'), { job: 'jb_overload_bar' }, { ...mid, facility: 'F2' })).toBe(true)
    expect(matchesWhere(where('ev_ad_venue_ruri_exec'), { ...mid, facility: 'doll_house' }, { ...mid, facility: 'F1' })).toBe(true)
    expect(matchesWhere(where('ev_ad_venue_well_rematch'), { district: 'kabuki42', block: 'b_kabuki42_mid_south', facility: 'arena' }, {})).toBe(true)
  })
})
