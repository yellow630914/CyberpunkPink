// 0jz：四個介面小修。不變式 3708：Esc 只關最上層、沒有視窗才開選單、鎖住的事件視窗上 Esc 不開選單；變更晶片照引擎的字（簡稱）；區域地圖出口的名字有自己的樣式（看得到字）；區域地圖在有已知線索的街區標 ◆。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { readFileSync } from 'node:fs'
import { escapeStep } from '../../src/lib/keys'
import { useUi } from '../../src/stores/ui'
import { useEngine } from '../../src/stores/engine'
import { DRAFT } from '../commission/fixtures'

const src = (p: string): string => readFileSync(p, 'utf8')
const base = { asking: false, layers: [], menuOpen: false, stackLen: 0, onTitle: false }
beforeEach(() => {
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})

describe('0jz ① Esc 只關最上層', () => {
  it('沒有視窗才開選單；選單開著先關選單；標題畫面不開', () => {
    expect(escapeStep(base)).toBe('open_menu')
    expect(escapeStep({ ...base, menuOpen: true })).toBe('menu')
    expect(escapeStep({ ...base, onTitle: true })).toBe('none')
  })
  it('對話框堆疊、事件／任務結果視窗：關最上面那層，不開選單', () => {
    expect(escapeStep({ ...base, stackLen: 2 })).toBe('dialog')
    expect(escapeStep({ ...base, layers: [{ locked: false }], stackLen: 1 })).toBe('layer')
    expect(escapeStep({ ...base, layers: [{ locked: false }], menuOpen: true })).toBe('layer')
    expect(escapeStep({ ...base, layers: [{ locked: true }] })).toBe('swallow')
    expect(escapeStep({ ...base, asking: true, layers: [{ locked: false }] })).toBe('asking')
  })
  it('ui store：不在堆疊裡的視窗掛成一層、卸載後拿掉', () => {
    setActivePinia(createPinia())
    const ui = useUi()
    let n = 0
    const off = ui.addLayer({ locked: false, close: () => { n++ } })
    expect(ui.layers).toHaveLength(1)
    ui.layers[0]!.close()
    expect(n).toBe(1)
    off()
    expect(ui.layers).toHaveLength(0)
  })
  it('Dialog 外框：打開時關掉選單、entryId 0 的掛成一層、App 用 escapeStep', () => {
    const d = src('src/components/Dialog.vue')
    expect(d).toContain('ui.menuOpen = false')
    expect(d).toContain('ui.addLayer(')
    expect(src('src/App.vue')).toContain('escapeStep(')
  })
})

describe('0jz ② 變更晶片照引擎的字', () => {
  it('勢力簡稱不換全名；engine.ts 沒有 factionFullName', () => {
    setActivePinia(createPinia())
    const e = useEngine()
    expect(e.newGame({ seed: 7, draft: DRAFT as never })).toEqual([])
    const s = JSON.parse(e.save()).state
    expect(e.describeChanges(s, [{ op: 'meter', kind: 'favor', key: 'tokko', delta: 1 } as never])).toHaveLength(1)
    expect(src('src/stores/engine.ts')).not.toContain('factionFullName')
  })
})

describe('0jz ③ 區域地圖出口的名字看得到', () => {
  it('BlockPanel 的 .lnk 有自己的樣式（透明底、ink 字色），封住的用警示色', () => {
    const t = src('src/components/BlockPanel.vue')
    expect(t).toMatch(/\.lnk \{[^}]*background: none[^}]*color: var\(--ink\)/)
    expect(t).toMatch(/\.lnk\.shut \{ color: var\(--warn\)/)
  })
})

describe('0jz ④ 區域地圖標出已知線索的街區', () => {
  it('CityDialog 用 leads.log().known 與 leads.blockOf 分組給 RegionMap；RegionMap 只在街區上畫 ◆ 與提示，沒有走路', () => {
    const c = src('src/dialogs/CityDialog.vue')
    expect(c).toContain('e.leads.log().known')
    expect(c).toContain('e.leads.blockOf(r.id)')
    expect(c).toContain(':leads="leadsByBlock"')
    const r = src('src/components/RegionMap.vue')
    expect(r).toContain('data-lead-mark')
    expect(r).toContain('線索：')
  })
})
