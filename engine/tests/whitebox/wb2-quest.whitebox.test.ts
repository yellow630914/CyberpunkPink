// 白箱第 2 批（W2-Q）：features/quest/hint.ts 的退路（任務點「在哪、幾點」的提示）。
// 不變式 4015：見 dev/work/whitebox-2.md 的表（總指揮編號後改成正式號碼）。
// 範圍：dev/work/whitebox-plan.md 第 2 批；起點 dev/reports/whitebox/coverage-0.md（quest/hint.ts 分支 71.2%）。
// 規格：0g9 A2、A3（任務點跟著人寫出沒表、設施寫營業時間；不變式 3007 一帶）、0ki（「平常：…」每一筆都寫不截；不變式 3819）。
// hint.ts 是純函式，只讀內容與 timeRules：這裡用假的內核（只有 content.hasKind／get 與 timeRules.dawnHour），把每一種缺欄位、查不到的退路都走一遍。

import { describe, expect, it } from 'vitest'
import { clockText, facilityHint, npcHint } from '../../src/features/quest/hint'

type Rec = Record<string, unknown>

/** 假的內核：content 照種類放一張表；timeRules.dawnHour 預設 3（清晨 03:00 起，每段 4 小時）。 */
function fakeK(tables: Record<string, Record<string, Rec>>, dawnHour = 3): never {
  return {
    timeRules: { dawnHour },
    content: {
      hasKind: (kind: string) => kind in tables,
      get: (kind: string, id: string) => tables[kind]?.[id],
    },
  } as never
}

describe('W2-Q1 時段換成鐘點（0g9 A2：清晨從 dawnHour 起，每 4 小時一段）', () => {
  const k = fakeK({})
  it('沒寫、空陣列、六段都有 → null（全天，由呼叫的人決定寫不寫）', () => {
    expect(clockText(k, undefined)).toBeNull()
    expect(clockText(k, [])).toBeNull()
    expect(clockText(k, ['nope', 3])).toBeNull()
    expect(clockText(k, ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late'])).toBeNull()
  })
  it('連續的接成一段；跨過深夜→清晨的圈也接成一段；不連續的用「、」接', () => {
    expect(clockText(k, ['prime'])).toBe('19:00～23:00')
    expect(clockText(k, ['prime', 'late', 'dawn'])).toBe('19:00～07:00')
    expect(clockText(k, ['dawn', 'noon'])).toBe('03:00～07:00、11:00～15:00')
    expect(clockText(fakeK({}, 5), ['late'])).toBe('01:00～05:00')
  })
})

describe('W2-Q2 跟著人的提示（0g9 A2；0ki：每一筆都寫）', () => {
  const tables = {
    npc: {
      n_full: {
        haunts: [
          { block: 'b1', facility: 'm1', time: ['prime', 'late'], weekday: [5, 4, 5, 9] },
          { block: 'b1', facility: 'bar', time: ['noon'] },
          { block: 'b1' },
          { district: 'd1', weekday: [0, 1, 2, 3, 4, 5, 6] },
          { district: 'd_unknown', facility: 'zzz', weekday: 'x' },
          'not a record',
        ],
      },
      n_empty: { haunts: [{}, { block: '  ' }] },
      n_none: {},
    },
    block: { b1: { name: '北段', facilities: { m1: { name: '半夢', type: 'bar' }, m2: 'bad' } } },
    district: { d1: { name: '中城段' } },
    facility_type: { bar: { name: '酒吧' } },
  }
  const k = fakeK(tables)

  it('設施寫標記查街區的設施名、寫種類用種類名；沒設施寫「街區名的街上」、只寫區寫區名；查不到用 id；星期去重排序、七天不寫', () => {
    expect(npcHint(k, 'n_full')).toBe(
      '平常：週五、週六的19:00～03:00 在半夢（北段）；11:00～15:00 在酒吧（北段）；全天 在北段的街上；全天 在中城段；全天 在zzz（d_unknown）',
    )
  })
  it('每一筆都沒有地點、沒有出沒表、查不到這個人、內容沒有 npc 這一種 → undefined', () => {
    expect(npcHint(k, 'n_empty')).toBeUndefined()
    expect(npcHint(k, 'n_none')).toBeUndefined()
    expect(npcHint(k, 'n_missing')).toBeUndefined()
    expect(npcHint(fakeK({}), 'n_full')).toBeUndefined()
  })
  it('沒有 block 這一種內容：設施的名字改查種類；街區名用 id', () => {
    const k2 = fakeK({ npc: tables.npc, facility_type: tables.facility_type })
    expect(npcHint(k2, 'n_full')?.startsWith('平常：週五、週六的19:00～03:00 在m1（b1）')).toBe(true)
  })
  it('不變式 4394：排在店裡、店那時沒開的時段拆出來寫街上（和 resolveHaunt 一致）；顧店的、店限星期的、店一直開的照舊一列', () => {
    const k3 = fakeK({
      npc: {
        n_split: { haunts: [{ block: 'b1', facility: 'm1', time: ['noon', 'afternoon', 'prime'] }] },
        n_closed: { haunts: [{ block: 'b1', facility: 'm1', time: ['noon'] }] },
        n_host: { haunts: [{ block: 'b1', facility: 'm1', time: ['noon'], post: 'host' }] },
        n_week: { haunts: [{ block: 'b1', facility: 'm2', time: ['noon'] }] },
        n_type: { haunts: [{ block: 'b1', facility: 'm3', time: ['noon'] }] },
      },
      block: { b1: { name: '千本通', facilities: { m1: { name: '居酒屋', open: { time: ['prime', 'late'] } }, m2: { name: '劇場', open: { time: ['prime'], weekday: [6] } }, m3: { name: '酒吧', type: 'bar' } } } },
      facility_type: { bar: { name: '酒吧', hours: { time: ['prime', 'late'] } } },
    })
    expect(npcHint(k3, 'n_split')).toBe('平常：19:00～23:00 在居酒屋（千本通）；11:00～19:00 在千本通的街上')
    expect(npcHint(k3, 'n_closed')).toBe('平常：11:00～15:00 在千本通的街上')
    expect(npcHint(k3, 'n_host')).toBe('平常：11:00～15:00 在居酒屋（千本通）')
    expect(npcHint(k3, 'n_week')).toBe('平常：11:00～15:00 在劇場（千本通）')
    expect(npcHint(k3, 'n_type')).toBe('平常：11:00～15:00 在千本通的街上')
  })
})

describe('W2-Q3 設施的營業提示（0g9 A3：一直開、查不到不寫；有小地圖的店多一句）', () => {
  const tables = {
    block: {
      b1: {
        facilities: {
          own: { open: { time: ['prime', 'late'], weekday: [6] }, map: 'room_1' },
          typed: { type: 'shop' },
          typed_nomap: { type: 'shop', map: false },
          always: { open: { time: ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late'] } },
          days_only: { open: { weekday: [4, 5] }, map: null },
          no_hours: { type: 'kiosk' },
          bad_type: { type: 42 },
          broken: 'x',
        },
      },
      b_nofac: {},
    },
    facility_type: { shop: { hours: { time: ['noon', 'afternoon'] }, map: 'shop_room' }, kiosk: {} },
  }
  const k = fakeK(tables)

  it('自己的 open 優先；有小地圖寫「沒開的時候進不去」；種類的 hours 與 map 是退路；設施寫 map:false 就不寫後半句', () => {
    expect(facilityHint(k, 'b1', 'own')).toBe('營業 週日的19:00～03:00；沒開的時候進不去，這一步要進店才做得了')
    expect(facilityHint(k, 'b1', 'own', true)).toBe('營業 週日的19:00～03:00') // 人已經在店裡（4406）
    expect(facilityHint(k, 'b1', 'typed')).toBe('營業 11:00～19:00；沒開的時候進不去，這一步要進店才做得了')
    expect(facilityHint(k, 'b1', 'typed_nomap')).toBe('營業 11:00～19:00')
  })
  it('只寫星期：「營業 週五、週六的全天」；map:null 不算有小地圖', () => {
    expect(facilityHint(k, 'b1', 'days_only')).toBe('營業 週五、週六的全天')
  })
  it('一直開、種類沒有 hours、種類不是字、設施壞掉、沒有這一間、街區沒有設施、沒有這塊街區、沒有 block 這一種 → undefined', () => {
    expect(facilityHint(k, 'b1', 'always')).toBeUndefined()
    expect(facilityHint(k, 'b1', 'no_hours')).toBeUndefined()
    expect(facilityHint(k, 'b1', 'bad_type')).toBeUndefined()
    expect(facilityHint(k, 'b1', 'broken')).toBeUndefined()
    expect(facilityHint(k, 'b1', 'missing')).toBeUndefined()
    expect(facilityHint(k, 'b_nofac', 'own')).toBeUndefined()
    expect(facilityHint(k, 'b_missing', 'own')).toBeUndefined()
    expect(facilityHint(fakeK({}), 'b1', 'own')).toBeUndefined()
  })
  it('沒有 facility_type 這一種內容：只看設施自己的 open', () => {
    const k2 = fakeK({ block: tables.block })
    expect(facilityHint(k2, 'b1', 'typed')).toBeUndefined()
    expect(facilityHint(k2, 'b1', 'own')).toBe('營業 週日的19:00～03:00；沒開的時候進不去，這一步要進店才做得了')
  })
})
