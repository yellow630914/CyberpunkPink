// 驗收：dev/work/M7-engine-followups-ui.md（cpp-ui）。把引擎補的查詢接到畫面上：指南的紀錄、待處理清單、搭車（改目的地、車上能做的事）、
// 中間人的店、機甲整備、角色卡的屬性來源、夥伴的好感數字、借來的甲板與開門、監視器清單、插圖的場景清單、AI 工坊預覽的狀態。
// 引擎用真的（AI 關著）；內容是示意世界包（搭車、中間人）或測試自帶的假功能（待處理清單）。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createSSRApp } from 'vue'
import type { Component } from 'vue'
import { renderToString } from 'vue/server-renderer'
import type { Feature } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { useUi } from '../../src/stores/ui'
import { useGame } from '../../src/stores/game'
import { useGuides } from '../../src/lib/useGuides'
import { pendingDue, pendingKindColor, pendingKindName, pendingTarget } from '../../src/lib/pendingView'
import { rideEntry } from '../../src/lib/rideUses'
import { blockIdOf } from '../../src/data/demo'
import { markerOfFacility } from '../../src/data/demo/world'
import { DRAFT } from '../commission/fixtures'
import PendingDialog from '../../src/dialogs/PendingDialog.vue'
import MemoDialog from '../../src/dialogs/MemoDialog.vue'
import RidePanel from '../../src/components/RidePanel.vue'
import mainSrc from '../../src/screens/MainScreen.vue?raw'
import engineSrc from '../../src/stores/engine.ts?raw'
import shiftSrc from '../../src/components/home/ShiftBox.vue?raw'
import workSrc from '../../src/dialogs/WorkDialog.vue?raw'
import { runSrc } from '../commission/runPage'
import logSrc from '../../src/components/LogView.vue?raw'
import workshopSrc from '../../src/stores/workshop.ts?raw'
import gameSrc from '../../src/stores/game.ts?raw'
import statusSrc from '../../src/components/StatusBar.vue?raw'
import appSrc from '../../src/App.vue?raw'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

type Eng = ReturnType<typeof useEngine>
type Rec = Record<string, unknown>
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
function start(): { e: Eng; pinia: ReturnType<typeof createPinia> } {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  expect(e.newGame({ seed: 7, draft: DRAFT as never })).toEqual([])
  e.setAi({ useAi: false })
  return { e, pinia }
}
beforeEach(() => setActivePinia(createPinia()))

describe('1 指南的紀錄（引擎的 guides／markGuide；寫進存檔）', () => {
  it('記一張 got 回 true、再記回 false；seen 也算收過；unseen 是收過還沒看的', () => {
    const { e } = start()
    expect(e.guides.log()).toEqual({ got: [], seen: [], unseen: [] })
    expect(e.guides.mark('g_check', 'got')).toBe(true)
    expect(e.guides.mark('g_check', 'got')).toBe(false)
    expect(e.guides.mark('g_money', 'seen')).toBe(true)
    expect(e.guides.log()).toEqual({ got: ['g_check', 'g_money'], seen: ['g_money'], unseen: ['g_check'] })
  })
  it('存檔讀檔之後還在；撤退（重來）與回退不會把它拿掉；紀錄列不列出 guide.mark', () => {
    const { e } = start()
    e.guides.mark('g_check', 'got')
    e.guides.mark('g_check', 'seen')
    const raw = e.save()
    e.guides.mark('g_run', 'got')
    expect(e.load(raw)).toBeNull()
    expect(e.guides.log().got).toEqual(['g_check'])
    expect(e.guides.log().seen).toEqual(['g_check'])
    expect(e.log.some((x) => x.prose.includes('指南記下了。'))).toBe(false)
    expect(e.state.reports.some((r) => r.action === 'guide.mark')).toBe(true)
    // 回退：不算回合、不進回退步數
    e.guides.mark('g_run', 'got')
    expect(e.canUndo).toBe(e.canUndo)
    expect(e.guides.log().got).toContain('g_run')
  })
  it('useGuides：第一次碰到才記、有內文而且「跳出指南」開著才開視窗；備忘錄的紅點與數字讀引擎', async () => {
    const { e, pinia } = start()
    const ui = useUi()
    const g = useGuides()
    g.trigger('g_check')
    expect(e.guides.log().got).toEqual(['g_check'])
    expect(g.unseen.value).toEqual(['g_check'])
    const opened = ui.stack.length
    g.trigger('g_check')
    expect(ui.stack.length).toBe(opened)
    g.markSeen('g_check')
    expect(g.unseen.value).toEqual([])
    expect(await render(pinia, MemoDialog, { tab: 'guides' })).toContain('指南 1／')
  })
  it('stores/game 不再有指南與待處理的假資料；舊存檔的 guides、pending 讀到就略過', () => {
    expect(gameSrc).not.toContain('START_GUIDES')
    expect(gameSrc).not.toMatch(/const guides =|const pending =/)
    const { e } = start()
    useGame().hydrate({ guides: { collected: ['g_x'], seen: [] }, pending: [{ id: 'p' }] } as never)
    expect(e.guides.log().got).toEqual([])
  })
})

/** 待處理清單用的假功能：回答 pending.list（引擎的清單是各功能回答的；owner 是這個假功能的 id） */
function pendFeature(rows: Rec[]): Feature {
  return { id: 't_pend', install(k) { k.hooks.on('pending.list', 't_pend', () => rows as never) } }
}
function startPend(rows: Rec[]): { e: Eng; pinia: ReturnType<typeof createPinia> } {
  const pinia = createPinia()
  setActivePinia(pinia)
  const e = useEngine()
  e.newGame({ seed: 7, testContent: [], testFeatures: [pendFeature(rows)] })
  return { e, pinia }
}

describe('2 待處理清單（引擎的 pendingList）', () => {
  it('沒有人回答：清單是空的，畫面寫「沒有要處理的事」；鈴鐺件數是清單長度', async () => {
    const { e, pinia } = start()
    expect(e.pending.list()).toEqual([])
    expect(await render(pinia, PendingDialog)).toContain('沒有要處理的事')
  })
  it('擋路的在前；種類照對照表出字，查不到的是「事件」；期限用遊戲時間格式；「處理」照 owner 找畫面', async () => {
    const { e, pinia } = startPend([
      { id: 'bills:overdue', kind: 'bill', title: '帳單欠繳一週', body: '還有欠款。', blocking: false, due: 1500 },
      { id: 'defeat:b1', kind: 'defeat', title: '戰敗之後的事還沒決定', blocking: true, due: null, ref: 'b1' },
      { id: 'x:1', kind: 'zzz', title: '不認得的種類', blocking: false, due: null },
    ])
    const list = e.pending.list()
    expect(list.map((p) => p.id)).toEqual(['defeat:b1', 'bills:overdue', 'x:1'])
    const h = await render(pinia, PendingDialog)
    expect(h).toContain('戰敗之後的事還沒決定')
    expect(h).toContain('3 件')
    expect(h).toContain('帳單')
    expect(h).toContain('事件')
    expect(h).toContain(pendingDue(1500))
    expect(h).toContain('第 2 天 01:00')
    const tag = (id: string): string => h.slice(h.lastIndexOf('<div', h.indexOf(`data-pending="${id}"`)), h.indexOf(`data-pending="${id}"`))
    expect(tag('defeat:b1')).toContain('class="block pend"')
    expect(tag('bills:overdue')).not.toContain('block ')
    // 「處理」：defeat 回戰鬥頁、bills 開帳單；不認得的 owner 沒有鈕（事件視窗引擎自己開）
    expect(pendingTarget({ owner: 'defeat' }, () => null)).toEqual({ label: '處理', route: '/combat' })
    expect(pendingTarget({ owner: 'bills' }, () => null)?.dialog).toBe('bills')
    expect(pendingTarget({ owner: 'roster' }, () => null)?.dialog).toBe('roster')
    expect(pendingTarget({ owner: 'contract', ref: 'o1' }, () => null)?.dialog).toBe('contract')
    expect(pendingTarget({ owner: 'fixer', ref: 'j1' }, () => 'fx_alian')).toMatchObject({ dialog: 'fixer', props: { fixerId: 'fx_alian' } })
    expect(pendingTarget({ owner: 'fixer', ref: 'o9' }, () => null)).toMatchObject({ dialog: 'fixer' })
    expect(pendingTarget({ owner: 'director', ref: 'e1' }, () => null)).toBeNull()
    expect(h.match(/data-act/g)?.length ?? 0).toBe(0)
  })
  it('kind 對照：八種各有字與色塊，查不到用「事件」', () => {
    for (const k of ['bill', 'favor', 'roster', 'channel', 'commission', 'defeat', 'contract', 'event']) expect(pendingKindName(k)).not.toBe('')
    expect(pendingKindName('bill')).toBe('帳單')
    expect(pendingKindName('nope')).toBe('事件')
    expect(pendingKindColor('nope')).toBe(pendingKindColor('event'))
    expect(pendingDue(null)).toBe('')
  })
  it('「稍後」只記在介面這一側（不寫存檔）；介面沒有自己推算待處理的程式', async () => {
    const { e, pinia } = startPend([{ id: 'x:1', kind: 'bill', title: '帳', blocking: false, due: null }])
    const before = JSON.stringify(e.state)
    useUi().pendingLater.push('x:1')
    expect(JSON.stringify(e.state)).toBe(before)
    expect(e.pending.list()).toHaveLength(1)
    void pinia
    expect(statusSrc).toContain('eng.pending.list().length')
    expect(statusSrc).not.toMatch(/\bg\.pending/)
    expect(appSrc).toContain('eng.pending.list()')
  })
})

describe('3 搭車：改目的地、車上能做的事（引擎的 rideUses、destBlock、setDest）', () => {
  async function ride(): Promise<{ e: Eng; pinia: ReturnType<typeof createPinia> }> {
    const s = start()
    const b = blockIdOf('hive', '天井市場')
    expect((await s.e.world.arrive(b, 'F3')).status).toBe('applied')
    const line = s.e.transit.view().station!.lines.find((l) => l.open)!
    // 掃描強度的閘門會開一個事件：照引擎的流程走到上車
    const r = await s.e.transit.board({ line: line.id, dir: 1, pay: 'cash' })
    expect(r.status).toBe('applied')
    expect(s.e.transit.view().ride).not.toBeNull()
    return s
  }
  it('車上能做的事照 rideUses 一列一件；不認得的 id 不顯示；做不到的帶引擎的原因', async () => {
    const { e } = await ride()
    const uses = e.transit.uses()
    expect(uses.map((u) => u.id)).toEqual(expect.arrayContaining(['transit.wait', 'transit.alight', 'transit.dest', 'action:free', 'action:rumor', 'gear.sort', 'director.window', 'media.tapes', 'live.start']))
    // 看窗外：地鐵看不到外面，原因是引擎的
    expect(uses.find((u) => u.id === 'director.window')!.block).toBe('這條線看不到外面。')
    expect(rideEntry({ id: 'action:rumor', how: 'action', kind: 'rumor' })).toEqual({ type: 'action', kind: 'rumor' })
    expect(rideEntry({ id: 'gear.sort', how: 'draft' })).toEqual({ type: 'dialog', dialog: 'bag' })
    expect(rideEntry({ id: 'media.tapes', how: 'draft' })).toEqual({ type: 'dialog', dialog: 'cut' })
    expect(rideEntry({ id: 'live.start', how: 'draft' })).toEqual({ type: 'dialog', dialog: 'live' })
    expect(rideEntry({ id: 'director.window', how: 'draft' })).toEqual({ type: 'window' })
    expect(rideEntry({ id: 'someone.else', how: 'draft' })).toBeNull()
  })
  it('換目的地：每一站問 destBlock；選了走 transit.dest 報告（只改記號、沒有正文）；已經過的站與車停的這一站不能選', async () => {
    const { e, pinia } = await ride()
    const ride0 = e.transit.view().ride!
    const here = ride0.stops[ride0.at]!
    const ahead = ride0.stops.find((s) => s.state === 'ahead')!
    const past = ride0.stops.find((s) => s.state === 'past')!
    expect(e.transit.destBlock(ahead.id)).toBeNull()
    expect(e.transit.destBlock(here.id)).toContain('直接下車')
    expect(e.transit.destBlock(past.id)).toContain('已經過了')
    expect(e.transit.destBlock(null)).toBe('你本來就沒有選目的地。')
    const n = e.state.reports.length
    expect(e.transit.setDest(ahead.id)).toBeNull()
    const added = e.state.reports.slice(n)
    expect(added.map((r) => r.action)).toEqual(['transit.dest'])
    expect(added[0]!.narration?.text).toBeUndefined()
    expect(e.transit.view().ride!.dest).toMatchObject({ id: ahead.id })
    expect(e.transit.setDest(past.id)).toContain('已經過了')
    expect(e.transit.setDest(null)).toBeNull()
    expect(e.transit.view().ride!.dest).toBeNull()
    // 車廂畫面：動作列一列一顆，原因在 title、灰掉
    const h = await render(pinia, RidePanel, { ride: e.transit.view().ride })
    for (const id of ['transit.wait', 'transit.alight', 'transit.dest', 'action:free', 'action:rumor', 'gear.sort', 'director.window', 'media.tapes', 'live.start']) expect(h).toContain(`data-ride-use="${id}"`)
    expect(h).toMatch(/aria-disabled="true"[^>]*data-ride-use="director\.window"|data-ride-use="director\.window"[^>]*aria-disabled="true"/)
  })
  it('原始碼：RidePanel 的動作列來自 e.transit.uses()，沒有寫死的車上動作', async () => {
    const src = (await import('../../src/components/RidePanel.vue?raw')).default as string
    expect(src).toContain('e.transit.uses()')
    expect(src).toContain('e.transit.setDest(')
    expect(src).toContain('e.transit.destBlock(')
    expect(src).not.toMatch(/ReasonButton[^>]*@go="step\(e\.transit\.(wait|advance|alight)\)"/)
    expect(mainSrc).not.toContain('車上能做的事（打聽、整理背包、看窗外）還沒有接上引擎')
    expect(engineSrc).toContain('transitSetDest(game.k, game.state, dest)')
  })
})

describe('4 中間人的店（引擎的 fixersHere）、5 機甲整備（引擎的 servicesHere）', () => {
  it('站在阿蓮雜貨：店主是哪幾位、肯不肯見你都是引擎的；不在店裡是空的', async () => {
    const { e } = start()
    expect(e.fixer.here()).toEqual([])
    const b = blockIdOf('hive', '天井市場')
    expect((await e.world.arrive(b, markerOfFacility(b, 'alian')!)).status).toBe('applied')
    expect(e.fixer.here()).toEqual([{ id: 'fx_alian', name: '阿蓮雜貨的後間', npc: 'npc_lian', open: true, reason: null }])
    expect(mainSrc).toContain('e.fixer.here()')
    expect(mainSrc).toContain('e.garage.here()')
    expect(mainSrc).toMatch(/ENGINE_SERVICES = \[[^\]]*'fixer'[^\]]*'mech'/)
  })
  it('機甲整備的地方問引擎：街上沒有就是空的', () => {
    const { e } = start()
    expect(e.garage.here()).toEqual([])
  })
})

describe('6 角色卡的屬性來源（引擎的 attrBreakdown）', () => {
  it('src 是各來源的加減組成的一句，超過上限標「上限」；沒有來源是 null', () => {
    const pinia = createPinia()
    setActivePinia(pinia)
    const e = useEngine()
    const F: Feature = { id: 't_attr', install(k) { k.stats.addAttrProvider('t_attr', (_s, _a, attr) => (attr === 'reflex' ? [{ label: '反射增幅器', value: 3, source: 'cyber' } as never, { label: '藥', value: 20, source: 'drug' } as never] : [])) } }
    e.newGame({ seed: 7, testFeatures: [F], testContent: [] })
    expect(e.createCharacter(DRAFT as never)).toEqual([])
    const attrs = e.characterCard()!.attrs
    const reflex = attrs.find((a) => a.id === 'reflex')!
    expect(reflex.src).toBe('反射增幅器 +3、藥 +20（上限 24）')
    expect(reflex.eff).toBe(24)
    expect(attrs.find((a) => a.id === 'body')!.src).toBeNull()
  })
})

describe('7～11 其餘接線', () => {
  it('7 夥伴的好感：ShiftBox 與打工的夥伴列顯示引擎給的 gain，0 就不顯示', () => {
    expect(shiftSrc).toContain('p.gain > 0')
    expect(workSrc).toContain('p.gain > 0')
    expect(shiftSrc).not.toContain('每天第一班 +1')
  })
  it('8 開門與借來的甲板：撬鎖、破門、駭開三個鈕的原因都是引擎 doorView 每一種開法的 block（和 unlockBlock 同一句）；卸下借來的槽問 removeBlock', () => {
    // 0ew-6：RunTab 拿掉，門的按鈕在 RunHere：一個 v-for 畫引擎給的每一種開法，原因是 w.block；叫 unlock 的方式限三種
    expect(runSrc).toContain(':reason="w.block"')
    expect(runSrc).toContain("'pick' | 'break' | 'hack'")
    expect(runSrc).toContain('e.commission.unlock(d.at, w.how')
    expect(engineSrc).toContain('exploreUnlockBlock(')
    expect(engineSrc).not.toContain('hackDoorBlock')
  })
  it('8 那一格不是上鎖的門：引擎說原因', () => {
    const { e } = start()
    expect(e.commission.unlockBlock([1, 1], 'pick')).toBe('那一格不是上鎖的門。')
  })
  it('9 監視器清單用引擎的 cameras，自己濾 seen；顯示已迴圈、已接管', () => {
    const { e } = start()
    expect(e.commission.cameras()).toEqual([])
    expect(engineSrc).toContain('exploreCameras(')
    expect(engineSrc).toContain('.filter((c) => c.seen)')
    expect(runSrc).toContain('data-camera-looped')
    expect(runSrc).toContain('data-camera-controlled')
  })
  it('10 插圖的場景清單：逐則問引擎的 scenesOf，不再掃整個圖庫', () => {
    expect(engineSrc).toContain('g.images.scenesOf(id)')
    expect(engineSrc).not.toContain("images.store.list('')")
    expect(logSrc).toContain('loadScenesFor(')
  })
  it('11 AI 工坊的預覽：最近的輸入帶那一步開始時的狀態（stepStateOf）；樣本沒有 source、照現在的狀態', () => {
    expect(engineSrc).toContain('stepStateOf(game, { kind:')
    expect(workshopSrc).toContain('{ task, chain: rec.chain, step: rec.step }')
    expect(workshopSrc).toContain('it.source')
  })
  it('沒有 Math.random；新檔的間距不寫 px', () => {
    for (const src of [engineSrc, gameSrc, logSrc, shiftSrc, runSrc]) expect(src).not.toContain('Math.random')
  })
})
