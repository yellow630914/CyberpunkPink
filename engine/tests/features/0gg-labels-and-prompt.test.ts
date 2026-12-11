// 0gg／0gj／0gz 的小項（dev/work/0gz-0gj-0gg.md）：
//  - 建角第 5 步與第 10 步總覽不露個人目標的代號（get_known、find_family）：寫名字（lifepath.ts 的 GOAL_NAME）；
//  - 標籤模式的生圖提示詞只接英文標籤：分鏡的場景寫成中文句子時，那幾段不送（0gj：成人圖提示詞後半是中文句子）；
//  - 夥伴的穿著與手上帶的（dressView.carry；0gz③：名冊要看得到夥伴的槍）。
// 不變式 3075：總覽的個人目標有名字、表上每一個目標都有名字；標籤模式的場景沒有中日韓字；dressView 列出手上帶的。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { GOAL_NAME, lifepathSummary } from '../../src/features/creation/lifepath'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { sceneForMode } from '../../src/shell/image/compose'
import { dressView } from '../../src/features/gear'

const pack = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf-8')) as { content: Record<string, any[]> }

describe('0gg：個人目標的名字', () => {
  it('表上每一個目標（lifepath_entry 的 result.goal）都有名字', () => {
    const goals = [...new Set((pack.content.lifepath_entry as any[]).map((e) => e.result?.goal).filter((x): x is string => typeof x === 'string'))]
    expect(goals.length).toBeGreaterThan(0)
    for (const g of goals) expect(GOAL_NAME[g], g).toBeTruthy()
  })

  it('總覽的一行寫「一個個人目標：找家人」，不露 find_family；沒有名字的目標照 id', () => {
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: pack.content }] as never, strict: true, ai: { ai: 0 } } as never)
    const entry = (pack.content.lifepath_entry as any[]).find((e) => e.result?.goal === 'find_family')!
    const draft = { origin: entry.origin ?? 'under', lifepath: { [entry.table]: entry.id } } as unknown as CreationDraft
    const rows = lifepathSummary(g.k, draft, g.state)
    const text = JSON.stringify(rows)
    expect(text).toContain('一個個人目標：找家人')
    expect(text).not.toContain('find_family')
  })
})

describe('0gj：標籤模式的生圖提示詞只接英文標籤', () => {
  const place = 'cyberpunk city street, night, neon signs'
  it('中文句子整段不送，沒剩下的用預設場所標籤', () => {
    expect(sceneForMode('tags', '賽博龐克城市的夜裡，霓虹映在酒吧內的一張椅子上', place)).toBe(place)
  })
  it('英文標籤與中英混寫：留英文的幾段', () => {
    expect(sceneForMode('tags', 'bar interior, neon light，酒吧裡', place)).toBe('bar interior, neon light')
  })
  it('句子模式與沒有場景：原樣', () => {
    expect(sceneForMode('sentence', '賽博龐克城市的夜裡', place)).toBe('賽博龐克城市的夜裡')
    expect(sceneForMode('tags', undefined, place)).toBeUndefined()
  })
})

describe('0gz③：dressView 列出手上帶的（槍）', () => {
  it('出身夥伴（正式包）開局手上帶著自己的槍：carry 有一筆（格、uid、名字）；穿著那一份照舊沒有槍', () => {
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: pack.content }] as never, strict: true, ai: { ai: 0 } } as never)
    const lim = creationLimits(g.k, g.state)
    const arr = [...lim.attrArray].sort((a, b) => b - a)
    const attrPick: CreationDraft['attrPick'] = {}
    ;(['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const).forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
    const attrBonus: CreationDraft['attrBonus'] = {}
    let free = lim.attrFree
    const AT = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
    for (let i = 0; free > 0 && i < 60; i++) { const a = AT[i % 6]!; if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue; attrBonus[a] = (attrBonus[a] ?? 0) + 1; free-- }
    const favor = (g.k.content.get('origin', 'hive') as any)?.favor?.choose_one?.[0]
    const draft = { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as unknown as CreationDraft
    g.newGame({ seed: 5, setup: (state, k) => buildCreationReport(k, state, draft) })
    const v = dressView(g.k, g.state, 'npc_xiaomai')
    expect(v.carry.length).toBeGreaterThan(0)
    expect(v.carry[0]!.item).toBeTruthy()
    expect(v.carry[0]!.name.length).toBeGreaterThan(0)
    expect(['main', 'side', 'melee']).toContain(v.carry[0]!.slot)
    expect(v.slots.every((s) => s.item === null || s.item !== v.carry[0]!.item)).toBe(true)
    // 主角自己開局沒帶槍也不報錯
    expect(Array.isArray(dressView(g.k, g.state, g.state.pc!).carry)).toBe(true)
  })
})
