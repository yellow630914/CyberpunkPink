// 驗收測試：工單 0kq-L（敵人低血大招接上）。用正式基本包（engine/packs/base/pack.json）：（不變式 3984）
//   名冊的低血大招已轉成 enemy: true 的技能、敵人的 signature 引用它們；挑一隻有低血大招的敵人，
//   生命掉到 40% 以下它的大招才進候選（分數 +1）、用得出來、用過不再出現（M1b-enemy-moves 的低血大招規則，這裡用真資料）。
// 資料出處：tools/import/dict/enemy_lowhp.json（名冊 ENEMY_ROSTER 各敵人的「低血大招」；轉換器 tools/import/enemy_lowhp.py）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { ContentPack } from '../../src'
import { BattleRun, aiStep, performAction, readyFeatures } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import type { Arena } from '../helpers/battle'
import { netAvatar } from '../../src/testkit'
import { arena, one, raw } from '../helpers/battle'

vi.setConfig({ testTimeout: 280_000 })

type Rec = Record<string, unknown>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as ContentPack & { content: Record<string, Rec[]> }
const ENEMIES = FORMAL.content.enemy as Array<Rec & { id: string; signature?: Array<string | { name: string; text: string }> }>
const ABILITIES = new Map((FORMAL.content.ability as Rec[]).map((a) => [a.id as string, a]))
/** 轉不出來、照名冊原文留 { name, text } 的低血大招（dict/enemy_lowhp.json 的 unconverted；out/enemy_lowhp.unresolved.json） */
const UNCONVERTED = ['en_bs_warden', 'en_deep_vortex', 'en_nm_fx_eliza_1']
const dice = (...v: number[]) => [...v, ...Array(150).fill(1)]

describe('名冊的低血大招進了正式包（資料）', () => {
  it('每一筆名字以「低血大招」開頭的招牌行動不是改成引用（enemy: true 的技能），就是在轉不出來的清單裡', () => {
    const left = ENEMIES.flatMap((e) => (e.signature ?? []).filter((s) => typeof s !== 'string' && s.name.startsWith('低血大招')).map(() => e.id))
    expect([...new Set(left)].sort()).toEqual([...UNCONVERTED].sort())
  })
  it('引用的能力查得到、標了 enemy、是主動、低血才解開（ai.unlock: low），名字與說明是名冊的原文', () => {
    const refs = ENEMIES.flatMap((e) => (e.signature ?? []).filter((s): s is string => typeof s === 'string' && s.startsWith('ab_lowhp_')))
    expect(refs.length).toBeGreaterThanOrEqual(70)
    for (const id of new Set(refs)) {
      const ab = ABILITIES.get(id)
      expect(ab, id).toBeTruthy()
      expect(ab!.enemy, id).toBe(true)
      expect(typeof ab!.name).toBe('string')
      expect(String(ab!.text).length, id).toBeGreaterThan(10)
      if (id === 'ab_lowhp_stubborn_hp') { expect(ab!.kind).toBe('reaction'); continue }
      expect(ab!.kind, id).toBe('active')
      expect(ab!.ai, id).toMatchObject({ unlock: 'low' })
      expect(ab!.meat || ab!.net, id).toBeTruthy()
    }
  })
  it('同一段原文的敵人（基準敵人與它的具名敵人）共用同一個能力', () => {
    const sig = (id: string) => ENEMIES.find((e) => e.id === id)!.signature!.filter((s): s is string => typeof s === 'string')
    expect(sig('en_rouge_redpole')).toContain('ab_lowhp_knife_mountain')
    expect(sig('en_nm_fc_rouge_1')).toContain('ab_lowhp_knife_mountain')
    expect(sig('en_nm_rg_onemore_1')).toContain('ab_lowhp_open_late')
    expect(sig('en_sweetheart_chef')).toContain('ab_lowhp_open_late')
  })
})

describe('低血大招：真資料的敵人（堂口的紅棍「刀山」）生命掉到一半以下才進候選、用得出來、用過不再出現', () => {
  const ID = 'ab_lowhp_knife_mountain'
  const world = (): Arena => arena(
    { mode: 'meat', grade: 3, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [raw(one({ weapon: 'pistol' }, 1)), raw(one({ weapon: 'pistol' }, 2))] as never, foes: [{ from: 'enemy', id: 'en_rouge_redpole', grade: 3 }] as never },
    allFeatures(),
    (k) => {
      k.content.loadPack(RULES_PACK as never)
      k.content.loadPack(FORMAL as never)
      readyFeatures(k)
    },
  )
  const boss = () => {
    const a = world()
    const b = a.foe(1)
    b.hp!.max = 100
    b.hp!.now = 100
    b.uses['turn:ai_moved'] = 1
    return { a, b, def: a.k.battle.getAction(ID)! }
  }
  const skillBeats = (r: BattleRun) => r.beats.filter((x) => x.tag === 'skill' && (x.data as Rec | undefined)?.ability === ID)

  it('敵人身上裝著那個能力，行動登錄了，分數 3（解開後 +1）', () => {
    const { a, b, def } = boss()
    expect((b.ext.abilities as { equipped: string[] }).equipped).toContain(ID)
    expect(def).toBeTruthy()
    expect(def.has!(a.run(), b)).toBe(true)
  })
  it('生命 41% 時不在候選裡，40% 時在、分數 4', () => {
    const { a, b, def } = boss()
    b.hp!.now = 41
    expect(def.aiScore!(a.run(), b, a.ally(1))).toBeNull()
    b.hp!.now = 40
    expect(def.aiScore!(a.run(), b, a.ally(1))).toBe(4)
  })
  it('生命掉到 40% 以下時 AI 用得出來（行動點照扣、連打三次），用過之後 aiScore 是 null、也不再被挑', () => {
    const { a, b, def } = boss()
    b.hp!.now = 30
    const ap = b.ap.now
    const r = a.run(dice(0, 0, 15))
    expect(aiStep(r, b)).toBe(true)
    expect(skillBeats(r).length).toBeGreaterThan(0)
    expect(b.ap.now).toBe(ap - 2)
    expect(b.uses[ID]).toBe(1)
    // 連續近戰攻擊三次：每一擊記一拍（命中、要害或失手），標籤帶「刀山」
    expect(r.beats.filter((x) => x.text.includes('刀山') && x.tag !== 'skill').length).toBe(3)
    expect(def.aiScore!(a.run(), b, a.ally(1))).toBeNull()
    expect(def.blocks!(a.run(), b)).toEqual(['這一場已經用過了。'])
  })
  it('生命還滿時 AI 不會用它（不管骰面）', () => {
    const { a, b } = boss()
    const r = a.run(dice(0, 0, 15))
    aiStep(r, b)
    expect(skillBeats(r)).toEqual([])
  })
})

describe('每一個現實欄的低血大招都做得動（不丟錯、行動點照扣、記下一拍）', () => {
  const NET_KINDS = ['lace', 'program']
  const meatOnes = [...new Set(ENEMIES.flatMap((e) => (e.signature ?? []).filter((s): s is string => typeof s === 'string' && s.startsWith('ab_lowhp_') && !!ABILITIES.get(s)!.meat && s !== 'ab_lowhp_stubborn_hp').map((s) => `${s}|${e.id}`)))]
  const firstOf = new Map<string, string>()
  for (const x of meatOnes) { const [ab, en] = x.split('|') as [string, string]; if (!firstOf.has(ab) && !NET_KINDS.includes(String(ENEMIES.find((e) => e.id === en)!.kind))) firstOf.set(ab, en) }
  for (const [ab, en] of firstOf) {
    it(`${ab}（${en}）`, () => {
      const e = ENEMIES.find((x) => x.id === en) as unknown as Rec & { grades: number[] }
      const a = arena(
        { mode: 'meat', grade: e.grades[0]! as never, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [raw(one({ weapon: 'pistol' }, 1)), raw(one({ weapon: 'pistol' }, 2))] as never, foes: [{ from: 'enemy', id: en, grade: e.grades[0]! }, { from: 'enemy', id: 'en_hz_patrol', grade: e.grades[0]!, slot: 2 }] as never },
        allFeatures(),
        (k) => { k.content.loadPack(RULES_PACK as never); k.content.loadPack(FORMAL as never); readyFeatures(k) },
      )
      const b = a.foe(1)
      b.hp!.max = 100
      b.hp!.now = 30
      b.ap.now = b.ap.max = 8
      const def = a.k.battle.getAction(ab)!
      expect(def, ab).toBeTruthy()
      const score = def.aiScore!(a.run(), b, a.ally(1))
      expect(score, `${ab} 在 30% 生命時要進候選`).toBe(4)
      const target = def.aiTarget!(a.run(), b, a.ally(1))
      const r = a.run(dice(...Array(40).fill(10)))
      performAction(r, b, def, target, { action: def.id })
      expect(b.uses[ab]).toBe(1)
      expect(r.beats.some((x) => x.tag === 'skill')).toBe(true)
    })
  }
})

describe('每一個內海欄的低血大招都做得動（內海戰場、化身對它）', () => {
  const netOnes = new Map<string, string>()
  for (const e of ENEMIES) {
    const net = Array.isArray((e as Rec).constructs) && ((e as Rec).constructs as unknown[]).length > 0 || ['lace', 'program'].includes(String(e.kind))
    if (!net) continue
    for (const s of e.signature ?? []) if (typeof s === 'string' && s.startsWith('ab_lowhp_') && ABILITIES.get(s)!.net && !netOnes.has(s)) netOnes.set(s, e.id)
  }
  it('內海欄的能力一個以上', () => { expect(netOnes.size).toBeGreaterThan(5) })
  for (const [ab, en] of netOnes) {
    it(`${ab}（${en}）`, () => {
      const e = ENEMIES.find((x) => x.id === en) as unknown as Rec & { grades: number[] }
      const a = arena(
        { mode: 'net', grade: e.grades[0]! as never, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [raw(netAvatar(0)), raw(netAvatar(1))] as never, foes: [{ from: 'enemy', id: en, grade: e.grades[0]! }] as never },
        allFeatures(),
        (k) => { k.content.loadPack(RULES_PACK as never); k.content.loadPack(FORMAL as never); readyFeatures(k) },
      )
      const b = a.foe(1)
      b.ap.now = b.ap.max = 8
      if (b.pools.ram) b.pools.ram.now = b.pools.ram.max = 8
      if (b.hp) { b.hp.max = 100; b.hp.now = 30 } else b.layers = Math.max(0, b.layersMax - 1)
      const def = a.k.battle.getAction(ab)!
      expect(def, ab).toBeTruthy()
      const r = a.run(dice(...Array(40).fill(10)))
      const score = def.aiScore!(r, b, a.ally(1))
      expect(score, `${ab} 解開後要進候選`).toBe(4)
      const target = def.aiTarget!(r, b, a.ally(1))
      performAction(r, b, def, target, { action: def.id })
      expect(b.uses[ab]).toBe(1)
      expect(r.beats.some((x) => x.tag === 'skill')).toBe(true)
    })
  }
})
