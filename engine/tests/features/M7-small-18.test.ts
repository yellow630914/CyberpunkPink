// M7-small-18：服裝的後續。外套的藏匿量、少數件的護甲 +1、透明外套與網襪、衣櫃（dress）的套裝認服裝、賣掉穿著的那件再買回來不會自己穿回去。
// 規格：ITEMS 7.1 節「小屬性」（讀，不改）；EQUIPMENT 第 2、3、5、6.1 節；dev/work/M7-small-16.md 後續 4～7；dev/work/M7-small-18.md；dev/adr/0073；不變式 2692～2696。
// 內容：測試自帶的幾件假服裝，不讀正式包（正式包的結構由 tools/import/tests/test_m7_small_18.py 與 check-pack 查）。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Game, Report, ReportDraft } from '../../src'
import { ContentError, effectCtx } from '../../src'
import { characterFeature } from '../../src/features/character'
import { armorOf, concealment, dressPickOptions, equip, equipBlock, gearFeature, gearOf, styleOf, unequip } from '../../src/features/gear'
import { clothingBlueprint } from '../../src/features/gear/model'
import { TEST_COMBAT, makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const clothing = (id: string, name: string, f: Rec): Rec => ({ id, name, desc: `${name}。`, category: 'clothing', grade: 1, size: 1, legal: 'free', price: 100, ...f })
const gun = (id: string, size: number): Rec => ({ id: `bp_${id}`, kind: 'weapon', name: id, desc: `${id}。`, brand: 'starbelle', grade: 1, legal: 'free', price: 100, size, weight: 1, require: [], optional: [], class: 'gun', carry: size >= 3 ? 'main' : 'side' })

const ITEMS = [
  clothing('wear_s18_top', '連帽T', { covers: ['upper'], exposure: 0, style: { tag: 'street', value: 1 } }),
  clothing('wear_s18_pants', '長褲', { covers: ['lower'], exposure: 0 }),
  clothing('wear_s18_jacket', '機能夾克', { covers: ['outer'], conceal: 3 }),
  clothing('wear_s18_trench', '風衣', { covers: ['outer'], long: true, conceal: 5 }),
  clothing('wear_s18_habit', '修女服', { covers: ['upper', 'lower'], conceal: 3 }),
  clothing('wear_s18_clear', '透明雨衣', { covers: ['outer'], see_through: true, exposure: 0 }),
  clothing('wear_s18_vest', '執事背心', { covers: ['upper'], armor: 1, style: { tag: 'maid', value: 1 } }),
  clothing('wear_s18_maid', '家政課女僕服', { covers: ['upper', 'lower'], armor: 1, style: { tag: 'maid', value: 1 } }),
  clothing('wear_s18_fishnet', '大網眼網襪', { tags: ['acc:leg'], exposure: 1, style: { tag: 'club', value: 1 }, size: 0 }),
  clothing('wear_s18_socks', '白襪', { tags: ['acc:leg'], style: { tag: 'sakura', value: 1 }, size: 0 }),
  clothing('wear_s18_shoes', '帆布鞋', { covers: ['shoes'] }),
  clothing('wear_s18_tank', '露肩背心', { covers: ['upper'], exposure: 1 }),
  { id: 'it_s18_ring', name: '戒指', desc: '一枚戒指。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:any'] },
  { id: 'it_s18_holster', name: '槍套腿帶', desc: '綁在大腿外側。', category: 'accessory', grade: 1, size: 0, legal: 'free', tags: ['acc:leg'], conceal: 1 },
]
const PACK: ContentPack = {
  id: 's18',
  content: {
    skill: [{ id: 'firearms', name: '射擊', attr: 'reflex', desc: '射擊。' }],
    weapon_class: [{ id: 'gun', name: '槍', dice: 6, type: 'physical', range: [3, 6], mag: 3, cover_mult: 1, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }],
    blueprint: [gun('pistol1', 1), gun('pistol2', 1), gun('smg', 2), gun('rifle', 3), gun('sniper', 4)],
    item: ITEMS,
  } as unknown as ContentPack['content'],
}

const step = (changes: Change[], action = 'test.step'): ReportDraft => ({
  kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})

function rig(inventory: Rec[] = [], features: Game['features'] = [characterFeature, gearFeature, TEST_COMBAT]) {
  const { game } = makeGame({ features, content: [PACK], pc: { attrs: { body: 12 } }, patch: { inventory, time: { day: 3, hour: 10, minute: 0 } } as never })
  return game
}
type G = ReturnType<typeof rig>

const own = (...ids: string[]): Rec[] => ids.map((id) => ({ id, qty: 1 }))
const made = (uid: string, blueprint: string): Rec => ({ id: blueprint, qty: 1, data: { uid, parts: {} } })
const wear = (g: G, id: string): void => {
  expect(equipBlock(g.k, g.state, 'pc', id), id).toBeNull()
  g.commit(equip(g.k, g.state, 'pc', id))
}
const have = (g: G, id: string): number => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)
const give = (g: G, id: string, qty: number): Report[] => g.commit(step([{ op: 'item', id, qty }], 'test.item'))
const carry = (g: G, slot: 'main' | 'side', uid: string): void => {
  g.commit(step([{ op: 'gear.slot', id: 'pc', group: 'carry', slot, item: uid }]))
}

// ===================================================================================================================
// 1. 外套的藏匿量
// ===================================================================================================================

describe('不變式 2692：服裝物品的 conceal 進藏匿量——外套敞開減半（捨去、最少 1）、扣上全額；沒穿外套是 1；取最大的一件', () => {
  it('沒穿外套 1；短外套（3）、長外套（5）敞開時是 1、2，扣上是 3、5', () => {
    const g = rig([...own('wear_s18_jacket', 'wear_s18_trench'), made('u_p1', 'bp_pistol1')])
    expect(concealment(g.k, g.state, 'pc').capacity).toBe(1)
    wear(g, 'wear_s18_jacket')
    expect(gearOf(g.state, 'pc').coat).toBe('open')
    expect(concealment(g.k, g.state, 'pc').capacity).toBe(1) // floor(3 / 2) = 1
    g.commit(step([{ op: 'gear.coat', id: 'pc', coat: 'closed' }]))
    expect(concealment(g.k, g.state, 'pc').capacity).toBe(3)
    wear(g, 'wear_s18_trench')
    expect(concealment(g.k, g.state, 'pc').capacity).toBe(5)
    g.commit(step([{ op: 'gear.coat', id: 'pc', coat: 'open' }]))
    expect(concealment(g.k, g.state, 'pc').capacity).toBe(2) // floor(5 / 2)
  })

  it('藏好與露在外面：長外套（5）藏得下大小 3 的步槍加大小 2 的衝鋒槍；沒穿外套（1）藏不住步槍；大小 4 的一律藏不了', () => {
    const g = rig([...own('wear_s18_trench'), made('u_rifle', 'bp_rifle'), made('u_smg', 'bp_smg'), made('u_sniper', 'bp_sniper')])
    carry(g, 'main', 'u_rifle')
    carry(g, 'side', 'u_smg')
    let c = concealment(g.k, g.state, 'pc')
    expect(c.shown.sort()).toEqual(['u_rifle', 'u_smg'])
    wear(g, 'wear_s18_trench')
    g.commit(step([{ op: 'gear.coat', id: 'pc', coat: 'closed' }]))
    c = concealment(g.k, g.state, 'pc')
    expect(c.capacity).toBe(5)
    expect(c.hidden.sort()).toEqual(['u_rifle', 'u_smg'])
    expect(c.shown).toEqual([])
    carry(g, 'main', 'u_sniper')
    expect(concealment(g.k, g.state, 'pc').shown).toContain('u_sniper')
  })

  it('不是外套的服裝也提供藏匿量（修女服 3），取身上最大的一件；外套格以外的不減半', () => {
    const g = rig(own('wear_s18_habit', 'wear_s18_jacket'))
    wear(g, 'wear_s18_habit')
    expect(concealment(g.k, g.state, 'pc').capacity).toBe(3)
    wear(g, 'wear_s18_jacket') // 外套敞開 → 1；修女服 3 還在，取最大
    expect(concealment(g.k, g.state, 'pc').capacity).toBe(3)
  })

  it('飾品的 conceal 仍然加在總量上（槍套腿帶 +1）', () => {
    const g = rig(own('it_s18_holster', 'wear_s18_trench'))
    wear(g, 'it_s18_holster')
    expect(concealment(g.k, g.state, 'pc').capacity).toBe(2)
    wear(g, 'wear_s18_trench')
    g.commit(step([{ op: 'gear.coat', id: 'pc', coat: 'closed' }]))
    expect(concealment(g.k, g.state, 'pc').capacity).toBe(6)
  })

  it('沒寫 conceal 的服裝不提供藏匿量；conceal 讀進服裝的設計圖', () => {
    const g = rig(own('wear_s18_top'))
    wear(g, 'wear_s18_top')
    expect(concealment(g.k, g.state, 'pc').capacity).toBe(1)
    expect((clothingBlueprint(g.k, 'wear_s18_trench') as Rec).conceal).toBe(5)
    expect((clothingBlueprint(g.k, 'wear_s18_top') as Rec).conceal).toBeUndefined()
  })
})

// ===================================================================================================================
// 2. 護甲 +1
// ===================================================================================================================

describe('不變式 2693：服裝物品的 armor 當那一件的護甲；身上最高的一件算全身，不疊；沒寫是 0', () => {
  it('穿上家政課女僕服（armor 1）：全身護甲 1、衍生數值 armor 1；脫下回到 0', () => {
    const g = rig(own('wear_s18_maid', 'wear_s18_top'))
    wear(g, 'wear_s18_top')
    expect(armorOf(g.k, g.state, 'pc')).toBe(0)
    wear(g, 'wear_s18_maid')
    expect(armorOf(g.k, g.state, 'pc')).toBe(1)
    expect(g.k.stats.stat(g.state, 'pc', 'armor')).toBe(1)
    g.commit(unequip(g.k, g.state, 'pc', 'wear_s18_maid'))
    expect(armorOf(g.k, g.state, 'pc')).toBe(0)
  })

  it('兩件 armor 1 的不疊（執事背心＋女僕服換下背心後還是 1）；有護甲的算「威脅感」', () => {
    const g = rig(own('wear_s18_vest', 'wear_s18_maid'))
    wear(g, 'wear_s18_vest')
    expect(armorOf(g.k, g.state, 'pc')).toBe(1)
    expect(styleOf(g.k, g.state, 'pc').threat).toBe(1)
    wear(g, 'wear_s18_maid') // 連身換下上身與下身的東西
    expect(armorOf(g.k, g.state, 'pc')).toBe(1)
  })

  it('載入時 conceal、armor、see_through 的格式與只有服裝能寫會擋下', () => {
    const bad = (f: Rec, category = 'clothing'): ContentError | null => {
      const pack = { id: 's18_bad', content: { item: [{ ...clothing('wear_s18_bad', '壞掉的', { ...(category === 'clothing' ? { covers: ['upper'] } : {}), ...f }), category }] } } as unknown as ContentPack
      try {
        makeGame({ features: [characterFeature, gearFeature, TEST_COMBAT], content: [PACK, pack] })
        return null
      } catch (e) {
        return e as ContentError
      }
    }
    expect(bad({ armor: -1 })?.message).toContain('armor（護甲）要是 0 以上的整數')
    expect(bad({ conceal: 1.5 })?.message).toContain('conceal（藏匿量）要是 0 以上的整數')
    expect(bad({ see_through: 'yes' })?.message).toContain('see_through 要是 true 或 false')
    expect(bad({ armor: 1 }, 'tool')?.message).toContain('armor、see_through 只有服裝')
    expect(bad({ conceal: 1 }, 'tool')?.message).toContain('conceal 只有服裝（category: clothing）與飾品能寫')
    expect(bad({ armor: 1, conceal: 2 })).toBeNull()
  })
})

// ===================================================================================================================
// 3. 透明外套與網襪
// ===================================================================================================================

describe('不變式 2694：透明外套（see_through）扣上也不蓋住底下；腿格上的襪的 exposure 在腿看得到時加在下身那一側', () => {
  it('一般短外套扣上：上身被蓋住、曝露度 0；透明外套扣上：上身看得到、曝露度照底下算', () => {
    const g = rig(own('wear_s18_top', 'wear_s18_jacket', 'wear_s18_clear'))
    wear(g, 'wear_s18_top')
    wear(g, 'wear_s18_jacket')
    g.commit(step([{ op: 'gear.coat', id: 'pc', coat: 'closed' }]))
    expect(styleOf(g.k, g.state, 'pc').seen.filter((p) => p.group === 'worn').map((p) => p.id)).toEqual(['wear_s18_jacket'])
    wear(g, 'wear_s18_clear') // 換下夾克
    const s = styleOf(g.k, g.state, 'pc')
    expect(s.seen.filter((p) => p.group === 'worn').map((p) => p.id)).toEqual(['wear_s18_top', 'wear_s18_clear'])
  })

  it('底下是曝露度 1 的背心、沒穿內衣（真空 → 2）：一般外套扣上 0；透明外套扣上還是 2', () => {
    const g = rig(own('wear_s18_tank', 'wear_s18_pants', 'wear_s18_jacket', 'wear_s18_clear'))
    wear(g, 'wear_s18_tank')
    wear(g, 'wear_s18_pants')
    expect(styleOf(g.k, g.state, 'pc').exposure).toBe(2)
    wear(g, 'wear_s18_jacket')
    g.commit(step([{ op: 'gear.coat', id: 'pc', coat: 'closed' }]))
    expect(styleOf(g.k, g.state, 'pc').exposure).toBe(0)
    wear(g, 'wear_s18_clear')
    expect(styleOf(g.k, g.state, 'pc').exposure).toBe(2)
    // 透明外套不當外套算：藏匿量也沒有（沒寫 conceal），扣上或敞開都是 1
    expect(concealment(g.k, g.state, 'pc').capacity).toBe(1)
  })

  it('網襪（exposure 1）戴在腿格：下身一側加 1（上下身都是 0 → 1）；一般的襪不加；長外套扣上、腿看不到時不算', () => {
    const g = rig(own('wear_s18_top', 'wear_s18_pants', 'wear_s18_fishnet', 'wear_s18_socks', 'wear_s18_trench'))
    wear(g, 'wear_s18_top')
    wear(g, 'wear_s18_pants')
    expect(styleOf(g.k, g.state, 'pc').exposure).toBe(0)
    wear(g, 'wear_s18_socks')
    expect(styleOf(g.k, g.state, 'pc').exposure).toBe(0)
    wear(g, 'wear_s18_fishnet') // 腿格只有一格，換下白襪
    expect(gearOf(g.state, 'pc').acc.leg).toBe('wear_s18_fishnet')
    expect(styleOf(g.k, g.state, 'pc').exposure).toBe(1)
    wear(g, 'wear_s18_trench')
    g.commit(step([{ op: 'gear.coat', id: 'pc', coat: 'closed' }]))
    expect(styleOf(g.k, g.state, 'pc').exposure).toBe(0) // 長外套扣上：腿看不到，不再加
    g.commit(step([{ op: 'gear.coat', id: 'pc', coat: 'open' }]))
    expect(styleOf(g.k, g.state, 'pc').exposure).toBe(1)
  })
})

// ===================================================================================================================
// 4. 衣櫃（dress）的套裝認服裝
// ===================================================================================================================

describe('不變式 2695：dress 的 items 與 pick 認服裝物品；鎖借來的服裝能存、能套用、到期換回；after: keep 留下的是沒有實例資料的服裝', () => {
  const fx = (g: G, effects: Rec[]): { errors: string[]; reports: Report[] } => {
    const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
    const errors = g.k.effects.validate(effects as never, ctx)
    if (errors.length > 0) return { errors, reports: [] }
    const res = g.k.effects.resolve(effects as never, ctx)
    if (res.errors.length > 0) return { errors: res.errors, reports: [] }
    return { errors: [], reports: g.commit({ ...step(res.changes, 'test.fx'), outcome: { result: 'ok', summary: res.lines.join('') } }) }
  }
  const dressFx = (e: Rec): Rec => ({ kind: 'dress', by: '老闆', until: 'manual', ...e })

  it('驗證收服裝物品（寫了 covers 的、戴在飾品格的襪）；不認識的服裝（沒有 covers）與非服裝的物品擋下', () => {
    const g = rig()
    expect(fx(g, [dressFx({ items: [{ item: 'wear_s18_maid' }, { item: 'wear_s18_socks' }] })]).errors).toEqual([])
    const bad = fx(g, [dressFx({ items: [{ item: 'wear_s18_noroom' }] })]).errors
    expect(bad.join('')).toContain('查不到 wear_s18_noroom')
  })

  it('items：借來的服裝（不在背包）套上，穿著格記 lent#…；原本的收納；解除後換回原本的，借來的消失', () => {
    const g = rig(own('wear_s18_top', 'wear_s18_pants'))
    wear(g, 'wear_s18_top')
    expect(fx(g, [dressFx({ id: 'd1', items: [{ item: 'wear_s18_maid' }] })]).errors).toEqual([])
    const worn = gearOf(g.state, 'pc').worn as Rec
    expect(worn.upper).toMatch(/^lent#/)
    expect(worn.upper).toBe(worn.lower) // 連身佔兩格
    expect(have(g, 'wear_s18_maid')).toBe(0)
    // 借來的護甲 +1 讀得到（lent 的 uid 還原成服裝物品的設計圖）
    expect(armorOf(g.k, g.state, 'pc')).toBe(1)
    expect(gearOf(g.state, 'pc').stash?.map((e) => e.item)).toEqual(['wear_s18_top'])
    expect(fx(g, [{ kind: 'undress', id: 'd1' }]).errors).toEqual([])
    expect(gearOf(g.state, 'pc').worn).toEqual({ upper: 'wear_s18_top' })
    expect(armorOf(g.k, g.state, 'pc')).toBe(0)
  })

  it('items 不鎖（lock: false）：借來的服裝留給對方，進背包的是一件沒有實例資料的服裝物品（不帶 uid）', () => {
    const g = rig()
    expect(fx(g, [dressFx({ id: 'd2', lock: false, items: [{ item: 'wear_s18_vest' }] })]).errors).toEqual([])
    const inv = g.state.inventory.filter((s) => s.id === 'wear_s18_vest')
    expect(inv).toHaveLength(1)
    expect(inv[0]!.data?.uid).toBeUndefined()
    expect(gearOf(g.state, 'pc').worn.upper).toMatch(/^lent#/)
  })

  it('after: keep：到期留下借來的服裝，背包裡多一件沒有 uid 的服裝物品', () => {
    const g = rig()
    expect(fx(g, [dressFx({ id: 'd3', after: 'keep', items: [{ item: 'wear_s18_vest' }] })]).errors).toEqual([])
    expect(have(g, 'wear_s18_vest')).toBe(0)
    expect(fx(g, [{ kind: 'undress', id: 'd3' }]).errors).toEqual([])
    const inv = g.state.inventory.filter((s) => s.id === 'wear_s18_vest')
    expect(inv.map((s) => s.qty)).toEqual([1])
    expect(inv[0]!.data?.uid).toBeUndefined()
    // 留下的那件是真的衣服：穿得上
    wear(g, 'wear_s18_vest')
    expect(gearOf(g.state, 'pc').worn.upper).toBe('wear_s18_vest')
  })

  it('pick：從背包挑服裝（背包裡的服裝物品）：候選列出、套用後穿著格記物品 id；穿著的、收起來的那件不再算候選', () => {
    const g = rig(own('wear_s18_top', 'wear_s18_vest', 'wear_s18_shoes'))
    const opts = dressPickOptions(g.k, g.state, { slot: 'upper' })
    expect(opts.map((o) => o.id).sort()).toEqual(['wear_s18_top', 'wear_s18_vest'])
    expect(opts.every((o) => o.acc === false)).toBe(true)
    // 風格篩選：maid 風格的只有背心
    expect(dressPickOptions(g.k, g.state, { slot: 'upper', style: 'maid' }).map((o) => o.id)).toEqual(['wear_s18_vest'])
    expect(fx(g, [dressFx({ id: 'd4', pick: { slot: 'upper', style: 'maid' } })]).errors).toEqual([])
    expect(gearOf(g.state, 'pc').worn.upper).toBe('wear_s18_vest')
    expect(armorOf(g.k, g.state, 'pc')).toBe(1)
    // 穿著的那件不再是候選
    expect(dressPickOptions(g.k, g.state, { slot: 'upper' }).map((o) => o.id)).toEqual(['wear_s18_top'])
  })

  it('pick：連身服裝佔兩格；襪（acc:leg）當飾品挑，戴在腿格', () => {
    const g = rig(own('wear_s18_maid', 'wear_s18_fishnet'))
    expect(dressPickOptions(g.k, g.state, { slot: 'lower' }).map((o) => o.id)).toEqual(['wear_s18_maid'])
    expect(dressPickOptions(g.k, g.state, { slot: 'lower' })[0]!.slots).toEqual(['upper', 'lower'])
    const socks = dressPickOptions(g.k, g.state, { slot: 'legs' })
    expect(socks).toEqual([{ id: 'wear_s18_fishnet', slots: ['leg'], name: '大網眼網襪', acc: true }])
    expect(fx(g, [dressFx({ id: 'd5', pick: { slot: 'upper' } })]).errors).toEqual([])
    expect(gearOf(g.state, 'pc').worn).toEqual({ upper: 'wear_s18_maid', lower: 'wear_s18_maid' })
  })

  it('原本穿的服裝被收納、解除時換回：原本的服裝物品（記物品 id）回得來；原本的不在背包了，那一格留空', () => {
    const g = rig(own('wear_s18_top', 'wear_s18_vest'))
    wear(g, 'wear_s18_top')
    expect(fx(g, [dressFx({ id: 'd6', pick: { slot: 'upper', style: 'maid' } })]).errors).toEqual([])
    expect(gearOf(g.state, 'pc').worn.upper).toBe('wear_s18_vest')
    expect(gearOf(g.state, 'pc').stash?.[0]?.item).toBe('wear_s18_top')
    expect(fx(g, [{ kind: 'undress', id: 'd6' }]).errors).toEqual([])
    expect(gearOf(g.state, 'pc').worn.upper).toBe('wear_s18_top')
    // 再來一次，這次原本那件在鎖著的時候被賣掉
    expect(fx(g, [dressFx({ id: 'd7', pick: { slot: 'upper', style: 'maid' } })]).errors).toEqual([])
    g.commit(step([{ op: 'item', id: 'wear_s18_top', qty: -1 }]))
    expect(fx(g, [{ kind: 'undress', id: 'd7' }]).errors).toEqual([])
    expect(gearOf(g.state, 'pc').worn.upper).toBeUndefined()
  })
})

// ===================================================================================================================
// 5. 賣掉穿著的那件再買回來
// ===================================================================================================================

describe('不變式 2696：穿著的服裝與飾品不在背包了，下一份報告之後格子清空；買回來不會自己穿上', () => {
  it('賣掉（件數歸 0）穿著的服裝：格子清空、有一份 gear.stale 報告；買回來還是脫著的', () => {
    const g = rig(own('wear_s18_top', 'wear_s18_pants'))
    wear(g, 'wear_s18_top')
    wear(g, 'wear_s18_pants')
    const reports = give(g, 'wear_s18_top', -1) // 賣掉＝件數減一
    expect(reports.map((r) => r.action)).toEqual(['test.item', 'gear.stale'])
    expect(reports[1]!.outcome.summary).toContain('連帽T已經不在背包裡了')
    expect(gearOf(g.state, 'pc').worn).toEqual({ lower: 'wear_s18_pants' })
    give(g, 'wear_s18_top', 1) // 買回來
    expect(gearOf(g.state, 'pc').worn).toEqual({ lower: 'wear_s18_pants' })
    expect(styleOf(g.k, g.state, 'pc').seen.filter((p) => p.group === 'worn').map((p) => p.id)).toEqual(['wear_s18_pants'])
  })

  it('連身服裝賣掉：兩格一起清，句子只說一次', () => {
    const g = rig(own('wear_s18_maid'))
    wear(g, 'wear_s18_maid')
    const reports = give(g, 'wear_s18_maid', -1)
    expect(gearOf(g.state, 'pc').worn).toEqual({})
    expect(reports.find((r) => r.action === 'gear.stale')!.outcome.summary.match(/已經不在背包裡/g)).toHaveLength(1)
    expect(reports.find((r) => r.action === 'gear.stale')!.changes).toHaveLength(2)
  })

  it('同一件有兩件、賣掉一件：還在背包裡，格子不動', () => {
    const g = rig([{ id: 'wear_s18_top', qty: 2 }])
    wear(g, 'wear_s18_top')
    const reports = give(g, 'wear_s18_top', -1)
    expect(reports.map((r) => r.action)).toEqual(['test.item'])
    expect(gearOf(g.state, 'pc').worn).toEqual({ upper: 'wear_s18_top' })
  })

  it('戴在飾品格的襪、飾品也一樣：賣掉就脫下，買回來不會自己戴上', () => {
    const g = rig(own('wear_s18_fishnet', 'it_s18_ring'))
    wear(g, 'wear_s18_fishnet')
    wear(g, 'it_s18_ring')
    expect(gearOf(g.state, 'pc').acc).toMatchObject({ leg: 'wear_s18_fishnet', any1: 'it_s18_ring' })
    give(g, 'wear_s18_fishnet', -1)
    give(g, 'it_s18_ring', -1)
    expect(gearOf(g.state, 'pc').acc).toEqual({})
    give(g, 'wear_s18_fishnet', 1)
    give(g, 'it_s18_ring', 1)
    expect(gearOf(g.state, 'pc').acc).toEqual({})
  })

  it('成品（uid）、借來的衣物、被鎖借來的飾品不受影響', () => {
    const g = rig([...own('wear_s18_top'), made('u_p', 'bp_pistol1')])
    carry(g, 'side', 'u_p')
    wear(g, 'wear_s18_top')
    give(g, 'wear_s18_top', 1) // 件數變 2，什麼都不會被清
    expect(gearOf(g.state, 'pc').carry.side).toBe('u_p')
    expect(gearOf(g.state, 'pc').worn.upper).toBe('wear_s18_top')
  })
})

describe('資料格式：gear 的 ready 驗 conceal、armor、see_through（不用核心的欄位檢查）', () => {
  it('寫了這三欄的好資料載得進來', () => {
    expect(() => rig(own('wear_s18_maid'))).not.toThrow()
  })
})
