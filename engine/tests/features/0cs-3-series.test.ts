// 驗收測試：0cs-3A 系列（含生活系列）的引擎（features/series）。
// 工單：dev/work/0cs-3-series.md（「3A 引擎」的驗收 1～7；名稱與語意照該檔「介面（0cs 第 0 波定）」）。
// 不變式 3675～3676：系列不改變任何成員能不能出現——同一個狀態，裝與不裝 series，導演的候選相同（委託成員的發出除外）；
//                    同一個委託成員的 on_done／on_fail 只套一次（已記過 done／failed 的不再套）。
// 整張的驗收（讀正式包）與 3E（studio）在 engine/tests/pending/0cs-3-series.pack.test.ts。
// 搬進主套件時對原本 pending 版的調整（pending 版的寫法在這個引擎跑不起來）：
//   戰敗要先選面、選分支、engage 才有戰鬥可以 surrender（'stage' 是一路打贏），戰敗事件開在事件視窗裡，選完才能接受結果；
//   生活系列那一項的功能表沒有導演，所以假資料不放 event 內容（director.bind 的 payload 直接帶事件）；
//   存讀檔會清掉回退的堆疊，所以「回退一步」和「存讀」分開測；
//   沒裝 series 的那一局，包裡不能有 series 這個內容種類（載入時不認得這個種類）。
//
// 世界的部分用 makeWorldGame（全部功能：3A 把 seriesFeature 加進 features/index.ts 之後它就在裡面，這裡不再另外加）。
// 委託成員是假世界那件三階段副本（CM_OFFICE）換 id 的複本；跑法照 testkit 的步驟（doStep：muster、go、stage、retreat、surrender、accept_defeat）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Effect, Feature, Report } from '../../src'
import type { Game } from '../../src/shell/game'
import { readSeries, seriesDefs, seriesLog, takeSeriesDraft } from '../../src/features/series'
import { chooseBranch, chooseFace } from '../../src/features/commission'
import { accept, board } from '../../src/features/fixer'
import { topicsOf } from '../../src/features/npcs'
import { chooseOption, eligibleEvents, eventView, openEventOf, scopeOf } from '../../src/features/director'
import { billsFeature } from '../../src/features/bills'
import { characterFeature } from '../../src/features/character'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationFeature, lifepathPersonId } from '../../src/features/creation'
import { lewdFeature } from '../../src/features/lewd'
import { npcsFeature } from '../../src/features/npcs'
import { rosterFeature } from '../../src/features/roster'
import { seriesFeature } from '../../src/features/series'
import { CM_OFFICE, FIXER, STRONG_PC, doStep, engage, makeGame, makeRunner, makeWorldGame, meterFeature, roundTrip, standAt, stateHash, testMeter, walkAcross } from '../../src/testkit'
import { MINI_PACK } from '../helpers/miniContent'

type Rec = Record<string, unknown>

// ---- 假資料：一個委託系列「帳本」 ----

const setFlag = (key: string): Rec => ({ kind: 'flag', key, value: true })
const CM = (id: string, name: string, series = 'cs_ledger'): Rec => ({ ...CM_OFFICE, id, name, series })
const COMMISSIONS = [CM('cm_cs_one', '帳本的第一件'), CM('cm_cs_two', '帳本的第二件'), CM('cm_cs_npc', '攤主託的事'), CM('cm_cs_q', '線上的那件', 'fx_cs')]
const EV_LEDGER = {
  id: 'ev_cs_ledger', scope: 'street', triggers: ['walk'], category: 'opportunity', requires: { kind: 'flag', key: 's:cs_ledger:one_done' },
  text: '有人在巷口等你，手上拿著那本帳。', options: [{ id: 'ok', text: '接過來。', outcomes: { any: [setFlag('s:cs_ledger:hallway')] } }],
}
const LEAD = { id: 'l_cs_ledger', hint: '帳本裡夾著一張紙條。', kind: 'info', effects: [setFlag('s:cs_ledger:note')], series: 'cs_ledger' }
const LEDGER = {
  id: 'cs_ledger', name: '帳本', kind: 'commission_series',
  journal: { title: '帳本', summary: '一本帳引出來的幾件事。' },
  members: [
    { type: 'commission', id: 'cm_cs_one', issuer: { fixer: FIXER }, requires: { kind: 'favor', key: 'f_corp', min: 20 }, on_done: [setFlag('s:cs_ledger:one_done')], on_fail: [setFlag('s:cs_ledger:one_failed')] },
    { type: 'commission', id: 'cm_cs_two', issuer: { fixer: FIXER }, requires: { kind: 'flag', key: 's:cs_ledger:one_done' }, on_done: [setFlag('s:cs_ledger:two_done')] },
    { type: 'commission', id: 'cm_cs_npc', issuer: { npc: 'npc_tw_vendor' } },
    { type: 'lead', id: 'l_cs_ledger' },
    { type: 'event', id: 'ev_cs_ledger' },
  ],
  sections: [{ title: '第一段', members: ['cm_cs_one', 'l_cs_ledger', 'ev_cs_ledger'] }, { title: '第二段', members: ['cm_cs_two', 'cm_cs_npc'] }],
  done_when: { kind: 'flag', key: 's:cs_ledger:two_done' },
}
/** 一條任務線（故事系列由它推出來；委託 cm_cs_q 的 series 是它）。 */
const QUEST = {
  id: 'fx_cs', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'block', block: 'tw_market' },
  nodes: [
    { id: 'a', title: '第一步', kind: 'story', at: { where: 'block', block: 'tw_market' }, success: { text: '做完了。' } },
    { id: 'zz', title: '終點', kind: 'story', at: { where: 'block', block: 'tw_yard' }, requires: { flags: ['fx_cs_never'] }, success: { complete: true } },
  ],
  endings: [{ id: 'done', title: '完成' }],
}

const pack = (o: { series?: Rec[]; without?: string[] } = {}): ContentPack => ({
  id: 'cs_series',
  content: { commission: COMMISSIONS, event: [EV_LEDGER], lead: [LEAD], quest: [QUEST], ...(o.without?.includes('series') ? {} : { series: o.series ?? [LEDGER] }) },
} as unknown as ContentPack)
/** 委託情境的起點（照 makeCommissionGame：強主角、名冊上一位行者、第 3 天上午、站在市場西口），還沒接案。 */
function world(o: { series?: Rec[]; without?: string[] } = {}): Game {
  const g = makeWorldGame({
    seed: 6, pc: STRONG_PC, actors: [makeRunner()], ...(o.without ? { without: o.without } : {}),
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 500, cash: 1000 } }, content: [pack(o)],
  }).game
  standAt(g, 'tw_market', 'E1')
  return g
}

const commit = (g: Game, changes: Change[], action = 'test.setup'): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } })
const apply = (g: Game, list: Effect[]): Report[] => {
  const r = g.k.effects.resolve(list, { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  return commit(g, r.changes, 'event.test')
}
const favor = (g: Game, delta: number): void => { commit(g, [{ op: 'meter', kind: 'favor', key: 'f_corp', delta } as Change]) }
const offerId = (member: string, series = 'cs_ledger'): string => `series:${series}:${member}`
const offers = (g: Game): string[] => board(g.k, g.state, FIXER).offers.map((o) => o.id)
const take = (g: Game, member: string): void => { g.commit(accept(g.k, g.state, { id: offerId(member), fixer: FIXER }, { pay: 'cash' })) }
const flagOn = (g: Game, key: string): boolean => g.state.flags[key] === true
const row = (g: Game, id = 'cs_ledger') => Object.values(seriesLog(g.k, g.state)).flat().find((s) => s.id === id)
const members = (g: Game, id = 'cs_ledger'): Record<string, string> =>
  Object.fromEntries((row(g, id)?.sections ?? []).flatMap((s) => s.members.map((m) => [m.id, m.status])))

async function runToEnd(g: Game): Promise<void> {
  await doStep(g, 'muster')
  await doStep(g, 'go')
  for (let i = 0; i < 3; i++) await doStep(g, 'stage')
}

// ===================================================================================================================

describe('1. 委託系列：中間人發出、做完寫旗標、下一件出現；失敗套 on_fail；撤退不套', () => {
  it('好感不夠時板子上沒有；夠了出現（Offer id 是 series:<系列>:<成員>）；接下、做完 → on_done；第二件出現在板子上', async () => {
    const g = world()
    expect(offers(g)).not.toContain(offerId('cm_cs_one'))
    favor(g, 30)
    expect(offers(g)).toContain(offerId('cm_cs_one'))
    expect(offers(g)).not.toContain(offerId('cm_cs_two'))
    take(g, 'cm_cs_one')
    await runToEnd(g)
    expect(g.state.reports.some((r) => r.action === 'commission.finish')).toBe(true)
    expect(flagOn(g, 's:cs_ledger:one_done')).toBe(true)
    expect(flagOn(g, 's:cs_ledger:one_failed')).toBe(false)
    expect(readSeries(g.state).done.cm_cs_one).toBe('done')
    expect(offers(g)).not.toContain(offerId('cm_cs_one'))
    expect(offers(g)).toContain(offerId('cm_cs_two'))
  })

  it('戰敗算失敗：套 on_fail、記 failed；做過的不再發出', async () => {
    const g = world()
    favor(g, 30)
    take(g, 'cm_cs_one')
    await doStep(g, 'muster')
    await doStep(g, 'go')
    g.commit(chooseFace(g.k, g.state, 'meat'))
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    engage(g)
    await doStep(g, 'surrender')
    // 戰敗事件（df_tw_pow）在事件視窗裡開著：選第一個選項走完，才能接受戰敗的結果
    for (let i = 0; i < 4 && openEventOf(g.state); i++) g.commit(chooseOption(g.k, g.state, eventView(g.k, g.state)!.options[0]!.id))
    await doStep(g, 'accept_defeat')
    expect(flagOn(g, 's:cs_ledger:one_failed')).toBe(true)
    expect(flagOn(g, 's:cs_ledger:one_done')).toBe(false)
    expect(readSeries(g.state).done.cm_cs_one).toBe('failed')
    expect(offers(g)).not.toContain(offerId('cm_cs_one'))
  })

  it('撤退不算結束：兩個旗標都沒立、done 沒有它', async () => {
    const g = world()
    favor(g, 30)
    take(g, 'cm_cs_one')
    await doStep(g, 'muster')
    await doStep(g, 'go')
    await doStep(g, 'stage')
    await doStep(g, 'retreat')
    expect(flagOn(g, 's:cs_ledger:one_done')).toBe(false)
    expect(flagOn(g, 's:cs_ledger:one_failed')).toBe(false)
    expect(readSeries(g.state).done.cm_cs_one).toBeUndefined()
  })
})

describe('2. issuer.npc：NPC 的互動選單有「接下」', () => {
  it('攤主的話題有「接下：攤主託的事」；takeSeriesDraft 交出去開得起委託', () => {
    const g = world()
    const topic = topicsOf(g.k, g.state, 'npc_tw_vendor').find((t) => t.label === '接下：攤主託的事')
    expect(topic).toBeDefined()
    expect(topic!.block).toBeUndefined()
    g.commit(takeSeriesDraft(g.k, g.state, topic!.act))
    expect(g.k.activity.active(g.state).some((a) => a.kind === 'commission')).toBe(true)
  })
})

describe('2b. issuer.npc 的委託做完：記 done（origin 是 series）；做過的不再列在話題裡', () => {
  it('接下、打完三個階段 → done；話題不再有它', async () => {
    const g = world()
    const topic = topicsOf(g.k, g.state, 'npc_tw_vendor').find((t) => t.label === '接下：攤主託的事')!
    g.commit(takeSeriesDraft(g.k, g.state, topic.act))
    expect(members(g)).toMatchObject({ cm_cs_npc: 'active' })
    for (let i = 0; i < 3; i++) await doStep(g, 'stage')
    expect(g.state.reports.some((r) => r.action === 'commission.finish')).toBe(true)
    expect(readSeries(g.state).done.cm_cs_npc).toBe('done')
    expect(members(g)).toMatchObject({ cm_cs_npc: 'done' })
    expect(topicsOf(g.k, g.state, 'npc_tw_vendor').some((t) => t.label === '接下：攤主託的事')).toBe(false)
  })

  it('takeSeriesDraft 對不存在、已做過的丟 ActionBlocked', () => {
    const g = world()
    expect(() => takeSeriesDraft(g.k, g.state, 'series.take:cs_ledger:nope')).toThrow()
    expect(() => takeSeriesDraft(g.k, g.state, 'quest.talk')).toThrow()
  })
})

describe('3. seriesLog', () => {
  it('還沒可見不列；第一個成員開始（接下委託）後可見；成員狀態對；還沒開始的成員不列；done_when 成立收進已完成', async () => {
    const g = world()
    expect(row(g)).toBeUndefined()
    favor(g, 30)
    take(g, 'cm_cs_one')
    expect(row(g)).toMatchObject({ id: 'cs_ledger', name: '帳本', kind: 'commission_series', summary: '一本帳引出來的幾件事。', done: false })
    // 接下的是 active；在發出人那裡等著的（requires 成立、還沒接）是 waiting；其餘還沒開始的不列（分段裡沒有成員可列的那一段也不列）
    expect(members(g)).toEqual({ cm_cs_one: 'active', cm_cs_npc: 'waiting' })
    expect(row(g)!.sections.map((s) => s.title)).toEqual(['第一段', '第二段'])
    await runToEnd(g)
    apply(g, [{ kind: 'clue', lead: 'l_cs_ledger' } as Effect])
    // 走一走讓成員事件開起來（街頭範圍走路必觸發；要 one_done 才開），用第一個選項走完
    for (let i = 0; i < 4 && !openEventOf(g.state); i++) walkAcross(g)
    expect(openEventOf(g.state)?.event).toBe('ev_cs_ledger')
    g.commit(chooseOption(g.k, g.state, eventView(g.k, g.state)!.options[0]!.id))
    expect(readSeries(g.state).seen).toContain('ev_cs_ledger')
    expect(members(g)).toMatchObject({ cm_cs_one: 'done', l_cs_ledger: 'known', ev_cs_ledger: 'seen', cm_cs_two: 'waiting' })
    expect(row(g)!.done).toBe(false)
    commit(g, [{ op: 'flag', key: 's:cs_ledger:two_done', value: true } as Change])
    expect(row(g)!.done).toBe(true)
  })
})

describe('4. 故事系列由任務線推出來', () => {
  it('每條任務線自動是一個 story 系列，成員是那條線與 series 等於它的委託；任務開始後在 seriesLog', () => {
    const g = world()
    const def = seriesDefs(g.k).find((s) => s.id === 'fx_cs')
    expect(def).toMatchObject({ id: 'fx_cs', kind: 'story' })
    expect(def!.members).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'quest', id: 'fx_cs' }), expect.objectContaining({ type: 'commission', id: 'cm_cs_q' })]))
    expect(row(g, 'fx_cs')).toBeUndefined()
    apply(g, [{ kind: 'start_quest', quest: 'fx_cs' } as Effect])
    expect(seriesLog(g.k, g.state).story.map((s) => s.id)).toContain('fx_cs')
  })

  it('資料裡寫了同 id 的 series 以資料為準（加 journal）', () => {
    const g = world({ series: [LEDGER, { id: 'fx_cs', name: '測試線', kind: 'story', members: [{ type: 'quest', id: 'fx_cs' }], journal: { title: '測試線', summary: '寫過的說明。' } }] })
    apply(g, [{ kind: 'start_quest', quest: 'fx_cs' } as Effect])
    expect(row(g, 'fx_cs')!.summary).toBe('寫過的說明。')
  })
})

describe('5. 生活系列：建角綁人、事件的 $a 綁到他', () => {
  const districtKind: Feature = { id: 'lp_district', install(k) { k.content.defineKind({ kind: 'district', owner: 'lp_district', validate: () => [] }) } }
  const hostility = meterFeature(testMeter({ kind: 'hostility', name: '敵對值', keyed: 'faction' }))
  const EV_EX = { id: 'ev_cs_ex', scope: 'street', triggers: ['walk'], category: 'desire', cast: [{ role: 'a', gen: { kind: 'citizen' } }], requires: { kind: 'series', id: 'cs_ex', bound: true }, text: '$a 在路口等你。', options: [{ id: 'ok', text: '走過去。', outcomes: { any: [] } }] }
  const LIFE = { id: 'cs_ex', name: '舊情', kind: 'life', members: [{ type: 'event', id: 'ev_cs_ex' }], bind: { role: 'a' } }
  const PACK = {
    id: 'cs_life',
    content: {
      origin: [{ id: 'biker', name: '車族', line: '荒地上的人', skill_bonus: { stealth: 1 }, status: 'unregistered', home: 'd_port', favor: { choose_one: ['rouge'], value: 25 }, perk: 'origin_oldport', roster: ['npc_ray'] }],
      district: [{ id: 'd_port', name: '舊港' }],
      lifepath_entry: [{ id: 'ex_cs', table: 'ex', text: '分了，還有聯絡', result: { npc: { role: 'ex', affinity: 10 }, series: 'cs_ex' } }],
      series: [LIFE],
    },
  } as unknown as ContentPack
  const draft = {
    name: '露', gender: 'female', age: 22, origin: 'biker',
    attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
    skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'], lifepath: { ex: 'ex_cs' },
  } as unknown as CreationDraft

  it('建角提交後 bound 是那位 NPC；條件 series { bound } 成立；director.bind 回答 { a: 他 }', () => {
    const features = [characterFeature, lewdFeature, npcsFeature, rosterFeature, billsFeature, districtKind, hostility, creationFeature, seriesFeature]
    const g = makeGame({ scenario: 'beforeCreation', features, content: [MINI_PACK, PACK], seed: 11 }).game
    g.commit(buildCreationReport(g.k, g.state, draft))
    const who = lifepathPersonId('ex')
    expect(readSeries(g.state).bound.cs_ex).toBe(who)
    expect(g.k.conditions.test({ kind: 'series', id: 'cs_ex', bound: true } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as never)).toBe(true)
    const answers = g.k.hooks.run('director.bind' as never, { state: g.state, scope: 'street', point: 'walk', event: EV_EX } as never) as Array<{ owner: string; result: unknown }>
    expect(answers).toContainEqual(expect.objectContaining({ owner: 'series', result: { a: who } }))
  })

  it('效果 series_start 只給內建；沒綁的系列條件 bound 不成立、director.bind 不答', () => {
    const features = [characterFeature, lewdFeature, npcsFeature, rosterFeature, billsFeature, districtKind, hostility, creationFeature, seriesFeature]
    const g = makeGame({ scenario: 'beforeCreation', features, content: [MINI_PACK, PACK], seed: 11 }).game
    g.commit(buildCreationReport(g.k, g.state, { ...draft, lifepath: {} } as CreationDraft))
    expect(readSeries(g.state).bound.cs_ex).toBeUndefined()
    expect(g.k.conditions.test({ kind: 'series', id: 'cs_ex', bound: true } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as never)).toBe(false)
    const answers = g.k.hooks.run('director.bind' as never, { state: g.state, scope: 'street', point: 'walk', event: EV_EX } as never) as Array<{ owner: string; result: unknown }>
    expect(answers.filter((a) => a.result !== undefined)).toEqual([])
    expect(g.k.effects.aiKinds()).not.toContain('series_start')
  })
})

describe('6. 旗標命名空間：只警告、不擋載入', () => {
  it('成員寫了別的系列的 s: 旗標 → 載入報告有一條警告（提到那個旗標）；照樣載得起來', () => {
    const odd = { ...LEDGER, members: [{ ...LEDGER.members[0]!, on_done: [setFlag('s:cs_other:x')] }, ...LEDGER.members.slice(1)] }
    const g = world({ series: [odd] })
    expect(g.loadReport.warnings.map((w) => w.msg).some((m) => m.includes('s:cs_other:x'))).toBe(true)
  })
})

describe('7. 存檔來回、回退一步、不變式', () => {
  it('接下之後存讀一致、seriesLog 一樣', () => {
    const g = world()
    favor(g, 30)
    take(g, 'cm_cs_one')
    const log = seriesLog(g.k, g.state)
    roundTrip(g, '接下系列的委託')
    expect(seriesLog(g.k, g.state)).toEqual(log)
  })

  it('回退一步回到接下之前（讀檔會清掉回退的堆疊，所以和存讀分開測）', () => {
    const g = world()
    favor(g, 30)
    const before = stateHash(g.state)
    take(g, 'cm_cs_one')
    expect(members(g)).toEqual({ cm_cs_one: 'active', cm_cs_npc: 'waiting' })
    expect(g.undoSteps(1)).toBe(true)
    expect(stateHash(g.state)).toBe(before)
    expect(row(g)).toBeUndefined()
  })

  it('不變式 3675：同一個狀態，裝與不裝 series，成員事件的候選相同', () => {
    const ids = (g: Game) => eligibleEvents(g.k, g.state, scopeOf(g.k, 'street')!, 'walk').map((e) => e.id).sort()
    const a = world()
    const b = world({ without: ['series'] })
    for (const g of [a, b]) commit(g, [{ op: 'flag', key: 's:cs_ledger:one_done', value: true } as Change])
    expect(ids(a)).toEqual(ids(b))
    expect(ids(a)).toContain('ev_cs_ledger')
  })

  it('readSeries：壞的或沒有的 ext 當空的', () => {
    expect(readSeries({ ext: {} } as never)).toEqual({ bound: {}, done: {}, seen: [] })
    expect(readSeries({ ext: { series: [] } } as never)).toEqual({ bound: {}, done: {}, seen: [] })
  })
})
