// 白箱 S5b：內海、牆外、機庫、任務、待處理、工坊跳轉、計數器的畫面整理（ui/src/lib）。只加測試、不改程式。
// 規格：UI 3.3、6.4、15 節；CYBERSPACE 8 節；NETRUNNING 5 節；DECK。報告：dev/reports/whitebox/S5b.md。
import { nextTick, ref } from 'vue'
import { describe, expect, it } from 'vitest'
import * as D from '../../src/lib/deckView'
import * as V from '../../src/lib/diveView'
import * as G from '../../src/lib/garageView'
import * as N from '../../src/lib/netrunView'
import * as O from '../../src/lib/outsideView'
import * as Q from '../../src/lib/questView'
import * as W from '../../src/lib/workshopView'
import { counterRows } from '../../src/lib/counterView'
import { originCard } from '../../src/lib/originCard'
import { markerOfOpen, nextStepMarkers } from '../../src/lib/questNext'
import { pendingCallable, pendingDue, pendingKindColor, pendingKindName, pendingTarget } from '../../src/lib/pendingView'

const c = (o: object | null): never => o as never

describe('內海分頁（DECK；M3-ui-deck）', () => {
  it('構裝槽一排：空格、第一格、接上格、專屬佔掉、種類認不得', () => {
    const p = (o: object) => ({ id: 'x', name: 'X', grade: 9, size: 1, ...o })
    const r = D.slotRows(c({ cells: [{}, { piece: p({ class: 'weapon' }) }, { piece: p({ class: 'weapon' }), continued: true }, { reserved: true }, { piece: p({ kind: 'quickhack' }) }, { piece: p({ class: 'zz' }) }, { piece: p({}) }] }))
    expect(r.map((x) => [x.label, x.item?.l2, x.item?.grade])).toEqual([[undefined, undefined, undefined], ['武器', 'ic-net_weapon', 5], ['接上格', undefined, undefined], ['專屬', undefined, undefined], ['快駭', 'ic-net_hack', 5], ['構裝', 'ic-net_tool', 5], ['構裝', 'ic-net_tool', 5]])
    expect([D.candidateLine(c({ piece: p({ class: 'body', grade: 2, size: 2 }) })), D.candidateLine(c({ piece: p({ grade: 1 }) })), D.candidateLine(c({ piece: p({ kind: 'quickhack', grade: 1 }) }))]).toEqual(['構裝體・2 級・佔 2 槽', '構裝・1 級', '快駭・1 級'])
    expect([D.deckSlot({ item: 'd', name: 'D', grade: 0 }).grade, D.skinSlot({ item: 's', name: 'S' }).l2]).toEqual([1, 'ic-skin'])
  })
  it('構裝的數字：四種類別、干擾、被動、耐久照等級取不超出範圍、查不到是空的', () => {
    const base = { grade: 1, legal: 'free' }
    const of = (o: object) => Object.fromEntries(D.constructLines(c({ ...base, ...o }), (id) => (id === 'smg' ? '衝鋒' : undefined)))
    expect(D.constructLines(undefined)).toEqual([])
    expect(of({ class: 'weapon', archetype: 'smg', dice: '1d6', range: [1, 4], ram: 2, type: 'pleasure', cover_mult: 0.5 })).toEqual({ 種類: '武器構裝・衝鋒', 傷害: '1d6', 射程: '1～4', '每次攻擊 RAM': '2', 類型: '快感', 遮蔽倍率: '×0.5', 合法性: '自由', 佔用: '1 個構裝槽' })
    expect(of({ class: 'weapon', archetype: 'zz', dice: '1', range: [3, 3], type: 'jam' })).toMatchObject({ 種類: '武器構裝', 傷害: '不加感載（干擾）', 射程: '3', '每次攻擊 RAM': '0', 類型: '干擾' })
    expect([of({ class: 'weapon', type: 'neural' }).類型, of({ class: 'defense' }).防護, of({ class: 'tool', passive: true }).被動, of({ class: 'tool' }).行動點, of({ class: 'zz', legal: 'zz', slots: 3 }).佔用]).toEqual(['神經', '0', '裝著就有效', '0', '3 個構裝槽'])
    expect([of({ class: 'body', durability: [10, 20], grade: 5, guard_bonus: 2 }), of({ class: 'body', durability: 7 }).耐久, of({ class: 'body' }).耐久]).toEqual([expect.objectContaining({ 耐久: '20', 機體護甲: '+2' }), '7', undefined])
  })
  it('槽數一行、穿著中的 SKIN、腳本加減到 0 就拿掉、減沒有的不出現負數', () => {
    expect([D.slotsText(c({ deck: { has: false } })), D.slotsText(c({ deck: { has: true, reserved: 0, used: 1, capacity: 4 } })), D.slotsText(c({ deck: { has: true, reserved: 2, used: 1, capacity: 4 } }))]).toEqual(['0', '1／4', '1／4（另有 2 槽被專屬構裝佔掉）'])
    const s = [{ item: 'a', worn: false }, { item: 'b', worn: true }]
    expect([D.withWornSkin(s, null).map((x) => x.worn), D.withWornSkin(s, 'a').map((x) => x.worn), D.withWornSkin(s, 'b').map((x) => x.worn)]).toEqual([[false, true], [true, true], [false, true]])
    expect([D.bumpScript([], 'a', 1), D.bumpScript([], 'a', -1), D.bumpScript([{ item: 'a', qty: 1 }], 'a', -1), D.bumpScript([{ item: 'a', qty: 1 }], 'a', 1)]).toEqual([[{ item: 'a', qty: 1 }], [], [], [{ item: 'a', qty: 2 }]])
  })
})

describe('潛入與登出（UI 6.4 節；M3-ui-dive）', () => {
  it('甲板、費用、去處順序、離開幾天、組別規則', () => {
    expect([V.deckLine(c({ deck: 'rental', here: { rental: { name: 'R' } } })), V.deckLine(c({ deck: 'rental', here: null })), V.deckLine(c({ deck: 'none', here: null }))]).toEqual(['租用的甲板：R', '租用的甲板', '訪客（沒有甲板）'])
    expect([V.costParts(c({ fee: 0, deposit: 0, cost: 0 })), V.costParts(c({ fee: 1, deposit: 2, cost: 3 })).map((x) => x.amount)]).toEqual([[], [1, 2]])
    expect(V.sortSites(c([{ id: 'a', block: 'x' }, { id: 'b', block: null }, { id: 'c', block: null }])).map((x: { id: string }) => x.id)).toEqual(['b', 'c', 'a'])
    expect([V.keptLine({ daysAgo: -1, located: false }), V.keptLine({ daysAgo: 3, located: true }), V.roman(3), V.roman(9), V.bracketKey(c({ id: 'open', grade: 5 }))]).toEqual(['上次離開：今天。', '上次離開：3 天前（被定位）。', 'III', '9', 'open:5'])
    expect([{ own: false, deck: true }, { own: false }, { own: true, maxGrade: 2 }].map((r) => V.bracketRule(c(r)).slice(0, 12))).toEqual(['構裝與甲板都由館方借（比', '構裝由館方借比賽版（打完', '比賽版，或自己 II 級'])
  })
  it('迷宮館結算缺欄位都補 0；離開的標題與句子拆開不改字；提示條與「身體在哪」', () => {
    expect(V.mazeResultOf({ chips: NaN, lines: ['a', 1] })).toEqual({ done: false, rating: null, mult: null, rounds: 0, standard: 0, downs: 0, chips: 0, chipCash: 0, prize: 0, refund: 0, forfeited: 0, lines: ['a'] })
    expect(V.mazeResultOf({ outcome: 'done', rating: 'S', mult: 2, prize: 5 })).toMatchObject({ done: true, rating: 'S', mult: 2, prize: 5 })
    expect([{ maze: {} }, { curtain: {} }, { action: 'netrun.located' }, { action: 'x' }].map((x) => V.endTitle(c(x)))).toEqual(['迷宮館結算', '簾後館結算', '被定位了', '離開了子網'])
    expect([V.endParts({ summary: '開頭。甲。乙。', lines: ['甲。', '乙。'] }), V.endParts({ summary: 'x', lines: ['y'] }), V.endParts({ summary: 'x', lines: [] })].map((x) => x.head)).toEqual(['開頭。', 'x', 'x'])
    const dive = { name: '艙', deck: 'own', over: 'located', body: { block: 'b1' } }
    expect([V.diveBanner(c({ dive: null })), V.diveBanner(c({ dive })), V.diveBanner(c({ dive: { ...dive, over: null } }))]).toEqual(['', '潛入中：艙（自己的甲板），被定位，強制斷線', '潛入中：艙（自己的甲板）'])
    const v = c({ diving: true, dive })
    expect([V.diveHere(c({ diving: false, dive: null }), 'b1'), V.diveHere(v, 'b1')!.atBody, V.diveHere(v, null)!.title, V.diveHere(v, 'n', '集市')!.title, V.diveExitLock(v, 'b1', '先登出。'), V.diveExitLock(v, 'n', '先登出。')]).toEqual([null, true, '內海（身體躺在艙）', '內海・集市（身體躺在艙）', '先登出。', null])
  })
})

describe('子網地圖（CYBERSPACE 8.1 節；NETRUNNING 5 節）', () => {
  const grid = (cells: Array<Array<string | null>>): never => c({ cells, sheet: 's' })
  it('格子：沒看過、牆、單向、會斷、節點、處理過、目標、鏈路；圖外不丟錯', () => {
    const g = grid([[null, 'wall', 'net_valve', 'net_bridge', 'net_archive', 'floor', 'floor', 'net_rest']])
    const m = c([{ id: 'goal', name: '帳本', kind: 'net_archive', at: [4, 0], used: false }, { id: 'f', name: '哨', kind: 'net_foe', at: [5, 0], used: true }])
    const at = (x: number, y = 0) => N.cellOf(x, y, g, m, 'goal')
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((x) => [at(x).kind, at(x).mark])).toEqual([['void', undefined], ['wall', undefined], ['valve', '單'], ['bridge', '斷'], ['node', '★'], ['node', '✓'], ['link', undefined], ['node', undefined]])
    expect([at(4).title, at(5).title, at(99, 99).kind]).toEqual(['檔案庫・帳本（這一趟的目標）', '遭遇・哨（處理過了）', 'void'])
    expect([N.fogOf(0, 0, g, new Set()), N.fogOf(0, 0, g, new Set(), [[0, 0]]), N.fogOf(1, 0, g, new Set()), N.fogOf(1, 0, g, new Set(['1,0'])), N.fogOf(9, 9, g, new Set(['9,9']))]).toEqual(['hidden', 'visible', 'seen', 'visible', 'hidden'])
    for (const k of N.LEGEND_ORDER) expect(N.infoOf(k), k).toBeTruthy()
  })
  it('巡邏只畫看得到的；選項順序；目標那一行每一種說法', () => {
    expect(N.patrolTokens(c({ patrols: [{ id: 'a', visible: false, at: [0, 0] }, { id: 'b', visible: true, calm: true, at: [1, 2] }] }))).toEqual([{ id: 'b', x: 1, y: 2, label: '巡', kind: 'enemy', title: '巡邏（暫時平靜）' }])
    const used: unknown[] = []
    const o = N.hereOptions(c({ here: { uses: [{ id: 'u', name: '開', block: null }] }, near: [{ id: 'n1', name: '哨', uses: [{ id: 'f', name: '開戰', block: '太遠。' }] }] }), (...a) => used.push(a)); o.forEach((x) => x.run())
    expect([o.map((x) => [x.id, x.name, x.reason]), used]).toEqual([[['u', '開', null], ['f@n1', '開戰：哨', '太遠。']], [['u'], ['f', 'n1']]])
    const mz = N.mazeOptions(c({ near: [{ marker: { id: 'm', name: '箱' }, uses: [{ id: 'o', name: '打開', block: null }] }] }), (...a) => used.push(a)); mz[0]!.run()
    expect([mz[0]!.id, used.at(-1)]).toEqual(['o@m', ['o', 'm']])
    const g = (x: object) => N.goalLine(c({ goal: { done: false, progress: null, turns: null, kind: 'x', got: false, ...x } }))
    expect([g({ done: true }), g({ progress: 0, turns: 3 }), g({ progress: 0, turns: 0 }), g({ kind: 'extract' }), g({ kind: 'extract', got: true })]).toEqual(['做到了。', '進度 0／3', '還沒做到。', '還沒拿到。', '東西在手上。'])
    expect(N.traceStages([30, 60, 100]).map((s) => s.at)).toEqual([30, 60, 100])
  })
  it('打完去哪、這一趟結束只離開一次、一開始沒有行程不離開', async () => {
    const f = (from: string, st: object) => N.netBattleLeaveTo(from, { run: false, commission: false, jobs: false, ...st })
    expect([f('/title', { run: true }), f('/title', { settle: true }), f('/title', {}), f('/subnet', { run: true }), f('/subnet', { settle: true }), f('/subnet', {}), f('/x', {})].map(String)).toEqual(['/subnet', '/subnet', '/', '/subnet', '/subnet', '/', f('/x', { run: false })])
    const view = ref<{ kind: string } | null>(null); const log: string[] = []
    const stop = N.watchRunEnd(view, (p) => log.push(p), () => log.push('done'))
    view.value = { kind: 'a' }; await nextTick(); expect(log).toEqual([])
    view.value = null; await nextTick(); view.value = { kind: 'b' }; stop(); view.value = null; await nextTick()
    expect(log).toEqual(['done', '/'])
  })
  it('登出：被擋只說原因、取消不送、被拒要說原因；離開結算的順序', async () => {
    const said: string[] = []; let block: string | null = '在打。'; let n = 0; let res: { status: string; reason?: string } = { status: 'refused', reason: '不行。' }
    const l = N.logoutFlow({ block: () => block, logout: async () => { n++; return res }, toast: (s) => said.push(s) })
    l.ask(); expect([l.confirm.value, said]).toEqual([false, ['在打。']])
    block = null; l.ask(); expect(l.confirm.value).toBe(true); l.cancel(); expect([l.confirm.value, n]).toEqual([false, 0])
    await l.ok(); res = { status: 'applied', reason: '不該說' }; await l.ok(); expect([n, said]).toEqual([2, ['在打。', '不行。']])
    const log: string[] = []; const d = (diving: boolean) => N.leaveSettlement({ clear: () => log.push('clear'), go: async (p) => { log.push(p) }, diving, openDive: () => log.push('dive') })
    await d(true); await d(false); expect(log).toEqual(['clear', '/', 'dive', 'clear', '/'])
  })
  it('比例條、固定子網標頭、沉溺字樣、拔線', () => {
    expect([-1, 0, 1, 1.5, 9].map(N.ratioWidth)).toEqual([0, 0, 67, 100, 100])
    const h = (o: object) => N.fixedHeadOf(c({ name: 'n', text: 't', floors: 3, floor: null, route: false, routeLeft: 0, ...o }))
    expect([N.fixedHeadOf(c(null)), h({})!.where, h({ floor: 2 })!.where, h({ route: true, routeLeft: 2 })!.where]).toEqual([null, '共 3 張', '第 2 張／共 3 張', '路上（還剩 2 層）'])
    expect(N.sinkRows(c({ sink: [{ id: 'a', name: 'A', value: 100, over100: 20, dc: 9 }, { id: 'b', name: 'B', value: 0, over100: 0, dc: 1 }] })).map((r) => [r.text, r.ratio, r.over])).toEqual([['100＋20', 100, true], ['0', 0, false]])
    expect([N.unplugLine(c({ dc: null })), N.unplugLine(c({ dc: 12 }))]).toEqual([null, '拔線要過檢定，DC 12（全隊最高的那一個）'])
  })
})

describe('牆外（CYBERSPACE 8 節；M6-ui-outside）', () => {
  it('過礁、協助的成功率、選項、水道圖、沉船帶抬頭', () => {
    expect([O.legTitle(c({ back: false, leg: 0, legs: 3 })), O.legTitle(c({ back: true, leg: 3, legs: 3 })), O.chanceText(0), O.chanceText(1)]).toEqual(['去程・第 1／3 段', '回程・第 3／3 段', '0%', '100%'])
    const r = { id: 'a', assisters: ['b'] }; const o = { chance: 0.5, chance_with: 0.7 }
    expect([O.rollChance(o, r, ''), O.rollChance(o, r, 'b'), O.rollChance(o, r, 'a'), O.rollChance(o, r, 'z'), O.rollChance({ chance: 0.5, chance_with: null }, r, 'b')]).toEqual([0.5, 0.7, 0.5, 0.5, 0.5])
    expect([O.choiceLabel(c({ label: 'x' })), O.choiceLabel(c({ label: 'x', cost: 0 })), O.choiceLabel(c({ label: 'x', cost: 5 })), O.chartLine(null), O.chartLine(c({ minutesLeft: 1500 })), O.chartLine(c({ minutesLeft: -5 }))]).toEqual(['x', 'x', 'x（5）', '手上沒有水道圖。', '貼牆的水道圖，還剩 1 天 1 小時。', '貼牆的水道圖，還剩 0 小時。'])
    const w = (name: string) => O.wreckHead(c({ ship: 's', layer: { index: 1, total: 2, name }, anchors: { used: 0, total: 0 }, big: [], seam: { here: false, block: null, need: 0 } }))
    expect([w('').layer, w('艙').layer, w('').anchors]).toEqual(['第 1／2 層', '第 1／2 層・艙', '錨點 0／0 用過'])
  })
  it('深海抬頭：剛進去全空、什麼都有；沉溺條接深海的欄位', () => {
    const v = (o: object): never => c({ terrain: { tether: [], called: [], mirror: 0, keys: [] }, party: [], sea: null, state: null, depth: 0, layer: { name: '', index: 0, total: 0 }, grade: 0, boss: null, ...o })
    expect(O.deepHead(v({}))).toEqual({ sea: '', state: '', depth: '深度 0', layer: '', grade: '', boss: null, terrain: [], notes: [] })
    const party = [{ id: 'a', name: 'A', costume: '潛水衣', marks: 2, value: 120, over100: 20, calm: true }, { id: 'b', name: 'B', costume: null, marks: 0, value: -3, over100: 0, calm: false }]
    const h = O.deepHead(v({ terrain: { tether: ['a', 'b'], called: ['b'], mirror: 2, keys: ['call', 'zz'] }, party, sea: { name: '海' }, state: { name: '靜' }, layer: { name: '層', index: 1, total: 2 }, grade: 3, boss: 'whale' }), (id) => id.toUpperCase())
    expect(h).toMatchObject({ sea: '海', layer: '層（1／2）', grade: '敵人 3 級', boss: '首領：鯨落', terrain: ['呼名', 'zz'], notes: ['繫線：A、B', '被帶走：B（第一場不在場）', '鏡面的鏈路 2 條', '臨時外觀：A穿著「潛水衣」', '塑形：A 2 處'] })
    expect([O.deepHead(v({ boss: 'vortex' })).boss, O.hasCostume(c({ party })), O.hasMarks(c({ party })), O.hasCostume(c({ party: [] }))]).toEqual(['首領：漩渦之心', true, true, false])
    expect(O.deepSinkBars(c({ party })).map((x) => [x.text, x.ratio])).toEqual([['100＋20', 100], ['-3', 0]])
    const row = { id: 'a', name: 'A', text: '1', ratio: 1, over: false, dc: 5 }
    expect([O.sinkBarsOf([row], null)[0]!.costume, O.sinkBarsOf([row], c({ active: false, party }))[0]!.marks, O.sinkBarsOf([row], c({ active: true, party }))[0]!.marks, O.sinkBarsOf([{ ...row, id: 'z' }], c({ active: true, party }))[0]!.calm]).toEqual([null, 0, 2, false])
  })
  it('格子上的事只補牆外的；群落每一種格子；散場結算缺欄位', () => {
    const g = c({ here: { uses: [{ id: 'wreck.seam', name: 'a', block: null }, { id: 'net.x', name: 'b', block: '不行。' }] } })
    const ran: string[] = []; O.outsideOptions(O.outsideUses(g), (id) => ran.push(id)).forEach((o) => o.run()); O.colonyOptions(g, (id) => ran.push(id)).forEach((o) => o.run())
    expect([ran, O.outsideUses(null), O.colonyOptions(null, () => {})]).toEqual([['wreck.seam', 'wreck.seam', 'net.x'], [], []])
    const grid = c({ sheet: 's', cells: [['floor', 'floor', 'floor', 'floor', 'floor', 'floor', 'wall', null, 'net_valve', 'net_foe', 'floor', 'net_bridge']] })
    const at = (x: number) => ({ at: [x, 0], sheet: 's' })
    const view = c({ entrance: at(0), doors: [{ ...at(1), zoneName: '東園', open: true }, { ...at(2), zoneName: '西園', open: false }], residents: [{ ...at(3), name: '居民' }], ferry: { ais: [{ ...at(4), name: '船夫' }], rest: { ...at(5), slept: true }, stall: at(10) } })
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((x) => { const r = O.colonyCell(x, 0, grid, view); return r.title?.slice(0, 7) ?? r.kind })).toEqual(['入口（回到海流', '東園的園門（開', '西園的園門（關', '居民的門', '船夫（流竄 A', '長休的地方', 'wall', 'void', '單向的鏈路：只', '遭遇', '攤子', '會斷的鏈路：走'])
    expect(O.colonyCell(0, 0, grid, c({ entrance: null, doors: [], residents: [], ferry: null })).kind).toBe('link')
    const s = (data?: object, action: string | undefined = 'evergleam.end') => O.settleOf(c({ action, timeline: data ? [{ tag: action, data }] : [] }))
    expect([s(), s({ layer: 1 }), s({ layer: 1, how: 'bell' }, 'x'), s({ layer: 2, how: 'bell', got: 'x' })]).toEqual([null, null, null, { how: 'bell', layer: 2, max_layer: 2, sink: [], got: [], lost: [], lines: [] }])
  })
})

describe('機甲整備（MECH；M6-ui-garage）', () => {
  it('時間、耐久條、級、成功率、機庫一列', () => {
    expect([-1, 0, 5, 60, 1440, 1501].map(G.minutesText)).toEqual(['0 分', '0 分', '5 分', '1 小時', '1 天', '1 天 1 小時 1 分'])
    expect([G.hullBar(c({ max: 0, now: 0, frame: 0 })), G.hullBar(c({ max: 100, now: 80, frame: 60 })), G.hullBar(c({ max: 100, now: 20, frame: 60 })), G.frameMark(c({ max: 0, now: 0, frame: 5 }))]).toEqual([{ base: 0, plate: 0 }, { base: 60, plate: 20 }, { base: 20, plate: 0 }, 100])
    expect([G.gradeName(0), G.gradeName(9), G.chanceText(null), G.chanceText({ dc: 10, chance: 0.555 }), G.listSub(c({ grade: 2, pilot: { name: '' }, where: 'yard' }), null)]).toEqual(['I', 'V', '不用擲', '機械 DC 10・56%', 'II 級・在整備坑'])
  })
  it('換裝預覽只列有變的；零件合併；沒有價的不寫；器靈訂閱', () => {
    const v = (o: object = {}, weapons: object[] = []): never => c({ hull: { max: 1, now: 1 }, summary: { duration: 3, backlash_pct: [1, null], ...o }, slots: { weapons, aux: [{ effect: null }] } })
    // 武器寫名字（fix-v015 Q1），空的掛點與壞掉的不算
    expect([G.previewRows(v(), v()), G.previewRows(v(), v({ backlash_pct: [2, null] }, [{ item: 'mw_x', name: '砲' }, { item: null, name: null }, { item: 'mw_y', name: '斧', broken: true }]))]).toEqual([[], [{ label: '回灌（淺／標準／深／全）', from: '1%／—', to: '2%／—' }, { label: '出廠掛著的武器', from: '空', to: '砲' }]])
    const p = (o: object) => ({ need: { label: '關節（第 1 件）', grade: 2 }, by: null, ...o })
    const rows = G.partRows(c([p({ price: 1000 }), p({ price: 1000, need: { label: '關節（第 2 件）', grade: 2 } }), p({ by: 'part', name: '甲', price: 5 }), p({ by: 'scrap' }), p({ by: 'part' })]))
    expect(rows.map((r) => [r.label, r.qty, G.partSource(r), G.partPriceText(r)])).toEqual([['關節', 2, '缺', '最便宜的一件 C$1,000'], ['關節', 1, '背包：甲', 'C$5'], ['關節', 1, '用殘件', null], ['關節', 1, '背包：零件', null]])
    const s = (o: object) => G.spiritRow(c({ name: 'n', weekly: 1, owed: 0, next_due: 0, next_at: 0, stopped: false, lapsed: false, ...o }))
    expect([s({}).next, s({}).mute, s({ next_due: 5, lapsed: true }).next!.due, s({ lapsed: true }).mute]).toEqual([null, null, 5, '器靈不說話'])
  })
})

describe('任務標記與日誌（UI 3.1 節；0hi、0ih）', () => {
  const m = (id: string, o: object = {}): never => c({ quest: id, node: 'n', role: 'report', title: id, status: 'active', where: { kind: 'block', id: 'b', name: '巷' }, ...o })
  it('對位：同格合併、開頭在前、人在圖上放他的格子、別張圖與沒位置的放上面一條', () => {
    const at = { map: 'M', sheet: 'S', x: 1, y: 2 }
    const l = Q.markerLayout([m('a', { at }), m('b', { at, role: 'start', status: 'urgent' }), m('c', { at: { ...at, sheet: 'Z' } }), m('d', { role: 'start' }), m('e', { where: { kind: 'npc', id: 'p' }, at })], { map: 'M', sheet: 'S' }, [{ id: 'p', at: [5, 5] }])
    expect(l.cells['1,2']).toMatchObject({ icon: 'start', urgent: true, count: 2 }); expect(l.cells['1,2']!.items.map((x) => x.quest)).toEqual(['b', 'a'])
    expect([l.cells['5,5']!.icon, l.unplaced.map((x) => x.quest)]).toEqual(['report', ['d', 'c']])
    expect([Q.markerLayout([m('a', { at })], null).unplaced.length, Q.markerLayout([], null)]).toEqual([1, { cells: {}, unplaced: [] }])
  })
  it('點標記說的那一句：每一種組合都讀得通', () => {
    const t = (role: string, where: object) => Q.markerToast(c({ role, where }))
    expect(t('step', { kind: 'npc', name: '跟著 小麥' })).toBe('找小麥。')  // 日誌的地名帶「跟著」，這一句不帶（v0.1.7 抽驗）
    expect([t('start', {}), t('start', { hint: '晚上' }), t('report', { name: ' ', hint: '晚上' }), t('start', { kind: 'npc', name: '小麥' }), t('report', { kind: 'npc', name: '小麥', hint: '平常在店裡' }), t('start', { kind: 'block', name: '巷' }), t('report', { kind: 'block', name: '巷' })])
      .toEqual(['這一步還沒有固定的地方。', '可以開始：晚上。', '晚上。', '找小麥可以開始。', '找小麥。（平常在店裡）', '在巷可以開始。', '在巷。'])
    expect([Q.markerText(m('a', { role: 'start' }), (x) => `<${x}>`), Q.markerText(m('a'))]).toEqual(['開頭：<a>', '接著：a'])
  })
  it('日誌分段沒有的不列；下一步每條線先各一步、最多幾列、已列的不重複、等的東西寫出來', () => {
    expect(Q.journalSections(c({ quests: [{ status: 'closed' }, { status: 'active' }] })).map((s) => s.name)).toEqual(['進行中', '已停住']); expect(Q.journalSections(c({ quests: [] }))).toEqual([])
    const w = { kind: 'block', id: 'b', name: '巷' }
    expect([markerOfOpen({ id: 'q', title: 'Q' }, c({ node: 'n', title: 'N' })), markerOfOpen({ id: 'q', title: 'Q' }, c({ node: 'n', title: 'N', where: w, waiting: '鑰匙', deadline: { urgent: true } }))]).toEqual([expect.objectContaining({ title: 'Q：N', where: expect.objectContaining({ name: '' }) }), expect.objectContaining({ title: 'Q：N（還缺：鑰匙）', status: 'urgent' })])
    const g = c([{ quests: [{ id: 'x', status: 'done', open: [{ node: '1', where: w }] }, { id: 'a', title: 'A', status: 'active', open: [{ node: '1', title: '1', where: w }, { node: '2', title: '2' }, { node: '3', title: '3', where: w }] }, { id: 'b', title: 'B', status: 'active', open: [], next: [{ node: '1', title: '1', where: w, why: '晚上' }, { node: '2' }] }, { id: 'c', title: 'C', status: 'active', open: [] }] }])
    expect([nextStepMarkers(g).map((x) => `${x.quest}/${x.node}`), nextStepMarkers(g, 1).length, nextStepMarkers(g, 4, new Set(['a/1', 'b/1'])).map((x) => x.node), nextStepMarkers([])]).toEqual([['a/1', 'b/1', 'a/2', 'b/2'], 1, ['2', '2', '3'], []])
    expect(nextStepMarkers(g, 3).length).toBe(3)
  })
})

describe('待處理、出身卡（UI 3.3 節；UI-formal-2）', () => {
  it('每一種來源開哪個畫面；認不得的種類當事件；沒有期限是空的', () => {
    const t = (p: object, job: (j: string) => string | null = () => null) => pendingTarget(c(p), job)
    expect(['defeat', 'bills', 'roster', 'fixer', 'contract', 'npcs', 'zz'].map((owner) => { const r = t({ owner }); return r?.dialog ?? r?.route ?? null })).toEqual(['/combat', 'bills', 'roster', 'fixer', 'contract', 'relations', null])
    expect([t({ owner: 'fixer', who: 'w', ref: 'j' })!.props, t({ owner: 'fixer', ref: 'j' }, () => 'f')!.props, t({ owner: 'fixer', ref: 'j' })!.props, t({ owner: 'npcs', who: 'n' })!.props]).toEqual([{ fixerId: 'w' }, { fixerId: 'f' }, undefined, { npcId: 'n' }])
    expect([pendingKindName('zz'), pendingKindColor('zz'), pendingKindName('bill'), pendingDue(null), pendingDue(0) !== '', pendingCallable({ id: 'director:deferred:a', ref: 'e' }), pendingCallable({ id: 'director:deferred:a' }), pendingCallable({ id: 'x', ref: 'e' })]).toEqual(['事件', 'var(--a-hi)', '帳單', '', true, true, false, false])
  })
  it('出身卡：什麼都沒寫不丟錯；數量、性別、查不到的名字', () => {
    expect(originCard({ id: 'o', name: 'O', line: '', status: 'zz', home: '' }, () => undefined)).toEqual({ id: 'o', name: 'O', line: '', status: 'zz', home: '', note: '', kitFree: [], suggested: [], startFurniture: [] })
    const r = originCard({ id: 'o', name: 'O', line: '', status: 'x', class_note: '附', home: '', kit_free: [{ id: 'a', qty: 2, gender: ['zz'] }, { id: 'b', qty: 1, gender: [] }], suggested: { bridge: 'a', cyber: [{ blueprint: 'b' }], gear: [{ id: 'a', qty: 3 }] } }, (id) => (id === 'a' ? '甲' : undefined), ['b'])
    expect([r.kitFree, r.suggested, r.startFurniture, r.note]).toEqual([['甲×2（zz）', 'b'], [{ label: '橋', items: ['甲'] }, { label: '義體', items: ['b'] }, { label: '裝備', items: ['甲×3'] }], ['b'], '附'])
  })
})

describe('AI 工坊的跳轉與計數器（UI 15 節；M7-ui-editor-graph）', () => {
  const ctx = c({ tasks: new Map([['narrate', {}]]), targets: [] })
  it('檢查的每一種位置都跳得到；認不得的不丟錯', () => {
    const set = c({ regex: [{ id: 'r1' }], custom: [{ id: 'c1' }] })
    const j = (path: string, o: object = {}) => { const r = W.jumpOf(c({ path, ...o }), set, ctx); return [r.cat, r.sub, r.focus, r.side].filter(Boolean).join(' ') }
    expect(['preview.x', 'hard', 'hard.a', 'styles[0]', 'shared.a', 'vars.a', 'regex[0].x', 'regex[9]', 'imported', 'clean.x', 'custom[0].x', 'custom[9]', 'basedOn', 'zz'].map((p) => j(p))).toEqual(['task preview', 'shared hard hard-switches', 'shared hard hard-switches', 'shared style', 'shared blocks', 'shared blocks', 'shared regex regex-r1', 'shared regex', 'shared st', 'shared regex clean-list', 'shared custom custom-c1', 'shared custom', 'compare', 'task'])
    expect([j('styles[0]', { section: 's' }), j('shared.a', { section: 's' }), j('custom[0]', { section: 's' }), j('tasks.t.pre', { task: 't' }), j('tasks.t.x', { task: 'text:a.b', section: 's' }), j('tasks.t', { task: 't' }), W.jumpOf(c({ path: 'regex[0]' }), null, ctx).focus]).toEqual(['shared style style-s', 'shared blocks shared-s', 'shared custom custom-s', 'task pre-t', 'task sec-text_a_b-s', 'task', undefined])
  })
  it('建議指到的那一塊；匯出檔名', () => {
    expect(['tasks.t.section.s', 'tasks.t.post', 'shared.a', 'styles.s.name', 'custom.c', 'zz'].map((b) => { const r = W.jumpOfBlock(b); return `${r.cat} ${r.key ?? ''} ${r.focus ?? ''}` })).toEqual(['task t sec-t-s', 'task t post-t', 'shared  shared-a', 'shared  style-s', 'shared  custom-c', 'compare  '])
    expect([W.exportFileName('我的 組/版:1'), W.exportFileName(' // '), W.exportFileName('')]).toEqual(['我的_組_版_1.cpp-promptset.json', 'promptset.cpp-promptset.json', 'promptset.cpp-promptset.json'])
  })
  it('計數器：沒人寫、沒人讀、沒宣告卻有人用、同一筆的欄位合成一項', () => {
    const r = counterRows(c({ view: { kinds: {} }, counterWriters: new Map(), counterReaders: new Map(), undeclaredCounters: [{ name: 'z', msg: '沒宣告', writers: [{ kind: 'quest', id: 'q', path: 'a' }, { kind: 'quest', id: 'q', path: 'a' }, { kind: 'quest', id: 'q', path: 'b' }], readers: [] }] }))
    expect(r).toEqual([{ id: 'z', name: 'z', declared: false, writers: [{ kind: 'quest', id: 'q', paths: ['a', 'b'] }], readers: [], unwritten: false, unread: true, note: '沒宣告' }])
    expect(counterRows(c({ view: { kinds: {} }, undeclaredCounters: [] }))).toEqual([])
  })
})
