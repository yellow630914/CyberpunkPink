// 白箱測試（M6 收尾・丙）：features/creation 的私處欄位 look.private（lookPrivate.ts；M6-private-fields）。
// 規格：CHARACTER 1.1 節「身體」最後一列、1.2 節「私處的欄位」；DATA 第 8 節；dev/work/M6-private-fields.md。
// 補的是覆蓋率報告上沒走到的分支：舊格式裡有兩個以上新清單的詞條、一組只寫大小或只寫類型的組字，以及格式檢查與讀回的退路。純函式。

import { describe, expect, it } from 'vitest'
import { adultLookText, normalizePrivate, privateBlock, privateOf, privateText, readPrivate } from '../../src/features/creation'

describe('readPrivate：舊格式 { options, text } 讀成 { detail, text }（不丟字）', () => {
  it('兩個以上的詞條在新清單裡：只有第一個成為 detail，後面的照順序接進 text 前面', () => {
    expect(readPrivate({ options: ['自然', '光滑', '自訂的'], text: '補充' })).toEqual({ detail: '自然', text: '光滑、自訂的。補充' })
  })

  it('空字串的詞條略過；沒有任何在清單裡的：沒有 detail；全空回空的', () => {
    expect(readPrivate({ options: ['', '自訂的'], text: '' })).toEqual({ text: '自訂的' })
    expect(readPrivate({ options: [], text: '' })).toEqual({})
    expect(readPrivate({ options: 'x', text: 3 })).toEqual({})
  })

  it('新格式：不在清單裡的值略過；兩格都不對的組整組沒有；不是物件回空的', () => {
    expect(readPrivate({ vulva: { size: '巨', shape: '豐厚' }, penis: { size: 'x' }, detail: '不存在', text: '' })).toEqual({ vulva: { shape: '豐厚' } })
    expect(readPrivate('x')).toEqual({})
  })
})

describe('privateText（CHARACTER 1.2 節：私處一句「大小、類型、細節」）', () => {
  it('陰部只寫大小或只寫類型、陰莖只寫類型：沒寫的格略過', () => {
    expect(privateText({ vulva: { size: '中' } }, 'female')).toBe('私處：陰部陰蒂中。')
    expect(privateText({ vulva: { shape: '花瓣狀' } }, 'female')).toBe('私處：陰部陰唇花瓣狀。')
    expect(privateText({ penis: { shape: '直' } }, 'male')).toBe('私處：陰莖類型直。')
  })

  it('只有補充：補充自己一段；性別沒有的那一組不寫（保留在存檔裡）', () => {
    expect(privateText({ text: '有刺青' }, 'female')).toBe('私處：有刺青。')
    expect(privateText({ penis: { size: '大' } }, 'female')).toBe('')
    expect(privateText({ penis: { size: '大' }, vulva: { size: '小' } }, 'futa')).toBe('私處：陰莖大小大；陰部陰蒂小。')
  })

  it('adultLookText：look 不是物件時只有身體描寫（不丟錯）', () => {
    expect(adultLookText('x', 'female')).toBe(adultLookText({}, 'female'))
  })
})

describe('privateBlock 與 normalizePrivate 的退路', () => {
  it('舊格式只查型別：options 有不是字串的、text 不是字串都擋', () => {
    expect(privateBlock({ options: ['a', 1], text: '' })).toBe('私處的外觀格式不對。')
    expect(privateBlock({ options: ['a'] })).toBe('私處的外觀格式不對。')
    expect(privateBlock({ options: ['a'], text: '' })).toBeNull()
  })

  it('不認得的性別：只查格式與值，不查「這個性別有沒有那一組」', () => {
    expect(privateBlock({ penis: { size: '大' } }, 'robot')).toBeNull()
    expect(privateBlock({ penis: { size: '大' } }, 'female')).toBe('女性沒有陰莖那一組。')
    expect(privateBlock({ penis: undefined, text: undefined, detail: undefined }, 'female')).toBeNull()
  })

  it('normalizePrivate：舊格式不截斷（超過 60 字照留、沒有提醒）；什麼都沒有回 undefined', () => {
    const long = '字'.repeat(80)
    const r = normalizePrivate({ options: [], text: long })
    expect(r.value).toEqual({ text: long })
    expect(r.notes).toEqual([])
    expect(normalizePrivate({}).value).toBeUndefined()
  })

  it('privateOf：角色不在、沒有 profile、look 不是物件都是空的', () => {
    const actors = { a: { ext: {} }, b: { ext: { profile: { look: 'x' } } }, c: { ext: { profile: { look: { private: { detail: '自然' } } } } } } as never
    expect(privateOf({ actors }, 'zz')).toEqual({})
    expect(privateOf({ actors }, 'a')).toEqual({})
    expect(privateOf({ actors }, 'b')).toEqual({})
    expect(privateOf({ actors }, 'c')).toEqual({ detail: '自然' })
  })
})
