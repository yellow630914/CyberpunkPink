// 驗收測試（目前會失敗）：0cs-4 指南「整張的驗收」（讀正式包；4A＋4B＋4C 交回、重建正式包之後才會過）。
// 工單：dev/work/0cs-4-guides.md（「整張的驗收」1～5；張數照使用者 2026-12-10 的裁決是 57：UI 3.6 的 55 張加 g_lead、g_city）。
// 不變式（待編號）：同 0cs-4-guides.test.ts。
// 重建之前用 CPP_0CS_PACK=<暫存包> 跑。做完搬到 engine/tests/features/0cs-4-guides.pack.test.ts（輔助 fixtures/0cs-pack.ts 搬到 tests/helpers/）。
//
// 第 3 項「每一張不是 ui 觸發的指南都用實際的操作觸發一次」寫成一張表 PLAYS（指南 id → 實際的操作）加一張 CANNOT（做不到的 → 原因）：
// 兩張表合起來要涵蓋每一張非 ui 的指南（測試會列出漏掉的）。4A 照實際的報告查證觸發之後補齊 PLAYS；真的做不到的寫進 CANNOT，交回時報給總指揮。

import { describe, expect, it, vi } from 'vitest'
import type { Game } from '../../src/shell/game'
import { guidesView } from '../../src/features/guides'
import type { Rec } from './fixtures/0cs-pack'
import { closeEvents, listOf, pass, packGame } from './fixtures/0cs-pack'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

/** UI 3.6 的清單（55 張）加這次新做的兩張（裁決：g_lead、g_city）。 */
const IDS = [
  'g_main', 'g_check', 'g_time', 'g_tracks', 'g_bill', 'g_money', 'g_favor', 'g_rep', 'g_rules',
  'g_grow', 'g_bridge', 'g_tree', 'g_gear', 'g_bag', 'g_cyber', 'g_lock', 'g_sink', 'g_scan', 'g_craft',
  'g_fixer', 'g_scout', 'g_call', 'g_run', 'g_link', 'g_defeat', 'g_wrap', 'g_quest', 'g_dispatch',
  'g_combat', 'g_overload', 'g_alert', 'g_drone',
  'g_dive', 'g_net', 'g_netfight', 'g_wall',
  'g_footage', 'g_live', 'g_opinion', 'g_channel', 'g_sponsor', 'g_idol',
  'g_home', 'g_shop', 'g_job', 'g_bond',
  'g_scene', 'g_params', 'g_night', 'g_tune', 'g_fame', 'g_contract',
  'g_ai', 'g_save', 'g_editor',
  'g_lead', 'g_city',
]

type Play = (g: Game) => Promise<void> | void
/** 實際的操作（4A 補齊）。 */
const PLAYS: Record<string, Play> = {
  g_check: async (g) => { await g.act({ kind: 'free', text: '我看看四周', attr: 'intellect', skill: 'streetwise' }) },
  g_time: (g) => { pass(g, 360) },
}
/** 做不到的（id → 原因）。4A 查證後填；交回時報給總指揮。 */
const CANNOT: Record<string, string> = {}

const guides = (): Rec[] => listOf('guide')
const uiKeys = (t: Rec): string[] => (t.ui === undefined ? [] : Array.isArray(t.ui) ? (t.ui as string[]) : [t.ui as string])
const onlyUi = (t: Rec): boolean => Object.keys(t).every((k) => k === 'ui')

describe('0cs-4 整張：正式包的指南', () => {
  it('1. 57 張 guide，id 和清單一一對上；每張 1～4 頁、每頁有 image 與 text；每張都有 trigger', () => {
    expect(guides().map((x) => x.id).sort()).toEqual([...IDS].sort())
    for (const x of guides()) {
      const pages = x.pages as Rec[]
      expect(pages.length, x.id as string).toBeGreaterThanOrEqual(1)
      expect(pages.length, x.id as string).toBeLessThanOrEqual(4)
      for (const p of pages) {
        expect(typeof p.image === 'string' && p.image.length > 0, `${x.id} image`).toBe(true)
        expect(typeof p.text === 'string' && p.text.length > 0, `${x.id} text`).toBe(true)
      }
      expect(Object.keys((x.trigger ?? {}) as Rec).length, `${x.id} trigger`).toBeGreaterThan(0)
    }
  })
})

describe('0cs-4 整張：在實際遊戲裡', () => {
  it('2. 開新遊戲：自由行動擲一次骰 → g_check；過一個時段 → g_time（g_run、g_combat 見第 3 項的表）', async () => {
    const g = packGame(1)
    await PLAYS.g_check!(g)
    closeEvents(g)
    expect(g.guides().got).toContain('g_check')
    PLAYS.g_time!(g)
    expect(g.guides().got).toContain('g_time')
  })

  it('3. 每一張不是 ui 觸發的指南：表裡有實際的操作（或寫了做不到的原因）', () => {
    const need = guides().filter((x) => !onlyUi(x.trigger as Rec)).map((x) => x.id as string)
    expect(need.filter((id) => !(id in PLAYS) && !(id in CANNOT))).toEqual([])
    expect(need).toEqual(expect.arrayContaining(['g_run', 'g_combat']))
  })

  for (const [id, play] of Object.entries(PLAYS)) {
    it(`3. ${id}：實際操作之後收進來`, async () => {
      const g = packGame(2)
      await play(g)
      closeEvents(g)
      expect(g.guides().got).toContain(id)
    })
  }

  it('4. ui 觸發的：markGuideUi(鍵) 記得到對的那一張', () => {
    const g = packGame(3)
    for (const x of guides()) {
      for (const key of uiKeys(x.trigger as Rec)) {
        g.markGuideUi(key)
        expect(g.guides().got, `${key} → ${x.id}`).toContain(x.id)
      }
    }
  })

  it('5. 內容篩選關掉成人的細項：成人的指南不觸發、不列', () => {
    const adult = guides().filter((x) => x.category === 'adult')
    expect(adult.length).toBeGreaterThan(0)
    const tags = [...new Set(adult.flatMap((x) => (x.tags ?? []) as string[]))]
    expect(tags.length, '成人的指南要有細項標籤').toBeGreaterThan(0)
    const g = packGame(4, { rules: { contentOff: tags } })
    for (const x of adult) for (const key of uiKeys(x.trigger as Rec)) g.markGuideUi(key)
    for (const x of adult) expect(g.guides().got).not.toContain(x.id)
    expect(guidesView(g.k, g.state).some((c) => c.category === 'adult')).toBe(false)
  })
})
