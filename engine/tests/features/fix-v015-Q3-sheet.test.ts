// r53 甲 5（dev/work/fix-v015.md Q3；請求 0066）：副本裡的事件與地名照人實際站的那一張圖頁。
// stage、pressure 兩個觸發點的 where 帶 sheet（同一張地圖的大廳和辦公室樓層是不同的頁）；換了層，請求與日誌的地名是換過去的那一頁。
import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { characterFeature } from '../../src/features/character'
import { battlePlaceOf, chooseBranch, chooseFace, commissionFeature, readRun, runPlaceOf } from '../../src/features/commission'
import { pressureDraft, stageWhere } from '../../src/features/commission/run'
import { exploreFeature } from '../../src/features/explore'
import { hereRunRow } from '../../src/shell/ai/promptData'
import { TEST_COMBAT, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const page = (id: string, name: string, to: string) => ({
  id, name, size: [9, 5], layout: ['#########', '#E.....T#', '#..##...#', '#.1.2..L#', '#########'],
  cells: [{ id: 'E1', at: [1, 1], mark: 'E', name: '入口' }, { id: 'T1', at: [7, 1], mark: 'T', name: '桌子' }, { id: 'L1', at: [7, 3], mark: 'L', name: '電梯' }],
  spots: [{ id: '!1', at: [2, 3], cover: 'dense' }, { id: '!2', at: [4, 3], cover: 'dense' }], links: [{ to, at: [[7, 3]] }],
})
const MAP = { id: 'map_q3', name: '大樓', kind: 'test_q3', size: [9, 5], sheets: [page('lobby', '大廳', 'floor'), page('floor', '辦公室', 'lobby')] }
const stage = (name: string, sheet?: string) => ({ name, faces: { meat: { map: 'map_q3', ...(sheet ? { sheet } : {}), encounter: [], goal: { kind: 'reach', at: 'T1' }, branches: [{ id: 'assault', kind: 'assault', entry: 'E1' }] } } })
const DEF = { id: 'cm_q3', name: '押金', kind: 'steal_item', main: 'meat', scale: 'small', grade: 1, target_faction: 'hizakura', district: 'glass_shore', links: {}, stages: [stage('進門'), stage('上樓', 'floor'), stage('收走')] }
const PACK: ContentPack = {
  id: 'cm_q3',
  content: { skill: [{ id: 'athletics', attr: 'body', name: '運動', desc: '運動。' }] as never, faction: [{ id: 'hizakura', name: '緋櫻', short: '緋櫻', class: 'corp' }] as never, special_map: [MAP] as never, commission: [DEF] as never },
}
function rig() {
  const { game: g } = makeGame({ features: [characterFeature, exploreFeature, TEST_COMBAT, commissionFeature], content: [PACK] } as never)
  g.launch('commission', { def: 'cm_q3' }, { by: 'fixer', ref: 'fx' })
  g.commit(chooseFace(g.k, g.state, 'meat'))
  return g
}
type G = ReturnType<typeof rig>
const walkTo = (g: G, sheet: string): void => {
  // 走過連接格就是一筆 map.at（探索的走動自己提交；這裡只要換頁的結果）
  g.k.changes.applyAll(g.state, [{ op: 'map.at', to: { map: readRun(g.state)!.map, sheet, x: 2, y: 1 } }] as never)
}

describe('事件的觸發點帶人站的圖頁', () => {
  it('stage：沒寫 sheet 的面是第一頁；pressure：現在站的那一頁；內海、輿論面不帶', () => {
    const g = rig()
    const d = chooseBranch(g.k, g.state, 'assault')
    expect(d.triggers![0]!).toMatchObject({ point: 'stage', where: { face: 'meat', map: 'map_q3', sheet: 'lobby' } })
    g.commit(d)
    walkTo(g, 'floor')
    const run = readRun(g.state)!
    g.k.changes.applyAll(g.state, [{ op: 'meter', kind: 'alert', key: run.map!, set: 60 }] as never)
    expect(pressureDraft(g.k, g.state, run)!.triggers![0]!).toMatchObject({ point: 'pressure', where: { map: 'map_q3', sheet: 'floor' } })
    expect(stageWhere(run, 'net')).not.toHaveProperty('sheet')
  })
})

describe('換了層：地名是換過去的那一頁', () => {
  it('請求的委託現場與日誌的地名跟著人；一段做完之後是做完時站的那一頁', () => {
    const g = rig()
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    expect(runPlaceOf(g.k, g.state)!.place).toBe('大廳')
    walkTo(g, 'floor')
    expect(runPlaceOf(g.k, g.state)!.place).toBe('辦公室')
    expect(hereRunRow(g.k, g.state)).toContain('人在辦公室裡')
    const run = readRun(g.state)!
    g.state.ext.commission = { ...run, stage: 2, step: 'face', stage_log: [{ stage: 1, face: 'meat' }], last_pos: { stage: 1, map: 'map_q3', page: 'lobby', sheet: 'floor', at: [2, 1] } } as never
    expect(battlePlaceOf(g.k, g.state)!.place).toBe('辦公室')
    // 別段留下的紀錄不算：退回那一段開圖的那一頁
    ;(g.state.ext.commission as Rec).last_pos.stage = 9
    expect(battlePlaceOf(g.k, g.state)!.place).toBe('大廳')
  })
})
