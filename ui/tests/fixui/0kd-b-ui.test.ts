// 0kd-B（測試報告附帶的錯誤，介面的部分）。不變式 3728～3730：
//  ・快速存檔寫不進瀏覽器（空間不夠）時不能假裝存好了：格子維持原樣、回報失敗與原因；寫得進去才算數。
//  ・收播結算卡：玩家離開那一頁（換頁）就收掉；卡片剛出現就自動換頁不算離開。
//  ・「★ 進行場景」按鈕：現在做不了時灰掉、寫出引擎的原因（不能按了沒反應）。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useSaves } from '../../src/stores/saves'
import { memorySaveStorage, setSaveStorage } from '../../src/lib/saveStore'
import { settleClosesOnLeave, SETTLE_GRACE_MS } from '../../src/lib/settleCard'
import { setup as sceneSetup } from '../scene/fixtures'
import { RunPage as RunTab } from '../commission/runPage'
import { OFFER_A, setup, html } from '../commission/fixtures'

type Rec = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 120_000 })

// 存檔放 IndexedDB（0ke-S）：測試用記憶體版，full 為 true 時寫入丟錯（模擬空間不夠）
const db = memorySaveStorage()
function stubStorage(full: boolean): void { db.failWrites = full }
beforeEach(() => { db.rows.clear(); setSaveStorage(db) })
afterEach(() => { db.failWrites = false; setSaveStorage() })

describe('0kd-B 1：快速存檔寫不進去要說', () => {
  it('寫不進瀏覽器：回報失敗與原因，快速格維持原樣（重新整理後本來就讀不到，畫面不能顯示成存好了）', async () => {
    stubStorage(true)
    const s = await sceneSetup()
    setActivePinia(s.pinia)
    const sv = useSaves()
    await sv.whenReady
    const r = await sv.quickSaveResult()
    expect(r.ok).toBe(false)
    expect(r.text).toMatch(/失敗/)
    expect(sv.quick).toBeNull()
    expect(db.rows.has('quick')).toBe(false)
  })

  it('寫得進去：ok，重新整理（重建 store）後讀得到', async () => {
    stubStorage(false)
    const s = await sceneSetup()
    setActivePinia(s.pinia)
    const sv = useSaves()
    await sv.whenReady
    expect((await sv.quickSaveResult()).ok).toBe(true)
    expect(db.rows.get('quick')?.data).toBeTruthy()
    setActivePinia(createPinia())
    const again = useSaves()
    await again.whenReady
    expect(again.quick).not.toBeNull()
  })

})

describe('0kd-B 3：收播結算卡離開那一頁就收掉', () => {
  it('卡片出現後超過寬限才換頁就收；剛出現的同一刻換頁（宿主結束時自動導頁）不收', () => {
    expect(settleClosesOnLeave(1000, 1000 + SETTLE_GRACE_MS)).toBe(true)
    expect(settleClosesOnLeave(1000, 1000 + 5000)).toBe(true)
    expect(settleClosesOnLeave(1000, 1000 + 50)).toBe(false)
  })
})

describe('0kd-B 4：★ 進行場景按鈕', () => {
  it('沒走到 ★：按鈕灰掉並寫出引擎的原因（不是 reason 寫死成 null）', async () => {
    const stage1 = (OFFER_A.commission as Rec).stages[0].faces.meat as Rec
    const saved = structuredClone(stage1.goal)
    try {
      stage1.goal = { kind: 'scene', with: 'npc_ui_x', goal: 'info' }
      const { pinia, e } = setup()
      expect((await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
      expect((await e.fixer.go('of_ui_a')).status).toBe('applied')
      expect((await e.commission.chooseFace('meat')).status).toBe('applied')
      expect((await e.commission.chooseBranch('assault')).status).toBe('applied')
      const why = e.commission.sceneBlock()
      expect(why).toBeTruthy()
      const h = await html(pinia, RunTab)
      const btn = /<button[^>]*data-scene[^>]*>/.exec(h)?.[0] ?? ''
      expect(btn).toContain('aria-disabled="true"')
      expect(btn).toContain(`title="${why}"`)
    } finally { stage1.goal = saved }
  })
})
