// 0jy：直播相關的「?」補說明與月台市修理匠店內的預設選項。不變式 3707
// 只讀元件原始碼：說明文字是 Hint 的內文，這裡確認它在對的那個 Hint 裡。
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const src = (p: string) => readFileSync(resolve(__dirname, '../../src', p), 'utf8')
const hintsOf = (s: string) => [...s.matchAll(/<Hint[^>]*>([\s\S]*?)<\/Hint>/g)].map(m => m[1]!)

describe('0jy 直播的「?」', () => {
  it('頻道面板「設備」的「?」寫了鏡頭在哪買、怎麼戴、怎麼開播', () => {
    const h = hintsOf(src('components/channel/SidePanels.vue')).find(t => t.includes('帶設備欄位'))
    expect(h).toBeTruthy()
    expect(h).toContain('電器行')
    expect(h).toContain('攝影臂戴在飾品的通用格')
    expect(h).toContain('跟拍蜂放在背包')
    expect(h).toContain('委託副本')
  })
  it('開播小卡目標的「?」說明「他」與「釘住」', () => {
    const h = hintsOf(src('components/live/LiveGo.vue')).find(t => t.includes('每達成一條'))
    expect(h).toBeTruthy()
    expect(h).toContain('「他」')
    expect(h).toContain('首領')
    expect(h).toContain('精英')
    expect(h).toContain('「釘住」')
    expect(h).toContain('內海戰鬥')
  })
  it('租住處的選項站在別的設施裡不列（預設才不會落在它身上）', () => {
    const s = src('screens/MainScreen.vue')
    expect(s).toMatch(/x\.facility === w\.value\.facility\.marker/)
  })
})
