// 0gb：玩家在店裡買不到消耗品（dev/work/0gb-consumables.md；不變式 (待編號)）。
// 照玩家的路走：開局（錢全是現金晶片、帳戶 0）→ 走進一間店（arrive 到那一格設施）→ 看貨架 → 用現金結帳。
// 讀正式包 engine/packs/base/pack.json（資料來源 tools/import：consumables.py 的貿易類別、dict/shop_places.json 的基本款與收現金變體、facility.py 的診所）。
// 重建正式包之前這裡會紅；重建用 python3 tools/import/build_all.py。
// 規格：TRADE 2（商店種類）、4.1（貿易類別）、7（收不收現金晶片）；LIFE 1.1；SITES 16.2（診所）；CHARACTER 5.4（起始的錢全是現金晶片）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { clinicHere } from '../../src/features/cyberware'
import { buyBlock, candidatesOf, checkout, planCheckout, shopView, shopsAt, stockOf } from '../../src/features/trade'
import { arrive } from '../../src/features/world'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function draftFor(g: Game, origin: string): CreationDraft {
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
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

/** 開局：一個新角色，錢一半現金晶片、一半帳戶（0i8；CHARACTER 5.4 節）。 */
function start(origin: string): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 20261211, setup: (state, k) => buildCreationReport(k, state, draftFor(g, origin)) })
  expect(g.state.money.cred, '開局帳戶有一半').toBeGreaterThan(0)
  expect(g.state.money.cash).toBeGreaterThan(0)
  return g
}

const shopById = (id: string): Rec => FORMAL.content.shop!.find((s) => s.id === id)!
/** 走進這間店：到那一塊街區的那一格設施（玩家的 world.arrive），回站在這裡的店。 */
function walkIn(g: Game, shopId: string): string {
  const s = shopById(shopId)
  g.commit(arrive(g.k, g.state, s.block, s.facility))
  expect(g.state.location.block).toBe(s.block)
  expect(g.state.location.facility).toBe(s.facility)
  expect(shopsAt(g.k, g.state.location.block, s.facility).map((x) => x.id)).toContain(shopId)
  return shopId
}
const has = (g: Game, id: string): number => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)
const shelf = (g: Game, shop: string): string[] => stockOf(g.k, g.state, shop).map((r) => r.item)

/** 現金買一個：結帳前先問 buyBlock、planCheckout，結帳後現金少了、東西進背包。 */
function buyCash(g: Game, shop: string, item: string): void {
  expect(buyBlock(g.k, g.state, shop, item, 1, 'cash'), `${shop} 的 ${item} 現金買不到`).toBeNull()
  const cash0 = g.state.money.cash
  const cred0 = g.state.money.cred
  const cart = { buy: [{ item, qty: 1 }], pay: 'cash' as const }
  expect(planCheckout(g.k, g.state, shop, cart).problems).toEqual([])
  g.commit(checkout(g.k, g.state, shop, cart))
  expect(g.state.money.cash).toBeLessThan(cash0)
  expect(g.state.money.cred, '現金買東西不動帳戶').toBe(cred0)
  expect(has(g, item)).toBeGreaterThanOrEqual(1)
}

describe('0gb 1：開局拿現金，走進市場攤販買得到醫療包與日用品（蜂巢）', () => {
  it('天井市場的糰糧與二手衣攤：貨架上有食物、醫療包、凝膠、束帶、煙霧，不是只有家具；用現金買醫療包', () => {
    const g = start('hive')
    const shop = walkIn(g, 's_hive_atrium_f3')
    const rows = shelf(g, shop)
    for (const id of ['it_ration_day', 'it_street_noodles', 'tool_medkit_1', 'it_medgel_1', 'it_zip_tie', 'it_smoke_1']) expect(rows, id).toContain(id)
    expect(rows.some((r) => !r.startsWith('fu_')), '攤位不能只有家具').toBe(true)
    expect(shopView(g.k, g.state, shop).cash).toBe('yes')
    buyCash(g, shop, 'tool_medkit_1')
    buyCash(g, shop, 'it_zip_tie')
  })

  it('零件攤、魚市、撈貨攤也一樣（每間市場攤販都有基本款）；基本款天天都在（不靠抽）', () => {
    const g = start('hive')
    for (const id of FORMAL.content.shop!.filter((s) => s.type === 'market_stall').map((s) => s.id as string)) {
      for (let day = 0; day < 14; day++) {
        const st = { ...g.state, time: { ...g.state.time, day } }
        const rows = stockOf(g.k, st, id).filter((r) => r.total > 0).map((r) => r.item)
        expect(rows, `${id} 第 ${day} 天`).toContain('tool_medkit_1')
        expect(rows, `${id} 第 ${day} 天`).toContain('it_street_noodles')
      }
    }
  })

  it('市場攤販的商品池也對得上食物與日用（不只固定的基本款）：食物、束帶、煙霧彈 I 在池子裡', () => {
    const g = start('hive')
    const pool = candidatesOf(g.k, g.k.content.get('shop_type', 'market_stall') as never).map((i) => i.id)
    for (const id of ['it_street_noodles', 'it_peachshop_bento', 'it_zip_tie', 'it_headlamp', 'it_burner_phone', 'it_smoke_1']) expect(pool, id).toContain(id)
    // 違禁的手榴彈不會進攤販的池子（grade_max 1 加貿易類別）
    expect(pool.filter((id) => id.startsWith('it_frag_grenade'))).toEqual([])
  })
})

describe('0gb 2：槍店有特殊彈與平價的入門貨', () => {
  it('蜂巢東側的軍品店（收現金）：五種特殊彈與 I 級入門武器天天上架；現金買得到感官彈與手槍；登記類的空尖彈要用帳戶', () => {
    const g = start('hive')
    const shop = walkIn(g, 's_hive_east_f7')
    const rows = shelf(g, shop)
    for (const id of ['ammo_ap_round', 'ammo_hollow_point', 'ammo_neural_round', 'ammo_em_round', 'ammo_incendiary_round', 'wpn_m1_issue_pistol', 'wpn_pump_shotgun_street', 'wpn_homemade_neural_gun_v1', 'wpn_baton_m1', 'arm_body_armor_1']) expect(rows, id).toContain(id)
    expect(rows, '蜜彈違禁，不上正規的槍店').not.toContain('ammo_honey_round')
    buyCash(g, shop, 'ammo_neural_round')
    buyCash(g, shop, 'wpn_pump_shotgun_street')
    buyCash(g, shop, 'wpn_baton_m1')
    // 登記類（空尖彈、M1 制式手槍）一定要用帳戶（TRADE 7；用現金付就是擋下）
    expect(buyBlock(g.k, g.state, shop, 'ammo_hollow_point', 1, 'cash') ?? '').toContain('帳戶')
    expect(buyBlock(g.k, g.state, shop, 'wpn_m1_issue_pistol', 1, 'cash') ?? '').toContain('帳戶')
    // 貨架上標價 600 以內的槍至少兩把：新角色買得起平價的
    const cheap = shopView(g.k, g.state, shop).shelf.filter((r) => r.item.startsWith('wpn_') && r.price <= 600)
    expect(cheap.length).toBeGreaterThanOrEqual(2)
  })

  it('每一間槍店都有（四十二番街下城段的軍火行、熔爐、夜市碼頭）', () => {
    const g = start('hive')
    const guns = FORMAL.content.shop!.filter((s) => s.type === 'gun_shop' || s.type === 'gun_shop_cash')
    expect(guns.length).toBeGreaterThanOrEqual(4)
    for (const s of guns) for (const id of ['ammo_ap_round', 'ammo_em_round', 'wpn_baton_m1']) expect(shelf(g, s.id), `${s.id} ${id}`).toContain(id)
  })
})

describe('0gb 3：超商與藥局（四十二番街、舊港收現金；暫定）', () => {
  it('歌舞伎 42 番的桃子屋與藥局：現金買得到凝膠、束帶、煙霧、醫療包', () => {
    const g = start('pleasure')
    const conv = walkIn(g, 's_kabuki42_mid_south_f8')
    expect(shopView(g.k, g.state, conv).cash).toBe('yes')
    for (const id of ['it_medgel_1', 'it_zip_tie', 'it_smoke_1', 'it_burner_phone']) expect(shelf(g, conv), id).toContain(id)
    buyCash(g, conv, 'it_medgel_1')
    buyCash(g, conv, 'it_smoke_1')
    const pharm = walkIn(g, 's_kabuki42_hotel_slope_f3')
    for (const id of ['tool_medkit_1', 'tool_medkit_2', 'it_medgel_2']) expect(shelf(g, pharm), id).toContain(id)
    buyCash(g, pharm, 'tool_medkit_1')
  })

  it('蜂巢的桃子屋照規格不收現金（現金付會擋下，原因寫出來）；現金去市場攤販', () => {
    const g = start('hive')
    const conv = walkIn(g, 's_hive_atrium_f2')
    expect(shopView(g.k, g.state, conv).cash).toBe('no')
    expect(buyBlock(g.k, g.state, conv, 'it_medgel_1', 1, 'cash') ?? '').toContain('不收現金')
    expect(shelf(g, conv)).toContain('it_medgel_1')
  })
})

describe('0gb 4：黑市的貨架對得上消耗品（進得去的人）', () => {
  it('黑市的商品池有醫療包、凝膠、手榴彈（違禁的消耗品）；還有特殊彈', () => {
    const g = start('hive')
    const pool = candidatesOf(g.k, g.k.content.get('shop_type', 'black_market') as never).map((i) => i.id)
    for (const id of ['tool_medkit_1', 'it_medgel_3', 'it_frag_grenade_3', 'ammo_honey_round']) expect(pool, id).toContain(id)
  })
})

describe('0gb 5：診所有服務', () => {
  it('蜂巢東側的退伍兵診所、刀巷的診所、夜市碼頭的無名：站進去 clinicHere 認得出是診所', () => {
    const g = start('hive')
    // 0ll-B：灰色診所是無照（clinic_unlicensed）、無名是黑診所（clinic_black），不再全部當 clinic
    const clinics = [['b_hive_east', 'F8', 'clinic'], ['b_kabuki42_knife_alley', 'F2', 'clinic_unlicensed'], ['b_oldport_night_market', 'F2', 'clinic_black']]
    for (const [block, marker, type] of clinics) {
      g.commit(arrive(g.k, g.state, block!, marker))
      expect(g.state.location.facility).toBe(marker)
      const c = clinicHere(g.k, g.state)
      expect(c, `${block} ${marker} 沒有診所服務`).not.toBeNull()
      expect(c!.type).toBe(type)
    }
  })

  it('診所的設施種類帶 clinic.grade 與病床（正式包不能蓋掉規則包那一筆的欄位）', () => {
    const g = start('hive')
    const ft = g.k.content.get<any>('facility_type', 'clinic')!
    expect(ft.clinic).toEqual({ grade: 'clinic' })
    expect(ft.sleep).toEqual({ rate: 0.6, cost: 50, treated: true })
  })
})
