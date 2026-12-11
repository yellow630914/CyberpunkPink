// 0ge（dev/work/0ge-dress-rule.md；0fz 重驗）：自由行動後日誌最上面多一則「你在家待了好一陣子。」，把行動結果擠到第二則。
// 根因：在家待滿 3 小時的那一份報告（引擎 home.stay）接在行動結果後面提交，日誌新的在最上面；它只有一句固定的摘要，沒有別的內容。
// 修法：日誌與封存的紀錄都不畫它（LOG_HIDDEN_ACTIONS，和走路、記帳那幾種同一份名單）；它帶的事件是另外的報告，照樣畫。
import { describe, expect, it } from 'vitest'
import { STAY_ACTION } from '@engine/src/features/home'
import { HOME_STAY_ACTION, LOG_HIDDEN_ACTIONS } from '../../src/lib/engineView'

describe('0ge：在家待滿 3 小時那一則不進日誌', () => {
  it('畫面的名單和引擎的報告種類是同一個字；在隱藏名單裡', () => {
    expect(HOME_STAY_ACTION).toBe(STAY_ACTION)
    expect(LOG_HIDDEN_ACTIONS.has(STAY_ACTION)).toBe(true)
  })
  it('事件、自由行動、進出家門的報告照樣畫', () => {
    for (const a of ['free', 'home.enter', 'home.exit', 'home.rest', 'event.choose']) expect(LOG_HIDDEN_ACTIONS.has(a)).toBe(false)
  })
})
