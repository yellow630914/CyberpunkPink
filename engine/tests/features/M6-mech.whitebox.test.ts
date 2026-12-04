// 白箱測試（M6 收尾・丙）：features/mech 的整備小工具——付錢（garage_common.ts）、零件與殘件（parts.ts）、板材與招牌。
// 規格：CRAFTING 15.3（一次修理吃的零件、機甲殘件一件抵兩件）、15.4（板槽與輔助槽）；ITEMS 14.1（骨架價）、14.6；dev/work/M6-mech-garage.md；dev/adr/0021 第一節。
// 補的是覆蓋率報告上沒走到的分支：指定付款方式、金額 0、兩種錢都不夠的句子；骨架價的三層退路；殘件的等級退回骨架、沒有骨架；
// 殘件拆開一半的另一半先用、授權鎖的牌子、同級零件的順序；招牌的三種寫法；沒有骨架時板材不夾。都是純函式（內容用假的查表）。

import { describe, expect, it } from 'vitest'
import { moneyBlock, payPool } from '../../src/features/mech/garage_common'
import { brandLock, fillNeeds, framePrice, hasTrait, partInfo, plateBonus, plateCap, repairCoef, scrapInfo, weaponPrice } from '../../src/features/mech/parts'

type Rec = Record<string, unknown>

function content(db: Record<string, Record<string, Rec>>) {
  return { content: { hasKind: (kind: string) => kind in db, get: (kind: string, id: string) => db[kind]?.[id], list: (kind: string) => Object.values(db[kind] ?? {}) } } as never
}
const DB = {
  part: {
    ac_1: { id: 'ac_1', name: '致動器 I', type: 'actuator', grade: 1, brand: 'arms' },
    ac_1b: { id: 'ac_1b', name: '致動器 I（櫻）', type: 'actuator', grade: 1, brand: 'hizakura' },
    ac_3: { id: 'ac_3', name: '致動器 III', type: 'actuator', grade: 3, brand: 'arms' },
    pl_1: { id: 'pl_1', type: 'plate', grade: 1 },
    pl_9: { id: 'pl_9', type: 'plate', grade: 9 },
    bad: { id: 'bad', type: '', grade: 1 },
    nog: { id: 'nog', type: 'plate', grade: 'x' },
  },
  item: {
    mech_scrap_f1: { id: 'mech_scrap_f1', kind: 'mech_scrap', frame: 'f1' },
    mech_scrap_f2: { id: 'mech_scrap_f2', name: '櫻的殘件', kind: 'mech_scrap', frame: 'f2', grade: 2 },
    mech_scrap_none: { id: 'mech_scrap_none', kind: 'mech_scrap', frame: 'f_missing' },
    mech_scrap_noframe: { id: 'mech_scrap_noframe', kind: 'mech_scrap' },
    junk: { id: 'junk', kind: 'junk' },
  },
  mech_frame: {
    f1: { id: 'f1', grade: 1, brand: 'arms', durability: 33, price: 50000 },
    f2: { id: 'f2', grade: 2, brand: 'hizakura', durability: 40, frame_price: 77 },
  },
  mech_weapon: { w1: { id: 'w1', price: 300 }, w2: { id: 'w2', price: 'x' } },
}
const K = content(DB)
const bag = (list: Array<[string, number]>) => ({ inventory: list.map(([id, qty]) => ({ id, qty })) }) as never

describe('付錢（garage_common.ts；CRAFTING 15.3、ITEMS 14.6 的費用）', () => {
  const money = { cred: 100, cash: 50 } as never
  it('payPool：金額 0 以下用指定的（沒指定是帳戶）；指定了只看那一種；沒指定先帳戶、不夠再現金、都不夠是 null（不拆兩邊付）', () => {
    expect(payPool(money, 0)).toBe('cred')
    expect(payPool(money, -5, 'cash')).toBe('cash')
    expect(payPool(money, 60, 'cash')).toBeNull()
    expect(payPool(money, 50, 'cash')).toBe('cash')
    expect(payPool(money, 120)).toBeNull()
    expect(payPool({ cred: 10, cash: 50 } as never, 40)).toBe('cash')
  })

  it('moneyBlock：指定方式不夠寫那一種有多少；沒指定寫兩種；夠或 0 是 null', () => {
    expect(moneyBlock({ money }, 60, 'cash', '修理費')).toBe('修理費要 C$60，現金只有 C$50。')
    expect(moneyBlock({ money }, 200, 'cred')).toBe('費用要 C$200，帳戶只有 C$100。')
    expect(moneyBlock({ money }, 120)).toBe('費用要 C$120，帳戶有 C$100、現金有 C$50，都不夠。')
    expect(moneyBlock({ money }, 0, 'cash')).toBeNull()
  })
})

describe('價錢與係數（ITEMS 14.1：骨架價 frame_price，沒寫是目錄價 × 0.002）', () => {
  it('framePrice：沒有骨架 0；有 frame_price 用它；只有 price 照乘；都沒有 0', () => {
    expect(framePrice(undefined)).toBe(0)
    expect(framePrice({ frame_price: 77 } as never)).toBe(77)
    expect(framePrice({ price: 50000 } as never)).toBe(100)
    expect(framePrice({ price: Number.NaN } as never)).toBe(0)
  })

  it('weaponPrice：查不到、price 不是數字、沒有這個內容種類都是 0', () => {
    expect(weaponPrice(K, 'w1')).toBe(300)
    expect(weaponPrice(K, 'w2')).toBe(0)
    expect(weaponPrice(K, 'w9')).toBe(0)
    expect(weaponPrice(content({}), 'w1')).toBe(0)
  })

  it('repairCoef：沒寫或負的是 1；0 照用', () => {
    expect(repairCoef(undefined)).toBe(1)
    expect(repairCoef({ repair_coef: -1 } as never)).toBe(1)
    expect(repairCoef({ repair_coef: 0 } as never)).toBe(0)
  })
})

describe('零件與殘件（CRAFTING 15.3：殘件一件抵兩件）', () => {
  it('partInfo：type 是空的、grade 不是數字、沒有 part 這個種類都是 undefined；沒寫名字用 id', () => {
    expect(partInfo(K, 'bad')).toBeUndefined()
    expect(partInfo(K, 'nog')).toBeUndefined()
    expect(partInfo(K, null)).toBeUndefined()
    expect(partInfo(content({}), 'ac_1')).toBeUndefined()
    expect(partInfo(K, 'pl_1')).toEqual({ id: 'pl_1', name: 'pl_1', type: 'plate', grade: 1, brand: undefined, price: 0 })
  })

  it('scrapInfo：物品沒寫 grade 用骨架的；骨架查不到又沒寫 grade、沒寫 frame、不是殘件、沒有 item 種類都是 undefined', () => {
    expect(scrapInfo(K, 'mech_scrap_f1')).toEqual({ id: 'mech_scrap_f1', name: 'mech_scrap_f1', frame: 'f1', grade: 1, brand: 'arms' })
    expect(scrapInfo(K, 'mech_scrap_f2')).toMatchObject({ grade: 2, brand: 'hizakura', name: '櫻的殘件' })
    for (const id of ['mech_scrap_none', 'mech_scrap_noframe', 'junk', 'nothing']) expect(scrapInfo(K, id), id).toBeUndefined()
    expect(scrapInfo(content({}), 'mech_scrap_f1')).toBeUndefined()
  })

  it('fillNeeds：同級的零件照 id 排；牌子不對的不用；零件不夠拆殘件，拆開的另一半下一個需求先用（只扣一件）', () => {
    const needs = [
      { type: 'actuator', grade: 1, brand: 'arms', label: '致動器' },
      { type: 'actuator', grade: 1, brand: 'arms', label: '第 2 件致動器' },
      { type: 'plate', grade: 1, label: '板材' },
    ]
    const r = fillNeeds(K, bag([['ac_1b', 2], ['ac_1', 1], ['mech_scrap_f1', 1]]), needs)
    expect(r.filled.map((f) => [f.by, f.id])).toEqual([['part', 'ac_1'], ['scrap', 'mech_scrap_f1'], ['scrap', 'mech_scrap_f1']])
    expect(r.changes).toEqual([{ op: 'item', id: 'ac_1', qty: -1 }, { op: 'item', id: 'mech_scrap_f1', qty: -1 }])
    expect(r.missing).toEqual([])
    expect(r.scraps).toBe(1)
  })

  it('fillNeeds：殘件的等級不夠、牌子不對都不能抵；缺的列在 missing，用到的照樣列在 changes（呼叫的人看 missing 擋下）', () => {
    const r = fillNeeds(K, bag([['mech_scrap_f1', 1], ['ac_3', 1]]), [
      { type: 'actuator', grade: 2, brand: 'hizakura', label: '致動器' },
      { type: 'actuator', grade: 3, label: '第 2 件致動器' },
    ])
    expect(r.filled.map((f) => f.by)).toEqual([null, 'part'])
    expect(r.missing.map((n) => n.label)).toEqual(['致動器'])
    expect(r.changes).toEqual([{ op: 'item', id: 'ac_3', qty: -1 }])
  })

  it('brandLock：只有 locked_brands 裡的牌子（預設 hizakura）鎖；沒有骨架、沒有牌子不鎖', () => {
    expect(brandLock(K, { brand: 'hizakura' } as never)).toBe('hizakura')
    expect(brandLock(K, { brand: 'arms' } as never)).toBeUndefined()
    expect(brandLock(K, undefined)).toBeUndefined()
  })

  it('hasTrait：字串、{ id }、{ 鍵: true } 三種寫法；{ 鍵: false }、別的不算', () => {
    const f = { traits: ['a', { id: 'b' }, { c: true }, { d: false }, 3] } as never
    expect(['a', 'b', 'c'].map((t) => hasTrait(f, t))).toEqual([true, true, true])
    expect(['d', 'e'].map((t) => hasTrait(f, t))).toEqual([false, false])
    expect(hasTrait(undefined, 'a')).toBe(false)
  })
})

describe('板材（CRAFTING 15.4：連同骨架不超過同級精英生命 × cap_mult）', () => {
  it('plateCap：等級夾在 1～5', () => {
    expect(plateCap(K, 0)).toBe(plateCap(K, 1))
    expect(plateCap(K, 9)).toBe(plateCap(K, 5))
    expect(plateCap(K, 1)).toBe(44)
  })

  it('plateBonus：不是板材、查不到的略過；等級超出表夾到最後一格；骨架查不到不夾上限；夾完不會是負的', () => {
    const m = (frame: string, plates: Array<string | null>) => ({ frame, grade: 1, mounts: { plates, aux: [] } }) as never
    expect(plateBonus(K, m('f_missing', ['pl_1', 'pl_9', 'ac_1', null, 'zz']))).toBe(3 + 6)
    expect(plateBonus(K, m('f1', ['pl_9', 'pl_9', 'pl_9']))).toBe(44 - 33)
    expect(plateBonus(content({ ...DB, mech_frame: { f9: { id: 'f9', grade: 1, durability: 60 } } }), m('f9', ['pl_1']))).toBe(0)
  })
})
