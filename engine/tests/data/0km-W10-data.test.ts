// 0km-W10 的資料：正式包（packs/base/pack.json）裡載具的 on_call（咆哮）、effects（夜櫻）、hackable（騾子）。
// 依據 dev/work/0km-plan.md 3.17、G13；docs/gear/ITEMS.md 14.3 節。轉換器的測試在 tools/import/tests/test_0km_w10.py；引擎的行為在 tests/features/0km-W10.test.ts。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const VEHICLES = new Map(FORMAL.content.vehicle!.map((v) => [v.id as string, v]))
const vh = (id: string): Rec => {
  const e = VEHICLES.get(id)
  if (!e) throw new Error(`正式包沒有 ${id}`)
  return e
}

const HOWL = ['vh_howl_2', 'vh_howl_3', 'vh_howl_used']
const YOZ = ['vh_yozakura_2', 'vh_yozakura_3', 'vh_yozakura_used']
const MULE = ['vh_mule_2', 'vh_mule_3', 'vh_mule_used']

describe('0km-W10 資料：載具九筆', () => {
  it('咆哮三筆：on_call 是撞擊（strike 3 顆 d6 物理、命中反應調整值＋駕駛）加推一格（打中才推）', () => {
    for (const id of HOWL) {
      expect(vh(id).on_call, id).toEqual([
        { op: 'strike', dice: 3, type: 'physical', hit: 'mod:reflex+skill:piloting' },
        { op: 'shift', dir: 'push', n: 1, if: 'hit' },
      ])
    }
  })
  it('夜櫻三筆：擁有時在櫻町的表演與威嚇 +1，同一個 best', () => {
    for (const id of YOZ) expect(vh(id).effects, id).toEqual([{ check: { skills: ['perform', 'intimidate'], at: ['sakuramachi'] }, amount: 1, best: 'vehicle:yozakura' }])
  })
  it('騾子三筆：hackable false；其他載具沒有這個欄位', () => {
    for (const id of MULE) expect(vh(id).hackable, id).toBe(false)
  })
  it('只有這九筆帶效果欄位，其餘載具沒有 on_call、effects、hackable', () => {
    const fx = [...VEHICLES.values()].filter((v) => v.on_call !== undefined || v.effects !== undefined || v.hackable !== undefined).map((v) => v.id).sort()
    expect(fx).toEqual([...HOWL, ...YOZ, ...MULE].sort())
  })
})

describe('0km-W10 資料：正式包載得進去、引擎真的算', () => {
  const rig = (owned: Rec[]) => makeGame({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content } as never, { id: 'base', content: FORMAL.content } as unknown as ContentPack],
    pc: { skills: { perform: 1 } } as never,
    patch: { time: { day: 3, hour: 10, minute: 0 }, ext: { vehicles: { seq: owned.length, active: owned[0]?.uid, owned } } } as never,
  }).game
  const own = (uid: string, id: string): Rec => ({ uid, id, since: 1, cargo: [], mods: [] })
  const bonus = (g: ReturnType<typeof rig>, skill: string, tags: string[]) => g.k.stats.checkModifiers(g.state, 'pc', { attr: 'charm', skill, tags }).reduce((n, p) => n + p.value, 0)

  it('整份正式包載入不丟錯（on_call 的戰鬥效果、effects 的被動格式都過 vehicles 的 ready）', () => {
    expect(() => rig([])).not.toThrow()
  })
  it('擁有夜櫻：櫻町的表演與威嚇 +1，別區沒有；新車加二手也只加 1', () => {
    const g = rig([own('v1', 'vh_yozakura_3'), own('v2', 'vh_yozakura_used')])
    expect(bonus(g, 'perform', ['place:sakuramachi'])).toBe(1)
    expect(bonus(g, 'intimidate', ['place:sakuramachi'])).toBe(1)
    expect(bonus(g, 'perform', ['place:hive'])).toBe(0)
    expect(bonus(g, 'negotiate', ['place:sakuramachi'])).toBe(0)
  })
  it('只擁有咆哮或騾子：沒有被動加成', () => {
    const g = rig([own('v1', 'vh_howl_2'), own('v2', 'vh_mule_2')])
    expect(bonus(g, 'perform', ['place:sakuramachi'])).toBe(0)
  })
})
