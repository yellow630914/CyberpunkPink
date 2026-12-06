// 驗收測試：dev/work/FIX-fits.md（B116）。special_map.fits 寫類型的短碼（steal_data）或全 id（ct_type_steal_data）都對得上；
// 有現實面階段的委託類型沒有任何地圖的 fits 含它時，載入出一句警告（不擋載入）。不變式 2697。
// 內容用 testkit 的示意世界改：類型 t_tw_hit、地圖 tw_room 的 fits 寫全 id（照舊要能用）。
// 跑法：npx vitest run tests/features/FIX-fits.test.ts

import { describe, expect, it } from 'vitest'
import type { FixerEntry, Offer } from '../../src/features/fixer'
import { TYPE_ID_PREFIX, generate, generateTrace, mapFitsType, typeShortCode } from '../../src/features/fixer'
import { makeWorldGame, testWorld } from '../../src/testkit'

type Rec = Record<string, any>

const TYPE = 'ct_type_tw_hit'
const SHORT = 'tw_hit'

/** 示意世界，改完再開局。edit 拿到 content（各種類的陣列）。 */
const worldWith = (edit: (c: Record<string, Rec[]>) => void) => {
  const pack = testWorld()
  edit(pack.content as unknown as Record<string, Rec[]>)
  return makeWorldGame({ world: pack }).game
}
/** 把類型改名成 ct_type_ 開頭（正式包的寫法），中間人的 kinds 跟著改；地圖的 fits 由呼叫的人決定。 */
const prefixed = (fits: string[]) => (c: Record<string, Rec[]>) => {
  for (const t of c.commission_type!) if (t.id === 't_tw_hit') t.id = TYPE
  for (const f of c.fixer!) f.kinds = f.kinds.map((x: string) => (x === 't_tw_hit' ? TYPE : x))
  for (const m of c.special_map!) if (m.id === 'tw_room') m.fits = fits
}
const fixerOf = (g: ReturnType<typeof worldWith>): FixerEntry => g.k.content.get('fixer', 'fx_tw_broker') as FixerEntry
const offersOf = (g: ReturnType<typeof worldWith>, n = 12): Offer[] => Array.from({ length: n }, (_, i) => generate(g.k, g.state, { fixer: fixerOf(g), seed: `fix_fits_${i}` })).filter((o): o is Offer => o !== null && typeof o !== 'string')
const fitsWarnings = (g: ReturnType<typeof worldWith>): string[] => g.contentWarnings().filter((w: string) => /^commission_type\/(ct_type_|t_)tw_hit：/.test(w))

describe('不變式 2697：mapFitsType 認短碼與全 id', () => {
  it('短碼是類型 id 去掉 ct_type_；沒有前綴的 id 短碼就是自己', () => {
    expect(TYPE_ID_PREFIX).toBe('ct_type_')
    expect(typeShortCode('ct_type_steal_data')).toBe('steal_data')
    expect(typeShortCode('t_tw_hit')).toBe('t_tw_hit')
  })

  it('短碼、全 id 都對得上；別的類型的短碼、沒有 fits、fits 不是陣列都對不上', () => {
    expect(mapFitsType({ fits: ['steal_data'] }, 'ct_type_steal_data')).toBe(true)
    expect(mapFitsType({ fits: ['ct_type_steal_data'] }, 'ct_type_steal_data')).toBe(true)
    expect(mapFitsType({ fits: ['erase', 'steal_data'] }, 'ct_type_steal_data')).toBe(true)
    expect(mapFitsType({ fits: ['t_tw_hit'] }, 't_tw_hit')).toBe(true)
    expect(mapFitsType({ fits: ['erase'] }, 'ct_type_steal_data')).toBe(false)
    expect(mapFitsType({ fits: ['steal'] }, 'ct_type_steal_data')).toBe(false)
    expect(mapFitsType({ fits: [] }, 'ct_type_steal_data')).toBe(false)
    expect(mapFitsType({}, 'ct_type_steal_data')).toBe(false)
    expect(mapFitsType({ fits: 'steal_data' }, 'ct_type_steal_data')).toBe(false)
  })
})

describe('不變式 2697：生成時 fits 寫短碼或全 id 都放得進地圖', () => {
  it('示意世界的全 id 寫法（t_tw_hit）照常生得出來，沒有警告', () => {
    const g = worldWith(() => {})
    expect(offersOf(g).length).toBeGreaterThan(0)
    expect(fitsWarnings(g)).toEqual([])
  })

  it('類型 ct_type_ 開頭、fits 寫短碼：生得出來，用的是 fits 含它的那張地圖；沒有警告', () => {
    const g = worldWith(prefixed([SHORT]))
    const offers = offersOf(g)
    expect(offers.length).toBeGreaterThan(0)
    expect(offers.every((o) => o.commission.kind === TYPE)).toBe(true)
    expect(fitsWarnings(g)).toEqual([])
  })

  it('類型 ct_type_ 開頭、fits 寫全 id：一樣生得出來；沒有警告', () => {
    const g = worldWith(prefixed([TYPE]))
    expect(offersOf(g).length).toBeGreaterThan(0)
    expect(fitsWarnings(g)).toEqual([])
  })

  it('短碼與全 id 混著寫也行', () => {
    const g = worldWith(prefixed(['other', SHORT, TYPE]))
    expect(offersOf(g).length).toBeGreaterThan(0)
  })
})

describe('不變式 2697：沒有任何地圖的 fits 含有現實面的類型：警告一句，不擋載入', () => {
  it('fits 都不含它：載得進來；警告點名類型；生成回報「沒有 fits 含」', () => {
    const g = worldWith(prefixed(['someone_else']))
    const w = fitsWarnings(g)
    expect(w).toHaveLength(1)
    expect(w[0]).toContain(`commission_type/${TYPE}`)
    expect(w[0]).toContain(SHORT)
    expect(offersOf(g)).toEqual([])
    const tr = generateTrace(g.k, g.state, { fixer: fixerOf(g), seed: 'fix_fits_trace', type: TYPE })
    expect(tr.offer).toBeNull()
    expect(tr.tries.every((t) => t !== null && t.includes('沒有 fits 含'))).toBe(true)
  })

  it('前綴對不上的寫法（把短碼誤寫成別的前綴）也警告', () => {
    const g = worldWith(prefixed(['t_tw_hit']))
    expect(fitsWarnings(g)).toHaveLength(1)
  })

  it('全部地圖都沒寫 fits：也警告', () => {
    const g = worldWith((c) => { prefixed([])(c); for (const m of c.special_map!) delete m.fits })
    expect(fitsWarnings(g)).toHaveLength(1)
  })

  it('沒有現實面階段的類型不警告（每個階段只有網或輿論面）', () => {
    const g = worldWith((c) => {
      prefixed(['someone_else'])(c)
      const t = c.commission_type!.find((x) => x.id === TYPE)!
      const noMeat = (s: Rec) => ({ ...s, faces: s.faces.filter((f: string) => f !== 'meat').concat('net') })
      t.stages = t.stages.map(noMeat)
      t.extra = t.extra.map(noMeat)
    })
    expect(fitsWarnings(g)).toEqual([])
  })
})
