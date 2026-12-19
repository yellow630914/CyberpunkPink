// 白箱第 5b 批（W5b-24～W5b-25）：features/npcs 沒走到的分支（設施的營業時間字與「現在沒開」、關係標籤的確認與待確認的錯誤路徑）。
// 不變式：見 dev/work/whitebox-5b.md（4159～4184）。
// 範圍：dev/work/whitebox-plan.md 第 5 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：0jj（說話面板的指路句「店現在沒開」，和 world 的 hoursText 同一套說法）；NPC_SYSTEM 7.2 節；M6-npc-rel；dev/adr/0021 W46～W48。
// 一局：makeBodyGame（bodyWorld：阿音 npc_tw_ayin）；營業時間的測試用一個空的核心與假的設施資料。

import { describe, expect, it } from 'vitest'
import type { Game } from '../../src'
import { ActionBlocked, createKernel, effectCtx } from '../../src'
import { confirmRel, dismissRel, relPending, relTagOf, setRel, setRelBlock } from '../../src/features/npcs'
import { closedHoursNow, hoursLabel } from '../../src/features/npcs/hours'
import { HOLDER_NPC, applyEffects, makeBodyGame, makeState } from '../../src/testkit'

describe('W5b-24 設施的營業時間字與「現在沒開」（0jj）', () => {
  const k = createKernel([])
  const dawn = k.timeRules.dawnHour
  const hh = (h: number) => `${String(((h % 24) + 24) % 24).padStart(2, '0')}:00`

  it('時段沒寫或六個都有是「全天」；星期沒寫或七天都有不寫', () => {
    expect(hoursLabel(k, undefined)).toBe('全天')
    expect(hoursLabel(k, { time: ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late'], weekday: [0, 1, 2, 3, 4, 5, 6] })).toBe('全天')
  })

  it('連續的時段寫「起～迄」帶鐘點；繞過一圈的接起來；分開的用「、」', () => {
    expect(hoursLabel(k, { time: ['prime', 'late'] })).toBe(`黃金時段～深夜（${hh(dawn + 16)}～${hh(dawn + 24)}）`)
    expect(hoursLabel(k, { time: ['late', 'dawn'] })).toBe(`深夜～清晨（${hh(dawn + 20)}～${hh(dawn + 4)}）`)
    expect(hoursLabel(k, { time: ['dawn', 'noon'] })).toBe(`清晨、中午（${hh(dawn)}～${hh(dawn + 4)}、${hh(dawn + 8)}～${hh(dawn + 12)}）`)
  })

  it('星期：只有幾天時寫在前面；全天的寫「…全天」；繞過週日接到週一', () => {
    expect(hoursLabel(k, { weekday: [5, 6, 0] })).toBe('週六～週一全天')
    expect(hoursLabel(k, { time: ['noon'], weekday: [2] })).toBe(`週三的中午（${hh(dawn + 8)}～${hh(dawn + 12)}）`)
  })

  it('現在沒開：時段不對或星期不對時回營業時間字；開著、沒寫、open 不是物件都是 null；沒寫 open 看種類的 hours', () => {
    const state = makeState()
    const allButNow = ['dawn', 'morning', 'noon', 'afternoon', 'prime', 'late']
    const open = { time: allButNow, weekday: [0, 1, 2, 3, 4, 5, 6] }
    expect(closedHoursNow(k, state, {})).toBeNull()
    expect(closedHoursNow(k, state, { open: 'x' })).toBeNull()
    expect(closedHoursNow(k, state, { open })).toBeNull()
    // 只開一個時段：總有五個時段沒開；把時間撥到另一個時段就不同
    const one = { open: { time: ['late'] } }
    const states = [0, 4, 8, 12, 16, 20].map((d) => { const s = makeState(); s.time = { ...s.time, hour: (dawn + d) % 24, minute: 0 }; return s })
    const res = states.map((s) => closedHoursNow(k, s, one))
    expect(res.filter((r) => r === null)).toHaveLength(1)
    expect(res.filter((r) => r !== null).every((r) => r!.startsWith('深夜'))).toBe(true)
    // 星期不對
    expect(closedHoursNow(k, state, { open: { weekday: [] } })).toBe('全天')
    // 種類的 hours（沒有 facility_type 這種內容時不看）
    expect(closedHoursNow(k, state, { type: 'ft_bar' })).toBeNull()
  })
})

describe('W5b-25 關係標籤：確認、不確認、自己改的錯誤路徑（NPC_SYSTEM 7.2 節；M6-npc-rel W46）', () => {
  const game = (): Game => {
    const g = makeBodyGame().game
    expect(applyEffects(g, [{ kind: 'meet', npc: HOLDER_NPC }]).errors).toEqual([])
    return g
  }
  const propose = (g: Game, tag: string | null) => {
    const r = g.k.effects.resolve([{ kind: 'relation_tag', npc: HOLDER_NPC, tag } as never], effectCtx(g.k, g.state, { source: 'ai', actor: g.state.pc! }))
    expect(r.errors).toEqual([])
    g.commit({ kind: 'social', action: 'test.rel', location: g.state.location, party: [], timeline: [{ layer: 'meat', text: '提議。' }], changes: r.changes, outcome: { result: 'ok', summary: '提議。' } } as never)
  }

  it('確認或不確認一筆已經不在的提議：擋下「這筆提議已經不在了。」', () => {
    const g = game()
    expect(() => confirmRel(g.k, g.state, 0)).toThrow('這筆提議已經不在了。')
    expect(() => dismissRel(g.k, g.state, 3)).toThrow(ActionBlocked)
  })

  it('AI 提議清除（null）：確認之後標籤清掉、待確認的那筆跟著拿掉', () => {
    const g = game()
    g.commit(setRel(g.k, g.state, HOLDER_NPC, 'friend'))
    propose(g, null)
    expect(relPending(g.state)).toHaveLength(1)
    const d = confirmRel(g.k, g.state, 0)
    expect(d.timeline[0]!.text).toMatch(/^確認了：清掉和.+的關係標籤。$/)
    g.commit(d)
    expect(relTagOf(g.state, HOLDER_NPC)).toBeNull()
    expect(relPending(g.state)).toEqual([])
  })

  it('自己改：本來就沒有標籤又要清除、已經是那一個：各一句', () => {
    const g = game()
    expect(setRelBlock(g.k, g.state, HOLDER_NPC, null)).toBe('他本來就沒有關係標籤。')
    g.commit(setRel(g.k, g.state, HOLDER_NPC, 'rival'))
    expect(setRelBlock(g.k, g.state, HOLDER_NPC, 'rival')).toBe('他已經是「宿敵」了。')
    expect(setRelBlock(g.k, g.state, 'npc_nobody', 'friend')).toBe('你還不認識這個人，沒辦法改他的關係標籤。')
  })
})
