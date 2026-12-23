// 0cs-5A 競技場的場地、KO 制、網內、報名費、排名（features/arena 認 arena_field 與擂台欄位的新鍵）。
// 工單：dev/work/0cs-5-arena-fields.md（「5A 引擎」的驗收 1～7；名稱與語意照該檔「介面（0cs 第 0 波定）」）。
// 不變式 3655～3656：沒寫 rule、mode、fee、ladder、fields 的擂台和改之前一樣（加了用不到的場地，同一串輸入的 stateHash 不變；arena.result 的 where 只有 won、district；
//   state.ext.arena 沒有排名賽就沒有 ladder 這個鍵）；排名的獎金同一週只給一次。
// 整張的驗收（讀正式包）在 0cs-5-arena-fields.pack.test.ts（等總指揮重建正式包後搬）。
// 假資料照 tests/features/M4-venues.test.ts 的感官擂台（同一張街、同樣的對手、同樣的打法 auto／passive）；現有的 M4-venues 測試本身就是「行為不變」的回歸。

import { describe, expect, it } from 'vitest'
import type { Actor, BattleUnit, Change, ContentPack, Feature, ReportDraft } from '../../src'
import { ContentError } from '../../src'
import { arenaFeature, arenaOptions, enterBlock, enterDraft, readArena } from '../../src/features/arena'
import { characterFeature } from '../../src/features/character'
import { defeatFeature } from '../../src/features/defeat'
import { lewdFeature } from '../../src/features/lewd'
import { arrive, worldFeature } from '../../src/features/world'
import { TEST_COMBAT, TEST_NET_COMBAT, makeActor, makeGame, stateHash } from '../../src/testkit'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rec = Record<string, any>
type G = ReturnType<typeof makeGame>['game']

// ---- 假資料（M4-venues 的擂台，加一座網內擂台 F3） ----

const MAP: Rec = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.F.F...#', 'E.1....2.E', '#........#', '##########'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '擂台' }, { id: 'F2', at: [3, 1], mark: 'F', name: '攤子' }, { id: 'F3', at: [5, 1], mark: 'F', name: '線上擂台' },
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
const foeActor = (o: Rec = {}): Actor => makeActor({ id: 'foe', name: '井裡的選手', role: 'npc', age: 28, gender: 'male', ext: { bridge: { ...FOE_BRIDGE } }, ...o })

/** 場地：現實的柱林（沒寫 facilities：所有現實的擂台）、網內的網格（所有網內的擂台）。 */
const FIELD_MEAT = { id: 'field_cs_pillars', name: '柱林', text: '場上立著幾根柱子。', mode: 'meat', cover: { ally: [1, 0, 0, 0], foe: [0, 2, 0, 0] } }
const FIELD_NET = { id: 'field_cs_grid', name: '網格', text: '腳下是發光的網格。', mode: 'net', nodes: [{ kind: 'relay', name: '中繼站' }] }
const FIELD_OPEN = { id: 'field_cs_open', name: '空場', text: '什麼都沒有的場子。', mode: 'meat' }

const arenaPack = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    special_map: [structuredClone(MAP)],
    skill: structuredClone(SKILLS),
    weapon_class: structuredClone(WEAPON_CLASSES),
    facility_type: [
      { id: 'fac_ring', name: '感官擂台', arena: { grades: [1, 2], stake_max: 300 } },
      { id: 'fac_shop', name: '商店' },
      { id: 'fac_net_ring', name: '線上擂台', arena: { grades: [1, 2], mode: 'net' } },
    ],
    district: [{ id: 'd_well', name: '井', grade: 2, blocks: ['b_ring'] }],
    block: [{
      id: 'b_ring', district: 'd_well', name: '井', kind: 'block', map: 'm_street', exits: {},
      facilities: { F1: { type: 'fac_ring', name: '井' }, F2: { type: 'fac_shop', name: '攤子' }, F3: { type: 'fac_net_ring', name: '線上的井' } },
    }],
    arena_field: [structuredClone(FIELD_MEAT), structuredClone(FIELD_NET)],
  }
  patch(c)
  return { id: 'cs_arena', content: c as unknown as ContentPack['content'] }
}
const ring = (c: Record<string, Rec[]>): Rec => c.facility_type!.find((t) => t.id === 'fac_ring')!.arena

const weapon = (id: string, type: 'physical' | 'neural'): Rec => (type === 'physical'
  ? { id, name: '自己的手槍', class: 'pistol', dice: 9, flat: 0, type, range: [1, 4], pierce: 0, hit: 5, attr: 'reflex', skill: 'firearms', coverMult: 0, traits: [] }
  : { id, name: '自己的電擊鞭', class: 'neural_melee', dice: 9, flat: 0, type, range: [1, 2], pierce: 0, hit: 5, attr: 'body', skill: 'brawl', coverMult: 0, traits: [] })
/** 自己的裝備（KO 制不換成擂台發的電擊鞭，用這一套）：對手拿手槍；主角拿手槍，或拿神經武器（看過載算不算分出勝負）。 */
const ownGear = (pc: 'physical' | 'neural' = 'physical'): Feature => ({
  id: 'test_own_gear',
  install(k) {
    k.battle.loadout('test_own_gear', (_s, actor) => (actor === 'pc'
      ? { weapons: [weapon('mine', pc) as never], quick: [], armor: 0 }
      : actor === 'foe' || actor === 'foe2' ? { weapons: [weapon('theirs', 'physical') as never], quick: [], armor: 0 } : undefined))
  },
})
/** 替 netrun 回答 director.fight（網內擂台照這個帶 origin.ext.net；不 import netrun）。 */
const fakeNetAnswer: Feature = {
  id: 'test_net_answer',
  install(k) {
    const on = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (p: never) => unknown) => void
    on('director.fight', 'test_net_answer', (({ event }: { event: string }) => ({ setup: { mode: 'net', origin: { ext: { net: { run: 'r_cs', node: `event:${event}`, dc: 12 } } } } })) as never)
  },
}

interface ArenaOpts { patch?: (c: Record<string, Rec[]>) => void; pc?: Rec; foes?: Actor[]; money?: { cred: number; cash: number }; features?: Feature[]; gear?: 'physical' | 'neural'; seed?: number; at?: string }
const features = (o: ArenaOpts): Feature[] => o.features ?? [characterFeature, lewdFeature, worldFeature, TEST_COMBAT, ownGear(o.gear), defeatFeature, arenaFeature]
const makeArena = (o: ArenaOpts = {}): G => {
  const { game } = makeGame({
    features: features(o), content: [arenaPack(o.patch)], seed: o.seed ?? 7,
    pc: { hp: 40, ext: { bridge: { ...BRIDGE } }, ...(o.pc ?? {}) }, actors: o.foes ?? [foeActor()],
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: o.money ?? { cred: 100, cash: 500 } },
  })
  game.commit(arrive(game.k, game.state, 'b_ring', o.at ?? 'F1'))
  return game
}
const ENTER = { foe: 'foe', stake: 0 }
/** 過載制穩贏：對手只差一點就過載（M4-venues 的 winner）；兩位對手，排名要連打兩場。 */
const winner = (o: ArenaOpts = {}) => makeArena({ foes: [foeActor({ load: 19 }), foeActor({ id: 'foe2', name: '井裡的第二位', load: 19 })], pc: { attrs: { resolve: 20 } }, ...o })
const money = (g: G): number => g.state.money.cred + g.state.money.cash
const pass = (g: G, minutes: number) => g.commit({ kind: 'action', action: 'test.wait', location: { district: 'd_well' }, party: [], timeline: [], changes: [{ op: 'time', minutes } as Change], outcome: { result: 'ok', summary: '測試' } } satisfies ReportDraft)

function auto(g: G, maxSteps = 800): string {
  for (let i = 0; i < maxSteps; i++) {
    if (!g.battle || g.battle.result) break
    const r = g.battleNext({ anyone: true })
    if (r.status !== 'applied') throw new Error(`一步沒有成立：${(r.reasons ?? []).join(' ')}`)
  }
  if (!g.battle?.result) throw new Error('還沒分出結果')
  return g.battle.result.outcome
}
function passive(g: G, maxSteps = 800): string {
  for (let i = 0; i < maxSteps; i++) {
    if (!g.battle || g.battle.result) break
    const opt = g.battleOptions()!
    const cur = opt.current ? g.battle.units[opt.current]! : null
    const r = cur?.control === 'player' ? g.battleAct({ action: 'end_turn' }) : g.battleNext()
    if (r.status !== 'applied') throw new Error(`一步沒有成立：${(r.reasons ?? []).join(' ')}`)
  }
  if (!g.battle?.result) throw new Error('還沒分出結果')
  return g.battle.result.outcome
}
/** 退出了（out 有寫原因），或生命到 0。 */
const down = (u: BattleUnit): boolean => u.out !== undefined || (u.hp?.now ?? 1) <= 0
const sideDown = (g: G, side: 'ally' | 'foe'): boolean => Object.values(g.battle!.units).filter((u) => u.side === side).every(down)
const resultWhere = (g: G): Rec => g.state.reports.filter((r) => r.action === 'arena.result').at(-1)!.triggers![0]!.where as Rec

// ===================================================================================================================

describe('1. 場地', () => {
  it('現實的擂台報名時抽到現實那張：cover 是場地的配置；field.safe 照舊；origin.ext.arena.field 是場地 id', () => {
    const g = makeArena()
    g.commit(enterDraft(g.k, g.state, ENTER))
    const b = g.battle!
    expect(b.mode).toBe('meat')
    expect(b.cover.ally.map((c) => c.level)).toEqual([1, 0, 0, 0])
    expect(b.cover.foe.map((c) => c.level)).toEqual([0, 2, 0, 0])
    expect(b.field.safe).toBe(true)
    expect((b.origin.ext!.arena as Rec).field).toBe('field_cs_pillars')
  })

  it('擂台的 arena.fields 限定場地', () => {
    const g = makeArena({ patch: (c) => { c.arena_field!.push(structuredClone(FIELD_OPEN)); ring(c).fields = ['field_cs_open'] } })
    g.commit(enterDraft(g.k, g.state, ENTER))
    expect((g.battle!.origin.ext!.arena as Rec).field).toBe('field_cs_open')
    expect([...g.battle!.cover.ally, ...g.battle!.cover.foe].every((c) => c.level === 0)).toBe(true)
  })

  it('arena_field.facilities 限定擂台；沒有對得上的場地照舊是空場、origin 沒有 field', () => {
    const g = makeArena({ patch: (c) => { c.arena_field![0]!.facilities = ['fac_net_ring'] } })
    g.commit(enterDraft(g.k, g.state, ENTER))
    expect([...g.battle!.cover.ally, ...g.battle!.cover.foe].every((c) => c.level === 0)).toBe(true)
    expect((g.battle!.origin.ext!.arena as Rec).field).toBeUndefined()
  })

  it('寫錯是載入錯誤（ContentError，訊息指出欄位）：mode 不是 meat／net、fields 指到沒有的場地、rule 不是 overload／ko、ladder 的 prize 不是非負整數', () => {
    const err = (patch: (c: Record<string, Rec[]>) => void, field: RegExp) => {
      expect(() => makeArena({ patch })).toThrow(ContentError)
      expect(() => makeArena({ patch })).toThrow(field)
    }
    err((c) => { c.arena_field![0]!.mode = 'astral' }, /field_cs_pillars.*mode|mode.*astral/)
    err((c) => { ring(c).fields = ['field_cs_nowhere'] }, /field_cs_nowhere/)
    err((c) => { ring(c).rule = 'first_blood' }, /arena\.rule/)
    err((c) => { ring(c).ladder = { ranks: [{ name: '冠軍', wins: 2 }], prize: [-5] } }, /arena\.ladder/)
  })
})

describe('2. rule: ko', () => {
  const ko = (c: Record<string, Rec[]>) => { ring(c).rule = 'ko' }

  it('不換武器（用自己的裝備）；對手全員退出算贏', () => {
    const g = makeArena({ patch: ko, foes: [foeActor({ hp: 4 })] })
    g.commit(enterDraft(g.k, g.state, ENTER))
    expect(g.battle!.units.a1!.weapons.map((w) => w.id)).toEqual(['mine'])
    expect(g.battle!.units.f1!.weapons.map((w) => w.id)).toEqual(['theirs'])
    expect(auto(g)).toBe('win')
    expect(sideDown(g, 'foe')).toBe(true)
    expect(g.battle!.field.arena).toBe('won')
  })

  it('過載不算分出勝負：對手過載了戰鬥照打，最後輸的那一方全員退出', () => {
    const g = makeArena({ patch: ko, gear: 'neural', foes: [foeActor({ load: 19 })] })
    g.commit(enterDraft(g.k, g.state, ENTER))
    const out = auto(g)
    expect(g.battle!.units.f1!.layers).toBeGreaterThanOrEqual(1) // 對手至少過載過一次
    expect(sideDown(g, out === 'win' ? 'foe' : 'ally')).toBe(true)
    expect(g.battle!.field.arena).toBe(out === 'win' ? 'won' : 'lost')
  })

  it('主角退出算輸；輸了不走戰敗的三選一（裝了 defeat，field.safe）；where 帶 rule: ko', async () => {
    const g = makeArena({ patch: ko })
    g.commit(enterDraft(g.k, g.state, ENTER))
    expect(passive(g)).toBe('lose')
    expect(sideDown(g, 'ally')).toBe(true)
    await g.finishBattle()
    expect(g.pendingDefeat).toBeNull()
    expect(g.state.snapshots.some((s) => s.kind === 'battle')).toBe(false)
    expect(resultWhere(g)).toMatchObject({ won: 'false', rule: 'ko' })
  })
})

describe('3. mode: net', () => {
  it('網內擂台開的是網內戰（mode net）；場地的 nodes 帶進去；不在網內（沒有人回答 director.fight）沒有 origin.ext.net', () => {
    const g = makeArena({ at: 'F3', features: [characterFeature, lewdFeature, worldFeature, TEST_COMBAT, TEST_NET_COMBAT, defeatFeature, arenaFeature] })
    g.commit(enterDraft(g.k, g.state, ENTER))
    const b = g.battle!
    expect(b.mode).toBe('net')
    expect(b.nodes.map((n) => n.kind)).toEqual(['relay'])
    expect((b.origin.ext!.arena as Rec).field).toBe('field_cs_grid')
    expect(b.origin.ext!.net).toBeUndefined()
    expect(b.field.safe).toBe(true)
  })

  it('有人回答 director.fight（網內的那一趟）：origin.ext.net 照回答帶上；場地、等級、cover 還是擂台自己的', () => {
    const g = makeArena({ at: 'F3', features: [characterFeature, lewdFeature, worldFeature, TEST_COMBAT, TEST_NET_COMBAT, fakeNetAnswer, defeatFeature, arenaFeature] })
    g.commit(enterDraft(g.k, g.state, ENTER))
    const b = g.battle!
    expect(b.mode).toBe('net')
    expect(b.origin.ext!.net).toEqual({ run: 'r_cs', node: 'event:arena:fac_net_ring', dc: 12 })
    expect(b.origin.ext!.by).toBe('arena')
    expect(b.nodes.map((n) => n.kind)).toEqual(['relay'])
  })
})

describe('4. 報名費', () => {
  const fee = (c: Record<string, Rec[]>) => { ring(c).fee = 50 }

  it('錢不夠報不了（enterBlock 的原因寫出金額）；報名扣 fee（和 arena_rule.fee 同一套付法：先帳戶、不夠用現金）；設施的 fee 蓋過 arena_rule.fee', () => {
    const poor = makeArena({ patch: fee, money: { cred: 10, cash: 30 } })
    expect(enterBlock(poor.k, poor.state, ENTER)).toMatch(/50/)
    const g = makeArena({ patch: (c) => { fee(c); c.arena_rule = [{ id: 'default', fee: 5 }] } })
    g.commit(enterDraft(g.k, g.state, ENTER))
    expect(g.state.money).toEqual({ cred: 50, cash: 500 })
  })
})

describe('5. 排名', () => {
  const ladder = (c: Record<string, Rec[]>) => { ring(c).ladder = { ranks: [{ name: '冠軍', wins: 2 }, { name: '新人', wins: 0 }], prize: [300, 50] } }
  const fight = async (g: G, foe: string) => {
    g.commit(enterDraft(g.k, g.state, { foe, stake: 0 }))
    expect(auto(g)).toBe('win')
    await g.finishBattle()
  }

  it('名次從 1 起算（ranks 由高到低）；贏 2 場升到第 1 名；arena.result 的 where 帶 field、rank（沒寫 rule 的不帶 rule）', async () => {
    const g = winner({ patch: ladder })
    expect(readArena(g.state).ladder?.fac_ring).toBeUndefined()
    await fight(g, 'foe')
    expect(readArena(g.state).ladder!.fac_ring).toMatchObject({ wins: 1, rank: 2 })
    // 對手本人跟著觸發點走（0lz：事件裡登場的是他）
    expect(resultWhere(g)).toEqual({ won: 'true', district: 'd_well', field: 'field_cs_pillars', rank: '2', a: 'foe', a_name: '井裡的選手', a_gender: 'male' })
    pass(g, 1440)
    await fight(g, 'foe2')
    expect(readArena(g.state).ladder!.fac_ring).toMatchObject({ wins: 2, rank: 1 })
    expect(resultWhere(g)).toMatchObject({ rank: '1' })
  })

  it('週一 06:00 照名次給獎金（prize[名次 − 1]）；記 paid_week；同一週只給一次（不變式 3656）', async () => {
    const g = winner({ patch: ladder })
    await fight(g, 'foe')
    pass(g, 1440)
    await fight(g, 'foe2')
    const before = money(g)
    pass(g, 3 * 1440) // 第 4 天 → 第 7 天（週一）06:00 之後
    expect(money(g)).toBe(before + 300)
    expect(readArena(g.state).ladder!.fac_ring!.paid_week).toBeGreaterThan(0)
    pass(g, 1440)
    expect(money(g)).toBe(before + 300)
  })
})

describe('6. 不變式 3655：沒寫新鍵的擂台和改之前一樣', () => {
  it('加了用不到的場地（只給網內擂台）：同一個種子、同一串輸入，stateHash 和沒有場地的一樣；where 只有 won、district 與對手本人', async () => {
    const run = async (withFields: boolean) => {
      const g = winner({ patch: (c) => { c.arena_field = withFields ? [{ ...FIELD_NET, facilities: ['fac_net_ring'] }] : [] } })
      g.commit(enterDraft(g.k, g.state, { foe: 'foe', stake: 100 }))
      auto(g)
      await g.finishBattle()
      expect(resultWhere(g)).toEqual({ won: 'true', district: 'd_well', a: 'foe', a_name: '井裡的選手', a_gender: 'male' })
      return stateHash(g.state)
    }
    expect(await run(true)).toBe(await run(false))
  })
})

describe('7. 補的細節', () => {
  const ko = (c: Record<string, Rec[]>) => { ring(c).rule = 'ko' }
  const ladder = (c: Record<string, Rec[]>) => { ring(c).ladder = { ranks: [{ name: '冠軍', wins: 2 }, { name: '新人', wins: 0 }], prize: [300, 50] } }

  it('KO 制不比感載：主角沒有橋也能報名；過載制還是不收', () => {
    const noBridge = { ext: { bridge: null } }
    const koG = makeArena({ patch: ko, pc: noBridge })
    expect(enterBlock(koG.k, koG.state, ENTER)).toBeNull()
    koG.commit(enterDraft(koG.k, koG.state, ENTER))
    expect(koG.battle!.origin.ext!.arena).toMatchObject({ rule: 'ko' })
    const old = makeArena({ pc: noBridge })
    expect(enterBlock(old.k, old.state, ENTER)).toMatch(/沒有橋/)
  })

  it('網內擂台的 origin.ext.net 只取 director.fight 回答裡的那一塊：回答的 grade、cover 不蓋過擂台自己的', () => {
    const answer: Feature = {
      id: 'test_net_answer2',
      install(k) {
        const on = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (p: never) => unknown) => void
        on('director.fight', 'test_net_answer2', (() => ({ setup: { mode: 'net', grade: 5, cover: 'dense', origin: { ext: { net: { run: 'r_x' }, other: 1 } } } })) as never)
      },
    }
    const g = makeArena({ at: 'F3', features: [characterFeature, lewdFeature, worldFeature, TEST_COMBAT, TEST_NET_COMBAT, answer, defeatFeature, arenaFeature] })
    g.commit(enterDraft(g.k, g.state, ENTER))
    expect(g.battle!.origin.ext!.net).toEqual({ run: 'r_x' })
    expect(g.battle!.origin.ext!.other).toBeUndefined()
    expect(g.battle!.grade).toBe(2)
  })

  it('arenaOptions：排名賽的名次、勝場、下一名還差幾場、這一名的獎金；沒有排名賽是 null；fee 是這座擂台的', async () => {
    const g = winner({ patch: (c) => { ladder(c); ring(c).fee = 20 } })
    const first = arenaOptions(g.k, g.state)
    expect(first.fee).toBe(20)
    expect(first.rules.fee).toBe(20)
    expect(first.ladder).toMatchObject({ rank: 2, name: '新人', wins: 0, next: { name: '冠軍', need: 2 }, prize: 50 })
    g.commit(enterDraft(g.k, g.state, ENTER))
    auto(g)
    await g.finishBattle()
    expect(arenaOptions(g.k, g.state).ladder).toMatchObject({ wins: 1, next: { need: 1 } })
    const plain = makeArena()
    expect(arenaOptions(plain.k, plain.state)).toMatchObject({ ladder: null, rule: 'overload', mode: 'meat', fee: 0 })
  })

  it('輸了排名的勝場不扣；沒寫排名賽的擂台 state.ext.arena 沒有 ladder 這個鍵', async () => {
    const g = makeArena({ patch: ladder })
    g.commit(enterDraft(g.k, g.state, ENTER))
    expect(passive(g)).toBe('lose')
    await g.finishBattle()
    expect(readArena(g.state).ladder!.fac_ring).toMatchObject({ wins: 0, rank: 2 })
    const plain = makeArena()
    plain.commit(enterDraft(plain.k, plain.state, ENTER))
    passive(plain)
    await plain.finishBattle()
    expect(Object.keys(plain.state.ext.arena as Rec).sort()).toEqual(['announce', 'losses', 'wins'])
  })

  it('arena_field 寫錯的欄位是載入錯誤；擂台 fields 指到的場地模式不同就不會抽到（空場）', () => {
    const err = (patch: (c: Record<string, Rec[]>) => void, re: RegExp) => expect(() => makeArena({ patch })).toThrow(re)
    err((c) => { c.arena_field![0]!.cover = 'weird' }, /cover/)
    err((c) => { c.arena_field![0]!.nodes = [{ name: '沒有種類' }] }, /nodes/)
    err((c) => { delete c.arena_field![0]!.text }, /text/)
    const g = makeArena({ patch: (c) => { ring(c).fields = ['field_cs_grid'] } })
    g.commit(enterDraft(g.k, g.state, ENTER))
    expect((g.battle!.origin.ext!.arena as Rec).field).toBeUndefined()
  })

  it('同一個種子、設施、日子、第幾場抽到同一張；不動 state.rng', () => {
    const pick = () => {
      const g = makeArena({ patch: (c) => { c.arena_field!.push({ ...FIELD_OPEN, id: 'field_cs_open2' }, { ...FIELD_OPEN, id: 'field_cs_open3' }) } })
      const cursor = g.state.rng.cursor
      const q = enterDraft(g.k, g.state, ENTER)
      expect(g.state.rng.cursor).toBe(cursor)
      return JSON.stringify(q.launch)
    }
    expect(pick()).toBe(pick())
  })
})
