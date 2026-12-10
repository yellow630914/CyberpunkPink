// 0ds（dev/work/0ds-whalefall-arrive.md；dev/adr/0100；待修 0ds，測試 session 0cr 重驗）：鯨落（b_reef_whalefall）只有自己的甲板進得去，
// 所有進網內街區的路都經過同一個守門：world 的 arrive（出口、付錢過、硬闖、畫面與測試直接呼叫）與效果 move 都問掛點 world.enter_block。不變式 2924。
//   1. world.arrive 從現實的街直接進網內的區：擋下（沒有潛入就沒有身體、沒有甲板可以驗），位置不變。
//   2. 站在網內的區裡（網內的街區之間的出口）進有 net_site 指著的街區：照 need 驗現在的甲板（deck：只有自己的；rental：租的也行；any：訪客也行）。
//   3. 潛入的去處（dive.go → move，net: true）照樣驗：租來的甲板到不了鯨落、自己的甲板去得了；其他內建、AI、玩家的 move 照舊進不了網內。
//   4. 現實的街區照舊（arrive、move 都不受影響）。
// 讀正式包（資料有鯨落與 ns_reef_whalefall）；另外加一個測試自帶的網內的區 ds_sea2，兩塊網內的街區（金庫 b_ds_vault 要 deck、b_ds_lobby 訪客也行）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { ActionBlocked, Game, clone, effectCtx } from '../../src'
import type { Change, ContentPack, Report, ReportDraft } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { diveChange, go as diveGo, goBlock } from '../../src/features/dive'
import type { DeckSource } from '../../src/features/dive'
import { arrive, arriveReason } from '../../src/features/world'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })

const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content

const WHALEFALL = 'b_reef_whalefall'
const SITE = 'ns_reef_whalefall'

// 測試自帶：另一個網內的區，兩塊街區用鯨落的地圖（E1 站得上去）；不寫出口（出口要成對，鯨落沒有通回來的；直接呼叫 arrive 驗）
const MAP = `map_${WHALEFALL}`
const EXTRA = {
  id: 'ds_extra',
  content: {
    district: [{ id: 'ds_sea2', name: '測試的網內', net: true, grade: 3, blocks: ['b_ds_vault', 'b_ds_lobby'] }],
    block: [
      { id: 'b_ds_vault', district: 'ds_sea2', name: '金庫', kind: 'block', map: MAP },
      { id: 'b_ds_lobby', district: 'ds_sea2', name: '大廳', kind: 'block', map: MAP },
    ],
    net_site: [
      { id: 'ns_ds_vault', name: '金庫', kind: 'block', need: 'deck', block: 'b_ds_vault', marker: 'E1' },
      { id: 'ns_ds_lobby', name: '大廳', kind: 'block', need: 'any', block: 'b_ds_lobby', marker: 'E1' },
    ],
  },
} as unknown as ContentPack

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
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
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

function packGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }, EXTRA] as never, strict: false, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
  return g
}

const sys = (g: Game, changes: Change[]): Report[] =>
  g.commit({ kind: 'system', action: 'test.setup', location: clone(g.state.location), party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試用的提交。' } } satisfies ReportDraft)

const blocked = (fn: () => unknown): string => {
  try { fn() } catch (e) {
    if (e instanceof ActionBlocked) return e.message
    throw e
  }
  return ''
}

describe('0ds 1：world.arrive 從現實的街直接進網內的區', () => {
  let g: Game
  beforeAll(() => { g = packGame(11) })

  it('資料：鯨落在網內的區、ns_reef_whalefall 要自己的甲板', () => {
    expect(g.k.content.get<Rec>('block', WHALEFALL)!.district).toBe('inner_sea')
    expect(g.k.content.get<Rec>('net_site', SITE)).toMatchObject({ kind: 'block', need: 'deck', block: WHALEFALL })
  })

  it('arrive(鯨落) 擲出 ActionBlocked「在內海裡，要從潛入的去處進去」，位置與狀態不變', () => {
    const before = JSON.stringify(g.state.location)
    expect(blocked(() => arrive(g.k, g.state, WHALEFALL))).toMatch(/鯨落在內海裡，要從潛入的去處進去/)
    expect(blocked(() => arrive(g.k, g.state, WHALEFALL, 'E1'))).toMatch(/在內海裡/)
    expect(JSON.stringify(g.state.location)).toBe(before)
    expect(arriveReason(g.k, g.state, WHALEFALL)).toMatch(/在內海裡/)
  })

  it('另一塊網內的街區（測試自帶的大廳，need: any）也一樣：沒潛入、沒站在網內，進不去', () => {
    expect(blocked(() => arrive(g.k, g.state, 'b_ds_lobby'))).toMatch(/大廳在內海裡/)
    expect(blocked(() => arrive(g.k, g.state, 'b_ds_vault'))).toMatch(/金庫在內海裡/)
  })

  it('現實的街區照舊：arrive 進得去', () => {
    const real = (C.district!.find((d) => d.net !== true)!.blocks as string[])[0]!
    expect(arriveReason(g.k, g.state, real)).toBeNull()
    g.commit(arrive(g.k, g.state, real))
    expect(g.state.location.block).toBe(real)
  })
})

describe('0ds 2、3：站在網內、潛入的甲板決定進不進得去', () => {
  let g: Game
  beforeAll(() => { g = packGame(12) })
  const setup = (changes: Change[]): void => g.k.changes.applyAll(g.state, changes)
  const dive = (deck: DeckSource): void => {
    setup([diveChange({ since: 0, body: { location: clone(g.state.location) }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck })])
  }
  const standAt = (district: string, block: string): void => setup([{ op: 'location', to: { district, block } } as Change])

  it('站在網內的大廳，用租來的甲板：從網內走去鯨落被擋（只有自己的甲板），原因是完整的句子；訪客也一樣', () => {
    const realLoc = clone(g.state.location)
    standAt('ds_sea2', 'b_ds_lobby')
    dive('rental')
    expect(arriveReason(g.k, g.state, WHALEFALL)).toBe('這裡只有自己的甲板進得去：租來的甲板不行。')
    expect(blocked(() => arrive(g.k, g.state, WHALEFALL, 'E1'))).toBe('這裡只有自己的甲板進得去：租來的甲板不行。')
    expect(blocked(() => arrive(g.k, g.state, 'b_ds_vault'))).toMatch(/租來的甲板不行/)
    // 訪客
    setup([diveChange({ since: 0, body: { location: realLoc }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck: 'none' })])
    expect(blocked(() => arrive(g.k, g.state, WHALEFALL))).toMatch(/你是訪客，沒有甲板/)
    // need: any 的大廳訪客進得去
    expect(arriveReason(g.k, g.state, 'b_ds_lobby')).toBeNull()
  })

  it('站在網內，用自己的甲板：走得進鯨落與金庫，站到 E1', () => {
    dive('own')
    expect(arriveReason(g.k, g.state, WHALEFALL)).toBeNull()
    g.commit(arrive(g.k, g.state, WHALEFALL, 'E1'))
    expect(g.state.location).toMatchObject({ district: 'inner_sea', block: WHALEFALL })
  })

  it('潛入的去處照樣驗：租來的甲板去不了、自己的甲板去得了（走 move 的 net: true）', () => {
    standAt(g.k.content.get<Rec>('block', g.state.location.block!)!.district as string, g.state.location.block!)
    const loc = clone(g.state.location)
    setup([diveChange({ since: 0, body: { location: loc }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck: 'rental' })])
    expect(goBlock(g.k, g.state, SITE)).toMatch(/租來的甲板不行/)
    expect(() => diveGo(g.k, g.state, SITE)).toThrow(/租來的甲板不行/)
    // 繞過 dive.go 的檢查直接寫 net: true 的 move：move 自己也驗進入的條件
    const res = g.k.effects.resolve([{ kind: 'move', block: WHALEFALL, at: 'E1', net: true }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(res.errors.join()).toMatch(/租來的甲板不行/)
    setup([diveChange({ since: 0, body: { location: loc }, access: { type: 'pod_shop', safe: 1, name: '潛艙店' }, deck: 'own' })])
    expect(goBlock(g.k, g.state, SITE)).toBeNull()
    expect(g.k.effects.resolve([{ kind: 'move', block: WHALEFALL, at: 'E1', net: true }], effectCtx(g.k, g.state, { source: 'builtin' })).errors).toEqual([])
  })

  it('AI、玩家、沒寫 net 的內建 move 照舊進不了鯨落（0cr）', () => {
    for (const source of ['ai', 'player', 'builtin'] as const) {
      expect(g.k.effects.resolve([{ kind: 'move', block: WHALEFALL, at: 'E1' }], effectCtx(g.k, g.state, { source })).errors.join(), source).toMatch(/在內海裡/)
    }
  })
})
