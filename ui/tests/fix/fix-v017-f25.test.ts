// v0.1.7 F25（dev/work/fix-v017-waves.md；第 1 組之三，Q7～Q9 重驗）：畫面的那幾條。不變式 4962～4963。
// 一：要地與任務區域的「紀錄」跟著更新（換樓層、這一層的壓力、事件、檢定、任務都有一行）。二：追蹤度是負的寫 0 與還有多少緩衝。
import { describe, expect, it, vi } from 'vitest'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import TrackBar from '../../src/components/TrackBar.vue'
import { stageLogText } from '../../src/lib/commissionFlow'
import { netStageLine, traceText } from '../../src/lib/commissionView'
import { changeChip } from '../../src/lib/engineView'
import { siteLog } from '../../src/lib/siteView'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const rep = (id: string, action: string, summary: string, roll?: string) => ({ id, action, outcome: { summary }, timeline: roll ? [{ tag: 'grid.roll', roll: {}, text: roll }] : [] })

describe('不變式 4962：F25：地點裡的紀錄跟著更新', () => {
  const visit = [
    rep('r1', 'sites.enter', '你進了別的地方。'), rep('r2', 'sites.leave', '你離開了。'),
    rep('r3', 'sites.go', '你走向九號塔的屋頂的門。'), rep('r4', 'sites.enter', '你從屋頂的門進了九號塔（6F・禮堂）。'), rep('r5', 'guide.mark', '指南記下了。'),
    rep('r6', 'grid.move', '走了 8 格。到了5F・機房。'), rep('r7', 'sites.hazard', '這一層的空氣壓在神經上。你撐住了。', '抵抗這一層的壓力：成功（骰 12，合計 15，對 DC 13）'),
    rep('r8', 'grid.move', '走了 3 格。'), rep('r9', 'event.choose', '你把箱子搬開。'), rep('r10', 'quest.node', '「市場層」做完了。'),
  ]
  it('進來之後的每一件事都有一行，新的在前；只是走路與記帳的不列；上一趟的不列', () => {
    expect(siteLog(visit).map((l) => l.id)).toEqual(['r10', 'r9', 'r7', 'r6', 'r4', 'r3'])
    expect(siteLog(visit).find((l) => l.id === 'r7')!.roll).toBe('抵抗這一層的壓力：成功（骰 12，合計 15，對 DC 13）')
  })
  it('則數有上限，留最新的', () => {
    const many = [...visit, ...Array.from({ length: 30 }, (_, i) => rep(`n${i}`, 'event.choose', `第 ${i} 件事。`))]
    expect(siteLog(many)).toHaveLength(12)
    expect(siteLog(many)[0]!.id).toBe('n29')
  })
})

describe('不變式 4963：F25：追蹤度不寫負數', () => {
  it('數字、做完那一行、階段的變化、變更的晶片', () => {
    expect([traceText(-10), traceText(0), traceText(41.6)]).toEqual(['0（還有 10 點緩衝）', '0', '42'])
    expect(netStageLine(5, -10, null)).toBe('第 5 階段（內海）做完：追蹤度 0（還有 10 點緩衝）。')
    const e = { alert_from: 0, alert_to: 5, trace_from: -10, trace_to: 6 } as never
    expect(stageLogText(e, true)).toBe('警戒 0 → 5（+5）；追蹤度 0（還有 10 點緩衝）→ 6')
    expect(changeChip('追蹤度 設為 -10').text).toBe('追蹤度 設為 0（還有 10 點緩衝）')
    expect(changeChip('追蹤度 −5').text).toBe('追蹤度 −5')
    expect(changeChip('公信力 設為 -10').text).toBe('公信力 設為 -10')
  })
  it('量條右邊的字：給了 text 就照寫，沒給照舊「值 / 上限」', async () => {
    const html = (p: Record<string, unknown>) => renderToString(createSSRApp({ render: () => h(TrackBar as never, { max: 100, color: 'red', label: '追蹤度', ...p }) }))
    const neg = await html({ value: -10, text: traceText(-10) })
    expect(neg).toContain('0（還有 10 點緩衝）')
    expect(neg).not.toContain('-10 / 100')
    expect(await html({ value: 12 })).toContain('12 / 100')
  })
})
