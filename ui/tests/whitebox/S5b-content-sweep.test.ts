// 白箱 S5b：正式內容（engine/packs/base/pack.json）整包掃過詳情與背包的顯示函式（ui/src/lib）。只加測試、不改程式。
// 規格：lib/itemInfo.ts 與 lib/displayName.ts 檔頭（0ao：畫面上的名字只經這裡，不露內部 id）；報告：dev/reports/whitebox/S5b.md。
import { beforeAll, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import type { ItemStack } from '@engine/src'
import { useEngine } from '../../src/stores/engine'
import { bagEntries, bagEntry, withOtherKinds } from '../../src/lib/gearView'
import pack from '../../../engine/packs/base/pack.json'

type Rec = Record<string, any>
const C = (pack as unknown as { content: Record<string, Rec[]> }).content
let e: ReturnType<typeof useEngine>
beforeAll(() => {
  setActivePinia(createPinia())
  e = useEngine()
  e.newGame({ seed: 11 })
})
/** 不該出現在畫面上的字：壞掉的值，或程式代號（帶底線或點的小寫英文、單獨一個小寫英文詞） */
const BAD = /undefined|NaN|\[object|\bnull\b/
const CODE = /[a-z]{2,}[_.][a-z]{2,}|(?<![A-Za-z])[a-z]{3,}(?![A-Za-z])/
type Info = NonNullable<ReturnType<typeof e.gear.info>>
const textsOf = (i: Info): string[] => [i.typeName, ...i.rows.flatMap((r) => [r.label, r.value]), ...i.tags, ...i.effects, ...i.uses, ...i.extras, ...i.actions.flatMap((a) => [a.cost, a.text])]
/** 這一種內容裡詳情寫了壞字或代號的：id → 那幾句 */
function leaks(kind: string, only?: (x: Rec) => boolean): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const x of C[kind]!) {
    if (only && !only(x)) continue
    const i = e.gear.info(x.id)
    if (!i) { out[x.id] = ['查不到詳情']; continue }
    const bad = textsOf(i).filter((t) => BAD.test(t) || CODE.test(t))
    if (bad.length) out[x.id] = bad
  }
  return out
}
const LAYERED = (x: Rec) => !!(x.use && (x.use.meat || x.use.net))
const NO_NAME_OPS = ['treat', 'net.trace', 'net.ram', 'net.crack', 'net.delay_reinforce']
const hasOp = (x: Rec) => (x.use?.effects ?? []).some((o: Rec) => NO_NAME_OPS.includes(o.op))
const CODE_STATS = ['sleep_recover_pct', 'addiction_gain']
const bpBad = (x: Rec) => (x.effects ?? []).some((f: Rec) => CODE_STATS.includes(f.stat)) || JSON.stringify(x.battle ?? {}).includes('"treat"')

describe('詳情（itemInfoOf，0bb）：正式包每一件都寫得出來，不露壞值與代號', () => {
  it('前提：其他的物品都乾淨（617 件扣掉分現實／內海寫用法的 10 件、用到沒有名字的動作的那幾件）', () => {
    expect(leaks('item', (x) => !LAYERED(x) && !hasOp(x))).toEqual({})
  })
  it('前提：兩面都能用的腳本，用法寫在 use.meat 與 use.net（引擎 itemUseFor；0km-FU2-net），一共 10 件', () => {
    const l = C.item!.filter(LAYERED)
    expect(l).toHaveLength(10)
    for (const x of l) { expect(x.use.meat.ap, x.id).toBeGreaterThan(0); expect(x.use.ap, x.id).toBeUndefined() }
  })
  it.fails('S5b-5 兩面都能用的腳本（干擾彈、斷藥、現形、共振）：用法不寫「undefined 點行動點，對象：undefined」', () => {
    expect(leaks('item', LAYERED)).toEqual({})
  })
  it.fails('S5b-6a 急救凝膠、橡皮擦、回填包、啟蒙、假警報：效果不寫 treat、net.trace 這種代號', () => {
    expect(leaks('item', (x) => hasOp(x) && !LAYERED(x))).toEqual({})
  })
  it('前提：其他的設計圖都乾淨', () => {
    expect(leaks('blueprint', (x) => !bpBad(x))).toEqual({})
    expect(C.blueprint!.filter(bpBad).length).toBeGreaterThan(0)
  })
  it.fails('S5b-6b 甲殼背甲、濾心、銀色值勤包：不寫 sleep_recover_pct、addiction_gain、treat', () => {
    expect(leaks('blueprint', bpBad)).toEqual({})
  })
  it('前提：零件除了 skill_* 的數值列（S5b-3）都乾淨', () => {
    const l = leaks('part')
    for (const [id, bad] of Object.entries(l)) for (const t of bad) expect(t, id).toMatch(/skill_/)
  })
  it('甲板、構裝、SKIN、快駭：查得到名字與詳情', () => {
    for (const kind of ['deck', 'construct', 'skin', 'quickhack']) expect(leaks(kind), kind).toEqual({})
  })
})

describe('背包的格子（bagEntry，0fc）：正式包每一件放進背包', () => {
  const look = () => withOtherKinds(e.gear.look, e.contentName, e.deck.program)
  it('名字是內容的名字，不是 id；等級 1～5；分類、合法性是中文', () => {
    for (const kind of ['item', 'blueprint', 'part', 'construct', 'deck', 'quickhack']) {
      for (const x of C[kind]!) {
        const b = bagEntry(look(), { id: x.id, qty: 1 } as ItemStack)
        expect(b.name, x.id).not.toBe(x.id)
        expect(BAD.test(`${b.name}${b.type}${b.legal}`), x.id).toBe(false)
        expect(b.type, x.id).not.toMatch(CODE)
        expect(b.grade, x.id).toBeGreaterThanOrEqual(1)
        expect(b.grade, x.id).toBeLessThanOrEqual(5)
      }
    }
  })
  it('組好的成品（有 uid）用 uid 當鍵；SKIN 不列在背包', () => {
    const bp = C.blueprint!.find((b) => b.kind === 'weapon')!
    const inv = [{ id: bp.id, qty: 1, data: { uid: 'u1' } }, { id: C.skin![0]!.id, qty: 1 }, { id: C.item![0]!.id, qty: 0 }] as ItemStack[]
    const rows = bagEntries(look(), inv, 'all' as never)
    expect(rows.map((r) => r.key)).toContain('u1')
    expect(rows.map((r) => r.key)).not.toContain(C.skin![0]!.id)
  })
})
