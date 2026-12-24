// 0lc-C：r42 重驗的戰鬥與迷宮館錯誤（dev/work/0lc-c.md）。
//   1 構裝槽的快駭程式等級：照「主控的樹階對照的等級」與「甲板的等級」取低的，再取程式有的最高一級（和 features/hack 的 gradeFor、runLevel 同一個算法）。
//   2 敏感度說明：深檔要的條件之外，沉溺高（迷醉）上限再多一檔，寫進說明。
//   4 敵人構裝的紀錄不露 c1：破損、修好、帶著重創都用名字，沒有名字用種類名。
//   5 迷宮館報名：這一組不發甲板時，租用的甲板照實寫。
//   （3 過礁中拔線：在 M6-wreck.whitebox.test.ts）
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { BattleUnit } from '../../src'
import { BattleRun, clone } from '../../src'
import { RULES_PACK } from '../../data'
import { Game } from '../../src'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import { deckRules } from '../../src/features/deck/model'
import { deckView } from '../../src/features/deck'
import { describePiece, hackLevelOf } from '../../src/features/deck/state'
import { bridgeParamEffect } from '../../src/features/lewd'
import { enter, mazeFeature } from '../../src/features/maze'
import { breakOne, fixOne } from '../../src/features/netcombat/jam'
import { constructNameOf } from '../../src/features/netcombat/model'
import { deckFeature } from '../../src/features/deck'
import { enemiesFeature } from '../../src/features/enemies'
import { netrunFeature } from '../../src/features/netrun'
import { TEST_NET_COMBAT, makeActor, makeGame, makeNetBattleGame, netWeapon } from '../../src/testkit'

vi.setConfig({ testTimeout: 60_000 })
type Rec = Record<string, any>

// ---- 1 快駭程式在構裝槽的等級 ----
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function formalGame(): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({
    seed: 7,
    setup: (st, k) => {
      const lim = creationLimits(k, st)
      const arr = [...lim.attrArray].sort((a, b) => b - a)
      const attrPick: Rec = {}
      ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
      const attrBonus: Rec = {}
      let free = lim.attrFree
      for (let i = 0; free > 0 && i < 60; i++) {
        const a = ATTRS[i % ATTRS.length]!
        if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
        attrBonus[a] = (attrBonus[a] ?? 0) + 1
        free--
      }
      const o = FORMAL.content.origin!.find((x) => x.id === 'hive')!
      const favor = o.favor?.choose_one?.[0]
      return buildCreationReport(k, st, { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [], ...(o.suggested?.gear ? { gear: o.suggested.gear } : {}), ...(o.suggested?.bridge ? { bridge: o.suggested.bridge } : {}) } as never)
    },
  })
  return g
}

describe('0lc-C 1 構裝槽的快駭程式等級：主控的樹階與甲板取低的', () => {
  const g = formalGame()
  const rules = deckRules(g.k)
  const at = (id: string, deck: number, hack?: number) => describePiece(g.k, id, deck, rules, hack)!
  it('4287 甲板 IV 級、主控只到 I 階：標記、迴圈攝影機寫 I 級、白噪（最低 II）寫 II 級；不是 4、3、4', () => {
    expect(at('cs_mark', 4, 1).grade).toBe(1)
    expect(at('cs_loop_camera', 4, 1).grade).toBe(1)
    expect(at('cs_white_noise', 4, 1).grade).toBe(2)
    expect(at('cs_mark', 4, 1).runsAt).toBe(1)
  })
  it('4287 兩邊取低的：主控 III 階、甲板 II 級寫 II；主控 IV 階、甲板 IV 級寫程式有的最高級；沒給主控階（沒有人定義）只看甲板', () => {
    expect(at('cs_mark', 2, 3).grade).toBe(2)
    expect(at('cs_mark', 4, 4).grade).toBe(4)
    expect(at('cs_loop_camera', 4, 4).grade).toBe(3)
    expect(at('cs_mark', 4).grade).toBe(4)
  })
  it('4287 衍生數值 master_tier 對照等級：0 當 I、1→I、3→III、5→IV；不是角色與沒有這個數值時不限制', () => {
    const k = g.k
    const orig = k.stats.stat.bind(k.stats)
    const set = (v: number): void => { (k.stats as any).stat = (s: any, a: any, id: string) => (id === 'master_tier' ? v : orig(s, a, id)) }
    try {
      for (const [tier, want] of [[0, 1], [1, 1], [3, 3], [5, 4]] as const) { set(tier); expect(hackLevelOf(k, g.state, 'pc')).toBe(want) }
    } finally { (k.stats as any).stat = orig }
    expect(hackLevelOf(k, g.state, 'nobody')).toBeUndefined()
  })
  it('4287 構裝槽（deckView.equipped）與候選照主控的樹階：新角色（主控沒開）裝的快駭程式寫 I 級', () => {
    // 甲板給 IV 級（衍生數值加上去），主控是 0 階
    g.k.stats.addStatProvider('deck_grade', '0lc-c', () => [{ label: '測試', value: 3, source: 'test' }])
    g.state.inventory.push({ id: 'cs_mark', qty: 1 }, { id: 'cs_loop_camera', qty: 1 })
    ;(g.state.actors.pc!.ext.deck as Rec).slots = ['cs_mark']
    const v = deckView(g.k, g.state, 'pc')
    expect(v.deck.grade).toBeGreaterThanOrEqual(4)
    expect(v.equipped.find((e) => e.piece.id === 'cs_mark')!.piece.grade).toBe(1)
    expect(v.candidates.find((c) => c.item === 'cs_loop_camera')!.piece.grade).toBe(1)
  })
})

// ---- 2 敏感度說明 ----
describe('0lc-C 2 敏感度的說明寫出沉溺高再多一檔', () => {
  it('4288 橋的敏感度說明：深檔要 40、全檔要 70，沉溺 60 以上上限再多一檔（數字讀同步規則表）', () => {
    const g = formalGame()
    const text = bridgeParamEffect(g.k, 'sensitivity')
    expect(text).toContain('深檔要 40')
    expect(text).toContain('全檔要 70')
    expect(text).toMatch(/沉溺 60 以上上限再多一檔/)
  })
})

// ---- 4 敵人構裝的名字 ----
describe('0lc-C 4 敵人構裝的紀錄不露 c1', () => {
  const run0 = () => {
    const g = makeNetBattleGame().game
    const run = new BattleRun(g.k, g.state, clone(g.state.battle!))
    const foe = Object.values(run.battle.units).find((u) => u.side === 'foe')! as BattleUnit
    // 敵人自帶的構裝：id 只是 c1，內容裡沒有這個構裝
    foe.ext.deck = { constructs: [{ id: 'c1', class: 'weapon', grade: 3 }] }
    // 第二件：敵人的最後一件攻擊構裝不壞（fix-v015 Q4），要有別的才壞得了 c1
    foe.weapons = [{ ...foe.weapons[0]!, id: 'c1', name: '鎖橋針' }, { ...foe.weapons[0]!, id: 'c2', name: '備用' }]
    foe.wield = 0
    return { g, run, foe }
  }
  it('4290 破損：用單位手上武器構裝的名字（鎖橋針），不寫 c1；修好也一樣', () => {
    const { run, foe } = run0()
    expect(breakOne(run, foe, undefined, 'c1')).toBe('c1')
    expect(run.beats.at(-1)!.text).toContain('鎖橋針')
    expect(run.beats.at(-1)!.text).not.toMatch(/c1/)
    expect(fixOne(run, foe, 'c1')).toBe('c1')
    expect(run.beats.at(-1)!.text).toContain('鎖橋針')
    expect(run.beats.at(-1)!.text).not.toMatch(/c1/)
  })
  it('4290 武器沒有名字可用時用種類名（手槍），再沒有寫「武器」；內容有的構裝照內容的名字', () => {
    const { g, foe } = run0()
    foe.weapons = []
    const k = g.k
    const cls = foe.ext.deck as Rec
    cls.constructs = [{ id: 'c1', class: 'pistol', grade: 3 }]
    const name = constructNameOf(k, foe, 'c1')
    expect(name).not.toBe('c1')
    expect(name.length).toBeGreaterThan(0)
    cls.constructs = [{ id: 'c1', class: 'nonexistent_class', grade: 3 }]
    expect(constructNameOf(k, foe, 'c1')).toBe('武器')
    const real = k.content.list<Rec & { id: string }>('construct')[0]
    if (real) expect(constructNameOf(k, foe, real.id)).toBe(real.name)
  })
})

// ---- 5 迷宮館報名寫租用甲板 ----
describe('0lc-C 5 迷宮館報名的甲板句', () => {
  const pack = {
    id: 'lcc_maze',
    content: {
      skill: ['firearms', 'brawl', 'composure', 'interface', 'sync', 'stealth', 'streetwise', 'athletics'].map((id) => ({ id, name: id, desc: id, attr: 'body' })),
      weapon_class: [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }],
      battle_status: (['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: s, desc: s, until: 'own_turn_end', turns: 1, kind: 'debuff' })),
      faction: [{ id: 'maze', name: '迷宮館', short: '館', class: 'corp' }],
      enemy: ['minion', 'elite', 'boss'].map((rank, i) => ({ id: `mz${i}`, name: `敵${i}`, desc: 'x', faction: 'maze', rank, grades: [1, 5], kind: 'program', position: { prefer: [2, 3], cover_use: 0.5 }, ai: { prefer: 'overloaded', focus: 1, flee_below: 0 } })),
      deck: [{ id: 'dk_own', name: 'dk_own', desc: 'x', grade: 2, slots: 3, firewall: 10, legal: 'free' }, { id: 'dk_rent', name: 'dk_rent', desc: 'x', grade: 1, slots: 2, firewall: 10, legal: 'free' }],
      construct: [{ id: 'cs_kit', class: 'weapon', name: '比賽版', grade: 1, legal: 'free', type: 'neural', ram: 1, archetype: 'pistol' }],
      item: [{ id: 'it_x', name: 'x', desc: 'x', category: 'misc', grade: 1, size: 0, legal: 'free' }],
      maze_table: [{ id: 'chest', kind: 'chest', rows: [{ weight: 1, name: 'c', chips: [3, 8] }] }, { id: 'prize', kind: 'prize', rows: [{ weight: 1, name: 'p', chips: 30 }] }],
      maze_rule: [{ id: 'default', brackets: { rookie: { deck: 'dk_rent', kit: ['cs_kit'] }, open: { kit: ['cs_kit'] } }, mimic: 0, chest_table: 'chest', prize_table: 'prize' }],
    },
  }
  const start = (rentalFor: string[]) => {
    const ext = (rent: boolean) => ({ deck: { uid: 'D1', slots: [], scripts: [], ...(rent ? { rental: { deck: 'dk_rent' } } : {}) } })
    const actors = [makeActor({ id: 'c1', name: '同伴', role: 'companion', ext: ext(rentalFor.includes('c1')) })]
    const g = makeGame({
      seed: 5, features: [enemiesFeature, deckFeature, netrunFeature, TEST_NET_COMBAT, mazeFeature], content: [pack as never],
      pc: { attrs: { intellect: 14, body: 12, resolve: 14, reflex: 14 }, skills: { interface: 3 }, ext: ext(rentalFor.includes('pc')) } as never, actors,
      patch: { money: { cred: 0, cash: 2000 }, inventory: [{ id: 'dk_own', qty: 1, data: { uid: 'D1' } }] } as never,
    }).game
    g.k.battle.loadout('lcc', (_s, _a, mode) => (mode === 'net' ? { weapons: [netWeapon(40, 14)] } : undefined))
    return g
  }
  const lineOf = (rentalFor: string[]): string => {
    const g = start(rentalFor)
    const reports = g.commit(enter(g.k, g.state, 'open', { seed: 3 }))
    return JSON.stringify(reports.map((r) => r.outcome.summary))
  }
  it('4291 沒有租的：寫「用自己的甲板」', () => {
    expect(lineOf([])).toContain('用自己的甲板。')
  })
  it('4291 全隊用的是潛入時租的甲板：寫「用潛入時租的甲板」，不寫自己的', () => {
    const t = lineOf(['pc', 'c1'])
    expect(t).toContain('用潛入時租的甲板。')
    expect(t).not.toContain('用自己的甲板')
  })
  it('4291 只有一部分人租：點名租的人，其他人用自己的', () => {
    const t = lineOf(['pc'])
    expect(t).toMatch(/用潛入時租的甲板，其他人用自己的甲板。/)
  })
})
