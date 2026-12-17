// 驗收：工單 0jv-5（營業時間跨夜補「隔天」套到所有顯示處）、0jv-6（作息同一時段多處合成「或」）。只改顯示；不變式 3701。
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { hintShown, hoursShown } from '../../src/lib/hoursShown'

const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8')

describe('0jv hours（不變式 3701）', () => {
  it('不變式 3701：0jv-5：任務提示、作息、店內標題、關門原因都過 hoursShown／hintShown', () => {
    expect(src('components/quest/QuestJournal.vue')).toMatch(/hintShown\(n\.where\.hint\)/)
    expect(src('components/quest/QuestMarkerList.vue')).toMatch(/hintShown\(m\.where\.hint\)/)
    expect(src('dialogs/QuestDialog.vue')).toMatch(/hintShown\(win!\.where\.hint\)/)
    expect(src('components/quest/LeadJournal.vue')).toMatch(/hintShown\(r\.hint\)/)
    expect(src('screens/MainScreen.vue')).toMatch(/hoursShown\(placeTitle\(w\)\.hours!\)/)
    expect(src('lib/worldView.ts')).toMatch(/hoursShown\(f\.reason/)
    expect(src('components/ReasonButton.vue')).toMatch(/hoursShown\(w\)/)
    expect(hintShown('營業 夜晚・清晨（19:00～15:00）')).toBe('營業 夜晚・清晨（19:00～隔天 15:00）')
    expect(hintShown('平常：19:00～15:00 在半夢（中城段・北）')).toBe('平常：19:00～隔天 15:00 在半夢（中城段・北）')
  })
  it('不變式 3701：0jv-6：同一時段兩處以上合成「或」，不同時段不動', () => {
    expect(hintShown('平常：15:00～19:00 在糖罐（歌舞伎町 42 號中段・南）；15:00～19:00 在半夢（歌舞伎町 42 號中段・北）；19:00～03:00 在半夢（歌舞伎町 42 號中段・北）'))
      .toBe('平常：15:00～19:00 在糖罐（歌舞伎町 42 號中段・南）或半夢（歌舞伎町 42 號中段・北）；19:00～隔天 03:00 在半夢（歌舞伎町 42 號中段・北）')
    expect(hintShown('平常：下午 在A；夜晚 在B')).toBe('平常：下午 在A；夜晚 在B')
    expect(hoursShown('全天')).toBe('全天')
  })
})
