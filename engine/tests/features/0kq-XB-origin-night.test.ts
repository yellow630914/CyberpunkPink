// 驗收測試：0kq-XB B 組（角色）——出身（歡場、櫻町）、夜課的延伸與「深」欄。不變式（3997～4003）見 dev/work/0kq-XB.md。
// 內容一律是正式包（engine/packs/base/pack.json）與正式的規則表。
//   一、出身：歡場開局扮相 1 級、四十二番街豔名 +10；櫻町扮相 1 級、櫻町豔名 +5；其他出身沒有。
//   二、夜課延伸十列：每列都有 outside（引擎寫得出），六列是用現有的衍生數值與修正近似的替代效果，真的生效。
//   三、夜課「深」欄：一手一個、落款、纏身、多長一個、都可以有小幅度的加成；膝上、綁縛、69、靠牆、看我穿這樣沒有 deep（那一格是「—」）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { Game, meterOf, readyFeatures } from '../../src'
import type { Kernel } from '../../src'
import { CORE_PACK, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport } from '../../src/features/creation'
import { featureMods } from '../../src/features/abilities/mods'
import { makeGame } from '../../src/testkit'
import { arena, duel, foe, one } from '../helpers/battle'
import { draftFor, listOf, packContent } from '../helpers/0cs-pack'
import type { Rec } from '../helpers/0cs-pack'

const DOC = readFileSync(fileURLToPath(new URL('../../../docs/content/NIGHT_LESSONS.md', import.meta.url)), 'utf8')

// ======================================================================
// 一、出身
// ======================================================================

describe('0kq-XB 一：出身歡場與櫻町的扮相與豔名', () => {
  const start = (origin: string): Game => {
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: packContent() }] as never, strict: true, ai: { ai: 0 } } as never)
    g.newGame({ seed: 5, setup: (state, k) => buildCreationReport(k, state, draftFor(g, { origin })) })
    return g
  }
  const costume = (g: Game): number => ((g.state.actors[g.state.pc!]!.ext.tendency as Rec | undefined)?.axes as Rec | undefined)?.costume ?? 0
  const fame = (g: Game, district: string): number => meterOf(g.k as Kernel, g.state, 'fame', district)

  it('資料：兩個出身多了 tendency 與 fame，class_note 沒有「（未生效）」；其他出身沒有這兩欄', () => {
    const o = new Map(listOf('origin').map((x) => [x.id as string, x]))
    expect(o.get('pleasure')).toMatchObject({ tendency: { axes: { costume: 1 } }, fame: { kabuki42: 10 }, class_note: '扮相 1 級、四十二番街的豔名 +10' })
    expect(o.get('sakura')).toMatchObject({ tendency: { axes: { costume: 1 } }, fame: { sakuramachi: 5 }, class_note: '扮相 1 級、櫻町的豔名 +5' })
    for (const id of ['hive', 'corp', 'nomad', 'oldport', 'under']) {
      expect(o.get(id)!.tendency, id).toBeUndefined()
      expect(o.get(id)!.fame, id).toBeUndefined()
    }
    expect(JSON.stringify([...o.values()])).not.toContain('未生效')
  })
  it('規則表（CORE_PACK）的出身只有 tendency、沒有 fame：只載 CORE_PACK 的世界（沒有街區）載得進去；fame 只進正式包', () => {
    const o = new Map(((CORE_PACK.content as Rec).origin as Rec[]).map((x) => [x.id as string, x]))
    expect(o.get('pleasure')).toMatchObject({ tendency: { axes: { costume: 1 } } })
    expect(o.get('sakura')).toMatchObject({ tendency: { axes: { costume: 1 } } })
    for (const e of o.values()) expect(e.fame, e.id as string).toBeUndefined()
    expect(() => new Game({ features: allFeatures(), content: [CORE_PACK] })).not.toThrow()
  })
  it('歡場開局：扮相軸 1 級、四十二番街豔名 10；櫻町的豔名沒動', () => {
    const g = start('pleasure')
    expect(costume(g)).toBe(1)
    expect(fame(g, 'kabuki42')).toBe(10)
    expect(fame(g, 'sakuramachi')).toBe(0)
  })
  it('櫻町開局：扮相軸 1 級、櫻町豔名 5；四十二番街的豔名沒動', () => {
    const g = start('sakura')
    expect(costume(g)).toBe(1)
    expect(fame(g, 'sakuramachi')).toBe(5)
    expect(fame(g, 'kabuki42')).toBe(0)
  })
  it('其他出身（蜂巢）：沒有扮相、沒有豔名', () => {
    const g = start('hive')
    expect(costume(g)).toBe(0)
    expect(fame(g, 'kabuki42') + fame(g, 'sakuramachi')).toBe(0)
  })
})

// ======================================================================
// 二、夜課延伸十列
// ======================================================================

const NIGHT = new Map(listOf('night_skill').map((s) => [s.id as string, s]))
const BASE = { id: 'base', content: structuredClone(packContent()) } as never
const RULES = { id: 'rules', content: RULES_PACK.content } as never

/** 十列延伸的資料：id → 社交容量、種類、份量（cells）、效果的鍵。 */
const EXT: Array<[string, string, number, string, number]> = [
  ['抱進懷裡', 'nt_common_embrace_5', 3, 'daily', 1.5],
  ['對著鏡頭笑', 'nt_camera', 2, 'daily', 2],
  ['整夜開麥', 'nt_mic', 3, 'daily', 1],
  ['只看這裡', 'nt_focus', 3, 'passive', 3],
  ['今晚的客人', 'nt_costume_tonight_guest_3', 2, 'daily', 1],
  ['要看好喔', 'nt_costume_watch_closely_5', 3, 'daily', 3],
]

describe('0kq-XB 二：夜課延伸十列都有 outside', () => {
  it('延伸的十個技能（說悄悄話、牽著走、咬牙忍住、開震動加上這次的六個）資料裡都有 outside，容量與份量照延伸表', () => {
    const withOutside = [...NIGHT.values()].filter((s) => s.outside).map((s) => s.id).sort()
    expect(withOutside).toEqual(['nt_whisper', 'nt_rel_leash_3', 'nt_grit', 'nt_vibe', ...EXT.map((e) => e[1])].sort())
    for (const [name, id, cap, kind, cells] of EXT) {
      const o = NIGHT.get(id)!.outside
      expect(o, name).toMatchObject({ cap, kind, cells })
      expect(String(o.text), name).toContain(name)
    }
  })
  it('延伸表的十列都在文件裡，沒有「（未生效）」；咬牙忍住只剩粉蕾絲的勸降', () => {
    for (const [name] of EXT) expect(DOC, name).toMatch(new RegExp(`\\| ${name}（延伸） \\|`))
    expect(DOC).not.toContain('未生效')
    expect(DOC).toContain('粉蕾絲的勸降要你擲檢定時，那一次 +6。')
    expect(DOC).not.toContain('蠱惑')
  })
  it('各列的效果寫在 outside 的哪一個鍵', () => {
    const o = (id: string) => NIGHT.get(id)!.outside
    expect(o('nt_common_embrace_5').stats).toEqual([{ stat: 'decay_pct', amount: 25 }])
    expect(o('nt_camera').daily).toEqual({ kind: 'studio', stat: { footage_quality: 1 } })
    expect(o('nt_mic').daily).toEqual({ kind: 'live', stat: { live_record_quality: 1 } })
    expect(o('nt_focus').meat).toEqual({ mods: [{ kind: 'tease_bonus', value: '1d3' }] })
    expect(o('nt_costume_tonight_guest_3').stats).toEqual([{ stat: 'income_pct.pleasure', amount: 10 }])
    expect(o('nt_costume_watch_closely_5').daily).toEqual({ kind: 'studio', stat: { episode_bonus: 1 } })
  })
})

describe('0kq-XB 二：延伸的替代效果真的生效（裝進橋才算；沒裝是 0）', () => {
  const rig = (night: string[]) => {
    const equipped = night.map((n) => `night:${n}`)
    const { game } = makeGame({
      features: allFeatures(), content: [RULES, BASE],
      pc: { attrs: { body: 12, charm: 12 }, skills: {}, ext: { abilities: { xp: 0, learned: equipped, equipped, spent: {} }, scene: { skills: night } } },
      patch: { time: { day: 3, hour: 10, minute: 0 } } as never,
    })
    return game
  }
  const stat = (g: ReturnType<typeof rig>, id: string): number => g.k.stats.stat(g.state, 'pc', id)
  const CASES: Array<[string, string, string, number]> = [
    ['nt_common_embrace_5', 'decay_pct', '抱進懷裡', 25],
    ['nt_camera', 'footage_quality', '對著鏡頭笑', 1],
    ['nt_mic', 'live_record_quality', '整夜開麥', 1],
    ['nt_costume_tonight_guest_3', 'income_pct.pleasure', '今晚的客人', 10],
    ['nt_costume_watch_closely_5', 'episode_bonus', '要看好喔', 1],
  ]
  it.each(CASES)('%s：裝著 %s 加到對的值，沒裝是 0', (id, key, _name, value) => {
    expect(stat(rig([]), key)).toBe(0)
    expect(stat(rig([id]), key)).toBe(value)
  })
  it('各個替代效果只動自己那一個數字，別的延伸不會順便加', () => {
    const g = rig(['nt_camera'])
    expect([stat(g, 'live_record_quality'), stat(g, 'episode_bonus'), stat(g, 'decay_pct'), stat(g, 'income_pct.pleasure')]).toEqual([0, 0, 0, 0])
  })
  it('只看這裡：現實誘惑攻擊的傷害多 1d3（照媚態）；沒裝沒有', () => {
    const world = (ids: string[]) => arena(duel([one({ weapon: 'pistol', ext: { abilities: { equipped: ids, tiers: {} } } } as never)], [foe('minion', { ap: { now: 0, max: 0, regen: 0 } })]), allFeatures(), (k) => { k.content.loadPack(RULES); k.content.loadPack(BASE); readyFeatures(k) })
    const bonus = (a: ReturnType<typeof world>) => { const r = a.run([2, 2, 2, 2, 2, 2]); return featureMods(r, r.unit('a1'), 'tease_bonus', ['tease'], r.unit('f1')) }
    expect(bonus(world([]))).toEqual([])
    expect(bonus(world(['night:nt_focus']))).toEqual([{ label: '只看這裡', value: 2 }])
  })
})

// ======================================================================
// 三、「深」欄
// ======================================================================

describe('0kq-XB 三：夜課「深」欄', () => {
  const row = (name: string): string[] => {
    const line = DOC.split('\n').find((l) => l.startsWith(`| ${name} | `) && l.includes('| `nt_'))!
    return line.split(' | ')
  }
  const DEEP_COL = 8
  it('做不到的五個：文件那一格是「—」，資料沒有 deep', () => {
    for (const [name, id] of [['膝上', 'nt_rel_lap_1'], ['綁縛', 'nt_rel_bind_2'], ['69', 'nt_sense_69_2'], ['靠牆', 'nt_sense_wall_4'], ['看我穿這樣', 'nt_outfit']] as const) {
      expect(row(name)[DEEP_COL], name).toBe('—')
      expect(NIGHT.get(id)!.deep, name).toBeUndefined()
    }
  })
  it('一手一個：連接每回合契合 +1 → +2；落款：用出時契合 +6 → +8；纏身：連接每回合對方 +1d3 → +1d6（兩條各算）', () => {
    expect(row('一手一個')[DEEP_COL]).toBe('連接每回合契合改成 +2')
    expect(NIGHT.get('nt_rel_each_hand_4')).toMatchObject({ scene: { link: { fit: 1 } }, deep: { link: { fit: 2 } } })
    expect(row('落款')[DEEP_COL]).toBe('用出時契合再 +2')
    expect(NIGHT.get('nt_rel_mark_4')).toMatchObject({ scene: { on_use: { fit: 6 } }, deep: { on_use: { fit: 8 } } })
    expect(row('纏身')[DEEP_COL]).toBe('連接每回合對方改成 +1d6')
    expect(NIGHT.get('nt_sense_entangle_3')).toMatchObject({ scene: { link: { their_load: '1d3' } }, deep: { link: { their_load: '1d6' } } })
  })
  it('多長一個：深時多長出來的那一下讓這一圈的人契合各 +3；都可以：這一圈的人契合 +10 → +12；整份 scene 只改那一個數字', () => {
    const grow = NIGHT.get('nt_grow')!
    expect(grow.scene.effect).toEqual({ extra_part: 'tail' })
    expect(grow.deep.scene).toEqual({ ...grow.scene, effect: { extra_part: 'tail', circle_fit: 3 } })
    const any = NIGHT.get('nt_anything')!
    expect(any.scene.effect).toEqual({ any_part: true, circle_fit: 10 })
    expect(any.deep.scene).toEqual({ ...any.scene, effect: { any_part: true, circle_fit: 12 } })
    expect(row('多長一個')[DEEP_COL]).toBe('多長出來的那一下，這一圈的人契合各 +3')
    expect(row('都可以')[DEEP_COL]).toBe('用出的那一下，這一圈的人契合各 +12')
  })
  it('文件的「深」欄沒有任何「（未生效）」', () => {
    for (const line of DOC.split('\n')) if (line.includes('| `nt_')) expect(row(line.split(' | ')[0]!.slice(2))[DEEP_COL] ?? '').not.toContain('未生效')
  })
})
