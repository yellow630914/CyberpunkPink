// 不變式 3042：日誌的變更列不重複標題。
// 0gp（dev/work/0gp-prose-leftovers.md；0ge 重驗新問題 3）：裝備頁按「扣上」，日誌那一則「外套扣上了。」同一句寫兩次——
// 標題是報告的摘要，下面的變更小標籤是 gear.coat 的描述，兩邊都是「外套扣上了。」。
// 修法：變更列裡和標題同一句的不再畫（logEntryOf，通用；整理快取格、穿著鎖那幾種摘要與描述同字的也一起好了）；別的變更列照畫。
import { describe, expect, it } from 'vitest'
import type { Report } from '@engine/src'
import { logEntryOf } from '../../src/lib/engineView'

const report = (summary: string): Report => ({
  id: 'r5', kind: 'system', action: 'gear.coat', time: { start: { day: 1, hour: 8, minute: 0 }, end: { day: 1, hour: 8, minute: 0 } }, location: {}, party: [],
  timeline: [], changes: [{ op: 'gear.coat', id: 'pc', coat: 'closed' }], outcome: { result: 'ok', summary },
})

describe('0gp：日誌的變更列不重複標題', () => {
  it('變更描述和摘要同一句：標題留著、小標籤不再畫第二次', () => {
    const e = logEntryOf(report('外套扣上了。'), () => ['外套扣上了。'])
    expect(e.summary).toBe('外套扣上了。')
    expect(e.changes).toEqual([])
  })

  it('不同句的變更照畫；同一句只拿掉和標題重複的那一條', () => {
    const e = logEntryOf(report('外套扣上了。'), () => ['外套扣上了。', '負重 +1'])
    expect(e.changes).toEqual([{ text: '負重 +1', kind: 'plus' }])
  })

  it('摘要和描述不同字（穿上夾克・街。）：照舊', () => {
    const e = logEntryOf(report('穿上夾克・街。'), () => ['夾克・街：外套格'])
    expect(e.changes).toEqual([{ text: '夾克・街：外套格' }])
  })
})
