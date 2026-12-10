// 0eh（dev/work/0eh-deposit-commission-stuck.md）：副本裡「動手（擲一次）」的按鈕用引擎的原因（engine 的 checkBlock 加上活動白名單），
// 不在目標的標記上就灰掉、寫出「要先走到……才能動手。」；站上去才按得下去。以前這顆按鈕的 reason 寫死成 null，站錯格也看起來能按。
// 內容用 M2-ui-commission 的假資料（fixtures.ts）；第一條把 of_ui_a 第 1 階段現實面的目標換成 check（走到 T1「目標」動手），測完換回來。

import { afterEach, describe, expect, it, vi } from 'vitest'
import RunTab from '../../src/components/commission/RunTab.vue'
import { OFFER_A, setup, html, type Setup } from './fixtures'

type Rec = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
const STAGE1 = (OFFER_A.commission as Rec).stages[0].faces.meat as Rec
const GOAL = structuredClone(STAGE1.goal)
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; STAGE1.goal = structuredClone(GOAL) })

/** 帶 data-check 的那顆按鈕的開頭標籤 */
const checkButton = (h: string): string => /<button[^>]*data-check[^>]*>/.exec(h)?.[0] ?? ''

/** 第 1 階段現實面的目標換成「在 T1 動手（威嚇）」（中間人每次給的是這份的複本），接 of_ui_a、出發、選現實強攻 */
async function departWithCheck(e: Setup['e']): Promise<void> {
  expect((await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
  expect((await e.fixer.go('of_ui_a')).status).toBe('applied')
  expect((await e.commission.chooseFace('meat')).status).toBe('applied')
  expect((await e.commission.chooseBranch('assault')).status).toBe('applied')
}

describe('0eh 副本裡的「動手（擲一次）」', () => {
  it('不在目標上：按鈕灰掉，原因是引擎的「要先走到目標才能動手。」；走到 T1 之後按得下去', async () => {
    STAGE1.goal = { kind: 'check', at: 'T1', basic: 'intimidate' }
    const { pinia, e } = setup()
    await departWithCheck(e)
    expect(e.commission.view()!.goal?.kind).toBe('check')

    const why = e.commission.checkBlock()
    expect(why).toBe('要先走到目標才能動手。')
    const before = checkButton(await html(pinia, RunTab))
    expect(before).toContain('aria-disabled="true"')
    expect(before).toContain(`title="${why}"`)

    expect(e.world.walk([4, 2])).toEqual({ ok: true })
    expect(e.commission.checkBlock()).toBeNull()
    const after = checkButton(await html(pinia, RunTab))
    expect(after).not.toContain('aria-disabled')
  })

  it('不在副本裡或目標不是動手：checkBlock 是引擎的原因句，不是 null', async () => {
    const { e } = setup()
    expect(e.commission.checkBlock()).toBe('現在沒有在委託的副本裡。')
    expect((await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    expect((await e.fixer.go('of_ui_a')).status).toBe('applied')
    expect(e.commission.checkBlock()).toBe('現在要先選這個階段玩哪一面。')
  })
})
