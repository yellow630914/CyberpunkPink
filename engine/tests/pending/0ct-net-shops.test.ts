// 驗收測試（目前會失敗）：0ct 的後續——網內的店的貨（dev/work/0ct-sea-batch2.md 第五節第 1 項）。
// 讀正式包（engine/packs/base/pack.json）；重建資料包之前可用環境變數 CPP_0CR_PACK 指到暫存包。工單做完搬到 tests/features/。不變式 (待編號)。
// 只寫「照 SITES 13.3～13.6 節的店的表做了就一定成立」的目標；貨的寫法（shop 的 fixed、新的 shop_type、或別的）由接手的人定。
//   1. 大街・商店街的「備品庫」（construct_store）有一筆 shop，賣得到至少一件構裝。
//   2. 大街・商店街的「皮店」（skin_shop）有一筆 shop，賣得到至少一套 SKIN。
//   3. 網內街區的 shop 都在網內的區、不洗錢（洗錢在鯨落，SITES 13.3「緋櫻銀行網內分行」那一列）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

type Rec = Record<string, any>
const PACK_PATH = process.env.CPP_0CR_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const list = (kind: string): Rec[] => (Array.isArray(C[kind]) ? C[kind]! : [])
const ids = (kind: string): Set<string> => new Set(list(kind).map((e) => e.id as string))
const shopAt = (block: string, facility: string): Rec | undefined => list('shop').find((s) => s.block === block && s.facility === facility)
const markerOf = (block: string, type: string): string | undefined =>
  Object.entries((list('block').find((b) => b.id === block)?.facilities ?? {}) as Record<string, Rec>).find(([, f]) => f.type === type)?.[0]
/** 這間店賣得到的東西：fixed 的 id，加上它的種類 catalog 寫的（種類可以直接寫內容種類的名字）。 */
const goodsOf = (s: Rec | undefined): { fixed: string[]; catalog: string[] } => {
  const t = s ? list('shop_type').find((x) => x.id === s.type) : undefined
  return { fixed: (s?.fixed ?? []) as string[], catalog: (t?.catalog ?? []) as string[] }
}

describe('0ct 後續：網內的店的貨', () => {
  it('備品庫（b_avenue_shops 的 construct_store）有 shop、賣得到構裝', () => {
    const m = markerOf('b_avenue_shops', 'construct_store')
    expect(m).toBeDefined()
    const s = shopAt('b_avenue_shops', m!)
    expect(s, '備品庫沒有 shop').toBeDefined()
    const g = goodsOf(s)
    const cs = ids('construct')
    expect(g.fixed.some((id) => cs.has(id)) || g.catalog.includes('construct'), '備品庫賣不到任何構裝').toBe(true)
  })

  it('皮店（b_avenue_shops 的 skin_shop）有 shop、賣得到 SKIN', () => {
    const m = markerOf('b_avenue_shops', 'skin_shop')
    expect(m).toBeDefined()
    const s = shopAt('b_avenue_shops', m!)
    expect(s, '皮店沒有 shop').toBeDefined()
    const g = goodsOf(s)
    const sk = ids('skin')
    expect(g.fixed.some((id) => sk.has(id)) || g.catalog.includes('skin'), '皮店賣不到任何 SKIN').toBe(true)
  })

  it('網內街區的 shop 都在網內的區、不洗錢', () => {
    const net = new Set(list('district').filter((d) => d.net === true).flatMap((d) => d.blocks as string[]))
    const here = list('shop').filter((s) => net.has(s.block))
    expect(here.length).toBeGreaterThanOrEqual(3)
    for (const s of here) {
      expect(s.district, s.id).toBe('inner_sea')
      expect(s.launder, s.id).toBeUndefined()
    }
  })
})
