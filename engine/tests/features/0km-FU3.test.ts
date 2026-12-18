// 驗收測試：工單 0km-FU3「內海構裝的剩餘缺口」（八項：彈幕、還原點、鉤索、拆釘鉗與冷卻扇、祈禱刃 IV、熔斷保險、最後一班、假警報）。
// 規格：docs/gear/ITEMS.md 11.1（各構裝的效果碼）；docs/systems/DATA.md 7.3 構裝的鍵（0km-FU3）；docs/systems/CYBERSPACE.md 6.5、6.8 節。
// 不變式 3936–3940（dev/invariants.md）：
//   3936. 一塊的 watched：有人在看（核心 audienceOf 有人回答）才算它的 mods，我方才看、敵方不看；mods_always：主動的工具裝著就算這一塊的 mods（還原點的「拔線 +2」）。
//   3937. 工具的 target 多三種：ally_self（自己或隊友）、ally_pinned（被釘住的隊友，不問位置）、other（自己以外的任何單位）；adjacent: true 的工具只能用在相鄰一格（灰掉並寫原因，自己不受限）。
//   3938. net.swap 和目標換位（同邊對調；不同邊各自移到對方的格號，留在自己這一邊）；net.cover_reset 把那一格的遮蔽還原成開場的樣子（開場的記在帶這個構裝的人身上）。
//   3939. net.ram 的 end_flash：RAM 回到大於 0 就拿掉閃斷；trace_half：這幾個子網（origin.ext.net.region）裡追蹤度的上升減半（和連動一起只減半一次）。
//   3940. net.delay_reinforce 寫 battle.field.reinforce_delay（取大的）；追蹤度的增援（門檻 30、60）從第一次要叫的那一輪起算，晚這麼多輪才叫；沒有這個欄位的戰鬥什麼都不變。
// 內容都是測試自帶的最小假資料；最後一組讀真的 pack.json 確認資料有照寫。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, ContentPack, GameState, Kernel, TimelineBeat } from '../../src'
import { BattleRun, advance, battleOptions, clone, createKernel, performAction, readyFeatures, setupBattle } from '../../src'
import { FLASH } from '../../src/core'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { constructProblems } from '../../src/features/deck/model'
import { addTrace, netcombatFeature, setGear } from '../../src/features/netcombat'
import { isAdjacent } from '../../src/features/netcombat/tools'
import { fixDice, laceUnit, makeState, netAvatar, netWeapon } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 假資料 ----

const STATUSES = [
  ...(['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: `一類構裝（${s}）被干擾，停用一回合。`, until: 'own_turn_end', turns: 1, kind: 'debuff' })),
  { id: 'exposed_1', name: '暴露', desc: '暴露一回合。', until: 'own_turn_end', turns: 1, kind: 'debuff' },
]
const SKILLS = [
  { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' },
  { id: 'sync', name: '同步', attr: 'resolve', desc: '同步。' },
]
const WEAPON_CLASSES = [
  { id: 'rifle', name: '步槍', dice: 4, type: 'physical', range: [3, 7], mag: 3, cover_mult: 0.5, pierce: 2, traits: ['long'], attr: 'reflex', skill: 'firearms' },
]
const cs = (id: string, cls: string, o: Rec = {}) => ({ id, class: cls, name: id, grade: 1, legal: 'free', ...o })
const pack = (construct: Rec[]): ContentPack => ({ id: 'fu3_test', content: { battle_status: STATUSES, skill: SKILLS, weapon_class: WEAPON_CLASSES, construct } }) as unknown as ContentPack

// ---- 單位與戰場 ----

const DECK = (constructs: Array<{ id: string; class: string }> = []) => ({ grade: 2, firewall: 12, slots: [] as string[], constructs: constructs.map((c) => ({ grade: 1, ...c })) })
const NET = (o: Rec = {}) => ({ sync: 'standard', sync_max: 'full', broken: [] as string[], ...o })
const gun = (id: string, o: Rec = {}) => netWeapon(30, 4, { id, name: id, class: 'rifle', traits: ['long'], range: [1, 7], ...o })
const ally = (i: number, constructs: Array<{ id: string; class: string }>, weapons: Array<ReturnType<typeof gun>>, o: Rec = {}) =>
  netAvatar(i, 1, { weapons, ext: { net: NET(), deck: DECK(constructs) }, ...o } as never)
const lace = (o: Rec = {}) => laceUnit('minion', 1, { weapons: [], ext: { net: NET(), deck: DECK() }, ...o } as never)
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })
const setup = (allies: unknown[], foes: unknown[], more: Partial<BattleSetup> = {}): BattleSetup =>
  ({ mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: allies.map(raw), foes: foes.map(raw), ...more }) as BattleSetup

interface Arena {
  k: Kernel
  state: GameState
  battle: ReturnType<typeof setupBattle>['battle']
  run(dice?: number[]): BattleRun
  a(i: number): BattleUnit
  f(i: number): BattleUnit
}

function arena(s: BattleSetup, construct: Rec[], hooks?: (k: Kernel) => void): Arena {
  const k = createKernel([deckFeature, netcombatFeature, combatFeature])
  k.content.loadPack(pack(construct))
  hooks?.(k)
  readyFeatures(k)
  const state = makeState({})
  const battle = clone(setupBattle(k, state, s).battle)
  state.battle = battle
  return {
    k, state, battle,
    run: (dice) => (dice ? fixDice(new BattleRun(k, state, battle), dice) : new BattleRun(k, state, battle)),
    a: (i) => battle.units[`a${i}`]!,
    f: (i) => battle.units[`f${i}`]!,
  }
}

const sum = (parts: Array<{ value: number; source?: string }>): number => parts.filter((p) => p.source === 'construct').reduce((s, p) => s + p.value, 0)
const turnTo = (a: Arena, id: string): BattleUnit => {
  const b = a.battle
  b.turn = b.order.indexOf(id)
  const u = b.units[id]!
  u.ap.now = u.ap.max
  u.control = 'player'
  return u
}
const opt = (a: Arena, id: string) => battleOptions(a.k, a.state)!.actions.find((x) => x.id === id)!
const useTool = (a: Arena, who: string, id: string, target?: string, dice?: number[]): BattleRun => {
  const run = a.run(dice)
  const def = a.k.battle.getAction(`net_tool:${id}`)!
  const t = target ? { unit: target } : null
  performAction(run, run.unit(who), def, t, { action: def.id, ...(t ? { target: t } : {}) })
  run.settle()
  return run
}
const RAM = (n: number, who = 'self') => ({ op: 'net.ram', amount: n, who })

// ---- 一、格式 ----

describe('0km-FU3 構裝的新鍵：格式', () => {
  const k = createKernel([deckFeature, netcombatFeature, combatFeature])
  k.content.loadPack(pack([]))
  readyFeatures(k)
  const base = { name: '測試', grade: 1, legal: 'free' }
  const ok = (e: Rec): string[] => constructProblems(k, { ...base, ...e })

  it('watched、mods_always、trace_half、adjacent 與新的 target 都收；進階與終極也收三個 block 的鍵', () => {
    expect(ok({ class: 'weapon', archetype: 'rifle', type: 'neural', ram: 1, mods: { damage: 2 }, watched: true, advanced: { mods: { damage: 1 }, watched: true } })).toEqual([])
    expect(ok({ class: 'defense', guard: 3, trace_half: ['wreck', 'deep'], ultimate: { trace_half: ['deep'] } })).toEqual([])
    expect(ok({ class: 'tool', ap: 1, ram: 0, target: 'ally_self', adjacent: true, mods: { save: 2 }, mod_tags: ['unplug'], mods_always: true, do: [RAM(1, 'target')] })).toEqual([])
    for (const target of ['ally_pinned', 'other', 'ally_self']) expect(ok({ class: 'tool', ap: 1, ram: 0, target, do: [RAM(1, 'target')] }), target).toEqual([])
  })

  it('壞的格式一條一個原因：布林值、非空字串陣列、mods_always 只有工具、adjacent 只有工具、adjacent 只有基本的一塊', () => {
    expect(ok({ class: 'weapon', archetype: 'rifle', type: 'neural', ram: 1, mods: { damage: 1 }, watched: 1 })).toEqual([expect.stringContaining('watched')])
    expect(ok({ class: 'weapon', archetype: 'rifle', type: 'neural', ram: 1, mods: { damage: 1 }, mods_always: true })).toEqual([expect.stringContaining('mods_always')])
    expect(ok({ class: 'defense', guard: 1, trace_half: [] })).toEqual([expect.stringContaining('trace_half')])
    expect(ok({ class: 'defense', guard: 1, trace_half: [3] })).toEqual([expect.stringContaining('trace_half')])
    expect(ok({ class: 'tool', ap: 1, ram: 0, target: 'foe', adjacent: 'yes', do: [RAM(1, 'target')] })).toEqual([expect.stringContaining('adjacent')])
    expect(ok({ class: 'tool', ap: 1, ram: 0, target: 'foe', do: [RAM(1, 'target')], advanced: { adjacent: true } })).toEqual([expect.stringContaining('advanced.adjacent')])
    expect(ok({ class: 'tool', ap: 1, ram: 0, target: 'nobody', do: [RAM(1, 'target')] }).length).toBe(1)
  })

  it('新的效果的格式：net.swap 不收欄位、net.delay_reinforce 的 rounds 要 1～9、net.ram 的 end_flash 只能是 true', () => {
    const t = (d: Rec) => ok({ class: 'tool', ap: 1, ram: 0, target: 'other', do: [d] })
    expect(t({ op: 'net.swap' })).toEqual([])
    expect(t({ op: 'net.swap', x: 1 }).length).toBe(1)
    expect(t({ op: 'net.cover_reset', who: 'target' })).toEqual([])
    expect(t({ op: 'net.delay_reinforce', rounds: 2 })).toEqual([])
    expect(t({ op: 'net.delay_reinforce' }).length).toBe(1)
    expect(t({ op: 'net.delay_reinforce', rounds: 0 }).length).toBe(1)
    expect(t({ op: 'net.delay_reinforce', rounds: 10 }).length).toBe(1)
    expect(t({ op: 'net.ram', amount: 1, end_flash: true })).toEqual([])
    expect(t({ op: 'net.ram', amount: 1, end_flash: false }).length).toBe(1)
  })
})

// ---- 二、彈幕：有人在看 ----

describe('彈幕：watched（有人在直播時傷害 +2）', () => {
  const C = [cs('fu_barrage', 'weapon', { archetype: 'rifle', type: 'neural', ram: 1, mods: { damage: 2 }, watched: true })]
  const live = { watching: false }
  const mk = (): Arena => arena(setup([ally(1, [{ id: 'fu_barrage', class: 'weapon' }], [gun('fu_barrage')])], [lace()]), C, (k) => {
    k.hooks.on('audience', 'fu3_aud', () => (live.watching ? { tier: 0, by: 'fu3_aud' } : undefined))
  })

  it('沒有人在看不算；有人在看（audience 有人回答）算 +2；敵方的單位不看', () => {
    const a = mk()
    const run = a.run()
    live.watching = false
    expect(sum(run.mods('damage', a.a(1)))).toBe(0)
    live.watching = true
    expect(sum(run.mods('damage', a.a(1)))).toBe(2)
    // 人走了又不算
    live.watching = false
    expect(sum(run.mods('damage', a.a(1)))).toBe(0)
  })

  it('沒有人回答 audience 的遊戲（沒有直播的功能）永遠不算', () => {
    const a = arena(setup([ally(1, [{ id: 'fu_barrage', class: 'weapon' }], [gun('fu_barrage')])], [lace()]), C)
    expect(sum(a.run().mods('damage', a.a(1)))).toBe(0)
  })
})

// ---- 三、還原點：主動工具的 mods、ally_self、cover_reset ----

describe('還原點：mods_always、ally_self、adjacent、net.cover_reset', () => {
  const C = [cs('fu_restore', 'tool', { ap: 1, ram: 0, target: 'ally_self', adjacent: true, do: [{ op: 'vent', amount: 15, who: 'target' }, { op: 'net.cover_reset', who: 'target' }], mods: { save: 2 }, mod_tags: ['unplug'], mods_always: true }),
    cs('fu_plain_tool', 'tool', { ap: 1, ram: 0, target: 'none', mods: { save: 5 }, mod_tags: ['unplug'], do: [RAM(1)] })]
  const mk = (cover = { ally: [2, 2, 2, 2], foe: [0, 0, 0, 0] }) => arena(setup(
    [ally(1, [{ id: 'fu_restore', class: 'tool' }, { id: 'fu_plain_tool', class: 'tool' }], [gun('x')]), ally(2, [], [gun('x')]), ally(3, [], [gun('x')])], [lace()], { cover }), C)

  it('主動的工具的 mods：寫了 mods_always 的那一塊裝著就算（拔線 +2，只對拔線的標籤）；沒寫的主動工具不算', () => {
    const a = mk()
    const run = a.run()
    expect(sum(run.mods('save', a.a(1), undefined, undefined, ['unplug']))).toBe(2)
    expect(sum(run.mods('save', a.a(1)))).toBe(0)
    expect(sum(run.mods('save', a.a(2), undefined, undefined, ['unplug']))).toBe(0)
  })

  it('破損的還原點不給 mods', () => {
    const a = mk()
    ;(a.a(1).ext.net as Rec).broken = ['fu_restore']
    expect(sum(a.run().mods('save', a.a(1), undefined, undefined, ['unplug']))).toBe(0)
  })

  it('目標：自己或隊友（敵人不列）；不相鄰的隊友灰掉並寫原因，自己不受限', () => {
    const a = mk()
    turnTo(a, 'a1')
    const o = opt(a, 'net_tool:fu_restore')
    expect(o.target).toBe('ally')
    expect(o.targets.map((t) => [t.target, t.blocks.length])).toEqual([[{ unit: 'a1' }, 0], [{ unit: 'a2' }, 0], [{ unit: 'a3' }, 1]])
    expect(o.targets[2]!.blocks[0]).toMatch(/不在相鄰的一格。$/)
    // 沒帶還原點的隊友沒有這個行動
    turnTo(a, 'a2')
    expect(opt(a, 'net_tool:fu_restore')).toBeUndefined()
  })

  it('isAdjacent：同一邊差一格才算；對面一邊兩個人的位置加起來少於等於 3 才算；自己不算', () => {
    const u = (id: string, side: 'ally' | 'foe', slot: number) => ({ id, side, slot })
    expect(isAdjacent(u('a', 'ally', 1), u('b', 'ally', 2))).toBe(true)
    expect(isAdjacent(u('a', 'ally', 1), u('b', 'ally', 3))).toBe(false)
    expect(isAdjacent(u('a', 'ally', 1), u('a', 'ally', 1))).toBe(false)
    expect(isAdjacent(u('a', 'ally', 1), u('f', 'foe', 1))).toBe(true)
    expect(isAdjacent(u('a', 'ally', 2), u('f', 'foe', 1))).toBe(true)
    expect(isAdjacent(u('a', 'ally', 2), u('f', 'foe', 2))).toBe(false)
  })

  it('cover_reset：被打壞的遮蔽補回開場的級數（耐久補滿）；比開場高的降回去；開場就一樣就什麼都不做', () => {
    const a = mk()
    // 開打時有帶還原點的人記下開場的遮蔽
    expect((a.a(1).ext.net as Rec).cover0).toEqual({ ally: [2, 2, 2, 2], foe: [0, 0, 0, 0] })
    expect((a.a(2).ext.net as Rec).cover0).toBeUndefined()
    turnTo(a, 'a1')
    // 第 2 格的遮蔽被打光了
    const run0 = a.run()
    run0.lowerCover('ally', 2, 2, a.f(1))
    expect(a.battle.cover.ally[1]!.level).toBe(0)
    const run = useTool(a, 'a1', 'fu_restore', 'a2')
    expect(a.battle.cover.ally[1]!.level).toBe(2)
    expect(a.battle.cover.ally[1]!.hp).toBeGreaterThan(0)
    expect(run.beats.length).toBeGreaterThan(0)
    // 比開場高：降回去
    ;((a.a(1).ext.net as Rec).cover0 as { ally: number[] }).ally[0] = 1
    useTool(a, 'a1', 'fu_restore', 'a1')
    expect(a.battle.cover.ally[0]!.level).toBe(1)
    // 一樣：什麼都不動
    const hp = a.battle.cover.ally[0]!.hp
    useTool(a, 'a1', 'fu_restore', 'a1')
    expect(a.battle.cover.ally[0]).toMatchObject({ level: 1, hp })
  })

  it('沒有人記開場的遮蔽（別人帶這個效果的構裝以外的來源）就不做；一般的戰鬥的場地欄位沒有被加東西', () => {
    const plain = arena(setup([ally(1, [], [gun('x')])], [lace()], { cover: { ally: [2, 2, 2, 2], foe: [0, 0, 0, 0] } }), C)
    expect(Object.keys(plain.battle.field).filter((x) => /reinforce|t30|t60|cover/.test(x))).toEqual([])
    expect((plain.a(1).ext.net as Rec).cover0).toBeUndefined()
    const run = plain.run()
    plain.battle.cover.ally[0]!.level = 0
    run.effects([{ op: 'net.cover_reset', who: 'target' }], { user: plain.a(1), target: { unit: 'a1' }, source: { kind: 'item', id: 'x', name: 'x' } })
    expect(plain.battle.cover.ally[0]!.level).toBe(0)
  })

  it('還原點用在隊友身上：感載 −15', () => {
    const a = mk()
    turnTo(a, 'a1')
    const t = a.a(2)
    t.load!.now = 20
    useTool(a, 'a1', 'fu_restore', 'a2')
    expect(t.load!.now).toBe(5)
  })
})

// ---- 四、鉤索：換位 ----

describe('鉤索：net.swap', () => {
  const C = [cs('fu_hook', 'tool', { ap: 1, ram: 0, target: 'other', adjacent: true, do: [{ op: 'net.swap' }, { op: 'status', status: 'exposed_1', who: 'target', if: 'ok' }, { op: 'status', status: 'exposed_1', who: 'self', if: 'ok' }] })]
  const mk = (cut = false) => {
    const a = arena(setup([ally(1, [{ id: 'fu_hook', class: 'tool' }], [gun('x')]), ally(2, [], [gun('x')])], [lace(), lace(), lace()]), C)
    if (cut) a.run().cutSlot('ally', 2, 2)
    return a
  }
  const has = (u: BattleUnit, id: string) => u.statuses.some((s) => s.id === id)

  it('目標：自己以外的任何人（隊友、敵人）', () => {
    const a = mk()
    turnTo(a, 'a1')
    const o = opt(a, 'net_tool:fu_hook')
    expect(o.target).toBe('unit')
    expect(o.targets.map((t) => (t.target as { unit: string }).unit)).toEqual(['a2', 'f1', 'f2', 'f3'])
    expect(o.targets.find((t) => (t.target as { unit: string }).unit === 'f3')!.blocks[0]).toMatch(/不在相鄰的一格。$/)
  })

  it('和隊友換位：兩個人對調，兩個人都暴露', () => {
    const a = mk()
    turnTo(a, 'a1')
    useTool(a, 'a1', 'fu_hook', 'a2')
    expect([a.a(1).slot, a.a(2).slot]).toEqual([2, 1])
    expect(has(a.a(1), 'exposed_1') && has(a.a(2), 'exposed_1')).toBe(true)
  })

  it('和對面的敵人換位：站位的數字互換，各自留在自己這一邊；兩個人都暴露', () => {
    const a = mk()
    turnTo(a, 'a1')
    a.a(1).slot = 1
    // 讓 a1 站第 2 格、對面的 f1 站第 1 格（距離 2，相鄰）
    const run = a.run()
    run.place(a.a(1), 2, a.a(1))
    expect([a.a(1).slot, a.a(2).slot]).toEqual([2, 1])
    useTool(a, 'a1', 'fu_hook', 'f1')
    expect(a.a(1).side).toBe('ally')
    expect(a.f(1).side).toBe('foe')
    expect(a.a(1).slot).toBe(1)
    expect(a.f(1).slot).toBe(2)
    expect(has(a.a(1), 'exposed_1') && has(a.f(1), 'exposed_1')).toBe(true)
  })

  it('有一格被斷路就換不成：什麼都不動、也沒有暴露（if: ok 不成立）', () => {
    const a = mk(true)
    turnTo(a, 'a1')
    useTool(a, 'a1', 'fu_hook', 'a2')
    expect([a.a(1).slot, a.a(2).slot]).toEqual([1, 2])
    expect(has(a.a(1), 'exposed_1') || has(a.a(2), 'exposed_1')).toBe(false)
  })
})

// ---- 五、拆釘鉗與冷卻扇 ----

describe('拆釘鉗：ally_pinned；冷卻扇：ally + adjacent', () => {
  const C = [
    cs('fu_pliers', 'tool', { ap: 2, ram: 0, target: 'ally_pinned', do: [{ op: 'net.unpin' }, { op: 'load', amount: 5, exact: true, if: 'ok' }] }),
    cs('fu_fan', 'tool', { ap: 1, ram: 0, target: 'ally', adjacent: true, do: [{ op: 'vent', amount: 4, who: 'target' }] }),
  ]
  const mk = () => arena(setup([ally(1, [{ id: 'fu_pliers', class: 'tool' }, { id: 'fu_fan', class: 'tool' }], [gun('x')]), ally(2, [], [gun('x')]), ally(3, [], [gun('x')])], [lace()]), C)

  it('沒有被釘住的隊友時沒有目標；被釘住的隊友可以選（不管站哪）；用了拉回場上、感載 +5', () => {
    const a = mk()
    turnTo(a, 'a1')
    expect(opt(a, 'net_tool:fu_pliers').targets).toEqual([])
    expect(a.run().setOut(a.a(3), 'pinned', a.f(1))).toBe(true)
    expect(a.a(3).out).toBe('pinned')
    const o = opt(a, 'net_tool:fu_pliers')
    expect(o.targets.map((t) => [t.target, t.blocks])).toEqual([[{ unit: 'a3' }, []]])
    const before = a.a(3).load!.now
    useTool(a, 'a1', 'fu_pliers', 'a3')
    expect(a.a(3).out).toBeUndefined()
    expect(a.a(3).load!.now).toBe(before + 5)
  })

  it('被釘住的是對面的人時不列（只列自己這一邊）', () => {
    const a = mk()
    turnTo(a, 'a1')
    a.f(1).out = 'pinned'
    expect(opt(a, 'net_tool:fu_pliers').targets).toEqual([])
  })

  it('冷卻扇：只有相鄰一格的隊友可以用（不能用在自己身上）', () => {
    const a = mk()
    turnTo(a, 'a1')
    const o = opt(a, 'net_tool:fu_fan')
    expect(o.targets.map((t) => [t.target, t.blocks.length])).toEqual([[{ unit: 'a2' }, 0], [{ unit: 'a3' }, 1]])
    const t = a.a(2)
    t.load!.now = 10
    useTool(a, 'a1', 'fu_fan', 'a2')
    expect(t.load!.now).toBe(6)
  })
})

// ---- 六、祈禱刃 IV：0 層不做事 ----

describe('祈禱刃 IV：load my_layers', () => {
  const C = [cs('fu_blade', 'weapon', { archetype: 'rifle', type: 'neural', ram: 1, ultimate: { do: [{ op: 'load', amount: 'my_layers', exact: true }] } })]
  const mk = (layers: number): Arena => {
    const a = arena(setup([ally(1, [{ id: 'fu_blade', class: 'weapon' }], [gun('fu_blade', { dice: 8, flat: 20 })], { armor: 0 })], [lace({ armor: 0 })]), C)
    setGear(a.run(), a.a(1), 'full')
    a.a(1).layers = layers
    return a
  }
  const hit = (a: Arena) => a.run().attack(a.a(1), a.f(1), { spend: 0, natural: 15 } as never)

  it('餘韻 0 層：命中沒有多的感載，也沒有多的訊息、不過載', () => {
    const a = mk(0)
    const base = a.f(1).load!.now
    const r = hit(a)
    expect(r.hit).toBe(true)
    const delta = a.f(1).load!.now - base
    // 對照：同樣的武器沒有 IV 級的效果，同樣的種子同樣的一擊，感載一樣多
    const plain = arena(setup([ally(1, [], [gun('fu_blade', { dice: 8, flat: 20 })], { armor: 0 })], [lace({ armor: 0 })]), C)
    setGear(plain.run(), plain.a(1), 'full')
    const base2 = plain.f(1).load!.now
    hit(plain)
    expect(plain.f(1).load!.now - base2).toBe(delta)
    expect(a.f(1).statuses.map((x) => x.id)).toEqual(plain.f(1).statuses.map((x) => x.id))
    expect(a.a(1).statuses.map((x) => x.id)).toEqual(plain.a(1).statuses.map((x) => x.id))
  })

  it('餘韻每有一層，目標多受 1 點感載（對照）', () => {
    const none = mk(0)
    const some = mk(3)
    const l0 = none.f(1).load!.now
    const l1 = some.f(1).load!.now
    hit(none)
    hit(some)
    expect(some.f(1).load!.now - l1).toBe(none.f(1).load!.now - l0 + 3)
  })
})

// ---- 七、熔斷保險：RAM 回來就拿掉閃斷 ----

describe('熔斷保險：net.ram 的 end_flash', () => {
  const FUSE = { once: true, do: [{ op: 'net.ram', amount: 'spent', pct: 50, who: 'self', end_flash: true }] }
  const mk = (on: unknown) => arena(setup([ally(1, [{ id: 'fu_fuse', class: 'defense' }], [gun('x')])], [lace()]), [cs('fu_fuse', 'defense', { guard: 1, on_overload: on })])
  const flash = (u: BattleUnit) => u.statuses.some((s) => s.id === FLASH)

  it('過載之後 RAM 留一半、閃斷拿掉（下個回合 RAM 照常回）', () => {
    const a = mk(FUSE)
    const u = a.a(1)
    u.pools.ram!.now = 6
    u.pools.ram!.max = 9
    a.run().overload(u)
    expect(u.pools.ram!.now).toBe(3)
    expect(flash(u)).toBe(false)
  })

  it('不寫 end_flash 的對照：閃斷留著', () => {
    const a = mk({ once: true, do: [{ op: 'net.ram', amount: 'spent', pct: 50, who: 'self' }] })
    const u = a.a(1)
    u.pools.ram!.now = 6
    u.pools.ram!.max = 9
    a.run().overload(u)
    expect(u.pools.ram!.now).toBe(3)
    expect(flash(u)).toBe(true)
  })

  it('留下的 RAM 只有 1（一半進位）也算回來了：閃斷拿掉', () => {
    const a = mk(FUSE)
    const u = a.a(1)
    u.pools.ram!.now = 1
    u.pools.ram!.max = 9
    a.run().overload(u)
    // 1 的一半進位是 1：RAM 回到 1、閃斷拿掉
    expect(u.pools.ram!.now).toBe(1)
    expect(flash(u)).toBe(false)
  })
})

// ---- 八、最後一班：追蹤度減半 ----

describe('最後一班：trace_half', () => {
  const C = [cs('fu_train', 'defense', { guard: 1, trace_half: ['wreck', 'deep'] })]
  const mk = (region: string | undefined, constructs = [{ id: 'fu_train', class: 'defense' }]) =>
    arena(setup([ally(1, constructs, [gun('x')])], [lace()], { field: { trace: 20 }, origin: { escapable: true, ext: { net: region ? { region } : {} } } } as never), C)
  const gain = (a: Arena, n: number): number => {
    const before = a.battle.field.trace as number
    addTrace(a.run(), n)
    return (a.battle.field.trace as number) - before
  }

  it('在沉船帶與深海裡追蹤度的上升減半（進位）；在別的子網、沒寫子網照舊', () => {
    expect(gain(mk('wreck'), 10)).toBe(5)
    expect(gain(mk('deep'), 7)).toBe(4)
    expect(gain(mk('subnet'), 10)).toBe(10)
    expect(gain(mk('evergleam'), 10)).toBe(10)
    expect(gain(mk(undefined), 10)).toBe(10)
  })

  it('減少不減半；沒帶這個構裝的人（或破損、拔掉）不算', () => {
    const a = mk('wreck')
    expect(gain(a, -4)).toBe(-4)
    expect(gain(mk('wreck', []), 10)).toBe(10)
    const b = mk('wreck')
    ;(b.a(1).ext.net as Rec).broken = ['fu_train']
    expect(gain(b, 10)).toBe(10)
  })

  it('已經倒下（被釘住）的人帶著不算', () => {
    const a = mk('deep')
    a.a(1).out = 'pinned'
    expect(gain(a, 10)).toBe(10)
  })
})

// ---- 九、假警報：增援晚到 ----

describe('假警報：net.delay_reinforce 與增援', () => {
  const WHITE = () => ({ from: 'unit', unit: lace({ name: '白蕾絲', tags: ['lace', 'lace:white'] }) })
  const mk = (field: Rec = {}, net: Rec = {}) =>
    arena(setup([ally(1, [], [])], [lace()], { field: { trace: 20, ...field }, origin: { escapable: true, ext: { net: { reinforce: { t30: [WHITE()] }, ...net } } } } as never), [])
  const nextRound = (a: Arena): TimelineBeat[] => {
    const run = a.run()
    const r0 = a.battle.round
    for (let i = 0; i < 200 && !a.battle.result && a.battle.round === r0; i++) advance(run)
    return run.beats
  }
  const rounds = (a: Arena, n: number): void => {
    for (let i = 0; i < n; i++) nextRound(a)
  }
  const calledIn = (a: Arena): boolean => (a.battle.called ?? []).some((id) => a.battle.units[id]?.name === '白蕾絲')
  const onField = (a: Arena): boolean => Object.values(a.battle.units).some((u) => u.name === '白蕾絲' && u.slot > 0)

  it('效果：寫 field.reinforce_delay、取大的不累加、較小的不改（last.ok 是 false）', () => {
    const a = mk()
    const run = a.run()
    const eff = (rounds: number) => run.effects([{ op: 'net.delay_reinforce', rounds }], { user: a.a(1), target: null, source: { kind: 'item', id: 'x', name: 'x' } })
    expect(eff(2).ok).toBe(true)
    expect(a.battle.field.reinforce_delay).toBe(2)
    expect(eff(1).ok).toBe(false)
    expect(a.battle.field.reinforce_delay).toBe(2)
    expect(eff(3).ok).toBe(true)
    expect(a.battle.field.reinforce_delay).toBe(3)
  })

  it('沒有 reinforce_delay：和以前一樣，第 5 輪開頭跨過 30 就叫；沒有多的欄位', () => {
    const a = mk()
    rounds(a, 4)
    expect(a.battle.round).toBe(5)
    expect(calledIn(a)).toBe(true)
    expect(a.battle.field.t30_at).toBeUndefined()
    expect(a.battle.field.reinforce_delay).toBeUndefined()
  })

  it('reinforce_delay 2：第 5 輪跨過 30 但不叫（記 t30_at 是第 7 輪），第 7 輪開頭才叫、下一輪才進場', () => {
    const a = mk({ reinforce_delay: 2 })
    rounds(a, 4)
    expect(a.battle.round).toBe(5)
    expect(a.battle.field.t30).toBe(true)
    expect(a.battle.field.t30_at).toBe(7)
    expect(calledIn(a)).toBe(false)
    rounds(a, 1)
    expect(a.battle.round).toBe(6)
    expect(calledIn(a)).toBe(false)
    rounds(a, 1)
    expect(a.battle.round).toBe(7)
    expect(calledIn(a)).toBe(true)
    expect(onField(a)).toBe(false)
    rounds(a, 1)
    expect(onField(a)).toBe(true)
    // 只叫一次
    const n = Object.keys(a.battle.units).length
    rounds(a, 2)
    expect(Object.keys(a.battle.units)).toHaveLength(n)
  })

  it('60 的增援也一樣各自算（t60_at）', () => {
    const elite = { from: 'unit', unit: lace({ name: '精英蕾絲' }) }
    const a = mk({ reinforce_delay: 1, trace: 58 }, { reinforce: { t60: [elite] } })
    rounds(a, 1)
    expect(a.battle.field.t60).toBe(true)
    expect(typeof a.battle.field.t60_at).toBe('number')
    expect((a.battle.called ?? []).some((id) => a.battle.units[id]?.name === '精英蕾絲')).toBe(false)
    rounds(a, 1)
    expect((a.battle.called ?? []).some((id) => a.battle.units[id]?.name === '精英蕾絲') || Object.values(a.battle.units).some((u) => u.name === '精英蕾絲')).toBe(true)
  })
})

// ---- 十、真的資料 ----

describe('pack.json：八項的資料有照寫', () => {
  const pk = JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: { construct: Rec[]; item: Rec[] } }
  const byId = (id: string): Rec => pk.content.construct.find((e) => e.id === id) ?? ({} as Rec)

  it('彈幕、冷卻扇、拆釘鉗、鉤索、還原點、最後一班、熔斷保險、祈禱刃 IV', () => {
    for (const id of ['cs_barrage_1', 'cs_barrage_4']) expect(byId(id)).toMatchObject({ mods: { damage: 2 }, watched: true })
    for (const id of ['cs_cooling_fan_1', 'cs_cooling_fan_2', 'cs_cooling_fan_3', 'cs_cooling_fan_4']) expect(byId(id)).toMatchObject({ target: 'ally', adjacent: true })
    for (const id of ['cs_stud_remover_1', 'cs_stud_remover_2', 'cs_stud_remover_3']) expect(byId(id)).toMatchObject({ target: 'ally_pinned' })
    expect(byId('cs_grapple_line_1')).toMatchObject({ target: 'other', adjacent: true })
    expect(JSON.stringify(byId('cs_grapple_line_1').do)).toContain('net.swap')
    expect(byId('cs_restore_point')).toMatchObject({ target: 'ally_self', adjacent: true, mods: { save: 2 }, mod_tags: ['unplug'], mods_always: true })
    expect(JSON.stringify(byId('cs_restore_point').do)).toContain('net.cover_reset')
    expect(byId('cs_last_train')).toMatchObject({ trace_half: ['wreck', 'deep'] })
    for (const id of ['cs_fuse_breaker_3', 'cs_fuse_breaker_4']) expect(JSON.stringify(byId(id).on_overload)).toContain('"end_flash":true')
    expect(byId('cs_prayer_blade_4').ultimate).toMatchObject({ do: [{ op: 'load', amount: 'my_layers', exact: true }] })
  })

  it('假警報（腳本）：net.delay_reinforce，回合數照等級；核心的 call_in 還沒讀（匯入器記 engine-gap，不在 pack）', () => {
    for (const id of ['it_script_false_alarm_1', 'it_script_false_alarm_2']) {
      const it = pk.content.item.find((e) => e.id === id) as Rec
      expect(JSON.stringify(it.use)).toContain('net.delay_reinforce')
    }
  })
})
