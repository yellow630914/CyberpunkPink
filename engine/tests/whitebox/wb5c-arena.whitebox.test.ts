// 白箱第 5c 批（W5c-26～W5c-30）：features/arena 沒走到的分支（擂台、對手、場地、排名賽、規則表的格式；讀存檔的容錯；報名的擋法（篩選、KO 制、網內沒註冊、沒有主角）；
// 結算的退路（沒打完、輸的比身上的現金多）；排名賽每週一的獎金（同一週不重領、0 元不發）。
// 不變式：見 dev/work/whitebox-5c.md「新不變式（4185～4232）」。範圍：dev/work/whitebox-plan.md 第 5 批「其餘」；起點 dev/reports/whitebox/coverage-0.md。
// 規格：LEWD_SYSTEM 第 6 節（感官擂台）、第 9 節（內容篩選）；EVENTS 4.7 節；CORE_RULES 4.2 節（過載）；dev/adr/0019 P62、P63；dev/work/0cs-5-arena-fields.md。
// 假資料與輔助函式照 tests/features/M4-venues.test.ts 的擂台那一組（驗收測試的檔不匯出）。

import { describe, expect, it } from 'vitest'
import type { Actor, ContentPack, Feature, ReportDraft } from '../../src'
import { ActionBlocked } from '../../src'
import { arenaFeature, arenaOptions, enterBlock, enterDraft, readArena } from '../../src/features/arena'
import { fieldProblems } from '../../src/features/arena/field'
import { ladderOf } from '../../src/features/arena/ladder'
import { arenaRules, facilityFieldProblems, foeProblems, ladderProblems, prizeOf, rankOf, ruleProblems } from '../../src/features/arena/model'
import { announceDraft, onBattleEnd } from '../../src/features/arena/settle'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import { arrive, worldFeature } from '../../src/features/world'
import { TEST_COMBAT, makeActor, makeGame, makeState } from '../../src/testkit'

type Rec = Record<string, any>

const MAP: Rec = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.F.F...#', 'E.1....2.E', '#........#', '##########'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '擂台' }, { id: 'F2', at: [3, 1], mark: 'F', name: '攤子' }, { id: 'F3', at: [5, 1], mark: 'F', name: '另一座' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const SKILLS: Rec[] = ['brawl', 'firearms', 'seduce', 'composure'].map((id) => ({ id, name: id, desc: `${id}。`, attr: id === 'brawl' ? 'body' : id === 'firearms' ? 'reflex' : id === 'seduce' ? 'charm' : 'resolve' }))
const WEAPON_CLASSES: Rec[] = [
  { id: 'neural_melee', name: '電擊鞭', dice: 2, type: 'neural', range: [1, 2], cover_mult: 0, pierce: 0, traits: [], attr: 'body', skill: 'brawl' },
  { id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' },
]
const BRIDGE = { sensitivity: 60, tolerance: 30, craving: 30, docility: 20 }
const FOE_BRIDGE = { sensitivity: 50, tolerance: 0, craving: 0, docility: 0 }
const foeActor = (o: Rec = {}): Actor => makeActor({ id: 'foe', name: '井裡的選手', role: 'npc', age: 28, gender: 'male', ext: { bridge: { ...FOE_BRIDGE } }, ...o } as never)
const LADDER = { ranks: [{ name: '王者', wins: 5 }, { name: '常客', wins: 1 }], prize: [500, 0] }

const arenaPack = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    special_map: [structuredClone(MAP)], skill: structuredClone(SKILLS), weapon_class: structuredClone(WEAPON_CLASSES),
    facility_type: [
      { id: 'fac_ring', name: '感官擂台', arena: { grades: [1, 2], stake_max: 300, ladder: LADDER } },
      { id: 'fac_shop', name: '商店' },
      { id: 'fac_ko', name: '地下拳場', arena: { grades: [1, 2], rule: 'ko', tags: ['tg_ko'] } },
    ],
    district: [{ id: 'd_well', name: '井', grade: 2, blocks: ['b_ring'] }],
    block: [{ id: 'b_ring', district: 'd_well', name: '井', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_ring', name: '井' }, F2: { type: 'fac_shop', name: '攤子' }, F3: { type: 'fac_ko', name: '拳場' } } }],
  }
  patch(c)
  return { id: 'wb5c_arena', content: c as unknown as ContentPack['content'] }
}
type G = ReturnType<typeof makeGame>['game']
const makeArena = (o: { patch?: (c: Record<string, Rec[]>) => void; pc?: Rec; foe?: Actor; money?: { cred: number; cash: number }; at?: string; rules?: Rec; features?: Feature[] } = {}): G => {
  const { game } = makeGame({
    features: o.features ?? [characterFeature, lewdFeature, worldFeature, TEST_COMBAT, arenaFeature], content: [arenaPack(o.patch)], seed: 7,
    pc: { hp: 40, ext: { bridge: { ...BRIDGE } }, ...(o.pc ?? {}) }, actors: [o.foe ?? foeActor()],
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: o.money ?? { cred: 100, cash: 500 }, ...(o.rules ? { rules: o.rules as never } : {}) },
  })
  game.commit(arrive(game.k, game.state, 'b_ring', o.at ?? 'F1'))
  return game
}
const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({ kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const ENTER = { foe: 'foe', stake: 100 }

// ===================================================================================================================

describe('W5c-26 擂台相關內容的格式（LEWD_SYSTEM 第 6 節；dev/work/0cs-5-arena-fields.md；DATA 的 arena_rule）', () => {
  it('規則表：weapon、odds（每一格、min 大於 max）、fee、daily', () => {
    expect(ruleProblems({ weapon: 3 })).toEqual(['weapon 要是 { class, dice, type: neural }'])
    expect(ruleProblems({ weapon: { class: '', dice: 21, type: 'physical' } })).toEqual(['weapon.class 要是武器類型的 id', 'weapon.dice 要是 1～20 的整數', "weapon.type 只能是 'neural'（擂台只有神經傷害）"])
    expect(ruleProblems({ odds: 'x' })).toEqual(['odds 要是 { base, per_cap_diff, min, max }'])
    expect(ruleProblems({ odds: { base: -1, max: 101 } })).toEqual(['odds.base 要是 0～100 的數字', 'odds.max 要是 0～100 的數字'])
    expect(ruleProblems({ odds: { min: 4 } })).toEqual(['odds.min 不能大於 odds.max'])
    expect(ruleProblems({ fee: -1, daily: 21 })).toEqual(['fee 要是 0 以上的整數', 'daily 要是 1～20 的整數（每天幾個對手）'])
  })

  it('設施的 arena 欄位：不是物件、grades、stake_max、tags、rule、mode、fee、fields；排名賽的 ranks（空的、壞的一列、由低到高）與 prize', () => {
    expect(facilityFieldProblems('x')[0]).toMatch(/^arena 要是 \{ grades/)
    expect(facilityFieldProblems({ grades: [0], stake_max: -1, tags: [1], rule: 'judo', mode: 'astral', fee: 1.5, fields: 'x' })).toEqual([
      'arena.grades 要是 1～5 的整數陣列（至少一個）', 'arena.stake_max 要是 0 以上的整數', 'arena.tags 要是題材標籤 id 的陣列', 'arena.rule 要是 overload 或 ko',
      'arena.mode 要是 meat 或 net', 'arena.fee 要是 0 以上的整數', 'arena.fields 要是場地 id（arena_field）的陣列',
    ])
    expect(ladderProblems(3)[0]).toMatch(/^arena\.ladder 要是/)
    expect(ladderProblems({ ranks: [] })).toEqual(['arena.ladder.ranks 要是 [{ name, wins }]（至少一列，由高到低）'])
    expect(ladderProblems({ ranks: [{ name: 'a', wins: 1 }, { name: '', wins: 0 }, { name: 'c', wins: 3 }], prize: [-1] })).toEqual([
      'arena.ladder.ranks 的第 2 列要是 { name, wins }（wins 是 0 以上的整數）', 'arena.ladder.ranks 要由高到低寫：第 3 列的 wins 比上一列大', 'arena.ladder.prize 要是 0 以上的整數陣列',
    ])
  })

  it('對手 arena_foe 與場地 arena_field 的每一種壞寫法', () => {
    expect(foeProblems({ foe: '', name: '', text: '', grades: [6], venues: [], weight: 0, tags: 'x' })).toEqual([
      'foe 要是敵人或角色的 id', 'name 要是一段文字（場上叫這位常客的名字）', 'text 要是一段文字', 'grades 要是 1～5 的整數陣列（至少一個）',
      'venues 要是設施種類 id 的陣列（至少一個）', 'weight 要是大於 0 的數字', 'tags 要是題材標籤 id 的陣列',
    ])
    expect(fieldProblems({ name: '', text: '', mode: 'x', cover: 'thick', field: { a: [] }, nodes: [{}], soft: [{ side: 'mid' }], facilities: [], grades: [], weight: -1, tags: [1] })).toEqual([
      'name 要是一段文字（場地的名字）', 'text 要是一段文字（報名時顯示的一兩句）', 'mode 要是 meat 或 net（現在是 x）', 'cover 的名字只能是 dense、medium、sparse、one_sided',
      'field 要是 { 名字: 布林、數字或字串 }', 'nodes 要是 [{ kind, name? }]', 'soft 要是 [{ side: ally 或 foe, slot, kind, rounds? }]', 'facilities 要是設施種類 id 的陣列（至少一個）',
      'grades 要是 1～5 的整數陣列（至少一個）', 'weight 要是大於 0 的數字', 'tags 要是題材標籤 id 的陣列',
    ])
    const base = { name: 'n', text: 't', mode: 'meat' }
    expect(fieldProblems({ ...base, cover: 3 })).toEqual(['cover 要是配置的名字，或 { ally: 數字陣列, foe: 數字陣列 }'])
    expect(fieldProblems({ ...base, cover: { ally: [3], foe: [] } })).toEqual(['cover 的 ally、foe 要是 0～2 的整數陣列'])
    expect(fieldProblems({ ...base, cover: { ally: [0, 2], foe: [1] } })).toEqual([])
  })

  it('名次與獎金：勝場不夠任何一列是列數 + 1、沒寫的名次獎金 0', () => {
    expect(rankOf(LADDER as never, 0)).toBe(3)
    expect(rankOf(LADDER as never, 1)).toBe(2)
    expect(rankOf(LADDER as never, 9)).toBe(1)
    expect(prizeOf(LADDER as never, 3)).toBe(0)
    expect(prizeOf({ ranks: [] } as never, 1)).toBe(0)
  })
})

describe('W5c-27 讀存檔時 state.ext.arena 壞掉的部分當成沒有、不丟錯（LEWD_SYSTEM 第 6 節）', () => {
  const read = (v: unknown) => readArena({ ext: { arena: v } } as never)
  it('不是物件是空的；負的勝敗當 0；announce 缺必要欄位整筆不要、選填的壞了各自丟掉；排名紀錄壞的一座丟掉、paid_week 壞了當 0', () => {
    expect(read('x')).toEqual({ wins: 0, losses: 0, announce: null })
    expect(read({ wins: -1, losses: 2.5 })).toEqual({ wins: 0, losses: 0, announce: null })
    expect(read({ announce: { stake: 1, delta: 1, odds: 1, foe: 'a' } }).announce).toBeNull()
    expect(read({ announce: { stake: 1, delta: 1, odds: 1.5, foe: 'a', grade: 1, won: 'yes', rule: '', field: 3, rank: 0 } }).announce).toEqual({ won: false, void: false, stake: 1, odds: 1.5, delta: 1, foe: 'a', grade: 1 })
    expect(read({ ladder: { a: { wins: 1, rank: 2, paid_week: -1 }, b: { wins: -1, rank: 1 }, c: 'x', d: { wins: 1, rank: 0 } } }).ladder).toEqual({ a: { wins: 1, rank: 2, paid_week: 0 } })
    expect(read({ ladder: 'x' }).ladder).toBeUndefined()
  })
})

describe('W5c-28 報名的擋法（LEWD_SYSTEM 第 6 節、第 9 節；dev/adr/0019 P62）', () => {
  it('擂台的題材被內容篩選關掉：不開給你報名（一句話）', () => {
    const g = makeArena({ at: 'F3', rules: { contentOff: ['tg_ko'] } })
    expect(enterBlock(g.k, g.state, ENTER)).toBe('地下拳場的題材被你在內容篩選關掉了，不開給你報名。')
  })

  it('KO 制不比感載：主角與對手沒有橋也能報名；賠率當雙方一樣高', () => {
    const g = makeArena({ at: 'F3', pc: { ext: { bridge: null } }, foe: foeActor({ ext: { bridge: null } }) })
    expect(enterBlock(g.k, g.state, ENTER)).toBeNull()
    const o = arenaOptions(g.k, g.state)
    expect(o).toMatchObject({ rule: 'ko', mode: 'meat', cap: null })
    const r = g.commit(enterDraft(g.k, g.state, ENTER))
    expect((r[0]!.launch![0]!.origin as Rec).ext.arena.rule).toBe('ko')
  })

  it('網內的擂台：不在網內的那一趟裡（沒有人回答 director.fight）時照樣開，origin 不帶 net', () => {
    const g = makeArena({ patch: (c) => { c.facility_type![0]!.arena.mode = 'net' } })
    expect(arenaOptions(g.k, g.state).mode).toBe('net')
    const d = enterDraft(g.k, g.state, ENTER)
    const setup = d.launch![0]!.setup as Rec
    expect(setup.mode).toBe('net')
    expect(setup.origin.ext).toBeUndefined()
  })

  it('沒有主角：只回「還沒有主角。」', () => {
    const g = makeArena()
    const s = structuredClone(g.state)
    s.pc = null as never
    expect(enterBlock(g.k, s, ENTER)).toBe('還沒有主角。')
    expect(() => enterDraft(g.k, s, ENTER)).toThrow(ActionBlocked)
  })

  it('擂台發的武器類型在內容裡找不到：寫一句', () => {
    const g = makeArena({ patch: (c) => { c.arena_rule = [{ id: 'default', weapon: { class: 'no_such' } }] } })
    expect(enterBlock(g.k, g.state, ENTER)).toBe('擂台發的武器（no_such）在內容裡找不到。')
    expect(arenaRules(g.k).weapon.class).toBe('no_such')
  })

  it('排名賽的畫面：還沒名次、下一名還差幾場；ladderOf 沒寫、設施查不到、不是擂台都是 null', () => {
    const g = makeArena()
    expect(arenaOptions(g.k, g.state).ladder).toEqual({
      rank: 3, name: null, wins: 0, next: { name: '常客', need: 1 }, prize: 0,
      ranks: [{ name: '王者', wins: 5, prize: 500 }, { name: '常客', wins: 1, prize: 0 }],
    })
    expect(ladderOf(g.k, undefined)).toBeNull()
    expect(ladderOf(g.k, 'fac_nosuch')).toBeNull()
    expect(ladderOf(g.k, 'fac_shop')).toBeNull()
    expect(ladderOf(g.k, 'fac_ko')).toBeNull()
  })
})

describe('W5c-29 結算的退路（LEWD_SYSTEM 第 6 節；CORE_RULES 4.2 節）', () => {
  const k = makeArena().k
  const origin = (arena: unknown, ref = 'fac_ring') => ({ by: 'arena', ref, ext: { arena } }) as never

  it('不是擂台開的、arena 欄位壞了：不結算', () => {
    const s = makeState()
    expect(onBattleEnd(k, s, { by: 'quest', ref: 'x' } as never, 'win')).toBeUndefined()
    expect(onBattleEnd(k, s, origin({ stake: 'x', odds: 1 }), 'win')).toBeUndefined()
  })

  it('沒打完（逃走之類）：錢不動、勝敗不記、名次不記，announce 是 void；結果報告說押的錢沒有動、沒有觸發點', () => {
    const s = makeState()
    const r = onBattleEnd(k, s, origin({ stake: 100, odds: 2, grade: 1, foe: '對手' }), 'flee')!
    expect(r.changes!.some((c) => c.op === 'cash')).toBe(false)
    const ext = (r.changes!.find((c) => c.op === 'ext') as unknown as { value: Rec }).value
    expect(ext).toMatchObject({ wins: 0, losses: 0, announce: { void: true, won: false, delta: 0 } })
    expect(ext.ladder).toBeUndefined()
    s.ext.arena = ext
    const d = announceDraft(s)!
    expect(d.outcome).toEqual({ result: 'void', summary: '你和對手的擂台沒有打完，押的錢沒有動。' })
    expect(d.triggers).toBeUndefined()
  })

  it('輸了：押的比身上的現金多時只扣身上有的；grade、foe 壞了用 1 與「對手」；沒押的輸贏句子不提錢', () => {
    const s = makeState()
    s.money.cash = 30
    const r = onBattleEnd(k, s, origin({ stake: 100, odds: 2, grade: 'x', foe: 3 }), 'lose')!
    expect(r.changes!.find((c) => c.op === 'cash')).toEqual({ op: 'cash', delta: -30 })
    expect(r.lines).toContain('押的錢輸掉了 30')
    s.ext.arena = { wins: 0, losses: 1, announce: { won: false, void: false, stake: 0, odds: 1, delta: 0, foe: '對手', grade: 1 } }
    expect(announceDraft(s)!.outcome.summary).toBe('你在擂台上輸給了對手。')
    s.ext.arena = { wins: 1, losses: 0, announce: { won: true, void: false, stake: 0, odds: 1, delta: 0, foe: '對手', grade: 1, rank: 2, field: 'af_x', rule: 'ko' } }
    const won = announceDraft(s)!
    expect(won.outcome.summary).toBe('你在擂台上贏了對手。')
    expect(won.triggers![0]!.where).toMatchObject({ won: 'true', rule: 'ko', field: 'af_x', rank: '2' })
    expect(announceDraft(makeState())).toBeNull()
  })
})

describe('W5c-30 排名賽每週一的獎金（0cs-5「排名賽」；LEWD_SYSTEM 第 6 節）', () => {
  it('第 1 名的那一座領獎金一次（同一週不重領）；名次 0 元的那一座不發；跨好幾週各一份', () => {
    const g = makeArena()
    g.commit(draft([{ op: 'ext', key: 'arena', value: { wins: 6, losses: 0, announce: null, ladder: { fac_ring: { wins: 6, rank: 1, paid_week: 0 }, fac_shop: { wins: 9, rank: 1, paid_week: 0 } } } }]))
    const cash0 = g.state.money.cash
    // 第 3 天 10:00 → 第 7 天 06:00 是週一
    g.commit(draft([{ op: 'time', minutes: 4 * 1440 }], 'test.wait'))
    const prizes = g.state.reports.filter((r) => r.action === 'arena.prize')
    expect(prizes).toHaveLength(1)
    expect(prizes[0]!.outcome.summary).toMatch(/排名賽的每週獎金/)
    expect(prizes[0]!.narration!.results![0]).toMatch(/第 1 名（王者），領到獎金/)
    expect(g.state.money.cash).toBe(cash0 + 500)
    g.commit(draft([{ op: 'time', minutes: 60 }], 'test.wait'))
    expect(g.state.reports.filter((r) => r.action === 'arena.prize')).toHaveLength(1)
    g.commit(draft([{ op: 'time', minutes: 14 * 1440 }], 'test.wait'))
    expect(g.state.reports.filter((r) => r.action === 'arena.prize')).toHaveLength(3)
  })

  it('第 2 名（0 元）：不出報告', () => {
    const g = makeArena()
    g.commit(draft([{ op: 'ext', key: 'arena', value: { wins: 1, losses: 0, announce: null, ladder: { fac_ring: { wins: 1, rank: 2, paid_week: 0 } } } }]))
    g.commit(draft([{ op: 'time', minutes: 4 * 1440 }], 'test.wait'))
    expect(g.state.reports.filter((r) => r.action === 'arena.prize')).toHaveLength(0)
  })
})
