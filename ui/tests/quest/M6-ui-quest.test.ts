// 驗收測試：dev/work/M6-ui-quest.md（cpp-ui）。任務線的畫面：地圖標記（開啟點、回報點、疊在同一格）、日誌（備忘錄的「任務」頁籤）、牆報板、任務視窗
// （選項、檢定、等待中、開頭那一幕、穿著被鎖）、對話選單的「談那件事」、開新局的選項「示意任務線」。
// 引擎用真的（示意世界包裡的三條示意線：何伯的鑰匙、阿蓮的訂貨、牆報的零工）；畫面用 Vue 的伺服器端渲染轉成 HTML 檢查（沒有瀏覽器）；
// 「點按鈕」就是呼叫 store 的 quest 動作（元件的 onclick 只是接上它們）。

import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { useEngine } from '../../src/stores/engine'
import { markerLayout, markersOf } from '../../src/lib/questView'
import { interactRows } from '../../src/lib/peopleView'
import { blockIdOf, markerOfFacility } from '../../src/data/demo/world'
import { DEMO_QUEST_BOARD, DEMO_QUEST_HEBO, DEMO_QUEST_LIAN, DEMO_OWN_FRAME } from '../../src/data/demo'
import MainScreen from '../../src/screens/MainScreen.vue'
import MemoDialog from '../../src/dialogs/MemoDialog.vue'
import QuestDialog from '../../src/dialogs/QuestDialog.vue'
import BoardDialog from '../../src/dialogs/BoardDialog.vue'
import TalkDialog from '../../src/dialogs/TalkDialog.vue'
import QuestCellPopover from '../../src/components/quest/QuestCellPopover.vue'
import QuestMarkerList from '../../src/components/quest/QuestMarkerList.vue'
import gridMapSrc from '../../src/components/GridMap.vue?raw'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import blockGridSrc from '../../src/lib/useBlockGrid.ts?raw'
import storeSrc from '../../src/stores/engine.ts?raw'
import questViewSrc from '../../src/lib/questView.ts?raw'
import questDialogSrc from '../../src/dialogs/QuestDialog.vue?raw'
import boardDialogSrc from '../../src/dialogs/BoardDialog.vue?raw'
import journalSrc from '../../src/components/quest/QuestJournal.vue?raw'
import markerListSrc from '../../src/components/quest/QuestMarkerList.vue?raw'
import popoverSrc from '../../src/components/quest/QuestCellPopover.vue?raw'
import newGameSrc from '../../src/screens/NewGameScreen.vue?raw'
import { END_TURN } from '@engine/src'
import { mountHeadless } from '../helpers/headlessMount'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Eng = ReturnType<typeof useEngine>
type Pinia = ReturnType<typeof createPinia>

const DRAFT = {
  name: '露', gender: 'female', age: 22, origin: 'hive', originChoice: { favor: 'lonestar' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
}
const TOWER = blockIdOf('hive', '四號塔')
const MARKET = blockIdOf('hive', '天井市場')
const HEBO = markerOfFacility(TOWER, 'hebo')!
const ROOF = markerOfFacility(TOWER, 'rooftop')!
const ALIAN = markerOfFacility(MARKET, 'alian')!
const BOARD = markerOfFacility(MARKET, 'board')!

const clean = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '')
const text = (s: string) => clean(s).replace(/<[^>]+>/g, '')
const router = () => createRouter({ history: createMemoryHistory(), routes: [{ path: '/', component: { render: () => null } }] })
async function render(pinia: Pinia, comp: Component, props: Record<string, unknown> = {}): Promise<string> {
  const r = router()
  await r.push('/')
  await r.isReady()
  const app = createSSRApp(comp, props)
  app.use(pinia)
  app.use(r)
  return renderToString(app)
}

/** 開一局：示意模式＋示意任務線（或關著）。seed 影響擲骰。 */
function start(o: { quest?: boolean; demo?: boolean; seed?: number } = {}) {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: o.seed ?? 5, draft: DRAFT, demo: { on: o.demo !== false, quest: o.quest !== false } })).toEqual([])
  return { e, pinia }
}
const stand = async (e: Eng, block: string, at: string): Promise<void> => { expect((await e.world.arrive(block, at)).status).toBe('applied') }
/** 這一塊街區的標記裡、標在某個設施（標記 id）上的：引擎只問街區一次，設施上的點也在裡面（M7-gaps-ui） */
const atFac = (e: Eng, facility: string) => e.quest.markerSet().block.filter(m => m.where.facility === facility)
const cellOf = (e: Eng, marker: string): { x: number; y: number } => { const at = e.world.view().facilities.find(f => f.marker === marker)!.at!; return { x: at[0], y: at[1] } }
const layout = (e: Eng) => markerLayout(markersOf(e.quest.markerSet()), e.world.mapKey())
const cellKey = (e: Eng, marker: string) => { const c = cellOf(e, marker); return `${c.x},${c.y}` }
/** 渲染出來的 HTML 裡某一格（data-x、data-y）的那一段 */
function cellHtml(h: string, x: number, y: number): string {
  const i = clean(h).indexOf(`data-x="${x}" data-y="${y}"`)
  expect(i).toBeGreaterThan(0)
  const rest = clean(h).slice(i)
  const j = rest.indexOf('role="gridcell"')
  return j > 0 ? rest.slice(0, j) : rest
}
const logOf = (e: Eng) => e.quest.log().flatMap(g => g.quests)
const entry = (e: Eng, id = DEMO_QUEST_HEBO) => logOf(e).find(q => q.id === id)

/** 談那件事 → 領鑰匙（story 直接結算）→ 走到阿蓮雜貨，回報點在那裡；先把開頭那一幕答「現在不管」 */
async function toLock(e: Eng): Promise<void> {
  await stand(e, TOWER, HEBO)
  expect((await e.quest.talk(DEMO_QUEST_HEBO)).status).toBe('applied')
  expect((await e.quest.open(DEMO_QUEST_HEBO, 'key')).status).toBe('applied')
  await stand(e, MARKET, ALIAN)
  if (e.quest.intro()) expect((await e.quest.skipIntro()).status).toBe('applied')
}
/** 檢定一路做到成功（失敗了再試，每次花一小時）；回傳做了幾次 */
async function passCheck(e: Eng): Promise<number> {
  for (let i = 1; i <= 40; i++) {
    expect((await e.quest.act()).status).toBe('applied')
    if (e.quest.window() === null) return i
  }
  throw new Error('檢定一直過不了')
}
/** 一場戰鬥自動打完並收尾 */
async function fightOut(e: Eng): Promise<void> {
  expect(e.inBattle).toBe(true)
  for (let i = 0; i < 400 && e.battleOptions()?.waiting !== 'over'; i++) {
    if (e.battleOptions()?.waiting === 'ai') e.battleNext()
    else e.battleNext({ anyone: true })
  }
  expect(e.battleOptions()?.waiting).toBe('over')
  expect((await e.finishBattle()).status).toBe('applied')
}

beforeEach(() => setActivePinia(createPinia()))

describe('開局與地圖標記（1）', () => {
  it('開著選項：何伯所在的設施有開啟點，圖示蓋過設施，長按的說明裡還有設施名；沒開選項（或不是示意模式）什麼標記都沒有', async () => {
    const { e, pinia } = start()
    const key = cellKey(e, HEBO)
    const g = layout(e).cells[key]!
    expect(g).toMatchObject({ icon: 'start', count: 1, urgent: false })
    expect(g.items[0]).toMatchObject({ quest: DEMO_QUEST_HEBO, role: 'start', status: 'available' })
    // 地圖：這一格畫任務圖示（開啟點），沒有設施的圖標
    const h = await render(pinia, MainScreen)
    const c = cellOf(e, HEBO)
    const cell = cellHtml(h, c.x, c.y)
    expect(cell).toContain('data-quest-icon="start"')
    expect(cell).not.toContain('<svg')
    // 長按的格子說明：任務名在前、被蓋住的設施名在後（title 與彈出的說明）
    expect(cell).toContain('開頭：何伯的鑰匙')
    expect(cell).toContain('何伯的樓長室')
    const pop = await render(pinia, QuestCellPopover, { title: '這一格', covered: ['何伯的樓長室'], items: g.items, canWalk: true })
    expect(text(pop)).toContain('開頭：何伯的鑰匙')
    expect(text(pop)).toContain('何伯的樓長室')
    // 右欄「任務」也列得到（仍然點得到）
    expect(clean(h)).toContain('data-quest-here')

    for (const [q, d] of [[false, true], [true, false], [false, false]] as const) {
      const s = start({ quest: q, demo: d })
      expect(s.e.quest.markerSet()).toEqual({ block: [], boards: expect.any(Array) })
      expect(layout(s.e).unplaced).toEqual([])
      expect(Object.keys(layout(s.e).cells)).toEqual([])
    }
  })

  it('長按（press）打開那一格的說明：列出被蓋住的設施；走過去走的是引擎的走路', async () => {
    const { e, pinia } = start()
    // 沒有 DOM：直接用 GridMap 的 press 事件處理函式的資料來源——MainScreen 的 popCovered 讀 cellInfo 的 title
    const c = cellOf(e, HEBO)
    const info = e.world.view().facilities.find(f => f.marker === HEBO)!
    expect(info.name).toBe('何伯的樓長室')
    expect(gridMapSrc).toContain("emit('press'")
    // 真的掛載主畫面：長按那一格 → 說明開著，裡面有被圖示蓋住的設施名與任務；右欄與清單的點擊走過去
    const r0 = router()
    await r0.push('/')
    await r0.isReady()
    const m = mountHeadless(MainScreen, {}, [pinia, r0])
    const b = m.setup()
    b.onPress({ x: c.x, y: c.y })
    expect(b.popCell).toEqual({ x: c.x, y: c.y })
    expect(b.popCovered).toContain('何伯的樓長室')
    expect(b.popGroup.items[0].quest).toBe(DEMO_QUEST_HEBO)
    b.popCell = null
    // 一格只有一條線：點一下就走（不彈說明）；走過去走的是引擎的走路。（M6-people-ui：設施那一格站著好幾個人時點一下改列出那一格的人，裡面有「走過去」）
    b.onCell({ x: c.x, y: c.y })
    const crowd = (b.pAt[`${c.x},${c.y}`]?.count ?? 0) > 1
    if (crowd) expect(b.popCell).toEqual({ x: c.x, y: c.y })
    else expect(b.popCell).toBeNull()
    m.unmount()
    // 走：同一塊街區裡走到何伯的樓長室（引擎的走路；碰到事情會停，換個 seed 不會是這份測試要驗的）
    const r = e.world.walk([c.x, c.y])
    expect(r.ok).toBe(true)
  })

  it('同一格兩條線：一個圖示加「2」，點開的清單開頭在前、回報在後；兩個回報點新的在上', async () => {
    const { e, pinia } = start()
    await toLock(e)
    // 阿蓮的開頭那一幕剛答「現在不管」：開頭點還在（可以再接），和何伯線的回報點疊在同一格
    const g = layout(e).cells[cellKey(e, ALIAN)]!
    expect(g.count).toBe(2)
    expect(g.items.map(m => [m.role, m.quest])).toEqual([['start', DEMO_QUEST_LIAN], ['report', DEMO_QUEST_HEBO]])
    const h = await render(pinia, MainScreen)
    const c = cellOf(e, ALIAN)
    const cell = cellHtml(h, c.x, c.y)
    expect(cell).toContain('data-quest-count="2"')
    expect(text(cell)).toContain('2')
    // 點一下這一格：彈出清單（不是直接走）
    const r0 = router()
    await r0.push('/')
    await r0.isReady()
    const m = mountHeadless(MainScreen, {}, [pinia, r0])
    m.setup().onCell({ x: c.x, y: c.y })
    expect(m.setup().popCell).toEqual({ x: c.x, y: c.y })
    expect(m.setup().popGroup.items.map((x: { role: string }) => x.role)).toEqual(['start', 'report'])
    m.unmount()
    const list = await render(pinia, QuestMarkerList, { items: g.items })
    expect([...clean(list).matchAll(/data-quest-role="(\w+)"/g)].map(m => m[1])).toEqual(['start', 'report'])
    // 接下阿蓮的線：兩個回報點，後接的（新的）在上
    expect(e.commit({ summary: '過了一小時', changes: [{ op: 'time', minutes: 60 }] as never })).toBeNull()
    await stand(e, MARKET, BOARD)
    await stand(e, MARKET, ALIAN)
    // 離開再進來又問一次（引擎的規則）：這次接下來，兩個回報點照 since 新的在上（阿蓮的線後開，在上面）
    expect(e.quest.intro()?.quest).toBe(DEMO_QUEST_LIAN)
    expect((await e.quest.acceptIntro()).status).toBe('applied')
    expect(layout(e).cells[cellKey(e, ALIAN)]!.items.map(m => [m.role, m.quest])).toEqual([['report', DEMO_QUEST_LIAN], ['report', DEMO_QUEST_HEBO]])
  })
})

describe('談那件事、開頭、日誌、回報點與任務視窗（2、4、5）', () => {
  it('對話選單列出「談那件事」，選了開頭、日誌多一條、回報點出現在第一個任務點的地方；走過去「任務：…」結算', async () => {
    const { e, pinia } = start()
    await stand(e, TOWER, HEBO)
    expect(logOf(e)).toEqual([])
    // 話題列在清單最後，帶引擎的名字；畫面的「談」鈕送出的就是 quest.talk
    const rows = interactRows(e.people.interactions('npc_hebo'))
    const topic = rows.find(r => r.topic)!
    expect(topic).toMatchObject({ topic: DEMO_QUEST_HEBO, name: '談那件事', ok: true, reason: null })
    const html = await render(pinia, TalkDialog, { entryId: 1, npcId: 'npc_hebo' })
    expect(clean(html)).toContain(`data-topic="${DEMO_QUEST_HEBO}"`)
    expect(text(html)).toContain('談那件事')
    expect(text(html)).toContain('何伯的鑰匙')
    expect(talkSrc()).toContain('e.quest.talk')

    expect((await e.quest.talk(DEMO_QUEST_HEBO)).status).toBe('applied')
    expect(atFac(e, HEBO).map(m => [m.role, m.node])).toEqual([['report', 'key']])
    expect(layout(e).cells[cellKey(e, HEBO)]).toMatchObject({ icon: 'report', count: 1 })
    expect(entry(e)).toMatchObject({ status: 'active', open: [{ node: 'key', title: '領備用鑰匙' }] })
    // 站在那裡，「這裡」的清單有「任務：…」，走的是引擎列的項目
    const uses = e.world.grid()!.here.uses
    const use = uses.find(u => u.id.startsWith('quest.open:'))!
    expect(use.name).toBe('任務：領備用鑰匙')
    expect(e.quest.useOf(use.id)).toEqual({ kind: 'open', quest: DEMO_QUEST_HEBO, node: 'key' })
    expect((await e.quest.open(DEMO_QUEST_HEBO, 'key')).status).toBe('applied')
    // story 直接結算：結果卡有引擎的那句，標記搬到下一個任務點
    expect(e.quest.window()).toBeNull()
    expect(e.quest.result()?.texts).toEqual(['鑰匙很沉，上面貼著三個褪色的樓層標籤。'])
    const dlg = await render(pinia, QuestDialog)
    expect(clean(dlg)).toContain('data-quest-result')
    expect(entry(e)!.done.map(n => n.title)).toEqual(['領備用鑰匙'])
    expect(atFac(e, HEBO)).toEqual([])
    await stand(e, MARKET, ALIAN)
    expect(atFac(e, ALIAN).map(m => m.node)).toContain('lock')
  })

  it('檢定：視窗有標題、地名、正文、基本功與難度、成功率；失敗再試（花時間、視窗還在）；成功之後結果卡', async () => {
    const { e, pinia } = start()
    await toLock(e)
    expect((await e.quest.open(DEMO_QUEST_HEBO, 'lock')).status).toBe('applied')
    const w = e.quest.window()!
    expect(w).toMatchObject({ title: '把價錢談妥', step: 'open', action: { kind: 'check' } })
    const h = await render(pinia, QuestDialog)
    expect(clean(h)).toContain('data-quest-window')
    expect(text(h)).toContain('把價錢談妥')
    expect(text(h)).toContain('阿蓮雜貨的老闆娘不肯鬆口')
    expect(text(h)).toContain(`難度 ${w.action!.check!.dc}`)
    expect(text(h)).toContain(`成功率 ${w.action!.check!.chance}%`)
    expect(text(h)).toContain(w.action!.retry!)
    // 一直做到成功：失敗的那幾次視窗都還在、有擲骰的字；時間往前走
    const t0 = e.state.time
    const n = await passCheck(e)
    expect(n).toBeGreaterThan(0)
    if (n > 1) expect(e.state.time).not.toEqual(t0)
    expect(e.quest.window()).toBeNull()
    expect(e.quest.result()!.texts.join('')).toContain('她嘆了口氣')
    expect(entry(e)!.done.map(x => x.title)).toContain('把價錢談妥')
  })

  it('失敗再試：找一個第一次會失敗的 seed，失敗時視窗還在、顯示擲骰的字與再試的說明', async () => {
    let seen = false
    for (let seed = 1; seed <= 30 && !seen; seed++) {
      const { e, pinia } = start({ seed })
      await toLock(e)
      await e.quest.open(DEMO_QUEST_HEBO, 'lock')
      await e.quest.act()
      if (e.quest.window() === null) continue
      seen = true
      expect(e.quest.window()!.action!.retry).toContain('再試一次要花')
      expect(e.quest.roll()?.text).toMatch(/合計/)
      const h = await render(pinia, QuestDialog)
      expect(clean(h)).toContain('data-quest-roll')
      expect(clean(h)).toContain('data-quest-window')
    }
    expect(seen).toBe(true)
  })

  it('開頭那一幕：走進阿蓮雜貨彈出，「接下來／現在不管」；現在不管之後不再問、接下來日誌多一條', async () => {
    const { e, pinia } = start()
    await stand(e, MARKET, ALIAN)
    const i = e.quest.intro()!
    expect(i).toMatchObject({ quest: DEMO_QUEST_LIAN, title: '阿蓮的訂貨' })
    const h = await render(pinia, QuestDialog)
    expect(clean(h)).toContain('data-quest-intro')
    expect(text(h)).toContain('接下來')
    expect(text(h)).toContain('現在不管')
    expect(text(h)).toContain('阿蓮探出頭')
    expect((await e.quest.acceptIntro()).status).toBe('applied')
    expect(e.quest.intro()).toBeNull()
    expect(entry(e, DEMO_QUEST_LIAN)).toMatchObject({ status: 'active' })
  })
})

describe('選擇、戰鬥、等待中、互斥、結局（4、6）', () => {
  /** 一路做到「穿過市場後門」的視窗 */
  async function toGate(seed = 5) {
    const s = start({ seed })
    const { e } = s
    await toLock(e)
    await e.quest.open(DEMO_QUEST_HEBO, 'lock')
    await passCheck(e)
    e.quest.clearResult()
    expect((await e.quest.open(DEMO_QUEST_HEBO, 'gate')).status).toBe('applied')
    return s
  }

  it('choice：兩個選項、接戰鬥的標出「戰鬥」；任務點的穿著鎖顯示「這一點要你穿著……」與原因', async () => {
    const { e, pinia } = await toGate()
    const w = e.quest.window()!
    expect(w.options.map(o => [o.label, o.action, o.locked])).toEqual([['硬闖過去', 'combat', null], ['從後巷繞', null, null]])
    const h = await render(pinia, QuestDialog)
    expect(clean(h)).toContain('data-quest-dress')
    expect(text(h)).toContain('這一點要你穿著')
    expect(text(h)).toContain('紅圍巾')
    expect(text(h)).toContain('戰鬥')
    expect(text(h)).toContain('硬闖過去')
    // 引擎說這一點鎖著的穿著（dressView）：id 是 quest:<線>:<點>
    expect(e.quest.dressLocks(DEMO_QUEST_HEBO, 'gate')).toHaveLength(1)
  })

  it('選項灰掉時帶引擎的原因（開別的玩法時），視窗退到「等待中」', async () => {
    const { e, pinia } = await toGate()
    expect((await e.quest.act('硬闖過去')).status).toBe('applied')
    // 開出去的戰鬥進行中：視窗是等待中，不能再做這一步，原因是引擎的那一句
    expect(e.inBattle).toBe(true)
    expect(e.quest.window()).toMatchObject({ step: 'wait', can_leave: false })
    expect(e.quest.window()!.leaveBlock).toBeTruthy()
    const wait = await render(pinia, QuestDialog)
    expect(clean(wait)).toContain('data-quest-wait-badge')
    expect(text(wait)).toContain('等待中')
    // 等待中不再是蓋住畫面的視窗（M6-fix-ui 己 11b）：只有角落的小卡
    expect(clean(wait)).not.toContain('data-quest-window')
    expect(clean(wait)).not.toContain('role="dialog"')
    const again = await e.quest.act('從後巷繞')
    expect(again.status).toBe('refused')
    expect(again.reason).toContain('這一步已經開出去了')
    // 打完回來：結算選項的 success，視窗關掉、結果卡有引擎的那句
    await fightOut(e)
    expect(e.inBattle).toBe(false)
    expect(e.quest.window()).toBeNull()
    const res = e.quest.result()!
    expect(res.texts.join('')).toMatch(/野狗夾著尾巴跑了|做完/)
    const h = await render(pinia, QuestDialog)
    expect(clean(h)).toContain('data-quest-result')
    expect(entry(e)!.done.find(n => n.node === 'gate')!.branch).toBe('硬闖過去')
  })

  it('互斥：選了「當眾宣布」之後「悄悄交代」不再出現（日誌標已錯過），結局把日誌搬到已完成並顯示選的那一項，這條線的標記全部消失、機甲到手', async () => {
    const { e, pinia } = await toGate()
    await e.quest.act('從後巷繞')
    expect(e.quest.window()).toBeNull()
    // 兩條路都開著：回報點在屋頂，兩個
    await stand(e, TOWER, ROOF)
    expect(atFac(e, ROOF).map(m => m.node).sort()).toEqual(['loud', 'quiet'])
    expect(layout(e).cells[cellKey(e, ROOF)]!.count).toBe(2)
    expect((await e.quest.open(DEMO_QUEST_HEBO, 'loud')).status).toBe('applied')
    expect(entry(e)!.open.map(n => n.node)).toEqual(['finale'])
    expect(entry(e)!.missed.map(n => n.title)).toEqual(['悄悄交代'])
    expect(atFac(e, ROOF).map(m => m.node)).toEqual(['finale'])
    const mid = text(await render(pinia, MemoDialog, { entryId: 1, tab: 'quests' }))
    expect(mid).toContain('已錯過')
    // 結局
    expect(e.garage.list()).toEqual([])
    expect((await e.quest.open(DEMO_QUEST_HEBO, 'finale')).status).toBe('applied')
    expect(e.quest.result()!.ended).toBe(true)
    expect(entry(e)).toMatchObject({ status: 'done', ending: { title: '樓長的謝禮' } })
    expect(entry(e)!.done.find(n => n.node === 'gate')!.branch).toBe('從後巷繞')
    const ms = e.quest.markerSet()
    expect(JSON.stringify(ms)).not.toContain(DEMO_QUEST_HEBO)
    expect(e.garage.list().map(m => m.frame.id)).toEqual([DEMO_OWN_FRAME])
    const j = clean(await render(pinia, MemoDialog, { entryId: 1, tab: 'quests' }))
    expect(j).toContain('data-journal-section="done"')
    expect(text(j)).toContain('樓長的謝禮')
    expect(text(j)).toContain('選了：從後巷繞')
    expect(j).not.toContain('data-journal-open')
  })
})

describe('日誌（2）', () => {
  it('依線分組、三段、紅點看過就消、期限剩三天起標紅、失效的進度放最下面；不劇透：沒有旗標、計數器、還沒開著的任務點', async () => {
    const { e, pinia } = start()
    // 還沒開始：空的
    expect(clean(await render(pinia, MemoDialog, { entryId: 1, tab: 'quests' }))).toContain('data-journal-empty')
    await toLock(e)
    const h = clean(await render(pinia, MemoDialog, { entryId: 1, tab: 'quests' }))
    expect(h).toContain('data-journal-line')
    expect(h).toContain('data-journal-section="active"')
    expect(text(h)).toContain('何伯的鑰匙')
    expect(text(h)).toContain('把價錢談妥')
    expect(text(h)).toContain('四號塔'.length ? '天井市場' : '')
    expect(h).toContain('data-journal-done')
    expect(h).toContain('data-journal-new')
    expect(h).toContain('data-journal-deadline')
    expect(h).toMatch(/data-journal-deadline data-urgent="false"/)
    // 不劇透：沒有旗標、計數器的名字，也看不到還沒開著的任務點
    for (const bad of ['oth_', 'story:', 'truth', 'wall', 'hizakura', '真相', '穿過市場後門', '當眾宣布', '把鑰匙還回去', '樓長的謝禮']) expect(text(h)).not.toContain(bad)
    // 看過就消：看過是引擎的動作 quest.seen（存進存檔），紅點跟著 new 消失
    const q = entry(e)!
    expect(q.new).toBe(true)
    expect((await e.quest.see(q.id)).status).toBe('applied')
    expect(entry(e)!.new).toBe(false)
    expect(clean(await render(pinia, MemoDialog, { entryId: 1, tab: 'quests' }))).not.toContain('data-journal-new')
    // 期限：過了 3 天，剩 2 天，標紅
    expect(e.commit({ summary: '三天過去', changes: [{ op: 'time', minutes: 3 * 1440 }] as never })).toBeNull()
    const late = clean(await render(pinia, MemoDialog, { entryId: 1, tab: 'quests' }))
    expect(late).toMatch(/data-journal-deadline data-urgent="true"/)
    expect(atFac(e, ALIAN).find(m => m.node === 'lock')!.status).toBe('urgent')
    // 失效的進度（讀檔時內容裡沒有的線）：最下面標「已失效」
    const raw = structuredClone(e.state.ext.quest as Record<string, unknown>)
    ;(raw.orphans as unknown[]).push({ from: 'active', quest: 'oth_gone', data: {} })
    expect(e.commit({ summary: '失效', changes: [{ op: 'ext', key: 'quest', value: raw }] as never })).toBeNull()
    const o = clean(await render(pinia, MemoDialog, { entryId: 1, tab: 'quests' }))
    expect(o.indexOf('data-journal-orphan')).toBeGreaterThan(o.lastIndexOf('data-journal-quest'))
    expect(text(o)).toContain('已失效')
  })
})

describe('無障礙與日誌的欄（M6-fix-ui 己 6、7）', () => {
  it('日誌的任務是按鈕語意（role=button、tabindex=0），紅點有 role=img；沒有線索欄', async () => {
    const { e, pinia } = start()
    await toLock(e)
    const h = clean(await render(pinia, MemoDialog, { entryId: 1, tab: 'quests' }))
    const card = h.match(/<article[^>]*data-journal-quest[^>]*>/)![0]
    expect(card).toContain('role="button"')
    expect(card).toContain('tabindex="0"')
    expect(h).toMatch(/<i[^>]*data-journal-new[^>]*role="img"|<i[^>]*role="img"[^>]*data-journal-new/)
    expect(text(h)).not.toContain('線索')
    expect(h).not.toMatch(/data-journal-clue|data-board-empty="clue"/)
  })

  it('任務小視窗：aria-modal、Esc 關閉、關掉時焦點還給原本的格子', async () => {
    const { pinia } = start()
    const html = clean(await render(pinia, QuestCellPopover, { title: '這一格', covered: [], items: [], canWalk: false }))
    expect(html).toContain('aria-modal="true"')
    expect(html).toContain('tabindex="-1"')
    const focused: string[] = []
    const opener = { focus: () => focused.push('cell') }
    ;(globalThis as { document?: unknown }).document = { activeElement: opener }
    try {
      const closed: number[] = []
      const h = mountHeadless(QuestCellPopover, { title: '這一格', covered: [], items: [], canWalk: false, onClose: () => closed.push(1) }, [pinia])
      expect(h.errors).toEqual([])
      const other = h.key('Enter')
      expect(other.defaultPrevented).toBe(false)
      expect(closed).toEqual([])
      const esc = h.key('Escape')
      expect(esc.defaultPrevented).toBe(true)
      expect(closed).toEqual([1])
      expect(focused).toEqual([])
      h.unmount()
      expect(focused).toEqual(['cell'])
      // 關掉之後不再聽 Esc
      h.key('Escape')
      expect(closed).toEqual([1])
    } finally {
      delete (globalThis as { document?: unknown }).document
    }
  })
})

/** 一個按鈕（含它的屬性）：從 <button 開始到 > 為止的片段加上後面一小段文字 */
const optOf = (h: string, attr: string): string => h.split('<button').find((b) => b.includes(attr)) ?? ''

describe('牆報板（3）', () => {
  it('站在牆報板上：任務、委託兩種貼文合在一張（沒有線索欄，裁決 14）；接任務線的貼文呼叫引擎的 acceptPost，接了就撤下', async () => {
    const { e, pinia } = start()
    // 不在牆報板前
    expect(clean(await render(pinia, BoardDialog, { entryId: 1 }))).toContain('data-board-away')
    await stand(e, MARKET, BOARD)
    const uses = e.world.grid()!.here.uses
    expect(uses.find(u => u.id === 'quest.board')).toMatchObject({ name: '看牆報', block: null })
    expect(e.quest.useOf('quest.board')).toEqual({ kind: 'board' })
    // 牆報板那一格有任務圖示（開啟點）
    expect(layout(e).cells[cellKey(e, BOARD)]).toMatchObject({ icon: 'start', count: 1 })
    expect(e.quest.markerSet().boards).toContain(BOARD)
    const h = clean(await render(pinia, BoardDialog, { entryId: 1 }))
    expect(h).toContain('data-board')
    expect(h).toContain('data-board-post="quest"')
    expect(text(h)).toContain('牆報的零工')
    expect(text(h)).toContain('徵人：搬貨一晚')
    expect(h).not.toContain('data-board-empty="clue"')
    expect(text(h)).not.toContain('線索')
    // 委託那一欄是這一區中間人的案子（引擎的 board）
    const offers = e.quest.commissionPosts()
    expect(offers.length).toBeGreaterThan(0)
    expect(h).toContain('data-board-post="commission"')
    expect(text(h)).toContain(offers[0]!.title)
    // 「接」照貼文的 block 灰掉（引擎的 BoardPost.block：接不了的原因；舊的「貼在哪塊街區」改叫 pinned）：能接的不灰，不能接的灰、原因是引擎那一句
    expect(e.quest.posts()[0]!.block).toBeNull()
    expect(optOf(h, 'data-board-take')).not.toContain('aria-disabled')
    const real = e.quest.posts
    const why = '這件事現在接不了（測試用的原因）。'
    ;(e.quest as { posts: typeof real }).posts = () => real().map((p) => ({ ...p, block: why }))
    const gray = clean(await render(pinia, BoardDialog, { entryId: 1 }))
    expect(optOf(gray, 'data-board-take')).toContain('aria-disabled="true"')
    expect(text(optOf(gray, 'data-board-take')) + gray).toContain(why)
    ;(e.quest as { posts: typeof real }).posts = real
    // 接了：貼文撤下、日誌多一條
    expect((await e.quest.accept(DEMO_QUEST_BOARD)).status).toBe('applied')
    expect(e.quest.posts()).toEqual([])
    expect(clean(await render(pinia, BoardDialog, { entryId: 1 }))).not.toContain('data-board-post="quest"')
    expect(entry(e, DEMO_QUEST_BOARD)).toMatchObject({ status: 'active' })
    // 不在牆報板前接：引擎擋下
    await stand(e, MARKET, ALIAN)
    expect((await e.quest.accept(DEMO_QUEST_LIAN)).status).toBe('refused')
  })
})

describe('不劇透、示意模式與規則不進元件（1、7）', () => {
  it('沒有成立的線沒有開啟點；沒開示意任務線的選項時三條線都不開頭', async () => {
    const off = start({ quest: false })
    await stand(off.e, TOWER, HEBO)
    expect(off.e.quest.markerSet().block).toEqual([])
    // 條件不成立的話題照樣列、灰掉、原因是引擎的那一句（畫面不改寫）；沒有開啟點
    const grey = interactRows(off.e.people.interactions('npc_hebo')).filter(r => r.topic)
    expect(grey.map(r => [r.ok, r.reason !== null])).toEqual([[false, true]])
    expect((await off.e.quest.talk(DEMO_QUEST_HEBO)).status).toBe('refused')
    expect(clean(await render(off.pinia, TalkDialog, { entryId: 1, npcId: 'npc_hebo' }))).toMatch(/data-topic="oth_demo_hebo"[\s\S]*is-unavailable|data-topic="oth_demo_hebo"[\s\S]*aria-disabled="true"/)
    await stand(off.e, MARKET, BOARD)
    expect(off.e.quest.posts()).toEqual([])
    expect(off.e.quest.intro()).toBeNull()
    expect(newGameSrc).toMatch(/data-demo-quest/)
    expect(newGameSrc).toMatch(/quest: demoOn\.value && demoQuest\.value/)
  })

  it('掃原始碼：地圖元件不自己算任務標記的位置，只讀 questMarkers（經 store）；元件裡沒有規則與寫死的色碼', () => {
    // 地圖元件只畫 cell() 交進來的東西：不碰引擎、不懂設施與格子的對應
    expect(gridMapSrc).not.toMatch(/questMarkers|@engine|facilit|\.where\b/)
    expect(gridMapSrc).toContain('c.v.quest')
    // 畫面（MainScreen）不直接問引擎、不自己組位置：用 store 的 markerSet 與 lib 的 markerLayout
    expect(mainSrc).not.toMatch(/questMarkers/)
    expect(mainSrc).not.toMatch(/^import \{[^}]*\} from '@engine\/src\/features\/quest'/m)
    // 街區圖的資料整理搬到 lib/useBlockGrid（主畫面與完整地圖對話框共用）
    expect(blockGridSrc).toContain('e.quest.markerSet()')
    expect(blockGridSrc).toContain('markerLayout(')
    // 標記只在 store 問引擎（questMarkers 的呼叫）：街區只問一次（不帶設施，M7-gaps-ui）；要地與任務區域一次、固定子網一次（M6-ui-sites）
    expect(storeSrc.match(/questFx\.questMarkers\(/g)!.length).toBe(3)
    // lib 只有型別匯入（沒有規則）
    expect(questViewSrc).not.toMatch(/^import (?!type)/m)
    expect(questViewSrc).not.toMatch(/status\s*===\s*'urgent'.*\?|remaining_days\s*[<>]/)
    // 元件：不寫死色碼（顏色、間距走設計代幣）
    for (const [name, src] of Object.entries({ questDialogSrc, boardDialogSrc, journalSrc, markerListSrc, popoverSrc })) expect(src, name).not.toMatch(/#[0-9a-fA-F]{3,8}\b(?![0-9a-zA-Z_-])/)
  })

  it('手機與桌機：任務視窗與牆報在窄螢幕有自己的版面（斷點在 Dialog 外框，元件沒有寫死寬度）', () => {
    expect(boardDialogSrc).toContain('@media (max-width: 720px)')
    expect(questDialogSrc).not.toMatch(/width:\s*\d{3,}px/)
  })
})

function talkSrc(): string {
  // TalkDialog 的原始碼（話題交給 quest.talk）
  return talkDialogSrc
}
import talkDialogSrc from '../../src/dialogs/TalkDialog.vue?raw'
void END_TURN
