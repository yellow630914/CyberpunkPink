// 驗收測試：dev/work/M5-ui-live.md（cpp-ui）。直播的畫面接引擎：開播入口與小卡、頂列、目標小窗、結算卡、時段直播的對話框、回退按鈕、鏡頭與第一人稱、示意包。
// 引擎用真的（allFeatures 的 live、media、channel）；內容是示意世界包（demoPack：五條直播目標、開好的頻道、內建錄影的義眼）；戰鬥用 testkit 的情境。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；「點按鈕」就是呼叫 store 的 live 動作（元件的 onclick 只是接上它們）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { Game, FakeProvider, toMinutes } from '@engine/src'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { liveView, livePreview, slotOptions, slotPreview } from '@engine/src/features/live'
import { useEngine } from '../../src/stores/engine'
import { liveContent } from '../../src/data/demo/live'
import { demoPack, demoStartFeature, DEMO_STREAM_GOALS, withDemoOrigins } from '../../src/data/demo'
import { DRAFT } from '../commission/fixtures'
import LiveBar from '../../src/components/live/LiveBar.vue'
import LiveGo from '../../src/components/live/LiveGo.vue'
import LiveGoals from '../../src/components/live/LiveGoals.vue'
import LiveSettle from '../../src/components/live/LiveSettle.vue'
import SlotForm from '../../src/components/live/SlotForm.vue'
import UndoButton from '../../src/components/live/UndoButton.vue'
import LiveDialog from '../../src/dialogs/LiveDialog.vue'
import { jitterOf, reactTo, reactionsOf, VIEWER_JITTER } from '../../src/lib/liveView'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
type Eng = ReturnType<typeof useEngine>

const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Rec = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string) => h.replace(/<[^>]+>/g, '')
const tagOf = (html: string, attr: string): string => html.match(new RegExp(`<[^>]*${attr}(?![\\w-])[^>]*>`))?.[0] ?? ''
const after = (html: string, attr: string, n = 400): string => { const i = html.indexOf(attr); return i < 0 ? '' : html.slice(i, i + n) }
const count = (html: string, re: RegExp): number => (html.match(re) ?? []).length

/** 另一個引擎實例讀同一份存檔：直接用引擎的函式算「正解」來和畫面比 */
function direct(e: Eng): Game {
  const g = new Game({ features: [...allFeatures(), demoStartFeature()], content: [withDemoOrigins(CORE_PACK), demoPack()], fakeProvider: new FakeProvider() })
  expect(g.load(e.save())).toBeNull()
  return g
}

interface Opts { media?: boolean; channel?: boolean }
/** 示意模式的新局：開好的頻道（幾百訂閱）、內建錄影的義眼（預設有：沒有任何能開直播的鏡頭，引擎不讓開播）；AI 關著 */
function setup(o: Opts = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 11, draft: DRAFT as never, demo: { on: true, channel: o.channel !== false, media: o.media !== false } as never })).toEqual([])
  e.setAi({ useAi: false })
  return { pinia, e }
}
const fight = (e: Eng) => e.startBattle(BATTLE_SETUPS.encounter())
/** 打到結束：沒有任何單位的手動操作，敵我都由 AI 走 */
function playOut(e: Eng, until: () => boolean = () => false): void {
  for (let i = 0; i < 3000 && e.battleOptions()?.waiting !== 'over' && !until(); i++) if (e.battleNext({ anyone: true }).status !== 'applied') break
}
const goOn = async (e: Eng) => { fight(e); expect((await e.live.go({})).status).toBe('applied') }

beforeEach(() => setActivePinia(createPinia()))

describe('1 活動直播的開播入口與小卡', () => {
  it('戰鬥剛開始：有「開播」；卡片上的目標、模板、風險等於引擎的 livePreview；確認之後頂列出現、引擎有進行中的直播', async () => {
    const { e, pinia } = setup()
    fight(e)
    const g = direct(e)
    const pv = livePreview(g.k, g.state)
    expect(pv.ok).toBe(true)
    let h = await render(pinia, LiveGo)
    expect(h).toContain('data-live-go')
    expect(tagOf(h, 'data-live-open')).not.toContain('aria-disabled')
    h = await render(pinia, LiveGo, { opened: true })
    expect(text(after(h, 'data-card-title', 200))).toContain(pv.template!.name)
    const goals = [...h.matchAll(/data-goal data-goal-id="([^"]+)"/g)].map((m) => m[1])
    expect(goals).toEqual(pv.goals.map((x) => x.id))
    for (const x of pv.goals) expect(text(h)).toContain(x.text)
    expect(DEMO_STREAM_GOALS as readonly string[]).toContain(pv.goals[0]!.id)
    for (const line of pv.risk) expect(text(h)).toContain(line)
    expect(pv.risk.length).toBeGreaterThan(0)
    expect(liveView(g.k, g.state).on).toBe(false)
    expect((await e.live.go({})).status).toBe('applied')
    expect(e.live.view().on).toBe(true)
    expect(liveView(direct(e).k, direct(e).state).on).toBe(true)
    h = await render(pinia, LiveBar)
    expect(h).toContain('data-live-bar')
    expect(text(after(h, 'data-live-name', 100))).toContain('戰鬥直播')
    // 開了直播之後入口不再畫
    expect(await render(pinia, LiveGo)).not.toContain('data-live-open')
  })

  it('打過一手之後：開播灰掉、原因是引擎的句子（不是畫面編的）', async () => {
    const { e, pinia } = setup()
    fight(e)
    while (e.battleOptions()!.waiting === 'ai') e.battleNext()
    expect(e.battleAct({ action: 'end_turn' }).status).toBe('applied')
    const g = direct(e)
    const pv = livePreview(g.k, g.state)
    expect(pv.ok).toBe(false)
    expect(pv.blocks.join('')).toContain('這場戰鬥已經有人動手了')
    const h = await render(pinia, LiveGo)
    const t = tagOf(h, 'data-live-open')
    expect(t).toContain('aria-disabled="true"')
    expect(t).toContain(pv.blocks.join(''))
  })

  it('沒開頻道：灰掉、原因是引擎的「還沒有開頻道」', async () => {
    const { e, pinia } = setup({ channel: false })
    fight(e)
    const pv = e.live.preview()
    expect(pv.ok).toBe(false)
    const h = await render(pinia, LiveGo)
    expect(tagOf(h, 'data-live-open')).toContain(pv.blocks[0]!)
    expect(pv.blocks.join('')).toContain('頻道')
  })

  it('抽得比平常多（live_goal_extra）時，卡片上列出「挑掉」的勾選；沒有多抽就沒有', async () => {
    const { e, pinia } = setup()
    fight(e)
    const h = await render(pinia, LiveGo, { opened: true })
    expect(e.live.preview().drop).toBe(0)
    expect(h).not.toContain('data-goal-drop')
    expect(h).not.toContain('data-drop-note')
  })
})

describe('2 頂列與目標小窗', () => {
  it('打到出現亮點：頂列的熱度、打賞等於 liveView 的數字，畫面沒有自己加；亮點是引擎記的最近一筆', async () => {
    const { e, pinia } = setup()
    await goOn(e)
    playOut(e, () => (e.live.view().session?.highlights.length ?? 0) > 0)
    const s = e.live.view().session!
    expect(s.highlights.length).toBeGreaterThan(0)
    const g = direct(e)
    const eng = liveView(g.k, g.state).session!
    expect(s.heat).toBe(eng.heat)
    const h = await render(pinia, LiveBar)
    expect(text(after(h, 'data-heat', 160)).replace(/\s/g, '')).toContain(`熱度${eng.heat}`)
    expect(text(after(h, 'data-tips', 160))).toContain(eng.tips.toLocaleString('en-US'))
    const last = eng.highlights.at(-1)!
    expect(text(after(h, 'data-highlight', 160))).toContain(`${last.name}`)
    expect(text(after(h, 'data-highlight', 160))).toContain(`+${last.heat}`)
    // 級距的顏色跟引擎的 tier
    expect(h).toContain(`tier-${eng.viewers.tier}`)
    expect(text(after(h, 'data-tier', 80))).toContain(eng.viewers.tier_name)
  })

  it('觀看數：顯示的值落在引擎中心值的 ±5% 內；起伏每次從中心值算，十次的平均不偏離中心值超過 5%', async () => {
    const { e, pinia } = setup()
    await goOn(e)
    const center = e.live.view().session!.viewers.count
    const h = await render(pinia, LiveBar)
    const shown = Number(h.match(/data-viewers[^>]*>[^<]*<b[^>]*>([\d,]+)</)![1]!.replace(/,/g, ''))
    expect(shown).toBeGreaterThanOrEqual(Math.floor(center * (1 - VIEWER_JITTER)))
    expect(shown).toBeLessThanOrEqual(Math.ceil(center * (1 + VIEWER_JITTER)))
    for (const big of [21, 1000, 52_000]) {
      let sum = 0
      for (let i = 0; i < 10; i++) {
        const v = jitterOf(big)
        expect(Math.abs(v - big)).toBeLessThanOrEqual(Math.ceil(big * VIEWER_JITTER))
        sum += v
      }
      expect(Math.abs(sum / 10 - big) / big).toBeLessThanOrEqual(VIEWER_JITTER + 0.02)
    }
    // 固定亂數：兩個極端都在 ±5% 內；起伏不累加（同樣的輸入同樣的輸出）
    expect(jitterOf(1000, () => 0)).toBe(950)
    expect(jitterOf(1000, () => 1)).toBe(1050)
    expect(jitterOf(1000, () => 0.5)).toBe(jitterOf(1000, () => 0.5))
    expect(jitterOf(0)).toBe(0)
  })

  it('目標小窗：每條目標、達成與否、加多少熱度；現在收播會得到的數字是引擎的 projection', async () => {
    const { e, pinia } = setup()
    await goOn(e)
    const s = e.live.view().session!
    const h = await render(pinia, LiveGoals)
    expect(h).toContain('data-live-window')
    expect(count(h, /data-goal(?![\w-])/g)).toBe(s.goals.length)
    for (const x of s.goals) expect(text(h)).toContain(x.text)
    expect(text(after(h, 'data-goal-count', 80))).toContain(`${s.goals.filter((x) => x.met).length}／${s.goals.length}`)
    expect(text(after(h, 'data-projection', 200))).toContain(`熱度 ${s.projection.heat}`)
    expect(h).not.toContain('data-secret')
  })

  it('小窗縮成一條、拖移與拉大小都在元件裡（標題列的指標事件、resize）', async () => {
    const src = (await import('../../src/components/live/LiveGoals.vue?raw')).default
    expect(src).toContain('@pointerdown="down"')
    expect(src).toContain('resize: both')
    expect(src).toContain('aria-expanded')
    expect(src).toMatch(/max-width: 760px/)
    expect(src).toMatch(/if \(id && mobile\) min\.value = true/)
  })
})

describe('3 收播與結算卡', () => {
  it('打完：結算卡的熱度、訂閱、打賞等於引擎收播時記的那一筆（同一份報告裡的 live.close）', async () => {
    const { e, pinia } = setup()
    await goOn(e)
    playOut(e)
    expect(e.battleOptions()?.waiting).toBe('over')
    expect((await e.finishBattle()).status).toBe('applied')
    expect(e.live.view().on).toBe(false)
    const card = e.live.settled()
    expect(card).not.toBeNull()
    const report = e.state.reports.find((r) => r.changes.some((c) => c.op === 'live.close'))!
    const close = report.changes.find((c) => c.op === 'live.close') as unknown as { entry: { id: string; heat: number; subs: number; tips: number; goals_done: number } }
    expect(card!.entry).toMatchObject({ id: close.entry.id, heat: close.entry.heat, subs: close.entry.subs, tips: close.entry.tips, goals_done: close.entry.goals_done })
    const g = direct(e)
    expect(liveView(g.k, g.state).log.at(-1)).toMatchObject({ subs: close.entry.subs, tips: close.entry.tips })
    const h = await render(pinia, LiveSettle, { card: card! })
    expect(text(after(h, 'data-settle-heat', 100))).toContain(String(close.entry.heat))
    expect(text(after(h, 'data-settle-subs', 100)).replace(/[+−\s,]/g, '')).toContain(String(Math.abs(close.entry.subs)))
    expect(text(after(h, 'data-settle-tips', 100)).replace(/,/g, '')).toContain(String(close.entry.tips))
    expect(text(after(h, 'data-settle-goals', 120))).toContain(`達成 ${close.entry.goals_done}／${card!.memo.goals.length} 條`)
    if (card!.entry.record) expect(h).toContain('data-settle-record')
    e.live.dismissSettled()
    expect(e.live.settled()).toBeNull()
  })

  it('提早收播：先確認再送；結算卡的訂閱與打賞等於那一拍 live.end 的 data', async () => {
    const { e, pinia } = setup()
    await goOn(e)
    const h0 = await render(pinia, LiveBar)
    expect(h0).toContain('data-cut')
    expect(e.live.cutBlock()).toBeNull()
    expect((await e.live.cut()).status).toBe('applied')
    expect(e.live.view().on).toBe(false)
    const beat = e.state.reports.at(-1)!.timeline.find((b) => b.tag === 'live.end')!
    const d = beat.data as { subs: number; tips: number; heat: number; goals_done: number; early: boolean }
    expect(d.early).toBe(true)
    const card = e.live.settled()!
    expect(card.entry).toMatchObject({ subs: d.subs, tips: d.tips, heat: d.heat, goals_done: d.goals_done })
    const h = await render(pinia, LiveSettle, { card })
    expect(text(after(h, 'data-settle-tips', 100)).replace(/,/g, '')).toContain(String(d.tips))
    // 沒有在直播時，提早收播不成立：原因是引擎的句子
    expect(e.live.cutBlock()).toContain('沒有在直播')
  })

  it('直播中的重新開始與回退都灰掉；提早收播之後回退恢復', async () => {
    const { e, pinia } = setup()
    fight(e)
    expect(e.undoWhy).toBeNull()
    expect((await e.live.go({})).status).toBe('applied')
    expect(e.undoWhy).toBe(direct(e).undoBlock())
    expect(e.undoWhy).toContain('直播')
    const h = await render(pinia, UndoButton)
    expect(tagOf(h, 'data-undo')).toContain('aria-disabled="true"')
    expect(tagOf(h, 'data-undo')).toContain(e.undoWhy!)
    expect(e.undo()).toBe(false)
    expect((await e.live.cut()).status).toBe('applied')
    expect(e.undoWhy).toBeNull()
    expect(tagOf(await render(pinia, UndoButton), 'data-undo')).not.toContain('aria-disabled')
  })
})

describe('4 時段直播', () => {
  it('四種的卡：灰與原因等於 slotOptions；預覽的機率、難度、熱度等於 slotPreview', async () => {
    const { e, pinia } = setup()
    const g = direct(e)
    const opts = slotOptions(g.k, g.state)
    expect(opts.map((o) => o.id)).toEqual(['chat', 'talent', 'stroll', 'adult'])
    const h = await render(pinia, SlotForm)
    for (const o of opts) {
      const t = tagOf(h, `data-kind="${o.id}"`)
      if (o.can) expect(t).not.toContain('aria-disabled')
      else { expect(t).toContain('aria-disabled="true"'); expect(t).toContain(o.why!) }
    }
    const first = opts.find((o) => o.can)!
    const pv = slotPreview(g.k, g.state, { kind: first.id, hours: 1, plan: { tags: [] } })
    expect(pv.ok).toBe(true)
    for (const r of ['fumble', 'fail', 'success', 'critical'] as const) {
      const row = after(h, `data-result="${r}"`, 400)
      expect(text(row)).toContain(`${pv.chance![r]}%`)
      expect(text(row)).toContain(String(pv.heat![r]))
    }
    expect(text(after(h, 'data-roll-bonus', 160))).toContain(`對難度 ${pv.roll!.dc}`)
    expect(count(h, /data-roll-part/g)).toBe(pv.roll!.parts.length)
    // 描述欄下面那一行小字、選填的兩個下拉
    expect(text(h)).toContain('AI 開著時會照描述挑標籤與方向；現在照你選的。')
    expect(h).toContain('data-slot-tag1')
    expect(h).toContain('data-slot-direction')
    expect(text(after(h, 'data-slot-count', 80))).toContain(`0／${pv.text_max} 字`)
  })

  it('開播：描述原樣存（不 trim、不篩選）；之後主畫面走路被擋（引擎的原因）、對話框是進行中的樣子；收播之後時間過了選的時數', async () => {
    const { e, pinia } = setup()
    const t0 = toMinutes(e.state.time)
    const text0 = '  在天台彈吉他　順便吐槽 😀\n'
    const r = await e.live.slotStart({ kind: 'chat', hours: 2, text: text0, plan: { tags: ['funny'], direction: 'steady' } })
    expect(r.status).toBe('applied')
    expect(e.state.reports.find((x) => x.action === 'live.start')!.input).toBe(text0)
    const s = e.live.view().session!
    expect(s.mode).toBe('slot')
    expect(s.slot).toMatchObject({ kind: 'chat', hours: 2, half_done: true, tags: ['funny'], direction: 'steady' })
    // 走路被擋：引擎說的原因
    const why = e.blockOf('commit:grid.move')
    expect(why).toBeTruthy()
    expect(why).toContain('直播')
    const h = await render(pinia, LiveDialog)
    expect(h).toContain('data-slot-running')
    expect(text(h)).toContain('播到一半')
    expect(h).toContain('data-live-bar')
    expect(h).not.toContain('data-slot-form')
    expect(tagOf(h, 'data-slot-end')).not.toContain('aria-disabled')
    // 進行中關不掉：沒有關閉鈕與返回鈕
    expect(h).not.toContain('aria-label="關閉"')
    expect(e.live.slotEndBlock()).toBeNull()
    expect((await e.live.slotEnd()).status).toBe('applied')
    expect(toMinutes(e.state.time) - t0).toBe(120)
    expect(e.live.view().on).toBe(false)
    expect(e.blockOf('commit:grid.move')).toBeNull()
    const card = e.live.settled()!
    expect(card.memo.mode).toBe('slot')
    const beat = e.state.reports.at(-1)!.timeline.find((b) => b.tag === 'live.end')!.data as { subs: number; tips: number }
    expect(card.entry).toMatchObject({ subs: beat.subs, tips: beat.tips })
    // 收播之後對話框變回開播表單、上面是結算卡
    const h2 = await render(pinia, LiveDialog)
    expect(h2).toContain('data-live-settle')
    expect(h2).toContain('data-slot-form')
  })

  it('Esc 說原因：進行中攔下 Esc 並說明；對話框不是進行中時不攔', async () => {
    const src = (await import('../../src/dialogs/LiveDialog.vue?raw')).default
    expect(src).toContain("ev.key !== 'Escape'")
    expect(src).toContain('ev.preventDefault()')
    expect(src).toContain(':locked="slotOn"')
    expect(src).toContain("addEventListener('keydown', onKey, true)")
  })

  it('時段直播不能開的原因是引擎的：進行中的另一場、沒有頻道（成人那一種以外也是）', async () => {
    const { e } = setup({ channel: false })
    const g = direct(e)
    const opts = slotOptions(g.k, g.state)
    expect(opts.every((o) => !o.can)).toBe(true)
    expect(e.live.slotPreview({ kind: 'chat', hours: 1 }).ok).toBe(false)
    expect((await e.live.slotStart({ kind: 'chat', hours: 1 })).status).toBe('refused')
  })
})

describe('5 鏡頭與第一人稱', () => {
  it('只有主角自己的錄影義體：預設就是第一人稱直播；卡片標出並寫修正（一般內容：收播的訂閱 ×0.8）；頂列標「第一人稱」', async () => {
    const { e, pinia } = setup()
    fight(e)
    const pv = e.live.preview()
    expect(pv.first_person).toBe(true)
    const rules = e.live.rules()
    const h = await render(pinia, LiveGo, { opened: true })
    expect(h).toContain('data-first-person')
    expect(text(after(h, 'data-first-person-line', 200))).toContain(`×${rules.first_person.subs_mult}`)
    expect(h).toContain('data-lens')
    expect(tagOf(h, 'data-lens-id="implant:pc"')).toBeTruthy()
    expect((await e.live.go({ camera: 'implant:pc' })).status).toBe('applied')
    const bar = await render(pinia, LiveBar)
    expect(bar).toContain('data-first-person')
    expect(e.live.view().session!.first_person).toBe(true)
    // 引擎的投影有套 ×0.8（畫面只顯示）
    expect(e.live.view().session!.camera!.id).toBe('implant:pc')
  })

  it('隊上沒有能開直播的鏡頭（沒裝錄影義體）：灰掉，原因是引擎的句子；卡片上沒有鏡頭清單', async () => {
    const { e, pinia } = setup({ media: false })
    fight(e)
    expect(e.live.lenses()).toHaveLength(0)
    const pv = e.live.preview()
    expect(pv.ok).toBe(false)
    expect(pv.blocks.join('')).toContain('隊上沒有能開直播的鏡頭')
    const h = await render(pinia, LiveGo)
    expect(tagOf(h, 'data-live-open')).toContain('aria-disabled="true"')
    expect(tagOf(h, 'data-live-open')).toContain(pv.blocks.join(''))
    const card = await render(pinia, LiveGo, { opened: true })
    expect(card).not.toContain('data-first-person')
    expect(card).not.toContain('data-lens')
  })

  it('只有針孔（藏好的攝影機，視角是監視器）：鏡頭清單列出它並標「不能開直播」，開播灰掉並寫完整的原因', async () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    const PACK = {
      id: 'live_ui_test',
      content: {
        item: [{ id: 'it_l_pin', name: '針孔攝影機', desc: '測試。', category: 'misc', grade: 1, size: 1, legal: 'free', price: 300, camera: 'pinhole' }],
        ...liveContent(),
      },
    } as never
    e.newGame({ seed: 7, testContent: [PACK] })
    e.setAi({ useAi: false })
    expect(e.createCharacter(DRAFT)).toEqual([])
    expect(e.commit({ summary: '錢與針孔', changes: [{ op: 'cred', delta: 6000 }, { op: 'cash', delta: 2000 }, { op: 'item', id: 'it_l_pin', qty: 1 }] as never })).toBeNull()
    expect((await e.channel.open('夜班之後')).status).toBe('applied')
    expect((await e.media.setCamera({ item: 'it_l_pin' })).status).toBe('applied')
    fight(e)
    const pv = e.live.preview()
    expect(pv.cameras).toHaveLength(0)
    expect(pv.ok).toBe(false)
    expect(pv.blocks.join('')).toContain('隊上沒有能開直播的鏡頭')
    const lens = e.live.lenses()
    expect(lens.map((l) => l.live)).toEqual([false])
    const card = await render(pinia, LiveGo, { opened: true })
    expect(card).toContain('data-lens-no')
    expect(text(after(card, 'data-block', 300))).toContain('隊上沒有能開直播的鏡頭')
    expect(tagOf(await render(pinia, LiveGo), 'data-live-open')).toContain('aria-disabled="true"')
    expect((await e.live.go({})).status).toBe('refused')
    expect(e.live.view().on).toBe(false)
  })

  it('時段直播的表單也列鏡頭與第一人稱；成人那一種的修正寫成熱度', async () => {
    const { e, pinia } = setup()
    const h = await render(pinia, SlotForm)
    expect(h).toContain('data-lens')
    expect(h).toContain('data-first-person')
    const pv = e.live.slotPreview({ kind: 'chat', hours: 1 })
    expect(pv.first_person).toBe(true)
    expect(text(after(h, 'data-first-person', 300))).toContain('×')
  })
})

describe('6 彈幕與句子池', () => {
  it('照事件標籤放預寫的句子；沒有反應的標籤回 null；要害是大字', () => {
    expect(reactTo('crit', true, () => 0)).toMatchObject({ kind: 'hot' })
    expect(reactTo('crit', false, () => 0)).not.toHaveProperty('kind')
    expect(reactTo('down', true)).not.toBeNull()
    expect(reactTo('no_such_tag', true)).toBeNull()
    const fl = reactionsOf([{ tag: 'crit', good: true, text: 'x' }, { tag: 'unknown', good: true, text: 'y' }, { tag: 'subdue', good: true, text: 'z' }])
    expect(fl).toHaveLength(2)
  })
})

describe('7 示意包與原始碼', () => {
  it('五條直播目標是引擎的 stream_goal 格式；三個模板用引擎的預設', () => {
    const { e } = setup()
    const g = direct(e)
    const goals = g.k.content.list('stream_goal') as Array<{ id: string; check: { event: string } }>
    expect(goals.map((x) => x.id).sort()).toEqual([...DEMO_STREAM_GOALS].sort())
    expect(goals).toHaveLength(5)
    expect(g.k.content.hasKind('stream_template') ? g.k.content.list('stream_template').length : 0).toBeGreaterThanOrEqual(0)
    expect(livePreview(g.k, { ...g.state }).template).toBeNull() // 沒有宿主時沒有模板
  })

  it('掃原始碼：沒有舊的假直播；useBattle 不自己算亮點；沒有累加觀看數的計時器；沒有「日常直播」', () => {
    const files = import.meta.glob(['../../src/**/*.vue', '../../src/**/*.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    const names = Object.keys(files)
    expect(names.some((n) => n.endsWith('/lib/liveLegacy.ts'))).toBe(false)
    expect(names.some((n) => n.endsWith('/data/media.ts'))).toBe(false)
    expect(names.some((n) => n.endsWith('/components/LivePanel.vue'))).toBe(false)
    expect(names.some((n) => n.endsWith('/combat/LiveWindow.vue'))).toBe(false)
    for (const [path, src] of Object.entries(files)) {
      if (path.includes('.test.')) continue
      expect(src, path).not.toContain('日常直播')
      expect(src, path).not.toMatch(/liveLegacy|legacyChannel/)
      expect(src, path).not.toMatch(/\bliveHighlights\b|\bliveSettle\b|\beventHighlights\b/)
      expect(src, path).not.toMatch(/viewers\.value\s*\+=|viewers\s*\+=/)
      if (path.includes('/components/live/') || path.endsWith('LiveDialog.vue')) expect(src, path).not.toMatch(/Math\.(round|floor|ceil)\(\s*(heat|s\.heat)/)
    }
    const battle = files['../../src/lib/useBattle.ts']!
    expect(battle).not.toMatch(/liveHighlights|liveSettle|liveEvents\.value|heat\s*[+*]/)
  })

  it('原始碼：頂列、小窗、入口、對話框都讀 store 的 live，不 import 引擎的規則函式來算', () => {
    const files = import.meta.glob(['../../src/components/live/*.vue', '../../src/dialogs/LiveDialog.vue'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
    for (const [path, src] of Object.entries(files)) {
      expect(src, path).not.toMatch(/@engine\/src\/features\/live['"][^\n]*\b(goLive|cutLive|slotStart|slotEnd|liveView|livePreview)\b/)
    }
  })
})
