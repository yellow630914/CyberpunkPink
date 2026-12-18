// 白箱第 5b 批（W5b-14～）：features/opinion 沒走到的分支（被動與反應的一句說明）。
// 不變式：見 dev/work/whitebox-5b.md（4159～4184）。
// 範圍：dev/work/whitebox-plan.md 第 5 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：dev/adr/0022（輿論戰的被動與反應）；M6 收尾修正批庚 2（說明句由效果與修正自己的欄位組出來，不寫死數字）；OPINION 第 4、5 節。內容一律是測試自帶的假資料。

import { describe, expect, it } from 'vitest'
import { createKernel } from '../../src'
import { moveProblems, openProblems, passiveProblems } from '../../src/features/opinion/hooks'
import { TRIGGER_TEXT, effectsText, modText, opEffectText, passiveText, reactNeed, reactText } from '../../src/features/opinion/describe'
import type { OpEffect, OpMod, OpReact } from '../../src/features/opinion/hooks'
import { makeState } from '../../src/testkit'

const k = createKernel([])
const state = makeState()
const t = (e: Record<string, unknown>) => opEffectText(k, state, e as OpEffect)

describe('W5b-14 戰役效果的一句說明（dev/adr/0022；M6 收尾修正批庚 2）', () => {
  it('每一種效果的句子照自己的欄位組；正負號照數字', () => {
    expect(t({ kind: 'voice', amount: 3 })).toBe('你的聲量 +3')
    expect(t({ kind: 'foe_voice', amount: -2 })).toBe('對手的聲量 −2')
    expect(t({ kind: 'wind', amount: 0 })).toBe('風向 +0')
    expect(t({ kind: 'draw', n: 2 })).toBe('抽 2 張牌')
    expect(t({ kind: 'draw', n: 2, then_discard: 1 })).toBe('抽 2 張牌，再棄 1 張')
    expect(t({ kind: 'capture_extra', n: 1 })).toBe('這回合多佔 1 格')
    expect(t({ kind: 'capture_extra', n: 1, def: -1, any: true })).toBe('這回合多佔 1 格（防守 −1），不必相鄰')
    expect(t({ kind: 'def_mod', amount: 2, scope: 'next' })).toBe('你佔格子的防守 +2（下一次）')
    expect(t({ kind: 'def_mod', amount: 2, scope: 'turn' })).toBe('你佔格子的防守 +2（這回合）')
    expect(t({ kind: 'def_mod', amount: 2 })).toBe('你佔格子的防守 +2（到這場結束）')
    expect(t({ kind: 'card_mod', card: 'fuel', mult: 2, scope: 'turn' })).toBe('這回合的料牌數字 ×2')
    expect(t({ kind: 'card_mod', card: 'line', amount: -1 })).toBe('到這場結束的說法牌數字 −1')
    expect(t({ kind: 'ep', amount: 1 })).toBe('編輯點 +1')
    expect(t({ kind: 'ep', amount: 1, scope: 'war' })).toBe('編輯點 +1（到這場結束）')
    expect(t({ kind: 'foe_pr', amount: -1 })).toBe('對手下一回合的公關點 −1')
    expect(t({ kind: 'free_adjacency', scope: 'turn' })).toBe('這回合佔領不必相鄰')
    expect(t({ kind: 'free_adjacency' })).toBe('到這場結束，佔領不必相鄰')
    expect(t({ kind: 'negate' })).toBe('讓那一步無效')
    expect(t({ kind: 'reverse' })).toBe('那一次的風向反過來往你這邊推')
    expect(t({ kind: 'retake' })).toBe('把被搶的那一格搶回來')
    expect(t({ kind: 'link_voice', amount: 1 })).toBe('把前面階段拿到的連動再用一次，聲量 +1')
    expect(t({ kind: 'bust_shield', n: 2 })).toBe('假身分的保護多 2 次')
    expect(t({ kind: 'stance' })).toBe('換姿態')
  })

  it('設防：選的一格、全部、指定的格子（認得的用格子的名字，不認得的照寫）、幾格；超過一回合補回合數', () => {
    expect(t({ kind: 'guard', cells: 'pick' })).toBe('替你選的一格設防')
    expect(t({ kind: 'guard', cells: 'all', rounds: 2 })).toBe('替你所有的格子設防（2 回合）')
    expect(t({ kind: 'guard', cells: ['doujin', 'x_cell', 3] })).toBe('替「同人圈」、「x_cell」設防')
    expect(t({ kind: 'guard', cells: 2, rounds: 1 })).toBe('替你的 2 格設防')
  })

  it('直接佔下：選的一格或指定的格子', () => {
    expect(t({ kind: 'take', cells: 'pick' })).toBe('直接佔下你選的一格（不必相鄰、不花聲量）')
    expect(t({ kind: 'take', cells: ['wall'] })).toBe('直接佔下「牆報」（不必相鄰、不花聲量）')
  })

  it('檢定：d20 或技能檢定；成功、失敗兩邊的效果接在後面，沒寫就不寫', () => {
    expect(t({ kind: 'roll', skill: 'd20', dc: 12 })).toBe('擲 d20對 12')
    expect(t({ kind: 'roll', skill: 'charm', dc: 15, pass: [{ kind: 'voice', amount: 2 }], fail: [{ kind: 'wind', amount: -1 }, { kind: 'mark' }] })).toBe('擲檢定對 15，成功：你的聲量 +2，失敗：風向 −1')
  })

  it('沒有東西給玩家看的（mark、不認得的）是 null；一串效果略過它們', () => {
    expect(t({ kind: 'mark' })).toBeNull()
    expect(effectsText(k, state, [{ kind: 'mark' } as OpEffect, { kind: 'negate' } as OpEffect])).toBe('讓那一步無效')
    expect(effectsText(k, state, [])).toBe('')
  })

  it('戰役外的效果：認得、驗得過的寫「結算時：……」；不認得、寫壞、沒有句子的退回通用的一句', () => {
    const fallback = '戰役外還有一筆後果，結算時才算'
    expect(t({ kind: 'out', effect: { kind: 'time', hours: 0.5 } })).toMatch(/^結算時：時間：過了/)
    expect(t({ kind: 'out', effect: { kind: 'nope' } })).toBe(fallback)
    expect(t({ kind: 'out', effect: { kind: 'time', hours: 'x' } })).toBe(fallback)
    expect(t({ kind: 'out', effect: { kind: 'flag', key: 'k', value: true } })).toBe(fallback) // 旗標沒有給玩家看的句子
    expect(t({ kind: 'out', effect: ['x'] })).toBe(fallback)
    expect(t({ kind: 'out' })).toBe(fallback)
  })
})

describe('W5b-15 被動修正與反應的一句說明（dev/adr/0022；M6 收尾修正批庚 2）', () => {
  const m = (o: Record<string, unknown>) => modText(o as unknown as OpMod)

  it('每一種修正的句子', () => {
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ kind: 'ep', amount: 1 }, '編輯點 +1'],
      [{ kind: 'ep_cap', amount: 2 }, '編輯點的上限 +2'],
      [{ kind: 'open_hand', amount: 1 }, '開場手牌 +1'],
      [{ kind: 'open_voice', amount: -1 }, '開場聲量 −1'],
      [{ kind: 'open_wind', amount: 1 }, '開場風向 +1'],
      [{ kind: 'fuel_first', amount: 1 }, '每回合打出的第一張料牌聲量 +1'],
      [{ kind: 'fuel_first2', amount: 1 }, '每回合打出的前兩張料牌聲量各 +1'],
      [{ kind: 'line_first', amount: 1 }, '每回合打出的第一張說法牌風向 +1'],
      [{ kind: 'wind_first', amount: 1 }, '每回合第一次推風向 +1'],
      [{ kind: 'cred_line_at', amount: 60 }, '公信力 60 以上，說法牌就算有加成'],
      [{ kind: 'def_own', amount: 1 }, '你每一格的防守 +1'],
      [{ kind: 'def_first_empty', amount: 2 }, '第一次佔沒人的格子，防守 +2'],
      [{ kind: 'def_cell', cell: 'tape', amount: 1, once: true }, '「帶子街」防守 +1（只算第一次）'],
      [{ kind: 'def_cell', cell: 'nope', amount: 1 }, '指定的那一格防守 +1'],
      [{ kind: 'draw_extra', amount: 1 }, '每回合多抽 1 張牌'],
      [{ kind: 'foe_release', amount: -2 }, '對手發稿的聲量 −2'],
      [{ kind: 'shield', what: ['deny', 'mute'], n: 2 }, '抵銷對手的deny、mute 2 次'],
      [{ kind: 'shield' }, '抵銷對手的行動 1 次'],
      [{ kind: 'forged_ok' }, '假料可以帶進牌庫'],
      [{ kind: 'free_army' }, '這一場第一張水軍不花編輯點'],
      [{ kind: 'def_after_guard', amount: 1 }, '設防的下一回合，防守 +1'],
      [{ kind: 'out_half', what: '錢' }, '錢的損失減半'],
      [{ kind: 'out_half' }, '戰役外的損失減半'],
      [{ kind: 'bust_narrow', amount: 1 }, '假牌被拆穿的門檻 −1'],
      [{ kind: 'mystery' }, 'mystery'],
      [{ kind: 'ep', amount: 1, when: 'cred>=50' }, '編輯點 +1（條件成立時）'],
    ]
    for (const [mod, text] of cases) expect(m(mod), JSON.stringify(mod)).toBe(text)
  })

  it('反應：觸發點有名字的用名字、沒有的照寫；沒效果寫「派上用場」；次數限制補在後面', () => {
    const r = (o: Partial<OpReact>) => reactText(k, state, { on: 'foe.release', effects: [], ...o } as OpReact)
    expect(r({ effects: [{ kind: 'negate' } as OpEffect] })).toBe(`${TRIGGER_TEXT['foe.release']}：讓那一步無效`)
    expect(r({ on: ['foe.deny', 'x.custom'] })).toBe('對手否認時、x.custom：派上用場')
    expect(r({ limit: [{ n: 1, per: 'war' }, { n: 2, per: 'turn' }] as never })).toBe('對手發稿時：派上用場（每場最多 1 次、每回合最多 2 次）')
    expect(r({ out: [{ kind: 'nope' }] })).toBe('對手發稿時：戰役外還有一筆後果，結算時才算')
  })

  it('反應要什麼：預留的編輯點；條件不成立時寫條件的說明，沒有說明或丟錯時寫通用的一句；成立的不列；都沒有是 null', () => {
    const base = { on: 'foe.release', effects: [] } as unknown as OpReact
    expect(reactNeed(k, state, base, undefined)).toBeNull()
    expect(reactNeed(k, state, { ...base, cost: 2 }, undefined)).toBe('預留 2 點編輯點')
    expect(reactNeed(k, state, { ...base, need: { kind: 'flag', key: 'paid', value: true } }, 'pc')).not.toBeNull()
    expect(reactNeed(k, state, { ...base, cost: 1, need: { kind: 'not_a_condition' } }, 'pc')).toBe('預留 1 點編輯點，要付出的代價現在付不起')
    const ok = { ...state, flags: { ...state.flags, paid: true } }
    expect(reactNeed(k, ok, { ...base, need: { kind: 'flag', key: 'paid', value: true } }, 'pc')).toBeNull()
  })

  it('一個被動的兩句：need 去重、用「；」接；什麼都沒有時寫「沒有可以顯示的效果」', () => {
    const r = { on: 'turn.start', effects: [], cost: 1 } as unknown as OpReact
    const p = passiveText(k, state, { id: 'p', owner: 't', name: '被動', mods: [{ kind: 'ep', amount: 1 }], reacts: [r, r] })
    expect(p.need).toBe('預留 1 點編輯點')
    expect(p.out).toBe('編輯點 +1；每回合開始時：派上用場；每回合開始時：派上用場')
    expect(passiveText(k, state, { id: 'p', owner: 't', name: '空的' })).toEqual({ need: null, out: '沒有可以顯示的效果' })
  })
})

describe('W5b-16 招、被動、反應、開場的格式（掛點 opinion.moves／passives／open 的回答；dev/adr/0022；OPINION 第 4、5 節）', () => {
  const MOVE = { id: 'mv', owner: 't', actor: 'pc', name: '爆料', cost: 2, effects: [{ kind: 'voice', amount: 2 }] }
  const has = (list: string[], text: string) => expect(list.some((x) => x.includes(text)), `${text}\n${list.join('\n')}`).toBe(true)

  it('招：寫對沒有問題；不是物件、缺欄、cost 超過 6、限制寫錯、need 不是物件、block 不是字串、沒有效果都擋', () => {
    expect(moveProblems(MOVE, k)).toEqual([])
    expect(moveProblems('x')).toEqual(['招要是 { id, owner, actor, name, cost, effects }'])
    has(moveProblems({ ...MOVE, name: '', actor: 3 }), '招「mv」的 name 要是字串')
    has(moveProblems({ id: '', owner: 't', actor: 'pc', cost: 1, effects: [] }), '這一招的 id 要是字串')
    has(moveProblems({ ...MOVE, cost: 7 }), '招「爆料」的 cost 要是 0～6 的整數')
    has(moveProblems({ ...MOVE, limit: { per: 'day', n: 1 } }), '招「爆料」.limit 要是 { per: turn 或 war, n: 1～9 }')
    has(moveProblems({ ...MOVE, limit: [{ per: 'turn', n: 1 }, { per: 'turn', n: 2 }] }), '寫成陣列時，每回合與每一場各最多一個')
    expect(moveProblems({ ...MOVE, limit: [{ per: 'turn', n: 1 }, { per: 'war', n: 2 }] })).toEqual([])
    has(moveProblems({ ...MOVE, need: 'cash' }), '招「爆料」的 need 要是條件（物件）')
    has(moveProblems({ ...MOVE, need: { kind: 'not_a_condition' } }, k), '招「爆料」的 need')
    has(moveProblems({ ...MOVE, when: 3 }), '招「爆料」.when 要是條件的字串')
    has(moveProblems({ ...MOVE, block: '' }), '招「爆料」的 block 要是灰掉的原因')
    has(moveProblems({ ...MOVE, effects: [] }), '招「爆料」的 effects 要是效果的陣列（至少一筆）')
    has(moveProblems({ ...MOVE, effects: ['x'] }), '招「爆料」的 effects[0] 要是 { kind, … }')
    has(moveProblems({ ...MOVE, effects: [{ kind: 'negate' }] }), '只能寫在反應（reacts）裡')
    has(moveProblems({ ...MOVE, effects: [{ kind: 'voice', amount: 1, need: 'x' }] }), 'effects[0].need 要是條件（物件）')
  })

  it('被動：缺欄、mods 與 reacts 都沒寫、open 沒有 stance、mods／reacts 不是陣列', () => {
    expect(passiveProblems('x')).toEqual(['被動要是 { id, owner, name, mods?, reacts? }'])
    has(passiveProblems({ id: 'p', owner: 't' }), '被動「p」的 name 要是字串')
    has(passiveProblems({ id: 'p', owner: 't', name: '被' }), '被動「被」要寫 mods 或 reacts')
    has(passiveProblems({ id: 'p', owner: 't', name: '被', mods: [], actor: 3 }), '的 actor 要是角色 id')
    has(passiveProblems({ id: 'p', owner: 't', name: '被', mods: [], stance: '' }), '的 stance 要是姿態技能的 id')
    has(passiveProblems({ id: 'p', owner: 't', name: '被', mods: [], open: true }), '的 open 只有姿態類的被動（有 stance）可以寫')
    expect(passiveProblems({ id: 'p', owner: 't', name: '被', mods: [], stance: 'sk', open: true })).toEqual([])
    has(passiveProblems({ id: 'p', owner: 't', name: '被', mods: 'x' }), '的 mods 要是修正的陣列')
    has(passiveProblems({ id: 'p', owner: 't', name: '被', reacts: 'x' }), '的 reacts 要是反應的陣列')
  })

  it('修正：不是物件、不在清單、數字超出範圍、none 類寫了不是整數的 amount、def_cell 的格子與 once、out_half 的 what、shield 的 what 與 n', () => {
    const mods = (m: unknown) => passiveProblems({ id: 'p', owner: 't', name: '被', mods: [m] })
    has(mods('x'), 'mods[0] 要是 { kind, amount? }')
    has(mods({ kind: 'fly' }), '不在修正的封閉清單裡')
    has(mods({ kind: 'def_own', amount: 9 }), 'mods[0].amount 要是 -3～3 的整數')
    has(mods({ kind: 'forged_ok', amount: 1.5 }), 'mods[0].amount 要是整數')
    has(mods({ kind: 'def_own', amount: 1, when: 'can_capture>0' }), '不能用 can_capture（只有對手的行動表能用）')
    has(mods({ kind: 'def_own', amount: 1, when: 'foo bar' }), 'mods[0].when「foo bar」寫錯了：')
    has(mods({ kind: 'def_cell', amount: 1, cell: 'nope', once: 'yes' }), 'mods[0].cell 要是格子的 id')
    has(mods({ kind: 'def_cell', amount: 1, cell: 'wall', once: 'yes' }), 'mods[0].once 要是 true 或 false')
    has(mods({ kind: 'out_half' }), 'mods[0].what 要是戰役外的效果的種類')
    has(mods({ kind: 'shield', what: ['lawyer', 'deny'], n: 1 }), 'mods[0].what 要是 lawyer、takedown、mute')
    has(mods({ kind: 'shield', what: [], n: 1 }), 'mods[0].what 要是 lawyer、takedown、mute')
    has(mods({ kind: 'shield', what: 'mute', n: 0 }), 'mods[0].n 要是 1～9 的整數')
    expect(mods({ kind: 'shield', what: 'mute', n: 1 })).toEqual([])
  })

  it('反應：不是物件、觸發點不認得、cost、out、if_mark、group、沒有效果；retake、reverse、negate、turn.start 的 cost 只能用在對的觸發點', () => {
    const reacts = (r: unknown) => passiveProblems({ id: 'p', owner: 't', name: '被', reacts: [r] }, k)
    const ok = { on: 'foe.release', effects: [{ kind: 'negate' }] }
    expect(reacts(ok)).toEqual([])
    has(reacts('x'), 'reacts[0] 要是 { on, effects }')
    has(reacts({ ...ok, on: 'foe.dance' }), 'reacts[0].on「foe.dance」不在觸發點的封閉清單裡')
    has(reacts({ ...ok, on: [] }), '不在觸發點的封閉清單裡')
    has(reacts({ ...ok, cost: 0 }), 'reacts[0].cost 要是 1～6 的整數')
    has(reacts({ ...ok, out: [{ kind: '' }] }), 'reacts[0].out 要是 k.effects 的效果的陣列')
    has(reacts({ ...ok, need: 'x' }), 'reacts[0].need 要是條件（物件）')
    has(reacts({ ...ok, need: { kind: 'not_a_condition' } }), 'reacts[0].need')
    has(reacts({ ...ok, if_mark: '' }), 'reacts[0].if_mark 要是旗標的名字')
    has(reacts({ ...ok, group: 3 }), 'reacts[0].group 要是字串')
    has(reacts({ ...ok, when: 3 }), 'reacts[0].when 要是條件的字串')
    has(reacts({ on: 'foe.release', effects: [] }), 'reacts[0].effects 要是效果的陣列（至少一筆）')
    has(reacts({ on: 'foe.release', effects: [{ kind: 'retake' }] }), 'retake 只能用在 cell.lost 的反應')
    has(reacts({ on: 'foe.release', effects: [{ kind: 'reverse' }] }), 'reverse 只能用在 foe.deny、foe.counter 的反應')
    has(reacts({ on: 'turn.start', effects: [{ kind: 'negate' }] }), 'negate 不能用在 cell.lost、turn.start、foe.takedown_done 的反應')
    has(reacts({ on: 'turn.start', cost: 1, effects: [{ kind: 'voice', amount: 1 }] }), 'turn.start 的反應沒有「沒用完的編輯點」可以預留')
    expect(reacts({ on: ['foe.deny', 'foe.counter'], effects: [{ kind: 'reverse' }] })).toEqual([])
  })

  it('開場：不是物件、缺 owner 與 line、每一個數字的範圍、格子、對手的花費、牌', () => {
    const OPEN = { owner: 't', line: '開場了。' }
    expect(openProblems(OPEN)).toEqual([])
    expect(openProblems(3)).toEqual(['開場要是 { owner, line, … }'])
    expect(openProblems({})).toEqual(['這一筆開場的 owner 要是字串', '這一筆開場的 line 要是進開場紀錄的一句話'])
    const bad: Array<[Record<string, unknown>, string]> = [
      [{ voice: 11 }, 'voice 要是 0～10 的整數'], [{ wind: 6 }, 'wind 要是 −5～5 的整數'], [{ cells: [] }, 'cells 要是格子 id 的陣列'], [{ cells: ['nope'] }, 'cells 要是格子 id 的陣列'],
      [{ hand: 6 }, 'hand 要是 0～5 的整數'], [{ foe_pr_first: 7 }, 'foe_pr_first 要是 0～6 的整數'], [{ foe_pr_round: 4 }, 'foe_pr_round 要是 −3～3 的整數'],
      [{ foe_voice: -11 }, 'foe_voice 要是 −10～10 的整數'], [{ foe_cells: ['nope'] }, 'foe_cells 要是格子 id 的陣列'], [{ foe_cost: {} }, 'foe_cost 要是 { 行動 id: 0～10 }'],
      [{ foe_cost: { release: 11 } }, 'foe_cost 要是 { 行動 id: 0～10 }'], [{ foe_cost: { dance: 1 } }, 'foe_cost 要是 { 行動 id: 0～10 }'], [{ cards: [] }, 'cards 要是牌的 id 的陣列'], [{ cards: [''] }, 'cards 要是牌的 id 的陣列'],
    ]
    for (const [patch, text] of bad) {
      const got = openProblems({ ...OPEN, ...patch })
      expect(got, text).toHaveLength(1)
      expect(got[0], text).toContain(`開場（t）的 ${text}`)
    }
  })
})
