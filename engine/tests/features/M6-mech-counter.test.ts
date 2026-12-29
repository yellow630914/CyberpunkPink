// M6-mech-counter：對付機甲的路（dev/work/M6-mech-counter.md；ENEMIES 11.2、11.4 節；COMBAT_SYSTEM 9.3「對付機甲」、9.4 節「部位」的同步鏈路一列；NETRUNNING 第 2 節；dev/adr/0021 第二節「反制」、W5、W8、W11、W12）。
// 三支快駭（駭鏈路 mech_link、鎖槍 mech_lock_gun、推檔 mech_push）、mech 讀狀態（鏈路干擾、鎖槍、推檔）、橋權（origin.ext.links）、外接鏈路的免疫。
// 內容用測試自帶的最小假資料（骨架、機甲武器、兵種、假的 commission 內容種類）；快駭與戰鬥狀態用 hack 匯出的預設（DEFAULT_MECH_QUICKHACKS、DEFAULT_MECH_STATUSES）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { BattleInput, BattleRun, BattleTarget, BattleUnit, ContentPack } from '../../src'
import { BattleBlocked, aiStep, battleAct, battleOptions, beginTurn, hullBlock, performAction, pickProblems, startRound } from '../../src'
import { advance } from '../../src/core/battle/turn'
import { combatFeature } from '../../src/features/combat'
import { enemiesFeature } from '../../src/features/enemies'
import { DEFAULT_MECH_QUICKHACKS, DEFAULT_MECH_STATUSES, MECH_REASON, hackFeature } from '../../src/features/hack'
import { mechPicks } from '../../src/features/hack/mech'
import { JAM_REASON, STAND_DOWN_KEY, isJammed, mechFeature } from '../../src/features/mech'
import { gearBlocks, gearOf } from '../../src/features/mech/model'
import { readyFeatures } from '../../src'
import type { Feature } from '../../src'
import { TEST_COMBAT, makeBattleGame, playOut } from '../../src/testkit'
import type { Arena } from '../helpers/battle'
import { TEST_STATUSES, arena, duel, foe, one, raw } from '../helpers/battle'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const SKILLS = [['firearms', 'reflex'], ['brawl', 'body'], ['composure', 'resolve'], ['piloting', 'reflex'], ['mechanics', 'tech'], ['sync', 'resolve'], ['interface', 'intellect']].map(([id, attr]) => ({ id: id!, name: id!, attr: attr!, desc: `${id}。` }))
const WEAPON_CLASSES = [
  { id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' },
  { id: 'lmg', name: '輕機槍', dice: 4, type: 'physical', range: [3, 6], mag: 3, cover_mult: 1, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' },
  { id: 'blade', name: '刃臂', dice: 4, type: 'physical', range: [1, 1], cover_mult: 0, pierce: 2, traits: ['melee'], attr: 'body', skill: 'brawl' },
]
const weapon = (id: string, name: string, o: Rec): Rec => ({ id, name, class: 'lmg', grade: 3, dice: 4, type: 'physical', range: [3, 6], cover_mult: 1, ...o })
const MECH_WEAPONS = [
  weapon('mw_blade', '刃臂', { class: 'melee', range: [1, 1], cover_mult: 0, traits: ['melee'] }),
  weapon('mw_smg', '衝鋒機砲', { class: 'smg', dice: 3, range: [1, 5], mag: 3, cover_mult: 0.5 }),
  weapon('mw_smart_rifle', '智慧步槍', { class: 'rifle', range: [1, 7], mag: 3, cover_mult: 0.5, traits: ['lockable'] }),
  weapon('mw_flying_sword', '飛劍', { class: 'smg', grade: 4, dice: 3, range: [1, 5], mag: 2, cover_mult: 0, traits: ['lockable'] }),
]
const frame = (id: string, name: string, o: Rec): Rec => ({ id, name, grade: 4, durability: 55, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [3, 2, 2], backlash: [10, 20, 30, 50], stock: ['mw_blade', 'mw_smg'], ...o })
const FRAMES = [
  frame('mf_std_4', '標準機', {}),
  frame('mf_sword_4', '御劍', { brand: 'kunlun', stock: ['mw_smart_rifle', 'mw_flying_sword', 'mw_blade'], traits: ['spirit'] }),
  frame('mf_paladin_4', '聖騎士', { brand: 'blackspring', backlash: [10, 10, null, null], stock: ['mw_blade'], traits: ['external_link'] }),
  frame('mf_mustang_4', '野馬', { brand: 'starbelle', backlash: [5, 15, 25, null], sync_cap: 'pilot-1', stock: ['mw_smg'], traits: [{ unhackable_frame: true }] }),
  frame('mf_nofull_4', '無全檔機', { backlash: [10, 20, 30, null] }),
  frame('mf_pilot_3', '低階機', { grade: 3, stock: ['mw_blade'] }),
  frame('mf_res_4', '共鳴機', { traits: ['resonance'] }),
]
const foeData = (id: string, rank: string, more: Rec = {}): Rec & { id: string } => ({
  id, name: `測試${id}`, desc: '測試用的敵人。', faction: 'hizakura', rank, grades: [1, 5], kind: 'human',
  position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'lethal', weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0.3 }, ...more,
})
const mechFoe = (id: string, rank: string, frameId: string, more: Rec = {}): Rec & { id: string } => foeData(id, rank, { kind: 'mech', mech: { frame: frameId }, ...more })
const ENEMIES = [
  foeData('en_grunt', 'minion'),
  mechFoe('en_valk', 'elite', 'mf_std_4'),
  mechFoe('en_sword', 'elite', 'mf_sword_4'),
  mechFoe('en_paladin', 'boss', 'mf_paladin_4'),
  mechFoe('en_mustang', 'elite', 'mf_mustang_4'),
  mechFoe('en_nofull', 'elite', 'mf_nofull_4'),
  mechFoe('en_res', 'elite', 'mf_res_4'),
  mechFoe('en_contract', 'elite', 'mf_std_4', { traits: ['contract'] }),
  foeData('en_wreck', 'elite', { kind: 'mech', hull: { id: 'hull_wreck', name: '戰姬殘骸', hp: { now: 50, max: 50 }, armor: 5, backlash: 0 }, weapons: [{ class: 'lmg' }, { class: 'blade' }] }),
]
/** 一支普通的神經類快駭（拿掉 mech 之後「其餘快駭照常」）。 */
const NOISE = { id: 'qh_noise', name: '白噪', desc: '神經：1d6 感載。', class: 'neural', grades: [1, 2, 3, 4], ram: 2, ap: 1, target: 'foe', do: [{ op: 'load', amount: 4, type: 'neural' }] }
const COMMISSION = {
  id: 'cm_t', name: '測試委託', links: {
    stand: { type: 'ease', name: '改了橋權', [STAND_DOWN_KEY]: true },
    plain: { type: 'ease', name: '只是普通的連動' },
  },
}

const PACK: ContentPack = {
  id: 'mech_counter_test',
  content: {
    skill: SKILLS, weapon_class: WEAPON_CLASSES, faction: [{ id: 'hizakura', name: '緋櫻重工', short: '緋櫻', class: 'corp' }],
    battle_status: [...TEST_STATUSES, ...DEFAULT_MECH_STATUSES],
    mech_weapon: MECH_WEAPONS, mech_frame: FRAMES, enemy: ENEMIES,
    quickhack: [...DEFAULT_MECH_QUICKHACKS, NOISE],
  } as unknown as ContentPack['content'],
}
const packWith = (content: Rec): ContentPack => ({ ...PACK, content: { ...PACK.content, ...content } as unknown as ContentPack['content'] })

const FEATURES = [combatFeature, enemiesFeature, mechFeature, hackFeature]

// ---- 場地 ----

const SLOTS = ['mech_link', 'mech_lock_gun', 'mech_push', 'qh_noise']
/** 潛網者（我方）：有 quickhack 標籤、甲板 IV、主控 4 階、智識 14（+2）、介面 3；RAM、行動點很多。 */
const HACKER = {
  tags: ['quickhack'], attrs: { body: 10, reflex: 15, tech: 10, intellect: 14, resolve: 12, charm: 10 }, skills: { interface: 3, firearms: 2, composure: 1, piloting: 3, sync: 3 },
  ap: { now: 12, max: 12, regen: 3 }, pools: { ram: { now: 60, max: 60, regen: 2 } },
  ext: { deck: { grade: 4, firewall: 12, slots: SLOTS }, abilities: { equipped: [], tiers: { netrunner: 4 } } },
}
const hacker = (o: Rec = {}, i = 1) => one({ ...HACKER, ...o } as never, i)
/** 樹階與甲板都是這一級的潛網者（推檔 III 起推兩檔，I～II 推一檔）。 */
const hackerAt = (grade: number) => hacker({ ext: { ...HACKER.ext, deck: { grade, firewall: 12, slots: SLOTS }, abilities: { equipped: [], tiers: { netrunner: grade } } } })
/** 敵方的潛網者（打我方的機甲用）。 */
const foeHacker = () => foe('elite', { ...HACKER, control: 'ai' } as never)
const ally = (i: number, o: Rec = {}) => one({ weapon: 'pistol', hp: { now: 400, max: 400 }, ...o } as never, i)

const open = { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }
interface WorldOpts { allies?: unknown[]; origin?: Rec; pack?: ContentPack; features?: typeof FEATURES; defineCommission?: boolean }
/** 我方（預設：一個潛網者、一個靶子）對給的敵人（兵種 id 或原始單位）。 */
function world(foes: Array<string | unknown>, o: WorldOpts = {}): Arena {
  const setup = duel(o.allies ?? [hacker(), ally(2)], [], open, { grade: 4, origin: { escapable: true, place: '測試用的整備場', ...(o.origin ? { ext: o.origin } : {}) } } as never)
  setup.foes = foes.map((f) => (typeof f === 'string' ? { from: 'enemy', id: f } : raw(f))) as never
  return arena(setup, o.features ?? FEATURES, (k) => {
    if (o.defineCommission) k.content.defineKind({ kind: 'commission', owner: 'test', validate: () => [] })
    k.content.loadPack(o.pack ?? PACK)
    readyFeatures(k)
  })
}

const def = (a: Arena, id: string) => a.k.battle.getAction(id)!
const dice = (...v: number[]) => [...v, ...Array(150).fill(1)]
const U = (id: string): BattleTarget => ({ unit: id })
/** 讓這個人行動點夠、輪到他（反應、「這一回合」看輪到誰）。 */
const rich = (u: BattleUnit, ap = 12) => { u.ap.now = u.ap.max = ap; u.uses['turn:ai_moved'] = 1 }
const myTurn = (a: Arena, id: string): void => { a.battle.turn = a.battle.order.indexOf(id) }
/** 啟動這個人的機甲（照一般的規則：花行動點、發 action.done）。 */
function startMech(a: Arena, u: BattleUnit): void {
  rich(u)
  performAction(a.run(), u, def(a, 'mech.activate'), null, { action: 'mech.activate' })
}
/** 讓一個人做一個行動（骰面釘死）。 */
function cast(a: Arena, user: string, action: string, target: BattleTarget | null, o: { d?: number[]; pick?: Rec } = {}): BattleRun {
  const run = a.run(o.d ?? dice(15, 4))
  const input: BattleInput = { action, ...(target ? { target } : {}), ...(o.pick ? { pick: o.pick } : {}) }
  performAction(run, run.unit(user), def(a, action), target, input)
  return run
}
/** 玩家照規矩下一步（battleAct：在複本上做，擋下就整步退回）；回傳有沒有被擋下的原因。 */
function tryAct(a: Arena, id: string, input: BattleInput): string[] {
  myTurn(a, id)
  a.battle.units[id]!.control = 'player'
  try {
    battleAct(a.k, { ...a.state, battle: a.battle }, input)
    return []
  } catch (e) {
    if (e instanceof BattleBlocked) return e.reasons
    throw e
  }
}
const targetBlocks = (a: Arena, action: string, id: string, user = 'a1'): string[] => {
  const run = a.run()
  return def(a, action).targets!(run, run.unit(user)).find((t) => 'unit' in t.target && t.target.unit === id)?.blocks ?? ['不在目標清單上']
}
const textOf = (run: BattleRun) => run.beats.map((b) => b.text).join('\n')
const statusIds = (u: BattleUnit) => u.statuses.map((s) => s.id)
const nextRound = (a: Arena): BattleRun => {
  a.battle.round += 1
  const run = a.run()
  startRound(run)
  return run
}
/** 輪到（結束）這個人的回合：用核心的 advance 走過他的回合結束與下一個人的回合開始。 */
function endTurnOf(a: Arena, id: string): void {
  myTurn(a, id)
  advance(a.run())
}
/** 核心的 ai.step 掛點：回傳這一步有沒有人做了事。 */
const step = (a: Arena, u: BattleUnit): boolean => a.k.battle.emit('ai.step', { run: a.run(), unit: u })

// ===================================================================================================================

describe('預設資料與格式（三支快駭、四個戰鬥狀態）', () => {
  it('三支快駭是合格的快駭資料：class control、不用標記與橋、mech_firewall 15、對象是 foe；格式寫壞的有訊息', () => {
    const a = world(['en_valk'])
    expect(a.k.content.validate('quickhack', DEFAULT_MECH_QUICKHACKS)).toEqual([])
    expect(DEFAULT_MECH_QUICKHACKS.map((e) => e.id)).toEqual(['mech_link', 'mech_lock_gun', 'mech_push'])
    for (const e of DEFAULT_MECH_QUICKHACKS) expect(e).toMatchObject({ class: 'control', target: 'foe', mech_firewall: 15, needs: { bridged: false, marked: false } })
    const bad = (o: Rec) => a.k.content.validate('quickhack', [{ ...DEFAULT_MECH_QUICKHACKS[0]!, ...o }]).join()
    expect(bad({ mech_firewall: 99 })).toMatch(/mech_firewall/)
    expect(bad({ mech_firewall: 1.5 })).toMatch(/mech_firewall/)
    expect(bad({ target: 'ally', needs: undefined })).toMatch(/target 是 foe/)
    expect(bad({ do: [{ op: 'hack.mech_link', amount: 'abc' }] })).toBeTruthy()
    expect(bad({ do: [{ op: 'hack.mech_push', steps: 1, speed: 3 }] })).toMatch(/speed/)
    // 四個狀態有名字、有說明
    expect(a.k.content.validate('battle_status', DEFAULT_MECH_STATUSES)).toEqual([])
    expect(DEFAULT_MECH_STATUSES.map((s) => s.id)).toEqual(['mech_link_jam', 'mech_gun_lock', 'mech_gear_push', 'link_down'])
  })

  it('三支快駭是圓環上的行動：只在現實戰場、group skill、圖示 hack；程式用到的狀態規則表沒有就整批載不進來', () => {
    const a = world(['en_valk'])
    for (const id of ['hack.mech_link', 'hack.mech_lock_gun', 'hack.mech_push']) expect(def(a, id)).toMatchObject({ group: 'skill', icon: 'hack', modes: ['meat'], owner: 'hack' })
    expect(def(a, 'hack.qh_noise').modes).toEqual(['meat', 'net'])
    const noStatus = (ids: string[]) => () => world(['en_valk'], { pack: packWith({ battle_status: [...TEST_STATUSES, ...DEFAULT_MECH_STATUSES.filter((s) => !ids.includes(s.id))] }) })
    expect(noStatus([])).not.toThrow()
    expect(noStatus(['mech_link_jam'])).toThrow(/mech_link_jam/)
    expect(noStatus(['link_down'])).toThrow(/link_down/)
    expect(noStatus(['mech_gun_lock'])).toThrow(/mech_gun_lock/)
    expect(noStatus(['mech_gear_push'])).toThrow(/mech_gear_push/)
  })
})

// ===================================================================================================================

describe('駭鏈路：灰掉的原因與檢定', () => {
  it('目標沒有開著的機甲（一般敵人、機甲還沒啟動的機師）：三支快駭都灰掉，原因是「目標沒有開著的機甲。」', () => {
    const a = world(['en_grunt', 'en_valk'])
    for (const id of ['hack.mech_link', 'hack.mech_lock_gun', 'hack.mech_push']) {
      expect(targetBlocks(a, id, 'f1')).toEqual([MECH_REASON.noMech])
      expect(targetBlocks(a, id, 'f2')).toEqual([MECH_REASON.noMech])
    }
    expect(MECH_REASON.noMech).toBe('目標沒有開著的機甲。')
    startMech(a, a.foe(2))
    expect(targetBlocks(a, 'hack.mech_link', 'f2')).toEqual([])
    expect(targetBlocks(a, 'hack.mech_push', 'f2')).toEqual([])
    // 一般敵人照舊灰
    expect(targetBlocks(a, 'hack.mech_link', 'f1')).toEqual([MECH_REASON.noMech])
    // 硬做也擋下，行動點與 RAM 不動
    expect(tryAct(a, 'a1', { action: 'hack.mech_link', target: U('f1'), pick: { mode: 'control' } })).toEqual([MECH_REASON.noMech])
    expect([a.ally(1).ap.now, a.ally(1).pools.ram!.now]).toEqual([12, 60])
    expect(() => cast(a, 'a1', 'hack.mech_link', U('f1'), { pick: { mode: 'control' } })).toThrow(BattleBlocked)
  })

  it('檢定 DC ＝ 15 ＋ 機體的級（不吃對精英、首領的加成）；沒過：RAM 照扣、沒有效果', () => {
    const a = world(['en_valk', 'en_paladin'])
    startMech(a, a.foe(1))
    expect(a.foe(1).rank).toBe('elite')
    const ok = cast(a, 'a1', 'hack.mech_link', U('f1'), { pick: { mode: 'control' } })
    const roll = ok.beats.find((b) => b.roll)!.roll!
    expect(roll.dc).toBe(19)
    expect(statusIds(a.foe(1))).toContain('mech_link_jam')
    // 機體的級 V 的話是 20（機體上記的 grade）
    const b = world(['en_valk'])
    startMech(b, b.foe(1))
    b.run().patchHull(b.foe(1), { ext: { grade: 5 } })
    const r5 = cast(b, 'a1', 'hack.mech_link', U('f1'), { pick: { mode: 'control' } })
    expect(r5.beats.find((x) => x.roll)!.roll!.dc).toBe(20)
    // 沒過：d20 擲 1
    const c = world(['en_valk'])
    startMech(c, c.foe(1))
    const ram0 = c.ally(1).pools.ram!.now
    const miss = cast(c, 'a1', 'hack.mech_link', U('f1'), { pick: { mode: 'control' }, d: dice(1) })
    expect(statusIds(c.foe(1))).not.toContain('mech_link_jam')
    expect(c.ally(1).pools.ram!.now).toBe(ram0 - 3)
    expect(textOf(miss)).toMatch(/沒有效果/)
  })

  it('沒有選模式、選了不存在的模式：擋下，說「要選神經類或控制類。」', () => {
    const a = world(['en_valk'])
    startMech(a, a.foe(1))
    expect(() => cast(a, 'a1', 'hack.mech_link', U('f1'))).toThrow(/要選神經類或控制類/)
    expect(() => cast(a, 'a1', 'hack.mech_link', U('f1'), { pick: { mode: 'ice' } })).toThrow(/要選神經類或控制類/)
  })
})

// ===================================================================================================================

describe('駭鏈路：神經類打機師的感載（機體不動）', () => {
  it('感載直接加在機師身上（和一般的 load 效果同一個數字）、機體的耐久不動、不經過回灌；沒過檢定就沒有感載', () => {
    const a = world(['en_valk'], { allies: [hackerAt(2), ally(2)] })
    const v = a.foe(1)
    startMech(a, v)
    const hull0 = v.hull!.hp.now
    const load0 = v.load!.now
    const run = cast(a, 'a1', 'hack.mech_link', U('f1'), { pick: { mode: 'neural' }, d: dice(15, 4) })
    // 對照：同一個人吃同一筆 4 點神經感載
    const ref = world(['en_valk'])
    startMech(ref, ref.foe(1))
    ref.run().effects([{ op: 'load', amount: 4, type: 'neural' }], { user: ref.ally(1), target: U('f1'), source: { kind: 'hack', id: 'mech_link', name: '駭鏈路' } })
    expect(v.load!.now).toBeGreaterThan(load0)
    expect(v.load!.now).toBe(ref.foe(1).load!.now)
    expect(v.hull!.hp.now).toBe(hull0)
    expect(v.hp!.now).toBe(v.hp!.max)
    expect(statusIds(v)).not.toContain('mech_link_jam')
    expect(textOf(run)).toMatch(/沿著同步鏈路打進/)
    const b = world(['en_valk'], { allies: [hackerAt(2), ally(2)] })
    startMech(b, b.foe(1))
    cast(b, 'a1', 'hack.mech_link', U('f1'), { pick: { mode: 'neural' }, d: dice(1) })
    expect(b.foe(1).load!.now).toBe(0)
  })

  it('神經類的數字照等級：I 1d6、III 2d6、IV 2d6＋2（程式的 by_grade）', () => {
    const run = (tier: number, deckGrade: number) => {
      const a = world(['en_valk'], { allies: [hacker({ ext: { ...HACKER.ext, deck: { grade: deckGrade, firewall: 12, slots: SLOTS }, abilities: { equipped: [], tiers: { netrunner: tier } } } }), ally(2)] })
      startMech(a, a.foe(1))
      const before = a.foe(1).load!.now
      cast(a, 'a1', 'hack.mech_link', U('f1'), { pick: { mode: 'neural' }, d: dice(15, 6, 6, 6) })
      return a.foe(1).load!.now - before
    }
    // 骰面全 6：I 級 6、III 級 12、IV 級 14；感載吃敵人的倍率（四捨五入），所以只看大小順序
    const [i, iii, iv] = [run(1, 4), run(3, 4), run(4, 4)]
    expect(i).toBeGreaterThan(0)
    expect(iii).toBeGreaterThan(i)
    expect(iv).toBeGreaterThanOrEqual(iii)
  })
})

// ===================================================================================================================

describe('駭鏈路：控制類（鏈路干擾，到他的下一輪結束不能換檔）', () => {
  it('敵方機甲：狀態放上去，AI 不換檔（耐久低於一半本來會換深）；狀態到期之後換', () => {
    const a = world(['en_valk'])
    const v = a.foe(1)
    startMech(a, v)
    // 耐久低於一半：AI 想換深檔
    v.hull!.hp.now = 10
    cast(a, 'a1', 'hack.mech_link', U('f1'), { pick: { mode: 'control' } })
    expect(isJammed(v)).toBe(true)
    expect(gearBlocks(a.run(), v, 'deep')).toEqual([JAM_REASON])
    rich(v)
    expect(step(a, v)).toBe(false)
    expect(gearOf(v)).toBe('standard')
    // 他的回合結束：狀態拿掉，下一個回合 AI 換深檔
    endTurnOf(a, 'f1')
    expect(isJammed(v)).toBe(false)
    rich(v)
    expect(step(a, v)).toBe(true)
    expect(gearOf(v)).toBe('deep')
  })

  it('我方機甲被敵方潛網者駭：mech.shift 灰掉（原因「同步鏈路被干擾，這一輪不能換檔。」）、每一檔的選項也灰掉、硬換擋下；換不了的時候別的行動照常', () => {
    const pilot = ally(1, { skills: { firearms: 2, piloting: 3, sync: 3 }, ext: { mech_ready: { frame: 'mf_std_4', grade: 4, sync: 4, source: 'own' } } })
    const a = world([foeHacker()], { allies: [pilot, ally(2)] })
    const p = a.ally(1)
    startMech(a, p)
    expect(def(a, 'mech.shift').blocks!(a.run(), p)).toEqual([])
    cast(a, 'f1', 'hack.mech_link', U('a1'), { pick: { mode: 'control' } })
    expect(isJammed(p)).toBe(true)
    expect(def(a, 'mech.shift').blocks!(a.run(), p)).toEqual([JAM_REASON])
    const picks = def(a, 'mech.shift').picks!(a.run(), p)
    expect(picks[0]!.options.every((o) => o.blocks.length > 0 && o.blocks[0] === JAM_REASON || o.value === 'standard')).toBe(true)
    expect(picks[0]!.options.find((o) => o.value === 'deep')!.blocks).toEqual([JAM_REASON])
    expect(() => performAction(a.run(), p, def(a, 'mech.shift'), null, { action: 'mech.shift', pick: { gear: 'deep' } })).toThrow(/同步鏈路被干擾/)
    expect(gearOf(p)).toBe('standard')
    // 畫面的選項也是灰的
    myTurn(a, 'a1')
    p.control = 'player'
    const opt = battleOptions(a.k, { ...a.state, battle: a.battle })!.actions.find((x) => x.id === 'mech.shift')!
    expect(opt.blocks).toContain(JAM_REASON)
    // 他自己的回合結束之後解開
    endTurnOf(a, 'a1')
    expect(isJammed(p)).toBe(false)
    expect(def(a, 'mech.shift').blocks!(a.run(), p)).toEqual([])
    performAction(a.run(), p, def(a, 'mech.shift'), null, { action: 'mech.shift', pick: { gear: 'deep' } })
    expect(gearOf(p)).toBe('deep')
  })

  it('干擾中每一檔的 gearBlocks 都回傳同一句原因（AI 換檔、共鳴跟著換都先問它）', () => {
    const a = world(['en_valk'])
    const v = a.foe(1)
    startMech(a, v)
    cast(a, 'a1', 'hack.mech_link', U('f1'), { pick: { mode: 'control' } })
    expect(gearBlocks(a.run(), v, 'full')).toEqual([JAM_REASON])
    expect(gearBlocks(a.run(), v, 'shallow')).toEqual([JAM_REASON])
  })
})

// ===================================================================================================================

describe('駭鏈路：共鳴的同伴被干擾時不跟著換檔', () => {
  it('兩台帶共鳴：一台換檔、另一台跟著換；被干擾的那一台不跟（也不被算成這一輪的換檔）', () => {
    const a = world(['en_res', 'en_res'])
    const [x, y] = [a.foe(1), a.foe(2)]
    startMech(a, x)
    startMech(a, y)
    cast(a, 'a1', 'hack.mech_link', U('f2'), { pick: { mode: 'control' } })
    expect(isJammed(y)).toBe(true)
    performAction(a.run(), x, def(a, 'mech.shift'), null, { action: 'mech.shift', pick: { gear: 'deep' } })
    expect(gearOf(x)).toBe('deep')
    expect(gearOf(y)).toBe('standard')
    // 沒被干擾的另一邊：照樣跟著換
    const b = world(['en_res', 'en_res'])
    startMech(b, b.foe(1))
    startMech(b, b.foe(2))
    performAction(b.run(), b.foe(1), def(b, 'mech.shift'), null, { action: 'mech.shift', pick: { gear: 'deep' } })
    expect(gearOf(b.foe(2))).toBe('deep')
  })
})

// ===================================================================================================================

describe('駭鏈路：殘骸（W8）', () => {
  it('對殘骸用控制類成功：狀態 link_down，殘骸馬上停下（out: disabled）；神經類打不到（沒有機師）', () => {
    const a = world(['en_wreck', 'en_valk'])
    const w = a.foe(1)
    expect(w.hull).toBeDefined()
    expect(targetBlocks(a, 'hack.mech_link', 'f1')).toEqual([])
    // 神經版灰掉
    const mode = def(a, 'hack.mech_link').picks!(a.run(), a.ally(1))[0]!
    expect(pickProblems([mode], U('f1'), { mode: 'neural' })).toEqual([MECH_REASON.wreck])
    expect(pickProblems([mode], U('f1'), { mode: 'control' })).toEqual([])
    expect(() => cast(a, 'a1', 'hack.mech_link', U('f1'), { pick: { mode: 'neural' } })).toThrow(/殘骸沒有機師/)
    expect(w.out).toBeUndefined()
    const run = cast(a, 'a1', 'hack.mech_link', U('f1'), { pick: { mode: 'control' } })
    expect(w.out).toBe('disabled')
    expect(textOf(run)).toMatch(/殘響斷線/)
    expect(w.statuses.some((s) => s.id === 'link_down')).toBe(true)
  })

  it('檢定沒過：殘骸不停下；殘骸的 DC 用單位的等級（機體沒記級）', () => {
    const a = world(['en_wreck'])
    const run = cast(a, 'a1', 'hack.mech_link', U('f1'), { pick: { mode: 'control' }, d: dice(1) })
    expect(a.foe(1).out).toBeUndefined()
    expect(run.beats.find((b) => b.roll)!.roll!.dc).toBe(19)
  })
})

// ===================================================================================================================

describe('外接鏈路：神經類打不到、控制類照常', () => {
  it('聖騎士：神經版灰掉、原因是「外接鏈路：神經類打不到他。」；控制版沒事；對別的機甲兩個版本都沒事', () => {
    const a = world(['en_paladin', 'en_valk'])
    startMech(a, a.foe(1))
    startMech(a, a.foe(2))
    expect(a.foe(1).tags).toContain('external_link')
    expect(MECH_REASON.external).toBe('外接鏈路：神經類打不到他。')
    const mode = def(a, 'hack.mech_link').picks!(a.run(), a.ally(1))[0]!
    expect(mode).toMatchObject({ key: 'mode', required: true, kind: 'choice' })
    // 同一個值（neural）有兩個選項：對外接鏈路的灰、對別人的亮
    expect(pickProblems([mode], U('f1'), { mode: 'neural' })).toEqual([MECH_REASON.external])
    expect(pickProblems([mode], U('f1'), { mode: 'control' })).toEqual([])
    expect(pickProblems([mode], U('f2'), { mode: 'neural' })).toEqual([])
    expect(pickProblems([mode], U('f2'), { mode: 'control' })).toEqual([])
    // 目標本身沒有灰（控制版打得到）
    expect(targetBlocks(a, 'hack.mech_link', 'f1')).toEqual([])
    // 硬做神經版：擋下，RAM 與行動點不動
    const before = [a.ally(1).ap.now, a.ally(1).pools.ram!.now]
    expect(() => cast(a, 'a1', 'hack.mech_link', U('f1'), { pick: { mode: 'neural' } })).toThrow(/外接鏈路：神經類打不到他/)
    // 玩家的一步（battleAct）整步退回：行動點與 RAM 不動
    a.ally(1).ap.now = 12
    a.ally(1).pools.ram!.now = 60
    expect(tryAct(a, 'a1', { action: 'hack.mech_link', target: U('f1'), pick: { mode: 'neural' } })).toEqual([MECH_REASON.external])
    expect([a.ally(1).ap.now, a.ally(1).pools.ram!.now]).toEqual([12, 60])
    void before
    // 控制版照常
    cast(a, 'a1', 'hack.mech_link', U('f1'), { pick: { mode: 'control' } })
    expect(isJammed(a.foe(1))).toBe(true)
    // 畫面拿到的選項（battleOptions）一樣
    myTurn(a, 'a1')
    a.ally(1).control = 'player'
    const opt = battleOptions(a.k, { ...a.state, battle: a.battle })!.actions.find((x) => x.id === 'hack.mech_link')!
    expect(opt.picks.find((p) => p.key === 'mode')!.options.some((o) => o.value === 'neural' && o.blocks.includes(MECH_REASON.external))).toBe(true)
  })

  it('機體駭不了的型號（野馬的 unhackable_frame）：三支快駭都灰掉，原因「這具機甲的機體駭不了。」', () => {
    const a = world(['en_mustang'])
    startMech(a, a.foe(1))
    for (const id of ['hack.mech_link', 'hack.mech_lock_gun', 'hack.mech_push']) expect(targetBlocks(a, id, 'f1')).toEqual([MECH_REASON.unhackable])
    expect(() => cast(a, 'a1', 'hack.mech_push', U('f1'))).toThrow(/駭不了/)
  })
})

// ===================================================================================================================

describe('鎖槍：只對器靈、鎖一件 lockable 的武器、到期恢復', () => {
  it('沒有器靈的機甲灰掉：「這一具沒有器靈。」；有器靈的可以打', () => {
    const a = world(['en_valk', 'en_sword'])
    startMech(a, a.foe(1))
    startMech(a, a.foe(2))
    expect(targetBlocks(a, 'hack.mech_lock_gun', 'f1')).toEqual([MECH_REASON.noSpirit])
    expect(MECH_REASON.noSpirit).toBe('這一具沒有器靈。')
    expect(targetBlocks(a, 'hack.mech_lock_gun', 'f2')).toEqual([])
    expect(() => cast(a, 'a1', 'hack.mech_lock_gun', U('f1'), { pick: { weapon: 'mw_smart_rifle' } })).toThrow(/沒有器靈/)
  })

  it('選項只列 lockable 的武器（刃臂不列）、對有器靈的目標適用；選了刃臂（不可鎖）擋下；沒選擋下', () => {
    const a = world(['en_sword'])
    startMech(a, a.foe(1))
    const pick = def(a, 'hack.mech_lock_gun').picks!(a.run(), a.ally(1))[0]!
    expect(pick).toMatchObject({ key: 'weapon', required: true })
    expect(pick.options.map((o) => o.value)).toEqual(['mw_smart_rifle', 'mw_flying_sword'])
    expect(pickProblems([pick], U('f1'), {})).toEqual(['要選鎖哪一件。'])
    expect(pickProblems([pick], U('f1'), { weapon: 'mw_blade' })).toEqual(['鎖哪一件：沒有這個選項。'])
    expect(() => cast(a, 'a1', 'hack.mech_lock_gun', U('f1'), { pick: { weapon: 'mw_blade' } })).toThrow(/不能鎖/)
    expect(() => cast(a, 'a1', 'hack.mech_lock_gun', U('f1'))).toThrow(/要選鎖哪一件/)
  })

  it('被鎖的那一件馬上不能開火（進 hull.off）、別的武器照常；到他的下一輪結束之後恢復', () => {
    const a = world(['en_sword'])
    const v = a.foe(1)
    startMech(a, v)
    expect(v.hull!.off ?? []).toEqual([])
    const run = cast(a, 'a1', 'hack.mech_lock_gun', U('f1'), { pick: { weapon: 'mw_flying_sword' } })
    expect(textOf(run)).toMatch(/飛劍.*不能開火/)
    expect(v.hull!.off).toEqual(['mw_flying_sword'])
    expect(v.statuses.find((s) => s.id === 'mech_gun_lock')!.data).toEqual({ weapon: 1 })
    // 手上拿那一件：用武器攻擊的行動灰掉（核心的 hullBlock）；換成沒被鎖的就可以
    v.wield = 1
    expect(v.weapons[v.wield]!.id).toBe('mw_flying_sword')
    expect(hullBlock(v, { tags: ['weapon_attack'] })).toBe('這一件被打掉了。')
    v.wield = 0
    expect(hullBlock(v, { tags: ['weapon_attack'] })).toBeNull()
    // 他的回合結束：狀態到期、武器拿回來
    endTurnOf(a, 'f1')
    expect(v.statuses.some((s) => s.id === 'mech_gun_lock')).toBe(false)
    expect(v.hull!.off ?? []).toEqual([])
    v.wield = 1
    expect(hullBlock(v, { tags: ['weapon_attack'] })).toBeNull()
  })

  it('AI 在被鎖的那一步之前就對過帳：鎖住的主槍不會被選去開火（ai.step 之前先把 off 設好）', () => {
    const a = world(['en_sword'])
    const v = a.foe(1)
    startMech(a, v)
    // 狀態是別的方式放上去的（沒有經過 action.done）：ai.step 之前對帳
    a.run().applyStatus(v, 'mech_gun_lock', { data: { weapon: 0 } })
    expect(v.hull!.off ?? []).toEqual([])
    rich(v)
    step(a, v)
    expect(v.hull!.off).toEqual(['mw_smart_rifle'])
  })

  it('本來就被打掉的那一件（武裝臂）：鎖槍到期時不會把它「修好」', () => {
    const a = world(['en_sword'])
    const v = a.foe(1)
    startMech(a, v)
    a.run().patchHull(v, { off: ['mw_flying_sword'] })
    // 鎖的位置對到已經在 off 的那一件：不歸這裡管
    a.run().applyStatus(v, 'mech_gun_lock', { data: { weapon: 1 } })
    nextRound(a)
    expect(v.hull!.off).toEqual(['mw_flying_sword'])
    a.run().removeStatus(v, 'mech_gun_lock', true)
    nextRound(a)
    expect(v.hull!.off).toEqual(['mw_flying_sword'])
  })

  it('這一件已經不能用了（被打掉）：不在選項裡；沒有可以鎖的武器的器靈機甲灰掉', () => {
    const a = world(['en_sword'])
    const v = a.foe(1)
    startMech(a, v)
    a.run().patchHull(v, { off: ['mw_smart_rifle', 'mw_flying_sword'] })
    expect(targetBlocks(a, 'hack.mech_lock_gun', 'f1')).toEqual([MECH_REASON.noLockable])
    expect(MECH_REASON.noLockable).toBe('這一具沒有可以鎖的武器。')
  })
})

// ===================================================================================================================

describe('推檔：一次一檔、回灌跟著升、到頂停住', () => {
  /** 敵方機甲開在某一檔。 */
  const at = (a: Arena, gear: string) => {
    const v = a.foe(1)
    startMech(a, v)
    ;(v.hull!.ext as Rec).gear = gear
    a.run().patchHull(v, { ext: { gear } })
    return v
  }

  it('I～II 級（steps 1）：標準 → 深，回灌從 20% 升到 30%；這一輪不能換檔（程式的第二筆是鏈路干擾）；再推一次深 → 全（機師同步 4 自己開不了全檔，推檔是硬推）', () => {
    const a = world(['en_valk'], { allies: [hackerAt(2), ally(2)] })
    const v = at(a, 'standard')
    expect(v.hull!.backlash).toBe(0.2)
    expect(gearBlocks(a.run(), v, 'full').length).toBeGreaterThan(0)
    const run = cast(a, 'a1', 'hack.mech_push', U('f1'))
    expect(gearOf(v)).toBe('deep')
    expect(v.hull!.backlash).toBe(0.3)
    expect(textOf(run)).toMatch(/檔位被推到深檔（回灌 30%）/)
    expect(statusIds(v)).not.toContain('mech_gear_push')
    expect(isJammed(v)).toBe(true)
    expect(gearBlocks(a.run(), v, 'standard')).toEqual([JAM_REASON])
    // 再推一次（下一回合）：深 → 全；到頂了
    endTurnOf(a, 'f1')
    expect(isJammed(v)).toBe(false)
    cast(a, 'a1', 'hack.mech_push', U('f1'))
    expect(gearOf(v)).toBe('full')
    expect(v.hull!.backlash).toBeGreaterThan(0.3)
  })

  it('到頂：全檔再推不動（說明那一拍）；骨架沒有全檔的停在深檔；III 級一次推兩檔、推不到就停在最深', () => {
    const a = world(['en_valk'], { allies: [hackerAt(2), ally(2)] })
    const v = at(a, 'full')
    const before = v.hull!.backlash
    const run = cast(a, 'a1', 'hack.mech_push', U('f1'))
    expect(gearOf(v)).toBe('full')
    expect(v.hull!.backlash).toBe(before)
    expect(textOf(run)).toMatch(/推不動/)
    // 骨架沒有全檔
    const b = world(['en_nofull'], { allies: [hackerAt(3), ally(2)] })
    const n = at(b, 'standard')
    // III 級（樹階 3、甲板 III）：一次兩檔，骨架沒有全檔就停在深
    cast(b, 'a1', 'hack.mech_push', U('f1'))
    expect(gearOf(n)).toBe('deep')
    expect(n.hull!.backlash).toBe(0.3)
    // III 級從淺檔一次推兩檔：淺 → 深
    const c = world(['en_valk'], { allies: [hackerAt(3), ally(2)] })
    const s = at(c, 'shallow')
    cast(c, 'a1', 'hack.mech_push', U('f1'))
    expect(gearOf(s)).toBe('deep')
    expect(s.hull!.backlash).toBe(0.3)
  })

  it('外接鏈路的機甲最高推到標準', () => {
    const a = world(['en_paladin'], { allies: [hackerAt(2), ally(2)] })
    const v = at(a, 'shallow')
    cast(a, 'a1', 'hack.mech_push', U('f1'))
    expect(gearOf(v)).toBe('standard')
    endTurnOf(a, 'f1')
    const run = cast(a, 'a1', 'hack.mech_push', U('f1'))
    expect(gearOf(v)).toBe('standard')
    expect(textOf(run)).toMatch(/推不動/)
  })

  it('檢定沒過：檔位不動；推檔最低 II 級（甲板 I 級跑不了）', () => {
    const a = world(['en_valk'], { allies: [hackerAt(2), ally(2)] })
    const v = at(a, 'standard')
    cast(a, 'a1', 'hack.mech_push', U('f1'), { d: dice(1) })
    expect(gearOf(v)).toBe('standard')
    const b = world(['en_valk'], { allies: [hacker({ ext: { ...HACKER.ext, deck: { grade: 1, firewall: 12, slots: SLOTS } } }), ally(2)] })
    startMech(b, b.foe(1))
    expect(def(b, 'hack.mech_push').blocks!(b.run(), b.ally(1)).join()).toMatch(/最低要跑 II 級/)
  })
})

// ===================================================================================================================

describe('橋權（W12）：連動拿到之後，契約人機師開打就投降', () => {
  const ORIGIN = (links: string[]) => ({ commission: 'cm_t', stage: 1, face: 'meat', links })
  const opts = (links: string[], more: WorldOpts = {}): WorldOpts => ({ origin: ORIGIN(links), pack: packWith({ commission: [COMMISSION] }), defineCommission: true, ...more })

  it('有 mech_stand_down 的連動：帶 contract 標籤的機師投降（一拍說明、out: surrendered）；不是契約人的照打', () => {
    // 建場（setupBattle）發過 battle.start：投降已經發生
    const a = world(['en_contract', 'en_valk'], opts(['stand']))
    const [c, v] = [a.foe(1), a.foe(2)]
    expect(c.tags).toContain('contract')
    expect(c.out).toBe('surrendered')
    expect(v.out).toBeUndefined()
    expect(a.run().beats).toBeDefined()
  })

  it('說明那一拍：寫出是橋權改了；沒有拿到那個連動（只有普通的連動、或沒有連動）照打', () => {
    const a = world(['en_contract'], opts(['stand']))
    expect(a.foe(1).out).toBe('surrendered')
    // 再發一次看那一拍（他先站回來）
    a.foe(1).out = undefined
    const run = a.run()
    a.k.battle.emit('battle.start', { run })
    expect(textOf(run)).toMatch(/橋權被改了.*投降/)
    expect(run.beats.find((b) => b.data?.stand_down === true)).toBeDefined()
    const plain = world(['en_contract'], opts(['plain']))
    expect(plain.foe(1).out).toBeUndefined()
    const none = world(['en_contract'], opts([]))
    expect(none.foe(1).out).toBeUndefined()
    // 沒有帶 links（別的來源開的戰鬥）：照打
    const bare = world(['en_contract'], { pack: packWith({ commission: [COMMISSION] }), defineCommission: true })
    expect(bare.foe(1).out).toBeUndefined()
  })

  it('連動 id 對不到這件委託的資料、委託不存在、沒有委託這個內容種類：照打（不丟錯）；殘骸與沒有機甲的契約人不受影響', () => {
    const wrongLink = world(['en_contract'], opts(['ghost']))
    expect(wrongLink.foe(1).out).toBeUndefined()
    const wrongCm = world(['en_contract'], { origin: { commission: 'cm_nope', links: ['stand'] }, pack: packWith({ commission: [COMMISSION] }), defineCommission: true })
    expect(wrongCm.foe(1).out).toBeUndefined()
    // 沒裝 commission 這個內容種類
    const noKind = world(['en_contract'], { origin: ORIGIN(['stand']) })
    expect(noKind.foe(1).out).toBeUndefined()
    // 契約人但不是機師（沒有 mech_ready）、殘骸：不動
    const contractGrunt = foe('elite', { tags: ['contract'] } as never)
    const mixed = world([contractGrunt, 'en_wreck'], opts(['stand']))
    expect(mixed.foe(1).out).toBeUndefined()
    expect(mixed.foe(2).out).toBeUndefined()
  })

  it('整場：開打就投降的機師沒有機甲；契約人是唯一的敵人，戰鬥開打就是勝利', () => {
    const KIND: Feature = { id: 't_commission', install(k) { k.content.defineKind({ kind: 'commission', owner: 't_commission', validate: () => [] }) } }
    const t = makeBattleGame({
      features: [KIND, ...FEATURES], content: [packWith({ commission: [COMMISSION] })], seed: 5,
      battle: { mode: 'meat', grade: 4, cover: open, allies: [raw(ally(1)), raw(ally(2))] as never, foes: [{ from: 'enemy', id: 'en_contract' }] as never, origin: { escapable: true, ext: ORIGIN(['stand']) } } as never,
    } as never)
    const b = t.game.battle!
    expect(b.units.f1!.out).toBe('surrendered')
    expect(b.units.f1!.hull).toBeUndefined()
    expect(b.result?.outcome ?? playOut(t.game).outcome).toBe('win')
  })
})

// ===================================================================================================================

describe('拿掉 mech：三個快駭沒有可以打的目標，其餘快駭照常', () => {
  it('不裝 mech：沒有任何單位有機體，三支快駭每個目標都灰掉；白噪照打；不丟錯', () => {
    const noMech = { ...PACK, content: Object.fromEntries(Object.entries(PACK.content).filter(([k]) => !['mech_frame', 'mech_weapon'].includes(k))) } as unknown as ContentPack
    const a = world(['en_grunt', 'en_valk'], { features: [combatFeature, enemiesFeature, hackFeature], pack: noMech })
    for (const id of ['hack.mech_link', 'hack.mech_lock_gun', 'hack.mech_push']) {
      for (const f of ['f1', 'f2']) expect(targetBlocks(a, id, f)).toEqual([MECH_REASON.noMech])
    }
    expect(targetBlocks(a, 'hack.qh_noise', 'f2')).toEqual([])
    const load0 = a.foe(2).load!.now
    cast(a, 'a1', 'hack.qh_noise', U('f2'))
    expect(a.foe(2).load!.now).toBeGreaterThan(load0)
    // 沒有機甲的世界裡 mech_picks 不丟錯
    expect(mechPicks('hack.mech_link', a.run(), a.ally(1))[0]!.options).toEqual([])
    expect(mechPicks('hack.mech_lock', a.run(), a.ally(1))[0]!.options).toEqual([])
  })

  it('不裝 hack 也不裝 mech 的狀態：mech 的反制只讀狀態，沒有狀態就什麼都不做（整場照打完）', () => {
    const noHack = { ...PACK, content: Object.fromEntries(Object.entries(PACK.content).filter(([k]) => k !== 'quickhack')) } as unknown as ContentPack
    const t = makeBattleGame({ features: [TEST_COMBAT, enemiesFeature, mechFeature], content: [noHack], seed: 7, battle: { mode: 'meat', grade: 4, cover: open, allies: [raw(ally(1)), raw(ally(2))] as never, foes: [{ from: 'enemy', id: 'en_valk' }] as never, origin: { escapable: true } } as never } as never)
    expect(['win', 'lose', 'fled']).toContain(playOut(t.game).outcome)
  })
})

// ===================================================================================================================

describe('對帳的時機與狀態的存檔', () => {
  it('每個行動做完、回合開始與結束、每輪開始、敵方 AI 每一步之前都會對帳（鎖槍與推檔不用等下一個動作）', () => {
    for (const name of ['action.done', 'turn.start', 'turn.end', 'round.start'] as const) {
      const a = world(['en_sword'])
      startMech(a, a.foe(1))
      a.run().applyStatus(a.foe(1), 'mech_gun_lock', { data: { weapon: 0 } })
      expect(a.foe(1).hull!.off ?? []).toEqual([])
      const run = a.run()
      if (name === 'action.done') a.k.battle.emit(name, { run, unit: a.ally(1), action: 'shoot', tags: [], target: null, input: { action: 'shoot' } as never, cost: { ap: 1 }, base: { ap: 1 } })
      else if (name === 'round.start') a.k.battle.emit(name, { run, round: 2 })
      else a.k.battle.emit(name, { run, unit: a.ally(1) })
      expect(a.foe(1).hull!.off, name).toEqual(['mw_smart_rifle'])
    }
  })

  it('機甲拿下（時間到、解除、損毀）之後鎖槍的紀錄不留；下一個回合照常', () => {
    const a = world(['en_sword'])
    const v = a.foe(1)
    startMech(a, v)
    cast(a, 'a1', 'hack.mech_lock_gun', U('f1'), { pick: { weapon: 'mw_smart_rifle' } })
    expect(v.hull!.off).toEqual(['mw_smart_rifle'])
    a.run().dropHull(v, 'time')
    expect(v.hull).toBeUndefined()
    // 之後的對帳不丟錯（沒有機體就略過）
    nextRound(a)
    beginTurn(a.run(), v)
    expect(v.hull).toBeUndefined()
  })

  it('鎖槍與推檔的狀態是戰鬥狀態的一部分：存檔（clone）之後對帳的結果一樣', () => {
    const a = world(['en_sword'])
    const v = a.foe(1)
    startMech(a, v)
    cast(a, 'a1', 'hack.mech_lock_gun', U('f1'), { pick: { weapon: 'mw_flying_sword' } })
    const copy = JSON.parse(JSON.stringify(a.battle)) as typeof a.battle
    expect(copy.units.f1!.hull!.off).toEqual(['mw_flying_sword'])
    expect(copy.units.f1!.statuses.find((s) => s.id === 'mech_gun_lock')!.data).toEqual({ weapon: 1 })
    expect((copy.units.f1!.ext.mech_counter as Rec).locked).toBe('mw_flying_sword')
  })
})


describe('程式的界線', () => {
  const src = (rel: string): string => readFileSync(fileURLToPath(new URL(`../../src/features/${rel}`, import.meta.url)), 'utf8')
  const bare = (code: string): string => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  const importsOf = (code: string): string[] => [...code.matchAll(/from '([^']+)'/g)].map((m) => m[1]!)
  it('hack/mech.ts 與 mech/counter.ts 只 import 核心與自己功能的檔、不用 Math.random／Date；hack 不寫 unit.ext.mech，mech 不讀 hack 的資料', () => {
    for (const rel of ['hack/mech.ts', 'mech/counter.ts']) {
      const code = src(rel)
      for (const from of importsOf(code)) expect(from === '../../core' || from.startsWith('./'), `${rel} import ${from}`).toBe(true)
      expect(bare(code)).not.toMatch(/Math\.random|Date\.now|new Date/)
    }
    expect(bare(src('hack/mech.ts'))).not.toMatch(/ext\.mech\b|ext\.mech_/)
    expect(importsOf(src('mech/counter.ts')).some((f) => /hack|commission/.test(f))).toBe(false)
    expect(bare(src('mech/counter.ts'))).not.toMatch(/ext\.hack|state\.ext/)
  })
})

// ---- 不變式 5127：自動戰鬥（v0.1.9 H2；dev/work/v019-plan.md） ----
it.each([['mech_link', 'en_valk'], ['mech_link', 'en_paladin'], ['mech_lock_gun', 'en_sword']])('不變式 5127：程式替玩家打時，%s 對 %s 要選的東西自己補上，不會被擋下來卡住', (slot, id) => {
  const a = world([id], { allies: [hacker({ weapon: null, weapons: [], ext: { ...HACKER.ext, deck: { ...HACKER.ext.deck, slots: [slot] } } })] })
  const run = a.run()
  startMech(a, a.foe(1))
  a.k.battle.actionsFor('meat')
  let used = false
  for (let i = 0; i < 12 && !used; i++) {
    const u = run.unit('a1')
    rich(u)
    u.pools.ram!.now = 60
    a.battle.aiSteps = 0
    aiStep(run, u)
    used = run.beats.some((b) => (b.data as Rec | undefined)?.hack === slot)
  }
  expect(used).toBe(true)
})
