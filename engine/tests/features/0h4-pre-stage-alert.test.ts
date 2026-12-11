// 待修 0h4：進段前事件加的警戒不被進段抹掉（batch1 委託重驗：進段日誌寫「警戒 設為 0」，進段前事件的 +15 不見了）。
// 原因：事件的 alert 效果沒寫 key，解成「主角所在的那張地圖」；進段前人還站在街區地圖上，+15 記在街區那張實例的量表，
// 這一段的地圖開起來時警戒從 run.alert（0）起算。修法：commission 的 report.before 把這種沒開地圖時的警戒加減併進 run.alert 與
// run.alert_pre（一筆一筆的明細），街區那張實例的量表原樣不動；開地圖時算進起始警戒與起始明細。
// 不變式 3079：進段之前（選面、選路之前）事件加減的警戒，進段時留著、算進起始警戒與起始明細；進段的「設為」值等於它。

import { describe, expect, it } from 'vitest'
import { effectCtx, meterOf } from '../../src'
import type { Game } from '../../src'
import { chooseBranch, chooseFace, commissionView, readRun } from '../../src/features/commission'
import { go } from '../../src/features/fixer'
import { makeCommissionGame } from '../../src/testkit'

type Rec = Record<string, any>
const sumOf = (parts: Array<{ n: number }>): number => parts.reduce((t, p) => t + p.n, 0)

function atFace(seed = 6) {
  const t = makeCommissionGame({ seed })
  const g = t.game
  g.commit(go(g.k, g.state, t.job))
  const street = g.state.maps.at!.map
  return { g, street }
}

/** 照事件的寫法：alert 效果不寫 key（解成主角所在的地圖），來源內建（事件資料） */
function eventAlert(g: Game, amount: number, summary = '好好跟他說（失敗）。警戒：+15') {
  const r = g.k.effects.resolve([{ kind: 'alert', amount }], effectCtx(g.k, g.state, { source: 'builtin' }))
  expect(r.errors).toEqual([])
  return g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary } })
}

describe('0h4 進段前事件加的警戒，進段時留著', () => {
  it('選面之後、選路之前：事件 +15 → run.alert 是 15、街區那張地圖的量表原樣（0）、委託視圖的警戒是 15', () => {
    const { g, street } = atFace()
    g.commit(chooseFace(g.k, g.state, 'meat'))
    expect(readRun(g.state)!.alert).toBe(0)
    eventAlert(g, 15)
    expect(readRun(g.state)).toMatchObject({ alert: 15, peak: 15 })
    expect(meterOf(g.k, g.state, 'alert', street)).toBe(0)
    expect((commissionView(g.k, g.state) as unknown as Rec).alert.value).toBe(15)
  })

  it('選路進段：警戒設為 15（不是 0）、起始明細加總是 15、有一筆寫著原因的 other', () => {
    const { g } = atFace()
    g.commit(chooseFace(g.k, g.state, 'meat'))
    eventAlert(g, 15)
    const reports = g.commit(chooseBranch(g.k, g.state, 'assault'))
    const run = readRun(g.state)!
    expect(meterOf(g.k, g.state, 'alert', run.map!)).toBe(15)
    // 進段那份報告寫的是「設為 15」
    expect(reports[0]!.changes).toContainEqual(expect.objectContaining({ op: 'meter', kind: 'alert', key: run.map, set: 15 }))
    expect(sumOf(run.alert_parts!)).toBe(15)
    const pre = run.alert_parts!.filter((p) => p.n === 15 && p.text.includes('警戒：+15'))
    expect(pre).toHaveLength(1)
    // 用過就收：進段之後 run 上不再留 alert_pre（之後是這張地圖自己的量表在算）
    expect(run).not.toHaveProperty('alert_pre')
  })

  it('第二段之前：前一段留下來的 30 加上事件的 15，進段是 45；明細是 carry 30 與事件那一筆 15；加到頂 100 就夾在 100', () => {
    const { g } = atFace()
    g.commit(chooseFace(g.k, g.state, 'meat'))
    g.commit({ kind: 'system', action: 'commission.test', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: 'commission', value: { ...readRun(g.state)!, stage: 2, step: 'face', alert: 30, peak: 30, face: undefined } }], outcome: { result: 'ok', summary: '測試' } } as never)
    g.commit(chooseFace(g.k, g.state, 'meat'))
    eventAlert(g, 15)
    expect(readRun(g.state)!.alert).toBe(45)
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    const run = readRun(g.state)!
    expect(meterOf(g.k, g.state, 'alert', run.map!)).toBe(45)
    expect(sumOf(run.alert_parts!)).toBe(45)
    expect(run.alert_parts).toContainEqual(expect.objectContaining({ why: 'carry', n: 30 }))
    const h = atFace()
    h.g.commit(chooseFace(h.g.k, h.g.state, 'meat'))
    for (let i = 0; i < 6; i++) eventAlert(h.g, 20)
    expect(readRun(h.g.state)!.alert).toBe(100)
    h.g.commit(chooseBranch(h.g.k, h.g.state, 'assault'))
    expect(sumOf(readRun(h.g.state)!.alert_parts!)).toBe(100)
  })

  it('一進來就帶的 alert_start 與進段前的事件並存：明細兩種都在，加總對得上', () => {
    const t = makeCommissionGame({ seed: 6 })
    const g = t.game
    const d = go(g.k, g.state, t.job)
    ;(d.launch![0]!.setup as Rec).alert_start = 8
    g.commit(d)
    g.commit(chooseFace(g.k, g.state, 'meat'))
    eventAlert(g, 15)
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    const run = readRun(g.state)!
    expect(meterOf(g.k, g.state, 'alert', run.map!)).toBe(23)
    expect(sumOf(run.alert_parts!)).toBe(23)
    expect(run.alert_parts!.some((p) => p.why === 'scout' || p.why === 'modifier')).toBe(true)
  })

  it('已經開了地圖：照舊記在這張地圖（不併進 run.alert）', () => {
    const { g } = atFace()
    g.commit(chooseFace(g.k, g.state, 'meat'))
    g.commit(chooseBranch(g.k, g.state, 'assault'))
    const run = readRun(g.state)!
    const was = run.alert
    eventAlert(g, 5, '監視器拍到你。警戒：+5')
    expect(meterOf(g.k, g.state, 'alert', run.map!)).toBe(5)
    expect(readRun(g.state)!.alert).toBe(was)
  })
})
