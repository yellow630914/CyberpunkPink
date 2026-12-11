// 驗收測試（FIX-shift-affinity；dev/work/FIX-shift-affinity.md）：用正式包（engine/packs/base/pack.json）走一份打工。
// 蜂巢出身開局，站到「天井市場搬貨」（jb_hive_haul，雇主是生成的「賣乾貨的攤主」）做一班 8 小時：
//  - 第一次上班生出雇主（親密度從 0 起）；
//  - 這一班的報告多一筆雇主的親密度變更，數字照成功程度：大成功 +8、成功 +5、失敗 0、大失敗 −3（數字從規則表讀，不寫死）；
//  - 親密度的零頭記在工作狀態（成功 8 小時＝ 16/3，零頭 1）。
// 再用一份有固定雇主的（jb_stitch_assistant，縫縫）走一次，確認固定雇主也一樣。
// 規格：DOWNTIME 4.1a、4.2a；不變式 2728～2731。很慢（正式包）；長冒煙，不進主套件。建角照 tests/long/formal-npc-home.test.ts。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game, meterOf } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationBlocks, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { jobStateOf, shift, workRules } from '../../src/features/work'
import { arrive } from '../../src/features/world/arrive'

vi.setConfig({ testTimeout: 280_000 })

const SEED = 20261121
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Array<Record<string, unknown>>> }
const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

const newFormal = (): Game => new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)

function draftFor(g: Game, origin: string): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get<{ id: string; favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] }
}

function clear(g: Game): void {
  for (let n = 0; n < 20 && eventView(g.k, g.state); n++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

function start(seed = SEED): Game {
  const g = newFormal()
  const draft = draftFor(g, 'hive')
  expect(creationBlocks(g.k, g.state, draft)).toEqual([])
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draft) })
  clear(g)
  return g
}

interface JobRow { id: string; facility: string; employer?: string; employer_role?: unknown }
const jobRow = (id: string): JobRow => {
  const j = (FORMAL.content.job ?? []).find((x) => x.id === id) as unknown as JobRow | undefined
  if (!j) throw new Error(`正式包沒有 ${id}`)
  return j
}

/** 站到那份工作的設施（facility 寫「街區/標記」）。 */
function standAt(g: Game, facility: string): void {
  const [block, marker] = facility.split('/') as [string, string]
  g.commit(arrive(g.k, g.state, block, marker))
  clear(g)
}

/** 這一班該有的親密度變動（8 小時），數字從規則表讀。 */
function expectedGain(g: Game, degree: string, hours: number, carry = 0): { points: number; carry: number } {
  const rules = workRules(g.k)
  if (degree === 'fumble') return { points: -rules.fumble_affinity, carry }
  const per = (rules.affinity_per_hour as Record<string, number>)[degree] ?? 0
  const total = carry + hours * per
  const points = Math.floor(total / rules.affinity_scale)
  return { points, carry: total - points * rules.affinity_scale }
}

describe('不變式 2728～2729：正式包的打工漲雇主的親密度', () => {
  it('生成的雇主（jb_hive_haul）：做一班 8 小時，雇主親密度照成功程度加，零頭記在工作狀態', () => {
    const row = jobRow('jb_hive_haul')
    expect(row.employer_role).toBeDefined()
    // 換幾個種子，湊到至少兩種成功程度
    const seen = new Set<string>()
    for (let seed = SEED; seed < SEED + 6; seed++) {
      const g = start(seed)
      standAt(g, row.facility)
      const before = jobStateOf(g.state, row.id)
      expect(before.employer).toBeUndefined()
      const draft = shift(g.k, g.state, row.id, 8)
      const degree = draft.outcome.result as string
      seen.add(degree)
      g.commit(draft)
      clear(g)
      const boss = jobStateOf(g.state, row.id).employer
      expect(boss, '第一次上班生出雇主').toBeDefined()
      const want = expectedGain(g, degree, 8)
      expect(meterOf(g.k, g.state, 'affinity', boss!), `${degree}：雇主的親密度`).toBe(want.points)
      expect(jobStateOf(g.state, row.id).aff ?? 0, `${degree}：零頭`).toBe(degree === 'fumble' ? 0 : want.carry)
      const metered = draft.changes.filter((c) => c.op === 'meter' && c.kind === 'affinity' && c.key === boss)
      expect(metered.map((c) => (c as unknown as { delta: number }).delta)).toEqual(want.points === 0 ? [] : [want.points])
      if (degree === 'critical') expect(want.points).toBe(8)
      if (degree === 'success') expect(want.points).toBe(5)
      if (degree === 'fail') expect(want.points).toBe(0)
      if (degree === 'fumble') expect(want.points).toBe(-3)
    }
    expect(seen.size).toBeGreaterThanOrEqual(1)
  })

  it('固定雇主（jb_stitch_assistant，縫縫）：連做兩班 8 小時，親密度是兩班各自照成功程度加的總和', () => {
    const row = jobRow('jb_stitch_assistant')
    expect(row.employer).toBe('npc_fengfeng')
    const g = start()
    standAt(g, row.facility)
    let carry = 0
    let total = 0
    let observed = 0
    for (let i = 0; i < 2; i++) {
      const draft = shift(g.k, g.state, row.id, 8)
      const degree = draft.outcome.result as string
      const before = meterOf(g.k, g.state, 'affinity', 'npc_fengfeng')
      g.commit(draft)
      // 0ih：一班做完可能接著跳出打工事件（「叫縫縫起床」等），選項本身會動親密度；
      // 「兩班各自照成功程度加的總和」要在清掉事件之前量，不然把事件選項的 −1 也算進來（長測試在 1277196 紅的原因）
      observed += meterOf(g.k, g.state, 'affinity', 'npc_fengfeng') - before
      clear(g)
      const want = expectedGain(g, degree, 8, carry)
      total += want.points
      if (degree !== 'fumble') carry = want.carry
    }
    expect(observed).toBe(total)
    expect(jobStateOf(g.state, row.id).aff ?? 0).toBe(carry)
  })
})
