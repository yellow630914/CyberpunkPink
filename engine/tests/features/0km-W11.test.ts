// 驗收測試：dev/work/0km-plan.md 3.6、3.7、3.8、3.13、3.25 與附錄 C（工單 0km-W11：調校的未實作效果）。
// 規格：0km-plan 3.7（倒下的掛點）、3.8（靜水 sync_cap −1）、3.13（靜水短休排餘韻）、3.25（冰后制伏）；LEWD_SYSTEM 第 4 節第 5、11 條；dev/adr/0059。
// 新的不變式 3855～3859：
//   1. partner_down：指定的人倒下（out 的 down、burnout）的那一刻，帶著它的人（在場上）身上掛 ap_minus_1，下一回合少 1 點行動點；
//      制伏、投降、逃走不算倒下；指定的人自己不算；沒指定、沒裝、資料沒有 ap_minus_1 都不做。
//   2. partner_lost：指定的人因為忠誠太低離開名冊（roster.leave、原因 loyalty，「背叛」的近似）時，帶著它的人沉溺一次加 PARTNER_LOST_SINK 點，並接一份 tuning.lost；
//      玩家自己拿掉（removed）、沒有指定、不是那個人離開都不加。
//   3. 靜水原型：cons { mod: sync_cap, amount: −1 } 裝著就有（裝不穩也算）；喘口氣本來就排光隊上的餘韻（所以不另掛短休的點）。
//   4. 冰后原型：check 標籤 subdue +2，只對溺感者（check.vs 單位標籤 sink_edge；0km-FU1 把原本的「對所有制伏都算」收窄）。
//   5. 轉換器：五筆資料（pack.json）照上面寫，整組功能載得進去；engine-gap 沒有了（忠犬的換位免費、渴求的過載退行動點在 0km-FU1 接上開場狀態）。
// 內容一律用測試自帶的最小假資料（調校 tn_*、兩個戰鬥狀態）；資料那一組讀 engine/packs/base/pack.json。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, ContentPack, Game, ReportDraft } from '../../src'
import { BattleRun, Game as GameClass, beginTurn, clone, effectCtx, setupBattle } from '../../src'
import { allFeatures } from '../../src/features'
import { characterFeature } from '../../src/features/character'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { lewdFeature } from '../../src/features/lewd'
import { breathDraft, restFeature } from '../../src/features/rest'
import { join as rosterJoin, leave as rosterLeave, rosterFeature } from '../../src/features/roster'
import { TUNING_LOST_ACTION, TUNING_PARTNER_DOWN_STATUS, TUNING_PARTNER_LOST_SINK, tuningFeature } from '../../src/features/tuning'
import { worldFeature } from '../../src/features/world'
import { CORE_PACK } from '../../data'
import { enemyUnit, makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const PACK_PATH = new URL('../../packs/base/pack.json', import.meta.url)

// ---- 假資料 ----

const AP_MINUS_1 = { id: 'ap_minus_1', name: '行動點 −1', desc: '被打亂了節奏：他的下一回合少 1 點行動點。', turn_start: { ap: -1 }, once: true, until: 'own_turn_end', turns: 1, kind: 'debuff' }

const TUNINGS: Rec[] = [
  // 忠犬原型的反面：搭檔倒下 −1 行動點
  { id: 'tn_dog_p', name: '忠犬原', desc: '眼裡只有一個人。', target: 'person', effects: [], flags: ['partner_down'] },
  // 忠犬的反面：搭檔背叛離開沉溺大漲
  { id: 'tn_dog_w', name: '忠犬', desc: '眼裡只有一個人。', target: 'person', effects: [], flags: ['partner_lost'] },
  // 裝不穩的忠犬原型（requires 不成立）：反面的開關照算
  { id: 'tn_dog_u', name: '忠犬不穩', desc: '裝不穩。', target: 'person', effects: [], flags: ['partner_down'], requires: { tag: 'tg_none' } },
  // 靜水原型：同步上限 −1 級（cons）
  { id: 'tn_still_p', name: '靜水原', desc: '同步上限降一級。', effects: [], cons: [{ mod: 'sync_cap', amount: -1 }] },
  // 冰后原型：制伏 +2
  { id: 'tn_ice_p', name: '冰后原', desc: '制伏的人。', effects: [{ check: { tags: ['subdue'], vs: ['sink_edge'] }, amount: 2 }] },
]

const TPACK = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    battle_status: [structuredClone(AP_MINUS_1)],
    tendency_tag: [{ id: 'tg_none', name: '沒人有', axis: 'sense' }],
    tuning: structuredClone(TUNINGS),
  }
  patch(c)
  return { id: 'w11_t', content: c as unknown as ContentPack['content'] }
}

const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 40 }
const buddy = () => makeActor({ id: 'npc_buddy', name: '小白', role: 'companion', age: 26, gender: 'female', skills: { negotiate: 2 }, ext: { bridge: { ...BRIDGE } } })

const tg = (o: { pack?: ContentPack } = {}) => makeGame({
  features: [characterFeature, worldFeature, lewdFeature, deckFeature, tuningFeature, combatFeature, rosterFeature, restFeature], content: [o.pack ?? TPACK()], seed: 7,
  pc: { hp: 40, ext: { bridge: { ...BRIDGE } } },
  actors: [buddy()],
  patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 20000, cash: 1000 } },
}).game
type G = ReturnType<typeof tg>

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
/** 內建的效果（照寫的算），套用。 */
const fx = (g: Game, effects: Rec[], actor = 'pc') => {
  const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor })
  const errors = g.k.effects.validate(effects as never, ctx)
  if (errors.length > 0) throw new Error(errors.join('；'))
  const res = g.k.effects.resolve(effects as never, ctx)
  if (res.changes.length > 0) g.commit(draft(res.changes, 'test.effect'))
}
const fit = (g: G, id: string, target?: string) => fx(g, [{ kind: 'tuning', id, ...(target ? { target } : {}) }])
const reports = (g: G, action: string) => g.state.reports.filter((r) => r.action === action)

const fight = (g: G) => {
  const setup: BattleSetup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }, { from: 'actor', id: 'npc_buddy' }], foes: [{ from: 'unit', unit: enemyUnit('minion', 1) as Record<string, unknown> }] }
  const battle = clone(setupBattle(g.k, g.state, setup).battle)
  const run = new BattleRun(g.k, g.state, battle)
  const byActor = (id: string) => Object.values(run.battle.units).find((u) => u.actor === id)!
  return { run, pc: byActor('pc'), bud: byActor('npc_buddy'), foe: run.battle.units.f1 as BattleUnit }
}
const has = (u: BattleUnit, id: string): boolean => u.statuses.some((s) => s.id === id)
const sumMods = (run: BattleRun, kind: string, u: BattleUnit, other?: BattleUnit, tags: string[] = []): number => run.mods(kind as never, u, other, undefined, tags).reduce((s, p) => s + p.value, 0)

// =================================================================================================================================

describe('不變式 3855：partner_down——搭檔倒下時自己下一回合少 1 點行動點（3.7）', () => {
  it('小白倒下（down）：主角身上掛 ap_minus_1；下一回合開始少 1 點行動點（比沒裝的少 1）', () => {
    expect(TUNING_PARTNER_DOWN_STATUS).toBe('ap_minus_1')
    const g = tg()
    fit(g, 'tn_dog_p', 'npc_buddy')
    const w = fight(g)
    expect(has(w.pc, 'ap_minus_1')).toBe(false)
    w.run.setOut(w.bud, 'down')
    expect(has(w.pc, 'ap_minus_1')).toBe(true)
    expect(has(w.bud, 'ap_minus_1')).toBe(false)
    // 下一回合（不是第一個回合，才有回復）：行動點比沒裝的少 1
    const h = tg()
    const v = fight(h)
    v.run.setOut(v.bud, 'down')
    w.pc.uses.turns = 1
    v.pc.uses.turns = 1
    w.pc.ap.now = 0
    v.pc.ap.now = 0
    beginTurn(w.run, w.pc)
    beginTurn(v.run, v.pc)
    expect(v.pc.ap.now - w.pc.ap.now).toBe(1)
    expect(has(v.pc, 'ap_minus_1')).toBe(false)
  })

  it('昏過去（burnout）也算倒下；制伏、投降、逃走不算；指定的人以外的人倒下不算', () => {
    for (const [how, expected] of [['burnout', true], ['subdued', false], ['surrendered', false], ['fled', false]] as const) {
      const g = tg()
      fit(g, 'tn_dog_p', 'npc_buddy')
      const w = fight(g)
      w.run.setOut(w.bud, how)
      expect(has(w.pc, 'ap_minus_1'), how).toBe(expected)
    }
    const g = tg()
    fit(g, 'tn_dog_p', 'npc_buddy')
    const w = fight(g)
    w.run.setOut(w.foe, 'down')
    expect(has(w.pc, 'ap_minus_1')).toBe(false)
  })

  it('沒裝、裝著但沒指定人：不做；裝不穩（requires 不成立）反面照算；資料沒有 ap_minus_1 不做', () => {
    const none = tg()
    const a = fight(none)
    a.run.setOut(a.bud, 'down')
    expect(has(a.pc, 'ap_minus_1')).toBe(false)

    const loose = tg()
    fit(loose, 'tn_dog_p')
    const l = fight(loose)
    l.run.setOut(l.bud, 'down')
    expect(has(l.pc, 'ap_minus_1')).toBe(false)
    const unstable = tg()
    fit(unstable, 'tn_dog_u', 'npc_buddy')
    const u = fight(unstable)
    u.run.setOut(u.bud, 'down')
    expect(has(u.pc, 'ap_minus_1')).toBe(true)

    const noStatus = tg({ pack: TPACK((c) => { c.battle_status = [] }) })
    fit(noStatus, 'tn_dog_p', 'npc_buddy')
    const n = fight(noStatus)
    n.run.setOut(n.bud, 'down')
    expect(has(n.pc, 'ap_minus_1')).toBe(false)
  })

  it('搭檔倒下之前自己已經退出的人不再掛（不對退出的人做事）', () => {
    const g = tg()
    fit(g, 'tn_dog_p', 'npc_buddy')
    const w = fight(g)
    w.run.setOut(w.pc, 'down')
    w.run.setOut(w.bud, 'down')
    expect(has(w.pc, 'ap_minus_1')).toBe(false)
  })
})

describe('不變式 3856：partner_lost——搭檔因為忠誠太低離開名冊，沉溺大漲（3.7；忠犬的反面「死了或背叛」的近似）', () => {
  const setup = (id = 'tn_dog_w') => {
    const g = tg()
    g.commit(rosterJoin(g.k, g.state, 'npc_buddy'))
    fit(g, id, 'npc_buddy')
    return g
  }

  it('忠誠太低離開（loyalty）：主角沉溺 +PARTNER_LOST_SINK，並接一份 tuning.lost（句子不帶數字）', () => {
    expect(TUNING_PARTNER_LOST_SINK).toBe(20)
    expect(TUNING_LOST_ACTION).toBe('tuning.lost')
    const g = setup()
    const sink0 = g.state.actors.pc!.sink
    g.commit(rosterLeave(g.state, 'npc_buddy', 'loyalty'))
    expect(g.state.actors.pc!.sink).toBe(sink0 + TUNING_PARTNER_LOST_SINK)
    const lost = reports(g, 'tuning.lost')
    expect(lost).toHaveLength(1)
    expect(lost[0]!.outcome.summary).not.toMatch(/\d/)
    expect(lost[0]!.actor).toBe('pc')
  })

  it('玩家自己拿掉（removed）、他沉溺到頂（sunk）都不算；沒指定的、沒裝的不加', () => {
    for (const reason of ['removed', 'sunk', 'pc_sunk'] as const) {
      const g = setup()
      const sink0 = g.state.actors.pc!.sink
      g.commit(rosterLeave(g.state, 'npc_buddy', reason))
      expect(g.state.actors.pc!.sink, reason).toBe(sink0)
      expect(reports(g, 'tuning.lost'), reason).toHaveLength(0)
    }
    const h = tg()
    h.commit(rosterJoin(h.k, h.state, 'npc_buddy'))
    const sink0 = h.state.actors.pc!.sink
    h.commit(rosterLeave(h.state, 'npc_buddy', 'loyalty'))
    expect(h.state.actors.pc!.sink).toBe(sink0)
    expect(reports(h, 'tuning.lost')).toHaveLength(0)
  })

  it('指定的是別人時不加（離開的人不是 target）', () => {
    const g = tg()
    g.commit(rosterJoin(g.k, g.state, 'npc_buddy'))
    fit(g, 'tn_dog_w', 'npc_other')
    const sink0 = g.state.actors.pc!.sink
    g.commit(rosterLeave(g.state, 'npc_buddy', 'loyalty'))
    expect(g.state.actors.pc!.sink).toBe(sink0)
  })
})

describe('不變式 3857：靜水原型——同步上限 −1 級、喘口氣排光餘韻（3.8、3.13）', () => {
  it('cons { mod: sync_cap, amount: −1 }：裝著戰鬥修正 sync_cap 是 −1，沒裝是 0', () => {
    const g = tg()
    const before = fight(g)
    expect(sumMods(before.run, 'sync_cap', before.pc)).toBe(0)
    fit(g, 'tn_still_p')
    const w = fight(g)
    expect(sumMods(w.run, 'sync_cap', w.pc)).toBe(-1)
    expect(sumMods(w.run, 'sync_cap', w.bud)).toBe(0)
  })

  it('喘口氣本來就把隊上的餘韻與感載全消（裝著靜水也一樣）：短休「排一層餘韻」不需要另外掛點', () => {
    const g = tg()
    fit(g, 'tn_still_p')
    g.commit(draft([{ op: 'actor.track', id: 'pc', track: 'afterglow', delta: 3 }, { op: 'actor.track', id: 'pc', track: 'load', delta: 5 }]))
    expect(g.state.actors.pc!.afterglow).toBe(3)
    g.commit(breathDraft(g.k, g.state))
    expect(g.state.actors.pc!.afterglow).toBe(0)
    expect(g.state.actors.pc!.load).toBe(0)
  })
})

describe('不變式 3858：冰后原型——制伏溺感者的格鬥檢定 +2（3.25；對象條件 0km-FU1 接上 check.vs）', () => {
  it('對象是溺感者（單位標籤 sink_edge）時帶 subdue 標籤的戰鬥檢定 +2；對象不是、別的標籤、沒裝都不加', () => {
    const g = tg()
    fit(g, 'tn_ice_p')
    const w = fight(g)
    expect(sumMods(w.run, 'save', w.pc, w.foe, ['subdue'])).toBe(0)
    w.foe.tags.push('sink_edge')
    expect(sumMods(w.run, 'save', w.pc, w.foe, ['subdue'])).toBe(2)
    expect(sumMods(w.run, 'save', w.pc, w.foe, ['flee'])).toBe(0)
    expect(sumMods(w.run, 'save', w.bud, w.foe, ['subdue'])).toBe(0)
    const h = tg()
    const v = fight(h)
    v.foe.tags.push('sink_edge')
    expect(sumMods(v.run, 'save', v.pc, v.foe, ['subdue'])).toBe(0)
  })
})

describe('不變式 3859：轉換器——五筆資料照寫、載得進引擎', () => {
  const entries = (): Rec[] => (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: { tuning: Rec[] } }).content.tuning
  const by = (id: string): Rec => entries().find((t) => t.id === id)!

  it('忠犬（牆內）帶 partner_lost；忠犬原型帶 partner_down（都要 target）；靜水原型 cons 有 sync_cap −1、仍有 no_full_sync；冰后原型 effects 有 subdue +2（只對 sink_edge）', () => {
    expect([...by('tn_loyal_dog').flags].sort()).toEqual(['guard_target', 'partner_lost'])
    expect([...by('tn_loyal_dog_proto').flags].sort()).toEqual(['guard_target', 'partner_down'])
    expect(by('tn_loyal_dog').target).toBe('person')
    expect(by('tn_loyal_dog_proto').target).toBe('person')
    expect(by('tn_still_water_proto').cons).toContainEqual({ mod: 'sync_cap', amount: -1 })
    expect(by('tn_still_water_proto').flags).toContain('no_full_sync')
    expect(by('tn_ice_queen_proto').effects).toContainEqual({ check: { tags: ['subdue'], vs: ['sink_edge'] }, amount: 2 })
  })

  it('這四筆加上渴求原型載進整組功能加 CORE_PACK 沒有問題（ready 查被動效果的格式）', () => {
    const ids = ['tn_loyal_dog', 'tn_loyal_dog_proto', 'tn_still_water_proto', 'tn_ice_queen_proto', 'tn_craving_proto']
    const extra = { id: 'w11_pack', content: { tuning: ids.map((id) => structuredClone(by(id))) } } as unknown as ContentPack
    expect(() => new GameClass({ features: allFeatures(), content: [CORE_PACK, extra] })).not.toThrow()
  })

  it('unresolved：這幾筆沒有 engine-gap 了（0km-FU1 補上忠犬與渴求的開場狀態）；approx 少了冰后原型', () => {
    const un = (JSON.parse(readFileSync(new URL('../../../tools/import/out/tuning.unresolved.json', import.meta.url), 'utf8')) as { unresolved: Rec[] }).unresolved
    const gaps = un.filter((u) => u.class === 'engine-gap').map((u) => `${u.id}`).sort()
    expect(gaps).toEqual([])
    expect(un.filter((u) => u.class === 'approx').map((u) => u.id).sort()).toEqual(['tn_loyal_dog', 'tn_spotlight_proto', 'tn_still_water_proto', 'tn_still_water_proto'])
  })
})
