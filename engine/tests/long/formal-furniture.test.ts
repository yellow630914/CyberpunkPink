// 長冒煙：正式世界有家具（IMP-61；待修清單 0y；docs/content/FURNITURE.md）。
// 正式包的家具都過 furniture 欄位檢查、每種功能至少一件、每件都有店賣；
// 買一張床（折疊床墊）→ 擺進四號塔一級的主室 → 站在床旁邊，hereUses 列得出「睡一覺」（sleep）→ 睡一覺。
// 用 engine/packs/base/pack.json（正式基本世界，疊在規則包上）；固定種子、AI 關閉。
// 跑法：cd engine && npx vitest run --config vitest.long.config.ts formal-furniture

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { enterBlock, enterDraft, furnProblems, hereUses, insideOf, placeDraft, readHome } from '../../src/features/home'
import { sleepBlock, sleepDraft } from '../../src/features/rest'
import { checkout, stockOf } from '../../src/features/trade'
import { leaveHome } from '../helpers/leaveHome'

const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, any>>> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
const FUNCS = ['bed', 'workbench', 'surgery', 'netpod', 'stream', 'storage', 'safe', 'restraint', 'mechrack', 'kitchen', 'seat', 'decor', 'charger', 'tank']

const furnitureItems = (): Array<Record<string, any>> => FORMAL.content.item!.filter((e) => e.furniture !== undefined)
const funcsOf = (e: Record<string, any>): string[] => (Array.isArray(e.furniture.function) ? e.furniture.function : [e.furniture.function])

function newFormal(): Game {
  return new Game({
    features: allFeatures(),
    content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never,
    strict: true,
    ai: { ai: 0 },
  } as never)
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
  const origin0 = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = origin0?.favor?.choose_one?.[0]
  const sg = (g.k.content.get<{ id: string; suggested?: { gear?: Array<{ id: string; qty?: number }>; bridge?: string } }>('origin', origin))?.suggested
  return {
    name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(sg?.gear ? { gear: sg.gear } : {}), ...(sg?.bridge ? { bridge: sg.bridge } : {}),
  } as CreationDraft
}

describe('正式世界的家具表（IMP-61）', () => {
  it('每一件家具的 furniture 欄位都過檢查，功能都在字彙裡', () => {
    const list = furnitureItems()
    expect(list.length).toBeGreaterThanOrEqual(FUNCS.length)
    for (const e of list) {
      expect(furnProblems(e.furniture), e.id).toEqual([])
      for (const f of funcsOf(e)) expect(FUNCS, `${e.id} 的功能 ${f}`).toContain(f)
      expect(e.price, `${e.id} 沒有價錢`).toBeGreaterThanOrEqual(0)
    }
  })

  it('十四種功能每一種至少一件，而且每件至少有一間店固定上架', () => {
    const list = furnitureItems()
    for (const f of FUNCS) expect(list.some((e) => funcsOf(e).includes(f)), `沒有 ${f} 的家具`).toBe(true)
    const sold = new Set(FORMAL.content.shop!.flatMap((s) => (s.fixed as string[] | undefined) ?? []))
    for (const e of list) expect(sold.has(e.id), `${e.id} 沒有店賣`).toBe(true)
  })

  it('開局已經有一張床（蜂巢折疊壁床，FIX-start-bed）；再買一張床擺進四號塔一級的主室，站在旁邊列得出「睡一覺」', () => {
    const g = newFormal()
    const draft = draftFor(g, 'hive')
    expect(creationBlocks(g.k, g.state, draft)).toEqual([])
    g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })
    const home = Object.values(readHome(g.state).bases)[0]!
    expect(home.residence).toBe('rs_hive_tower4')
    expect(home.level).toBe(1)
    // 開局送的那一張擺在主室左上角（1,1）（1 × 2，佔 (1,1)(1,2)）；使用者 2026-12-09 裁決，dev/adr/0083
    expect(home.furniture.map((r) => [r.item, r.x, r.y, r.rot])).toEqual([['fu_hive_foldbed', 1, 1, 0]])

    // 買：天井市場的糰糧與二手衣攤固定賣折疊床墊（40）
    const shop = 's_hive_atrium_f3'
    expect(stockOf(g.k, g.state, shop).some((r) => r.item === 'fu_mattress')).toBe(true)
    g.state.money.cred = 1000
    g.commit(checkout(g.k, g.state, shop, { buy: [{ item: 'fu_mattress', qty: 1 }], pay: 'cred' }))
    expect(g.state.inventory.some((s) => s.id === 'fu_mattress')).toBe(true)

    // 進門（0cg：開局已經在家裡，先出門再進）、把新買的床擺在送的那一張旁邊（3,1）（1 × 2，佔 (3,1)(3,2)）
    leaveHome(g)
    expect(enterBlock(g.k, g.state)).toBeNull()
    g.commit(enterDraft(g.k, g.state))
    expect(insideOf(g.state)?.base).toBe(home.id)
    g.commit(placeDraft(g.k, g.state, { item: 'fu_mattress', x: 3, y: 1 }))
    const b = readHome(g.state).bases[home.id]!
    expect(b.furniture.map((r) => r.item)).toEqual(['fu_hive_foldbed', 'fu_mattress'])

    // 站在新買的床旁邊（4,1）：列得出睡一覺
    expect(g.gridMove([4, 1]).status).toBe('applied')
    expect(hereUses(g.k, g.state).map((u) => [u.id, u.item])).toContainEqual(['sleep', 'fu_mattress'])

    // 睡一覺：時間往前
    expect(sleepBlock(g.k, g.state)).toBeNull()
    const before = JSON.stringify(g.state.time)
    g.commit(sleepDraft(g.k, g.state))
    expect(JSON.stringify(g.state.time)).not.toBe(before)
  })
})
