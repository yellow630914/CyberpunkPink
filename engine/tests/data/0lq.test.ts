// 0lq：出身頁寫的住處就是遊戲裡的住處（不變式 4415）；途中不再抽到進站掃描（不變式 4416）
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RULES_PACK } from '../../data'
import { matchesWhere } from '../../src/features/director/model'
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
describe('0ls 碼頭的兩件事件只在寫的地方出（不變式 4418）', () => {
  const ev = (id: string): Rec => C.event!.find((e) => e.id === id)!
  const pier = { district: 'oldport', block: 'b_oldport_pier' }
  it('修船廠的午休：走進修船廠（F5）才對得上，同一塊的別間、街上都對不上', () => {
    const e = ev('ev_st_port_shipyard_noon')
    expect(e.triggers).toEqual(['enter_facility'])
    expect(C.block!.find((b) => b.id === 'b_oldport_pier')!.facilities.F5.name).toBe('修船廠')
    expect(matchesWhere(e.where, { ...pier, facility: 'landmark', marker: 'F5' }, pier)).toBe(true)
    expect(matchesWhere(e.where, { ...pier, facility: 'landmark', marker: 'F6' }, pier)).toBe(false)
    expect(matchesWhere(e.where, pier, pier)).toBe(false)
  })
  it('舊港碼頭站的深夜月台：在櫻線舊港碼頭站等車才對得上，渡輪與別站都對不上', () => {
    const e = ev('ev_st_transit_oldport_platform')
    expect([e.scope, e.triggers]).toEqual(['transit', ['transit_wait']])
    const line = C.transit_line!.find((l) => l.id === 'tl_metro_sakura')!
    expect(line.kind).toBe('metro')
    expect(line.stops.some((s: Rec) => s.id === 'oldport_pier')).toBe(true)
    expect(matchesWhere(e.where, { ...pier, line: line.id, kind: 'metro', stop: 'oldport_pier' }, pier)).toBe(true)
    expect(matchesWhere(e.where, { ...pier, kind: 'ferry', stop: 'oldport_pier' }, pier)).toBe(false)
    expect(matchesWhere(e.where, { kind: 'metro', stop: 'senbon' }, {})).toBe(false)
  })
})
