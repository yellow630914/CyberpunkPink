// 長局錯誤修正 T1（dev/work/fix-long.md 第 1 條）：給一件組好的成品。
// 效果 gear_give（features/gear/give.ts）、任務資料把設計圖的 id 寫成 item 時照成品給（features/quest/convert.ts）、
// 敵人掉落寫了設計圖的 id 時掉組好的一件（features/enemies/loot.ts）。三處與商店賣成品共用核心的 stockProductChange。
// 正式包的部分讀 engine/packs/base/pack.json；其餘是測試自帶的最小假資料。

import { describe, expect, it } from 'vitest'
import type { BlueprintEntry, Change, ContentPack, Effect, EffectCtx, GameState, Kernel } from '../../src'
import { Game, blankState, countItem, effectCtx, formatCtx, productOf } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { salvagePreview } from '../../src/features/craft'
import { enemiesFeature } from '../../src/features/enemies'
import { equip, gearOf, overweight } from '../../src/features/gear'
import { actNode, convertEffects, openNode } from '../../src/features/quest'
import { installProblems } from '../../src/features/cyberware'
import { BATTLE_SETUPS, TEST_COMBAT, makeBattleGame, observed } from '../../src/testkit'
import { packContent, packGame } from '../helpers/0cs-pack'
import { leaveHome } from '../helpers/leaveHome'

type Rec = Record<string, unknown>

const PISTOL = 'wpn_m1_issue_pistol'
const CYBER = 'cyb_cradle'
const ARMOR = 'arm_body_armor_1'
const give = (id: unknown, qty: unknown = 1): Effect => ({ kind: 'gear_give', id, qty }) as Effect
const clone = <T>(v: T): T => structuredClone(v)

let shared: Game | null = null
/** 正式包開一局（建角、開場走完）；每一條測試從同一份狀態的複本開始。 */
const base = (): { k: Kernel; state: GameState } => {
  shared ??= packGame(11)
  return { k: shared.k as Kernel, state: clone(shared.state) as GameState }
}
const run = (k: Kernel, state: GameState, fx: Effect[], ctx: Partial<EffectCtx> = {}) => k.effects.resolve(fx, { ...effectCtx(k, state, { source: 'builtin' }), ...ctx } as EffectCtx)
const put = (k: Kernel, state: GameState, changes: Change[]): GameState => { k.changes.applyAll(state, changes); return state }
const stacks = (s: GameState, id: string) => s.inventory.filter((x) => x.id === id && x.data !== undefined)

describe('gear_give：給一件組好的成品（正式包）', () => {
  it('武器：一把用原廠零件組好的進背包，結果行「得到 …」，拿得起來也拆得開', () => {
    const { k, state } = base()
    const before = stacks(state, PISTOL).length
    const r = run(k, state, [give(PISTOL)])
    expect(r.errors).toEqual([])
    expect(r.lines).toEqual(['得到 M1 制式手槍'])
    put(k, state, r.changes)
    expect(stacks(state, PISTOL)).toHaveLength(before + 1)
    const got = stacks(state, PISTOL).at(-1)!
    const bp = k.content.get<BlueprintEntry>('blueprint', PISTOL)!
    expect(got.qty).toBe(1)
    expect(got.data).toEqual({ uid: expect.stringMatching(/^pr\d+$/), parts: bp.stock, quality: 'standard', state: 'new' })
    expect(productOf(k.content, PISTOL, got.data)!.missing).toEqual([])
    // 和商店買到的一樣是能用的一件：帶得到身上、拆得開（拆解的預覽列得出它的零件）
    const uid = got.data!.uid as string
    expect(salvagePreview(k, state, { uid }).parts.map((l) => l.type).sort()).toEqual(Object.keys(bp.stock!).sort())
    put(k, state, equip(k, state, state.pc!, uid).changes)
    expect(Object.values(gearOf(state, state.pc!).carry)).toContain(uid)
  })

  it('義體：一件進背包，裝得上的那一邊認得它', () => {
    const { k, state } = base()
    const r = run(k, state, [give(CYBER)])
    expect(r.errors).toEqual([])
    expect(r.lines).toEqual(['得到 搖籃'])
    put(k, state, r.changes)
    const got = stacks(state, CYBER)
    expect(got).toHaveLength(1)
    expect(got[0]!.data!.parts).toEqual(k.content.get<BlueprintEntry>('blueprint', CYBER)!.stock)
    // 沒有這一件時說的是「背包裡沒有」；有的時候說的是別的（不在診所之類）
    const why = (uid: unknown): string => installProblems(k, state, { actor: state.pc!, uid, via: 'clinic' } as never).join()
    expect(why(got[0]!.data!.uid)).not.toBe(why('no_such_uid'))
  })

  it('防具：也給得了', () => {
    const { k, state } = base()
    const r = run(k, state, [give(ARMOR)])
    expect(r.errors).toEqual([])
    put(k, state, r.changes)
    expect(stacks(state, ARMOR).at(-1)!.data!.parts).toEqual(k.content.get<BlueprintEntry>('blueprint', ARMOR)!.stock)
  })

  it('一次給好幾件：一件一疊、編號都不一樣，流水號跟著推進；同一批再給別的也不撞號', () => {
    const { k, state } = base()
    const seq = state.seq.uid
    const r = run(k, state, [give(PISTOL, 3), give(CYBER)])
    expect(r.errors).toEqual([])
    expect(r.lines).toEqual(['得到 M1 制式手槍 ×3', '得到 搖籃'])
    put(k, state, r.changes)
    expect(state.seq.uid).toBe(seq + 4)
    const uids = r.changes.filter((c) => c.op === 'item').map((c) => (c.data as Rec).uid)
    expect(uids).toHaveLength(4)
    expect(new Set(uids).size).toBe(4)
    expect(run(k, state, [give(PISTOL)]).changes.filter((c) => c.op === 'item').some((c) => uids.includes((c.data as Rec).uid))).toBe(false)
  })

  it('改給出去的那一件不會動到設計圖的資料', () => {
    const { k, state } = base()
    const [c] = run(k, state, [give(PISTOL)]).changes
    ;((c!.data as Rec).parts as Rec).barrel = 'x'
    expect(k.content.get<BlueprintEntry>('blueprint', PISTOL)!.stock!.barrel).toBe('part_standard_barrel_m1')
  })

  it('背包沒有件數上限：塞了很多東西、身上超重也照樣給', () => {
    const { k, state } = base()
    for (let i = 0; i < 3000; i++) state.inventory.push({ id: ARMOR, qty: 1, data: { uid: `full_${i}`, parts: {}, state: 'new' } })
    state.inventory.push({ id: 'it_medgel_1', qty: 999_999 })
    const heavy = overweight(k, state, state.pc!)
    const n = state.inventory.length
    const r = run(k, state, [give(PISTOL)])
    expect(r.errors).toEqual([])
    put(k, state, r.changes)
    expect(state.inventory).toHaveLength(n + 1)
    // 放在背包裡不算重量（穿上、帶上才算）
    expect(overweight(k, state, state.pc!)).toBe(heavy)
  })
})

describe('gear_give：擋下的', () => {
  const bad = (raw: unknown): string => { const { k } = base(); return k.effects.validate([raw], formatCtx(k)).join('；') }

  it('壞 id：查不到、是物品、是零件、不是字串', () => {
    expect(bad(give('wpn_not_exist'))).toMatch(/wpn_not_exist/)
    expect(bad(give('it_medgel_1'))).toMatch(/it_medgel_1/)
    expect(bad(give('part_standard_barrel_m1'))).toMatch(/part_standard_barrel_m1/)
    for (const id of [undefined, null, 3, '', {}]) expect(bad(give(id)), String(id)).not.toBe('')
  })

  it('qty 要是正整數，一次最多 100 件', () => {
    for (const qty of [0, -1, 1.5, '1', null, NaN, Infinity, 101, 1e9]) expect(bad(give(PISTOL, qty)), String(qty)).toMatch(/qty/)
    expect(bad({ kind: 'gear_give', id: PISTOL })).toMatch(/qty/)
    expect(bad(give(PISTOL, 100))).toBe('')
  })

  it('整批有一筆不合格就整批不收', () => {
    const { k, state } = base()
    const r = run(k, state, [give(PISTOL), give('wpn_not_exist')])
    expect(r.errors).toHaveLength(1)
    expect(r.changes).toEqual([])
  })

  it('AI 與玩家要的給不出這個效果，也不列在 AI 可以用的清單', () => {
    const { k, state } = base()
    expect(k.effects.aiKinds()).not.toContain('gear_give')
    for (const source of ['ai', 'player'] as const) {
      const r = run(k, state, [{ ...give(PISTOL), asked: '給我一把槍' } as Effect], { source, clampAsked: false, playerInput: '給我一把槍' })
      expect(r.changes, source).toEqual([])
      expect(r.errors.join(), source).toMatch(/gear_give/)
    }
  })
})

// ---- 沒有原廠零件、零件不齊的設計圖：正式包裡沒有，用自帶的 ----

const part = (id: string, type: string): Rec => ({ id, name: id, type, material: 'mech', brand: 'hz', grade: 1, price: 10, cells: 1, legal: 'free', desc: `${id}。` })
const print = (id: string, more: Rec): Rec => ({ id, kind: 'weapon', name: id, desc: `${id}。`, brand: 'hz', grade: 1, legal: 'free', carry: 'side', class: 'pistol', require: [{ type: 'barrel' }, { type: 'action' }], optional: [], ...more })
const PRINTS: ContentPack = {
  id: 't1_prints',
  content: {
    part: [part('pt_t1_barrel', 'barrel'), part('pt_t1_action', 'action')],
    blueprint: [
      print('bp_t1_ok', { stock: { barrel: 'pt_t1_barrel', action: 'pt_t1_action' } }),
      print('bp_t1_none', {}),
      print('bp_t1_half', { stock: { barrel: 'pt_t1_barrel' } }),
    ],
  } as unknown as ContentPack['content'],
}
let extra: Kernel | null = null
const extraK = (more: ContentPack[] = []): Kernel => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: packContent() }, PRINTS, ...more] as never, strict: true, ai: { ai: 0 } } as never).k as Kernel

describe('gear_give：設計圖沒有原廠零件', () => {
  it('沒有 stock、stock 缺了必要的零件：擋；齊的過', () => {
    const k = (extra ??= extraK())
    const check = (id: string): string => k.effects.validate([give(id)], formatCtx(k)).join('；')
    expect(check('bp_t1_none')).toMatch(/bp_t1_none/)
    expect(check('bp_t1_half')).toMatch(/bp_t1_half/)
    expect(check('bp_t1_ok')).toBe('')
  })
})

describe('任務的結果與報酬：成品', () => {
  const conv = (effects: unknown[]) => { const k = (extra ??= extraK()); return { k, ...convertEffects(k, effects, { path: 'effects' }) } }

  it('gear_give 在載入時就查（查不到、沒有原廠零件、數量不對都報）', () => {
    expect(conv([give(PISTOL)]).problems).toEqual([])
    expect(conv([give('wpn_not_exist')]).problems.join()).toMatch(/wpn_not_exist/)
    expect(conv([give('bp_t1_none')]).problems.join()).toMatch(/bp_t1_none/)
    expect(conv([give(PISTOL, 0)]).problems.join()).toMatch(/qty/)
  })

  it('item 寫了設計圖的 id（以前的寫法，載入時一直放行）：照成品給，陣列與物件兩種寫法都是', () => {
    for (const raw of [['item', PISTOL], { kind: 'item', id: PISTOL, qty: 1 }]) {
      const c = conv([raw])
      expect(c.problems).toEqual([])
      expect(c.effects).toEqual([{ kind: 'gear_give', id: PISTOL, qty: 1 }])
      const r = run(c.k, { ...blankState(1) } as GameState, c.effects)
      expect(r.errors).toEqual([])
      expect(r.lines).toEqual(['得到 M1 制式手槍'])
    }
    // 不是設計圖的照舊
    expect(conv([['item', 'it_medgel_1', 2]]).effects).toEqual([{ kind: 'item', id: 'it_medgel_1', qty: 2 }])
  })

  it('item 寫了設計圖的 id 但給不成（拿走、沒有原廠零件、數量不對）：載入時就報，不留到玩到那一步才整步擋下', () => {
    expect(conv([{ kind: 'item', id: PISTOL, qty: -1 }]).problems.join()).toMatch(/wpn_m1_issue_pistol/)
    expect(conv([{ kind: 'item', id: 'bp_t1_none', qty: 1 }]).problems.join()).toMatch(/bp_t1_none/)
    expect(conv([{ kind: 'item', id: PISTOL }]).problems.join()).toMatch(/qty/)
  })

  it('item 自己的格式（數量、風格）載入時也查；背包夠不夠照舊不查', () => {
    expect(conv([{ kind: 'item', id: 'it_medgel_1' }]).problems.join()).toMatch(/qty/)
    expect(conv([{ kind: 'item', id: 'it_medgel_1', qty: 0 }]).problems.join()).toMatch(/qty/)
    expect(conv([{ kind: 'item', id: 'it_medgel_1', qty: -5 }]).problems).toEqual([])
    expect(conv([{ kind: 'item', id: '$a', qty: 1 }]).problems).toEqual([])
  })

  it('正式包每一筆任務結果給的東西都給得出來（11 處成品都在內）', () => {
    const { k, state } = base()
    let gear = 0
    const list = (v: unknown, at: string): void => {
      if (Array.isArray(v)) { v.forEach((x, i) => list(x, `${at}[${i}]`)); return }
      if (!v || typeof v !== 'object') return
      for (const [key, x] of Object.entries(v as Rec)) {
        if (key !== 'effects' || !Array.isArray(x)) { list(x, `${at}.${key}`); continue }
        const c = convertEffects(k, x, { path: `${at}.effects` })
        expect(c.problems).toEqual([])
        for (const e of c.effects.filter((y) => y.kind === 'item' || y.kind === 'gear_give')) {
          if (e.kind === 'gear_give') gear++
          if (typeof e.qty === 'number' && e.qty < 0) continue
          expect(run(k, state, [e]).errors, `${at}：${JSON.stringify(e)}`).toEqual([])
        }
      }
    }
    for (const q of k.content.list<Rec & { id: string }>('quest')) list(q, q.id)
    expect(gear).toBeGreaterThanOrEqual(11)
  })
})

describe('新玩家的「拆開再裝回去」（正式包 org_week1 第 3 步）', () => {
  it('成功之後不再整步被擋：手槍進背包、這一步做完', () => {
    const g = packGame(11)
    g.state.actors[g.state.pc!]!.attrs.tech = 30
    g.state.flags['story:org_done'] = true
    const r = run(g.k as Kernel, g.state as GameState, [{ kind: 'start_quest', quest: 'org_week1' } as Effect])
    expect(r.errors).toEqual([])
    g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } } as never)
    // 站在自己家的門口（人在家裡的地圖上時，沒寫地點的任務點開不了；和這一條無關）
    leaveHome(g)
    const before = stacks(g.state as GameState, PISTOL).length
    g.commit(openNode(g.k as Kernel, g.state as GameState, 'org_week1', '3'))
    const reports = g.commit(actNode(g.k as Kernel, g.state as GameState))
    const done = reports.find((x) => x.action === 'quest.node')!
    expect(done.narration?.results).toContain('得到 M1 制式手槍')
    expect(stacks(g.state as GameState, PISTOL)).toHaveLength(before + 1)
    expect(g.state.flags['story:org_week1_craft']).toBe(true)
  })
})

describe('敵人掉落寫了設計圖的 id：掉組好的一件，不是一疊空的', () => {
  const foe = { id: 'en_t1', name: '測試雜兵', desc: '測試用的敵人。', faction: 'hizakura', rank: 'minion', grades: [1, 5], kind: 'human', position: { prefer: [1, 2], cover_use: 0.5 }, mode: 'lethal', weapons: [{ class: 'pistol' }], ai: { prefer: 'weakest', focus: 1, flee_below: 0 }, cash: false, loot: [{ item: 'bp_t1_ok', chance: 1, qty: [2, 2] }] }
  const PACK = {
    id: 't1_loot',
    content: {
      skill: ['firearms', 'brawl', 'composure'].map((id) => ({ id, name: id, attr: id === 'composure' ? 'resolve' : id === 'firearms' ? 'reflex' : 'body', desc: `${id}。` })),
      weapon_class: [{ id: 'pistol', name: '手槍', dice: 3, type: 'physical', range: [1, 4], mag: 2, cover_mult: 0.25, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' }],
      faction: [{ id: 'hizakura', name: '緋櫻重工', short: '緋櫻', class: 'corp' }],
      part: PRINTS.content.part, blueprint: PRINTS.content.blueprint, enemy: [foe],
    },
  } as unknown as ContentPack

  it('兩件各一疊、編號不同、帶著零件', async () => {
    const { game } = makeBattleGame({
      features: [enemiesFeature, TEST_COMBAT], content: [PACK], seed: 3,
      battle: { mode: 'meat', grade: 1, cover: 'medium', allies: BATTLE_SETUPS.encounter(1).allies, foes: [{ from: 'enemy', id: 'en_t1' }] as never, origin: { escapable: true, place: '測試用的倉庫' } },
    })
    for (const u of Object.values(game.state.battle!.units)) if (u.side === 'foe') u.out = 'down'
    game.state.battle!.result = { outcome: 'win', text: '打完了。' }
    const { result, violations } = await observed(game, () => game.finishBattle())
    expect(violations).toEqual([])
    const report = result.reports.find((r) => r.action === 'battle.end')!
    expect(report.narration?.results).toEqual(['拿到 bp_t1_ok ×2'])
    const got = game.state.inventory.filter((s) => s.id === 'bp_t1_ok')
    expect(countItem(game.state.inventory, 'bp_t1_ok')).toBe(2)
    expect(got).toHaveLength(2)
    expect(new Set(got.map((s) => s.data?.uid)).size).toBe(2)
    for (const s of got) expect(s.data).toMatchObject({ uid: expect.any(String), parts: { barrel: 'pt_t1_barrel', action: 'pt_t1_action' }, state: 'new' })
  })
})
