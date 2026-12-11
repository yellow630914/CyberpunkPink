// 驗收測試：dev/work/0hr-scene.md（cpp-ui）。0fr C13：場景確認框先交代進場景之前那一次互動的擲骰；0h3 N4：沒進場景那一句和一般提醒分開。

import { describe, expect, it } from 'vitest'
import type { Report } from '@engine/src'
import { logEntryOf } from '../engineView'
import { resultBeforeScene } from './sceneBefore'

function rep(over: Partial<Report> = {}): Report {
  return {
    id: 'r1', kind: 'social', action: 'adult.seduce', party: [], location: {}, timeline: [], changes: [],
    time: { start: { day: 2, hour: 9, minute: 7 }, end: { day: 2, hour: 9, minute: 7 } },
    outcome: { result: 'ok', summary: '你對安誘惑。' },
    ...over,
  } as Report
}
type Roll = NonNullable<Report['timeline'][number]['roll']>
const roll = (over: Partial<Roll> = {}): Roll => ({ dice: '1d20', natural: 15, parts: [{ label: '誘惑', value: 3, source: 'skill' }], total: 18, dc: 14, degree: 'success', verdict: 'yes', margin: 4, attr: 'charm', ...over }) as Roll
const start = (): Report => rep({ id: 'r2', kind: 'social', action: 'scene.start', outcome: { result: 'start', summary: '你和安進入了這一場。' } })

describe('進場景之前的擲骰結果（0fr C13）', () => {
  it('最近一份 scene.start 的前一份報告帶擲骰：交代摘要與擲骰，寫法和日誌一樣', () => {
    const b = resultBeforeScene([rep({ timeline: [{ layer: 'meat', actor: 'pc', text: '', roll: roll() }] }), start()])
    expect(b).toMatchObject({ summary: '你對安誘惑。', roll: '誘惑 1d20(15) + 3 = 18 對 DC 14', grade: '成功', fail: false, margin: '超過 4 點' })
  })
  it('前一份沒有擲骰（事件、戰後處置帶出來的場景）、前一份也是場景的報告、沒有 scene.start：不交代', () => {
    expect(resultBeforeScene([rep(), start()])).toBeNull()
    expect(resultBeforeScene([rep({ action: 'scene.act', timeline: [{ layer: 'meat', text: '', roll: roll() }] }), start()])).toBeNull()
    expect(resultBeforeScene([rep({ timeline: [{ layer: 'meat', text: '', roll: roll() }] })])).toBeNull()
    expect(resultBeforeScene([start()])).toBeNull()
  })
})

describe('誘惑和場景之間夾著餘韻退掉的系統報告（0id N1）', () => {
  it('跳過 kind 是 system 的背景報告，仍然交代那一次誘惑的擲骰；夾的是場景的報告或不是系統的沒有擲骰報告就不交代', () => {
    const seduce = rep({ timeline: [{ layer: 'meat', actor: 'pc', text: '', roll: roll() }] })
    const glow = rep({ id: 'rg', kind: 'system', action: 'character.afterglow', outcome: { result: 'ok', summary: '露的餘韻都退了。' } })
    expect(resultBeforeScene([seduce, glow, start()])).toMatchObject({ summary: '你對安誘惑。', roll: '誘惑 1d20(15) + 3 = 18 對 DC 14' })
    expect(resultBeforeScene([seduce, glow, glow, start()])).not.toBeNull()
    expect(resultBeforeScene([seduce, rep({ id: 'rx' }), start()])).toBeNull()
    expect(resultBeforeScene([glow, start()])).toBeNull()
  })
})

describe('沒進場景那一句（0h3 N4）', () => {
  it('chain.gate 的提醒放進 stays（畫成一般字級），其餘提醒照舊在 notices；沒有就不帶 stays', () => {
    const e = logEntryOf(rep({ clamps: [{ path: 'chain.gate', from: 'enter', to: 'stay', notice: '這一次沒有進場景：她沒有那個意思。' }, { path: 'x', from: 1, to: 0, notice: '別的提醒。' }] }))
    expect(e.stays).toEqual(['這一次沒有進場景：她沒有那個意思。'])
    expect(e.notices).toEqual(['別的提醒。'])
    expect(logEntryOf(rep())).not.toHaveProperty('stays')
  })
})
