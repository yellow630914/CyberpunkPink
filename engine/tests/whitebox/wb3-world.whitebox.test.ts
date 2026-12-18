// 白箱第 3 批（W3-W）：features/world 的內容格式、整體檢查、封橋的退路、「前往」效果的格式與條件。
// 不變式 4110：見 dev/work/whitebox-3.md。
// 範圍：dev/work/whitebox-plan.md 第 3 批；起點 dev/reports/whitebox/coverage-0.md（world 分支 89.3%）。
// 規格：DATA 第 12 節（區、街區、設施種類、營業時間的格式）；DISTRICTS 1.1～1.4 節（出口成對、網內與現實不相連 0cr）；
// M7-district-move（封橋：付錢過、硬闖；不變式 1509）；EVENTS 2.4 節（move 效果；0ec、0fp）。
// 世界的內容是玩家可以匯入的（世界包），格式檢查要把每一種壞寫法擋下並寫出是哪一筆。

import { describe, expect, it } from 'vitest'
import type { ContentPack, GameState, Kernel } from '../../src'
import { effectCtx, toMinutes } from '../../src'
import { arrive, forceBridge, payBridge } from '../../src/features/world'
import { blockProblems, districtProblems, facilityTypeProblems, worldProblems } from '../../src/features/world/model'
import { CITY_PC, makeWorldGame } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 內容的格式（單筆） ----

describe('W3-W1 區的格式（DATA 12 節 district）', () => {
  const ok = { name: '蜂巢', grade: 1, blocks: ['b1'] }
  it('合格的一筆沒有問題', () => expect(districtProblems(ok)).toEqual([]))
  const cases: Array<[string, Rec, string]> = [
    ['沒有 name', { ...ok, name: ' ' }, '要有 name'],
    ['price_mult 0', { ...ok, price_mult: 0 }, 'price_mult 要是大於 0 的數字'],
    ['price_mult 不是數字', { ...ok, price_mult: '1' }, 'price_mult 要是大於 0 的數字'],
    ['blocks 重複', { ...ok, blocks: ['b1', 'b1'] }, 'blocks 的街區 id 不能重複'],
    ['factions 不是陣列', { ...ok, factions: 'f1' }, 'factions 要是勢力 id 的陣列'],
    ['net 不是布林', { ...ok, net: 'yes' }, 'net 要是 true 或 false（網內的區）'],
  ]
  for (const [name, e, msg] of cases) it(`${name} → 「${msg}」`, () => expect(districtProblems(e)).toEqual([msg]))
})

describe('W3-W2 街區與設施的格式（DATA 12 節 block、facilities、open）', () => {
  const ok = { district: 'd1', name: '市場', kind: 'block', map: 'm1', exits: { E1: { to: 'b2', arrive: 'E2' } }, facilities: { F1: { type: 'fac_shop', name: '商行' } } }
  it('合格的一筆沒有問題；exits、facilities 沒寫也可以', () => {
    expect(blockProblems(ok)).toEqual([])
    expect(blockProblems({ district: 'd1', name: '空地', kind: 'bridge', map: 'm1' })).toEqual([])
  })
  const cases: Array<[string, Rec, string[]]> = [
    ['少 district、name、map', { kind: 'block', exits: {}, facilities: {} }, ['要有 district（區的 id）', '要有 name', '要有 map（地圖 id）']],
    ['exits 不是物件', { ...ok, exits: ['E1'] }, ['exits 要是 { [標記 id]: { to, arrive } }']],
    ['一個出口少 arrive', { ...ok, exits: { E1: { to: 'b2' } } }, ['exits/E1：要有 to（街區 id）與 arrive（對面的標記 id）']],
    ['facilities 不是物件', { ...ok, facilities: 'F1' }, ['facilities 要是 { [標記 id]: { type, name } }']],
    ['一間設施不是物件', { ...ok, facilities: { F1: 3 } }, ['facilities/F1：要是一個物件']],
    ['一間設施少 type、name，npc 與 icon 空白', { ...ok, facilities: { F1: { npc: '', icon: '' } } }, ['facilities/F1：要有 type（設施的種類）', 'facilities/F1：要有 name', 'facilities/F1：npc 要是 NPC 的 id', 'facilities/F1：icon 要是圖示的 id（非空字串）']],
    ['營業時間多了欄位', { ...ok, facilities: { F1: { type: 't', name: 'n', open: { time: ['prime'], days: [1] } } } }, ['facilities/F1：open 只收 time 與 weekday（多了 days）']],
    ['營業時間時段重複', { ...ok, facilities: { F1: { type: 't', name: 'n', open: { time: ['prime', 'prime'] } } } }, ['facilities/F1：open.time 有重複的時段']],
    ['營業時間星期重複', { ...ok, facilities: { F1: { type: 't', name: 'n', open: { weekday: [1, 1] } } } }, ['facilities/F1：open.weekday 有重複的星期']],
    ['同一個標記是出口也是設施', { ...ok, facilities: { E1: { type: 't', name: 'n' } } }, ['E1：不能同時是出口與設施']],
  ]
  for (const [name, e, msgs] of cases) it(`${name} → 擋下`, () => expect(blockProblems(e)).toEqual(msgs))
  it('設施種類：functions 不是陣列、hours 星期重複', () => {
    expect(facilityTypeProblems({ name: '商店', functions: 'shop' })).toEqual(['functions 要是功能名字（文字）的陣列'])
    expect(facilityTypeProblems({ name: '商店', hours: { weekday: [0, 0] } })).toEqual(['hours.weekday 有重複的星期'])
    expect(facilityTypeProblems({})).toEqual(['要有 name'])
  })
})

// ---- 載入之後的整體檢查 ----

const SHEET = (cells: Array<{ id: string; mark: string }>) => ({ id: 's', size: [5, 3], layout: ['#####', '#...#', '#####'], cells: cells.map((c, i) => ({ ...c, at: [1 + i, 1] })) })
const fakeK = (tables: Record<string, Rec[]>): Pick<Kernel, 'content'> => ({
  content: {
    list: (kind: string) => tables[kind] ?? [],
    get: (kind: string, id: string) => tables[kind]?.find((e) => e.id === id),
    has: (kind: string, id: string) => !!tables[kind]?.some((e) => e.id === id),
  },
} as never)

describe('W3-W3 世界的整體檢查（DISTRICTS 1.1～1.4 節；world/model.ts worldProblems）：每一條寫出是哪一筆', () => {
  it('區沒有街區、列了不存在的街區；街區的區不存在；地圖找不到', () => {
    const k = fakeK({
      district: [{ id: 'd_empty', name: '空', blocks: [] }, { id: 'd1', name: '一', blocks: ['b1', 'b_ghost'] }],
      block: [{ id: 'b1', district: 'd1', name: '一', map: 'm_none' }, { id: 'b2', district: 'd_nope', name: '二', map: 'm_none' }],
    })
    expect(worldProblems(k)).toEqual([
      'district/d_empty：每個區至少要有一塊街區',
      'district/d1：blocks 裡的 b_ghost 沒有這塊街區',
      'block/b1：map m_none 找不到（或沒有圖）',
      'block/b2：district d_nope 沒有這個區',
      'block/b2：map m_none 找不到（或沒有圖）',
    ])
  })
  it('出口通到不存在的街區；網內的區和現實的區用出口相連（0cr）；設施的種類沒有這筆', () => {
    const k = fakeK({
      special_map: [{ id: 'm1', kind: 'street', sheets: [SHEET([{ id: 'E1', mark: 'E' }, { id: 'E2', mark: 'E' }, { id: 'F1', mark: 'F' }])] }],
      facility_type: [],
      district: [{ id: 'd_real', name: '現實', blocks: ['b_real'] }, { id: 'd_net', name: '網內', blocks: ['b_net'], net: true }],
      block: [
        { id: 'b_real', district: 'd_real', name: '現實', map: 'm1', exits: { E1: { to: 'b_net', arrive: 'E1' }, E2: { to: 'b_ghost', arrive: 'E1' } }, facilities: { F1: { type: 'fac_none', name: '小店' } } },
        { id: 'b_net', district: 'd_net', name: '網內', map: 'm1', exits: { E1: { to: 'b_real', arrive: 'E1' } } },
      ],
    })
    expect(worldProblems(k)).toEqual([
      'block/b_real：出口 E1 通到 b_net，一邊在網內的區、一邊在現實的區（網內的街區只從潛入去得了，不能用出口和現實相連）',
      'block/b_real：出口 E2 通到 b_ghost，沒有這塊街區',
      'block/b_real：設施 F1（小店）的種類 fac_none 沒有這筆 facility_type',
      'block/b_net：出口 E1 通到 b_real，一邊在網內的區、一邊在現實的區（網內的街區只從潛入去得了，不能用出口和現實相連）',
    ])
  })
})

// ---- 封橋（M7-district-move；不變式 1509） ----

const STATES: ContentPack = {
  id: 'wb3_ds', content: { district_state: [{ id: 't_block', name: '封鎖', text: '封鎖的一句話。', days: [1, 5], bridges: { close: 1, dc: 16, fee: [50, 200] } }] as never },
}
type G = ReturnType<typeof makeWorldGame>['game']
const mk = (at = 'E2'): G => {
  const { game } = makeWorldGame({ content: [STATES], pc: CITY_PC as never, patch: { money: { cred: 1000, cash: 0 } } })
  game.commit(arrive(game.k, game.state, 'tw_tower', at))
  return game
}
const closeBridge = (g: { k: Kernel; state: GameState }): void => {
  const from = toMinutes(g.state.time)
  g.k.changes.applyAll(g.state, [{ op: 'district.add', inst: { state: 't_block', district: 'tw_hive', from, until: from + 72 * 60, source: 'test' } } as never])
}

describe('W3-W4 封橋的退路（M7-district-move：付錢過、硬闖）', () => {
  it('這一塊沒有那個出口：付錢過與硬闖都擋「這裡沒有 E9 這個出口。」', () => {
    const g = mk()
    closeBridge(g)
    expect(() => payBridge(g.k, g.state, 'E9', 'cred')).toThrow('這裡沒有 E9 這個出口。')
    expect(() => forceBridge(g.k, g.state, 'E9', 'negotiate')).toThrow('這裡沒有 E9 這個出口。')
  })
  it('用現金付、現金不夠：句子寫「現金晶片不夠」，錢不動', () => {
    const g = mk()
    closeBridge(g)
    expect(() => payBridge(g.k, g.state, 'E2', 'cash')).toThrow(/^現金晶片不夠：要 /)
    expect(g.state.money).toEqual({ cred: 1000, cash: 0 })
  })
  it('沒有主角：硬闖擋「還沒有主角。」', () => {
    const g = mk()
    closeBridge(g)
    g.state.pc = null as never
    expect(() => forceBridge(g.k, g.state, 'E2', 'intimidate')).toThrow('還沒有主角。')
  })
})

// ---- 「前往」效果與條件 ----

describe('W3-W5 move 效果的格式（EVENTS 2.4 節；0ec、0fp）', () => {
  it('net 不是布林、at 不是文字、at 不在版面上：各擋一句', () => {
    const { game: g } = makeWorldGame({ pc: CITY_PC as never })
    const v = (raw: Rec): string[] => g.k.effects.resolve([{ kind: 'move', ...raw }], effectCtx(g.k, g.state, { source: 'builtin' })).errors
    expect(v({ block: 'tw_market', net: 'yes' }).join('')).toContain('net 要是 true 或 false')
    expect(v({ block: 'tw_market', at: 3 }).join('')).toContain('at 要是標記的 id')
    expect(v({ block: 'tw_market', at: 'F9' }).join('')).toContain('tw_market 的版面上沒有 F9 這個標記')
    expect(v({ block: 'tw_nope' }).join('')).toContain('沒有 tw_nope 這塊街區')
  })
  it('at 是一間設施：這一行寫到店名；不是設施的標記只寫街區名', () => {
    const { game: g } = makeWorldGame({ pc: CITY_PC as never })
    g.commit(arrive(g.k, g.state, 'tw_tower', 'E1'))
    const r = g.k.effects.resolve([{ kind: 'move', block: 'tw_market', at: 'F1' }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.errors).toEqual([])
    expect(r.lines.join('')).toContain('前往：市場的商行的門面')
    const s = g.k.effects.resolve([{ kind: 'move', block: 'tw_market', at: 'E2' }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(s.lines.join('')).toContain('前往：市場')
    expect(s.lines.join('')).not.toContain('前往：市場的')
  })
})

describe('W3-W6 位置的條件（EVENTS 2.2 節 in_district、in_block）：還沒站到任何街區時不成立', () => {
  it('沒有位置：in_district、in_block 都不成立；站上去之後成立（單數的 district、block 也收）', () => {
    const { game: g } = makeWorldGame({ pc: CITY_PC as never })
    const t = (c: Rec): boolean => g.k.conditions.test(c as never, { state: g.state } as never)
    expect(t({ kind: 'in_district', districts: ['tw_hive'] })).toBe(false)
    expect(t({ kind: 'in_block', blocks: ['tw_tower'] })).toBe(false)
    g.commit(arrive(g.k, g.state, 'tw_tower', 'E1'))
    expect(t({ kind: 'in_district', district: 'tw_hive' })).toBe(true)
    expect(t({ kind: 'in_block', block: 'tw_tower' })).toBe(true)
    expect(t({ kind: 'in_block', block: 'tw_market' })).toBe(false)
  })
})
