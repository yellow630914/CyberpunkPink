// M7-live-text-ui-2：判定中的入口灰掉並寫出原因、戰鬥與成人場景與事件視窗的即時正文、判定卡的捲動、Gemini 不串流。
// 引擎用真的（假服務商 FakeProvider 可以在判定那一步卡住、串流到一半停住）；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有 DOM），
// 「點」是用 headlessMount 掛起來之後呼叫元件的處理函式。判定鎖（lib/judgeLock）是純函式，用幾個有 matches／closest 的替身元素測。
// 瀏覽器裡的實際捲動、手機寬度、減少動態另外用 Playwright 看過（工單 dev/work/M7-live-text-ui-2.md 第四節）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp, defineComponent, h } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { FakeProvider, JUDGING_BLOCK, goodReply, resultsOf } from '@engine/src'
import type { AiEvent, AiRequest, Feature, FakeReply } from '@engine/src'
import { BATTLE_SETUPS } from '@engine/src/testkit'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { makeProviders } from '../../src/ai/providers'
import { liveParagraphs, logEntryOf, judgingScrollKey } from '../../src/lib/engineView'
import { defeatStoryId } from '../../src/lib/afterBattleView'
import { ACTION_SELECTOR, FREE_SELECTOR, LOCK_MARK, clickBlock, installJudgeLock, isLockable, lockTree, unlockTree } from '../../src/lib/judgeLock'
import type { LockEl } from '../../src/lib/judgeLock'
import ReasonButton from '../../src/components/ReasonButton.vue'
import HereOptions from '../../src/components/HereOptions.vue'
import JudgeNote from '../../src/components/JudgeNote.vue'
import LogLiveText from '../../src/components/LogLiveText.vue'
import EventBody from '../../src/components/EventBody.vue'
import SceneDebrief from '../../src/components/scene/SceneDebrief.vue'
import SpoilsPanel from '../../src/components/combat/SpoilsPanel.vue'
import OpHand from '../../src/components/opinion/OpHand.vue'
import CombatScreen from '../../src/screens/CombatScreen.vue'
import AdultSceneScreen from '../../src/screens/AdultSceneScreen.vue'
import { mountHeadless } from '../helpers/headlessMount'
import { DRAFT, PACK } from '../commission/fixtures'
import { setup as sceneSetup } from '../scene/fixtures'
import { QUEST_BLOCK, QUEST_ID, QUEST_LOCK_MARK, QUEST_START_MARK, questPack } from '../helpers/cy2b1-quest'
import QuestDialog from '../../src/dialogs/QuestDialog.vue'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Rec = Record<string, any>
type Pinia = ReturnType<typeof createPinia>

const clean = (s: string): string => s.replace(/<!--[\s\S]*?-->/g, '')
const routerOf = (route = '/') => createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] }).push(route)
async function render(pinia: Pinia, comp: Component, props: Rec = {}, route = '/'): Promise<string> {
  const r = createRouter({ history: createMemoryHistory(), routes: [{ path: '/:rest(.*)*', component: { render: () => null } }] })
  await r.push(route)
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return clean(await renderToString(app))
}
void routerOf
const gate = () => {
  let release!: () => void
  const promise = new Promise<void>((r) => { release = r })
  return { promise, release }
}
/** 帶這個屬性的那一個標籤（開頭到 >） */
const tagOf = (html: string, attr: string): string => {
  const i = html.indexOf(attr)
  if (i < 0) return ''
  return html.slice(html.lastIndexOf('<', i), html.indexOf('>', i) + 1)
}
const tagsOf = (html: string, attr: string): string[] => [...html.matchAll(new RegExp(`<[^<>]*${attr}[^<>]*>`, 'g'))].map((m) => m[0])
const PROSE = '雨下得很大，霓虹在積水裡碎成一片一片的粉色，你縮著肩膀走過天橋，橋下的車流像一條發光的河。'
const narrateWith = (text: string, extra: Partial<FakeReply> = {}) => (req: AiRequest): FakeReply => {
  const results = resultsOf(req)
  return { text: `${text}\n<covered>${results.map((_, i) => i + 1).join(',')}</covered>`, ...extra }
}

function setupGame(provider: FakeProvider, features: Feature[] = []) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [PACK], testProvider: provider, ...(features.length ? { testFeatures: features } : {}) })
  expect(e.createCharacter(DRAFT)).toEqual([])
  e.setAi({ useAi: true })
  return { e, pinia }
}
/** 判定那一步卡住的一局：開始一個自由行動、等到判定卡出現；release 之後 act 才回來 */
async function judgingGame(features: Feature[] = []) {
  const hold = gate()
  const g = setupGame(new FakeProvider({ byTask: { judge: [(req: AiRequest): FakeReply => ({ ...goodReply(req), thinking: '對方很累。', hold: hold.promise })] } }), features)
  const p = g.e.act({ kind: 'free', text: '我問老闆今天有沒有貨' })
  await vi.waitFor(() => expect(g.e.judging?.status).toBe('running'))
  return { ...g, hold, p }
}
/** 一條假的即時正文（寫作中）：畫面只照抄 store 的 liveTexts */
const liveOf = (key: string, text: string, o: Rec = {}) => ({ key, report: key, status: 'writing', text, thinking: {}, ...o })

beforeEach(() => { try { localStorage.clear() } catch { /* 沒有 localStorage */ } })

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1964：判定中，會送出行動的按鈕灰掉並寫出原因（ReasonButton、「這裡」的選項）；不送行動的不灰', () => {
  const probe = defineComponent({
    render: () => h('div', [
      h(ReasonButton, { reason: null, 'data-t': 'a' }, () => '買'),
      h(ReasonButton, { reason: '現金不夠。', 'data-t': 'b' }, () => '賣'),
      h(ReasonButton, { reason: null, free: true, 'data-t': 'c' }, () => '生圖'),
    ]),
  })
  const opts = () => [
    { id: 'clinic', name: '診所', reason: null, run: vi.fn() },
    { id: 'shop', name: '商店', reason: '還沒開門。', run: vi.fn() },
  ]

  it('沒有在判定：ReasonButton 照自己的原因（沒有原因的能按）', async () => {
    const { pinia } = setupGame(new FakeProvider())
    const html = await render(pinia, probe)
    expect(tagOf(html, 'data-t="a"')).not.toContain('aria-disabled')
    expect(tagOf(html, 'data-t="b"')).toContain('title="現金不夠。"')
  })

  it('判定中：兩顆行動的按鈕都 aria-disabled、title 是引擎的 JUDGING_BLOCK（比自己的原因優先）；free 的照常；判定完又能按', async () => {
    const { pinia, hold, p } = await judgingGame()
    const html = await render(pinia, probe)
    expect(tagOf(html, 'data-t="a"')).toContain('aria-disabled="true"')
    expect(tagOf(html, 'data-t="a"')).toContain(`title="${JUDGING_BLOCK}"`)
    expect(tagOf(html, 'data-t="b"')).toContain(`title="${JUDGING_BLOCK}"`)
    expect(tagOf(html, 'data-t="c"')).not.toContain('aria-disabled')
    hold.release()
    expect((await p).status).toBe('applied')
    expect(tagOf(await render(pinia, probe), 'data-t="a"')).not.toContain('aria-disabled')
  })

  it('點：判定中不發 go、顯示引擎那一句；free 的照發 go', async () => {
    const { e, pinia, hold, p } = await judgingGame()
    const ui = useUi()
    const go = vi.fn()
    const m = mountHeadless(ReasonButton, { reason: null, onGo: go }, [pinia])
    m.setup().click()
    expect(go).not.toHaveBeenCalled()
    expect(ui.toasts.at(-1)).toMatchObject({ text: JUDGING_BLOCK, kind: 'warn' })
    m.unmount()
    const free = mountHeadless(ReasonButton, { reason: null, free: true, onGo: go }, [pinia])
    free.setup().click()
    expect(go).toHaveBeenCalledTimes(1)
    free.unmount()
    expect(e.judgeWhy).toBe(JUDGING_BLOCK)
    hold.release()
    await p
  })

  it('「這裡」的選項（地點的服務、附近的人的格子動作）：判定中全部灰掉、title 是引擎那一句、點了不執行；不判定時照自己的原因', async () => {
    const { pinia, hold, p } = await judgingGame()
    const list = opts()
    const html = await render(pinia, HereOptions, { options: list })
    for (const o of list) {
      expect(tagOf(html, `data-opt="${o.id}"`)).toContain('aria-disabled="true"')
      expect(tagOf(html, `data-opt="${o.id}"`)).toContain(`title="${JUDGING_BLOCK}"`)
    }
    const m = mountHeadless(HereOptions, { options: list }, [pinia])
    m.setup().click(list[0])
    expect(list[0]!.run).not.toHaveBeenCalled()
    m.unmount()
    hold.release()
    await p
    const idle = await render(pinia, HereOptions, { options: opts() })
    expect(tagOf(idle, 'data-opt="clinic"')).not.toContain('aria-disabled')
    expect(tagOf(idle, 'data-opt="shop"')).toContain('title="還沒開門。"')
    const m2 = mountHeadless(HereOptions, { options: list }, [pinia])
    m2.setup().click(list[0])
    expect(list[0]!.run).toHaveBeenCalledTimes(1)
    m2.unmount()
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1965：事件視窗判定中灰掉並寫原因；事件的結果正文在視窗裡串流（同一個 LogLiveText）', () => {
  /** 一個替身功能：ui.legacy 的報告一出現就開一件內嵌的事件（一段，兩個結尾選項） */
  const stub: Feature = {
    id: 'ui_live2_event_stub',
    install(k) {
      k.hooks.on('report.after', 'ui_live2_event_stub', ({ report }) => (report.action === 'ui.legacy' && !report.args ? [{
        kind: 'event', action: 'stub.launch', location: { ...report.location }, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '事件。' },
        launch: [{ kind: 'event', setup: { inline: { id: 'ui_live2_ev', version: 'default', text: '模板的開頭。', stages: [{ text: '第一段。', options: [{ id: 'a', text: '往前走', end: true }, { id: 'b', text: '退後', end: true }] }] } }, origin: { by: 'stub' } }],
      }] : undefined))
    },
  }
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

  it('判定中（事件開著、玩家寫「我要做別的」）：選項與「做別的」灰掉、輸入框停用、寫出引擎的原因', async () => {
    const hold = gate()
    const { e, pinia } = setupGame(new FakeProvider({ byTask: { judge: [(req: AiRequest): FakeReply => ({ ...goodReply(req), hold: hold.promise })] } }), [stub])
    expect(e.commit({ summary: '開事件', changes: [] })).toBeNull()
    await wait(80)
    expect(e.event.view()).not.toBeNull()
    const idle = await render(pinia, EventBody)
    expect(tagOf(idle, 'data-opt="a"')).not.toContain('aria-disabled')
    expect(idle).not.toContain('data-judge-why')
    const p = e.event.free('我四處看看')
    await vi.waitFor(() => expect(e.judgeWhy).toBe(JUDGING_BLOCK))
    const html = await render(pinia, EventBody)
    for (const id of ['a', 'b']) {
      expect(tagOf(html, `data-opt="${id}"`)).toContain('aria-disabled="true"')
      expect(tagOf(html, `data-opt="${id}"`)).toContain(`title="${JUDGING_BLOCK}"`)
    }
    expect(tagOf(html, 'data-ev-free')).toContain('aria-disabled="true"')
    expect(tagOf(html, 'id="ev-free"')).toContain('disabled')
    expect(html).toContain('data-judge-why')
    expect(html).toContain(JUDGING_BLOCK)
    hold.release()
    await p
  })

  it('openReport：事件剛開時是 event.open 那一份報告的 id；結果卡的正文寫作中換上寫到的字、有停止；寫好之後沒有即時正文、卡上是報告的正文', async () => {
    const hold = gate()
    const { e, pinia } = setupGame(new FakeProvider({ byTask: { narrate: [narrateWith(PROSE, { hold: hold.promise }), narrateWith(PROSE, { thinking: '先寫雨。', hold: hold.promise })] } }), [stub]) // 第一份給事件開頭的散文槽，第二份給選完的結果
    expect(e.commit({ summary: '開事件', changes: [] })).toBeNull()
    await wait(80)
    const open = e.state.reports.filter((x) => x.action === 'event.open').at(-1)!
    expect(e.event.openReport()).toBe(open.id)
    const r = await e.event.choose('a')
    expect(r.status).toBe('applied')
    const rep = r.reports.find((x) => x.action?.startsWith('event.')) ?? r.reports[0]!
    const card = logEntryOf(rep)
    await vi.waitFor(() => expect(e.liveOf(rep.id)?.text ?? '').not.toBe(''))
    const html = await render(pinia, EventBody, { result: card })
    expect(html).toContain('data-live-prose')
    expect(html).toContain('data-live-writing')
    expect(html).toContain('data-live-stop')
    expect(html).toContain(e.liveOf(rep.id)!.text.split(/\n+/)[0]!.slice(0, 8))
    expect(html).not.toContain('>事件。<') // 摘要讓位給寫到的字
    hold.release()
    await vi.waitFor(() => expect(e.liveOf(rep.id)).toBeNull())
    const done = await render(pinia, EventBody, { result: logEntryOf(e.state.reports.find((x) => x.id === rep.id)!) })
    // 0kz：寫完之後正文還在（改由 LogLiveText 讀存好的那一份畫，data-live-kept）；不再有停止鈕，結果卡的摘要快照不再畫
    expect(done).toContain('data-live-kept')
    expect(done).not.toContain('data-live-stop')
    expect(done).toContain(PROSE.slice(0, 10))
  })
})

describe('不變式 1965（任務視窗）：判定中選項灰掉並寫原因；結果卡的正文串流', () => {
  async function toLock() {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    expect(e.newGame({ seed: 5, draft: DRAFT_QUEST, testContent: [questPack()] })).toEqual([])
    expect((await e.world.arrive(QUEST_BLOCK, QUEST_START_MARK)).status).toBe('applied')
    expect((await e.quest.talk(QUEST_ID)).status).toBe('applied')
    expect((await e.quest.open(QUEST_ID, 'key')).status).toBe('applied')
    expect((await e.world.arrive(QUEST_BLOCK, QUEST_LOCK_MARK)).status).toBe('applied')
    if (e.quest.intro()) expect((await e.quest.skipIntro()).status).toBe('applied')
    expect((await e.quest.open(QUEST_ID, 'lock')).status).toBe('applied')
    return { e, pinia }
  }
  const DRAFT_QUEST = {
    name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
    attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
    skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'],
  }

  it('任務點的選項：判定中 aria-disabled、title 是引擎那一句；不判定時能做的沒有灰掉', async () => {
    const { e, pinia } = await toLock()
    expect(e.quest.window()?.action).toBeTruthy()
    const idle = await render(pinia, QuestDialog)
    expect(tagOf(idle, 'data-quest-action')).not.toContain(JUDGING_BLOCK)
    e.busy = true
    const html = await render(pinia, QuestDialog)
    expect(tagOf(html, 'data-quest-action')).toContain('aria-disabled="true"')
    expect(tagOf(html, 'data-quest-action')).toContain(`title="${JUDGING_BLOCK}"`)
    expect(tagOf(html, 'data-quest-leave')).toContain(`title="${JUDGING_BLOCK}"`) // 先放著是 ReasonButton：同一個原因
    e.busy = false
  })

  it('結果卡：記下結算那一份報告的 id，那一份寫作中時換上寫到的字', async () => {
    const { e, pinia } = await toLock()
    for (let i = 0; i < 40 && e.quest.window() !== null; i++) expect((await e.quest.act()).status).toBe('applied')
    const res = e.quest.result()!
    expect(res.report).toMatch(/^r\d+$/)
    expect(e.state.reports.some((r) => r.id === res.report)).toBe(true)
    await new Promise((r) => setTimeout(r, 120)) // 先讓 store 排著的抄寫跑完，免得蓋掉下面塞進去的
    e.liveTexts = [liveOf(res.report, '她嘆了口氣，把價錢寫在手背上。')] as never
    const html = await render(pinia, QuestDialog)
    expect(html).toContain('data-quest-result')
    expect(html).toContain('data-live-prose')
    expect(html).toContain('她嘆了口氣，把價錢寫在手背上。')
    expect(html).toContain('data-live-stop')
    for (const t of res.texts) expect(html).not.toContain(`>${t}<`) // 結算的原句讓位給寫到的字
    e.liveTexts = []
    const plain = await render(pinia, QuestDialog)
    // 0kz：寫完之後即時正文被收掉、字存進報告：結果卡讀存好的那一份（以前退回結算句，正文從視窗消失）；報告沒有存好的正文時才是結算句
    const saved = e.textOf(res.report)
    if (saved) {
      expect(plain).toContain(saved.split(/\n+/)[0]!)
      expect(plain).toContain('data-live-kept')
      for (const t of res.texts) expect(plain).not.toContain(`>${t}<`)
    } else for (const t of res.texts) expect(plain).toContain(t)
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1966：戰鬥畫面判定中行動灰掉並寫原因；結算與戰敗的正文在面板裡串流', () => {
  it('戰鬥中判定（busy）：行動列的按鈕 aria-disabled、title 是引擎那一句；結束之後恢復', async () => {
    const { e, pinia } = setupGame(new FakeProvider())
    e.startBattle(BATTLE_SETUPS.encounter())
    expect(e.inBattle).toBe(true)
    for (let i = 0; i < 100 && e.battleOptions()?.waiting === 'ai'; i++) e.battleNext() // 走到輪到玩家
    const idle = await render(pinia, CombatScreen)
    expect(tagsOf(idle, 'data-action="end_turn"').join('')).not.toContain(JUDGING_BLOCK)
    e.busy = true // 判定中：和 run() 判定時是同一個訊號
    const html = await render(pinia, CombatScreen)
    const btns = tagsOf(html, 'data-action=')
    expect(btns.length).toBeGreaterThan(0)
    for (const b of tagsOf(html, 'class="btn[^"]*"[^<>]*data-action=')) {
      expect(b).toContain('aria-disabled="true"')
      expect(b).toContain(`title="${JUDGING_BLOCK}"`)
    }
    e.busy = false
    expect(tagsOf(await render(pinia, CombatScreen), 'data-action="end_turn"').join('')).not.toContain(JUDGING_BLOCK)
  })

  it('結算那一份報告的正文：SpoilsPanel 串流顯示、有停止與思考；沒有即時正文時不畫', async () => {
    const { e, pinia } = setupGame(new FakeProvider())
    const spoils = { report: 'r_end', outcome: 'win', lines: ['贏了。'], items: [], cash: 0 }
    expect(await render(pinia, SpoilsPanel, { spoils })).not.toContain('data-live-prose')
    e.liveTexts = [liveOf('r_end', '槍聲停了，煙還在飄。', { thinking: { text: '寫收尾。' } })] as never
    const html = await render(pinia, SpoilsPanel, { spoils })
    expect(html).toContain('data-spoils-live')
    expect(html).toContain('槍聲停了，煙還在飄。')
    expect(html).toContain('data-live-stop')
    expect(html).toContain('寫收尾。')
  })

  it('defeatStoryId：最後一份沒收回的 defeat.pending 報告的 id；沒有是 null', () => {
    const r = (id: string, o: Rec = {}) => ({ id, action: 'defeat.pending', retracted: false, ...o }) as never
    expect(defeatStoryId([r('r1'), r('r2'), r('r3', { retracted: true })])).toBe('r2')
    expect(defeatStoryId([{ id: 'r9', action: 'other' } as never])).toBeNull()
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1967：成人場景判定中行動列灰掉並寫原因；整場的文字在戰報卡裡串流', () => {
  it('判定中：行動列每一顆（行動、結束回合）aria-disabled、title 是引擎那一句；不判定時照引擎的 blocks', async () => {
    const s = await sceneSetup()
    const idle = await render(s.pinia, AdultSceneScreen, {}, '/scene?gate=0')
    expect(idle).toContain('data-act')
    expect(tagsOf(idle, 'data-act=').join('')).not.toContain(JUDGING_BLOCK)
    s.e.busy = true
    const html = await render(s.pinia, AdultSceneScreen, {}, '/scene?gate=0')
    const acts = tagsOf(html, 'data-act=')
    expect(acts.length).toBeGreaterThan(0)
    for (const a of acts) {
      // 0bj（不變式 2849）：「停下」等 AI 時也能按，不灰掉、不寫判定中的原因
      if (a.includes('data-act="stop"')) { expect(a).not.toContain('aria-disabled="true"'); continue }
      expect(a).toContain('aria-disabled="true"')
      expect(a).toContain(`title="${JUDGING_BLOCK}"`)
    }
    expect(tagOf(html, 'data-end-turn')).toContain(`title="${JUDGING_BLOCK}"`)
    s.e.busy = false
  })

  it('戰報卡：整場的文字寫作中換上寫到的字（有停止、游標），沒有文字的那句不出現；沒有即時正文又沒文字才寫那一句', async () => {
    const s = await sceneSetup()
    expect((await s.e.scene.skip()).status).toBe('applied')
    const d = s.e.scene.debrief()!
    expect(typeof d.report).toBe('string')
    const props = { debrief: { ...d, text: [] }, fold: false, leaveText: '回去' }
    expect(await render(s.pinia, SceneDebrief, props)).toContain('沒有整場的文字')
    s.e.liveTexts = [liveOf(d.report, '燈光暗下來。\n她靠過來。', { thinking: { text: '寫場景。' } })] as never
    const html = await render(s.pinia, SceneDebrief, props)
    expect(html).toContain('data-report-live')
    expect(html).toContain('燈光暗下來。')
    expect(html).toContain('她靠過來。')
    expect(html).toContain('data-live-stop')
    expect(html).not.toContain('沒有整場的文字')
    // 已經存下來的文字：有即時正文且有字時讓位給即時正文，沒有時照舊
    const saved = { ...props, debrief: { ...d, text: ['舊的一段。'] } }
    expect(await render(s.pinia, SceneDebrief, saved)).not.toContain('舊的一段。')
    s.e.liveTexts = []
    expect(await render(s.pinia, SceneDebrief, saved)).toContain('舊的一段。')
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1968：輿論戰的手牌判定中灰掉並寫原因', () => {
  const v = { hand: [{ index: 0, id: 'c1', name: '放風聲', kind: 'claim', cost: 1, text: '效果。', can: true, reason: null, fake: false }], brought: [] }
  it('判定中：牌 aria-disabled、title 是引擎那一句；不判定時能出的牌沒有灰掉', async () => {
    const { e, pinia } = setupGame(new FakeProvider())
    const idle = await render(pinia, OpHand, { v, live: true, selected: null })
    expect(tagOf(idle, 'data-card="0"')).not.toContain('aria-disabled')
    e.busy = true
    const html = await render(pinia, OpHand, { v, live: false, selected: null })
    expect(tagOf(html, 'data-card="0"')).toContain('aria-disabled="true"')
    expect(tagOf(html, 'data-card="0"')).toContain(`title="${JUDGING_BLOCK}"`)
    e.busy = false
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 1969：判定鎖（lib/judgeLock）：零散的按鈕在判定中標灰、點了擋下並說原因；不是行動的不擋；只拿掉自己標的', () => {
  /** 替身元素：selector 只認得 tag、[attr]、[attr="v"]、[data-x]、summary、a[href] 這幾種 */
  class El implements LockEl {
    attrs = new Map<string, string>()
    constructor(public tag: string, attrs: Rec = {}, public parent: El | null = null) { for (const [k, v] of Object.entries(attrs)) this.attrs.set(k, String(v)) }
    private one(sel: string): boolean {
      const s = sel.trim()
      let m = /^([a-z]+)\[href\]$/.exec(s)
      if (m) return this.tag === m[1] && this.attrs.has('href')
      m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(s)
      if (m) return this.attrs.has(m[1]!) && (m[2] === undefined || this.attrs.get(m[1]!) === m[2])
      m = /^input\[type="(\w+)"\]$/.exec(s)
      if (m) return this.tag === 'input' && this.attrs.get('type') === m[1]
      return this.tag === s
    }
    matches(selector: string): boolean { return selector.split(',').some((x) => this.one(x)) }
    closest(selector: string): El | null { for (let n: El | null = this; n; n = n.parent) if (n.matches(selector)) return n; return null }
    getAttribute(n: string): string | null { return this.attrs.get(n) ?? null }
    setAttribute(n: string, v: string): void { this.attrs.set(n, v) }
    removeAttribute(n: string): void { this.attrs.delete(n) }
  }
  const root = (...els: El[]) => ({ querySelectorAll: (sel: string) => els.filter((x) => (sel.startsWith('[') && !sel.includes(',') ? x.matches(sel) : x.matches(sel))) })
  const WHY = JUDGING_BLOCK

  it('分類：按鈕與 role=button 要鎖；明說免鎖（自己或祖先）、頁籤、切換鈕、summary、連結不鎖', () => {
    const free = new El('div', { 'data-judge-free': '' })
    expect(isLockable(new El('button'))).toBe(true)
    expect(isLockable(new El('div', { role: 'button' }))).toBe(true)
    expect(isLockable(new El('input', { type: 'submit' }))).toBe(true)
    expect(isLockable(new El('span'))).toBe(false)
    expect(isLockable(new El('button', { 'data-judge-free': '' }))).toBe(false)
    expect(isLockable(new El('button', {}, free))).toBe(false)
    for (const a of ['role="tab"', 'aria-pressed="true"', 'aria-selected="true"', 'aria-expanded="false"', 'aria-haspopup="true"']) {
      const [k, v] = a.split('=')
      expect(isLockable(new El('button', { [k!]: v!.replace(/"/g, '') }))).toBe(false)
    }
    expect(isLockable(new El('summary'))).toBe(false)
    expect(ACTION_SELECTOR).toContain('button')
    expect(FREE_SELECTOR).toContain('data-judge-free')
  })

  it('標灰與解鎖：只標該鎖的、已經自己灰著的不動；title 換成原因、解鎖時還原；解鎖只拿掉自己標的', () => {
    const plain = new El('button', { title: '原本的說明' })
    const own = new El('button', { 'aria-disabled': 'true', title: '自己的原因' })
    const tab = new El('button', { role: 'tab' })
    const r = root(plain, own, tab)
    expect(lockTree(r, WHY)).toBe(1)
    expect(plain.getAttribute('aria-disabled')).toBe('true')
    expect(plain.getAttribute('title')).toBe(WHY)
    expect(plain.getAttribute(LOCK_MARK)).toBe('1')
    expect(own.getAttribute(LOCK_MARK)).toBeNull()
    expect(tab.getAttribute('aria-disabled')).toBeNull()
    expect(lockTree(r, WHY)).toBe(0) // 已經標過的不重複
    expect(unlockTree(r)).toBe(1)
    expect(plain.getAttribute('aria-disabled')).toBeNull()
    expect(plain.getAttribute('title')).toBe('原本的說明')
    expect(own.getAttribute('aria-disabled')).toBe('true') // 自己灰著的原封不動
    expect(own.getAttribute('title')).toBe('自己的原因')
  })

  it('clickBlock：判定中點到按鈕（含按鈕裡的字）回傳原因；不判定、點到免鎖的、點到不是按鈕的都不擋', () => {
    const btn = new El('button')
    const inner = new El('span', {}, btn)
    expect(clickBlock(inner, WHY)).toBe(WHY)
    expect(clickBlock(inner, null)).toBeNull()
    expect(clickBlock(new El('button', { 'data-judge-free': '' }), WHY)).toBeNull()
    expect(clickBlock(new El('div'), WHY)).toBeNull()
    expect(clickBlock(null, WHY)).toBeNull()
  })

  it('installJudgeLock：點擊在判定中被擋下並顯示原因（不延遲）；標灰延遲一下才做，很短的判定不閃；結束就解開；dispose 收乾淨', () => {
    const btn = new El('button')
    const doc = { listeners: new Map<string, (ev: any) => void>(), body: root(btn) as never,
      addEventListener(t: string, fn: (ev: any) => void) { this.listeners.set(t, fn) }, removeEventListener(t: string) { this.listeners.delete(t) } }
    let why: string | null = null
    const toasts: string[] = []
    const timers: Array<{ fn: () => void; ms: number; live: boolean }> = []
    const lock = installJudgeLock(doc, () => why, (t) => toasts.push(t), 250, { set: (fn, ms) => { timers.push({ fn, ms, live: true }); return timers.length - 1 }, clear: (hnd) => { timers[hnd as number]!.live = false } })
    const click = (): { prevented: boolean; stopped: boolean } => {
      const ev = { target: btn, prevented: false, stopped: false, preventDefault() { this.prevented = true }, stopPropagation() { this.stopped = true } }
      doc.listeners.get('click')!(ev)
      return { prevented: ev.prevented, stopped: ev.stopped }
    }
    // 不判定：不擋
    expect(click()).toEqual({ prevented: false, stopped: false })
    // 判定中：點擊馬上擋下、說原因；標灰要等 250ms
    why = WHY
    lock.refresh()
    expect(click()).toEqual({ prevented: true, stopped: true })
    expect(toasts).toEqual([WHY])
    expect(btn.getAttribute('aria-disabled')).toBeNull()
    expect(timers).toHaveLength(1)
    expect(timers[0]!.ms).toBe(250)
    // 很短的判定：還沒到標灰就結束，計時器收掉、沒有標過
    why = null
    lock.refresh()
    expect(timers[0]!.live).toBe(false)
    expect(btn.getAttribute('aria-disabled')).toBeNull()
    // 持續判定：時間到才標灰；結束就解開
    why = WHY
    lock.refresh()
    timers[1]!.fn()
    expect(btn.getAttribute('aria-disabled')).toBe('true')
    why = null
    lock.refresh()
    expect(btn.getAttribute('aria-disabled')).toBeNull()
    expect(btn.getAttribute('title')).toBeNull()
    // dispose：監聽拿掉，還標著的解開
    why = WHY
    lock.refresh()
    timers[2]!.fn()
    expect(btn.getAttribute('aria-disabled')).toBe('true')
    lock.dispose()
    expect(doc.listeners.size).toBe(0)
    expect(btn.getAttribute('aria-disabled')).toBeNull()
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 2020：判定卡出現、換步、停在半路時捲進畫面（鍵）；思考變長不捲', () => {
  it('judgingScrollKey：沒有判定是空；開始、換步、停在半路、換停的步驟各是新的鍵；思考變長鍵不變', async () => {
    expect(judgingScrollKey(null)).toBe('')
    const a = judgingScrollKey({ status: 'running', current: 'judge' })
    const b = judgingScrollKey({ status: 'running', current: 'effects' })
    const c = judgingScrollKey({ status: 'paused', failed: 'judge' })
    const d = judgingScrollKey({ status: 'paused', failed: 'effects' })
    expect(new Set([a, b, c, d]).size).toBe(4)
    expect(judgingScrollKey({ status: 'running', current: 'judge', ...{ thinking: '很長很長' } } as never)).toBe(a)
  })

  it('真的判定：判定卡的鍵隨 store 的 judging 變（判定中不是空、判定完回到空）', async () => {
    const { e, hold, p } = await judgingGame()
    expect(judgingScrollKey(e.judging)).not.toBe('')
    hold.release()
    await p
    expect(judgingScrollKey(e.judging)).toBe('')
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 2021：正文邊寫邊顯示（LogLiveText 的 showText）：寫到哪顯示到哪、最後一段有游標；不給 showText 不畫字', () => {
  it('寫作中顯示寫到的字（只有前一半）、停止、思考預設收起來；寫好之後即時正文拿掉', async () => {
    const hold = gate()
    const { e, pinia } = setupGame(new FakeProvider({ byTask: { narrate: [narrateWith(PROSE, { thinking: '先寫雨。', hold: hold.promise })] } }))
    const r = await e.act({ kind: 'free', text: '我抬頭看那塊霓虹招牌' })
    const id = r.reports[0]!.id
    await vi.waitFor(() => expect(e.liveOf(id)?.text ?? '').not.toBe(''))
    const half = e.liveOf(id)!.text
    expect(half.length).toBeLessThan(PROSE.length) // 還沒寫完
    const html = await render(pinia, LogLiveText, { reportId: id, showText: true })
    expect(html).toMatch(/class="[^"]*\bwriting\b[^"]*" data-live-prose/)
    expect(html).toContain(half.slice(0, 10))
    expect(html).not.toContain(PROSE) // 後一半還沒到
    expect(html).toContain('data-live-stop')
    expect(html).not.toContain('<details open')
    expect(await render(pinia, LogLiveText, { reportId: id })).not.toContain('data-live-prose') // 紀錄用 LogView 自己畫，這裡不重複
    hold.release()
    await vi.waitFor(() => expect(e.liveOf(id)).toBeNull())
    // 0kz：寫好之後 showText 照樣畫存好的完整正文（不再消失）；liveOnly（外面自己畫存好的）才不畫
    expect(await render(pinia, LogLiveText, { reportId: id, showText: true, liveOnly: true })).not.toContain('data-live-prose')
    const kept = await render(pinia, LogLiveText, { reportId: id, showText: true })
    expect(kept).toContain('data-live-kept')
    expect(kept).toContain(PROSE)
    expect(kept).not.toContain('data-live-stop')
    expect(e.textOf(id)).toBe(PROSE)
  })

  it('liveParagraphs：照換行分段、空段略過、原樣不改字', () => {
    expect(liveParagraphs('第一段。\n\n第二段。\n  \n第三段')).toEqual(['第一段。', '第二段。', '第三段'])
    expect(liveParagraphs('')).toEqual([])
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 2022：Gemini 不串流（options.stream 關掉）：打 generateContent 一次拿整段，照順序換成思考、正文、結束', () => {
  const req = (o: Partial<AiRequest> = {}): AiRequest => ({ task: 't', system: '系統。', messages: [{ role: 'user', content: 'hi' }], meta: { attempt: 1 }, ...o })
  const drain = async (p: { request: (r: AiRequest, s: AbortSignal) => AsyncIterable<AiEvent> }, r: AiRequest): Promise<AiEvent[]> => { const out: AiEvent[] = []; for await (const ev of p.request(r, new AbortController().signal)) out.push(ev); return out }
  const body = {
    candidates: [{ content: { role: 'model', parts: [{ text: '先想雨', thought: true }, { text: '雨很大。' }] }, finishReason: 'STOP' }],
    usageMetadata: { promptTokenCount: 6, candidatesTokenCount: 4, thoughtsTokenCount: 2 }, modelVersion: 'gemini-x',
  }
  const fakeFetch = () => {
    const calls: Array<{ url: string; body: Rec }> = []
    const f = (async (u: unknown, init?: RequestInit) => {
      calls.push({ url: String(u), body: typeof init?.body === 'string' ? JSON.parse(init.body) : {} })
      return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
    }) as typeof fetch
    return { fetch: f, calls }
  }

  it('關掉串流：網址是 :generateContent（不是 streamGenerateContent、沒有 alt=sse）；回應的思考與正文照順序換成事件、帶用量與模型', async () => {
    const f = fakeFetch()
    const src = { name: 'g', provider: 'gemini', model: 'gemini-x', apiKey: 'k', options: { stream: false, showThinking: true } } as never
    const evs = await drain(makeProviders({ fetch: f.fetch, pageProtocol: 'https:' }).gemini!(src), req())
    expect(f.calls).toHaveLength(1)
    expect(f.calls[0]!.url).toMatch(/:generateContent(\?|$)/)
    expect(f.calls[0]!.url).not.toMatch(/streamGenerateContent|alt=sse/)
    expect(evs.map((x) => x.type)).toEqual(['thinking', 'text', 'done'])
    expect(evs[0]).toMatchObject({ type: 'thinking', text: '先想雨' })
    expect(evs[1]).toMatchObject({ type: 'text', text: '雨很大。' })
    expect(evs[2]).toMatchObject({ type: 'done', stop: 'end', model: 'gemini-x', usage: { input: 6, output: 6 } })
  })

  it('沒寫 stream（預設開）：走串流的網址', async () => {
    const f = fakeFetch()
    const src = { name: 'g', provider: 'gemini', model: 'gemini-x', apiKey: 'k' } as never
    await drain(makeProviders({ fetch: f.fetch, pageProtocol: 'https:' }).gemini!(src), req()).catch(() => undefined) // 假回應不是 SSE，解讀會失敗；只看請求的網址
    expect(f.calls[0]!.url).toMatch(/streamGenerateContent/)
  })

  it('不串流被拒絕：回應帶 SAFETY 照樣是 done(refusal)，帶類別', async () => {
    const refused = { candidates: [{ content: { parts: [] }, finishReason: 'SAFETY' }], modelVersion: 'gemini-x' }
    const f = (async () => new Response(JSON.stringify(refused), { status: 200, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch
    const src = { name: 'g', provider: 'gemini', model: 'gemini-x', apiKey: 'k', options: { stream: false } } as never
    const evs = await drain(makeProviders({ fetch: f, pageProtocol: 'https:' }).gemini!(src), req())
    expect(evs.at(-1)).toMatchObject({ type: 'done', stop: 'refusal', refusal: { category: 'SAFETY' } })
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 2023：判定的原因條（JudgeNote）與 App 的接線', () => {
  it('判定中畫引擎那一句（role=status、免鎖）；不判定時什麼都不畫', async () => {
    const { pinia, hold, p } = await judgingGame()
    const html = await render(pinia, JudgeNote)
    expect(html).toContain('data-judge-why')
    expect(html).toContain('role="status"')
    expect(html).toContain('data-judge-free')
    expect(html).toContain(JUDGING_BLOCK)
    hold.release()
    await p
    expect(await render(pinia, JudgeNote)).not.toContain('data-judge-why')
  })

  it('原始碼：App 掛了判定鎖與原因條；主畫面以外的全頁與疊在上面的對話框才放原因條（主畫面的行動列自己寫）', async () => {
    const app = (await import('../../src/App.vue?raw')).default as string
    expect(app).toMatch(/installJudgeLock\(document, \(\) => eng\.judgeWhy/)
    expect(app).toMatch(/<JudgeNote v-if="judgeNoteOn" \/>/)
    expect(app).toMatch(/route\.path !== '\/' \|\| ui\.stack\.length > 0/)
  })
})

// ---------------------------------------------------------------------------------------------------------------------------------
describe('不變式 2024：哪些按鈕免鎖是明說的（data-judge-free），ReasonButton 的 free 只給不送行動的畫面', () => {
  const src = import.meta.glob(['../../src/**/*.vue'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>
  const rel = (k: string): string => k.replace('../../src/', '')

  it('用到 <ReasonButton free 的只有編輯器、生圖、AI 工坊、來源編輯、開新局、指南：都不是送行動給引擎的畫面', () => {
    const using = Object.entries(src).filter(([, s]) => /<ReasonButton free /.test(s)).map(([k]) => rel(k)).sort()
    expect(using).toEqual([
      'components/ImageSourceEditor.vue', 'components/ModelSourceEditor.vue', 'components/editor/EntryActions.vue', 'components/editor/EntryList.vue', 'components/editor/PackIoPanel.vue', 'components/editor/QuestDesignPanel.vue', 'components/editor/SeriesDesignPanel.vue', 'components/editor/SeriesItems.vue', 'components/editor/SeriesPlace.vue',
      'components/image/IllustrateBar.vue', 'components/image/PortraitFrame.vue', 'components/workshop/CheckPane.vue', 'components/workshop/ComparePage.vue',
      'components/workshop/SetsPage.vue', 'components/workshop/TrialPanel.vue', 'dialogs/GuideDialog.vue', 'dialogs/SceneSplitDialog.vue', 'screens/NewGameScreen.vue',
    ])
  })

  it('對話框的返回與關閉、狀態列、工具列、判定卡與正文的操作、地圖本身都標了 data-judge-free', () => {
    for (const [file, pat] of [
      ['components/Dialog.vue', /<header class="hd" data-judge-free>/], ['components/StatusBar.vue', /<header class="status"[^>]*data-judge-free[ >]/],
      ['components/ToolRow.vue', /<nav [^>]*data-judge-free>/], ['components/JudgingCard.vue', /data-judging data-judge-free/],
      ['components/LogLiveText.vue', /class="lt" data-judge-free/], ['components/GridMap.vue', /class="gm-wrap" data-judge-free/],
      ['components/JudgeNote.vue', /data-judge-why data-judge-free/], ['screens/MainScreen.vue', /<nav class="mtabs" data-judge-free/],
    ] as const) expect(src[`../../src/${file}`], file).toMatch(pat)
  })

  it('LogLiveText 的思考框寫作中跟著捲到底（使用者往上翻就不拉回；展開時先到最新的一行）', () => {
    const t = src['../../src/components/LogLiveText.vue']
    expect(t).toMatch(/ref="textBox"[^>]*@scroll="onScroll"/)
    expect(t).toMatch(/@toggle="onToggle"/)
    expect(t).toMatch(/el\.scrollTop = el\.scrollHeight/)
  })

  it('判定鎖與各畫面只讀 judgeWhy（引擎的 JUDGING_BLOCK），沒有自己寫判定中的原因句', () => {
    const own = Object.entries(src).filter(([, s]) => /正在判定，等它結束/.test(s)).map(([k]) => rel(k))
    expect(own).toEqual([])
    for (const f of ['lib/judgeLock.ts']) expect(f).toBeTruthy()
  })
})

// 2025～2029：保留（見 dev/invariants.md）
