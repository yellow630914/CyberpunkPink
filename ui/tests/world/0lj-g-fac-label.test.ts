// 0lj-G：設施格／門格角落標名字的第一個有意義的字，同類圖標分得開。
import { describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'
import { cellInfo, facGlyph, facilityIcons } from '../../src/lib/worldView'
import gridSrc from '../../src/components/GridMap.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}

describe('0lj-G 取字規則（不變式 4357）', () => {
  it('第一個中文字或英數字；略過開頭的標點、括號、引號、空白', () => {
    expect(facGlyph('何伯的樓長室')).toBe('何')
    expect(facGlyph('「午夜」印刷')).toBe('午')
    expect(facGlyph('『舊』電梯')).toBe('舊')
    expect(facGlyph('（暫停）便利店')).toBe('暫')
    expect(facGlyph('  ——「壞掉的電梯」')).toBe('壞')
    expect(facGlyph('24h 診所')).toBe('2')
    expect(facGlyph('bar 七號')).toBe('B')
    expect(facGlyph('「」（）')).toBe('')
    expect(facGlyph('')).toBe('')
  })
  it('短名先去掉「（N級據點）」再取字', () => {
    expect(facGlyph('（三級據點）蜂巢')).toBe('蜂')
  })
})

describe('0lj-G cellInfo 與 GridMap', () => {
  const grid = { cells: [['facility', 'facility', 'facility']] } as never
  const f = (marker: string, x: number, name: string, room: boolean, open = true) => ({ marker, name, at: [x, 0], room, open, reason: open ? null : '關了' })
  const world = { facilities: [f('A', 0, '「何伯」樓長室', true), f('B', 1, '壞掉的電梯', false), f('C', 2, '午夜印刷', true, false)], facility: null, exits: [], room: null } as never
  it('fac 與 door 都帶 glyph；關門的仍帶 glyph 並 dim', () => {
    expect(cellInfo(0, 0, grid, world, {})).toMatchObject({ kind: 'door', glyph: '何' })
    expect(cellInfo(1, 0, grid, world, {})).toMatchObject({ kind: 'fac', glyph: '壞' })
    expect(cellInfo(2, 0, grid, world, {})).toMatchObject({ kind: 'door', glyph: '午', dim: true })
  })
  it('沒有設施的格子（地板、牆、出口）沒有 glyph', () => {
    const g2 = { cells: [['floor', 'wall', 'entry']] } as never
    const w2 = { facilities: [], facility: null, exits: [], room: null } as never
    for (let x = 0; x < 3; x++) expect(cellInfo(x, 0, g2, w2, {})).not.toHaveProperty('glyph')
  })
  it('GridMap 有 glyph、不在沒走過的霧裡就畫字（有任務記號也畫），間距用代幣', () => {
    expect(gridSrc).toContain("cells.value.filter(c => c.v.glyph && c.f !== 'hidden')")
    const css = gridSrc.split('\n').find(l => l.startsWith('.gl '))!
    expect(css).toContain('var(--space-1)')
    expect(css).not.toMatch(/(padding|margin|gap)[^;]*\d+px/)
  })
})

describe('0lj-G 真引擎：新局出門後街區的設施', () => {
  it('同種圖標的地標，字不同；每個設施格都有字', async () => {
    setActivePinia(createPinia())
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: DRAFT })).toEqual([])
    e.setAi({ useAi: false })
    // 出門：新局在家裡，走出住處回到街區
    await e.home.exit()
    const w = e.world.view(), grid = e.world.grid()!
    const icons = facilityIcons(e.world.entry('block', w.block?.id ?? ''))
    const cells = w.facilities.filter(f => f.at).map(f => ({ f, v: cellInfo(f.at![0], f.at![1], grid, w, icons) }))
    expect(cells.length).toBeGreaterThan(0)
    for (const { f, v } of cells) expect(v.glyph, f.name).toBe(facGlyph(f.name))
    const byIcon = new Map<string, string[]>()
    for (const { v } of cells) if (v.icon) byIcon.set(v.icon, [...(byIcon.get(v.icon) ?? []), v.glyph ?? ''])
    for (const gs of byIcon.values()) expect(new Set(gs).size, gs.join()).toBeGreaterThan(Math.min(1, gs.length - 1))
  })
})
