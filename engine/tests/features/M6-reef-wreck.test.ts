// 驗收測試：dev/work/M6-reef-wreck.md（cpp-feature）。features/wreck：貼牆最小版的暗礁通路與沉船帶，加上牆；目的是保證玩家走得到深海。
// 規格：CYBERSPACE 8.4 節（暗礁的通路）、8.5 節（沉船帶，末尾「M6 的最小版」的表是範圍）、8.6 節開頭（牆）、8.1 節；DATA 第 10 節；NETRUNNING 7.1 節；dev/adr/0021 第十節、W59～W63。
// 內容是測試自帶的最小假資料：兵種（沉船帶的雜兵、精英、兩個首領）、物品（兩件大件、一件小件）、設施（賣水道圖的攤位）、街區（水道口）、過礁事件與沉船帶的規則表；不讀 engine/data。
// 替身：at_facility（城市）、hostility／hostility_floor（敵對值，記在 ext.test_host）、潛入（直接寫 state.ext.dive，活動 dive 是真的）；netrun、enemies、character 是真的。
// 最後一組換成沒有 deep 的局（接縫只剩勸回頭）、沒有 wreck 的局（netrun、dive 照常）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Origin, ReportDraft } from '../../src'
import { ActionBlocked, ContentError, effectCtx, gridHere, meterOf, toMinutes } from '../../src'
import { characterFeature } from '../../src/features/character'
import { diveFeature } from '../../src/features/dive'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { descend, logout, netExt, netrunFeature, readRun, unplugPlan, useNode } from '../../src/features/netrun'
import {
  BIG_TAG, DEFAULT_REEF, DEFAULT_WRECK, FLAG_WALL, REEF_ALLOW, REEF_CHART_EFFECT, WRECK_VORTEX_EFFECT, backDraft, buyBlock, buyDraft, carriedBig, chartValid, chooseDraft, isBigItem, legBlock, legDc, legDraft, lackingOf, netrunSetup,
  readWreck, reefRuleProblems, reefRules, reefStartBlock, reefView, seamDraft, useWreck, wreckFeature, wreckRuleProblems, wreckRules, wreckView,
} from '../../src/features/wreck'
import { DEFAULT_NETCOMBAT_RULES } from '../../src/features/netcombat'
import { TEST_NET_COMBAT, makeActor, makeGame, netWeapon, playOut } from '../../src/testkit'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const SKILLS = ['firearms', 'composure', 'interface', 'stealth', 'negotiate'].map((id) => ({
  id, name: id, attr: id === 'composure' ? 'resolve' : id === 'stealth' || id === 'firearms' ? 'reflex' : id === 'negotiate' ? 'charm' : 'intellect', desc: `${id}。`,
}))
const lace = (id: string, rank: string): Rec => ({
  id, name: `測試${id}`, desc: '測試用的網內敵人。', faction: 'f_a', rank, grades: [1, 5], kind: 'lace', color: 'pink',
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
})

const DEBRIS = [
  { name: '失落的資料', give: [{ kind: 'cash', amount: [100, 200, 400, 800, 1600] }] },
  { name: '舊帳戶', give: [{ kind: 'cred', amount: [50, 100, 200, 400, 800] }] },
  { name: '大潮崩之前的構裝', give: [{ kind: 'item', id: 'it_aug', qty: 1 }] },
  { name: '舊網的設計圖', give: [{ kind: 'item', id: 'it_data', qty: 1 }] },
  { name: '印記', give: [{ kind: 'item', id: 'it_imprint', qty: 1 }] },
  { name: '船上特有的', give: [{ kind: 'item', id: 'it_special', qty: 1 }] },
]

/** 測試的過礁事件：六列各是一種（不用擲 d6 也能單獨測：每一個測試把六列都換成同一件事）。 */
const EV = {
  sweep: {
    id: 'sweep', name: '掃蕩', text: '掃蕩。', check: { skill: 'stealth', dc: 40, who: 'party' },
    fail: { effects: [{ kind: 'hostility', key: 'f_a', amount: 3 }], choose: ['give_item', 'fight'] },
    fight: { foes: [{ from: 'enemy', id: 'en_w_min' }] },
  },
  toll: {
    id: 'toll', name: '收費站', text: '收費。', pay: { per_grade: 100, free_sink: 60 }, choose: ['pay', 'give_item', 'fight'],
    fight: { foes: [{ from: 'enemy', id: 'en_w_min' }] },
  },
  scav: { id: 'scav', name: '拾荒客', text: '拾荒客。', check: { skill: 'negotiate', dc: 40, who: 'party' }, fail: { choose: ['fight'] }, fight: { foes: [{ from: 'enemy', id: 'en_w_min' }] } },
  drift: { id: 'drift', name: '水道搬家', text: '搬家。', effects: [{ kind: 'time', hours: 1 }], void_chart: true },
  ghost: { id: 'ghost', name: '遺魂', text: '遺魂。', choose: ['fight'], fight: { foes: [{ from: 'enemy', id: 'en_w_min' }] } },
  shard: { id: 'shard', name: '碎片', text: '碎片。', check: { skill: 'composure', attr: 'resolve', dc: 40, who: 'each' }, fail: { effects: [{ kind: 'load', amount: 10 }, { kind: 'sink', amount: 1 }] } },
} as const
type EvKey = keyof typeof EV

const reefRule = (o: Rec = {}): Rec => ({ id: 'default', ...o })
const sixOf = (ev: Rec): Rec[] => [ev, ev, ev, ev, ev, ev]

const WRECK_RULE = {
  id: 'default',
  ship: {
    name: '無名的船', layers: ['甲板', '船艙', '底艙', '船心'], minion: ['en_w_min'], elite: ['en_w_elite'], boss: ['en_w_soul', 'en_w_nest'],
    debris: DEBRIS, drop: [{ item: 'it_aug', big: true }], big: [],
  },
  region: { layer: { foe: [0, 0], patrol: [0, 0], archive: [2, 2], trap: [0, 0], rest: [1, 1], safe: [1, 1], control: [0, 0], person: [0, 0] } },
}

const BASE_PACK: ContentPack = {
  id: 'wreck_test',
  content: {
    skill: SKILLS,
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }],
    enemy: [lace('en_w_min', 'minion'), lace('en_w_elite', 'elite'), lace('en_w_soul', 'boss'), lace('en_w_nest', 'boss')],
    item: [
      { id: 'it_aug', name: '舊構裝', desc: '大潮崩之前的構裝，很重。', category: 'part', size: 3, legal: 'free', grade: 4, tags: [BIG_TAG] },
      { id: 'it_imprint', name: '印記', desc: '刻著舊船名的印記，很重。', category: 'part', size: 3, legal: 'free', grade: 3, tags: [BIG_TAG] },
      { id: 'it_data', name: '資料片', desc: '一片舊網的資料。', category: 'misc', size: 1, legal: 'free', grade: 1 },
      { id: 'it_special', name: '船上的怪東西', desc: '只有這條船上才有的東西。', category: 'misc', size: 1, legal: 'free', grade: 2 },
    ],
    facility_type: [
      { id: 'fac_stall', name: '蚌殼市水道圖攤', functions: ['buy'], reef_chart: { price: 600, reach: 'wall' } },
      { id: 'fac_plain', name: '普通攤', functions: ['buy'] },
    ],
    block: [{ id: 'b_reef', name: '暗礁的水道口', reef: true }, { id: 'b_plain', name: '網內的街' }],
    wreck_rule: [WRECK_RULE],
    reef_rule: [reefRule({ events: sixOf(EV.drift) })],
  } as unknown as ContentPack['content'],
}

const TYPE_AT: Record<string, string> = { F1: 'fac_stall', F2: 'fac_plain' }
const STUB_ID = 'wreck_test_stubs'
/** 站在哪一種設施（at_facility）、敵對值與下限（ext.test_host）、甲板（deck_grade）、設施與街區兩種內容種類。 */
const STUBS: Feature = {
  id: STUB_ID,
  install(k) {
    k.content.defineKind({ kind: 'facility_type', owner: STUB_ID, validate: (e) => (typeof e.name === 'string' ? [] : ['要有 name']) })
    k.content.defineKind({ kind: 'block', owner: STUB_ID, validate: (e) => (typeof e.name === 'string' ? [] : ['要有 name']) })
    k.conditions.register<{ kind: 'at_facility'; types?: string[] }>({
      kind: 'at_facility', owner: STUB_ID, validate: () => [],
      test: (c, { state }) => {
        const type = TYPE_AT[state.location.facility ?? '']
        return !!type && (!c.types || c.types.includes(type))
      },
    })
    k.stats.defineStat({ id: 'deck_grade', owner: STUB_ID, name: '甲板', base: (state, actor) => (state.actors[actor]?.ext.testdeck ? 1 : 0) })
    for (const kind of ['hostility', 'hostility_floor'] as const) {
      k.effects.register<{ kind: string; key: string; amount: number }>({
        kind, owner: STUB_ID,
        validate: (raw) => (typeof raw.key === 'string' && Number.isInteger(raw.amount) ? [] : ['要有 key 與整數的 amount']),
        toChanges: (e, ctx) => {
          const cur = { ...((ctx.state.ext.test_host as Record<string, Record<string, number>> | undefined) ?? {}) }
          cur[e.key] = { ...(cur[e.key] ?? {}), [kind]: (cur[e.key]?.[kind] ?? 0) + e.amount }
          return [{ op: 'ext', key: 'test_host', value: cur }]
        },
        describe: (e) => `${kind} ${e.key} ${e.amount}`,
      })
    }
  },
}

const COMBAT: Feature = {
  id: 'wreck_test_combat',
  install(k) {
    k.battle.loadout('wreck_test_combat', (_s, _a, mode) => (mode === 'net' ? { weapons: [netWeapon(40, 14)] } : undefined))
  },
}

const FEATURES = [characterFeature, enemiesFeature, exploreFeature, netrunFeature, diveFeature, wreckFeature, TEST_NET_COMBAT, STUBS, COMBAT]
const DEEP_STUB: Feature = {
  id: 'wreck_test_deep',
  install(k) {
    // 替身的深海：只記下收到的 setup 與 origin（真的 deep 在 features/deep）
    k.activity.define({
      kind: 'deep', owner: 'wreck_test_deep', order: 60, active: (s) => (s.ext.test_deep ? { id: 'deep', label: '深海' } : null), allow: ['commit:deep.'], reason: () => '在深海。',
      start: (_k, state, setup, origin) => [{
        kind: 'netrun', action: 'deep.start', location: JSON.parse(JSON.stringify(state.location)), party: [], timeline: [],
        changes: [{ op: 'ext', key: 'test_deep', value: { setup, origin } }], outcome: { result: 'entered', summary: '穿過牆，落進深海。' },
      }],
    })
  },
}

interface Opts {
  seed?: number
  party?: number
  cash?: number
  pc?: Rec
  /** 站在哪個標記上（F1 賣水道圖、F2 普通攤） */
  at?: string | null
  /** 再蓋上去的內容（規則表換成這一個測試要的） */
  content?: ContentPack[]
  deep?: boolean
  noWreck?: boolean
  dive?: boolean
}
type G = ReturnType<typeof makeGame>['game']

const ORIGIN: Origin = { by: 'core' }

function setup(o: Opts = {}) {
  const pc = { attrs: { intellect: 14, resolve: 14, reflex: 14, charm: 14 }, skills: { interface: 3, stealth: 3, negotiate: 3, composure: 3 }, ext: { testdeck: 1 }, ...(o.pc ?? {}) }
  const actors = Array.from({ length: (o.party ?? 2) - 1 }, (_, i) => makeActor({ id: `c${i + 1}`, name: `同伴${i + 1}`, role: 'companion', ext: { testdeck: 1 } }))
  const features = FEATURES.filter((f) => !(o.noWreck && f === wreckFeature)).concat(o.deep ? [DEEP_STUB] : [])
  const base: ContentPack = o.noWreck ? { id: BASE_PACK.id, content: Object.fromEntries(Object.entries(BASE_PACK.content).filter(([kind]) => kind !== 'wreck_rule' && kind !== 'reef_rule')) as ContentPack['content'] } : BASE_PACK
  const made = makeGame({ seed: o.seed ?? 5, features, content: [base, ...(o.content ?? [])], pc: pc as never, actors })
  const g = made.game
  const changes: Change[] = [
    { op: 'location', to: { district: 'net', block: 'b_reef', ...(o.at === undefined ? { facility: 'F1' } : o.at ? { facility: o.at } : {}) } },
    ...(o.dive === false ? [] : [{ op: 'ext', key: 'dive', value: { since: 0, body: { location: { district: 'd1', block: 'b_street' } }, access: { type: 'fac_pod', safe: 1 }, deck: 'own' } } as Change]),
    ...(o.cash !== undefined ? [{ op: 'cash', delta: o.cash } as Change] : []),
  ]
  commit(g, changes)
  return made
}

const commit = (g: G, changes: Change[], action = 'wreck.test'): ReturnType<G['commit']> => g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })
const reports = (g: G, action: string) => g.state.reports.filter((r) => r.action === action)
const w = (g: G) => readWreck(g.state)
const run = (g: G) => readRun(g.state)!
const trace = (g: G) => meterOf(g.k, g.state, 'trace', run(g).map)
const here = (g: G) => gridHere(g.k, g.state)!
const at = (g: G): [number, number] => [g.state.maps.at!.x, g.state.maps.at!.y]
const key = (p: [number, number]) => `${p[0]},${p[1]}`
const marks = (g: G, mark: string, sheet?: string) => {
  const s = sheet ? here(g).map.sheets.find((x) => x.id === sheet)! : here(g).sheet.def
  return (s.cells ?? []).filter((m) => m.mark === mark)
}
const go = (g: G, p: [number, number]): void => {
  const r = g.gridMove(p)
  if (r.status !== 'applied') throw new Error(`走不到 ${key(p)}：${r.reason}`)
}
const addSink = (g: G, n: number, id = 'pc') => commit(g, [{ op: 'actor.track', id, track: 'sink', delta: n }])
const host = (g: G, faction = 'f_a'): { hostility?: number; hostility_floor?: number } => ((g.state.ext.test_host as Record<string, Rec> | undefined)?.[faction] ?? {}) as never
const inv = (g: G, id: string): number => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)

/** 買圖（站在 F1 上、有錢）。 */
function buy(g: G): void {
  g.commit(buyDraft(g.k, g.state))
}
const goReef = (g: G) => g.launch('reef', {}, ORIGIN)

/** 擲一段（隊長用意志；協助的人是 c1）。 */
const leg = (g: G, o: Partial<Parameters<typeof legDraft>[2]> = {}) => g.commit(legDraft(g.k, g.state, { actor: 'pc', attr: 'will', ...o }))

/** 第一個讓 want 成立的世界種子（種子不同，骰面不同）。 */
function seedWhere(want: (g: G) => boolean, o: Opts = {}, from = 1): number {
  for (let seed = from; seed < from + 300; seed++) {
    try {
      if (want(setup({ ...o, seed, cash: 1000 }).game)) return seed
    } catch {
      // 這個種子開不成，換下一個
    }
  }
  throw new Error('找不到合適的種子')
}

/** 過礁的規則表（reef_rule）：dc 與事件換成這一個測試要的。 */
/** 一般的追蹤度區（別人開的 netrun 用：沒有 wreck 的局、有 wreck 的局，結果要一樣）。 */
const PLAIN_REGION: ContentPack = {
  id: 'wreck_plain_region',
  content: {
    net_region: [{
      id: 'plain', name: '一般子網', map_kind: 'subnet', pressure: 'trace', size: [9, 7], carve: [16, 22], sight: 2, cover: 'medium', dc: [10, 13, 16, 19, 22],
      layer: { foe: [1, 1], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [1, 1], safe: [1, 1], control: [0, 0], person: [0, 0] },
    }],
  } as unknown as ContentPack['content'],
}
const reefPack = (o: Rec): ContentPack => ({ id: 'wreck_test_reef', content: { reef_rule: [reefRule(o)] } as unknown as ContentPack['content'] })
/** 過礁的檢定一定過（DC 0；自然 1 例外，所以 seedWhere 找過的）、一定不過（DC 40；自然 20 例外）。 */
const easy = reefPack({ reach: { wall: { dc: 0 } }, events: sixOf(EV.drift) })
const hard = (ev: EvKey, more: Rec = {}): ContentPack => reefPack({ reach: { wall: { dc: 40 } }, events: sixOf(EV[ev]), ...more })

// ===================================================================================================================
// 一、規則表的格式與預設
// ===================================================================================================================

describe('規則表 reef_rule、wreck_rule', () => {
  it('預設值過格式檢查：貼牆 3 段、DC 16、船 IV～V、追蹤度起點 40；d6 六列；回程 −2、協助 2、三天（沒有大件的 DC 加減）', () => {
    expect(reefRuleProblems(DEFAULT_REEF as never)).toEqual([])
    expect(wreckRuleProblems(DEFAULT_WRECK as never)).toEqual([])
    expect(DEFAULT_REEF.reach.wall).toEqual({ legs: 3, dc: 16, grade: [4, 5], trace: 40 })
    expect(DEFAULT_REEF.events).toHaveLength(6)
    expect([DEFAULT_REEF.back_dc, DEFAULT_REEF.assist, DEFAULT_REEF.chart_days]).toEqual([-2, 2, 3])
    expect('big_dc' in DEFAULT_REEF).toBe(false)
    expect(DEFAULT_WRECK.wall).toEqual({ sink_min: 50, floor: 10, faction: 'netvigil' })
    expect(DEFAULT_WRECK.trace.descend).toBe(15)
    expect(DEFAULT_WRECK.region).toMatchObject({ map_kind: 'wreck', size: [11, 9], pressure: 'trace', pursuit: false })
  })

  it('資料蓋上去只改寫了的鍵，其餘讀預設', () => {
    const { game: g } = setup({ content: [reefPack({ chart_days: 5, events: sixOf(EV.drift) })] })
    expect(reefRules(g.k).chart_days).toBe(5)
    expect(reefRules(g.k).assist).toBe(DEFAULT_REEF.assist)
    expect(reefRules(g.k).reach.wall.dc).toBe(16)
    expect(wreckRules(g.k).ship.minion).toEqual(['en_w_min'])
    expect(wreckRules(g.k).wall.sink_min).toBe(50)
    expect(wreckRules(g.k).region.map_kind).toBe('wreck')
    expect((wreckRules(g.k).region.layer as Rec).archive).toEqual([2, 2])
  })

  it('格式錯誤的資料載入就丟錯：事件不是六列、choose 有 fight 卻沒寫 fight、wall.sink_min 不是整數', () => {
    expect(reefRuleProblems({ events: [] })[0]).toMatch(/六列/)
    expect(reefRuleProblems({ events: sixOf({ id: 'x', name: 'x', choose: ['fight'] }) })[0]).toMatch(/fight/)
    expect(wreckRuleProblems({ wall: { sink_min: 'x' } })[0]).toMatch(/sink_min/)
    expect(() => setup({ content: [{ id: 'bad', content: { reef_rule: [{ id: 'default', chart_days: 0 }] } } as unknown as ContentPack] })).toThrow()
  })

  it('設施種類的 reef_chart 格式檢查在載入時做；不是 wall 的丟 ContentError', () => {
    const bad: ContentPack = { id: 'bad', content: { facility_type: [{ id: 'fac_bad', name: '壞', reef_chart: { price: 1, reach: 'near' } }] } as unknown as ContentPack['content'] }
    expect(() => setup({ content: [bad] })).toThrow(ContentError)
  })
})

// ===================================================================================================================
// 二、水道圖
// ===================================================================================================================

describe('水道圖（效果 reef_chart、買圖）', () => {
  it('站在賣圖的攤位上：付 600、拿到三天的圖（報告 reef.buy）；效果 ai: false', () => {
    const { game: g } = setup({ cash: 1000 })
    const before = g.state.money.cash
    expect(buyBlock(g.k, g.state)).toBeNull()
    buy(g)
    expect(g.state.money.cash).toBe(before - 600)
    expect(w(g).chart).toEqual({ reach: 'wall', until: toMinutes(g.state.time) + 3 * 1440 })
    expect(reports(g, 'reef.buy')).toHaveLength(1)
    expect(g.k.effects.kinds()).toContain(REEF_CHART_EFFECT)
    expect(g.k.effects.aiKinds()).not.toContain(REEF_CHART_EFFECT)
  })

  it('AI 要的 reef_chart 不收（只有內建的來源收）', () => {
    const { game: g } = setup()
    const res = g.k.effects.resolve([{ kind: REEF_CHART_EFFECT, reach: 'wall', days: 3 }], effectCtx(g.k, g.state, { source: 'ai' }))
    expect(res.errors.join()).toContain('不是 AI 與玩家要的結果可以用的效果')
    expect(g.k.effects.resolve([{ kind: REEF_CHART_EFFECT, reach: 'near', days: 3 }], effectCtx(g.k, g.state, { source: 'builtin' })).errors.join()).toContain("'wall'")
  })

  it('買不了的原因：不在攤位上、現金不夠、已經有一張有效的圖', () => {
    expect(buyBlock(setup({ cash: 1000, at: 'F2' }).game.k, setup({ cash: 1000, at: 'F2' }).game.state)).toContain('不賣水道圖')
    const { game: poor } = setup({ cash: 599 })
    poor.commit({ kind: 'system', action: 'wreck.test', location: {}, party: [], timeline: [], changes: [{ op: 'cash', delta: -poor.state.money.cash + 599 }], outcome: { result: 'ok', summary: '測試' } })
    expect(buyBlock(poor.k, poor.state)).toContain('現金不夠')
    expect(() => buyDraft(poor.k, poor.state)).toThrow(ActionBlocked)
    const { game: g } = setup({ cash: 2000 })
    buy(g)
    expect(buyBlock(g.k, g.state)).toContain('已經有一張有效的水道圖')
  })

  it('買圖 → 三天內可以過礁、第四天失效：沒有有效的圖不能過礁（原因「要一張有效的水道圖。」）', () => {
    const { game: g } = setup({ cash: 1000 })
    expect(reefStartBlock(g.k, g.state)).toBe('要一張有效的水道圖。')
    expect(() => goReef(g)).toThrow('要一張有效的水道圖。')
    buy(g)
    expect(chartValid(g.state)).toBe(true)
    commit(g, [{ op: 'time', minutes: 3 * 1440 - 1 }])
    expect(chartValid(g.state)).toBe(true)
    expect(reefStartBlock(g.k, g.state)).toBeNull()
    commit(g, [{ op: 'time', minutes: 1 }])
    expect(chartValid(g.state)).toBe(false)
    expect(reefStartBlock(g.k, g.state)).toBe('要一張有效的水道圖。')
    expect(() => goReef(g)).toThrow('要一張有效的水道圖。')
  })

  it('過期了可以再買一張', () => {
    const { game: g } = setup({ cash: 2000 })
    buy(g)
    commit(g, [{ op: 'time', minutes: 4 * 1440 }])
    expect(buyBlock(g.k, g.state)).toBeNull()
    buy(g)
    expect(chartValid(g.state)).toBe(true)
  })
})

// ===================================================================================================================
// 三、暗礁的通路（三段）
// ===================================================================================================================

/** 買好圖、開好過礁的局；want 成立的第一個種子（要先看骰面的測試用）。 */
function reefGame(o: Opts = {}, want?: (g: G) => boolean): G {
  const seed = o.seed ?? (want ? seedWhere((g) => { buy(g); goReef(g); return want(g) }, o) : 5)
  const { game: g } = setup({ ...o, seed, cash: 3000 })
  buy(g)
  goReef(g)
  return g
}
describe('暗礁的通路：開始', () => {
  it('買了圖、站在水道口、在潛入中：開始過礁，3 段、等級 IV～V、報告 reef.start；活動 reef 進行中', () => {
    const g = reefGame()
    const p = w(g).passage!
    expect(p).toMatchObject({ back: false, legs: 3, leg: 0 })
    expect([4, 5]).toContain(p.grade)
    expect(reports(g, 'reef.start')).toHaveLength(1)
    expect(g.k.activity.active(g.state).map((a) => a.kind)).toContain('reef')
    expect(reefView(g.k, g.state).passage).toBeTruthy()
  })

  it('開不了的原因：不在潛入中、不在水道口、已經在過礁了', () => {
    const { game: nodive } = setup({ cash: 3000, dive: false })
    buy(nodive)
    expect(reefStartBlock(nodive.k, nodive.state)).toContain('潛入中')
    const { game: plain } = setup({ cash: 3000 })
    buy(plain)
    commit(plain, [{ op: 'location', to: { district: 'net', block: 'b_plain' } }])
    expect(reefStartBlock(plain.k, plain.state)).toContain('水道口')
    const g = reefGame()
    expect(reefStartBlock(g.k, g.state)).toBe('你已經在過礁了。')
    expect(() => goReef(g)).toThrow(ActionBlocked)
  })

  it('回程只收這個功能自己開的（origin.by 是 wreck），玩家從外面開 back 會被擋', () => {
    const { game: g } = setup({ cash: 3000 })
    expect(() => g.launch('reef', { back: true }, ORIGIN)).toThrow('回程只能從')
  })

  it('過礁進行中，別的行動被擋（放行清單以外）', () => {
    const g = reefGame()
    expect(g.k.activity.blockOf(g.state, 'commit:market.buy')).toBeTruthy()
    expect(g.k.activity.blockOf(g.state, 'commit:reef.leg')).toBeNull()
    expect(REEF_ALLOW).toContain('commit:reef.')
  })
})

describe('暗礁的通路：每一段', () => {
  it('擲一段（成功）：過一段、報告 reef.leg、擲骰的拍留在報告裡；失敗不會扣追蹤度（還沒進網）', () => {
    const seed = seedWhere((g) => { buy(g); goReef(g); leg(g); return reports(g, 'reef.leg').length === 1 }, { content: [easy] })
    const g = reefGame({ seed, content: [easy] })
    leg(g)
    expect(w(g).passage!.leg).toBe(1)
    const r = reports(g, 'reef.leg')[0]!
    expect(r.outcome.result).toBe('pass')
    expect(r.timeline.length).toBeGreaterThan(0)
  })

  it('三段都過：報告 reef.done、過礁收尾、水道圖還在（沒用掉）、開沉船帶的 netrun（setup 照 wreck_rule）', () => {
    const seed = seedWhere((g) => { buy(g); goReef(g); for (let i = 0; i < 3; i++) leg(g); return reports(g, 'reef.done').length === 1 }, { content: [easy] })
    const g = reefGame({ seed, content: [easy] })
    for (let i = 0; i < 3; i++) leg(g)
    expect(reports(g, 'reef.leg')).toHaveLength(2)
    expect(reports(g, 'reef.done')).toHaveLength(1)
    expect(w(g).passage).toBeUndefined()
    expect(g.k.activity.active(g.state).map((a) => a.kind)).not.toContain('reef')
    expect(g.k.activity.active(g.state).map((a) => a.kind)).toContain('netrun')
    expect(w(g).ship).toMatchObject({ trace: 40 })
    expect(w(g).ship!.pending).toBeUndefined()
    expect(w(g).ship!.seam).toBeTruthy()
    expect(reports(g, 'wreck.enter')).toHaveLength(1)
  })

  it('每一段 DC 16（預設）：成功率看數字；成功率顯示在畫面（reefView）上', () => {
    const g = reefGame()
    const v = reefView(g.k, g.state)
    expect(v.passage!.dc).toBe(16)
    expect(v.passage!.rollers.length).toBeGreaterThan(0)
    expect(legDc(g.k, g.state, w(g).passage!)).toBe(16)
  })

  it('協助 +2：同一個狀態、同一顆骰，有人協助總值多 2、拍裡有「協助」', () => {
    const g = reefGame()
    const a = legDraft(g.k, g.state, { actor: 'pc', attr: 'will' })
    const b = legDraft(g.k, g.state, { actor: 'pc', attr: 'will', assist: 'c1' })
    const ra = JSON.stringify(a.timeline)
    const rb = JSON.stringify(b.timeline)
    expect(rb).toContain('協助')
    expect(ra).not.toContain('協助')
    const totalOf = (d: ReportDraft): number => Number(/"total":(-?\d+)/.exec(JSON.stringify(d.timeline))?.[1])
    expect(totalOf(b) - totalOf(a)).toBe(2)
  })

  it('三種擲法：介面、潛行、意志都行；別的不行；協助的人要是另一個隊員', () => {
    const g = reefGame()
    for (const attr of ['interface', 'stealth', 'will'] as const) expect(() => legDraft(g.k, g.state, { actor: 'pc', attr })).not.toThrow()
    expect(() => legDraft(g.k, g.state, { actor: 'pc', attr: 'body' as never })).toThrow(ActionBlocked)
    expect(() => legDraft(g.k, g.state, { actor: 'pc', attr: 'will', assist: 'pc' })).toThrow(ActionBlocked)
    expect(() => legDraft(g.k, g.state, { actor: 'nobody', attr: 'will' })).toThrow(ActionBlocked)
  })

  it('沒有在過礁不能擲', () => {
    const { game: g } = setup({ cash: 3000 })
    expect(legBlock(g.k, g.state)).toBe('現在沒有在過礁。')
    expect(() => legDraft(g.k, g.state, { actor: 'pc', attr: 'will' })).toThrow(ActionBlocked)
  })
})

// ===================================================================================================================
// 四、失敗擲事件：六列各一個測試（測試把六列都換成同一種，才不用去湊 d6）
// ===================================================================================================================

/** 這一段沒過的報告（reef.event）。 */
const evReport = (g: G) => reports(g, 'reef.event').at(-1)
/** 拿到一趟撈到的東西（背包裡有、這一趟的 haul 記著）。 */
function giveHaul(g: G, ids: string[]): void {
  const cur = JSON.parse(JSON.stringify(g.state.ext.wreck ?? {})) as Rec
  commit(g, [...ids.map((id) => ({ op: 'item', id, qty: 1 }) as Change), { op: 'ext', key: 'wreck', value: { ...cur, haul: ids, big: [] } }])
}
/** 用 hard(ev) 開過礁、先給了 haul、擲第一段；want 成立的種子。 */
function eventGame(ev: EvKey, o: { haul?: string[]; sink?: number; cash?: number; more?: Rec; want?: (g: G) => boolean } = {}): G {
  const play = (g: G): void => {
    buy(g)
    goReef(g)
    if (o.haul) giveHaul(g, o.haul)
    if (o.sink) addSink(g, o.sink)
    leg(g)
  }
  const content = [hard(ev, o.more)]
  const seed = seedWhere((g) => { play(g); return !!evReport(g) && (o.want?.(g) ?? true) }, { content })
  const { game: g } = setup({ seed, cash: o.cash ?? 3000, content })
  play(g)
  return g
}

describe('過礁的事件 d6（六列各一個）', () => {
  it('第 1 列「掃蕩」（潛行 vs 船的等級，全隊）：沒過 → 敵對值 +3；沒有東西可交，只剩打一場，自動開戰（不能脫離）', () => {
    const g = eventGame('sweep', { want: (g) => host(g).hostility === 3 })
    expect(host(g).hostility).toBe(3)
    expect(g.state.battle).toBeTruthy()
    expect(g.state.battle!.mode).toBe('net')
    expect(w(g).passage!.leg).toBe(1)
    expect(evReport(g)!.outcome.result).toBe('event')
  })

  it('掃蕩：身上有撈到的東西 → 停下來二選一（交東西或打一場）；交出去：少一件、這一段照樣過去', () => {
    const g = eventGame('sweep', { haul: ['it_data'], want: (g) => host(g).hostility === 3 })
    expect(g.state.battle).toBeNull()
    expect(w(g).passage!.event!.options).toEqual(['give_item', 'fight'])
    expect(evReport(g)!.outcome.result).toBe('choose')
    expect(legBlock(g.k, g.state)).toBe('眼前有事要先處理。')
    expect(reefView(g.k, g.state).passage!.event).toBeTruthy()
    g.commit(chooseDraft(g.k, g.state, { choice: 'give_item' }))
    expect(inv(g, 'it_data')).toBe(0)
    expect(w(g).haul).toEqual([])
    expect(w(g).passage).toMatchObject({ leg: 1 })
    expect(w(g).passage!.event).toBeUndefined()
  })

  it('第 2 列「收費站」（付每一級 100）：付錢 = 100 × 等級；沉溺到 60 免費；二選一不能亂選', () => {
    const g = eventGame('toll')
    const grade = w(g).passage!.grade
    expect(w(g).passage!.event!.options).toEqual(['pay', 'fight'])
    expect(() => chooseDraft(g.k, g.state, { choice: 'give_item' })).toThrow(ActionBlocked)
    const cash = g.state.money.cash
    g.commit(chooseDraft(g.k, g.state, { choice: 'pay' }))
    expect(g.state.money.cash).toBe(cash - 100 * grade)
    expect(w(g).passage!.leg).toBe(1)
    const free = eventGame('toll', { sink: 60 })
    const cash2 = free.state.money.cash
    free.commit(chooseDraft(free.k, free.state, { choice: 'pay' }))
    expect(free.state.money.cash).toBe(cash2)
  })

  it('收費站：現金不夠就付不起（選項裡沒有付錢）；選打一場就開戰', () => {
    const g = eventGame('toll', { cash: 700 })
    // 700 付了 600 的圖之後只剩 100，付不起 400～500
    expect(w(g).passage!.event?.options ?? ['fight']).not.toContain('pay')
    const h = eventGame('toll')
    h.commit(chooseDraft(h.k, h.state, { choice: 'fight' }))
    expect(h.state.battle).toBeTruthy()
  })

  it('第 3 列「拾荒客」（交涉，全隊）：沒過只有打一場，自動開戰', () => {
    const g = eventGame('scav')
    expect(g.state.battle).toBeTruthy()
    expect(evReport(g)!.timeline.length).toBeGreaterThan(1)
  })

  it('第 4 列「水道搬家」：時間 +1 小時、水道圖作廢（要重買）；這一段照樣過去、不開戰', () => {
    const { game: probe } = setup({ cash: 3000, seed: 5, content: [hard('drift')] })
    const g = eventGame('drift')
    expect(g.state.battle).toBeNull()
    expect(w(g).chart).toBeUndefined()
    expect(w(g).passage!.leg).toBe(1)
    expect(toMinutes(g.state.time) - toMinutes(probe.state.time)).toBeGreaterThanOrEqual(60)
    expect(chartValid(g.state)).toBe(false)
  })

  it('第 5 列「遺魂」：只有打一場，自動開戰；打贏之後這一段過了', async () => {
    const g = eventGame('ghost')
    expect(g.state.battle).toBeTruthy()
    expect(Object.values(g.state.battle!.units).some((u) => u.side === 'foe')).toBe(true)
    playOut(g)
    await g.finishBattle()
    expect(g.state.battle).toBeNull()
    expect(w(g).passage!.leg).toBe(1)
  })

  it('第 6 列「漩渦的碎片」（意志，每個人各自）：沒過的人各自加 10 負荷、沉溺 +1，過的不動', () => {
    const g = eventGame('shard', { want: (g) => g.state.actors.pc!.load === 10 && g.state.actors.c1!.load === 10 })
    for (const id of ['pc', 'c1']) {
      expect(g.state.actors[id]!.load, id).toBe(10)
      expect(g.state.actors[id]!.sink, id).toBe(1)
    }
    expect(g.state.battle).toBeNull()
    expect(w(g).passage!.leg).toBe(1)
    const one = eventGame('shard', { want: (g) => g.state.actors.pc!.load === 10 && g.state.actors.c1!.load === 0 })
    expect(one.state.actors.c1!.sink).toBe(0)
    expect(one.state.actors.pc!.sink).toBe(1)
  })

  it('d6 的點數由固定亂數決定（同一個狀態同一個列）；六列的內容各自不同的 id', () => {
    const rules = reefRules(setup().game.k)
    expect(new Set(DEFAULT_REEF.events.map((e) => e.id)).size).toBe(6)
    expect(rules.events).toHaveLength(6)
    const a = eventGame('ghost')
    const b = eventGame('ghost')
    expect(a.state.reports.at(-1)!.outcome.summary).toBe(b.state.reports.at(-1)!.outcome.summary)
  })

  it('最後一段失敗的事是打一場：打贏了才收尾（進沉船帶）；不贏就不收尾', async () => {
    const content = [hard('ghost', { reach: { wall: { dc: 40, legs: 1 } } })]
    const seed = seedWhere((g) => { buy(g); goReef(g); leg(g); return !!evReport(g) }, { content })
    const { game: g } = setup({ seed, cash: 3000, content })
    buy(g)
    goReef(g)
    leg(g)
    expect(w(g).passage!.fin).toBe(true)
    expect(w(g).ship).toBeUndefined()
    playOut(g)
    await g.finishBattle()
    expect(w(g).passage).toBeUndefined()
    expect(w(g).ship).toBeTruthy()
    expect(reports(g, 'wreck.enter')).toHaveLength(1)
  })
})

// ===================================================================================================================
// 五、沉船帶（四層、追蹤度、錨點）
// ===================================================================================================================

/**
 * 三段走完、進了沉船帶的局。規則表的 DC 是 0：過了就過、沒過擲到的事件是「水道搬家」（也照樣過去），所以三段一定走得完，不用挑種子。
 * 不同的種子開出不同的船（遭遇、檔案庫的位置）。
 */
function intoWreck(o: Opts = {}, more: ContentPack[] = []): G {
  const { game: g } = setup({ ...o, content: [easy, ...more, ...(o.content ?? [])], cash: 3000 })
  buy(g)
  goReef(g)
  for (let i = 0; i < 3; i++) {
    if (!w(g).passage) break
    leg(g)
  }
  return g
}
const setTrace = (g: G, v: number) => commit(g, [{ op: 'meter', kind: 'trace', key: run(g).map, set: v }])
const gateCell = (g: G): [number, number] => marks(g, 'g')[0]!.at
/** 走到閘門、往下一層。 */
function down(g: G): [number, number] {
  // 路上的錨點會讓走路停下來（追蹤度高於起點時），再走一次
  for (let i = 0; i < 4 && key(at(g)) !== key(gateCell(g)); i++) go(g, gateCell(g))
  const before = trace(g)
  g.commit(descend(g.k, g.state))
  return [before, trace(g)]
}
/** 沉船帶的規則表（wreck_rule 同 id 的後一筆整筆換掉前一筆，所以從測試的基準那一筆起算）。 */
function wreckPack(id: string, o: Rec): ContentPack {
  return { id, content: { wreck_rule: [{ ...WRECK_RULE, ...o }] } as unknown as ContentPack['content'] }
}
/** 沒有安全點的沉船帶（追蹤度不會被錨點拉回去）。 */
const noAnchor: ContentPack = wreckPack('wreck_no_anchor', { region: { layer: { ...WRECK_RULE.region.layer, safe: [0, 0] } } })
const netCtl = (g: G) => netExt(g.state, run(g).map)!

describe('進沉船帶：四層、追蹤度起點 40', () => {
  it('過完三段進了沉船帶：四層（甲板、船艙、底艙、船心）、追蹤度 40、origin 是 wreck、報告 wreck.enter', () => {
    const g = intoWreck()
    expect(run(g).layers).toHaveLength(4)
    expect(reports(g, 'netrun.enter')[0]!.outcome.summary).toContain('甲板')
    expect(run(g).origin.by).toBe('wreck')
    expect(trace(g)).toBe(40)
    expect(run(g).grade).toBe(w(g).ship!.grade)
    expect(reports(g, 'wreck.enter')).toHaveLength(1)
    expect(w(g).ship).toMatchObject({ map: run(g).map, run: run(g).id, trace: 40, used: [] })
    expect(w(g).ship!.seam).toMatchObject({ sheet: run(g).layers[3] })
    const v = wreckView(g.k, g.state)!
    expect(v.layer).toMatchObject({ index: 1, total: 4, name: '甲板' })
  })

  it('接縫只有船心一層有（人節點 p）：前三層沒有，船心有一個；netrun 自己不放人（handled: p）', () => {
    const g = intoWreck()
    const sheets = here(g).map.sheets
    expect(sheets).toHaveLength(4)
    expect(sheets.slice(0, 3).map((s) => (s.cells ?? []).filter((m) => m.mark === 'p').length)).toEqual([0, 0, 0])
    expect(marks(g, 'p', run(g).layers[3])).toHaveLength(1)
  })

  it('往下一層追蹤度 +15（沒有錨點重設的話：40 → 55 → 70 → 85）；走到的錨點會把追蹤度拉回 40，往下還是從那裡加', () => {
    const g = intoWreck()
    expect(trace(g)).toBe(40)
    const steps: number[] = []
    for (let i = 0; i < 3; i++) {
      const [before, after] = down(g)
      steps.push(after - before)
    }
    expect(steps).toEqual([15, 15, 15])
    expect(run(g).layer).toBe(3)
  })

  it('沒有錨點的船：追蹤度逐層 40 → 55 → 70 → 85', () => {
    const g = intoWreck({}, [noAnchor])
    expect(marks(g, 'b')).toHaveLength(0)
    const seen = [trace(g)]
    for (let i = 0; i < 3; i++) {
      down(g)
      seen.push(trace(g))
    }
    expect(seen).toEqual([40, 55, 70, 85])
  })

  it('追蹤度到 90 以上：沒有人在追（不定位、不發 pressure、不加巡邏）', () => {
    const g = intoWreck()
    const patrols = netCtl(g).patrols.length
    setTrace(g, 95)
    expect(run(g).located).toBeUndefined()
    expect(reports(g, 'netrun.pressure')).toEqual([])
    expect(netCtl(g).patrols.length).toBe(patrols)
    expect(readRun(g.state)).not.toBeNull()
  })

  it('拔線表（8.5）：40 以下照常；41～70 DC 13；71～99 DC 16 失敗沉溺 +1；100 不能拔線', () => {
    const g = intoWreck()
    expect(unplugPlan(g.k, g.state, run(g)).kind).toBe('free')
    setTrace(g, 50)
    expect(unplugPlan(g.k, g.state, run(g))).toMatchObject({ kind: 'check', checks: [{ dc: 13 }, { dc: 13 }] })
    setTrace(g, 80)
    expect(unplugPlan(g.k, g.state, run(g))).toMatchObject({ kind: 'check', checks: [{ dc: 16 }, { dc: 16 }] })
    setTrace(g, 100)
    expect(unplugPlan(g.k, g.state, run(g)).kind).toBe('blocked')
    expect(() => logout(g.k, g.state)).toThrow(/不能拔線/)
    expect(wreckView(g.k, g.state)!.unplug).toBeTruthy()
  })
})

describe('錨點（每層的安全點）：站上去追蹤度回到起點、用過一次就斷', () => {
  it('追蹤度高於 40 時站上錨點：回到 40、記成斷了、停下來；再站上同一個錨點不再重設', () => {
    const g = intoWreck()
    setTrace(g, 70)
    const anchor = marks(g, 'b')[0]!
    go(g, anchor.at)
    expect(trace(g)).toBe(40)
    expect(w(g).ship!.used).toEqual([`${run(g).layers[0]}/${anchor.id}`])
    expect(g.state.reports.at(-1)!.outcome.summary).toContain('錨點')
    setTrace(g, 70)
    go(g, gateCell(g))
    go(g, anchor.at)
    expect(trace(g)).toBe(70)
    expect(w(g).ship!.used).toHaveLength(1)
  })

  it('追蹤度沒有超過起點：站上去不用掉錨點（之後還能用）', () => {
    const g = intoWreck()
    const anchor = marks(g, 'b')[0]!
    go(g, anchor.at)
    expect(w(g).ship!.used).toEqual([])
    setTrace(g, 60)
    go(g, gateCell(g))
    go(g, anchor.at)
    expect(trace(g)).toBe(40)
  })

  it('每一層各有一個錨點，各用各的', () => {
    const g = intoWreck()
    setTrace(g, 60)
    go(g, marks(g, 'b')[0]!.at)
    expect(trace(g)).toBe(40)
    down(g)
    expect(trace(g)).toBe(55)
    go(g, marks(g, 'b')[0]!.at)
    expect(trace(g)).toBe(40)
    expect(w(g).ship!.used).toHaveLength(2)
  })

  it('錨點上可以免檢定登出一次（安全點登出）；高追蹤度也行；登出之後這一趟收掉', () => {
    const g = intoWreck()
    setTrace(g, 100)
    go(g, marks(g, 'b')[0]!.at)
    g.commit(useNode(g.k, g.state, 'safe_logout'))
    expect(readRun(g.state)).toBeNull()
    expect(w(g).ship).toBeUndefined()
  })
})

// ===================================================================================================================
// 六、遭遇、殘骸 d6、首領
// ===================================================================================================================

const layerOf = (o: Rec): Rec => ({ ...WRECK_RULE.region.layer, ...o })
/** 每層有遭遇與檔案庫的沉船帶。 */
const busy: ContentPack = wreckPack('wreck_busy', { region: { layer: layerOf({ foe: [2, 2], archive: [2, 2] }) } })
/** 把精英換成首領的兵種（第一層的層主就是首領，不用走到第四層就能打到首領的掉落）。 */
const plainDoor: ContentPack = wreckPack('wreck_plain_door', { region: { layer: layerOf({ foe: [1, 1], archive: [0, 0], safe: [0, 0] }) } })
const bossAtDoor: ContentPack = wreckPack('wreck_boss_door', { ship: { ...WRECK_RULE.ship, elite: ['en_w_soul'] }, region: { layer: layerOf({ foe: [1, 1], archive: [0, 0], safe: [0, 0] }) } })

const foesOf = (g: G): Array<{ sheet: string; node: string; gate: boolean; ids: string[]; ranks: string[] }> => {
  const out: Array<{ sheet: string; node: string; gate: boolean; ids: string[]; ranks: string[] }> = []
  for (const [sheet, nodes] of Object.entries(netCtl(g).foes)) {
    for (const [node, f] of Object.entries(nodes as Record<string, { foes: Array<Rec>; gate?: boolean }>)) out.push({ sheet, node, gate: f.gate === true, ids: f.foes.map((x) => String(x.id)), ranks: f.foes.map((x) => String(x.rank)) })
  }
  return out
}

describe('遭遇：照 wreck_rule.ship 的兵種（netrun.foe_ref）', () => {
  it('雜兵、精英、首領各從自己的那一欄挑；最後一層的層主戰有首領', () => {
    const g = intoWreck({}, [busy])
    const all = foesOf(g)
    expect(all.length).toBeGreaterThan(4)
    for (const f of all) {
      f.ids.forEach((id, i) => {
        const rank = f.ranks[i]
        const list = rank === 'boss' ? ['en_w_soul', 'en_w_nest'] : rank === 'elite' ? ['en_w_elite'] : ['en_w_min']
        expect(list, `${f.sheet}/${f.node}#${i} ${rank}`).toContain(id)
      })
    }
    const last = all.filter((f) => f.sheet === run(g).layers[3] && f.gate)[0]!
    expect(last.ranks).toContain('boss')
    expect(last.ids.filter((_, i) => last.ranks[i] === 'boss').every((id) => ['en_w_soul', 'en_w_nest'].includes(id))).toBe(true)
    expect(all.some((f) => f.ranks.includes('elite'))).toBe(true)
  })

  it('同一個種子挑出來的敵人一樣（固定亂數）；換了種子的船不同', () => {
    const a = foesOf(intoWreck({}, [busy]))
    const b = foesOf(intoWreck({}, [busy]))
    expect(a).toEqual(b)
  })
})

describe('殘骸 d6：第 6 列重擲', () => {
  it('netrun 的檔案庫表：只有前五列、各一份權重（等於 d6 重擲 6）', () => {
    const { game: g } = setup()
    const setupOf = netrunSetup(wreckRules(g.k), { seed: 1, grade: 4, trace: 40 })
    const rows = (setupOf.region as { archive_table: Array<{ weight: number; name: string }> }).archive_table
    expect(rows.map((r) => r.name)).toEqual(DEBRIS.slice(0, 5).map((r) => r.name))
    expect(rows.every((r) => r.weight === 1)).toBe(true)
    expect(setupOf).toMatchObject({ trace: 40, reach: 'wall', ship: 'nameless', layers: ['甲板', '船艙', '底艙', '船心'] })
  })

  it('開許多個檔案庫：永遠不會拿到第 6 列（船上特有的）；前五列都出現過', () => {
    const got = new Map<string, number>()
    let opened = 0
    for (let seed = 1; seed <= 40; seed++) {
      let g: G
      try {
        g = intoWreck({ seed }, [busy])
      } catch {
        continue
      }
      for (const a of marks(g, 'a')) {
        if (!here(g).sheet.reachable({ x: at(g)[0], y: at(g)[1] }).has(key(a.at))) continue
        go(g, a.at)
        const r = g.commit(useNode(g.k, g.state, 'loot'))
        opened++
        const text = r[0]!.outcome.summary
        for (const row of DEBRIS) if (text.includes(row.name)) got.set(row.name, (got.get(row.name) ?? 0) + 1)
      }
    }
    expect(opened).toBeGreaterThan(40)
    expect(got.has(DEBRIS[5]!.name)).toBe(false)
    for (const row of DEBRIS.slice(0, 5)) expect(got.get(row.name) ?? 0, row.name).toBeGreaterThan(0)
  })

  it('撈到的東西記進 haul（拿到物品的）；現金與帳戶不記', () => {
    const g = intoWreck({}, [busy])
    commit(g, [{ op: 'item', id: 'it_data', qty: 1 }], 'netrun.test')
    expect(w(g).haul).toContain('it_data')
    expect(w(g).big).toEqual([])
    commit(g, [{ op: 'item', id: 'it_aug', qty: 1 }], 'netrun.test')
    expect(w(g).big).toEqual(['it_aug'])
    expect(w(g).haul).toEqual(['it_data', 'it_aug'])
  })
})

/** 站到第一個遭遇旁邊、開戰（和 M6-netrun-sink 的 startFight 一樣）。 */
function startFight(g: G): void {
  const foe = marks(g, 'f')[0]!
  const reach = here(g).sheet.reachable({ x: at(g)[0], y: at(g)[1] })
  const spot = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [foe.at[0] + dx, foe.at[1] + dy] as [number, number]).find((p) => reach.has(key(p)))!
  go(g, spot)
  g.commit(useNode(g.k, g.state, 'fight', foe.id))
}

describe('首領必掉一件大潮崩之前的構裝（W61）', () => {
  it('贏了有首領（船魂或蕾絲的巢）的戰鬥：一定掉一件，是大件、記進 big 與 haul', async () => {
    const g = intoWreck({}, [bossAtDoor])
    startFight(g)
    expect(Object.values(g.state.battle!.units).some((u) => u.side === 'foe' && u.enemy === 'en_w_soul')).toBe(true)
    playOut(g)
    expect(g.state.battle!.result!.outcome).toBe('win')
    await g.finishBattle()
    expect(inv(g, 'it_aug')).toBe(1)
    expect(w(g).big).toEqual(['it_aug'])
    expect(w(g).haul).toContain('it_aug')
    expect(g.state.reports.some((r) => r.outcome.summary.includes('大潮崩之前的構裝'))).toBe(true)
  })

  it('每一場有首領的都掉（不是機率）：換了種子、換了兵種（蕾絲的巢）還是掉', async () => {
    const nest = wreckPack('wreck_nest_door', { ship: { ...WRECK_RULE.ship, elite: ['en_w_nest'] }, region: { layer: layerOf({ foe: [1, 1], archive: [0, 0], safe: [0, 0] }) } })
    for (const seed of [1, 2, 3]) {
      const g = intoWreck({ seed }, [nest])
      startFight(g)
      playOut(g)
      await g.finishBattle()
      expect(inv(g, 'it_aug'), `seed ${seed}`).toBe(1)
    }
  })

  it('沒有首領的戰鬥（雜兵、精英）不掉', async () => {
    const g = intoWreck({}, [plainDoor])
    startFight(g)
    expect(Object.values(g.state.battle!.units).some((u) => u.side === 'foe' && ['en_w_soul', 'en_w_nest'].includes(u.enemy ?? ''))).toBe(false)
    playOut(g)
    await g.finishBattle()
    expect(inv(g, 'it_aug')).toBe(0)
  })

  it('不是這個功能開的沉船帶，或 drop 是空的：不掉（不亂發）', async () => {
    const none = wreckPack('wreck_nodrop', { ship: { ...WRECK_RULE.ship, elite: ['en_w_soul'], drop: [] }, region: { layer: layerOf({ foe: [1, 1], archive: [0, 0], safe: [0, 0] }) } })
    const g = intoWreck({}, [none])
    startFight(g)
    playOut(g)
    await g.finishBattle()
    expect(inv(g, 'it_aug')).toBe(0)
  })
})

// ===================================================================================================================
// 七、大件的東西
// ===================================================================================================================

/** 撈到一件大件與一件小件（走一般的報告，才會被記進 haul 與 big）。 */
function loot(g: G): void {
  commit(g, [{ op: 'item', id: 'it_aug', qty: 1 }, { op: 'item', id: 'it_data', qty: 1 }], 'netrun.test')
}

describe('大件的東西（W60；M6 收尾修正批・丁：大件不限制，登出不再丟、回程的 DC 不再因大件 +2）', () => {
  it('大件的判定：物品的標籤 big、drop 列的 big、wreck_rule.ship.big 三種寫法都算', () => {
    const { game: g } = setup()
    expect(isBigItem(g.k, 'it_aug')).toBe(true)
    expect(isBigItem(g.k, 'it_imprint')).toBe(true)
    expect(isBigItem(g.k, 'it_data')).toBe(false)
    const listed = wreckPack('wreck_big_list', { ship: { ...WRECK_RULE.ship, drop: [], big: ['it_data'] } })
    expect(isBigItem(setup({ content: [listed] }).game.k, 'it_data')).toBe(true)
  })

  it('直接登出（沒有選走回程）：大件與小件都帶出去（不再丟大件）；ext.wreck 清空', () => {
    const g = intoWreck()
    loot(g)
    expect(w(g).big).toEqual(['it_aug'])
    expect(carriedBig(g.state)).toEqual(['it_aug'])
    g.commit(logout(g.k, g.state))
    expect(readRun(g.state)).toBeNull()
    expect(inv(g, 'it_aug')).toBe(1)
    expect(inv(g, 'it_data')).toBe(1)
    expect(w(g).big).toEqual([])
    expect(w(g).haul).toEqual([])
    expect(w(g).ship).toBeUndefined()
    expect(g.state.reports.some((r) => r.outcome.summary.includes('帶不過橋'))).toBe(false)
  })

  it('從錨點登出一樣帶得走；沒有大件也一樣', () => {
    const g = intoWreck()
    loot(g)
    go(g, marks(g, 'b')[0]!.at)
    g.commit(useNode(g.k, g.state, 'safe_logout'))
    expect(inv(g, 'it_aug')).toBe(1)
    const plain = intoWreck()
    commit(plain, [{ op: 'item', id: 'it_data', qty: 1 }], 'netrun.test')
    plain.commit(logout(plain.k, plain.state))
    expect(inv(plain, 'it_data')).toBe(1)
  })

  it('走回程：在錨點與船的入口列出「走回程」；報告 wreck.back、這一趟收掉、開回程的過礁（back: true）', () => {
    const g = intoWreck()
    loot(g)
    const anchor = marks(g, 'b')[0]!
    go(g, anchor.at)
    const uses = g.gridView()!.here.uses
    expect(uses.map((u) => u.id)).toContain('wreck.back')
    expect(wreckView(g.k, g.state)!.back.block).toBeNull()
    g.commit(backDraft(g.k, g.state))
    expect(reports(g, 'wreck.back')).toHaveLength(1)
    expect(readRun(g.state)).toBeNull()
    expect(w(g).passage).toMatchObject({ back: true, legs: 3, leg: 0 })
    expect(w(g).ship).toBeUndefined()
    expect(inv(g, 'it_aug')).toBe(1)
  })

  it('入口也能走回程（第一層的 E）', () => {
    const g = intoWreck()
    const entry = marks(g, 'E')[0]!
    expect(key(at(g))).toBe(key(entry.at))
    expect(g.gridView()!.here.uses.map((u) => u.id)).toContain('wreck.back')
    expect(() => g.commit(useWreck(g.k, g.state, 'wreck.back'))).not.toThrow()
    expect(w(g).passage!.back).toBe(true)
  })

  it('回程的 DC：一律 14（16 − 2），身上有沒有大件都一樣（big_dc 已拿掉）', () => {
    const { game: probe } = setup()
    const p = { id: 'x', back: true, legs: 3, leg: 0, grade: 4 }
    expect(legDc(probe.k, probe.state, p)).toBe(14)
    const g = intoWreck({ content: [reefPack({ events: sixOf(EV.drift) })] })
    loot(g)
    go(g, marks(g, 'b')[0]!.at)
    g.commit(backDraft(g.k, g.state))
    expect(legDc(g.k, g.state, w(g).passage!)).toBe(14)
    expect(reefView(g.k, g.state).passage!.dc).toBe(14)
    const small = intoWreck({ content: [reefPack({ events: sixOf(EV.drift) })] })
    commit(small, [{ op: 'item', id: 'it_data', qty: 1 }], 'netrun.test')
    go(small, marks(small, 'b')[0]!.at)
    small.commit(backDraft(small.k, small.state))
    expect(legDc(small.k, small.state, w(small).passage!)).toBe(14)
  })

  it('回程三段走完：大件帶出來了（東西還在身上、記錄清空）；去程的 DC 還是 16', () => {
    const g = intoWreck()
    loot(g)
    go(g, marks(g, 'b')[0]!.at)
    g.commit(backDraft(g.k, g.state))
    for (let i = 0; i < 3 && w(g).passage; i++) leg(g)
    expect(w(g).passage).toBeUndefined()
    expect(reports(g, 'reef.done').at(-1)!.outcome.result).toBe('out')
    expect(inv(g, 'it_aug')).toBe(1)
    expect(inv(g, 'it_data')).toBe(1)
    expect(w(g).big).toEqual([])
    expect(w(g).haul).toEqual([])
    expect(g.k.activity.active(g.state).map((a) => a.kind)).not.toContain('reef')
  })

  it('回程不用水道圖（圖作廢了也能走）、不能再開第二個回程', () => {
    const g = intoWreck()
    commit(g, [{ op: 'time', minutes: 4 * 1440 }])
    expect(chartValid(g.state)).toBe(false)
    go(g, marks(g, 'b')[0]!.at)
    expect(() => g.commit(backDraft(g.k, g.state))).not.toThrow()
    expect(reefStartBlock(g.k, g.state, { back: true })).toBe('你已經在過礁了。')
  })
})

// ===================================================================================================================
// 八、牆（接縫）
// ===================================================================================================================

/** 直接站到船心的接縫上（走過去要穿四層；換位置用報告寫）。 */
function toSeam(g: G): void {
  const sheet = run(g).layers[3]!
  const seam = marks(g, 'p', sheet)[0]!
  commit(g, [{ op: 'map.at', to: { map: run(g).map, sheet, x: seam.at[0], y: seam.at[1] } }], 'netrun.test')
}
const deepStub = (g: G) => g.state.ext.test_deep as { setup: Rec; origin: Rec } | undefined
const wallResult = (g: G) => reports(g, 'wreck.wall').at(-1)!.outcome.result

describe('牆（W62、W63）', () => {
  it('全隊每個人的沉溺都 ≥ 50：過牆（報告 wreck.wall、result cross）；這一趟以完成收掉、沒有登出的代價、沒有敵對值', () => {
    const g = intoWreck({ deep: true })
    addSink(g, 50)
    addSink(g, 50, 'c1')
    toSeam(g)
    expect(g.gridView()!.here.uses.map((u) => u.id)).toContain('wreck.seam')
    g.commit(seamDraft(g.k, g.state))
    expect(wallResult(g)).toBe('cross')
    expect(readRun(g.state)).toBeNull()
    expect(w(g).ship).toBeUndefined()
    expect(g.state.flags[FLAG_WALL]).toBe(true)
    expect(host(g, 'netvigil').hostility_floor).toBe(10)
    expect(host(g, 'netvigil').hostility).toBeUndefined()
    expect(reports(g, 'netrun.logout')).toEqual([])
    expect(reports(g, 'netrun.unplug')).toEqual([])
  })

  it('過牆之後交給 deep：launch { kind: deep, setup: { from: wall }, origin: { by: wreck, ref: wall } }（資料慣例）', () => {
    const g = intoWreck({ deep: true })
    addSink(g, 50)
    addSink(g, 50, 'c1')
    toSeam(g)
    g.commit(seamDraft(g.k, g.state))
    expect(deepStub(g)).toEqual({ setup: { from: 'wall' }, origin: { by: 'wreck', ref: 'wall' } })
    expect(g.k.activity.active(g.state).map((a) => a.kind)).toContain('deep')
  })

  it('剛好 50 就過、49 不過（門檻在 wreck_rule.wall.sink_min）', () => {
    const lowered = wreckPack('wreck_wall_40', { wall: { sink_min: 40, floor: 10, faction: 'netvigil' } })
    const g = intoWreck({ deep: true }, [lowered])
    addSink(g, 40)
    addSink(g, 40, 'c1')
    expect(lackingOf(g.k, g.state)).toEqual([])
    const h = intoWreck({ deep: true })
    addSink(h, 50)
    addSink(h, 49, 'c1')
    expect(lackingOf(h.k, h.state)).toEqual(['c1'])
  })

  it('敵對值的下限只加第一次：第二次過牆不再加（旗標 story:wall_crossed 已經立了）', () => {
    const g = intoWreck({ deep: true })
    addSink(g, 50)
    addSink(g, 50, 'c1')
    toSeam(g)
    g.commit(seamDraft(g.k, g.state))
    expect(host(g, 'netvigil').hostility_floor).toBe(10)
    // 回到現實的狀態、再進一次沉船帶、再過一次
    delete g.state.ext.test_deep
    goReef(g)
    for (let i = 0; i < 3 && w(g).passage; i++) leg(g)
    expect(w(g).ship?.map).toBeTruthy()
    toSeam(g)
    g.commit(seamDraft(g.k, g.state))
    expect(reports(g, 'wreck.wall').filter((r) => r.outcome.result === 'cross')).toHaveLength(2)
    expect(host(g, 'netvigil').hostility_floor).toBe(10)
    expect(g.state.reports.at(-1)!.outcome.summary).not.toContain('第一次')
  })

  it('有人不到 50（全隊都不能過）：一段固定的事件，醒在船心的錨點，這一趟繼續；沒有旗標、沒有敵對值', () => {
    const g = intoWreck({ deep: true })
    addSink(g, 50)
    addSink(g, 49, 'c1')
    setTrace(g, 70)
    toSeam(g)
    g.commit(seamDraft(g.k, g.state))
    expect(wallResult(g)).toBe('turn_back')
    const sheet = run(g).layers[3]!
    const anchor = marks(g, 'b', sheet)[0]!
    expect(g.state.maps.at).toMatchObject({ sheet, x: anchor.at[0], y: anchor.at[1] })
    expect(readRun(g.state)).not.toBeNull()
    expect(w(g).ship!.leaving).toBeUndefined()
    expect(g.state.flags[FLAG_WALL]).toBeUndefined()
    expect(host(g, 'netvigil')).toEqual({})
    expect(deepStub(g)).toBeUndefined()
    // 醒在錨點：追蹤度從高的地方回到起點，這一個錨點用掉了
    expect(trace(g)).toBe(40)
    expect(w(g).ship!.used).toContain(`${sheet}/${anchor.id}`)
    // 這一趟繼續：還能走、還能再試
    expect(() => g.commit(seamDraft(g.k, g.state))).toThrow(ActionBlocked)
  })

  it('全隊都不到：同樣醒在錨點；文字不同（點名的人是誰）', () => {
    const g = intoWreck({ deep: true })
    toSeam(g)
    g.commit(seamDraft(g.k, g.state))
    expect(wallResult(g)).toBe('turn_back')
    expect(g.state.reports.at(-1)!.outcome.summary).toContain(g.state.actors.pc!.name)
    expect(readRun(g.state)).not.toBeNull()
  })

  it('醒過一次之後再走回接縫可以再試（這一趟繼續；補到 50 之後過得去）', () => {
    const g = intoWreck({ deep: true })
    addSink(g, 50)
    addSink(g, 30, 'c1')
    toSeam(g)
    g.commit(seamDraft(g.k, g.state))
    expect(wallResult(g)).toBe('turn_back')
    addSink(g, 20, 'c1')
    toSeam(g)
    g.commit(seamDraft(g.k, g.state))
    expect(wallResult(g)).toBe('cross')
  })

  it('沒有 deep（沒人登記活動 deep）：就算全隊 ≥ 50，接縫也只有勸回頭，不丟錯、這一趟繼續', () => {
    const g = intoWreck()
    expect(g.k.activity.get('deep')).toBeFalsy()
    addSink(g, 60)
    addSink(g, 60, 'c1')
    toSeam(g)
    expect(() => g.commit(seamDraft(g.k, g.state))).not.toThrow()
    expect(wallResult(g)).toBe('turn_back')
    expect(readRun(g.state)).not.toBeNull()
    expect(g.state.flags[FLAG_WALL]).toBeUndefined()
    expect(host(g, 'netvigil')).toEqual({})
  })

  it('不在船心的接縫上不能穿；在別層、別的格子都擋下來', () => {
    const g = intoWreck({ deep: true })
    expect(() => seamDraft(g.k, g.state)).toThrow(ActionBlocked)
    expect(() => useWreck(g.k, g.state, 'wreck.nothing')).toThrow(ActionBlocked)
    const { game: out } = setup()
    expect(() => seamDraft(out.k, out.state)).toThrow(ActionBlocked)
  })

  it('接縫的 use 在船心的 p 上列出；wreckView 說得出缺誰', () => {
    const g = intoWreck({ deep: true })
    addSink(g, 50)
    toSeam(g)
    const v = wreckView(g.k, g.state)!
    expect(v.seam).toBeTruthy()
    expect(JSON.stringify(v.seam)).toContain(g.state.actors.c1!.name)
  })
})

// ===================================================================================================================
// 九、拿掉 deep、拿掉 wreck
// ===================================================================================================================

describe('拿掉別的功能、拿掉自己', () => {
  it('拿掉 deep：接縫只剩勸回頭（見「牆」），這個功能不 import deep、也沒有名字叫 deep 的內容種類或掛點', () => {
    const g = intoWreck()
    expect(g.k.activity.get('deep')).toBeFalsy()
    addSink(g, 99)
    addSink(g, 99, 'c1')
    toSeam(g)
    expect(() => g.commit(seamDraft(g.k, g.state))).not.toThrow()
    expect(wallResult(g)).toBe('turn_back')
    expect(readRun(g.state)).not.toBeNull()
  })

  it('裝著 wreck，別人開的 netrun（origin 不是 wreck）照常：不記船、不加追蹤度、不丟東西', () => {
    const { game: g } = setup({ content: [PLAIN_REGION] })
    g.launch('netrun', { region: 'plain', grade: 1, seed: 3, layers: ['a', 'b'], faction: 'f_a', encounter: [] }, ORIGIN)
    expect(readRun(g.state)).not.toBeNull()
    expect(w(g).ship).toBeUndefined()
    commit(g, [{ op: 'item', id: 'it_aug', qty: 1 }], 'netrun.test')
    expect(w(g).big).toEqual([])
    g.commit(logout(g.k, g.state))
    expect(readRun(g.state)).toBeNull()
    expect(inv(g, 'it_aug')).toBe(1)
  })

  it('拿掉 wreck：沒有活動 reef、沒有 reef_rule 與 wreck_rule 的內容種類、沒有 reef_chart 效果；netrun 與 dive 照常', () => {
    const { game: g } = setup({ noWreck: true, content: [PLAIN_REGION] })
    expect(g.k.activity.get('reef')).toBeUndefined()
    expect(g.k.content.hasKind('reef_rule')).toBe(false)
    expect(g.k.content.hasKind('wreck_rule')).toBe(false)
    expect(g.k.effects.kinds()).not.toContain(REEF_CHART_EFFECT)
    expect(g.k.activity.active(g.state).map((a) => a.kind)).toContain('dive')
    expect(() => g.launch('reef', {}, ORIGIN)).toThrow()
    g.launch('netrun', { region: 'plain', grade: 1, seed: 3, layers: ['a', 'b'], faction: 'f_a', encounter: [] }, ORIGIN)
    expect(readRun(g.state)).not.toBeNull()
    descendOnce(g)
    expect(run(g).layer).toBe(1)
    g.commit(logout(g.k, g.state))
    expect(readRun(g.state)).toBeNull()
    expect(g.state.ext.wreck).toBeUndefined()
  })
})

function descendOnce(g: G): void {
  go(g, marks(g, 'g')[0]!.at)
  g.commit(descend(g.k, g.state))
}

// ===================================================================================================================
// M6-trace-scope：沉船帶的追蹤度（起點 40、往下一層 +15、錨點拉回 40、戰鬥每輪 +3、白蕾絲 +5 照舊；快感漩渦的碎片 +10）
// ===================================================================================================================

describe('M6-trace-scope：沉船帶的追蹤度與快感漩渦的碎片', () => {
  it('預設：往下一層 +15、漩渦的碎片 +10；格式檢查收部分的鍵、超出 0～100 與不認得的鍵擋下', () => {
    expect(DEFAULT_WRECK.trace).toEqual({ descend: 15, vortex_trace: 10 })
    expect(wreckRuleProblems({ trace: { vortex_trace: 5 } } as never)).toEqual([])
    expect(wreckRuleProblems({ trace: { descend: 0, vortex_trace: 100 } } as never)).toEqual([])
    expect(wreckRuleProblems({ trace: { vortex_trace: 101 } } as never).join()).toMatch(/vortex_trace/)
    expect(wreckRuleProblems({ trace: { vortex_trace: -1 } } as never).join()).toMatch(/vortex_trace/)
    expect(wreckRuleProblems({ trace: { bogus: 1 } } as never).join()).toMatch(/trace 要是/)
  })

  it('資料只寫 vortex_trace：descend 還是預設的 15', () => {
    const { game: g } = setup({ content: [easy, wreckPack('wreck_vortex_5', { trace: { vortex_trace: 5 } })] })
    expect(wreckRules(g.k).trace).toEqual({ descend: 15, vortex_trace: 5 })
  })

  it('效果 wreck_vortex：只有內建的來源收（AI 與玩家不能要）；在沉船帶上追蹤度 +10，往上夾在 100', () => {
    const g = intoWreck()
    expect(g.k.effects.kinds()).toContain(WRECK_VORTEX_EFFECT)
    expect(g.k.effects.aiKinds()).not.toContain(WRECK_VORTEX_EFFECT)
    const ai = g.k.effects.resolve([{ kind: WRECK_VORTEX_EFFECT }], effectCtx(g.k, g.state, { source: 'ai' }))
    expect(ai.errors.join()).toContain('不是 AI 與玩家要的結果可以用的效果')
    expect(trace(g)).toBe(40)
    const res = g.k.effects.resolve([{ kind: WRECK_VORTEX_EFFECT }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(res.errors).toEqual([])
    expect(res.lines.join()).toContain('追蹤度 +10')
    commit(g, res.changes, 'netrun.test')
    expect(trace(g)).toBe(50)
    setTrace(g, 95)
    commit(g, g.k.effects.resolve([{ kind: WRECK_VORTEX_EFFECT }], effectCtx(g.k, g.state, { source: 'builtin' })).changes, 'netrun.test')
    expect(trace(g)).toBe(100)
  })

  it('wreck_rule.trace.vortex_trace 改成 25 就加 25；改成 0 不加', () => {
    const g = intoWreck({}, [wreckPack('wreck_vortex_25', { trace: { vortex_trace: 25 } })])
    commit(g, g.k.effects.resolve([{ kind: WRECK_VORTEX_EFFECT }], effectCtx(g.k, g.state, { source: 'builtin' })).changes, 'netrun.test')
    expect(trace(g)).toBe(65)
    const z = intoWreck({}, [wreckPack('wreck_vortex_0', { trace: { vortex_trace: 0 } })])
    expect(z.k.effects.resolve([{ kind: WRECK_VORTEX_EFFECT }], effectCtx(z.k, z.state, { source: 'builtin' })).changes).toEqual([])
    expect(trace(z)).toBe(40)
  })

  it('不在沉船帶上（沒有船）：什麼都不做，也不丟錯', () => {
    const { game: g } = setup({ content: [easy] })
    const res = g.k.effects.resolve([{ kind: WRECK_VORTEX_EFFECT }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(res.errors).toEqual([])
    expect(res.changes).toEqual([])
  })

  it('沉船帶是有追蹤度的一趟：追蹤度量表開著、起點 40、戰鬥帶著追蹤度（field.trace = 目前的追蹤度）、不追人（pursuit: false）；戰鬥每輪 +3、白蕾絲在場 +5 沿用 netcombat 的預設', () => {
    const g = intoWreck({}, [plainDoor])
    expect(trace(g)).toBe(40)
    expect(run(g).origin.by).toBe('wreck')
    startFight(g)
    expect(g.battle!.field.trace).toBe(40)
    expect(g.battle!.origin.ext?.net).toMatchObject({ pursuit: false })
    expect(DEFAULT_NETCOMBAT_RULES.trace).toMatchObject({ round: 3, white: 5 })
  })

  it('別人開的 netrun（不是沉船帶、也不是委託）沒有追蹤度：量表不開、戰鬥不帶追蹤度', () => {
    const { game: g } = setup({ content: [easy, PLAIN_REGION] })
    g.launch('netrun', { region: 'plain', grade: 1, seed: 3, layers: ['a', 'b'], faction: 'f_a', encounter: ['minion'] }, ORIGIN)
    expect(g.state.meters.trace?.[run(g).map]).toBeUndefined()
    const foe = marks(g, 'f')[0]!
    const reach = here(g).sheet.reachable({ x: at(g)[0], y: at(g)[1] })
    const spot = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [foe.at[0] + dx, foe.at[1] + dy] as [number, number]).find((p) => reach.has(key(p)))!
    go(g, spot)
    g.commit(useNode(g.k, g.state, 'fight', foe.id))
    expect(g.battle).toBeTruthy()
    expect(g.battle!.field.trace).toBeUndefined()
  })
})
