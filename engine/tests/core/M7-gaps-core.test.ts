// M7-gaps-core（dev/work/M7-gaps-core.md）：補給 M7-gaps-feature 與 M7-vehicles 用的四個核心欄位。
// 1. GridUse.auto：站上就自動做（核心只存、只傳）。
// 2. BattleHull.parts：部位的名稱與說明（掛上的功能寫、核心只存；戰鬥的瞄準讀它填 hint.desc）。
// 3. SaveRules.prOffset：輿論戰對手的公關點偏移（BALANCE 7.2、7.3；自訂 −3～+3）。
// 4. BattleCover.tag：誰立的這一格遮蔽（補位跟著走、打成或拆成暴露清掉）。
// 5. SheetDef.indoor／SpecialMapEntry.indoor 與 indoorHere：室內的圖（DECISIONS M7 第三批第 4 條：浮空車只有室外叫得進來；M7-vehicles 用）。
// 規格：dev/work/M7-gaps-core.md 第 1～4 項；dev/adr/0024 文末「實作補記：M7-gaps-core」。
// 跑法：npx vitest run tests/core/M7-gaps-core.test.ts
import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, ReportDraft, SheetDef, SpecialMapEntry } from '../../src'
import { indoorHere, isIndoor, sheetProblems, specialMapProblems } from '../../src'
import {
  CUSTOM_PR_OFFSET_RANGE, ChangeError, DEFAULT_RULES, DIFFICULTY_PR_OFFSET, GridRegistry, SAVE_VERSION, hullInitProblems, packSave, saveMeta, sanitizeRules, unpackSave, validateState,
} from '../../src'
import { Probe } from '../../src/core/state/probe'
import { makeBattleGame, makeGame, makeState, personOf, testHull } from '../../src/testkit'
import { arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>

const draft = (changes: Change[], action = 'test.rules'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } })

// =================================================================================================================================
// 第 1 項：GridUse.auto
// =================================================================================================================================

// 一塊街區：入口 E1 在 (0,1)，搜刮點 F1 在 (2,1)
const YARD: SheetDef = {
  id: 'yard', name: '測試院子', size: [7, 3],
  layout: ['#######', 'E.F...#', '#######'],
  cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }, { id: 'F1', at: [2, 1], mark: 'F', name: '箱子' }],
}
const MAP = { id: 'map_auto', kind: 'block', size: [7, 3], sheets: [YARD] } as unknown as SpecialMapEntry
const MAPS: ContentPack = { id: 'auto_maps', content: { special_map: [MAP] } as unknown as ContentPack['content'] }

const LOOT = { id: 'loot', name: '搜刮', block: null, auto: true }
const LOOK = { id: 'look', name: '看一眼', block: null }
const autoFeature: Feature = {
  id: 'test_auto',
  install(k) {
    k.grid.usesOf('test_auto', (ctx, m) => (ctx.map.id === 'map_auto' && m.mark === 'F' ? [LOOT, LOOK] : []))
    k.grid.peopleOn('test_auto', (ctx) => (ctx.map.id !== 'map_auto' ? [] : [
      { id: 'near', name: '近的人', at: [1, 1], uses: [{ id: 'talk', name: '交涉', block: null, auto: true }] },
      { id: 'far', name: '遠的人', at: [5, 1], uses: [{ id: 'talk', name: '交涉', block: null, auto: true }, { id: 'wave', name: '揮手', block: null, auto: false }] },
    ]))
  },
}

describe('M7-gaps-core 第 1 項：GridUse.auto（核心只存、只傳）', () => {
  it('usesOf 回的 auto 由 listUses 原樣傳出；沒寫的沒有這個鍵', () => {
    const reg = new GridRegistry(new Probe())
    reg.usesOf('t', () => [LOOT, LOOK])
    const uses = reg.listUses({} as never, { id: 'F1', mark: 'F', name: '箱子', at: [2, 1] } as never)
    expect(uses).toEqual([LOOT, LOOK])
    expect('auto' in uses[1]!).toBe(false)
  })

  it('畫面問這一格能做什麼（gridView.here.uses）拿得到 auto', () => {
    const { game } = makeGame({ content: [MAPS], features: [autoFeature] })
    game.enterMap('map_auto')
    expect(game.gridMove('east').status).toBe('applied')
    expect(game.gridMove('east').status).toBe('applied')
    expect(game.gridView()!.here.uses).toEqual([LOOT, LOOK])
  })

  it('站在格子上的人：uses 的 auto 照傳（在旁邊的原樣；不在旁邊的換了 block、auto 照留；auto: false 不寫出來）', () => {
    const { game } = makeGame({ content: [MAPS], features: [autoFeature] })
    game.enterMap('map_auto')
    expect(personOf(game, 'near')!.uses).toEqual([{ id: 'talk', name: '交涉', block: null, auto: true }])
    const far = personOf(game, 'far')!.uses!
    expect(far[0]).toEqual({ id: 'talk', name: '交涉', block: '要站到遠的人旁邊才行。', auto: true })
    expect(far[1]).toEqual({ id: 'wave', name: '揮手', block: '要站到遠的人旁邊才行。' })
  })
})

// =================================================================================================================================
// 第 2 項：BattleHull.parts
// =================================================================================================================================

const PARTS = [{ id: 'head', name: '頭部', desc: '感測器集中的地方。' }, { id: 'legs', name: '腿部', desc: '打壞了跑不動。' }]

describe('M7-gaps-core 第 2 項：BattleHull.parts（部位的名稱與說明，核心只存）', () => {
  it('mountHull 掛上之後讀得到 parts（原樣、深拷貝）；dropHull 拿下之後跟著機體一起不見', () => {
    const a = arena(duel([one()], [foe('elite')]))
    const t = a.foe(1)
    const run = a.run()
    const init = testHull(1, { parts: PARTS })
    const hull = run.mountHull(t, init)
    expect(hull.parts).toEqual(PARTS)
    expect(t.hull!.parts).toEqual(PARTS)
    expect(t.hull!.parts).not.toBe(init.parts)
    run.dropHull(t, 'manual')
    expect(t.hull).toBeUndefined()
  })

  it('格式檢查：parts 要是 { id, name, desc } 的陣列，id、name 非空，id 不重複；不寫照舊合格', () => {
    expect(hullInitProblems(testHull(1))).toEqual([])
    expect(hullInitProblems(testHull(1, { parts: PARTS }))).toEqual([])
    expect(hullInitProblems(testHull(1, { parts: [] }))).toEqual([])
    expect(hullInitProblems(testHull(1, { parts: 'head' as never })).join()).toMatch(/parts/)
    expect(hullInitProblems(testHull(1, { parts: [{ id: '', name: '頭', desc: '' }] })).join()).toMatch(/parts/)
    expect(hullInitProblems(testHull(1, { parts: [{ id: 'h', name: '頭' }] as never })).join()).toMatch(/parts/)
    expect(hullInitProblems(testHull(1, { parts: [PARTS[0]!, PARTS[0]!] })).join()).toMatch(/不能重複/)
  })

  it('舊的快照（機體沒有 parts）讀得進來；有 parts 的存讀之後一樣', () => {
    const { game } = makeBattleGame({ battle: 'hull_duel', seed: 5 })
    const pilot = game.battle!.units.f1!
    expect(pilot.hull).toBeDefined()
    expect(pilot.hull!.parts).toBeUndefined()
    expect(validateState(game.state)).toEqual([])
    pilot.hull!.parts = structuredClone(PARTS)
    expect(validateState(game.state)).toEqual([])
    const back = unpackSave(packSave(game.state, saveMeta(game.state, 'manual', '2026-12-04T00:00:00Z')))
    expect(back.ok && (back.file.state.battle as Rec).units.f1.hull.parts).toEqual(PARTS)
    ;(pilot.hull as Rec).parts = [{ id: 'x' }]
    expect(validateState(game.state).join()).toMatch(/parts/)
  })
})

// =================================================================================================================================
// 第 3 項：SaveRules.prOffset
// =================================================================================================================================

describe('M7-gaps-core 第 3 項：SaveRules.prOffset（BALANCE 7.2、7.3）', () => {
  it('預設的五個難度：故事 −1、簡單 −1、普通 0、困難 +1、傳奇 +2；寫了別的值也照難度', () => {
    expect(DIFFICULTY_PR_OFFSET).toEqual({ story: -1, easy: -1, normal: 0, hard: 1, legend: 2 })
    for (const [difficulty, v] of Object.entries(DIFFICULTY_PR_OFFSET)) {
      expect(sanitizeRules({ difficulty }).prOffset, difficulty).toBe(v)
      expect(sanitizeRules({ difficulty, prOffset: 3 }).prOffset, difficulty).toBe(v)
    }
    expect(DEFAULT_RULES.prOffset).toBe(0)
    expect(sanitizeRules(undefined).prOffset).toBe(0)
  })

  it('自訂難度：9、−9、2.6、"x" 各夾成 3、−3、3、0（範圍 −3～+3、取整數）', () => {
    expect(CUSTOM_PR_OFFSET_RANGE).toEqual([-3, 3])
    const r = (prOffset: unknown) => sanitizeRules({ difficulty: 'custom', prOffset }).prOffset
    expect([9, -9, 2.6, 'x'].map(r)).toEqual([3, -3, 3, 0])
    expect(r(-2)).toBe(-2)
    expect(r(undefined)).toBe(0)
  })

  it('rules 變更：自訂難度收得到 prOffset；預設難度改 prOffset 不收（照難度，值不一樣＝超出範圍）', () => {
    const { game } = makeGame()
    game.commit(draft([{ op: 'rules', patch: { difficulty: 'custom', prOffset: -2 } } as Change]))
    expect(game.state.rules).toMatchObject({ difficulty: 'custom', prOffset: -2 })
    game.commit(draft([{ op: 'rules', patch: { difficulty: 'hard' } } as Change]))
    expect(game.state.rules.prOffset).toBe(1)
    const before = JSON.stringify(game.state)
    expect(() => game.commit(draft([{ op: 'rules', patch: { prOffset: 3 } } as Change]))).toThrow(ChangeError)
    expect(JSON.stringify(game.state)).toBe(before)
  })

  it('甲二之前格式的存檔（rules 沒有 prOffset）讀進來會補上，不另寫遷移', () => {
    const old = (difficulty: string, version?: number): string => {
      const s = makeState()
      s.rules = sanitizeRules({ ...s.rules, difficulty })
      const file = JSON.parse(packSave(s, saveMeta(s, 'manual', '2026-12-04T00:00:00Z'))) as Rec
      delete file.state.rules.prOffset
      if (version !== undefined) {
        file.version = version
        file.state.version = version
      }
      return JSON.stringify(file)
    }
    for (const [difficulty, v] of [['normal', 0], ['legend', 2], ['custom', 0]] as const) {
      const r = unpackSave(old(difficulty))
      expect(r.ok, difficulty).toBe(true)
      expect(r.ok && r.file.state.rules.prOffset, difficulty).toBe(v)
      expect(r.ok && validateState(r.file.state)).toEqual([])
    }
    // 更舊的（第 4 版）走遷移鏈，最後一樣補上
    const v4 = unpackSave(old('hard', 4))
    expect(v4).toMatchObject({ ok: true, fromVersion: 4, file: { version: SAVE_VERSION } })
    expect(v4.ok && v4.file.state.rules.prOffset).toBe(1)
  })
})

// =================================================================================================================================
// 第 4 項：BattleCover.tag
// =================================================================================================================================

/** 我方兩人、敵方兩人（一人退出不會結束戰鬥）；我方第 2 格是半掩體，其餘暴露。 */
const coverArena = () => arena({ ...duel([one(), one({}, 2)], [foe(), foe()], { ally: [0, 1, 0, 0], foe: [0, 0, 0, 0] }) })

describe('M7-gaps-core 第 4 項：BattleCover.tag（誰立的這一格遮蔽）', () => {
  it('raiseCover 帶 tag 寫得上；沒帶時保留原本的；升完還是暴露的不寫', () => {
    const a = coverArena()
    const run = a.run()
    const c = () => a.battle.cover.ally
    run.raiseCover('ally', 1, 1, undefined, 'vehicle:a1')
    expect(c()[0]).toMatchObject({ level: 1, tag: 'vehicle:a1' })
    // 工兵再補一格：車還是那台車
    run.raiseCover('ally', 1, 1)
    expect(c()[0]).toMatchObject({ level: 2, tag: 'vehicle:a1' })
    // 換一個記號：寫新的
    run.raiseCover('ally', 1, 0, undefined, 'wall:x')
    expect(c()[0]!.tag).toBe('wall:x')
    // 暴露的格子沒有記號
    run.raiseCover('ally', 3, 0, undefined, 'vehicle:a1')
    expect(c()[2]).toEqual({ level: 0, hp: 0 })
    // 空字串當沒帶
    run.raiseCover('ally', 2, 0, undefined, '')
    expect('tag' in c()[1]!).toBe(false)
  })

  it('被打成暴露（hurtCover）的那一刻清掉；只降一級的保留', () => {
    const a = coverArena()
    const run = a.run()
    run.raiseCover('ally', 2, 1, undefined, 'vehicle:a2')
    const c = a.battle.cover.ally[1]!
    expect(c.level).toBe(2)
    run.hurtCover('ally', 2, c.hp)
    expect(a.battle.cover.ally[1]).toMatchObject({ level: 1, tag: 'vehicle:a2' })
    run.hurtCover('ally', 2, 9999)
    expect(a.battle.cover.ally[1]!.level).toBe(0)
    expect('tag' in a.battle.cover.ally[1]!).toBe(false)
    // 打爛之後在同一格另外立起來的不算那台車
    run.raiseCover('ally', 2, 1)
    expect('tag' in a.battle.cover.ally[1]!).toBe(false)
  })

  it('被拆成暴露（lowerCover）清掉；只拆一級的保留', () => {
    const a = coverArena()
    const run = a.run()
    run.raiseCover('ally', 2, 1, undefined, 'vehicle:a2')
    run.lowerCover('ally', 2, 1)
    expect(a.battle.cover.ally[1]).toMatchObject({ level: 1, tag: 'vehicle:a2' })
    run.lowerCover('ally', 2, 1)
    expect(a.battle.cover.ally[1]).toEqual({ level: 0, hp: 0 })
  })

  it('前面空出來補位之後，tag 跟著那一格的遮蔽往前；最後面補上的暴露格沒有 tag', () => {
    const a = coverArena()
    const run = a.run()
    run.raiseCover('ally', 2, 1, undefined, 'vehicle:a2')
    expect(run.setOut(a.ally(1), 'fled')).toBe(true)
    expect(a.ally(2).slot).toBe(1)
    expect(a.battle.cover.ally[0]).toMatchObject({ level: 2, tag: 'vehicle:a2' })
    expect(a.battle.cover.ally.slice(1).some((c) => 'tag' in c)).toBe(false)
    expect(a.battle.cover.ally[3]).toEqual({ level: 0, hp: 0 })
  })

  it('舊的快照（遮蔽沒有 tag）讀得進來；tag 要是非空字串', () => {
    const { game } = makeBattleGame({ battle: 'hull_duel', seed: 5 })
    expect(game.battle!.cover.ally.some((c) => 'tag' in c)).toBe(false)
    expect(validateState(game.state)).toEqual([])
    game.battle!.cover.ally[0]!.level = 1
    game.battle!.cover.ally[0]!.hp = 10
    game.battle!.cover.ally[0]!.tag = 'vehicle:a1'
    expect(validateState(game.state)).toEqual([])
    const back = unpackSave(packSave(game.state, saveMeta(game.state, 'manual', '2026-12-04T00:00:00Z')))
    expect(back.ok && (back.file.state.battle as Rec).cover.ally[0].tag).toBe('vehicle:a1')
    ;(game.battle!.cover.ally[0] as Rec).tag = ''
    expect(validateState(game.state).join()).toMatch(/tag/)
    ;(game.battle!.cover.ally[0] as Rec).tag = 3
    expect(validateState(game.state).join()).toMatch(/tag/)
  })
})

// =================================================================================================================================
// 第 5 項：室內的圖（indoor）
// =================================================================================================================================

describe('M7-gaps-core 第 5 項：SheetDef.indoor／SpecialMapEntry.indoor 與 indoorHere（預設室外）', () => {
  const withIndoor = (map: Rec, sheet: Rec = {}): ContentPack => ({
    id: 'indoor_maps', content: { special_map: [{ ...MAP, ...map, sheets: [{ ...YARD, ...sheet }] }] } as unknown as ContentPack['content'],
  })

  it('isIndoor：圖寫了布林用圖的；否則看地圖定義；都沒寫或寫壞是室外', () => {
    expect(isIndoor(undefined, undefined)).toBe(false)
    expect(isIndoor({}, {})).toBe(false)
    expect(isIndoor({ indoor: true }, {})).toBe(true)
    expect(isIndoor({ indoor: true }, { indoor: false })).toBe(false)
    expect(isIndoor({}, { indoor: true })).toBe(true)
    expect(isIndoor({ indoor: 'yes' } as never, { indoor: 1 } as never)).toBe(false)
  })

  it('indoorHere：不在任何圖上是室外；站在室內的圖上是 true；同一份地圖裡圖自己寫 false 的那一張是室外', () => {
    const out = makeGame({ content: [MAPS], features: [autoFeature] }).game
    expect(indoorHere(out.k, out.state)).toBe(false)
    out.enterMap('map_auto')
    expect(indoorHere(out.k, out.state)).toBe(false)
    const inMap = makeGame({ content: [withIndoor({ indoor: true })] }).game
    inMap.enterMap('map_auto')
    expect(indoorHere(inMap.k, inMap.state)).toBe(true)
    const yard = makeGame({ content: [withIndoor({ indoor: true }, { indoor: false })] }).game
    yard.enterMap('map_auto')
    expect(indoorHere(yard.k, yard.state)).toBe(false)
    const room = makeGame({ content: [withIndoor({}, { indoor: true })] }).game
    room.enterMap('map_auto')
    expect(indoorHere(room.k, room.state)).toBe(true)
  })

  it('格式檢查：indoor 不是布林的，地圖與圖各給一句；布林的不給', () => {
    expect(specialMapProblems({ ...MAP, indoor: 'yes' } as Rec).join()).toMatch(/indoor/)
    expect(specialMapProblems({ ...MAP, indoor: true } as Rec)).toEqual([])
    expect(sheetProblems({ ...YARD, indoor: 1 } as never, [], { minSpots: 0 }).join()).toMatch(/indoor/)
    expect(sheetProblems({ ...YARD, indoor: false }, [], { minSpots: 0 })).toEqual([])
  })
})
