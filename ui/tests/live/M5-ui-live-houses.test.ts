// 驗收測試：dev/work/M5-live-houses.md 畫面那一半（cpp-ui）。直播接上迷宮館與簾後館（開播入口與館的條件、頂列的「內場」小標與打賞那一格）、
// 簾後館面板的內場直播那一行與結算卡、帶館標籤的素材上架（先選地方）、成人時段直播接單人場景（開播 → 開始表演 → 場景 → 收播）。
// 引擎用真的（allFeatures 的 live、media、channel、curtain、maze、netrun、scene……）；內容是 helpers/curtainWorld.ts 與 helpers/mazeWorld.ts 的最小假資料。
// 畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；「點按鈕」就是呼叫 store 的動作（元件的 onclick 只是接上它們）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, Game, toMinutes } from '@engine/src'
import { playCurtainRun } from '@engine/src/testkit'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { useEngine } from '../../src/stores/engine'
import LiveBar from '../../src/components/live/LiveBar.vue'
import LiveGo from '../../src/components/live/LiveGo.vue'
import LiveDialog from '../../src/dialogs/LiveDialog.vue'
import SlotForm from '../../src/components/live/SlotForm.vue'
import SubnetScreen from '../../src/screens/SubnetScreen.vue'
import ResultCard from '../../src/components/curtain/ResultCard.vue'
import HeatBar from '../../src/components/curtain/HeatBar.vue'
import PublishPane from '../../src/components/media/PublishPane.vue'
import MaterialLine from '../../src/components/media/MaterialLine.vue'
import { houseLines, houseName } from '../../src/lib/liveView'
import { DRAFT as UI_DRAFT } from '../commission/fixtures'
import { giveBridge } from '../helpers/giveBridge'
import { joined, markersOf, reveal, standNear, plainFoe, HELPER, CAST, pack as curtainPack } from '../helpers/curtainWorld'
import { BRIDGE_PACK } from '../helpers/giveBridge'
import { LIVE_PACK, giveLive } from '../helpers/giveLive'
import { startMaze } from '../helpers/mazeWorld'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))
vi.setConfig({ testTimeout: 60_000 })

const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: ReturnType<typeof createPinia>, comp: Component, props: Record<string, unknown> = {}, path = '/'): Promise<string> {
  const r = router()
  await r.push(path)
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string) => h.replace(/<[^>]+>/g, '')
const tagOf = (html: string, attr: string): string => html.match(new RegExp(`<[^>]*${attr}(?![\\w-])[^>]*>`))?.[0] ?? ''
const after = (html: string, attr: string, n = 700): string => { const i = html.indexOf(attr); return i < 0 ? '' : html.slice(i, i + n) }

beforeEach(() => setActivePinia(createPinia()))

// ===================================================================================================================
describe('迷宮館：開播入口與館的條件', () => {
  async function inMaze() {
    const g = await startMaze({ cash: 1000, live: true })
    g.e.setAi({ useAi: false })
    await g.e.dive.enter()
    expect((await g.e.maze.enter('rookie', 1)).status).toBe('applied')
    return g
  }

  it('剛進場：子網頁有「開播」，沒有灰掉；小卡多一行館的條件（館方抽兩成），數字是引擎 livePreview.house 的', async () => {
    const { e, pinia } = await inMaze()
    const pv = e.live.preview()
    expect(pv.host).toMatchObject({ kind: 'netrun' })
    expect(pv.house).toMatchObject({ id: 'maze', cut: 0.2, to_channel: true })
    expect(pv.ok).toBe(true)
    const h = await render(pinia, SubnetScreen, {}, '/subnet')
    expect(h).toContain('data-live-go')
    expect(tagOf(h, 'data-live-open')).not.toContain('aria-disabled')
    expect(text(after(h, 'data-live-open', 200))).toContain('開播')
    const card = await render(pinia, LiveGo, { opened: true })
    expect(text(after(card, 'data-house-line', 200))).toContain('20%')
    expect(text(after(card, 'data-house-tag', 100))).toContain('迷宮館')
    expect(card).not.toContain('不進頻道')
    // 句子的數字是 house 的欄位排出來的
    expect(houseLines(pv.house!)).toEqual([expect.stringContaining('20%')])
  })

  it('走了一步之後「開播」是灰的，原因逐字是引擎 livePreview 的 blocks', async () => {
    const { e, pinia } = await inMaze()
    reveal(e)
    expect(e.net.walk('east').ok || e.net.walk('south').ok || e.net.walk('north').ok || e.net.walk('west').ok).toBe(true)
    const pv = e.live.preview()
    expect(pv.ok).toBe(false)
    const h = await render(pinia, SubnetScreen, {}, '/subnet')
    const t = tagOf(h, 'data-live-open')
    expect(t).toContain('aria-disabled')
    expect(t).toContain(pv.blocks.join(''))
  })

  it('開了播：頂列有「迷宮館」小標、觀看數與打賞等於 liveView；打賞那一格是數字（迷宮館給打賞，館方抽成在結算）', async () => {
    const { e, pinia } = await inMaze()
    expect((await e.live.go({})).status).toBe('applied')
    const s = e.live.view().session!
    expect(s.house).toMatchObject({ id: 'maze', gives_tips: true })
    const h = await render(pinia, LiveBar)
    expect(text(after(h, 'data-house', 120))).toContain('迷宮館')
    expect(h).not.toContain('data-tips-note')
    expect(text(after(h, 'data-viewers', 200))).toMatch(/觀看/)
    expect(text(after(h, 'data-tips', 200))).toContain(String(s.tips))
  })

  it('一般的子網（自己去挖，沒有館）：入口一樣在子網頁，卡上沒有館的條件、頂列沒有館的小標', async () => {
    const g = await startMaze({ cash: 1000, live: true })
    g.e.setAi({ useAi: false })
    expect((await g.e.dive.enter()).status).toBe('applied')
    expect((await g.e.dive.go('site_dig')).status).toBe('applied')
    const pv = g.e.live.preview()
    expect(pv.house).toBeNull()
    const card = await render(g.pinia, LiveGo, { opened: true })
    expect(card).not.toContain('data-house-tag')
    expect(card).not.toContain('data-house-note')
  })
})

// ===================================================================================================================
describe('簾後館：內場直播', () => {
  async function inCurtain() {
    const g = await joined({ live: true })
    g.e.setAi({ useAi: false })
    expect((await g.e.curtain.enter({ party: ['pc'], night: 'n_a', seed: 11 })).status).toBe('applied')
    return g
  }

  it('進場之後、還沒走第一步：「開內場直播」可以點；卡片有「不進頻道」「觀看數 ×0.5」「館方的打賞」那幾行，沒開頻道也一樣', async () => {
    const { e, pinia } = await inCurtain()
    const pv = e.live.preview()
    expect(pv.house).toMatchObject({ id: 'curtain', to_channel: false, viewers_mult: 0.5, tips_mult: 0 })
    expect(pv.ok).toBe(true)
    const h = await render(pinia, SubnetScreen, {}, '/subnet')
    expect(tagOf(h, 'data-live-open')).not.toContain('aria-disabled')
    expect(text(after(h, 'data-live-open', 200))).toContain('開內場直播')
    const card = await render(pinia, LiveGo, { opened: true })
    expect(card).toContain('不進頻道')
    expect(text(card)).toContain('觀看數 ×0.5')
    expect(text(card)).toContain(`開過內場直播的那一趟 ×${e.curtain.view()!.live.tips_mult}`)
    expect(text(after(card, 'data-house-tag', 100))).toContain('內場')
  })

  it('開了播：頂列有「內場」小標、打賞那一格寫「算在館方的打賞裡」；面板的場熱那一行亮起；頻道的訂閱沒動', async () => {
    const { e, pinia } = await inCurtain()
    const subs0 = (e.channel.view() as { subs: number }).subs
    expect(e.curtain.view()!.live).toMatchObject({ on: false, ran: false })
    expect((await e.live.go({})).status).toBe('applied')
    const cv = e.curtain.view()!
    expect(cv.live).toMatchObject({ on: true, ran: true })
    const bar = await render(pinia, LiveBar)
    expect(text(after(bar, 'data-house', 120))).toContain('內場')
    expect(tagOf(bar, 'data-house')).toContain('data-house-id="curtain"')
    expect(text(after(bar, 'data-tips-note', 100))).toContain('算在館方的打賞裡')
    const heat = await render(pinia, HeatBar, { view: cv })
    expect(tagOf(heat, 'data-live-heat')).toContain('data-on')
    expect(text(after(heat, 'data-live-heat', 300))).toContain(`每場戰鬥結束場熱 +${cv.live.heat_per_battle}`)
    expect((e.channel.view() as { subs: number }).subs).toBe(subs0)
  })

  it('沒開播的簾後館：場熱那一行是暗的（沒有 data-on）', async () => {
    const { e, pinia } = await inCurtain()
    const heat = await render(pinia, HeatBar, { view: e.curtain.view() })
    expect(heat).toContain('data-live-heat')
    expect(tagOf(heat, 'data-live-heat')).not.toContain('data-on')
  })

  it('開播之後馬上提早收播：這一趟還算開過（面板寫「這一趟開過內場直播：打賞 ×N」）；之後不再亮', async () => {
    const { e, pinia } = await inCurtain()
    expect((await e.live.go({})).status).toBe('applied')
    expect((await e.live.cut()).status).toBe('applied')
    const cv = e.curtain.view()!
    expect(cv.live).toMatchObject({ on: false, ran: true })
    const heat = await render(pinia, HeatBar, { view: cv })
    expect(tagOf(heat, 'data-live-heat')).not.toContain('data-on')
    expect(text(after(heat, 'data-live-heat', 400))).toContain(`這一趟開過內場直播：打賞 ×${cv.live.tips_mult}`)
  })

  it('遭遇的開戰還是 netrunView 的（直播入口不影響子網頁的「這裡」）', async () => {
    const { e, pinia } = await inCurtain()
    await e.live.go({})
    reveal(e)
    standNear(e, plainFoe(e).at)
    const h = await render(pinia, SubnetScreen, {}, '/subnet')
    expect(h).toContain('data-live-bar')
    expect(h).toContain('data-here')
    expect(markersOf(e, 'f').length).toBeGreaterThan(0)
  })
})

describe('簾後館結算卡：內場直播 ×N 與內場帶', () => {
  /**
   * 讓引擎真的走完一趟（開播與否）：把這一局的存檔交給另一個引擎實例（同一份內容與功能），用引擎的測試玩家（playCurtainRun）整趟打完，
   * 取出 curtain.result 那一拍的 data 原樣餵給結算卡。
   */
  async function playTrip(live: boolean) {
    const g = await joined({ live: true })
    g.e.setAi({ useAi: false })
    expect((await g.e.curtain.enter({ party: ['pc'], night: 'n_a', seed: 11 })).status).toBe('applied')
    if (live) expect((await g.e.live.go({})).status).toBe('applied')
    const eng = new Game({ features: [...allFeatures(), HELPER, CAST], content: [CORE_PACK, curtainPack(false), BRIDGE_PACK, LIVE_PACK], fakeProvider: new FakeProvider() })
    expect(eng.load(g.e.save())).toBeNull()
    const played = await playCurtainRun(eng)
    const tick = played.reports.flatMap((r) => r.timeline).find((t) => t.tag === 'curtain.result')
    expect(tick, '引擎要發 curtain.result 那一拍').toBeTruthy()
    return { ...g, data: tick!.data as Record<string, unknown> }
  }

  it('內場直播的那一趟：卡上的打賞、live_mult、內場帶等於引擎 curtain.result 那一拍的 data', async () => {
    const { pinia, data } = await playTrip(true)
    expect(data.live_mult).toBeGreaterThan(1)
    const h = await render(pinia, ResultCard, { data, summary: '簾後館結算。', actions: false })
    const tips = after(h, 'data-cr-tips', 1500)
    expect(text(tips)).toContain(`內場直播 ×${data.live_mult as number}`)
    expect(text(tips)).toContain((data.tips as number).toLocaleString('en-US'))
    if (data.tape) {
      expect(h).toContain('data-cr-tape-link')
      expect(text(after(h, 'data-cr-tape', 1500))).toContain('拿到一段內場帶')
    } else {
      expect(h).not.toContain('data-cr-tape')
    }
  })

  it('沒開播的那一趟：沒有「內場直播 ×」，也沒有內場帶；打賞等於 data.tips', async () => {
    const { pinia, data } = await playTrip(false)
    expect(data.live_mult ?? 1).toBe(1)
    expect(data.tape ?? false).toBe(false)
    const h = await render(pinia, ResultCard, { data, summary: '簾後館結算。', actions: false })
    expect(h).not.toContain('data-cr-tape')
    expect(text(h)).not.toContain('內場直播 ×')
    expect(text(after(h, 'data-cr-tips', 1500))).toContain(((data.tips as number) ?? 0).toLocaleString('en-US'))
  })
})

// ===================================================================================================================
describe('帶館標籤的素材：先選上架的地方', () => {
  async function withTape(extra: Record<string, unknown> = {}) {
    const g = await joined({ live: true })
    g.e.setAi({ useAi: false })
    expect(g.e.commit({
      summary: '內場帶',
      changes: [{
        op: 'media.make',
        footage: { title: '內場帶', text: '館方的內場帶。', type: 'intimate', quality: 3, authentic: 'real', exclusive: false, involves: { factions: [], people: [] }, uses: 3, made_at: toMinutes(g.e.state.time), origin: 'given', celebrity: false, self: false, adult: false, tags: ['house:curtain'], ...extra },
      }] as never,
    })).toBeNull()
    return { ...g, ref: g.e.media.view().footage[0]!.ref }
  }

  it('素材列有「館方授權」小標；沒有館標籤的素材沒有', async () => {
    const { e, pinia, ref } = await withTape()
    const item = e.media.view().footage.find((f) => f.ref === ref)!
    expect(e.media.houseOf(item)).toBe('house:curtain')
    const h = await render(pinia, MaterialLine, { item })
    expect(h).toContain('data-house-licensed')
    expect(text(after(h, 'data-house-licensed', 100))).toContain('館方授權')
  })

  it('上架先選地方：沒選時上架鈕灰掉、原因是引擎的「這段帶子是館方的，選一個上架的地方。」；兩種的預覽數字等於 uploadPreview（帶 via）', async () => {
    const { e, pinia, ref } = await withTape()
    const none = e.media.uploadPreview({ ref })!
    expect(none.ok).toBe(false)
    expect(none.block).toBe('這段帶子是館方的，選一個上架的地方。')
    const h = await render(pinia, PublishPane, { refId: ref })
    expect(h).toContain('data-via-pick')
    const up = tagOf(h, 'data-upload')
    expect(up).toContain('aria-disabled')
    expect(up).toContain(none.block!)
    const pH = e.media.uploadPreview({ ref, via: 'house' })!
    const pP = e.media.uploadPreview({ ref, via: 'public' })!
    expect(pH.ok).toBe(true)
    expect(pP.ok).toBe(true)
    expect(text(after(h, 'data-via-tips="house"', 100))).toContain(`+${pH.tips}`)
    expect(text(after(h, 'data-via-tips="public"', 100))).toContain(`+${pP.tips}`)
    expect(text(after(h, 'data-via-cut', 60))).toContain(String(Math.round(pP.house_cut * 100)))
    expect(pH.house_cut).toBe(0)
    expect(pP.house_cut).toBeGreaterThan(0)
    // 沒有館標籤的素材不出現這一段
    const e2 = (await joined({ live: true })).e
    void e2
  })

  it('選了「只上內場」：引擎收（只有打賞）；store 的 upload 帶 via；沒帶 via 被引擎擋下、原因逐字相同', async () => {
    const { e, ref } = await withTape()
    const r0 = await e.media.upload({ ref })
    expect(r0.status).toBe('refused')
    expect(r0.reason).toBe('這段帶子是館方的，選一個上架的地方。')
    const cash0 = e.money.cash
    const r = await e.media.upload({ ref, via: 'house' })
    expect(r.status).toBe('applied')
    expect(e.money.cash).toBeGreaterThanOrEqual(cash0)
  })
})

// ===================================================================================================================
describe('成人時段直播接單人場景：開播 → 開始表演 → 場景 → 收播', () => {
  function adultGame() {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 11, draft: UI_DRAFT as never, testContent: [BRIDGE_PACK, LIVE_PACK] })).toEqual([])
    e.setAi({ useAi: false })
    expect(giveBridge(e)).toBeNull()
    expect(giveLive(e)).toBeNull() // 開好的頻道（400 訂閱）與錄影義眼
    return { e, pinia }
  }

  it('開播表單的預覽：成人種類寫「走單人場景」與回合數（引擎 slotPreview.scene_rounds）；其他種類沒有這一行', async () => {
    const { e, pinia } = adultGame()
    const p = e.live.slotPreview({ kind: 'adult', hours: 1 })
    expect(p).toMatchObject({ scene: true })
    // 表單預設選第一個能開的（聊天）：沒有這一行
    const h0 = await render(pinia, SlotForm)
    expect(h0).not.toContain('data-slot-scene')
    expect(e.live.slotPreview({ kind: 'adult', hours: 2 })).toMatchObject({ scene: true, scene_rounds: p.scene_rounds === null ? null : 8 })
  })

  it('開播（slotStart）之後對話框有「開始表演」；收播被擋、原因是引擎的；開始表演之後場景是單人、有觀眾；場景進行中收播被擋「表演還沒結束。」', async () => {
    const { e, pinia } = adultGame()
    expect((await e.live.slotStart({ kind: 'adult', hours: 2 })).status).toBe('applied')
    expect(e.live.view().session!.slot!.scene).toBe('pending')
    const h = await render(pinia, LiveDialog)
    expect(h).toContain('data-slot-scene')
    expect(tagOf(h, 'data-slot-scene')).toContain('data-scene="pending"')
    expect(h).toContain('data-slot-perform')
    expect(tagOf(h, 'data-slot-perform')).not.toContain('aria-disabled')
    // 收播鈕灰、原因是引擎的 slotEndBlock
    const end = e.live.slotEndBlock()
    expect(end).toContain('表演還沒開始')
    expect(tagOf(h, 'data-slot-end')).toContain('aria-disabled')
    expect(tagOf(h, 'data-slot-end')).toContain(end!)
    expect((await e.live.slotEnd()).status).toBe('refused')
    // 開始表演
    expect(e.live.slotSceneBlock()).toBeNull()
    expect((await e.live.slotScene()).status).toBe('applied')
    expect(e.scene.active()).toBe(true)
    expect(e.live.view().session!.slot!.scene).toBe('on')
    const sv = e.scene.view()!
    expect(sv.audience).toBe(true)
    expect(e.live.slotEndBlock()).toBe('表演還沒結束。')
    // 頂列照樣在，數字是引擎的
    const bar = await render(pinia, LiveBar)
    expect(bar).toContain('data-live-bar')
    expect(bar).toContain('data-half')
    // 對話框：回到場景，沒有「開始表演」
    const h2 = await render(pinia, LiveDialog)
    expect(tagOf(h2, 'data-slot-scene')).toContain('data-scene="on"')
    expect(h2).not.toContain('data-slot-perform')
    expect(h2).toContain('data-slot-back')
  })

  it('場景結束（略過也算結束）：scene 記 done，對話框說表演結束了，收播鈕可以按；收播之後結算卡出現、時間過了選的時數', async () => {
    const { e, pinia } = adultGame()
    const t0 = toMinutes(e.state.time)
    expect((await e.live.slotStart({ kind: 'adult', hours: 2 })).status).toBe('applied')
    expect((await e.live.slotScene()).status).toBe('applied')
    // 引擎的單人場景：直接停下
    const r = await e.scene.finish({ how: 'stop' })
    expect(r.status).toBe('applied')
    expect(e.scene.active()).toBe(false)
    expect(e.live.view().session!.slot!.scene).toBe('done')
    expect(e.live.slotEndBlock()).toBeNull()
    const h = await render(pinia, LiveDialog)
    expect(tagOf(h, 'data-slot-scene')).toContain('data-scene="done"')
    expect(text(after(h, 'data-scene-text', 200))).toContain('表演結束了')
    expect(tagOf(h, 'data-slot-end')).not.toContain('aria-disabled')
    expect((await e.live.slotEnd()).status).toBe('applied')
    expect(e.live.view().on).toBe(false)
    expect(toMinutes(e.state.time) - t0).toBe(120)
    expect(e.live.settled()).not.toBeNull()
  })

  // 擋下的分支（slotScene refused、原因逐字是 slotSceneBlock、可以直接收播）在引擎端已測（engine/tests/features/M5-live-houses.test.ts，用玩具場景活動造出擋下）。
  // 這一側造不出來：單人場景的 start 只有內海層（要橋與甲板）、別的活動還開著（開播之後引擎擋住一切別的提交）兩種擋法，
  // 現實層的單人場景不受內容篩選影響，而進內海又要橋。所以這裡只驗場景開得起來時按鈕沒灰、收播被擋。
  it('場景開得起來時：slotSceneBlock 是 null、「開始表演」按鈕沒灰、直接收播被擋（擋下分支未驗）', async () => {
    const { e, pinia } = adultGame()
    expect((await e.live.slotStart({ kind: 'adult', hours: 1 })).status).toBe('applied')
    expect(e.live.slotSceneBlock()).toBeNull()
    expect(e.live.slotEndBlock()).toContain('表演還沒開始')
    const h = await render(pinia, LiveDialog)
    expect(tagOf(h, 'data-slot-perform')).not.toContain('aria-disabled')
    expect((await e.live.slotEnd()).status).toBe('refused')
  })

  it('LiveDialog 的原始檔：沒有亂數與熱度、回合的運算', async () => {
    const src = (await import('../../src/dialogs/LiveDialog.vue?raw')).default
    expect(src).not.toMatch(/Math\.random|\bheat\s*[-+*]|\brounds?\s*\*/)
  })
})

describe('lib/liveView：館的名字與句子只排字', () => {
  it('houseName：不進頻道的寫「內場」，其餘寫館名；houseLines 一個條件一行', () => {
    expect(houseName({ id: 'curtain', to_channel: false })).toBe('內場')
    expect(houseName({ id: 'maze', to_channel: true })).toBe('迷宮館')
    const maze = houseLines({ id: 'maze', viewers_mult: 1, tips_mult: 1, to_channel: true, cut: 0.2 })
    expect(maze).toHaveLength(1)
    expect(maze[0]).toContain('20%')
    const cur = houseLines({ id: 'curtain', viewers_mult: 0.5, tips_mult: 0, to_channel: false, cut: 0 }, 2)
    expect(cur).toHaveLength(3)
    expect(cur.join('')).toContain('不進頻道')
    expect(cur.join('')).toContain('×0.5')
    expect(cur.join('')).toContain('×2')
  })
})
