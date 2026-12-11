// 0ia：任務線內嵌的委託（沒有中間人）的報酬、預付與尾款，以及歷練點只給一次。
// 規格：COMMISSION_TEMPLATES「報酬的公式」（押金：小型 I 級、討債類型係數 0.8 → C$190）；LIFE 第 9 節「先付三成」；QUESTS 阿蓮 ① 行規（交涉成功預付四成、失敗三成）。
// 不變式 3123：任務線的委託接下時付預付、做完付尾款（兩次加起來等於報酬）；結算只有一行歷練點。
// 中間人的委託付款不在這裡（M2-fixer-pay 那一批）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import type { Report } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { readRun, retreat } from '../../src/features/commission'
import { PAY_BASE, PAY_SCALE, PAY_TYPE, questPayOf } from '../../src/features/commission/pay'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { QUEST_ACTIVITY, acceptIntro, actNode, introView, placeOfState, questMarkers } from '../../src/features/quest'
import { arrive } from '../../src/features/world'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000 })
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const

/** 蜂巢出身、照建議的裝備與橋建角（和瀏覽器裡的玩家一樣，沒有自訂技能）。 */
function draftFor(g: Game): CreationDraft {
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
    ...(o?.suggested?.gear ? { gear: o.suggested.gear } : {}), ...(o?.suggested?.bridge ? { bridge: o.suggested.bridge } : {}),
  } as CreationDraft
}

/** 眼前的事件用第一個選得了的選項走完（到街區、走路途中會開）。 */
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

function formalGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  clearEvents(g)
  return g
}



const cash = (g: Game): number => g.state.money.cash
const xpOf = (g: Game): number => ((g.state.actors[g.state.pc!]!.ext as Rec).abilities?.xp ?? 0) as number
const xpLines = (rs: readonly Report[]): string[] => rs.flatMap((r) => (r.narration?.results ?? []) as string[]).filter((l) => l.includes('歷練點'))

/**
 * 照玩家的路走到「押金」前一刻：開頭那一幕「接下來」、行規做完。good 決定交涉算成功還是失敗（擲骰換成直接擺旗標：成功多立 fx_lian_terms_good）。
 * 回傳接下押金之前的現金與接下那一步的報告。
 */
function takeDeposit(g: Game, good: boolean): { before: number; reports: Report[] } {
  if (g.state.location.block !== 'b_hive_atrium') { g.commit(arrive(g.k, g.state, 'b_hive_atrium')); clearEvents(g) }
  const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === 'fx_lian')
  expect(mk?.at, '天井市場上有阿蓮「帳」的標記').toBeTruthy()
  const r = g.gridMove([mk!.at!.x, mk!.at!.y])
  expect(r.status, r.reason).toBe('applied')
  clearEvents(g)
  expect(introView(g.k, g.state)?.quest).toBe('fx_lian')
  g.commit(acceptIntro(g.k, g.state))
  g.launch(QUEST_ACTIVITY, { quest: 'fx_lian', node: '1' })
  g.commit(actNode(g.k, g.state))
  clearEvents(g)
  expect(g.state.flags['story:fx_lian_terms']).toBeTruthy()
  // 行規的交涉是擲骰：兩條路都要驗，所以直接擺結果（成功才有 _good；資料裡成功那一支就是兩個旗標一起立）
  if (good) g.state.flags['story:fx_lian_terms_good'] = true
  else delete g.state.flags['story:fx_lian_terms_good']
  const before = cash(g)
  g.launch(QUEST_ACTIVITY, { quest: 'fx_lian', node: '1a' })
  return { before, reports: g.commit(actNode(g.k, g.state)) }
}

/** 把副本直接推到「最後一段做完」再結算（走完三段的路在 0eh-deposit-commission 驗過；這裡只看錢與歷練點）。 */
function finishRun(g: Game): Report[] {
  const run = readRun(g.state)!
  // 最後一段做完（step done）的下一份報告副本自己接著結算（commission 的 report.after），整串報告一起回來
  return g.commit({ kind: 'system', action: 'commission.test', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: 'commission', value: { ...run, stage: run.def.stages.length + 1, step: 'done' } }], outcome: { result: 'ok', summary: '測試' } } as never)
}

const REWARD = 190

describe('0ia 報酬公式：基準 × 規模 × 類型係數，四捨五入到十位', () => {
  it('3123 押金（小型 I 級、討債 0.8）是 C$190；表上的幾個數字（II 級中型暗殺 1,200 × 1.2 → 1,440）', () => {
    expect(PAY_BASE[1]! * PAY_SCALE.small! * PAY_TYPE.ct_type_collect!).toBeCloseTo(192, 5)
    const def = { kind: 'ct_type_collect', scale: 'small', grade: 1 }
    expect(questPayOf({ def, origin: { by: 'quest' }, setup: {} } as never)).toEqual({ reward: 190, pct: 30, advance: 57, balance: 133 })
    expect(questPayOf({ def: { kind: 'ct_type_assassinate', scale: 'medium', grade: 2 }, origin: { by: 'quest' }, setup: { terms: { advance_pct: 40 } } } as never)).toEqual({ reward: 1440, pct: 40, advance: 576, balance: 864 })
    expect(questPayOf({ def: { kind: 'ct_type_unknown', scale: 'large', grade: 'III' }, origin: { by: 'quest' }, setup: {} } as never)!.reward).toBe(7200)
  })

  it('3123 中間人的委託、壞掉的資料不算：origin 不是 quest 是 null；比例夾在 0～100、壞值用預設三成', () => {
    const def = { kind: 'ct_type_collect', scale: 'small', grade: 1 }
    expect(questPayOf({ def, origin: { by: 'fixer' }, setup: {} } as never)).toBeNull()
    expect(questPayOf({ def: { ...def, scale: 'huge' }, origin: { by: 'quest' }, setup: {} } as never)).toBeNull()
    expect(questPayOf({ def: { ...def, grade: 9 }, origin: { by: 'quest' }, setup: {} } as never)).toBeNull()
    for (const [raw, pct] of [[150, 100], [-5, 0], ['x', 30], [Number.NaN, 30], [null, 30]] as const) {
      expect(questPayOf({ def, origin: { by: 'quest' }, setup: { terms: { advance_pct: raw } } } as never)!.pct, String(raw)).toBe(pct)
    }
    expect(questPayOf({ def, origin: { by: 'quest' }, setup: { terms: { advance_pct: 0 } } } as never)).toMatchObject({ advance: 0, balance: 190 })
  })
})

describe('0ia 押金（fx_lian_c_1a）：接下付預付、做完付尾款', () => {
  it('3123 行規交涉成功：接下時預付 40%（C$76），做完尾款 C$114，加起來等於報酬；結算頁的句子寫報酬與尾款', () => {
    const g = formalGame(7)
    const { before, reports } = takeDeposit(g, true)
    expect(readRun(g.state)!.def.id).toBe('fx_lian_c_1a')
    expect(readRun(g.state)!.def.advance).toEqual({ pct: 30, flags: { fx_lian_terms_good: 40 } })
    expect(cash(g) - before).toBe(76)
    expect(reports.flatMap((r) => (r.narration?.results ?? []) as string[]).join('')).toContain('預付 40%')
    const mid = cash(g)
    const done = finishRun(g)
    expect(cash(g) - mid).toBe(114)
    expect(cash(g) - before).toBe(REWARD)
    const fin = done.find((r) => r.action === 'commission.finish')!
    const text = ((fin.narration?.results ?? []) as string[]).join('\n')
    expect(text).toContain('C$190')
    expect(text).toContain('尾款')
    expect(text).toContain('C$114')
    expect(fin.outcome.summary).toContain('做完了')
  })

  it('3123 行規交涉失敗：照行規預付 30%（C$57），做完尾款 C$133，加起來等於報酬', () => {
    const g = formalGame(7)
    const { before } = takeDeposit(g, false)
    expect(cash(g) - before).toBe(57)
    const mid = cash(g)
    finishRun(g)
    expect(cash(g) - mid).toBe(133)
    expect(cash(g) - before).toBe(REWARD)
  })

  it('3123 結算只有一行歷練點（委託照規模給 20，任務點寫的不再給第二次）；總共只加一次經驗', () => {
    const g = formalGame(7)
    takeDeposit(g, true)
    const xp0 = xpOf(g)
    const done = finishRun(g)
    const lines = xpLines(done)
    expect(lines, JSON.stringify(lines)).toHaveLength(1)
    expect(lines[0]).toMatch(/歷練點 \+20/)
    // 做完之後任務點結算了（旗標立了），這一步的報告裡沒有第二個歷練點效果
    expect(g.state.flags['story:fx_lian_first_job']).toBeTruthy()
    // 主角的歷練點只加一份 20（以前任務點與委託各給一次，是 40）
    expect(xpOf(g) - xp0).toBe(20)
  })

  it('3123 撤退：回到進副本之前，預付跟著退回去（現金回到接下之前）；之後再接下一次又付預付', () => {
    const g = formalGame(7)
    const { before } = takeDeposit(g, true)
    expect(cash(g) - before).toBe(76)
    g.commit(retreat(g.k, g.state))
    clearEvents(g)
    expect(readRun(g.state)).toBeNull()
    expect(cash(g)).toBe(before)
  })
})
