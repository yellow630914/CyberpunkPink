// 長冒煙：正式世界七個出身，新角色的第一個週一帳單（待修 0f9）。
// 規格：CHARACTER 5.4（起始的錢全是現金晶片）、DOWNTIME 5.1（房租從帳戶扣，房東收現金的住處可以用現金）、7.2（住處表的收現金欄）、
//      FIXER 4、TRADE 7（洗錢）、LIFE 1.1（兩種錢）。
// 讀法（暫定）：開局的錢是現金，收現金的家（pay: either）房租預設用現金付（千本通 2026-12-10 使用者裁決改收現金，所以七個出身第一個週一都付得出來）；
//      只收帳戶的家（資料改成 pay: cred 的變體）要先洗錢，畫面要說得出怎麼辦。
// 用 engine/packs/base/pack.json；固定種子、AI 關閉。
// 跑法：cd engine && npx vitest run --config vitest.long.config.ts formal-first-bill

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game, toMinutes } from '../../src'
import type { ReportDraft } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { billPreview, readBills } from '../../src/features/bills'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { upgradeBlock } from '../../src/features/home'
import { launderBlock, launderDraft, launderRows, shopView } from '../../src/features/trade'

const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Record<string, unknown>[]> }
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
/** 只收帳戶的變體：把櫻町的住處改回 pay: cred（正式資料現在收現金），驗「家只收帳戶」的路。 */
const CRED_ONLY_VARIANT = 'sakura'
const credOnlyContent = (): Record<string, Record<string, unknown>[]> => ({
  ...FORMAL.content,
  residence: (FORMAL.content.residence ?? []).map((r) => (r.id === 'rs_sakura_senbon_flat' ? { ...r, pay: 'cred' } : r)),
})

function newFormal(content: Record<string, Record<string, unknown>[]> = FORMAL.content): Game {
  return new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content }] as never, strict: true, ai: { ai: 0 } } as never)
}

function draftFor(g: Game, origin: string): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

const wait = (g: Game, minutes: number): void => {
  const d: ReportDraft = { kind: 'action', action: 'test.wait', location: { district: 'test' }, party: [], timeline: [], changes: [{ op: 'time', minutes }], outcome: { result: 'ok', summary: '等' } }
  g.commit(d)
}
const toTime = (g: Game, day: number, hour: number): void => wait(g, toMinutes({ day, hour, minute: 0 }) - toMinutes(g.state.time))
const settles = (g: Game) => g.state.reports.filter((r) => r.action === 'bill.settle')

describe('正式世界的第一個週一帳單（0f9）', () => {
  for (const origin of ORIGINS) {
    it(`出身 ${origin}：第一次扣款在開局的第一個週一 06:00，付得出來`, () => {
      const g = newFormal()
      g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draftFor(g, origin)) })
      // 開局：錢一半現金晶片、一半帳戶（CHARACTER 5.4；0i8）
      expect(g.state.money.cred).toBeGreaterThan(0)
      expect(g.state.money.cred).toBe(g.state.money.cash)
      expect(g.state.money.cash).toBeGreaterThan(0)
      // 第一次扣款：開局之後的第一個週一 06:00（第 7 天），不是開局當天
      const p = billPreview(g.k, g.state)
      expect(p.at).toEqual({ day: 7, hour: 6, minute: 0 })
      expect(p.lines.some((l) => l.id === 'rent' && l.kind === 'due' && l.amount > 0)).toBe(true)
      expect(settles(g).length).toBe(0)

      // 七個出身：第一個週一付得出來；收現金的家，房租預設用現金
      expect(p.stopsAt).toBeNull()
      expect(p.hints).toEqual([])

      toTime(g, 7, 7)
      const s = settles(g)
      expect(s.length).toBe(1)
      expect(s[0]!.outcome.result).toBe('paid')
      expect(readBills(g.state).overdue).toBe(0)
      expect(g.state.flags.bill_overdue ?? null).toBeNull()
    })
  }

  it('只收帳戶的家（變體）：第一個週一付不出來，但預覽有辦法；洗一筆之後付得出來', () => {
    const origin = CRED_ONLY_VARIANT
    const g = newFormal(credOnlyContent())
    g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draftFor(g, origin)) })
    expect(readBills(g.state).cash).toEqual([])
    // 開局帳戶有一半付得出房租；這一條驗的是帳戶沒錢的路，所以先清掉
    g.state.money.cred = 0
    const p = billPreview(g.k, g.state)
    expect(p.stopsAt).toBe('rent')
    expect(p.hints.length).toBeGreaterThan(0)
    expect(p.hints.join('')).toContain('洗錢')
    const pier = launderRows(g.k, g.state).find((r) => r.id === 'pier_stall')!
    expect(pier.places.join('、'), '夜市碼頭有洗錢的店').toContain('夜市碼頭')
    expect(pier.block, '不在據點時要有原因，原因說得出在哪裡').toContain('夜市碼頭')
    const shop = g.k.content.get<{ id: string; block: string; facility: string }>('shop', 's_oldport_night_market_f4')!
    toTime(g, 3, 22)
    g.state.location = { ...g.state.location, district: 'oldport', block: shop.block, facility: shop.facility }
    expect(launderBlock(g.k, g.state, { site: 'pier_stall', to: 'cred', amount: 400 })).toBeNull()
    g.commit(launderDraft(g.k, g.state, { site: 'pier_stall', to: 'cred', amount: 400 }))
    expect(g.state.money.cred).toBe(340)
    expect(billPreview(g.k, g.state).stopsAt).toBeNull()
    toTime(g, 7, 7)
    const s = settles(g)
    expect(s.length).toBe(1)
    expect(s[0]!.outcome.result).toBe('paid')
    expect(g.state.money.cred).toBe(340 - 220)
  })

  it('錢不夠的原因寫出洗錢（升級、押金這類只在帳戶不夠時灰掉的按鈕）', () => {
    const g = newFormal()
    g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draftFor(g, 'hive')) })
    g.state.money.cash = 10
    g.state.money.cred = 0
    const why = upgradeBlock(g.k, g.state, 'rs_hive_tower4') ?? ''
    expect(why, '升級要 3,000，帳戶 0、現金 10').toContain('不夠')
    expect(why).toContain('洗錢')
    g.state.money.cash = 0
    expect(upgradeBlock(g.k, g.state, 'rs_hive_tower4') ?? '').not.toContain('洗錢')
  })

  it('收現金的家：開局預設用現金付；玩家改回帳戶之後，付不出來的話畫面說得出辦法', () => {
    const g = newFormal()
    g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draftFor(g, 'hive')) })
    expect(readBills(g.state).cash).toEqual(['rent'])
    const b = readBills(g.state)
    b.cash = []
    g.state.ext.bills = b as never
    // 開局的錢現在一半在帳戶（0i8）：把帳戶清掉，才是「改回帳戶、帳戶付不出來」
    g.state.money.cred = 0
    const p = billPreview(g.k, g.state)
    expect(p.stopsAt).toBe('rent')
    expect(p.hints.join('')).toContain('收現金')
  })

  it('洗錢在正式世界做得到：夜市碼頭的洗錢攤與現金晶片兌換是同一個據點，夜晚才開', () => {
    const g = newFormal()
    g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draftFor(g, 'oldport')) })
    for (const id of ['s_oldport_night_market_f4', 's_oldport_night_market_f5']) {
      const shop = g.k.content.get<{ id: string; block: string; facility: string; launder?: string }>('shop', id)!
      expect(shop.launder).toBe('pier_stall')
      g.state.location = { ...g.state.location, district: 'oldport', block: shop.block, facility: shop.facility }
      toTime(g, g.state.time.day + 1, 13)
      expect(launderBlock(g.k, g.state, { site: 'pier_stall', to: 'cred', amount: 100 }), '白天不開').toContain('20:00')
      toTime(g, g.state.time.day, 22)
      expect(launderBlock(g.k, g.state, { site: 'pier_stall', to: 'cred', amount: 100 })).toBeNull()
      expect(launderRows(g.k, g.state).find((r) => r.id === 'pier_stall')!.here).toBe(id)
      // 店的畫面開得起來（介面的洗錢面板掛在店的視窗裡），不賣也不收東西
      const view = shopView(g.k, g.state, id)
      expect(view.shelf).toEqual([])
    }
    // 二手武器攤收現金（暫定）：開局全是現金的人買得了槍
    expect(g.k.content.get<{ id: string; type: string }>('shop', 's_oldport_night_market_f6')!.type).toBe('gun_shop_cash')
  })
})
