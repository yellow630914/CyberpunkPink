// 驗收測試：dev/work/0em-part-stats.md（零件的數值鍵轉被動效果；dev/adr/0114；不變式 3118～3122）。
// 規格：ITEMS 2.13 節（屬性的詞對 stats 的鍵）、2.5 節（致動器「用那條肢體的體格類檢定」）、2.12 節（隱匿 +1＝隱匿的檢定）；
//       CRAFTING 5.2 節（親和＝相關基本功的檢定）、5.5 節與 CORE_RULES 7.4 節（份量：一類檢定 +2＝1 格、先攻 +3＝1 格）。
// 這一份只用核心：對照表 partStatEffects、一類一件的 best（pickBest、登錄表的 build、passiveProblems）。用正式包量的在 tests/features/0em-part-stats.test.ts。

import { describe, expect, it } from 'vitest'
import type { Feature, Kernel, PassiveEffect, PassiveSource } from '../../src'
import {
  AFFINITY_CHECK_SKILLS, BODY_CHECK, CONCEAL_CHECK, PART_STAT_CHECKS, PART_STAT_KEYS, PART_STAT_MODS, PART_STAT_STATS, PART_STAT_UNREAD, PERCEPTION_CHECK,
  createKernel, partBestKey, partStatEffects, passiveProblems, pickBest,
} from '../../src'
import { makeState } from '../../src/testkit'

type Box = Partial<Record<PassiveSource, PassiveEffect[]>>
const sources = (box: Box): Feature => ({
  id: 'test_sources',
  install(k: Kernel) {
    for (const s of ['cyber', 'gear', 'drug'] as const) k.passives.register('test', s, () => box[s] ?? [])
  },
})
const world = (box: Box) => {
  const k = createKernel([sources(box)])
  k.strict = true
  return { k, state: makeState() }
}
const total = (parts: Array<{ value: number }>) => parts.reduce((s, p) => s + p.value, 0)

describe('0em 對照表：零件的數值鍵 → 被動效果（ITEMS 2.13 節）', () => {
  it('每一個鍵換成哪一種被動效果；檢定與先攻帶 best（一類一件），全身的硬體規格不帶', () => {
    const got = partStatEffects({
      stats: {
        check_body: 4, check_perception: 2, conceal: 1, skill_investigate: 1, initiative: 3,
        tolerance: 20, sensitivity: -15, load_max: 4, sync_cap: 1, echo_cap: 1, carry: 1, load_hurt_mult: 0.1,
      },
    })
    expect(got).toEqual([
      { check: { attrs: ['body'] }, amount: 4, best: 'part:check_body' },
      { check: { skills: ['investigate', 'streetwise'], tags: ['perception'] }, amount: 2, best: 'part:check_perception' },
      { check: { skills: ['stealth'] }, amount: 1, best: 'part:conceal' },
      { check: { skills: ['investigate'] }, amount: 1, best: 'part:skill_investigate' },
      { mod: 'initiative', amount: 3, best: 'part:initiative' },
      { stat: 'bridge_tolerance', amount: 20 },
      { stat: 'bridge_sensitivity', amount: -15 },
      { stat: 'load_cap', amount: 4 },
      { stat: 'sync_cap_bonus', amount: 1 },
      { stat: 'afterglow_cap', amount: 1 },
      { stat: 'carry_level', amount: 1 },
      { mod: 'load_taken_pct', amount: 10 },
    ])
  })

  it('不是橋的親和：一類一筆，加在那一類相關基本功的檢定上（CRAFTING 5.2 節；暫定的對照 AFFINITY_CHECK_SKILLS）', () => {
    expect(AFFINITY_CHECK_SKILLS).toEqual({ meat: ['firearms', 'piloting'], net: ['interface'], social: ['negotiate', 'seduce'], media: ['perform'] })
    expect(partStatEffects({ affinity: { meat: 1, net: 0, social: 2, media: 1 } })).toEqual([
      { check: { skills: ['firearms', 'piloting'] }, amount: 1, best: 'part:affinity:meat' },
      { check: { skills: ['negotiate', 'seduce'] }, amount: 2, best: 'part:affinity:social' },
      { check: { skills: ['perform'] }, amount: 1, best: 'part:affinity:media' },
    ])
  })

  it('橋（affinity: false）：親和是容量，不換成檢定；數值鍵照換', () => {
    expect(partStatEffects({ stats: { tolerance: 15, sensitivity: -15 }, affinity: { meat: 3, social: 1 } }, { affinity: false })).toEqual([
      { stat: 'bridge_tolerance', amount: 15 },
      { stat: 'bridge_sensitivity', amount: -15 },
    ])
  })

  it('label 給了每一筆都帶；0、不是數字的、別的功能讀的鍵（armor、sink、damage……）、沒有機制的鍵都不列', () => {
    const got = partStatEffects({ stats: { armor: 2, sink: -1, damage: 1, weight: -1, style: 2, charge: 1, output: 0.5, firewall: 1, ram_max: 2, check_body: 0, conceal: 'x', initiative: Number.NaN, skill_: 1 } }, { label: '某一件' })
    expect(got).toEqual([])
    expect(partStatEffects({ stats: { conceal: -1 } }, { label: '瓦楞' })).toEqual([{ check: { skills: ['stealth'] }, amount: -1, best: 'part:conceal', label: '瓦楞' }])
  })

  it('取整：檢定、先攻、衍生數值往 0 捨；受到的感載 ×100 四捨五入（−0.15 → −15）', () => {
    expect(partStatEffects({ stats: { check_body: 1.5, initiative: -2.5, tolerance: 7.9, load_hurt_mult: -0.15 } })).toEqual([
      { check: { attrs: ['body'] }, amount: 1, best: 'part:check_body' },
      { mod: 'initiative', amount: -2, best: 'part:initiative' },
      { stat: 'bridge_tolerance', amount: 7 },
      { mod: 'load_taken_pct', amount: -15 },
    ])
    // 捨掉之後是 0 的不列
    expect(partStatEffects({ stats: { check_body: 0.5, load_hurt_mult: 0.001 } })).toEqual([])
  })

  it('回傳的 check 是新的陣列（改了不會動到表）', () => {
    const [e] = partStatEffects({ stats: { check_perception: 1 } })
    ;(e as { check: { skills: string[] } }).check.skills.push('brawl')
    expect(PERCEPTION_CHECK.skills).toEqual(['investigate', 'streetwise'])
    expect(partStatEffects({ stats: { check_perception: 1 } })[0]).toMatchObject({ check: { skills: ['investigate', 'streetwise'] } })
  })

  it('表的形狀：三張表的鍵不重疊；沒有接的鍵（PART_STAT_UNREAD）不在表裡；分組鍵是 part:<鍵>', () => {
    expect(PART_STAT_CHECKS).toEqual({ check_body: BODY_CHECK, check_perception: PERCEPTION_CHECK, conceal: CONCEAL_CHECK })
    expect(Object.keys(PART_STAT_STATS)).toEqual(['tolerance', 'sensitivity', 'load_max', 'sync_cap', 'echo_cap', 'carry', 'heat_drive_pct'])
    expect(PART_STAT_MODS).toEqual({ initiative: { mod: 'initiative', scale: 1, best: true }, load_hurt_mult: { mod: 'load_taken_pct', scale: 100, best: false } })
    expect(new Set(PART_STAT_KEYS).size).toBe(PART_STAT_KEYS.length)
    for (const key of PART_STAT_UNREAD) expect(PART_STAT_KEYS).not.toContain(key)
    expect(partBestKey('check_body')).toBe('part:check_body')
  })
})

describe('0em best：一類一件（同一個 best 的正值只算最大的一筆；負值都算）', () => {
  it('pickBest：正值留最大的（一樣大留先來的）、負值與沒寫 best 的都留、順序不變；沒有 best 時原樣回傳', () => {
    const list = [
      { id: 'a', best: 'x', amount: 2 },
      { id: 'b', amount: 5 },
      { id: 'c', best: 'x', amount: 4 },
      { id: 'd', best: 'x', amount: -1 },
      { id: 'e', best: 'y', amount: 3 },
      { id: 'f', best: 'x', amount: 4 },
      { id: 'g', best: 'y', amount: 3 },
    ]
    expect(pickBest(list).map((e) => e.id)).toEqual(['b', 'c', 'd', 'e'])
    const none = [{ amount: 1 }, { amount: 2 }]
    expect(pickBest(none)).toBe(none)
  })

  it('登錄表：不同來源（義體、裝備）給同一個 best，checkParts 只算最高的那一件；代價（負值）每一件都算', () => {
    const box: Box = {
      cyber: partStatEffects({ stats: { check_body: 2 } }, { label: '左臂' }).concat(partStatEffects({ stats: { check_body: 4 } }, { label: '右臂' })),
      gear: partStatEffects({ stats: { check_body: 4, conceal: -1 } }, { label: '動力甲' }).concat(partStatEffects({ stats: { conceal: -2 } }, { label: '撬棍' })),
    }
    const { k, state } = world(box)
    const body = k.passives.checkParts(state, 'pc', { skill: 'brawl', tags: [], attr: 'body' })
    // 一樣大（右臂 4、動力甲 4）留先登記的：cyber 在 gear 之前
    expect(body).toEqual([{ label: '右臂', value: 4, source: 'cyber' }])
    const stealth = k.passives.checkParts(state, 'pc', { skill: 'stealth', tags: [], attr: 'reflex' })
    expect(total(stealth)).toBe(-3)
    expect(stealth).toHaveLength(2)
  })

  it('不同的 best 各算各的；沒寫 best 的（藥、別的功能）照疊；全身的硬體規格（耐受、受到的感載）逐件相加', () => {
    const box: Box = {
      cyber: [
        ...partStatEffects({ stats: { check_body: 2, tolerance: 10, load_hurt_mult: 0.1 } }, { label: '腿' }),
        ...partStatEffects({ stats: { check_body: 4, tolerance: 20, load_hurt_mult: 0.1 } }, { label: '手' }),
        ...partStatEffects({ affinity: { social: 2 } }, { label: '外皮' }),
      ],
      gear: partStatEffects({ affinity: { social: 2 }, stats: { skill_seduce: 1 } }, { label: '修女服' }),
      drug: [{ check: { attrs: ['body'] }, amount: 2, label: '興奮劑' }],
    }
    const { k, state } = world(box)
    expect(total(k.passives.checkParts(state, 'pc', { skill: 'brawl', tags: [], attr: 'body' }))).toBe(6)
    // 誘惑：社交親和（一類一件，2）＋單一基本功 skill_seduce（另一組，1）
    expect(total(k.passives.checkParts(state, 'pc', { skill: 'seduce', tags: [], attr: 'charm' }))).toBe(3)
    expect(total(k.passives.parts(state, 'pc', 'stat', 'bridge_tolerance'))).toBe(30)
    expect(total(k.passives.modParts(state, 'pc', 'load_taken_pct'))).toBe(20)
  })

  it('負的最大值不會被挑掉：只有代價的時候全部照算', () => {
    const { k, state } = world({ cyber: [{ check: { skills: ['stealth'] }, amount: -1, best: 'part:conceal' }, { check: { skills: ['stealth'] }, amount: -1, best: 'part:conceal' }] })
    expect(total(k.passives.checkParts(state, 'pc', { skill: 'stealth', tags: [] }))).toBe(-2)
  })

  it('passiveProblems：best 是文字才合格；unit_tag 不能寫 best', () => {
    const k = createKernel([])
    const p = (e: unknown) => passiveProblems(k, e).join('｜')
    expect(p({ check: { attrs: ['body'] }, amount: 1, best: 'part:check_body' })).toBe('')
    expect(p({ stat: 'load_cap', amount: 1, best: 'x' })).toBe('')
    expect(p({ check: { attrs: ['body'] }, amount: 1, best: 3 })).toContain('best')
    expect(p({ check: { attrs: ['body'] }, amount: 1, best: '' })).toContain('best')
    expect(p({ unit_tag: 'x', best: 'y' })).toContain('沒有 best 這個欄位')
  })
})
