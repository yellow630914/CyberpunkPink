// 0im ②：牆外與委託副本裡，報告帶那裡的地名（功能回答核心的掛點 report.where；dev/adr/0116；dev/work/0im-2.md）。
// 使用者 2026-12-11（DECISIONS）：牆外活動時日誌每一則的地點寫牆外地名。委託副本裡的戰鬥日誌抬頭寫副本的圖名，不寫進副本前站的店（0ik⑤⑩）。
// 不變式 3251～7：見 dev/work/0im-2.md 第三節。
// 深海、群落、暗礁用 0s 的強角色存檔（tests/fixtures/deep-sea/，正式包）；沉船帶用同一份存檔直接寫進這一趟的狀態（走完過礁要好幾場戰鬥）；
// 委託副本用 testkit 的 makeCommissionGame；一般的子網用 makeDiveGame。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game, clone, reportLabelOf } from '../../src'
import type { Change, Report } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { battlePlaceOf, chooseBranch, chooseFace, readRun, retreat } from '../../src/features/commission'
import { colonyFeature, colonyView } from '../../src/features/colony'
import { deepView, readDeep, useDeep } from '../../src/features/deep'
import { chooseOption, eventView } from '../../src/features/director'
import { go as diveGo } from '../../src/features/dive'
import { go } from '../../src/features/fixer'
import { useNode } from '../../src/features/netrun'
import { legDraft, readWreck, wreckRules } from '../../src/features/wreck'
import { diveIn, makeCommissionGame, makeDiveGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 280_000 })

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
function load(name: string): Game {
  const g = newFormal()
  const raw = JSON.parse(readFileSync(fileURLToPath(new URL(`../fixtures/deep-sea/${name}`, import.meta.url)), 'utf8')) as { engine: string }
  expect(g.load(raw.engine)).toBeNull()
  return g
}
/** 潛入中只放行一部分的報告：用 event 這一類提交測試用的變更（和 M3-dive-maze 白箱同一個做法） */
const sys = (g: Game, changes: Change[], action = 'event.test'): Report[] => g.commit({ kind: 'event', action, location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '（測試設定）' } })
const newReports = (g: Game, from: number): Report[] => g.state.reports.slice(from)

describe('不變式 3251：牆外的報告帶牆外的地名，寫法和畫面的狀態列一樣；區、街區、設施照舊是潛入點', () => {
  it('深海的海域裡（網內的一趟）：[深海, 海域名・層]；走完這一層等三選一：[深海, 海域名]', () => {
    const g = load('strong-sink100.json')
    const access = clone(g.state.location)
    const sea = deepView(g.k, g.state).sea!.name
    expect(sea).toBe('鏡潮')
    expect(reportLabelOf(g.k, g.state)).toEqual(['深海', '鏡潮・海域的中心'])
    const passed = g.commit(useNode(g.k, g.state, 'pass'))
    expect(passed[0]!.location.label).toEqual(['深海', '鏡潮・海域的中心'])
    // 潛入點（內海・鯨落・蚌殼市的老攤）照舊記在 district、block、facility：任務、契約、記憶照它比
    expect(passed[0]!.location).toMatchObject({ district: access.district, block: access.block })
    expect('label' in g.state.location).toBe(false)
    expect(readDeep(g.state).run?.pending).toBe('current')
    expect(reportLabelOf(g.k, g.state)).toEqual(['深海', '鏡潮'])
  })

  it('三選一選「往更深處」：選的那一份寫 [深海, 海域名]；走進無燈海之後的每一份寫 [深海, 無燈海]', () => {
    const g = load('strong-sink100.json')
    g.commit(useNode(g.k, g.state, 'pass'))
    const deeper = g.commit(useDeep(g.k, g.state, 'deep.deeper'))
    expect(deeper[0]!.location.label).toEqual(['深海', '鏡潮'])
    expect(colonyView(g.k, g.state)?.deep).toBe(true)
    // 群落的「不想走了」（wa_col_stay）：選了之後那一份是在群落裡發生的
    expect(eventView(g.k, g.state)?.event).toBe('wa_col_stay')
    const n = g.state.reports.length
    g.commit(chooseOption(g.k, g.state, 'o2'))
    const inside = newReports(g, n)
    expect(inside.length).toBeGreaterThan(0)
    for (const r of inside) expect(r.location.label, r.action).toEqual(['深海', '無燈海'])
    expect(reportLabelOf(g.k, g.state)).toEqual(['深海', '無燈海'])
  })

  it('三選一選「回渡口」：渡口裡的報告寫 [牆外, 渡口的名字]', () => {
    const g = load('strong-sink100.json')
    g.commit(useNode(g.k, g.state, 'pass'))
    g.commit(useDeep(g.k, g.state, 'deep.ferry'))
    const v = colonyView(g.k, g.state)!
    expect(v.wall).toBe(true)
    expect(reportLabelOf(g.k, g.state)).toEqual(['牆外', v.name])
    expect(sys(g, [])[0]!.location.label).toEqual(['牆外', v.name])
  })

  it('從渡口潛入深海：潛入那一則寫渡口；開一趟的那一則（deep.sea）已經寫深海的第一個海域，中間不冒出潛入點', () => {
    const g = load('strong-sink100.json')
    g.commit(useNode(g.k, g.state, 'pass'))
    g.commit(useDeep(g.k, g.state, 'deep.ferry'))
    const ferry = colonyView(g.k, g.state)!.name
    // 一進渡口的事件（這個種子抽到「不想走了」）：照第一個選項走完
    for (let i = 0; i < 5 && eventView(g.k, g.state); i++) g.commit(chooseOption(g.k, g.state, eventView(g.k, g.state)!.options[0]!.id))
    expect(eventView(g.k, g.state)).toBeNull()
    const n = g.state.reports.length
    g.commit(colonyFeature.useHere(g.k, g.state, 'colony.dive'))
    const out = newReports(g, n)
    expect(out[0]!.action).toBe('colony.dive')
    expect(out[0]!.location.label).toEqual(['牆外', ferry])
    const open = out.find((r) => r.action === 'deep.sea')!
    const sea = deepView(g.k, g.state).sea!.name
    expect(open.location.label).toEqual(['深海', `${sea}・海域的外圍`])
    for (const r of out.slice(1)) expect(r.location.label, r.action).toEqual(['深海', `${sea}・海域的外圍`])
    expect(open.location.block).toBe(out[0]!.location.block)
  })

  it('暗礁：開始過礁的那一份還在老攤（不帶地名）；過礁中的每一段寫 [暗礁, 通路]', () => {
    const g = load('strong-normal.json')
    const access = clone(g.state.location)
    const n = g.state.reports.length
    g.launch('reef', {}, { by: 'test' })
    expect(readWreck(g.state).passage).toBeDefined()
    for (const r of newReports(g, n)) expect(r.location, r.action).not.toHaveProperty('label')
    const leg = g.commit(legDraft(g.k, g.state, { actor: g.state.pc!, attr: 'interface' }))
    expect(leg[0]!.location.label).toEqual(['暗礁', '通路'])
    expect(leg[0]!.location).toMatchObject({ district: access.district, block: access.block })
  })

  it('沉船帶：[沉船帶, 船名・層]（不在這一趟的地圖上算第一層）；回程的暗礁寫 [暗礁, 回程]；兩個都有時寫沉船帶（rank 大的）', () => {
    const g = load('strong-normal.json')
    const ship = wreckRules(g.k).ship
    sys(g, [{ op: 'ext', key: 'wreck', value: { ship: { seed: 1, grade: 4, trace: 40, used: [] }, big: [], haul: [] } }])
    expect(sys(g, [])[0]!.location.label).toEqual(['沉船帶', `${ship.name}・${ship.layers[0]}`])
    sys(g, [{ op: 'ext', key: 'wreck', value: { passage: { id: 'p1', back: true, legs: 3, leg: 0, grade: 4 }, big: [], haul: [] } }])
    expect(sys(g, [])[0]!.location.label).toEqual(['暗礁', '回程'])
    sys(g, [{ op: 'ext', key: 'wreck', value: { ship: { seed: 1, grade: 4, trace: 40, used: [] }, passage: { id: 'p1', back: true, legs: 3, leg: 0, grade: 4 }, big: [], haul: [] } }])
    expect(sys(g, [])[0]!.location.label?.[0]).toBe('沉船帶')
  })
})

describe('不變式 3252：委託的現實副本裡，報告帶那一段的圖名（和戰鬥結算頁同一個）', () => {
  it('選面之前不帶；選了現實面之後每一份寫 [圖名]；撤退回到進去之前就不帶', () => {
    const t = makeCommissionGame({ seed: 6 })
    const g = t.game
    const n0 = g.state.reports.length
    g.commit(go(g.k, g.state, t.job))
    for (const r of newReports(g, n0)) expect(r.location, r.action).not.toHaveProperty('label')
    g.commit(chooseFace(g.k, g.state, 'meat'))
    const place = battlePlaceOf(g.k, g.state)!.place
    expect(place).toBeTruthy()
    const n1 = g.state.reports.length
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    expect(readRun(g.state)!.step).toBe('play')
    const inRun = newReports(g, n1)
    expect(inRun.length).toBeGreaterThan(0)
    for (const r of inRun) expect(r.location.label, r.action).toEqual([place])
    // 進副本前站的店照舊記在 district、block、facility
    expect(inRun[0]!.location.block).toBe(g.state.location.block)
    expect(sys(g, [], 'event.test')[0]!.location.label).toEqual([place])
    const n2 = g.state.reports.length
    g.commit(retreat(g.k, g.state))
    expect(readRun(g.state)).toBeNull()
    const after = sys(g, [])
    expect(after[0]!.location).not.toHaveProperty('label')
    expect(g.state.reports.length).toBeGreaterThan(n2)
  })
})

describe('不變式 3253：一般的現實與一般的子網不帶地名', () => {
  it('城市裡、潛入點、一般子網裡的報告都沒有 label（日誌照舊寫區、街區、設施）', () => {
    const { game: g } = makeDiveGame()
    diveIn(g)
    g.commit(diveGo(g.k, g.state, 'ns_tw_guest'))
    sys(g, [])
    expect(g.state.reports.length).toBeGreaterThan(3)
    expect(g.state.reports.filter((r) => 'label' in r.location).map((r) => r.action)).toEqual([])
    expect(reportLabelOf(g.k, g.state)).toBeNull()
  })
})
