// 白箱第 4 批（W4-37～W4-40）：features/netcombat 沒走到的分支（構裝體的啟動條件與資料不完整的退路、構裝的條件小工具、干擾的類別、範圍）。
// 不變式：見 dev/work/whitebox-4.md（4060～4099）。
// 範圍：dev/work/whitebox-plan.md 第 4 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：ITEMS 11.6 節（構裝體與駕駛艙）、CYBERSPACE 4.2（構裝的檔位）、第 5 節、6.4 節；DATA 7.3 節（construct 的格式）；dev/adr/0021 第二節末；
//       M6-construct、0km-W2（構裝體的 area）、M7-net-gaps 第 9 項。內容一律是測試自帶的假資料（照 tests/features/M6-construct.test.ts 的最小一組）。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { BattleUnit, ContentPack, Feature, GameState, Kernel } from '../../src'
import { BattleRun, clone, createKernel, readyFeatures, setupBattle } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { bodyBlocks, isBody, mountBody, netcombatFeature, refreshBodyBacklash } from '../../src/features/netcombat'
import { durabilityOf } from '../../src/features/netcombat/body'
import { bodyArea, gearOk, gearShort, subnetOk, traitNum, vsOk } from '../../src/features/netcombat/construct'
import { jamSlotOf, jamSlotsOf } from '../../src/features/netcombat/jam'
import { fixDice, laceUnit, makeState, netAvatar } from '../../src/testkit'

type Rec = Record<string, unknown>

const SKILLS = [
  { id: 'firearms', name: '槍械', attr: 'reflex', desc: '槍械。' },
  { id: 'brawl', name: '格鬥', attr: 'body', desc: '格鬥。' },
  { id: 'sync', name: '同步', attr: 'resolve', desc: '同步。' },
]
const WEAPON_CLASSES = [
  { id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' },
]
const cs = (id: string, cls: string, o: Rec = {}) => ({ id, class: cls, name: id, grade: 1, legal: 'free', ...o })
const FIST = { name: '愛的鐵拳', dice: '5d6', type: 'neural', range: [1, 1], ram: 1, traits: ['melee'] }
const GIANT = cs('cs_giant', 'body', { name: '巨大少女', grade: 1, durability: 40, guard_bonus: 3, weapon: FIST })
const NOWPN = cs('cs_nowpn', 'body', { name: '沒有武器的', grade: 1, durability: 40 })
const BADREF = cs('cs_badref', 'body', { name: '武器指錯的', grade: 1, durability: 40, weapon: 'cs_cockpit' })
const NUMDICE = cs('cs_numdice', 'body', { name: '骰寫數字的', grade: 1, durability: [30, 40], weapon: { name: '鐵槌', dice: 4, type: 'pleasure', cover_mult: 0.3, ram: 2, area: { cells: 2 } } })
const NEEDY = cs('cs_needy', 'body', { name: '挑剔的', grade: 1, durability: 40, weapon: FIST, needs: ['unique:cockpit', 'sync>=5'] })
const COCKPIT = cs('cs_cockpit', 'unique', { name: '駕駛艙', series: 'cockpit' })
const PACK = { id: 'wb4_net', content: { skill: SKILLS, weapon_class: WEAPON_CLASSES, construct: [GIANT, NOWPN, BADREF, NUMDICE, NEEDY, COCKPIT] } } as unknown as ContentPack

type Piece = Rec
const DECK = (constructs: Piece[]) => ({ grade: 4, firewall: 12, slots: [] as string[], constructs })
const NET = (o: Rec = {}) => ({ sync: 'standard', sync_max: 'full', broken: [] as string[], ...o })
const driver = (pieces: Piece[], o: Rec = {}) => netAvatar(0, 1, { armor: 0, load: { now: 0, max: 100 }, skills: { firearms: 2, brawl: 2, sync: 3 }, ext: { net: NET(), deck: DECK(pieces) }, ...o } as never)
const lace = () => laceUnit('elite', 1, { ext: { net: NET() }, dmgMult: { hp: 1, load: 1 } } as never)
const raw = (u: unknown) => ({ from: 'unit', unit: u as Rec })

interface Arena { k: Kernel; state: GameState; run(dice?: number[]): BattleRun; a(i: number): BattleUnit }
function arena(allies: unknown[], features: Feature[] = [deckFeature, netcombatFeature, combatFeature]): Arena {
  const k = createKernel(features)
  k.content.loadPack(PACK)
  readyFeatures(k)
  const state = makeState()
  const s = { mode: 'net', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: allies.map(raw), foes: [raw(lace())] }
  const battle = clone(setupBattle(k, state, s as never).battle)
  state.battle = battle
  return { k, state, run: (d) => (d ? fixDice(new BattleRun(k, state, battle), d) : new BattleRun(k, state, battle)), a: (i) => battle.units[`a${i}`]! }
}
const cockpit: Piece = { id: 'cs_cockpit', class: 'unique' }
const blocks = (pieces: Piece[], o: Rec = {}): string => {
  const a = arena([driver(pieces, o)])
  return bodyBlocks(a.run(), a.a(1)).join('\n')
}

// ===================================================================================================================

describe('不變式 4096 啟動構裝體的條件：一條一個原因（ITEMS 11.6 節；CYBERSPACE 第 5 節機師列；M6-construct）', () => {
  it('甲板上沒有構裝體：只回「甲板上沒有裝構裝體。」；壞掉的、查不到的、不是 body 的那幾件不算', () => {
    expect(blocks([])).toBe('甲板上沒有裝構裝體。')
    expect(blocks(['x' as never, { id: '' }, { id: 'cs_nothing', class: 'body' }, cockpit])).toBe('甲板上沒有裝構裝體。')
    // 甲板根本不是物件
    const a = arena([driver([], { ext: { net: NET(), deck: 'broken' } })])
    expect(bodyBlocks(a.run(), a.a(1))).toEqual(['甲板上沒有裝構裝體。'])
  })

  it('甲板那一件沒寫 class：照內容補（內容是 body 就算構裝體）', () => {
    const b = blocks([{ id: 'cs_giant', grade: 1 }, cockpit])
    expect(b).not.toMatch(/甲板上沒有裝構裝體/)
  })

  it('沒有駕駛艙：名字照內容的專屬構裝（駕駛艙）；單位帶 unique:cockpit 標籤就算有（招牌能力給的）', () => {
    expect(blocks([{ id: 'cs_giant', class: 'body' }])).toMatch(/沒有裝專屬構裝「駕駛艙」：巨大少女要有它才能啟動。/)
    expect(blocks([{ id: 'cs_giant', class: 'body' }], { tags: ['unique:cockpit'] })).not.toMatch(/專屬構裝/)
  })

  it('needs 的 sync>=：同步要求取較大的那個（M6-construct）', () => {
    expect(blocks([{ id: 'cs_needy', class: 'body' }, cockpit])).toMatch(/同步不夠：要 5，你是 3。/)
  })

  it('資料不完整（沒有武器）：寫「查不到…的耐久或武器：資料不完整。」', () => {
    expect(blocks([{ id: 'cs_nowpn', class: 'body' }, cockpit])).toMatch(/查不到沒有武器的的耐久或武器：資料不完整。/)
  })

  it('打爛的：挑第一件沒打爛的；都打爛了寫「構裝體還沒修好。」', () => {
    expect(blocks([{ id: 'cs_giant', class: 'body', wrecked: true }, cockpit])).toMatch(/構裝體還沒修好。/)
    expect(blocks([{ id: 'cs_giant', class: 'body', wrecked: true }, { id: 'cs_numdice', class: 'body' }, cockpit])).not.toMatch(/還沒修好/)
  })

  it('身上已經有機體（沒有啟動過的記號）：寫「身上已經有機體了。」', () => {
    const a = arena([driver([{ id: 'cs_giant', class: 'body' }, cockpit])])
    const u = a.a(1)
    u.hull = { id: 'other', name: '別的機體', hp: { now: 10, max: 10 }, armor: 0, backlash: 0, ap: 0, turns: 1, owner: 'mech', weapons: [] } as never
    expect(bodyBlocks(a.run(), u).join('\n')).toMatch(/身上已經有機體了。/)
    // 不是這個功能的機體：不是構裝體；換檔重算回灌什麼都不做
    expect(isBody(u)).toBe(false)
    const run = a.run()
    refreshBodyBacklash(run, u)
    expect(run.beats.length).toBe(0)
  })
})

// ===================================================================================================================

describe('不變式 4097 構裝體的耐久與武器（ITEMS 11.6 節；DATA 7.3 節；0km-W2）', () => {
  it('durabilityOf：數字就是它；陣列照等級取，低於 I 級取第一項、超過取最後一項；不合格是 undefined', () => {
    expect(durabilityOf({ durability: 40 } as never, 3)).toBe(40)
    expect(durabilityOf({ durability: [50, 60, 70] } as never, 0)).toBe(50)
    expect(durabilityOf({ durability: [50, 60, 70] } as never, 2)).toBe(60)
    expect(durabilityOf({ durability: [50, 60, 70] } as never, 9)).toBe(70)
    expect(durabilityOf({ durability: [50, 0] } as never, 1)).toBeUndefined()
    expect(durabilityOf({ durability: [] } as never, 1)).toBeUndefined()
    expect(durabilityOf({ durability: 0 } as never, 1)).toBeUndefined()
    expect(durabilityOf({} as never, 1)).toBeUndefined()
  })

  it('mountBody：武器寫的 id 指到不是武器的構裝（駕駛艙）→ 丟錯「沒有可以啟動的構裝體」，不掛上機體（呼叫的人沒先查條件時）', () => {
    const a = arena([driver([{ id: 'cs_badref', class: 'body' }, cockpit])])
    const u = a.a(1)
    expect(() => mountBody(a.run(), u)).toThrow(/沒有可以啟動的構裝體/)
    expect(u.hull).toBeFalsy()
  })

  // B130：weapon 指到存在但不是武器的構裝，以前條件不擋、啟動時丟一般的 Error（內海戰鬥中斷）；現在條件寫「資料不完整」、按鈕灰著
  it('B130：武器指到不是武器的構裝時，條件寫「資料不完整」（ITEMS 11.6 節；body.ts 條件的「資料不完整」）', () => {
    const fx = JSON.parse(readFileSync(new URL('./fixtures/B130-body-weapon-not-weapon.json', import.meta.url), 'utf8')) as { setup: { driver: { deck: { constructs: Piece[] } } } }
    const a = arena([driver(fx.setup.driver.deck.constructs)])
    expect(bodyBlocks(a.run(), a.a(1)).join('\n')).toMatch(/查不到武器指錯的的耐久或武器：資料不完整。/)
  })

  it('mountBody：沒有構裝體也丟錯（呼叫的人沒先查條件）', () => {
    const a = arena([driver([])])
    expect(() => mountBody(a.run(), a.a(1))).toThrow(/沒有可以啟動的構裝體/)
  })

  it('mountBody：內嵌武器骰數寫數字、type pleasure、cover_mult、ram、area 照寫；耐久陣列照甲板的等級（0km-W2）', () => {
    const a = arena([driver([{ id: 'cs_numdice', class: 'body', grade: 2 }, cockpit])])
    const u = a.a(1)
    mountBody(a.run(), u)
    expect(isBody(u)).toBe(true)
    expect(u.hull!.hp).toEqual({ now: 40, max: 40 })
    expect(u.hull!.armor).toBe(0)
    const w = u.weapons[0]!
    expect(w).toMatchObject({ id: 'cs_numdice:weapon', name: '鐵槌', dice: 4, type: 'pleasure', coverMult: 0.3, pool: { ram: 2 }, area: { cells: 2 } })
    expect(w.mag).toBeUndefined()
    // 換檔重算回灌：同一個檔位不說話
    const run = a.run()
    refreshBodyBacklash(run, u)
    expect(run.beats.filter((b) => /回灌/.test(b.text ?? ''))).toHaveLength(0)
  })
})

// ===================================================================================================================

describe('不變式 4098 構裝的條件小工具（CYBERSPACE 4.2；M6-construct）', () => {
  it('subnetOk：沒寫永遠成立；字串或陣列，有一個子網的牌子就成立', () => {
    expect(subnetOk({ field: {} }, undefined)).toBe(true)
    expect(subnetOk({ field: { 'subnet:a': true } }, 'a')).toBe(true)
    expect(subnetOk({ field: { 'subnet:a': true } }, ['b', 'a'])).toBe(true)
    expect(subnetOk({ field: {} }, ['b'])).toBe(false)
  })

  it('vsOk：沒寫或空的永遠成立；寫了而沒有對手不成立', () => {
    expect(vsOk(undefined, undefined)).toBe(true)
    expect(vsOk([], undefined)).toBe(true)
    expect(vsOk(['ice'], undefined)).toBe(false)
    expect(vsOk(['ice'], { tags: ['ice'] })).toBe(true)
    expect(vsOk(['ice'], { tags: [] })).toBe(false)
  })

  it('gearOk、gearShort：min_gear 不認得當沒寫；單位沒有檔位當標準檔', () => {
    const u = { ext: {} } as unknown as BattleUnit
    expect(gearOk(u, undefined)).toBe(true)
    expect(gearOk(u, 'warp')).toBe(true)
    expect(gearOk(u, 'standard')).toBe(true)
    expect(gearOk(u, 'deep')).toBe(false)
    expect(gearShort(u, 'deep')).toMatch(/要深檔以上才能用（現在是標準/)
    expect(gearShort(u, 'warp')).toMatch(/要warp檔以上才能用/)
  })

  it('traitNum：取 <key>:<數字>；沒有或不是數字是 undefined', () => {
    expect(traitNum(['wall_mult:2', 'x'], 'wall_mult')).toBe(2)
    expect(traitNum(['wall_mult:abc'], 'wall_mult')).toBeUndefined()
    expect(traitNum([], 'wall_mult')).toBeUndefined()
  })

  it('bodyArea：武器寫的 area 與構裝體寫的取大的；不是 2 或 3 格是 undefined（0km-W2）', () => {
    const u = { ext: {} } as unknown as BattleUnit
    expect(bodyArea({ id: 'x' } as never, u, { area: { cells: 3 } })).toEqual({ cells: 3 })
    expect(bodyArea({ id: 'x' } as never, u, { area: { cells: 9 } })).toBeUndefined()
    expect(bodyArea({ id: 'x' } as never, u, { area: 'big' })).toBeUndefined()
    expect(bodyArea({ id: 'x' } as never, u, undefined)).toBeUndefined()
  })
})

// ===================================================================================================================

describe('不變式 4099 干擾的類別（CYBERSPACE 6.4 節：干擾一類構裝）', () => {
  it('jamSlotOf：沒寫或不認得的是武器', () => {
    expect(jamSlotOf(undefined)).toBe('weapon')
    expect(jamSlotOf(['jam:nope'])).toBe('weapon')
    expect(jamSlotOf(['x', 'jam:tool'])).toBe('tool')
  })

  it('jamSlotsOf：去重、照順序、最多 count 類（count 小於 1 當 1）；沒有是武器', () => {
    expect(jamSlotsOf(undefined, 2)).toEqual(['weapon'])
    expect(jamSlotsOf(['jam:tool', 'jam:tool', 'jam:defense', 'jam:weapon'], 2)).toEqual(['tool', 'defense'])
    expect(jamSlotsOf(['jam:tool', 'jam:defense'], 0)).toEqual(['tool'])
    expect(jamSlotsOf(['jam:nope'], 3)).toEqual(['weapon'])
  })
})
