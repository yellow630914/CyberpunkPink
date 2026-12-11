// 不變式 3180（dev/work/0i8-b.md 第 3 節）。
// 0i8 B 半：介面端的小純函式（送禮清單扣掉穿著的、同一行效果去重）。
import { describe, expect, it } from 'vitest'
import { giftEntries } from '../../src/lib/wearers'
import { collapseSame } from '../../src/lib/bodyView'
import packIoSrc from '../../src/components/editor/PackIoPanel.vue?raw'

describe('0i8：送禮清單', () => {
  const pistol = { key: 'a', what: 'uid1', qty: 1, stack: { id: 'gun_pistol' }, name: '手槍' }
  const pistol2 = { key: 'b', what: 'uid2', qty: 1, stack: { id: 'gun_pistol' }, name: '手槍' }
  const flowers = { key: 'c', what: null, qty: 2, stack: { id: 'it_flower' }, name: '花' }

  it('穿在身上的不列；同一個物品 id 合成一行', () => {
    const dress = { slots: [{ item: 'uid1' }], carry: [] }
    const got = giftEntries([pistol, pistol2, flowers], [dress])
    expect(got.find((g) => g.id === 'gun_pistol')?.qty).toBe(1)
    expect(got.find((g) => g.id === 'it_flower')?.qty).toBe(2)
  })

  it('夥伴帶著的也扣掉；沒人穿時全列', () => {
    expect(giftEntries([pistol, pistol2], [null])[0].qty).toBe(2)
    const partner = { slots: [], carry: [{ item: 'uid2' }] }
    expect(giftEntries([pistol, pistol2], [{ slots: [{ item: 'uid1' }] }, partner])).toEqual([])
  })
})

describe('0i8：兩條義腿的同一行效果', () => {
  it('一樣的句子只寫一次並標件數；同類只算最高的不標', () => {
    expect(collapseSame(['護甲 +1', '護甲 +1', '耐受 +5'])).toEqual(['護甲 +1（2 件，每件都算）', '耐受 +5'])
    expect(collapseSame(['同類只算最高的一件', '同類只算最高的一件'])).toEqual(['同類只算最高的一件'])
  })
})

describe('0i8：匯入說的「沒問題」只指形狀（最高準則：不因內容擋玩家匯入的東西）', () => {
  it('標籤寫「形狀沒問題」並說明逐筆的檢查在編輯器、有錯的筆不擋存檔', () => {
    expect(packIoSrc).toContain('形狀沒問題')
    expect(packIoSrc).toMatch(/data-import-scope[^>]*>[^<]*有錯的筆不會擋住存檔/)
  })
})
