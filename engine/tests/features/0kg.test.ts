// 0kg：測試 session QD-6 報告的遊戲本體錯誤（引擎這一半）。不變式 3789：
//  ・3789 戰敗被接受時，摘要的尾巴只有在發起這一場的是委託（origin.by 是 commission，或 origin.ext.commission 有 id）才寫
//    「這一趟的委託算失敗。」／「這一趟的委託還在。」；任務（quest）、事件、街上的戰鬥沒有委託可失敗，不寫（以前一律寫，
//    自訂任務的戰鬥輸了、手上沒有委託也寫「這一趟的委託算失敗」）。三個地方一致：接受的報告、沒有事件可演的當場接受、被贖回的選項。
// 內容用最小假資料；事件視窗用真的（director 的 eventRunFeature）；發起的人是不聽 activity.end 的替身（這裡只看摘要）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Origin, Report } from '../../src'
import { chooseOption, directorFeature, eventRunFeature } from '../../src/features/director'
import { DEFEAT_ENTRY, acceptDefeat, commissionNote, defeatFeature, defeatOf } from '../../src/features/defeat'
import { TEST_COMBAT, makeGame } from '../../src/testkit'

type Fx = Record<string, unknown>

const QUEST: Origin = { by: 'quest', ref: 'q1.n5', ext: { quest: 'q1', node: 'n5' } }
const COMMISSION: Origin = { by: 'commission', ref: 'c1', ext: { commission: 'c1', stage: 2, face: 'meat' } }
const EXT_ONLY: Origin = { by: 'other', ext: { commission: 'c1' } }
const STREET: Origin = { by: 'core' }

const enemyStub = { id: 'enemy_stub', install: (k: { content: { defineKind: (d: unknown) => void } }) => k.content.defineKind({ kind: 'enemy', owner: 'enemy_stub', validate: () => [] }) }
const opt = (id: string, text: string): Fx => ({ id, text, outcomes: { any: [] } })
const df = (id: string, fails: boolean): Fx => ({ id, name: id, kind: 'generic', factions: [], fails_commission: fails, default: true, versions: { default: { text: `${id}：開頭。`, stages: [{ options: [opt('o1', '繼續。')] }] } } })
const pack = (events: Fx[]): ContentPack => ({
  id: 'k0g',
  content: { faction: [{ id: 'nora', name: '野良', short: '野良', class: 'street' }], enemy: [], defeat_event: events } as unknown as ContentPack['content'],
})
const make = (events: Fx[]) => makeGame({
  features: [defeatFeature, TEST_COMBAT, directorFeature, eventRunFeature, enemyStub as never], content: [pack(events)], seed: 2,
  pc: { gender: 'female', skills: { composure: 1 } },
  patch: { time: { day: 3, hour: 10, minute: 0 }, location: { district: 'd_x' } } as never,
}).game
const enter = (g: ReturnType<typeof make>, origin: Origin, setup: Record<string, unknown> = {}): Report[] => g.launch(DEFEAT_ENTRY, { reason: 'test_taken', ...setup }, origin)
/** 進戰敗、演完事件、接受：回傳接受那一份報告的摘要 */
function acceptSummary(events: Fx[], origin: Origin): string {
  const g = make(events)
  enter(g, origin)
  expect(defeatOf(g.state)).not.toBeNull()
  g.commit(chooseOption(g.k, g.state, 'o1'))
  const [r] = g.commit(acceptDefeat(g.k, g.state))
  return r!.outcome.summary
}

describe('0kg：戰敗接受的摘要只在委託裡才說委託', () => {
  it('commissionNote：委託發起的（by 或 ext.commission）才有句子；任務、街上的、沒有發起人都是空字串', () => {
    expect(commissionNote(COMMISSION, true)).toBe('這一趟的委託算失敗。')
    expect(commissionNote(COMMISSION, false)).toBe('這一趟的委託還在。')
    expect(commissionNote(EXT_ONLY, true)).toBe('這一趟的委託算失敗。')
    expect(commissionNote({ by: 'commission' }, false)).toBe('這一趟的委託還在。')
    for (const o of [QUEST, STREET, undefined]) {
      expect(commissionNote(o, true)).toBe('')
      expect(commissionNote(o, false)).toBe('')
    }
    expect(commissionNote({ by: 'quest', ext: { commission: 7 } }, true)).toBe('') // id 不是字串不算
  })

  it('任務的戰鬥輸了（fails_commission 是 true）：接受的摘要不說委託算失敗', () => {
    const s = acceptSummary([df('df_a', true)], QUEST)
    expect(s).toBe('你接受了這個結果。')
    expect(s).not.toContain('委託')
  })

  it('委託的戰敗：算失敗寫「算失敗」、不算失敗寫「還在」（照舊）', () => {
    expect(acceptSummary([df('df_a', true)], COMMISSION)).toBe('你接受了這個結果。這一趟的委託算失敗。')
    expect(acceptSummary([df('df_a', false)], COMMISSION)).toBe('你接受了這個結果。這一趟的委託還在。')
  })

  it('沒有事件可演的當場接受：任務發起的不說委託；委託發起的照舊', () => {
    const none = (origin: Origin): string => {
      const g = make([])
      return enter(g, origin)[0]!.outcome.summary
    }
    expect(none(QUEST)).toBe('沒有對得上的戰敗事件，直接當成接受了結果。')
    expect(none(STREET)).not.toContain('委託')
    expect(none(COMMISSION)).toBe('沒有對得上的戰敗事件，直接當成接受了結果。這一趟的委託算失敗。')
  })

  it('任務發起的接受之後，聽 activity.end 的人仍收到 fails_commission: true（任務自己照 fail 處理，不受摘要的字影響）', () => {
    const heard: Array<Record<string, unknown>> = []
    const ear: Feature = { id: 'k0g_ear', install: (k) => void k.hooks.on('activity.end', 'k0g_ear', ({ kind, origin, result }) => { if (kind === 'defeat' && origin.by === 'quest') heard.push(result as Record<string, unknown>); return undefined }) }
    const g = makeGame({
      features: [defeatFeature, TEST_COMBAT, directorFeature, eventRunFeature, enemyStub as never, ear], content: [pack([df('df_a', true)])], seed: 2,
      pc: { gender: 'female', skills: { composure: 1 } }, patch: { time: { day: 3, hour: 10, minute: 0 }, location: { district: 'd_x' } } as never,
    }).game
    enter(g, QUEST)
    g.commit(chooseOption(g.k, g.state, 'o1'))
    const [r] = g.commit(acceptDefeat(g.k, g.state))
    expect(heard).toHaveLength(1)
    expect(heard[0]).toMatchObject({ fails_commission: true })
    expect(r!.outcome.result).toBe('accepted')
  })
})
