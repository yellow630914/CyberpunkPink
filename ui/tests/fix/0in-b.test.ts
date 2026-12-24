// 驗收測試：dev/work/0in-b.md（cpp-ui）。畫面端：戰鬥中快速存檔鈕、戰敗頁標籤、玩家文字不露工單代號、匯入框、
// 預覽圖例、副本中的接案頁、開新局頁、巴士車資圖示、網內路人。
import { afterEach, describe, expect, it, vi } from 'vitest'
import StatusBar from '../../src/components/StatusBar.vue'
import { markLegend } from '../../src/lib/commissionView'
import { QUICKSAVE_IN_COMBAT } from '../../src/lib/keys'
import outsideSrc from '../../src/lib/outsideView.ts?raw'
import defeatSrc from '../../src/components/combat/DefeatPanel.vue?raw'
import saveSrc from '../../src/dialogs/SaveDialog.vue?raw'
import newGameSrc from '../../src/screens/NewGameScreen.vue?raw'
import commissionSrc from '../../src/screens/CommissionScreen.vue?raw'
import transitSrc from '../../src/components/CityTransit.vue?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import { html, setup } from '../scene/fixtures'
import { setup as commissionSetup } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage })

describe('0in ⑥ 戰鬥中快速存檔鈕', () => {
  it('在戰鬥頁面鈕灰掉、提示與 F5 同一句；不在戰鬥頁面照常', async () => {
    const s = commissionSetup({ seed: 7 })
    s.e.startBattle(BATTLE_SETUPS.encounter())
    // /opinion 只有真的有進行中的輿論戰才算（準備頁不算；0ke-C）
    for (const path of ['/combat', '/netcombat']) {
      const h = await html(s.pinia, StatusBar, {}, path)
      const btn = h.slice(h.indexOf('data-quicksave-btn') - 400, h.indexOf('data-quicksave-btn') + 40)
      expect(btn).toContain('is-unavailable')
      expect(btn).toContain(QUICKSAVE_IN_COMBAT)
    }
    const h = await html((await setup()).pinia, StatusBar, {}, '/')
    const i = h.indexOf('data-quicksave-btn')
    expect(h.slice(i - 400, i + 40)).not.toContain(QUICKSAVE_IN_COMBAT)
  })
})

describe('0in 戰敗頁與玩家文字', () => {
  it('勝方是 none 或空就不畫「得勝」那一格', () => {
    expect(defeatSrc).toContain("f === 'none'")
    expect(defeatSrc).toContain('v-if="winner"')
  })
  it('三選一的說明不露工單代號', () => {
    expect(outsideSrc).not.toMatch(/0ct/)
  })
})

describe('0in 匯入框、預覽圖例、接案頁、開新局頁', () => {
  it('沒有進行中的局時匯出那一列不列上一局', () => {
    expect(saveSrc).toContain("eng.hasCharacter ? `第 ${g.day} 天・${g.placeLabel}` : '還沒有讀進來的局'")
  })
  it('預覽圖例：上鎖的門「鎖」與橘框的掩體有說明；沒出現的不列', () => {
    expect(markLegend([['door_locked', 'floor']]).map(l => l.mark)).toEqual(['鎖'])
    expect(markLegend([['cover', 'half_cover']]).map(l => l.mark)).toEqual(['橘框'])
    expect(markLegend([['floor']])).toEqual([])
  })
  it('副本進行中、沒有中間人的案子時，接案頁不掛清單（不寫簡報、不寫進行中 0 件）', () => {
    expect(commissionSrc).toContain('data-take-in-run')
    expect(commissionSrc.indexOf('data-take-in-run')).toBeLessThan(commissionSrc.indexOf('<TakePanel'))
  })
  it('開新局頁不留示意世界的說明', () => {
    expect(newGameSrc).not.toContain('只在示意世界上提供')
  })
})

describe('0in 巴士車資與網內路人', () => {
  it('查路線的總車資照每一段的線收什麼畫圖示', () => {
    expect(transitSrc).toContain('planPay')
    expect(transitSrc).not.toMatch(/車資 <MoneyTag kind="acc" :amount="answer\.plan\.fare"/)
  })
  it('點到只有無名路人的格子會說一句，不是沒反應', () => {
    expect(mainSrc).toContain('passerLine(')
  })
})
