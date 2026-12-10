// 驗收測試：dev/work/M6-data-seams.md（cpp-architect）。M6-data-rules 匯入之後要補的程式接縫，十項各至少一條。
// 第 9、10 項（evergleamView 的 tollBlock／stayLine、歡迎回來廳每場補血）的測試在 tests/features/M6-evergleam.test.ts（用那裡的測試世界）。
// 內容除了第 1、3、8 項是直接看 engine/data 的結果，其餘都是測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import * as DATA from '../../data'
import { CORE_PACK } from '../../data'
import type { Change, ContentPack, Feature, Origin, Report } from '../../src'
import { ContentError, Game, createKernel } from '../../src'
import { allFeatures } from '../../src/features'
import { DEFAULT_DEEP } from '../../src/features/deep/model'
import { chooseOption, directorFeature, eventRunFeature, isWhereValue, matchesWhere, openEventOf, settleTokens, tokensOf } from '../../src/features/director'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { quickFor } from '../../src/features/gear'
import { ACT_FACE, NET_DESCEND_EFFECT, NET_LOGOUT_EFFECT, askBlock, netrunFeature, readRun } from '../../src/features/netrun'
import { DEFAULT_NPC_RULES, FIGURES, figureWeights, npcRuleProblems, npcRules } from '../../src/features/npcs'
import { DEFAULT_REEF, reefRules } from '../../src/features/wreck'
import { TEST_ACTIVITY, TEST_NET_COMBAT, makeActor, makeGame, makeNetBattleGame, makeWorldGame, netWeapon, playOut, worldFeatures, worldFor } from '../../src/testkit'

type Rec = Record<string, unknown>
/** 內容裡的一筆（有 id，其餘欄位隨便讀）。 */
type Row = Rec & { id: string }

// ===================================================================================================================
// 第 1 項：M6_PACK 併回 CORE_PACK
// ===================================================================================================================

describe('第 1 項：深海八個海域、首領、nl_poached 都在 CORE_PACK；M6_PACK 拿掉了', () => {
  it('engine/data 不再匯出 M6_PACK／DEEP_PACK；CORE_PACK 有八筆 deep_sea、npc_life 的 nl_poached、deep_rule 的首領；全部功能載得起來、引用都找得到', () => {
    expect(Object.keys(DATA)).not.toContain('M6_PACK')
    expect(Object.keys(DATA)).not.toContain('DEEP_PACK')
    expect(CORE_PACK.content.deep_sea).toHaveLength(8)
    // M6-fix-data 多了 nl_relation（裁決 10：機率 0.05、好感 60 以上，暫定）
    expect((CORE_PACK.content.npc_life ?? []).map((e) => e.id)).toEqual(['nl_poached', 'nl_relation'])
    const rule = (CORE_PACK.content.deep_rule ?? [])[0] as unknown as Rec
    expect(rule.bosses).toEqual({ whale: ['en_deep_whalefall'], vortex: ['en_deep_vortex'] })
    const g = new Game({ features: allFeatures(), content: [CORE_PACK] })
    expect(g.k.content.checkRefs()).toEqual([])
    expect(g.k.content.list('deep_sea')).toHaveLength(8)
  })

  it('testkit 的 worldFor 認「種類/id：」與「種類/id.欄位：」開頭的問題句：測試世界沒有 en_deep_*，資料的 deep_rule 與八個海域整筆濾掉（deep 的 ready 問題指得到是哪一筆）', () => {
    const features = worldFeatures()
    const pack: ContentPack = { id: 'core_deep', content: { deep_rule: CORE_PACK.content.deep_rule!, deep_sea: CORE_PACK.content.deep_sea! } }
    const { droppedEntries } = worldFor(features, pack)
    expect(droppedEntries).toContain('deep_rule/default')
    for (let i = 1; i <= 8; i++) expect(droppedEntries).toContain(`deep_sea/sea_${i}`)
    // 直接載（不經過 worldFor）：問題句是「deep_rule/default：」開頭
    const k = createKernel(features)
    for (const [kind, entries] of Object.entries(pack.content)) k.content.load(kind, entries)
    let lines: string[] = []
    try {
      for (const f of features) f.ready?.(k)
    } catch (e) {
      if (e instanceof ContentError) lines = e.problems
    }
    expect(lines.filter((l) => l.includes('bosses'))).toEqual([
      'deep_rule/default：bosses.whale 的敵人 en_deep_whalefall 不在內容裡',
      'deep_rule/default：bosses.vortex 的敵人 en_deep_vortex 不在內容裡',
    ])
  })

  it('拿掉提供 loyalty 的 roster：nl_poached 的條件沒有人登記，問題句是「npc_life/nl_poached.requires[0]…：」，整筆濾掉，其餘照載（makeWorldGame 載得起來）', () => {
    const features = worldFeatures(['roster'])
    const { droppedEntries } = worldFor(features, { id: 'core_life', content: { npc_life: CORE_PACK.content.npc_life! } })
    expect(droppedEntries).toEqual(['npc_life/nl_poached'])
    expect(() => makeWorldGame({ without: ['roster'] })).not.toThrow()
    // 有 roster 的時候照載
    expect(worldFor(worldFeatures(), { id: 'core_life', content: { npc_life: CORE_PACK.content.npc_life! } }).droppedEntries).toEqual([])
  })
})

// ===================================================================================================================
// 第 2～4 項：事件的代號 $faction、where 認布林與數字、效果 net_logout／net_descend（委託的內海段，帶追蹤度）
// ===================================================================================================================

const SKILLS = ['firearms', 'composure', 'interface', 'stealth', 'athletics'].map((id) => ({ id, name: id, desc: `${id}。`, attr: id === 'composure' ? 'resolve' : id === 'stealth' || id === 'firearms' ? 'reflex' : id === 'athletics' ? 'body' : 'intellect' }))
const lace = (id: string, faction: string): Rec => ({
  id, name: `測試${id}`, desc: '測試用的網內敵人。', faction, rank: 'minion', grades: [1, 5], kind: 'lace', color: 'pink',
  position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 },
})
const COUNTS0 = { foe: [0, 0], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [1, 1], safe: [0, 0], control: [0, 0], person: [0, 0] }
const NX = { id: 'nx', name: '測試網', map_kind: 'subnet', size: [11, 9], carve: [30, 40], sight: 3, pressure: 'trace', cover: 'medium', dc: [10, 13, 16, 19, 22], layer: COUNTS0 }

/** 「那家企業的敵對值」的替身：把收到的 key 與 amount 記在 state.ext.test_host（真的 hostility 在 security，這裡只看代號換成什麼）。 */
const HOSTILITY: Feature = {
  id: 'seams_hostility',
  install(k) {
    k.effects.register<{ kind: 'hostility'; key: string; amount: number }>({
      kind: 'hostility', owner: 'seams_hostility',
      validate: (raw) => (typeof raw.key === 'string' && typeof raw.amount === 'number' ? [] : ['要有 key 與 amount']),
      toChanges: (e, ctx) => [{ op: 'ext', key: 'test_host', value: [...((ctx.state.ext.test_host as unknown[]) ?? []), { key: e.key, amount: e.amount }] }],
      describe: (e) => `${e.key} 的敵對值 +${e.amount}`,
    })
  },
}
const COMBAT: Feature = {
  id: 'seams_combat',
  install(k) {
    k.battle.loadout('seams_combat', (_s, _a, mode) => (mode === 'net' ? { weapons: [netWeapon(40, 14)] } : undefined))
  },
}
/** 假的委託副本（委託的範圍 in_commission 要它；事件與網內的報告在副本裡放行）。 */
const FAKE_COMMISSION: Feature = {
  id: 'seams_commission',
  install(k) {
    k.activity.define({
      kind: 'commission', owner: 'seams_commission', order: 90,
      active: (s) => (s.ext.fake_commission ? { id: 'c1', label: '假的副本' } : null),
      allow: ['commit:fake.', 'commit:event.', 'event.', 'battle.', 'commit:battle.', 'chain:battle_end', 'grid.', 'commit:grid.', 'commit:defeat.', 'commit:netrun.', 'chain:free_action'],
      reason: () => '副本進行中。',
    })
  },
}

const SCOPE = { id: 'commission', triggers: { stage: 0, pressure: 0, trace: 1 }, events_as: { pressure: 'stage' }, cooldown_hours: 0, repeat_days: 0, in_commission: true, unique_in_commission: false, lost: 'drop' }
const any = (...effects: Rec[]): Rec => ({ any: effects })
/** 一件 trace 30 的事件（where 寫數字 30：觸發點帶的是數字）。 */
const T30: Rec = {
  id: 'ev_t30', scope: 'commission', triggers: ['trace'], where: { trace: 30 }, text: '系統起疑了。', weight: 1, repeat_days: 0,
  options: [
    { id: 'mark', text: '記下那家企業。', outcomes: any({ kind: 'hostility', key: '$faction', amount: 2 }) },
    { id: 'unplug', text: '拔線。', outcomes: any({ kind: 'hostility', key: '$faction', amount: 2 }, { kind: 'net_logout' }) },
    { id: 'rush', text: '趕在牠到之前過閘門。', outcomes: any({ kind: 'net_descend' }) },
    { id: 'fight', text: '開打。', outcomes: any({ kind: 'fight', faction: '$faction', foes: [{ from: 'enemy_pick', faction: '$faction', grade: 1, rank: 'minion', seed: 'm1' }] }) },
  ],
}
/** trace 90 的事件：兩個效果寫在同一組、句子裡夾著 $ 的值。 */
const T90: Rec = {
  id: 'ev_t90', scope: 'commission', triggers: ['trace'], where: { trace: 90 }, text: '定位倒數。', weight: 1, repeat_days: 0,
  options: [
    { id: 'both', text: '兩個都寫。', outcomes: any({ kind: 'net_descend' }, { kind: 'net_logout' }) },
    { id: 'cash', text: '一句帶 $ 的話。', outcomes: any({ kind: 'hostility', key: '$500 那家', amount: 1 }) },
  ],
}
/** 同一個觸發點的通知（不擋）：效果當場結算。 */
const NOTE: Rec = { id: 'ev_note', scope: 'commission', triggers: ['trace'], where: { trace: 60 }, blocking: false, text: '有人在看。', effects: [{ kind: 'hostility', key: '$faction', amount: 1 }], weight: 1, repeat_days: 0 }

const PACK: ContentPack = {
  id: 'seams_test',
  content: {
    skill: SKILLS,
    battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '被干擾。', until: 'own_turn_end', turns: 1, kind: 'debuff' })),
    faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }],
    net_region: [NX],
    enemy: [lace('en_a', 'f_a'), lace('en_none', 'none')],
    event_scope: [SCOPE],
    event: [T30, T90, NOTE],
  } as unknown as ContentPack['content'],
}
const FEATURES = [enemiesFeature, exploreFeature, netrunFeature, directorFeature, eventRunFeature, TEST_NET_COMBAT, COMBAT, TEST_ACTIVITY, FAKE_COMMISSION, HOSTILITY]
const COMMISSION: Origin = { by: 'commission', ref: 'c1', ext: { commission: 'c1', stage: 1, face: 'net' } }

type G = ReturnType<typeof makeGame>['game']
const commit = (g: G, changes: Change[], action = 'fake.test'): Report[] => g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })

function setup(): G {
  const pc = { attrs: { intellect: 14, charm: 14, resolve: 14, reflex: 14, body: 14 }, skills: { interface: 4 } }
  const t = makeGame({ seed: 5, features: FEATURES, content: [PACK], pc: pc as never, actors: [makeActor({ id: 'c1', name: '同伴1', role: 'companion' })] })
  commit(t.game, [{ op: 'ext', key: 'fake_commission', value: 1 }])
  return t.game
}
/** 開委託的內海段（有追蹤度）；faction 不寫就是沒有企業的一趟。 */
function open(g: G, more: Rec = {}): void {
  g.launch(ACT_FACE, { region: 'nx', grade: 1, seed: 11, trace: 25, ...more }, COMMISSION)
}
const setTrace = (g: G, v: number): Report[] => commit(g, [{ op: 'meter', kind: 'trace', key: readRun(g.state)!.map, set: v }], 'netrun.test')
const host = (g: G): unknown[] => (g.state.ext.test_host as unknown[] | undefined) ?? []
const pick = (g: G, id: string): Report[] => g.commit(chooseOption(g.k, g.state, id))
/** 開一趟、追蹤度 25 → 35：ev_t30 的視窗開著。 */
function at30(more: Rec = {}): G {
  const g = setup()
  open(g, more)
  setTrace(g, 35)
  expect(openEventOf(g.state)?.event).toBe('ev_t30')
  return g
}
/**
 * 起跳就過了 30 的一趟，開場的那一份（netrun.pressure 帶 trace 30、60）就跨過門檻：0cu 起開出來的報告的觸發點也進導演，ev_t30 在開場就開。
 * 選「趕在牠到之前過閘門」關掉（沒有動到敵對值；只有一層時什麼都不做，有下一層時往下一層）。
 */
function passStart(g: G): void {
  if (openEventOf(g.state)?.event === 'ev_t30') pick(g, 'rush')
  expect(openEventOf(g.state)).toBeNull()
}
/** 開一趟、追蹤度 85 → 95：ev_t90 的視窗開著（只跨過 90）。 */
function at90(more: Rec = {}): G {
  const g = setup()
  open(g, { trace: 85, ...more })
  passStart(g)
  setTrace(g, 95)
  expect(openEventOf(g.state)?.event).toBe('ev_t90')
  return g
}

describe('第 2 項：事件指「這個子網屬於哪家企業」（$faction）', () => {
  it('網內的觸發點（trace、pressure、enter_floor）的 where 帶這一趟的企業；導演把 where 的字串值當代號，跟著事件視窗走', () => {
    const g = setup()
    open(g, { faction: 'f_a' })
    const rs = setTrace(g, 35)
    const trig = rs.flatMap((r) => r.triggers ?? []).find((t) => t.point === 'trace')!
    expect(trig.where).toMatchObject({ face: 'net', region: 'nx', faction: 'f_a', trace: 30 })
    expect(openEventOf(g.state)).toMatchObject({ event: 'ev_t30', tokens: { faction: 'f_a', face: 'net', region: 'nx' } })
  })

  it('hostility 的 key 寫 $faction：換成這一趟的企業；fight 的 faction 與 enemy_pick 的 faction 也換', () => {
    const g = at30({ faction: 'f_a' })
    const d = chooseOption(g.k, g.state, 'fight')
    const setup0 = d.launch![0]!.setup as Rec
    expect((setup0.foes as Rec[])[0]).toMatchObject({ from: 'enemy_pick', faction: 'f_a' })
    expect((setup0.origin as Rec).faction).toBe('f_a')
    pick(g, 'mark')
    expect(host(g)).toEqual([{ key: 'f_a', amount: 2 }])
  })

  it('換不到（這一趟沒有企業）：hostility 那一筆整筆略過、選項照樣做得成；戰鬥的敵人退成沒有勢力（none）、指示自己的 faction 拿掉', () => {
    const g = at30()
    expect(openEventOf(g.state)!.tokens?.faction).toBeUndefined()
    const d = chooseOption(g.k, g.state, 'fight')
    const s = d.launch![0]!.setup as Rec
    expect((s.foes as Rec[])[0]).toMatchObject({ from: 'enemy_pick', faction: 'none' })
    expect((s.origin as Rec).faction).toBeUndefined()
    expect(pick(g, 'mark')[0]!.action).toBe('event.close')
    expect(host(g)).toEqual([])
  })

  it('句子裡夾著的 $（「$500 那家」）不是代號：照原樣結算，不略過', () => {
    const g = at90({ faction: 'f_a' })
    pick(g, 'cash')
    expect(host(g)).toEqual([{ key: '$500 那家', amount: 1 }])
  })

  it('不擋的通知：效果當場結算時一樣換代號', () => {
    const g = setup()
    open(g, { faction: 'f_a', trace: 50 })
    passStart(g)
    setTrace(g, 65)
    expect(host(g)).toEqual([{ key: 'f_a', amount: 1 }])
  })

  it('tokensOf 只收字串值、鍵是小寫英數與底線；settleTokens 換不到的整筆略過（接縫 feed／later 不動、指示的 fight 退成沒有勢力）', () => {
    expect(tokensOf({ face: 'net', faction: 'f_a', trace: 30, passing_ai: true, Bad: 'x', empty: '' })).toEqual({ face: 'net', faction: 'f_a' })
    expect(tokensOf({ trace: 30 })).toBeUndefined()
    const isDirective = (e: Rec) => e.kind === 'fight'
    const isSeam = (e: unknown) => (e as Rec).kind === 'feed'
    expect(settleTokens([{ kind: 'hostility', key: '$faction', amount: 1 }, { kind: 'cash', amount: 5 }, { kind: 'feed', text: '$faction 的人' }], isDirective, isSeam)).toEqual([{ kind: 'cash', amount: 5 }, { kind: 'feed', text: '$faction 的人' }])
  })
})

describe('第 3 項：事件的 where 認布林與數字', () => {
  it('matchesWhere：兩邊換成字串再比（true 對 true 與 "true"、30 對 30 與 "30"）；陣列是任一個；物件與 null 比不到', () => {
    expect(matchesWhere({ passing_ai: true }, { passing_ai: true }, {})).toBe(true)
    expect(matchesWhere({ passing_ai: true }, { passing_ai: 'true' }, {})).toBe(true)
    expect(matchesWhere({ passing_ai: true }, { passing_ai: false }, {})).toBe(false)
    expect(matchesWhere({ passing_ai: true }, {}, {})).toBe(false)
    expect(matchesWhere({ trace: 30 }, { trace: 30 }, {})).toBe(true)
    expect(matchesWhere({ trace: '30' }, { trace: 30 }, {})).toBe(true)
    expect(matchesWhere({ depth: [2, 3] }, { depth: 3 }, {})).toBe(true)
    expect(matchesWhere({ x: 'a' }, { x: { a: 1 } }, {})).toBe(false)
    expect([true, false, 0, 'a'].every(isWhereValue)).toBe(true)
    expect([null, {}, '', Number.NaN].some(isWhereValue)).toBe(false)
  })

  it('載入：where 寫 true／false、數字照收；寫物件擋下（一句）', () => {
    const ok = { id: 'ev_ok', scope: 'commission', triggers: ['trace'], where: { passing_ai: true, depth: 2, sea: ['sea_1', 'sea_2'] }, text: '路過。', options: [{ id: 'o', text: '看。', outcomes: any() }] }
    expect(() => makeGame({ features: FEATURES, content: [PACK, { id: 'x', content: { event: [ok] } as never }] })).not.toThrow()
    const bad = { ...ok, id: 'ev_bad', where: { passing_ai: { yes: 1 } } }
    expect(() => makeGame({ features: FEATURES, content: [PACK, { id: 'x', content: { event: [bad] } as never }] })).toThrow(/where\.passing_ai 要是字串、數字、true／false，或它們的陣列/)
  })

  it('資料：深海「流竄 AI 路過」寫 where.passing_ai: true，比得到 deep 的 deep_sea 觸發點（同時帶 state: passing_ai）；委託的追蹤度三件寫數字門檻', () => {
    const g = new Game({ features: allFeatures(), content: [CORE_PACK] })
    const ev = g.k.content.get<Row & { where: Rec }>('event', 'nt_deep_passing_ai')!
    expect(ev.where).toEqual({ passing_ai: true })
    expect(matchesWhere(ev.where as never, { face: 'net', region: 'deep', sea: 'sea_3', state: 'passing_ai', depth: 2, passing_ai: true }, {})).toBe(true)
    expect(matchesWhere(ev.where as never, { face: 'net', region: 'deep', sea: 'sea_3', state: 'calm', depth: 2 }, {})).toBe(false)
    for (const n of [30, 60, 90]) expect(g.k.content.get<Row>('event', `cm_net_trace${n}`)!.where).toEqual({ trace: n })
  })
})

describe('第 4 項：事件效果 net_logout（拔線登出）與 net_descend（往下一層）', () => {
  it('拔線：選項結算之後這一趟照拔線的規則收掉（委託的內海段登出算撤退）；敵對值照加', () => {
    const g = at30({ faction: 'f_a' })
    const rs = pick(g, 'unplug')
    expect(rs.map((r) => r.action)).toEqual(['event.close', 'netrun.logout'])
    expect(readRun(g.state)).toBeNull()
    expect(host(g)).toEqual([{ key: 'f_a', amount: 2 }])
    expect(rs[0]!.outcome.summary).toContain('拔線登出')
  })

  it('往下一層：不用站在閘門上，報告一樣是 netrun.descend（開頭「趁著這個空檔往下走」）；第二層之後沒有下一層', () => {
    const g = at30({ layers: ['guest', 'staff'] })
    expect(readRun(g.state)!.layer).toBe(0)
    const rs = pick(g, 'rush')
    expect(rs.map((r) => r.action)).toEqual(['event.close', 'netrun.descend'])
    expect(readRun(g.state)!.layer).toBe(1)
    expect(readRun(g.state)!.asked).toBeUndefined()
    expect(rs[1]!.outcome.summary).toMatch(/^趁著這個空檔往下走，到了/)
  })

  it('最後一層：選項照樣做得成，結果寫「沒有往下一層（…）」、這一趟不動', () => {
    const g = at30()
    const rs = pick(g, 'rush')
    expect(rs.map((r) => r.action)).toEqual(['event.close'])
    expect(rs[0]!.outcome.summary).toContain('沒有往下一層（這已經是最後一層，沒有下一層）')
    expect(readRun(g.state)!.layer).toBe(0)
    expect(readRun(g.state)!.asked).toBeUndefined()
  })

  it('同一組兩個都寫：登出優先（往下一層那一筆不做）', () => {
    const g = at90({ layers: ['guest', 'staff'] })
    const rs = pick(g, 'both')
    expect(rs.map((r) => r.action)).toEqual(['event.close', 'netrun.logout'])
    expect(readRun(g.state)).toBeNull()
  })

  it('不在網內的行程裡：兩個效果什麼都不做，結果寫原因；askBlock 給同一句；兩個效果都是 ai: false', () => {
    const g = setup()
    expect(askBlock(g.k, g.state, 'logout')).toBe('現在不在網內的行程裡')
    const res = g.k.effects.resolve([{ kind: NET_LOGOUT_EFFECT }, { kind: NET_DESCEND_EFFECT }], { state: g.state, actor: 'pc', grade: 1, source: 'builtin', content: g.k.content } as never)
    expect(res.errors).toEqual([])
    expect(res.changes).toEqual([])
    expect(res.lines).toEqual(['沒有拔線（現在不在網內的行程裡）', '沒有往下一層（現在不在網內的行程裡）'])
    expect(g.k.effects.aiKinds()).not.toContain(NET_LOGOUT_EFFECT)
    expect(g.k.effects.aiKinds()).not.toContain(NET_DESCEND_EFFECT)
    const bad = g.k.effects.validate([{ kind: NET_LOGOUT_EFFECT, layer: 2 }], { state: g.state, actor: 'pc', grade: 1, source: 'builtin', content: g.k.content } as never)
    expect(bad).toEqual(['effects[0]：layer：沒有這個欄位（這個效果不帶欄位）'])
  })

  it('資料：委託的追蹤度三件的「拔線」都有 net_logout（trace90 的「擦痕跡」失敗也照拔線）、trace30「趕在牠到之前過閘門」成功往下一層、粉蕾絲「冒充管理員」成功往下一層', () => {
    const g = new Game({ features: allFeatures(), content: [CORE_PACK] })
    type Opt = { id: string; outcomes: Record<string, Rec[]> }
    const opt = (ev: string, id: string): Opt => (g.k.content.get<Row & { options: Opt[] }>('event', ev)!.options).find((o) => o.id === id)!
    const kinds = (list: Rec[] | undefined): unknown[] => (list ?? []).map((e) => e.kind)
    for (const n of [30, 60, 90]) expect(kinds(opt(`cm_net_trace${n}`, 'unplug').outcomes.any)).toEqual(['hostility', 'net_logout'])
    expect(kinds(opt('cm_net_trace90', 'clean').outcomes.fail)).toEqual(['hostility', 'net_logout'])
    expect(kinds(opt('cm_net_trace30', 'rush').outcomes.success)).toEqual(['net_descend'])
    expect(kinds(opt('nt_atoll_pink_lace', 'bluff').outcomes.success)).toEqual(['net_descend'])
  })
})

// ===================================================================================================================
// 第 5 項：雜訊包帶進戰鬥（沒有甲板的人也能用）
// ===================================================================================================================

describe('第 5 項：快取格裡網內用得上的消耗品帶進內海的戰鬥', () => {
  const item = (id: string, more: Rec): Rec => ({ id, name: id, desc: `${id}。`, category: 'consumable', grade: 1, size: 0, legal: 'free', ...more })
  const ITEMS: ContentPack = {
    id: 'seams_items',
    content: {
      item: [
        item('it_sm_noise', { use: { ap: 1, target: 'self', modes: ['net'], effects: [{ op: 'net.trace', amount: -10 }] } }),
        item('it_sm_meat', { use: { ap: 1, target: 'self', effects: [{ op: 'heal', amount: 1 }] } }),
        item('it_sm_script', { tags: ['script'], use: { ap: 1, target: 'self', modes: ['net'], effects: [{ op: 'net.trace', amount: -10 }] } }),
      ],
    } as never,
  }

  it('quickFor：現實帶整份；內海只帶 use.modes 有這個戰場、不是腳本（標籤 script，歸甲板）的那幾格', () => {
    const { game: g } = makeNetBattleGame({ noBattle: true, content: [ITEMS] as never })
    const quick = [{ item: 'it_sm_noise', qty: 2 }, { item: 'it_sm_meat', qty: 1 }, { item: 'it_sm_script', qty: 1 }]
    expect(quickFor(g.k, quick, 'meat')).toEqual(quick)
    expect(quickFor(g.k, quick, 'net')).toEqual([{ item: 'it_sm_noise', qty: 2 }])
  })

  it('沒有甲板的人：開打時快取格的雜訊包在身上，「腳本」動作不灰掉、選得到它；用掉的那一包戰後從背包扣掉', async () => {
    const plain = makeActor({ id: 'a_sm_plain', name: '沒有甲板的人', role: 'companion', attrs: { intellect: 12, charm: 12, resolve: 12, reflex: 12 } as never })
    const { game: g } = makeNetBattleGame({ noBattle: true, content: [ITEMS] as never, actors: [plain] })
    commit(g, [
      { op: 'item', id: 'it_sm_noise', qty: 3 }, { op: 'item', id: 'it_sm_meat', qty: 1 },
      { op: 'actor.ext', id: 'a_sm_plain', key: 'gear', value: { quick: [{ item: 'it_sm_noise', qty: 3 }, { item: 'it_sm_meat', qty: 1 }] } },
    ])
    g.startBattle({
      mode: 'net', grade: 1, cover: 'medium', field: { trace: 40 },
      allies: [{ from: 'actor', id: 'a_sm_plain' }, { from: 'actor', id: 'pc' }],
      // 三個敵人：先攻是擲骰，輪到他之前別人那幾手打不完這一場
      foes: [0, 1, 2].map((i) => ({ from: 'enemy_pick', faction: 'f_gang', grade: 1, rank: 'minion', color: 'pink', seed: `seams/${i}` })),
      origin: { escapable: true, place: '測試用的子網' },
    } as never)
    const unit = Object.values(g.state.battle!.units).find((u) => u.actor === 'a_sm_plain')!
    expect(unit.quick).toEqual([{ item: 'it_sm_noise', qty: 3 }])
    const def = g.k.battle.getAction('net_script')!
    const view = { k: g.k, state: g.state, battle: g.state.battle! } as never
    expect(def.blocks!(view, unit)).toEqual([])
    // 輪到他（先攻是擲骰；前面的人照自動打）：用一包雜訊包（追蹤度 −10）
    for (let i = 0; i < 20 && g.state.battle!.result === undefined && g.state.battle!.order[g.state.battle!.turn] !== unit.id; i++) g.battleNext({ anyone: true })
    expect(g.state.battle!.order[g.state.battle!.turn]).toBe(unit.id)
    const before = g.state.battle!.field.trace as number
    expect(g.battleAct({ action: 'net_script', pick: { item: 'it_sm_noise' }, target: { unit: unit.id } }).status).toBe('applied')
    expect(g.state.battle!.field.trace).toBe(before - 10)
    playOut(g)
    const left = Object.values(g.state.battle!.units).filter((u) => u.side === 'ally').reduce((n, u) => n + u.quick.filter((q) => q.item === 'it_sm_noise').reduce((m, q) => m + q.qty, 0), 0)
    await g.finishBattle()
    expect(g.state.inventory.find((s) => s.id === 'it_sm_noise')?.qty ?? 0).toBe(left)
    expect(left).toBeLessThanOrEqual(2)
    // 現實用的那一件沒帶進來，也沒被扣
    expect(g.state.inventory.find((s) => s.id === 'it_sm_meat')?.qty).toBe(1)
  })
})

// ===================================================================================================================
// 第 6 項：身材帶加權（npc_rule.figure）
// ===================================================================================================================

describe('第 6 項：身材帶照勢力與職業加權（NPC_SYSTEM 13.9 節）', () => {
  const rules = DEFAULT_NPC_RULES
  it('預設：沒有對上任何一條時和基本權重 30／45／25 一模一樣（舊的抽法不變）', () => {
    expect(figureWeights(rules, undefined, undefined)).toEqual(FIGURES.map(([b, w]) => [b, w]))
    expect(figureWeights(rules, 'f_other', '社畜')).toEqual([['纖細', 30], ['勻稱', 45], ['豐腴', 25]])
  })

  it('星旗豐腴 ×2；舞者、人偶、偶像、特攻姬（勢力或職業）勻稱 ×1.5；碼頭工、契約農工、車族、私兵不抽纖細；對上好幾條照順序疊乘', () => {
    expect(figureWeights(rules, 'starbelle', undefined)).toEqual([['纖細', 30], ['勻稱', 45], ['豐腴', 50]])
    expect(figureWeights(rules, undefined, '舞者')).toEqual([['纖細', 30], ['勻稱', 67.5], ['豐腴', 25]])
    expect(figureWeights(rules, 'tokko', '飛車黨')).toEqual([['纖細', 30], ['勻稱', 67.5], ['豐腴', 25]])
    expect(figureWeights(rules, undefined, '碼頭工與漁工')).toEqual([['勻稱', 45], ['豐腴', 25]])
    expect(figureWeights(rules, undefined, '黑泉的私兵')).toEqual([['勻稱', 45], ['豐腴', 25]])
    expect(figureWeights(rules, 'starbelle', '私兵')).toEqual([['勻稱', 45], ['豐腴', 50]])
  })

  it('全部被排除時退回基本權重（人一定生得出來）；資料的 npc_rule.figure 和預設一樣；格式錯的擋下', () => {
    const all = { figure: { weights: rules.figure.weights, mods: [{ occupations: ['x'], exclude: ['纖細', '勻稱', '豐腴'] as const }] } } as never
    expect(figureWeights(all, undefined, 'x')).toEqual([['纖細', 30], ['勻稱', 45], ['豐腴', 25]])
    const g = new Game({ features: allFeatures(), content: [CORE_PACK] })
    expect(JSON.parse(JSON.stringify(npcRules(g.k).figure))).toEqual(JSON.parse(JSON.stringify(rules.figure)))
    expect(npcRuleProblems({ figure: { weights: { 高挑: 1 }, mods: [{ mult: { 豐腴: 2 } }, { factions: ['a'], mult: { 豐腴: -1 } }, { factions: ['a'] }] } })).toEqual([
      'figure.weights.高挑：身材帶只有 纖細、勻稱、豐腴，權重要是 0 以上的數字',
      'figure.mods[0]：要寫 factions 或 occupations（對上誰）',
      'figure.mods[1].mult 要是 { 纖細、勻稱、豐腴: 倍率（0 以上） }',
      'figure.mods[2]：要寫 mult 或 exclude（怎麼加權）',
    ])
  })
})

// ===================================================================================================================
// 第 7 項：wreck 的 ready 對沒有人登記的效果寬容（預設的過礁事件）
// ===================================================================================================================

describe('第 7 項：拿掉 security 或 character，wreck 照樣載得起來', () => {
  it('預設的過礁事件用到 hostility、load、sink：拿掉註冊它們的功能，makeWorldGame 照載（那幾筆效果到時候略過）', () => {
    expect(DEFAULT_REEF.events.flatMap((e) => [...(e.effects ?? []), ...(e.fail?.effects ?? [])]).map((e) => e.kind)).toEqual(expect.arrayContaining(['hostility']))
    for (const without of [['security'], ['character']]) {
      // character 是基礎：資料的行動表（climb 的 hint 用 hp 效果）要它；拿掉它時不載資料的規則表（同 tests/smoke/m2-world）
      const t = makeWorldGame({ without, ...(without[0] === 'character' ? { noRules: true } : {}) })
      expect(reefRules(t.game.k).events.length).toBe(DEFAULT_REEF.events.length)
    }
  })

  it('資料自己寫的 reef_rule.events 用到沒有人登記的效果：問題句是「reef_rule/default：」開頭（worldFor 整筆濾掉）', () => {
    const features = worldFeatures(['security'])
    const events = DEFAULT_REEF.events.map((e, i) => (i === 0 ? { ...e, effects: [{ kind: 'hostility', key: 'f_a', amount: 1 }] } : e))
    const pack: ContentPack = { id: 'reef', content: { reef_rule: [{ id: 'default', events }] } as never }
    expect(worldFor(features, pack).droppedEntries).toEqual(['reef_rule/default'])
    const k = createKernel(features)
    k.content.load('reef_rule', pack.content.reef_rule!)
    let lines: string[] = []
    try {
      for (const f of features) f.ready?.(k)
    } catch (e) {
      if (e instanceof ContentError) lines = e.problems
    }
    // 第 0 列（掃蕩）的 fail 本來就寫了 hostility，這裡又在 effects 加一筆：兩句各指一欄
    expect(lines.filter((l) => l.startsWith('reef_rule/'))).toEqual(['reef_rule/default：events[0].effects 的效果 hostility 沒有人登記', 'reef_rule/default：events[0].fail.effects 的效果 hostility 沒有人登記'])
  })
})

// ===================================================================================================================
// 第 8 項：夢雨多出來的那一隻
// ===================================================================================================================

describe('第 8 項：deep_rule.dream_foe 統一成 en_deep_drift', () => {
  it('程式預設與資料一樣是 en_deep_drift（ENEMY_ROSTER 的浮游的殘夢），資料裡查得到', () => {
    expect(DEFAULT_DEEP.dream_foe).toBe('en_deep_drift')
    const g = new Game({ features: allFeatures(), content: [CORE_PACK] })
    expect((g.k.content.get<Row>('deep_rule', 'default') as Rec).dream_foe).toBe('en_deep_drift')
    expect(g.k.content.has('enemy', 'en_deep_drift')).toBe(true)
  })
})
