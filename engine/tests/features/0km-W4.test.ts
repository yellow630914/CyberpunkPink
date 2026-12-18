// 不變式 3911～3913。
// 0km-W4：新的管理行動 rewrite（改寫地形）、scramble（重排）。規格：dev/work/0km-plan.md 3.16 節、5.1 W4 列；CYBERSPACE 6.6 節。
// 兩個行動來自駭入程式：裝著、算數的構裝的 admin 欄位寫了名字才有（還要有 admin 標籤）。內容都是測試自帶的最小假資料（含狀態 signal_bog 的副本）。

import { describe, expect, it } from 'vitest'
import type { BattleOptions, BattleSetup, BattleUnit, ContentPack, Kernel, GameState } from '../../src'
import { BattleBlocked, BattleRun, aiStep, battleOptions, beginTurn, clone, createKernel, performAction, readyFeatures, setupBattle } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { ADMIN_NAMES, BOG_STATUS, DEFAULT_NETCOMBAT_RULES, adminCalc, hasProgram, netcombatFeature, netcombatRules } from '../../src/features/netcombat'
import { fixDice, laceUnit, makeState, netAvatar } from '../../src/testkit'

type Rec = Record<string, unknown>

const STATUSES = [
  ...(['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: `一類構裝（${s}）被干擾，停用一回合。`, until: 'own_turn_end', turns: 1, kind: 'debuff' })),
  // 照 engine/data/rules/battle_statuses.json 的 signal_bog（S22）
  { id: 'held_test', name: '定住', desc: '定在那一格。', hold_slot: true, until: 'own_turn_end', turns: 1, kind: 'debuff' },
  { id: 'signal_bog', name: '訊號泥沼', desc: '陷在被改寫的訊號裡：每回合開始感載 +4，換位多花 1 點行動點，三回合。', turn_start: { load: 4 }, mods: { move_ap: 1 }, until: 'own_turn_start', turns: 3, kind: 'debuff' },
]
const SKILLS = [
  { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' },
  { id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' },
  { id: 'sync', name: '同步', attr: 'resolve', desc: '同步。' },
]
const prog = (id: string, name: string, admin: Rec) => ({ id, class: 'hack', name, grade: 1, legal: 'banned', admin })
const CONSTRUCTS = [
  prog('cs_rewrite_3', '改寫 III', { rewrite: {} }),
  prog('cs_rewrite_4', '改寫 IV', { rewrite: { slots: 2 } }),
  prog('cs_rewrite_cheap', '改寫（便宜）', { rewrite: { ram: 2 } }),
  prog('cs_loading', '讀取中', { crack: { bonus: 6 }, scramble: { ram: 2 } }),
  prog('cs_mop', '拖把', { wipe: { amount: 10 } }),
]
const PACK: ContentPack = { id: 'w4_test', content: { battle_status: STATUSES, skill: SKILLS, construct: CONSTRUCTS } } as unknown as ContentPack

const NET = (o: Rec = {}) => ({ sync: 'standard', sync_max: 'full', broken: [] as string[], admin: 3, ...o })
const DECK = (ids: string[] = []) => ({ grade: 2, firewall: 12, slots: [] as string[], constructs: ids.map((id) => ({ id, class: 'hack', grade: 1 })) })
const runner = (i: number, ids: string[] = [], o: Rec = {}) => netAvatar(i, 1, { weapons: [], tags: ['netrunner', 'admin'], pools: { ram: { now: 10, max: 10, regen: 2 } }, ext: { net: NET(), deck: DECK(ids) }, ...o } as never)
const lace = (o: Rec = {}) => laceUnit('minion', 1, { weapons: [], ext: { net: { sync: 'standard', sync_max: 'full', broken: [] }, deck: DECK() }, ...o } as never)
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })
const setup = (allies: unknown[], foes: unknown[], more: Partial<BattleSetup> = {}): BattleSetup =>
  ({ mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: allies.map(raw), foes: foes.map(raw), field: { trace: 20 }, origin: { escapable: true }, ...more }) as BattleSetup

interface Arena {
  k: Kernel
  state: GameState
  battle: ReturnType<typeof setupBattle>['battle']
  run(dice?: number[]): BattleRun
  a(i: number): BattleUnit
  f(i: number): BattleUnit
}
function arena(s: BattleSetup): Arena {
  const k = createKernel([deckFeature, netcombatFeature, combatFeature])
  k.content.loadPack(PACK)
  readyFeatures(k)
  const state = makeState()
  const battle = clone(setupBattle(k, state, s).battle)
  state.battle = battle
  return {
    k, state, battle,
    run: (dice) => (dice ? fixDice(new BattleRun(k, state, battle), dice) : new BattleRun(k, state, battle)),
    a: (i) => battle.units[`a${i}`]!,
    f: (i) => battle.units[`f${i}`]!,
  }
}
const turnTo = (a: Arena, id: string): BattleUnit => {
  const b = a.battle
  b.turn = b.order.indexOf(id)
  const u = b.units[id]!
  u.ap.now = u.ap.max
  u.control = 'player'
  return u
}
const options = (a: Arena): BattleOptions => battleOptions(a.k, a.state)!
const opt = (a: Arena, id: string) => options(a).actions.find((x) => x.id === id)
const ring = (a: Arena): string[] => options(a).actions.map((x) => x.id).filter((id) => id === 'adm_rewrite' || id === 'adm_scramble')
const doAct = (a: Arena, who: string, action: string, target: unknown, pick?: Rec, dice: number[] = [20]) => {
  const run = a.run([...dice, ...Array(60).fill(10)])
  const def = a.k.battle.getAction(action)!
  performAction(run, run.unit(who), def, target as never, { action, target, ...(pick ? { pick } : {}) } as never)
  run.settle()
  return run.beats
}
const slot = (n: number) => ({ side: 'foe', slot: n })
const trace = (a: Arena): unknown => a.battle.field.trace

describe('0km-W4：名字與規則表', () => {
  it('ADMIN_NAMES 多了 rewrite、scramble；規則表預設 rewrite 3 RAM 一格、scramble 2 RAM', () => {
    expect(ADMIN_NAMES).toEqual(expect.arrayContaining(['rewrite', 'scramble']))
    expect(DEFAULT_NETCOMBAT_RULES.admin.rewrite).toEqual({ ram: 3, slots: 1 })
    expect(DEFAULT_NETCOMBAT_RULES.admin.scramble).toEqual({ ram: 2 })
    const a = arena(setup([runner(1, ['cs_rewrite_3'])], [lace()]))
    expect(netcombatRules(a.k).admin.rewrite).toEqual({ ram: 3, slots: 1 })
  })

  it('adminCalc：程式的 ram、slots 蓋過預設（ram 取低、slots 取高）', () => {
    const a = arena(setup([runner(1, ['cs_rewrite_4', 'cs_rewrite_cheap'])], [lace()]))
    expect(adminCalc(a.run(), a.a(1), 'rewrite')).toMatchObject({ ram: 2, slots: 2 })
    expect(adminCalc(a.run(), a.a(1), 'scramble')).toMatchObject({ ram: 2 })
  })
})

describe('0km-W4：有沒有這兩個行動（來自裝著的程式）', () => {
  it('有 admin 標籤、裝著寫了名字的程式才有；沒程式、沒標籤、程式破損都沒有', () => {
    const a = arena(setup([runner(1, ['cs_rewrite_3']), runner(2, ['cs_loading']), runner(3), runner(4, ['cs_rewrite_3'], { tags: ['netrunner'] }), runner(5, ['cs_rewrite_3'], { ext: { net: NET({ broken: ['cs_rewrite_3'] }), deck: DECK(['cs_rewrite_3']) } }), runner(6, ['cs_mop'])], [lace()]))
    turnTo(a, 'a1')
    expect(ring(a)).toEqual(['adm_rewrite'])
    turnTo(a, 'a2')
    expect(ring(a)).toEqual(['adm_scramble'])
    for (const id of ['a3', 'a4', 'a5', 'a6']) {
      turnTo(a, id)
      expect(ring(a), id).toEqual([])
    }
    expect(hasProgram(a.run(), a.a(1), 'rewrite')).toBe(true)
    expect(hasProgram(a.run(), a.a(1), 'scramble')).toBe(false)
  })

  it('淺檔的駭入程式不算（跟著主控走）', () => {
    const a = arena(setup([runner(1, ['cs_rewrite_3'], { ext: { net: NET({ sync: 'shallow' }), deck: DECK(['cs_rewrite_3']) } })], [lace()]))
    turnTo(a, 'a1')
    expect(ring(a)).toEqual([])
  })

  it('圓環上的樣子：技能那一圈、行動點 0、RAM 3 與 2、標籤 admin 與 admin:<名字>；modes 只有內海', () => {
    const a = arena(setup([runner(1, ['cs_rewrite_3', 'cs_loading'])], [lace()]))
    turnTo(a, 'a1')
    expect(opt(a, 'adm_rewrite')).toMatchObject({ cost: { ap: 0, ram: 3 }, group: 'skill', icon: 'admin' })
    expect(opt(a, 'adm_scramble')).toMatchObject({ cost: { ap: 0, ram: 2 }, group: 'skill', icon: 'admin' })
    expect(a.k.battle.getAction('adm_rewrite')!.tags).toEqual(expect.arrayContaining(['admin', 'admin:rewrite']))
    expect(a.k.battle.getAction('adm_scramble')!.tags).toEqual(expect.arrayContaining(['admin', 'admin:scramble']))
    expect(a.k.battle.getAction('adm_scramble')!.modes).toEqual(['net'])
  })

  it('次數與七個行動共用：這一回合做滿之後兩個都灰掉，原因寫次數', () => {
    const a = arena(setup([runner(1, ['cs_rewrite_3', 'cs_loading'], { ext: { net: NET({ admin: 1 }), deck: DECK(['cs_rewrite_3', 'cs_loading']) } })], [lace(), lace()]))
    turnTo(a, 'a1')
    doAct(a, 'a1', 'adm_rewrite', slot(1))
    expect(a.a(1).uses['turn:admin']).toBe(1)
    expect(opt(a, 'adm_rewrite')!.blocks[0]).toContain('1 次')
    expect(opt(a, 'adm_scramble')!.blocks[0]).toContain('1 次')
  })
})

describe('0km-W4：rewrite 改寫地形', () => {
  it('站在那一格的人掛訊號泥沼（三回合，給的人是做的人）；花 3 RAM、一次管理行動、追蹤度 +1；不擲檢定（骰面 1 也成功）', () => {
    const a = arena(setup([runner(1, ['cs_rewrite_3'])], [lace(), lace()]))
    turnTo(a, 'a1')
    const ram0 = a.a(1).pools.ram!.now
    const beats = doAct(a, 'a1', 'adm_rewrite', slot(2), undefined, [1])
    expect(a.f(2).statuses.find((s) => s.id === BOG_STATUS)).toMatchObject({ by: 'a1', until: { at: 'turn_start', of: 'f2', turns: 3 } })
    expect(a.f(1).statuses.some((s) => s.id === BOG_STATUS)).toBe(false)
    expect(ram0 - a.a(1).pools.ram!.now).toBe(3)
    expect(a.a(1).uses['turn:admin']).toBe(1)
    expect(trace(a)).toBe(21)
    expect(beats.find((b) => b.tag === 'admin' && b.data?.admin === 'rewrite')?.data).toMatchObject({ ok: true, slot: 2, slots: [2], caught: 1 })
  })

  it('空的格子灰掉（原因一句）、硬做也擋', () => {
    const a = arena(setup([runner(1, ['cs_rewrite_3'])], [lace()]))
    turnTo(a, 'a1')
    const t = (n: number) => opt(a, 'adm_rewrite')!.targets.find((x) => 'slot' in x.target && x.target.slot === n)!
    expect(t(1).blocks).toEqual([])
    expect(t(3).blocks).toEqual(['那一格沒有人，改寫了也沒有人陷進去。'])
    expect(() => doAct(a, 'a1', 'adm_rewrite', slot(3))).toThrow(BattleBlocked)
  })

  it('一格的程式不列 also；IV（slots 2）列 also，選的那一格也掛；沒選就補離主要那一格最近、有人的格', () => {
    const one = arena(setup([runner(1, ['cs_rewrite_3'])], [lace(), lace()]))
    turnTo(one, 'a1')
    expect(opt(one, 'adm_rewrite')!.picks).toEqual([])
    const a = arena(setup([runner(1, ['cs_rewrite_4'])], [lace(), lace(), lace(), lace()]))
    turnTo(a, 'a1')
    const picks = opt(a, 'adm_rewrite')!.picks
    expect(picks.map((p) => p.key)).toEqual(['also'])
    expect(picks[0]).toMatchObject({ kind: 'foe_slot', required: false })
    doAct(a, 'a1', 'adm_rewrite', slot(1), { also: 4 })
    const bog = (n: number) => a.f(n).statuses.some((s) => s.id === BOG_STATUS)
    expect([bog(1), bog(2), bog(3), bog(4)]).toEqual([true, false, false, true])
    const b = arena(setup([runner(1, ['cs_rewrite_4'])], [lace(), lace(), lace()]))
    turnTo(b, 'a1')
    doAct(b, 'a1', 'adm_rewrite', slot(2))
    const bogB = (n: number) => b.f(n).statuses.some((s) => s.id === BOG_STATUS)
    expect([bogB(1), bogB(2), bogB(3)]).toEqual([true, true, false])
  })

  it('另一格是空的就只掛主要那一格；also 選的格不在 1～4 的選擇被忽略', () => {
    const a = arena(setup([runner(1, ['cs_rewrite_4'])], [lace(), lace()]))
    turnTo(a, 'a1')
    doAct(a, 'a1', 'adm_rewrite', slot(1), { also: 9 })
    expect(a.f(1).statuses.some((s) => s.id === BOG_STATUS)).toBe(true)
    expect(a.f(2).statuses.some((s) => s.id === BOG_STATUS)).toBe(true)
    const solo = arena(setup([runner(1, ['cs_rewrite_4'])], [lace()]))
    turnTo(solo, 'a1')
    const beats = doAct(solo, 'a1', 'adm_rewrite', slot(1), { also: 3 })
    expect(beats.find((b) => b.tag === 'admin' && b.data?.admin === 'rewrite')?.data?.slots).toEqual([1])
  })

  it('訊號泥沼的效果走狀態資料：他的下一個回合開始感載 +4、換位多 1 點行動點；走出去的人還帶著、後來走進那一格的人沒有', () => {
    const a = arena(setup([runner(1, ['cs_rewrite_3'])], [lace(), lace()]))
    turnTo(a, 'a1')
    doAct(a, 'a1', 'adm_rewrite', slot(1))
    const f1 = a.f(1)
    const load0 = f1.load?.now ?? 0
    beginTurn(a.run(), f1)
    expect(f1.load!.now - load0).toBe(4)
    expect(a.run().mods('move_ap', f1).reduce((s, p) => s + p.value, 0)).toBe(1)
    // 換位走了還帶著；站到那一格的別人沒有
    const run = a.run()
    run.place(f1, 2)
    expect(f1.statuses.some((s) => s.id === BOG_STATUS)).toBe(true)
    expect(a.f(2).slot).toBe(1)
    expect(a.f(2).statuses.some((s) => s.id === BOG_STATUS)).toBe(false)
  })

  it('AI：沒陷進泥沼的敵人值得改寫，已經陷進去的不值；目標是那個人站的格子', () => {
    const a = arena(setup([lace(), lace()], [runner(1, ['cs_rewrite_3'])]))
    const def = a.k.battle.getAction('adm_rewrite')!
    const foeAdmin = a.f(1)
    const t = a.a(1)
    expect(def.aiTarget!(a.run(), foeAdmin, t)).toEqual({ side: 'ally', slot: t.slot })
    expect(def.aiScore!(a.run(), foeAdmin, t)).toBeGreaterThan(0)
    a.run().applyStatus(t, BOG_STATUS, { by: foeAdmin })
    expect(def.aiScore!(a.run(), foeAdmin, t)).toBeNull()
    // 敵方做的不加追蹤度（沒有追蹤度的我方事）
    const run = a.run()
    foeAdmin.ap.now = foeAdmin.ap.max
    performAction(run, foeAdmin, def, { side: 'ally', slot: a.a(2).slot }, { action: 'adm_rewrite', target: { side: 'ally', slot: a.a(2).slot } })
    expect(a.a(2).statuses.some((s) => s.id === BOG_STATUS)).toBe(true)
    expect(trace(a)).toBe(20)
  })
})

describe('0km-W4：scramble 重排', () => {
  const cells = (a: Arena) => [1, 2, 3, 4].map((n) => Object.values(a.battle.units).find((u) => u.side === 'foe' && u.slot === n && !u.out)?.id ?? '-')

  it('目標和他那一邊隨機一格的人交換（骰 d<候選數>，候選照格子排）；落腳那一格的遮蔽降成暴露，別的格不動', () => {
    const mk = () => arena(setup([runner(1, ['cs_loading'])], [lace(), lace(), lace()], { cover: { ally: [0, 0, 0, 0], foe: [2, 1, 2, 0] } }))
    // 目標站第 2 格：候選是第 1、3 格。骰 1 → 第 1 格
    const a = mk()
    turnTo(a, 'a1')
    expect(cells(a)).toEqual(['f1', 'f2', 'f3', '-'])
    doAct(a, 'a1', 'adm_scramble', { unit: 'f2' }, undefined, [1])
    expect(cells(a)).toEqual(['f2', 'f1', 'f3', '-'])
    expect(a.battle.cover.foe.map((c) => c.level)).toEqual([0, 1, 2, 0])
    // 骰 2 → 第 3 格
    const b = mk()
    turnTo(b, 'a1')
    doAct(b, 'a1', 'adm_scramble', { unit: 'f2' }, undefined, [2])
    expect(cells(b)).toEqual(['f1', 'f3', 'f2', '-'])
    expect(b.battle.cover.foe.map((c) => c.level)).toEqual([2, 1, 0, 0])
  })

  it('花 2 RAM、一次管理行動、追蹤度 +1；不擲檢定；記一拍 admin（from、to、swap）', () => {
    const a = arena(setup([runner(1, ['cs_loading'])], [lace(), lace()]))
    turnTo(a, 'a1')
    const ram0 = a.a(1).pools.ram!.now
    const beats = doAct(a, 'a1', 'adm_scramble', { unit: 'f1' }, undefined, [1])
    expect(ram0 - a.a(1).pools.ram!.now).toBe(2)
    expect(a.a(1).uses['turn:admin']).toBe(1)
    expect(trace(a)).toBe(21)
    expect(beats.find((b) => b.tag === 'admin' && b.data?.admin === 'scramble')?.data).toMatchObject({ ok: true, target: 'f1', from: 1, to: 2, swap: 'f2' })
  })

  it('落腳那一格是打不破的遮蔽（煙霧）就不降；落腳那一格本來就暴露也行', () => {
    const a = arena(setup([runner(1, ['cs_loading'])], [lace(), lace()], { cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] } }))
    a.battle.cover.foe[1] = { level: 1, hp: 0, soft: { kind: 'smoke' } }
    turnTo(a, 'a1')
    const beats = doAct(a, 'a1', 'adm_scramble', { unit: 'f1' }, undefined, [1])
    expect(a.battle.cover.foe[1]!.level).toBe(1)
    expect(beats.find((b) => b.tag === 'admin' && b.data?.admin === 'scramble')?.data?.soft).toBe(true)
    const b = arena(setup([runner(1, ['cs_loading'])], [lace(), lace()]))
    turnTo(b, 'a1')
    doAct(b, 'a1', 'adm_scramble', { unit: 'f1' }, undefined, [1])
    expect(cells(b)).toEqual(['f2', 'f1', '-', '-'])
  })

  it('換不了的灰掉、硬做擋下：只剩他一個、他那一格被斷路、被定住、對面是被斷路的格子', () => {
    const solo = arena(setup([runner(1, ['cs_loading'])], [lace()]))
    turnTo(solo, 'a1')
    const why = (a: Arena, id: string) => opt(a, 'adm_scramble')!.targets.find((x) => 'unit' in x.target && x.target.unit === id)!.blocks
    expect(why(solo, 'f1')).toHaveLength(1)
    expect(() => doAct(solo, 'a1', 'adm_scramble', { unit: 'f1' })).toThrow(BattleBlocked)

    const cutIt = arena(setup([runner(1, ['cs_loading'])], [lace(), lace(), lace()]))
    turnTo(cutIt, 'a1')
    cutIt.run().cutSlot('foe', 2, 5)
    expect(why(cutIt, 'f2')).toHaveLength(1)
    // 第 1 格被斷路：f3 還能和 f2 換，不能和 f1 換 → 骰 1 只有一個候選
    const c2 = arena(setup([runner(1, ['cs_loading'])], [lace(), lace(), lace()]))
    turnTo(c2, 'a1')
    c2.run().cutSlot('foe', 1, 5)
    expect(why(c2, 'f3')).toEqual([])
    doAct(c2, 'a1', 'adm_scramble', { unit: 'f3' }, undefined, [1])
    expect(cells(c2)).toEqual(['f1', 'f3', 'f2', '-'])

    const held = arena(setup([runner(1, ['cs_loading'])], [lace(), lace()]))
    turnTo(held, 'a1')
    held.run().applyStatus(held.f(1), 'held_test', { by: held.a(1), force: true })
    expect(why(held, 'f1')).toHaveLength(1)
    expect(why(held, 'f2')).toHaveLength(1)
  })

  it('同一個存檔狀態、同一串行動：隨機的結果一樣（不靠 fixDice）；不同的戰鬥骰面可以不一樣', () => {
    const play = (): string[] => {
      const a = arena(setup([runner(1, ['cs_loading'])], [lace(), lace(), lace(), lace()]))
      turnTo(a, 'a1')
      const run = a.run()
      performAction(run, run.unit('a1'), a.k.battle.getAction('adm_scramble')!, { unit: 'f2' }, { action: 'adm_scramble', target: { unit: 'f2' } })
      return cells(a)
    }
    expect(play()).toEqual(play())
    // 四個人、目標在第 2 格：候選三個；骰面 1、2、3 各到一個不同的格
    const seen = new Set<string>()
    for (const d of [1, 2, 3]) {
      const a = arena(setup([runner(1, ['cs_loading'])], [lace(), lace(), lace(), lace()]))
      turnTo(a, 'a1')
      doAct(a, 'a1', 'adm_scramble', { unit: 'f2' }, undefined, [d])
      seen.add(String(a.f(2).slot))
    }
    expect([...seen].sort()).toEqual(['1', '3', '4'])
  })

  it('AI：站在遮蔽後面的人值得重排；目標是那個人', () => {
    const a = arena(setup([lace(), lace()], [runner(1, ['cs_loading'])], { cover: { ally: [2, 0, 0, 0], foe: [0, 0, 0, 0] } }))
    const def = a.k.battle.getAction('adm_scramble')!
    const user = a.f(1)
    expect(def.aiTarget!(a.run(), user, a.a(1))).toEqual({ unit: 'a1' })
    expect(def.aiScore!(a.run(), user, a.a(1))).toBeGreaterThan(0)
    expect(def.aiScore!(a.run(), user, a.a(2))).toBeNull()
  })

  it('敵方潛網者拿著程式，AI 一步之內做的事不會丟錯（aiStep）', () => {
    const a = arena(setup([lace(), lace()], [runner(1, ['cs_rewrite_3', 'cs_loading'], { control: 'ai' })], { cover: { ally: [2, 0, 0, 0], foe: [0, 0, 0, 0] } }))
    const user = a.f(1)
    a.battle.turn = a.battle.order.indexOf(user.id)
    user.ap.now = user.ap.max
    const run = a.run()
    for (let i = 0; i < 6; i++) expect(() => aiStep(run, user)).not.toThrow()
  })
})
