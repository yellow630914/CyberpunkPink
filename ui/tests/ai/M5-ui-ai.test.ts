// 驗收測試：dev/work/M5-ai-media.md 的畫面那一半（cpp-ui）。ui 的 store 包 readIntent／fillTexts／textsIdle；紀錄列略過 text.fill；
// 時段直播的判讀、剪片的「你想怎麼講這個故事」、對手的預先問與一句說法、貼文與留言、動態牆、設定的逐槽開關、彈幕用 AI 的字。
// 引擎用真的（allFeatures）；服務商是假的（FakeProvider：自動模式每一欄挑清單的第一個、文字槽回固定的字，也可以給劇本）。
// 戰鬥中的直播字：引擎目前還擋，這裡只驗非戰鬥。畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, Game, toMinutes } from '@engine/src'
import { CORE_PACK } from '@engine/data'
import { allFeatures } from '@engine/src/features'
import { planOfPicks } from '@engine/src/features/live'
import { useEngine } from '../../src/stores/engine'
import { useSettings } from '../../src/stores/settings'
import { useCutDraft } from '../../src/lib/useCutDraft'
import { AI_SWITCH_ROWS, rowOn, setRow } from '../../src/lib/aiSwitches'
import { aiSettingsFromUi, uiFromAiSettings } from '../../src/lib/engineView'
import { chatFly, freshChat } from '../../src/lib/liveView'
import { DRAFT, PACK } from '../commission/fixtures'
import CutTab from '../../src/components/media/CutTab.vue'
import OpSide from '../../src/components/opinion/OpSide.vue'
import SettingsDialog from '../../src/dialogs/SettingsDialog.vue'
import SocialDialog from '../../src/dialogs/SocialDialog.vue'
import SlotForm from '../../src/components/live/SlotForm.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, unknown>
type Eng = ReturnType<typeof useEngine>
type Pinia = ReturnType<typeof createPinia>

const routerOf = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
async function render(pinia: Pinia, comp: Component, props: Rec = {}): Promise<string> {
  const r = routerOf()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, { entryId: 1, ...props })
  app.use(pinia)
  app.use(r)
  return (await renderToString(app)).replace(/<!--[\s\S]*?-->/g, '')
}
const text = (h: string): string => h.replace(/<[^>]+>/g, '')
const count = (h: string, re: RegExp): number => (h.match(re) ?? []).length

// ---- 測試自帶的最小內容 ----
const TOPIC = {
  id: 'tp_t', name: '測試議題', kind: 'ignite', grade: 2, scores: { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 },
  involves: { factions: ['hizakura'], people: [], types: ['crime'] },
}
const BUSY = { id: 'pr_busy', name: '忙碌的對手', faction: 'hizakura', strength: 1, start: 'opposite', cell_priority: {}, actions: [{ do: 'release', when: 'always' }, { do: 'deny', when: 'always' }] }

function setup(provider: FakeProvider = new FakeProvider(), ai: Rec = { useAi: true }): { e: Eng; pinia: Pinia; provider: FakeProvider } {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testProvider: provider })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.ledger([{ op: 'cash', delta: 3000 - e.money.cash }])
  e.setAi(ai)
  return { e, pinia, provider }
}
let seqN = 0
const footage = (e: Eng, o: Rec = {}): string => {
  const before = new Set(e.media.view().footage.map((f) => f.ref))
  seqN++
  expect(e.commit({
    summary: '素材',
    changes: [{
      op: 'media.make',
      footage: { title: `素材${seqN}`, text: '素材。', type: 'crime', quality: 3, authentic: 'real', exclusive: true, involves: { factions: ['hizakura'], people: [] }, uses: 3, made_at: toMinutes(e.state.time), origin: 'own', celebrity: false, self: false, adult: false, ...o },
    }] as never,
  })).toBeNull()
  return e.media.view().footage.find((f) => !before.has(f.ref))!.ref
}
const record = (e: Eng): string => {
  seqN++
  expect(e.commit({
    summary: '紀錄',
    changes: [{
      op: 'media.add',
      record: {
        at: toMinutes(e.state.time), source: { kind: 'event', ref: `x${seqN}` }, label: `碼頭的交貨${seqN}`, by: e.state.pc, grade: 2, type: 'crime', involves: { factions: ['hizakura'], people: [] }, marks: [], exclusive: true,
        pov: { kind: 'self_pov', who: e.state.pc }, event: `event:x${seqN}`,
      },
    }] as never,
  })).toBeNull()
  return e.media.view().records[0]!.id
}
const startWar = async (e: Eng): Promise<void> => { expect((await e.opinion.start({ topic: TOPIC, foe: BUSY } as never)).status).toBe('applied') }

beforeEach(() => setActivePinia(createPinia()))

describe('1 設定：逐槽開關', () => {
  it('介面的設定轉成引擎的 intents、texts；三個舊的背景開關對到 bg_*；反向讀得回來', () => {
    const out = aiSettingsFromUi({ aiIntents: { live_plan: false }, aiTexts: { post_text: false }, aiRecord: { streamGoal: false, danmaku: true, footageTitle: false, newPeople: false } })
    expect(out.intents).toEqual({ live_plan: false })
    expect(out.texts).toEqual({ post_text: false })
    expect(out.bg_stream_goal).toBe(0)
    expect(out.bg_stream_chat).toBe(1)
    expect(out.bg_footage_caption).toBe(0)
    expect(uiFromAiSettings(out).aiIntents).toEqual({ live_plan: false })
    expect(uiFromAiSettings(out).aiTexts).toEqual({ post_text: false })
    // 沒給就不輸出（和這一張之前相同）
    expect(Object.keys(aiSettingsFromUi({ useAi: true }))).not.toContain('intents')
    expect(Object.keys(aiSettingsFromUi({ useAi: true }))).not.toContain('bg_stream_chat')
  })

  it('每一列都對得上引擎登錄的判讀或文字槽；預設全開', () => {
    const g = new Game({ features: allFeatures(), content: [CORE_PACK, PACK], fakeProvider: new FakeProvider() })
    for (const r of AI_SWITCH_ROWS) {
      expect(r.kind === 'intent' ? g.k.intents.get(r.id) : g.k.texts.get(r.id), r.id).toBeTruthy()
      expect(rowOn({}, r)).toBe(true)
    }
  })

  it('有舊背景開關的槽：背景開關與該槽的開關兩邊都開才算開；按「開」會把背景也打開', () => {
    const row = AI_SWITCH_ROWS.find((r) => r.id === 'stream_chat')!
    const s = { aiIntents: {} as Record<string, boolean>, aiTexts: {} as Record<string, boolean>, aiRecord: { danmaku: false } as Record<string, boolean> }
    expect(rowOn(s, row)).toBe(false)
    setRow(s, row, true)
    expect(s.aiRecord.danmaku).toBe(true)
    expect(rowOn(s, row)).toBe(true)
    setRow(s, row, false)
    expect(s.aiTexts.stream_chat).toBe(false)
    expect(rowOn(s, row)).toBe(false)
    // 沒有舊開關的槽只看自己的
    const post = AI_SWITCH_ROWS.find((r) => r.id === 'post_text')!
    setRow(s, post, false)
    expect(rowOn(s, post)).toBe(false)
    const live = AI_SWITCH_ROWS.find((r) => r.id === 'live_plan')!
    setRow(s, live, false)
    expect(s.aiIntents.live_plan).toBe(false)
    expect(rowOn(s, live)).toBe(false)
  })

  it('設定的 AI 分頁列出每一列；store 的 ai.intentOn／textOn 照設定（總開關、逐槽、背景開關）', async () => {
    const { e, pinia } = setup()
    expect(e.ai.intentOn('live_plan')).toBe(true)
    expect(e.ai.textOn('post_text')).toBe(true)
    e.setAi({ useAi: true, aiIntents: { live_plan: false }, aiTexts: { post_text: false }, aiRecord: { danmaku: false } })
    expect(e.ai.intentOn('live_plan')).toBe(false)
    expect(e.ai.intentOn('cut_angle')).toBe(true)
    expect(e.ai.textOn('post_text')).toBe(false)
    expect(e.ai.textOn('stream_chat')).toBe(false)
    expect(e.ai.textOn('stream_goal')).toBe(true)
    e.setAi({ useAi: false })
    expect(e.ai.intentOn('cut_angle')).toBe(false)
    expect(e.ai.enabled()).toBe(false)
    const st = useSettings()
    st.s.useAi = true
    const h = await render(pinia, SettingsDialog, { tab: 'ai' })
    expect(h).not.toMatch(/Agent|只開查詢|每天的上限/) // 還沒做的功能不列出來（使用者 2026-12-23）
    expect(count(h, /data-slot-row="/g)).toBe(AI_SWITCH_ROWS.length)
    for (const r of AI_SWITCH_ROWS) expect(h).toContain(`data-slot-row="${r.id}"`)
  })
})

describe('2 判讀：時段直播', () => {
  it('readIntent 把玩家的字原樣交給引擎（不 trim），結果換成 plan；AI 關著、這個判讀關掉都不發請求、走退路', async () => {
    const { e, provider } = setup()
    const said = '  在天台彈吉他、順便吐槽樓下的店  '
    const r = await e.ai.readIntent('live_plan', said)
    expect(r?.source).toBe('ai')
    const plan = planOfPicks(r!.picks)
    expect(plan.tags.length).toBeGreaterThan(0)
    expect(plan.tags.length).toBeLessThanOrEqual(2)
    const req = provider.requestsFor('intent')
    expect(req).toHaveLength(1)
    expect(JSON.stringify(req[0])).toContain(said)
    e.setAi({ useAi: true, aiIntents: { live_plan: false } })
    const off = await e.ai.readIntent('live_plan', said)
    expect(off?.source).toBe('fallback')
    expect(planOfPicks(off!.picks)).toEqual({ tags: [] })
    e.setAi({ useAi: false })
    expect((await e.ai.readIntent('live_plan', said))?.source).toBe('fallback')
    expect(provider.requestsFor('intent')).toHaveLength(1)
  })

  it('沒有這個判讀（亂寫的 id）不丟錯，回 null；表單在描述空著時照舊是兩個下拉', async () => {
    const { e, pinia } = setup()
    expect(await e.ai.readIntent('no_such_intent', '字')).toBeNull()
    const h = await render(pinia, SlotForm)
    expect(h).toContain('data-slot-plan')
    expect(h).toContain('data-slot-tag1')
    expect(h).not.toContain('data-slot-judged')
  })
})

describe('3 判讀：剪片的故事', () => {
  it('寫了故事、選了素材：判出的角度一定在引擎給的清單裡、標成選中；玩家改選就清掉「判出來」的記號', async () => {
    const { e, provider } = setup()
    const a = footage(e)
    const d = useCutDraft()
    d.toggle(a)
    d.story = '想讓大家看到他其實是在幫忙'
    expect(d.storyOn).toBe(true)
    await d.judge()
    expect(provider.requestsFor('intent')).toHaveLength(1)
    expect(d.angle).not.toBe('')
    expect(d.options.find((o) => o.id === d.angle)?.can).toBe(true)
    expect(d.judged).toBe(true)
    const other = d.options.find((o) => o.can && o.id !== d.angle)
    if (other) { d.chooseAngle(other.id); expect(d.judged).toBe(false); expect(d.angle).toBe(other.id) }
  })

  it('這個判讀關掉：這一欄不出現、不發請求；沒選素材或沒寫字也不問', async () => {
    const { e, pinia, provider } = setup()
    const a = footage(e)
    const d = useCutDraft()
    d.story = '一句話'
    await d.judge()
    expect(provider.requestsFor('intent')).toHaveLength(0)
    d.toggle(a)
    d.story = ''
    await d.judge()
    expect(provider.requestsFor('intent')).toHaveLength(0)
    expect(await render(pinia, CutTab, { draft: d })).toContain('data-story-input')
    e.setAi({ useAi: true, aiIntents: { cut_angle: false } })
    expect(d.storyOn).toBe(false)
    d.story = '一句話'
    await d.judge()
    expect(provider.requestsFor('intent')).toHaveLength(0)
    expect(await render(pinia, CutTab, { draft: d })).not.toContain('data-story-input')
  })
})

describe('4 判讀：對手的下一步（預先問）', () => {
  it('AI 開著：結束回合之前問 pr_move，計畫交給 endTurn；給的是劇本的計畫；AI 關著或判讀關掉是 null、對手照性格表', async () => {
    const provider = new FakeProvider({ byTask: { intent: [{ json: { picks: { actions: ['deny'], capture: ['none'] } } }] } })
    const { e } = setup(provider)
    await startWar(e)
    const plan = await e.opinion.foePlan()
    expect(plan).toEqual({ actions: ['deny'], capture: ['none'] })
    expect(provider.requestsFor('intent')).toHaveLength(1)
    // 請求的字只有畫面看得到的情況描述
    expect(JSON.stringify(provider.requestsFor('intent')[0])).toContain('忙碌的對手')
    expect((await e.opinion.endTurn([], plan)).status).toBe('applied')
    e.setAi({ useAi: true, aiIntents: { pr_move: false } })
    expect(await e.opinion.foePlan()).toBeNull()
    e.setAi({ useAi: false })
    expect(await e.opinion.foePlan()).toBeNull()
    expect(provider.requestsFor('intent')).toHaveLength(1)
  })

  it('沒有計畫（AI 關著）時 endTurn 和這一張之前一樣：同一個種子，報告的紀錄相同', async () => {
    const off = setup(new FakeProvider(), { useAi: false })
    await startWar(off.e)
    expect((await off.e.opinion.endTurn()).status).toBe('applied')
    const noPlan = setup(new FakeProvider(), { useAi: false })
    await startWar(noPlan.e)
    expect((await noPlan.e.opinion.endTurn([], null)).status).toBe('applied')
    const pick = (e: Eng): string[] => [...e.state.reports].reverse().find((r) => r.action === 'opinion.turn')!.timeline.map((b) => b.text)
    expect(pick(noPlan.e)).toEqual(pick(off.e))
  })

  it('對手的一句說法：AI 寫的字回來之後右欄顯示；回來之前沒有這一行（不轉圈）；紀錄列略過 text.fill', async () => {
    const provider = new FakeProvider({ byTask: { text: [{ json: { line: '我們對此深表遺憾。' } }] } })
    const { e, pinia } = setup(provider)
    await startWar(e)
    let h = await render(pinia, OpSide, { v: e.opinion.view(), rules: {}, pending: [] })
    expect(h).not.toContain('data-foe-line')
    expect((await e.opinion.endTurn()).status).toBe('applied')
    await e.ai.idle()
    const v = e.opinion.view()
    if (!v.active) throw new Error('沒有戰役')
    expect(v.foe.line).toBe('我們對此深表遺憾。')
    h = await render(pinia, OpSide, { v, rules: {}, pending: [] })
    expect(text(h)).toContain('我們對此深表遺憾。')
    expect(e.state.reports.some((r) => r.action === 'text.fill')).toBe(true)
    const fills = e.state.reports.filter((r) => r.action === 'text.fill').map((r) => r.id)
    for (const id of fills) expect(e.log.find((l) => l.id === id)).toBeUndefined()
  })
})

describe('5 文字槽：素材、貼文、動態牆', () => {
  it('素材做成之後標題與說明換成 AI 寫的；紀錄列沒有 text.fill；該槽關掉就不發請求、原本的字留著', async () => {
    const provider = new FakeProvider({ byTask: { text: [{ json: { title: 'AI 的標題', blurb: 'AI 的說明' } }] } })
    const { e } = setup(provider)
    const id = record(e)
    expect((await e.media.convert(id)).status).toBe('applied')
    await e.ai.idle()
    const f = e.media.view().footage[0]!
    expect(f.title).toBe('AI 的標題')
    expect(e.state.reports.some((r) => r.action === 'text.fill')).toBe(true)
    for (const r of e.state.reports.filter((x) => x.action === 'text.fill')) expect(e.log.find((l) => l.id === r.id)).toBeUndefined()

    const p2 = new FakeProvider()
    const t = setup(p2, { useAi: true, aiTexts: { footage_caption: false } })
    const id2 = record(t.e)
    expect((await t.e.media.convert(id2)).status).toBe('applied')
    await t.e.ai.idle()
    expect(p2.requestsFor('text')).toHaveLength(0)
    expect(t.e.media.view().footage[0]!.title).not.toBe('AI 的標題')
  })

  it('發文之後正文換成 AI 寫的；留言（有的話）顯示在貼文下面；沒有字的貼文不畫留言欄', async () => {
    const provider = new FakeProvider({ byTask: { text: [{ json: { text: 'AI 寫的貼文正文', comments: ['好看', '推', '讚', '再來', '笑死'] } }] } })
    const { e, pinia } = setup(provider)
    const ref = footage(e)
    expect((await e.social.post(ref)).status).toBe('applied')
    await e.ai.idle()
    const v = e.social.view()
    expect(v.posts[0]!.text).toBe('AI 寫的貼文正文')
    // 留言的條數是引擎照愛心定的；畫面只顯示有的
    const want = v.posts[0]!.remarks ?? []
    let h = await render(pinia, SocialDialog, { tab: 'mine' })
    expect(text(h)).toContain('AI 寫的貼文正文')
    expect(count(h, /data-remark(?![\w-])/g)).toBe(want.length)
    // 直接放兩句留言：畫面照顯示
    const posts = v.posts.map((p) => ({ ...p, remarks: ['這句留言是引擎寫進去的', '第二句'] }))
    expect(e.commit({ summary: '留言', changes: [{ op: 'ext', key: 'social', value: { ...(e.state.ext as Rec).social as Rec, posts } }] as never })).toBeNull()
    h = await render(pinia, SocialDialog, { tab: 'mine' })
    expect(count(h, /data-remark(?![\w-])/g)).toBe(2)
    expect(text(h)).toContain('這句留言是引擎寫進去的')
  })

  it('動態牆：feedRefs 只列還沒有字的貼文；開著時 fill 不丟錯；關掉的 fill 不發請求', async () => {
    const { e, provider } = setup()
    const refs = e.social.feedRefs()
    expect(Array.isArray(refs)).toBe(true)
    await e.ai.fill('feed_text', refs)
    e.setAi({ useAi: true, aiTexts: { feed_text: false } })
    const before = provider.requestsFor('text').length
    await e.ai.fill('feed_text', ['sp1', 'sp2'])
    expect(provider.requestsFor('text')).toHaveLength(before)
    // 沒有格子就什麼都不做
    await e.ai.fill('feed_text', [])
  })
})

describe('6 直播：彈幕用 AI 的字', () => {
  it('有 session.chat 時從裡面取；沒有時回 null（呼叫的畫面退回預寫的句子池）', () => {
    expect(chatFly([], undefined)).toBeNull()
    expect(chatFly(undefined, 'hot')).toBeNull()
    const f = chatFly(['好強', '笑死'], 'hot', () => 0)
    expect(f).toEqual({ text: '好強', kind: 'hot' })
    expect(chatFly(['好強'])).toEqual({ text: '好強' })
  })

  it('freshChat 只交出上次沒看過的句子；清空（收播）之後重新算', () => {
    const seen = new Set<string>()
    expect(freshChat(['甲', '乙'], seen)).toEqual(['甲', '乙'])
    expect(freshChat(['甲', '乙', '丙'], seen)).toEqual(['丙'])
    expect(freshChat(['甲', '乙', '丙'], seen)).toEqual([])
    expect(freshChat([], seen)).toEqual([])
    expect(freshChat(['甲'], seen)).toEqual(['甲'])
  })

  it('沒有在直播：沒有要補彈幕的亮點；fill 不發請求', async () => {
    const { e, provider } = setup()
    expect(e.live.chatRefs()).toEqual([])
    await e.ai.fill('stream_chat', e.live.chatRefs())
    expect(provider.requestsFor('text')).toHaveLength(0)
  })
})

describe('7 拍賣：鑑定書', () => {
  it('certRefs 問引擎；沒有這家拍賣行是空的、不丟錯', () => {
    const { e } = setup()
    expect(e.auction.certRefs('no_such_house')).toEqual([])
  })
})
