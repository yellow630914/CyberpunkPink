// M6-core-hull：核心的機體（dev/work/M6-core-hull.md；dev/adr/0021 第一節、W1、W14；COMBAT_SYSTEM 9.3、9.4 節；ENEMIES 11.1 節；ITEMS 11.6 節）。
// 機體是機師本人的強化狀態：掛上與拿下、傷害怎麼吃、溢出、停機、開艙、機甲的武器、部位的 pick、回合的行動點與倒數、三個掛點、畫面的欄位。
// 啟動的條件與數字不在這裡（M6-mech）：這裡用 testkit 的 testHull 直接 mountHull。

import { describe, expect, it } from 'vitest'
import type { BattleUnit, Feature, HullEndWhy, Kernel } from '../../src'
import {
  BattleBlocked, HULL_END_REASONS, HULL_FIST_ID, battleOptions, beginTurn, endBattle, hullBlock, hullInitProblems, hullPatchProblems, hullView, performAction, unitTracks,
} from '../../src'
import {
  BATTLE_SETUPS, TEST_ACTIONS, TEST_COMBAT, TEST_HULL, enemyUnit, hullPilot, laceUnit, makeBattleGame, netAvatar, partyUnit, playOut, roundTrip, testHull, testMechWeapon,
} from '../../src/testkit'
import { arena, duel, foe, netArena, netDuel, one, raw } from '../helpers/battle'

/** 記下掛點：hull.mount、hull.end、hull.hit、hull.break、wound。 */
function listen(k: Kernel) {
  const log = { mount: [] as string[], end: [] as Array<{ unit: string; why: HullEndWhy; left: number; hullStill: boolean; weapon: string | undefined }>, hit: [] as Array<{ unit: string; amount: number; type: string; part?: string; crit: boolean; by?: string }>, broke: [] as string[], wound: 0 }
  k.battle.on('hull.mount', 'test', ({ unit, hull }) => { log.mount.push(`${unit.id}:${hull.name}`) })
  k.battle.on('hull.end', 'test', ({ unit, why, hull }) => { log.end.push({ unit: unit.id, why, left: hull.hp.now, hullStill: unit.hull === hull, weapon: unit.weapons[0]?.id }) })
  k.battle.on('hull.hit', 'test', ({ unit, amount, type, part, crit, by }) => { log.hit.push({ unit: unit.id, amount, type, ...(part !== undefined ? { part } : {}), crit, ...(by ? { by: by.id } : {}) }) })
  k.battle.on('hull.break', 'test', ({ unit }) => { log.broke.push(unit.id) })
  k.battle.on('wound', 'test', () => { log.wound += 1 })
  return log
}

/** 一對一：我方一人（霰彈槍）對一個精英（護甲 0、傷害倍率 1、手槍），全部暴露。 */
function pilotArena(more: Parameters<typeof foe>[1] = {}) {
  let log!: ReturnType<typeof listen>
  const a = arena(duel([one()], [foe('elite', { armor: 0, dmgMult: { hp: 1, load: 1 }, ...more })]), [TEST_COMBAT], (k) => { log = listen(k) })
  return { a, log, t: a.foe(1) }
}

describe('掛上與拿下：武器換成機甲的、拿下換回原本的', () => {
  it('mountHull：武器換成機甲的（手上拿第一把）、記一拍 hull、發 hull.mount；dropHull 之後換回原本的武器與原本手上那一把', () => {
    const { a, log, t } = pilotArena()
    t.weapons.push(testMechWeapon(1, { id: 'spare', name: '備用' }))
    t.wield = 1
    const before = structuredClone(t.weapons)
    const run = a.run()
    const hull = run.mountHull(t, testHull(1, { weapons: [testMechWeapon(1), testMechWeapon(1, { id: 'mech_blade', name: '刃臂', class: 'melee', range: [1, 1], traits: ['melee'] })] }))
    expect(t.hull).toBe(hull)
    expect(t.weapons.map((w) => w.id)).toEqual(['mech_gun', 'mech_blade'])
    expect(t.wield).toBe(0)
    expect(hull.saved?.weapons).toEqual(before)
    expect(hull.saved?.wield).toBe(1)
    expect(log.mount).toEqual(['f1:測試機甲'])
    const beat = run.beats.find((b) => b.tag === 'hull' && b.data?.mount === true)
    expect(beat?.data).toEqual({ target: 'f1', mount: true, name: '測試機甲', hp: { now: 33, max: 33 } })
    run.dropHull(t, 'manual')
    expect(t.hull).toBeUndefined()
    expect(t.weapons).toEqual(before)
    expect(t.wield).toBe(1)
    expect(log.end).toEqual([{ unit: 'f1', why: 'manual', left: 33, hullStill: true, weapon: 'mech_gun' }])
    expect(run.beats.some((b) => b.tag === 'hull' && b.data?.end === 'manual')).toBe(true)
  })

  it('沒給武器：現實換成一把拳頭（近戰 2d6 物理，命中 mod(反應)＋操縱）；內海沒有武器；拿下都換回原本的', () => {
    const { a, t } = pilotArena({ attrs: { body: 10, reflex: 14, tech: 10, intellect: 10, resolve: 10, charm: 10 }, skills: { piloting: 3 } })
    const run = a.run()
    run.mountHull(t, testHull(1, { weapons: [] }))
    expect(t.weapons).toHaveLength(1)
    expect(t.weapons[0]).toMatchObject({ id: HULL_FIST_ID, class: 'melee', dice: 2, flat: 0, type: 'physical', range: [1, 1], traits: ['melee'], attr: 'reflex', skill: 'piloting', hit: 2 + 3 })
    run.dropHull(t, 'time')
    expect(t.weapons[0]!.id).toBe('pistol')

    const n = netArena(netDuel([netAvatar(0)], [laceUnit('elite')]))
    const lace = n.foe(1)
    n.run().mountHull(lace, testHull(1, { track: 'load', weapons: undefined }))
    expect(lace.weapons).toEqual([])
    n.run().dropHull(lace, 'manual')
    expect(lace.weapons[0]!.id).toBe('construct')
  })

  it('已經有機體再掛丟錯；格式不對丟錯（耐久至少 1、回灌 0～1、不能寫 stalled 這類）；退出的人掛不上', () => {
    const { a, t } = pilotArena()
    const run = a.run()
    run.mountHull(t, testHull())
    expect(() => run.mountHull(t, testHull())).toThrow(/已經有機體/)
    expect(hullInitProblems({ ...testHull(), hp: { now: 0, max: 10 } }).join()).toMatch(/耐久/)
    expect(hullInitProblems({ ...testHull(), backlash: 1.5 }).join()).toMatch(/backlash/)
    expect(hullInitProblems({ ...testHull(), stalled: true }).join()).toMatch(/stalled/)
    expect(hullInitProblems({ ...testHull(), track: 'mind' }).join()).toMatch(/track/)
    expect(hullInitProblems(testHull())).toEqual([])
    const ally = a.ally(1)
    ally.out = 'down'
    expect(() => run.mountHull(ally, testHull())).toThrow(/不在戰鬥裡/)
  })

  it('patchHull：只收 stalled、open、backlash、off、turns、ap、ext，其他鍵丟錯；不記拍；undefined 拿掉欄位、ext 淺層合併', () => {
    const { a, t } = pilotArena()
    const run = a.run()
    run.mountHull(t, testHull(1, { ext: { gear: 'standard', keep: 1 } }))
    const beats = run.beats.length
    expect(() => run.patchHull(t, { hp: { now: 1, max: 1 } } as never)).toThrow(/不收 hp/)
    expect(() => run.patchHull(t, { armor: 9 } as never)).toThrow(/不收 armor/)
    expect(() => run.patchHull(t, { backlash: 2 })).toThrow(/backlash/)
    expect(() => run.patchHull(t, { backlash: undefined })).toThrow(/不能拿掉/)
    expect(() => run.patchHull(a.ally(1), { stalled: true })).toThrow(/沒有機體/)
    expect(hullPatchProblems({ tags: [] }).join()).toMatch(/不收 tags/)
    run.patchHull(t, { stalled: true, backlash: 0.3, off: ['mech_gun', 'mech_gun'], turns: undefined, ap: 0, ext: { gear: 'deep', keep: undefined } })
    expect(t.hull).toMatchObject({ stalled: true, backlash: 0.3, off: ['mech_gun'], ap: 0, ext: { gear: 'deep' } })
    expect(t.hull!.turns).toBeUndefined()
    expect(t.hull!.ext).not.toHaveProperty('keep')
    run.patchHull(t, { stalled: false, off: [] })
    expect(t.hull).not.toHaveProperty('stalled')
    expect(t.hull).not.toHaveProperty('off')
    expect(run.beats.length).toBe(beats)
  })

  it('dropHull 的六種原因都發一次 hull.end（發的時候 u.hull 還在、武器還是機甲的），之後武器換回；不認得的原因丟錯；沒有機體什麼都不做', () => {
    expect([...HULL_END_REASONS]).toEqual(['time', 'break', 'manual', 'eject', 'out', 'battle_end'])
    for (const why of HULL_END_REASONS) {
      const { a, log, t } = pilotArena()
      const run = a.run()
      run.mountHull(t, testHull())
      run.dropHull(t, why)
      expect(log.end).toEqual([{ unit: 'f1', why, left: 33, hullStill: true, weapon: 'mech_gun' }])
      expect(t.hull).toBeUndefined()
      expect(t.weapons[0]!.id).toBe('pistol')
      run.dropHull(t, why)
      expect(log.end).toHaveLength(1)
    }
    const { a, t } = pilotArena()
    a.run().mountHull(t, testHull())
    expect(() => a.run().dropHull(t, 'explode' as HullEndWhy)).toThrow(/dropHull 的原因/)
  })

  it('hull.end 的處理函式裡又叫同一個單位的 dropHull（或讓他退出）：只發一次', () => {
    let calls = 0
    const a = arena(duel([one()], [foe('elite', { armor: 0 })]), [TEST_COMBAT], (k) => k.battle.on('hull.end', 'test', ({ run, unit }) => {
      calls += 1
      run.dropHull(unit, 'out')
      run.setOut(unit, 'fled')
    }))
    const t = a.foe(1)
    const run = a.run()
    run.mountHull(t, testHull())
    run.dropHull(t, 'manual')
    expect(calls).toBe(1)
    expect(t.out).toBe('fled')
    expect(t.hull).toBeUndefined()
    expect(t.weapons[0]!.id).toBe('pistol')
  })
})

describe('傷害：整筆打在機體上、溢出丟掉（W1）、回灌、電磁、神經與快感', () => {
  it('生命類 30 打在剩 10 的機體：機體 0、本人生命不變、發 hull.break 與 hull.end { why: break }、回灌照 backlash 的 10 點算', () => {
    const { a, log, t } = pilotArena()
    const run = a.run()
    run.mountHull(t, testHull(1, { hp: { now: 10, max: 33 }, armor: 0, backlash: 0.5 }))
    const hp = t.hp!.now
    expect(run.damage(t, 30, 'physical')).toEqual({ dealt: 10, track: 'hull' })
    expect(t.hp!.now).toBe(hp)
    expect(log.hit).toEqual([{ unit: 'f1', amount: 10, type: 'physical', crit: false }])
    expect(log.broke).toEqual(['f1'])
    expect(log.end).toEqual([{ unit: 'f1', why: 'break', left: 0, hullStill: true, weapon: 'mech_gun' }])
    expect(t.hull).toBeUndefined()
    expect(t.weapons[0]!.id).toBe('pistol')
    // 回灌：10 × 0.5 = 5，準確的感載（不乘敏感度）
    expect(t.load!.now).toBe(5)
    // 順序：受到傷害那一拍 → 解除那一拍 → 回灌那一拍
    const tags = run.beats.map((b) => (b.tag === 'hull' ? `hull:${String(b.data?.end ?? b.data?.amount ?? '')}` : b.tag))
    expect(tags.slice(-3)).toEqual(['hull:10', 'hull:break', 'load'])
  })

  it('機體還沒破：全被吸收、本人生命不動；回灌不乘敏感度；機體的護甲加值算進護甲（停機、開艙時不算）', () => {
    const { a, t } = pilotArena({ sensitivity: 100 })
    const run = a.run()
    run.mountHull(t, testHull(1, { armor: 4, backlash: 0.2 }))
    const hp = t.hp!.now
    expect(run.damage(t, 20, 'physical')).toEqual({ dealt: 16, track: 'hull' })
    expect(t.hull!.hp.now).toBe(33 - 16)
    expect(t.hp!.now).toBe(hp)
    expect(t.load!.now).toBe(Math.round(16 * 0.2))
  })

  it('電磁（vs.machine 2）打機體加倍；同一個人機體拿下之後電磁不加倍；開艙時也不加倍（打本人）', () => {
    const { a, t } = pilotArena()
    const run = a.run()
    run.mountHull(t, testHull(1, { hp: { now: 100, max: 100 }, armor: 0, backlash: 0 }))
    run.damage(t, 10, 'em')
    expect(t.hull!.hp.now).toBe(80)
    run.patchHull(t, { stalled: true, open: true })
    const hp = t.hp!.now
    run.damage(t, 10, 'em')
    expect(t.hp!.now).toBe(hp - 10)
    expect(t.hull!.hp.now).toBe(80)
    run.dropHull(t, 'manual')
    run.damage(t, 10, 'em')
    expect(t.hp!.now).toBe(hp - 20)
  })

  it('機體沒寫 tags：當作 machine、hull（B009）；寫了別的就照寫的', () => {
    const { a, t } = pilotArena()
    const run = a.run()
    const init = testHull(1, { hp: { now: 100, max: 100 }, armor: 0, backlash: 0 })
    delete init.tags
    run.mountHull(t, init)
    run.damage(t, 10, 'em')
    expect(t.hull!.hp.now).toBe(80)
    run.dropHull(t, 'manual')
    run.mountHull(t, testHull(1, { hp: { now: 100, max: 100 }, armor: 0, backlash: 0, tags: ['hull'] }))
    run.damage(t, 10, 'em')
    expect(t.hull!.hp.now).toBe(90)
  })

  it('神經與快感打 track: hp 的機體：直接打本人（快感照樣 +1 沉溺），機體不動、不發 hull.hit', () => {
    const { a, log, t } = pilotArena()
    const run = a.run()
    run.mountHull(t, testHull())
    expect(run.damage(t, 10, 'neural')).toEqual({ dealt: 10, track: 'load' })
    expect(run.damage(t, 5, 'pleasure')).toEqual({ dealt: 5, track: 'load' })
    expect(t.load!.now).toBe(15)
    expect(t.sink).toBe(1)
    expect(t.hull!.hp.now).toBe(33)
    expect(log.hit).toEqual([])
  })

  it('構裝體（track: load）：感載類先打機體（防護照扣、不乘機師的敏感度），溢出丟掉；回灌是準確的感載；本人不加沉溺（W14）；生命類照舊', () => {
    let log!: ReturnType<typeof listen>
    const n = netArena(netDuel([netAvatar(0)], [laceUnit('elite', 1, { armor: 0, sensitivity: 100 })]), (k) => { log = listen(k) })
    const t = n.foe(1)
    const run = n.run()
    run.mountHull(t, testHull(1, { track: 'load', hp: { now: 20, max: 20 }, armor: 2, backlash: 0.5, tags: undefined }))
    expect(run.damage(t, 10, 'pleasure')).toEqual({ dealt: 8, track: 'hull' })
    expect(t.hull!.hp.now).toBe(12)
    expect(t.load!.now).toBe(4)
    expect(t.sink).toBe(0)
    expect(log.hit).toEqual([{ unit: 'f1', amount: 8, type: 'pleasure', crit: false }])
    // 30 − 2 = 28：機體只剩 12，吃 12、多的丟掉；歸零拿下；回灌 6
    expect(run.damage(t, 30, 'neural')).toEqual({ dealt: 12, track: 'hull' })
    expect(t.hull).toBeUndefined()
    expect(log.end.map((e) => e.why)).toEqual(['break'])
    expect(t.load!.now).toBe(10)
    expect(t.sink).toBe(0)
    // 拿下之後快感照舊打本人（乘敏感度 ×1.25、加沉溺）
    expect(run.damage(t, 8, 'pleasure')).toEqual({ dealt: 10, track: 'load' })
    expect(t.sink).toBe(1)
  })

  it('護甲擋光的一擊：機體不扣、不發 hull.hit', () => {
    const { a, log, t } = pilotArena()
    const run = a.run()
    run.mountHull(t, testHull(1, { armor: 8 }))
    expect(run.damage(t, 5, 'physical')).toEqual({ dealt: 0, track: 'none' })
    expect(t.hull!.hp.now).toBe(33)
    expect(log.hit).toEqual([])
  })
})

describe('停機與開艙', () => {
  it('停機：護甲加值不算、回合開始不加 ap、turns 不倒數；stalled: false 之後恢復', () => {
    const { a, t } = pilotArena()
    const run = a.run()
    run.mountHull(t, testHull(1, { armor: 4, ap: 2, turns: 3 }))
    run.patchHull(t, { stalled: true })
    expect(hullView(t)!.armor).toBe(0)
    expect(run.damage(t, 10, 'physical').dealt).toBe(10)
    t.uses.turns = 1
    t.ap.now = 0
    beginTurn(run, t)
    expect(t.ap.now).toBe(t.ap.regen)
    expect(t.hull!.turns).toBe(3)
    run.patchHull(t, { stalled: false })
    expect(hullView(t)!.armor).toBe(4)
    expect(run.damage(t, 10, 'physical').dealt).toBe(6)
    t.ap.now = 0
    beginTurn(run, t)
    expect(t.ap.now).toBe(Math.min(t.ap.max, t.ap.regen + 2))
    expect(t.hull!.turns).toBe(2)
  })

  it('停機時用武器攻擊一次的行動灰掉（原因句）、AI 不挑、performAction 擋；run.attack 本身也不開火（不扣彈匣、記一拍）；恢復之後能打', () => {
    const a = arena(duel([one()], [foe('elite')]), [TEST_COMBAT])
    const me = a.ally(1)
    const run = a.run()
    run.mountHull(me, testHull())
    run.patchHull(me, { stalled: true })
    a.battle.turn = a.battle.order.indexOf('a1')
    const opts = () => battleOptions(a.k, { ...a.state, battle: a.battle })!.actions.find((x) => x.id === TEST_ACTIONS.ATTACK)!
    expect(opts().ok).toBe(false)
    expect(opts().blocks).toContain('機甲停機了，武器不能用。')
    const def = a.k.battle.getAction(TEST_ACTIONS.ATTACK)!
    expect(hullBlock(me, def)).toBe('機甲停機了，武器不能用。')
    expect(hullBlock(me, a.k.battle.getAction(TEST_ACTIONS.RELOAD)!)).toBeNull()
    expect(() => performAction(a.run(), me, def, { unit: 'f1' }, { action: def.id, target: { unit: 'f1' } })).toThrow(BattleBlocked)
    const mag = me.weapons[0]!.mag!.now
    const r = a.run()
    const res = r.attack(me, a.foe(1))
    expect(res.aborted).toBe(true)
    expect(me.weapons[0]!.mag!.now).toBe(mag)
    expect(r.beats.at(-1)).toMatchObject({ tag: 'hull', data: { attacker: 'a1', blocked: true } })
    a.run().patchHull(me, { stalled: false })
    expect(opts().blocks).not.toContain('機甲停機了，武器不能用。')
    expect(opts().ok).toBe(true)
  })

  it('被打掉的那一件（off）：手上拿的是它時攻擊行動灰掉「這一件被打掉了。」；換手上的就能打；構裝體停機寫構裝體', () => {
    const a = arena(duel([one()], [foe('elite')]), [TEST_COMBAT])
    const me = a.ally(1)
    const run = a.run()
    run.mountHull(me, testHull(1, { weapons: [testMechWeapon(1), testMechWeapon(1, { id: 'mech_gun2', name: '副砲' })] }))
    run.patchHull(me, { off: ['mech_gun'] })
    const def = a.k.battle.getAction(TEST_ACTIONS.ATTACK)!
    expect(hullBlock(me, def)).toBe('這一件被打掉了。')
    a.battle.turn = a.battle.order.indexOf('a1')
    expect(battleOptions(a.k, { ...a.state, battle: a.battle })!.actions.find((x) => x.id === def.id)!.blocks).toContain('這一件被打掉了。')
    me.wield = 1
    expect(hullBlock(me, def)).toBeNull()
    const n = netArena(netDuel([netAvatar(0)], [laceUnit()]))
    n.run().mountHull(n.ally(1), testHull(1, { track: 'load', weapons: [] }))
    n.run().patchHull(n.ally(1), { stalled: true })
    expect(hullBlock(n.ally(1), { tags: ['weapon_attack'] })).toBe('構裝體停機了，武器不能用。')
  })

  it('開艙：傷害直接打本人、護甲加值不算、機體不扣', () => {
    const { a, t } = pilotArena()
    const run = a.run()
    run.mountHull(t, testHull(1, { armor: 4 }))
    run.patchHull(t, { stalled: true, open: true })
    const hp = t.hp!.now
    expect(run.damage(t, 10, 'physical')).toEqual({ dealt: 10, track: 'hp' })
    expect(t.hp!.now).toBe(hp - 10)
    expect(t.hull!.hp.now).toBe(33)
    expect(hullView(t)).toMatchObject({ armor: 0, stalled: true, open: true })
  })
})

describe('回合：行動點加值與倒數', () => {
  it('ap: 2 的機體加上全身已經 +1 的義體（再一個藥也只算 +1）：回合開始回復 = 基本 + 1 + 2；夾在 ap.max', () => {
    const tempo: Feature = { id: 'tempo', install: (k) => k.battle.modifier('tempo', (q) => (q.kind === 'ap_regen' ? [{ label: '義體', value: 1, source: 'cyber' }, { label: '藥', value: 1, source: 'drug' }] : [])) }
    const a = arena(duel([one()], [foe()]), [TEST_COMBAT, tempo])
    const me = a.ally(1)
    const run = a.run()
    me.ap = { now: 0, max: 20, regen: 3 }
    me.uses.turns = 1
    run.mountHull(me, testHull(1, { ap: 2 }))
    beginTurn(run, me)
    expect(me.ap.now).toBe(3 + 1 + 2)
    me.ap = { now: 0, max: 5, regen: 3 }
    beginTurn(run, me)
    expect(me.ap.now).toBe(5)
    me.ap = { now: 0, max: 20, regen: 3 }
    run.patchHull(me, { stalled: true })
    beginTurn(run, me)
    expect(me.ap.now).toBe(3 + 1)
  })

  it('turns: 1 的機體：自己的下一個回合開始 hull.end { why: time }、武器換回、那一回合不給 ap 加值；沒寫 turns 的不倒數', () => {
    const { a, log, t } = pilotArena()
    const run = a.run()
    run.mountHull(t, testHull(1, { turns: 1, ap: 2 }))
    t.uses.turns = 1
    t.ap = { now: 0, max: 20, regen: 3 }
    beginTurn(run, t)
    expect(t.ap.now).toBe(3)
    expect(log.end.map((e) => e.why)).toEqual(['time'])
    expect(t.hull).toBeUndefined()
    expect(t.weapons[0]!.id).toBe('pistol')
    run.mountHull(t, testHull(1, { turns: undefined }))
    beginTurn(run, t)
    expect(t.hull).toBeDefined()
    expect(t.hull!.turns).toBeUndefined()
  })
})

describe('退出與戰鬥結束', () => {
  it('帶機體的單位退出（被打倒、逃走）：hull.end { why: out }、武器換回；倒下那一拍在前', () => {
    const { a, log, t } = pilotArena()
    const run = a.run()
    run.mountHull(t, testHull())
    run.patchHull(t, { stalled: true, open: true })
    run.damage(t, 999, 'physical')
    expect(t.out).toBe('down')
    expect(log.end).toEqual([{ unit: 'f1', why: 'out', left: 33, hullStill: true, weapon: 'mech_gun' }])
    expect(t.hull).toBeUndefined()
    const at = run.beats.findIndex((b) => b.tag === 'down')
    expect(run.beats.findIndex((b) => b.tag === 'hull' && b.data?.end === 'out')).toBeGreaterThan(at)

    const b = pilotArena()
    b.a.run().mountHull(b.t, testHull())
    b.a.run().setOut(b.t, 'fled')
    expect(b.log.end.map((e) => e.why)).toEqual(['out'])
    expect(b.t.weapons[0]!.id).toBe('pistol')
  })

  it('戰鬥分出結果時還掛著的：hull.end { why: battle_end }；k.battle.onEnd 的處理函式被叫時單位已經沒有 hull、讀得到 hull.end 記下的東西', () => {
    const seen: Array<{ hull: boolean; left: unknown; weapon?: string }> = []
    const why: string[] = []
    const probe: Feature = {
      id: 'probe_hull',
      install(k) {
        k.battle.on('hull.end', 'probe_hull', ({ unit, why: w, hull }) => {
          why.push(w)
          unit.ext.probe_left = hull.hp.now
        })
        k.battle.onEnd('probe_hull', ({ battle }) => {
          const u = battle.units.f1!
          seen.push({ hull: !!u.hull, left: u.ext.probe_left, weapon: u.weapons[0]?.id })
        })
      },
    }
    const setup = { ...BATTLE_SETUPS.hull_duel(), allies: [raw(partyUnit(0, 1, { hp: { now: 1, max: 46 }, evade: 0 }))], foes: [raw(hullPilot(1, { mount: { hp: { now: 500, max: 500 }, turns: undefined } }))] }
    const { game } = makeBattleGame({ battle: setup, features: [TEST_COMBAT, TEST_HULL, probe], seed: 3 })
    expect(game.battle!.units.f1!.hull?.name).toBe('測試機甲')
    expect(playOut(game).outcome).toBe('lose')
    // 分出結果的那一步已經拿下了（還沒結算）
    expect(game.battle!.units.f1!.hull).toBeUndefined()
    expect(why).toEqual(['battle_end'])
    endBattle(game.k, game.state)
    expect(seen).toHaveLength(1)
    expect(seen[0]!.hull).toBe(false)
    expect(seen[0]!.weapon).toBe('pistol')
    expect(typeof seen[0]!.left).toBe('number')
    expect(seen[0]!.left as number).toBeGreaterThan(0)
  })

  it('run.finish 直接分出結果：還掛著的每一個都拿下（battle_end），在結果那一拍之後', () => {
    const { a, log, t } = pilotArena()
    const run = a.run()
    run.mountHull(t, testHull())
    run.mountHull(a.ally(1), testHull())
    run.finish('fled', '脫離成功。')
    expect(log.end.map((e) => `${e.unit}:${e.why}`).sort()).toEqual(['a1:battle_end', 'f1:battle_end'])
    expect(t.hull).toBeUndefined()
    expect(a.ally(1).hull).toBeUndefined()
    const end = run.beats.findIndex((b) => b.tag === 'battle.end')
    expect(run.beats.findIndex((b) => b.tag === 'hull' && b.data?.end === 'battle_end')).toBeGreaterThan(end)
    expect(() => run.mountHull(t, testHull())).toThrow(/不在戰鬥裡/)
  })
})

describe('hull.hit：部位與要害；打在機體上的不擲重創', () => {
  it('攻擊帶 hullPart 時 hull.hit 帶 part 與 crit；沒選部位是 undefined；by 是攻擊的人', () => {
    const { a, log, t } = pilotArena({ evade: 0 })
    const run = a.run()
    run.mountHull(t, testHull(1, { hp: { now: 500, max: 500 } }))
    const me = a.ally(1)
    run.attack(me, t, { natural: 15, autoCrit: true, hullPart: 'arm', spend: 0 })
    run.attack(me, t, { natural: 2, spend: 0, critMargin: 99 })
    expect(log.hit).toHaveLength(2)
    expect(log.hit[0]).toMatchObject({ unit: 'f1', type: 'physical', part: 'arm', crit: true, by: 'a1' })
    expect(log.hit[1]).toMatchObject({ unit: 'f1', crit: false, by: 'a1' })
    expect(log.hit[1]).not.toHaveProperty('part')
    expect(log.hit.every((h) => h.amount > 0)).toBe(true)
  })

  it('自然 20 打在機體上：不發 wound（機師的身體沒挨到）；機體拿下之後照舊', () => {
    const { a, log, t } = pilotArena({ evade: 0 })
    const run = a.run()
    run.mountHull(t, testHull(1, { hp: { now: 500, max: 500 } }))
    const r = run.attack(a.ally(1), t, { natural: 20, spend: 0 })
    expect(r.track).toBe('hull')
    expect(r.wound).toBe(true)
    expect(log.wound).toBe(0)
    run.dropHull(t, 'manual')
    run.attack(a.ally(1), t, { natural: 20, spend: 0 })
    expect(log.wound).toBe(1)
  })
})

describe('畫面的欄位、unitTracks、存讀', () => {
  it('hullView：名字、耐久、現在算進護甲的加值、回灌 %、剩幾回合、停機、開艙、被打掉的武器、吃哪一類；沒有機體是 undefined', () => {
    const { a, t } = pilotArena()
    expect(hullView(t)).toBeUndefined()
    const run = a.run()
    run.mountHull(t, testHull())
    expect(hullView(t)).toEqual({ name: '測試機甲', hp: { now: 33, max: 33 }, armor: 4, backlashPct: 20, turns: 3, stalled: false, open: false, off: [], track: 'hp' })
    run.patchHull(t, { off: ['mech_gun'], backlash: 0.75, turns: undefined })
    expect(hullView(t)).toEqual({ name: '測試機甲', hp: { now: 33, max: 33 }, armor: 4, backlashPct: 75, stalled: false, open: false, off: ['mech_gun'], track: 'hp' })
    expect(unitTracks(t)).toMatchObject({ hull: 33 })
    run.dropHull(t, 'manual')
    expect(unitTracks(t)).not.toHaveProperty('hull')
  })

  it('hull_duel：開打時 TEST_HULL 用 mountHull 掛上（紀錄裡有掛上那一拍）；存讀之後機體與記下的武器還在、逐位元組一樣；接著打得完', () => {
    const { game } = makeBattleGame({ battle: 'hull_duel', seed: 5 })
    const pilot = game.battle!.units.f1!
    expect(pilot.hull).toMatchObject({ name: '測試機甲', hp: { now: 33, max: 33 }, armor: 4, ap: 2, turns: 3, owner: 'test_hull', links: 2 })
    expect(pilot.weapons.map((w) => w.id)).toEqual(['mech_gun'])
    expect(pilot.hull!.saved!.weapons.map((w) => w.id)).toEqual(['pistol'])
    expect(pilot.ext).not.toHaveProperty('test_hull')
    expect(game.state.reports.at(-1)!.timeline.some((b) => b.tag === 'hull' && b.data?.mount === true)).toBe(true)
    roundTrip(game, '機體掛著')
    expect(game.battle!.units.f1!.hull!.saved!.weapons[0]!.id).toBe('pistol')
    game.battleNext({ anyone: true })
    roundTrip(game, '打了一步')
    const r = playOut(game)
    expect(['win', 'lose']).toContain(r.outcome)
    for (const u of Object.values(game.battle!.units)) expect(u.hull).toBeUndefined()
    expect(game.battle!.units.f1!.weapons[0]!.id).toBe('pistol')
  })

  it('戰鬥的快照：打掉一些耐久之後重來這一場（retryBattle），回到開打前、重新開打時照樣掛上滿的機體', () => {
    const { game } = makeBattleGame({ battle: { ...BATTLE_SETUPS.hull_duel(), foes: [raw(hullPilot(1, { mount: { hp: { now: 500, max: 500 } } }))] }, seed: 9 })
    let guard = 0
    while (game.battle!.units.f1!.hull!.hp.now === 500 && guard++ < 50) game.battleNext({ anyone: true })
    expect(game.battle!.units.f1!.hull!.hp.now).toBeLessThan(500)
    expect(game.retryBattle()).toBeNull()
    const pilot = game.battle!.units.f1!
    expect(pilot.hull!.hp.now).toBe(500)
    expect(pilot.weapons.map((w) => w.id)).toEqual(['mech_gun'])
    expect(pilot.hull!.saved!.weapons.map((w) => w.id)).toEqual(['pistol'])
  })
})

describe('沒有機體的單位不變', () => {
  it('一般遭遇打完：沒有任何 hull 的拍子、沒有 hull 的掛點被呼叫', () => {
    const calls: string[] = []
    const watch: Feature = { id: 'watch_hull', install: (k) => { for (const n of ['hull.mount', 'hull.end', 'hull.hit', 'hull.break'] as const) k.battle.on(n, 'watch_hull', () => { calls.push(n) }) } }
    const { game } = makeBattleGame({ battle: 'encounter', features: [TEST_COMBAT, watch], seed: 2 })
    playOut(game)
    expect(calls).toEqual([])
    expect(game.state.reports.flatMap((r) => r.timeline).some((b) => b.tag === 'hull')).toBe(false)
  })

  it('enemyUnit 的單位沒有機體：hullBlock 是 null', () => {
    const u = { ...enemyUnit('elite'), id: 'f1', side: 'foe', slot: 1, initiative: 0 } as BattleUnit
    expect(hullBlock(u, { tags: ['weapon_attack'] })).toBeNull()
  })
})
