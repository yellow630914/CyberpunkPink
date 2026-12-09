// FIX-wear（dev/work/FIX-wear.md；dev/adr/0077）：正式世界的衣服穿得上、開局穿著衣服；SKIN 不列在背包；服裝依部位的圖示。
// 用正式世界（engine/packs/base/pack.json）七個出身各開一局，看畫面整理出來的東西（lib/gearView）。規則（能不能穿）是引擎的，這裡只看畫面接得上。
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useEngine } from '../../src/stores/engine'
import { bagEntries, carriedItem, gearGroups, slotCandidates, withOtherKinds } from '../../src/lib/gearView'
import type { CreationDraft } from '@engine/src/features/creation'

vi.mock('../../src/router', () => ({ FULL_PAGES: [{ path: '/', name: '主畫面' }], router: {} }))

const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const FAVOR: Record<string, string> = { hive: 'lonestar', corp: 'hizakura', sakura: 'tokko', under: 'nora' }
const draftOf = (origin: string): CreationDraft => ({
  name: '露', gender: 'female', age: 22, origin, ...(FAVOR[origin] ? { originChoice: { favor: FAVOR[origin] } } : {}),
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 }, attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 }, perks: ['smooth_talker', 'tough'],
} as unknown as CreationDraft)

function start(origin: string, suggested = true) {
  const e = useEngine()
  e.pickWorld('formal')
  const base = draftOf(origin)
  const sg = e.creation.suggested(base)
  // 沒有建議的橋就選「沒有橋」（建角要先選橋）
  const draft = suggested ? ({ ...base, bridge: sg.bridge ?? null, cyber: sg.cyber, gear: sg.gear } as CreationDraft) : ({ ...base, bridge: null } as CreationDraft)
  expect(e.newGame({ seed: 7, run: 'r', draft, world: 'formal', demo: { on: false } })).toEqual([])
  return { e, look: withOtherKinds(e.gear.look, e.contentName) }
}

describe('不變式 2708：開局穿著衣服（不是 10 格全空），裝備分頁讀得到穿著的服裝與護甲', () => {
  beforeEach(() => setActivePinia(createPinia()))
  for (const origin of ORIGINS) {
    it(`${origin}：穿著格有東西、名字是中文名、圖示不是問號`, () => {
      const { e, look } = start(origin)
      const worn = gearGroups(look, e.gear.inventory(), e.gear.of()).find((g) => g.id === 'worn')!
      const filled = worn.cells.filter((c) => c.item)
      expect(filled.length, `${origin} 穿著`).toBeGreaterThanOrEqual(3)
      for (const c of filled) {
        expect(c.item!.name).not.toMatch(/^(wear_|arm_|wpn_)/)
        expect(c.item!.icon).not.toBe('ic-unknown')
      }
      // 上身、下身、鞋：有的是衣服（連身的衣服兩格是同一件）
      for (const slot of ['upper', 'lower', 'shoes']) expect(worn.cells.find((c) => c.slot === slot)!.item, `${origin} ${slot}`).not.toBeNull()
    })
  }
  it('蜂巢：護甲格是建議組合的防彈衣 M1，攜帶格有手槍', () => {
    const { e, look } = start('hive')
    const groups = gearGroups(look, e.gear.inventory(), e.gear.of())
    expect(groups.find((g) => g.id === 'worn')!.cells.find((c) => c.slot === 'armor')!.item?.name).toBe('防彈衣 M1')
    expect(groups.find((g) => g.id === 'carry')!.cells.some((c) => c.item)).toBe(true)
  })
})

describe('不變式 2709：換衣時，格子的候選有背包裡的衣服（covers 含這一格的服裝物品、護甲成品、襪在腿格）', () => {
  beforeEach(() => setActivePinia(createPinia()))
  it('蜂巢脫下上衣：上身那一格的候選有桃子屋制服上衣，引擎說可以穿；面部那一格沒有（引擎的原因另顯示）', () => {
    const { e, look } = start('hive')
    expect(e.gear.unequip('wear_peachshop_uniform_top')).toBeNull()
    const inv = e.gear.inventory()
    const upper = slotCandidates(look, inv, 'worn', 'upper')
    const row = upper.find((c) => c.stack.id === 'wear_peachshop_uniform_top')
    expect(row?.name).toBe('桃子屋制服上衣')
    expect(row?.what).toBe('wear_peachshop_uniform_top')
    expect(e.gear.equipBlock(row!.what!, 'upper')).toBeNull()
    expect(slotCandidates(look, inv, 'worn', 'face')).toEqual([])
    // 穿回去之後那一格又顯示它
    expect(e.gear.equip(row!.what!, 'upper')).toBeNull()
    const cell = gearGroups(look, e.gear.inventory(), e.gear.of()).find((g) => g.id === 'worn')!.cells.find((c) => c.slot === 'upper')!
    expect(cell.item?.name).toBe('桃子屋制服上衣')
    expect(carriedItem(look, e.gear.inventory(), 'worn', 'wear_peachshop_uniform_top')?.what).toBe('wear_peachshop_uniform_top')
  })
  it('防彈衣 M1 在護甲格的候選裡，脫下再穿得回去', () => {
    const { e, look } = start('hive')
    const uid = (e.gear.of().worn as Record<string, string>).armor!
    expect(uid).toBeTruthy()
    expect(e.gear.unequip(uid)).toBeNull()
    const armor = slotCandidates(look, e.gear.inventory(), 'worn', 'armor')
    expect(armor.map((c) => c.name)).toContain('防彈衣 M1')
    expect(e.gear.equipBlock(armor[0]!.what!, 'armor')).toBeNull()
  })
  it('連身的衣服（企業套裝）在上身與下身都是候選', () => {
    const { e, look } = start('corp')
    const w = e.gear.of().worn as Record<string, string>
    expect(w.upper).toBe(w.lower)
    expect(e.gear.unequip(w.upper!)).toBeNull()
    const inv = e.gear.inventory()
    expect(slotCandidates(look, inv, 'worn', 'upper').some((c) => c.what === w.upper)).toBe(true)
    expect(slotCandidates(look, inv, 'worn', 'lower').some((c) => c.what === w.upper)).toBe(true)
  })
  it('襪（沒寫 covers、標籤 acc:leg）是腿那一格的候選，不是通用格的', () => {
    const { e, look } = start('hive')
    // 白絲襪：服裝，標籤 acc:leg
    expect(e.gear.look.item('wear_white_silk_stockings')?.covers).toBeUndefined()
    const stack = { id: 'wear_white_silk_stockings', qty: 1 }
    const inv = [...e.gear.inventory(), stack]
    expect(slotCandidates(look, inv, 'acc', 'leg').map((c) => c.stack.id)).toContain('wear_white_silk_stockings')
    expect(slotCandidates(look, inv, 'acc', 'any1').map((c) => c.stack.id)).not.toContain('wear_white_silk_stockings')
    expect(slotCandidates(look, inv, 'worn', 'lower').map((c) => c.stack.id)).not.toContain('wear_white_silk_stockings')
    const entry = bagEntries(look, inv).find((b) => b.stack.id === 'wear_white_silk_stockings')!
    expect(entry.what).toBe('wear_white_silk_stockings')
    expect(entry.slotItem.icon).toBe('ic-acc_leg')
  })
})

describe('不變式 2710：背包不列 SKIN、服裝依部位的圖示、構裝顯示名字', () => {
  beforeEach(() => setActivePinia(createPinia()))
  for (const origin of ORIGINS) {
    it(`${origin}：背包裡看不到 skin_default_avatar；每一列都是名字不是代碼`, () => {
      const { e, look } = start(origin)
      // SKIN 還在引擎的收藏（內海分頁的 SKIN 列）
      expect(e.gear.inventory().some((s) => s.id === 'skin_default_avatar')).toBe(true)
      const list = bagEntries(look, e.gear.inventory())
      expect(list.some((b) => b.stack.id === 'skin_default_avatar')).toBe(false)
      for (const b of list) expect(b.name, `${origin} ${b.stack.id}`).not.toBe(b.stack.id)
    })
  }
  it('蜂巢：衣服的圖示依部位（上身、下身、鞋），分在「裝備」；構裝顯示名字與類別', () => {
    const { e, look } = start('hive')
    const list = bagEntries(look, e.gear.inventory())
    const by = (id: string) => list.find((b) => b.stack.id === id)!
    expect(by('wear_peachshop_uniform_top').slotItem.icon).toBe('ic-slot_top')
    expect(by('wear_alley_cargo_pants').slotItem.icon).toBe('ic-slot_bottom')
    expect(by('wear_steel_toe_work_boots').slotItem.icon).toBe('ic-slot_shoes')
    expect(by('wear_alley_cargo_pants').filter).toBe('gear')
    expect(by('wear_alley_cargo_pants').type).toBe('衣服')
    expect(by('tool_board').slotItem.icon).toBe('ic-tool')
    const cs = list.find((b) => b.stack.id === 'cs_support_hotline_1')
    if (cs) { expect(cs.name).not.toBe('cs_support_hotline_1'); expect(cs.type).toBe('構裝') }
  })
  it('沒有補查「其他種類」的查內容介面時，SKIN 不會被當成雜物藏起來（維持舊行為：以代碼顯示）', () => {
    const { e } = start('hive')
    const raw = bagEntries(e.gear.look, e.gear.inventory())
    expect(raw.some((b) => b.stack.id === 'skin_default_avatar')).toBe(true)
  })
})
