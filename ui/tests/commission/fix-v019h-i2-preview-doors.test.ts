// v0.1.9-hotfix I2-2：上一段開過的門，下一段選路時的地圖預覽畫成開著的門，圖例也不再說有鎖。

import { describe, expect, it, vi } from 'vitest'
import StageDialog from '../../src/components/commission/StageDialog.vue'
import { html, setup, text } from './fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

describe('不變式 5202：地圖預覽畫的門和進去時看到的一樣', () => {
  it('第 1 段預覽有鎖；開過之後第 2 段同一張圖的預覽是開著的門', async () => {
    const { pinia, e } = setup()
    expect((await e.fixer.accept({ id: 'of_ui_b', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    expect((await e.fixer.go('of_ui_b')).status).toBe('applied')
    await e.commission.chooseFace('meat')
    expect(e.commission.previewSheet()!.kinds[2]![4]).toBe('door_locked')
    expect(text(await html(pinia, StageDialog))).toContain('鎖＝上鎖的門')
    await e.commission.chooseBranch('assault')
    e.world.walk([4, 3])
    for (let i = 0; i < 30 && e.commission.unlockBlock([4, 2], 'break') === null; i++) await e.commission.unlock([4, 2], 'break')
    e.world.walk([4, 3])
    expect(e.commission.view()!.stage).toBe(2)
    await e.commission.chooseFace('meat')
    expect(e.commission.previewSheet()!.kinds[2]![4]).toBe('door')
    expect(text(await html(pinia, StageDialog))).not.toContain('鎖＝上鎖的門')
  })
})
