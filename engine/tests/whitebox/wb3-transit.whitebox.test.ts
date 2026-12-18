// 白箱第 3 批（W3-T）：features/transit 的退路（乘客的回答、車上能做的事、換目的地、計程車不進的區、找不到路）。
// 不變式 4115、4117（B124）：見 dev/work/whitebox-3.md。
// 範圍：dev/work/whitebox-plan.md 第 3 批；起點 dev/reports/whitebox/coverage-0.md（transit 分支 89.2%）。
// 規格：DISTRICTS 1.2.1 節（公共交通、計程車）；UI 3.13、3.14 節（搭車與路線）；M7-engine-followups 第二輪第 3 項（途中換目的地、車上能做的事）；
// dev/adr/0023 P11、M6-people 丑 3（車廂的乘客）。
// 假資料照 tests/features/M2-transit.test.ts 的組法：蜂巢四塊（A～D）一條地鐵、冠冕一塊（X）；這裡多兩塊不相連的街區（Y、Z）一條支線。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, ReportDraft, SpecialMapEntry } from '../../src'
import { ActionBlocked, gridHere } from '../../src'
import {
  advance, alight, alightBlock, board, destBlock, passengersOf, rideUses, routeBetween, setDest, stationKey, taxiBlock, transitFeature, transitOf, wait,
} from '../../src/features/transit'
import { arrive, worldFeature } from '../../src/features/world'
import { makeGame, roundTrip, SAVE_NOW } from '../../src/testkit'

const MAP: SpecialMapEntry = {
  id: 'm_street', kind: 'street', size: [14, 5],
  sheets: [{
    id: 'street', name: '街', size: [14, 5],
    layout: ['##############', '#F...........#', 'E.1........2.E', '#............#', '##############'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '車站' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
}
const block = (id: string, district: string, name: string) => ({ id, district, name, kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_station', name: `${name}站` } } })
const stop = (id: string, name: string, b: string) => ({ id, name, block: b, at: 'F1' })
type Rec = Record<string, any>
const content = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    special_map: [structuredClone(MAP)],
    facility_type: [{ id: 'fac_station', name: '車站' }],
    district: [
      { id: 'd_hive', name: '蜂巢', grade: 1, price_mult: 1, blocks: ['b_a', 'b_b', 'b_c', 'b_d', 'b_y', 'b_z'] },
      { id: 'd_crown', name: '冠冕區', grade: 5, price_mult: 1.5, blocks: ['b_x'] },
    ],
    block: [block('b_a', 'd_hive', 'A'), block('b_b', 'd_hive', 'B'), block('b_c', 'd_hive', 'C'), block('b_d', 'd_hive', 'D'), block('b_x', 'd_crown', 'X'), block('b_y', 'd_hive', 'Y'), block('b_z', 'd_hive', 'Z')],
    transit_line: [
      { id: 'l_metro', name: '地鐵紅線', kind: 'metro', stops: [stop('s_a', 'A', 'b_a'), stop('s_b', 'B', 'b_b'), stop('s_c', 'C', 'b_c'), stop('s_d', 'D', 'b_d')], minutes_per_stop: 5, wait: [2, 6], fare: { base: 2, per_stop: 1 }, pay: ['cred', 'cash'], night: false },
      { id: 'l_bus', name: '外環巴士', kind: 'bus', stops: [stop('u_a', 'A', 'b_a'), stop('u_x', 'X', 'b_x')], minutes_per_stop: 20, wait: [20, 20], fare: { base: 3, per_stop: 1 }, pay: ['cash'] },
      { id: 'l_spur', name: '支線', kind: 'bus', stops: [stop('y_y', 'Y', 'b_y'), stop('y_z', 'Z', 'b_z')], minutes_per_stop: 10, wait: [5, 5], fare: { base: 1, per_stop: 1 }, pay: ['cred', 'cash'] },
    ],
    transit_rule: [{ id: 'default', km: [{ a: 'd_hive', b: 'd_crown', km: 6 }], taxi_same_km: 2 }],
  }
  patch(c)
  return { id: 'wb3_transit', content: c as unknown as ContentPack['content'] }
}
type G = ReturnType<typeof makeGame>['game']
const mk = (o: { pack?: ContentPack; features?: Feature[]; time?: GameState['time'] } = {}): G =>
  makeGame({ scenario: 'withMoney', features: [worldFeature, transitFeature, ...(o.features ?? [])], content: [o.pack ?? content()], patch: { ...(o.time ? { time: o.time } : {}) } }).game
const stand = (g: G, b: string, at = 'F1'): void => { g.commit(arrive(g.k, g.state, b, at)) }
const one = (g: G, d: ReportDraft): void => { g.commit(d) }
const MORNING = { day: 1, hour: 10, minute: 0 }

// ===================================================================================================================

describe('W3-T1 車上的乘客（M6-people 丑 3；riders.ts passengersOf）：合併每個回答者、格式不對的丟掉、最多照時段的人數', () => {
  const asked: Array<{ districts: string[]; count: number }> = []
  const answerA: Feature = {
    id: 'pass_a', install: (k) => k.hooks.on('transit.passengers', 'pass_a', (p) => {
      asked.push({ districts: [...p.districts], count: p.count })
      return [{ id: 'n_one', name: '甲' }, { id: 'n_one', name: '重複的甲' }, { id: '  ', name: '空白' }, 'x', { id: 'n_two', name: '  ' }] as never
    }),
  }
  const answerB: Feature = { id: 'pass_b', install: (k) => k.hooks.on('transit.passengers', 'pass_b', () => ({ id: 'n_not_array' }) as never) }
  const answerC: Feature = { id: 'pass_c', install: (k) => k.hooks.on('transit.passengers', 'pass_c', () => [{ id: 'n_one', name: '第三家的甲' }, { id: 'n_three', name: '丙' }, { id: 'n_four', name: '丁' }]) }

  it('不在車上：空的；在月台上：同一個 id 只留第一個、空白名字用 id、不是陣列的回答略過；人數超過上限時固定挑同一批', () => {
    const g = mk({ features: [answerA, answerB, answerC], time: MORNING })
    expect(passengersOf(g.k, g.state)).toEqual([])
    stand(g, 'b_a')
    one(g, board(g.k, g.state, { line: 'l_metro', pay: 'cred', dest: 's_d' }))
    // 上午是尖峰（預設 4 位）：回答合起來 4 位，剛好
    const ps = passengersOf(g.k, g.state)
    expect(ps).toEqual([{ id: 'n_one', name: '甲' }, { id: 'n_two', name: 'n_two' }, { id: 'n_three', name: '丙' }, { id: 'n_four', name: '丁' }])
    // 問的時候帶起站、現在這一站與目的站的區（去重）
    expect(asked.at(-1)).toEqual({ districts: ['d_hive'], count: 4 })
  })

  it('時段的人數比回答少：照「種子＋這一趟＋這一站＋人」挑，同一站問兩次是同一批', () => {
    const g = mk({ features: [answerA, answerC], time: { day: 1, hour: 13, minute: 0 } }) // 中午：day，預設 2 位
    stand(g, 'b_a')
    one(g, board(g.k, g.state, { line: 'l_metro', pay: 'cred' }))
    const a = passengersOf(g.k, g.state)
    expect(a).toHaveLength(2)
    expect(passengersOf(g.k, g.state)).toEqual(a)
  })
})

describe('W3-T2 途中換目的地（M7-engine-followups 第二輪第 3 項；aboard.ts destBlock）', () => {
  it('不在車上 → 「你沒有在搭車。」；目的地是空字串 → 「這條線沒有這一站」', () => {
    const g = mk({ time: MORNING })
    expect(destBlock(g.k, g.state, 's_b')).toBe('你沒有在搭車。')
    stand(g, 'b_a')
    one(g, board(g.k, g.state, { line: 'l_metro', pay: 'cred' }))
    expect(destBlock(g.k, g.state, '')).toBe('地鐵紅線沒有這一站。')
    expect(() => setDest(g.k, g.state, '')).toThrow(ActionBlocked)
  })
  it('坐到終點站：車上能做的事裡「換目的地」灰掉，原因「前面已經沒有站了。」', () => {
    const g = mk({ time: MORNING })
    stand(g, 'b_c')
    one(g, board(g.k, g.state, { line: 'l_metro', pay: 'cred' }))
    one(g, wait(g.k, g.state))
    one(g, advance(g.k, g.state)) // 到 D：終點
    const dest = rideUses(g.k, g.state).find((u) => u.id === 'transit.dest')!
    expect(dest.block).toBe('前面已經沒有站了。')
  })
})

describe('W3-T3 車上能做的事：別的功能回答 transit.ride_uses（aboard.ts rideUses：格式不對的、id 重複的丟掉）', () => {
  const uses: Feature = {
    id: 'ride_more', install: (k) => k.hooks.on('transit.ride_uses' as never, 'ride_more', () => [
      { id: 'ride.chat', name: '聊天', block: '  ', minutes: 5, hint: '和旁邊的人說話' },
      { id: 'ride.chat', name: '重複的聊天' },
      { id: 'Bad Id', name: '壞 id' },
      { id: 'ride.nap', name: '  ' },
      { id: 'ride.read', name: '看報', block: 3 },
      { id: 'transit.alight', name: '搶走下車' },
      { id: 'ride.sleep', name: '打盹', minutes: -1, hint: '' },
    ] as never),
  }
  const notArray: Feature = { id: 'ride_bad', install: (k) => k.hooks.on('transit.ride_uses' as never, 'ride_bad', () => ({ id: 'ride.x', name: 'x' }) as never) }
  it('留下的只有格式對、id 沒重複的；空白的 block 當成可以做；壞的 minutes 與空白的 hint 不帶', () => {
    const g = mk({ features: [uses, notArray], time: MORNING })
    stand(g, 'b_a')
    one(g, board(g.k, g.state, { line: 'l_metro', pay: 'cred' }))
    const mine = rideUses(g.k, g.state).filter((u) => u.owner === 'ride_more')
    expect(mine).toEqual([
      { id: 'ride.chat', name: '聊天', owner: 'ride_more', how: 'draft', block: null, minutes: 5, hint: '和旁邊的人說話' },
      { id: 'ride.sleep', name: '打盹', owner: 'ride_more', how: 'draft', block: null },
    ])
    expect(rideUses(g.k, g.state).filter((u) => u.id === 'transit.alight')).toHaveLength(1)
  })
})

describe('W3-T4 浮空計程車不進的區（DISTRICTS 1.2.1 節；transit_rule.no_taxi）', () => {
  it('目的地在 no_taxi 的區：擋下、寫區名', () => {
    const g = mk({ pack: content((c) => { c.transit_rule![0]!.no_taxi = ['d_crown']; c.transit_rule![0]!.anywhere = true }), time: MORNING })
    stand(g, 'b_a')
    expect(taxiBlock(g.k, g.state, stationKey('b_x', 'F1'))).toBe('浮空計程車不進冠冕區。')
    expect(taxiBlock(g.k, g.state, stationKey('b_b', 'F1'))).toBeNull()
  })
})

describe('W3-T5 路線（UI 3.14 節；network.ts routeBetween）：連停駛的線也算都到不了', () => {
  it('不相連的兩條線：「現在沒有路……（沿途的線可能停駛了）」', () => {
    const g = mk({ time: MORNING })
    const r = routeBetween(g.k, g.state, stationKey('b_a', 'F1'), stationKey('b_z', 'F1'))
    expect(r).toEqual({ plan: null, reason: '現在沒有路可以從那一站到這一站（沿途的線可能停駛了）。' })
    expect(routeBetween(g.k, g.state, stationKey('b_y', 'F1'), stationKey('b_z', 'F1')).plan).not.toBeNull()
  })
  it('起點或終點不是站 → 「沒有這一站。」；同一站 → 「起點和終點是同一站。」', () => {
    const g = mk({ time: MORNING })
    expect(routeBetween(g.k, g.state, 'b_a:F9', stationKey('b_z', 'F1')).reason).toBe('沒有這一站。')
    expect(routeBetween(g.k, g.state, stationKey('b_a', 'F1'), stationKey('b_a', 'F1')).reason).toBe('起點和終點是同一站。')
  })
})

describe('W3-T6 不在車上時，車上的東西都是空的', () => {
  it('rideUses 空、trip 是 null', () => {
    const g = mk({ time: MORNING })
    expect(rideUses(g.k, g.state)).toEqual([])
    expect(transitOf(g.state).trip).toBeNull()
  })
})

describe('W3-T7 讀檔時這一趟的線已經查不到（DISTRICTS 1.2.1 節；GAME_DESIGN 3 第 13 條；B124）：這一趟結束、人回到上車的街區，不卡死', () => {
  // 在地鐵紅線上坐了兩站（停在 C）時存檔
  let rideMap = ''
  const ridden = (): string => {
    const g = mk({ time: MORNING })
    stand(g, 'b_a')
    one(g, board(g.k, g.state, { line: 'l_metro', pay: 'cred', dest: 's_d' }))
    one(g, wait(g.k, g.state))
    one(g, advance(g.k, g.state))
    one(g, advance(g.k, g.state))
    expect(transitOf(g.state).trip).toMatchObject({ line: 'l_metro', at: 2, phase: 'aboard' })
    rideMap = transitOf(g.state).trip!.map!
    expect(g.state.maps.at?.map).toBe(rideMap)
    return g.save('manual', SAVE_NOW, '車上')
  }
  const reload = (patch: (c: Record<string, Rec[]>) => void): G => {
    const g = mk({ pack: content(patch), time: MORNING })
    expect(g.load(ridden())).toBeNull()
    return g
  }
  const expectFreed = (g: G): void => {
    expect(transitOf(g.state).trip).toBeNull()
    expect(g.k.activity.active(g.state)).toEqual([])
    expect(g.k.activity.blockOf(g.state, 'commit:world.arrive')).toBeNull()
    // 車廂的實例關了，人站回上車的那塊街區的格子地圖上
    expect(g.state.maps.instances[rideMap]).toBeUndefined()
    expect(g.state.location.block).toBe('b_a')
    expect(gridHere(g.k, g.state)).not.toBeNull()
    expect(g.state.maps.at?.map).not.toBe(rideMap)
  }

  it('整條線拿掉了：讀進來之後不在車上、活動不擋、站回 A 的街區', () => {
    expectFreed(reload((c) => { c.transit_line = c.transit_line!.filter((l) => l.id !== 'l_metro') }))
  })
  it('線還在、站變少了（停的第 3 站不在了）：同樣結束這一趟', () => {
    expectFreed(reload((c) => { c.transit_line!.find((l) => l.id === 'l_metro')!.stops.splice(2) }))
  })
  it('線和站都在：讀檔不動這一趟（存讀前後狀態一樣），照常下車', () => {
    const g = mk({ time: MORNING })
    expect(g.load(ridden())).toBeNull()
    roundTrip(g, '車上')
    expect(transitOf(g.state).trip).toMatchObject({ line: 'l_metro', at: 2 })
    expect(alightBlock(g.k, g.state)).toBeNull()
    one(g, alight(g.k, g.state))
    expect(g.state.location.block).toBe('b_c')
  })
  it('沒經過讀檔、狀態裡停的站超出這條線：下車丟 ActionBlocked 寫原因，不是 TypeError', () => {
    const g = mk({ time: MORNING })
    expect(g.load(ridden())).toBeNull()
    const w = transitOf(g.state)
    g.state.ext.transit = { ...w, trip: { ...w.trip!, at: 9 } }
    expect(alightBlock(g.k, g.state)).toBe('地鐵紅線已經沒有這一趟停的那一站了。')
    expect(() => alight(g.k, g.state)).toThrow(ActionBlocked)
  })
})
