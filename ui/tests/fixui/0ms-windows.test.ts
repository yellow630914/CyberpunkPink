// 視窗模板第 3 步：其餘視窗換成共用的兩欄版型、主要按鈕固定在底（不變式 4521；dev/work/window-templates.md）
import { describe, expect, it } from 'vitest'
import split from '../../src/components/SplitView.vue?raw'
import bar from '../../src/components/ActionBar.vue?raw'

const RAW = import.meta.glob('../../src/dialogs/**/*.vue', { query: '?raw', import: 'default', eager: true }) as Record<string, string>
const src = (n: string) => RAW[`../../src/dialogs/${n}.vue`]!
/** 標籤之間的內容（一個檔案可能有好幾塊） */
const blocks = (s: string, open: RegExp, close: string) => [...s.matchAll(open)].map((m) => s.slice(m.index, s.indexOf(close, m.index)))

describe('不變式 4521：視窗的兩欄與固定的主要按鈕', () => {
  it('兩欄的視窗都用 SplitView，不再自己寫詳情欄的寬度', () => {
    for (const n of ['BagDialog', 'ShopDialog', 'DyeDialog', 'PartOrderDialog', 'ClinicDialog', 'CityDialog', 'BillsDialog', 'CutDialog', 'MechDialog', 'character/GearTab', 'character/NetTab', 'character/AdultTab']) {
      expect(src(n), n).toContain('<SplitView')
      expect(src(n), n).not.toMatch(/minmax\(0, 1fr\) (?:2[5-9]|3\d)\dpx/)
    }
    expect(split).toContain('var(--pane-side)')
  })
  it('詳情欄的主要按鈕放在欄底（foot），欄底黏住視窗底', () => {
    const want: Record<string, string[]> = { DyeDialog: ['data-dye-apply', 'data-dye-reset'], PartOrderDialog: ['data-order-go'], ClinicDialog: ['data-install', 'data-remove', 'data-modify'] }
    for (const [n, keys] of Object.entries(want)) {
      const foot = blocks(src(n), /<template [^>]*#foot>/g, '</SplitView>').join('')
      for (const k of keys) expect(foot, `${n} ${k}`).toContain(k)
    }
    expect(split).toMatch(/\.foot \{[^}]*position: sticky/)
  })
  it('三欄的工作台與關係：主要按鈕在 ActionBar', () => {
    const want: Record<string, string> = { 'craft/AssemblePane': 'data-assemble', 'craft/SwapPane': 'data-swap', 'craft/SalvagePane': 'data-salvage', RelationsDialog: ':aria-pressed="sel.watch' }
    for (const [n, k] of Object.entries(want)) expect(blocks(src(n), /<ActionBar/g, '</ActionBar>').join(''), n).toContain(k)
    expect(bar).toMatch(/position: sticky/)
  })
})
