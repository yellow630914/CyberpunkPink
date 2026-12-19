// 白箱第 5c 批（W5c-39～W5c-43）：features/sites 沒走到的分支（進要地、進任務區域的每一條擋法；入口的條件沒有說明時的退路；
// 任務區域 gen、flood 的格式；層的 hazard；讀存檔的容錯；載入之後查別的內容的每一條）。
// 不變式：見 dev/work/whitebox-5c.md「新不變式（4185～4232）」。範圍：dev/work/whitebox-plan.md 第 5 批「其餘」；起點 dev/reports/whitebox/coverage-0.md。
// 規格：SITES 第 1.3、11、15 節；dev/adr/0021 W101～W109；dev/work/M6-sites.md、M6-areas.md；M7-world-gaps（hazard、flood、regen、警報）。
// 內容用最小的假 k（content、conditions、battle 只放用得到的）；不讀 engine/data。

import { describe, expect, it } from 'vitest'
import type { GameState } from '../../src'
import { ActionBlocked } from '../../src'
import { areaProblems } from '../../src/features/sites/areas'
import { startArea } from '../../src/features/sites/areaRun'
import { entryBlock, startSite } from '../../src/features/sites/enter'
import { floorId, floorName, hazardProblems, readSites, siteReadyProblems, siteWarnings, spawnOn } from '../../src/features/sites/model'
import { makeState } from '../../src/testkit'

type Rec = Record<string, any>

function fakeK(kinds: Record<string, Record<string, Rec>>, o: { test?: boolean; explain?: string | null; units?: string[] } = {}): any {
  return {
    content: {
      hasKind: (kind: string) => kind in kinds,
      get: (kind: string, id: string) => kinds[kind]?.[id],
      has: (kind: string, id: string) => !!kinds[kind]?.[id],
      list: (kind: string) => Object.values(kinds[kind] ?? {}),
    },
    conditions: { test: () => o.test ?? true, explain: () => o.explain ?? null, validate: () => [] },
    battle: { getUnitSource: (from: string) => (o.units ?? []).includes(from) || undefined },
  }
}

const SHEET = (id: string, name: string, cells: Rec[]) => ({ id, name, size: [5, 3], layout: ['#####', '#...#', '#####'], cells })
const MAP_S = { id: 'm_s', kind: 'site', size: [5, 3], sheets: [SHEET('f1', '一樓', [{ id: 'E1', at: [1, 1], mark: 'E', name: '門' }, { id: 'G1', at: [2, 1], mark: 'G', name: '崗' }]), SHEET('f2', '頂樓', [{ id: 'X1', at: [3, 1], mark: 'L', name: '箱', kind: 'loot' }])] }
const SITE: Rec = {
  id: 's_a', name: '甲大樓', district: 'd1', grade: 2, map: 'm_s', floors: [{ id: 'f1', name: '一樓' }, { id: 'f2' }],
  entries: [
    { id: 'e1', name: '正門', from: { block: 'b1', facility: 'F1' }, land: { floor: 1, at: 'E1' } },
    { id: 'e2', name: '側門', from: { block: 'b1', facility: 'F2' }, land: { floor: 'f1', at: 'E1' }, requires: { kind: 'flag', key: 'x' } },
  ],
}
const MAP_A = { id: 'm_a', kind: 'area', size: [5, 3], sheets: [SHEET('a1', '外圍', [{ id: 'E1', at: [1, 1], mark: 'E', name: '入口' }])] }
const AREA: Rec = { id: 'a_x', name: '下水道', district: 'd1', grade: 1, map: 'm_a', entrance: { block: 'b1', facility: 'F3' }, light: 'lit', refresh: { mode: 'never' } }

const blocked = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
  return ''
}
/** 站在某一份實例裡（ext.sites.run 與 maps.instances 都在）。 */
function inside(run: Rec): GameState {
  const s = makeState()
  s.ext.sites = { seq: 1, run: { entry: 'e1', floor: 'f1', since: 0, ...run } }
  s.maps.instances[run.map] = { id: run.map, def: 'm_s', sheets: {} } as never
  return s
}

describe('W5c-39 進要地的擋法（SITES 1.3 節；dev/work/M6-sites.md 第 3、6 項：每一條各一句，都不改狀態）', () => {
  const k = fakeK({ site: { s_a: SITE, s_b: { ...SITE, id: 's_b', name: '乙倉庫' } }, special_map: { m_s: MAP_S } })
  it('setup 沒寫 site、要地查不到、入口查不到', () => {
    const s = makeState()
    expect(blocked(() => startSite(k, s, { site: '' }))).toBe('要進哪一處要地？（setup 要寫 site）')
    expect(blocked(() => startSite(k, s, 'x'))).toBe('要進哪一處要地？（setup 要寫 site）')
    expect(blocked(() => startSite(k, s, { site: 's_z' }))).toBe('沒有「s_z」這處要地。')
    expect(blocked(() => startSite(k, s, { site: 's_a', entry: 'e9' }))).toBe('甲大樓沒有「e9」這個入口。')
  })

  it('已經在同一處又指定入口：你已經在裡面了；在別處（不是地下通道）：先離開那一處；實例不在了當作不在裡面', () => {
    expect(blocked(() => startSite(k, inside({ kind: 'site', id: 's_a', map: 'i1' }), { site: 's_a', entry: 'e1' }))).toBe('你已經在甲大樓裡了。')
    expect(blocked(() => startSite(k, inside({ kind: 'site', id: 's_b', map: 'i1' }), { site: 's_a', entry: 'e1' }))).toBe('先離開乙倉庫。')
    // 任務區域裡、區的內容不見了：用 id
    expect(blocked(() => startSite(k, inside({ kind: 'area', id: 'a_gone', map: 'i1' }), { site: 's_a', entry: 'e1' }))).toBe('先離開a_gone。')
    const gone = inside({ kind: 'site', id: 's_b', map: 'i1' })
    delete gone.maps.instances.i1
    const shut = fakeK({ site: { s_a: SITE, s_b: { ...SITE, id: 's_b', name: '乙倉庫' } }, special_map: { m_s: MAP_S } }, { test: false, explain: '要先有通行證。' })
    expect(blocked(() => startSite(shut, gone, { site: 's_a', entry: 'e2' }))).toBe('要先有通行證。')
  })

  it('事件的 move（沒指定入口）：層查不到、那一層沒有這個標記', () => {
    const s = makeState()
    expect(blocked(() => startSite(k, s, { site: 's_a', floor: 3 }))).toBe('甲大樓沒有第「3」層。')
    expect(blocked(() => startSite(k, s, { site: 's_a', floor: 'f2', at: 'E1' }))).toBe('甲大樓的f2上沒有標記 E1。')
  })

  it('entryBlock：沒寫 requires 是 null；不成立而條件沒有說明：退回「條件還沒有成立。」', () => {
    const e2 = SITE.entries[1]
    expect(entryBlock(fakeK({}), makeState(), SITE.entries[0])).toBeNull()
    expect(entryBlock(fakeK({}, { test: false, explain: null }), makeState(), e2)).toBe('條件還沒有成立。')
    expect(entryBlock(fakeK({}, { test: false, explain: '要先有通行證。' }), makeState(), e2)).toBe('要先有通行證。')
    expect(blocked(() => startSite(fakeK({ site: { s_a: SITE }, special_map: { m_s: MAP_S } }, { test: false }), makeState(), { site: 's_a', entry: 'e2' }))).toBe('條件還沒有成立。')
  })
})

describe('W5c-40 進任務區域的擋法（SITES 第 11 節；dev/work/M6-areas.md：每一條各一句）', () => {
  const k = fakeK({ area: { a_x: AREA, a_nomap: { ...AREA, id: 'a_nomap', name: '斷橋', map: 'm_none' } }, special_map: { m_a: MAP_A }, site: { s_b: { ...SITE, id: 's_b', name: '乙倉庫' } } })
  it('setup 沒寫 area、區查不到、地圖打不開、在別處要先離開', () => {
    const s = makeState()
    expect(blocked(() => startArea(k, s, { area: 3 }))).toBe('要進哪一個任務區域？（setup 要寫 area）')
    expect(blocked(() => startArea(k, s, { area: 'a_z' }))).toBe('沒有「a_z」這個任務區域。')
    expect(blocked(() => startArea(k, s, { area: 'a_nomap' }))).toBe('斷橋的地圖現在打不開。')
    expect(blocked(() => startArea(fakeK({ area: { a_x: AREA } }), s, { area: 'a_x' }))).toBe('下水道的地圖現在打不開。')
    expect(blocked(() => startArea(k, inside({ kind: 'site', id: 's_b', map: 'i1' }), { area: 'a_x' }))).toBe('先離開乙倉庫。')
  })

  it('落腳處：層查不到、那一層沒有這個標記', () => {
    const s = makeState()
    expect(blocked(() => startArea(k, s, { area: 'a_x', floor: 2 }))).toBe('下水道沒有第「2」層。')
    expect(blocked(() => startArea(k, s, { area: 'a_x', floor: 1, at: 'Z9' }))).toBe('下水道的外圍上沒有標記 Z9。')
  })
})

describe('W5c-41 任務區域 gen、flood 的格式（M7-world-gaps：regen 的生成參數、淹水的層）', () => {
  const k = fakeK({})
  const base = { name: '區', district: 'd1', grade: 1, map: 'm', entrance: { block: 'b', facility: 'F' }, light: 'lit', refresh: { mode: 'regen' } }
  it('gen：不是物件、多寫的鍵、carve 範圍、counts 不是物件、記號不認得、範圍壞、安全點最少 1；不是 regen 不能寫', () => {
    expect(areaProblems(k, { ...base, gen: 3 })).toEqual(['gen 要是 { carve?, counts? }'])
    expect(areaProblems(k, { ...base, gen: { seed: 1, carve: [5, 1], counts: [] } })).toEqual(['gen.seed 不是 gen 的欄位（只有 carve、counts）', 'gen.carve 要是 [最少, 最多]，1～500 的整數', 'gen.counts 要是 { M?, P?, L?, R?: [最少, 最多] }'])
    expect(areaProblems(k, { ...base, gen: { counts: { Q: [0, 1], M: [0, 10], R: [0, 2] } } })).toEqual(['gen.counts.Q 不是記號（只有 M、P、L、R）', 'gen.counts.M 要是 [最少, 最多]，0～9 的整數', 'gen.counts.R 最少要 1（每一層至少一個安全點）'])
    expect(areaProblems(k, { ...base, refresh: { mode: 'never' }, gen: {} })).toEqual(['gen 只能和 refresh.mode: regen 一起寫'])
  })

  it('flood：不是物件、多寫的鍵、floors、mode、tide 與 state 至少一樣、tide 的每一欄', () => {
    const b = { ...base, refresh: { mode: 'never' } }
    expect(areaProblems(k, { ...b, flood: [] })).toEqual(['flood 要是 { floors, mode?, tide?, state? }'])
    expect(areaProblems(k, { ...b, flood: { floors: [], mode: 'drain', extra: 1 } })).toEqual([
      'flood.extra 不是 flood 的欄位（只有 floors、mode、tide、state）', 'flood.floors 要是圖的 id 的陣列，至少一層', 'flood.mode 要是 sink（淹水時進不去）或 open（只有淹水時進得去）', 'flood：要寫 tide（潮汐）或 state（區域狀態）至少一樣',
    ])
    expect(areaProblems(k, { ...b, flood: { floors: ['a2'], state: 3 } })).toEqual(['flood.state 要是區域狀態的 id'])
    expect(areaProblems(k, { ...b, flood: { floors: ['a2'], tide: 'high' } })).toEqual(['flood.tide 要是 { per_day, high_hours, offset_hours? }'])
    expect(areaProblems(k, { ...b, flood: { floors: ['a2'], tide: { per_day: 2, high_hours: 12, offset_hours: 24, moon: 1 } } })).toEqual([
      'flood.tide.moon 不是 tide 的欄位（只有 per_day、high_hours、offset_hours）', 'flood.tide.high_hours 要大於 0、小於一個週期（24 ÷ per_day 小時）', 'flood.tide.offset_hours 要是 0～24 之間的數字',
    ])
    expect(areaProblems(k, { ...b, flood: { floors: ['a2'], tide: { per_day: 0, high_hours: 1 } } })).toEqual(['flood.tide.per_day 要是 1～24 的整數（每天漲幾次）'])
    expect(areaProblems(k, { ...b, flood: { floors: ['a2'], tide: { per_day: 2, high_hours: 3, offset_hours: 1.5 } } })).toEqual([])
  })
})

describe('W5c-42 層的 hazard 與讀存檔的容錯（M7-world-gaps；W108 kept/visits；警報）', () => {
  it('hazardProblems：不是物件；多寫的鍵；兩樣都沒寫；resist 壞；fail 沒有 resist、不是物件、多寫、範圍', () => {
    expect(hazardProblems(3, 'floors[0].hazard')).toEqual(['floors[0].hazard 要是 { strain_per_stage?, resist?: { attr, skill?, dc }, fail?: { immersion?, load? } }'])
    expect(hazardProblems({ fail: 'x' }, 'h')).toEqual(['h：至少要寫 strain_per_stage（感載）或 resist（抵抗檢定）其中一樣', 'h.fail 要和 resist（抵抗檢定）一起寫', 'h.fail 要是 { immersion?, load? }'])
    const p = hazardProblems({ strain_per_stage: 101, heat: 1, resist: { attr: 'body', dc: 0 }, fail: { immersion: 11, load: 0, burn: 1 } }, 'h')
    expect(p).toContain('h.heat 不是 hazard 的欄位（只有 strain_per_stage、resist、fail）')
    expect(p).toContain('h.strain_per_stage 要是 0～100 的整數（感載）')
    expect(p.some((m) => m.startsWith('h.resist 要是 { attr'))).toBe(true)
    expect(p).toContain('h.fail.burn 不是 fail 的欄位（只有 immersion、load）')
    expect(p).toContain('h.fail.immersion 要是 1～10 的整數（沉溺）')
    expect(p).toContain('h.fail.load 要是 1～100 的整數（感載）')
  })

  it('readSites：run 缺欄位當沒有；kept 只留文字、visits 只留非負整數；警報的時刻不是有限的數拿掉；done 只收 true；camped 負的拿掉', () => {
    const r = readSites({ ext: { sites: { seq: -1, run: { kind: 'site', id: 's', map: 'i', entry: 'e', floor: 'f', since: 0, alarm: { at: Infinity } }, kept: { a: 'i1', b: 3 }, visits: { a: 2, b: -1, c: 1.5 }, camped: -5 } } } as never)
    expect(r).toEqual({ run: { kind: 'site', id: 's', map: 'i', entry: 'e', floor: 'f', since: 0 }, seq: 0, kept: { a: 'i1' }, visits: { a: 2 } })
    expect(readSites({ ext: { sites: { run: { kind: 'site', id: 's', map: 'i', entry: 'e', floor: 'f', since: 0, alarm: { at: 10, done: 'yes' } } } } } as never).run!.alarm).toEqual({ at: 10 })
    expect(readSites({ ext: { sites: { run: { kind: 'boat', id: 's', map: 'i', entry: 'e', floor: 'f', since: 0 } } } } as never).run).toBeUndefined()
    expect(readSites({ ext: { sites: 'x' } } as never)).toEqual({ seq: 0 })
  })

  it('floorId／floorName／spawnOn：整數超出範圍與不認得的 id 是 null；層沒寫名字用圖的名字、圖查不到用 id；沒有 E 用第一個走得上去的格子、一格都沒有是 null', () => {
    expect(floorId(SITE as never, 0)).toBeNull()
    expect(floorId(SITE as never, 'f9')).toBeNull()
    expect(floorId(SITE as never, 2)).toBe('f2')
    expect(floorName(fakeK({ special_map: { m_s: MAP_S } }), SITE as never, 'f2')).toBe('頂樓')
    expect(floorName(fakeK({}), SITE as never, 'f2')).toBe('f2')
    expect(floorName(fakeK({ special_map: { m_s: MAP_S } }), SITE as never, 'f9')).toBe('f9')
    expect(spawnOn(MAP_S.sheets[1] as never)).toEqual([1, 1])
    expect(spawnOn(MAP_S.sheets[1] as never, 'Z')).toBeNull()
    expect(spawnOn({ id: 'w', name: '牆', size: [3, 1], layout: ['###'] } as never)).toBeNull()
  })
})

describe('W5c-43 載入之後查別的內容（dev/work/M6-sites.md 第 1 項；SITES 1.3 節：每一條寫出是哪處要地）', () => {
  const kinds = (site: Rec, more: Record<string, Record<string, Rec>> = {}) => ({ site: { [site.id]: site }, special_map: { m_s: MAP_S }, district: { d1: { id: 'd1' } }, faction: { f1: { id: 'f1' } }, block: { b1: { id: 'b1', facilities: { F1: {}, F2: {} } } }, ...more })
  it('地圖查不到：一句，其餘不查', () => {
    expect(siteReadyProblems(fakeK(kinds({ ...SITE, map: 'm_none' })))).toEqual(['site/s_a：map m_none 查不到（special_map）'])
  })

  it('district、owner、reinforce 的來源、地下通道的另一頭（要地、層、標記）、守衛的層與標記', () => {
    const site = {
      ...SITE, district: 'd9', owner: 'f9', reinforce: { foes: [{ from: 'ghost' }] },
      entries: [
        SITE.entries[0],
        { id: 'e3', name: '通道', from: { site: 's_z', floor: 1, at: 'E1' }, land: { floor: 'f2', at: 'X1' } },
        { id: 'e4', name: '通道二', from: { site: 's_a', floor: 9, at: 'E1' }, land: { floor: 'f1', at: 'E1' } },
        { id: 'e5', name: '通道三', from: { site: 's_a', floor: 2, at: 'Q1' }, land: { floor: 'f1', at: 'E1' }, fight: { foes: [{ from: 'unit' }, { from: 'drone' }] } },
      ],
      guards: { f9: {}, f1: { E1: { foes: [{ from: 'actor' }] }, Z1: { foes: [] } } },
    }
    const p = siteReadyProblems(fakeK(kinds(site), { units: [] }))
    expect(p).toEqual([
      'site/s_a：district d9 查不到',
      'site/s_a：owner f9 查不到（faction）',
      'site/s_a：reinforce.foes：沒有「ghost」這種單位的來源（還沒有功能註冊它）',
      'site/s_a：entries[1]（e3）.land.at X1 要是 E（入口）標記（拿到 L）',
      'site/s_a：entries[1]（e3）.from.site s_z 查不到',
      'site/s_a：entries[2]（e4）.from.floor 9 不是要地 s_a 的樓層',
      'site/s_a：entries[3]（e5）.from.at Q1 在 s_a 的 f2 上查不到',
      'site/s_a：entries[3]（e5）.fight.foes：沒有「drone」這種單位的來源（還沒有功能註冊它）',
      'site/s_a：guards.f9 不是這處要地的樓層',
      'site/s_a：guards.f1.E1 要是 G（保全崗）標記（拿到 E）',
      'site/s_a：guards.f1.Z1 在 f1 上查不到',
    ])
    // 有人註冊了 drone：那一句不見
    expect(siteReadyProblems(fakeK(kinds(site), { units: ['drone'] })).some((m) => m.includes('drone'))).toBe(false)
  })

  it('siteWarnings：每個入口都要打一場；寫了 alarm_minutes 卻沒有 reinforce', () => {
    const all = { ...SITE, entries: SITE.entries.map((e: Rec) => ({ ...e, fight: { foes: [] } })) }
    expect(siteWarnings(fakeK({ site: { s_a: all } }))).toEqual(['要地 s_a（甲大樓）的每個入口都要先打一場：SITES 1.3 要求至少有一種不用打。'])
    const alarm = { ...SITE, entries: [SITE.entries[0], { ...SITE.entries[1], alarm_minutes: 30 }] }
    expect(siteWarnings(fakeK({ site: { s_a: alarm } }))).toEqual(['要地 s_a（甲大樓）有入口寫了 alarm_minutes 卻沒寫 reinforce：警報響了也不會有人趕來。'])
  })
})
