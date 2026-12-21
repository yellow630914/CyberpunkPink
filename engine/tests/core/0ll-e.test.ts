// 驗收測試：0ll-E（r44 錯 9「用定點射擊射擊」；核心 core/battle/run.ts）。
// 紀錄的開頭「X 用〔武器〕〔動詞〕 Y：」：武器名本身已經以「射擊」「攻擊」結尾（敵人構裝的「定點射擊」「普通攻擊」、
// 技能 strike 臨時武器的名字是技能名，例如「要害射擊」）就不再接動詞，寫成「用定點射擊 Y」。
// 一般的武器名照舊（「用手槍射擊」「用電擊爪攻擊」）；opts.label 照舊優先，label 正好是「射擊」「攻擊」也一樣不重複。
// 打人、打無人機、無人機開火、現實與內海都走同一個開頭（strikeWords）。內容都是測試自帶的最小假資料；第四節讀正式包對照名字。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { BattleRun, BattleWeapon } from '../../src'
import { STRIKE_VERBS, strikeVerb, strikeWords, unitTag } from '../../src'
import { laceUnit, netAvatar, netWeapon, testWeapon } from '../../src/testkit'
import weaponClasses from '../../data/rules/weapon_classes.json'
import { arena, duel, foe, netArena, netDuel, one } from '../helpers/battle'

type Rec = Record<string, unknown>

/** 骰面：給的先出，之後都是 1。 */
const pad = (...v: number[]) => [...v, ...Array(80).fill(1)]
/** 某個攻擊者那一擊的開頭那一拍（命中、要害或落空）。 */
const headOf = (run: BattleRun, attacker: string) => run.beats.find((b) => b.data?.attacker === attacker && ['hit', 'crit', 'miss'].includes(b.tag ?? ''))!.text
/** 命中 30 的一把：名字、類別、射程照給的（距離 1～8 不加減）。 */
const named = (name: string, o: Partial<BattleWeapon> = {}): BattleWeapon => ({ ...testWeapon('pistol', 30), id: 'c1', name, range: [1, 8], ...o })
/** 重複的動詞。 */
const DOUBLED = /(射擊|攻擊)(射擊|攻擊)/

// ===================================================================================================================
// 一、strikeWords：武器名接動詞，名字已經寫了動作就不接
// ===================================================================================================================

describe('一、strikeWords', () => {
  it('動詞只有 strikeVerb 會回的兩個', () => {
    expect([...STRIKE_VERBS].sort()).toEqual(['射擊', '攻擊'].sort())
  })

  it('武器名以「射擊」「攻擊」結尾：不接動詞（不管 strikeVerb 這把是寫攻擊還是射擊）', () => {
    expect(strikeWords({ name: '定點射擊', traits: ['long'], range: [3, 7] })).toBe('定點射擊')
    expect(strikeWords({ name: '普通攻擊', traits: [], range: [2, 5] })).toBe('普通攻擊')
    // strikeVerb 回的是另一個字也一樣：「用普通攻擊射擊」「用定點射擊攻擊」都不寫
    expect(strikeVerb({ traits: [], range: [2, 5] })).toBe('射擊')
    expect(strikeWords({ name: '普通攻擊', traits: [], range: [2, 5] })).not.toMatch(DOUBLED)
    expect(strikeWords({ name: '定點射擊', traits: ['melee'], range: [1, 1] })).toBe('定點射擊')
    // 技能 strike 的臨時武器（名字是技能名）
    expect(strikeWords({ name: '要害射擊', traits: [], range: [1, 7] })).toBe('要害射擊')
    expect(strikeWords({ name: '飽和攻擊', traits: [], range: [1, 7] })).toBe('飽和攻擊')
  })

  it('一般的武器名照舊接 strikeVerb：手槍射擊、電擊爪攻擊、近戰刀攻擊；名字中間有「射擊」但不是結尾的也照接', () => {
    expect(strikeWords({ name: '手槍', traits: [], range: [1, 4] })).toBe('手槍射擊')
    expect(strikeWords({ name: '電擊爪', traits: [], range: [1, 2] })).toBe('電擊爪攻擊')
    expect(strikeWords({ name: '刀', traits: ['melee'], range: [1, 1] })).toBe('刀攻擊')
    expect(strikeWords({ name: '射擊手套', traits: [], range: [1, 8] })).toBe('射擊手套射擊')
  })

  it('label 優先：是「射擊」「攻擊」而名字已以其中一個結尾就不接；其他的 label 照接；名字正好以 label 結尾也不接', () => {
    expect(strikeWords({ name: '定點射擊', traits: [], range: [3, 7] }, '射擊')).toBe('定點射擊')
    expect(strikeWords({ name: '普通攻擊', traits: [], range: [2, 5] }, '射擊')).toBe('普通攻擊')
    expect(strikeWords({ name: '手槍', traits: [], range: [1, 4] }, '射擊')).toBe('手槍射擊')
    expect(strikeWords({ name: '電擊爪', traits: [], range: [1, 2] }, '射擊')).toBe('電擊爪射擊')
    expect(strikeWords({ name: '定點射擊', traits: [], range: [3, 7] }, '掃射')).toBe('定點射擊掃射')
    expect(strikeWords({ name: '普通攻擊', traits: [], range: [2, 5] }, '監視攻擊')).toBe('普通攻擊監視攻擊')
    expect(strikeWords({ name: '電擊爪', traits: [], range: [1, 2] }, '監視射擊')).toBe('電擊爪監視射擊')
    expect(strikeWords({ name: '一閃', traits: [], range: [1, 7] }, '一閃')).toBe('一閃')
  })
})

// ===================================================================================================================
// 二、現實戰鬥的紀錄
// ===================================================================================================================

describe('二、現實戰鬥：打人與打無人機的開頭', () => {
  it('敵人拿「定點射擊」打我方：「敵・砲台小兵 用定點射擊 你：」；我方的手槍照舊「用手槍射擊」', () => {
    const a = arena(duel([one({ evade: 0, weapons: [named('手槍')] })], [foe('minion', { name: '砲台小兵', evade: 0, weapons: [named('定點射擊', { class: 'rifle' })] })]))
    const run = a.run(pad(10, 3, 3, 3, 10))
    run.attack(a.foe(1), a.ally(1))
    run.attack(a.ally(1), a.foe(1))
    const foeHead = headOf(run, 'f1')
    expect(foeHead.startsWith(`敵・砲台小兵 用定點射擊 ${unitTag(a.ally(1))}：`)).toBe(true)
    expect(foeHead).not.toMatch(DOUBLED)
    expect(headOf(run, 'a1').startsWith(`${unitTag(a.ally(1))} 用手槍射擊 敵・砲台小兵：`)).toBe(true)
  })

  it('落空的那一拍也一樣：「用普通攻擊 你：沒打中。」', () => {
    const a = arena(duel([one({ evade: 99 })], [foe('minion', { name: '關卡小兵', weapons: [named('普通攻擊', { class: 'smg', range: [2, 5], hit: 0 })] })]))
    const run = a.run(pad(5))
    run.attack(a.foe(1), a.ally(1))
    expect(headOf(run, 'f1')).toBe(`敵・關卡小兵 用普通攻擊 ${unitTag(a.ally(1))}：沒打中。`)
  })

  it('label 是「射擊」（支援射擊、無人機開火的寫法）也不重複；label 是「掃射」照接', () => {
    const shot = named('定點射擊', { class: 'rifle' })
    const a = arena(duel([one({ weapons: [shot] })], [foe('minion', { evade: 0 })]))
    const run = a.run(pad(10, 3, 3, 3, 10, 3, 3, 3))
    run.attack(a.ally(1), a.foe(1), { weapon: shot, label: '射擊', spend: 0 })
    run.attack(a.ally(1), a.foe(1), { weapon: shot, label: '掃射', spend: 0 })
    const heads = run.beats.filter((b) => b.data?.attacker === 'a1' && ['hit', 'crit', 'miss'].includes(b.tag ?? '')).map((b) => b.text)
    expect(heads[0]!.startsWith(`${unitTag(a.ally(1))} 用定點射擊 敵・保全：`)).toBe(true)
    expect(heads[1]!.startsWith(`${unitTag(a.ally(1))} 用定點射擊掃射 敵・保全：`)).toBe(true)
  })

  it('打無人機（attackOverlay）：「用定點射擊 無人機：」；一般的鞭照舊「用鞭攻擊 無人機：」', () => {
    const shot = named('定點射擊', { class: 'rifle' })
    const whip = { ...testWeapon('knife', 30), id: 'whip', name: '鞭', class: 'whip', range: [1, 2] as [number, number], traits: ['pull'] }
    const a = arena(duel([one({ weapons: [shot, whip] })], [foe()]))
    const run = a.run(pad(10, 3, 3, 3, 10, 3, 3, 3))
    const o = run.addOverlay({ side: 'foe', slot: 1, kind: 'attack', name: '無人機', hp: { now: 99, max: 99 }, armor: 0, evade: 0 })
    run.attackOverlay(a.ally(1), o, { weapon: shot })
    run.attackOverlay(a.ally(1), o, { weapon: whip })
    const heads = run.beats.filter((b) => b.data?.overlay === o.id && b.data?.attacker === 'a1').map((b) => b.text)
    expect(heads[0]).toContain('用定點射擊 無人機：')
    expect(heads[0]).not.toMatch(DOUBLED)
    expect(heads[1]).toContain('用鞭攻擊 無人機：')
  })

  it('無人機、砲塔自己開火（overlayAttack，drones 的寫法帶 label「射擊」）：武器叫「定點射擊」寫「敵・砲塔 用定點射擊 你：」', () => {
    const a = arena(duel([one({ evade: 0 })], [foe()]))
    const run = a.run(pad(10, 3, 3, 3))
    const o = run.addOverlay({ side: 'foe', slot: 1, kind: 'turret', name: '砲塔', hp: { now: 99, max: 99 }, armor: 0, evade: 0, weapon: named('定點射擊', { class: 'rifle' }) })
    run.overlayAttack(o, a.ally(1), { spend: 0, label: '射擊' })
    const head = run.beats.find((b) => ['hit', 'crit', 'miss'].includes(b.tag ?? ''))!.text
    expect(head.startsWith(`敵・砲塔 用定點射擊 ${unitTag(a.ally(1))}：`)).toBe(true)
  })
})

// ===================================================================================================================
// 三、內海：同一套戰鬥、同一個開頭
// ===================================================================================================================

describe('三、內海戰鬥', () => {
  it('蕾絲的構裝叫「普通攻擊」：「敵・關卡小兵 用普通攻擊 化身：」；叫「攻擊構裝」的照舊「用攻擊構裝射擊」', () => {
    const a = netArena(netDuel([netAvatar(0, 1, { evade: 0 })], [laceUnit('minion', 1, { name: '關卡小兵', evade: 0, weapons: [netWeapon(30, 2, { name: '普通攻擊' })] })]))
    const run = a.run(pad(10, 3, 3, 10, 3, 3))
    run.attack(a.foe(1), a.ally(1))
    const foeHead = headOf(run, 'f1')
    expect(foeHead.startsWith(`敵・關卡小兵 用普通攻擊 ${unitTag(a.ally(1))}：`)).toBe(true)
    expect(foeHead).not.toMatch(DOUBLED)

    const b = netArena(netDuel([netAvatar(0, 1, { evade: 0 })], [laceUnit('minion', 1, { evade: 0 })]))
    const run2 = b.run(pad(10, 3, 3))
    run2.attack(b.foe(1), b.ally(1))
    expect(headOf(run2, 'f1').startsWith(`敵・雜兵蕾絲 用攻擊構裝射擊 ${unitTag(b.ally(1))}：`)).toBe(true)
  })
})

// ===================================================================================================================
// 四、正式包：敵人的武器、構裝名組出來的開頭沒有重複的動詞
// ===================================================================================================================

describe('四、正式包', () => {
  const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
  const classes = weaponClasses as unknown as Array<{ id: string; name: string; range: [number, number]; traits: string[] }>
  const classOf = (id: unknown) => classes.find((c) => c.id === id)

  it('敵人的 weapons、constructs 有名字的：照它的類別（射程、特性）組出來的字都沒有「射擊射擊」「攻擊攻擊」「射擊攻擊」「攻擊射擊」；砲台小兵、關卡小兵是「定點射擊」「普通攻擊」', () => {
    const doubled: string[] = []
    const seen: Record<string, string> = {}
    for (const e of FORMAL.content.enemy ?? []) {
      for (const key of ['weapons', 'constructs'] as const) {
        for (const w of (e[key] as Rec[] | undefined) ?? []) {
          if (typeof w.name !== 'string') continue
          const c = classOf(w.class)
          if (!c) continue
          const words = strikeWords({ name: w.name, traits: c.traits, range: c.range })
          seen[`${String(e.id)}:${w.name}`] = words
          if (DOUBLED.test(words)) doubled.push(`${String(e.id)} 的 ${w.name}：${words}`)
        }
      }
    }
    expect(doubled).toEqual([])
    expect(seen['en_game_turret:定點射擊']).toBe('定點射擊')
    expect(seen['en_game_grunt:普通攻擊']).toBe('普通攻擊')
  })

  it('規則表的武器類別名照舊接動詞（「手槍射擊」「近戰攻擊」），沒有重複', () => {
    for (const c of classes) {
      const words = strikeWords(c)
      expect(words).toBe(`${c.name}${strikeVerb(c)}`)
      expect(words).not.toMatch(DOUBLED)
    }
  })
})
