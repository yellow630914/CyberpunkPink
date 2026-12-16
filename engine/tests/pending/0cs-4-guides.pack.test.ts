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
import { effectCtx } from '../../src'
import { assign, awayOptions } from '../../src/features/away'
import { muster } from '../../src/features/roster'
import { BATTLE_SETUPS, playOut } from '../../src/testkit'
import type { Rec } from './fixtures/0cs-pack'
import { closeEvents, listOf, pass, packGame, setFlag } from './fixtures/0cs-pack'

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
/** 用內建效果擺好局面再提交（fixtures 的 applyEffects 沒帶 content，部分效果要用 effectCtx）。 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const fx = (g: Game, effects: any[]): void => {
  const r = g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source: 'builtin' }))
  if (r.errors.length > 0) throw new Error(r.errors.join('；'))
  g.commit({ kind: 'event', action: 'test.effects', location: { ...g.state.location }, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試用的效果。' } })
}
const joinLian = (g: Game): void => fx(g, [{ kind: 'roster_add', who: 'npc_lian', direct: true }])
/** 實際的操作（4A 照真實報告查證過；觸發的寫法見 dev/work/0cs-4-guides.md「4A 查證結果」）。 */
const PLAYS: Record<string, Play> = {
  g_check: async (g) => { await g.act({ kind: 'free', text: '我看看四周', attr: 'intellect', skill: 'streetwise' }) },
  g_time: (g) => { pass(g, 360) },
  // 帳單：第一個週日晚上 8 點的 bill.notice（順帶 g_time、g_city 的 cityevent.soon）
  g_bill: (g) => { pass(g, 5 * 1440 + 12 * 60 + 30) },
  g_city: (g) => { pass(g, 5 * 1440 + 12 * 60 + 30) },
  g_tracks: (g) => fx(g, [{ kind: 'load', amount: 5 }]),
  g_favor: (g) => fx(g, [{ kind: 'owed_to_pc', who: 'npc_lian', size: 'small' }]),
  g_rep: (g) => fx(g, [{ kind: 'hostility', key: 'hizakura', amount: 5 }]),
  g_rules: (g) => { setFlag(g, 'org_rules_done') },
  g_sink: (g) => fx(g, [{ kind: 'sink', amount: 25 }]),
  g_bond: (g) => joinLian(g),
  g_call: (g) => { joinLian(g); g.commit(muster(g.k, g.state, { tagalong: ['npc_lian'] })) },
  g_dispatch: (g) => {
    joinLian(g)
    const o = awayOptions(g.k, g.state, 'npc_lian')[0]!
    g.commit(assign(g.k, g.state, { who: 'npc_lian', job: o.id, ...(o.graded ? { grade: 1 } : {}) }))
  },
  g_combat: (g) => { g.startBattle(BATTLE_SETUPS.encounter()) },
  g_netfight: (g) => { g.startBattle(BATTLE_SETUPS.net()) },
  g_overload: (g) => { g.startBattle(BATTLE_SETUPS.capture()); playOut(g) },
  g_footage: (g) => fx(g, [{ kind: 'footage', type: 'battle', quality: 3 }]),
  g_fame: (g) => fx(g, [{ kind: 'fame', amount: 2 }]),
  g_night: (g) => fx(g, [{ kind: 'insight', amount: 2 }]),
  g_wall: (g) => fx(g, [{ kind: 'lure', ai: 'ai_mentor', choice: 'ask' }]),
}
/** 做不到的（id → 原因）。動作字串都在 src 裡查過；做不到是「要從頭擺一整套局面」或「要的東西這個分支還沒有」。 */
const CANNOT: Record<string, string> = {
  g_money: 'action trade.（features/trade/index.ts）要先站在有店的設施、備好貨與現金走完結帳；fixer.payout（features/fixer/pay.ts）要先交一件委託。不值得為一張指南擺。',
  g_grow: 'commission.finish（features/commission/run.ts）要先接案、進場、打完一整件委託。',
  g_run: 'commission.enter（features/commission/run.ts）要先在中間人那接案；開場的任務走 door 種類，不是它。',
  g_wrap: 'commission.finish / commission.failed（features/commission/run.ts、close.ts）要走完一整件委託。',
  g_defeat: 'defeat.（features/defeat）與 commission.retreat（features/commission/run.ts）要先在委託裡被打倒或撤退。',
  g_scout: 'fixer.accept（features/fixer/board.ts）要站在中間人的店（block 的 facilities.npc）並已有桌面上的委託。',
  g_fixer: '另有 ui fixer（第 4 項測）；action fixer.haggle（features/fixer/board.ts）要站在中間人的店且桌上有委託。',
  g_quest: 'quest.start（features/quest/index.ts）要有能從這個地點開的任務；開場任務走 door 種類，不是它。',
  g_cyber: 'cyber.install（features/cyberware/surgery.ts）要站在診所、備好義體與現金走完手術。',
  g_lock: 'cyber.pay / cyber.crack（features/cyberware/crack.ts）、cyber.echo（used.ts）要先裝了鎖住或二手的義體；沒有「身上有鎖」的條件可直接擺。',
  g_scan: 'scan.pass / scan.stop（features/security/scan.ts）要有橋被掃描的事件視窗（planScan 的 setup）。',
  g_craft: '另有 ui craft（第 4 項測）；action craft.（features/craft/assemble.ts、swap.ts、salvage.ts）要有材料與工作台。',
  g_alert: 'when {kind: alert, min: 60}：警戒度是委託地圖專屬的計量（features/commission/alert.ts），要先進一件有 alert_start 的委託並吵到 60。',
  g_drone: 'beat overlay：覆蓋層要有無人機（overlay 的來源）進場；BATTLE_SETUPS 的遭遇戰沒有，試過 playOut 打完沒出現。',
  g_dive: 'dive.enter（features/dive/ops.ts）要有潛入的入口與條件。',
  g_net: 'netrun.enter（features/netrun/start.ts）要有網路入口。',
  g_live: 'live.go / live.start（features/live/open.ts、slot.ts）要先有頻道與直播的檔期。',
  g_opinion: 'opinion.start（features/opinion/model.ts）要先有輿論事件。',
  g_sponsor: 'change channel.sponsor（features/channel/weekly.ts）要先開頻道並過一週。',
  g_idol: 'change idol.shown（features/idol/hooks.ts）要先有偶像與演出。',
  g_shop: 'shop.open（features/home/shopModel.ts）要在家裡且有店面。',
  g_job: 'work.shift（features/work/index.ts）要有打工的地點與班表。',
  g_scene: 'scene.start（features/lure、colony、defeat）要從誘惑或敗北接進場景；成人細項標籤要開。',
  g_params: 'scene.end（features/scene/end.ts）要走完一場場景；成人細項標籤要開。',
  g_tune: 'tuning.install（features/tuning/model.ts）要有調校的對象與材料；成人細項標籤要開。',
  g_contract: '另有 ui contract（第 4 項測）；action contract.sign（features/contract/model.ts）要有契約提案；成人細項標籤要開。',
  g_lead: 'action lead.：線索功能（0cs-2）另一位在做，這個分支的 src 還沒有 lead.* 報告，等它進來後補。',
}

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
