// 驗收測試：0ew-2 委託副本大修・探索（守衛的視線距離、遭遇卡與它的動作、一組守衛、每一筆警戒的原因、給畫面的守衛與門）。
// 工單：dev/work/0ew-2-explore.md；ext 的鍵與形狀、視圖的欄位、對帳的算法照 dev/adr/0111（第四～六節）。
// 規格：SITES 12.5 節（「守衛」「被看到」「走到守衛旁邊」「什麼時候開戰」「一次走好幾格」「警戒從哪來」「黑暗」）；DATA 9.5 節（explore_rule）。
// 不變式 3027～3029：寫在下面三條的標題裡（強攻一定先有遭遇卡；一組守衛一場；alert_log 加總等於警戒的變化）。
// 已從 engine/tests/pending/ 搬過來（0ew-2 完成）。call() 是當初 explore 還沒匯出時的防護，現在函式都在，留著不改測試的寫法。
//
// 內容一律用測試自帶的假資料：三張小圖（nook、hall、hall_dark）加 DATA 9.3 節那張小辦公室（office）。
// 擲骰的測試不假設骰面：先算純函式的草稿看結果，挑到要的那個種子再提交（M2-explore 的做法）。

import { describe, expect, it } from 'vitest'
import type { Actor, Change, ContentPack, Feature, ReportDraft, SheetDef, SpecialMapEntry } from '../../src'
import { ActionBlocked, Sheet, chebyshev, checkPassChance, meterOf, sightCells } from '../../src'
import * as explore from '../../src/features/explore'
import { TEST_COMBAT, enemyUnit, makeActor, makeGame, playOut, testWeapon } from '../../src/testkit'

type Pt = [number, number]
type Rec = Record<string, unknown>

// ---- dev/adr/0111 第五節：explore 給畫面的視圖（最少要有的欄位） ----

interface ContactView {
  how: 'seen' | 'near' | 'ask' | 'direct'
  title: string
  group: string
  name: string
  why: string | null
  faction: string | null
  foes: Array<{ name: string; grade: number | null; count: number }>
  by: string
  zone: string | null
  found: string
  first: 'foe' | 'ally' | null
  reinforce: number
  choices: Array<{ id: 'engage' | 'slip' | 'pass' | 'back' | 'cancel'; label: string; block: string | null }>
}
interface MemberView {
  post: string; sheet: string; at: Pt; patrol: boolean; count: number; range: number
  sight: Pt[]; route: Pt[]; next: Pt | null; nextZone: string | null
  seesYou: boolean; waved: boolean; gone: boolean
}
interface GroupView { id: string; name: string; why: string | null; faction: string | null; beaten: boolean; slipped: boolean; members: MemberView[] }
interface DoorWay {
  how: 'pick' | 'break' | 'hack' | 'key' | 'control'; label: string
  dc: number | null; bonus: number | null; chance: number | null; alert: number; block: string | null; where: string | null
}
interface DoorView { at: Pt; name: string; locked: boolean; opened: string | null; ways: DoorWay[] }

type Fn = (...a: unknown[]) => unknown
const X = explore as unknown as Record<string, Fn | undefined>
function call<T>(name: string, ...a: unknown[]): T {
  const f = X[name]
  if (typeof f !== 'function') throw new Error(`explore 還沒有匯出 ${name}（0ew-2）`)
  return f(...a) as T
}

// ---- 假資料 ----

/** 小房間：入口 E1 (0,1)；崗位 G1 (6,1) 單獨一區 b（只看得到 (6,2)、(6,3)），左邊 (5,1) 是 a 區——走到那裡是「在旁邊、沒被看到」。
 *  G2 (7,4) 在 c 區、照路線 c → d 巡邏（d 的落點是 (5,4)）；S1 (1,4) 是 d 區的監視器；遭遇點 !1 (2,3)、!2 (8,2)。 */
const NOOK: SheetDef = {
  id: 'nook', name: '小房間', size: [10, 6],
  layout: ['##########', 'E.....G..#', '#.......2#', '#.1......#', '#S.....G.#', '##########'],
  zones: ['##########', 'aaaaaabccc', 'aaaaaabccc', 'aaaaaabccc', 'ddddddcccc', '##########'],
  zone_names: { a: '前廳', b: '門口', c: '倉庫', d: '後面' },
  cells: [
    { id: 'E1', at: [0, 1], mark: 'E', name: '側門' },
    { id: 'G1', at: [6, 1], mark: 'G', name: '門口的崗位' },
    { id: 'G2', at: [7, 4], mark: 'G', name: '倉庫的崗位' },
    { id: 'S1', at: [1, 4], mark: 'S', name: '後面的監視器' },
  ],
  spots: [{ id: '!1', at: [2, 3], cover: 'medium' }, { id: '!2', at: [8, 2], cover: 'medium' }],
  patrols: [{ guard: 'G2', route: ['c', 'd'] }],
}
/** 一條長走廊（全部 a 區）：入口 (0,2)、崗位 G1 在最右邊 (10,2)。走到 x = 7 剛好 3 格、x = 6 是 4 格。 */
const HALL: SheetDef = {
  id: 'hall', name: '長走廊', size: [12, 5],
  layout: ['############', '#........1.#', 'E.........G#', '#2.........#', '############'],
  zones: ['############', 'aaaaaaaaaaa#', 'aaaaaaaaaaa#', 'aaaaaaaaaaa#', '############'],
  zone_names: { a: '走廊' },
  cells: [{ id: 'E1', at: [0, 2], mark: 'E', name: '入口' }, { id: 'G1', at: [10, 2], mark: 'G', name: '走廊盡頭' }],
  spots: [{ id: '!1', at: [9, 1], cover: 'medium' }, { id: '!2', at: [1, 3], cover: 'medium' }],
}
/** 同一條走廊，沒有燈（SITES 第 11 節的暗）。 */
const HALL_DARK: SheetDef = { ...HALL, id: 'hall_dark', name: '沒有燈的走廊', dark: true }
/** DATA 9.3 節那張小辦公室（M2-explore 用的同一份：(3,5) 多放一個保險箱 $）。 */
const OFFICE: SheetDef = {
  id: 'office', name: '二樓的辦公室', size: [9, 9],
  layout: ['####=E###', '#TOT#.OS#', '#.2.%G1.#', '#DC.#o.o#', '######+##', '#T&$#.GS#', 'E...%.O.#', '#X..#C.K#', '######E##'],
  zones: ['####bb###', '#ccc#bbb#', '#ccccbbb#', '#ccc#bbb#', '######a##', '#ddd#aaa#', 'dddddaaa#', '#ddd#aaa#', '######a##'],
  zone_names: { a: '接待區', b: '開放座位', c: '主管室', d: '茶水間與後門' },
  cells: [
    { id: 'E1', at: [5, 0], mark: 'E', kind: 'window', name: '二樓的窗' },
    { id: 'E2', at: [0, 6], mark: 'E', kind: 'back', name: '後門（茶水間旁的防火門）' },
    { id: 'E3', at: [6, 8], mark: 'E', kind: 'front', name: '正門' },
    { id: 'T1', at: [1, 1], mark: 'T', name: '牆上的保險櫃' }, { id: 'T2', at: [3, 1], mark: 'T', name: '主管室的辦公桌' }, { id: 'T3', at: [1, 5], mark: 'T', name: '茶水間後面的檔案間' },
    { id: 'D1', at: [1, 3], mark: 'D', name: '主管室的終端下方的網路孔' },
    { id: 'C1', at: [2, 3], mark: 'C', name: '主管室的控制面板' },
    { id: '$1', at: [3, 5], mark: '$', name: '檔案間的小保險箱' },
    { id: '&1', at: [2, 5], mark: '&', name: '檔案間（人質放在這裡）' },
    { id: 'C2', at: [5, 7], mark: 'C', name: '接待區的控制面板' },
    { id: 'K1', at: [7, 7], mark: 'K', name: '接待區的員工外套掛架' },
    { id: 'G1', at: [5, 2], mark: 'G', name: '主管室門口' }, { id: 'G2', at: [6, 5], mark: 'G', name: '接待櫃檯' },
    { id: 'X1', at: [1, 7], mark: 'X', name: '後門' },
    { id: 'S1', at: [7, 1], mark: 'S', name: '開放座位的監視器' }, { id: 'S2', at: [7, 5], mark: 'S', name: '接待區的監視器' },
  ],
  spots: [{ id: '!1', at: [6, 2], cover: 'dense' }, { id: '!2', at: [2, 2], cover: 'one_sided' }],
  controls: [
    { id: 'C1', at: [2, 3], zones: ['c', 'd'], node: 'cn_back_half', devices: ['light', 'safe_lock'] },
    { id: 'C2', at: [5, 7], zones: ['a', 'b'], node: 'cn_front_half', devices: ['door', 'camera'] },
  ],
  patrols: [{ guard: 'G2', route: ['a', 'b', 'a', 'd'] }],
}
const MAP = { id: 'map_0ew2', kind: 'test_0ew2', size: [12, 9], sheets: [NOOK, HALL, HALL_DARK, OFFICE] } as unknown as SpecialMapEntry
const PACK: ContentPack = { id: 'explore_0ew2', content: { special_map: [MAP] } }

// 主角要有武器；STRONG 的潛行、撬鎖都很強（只有自然 1 會失敗）；WEAK 是預設的十點、沒有基本功
const GEAR = { id: 'test_gear', install(k: { battle: { loadout(o: string, fn: () => unknown): void } }) { k.battle.loadout('test_gear', () => ({ weapons: [testWeapon('pistol', 5)] })) } }
const STRONG = { attrs: { tech: 20, intellect: 20, body: 20, reflex: 20 }, skills: { mechanics: 5, interface: 5, athletics: 5, stealth: 5 } }
/** 隊上的夥伴：反應 10、沒有潛行（對 DC 12 大約一半過） */
const ALLY: Actor = makeActor({ id: 'ally', name: '夥伴', role: 'companion' })
/** 有燈：視野拉到 5（SITES 第 11 節的 light_if） */
const LAMP: Feature = { id: 'lamp', install: (k) => k.grid.lightOf('lamp', () => 5) }
const foe = () => ({ from: 'unit', unit: enemyUnit('minion', 1, { hp: { now: 1, max: 45 }, evade: -30 }) as unknown as Rec })

const NAME = '欠租人找來的兩個打手'
const WHY = '欠租的人找了街上的打手看門'
/** ext.guards 的一組（dev/adr/0111 第四節的新形狀）：posts 是 [G 的 id, 人數]，foes 的人數是人數的加總 */
const group = (posts: Array<[string, number]>, o: { name?: string | null; why?: string | null } = {}) => ({
  foes: Array.from({ length: posts.reduce((s, [, n]) => s + n, 0) }, foe), faction: 'hizakura',
  ...(o.name === null ? {} : { name: o.name ?? NAME }), ...(o.why === null ? {} : { why: o.why ?? WHY }),
  members: posts.map(([post, count]) => ({ post, count })),
})

interface Opts { sheet?: string; at?: string | Pt; ext?: Rec; seed?: number; pc?: Rec; actors?: Actor[]; features?: Feature[]; content?: ContentPack[] }
function setup(o: Opts = {}) {
  const t = makeGame({
    seed: o.seed, features: [explore.exploreFeature, TEST_COMBAT, GEAR as never, ...(o.features ?? [])], content: [PACK, ...(o.content ?? [])],
    pc: (o.pc ?? STRONG) as never, ...(o.actors ? { actors: o.actors } : {}),
  })
  t.game.enterMap('map_0ew2', { sheet: o.sheet ?? 'nook', ...(o.at ? { at: o.at } : {}), ...(o.ext ? { ext: o.ext } : {}) })
  return t.game
}
type G = ReturnType<typeof setup>

const contactView = (g: G) => call<ContactView | null>('contactView', g.k, g.state)
const contactAct = (g: G, choice: string) => call<ReportDraft>('contactAct', g.k, g.state, choice)
const askGuard = (g: G, member: string) => call<ReportDraft>('askGuard', g.k, g.state, member)
const waitTurn = (g: G) => call<ReportDraft>('waitTurn', g.k, g.state)
const guardView = (g: G) => call<GroupView[]>('guardView', g.k, g.state)
const doorView = (g: G, at: Pt) => call<DoorView | null>('doorView', g.k, g.state, at)

const sheetOf = (g: G) => g.state.maps.at!.sheet
const alertOf = (g: G) => meterOf(g.k, g.state, 'alert', 'm1')
const extOf = (g: G) => (g.state.maps.instances.m1!.ext ?? {}) as Rec
const contactOf = (g: G) => extOf(g).contact as Rec | undefined
const logOf = (g: G) => (extOf(g).alert_log ?? []) as Array<{ why: string; n: number; text: string; sheet?: string; zone?: string; steps?: number }>
const logSum = (g: G) => logOf(g).reduce((s, e) => s + e.n, 0)
const cellsOf = (g: G) => g.state.maps.instances.m1!.sheets[sheetOf(g)]?.cells ?? {}
const moversOf = (g: G) => (g.state.maps.instances.m1!.sheets[sheetOf(g)]?.movers ?? {}) as Record<string, { at: Pt; leg: number; gone?: boolean }>
const at = (g: G): Pt => [g.state.maps.at!.x, g.state.maps.at!.y]
const commit = (g: G, changes: Change[], summary = '測試') => g.commit({ kind: 'system', action: 'test', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary } })
const stand = (g: G, x: number, y: number) => commit(g, [{ op: 'map.at', to: { map: 'm1', sheet: sheetOf(g), x, y } }])
const setAlert = (g: G, set: number, summary = '測試') => commit(g, [{ op: 'meter', kind: 'alert', key: 'm1', set }], summary)
const actions = (r: { reports: Array<{ action?: string }> }) => r.reports.map((x) => x.action)
const foesIn = (g: G) => Object.values(g.battle!.units).filter((u) => u.side === 'foe')
/** 開戰那一份報告裡每一個「佔了先機」的那一方 */
const edges = (reports: Array<{ timeline: Array<{ data?: unknown }> }>) => reports.flatMap((r) => r.timeline).map((b) => (b.data as { edge?: string } | undefined)?.edge).filter((e): e is string => !!e)
/** 從 nook 的入口走到 (5,1)：G1 的旁邊（a 區，G1 在 b 區看不到） */
const sneakUp = (g: G) => g.gridMove([5, 1])

describe('0ew-2 探索：守衛看多遠（SITES 12.5 節「被看到」「黑暗」；DATA 9.5 節；dev/adr/0111 第二節）', () => {
  it('站崗 3 格：走到 4 格外沒事，走到 3 格（潛行時）警戒 +5；斜的也算一格', () => {
    const g = setup({ sheet: 'hall', ext: { stealth: true, guards: { main: group([['G1', 1]]) } } })
    g.gridMove([6, 2])
    expect(alertOf(g)).toBe(0)
    g.gridMove('east') // (7,2)：和 (10,2) 差 3
    expect(alertOf(g)).toBe(5)
    expect(contactOf(g)).toBeUndefined()
    const diag = setup({ sheet: 'hall', ext: { stealth: true, guards: { main: group([['G1', 1]]) } } })
    diag.gridMove([7, 3]) // 斜的：x 差 3、y 差 1 → 3 格
    expect(alertOf(diag)).toBe(5)
  })

  it('黑暗減 1：沒有燈的走廊 3 格看不到、2 格看得到；隊上有光不減', () => {
    const dark = setup({ sheet: 'hall_dark', ext: { stealth: true, guards: { main: group([['G1', 1]]) } } })
    dark.gridMove([7, 2])
    expect(alertOf(dark)).toBe(0)
    dark.gridMove('east') // (8,2)：2 格
    expect(alertOf(dark)).toBe(5)
    const lit = setup({ sheet: 'hall_dark', features: [LAMP], ext: { stealth: true, guards: { main: group([['G1', 1]]) } } })
    lit.gridMove([7, 2])
    expect(alertOf(lit)).toBe(5)
  })

  it('guardView：站崗的 range 3、巡邏的 range 2，sight 就是核心的 sightCells；黑暗時各減 1', () => {
    const g = setup({ ext: { guards: { main: group([['G1', 1], ['G2', 1]]) } } })
    const [main] = guardView(g)
    const post = main!.members.find((m) => m.post === 'G1')!
    const patrol = main!.members.find((m) => m.post === 'G2')!
    expect(post).toMatchObject({ patrol: false, range: 3, at: [6, 1], sheet: 'nook' })
    expect(patrol).toMatchObject({ patrol: true, range: 2, at: [7, 4], sheet: 'nook' })
    const sheet = new Sheet(NOOK)
    expect(post.sight).toEqual(sightCells(sheet, [6, 1], 3))
    expect(patrol.sight).toEqual(sightCells(sheet, [7, 4], 2))
    for (const m of [post, patrol]) for (const c of m.sight) expect(chebyshev(c, m.at)).toBeLessThanOrEqual(m.range)
    const dark = setup({ sheet: 'hall_dark', ext: { guards: { main: group([['G1', 1]]) } } })
    expect(guardView(dark)[0]!.members[0]!.range).toBe(2)
  })

  it('explore_rule 的 default 蓋得過預設（站崗 5 格）；數字超出範圍載入時擋下', () => {
    const rule: ContentPack = { id: 'rule_0ew2', content: { explore_rule: [{ id: 'default', name: '探索規則', sight_post: 5 }] } }
    const g = setup({ sheet: 'hall', content: [rule], ext: { stealth: true, guards: { main: group([['G1', 1]]) } } })
    expect(g.k.content.isOverridable('explore_rule')).toBe(true)
    g.gridMove([5, 2]) // 5 格
    expect(alertOf(g)).toBe(5)
    expect(guardView(g)[0]!.members[0]!.range).toBe(5)
    const bad: ContentPack = { id: 'bad_0ew2', content: { explore_rule: [{ id: 'default', name: '探索規則', sight_post: 12 }] } }
    expect(() => setup({ sheet: 'hall', content: [bad] })).toThrow()
  })
})

describe('0ew-2 探索：遭遇卡（SITES 12.5 節「什麼時候開戰」；dev/adr/0111 第四節）', () => {
  it('不變式 3027：強攻被看到：停在被看到的那一格、ext.contact.how 是 seen，這一步沒有戰鬥；contact 待選時走路被擋、巡邏不動', () => {
    const g = setup({ sheet: 'hall', ext: { guards: { main: group([['G1', 1]]) } } })
    const r = g.gridMove([9, 2])
    expect(actions(r)).toEqual(['grid.move'])
    expect(g.battle).toBeNull()
    expect(at(g)[0]).toBe(7)
    expect(contactOf(g)).toMatchObject({ group: 'main', by: 'G1', how: 'seen', at: [10, 2] })
    expect(g.gridMove('east')).toEqual({ status: 'refused', reason: '先決定要不要動手。', reports: [] })
    expect(g.gridMove([1, 2])).toEqual({ status: 'refused', reason: '先決定要不要動手。', reports: [] })
    // 巡邏不動：nook 的 G2 是同一組的巡邏
    const p = setup({ ext: { guards: { main: group([['G1', 1], ['G2', 1]]) } } })
    sneakUp(p)
    expect(contactOf(p)).toMatchObject({ how: 'near', by: 'G1' })
    const movers = JSON.stringify(moversOf(p))
    expect(p.gridMove('west')).toMatchObject({ status: 'refused', reason: '先決定要不要動手。' })
    expect(() => waitTurn(p)).toThrow('先決定要不要動手。')
    expect(() => askGuard(p, 'G1')).toThrow('先決定要不要動手。')
    expect(JSON.stringify(moversOf(p))).toBe(movers)
  })

  it('走到旁邊、他沒看到你：near，back 是走進來之前那一格；卡片寫是誰、為什麼、誰佔先機、三個選項', () => {
    const g = setup({ ext: { guards: { main: group([['G1', 1]]) } } })
    expect(actions(sneakUp(g))).toEqual(['grid.move'])
    expect(at(g)).toEqual([5, 1])
    expect(contactOf(g)).toEqual({ group: 'main', by: 'G1', how: 'near', at: [6, 1], back: [4, 1] })
    const v = contactView(g)!
    expect(v).toMatchObject({ how: 'near', title: '你們摸到他們旁邊', group: 'main', name: NAME, why: WHY, faction: 'hizakura', by: 'G1', zone: '門口', first: 'ally', reinforce: 0 })
    expect(v.found).toBeTruthy()
    expect(v.foes.reduce((s, f) => s + f.count, 0)).toBe(1)
    expect(v.choices.map((c) => [c.id, c.label])).toEqual([['engage', '開戰'], ['slip', '潛行繞過'], ['back', '退開']])
    expect(v.choices.every((c) => c.block === null)).toBe(true)
  })

  it('被發現了：只有開戰；這一場真的給了對方先機才寫「對方佔先機」（守備踩過點的沒有；v0.1.9 H10）', () => {
    const line = (g: G): string => g.state.reports.filter((r) => r.action === 'grid.move').at(-1)!.outcome.summary
    const g = setup({ sheet: 'hall', ext: { edge: 'foe', guards: { main: group([['G1', 1]]) } } })
    g.gridMove([9, 2])
    const v = contactView(g)!
    expect(v).toMatchObject({ how: 'seen', title: '被發現了', first: 'foe' })
    expect(v.choices.map((c) => [c.id, c.label])).toEqual([['engage', '開戰']])
    expect(line(g)).toContain('對方佔先機。')
    expect(edges(g.commit(contactAct(g, 'engage'))).every((x) => x === 'foe')).toBe(true)
    const even = setup({ sheet: 'hall', ext: { guards: { main: group([['G1', 1]]) } } })
    even.gridMove([9, 2])
    expect(contactView(even)).toMatchObject({ how: 'seen', first: null })
    expect(line(even)).toContain('被發現了')
    expect(line(even)).not.toMatch(/先機|先手/)
    expect(edges(even.commit(contactAct(even, 'engage')))).toEqual([])
  })

  it('開戰：seen 帶 pre.spotted；near 帶我方先機（edge ally）、不帶 pre.spotted；origin 帶 group、members 與 foe', () => {
    const seen = setup({ sheet: 'hall', ext: { guards: { main: group([['G1', 1]]) } } })
    seen.gridMove([9, 2])
    const d = contactAct(seen, 'engage')
    expect(d.action).toBe('grid.contact')
    const r1 = seen.commit(d)
    expect(r1.map((x) => x.action)).toContain('battle.start')
    expect(seen.battle!.origin.ext).toMatchObject({ map: 'm1', sheet: 'hall', guard: 'G1', group: 'main', members: ['G1'], pre: { spotted: true }, foe: { name: NAME, why: WHY } })
    expect(contactOf(seen)).toBeUndefined()

    const near = setup({ ext: { edge: 'foe', guards: { main: group([['G1', 1]]) } } })
    sneakUp(near)
    const r2 = near.commit(contactAct(near, 'engage'))
    expect(near.battle).not.toBeNull()
    expect((near.battle!.origin.ext as Rec).pre).toBeUndefined()
    const e = edges(r2)
    expect(e.length).toBeGreaterThan(0)
    expect(e.every((x) => x === 'ally')).toBe(true)
  })

  it('潛行過了被看到：每個守衛一次警戒 +5、寫一筆 seen 的原因，不跳卡', () => {
    const g = setup({ sheet: 'hall', ext: { stealth: true, guards: { main: group([['G1', 1]]) } } })
    g.gridMove([7, 2])
    expect(alertOf(g)).toBe(5)
    expect(contactOf(g)).toBeUndefined()
    expect(extOf(g).seen_by).toEqual(['G1'])
    expect(logOf(g).at(-1)).toMatchObject({ why: 'seen', n: 5 })
    g.gridMove('east')
    expect(alertOf(g)).toBe(5)
  })

  it('潛行過了走到旁邊：ask（先動手／繞過去）；選繞過去之後同一個人不再問；他那一格走不進去', () => {
    const g = setup({ ext: { stealth: true, guards: { main: group([['G1', 1]]) } } })
    sneakUp(g)
    expect(contactOf(g)).toMatchObject({ how: 'ask', by: 'G1' })
    const v = contactView(g)!
    expect(v).toMatchObject({ title: '要先動手嗎', first: 'ally' })
    expect(v.choices.map((c) => [c.id, c.label])).toEqual([['engage', '先動手'], ['pass', '繞過去']])
    g.commit(contactAct(g, 'pass'))
    expect(contactOf(g)).toBeUndefined()
    expect(extOf(g).waved).toEqual(['G1'])
    g.gridMove('west')
    g.gridMove('east')
    expect(at(g)).toEqual([5, 1])
    expect(contactOf(g)).toBeUndefined()
    expect(g.gridMove('east')).toEqual({ status: 'refused', reason: `${NAME}擋在那裡。`, reports: [] })
  })

  it('點守衛那一格（askGuard）：沒有待選的卡、他在旁邊才可以；選項是先動手／算了，算了之後人不動', () => {
    const g = setup({ ext: { stealth: true, guards: { main: group([['G1', 1]]) } } })
    expect(() => askGuard(g, 'G1')).toThrow(ActionBlocked) // 不在旁邊
    sneakUp(g)
    g.commit(contactAct(g, 'pass'))
    const d = askGuard(g, 'G1')
    expect(d.action).toBe('grid.ask')
    g.commit(d)
    expect(contactOf(g)).toMatchObject({ how: 'ask', by: 'G1', asked: true })
    expect(contactView(g)!.choices.map((c) => [c.id, c.label])).toEqual([['engage', '先動手'], ['cancel', '算了']])
    g.commit(contactAct(g, 'cancel'))
    expect(contactOf(g)).toBeUndefined()
    expect(at(g)).toEqual([5, 1])
  })

  it('代勞：ext.direct 而且進圖那一格就在守衛旁邊——進圖那一步跳「要先動手嗎」，只有先動手，我方佔先機', () => {
    const g = setup({ at: [5, 1], ext: { direct: true, guards: { main: group([['G1', 1]]) } } })
    const d = explore.arrive(g.k, g.state)
    expect(d).not.toBeNull()
    g.commit(d!)
    expect(contactOf(g)).toMatchObject({ how: 'direct', by: 'G1' })
    expect(contactView(g)!.choices.map((c) => [c.id, c.label])).toEqual([['engage', '先動手']])
    const r = g.commit(contactAct(g, 'engage'))
    expect(edges(r).every((x) => x === 'ally')).toBe(true)
    expect((g.battle!.origin.ext as Rec).pre).toBeUndefined()
  })

  it('0in：代勞而且潛行或交涉已經過了（ext.stealth）——進圖那一步不硬開打：問「要先動手嗎」，有「先動手」與「繞過去」兩個選項', () => {
    const g = setup({ at: [5, 1], ext: { direct: true, stealth: true, guards: { main: group([['G1', 1]]) } } })
    const d = explore.arrive(g.k, g.state)
    expect(d).not.toBeNull()
    g.commit(d!)
    expect(contactOf(g)).toMatchObject({ how: 'ask', by: 'G1' })
    expect(contactView(g)!.choices.map((c) => c.id)).toEqual(['engage', 'pass'])
  })

  it('退開：回到走進來之前那一格、卡片清掉', () => {
    const g = setup({ ext: { guards: { main: group([['G1', 1]]) } } })
    sneakUp(g)
    g.commit(contactAct(g, 'back'))
    expect(at(g)).toEqual([4, 1])
    expect(contactOf(g)).toBeUndefined()
    expect(g.battle).toBeNull()
  })

  it('潛行繞過：全隊每個人擲一次，都過才過；過了擦身而過（看得到、在旁邊都不跳卡），走遠了才拿掉；沒過開戰、對方佔先機', () => {
    const opts = { actors: [ALLY], ext: { dc_base: 12, guards: { main: group([['G1', 1]]) } } }
    const outcome = (g: G): 'both' | 'ally_fail' | 'other' => {
      sneakUp(g)
      const d = contactAct(g, 'slip')
      const rolls = d.timeline.filter((b) => b.roll)
      expect(rolls.map((b) => b.actor).sort()).toEqual(['ally', 'pc'])
      const ok = (id: string) => { const r = rolls.find((b) => b.actor === id)!.roll!; return r.degree === 'success' || r.degree === 'critical' }
      return ok('pc') && ok('ally') ? 'both' : ok('pc') ? 'ally_fail' : 'other'
    }
    const seedFor = (want: string): number => {
      for (let seed = 1; seed <= 200; seed++) if (outcome(setup({ ...opts, seed })) === want) return seed
      throw new Error(`找不到 ${want} 的種子`)
    }
    // 都過：擦身而過
    const pass = setup({ ...opts, seed: seedFor('both') })
    sneakUp(pass)
    const r = pass.commit(contactAct(pass, 'slip'))
    expect(r.map((x) => x.action)).not.toContain('battle.start')
    expect(contactOf(pass)).toBeUndefined()
    expect(extOf(pass).slipped).toEqual(['main'])
    pass.gridMove('south') // (5,2)：斜角
    pass.gridMove('east') // (6,2)：G1 看得到
    expect(contactOf(pass)).toBeUndefined()
    pass.gridMove('east') // (7,2)
    pass.gridMove('east') // (8,2)：看不到、也不在旁邊 → 拿掉
    expect(extOf(pass).slipped ?? []).toEqual([])
    pass.gridMove('west')
    pass.gridMove('west') // 回到 (6,2)：又被看到
    expect(contactOf(pass)).toMatchObject({ how: 'seen', by: 'G1' })
    // 夥伴沒過：開戰，對方佔先機
    const fail = setup({ ...opts, seed: seedFor('ally_fail') })
    sneakUp(fail)
    const r2 = fail.commit(contactAct(fail, 'slip'))
    expect(fail.battle).not.toBeNull()
    expect(edges(r2).length).toBeGreaterThan(0)
    expect(edges(r2).every((x) => x === 'foe')).toBe(true)
  })

  it('增援：警戒 ≥ 60 而且還沒加過，卡片寫多幾個，開戰時加進去', () => {
    const g = setup({ ext: { reinforce: [foe(), foe()], guards: { main: group([['G1', 1]]) } } })
    setAlert(g, 60)
    sneakUp(g)
    expect(contactView(g)!.reinforce).toBe(2)
    g.commit(contactAct(g, 'engage'))
    expect(foesIn(g)).toHaveLength(3)
  })
})

describe('0ew-2 探索：一組守衛（SITES 12.5 節「守衛」；dev/adr/0111 第四節）', () => {
  it('不變式 3028：一組兩個人：崗位的那一個觸發與巡邏的那一個觸發都是同一場（兩個人都在）；打完兩個人都不在地圖上', async () => {
    const byPost = setup({ ext: { guards: { main: group([['G1', 1], ['G2', 1]]) } } })
    sneakUp(byPost)
    byPost.commit(contactAct(byPost, 'engage'))
    expect(foesIn(byPost)).toHaveLength(2)
    expect(byPost.battle!.origin.ext).toMatchObject({ group: 'main', members: ['G1', 'G2'], guard: 'G1' })
    expect(playOut(byPost).outcome).toBe('win')
    await byPost.finishBattle()
    expect(cellsOf(byPost)['6,1']).toMatchObject({ used: true })
    expect(moversOf(byPost).G2).toMatchObject({ gone: true })
    expect(guardView(byPost)[0]).toMatchObject({ id: 'main', beaten: true })

    // 巡邏的 G2 從 (6,4) 走到 (5,4)，和站在 (4,4) 的你同在 d 區、只差 1 格
    const byPatrol = setup({ ext: { guards: { main: group([['G1', 1], ['G2', 1]]) } } })
    stand(byPatrol, 4, 4)
    commit(byPatrol, [{ op: 'map.sheet', map: 'm1', sheet: 'nook', movers: { G2: { at: [6, 4], leg: 1 } } } as Change])
    const w = waitTurn(byPatrol)
    expect(w.action).toBe('grid.wait')
    byPatrol.commit(w)
    expect(moversOf(byPatrol).G2!.at).toEqual([5, 4])
    expect(contactOf(byPatrol)).toMatchObject({ group: 'main', by: 'G2' })
    byPatrol.commit(contactAct(byPatrol, 'engage'))
    expect(foesIn(byPatrol)).toHaveLength(2)
    expect(byPatrol.battle!.origin.ext).toMatchObject({ group: 'main', guard: 'G2', patrol: true })
  })

  it('舊格式（鍵是 G 的 id、沒有 members）讀成一組、一個成員；沒有名字就不帶 foe', () => {
    const g = setup({ ext: { guards: { G1: { foes: [foe(), foe()], faction: 'hizakura' } } } })
    sneakUp(g)
    expect(contactOf(g)).toMatchObject({ group: 'G1', by: 'G1', how: 'near' })
    const [old] = guardView(g)
    expect(old).toMatchObject({ id: 'G1' })
    expect(old!.members).toEqual([expect.objectContaining({ post: 'G1', count: 2, patrol: false })])
    g.commit(contactAct(g, 'engage'))
    expect(foesIn(g)).toHaveLength(2)
    expect((g.battle!.origin.ext as Rec).foe).toBeUndefined()
  })

  it('guardView：每一組的名字、交代、勢力；每個成員的位置、站崗或巡邏、人數、下一步與接下來往哪一區；沒放人的 G 不列', () => {
    const g = setup({ ext: { guards: { main: group([['G1', 2], ['G2', 1]]) } } })
    const v = guardView(g)
    expect(v).toHaveLength(1)
    expect(v[0]).toMatchObject({ id: 'main', name: NAME, why: WHY, faction: 'hizakura', beaten: false, slipped: false })
    const [post, patrol] = [v[0]!.members.find((m) => m.post === 'G1')!, v[0]!.members.find((m) => m.post === 'G2')!]
    expect(post).toMatchObject({ count: 2, patrol: false, next: null, route: [], seesYou: false, waved: false, gone: false })
    expect(patrol).toMatchObject({ count: 1, patrol: true, next: [6, 4], nextZone: '後面' })
    expect(patrol.route.length).toBeGreaterThan(0)
    expect(patrol.route[0]).toEqual([6, 4])
    const none = setup({ ext: { guards: { main: group([['G1', 1]]) } } })
    expect(guardView(none)[0]!.members.map((m) => m.post)).toEqual(['G1'])
  })
})

describe('0ew-2 探索：等一格（SITES 12.5 節「巡邏」）', () => {
  it('原地等一拍：巡邏的人走一格；沒有移動所以不算監視器的警戒', () => {
    const g = setup({ ext: { guards: { main: group([['G2', 1]]) } } })
    stand(g, 2, 4) // d 區：S1 拍得到
    g.commit(waitTurn(g))
    expect(moversOf(g).G2!.at).toEqual([6, 4])
    expect(alertOf(g)).toBe(0)
    expect(at(g)).toEqual([2, 4])
    g.gridMove('east') // 走一格才算
    expect(alertOf(g)).toBe(2)
  })
})

describe('0ew-2 探索：每一筆警戒的原因（SITES 12.5 節「警戒從哪來」；dev/adr/0111 第六節）', () => {
  it('不變式 3029：alert_log 每一筆的 n 加總等於警戒的變化：監視器同一區連續合成一筆、別人加的寫 other、夾值之後的實際量', () => {
    const g = setup({ ext: { guards: { main: group([['G1', 1]]) } } })
    stand(g, 2, 4)
    g.gridMove('east')
    g.gridMove('east')
    expect(alertOf(g)).toBe(4)
    expect(logOf(g)).toEqual([expect.objectContaining({ why: 'camera', n: 4, steps: 2, sheet: 'nook', zone: 'd' })])
    expect(logOf(g)[0]!.text).toContain('後面')
    commit(g, [{ op: 'meter', kind: 'alert', key: 'm1', delta: 7 }], '外面有人報警。')
    expect(logOf(g).at(-1)).toEqual({ why: 'other', n: 7, text: '外面有人報警。' })
    setAlert(g, 99, '事件把警戒拉滿了。')
    expect(logOf(g).at(-1)).toMatchObject({ why: 'other', n: 88 })
    g.gridMove('east') // 監視器 +2，夾在 100：實際 +1
    expect(alertOf(g)).toBe(100)
    expect(logOf(g).at(-1)).toMatchObject({ why: 'camera', n: 1, steps: 1 })
    expect(logSum(g)).toBe(alertOf(g))
  })

  it('撬鎖失敗、破門各寫一筆（pick_fail +5、break +10）；加總照樣對得起來', () => {
    const near = (seed?: number) => {
      const g = setup({ sheet: 'office', seed, pc: {}, ext: { dc_base: 12, controlled: ['office:a', 'office:b'] } })
      g.gridMove([5, 6])
      return g
    }
    const fails = (seed: number) => { const t = near(seed); return explore.unlock(t.k, t.state, [4, 6], 'pick').outcome.result === 'failed' }
    let seed = 1
    while (seed <= 200 && !fails(seed)) seed++
    const g = near(seed)
    g.commit(explore.unlock(g.k, g.state, [4, 6], 'pick'))
    expect(logOf(g).at(-1)).toMatchObject({ why: 'pick_fail', n: 5 })
    g.commit(explore.unlock(g.k, g.state, [4, 6], 'break'))
    expect(logOf(g).filter((e) => e.why === 'break')).toEqual([expect.objectContaining({ n: 10 })])
    expect(logSum(g)).toBe(alertOf(g))
  })
})

describe('0ew-2 探索：門（SITES 12.5 節「門鎖」；dev/adr/0111 第五節）', () => {
  it('doorView：每一種開法；撬鎖的成功率和真的擲骰同一個算法（DC、加值相同，機率是 checkPassChance）', () => {
    const g = setup({ sheet: 'office', pc: {}, ext: { dc_base: 12 } })
    g.gridMove([5, 6])
    const v = doorView(g, [4, 6])!
    expect(v).toMatchObject({ at: [4, 6], locked: true, opened: null })
    const way = (how: string) => v.ways.find((w) => w.how === how)!
    expect(v.ways.map((w) => w.how).sort()).toEqual(['break', 'control', 'hack', 'key', 'pick'])
    const pick = way('pick')
    expect(pick).toMatchObject({ label: '撬鎖', dc: 12, alert: 5, block: null })
    expect(pick.chance).toBe(checkPassChance(pick.bonus!, pick.dc!))
    expect(way('break')).toMatchObject({ label: '破門', alert: 10 })
    expect(way('hack').block).toBeTruthy() // 隊上沒有人會主控
    expect(way('key').where).toContain('員工外套掛架')
    expect(way('control').where).toContain('主管室的控制面板')
    const d = explore.unlock(g.k, g.state, [4, 6], 'pick')
    const roll = d.timeline.find((b) => b.roll)!.roll!
    expect(roll.dc).toBe(pick.dc)
    expect(roll.total - roll.natural).toBe(pick.bonus)
    expect(doorView(g, [5, 6])).toBeNull() // 不是門
  })

  it('點門後面的地方：走到門旁邊停下，摘要寫「<門>鎖著。」開頭', () => {
    const g = setup({ sheet: 'office', ext: { controlled: ['office:a', 'office:b'] } })
    const r = g.gridMove([1, 7])
    expect(r.blocked?.at).toEqual([4, 6])
    expect(r.blocked!.reason).toMatch(/^[^。]*鎖著。$/) // 只寫「<門>鎖著。」；開法交給 doorView（以前那一長句的辦法不再放在原因裡）
    expect(r.reports[0]!.outcome.summary).toContain(r.blocked!.reason)
  })
})

describe('0ew-2 探索：按鈕的名字（待修 0ew 第 ⑥ 點）', () => {
  // 0la-A（DECISIONS 2026-12-19）：「拿取」只在這一段要拿的那個 T 上（ext.take）；沒寫的 T 不列（見 tests/features/0la-a.test.ts）
  it('T 格的 use 名字是「拿取」（這一段要拿的是它時）', () => {
    const g = setup({ sheet: 'office', ext: { take: 'T1' } })
    stand(g, 1, 1)
    const names = g.gridView()!.here.uses.map((u) => u.name)
    expect(names).toContain('拿取')
    expect(names).not.toContain('拿取／動手')
  })
})

describe('0ew-2 探索：補充（實作時多出來的邊角）', () => {
  it('門被接管：doorView 的 locked 是 false、opened 寫為什麼（有連動名字時寫連動）；破門在潛行的路上不能用', () => {
    const g = setup({ sheet: 'office', ext: { controlled: ['office:d'], controlled_by: { 'office:d': '關掉警報' }, stealth: true } })
    g.gridMove([5, 6])
    const v = doorView(g, [4, 6])!
    expect(v.locked).toBe(false)
    expect(v.opened).toContain('關掉警報')
    expect(v.ways.find((w) => w.how === 'control')!.block).toBeTruthy()
    const s = setup({ sheet: 'office', ext: { stealth: true } })
    s.gridMove([5, 6])
    expect(doorView(s, [4, 6])!.ways.find((w) => w.how === 'break')!.block).toContain('強攻')
    expect(() => explore.unlock(s.k, s.state, [4, 6], 'break')).toThrow(ActionBlocked)
  })

  it('撬鎖失敗、破門的警戒夾在 100：n 是實際加上去的量，摘要與日誌結尾也寫實際的量', () => {
    const g = setup({ sheet: 'office', ext: { controlled: ['office:a', 'office:b'] } })
    g.gridMove([5, 6])
    setAlert(g, 95)
    g.commit(explore.unlock(g.k, g.state, [4, 6], 'break'))
    expect(alertOf(g)).toBe(100)
    expect(logOf(g).at(-1)).toMatchObject({ why: 'break', n: 5 })
    expect(logOf(g).at(-1)!.text).toMatch(/（警戒 \+5）$/)
    expect(logSum(g)).toBe(alertOf(g))
  })

  it('舊存檔：沒有 alert_log、警戒已經有值時，新的變化只記新的那一筆（加總是警戒的變化，不補舊帳）', () => {
    const g = setup({ ext: { guards: { main: group([['G1', 1]]) } } })
    setAlert(g, 30, '舊的事。')
    expect(logOf(g)).toEqual([{ why: 'other', n: 30, text: '舊的事。' }])
    expect(logSum(g)).toBe(alertOf(g))
  })

  it('explore_rule 三欄逐欄讀：壞掉的那一欄用預設，其他欄照用（載入時擋的是範圍外的整數與不是整數）', () => {
    for (const bad of [{ sight_post: 0 }, { sight_patrol: 10 }, { sight_dark: -1 }, { sight_post: 2.5 }, { sight_dark: '1' }]) {
      const pack: ContentPack = { id: 'bad_rule', content: { explore_rule: [{ id: 'default', name: '探索規則', ...bad }] } }
      expect(() => setup({ content: [pack] }), JSON.stringify(bad)).toThrow()
    }
    const ok: ContentPack = { id: 'ok_rule', content: { explore_rule: [{ id: 'default', name: '探索規則', sight_post: 1, sight_dark: 0 }] } }
    const g = setup({ sheet: 'hall_dark', content: [ok], ext: { guards: { main: group([['G1', 1]]) } } })
    expect(guardView(g)[0]!.members[0]!.range).toBe(1) // 站崗 1、黑暗再減 0
  })

  it('退開那一步照一般走路結算：退回去的那一格有監視器就加警戒、巡邏的人走一格', () => {
    const g = setup({ ext: { guards: { main: group([['G1', 1], ['G2', 1]]) } } })
    sneakUp(g)
    const before = JSON.stringify(moversOf(g))
    const d = contactAct(g, 'back')
    expect(d.action).toBe('grid.contact')
    g.commit(d)
    expect(at(g)).toEqual([4, 1])
    expect(JSON.stringify(moversOf(g))).not.toBe(before)
    expect(logSum(g)).toBe(alertOf(g))
  })

  it('遭遇卡待選時迴圈也擋（原因同一句）', () => {
    const g = setup({ ext: { guards: { main: group([['G1', 1]]) } } })
    stand(g, 1, 4) // S1 的那一格旁邊（後面的區塊）
    commit(g, [{ op: 'map.ext', map: 'm1', value: { guards: { main: group([['G1', 1]]) }, contact: { group: 'main', by: 'G1', how: 'near', at: [6, 1] } } }])
    expect(explore.loopBlock(g.k, g.state, 'S1')).toBe('先決定要不要動手。')
    expect(contactView(g)).not.toBeNull()
  })
})
