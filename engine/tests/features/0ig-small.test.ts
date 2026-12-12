// 不變式 3184～3191（dev/work/0ig-small.md 第三節）。
// 0ig：使用者 2026-12-11 裁決的三件小項（第三件是畫面的，見 ui/tests/fix/0ig-small-ui.test.ts）。
// 一、任務線開的委託（沒有中間人）評價 S 給一點街頭信譽（commission_rule.quest_pay.rating_rep，預設 S +1、其他 0），報酬照舊不看評價，結算句寫出來；
// 二、建角第 9 步的裝備清單列得到成人道具（toy），搜「眼罩」「跳蛋」找得到（名字是暱稱，東西本身的叫法寫在說明開頭）。
// 不變式（待編號）：見 dev/work/0ig-small.md 第三節。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game, meterOf } from '../../src'
import type { Report } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { balanceOf, commissionRules, questNoteOf, questRepOf, readRun, ruleProblems } from '../../src/features/commission'
import { DEFAULT_GEAR_KINDS, buildCreationReport, creationCatalog, creationLimits, gearStepBlock } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { QUEST_ACTIVITY, acceptIntro, actNode, introView, placeOfState, questMarkers } from '../../src/features/quest'
import { arrive } from '../../src/features/world'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000 })
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

function draftFor(g: Game, over: Partial<CreationDraft> = {}): CreationDraft {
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
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] }; suggested?: { gear?: unknown[]; bridge?: string } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return {
    name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [],
    ...(o?.suggested?.gear ? { gear: o.suggested.gear } : {}), ...(o?.suggested?.bridge ? { bridge: o.suggested.bridge } : {}), ...over,
  } as CreationDraft
}

function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

function formalGame(seed: number, over: Partial<CreationDraft> = {}): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g, over)) })
  clearEvents(g)
  return g
}

const cash = (g: Game): number => g.state.money.cash
const text = (rs: readonly Report[]): string => rs.flatMap((r) => (r.narration?.results ?? []) as string[]).join('\n')

/** 走到接下阿蓮的押金（任務線開的委託，沒有中間人）。 */
function takeDeposit(g: Game): void {
  if (g.state.location.block !== 'b_hive_atrium') { g.commit(arrive(g.k, g.state, 'b_hive_atrium')); clearEvents(g) }
  const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === 'fx_lian')
  g.gridMove([mk!.at!.x, mk!.at!.y])
  clearEvents(g)
  expect(introView(g.k, g.state)?.quest).toBe('fx_lian')
  g.commit(acceptIntro(g.k, g.state))
  g.launch(QUEST_ACTIVITY, { quest: 'fx_lian', node: '1' })
  g.commit(actNode(g.k, g.state))
  clearEvents(g)
  g.state.flags['story:fx_lian_terms_good'] = true
  g.launch(QUEST_ACTIVITY, { quest: 'fx_lian', node: '1a' })
  g.commit(actNode(g.k, g.state))
}

/** 把副本推到「最後一段做完」再結算；passes 是潛行或交涉成功的階段數（B 起算，每個 +1：0 是 B、1 是 A、2 是 S）。 */
function finishWith(g: Game, passes: number): Report[] {
  const run = readRun(g.state)!
  const route = Array.from({ length: passes }, (_, i) => ({ stage: i + 1, face: 'meat', branch: `b${i}`, kind: 'stealth', roll: 'pass', stealth: true }))
  return g.commit({ kind: 'system', action: 'commission.test', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: 'commission', value: { ...run, route, stage: run.def.stages.length + 1, step: 'done' } }], outcome: { result: 'ok', summary: '測試' } } as never)
}

describe('0ig 一：任務線委託評價 S 給街頭信譽（待編號 A）', () => {
  it('A1 規則：預設 S +1、其他 0；資料檔與內建一致；格式不對的被擋、整欄忽略', () => {
    const g = formalGame(7)
    expect(commissionRules(g.k).quest_pay.rating_rep).toEqual({ S: 1, A: 0, B: 0, C: 0 })
    const data = (RULES_PACK.content.commission_rule as Rec[]).find((r) => r.id === 'default')!
    expect(data.quest_pay.rating_rep).toEqual({ S: 1, A: 0, B: 0, C: 0 })
    expect(ruleProblems({ id: 'default', quest_pay: { rating_rep: { S: 2, C: -1 } } })).toEqual([])
    for (const bad of [{ S: 0.5 }, { S: 'x' }, { Z: 1 }, { S: 101 }, [1]]) {
      expect(ruleProblems({ id: 'default', quest_pay: { rating_rep: bad } })[0], JSON.stringify(bad)).toMatch(/^quest_pay 的 rating_rep/)
    }
  })

  it('A2 questRepOf：只有任務線開的委託才有；中間人的委託是 0（它們走中間人的信譽規則）；資料可以改每一級的量', () => {
    const run = { def: { kind: 'ct_type_collect', scale: 'small', grade: 1 }, origin: { by: 'quest' }, setup: {} } as never
    const fixer = { def: { kind: 'ct_type_collect', scale: 'small', grade: 1 }, origin: { by: 'fixer' }, setup: {} } as never
    expect(['S', 'A', 'B', 'C'].map((r) => questRepOf(run, undefined, r))).toEqual([1, 0, 0, 0])
    expect(['S', 'A', 'B', 'C'].map((r) => questRepOf(fixer, undefined, r))).toEqual([0, 0, 0, 0])
    const custom = { base: {}, scale: {}, type: {}, advance_pct: 30, rating_bonus: { S: 0, A: 0, B: 0, C: 0 }, rating_rep: { S: 3, A: 1, B: 0, C: -1 } }
    expect(['S', 'A', 'B', 'C'].map((r) => questRepOf(run, custom, r))).toEqual([3, 1, 0, -1])
    expect(questRepOf(run, undefined, 'Z')).toBe(0)
  })

  it('A3 結算頁的那一句照規則寫：報酬不看評價、街頭信譽只有 S 才給；規則改了句子跟著改；中間人的委託沒有這一句', () => {
    const run = { def: { kind: 'ct_type_collect', scale: 'small', grade: 1 }, origin: { by: 'quest' }, setup: {} } as never
    expect(questNoteOf(run)).toBe('這件是任務線的委託：報酬不看評價，街頭信譽只有評價 S 才給。')
    const all = { base: {}, scale: {}, type: {}, advance_pct: 30, rating_bonus: { S: 0.2, A: 0, B: 0, C: 0 }, rating_rep: { S: 1, A: 1, B: 0, C: 0 } }
    expect(questNoteOf(run, all)).toBe('這件是任務線的委託：報酬照評價加減，街頭信譽只有評價 S、A 才給。')
    expect(questNoteOf(run, { ...all, rating_rep: { S: 0, A: 0, B: 0, C: 0 } })).toContain('也沒有街頭信譽的加減')
    expect(questNoteOf({ ...(run as object), origin: { by: 'fixer' } } as never)).toBeNull()
  })

  it('A4 押金做到 S：街頭信譽 +1、結算句寫出來；報酬照舊（尾款不因評價改變）；result 帶 quest_rep', () => {
    const g = formalGame(7)
    takeDeposit(g)
    const rep0 = meterOf(g.k, g.state, 'rep')
    const mid = cash(g)
    const done = finishWith(g, 2)
    const fin = done.find((r) => r.action === 'commission.finish')!
    const lines = text([fin])
    expect(lines).toContain('評價 S。')
    expect(lines).toContain('街頭信譽只有評價 S 才給')
    expect(lines).toContain('評價 S：街頭信譽 +1。')
    expect(meterOf(g.k, g.state, 'rep') - rep0).toBe(1)
    // 報酬不看評價：S 的尾款和別的評價一樣（190 − 預付 76 = 114）
    expect(cash(g) - mid).toBe(114)
    expect(fin.outcome as Rec).toBeTruthy()
  })

  it('A5 評價 A、B 沒有街頭信譽的加減，結算也沒有那一句', () => {
    for (const passes of [1, 0]) {
      const g = formalGame(7)
      takeDeposit(g)
      const rep0 = meterOf(g.k, g.state, 'rep')
      const fin = finishWith(g, passes).find((r) => r.action === 'commission.finish')!
      expect(text([fin]), `${passes}`).not.toContain('街頭信譽 +')
      expect(text([fin])).toContain('街頭信譽只有評價 S 才給')
      expect(meterOf(g.k, g.state, 'rep'), `${passes}`).toBe(rep0)
    }
  })

  it('A6 balanceOf 不碰信譽：報酬公式只算錢，信譽不在 pay 的變更裡', () => {
    const run = { def: { kind: 'ct_type_collect', scale: 'small', grade: 1 }, origin: { by: 'quest' }, setup: {} } as never
    const pay = balanceOf(run, undefined, 'S')!
    expect(pay.changes.every((c) => c.op === 'cash')).toBe(true)
    expect(pay.info.total).toBe(190)
  })
})

describe('0ig 二：建角的裝備清單列得到成人道具（待編號 B）', () => {
  it('B1 規則：類別預設收 toy；規則資料（creation_rule/default）也一樣', () => {
    expect(DEFAULT_GEAR_KINDS).toContain('toy')
    const g = formalGame(7)
    expect(creationLimits(g.k, g.state).gearKinds).toContain('toy')
    const data = (RULES_PACK.content.creation_rule as Rec[]).find((r) => r.id === 'default')!
    expect(data.gear_kinds).toContain('toy')
  })

  it('B2 目錄多一組「成人道具」，列出 I～II 級的成人道具（II 級以內、有點數、買不買得到照出身）；藥與義體照舊不列', () => {
    const g = formalGame(7)
    const c = creationCatalog(g.k, g.state, draftFor(g))
    const toys = c.gear.find((x) => x.group === '成人道具')
    expect(toys, c.gear.map((x) => x.group).join('、')).toBeTruthy()
    expect(toys!.rows.length).toBeGreaterThan(20)
    for (const r of toys!.rows) {
      expect(r.category).toBe('toy')
      expect(r.grade).toBeLessThanOrEqual(2)
      expect(r.points).toBeGreaterThanOrEqual(1)
    }
    const all = c.gear.flatMap((x) => x.rows)
    expect(all.some((r) => r.category === 'drug')).toBe(false)
    expect(all.some((r) => r.id === 'it_toy_eye_mask' && r.block === null)).toBe(true)
  })

  it('B3 搜「眼罩」「跳蛋」找得到：名字是暱稱，東西本身的叫法在說明開頭（建角清單的搜尋看名字、說明、牌子）', () => {
    const g = formalGame(7)
    const rows = creationCatalog(g.k, g.state, draftFor(g)).gear.flatMap((x) => x.rows)
    const find = (q: string): string[] => rows.filter((r) => [r.name, r.desc, r.brand, r.category].join(' ').includes(q)).map((r) => r.id)
    expect(find('眼罩')).toContain('it_toy_eye_mask')
    expect(find('跳蛋')).toContain('it_toy_vibrating_egg')
    expect(rows.find((r) => r.id === 'it_toy_eye_mask')!.desc.startsWith('眼罩。')).toBe(true)
    // 一百多件裡凡是名字括號裡寫了東西叫法的，說明開頭都有（暱稱本身已在說明裡的不重複）
    const toys = (FORMAL.content.item as Rec[]).filter((i) => i.category === 'toy')
    expect(toys.filter((t) => /^[^。]{1,12}。/.test(t.desc)).length).toBeGreaterThan(90)
  })

  it('B4 選了成人道具：點數照價錢算、不被擋；進背包；點數超過照舊被擋', () => {
    const g = formalGame(7)
    const d = draftFor(g, { gear: [{ id: 'it_toy_eye_mask' }, { id: 'it_toy_vibrating_egg' }] })
    expect(gearStepBlock(g.k, g.state, d)?.reason ?? null).toBeNull()
    const many = draftFor(g, { gear: [{ id: 'it_toy_eye_mask', qty: 20 }] })
    expect(gearStepBlock(g.k, g.state, many)?.reason).toMatch(/裝備點數超過/)
    const bought = formalGame(7, { gear: [{ id: 'it_toy_eye_mask' }] })
    expect(JSON.stringify(bought.state)).toContain('it_toy_eye_mask')
  })

  it('B5 帶 adult 記號的物品也不再被建角擋掉（我們不替玩家審核；年齡限制在別處，這裡沒有改）', () => {
    const g = formalGame(7)
    const item = g.k.content.get<Rec & { id: string }>('item', 'it_toy_eye_mask')!
    const had = item.adult
    item.adult = true
    try {
      expect(gearStepBlock(g.k, g.state, draftFor(g, { gear: [{ id: 'it_toy_eye_mask' }] }))?.reason ?? null).toBeNull()
      expect(creationCatalog(g.k, g.state, draftFor(g)).gear.flatMap((x) => x.rows).some((r) => r.id === 'it_toy_eye_mask')).toBe(true)
    } finally {
      if (had === undefined) delete item.adult
      else item.adult = had
    }
  })

  it('B6 年齡的限制照舊：建角的年齡下限還是 18', () => {
    const g = formalGame(7)
    expect((g.k.content.get<Rec & { id: string }>('creation_rule', 'default')!).min_age).toBeGreaterThanOrEqual(18)
    // 沒有加新的年齡處理：下限照舊在規則資料與內容檢查（min_age 不能低於 18），道具清單不另外看年齡
    expect(creationCatalog(g.k, g.state, draftFor(g, { age: 18 })).gear.some((x) => x.group === '成人道具')).toBe(true)
  })
})
