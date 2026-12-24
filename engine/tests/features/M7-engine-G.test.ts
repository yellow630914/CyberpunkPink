// dev/work/M7-engine-G.md（事件批次轉換卡住的引擎缺口；2026-12-05）的驗收。不變式 2180～2494（佔位的空號，搬到 M7-engine-G 那一節）。
// 規格：dev/adr/0052；dev/work/IMP-25.md BL1、BL2、BL3、BL7、BL10 與總指揮審定；dev/work/DOC-EV1.md BM5、BM6、BM7、BM9 與總指揮審定；
//       MEDIA 1.2、COMMISSION_TEMPLATES 直播目標、EVENTS 2.1、2.2、2.4、3.1、4.1、DATA 第 4、5 節、9.2 節。
// 跑法：npx vitest run tests/features/M7-engine-G.test.ts

import { describe, expect, it } from 'vitest'
import type { BattleSetup, ContentPack, GameState, ReportDraft, TimelineBeat } from '../../src'
import { ActionBlocked, areaGrade, commitReport, effectCtx } from '../../src'
import { allFeatures } from '../../src/features'
import { eventBodyProblems, resolveBody } from '../../src/features/director'
import type { EventBodyFields, EventEntry, Scope } from '../../src/features/director'
import { swapRoles } from '../../src/features/director/body'
import { DEFAULT_FIGHT_RANKS, eligibleEvents, eventProblems, fightRanksFor, ruleProblems as eventRuleProblems, scopeProblems } from '../../src/features/director/model'
import { defaultFoes } from '../../src/features/director/run'
import { DEFAULT_RENT_CREDITOR, rentCreditor, ruleProblems as homeRuleProblems } from '../../src/features/home/model'
import { eventHits, eventsOf } from '../../src/features/live'
import { EVENTS as LIVE_EVENTS, filterKey, goalCount, goalMet, goalProblems, hitMatches, readGoal } from '../../src/features/live/model'
import type { War } from '../../src/features/opinion'
import { concede, opinionFeature, playCard } from '../../src/features/opinion'
import { blockTrigger } from '../../src/features/world'
import { blockProblems } from '../../src/features/world/model'
import type { BlockEntry } from '../../src/features/world'
import { CORE_PACK } from '../../data'
import { METER_CONTENT, makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const full = () => makeGame({ features: allFeatures(), content: [CORE_PACK] } as never)
const beat = (tag: string, data: Rec = {}): TimelineBeat => ({ layer: 'meat', text: tag, tag, data })
const draftOf = (action: string, timeline: TimelineBeat[] = [], changes: ReportDraft['changes'] = []): ReportDraft => ({
  kind: 'event', action, location: {}, party: [], timeline, changes, outcome: { result: 'ok', summary: action },
})
const reason = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked || e instanceof Error) return e.message; throw e }
  return ''
}
const ok = { text: '一句話。', scope: ['commission'] }
const noBattle = { battle: null } as unknown as GameState

// =================================================================================================================================
// BL1：直播目標的二十九個事件名
// =================================================================================================================================
describe('不變式 2180：直播目標的事件多十一種、check 多 key、stage、value_min、value_max 四種篩選（格式）', () => {
  it('十一種新的事件都在封閉清單裡；副本模板接不上的十八種不在（改寫成接得上的，見 COMMISSION_TEMPLATES）', () => {
    for (const ev of ['stage_without_link', 'link_held', 'decisive_without_combat', 'item_secured', 'decisive_clear', 'ally_overload', 'host_result', 'opinion_cells_cleared', 'opinion_win_with_fake', 'opinion_cell_held_end', 'opinion_wind_end']) {
      expect(LIVE_EVENTS as readonly string[]).toContain(ev)
      expect(goalProblems({ ...ok, check: { event: ev } })).toEqual([])
    }
    // target_down_before_others 在高優先第 2 項接上了（engine/tests/features/high-2-stream-goals.test.ts）
    for (const ev of ['carrier_hit', 'escortee_hit', 'taste_hit_all', 'lace_alarm', 'link_count', 'branch_taken']) expect(goalProblems({ ...ok, check: { event: ev } }).join()).toContain('check.event')
  })

  it('key 只給帶鍵的事件、stage 只能是 decisive 而且只給帶決定性標記的、value_min／value_max 只給帶一個數字的；value_min 不能大於 value_max', () => {
    expect(goalProblems({ ...ok, check: { event: 'link_held', key: 'city_watching' } })).toEqual([])
    expect(goalProblems({ ...ok, check: { event: 'crit', key: 'x' } }).join()).toContain('check.key 只有帶鍵的事件')
    expect(goalProblems({ ...ok, check: { event: 'ally_overload', stage: 'decisive', count_max: 0 } })).toEqual([])
    expect(goalProblems({ ...ok, check: { event: 'ally_overload', stage: 'last' } }).join()).toContain("只能是 'decisive'")
    expect(goalProblems({ ...ok, check: { event: 'alert_reach', value: 60, stage: 'decisive' } }).join()).toContain('check.stage 只有')
    expect(goalProblems({ ...ok, check: { event: 'decisive_clear', value_max: 3 } })).toEqual([])
    expect(goalProblems({ ...ok, check: { event: 'crit', value_min: 1 } }).join()).toContain('check.value_min 只有帶一個數字的事件')
    expect(goalProblems({ ...ok, check: { event: 'host_result', value_min: 90, value_max: 80 } }).join()).toContain('value_min 不能大於 value_max')
    // 帶一個數字的事件不收 value（那是門檻事件的寫法）
    expect(goalProblems({ ...ok, check: { event: 'host_result', value: 'delighted' } }).join()).toContain('value_min、value_max')
    expect(readGoal({ id: 'g', ...ok, check: { event: 'opinion_wind_end', stage: 'decisive', value_min: 3 } } as never)!.check).toEqual({ event: 'opinion_wind_end', stage: 'decisive', value_min: 3 })
  })
})

describe('不變式 2181：有篩選的目標另外記次數（filterKey）；live.add 照這一場的目標一條一條對；帶一個數字的事件不記最高值', () => {
  it('filterKey 同樣的條件同一個鍵；hitMatches 看事件、結果、鍵、決定性、數字範圍（含兩端）', () => {
    expect(filterKey({ event: 'crit' })).toBeUndefined()
    expect(filterKey({ event: 'opinion_result', value: 'major' })).toBeUndefined()
    expect(filterKey({ event: 'opinion_result', value: 'major', stage: 'decisive' })).toBe('opinion_result?value=major&stage=decisive')
    expect(filterKey({ event: 'decisive_clear', value_max: 3 })).toBe('decisive_clear?max=3')
    const fast = { event: 'decisive_clear', value_max: 3 }
    expect(hitMatches(fast, { event: 'decisive_clear', value: 3 })).toBe(true)
    expect(hitMatches(fast, { event: 'decisive_clear', value: 4 })).toBe(false)
    expect(hitMatches(fast, { event: 'decisive_clear' })).toBe(false)
    expect(hitMatches({ event: 'link_held', key: 'a' }, { event: 'link_held', key: 'b' })).toBe(false)
    expect(hitMatches({ event: 'ally_down', stage: 'decisive' }, { event: 'ally_down' })).toBe(false)
    expect(hitMatches({ event: 'ally_down', stage: 'decisive' }, { event: 'ally_down', decisive: true })).toBe(true)
    expect(goalCount(fast, { decisive_clear: 5, 'decisive_clear?max=3': 1 })).toBe(1)
    expect(goalMet({ event: 'ally_down', stage: 'decisive', count_max: 0 }, { ally_down: 2 })).toBe(true)
  })

  it('直接寫 live.add：合篩選的記在 filterKey、同樣的條件只記一次；帶一個數字的 value 不進 peak', () => {
    const { game } = full()
    const goal = (id: string, check: Rec) => ({ id, text: id, heat: 3, tip: 0, done: false, check })
    game.state.ext.live = {
      session: {
        id: 'lv1', mode: 'activity', template: 'st_commission', by: 'pc', where: {}, heat: 0, highlights: [], counts: {}, from: {}, tips: 0, host: { kind: 'commission', id: 'c1' },
        goals: [goal('fast', { event: 'decisive_clear', value_max: 3 }), goal('fast2', { event: 'decisive_clear', value_max: 3 }), goal('link', { event: 'link_held', key: 'city_watching' })],
      },
      seq: 1, log: [],
    }
    commitReport(game.k, game.state, draftOf('test.probe', [], [{
      op: 'live.add', heat: 0, tips: 0,
      events: [{ event: 'decisive_clear', heat: 0, report: 'r1', value: 5 }, { event: 'decisive_clear', heat: 0, report: 'r1', value: 2 }, { event: 'link_held', heat: 0, report: 'r1', key: 'city_watching' }, { event: 'link_held', heat: 0, report: 'r1', key: 'other' }],
    } as never]))
    const ses = (game.state.ext.live as Rec).session
    expect(ses.counts).toEqual({ decisive_clear: 2, 'decisive_clear?max=3': 1, link_held: 2, 'link_held?key=city_watching': 1 })
    expect(ses.peak).toBeUndefined()
    expect(goalMet(ses.goals[0].check, ses.counts, ses.peak)).toBe(true)
    expect(reason(() => commitReport(game.k, game.state, draftOf('test.probe', [], [{ op: 'live.add', heat: 0, tips: 0, events: [{ event: 'link_held', heat: 0, report: 'r', key: 3 }] } as never])))).toContain('key')
  })
})

describe('不變式 2182：戰鬥的事件帶 decisive；ally_overload、decisive_clear（打贏決定性的那一場，value 是回合數）', () => {
  const battleChange = (ext: Rec, round = 3): ReportDraft['changes'] => [{ op: 'battle', state: { round, units: {}, origin: { escapable: false, ext } } } as never]
  it('origin.ext.decisive 是 true 的戰鬥：每一個事件帶 decisive；打贏那一拍多一個 decisive_clear', () => {
    const d = draftOf('battle.step', [beat('overload', { target: 'a1' }), beat('overload', { target: 'f1' }), beat('battle.end', { outcome: 'win' })], battleChange({ commission: 'c1', decisive: true }, 3))
    expect(eventsOf(noBattle, d)).toEqual(['ally_overload', 'overload_foe', 'battle_won', 'decisive_clear'])
    const k = full().game.k
    expect(eventHits(k, noBattle, d)).toEqual([
      { event: 'ally_overload', decisive: true }, { event: 'overload_foe', decisive: true }, { event: 'battle_won', decisive: true }, { event: 'decisive_clear', value: 3, decisive: true },
    ])
  })
  it('不是決定性的戰鬥：不帶 decisive、打贏沒有 decisive_clear；battle.end 重述的那一份照舊不算', () => {
    const d = draftOf('battle.step', [beat('battle.end', { outcome: 'win' })], battleChange({ commission: 'c1' }))
    expect(eventHits(full().game.k, noBattle, d)).toEqual([{ event: 'battle_won' }])
    expect(eventsOf(noBattle, { ...d, action: 'battle.end' })).toEqual([])
  })
})

describe('不變式 2183：副本里程碑那一拍（last、gained、fought、goal、alert）對出 stage_without_link、link_held、decisive_without_combat、item_secured', () => {
  const ms = (data: Rec) => draftOf('commission.milestone', [beat('commission.milestone', { id: 'c1', stage: 1, face: 'meat', ...data })])
  it('不是最後一段、沒拿到連動：stage_without_link；拿到的每一個是 link_held（key 是 id）', () => {
    expect(eventHits(full().game.k, noBattle, ms({ last: false, gained: [], fought: true, alert: 10 }))).toEqual([{ event: 'stage_done' }, { event: 'stage_without_link' }])
    expect(eventHits(full().game.k, noBattle, ms({ last: false, gained: ['lk_a', 'lk_b'], fought: false, alert: 0 }))).toEqual([{ event: 'stage_done' }, { event: 'link_held', key: 'lk_a' }, { event: 'link_held', key: 'lk_b' }])
  })
  it('最後一段：stage_done 帶 decisive；現實面沒打贏過一場是 decisive_without_combat；目標是 take 的帶 item_secured（value 是警戒）', () => {
    expect(eventHits(full().game.k, noBattle, ms({ last: true, gained: [], fought: false, goal: 'take', alert: 25 }))).toEqual([
      { event: 'stage_done', decisive: true }, { event: 'decisive_without_combat', decisive: true }, { event: 'item_secured', value: 25, decisive: true },
    ])
    expect(eventsOf(noBattle, ms({ last: true, gained: [], fought: true }))).toEqual(['stage_done'])
    // 沒有那一拍（舊的報告、別的功能重述）只有 stage_done
    expect(eventsOf(noBattle, draftOf('commission.milestone'))).toEqual(['stage_done'])
  })
})

// ---- 輿論戰（同 M7-engine-followups-4 的小世界） ----
const OP_PACK: ContentPack = {
  id: 'eg_op',
  content: {
    topic: [{ id: 'tp_x', name: '測試議題', kind: 'ignite', scores: { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }, involves: { factions: ['f_alpha'], people: [], types: ['scandal'] } }],
    pr_opponent: [{ id: 'pr_two', name: '強度 2 的對手', start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }], strength: 2 }],
    opinion_card: [{ id: 'card_fake', name: '假料', kind: 'fuel', cost: 1, voice: 5, fake: true }, { id: 'card_true', name: '真料', kind: 'fuel', cost: 1, voice: 2 }],
  },
}
const opGame = () => makeGame({
  features: [opinionFeature], content: [METER_CONTENT, OP_PACK], seed: 7,
  actors: [makeActor({ id: 'bud', name: '夥伴', role: 'companion' })], patch: { time: { day: 3, hour: 10, minute: 0 } },
}).game
const warOf = (g: ReturnType<typeof opGame>): War => (g.state.ext.opinion as { war: War }).war

describe('不變式 2184：輿論戰結果那一拍帶棋盤收尾（decisive、wind、cells_you、cells_foe、fakes）；對出四種事件', () => {
  it('打過一張假料再認輸：fakes 是 1、不是決定性的一場；結果那一拍的資料與對出的事件', () => {
    const g = opGame()
    g.launch('opinion', { topic: 'tp_x', foe: 'pr_two' })
    warOf(g).hand = ['card_fake', 'card_true']
    g.commit(playCard(g.k, g.state, { index: 0 }))
    expect(warOf(g).moves_used['war:fake']).toBe(1)
    const end = concede(g.k, g.state)
    const data = end.timeline.find((b) => b.tag === 'opinion.result')!.data as Rec
    expect(data).toMatchObject({ outcome: 'lost', decisive: false, fakes: 1, wind: warOf(g).wind })
    expect(Array.isArray(data.cells_you) && typeof data.cells_foe === 'number').toBe(true)
  })
  it('由資料對出：對手一格都沒有（沒輸）、贏了而且打過假料、結束時佔著的每一格（key）、風向（value）；decisive 跟著', () => {
    const d = draftOf('opinion.end', [beat('opinion.result', { outcome: 'major', decisive: true, wind: 3, cells_you: ['kaleido', 'sakura'], cells_foe: 0, fakes: 2 })])
    expect(eventHits(full().game.k, noBattle, d)).toEqual([
      { event: 'opinion_result', value: 'major', decisive: true }, { event: 'opinion_cells_cleared', decisive: true }, { event: 'opinion_win_with_fake', decisive: true },
      { event: 'opinion_cell_held_end', key: 'kaleido', decisive: true }, { event: 'opinion_cell_held_end', key: 'sakura', decisive: true }, { event: 'opinion_wind_end', value: 3, decisive: true },
    ])
    // 輸了：沒有 cells_cleared、沒有 win_with_fake
    const lost = draftOf('opinion.end', [beat('opinion.result', { outcome: 'lost', wind: -2, cells_you: [], cells_foe: 0, fakes: 1 })])
    expect(eventsOf(noBattle, lost)).toEqual(['opinion_result', 'opinion_wind_end'])
  })
})

describe('不變式 2185：場景結束那一拍對出 host_result（value 是契合，獨角戲是節奏；key 是評價那一級）', () => {
  it('契合與節奏', () => {
    expect(eventHits(full().game.k, noBattle, draftOf('scene.end', [beat('scene.end', { reason: 'done', fit: 88, rating: 'unforgettable' })]))).toEqual([{ event: 'scene_end' }, { event: 'host_result', value: 88, key: 'unforgettable' }])
    expect(eventHits(full().game.k, noBattle, draftOf('scene.end', [beat('scene.end', { reason: 'done', solo: true, pace: 40, rating: 'fair' })]))).toEqual([{ event: 'scene_end' }, { event: 'host_result', value: 40, key: 'fair' }])
    expect(eventsOf(noBattle, draftOf('scene.end'))).toEqual(['scene_end'])
  })
})

// =================================================================================================================================
// BL10：inherit 的角色對換
// =================================================================================================================================
const k0 = () => full().game.k
const swapEvent = (stage1: Rec, cast: Rec[] = [{ role: 'a', npc: 'npc_x' }, { role: 'b', npc: 'npc_y' }]): EventBodyFields => ({
  id: 'ev_swap', scope: 'street', triggers: ['walk'], cast,
  versions: {
    default: {
      text: '開頭 $a。',
      stages: [{ text: '第一段，$a 看著你。', options: [{ id: 'go', text: '跟 $a 走', outcomes: { any: [{ kind: 'affinity', key: '$a', amount: 2 }, { kind: 'flag', key: 'met_$a' }] }, adult_scene: { when: 'always', circles: [['$pc', '$a']] } }] }],
    },
    masc: { text: 'masc', stages: [{ inherit: 'default.stages.0', ...stage1 }] },
  },
} as unknown as EventBodyFields)

describe('不變式 2186：stage.swap 只換繼承來的正文與選項（同時換）；鍵與值要是 cast 的 role 或 pc；只能和 inherit 一起寫', () => {
  it('$a 換成 $b：整個字串、結尾的 _$鍵、句子裡夾著的都換；選項 id 不換；這一段的 adult_scene 在換過之後蓋上', () => {
    const r = resolveBody(swapEvent({ swap: { a: 'b' }, adult_scene: { role: 'none' } }), 'masc')
    expect(typeof r).not.toBe('string')
    const st = (r as Rec).stages[0]
    expect(st.text).toBe('第一段，$b 看著你。')
    expect(st.options[0]).toMatchObject({ id: 'go', text: '跟 $b 走', outcomes: { any: [{ kind: 'affinity', key: '$b', amount: 2 }, { kind: 'flag', key: 'met_$b' }] }, adult_scene: { when: 'always', circles: [['$pc', '$b']], role: 'none' } })
    // default 那一段沒有被動到
    expect((resolveBody(swapEvent({ swap: { a: 'b' } }), 'default') as Rec).stages[0].options[0].text).toBe('跟 $a 走')
  })
  it('對調：{ a: b, b: a } 一次換完；這一段自己寫的 options 不換', () => {
    expect(swapRoles({ x: '$a 與 $b', y: ['$a', '$b'] }, { a: 'b', b: 'a' })).toEqual({ x: '$b 與 $a', y: ['$b', '$a'] })
    const own = resolveBody(swapEvent({ swap: { a: 'b' }, options: [{ id: 'mine', text: '找 $a', outcomes: { any: [] } }] }), 'masc') as Rec
    expect(own.stages[0].options[0].text).toBe('找 $a')
  })
  it('格式：不是登場角色、換成自己、沒有 inherit 的 swap 都擋下；cast 沒有 b 時換成 b 也擋', () => {
    const k = k0()
    expect(eventBodyProblems(k, swapEvent({ swap: { a: 'b' } }), 'load')).toEqual([])
    expect(eventBodyProblems(k, swapEvent({ swap: { a: 'c' } }), 'load').join()).toContain('要換成登場角色')
    expect(eventBodyProblems(k, swapEvent({ swap: { z: 'a' } }), 'load').join()).toContain('不是登場角色')
    expect(eventBodyProblems(k, swapEvent({ swap: { a: 'a' } }), 'load').join()).toContain('換成自己')
    expect(eventBodyProblems(k, swapEvent({ swap: { a: 'b' } }, [{ role: 'a', npc: 'npc_x' }]), 'load').join()).toContain('要換成登場角色')
    const noInherit = { id: 'e', scope: 'street', triggers: ['walk'], cast: [{ role: 'a', npc: 'n' }, { role: 'b', npc: 'm' }], text: 't', stages: [{ text: 's', options: [{ text: 'o', outcomes: { any: [] } }], swap: { a: 'b' } }] } as unknown as EventBodyFields
    expect(eventBodyProblems(k, noInherit, 'load').join()).toContain('swap 只能和 inherit 一起寫')
  })
})

// =================================================================================================================================
// BL7：事件戰鬥的預設敵人
// =================================================================================================================================
describe('不變式 2187：簡寫的戰鬥指示（沒寫 foes）：等級、位階、勢力的預設；挑不到退成 none；director.grade 取最高', () => {
  const base = (): BattleSetup => ({ mode: 'meat', allies: [], foes: [], origin: { escapable: true, ext: { event: 'ev_x' } } })
  it('都沒寫：區的等級、2 雜兵＋1 精英、沒有勢力；seed 是 event/<id>/r<序號>/<第幾個>', () => {
    const { game } = full()
    const s = defaultFoes(game.k, game.state, 'ev_x', { kind: 'fight' }, base())
    const g = areaGrade(game.k, game.state)
    expect(s.grade).toBe(g)
    const refs = DEFAULT_FIGHT_RANKS.map((rank, i) => ({ from: 'enemy_pick', faction: 'none', grade: g, rank, seed: `event/ev_x/r${game.state.seq.report + 1}/${i + 1}` }))
    // 第一個帶著同場其他人（整場都不攻擊時換掉他；fix-v014 L3）
    expect(s.foes).toEqual([{ ...refs[0], mates: refs.slice(1) }, ...refs.slice(1)])
  })
  it('指示寫的優先；director.fight 回答的 grade 次之；再來是 director.grade 的最高；挑不到這個勢力退成 none', () => {
    const { game } = full()
    const hooks = game.k.hooks as unknown as { on: (name: string, owner: string, fn: () => unknown) => void }
    hooks.on('director.grade', 'test_a', () => ({ grade: 3 }))
    hooks.on('director.grade', 'test_b', () => ({ grade: 4 }))
    expect(defaultFoes(game.k, game.state, 'ev_x', { kind: 'fight', ranks: ['boss'] }, base())).toMatchObject({ grade: 4, foes: [{ rank: 'boss', grade: 4 }] })
    expect(defaultFoes(game.k, game.state, 'ev_x', { kind: 'fight' }, { ...base(), grade: 2 } as BattleSetup).grade).toBe(2)
    expect(defaultFoes(game.k, game.state, 'ev_x', { kind: 'fight', grade: 5 }, { ...base(), grade: 2 } as BattleSetup).grade).toBe(5)
    expect(defaultFoes(game.k, game.state, 'ev_x', { kind: 'fight', faction: 'eden', grade: 2 }, base()).foes.every((f) => (f as Rec).faction === 'eden')).toBe(true)
    expect(defaultFoes(game.k, game.state, 'ev_x', { kind: 'fight', faction: 'zz_nobody', grade: 2 }, base()).foes.every((f) => (f as Rec).faction === 'none')).toBe(true)
  })
  it('委託副本：人站在這件委託的地圖上時 director.grade 回答委託的等級；離開那張地圖就不回答', () => {
    const { game } = full()
    game.state.ext.commission = { def: { id: 'c_x', grade: 'V', stages: [] }, stage: 1, step: 'play', map: 'm_cm' }
    game.state.maps.at = { map: 'm_cm', x: 0, y: 0 } as never
    expect(defaultFoes(game.k, game.state, 'ev_x', { kind: 'fight' }, base()).grade).toBe(5)
    game.state.maps.at = { map: 'm_other', x: 0, y: 0 } as never
    expect(defaultFoes(game.k, game.state, 'ev_x', { kind: 'fight' }, base()).grade).toBe(areaGrade(game.k, game.state))
  })
  it('格式：沒寫 foes 時 grade 要 1～5、ranks 要 1～6 個位階；寫了 foes 不能再寫 grade、ranks', () => {
    const k = k0()
    const ev = (fight: Rec) => ({ id: 'e', scope: 'street', triggers: ['walk'], text: 't', options: [{ text: 'o', outcomes: { any: [fight] } }] }) as unknown as EventBodyFields
    expect(eventBodyProblems(k, ev({ kind: 'fight' }), 'load')).toEqual([])
    expect(eventBodyProblems(k, ev({ kind: 'fight', faction: 'eden', grade: 2, ranks: ['minion', 'elite'] }), 'load')).toEqual([])
    expect(eventBodyProblems(k, ev({ kind: 'fight', grade: 7 }), 'load').join()).toContain('grade 要是 1～5')
    expect(eventBodyProblems(k, ev({ kind: 'fight', ranks: ['king'] }), 'load').join()).toContain('位階')
    expect(eventBodyProblems(k, ev({ kind: 'fight', grade: 2, foes: [{ from: 'enemy_pick', faction: 'none', grade: 2, rank: 'minion', seed: 's' }] }), 'load').join()).toContain('只有簡寫')
  })
})

describe('不變式 2188：event_scope 與 event_rule 的 fight { ranks }：範圍的先、規則的次、內建的最後', () => {
  it('格式與讀法', () => {
    expect(scopeProblems({ triggers: { walk: 0.1 }, fight: { ranks: ['minion', 'minion'] } })).toEqual([])
    expect(scopeProblems({ triggers: { walk: 0.1 }, fight: { ranks: [] } }).join()).toContain('fight.ranks')
    expect(eventRuleProblems({ fight: { ranks: ['elite'], extra: 1 } }).join()).toContain('fight 只有 ranks')
    const content = (scope?: Rec, rule?: Rec) => ({ content: { get: (kind: string) => (kind === 'event_scope' ? scope : kind === 'event_rule' ? rule : undefined) } }) as never
    expect(fightRanksFor(content({ id: 'street', fight: { ranks: ['minion'] } }, { id: 'default', fight: { ranks: ['boss'] } }), 'street')).toEqual(['minion'])
    expect(fightRanksFor(content(undefined, { id: 'default', fight: { ranks: ['boss'] } }), 'street')).toEqual(['boss'])
    expect(fightRanksFor(content(), 'street')).toEqual([...DEFAULT_FIGHT_RANKS])
  })
})

// =================================================================================================================================
// DOC-EV1 追加：BM5、BM6、BM9
// =================================================================================================================================
describe('不變式 2189：內海的公開區（block.net_zone）走進來與走動發 enter_floor { face: net, region, district, block }', () => {
  const blk = (o: Rec = {}): BlockEntry => ({ id: 'bk_h', district: 'dt_net', name: '港灣', kind: 'block', map: 'm', exits: {}, facilities: {}, ...o }) as BlockEntry
  it('有 net_zone 的換成 enter_floor；沒有的照舊（enter_block、enter_bridge、walk）', () => {
    expect(blockTrigger(blk({ net_zone: 'harbor' }), 'enter_block')).toEqual({ point: 'enter_floor', where: { face: 'net', region: 'harbor', district: 'dt_net', block: 'bk_h' } })
    expect(blockTrigger(blk({ net_zone: 'harbor' }), 'walk').point).toBe('enter_floor')
    expect(blockTrigger(blk(), 'walk')).toEqual({ point: 'walk', where: { district: 'dt_net', block: 'bk_h' } })
    expect(blockTrigger(blk({ kind: 'bridge' }), 'enter_bridge').point).toBe('enter_bridge')
    expect(blockProblems({ district: 'd', name: 'n', kind: 'block', map: 'm', net_zone: 'Harbor!' }).join()).toContain('net_zone')
  })
})

describe('不變式 2190：事件的 chain_only：範圍的擲骰抽不到，event_seed 長出來的那一條路收', () => {
  it('eligibleEvents 預設略過、seeded 時收；格式要是布林', () => {
    const { game } = full()
    const scope: Scope = { id: 'zz_scope', triggers: { zz_point: 1 }, cooldown_hours: 0, repeat_days: 0, daily_cap: null, priority: null, lost: 'drop', defer_hours: 1, in_commission: false, unique_in_commission: false, events_as: {} } as Scope
    const ev = (id: string, o: Rec = {}): EventEntry => ({ id, scope: 'zz_scope', triggers: ['zz_point'], text: 't', options: [], ...o }) as unknown as EventEntry
    const extra = [ev('ev_plain'), ev('ev_only', { chain_only: true })]
    const ids = (seeded: boolean) => eligibleEvents(game.k, game.state, scope, 'zz_point', { extra, seeded }).map((e) => e.id)
    expect(ids(false)).toEqual(['ev_plain'])
    expect(ids(true)).toEqual(['ev_plain', 'ev_only'])
    expect(eventProblems(game.k, { scope: 's', triggers: ['walk'], chain_only: 'yes' }).join()).toContain('chain_only')
  })
})

describe('不變式 2191：家園：討債的 weekly 帶 creditor、home_seize 的 n_max、條件 home_mod', () => {
  it('房租的債權人：rent_creditor（沒寫是緋櫻銀行）；勢力查不到不帶', () => {
    const k = (rule: Rec | undefined, factions: string[]) => ({ content: { get: (kind: string) => (kind === 'home_rule' ? rule : undefined), hasKind: () => true, has: (_: string, id: string) => factions.includes(id) } }) as never
    expect(rentCreditor(k(undefined, [DEFAULT_RENT_CREDITOR]))).toBe('hizakura')
    expect(rentCreditor(k({ id: 'default', rent_creditor: 'rouge' }, ['rouge']))).toBe('rouge')
    expect(rentCreditor(k(undefined, []))).toBeUndefined()
    expect(homeRuleProblems({ rent_creditor: 3 }).join()).toContain('rent_creditor')
  })
  it('home_seize { n, n_max } 的格式；home_mod { mod, base? } 的格式', () => {
    const { game } = full()
    const v = (e: Rec) => game.k.effects.validate([e as never], effectCtx(game.k, game.state, { source: 'builtin', actor: 'pc' } as never))
    expect(v({ kind: 'home_seize', legal: ['free', 'register', 'permit', 'banned'], n: 1, n_max: 3 })).toEqual([])
    expect(v({ kind: 'home_seize', n: 3, n_max: 2 }).join()).toContain('n_max')
    expect(game.k.conditions.validate({ kind: 'home_mod', mod: 'camera' }, 'c')).toEqual([])
    expect(game.k.conditions.validate({ kind: 'home_mod' }, 'c').join()).toContain('mod')
  })
})
