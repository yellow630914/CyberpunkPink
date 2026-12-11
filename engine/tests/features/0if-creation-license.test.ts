// 驗收測試：dev/work/0if-batch6-rework.md 項 4d（cpp-feature）。建角裝的帶授權鎖義體（緋櫻義臂之類）和店裡買的一樣掛上授權鎖，每週帳單收授權費（0ie）。
// 規格：CYBERWARE 第 5 節（授權鎖）；DOWNTIME 5.1 節（帳單項目 2 義體的授權費）。
// 內容一律用測試自帶的最小假資料：一條帶 license_lock 的義臂（成品價 1,200 → 每週 36）、一條沒有授權鎖的義臂。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Game } from '../../src'
import { billsFeature, billPreview } from '../../src/features/bills'
import { characterFeature } from '../../src/features/character'
import type { CreationDraft } from '../../src/features/creation'
import { buildCreationReport, creationFeature } from '../../src/features/creation'
import { cyberOf, cyberwareFeature } from '../../src/features/cyberware'
import { gearFeature } from '../../src/features/gear'
import { lewdFeature } from '../../src/features/lewd'
import { abilitiesFeature } from '../../src/features/abilities'
import { makeGame } from '../../src/testkit'
import { MINI_PACK } from '../helpers/miniContent'

type Rec = Record<string, any>

const part = (id: string, type: string, over: Rec = {}): Rec => ({
  id, name: id, type, material: 'mech', brand: 'hz', grade: 1, price: 100, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new', ...over,
})
const bp = (id: string, over: Rec = {}): Rec => ({ id, kind: 'cyberware', name: id, desc: '一件義體。', brand: 'hz', grade: 1, legal: 'register', price: 900, require: [], optional: [], ...over })

const PACK: ContentPack = {
  id: 'creation_license_test',
  content: {
    faction: [{ id: 'hz', name: '緋櫻重工', short: '緋櫻', class: 'corp' }],
    origin: [{ id: 'corp', name: '企業', line: '企業的孩子', skill_bonus: { streetwise: 1 }, status: 'citizen', home: '企業宿舍', favor: { choose_one: ['hz'], value: 25 }, perk: 'origin_hive', roster: ['npc_ray'] }],
    part: [
      part('pt_arm_lock', 'actuator', { price: 1000, traits: ['license_lock'] }),
      part('pt_arm_plain', 'actuator', { price: 600 }),
    ],
    blueprint: [
      bp('bp_arm_lock', { name: '緋櫻義臂', slot: 'arm', invasiveness: 'invasive', sink_cost: 6, needs_bridge: false, creation_points: 4, require: [{ type: 'actuator' }], stock: { actuator: 'pt_arm_lock' } }),
      bp('bp_arm_plain', { name: '普通義臂', slot: 'arm', invasiveness: 'invasive', sink_cost: 6, needs_bridge: false, creation_points: 4, require: [{ type: 'actuator' }], stock: { actuator: 'pt_arm_plain' } }),
    ],
  },
} as unknown as ContentPack

const ALL: Feature[] = [characterFeature, lewdFeature, abilitiesFeature, gearFeature, cyberwareFeature, creationFeature, billsFeature]
const setup = (): Game => makeGame({ scenario: 'beforeCreation', features: ALL, content: [MINI_PACK, PACK], seed: 11 }).game
const draft = (over: Partial<CreationDraft> = {}): CreationDraft => ({
  name: '露', gender: 'female', age: 22,
  origin: 'corp', originChoice: { favor: 'hz' },
  attrPick: { reflex: 15, charm: 14, intellect: 13, body: 12, resolve: 10, tech: 8 },
  attrBonus: { tech: -4, reflex: 3, resolve: 3 },
  skills: { streetwise: 3, negotiate: 3, perform: 2, stealth: 2 },
  perks: ['smooth_talker', 'tough'],
  ...over,
})
const create = (g: Game, d: CreationDraft) => g.commit(buildCreationReport(g.k, g.state, d))
const dueLines = (g: Game) => billPreview(g.k, g.state).lines.filter((l) => l.kind === 'due')

describe('建角裝的帶授權鎖義體掛鎖、每週收授權費（0if 項 4d）', () => {
  it('建角選緋櫻義臂：裝在身上的那一件帶 lock { subscription, holder: hz, owed: 0 }', () => {
    const g = setup()
    create(g, draft({ bridge: null, cyber: [{ blueprint: 'bp_arm_lock', side: 'r' }], abilities: [] }))
    const pieces = cyberOf(g.state, 'pc')
    expect(pieces.map((p) => p.bp)).toEqual(['bp_arm_lock'])
    expect((pieces[0] as Rec).lock).toEqual({ kind: 'subscription', holder: 'hz', owed: 0 })
  })

  it('每週帳單有一行授權費（項目 2、成品價 1,200 × 3% = 36）', () => {
    const g = setup()
    create(g, draft({ bridge: null, cyber: [{ blueprint: 'bp_arm_lock', side: 'r' }], abilities: [] }))
    const uid = cyberOf(g.state, 'pc')[0]!.uid
    expect(dueLines(g).map((l) => [l.id, l.order, l.amount])).toEqual([[`cyber_sub.${uid}`, 2, 36]])
  })

  it('沒有授權鎖的義臂：不掛鎖、帳單沒有授權費', () => {
    const g = setup()
    create(g, draft({ bridge: null, cyber: [{ blueprint: 'bp_arm_plain', side: 'r' }], abilities: [] }))
    expect((cyberOf(g.state, 'pc')[0] as Rec).lock).toBeUndefined()
    expect(dueLines(g)).toEqual([])
  })
})
