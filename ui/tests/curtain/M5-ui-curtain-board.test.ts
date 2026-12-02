// 驗收測試：dev/work/M5-curtain-board.md 畫面那一半（cpp-ui）。簾後館對話框的「檔期榜」分頁：這一週到現在的打賞、上一週的名次與每一隊的數字、獎金、月榜的累計與還剩幾週。
// 引擎用真的（allFeatures 的 curtain、netrun、……；週結是真的 time.passed）；內容是 helpers/curtainWorld.ts 的最小假資料（和 M4-ui-curtain 同一份）。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；數字全部和引擎的 boardView 比，名次與獎金是真的走過一個週一結出來的。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { curtainChange, curtainOf } from '@engine/src/features/curtain'
import CurtainDialog from '../../src/dialogs/CurtainDialog.vue'
import BoardPanel from '../../src/components/curtain/BoardPanel.vue'
import { joined, start } from '../helpers/curtainWorld'
import type { Eng } from '../helpers/curtainWorld'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 60_000 })

const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string) => h.replace(/<[^>]+>/g, '')
const after = (h: string, attr: string, n = 900): string => { const i = h.indexOf(attr); return i < 0 ? '' : h.slice(i, i + n) }
const num = (n: number): string => n.toLocaleString('en-US')

/** 把這一週寫成上了 runs 場、打賞 tips（直接寫狀態：這一週的紀錄只有一趟的結算會寫，介面測試不走一趟） */
function setWeek(e: Eng, tips: number, runs = 1): void {
  const idx = e.curtain.board()!.thisWeek.index
  const cur = JSON.parse(JSON.stringify(curtainOf(e.state))) as ReturnType<typeof curtainOf>
  cur.week = { index: idx, feature: 'x', tips, runs: runs > 0 ? { '1': runs } : {}, drawn: {} }
  expect(e.commit({ summary: '這一週', changes: [curtainChange(cur)] as never })).toBeNull()
}
/** 時間往前走，直到引擎結出一份新的榜（最多走八天）；回傳結出來的榜（沒有是 null） */
function toNextBoard(e: Eng): ReturnType<Eng['curtain']['board']> {
  const had = e.curtain.board()!.last?.index ?? -1
  for (let i = 0; i < 8 * 8; i++) {
    e.ledger([{ op: 'time', minutes: 180 }] as never)
    const b = e.curtain.board()!
    if ((b.last?.index ?? -1) !== had) return b
  }
  return null
}

beforeEach(() => setActivePinia(createPinia()))

describe('檔期榜：有會員證才有分頁', () => {
  it('沒有會員證：沒有「檔期榜」分頁，引擎的 board.active 是 false；元件自己也什麼都不畫', async () => {
    const { e, pinia } = await start()
    expect(e.curtain.board()!.active).toBe(false)
    const h = await render(pinia, CurtainDialog)
    expect(text(h)).not.toContain('檔期榜')
    expect(h).not.toContain('data-board')
    expect(await render(pinia, BoardPanel)).not.toContain('data-board')
  })

  it('有會員證：多一個「檔期榜」分頁；點進去（initial: board）出現這一週、上一次的榜、月榜', async () => {
    const { e, pinia } = await joined()
    expect(e.curtain.board()!.active).toBe(true)
    const h0 = await render(pinia, CurtainDialog)
    expect(text(h0)).toContain('檔期榜')
    const h = await render(pinia, CurtainDialog, { initial: 'board' })
    for (const a of ['data-board', 'data-board-week', 'data-board-last', 'data-board-month']) expect(h, a).toContain(a)
    // 還沒有上一次的榜
    expect(e.curtain.board()!.last).toBeNull()
    expect(h).toContain('data-last-empty')
  })
})

describe('檔期榜：數字讀 boardView', () => {
  it('這一週到現在的打賞與場數等於 boardView；沒上場時寫明不上榜', async () => {
    const { e, pinia } = await joined()
    let h = await render(pinia, BoardPanel)
    expect(e.curtain.board()!.thisWeek).toMatchObject({ tips: 0, runs: 0 })
    expect(h).toContain('data-week-empty')
    setWeek(e, 1234, 2)
    const b = e.curtain.board()!
    expect(b.thisWeek).toMatchObject({ tips: 1234, runs: 2 })
    h = await render(pinia, BoardPanel)
    expect(text(after(h, 'data-week-tips', 900))).toContain(num(b.thisWeek.tips))
    expect(text(after(h, 'data-week-runs', 120))).toContain('2 場')
    expect(h).not.toContain('data-week-empty')
  })

  it('走過一個週一：上一次的榜、名次、獎金、每一隊的數字（自己那一列標出來、前三名有記號）都等於 boardView', async () => {
    const { e, pinia } = await joined()
    setWeek(e, 9_999_999)
    const b = toNextBoard(e)!
    expect(b).not.toBeNull()
    expect(b.last).toMatchObject({ rank: 1 })
    expect(b.last!.prize).toBeGreaterThan(0)
    const h = await render(pinia, BoardPanel)
    expect(text(after(h, 'data-last-rank', 120))).toContain(`第 ${b.last!.rank} 名`)
    expect(text(after(h, 'data-last-prize', 900))).toContain(num(b.last!.prize))
    const rows = b.last!.rows
    expect(rows).toHaveLength(8)
    const lastBlock = after(h, 'data-last-rows', 12000).split('data-board-month')[0]!
    for (const r of rows) {
      const row = after(lastBlock, `data-row="${r.name}"`, 900)
      expect(text(row), r.name).toContain(num(r.tips))
      expect(text(row)).toContain(String(r.rank))
    }
    // 自己那一列標「你」、帶 data-mine；別隊只有代號與數字
    expect(lastBlock.match(/data-mine="true"/g)).toHaveLength(1)
    expect(text(after(lastBlock, 'data-mine="true"', 300))).toContain('你')
    expect(rows.filter((r) => r.top).map((r) => r.rank)).toEqual([1, 2, 3])
    expect(rows.filter((r) => r.mine)).toHaveLength(1)
  })

  it('剛好第四名（打賞是 0 但上場了）：沒有獎金，畫面寫「沒有」；名次與引擎一樣', async () => {
    const { e, pinia } = await joined()
    setWeek(e, 0, 1)
    const b = toNextBoard(e)!
    expect(b).not.toBeNull()
    expect(b.last!.rank).toBeGreaterThan(b.top)
    expect(b.last!.prize).toBe(0)
    const h = await render(pinia, BoardPanel)
    expect(text(after(h, 'data-last-prize', 900))).toContain('沒有')
    expect(text(after(h, 'data-last-rank', 120))).toContain(`第 ${b.last!.rank} 名`)
  })

  it('月榜：累計、還剩幾週、目前名次、前三名的獎勵（升席或獎金）等於 boardView.month；最近幾週列名次與獎金', async () => {
    const { e, pinia } = await joined()
    setWeek(e, 500_000)
    const b = toNextBoard(e)!
    expect(b.month.mine).toBeGreaterThan(0)
    const h = await render(pinia, BoardPanel)
    expect(text(after(h, 'data-month-mine', 900))).toContain(num(b.month.mine))
    expect(text(after(h, 'data-month-left', 400))).toContain(`${b.month.left} 週`)
    if (b.month.rank !== null) expect(text(after(h, 'data-month-rank', 120))).toContain(`第 ${b.month.rank} 名`)
    expect(text(after(h, 'data-month-reward', 160))).toContain(b.month.reward === 'promote' ? '升一個席次' : '拿一份獎金')
    for (const r of b.month.rows) expect(text(after(after(h, 'data-month-rows', 12000), `data-row="${r.name}"`, 900)), r.name).toContain(num(r.tips))
    const hist = [...h.matchAll(/data-history data-week="(\d+)"/g)].map((m) => Number(m[1]))
    expect(hist).toEqual(b.history.map((x) => x.index))
  })
})

describe('檔期榜：元件只排版', () => {
  it('BoardPanel 的原始檔沒有名次、獎金、亂數的運算', async () => {
    const src = (await import('../../src/components/curtain/BoardPanel.vue?raw')).default
    expect(src).not.toMatch(/Math\.random|\.sort\(|rng|\bprize\s*[-+*]|\btips\s*[-+*]/)
    expect(src).toContain('e.curtain.board()')
  })
})
