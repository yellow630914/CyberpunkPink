// 0lq：出身頁寫的住處就是遊戲裡的住處（不變式 4415）；途中不再抽到進站掃描（不變式 4416）
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RULES_PACK } from '../../data'
type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(new URL('../../packs/base/pack.json', import.meta.url), 'utf8')) as { content: Record<string, Rec[]> }).content
describe('0lq 內容', () => {
  it('每個出身的 home 帶著 residence 的名字（「四號塔的單位」「貨櫃屋」……）', () => {
    const home = new Map(C.residence!.map((r) => [r.id, r.name as string]))
    for (const o of C.origin!) expect(o.home, o.id).toContain(home.get(o.residence)!)
    for (const o of (RULES_PACK.content as Record<string, Rec[]>).origin ?? []) expect(C.origin!.find((x) => x.id === o.id)?.home, o.id).toBe(o.home)
  })
  it('「進站掃橋」事件不再抽到（留著給舊存檔）；兩件漏水的事件名字與開場不同', () => {
    expect(C.event!.find((e) => e.id === 'ev_st_transit_gate_scan')!.weight).toBe(0)
    const a = C.event!.find((e) => e.id === 'ev_st_hive_pink_leak')!
    const b = C.event!.find((e) => e.id === 'hm_nb_leak')!
    expect(a.name).toBe('神龕上的粉紅水漬')
    expect(String(a.text)).not.toContain('天花板')
    expect(String(b.text)).toContain('天花板')
  })
})
