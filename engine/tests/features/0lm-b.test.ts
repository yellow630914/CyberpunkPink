// 0lm-B：r47 重驗後的引擎項（dev/待修清單.md 0lm；使用者 2026-12-21）。
//   1 任務點與結局寫好的獎金照寫的給，不照區的等級夾（蜂巢開場的 168 只拿到 120）
//   2 出沒排在沒開的設施（燈中午在居酒屋，居酒屋 19:00 才開）：改成站在那一塊的街上
// 全部用正式包、AI 關著。
import { describe, expect, it, vi } from 'vitest'
import type { Change } from '../../src'
import { startPlan } from '../../src/features/quest/start'
import { actNode, openNode } from '../../src/features/quest/run'
import { arrive } from '../../src/features/world'
import { placeOf } from '../../src/features/npcs/model'
import { npcHint } from '../../src/features/quest/hint'
import { whereNowView } from '../../src/shell/whereabouts'
import { segmentOf } from '../../src/core'
import { closeEvents, commitChanges, packGame } from '../helpers/0cs-pack'

vi.setConfig({ testTimeout: 280_000 })

describe('0lm-B-1 任務的獎金照寫的給', () => {
  it('蜂巢開場最後一步（四號塔，I 級區）結局 168：拿到 168，沒有「給不了這麼多」的提醒', () => {
    const g = packGame(31)
    commitChanges(g, startPlan(g.k, g.state, 'org_hive')!.changes as Change[], 'quest.start')
    commitChanges(g, [{ op: 'flag', key: 'story:org_hive_lift', value: true } as Change])
    closeEvents(g); g.commit(arrive(g.k, g.state, 'b_hive_tower4')); closeEvents(g)
    g.commit(openNode(g.k, g.state, 'org_hive', '4'))
    const before = g.state.money.cash
    const rep = g.commit(actNode(g.k, g.state, '叫她刪掉'))
    const r = (Array.isArray(rep) ? rep : [rep]).flat() as Array<{ clamps?: Array<{ notice: string }> }>
    expect(r.flatMap((x) => x.clamps ?? []).map((c) => c.notice).join('')).not.toContain('給不了這麼多')
    expect(g.state.money.cash - before).toBe(168)
  })
})

describe('0lm-B-2 沒開的設施裡不站人', () => {
  it('燈中午（居酒屋沒開）：位置是千本通的街上，不是居酒屋；晚上地下二階開著時照舊在店裡', () => {
    const g = packGame(32)
    const step = () => { g.commit({ kind: 'system', action: 't', location: { ...g.state.location }, party: [], timeline: [], changes: [{ op: 'time', minutes: 30 } as never], outcome: { result: 'ok', summary: 't' } } as never); closeEvents(g) }
    for (let i = 0; i < 96 && segmentOf(g.state.time, g.k.timeRules) !== 'noon'; i++) step()
    expect(placeOf(g.k, g.state, 'npc_akari')).toEqual({ district: 'sakuramachi', block: 'b_sakuramachi_senbon' })
    // 不變式 4394：名冊寫「…的街上」，下一步的時段也把中午寫成街上（不再寫在居酒屋）
    expect(whereNowView(g.k, g.state, 'npc_akari')?.text).toMatch(/千本通的街上$/)
    expect(npcHint(g.k, 'npc_akari')).toContain('11:00～15:00 在千本通的街上')
    expect(npcHint(g.k, 'npc_akari')).not.toMatch(/11:00～15:00 在居酒屋/)
    for (let i = 0; i < 96 && segmentOf(g.state.time, g.k.timeRules) !== 'prime'; i++) step()
    expect(placeOf(g.k, g.state, 'npc_akari')).toEqual({ district: 'sakuramachi', block: 'b_sakuramachi_senbon', facility: 'F1' })
  })
})
