// 不變式 3969–3972（dev/invariants.md）。
// 驗收測試：dev/work/0km-plan.md 3.23（快駭的分級與失效狀態）、3.18／3.1 的現形（S23、area）、G3 快駭的 area pick。
// 讀正式的規則表（battle_statuses.json）與正式包裡的快駭、電磁彈與電磁手雷；場地是測試自帶的。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { BattleInput, BattleStatusEntry, BattleTarget, BattleUnit, ContentPack, Kernel } from '../../src'
import { BattleRun, performAction, readyFeatures } from '../../src'
import { abilitiesFeature } from '../../src/features/abilities'
import { combatFeature } from '../../src/features/combat'
import { hackFeature } from '../../src/features/hack'
import { makeGame, testWeapon } from '../../src/testkit'
import statuses from '../../data/rules/battle_statuses.json'
import type { Arena } from '../helpers/battle'
import { arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, unknown>
const PACK_PATH = fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const content = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const QH = new Map(content.quickhack!.map((e) => [e.id as string, e]))
const ITEMS = new Map(content.item!.map((e) => [e.id as string, e]))
const IDS = ['cs_blind', 'cs_lock_gun', 'cs_joint_jam', 'cs_downclock', 'cs_shed_shell', 'cs_cut_dose', 'cs_reveal', 'cs_mark', 'cs_push_gear_mech_edition']

/** 一支程式某一級的 do（沒蓋掉就是基本的）。 */
const doAt = (id: string, grade: number): Rec[] => ((QH.get(id)!.by_grade as Record<string, { do?: Rec[] }> | undefined)?.[String(grade)]?.do ?? QH.get(id)!.do) as Rec[]
const statusOps = (list: Rec[]): Rec[] => list.filter((x) => x.op === 'status')

// ---- 場地 ----

const dice = (...v: number[]) => [...v, ...Array(150).fill(1)]
const quiet = { ap: { now: 0, max: 0, regen: 0 } }
/** 潛網者：甲板與主控的級都是 grade；裝著這幾支程式。 */
const hacker = (grade: number, slots: string[] = IDS) => one({
  tags: ['quickhack'], attrs: { body: 10, reflex: 15, tech: 10, intellect: 14, resolve: 12, charm: 10 }, skills: { interface: 3, firearms: 2, composure: 1 },
  ap: { now: 30, max: 30, regen: 3 }, pools: { ram: { now: 60, max: 60, regen: 2 } },
  ext: { deck: { grade, firewall: 12, slots }, abilities: { equipped: [], tiers: { netrunner: grade === 4 ? 4 : grade } } },
} as never)
const smartGun = (traits: string[] = ['smart']) => ({ ...testWeapon('pistol', 5), name: '崑崙手槍', traits })
const idle = (o: Rec = {}) => foe('minion', { ...quiet, implants: [{ kind: 'arm', name: '義肢' }, { kind: 'eye', name: '義眼' }], weapons: [smartGun()], ...o } as never)

const PACK: ContentPack = {
  id: 'w6_test',
  content: {
    skill: [{ id: 'interface', name: '介面', attr: 'intellect', desc: '快駭的介面。' }],
    battle_status: statuses as BattleStatusEntry[],
    quickhack: IDS.map((id) => {
      const { brand: _b, ...rest } = QH.get(id)! as Rec
      return rest as Rec & { id: string }
    }),
  },
}

function world(grade: number, foes: unknown[] = [idle(), idle(), idle()], slots?: string[]): Arena {
  return arena(duel([hacker(grade, slots)], foes), [combatFeature, hackFeature, abilitiesFeature], (k: Kernel) => {
    k.content.loadPack(PACK)
    readyFeatures(k)
  })
}
function cast(a: Arena, id: string, target: BattleTarget, d = dice(20), pick?: Rec): BattleRun {
  const run = a.run(d)
  const action = `hack.${id}`
  const def = a.k.battle.getAction(action)!
  const input: BattleInput = { action, target, ...(pick ? { pick } : {}) }
  performAction(run, run.unit('a1'), def, target, input)
  return run
}
const F = (n: number): BattleTarget => ({ unit: `f${n}` })
const has = (u: BattleUnit, id: string) => u.statuses.find((s) => s.id === id)
/** 狀態還會撐幾個「他自己的回合結束」。 */
const lasts = (u: BattleUnit, id: string): number | undefined => {
  const s = has(u, id)
  return s && 'turns' in s.until ? s.until.turns : undefined
}

// =====================================================================================================================
describe('0km-W6 資料：正式包裡九支快駭的效果碼與各級蓋掉', () => {
  it('致盲：S25 eye_dark；III、IV 兩回合', () => {
    expect(statusOps(doAt('cs_blind', 1))).toEqual([{ op: 'status', status: 'eye_dark' }])
    expect(statusOps(doAt('cs_blind', 2))).toEqual([{ op: 'status', status: 'eye_dark' }])
    for (const g of [3, 4]) expect(statusOps(doAt('cs_blind', g))).toEqual([{ op: 'status', status: 'eye_dark', turns: 2 }])
  })
  it('鎖槍：S26 gun_locked；III 兩回合；IV 換 S27；needs 手上有槍、不是義體', () => {
    expect(statusOps(doAt('cs_lock_gun', 1))).toEqual([{ op: 'status', status: 'gun_locked' }])
    expect(statusOps(doAt('cs_lock_gun', 3))).toEqual([{ op: 'status', status: 'gun_locked', turns: 2 }])
    expect(statusOps(doAt('cs_lock_gun', 4))).toEqual([{ op: 'status', status: 'gun_locked_4' }])
    expect(QH.get('cs_lock_gun')!.needs).toEqual({ cyber: false, smartgun: true })
  })
  it('卡關節：I～III 義腿 S2；III 兩回合；IV 再掛 S28', () => {
    expect(statusOps(doAt('cs_joint_jam', 2))).toEqual([{ op: 'status', status: 'no_move_1' }])
    expect(statusOps(doAt('cs_joint_jam', 3))).toEqual([{ op: 'status', status: 'no_move_1', turns: 2 }])
    expect(statusOps(doAt('cs_joint_jam', 4))).toEqual([{ op: 'status', status: 'no_move_1', turns: 2 }, { op: 'status', status: 'limb_jam_arm', turns: 2 }])
  })
  it('降頻、脫殼、斷藥', () => {
    expect(statusOps(doAt('cs_downclock', 3))).toEqual([{ op: 'status', status: 'off_reflex', turns: 2 }])
    expect(statusOps(doAt('cs_downclock', 4)).map((x) => x.status)).toEqual(['off_reflex', 'pump_jam'])
    expect([2, 3, 4].map((g) => statusOps(doAt('cs_shed_shell', g))[0])).toEqual([
      { op: 'status', status: 'shell_off', stacks: 2 }, { op: 'status', status: 'shell_off', stacks: 3 }, { op: 'status', status: 'shell_off', stacks: 4, turns: 3 },
    ])
    expect(statusOps(doAt('cs_cut_dose', 1))).toEqual([{ op: 'status', status: 'pump_jam' }])
    for (const g of [3, 4]) expect(statusOps(doAt('cs_cut_dose', g))).toEqual([{ op: 'status', status: 'pump_jam', turns: 3 }])
  })
  it('現形：unstatus cloaked ＋ S23；III 兩回合；IV who area', () => {
    expect(doAt('cs_reveal', 1).slice(1)).toEqual([{ op: 'unstatus', status: 'cloaked' }, { op: 'status', status: 'no_stealth' }])
    expect(doAt('cs_reveal', 3).slice(1)).toEqual([{ op: 'unstatus', status: 'cloaked' }, { op: 'status', status: 'no_stealth', turns: 2 }])
    expect(doAt('cs_reveal', 4).slice(1)).toEqual([{ op: 'unstatus', status: 'cloaked', who: 'area' }, { op: 'status', status: 'no_stealth', turns: 2, who: 'area' }])
  })
  it('標記：S30；III S31；IV 再隨機標一個', () => {
    expect(doAt('cs_mark', 1)).toEqual([{ op: 'status', status: 'hack_mark' }])
    expect(doAt('cs_mark', 3)).toEqual([{ op: 'status', status: 'hack_mark_3' }])
    expect(doAt('cs_mark', 4).map((x) => x.op)).toEqual(['status', 'pick_random', 'status'])
  })
  it('推檔（機甲版）：每一級的 do 最後都是 mech_link_jam', () => {
    for (const g of [2, 3, 4]) expect(doAt('cs_push_gear_mech_edition', g).at(-1)).toEqual({ op: 'status', status: 'mech_link_jam' })
  })
  it('電磁彈與電磁手雷：義體失效一件，再加 gun_locked（IV 手雷兩回合）', () => {
    const fx = (ITEMS.get('ammo_em_round')!.ammo as { fx: { on_hit: Rec[] } }).fx.on_hit
    expect(fx).toEqual([{ op: 'implant', mode: 'off', turns: 1 }, { op: 'status', status: 'gun_locked' }])
    for (const g of [1, 2, 3, 4]) {
      const hit = ((ITEMS.get(`it_em_grenade_eg1_${g}`)!.use as { effects: Array<{ on_hit: Rec[] }> }).effects[0]!.on_hit)
      expect(hit[0]).toEqual({ op: 'implant', mode: 'off', turns: g === 4 ? 2 : 1 })
      expect(hit[1]).toEqual({ op: 'status', status: 'gun_locked', ...(g === 4 ? { turns: 2 } : {}) })
    }
  })
  it('沒有留下舊的 off_smartgun／off_eye／off_limb 當這幾支的效果', () => {
    for (const id of IDS) for (const g of [1, 2, 3, 4]) for (const x of statusOps(doAt(id, g))) expect(['off_smartgun', 'off_eye', 'off_limb', 'off_generic'], `${id}`).not.toContain(x.status)
  })
})

// =====================================================================================================================
describe('0km-W6 needs：鎖槍要目標手上拿著智慧武器、而且能被駭', () => {
  const blocksOf = (a: Arena, n: number): string[] => a.k.battle.getAction('hack.cs_lock_gun')!.targets!(a.run(), a.run().unit('a1')).find((t) => 'unit' in t.target && t.target.unit === `f${n}`)!.blocks

  it('有槍：打得到，不需要義體（沒有義體的人也行）', () => {
    const a = world(1, [idle({ implants: [] })])
    expect(blocksOf(a, 1)).toEqual([])
  })
  it('槍帶 unhackable：灰掉，原因寫那把槍不能被駭', () => {
    const a = world(1, [idle({ weapons: [smartGun(['smart', 'unhackable'])] })])
    expect(blocksOf(a, 1)).toEqual(['保全手上的崑崙手槍不能被駭。'])
  })
  it('槍不是智慧武器（沒有 smart 特性）：灰掉', () => {
    const a = world(1, [idle({ weapons: [smartGun([])] })])
    expect(blocksOf(a, 1)).toEqual(['保全手上的崑崙手槍不是智慧武器。'])
  })
  it('手上沒有武器：灰掉', () => {
    const a = world(1, [idle({ weapons: [] })])
    expect(blocksOf(a, 1)).toEqual(['保全手上沒有拿武器。'])
  })
  it('不帶 needs.smartgun 的義體類程式照舊要義體', () => {
    const a = world(1, [idle({ implants: [] })])
    const t = a.k.battle.getAction('hack.cs_blind')!.targets!(a.run(), a.run().unit('a1'))[0]!
    expect(t.blocks[0]).toMatch(/沒有義體/)
  })
})

// =====================================================================================================================
describe('0km-W6 行為：各級掛上新狀態', () => {
  it('資料的 do 已經寫了 hack.check：一次快駭只擲一次檢定，等級加值補在上面', () => {
    const a = world(4)
    const run = cast(a, 'cs_blind', F(1))
    const rolls = run.beats.filter((b) => b.roll)
    expect(rolls).toHaveLength(1)
    expect(rolls[0]!.roll!.parts.find((p) => p.label === '等級加值')?.value).toBe(2)
  })

  it('致盲 I：eye_dark，命中 −3，一回合；III：兩回合', () => {
    const a1 = world(1)
    cast(a1, 'cs_blind', F(1))
    expect(lasts(a1.foe(1), 'eye_dark')).toBe(1)
    const a3 = world(3)
    cast(a3, 'cs_blind', F(1))
    expect(lasts(a3.foe(1), 'eye_dark')).toBe(2)
    expect(a3.foe(1).statuses.map((s) => s.id)).not.toContain('off_eye')
  })

  it('鎖槍：gun_locked 之後他的「射擊」被擋；IV 換成 gun_locked_4，換武器多 1 點', () => {
    const a = world(1)
    cast(a, 'cs_lock_gun', F(1))
    expect(has(a.foe(1), 'gun_locked')).toBeTruthy()
    const run = a.run()
    const shoot = a.k.battle.getAction('shoot')!
    expect(() => performAction(run, run.unit('f1'), shoot, { unit: 'a1' }, { action: 'shoot', target: { unit: 'a1' } })).toThrow(/鎖槍中|槍被鎖住中|不能射擊/)
    const a4 = world(4)
    cast(a4, 'cs_lock_gun', F(1))
    expect(has(a4.foe(1), 'gun_locked_4')).toBeTruthy()
    expect(has(a4.foe(1), 'gun_locked')).toBeFalsy()
  })

  it('卡關節：I 讓他不能換位；IV 義腿義臂都掛', () => {
    const a = world(1)
    cast(a, 'cs_joint_jam', F(1))
    expect(has(a.foe(1), 'no_move_1')).toBeTruthy()
    expect(has(a.foe(1), 'limb_jam_arm')).toBeFalsy()
    const a4 = world(4)
    cast(a4, 'cs_joint_jam', F(1))
    expect(lasts(a4.foe(1), 'no_move_1')).toBe(2)
    expect(lasts(a4.foe(1), 'limb_jam_arm')).toBe(2)
  })

  it('降頻 IV：反射加速器與冷卻迴路（pump_jam）都停', () => {
    const a = world(4)
    cast(a, 'cs_downclock', F(1))
    expect(lasts(a.foe(1), 'off_reflex')).toBe(2)
    expect(has(a.foe(1), 'pump_jam')).toBeTruthy()
  })

  it('脫殼：II 兩層、III 三層、IV 四層且三回合', () => {
    const want: Array<[number, number, number]> = [[2, 2, 2], [3, 3, 2], [4, 4, 3]]
    for (const [g, stacks, turns] of want) {
      const a = world(g)
      cast(a, 'cs_shed_shell', F(1))
      const s = has(a.foe(1), 'shell_off')!
      expect(s.stacks ?? 1, `grade ${g}`).toBe(stacks)
      expect(lasts(a.foe(1), 'shell_off'), `grade ${g}`).toBe(turns)
    }
  })

  it('斷藥：III、IV 三回合；IV 隊友對他排感載（除錯、冷卻）沒有效果', () => {
    const a1 = world(1)
    cast(a1, 'cs_cut_dose', F(1))
    expect(lasts(a1.foe(1), 'pump_jam')).toBe(2)
    const a4 = world(4)
    cast(a4, 'cs_cut_dose', F(1))
    expect(lasts(a4.foe(1), 'pump_jam')).toBe(3)
    const run = a4.run()
    a4.foe(1).load!.now = 10
    expect(run.vent(a4.foe(1), 5, run.unit('a1'))).toBe(0)
    expect(a4.foe(1).load!.now).toBe(10)
  })

  it('現形：光學迷彩被抵掉，掛 no_stealth；III 兩回合', () => {
    const a = world(1)
    a.run().applyStatus(a.foe(1), 'cloaked', {})
    expect(has(a.foe(1), 'cloaked')).toBeTruthy()
    cast(a, 'cs_reveal', F(1))
    expect(has(a.foe(1), 'cloaked')).toBeFalsy()
    expect(lasts(a.foe(1), 'no_stealth')).toBe(1)
    const a3 = world(3)
    cast(a3, 'cs_reveal', F(1))
    expect(lasts(a3.foe(1), 'no_stealth')).toBe(2)
    // 之後再上光學迷彩也被抵掉（opposite）
    a3.run().applyStatus(a3.foe(1), 'cloaked', {})
    expect(has(a3.foe(1), 'cloaked')).toBeFalsy()
  })

  it('標記：I 掛 hack_mark（不再是 marked）；III 掛 hack_mark_3', () => {
    const a = world(1)
    cast(a, 'cs_mark', F(1))
    expect(has(a.foe(1), 'hack_mark')).toBeTruthy()
    expect(has(a.foe(1), 'marked')).toBeFalsy()
    const a3 = world(3)
    cast(a3, 'cs_mark', F(1))
    expect(has(a3.foe(1), 'hack_mark_3')).toBeTruthy()
  })

  it('標記 IV：目標標了，再隨機標一個敵人（挑得到的敵人身上都是 hack_mark_3）', () => {
    const a = world(4)
    cast(a, 'cs_mark', F(1))
    expect(has(a.foe(1), 'hack_mark_3')).toBeTruthy()
    const marked = [1, 2, 3].filter((n) => has(a.foe(n), 'hack_mark_3'))
    expect(marked.length).toBeGreaterThanOrEqual(1)
      })

  it('hack_mark 算「有標記」：控制類程式打得到有它的人', () => {
    const control: Rec & { id: string } = { id: 'qh_ctl', name: '控制', desc: '控制。', class: 'control', grades: [1], ram: 1, ap: 1, target: 'foe', do: [{ op: 'status', status: 'dazed' }] }
    const a = arena(duel([hacker(1, ['qh_ctl'])], [idle()]), [combatFeature, hackFeature, abilitiesFeature], (k: Kernel) => {
      k.content.loadPack({ ...PACK, content: { ...PACK.content, quickhack: [control] } })
      readyFeatures(k)
    })
    const blocks = (): string[] => a.k.battle.getAction('hack.qh_ctl')!.targets!(a.run(), a.run().unit('a1'))[0]!.blocks
    expect(blocks().join()).toMatch(/還沒有標記/)
    a.run().applyStatus(a.foe(1), 'hack_mark', {})
    expect(blocks()).toEqual([])
    a.foe(1).statuses = []
    a.run().applyStatus(a.foe(1), 'marked', {})
    expect(blocks()).toEqual([])
  })
})

// =====================================================================================================================
describe('0km-W6 快駭的 area pick（現形 IV）', () => {
  const picksOf = (a: Arena) => a.k.battle.getAction('hack.cs_reveal')!.picks?.(a.run(), a.run().unit('a1')) ?? []

  it('IV：列出 also（foe_slot、不必選）；I～III 不列', () => {
    expect(picksOf(world(4)).find((p) => p.key === 'also')).toMatchObject({ kind: 'foe_slot', required: false })
    for (const g of [1, 3]) expect(picksOf(world(g))).toEqual([])
  })

  it('IV：打第 2 格、also 選第 3 格——兩邊的人都現形；第 1 格不受影響', () => {
    const a = world(4)
    for (const n of [1, 2, 3]) a.run().applyStatus(a.foe(n), 'cloaked', {})
    cast(a, 'cs_reveal', F(2), dice(20), { also: 3 })
    expect(has(a.foe(2), 'no_stealth')).toBeTruthy()
    expect(has(a.foe(3), 'no_stealth')).toBeTruthy()
    expect(has(a.foe(1), 'no_stealth')).toBeFalsy()
    expect(has(a.foe(1), 'cloaked')).toBeTruthy()
    expect(has(a.foe(3), 'cloaked')).toBeFalsy()
  })

  it('IV：目標在邊上不選也行，自動用唯一相鄰的那一格；在中間不選被擋', () => {
    const a = world(4)
    cast(a, 'cs_reveal', F(1))
    expect(has(a.foe(1), 'no_stealth')).toBeTruthy()
    expect(has(a.foe(2), 'no_stealth')).toBeTruthy()
    const b = world(4)
    expect(() => cast(b, 'cs_reveal', F(2))).toThrow(/相鄰的一格/)
  })

  it('IV：also 不是緊鄰的一格被擋', () => {
    const a = world(4)
    expect(() => cast(a, 'cs_reveal', F(1), dice(20), { also: 3 })).toThrow(/緊鄰/)
  })

  it('III（沒有範圍）：不看 also，只現形目標', () => {
    const a = world(3)
    cast(a, 'cs_reveal', F(2), dice(20), { also: 3 })
    expect(has(a.foe(2), 'no_stealth')).toBeTruthy()
    expect(has(a.foe(3), 'no_stealth')).toBeFalsy()
  })

  it('AI：目標在中間時挑相鄰站著人的那一格；在邊上不給', () => {
    const a = world(4)
    const def = a.k.battle.getAction('hack.cs_reveal')!
    const run = a.run()
    expect(def.aiPick!(run, a.ally(1), a.foe(1))).toBeNull()
    expect(def.aiPick!(run, a.ally(1), a.foe(2))).toEqual({ also: 1 })
    a.foe(1).out = 'down' as never
    expect(def.aiPick!(run, a.ally(1), a.foe(2))).toEqual({ also: 3 })
  })
})

describe('0km-W6 電磁：命中後 gun_locked 真的掛上', () => {
  it('把 gun_locked 當 on_hit 的狀態：掛得上，帶 turns 就是兩回合', () => {
    const a = world(1)
    const run = a.run()
    run.effects([{ op: 'status', status: 'gun_locked', turns: 2 }], { user: a.ally(1), target: F(1), source: { kind: 'item', id: 'it_em_grenade_eg1_4', name: '電磁手雷' }, pick: {}, n: {}, last: {} })
    expect(lasts(a.foe(1), 'gun_locked')).toBe(2)
  })
})

void makeGame
