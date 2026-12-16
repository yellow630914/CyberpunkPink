// 驗收：工單 0jt（0jr／0cs 新介面驗收的小修）。規則都是引擎的；這裡只確認畫面接了該接的資料與文字。
// 不變式 3690：匯入存檔選檔後先問、取消不動；營業時間跨夜寫「隔天」；牆報副標含城市公告。
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { hoursShown } from '../../src/lib/hoursShown'

const src = (p: string): string => readFileSync(join(__dirname, '../../src', p), 'utf8')

describe('0jt', () => {
  it('營業時間跨夜補「隔天」，沒跨夜的不動', () => {
    expect(hoursShown('夜晚・清晨（19:00～15:00）')).toBe('夜晚・清晨（19:00～隔天 15:00）')
    expect(hoursShown('白天（08:00～18:00）')).toBe('白天（08:00～18:00）')
    expect(hoursShown('全天')).toBe('全天')
  })
  it('匯入存檔：選檔後先問一次，取消不動；匯入放在匯出上面', () => {
    const s = src('dialogs/SaveDialog.vue')
    expect(s).toMatch(/data-import-confirm/)
    expect(s).toMatch(/會換掉現在這一局/)
    expect(s.indexOf('data-import-confirm')).toBeLessThan(s.indexOf('data-export-row'))
    expect(s).not.toMatch(/readIn\(raw, f\.name, false\)/)
  })
  it('備忘錄線索卡有地點與「帶我去」；系列卡有綁的人', () => {
    const l = src('components/quest/LeadJournal.vue')
    expect(l).toMatch(/data-lead-guide/)
    expect(l).toMatch(/requestGuide/)
    expect(src('components/quest/SeriesJournal.vue')).toMatch(/data-series-bound/)
    expect(src('stores/engine.ts')).toMatch(/readSeries\(game\.state\)\.bound/)
  })
  it('牆報副標算進城市公告；步驟列不寫「套用」；稱呼存好有提示；提示層在上方', () => {
    expect(src('dialogs/BoardDialog.vue')).toMatch(/cityEvents\.value\.length \+ posts/)
    expect(src('components/JudgingCard.vue')).not.toMatch(/套用之後寫/)
    expect(src('dialogs/TalkDialog.vue')).toMatch(/稱呼存好了：/)
    expect(src('components/DialogHost.vue')).toMatch(/\.toasts \{[^}]*top: 64px/)
  })
  it('編輯器系列資料夾：委託、生活在前，故事、傳奇在後且收起來', () => {
    const f = src('components/editor/SeriesFolders.vue')
    expect(f.indexOf("'commission_series'")).toBeLessThan(f.indexOf("'story'"))
    expect(f).toMatch(/'details'/)
  })
  it('生命軌跡選項寫會開生活系列', () => {
    expect(src('components/creation/LifepathStep.vue')).toMatch(/會開一條生活系列：/)
  })
})
