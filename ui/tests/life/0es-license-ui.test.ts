// 驗收測試：0es（授權鎖的買法與帳單的訂閱、保養標籤）。畫面不算價錢也不判斷買法：價錢、每週費用、說明是引擎的 ShelfRow.license；
// 這裡驗購物車的列（買法不同是不同的列、送給引擎的購物車帶 license）與帳單項目的種類標籤（照引擎帳單項目 id 的前綴）。
import { describe, expect, it } from 'vitest'
import { SUBSCRIPTION_PREFIX, UPKEEP_PREFIX } from '@engine/src/features/cyberware'
import shopSrc from '../../src/dialogs/ShopDialog.vue?raw'
import billsSrc from '../../src/dialogs/BillsDialog.vue?raw'
import { BILL_KIND_NAME, addRow, billKindOf, rowKey, toCart } from '../../src/lib/lifeView'

describe('購物車的買法', () => {
  it('同一件義體選不同買法是不同的列；買斷等於沒寫', () => {
    let rows = addRow([], 'buy', 'bp_eye', 1, undefined, false, undefined, 'subscription')
    rows = addRow(rows, 'buy', 'bp_eye', 1, undefined, false, undefined, 'contract')
    rows = addRow(rows, 'buy', 'bp_eye')
    rows = addRow(rows, 'buy', 'bp_eye', 1, undefined, false, undefined, 'buyout')
    expect(rows.map((r) => [r.license ?? 'buyout', r.qty])).toEqual([['subscription', 1], ['contract', 1], ['buyout', 2]])
    expect(new Set(rows.map(rowKey)).size).toBe(3)
    // 同一個買法再放一次是加個數
    rows = addRow(rows, 'buy', 'bp_eye', 1, undefined, false, undefined, 'subscription')
    expect(rows[0]).toMatchObject({ license: 'subscription', qty: 2 })
  })

  it('送給引擎的購物車：訂閱與契約帶 license，買斷不帶', () => {
    const rows = addRow(addRow([], 'buy', 'bp_eye', 1, undefined, false, undefined, 'contract'), 'buy', 'bp_ear')
    expect(toCart(rows, 'cred').buy).toEqual([{ item: 'bp_eye', qty: 1, license: 'contract' }, { item: 'bp_ear', qty: 1 }])
  })

  it('商店畫面：放進車前先選買法（資料全來自引擎的 ShelfRow.license），車裡的列寫出買法', () => {
    expect(shopSrc).toContain('data-license-pick')
    expect(shopSrc).toContain('data-license-opt')
    expect(shopSrc).toContain('.license')
    expect(shopSrc).toContain('licenseTag(r.license)')
    expect(shopSrc).not.toContain('* 0.03')
  })
})

describe('帳單項目的種類', () => {
  it('義體訂閱標「訂閱」、保養標「保養」、其他沒有標籤', () => {
    expect(billKindOf(`${SUBSCRIPTION_PREFIX}pr12`)).toBe('subscription')
    expect(billKindOf(`${UPKEEP_PREFIX}pr12`)).toBe('upkeep')
    expect(billKindOf('rent')).toBeNull()
    expect(BILL_KIND_NAME).toEqual({ subscription: '訂閱', upkeep: '保養' })
  })

  it('帳單視窗：下一週的每一項與剛結算的每一項都標種類', () => {
    expect(billsSrc.match(/data-bill-kind/g)?.length).toBe(2)
  })
})
