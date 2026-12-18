// 驗收測試：dev/work/0km-plan.md 3.17（載具）、G13（載具叫進場的效果）、G10（檢定的 at）、5.1 W10 列；docs/gear/ITEMS.md 14.3 節；使用者 2026-12-18「夜櫻擁有就算」。工單 0km-W10。
// 不變式 3960–3963（dev/invariants.md）。
// 一、咆哮的叫進場效果（summons）：vehicle.call 把車叫進來之後，對敵方第 1 格的人做 on_call（strike 3d6 物理，命中用反應調整值＋駕駛；打中了推一格）；
//     打不中不推；那一格沒有人就說一句、不做；沒有 on_call 的車照舊；每場一次的限制照舊（撞擊不會再來一次）。
// 二、vehicles 把 on_call 交給 summons（summons.vehicle 的回答帶上）；格式不對的 on_call 載入時擋下（vehicles 的 ready：戰鬥效果的種類、被動效果的條件）。
// 三、夜櫻的被動：主角擁有就算（打爛的也算）、在櫻町的表演與威嚇 +1；不在櫻町、別的檢定、沒有這台車都沒有；同款的新車與二手同一個 best 不疊。
// 四、騾子的 hackable: false 只存、不讀（欄位格式照布林）。
// 內容用測試自帶的最小假資料；正式包的資料在 tests/data/0km-W10-data.test.ts。

import { describe, expect, it } from 'vitest'
import type { BattleState, ContentPack, Kernel } from '../../src'
import { ContentError, attrMod, clone, performAction } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { summonsFeature } from '../../src/features/summons'
import { vehiclesFeature } from '../../src/features/vehicles'
import { enemyUnit, makeGame } from '../../src/testkit'
import { arena, duel, foe, one, raw } from '../helpers/battle'

type Rec = Record<string, any>

/** 咆哮的 on_call（ITEMS 14.3、0km-plan 3.17 原文）。 */
const HOWL: Rec[] = [
  { op: 'strike', dice: 3, type: 'physical', hit: 'mod:reflex+skill:piloting' },
  { op: 'shift', dir: 'push', n: 1, if: 'hit' },
]
/** 骰面：給的先出，之後都是 1。 */
const dice = (...v: number[]) => [...v, ...Array(80).fill(1)]

// =====================================================================================================================
// 一、summons：vehicle.call 之後做 on_call
// =====================================================================================================================

const pilot = (onCall: Rec[] | undefined) =>
  one({ weapon: 'pistol', skills: { piloting: 3, firearms: 2 }, ext: { summons: { vehicle: { name: '咆哮', hp: [0, 40], ref: 'v1', ...(onCall ? { on_call: clone(onCall) } : {}) } } } })
const field = (onCall?: Rec[] | null, foes: unknown[] = [raw(foe('elite')), raw(foe('elite'), 2)]) =>
  arena({ ...duel([pilot(onCall === null ? undefined : (onCall ?? HOWL))], []), foes: foes as never }, [combatFeature, summonsFeature])
const call = (a: ReturnType<typeof field>, d: number[]) => {
  const run = a.run(d)
  const u = a.ally(1)
  performAction(run, u, a.k.battle.getAction('vehicle.call')!, { side: 'ally', slot: 1 }, { action: 'vehicle.call' } as never)
  return run
}
const rollsOf = (run: { beats: Array<{ roll?: { natural: number; parts: Array<{ value: number; source?: string }> } }> }) => run.beats.filter((b) => b.roll).map((b) => b.roll!)

describe('0km-W10 一、咆哮叫進場：對敵方第 1 格的人撞一下', () => {
  it('打中：3d6 物理，命中加反應調整值與駕駛，推一格（第 1 格的人換到第 2 格）', () => {
    const a = field()
    const hp = a.foe(1).hp!.now
    const run = call(a, dice(15, 3, 3, 3))
    const r = rollsOf(run)
    expect(r).toHaveLength(1)
    expect(r[0]!.natural).toBe(15)
    // 命中的加值就是「反應調整值＋駕駛」，沒有別的（臨時的武器，不帶手上那把的命中）
    expect(r[0]!.parts.filter((p) => p.source === 'weapon').reduce((n, p) => n + p.value, 0)).toBe(attrMod(a.ally(1).attrs.reflex) + 3)
    expect(a.foe(1).hp!.now).toBeLessThan(hp)
    // 推一格：f1 到第 2 格、原本第 2 格的 f2 補到第 1 格
    expect([a.foe(1).slot, a.foe(2).slot]).toEqual([2, 1])
    // 叫車本身照舊：掩體升起、這一場記用過了
    expect(a.battle.cover.ally[0]).toMatchObject({ level: 2, max: [0, 40], tag: 'vehicle:a1' })
    expect(a.ally(1).uses['vehicle.call']).toBe(1)
  })

  it('傷害骰是三顆 d6（dice: 3 就是 3d6）：骰面 6、6、6 比 1、1、1 多 15 點', () => {
    const lost = (face: number) => {
      const a = field()
      const hp = a.foe(1).hp!.now
      call(a, dice(15, face, face, face))
      return hp - a.foe(1).hp!.now
    }
    expect(lost(6) - lost(1)).toBe(15)
  })

  it('打不中（自然 1）：沒有傷害、也不推；車照樣叫進來', () => {
    const a = field()
    const hp = a.foe(1).hp!.now
    call(a, dice(1))
    expect(a.foe(1).hp!.now).toBe(hp)
    expect([a.foe(1).slot, a.foe(2).slot]).toEqual([1, 2])
    expect(a.battle.cover.ally[0]).toMatchObject({ level: 2, tag: 'vehicle:a1' })
  })

  it('目標是敵方第 1 格的人，不是第 2 格的人（第 2 格的人沒有被打）', () => {
    const a = field()
    const hp2 = a.foe(2).hp!.now
    call(a, dice(15, 3, 3, 3))
    expect(a.foe(2).hp!.now).toBe(hp2)
  })

  it('敵方第 1 格沒有人：說一句、不擲骰、不打第 2 格的人，車照樣叫進來', () => {
    const a = field(undefined, [raw(foe('elite'), 2)])
    const run = call(a, dice(15, 3, 3, 3))
    expect(rollsOf(run)).toEqual([])
    expect(run.beats.some((b) => b.text.includes('撞了個空'))).toBe(true)
    expect(a.foe(1).slot).toBe(2)
    expect(a.battle.cover.ally[0]).toMatchObject({ level: 2, tag: 'vehicle:a1' })
  })

  it('沒有 on_call 的車（一般的載具）照舊：只升掩體，不擲骰', () => {
    const a = field(null)
    const run = call(a, dice(15))
    expect(rollsOf(run)).toEqual([])
    expect(a.battle.cover.ally[0]).toMatchObject({ level: 2 })
  })

  it('每場一次：叫過了不能再叫（撞擊不會再來一次）', () => {
    const a = field()
    call(a, dice(15, 3, 3, 3))
    const def = a.k.battle.getAction('vehicle.call')!
    expect(def.blocks!(a.run(), a.ally(1))).toEqual(['這一場已經把車叫進來了。'])
  })
})

// =====================================================================================================================
// 二、vehicles 把 on_call 交給 summons；格式
// =====================================================================================================================

const HOWL_ENTRY = { id: 'vh_t_howl', name: '測試咆哮', class: 'motorcycle', brand: 'br_x', grade: 2, price: 7_500, trip_min: 10, cargo: 1, cover_hp: 40, seats: 2, hackable: false, on_call: HOWL }
const PLAIN = { id: 'vh_t_plain', name: '一般機車', class: 'motorcycle', brand: 'br_x', grade: 1, price: 3_000, trip_min: 16, cargo: 2, cover_hp: 30, seats: 2 }
const own = (uid: string, id: string, o: Rec = {}) => ({ uid, id, since: 1, cargo: [], mods: [], ...o })

function rig(vehicles: Rec[], owned: Rec[], active?: string) {
  const pack: ContentPack = { id: 'w10_test', content: { vehicle: vehicles } as never }
  const { game } = makeGame({
    features: [combatFeature, summonsFeature, vehiclesFeature], content: [pack], seed: 7,
    pc: { attrs: { reflex: 14 }, skills: { piloting: 3, sync: 3, firearms: 2 } } as never,
    patch: { time: { day: 3, hour: 10, minute: 0 }, ext: { vehicles: { seq: owned.length, ...(active ? { active } : {}), owned } } } as never,
  })
  return game
}
type G = ReturnType<typeof rig>
const fight = (g: G): BattleState => {
  g.startBattle({ mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }], foes: [raw(enemyUnit('elite', 1))], origin: { escapable: true } } as never)
  const b = g.state.battle!
  b.turn = b.order.indexOf('a1')
  const u = b.units.a1!
  u.ap.now = u.ap.max
  u.control = 'player'
  return b
}

describe('0km-W10 二、載具資料的 on_call 經 summons.vehicle 交給 summons', () => {
  it('開打時主角的單位上有 ext.summons.vehicle.on_call（原樣複製一份，不是同一個物件）', () => {
    const g = rig([HOWL_ENTRY, PLAIN], [own('v1', 'vh_t_howl'), own('v2', 'vh_t_plain')], 'v1')
    const b = fight(g)
    const v = (b.units.a1!.ext.summons as Rec).vehicle
    expect(v).toMatchObject({ name: '測試咆哮', ref: 'v1', hp: [0, 40] })
    expect(v.on_call).toEqual(HOWL)
    expect(v.on_call).not.toBe((g.k.content.get('vehicle', 'vh_t_howl') as Rec).on_call)
  })

  it('叫車：報告裡有一擊的擲骰（加值是反應調整值＋駕駛）；再叫一次被擋', () => {
    const g = rig([HOWL_ENTRY], [own('v1', 'vh_t_howl')], 'v1')
    fight(g)
    const r = g.battleAct({ action: 'vehicle.call', target: { side: 'ally', slot: 1 } })
    expect(r.status).toBe('applied')
    const rolls = r.reports[0]!.timeline.filter((b) => b.roll)
    expect(rolls).toHaveLength(1)
    expect(rolls[0]!.roll!.parts.filter((p) => p.source === 'weapon').reduce((n, p) => n + p.value, 0)).toBe(attrMod(14) + 3)
    expect(g.battleAct({ action: 'vehicle.call', target: { side: 'ally', slot: 1 } })).toMatchObject({ status: 'refused', reasons: ['這一場已經把車叫進來了。'] })
  })

  it('沒有 on_call 的車：叫車不擲骰，掩體升起', () => {
    const g = rig([HOWL_ENTRY, PLAIN], [own('v1', 'vh_t_howl'), own('v2', 'vh_t_plain')], 'v2')
    fight(g)
    const r = g.battleAct({ action: 'vehicle.call', target: { side: 'ally', slot: 1 } })
    expect(r.status).toBe('applied')
    expect(r.reports[0]!.timeline.filter((b) => b.roll)).toEqual([])
    expect(g.state.battle!.cover.ally[0]).toMatchObject({ level: 2, tag: 'vehicle:a1' })
  })

  it('summons.vehicle 的回答帶了壞的 on_call（不是物件的陣列、空的）：整份 on_call 不收，車照叫、不打人；好的收下', () => {
    let answer: Rec | undefined
    const stub = { id: 'w10_stub', install: (k: Kernel) => { k.hooks.on('summons.vehicle', 'w10_stub', () => answer as never) } }
    const start = (on_call: unknown) => {
      answer = { ref: 'x', name: '替身車', hp: 10, ...(on_call !== undefined ? { on_call } : {}) }
      const { game } = makeGame({ features: [combatFeature, summonsFeature, stub], content: [], seed: 7, pc: { skills: { piloting: 3 } } as never })
      const b = fight(game as never)
      return (b.units.a1!.ext.summons as Rec).vehicle as Rec
    }
    expect(start(['strike']).on_call).toBeUndefined()
    expect(start([]).on_call).toBeUndefined()
    expect(start('strike').on_call).toBeUndefined()
    expect(start(undefined).on_call).toBeUndefined()
    expect(start(HOWL).on_call).toEqual(HOWL)
    expect(start(['strike']).hp).toEqual([0, 10])
  })
})

describe('0km-W10 二、格式：載入時擋下', () => {
  const load = (e: Rec) => rig([{ ...PLAIN, ...e }], [])
  it('合格的 on_call、effects、hackable 載得進來', () => {
    expect(() => rig([HOWL_ENTRY], [])).not.toThrow()
    expect(() => load({ effects: [{ check: { skills: ['perform'], at: ['sakuramachi'] }, amount: 1 }], hackable: true })).not.toThrow()
  })
  it('on_call：不是陣列、空陣列、不是物件、不認得的 op、op 的欄位不對', () => {
    for (const bad of ['strike', [], ['strike'], [{ op: 'no_such_op' }], [{ op: 'strike' }], [{ op: 'shift', dir: 'sideways' }]]) {
      expect(() => load({ on_call: bad }), JSON.stringify(bad)).toThrow(ContentError)
    }
    try {
      load({ on_call: [{ op: 'no_such_op' }] })
    } catch (e) {
      expect(String((e as Error).message)).toContain('vehicle/vh_t_plain')
      expect(String((e as Error).message)).toContain('on_call')
    }
  })
  it('effects：不是陣列、不是被動效果的七種、at 不是陣列', () => {
    for (const bad of ['x', [1], [{ amount: 1 }], [{ check: { skills: ['perform'], at: 'sakuramachi' }, amount: 1 }]]) {
      expect(() => load({ effects: bad }), JSON.stringify(bad)).toThrow(ContentError)
    }
  })
  it('hackable 要是布林（只存、不讀）', () => {
    expect(() => load({ hackable: 'no' })).toThrow(ContentError)
    expect(() => load({ hackable: 0 })).toThrow(ContentError)
    const g = load({ hackable: false })
    expect((g.k.content.get('vehicle', 'vh_t_plain') as Rec).hackable).toBe(false)
  })
})

// =====================================================================================================================
// 三、夜櫻：擁有就算，櫻町的表演與威嚇 +1
// =====================================================================================================================

const BEST = 'vehicle:yozakura'
const FX = [{ check: { skills: ['perform', 'intimidate'], at: ['sakuramachi'] }, amount: 1, best: BEST }]
const YOZ = { ...PLAIN, id: 'vh_t_yoz2', name: '夜櫻 II', grade: 2, effects: FX }
const YOZ_USED = { ...PLAIN, id: 'vh_t_yoz_used', name: '二手夜櫻', effects: FX }
const sum = (parts: Array<{ value: number }>) => parts.reduce((n, p) => n + p.value, 0)
const bonus = (g: G, skill: string, tags: string[]) => sum(g.k.stats.checkModifiers(g.state, 'pc', { attr: 'charm', skill, tags }))
const SAKURA = ['place:sakuramachi']

describe('0km-W10 三、夜櫻的被動', () => {
  it('擁有就算：在櫻町表演與威嚇 +1（不用當成現在開的那一台）', () => {
    const g = rig([PLAIN, YOZ], [own('v1', 'vh_t_plain'), own('v2', 'vh_t_yoz2')], 'v1')
    expect(bonus(g, 'perform', SAKURA)).toBe(1)
    expect(bonus(g, 'intimidate', SAKURA)).toBe(1)
  })
  it('不在櫻町、別的基本功都沒有加成', () => {
    const g = rig([YOZ], [own('v1', 'vh_t_yoz2')], 'v1')
    expect(bonus(g, 'perform', ['place:hive'])).toBe(0)
    expect(bonus(g, 'perform', [])).toBe(0)
    expect(bonus(g, 'negotiate', SAKURA)).toBe(0)
    expect(bonus(g, 'seduce', SAKURA)).toBe(0)
  })
  it('沒有這台車、資料不見的車都沒有加成', () => {
    expect(bonus(rig([YOZ], []), 'perform', SAKURA)).toBe(0)
    expect(bonus(rig([PLAIN], [own('v1', 'vh_t_plain')], 'v1'), 'perform', SAKURA)).toBe(0)
    expect(bonus(rig([YOZ], [own('v1', 'vh_t_gone')], 'v1'), 'perform', SAKURA)).toBe(0)
  })
  it('打爛的也算（擁有就算，和 vehicle_owned 同一個讀法）；賣掉就沒有', () => {
    const g = rig([YOZ], [own('v1', 'vh_t_yoz2', { wrecked: true })], 'v1')
    expect(bonus(g, 'perform', SAKURA)).toBe(1)
  })
  it('新車與二手同一個 best：兩台都有也只加 1，不疊', () => {
    const g = rig([YOZ, YOZ_USED], [own('v1', 'vh_t_yoz2'), own('v2', 'vh_t_yoz_used')], 'v1')
    expect(bonus(g, 'perform', SAKURA)).toBe(1)
    expect(bonus(g, 'intimidate', SAKURA)).toBe(1)
  })
  it('來源算裝備、名字寫車名；被動的清單裡看得到', () => {
    const g = rig([YOZ], [own('v1', 'vh_t_yoz2')], 'v1')
    const entry = g.k.passives.of(g.state, 'pc').find((e) => e.owner === 'vehicles')
    expect(entry).toMatchObject({ source: 'gear', label: '夜櫻 II', amount: 1 })
  })
  it('只有主角算：夥伴沒有（載具是主角的車）', () => {
    const g = rig([YOZ], [own('v1', 'vh_t_yoz2')], 'v1')
    const other = Object.keys(g.state.actors).find((id) => id !== 'pc')
    if (other) expect(g.k.passives.of(g.state, other).filter((e) => e.owner === 'vehicles')).toEqual([])
  })
})
