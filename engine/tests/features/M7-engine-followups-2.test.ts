// 驗收測試：dev/work/M7-engine-followups-2.md（cpp-architect）的 L6 部分，加上總指揮追加的車站掃描。
// 規格：DOWNTIME 6.2 節（區域狀態的閘門掃描）；ABILITIES（備戰）；DOWNTIME 競技場；不變式 1519 起。

import { describe, expect, it } from 'vitest'
import type { Actor, ContentPack, GameState, Kernel } from '../../src'
import { createKernel, readyFeatures, toMinutes } from '../../src'
import { abilitiesFeature, prepView } from '../../src/features/abilities'
import { ARENA_ENTER_ACTION, arenaBlock, arenaFeature, arenaOptions, arenaToday, arenaView, enterBlock } from '../../src/features/arena'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { lewdFeature } from '../../src/features/lewd'
import { arrive, worldFeature } from '../../src/features/world'
import { board, transitView } from '../../src/features/transit'
import { TEST_COMBAT, makeActor, makeGame, makeState, makeWorldGame, testWorld } from '../../src/testkit'

type Rec = Record<string, unknown>
type G = ReturnType<typeof makeWorldGame>['game']
const ST = (id: string, name: string, more: Rec): Rec => ({ id, name, text: `${name}的一句話。`, days: [1, 5], ...more })
const STATES: ContentPack = {
  id: 'ds_followups2',
  content: {
    district_state: [
      ST('t_check', '臨檢', { scan: 1 }),
      ST('t_law', '戒嚴', { scan: 2 }),
      ST('t_calm', '鬆懈', { scan: -1 }),
      ST('t_sweep', '清查', { sink_check: 60 }),
    ] as never,
  },
}
const put = (g: { k: Kernel; state: GameState }, state: string, district: string, o: { blocks?: string[] } = {}): void => {
  const from = toMinutes(g.state.time)
  g.k.changes.applyAll(g.state, [{ op: 'district.add', inst: { state, district, from, until: from + 72 * 60, source: 'test', ...(o.blocks ? { blocks: o.blocks } : {}) } }])
}

describe('車站的掃描（transitView 的 scanTotal、sinkCheck；和上車同一個函式）', () => {
  const mk = (o: { scan?: number } = {}): G => {
    const w = testWorld()
    if (o.scan !== undefined) (w.content.transit_line as unknown as Rec[]).find((l) => l.id === 'tw_metro')!.scan = o.scan
    const { game } = makeWorldGame({ world: w, content: [STATES], patch: { money: { cred: 500, cash: 300 } } })
    game.commit(arrive(game.k, game.state, 'tw_market', 'F3'))
    return game
  }
  const lineOf = (g: G) => transitView(g.k, g.state).station?.lines.find((l) => l.id === 'tw_metro')
  const launched = (g: G): Rec | undefined => (board(g.k, g.state, { line: 'tw_metro', pay: 'cred' }) as { launch?: Array<{ setup: Rec }> }).launch?.[0]?.setup

  it('沒有區域狀態：scanTotal 等於線的 scan，sinkCheck 是 null', () => {
    const g = mk()
    expect(lineOf(g)).toMatchObject({ scan: 0, scanTotal: 0, sinkCheck: null })
  })
  it('臨檢 +1：線 scan 0 的那一站 scanTotal 1；上車的掃描強度也是 1', () => {
    const g = mk()
    put(g, 't_check', 'tw_hive')
    expect(lineOf(g)).toMatchObject({ scan: 0, scanTotal: 1 })
    expect(launched(g)?.strength).toBe(1)
  })
  it('夾 0～3：線 2 加戒嚴 +2 是 3；線 1 加鬆懈 −1 是 0', () => {
    const g = mk({ scan: 2 })
    put(g, 't_law', 'tw_hive')
    expect(lineOf(g)).toMatchObject({ scan: 2, scanTotal: 3 })
    const h = mk({ scan: 1 })
    put(h, 't_calm', 'tw_hive')
    expect(lineOf(h)).toMatchObject({ scan: 1, scanTotal: 0 })
    expect(launched(h)).toBeUndefined()
  })
  it('鎮溺隊清查：scanTotal 至少 1，sinkCheck 是門檻；和上車帶的 sink_stop 一樣', () => {
    const g = mk()
    put(g, 't_sweep', 'tw_hive')
    expect(lineOf(g)).toMatchObject({ scanTotal: 1, sinkCheck: 60 })
    expect(launched(g)).toMatchObject({ strength: 1, sink_stop: 60 })
  })
  it('只限別的街區的狀態不算進這一站', () => {
    const g = mk()
    put(g, 't_check', 'tw_hive', { blocks: ['tw_tower'] })
    expect(lineOf(g)).toMatchObject({ scanTotal: 0 })
  })
})

// ======================================================================
// 第 1 項：prepView（預備好的技能：剩多久、提示、對象的名字）
// ======================================================================

describe('第 1 項 prepView', () => {
  const tree = { id: 'tree', name: 'tree', tree: 'tree 樹', category: 'social', signature: 'sk_root', domains: { meat: 'strong', net: 'strong', opinion: 'none' }, resonance: [] }
  const ab = (id: string, kind: string, more: Record<string, unknown> = {}) => ({ id, name: `技能${id}`, path: 'tree', category: 'social', tier: 1, layer: 'front', kind, cap: 1, xp: 20, cells: 1, after: 'sk_root', text: `${id} 的說明。`, net: null, opinion: null, meat: null, ...more })
  const PACK: ContentPack = {
    id: 'fu2_prep',
    content: {
      path: [tree],
      ability: [
        { ...ab('sk_root', 'passive'), layer: 'signature', after: undefined },
        ab('sk_read', 'prep', { prep: { slot: 1, scope: 'next_battle', target: 'person', text: '下一場對他的誘惑命中 +2。', meat: { mods: [{ kind: 'tease_hit', value: 2 }] }, out_mods: [{ skill: 'seduce', value: 2 }] } }),
        ab('sk_plan', 'prep', { prep: { slot: 1, scope: 'commission', meat: { mods: [{ kind: 'initiative', value: 2, who: 'allies' }] } } }),
        ab('sk_trace', 'prep', { prep: { slot: 0, scope: 'commission', net: { trace_start: -10 } } }),
      ],
    } as never,
  }
  const world = (prepared: unknown[], commission: { id: string; label: string } | null = null) => {
    const k = createKernel([combatFeature, abilitiesFeature])
    k.content.loadPack(PACK)
    readyFeatures(k)
    k.activity.define({ kind: 'commission', owner: 'test', order: 90, active: () => commission, allow: [], reason: () => '委託進行中。' })
    const npc = makeActor({ id: 'npc1', name: '久我', role: 'npc' })
    const state = makeState({ pc: { ext: { abilities: { xp: 0, learned: ['sk_root', 'sk_read', 'sk_plan', 'sk_trace'], equipped: [], spent: {}, prepared } } }, actors: [npc] })
    return { k, state }
  }

  it('沒有預備是空陣列；沒有這個角色也是空陣列', () => {
    const { k, state } = world([])
    expect(prepView(k, state, 'pc')).toEqual([])
    expect(prepView(k, state, 'nobody')).toEqual([])
  })
  it('下一場用掉的預備：名字、提示（prep.text）、對象的名字、剩多久（下一場現實戰鬥用掉；戰鬥外的加值一直有效）', () => {
    const { k, state } = world([{ id: 'sk_read', scope: 'next_battle', target: 'npc1' }])
    expect(prepView(k, state, 'pc')).toEqual([{
      id: 'sk_read', name: '技能sk_read', hint: '下一場對他的誘惑命中 +2。', scope: 'next_battle', into: ['meat', 'out'],
      key: null, keyNow: null, keyLabel: null, target: 'npc1', targetName: '久我',
      left: '下一場現實戰鬥用掉；戰鬥外的加值用掉之前一直有效。',
    }])
  })
  it('整件委託的預備：還沒綁、綁在現在這件、綁在別件，三種剩多久的說法不同；提示沒有 prep.text 時用技能的 text', () => {
    const none = world([{ id: 'sk_plan', scope: 'commission' }])
    expect(prepView(none.k, none.state, 'pc')[0]).toMatchObject({ hint: 'sk_plan 的說明。', key: null, keyNow: null, left: '下一場現實戰鬥帶進去，之後同一件委託的每一場都有效。' })
    const now = world([{ id: 'sk_trace', scope: 'commission', key: 'c1' }], { id: 'c1', label: '送貨到港口' })
    expect(prepView(now.k, now.state, 'pc')[0]).toMatchObject({ into: ['net'], key: 'c1', keyNow: true, keyLabel: '送貨到港口', left: '這件委託結束之前的每一場內海戰鬥都有效。' })
    const other = world([{ id: 'sk_trace', scope: 'commission', key: 'c9' }], { id: 'c1', label: '送貨到港口' })
    expect(prepView(other.k, other.state, 'pc')[0]).toMatchObject({ keyNow: false, keyLabel: null, left: '綁在另一件委託上，現在用不上。' })
  })
  it('內容裡已經沒有的技能：名字用 id、提示是空字串（不丟例外）', () => {
    const { k, state } = world([{ id: 'sk_gone', scope: 'next_battle' }])
    expect(prepView(k, state, 'pc')[0]).toMatchObject({ id: 'sk_gone', name: 'sk_gone', hint: '' })
  })
})

// ======================================================================
// 第 2～4 項：擂台的今天的對手、格子上的報名、內容篩選
// ======================================================================

const MAP: Rec = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.F.F...#', 'E.1....2.E', '#........#', '##########'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '擂台' }, { id: 'F2', at: [3, 1], mark: 'F', name: '攤子' }, { id: 'F3', at: [5, 1], mark: 'F', name: '小擂台' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
}
const SKILLS: Rec[] = ['brawl', 'firearms', 'seduce', 'composure'].map((id) => ({ id, name: id, desc: `${id}。`, attr: id === 'brawl' ? 'body' : id === 'firearms' ? 'reflex' : id === 'seduce' ? 'charm' : 'resolve' }))
const WEAPON_CLASSES: Rec[] = [{ id: 'neural_melee', name: '電擊鞭', dice: 2, type: 'neural', range: [1, 2], cover_mult: 0, pierce: 0, traits: [], attr: 'body', skill: 'brawl' }]
const BRIDGE = { sensitivity: 60, tolerance: 30, craving: 30, docility: 20 }
const FOES = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7']
const regular = (id: string, i: number): Actor => makeActor({ id, name: `常客${i + 1}`, role: 'npc', age: 25 + i, gender: 'female', ext: { bridge: { sensitivity: 40 + i * 5, tolerance: 0, craving: 0, docility: 0 } } })
const arenaPack = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    special_map: [structuredClone(MAP)],
    skill: structuredClone(SKILLS),
    weapon_class: structuredClone(WEAPON_CLASSES),
    facility_type: [
      { id: 'fac_ring', name: '感官擂台', arena: { grades: [1, 2, 3], stake_max: 300 } },
      { id: 'fac_small', name: '小擂台', arena: { grades: [1], tags: ['tg_ring'] } },
      { id: 'fac_shop', name: '商店' },
    ],
    district: [{ id: 'd_well', name: '井', grade: 2, blocks: ['b_ring'] }],
    block: [{
      id: 'b_ring', district: 'd_well', name: '井', kind: 'block', map: 'm_street', exits: {},
      facilities: { F1: { type: 'fac_ring', name: '井' }, F2: { type: 'fac_shop', name: '攤子' }, F3: { type: 'fac_small', name: '小擂台' } },
    }],
    arena_foe: FOES.map((foe, i) => ({ id: `af_${foe}`, foe, name: `常客${i}`, ...(i === 0 ? { name: '井底的老將', text: '沒有人看過她先過載。', grades: [3] } : {}), ...(i === 6 ? { venues: ['fac_small'] } : {}) })),
  }
  patch(c)
  return { id: 'fu2_arena', content: c as unknown as ContentPack['content'] }
}
type AG = ReturnType<typeof makeGame>['game']
const makeArena = (o: { patch?: (c: Record<string, Rec[]>) => void; seed?: number; day?: number; at?: string; off?: string[] } = {}): AG => {
  const { game } = makeGame({
    features: [characterFeature, lewdFeature, worldFeature, TEST_COMBAT, arenaFeature],
    content: [arenaPack(o.patch)], seed: o.seed ?? 7,
    pc: { hp: 40, ext: { bridge: { ...BRIDGE } } },
    actors: FOES.map(regular),
    patch: { time: { day: o.day ?? 3, hour: 10, minute: 0 }, money: { cred: 100, cash: 500 }, ...(o.off ? { rules: { ...makeState().rules, contentOff: o.off } } : {}) },
  })
  game.commit(arrive(game.k, game.state, 'b_ring', o.at ?? 'F1'))
  return game
}
const ids = (g: AG): string[] => arenaToday(g.k, g.state).map((t) => t.id)

describe('第 2 項 擂台今天的對手（arena_foe、arena_rule.daily、arenaToday）', () => {
  it('預設每天 5 個；照級別排；級別在擂台與那個常客的級別裡；venues 不對的不會出現', () => {
    const g = makeArena()
    const today = arenaToday(g.k, g.state)
    expect(today).toHaveLength(5)
    expect(today.map((t) => t.grade)).toEqual([...today.map((t) => t.grade)].sort((a, b) => a - b))
    for (const t of today) expect([1, 2, 3]).toContain(t.grade)
    expect(ids(g)).not.toContain('af_r7')
    const vet = today.find((t) => t.id === 'af_r1')
    if (vet) expect(vet).toEqual({ id: 'af_r1', foe: 'r1', name: '井底的老將', text: '沒有人看過她先過載。', grade: 3 })
    const plain = today.find((t) => t.id !== 'af_r1')!
    expect(plain.name).toMatch(/^常客\d$/)
    expect(plain.text).toBeNull()
  })
  it('種子與第幾天決定：同一份狀態、讀檔重來（同種子同一天）一樣；擲過骰子也不變；換一天會換人', () => {
    const a = makeArena()
    const b = makeArena()
    expect(arenaToday(a.k, a.state)).toEqual(arenaToday(b.k, b.state))
    a.state.rng.cursor += 17
    expect(arenaToday(a.k, a.state)).toEqual(arenaToday(b.k, b.state))
    const days = new Set([3, 4, 5, 6, 7, 8].map((day) => ids(makeArena({ day })).join(',')))
    expect(days.size).toBeGreaterThan(1)
  })
  it('arena_rule.daily 改每天幾個；常客不夠就全部列出', () => {
    const two = makeArena({ patch: (c) => { c.arena_rule = [{ id: 'default', daily: 2 }] } })
    expect(arenaToday(two.k, two.state)).toHaveLength(2)
    const all = makeArena({ patch: (c) => { c.arena_rule = [{ id: 'default', daily: 20 }] } })
    expect(ids(all).sort()).toEqual(FOES.slice(0, 6).map((f) => `af_${f}`))
  })
  it('不在擂台、沒有 arena_foe：空的', () => {
    expect(arenaToday(makeArena({ at: 'F2' }).k, makeArena({ at: 'F2' }).state)).toEqual([])
    const none = makeArena({ patch: (c) => { delete c.arena_foe } })
    expect(arenaToday(none.k, none.state)).toEqual([])
  })
  it('arenaView 沒給 foes：列今天的對手，每一列用那個對手今天的級別報價；給了 foes 照舊（today 是 null）', () => {
    const g = makeArena()
    const v = arenaView(g.k, g.state, { stake: 50 })
    expect(v.today).toEqual(arenaToday(g.k, g.state))
    expect(v.rows.map((r) => r.foe)).toEqual(v.today.map((t) => t.foe))
    for (const r of v.rows) {
      expect(r.block).toBeNull()
      expect(r.quote!.grade).toBe(r.today!.grade)
      expect(r.quote!.stake).toBe(50)
    }
    const given = arenaView(g.k, g.state, { foes: ['r7'] })
    expect(given.rows).toHaveLength(1)
    expect(given.rows[0]!.today).toBeNull()
  })
  it('格式：foe 必填、grades 1～5、weight 大於 0、venues 要是有 arena 欄位的設施種類；daily 1～20', () => {
    expect(() => makeArena({ patch: (c) => { c.arena_foe = [{ id: 'af_bad', foe: '', name: '壞例子' }] } })).toThrow(/foe/)
    expect(() => makeArena({ patch: (c) => { c.arena_foe = [{ id: 'af_bad', foe: 'r1', name: '壞例子', grades: [6] }] } })).toThrow(/grades/)
    expect(() => makeArena({ patch: (c) => { c.arena_foe = [{ id: 'af_bad', foe: 'r1', name: '壞例子', weight: 0 }] } })).toThrow(/weight/)
    expect(() => makeArena({ patch: (c) => { c.arena_foe = [{ id: 'af_bad', foe: 'r1', name: '壞例子', venues: ['fac_shop'] }] } })).toThrow(/venues/)
    expect(() => makeArena({ patch: (c) => { c.arena_rule = [{ id: 'default', daily: 0 }] } })).toThrow(/daily/)
  })
})

describe('第 3 項 擂台的格子項目 arena.enter', () => {
  it('站在擂台那一格：here.uses 有 arena.enter，能報名時 block 是 null', () => {
    const g = makeArena()
    expect(g.gridView()!.here.uses).toContainEqual({ id: ARENA_ENTER_ACTION, name: '報名（感官擂台）', block: null })
  })
  it('站在別的設施：沒有 arena.enter；不能報名時 block 是 arenaBlock 的原因', () => {
    expect(makeArena({ at: 'F2' }).gridView()!.here.uses.some((u) => u.id === ARENA_ENTER_ACTION)).toBe(false)
    const g = makeArena()
    g.state.actors[g.state.pc!]!.ext.bridge = null
    const use = g.gridView()!.here.uses.find((u) => u.id === ARENA_ENTER_ACTION)!
    expect(use.block).toBe(arenaBlock(g.k, g.state))
    expect(use.block).toMatch(/沒有橋/)
  })
})

describe('第 4 項 擂台的內容篩選（facility_type.arena.tags、arena_foe.tags）', () => {
  it('擂台的題材被關掉：arenaBlock、arenaOptions、enterBlock、格子項目都擋下，原因是一句話', () => {
    const g = makeArena({ at: 'F3', off: ['tg_ring'] })
    const why = '小擂台的題材被你在內容篩選關掉了，不開給你報名。'
    expect(arenaBlock(g.k, g.state)).toBe(why)
    expect(arenaOptions(g.k, g.state)).toMatchObject({ open: false, blocks: [why] })
    expect(enterBlock(g.k, g.state, { foe: 'r1', stake: 0 })).toBe(why)
    expect(g.gridView()!.here.uses.find((u) => u.id === ARENA_ENTER_ACTION)!.block).toBe(why)
  })
  it('沒關掉、或擂台沒寫 tags：照常開', () => {
    const g = makeArena({ at: 'F3' })
    expect(arenaBlock(g.k, g.state)).toBeNull()
    expect(arenaBlock(makeArena({ off: ['tg_ring'] }).k, makeArena({ off: ['tg_ring'] }).state)).toBeNull()
  })
  it('常客的題材被關掉：不會被抽到今天的對手', () => {
    const patch = (c: Record<string, Rec[]>) => { c.arena_rule = [{ id: 'default', daily: 20 }]; c.arena_foe = c.arena_foe!.map((e, i) => (i < 3 ? { ...e, tags: ['tg_rough'] } : e)) }
    expect(ids(makeArena({ patch }))).toHaveLength(6)
    expect(ids(makeArena({ patch, off: ['tg_rough'] })).sort()).toEqual(['af_r4', 'af_r5', 'af_r6'])
  })
})
