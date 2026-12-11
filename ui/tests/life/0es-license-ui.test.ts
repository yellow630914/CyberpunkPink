// 驗收測試：0es、0ie（授權鎖的授權費、保養的帳單標籤）。授權鎖沒有買法可選（一律照售價買、買下掛鎖）：商店畫面沒有選買法的面板、購物車的列沒有 license；
// 這裡驗購物車的列、送給引擎的購物車，以及帳單項目的種類標籤（照引擎帳單項目 id 的前綴）。
import { describe, expect, it } from 'vitest'
import { SUBSCRIPTION_PREFIX, UPKEEP_PREFIX } from '@engine/src/features/cyberware'
import shopSrc from '../../src/dialogs/ShopDialog.vue?raw'
import billsSrc from '../../src/dialogs/BillsDialog.vue?raw'
import { BILL_KIND_NAME, addRow, billKindLabel, billKindOf, rowKey, toCart } from '../../src/lib/lifeView'

describe('購物車', () => {
  it('同一件義體放兩次是同一列、加個數；列上沒有買法', () => {
    let rows = addRow([], 'buy', 'bp_eye')
    rows = addRow(rows, 'buy', 'bp_eye')
    expect(rows).toEqual([{ mode: 'buy', item: 'bp_eye', qty: 2 }])
    expect(rowKey(rows[0]!)).toBe('buy:bp_eye:')
  })

  it('送給引擎的購物車：不帶 license', () => {
    const rows = addRow(addRow([], 'buy', 'bp_eye'), 'buy', 'bp_ear')
    expect(toCart(rows, 'cred').buy).toEqual([{ item: 'bp_eye', qty: 1 }, { item: 'bp_ear', qty: 1 }])
  })

  it('商店畫面：沒有選買法的面板，也沒有任何一條價錢算式', () => {
    expect(shopSrc).not.toContain('data-license-pick')
    expect(shopSrc).not.toContain('data-license-opt')
    expect(shopSrc).not.toContain('licenseTag')
    expect(shopSrc).not.toContain('* 0.03')
  })
})

describe('帳單項目的種類', () => {
  it('義體的授權費標「授權費」、保養標「保養」、其他沒有標籤', () => {
    expect(billKindOf(`${SUBSCRIPTION_PREFIX}pr12`)).toBe('subscription')
    expect(billKindOf(`${UPKEEP_PREFIX}pr12`)).toBe('upkeep')
    expect(billKindOf('rent')).toBeNull()
    expect(BILL_KIND_NAME).toEqual({ subscription: '授權費', upkeep: '保養' })
  })

  it('帳單視窗：下一週的每一項與剛結算的每一項都標種類', () => {
    expect(billsSrc.match(/data-bill-kind/g)?.length).toBe(2)
  })
})

describe('0if 項 4b、4c：標籤不重複、編號連續', () => {
  it('項目名裡已經有「保養」「授權費」就不再標一次；名字沒寫才標；不是這兩種不標', () => {
    expect(billKindLabel(`${UPKEEP_PREFIX}pr12`, '生體爪・芽保養')).toBeNull()
    expect(billKindLabel(`${SUBSCRIPTION_PREFIX}pr12`, '緋櫻義臂授權費')).toBeNull()
    expect(billKindLabel(`${UPKEEP_PREFIX}pr12`, '甲殼背甲')).toBe('保養')
    expect(billKindLabel(`${SUBSCRIPTION_PREFIX}pr12`, '緋櫻義臂')).toBe('授權費')
    expect(billKindLabel('rent', '房租')).toBeNull()
  })

  it('帳單視窗：支出的編號用畫面上的第幾項（1、2、3……）、不用帳單的優先順序（會跳 1、4）；優先順序放在提示', () => {
    expect(billsSrc).toContain('v-for="(r, i) in rows.dues"')
    expect(billsSrc).toContain('{{ i + 1 }}')
    expect(billsSrc).toContain('帳單的優先順序 ${r.order}')
    expect(billsSrc).not.toContain('{{ r.order }}')
  })
})
