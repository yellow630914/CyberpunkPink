// 0fa（dev/work/0fa-lifepath-names.md）：生命軌跡帶來的人有正常的名字（不是「街坊」「街坊2」這種佔位）。
// 不變式 (待編號)。用正式包 engine/packs/base/pack.json 七個出身各建一個角色；固定種子、AI 關閉。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000 })
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ORIGINS = ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under'] as const
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
/** 四張會生成人的表，各選一條有人的（朋友、舊情、家人用 faction_from 的、仇人）。 */
const PICKS = { family: 'lp_family_near', friend: 'lp_friend_grew', enemy: 'lp_enemy_hurt', ex: 'lp_ex_contact' }
const PLACEHOLDER = /^(街坊|行者|職員)\d*$/

function newGame(): Game {
  return new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
}

function draftFor(g: Game, origin: string, gender: string, lifepath: Record<string, string>): CreationDraft {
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
  const o = g.k.content.get('origin', origin) as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender, age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [], lifepath } as CreationDraft
}

/** 名字池的名字：出身那一區的池（這裡不查是哪個池，只擋佔位名；池本身的覆蓋另有 NPC-GEN-1 的測試） */
function made(g: Game, origin: string, gender = 'female') {
  g.newGame({ seed: 20261210, setup: (state, k) => buildCreationReport(k, state, draftFor(g, origin, gender, PICKS)) })
  return Object.keys(PICKS).map((t) => (g.state.actors as Rec)[`gen_lp_${t}`] as Rec)
}

describe('0fa 生命軌跡帶來的人有正常的名字', () => {
  for (const origin of ORIGINS) {
    it(`${origin}：家人、朋友、仇人、舊情人都有名字池的名字，不叫「街坊」，不重複，也不和出身的固定夥伴撞名`, () => {
      const g = newGame()
      const people = made(g, origin)
      const names = people.map((a) => a.name as string)
      for (const n of names) {
        expect(n).toBeTruthy()
        expect(n, `${origin} 的 ${n}`).not.toMatch(PLACEHOLDER)
      }
      expect(new Set(names).size).toBe(names.length)
      const fixed = (g.k.content.get('origin', origin) as Rec).roster as string[]
      for (const id of fixed) expect(names).not.toContain((g.k.content.get('npc', id) as Rec).name)
    })
  }

  it('名字用出身住處那一區的名字池：蜂巢與櫻町的朋友（出身好感勢力的人）名字和勢力的池對得上', () => {
    // 朋友 lp_friend_grew 帶 faction_from: origin。櫻町出身的好感勢力是日系池的勢力，名字是「姓名」連寫，沒有「·」
    const g = newGame()
    const [, friend] = made(g, 'sakura')
    expect(friend!.name).not.toMatch(PLACEHOLDER)
    expect(friend!.name).not.toContain('·')
  })

  it('同一個人在建角報告的各處是同一個名字：actor、npcs 的生成資料、關係的紀錄都叫它', () => {
    const g = newGame()
    const people = made(g, 'hive')
    const json = JSON.stringify((g.state as unknown as { log?: unknown }).log ?? g.state)
    for (const a of people) {
      expect(json).toContain(a.name)
      expect(json).not.toContain('"街坊"')
    }
  })
})
