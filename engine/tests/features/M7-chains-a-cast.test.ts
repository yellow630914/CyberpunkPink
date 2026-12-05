// M7-chains-a 的補充測試（cpp-feature）：驗收測試（M7-chains-a.test.ts）沒有走到的三條回答與 when 的判斷，內容用測試自帶的最小假資料。
// 規格：dev/work/M7-chains-a.md 第一、二、四節；dev/adr/0029 第一、二節。
// 涵蓋：work 的雇主（自帶 job 與 npc）、director 不回臨時角色、opinion 的 when 看草稿有沒有清掉戰役、commission 失敗時讀失敗記號裡的輔助面紀錄。

import { describe, expect, it } from 'vitest'
import type { ContentPack, ReportDraft } from '../../src'
import { relateCastAnswers } from '../../src'
import { allFeatures } from '../../src/features'
import { makeActor, makeGame } from '../../src/testkit'
import { CORE_PACK } from '../../data'

const PACK: ContentPack = {
  id: 'chains_a_test',
  content: {
    npc: [{ id: 'npc_boss', name: '老闆' }],
    facility_type: [{ id: 'fac_chain', name: '貨運站' }],
    job: [{ id: 'j_chain', name: '搬貨', facility: 'fac_chain', employer: 'npc_boss', wage: 5, pay: 'cash', stages: [{ name: '搬貨', mult: 1 }, { name: '領班', mult: 1.5, need: { hours: 40, affinity: 20 } }] }],
  } as unknown as ContentPack['content'],
}

const fullGame = () => makeGame({ features: allFeatures(), content: [CORE_PACK, PACK] } as never).game

const bare = (action: string, extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'downtime', action, location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary: '。' }, ...extra,
})

describe('work：雇主', () => {
  const shift = (job: string) => bare('work.shift', { timeline: [{ layer: 'meat', text: '上班', tag: 'work.shift', data: { job } }] })

  it('雇主在狀態裡才回答；不在、工作查不到、沒有草稿都不回答', () => {
    const game = fullGame()
    const ask = (draft?: ReportDraft) => relateCastAnswers(game.k, { state: game.state, action: 'work.shift', ...(draft ? { draft } : {}) })
    expect(ask(shift('j_chain'))).toEqual([])
    game.state.actors.npc_boss = makeActor({ id: 'npc_boss', name: '老闆', role: 'npc', age: 40 })
    expect(ask(shift('j_chain'))).toEqual(['npc_boss'])
    expect(ask(shift('j_nobody'))).toEqual([])
    expect(ask()).toEqual([])
    expect(ask(bare('work.shift'))).toEqual([])
  })
})

describe('director：事件登場的人', () => {
  const openEvent = (cast: Record<string, string>) => ({ id: 'ev1', event: 'e_test', version: 'default', stage: 0, cast, origin: { by: 'test' } })

  it('回登場的人、去掉臨時角色；事件進行中的「我要做別的」（input）也回；沒有開著的事件不回答；不是 event.choose 又沒有 input 不回答', () => {
    const game = fullGame()
    game.state.actors.n1 = makeActor({ id: 'n1', name: '甲', role: 'npc', age: 30 })
    game.state.actors.tmp = makeActor({ id: 'tmp', name: '路人', role: 'npc', age: 30, ext: { event_temp: true } } as never)
    const ask = (action: string, input?: unknown) => relateCastAnswers(game.k, { state: game.state, action, ...(input ? { input: input as never } : {}) })
    expect(ask('event.choose')).toEqual([])
    game.state.ext.director = { open: openEvent({ a: 'n1', b: 'tmp' }) }
    expect(ask('event.choose')).toEqual(['n1'])
    expect(ask('free_action', { kind: 'free_action' })).toEqual(['n1'])
    expect(ask('event.open')).toEqual([])
  })
})

describe('opinion：這一份有沒有收掉戰役', () => {
  it('草稿的變更清掉戰役（opinion.war 的 war 是 null）才走 pr_end；戰役留著的（例：三選一）落回 pr_round', () => {
    const game = fullGame()
    for (const a of ['opinion.concede', 'opinion.bribe', 'opinion.accept', 'opinion.outsource']) {
      expect(game.chainFor(bare(a, { changes: [{ op: 'opinion.war', war: null } as never] })), a).toBe('pr_end')
      expect(game.chainFor(bare(a, { changes: [{ op: 'opinion.war', war: { id: 'w' } } as never] })), a).toBe('pr_round')
    }
    // opinion.end 一律是結束；其餘的每一步是 pr_round
    expect(game.chainFor(bare('opinion.end'))).toBe('pr_end')
    expect(game.chainFor(bare('opinion.play'))).toBe('pr_round')
  })

  it('對手不是狀態裡的角色、或沒有戰役：不回答', () => {
    const game = fullGame()
    expect(relateCastAnswers(game.k, { state: game.state, action: 'opinion.end', draft: bare('opinion.end') })).toEqual([])
  })
})

describe('commission：輔助面去過的人', () => {
  it('commission.failed：副本已收掉，讀失敗記號裡的輔助面紀錄，去掉主角與重複；finish 沒有副本不回答；別的報告不回答', () => {
    const game = fullGame()
    const pc = game.state.pc!
    const ask = (action: string) => relateCastAnswers(game.k, { state: game.state, action, draft: bare(action) })
    expect(ask('commission.failed')).toEqual([])
    game.state.ext.commission_failed = {
      commission: 'c1', name: '某件委託', origin: { by: 'test' }, pending: true,
      result: { aux_log: [{ people: [pc, 'a', 'b'] }, { people: ['b', 'c'] }] },
    }
    for (const id of ['a', 'b', 'c']) game.state.actors[id] = makeActor({ id, name: id, role: 'npc', age: 30 })
    expect(ask('commission.failed')).toEqual(['a', 'b', 'c'])
    expect(ask('commission.enter')).toEqual([])
  })
})
