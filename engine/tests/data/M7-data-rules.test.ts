// 驗收測試：dev/work/M7-data-rules.md（第 30 張，cpp-data）。載具（vehicle、vehicle_mod、vehicle_shop、vehicle_rule）、
// 車店用的兩種設施、世界書的示範條目（lore_entry）、崑崙骨架一筆（mech_frame；M7-plan Q13 暫照建議 (a)）。
// 規格：ITEMS 14.3（型號表與價格公式）、DATA 7.6、dev/work/M7-vehicles.md、PROMPTS 9、13.1、ITEMS 14.2（御劍）。
// 資料到齊之前這個檔照預期失敗；做完搬到 engine/tests/data/M7-data-rules.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import type { LoreQuery } from '../../src'
import { Game, LORE_SENT } from '../../src'
import { allFeatures } from '../../src/features'
import { DEFAULT_VEHICLE_RULE, modPrice, specOf } from '../../src/features/vehicles'
import type { OwnedVehicle, VehicleEntry, VehicleModEntry, VehicleShopEntry } from '../../src/features/vehicles'
import { answerLore } from '../../src/features/lore/answer'
import { spiritAmount, spiritBranded } from '../../src/features/mech'
import { BASE_PACK, CORE_PACK, PROVISIONAL_M7_RULES, RULES_PACK, SOURCES_M7_RULES } from '../../data'

type Rec = Record<string, unknown>
const game = () => new Game({ features: allFeatures(), content: [CORE_PACK] })
const list = (kind: string): Rec[] => (CORE_PACK.content[kind] ?? []) as unknown as Rec[]
const ids = (kind: string): string[] => list(kind).map((e) => e.id as string)
const plain = <T>(v: T): unknown => JSON.parse(JSON.stringify(v))

/** ITEMS 14.3 表：id、名字、類、牌子、級、價、一趟、後車廂、掩體耐久、座位。II～III 的各一筆。 */
const TABLE: Array<[string, string, string, string, number, number, number, number, number, number]> = [
  ['vh_street_1', '街車', 'motorcycle', 'generic', 1, 3040, 16, 2, 30, 2],
  ['vh_yozakura_2', '夜櫻 II', 'motorcycle', 'hizakura', 2, 11250, 10, 2, 35, 2],
  ['vh_yozakura_3', '夜櫻 III', 'motorcycle', 'hizakura', 3, 22500, 10, 2, 40, 2],
  ['vh_howl_2', '咆哮 II', 'motorcycle', 'chrome', 2, 7500, 10, 1, 40, 2],
  ['vh_howl_3', '咆哮 III', 'motorcycle', 'chrome', 3, 15000, 10, 1, 45, 2],
  ['vh_sedan_1', '二手轎車', 'car', 'generic', 1, 12000, 20, 8, 45, 4],
  ['vh_mule_2', '騾子 II', 'car', 'starbelle', 2, 27000, 20, 16, 60, 2],
  ['vh_mule_3', '騾子 III', 'car', 'starbelle', 3, 54000, 20, 16, 70, 2],
  ['vh_rigged_2', '改裝車 II', 'car', 'generic', 2, 24000, 18, 10, 55, 4],
  ['vh_rigged_3', '改裝車 III', 'car', 'generic', 3, 48000, 18, 10, 60, 4],
  ['vh_cloudshuttle_2', '雲梭 II', 'hover', 'orihime', 2, 108000, 8, 6, 40, 4],
  ['vh_cloudshuttle_3', '雲梭 III', 'hover', 'orihime', 3, 216000, 8, 6, 45, 4],
]
/** 二手版（暫定算法）：同款 II（街車只有 I）的 [級 1、價 ×0.6 捨入 10、trip +2、cover −5、cargo 同]。 */
const USED: Array<[string, string, string]> = [
  ['vh_street_used', '二手街車', 'vh_street_1'],
  ['vh_yozakura_used', '二手夜櫻', 'vh_yozakura_2'],
  ['vh_howl_used', '二手咆哮', 'vh_howl_2'],
  ['vh_mule_used', '二手騾子', 'vh_mule_2'],
]
const byId = (kind: string, id: string): Rec => {
  const e = list(kind).find((x) => x.id === id)
  if (!e) throw new Error(`CORE_PACK 沒有 ${kind}/${id}`)
  return e
}

describe('M7-data-rules：載入與引用', () => {
  it('帶著全部功能載入整包資料沒有錯，引用都找得到', () => {
    expect(() => game()).not.toThrow()
    expect(game().k.content.checkRefs()).toEqual([])
  })

  it('七種資料都有、每一種寫了出處；暫定的格子都真的存在', () => {
    const g = game()
    for (const kind of ['vehicle', 'vehicle_mod', 'vehicle_shop', 'vehicle_rule', 'lore_entry', 'mech_frame']) {
      expect(g.k.content.hasKind(kind), kind).toBe(true)
      expect(list(kind).length, kind).toBeGreaterThan(0)
      expect(SOURCES_M7_RULES[kind], kind).toMatch(/\S/)
    }
    for (const id of ['used_car_lot', 'vehicle_mod_shop']) {
      expect(g.k.content.has('facility_type', id), id).toBe(true)
      expect(SOURCES_M7_RULES[`facility_type/${id}`], id).toMatch(/\S/)
    }
    for (const [key, cells] of Object.entries(PROVISIONAL_M7_RULES)) {
      expect(cells.length, key).toBeGreaterThan(0)
      const kind = key.split('/')[0]!
      expect(g.k.content.hasKind(kind), key).toBe(true)
    }
  })

  it('分包：載具、改裝、車店、世界書、骨架在基本世界；載具規則在規則包；兩包加起來不重複', () => {
    const inBase = (kind: string): boolean => (BASE_PACK.content[kind] ?? []).length > 0
    const inRules = (kind: string): boolean => (RULES_PACK.content[kind] ?? []).length > 0
    for (const kind of ['vehicle', 'vehicle_mod', 'vehicle_shop', 'lore_entry', 'mech_frame']) expect([kind, inBase(kind), inRules(kind)]).toEqual([kind, true, false])
    expect([inBase('vehicle_rule'), inRules('vehicle_rule')]).toEqual([false, true])
  })
})

describe('M7-data-rules：載具（ITEMS 14.3 表）', () => {
  const vehicles = list('vehicle') as unknown as VehicleEntry[]

  it('七款、12 筆新車逐格照表（價、一趟、後車廂、掩體耐久、座位）；id 前綴 vh_、類在三種裡', () => {
    for (const [id, name, cls, brand, grade, price, trip, cargo, cover, seats] of TABLE) {
      expect(byId('vehicle', id), id).toMatchObject({ name, class: cls, brand, grade, price, trip_min: trip, cargo, cover_hp: cover, seats })
    }
    expect(new Set(TABLE.map((r) => r[1]!.split(' ')[0])).size).toBe(7)
  })

  it('價格公式：載具基準 × 牌子係數（ITEMS 14.3、1.2）', () => {
    const base: Record<string, Record<number, number>> = { motorcycle: { 1: 3800, 2: 7500, 3: 15000 }, car: { 1: 15000, 2: 30000, 3: 60000 }, hover: { 2: 120000, 3: 240000 } }
    const coef: Record<string, number> = { generic: 0.8, hizakura: 1.5, chrome: 1, starbelle: 0.9, orihime: 0.9 }
    for (const [id, , cls, brand, grade, price] of TABLE) expect(Math.round(base[cls]![grade]! * coef[brand]!), id).toBe(price)
  })

  it('每一筆通過功能的驗證（load 不丟）；沒有舊欄位（summon_ap、leg_time_min、chase）；mech_carry 不寫（用預設）', () => {
    for (const v of vehicles) {
      expect(Object.keys(v).filter((k) => ['summon_ap', 'leg_time_min', 'chase', 'mech_carry'].includes(k)), v.id).toEqual([])
      expect(v.id).toMatch(/^vh_/)
    }
  })

  it('二手版：級 1、價 ＝ 同款 II 級 × 0.6 捨入到 10、一趟 +2、掩體 −5、後車廂與牌子與類同；比同款 II 便宜、比較弱', () => {
    for (const [id, name, from] of USED) {
      const u = byId('vehicle', id) as unknown as VehicleEntry
      const o = byId('vehicle', from) as unknown as VehicleEntry
      expect(u.name, id).toBe(name)
      expect([u.grade, u.class, u.brand, u.cargo], id).toEqual([1, o.class, o.brand, o.cargo])
      expect(u.price, id).toBe(Math.round((o.price * 0.6) / 10) * 10)
      expect(u.trip_min, id).toBe(o.trip_min + 2)
      expect(u.cover_hp, id).toBe(o.cover_hp - 5)
      expect(u.price).toBeLessThan(o.price)
    }
  })

  it('算出來的數字：街車裝渦輪加壓一趟 12.8 分鐘；騾子裝加大後車廂 22 種；雲梭裝大型貨架掩體 55', () => {
    const g = game()
    const own = (id: string, mods: string[]): OwnedVehicle => ({ uid: 'v1', id, since: 1, cargo: [], mods })
    expect(specOf(g.k, own('vh_street_1', ['vm_turbo']))).toMatchObject({ trip: 12.8, cargo: 2, cover: 30 })
    expect(specOf(g.k, own('vh_mule_2', ['vm_trunk']))).toMatchObject({ cargo: 22 })
    expect(specOf(g.k, own('vh_cloudshuttle_3', ['vm_rack_big']))).toMatchObject({ cargo: 10, cover: 55 })
  })

  it('裝上改裝之後的數字都在上限內（後車廂 ≤ 60、掩體 ≤ 200）：任何一台裝滿三個最大的', () => {
    const g = game()
    for (const v of vehicles) {
      const s = specOf(g.k, { uid: 'v1', id: v.id, since: 1, cargo: [], mods: ['vm_rack_big', 'vm_trunk', 'vm_plate'] })
      expect(s.cargo, v.id).toBeLessThanOrEqual(60)
      expect(s.cover, v.id).toBeLessThanOrEqual(200)
    }
  })
})

describe('M7-data-rules：改裝、車店、設施、規則表', () => {
  it('改裝四種（暫定：欄位表的例子）：vm_turbo、vm_rack_big、vm_trunk、vm_plate，效果與價錢照例子', () => {
    expect(ids('vehicle_mod').sort()).toEqual(['vm_plate', 'vm_rack_big', 'vm_trunk', 'vm_turbo'])
    expect(byId('vehicle_mod', 'vm_turbo')).toMatchObject({ name: '渦輪加壓', price: 2400, effect: { trip_mult: 0.8 } })
    expect(byId('vehicle_mod', 'vm_trunk')).toMatchObject({ price: 1200, effect: { cargo_add: 6 } })
    expect(byId('vehicle_mod', 'vm_plate')).toMatchObject({ price: 1500, effect: { cover_add: 20 } })
    expect(byId('vehicle_mod', 'vm_rack_big')).toMatchObject({ price: 900, effect: { trip_mult: 0.9, cargo_add: 4, cover_add: 10 } })
  })

  it('車店三家，id 是設施種類的 id；賣的與裝的引用都找得到；新車除了雲梭都有店賣、二手車行只賣二手、改裝店裝四種', () => {
    const g = game()
    const shops = list('vehicle_shop') as unknown as VehicleShopEntry[]
    expect(shops.map((s) => s.id).sort()).toEqual(['gas_garage', 'used_car_lot', 'vehicle_mod_shop'])
    for (const s of shops) expect(g.k.content.has('facility_type', s.id), s.id).toBe(true)
    const shop = (id: string) => shops.find((s) => s.id === id)!
    expect(shop('gas_garage').sells).toEqual(TABLE.map((r) => r[0]).filter((id) => !id.startsWith('vh_cloudshuttle')))
    expect(shop('gas_garage').mods ?? []).toEqual([])
    expect(shop('used_car_lot').sells).toEqual(USED.map((u) => u[0]))
    expect([...(shop('vehicle_mod_shop').mods ?? [])].sort()).toEqual(['vm_plate', 'vm_rack_big', 'vm_trunk', 'vm_turbo'])
    expect(shop('vehicle_mod_shop').sells ?? []).toEqual([])
    const sold = new Set(shops.flatMap((s) => s.sells ?? []))
    expect(ids('vehicle').filter((id) => !sold.has(id)).sort()).toEqual(['vh_cloudshuttle_2', 'vh_cloudshuttle_3'])
  })

  it('兩種新設施：功能只用 DATA 第 12 節的十一個；修車的設施（repair_at）還是 gas_garage', () => {
    const FUNCTIONS = ['buy', 'sell', 'work', 'rest', 'heal', 'modify', 'info', 'job_board', 'train', 'travel', 'dive']
    expect(byId('facility_type', 'used_car_lot')).toMatchObject({ name: '二手車行', functions: ['buy', 'sell'] })
    expect(byId('facility_type', 'vehicle_mod_shop')).toMatchObject({ name: '載具改裝', functions: ['modify'] })
    for (const id of ['used_car_lot', 'vehicle_mod_shop']) for (const f of byId('facility_type', id).functions as string[]) expect(FUNCTIONS).toContain(f)
    expect(game().k.content.has('facility_type', 'gas_garage')).toBe(true)
  })

  it('vehicle_rule：除了 mod_discounts，每一格等於程式裡的預設；district_mult 與 no_drive 不寫值', () => {
    const g = game()
    const { id, name, mod_discounts, ...rest } = g.k.content.get('vehicle_rule', 'default') as Rec
    expect([id, typeof name]).toEqual(['default', 'string'])
    const { mod_discounts: _d, ...def } = DEFAULT_VEHICLE_RULE
    expect(plain(rest)).toEqual(plain(def))
    expect(Array.isArray(mod_discounts) && (mod_discounts as unknown[]).length).toBe(1)
  })

  it('野薔薇的改裝折扣：走一趟或一家人任何一個旗標成立，改裝費 ×0.8（捨入到 10）；都沒有時照原價', () => {
    const g = game()
    const turbo = byId('vehicle_mod', 'vm_turbo') as unknown as VehicleModEntry
    expect(modPrice(g.k, g.state, turbo)).toEqual({ price: 2400, discounted: false })
    for (const flag of ['story:rg_roam_end_ride', 'story:fc_rose_end_family']) {
      const h = game()
      h.state.flags[flag] = true
      expect(modPrice(h.k, h.state, turbo), flag).toEqual({ price: 1920, discounted: true })
      expect(modPrice(h.k, h.state, byId('vehicle_mod', 'vm_rack_big') as unknown as VehicleModEntry), flag).toEqual({ price: 720, discounted: true })
    }
  })
})

describe('M7-data-rules：世界書的示範條目', () => {
  const entries = (): Rec[] => list('lore_entry')
  const cpp = (e: Rec): Rec => ((e.extensions as Rec | undefined)?.cpp ?? {}) as Rec
  const query = (g: Game, o: Partial<LoreQuery>): LoreQuery => ({ state: g.state, task: 'narrate', target: 'narrate', adult: false, scan: '', budget: 12000, explain: true, ...o })

  it('六筆，uid 從 9001 起不重複；每一種注入方式（常駐、關鍵字、依區、依層）至少一筆；變體一筆；沒有成人向、沒有停用', () => {
    const es = entries()
    expect(es).toHaveLength(6)
    expect(es.map((e) => e.uid).sort()).toEqual([9001, 9002, 9003, 9004, 9005, 9006])
    const modes = es.map((e) => cpp(e).mode)
    for (const m of ['constant', 'keyword', 'district', 'layer']) expect(modes, m).toContain(m)
    expect(es.some((e) => Array.isArray(cpp(e).variants) && (cpp(e).variants as unknown[]).length > 0)).toBe(true)
    for (const e of es) {
      expect(cpp(e).adult === true, String(e.id)).toBe(false)
      expect(e.disable === true, String(e.id)).toBe(false)
    }
  })

  it('只寫散文：每一筆都是繁體的非空文字、不含規則數字的寫法（骰、DC、%、C$）；依區的區 id 都是八區之一', () => {
    const EIGHT = ['hive', 'kabuki42', 'sakuramachi', 'crown', 'oldport', 'glass_shore', 'rustbelt', 'under']
    for (const e of entries()) {
      const text = [e.content, ...(((cpp(e).variants ?? []) as Rec[]).map((v) => v.content))].filter((x) => typeof x === 'string') as string[]
      expect(text.length, String(e.id)).toBeGreaterThan(0)
      for (const t of text) {
        expect(t.trim().length, String(e.id)).toBeGreaterThan(10)
        expect(t, String(e.id)).not.toMatch(/\dd\d|DC ?\d|\d+ ?%|C\$/)
      }
      for (const d of (cpp(e).districts ?? []) as string[]) expect(EIGHT).toContain(d)
    }
  })

  it('答得出來：常駐一定送；關鍵字命中才送；依區要站在那一區；依層要在網內；講車的條目看得到車的詞', () => {
    const g = game()
    const sent = (hits: Array<{ id: string; status: string }>): string[] => hits.filter((h) => (LORE_SENT as readonly string[]).includes(h.status)).map((h) => h.id)
    const none = answerLore(g.k, query(g, { scan: '' }))
    expect(sent(none).length).toBeGreaterThanOrEqual(1)
    const keywords = entries().filter((e) => cpp(e).mode === 'keyword')
    for (const e of keywords) {
      const first = (e.key as string[])[0]!
      expect(sent(answerLore(g.k, query(g, { scan: `他提到了${first}` }))), String(e.id)).toContain(e.id)
      expect(sent(none), String(e.id)).not.toContain(e.id)
    }
    const dist = entries().find((e) => cpp(e).mode === 'district')!
    const there = game()
    there.state.location.district = (cpp(dist).districts as string[])[0]!
    expect(sent(answerLore(there.k, query(there, {}))), 'district').toContain(dist.id)
    expect(sent(none), 'district 不在那一區').not.toContain(dist.id)
    const net = entries().find((e) => cpp(e).mode === 'layer')!
    const inNet = game()
    inNet.state.location.subnet = { id: 'any_subnet', layer: 1 }
    const wantNet = cpp(net).layer === 'net'
    expect(sent(answerLore(inNet.k, query(inNet, {}))).includes(net.id as string)).toBe(wantNet)
    expect(sent(none).includes(net.id as string)).toBe(!wantNet)
    const car = entries().find((e) => (e.key as string[] | undefined)?.some((k) => /車/.test(k)))
    expect(car, '講車的條目').toBeTruthy()
  })
})

describe('M7-data-rules：崑崙骨架一筆（Q13 暫照建議 (a)）', () => {
  const frame = (): Rec => byId('mech_frame', 'mf_sword_3')

  it('御劍 III 照 ITEMS 14.2 那一列：耐久 45、護甲 +4、行動點 +2、持續 2+sync、掛點 2／2／2、回灌照標準、違禁、價 3,960,000／骨架價 7,920', () => {
    expect(list('mech_frame')).toHaveLength(1)
    expect(frame()).toMatchObject({
      name: '御劍 III', brand: 'kunlun', grade: 3, legal: 'banned', price: 3960000, frame_price: 7920, durability: 45, armor_bonus: 4, ap_bonus: 2,
      duration: '2+sync', hardpoints: [2, 2, 2], backlash: [10, 20, 30, 50], series: 'mf_sword',
    })
  })

  it('帶器靈招牌、牌子是崑崙：器靈訂閱每週 238（7,920 × 3% 四捨五入）；沒寫出廠武器（資料裡沒有 mech_weapon）', () => {
    const g = game()
    expect(spiritBranded(g.k, { frame: 'mf_sword_3' } as never)).toBe(true)
    expect(spiritAmount(g.k, { frame: 'mf_sword_3' } as never)).toBe(238)
    expect(frame().stock).toBeUndefined()
  })

  it('整個檔可以拿掉：骨架不被別的資料引用（改選 Q13 (b) 時刪檔就好）', () => {
    const refs = JSON.stringify([...list('vehicle'), ...list('vehicle_shop'), ...list('lore_entry'), ...list('npc'), ...list('event')])
    expect(refs).not.toContain('mf_sword_3')
  })
})
