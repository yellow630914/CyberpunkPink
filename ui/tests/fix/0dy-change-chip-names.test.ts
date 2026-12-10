// 驗收測試：dev/work/0dy-change-chip-names.md（cpp-ui）。不變式 2928。
//  1. 紀錄的變更晶片：事件臨時生成的人離場後也顯示名字，不露 tmp_* 的 id。
//  2. 手機從別的分頁切回「紀錄」：把最新那一頭帶進畫面（不停在列表中間）。
import { describe, expect, it } from 'vitest'
import type { Actor, Change } from '@engine/src'
import { actorNamesFromReports } from '../../src/lib/engineView'
import { revealShift } from '../../src/lib/logWindow'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import logSrc from '../../src/components/LogView.vue?raw'
import { ANN, setup } from '../scene/fixtures'

const TMP = { ...ANN, id: 'tmp_9_a', name: '妮可·羅賓森', ext: { event_temp: true } } as unknown as Actor
const chips = (e: Awaited<ReturnType<typeof setup>>['e'], id: string): string[] => e.logEntry(e.state.reports.find((r) => r.id === id)!).changes.map((c) => c.text)
const lastId = (e: Awaited<ReturnType<typeof setup>>['e']): string => e.state.reports.at(-1)!.id

describe('0dy-1 變更晶片顯示名字', () => {
  it('在場的臨時人：親密度晶片寫名字', async () => {
    const { e } = await setup({ begin: false })
    expect(e.commit({ summary: '鄰居道謝', action: 'ui.test_a', changes: [{ op: 'actor.add', actor: TMP }, { op: 'meter', kind: 'affinity', key: 'tmp_9_a', delta: 1 }] as unknown as Change[] })).toBeNull()
    const lines = chips(e, lastId(e))
    expect(lines.join('|')).toContain('親密度（妮可·羅賓森）')
    expect(lines.join('|')).not.toContain('tmp_9_a')
  })
  it('人離場（角色被拿掉）之後，那一則的晶片還是名字', async () => {
    const { e } = await setup({ begin: false })
    e.commit({ summary: '鄰居道謝', action: 'ui.test_a', changes: [{ op: 'actor.add', actor: TMP }, { op: 'meter', kind: 'affinity', key: 'tmp_9_a', delta: 1 }] as unknown as Change[] })
    const id = lastId(e)
    e.commit({ summary: '他走了', action: 'ui.test_b', changes: [{ op: 'actor.remove', id: 'tmp_9_a' }] as unknown as Change[] })
    expect(e.state.actors['tmp_9_a']).toBeUndefined()
    const lines = chips(e, id).join('|')
    expect(lines).toContain('親密度（妮可·羅賓森）')
    expect(lines).not.toContain('tmp_9_a')
    // 紀錄列表與事件視窗用的 describeChanges 同一條路
    expect(e.log.find((x) => x.id === id)!.changes.map((c) => c.text).join('|')).toContain('妮可·羅賓森')
  })
  it('名字只取自報告的 actor.add：新的蓋舊的、沒名字的略過', () => {
    const rep = (id: string, name: unknown): { changes: Change[] } => ({ changes: [{ op: 'actor.add', actor: { id, name } }, { op: 'item', id: 'x', qty: 1 }] as unknown as Change[] })
    expect(actorNamesFromReports([rep('a', '舊'), rep('a', '新'), rep('b', ''), rep('c', 7)])).toEqual({ a: '新' })
  })
})

describe('0dy-2 切回紀錄分頁帶到最新', () => {
  const view = { top: 0, bottom: 800 }
  it('newTop：最新的邊在可視範圍上方就往上拉到邊；看得到就不動', () => {
    expect(revealShift('newTop', view, -1200)).toBe(-1200)
    expect(revealShift('newTop', view, 0)).toBe(0)
    expect(revealShift('newTop', view, 300)).toBe(0)
  })
  it('newBottom：最新的邊在可視範圍下方才往下拉', () => {
    expect(revealShift('newBottom', view, 2400)).toBe(1600)
    expect(revealShift('newBottom', view, 500)).toBe(0)
  })
  it('接線：LogView 公開 revealLatest，主畫面切到 log 分頁時呼叫', () => {
    expect(logSrc).toMatch(/defineExpose\(\{ revealLatest \}\)/)
    expect(logSrc).toContain('revealShift(order.value')
    expect(mainSrc).toMatch(/watch\(mobileTab, async \(t\) => \{\s*if \(t !== 'log'\) return\s*await nextTick\(\)\s*logView\.value\?\.revealLatest\(\)/)
    expect(mainSrc).toContain('archive ref="logView"')
  })
})
