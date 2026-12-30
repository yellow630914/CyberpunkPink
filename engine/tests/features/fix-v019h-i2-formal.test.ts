// v0.1.9-hotfix I2-5：用正式包補驗兩件沒跑過的事——派工回來那件事收下錢真的進現金；帶直播目標的委託走到結算，達成的有給、沒達成的沒給、結算卡的資料對得上。

import { describe, expect, it } from 'vitest'
import { Game, effectCtx, meterOf } from '../../src'
import type { Change } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport } from '../../src/features/creation'
import { openChannel } from '../../src/features/channel'
import { heldOf } from '../../src/features/contract'
import { chooseBranch, chooseFace, readRun } from '../../src/features/commission'
import { chooseOption, eventView } from '../../src/features/director'
import { goLive, livePreview, liveRules, liveView } from '../../src/features/live'
import { byId, closeEvents, commitChanges, draftFor, packContent } from '../helpers/0cs-pack'

const HALL = { id: 'hall', name: '走廊', size: [5, 4], layout: ['#####', '#E.T#', '#1.2#', '#####'], cells: [{ id: 'E1', at: [1, 1], mark: 'E', name: '大門' }, { id: 'T1', at: [3, 1], mark: 'T', name: '盡頭' }], spots: [{ id: '!1', at: [1, 2], cover: 'dense' }, { id: '!2', at: [3, 2], cover: 'dense' }] }
const stage = { faces: { meat: { map: 'i2_hall', encounter: [], goal: { kind: 'reach', at: 'T1' }, branches: [{ id: 'assault', kind: 'assault', entry: 'E1' }] } } }
/** 達成得了的兩條、達不成的兩條（沒有連動、沒有要害） */
const MET = ['goal_no_one_down', 'goal_alert_under_60']
const UNMET = ['goal_every_link', 'goal_two_crits']
const DEF = { id: 'cm_i2_live', name: '直播的一趟', kind: 'steal_item', main: 'meat', scale: 'small', grade: 2, target_faction: 'hizakura', district: 'glass_shore', links: {}, stream_goals: [...MET, ...UNMET], stages: [stage, stage, stage] }
const EXTRA = { id: 'i2', content: { special_map: [{ id: 'i2_hall', name: '一條走廊', kind: 'i2', size: [5, 4], sheets: [HALL] }], commission: [DEF] } }

function formal(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: packContent() }, EXTRA] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  closeEvents(g)
  return g
}

describe('正式包補驗', () => {
  it('不變式 5197：派工回來選「收下錢，下週照派」，現金多 14（帳戶不動）、那個人的忠誠少 3', () => {
    const g = formal(11)
    const signed = g.k.effects.resolve([{ kind: 'contract_hold', gen: {}, type: 'work' }] as never, effectCtx(g.k, g.state, { source: 'builtin', actor: g.state.pc! }))
    expect(signed.errors).toEqual([])
    commitChanges(g, signed.changes)
    const [npc] = Object.keys(heldOf(g.state))
    g.launch('event', { event: 'ct_h_work_back', tokens: { a: npc! } })
    expect(eventView(g.k, g.state)!.options.find((o) => o.id === 'o3')).toMatchObject({ locked: null })
    const before = { ...g.state.money }, loyal = meterOf(g.k, g.state, 'loyalty', npc!)
    const out = g.commit(chooseOption(g.k, g.state, 'o3'))
    expect(g.state.money).toEqual({ ...before, cash: before.cash + 14 })
    expect(out.flatMap((r) => r.changes)).toContainEqual(expect.objectContaining({ op: 'cash', delta: 14 }))
    expect(meterOf(g.k, g.state, 'loyalty', npc!)).toBe(Math.max(0, loyal - 3))
    expect(loyal).toBeGreaterThanOrEqual(3)
  })

  it('不變式 5198：帶直播目標的委託做完，達成的目標加熱度與打賞、沒達成的不加，收播那一筆與變更對得上', () => {
    const g = formal(12)
    g.commit(openChannel(g.k, g.state, '測試頻道'))
    commitChanges(g, [{ op: 'item', id: 'tool_follow_bee_2', qty: 1 } as Change])
    g.launch('commission', { def: DEF.id })
    // 開播前就看得到這四條，打賞是每級的數字 × 這件委託的等級（2）
    const goalOf = byId('stream_goal')
    const rows = [...MET, ...UNMET].map((id) => ({ id, text: goalOf.get(id)!.text as string, heat: goalOf.get(id)!.heat as number, tip: 2 * (goalOf.get(id)!.tip_per_grade as number) }))
    const preview = livePreview(g.k, g.state)
    expect(preview.blocks).toEqual([])
    expect(preview.goals).toEqual(rows)
    g.commit(goLive(g.k, g.state))
    const start = { cred: g.state.money.cred, subs: meterOf(g.k, g.state, 'subs') }
    let heat = 0
    for (let i = 0; i < 9 && readRun(g.state); i++) {
      if (readRun(g.state)!.step === 'face') g.commit(chooseFace(g.k, g.state, 'meat'))
      else if (readRun(g.state)!.step === 'branch') g.commit(chooseBranch(g.k, g.state, 'assault'))
      else g.gridMove([3, 1])
      closeEvents(g)
      const s = liveView(g.k, g.state).session
      if (s) heat = s.heat
    }
    expect(readRun(g.state)).toBeNull()
    expect(liveView(g.k, g.state).session).toBeNull()
    // 收播那一筆（結算卡讀它）：達成的兩條打勾、沒達成的兩條沒有
    const entry = liveView(g.k, g.state).log.at(-1)!
    expect(entry.goals).toEqual(rows.map((r) => ({ text: r.text, done: MET.includes(r.id) })))
    expect(entry.goals_done).toBe(2)
    // 熱度＝亮點＋達成的那兩條；打賞＝熱度換的＋達成的那兩條；帳戶與訂閱真的多了那麼多
    const end = g.state.reports.flatMap((r) => r.timeline).filter((b) => b.tag === 'live.end')
    expect(end).toHaveLength(1)
    const met = rows.filter((r) => MET.includes(r.id))
    const highlights = entry.heat - met.reduce((n, r) => n + r.heat, 0)
    expect(highlights).toBeGreaterThanOrEqual(heat)
    expect(highlights - heat).toBeLessThanOrEqual(2)
    expect(entry.tips).toBe(entry.heat * liveRules(g.k).heat_tips + met.reduce((n, r) => n + r.tip, 0))
    expect(g.state.money.cred - start.cred).toBe(entry.tips)
    expect(meterOf(g.k, g.state, 'subs') - start.subs).toBe(entry.subs)
    expect(end[0]!.data).toMatchObject({ goals: MET, goals_done: 2, heat: entry.heat, tips: entry.tips, subs: entry.subs })
  })
})
