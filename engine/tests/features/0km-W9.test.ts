// 驗收測試：dev/work/0km-plan.md G8 與 3.14（工單 0km-W9：直播熱度效果）。
// 規格：0km-plan G8；MEDIA 1.2 節（直播熱度）；docs/systems/DATA.md「live.heat」「when.watched」。
// 新的不變式 3829～3831：
//   1. 戰鬥效果 live.heat { amount } 只在直播開著時算：熱度 +amount（負的減；夾在 0～這一場的上限）；沒開直播什麼都不做，也不在紀錄裡留拍子。
//   2. 效果在戰鬥的 timeline 留一拍（data.live_heat 帶數字；標籤現在借用 media，BATTLE_EVENTS 補上 live_heat 之後改名），熱度在 live 的 report.before 結算（battle.end 是重述，不重複算）。
//   3. 技能修正的條件 when.watched：我方單位身上，核心的 audienceOf 有回答（直播中、成人場景有人看……任何級距）才成立；敵方、沒人看時不成立。
// 測試用 makeBattleGame 的真戰鬥，加一個測試自己註冊的行動去呼叫 live.heat；內容用測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, Kernel } from '../../src'
import { createKernel, readyFeatures } from '../../src'
import { audienceOf } from '../../src'
import { cutLive, goLive, liveFeature, readLive } from '../../src/features/live'
import { abilitiesFeature } from '../../src/features/abilities'
import { whenBlocks } from '../../src/features/abilities/conditions'
import { combatFeature } from '../../src/features/combat'
import { WHEN_MODS, whenProblems } from '../../src/features/abilities/format'
import { heatBeatsOf } from '../../src/features/live/events'
import { HEAT_BEAT_KEY, HEAT_BEAT_TAG, heatOfBeat } from '../../src/features/live/battlefx'
import type { TestGame } from '../../src/testkit'
import { TEST_STATUSES, arena, duel, foe, one } from '../helpers/battle'
import { METER_CONTENT, TEST_COMBAT, makeBattleGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>
type G = TestGame['game']

const GOALS = [{ id: 'g_first_blood', text: '打倒至少一個敵人。', scope: ['combat'], check: { event: 'foe_down', count_min: 1 }, heat: 3, tip_per_grade: 100 }]
const TEMPLATE: Rec = { id: 'st_combat', name: '戰鬥直播', scope: 'combat', highlights: [{ event: 'crit', heat: 1 }], goals: { pick: [1, 1] }, risk: { hostility_mult: 1.5 } }
const PACK: ContentPack = { id: 'w9_pack', content: { stream_goal: GOALS as never, stream_template: [TEMPLATE] as never } }

/** 替身：頻道（開播的條件 channel_open）。 */
const CHANNEL_STUB: Feature = {
  id: 'channel_stub',
  install(k: Kernel) {
    k.conditions.register({ kind: 'channel_open', owner: 'channel_stub', validate: () => [], test: (_c, ctx) => ctx.state.flags.channel_on === true, describe: () => '要開著頻道' })
    k.changes.register<Change & { entry: Rec }>({ op: 'stub.live_end', owner: 'channel_stub', validate: () => [], apply: () => undefined })
    k.hooks.on('activity.end', 'channel_stub', ({ kind, id, result }) => (kind === 'live' ? { changes: [{ op: 'stub.live_end', entry: { id, ...result } }] } : undefined))
  },
}

/** 測試自己的行動：不花行動點，做一串 live.heat 效果（pick.amounts 是每一筆的 amount）。 */
const HEAT_ACTION: Feature = {
  id: 'w9_toy',
  install(k: Kernel) {
    k.battle.action({
      id: 'test.heat', owner: 'w9_toy', name: '測試熱度', desc: '做 live.heat。', group: 'attack', icon: 'shoot', target: 'none', order: 1, modes: ['meat'],
      cost: () => ({ ap: 0 }),
      run: (run, u, _t, input) => {
        const amounts = (input.pick?.amounts as number[] | undefined) ?? [2]
        run.effects(amounts.map((amount) => ({ op: 'live.heat', amount })), { user: u, source: { kind: 'ability', id: 'sk_toy', name: '測試' } })
      },
    })
  },
}

function make(o: { subs?: number; channel?: boolean } = {}): G {
  return makeBattleGame({
    features: [TEST_COMBAT, meterFeature(
      testMeter({ kind: 'hostility', owner: 'sec_toy', name: '敵對值', keyed: 'faction' }),
      testMeter({ kind: 'subs', owner: 'ch_toy', name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' }),
    ), CHANNEL_STUB, liveFeature, HEAT_ACTION],
    content: [METER_CONTENT, PACK], seed: 11,
    patch: { flags: { channel_on: o.channel !== false }, meters: { subs: { _: o.subs ?? 1000 } } },
  }).game
}

const heat = (g: G): number => readLive(g.state).session?.heat ?? 0
const open = (g: G): void => { g.commit(goLive(g.k, g.state)) }
/** 輪到我方的人時做一次 test.heat；回傳那一步的 timeline。 */
function heatStep(g: G, ...amounts: number[]) {
  return g.battleAct({ action: 'test.heat', ...(amounts.length ? { pick: { amounts } } : {}) })
}

describe('0km-W9：戰鬥效果 live.heat', () => {
  it('開著直播：熱度 +amount，timeline 留一拍帶 data.live_heat', () => {
    const g = make()
    open(g)
    expect(heat(g)).toBe(0)
    heatStep(g, 2)
    expect(heat(g)).toBe(2)
    const beats = g.state.reports.flatMap((r) => r.timeline).filter((b) => heatOfBeat(b) !== 0)
    expect(beats).toHaveLength(1)
    expect(beats[0]).toMatchObject({ tag: HEAT_BEAT_TAG, data: { [HEAT_BEAT_KEY]: 2 } })
  })

  it('同一步好幾筆：熱度加總；負的會減，不會低於 0；打賞跟著熱度走', () => {
    const g = make()
    open(g)
    heatStep(g, 3, 1)
    expect(heat(g)).toBe(4)
    const tips = readLive(g.state).session!.tips
    expect(tips).toBeGreaterThan(0)
    heatStep(g, -9)
    expect(heat(g)).toBe(0)
  })

  it('沒開直播：什麼都不做，紀錄裡也沒有那一拍', () => {
    const g = make()
    expect(readLive(g.state).session).toBeNull()
    heatStep(g, 2)
    expect(readLive(g.state).session).toBeNull()
    const beats = g.state.reports.flatMap((r) => r.timeline).filter((b) => heatOfBeat(b) !== 0)
    expect(beats).toEqual([])
  })

  it('收播之後再用：也什麼都不做（不會寫進已經結算的紀錄）', () => {
    const g = make()
    open(g)
    heatStep(g, 2)
    g.commit(cutLive(g.k, g.state))
    expect(readLive(g.state).session).toBeNull()
    const logged = JSON.stringify(readLive(g.state))
    heatStep(g, 2)
    expect(readLive(g.state).session).toBeNull()
    expect(JSON.stringify(readLive(g.state))).toBe(logged)
  })

  it('結束那一份 battle.end 是重述，不重複算；假的草稿也一樣', () => {
    const beat = { layer: 'meat' as const, text: 'x', tag: HEAT_BEAT_TAG, data: { [HEAT_BEAT_KEY]: 3 } }
    const draft = (action: string) => ({ action, timeline: [beat], changes: [] as Change[] })
    expect(heatBeatsOf(draft('battle.step'))).toBe(3)
    expect(heatBeatsOf(draft('battle.start'))).toBe(3)
    expect(heatBeatsOf(draft('battle.end'))).toBe(0)
    expect(heatBeatsOf(draft('battle.abort'))).toBe(0)
    expect(heatBeatsOf(draft('scene.act'))).toBe(0)
    // 這一份已經收播：不算
    expect(heatBeatsOf({ ...draft('battle.step'), changes: [{ op: 'live.close' } as Change] })).toBe(0)
    // 別的 media 拍子（攝影臂）、數字不對的不算
    expect(heatOfBeat({ tag: 'media', data: { arm: 'fold' } })).toBe(0)
    expect(heatOfBeat({ tag: 'media', data: { live_heat: 1.5 } })).toBe(0)
    expect(heatOfBeat({ tag: 'hit', data: { live_heat: 2 } })).toBe(0)
  })

  it('格式檢查：amount 要是不為 0 的整數；不認得的欄位擋下', () => {
    const g = make()
    const check = (e: Rec) => g.k.battle.effectProblems([{ op: 'live.heat', ...e }])
    expect(check({ amount: 1 })).toEqual([])
    expect(check({ amount: -2 })).toEqual([])
    expect(check({ amount: 0 }).length).toBeGreaterThan(0)
    expect(check({ amount: 1.5 }).length).toBeGreaterThan(0)
    expect(check({}).length).toBeGreaterThan(0)
    expect(check({ amount: 1, extra: 1 }).length).toBeGreaterThan(0)
  })
})

describe('0km-W9：條件 when.watched（技能修正）', () => {
  const unitsOf = (g: G, side: 'ally' | 'foe') => Object.values(g.state.battle!.units).filter((u) => u.side === side)

  it('沒開直播：不成立；開了直播：我方成立；敵方一律不成立', () => {
    const g = make()
    const ally = unitsOf(g, 'ally')[0]!
    const foe = unitsOf(g, 'foe')[0]!
    const blocked = ['要有人在看（直播中、舞台上或人群中）才能用。']
    expect(whenBlocks(g.battleView()!, ally, { watched: true })).toEqual(blocked)
    expect(whenBlocks(g.battleView()!, ally, {})).toEqual([])
    open(g)
    expect(whenBlocks(g.battleView()!, ally, { watched: true })).toEqual([])
    expect(whenBlocks(g.battleView()!, foe, { watched: true })).toEqual(blocked)
  })

  it('核心的 audienceOf 有回答（直播的冷清也算）；收播後又不成立', () => {
    const g = make({ subs: 0 })
    const ally = unitsOf(g, 'ally')[0]!
    expect(audienceOf(g.k, g.state, g.state.pc!)).toBeNull()
    open(g)
    expect(audienceOf(g.k, g.state, g.state.pc!)).toMatchObject({ tier: 0 })
    expect(whenBlocks(g.battleView()!, ally, { watched: true })).toEqual([])
    g.commit(cutLive(g.k, g.state))
    expect(audienceOf(g.k, g.state, g.state.pc!)).toBeNull()
    expect(whenBlocks(g.battleView()!, ally, { watched: true })).toHaveLength(1)
  })

  it('資料的格式檢查：mods 的 when 可以寫 watched: true，其他寫法與別處不行', () => {
    expect(whenProblems('when', { watched: true }, WHEN_MODS)).toEqual([])
    expect(whenProblems('when', { watched: false }, WHEN_MODS)).toEqual(['when.watched 只能是 true'])
    expect(whenProblems('when', { watched: true }, ['wield']).length).toBeGreaterThan(0)
  })
})

describe('0km-W9：when.watched 寫在技能的 mods 裡（彈幕「有人在直播時傷害 +2」）', () => {
  const TREE = { id: 'tst', name: '測試', tree: '測試樹', category: 'meat', signature: 'sk_w9_barrage', domains: { meat: 'strong', net: 'none', opinion: 'none' }, resonance: [] }
  const BARRAGE = {
    id: 'sk_w9_barrage', name: '彈幕', path: 'tst', category: 'meat', tier: 1, layer: 'signature', kind: 'passive', cap: 1, xp: 20, cells: 1, text: '彈幕。', net: null, opinion: null,
    meat: { mods: [{ kind: 'damage', value: 2, when: { watched: true } }] },
  }
  const PACK_ABILITY = { id: 'w9_ability', content: { battle_status: TEST_STATUSES, path: [TREE], ability: [BARRAGE] } } as unknown as ContentPack
  /** 測試的觀眾：旗標 watching 開著，主角與隊上的人有人在看（和 live 回答掛點 audience 同一種答法） */
  const AUDIENCE: Feature = {
    id: 'w9_audience',
    install(k: Kernel) {
      k.hooks.on('audience', 'w9_audience', ({ state }) => (state.flags.watching === true ? { tier: 0, by: 'w9_audience' } : undefined))
    },
  }
  const world = () => arena(
    duel([one({ weapon: 'pistol', ext: { abilities: { equipped: ['sk_w9_barrage'], tiers: { tst: 1 } } } } as never, 1)], [foe('minion', {} as never)]),
    [combatFeature, abilitiesFeature, AUDIENCE],
    (k) => { k.content.loadPack(PACK_ABILITY); readyFeatures(k) },
  )
  const mine = (a: ReturnType<typeof world>): number[] =>
    a.run().mods('damage', a.ally(1), a.foe(1)).filter((p) => p.label === 'sk_w9_barrage' || p.label === '彈幕').map((p) => p.value)

  it('有人在看傷害 +2；沒人看沒有；格式檢查收這一種寫法', () => {
    const a = world()
    expect(mine(a)).toEqual([])
    a.state.flags.watching = true
    expect(mine(a)).toEqual([2])
    a.state.flags.watching = false
    expect(mine(a)).toEqual([])
    const k = createKernel([combatFeature, abilitiesFeature])
    expect(k.content.validate('ability', [BARRAGE])).toEqual([])
    expect(k.content.validate('ability', [{ ...BARRAGE, meat: { mods: [{ kind: 'damage', value: 2, when: { watched: false } }] } }]).join('\n')).toContain('watched')
  })
})
