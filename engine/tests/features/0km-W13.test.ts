// 驗收測試：dev/work/0km-plan.md 3.26「藥的副作用與時效」（工單 0km-W13；使用者 2026-12-18）。規格：ITEMS 4.2 節（藥目錄）、0km-plan 附錄 D 的藥列、5.1 W13 列。
// 不變式 3872～3881。
// 一、藥的資料格式：duration.until: 'battle_or_dive'（一場戰鬥，或一次潛入）、drug.trace_mod、衍生數值 decay_pct。
// 二、一場戰鬥，或一次潛入：戰鬥外吃的撐 minutes；進戰鬥或潛入之後撐到那一場結束；戰鬥結束時收掉（不在潛入中的話）、潛入結束時收掉（activity.end）；一般的「一場戰鬥」型撐到喘口氣。
// 三、decay_pct：戰鬥的修正 decay、netrun 探索回合與 scene 的場外消退都讀它（蜂蜜 −50、海參戰後 −100、犰狳 −25）。
// 四、永久的下限（instant 的 sink_floor 不寫 days）、instant 的 chance（壁灰 10% 妖精的吻）、藥效結束收回生命值上限（大棉花的 hpOverflow）。
// 五、戰鬥被動：battle_status（海參、急拍、火花）、unit_tag immune:suppressed（紅線）、白澤與靜音的追蹤度起跳（掛點 netrun.trace_mod）、通宵 MAX 的 ep_bonus 與 open_hand_bonus。
// 六、轉換器的資料（engine/packs/base/pack.json）：這幾種藥照規格寫、整組功能載得進去。
// 內容一律用測試自帶的最小假資料（藥、惡意韌體 mw_fairy_kiss）；戰鬥狀態用核心的 CORE_PACK；資料那一組讀 engine/packs/base/pack.json。
// 時間：測試從某個週二 16:00 開始。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { BattleSetup, ContentPack, Feature, ReportDraft } from '../../src'
import { BattleRun, Game, MINUTES_PER_DAY, clone, currentUnit, restDone, fromMinutes, weeklyRule } from '../../src'
import { CORE_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { drugDef, drugsFeature, hpOverflow, readDrugs, useDraft } from '../../src/features/drugs'
import { malwareFeature, malwareOf } from '../../src/features/malware'
import { sinkFeature } from '../../src/features/sink'
import { drugProblems } from '../../src/features/drugs/model'
import { decayChanges } from '../../src/features/netrun/common'
import { traceMod } from '../../src/features/netrun/tracemod'
import { METER_CONTENT, enemyUnit, makeActor, makeGame, meterFeature, testMeter } from '../../src/testkit'

type Rec = Record<string, any>

// ---- 假資料 ----

const DAY = MINUTES_PER_DAY
const START = weeklyRule().offset + DAY + 600
const HACK = (amount: number): Rec => ({ check: { skills: ['hack'] }, amount })
const SCOPED = { until: 'battle_or_dive', minutes: 60 }
const USE_DRUG = { ap: 1, target: 'self', effects: [{ op: 'drug' }] }
const item = (id: string, name: string, drug: Rec, over: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'drug', grade: 1, size: 0, legal: 'free', drug, ...over })
const ITEMS: Rec[] = [
  // 一場戰鬥，或一次潛入：檢定 +2、命中 +1
  item('it_scope', '領航糖', { duration: SCOPED, effects: [HACK(2), { mod: 'hit', amount: 1 }] }, { use: USE_DRUG }),
  // 一般的一場戰鬥：命中 +1（撐到喘口氣）
  item('it_plain', '命中藥', { duration: { battle: true }, effects: [{ mod: 'hit', amount: 1 }] }, { use: USE_DRUG }),
  // 感載消退的百分比
  item('it_half', '蜂蜜', { duration: { minutes: 240 }, effects: [], side: [{ stat: 'decay_pct', amount: -50 }] }, { use: USE_DRUG }),
  item('it_fast', '催化藥', { duration: { minutes: 240 }, effects: [{ stat: 'decay_pct', amount: 50 }] }),
  item('it_sea', '海參', { duration: { battle: true }, effects: [], after: { minutes: 240, effects: [{ stat: 'decay_pct', amount: -100 }] } }, { use: USE_DRUG }),
  item('it_stop', '不退藥', { duration: { battle: true }, effects: [{ stat: 'decay_pct', amount: -100 }] }, { use: USE_DRUG }),
  // 大棉花：生命值上限 +5
  item('it_cotton', '大棉花', { duration: { minutes: 120 }, effects: [{ stat: 'max_hp', amount: 5 }] }),
  // 永久的下限
  item('it_line', '紅線', { duration: { minutes: 60 }, effects: [], instant: [{ kind: 'sink', amount: 1 }, { kind: 'sink_floor', amount: 1, why: '紅線' }] }),
  item('it_ash', '壁灰', { duration: SCOPED, effects: [], instant: [{ kind: 'sink', amount: 3 }, { kind: 'sink_floor', amount: 3, why: '壁灰' }, { kind: 'malware', id: 'mw_fairy_kiss', chance: 0.1 }] }),
  // 戰鬥被動
  item('it_cuc', '海參回復', { duration: { battle: true }, effects: [{ battle_status: 'regen_hp_2' }] }),
  item('it_rush', '急拍', { duration: { minutes: 240 }, effects: [{ battle_status: 'rush_ap_1' }] }),
  item('it_spark', '火花', { duration: { battle: true }, effects: [{ battle_status: 'spark_edge' }] }),
  item('it_red', '紅線的免疫', { duration: { battle: true }, effects: [{ unit_tag: 'immune:suppressed' }] }),
  // 追蹤度起跳
  item('it_kun', '白澤', { duration: SCOPED, effects: [], trace_mod: [{ faction: 'kunlun', start: 10 }] }),
  item('it_nig', '靜音', { duration: SCOPED, effects: [], trace_mod: [{ faction: 'nightingale', start: 10 }] }),
  item('it_any', '任何一家的起跳', { duration: { minutes: 60 }, effects: [], trace_mod: [{ start: 3 }] }),
  // 通宵 MAX
  item('it_max', '通宵 MAX', { duration: { minutes: 480 }, effects: [{ stat: 'ep_bonus', amount: 1 }, { stat: 'open_hand_bonus', amount: 1 }], side: [{ check: { skills: ['composure'] }, amount: -2 }] }),
]
const MALWARE: Rec[] = [{
  id: 'mw_fairy_kiss', name: '妖精的吻', desc: '一小段亮晶晶的程式。', pool: ['drug'],
  stages: { latent: { effects: [] }, active: { effects: [] }, spread: { effects: [] } },
}]

/** 核心的戰鬥狀態（engine/data/rules/battle_statuses.json）：海參、急拍、火花、被壓制都用真的 */
const STATUSES = JSON.parse(readFileSync(new URL('../../data/rules/battle_statuses.json', import.meta.url), 'utf8')) as Rec
const pack = (): ContentPack => ({
  id: 'w13_test',
  content: { item: clone(ITEMS), battle_status: clone(Array.isArray(STATUSES) ? STATUSES : STATUSES.battle_status ?? STATUSES.entries), malware: clone(MALWARE), faction: [{ id: 'kunlun', name: '崑崙', short: '崑崙', class: 'corp' }, { id: 'nightingale', name: '夜鶯', short: '夜鶯', class: 'street' }] } as unknown as ContentPack['content'],
})

/** 測試的替身：潛入中（旗標 diving）算 netrun 這一種活動；主角快取格放這一組藥讓戰鬥中可以吃。 */
const STUBS: Feature = {
  id: 'w13_stubs',
  install(k) {
    k.activity.define({
      kind: 'netrun', owner: 'w13_stubs', order: 60,
      active: (state: { flags: Rec }) => (state.flags.diving === true ? { id: 'dive1', label: '潛入中' } : null),
      allow: ['commit:', 'drug', 'test', 'battle'],
      reason: () => '潛入中。',
    } as never)
    // 內海的消退基礎（netrun 的探索回合與 scene 讀它）：測試給 4
    k.stats.defineStat({ id: 'net_load_decay', owner: 'w13_stubs', name: '內海的感載消退', base: () => 4 })
    k.stats.defineStat({ id: 'ep_bonus', owner: 'w13_stubs', name: '編輯點加成', base: () => 0 })
    k.stats.defineStat({ id: 'open_hand_bonus', owner: 'w13_stubs', name: '開場手牌加成', base: () => 0 })
    k.battle.loadout('w13_stubs', (_state: unknown, actor: string, mode: string) => (actor === 'pc' && mode === 'meat'
      ? { quick: ['it_scope', 'it_plain', 'it_half', 'it_sea', 'it_stop'].map((id) => ({ item: id, qty: 2 })) }
      : undefined))
  },
}

interface Opts { pc?: Rec; seed?: number; inventory?: Rec[]; flags?: Rec }
const make = (o: Opts = {}) => {
  const { game } = makeGame({
    features: [characterFeature, combatFeature, drugsFeature, sinkFeature, malwareFeature, meterFeature(testMeter({ kind: 'hostility', owner: 'security', name: '敵對值', keyed: 'faction' })), STUBS],
    content: [METER_CONTENT, pack()], seed: o.seed ?? 7,
    pc: { hp: 40, skills: { hack: 2 }, ext: { bridge: { sensitivity: 50, tolerance: 30, craving: 30, docility: 30 } }, ...(o.pc ?? {}) },
    actors: [makeActor({ id: 'mate', role: 'companion', name: '夥伴', hp: 30 })],
    patch: { time: fromMinutes(START), money: { cred: 5000, cash: 500 }, inventory: clone((o.inventory ?? ITEMS.map((i) => ({ id: i.id as string, qty: 5 }))) as never), flags: { ...(o.flags ?? {}) } },
  })
  return game
}
type G = ReturnType<typeof make>

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const advance = (g: G, minutes: number) => g.commit(draft([{ op: 'time', minutes }], 'test.wait'))
const eat = (g: G, id: string, actor = 'pc') => g.commit(useDraft(g.k, g.state, { actor, item: id }))
const ext = (g: G, actor = 'pc') => readDrugs(g.state, actor)
const ids = (g: G, actor = 'pc') => ext(g, actor).active.map((a) => a.id)
const stat = (g: G, id: string, actor = 'pc') => g.k.stats.stat(g.state, actor, id)
const wearOffs = (g: G) => g.state.reports.filter((r) => r.action === 'drug.wear_off')

// ---- 戰鬥 ----

const foe = () => ({ from: 'unit', unit: enemyUnit('minion', 1, { weapon: 'pistol', ap: { now: 0, max: 0, regen: 0 } }) as unknown as Rec })
const setup = (): BattleSetup => ({
  mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] },
  allies: ['pc', 'mate'].map((id) => ({ from: 'actor', id })), foes: [foe()] as never, origin: { escapable: true, place: '測試的巷子' },
})
const unit = (g: G, id: string) => g.battle!.units[id]!
const run = (g: G): BattleRun => new BattleRun(g.k, g.state, clone(g.battle!))
const hit = (g: G, id = 'a1') => run(g).mods('hit', unit(g, id)).filter((p) => p.source === 'drug').map((p) => p.value)
const decayParts = (g: G, id = 'a1') => run(g).mods('decay', unit(g, id)).filter((p) => p.source === 'drug').map((p) => p.value)
const act = (g: G, input: Parameters<G['battleAct']>[0]) => {
  const r = g.battleAct(input)
  expect(r.reasons ?? []).toEqual([])
  expect(r.status).toBe('applied')
  return r
}
function toTurn(g: G, id: string): void {
  for (let i = 0; i < 80; i++) {
    const cur = currentUnit(g.battle!)
    if (!cur) throw new Error('戰鬥已經沒有輪到的人')
    if (cur.id === id) return
    const r = cur.control === 'player' ? g.battleAct({ action: 'end_turn' }) : g.battleNext({ anyone: true })
    expect(r.status).toBe('applied')
  }
  throw new Error(`輪不到 ${id}`)
}
const eatInBattle = (g: G, id: string) => (toTurn(g, 'a1'), act(g, { action: 'item', target: { unit: 'a1' }, pick: { item: id } }))
const win = async (g: G) => {
  g.state.battle!.result = { outcome: 'win', text: '贏了。' }
  await g.finishBattle()
}

// ===================================================================================================================

describe('一場戰鬥，或一次潛入（duration.until）', () => {
  it('戰鬥外吃的撐 minutes：時間到了就收，留一則藥效結束的報告', () => {
    const g = make()
    eat(g, 'it_scope')
    expect(ext(g).active).toEqual([{ id: 'it_scope', until: START + 60 }])
    advance(g, 61)
    expect(ids(g)).toEqual([])
    expect(wearOffs(g).length).toBe(1)
  })

  it('戰鬥外吃了、進了戰鬥：藥效撐到戰鬥結束就收掉；一般的「一場戰鬥」型的撐到喘口氣', async () => {
    const g = make()
    eat(g, 'it_scope')
    eat(g, 'it_plain')
    g.startBattle(setup())
    expect(hit(g)).toEqual([1, 1])
    await win(g)
    expect(ids(g)).toEqual(['it_plain'])
    expect(ext(g).active[0]!.battle).toBe(true)
    expect(wearOffs(g).length).toBe(1)
  })

  it('戰鬥中吃的也一樣：這一場結束就收，不會留到休息', async () => {
    const g = make()
    g.startBattle(setup())
    eatInBattle(g, 'it_scope')
    expect(hit(g)).toEqual([1])
    await win(g)
    expect(ids(g)).toEqual([])
  })

  it('潛入中吃的、或戰鬥外吃了之後進入潛入：時間到了不收，撐到潛入結束（activity.end）才收', () => {
    const g = make({ flags: { diving: true } })
    eat(g, 'it_scope')
    expect(ext(g).active[0]!.battle).toBe(true)
    advance(g, 600)
    expect(ids(g)).toEqual(['it_scope'])
    // 潛入結束
    g.state.flags.diving = false as never
    const before = g.state
    const res = g.k.hooks.run('activity.end', { state: { ...before, flags: { ...before.flags, diving: true } }, kind: 'netrun', id: 'dive1', origin: { kind: 'test' } as never, outcome: 'done', result: {} } as never)
    const changes = res.flatMap((r: Rec) => r.result?.changes ?? [])
    expect(changes.length).toBeGreaterThan(0)
    g.commit(draft(changes, 'test.dive_end'))
    expect(ids(g)).toEqual([])
    expect(wearOffs(g).length).toBe(1)
  })

  it('戰鬥外吃了、時間到的時候人在潛入中：記成被這一趟接住（留一則說明），不收', () => {
    const g = make()
    eat(g, 'it_scope')
    g.state.flags.diving = true as never
    advance(g, 61)
    expect(ids(g)).toEqual(['it_scope'])
    expect(ext(g).active[0]!.battle).toBe(true)
    expect(JSON.stringify(wearOffs(g))).toContain('潛入')
  })

  it('潛入中打了一場戰鬥：戰鬥結束不收（還在潛入中）', async () => {
    const g = make({ flags: { diving: true } })
    eat(g, 'it_scope')
    g.startBattle(setup())
    await win(g)
    expect(ids(g)).toEqual(['it_scope'])
  })

  it('不是潛入的活動結束（種類不在 dive、netrun、face.net）不動它', () => {
    const g = make()
    eat(g, 'it_scope')
    const res = g.k.hooks.run('activity.end', { state: g.state, kind: 'scene', id: 's1', origin: { kind: 'test' } as never, outcome: 'done', result: {} } as never)
    expect(res.flatMap((r: Rec) => r.result?.changes ?? [])).toEqual([])
    expect(ids(g)).toEqual(['it_scope'])
  })
})

describe('感載消退的百分比 decay_pct', () => {
  it('衍生數值：生效中的藥疊加，最少 −100；蜂蜜的 side 也算', () => {
    const g = make()
    expect(stat(g, 'decay_pct')).toBe(0)
    eat(g, 'it_half')
    expect(stat(g, 'decay_pct')).toBe(-50)
    eat(g, 'it_fast')
    expect(stat(g, 'decay_pct')).toBe(0)
    advance(g, 241)
    expect(stat(g, 'decay_pct')).toBe(0)
  })

  it('戰鬥的修正 decay：自然消退乘百分比（現實 2 + mod(意志)）；−100 是不消退；沒有藥是沒有這一筆', () => {
    const g = make()
    g.startBattle(setup())
    expect(decayParts(g)).toEqual([])
    eatInBattle(g, 'it_half')
    // 自然消退 2（意志 mod 0）：蜂蜜減半是 −1；再加不退藥（總共 −150，最少 −100）是 −2
    expect(decayParts(g)).toEqual([-1])
    eatInBattle(g, 'it_stop')
    expect(decayParts(g)).toEqual([-2])
  })

  it('戰鬥外吃了蜂蜜：進戰鬥一樣讀得到（角色的衍生數值）', () => {
    const g = make()
    eat(g, 'it_half')
    g.startBattle(setup())
    expect(decayParts(g).length).toBe(1)
    expect(decayParts(g, 'a2')).toEqual([])
  })

  it('netrun 探索回合的消退：乘百分比，負的向下取整；−100 不消退；正的向上取整', () => {
    const g = make({ pc: { load: 10 } })
    const drop = () => decayChanges(g.k, g.state, true).filter((c: Rec) => c.id === 'pc').map((c: Rec) => c.delta)
    expect(drop()).toEqual([-4])
    eat(g, 'it_half')
    expect(drop()).toEqual([-2])
    eat(g, 'it_stop')
    expect(drop()).toEqual([])
    advance(g, 241)
    eat(g, 'it_fast')
    expect(drop()).toEqual([-6])
  })

  it('海參：戰鬥吃完、戰後 240 分鐘 decay_pct −100，過了就回來', async () => {
    const g = make()
    g.startBattle(setup())
    eatInBattle(g, 'it_sea')
    await win(g)
    rest(g)
    expect(stat(g, 'decay_pct')).toBe(-100)
    advance(g, 241)
    expect(stat(g, 'decay_pct')).toBe(0)
  })
})

/** 喘口氣：核心的 rest.done 掛點（沒有裝 rest，測試自己組那份報告）。 */
const rest = (g: G) => g.commit(draft([{ op: 'time', minutes: 30 }, ...restDone(g.k, g.state, 'breath')], 'test.rest'))

describe('永久的下限、instant 的機率', () => {
  it('紅線：沉溺 +1，下限永久 +1（過了很久還在）', () => {
    const g = make({ pc: { sink: 0 } })
    const floor0 = stat(g, 'sink_floor')
    eat(g, 'it_line')
    expect(g.state.actors.pc!.sink).toBeGreaterThanOrEqual(1)
    expect(stat(g, 'sink_floor')).toBe(floor0 + 1)
    advance(g, 60 * DAY)
    expect(stat(g, 'sink_floor')).toBe(floor0 + 1)
  })

  it('壁灰：沉溺 +3，下限永久 +3；沉溺本來就比新下限高的，下限照加', () => {
    const g = make({ pc: { sink: 0 } })
    const floor0 = stat(g, 'sink_floor')
    eat(g, 'it_ash')
    expect(stat(g, 'sink_floor')).toBe(floor0 + 3)
    expect(g.state.actors.pc!.sink).toBeGreaterThanOrEqual(3)
  })

  it('壁灰的 10% 妖精的吻：五十個種子裡只有少數種下，有一次也行（骰子用 deriveRng，同一個狀態結果一樣）', () => {
    let planted = 0
    for (let seed = 1; seed <= 50; seed++) {
      const g = make({ seed, pc: { sink: 0 } })
      eat(g, 'it_ash')
      if (malwareOf(g.state, 'pc').some((m) => m.id === 'mw_fairy_kiss')) planted++
    }
    expect(planted).toBeGreaterThan(0)
    expect(planted).toBeLessThan(20)
    const a = make({ seed: 3, pc: { sink: 0 } })
    const b = make({ seed: 3, pc: { sink: 0 } })
    eat(a, 'it_ash')
    eat(b, 'it_ash')
    expect(malwareOf(a.state, 'pc')).toEqual(malwareOf(b.state, 'pc'))
  })
})

describe('藥效結束收回生命值上限（大棉花）', () => {
  it('時間到的當場：生命值超過新上限的部分扣掉', () => {
    const g = make()
    eat(g, 'it_cotton')
    expect(stat(g, 'max_hp')).toBe(45)
    g.commit(draft([{ op: 'actor.track', id: 'pc', track: 'hp', delta: 5 } as never]))
    expect(g.state.actors.pc!.hp).toBe(45)
    advance(g, 121)
    expect(stat(g, 'max_hp')).toBe(40)
    expect(g.state.actors.pc!.hp).toBe(40)
  })

  it('沒有超過的不動；hpOverflow 只在超過時才有變更', () => {
    const g = make()
    eat(g, 'it_cotton')
    advance(g, 121)
    expect(g.state.actors.pc!.hp).toBe(40)
    const d = clone(ext(g))
    expect(hpOverflow(g.k, g.state, 'pc', d)).toEqual([])
  })

  it('一般的藥（沒給上限）過期不動生命值', () => {
    const g = make()
    eat(g, 'it_half')
    advance(g, 241)
    expect(g.state.actors.pc!.hp).toBe(40)
  })
})

describe('戰鬥被動：battle_status、immune、起跳、通宵 MAX', () => {
  it('海參、急拍、火花：生效中的藥進戰鬥掛上對應的戰鬥狀態', () => {
    const g = make()
    eat(g, 'it_cuc')
    eat(g, 'it_rush')
    eat(g, 'it_spark')
    g.startBattle(setup())
    const have = unit(g, 'a1').statuses.map((s) => s.id)
    expect(have).toEqual(expect.arrayContaining(['regen_hp_2', 'rush_ap_1', 'spark_edge']))
    expect(unit(g, 'a2').statuses.map((s) => s.id)).not.toContain('regen_hp_2')
  })

  it('紅線：免疫被壓制（unit_tag immune:suppressed）', () => {
    const g = make()
    eat(g, 'it_red')
    g.startBattle(setup())
    expect(unit(g, 'a1').tags ?? []).toEqual(expect.arrayContaining(['immune:suppressed']))
  })

  it('白澤、靜音：進對應勢力的子網起始追蹤度 +10；別家與 rise 不動；沒生效不動', () => {
    const g = make()
    const ask = (faction: string | undefined, when: 'start' | 'rise' = 'start') => traceMod(g.k, g.state, ['pc'], faction, when, 5) - (when === 'rise' ? 5 : 0)
    expect(ask('kunlun')).toBe(0)
    eat(g, 'it_kun')
    expect(ask('kunlun')).toBe(10)
    expect(ask('nightingale')).toBe(0)
    expect(ask('kunlun', 'rise')).toBe(0)
    eat(g, 'it_nig')
    expect(ask('nightingale')).toBe(10)
    eat(g, 'it_any')
    expect(ask('kunlun')).toBe(13)
    expect(ask(undefined)).toBe(3)
  })

  it('通宵 MAX：ep_bonus +1、open_hand_bonus +1（副作用 定力 −2）；時間到了收掉', () => {
    const g = make()
    eat(g, 'it_max')
    expect(stat(g, 'ep_bonus')).toBe(1)
    expect(stat(g, 'open_hand_bonus')).toBe(1)
    advance(g, 481)
    expect(stat(g, 'ep_bonus')).toBe(0)
  })
})

describe('資料格式', () => {
  const check = { passive: () => [] as string[], effects: () => [] as string[], faction: (id: string) => ['kunlun', 'nightingale'].includes(id) }
  it('duration.until 只能是 battle_or_dive、trace_mod 的欄位與範圍、勢力查得到', () => {
    expect(drugProblems({ duration: SCOPED }, check)).toEqual([])
    expect(drugProblems({ duration: { until: 'forever' } }, check).join('、')).toContain('until')
    expect(drugProblems({ duration: { until: 'battle_or_dive' } }, check)).toEqual([])
    expect(drugProblems({ duration: { minutes: 10 }, trace_mod: [{ faction: 'kunlun', start: 10 }, { start: -5 }] }, check)).toEqual([])
    expect(drugProblems({ duration: { minutes: 10 }, trace_mod: [{ faction: 'kunlun', start: 500 }] }, check).join('、')).toContain('start')
    expect(drugProblems({ duration: { minutes: 10 }, trace_mod: [{ faction: 'nowhere', start: 5 }] }, check).join('、')).toContain('nowhere')
    expect(drugProblems({ duration: { minutes: 10 }, trace_mod: [{ start: 5, x: 1 }] }, check).join('、')).toContain('x')
    expect(drugProblems({ duration: { minutes: 10 }, trace_mod: 'x' }, check).join('、')).toContain('trace_mod')
  })

  it('drugDef 讀成「一場戰鬥」型（battle: true）並保留 until、minutes、trace_mod', () => {
    const g = make()
    const d = drugDef(g.k, 'it_kun')!
    expect(d.duration).toEqual({ battle: true, until: 'battle_or_dive', minutes: 60 })
    expect(d.trace_mod).toEqual([{ faction: 'kunlun', start: 10 }])
  })
})

describe('轉換器的資料（engine/packs/base/pack.json）', () => {
  const PACK_PATH = new URL('../../packs/base/pack.json', import.meta.url)
  const allOf = (kind: string): Rec[] => (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content[kind] ?? []
  const items = (): Rec[] => allOf('item')
  const drug = (id: string): Rec => items().find((i) => i.id === id)!.drug
  const effectsOf = (id: string): Rec[] => drug(id).effects ?? []

  it('整組功能載得進去（所有藥的 item 加 CORE_PACK；ready 查被動效果與 trace_mod 的勢力）', () => {
    const core = new Set(((CORE_PACK.content as Rec).item ?? []).map((i: Rec) => i.id))
    const drugs = items().filter((i) => i.drug && !core.has(i.id))
    expect(drugs.length).toBeGreaterThan(20)
    const extra: ContentPack = { id: 'w13_pack_drugs', content: { item: drugs, malware: allOf('malware').filter((m) => m.id === 'mw_fairy_kiss') } as unknown as ContentPack['content'] }
    expect(() => new Game({ features: allFeatures(), content: [CORE_PACK, extra] })).not.toThrow()
  })

  it('一場戰鬥，或一次潛入：領航糖、方糖、壁灰、白澤、靜默', () => {
    for (const id of ['drug_pilot_candy', 'drug_sugar_cube', 'drug_wall_ash', 'drug_baize', 'drug_silence']) {
      expect(drug(id).duration, id).toMatchObject({ until: 'battle_or_dive' })
    }
    expect(drug('drug_baize').trace_mod).toEqual([{ faction: 'kunlun', start: 10 }])
    expect(drug('drug_silence').trace_mod).toEqual([{ faction: 'nightingale', start: 10 }])
  })

  it('戰鬥被動：海參 regen_hp_2、急拍 rush_ap_1、火花 spark_edge、紅線 immune:suppressed', () => {
    expect(effectsOf('drug_sea_cucumber')).toContainEqual({ battle_status: 'regen_hp_2' })
    expect(effectsOf('drug_rush_beat')).toContainEqual({ battle_status: 'rush_ap_1' })
    expect(effectsOf('drug_spark')).toContainEqual({ battle_status: 'spark_edge' })
    expect(effectsOf('drug_redline')).toContainEqual({ unit_tag: 'immune:suppressed' })
  })

  it('decay_pct：蜂蜜 −50、海參戰後 240 分鐘 −100、犰狳 −25', () => {
    expect([...(drug('drug_honey').side ?? []), ...(drug('drug_honey').effects ?? [])]).toContainEqual(expect.objectContaining({ stat: 'decay_pct', amount: -50 }))
    expect(drug('drug_sea_cucumber').after).toMatchObject({ minutes: 240, effects: [expect.objectContaining({ stat: 'decay_pct', amount: -100 })] })
    expect([...(drug('drug_armadillo').side ?? []), ...(drug('drug_armadillo').effects ?? [])]).toContainEqual(expect.objectContaining({ stat: 'decay_pct', amount: -25 }))
  })

  it('永久的下限：紅線 +1、壁灰 +3（sink_floor 沒寫 days）；壁灰 10% 妖精的吻', () => {
    const line = drug('drug_redline').instant as Rec[]
    expect(line).toContainEqual(expect.objectContaining({ kind: 'sink_floor', amount: 1 }))
    expect(line.find((e) => e.kind === 'sink_floor')!.days).toBeUndefined()
    const ash = drug('drug_wall_ash').instant as Rec[]
    expect(ash).toContainEqual(expect.objectContaining({ kind: 'sink_floor', amount: 3 }))
    expect(ash).toContainEqual({ kind: 'malware', id: 'mw_fairy_kiss', chance: 0.1 })
  })

  it('大棉花：max_hp +5、忽略重創、免疫肢體受創；快板與鏽水、黑咖啡的時效', () => {
    const big = effectsOf('drug_big_cotton')
    expect(big).toContainEqual({ stat: 'max_hp', amount: 5 })
    expect(big).toContainEqual({ unit_tag: 'ignore_wound_penalty' })
    expect(big).toContainEqual({ unit_tag: 'immune:limb_hurt' })
    expect(drug('drug_allegro').after.minutes).toBe(60)
    expect(drug('drug_rust_water').after.minutes).toBe(720)
    expect(drug('drug_black_coffee').after.minutes + (drug('drug_black_coffee').duration.minutes ?? 0)).toBe(480)
  })

  it('通宵 MAX 有藥的資料與使用', () => {
    const it = items().find((i) => i.id === 'drug_all_nighter_max')!
    expect(it.drug.effects).toEqual([{ stat: 'ep_bonus', amount: 1 }, { stat: 'open_hand_bonus', amount: 1 }])
    expect(it.use).toBeTruthy()
  })
})
