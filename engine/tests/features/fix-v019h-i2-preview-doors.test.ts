// v0.1.9-hotfix I2-2：選路的地圖預覽讀前面的段開過的門（Run.doors）——進圖時那扇門是開的，預覽就不能還說它鎖著。

import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import type { GridKernel } from '../../src/core'
import { chooseBranch, chooseFace, commissionFeature, commissionView, readRun } from '../../src/features/commission'
import { exploreFeature, unlock, unlockBlock } from '../../src/features/explore'
import { TEST_COMBAT, makeGame } from '../../src/testkit'

/** 門廳、右邊兩條走廊各隔一扇上鎖的門（(4,1) 通 T1、(4,3) 通 T3）；甲、乙兩棟版面一樣 */
const HALL = {
  id: 'hall', name: '走廊', size: [9, 5], layout: ['#########', '#E1.%..T#', '#.T.#####', '#X2.%..T#', '#########'],
  cells: [{ id: 'E1', at: [1, 1], mark: 'E', name: '大門' }, { id: 'T1', at: [7, 1], mark: 'T', name: '北邊的盡頭' }, { id: 'T2', at: [2, 2], mark: 'T', name: '門廳的桌子' }, { id: 'X1', at: [1, 3], mark: 'X', name: '側門' }, { id: 'T3', at: [7, 3], mark: 'T', name: '南邊的盡頭' }],
  spots: [{ id: '!1', at: [2, 1], cover: 'dense' }, { id: '!2', at: [2, 3], cover: 'dense' }],
}
const map = (id: string) => ({ id, name: id, kind: 'i2_doors', size: [9, 5], sheets: [HALL] })
const stage = (m: string, at: string) => ({ faces: { meat: { map: m, encounter: [], goal: { kind: 'reach', at }, branches: [{ id: 'assault', kind: 'assault', entry: 'E1' }] } } })
const PACK = {
  id: 'cm_i2_doors',
  content: {
    skill: ['mechanics', 'athletics', 'interface', 'stealth', 'negotiate', 'firearms'].map((id) => ({ id, attr: 'tech', name: id, desc: id })),
    faction: [{ id: 'hizakura', name: '緋櫻', short: '緋櫻', class: 'corp' }], special_map: [map('i2_a'), map('i2_b')],
    commission: [{ id: 'cm_i2', name: '兩棟樓', kind: 'steal_item', main: 'meat', scale: 'small', grade: 1, target_faction: 'hizakura', district: 'glass_shore', links: {}, stages: [stage('i2_a', 'T1'), stage('i2_b', 'T2'), stage('i2_a', 'T3')] }],
  },
} as unknown as ContentPack

describe('不變式 5199：選路的地圖預覽列出前面的段在這一張圖開過的門', () => {
  it('第 1 段撬開北邊的門：第 3 段（同一棟）的預覽有它、沒有南邊那扇；第 2 段（另一棟）與第 1 段沒有這一欄', () => {
    const g = makeGame({ features: [exploreFeature, TEST_COMBAT, commissionFeature], content: [PACK], pc: { attrs: { tech: 20, body: 20 }, skills: { mechanics: 5, athletics: 5 } } as never }).game
    const kx = g.k as unknown as GridKernel
    const face = (): string[] | undefined => {
      g.commit(chooseFace(g.k, g.state, 'meat'))
      const p = commissionView(g.k, g.state)!.preview!
      g.commit(chooseBranch(g.k, g.state, 'assault'))
      return p.doors
    }
    g.launch('commission', { def: 'cm_i2' }, { by: 'fixer', ref: 'fx_1' })
    expect(face()).toBeUndefined()
    g.gridMove([7, 1])
    for (let i = 0; i < 20 && unlockBlock(kx, g.state, [4, 1], 'pick') === null; i++) g.commit(unlock(kx, g.state, [4, 1], 'pick'))
    g.gridMove([7, 1])
    expect(readRun(g.state)!.stage).toBe(2)
    expect(face()).toBeUndefined()
    g.gridMove([2, 2])
    expect(readRun(g.state)!.stage).toBe(3)
    expect(face()).toEqual(['4,1'])
  })
})
