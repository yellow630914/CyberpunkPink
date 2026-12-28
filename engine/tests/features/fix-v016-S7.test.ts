// 測試：dev/work/fix-v016.md「S7 手機與小窗」的引擎部分：選項一定要付的錢（director/pay.ts）、迷宮館報名列出沒有甲板的人。
import { describe, expect, it } from 'vitest'
import PACK from '../../packs/base/pack.json'
import { stagePays } from '../../src/features/director/pay'

type Opt = Parameters<typeof stagePays>[0][number]
const optionPay = (o: Opt) => stagePays([o])[0]!
const need = { kind: 'money', wallet: 'cash', min: 150 } as never
const take = (n: number, kind = 'cash') => ({ kind, amount: -n })

describe('不變式（待編號）：選項只寫「選了一定要付」的錢', () => {
  it('沒有檢定、門檻加扣錢：寫那一筆；扣的是哪個錢包照效果', () => {
    expect(optionPay({ need, outcomes: { any: [take(150)] } } as Opt)).toEqual([{ wallet: 'cash', amount: 150 }])
    expect(optionPay({ need: [need], outcomes: { any: [take(150, 'cred')] } } as Opt)).toEqual([{ wallet: 'cred', amount: 150 }])
  })
  it('有檢定：每一種成功程度都扣才寫，寫最少的那一筆，會多付的寫到多少（v0.1.7 F19）', () => {
    const check = ['negotiate', 'charm', 14]
    expect(optionPay({ need, check, outcomes: { success: [take(100)], fail: [take(150)] } } as Opt)).toEqual([{ wallet: 'cash', amount: 100, up_to: 150 }])
    expect(optionPay({ need, check, outcomes: { success: [], fail: [take(150)] } } as Opt)).toEqual([])
    expect(optionPay({ need, check, outcomes: { success: [take(150)], fail: [] } } as Opt)).toEqual([])
    expect(optionPay({ need, check, outcomes: { critical: [], success: [take(150)], fail: [take(150)] } } as Opt)).toEqual([])
  })
  it('沒有金額門檻、或只是給錢的不寫', () => {
    expect(optionPay({ outcomes: { any: [take(150)] } } as Opt)).toEqual([])
    expect(optionPay({ need, outcomes: { any: [{ kind: 'cash', amount: 50 }] } } as Opt)).toEqual([])
  })
  it('沒有門檻、每一種結果都扣：同一段還有別的選項不一定扣同一個錢包的錢，就寫出來並標 loss', () => {
    const coffee = { outcomes: { any: [take(20)] } } as Opt, leave = { outcomes: { any: [] } } as Opt
    expect(stagePays([coffee, leave])).toEqual([[{ wallet: 'cash', amount: 20, loss: true }], []])
    // 別的選項扣的是另一個錢包、或只有失敗才扣：也算「不一定扣」
    expect(stagePays([coffee, { outcomes: { any: [take(5, 'cred')] } } as Opt])).toEqual([[{ wallet: 'cash', amount: 20, loss: true }], [{ wallet: 'cred', amount: 5, loss: true }]])
    expect(stagePays([coffee, { check: ['negotiate', 12], outcomes: { success: [], fail: [take(9)] } } as unknown as Opt])[0]).toEqual([{ wallet: 'cash', amount: 20, loss: true }])
    // 有門檻的照舊，不標 loss
    expect(stagePays([{ need, outcomes: { any: [take(150)] } } as Opt, leave])[0]).toEqual([{ wallet: 'cash', amount: 150 }])
  })
  it('這一段每個選項都一定扣同一個錢包（被搶光）：不寫', () => {
    expect(stagePays([{ outcomes: { any: [take(20)] } } as Opt, { outcomes: { any: [take(80)] } } as Opt])).toEqual([[], []])
  })
  it('正式內容：「請他喝杯咖啡」「買一張」寫得出來（v0.1.7 起「買一張」有金額門檻，寫「付」；咖啡是那一段沒錢時唯一選得了的，不補）', () => {
    const options = (id: string): Opt[] => ((PACK as unknown as { content: { event: Array<{ id: string; options: Opt[] }> } }).content.event.find((e) => e.id === id)!).options
    expect(stagePays(options('ev_st_end_loosen_dump')).at(-1)).toEqual([{ wallet: 'cash', amount: 20, loss: true }])
    expect(stagePays(options('ev_st_bridge_fake_pass')).flat()).toContainEqual({ wallet: 'cash', amount: 300 })
  })
  it('正式內容：有金額門檻的選項，寫出來的錢都不超過門檻；只有失敗才賠的（nt_end_drown_stall）不寫', () => {
    const found: Array<{ id: string; pay: number; min: number }> = []
    const quiet: string[] = [] // 有門檻、有某一種結果會扣錢，但不是每一種都扣：不寫
    const walk = (o: unknown, id: string): void => {
      if (Array.isArray(o)) { for (const x of o) walk(x, id); return }
      if (typeof o !== 'object' || o === null) return
      const r = o as Record<string, unknown>
      const m = r.need ? ([r.need].flat() as Array<Record<string, unknown>>).find((c) => c.kind === 'money') : undefined
      if (m && r.outcomes) {
        const pay = optionPay(r as never)
        for (const p of pay) found.push({ id, pay: p.amount, min: m.min as number })
        if (pay.length === 0) quiet.push(id)
      }
      for (const v of Object.values(r)) walk(v, id)
    }
    const content = (PACK as unknown as { content: Record<string, Array<{ id: string }>> }).content
    for (const kind of Object.keys(content)) if (kind.includes('event')) for (const e of content[kind]!) walk(e, e.id)
    expect(found.length).toBeGreaterThan(20)
    for (const f of found) expect(f.pay, f.id).toBeLessThanOrEqual(f.min)
    expect(quiet).toContain('nt_end_drown_stall')
  })
})
