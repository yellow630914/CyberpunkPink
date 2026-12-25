// 驗收測試：dev/work/0r-2-enter.md（cpp-feature）。0r 設施的小地圖：進出、營業時間、打烊請出去、帶進店、worldView、功能盤點、載入檢查；
// 使用者 2026-12-09 定案；dev/adr/0081 第二、四、五、六節；不變式 2763～2770。
// 規格：SITES 16.6 節（營業時間）、17.1～17.3 節；DATA 12 節；UI 3.16 節（worldView 給畫面的）。
// 內容一律用測試自帶的最小假資料：
//   市場（14×5）F1 阿蓮雜貨（種類 fac_shop：範本 map_t_shop、上午～下午）、F2 小攤（一格、自己寫上午～下午）、F3 霓虹酒吧（fac_bar：內建的小房間、黃金時段～深夜）、
//   F4 倉庫門口（fac_shop 但這一間寫 map: false）；塔下 F1 塔下的店（全天）；窄巷 F1 巷子裡的店（全天、只有一條路）。
//   預設時間第 3 天（週四）09:00，上午。
// 做完搬到 engine/tests/features/0r-2-enter.test.ts。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, Report, ReportDraft, SpecialMapEntry } from '../../src'
import { ActionBlocked, effectCtx, facilityUsesHere, gridHere, toMinutes } from '../../src'
import { hereMatches } from '../../src/features/quest'
import { tradeFeature } from '../../src/features/trade'
import {
  ROOM_OWNER, arrive, closedReason, enterFacility, facilityHours, facilityOpen, hoursText, leaveFacility, worldFeature, worldOf, worldProblems, worldView,
} from '../../src/features/world'
import { makeGame, passTime } from '../../src/testkit'

// ---- 假資料 ----

const street = (id: string, name: string, layout: string[], cells: Array<[string, number, number, string]>): SpecialMapEntry => ({
  id, kind: 'block', size: [layout[0]!.length, layout.length],
  sheets: [{ id: 'street', name, size: [layout[0]!.length, layout.length], layout, cells: cells.map(([cid, x, y, n]) => ({ id: cid, at: [x, y] as [number, number], mark: cid[0]!, name: n })) }],
})

const MAPS: SpecialMapEntry[] = [
  street('m_t_market', '市場', ['##############', '#F....F.....F#', 'E............E', '#F...........#', '##############'], [
    ['F1', 1, 1, '一號'], ['F2', 6, 1, '二號'], ['F3', 12, 1, '三號'], ['E1', 0, 2, '西口'], ['E2', 13, 2, '東口'], ['F4', 1, 3, '四號'],
  ]),
  street('m_t_tower', '塔下', ['##############', '#.....F......#', 'E............E', '#............#', '##############'], [['F1', 6, 1, '一號'], ['E1', 0, 2, '西口'], ['E2', 13, 2, '東口']]),
  street('m_t_alley', '窄巷', ['#######', 'E.F...#', '#######'], [['E1', 0, 1, '巷口'], ['F1', 2, 1, '店']]),
  {
    id: 'map_t_shop', name: '店面', kind: 'facility', indoor: true, size: [9, 6],
    sheets: [{
      id: 'main', name: '店裡', size: [9, 6], layout: ['#########', '#..o.o..#', '#.......#', '#..o.o..#', '#N#.....#', '####E####'],
      cells: [{ id: 'E1', at: [4, 5], mark: 'E', name: '門口' }, { id: 'N1', at: [1, 4], mark: 'N', post: 'host', name: '櫃台' } as never],
    }],
  },
]

const DAYTIME = { time: ['morning', 'noon', 'afternoon'] }

type Rec = Record<string, any>
const content = (patch: (c: Record<string, Rec[]>) => void = () => {}): ContentPack => {
  const c: Record<string, Rec[]> = {
    special_map: MAPS.map((m) => structuredClone(m)) as Rec[],
    facility_type: [
      { id: 'fac_shop', name: '雜貨店', map: 'map_t_shop', staff: '店員', hours: structuredClone(DAYTIME) },
      { id: 'fac_bar', name: '酒吧', map: true, hours: { time: ['prime', 'late'] } },
      { id: 'fac_stall', name: '攤販' },
    ],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_market', 'b_tower', 'b_alley'] }],
    block: [
      {
        id: 'b_market', district: 'd_hive', name: '市場', kind: 'block', map: 'm_t_market', exits: { E2: { to: 'b_tower', arrive: 'E1' } },
        facilities: {
          F1: { type: 'fac_shop', name: '阿蓮雜貨' },
          F2: { type: 'fac_stall', name: '小攤', open: structuredClone(DAYTIME) },
          F3: { type: 'fac_bar', name: '霓虹酒吧' },
          F4: { type: 'fac_shop', name: '倉庫門口', map: false },
        },
      },
      { id: 'b_tower', district: 'd_hive', name: '塔下', kind: 'block', map: 'm_t_tower', exits: { E1: { to: 'b_market', arrive: 'E2' } }, facilities: { F1: { type: 'fac_shop', name: '塔下的店', open: {} } } },
      { id: 'b_alley', district: 'd_hive', name: '窄巷', kind: 'block', map: 'm_t_alley', exits: {}, facilities: { F1: { type: 'fac_shop', name: '巷子裡的店', open: {} } } },
    ],
  }
  patch(c)
  return { id: 'or2', content: c as unknown as ContentPack['content'] }
}

/** 一個活動：旗標 busy 開著就在進行（放行測試自己的提交）。 */
const BUSY: Feature = {
  id: 'test_busy',
  install(k) {
    k.activity.define({ kind: 'test_busy', owner: 'test_busy', order: 30, active: (s) => (s.flags.busy === true ? { id: 'busy', label: '忙' } : null), allow: ['commit:test.'], reason: () => '測試的活動進行中。' })
  },
}

/**
 * 條件 works_here 的替身（真的由 work 註冊；使用者 2026-12-09：打烊只請客人）：旗標 job 寫工作地點（設施種類，或「街區 id/標記 id」，同 work 的 job.facility），
 * 問的時候帶 { block, facility（標記）, type }；對得上就是在這一間打工。
 */
const WORKS: Feature = {
  id: 'test_works',
  install(k) {
    k.conditions.register({
      kind: 'works_here', owner: 'test_works', validate: () => [],
      test: (c, { state }) => {
        const job = state.flags.job
        return typeof job === 'string' && (job.includes('/') ? job === `${String(c.block)}/${String(c.facility)}` : job === c.type)
      },
    })
  },
}

type G = ReturnType<typeof makeGame>['game']
const world = (o: { time?: GameState['time']; pack?: ContentPack; features?: Feature[] } = {}): G =>
  makeGame({ features: o.features ?? [worldFeature], content: [o.pack ?? content()], patch: { time: o.time ?? { day: 3, hour: 9, minute: 0 } } }).game

const go = (g: G, block: string, at?: string): Report[] => g.commit(arrive(g.k, g.state, block, at))
const sys = (changes: unknown[], action = 'test.place'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes: changes as never, outcome: { result: 'ok', summary: '測試。' } })
const here = (g: G) => gridHere(g.k, g.state)!
const rooms = (g: G) => Object.values(g.state.maps.instances).filter((i) => i.owner === ROOM_OWNER)
const last = (g: G) => g.state.reports[g.state.reports.length - 1]!
const byAction = (rs: Report[], action: string) => rs.find((r) => r.action === action)
const uses = (g: G) => g.gridView()!.here.uses

/** 從市場西口走進阿蓮雜貨（F1）。 */
function enterShop(g: G): Report[] {
  go(g, 'b_market', 'E1')
  return g.gridMove([1, 1]).reports
}
/** 店裡從門口走開一步再走回門口。 */
function walkOut(g: G): Report[] {
  g.gridMove('north')
  return g.gridMove('south').reports
}

// ===================================================================================================================

describe('不變式 2763：走上 F 就進店', () => {
  it('走到開著、有小地圖的 F：停在 F，接著 world.enter 開小地圖、站門口、location 帶設施、發 enter_facility', () => {
    const g = world()
    const rs = enterShop(g)
    const move = byAction(rs, 'grid.move')!
    const enter = byAction(rs, 'world.enter')!
    expect(move.outcome.summary).toMatch(/^走了 2 格。/)
    expect((move.triggers ?? []).some((t) => t.point === 'enter_facility')).toBe(false)
    expect(enter.outcome.summary).toBe('走進阿蓮雜貨。')
    expect(enter.triggers).toEqual([{ point: 'enter_facility', where: { district: 'd_hive', block: 'b_market', facility: 'fac_shop', marker: 'F1' } }])
    expect(g.state.location).toEqual({ district: 'd_hive', block: 'b_market', facility: 'F1' })
    expect(ROOM_OWNER).toBe('world:room')
    expect(here(g).instance).toMatchObject({ def: 'map_t_shop', owner: 'world:room', ext: { room: { block: 'b_market', facility: 'F1', open: true } } })
    expect(here(g).at).toMatchObject({ sheet: 'main', x: 4, y: 5 })
  })

  it('路上經過也算（只有一條路的窄巷）：停在 F 上進去', () => {
    const g = world()
    go(g, 'b_alley', 'E1')
    const rs = g.gridMove([5, 1]).reports
    expect(byAction(rs, 'grid.move')!.outcome.summary).toMatch(/^走了 2 格。/)
    expect(byAction(rs, 'world.enter')).toBeDefined()
    expect(g.state.location).toEqual({ district: 'd_hive', block: 'b_alley', facility: 'F1' })
  })

  it('站在門（街上的 F）上：location 不帶設施、只列「進去：<店名>」；enterFacility 進得去', () => {
    const g = world()
    enterShop(g)
    walkOut(g)
    expect(g.state.location).toEqual({ district: 'd_hive', block: 'b_market' })
    expect(here(g).at).toMatchObject({ x: 1, y: 1 })
    expect(uses(g)).toEqual([{ id: 'world.enter', name: '進去：阿蓮雜貨', block: null }])
    const [r] = g.commit(enterFacility(g.k, g.state))
    expect(r!.action).toBe('world.enter')
    expect(g.state.location.facility).toBe('F1')
    expect(here(g).instance.owner).toBe('world:room')
  })

  it('不在門上 enterFacility 丟 ActionBlocked', () => {
    const g = world()
    go(g, 'b_market', 'E1')
    expect(() => enterFacility(g.k, g.state)).toThrow(ActionBlocked)
  })
})

describe('不變式 2764：出店與店裡', () => {
  it('店裡走路不加時間、不加 world.steps、不發 walk', () => {
    const g = world()
    enterShop(g)
    const t0 = toMinutes(g.state.time)
    const s0 = worldOf(g.state).steps
    const rs = [...g.gridMove([4, 1]).reports, ...g.gridMove([7, 1]).reports, ...g.gridMove([1, 1]).reports]
    expect(toMinutes(g.state.time)).toBe(t0)
    expect(worldOf(g.state).steps).toBe(s0)
    expect(rs.flatMap((r) => r.triggers ?? []).filter((t) => t.point === 'walk')).toEqual([])
  })

  it('剛進門站在 E 上：列「回到街上」', () => {
    const g = world()
    enterShop(g)
    expect(uses(g)).toEqual([{ id: 'world.leave', name: '回到街上', block: null }])
  })

  it('走上門口 E：world.leave 關掉小地圖、站回 F、location 不帶設施', () => {
    const g = world()
    enterShop(g)
    const leave = byAction(walkOut(g), 'world.leave')!
    expect(leave.outcome.summary).toBe('從阿蓮雜貨出來，回到街上。')
    expect(g.state.location).toEqual({ district: 'd_hive', block: 'b_market' })
    expect(here(g).instance.owner).toBe('world')
    expect(here(g).at).toMatchObject({ x: 1, y: 1 })
    expect(rooms(g)).toEqual([])
  })

  it('leaveFacility：店裡直接出來；不在店裡丟 ActionBlocked', () => {
    const g = world()
    enterShop(g)
    g.gridMove([4, 2])
    const [r] = g.commit(leaveFacility(g.k, g.state))
    expect(r!.action).toBe('world.leave')
    expect(g.state.location.facility).toBeUndefined()
    expect(() => leaveFacility(g.k, g.state)).toThrow(ActionBlocked)
  })

  it('從門上走開不會又進去', () => {
    const g = world()
    enterShop(g)
    walkOut(g)
    const rs = g.gridMove('south').reports
    expect(byAction(rs, 'world.enter')).toBeUndefined()
    expect(here(g).instance.owner).toBe('world')
    expect(here(g).at).toMatchObject({ x: 1, y: 2 })
  })

  it('人在店裡存檔讀檔：實例與 location 照舊，讀回來走得出去', () => {
    const g = world()
    enterShop(g)
    g.gridMove([4, 2])
    const g2 = world()
    expect(g2.load(g.save())).toBeNull()
    expect(g2.state.location).toEqual(g.state.location)
    expect(here(g2).instance).toMatchObject({ owner: 'world:room', def: 'map_t_shop' })
    expect(here(g2).at).toMatchObject({ x: 4, y: 2 })
    expect(byAction(g2.gridMove([4, 5]).reports, 'world.leave')).toBeDefined()
  })
})

describe('不變式 2765：營業時間', () => {
  it('hoursText', () => {
    expect(hoursText(undefined)).toBe('全天')
    expect(hoursText({})).toBe('全天')
    expect(hoursText({ time: ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late'] })).toBe('全天')
    expect(hoursText({ time: ['morning', 'noon', 'afternoon'] })).toBe('上午～下午')
    expect(hoursText({ time: ['afternoon', 'morning', 'noon'] })).toBe('上午～下午')
    expect(hoursText({ time: ['prime', 'late', 'dawn'] })).toBe('黃金時段～清晨')
    expect(hoursText({ time: ['dawn', 'morning', 'noon', 'afternoon', 'prime'] })).toBe('清晨～黃金時段')
    expect(hoursText({ time: ['late'] })).toBe('深夜')
    expect(hoursText({ time: ['morning', 'prime'] })).toBe('上午、黃金時段')
    expect(hoursText({ time: ['dawn', 'noon', 'late'] })).toBe('中午、深夜～清晨')
    expect(hoursText({ weekday: [5] })).toBe('週六全天')
    expect(hoursText({ weekday: [5], time: ['prime', 'late'] })).toBe('週六的黃金時段～深夜')
    expect(hoursText({ weekday: [5, 6] })).toBe('週六～週日全天')
    expect(hoursText({ weekday: [0, 2, 4], time: ['morning'] })).toBe('週一、週三、週五的上午')
    expect(hoursText({ weekday: [0, 1, 2, 3, 4, 5, 6], time: ['morning'] })).toBe('上午')
  })

  it('closedReason', () => {
    expect(closedReason('上午～下午')).toBe('現在沒有開。營業時間：上午～下午。')
  })

  it('facilityHours 與 facilityOpen：那一間的 open 蓋掉種類的 hours，{} 是全天', () => {
    const day = world()
    const night = world({ time: { day: 3, hour: 21, minute: 0 } })
    expect(facilityHours(day.k, { type: 'fac_shop', name: 'x' })).toEqual(DAYTIME)
    expect(facilityHours(day.k, { type: 'fac_shop', name: 'x', open: {} })).toEqual({})
    expect(facilityHours(day.k, { type: 'fac_stall', name: 'x' })).toBeUndefined()
    expect(facilityOpen(day.k, day.state, { type: 'fac_shop', name: 'x' })).toBe(true)
    expect(facilityOpen(night.k, night.state, { type: 'fac_shop', name: 'x' })).toBe(false)
    expect(facilityOpen(night.k, night.state, { type: 'fac_shop', name: 'x', open: {} })).toBe(true)
    expect(facilityOpen(day.k, day.state, { type: 'fac_bar', name: 'x' })).toBe(false)
    expect(facilityOpen(night.k, night.state, { type: 'fac_stall', name: 'x' })).toBe(true)
  })

  it('一格的設施打烊：列一項灰掉的「進去」，原因帶營業時間；at_facility { open: false } 成立', () => {
    const g = world({ time: { day: 3, hour: 21, minute: 0 } })
    go(g, 'b_market', 'F2')
    expect(g.state.location.facility).toBe('F2')
    expect(uses(g)).toEqual([{ id: 'closed', name: '進去', block: '現在沒有開。營業時間：上午～下午（07:00～19:00）。' }])
    expect(g.k.conditions.test({ kind: 'at_facility', open: false } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules } as never)).toBe(true)
  })

  it('有小地圖的打烊：走上 F 停在 F、不進去，「進去」灰掉帶原因，enterFacility 丟同一句', () => {
    const g = world()
    go(g, 'b_market', 'E2')
    const rs = g.gridMove([12, 1]).reports
    expect(byAction(rs, 'world.enter')).toBeUndefined()
    expect(byAction(rs, 'grid.move')!.outcome.summary).toBe('走了 2 格。到了霓虹酒吧。現在沒有開。營業時間：黃金時段～深夜（19:00～03:00）。')
    expect(g.state.location).toEqual({ district: 'd_hive', block: 'b_market' })
    expect(here(g).at).toMatchObject({ x: 12, y: 1 })
    expect(uses(g)).toEqual([{ id: 'world.enter', name: '進去：霓虹酒吧', block: '現在沒有開。營業時間：黃金時段～深夜（19:00～03:00）。' }])
    expect(() => enterFacility(g.k, g.state)).toThrow('現在沒有開。營業時間：黃金時段～深夜（19:00～03:00）。')
  })
})

describe('不變式 4417：走到門口時照走到的時間看開沒開（r50：18:59 出發、走到已經 19:23，還說沒開）', () => {
  it('出發時還沒開、走到時開了：直接進店；出發時還開著、走到時打烊了：停在門口寫原因', () => {
    const open = world({ time: { day: 3, hour: 18, minute: 59 } })
    go(open, 'b_market', 'E2')
    const rs = open.gridMove([12, 1]).reports
    expect(byAction(rs, 'world.enter')!.outcome.summary).toBe('走進霓虹酒吧。')
    expect(byAction(rs, 'world.enter')!.triggers).toEqual([{ point: 'enter_facility', where: { district: 'd_hive', block: 'b_market', facility: 'fac_bar', marker: 'F3' } }])
    expect(open.state.location.facility).toBe('F3')
    const shut = world({ time: { day: 3, hour: 18, minute: 59 } })
    go(shut, 'b_market', 'E1')
    const rs2 = shut.gridMove([1, 1]).reports
    expect(byAction(rs2, 'world.enter')).toBeUndefined()
    expect(byAction(rs2, 'grid.move')!.outcome.summary).toContain('到了阿蓮雜貨。現在沒有開。')
  })
})

describe('不變式 2766：打烊請出去', () => {
  it('人在店裡時打烊：回合結束一份 world.closed_out，站回 F；店的實例留著，下次進門清掉', () => {
    const g = world({ time: { day: 3, hour: 18, minute: 30 } })
    enterShop(g)
    expect(g.state.location.facility).toBe('F1')
    passTime(g, 60)
    expect(last(g).action).toBe('world.closed_out')
    expect(last(g).outcome.summary).toBe('阿蓮雜貨打烊了，你被請回街上。')
    expect(g.state.location).toEqual({ district: 'd_hive', block: 'b_market' })
    expect(here(g).instance.owner).toBe('world')
    expect(here(g).at).toMatchObject({ x: 1, y: 1 })
    expect(rooms(g)).toHaveLength(1)
    passTime(g, 14 * 60) // 隔天 09:32
    g.commit(enterFacility(g.k, g.state))
    expect(rooms(g)).toHaveLength(1)
    expect(here(g).instance.owner).toBe('world:room')
  })

  it('還開著：不請', () => {
    const g = world()
    enterShop(g)
    passTime(g, 60)
    expect(g.state.location.facility).toBe('F1')
    expect(here(g).instance.owner).toBe('world:room')
  })

  it('被帶進打烊中的店（ext.room.open 是 false）：不請', () => {
    const g = world({ time: { day: 3, hour: 21, minute: 0 } })
    go(g, 'b_market', 'F1')
    expect(here(g).instance.ext).toMatchObject({ room: { open: false } })
    passTime(g, 60)
    expect(g.state.location.facility).toBe('F1')
    expect(here(g).instance.owner).toBe('world:room')
  })

  it('活動進行中延到之後的回合', () => {
    const g = world({ time: { day: 3, hour: 18, minute: 30 }, features: [worldFeature, BUSY] })
    enterShop(g)
    g.commit(sys([{ op: 'flag', key: 'busy', value: true }]))
    passTime(g, 60)
    expect(g.state.location.facility).toBe('F1')
    g.commit(sys([{ op: 'flag', key: 'busy', value: null }]))
    expect(g.state.location.facility).toBeUndefined()
    expect(g.state.reports.some((r) => r.action === 'world.closed_out')).toBe(true)
  })
})

describe('不變式 2766（只請客人；使用者 2026-12-09）：在這一間打工的人不請', () => {
  const evening = { day: 3, hour: 18, minute: 30 }
  const setJob = (g: G, job: string) => g.commit(sys([{ op: 'flag', key: 'job', value: job }]))
  /** 進阿蓮雜貨（F1，上午～下午營業）、過一小時到打烊之後。 */
  const closeUp = (g: G): void => {
    enterShop(g)
    passTime(g, 60)
  }

  it('在這一間打工（工作地點寫「街區/標記」）：打烊照樣待著，不發 closed_out', () => {
    const g = world({ time: evening, features: [worldFeature, WORKS] })
    setJob(g, 'b_market/F1')
    closeUp(g)
    expect(g.state.location).toEqual({ district: 'd_hive', block: 'b_market', facility: 'F1' })
    expect(here(g).instance.owner).toBe('world:room')
    expect(g.state.reports.some((r) => r.action === 'world.closed_out')).toBe(false)
  })

  it('工作地點寫設施種類：這一間是那一種也算在這裡打工', () => {
    const g = world({ time: evening, features: [worldFeature, WORKS] })
    setJob(g, 'fac_shop')
    closeUp(g)
    expect(g.state.location.facility).toBe('F1')
    expect(g.state.reports.some((r) => r.action === 'world.closed_out')).toBe(false)
  })

  it('同一間店的客人（沒有這份工作）：照樣請出去', () => {
    const g = world({ time: evening, features: [worldFeature, WORKS] })
    closeUp(g)
    expect(last(g).action).toBe('world.closed_out')
    expect(g.state.location).toEqual({ district: 'd_hive', block: 'b_market' })
    expect(here(g).instance.owner).toBe('world')
  })

  it('換一間自己沒有工作的店：照樣請（工作在別的街區、別的標記、別的種類都不算）', () => {
    for (const job of ['b_tower/F1', 'b_market/F3', 'fac_bar']) {
      const g = world({ time: evening, features: [worldFeature, WORKS] })
      setJob(g, job)
      closeUp(g)
      expect(last(g).action, job).toBe('world.closed_out')
      expect(g.state.location, job).toEqual({ district: 'd_hive', block: 'b_market' })
    }
  })

  it('沒有人註冊 works_here：當成客人，請出去', () => {
    const g = world({ time: evening })
    expect(g.k.conditions.kinds()).not.toContain('works_here')
    closeUp(g)
    expect(last(g).action).toBe('world.closed_out')
  })
})

describe('不變式 2767：帶進店與清掉', () => {
  it('arrive 到有小地圖的 F：先開街區、再開小地圖（id 接在後面），站門口、location 帶設施', () => {
    const g = world()
    g.commit(arrive(g.k, g.state, 'b_market', 'F1'))
    const all = Object.values(g.state.maps.instances)
    const streetInst = all.find((i) => i.owner === 'world')!
    const room = all.find((i) => i.owner === 'world:room')!
    expect(Number(room.id.slice(1))).toBe(Number(streetInst.id.slice(1)) + 1)
    expect(here(g).instance.id).toBe(room.id)
    expect(here(g).at).toMatchObject({ x: 4, y: 5 })
    expect(g.state.location).toEqual({ district: 'd_hive', block: 'b_market', facility: 'F1' })
    expect(room.ext).toMatchObject({ room: { block: 'b_market', facility: 'F1', open: true } })
  })

  it('效果 move 從一間店帶到另一塊的店：前一間的小地圖關掉', () => {
    const g = world()
    enterShop(g)
    const res = g.k.effects.resolve([{ kind: 'move', block: 'b_tower', at: 'F1' }] as never, effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(res.errors).toEqual([])
    g.commit(sys(res.changes))
    expect(g.state.location).toEqual({ district: 'd_hive', block: 'b_tower', facility: 'F1' })
    expect(rooms(g)).toHaveLength(1)
    expect(here(g).instance).toMatchObject({ owner: 'world:room', ext: { room: { block: 'b_tower', facility: 'F1' } } })
  })

  it('帶到別的標記：店的小地圖也關掉', () => {
    const g = world()
    enterShop(g)
    go(g, 'b_tower', 'E1')
    expect(rooms(g)).toEqual([])
    expect(here(g).instance.owner).toBe('world')
    expect(g.state.location).toEqual({ district: 'd_hive', block: 'b_tower' })
  })
})

describe('不變式 2768：worldView', () => {
  it('每一間多 room 與 hours，沒開的原因帶營業時間；不在店裡 room 是 null', () => {
    const g = world()
    go(g, 'b_market', 'E1')
    const v = worldView(g.k, g.state)
    expect(v.room).toBeNull()
    expect(v.facilities).toEqual([
      { marker: 'F1', at: [1, 1], name: '阿蓮雜貨', type: 'fac_shop', typeName: '雜貨店', functions: [], open: true, reason: null, room: true, hours: '上午～下午（07:00～19:00）' },
      { marker: 'F2', at: [6, 1], name: '小攤', type: 'fac_stall', typeName: '攤販', functions: [], open: true, reason: null, room: false, hours: '上午～下午（07:00～19:00）' },
      { marker: 'F3', at: [12, 1], name: '霓虹酒吧', type: 'fac_bar', typeName: '酒吧', functions: [], open: false, reason: '現在沒有開。營業時間：黃金時段～深夜（19:00～03:00）。', room: true, hours: '黃金時段～深夜（19:00～03:00）' },
      { marker: 'F4', at: [1, 3], name: '倉庫門口', type: 'fac_shop', typeName: '雜貨店', functions: [], open: true, reason: null, room: false, hours: '上午～下午（07:00～19:00）' },
    ])
  })

  it('在店裡：room 是這一間，facility 照舊', () => {
    const g = world()
    enterShop(g)
    const v = worldView(g.k, g.state)
    expect(v.room).toEqual({ marker: 'F1', name: '阿蓮雜貨', type: 'fac_shop', typeName: '雜貨店', hours: '上午～下午（07:00～19:00）', open: true })
    expect(v.facility).toMatchObject({ marker: 'F1', name: '阿蓮雜貨', type: 'fac_shop' })
    expect(v.block).toEqual({ id: 'b_market', name: '市場', kind: 'block' })
  })
})

describe('不變式 2769：看「是不是街區圖」的三處', () => {
  const T_GEN = { id: 't_gen', name: '雜貨店', catalog: ['consumable'], buys: ['consumable'], grade_max: 3, cash: true, shop_mult: 0.9, temper: 0 }
  const withShops = (): ContentPack => content((c) => {
    c.shop_type = [structuredClone(T_GEN)]
    c.item = []
    c.shop = [
      { id: 's_t', type: 't_gen', name: '雜貨', district: 'd_hive', block: 'b_market', facility: 'F1' },
      { id: 's_t4', type: 't_gen', name: '倉庫', district: 'd_hive', block: 'b_market', facility: 'F4' },
    ]
  })

  it('商店：店裡從街上那一格轉來的有「進店」；站在門上不列；一格的店照舊列', () => {
    const g = world({ pack: withShops(), features: [worldFeature, tradeFeature] })
    enterShop(g)
    expect(facilityUsesHere(g.k, g.state)).toContainEqual({ id: 'trade.shop:s_t', name: '進店：雜貨', block: null })
    walkOut(g)
    expect(uses(g)).toEqual([{ id: 'world.enter', name: '進去：阿蓮雜貨', block: null }])
    go(g, 'b_market', 'F4')
    expect(uses(g).map((u) => u.id)).toContain('trade.shop:s_t4')
  })

  it('任務的 hereMatches：facility 地圖算街區', () => {
    const g = world()
    expect(hereMatches(g.k as never, g.state, undefined, 'facility')).toBe(true)
    expect(hereMatches(g.k as never, g.state, undefined, 'block')).toBe(true)
    expect(hereMatches(g.k as never, g.state, undefined, 'site')).toBe(false)
  })

  it('逛街直播：kindBlocks 把 facility 地圖也當成街區（文字檢查）', () => {
    const src = readFileSync(new URL('../../src/features/live/slot.ts', import.meta.url), 'utf8')
    const fn = src.slice(src.indexOf('function kindBlocks'), src.indexOf('function kindBlocks') + 800)
    expect(fn).toMatch(/isFacilityMapKind\(/)
  })
})

describe('不變式 2770：載入檢查', () => {
  const bad = (patch: (c: Record<string, Rec[]>) => void) => () => world({ pack: content(patch) })
  const market = (c: Record<string, Rec[]>) => c.block!.find((b) => b.id === 'b_market')!
  const type = (c: Record<string, Rec[]>, id: string) => c.facility_type!.find((t) => t.id === id)!

  it('合格的資料沒有問題；staff 寫 false 也可以', () => {
    expect(worldProblems(world().k)).toEqual([])
    expect(bad((c) => { market(c).facilities.F1.staff = false; type(c, 'fac_stall').staff = false })).not.toThrow()
  })

  it('街區那一間的 map、staff、bgm 格式', () => {
    expect(bad((c) => { market(c).facilities.F1.map = 3 })).toThrow(/block\/b_market.*facilities\/F1：map/)
    expect(bad((c) => { market(c).facilities.F1.staff = '' })).toThrow(/facilities\/F1：staff/)
    expect(bad((c) => { market(c).facilities.F1.bgm = 'Bad Id' })).toThrow(/facilities\/F1：bgm/)
  })

  it('種類的 hours、map、staff 格式', () => {
    expect(bad((c) => { type(c, 'fac_shop').hours = { time: ['teatime'] } })).toThrow(/facility_type\/fac_shop.*hours\.time/)
    expect(bad((c) => { type(c, 'fac_shop').hours = { weekday: [7] } })).toThrow(/facility_type\/fac_shop.*hours\.weekday/)
    expect(bad((c) => { type(c, 'fac_shop').hours = 'day' })).toThrow(/facility_type\/fac_shop.*hours/)
    expect(bad((c) => { type(c, 'fac_shop').map = 5 })).toThrow(/facility_type\/fac_shop.*map/)
    expect(bad((c) => { type(c, 'fac_shop').staff = 0 })).toThrow(/facility_type\/fac_shop.*staff/)
  })

  it('map 的字串要查得到、而且是 kind facility', () => {
    expect(bad((c) => { market(c).facilities.F1.map = 'map_nope' })).toThrow(/map_nope/)
    expect(bad((c) => { market(c).facilities.F1.map = 'm_t_tower' })).toThrow(/block\/b_market.*F1.*不是設施的小地圖/)
    expect(bad((c) => { type(c, 'fac_bar').map = 'm_t_tower' })).toThrow(/facility_type\/fac_bar.*不是設施的小地圖/)
  })
})

describe('0i9：有別的活動（潛入）擋著時，進店、出店、前往的項目灰掉並寫原因', () => {
  const blocker: Feature = {
    id: 'toy_blocker',
    install(k) {
      k.activity.define({
        kind: 'toy_block', owner: 'toy_blocker', order: 50,
        active: (s) => (s.ext.toy_block ? { id: 'tb', label: '潛入中' } : null),
        allow: ['commit:dummy.'],
        reason: () => '你的意識在網內，身體躺在潛艙店。先登出。',
        start: () => [],
      })
    },
  }
  it('店裡的「回到街上」：擋著時 block 是原因，沒擋時還是 null', () => {
    const g = world({ features: [worldFeature, blocker] })
    enterShop(g)
    expect(uses(g)).toEqual([{ id: 'world.leave', name: '回到街上', block: null }])
    g.k.changes.applyAll(g.state, [{ op: 'ext', key: 'toy_block', value: true } as never])
    expect(uses(g)).toEqual([{ id: 'world.leave', name: '回到街上', block: '你的意識在網內，身體躺在潛艙店。先登出。' }])
  })
})

// ===================================================================================================================

describe('進門也問今天有沒有開（掛點 world.enter_facility；fix-v016 L9 ③）', () => {
  /** 別的功能（真的由 trade 回答：區域狀態把裡面的店全關了）的替身：旗標 shut 寫的那一間今天沒開。 */
  const SHUT: Feature = {
    id: 'test_shut',
    install(k) {
      k.hooks.on('world.enter_facility', 'test_shut', ({ state, block, facility }) => (state.flags.shut === `${block}/${facility}` ? '火拼：阿蓮雜貨今天沒開門。' : undefined))
    },
  }
  const WHY = '火拼：阿蓮雜貨今天沒開門。'
  const shutGame = (): G => {
    const g = world({ features: [worldFeature, SHUT, WORKS] })
    go(g, 'b_market', 'E1')
    g.commit(sys([{ op: 'flag', key: 'shut', value: 'b_market/F1' }]))
    return g
  }

  it('走到門口：停在門上、不進店，寫出原因；站在門上「進去」灰掉、同一句；別間照開', () => {
    const g = shutGame()
    const rs = g.gridMove([1, 1]).reports
    expect(byAction(rs, 'world.enter')).toBeUndefined()
    expect(byAction(rs, 'grid.move')!.outcome.summary).toContain(`到了阿蓮雜貨。${WHY}`)
    expect(rooms(g)).toEqual([])
    expect(uses(g)).toEqual([expect.objectContaining({ id: 'world.enter', block: WHY })])
    expect(() => enterFacility(g.k, g.state)).toThrow(WHY)
    expect(worldView(g.k, g.state).facilities.map((f) => [f.marker, f.reason === WHY])).toEqual([['F1', true], ['F2', false], ['F3', false], ['F4', false]])
    g.commit(sys([{ op: 'flag', key: 'shut', value: false }]))
    expect(uses(g)).toEqual([expect.objectContaining({ id: 'world.enter', block: null })])
    expect(g.commit(enterFacility(g.k, g.state))[0]!.outcome.summary).toBe('走進阿蓮雜貨。')
  })

  it('有人說非讓他進去不可（world.enter_facility.allow；任務點在裡面）：照開，只解除今天沒開的原因', () => {
    const g = shutGame()
    g.k.hooks.on('world.enter_facility.allow', 'test_allow', ({ facility }) => facility === 'F1' || undefined)
    expect(g.gridMove([1, 1]).reports.map((r) => r.action)).toContain('world.enter')
  })

  it('玩家要的前往（效果 move）一樣擋；在這一間打工的人與內建的事件照樣進得去', () => {
    const g = shutGame()
    const errors = (source: 'player' | 'builtin') => g.k.effects.validate([{ kind: 'move', block: 'b_market', at: 'F1' }], effectCtx(g.k, g.state, { source }))
    expect(errors('player').join()).toContain('火拼：阿蓮雜貨今天沒開門')
    expect(errors('builtin')).toEqual([])
    g.commit(sys([{ op: 'flag', key: 'job', value: 'fac_shop' }]))
    expect(errors('player')).toEqual([])
  })
})
