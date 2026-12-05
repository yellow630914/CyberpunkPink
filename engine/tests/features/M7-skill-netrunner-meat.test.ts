// 驗收測試：dev/work/M7-skill-netrunner-meat.md（cpp-data）。潛網者（netrunner）整棵樹 24 筆現實欄（meat）從 pending 翻成引擎的資料寫法，
// 用「正式資料」（engine/data/rules/abilities.json、paths.json、battle_statuses.json）載入、在現實戰鬥（features/combat、hack、summons、abilities）裡真的用一次。
// 規格：docs/content/SKILL_TREES.md「潛網者：主控」的現實欄與消耗欄；docs/systems/NETRUNNING.md 第 1、2 節；docs/gear/ITEMS.md 11.9 節。
// 翻譯的來源：engine/tests/features/M1b-hack.test.ts 的「潛網者樹「現實」欄」（舊版 25 筆的測試資料），逐筆以現在的 SKILL_TREES 原文對過。
// 快駭程式與道具是測試自帶的最小假資料（和 M1b-hack 同一組）；技能、路數、戰鬥狀態用正式的。骰面用 fixDice 釘死（第一顆是檢定的 d20）。

import { describe, expect, it } from 'vitest'
import abilitiesJson from '../../data/rules/abilities.json'
import pathsJson from '../../data/rules/paths.json'
import statusesJson from '../../data/rules/battle_statuses.json'
import type { BattleInput, BattleOverlay, BattleTarget, ContentPack } from '../../src'
import { BattleBlocked, BattleRun, actionCost, beginTurn, performAction, readyFeatures } from '../../src'
import { abilitiesFeature } from '../../src/features/abilities'
import { combatFeature } from '../../src/features/combat'
import { hackFeature } from '../../src/features/hack'
import { netcombatFeature } from '../../src/features/netcombat'
import { summonsFeature } from '../../src/features/summons'
import { testWeapon } from '../../src/testkit'
import type { Arena } from '../helpers/battle'
import { arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, unknown>
type Entry = Rec & { id: string }

const ABILITIES = (abilitiesJson as unknown as Entry[]).filter((a) => a.path === 'netrunner')
const NET_PATH = (pathsJson as unknown as Entry[]).find((p) => p.id === 'netrunner')!
const byId = new Map(ABILITIES.map((a) => [a.id, a]))
const ID = (short: string): string => `sk_netrunner_${short}`
const isPending = (v: unknown): boolean => typeof v === 'object' && v !== null && (v as Rec).pending === true

/** 這一批要翻的 24 筆（工單開頭的清單）；其餘三筆（我不在家喔、後門、深潛）現實欄本來就是「—」。 */
const TRANSLATED = [
  'master', 'break_ice', 'no_peeking', 'seize', 'loop', 'bandwidth', 'overheat', 'silence', 'rewrite_terrain', 'stare', 'backflow', 'inject',
  'lockdown', 'thanks', 'watch_duty', 'puppet', 'wrong_person', 'multitask', 'broadcast', 'not_taking', 'black_ice', 'backup', 'sysadmin', 'root',
]
/** 現實欄翻不出來、保留 pending 的：這一批沒有（缺的部分記在 approx）。 */
const STILL_PENDING: string[] = []
/**
 * 寫了可用的部分、缺的部分列在回報（工單與 dev/work/M7-skill-netrunner-meat.md 的對照表）。
 * M7-skill-keys（K13）補了小鍵之後：靜默（trace_hack）、灌頂（sink 的 save.reduce）、謝謝招待（overload 的 trigger.tag）、傀儡（hold_slot）補完；
 * 改寫地形、封鎖的防爆門選得到我方任一格（any_slot、choose[].side、picks[].for_choice、cover 的 at），剩下的近似如下。
 */
const APPROX: Record<string, string> = {
  rewrite_terrain: '場景裡的油桶與電源箱沒有東西可以引爆（只有敵人快取格裡的爆裂物；C）；沒有 needs 灰掉沒有爆裂物的格',
  lockdown: '「另外」（有節點時再放防爆門）不能依節點自動加做，寫成兩種用法',
}

// ---- 假資料：快駭程式、道具、技能 ----

const SKILLS = [
  { id: 'interface', name: '介面', attr: 'intellect', desc: '快駭與管理行動的介面。' }, { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' },
  { id: 'composure', name: '定力', attr: 'resolve', desc: '定力。' },
]
const ITEM = (id: string, more: Rec = {}): Entry => ({ id, name: id, desc: `${id}。`, category: 'consumable', grade: 1, size: 1, legal: 'free', ...more })
const prog = (id: string, cls: string, more: Rec = {}): Entry => ({ id, name: id, desc: `${id}。`, class: cls, grades: [1, 2, 3, 4], ram: 2, ap: 1, target: 'foe', do: [{ op: 'load', amount: 4, type: 'neural' }], ...more })
const PACK: ContentPack = {
  id: 'netrunner_meat_test',
  content: {
    skill: SKILLS,
    battle_status: structuredClone(statusesJson),
    item: [ITEM('it_nade', { name: '破片手雷', tags: ['explosive', 'throwable'] }), ITEM('it_gel', { name: '急救凝膠', tags: ['medical'] })],
    quickhack: [prog('qh_noise', 'neural', { ram: 3 }), prog('qh_relay', 'device', { ram: 1, do: [{ op: 'status', status: 'jammed' }] })],
    path: [structuredClone(NET_PATH)],
    ability: structuredClone(ABILITIES),
  },
} as unknown as ContentPack

// ---- 場地 ----

const dice = (...v: number[]) => [...v, ...Array(150).fill(1)]
const quiet = { ap: { now: 0, max: 0, regen: 0 } }
const idle = (o: Rec = {}) => foe('minion', { ...quiet, ...o } as never)
const SLOTS = ['qh_noise', 'qh_relay']
const deckOf = (slots: string[] = SLOTS, o: Rec = {}) => ({ grade: 3, firewall: 12, slots, ...o })
/** 潛網者：智識 14（+2）、介面 3、甲板 III 級、RAM 8（主控 +3、共鳴 3 階 +1 之後是 12）、樹階 tier、裝著 ids。 */
const runner = (ids: string[], tier = 3, o: Rec = {}) => one({
  tags: ['quickhack'], attrs: { body: 10, reflex: 15, tech: 10, intellect: 14, resolve: 12, charm: 10 }, skills: { interface: 3, firearms: 2, composure: 1 },
  ap: { now: 6, max: 6, regen: 3 }, pools: { ram: { now: 8, max: 8, regen: 2 } },
  ext: { deck: deckOf(), abilities: { equipped: [ID('master'), ...ids], tiers: { netrunner: tier } } }, ...o,
} as never)
const RAM3 = 8 + 3 + 1
interface Opts { tier?: number; me?: Rec; mates?: unknown[]; foes?: unknown[]; cover?: { ally: number[]; foe: number[] }; more?: Rec }
function world(ids: string[], o: Opts = {}): Arena {
  return arena(duel([runner(ids, o.tier ?? 3, o.me), ...(o.mates ?? [one({}, 2)])], o.foes ?? [idle(), idle()], o.cover, o.more as never), [combatFeature, netcombatFeature, abilitiesFeature, summonsFeature, hackFeature], (k) => {
    k.content.loadPack(PACK)
    readyFeatures(k)
  })
}
const myTurn = (a: Arena): void => {
  a.battle.turn = a.battle.order.indexOf('a1')
}
const defOf = (a: Arena, id: string) => a.k.battle.getAction(id)!
const blocksOf = (a: Arena, action: string, id = 'a1'): string[] => {
  const run = a.run()
  return defOf(a, action).blocks?.(run, run.unit(id)) ?? []
}
function cast(a: Arena, action: string, target: BattleTarget | null, o: { d?: number[]; pick?: Rec } = {}): BattleRun {
  const run = a.run(o.d ?? dice(15))
  const input: BattleInput = { action, ...(target ? { target } : {}), ...(o.pick ? { pick: o.pick } : {}) }
  performAction(run, run.unit('a1'), defOf(a, action), target, input)
  return run
}
const U = (id: string): BattleTarget => ({ unit: id })
const rollsOf = (run: BattleRun) => run.beats.filter((b) => b.roll).map((b) => b.roll!)
const labelOf = (r: { parts: Array<{ label: string; value: number }> }, label: string) => r.parts.find((p) => p.label === label)?.value
const overlay = (a: Arena, o: Partial<BattleOverlay> = {}): BattleOverlay =>
  a.run().addOverlay({ side: 'foe', slot: 2, kind: 'turret', name: '蜘蛛砲台', hp: { now: 20, max: 20 }, armor: 1, evade: 5, weapon: testWeapon('pistol', 30), auto: true, autonomous: true, ...o })
const ring = (a: Arena): string[] => {
  const run = a.run()
  const u = run.unit('a1')
  return a.k.battle.actionsFor('meat').filter((d) => !d.has || d.has(run, u)).map((d) => d.id)
}
const mods = (a: Arena, kind: Parameters<BattleRun['mods']>[0], id: string, tags: string[] = []) => a.run().mods(kind, a.battle.units[id]!, undefined, undefined, tags)

// =====================================================================================================================
describe('M7-skill-netrunner-meat：正式資料', () => {
  it('24 筆現實欄都不是 pending（或在保留清單裡）；清單釘死；其餘三筆現實欄是 null', () => {
    for (const short of TRANSLATED) {
      const a = byId.get(ID(short))!
      expect(a, short).toBeDefined()
      expect(isPending(a.meat), short).toBe(STILL_PENDING.includes(short))
    }
    expect(ABILITIES.filter((a) => isPending(a.meat)).map((a) => a.id)).toEqual(STILL_PENDING.map(ID))
    for (const short of ['not_home', 'backdoor', 'deep_dive']) expect(byId.get(ID(short))!.meat, short).toBeNull()
    expect(ABILITIES).toHaveLength(27)
    expect(TRANSLATED).toHaveLength(24)
    expect(Object.keys(APPROX).every((s) => TRANSLATED.includes(s))).toBe(true)
  })

  it('載入、格式與引用檢查都過（readyFeatures 的 checkAbilities、內容引用）；兩欄的目標種類可以不同（M7-skill-keys K1）：改寫地形現實是任何一方的一格、內海（DATA-3 之後）也是任何一方的一格', () => {
    const a = world([ID('rewrite_terrain')])
    expect(a.k.content.checkRefs()).toEqual([])
    expect((byId.get(ID('rewrite_terrain'))!.meat as Rec).target).toBe('any_slot')
    expect((byId.get(ID('rewrite_terrain'))!.net as Rec).target).toBe('any_slot')   // DATA-3：造牆、拆牆、斷路三選一
    // 現實戰鬥：行動的目標種類照現實欄回答（mixed：兩方的格子都列出來）
    const run = a.run()
    const def = defOf(a, ID('rewrite_terrain'))
    expect(def.targetIn?.(run)).toBe('mixed')
    const sides = new Set(def.targets!(run, run.unit('a1')).map((t) => (t.target as { side: string }).side))
    expect([...sides].sort()).toEqual(['ally', 'foe'])
  })

  it('每個主動技能與姿態都有現實的消耗（use.meat），照 SKILL_TREES 消耗欄「現實 N 行＋M RAM」', () => {
    const want: Record<string, Rec> = {
      break_ice: { ap: 1, ram: 2 }, seize: { ap: 1, ram: 3 }, loop: { ap: 1, ram: 3 }, overheat: { ap: 1, ram: 3 }, silence: { ap: 1 }, rewrite_terrain: { ap: 1, ram: 2 },
      inject: { ap: 1, ram: 4 }, lockdown: { ap: 1, ram: 4, per_fight: 1 }, watch_duty: { ap: 1 }, puppet: { ap: 1, ram: 5 }, wrong_person: { ap: 1, ram: 3 },
      broadcast: { ap: 1, ram: 6, per_fight: 1 }, black_ice: { ap: 1, ram_all_min: 5, per_fight: 1 }, backup: { ap: 1, ram: 6, per_fight: 1 }, sysadmin: { ap: 1, ram: 6, per_fight: 1 },
      no_peeking: { ram: 1, per_turn: 1 }, backflow: { ap: 0, per_fight: 1 }, thanks: { ap: 0, per_turn: 1 }, not_taking: { ram: 1, per_fight: 1 },
    }
    for (const [short, use] of Object.entries(want)) expect((byId.get(ID(short))!.use as Rec).meat, short).toEqual(use)
    // 內海那一半沒有動（和 M7-skill-net-data 搬進來的一樣）
    expect((byId.get(ID('break_ice'))!.use as Rec).net).toEqual({ ap: 2, ram: 2 })
  })

  it('戰鬥狀態「定住」（held_still）是傀儡的定住用的：不能自己換位、不補位、隊友不能和他換（hold_slot，M7-skill-keys K13）、到他下一回合結束', () => {
    const s = (statusesJson as unknown as Rec[]).find((x) => x.id === 'held_still')!
    expect(s).toMatchObject({ no_move: true, hold_slot: true, until: 'own_turn_end', turns: 1, kind: 'debuff' })
  })
})

describe('M7-skill-netrunner-meat：現實戰鬥裡用一次', () => {
  it('主控：裝著就有 quickhack 標籤、RAM 上限 +3、回復 +1；快駭檢定 +⌈樹階×⅔⌉（1、2、2、3、4）；沒有甲板時沒有 RAM、也沒有快駭', () => {
    for (const [tier, plus] of [[1, 1], [2, 2], [3, 2], [4, 3], [5, 4]] as const) {
      const a = world([], { tier })
      expect(a.ally(1).tags).toContain('quickhack')
      expect(labelOf(rollsOf(cast(a, 'hack.qh_noise', U('f1')))[0]!, '主控'), `tier ${tier}`).toBe(plus)
    }
    expect(world([], { tier: 2 }).ally(1).pools.ram).toMatchObject({ max: 11, regen: 3 })
    const none = world([], { me: { ext: { abilities: { equipped: [ID('master')], tiers: { netrunner: 3 } } } } })
    expect(none.ally(1).pools.ram).toBeUndefined()
    expect(ring(none).filter((x) => x.startsWith('hack.'))).toEqual([])
  })

  it('破冰：花 1 行動點與 2 RAM，到你的下一回合結束前全隊對他的快駭檢定 +2（他的防火牆 −2）；隊友的快駭也吃到', () => {
    const mate = runner([], 3)
    const a = world([ID('break_ice')], { mates: [mate] })
    const before = rollsOf(cast(a, 'hack.qh_noise', U('f1')))[0]!.dc
    a.ally(1).ap.now = 6
    a.ally(1).pools.ram!.now = RAM3
    const run = cast(a, ID('break_ice'), U('f1'))
    expect(a.ally(1).ap.now).toBe(5)
    expect(a.ally(1).pools.ram!.now).toBe(RAM3 - 2)
    expect(rollsOf(run)).toHaveLength(1)
    expect(mods(a, 'firewall', 'f1')).toEqual([expect.objectContaining({ label: '破冰', value: -2 })])
    expect(rollsOf(cast(a, 'hack.qh_noise', U('f1')))[0]!.dc).toBe(before - 2)
    // 檢定沒過：沒有效果（RAM 已經花掉）
    const b = world([ID('break_ice')])
    cast(b, ID('break_ice'), U('f1'), { d: dice(1) })
    expect(mods(b, 'firewall', 'f1')).toEqual([])
    expect(b.ally(1).pools.ram!.now).toBe(RAM3 - 2)
  })

  it('迴圈：神經快駭，持續型，每回合開始受 1d6＋1 感載、共 3 回合；沒有橋的目標灰掉', () => {
    const a = world([ID('loop')])
    cast(a, ID('loop'), U('f1'))
    expect(a.ally(1).pools.ram!.now).toBe(RAM3 - 3)
    expect(a.ally(1).ap.now).toBe(5)
    const f1 = a.foe(1)
    // M7-DD4：持續型是核心的戰鬥狀態 load_dot，在 beginTurn 的狀態迴圈裡發作；意志調到 6 讓感載不自然消退（2 ＋ mod(6) = 0），只看持續型那一筆
    f1.attrs.resolve = 6
    const loads: number[] = []
    for (const d of [3, 5, 1, 6]) {
      beginTurn(a.run(dice(d)), f1)
      loads.push(f1.load!.now)
    }
    expect(loads).toEqual([4, 10, 12, 12])
    const b = world([ID('loop')], { foes: [idle({ load: undefined })] })
    const run = b.run()
    const opt = defOf(b, ID('loop')).targets!(run, run.unit('a1')).find((t) => JSON.stringify(t.target) === JSON.stringify(U('f1')))!
    expect(opt.blocks.join()).toContain('要有橋')
  })

  it('接管：選接管（2 回合是我方的、掛在同一格）或改寫敵我名單（它不變成我方）；沒選不行', () => {
    const a = world([ID('seize')])
    const o = overlay(a)
    myTurn(a)
    cast(a, ID('seize'), { overlay: o.id }, { pick: { way: 'take' } })
    expect(o).toMatchObject({ side: 'ally', owner: 'a1' })
    expect(a.ally(1).pools.ram!.now).toBe(RAM3 - 3)
    expect(((o.ext as Rec).hack as { taken: { left: number } }).taken.left).toBe(2)
    const b = world([ID('seize')])
    const p = overlay(b)
    cast(b, ID('seize'), { overlay: p.id }, { pick: { way: 'rewrite' } })
    expect(p.side).toBe('foe')
    expect((p.ext as Rec).hack).toMatchObject({ taken: { mode: 'rewrite' } })
    expect(() => cast(b, ID('seize'), { overlay: p.id })).toThrow(BattleBlocked)
  })

  it('過熱：神經快駭 2d6 感載，另外他一件義體失效到他下一回合結束；1 行動點＋3 RAM', () => {
    const a = world([ID('overheat')], { foes: [idle({ implants: [{ kind: 'eye', name: '義眼' }], cyber: 1 }), idle()] })
    cast(a, ID('overheat'), U('f1'), { d: dice(15, 3, 4) })
    expect(a.foe(1).load!.now).toBe(7)
    expect(a.foe(1).statuses.map((s) => s.id)).toEqual(['off_eye'])
    expect(a.foe(1).statuses[0]!.until).toMatchObject({ turns: 1 })
    expect(a.ally(1).pools.ram!.now).toBe(RAM3 - 3)
  })

  it('傀儡：要有標記；義肢動一下（他下一回合少 1 點行動點、被推或拉一格）；或定住他（held_still，不能自己換位）；打首領 DC +4', () => {
    const marked = { id: 'marked', until: { at: 'battle_end' } }
    const mk = (o: Rec = {}) => idle({ statuses: [marked], ap: { now: 3, max: 3, regen: 0 }, ...o })
    const a = world([ID('puppet')], { tier: 4, foes: [mk(), idle()] })
    const run = a.run()
    const targets = defOf(a, ID('puppet')).targets!(run, run.unit('a1'))
    expect(targets.find((t) => JSON.stringify(t.target) === JSON.stringify(U('f2')))!.blocks.join()).toContain('標記')
    cast(a, ID('puppet'), U('f1'), { pick: { way: 'jerk_push' } })
    expect(a.foe(1).statuses.some((s) => s.id === 'ap_minus_1')).toBe(true)
    expect(a.foe(1).slot).toBe(2)
    expect(a.ally(1).pools.ram!.now).toBe(RAM3 - 5)
    const b = world([ID('puppet')], { tier: 4, foes: [mk()] })
    cast(b, ID('puppet'), U('f1'), { pick: { way: 'pin' } })
    expect(b.foe(1).statuses.some((s) => s.id === 'held_still')).toBe(true)
    expect(b.run().cannotMove(b.foe(1))).toBe(true)
    const c = world([ID('puppet')], { tier: 4, foes: [mk({ rank: 'boss' })] })
    c.foe(1).rank = 'boss'
    expect(rollsOf(cast(c, ID('puppet'), U('f1'), { pick: { way: 'pin' } }))[0]!.dc).toBe(c.foe(1).evade + 4)
  })

  it('群播：敵方整排有橋的人，下一回合各少 1 點行動點（狀態 ap_minus_1）；沒有橋的不受影響；每場一次；1 行動點＋6 RAM', () => {
    const three = [idle({ ap: { now: 3, max: 3, regen: 0 } }), idle({ ap: { now: 3, max: 3, regen: 0 }, load: undefined }), idle({ ap: { now: 3, max: 3, regen: 0 } })]
    const a = world([ID('broadcast')], { tier: 4, foes: three })
    cast(a, ID('broadcast'), null)
    expect(a.foe(1).statuses.some((s) => s.id === 'ap_minus_1')).toBe(true)
    expect(a.foe(2).statuses.some((s) => s.id === 'ap_minus_1')).toBe(false)
    expect(a.foe(3).statuses.some((s) => s.id === 'ap_minus_1')).toBe(true)
    expect(a.ally(1).pools.ram!.now).toBe(RAM3 - 6)
    expect(blocksOf(a, ID('broadcast')).join()).toContain('這一場已經用過了')
  })

  it('黑冰：手上全部 RAM（至少 5），每花 1 點 RAM 擲一顆 d6 感載；不到 5 點 RAM 灰掉；每場一次', () => {
    const a = world([ID('black_ice')], { tier: 5, foes: [foe('elite', quiet as never), idle()] })
    a.ally(1).pools.ram!.now = 6
    cast(a, ID('black_ice'), U('f1'), { d: dice(15, 3, 3, 3, 3, 3, 3) })
    expect(a.ally(1).pools.ram!.now).toBe(0)
    expect(a.foe(1).load!.now).toBe(18)
    const b = world([ID('black_ice')], { tier: 5 })
    b.ally(1).pools.ram!.now = 4
    expect(blocksOf(b, ID('black_ice')).join()).toContain('5 點以上的 RAM')
    expect(blocksOf(a, ID('black_ice')).join()).toContain('已經用過')
  })

  it('備份：我方整排的迴避 +1 到你的下一回合開始，每個人解除一個狀態（壓制、干擾或標記）', () => {
    const a = world([ID('backup')], { tier: 5, mates: [one({ statuses: [{ id: 'suppressed', until: { at: 'battle_end' } }, { id: 'jammed', until: { at: 'battle_end' } }] }, 2)] })
    cast(a, ID('backup'), null)
    expect(mods(a, 'evade', 'a1')).toEqual([expect.objectContaining({ value: 1 })])
    expect(mods(a, 'evade', 'a2')).toEqual([expect.objectContaining({ value: 1 })])
    expect(a.ally(2).statuses.map((s) => s.id)).toEqual(['jammed'])
    expect(a.ally(1).pools.ram!.now).toBe(RAM3 - 6)
  })

  it('管理員：控制節點在我方手上時，關燈、敵方整排的遮蔽降一級、敵方的一台砲塔到戰鬥結束是我方的；沒有節點灰掉', () => {
    const a = world([ID('sysadmin')], { tier: 5, cover: { ally: [0, 0, 0, 0], foe: [1, 1, 0, 0] }, more: { nodes: [{ kind: 'light' }] } })
    const o = overlay(a)
    expect(blocksOf(a, ID('sysadmin')).join()).toContain('控制節點')
    a.battle.nodes[0]!.taken = true
    expect(blocksOf(a, ID('sysadmin'))).toEqual([])
    cast(a, ID('sysadmin'), null)
    expect(a.battle.field.dark).toBe(true)
    expect(a.battle.cover.foe.slice(0, 2).map((c) => c.level)).toEqual([0, 0])
    expect(o).toMatchObject({ side: 'ally', owner: 'a1' })
    expect(((o.ext as Rec).hack as { taken: { left: unknown } }).taken.left).toBeNull()
  })

  it('封鎖：關燈（全場黑暗，不需要控制節點）；有防爆門的節點在我方手上時另外一種用法：我方選的那一格補一級遮蔽（door_at 只有選了這個用法才要選）；每場一次', () => {
    const a = world([ID('lockdown')], { more: { nodes: [{ kind: 'door', name: '防爆門' }] } })
    cast(a, ID('lockdown'), null, { pick: { way: 'dark' } })
    expect(a.battle.field.dark).toBe(true)
    expect(blocksOf(a, ID('lockdown')).join()).toContain('這一場已經用過了')
    const b = world([ID('lockdown')], { more: { nodes: [{ kind: 'door', name: '防爆門' }] } })
    b.battle.nodes[0]!.taken = true
    expect(() => cast(b, ID('lockdown'), null, { pick: { way: 'door' } })).toThrow(/防爆門放在哪一格/)
    cast(b, ID('lockdown'), null, { pick: { way: 'door', door_at: 3 } })
    expect(b.battle.field.dark).toBe(true)
    expect(b.battle.cover.ally[2]!.level).toBe(1)
    expect(b.battle.cover.ally[0]!.level).toBe(0)
  })

  it('改寫地形：引爆敵人快取格裡的爆裂物（熱能打那一格、遮蔽降一級）；有控制節點時撤掉敵方一格的掩體', () => {
    const NODES = { nodes: [{ kind: 'light', name: '電閘' }] }
    const a = world([ID('rewrite_terrain')], { foes: [idle({ quick: [{ item: 'it_nade', qty: 1 }] }), idle()], cover: { ally: [0, 0, 0, 0], foe: [2, 2, 0, 0] }, more: NODES })
    cast(a, ID('rewrite_terrain'), { side: 'foe', slot: 1 }, { pick: { way: 'boom' }, d: dice(15, 6, 6) })
    expect(a.foe(1).quick).toEqual([])
    expect(a.battle.cover.foe[0]!.level).toBe(1)
    expect(a.ally(1).pools.ram!.now).toBe(RAM3 - 2)
    a.battle.nodes[0]!.taken = true
    cast(a, ID('rewrite_terrain'), { side: 'foe', slot: 2 }, { pick: { way: 'strip' } })
    expect(a.battle.cover.foe[1]!.level).toBe(1)
  })

  it('灌頂：神經版 2d6＋2 感載；快感版 2d6 快感感載、沉溺 +2；沒選用法不行', () => {
    const a = world([ID('inject')])
    cast(a, ID('inject'), U('f1'), { pick: { way: 'neural' }, d: dice(15, 3, 4) })
    expect(a.foe(1).load!.now).toBe(9)
    const b = world([ID('inject')])
    cast(b, ID('inject'), U('f1'), { pick: { way: 'pleasure' }, d: dice(15, 3, 4) })
    expect(b.foe(1).load!.now).toBe(7)
    expect(b.foe(1).sink).toBeGreaterThanOrEqual(2)
    expect(() => cast(b, ID('inject'), U('f1'))).toThrow(BattleBlocked)
  })

  it('被動與姿態：盯上（神經類檢定 +1）、值機（裝置類檢定 +2，姿態）、靜默（迴避 +1，姿態）、根權限（第一個快駭 RAM −1）、多工（第一個快駭 0 行動點）', () => {
    const stare = world([ID('stare')])
    expect(labelOf(rollsOf(cast(stare, 'hack.qh_noise', U('f1')))[0]!, '盯上')).toBe(1)
    expect(labelOf(rollsOf(cast(stare, 'hack.qh_relay', U('f1')))[0]!, '盯上')).toBeUndefined()
    const duty = world([ID('watch_duty')])
    expect(labelOf(rollsOf(cast(duty, 'hack.qh_relay', U('f1')))[0]!, '值機')).toBeUndefined()
    cast(duty, ID('watch_duty'), null)
    expect(duty.ally(1).stance).toBe(ID('watch_duty'))
    expect(labelOf(rollsOf(cast(duty, 'hack.qh_relay', U('f1')))[0]!, '值機')).toBe(2)
    expect(labelOf(rollsOf(cast(duty, 'hack.qh_noise', U('f1')))[0]!, '值機')).toBeUndefined()
    const silence = world([ID('silence')])
    expect(mods(silence, 'evade', 'a1')).toEqual([])
    cast(silence, ID('silence'), null)
    expect(mods(silence, 'evade', 'a1')).toEqual([expect.objectContaining({ value: 1 })])
    const root = world([ID('root')], { tier: 5 })
    expect(actionCost(root.run(), root.ally(1), defOf(root, 'hack.qh_noise')).ram).toBe(2)
    const multi = world([ID('multitask')], { tier: 4 })
    cast(multi, 'hack.qh_noise', U('f1'))
    expect(multi.ally(1).ap.now).toBe(6)
    cast(multi, 'hack.qh_noise', U('f1'))
    expect(multi.ally(1).ap.now).toBe(5)
  })

  it('頻寬：RAM 上限 +1；構裝槽 +1（衍生數值 deck_slots，內海欄優先、同一個技能不會算兩次）', () => {
    const a = world([ID('bandwidth')])
    expect(a.ally(1).pools.ram!.max).toBe(RAM3 + 1)
    expect((byId.get(ID('bandwidth'))!.meat as Rec).slots).toBe(1)
    expect((byId.get(ID('bandwidth'))!.net as Rec).slots).toBe(1)
  })

  it('反應：非請勿看（隊友被快駭時防火牆 +2）、逆流（過載時 RAM 回滿）、謝謝招待（你讓目標過載時回 1 RAM）、不讓你帶走（隊友即將被制伏時自動失敗）', () => {
    const enemy = idle({ tags: ['quickhack'], skills: { interface: 3 }, pools: { ram: { now: 20, max: 20, regen: 2 } }, ap: { now: 9, max: 9, regen: 3 }, ext: { deck: deckOf(['qh_noise'], { grade: 2 }) } })
    // 非請勿看：敵人（f1）快駭我方隊友（a2）：防火牆 +2、花 1 RAM、每回合一次
    const b = world([ID('no_peeking')], { foes: [enemy, idle()] })
    const base = b.ally(2).evade
    const hit = (arenaX: Arena) => {
      const r = arenaX.run(dice(15))
      performAction(r, r.unit('f1'), defOf(arenaX, 'hack.qh_noise'), U('a2'), { action: 'hack.qh_noise', target: U('a2') })
      return rollsOf(r)[0]!.dc
    }
    expect(hit(b)).toBe(base + 2)
    expect(b.ally(1).pools.ram!.now).toBe(RAM3 - 1)
    expect(hit(b)).toBe(base)
    // 逆流：過載時 RAM 回滿，每場一次
    const c = world([ID('backflow')])
    c.ally(1).pools.ram!.now = 2
    c.run().addLoad(c.ally(1), 999, c.foe(1), { exact: true })
    expect(c.ally(1).pools.ram!.now).toBe(RAM3)
    c.ally(1).pools.ram!.now = 2
    c.run().addLoad(c.ally(1), 999, c.foe(1), { exact: true })
    expect(c.ally(1).pools.ram!.now).toBe(2)
    // 謝謝招待：你讓目標過載時回 1 RAM（每回合一次）
    const d = world([ID('thanks')], { foes: [idle({ load: { now: 20, max: 22 } }), idle({ load: { now: 20, max: 22 } })] })
    cast(d, 'hack.qh_noise', U('f1'))
    expect(d.foe(1).layers).toBe(1)
    expect(d.ally(1).pools.ram!.now).toBe(RAM3 - 3 + 1)
    cast(d, 'hack.qh_noise', U('f2'))
    expect(d.ally(1).pools.ram!.now).toBe(RAM3 - 3 + 1 - 3)
    // 不讓你帶走：制伏自動失敗（1 RAM、每場一次）；倒下不在它擋的範圍
    const e = world([ID('not_taking')], { tier: 4 })
    expect(e.run().setOut(e.ally(2), 'subdued', e.foe(1))).toBe(false)
    expect(e.ally(1).pools.ram!.now).toBe(RAM3 - 1)
    expect(e.run().setOut(e.ally(2), 'subdued', e.foe(1))).toBe(true)
  })

  it('看錯人囉：一名隊友（含自己）的迴避 +2，到你的下一回合開始', () => {
    const a = world([ID('wrong_person')], { tier: 4 })
    cast(a, ID('wrong_person'), U('a2'))
    expect(mods(a, 'evade', 'a2')).toEqual([expect.objectContaining({ label: '看錯人囉', value: 2 })])
    expect(mods(a, 'evade', 'a1')).toEqual([])
    expect(a.ally(1).pools.ram!.now).toBe(RAM3 - 3)
  })

  it('技能自己也是快駭：破冰、接管、迴圈、過熱、灌頂、傀儡、群播帶 hack 標籤與類別標籤；根權限與多工的減免吃得到，每回合只有第一個', () => {
    const a = world([ID('root'), ID('multitask'), ID('break_ice'), ID('loop')], { tier: 5 })
    for (const short of ['break_ice', 'seize', 'loop', 'overheat', 'inject', 'puppet', 'broadcast']) expect(defOf(a, ID(short)).tags, short).toContain('hack')
    expect(defOf(a, ID('break_ice')).tags).toEqual(['hack', 'hack:device'])
    expect(defOf(a, ID('loop')).tags).toEqual(['hack', 'hack:neural'])
    expect(actionCost(a.run(), a.ally(1), defOf(a, ID('break_ice')))).toMatchObject({ ap: 0, ram: 1 })
    cast(a, ID('break_ice'), U('f1'))
    expect(actionCost(a.run(), a.ally(1), defOf(a, ID('loop')))).toMatchObject({ ap: 1, ram: 3 })
    // 沒有標籤的技能吃不到減免
    const b = world([ID('root'), ID('multitask'), ID('silence')], { tier: 5 })
    expect(defOf(b, ID('silence')).tags).toBeUndefined()
    expect(actionCost(b.run(), b.ally(1), defOf(b, ID('silence')))).toMatchObject({ ap: 1 })
  })
})

describe('M7-skill-netrunner-meat：整合', () => {
  it('24 筆都裝上、都進圓環：每個主動技能與姿態都是現實戰鬥裡的行動', () => {
    const ids = ABILITIES.map((a) => a.id)
    const a = world(ids.filter((id) => id !== ID('master')), { tier: 5 })
    const r = ring(a)
    for (const ab of ABILITIES) {
      if (ab.kind !== 'active' && ab.kind !== 'stance') continue
      if (isPending(ab.meat) || !ab.meat) continue
      expect(r, String(ab.id)).toContain(ab.id)
    }
  })
})
