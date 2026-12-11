// 驗收測試：dev/work/0g0-0g1-clothes.md 第一節（0g0）。不變式 (待編號)。
//   事件「有人替你蓋了外套」（ev_st_sleep_coat）選「留著外套走」：正文寫外套留著了，背包裡就真的多一件外套（既有的物品效果 item）；不自動穿上，穿不穿由玩家在裝備頁決定。
// 規格：docs/content/EVENTS_CITY.md「有人替你蓋了外套」；EVENTS 2.4 節（效果 item）。來源：0ei 重驗第 13 點（使用者 2026-12-10 裁決）。
// 資料的部分讀正式包，或用環境變數 CPP_0G0_PACK 指到暫存包（重建之前用暫存包驗）；引擎的部分用正式包，必要時把這一筆效果補進事件（不依賴重建）。
// 跑法：npx vitest run tests/features/0g0-coat-event.test.ts

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { equip, gearOf } from '../../src/features/gear'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })

const EVENT = 'ev_st_sleep_coat'
const COAT = 'wear_alley_tech_jacket'
const FORMAL_PATH = fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const DATA_PATH = process.env.CPP_0G0_PACK ?? FORMAL_PATH
const readPack = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as { content: Record<string, Rec[]> }

describe('0g0 資料：「留著外套走」的結果有一件真的外套', () => {
  const C = readPack(DATA_PATH).content
  const o3 = (C.event!.find((e) => e.id === EVENT)!.options as Rec[]).find((o) => o.text === '留著外套走')!

  it('結果裡有 item 效果，給的是現有的外套服裝；記憶那一則仍在', () => {
    const list = o3.outcomes.any as Rec[]
    const give = list.find((e) => e.kind === 'item')
    expect(give, '沒有 item 效果').toBeDefined()
    expect(give!.qty).toBe(1)
    const it = C.item!.find((i) => i.id === give!.id)
    expect(it, `${give!.id} 不在物品表`).toBeDefined()
    expect(it!.category).toBe('clothing')
    expect(it!.covers).toContain('outer')
    expect(list.some((e) => e.kind === 'memory')).toBe(true)
  })
})

const FORMAL = readPack(FORMAL_PATH)
/** 正式包；事件那一筆的「留著外套走」若還沒有 item 效果（資料還沒重建），測試替它補上，好讓引擎的部分不依賴重建。 */
function content(): Record<string, Rec[]> {
  const c = JSON.parse(JSON.stringify(FORMAL.content)) as Record<string, Rec[]>
  const o3 = (c.event!.find((e) => e.id === EVENT)!.options as Rec[]).find((o) => o.text === '留著外套走')!
  const list = o3.outcomes.any as Rec[]
  if (!list.some((e) => e.kind === 'item')) list.unshift({ kind: 'item', id: COAT, qty: 1 })
  return c
}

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
function started(origin: string): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: content() }] as never, strict: true, ai: { ai: 0 } } as never)
  const draft = draftFor(g, origin)
  g.newGame({ seed: 20261210, setup: (state, k) => buildCreationReport(k, state, draft) })
  return g
}
const have = (g: Game, id: string): number => g.state.inventory.filter((s) => s.id === id).reduce((n, s) => n + s.qty, 0)

describe('0g0 引擎：事件選項 → 背包有外套（玩家路徑）', () => {
  for (const origin of ['hive', 'sakura', 'pleasure']) {
    it(`${origin} 出身：開事件、選「留著外套走」→ 背包多一件外套，沒有自動穿上；之後可以在裝備頁穿上`, () => {
      const g = started(origin)
      const before = have(g, COAT)
      g.launch('event', { event: EVENT })
      const view = eventView(g.k, g.state)!
      expect(view, '事件沒開起來').toBeTruthy()
      const opt = view.options.find((o) => o.text === '留著外套走')!
      expect(opt.locked, '選項被鎖').toBeFalsy()
      g.commit(chooseOption(g.k, g.state, opt.id))
      expect(have(g, COAT)).toBe(before + 1)
      expect(gearOf(g.state, 'pc').worn.outer).toBeUndefined()
      // 結果有一行「拿到：……」
      const last = g.state.reports[g.state.reports.length - 1]!
      expect(JSON.stringify(last)).toContain('拿到')
      // 玩家在裝備頁穿上它
      g.commit(equip(g.k, g.state, 'pc', COAT))
      expect(gearOf(g.state, 'pc').worn.outer).toBe(COAT)
    })
  }

  it('另外兩個選項不給外套（還外套、問對方）', () => {
    for (const text of ['還外套並道謝', '問對方為什麼幫你']) {
      const g = started('hive')
      const before = have(g, COAT)
      g.launch('event', { event: EVENT })
      const opt = eventView(g.k, g.state)!.options.find((o) => o.text === text)!
      g.commit(chooseOption(g.k, g.state, opt.id))
      expect(have(g, COAT), text).toBe(before)
    }
  })
})
