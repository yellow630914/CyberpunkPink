// 白箱（M6 收尾・丙）：features/wreck 沒走到的退路（dev/work/M6-plan.md「M6-reef-wreck 留 (e)：回程戰敗 abortPassage、定位或倒下丟大件——收尾白箱補」）。
// 規格：docs/systems/CYBERSPACE.md 8.4 節（「最後一段的事若是打一場，打贏才收尾；打輸（戰敗被接受）整趟作廢，大件丟掉」、帶貨回來）、
//       8.5 節（大件：直接登出、拔線、被定位、倒下時當場丟掉，只有走回程才帶得出去）；dev/adr/0021 W60。
// 假資料與輔助函式照抄 tests/features/M6-reef-wreck.test.ts（驗收測試的檔不匯出），另加：defeat 功能（沒有戰敗事件時當場接受）、WEAK（打輸用）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Origin } from '../../src'
import { gridHere } from '../../src'
import { characterFeature } from '../../src/features/character'
import { defeatFeature } from '../../src/features/defeat'
import { diveFeature } from '../../src/features/dive'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { netrunFeature, readRun, useNode } from '../../src/features/netrun'
import {
  BIG_TAG, backDraft, buyDraft, carriedBig, legDraft, 
  readWreck, reefStartBlock, wreckFeature,
} from '../../src/features/wreck'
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
  // 白箱加的：敵人有一件攻擊構裝（打輸的測試要被打倒）
  constructs: [{ id: 'zap', class: 'smg', type: 'neural', ram: 1 }],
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
    // 白箱加的：一筆預設的戰敗事件（打輸之後有等著接受的戰敗；沒有裝事件視窗，直接接受）
    defeat_event: [{ id: 'df_wb', name: 'df_wb', kind: 'generic', factions: [], fails_commission: true, default: true, versions: { default: { text: '倒下了。', stages: [{ options: [{ id: 'o1', text: '繼續。', outcomes: { any: [] } }] }] } } }],
    weapon_class: [{ id: 'smg', name: '衝鋒槍', dice: 3, type: 'physical', range: [2, 5], mag: 3, cover_mult: 0.5, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }],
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

/** 白箱加的：WEAK.on 時我方的攻擊幾乎打不到（用來打輸）。 */
const WEAK = { on: false }
const COMBAT: Feature = {
  id: 'wreck_test_combat',
  install(k) {
    // 白箱加的：WEAK.on 時隊伍的感載上限壓到很低（被打一下就倒）
    k.stats.addStatProvider('load_cap', 'wreck_test_combat', () => (WEAK.on ? [{ label: '測試的虛弱', value: -200, source: 'test' }] : []))
    k.battle.loadout('wreck_test_combat', (_s, _a, mode) => (mode === 'net' ? { weapons: [WEAK.on ? netWeapon(1, 1) : netWeapon(40, 14)] } : undefined))
  },
}

const FEATURES = [characterFeature, enemiesFeature, exploreFeature, netrunFeature, diveFeature, defeatFeature, wreckFeature, TEST_NET_COMBAT, STUBS, COMBAT]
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
const w = (g: G) => readWreck(g.state)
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

const reefPack = (o: Rec): ContentPack => ({ id: 'wreck_test_reef', content: { reef_rule: [reefRule(o)] } as unknown as ContentPack['content'] })
/** 過礁的檢定一定過（DC 0；自然 1 例外，所以 seedWhere 找過的）、一定不過（DC 40；自然 20 例外）。 */
const easy = reefPack({ reach: { wall: { dc: 0 } }, events: sixOf(EV.drift) })
const hard = (ev: EvKey, more: Rec = {}): ContentPack => reefPack({ reach: { wall: { dc: 40 } }, events: sixOf(EV[ev]), ...more })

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
/** 沉船帶的規則表（wreck_rule 同 id 的後一筆整筆換掉前一筆，所以從測試的基準那一筆起算）。 */
function wreckPack(id: string, o: Rec): ContentPack {
  return { id, content: { wreck_rule: [{ ...WRECK_RULE, ...o }] } as unknown as ContentPack['content'] }
}

// ===================================================================================================================
// 白箱補的
// ===================================================================================================================

import { acceptDefeat, defeatOf } from '../../src/features/defeat'
import { onFightEnd } from '../../src/features/wreck/reef'
import { netrunEnd } from '../../src/features/wreck/ship'

/** 站到第一個遭遇旁邊、開戰（同 M6-reef-wreck 的 startFight）。 */
function startFight(g: G): void {
  const foe = marks(g, 'f')[0]!
  const reach = here(g).sheet.reachable({ x: at(g)[0], y: at(g)[1] })
  const spot = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const).map(([dx, dy]) => [foe.at[0] + dx, foe.at[1] + dy] as [number, number]).find((p) => reach.has(key(p)))!
  go(g, spot)
  g.commit(useNode(g.k, g.state, 'fight', foe.id))
}
/** 每層一個遭遇的沉船帶。 */
const oneFoe: ContentPack = wreckPack('wb_one_foe', { region: { layer: { ...WRECK_RULE.region.layer, foe: [1, 1] } } })
/** 撈到一件大件與一件小件（走一般的報告，才會被記進 haul 與 big）。 */
const loot = (g: G): void => { commit(g, [{ op: 'item', id: 'it_aug', qty: 1 }, { op: 'item', id: 'it_data', qty: 1 }], 'netrun.test') }
/** 我方打不動的時候開戰（裝備在開戰時帶進去，所以要在開戰之前切）。 */
function weak<T>(fn: () => T): T {
  WEAK.on = true
  try { return fn() } finally { WEAK.on = false }
}
/** 打輸這一場：打到分出結果；沒有戰敗事件時 defeat 當場接受，還有等著的就接受。 */
async function lose(g: G): Promise<void> {
  {
    playOut(g)
    expect(g.state.battle!.result!.outcome).not.toBe('win')
    await g.finishBattle()
    if (defeatOf(g.state)) g.commit(acceptDefeat(g.k, g.state))
  }
}
const allLines = (g: G): string => g.state.reports.map((r) => `${r.outcome.summary}｜${((r as { narration?: { results?: string[] } }).narration?.results ?? []).join('｜')}｜${r.timeline.map((t) => t.text).join('｜')}`).join('\n')

describe('CYBERSPACE 8.4：過礁的一場打輸（戰敗被接受），整趟作廢（abortPassage；大件不再丟：M6 收尾修正批・丁）', () => {
  it('去程打輸：過礁收掉（活動 reef 不在了）、這一趟的 haul／big 清空、文字說「這一趟過礁作廢」；身上原有的大件不動（不是這一趟撈的）', async () => {
    const content = [hard('ghost')]
    const seed = seedWhere((g) => { buy(g); goReef(g); leg(g); return !!g.state.battle }, { content })
    const { game: g } = setup({ seed, cash: 3000, content })
    commit(g, [{ op: 'item', id: 'it_imprint', qty: 1 }])
    buy(g)
    goReef(g)
    weak(() => leg(g))
    expect(g.state.battle).toBeTruthy()
    await lose(g)
    expect(g.state.battle).toBeFalsy()
    expect(w(g).passage).toBeUndefined()
    expect(g.k.activity.active(g.state).map((a) => a.kind)).not.toContain('reef')
    expect(allLines(g)).toContain('倒在了水道裡：這一趟過礁作廢')
    expect(allLines(g)).not.toContain('大件的東西帶不過橋，丟在水裡了')
    expect(inv(g, 'it_imprint')).toBe(1)
    expect(w(g).ship).toBeUndefined()
  })

  it('回程打輸：身上這一趟撈到的東西（大件小件）都留著；big／haul 清空；文字說「這一趟回程作廢」，不再說大件丟在水裡', async () => {
    // 去程與回程都只有一段、DC 40（幾乎一定沒過）、事件是「遺魂」（只有打一場）：去程打贏進船、撈東西、走回程、回程那一場打輸
    const content = [hard('ghost', { reach: { wall: { dc: 40, legs: 1 } } })]
    const play = async (g: G): Promise<boolean> => {
      buy(g); goReef(g); leg(g)
      if (!g.state.battle) return false
      playOut(g)
      if (g.state.battle!.result!.outcome !== 'win') return false
      await g.finishBattle()
      if (!w(g).ship) return false
      loot(g)
      go(g, marks(g, 'b')[0]!.at)
      g.commit(backDraft(g.k, g.state))
      weak(() => leg(g))
      return !!g.state.battle && w(g).passage?.back === true
    }
    let g: G | null = null
    for (let seed = 1; seed < 40 && !g; seed++) {
      const cand = setup({ seed, cash: 3000, content }).game
      try { if (await play(cand)) g = cand } catch { /* 這個種子走不成，換下一個 */ }
    }
    expect(g, '找不到回程開打的種子').toBeTruthy()
    const game = g!
    expect(carriedBig(game.state)).toEqual(['it_aug'])
    await lose(game)
    expect(w(game).passage).toBeUndefined()
    expect(inv(game, 'it_aug')).toBe(1)
    expect(inv(game, 'it_data')).toBe(1)
    expect(w(game).big).toEqual([])
    expect(w(game).haul).toEqual([])
    expect(allLines(game)).toContain('這一趟回程作廢')
    expect(allLines(game)).not.toContain('帶不過橋')
  })

  it('別人開的戰鬥（origin 不是 wreck／reef）、或沒有在過礁：onFightEnd 不理', () => {
    const { game: g } = setup({ cash: 3000 })
    expect(onFightEnd(g.k, g.state, 'defeat', { by: 'wreck', ref: 'reef' }, 'accept')).toBeUndefined()
    buy(g)
    goReef(g)
    expect(onFightEnd(g.k, g.state, 'defeat', { by: 'combat' }, 'accept')).toBeUndefined()
    expect(onFightEnd(g.k, g.state, 'defeat', { by: 'wreck', ref: 'nameless' }, 'accept')).toBeUndefined()
    // 不是最後一段的那一場打贏：照樣不收尾（這一段的事處理完就過去，不在這裡）
    expect(onFightEnd(g.k, g.state, 'battle', { by: 'wreck', ref: 'reef' }, 'win')).toBeUndefined()
    // 逃走、平手之類：不收尾也不作廢
    expect(onFightEnd(g.k, g.state, 'battle', { by: 'wreck', ref: 'reef' }, 'fled')).toBeUndefined()
  })
})

describe('CYBERSPACE 8.5「大件不限制」（使用者 2026-12-04 裁決，取消 W60 的登出丟大件）', () => {
  it('沉船帶裡打輸倒下：撈到的大件與小件都帶得出去（不再有 netrun.close 的丟大件）；這一趟的帳清掉', async () => {
    const g = intoWreck({}, [oneFoe])
    loot(g)
    weak(() => startFight(g))
    await lose(g)
    expect(readRun(g.state)).toBeNull()
    expect(inv(g, 'it_aug')).toBe(1)
    expect(inv(g, 'it_data')).toBe(1)
    expect(g.state.inventory.every((s) => s.qty > 0)).toBe(true)
    expect(w(g).ship).toBeUndefined()
    expect(w(g).big).toEqual([])
    expect(allLines(g)).not.toContain('帶不過橋')
  })

  it('carriedBig：記著的大件比身上有的多（中途賣掉、用掉）時，只算身上還有的', () => {
    const g = intoWreck()
    commit(g, [{ op: 'item', id: 'it_aug', qty: 1 }], 'netrun.test')
    commit(g, [{ op: 'ext', key: 'wreck', value: { ...(JSON.parse(JSON.stringify(g.state.ext.wreck)) as Rec), big: ['it_aug', 'it_aug', 'it_imprint'] } }])
    expect(carriedBig(g.state)).toEqual(['it_aug'])
  })

  it('netrunEnd：戰敗被接受但不是這一趟沉船帶的戰鬥（origin.ext.net.run 對不上）不清帳；對得上才清', () => {
    const g = intoWreck()
    loot(g)
    const ship = w(g).ship!
    expect(netrunEnd(g.k, g.state, 'defeat', { by: 'combat', ext: { net: { run: 'other_run' } } }, 'accept')).toBeUndefined()
    expect(netrunEnd(g.k, g.state, 'defeat', { by: 'combat' }, 'accept')).toBeUndefined()
    const r = netrunEnd(g.k, g.state, 'defeat', { by: 'combat', ext: { net: { run: ship.run } } }, 'accept')!
    expect(r.changes).toHaveLength(1)
    const v = (r.changes![0] as unknown as { value: Rec }).value
    expect(v.ship).toBeUndefined()
    expect(v.big).toEqual([])
    // 別人開的 netrun 收掉：沒有船的帳就不理
    const { game: plain } = setup()
    expect(netrunEnd(plain.k, plain.state, 'netrun', { by: 'core' }, 'done')).toBeUndefined()
  })
})

describe('0lc-C 3 過礁最後一段的戰鬥中拔線：這一趟中止，不卡死', () => {
  /** 一段、DC 40（幾乎一定沒過）、事件「遺魂」（只有打一場）：擲一段就開打，passage.fin 掛上。 */
  const fightLeg = (): G => {
    const content = [hard('ghost', { reach: { wall: { dc: 40, legs: 1 } } })]
    const seed = seedWhere((g) => { buy(g); goReef(g); leg(g); return !!g.state.battle && w(g).passage?.fin === true }, { content })
    const { game: g } = setup({ seed, cash: 1000, content })
    buy(g)
    goReef(g)
    leg(g)
    return g
  }
  it('4289 全隊拔線（outcome jack_out）：過礁收掉（活動 reef 不在了）、人還在潛入裡；能重新開過礁、也登得出；不卡「先把戰鬥打完」', async () => {
    const g = fightLeg()
    expect(g.state.battle).toBeTruthy()
    expect(w(g).passage?.fin).toBe(true)
    // 全隊拔線：戰場的 leave 把結果定成 jack_out（這裡的測試戰鬥沒有拔線行動，直接把結果定下）
    g.state.battle!.result = { outcome: 'jack_out', text: '全隊拔線離開了。' }
    await g.finishBattle()
    expect(g.state.battle).toBeFalsy()
    expect(w(g).passage).toBeUndefined()
    expect(g.k.activity.active(g.state).map((a) => a.kind)).not.toContain('reef')
    expect(g.k.activity.active(g.state).map((a) => a.kind)).toContain('dive')
    expect(allLines(g)).toContain('拔線退了出來：這一趟過礁中止')
    expect(w(g).ship).toBeUndefined()
    // 水道圖還在：可以重新開過礁；不再是「你已經在過礁了」
    expect(reefStartBlock(g.k, g.state)).toBeNull()
    goReef(g)
    expect(w(g).passage).toBeTruthy()
    expect(() => legDraft(g.k, g.state, { actor: 'pc', attr: 'will' })).not.toThrow()
  })
  it('4289 onFightEnd：最後一段的戰鬥 jack_out、fled 都中止；lose 不理；win 照舊收尾（不是最後一段照舊不動：上面「逃走、平手之類」那一則）', () => {
    const g = fightLeg()
    const o = { by: 'wreck', ref: 'reef' } as Origin
    expect(onFightEnd(g.k, g.state, 'battle', o, 'jack_out')?.lines?.join('')).toContain('中止')
    expect(onFightEnd(g.k, g.state, 'battle', o, 'fled')?.lines?.join('')).toContain('中止')
    expect(onFightEnd(g.k, g.state, 'battle', o, 'lose')).toBeUndefined()
    expect(onFightEnd(g.k, g.state, 'battle', o, 'win')?.lines?.join('')).toContain('三段水道走完了')
  })
})
