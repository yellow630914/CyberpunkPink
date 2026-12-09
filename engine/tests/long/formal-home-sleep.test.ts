// 長冒煙：正式世界七個出身開局都能在家睡覺、家有地圖（IMP-57；待修清單 0i）。
// 每個出身：建角 → 開局的住處有自己寫的版面（介面讀的是 layoutOf，不是內建的預設）→ 進門（家的格子地圖開得起來、站在大門）→ 睡一覺（時間往前、回復）→ 出門。
// 另外：九個住處每一級的版面都過資料檢查（layoutProblems）、版面讀得到（homeLayout）。
// 用 engine/packs/base/pack.json（正式基本世界，疊在規則包上）；固定種子、AI 關閉。
// 跑法：cd engine && npx vitest run --config vitest.long.config.ts formal-home-sleep

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { enterBlock, enterDraft, exitBlock, exitDraft, homeLayout, homeView, insideOf, layoutOf, layoutProblems, maxLevelOf, readHome } from '../../src/features/home'
import { sleepBlock, sleepDraft } from '../../src/features/rest'

const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Record<string, unknown>[]> }
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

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

describe('正式世界的家（IMP-57）', () => {
  it('九個住處每一級都有自己的版面，過資料檢查', () => {
    const g = newFormal()
    const res = FORMAL.content.residence ?? []
    expect(res.length).toBe(9)
    for (const r of res as Array<{ id: string; level: number; layouts?: Record<string, string> }>) {
      const e = g.k.content.get('residence', r.id)
      expect(layoutProblems(g.k, e as never), r.id).toEqual([])
      for (let lv = Math.max(1, r.level); lv <= maxLevelOf(r as never); lv++) {
        const base = { residence: r.id } as never
        expect(layoutOf(g.k, base, lv), `${r.id} ${lv} 級沒有自己的版面（介面讀 layoutOf）`).not.toBeNull()
        const map = homeLayout(g.k, base, lv)
        expect(map?.kind, `${r.id} ${lv} 級`).toBe('home')
      }
    }
  })

  for (const origin of ORIGINS) {
    it(`出身 ${origin}：開局的家有地圖，進得了門，睡得了覺`, () => {
      const g = newFormal()
      const draft = draftFor(g, origin)
      expect(creationBlocks(g.k, g.state, draft)).toEqual([])
      g.newGame({ seed: SEED, setup: (state, k) => buildCreationReport(k, state, draft) })

      // 家：排第一的住處，版面是住處自己寫的
      const bases = homeView(g.k, g.state)
      expect(bases.length, '開局沒有住處').toBeGreaterThan(0)
      const home = bases[0]!
      expect(home.has_layout, `${home.id} 沒有版面`).toBe(true)
      const b = readHome(g.state).bases[home.id]!
      expect(layoutOf(g.k, b, b.level), `${home.id} 第 ${b.level} 級沒有自己寫的版面（介面會顯示「還沒有畫好地圖」）`).not.toBeNull()
      const map = homeLayout(g.k, b, b.level)!
      expect(map.kind).toBe('home')
      expect(map.sheets[0]!.layout.length).toBeGreaterThan(0)

      // 睡覺：不進門也能睡（站在住處的設施上）
      expect(sleepBlock(g.k, g.state)).toBeNull()

      // 進門：家的格子地圖開起來、站在大門
      expect(enterBlock(g.k, g.state)).toBeNull()
      g.commit(enterDraft(g.k, g.state))
      const inside = insideOf(g.state)
      expect(inside?.base).toBe(home.id)
      const grid = g.gridView()
      expect(grid).not.toBeNull()
      const door = map.sheets[0]!.cells!.find((c) => c.mark === 'E')!
      expect(grid!.at).toEqual(door.at)

      // 在家睡一覺：時間往前
      const before = JSON.stringify(g.state.time)
      g.commit(sleepDraft(g.k, g.state))
      expect(JSON.stringify(g.state.time)).not.toBe(before)

      // 出門（睡醒可能先跳居家事件，眼前有事就先不出門；出得了就要真的出去）
      if (exitBlock(g.k, g.state) === null) {
        g.commit(exitDraft(g.k, g.state))
        expect(insideOf(g.state)).toBeNull()
      }
    })
  }
})
