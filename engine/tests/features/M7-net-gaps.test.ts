// 驗收測試：dev/work/M7-net-gaps.md 第 1、7 項（cpp-architect 做）——netcombat 的戰鬥中拔線在沉溺區要過檢定（docs/DECISIONS.md「M7 延後項目的處置」第 6 項；dev/adr/0028 第二節）；
// 技能的條件 when.pop_min（人氣至少多少；dev/work/M5-crowd.md 留下的）。
// 開戰的人寫 origin.ext.net.unplug（netrun 的部分在 M6-netrun-sink.test.ts 第七節驗）；這裡只驗 netcombat 讀它之後的行為。
// 內容是測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import type { BattleInput, BattleSetup, BattleUnit, ContentPack, Feature, GameState, Kernel } from '../../src'
import { BattleBlocked, BattleRun, battleAct, battleOptions, clone, createKernel, performAction, readyFeatures, setupBattle } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { jackOutBlocks, jackOutDc, netcombatFeature, unplugOf } from '../../src/features/netcombat'
import { whenBlocks } from '../../src/features/abilities/conditions'
import { WHEN_MEAT, whenProblems } from '../../src/features/abilities/format'
import { fixDice, laceUnit, makeState, meterFeature, netAvatar, netWeapon, testMeter } from '../../src/testkit'

type Rec = Record<string, unknown>

const STATUSES = (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: `${s}構裝停用`, desc: '停用。', until: 'own_turn_end', turns: 1, kind: 'debuff' }))
const SKILLS = [
  { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' },
  { id: 'brawl', name: '格鬥', attr: 'body', desc: '格鬥。' },
  { id: 'interface', name: '介面', attr: 'intellect', desc: '介面。' },
  { id: 'sync', name: '同步', attr: 'resolve', desc: '同步。' },
]
const WEAPON_CLASSES = [{ id: 'rifle', name: '步槍', dice: 4, type: 'physical', range: [3, 7], mag: 3, cover_mult: 0.5, pierce: 2, traits: ['long'], attr: 'reflex', skill: 'firearms' }]
const PACK: ContentPack = { id: 'm7_net_gaps_test', content: { battle_status: STATUSES, skill: SKILLS, weapon_class: WEAPON_CLASSES } } as unknown as ContentPack

/** 這一區的倍率（×2、上限 1）：拔線失敗的量是 exact，不該被它改。 */
const MULT: Feature = {
  id: 'm7_net_gaps_mult',
  install(k) {
    k.battle.on('sink.before', 'm7_net_gaps_mult', ({ out }) => {
      out.mul(2)
      out.capAt(1)
    })
  },
}

const DECK = { slots: { weapon: 3, defense: 2, tool: 2 } }
const NET = { sync: 'standard', sync_max: 'full', broken: [] as string[] }
const ally = (i: number, o: Rec = {}) => netAvatar(i, 1, { weapons: [netWeapon(30, 4, { id: 'cs_rifle', name: '夜巡', class: 'rifle', traits: ['long'], range: [1, 7] })], ext: { net: { ...NET }, deck: DECK }, ...o } as never)
const lace = () => laceUnit('minion', 1, { weapons: [], ext: { net: { ...NET }, deck: DECK } } as never)
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })
const UNPLUG = { base: 12, div: 8, cap: 25, fail: 2 }
const setup = (unplug?: Rec, allies = [ally(1), ally(2)]): BattleSetup => ({
  mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: allies.map(raw), foes: [raw(lace())],
  origin: { escapable: true, ext: { net: { run: 'n1', ...(unplug ? { unplug } : {}) } } },
}) as BattleSetup

interface Arena {
  k: Kernel
  state: GameState
  battle: GameState['battle'] & object
}

function arena(s: BattleSetup, features: Feature[] = []): Arena {
  const k = createKernel([deckFeature, netcombatFeature, combatFeature, ...features])
  k.content.loadPack(PACK)
  readyFeatures(k)
  const state = makeState()
  const battle = clone(setupBattle(k, state, s).battle)
  state.battle = battle
  return { k, state, battle }
}

const turnTo = (a: Arena, id: string): BattleUnit => {
  const b = a.battle
  b.turn = b.order.indexOf(id)
  const u = b.units[id]!
  u.ap.now = u.ap.max
  u.control = 'player'
  return u
}

/** 用固定的骰面做一次拔線（直接走 performAction；花費照扣）。 */
function jackOut(a: Arena, id: string, d20: number): { run: BattleRun; u: BattleUnit } {
  const u = turnTo(a, id)
  const run = fixDice(new BattleRun(a.k, a.state, a.battle), [d20])
  performAction(run, u, a.k.battle.getAction('net_jack_out')!, null, { action: 'net_jack_out' } as BattleInput)
  return { run, u }
}

describe('M7-net-gaps 第 1 項：沉溺區的戰鬥中拔線', () => {
  it('沒有 unplug 的戰鬥照舊：拔線不用檢定、一定成功；DC 是 null', () => {
    const a = arena(setup())
    expect(unplugOf(a.battle)).toBeNull()
    expect(jackOutDc({ battle: a.battle, state: a.state }, a.battle.units.a1!)).toBeNull()
    const { u } = jackOut(a, 'a1', 1)
    expect(u.out).toBe('jacked_out')
  })

  it('DC ＝ base ＋ (角色的沉溺 ＋ 這一場累積的) ÷ div，最高 cap', () => {
    const a = arena(setup(UNPLUG))
    const u = a.battle.units.a1!
    const view = { battle: a.battle, state: a.state }
    expect(jackOutDc(view, u)).toBe(12)
    u.sink = 16
    expect(jackOutDc(view, u)).toBe(14)
    u.actor = 'pc'
    a.state.actors.pc!.sink = 200
    expect(jackOutDc(view, u)).toBe(25)
  })

  it('過了：照舊退出（jacked_out）、紀錄有拔線的檢定（意志對 DC）', () => {
    const a = arena(setup(UNPLUG))
    const { run, u } = jackOut(a, 'a1', 20)
    expect(u.out).toBe('jacked_out')
    const check = run.beats.find((b) => b.roll && /拔線/.test(b.text))!
    expect(check.roll!.dc).toBe(12)
    expect(check.roll!.attr).toBe('resolve')
  })

  it('沒過：留在戰鬥裡、行動點照扣、沉溺 +fail（exact：這一區的 ×2 與上限 1 不套）、這一場不能再拔（灰掉的原因）', () => {
    const a = arena(setup(UNPLUG), [MULT])
    const before = a.battle.units.a1!.ap.max
    const { run, u } = jackOut(a, 'a1', 1)
    expect(u.out).toBeUndefined()
    expect(u.ap.now).toBe(before - 1)
    expect(u.sink).toBe(2)
    expect(run.beats.some((b) => /拔線沒有成功/.test(b.text))).toBe(true)
    expect(jackOutBlocks(a, u)).toEqual(['這一場拔線失敗過了，不能再拔。'])
    const opt = battleOptions(a.k, a.state)!.actions.find((x) => x.id === 'net_jack_out')!
    expect(opt.blocks).toContain('這一場拔線失敗過了，不能再拔。')
    // 另一個人照樣可以試
    expect(jackOutBlocks(a, a.battle.units.a2!)).toEqual([])
  })

  it('blocked 裡的人（這一層不想走、這一層拔線失敗過了）：拔線灰掉、送出也擋下', () => {
    const a = arena(setup({ ...UNPLUG, blocked: { pc: '主角不想走：這一層不能再拔線。' } }))
    const u = a.battle.units.a1!
    u.actor = 'pc'
    turnTo(a, 'a1')
    expect(jackOutBlocks(a, u)).toEqual(['主角不想走：這一層不能再拔線。'])
    expect(() => battleAct(a.k, a.state, { action: 'net_jack_out' } as BattleInput)).toThrow(BattleBlocked)
    expect(jackOutBlocks(a, a.battle.units.a2!)).toEqual([])
  })

  it('格式不對的 unplug 當作沒有（div 0、缺欄位）', () => {
    expect(unplugOf({ origin: { ext: { net: { unplug: { base: 12, div: 0, cap: 25, fail: 2 } } } } } as never)).toBeNull()
    expect(unplugOf({ origin: { ext: { net: { unplug: { base: 12, cap: 25, fail: 2 } } } } } as never)).toBeNull()
    expect(unplugOf({ origin: {} } as never)).toBeNull()
  })
})

describe('M7-net-gaps 第 7 項：技能的條件 when.pop_min（人氣至少多少）', () => {
  const POP = meterFeature(testMeter({ kind: 'popularity', owner: 'm7_pop', name: '人氣', keyed: 'npc' }))
  const NEED = '親衛隊還叫不動這麼多人（人氣要 40）。'

  it('格式：1～100 的整數', () => {
    expect(whenProblems('net.when', { pop_min: 40 }, WHEN_MEAT)).toEqual([])
    for (const bad of [0, 101, 2.5, '40']) expect(whenProblems('net.when', { pop_min: bad }, WHEN_MEAT).join('')).toMatch(/pop_min/)
  })

  it('我方看角色的人氣（沒有角色看主角）；不到就灰掉，句子和召集同一句', () => {
    const a = arena(setup(), [POP])
    const run = new BattleRun(a.k, a.state, a.battle)
    const u = a.battle.units.a1!
    u.actor = 'pc'
    a.state.meters = { ...(a.state.meters ?? {}), popularity: { pc: 39 } } as never
    expect(whenBlocks(run, u, { pop_min: 40 })).toEqual([NEED])
    a.state.meters = { ...(a.state.meters ?? {}), popularity: { pc: 40 } } as never
    expect(whenBlocks(run, u, { pop_min: 40 })).toEqual([])
    delete u.actor
    expect(whenBlocks(run, u, { pop_min: 40 })).toEqual([])
  })

  it('沒有人定義人氣當 0（一定灰掉）；敵方不看', () => {
    const a = arena(setup())
    const run = new BattleRun(a.k, a.state, a.battle)
    expect(whenBlocks(run, a.battle.units.a1!, { pop_min: 1 })).toEqual(['親衛隊還叫不動這麼多人（人氣要 1）。'])
    expect(whenBlocks(run, a.battle.units.f1!, { pop_min: 1 })).toEqual([])
  })
})
