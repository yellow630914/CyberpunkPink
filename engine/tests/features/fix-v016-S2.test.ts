// 測試：dev/work/fix-v016.md「S2 戰敗與紀錄」的引擎部分（換段的文字另在 fix-v016-S2-stage-text.test.ts）。
//   中間人在同一棟樓的另一層（B 檔 2）、投降寫「你們」（B 檔 14）、勢力層也照指名的敵人挑戰敗事件（B 檔 13）。
//   標「要重建包」的讀內容包，重建之後才會過（或用環境變數 CPP_0MA_PACK 指到重建好的暫存包）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Kernel } from '../../src'
import { defeatFeature } from '../../src/features/defeat'
import { pick } from '../../src/features/defeat/choose'
import { openPending } from '../../src/features/defeat/flow'
import type { PendingDefeat } from '../../src/features/defeat/model'
import { fixerAway, fixerFeature } from '../../src/features/fixer'
import type { FixerEntry } from '../../src/features/fixer/model'
import { npcsFeature } from '../../src/features/npcs'
import { arrive, worldFeature } from '../../src/features/world'
import { TEST_COMBAT, makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(process.env.CPP_0MA_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

// ---- 中間人在另一層 ----

const STUBS: Feature = {
  id: 's2_stubs',
  install(k: Kernel) {
    if (!k.content.hasKind('path')) k.content.defineKind({ kind: 'path', owner: 'test', validate: () => [] })
    k.conditions.register<{ kind: string }>({ kind: 'in_roster', owner: 'test', validate: () => [], test: () => false })
    k.conditions.register<{ kind: string }>({ kind: 'contract', owner: 'test', validate: () => [], test: () => false })
  },
}
const HOUSE = {
  id: 'map_s2', name: '茶樓', kind: 'facility', indoor: true, size: [9, 6],
  sheets: [
    { id: 'f1', name: '1F 茶座', size: [9, 6], layout: ['#########', '#..o.o..#', '#.......#', '#..o.o..#', '#N#.....#', '####E####'], cells: [{ id: 'E1', at: [4, 5], mark: 'E', name: '門口' }, { id: 'N1', at: [1, 4], mark: 'N', post: 'host', name: '櫃台' }], links: [{ at: [[7, 1]], to: 'f2', land: [5, 2] }] },
    { id: 'f2', name: '2F 包廂', size: [9, 4], layout: ['#########', '#.......#', '#.......#', '#########'], links: [{ at: [[7, 1]], to: 'f1', land: [6, 2] }], cells: [] },
  ],
}
const STREET = {
  id: 'm_s2', kind: 'block', size: [14, 5],
  sheets: [{ id: 'street', name: 'm_s2', size: [14, 5], layout: ['##############', '#F...........#', 'E............E', '#............#', '##############'], cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: 'F1' }, { id: 'E1', at: [0, 2], mark: 'E', name: 'E1' }, { id: 'E2', at: [13, 2], mark: 'E', name: 'E2' }] }],
}
/** 陸伯早上到中午在自己的茶樓；主角在裡面，站在哪一層由 sheet 決定。 */
function house(hour: number, sheet: 'f1' | 'f2') {
  const pack = {
    id: 's2_house',
    content: {
      special_map: [structuredClone(HOUSE), structuredClone(STREET)],
      facility_type: [{ id: 'fac_tea', name: '茶樓', map: 'map_s2', staff: '店員' }],
      district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_tea'] }],
      block: [{ id: 'b_tea', district: 'd_hive', name: '茶街', kind: 'block', map: 'm_s2', exits: {}, facilities: { F1: { type: 'fac_tea', name: '海棠樓', npc: 'npc_lu' } } }],
      path: [],
      npc: [{ id: 'npc_lu', name: '陸伯', kind: 'citizen', age: 60, gender: 'male', guard: 12, wealth: 1, home: { district: 'd_hive' }, haunts: [{ district: 'd_hive', block: 'b_tea', facility: 'F1', time: ['morning', 'noon'] }] }],
      fixer: [{ id: 'fx_lu', name: '陸伯', npc: 'npc_lu', district: 'd_hive', block: 'b_tea', kinds: ['a'], cut: 0.1 }],
    },
  } as unknown as ContentPack
  const { game: g } = makeGame({ features: [STUBS, worldFeature, npcsFeature, fixerFeature], content: [pack], seed: 7, patch: { time: { day: 3, hour, minute: 0 }, money: { cred: 100, cash: 100 } } })
  g.commit(arrive(g.k, g.state, 'b_tea', 'E1'))
  g.gridMove([1, 1])
  expect(g.state.location.facility).toBe('F1')
  if (sheet === 'f2') Object.assign(g.state.maps.at!, { sheet: 'f2', x: 5, y: 2 })
  return g
}

describe('不變式（待編號）：中間人在店裡、主角站在同一間店的另一層時，寫他在另一層，不寫「不在店裡」', () => {
  const away = (hour: number, sheet: 'f1' | 'f2') => {
    const g = house(hour, sheet)
    return fixerAway(g.k, g.state, g.k.content.get<FixerEntry>('fixer', 'fx_lu')!)
  }
  it('同一層照舊沒有原因；上了樓寫另一層的名字；他真的不在店裡時兩層都照舊寫不在', () => {
    expect(away(9, 'f1')).toBeNull()
    expect(away(9, 'f2')).toBe('陸伯在這棟樓的另一層（1F 茶座）。')
    expect(away(16, 'f1')).toContain('陸伯現在不在店裡')
    expect(away(16, 'f2')).toContain('陸伯現在不在店裡')
  })
})

// ---- 戰敗 ----

const ev = (id: string, over: Rec = {}): Rec => ({ id, name: id, kind: 'k', factions: [], fails_commission: false, versions: { default: { text: '巷子裡很安靜。', effects: [] } }, ...over })
const DEFEATS = {
  id: 's2_defeat',
  content: {
    faction: [{ id: 'hizakura', name: '緋櫻', short: '緋櫻', class: 'corp' }],
    defeat_event: [
      ev('df_maid', { factions: ['hizakura'], kind: 'tuning' }),
      ev('df_seat', { factions: ['hizakura'], kind: 'tuning', foes: ['en_seat'] }),
      ev('df_generic', { kind: 'generic', default: true }),
    ],
  },
} as unknown as ContentPack
const game = (party = 1) => makeGame({
  features: [defeatFeature, TEST_COMBAT], content: [DEFEATS], seed: 3,
  ...(party > 1 ? { actors: [makeActor({ id: 'npc_kai', name: '凱' })], patch: { party: ['pc', 'npc_kai'] } } : {}),
}).game

describe('不變式（待編號）：隊上有別人時投降寫「你們投降了」', () => {
  const pend = (outcome: 'lose' | 'surrender'): PendingDefeat => ({ event: 'df_generic', version: 'default', outcome, fails_commission: false, lines: [], choices: ['accept', 'retry', 'stage'], view: 'never', skipped: true, stage: 'played', battle: 'bt' }) as PendingDefeat
  it('兩人隊「你們投降了」、一個人「你投降了」；打輸的不寫', () => {
    const two = game(2)
    expect(two.state.party.length).toBe(2)
    expect(openPending(two.k, two.state, pend('surrender')).out.outcome.summary).toBe('你們投降了。巷子裡很安靜。')
    const one = game()
    expect(openPending(one.k, one.state, pend('surrender')).out.outcome.summary).toBe('你投降了。巷子裡很安靜。')
    expect(openPending(two.k, two.state, pend('lose')).out.outcome.summary).toBe('巷子裡很安靜。')
  })
})

const picked = (g: { k: Kernel; state: any }, o: Rec): string[] => {
  const out = new Set<string>()
  for (let i = 0; i < 60; i++) out.add(pick(g.k, g.state, { ...o, roll: (i + 0.5) / 60 } as never)!.entry.id)
  return [...out].sort()
}

describe('不變式（待編號）：寫了 foes 的戰敗事件，照勢力挑的那一層也只在指名的敵人贏了才用', () => {
  it('敵人自己沒寫戰敗事件、照勢力挑：指名的不在場就不抽它，在場就只抽它', () => {
    const g = game()
    expect(picked(g, { faction: 'hizakura', winners: ['en_patrol'] })).toEqual(['df_maid'])
    expect(picked(g, { faction: 'hizakura', winners: ['en_patrol', 'en_seat'] })).toEqual(['df_seat'])
  })

  it('席次的家臣錄指名席次與用席次當底、戰敗寫 tuning 的具名敵人（要重建包）', () => {
    const seat = FORMAL.content.defeat_event!.find((e) => e.id === 'df_tuning_seat')!
    const want = FORMAL.content.enemy!.filter((e) => e.defeat === 'tuning' && (e.id === 'en_hz_hk_seat' || e.base === 'en_hz_hk_seat')).map((e) => e.id)
    expect(want.length).toBeGreaterThan(1)
    expect([...(seat.foes ?? [])].sort()).toEqual([...want].sort())
  })
})
