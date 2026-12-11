// 工單 0hw：委託畫面殘項。
// 不變式 3100：買情報付得起時按鈕不灰（以前沒有擋也退回一句「現在不能用」）；灰掉時寫的是引擎的原因。
// 不變式 3101：「沒有附帶條件」不用橘色。
// 不變式 3102：戰敗頁的名詞有說明：每一種選到的版本（tier）都有一句；後果行出現「傾向」「狀態」就多一行名詞說明。
// 不變式 3104：任務日誌（QuestJournal）有 next 就寫「下一步」與說明句。
// 不變式 3103：主畫面委託欄在任務線內嵌的委託（沒有中間人的委託）進行時寫副本的名字。
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TIER_HINT, TIER_NAME, glossaryFor } from '../../src/lib/afterBattleView'
import TakePanel from '../../src/components/commission/TakePanel.vue'
import ScoutTab from '../../src/components/commission/ScoutTab.vue'
import QuestJournal from '../../src/components/quest/QuestJournal.vue'
import MainScreen from '../../src/screens/MainScreen.vue'
import { setup, html, text } from '../commission/fixtures'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage })

/** 帶某個屬性的那個標籤（含屬性的整個開頭標籤） */
const tagOf = (h: string, attr: string): string => {
  const i = h.indexOf(attr)
  const open = h.lastIndexOf('<', i)
  return h.slice(open, h.indexOf('>', i) + 1)
}

describe('0hw 買情報（K13）', () => {
  it('付現金付得起：買下去的按鈕沒有灰、沒有「現在不能用」', async () => {
    const { pinia, e } = setup()
    expect((await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cash')).status).toBe('applied')
    expect(e.fixer.scoutView('of_ui_a').intel.find((i) => i.id === 'cash')!.block).toBeNull()
    const h = await html(pinia, ScoutTab, { jobId: 'of_ui_a' })
    const btn = tagOf(h, 'data-buy>')
    expect(btn).not.toContain('aria-disabled')
    expect(h).not.toContain('買情報現在不能用')
  })

  it('錢不夠：灰掉，原因是引擎寫的那一句', async () => {
    const { pinia, e } = setup({ cash: 0 })
    expect((await e.fixer.accept({ id: 'of_ui_a', fixer: 'fx_ui' }, 'cred')).status).toBe('applied')
    const why = e.fixer.scoutView('of_ui_a').intel.find((i) => i.id === 'cash')!.block
    expect(why).toBeTruthy()
    const h = await html(pinia, ScoutTab, { jobId: 'of_ui_a' })
    expect(text(h)).toContain(why!)
    expect(h).not.toContain('買情報現在不能用')
  })
})

describe('0hw 接案頁條件（K22）', () => {
  it('有附帶條件照舊橘色；沒有附帶條件寫「沒有附帶條件」、不帶橘色的 class', async () => {
    const { pinia, e } = setup()
    const board = e.fixer.board('fx_ui')
    const withCond = await html(pinia, TakePanel, { fixerId: 'fx_ui' })
    expect(board.offers[0]!.brief.conditions.length).toBeGreaterThan(0)
    expect(tagOf(withCond, 'data-brief-conditions')).toContain('warn-t')
    // 把第一件的條件拿掉再畫（畫面只讀引擎給的 brief.conditions）
    const orig = e.fixer.board
    e.fixer.board = (id: string) => { const b = orig(id); return { ...b, offers: b.offers.map((o, n) => (n === 0 ? { ...o, brief: { ...o.brief, conditions: [] } } : o)) } }
    const none = await html(pinia, TakePanel, { fixerId: 'fx_ui' })
    expect(tagOf(none, 'data-brief-conditions')).not.toContain('warn-t')
    expect(text(none.slice(none.indexOf('data-brief-conditions'), none.indexOf('</b>', none.indexOf('data-brief-conditions'))))).toContain('沒有附帶條件')
  })
})

describe('0hw 戰敗頁的名詞（K18）', () => {
  it('每一種 tier 都有說明；沒有英文鍵名', () => {
    for (const t of Object.keys(TIER_NAME)) expect(TIER_HINT[t], t).toMatch(/[一-鿿]{6}/)
  })
  it('glossaryFor：後果行有「傾向：」「狀態：」才加名詞說明', () => {
    expect(glossaryFor([])).toEqual([])
    expect(glossaryFor(['傾向：多了「獸」']).map((g) => g.term)).toEqual(['傾向'])
    expect(glossaryFor(['露狀態：蜜（2 小時）', '傾向：「獸」被揭開了']).map((g) => g.term)).toEqual(['傾向', '狀態'])
  })
})

describe('0hw 任務日誌的下一步（0ga P5）', () => {
  it('引擎給 next 就在日誌寫「下一步」與說明句；沒有 next 不寫', async () => {
    const { pinia, e } = setup()
    const entry = (next?: Array<{ node: string; title: string; why: string }>) => [{ line: 'fixer', name: '中間人', quests: [{ id: 'q', title: '帳', summary: '', line: 'fixer', status: 'active', since: 0, day: null, new: false, seen: true, open: [], ...(next ? { next } : {}), done: [], missed: [] }] }]
    e.quest.log = (() => entry([{ node: '2', title: '第一筆借款', why: '阿蓮的親密度要在 20 以上' }])) as never
    const h = text(await html(pinia, QuestJournal))
    expect(h).toContain('下一步')
    expect(h).toContain('第一筆借款')
    expect(h).toContain('阿蓮的親密度要在 20 以上')
    e.quest.log = (() => entry()) as never
    expect(await html(pinia, QuestJournal)).not.toContain('data-journal-next')
  })
})

describe('0hw 主畫面的委託欄（0ga P9）', () => {
  it('沒有中間人的委託、任務線內嵌的副本進行中：寫副本的名字，不寫「沒有進行中的委託」', async () => {
    const { pinia, e } = setup()
    expect(e.fixer.jobs()).toEqual([])
    const base = await html(pinia, MainScreen)
    expect(text(base)).toContain('沒有進行中的委託')
    const fake = { id: 'cm_x', name: '押金', place: '阿蓮雜貨', kind: 'ct_type_collect', stage: 3, stages: 3, track: [] } as never
    e.commission.view = (() => fake) as never
    const h = await html(pinia, MainScreen)
    expect(h).toContain('data-run-job-title')
    expect(text(h)).toContain('押金')
    expect(text(h)).not.toContain('手上沒有進行中的委託')
    expect(text(h)).not.toContain('沒有進行中的委託')
  })
})
