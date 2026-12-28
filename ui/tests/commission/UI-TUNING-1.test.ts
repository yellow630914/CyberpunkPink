// UI-TUNING-1 第 3 項：結算框的評價明細（PayoutRecord.rating_parts、client_upset）。引擎用真的；委託與假資料用 fixtures.ts。
// 跑法：在 ui/ 跑 npx vitest run tests/commission/UI-TUNING-1.test.ts。
import { afterEach, describe, expect, it, vi } from 'vitest'
import { jobOf } from '@engine/src/features/fixer'
import CommissionScreen from '../../src/screens/CommissionScreen.vue'
import { ratingPartRows } from '../../src/lib/commissionView'
import { html, setup, text, type Eng } from './fixtures'

/** 改入帳紀錄（走引擎的 fixer.settle 變更，和入帳時寫的是同一條路） */
function patchPayout(e: Eng, id: string, patch: Record<string, unknown>, drop: string[] = []): void {
  const payout = { ...structuredClone(jobOf(e.state, id)!.payout!) } as Record<string, unknown>
  for (const k of drop) delete payout[k]
  expect(e.commit({ summary: '改入帳紀錄', changes: [{ op: 'fixer.settle', job: id, payout: { ...payout, ...patch } }] as never })).toBeNull()
}

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage })

async function finished() {
  const s = setup({ seed: 7 })
  const { e } = s
  expect((await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
  expect((await e.fixer.go('of_ui_a')).status).toBe('applied')
  for (let i = 0; i < 3; i++) {
    expect((await e.commission.chooseFace('meat')).status).toBe('applied')
    expect((await e.commission.chooseBranch('assault')).status).toBe('applied')
    // 0la-A：同一張圖、同一張圖頁的下一段從上一段做完的地方接著走（不變式 4266）；這個假副本每一段的目標都是 T1，
    // 第 2 段起一進來目標就成立、選完路就接里程碑（不變式 4274），人已經不在格子地圖上，不必再走
    if (i === 0) expect(e.world.walk([4, 2]).ok).toBe(true)
    else expect(e.state.maps.at).toBeNull()
  }
  return s
}

describe('ratingPartRows 吃入帳紀錄的形狀', () => {
  it('只列整數且不是 0 的項；score 與不認得的鍵不列；client 項由引擎給，不補行', () => {
    const rows = ratingPartRows({ stealth: 1, links: 0, alert: -1, peak: 0, score: -1 } as Record<string, number>)
    expect(rows.map((r) => [r.key, r.text])).toEqual([['stealth', '+1'], ['alert', '−1']])
    expect(ratingPartRows({ stealth: 1, client: -1 }).map((r) => [r.key, r.text])).toEqual([['stealth', '+1'], ['client', '−1']])
    expect(ratingPartRows({})).toEqual([])
  })
})

describe('結算框的評價明細', () => {
  it('入帳紀錄有 rating_parts：結算框列每一項不是 0 的，數字等於引擎記的', async () => {
    const { e, pinia } = await finished()
    patchPayout(e, 'of_ui_a', { rating_parts: { stealth: 2, links: 0, alert: -1, peak: 0, score: 1 } })
    const h = await html(pinia, CommissionScreen, {}, '/commission?settled=of_ui_a')
    expect(h).toContain('data-settle-parts')
    expect(text(h)).toContain('潛行或交涉成功的階段 +2')
    expect(text(h)).toContain('警戒或追蹤度最後偏高 −1')
    expect(h).not.toContain('data-part="links"')
    expect(h).not.toContain('data-part="client"')
  })

  it('明細有 client 項：列「雇主不滿 −1」一行', async () => {
    const { e, pinia } = await finished()
    patchPayout(e, 'of_ui_a', { rating_parts: { stealth: 1, links: 0, alert: 0, peak: 0, client: -1 }, client_upset: true })
    const h = await html(pinia, CommissionScreen, {}, '/commission?settled=of_ui_a')
    expect(text(h)).toContain('雇主不滿 −1')
    expect(h.match(/data-part="client"/g)).toHaveLength(1)
  })

  it('沒有明細、也沒有不滿：不畫明細', async () => {
    const { e, pinia } = await finished()
    patchPayout(e, 'of_ui_a', {}, ['rating_parts', 'client_upset'])
    const h = await html(pinia, CommissionScreen, {}, '/commission?settled=of_ui_a')
    expect(h).toContain('data-settle')
    expect(h).not.toContain('data-settle-parts')
  })
})
