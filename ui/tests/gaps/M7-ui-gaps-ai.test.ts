// 驗收測試：dev/work/M7-ui-gaps.md 的 A 組第一段（B3 AI 接線的六項畫面）。
// 引擎用真的（allFeatures、正式世界內容）；AI 服務商是假的（自動模式：每一欄一份合格的回應）；畫面用 Vue 的伺服器端渲染看 HTML，「按按鈕」就是呼叫 store 的動作。
// 最高準則：AI 交的字原樣顯示，介面不審核。

import { describe, expect, it, vi } from 'vitest'
import { AUTO_TEXT, FakeProvider } from '@engine/src'
import type { Feature } from '@engine/src'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'
import { PACK } from '../commission/fixtures'
import { mountHeadless } from '../helpers/headlessMount'
import { DRAFT, has, render, shopAt, startGame, text, wait, where } from '../helpers/gapsWorld'
import { defeatStory } from '../../src/lib/afterBattleView'
import { addRow, rowKey, toCart } from '../../src/lib/lifeView'
import ShopDialog from '../../src/dialogs/ShopDialog.vue'
import RelationsDialog from '../../src/dialogs/RelationsDialog.vue'
import TalkDialog from '../../src/dialogs/TalkDialog.vue'
import TakePanel from '../../src/components/commission/TakePanel.vue'
import CommissionScreen from '../../src/screens/CommissionScreen.vue'
import EventBody from '../../src/components/EventBody.vue'
import MoreTextBar from '../../src/components/MoreTextBar.vue'
import takeSrc from '../../src/components/commission/TakePanel.vue?raw'
import shopSrc from '../../src/dialogs/ShopDialog.vue?raw'
import talkSrc from '../../src/dialogs/TalkDialog.vue?raw'
import logSrc from '../../src/components/LogView.vue?raw'
import moreSrc from '../../src/components/MoreTextBar.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const code = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
const FIXER = 'fx_alian'
/** 一個替身功能：leaf 的 ui.legacy 報告（e.commit）一出現就開一件內嵌的事件（事件的開頭由 AI 改寫的散文槽） */
async function eventGame(useAi: boolean) {
  const stub: Feature = {
    id: 'ui_gap_event_stub',
    install(k) {
      k.hooks.on('report.after', 'ui_gap_event_stub', ({ report }) => (report.action === 'ui.legacy' && !report.args ? [{
        kind: 'event', action: 'stub.launch', location: { ...report.location }, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '事件。' },
        launch: [{ kind: 'event', setup: { inline: { id: 'ui_gap_ev', version: 'default', text: '模板的開頭。', stages: [{ text: '第一段。', options: [{ id: 'a', text: '好', end: true }] }] } }, origin: { by: 'stub' } }],
      }] : undefined))
    },
  }
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testFeatures: [stub], testProvider: new FakeProvider() })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.setAi(useAi ? { useAi: true } : { useAi: false })
  return { e, pinia }
}

describe('1 委託簡報：readForm(commission_gen)，接案帶 gen', () => {
  it('AI 開著：store 的 gen 回 AI 寫的標題、簡報、每階段一句；accept 帶 gen 之後，手上的委託換成這些字，stage_lines 有', async () => {
    const { e } = startGame({ ai: { useAi: true } })
    const offer = e.fixer.board(FIXER).offers[0]!
    const r = await e.fixer.gen({ id: offer.id, fixer: FIXER })
    expect(r.source).toBe('ai')
    const v = r.value as { title: string; brief: string; stages: Array<{ name: string; line: string }> }
    expect(v.title).toBe(AUTO_TEXT)
    const res = await e.fixer.accept({ id: offer.id, fixer: FIXER }, 'cash', r.value)
    expect(res.status).toBe('applied')
    const job = e.fixer.jobs()[0]!
    expect(job.title).toBe(v.title)
    expect(job.brief).toBe(v.brief)
    expect(job.stage_lines).toEqual(v.stages.map((s) => s.line))
    expect(job.commission.stages.map((s) => s.name)).toEqual(v.stages.map((s) => s.name))
  })
  it('AI 關著：value 是 null（fallback），不帶 gen 照模板接；job 沒有 stage_lines', async () => {
    const { e } = startGame()
    const offer = e.fixer.board(FIXER).offers[0]!
    const r = await e.fixer.gen({ id: offer.id, fixer: FIXER })
    expect(r).toMatchObject({ value: null, source: 'fallback' })
    expect((await e.fixer.accept({ id: offer.id, fixer: FIXER }, 'cash', r.value)).status).toBe('applied')
    const job = e.fixer.jobs()[0]!
    expect(job.title).toBe(offer.offer.title)
    expect(job.stage_lines).toBeUndefined()
  })
  it('TakePanel 掛載：簡報打開就問一次引擎（每件委託一次），按接案把值帶過去；原始碼沒有自己驗 gen', async () => {
    const { e, pinia } = startGame({ ai: { useAi: true } })
    const spy = vi.spyOn(e.fixer, 'gen')
    const h = mountHeadless(TakePanel, { fixerId: FIXER }, [pinia])
    await wait(80)
    expect(h.errors).toEqual([])
    expect(spy).toHaveBeenCalledTimes(1)
    const b = h.setup()
    expect((b.gen as { title: string }).title).toBe(AUTO_TEXT)
    await b.accept()
    await wait(50)
    expect(e.fixer.jobs()[0]!.title).toBe(AUTO_TEXT)
    h.unmount()
    const src = code(takeSrc)
    expect(src).toMatch(/e\.fixer\.askGen\(/)
    expect(src).toMatch(/gen\.value \?\? undefined/)
  })
  it('長局第二輪 B8：關掉中間人的店再打開，同一件委託不重問、簡報是同一份；讀檔之後才重來', async () => {
    const { e, pinia } = startGame({ ai: { useAi: true } })
    const spy = vi.spyOn(e.fixer, 'gen')
    const h = mountHeadless(TakePanel, { fixerId: FIXER }, [pinia])
    await wait(80)
    expect(spy).toHaveBeenCalledTimes(1)
    const first = JSON.stringify(h.setup().gen)
    h.unmount()
    const again = mountHeadless(TakePanel, { fixerId: FIXER }, [pinia])
    await wait(80)
    expect(again.errors).toEqual([])
    expect(spy).toHaveBeenCalledTimes(1)
    expect(JSON.stringify(again.setup().gen)).toBe(first)
    again.unmount()
    e.loadSeq++
    const loaded = mountHeadless(TakePanel, { fixerId: FIXER }, [pinia])
    await wait(80)
    expect(spy).toHaveBeenCalledTimes(2)
    loaded.unmount()
  })
  it('委託頁：job.stage_lines 有才顯示（每一段的名字加一句）；沒有就不畫這一塊', async () => {
    const ai = startGame({ ai: { useAi: true } })
    const offer = ai.e.fixer.board(FIXER).offers[0]!
    const r = await ai.e.fixer.gen({ id: offer.id, fixer: FIXER })
    await ai.e.fixer.accept({ id: offer.id, fixer: FIXER }, 'cash', r.value)
    const id = ai.e.fixer.jobs()[0]!.id
    const html = await renderTab(ai.pinia, id)
    expect(has(html, 'data-stage-lines')).toBe(true)
    expect(text(html)).toContain(AUTO_TEXT)
    const off = startGame()
    const o2 = off.e.fixer.board(FIXER).offers[0]!
    await off.e.fixer.accept({ id: o2.id, fixer: FIXER }, 'cash')
    const html2 = await renderTab(off.pinia, off.e.fixer.jobs()[0]!.id)
    expect(has(html2, 'data-stage-lines')).toBe(false)
  })
  it('接案那一份報告的正文（中間人的開場）：有就原樣顯示在委託頁，沒有是 null', async () => {
    const { e, pinia } = startGame({ ai: { useAi: true } })
    const offer = e.fixer.board(FIXER).offers[0]!
    await e.fixer.accept({ id: offer.id, fixer: FIXER }, 'cash')
    await wait(50)
    const job = e.fixer.jobs()[0]!
    const rep = e.state.reports.find((r) => r.action === 'fixer.accept')!
    expect(e.fixer.pitch(job.id)).toBe(rep.narration?.text ?? null)
    if (rep.narration?.text) expect(text(await renderTab(pinia, job.id))).toContain(rep.narration.text)
  })
})
async function renderTab(pinia: ReturnType<typeof startGame>['pinia'], job: string): Promise<string> {
  const { createMemoryHistory, createRouter } = await import('vue-router')
  const { createSSRApp } = await import('vue')
  const { renderToString } = await import('vue/server-renderer')
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push(`/commission?job=${job}&tab=take`)
  await r.isReady()
  const app = createSSRApp(CommissionScreen)
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}

describe('2 進店：fillForms(flavor_shop)、顯示今天的優惠、購物車 deal 列', () => {
  const SHOP = shopAt(where('gun_shop'))
  it('進店的畫面請外殼背景填一次；填好之後 shopView().deals 有東西，ShopDialog 的優惠區畫它（價錢、剩幾份）', async () => {
    const { e, pinia } = startGame({ ai: { useAi: true } })
    expect(e.trade.view(SHOP)!.deals).toEqual([])
    await e.trade.fillDeals(SHOP)
    const deals = e.trade.view(SHOP)!.deals
    expect(deals.length).toBeGreaterThan(0)
    const html = await render(pinia, ShopDialog, { shopId: SHOP })
    expect(has(html, 'data-deals')).toBe(true)
    for (const d of deals) { expect(html).toContain(`data-deal="${d.item}"`); expect(text(html)).toContain(`剩 ${d.left}`) }
  })
  it('AI 關著：沒有優惠（空的）、優惠區不畫、不發請求', async () => {
    const { e, pinia } = startGame()
    await e.trade.fillDeals(SHOP)
    expect(e.trade.view(SHOP)!.deals).toEqual([])
    expect(has(await render(pinia, ShopDialog, { shopId: SHOP }), 'data-deals')).toBe(false)
  })
  it('ShopDialog 掛載就請填一次（不等它）', async () => {
    const { e, pinia } = startGame({ ai: { useAi: true } })
    const spy = vi.spyOn(e.trade, 'fillDeals')
    const h = mountHeadless(ShopDialog, { entryId: 1, shopId: SHOP }, [pinia])
    await wait(40)
    expect(spy).toHaveBeenCalledWith(SHOP)
    h.unmount()
    expect(code(shopSrc)).toMatch(/fillDeals/)
  })
  it('購物車：買優惠是 deal: true 的另一列；toCart 帶 deal；引擎的 planCheckout 認得，價錢是優惠價；結帳之後優惠賣掉了（left 0）', async () => {
    const { e } = startGame({ ai: { useAi: true } })
    await e.trade.fillDeals(SHOP)
    const d = e.trade.view(SHOP)!.deals[0]!
    let rows = addRow([], 'buy', d.item)
    rows = addRow(rows, 'buy', d.item, 1, undefined, true)
    expect(rows.map(rowKey)).toEqual([`buy:${d.item}:`, `buy:${d.item}::deal`])
    const cart = toCart(rows, 'cash')
    expect(cart.buy).toEqual([{ item: d.item, qty: 1 }, { item: d.item, qty: 1, deal: true }])
    const plan = e.trade.plan(SHOP, toCart(rows.filter((r) => r.deal), 'cash'))
    expect(plan.buy[0]).toMatchObject({ deal: true, unit: d.price })
    e.ledger([{ op: 'cash', delta: 100000 }] as never)
    const done = await e.trade.checkout(SHOP, toCart(rows.filter((r) => r.deal), 'cash'))
    expect(done.reports.length).toBeGreaterThan(0)
    expect(e.trade.view(SHOP)!.deals.find((x) => x.item === d.item)!.left).toBe(0)
  })
})

describe('3 「請他幫一個大忙」：readForm(npc_act) 列做法，選一個用 dealInput 送出', () => {
  // 小麥是蜂巢出身的名冊成員，開局就在名冊上；站位用替身放在主角同一格
  const HOST = 'npc_xiaomai'
  async function withXiaomai(o: { ai?: boolean } = {}) {
    return startGame({ ai: { useAi: o.ai !== false }, near: [HOST] })
  }
  it('askBigOptions：AI 開著回 AI 的做法（2～5 列，每列基本功、難度、成功與失敗的結果）；AI 關著回引擎的三條退路', async () => {
    const on = await withXiaomai()
    const r = await on.e.people.askBigOptions(HOST, '借我一台車')
    expect(r.source).toBe('ai')
    const v = r.value as { attitude: string; options: Array<Record<string, unknown>> }
    expect(v.options.length).toBeGreaterThanOrEqual(2)
    expect(v.options[0]).toMatchObject({ skill: expect.any(Array), dc: expect.any(Number), success: expect.any(Array), fail: expect.any(Array) })
    const off = await withXiaomai({ ai: false })
    const r2 = await off.e.people.askBigOptions(HOST)
    expect(r2.source).toBe('fallback')
    expect((r2.value as { options: unknown[] }).options).toHaveLength(3)
  })
  it('askBig：把選的那一列交給引擎（dealInput），主動行動先擲骰；報告的 args 帶 deal 與基本功', async () => {
    const { e } = await withXiaomai()
    const r = await e.people.askBigOptions(HOST)
    const row = (r.value as { options: Array<Record<string, unknown>> }).options[0]!
    const out = await e.people.askBig(HOST, row)
    expect(out.reason ?? out.status).toBe('applied')
    const rep = e.state.reports.filter((x) => x.args?.kind === 'npc_ask_big').at(-1)!
    expect(rep.args).toMatchObject({ target: HOST, deal: row, skill: (row.skill as string[])[0] })
  })
  it('TalkDialog 的「請他幫一個大忙」那一列是「談做法」：開一個做法的面板；原始碼的目標那一句是玩家寫的、原樣送出', () => {
    const src = code(talkSrc)
    expect(src).toMatch(/npc_ask_big/)
    expect(src).toMatch(/askBigOptions\(props\.npcId, bigGoal\.value\.trim\(\)\)/)
    expect(talkSrc).toContain('談做法')
  })
  it('做法面板掛載：打開之後有做法列（每列有「照這個做」），也可以直接開口', async () => {
    const { e, pinia } = await withXiaomai()
    const h = mountHeadless(TalkDialog, { entryId: 1, npcId: HOST }, [pinia])
    const b = h.setup()
    b.openBig()
    expect(b.big).toBeNull()
    await b.askBig()
    await wait(60)
    expect((b.big as { options: unknown[] }).options.length).toBeGreaterThanOrEqual(2)
    expect(h.errors).toEqual([])
    h.unmount()
    void e
  })
})

describe('4 事件、戰敗、接案的正文：有 narration.text 顯示正文，沒有顯示摘要', () => {
  it('defeatStory：有 narration.text 用它（原樣），沒有用 outcome.summary', () => {
    const rep = (o: Record<string, unknown>) => ({ id: 'r1', action: 'defeat.pending', retracted: false, outcome: { result: 'defeat', summary: '模板的字' }, ...o }) as never
    expect(defeatStory([rep({ narration: { text: 'AI 寫的\n第二段', results: ['x'] } })])).toBe('AI 寫的\n第二段')
    expect(defeatStory([rep({})])).toBe('模板的字')
  })
  it('event.openText：事件剛開（第一段）而且 event.open 那一份有 AI 寫的正文就回它，EventBody 顯示它；AI 關著回 null、顯示模板的字', async () => {
    for (const useAi of [true, false]) {
      const { e, pinia } = await eventGame(useAi)
      expect(e.event.openText()).toBeNull()
      expect(e.commit({ summary: '開事件', changes: [] })).toBeNull()
      await wait(80)
      const v = e.event.view()!
      expect(v.text).toBe('模板的開頭。\n第一段。')
      const open = e.state.reports.filter((x) => x.action === 'event.open').at(-1)!
      if (useAi) {
        expect(open.narration?.text).toBeTruthy()
        expect(e.event.openText()).toBe(open.narration!.text)
      } else expect(e.event.openText()).toBeNull()
      const html = await render(pinia, EventBody)
      expect(has(html, 'data-text')).toBe(true)
      expect(text(html)).toContain(useAi ? open.narration!.text! : '模板的開頭。')
    }
  })
  it('原始碼：EventBody 的正文是 openText ?? 引擎的 text', async () => {
    expect(code((await import('../../src/components/EventBody.vue?raw')).default)).toMatch(/e\.event\.openText\(\) \?\? view\.value\?\.text/)
  })
})

describe('5 續寫、重寫按鈕', () => {
  it('moreText：有正文才有按鈕；續寫把新的一段接在後面；重寫沒寫意圖，引擎說原因，介面原樣顯示', async () => {
    const { e, pinia } = startGame({ ai: { useAi: true, narrate: true } })
    const out = await e.act({ kind: 'free', text: '我四處看看' })
    await wait(80)
    const rep = out.reports.find((r) => r.kind === 'action' || r.action) ?? out.reports[0]!
    const id = rep.id
    const before = e.textOf(id)
    expect(before === null || typeof before === 'string').toBe(true)
    if (before) {
      const more = await e.moreText(id, { mode: 'continue' })
      expect(more.status).toBe('applied')
      expect(e.textOf(id)!.startsWith(before)).toBe(true)
      expect(e.textOf(id)!.length).toBeGreaterThan(before.length)
      const bad = await e.moreText(id, { mode: 'rewrite' })
      expect(bad).toMatchObject({ status: 'refused', reason: '重寫要寫一句想怎麼改。' })
      expect(has(await render(pinia, MoreTextBar, { reportId: id }), 'data-more-text')).toBe(true)
    }
    expect(await e.moreText('r_none', { mode: 'continue' })).toMatchObject({ status: 'refused' })
  })
  it('AI 關著：moreText 回 skipped（不發請求），沒有正文的紀錄不畫按鈕', async () => {
    const { e, pinia } = startGame()
    const out = await e.act({ kind: 'free', text: '我四處看看' })
    const id = out.reports[0]!.id
    expect(e.textOf(id)).toBeNull()
    expect(has(await render(pinia, MoreTextBar, { reportId: id }), 'data-more-text')).toBe(false)
  })
  it('原始碼：LogView 在主畫面（illustrate）每一則放 MoreTextBar；意圖原樣送出、不篩選、不改寫', () => {
    expect(code(logSrc)).toMatch(/<div v-if="canIllustrate\(e\)" class="tools"[^>]*>[\s\S]*<MoreTextBar/)
    const src = code(moreSrc)
    expect(src).toMatch(/direction: direction\.value/)
    expect(src).not.toMatch(/replace\(|filter\(|toLowerCase|banned|forbid|blocklist/i)
  })
})

describe('6 NPC 資料頁：actor.ext.flavor 與 npc_news.text', () => {
  it('flavor 讀 actor.ext.flavor（有的欄位才列，空字串不列）；沒有是 null；newsText 讀 npc_news.text', async () => {
    const { e, pinia } = startGame()
    expect(e.people.flavor('npc_xiaomai')).toBeNull()
    expect(e.people.newsText('npc_xiaomai')).toBeNull()
    e.ledger([
      { op: 'actor.ext', id: 'npc_xiaomai', key: 'flavor', value: { appearance: '左耳掛著三個環', personality: '嘴很快', background: '', job: '信差', quirk: '', hook: '欠人一封信' } },
      { op: 'actor.ext', id: 'npc_xiaomai', key: 'npc_news', value: { text: '她最近換了新的路線。', upto: { day: 1, hour: 0, minute: 0 } } },
    ] as never)
    expect(e.people.flavor('npc_xiaomai')).toEqual([
      { key: 'appearance', label: '外觀', text: '左耳掛著三個環' }, { key: 'personality', label: '性格', text: '嘴很快' },
      { key: 'job', label: '職業', text: '信差' }, { key: 'hook', label: '鉤子', text: '欠人一封信' },
    ])
    expect(e.people.newsText('npc_xiaomai')).toBe('她最近換了新的路線。')
    const talk = await render(pinia, TalkDialog, { npcId: 'npc_xiaomai' })
    expect(has(talk, 'data-flavor')).toBe(true)
    expect(text(talk)).toContain('左耳掛著三個環')
    expect(text(talk)).toContain('她最近換了新的路線。')
    const rel = await render(pinia, RelationsDialog, { npcId: 'npc_xiaomai' })
    expect(text(rel)).toContain('欠人一封信')
    expect(text(rel)).toContain('她最近換了新的路線。')
  })
  it('AI 的字原樣顯示：裡面有角括號與標記也不被改（文字插值，不用 v-html）', async () => {
    const { e, pinia } = startGame()
    e.ledger([{ op: 'actor.ext', id: 'npc_xiaomai', key: 'npc_news', value: { text: '<b>粗體</b> & 「引號」', upto: { day: 1, hour: 0, minute: 0 } } }] as never)
    const html = await render(pinia, TalkDialog, { npcId: 'npc_xiaomai' })
    expect(html).toContain('&lt;b&gt;粗體&lt;/b&gt; &amp; 「引號」')
  })
})
void DRAFT
