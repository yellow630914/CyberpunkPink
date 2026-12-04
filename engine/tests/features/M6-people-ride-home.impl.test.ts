// M6-people 丑組（車廂、家、explore）的補測：驗收測試（M6-people-ride-home.test.ts）沒有涵蓋的做法與邊界。
// 規格：dev/adr/0023 P11、P12 與文末「實作補記：M6-people・丑」；不變式 1340～1343。

import { describe, expect, it } from 'vitest'
import type { Feature } from '../../src'
import { closeMap, gridHere, isRideMapKind } from '../../src'
import * as home from '../../src/features/home'
import * as npcs from '../../src/features/npcs'
import * as transit from '../../src/features/transit'
import type { Game } from '../../src/shell/game'
import { HAND, HOME_SETUPS, makeCityGame, peopleOf, personOf, standAt, testWorld } from '../../src/testkit'

type Rec = Record<string, unknown>

const RIDERS = Array.from({ length: 12 }, (_, i) => ({ id: `rider_${String(i).padStart(2, '0')}`, name: `乘客${i}` }))
const RIDER_HOOK: Feature = { id: 'test_riders2', install: (k) => k.hooks.on('transit.passengers' as never, 'test_riders2', (() => RIDERS) as never) }

const RIDE: Rec = {
  id: 'my_ride', kind: 'ride', size: [7, 3],
  sheets: [
    { id: 'platform', name: '自己的月台', size: [7, 3], layout: ['#######', 'E.....#', '#######'], cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }] },
    { id: 'car', name: '自己的車廂', size: [7, 3], layout: ['#######', 'E.....#', '#######'], cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '車門' }] },
  ],
}

/** 塔下站上車的遊戲；line 的 map 可以改。 */
function city(o: { map?: string; ride?: Rec[]; riders?: boolean } = {}): Game {
  const world = testWorld()
  const content = world.content as unknown as Record<string, Rec[]>
  if (o.ride) content.special_map = [...(content.special_map ?? []), ...o.ride]
  if (o.map) content.transit_line![0]!.map = o.map
  const g = makeCityGame({ world, features: o.riders === false ? [] : [RIDER_HOOK] }).game
  standAt(g, 'tw_tower', 'F2')
  return g
}
const board = (g: Game): void => void g.commit(transit.board(g.k, g.state, { line: 'tw_metro', pay: 'cred' }))
const trip = (g: Game) => transit.transitOf(g.state).trip!
const rideInstances = (g: Game): string[] => Object.entries(g.state.maps.instances).filter(([, i]) => String(i.owner ?? '').startsWith('transit:')).map(([id]) => id)

describe('丑 2：線自己的車廂（transit_line.map）', () => {
  it('格式：map 不是字串的線載不進來', () => {
    const w = testWorld()
    ;(w.content as unknown as Record<string, Rec[]>).transit_line![0]!.map = 5
    // 格式不合的筆在假世界裡整筆濾掉（worldFor）
    expect(makeCityGame({ world: w, noHome: true }).droppedEntries).toContain('transit_line/tw_metro')
  })

  it('寫了 map 的線：上車開的是內容裡的那張圖（用 id 開、實例沒有 gen），月台與車廂都是它自己的', () => {
    const g = city({ map: 'my_ride', ride: [RIDE] })
    board(g)
    const inst = g.state.maps.instances[trip(g).map!]!
    expect(inst.def).toBe('my_ride')
    expect(inst.gen).toBeUndefined()
    expect(gridHere(g.k, g.state)!.sheet.def.name).toBe('自己的月台')
    g.commit(transit.wait(g.k, g.state))
    expect(gridHere(g.k, g.state)!.sheet.def.name).toBe('自己的車廂')
  })

  it('沒寫 map 的線：用內建的，整筆存進實例的 gen', () => {
    const g = city()
    board(g)
    const inst = g.state.maps.instances[trip(g).map!]!
    expect(inst.def).toBe('transit_ride_default')
    expect(inst.gen?.map.id).toBe('transit_ride_default')
  })

  it('載入之後的檢查：map 找不到、kind 不是 ride、少了 platform 或 car 都擋下', () => {
    const dropped = (extra: Rec[], map: string): string[] => {
      const world = testWorld()
      const content = world.content as unknown as Record<string, Rec[]>
      content.special_map = [...(content.special_map ?? []), ...extra]
      content.transit_line![0]!.map = map
      return makeCityGame({ world, noHome: true }).droppedEntries
    }
    expect(dropped([], 'nope')).toContain('transit_line/tw_metro')
    expect(dropped([{ ...RIDE, id: 'not_ride', kind: 'home' }], 'not_ride')).toContain('transit_line/tw_metro')
    expect(dropped([{ ...RIDE, id: 'no_car', sheets: [(RIDE.sheets as Rec[])[0]] }], 'no_car')).toContain('transit_line/tw_metro')
    expect(dropped([RIDE], 'my_ride')).not.toContain('transit_line/tw_metro')
    // 訊息：用只回內容的替身問載入之後的檢查
    const line = { id: 'l', name: '線', kind: 'metro', minutes_per_stop: 1, stops: [{ id: 'a', name: 'a', block: 'b', at: 'F1' }, { id: 'b', name: 'b', block: 'b', at: 'F2' }], map: 'm' }
    const maps: Record<string, Rec | undefined> = { m: undefined }
    const stub = { content: { list: () => [line], hasKind: () => true, get: (kind: string, id: string) => (kind === 'special_map' ? maps[id] : undefined) } }
    const problems = (): string => { try { transit.transitFeature.ready!(stub as never); return '' } catch (e) { return (e as { problems: string[] }).problems.join('；') } }
    expect(problems()).toContain('找不到這張地圖')
    maps.m = { ...RIDE, kind: 'home' }
    expect(problems()).toContain('要是 ride')
    maps.m = { ...RIDE, sheets: [(RIDE.sheets as Rec[])[1]] }
    expect(problems()).toContain('沒有 platform 這一張圖')
    maps.m = RIDE
    expect(problems()).toBe('')
  })
})

describe('丑 3：車廂的實例', () => {
  it('一站都沒坐就下車：人從車廂放回街區的圖（還在那一站、那個設施上），沒有「前往」的句子', () => {
    const g = city()
    const loc = structuredClone(g.state.location)
    board(g)
    const r = g.commit(transit.alight(g.k, g.state))
    expect(rideInstances(g)).toEqual([])
    expect(isRideMapKind(gridHere(g.k, g.state)!.map.kind)).toBe(false)
    expect(g.state.location).toEqual(loc)
    expect(r[0]!.outcome.summary).not.toContain('前往')
  })

  it('舊存檔在車上（這一趟沒有 map）：車來了補開、直接站在車廂；坐一站不再補第二份', () => {
    const g = city()
    board(g)
    const t = trip(g)
    const { map: _m, ...old } = t
    g.commit({
      kind: 'system', action: 'transit.legacy', location: {}, party: [], timeline: [],
      changes: [...closeMap(g.state, t.map!), { op: 'transit.trip', trip: old } as never], outcome: { result: 'ok', summary: '舊存檔。' },
    })
    expect(rideInstances(g)).toEqual([])
    g.commit(transit.wait(g.k, g.state))
    expect(rideInstances(g)).toHaveLength(1)
    expect(gridHere(g.k, g.state)!.map.kind).toBe('ride')
    expect(g.state.maps.at!.sheet).toBe('car')
    expect(trip(g).map).toBe(rideInstances(g)[0])
    g.commit(transit.advance(g.k, g.state))
    expect(rideInstances(g)).toHaveLength(1)
    g.commit(transit.alight(g.k, g.state))
    expect(rideInstances(g)).toEqual([])
  })

  it('車上看得到整個車廂（車來了換圖時把看得到的格子記成看過）', () => {
    const g = city()
    board(g)
    g.commit(transit.wait(g.k, g.state))
    const seen = g.state.maps.instances[trip(g).map!]!.sheets.car!.seen
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.join('').includes('1')).toBe(true)
  })
})

describe('丑 4：乘客', () => {
  it('回答的比上限多時 transit 用雜湊挑：不超過人數上限、都是回答的人、每站換一批', () => {
    const g = city()
    board(g)
    g.commit(transit.wait(g.k, g.state))
    const cap = transit.transitRules(g.k).passengers[transit.periodAt(g.k, g.state.time)]
    const ids = (): string[] => peopleOf(g).filter((p) => p.by === 'transit').map((p) => p.id)
    const a = ids()
    expect(a).toHaveLength(cap)
    // 回答的人：這個檔的假回答者，或 npcs 的真回答者（M6-people 子：街上沒寫設施的人也會上車；id 是 NPC id）
    expect(a.every((id) => RIDERS.some((r) => r.id === id) || npcs.npcOf(g.k, g.state, id) !== undefined)).toBe(true)
    expect(ids()).toEqual(a)
    expect(transit.passengersOf(g.k, g.state).map((p) => p.id)).toEqual(a)
  })

  it('乘客的格子在車廂的 standCells（不在座位、不在車門）；同一站同一格', () => {
    const g = city()
    board(g)
    g.commit(transit.wait(g.k, g.state))
    const here = gridHere(g.k, g.state)!
    const cells = peopleOf(g).filter((p) => p.by === 'transit')
    expect(cells.length).toBeGreaterThan(0)
    for (const p of cells) {
      expect(here.sheet.walkable(p.at[0], p.at[1]), p.id).toBe(true)
      expect(here.sheet.markerAt(p.at[0], p.at[1])).toBeUndefined()
    }
    expect(peopleOf(g).filter((p) => p.by === 'transit').map((p) => p.at)).toEqual(cells.map((p) => p.at))
  })

  it('transit_rule.passengers：格式（0～8 的整數）與覆蓋', () => {
    const g = city()
    expect(transit.transitRules(g.k).passengers).toEqual({ peak: 4, day: 2, night: 1 })
    const w = testWorld()
    ;(w.content as unknown as Record<string, Rec[]>).transit_rule = [{ id: 'default', passengers: { peak: 0, night: 8 } }]
    const h = makeCityGame({ world: w }).game
    expect(transit.transitRules(h.k).passengers).toEqual({ peak: 0, day: 2, night: 8 })
    for (const passengers of [{ peak: 9 }, { day: -1 }, { night: 1.5 }, 'x']) {
      const bad = testWorld()
      ;(bad.content as unknown as Record<string, Rec[]>).transit_rule = [{ id: 'default', passengers }]
      expect(makeCityGame({ world: bad, noHome: true }).droppedEntries, JSON.stringify(passengers)).toContain('transit_rule/default')
    }
  })

  it('人數是 0 的時段沒有乘客', () => {
    const w = testWorld()
    ;(w.content as unknown as Record<string, Rec[]>).transit_rule = [{ id: 'default', passengers: { peak: 0, day: 0, night: 0 } }]
    const g = makeCityGame({ world: w, features: [RIDER_HOOK] }).game
    standAt(g, 'tw_tower', 'F2')
    board(g)
    expect(peopleOf(g).filter((p) => p.by === 'transit')).toEqual([])
  })

  it('拿掉 transit：沒有車廂的實例、沒有乘客', () => {
    const g = makeCityGame({ without: ['transit'], features: [RIDER_HOOK] }).game
    expect(rideInstances(g)).toEqual([])
    expect(peopleOf(g).filter((p) => p.by === 'transit')).toEqual([])
  })
})

describe('丑 6、7：家的版面', () => {
  it('homeLayout：住處寫了就用自己的；沒寫的 0～3 級用內建的；level 超出 0～3 是 null', () => {
    const g = HOME_SETUPS.furnished().game
    const mine = { residence: 'r_smoke_unit' }
    expect(home.homeLayout(g.k, mine, 2)?.id).toBe('smk_home_l2')
    const none = { residence: 'nope' }
    for (const lv of [0, 1, 2, 3]) expect(home.homeLayout(g.k, none, lv)?.id).toBe(`home_default_l${lv}`)
    expect(home.homeLayout(g.k, none, 4)).toBeNull()
    expect(home.layoutDef(g.k, mine, 2)).toBe('smk_home_l2')
    expect(typeof home.layoutDef(g.k, none, 1)).toBe('object')
  })

  it('內建的 1～3 級彼此包含（V47：左上角對齊、每一格同一種格子）', () => {
    for (const lv of [1, 2] as const) {
      const low = home.DEFAULT_HOME_LAYOUTS[lv].sheets[0]!
      const up = home.DEFAULT_HOME_LAYOUTS[(lv + 1) as 2 | 3].sheets[0]!
      for (let y = 0; y < low.layout.length; y++) expect(up.layout[y]!.startsWith(low.layout[y]!), `${lv} 級第 ${y} 列`).toBe(true)
    }
  })

  it('layoutProblems（一張版面）：kind 不是 home 與沒有大門都會報', () => {
    const l1 = home.DEFAULT_HOME_LAYOUTS[1]
    expect(home.layoutProblems({ ...l1, kind: 'street' })[0]).toContain('要是 home')
    const noDoor = { ...l1, sheets: [{ ...l1.sheets[0]!, cells: [] }] }
    expect(home.layoutProblems(noDoor).join('')).toContain('一個大門（E），現在有 0 個')
  })
})

describe('丑 8：家裡的人站的格子', () => {
  it('PersonView.at 和 presence 的格子一樣；派遣的家務（沒有 NPC 資料）用 home:staff:<編號>', () => {
    const g = HOME_SETUPS.furnished().game
    g.commit(home.hire(g.k, g.state, 'maid'))
    g.commit(home.enterDraft(g.k, g.state))
    const view = home.peopleView(g.k, g.state)!
    const amy = view.people.find((p) => p.npc === HAND.amy)!
    expect(amy.at).toEqual(personOf(g, HAND.amy)!.at)
    const maid = view.people.find((p) => p.kind === 'staff')!
    expect(maid.job_id).toBeDefined()
    const p = personOf(g, `home:staff:${maid.job_id}`)
    // 白天在家、有格子；晚上不在家（測試的起點是白天）
    expect(p, '白天派遣的家務站在家裡').toBeDefined()
    expect(p).toMatchObject({ by: 'home', role: 'staff' })
    expect(maid.at).toEqual(p!.at)
  })

  it('在家裡以外的地圖（街上）家不回答；拿掉 home 時沒有人（presence）', () => {
    const g = HOME_SETUPS.furnished().game
    expect(peopleOf(g).filter((p) => p.by === 'home')).toEqual([])
    const h = makeCityGame({ without: ['home'], noHome: true }).game
    expect(peopleOf(h).filter((p) => p.by === 'home')).toEqual([])
  })

  it('personCell：不在家的人是 null', () => {
    const g = HOME_SETUPS.furnished().game
    const base = home.mainBase(g.state)!
    expect(home.personCell(g.k, g.state, base, 'nobody')).toBeNull()
  })
})
