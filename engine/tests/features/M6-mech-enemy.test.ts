// M6-mech-enemy：敵方的機甲（dev/work/M6-mech-enemy.md；ENEMIES 11.1～11.4、4.3 節；COMBAT_SYSTEM 9.3 節；ITEMS 14.2 節；CRAFTING 15.3 節；dev/adr/0021 第二節、W6～W10、W13）。
// 內容用測試自帶的最小假資料：ENEMIES 11.4 八款（女武神、咲、花冠、野馬、御劍、聖騎士、拼裝機、殘骸）的骨架、機甲武器與兵種，不寫進 engine/data。
// 機體的容器（掛上、溢出、回灌、停機）是核心的，機甲自己的規則（啟動、換檔、主砲）在 tests/features/M6-mech.test.ts；這一張只測敵方的單位來源、AI、招牌、殘骸與掉落。

import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, Change, ContentPack, Feature, Kernel, Report } from '../../src'
import { readyFeatures } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { enemiesFeature, mechScrapItem } from '../../src/features/enemies'
import { lootProblems } from '../../src/features/enemies/loot'
import { ACTIVATE_ROUND, DEFAULT_MECH_RULES, MAIN_GUN_SCORE, mainGunScore, mechFeature, mechRules } from '../../src/features/mech'
import { frameProblems, mechExt, ruleProblems } from '../../src/features/mech/model'
import { gearBlocks } from '../../src/features/mech/model'
import { peekAi } from '../../src/features/mech/traits'
import { TEST_COMBAT, makeBattleGame, makeGame, observed, playOut } from '../../src/testkit'
import type { Arena } from '../helpers/battle'
import { TEST_STATUSES, arena, one, raw } from '../helpers/battle'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const SKILLS = [['firearms', 'reflex'], ['brawl', 'body'], ['composure', 'resolve'], ['piloting', 'reflex'], ['mechanics', 'tech'], ['sync', 'resolve']].map(([id, attr]) => ({ id: id!, name: id!, attr: attr!, desc: `${id}。` }))
const WEAPON_CLASSES = [
  { id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' },
  { id: 'lmg', name: '輕機槍', dice: 4, type: 'physical', range: [3, 6], mag: 3, cover_mult: 1, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' },
  { id: 'blade', name: '刃臂', dice: 4, type: 'physical', range: [1, 1], cover_mult: 0, pierce: 2, traits: ['melee'], attr: 'body', skill: 'brawl' },
]
const item = (id: string, name: string) => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free' })
const ITEMS = [item(mechScrapItem('mf_valkyrie_4'), '女武神殘件'), item(mechScrapItem('mf_saki_4'), '戰姬機殘件'), item('it_actuator', '致動器')]

const weapon = (id: string, name: string, o: Rec): Rec => ({ id, name, class: 'lmg', grade: 3, dice: 4, type: 'physical', range: [3, 6], cover_mult: 1, ...o })
const MECH_WEAPONS = [
  weapon('mw_blade', '刃臂', { class: 'melee', range: [1, 1], cover_mult: 0, traits: ['melee', 'pierce'] }),
  weapon('mw_smg', '衝鋒機砲', { class: 'smg', dice: 3, range: [2, 5], mag: 3, cover_mult: 0.5 }),
  weapon('mw_particle', '粒子刃', { class: 'melee', grade: 4, type: 'thermal', range: [1, 1], cover_mult: 0, traits: ['melee', 'burn'] }),
  weapon('mw_cannon', '主砲', { class: 'heavy', grade: 4, dice: 8, type: 'thermal', range: [3, 7], mag: 1, cover_mult: 2, traits: ['blast', 'charge'], ap: 2 }),
  weapon('mw_cannon9', '主砲（花冠）', { class: 'heavy', grade: 5, dice: 9, type: 'thermal', range: [3, 7], mag: 1, cover_mult: 2, traits: ['blast', 'charge'], ap: 2 }),
  weapon('mw_twin_lmg', '雙聯輕機槍', { mag: 4, traits: ['sweep'] }),
  weapon('mw_rocket', '火箭莢艙', { class: 'heavy', dice: 7, range: [3, 7], mag: 1, cover_mult: 2, traits: ['blast'] }),
  weapon('mw_smart_rifle', '智慧步槍', { class: 'rifle', range: [3, 7], mag: 3, cover_mult: 0.5, traits: ['pierce', 'lockable'] }),
  weapon('mw_flying_sword', '飛劍', { class: 'smg', grade: 4, dice: 3, range: [1, 5], mag: 2, cover_mult: 0, traits: ['lockable'] }),
  weapon('mw_plasma', '電漿大劍', { class: 'melee', type: 'thermal', range: [1, 1], cover_mult: 0, traits: ['melee', 'burn'] }),
  weapon('mw_shotgun', '霰彈砲', { class: 'shotgun', dice: 5, range: [1, 3], mag: 2, cover_mult: 1.5, traits: ['push'] }),
  weapon('mw_chrome', '鉻改手砲', { class: 'shotgun', dice: 6, range: [1, 3], mag: 2, cover_mult: 1.5, traits: ['push'] }),
  weapon('mw_ram', '撞角', { class: 'melee', dice: 3, range: [1, 1], cover_mult: 0, traits: ['melee', 'push2'] }),
]
const frame = (id: string, name: string, o: Rec): Rec => ({ id, name, grade: 4, durability: 55, armor_bonus: 4, ap_bonus: 2, duration: '2+sync', hardpoints: [2, 2, 2], backlash: [10, 20, 30, 50], stock: ['mw_blade', 'mw_smg'], ...o })
const FRAMES = [
  frame('mf_valkyrie_4', '女武神', { brand: 'hizakura', durability: 49, armor_bonus: 3, hardpoints: [2, 1, 2], traits: ['resonance'] }),
  frame('mf_saki_4', '戰姬機「咲」', { brand: 'hizakura', stock: ['mw_particle', 'mw_cannon'], traits: ['show', 'open_deep'] }),
  frame('mf_hana_5', '戰姬機「花冠」', { brand: 'hizakura', grade: 5, durability: 68, armor_bonus: 3, stock: ['mw_particle', 'mw_cannon9'], traits: ['show', 'open_deep'] }),
  frame('mf_mustang_4', '野馬', { brand: 'starbelle', durability: 68, hardpoints: [2, 3, 1], backlash: [5, 15, 25, null], sync_cap: 'pilot-1', stock: ['mw_twin_lmg', 'mw_rocket'], traits: [{ id: 'tough', per_battle: 1 }, { unhackable_frame: true }] }),
  frame('mf_sword_4', '御劍', { brand: 'kunlun', stock: ['mw_smart_rifle', 'mw_flying_sword'], traits: ['spirit'] }),
  frame('mf_paladin_4', '聖騎士', { brand: 'blackspring', durability: 74, armor_bonus: 4, ap_bonus: 1, duration: 4, hardpoints: [1, 3, 1], backlash: [10, 10, null, null], stock: ['mw_plasma', 'mw_shotgun'], traits: ['external_link'] }),
  frame('mf_scrapper_4', '拼裝機', { brand: 'chrome', durability: 62, backlash: [35, 35, 35, 35], stock: ['mw_chrome', 'mw_ram'], traits: ['unstable'] }),
  frame('mf_echo_3', '回收者', { brand: 'junk', grade: 3, durability: 50, stock: ['mw_smg', 'mw_blade'], traits: ['echo_takeover'] }),
]

const foeData = (id: string, rank: string, more: Rec = {}): Rec & { id: string } => ({
  id, name: `測試${id}`, desc: '測試用的敵人。', faction: 'hizakura', rank, grades: [1, 5], kind: 'human',
  position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'lethal', weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0.3 }, ...more,
})
const mechFoe = (id: string, rank: string, mech: Rec, more: Rec = {}): Rec & { id: string } =>
  foeData(id, rank, { kind: 'mech', mech, loot: [{ mech_scrap: String(mech.frame) }], ...more })
const ENEMIES: Array<Rec & { id: string }> = [
  foeData('en_grunt', 'minion'),
  mechFoe('en_valkyrie', 'elite', { frame: 'mf_valkyrie_4' }),
  mechFoe('en_saki', 'boss', { frame: 'mf_saki_4' }, { mods: { layers: 1 } }),
  mechFoe('en_hana', 'boss', { frame: 'mf_hana_5' }, { mods: { layers: 1 } }),
  mechFoe('en_mustang', 'elite', { frame: 'mf_mustang_4' }),
  mechFoe('en_sword', 'elite', { frame: 'mf_sword_4' }),
  mechFoe('en_paladin', 'boss', { frame: 'mf_paladin_4' }),
  mechFoe('en_chrome', 'elite', { frame: 'mf_scrapper_4' }, { mods: { layers: 1, sink: 90 } }),
  foeData('en_wreck', 'elite', { kind: 'mech', hull: { id: 'hull_wreck', name: '戰姬殘骸', hp: { now: 50, max: 50 }, armor: 5, backlash: 0 }, weapons: [{ class: 'lmg' }, { class: 'blade' }], loot: [{ mech_scrap: 'mf_saki_4' }] }),
]
const PACK: ContentPack = {
  id: 'mech_enemy_test',
  content: {
    skill: SKILLS, weapon_class: WEAPON_CLASSES, faction: [{ id: 'hizakura', name: '緋櫻重工', short: '緋櫻', class: 'corp' }], item: ITEMS,
    battle_status: [...TEST_STATUSES, { id: 'link_down', name: '鏈路中斷', desc: '同步鏈路被打斷。', until: 'battle_end', kind: 'debuff' }],
    mech_weapon: MECH_WEAPONS, mech_frame: [...FRAMES, frame('mf_nowhere', 'x', {})], enemy: ENEMIES,
  } as unknown as ContentPack['content'],
}
/** PACK 換掉幾個內容種類。 */
const packWith = (content: Rec): ContentPack => ({ ...PACK, content: { ...PACK.content, ...content } as unknown as ContentPack['content'] })
const FEATURES = [TEST_COMBAT, enemiesFeature, mechFeature]
/** 真的 combat（有換武器 swap，花 1 點）：只有主砲的換武器那一條用它。 */
const REAL = [combatFeature, enemiesFeature, mechFeature]
void REAL
/** 不裝機甲功能的內容（沒有 mech_frame、mech_weapon 這兩個種類）。 */
function noMech(pack: ContentPack = PACK): ContentPack {
  const { mech_frame: _f, mech_weapon: _w, ...rest } = pack.content as Record<string, unknown>
  return { ...pack, content: rest as ContentPack['content'] }
}
const NO_MECH = noMech()

// ---- 場地 ----

const open = { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }
const ally = (i = 1, o: Rec = {}) => raw(one({ weapon: 'pistol', hp: { now: 400, max: 400 }, ...o } as never, i), i)
/** 我方四個高血量的人（站第 1～4 格），對給的敵人（真的敵人來源）；開在 IV 級。 */
function setupOf(foes: Array<string | Rec>, more: Partial<BattleSetup> = {}): BattleSetup {
  return {
    mode: 'meat', grade: 4, cover: open, allies: [ally(1), ally(2), ally(3), ally(4)] as never,
    foes: foes.map((f) => (typeof f === 'string' ? { from: 'enemy', id: f } : f)) as never, origin: { escapable: true, place: '測試用的整備場' }, ...more,
  }
}
function world(foes: Array<string | Rec>, o: { features?: Feature[]; more?: Partial<BattleSetup>; pack?: ContentPack; prepare?: (k: Kernel) => void } = {}): Arena {
  return arena(setupOf(foes, o.more), o.features ?? FEATURES, (k) => {
    o.prepare?.(k)
    k.content.loadPack(o.pack ?? PACK)
    readyFeatures(k)
  })
}
const def = (a: Arena, id: string) => a.k.battle.getAction(id)!
/** 核心的 ai.step 掛點（enemies 的士氣與 mech 的 AI 都在這裡）：回傳這一步有沒有人做了事。 */
const step = (a: Arena, u: BattleUnit): boolean => a.k.battle.emit('ai.step', { run: a.run(), unit: u })
/** 讓這個敵人行動點夠、不要先換位。 */
const rich = (u: BattleUnit, ap = 12) => { u.ap.now = u.ap.max = ap; u.uses['turn:ai_moved'] = 1 }
/** 一直走到沒事可做為止（最多 12 步）：回傳做了幾步。 */
function drain(a: Arena, u: BattleUnit, max = 12): number {
  let n = 0
  while (n < max && step(a, u)) n++
  return n
}
const nextRound = (a: Arena, to?: number) => {
  a.battle.round = to ?? a.battle.round + 1
}
/** 固定骰面：每顆 d6 是 d6 的值、亂數是 rand（0～1）。 */
function fixed<T extends { roll(count: number, sides: number): number[]; rand(): number }>(run: T, d6 = 3, rand = 0): T {
  run.roll = (count) => Array.from({ length: count }, () => d6)
  run.rand = () => rand
  return run
}
const textOf = (a: Arena, run = a.run()) => run.beats.map((b) => b.text).join('\n')
const gearOfUnit = (u: BattleUnit) => String(u.hull?.ext?.gear)

// ===================================================================================================================

describe('單位來源：kind: mech 的兵種變成單位', () => {
  it('寫 mech_ready（frame、grade 照骨架、sync 預設是機甲的級、traits 是骨架的招牌 id）；開打時沒有機體；不撤退', () => {
    const a = world(['en_valkyrie', 'en_mustang', 'en_paladin', 'en_chrome'])
    const [valk, mustang, paladin, chrome] = [a.foe(1), a.foe(2), a.foe(3), a.foe(4)]
    expect(valk.ext.mech_ready).toEqual({ frame: 'mf_valkyrie_4', grade: 4, sync: 4, traits: ['resonance'], source: 'enemy' })
    expect(mustang.ext.mech_ready).toEqual({ frame: 'mf_mustang_4', grade: 4, sync: 4, traits: ['tough', 'unhackable_frame'], source: 'enemy' })
    expect(paladin.ext.mech_ready).toMatchObject({ traits: ['external_link'] })
    expect(chrome.ext.mech_ready).toMatchObject({ traits: ['unstable'] })
    for (const u of [valk, mustang, paladin, chrome]) {
      expect(u.hull).toBeUndefined()
      expect(u.tags).toContain('mech')
      expect(u.ai?.neverFlee).toBe(true)
    }
    // 沒有 mech 欄位的 kind: mech 兵種：沒有 mech_ready，也不是殘骸
    const bare = world(['en_bare'], { pack: packWith({ enemy: [...ENEMIES, foeData('en_bare', 'elite', { kind: 'mech' })] }) })
    expect(bare.foe(1).ext.mech_ready).toBeUndefined()
    expect(bare.foe(1).hull).toBeUndefined()
  })

  it('mech.grade、mech.sync、mech.weapons 蓋掉預設；沒查到骨架（沒裝機甲功能）時等級用單位的、不丟錯', () => {
    const a = world([{ from: 'enemy', id: 'en_valkyrie' }])
    expect(a.foe(1).ext.mech_ready).toMatchObject({ grade: 4, sync: 4 })
    const more = mechFoe('en_custom', 'elite', { frame: 'mf_valkyrie_4', grade: 3, sync: 5, weapons: ['mw_blade'] })
    const b = world(['en_custom'], { pack: packWith({ enemy: [...ENEMIES, more] }) })
    expect(b.foe(1).ext.mech_ready).toEqual({ frame: 'mf_valkyrie_4', grade: 3, sync: 5, weapons: ['mw_blade'], traits: ['resonance'], source: 'enemy' })
    // 不裝 mech：骨架查不到，等級用單位的（IV）、招牌是空的
    const c = world(['en_valkyrie'], { features: [TEST_COMBAT, enemiesFeature], pack: NO_MECH })
    expect(c.foe(1).ext.mech_ready).toEqual({ frame: 'mf_valkyrie_4', grade: 4, sync: 4, traits: [], source: 'enemy' })
  })

  it('機師本人的生命 ×0.7、傷害 ×0.8（規則表 mech_rule.pilot 可以改）；同級同位階的一般敵人不受影響', () => {
    const plain = foeData('en_plain_elite', 'elite')
    const a = world(['en_plain_elite', 'en_valkyrie'], { pack: packWith({ enemy: [...ENEMIES, plain] }) })
    const [p, v] = [a.foe(1), a.foe(2)]
    expect(v.hp!.max).toBe(Math.round(p.hp!.max * 0.7))
    expect(v.hp!.now).toBe(v.hp!.max)
    expect(v.dmgMult.hp).toBeCloseTo(p.dmgMult.hp * 0.8, 10)
    expect(v.dmgMult.load).toBeCloseTo(p.dmgMult.load * 0.8, 10)
    const b = world(['en_plain_elite', 'en_valkyrie'], {
      pack: packWith({ enemy: [...ENEMIES, plain], mech_rule: [{ id: 'default', pilot: { hp: 0.5, dmg: 1 } }] }),
    })
    expect(b.foe(2).hp!.max).toBe(Math.round(b.foe(1).hp!.max * 0.5))
    expect(b.foe(2).dmgMult.hp).toBeCloseTo(b.foe(1).dmgMult.hp, 10)
    expect(mechRules(b.k).pilot).toEqual({ hp: 0.5, dmg: 1 })
    expect(DEFAULT_MECH_RULES.pilot).toEqual({ hp: 0.7, dmg: 0.8 })
    expect(DEFAULT_MECH_RULES.eject_chance).toBe(50)
    expect(ruleProblems({ id: 'default', pilot: { hp: 5 } }).join()).toMatch(/pilot\.hp/)
    expect(ruleProblems({ id: 'default', pilot: { speed: 1 } }).join()).toMatch(/pilot\.speed/)
    expect(ruleProblems({ id: 'default', eject_chance: 120 }).join()).toMatch(/eject_chance/)
  })

  it('外接鏈路（聖騎士）：機師沒有橋——沒有感載、標籤 unbridged，神經類的傷害打不到他', () => {
    const a = world(['en_paladin', 'en_valkyrie'])
    const [pal, valk] = [a.foe(1), a.foe(2)]
    expect(pal.load).toBeUndefined()
    expect(pal.tags).toContain('unbridged')
    expect(valk.load).toBeDefined()
    expect(valk.tags).not.toContain('unbridged')
  })

  it('格式：mech 的欄位、frame 查得到 mech_frame、mech 與 hull 只能寫一個、殘骸只能是精英、只有 kind: mech 可以寫', () => {
    const loads = (e: Rec) => () => makeGame({ features: FEATURES, content: [packWith({ enemy: [...ENEMIES, e] })] })
    expect(loads(mechFoe('en_x', 'elite', { frame: 'mf_valkyrie_4' }))).not.toThrow()
    expect(loads(mechFoe('en_x', 'elite', { frame: 'mf_nothing' }))).toThrow(/mf_nothing/)
    expect(loads(mechFoe('en_x', 'elite', { frame: 'mf_valkyrie_4', weapons: ['mw_nothing'] }))).toThrow(/mw_nothing/)
    expect(loads(mechFoe('en_x', 'elite', { frame: '' }))).toThrow(/enemy\/en_x：.*mech\.frame/)
    expect(loads(mechFoe('en_x', 'elite', { frame: 'mf_valkyrie_4', grade: 6 }))).toThrow(/enemy\/en_x：.*mech\.grade/)
    expect(loads(mechFoe('en_x', 'elite', { frame: 'mf_valkyrie_4', sync: -1 }))).toThrow(/enemy\/en_x：.*mech\.sync/)
    expect(loads(mechFoe('en_x', 'elite', { frame: 'mf_valkyrie_4', weapons: [1] }))).toThrow(/enemy\/en_x：.*mech\.weapons/)
    expect(loads(mechFoe('en_x', 'elite', { frame: 'mf_valkyrie_4', speed: 1 }))).toThrow(/enemy\/en_x：.*mech\.speed/)
    expect(loads(mechFoe('en_x', 'elite', 'mf_valkyrie_4' as never))).toThrow(/enemy\/en_x：.*mech 要是/)
    expect(loads(foeData('en_x', 'elite', { mech: { frame: 'mf_valkyrie_4' } }))).toThrow(/enemy\/en_x：.*mech.*mech/)
    // 兩個都寫是錯誤
    const hull = { id: 'h', name: '機體', hp: { now: 10, max: 10 }, armor: 3, backlash: 0.2 }
    expect(loads(foeData('en_x', 'elite', { kind: 'mech', hull, mech: { frame: 'mf_valkyrie_4' } }))).toThrow(/enemy\/en_x：.*只能寫一個/)
    // 殘骸只能是精英
    expect(loads(foeData('en_x', 'elite', { kind: 'mech', hull }))).not.toThrow()
    expect(loads(foeData('en_x', 'boss', { kind: 'mech', hull }))).toThrow(/enemy\/en_x：.*rank 只能是 'elite'/)
    expect(loads(foeData('en_x', 'minion', { kind: 'mech', hull }))).toThrow(/enemy\/en_x：.*rank 只能是 'elite'/)
    // 不裝機甲功能：骨架查不到也載得進來（只是沒有啟動鈕）
    expect(() => makeGame({ features: [combatFeature, enemiesFeature], content: [NO_MECH] })).not.toThrow()
  })

  it('掉落的格式：{ mech_scrap, chance? }，不能和別的鍵混寫，chance 在 0～1', () => {
    expect(lootProblems({ loot: [{ mech_scrap: 'mf_valkyrie_4' }, { mech_scrap: 'mf_valkyrie_4', chance: 0.5 }] })).toEqual([])
    expect(lootProblems({ loot: [{ mech_scrap: '' }] }).join()).toMatch(/mech_scrap/)
    expect(lootProblems({ loot: [{ mech_scrap: 'x', chance: 2 }] }).join()).toMatch(/chance/)
    expect(lootProblems({ loot: [{ mech_scrap: 'x', item: 'y' }] }).join()).toMatch(/只能寫/)
    expect(lootProblems({ loot: [{ mech_scrap: 'x', qty: 2 }] }).join()).toMatch(/qty/)
  })
})

// ===================================================================================================================

describe('AI：啟動的時機（ENEMIES 11.3）', () => {
  it('精英第 2 輪啟動（第 1 輪不啟動）；啟動花 3 點行動點；做完才輪到別的', () => {
    const a = world(['en_valkyrie'])
    const v = a.foe(1)
    rich(v, 12)
    expect(a.battle.round).toBe(1)
    expect(ACTIVATE_ROUND).toEqual({ boss: 1, elite: 2, minion: 2 })
    expect(step(a, v)).toBe(false)
    expect(v.hull).toBeUndefined()
    nextRound(a, 2)
    expect(step(a, v)).toBe(true)
    expect(v.hull).toMatchObject({ id: 'mf_valkyrie_4', owner: 'mech' })
    expect(v.ap.now).toBe(9)
    expect(v.hull!.hp).toEqual({ now: 49, max: 49 })
    expect(v.hull!.turns).toBe(6)
    // 開場在標準檔；不再啟動第二次（這一場一次）
    expect(gearOfUnit(v)).toBe('standard')
    expect(mechExt(v)!.used).toBe(true)
  })

  it('首領第 1 輪就啟動', () => {
    const a = world(['en_saki'])
    const s = a.foe(1)
    rich(s)
    expect(step(a, s)).toBe(true)
    expect(s.hull).toMatchObject({ id: 'mf_saki_4' })
  })

  it('行動點付不起就不啟動，下一輪再問；條件不成立（太窄）也不啟動', () => {
    const a = world(['en_valkyrie'])
    const v = a.foe(1)
    nextRound(a, 2)
    v.ap.now = 2
    expect(step(a, v)).toBe(false)
    expect(v.hull).toBeUndefined()
    v.ap.now = 3
    expect(step(a, v)).toBe(true)
    const n = world(['en_valkyrie'], { more: { origin: { escapable: true, ext: { narrow: true } } } })
    nextRound(n, 2)
    rich(n.foe(1))
    expect(step(n, n.foe(1))).toBe(false)
    expect(n.foe(1).hull).toBeUndefined()
  })

  it('開打前就有傷的機體（durability_now）照樣啟動，從那個耐久起', () => {
    const a = world(['en_valkyrie'])
    const v = a.foe(1)
    rich(v)
    nextRound(a, 2)
    ;(v.ext.mech_ready as Rec).durability_now = 20
    expect(step(a, v)).toBe(true)
    expect(v.hull!.hp).toEqual({ now: 20, max: 49 })
    // 重損：持續少 1 回合
    expect(v.hull!.turns).toBe(5)
  })

  it('我方的機甲不歸這個 AI：source 是 own 的單位 AI 不替他啟動', () => {
    const a = world(['en_valkyrie'])
    const v = a.foe(1)
    ;(v.ext.mech_ready as Rec).source = 'own'
    rich(v)
    nextRound(a, 3)
    expect(step(a, v)).toBe(false)
    expect(v.hull).toBeUndefined()
  })

  it('拿掉 mech：kind: mech 的兵種是一個沒有啟動鈕的精英，整場照常打完', () => {
    const t = makeBattleGame({ features: [TEST_COMBAT, enemiesFeature], content: [NO_MECH], battle: setupOf(['en_valkyrie', 'en_wreck']), seed: 5 })
    expect(t.game.k.battle.getAction('mech.activate')).toBeUndefined()
    const foes = Object.values(t.game.state.battle!.units).filter((u) => u.side === 'foe')
    expect(foes[0]!.ext.mech_ready).toBeDefined()
    const r = playOut(t.game)
    expect(['win', 'lose']).toContain(r.outcome)
    expect(foes.every((u) => !u.hull || u.hull.owner === 'mech')).toBe(true)
  })
})

// ===================================================================================================================

describe('AI：換檔（耐久低於一半換深、緋櫻換全、星旗退淺、每輪最多一次）', () => {
  /** 啟動好的敵人（已經在第 2 輪、行動點很多）。 */
  function active(id: string, mech?: Rec) {
    const a = world([mech ? { from: 'enemy', id, ...mech } : id])
    const u = a.foe(1)
    rich(u)
    nextRound(a, 2)
    expect(step(a, u)).toBe(true)
    return { a, u }
  }

  it('機體耐久低於一半：換深檔；之後不再換；高於一半不換', () => {
    const { a, u } = active('en_valkyrie')
    expect(drain(a, u)).toBeLessThanOrEqual(3)
    expect(gearOfUnit(u)).toBe('standard')
    u.hull!.hp.now = 25
    expect(step(a, u)).toBe(false)
    expect(gearOfUnit(u)).toBe('standard')
    u.hull!.hp.now = 24
    expect(step(a, u)).toBe(true)
    expect(gearOfUnit(u)).toBe('deep')
    expect(u.hull!.backlash).toBeCloseTo(0.3, 10)
    // 每輪最多一次：同一輪不再換；已經是深檔，下一輪也不換
    u.hull!.hp.now = 10
    expect(step(a, u)).toBe(false)
    nextRound(a)
    expect(step(a, u)).toBe(false)
    expect(gearOfUnit(u)).toBe('deep')
  })

  it('緋櫻的機師：餘韻到承受層數 −1 換全檔（要同步 5；同步 4 開不了全檔就留在原檔）；星旗退到淺檔；其他牌子不動', () => {
    // 同步 5 的緋櫻機師
    const hi = active('en_valkyrie', { })
    ;(hi.u.ext.mech_ready as Rec).sync = 5
    hi.u.layers = hi.u.layersMax - 2
    expect(step(hi.a, hi.u)).toBe(false)
    hi.u.layers = hi.u.layersMax - 1
    expect(step(hi.a, hi.u)).toBe(true)
    expect(gearOfUnit(hi.u)).toBe('full')
    // 同步 4：全檔要同步 5（CORE_RULES 第 5 節），開不了，AI 不硬開
    const lo = active('en_valkyrie')
    lo.u.layers = lo.u.layersMax - 1
    expect(gearBlocks(lo.a.run(), lo.u, 'full').join()).toMatch(/5/)
    expect(step(lo.a, lo.u)).toBe(false)
    expect(gearOfUnit(lo.u)).toBe('standard')
    // 星旗（野馬）退到淺檔
    const star = active('en_mustang')
    star.u.layers = star.u.layersMax - 1
    expect(step(star.a, star.u)).toBe(true)
    expect(gearOfUnit(star.u)).toBe('shallow')
    // 骨架淺檔 5%，回灌最低 10%（CORE_RULES 第 5 節的夾值）
    expect(star.u.hull!.backlash).toBeCloseTo(0.1, 10)
    // 其他牌子（御劍：崑崙）餘韻再高也不換
    const other = active('en_sword')
    other.u.layers = other.u.layersMax - 1
    expect(step(other.a, other.u)).toBe(false)
    expect(gearOfUnit(other.u)).toBe('standard')
  })
})

// ===================================================================================================================

describe('AI：主砲（兩格兩個人 4 分、一個人 2.5 分、剛被打掉武裝臂不用）', () => {
  /** 咲（首領、第 1 輪）：啟動、開場深檔、手上換主砲、充能。我方站第 1～4 格。 */
  function saki(slots: number[] = [1, 2, 3, 4]) {
    const a = world(['en_saki'])
    // 只留指定格的人（其他的移出戰場）
    for (const u of Object.values(a.battle.units)) if (u.side === 'ally' && !slots.includes(u.slot)) u.out = 'down'
    const s = a.foe(1)
    rich(s)
    return { a, s }
  }

  it('分數：兩格裡兩個人 4、一個人 2.5、沒人 0；同分取小的格', () => {
    const { a, s } = saki([1, 2, 4])
    expect(MAIN_GUN_SCORE).toEqual({ two: 4, one: 2.5 })
    expect(mainGunScore(a.run(), s)).toEqual({ score: 4, cells: 1 })
    a.battle.units.a2!.out = 'down'
    expect(mainGunScore(a.run(), s)).toEqual({ score: 2.5, cells: 1 })
    a.battle.units.a1!.out = 'down'
    expect(mainGunScore(a.run(), s)).toEqual({ score: 2.5, cells: 3 })
    a.battle.units.a4!.out = 'down'
    expect(mainGunScore(a.run(), s)).toEqual({ score: 0 })
  })

  it('第 1 輪：啟動（開深檔）→ 換主砲 → 充能標出兩個人的兩格 → 換回刃；下一輪：換主砲 → 開火打那兩格', () => {
    const { a, s } = saki([1, 2])
    expect(step(a, s)).toBe(true)
    expect(gearOfUnit(s)).toBe('deep')
    expect(step(a, s)).toBe(true)
    expect(s.weapons[s.wield]!.id).toBe('mw_cannon')
    expect(step(a, s)).toBe(true)
    expect(mechExt(s)!.charge).toEqual({ side: 'ally', cells: [1, 2], round: 1, weapon: 'mw_cannon' })
    // 這一輪才充好：把主砲收起來（一般的攻擊不會被擋）
    expect(step(a, s)).toBe(true)
    expect(s.weapons[s.wield]!.id).toBe('mw_particle')
    expect(step(a, s)).toBe(false)
    // 下一輪：開火
    nextRound(a)
    const hp = [a.ally(1).hull?.hp ?? a.ally(1).hp!.now, a.ally(2).hp!.now]
    s.uses['turn:ai_moved'] = 1
    expect(step(a, s)).toBe(true)
    expect(s.weapons[s.wield]!.id).toBe('mw_cannon')
    const run = a.run()
    expect(a.k.battle.emit('ai.step', { run, unit: s })).toBe(true)
    expect(mechExt(s)!.charge).toBeUndefined()
    expect(s.weapons.find((w) => w.id === 'mw_cannon')!.mag!.now).toBe(0)
    expect(textOf(a, run)).toMatch(/齊射/)
    expect(hp.length).toBe(2)
  })

  it('標出的兩格人換走了就落空', () => {
    const { a, s } = saki([1, 2])
    drain(a, s)
    expect(mechExt(s)!.charge!.cells).toEqual([1, 2])
    nextRound(a)
    // 兩個人都退出了
    a.battle.units.a1!.out = 'down'
    a.battle.units.a2!.out = 'down'
    s.uses['turn:ai_moved'] = 1
    const before = [a.ally(1).hp!.now, a.ally(2).hp!.now]
    step(a, s)
    const run = a.run()
    a.k.battle.emit('ai.step', { run, unit: s })
    expect(textOf(a, run)).toMatch(/打在空地上/)
    expect([a.ally(1).hp!.now, a.ally(2).hp!.now]).toEqual(before)
  })

  it('剛被打掉一隻武裝臂（被打掉的回合之後的第一個自己的回合）不用主砲；再下一個回合又用', () => {
    const { a, s } = saki([1, 2])
    expect(step(a, s)).toBe(true) // 啟動
    expect(s.weapons[s.wield]!.id).toBe('mw_particle')
    // 瞄準的要害打中武裝臂：隨機壞一件，這裡固定壞第一件（粒子刃）
    const run = fixed(a.run(), 3, 0)
    run.attack(a.ally(1), s, { aimed: true, autoCrit: true, natural: 15, hullPart: 'arm' })
    expect(s.hull!.off).toEqual(['mw_particle'])
    const lost = peekAi(s).arm_turn!
    expect(lost).toBe(s.uses.turns ?? 0)
    expect(step(a, s)).toBe(false)
    expect(mechExt(s)!.charge).toBeUndefined()
    // 他自己的回合又開始了兩次（被打掉之後的第一個回合已經過去），又用主砲
    s.uses.turns = lost + 2
    expect(step(a, s)).toBe(true)
    expect(s.weapons[s.wield]!.id).toBe('mw_cannon')
    expect(step(a, s)).toBe(true)
    expect(mechExt(s)!.charge).toBeDefined()
  })

  it('主砲被打掉了就沒有主砲可用；沒有彈匣不充能；淺檔不能用進階動作（機甲自己擋）', () => {
    const { a, s } = saki([1, 2])
    step(a, s)
    s.hull!.off = ['mw_cannon']
    expect(step(a, s)).toBe(false)
    s.hull!.off = []
    s.weapons.find((w) => w.id === 'mw_cannon')!.mag!.now = 0
    expect(step(a, s)).toBe(false)
    s.weapons.find((w) => w.id === 'mw_cannon')!.mag!.now = 1
    // 淺檔：充能灰掉，AI 手上換了主砲也充不了
    a.run().patchHull(s, { ext: { gear: 'shallow' } })
    drain(a, s)
    expect(mechExt(s)!.charge).toBeUndefined()
  })
})

// ===================================================================================================================

describe('逃生艙（W7）：機師第二次起每次過載之後擲 mech_rule.eject_chance', () => {
  function pilot(id = 'en_valkyrie', extra: Rec = {}) {
    const ent = mechFoe('en_pod', 'elite', { frame: 'mf_valkyrie_4' }, extra)
    const a = world(['en_pod'], { pack: packWith({ enemy: [...ENEMIES, ent] }) })
    const u = a.foe(1)
    rich(u)
    u.layersMax = 9
    nextRound(a, 2)
    expect(step(a, u)).toBe(true)
    expect(id).toBeTruthy()
    return { a, u }
  }
  const overload = (a: Arena, u: BattleUnit, rand: number) => fixed(a.run(), 3, rand).overload(u)

  it('第一次過載不擲；第二次起每次擲：擲中（亂數 < 50%）彈出（機甲以逃生艙解除）、機師逃走；不中就留在場上', () => {
    const { a, u } = pilot()
    overload(a, u, 0)
    expect(u.out).toBeUndefined()
    expect(u.hull).toBeDefined()
    expect(peekAi(u).overloads).toBe(1)
    // 第二次：亂數 0.8 ≥ 50%，不中
    overload(a, u, 0.8)
    expect(u.out).toBeUndefined()
    expect(u.hull).toBeDefined()
    expect(peekAi(u).overloads).toBe(2)
    // 第三次：亂數 0.2，中了
    const ends: string[] = []
    a.k.battle.on('hull.end', 'test', ({ why }) => { ends.push(why) })
    const run = fixed(a.run(), 3, 0.2)
    run.overload(u)
    expect(u.out).toBe('fled')
    expect(u.hull).toBeUndefined()
    expect(ends).toEqual(['eject'])
    expect(run.beats.some((b) => b.text.includes('逃生艙'))).toBe(true)
  })

  it('契約人（有 contract 標籤）不彈；機甲沒掛著（還沒啟動）也沒有逃生艙；規則表的機率可以改', () => {
    const { a, u } = pilot('x', { traits: ['contract'] })
    expect(u.tags).toContain('contract')
    overload(a, u, 0)
    overload(a, u, 0)
    overload(a, u, 0)
    expect(u.out).toBeUndefined()
    expect(u.hull).toBeDefined()
    // 還沒啟動
    const b = world(['en_valkyrie'])
    const v = b.foe(1)
    v.layersMax = 9
    overload(b, v, 0)
    overload(b, v, 0)
    overload(b, v, 0)
    expect(v.out).toBeUndefined()
    // 機率改成 0：怎麼擲都不彈
    const c = world(['en_valkyrie'], { pack: packWith({ mech_rule: [{ id: 'default', eject_chance: 0 }] }) })
    const w = c.foe(1)
    rich(w)
    w.layersMax = 9
    nextRound(c, 2)
    step(c, w)
    overload(c, w, 0)
    overload(c, w, 0)
    overload(c, w, 0)
    expect(w.out).toBeUndefined()
  })
})

// ===================================================================================================================

describe('招牌', () => {
  /** 啟動好的敵人（第 2 輪）；回傳場地與那個敵人。 */
  function on(id: string, mech?: Rec, prepare?: (k: Kernel) => void) {
    const a = world([mech ? { from: 'enemy', id, ...mech } : id], { prepare })
    const u = a.foe(1)
    rich(u)
    nextRound(a, 2)
    expect(step(a, u)).toBe(true)
    return { a, u }
  }
  const hitMod = (a: Arena, u: BattleUnit) => a.run().mods('hit', u).reduce((s, p) => s + p.value, 0)

  it('耐操（野馬）：每場一次，瞄準的要害本來會打中部位，改成普通的命中；第二次就照打；回灌每檔少 5%（骨架 5／15／25）', () => {
    const { a, u } = on('en_mustang')
    expect(u.hull!.ext!.traits).toEqual(['tough', 'unhackable_frame'])
    expect(u.hull!.backlash).toBeCloseTo(0.15, 10)
    // 第一次：武裝臂的要害 → 普通的命中（沒有武器被打掉、重創的記號拿掉）
    const r1 = fixed(a.run(), 3, 0)
    const res1 = r1.attack(a.ally(1), u, { aimed: true, autoCrit: true, natural: 15, hullPart: 'arm' })
    expect(res1.wound).toBe(false)
    expect(u.hull!.off ?? []).toEqual([])
    expect(textOf(a, r1)).toMatch(/耐操/)
    expect(peekAi(u).tough).toBe(1)
    // 一般的命中（沒有要害）不耗：要害才算
    const r2 = fixed(a.run(), 3, 0)
    r2.attack(a.ally(1), u, { aimed: true, natural: 8 })
    expect(peekAi(u).tough).toBe(1)
    // 第二次：每場一次，用完了，照打
    const r3 = fixed(a.run(), 3, 0)
    r3.attack(a.ally(1), u, { aimed: true, autoCrit: true, natural: 15, hullPart: 'arm' })
    expect(u.hull!.off).toHaveLength(1)
    expect(peekAi(u).tough).toBe(1)
  })

  it('耐操：沒有耐操的機甲（女武神）同樣的一擊照打；per_battle 可以寫 2', () => {
    const { a, u } = on('en_valkyrie')
    fixed(a.run(), 3, 0).attack(a.ally(1), u, { aimed: true, autoCrit: true, natural: 15, hullPart: 'arm' })
    expect(u.hull!.off).toHaveLength(1)
    const twice = foeData('en_tough2', 'elite', { kind: 'mech', mech: { frame: 'mf_tough2' } })
    const pack = packWith({ enemy: [...ENEMIES, twice], mech_frame: [...FRAMES, frame('mf_tough2', '二連耐', { traits: [{ id: 'tough', per_battle: 2 }] })] })
    const b = world(['en_tough2'], { pack })
    const t = b.foe(1)
    rich(t)
    nextRound(b, 2)
    step(b, t)
    for (let i = 0; i < 2; i++) fixed(b.run(), 3, 0).attack(b.ally(1), t, { aimed: true, autoCrit: true, natural: 15, hullPart: 'arm' })
    expect(t.hull!.off ?? []).toEqual([])
    fixed(b.run(), 3, 0).attack(b.ally(1), t, { aimed: true, autoCrit: true, natural: 15, hullPart: 'arm' })
    expect(t.hull!.off).toHaveLength(1)
  })

  it('共鳴（女武神）：兩台一起換檔（跟著換的不算它們這一輪的換檔）；只有一台時單獨換；沒共鳴的不跟', () => {
    const a = world(['en_valkyrie', 'en_valkyrie', 'en_sword'])
    const [v1, v2, sw] = [a.foe(1), a.foe(2), a.foe(3)]
    nextRound(a, 2)
    for (const u of [v1, v2, sw]) { rich(u); expect(step(a, u)).toBe(true) }
    expect([gearOfUnit(v1), gearOfUnit(v2), gearOfUnit(sw)]).toEqual(['standard', 'standard', 'standard'])
    // 一台耐久低於一半，換深檔：另一台跟著換，御劍沒有共鳴不跟
    v1.hull!.hp.now = 10
    expect(step(a, v1)).toBe(true)
    expect([gearOfUnit(v1), gearOfUnit(v2), gearOfUnit(sw)]).toEqual(['deep', 'deep', 'standard'])
    expect(mechExt(v1)!.shifted_round).toBe(2)
    expect(mechExt(v2)!.shifted_round).toBeUndefined()
    expect(v2.hull!.backlash).toBeCloseTo(0.3, 10)
    // 跟著換的那一台這一輪還可以自己換檔
    expect(a.k.battle.getAction('mech.shift')!.blocks!(a.run(), v2)).toEqual([])
    // 只有一台共鳴：單獨換檔不出錯
    const solo = on('en_valkyrie')
    solo.u.hull!.hp.now = 10
    expect(step(solo.a, solo.u)).toBe(true)
    expect(gearOfUnit(solo.u)).toBe('deep')
  })

  it('公演（咲）：條件 live_on 有人註冊而且成立時命中與豁免 +2；沒人註冊、或不成立都不加', () => {
    const none = on('en_saki')
    const base = hitMod(none.a, none.u)
    expect(none.a.run().mods('hit', none.u).some((p) => p.label === '公演')).toBe(false)
    // 有人註冊：成立 +2，不成立 +0
    let live = false
    const reg = (k: Kernel) => k.conditions.register({ kind: 'live_on', owner: 'test', validate: () => [], test: () => live, describe: () => '直播中' })
    const { a, u } = on('en_saki', undefined, reg)
    const off = hitMod(a, u)
    live = true
    expect(hitMod(a, u)).toBe(off + 2)
    expect(a.run().mods('save', u).some((p) => p.label === '公演' && p.value === 2)).toBe(true)
    live = false
    expect(hitMod(a, u)).toBe(off)
    expect(off).toBe(base)
    // 沒有招牌的（女武神）直播也不加
    const v = on('en_valkyrie', undefined, reg)
    live = true
    expect(v.a.run().mods('hit', v.u).some((p) => p.label === '公演')).toBe(false)
  })

  it('器靈（御劍）：機甲武器命中 +1；沒有器靈的不加；機體解除之後不加', () => {
    const { a, u } = on('en_sword')
    expect(a.run().mods('hit', u).filter((p) => p.label === '器靈')).toEqual([{ label: '器靈', value: 1, source: 'mech' }])
    expect(u.hull!.ext!.traits).toContain('spirit')
    const v = on('en_valkyrie')
    expect(v.a.run().mods('hit', v.u).some((p) => p.label === '器靈')).toBe(false)
    a.run().dropHull(u, 'manual')
    expect(a.run().mods('hit', u).some((p) => p.label === '器靈')).toBe(false)
  })

  it('外接鏈路（聖騎士）：回灌固定 10%（換檔、電磁都不變）、只開淺與標準、單位標籤 external_link、機體固定 4 回合', () => {
    const { a, u } = on('en_paladin')
    expect(u.tags).toContain('external_link')
    expect(u.hull!.turns).toBe(4)
    expect(u.hull!.backlash).toBeCloseTo(0.1, 10)
    expect(gearBlocks(a.run(), u, 'deep').length).toBeGreaterThan(0)
    expect(gearBlocks(a.run(), u, 'full').length).toBeGreaterThan(0)
    expect(gearBlocks(a.run(), u, 'shallow')).toEqual([])
    // 機體耐久低於一半也不換深（開不了）；退到淺檔（骨架 10%）仍然固定 10%
    u.hull!.hp.now = 10
    expect(step(a, u)).toBe(false)
    a.run().patchHull(u, { backlash: 0.5 })
    fixed(a.run(), 3, 0).attack(a.ally(1), u, { natural: 15 })
    expect(u.hull!.backlash).toBeCloseTo(0.1, 10)
    // 電磁打中也不升檔
    const run = fixed(a.run(), 3, 0)
    u.hull!.hp.now = 60
    const hp0 = u.hull!.hp.now
    run.damage(u, 6, 'em', a.ally(1))
    expect(u.hull!.hp.now).toBeLessThan(hp0)
    expect(u.hull!.backlash).toBeCloseTo(0.1, 10)
  })

  it('不穩（拼裝機）：回灌固定 35%；自然 1 時那件武器炸掉（進 off）；敵人不加沉溺，己方每次啟動沉溺 +2', () => {
    const { a, u } = on('en_chrome')
    expect(u.hull!.backlash).toBeCloseTo(0.35, 10)
    expect(u.sink).toBe(0)
    // 機甲武器擲出自然 1：炸掉那一件（手上拿的 mw_chrome）
    const w = u.weapons[u.wield]!
    expect(w.id).toBe('mw_chrome')
    const run = fixed(a.run(), 3, 0)
    run.attack(u, a.ally(1), { natural: 1 })
    expect(u.hull!.off).toEqual(['mw_chrome'])
    expect(textOf(a, run)).toMatch(/炸掉/)
    // 拳頭與沒擲到 1 的不炸
    fixed(a.run(), 3, 0).attack(u, a.ally(1), { natural: 12 })
    expect(u.hull!.off).toEqual(['mw_chrome'])
    // 己方（source: own）啟動：沉溺 +2
    const mine = world([{ from: 'enemy', id: 'en_chrome' }])
    const m = mine.foe(1)
    ;(m.ext.mech_ready as Rec).source = 'own'
    m.control = 'player'
    rich(m)
    const sink0 = m.sink
    def(mine, 'mech.activate').run(mine.run(), m, null, { action: 'mech.activate' })
    expect(m.hull).toBeDefined()
    expect(m.sink).toBe(sink0 + 2)
    expect(u.sink).toBe(0)
  })

  it('殘響（回收者）：啟動時 d6，1 殘響接手第一回合（記號）、6 持續 +1 回合、其他沒事', () => {
    const scav = foeData('en_scav', 'elite', { kind: 'mech', mech: { frame: 'mf_echo_3' } })
    const pack = packWith({ enemy: [...ENEMIES, scav] })
    const go = (d6: number) => {
      const a = world(['en_scav'], { pack })
      const u = a.foe(1)
      rich(u)
      nextRound(a, 2)
      const run = fixed(a.run(), d6, 0)
      const def = a.k.battle.getAction('mech.activate')!
      def.run(run, u, null, { action: 'mech.activate' })
      return { a, u, run }
    }
    const one_ = go(1)
    expect(peekAi(one_.u).takeover).toBe(2)
    expect(textOf(one_.a, one_.run)).toMatch(/殘響接手/)
    const six = go(6)
    expect(six.u.hull!.turns).toBe(2 + 3 + 1)
    expect(peekAi(six.u).takeover).toBeUndefined()
    const mid = go(3)
    expect(mid.u.hull!.turns).toBe(5)
    expect(peekAi(mid.u).takeover).toBeUndefined()
  })

  it('開場深檔（咲、花冠）：啟動的那一回合直接開深檔，不算換檔（同一輪還能換一次）；野馬的檔位上限是標準', () => {
    const { a, u } = on('en_saki')
    expect(gearOfUnit(u)).toBe('deep')
    expect(u.hull!.backlash).toBeCloseTo(0.3, 10)
    expect(mechExt(u)!.shifted_round).toBeUndefined()
    expect(a.k.battle.getAction('mech.shift')!.blocks!(a.run(), u)).toEqual([])
    const hana = on('en_hana')
    expect(gearOfUnit(hana.u)).toBe('deep')
    expect(hana.u.hull!.turns).toBe(2 + 5)
    // 野馬（pilot-1）最高標準檔，深檔開不了
    const mustang = on('en_mustang')
    expect(gearBlocks(mustang.a.run(), mustang.u, 'deep').length).toBeGreaterThan(0)
    // 沒有 open_deep 的（女武神）開在標準
    const v = on('en_valkyrie')
    expect(gearOfUnit(v.u)).toBe('standard')
  })

  it('blast 的非主砲武器（野馬的火箭莢艙）：打目標之後，後面一格（沒人就前面一格）的人也被打一次，不另外花彈匣、不再擴散；沒有 blast 的不波及', () => {
    const { a, u } = on('en_mustang')
    const hits: string[] = []
    // 波及的那一擊在外面這一擊的 attack.after 處理中打的，所以先記到：順序不重要，排好再看
    a.k.battle.on('attack.after', 'test', ({ attacker, target }) => { if (attacker === u) hits.push(target.id) })
    // 手上拿火箭莢艙（第二把）：打第 1 格的人，第 2 格的人也被打
    u.wield = 1
    const pod = u.weapons[1]!
    expect(pod.id).toBe('mw_rocket')
    const mag = pod.mag!.now
    fixed(a.run(), 3, 0).attack(u, a.ally(1), { natural: 15 })
    expect([...hits].sort()).toEqual(['a1', 'a2'])
    expect(pod.mag!.now).toBe(mag - 1)
    // 站最後一格的人：後面沒人，前面一格的人被波及
    hits.length = 0
    pod.mag!.now = 1
    fixed(a.run(), 3, 0).attack(u, a.ally(4), { natural: 15 })
    expect([...hits].sort()).toEqual(['a3', 'a4'])
    // 只剩一個人：沒有人被波及
    hits.length = 0
    for (const i of [2, 3, 4]) a.ally(i).out = 'down'
    pod.mag!.now = 1
    fixed(a.run(), 3, 0).attack(u, a.ally(1), { natural: 15 })
    expect(hits).toEqual(['a1'])
    // 雙聯輕機槍沒有 blast：不波及
    for (const i of [2, 3, 4]) delete a.ally(i).out
    hits.length = 0
    u.wield = 0
    fixed(a.run(), 3, 0).attack(u, a.ally(1), { natural: 15 })
    expect(hits).toEqual(['a1'])
  })

  it('機體駭不了（unhackable_frame）：招牌 id 記在機體的 ext.traits，反制那一邊讀', () => {
    const { u } = on('en_mustang')
    expect(u.hull!.ext!.traits).toContain('unhackable_frame')
    const v = on('en_valkyrie')
    expect(v.u.hull!.ext!.traits).not.toContain('unhackable_frame')
  })

  it('骨架格式：招牌可以是字串、{ id, 參數 }、{ 鍵: true }；不認得的招牌略過、不擋載入', () => {
    expect(frameProblems(FRAMES[3] as never)).toEqual([])
    const a = world(['en_valkyrie'], {
      pack: packWith({ mech_frame: [...FRAMES, frame('mf_odd', '怪', { traits: ['mystery', { id: 'nobody', x: 1 }] })] }),
    })
    expect(a.foe(1)).toBeDefined()
  })
})

// ===================================================================================================================

describe('墳場的殘骸（W8）', () => {
  it('開打就掛著機體（owner mech、不倒數）、沒有機師：沒有感載、標籤 unbridged；武器用單位自己的', () => {
    const a = world(['en_wreck'])
    const w = a.foe(1)
    expect(w.hull).toMatchObject({ id: 'hull_wreck', name: '戰姬殘骸', owner: 'mech', hp: { now: 50, max: 50 }, armor: 5 })
    expect(w.hull!.turns).toBeUndefined()
    expect(w.load).toBeUndefined()
    expect(w.tags).toContain('unbridged')
    expect(w.ext.enemies).toMatchObject({ wreck: true })
    expect(w.weapons.map((x) => x.class)).toEqual(['lmg', 'blade'])
    // 機甲的行動對它沒有啟動鈕（沒有 mech_ready）
    expect(def(a, 'mech.activate').has!(a.run(), w)).toBe(false)
    // 過了很多輪也不會時間到
    for (let i = 0; i < 12; i++) { a.battle.round += 1; a.k.battle.emit('turn.start', { run: a.run(), unit: w }) }
    expect(w.hull).toBeDefined()
  })

  it('它的回合照一般敵人的 AI 打（mech 的 AI 不碰它）；一般的傷害全打在機體上，神經類打不到', () => {
    const a = world(['en_wreck'])
    const w = a.foe(1)
    rich(w)
    nextRound(a, 3)
    expect(step(a, w)).toBe(false)
    const run = fixed(a.run(), 3, 0)
    run.damage(w, 10, 'physical', a.ally(1))
    expect(w.hull!.hp.now).toBeLessThan(50)
    expect(w.hp!.now).toBe(w.hp!.max)
    const r2 = a.run()
    const before = w.hull!.hp.now
    const out = r2.damage(w, 10, 'neural', a.ally(1))
    expect(out.dealt).toBe(0)
    expect(w.hull!.hp.now).toBe(before)
  })

  it('機體歸零就整具倒下（out: down）；打掉鏈路（link_down）就停下（out: disabled），任何一個行動做完之後馬上看', () => {
    const a = world(['en_wreck', 'en_wreck'])
    const [w1, w2] = [a.foe(1), a.foe(2)]
    // 打爛
    const run = fixed(a.run(), 3, 0)
    run.damage(w1, 999, 'physical', a.ally(1))
    expect(w1.hull).toBeUndefined()
    expect(w1.out).toBe('down')
    // 鏈路被打掉：狀態 link_down 放上去
    expect(w2.out).toBeUndefined()
    a.run().applyStatus(w2, 'link_down')
    expect(w2.out).toBeUndefined()
    a.k.battle.emit('action.done', { run: a.run(), unit: a.ally(1), action: 'shoot', tags: [], target: null, input: { action: 'shoot' }, cost: { ap: 1 }, base: { ap: 1 } })
    expect(w2.out).toBe('disabled')
    expect(textOf(a)).toBeDefined()
  })

  it('link_down 在它自己的回合（ai.step）也會停下；沒有那個狀態的殘骸不受影響', () => {
    const a = world(['en_wreck', 'en_valkyrie'])
    const [w, v] = [a.foe(1), a.foe(2)]
    a.run().applyStatus(w, 'link_down')
    a.run().applyStatus(v, 'link_down')
    expect(step(a, w)).toBe(true)
    expect(w.out).toBe('disabled')
    // 機師的機甲不是殘骸：link_down 是反制的別的後果（不停下）
    nextRound(a, 3)
    rich(v)
    step(a, v)
    expect(v.out).toBeUndefined()
  })

  it('停下的殘骸算打贏了的敵人：照 loot 掉東西（out disabled 也算）', async () => {
    const t = makeBattleGame({ features: [TEST_COMBAT, enemiesFeature], content: [NO_MECH], seed: 3, battle: setupOf(['en_wreck']) })
    const game = t.game
    const w = Object.values(game.state.battle!.units).find((u) => u.side === 'foe')!
    w.out = 'disabled'
    game.state.battle!.result = { outcome: 'win', text: '打完了。' }
    const { result, violations } = await observed(game, () => game.finishBattle())
    expect(violations).toEqual([])
    const report = result.reports.find((r) => r.action === 'battle.end') as Report
    const items = (report.changes as Array<Change & { id?: string }>).filter((c) => c.op === 'item').map((c) => c.id)
    expect(items).toEqual([mechScrapItem('mf_saki_4')])
  })
})

// ===================================================================================================================

describe('掉落：機甲殘件（mech_scrap_<骨架>）與其他的零件', () => {
  async function fight(ids: string[], pack: ContentPack = PACK, outs: Array<string | undefined> = []) {
    // 殘件的掉落不需要機甲功能：不裝 mech，內容也不帶 mech_frame、mech_weapon
    const t = makeBattleGame({ features: [TEST_COMBAT, enemiesFeature], content: [noMech(pack)], seed: 3, battle: setupOf(ids) })
    const game = t.game
    Object.values(game.state.battle!.units).filter((u) => u.side === 'foe').forEach((u, i) => { u.out = outs[i] ?? 'down' })
    game.state.battle!.result = { outcome: 'win', text: '打完了。' }
    const { result, violations } = await observed(game, () => game.finishBattle())
    expect(violations).toEqual([])
    const report = result.reports.find((r) => r.action === 'battle.end') as Report
    const changes = report.changes as Array<Change & { id?: string; qty?: number }>
    return { game, items: changes.filter((c) => c.op === 'item').map((c) => [c.id, c.qty] as [string, number]), lines: report.narration?.results ?? [] }
  }

  it('物品 id 慣例 mech_scrap_<骨架 id>：打贏之後機甲兵種給一件殘件（級跟著機甲）', async () => {
    expect(mechScrapItem('mf_valkyrie_4')).toBe('mech_scrap_mf_valkyrie_4')
    const r = await fight(['en_valkyrie'])
    expect(r.items).toEqual([['mech_scrap_mf_valkyrie_4', 1]])
    expect(r.lines.join()).toMatch(/女武神殘件/)
    const both = await fight(['en_valkyrie', 'en_saki'])
    expect(both.items.map((x) => x[0]).sort()).toEqual(['mech_scrap_mf_saki_4', 'mech_scrap_mf_valkyrie_4'])
  })

  it('殘件不算在位階的件數上限裡（外加）：精英另外的兩件照常掉；致動器等照資料的機率擲', async () => {
    const e = mechFoe('en_loot', 'elite', { frame: 'mf_valkyrie_4' }, { loot: [{ item: 'it_actuator', chance: 1 }, { mech_scrap: 'mf_valkyrie_4' }, { item: 'it_actuator', chance: 0 }] })
    const pack = packWith({ enemy: [...ENEMIES, e] })
    const r = await fight(['en_loot'], pack)
    expect(r.items).toEqual([['it_actuator', 1], ['mech_scrap_mf_valkyrie_4', 1]])
    // chance 寫 0：不掉；沒寫 chance：一定掉
    const none = mechFoe('en_loot0', 'elite', { frame: 'mf_valkyrie_4' }, { loot: [{ mech_scrap: 'mf_valkyrie_4', chance: 0 }] })
    expect((await fight(['en_loot0'], packWith({ enemy: [...ENEMIES, none] }))).items).toEqual([])
  })

  it('物品查不到（整備那一邊還沒定義）就略過、不丟錯；逃走的機師不掉', async () => {
    const e = mechFoe('en_lost', 'elite', { frame: 'mf_valkyrie_4' }, { loot: [{ mech_scrap: 'mf_nowhere' }] })
    const pack = packWith({ enemy: [...ENEMIES, e] })
    const r = await fight(['en_lost'], pack)
    expect(r.items).toEqual([])
    const fled = await fight(['en_valkyrie'], PACK, ['fled'])
    expect(fled.items).toEqual([])
  })
})

// ===================================================================================================================

describe('冒煙：一場徒步小隊對女武神（精英）＋戰姬機咲（首領）', () => {
  it('playOut 跑到結束不丟錯；兩台機甲都啟動過、咲開過主砲；不變式沒壞（三個種子）', async () => {
    for (const seed of [1, 2, 3]) {
      const test = makeBattleGame({ features: FEATURES, content: [PACK], seed, battle: setupOf(['en_valkyrie', 'en_saki'], { allies: [1, 2, 3, 4].map((i) => raw(one({ weapon: 'pistol' } as never, i), i)) as never }) })
      const mounted = new Set<string>()
      let fired = 0
      test.game.k.battle.on('hull.mount', 'test', ({ unit }) => { mounted.add(unit.enemy ?? '') })
      test.game.k.battle.on('action.done', 'test', ({ action }) => { if (action === 'mech.fire') fired++ })
      const r = playOut(test.game)
      expect(['win', 'lose']).toContain(r.outcome)
      const { violations } = await observed(test.game, () => test.game.finishBattle())
      expect(violations).toEqual([])
      expect([...mounted].sort()).toEqual(['en_saki', 'en_valkyrie'])
      expect(fired).toBeGreaterThan(0)
    }
  }, 60_000)

  it('同一個種子打兩次的結果一樣（AI 的決定都是可重播的）', () => {
    const run = () => {
      const test = makeBattleGame({ features: FEATURES, content: [PACK], seed: 9, battle: setupOf(['en_valkyrie', 'en_saki'], { allies: [1, 2, 3, 4].map((i) => raw(one({ weapon: 'pistol' } as never, i), i)) as never }) })
      return playOut(test.game)
    }
    expect(run()).toEqual(run())
  }, 60_000)
})
