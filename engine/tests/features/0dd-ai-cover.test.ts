// 驗收測試：dev/work/0dd-ai-cover.md 第二、三節（B2；使用者 2026-12-10 裁決）。不變式 2893。
//   (a) 規則：近戰也能指定打遮蔽——只打得到對方第 1 格（自己也要站在第 1 格），倍率 ×1（沒人站的格子照樣加倍），不花彈匣，2 點行動點。
//       內海的打牆照同一條（近戰構裝）。
//   (b) AI：打遮蔽有分數——手上這一把打不到任何人、對方第 1 格空著但有遮蔽時打那一格 2.5；
//       打得到的人命中率都低於 35% 時打命中率最高那個人那一格 2（排在監視 1.5 之前）；那個人站在暴露格、開著機甲、或那一格是煙霧時照原本的行動。
//   B1 的換武器：手上這一把對每個人都打不出傷害、身上另一把打得出時換上那一把（3）。
//   條件不成立時（一般的遭遇）AI 的行為不變。
// 規格：COMBAT_SYSTEM 2.1 節（指定打遮蔽、沒人站的格子加倍）、2.4 節（補位）、9.3 節（機甲用不了遮蔽）；ENEMIES 4.1、4.3 節；CYBERSPACE 6.1 節（遮蔽照現實）。
// 跑法：npx vitest run tests/features/0dd-ai-cover.test.ts

import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, ContentPack, Kernel } from '../../src'
import { AI_COVER_SCORE, AI_SWAP_SCORE, BattleRun, aiCoverPlan, aiStep, clone, wielded } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { BATTLE_SETUPS, makeBattleGame, makeNetBattleGame, testHull, testWeapon } from '../../src/testkit'
import { TEST_STATUSES, arena, foe, one, raw } from '../helpers/battle'

type Init = ReturnType<typeof one>
type Cover = { ally: number[]; foe: number[] }

const PACK: ContentPack = {
  id: 'dd_cover',
  content: { battle_status: [...TEST_STATUSES, { id: 'limb_hurt', name: '肢體受創', desc: '那隻手或腳的檢定 −2，到戰鬥結束。', mods: { hit: -2 }, until: 'battle_end', kind: 'wound' }] } as never,
}
const prep = (k: Kernel) => k.content.loadPack(PACK)

/** 沒有橋的人：沒有感載、沒有 RAM。 */
function noBridge(u: Init): Init {
  const x = { ...u, pools: {}, tags: [...(u.tags ?? []), 'unbridged'] }
  delete (x as { load?: unknown }).load
  return x
}

/** 一場現實的戰鬥，單位站在指定的格子（[單位, 格]）；裝正式的現實戰鬥行動（features/combat）。 */
function field(allies: Array<[Init, number]>, foes: Array<[Init, number]>, cover: Cover) {
  const setup: BattleSetup = { mode: 'meat', grade: 1, cover, allies: allies.map(([u, s]) => raw(u, s)), foes: foes.map(([u, s]) => raw(u, s)) }
  return arena(setup, [combatFeature], prep)
}

const act = (k: Kernel, id: string) => k.battle.getAction(id)!

/** 讓一個 AI 單位做滿一個回合，回傳這一回合的紀錄（拍）。 */
function aiTurn(run: BattleRun, u: BattleUnit) {
  const from = run.beats.length
  u.ap.now = u.ap.max
  for (const key of Object.keys(u.uses)) if (key.startsWith('turn:')) delete u.uses[key]
  run.battle.aiSteps = 0
  while (!run.over && aiStep(run, u)) run.settle()
  return run.beats.slice(from)
}
const attacked = (beats: Array<{ tag?: string }>) => beats.some((b) => b.tag === 'hit' || b.tag === 'miss' || b.tag === 'crit')

describe('B2 (a) 規則：近戰也能指定打遮蔽（COMBAT_SYSTEM 2.1 節）', () => {
  it('拿刀站在第 1 格：只有對方第 1 格選得了，其他格灰掉並寫原因；不灰掉整個行動', () => {
    const a = field([[one({ weapon: 'knife' }), 1]], [[foe(), 2]], { ally: [0, 0, 0, 0], foe: [2, 0, 1, 0] })
    const run = a.run()
    const def = act(a.k, 'hit_cover')
    expect(def.blocks!(run, a.ally(1))).toEqual([])
    expect(def.targets!(run, a.ally(1)).map((t) => [t.target, t.blocks])).toEqual([
      [{ side: 'foe', slot: 1 }, []],
      [{ side: 'foe', slot: 3 }, ['近戰只打得到對方第 1 格的遮蔽。']],
    ])
    expect(def.cost(run, a.ally(1)).ap).toBe(2)
  })

  it('沒人站的第 1 格：傷害骰 × 1，再因為空著加倍；站了人的第 1 格只有 × 1（不加倍）；近戰不花彈匣', () => {
    // 空著：刀 3d6 各 3 = 9，×1，空格 ×2 = 18
    const empty = field([[one({ weapon: 'knife' }), 1]], [[foe(), 2]], { ally: [0, 0, 0, 0], foe: [2, 0, 0, 0] })
    const r1 = empty.run([3, 3, 3])
    act(empty.k, 'hit_cover').run(r1, empty.ally(1), { side: 'foe', slot: 1 }, { action: 'hit_cover', target: { side: 'foe', slot: 1 } })
    expect(r1.beats.find((b) => b.tag === 'cover.hit')!.data).toMatchObject({ side: 'foe', slot: 1, amount: 18 })
    // 站了人：9 × 1 = 9
    const held = field([[one({ weapon: 'knife' }), 1]], [[foe(), 1]], { ally: [0, 0, 0, 0], foe: [2, 0, 0, 0] })
    const r2 = held.run([3, 3, 3])
    act(held.k, 'hit_cover').run(r2, held.ally(1), { side: 'foe', slot: 1 }, { action: 'hit_cover', target: { side: 'foe', slot: 1 } })
    expect(r2.beats.find((b) => b.tag === 'cover.hit')!.data).toMatchObject({ side: 'foe', slot: 1, amount: 9 })
    expect(r2.beats.some((b) => b.tag === 'hit' || b.tag === 'miss')).toBe(false)
  })

  it('拿刀站在第 2 格：對方第 1 格也灰掉（要站在自己的第 1 格才打得到）；硬送照樣擋下', () => {
    const a = field([[one({ weapon: 'pistol' }), 1], [one({ weapon: 'knife' }), 2]], [[foe(), 2]], { ally: [0, 0, 0, 0], foe: [2, 0, 0, 0] })
    const run = a.run()
    const def = act(a.k, 'hit_cover')
    expect(def.targets!(run, a.ally(2)).map((t) => t.blocks)).toEqual([['近戰要站在自己的第 1 格才打得到（近身）。']])
    expect(() => def.run(run, a.ally(2), { side: 'foe', slot: 1 }, { action: 'hit_cover' })).toThrow(/第 1 格/)
  })

  it('經過玩家的一步（battleAct）：近戰打遮蔽成立、花 2 點；打第 3 格被擋', () => {
    const g = makeBattleGame({ features: [combatFeature], content: [PACK], seed: 3, battle: { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [2, 0, 2, 0] }, allies: [raw(one({ weapon: 'knife' }), 1)], foes: [raw(foe(), 2)] } }).game
    const b = g.state.battle!
    b.turn = b.order.indexOf('a1')
    const me = b.units.a1!
    me.ap.now = me.ap.max
    expect(g.battleAct({ action: 'hit_cover', target: { side: 'foe', slot: 3 } }).status).toBe('refused')
    const r = g.battleAct({ action: 'hit_cover', target: { side: 'foe', slot: 1 } })
    expect(r.status).toBe('applied')
    expect(g.state.battle!.units.a1!.ap.now).toBe(me.ap.max - 2)
    const hit = r.reports.flatMap((x) => x.timeline).find((x) => x.tag === 'cover.hit')!.data as { amount: number }
    // 3d6 × 1 × 2（空格）：6～36，而且是偶數
    expect(hit.amount % 2).toBe(0)
    expect(hit.amount).toBeGreaterThanOrEqual(6)
    expect(hit.amount).toBeLessThanOrEqual(36)
  })

  it('槍照舊：任何一格都選得了、花彈匣一格、倍率加倍（至少 ×1）；開著機甲而且停機時打不了', () => {
    const a = field([[one({ weapon: 'pistol' }), 2]], [[foe(), 2]], { ally: [2, 0, 0, 0], foe: [2, 0, 1, 0] })
    const run = a.run([3, 3, 3])
    const me = a.ally(1)
    const def = act(a.k, 'hit_cover')
    expect(def.targets!(run, me).every((t) => t.blocks.length === 0)).toBe(true)
    def.run(run, me, { side: 'foe', slot: 3 }, { action: 'hit_cover' })
    expect(me.weapons[0]!.mag!.now).toBe(1)
    expect(run.beats.find((b) => b.tag === 'cover.hit')!.data).toMatchObject({ slot: 3, amount: 18 }) // 9 × 1（0.25 × 2 至少 1）× 2（空格）
    run.mountHull(me, testHull(1))
    me.hull!.stalled = true
    expect(def.blocks!(run, me)).toEqual(['機甲停機了，武器不能用。'])
  })
})

describe('B2 (b) AI 打遮蔽：打不到任何人、對方第 1 格空著但有遮蔽（ENEMIES 4.3 節，2.5）', () => {
  it('近戰的敵人在第 1 格、我方第 1 格空著有掩體：打那一格（2.5），不碰後排；掩體打穿之後後排補位，才輪到打人', () => {
    const a = field([[one({ weapon: 'smg' }, 2), 2], [one({ weapon: 'rifle' }, 3), 3]], [[foe('minion', { weapon: 'knife', ai: { focus: 1, floor: 1, mode: 'lethal', fleeBelow: 0, prefer_slots: [1], coverUse: 0.5 } }), 1]], { ally: [2, 0, 0, 0], foe: [0, 0, 0, 0] })
    const run = a.run()
    const me = a.foe(1)
    const def = act(a.k, 'hit_cover')
    expect(def.aiScore!(run, me, a.ally(1))).toBe(AI_COVER_SCORE.stuck)
    expect(def.aiTarget!(run, me, a.ally(1))).toEqual({ side: 'ally', slot: 1 })
    const hp = () => a.ally(1).hp!.now + a.ally(2).hp!.now
    const full = hp()
    let turns = 0
    while (a.battle.cover.ally[0]!.level > 0 && turns++ < 20) {
      const beats = aiTurn(run, me)
      expect(attacked(beats), `第 ${turns} 回合`).toBe(false)
    }
    expect(a.battle.cover.ally[0]!.level).toBe(0)
    expect(hp()).toBe(full)
    // 打成暴露之後，第 1 格沒有人也沒有遮蔽：後排往前補（COMBAT_SYSTEM 2.4 節）
    expect(a.ally(1).slot).toBe(1)
    expect(def.aiScore!(run, me, a.ally(1))).toBeNull()
  })

  it('B120 的樣子：神經槍的敵人對上沒有橋、空手的夥伴，我方第 1 格的人倒下、遮蔽還在——打那一格，不空開槍', () => {
    const allies: Array<[Init, number]> = [[one({}, 1), 1], [noBridge(one({ weapon: 'knife' }, 2)), 2], [noBridge(one({ weapon: 'knife' }, 3)), 3]]
    const neural = foe('minion', { weapon: 'stun', ai: { focus: 1, floor: 1, mode: 'neural', fleeBelow: 0, prefer_slots: [2], coverUse: 0.5 } })
    const a = field(allies, [[neural, 2]], { ally: [2, 0, 0, 0], foe: [2, 0, 0, 0] })
    const run = a.run()
    run.setOut(a.ally(1), 'down')
    const me = a.foe(1)
    expect(aiCoverPlan(run, me)).toEqual({ side: 'ally', slot: 1, score: AI_COVER_SCORE.stuck })
    let turns = 0
    while (a.battle.cover.ally[0]!.level > 0 && turns++ < 20) aiTurn(run, me)
    expect(a.battle.cover.ally[0]!.level).toBe(0)
    expect(run.beats.some((b) => /沒有橋/.test(b.text))).toBe(false)
    expect(run.beats.filter((b) => b.tag === 'cover.hit').every((b) => b.data?.side === 'ally' && b.data?.slot === 1)).toBe(true)
  })

  it('我方空手的夥伴（AI 代打）在第 1 格、對方第 1 格空著有遮蔽、能打的人在後排：打對方第 1 格的遮蔽', () => {
    const a = field([[noBridge(one({ weapon: 'knife' }, 1)), 1]], [[foe('minion', { weapon: 'stun' }), 2]], { ally: [0, 0, 0, 0], foe: [2, 0, 0, 0] })
    const run = a.run()
    const me = a.ally(1)
    expect(aiCoverPlan(run, me)).toEqual({ side: 'foe', slot: 1, score: AI_COVER_SCORE.stuck })
    const beats = aiTurn(run, me)
    expect(beats.some((b) => b.tag === 'cover.hit' && b.data?.side === 'foe' && b.data?.slot === 1)).toBe(true)
  })

  it('近戰站在第 2 格、第 1 格空著（有掩體）、對方第 1 格空著有遮蔽：位置分把他往前推到第 1 格再打', () => {
    const a = field([[one({ weapon: 'knife' }, 1), 2]], [[foe('minion', { weapon: 'stun' }), 2]], { ally: [2, 0, 0, 0], foe: [2, 0, 0, 0] })
    const run = a.run()
    const me = a.ally(1)
    expect(aiCoverPlan(run, me)).toBeNull()
    expect(aiCoverPlan(run, me, 1)).toEqual({ side: 'foe', slot: 1, score: AI_COVER_SCORE.stuck })
    aiTurn(run, me)
    expect(me.slot).toBe(1)
    expect(run.beats.some((b) => b.tag === 'cover.hit' && b.data?.side === 'foe')).toBe(true)
  })

  it('對方第 1 格是煙霧（打不破）或暴露、或有人站著：不打遮蔽', () => {
    for (const [cover, someone] of [[0, false], [2, true]] as const) {
      const foes: Array<[Init, number]> = someone ? [[foe('minion', { weapon: 'stun' }), 2], [foe(), 1]] : [[foe('minion', { weapon: 'stun' }), 2]]
      const a = field([[noBridge(one({ weapon: 'knife' }, 1)), 1]], foes, { ally: [0, 0, 0, 0], foe: [cover, 0, 0, 0] })
      expect(aiCoverPlan(a.run(), a.ally(1)), `foe 第 1 格遮蔽 ${cover}、${someone ? '有人' : '沒人'}`).toBeNull()
    }
    const smoke = field([[noBridge(one({ weapon: 'knife' }, 1)), 1]], [[foe('minion', { weapon: 'stun' }), 2]], { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] })
    const run = smoke.run()
    run.softCover('foe', 1, 'smoke', 2)
    expect(aiCoverPlan(run, smoke.ally(1))).toBeNull()
  })
})

describe('B2 (b) AI 打遮蔽：打得到的人命中率都低於 35%（2，排在監視 1.5 之前）', () => {
  /** 兩個很難打中的人（迴避高、都有遮蔽），a1 比 a2 好打一點。 */
  const hard = () => field(
    [[one({ evade: 18 }, 1), 1], [one({ evade: 20 }, 2), 2]],
    [[foe('minion', { weapon: 'pistol', ai: { focus: 1, floor: 1, mode: 'lethal', fleeBelow: 0, prefer_slots: [2], coverUse: 0.5 } }), 2]],
    { ally: [2, 1, 0, 0], foe: [0, 0, 0, 0] },
  )

  it('打命中率最高的那個人站的那一格；分數 2 高過監視 1.5、高過武器攻擊 1', () => {
    const a = hard()
    const run = a.run()
    const me = a.foe(1)
    const c1 = run.hitChance(me, a.ally(1))
    const c2 = run.hitChance(me, a.ally(2))
    expect(Math.max(c1, c2)).toBeLessThan(35)
    const best = c1 >= c2 ? a.ally(1) : a.ally(2)
    const def = act(a.k, 'hit_cover')
    expect(def.aiScore!(run, me, best)).toBe(AI_COVER_SCORE.lowHit)
    expect(def.aiTarget!(run, me, best)).toEqual({ side: 'ally', slot: best.slot })
    expect(act(a.k, 'watch').aiScore!(run, me, best)).toBe(1.5)
    expect(act(a.k, 'shoot').aiScore!(run, me, best)).toBe(1)
    expect(AI_COVER_SCORE.lowHit).toBeGreaterThan(1.5)
  })

  it('命中率最高的那個人站在暴露格、或開著機甲（用不了遮蔽）：不打遮蔽，照原本的行動', () => {
    // a1 站在暴露格（迴避 18，30%），a2 在掩體裡（迴避 20 ＋ 4）：最好打的 a1 沒有遮蔽可打
    const exposed = field(
      [[one({ evade: 18 }, 1), 1], [one({ evade: 20 }, 2), 2]],
      [[foe('minion', { weapon: 'pistol' }), 2]],
      { ally: [0, 2, 0, 0], foe: [0, 0, 0, 0] },
    )
    const r1 = exposed.run()
    const me1 = exposed.foe(1)
    expect(r1.hitChance(me1, exposed.ally(1))).toBeLessThan(35)
    expect(r1.hitChance(me1, exposed.ally(1))).toBeGreaterThan(r1.hitChance(me1, exposed.ally(2)))
    expect(aiCoverPlan(r1, me1)).toBeNull()

    // 兩個人都在遮蔽裡，a1 開了機甲（永遠暴露，COMBAT_SYSTEM 9.3 節）：a1 變成最好打的，他那一格的掩體打了也沒用
    const mech = hard()
    const r2 = mech.run()
    const me2 = mech.foe(1)
    r2.mountHull(mech.ally(1), testHull(1))
    expect(r2.coverOf(mech.ally(1))).toBe(0)
    expect(r2.hitChance(me2, mech.ally(1))).toBeLessThan(35)
    expect(r2.hitChance(me2, mech.ally(1))).toBeGreaterThan(r2.hitChance(me2, mech.ally(2)))
    expect(mech.battle.cover.ally[0]!.level).toBe(2)
    expect(aiCoverPlan(r2, me2)).toBeNull()
  })

  it('有人打得中（命中率 35% 以上）：不打遮蔽', () => {
    const a = field([[one({}, 1), 1]], [[foe('minion', { weapon: 'pistol' }), 2]], { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] })
    const run = a.run()
    expect(run.hitChance(a.foe(1), a.ally(1))).toBeGreaterThanOrEqual(35)
    expect(aiCoverPlan(run, a.foe(1))).toBeNull()
  })
})

describe('B1 的換武器（ENEMIES 4.3 節，3）', () => {
  it('神經槍加手槍的敵人對上全部沒有橋的人：換上手槍（AI 填 picks.weapon），之後開槍打得到人', () => {
    const two = foe('minion', { weapon: 'stun' })
    two.weapons = [...two.weapons, testWeapon('pistol', 3)]
    const a = field([[noBridge(one({}, 1)), 1], [noBridge(one({}, 2)), 2]], [[two, 2]], { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] })
    const run = a.run()
    const me = a.foe(1)
    const def = act(a.k, 'swap')
    expect(def.aiScore!(run, me, a.ally(1))).toBe(AI_SWAP_SCORE)
    expect(def.aiPick!(run, me, a.ally(1))).toEqual({ weapon: 1 })
    aiTurn(run, me)
    expect(me.wield).toBe(1)
    expect(attacked(run.beats)).toBe(true)
    expect(run.beats.some((b) => /沒有橋/.test(b.text))).toBe(false)
  })

  it('有一個人打得動：不換', () => {
    const two = foe('minion', { weapon: 'stun' })
    two.weapons = [...two.weapons, testWeapon('pistol', 3)]
    const a = field([[one({}, 1), 1], [noBridge(one({}, 2)), 2]], [[two, 2]], { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] })
    expect(act(a.k, 'swap').aiScore!(a.run(), a.foe(1), a.ally(1))).toBeNull()
  })
})

describe('內海的打牆照同一條（CYBERSPACE 6.1 節：遮蔽照現實）', () => {
  const netGame = () => makeNetBattleGame().game
  const runOf = (g: ReturnType<typeof netGame>) => new BattleRun(g.k, g.state, clone(g.state.battle!))
  const pcOf = (run: BattleRun) => Object.values(run.battle.units).find((u) => u.actor === 'pc')!

  it('近戰構裝站在第 1 格：打得了對方第 1 格的防火牆（×1，空格加倍），其他格灰掉並寫原因', () => {
    const g = netGame()
    const run = runOf(g)
    const pc = pcOf(run)
    pc.wield = 1 // cs_tw_blade：近戰構裝
    expect(wielded(pc)!.traits).toContain('melee')
    expect(pc.slot).toBe(1)
    const def = g.k.battle.getAction('net_hit_wall')!
    run.battle.cover.foe.forEach((c, i) => { c.level = i < 2 ? 2 : 0; c.hp = i < 2 ? 999 : 0 })
    expect(def.blocks!(run, pc)).toEqual([])
    expect(def.targets!(run, pc).map((t) => [t.target, t.blocks])).toEqual([
      [{ side: 'foe', slot: 1 }, []],
      [{ side: 'foe', slot: 2 }, ['近戰構裝只打得到對方第 1 格的防火牆。']],
    ])
  })

  it('AI：近戰構裝的蕾絲在第 1 格、我方第 1 格空著有防火牆：打牆（2.5）', () => {
    const g = netGame()
    const run = runOf(g)
    const pc = pcOf(run)
    const lace = Object.values(run.battle.units).find((u) => u.side === 'foe' && u.slot === 1)!
    lace.weapons = [clone(pc.weapons[1]!)]
    lace.wield = 0
    run.battle.cover.ally[0] = { level: 2, hp: 30 }
    run.setOut(pc, 'fled')
    expect(pc.slot === 1 && !pc.out).toBe(false)
    const def = g.k.battle.getAction('net_hit_wall')!
    expect(def.aiScore!(run, lace, null)).toBe(AI_COVER_SCORE.stuck)
    expect(def.aiTarget!(run, lace, null)).toEqual({ side: 'ally', slot: 1 })
  })
})

describe('條件不成立時 AI 的行為不變（一般的遭遇）', () => {
  /** 把 0dd 加的 AI 掛點（打遮蔽、換武器的分數）拿掉：這一局的登錄表換成拿掉之後的複本（原本的行動定義不動，別的測試不受影響）。 */
  const strip = (k: Kernel) => {
    const actions = (k.battle as unknown as { actions: Map<string, Record<string, unknown>> }).actions
    for (const id of ['hit_cover', 'swap']) {
      const { aiScore: _s, aiTarget: _t, aiSlotScore: _p, aiPick: _k, ...rest } = actions.get(id)!
      actions.set(id, rest)
    }
  }
  const fight = (seed: number, stripped: boolean) => {
    const { game } = makeBattleGame({ features: [combatFeature], content: [PACK], seed, battle: { ...BATTLE_SETUPS.encounterElite(1), cover: 'medium' } })
    if (stripped) strip(game.k)
    const lines: string[] = []
    let steps = 0
    while (game.battle && !game.battle.result && steps++ < 2000) {
      const r = game.battleNext({ anyone: true })
      for (const rep of r.reports) for (const b of rep.timeline) lines.push(b.text)
    }
    return { lines, outcome: game.battle?.result?.outcome }
  }

  it('同一個種子，有沒有打遮蔽與換武器的 AI 分數，整場的紀錄一模一樣（大家都有橋、命中率夠、沒有空著的掩體可打）', () => {
    for (const seed of [11, 12, 13]) {
      const a = fight(seed, false)
      const b = fight(seed, true)
      expect(a.outcome, `種子 ${seed}`).toBeDefined()
      expect(a.lines, `種子 ${seed}`).toEqual(b.lines)
    }
  })
})
