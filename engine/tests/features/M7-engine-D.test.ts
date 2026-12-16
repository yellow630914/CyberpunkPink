// 驗收測試：dev/work/M7-engine-D.md（不變式 2275～2284）。零件的 fx 與 effects 合進成品、無人機物品、零件欄位表的 fx 與 style_tag、效果 item 給零件。
// 規格：ITEMS 2.13 節（數值鍵與句型）、3.2 節（無人機設計圖）；COMBAT_SYSTEM 9.1 節（放出：從快取格放一台）；EQUIPMENT 4.1 節；CORE_RULES 7.4 節（半顆骰 ＝ +2）；
// DATA 1.2、7.2、7.9、14.6 節；dev/adr/0039。內容一律是測試自帶的最小假資料（戰鬥狀態用 tests/helpers/battle 的 TEST_STATUSES）。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { AttackOpts, BattleUnit, ContentPack, Feature, ItemStack, WeaponFx } from '../../src'
import { BattleRun, WEAPON_FX_KEYS, attrMod, effectCtx, mergeWeaponFx, partsFx, productOf, weaponFxProblems } from '../../src'
import { allFeatures } from '../../src/features'
import { mergeFx } from '../../src/features/combat/fx'
import { equip, quickBlock, quickFor, unequip, weaponOf } from '../../src/features/gear'
import { EFFECT_ARGS, EFFECT_DEFAULTS } from '../../src/features/quest/convert'
import { quickDrones } from '../../src/features/summons/quick'
import { BATTLE_SETUPS, fixDice, makeGame } from '../../src/testkit'
import { TEST_STATUSES } from '../helpers/battle'

type Rec = Record<string, any>

// ---- 假資料 ----

const SKILLS = ['firearms', 'brawl', 'sync', 'piloting'].map((id) => ({ id, name: id, attr: id === 'brawl' ? 'body' : 'reflex', desc: `${id}。` }))
const WEAPONS = [
  { id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' },
  { id: 'shotgun', name: '霰彈槍', dice: 5, far: { beyond: 2, dice: 3 }, type: 'physical', range: [1, 4], mag: 2, cover_mult: 1.5, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' },
]
const bp = (id: string, cls: string, carry: string): Rec => ({ id, kind: 'weapon', class: cls, carry, name: id, desc: `${id}。`, brand: 'starbelle', grade: 1, legal: 'register', price: 100, size: 1, weight: 1, require: [{ type: 'barrel' }, { type: 'action' }], optional: [] })
const part = (id: string, type: string, more: Rec = {}): Rec => ({ id, name: id, type, material: 'mech', brand: 'starbelle', grade: 1, price: 100, legal: 'free', cells: 1, stats: {}, weight: 0, size: 1, state: 'new', ...more })
const BURN = { op: 'status', status: 'burning', turns: 2 }
const PARTS = [
  part('pt_action', 'action'),
  part('pt_barrel', 'barrel'),
  // 卡彈＋無聲（槍管）、炸膛（機構）：ITEMS 2.13「代價：卡彈（自然 1）」「代價：炸膛 1 顆」
  part('pt_barrel_jam', 'barrel', { name: '鐵管', fx: { on_use: { jam: 'natural1' }, silent: true } }),
  part('pt_action_bf', 'action', { name: '超頻機構', fx: { on_use: { backfire: { dice: 1 } }, hit: 1 } }),
  // 熱能、無視一半護甲、命中後燃燒
  part('pt_barrel_fire', 'barrel', { name: '熾焰槍管', fx: { type: 'thermal', armor_mult: 0.5, on_hit: [BURN] } }),
  part('pt_action_em', 'action', { name: '電磁機構', fx: { type: 'em', armor_mult: 0.5 } }),
  // 數值鍵：傷害 +1.5 顆（一顆骰＋半顆＝+2）、命中（accuracy）+2、代價 hit −1、遮蔽倍率 +0.5
  part('pt_barrel_big', 'barrel', { name: '寬口槍管', stats: { damage_dice: 1.5, accuracy: 2, cover_mult: 0.5 }, drawback: { hit: -1 } }),
  part('pt_barrel_weak', 'barrel', { name: '細槍管', stats: { damage_dice: -9, cover_mult: -5 } }),
  // 武器零件的 effects：追逐的檢定 +2（AG2）
  part('pt_action_chase', 'action', { name: '輕量機構', effects: [{ check: { tags: ['chase'] }, amount: 2 }] }),
  // 任務報酬的獨特零件（AUD-Q1）
  part('pt_unique', 'software', { name: '小夜燈', grade: 3 }),
  part('pt_skin', 'skin', { name: '蕾絲外皮', style_tag: 'goth' }),
]
const BLUEPRINTS = [bp('bp_pistol', 'pistol', 'side'), bp('bp_shotgun', 'shotgun', 'main')]
const ITEM = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free', ...more })
const ITEMS = [
  ITEM('drn_bee', '小蜂', { grade: 2, size: 2, drone: { kind: 'scout', grade: 2 } }),
  ITEM('drn_ghost', '幽靈', { drone: { kind: 'attack', grade: 1, net: true, ram: 1 } }),
  ITEM('it_junk', '廢鐵'),
]
const pack = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    skill: structuredClone(SKILLS), weapon_class: structuredClone(WEAPONS), battle_status: structuredClone(TEST_STATUSES) as Rec[],
    blueprint: structuredClone(BLUEPRINTS), part: structuredClone(PARTS), item: structuredClone(ITEMS),
  }
  patch(c)
  return { id: 'engine_d_test', content: c as unknown as ContentPack['content'] }
}
const made = (uid: string, blueprint: string, parts: Rec): ItemStack => ({ id: blueprint, qty: 1, data: { uid, parts } })
const INVENTORY = (): ItemStack[] => [
  made('g_jam', 'bp_pistol', { barrel: 'pt_barrel_jam', action: 'pt_action_bf' }),
  made('g_fire', 'bp_pistol', { barrel: 'pt_barrel_fire', action: 'pt_action' }),
  made('g_fire_em', 'bp_pistol', { barrel: 'pt_barrel_fire', action: 'pt_action_em' }),
  made('g_big', 'bp_pistol', { barrel: 'pt_barrel_big', action: 'pt_action' }),
  made('g_weak', 'bp_shotgun', { barrel: 'pt_barrel_weak', action: 'pt_action' }),
  made('g_big_sg', 'bp_shotgun', { barrel: 'pt_barrel_big', action: 'pt_action' }),
  made('g_chase', 'bp_pistol', { barrel: 'pt_barrel', action: 'pt_action_chase' }),
  made('g_plain', 'bp_pistol', { barrel: 'pt_barrel', action: 'pt_action' }),
  { id: 'drn_bee', qty: 2 }, { id: 'drn_ghost', qty: 1 }, { id: 'it_junk', qty: 1 },
]

/** 測試的替身：旗標 slot_taken 在時，副武器格被佔掉（gear.slots_taken）。另外記下每一擊 attack.before 之後的 opts（排在戰鬥的功能後面）。 */
const seen: AttackOpts[] = []
const STUB: Feature = {
  id: 'engine_d_stub',
  install(k) {
    k.hooks.on('gear.slots_taken', 'engine_d_stub', ({ state }) => (state.flags.slot_taken ? [{ slot: 'side', by: 'x', name: '別的東西', size: 1 }] : undefined))
    k.battle.on('attack.before', 'engine_d_stub', ({ opts }) => {
      seen.push(structuredClone(opts))
    })
  },
}
const make = (o: { pack?: ContentPack } = {}) =>
  makeGame({ features: [...allFeatures(), STUB], content: [o.pack ?? pack()], seed: 7, pc: { attrs: { reflex: 14, body: 12 }, skills: { firearms: 2, sync: 0 } }, patch: { inventory: INVENTORY() } }).game
type G = ReturnType<typeof make>
const wear = (g: G, uid: string, slot?: string) => g.commit(equip(g.k, g.state, 'pc', uid, slot))
const quick = (g: G, items: Array<{ item: string; qty: number }>) =>
  g.commit({ kind: 'system', action: 'gear.quick', location: {}, party: [], timeline: [], changes: [{ op: 'gear.quick', id: 'pc', items }], outcome: { result: 'ok', summary: '整理快取格。' } })
const fight = (g: G) => g.startBattle({ ...BATTLE_SETUPS.encounter(), allies: [{ from: 'actor', id: 'pc' }] })
const runOf = (g: G, dice: number[]) => fixDice(new BattleRun(g.k, g.state, g.state.battle!), [...dice, ...Array(80).fill(3)])
const me = (g: G): BattleUnit => g.state.battle!.units.a1!
const foe1 = (g: G): BattleUnit => Object.values(g.state.battle!.units).find((u) => u.side === 'foe')!
const commitChanges = (g: G, changes: unknown[]) =>
  g.commit({ kind: 'system', action: 'test', location: {}, party: [], timeline: [], changes: changes as never, outcome: { result: 'ok', summary: '測試。' } })

// ---- 2275 ----

describe('2275 fx 的鍵表與合併（core/content/fx.ts）', () => {
  it('鍵表一鍵一列；combat 的 mergeFx 就是核心的 mergeWeaponFx', () => {
    expect(Object.keys(WEAPON_FX_KEYS)).toEqual(['hit', 'dice', 'pierce', 'armor_mult', 'type', 'cover_mult_min', 'no_cover', 'silent', 'on_hit', 'on_use', 'suppress_dc', 'hp_dealt_pct'])
    expect(Object.values(WEAPON_FX_KEYS).every((d) => typeof d.check === 'function' && d.merge !== undefined)).toBe(true)
    expect(mergeFx).toBe(mergeWeaponFx)
  })

  it('一邊沒有回傳另一邊本身；數字相加、護甲倍率相乘、type 後面的為準、旗標有一個就算、on_hit 接起來、卡彈有一個就算、炸膛骰相加', () => {
    const a: WeaponFx = { hit: 1, dice: 1, pierce: 2, cover_mult_min: 0.5, armor_mult: 2, type: 'em', silent: true, on_hit: [BURN], on_use: { jam: 'natural1', backfire: { dice: 1 } } }
    const b: WeaponFx = { hit: 2, pierce: -1, cover_mult_min: 1, armor_mult: 1.5, type: 'thermal', no_cover: true, on_hit: [{ op: 'status', status: 'marked' }], on_use: { backfire: { dice: 2 } } }
    expect(mergeWeaponFx(a, undefined)).toBe(a)
    expect(mergeWeaponFx(undefined, b)).toBe(b)
    expect(mergeWeaponFx(a, b)).toEqual({
      hit: 3, dice: 1, pierce: 1, armor_mult: 3, type: 'thermal', cover_mult_min: 1.5, no_cover: true, silent: true,
      on_hit: [BURN, { op: 'status', status: 'marked' }], on_use: { jam: 'natural1', backfire: { dice: 3 } },
    })
    // 表外的鍵不合併；false 的旗標不留
    expect(mergeWeaponFx({ hit: 1, zz: 5 } as WeaponFx, { hit: 1, silent: false })).toEqual({ hit: 2 })
  })

  it('partsFx 照零件的順序合起來（複製，不動內容），都沒有寫是 undefined', () => {
    const fire = PARTS.find((p) => p.id === 'pt_barrel_fire')!
    const em = PARTS.find((p) => p.id === 'pt_action_em')!
    const got = partsFx([{ part: fire }, { part: em }])!
    expect(got).toEqual({ type: 'em', armor_mult: 0.25, on_hit: [BURN] })
    got.on_hit!.push({ op: 'x' })
    expect(fire.fx.on_hit).toEqual([BURN])
    expect(partsFx([{ part: PARTS[0]! }])).toBeUndefined()
  })
})

// ---- 2276 ----

describe('2276 零件 fx 的格式', () => {
  it('載入時：不是物件、不認得的鍵、型別不對都擋（訊息同戰鬥的 fxProblems）', () => {
    expect(weaponFxProblems(3)).toEqual([expect.stringMatching(/^要是物件（欄位：hit、dice/)])
    expect(weaponFxProblems({ pct: 1 })).toEqual([expect.stringMatching(/^不認得的欄位 pct（可以寫：/)])
    expect(weaponFxProblems({ on_use: { jam: 'always' } })).toEqual(['on_use：jam：「always」不在清單裡（可以寫：natural1）'])
    const bad = (fx: unknown) => () => make({ pack: pack((c) => c.part!.push(part('pt_bad', 'barrel', { fx }))) })
    expect(bad({ pct: 1 })).toThrow(/pt_bad.*fx：不認得的欄位 pct/)
    expect(bad({ type: 'plasma' })).toThrow(/pt_bad.*fx：type：「plasma」不在清單裡/)
    expect(bad({ on_use: { backfire: { dice: 0 } } })).toThrow(/pt_bad.*fx：on_use：backfire：dice：要是 1 以上的整數/)
  })

  it('ready：on_hit 每一筆用戰鬥的效果登錄表查（part/<id>：fx：on_hit：…）', () => {
    expect(() => make({ pack: pack((c) => c.part!.push(part('pt_bad', 'barrel', { fx: { on_hit: [{ op: 'no_such_op' }] } }))) })).toThrow(/part\/pt_bad：fx：on_hit：不認得的效果 no_such_op/)
    expect(() => make()).not.toThrow()
  })

  it('style_tag 不是不空的字串擋；是字串收', () => {
    expect(() => make({ pack: pack((c) => c.part!.push(part('pt_bad', 'skin', { style_tag: ' ' }))) })).toThrow(/style_tag 要是風格的 id/)
    const g = make()
    expect(g.k.content.get<Rec & { id: string }>('part', 'pt_skin')!.style_tag).toBe('goth')
  })
})

// ---- 2277 ----

describe('2277 零件的 fx 進武器（ITEMS 2.13 節）', () => {
  it('productOf 的 fx 照零件的順序合起來；組好的武器 ext.fx 是它；沒有零件寫就沒有', () => {
    const g = make()
    expect(productOf(g.k.content, 'bp_pistol', { parts: { barrel: 'pt_barrel_fire', action: 'pt_action_em' } })!.fx).toEqual({ type: 'em', armor_mult: 0.25, on_hit: [BURN] })
    expect(productOf(g.k.content, 'bp_pistol', { parts: { barrel: 'pt_barrel', action: 'pt_action' } })!).not.toHaveProperty('fx')
    expect(weaponOf(g.k, g.state, 'pc', 'g_jam').ext?.fx).toEqual({ hit: 1, silent: true, on_use: { jam: 'natural1', backfire: { dice: 1 } } })
    expect(weaponOf(g.k, g.state, 'pc', 'g_plain').ext?.fx).toBeUndefined()
  })

  it('實戰：自然 1 卡彈（彈匣清空、要換彈）、炸膛（自己受傷）；每一擊帶 silent 與命中 +1', () => {
    const g = make()
    wear(g, 'g_jam')
    fight(g)
    const u = me(g)
    expect(u.weapons[u.wield]!.id).toBe('g_jam')
    const hp = u.hp!.now
    seen.length = 0
    const run = runOf(g, [1, 6])
    run.attack(u, foe1(g))
    expect(seen[0]!.tags).toContain('silent')
    expect(seen[0]!.hit).toBe(1)
    expect(u.weapons[u.wield]!.mag!.now).toBe(0)
    expect(u.weapons[u.wield]!.ext?.jammed).toBe(true)
    expect(run.beats.map((b) => b.text).join('\n')).toMatch(/卡彈了[\s\S]*炸膛了/)
    expect(u.hp!.now).toBeLessThan(hp)
  })

  it('實戰：傷害類型、護甲倍率、命中後燃燒照零件；再裝特殊彈時兩份合併', () => {
    const g = make({ pack: pack((c) => c.item!.push(ITEM('am_ap', '穿甲彈', { category: 'ammo', ammo: { fits: ['pistol'], fx: { pierce: 2, armor_mult: 2 } } }))) })
    wear(g, 'g_fire')
    fight(g)
    const u = me(g)
    const t = foe1(g)
    seen.length = 0
    runOf(g, [20, 6, 6, 6, 6, 6, 6]).attack(u, t)
    expect(seen[0]).toMatchObject({ type: 'thermal', armorMult: 0.5 })
    expect(t.statuses.some((s) => s.id === 'burning')).toBe(true)
    u.weapons[u.wield]!.ammo = 'am_ap'
    seen.length = 0
    runOf(g, [20, 6, 6, 6, 6, 6, 6]).attack(u, t)
    expect(seen[0]).toMatchObject({ type: 'thermal', armorMult: 1, pierce: 2 })
  })
})

// ---- 2278 ----

describe('2278 數值鍵 damage_dice、accuracy、cover_mult', () => {
  it('damage_dice 的整數加骰、小數 ×4 加固定傷害（半顆 ＝ +2）；accuracy 加命中（hit 的代價照扣）；cover_mult 加遮蔽倍率', () => {
    const g = make()
    const w = weaponOf(g.k, g.state, 'pc', 'g_big')
    const base = weaponOf(g.k, g.state, 'pc', 'g_plain')
    expect(w.dice).toBe(base.dice + 1)
    expect(w.flat).toBe(base.flat + 2)
    expect(w.hit).toBe(attrMod(14) + 2 + 2 - 1)
    expect(w.coverMult).toBeCloseTo(0.25 + 0.5)
    // 遠距的骰也加
    const sg = weaponOf(g.k, g.state, 'pc', 'g_big_sg')
    expect([sg.dice, sg.far?.dice]).toEqual([6, 4])
  })

  it('骰數加完最少 1 顆（近距與遠距都是）；遮蔽倍率最少 0', () => {
    const g = make()
    const w = weaponOf(g.k, g.state, 'pc', 'g_weak')
    expect([w.dice, w.far?.dice, w.coverMult]).toEqual([1, 1, 0])
  })
})

// ---- 2279 ----

describe('2279 攜帶格武器的被動效果（AG2：零件的 effects 每一種零件都讀）', () => {
  const chase = (g: G) => g.k.passives.checkParts(g.state, 'pc', { skill: 'athletics', tags: ['chase'] })
  it('帶在攜帶格：零件的 effects 生效（label 是零件的名字）；只在背包裡、拿下來的不算', () => {
    const g = make()
    expect(chase(g)).toEqual([])
    wear(g, 'g_chase')
    expect(chase(g)).toEqual([expect.objectContaining({ value: 2, source: 'gear', label: '輕量機構' })])
    g.commit(unequip(g.k, g.state, 'pc', 'g_chase'))
    expect(chase(g)).toEqual([])
  })

  it('被別的功能佔掉的攜帶格（gear.slots_taken）那一把不算', () => {
    const g = make()
    wear(g, 'g_chase')
    g.state.flags.slot_taken = true
    expect(chase(g)).toEqual([])
  })
})

// ---- 2280 ----

describe('2280 item.drone 的格式', () => {
  const bad = (drone: unknown) => () => make({ pack: pack((c) => c.item!.push(ITEM('drn_bad', '壞的', { drone }))) })
  it('kind 五種、grade 1～4、net 布林、ram 0 以上整數、不認得的鍵擋', () => {
    expect(bad('scout')).toThrow(/drone 要是 \{ kind, grade, net\?, ram\? \}/)
    expect(bad({ kind: 'turret', grade: 1 })).toThrow(/drone\.kind 只能是 attack、shield、scout、medic、jammer/)
    expect(bad({ kind: 'scout', grade: 5 })).toThrow(/drone\.grade 要是 1～4/)
    expect(bad({ kind: 'scout', grade: 1, net: 'yes' })).toThrow(/drone\.net 要是布林值/)
    expect(bad({ kind: 'scout', grade: 1, ram: -1 })).toThrow(/drone\.ram 要是 0 以上的整數/)
    expect(bad({ kind: 'scout', grade: 1, hp: 30 })).toThrow(/drone 不認得的欄位 hp/)
    expect(bad({ kind: 'medic', grade: 4, net: false, ram: 0 })).not.toThrow()
  })
})

// ---- 2281 ----

describe('2281 快取格的無人機（COMBAT_SYSTEM 9.1 節）', () => {
  it('有 drone 的物品放得進快取格；沒有的照舊擋', () => {
    const g = make()
    expect(quickBlock(g.k, 'drn_bee')).toBeNull()
    expect(quickBlock(g.k, 'it_junk')).toMatch(/不能放進快取格/)
  })

  it('型號：qty 幾件就幾台；名字、物品 id 照物品；net 只有 true 才寫、ram 大於 0 才寫', () => {
    const g = make()
    expect(quickDrones(g.k.content, [{ item: 'drn_bee', qty: 2 }, { item: 'it_junk', qty: 1 }, { item: 'drn_ghost', qty: 1 }])).toEqual([
      { kind: 'scout', grade: 2, name: '小蜂', item: 'drn_bee' },
      { kind: 'scout', grade: 2, name: '小蜂', item: 'drn_bee' },
      { kind: 'attack', grade: 1, name: '幽靈', item: 'drn_ghost', net: true, ram: 1 },
    ])
  })

  it('開打時接進 ext.summons.drones（只做一次）；放得出去；放出不扣快取格', () => {
    const g = make()
    quick(g, [{ item: 'drn_bee', qty: 1 }, { item: 'drn_ghost', qty: 1 }])
    fight(g)
    const u = me(g)
    const drones = (u.ext.summons as Rec).drones as Rec[]
    expect(drones.map((d) => d.item)).toEqual(['drn_bee', 'drn_ghost'])
    // 再發一次 unit.ready 也不重複
    g.k.battle.emit('unit.ready', { run: new BattleRun(g.k, g.state, g.state.battle!), unit: u })
    expect(((u.ext.summons as Rec).drones as Rec[]).length).toBe(2)
    const b = g.state.battle!
    b.turn = b.order.indexOf(u.id)
    u.ap.now = u.ap.max
    u.control = 'player'
    // 現實只列沒帶 net 的那一台（索引 0）
    expect(g.battleAct({ action: 'drone.deploy', target: { side: 'ally', slot: 2 }, pick: { drone: 0 } }).status).toBe('applied')
    expect(g.state.battle!.overlays.filter((o) => o.owner === u.id)).toHaveLength(1)
    expect(u.quick).toEqual([{ item: 'drn_bee', qty: 1 }, { item: 'drn_ghost', qty: 1 }])
  })

  it('內海的戰場只帶 drone.net 是 true 的', () => {
    const g = make()
    expect(quickFor(g.k, [{ item: 'drn_bee', qty: 1 }, { item: 'drn_ghost', qty: 1 }], 'net')).toEqual([{ item: 'drn_ghost', qty: 1 }])
    expect(quickFor(g.k, [{ item: 'drn_bee', qty: 1 }, { item: 'drn_ghost', qty: 1 }], 'meat')).toHaveLength(2)
  })
})

// ---- 2282 ----

describe('2282 背包種類（ContentKindDef.bag）', () => {
  it('bagKinds：item 第一，有 part、construct、skin、quickhack；沒有 blueprint、deck', () => {
    const g = make()
    const kinds = g.k.content.bagKinds()
    expect(kinds[0]).toBe('item')
    expect(kinds).toEqual(expect.arrayContaining(['item', 'part', 'construct', 'skin', 'quickhack']))
    expect(kinds).not.toContain('blueprint')
    expect(kinds).not.toContain('deck')
    expect(g.k.content.bagEntry('pt_unique')).toMatchObject({ kind: 'part', entry: { name: '小夜燈' } })
    expect(g.k.content.bagEntry('drn_bee')?.kind).toBe('item')
    expect(g.k.content.bagEntry('bp_pistol')).toBeUndefined()
  })

  it('兩個背包種類有同一個 id：ready 擋（記在後面那一種）；和物品同名的一筆可以（物品目錄的那一面）', () => {
    expect(() => make({ pack: pack((c) => c.part!.push(part('it_junk', 'barrel'))) })).toThrow(/part\/it_junk：和 item 的 id 重複/)
    expect(() => make({ pack: pack((c) => c.part!.push(part('it_junk', 'barrel', { name: '廢鐵' }))) })).not.toThrow()
  })
})

// ---- 2283 ----

describe('2283 效果 item 給零件（AUDIT-quests AUD-Q1）', () => {
  it('["item", { id: <零件 id> }]：收、背包多一疊、白話用零件的名字', () => {
    const g = make()
    const r = g.k.effects.resolve([{ kind: 'item', id: 'pt_unique', qty: 1 }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(r.errors).toEqual([])
    expect(r.lines).toEqual(['拿到：小夜燈'])
    commitChanges(g, r.changes)
    expect(g.state.inventory.find((s) => s.id === 'pt_unique')).toEqual({ id: 'pt_unique', qty: 1 })
  })

  it('AI 給的：超過那一區的等級拿掉、一次最多 100 個（句子用零件的名字）；查不到的 id 擋', () => {
    const g = make()
    const cap = g.k.effects.resolve([{ kind: 'item', id: 'pt_unique', qty: 1 }], effectCtx(g.k, g.state, { source: 'ai', grade: 1 }))
    expect(cap.changes).toEqual([])
    expect(cap.clamps.map((c) => c.notice).join('')).toContain('小夜燈')
    const many = g.k.effects.resolve([{ kind: 'item', id: 'pt_skin', qty: 150 }], effectCtx(g.k, g.state, { source: 'ai', grade: 5 }))
    expect(many.changes).toEqual([{ op: 'item', id: 'pt_skin', qty: 100 }])
    expect(many.clamps.map((c) => c.notice).join('')).toContain('蕾絲外皮實際拿到 100 個')
    const none = g.k.effects.resolve([{ kind: 'item', id: 'pt_nothing', qty: 1 }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(none.errors.join('')).toMatch(/引用了不存在的物品：pt_nothing（背包放得下的種類 item、part.*裡都沒有）/)
  })

  it('has_item 的白話用零件的名字；任務轉換的參數表沒有 part', () => {
    const g = make()
    const ctx = { state: g.state, stats: g.k.stats } as never
    expect(g.k.conditions.explain({ kind: 'has_item', id: 'pt_unique' }, ctx)).toContain('小夜燈')
    expect(Object.keys(EFFECT_ARGS)).not.toContain('part')
    expect(Object.keys(EFFECT_DEFAULTS)).not.toContain('part')
  })
})

// ---- 2284 ----

describe('2284 欄位表', { tags: ['code'] }, () => {
  const table = (kind: string): Rec => JSON.parse(readFileSync(new URL(`../../data/schemas/${kind}.json`, import.meta.url), 'utf8'))
  it('part.json 有 fx（物件，寬鬆）與 style_tag（字串）', () => {
    const p = table('part').properties
    expect(p.fx).toMatchObject({ type: 'object', 'x-cpp': { widget: 'json' } })
    expect(p.fx['x-cpp'].lenient).toEqual(expect.any(String))
    expect(p.style_tag).toMatchObject({ type: 'string' })
    expect(p.effects['x-cpp'].help).toContain('所有零件都讀')
  })
  it('item.json 有 drone：kind 五種、grade 1～4、net、ram、不收多的鍵', () => {
    const d = table('item').properties.drone
    expect(d.properties.kind.enum).toEqual(['attack', 'shield', 'scout', 'medic', 'jammer'])
    expect([d.properties.grade.minimum, d.properties.grade.maximum]).toEqual([1, 4])
    expect(d.properties.net.type).toBe('boolean')
    expect(d.properties.ram).toMatchObject({ type: 'integer', minimum: 0 })
    expect(d.required).toEqual(['kind', 'grade'])
    expect(d.additionalProperties).toBe(false)
  })
})
