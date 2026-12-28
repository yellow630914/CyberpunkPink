// 驗收測試：dev/work/0kq-AN.md（cpp-feature）。天使急救在世界裡有效果：標 angel 的戰敗事件、共通帳單、區域的帳單倍率。
// 規格：DEFEAT_EVENTS「會員病房的照顧」；ENEMIES 第 6 節（會員資格永遠優先）；DOWNTIME 6.3 節；DISTRICTS 舊港、鏽帶、地下層的區域規則；dev/adr/0131。
// 讀正式包（engine/packs/base/pack.json）；資料要重建才會綠（python3 -I tools/import/build_all.py）。
//
// 做法：用正式包建一局，把主角放在某一區，直接問「會選到哪一件」（pickDefeat），再用不演版的結算（settleSkipped）與內嵌事件（inlineEvent）看帳單；
// 另有一條整條路：開一場必輸的戰鬥、打輸、接受，看帳單真的進了 state.ext.bills。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import type { ContentPack, Game } from '../../src'
import { districtMods, standingModsProblems } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { readBills } from '../../src/features/bills'
import { acceptDefeat, defeatOf, inlineEvent, pickDefeat, rewriteOf } from '../../src/features/defeat'
import type { DefeatEventEntry } from '../../src/features/defeat'
import { settleSkipped } from '../../src/features/defeat/flow'
import { BATTLE_SETUPS, makeGame } from '../../src/testkit'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const AT: Record<string, { district: string; block: string }> = {
  hive: { district: 'hive', block: 'b_hive_atrium' },
  oldport: { district: 'oldport', block: 'b_oldport_pier' },
  rustbelt: { district: 'rustbelt', block: 'b_rustbelt_east_gate' },
  under: { district: 'under', block: 'b_under_platform_market' },
}

/** 一局正式包：主角在某一區、有沒有會員資格。defeatView never：打輸之後走「不演」的結算，一接受就結算。 */
function newGame(at: keyof typeof AT, member: boolean): Game {
  const { game } = makeGame({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as unknown as ContentPack[], seed: 7,
    patch: {
      location: { ...AT[at] }, money: { cred: 5000, cash: 5000 }, time: { day: 3, hour: 10, minute: 0 },
      flags: member ? { 'story:angel_member': true } : {}, rules: { defeatView: 'never' } as never,
    },
  })
  return game
}

const angelEntry = (g: Game): DefeatEventEntry => g.k.content.get<DefeatEventEntry>('defeat_event', 'df_triage_members')!
/** 不演版的結算裡新增的帳單（效果一律是 bill）。 */
const billsOf = (g: Game): Rec[] => {
  const s = settleSkipped(g.k as never, g.state, angelEntry(g), 'default', 'b1', false)
  expect(s.errors).toEqual([])
  return s.changes.filter((c: Rec) => c.op === 'bills.extra')
}

describe('0kq-AN：資料（匯入器）', () => {
  it('df_triage_members 標 angel: true，第一段每一個選項（成功與失敗）都帶共通的帳單 500；只有這一件標 angel', () => {
    const angels = FORMAL.content.defeat_event!.filter((e) => e.angel === true)
    expect(angels.map((e) => e.id)).toEqual(['df_triage_members'])
    const stage0 = angels[0]!.versions.default.stages[0]
    expect(stage0.options.map((o: Rec) => o.id)).toEqual(['relax', 'sit', 'ask'])
    for (const o of stage0.options) {
      for (const list of Object.values(o.outcomes) as Rec[][]) {
        expect(list.filter((x) => x.kind === 'bill')).toEqual([{ kind: 'bill', amount: 500, name: '急救費', weeks: 1, pay: 'either' }])
      }
    }
    // 第二段（出院）不再帶帳單：整件事只收一次
    const stage1 = angels[0]!.versions.default.stages[1]
    expect(JSON.stringify(stage1)).not.toContain('"bill"')
  })

  it('正式包的區：舊港 angel_bill 2、鏽帶 1.5、地下層 0；其餘不寫；欄位表過得了格式檢查', () => {
    const by = Object.fromEntries(FORMAL.content.district!.map((d) => [d.id, d.mods?.angel_bill]))
    expect(by).toMatchObject({ oldport: 2, rustbelt: 1.5, under: 0 })
    expect(Object.entries(by).filter(([, v]) => v !== undefined).map(([k]) => k).sort()).toEqual(['oldport', 'rustbelt', 'under'])
    for (const d of FORMAL.content.district!) expect(standingModsProblems(d.mods, 'district')).toEqual([])
  })

  it('格式：angel_bill 可以寫 0～10（0 是沒有急救），負數、超過 10、不是數字擋', () => {
    for (const v of [0, 0.5, 1, 2, 10]) expect(standingModsProblems({ angel_bill: v }, 'district')).toEqual([])
    for (const v of [-1, 11, '2', null]) expect(standingModsProblems({ angel_bill: v }, 'district')).toHaveLength(1)
    expect(standingModsProblems({ angel_bill: 0 }, 'block')).toEqual([]) // 街區也收
    // 別的倍率欄位仍然不收 0
    expect(standingModsProblems({ work_mult: 0 }, 'district')).toHaveLength(1)
  })
})

describe('0kq-AN：選事件（會員與非會員）', () => {
  it('會員在一般區戰敗：選 df_triage_members（tier angel）；非會員照一般的順位（勢力的預設或通用的）', async () => {
    const member = newGame('hive', true)
    expect(pickDefeat(member.k as never, member.state, { faction: 'hizakura', roll: 0.1 })).toMatchObject({ event: 'df_triage_members', tier: 'angel' })
    const plain = newGame('hive', false)
    const r = pickDefeat(plain.k as never, plain.state, { faction: 'hizakura', roll: 0.1 })
    expect(r.event).not.toBe('df_triage_members')
    expect(r.tier).not.toBe('angel')
    // 天使急救自己贏了：非會員走白金隊長的順便（faction），不是會員病房。那一件處置的是主角的橋，沒有橋的人不挑它（v0.1.7 F9）
    expect(pickDefeat(plain.k as never, plain.state, { faction: 'angel', roll: 0.1 })).toMatchObject({ event: 'df_generic' })
    plain.state.actors[plain.state.pc!]!.ext.bridge = { sensitivity: 60, tolerance: 30, craving: 30, docility: 20 } as never
    expect(pickDefeat(plain.k as never, plain.state, { faction: 'angel', roll: 0.1 })).toMatchObject({ event: 'df_triage_platinum', tier: 'faction' })
  })

  it('舊港、鏽帶：照樣選（只是貴）；地下層：沒有急救，會員也不選天使事件，往下一個順位', () => {
    for (const at of ['oldport', 'rustbelt'] as const) {
      const g = newGame(at, true)
      expect(pickDefeat(g.k as never, g.state, { faction: 'hizakura', roll: 0.1 })).toMatchObject({ event: 'df_triage_members', tier: 'angel' })
    }
    const under = newGame('under', true)
    const r = pickDefeat(under.k as never, under.state, { faction: 'hizakura', roll: 0.1 })
    expect(r.tier).not.toBe('angel')
    expect(r.event).not.toBe('df_triage_members')
    expect(districtMods(under.k as never, under.state).angel_bill).toBe(0)
  })
})

describe('0kq-AN：帳單（不演版的結算與內嵌事件）', () => {
  it('一般區：共通帳單 500；舊港 ×2＝1000；鏽帶 ×1.5＝750', () => {
    const amounts: Record<string, number> = {}
    for (const at of ['hive', 'oldport', 'rustbelt'] as const) {
      const bills = billsOf(newGame(at, true))
      expect(bills).toHaveLength(1)
      expect(bills[0]).toMatchObject({ name: '急救費', weeks: 1, pay: 'either' })
      amounts[at] = bills[0]!.amount
    }
    expect(amounts).toEqual({ hive: 500, oldport: 1000, rustbelt: 750 })
  })

  it('演的版本（交給事件視窗的內嵌事件）也乘：第一段每個選項的 bill 是 1000（舊港）', () => {
    const g = newGame('oldport', true)
    const inline = inlineEvent(angelEntry(g), 'default', rewriteOf(g.k as never, g.state, angelEntry(g))) as Rec
    const opts = inline.versions.default.stages[0].options as Rec[]
    for (const o of opts) {
      for (const list of Object.values(o.outcomes) as Rec[][]) expect(list.find((x) => x.kind === 'bill')).toMatchObject({ amount: 1000 })
    }
    // 沒給 entry（或不是天使事件）的改寫不乘
    const raw = inlineEvent(angelEntry(g), 'default', rewriteOf(g.k as never, g.state)) as Rec
    expect(raw.versions.default.stages[0].options[0].outcomes.any.find((x: Rec) => x.kind === 'bill').amount).toBe(500)
  })

  it('非天使的事件不受倍率影響：舊港的白金隊長（非會員）帳單照原本的資料', () => {
    const g = newGame('oldport', false)
    const e = g.k.content.get<DefeatEventEntry>('defeat_event', 'df_triage_platinum')!
    const before = JSON.stringify(e.versions.default)
    const inline = inlineEvent(e, 'default', rewriteOf(g.k as never, g.state, e)) as Rec
    expect(JSON.stringify(inline.versions.default.stages)).toContain('"amount":1120')
    expect(JSON.stringify(e.versions.default)).toBe(before)
  })
})

describe('0kq-AN：整條路（打輸、接受，帳單真的進帳）', () => {
  async function lose(at: keyof typeof AT, member: boolean): Promise<Game> {
    const g = newGame(at, member)
    g.startBattle({ ...BATTLE_SETUPS.hopeless(), origin: { escapable: false, faction: 'hizakura' } })
    g.state.battle!.result = { outcome: 'surrender', text: '投降。' }
    await g.finishBattle()
    return g
  }

  it('會員在舊港戰敗：選到會員病房，接受之後多一筆 1000 的帳單', async () => {
    const g = await lose('oldport', true)
    expect(defeatOf(g.state)).toMatchObject({ event: 'df_triage_members', tier: 'angel' })
    g.commit(acceptDefeat(g.k as never, g.state))
    const extras = readBills(g.state).extras
    expect(extras).toHaveLength(1)
    expect(extras[0]).toMatchObject({ name: '急救費', amount: 1000, weeks: 1 })
  })

  it('會員在一般區戰敗：帳單 500', async () => {
    const g = await lose('hive', true)
    expect(defeatOf(g.state)).toMatchObject({ event: 'df_triage_members' })
    g.commit(acceptDefeat(g.k as never, g.state))
    expect(readBills(g.state).extras.map((x) => x.amount)).toEqual([500])
  })

  it('會員在地下層戰敗：沒有天使事件，沒有急救費', async () => {
    const g = await lose('under', true)
    expect(defeatOf(g.state)!.event).not.toBe('df_triage_members')
    g.commit(acceptDefeat(g.k as never, g.state))
    expect(readBills(g.state).extras.filter((x) => x.name === '急救費')).toEqual([])
  })

  it('非會員在一般區戰敗：沒有天使事件，沒有急救費', async () => {
    const g = await lose('hive', false)
    expect(defeatOf(g.state)!.event).not.toBe('df_triage_members')
    g.commit(acceptDefeat(g.k as never, g.state))
    expect(readBills(g.state).extras.filter((x) => x.name === '急救費')).toEqual([])
  })
})
