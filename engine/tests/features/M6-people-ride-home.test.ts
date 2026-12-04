// 給下游的驗收測試（寫好、現在會失敗）：dev/work/M6-people.md 丑組（cpp-feature）。車廂是一張 ride 地圖、乘客、explore 不碰車廂、家的內建版面、家裡的人站在格子上。
// 規格：dev/adr/0023 P11、P12；不變式 1337～1340（丑組寫）。做完之後搬到 tests/features/M6-people-ride-home.test.ts。
//
// 測試世界：
//   搭車  testkit 的城市（makeCityGame：TEST_WORLD 的 tw_metro，市場站 tw_market F3 → 塔下站 tw_tower F2 → 院子站 tw_yard F1）；從塔下站上車。
//         乘客由這個檔的假回答者給（transit.passengers；不靠 npcs）：二十位，id rider_00～rider_19。
//   家    M5 冒煙的住宅街（HOME_SETUPS.furnished：二級的家、六件家具、艾咪留宿）；r_smoke_flat 是沒有版面的小單位（testkit 的 HOME_FLAT_CONTENT，這個檔才載）。

import { describe, expect, it } from 'vitest'
import type { Feature, GameState } from '../../src'
import { effectCtx, gridHere, segmentOf, specialMapProblems, standCells, Sheet } from '../../src'
import * as home from '../../src/features/home'
import * as transit from '../../src/features/transit'
import type { Game } from '../../src/shell/game'
import {
  FURNITURE_AT, HAND, HOME_BLOCK, HOME_FLAT, HOME_FLAT_CONTENT, HOME_ITEMS, HOME_SETUPS, giveItem, giveMoney, makeBodyGame, makeCityGame, mediaWorld, passTime, passUntil, peopleOf, personOf,
  roundTrip, standAt,
} from '../../src/testkit'

type Rec = Record<string, unknown>

// =================================================================================================================================
// 搭車
// =================================================================================================================================

const RIDERS = Array.from({ length: 20 }, (_, i) => ({ id: `rider_${String(i).padStart(2, '0')}`, name: `乘客${i}` }))
const asked: Rec[] = []
/** 假的乘客名單：二十位（不管問的是哪一站）；記下每一次問的內容。 */
const RIDER_HOOK: Feature = {
  id: 'test_riders',
  install: (k) => k.hooks.on('transit.passengers' as never, 'test_riders', ((q: Rec) => { asked.push({ ...q, state: undefined }); return RIDERS }) as never),
}

/** 站在塔下站（tw_tower F2），上車（往院子的方向）。 */
function aboard(o: { riders?: boolean; without?: string[] } = {}): Game {
  const g = makeCityGame({ features: o.riders === false ? [] : [RIDER_HOOK], ...(o.without ? { without: o.without } : {}) }).game
  standAt(g, 'tw_tower', 'F2')
  g.commit(transit.board(g.k, g.state, { line: 'tw_metro', pay: 'cred' }))
  return g
}
const here = (g: Game) => gridHere(g.k, g.state)
const rideInstances = (g: Game): string[] => Object.entries(g.state.maps.instances).filter(([, i]) => String(i.owner ?? '').startsWith('transit:')).map(([id]) => id)
const passengers = (g: Game) => peopleOf(g).filter((p) => p.by === 'transit')
const rule = (g: Game): Record<string, number> | undefined => (transit.transitRules(g.k) as unknown as { passengers?: Record<string, number> }).passengers

describe('丑 1、2：內建的車廂地圖', () => {
  it('丑 1：DEFAULT_RIDE_MAP（transit_ride_default，kind ride，platform 與 car 兩張）通過 specialMapProblems；兩張的 standCells 各至少 8 格', () => {
    const map = (transit as Rec).DEFAULT_RIDE_MAP as { id: string; kind: string; sheets: Array<{ id: string }> } | undefined
    expect(map, 'transit 要匯出 DEFAULT_RIDE_MAP').toBeDefined()
    expect(map!.id).toBe('transit_ride_default')
    expect(map!.kind).toBe('ride')
    expect(specialMapProblems(map as never)).toEqual([])
    expect(map!.sheets.map((s) => s.id)).toEqual(['platform', 'car'])
    for (const s of map!.sheets) expect(standCells(new Sheet(s as never)).length, s.id).toBeGreaterThanOrEqual(8)
  })
})

describe('丑 3：上車開實例、換圖、下車關掉', () => {
  it('丑 3：上車之後在這一趟的 ride 實例、站在月台；車來了在車廂；車上走得動；存讀檔之後還在同一格', () => {
    const g = aboard()
    expect(here(g)?.map.kind, '上車之後要在 ride 地圖上').toBe('ride')
    expect(g.state.maps.at!.sheet).toBe('platform')
    expect(rideInstances(g)).toHaveLength(1)
    g.commit(transit.wait(g.k, g.state))
    expect(g.state.maps.at!.sheet).toBe('car')
    expect(g.gridMove('east').status).toBe('applied')
    const at = { ...g.state.maps.at! }
    roundTrip(g, '車上')
    expect(g.state.maps.at).toEqual(at)
  })

  it('丑 3：下車之後沒有 owner 是 transit: 的實例、人在那一站；中斷（interruptRide）之後也沒有', () => {
    const g = aboard()
    expect(rideInstances(g), '上車之後要有一份 ride 實例').toHaveLength(1)
    g.commit(transit.wait(g.k, g.state))
    g.commit(transit.advance(g.k, g.state))
    g.commit(transit.alight(g.k, g.state))
    expect(rideInstances(g)).toEqual([])
    expect(g.state.location.block).toBe('tw_yard')
    expect(here(g)?.map.kind).not.toBe('ride')

    const h = aboard()
    h.commit(transit.wait(h.k, h.state))
    const cut = transit.interruptRide(h.k, h.state)!
    h.commit({ kind: 'system', action: 'event.test_interrupt', location: {}, party: [], timeline: [], changes: cut.changes, outcome: { result: 'ok', summary: '被事件帶走。' } })
    expect(rideInstances(h)).toEqual([])
  })

  it('格甲二：事件的結果用 move 把人帶離車廂（不經 interruptRide）：同一次提交接一份 transit.left，這一趟結束、ride 實例關掉、活動 ride 不在了；人留在被帶到的地方', () => {
    for (const phase of ['platform', 'aboard'] as const) {
      const g = aboard()
      if (phase === 'aboard') g.commit(transit.wait(g.k, g.state))
      const moved = g.k.effects.resolve([{ kind: 'move', block: 'tw_market', at: 'F3' }], effectCtx(g.k, g.state, { source: 'builtin' }))
      expect(moved.errors).toEqual([])
      const reports = g.commit({ kind: 'system', action: 'event.test_carry', location: {}, party: [], timeline: [], changes: moved.changes, outcome: { result: 'ok', summary: '被事件帶走。' } })
      expect(reports.map((r) => r.action), phase).toEqual(['event.test_carry', 'transit.left'])
      expect(rideInstances(g), phase).toEqual([])
      expect(transit.transitOf(g.state).trip, phase).toBeNull()
      expect(g.k.activity.active(g.state).map((a) => a.kind), phase).not.toContain('ride')
      expect(g.state.location.block, phase).toBe('tw_market')
      expect(here(g)?.map.kind, phase).not.toBe('ride')
      // 之後的提交不再多一份 transit.left
      expect(g.commit({ kind: 'system', action: 'event.test_after', location: {}, party: [], timeline: [], changes: [{ op: 'time', minutes: 5 }], outcome: { result: 'ok', summary: '過了一會。' } }).map((r) => r.action)).toEqual(['event.test_after'])
    }
  })

  it('格甲二：還在車廂裡的提交（等車、往前一站、車上的格子走動）不會接 transit.left', () => {
    const g = aboard()
    const actions: Array<string | undefined> = []
    actions.push(...g.commit(transit.wait(g.k, g.state)).map((r) => r.action))
    expect(g.gridMove('east').status).toBe('applied')
    actions.push(...g.commit(transit.advance(g.k, g.state)).map((r) => r.action))
    expect(actions).not.toContain('transit.left')
    expect(rideInstances(g)).toHaveLength(1)
  })
})

describe('丑 4：乘客', () => {
  it('丑 4：人數照時段（transit_rule.passengers）；同一站問兩次一樣；下一站換一批；月台與車廂同一批；role passenger', () => {
    const g = aboard()
    const cap = rule(g)
    expect(cap, 'transit_rule 要有 passengers').toBeDefined()
    const period = transit.periodAt(g.k, g.state.time)
    const first = passengers(g)
    expect(first).toHaveLength(Math.min(RIDERS.length, cap![period]!))
    expect(passengers(g)).toEqual(first)
    expect(first.every((p) => p.role === 'passenger')).toBe(true)
    g.commit(transit.wait(g.k, g.state))
    expect(passengers(g).map((p) => p.id)).toEqual(first.map((p) => p.id))
    g.commit(transit.advance(g.k, g.state))
    expect(passengers(g).map((p) => p.id)).not.toEqual(first.map((p) => p.id))
    // 問掛點時帶的：線、這一趟、這一站、區、人數
    expect(asked.at(-1)).toMatchObject({ line: 'tw_metro', count: cap![transit.periodAt(g.k, g.state.time)] })
  })

  it('丑 4：沒有回答者時沒有乘客（npcs 也拿掉）', () => {
    const g = aboard({ riders: false, without: ['npcs'] })
    expect(here(g)?.map.kind, '上車之後要在 ride 地圖上').toBe('ride')
    expect(passengers(g)).toEqual([])
  })
})

describe('丑 5：explore 不碰車廂', () => {
  it('丑 5：在車廂站上 E1 不會離開（還在這一趟、還在 ride 地圖上）；沒有探索的格子動作', () => {
    const g = aboard()
    g.commit(transit.wait(g.k, g.state))
    expect(here(g)?.map.kind, '車來了要在車廂（ride）').toBe('ride')
    expect(g.gridMove('east').status).toBe('applied')
    expect(g.gridMove('west').status).toBe('applied')
    expect(here(g)!.map.kind).toBe('ride')
    expect(transit.transitOf(g.state).trip).not.toBeNull()
    expect(g.gridView()!.here.uses.map((u) => u.id)).toEqual([])
  })
})

// =================================================================================================================================
// 家
// =================================================================================================================================

const night = (g: Game): boolean => ['late', 'dawn'].includes(segmentOf(g.state.time, g.k.timeRules))
const base = (g: Game) => home.mainBase(g.state)!

describe('丑 6、7：家的內建版面、每個住處每一級都有版面', () => {
  it('丑 6：DEFAULT_HOME_LAYOUTS 的 0～3 級都通過 specialMapProblems 與 home 的 layoutProblems；id 是 home_default_l0～l3', () => {
    const layouts = (home as Rec).DEFAULT_HOME_LAYOUTS as Record<number, Rec> | undefined
    expect(layouts, 'home 要匯出 DEFAULT_HOME_LAYOUTS').toBeDefined()
    for (const lv of [0, 1, 2, 3]) {
      expect(layouts![lv]!.id).toBe(`home_default_l${lv}`)
      expect(layouts![lv]!.kind).toBe('home')
      expect(specialMapProblems(layouts![lv]!)).toEqual([])
      expect(home.layoutProblems(layouts![lv]! as never)).toEqual([])
    }
  })

  it('丑 7：r_smoke_flat（沒寫版面）進得去、用 home_default_l1；升級之後換成 home_default_l2；寫了版面的住處照舊用自己的', () => {
    const g = makeBodyGame({ seed: 7, world: mediaWorld(), content: [HOME_FLAT_CONTENT] }).game
    giveMoney(g, 30000, 0)
    standAt(g, HOME_BLOCK, 'F2')
    g.commit(home.rentDraft(g.k, g.state, HOME_FLAT))
    expect(home.enterBlock(g.k, g.state)).toBeNull()
    g.commit(home.enterDraft(g.k, g.state))
    expect(here(g)!.map.id).toBe('home_default_l1')
    g.commit(home.exitDraft(g.k, g.state))
    g.commit(home.upgradeDraft(g.k, g.state, HOME_FLAT))
    passTime(g, 6 * 1440)
    g.commit(home.enterDraft(g.k, g.state))
    expect(here(g)!.map.id).toBe('home_default_l2')
    // 寫了版面的（r_smoke_unit 二級）照舊
    const u = HOME_SETUPS.furnished().game
    u.commit(home.enterDraft(u.k, u.state))
    expect(here(u)!.map.id).toBe('smk_home_l2')
  })
})

describe('丑 8：家裡的人站在格子上', () => {
  it('丑 8：住客是 presence（by home、role resident）；白天在他那一間（zone 是 roomOf 給的字母）；同一時段兩次一樣', () => {
    const g = HOME_SETUPS.furnished().game
    g.commit(home.enterDraft(g.k, g.state))
    expect(night(g)).toBe(false)
    const amy = personOf(g, HAND.amy)
    expect(amy, '艾咪要站在家裡的格子上').toBeDefined()
    expect(amy).toMatchObject({ by: 'home', role: 'resident', name: '艾咪' })
    expect(here(g)!.sheet.zoneAt(amy!.at[0], amy!.at[1])).toBe(home.roomOf(g.k, g.state, base(g), HAND.amy))
    expect(personOf(g, HAND.amy)).toEqual(amy)
  })

  it('丑 8：晚上在床那一格（床可以走不上去；人不擋路）', () => {
    const g = HOME_SETUPS.furnished().game
    passUntil(g, { day: g.state.time.day + 1, hour: 1 })
    expect(night(g)).toBe(true)
    g.commit(home.enterDraft(g.k, g.state))
    const amy = personOf(g, HAND.amy)
    expect(amy, '晚上艾咪要在家').toBeDefined()
    const bed = FURNITURE_AT.find(([item]) => item === HOME_ITEMS.bed)!
    expect([[bed[1], bed[2]], [bed[1], bed[2] + 1]]).toContainEqual(amy!.at)
  })

  it('丑 8：擺一件家具在某一位站的格子上，只有他換格（其他人的 at 不變），換到的格子還在他那一間', () => {
    const g = HOME_SETUPS.furnished().game
    g.commit(home.enterDraft(g.k, g.state))
    // 主室六件家具已經把家具位（6）擺滿：先收掉霓虹招牌（f4）空出一格，擺植物才不被「家具位滿了」擋下（搬正時補的；不是格子的事）
    g.commit(home.pickUpDraft(g.k, g.state, 'f4'))
    const before = peopleOf(g).filter((p) => p.by === 'home')
    expect(before.length, '家裡要有人站在格子上').toBeGreaterThan(0)
    const who = before[0]!
    giveItem(g, HOME_ITEMS.plant, 1)
    const req = { item: HOME_ITEMS.plant, x: who.at[0], y: who.at[1] }
    expect(home.placeBlock(g.k, g.state, req as never)).toBeNull()
    g.commit(home.placeDraft(g.k, g.state, req as never))
    const after = peopleOf(g).filter((p) => p.by === 'home')
    const moved = after.find((p) => p.id === who.id)!
    expect(moved.at).not.toEqual(who.at)
    expect(here(g)!.sheet.zoneAt(moved.at[0], moved.at[1])).toBe(here(g)!.sheet.zoneAt(who.at[0], who.at[1]))
    for (const p of before.slice(1)) expect(after.find((q) => q.id === p.id)!.at, p.id).toEqual(p.at)
  })

  it('丑 8：home 拿掉時家的地圖不存在、也沒有人（拿掉一個功能照樣跑）', () => {
    const g = makeCityGame({ without: ['home'], noHome: true }).game
    expect(peopleOf(g).filter((p) => p.by === 'home')).toEqual([])
    expect((home as Rec).DEFAULT_HOME_LAYOUTS, 'home 要匯出 DEFAULT_HOME_LAYOUTS').toBeDefined()
  })
})

// 型別上用不到的匯入保留給搬正時（GameState 是 transit.passengers 的問題形狀）
export type _Unused = GameState
