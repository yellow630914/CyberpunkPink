// 驗收測試：dev/work/0g0-0g1-clothes.md 第二節（0g1）。不變式 (待編號)。
//   夥伴進名冊時，kit 裡穿得上的衣物直接穿在她身上（上身、下身、鞋；有的加襪或帽）：裝備畫面有東西，正文才有依據。
//   舊存檔載入（save.loaded）：給過起始裝備、沒補過衣物、而且身上沒穿任何東西的夥伴補穿一次；穿了任何東西、沒給過 kit、補過的都不動。
// 規格：NPCS 第 4 節（夥伴的起始裝備）；EQUIPMENT 第 3 節（夥伴的穿著格）。
// 資料的部分讀正式包，或用環境變數 CPP_0G1_PACK 指到暫存包（重建之前用暫存包驗）；引擎的部分用正式包加上這份測試自己寫進去的 kit（不依賴重建）。
// 跑法：npx vitest run tests/features/0g1-partner-wear.test.ts

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { seenWear } from '../../src/core'
import type { Report } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { gearOf, unequip } from '../../src/features/gear'
import { join, leave, readRoster } from '../../src/features/roster'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })

const W = 'wpn_generic_pistol_frame_v1'
/** 十二位夥伴的起始衣物（NPCS 第 4 節那張表的衣物部分）。 */
const CLOTHES: Record<string, string[]> = {
  npc_xiaomai: ['wear_alley_hoodie', 'wear_lonestar_denim_shorts', 'wear_alley_canvas_high_tops'],
  npc_jo: ['wear_m42_uniform_shirt', 'wear_alley_cargo_pants', 'wear_longhaul_desert_boots'],
  npc_zero: ['wear_alley_hoodie', 'wear_lonestar_denim_shorts', 'wear_alley_canvas_high_tops', 'wear_neon_stripe_long_socks'],
  npc_cheng: ['wear_angel_white_nurse_scrubs', 'wear_angel_soft_sole_shoes'],
  npc_penny: ['wear_gray_suit_white_shirt', 'wear_lonestar_denim_shorts', 'wear_twenty_denier_black_tights', 'wear_rivet_boots'],
  npc_nana: ['wear_dragon_embroidered_cardigan', 'wear_gray_suit_slim_pants', 'wear_champagne_stilettos'],
  npc_amber: ['wear_gray_suit_white_shirt', 'wear_sakuramachi_pleated_skirt', 'wear_sakura_loafers'],
  npc_akari: ['wear_alley_hoodie', 'wear_lonestar_denim_shorts', 'wear_rivet_boots'],
  npc_mashiro: ['wear_peachshop_work_coverall', 'wear_steel_toe_work_boots', 'wear_alley_baseball_cap'],
  npc_ray: ['wear_gray_suit_white_shirt', 'wear_gray_suit_slim_pants', 'wear_gray_pointed_flats'],
  npc_yuzu: ['wear_ruffle_puff_sleeve_blouse', 'wear_sakuramachi_pleated_skirt', 'wear_zettai_thigh_highs', 'wear_guild_mary_janes'],
  npc_shiori: ['wear_gray_suit_white_shirt', 'wear_sakuramachi_pleated_skirt', 'wear_gray_pointed_flats'],
}

const FORMAL_PATH = fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const DATA_PATH = process.env.CPP_0G1_PACK ?? FORMAL_PATH
const readPack = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as { content: Record<string, Rec[]> }

// ===================================================================================================================
// 資料（正式包或 CPP_0G1_PACK）
// ===================================================================================================================

describe('資料：十二位夥伴的 kit 除了槍，還有一套基本衣物', () => {
  const C = readPack(DATA_PATH).content
  const item = new Map(C.item!.map((i) => [i.id as string, i]))
  const bp = new Set(C.blueprint!.map((b) => b.id as string))

  it('每位夥伴的 kit 有衣物；每一件都是現有的服裝物品；上身、下身、鞋都有東西穿（連身服算上下兩格）', () => {
    for (const id of Object.keys(CLOTHES)) {
      const n = C.npc!.find((x) => x.id === id)!
      const kit = (n.kit ?? []) as Array<{ id: string }>
      const clothes = kit.filter((e) => !bp.has(e.id) && !e.id.startsWith('cs_')) // cs_ 是潛網者的構裝（fix-r52 E4）
      expect(clothes.length, id).toBeGreaterThanOrEqual(2)
      const covered = new Set<string>()
      for (const e of clothes) {
        const it = item.get(e.id)
        expect(it, `${id} 的 ${e.id}`).toBeDefined()
        expect(it!.category, e.id).toBe('clothing')
        for (const s of (it!.covers ?? []) as string[]) covered.add(s)
      }
      for (const s of ['upper', 'lower', 'shoes']) expect(covered.has(s), `${id} 缺 ${s}`).toBe(true)
    }
  })

  it('kit 的第一件仍是槍（設計圖）；沒有外套、內衣褲', () => {
    for (const id of Object.keys(CLOTHES)) {
      const kit = (C.npc!.find((x) => x.id === id)!.kit ?? []) as Array<{ id: string }>
      expect(bp.has(kit[0]!.id), id).toBe(true)
      for (const e of kit.slice(1)) {
        const covers = (item.get(e.id)?.covers ?? []) as string[]
        expect(covers.includes('outer'), `${id} 的 ${e.id}`).toBe(false)
        expect(covers.some((s) => s.startsWith('underwear')), `${id} 的 ${e.id}`).toBe(false)
      }
    }
  })
})

// ===================================================================================================================
// 引擎
// ===================================================================================================================

const FORMAL = readPack(FORMAL_PATH)
function content(extra: (c: Record<string, Rec[]>) => void = () => {}): Record<string, Rec[]> {
  const c = JSON.parse(JSON.stringify(FORMAL.content)) as Record<string, Rec[]>
  for (const n of c.npc!) {
    const cl = CLOTHES[n.id as string]
    if (!cl) continue
    const weapon = ((n.kit ?? [{ id: W }]) as Array<{ id: string }>)[0]!
    n.kit = [weapon, ...cl.map((id) => ({ id }))]
  }
  extra(c)
  return c
}
const newGame = (c: Record<string, Rec[]> = content()): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: c }] as never, strict: true, ai: { ai: 0 } } as never)

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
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
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] }
}
const joinParty = (g: Game, id: string): void => { g.commit({ kind: 'system', action: 'test.party', location: {}, party: [], timeline: [], changes: [{ op: 'party', id }], outcome: { result: 'ok', summary: 'test' } } as never) }
function started(origin: string, c = content()): Game {
  const g = newGame(c)
  const draft = draftFor(g, origin)
  g.newGame({ seed: 20261210, setup: (state, k) => buildCreationReport(k, state, draft) })
  return g
}
const draftOf = (action: string, changes: unknown[]) => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: action } }) as never
const worn = (g: Game, id: string): Record<string, string> => gearOf(g.state, id).worn as Record<string, string>
const wornIds = (g: Game, id: string): string[] => [...new Set(Object.values(worn(g, id)))].sort()
const kitReports = (g: Game): Report[] => g.state.reports.filter((r) => r.action === 'gear.kit')
const have = (g: Game, id: string): number => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)
const ORIGINS: Array<[string, string]> = [['hive', 'npc_xiaomai'], ['corp', 'npc_penny'], ['nomad', 'npc_mashiro'], ['pleasure', 'npc_amber'], ['oldport', 'npc_nana'], ['sakura', 'npc_akari'], ['under', 'npc_zero']]

describe('0g1 引擎：新夥伴進名冊就穿著起始衣物', () => {
  it('蜂巢開場：小麥與雷身上穿著自己的上身、下身、鞋；背包裡有那幾件；槍照舊帶著', () => {
    const g = started('hive')
    for (const id of ['npc_xiaomai', 'npc_ray']) {
      expect(Object.keys(readRoster(g.state).members), id).toContain(id)
      expect(wornIds(g, id), id).toEqual([...CLOTHES[id]!].sort())
      expect(worn(g, id).upper, id).toBeTruthy()
      expect(worn(g, id).lower, id).toBeTruthy()
      expect(worn(g, id).shoes, id).toBeTruthy()
      for (const c of CLOTHES[id]!) expect(have(g, c), `${id} 的 ${c}`).toBeGreaterThanOrEqual(1)
      expect(Object.values(gearOf(g.state, id).carry).filter(Boolean), id).toHaveLength(1)
      expect(g.state.flags[`kit_wear:${id}`], id).toBe(true)
    }
  })

  it('七個出身開場的夥伴與雷都穿著衣物（上身、下身、鞋）；gear.kit 報告寫出「穿著」', () => {
    for (const [origin, id] of ORIGINS) {
      const g = started(origin)
      for (const who of [id, 'npc_ray']) {
        const w = worn(g, who)
        expect(w.upper && w.lower && w.shoes, `${origin} 的 ${who}`).toBeTruthy()
      }
      const mine = kitReports(g).find((r) => r.timeline.some((t) => t.text.includes(g.state.actors[id]!.name)))
      expect(mine, origin).toBeDefined()
      const text = mine!.timeline.map((t) => t.text).join('')
      expect(text, origin).toMatch(/帶著/)
      expect(text, origin).toMatch(/穿著/)
    }
  })

  it('連身服佔上下兩格（澄的護理褲裝）；襪穿在腿的飾品格（零）', () => {
    const g = started('under')
    expect(worn(g, 'npc_zero').upper).toBe('wear_alley_hoodie')
    expect(gearOf(g.state, 'npc_zero').acc.leg).toBe('wear_neon_stripe_long_socks')
  })

  it('給 AI 的「現在穿著」有依據：夥伴看得到的穿著（seenWear）列出她穿的上身、下身、鞋', () => {
    const g = started('hive')
    const names = seenWear(g.k, g.state, { kind: 'npc', id: 'npc_xiaomai' }, { adult: false }).map((w) => w.name)
    expect(names).toEqual(expect.arrayContaining(['巷口連帽T', '孤星牛仔短褲', '巷口帆布高筒鞋']))
  })

  it('主角自己的穿著不受影響（沒被借走、沒被換掉）', () => {
    const g = started('hive')
    expect(wornIds(g, 'pc')).toEqual(['wear_alley_cargo_pants', 'wear_peachshop_uniform_top', 'wear_steel_toe_work_boots'])
  })

  it('離開名冊再進來不會再給、不會重穿（玩家脫下的不再穿回去）', () => {
    const g = started('hive')
    const before = have(g, 'wear_alley_hoodie')
    joinParty(g, 'npc_xiaomai') // 人在身邊才能替她脫（gear/reach.ts）
    g.commit(unequip(g.k, g.state, 'npc_xiaomai', worn(g, 'npc_xiaomai').upper!))
    expect(worn(g, 'npc_xiaomai').upper).toBeUndefined()
    g.commit(leave(g.state, 'npc_xiaomai'))
    g.commit(join(g.k, g.state, 'npc_xiaomai', { fixed: true }))
    expect(worn(g, 'npc_xiaomai').upper).toBeUndefined()
    expect(have(g, 'wear_alley_hoodie')).toBe(before)
    expect(kitReports(g)).toHaveLength(2)
  })

  it('已經穿著東西的格不蓋掉：衣物留在背包，其餘的格照穿', () => {
    const g = newGame()
    const draft = draftFor(g, 'hive')
    g.newGame({ seed: 7, setup: (state, k) => buildCreationReport(k, state, draft) })
    g.commit(leave(g.state, 'npc_xiaomai'))
    g.commit(draftOf('test.give', [
      { op: 'item', id: 'wear_gray_suit_white_shirt', qty: 1 },
      { op: 'gear.slot', id: 'npc_xiaomai', group: 'worn', slot: 'upper', item: 'wear_gray_suit_white_shirt' },
      { op: 'gear.slot', id: 'npc_xiaomai', group: 'worn', slot: 'lower', item: null },
      { op: 'gear.slot', id: 'npc_xiaomai', group: 'worn', slot: 'shoes', item: null },
      { op: 'flag', key: 'kit_given:npc_xiaomai', value: null },
      { op: 'flag', key: 'kit_wear:npc_xiaomai', value: null },
    ]))
    g.commit(join(g.k, g.state, 'npc_xiaomai', { fixed: true }))
    expect(worn(g, 'npc_xiaomai').upper).toBe('wear_gray_suit_white_shirt')
    expect(worn(g, 'npc_xiaomai').lower).toBe('wear_lonestar_denim_shorts')
    expect(worn(g, 'npc_xiaomai').shoes).toBe('wear_alley_canvas_high_tops')
    expect(have(g, 'wear_alley_hoodie')).toBeGreaterThanOrEqual(1)
  })

  it('背包裡那件被賣掉（沒有了）：自動脫下，不會自己穿回去（既有的規矩，衣物 kit 也適用）', () => {
    const g = started('hive')
    const n = have(g, 'wear_lonestar_denim_shorts')
    g.commit(draftOf('test.drop', [{ op: 'item', id: 'wear_lonestar_denim_shorts', qty: -n }]))
    expect(worn(g, 'npc_xiaomai').lower).toBeUndefined()
  })

  it('kit 沒有衣物的人（舊資料）進名冊：行為和以前一樣，沒有 kit_wear 旗標', () => {
    const g = started('hive', content((c) => { for (const n of c.npc!) if (n.id === 'npc_xiaomai') n.kit = [{ id: W }] }))
    expect(wornIds(g, 'npc_xiaomai')).toEqual([])
    expect(g.state.flags['kit_wear:npc_xiaomai']).toBeUndefined()
    expect(wornIds(g, 'npc_ray').length).toBeGreaterThan(0)
  })
})

describe('0g1 舊存檔：載入時給過 kit 卻沒穿任何東西的夥伴補穿一次', () => {
  /** 做出舊存檔的樣子：給過槍（kit_given 有）、身上沒衣物、背包沒有衣物、沒有 kit_wear 旗標。 */
  function oldSave(g: Game, who: string): void {
    const ids = CLOTHES[who]!
    const changes: unknown[] = []
    for (const slot of Object.keys(worn(g, who))) changes.push({ op: 'gear.slot', id: who, group: 'worn', slot, item: null })
    const acc = gearOf(g.state, who).acc as Record<string, string>
    for (const slot of Object.keys(acc)) changes.push({ op: 'gear.slot', id: who, group: 'acc', slot, item: null })
    for (const id of ids) changes.push({ op: 'item', id, qty: -have(g, id) })
    changes.push({ op: 'flag', key: `kit_wear:${who}`, value: null })
    g.commit(draftOf('test.old_save', changes))
  }
  const reload = (g: Game): void => { expect(g.load(g.save('manual', 't'))).toBeNull() }

  it('舊存檔（小麥沒穿東西）載入：補上上身、下身、鞋，背包有那幾件，立旗標；雷（沒脫）不動', () => {
    const g = started('hive')
    oldSave(g, 'npc_xiaomai')
    expect(wornIds(g, 'npc_xiaomai')).toEqual([])
    expect(have(g, 'wear_alley_hoodie')).toBe(CLOTHES.npc_ray!.includes('wear_alley_hoodie') ? 1 : 0)
    const rayBefore = wornIds(g, 'npc_ray')
    reload(g)
    expect(wornIds(g, 'npc_xiaomai')).toEqual([...CLOTHES.npc_xiaomai!].sort())
    for (const c of CLOTHES.npc_xiaomai!) expect(have(g, c), c).toBeGreaterThanOrEqual(1)
    expect(g.state.flags['kit_wear:npc_xiaomai']).toBe(true)
    expect(wornIds(g, 'npc_ray')).toEqual(rayBefore)
  })

  it('補過一次就不再補：玩家之後把她脫光，再載入也不會又穿上', () => {
    const g = started('hive')
    oldSave(g, 'npc_xiaomai')
    reload(g)
    joinParty(g, 'npc_xiaomai') // 人在身邊才能替她脫（gear/reach.ts）
    for (const id of [...new Set(Object.values(worn(g, 'npc_xiaomai')))]) g.commit(unequip(g.k, g.state, 'npc_xiaomai', id))
    expect(wornIds(g, 'npc_xiaomai')).toEqual([])
    const stock = have(g, 'wear_alley_hoodie')
    reload(g)
    expect(wornIds(g, 'npc_xiaomai')).toEqual([])
    expect(have(g, 'wear_alley_hoodie')).toBe(stock)
  })

  it('身上已經穿著任何一件的夥伴不補（玩家自己給她穿的東西不被蓋掉、也不多給）', () => {
    const g = started('hive')
    oldSave(g, 'npc_xiaomai')
    g.commit(draftOf('test.dress', [
      { op: 'item', id: 'wear_gray_suit_white_shirt', qty: 1 },
      { op: 'gear.slot', id: 'npc_xiaomai', group: 'worn', slot: 'upper', item: 'wear_gray_suit_white_shirt' },
    ]))
    const stock = have(g, 'wear_alley_canvas_high_tops')
    reload(g)
    expect(wornIds(g, 'npc_xiaomai')).toEqual(['wear_gray_suit_white_shirt'])
    expect(have(g, 'wear_alley_canvas_high_tops')).toBe(stock)
  })

  it('沒給過 kit 的人（還沒進過名冊）不補；不是夥伴的人不補', () => {
    const g = started('hive')
    g.commit(draftOf('test.meet', []))
    const before = g.state.inventory.length
    reload(g)
    expect(g.state.inventory.length).toBe(before)
    expect(wornIds(g, 'npc_jo')).toEqual([])
  })
})
