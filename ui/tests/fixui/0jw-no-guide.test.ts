// 0jw：拿掉「帶我去」（自動尋路）。不變式 3703：介面沒有「帶我去」按鈕與 data-lead-guide、data-journal-guide、data-place-go；
// ui store 沒有 requestGuide／guideReq；點任務列（pickMarker）不呼叫任何走路。
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createPinia, setActivePinia } from 'pinia'
import { useUi } from '../../src/stores/ui'

const src = (p: string): string => readFileSync(new URL(`../../src/${p}`, import.meta.url), 'utf8')

describe('0jw 沒有帶我去', () => {
  it('介面沒有「帶我去」、data-lead-guide、data-journal-guide、data-place-go', () => {
    for (const f of ['components/quest/QuestJournal.vue', 'components/quest/LeadJournal.vue', 'components/BlockPanel.vue', 'screens/MainScreen.vue']) {
      const t = src(f)
      expect(t, f).not.toContain('帶我去')
      expect(t, f).not.toMatch(/data-lead-guide|data-journal-guide|data-place-go/)
      expect(t, f).not.toMatch(/requestGuide|guideReq|goToPlace|goToPerson|followTrip/)
    }
  })
  it('ui store 沒有 requestGuide 與 guideReq', () => {
    setActivePinia(createPinia())
    const ui = useUi() as unknown as Record<string, unknown>
    expect(ui.requestGuide).toBeUndefined()
    expect('guideReq' in ui).toBe(false)
  })
  it('點任務列（pickMarker）只說在哪，不走路', () => {
    const m = src('screens/MainScreen.vue')
    const body = m.slice(m.indexOf('function pickMarker'), m.indexOf('const questRows'))
    expect(body).not.toMatch(/\bgo\(|goExit|walk\(/)
    expect(body).toContain('ui.toast')
  })
  it('questNext 沒有 tripToPerson、tripToPlace', () => {
    const q = src('lib/questNext.ts')
    expect(q).not.toMatch(/tripToPerson|tripToPlace/)
  })
})
