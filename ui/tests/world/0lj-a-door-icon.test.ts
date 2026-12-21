// 0lj-A：有小地圖的設施（door 格）也帶設施圖標；門框樣式與圖例。
import { describe, expect, it } from 'vitest'
import { cellInfo } from '../../src/lib/worldView'
import gridSrc from '../../src/components/GridMap.vue?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'

const grid = { cells: [['facility', 'facility', 'facility']] } as never
const fac = (marker: string, x: number, room: boolean, open: boolean) => ({ marker, name: `名${marker}`, at: [x, 0], room, open, reason: open ? null : '關了' })
const world = { facilities: [fac('A', 0, true, true), fac('B', 1, true, false), fac('C', 2, false, true)], facility: null, exits: [], room: null } as never
const icons = { A: 'ic-fac_bar', B: 'ic-fac_clinic', C: 'ic-fac_gas' }

describe('0lj-A 門格帶圖標（不變式 4356）', () => {
  it('有小地圖的設施：kind 是 door 且有圖標；關著的 dim 並寫原因，仍有圖標', () => {
    expect(cellInfo(0, 0, grid, world, icons)).toMatchObject({ kind: 'door', icon: 'ic-fac_bar' })
    const closed = cellInfo(1, 0, grid, world, icons)
    expect(closed).toMatchObject({ kind: 'door', icon: 'ic-fac_clinic', dim: true })
    expect(closed.title).toContain('關了')
  })
  it('沒有小地圖的設施照舊是 fac 加圖標；沒有圖示的不畫圖標', () => {
    expect(cellInfo(2, 0, grid, world, icons)).toMatchObject({ kind: 'fac', icon: 'ic-fac_gas' })
    expect(cellInfo(0, 0, grid, world, {})).not.toHaveProperty('icon')
  })
  it('樣式與圖例：door 有門框；圖例有可進入的店', () => {
    expect(gridSrc).toMatch(/\.k-door \{[^}]*inset 0 0 0 2px var\(--b\)/)
    expect(mainSrc).toContain('lg door')
    expect(mainSrc).toContain('可進入的店')
  })
})
