// 驗收測試：dev/work/0hu-events-shops.md（舊單 0fm、0fg W5／W7、0fd 資料三項）。內容用正式包（packs/base/pack.json）。
// 不變式 3095：
//   A 下藥三件事件（ev_ad_drug_spiked、_point、_honey）的 where.facility 是 club_bar（夜店與酒吧；SITES 設施表把居酒屋也歸這一種）
//   B 貨櫃城雜貨（b_oldport_container_city F5）進店有店員（赤鳶在時她是客人，櫃台仍是無名店員）
//   C 天井市場的「糰糧與二手衣攤」固定有衣服；沒有新增物品
//   D 地下層出身的住處名和住處資料同名（防空室）
//   E 「橋出過事」只在還沒選橋或有橋時列、選了沒有橋就不列也不能選；別的條目不受影響

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { lifepathProblems, lifepathTables } from '../../src/features/creation'
import { counterOf } from '../../src/features/npcs'
import { arrive, enterFacility } from '../../src/features/world'
import { makeGame, peopleOf } from '../../src/testkit'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const by = (kind: string, id: string): Rec => FORMAL.content[kind]!.find((e) => e.id === id)!
const make = (hour: number) =>
  makeGame({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, patch: { time: { day: 3, hour, minute: 0 } } }).game

describe('A 下藥事件只在夜店與酒吧', () => {
  it.each(['ev_ad_drug_spiked', 'ev_ad_drug_spiked_point', 'ev_ad_drug_spiked_honey'])('%s', (id) => {
    const e = by('event', id)
    expect(e.triggers).toEqual(['enter_facility'])
    expect(e.where).toEqual({ facility: 'club_bar' })
    expect(FORMAL.content.facility_type!.some((f) => f.id === 'club_bar')).toBe(true)
  })
})

describe('B 貨櫃城雜貨有店員', () => {
  it.each([9, 13])('%i 點進店：櫃台是店員', (hour) => {
    const g = make(hour)
    // 這一局的種子在舊港抽到火拼（雜貨關門，v0.1.6 起門也進不去）：這裡要看的是櫃台，把店門打開
    g.k.hooks.on('world.enter_facility.allow', 'test_open', () => true)
    g.commit(arrive(g.k, g.state, 'b_oldport_container_city', 'E1'))
    g.commit(enterFacility(g.k as never, g.state, 'F5'))
    expect(counterOf(g.k, g.state)?.host).toEqual({ id: 'npcs:clerk:b_oldport_container_city:F5:host', name: '店員', kind: 'staff' })
    if (hour === 13) expect(peopleOf(g).map((p: Rec) => p.id)).toContain('npc_akatobi')
  })
})

describe('C 糰糧與二手衣攤有衣服', () => {
  it('固定貨裡有三件衣服，而且是正式包有的、有定價的物品', () => {
    const s = by('shop', 's_hive_atrium_f3')
    const wear = (s.fixed as string[]).filter((i) => i.startsWith('wear_'))
    expect(wear).toEqual(['wear_alley_hoodie', 'wear_alley_cargo_pants', 'wear_alley_canvas_high_tops'])
    for (const i of wear) expect(by('item', i).price).toBeGreaterThan(0)
    expect(s.fixed).toContain('it_ration_day')
    expect(new Set(s.fixed).size).toBe(s.fixed.length)
  })
})

describe('D 地下層的住處名', () => {
  it('出身的 home 寫住處的名字', () => {
    const o = by('origin', 'under')
    const r = by('residence', o.residence)
    expect(o.home).toContain(r.name)
    expect(JSON.stringify(FORMAL.content)).not.toContain('月台市的鋪位')
  })
})

describe('E 橋出過事要有橋', () => {
  const g = make(9)
  const ids = (bridge: string | null | undefined) => lifepathTables(g.k, g.state, { origin: 'hive', ...(bridge !== undefined ? { bridge } : {}) } as never).flatMap((t) => t.options.map((o) => o.id))
  it('資料有標記', () => expect(by('lifepath_entry', 'lp_inc_bridge').needs_bridge).toBe(true))
  it('還沒選橋或有橋：列；沒有橋：不列，別的條目都還在', () => {
    expect(ids(undefined)).toContain('lp_inc_bridge')
    expect(ids('cyb_hive_generic_100')).toContain('lp_inc_bridge')
    const none = ids(null)
    expect(none).not.toContain('lp_inc_bridge')
    expect(none).toContain('lp_inc_debt')
    expect(none.length).toBe(ids(undefined).length - 1)
  })
  it('選了沒有橋還留著橋出過事：驗證擋下', () => {
    const draft = { origin: 'hive', lifepath: { incident: 'lp_inc_bridge' }, bridge: null } as never
    expect(lifepathProblems(g.k, g.state, draft).join('')).toContain('要有橋')
  })
})
