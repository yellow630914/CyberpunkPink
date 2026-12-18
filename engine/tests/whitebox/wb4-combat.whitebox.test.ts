// 白箱第 4 批（W4-14～W4-15）：features/combat 的效果 op 的退路（ops.ts 沒走到的分支：遮蔽落點、代幣、彈匣容量、餘韻上限、重創、順序、次數、擋下、回滿）
// 與格式檢查（VS、order、count、negate、detonate、implant）。
// 不變式：見 dev/work/whitebox-4.md（4060～4099）。
// 範圍：dev/work/whitebox-plan.md 第 4 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：COMBAT_SYSTEM 8.3～8.5（效果 op 與格式）；dev/adr/0015 第一節（格式檢查）、dev/adr/0051（代幣：偷取、反轉、引爆）、dev/adr/0126（次數與擋下）；
//       M7-DD4、M7-DD5、M7-skill-mech-a K1/K2/K5、M7-skill-keys K13、0go-9（回滿要說出來）、0km-W1 G6-h/G6-k。內容一律是測試自帶的假資料。

import { describe, expect, it } from 'vitest'
import type { BattleEffectSource, BattleTarget, BattleUnit, ContentPack, Kernel } from '../../src'
import { BattleBlocked } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { countKey } from '../../src/features/combat/ops'
import type { Arena } from '../helpers/battle'
import { TEST_STATUSES, arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, unknown>
const dice = (...v: number[]): number[] => [...v, ...Array(80).fill(1)]
const PACK: ContentPack = {
  id: 'wb4_combat',
  content: {
    battle_status: [
      ...TEST_STATUSES,
      { id: 'limb_hurt', name: '肢體受創', desc: '命中 −2。', mods: { hit: -2 }, until: 'battle_end', kind: 'wound' },
    ],
  },
} as unknown as ContentPack
const SKILL: BattleEffectSource = { kind: 'ability', id: 'sk_wb4', name: '白箱技能' }
const u = (id: string): BattleTarget => ({ unit: id })
const three = (prep: (k: Kernel) => void = () => {}): Arena =>
  arena(duel([one({ weapon: 'pistol' }), one({ weapon: 'smg' }, 2), one({ weapon: 'knife' }, 3)], [foe(), foe(), foe()]), [combatFeature], (k) => {
    k.content.loadPack(PACK)
    prep(k)
  })
function go(a: Arena, list: Rec[], target?: BattleTarget, o: { user?: BattleUnit; pick?: Rec; d?: number[] } = {}) {
  const run = a.run(o.d ?? dice())
  const last = run.effects(list, { user: o.user ?? a.ally(1), ...(target ? { target } : {}), source: SKILL, ...(o.pick ? { pick: o.pick } : {}) })
  return { run, last }
}
const probs = (a: Arena, e: Rec): string => a.k.battle.effectProblems([e as never]).join('\n')
const said = (run: { beats: Array<{ text?: string }> }): string => run.beats.map((b) => b.text ?? '').join('\n')

// ===================================================================================================================

describe('不變式 4073 效果的格式（COMBAT_SYSTEM 8.5；dev/adr/0015 第一節）', () => {
  const a = three()
  it.each([
    [{ op: 'check', attr: 'tech', vs: Number.POSITIVE_INFINITY }, /vs：要是有限的數字/],
    [{ op: 'check', attr: 'tech', vs: { firewall: true, evade: true } }, /只能寫一個/],
    [{ op: 'check', attr: 'tech', vs: { firewall: 1 } }, /firewall：要是 true/],
    [{ op: 'check', attr: 'tech', vs: { per_grade: 1 } }, /base/],
    [{ op: 'order', with: 'pick:x', to: 'last' }, /with、to：只能寫一個/],
    [{ op: 'order', act_next: true }, /act_next：只有 with（對調）用/],
    [{ op: 'count', key: 'k', at: 0, do: [] }, /at[\s\S]*要是 1 以上的整數[\s\S]*do[\s\S]*要是效果的陣列/],
    [{ op: 'count', key: 'k', at: 1, do: [{ op: 'heal', amount: 1 }], who: 'self' }, /who：count 不收/],
    [{ op: 'count', key: 'k', at: 1, do: [{ op: 'no_such_op' }] }, /do：/],
    [{ op: 'negate', odds: [3, 2] }, /odds/],
    [{ op: 'negate', who: 'self' }, /who：negate 不收/],
    [{ op: 'detonate', status: 'burn', kinds: ['dot'] }, /status、kinds：只能寫一個/],
    [{ op: 'implant', mode: 'boost', take: true }, /take：只有 mode 是 off 才能用/],
    [{ op: 'implant', mode: 'off', take: true, turns: 1 }, /take：已經是到戰鬥結束都失效/],
    [{ op: 'cover', levels: 1, rounds: 1, until: 'own_turn_end' }, /rounds、until 只能寫一個/],
    [{ op: 'status', status: 'stunned', aim: 'pick:' }, /aim 要是 user、attacker 或 pick:<鍵>/],
  ])('%j', (e, re) => {
    expect(probs(a, e)).toMatch(re)
  })

  it('countKey：turn: 開頭記成每回合清掉的鍵、其餘記成整場的鍵（dev/adr/0126）', () => {
    expect(countKey('turn:x')).toBe('turn:count:x')
    expect(countKey('x')).toBe('count:x')
  })
})

// ===================================================================================================================

describe('不變式 4074 效果 op 的退路：做不到就什麼都不做、不丟錯（COMBAT_SYSTEM 8.3、8.4）', () => {
  it('heal：生命已經滿的說出來「生命已經是滿的，沒有回復」（0go-9）', () => {
    const a = three()
    const { run } = go(a, [{ op: 'heal', amount: 3 }], u('a2'))
    expect(said(run)).toMatch(/生命已經是滿的，沒有回復/)
  })

  it('mag_cap：手上的武器沒有彈匣（刀）什麼都不做；到上限 4 之後不再加（M7-skill-mech-a）', () => {
    const a = three()
    const knife = a.ally(3)
    const before = JSON.stringify(knife.weapons ?? null)
    go(a, [{ op: 'mag_cap', amount: 2 }], u('a3'))
    expect(JSON.stringify(knife.weapons ?? null)).toBe(before)
    const gunner = a.ally(1)
    const w = (gunner.weapons ?? []).find((x) => x.mag)
    expect(w?.mag).toBeDefined()
    if (!w?.mag) return
    const start = w.mag.max
    go(a, [{ op: 'mag_cap', amount: 99 }], u('a1'))
    const max1 = w.mag.max
    expect(max1).toBe(Math.max(4, start))
    go(a, [{ op: 'mag_cap', amount: 1 }], u('a1'))
    expect(w.mag.max).toBe(max1)
    expect(w.mag.max).toBeLessThanOrEqual(Math.max(4, max1))
  })

  it('layers_max：沒有承受層數的（沒有 load）不動；減到比現有的少時現有的跟著降；min 擋住下限（COMBAT_SYSTEM 8.4）', () => {
    const a = three()
    const x = a.ally(1)
    expect(x.load).toBeTruthy()
    if (!x.load) {
      const before = x.layersMax
      go(a, [{ op: 'layers_max', amount: 2 }], u('a1'))
      expect(x.layersMax).toBe(before)
      return
    }
    x.layers = x.layersMax
    const { run } = go(a, [{ op: 'layers_max', amount: -1 }], u('a1'))
    expect(x.layers).toBe(x.layersMax)
    expect(said(run)).toMatch(/能承受的餘韻 −1 層/)
    const floor = x.layersMax
    go(a, [{ op: 'layers_max', amount: -99, min: floor }], u('a1'))
    expect(x.layersMax).toBe(floor)
  })

  it('layers_max：沒有承受層數（load）的人不動（COMBAT_SYSTEM 8.4）', () => {
    const a = three()
    const x = a.ally(2) as BattleUnit & { load?: unknown }
    delete x.load
    const before = x.layersMax
    const { run } = go(a, [{ op: 'layers_max', amount: 2 }], u('a2'))
    expect(x.layersMax).toBe(before)
    expect(said(run)).not.toMatch(/能承受的餘韻/)
  })

  it('cover：at 指到的 pick 不是數字什麼都不做；at 的 side: foe 落在對方那一格（M7-skill-keys K13）', () => {
    const a = three()
    const before = JSON.stringify(a.battle.cover)
    go(a, [{ op: 'cover', levels: 1, at: 'cell' }], undefined, { pick: { cell: 'x' } })
    expect(JSON.stringify(a.battle.cover)).toBe(before)
    go(a, [{ op: 'cover', levels: 1, at: 'cell', side: 'foe' }], undefined, { pick: { cell: 2 } })
    expect(JSON.stringify(a.battle.cover)).not.toBe(before)
    expect(JSON.stringify(a.battle.cover.foe)).not.toBe(JSON.stringify(JSON.parse(before).foe))
  })

  it('cover：levels 0 什麼都不做；負的降那一格（落在目標單位那一格）', () => {
    const a = three()
    go(a, [{ op: 'cover', levels: 2 }], u('f2'))
    const mid = JSON.stringify(a.battle.cover)
    go(a, [{ op: 'cover', levels: 0 }], u('f2'))
    expect(JSON.stringify(a.battle.cover)).toBe(mid)
    go(a, [{ op: 'cover', levels: -1 }], u('f2'))
    expect(JSON.stringify(a.battle.cover)).not.toBe(mid)
  })

  it('field：已經是那個值就不再說；關掉時說「燈亮了」（COMBAT_SYSTEM 8.4 場地）', () => {
    const a = three()
    const r1 = go(a, [{ op: 'field', key: 'dark' }]).run
    expect(said(r1)).toMatch(/場上的燈滅了/)
    const r2 = go(a, [{ op: 'field', key: 'dark', value: true }]).run
    expect(said(r2)).not.toMatch(/燈滅了/)
    const r3 = go(a, [{ op: 'field', key: 'dark', value: false }]).run
    expect(said(r3)).toMatch(/燈亮了，黑暗散去/)
  })

  it('order：with 選到自己或沒選擋「要選另一個人來對調行動的順序」（M7-DD5）', () => {
    const a = three()
    expect(() => go(a, [{ op: 'order', with: 'mate' }], u('a1'), { pick: { mate: 'a1' } })).toThrow(BattleBlocked)
    expect(() => go(a, [{ op: 'order', with: 'mate' }], u('a1'), { pick: {} })).toThrow(/要選另一個人來對調行動的順序/)
  })

  it('order：with 選另一個人對調順序；pick 也可以是 { unit }（M7-DD5）', () => {
    const a = three()
    const before = [...a.battle.order]
    go(a, [{ op: 'order', with: 'mate' }], u('a1'), { pick: { mate: { unit: 'a2' } } })
    const after = a.battle.order
    expect(after.indexOf('a1')).toBe(before.indexOf('a2'))
    expect(after.indexOf('a2')).toBe(before.indexOf('a1'))
  })

  it('count：還沒到 at 不做；剛好第 at 次做 do；之後不再做（0km-W1 G6-h；dev/adr/0126）', () => {
    const a = three()
    // do 用場地的開關看有沒有做（傷害會被護甲吃掉，不好當指標）
    const fx = [{ op: 'count', key: 'wb4', at: 2, do: [{ op: 'field', key: 'dark', value: true }] }]
    go(a, fx, u('f1'))
    expect(a.battle.field.dark).toBeFalsy()
    go(a, fx, u('f1'))
    expect(a.battle.field.dark).toBe(true)
    a.battle.field.dark = false
    go(a, fx, u('f1'))
    expect(a.battle.field.dark).toBe(false)
    expect(a.ally(1).uses['count:wb4']).toBe(3)
  })

  it('count：do 是空的只數不做（0km-W1 G6-h）', () => {
    const a = three()
    go(a, [{ op: 'count', key: 'empty', at: 1, do: [] }], u('f1'))
    expect(a.ally(1).uses['count:empty']).toBe(1)
  })

  it('negate：不在 on_attacked 裡（沒有正在打的一擊）last.ok 是 false（0km-W1 G6-k）', () => {
    const a = three()
    const { last } = go(a, [{ op: 'negate', odds: [1, 3] }], u('a1'))
    expect(last.ok).toBe(false)
    expect(go(a, [{ op: 'negate' }], u('a1')).last.ok).toBe(false)
  })

  it('steal、flip、detonate：落在的人倒下或沒有可動的代幣時 last.ok 是 false（dev/adr/0051）', () => {
    const a = three()
    expect(go(a, [{ op: 'steal' }], u('f1')).last.ok).toBe(false)
    expect(go(a, [{ op: 'flip', kinds: ['buff'] }], u('f1')).last.ok).toBe(false)
    expect(go(a, [{ op: 'detonate', status: 'no_such' }], u('f1')).last.ok).toBe(false)
    expect(go(a, [{ op: 'detonate', pct: 50 }], u('f1')).last.ok).toBe(false)
    // 偷自己：不做
    expect(go(a, [{ op: 'steal' }], u('a1')).last.ok).toBe(false)
  })

  it('wound：沒有醫療功能時自己處理：重的降成輕的、clear 全部清掉，各說一句（COMBAT_SYSTEM 8.4 重創）', () => {
    const a = three()
    const x = a.foe(1)
    x.wounds.limb = 2
    x.wounds.torso = 1
    const r1 = go(a, [{ op: 'wound', mode: 'treat' }], u('f1')).run
    expect(x.wounds.limb).toBe(1)
    expect(x.wounds.torso).toBeUndefined()
    expect(said(r1)).toMatch(/傷勢減輕了，只剩輕傷/)
    const r2 = go(a, [{ op: 'wound', mode: 'clear', part: 'limb' }], u('f1')).run
    expect(x.wounds.limb).toBeUndefined()
    expect(said(r2)).toMatch(/傷處理好了/)
  })

  it('revive、out：落在替身（stand-in）或沒有單位時不做；out 照 how 記成逃走（COMBAT_SYSTEM 8.4）', () => {
    const a = three()
    go(a, [{ op: 'out', how: 'fled' }], u('f3'))
    expect(a.foe(3).out).toBe('fled')
    go(a, [{ op: 'revive', hp: 2 }])
    expect(a.foe(3).out).toBe('fled')
  })
})
