// 0js-B：0jo／0jq／0jr 的介面部分。不變式 3688：介面只編排，不寫規則。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { readFileSync } from 'node:fs'
import { closesOnLog } from '../../src/lib/closeOnLog'
import { useEngine } from '../../src/stores/engine'
import { DRAFT } from '../commission/fixtures'

const src = (p: string): string => readFileSync(p, 'utf8')
beforeEach(() => {
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
})

describe('0js-B', () => {
  it('「現在不管」（quest.skip）不連中間人的店一起關', () => {
    expect(closesOnLog('fixer', [{ action: 'quest.skip' }])).toBe(false)
    expect(closesOnLog('fixer', [{ action: 'fixer.accept' }])).toBe(true)
  })
  it('接案被擋下的原因留在按鈕旁；開場小窗開著時店裡多寫一句，帳單不被蓋住', () => {
    const t = src('src/components/commission/TakePanel.vue')
    expect(t).toContain('data-accept-why')
    expect(t).toContain('data-intro-note')
    expect(src('src/dialogs/FixerDialog.vue')).toContain('under-intro')
  })
  it('區域地圖的店名帶路、大事標在街區上、狀態列有大事標籤', () => {
    expect(src('src/components/BlockPanel.vue')).toContain('data-place-go')
    expect(src('src/components/RegionMap.vue')).toContain('data-event-ring')
    expect(src('src/components/StatusBar.vue')).toContain('data-status-city-events')
    expect(src('src/dialogs/CityDialog.vue')).toContain(':event-label="regionEventLabel"')
  })
  it('路上事件的結果交給 ui 接回事件視窗；店內點人帶路走 approach', () => {
    expect(src('src/components/EventBody.vue')).toContain('ui.eventResult')
    expect(src('src/dialogs/EventDialog.vue')).toContain('ui.eventResult')
    expect(src('src/screens/MainScreen.vue')).toContain('folded.approach.to')
  })
  it('休息與住處的副標題看現在在哪', () => {
    expect(src('src/dialogs/RestDialog.vue')).toContain(':sub="subTitle"')
  })
  it('祭典「因為」哪件大事：只有大事帶來（source city）的狀態才寫', () => {
    const pinia = createPinia(); setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 7, draft: DRAFT as never })).toEqual([])
    expect(e.world.stateWhy('festival', 'standing', 'sakuramachi')).toBeNull()
    expect(e.world.stateWhy('festival', 'city', 'sakuramachi')).toBeNull() // 沒有進行中的大事
  })
})
