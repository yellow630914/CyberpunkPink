// 不變式 3199（dev/work/0ct-followup.md 第三節）。
// 驗收測試：0ct 的後續——網內的店的貨（dev/work/0ct-sea-batch2.md 第五節第 1 項；SITES 13.9 節）。
// 讀正式包（engine/packs/base/pack.json）；可用環境變數 CPP_0CR_PACK 指到暫存包。不變式（待編號，見 dev/work/0ct-followup.md 第 3 節）。
// 貨的寫法：shop 的 fixed_constructs、fixed_skins（也認 fixed 與種類的 catalog）。
//   1. 大街・商店街的「備品庫」（construct_store）有一筆 shop，賣得到至少一件構裝。
//   2. 大街・商店街的「皮店」（skin_shop）有一筆 shop，賣得到至少一套 SKIN。
//   3. 網內街區的 shop 都在網內的區、不洗錢（洗錢在鯨落，SITES 13.3「緋櫻銀行網內分行」那一列）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { DEFAULT_TRADE_RULES as rules } from '../../src/features/trade'

type Rec = Record<string, any>
const PACK_PATH = process.env.CPP_0CR_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const C = (JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }).content
const list = (kind: string): Rec[] => (Array.isArray(C[kind]) ? C[kind]! : [])
const ids = (kind: string): Set<string> => new Set(list(kind).map((e) => e.id as string))
const shopAt = (block: string, facility: string): Rec | undefined => list('shop').find((s) => s.block === block && s.facility === facility)
const markerOf = (block: string, type: string): string | undefined =>
  Object.entries((list('block').find((b) => b.id === block)?.facilities ?? {}) as Record<string, Rec>).find(([, f]) => f.type === type)?.[0]
/** 這間店賣得到的東西：fixed、fixed_constructs、fixed_skins 的 id，加上它的種類 catalog 寫的。 */
const goodsOf = (s: Rec | undefined): { fixed: string[]; catalog: string[] } => {
  const t = s ? list('shop_type').find((x) => x.id === s.type) : undefined
  return { fixed: [...(s?.fixed ?? []), ...(s?.fixed_constructs ?? []), ...(s?.fixed_skins ?? [])] as string[], catalog: (t?.catalog ?? []) as string[] }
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
      // 0ik④：網內不洗錢；銀行分行是兌換窗口（trade_rule.launder 的 exchange 據點），不算
      if (s.launder !== undefined) expect(rules.launder[s.launder]?.exchange, s.id).toBe(true)
    }
  })
})
