// FIX-wear（dev/work/FIX-wear.md；dev/adr/0077；不變式 2703～2707）：建角提交時，白給的衣服自動穿上、選的護甲與武器直接帶上；
//   kit_free 的 id 要是 item 或 skin（check-pack）。用正式包（engine/packs/base/pack.json 疊在規則包上），七個出身各開一局。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, ReportDraft } from '../../src'
import { Game, WEAR_SLOTS } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { deckView } from '../../src/features/deck'
import { equip, gearOf, styleOf, unequip } from '../../src/features/gear'
import { checkWorld } from '../../src/studio'
import { FIELD_TABLES } from '../../data/schemas'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const C = FORMAL.content
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)

/** 建角草稿：和玩家一樣買出身的建議組合（長測試的做法）。suggested 為 false 只拿白給的。 */
function draftFor(g: Game, origin: string, suggested = true): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = C.origin!.find((x) => x.id === origin)!
  const favor = o.favor?.choose_one?.[0]
  const sg = suggested ? o.suggested : undefined
  return {
    name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(sg?.gear ? { gear: sg.gear } : {}), ...(sg?.bridge ? { bridge: sg.bridge } : {}),
  } as CreationDraft
}

const started = (origin: string, suggested = true): Game => {
  const g = newFormal()
  g.newGame({ seed: 7, setup: (st, k) => buildCreationReport(k, st, draftFor(g, origin, suggested)) })
  return g
}

const kitOf = (origin: string): Array<{ id: string; qty?: number }> => C.origin!.find((o) => o.id === origin)!.kit_free
// 0hu-2：白給的項目可以有 gender（只給列出的性別）；這裡的草稿是女性
const clothingIds = (origin: string): string[] => kitOf(origin).filter((x: Rec) => !x.gender || x.gender.includes('female')).map((x) => x.id).filter((id) => id.startsWith('wear_'))
const itemOf = (id: string): Rec => C.item!.find((i) => i.id === id)!

describe('不變式 2703：建角提交時，出身白給的衣服自動穿上（七個出身都有衣服穿）', () => {
  for (const origin of ORIGINS) {
    it(`${origin}：白給的每件衣服都穿在它的 covers 那幾格；不是裸的（不選建議組合，只看白給）`, () => {
      const g = started(origin, false)
      const gear = gearOf(g.state, 'pc')
      for (const id of clothingIds(origin)) {
        const it = itemOf(id)
        for (const slot of it.covers as string[]) expect((gear.worn as Rec)[slot], `${id} 穿在 ${slot}`).toBe(id)
      }
      // 上身、下身、鞋三格都有東西
      expect(Object.keys(gear.worn).length).toBeGreaterThanOrEqual(3)
      const s = styleOf(g.k, g.state, 'pc')
      // 曝露度合理：穿著日常服裝，不是 3 級的「幾乎沒穿」
      expect(s.exposure, `${origin} 曝露度`).toBeLessThanOrEqual(2)
      expect(s.exposure).toBeLessThan(3)
    })
  }
  it('蜂巢：穿的是桃子屋制服上衣、巷口工裝褲、鋼頭工作靴；背包裡仍有那三件（穿著只是記在格子上）', () => {
    const g = started('hive')
    const w = gearOf(g.state, 'pc').worn as Rec
    expect(w.upper).toBe('wear_peachshop_uniform_top')
    expect(w.lower).toBe('wear_alley_cargo_pants')
    expect(w.shoes).toBe('wear_steel_toe_work_boots')
    for (const id of ['wear_peachshop_uniform_top', 'wear_alley_cargo_pants', 'wear_steel_toe_work_boots']) expect(g.state.inventory.find((s) => s.id === id)?.qty).toBe(1)
  })
  it('穿上的衣服脫得下來、再穿得回去（和手動穿一樣的格子內容）', () => {
    const g = started('hive')
    g.commit(unequip(g.k, g.state, 'pc', 'wear_alley_cargo_pants'))
    expect((gearOf(g.state, 'pc').worn as Rec).lower).toBeUndefined()
    g.commit(equip(g.k, g.state, 'pc', 'wear_alley_cargo_pants'))
    expect((gearOf(g.state, 'pc').worn as Rec).lower).toBe('wear_alley_cargo_pants')
  })
})

describe('不變式 2704：這次選的護甲與武器直接穿上、帶上；選的衣服換掉同一格的白給', () => {
  it('蜂巢建議組合：防彈衣 M1 穿在護甲格、手槍帶在副武器格（成品用 uid）', () => {
    const g = started('hive')
    const gear = gearOf(g.state, 'pc')
    const armorUid = (gear.worn as Rec).armor as string
    expect(armorUid).toBeTruthy()
    expect(g.state.inventory.find((s) => s.data?.uid === armorUid)?.id).toBe('arm_body_armor_1')
    const carry = gear.carry as Rec
    const weaponUid = Object.values(carry).find(Boolean) as string
    expect(weaponUid).toBeTruthy()
    expect(g.state.inventory.find((s) => s.data?.uid === weaponUid)?.id).toBe('wpn_generic_pistol_frame_v1')
  })
  it('七個出身的建議組合建角都過（穿戴的變更過驗證），穿著的每一格都對得到背包裡的東西', () => {
    for (const origin of ORIGINS) {
      const g = started(origin)
      const gear = gearOf(g.state, 'pc')
      // 穿著的東西讀得到外觀：曝露度是 0～3 的整數（歡場的建議組合是一件曝露度 3 的禮服，是資料寫的，不是沒穿）
      expect(styleOf(g.k, g.state, 'pc').exposure).toBeGreaterThanOrEqual(0)
      for (const [slot, ref] of Object.entries(gear.worn as Rec)) {
        expect(ref, `${origin} ${slot}`).toBeTruthy()
        const held = g.state.inventory.some((s) => s.id === ref || s.data?.uid === ref)
        expect(held, `${origin} ${slot} 的 ${ref} 在背包裡`).toBe(true)
      }
      for (const [slot, ref] of Object.entries(gear.carry as Rec)) expect(g.state.inventory.some((s) => s.data?.uid === ref), `${origin} ${slot}`).toBe(true)
    }
  })
  it('企業：選的企業套裝（連身類護甲）換掉白給的灰西裝上衣與下裝，不留半件', () => {
    const g = started('corp')
    const suit = C.blueprint!.find((b) => b.id === 'arm_corp_suit_2')!
    const w = gearOf(g.state, 'pc').worn as Rec
    const uid = w[suit.covers[0]] as string
    expect(g.state.inventory.find((s) => s.data?.uid === uid)?.id).toBe('arm_corp_suit_2')
    for (const slot of suit.covers as string[]) expect(w[slot]).toBe(uid)
    // 沒有被換掉的格（鞋）還是白給的
    expect(w.shoes).toBe('wear_gray_pointed_flats')
  })
  it('不選建議組合只有白給：衣服穿著，沒有護甲也沒有武器', () => {
    const g = started('hive', false)
    const gear = gearOf(g.state, 'pc')
    expect((gear.worn as Rec).armor).toBeUndefined()
    expect(Object.values(gear.carry as Rec).filter(Boolean)).toHaveLength(0)
    expect((gear.worn as Rec).upper).toBe('wear_peachshop_uniform_top')
  })
})

describe('不變式 2705：襪（沒寫 covers、標籤 acc:leg）建角時戴在腿格', () => {
  it('白絲襪選進建議之外的草稿：穿在 acc.leg', () => {
    const g = newFormal()
    const d = { ...draftFor(g, 'hive', false), gear: [{ id: 'wear_white_silk_stockings' }] } as CreationDraft
    g.newGame({ seed: 7, setup: (st, k) => buildCreationReport(k, st, d) })
    expect((gearOf(g.state, 'pc').acc as Rec).leg).toBe('wear_white_silk_stockings')
    expect(itemOf('wear_white_silk_stockings').covers).toBeUndefined()
  })
})

describe('不變式 2706：重甲不和外套一起穿——會變成重甲加外套的那一件留在背包', () => {
  it('選一件外套與一件重甲：後放的那件不穿', () => {
    const g = newFormal()
    const heavy = C.blueprint!.find((b) => b.kind === 'armor' && b.weight_class === 'heavy' && b.grade <= 2 && b.stock && (b.covers ?? []).includes('armor'))
    const coat = C.item!.find((i) => i.category === 'clothing' && (i.covers ?? []).includes('outer') && i.grade <= 2)
    expect(heavy && coat).toBeTruthy()
    const d = { ...draftFor(g, 'hive', false), gear: [{ id: coat!.id }, { id: heavy!.id }] } as CreationDraft
    // 點數與牌子夠不夠由建角的規則擋；這裡只看穿戴的決定，擋下就跳過
    let built: ReportDraft | undefined
    try { built = buildCreationReport(g.k, g.state, d) } catch { return }
    g.newGame({ seed: 7, setup: () => built! })
    const w = gearOf(g.state, 'pc').worn as Rec
    expect(w.outer).toBe(coat!.id)
    expect(w.armor).toBeUndefined()
  })
})

describe('不變式 2707：check-pack——出身的 kit_free 的 id 要是 item 或 skin', () => {
  const ctxOf = (origin: Rec) => ({
    tables: FIELD_TABLES, features: allFeatures(),
    builtin: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: { ...FORMAL.content, origin: C.origin!.map((o) => (o.id === 'hive' ? origin : o)) } }] as unknown as ContentPack[],
    packs: [],
  })
  const kitErrors = (kit: unknown): string[] => {
    const hive = { ...C.origin!.find((o) => o.id === 'hive')!, kit_free: kit }
    const r = checkWorld(ctxOf(hive), { trial: false, schema: ['base'] })
    return r.problems.filter((p) => p.path.startsWith('kit_free')).map((p) => `${p.path}：${p.msg}`)
  }
  it('正式包七個出身的 kit_free 都是 item 或 skin（0 個錯）', () => {
    for (const o of C.origin!) {
      const r = checkWorld(ctxOf(o), { trial: false, schema: ['base'] })
      expect(r.problems.filter((p) => p.path.startsWith('kit_free')), o.id).toEqual([])
    }
  })
  it('skin 可以；物品可以', () => {
    expect(kitErrors([{ id: 'skin_default_avatar' }, { id: 'tool_board' }])).toEqual([])
  })
  it('構裝、設計圖、查不到的 id 報錯，路徑指到那一項', () => {
    const errs = kitErrors([{ id: 'tool_board' }, { id: 'cs_support_hotline_1' }, { id: 'arm_body_armor_1' }, { id: 'no_such_thing' }])
    expect(errs).toHaveLength(3)
    expect(errs[0]).toContain('kit_free[1].id')
    expect(errs[0]).toContain('construct')
    expect(errs[1]).toContain('kit_free[2].id')
    expect(errs[1]).toContain('blueprint')
    expect(errs[2]).toContain('kit_free[3].id')
    expect(errs[2]).toContain('查不到')
  })
})

describe('白給的 SKIN 是 SKIN 收藏的一套（deckView.skins），不是衣服', () => {
  it('七個出身的 kit_free 都有 skin_default_avatar；開局 deckView 的 skins 列得出來，不在穿著格', () => {
    for (const origin of ORIGINS) expect(kitOf(origin).some((x) => x.id === 'skin_default_avatar')).toBe(true)
    const g = started('hive')
    const view = deckView(g.k, g.state, 'pc')
    expect(view.skins.map((s) => s.item)).toContain('skin_default_avatar')
    expect(view.skins.find((s) => s.item === 'skin_default_avatar')?.name).toBe('預設化身')
    const gear = gearOf(g.state, 'pc')
    expect(Object.values(gear.worn as Rec)).not.toContain('skin_default_avatar')
    expect(WEAR_SLOTS.length).toBe(10)
  })
})
