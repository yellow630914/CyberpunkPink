// 驗收測試：dev/work/0dc-partner-kit.md 第二節（待修清單第 19 項，FIX-reach 問題 2）。不變式 2898。
//   現實挑兵（enemy_pick）區分兩種「沒有武器」：
//   - 沒寫 weapons、只有 constructs 的網內化身（現實開戰組不出武器）：現實照舊不挑；
//   - 明寫 weapons: []（支援型：不攻擊或只用招牌行動的，ENEMY_ROSTER 寫「武器：沒有」）：現實挑得到，單位沒有武器，戰鬥照打得完。
//   內海的挑選不變。
// 規格：ENEMIES 第 13 節（挑兵）、4.1 節（打法 none：不攻擊）、第 2 節（weapons[]）；ENEMY_ROSTER 護盾無人機、小天使、狗仔。
// 前半用測試自帶的最小假資料；後半讀正式包（兵種資料不用重建就是現成的）：萬華鏡的狗仔、天使急救的小天使、沒有勢力的護盾無人機抽得到，
// 含支援型的遭遇在真的戰鬥裡打得完。
// 跑法：npx vitest run tests/features/0dc-support-pick.test.ts

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { ContentPack } from '../../src'
import { Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { enemiesFeature, pickCandidates, pickEnemy, pickProblems } from '../../src/features/enemies'
import { enemyUnit } from '../../src/features/enemies/stats'
import { TEST_COMBAT, makeGame, playOut } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000 })

// ===================================================================================================================
// 最小的假資料
// ===================================================================================================================

const SKILLS = [{ id: 'firearms', attr: 'reflex' }, { id: 'brawl', attr: 'body' }].map((s) => ({ ...s, name: s.id, desc: `${s.id}。` }))
const WEAPONS = [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }]
const FACTIONS = ['star', 'kun', 'aid'].map((id) => ({ id, name: id, short: id, class: 'corp' }))
const enemy = (id: string, rank: string, more: Rec = {}): Rec => ({
  id, name: `測試${id}`, desc: '測試用的敵人。', faction: 'star', rank, grades: [1, 5], kind: 'human',
  position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'lethal', weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0 }, ...more,
})
/** 沒有 weapons 欄位、只有 constructs 的網內化身。 */
const avatar = (id: string, rank: string, more: Rec = {}): Rec => {
  const { weapons: _w, ...rest } = enemy(id, rank, { mode: 'neural', constructs: [{ id: 'c1', class: 'pistol', name: '雙管', type: 'neural', ram: 2 }], ...more })
  return rest
}
/** 支援型：明寫 weapons: []，只用招牌行動（打法 none）。 */
const support = (id: string, rank: string, more: Rec = {}): Rec => enemy(id, rank, {
  weapons: [], mode: 'none', kind: 'machine', signature: [{ name: '擋下', text: '替同一格的人擋下下一次攻擊。' }], ai: { focus: 0 }, ...more,
})
const ENEMIES = [
  enemy('en_armed_minion', 'minion'),
  avatar('en_avatar_minion', 'minion'),
  support('en_support_minion', 'minion'),
  // 星旗的首領只有一個網內化身；崑崙的首領有武器；天使急救的雜兵只有支援型（醫療無人機）
  avatar('en_avatar_boss', 'boss', { grades: [4, 5] }),
  enemy('en_kun_boss', 'boss', { faction: 'kun', grades: [4, 5] }),
  support('en_aid_cherub', 'minion', { faction: 'aid', mode: 'lethal' }),
  // 星旗的精英：有武器的與只有 constructs 的（內海挑得到）
  enemy('en_armed_elite', 'elite'),
  avatar('en_avatar_elite', 'elite'),
]
const PACK: ContentPack = { id: 'support_pick', content: { skill: SKILLS, weapon_class: WEAPONS, faction: FACTIONS, enemy: ENEMIES as never } }
const pickGame = () => makeGame({ features: [enemiesFeature, TEST_COMBAT], content: [PACK] }).game

describe('不變式 2898：現實挑兵挑得到支援型（weapons: []），不挑只有 constructs 的化身', () => {
  it('候選 = 有武器的 + 明寫空陣列的支援型；沒寫 weapons 的化身不挑', () => {
    const g = pickGame()
    expect(pickCandidates(g.k, { faction: 'star', grade: 2, rank: 'minion' })).toEqual(['en_armed_minion', 'en_support_minion'])
    expect(pickCandidates(g.k, { faction: 'star', grade: 2, rank: 'elite' })).toEqual(['en_armed_elite'])
  })

  it('兩種都抽得到：不同的 seed 會抽到有武器的，也會抽到支援型；化身一次都不會', () => {
    const g = pickGame()
    const seen = new Set<string>()
    for (let i = 0; i < 40; i++) seen.add(pickEnemy(g.k, g.state, { faction: 'star', grade: 2, rank: 'minion' }, `s${i}`))
    expect([...seen].sort()).toEqual(['en_armed_minion', 'en_support_minion'])
  })

  it('這個勢力、位階只有支援型：挑得到（不走「挑不到」的回報）', () => {
    const g = pickGame()
    const spec = { faction: 'aid', grade: 3, rank: 'minion' } as const
    expect(pickCandidates(g.k, spec)).toEqual(['en_aid_cherub'])
    expect(pickProblems(g.k, spec)).toEqual([])
    expect(pickEnemy(g.k, g.state, spec, 'x')).toBe('en_aid_cherub')
  })

  it('只有網內化身的勢力與位階現實照舊挑不到：訊息還是提醒「武器」；內海挑得到', () => {
    const g = pickGame()
    const spec = { faction: 'star', grade: 4, rank: 'boss' } as const
    expect(pickCandidates(g.k, spec)).toEqual([])
    const problems = pickProblems(g.k, spec)
    expect(problems).toHaveLength(1)
    for (const word of ['star', '4', '首領', '武器']) expect(problems[0], word).toContain(word)
    expect(() => pickEnemy(g.k, g.state, spec)).toThrow(problems[0]!)
    expect(pickCandidates(g.k, { ...spec, field: 'net' })).toEqual(['en_avatar_boss'])
    expect(pickProblems(g.k, { faction: 'kun', grade: 4, rank: 'boss' })).toEqual([])
  })

  it('支援型組出來的單位沒有武器（不丟例外）；有武器的照舊一把', () => {
    const g = pickGame()
    const u = enemyUnit(g.k, g.state, { id: 'en_support_minion', grade: 2 }, { grade: 2, allyCount: 1 })
    expect(u.weapons ?? []).toEqual([])
    expect(enemyUnit(g.k, g.state, { id: 'en_armed_minion', grade: 2 }, { grade: 2, allyCount: 1 }).weapons?.length).toBe(1)
  })
})

// ===================================================================================================================
// 正式包：支援型兵種真的抽得到、含支援型的遭遇打得完
// ===================================================================================================================

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
const ENEMY_BY_ID = new Map(FORMAL.content.enemy!.map((e) => [e.id as string, e]))

describe('正式包的兵種', () => {
  it('支援型：萬華鏡的狗仔、天使急救的小天使、沒有勢力的護盾無人機，各自的勢力、位階、等級抽得到', () => {
    const g = newFormal()
    expect(pickCandidates(g.k, { faction: 'kaleido', grade: 1, rank: 'minion' })).toContain('en_kd_paparazzi')
    expect(pickCandidates(g.k, { faction: 'angel', grade: 3, rank: 'minion' })).toContain('en_angel_cherub')
    expect(pickCandidates(g.k, { faction: 'none', grade: 3, rank: 'minion' })).toContain('en_drone_shield')
    // 有武器的同位階兵種還在
    expect(pickCandidates(g.k, { faction: 'kaleido', grade: 1, rank: 'minion' })).toContain('en_kd_studio_guard')
  })

  it('每個勢力、等級、位階挑得到的兵種：現實都是有 weapons 欄位的（含空陣列）、不是網內化身、不是蕾絲、程式、機甲、掛在格上的一台', () => {
    const g = newFormal()
    const factions = [...new Set(FORMAL.content.enemy!.map((e) => String(e.faction ?? 'none')))]
    const support = new Set<string>()
    for (const faction of factions) for (const rank of ['minion', 'elite', 'boss'] as const) for (const grade of [1, 2, 3, 4, 5]) {
      for (const id of pickCandidates(g.k, { faction, grade, rank })) {
        const e = ENEMY_BY_ID.get(id)!
        expect(Array.isArray(e.weapons), id).toBe(true)
        expect(['lace', 'program', 'mech'], id).not.toContain(e.kind)
        expect(e.position?.size, id).not.toBe('overlay')
        expect(e.constructs, id).toBeUndefined()
        if ((e.weapons as unknown[]).length === 0) support.add(id)
      }
    }
    // 現在的正式包裡現實的支援型就是這三個
    expect([...support].sort()).toEqual(['en_angel_cherub', 'en_drone_shield', 'en_kd_paparazzi'])
  })

  it('內海的挑選不變：只有 constructs 的化身照舊挑得到', () => {
    const g = newFormal()
    expect(pickCandidates(g.k, { faction: 'starbelle', grade: 3, rank: 'minion', field: 'net' }).length).toBeGreaterThan(0)
  })
})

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

describe('含支援型的遭遇在真的戰鬥裡打得完', () => {
  it('萬華鏡的雜兵遭遇（照 enemy_pick 抽，抽到狗仔的那一組）：開得起來、打到分出結果、不丟例外', () => {
    const g = newFormal()
    const draft = draftFor(g, 'hive')
    g.newGame({ seed: 5, setup: (state, k) => buildCreationReport(k, state, draft) })
    // 找一個四人一組裡有狗仔的 seed（有武器的與支援型各有一些）
    let foes: Array<Rec> = []
    for (let s = 0; s < 60 && !foes.some((f) => f.id === 'en_kd_paparazzi'); s++) {
      foes = [0, 1, 2, 3].map((i) => ({ from: 'enemy_pick', faction: 'kaleido', grade: 1, rank: 'minion', seed: `dc${s}/${i}` }))
        .map((ref) => ({ ...ref, id: pickEnemy(g.k, g.state, ref as never, ref.seed) }))
    }
    expect(foes.some((f) => f.id === 'en_kd_paparazzi')).toBe(true)
    g.startBattle({ allies: [{ from: 'actor', id: 'pc' }], foes: foes.map(({ id: _id, ...ref }) => ref) as never })
    const units = Object.values((g.state as unknown as { battle: { units: Record<string, { side: string; weapons?: unknown[]; name: string }> } }).battle.units)
    expect(units.filter((u) => u.side === 'foe' && (u.weapons ?? []).length === 0).length).toBeGreaterThan(0)
    const r = playOut(g)
    expect(['win', 'lose']).toContain(r.outcome)
  })
})
