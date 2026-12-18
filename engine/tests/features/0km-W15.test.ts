// 驗收測試：dev/work/0km-plan.md 3.29 節、5.1 W15（能力：合唱、共鳴機師）。不變式 3922～3925。
// 規格：0km-plan 3.29 與附錄 C；狀態 S41 chorus_focus（受到的傷害 +1，到偶像下一回合開始）；dev/adr/0127（共鳴機師：分擔）；SKILL_TREES 偶像「合唱」、機師「共鳴駕駛」。
// 合唱：曲目 net.on_link_hit（link.ts）：同步中的隊友命中敵人，偶像給他 chorus_focus；第一下還沒上身，所以第二個人起吃；不分檔（DATA-3 MA4 (b)：設計書的合唱已經改成「第二個人起傷害 +1」，協力那一半拿掉）。
// 共鳴機師：被動 net.mods hull_share 50（hull.ts）：構裝體被打穿時 hull.hit 的 overflow（溢出的感載）一半（無條件捨去）分給相鄰、站位號碼小的隊友。
//   ⚠ overflow 是核心 hull.hit 要多帶的欄位（soakHull：amount − 扣掉的）；核心已帶（soakHull），規則用手動發的 hull.hit 驗，另有一條走 run.damage 的整合。
// 內容都是測試自帶的假資料（技能照 tests/fixtures/skills；正式資料與夾具一致由 tests/data/M7-skill-net-data 釘住）；骰面用 fixDice 釘死。

import { describe, expect, it } from 'vitest'
import abilitiesJson from '../../data/rules/abilities.json'
import statusesJson from '../../data/rules/battle_statuses.json'
import type { BattleInput, BattleSetup, BattleUnit, ContentPack, Feature, GameState, Kernel } from '../../src'
import { BattleRun, clone, createKernel, performAction, readyFeatures, setupBattle } from '../../src'
import { abilitiesFeature } from '../../src/features/abilities'
import { featureTotal } from '../../src/features/abilities/mods'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { hackFeature } from '../../src/features/hack'
import { netcombatFeature } from '../../src/features/netcombat'
import { summonsFeature } from '../../src/features/summons'
import { fixDice, laceUnit, makeState, netAvatar, netWeapon } from '../../src/testkit'
import { NET_TREES, NET_TREES_B, netPack } from '../fixtures/skills'
import { TEST_STATUSES } from '../helpers/battle'

type Rec = Record<string, unknown>
const FORMAL = new Map((abilitiesJson as unknown as Rec[]).map((a) => [a.id as string, a]))
const CHORUS_STATUS = (statusesJson as unknown as Rec[]).find((s) => s.id === 'chorus_focus')!

const SKILLS = [
  { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' }, { id: 'brawl', name: '格鬥', attr: 'body', desc: '格鬥。' },
  { id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' }, { id: 'sync', name: '同步', attr: 'resolve', desc: '同步。' },
  { id: 'composure', name: '定力', attr: 'resolve', desc: '定力。' }, { id: 'seduce', name: '誘惑', attr: 'charm', desc: '誘惑。' },
  { id: 'negotiate', name: '交涉', attr: 'charm', desc: '交涉。' }, { id: 'perform', name: '表演', attr: 'charm', desc: '表演。' },
]
const RULES: ContentPack = { id: 'w15_rules', content: { skill: SKILLS, battle_status: [...TEST_STATUSES, CHORUS_STATUS] } } as unknown as ContentPack
const trees = (patch?: (net: Rec) => void) => {
  const idol = clone(NET_TREES_B.idol!)
  if (patch) patch(idol.abilities.find((x) => x.id === 'sk_idol_chorus')!.net as Rec)
  return [idol, NET_TREES.pilot!]
}
const pack = (patch?: (net: Rec) => void): ContentPack => netPack(trees(patch), 'w15') as unknown as ContentPack

const BASE: Feature[] = [combatFeature, deckFeature, netcombatFeature, hackFeature, summonsFeature, abilitiesFeature]
const NET = (o: Rec = {}) => ({ sync: 'standard', sync_max: 'full', broken: [] as string[], ...o })
const DECK = () => ({ grade: 2, firewall: 12, slots: [] as string[], constructs: [] as unknown[] })
const equip = (tiers: Record<string, number>, ...ids: string[]) => ({ abilities: { equipped: ids, tiers } })
const avatar = (i: number, tiers: Record<string, number>, ids: string[], o: Rec = {}) =>
  netAvatar(i, 1, { ap: { now: 20, max: 20, regen: 3 }, skills: { interface: 4, composure: 2, seduce: 2, negotiate: 2, perform: 2 }, ext: { ...equip(tiers, ...ids), net: NET(), deck: DECK() }, ...o } as never)
const mate = (i: number, o: Rec = {}) => avatar(i, {}, [], o)
/** 敵人：感敏 50（受到的感載 ×1，加起來好算）、防護 0、迴避 0、感載上限很高，不出手。 */
const lace = (o: Rec = {}) => laceUnit('minion', 1, { evade: 0, armor: 0, sensitivity: 50, load: { now: 0, max: 500 }, ap: { now: 0, max: 0, regen: 0 }, ext: { net: NET(), deck: DECK() }, ...o } as never)
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })
const setup = (allies: unknown[], foes: unknown[]): BattleSetup =>
  ({ mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: allies.map(raw), foes: foes.map(raw), field: { trace: 20 }, origin: { escapable: true } }) as BattleSetup

interface Arena {
  k: Kernel
  state: GameState
  battle: ReturnType<typeof setupBattle>['battle']
  run(dice?: number[]): BattleRun
  a(i: number): BattleUnit
  f(i: number): BattleUnit
}
function arena(s: BattleSetup, patch?: (net: Rec) => void): Arena {
  const k = createKernel([...BASE])
  k.content.loadPack(RULES)
  k.content.loadPack(pack(patch))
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
const FILL = Array(300).fill(3)
/** 做一個行動（骰面釘死，沒寫的用 3）。 */
function doAct(a: Arena, who: string, input: BattleInput, dice: number[] = []): void {
  const run = a.run([...dice, ...FILL])
  const u = run.unit(who)
  u.ap.now = u.ap.max
  performAction(run, u, a.k.battle.getAction(input.action)!, input.target ?? null, input)
  run.settle()
}
const setGear = (u: BattleUnit, gear: string): void => {
  u.tags = [...u.tags.filter((t) => !t.startsWith('sync:')), `sync:${gear}`]
  ;(u.ext.net as Rec).sync = gear
}
const I = (name: string): string => `sk_idol_${name}`
const LINK = `${I('cheer_on')}.link`
const FOCUS = 'chorus_focus'
const hasFocus = (u: BattleUnit) => u.statuses.find((s) => s.id === FOCUS)
const hit = (a: Arena, who: string, foe = 'f1', dice: number[] = [19], input: Rec = {}): void =>
  doAct(a, who, { action: 'net_attack', target: { unit: foe }, ...input } as BattleInput, dice)

// ===================================================================================================================
// 一、合唱
// ===================================================================================================================

describe('0km-W15：合唱（曲目 on_link_hit；S41 chorus_focus）', () => {
  /** 偶像 a1（偶像樹 3 階，裝應援與合唱）、隊友 a2、a3、a4、一個敵人；a1 接上 a2、a3、開著合唱，檔位 gear（預設標準：合唱不分檔）。 */
  function stage(gear = 'standard', o: { stance?: boolean; link?: string[]; foes?: unknown[]; mates?: unknown[]; patch?: (net: Rec) => void } = {}): Arena {
    const idol = avatar(1, { idol: 3 }, [I('cheer_on'), I('chorus')])
    const a = arena(setup([idol, ...(o.mates ?? [mate(2), mate(3), mate(4)])], o.foes ?? [lace()]), o.patch)
    for (const id of o.link ?? ['a2', 'a3']) doAct(a, 'a1', { action: LINK, pick: { [`link:${id}`]: true } })
    setGear(a.a(1), gear)
    if (o.stance !== false) doAct(a, 'a1', { action: I('chorus') })
    return a
  }

  it('資料：合唱是曲目（姿態），net 欄不再是 pending；on_link_hit 給 chorus_focus（不分檔）；use.net 是 1 點行動點；說明照設計書（第二個人起傷害 +1）', () => {
    const c = FORMAL.get(I('chorus'))!
    expect(c.kind).toBe('stance')
    expect(c.net).toEqual({ song: true, on_link_hit: { do: [{ op: 'status', status: 'chorus_focus' }] } })
    expect(c.text).toBe('合唱。內海：曲目。開著時，同步中的隊友打同一個敵人時，從第二個人起傷害 +1。')
    expect((c.use as Rec).net).toEqual({ ap: 1 })
    // S41：受到的傷害 +1，到偶像（給的人）下一回合開始
    expect(CHORUS_STATUS).toMatchObject({ mods: { damage_taken: 1 }, until: 'source_turn_start', turns: 1, kind: 'mark' })
  })

  it('第一個人不吃、之後的人吃：a2 命中時沒有加成，敵人身上多了 chorus_focus；a3 同樣的一擊傷害多 1 點', () => {
    const a = stage('standard')
    const f = a.f(1)
    expect(hasFocus(f)).toBeUndefined()
    hit(a, 'a2')
    const first = f.load!.now
    expect(first).toBeGreaterThan(0)
    const st = hasFocus(f)!
    expect(st).toBeDefined()
    expect(st.by).toBe('a1')
    // 到偶像（a1）下一回合開始
    expect(st.until).toMatchObject({ at: 'turn_start', of: 'a1' })
    hit(a, 'a3')
    const second = f.load!.now - first
    expect(second).toBe(first + 1)
    // 同樣的骰面、沒有合唱：a2、a3 打出來一樣多
    const b = stage('standard', { stance: false })
    hit(b, 'a2')
    const plain1 = b.f(1).load!.now
    hit(b, 'a3')
    expect(b.f(1).load!.now - plain1).toBe(plain1)
    expect(plain1).toBe(first)
    expect(hasFocus(b.f(1))).toBeUndefined()
  })

  it('不分檔：淺、標準、深、全檔都給；資料可以另外寫 when（sync_min：深檔以上）限制，不成立不做、成立才做', () => {
    for (const gear of ['shallow', 'standard', 'deep', 'full']) {
      const a = stage(gear)
      hit(a, 'a2')
      expect(hasFocus(a.f(1)), gear).toBeDefined()
    }
    const gated = (gear: string) => stage(gear, { patch: (n) => ((n.on_link_hit as Rec).when = { sync_min: 'deep' }) })
    const low = gated('standard')
    hit(low, 'a2')
    expect(hasFocus(low.f(1))).toBeUndefined()
    setGear(low.a(1), 'deep')
    hit(low, 'a2')
    expect(hasFocus(low.f(1))).toBeDefined()
    const full = gated('full')
    hit(full, 'a3')
    expect(hasFocus(full.f(1))).toBeDefined()
  })

  it('沒有命中不給：自然 1 失手（不給）；沒開著合唱、沒接上的隊友、偶像自己出手、對自己人都不給', () => {
    const miss = stage()
    hit(miss, 'a2', 'f1', [1])
    expect(hasFocus(miss.f(1))).toBeUndefined()
    expect(miss.f(1).load!.now).toBe(0)
    // 沒開著合唱
    const off = stage('deep', { stance: false })
    hit(off, 'a2')
    expect(hasFocus(off.f(1))).toBeUndefined()
    // 沒接上的隊友（a4）
    const unlinked = stage()
    hit(unlinked, 'a4')
    expect(hasFocus(unlinked.f(1))).toBeUndefined()
    // 偶像自己出手不算「同步中的隊友」
    const self = stage()
    hit(self, 'a1')
    expect(hasFocus(self.f(1))).toBeUndefined()
  })

  it('換一首歌就沒有了：曲目換成別首（開著別的姿態），隊友命中不再給', () => {
    const idol = avatar(1, { idol: 3 }, [I('cheer_on'), I('chorus'), I('march')])
    const a = arena(setup([idol, mate(2), mate(3)], [lace()]))
    doAct(a, 'a1', { action: LINK })
    doAct(a, 'a1', { action: I('chorus') })
    doAct(a, 'a1', { action: I('march') })
    expect(a.a(1).stance).toBe(I('march'))
    hit(a, 'a2')
    expect(hasFocus(a.f(1))).toBeUndefined()
  })

  it('每個被命中的敵人各給一份：兩個敵人各有自己的 chorus_focus；範圍的一擊被波及的敵人也算', () => {
    const area = { weapons: [netWeapon(30, 3, { area: { cells: 2 } })], wield: 0 }
    const a = stage('standard', { foes: [lace(), lace(), lace()], mates: [mate(2, area), mate(3), mate(4)] })
    hit(a, 'a2', 'f1', [19], { pick: { also: 2 } })
    expect(hasFocus(a.f(1))).toBeDefined()
    expect(hasFocus(a.f(2))).toBeDefined()
    expect(hasFocus(a.f(3))).toBeUndefined()
    // 兩個被命中的敵人同一顆骰：傷害一樣；被波及的那一擊不吃剛上身的加成（上身在整個一擊結算完之後）
    expect(a.f(2).load!.now).toBe(a.f(1).load!.now)
  })

  it('偶像倒下（退出）：他給的 chorus_focus 在他退出時一起拿掉（核心：source_turn_start 的狀態跟著給的人）', () => {
    const a = stage()
    hit(a, 'a2')
    expect(hasFocus(a.f(1))).toBeDefined()
    a.run().setOut(a.a(1), 'jacked_out')
    expect(hasFocus(a.f(1))).toBeUndefined()
  })

  it('格式：on_link_hit 只有姿態用、只收 when（sync_min、sync_max）與 do，do 的效果要查得到', () => {
    const load = (patch: (net: Rec) => void, kind?: string) => () => {
      const k = createKernel([...BASE])
      k.content.loadPack(RULES)
      const t = clone(NET_TREES_B.idol!)
      const c = t.abilities.find((x) => x.id === I('chorus'))!
      patch(c.net as Rec)
      if (kind) c.kind = kind
      k.content.loadPack(netPack([t], 'w15_bad') as unknown as ContentPack)
    }
    expect(load(() => undefined)).not.toThrow()
    expect(load((n) => (n.on_link_hit = { do: [{ op: 'status', status: 'chorus_focus' }] }))).not.toThrow()
    expect(load((n) => (n.on_link_hit = { do: [{ op: 'ghost' }] }))).toThrow(/on_link_hit\.do.*ghost/)
    expect(load((n) => (n.on_link_hit = { do: [] }))).toThrow(/on_link_hit\.do/)
    expect(load((n) => (n.on_link_hit = { when: { wield: 'smg' }, do: [{ op: 'status', status: 'chorus_focus' }] }))).toThrow(/on_link_hit\.when/)
    expect(load((n) => (n.on_link_hit = { when: { sync_min: 'deeper' }, do: [{ op: 'status', status: 'chorus_focus' }] }))).toThrow(/sync_min/)
    expect(load((n) => (n.on_link_hit = { extra: 1, do: [{ op: 'status', status: 'chorus_focus' }] }))).toThrow(/on_link_hit/)
    expect(load(() => undefined, 'passive')).toThrow(/on_link_hit 只有姿態/)
  })

  it('現實欄寫 on_link_hit 擋下（只有內海欄能寫）', () => {
    const k = createKernel([...BASE])
    k.content.loadPack(RULES)
    const t = clone(NET_TREES_B.idol!)
    const c = t.abilities.find((x) => x.id === I('chorus'))!
    c.meat = { on_link_hit: { do: [{ op: 'status', status: 'chorus_focus' }] } }
    expect(() => k.content.loadPack(netPack([t], 'w15_meat') as unknown as ContentPack)).toThrow(/on_link_hit.*內海/)
  })
})

// ===================================================================================================================
// 二、共鳴機師
// ===================================================================================================================

describe('0km-W15：共鳴機師（被動 hull_share：構裝體被打穿，溢出的感載一半分給相鄰隊友；使用者 2026-12-18：分擔）', () => {
  const P = 'sk_pilot_resonant_pilot'
  /** 四人隊，機師在第 2 格（相鄰是第 1、3 格）；構裝體耐久 10、感載類。 */
  function team(opts: { ids?: string[]; sensitivity?: number; mates?: Rec[] } = {}): Arena {
    const pilot = avatar(2, { pilot: 4 }, opts.ids ?? [P])
    const [m1, m3, m4] = opts.mates ?? [mate(1), mate(3), mate(4)]
    return arena(setup([m1, pilot, m3!, m4!], [lace()]))
  }
  const mount = (a: Arena, u: BattleUnit, track: 'load' | 'hp' = 'load'): void => {
    a.run().mountHull(u, { id: 'body_x', name: '測試構裝體', hp: { now: 10, max: 10 }, armor: 0, backlash: 0.2, ap: 2, turns: 3, track, owner: 'netcombat', weapons: [netWeapon(5, 2)], ext: { body: 'body_x' } })
  }
  /** 手動發一筆 hull.hit（核心帶 overflow 之前的替身）：amount 是機體實際扣掉的、overflow 是溢出的。 */
  const hullHit = (a: Arena, u: BattleUnit, overflow: unknown, amount = 10): void => {
    a.k.battle.emit('hull.hit', { run: a.run(), unit: u, amount, type: 'neural', crit: false, ...(overflow === undefined ? {} : { overflow }) } as never)
  }
  const loadOf = (a: Arena, i: number): number => a.a(i).load!.now

  it('資料：共鳴機師的內海欄不再是 pending，是修正 hull_share 50；現實欄（副駕）不動', () => {
    const r = FORMAL.get(P)!
    expect(r.net).toEqual({ mods: [{ kind: 'hull_share', value: 50 }] })
    expect(r.meat).toEqual({ tags: ['copilot_link'] })
  })

  it('裝著共鳴機師、在內海：問 hull_share 是 50；沒裝是 0', () => {
    const a = team()
    const b = team({ ids: [] })
    expect(featureTotal(a.run(), a.a(2), 'hull_share')).toBe(50)
    expect(featureTotal(b.run(), b.a(2), 'hull_share')).toBe(0)
  })

  it('溢出 9 點：一半無條件捨去 = 4 點，給相鄰的第 1 格隊友（站位號碼小的）；準確的感載，不乘對方的敏感度', () => {
    const a = team({ mates: [mate(1, { sensitivity: 100 }), mate(3), mate(4)] })
    mount(a, a.a(2))
    hullHit(a, a.a(2), 9)
    expect(a.a(1).slot).toBeLessThan(a.a(3).slot)
    expect(a.a(2).slot - a.a(1).slot).toBe(1)
    expect(loadOf(a, 1)).toBe(4)
    expect(loadOf(a, 3)).toBe(0)
    expect(loadOf(a, 4)).toBe(0)
    // 機師自己：沒有因為分擔多加或少加（手動發的 hull.hit 不經過核心的回灌）
    expect(loadOf(a, 2)).toBe(0)
  })

  it('相鄰的第 1 格沒有橋（沒有感載）：換第 3 格；兩邊都沒有、或沒有人：溢出丟掉，記一拍', () => {
    const noBridge = mate(1)
    delete (noBridge as Rec).load
    const a = team({ mates: [noBridge as Rec, mate(3), mate(4)] })
    mount(a, a.a(2))
    hullHit(a, a.a(2), 8)
    expect(loadOf(a, 3)).toBe(4)

    const nobody = arena(setup([avatar(2, { pilot: 4 }, [P]), mate(3), mate(4)], [lace()]))
    nobody.a(1).slot = 1
    mount(nobody, nobody.a(1))
    // 第 1 格的相鄰是第 2 格（隊友）：移走他們，沒有相鄰的人
    nobody.a(2).slot = 3
    nobody.a(3).slot = 4
    const run = nobody.run()
    nobody.k.battle.emit('hull.hit', { run, unit: nobody.a(1), amount: 10, type: 'neural', crit: false, overflow: 8 } as never)
    expect(nobody.a(2).load!.now).toBe(0)
    expect(nobody.a(3).load!.now).toBe(0)
    expect(run.beats.some((b) => b.data?.lost === true)).toBe(true)
  })

  it('沒有溢出（沒帶、0、負數、不是整數）、溢出只有 1 點（一半捨去是 0）：不分', () => {
    for (const overflow of [undefined, 0, -3, 2.5, '9', 1]) {
      const a = team()
      mount(a, a.a(2))
      hullHit(a, a.a(2), overflow)
      expect([loadOf(a, 1), loadOf(a, 3), loadOf(a, 4)], String(overflow)).toEqual([0, 0, 0])
    }
  })

  it('沒裝共鳴機師、機體不是感載類（現實的機甲）：不分', () => {
    const a = team({ ids: [] })
    mount(a, a.a(2))
    hullHit(a, a.a(2), 9)
    expect(loadOf(a, 1)).toBe(0)
    const b = team()
    mount(b, b.a(2), 'hp')
    hullHit(b, b.a(2), 9)
    expect(loadOf(b, 1)).toBe(0)
  })

  it('分過去的感載讓隊友過載時照常過載（隊友的感載上限照舊）', () => {
    const a = team({ mates: [mate(1, { load: { now: 0, max: 5 } }), mate(3), mate(4)] })
    mount(a, a.a(2))
    hullHit(a, a.a(2), 12)
    expect(a.a(1).layers).toBeGreaterThan(0)
  })

  it('整合：核心的 hull.hit 帶 overflow（run.damage 打穿構裝體），一半捨去分給相鄰隊友', () => {
    const a = team()
    mount(a, a.a(2))
    a.a(2).hull!.hp.now = 4
    const run = a.run()
    run.damage(a.a(2), 9, 'neural')
    const beat = run.beats.find((b) => b.tag === 'skill' && typeof b.data?.overflow === 'number')
    expect(beat).toBeDefined()
    const overflow = beat!.data!.overflow as number
    expect(overflow).toBeGreaterThan(0)
    expect(loadOf(a, 1)).toBe(Math.floor(overflow / 2))
    expect(loadOf(a, 3)).toBe(0)
  })
})

// ===================================================================================================================
// 三、其餘五個能力維持 pending
// ===================================================================================================================

describe('0km-W15：讀人、偽裝、好演員、千面、聚光（導流的入場券）維持 pending，等另開的設計', () => {
  const PENDING_LEFT: Array<[string, Array<'meat' | 'net' | 'opinion'>]> = [
    ['sk_socialite_read_people', ['meat', 'opinion']],
    ['sk_socialite_disguise', ['net']],
    ['sk_socialite_good_actor', ['meat']],
    ['sk_socialite_everyone', ['net']],
    ['sk_streamer_spotlight', ['net']],
  ]
  it.each(PENDING_LEFT)('%s：%j 欄是 pending（內海欄留著原文）', (id, cols) => {
    for (const col of cols) {
      const c = FORMAL.get(id)![col] as Rec
      expect(c.pending, `${id}.${col}`).toBe(true)
      if (col === 'net') expect(String(c.text ?? '').length, `${id}.net.text`).toBeGreaterThan(6)
    }
  })

  it('整份正式資料裡 net 欄還是 pending 的就是三個：偽裝、千面、聚光（合唱與共鳴機師已經寫上）', () => {
    const left = [...FORMAL.values()].filter((a) => (a.net as Rec | null)?.pending === true).map((a) => a.id).sort()
    expect(left).toEqual(['sk_socialite_disguise', 'sk_socialite_everyone', 'sk_streamer_spotlight'])
  })
})
