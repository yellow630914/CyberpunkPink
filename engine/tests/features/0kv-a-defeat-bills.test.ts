// 驗收測試：dev/work/0kv-A.md。戰敗事件「共通的結果」的帳單補匯入（df_triage_platinum +1600、df_quarantine_center +1300）。
// 規格：DEFEAT_EVENTS「白金隊長的順便」「隔離所的冷卻療程」的共通的結果；0kq-AN 的 angel_bill 只乘 angel: true 的事件（不變式 4036）。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/build_all.py）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { ContentPack, Game } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import type { DefeatEventEntry } from '../../src/features/defeat'
import { settleSkipped } from '../../src/features/defeat/flow'
import { makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(process.env.CPP_0MA_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ev = (id: string): Rec => FORMAL.content.defeat_event!.find((e) => e.id === id)!
const opt = (e: Rec, stage: number, id: string): Rec => e.versions.default.stages[stage].options.find((o: Rec) => o.id === id)
const billsIn = (o: Rec): Rec[] => (Object.values(o.outcomes) as Rec[][]).flatMap((l) => l.filter((x) => x.kind === 'bill'))

function newGame(district = 'hive', block = 'b_hive_atrium'): Game {
  const { game } = makeGame({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as unknown as ContentPack[], seed: 7,
    patch: { location: { district, block }, money: { cred: 5000, cash: 5000 }, time: { day: 3, hour: 10, minute: 0 }, rules: { defeatView: 'never' } as never },
  })
  return game
}
const settle = (g: Game, id: string, version = 'default'): Rec[] => {
  const s = settleSkipped(g.k as never, g.state, g.k.content.get<DefeatEventEntry>('defeat_event', id)!, version, 'b1', false)
  expect(s.errors).toEqual([])
  return s.changes.filter((c: Rec) => c.op === 'bills.extra')
}

describe('0kv-A：資料', () => {
  it('df_triage_platinum：「照付」帶共通的手術費 1600；自己寫了帳單的選項不另加', () => {
    const e = ev('df_triage_platinum')
    expect(billsIn(opt(e, 0, 'pay'))).toEqual([{ kind: 'bill', amount: 1600, name: '手術費', weeks: 1, pay: 'either' }])
    expect(billsIn(opt(e, 0, 'split')).map((b) => b.amount)).toEqual([600])
    expect(billsIn(opt(e, 0, 'ask')).map((b) => b.amount)).toEqual([1120, 1600]) // 0kv-C：問她那一項失敗也收共通的 1600
    expect(billsIn(opt(e, 0, 'complain')).map((b) => b.amount)).toEqual([800, 1600, 200]) // 0ma：投訴失敗手術費照收（C4-058）
    expect(billsIn(opt(e, 1, 'refuse'))).toEqual([]) // 0ma：第二段不再另開一次帳（C4-058）
    // 沒有提到共通的結果的選項不帶
    for (const id of ['test', 'skip']) expect(billsIn(opt(e, 1, id))).toEqual([])
  })

  it('df_quarantine_center：第二段「付錢，走」帶共通的療程費 1300；第一段與逃走不帶；線人維持減半的 650', () => {
    const e = ev('df_quarantine_center')
    expect(billsIn(opt(e, 1, 'pay'))).toEqual([{ kind: 'bill', amount: 1300, name: '療程費', weeks: 1, pay: 'either' }])
    expect(billsIn(opt(e, 1, 'informant')).map((b) => b.amount)).toEqual([650])
    expect(billsIn(opt(e, 1, 'escape'))).toEqual([])
    for (const id of ['drain', 'deny', 'hold', 'ask']) expect(billsIn(opt(e, 0, id))).toEqual([])
  })

  it('別的戰敗事件的帳單不變：只有 df_triage_members（500）、這兩件多了共通帳單', () => {
    const sums = FORMAL.content.defeat_event!.filter((e) => ['df_triage_members', 'df_triage_platinum', 'df_quarantine_center'].includes(e.id))
    expect(sums).toHaveLength(3)
    const members = ev('df_triage_members')
    expect(members.angel).toBe(true)
    expect(billsIn(opt(members, 0, 'relax')).map((b) => b.amount)).toEqual([500])
  })
})

describe('0kv-A：引擎真的加帳單', () => {
  it('白金隊長的順便（不演版走第一個選項）：default、masc、yuri 都多一筆 1600 的手術費', () => {
    for (const v of ['default', 'masc', 'yuri']) {
      const bills = settle(newGame(), 'df_triage_platinum', v)
      expect(bills.map((b) => [b.name, b.amount])).toEqual([['手術費', 1600]])
    }
  })

  it('隔離所的冷卻療程（不演版）：第二段「付錢，走」多一筆 1300 的療程費', () => {
    for (const v of ['default', 'masc', 'yuri']) {
      const bills = settle(newGame(), 'df_quarantine_center', v)
      expect(bills.map((b) => [b.name, b.amount])).toEqual([['療程費', 1300]])
    }
  })

  it('angel_bill 只乘 angel 事件（不變式 4036）：舊港的白金隊長、隔離所照原本的 1600、1300', () => {
    const g = newGame('oldport', 'b_oldport_pier')
    expect(settle(g, 'df_triage_platinum')[0]).toMatchObject({ amount: 1600 })
    expect(settle(g, 'df_quarantine_center')[0]).toMatchObject({ amount: 1300 })
  })
})
