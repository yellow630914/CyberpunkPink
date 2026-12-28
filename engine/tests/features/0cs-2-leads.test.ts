// 驗收測試：0cs-2A 線索、線索池與線索事件的引擎（features/leads）。
// 工單：dev/work/0cs-2-leads.md（「2A 引擎」的驗收 1～8；名稱與語意照該檔「介面（0cs 第 0 波定）」）。
// 不變式 3665～3667：做完（done）或過期（gone）的線索不會再出現在池裡；沒寫 random（含系列的線索）的不佔格；池只看「種子＋區＋週」（同一個狀態同一份池）。
// 整張的驗收（讀正式包）在 engine/tests/pending/0cs-2-leads.pack.test.ts（2B）。
//
// 世界的部分用 makeWorldGame（全部功能：2A 把 leadsFeature 加進 features/index.ts 之後它就在裡面，這裡不再另外加）。
// 假資料：蜂巢市場（tw_market）8 條隨機線索（事件 2、藏東西 2、只是知道 4），來源各寫死，免得測試跟著 board_pct 的擲骰跑。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Effect, Feature, Report } from '../../src'
import { weekNumberOf } from '../../src'
import type { Game } from '../../src/shell/game'
import { buyLeadDraft, leadBoard, leadLog, leadMarkers, leadsFeature, poolOf, readLeadDraft, readLeads } from '../../src/features/leads'
import { openEventOf } from '../../src/features/director'
import { feedView } from '../../src/features/social'
import { billsFeature } from '../../src/features/bills'
import { characterFeature } from '../../src/features/character'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationFeature } from '../../src/features/creation'
import { lewdFeature } from '../../src/features/lewd'
import { npcsFeature } from '../../src/features/npcs'
import { rosterFeature } from '../../src/features/roster'
import { BATTLE_SETUPS, CITY_PC, makeGame, makeWorldGame, meterFeature, passTime, roundTrip, standAt, stateHash, testMeter, walkTo } from '../../src/testkit'
import { MINI_PACK } from '../helpers/miniContent'

type Rec = Record<string, unknown>

// ---- 假資料 ----

const AT = { district: 'tw_hive', block: 'tw_market' }
const L = (id: string, o: Rec = {}): Rec => ({ id, hint: `${id} 的消息。`, kind: 'info', effects: [{ kind: 'flag', key: `cs_${id}`, value: true }], random: true, where: AT, ...o })
const EV_LEAD = { id: 'ev_cs_lead', scope: 'street', triggers: ['lead'], category: 'opportunity', text: '巷子裡有個不該在這裡的人。', options: [{ id: 'ok', text: '上前。', outcomes: { any: [{ kind: 'flag', key: 'cs_lead_met', value: true }] } }] }
const LEADS = [
  L('l_cs_ev1', { kind: 'event', event: 'ev_cs_lead', effects: undefined, source: 'board' }),
  L('l_cs_ev2', { kind: 'event', event: 'ev_cs_lead', effects: undefined, source: 'fixer' }),
  L('l_cs_st1', { kind: 'stash', effects: [{ kind: 'cash', amount: 10 }], source: 'board' }),
  L('l_cs_st2', { kind: 'stash', effects: [{ kind: 'cash', amount: 10 }], source: 'fixer' }),
  L('l_cs_in1', { source: 'board' }),
  L('l_cs_in2', { source: 'ask' }),
  L('l_cs_in3', { source: 'informant' }),
  L('l_cs_in4', { source: 'bridge' }),
  // 不進池的：沒寫 random（系列的線索也是這樣）
  { id: 'l_cs_fixed', hint: '指定的一條。', kind: 'info', effects: [{ kind: 'flag', key: 'cs_fixed', value: true }], where: { district: 'tw_hive' } },
]
const RULE = { id: 'default', cells: 6, empty_pct: 30, board_pct: 40, fixer_price: 50, ask_per_day: 1, informant_pct: 100, bridge_pct: 100, expire_note: false }
/** 街頭範圍加觸發點 lead（機率 0：只有 event_seed 放得進來；照 2A 對 engine/data/rules/event_scopes.json 的改法）。 */
const SCOPE = { id: 'street', triggers: { walk: 1, enter_block: 1, enter_bridge: 1, lead: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }
/** 市場的商行當「賣情報的地方」（設施種類 functions 有 info 才開 lead.buy）。 */
const SHOP_INFO = { id: 'fac_shop', name: '商店', functions: ['buy', 'info'] }

const pack = (o: { leads?: Rec[]; rule?: Rec; events?: Rec[] } = {}): ContentPack => ({
  id: 'cs_leads',
  content: { lead: o.leads ?? LEADS, lead_rule: [{ ...RULE, ...o.rule }], event: o.events ?? [EV_LEAD], event_scope: [SCOPE], facility_type: [SHOP_INFO] },
} as unknown as ContentPack)
const world = (o: { seed?: number; leads?: Rec[]; rule?: Rec; events?: Rec[] } = {}): Game =>
  makeWorldGame({ seed: o.seed ?? 7, content: [pack(o)], pc: CITY_PC, patch: { money: { cred: 500, cash: 300 } } }).game

const commit = (g: Game, changes: Change[], action = 'test.setup', extra: Rec = {}): Report[] =>
  g.commit({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' }, ...extra } as never)
const apply = (g: Game, list: Effect[]): Report[] => {
  const r = g.k.effects.resolve(list, { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  return commit(g, r.changes, 'event.test')
}
const known = (g: Game): string[] => Object.keys(readLeads(g.state).known).sort()
const kindOf = (id: string | null): string | undefined => (LEADS.find((l) => l.id === id)?.kind as string | undefined)
const week = (g: Game): number => weekNumberOf(g.state.time)
const money = (g: Game): number => g.state.money.cred + g.state.money.cash
const cond = (g: Game, c: Rec): boolean => g.k.conditions.test({ kind: 'lead', ...c } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as never)

/** 過到第 w 週（週一 06:00 換週）。 */
function toWeek(g: Game, w: number): void {
  while (week(g) < w) passTime(g, 1440)
}

/** 從這一週起找一週：池裡同時有 event 與 stash 兩種，回傳那一週。 */
function weekWith(g: Game, kinds: string[]): number {
  for (let w = week(g); w < week(g) + 40; w++) {
    const pool = poolOf(g.k, g.state, 'tw_hive', w)
    if (kinds.every((k) => pool.some((c) => kindOf(c.lead) === k))) return w
  }
  throw new Error(`40 週裡找不到同時有 ${kinds.join('、')} 的池`)
}

// ===================================================================================================================

describe('1. 線索池：純函式、6 格、約三成空著、每週換批', () => {
  it('同一週同一個狀態 poolOf 一樣（問幾次都一樣、存讀檔之後也一樣）；6 格；有線索的格都有位置（市場裡走得到的一格）', () => {
    const g = world()
    const a = poolOf(g.k, g.state, 'tw_hive')
    expect(a).toHaveLength(6)
    expect(poolOf(g.k, g.state, 'tw_hive')).toEqual(a)
    expect(poolOf(g.k, g.state, 'tw_hive', week(g))).toEqual(a)
    roundTrip(g, '池')
    expect(poolOf(g.k, g.state, 'tw_hive')).toEqual(a)
    for (const c of a) {
      if (c.lead === null) continue
      expect(c.place?.block).toBe('tw_market')
      expect(c.place?.cell).toHaveLength(2)
    }
    const ids = a.flatMap((c) => (c.lead ? [c.lead] : []))
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).not.toContain('l_cs_fixed')
  })

  it('200 週統計：空格比例接近 empty_pct（20%～40%）；週與週之間會換批；別的區是空的', () => {
    const g = world()
    let empty = 0
    const batches = new Set<string>()
    for (let w = 1; w <= 200; w++) {
      const pool = poolOf(g.k, g.state, 'tw_hive', w)
      empty += pool.filter((c) => c.lead === null).length
      batches.add(pool.map((c) => c.lead ?? '-').join(','))
    }
    expect(empty / 1200).toBeGreaterThan(0.2)
    expect(empty / 1200).toBeLessThan(0.4)
    expect(batches.size).toBeGreaterThan(20)
    expect(poolOf(g.k, g.state, 'tw_rust').every((c) => c.lead === null)).toBe(true)
  })
})

describe('2. 走進線索那一格', () => {
  it('event：那件事件在那一回合開起來（觸發點 lead）；stash：套效果；兩種都記 done、地圖標記消失、條件 lead 的 status 對', async () => {
    const g = world()
    toWeek(g, weekWith(g, ['event', 'stash']))
    standAt(g, 'tw_market', 'E1')
    const pool = poolOf(g.k, g.state, 'tw_hive')
    const stash = pool.find((c) => kindOf(c.lead) === 'stash')!
    const ev = pool.find((c) => kindOf(c.lead) === 'event')!

    // 先讀牆報得知（是牆報來源的才在牆報上；不是的用效果 clue 揭）：標記出現
    for (const c of [stash, ev]) apply(g, [{ kind: 'clue', lead: c.lead } as Effect])
    expect(cond(g, { id: stash.lead!, status: 'known' })).toBe(true)
    expect(cond(g, { id: stash.lead!, status: 'active' })).toBe(true)
    expect(leadMarkers(g.k, g.state, 'tw_market').map((m) => m.lead).sort()).toEqual([stash.lead!, ev.lead!].sort())

    const before = money(g)
    walkTo(g, stash.place!.cell)
    expect(money(g)).toBe(before + 10)
    expect(readLeads(g.state).done[stash.lead!]).toBeDefined()
    expect(cond(g, { id: stash.lead!, status: 'done' })).toBe(true)
    expect(cond(g, { id: stash.lead!, status: 'active' })).toBe(false)

    const reports = walkTo(g, ev.place!.cell)
    expect(openEventOf(g.state)?.event).toBe('ev_cs_lead')
    expect(reports.flatMap((r) => r.triggers ?? [])).toContainEqual({ point: 'lead', where: { lead: ev.lead!, district: 'tw_hive', block: 'tw_market' } })
    expect(readLeads(g.state).done[ev.lead!]).toBeDefined()
    expect(leadMarkers(g.k, g.state, 'tw_market')).toEqual([])
    // 做完的不會再出現在池裡（不變式）
    expect(poolOf(g.k, g.state, 'tw_hive').map((c) => c.lead)).not.toContain(stash.lead)
  })

  it('沒得知也算：踩到池裡那一格照樣觸發並記 done', () => {
    const g = world()
    toWeek(g, weekWith(g, ['stash']))
    standAt(g, 'tw_market', 'E1')
    const stash = poolOf(g.k, g.state, 'tw_hive').find((c) => kindOf(c.lead) === 'stash')!
    expect(known(g)).toEqual([])
    const before = money(g)
    walkTo(g, stash.place!.cell)
    expect(money(g)).toBe(before + 10)
    expect(readLeads(g.state).done[stash.lead!]).toBeDefined()
  })

  it('不變式 5004：沒得知的和已知的放在同一格：先開已知的（地圖有標記的）那一條，沒得知的留著，下次走到再開', () => {
    // 固定線索放哪一格由種子與 id 決定：找一條和池裡的 stash 同一格的
    const many = Array.from({ length: 400 }, (_, i) => ({ id: `l_cs_k${i}`, hint: `第 ${i} 條。`, kind: 'stash', effects: [{ kind: 'cash', amount: 1 }], where: AT }))
    const g = world({ leads: [...LEADS, ...many] })
    toWeek(g, weekWith(g, ['stash']))
    standAt(g, 'tw_market', 'E1')
    const pool = poolOf(g.k, g.state, 'tw_hive').find((c) => kindOf(c.lead) === 'stash')!
    apply(g, many.map((l) => ({ kind: 'clue', lead: l.id })) as never)
    const same = leadMarkers(g.k, g.state, 'tw_market').find((m) => m.cell[0] === pool.place!.cell[0] && m.cell[1] === pool.place!.cell[1])!
    expect(same, '400 條裡要有一條同格').toBeDefined()
    walkTo(g, pool.place!.cell)
    expect(readLeads(g.state).done[same.lead]).toBeDefined()
    expect(readLeads(g.state).done[pool.lead!]).toBeUndefined()
  })
})

describe('2b. 事件開不起來時不記 done', () => {
  // 不變式 3680：事件現在開不起來（when、where、requires 不合）時，走到線索那一格不記 done，線索留著。
  // 事件的 when（時段）不合：走到那一格不開事件、不記 done、標記還在；時段對了再走過去才開
  it('時段不合：線索留著（done 沒記、標記在、事件沒開）；時段對了走過去才開起來並記 done', () => {
    const NIGHT = ['prime', 'late']
    const inNight = (g: Game): boolean => g.k.conditions.test({ kind: 'time', segment: NIGHT } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as never)
    const only = LEADS.filter((l) => l.id === 'l_cs_ev1' || l.id === 'l_cs_in1').map((l) => (l.id === 'l_cs_ev1' ? { ...l, event: 'ev_cs_night' } : l))
    const g = world({ leads: only, events: [{ ...EV_LEAD, id: 'ev_cs_night', when: { time: NIGHT } }] })
    toWeek(g, weekWith(g, ['event']))
    const pass = (want: boolean): void => {
      for (let i = 0; i < 48 && inNight(g) !== want; i++) passTime(g, 60)
      expect(inNight(g)).toBe(want)
    }
    standAt(g, 'tw_market', 'E1')
    const ev = poolOf(g.k, g.state, 'tw_hive').find((c) => c.lead === 'l_cs_ev1')!
    apply(g, [{ kind: 'clue', lead: ev.lead } as Effect])
    pass(false)
    walkTo(g, ev.place!.cell)
    expect(openEventOf(g.state)).toBeFalsy()
    expect(readLeads(g.state).done[ev.lead!]).toBeUndefined()
    expect(cond(g, { id: ev.lead!, status: 'active' })).toBe(true)
    expect(leadMarkers(g.k, g.state, 'tw_market').map((m) => m.lead)).toContain(ev.lead)
    pass(true)
    standAt(g, 'tw_market', 'E1')
    walkTo(g, ev.place!.cell)
    expect(openEventOf(g.state)?.event).toBe('ev_cs_night')
    expect(readLeads(g.state).done[ev.lead!]).toBeDefined()
  })
})

describe('3. 打聽與效果 clue', () => {
  it('自由行動 rumor 成功的參考範圍是 clue { from: ask }；同一天第二次不給，隔天再給', () => {
    const g = world()
    const rumor = g.k.content.get('action_kind', 'rumor') as { hint?: { success?: unknown[] } } | undefined
    expect(rumor?.hint?.success).toContainEqual({ kind: 'clue', from: 'ask' })
    standAt(g, 'tw_market', 'E1')
    apply(g, [{ kind: 'clue', from: 'ask' } as Effect])
    expect(known(g)).toHaveLength(1)
    expect(Object.values(readLeads(g.state).known)[0]!.from).toBe('ask')
    apply(g, [{ kind: 'clue', from: 'ask' } as Effect])
    expect(known(g)).toHaveLength(1)
    passTime(g, 1440)
    apply(g, [{ kind: 'clue', from: 'ask' } as Effect])
    expect(known(g)).toHaveLength(2)
  })

  it('clue {} 揭所在這一區這一批還沒得知的；clue { lead } 揭指定的（不在池裡的也可以）；clue { district } 揭那一區的；沒有可揭的退回一則傳聞', () => {
    const g = world()
    standAt(g, 'tw_market', 'E1')
    const inPool = poolOf(g.k, g.state, 'tw_hive').flatMap((c) => (c.lead ? [c.lead] : []))
    apply(g, [{ kind: 'clue' } as Effect])
    expect(known(g)).toHaveLength(1)
    expect(inPool).toContain(known(g)[0])
    apply(g, [{ kind: 'clue', lead: 'l_cs_fixed' } as Effect])
    expect(known(g)).toContain('l_cs_fixed')
    expect(g.state.flags.cs_fixed).toBe(true) // info：得知時就套效果
    // 鏽帶沒有線索：退回傳聞（不報錯、沒有新的已知）
    const n = known(g).length
    const r = apply(g, [{ kind: 'clue', district: 'tw_rust' } as Effect])
    expect(known(g)).toHaveLength(n)
    expect(r[0]!.outcome.summary.length + JSON.stringify(r[0]!.timeline).length).toBeGreaterThan(0)
    // 格式：查不到的線索是錯誤
    expect(g.k.effects.resolve([{ kind: 'clue', lead: 'l_nosuch' }] as never, { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never).errors).not.toEqual([])
  })
})

describe('4. rumor 沒寫 text：先揭線索（掛鉤 director.rumor）', () => {
  it('有可揭的線索時揭一條；沒有時照舊挑 buzz（沒有新的已知、不報錯）', () => {
    const g = world()
    standAt(g, 'tw_market', 'E1')
    apply(g, [{ kind: 'rumor' } as Effect])
    expect(known(g)).toHaveLength(1)
    standAt(g, 'tw_yard', 'E1')
    apply(g, [{ kind: 'rumor' } as Effect])
    expect(known(g)).toHaveLength(1)
  })
})

describe('5. 線人、讀橋、中間人', () => {
  it('線人：channel.weekly 的報告裡有 channel.source 那一拍時照 informant_pct 給一條（100 給、0 不給）', () => {
    const informant = (pct: number) => {
      const g = world({ rule: { informant_pct: pct } })
      standAt(g, 'tw_market', 'E1')
      commit(g, [], 'channel.weekly', { timeline: [{ tag: 'channel.source', text: '線人帶來一段素材。', data: {} }] })
      return known(g)
    }
    expect(informant(100)).toHaveLength(1)
    expect(informant(0)).toEqual([])
  })

  it('讀橋：現實的戰鬥我方贏、對手是有橋的人（沒有 unbridged 標籤、感載上限大於 0）時照 bridge_pct 給一條（k.battle.onEnd）', () => {
    const read = (pct: number, outcome: string) => {
      const g = world({ rule: { bridge_pct: pct } })
      standAt(g, 'tw_market', 'E1')
      g.startBattle(BATTLE_SETUPS.encounter(1))
      const extras = g.k.battle.endExtras({ k: g.k as never, state: g.state, battle: g.state.battle!, outcome })
      const changes = extras.flatMap((x) => x.changes ?? [])
      return changes.some((c) => JSON.stringify(c).includes('l_cs_'))
    }
    expect(read(100, 'win')).toBe(true)
    expect(read(0, 'win')).toBe(false)
    expect(read(100, 'lose')).toBe(false)
  })

  it('中間人：站在 functions 有 info 的設施上有用途 lead.buy；花 fixer_price 得知一條 source fixer 的；錢不夠或沒得買時擋下', () => {
    const g = world()
    standAt(g, 'tw_market', 'F1')
    const use = g.gridView()!.here.uses.find((u) => u.id === 'lead.buy')
    expect(use).toBeDefined()
    expect(use!.block).toBeNull()
    const before = money(g)
    g.commit(buyLeadDraft(g.k, g.state))
    expect(money(g)).toBe(before - 50)
    expect(known(g)).toHaveLength(1)
    expect(LEADS.find((l) => l.id === known(g)[0])!.source).toBe('fixer')
    expect(Object.values(readLeads(g.state).known)[0]!.from).toBe('fixer')
    // 別的設施（碼頭）沒有這個用途
    standAt(g, 'tw_market', 'F2')
    expect(g.gridView()!.here.uses.some((u) => u.id === 'lead.buy')).toBe(false)
  })

  it('牆報：leadBoard 列這一區這一批 source board 的；讀了算得知（lead.read）', () => {
    const g = world()
    const board = leadBoard(g.k, g.state, { district: 'tw_hive' })
    const pool = poolOf(g.k, g.state, 'tw_hive').flatMap((c) => (c.lead ? [c.lead] : []))
    expect(board.map((b) => b.id).sort()).toEqual(pool.filter((id) => LEADS.find((l) => l.id === id)!.source === 'board').sort())
    if (board.length === 0) return
    const first = board[0]!
    expect(first.hint).toBe(`${first.id} 的消息。`)
    const r = g.commit(readLeadDraft(g.k, g.state, first.id))
    expect(r.some((x) => x.action === 'lead.read')).toBe(true)
    expect(known(g)).toContain(first.id)
    expect(leadBoard(g.k, g.state, { district: 'tw_hive' }).map((b) => b.id)).not.toContain(first.id)
  })
})

describe('6. 動態牆：公開的線索列成城市傳聞，不算得知', () => {
  it('feedView 有這一區這一批 source board 的線索（字是 hint）；看完 leadLog 沒有變', () => {
    const g = world()
    toWeek(g, weekWith(g, ['stash']))
    standAt(g, 'tw_market', 'E1')
    const board = leadBoard(g.k, g.state, { district: 'tw_hive' })
    const log = leadLog(g.k, g.state)
    const texts = feedView(g.k, g.state).filter((p) => p.source === 'rumor').map((p) => p.text)
    for (const b of board) expect(texts).toContain(b.hint)
    expect(leadLog(g.k, g.state)).toEqual(log)
    expect(known(g)).toEqual([])
  })
})

describe('7. 生命軌跡 result.clue.lead', () => {
  const districtKind: Feature = { id: 'lp_district', install(k) { k.content.defineKind({ kind: 'district', owner: 'lp_district', validate: () => [] }) } }
  const hostility = meterFeature(testMeter({ kind: 'hostility', name: '敵對值', keyed: 'faction' }))
  const PACK = {
    id: 'cs_lp',
    content: {
      origin: [{ id: 'biker', name: '車族', line: '荒地上的人', skill_bonus: { stealth: 1 }, status: 'unregistered', home: 'd_port', favor: { choose_one: ['rouge'], value: 25 }, perk: 'origin_oldport', roster: ['npc_ray'] }],
      district: [{ id: 'd_port', name: '舊港' }],
      lifepath_entry: [{ id: 'inc_lead', table: 'incident', text: '看見過一扇門開著', result: { clue: { text: '那扇門每隔幾週會在夜裡開一次。', lead: 'l_cs_door' } } }],
      lead: [{ id: 'l_cs_door', hint: '那扇門每隔幾週會在夜裡開一次。', kind: 'info', effects: [{ kind: 'flag', key: 'cs_door', value: true }] }],
    },
  } as unknown as ContentPack
  const draft: CreationDraft = {
    name: '露', gender: 'female', age: 22, origin: 'biker',
    attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
    skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'], lifepath: { incident: 'inc_lead' },
  } as CreationDraft

  it('建角提交後那條已知（from lifepath）、在 leadLog 裡；不是變成一句傳聞', () => {
    const features = [characterFeature, lewdFeature, npcsFeature, rosterFeature, billsFeature, districtKind, hostility, creationFeature, leadsFeature]
    const g = makeGame({ scenario: 'beforeCreation', features, content: [MINI_PACK, PACK], seed: 11 }).game
    g.commit(buildCreationReport(g.k, g.state, draft))
    expect(readLeads(g.state).known.l_cs_door).toBeDefined()
    expect(leadLog(g.k, g.state).known.map((r) => r.id)).toContain('l_cs_door')
    expect(g.state.flags.cs_door).toBe(true)
  })
})

describe('8. 存檔來回、回退一步、過期', () => {
  it('得知之後存讀一致；回退一步回到得知之前', () => {
    const g = world()
    standAt(g, 'tw_market', 'E1')
    apply(g, [{ kind: 'clue' } as Effect])
    roundTrip(g, '得知一條')
    const before = stateHash(g.state)
    apply(g, [{ kind: 'clue' } as Effect])
    expect(g.undoSteps(1)).toBe(true)
    expect(stateHash(g.state)).toBe(before)
  })

  it('隨機池的線索得知之後沒做，過週一換批時過期（gone）；過期的不再出現在池裡', () => {
    const g = world()
    standAt(g, 'tw_market', 'E1')
    apply(g, [{ kind: 'clue' } as Effect])
    const id = known(g)[0]!
    toWeek(g, week(g) + 1)
    expect(readLeads(g.state).gone[id]).toBeDefined()
    expect(readLeads(g.state).known[id]).toBeUndefined()
    expect(cond(g, { id, status: 'gone' })).toBe(true)
    for (let w = week(g); w < week(g) + 30; w++) expect(poolOf(g.k, g.state, 'tw_hive', w).map((c) => c.lead)).not.toContain(id)
  })

  it('readLeads：壞的或沒有的 ext 當空的', () => {
    expect(readLeads({ ext: {} } as never)).toEqual({ known: {}, done: {}, gone: {}, asked: null })
    expect(readLeads({ ext: { leads: 3 } } as never)).toEqual({ known: {}, done: {}, gone: {}, asked: null })
  })
})
