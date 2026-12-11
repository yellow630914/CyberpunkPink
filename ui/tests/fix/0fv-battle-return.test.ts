// 驗收測試：dev/work/0fv-battle-load.md（cpp-ui）。戰鬥中讀檔之後，打完回到正確的畫面，不被送回標題。
import { describe, expect, it } from 'vitest'
import { battleReturn, usableFrom } from '../../src/lib/battleReturn'
import appSrc from '../../src/App.vue?raw'
import battleSrc from '../../src/lib/useBattle.ts?raw'

const none = { commission: false }

describe('0fv 打完回哪一頁', () => {
  it('標題、戰場、場景這些頁不能當作打完回去的頁', () => {
    for (const f of ['/title', '/newgame', '/combat', '/netcombat?x=1', '/scene', '/opinion', '/editor', '/workshop', '', undefined, 'title']) expect(usableFrom(f)).toBe(false)
    for (const f of ['/', '/site', '/commission', '/subnet', '/outside']) expect(usableFrom(f)).toBe(true)
  })
  it('讀檔從標題進來（from=/title）：沒有委託回主畫面', () => {
    expect(battleReturn('/title', none)).toBe('/')
  })
  it('讀檔從標題進來：委託還在，回委託頁', () => {
    expect(battleReturn('/title', { commission: true })).toBe('/') // 0ew-6：委託的戰鬥也回主畫面（副本模式）
    expect(battleReturn('/', { commission: true })).toBe('/')
  })
  it('委託已經失敗收掉（回到入口）：回主畫面', () => {
    expect(battleReturn('/title', { commission: false })).toBe('/')
    expect(battleReturn('/', { commission: false })).toBe('/')
  })
  it('正常從別頁連來的照 from', () => {
    expect(battleReturn('/site', none)).toBe('/site')
    expect(battleReturn('/commission', none)).toBe('/commission')
    expect(battleReturn('/site', { commission: true })).toBe('/site')
  })
  it('App 看網址：讀檔後離開標題時戰鬥畫面會接上；戰鬥畫面用 battleReturn 決定回哪', () => {
    expect(appSrc).toMatch(/\[eng\.inBattle \|\| !!eng\.pendingDefeat, route\.path\]/)
    expect(battleSrc).toContain('battleReturn(from')
  })
})
