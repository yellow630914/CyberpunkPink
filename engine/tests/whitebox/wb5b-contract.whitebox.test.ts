// 白箱第 5b 批（W5b-4～W5b-8、W5b-26）：features/contract 沒走到的分支（持約人寫成 id 的解法、改契約的三個效果做不成時的原因、格式、條件 contract 的持約人那一面）。
// 不變式：見 dev/work/whitebox-5b.md（4159～4184）。
// 範圍：dev/work/whitebox-plan.md 第 5 批；起點 dev/reports/whitebox/coverage-0.md。
// 規格：LEWD_SYSTEM 第 7 節（7.1 橋權、7.3 指令、7.5 規矩與持約人）；EVENTS 4.5 節；dev/work/M4-contract.md「新的格式與鍵」、M4-contract-holder.md；
//       M7-engine-H BN15、BO10；M7-engine-I BR3；dev/adr/0054 第四節、0056 第十節。一局：makeBodyGame（bodyWorld：勢力 f_tw_eden、契約人阿音 npc_tw_ayin）。

import { describe, expect, it } from 'vitest'
import type { Game } from '../../src'
import { effectCtx } from '../../src'
import { curfewMinute, extOf, readExt } from '../../src/features/contract/model'
import { HOLDER_NPC, applyEffects, makeActor, makeBodyGame } from '../../src/testkit'

type Rec = Record<string, unknown>
const EDEN = { kind: 'eden', name: '樂園', faction: 'f_tw_eden' }
const game = (): Game => makeBodyGame().game

/** 驗、算、套：回傳格式錯誤、套下去的變更與落空的原因（clamp 的提醒）。 */
function fx(g: Game, effects: Rec[], actor = 'pc'): { errors: string[]; changes: unknown[]; notes: string[]; lines: string[] } {
  const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor })
  const errors = g.k.effects.validate(effects as never, ctx)
  if (errors.length) return { errors, changes: [], notes: [], lines: [] }
  const res = g.k.effects.resolve(effects as never, ctx)
  const notes = res.clamps.map((c) => (c as { notice?: string }).notice ?? '')
  if (res.changes.length) expect(applyEffects(g, effects, actor).errors).toEqual([])
  return { errors: res.errors, changes: res.changes, notes, lines: res.lines }
}
const sign = (g: Game, o: Rec = {}) => expect(fx(g, [{ kind: 'contract_sign', type: 'work', holder: EDEN, ...o }]).errors).toEqual([])
const mine = (g: Game) => extOf(g.state).mine!
const hold = (g: Game) => {
  g.state.actors[HOLDER_NPC] ??= makeActor({ id: HOLDER_NPC, name: '阿音', role: 'npc', age: 26 })
  expect(fx(g, [{ kind: 'contract_hold', npc: HOLDER_NPC, type: 'private' }]).errors).toEqual([])
  expect(extOf(g.state).held[HOLDER_NPC]).toBeDefined()
}

describe('W5b-4 持約人寫成 id（M7-engine-H BO10；M4-contract「holder 寫成勢力、人物的 id」）', () => {
  it('勢力：街頭的是 gang、其他是 corp，名字照勢力的；人物（內容裡的 NPC）是 person', () => {
    const g1 = game()
    sign(g1, { holder: 'f_tw_honey' })
    expect(mine(g1).holder).toEqual({ kind: 'gang', faction: 'f_tw_honey', name: '蜜糖會' })
    const g2 = game()
    sign(g2, { holder: 'f_tw_gallery' })
    expect(mine(g2).holder).toEqual({ kind: 'corp', faction: 'f_tw_gallery', name: '玻璃岸' })
    const g3 = game()
    sign(g3, { holder: HOLDER_NPC })
    expect(mine(g3).holder).toMatchObject({ kind: 'person', npc: HOLDER_NPC })
  })

  it('在場的角色（不在內容裡）也收，名字照角色的', () => {
    const g = game()
    g.state.actors.npc_tmp = makeActor({ id: 'npc_tmp', name: '臨時的人', role: 'npc' })
    sign(g, { holder: 'npc_tmp' })
    expect(mine(g).holder).toEqual({ kind: 'person', npc: 'npc_tmp', name: '臨時的人' })
  })

  it('查不到的 id、壞掉的物件：格式錯誤寫明要怎麼寫；bridge_right 一樣', () => {
    const g = game()
    expect(fx(g, [{ kind: 'contract_sign', type: 'work', holder: 'f_ghost' }]).errors.join()).toMatch(/holder：查不到持約人 f_ghost/)
    expect(fx(g, [{ kind: 'contract_sign', type: 'work', holder: { kind: 'boss' } }]).errors.join()).toMatch(/holder：要是 \{ kind: eden／gang／corp／person/)
    expect(fx(g, [{ kind: 'bridge_right', holder: 'f_ghost', level: 'read', source: 'loan' }]).errors.join()).toMatch(/holder：查不到持約人 f_ghost/)
    expect(fx(g, [{ kind: 'bridge_right', holder: EDEN, level: 'admin', source: 'loan' }]).errors.join()).toMatch(/level 只能是 read、limit/)
  })

  it('bridge_right：同一個持約人、同一級、同一個來源只記一筆；說明寫持約人的名字', () => {
    const g = game()
    const r = fx(g, [{ kind: 'bridge_right', holder: 'f_tw_eden', level: 'limit', source: 'loan' }])
    expect(r.lines).toEqual(['樂園拿到了你的限制級橋權。'])
    expect(fx(g, [{ kind: 'bridge_right', holder: 'f_tw_eden', level: 'limit', source: 'loan' }]).changes).toEqual([])
    expect(extOf(g.state).rights).toHaveLength(1)
  })
})

describe('W5b-5 contract_term 做不成時落空、寫原因（M7-engine-H BN15；LEWD_SYSTEM 7.5 節）', () => {
  it('身上沒有契約／不是持有的人：落空並說是哪一種', () => {
    const g = game()
    expect(fx(g, [{ kind: 'contract_term', op: 'add' }]).notes).toEqual(['你身上沒有管理級的契約，沒有規矩可以改。'])
    expect(fx(g, [{ kind: 'contract_term', op: 'add', npc: HOLDER_NPC }]).notes).toEqual(['對方不是你持有契約的人，規矩沒有改。'])
  })

  it('同一條規矩不重複加；拿掉對不上的那一條落空', () => {
    const g = game()
    sign(g)
    fx(g, [{ kind: 'contract_term', op: 'add', rule: { kind: 'zone', value: 'tw_under' } }])
    expect(fx(g, [{ kind: 'contract_term', op: 'add', rule: { kind: 'zone', value: 'tw_under' } }]).notes).toEqual(['這一條規矩已經寫在契約上了。'])
    expect(fx(g, [{ kind: 'contract_term', op: 'remove', rule: { kind: 'zone', value: 'tw_hive' } }]).notes).toEqual(['契約上沒有這一條規矩可以拿掉。'])
    expect(fx(g, [{ kind: 'contract_term', op: 'remove', rule: { kind: 'curfew' } }]).notes).toEqual(['契約上沒有這一條規矩可以拿掉。'])
    expect(mine(g).rules).toEqual([{ kind: 'zone', value: 'tw_under' }])
    fx(g, [{ kind: 'contract_term', op: 'remove' }])
    expect(fx(g, [{ kind: 'contract_term', op: 'remove' }]).notes).toEqual(['契約上沒有這一條規矩可以拿掉。'])
  })

  it('持有的人那一份：說明寫「你在他的契約上……」；拿掉也是', () => {
    const g = game()
    hold(g)
    const name = g.state.actors[HOLDER_NPC]!.name
    expect(fx(g, [{ kind: 'contract_term', op: 'add', npc: HOLDER_NPC }]).lines[0]).toContain(`你在${name}的契約上加了一條規矩：`)
    expect(fx(g, [{ kind: 'contract_term', op: 'remove', npc: HOLDER_NPC }]).lines[0]).toContain(`你把${name}契約上的一條規矩拿掉了：`)
  })

  it('格式：rule 不是物件、拿掉時 kind 不認得或 value 是物件、加的時候規矩寫壞、npc 不是字串', () => {
    const g = game()
    const err = (e: Rec) => fx(g, [{ kind: 'contract_term', ...e }]).errors.join('\n')
    expect(err({ op: 'add', rule: 'curfew' })).toMatch(/rule 要是 \{ kind, value, wearing\? \}/)
    expect(err({ op: 'remove', rule: { kind: 'diet' } })).toMatch(/rule\.kind 只能是 zone、curfew、dress/)
    expect(err({ op: 'remove', rule: { kind: 'zone', value: { a: 1 } } })).toMatch(/rule\.value 要是字串或數字/)
    expect(err({ op: 'add', rule: { kind: 'diet', value: 1 } })).toMatch(/rule：規矩的種類只能是/)
    expect(err({ op: 'add', npc: 3 })).toMatch(/npc 要是角色的 id/)
    expect(err({ op: 'add', extra: 1 })).toMatch(/extra：沒有這個欄位/)
  })
})

describe('W5b-6 order_state 做不成時落空、寫原因（M7-engine-H BN15；M7-engine-I BR3；LEWD_SYSTEM 7.3 節）', () => {
  const order = (g: Game, kind = 'errand', o: Rec = {}) => expect(fx(g, [{ kind: 'order', order_kind: kind, ...o }]).errors).toEqual([])

  it('沒有契約、不是主角、沒有還沒了結的指令：各一句', () => {
    const g = game()
    expect(fx(g, [{ kind: 'order_state', to: 'now' }]).notes).toEqual(['你身上沒有管理級的契約，沒有指令可以改。'])
    sign(g)
    g.state.actors.mate = makeActor({ id: 'mate', name: '同伴' })
    expect(fx(g, [{ kind: 'order_state', to: 'now' }], 'mate').notes).toEqual(['你身上沒有管理級的契約，沒有指令可以改。'])
    expect(fx(g, [{ kind: 'order_state', to: 'delay' }]).notes).toEqual(['沒有還沒了結的指令可以改。'])
  })

  it('forced：已經是強制的落空；「主角非自願」關著時差事與工作以外的不能強制（LEWD_SYSTEM 7.3 節）', () => {
    const g = game()
    sign(g)
    order(g, 'errand')
    fx(g, [{ kind: 'order_state', to: 'forced' }])
    expect(fx(g, [{ kind: 'order_state', to: 'forced' }]).notes).toEqual(['這一條差事已經是強制的了。'])
    const h = game()
    h.state.rules = { ...h.state.rules, contentOff: [...h.state.rules.contentOff, 'pc_unwilling'] }
    sign(h)
    order(h, 'serve')
    expect(fx(h, [{ kind: 'order_state', to: 'forced' }]).notes).toEqual(['「侍奉」這一類的指令不會被強制（「主角非自願」關著）。'])
    expect(mine(h).queue[0]!.state).not.toBe('forced')
  })

  it('寫了 order_kind 只改那一種；寫了 order 只改那一條；對不上的落空', () => {
    const g = game()
    sign(g)
    order(g, 'errand', { hours: 10 })
    order(g, 'work', { hours: 10 })
    const [a, b] = mine(g).queue
    fx(g, [{ kind: 'order_state', to: 'delay', hours: 1, order_kind: 'work' }])
    expect(mine(g).queue[1]!.deadline).toBe(b!.deadline + 60)
    expect(mine(g).queue[0]!.deadline).toBe(a!.deadline)
    fx(g, [{ kind: 'order_state', to: 'delay', hours: 1, order: a!.id }])
    expect(mine(g).queue[0]!.deadline).toBe(a!.deadline + 60)
    expect(fx(g, [{ kind: 'order_state', to: 'delay', order: 'o_ghost' }]).notes).toEqual(['沒有還沒了結的指令可以改。'])
  })

  it('now：剛逾期（了結不到 24 小時）的那一條拉回照做中；超過 24 小時的拉不回來（M7-engine-I BR3）', () => {
    const g = game()
    sign(g)
    order(g, 'errand', { hours: 10 })
    const now = mine(g).queue[0]!.issued
    const c = extOf(g.state)
    c.mine!.queue[0] = { ...c.mine!.queue[0]!, state: 'overdue', closed: now - 25 * 60, outcome: { result: 'overdue', text: '逾期。' } } as never
    g.state.ext.contract = c as never
    expect(fx(g, [{ kind: 'order_state', to: 'now' }]).notes).toEqual(['沒有還沒了結的指令可以改。'])
    const d = extOf(g.state)
    d.mine!.queue[0] = { ...d.mine!.queue[0]!, closed: now - 60 } as never
    g.state.ext.contract = d as never
    const r = fx(g, [{ kind: 'order_state', to: 'now' }])
    expect(r.lines[0]).toMatch(/叫了回來：你現在就要去做/)
    expect(mine(g).queue[0]).toMatchObject({ state: 'doing', deadline: now + 120 })
    expect(mine(g).queue[0]!.closed).toBeUndefined()
  })

  it('npc 寫了但不是持有的人：落空', () => {
    const g = game()
    expect(fx(g, [{ kind: 'order_state', to: 'cancel', npc: HOLDER_NPC }]).notes).toEqual(['對方不是你持有契約的人。'])
  })

  it('格式：to 不認得、hours 超過 30 天或是 0、order 不是字串、order_kind 不認得、npc 不是字串、多一欄', () => {
    const g = game()
    const err = (e: Rec) => fx(g, [{ kind: 'order_state', ...e }]).errors.join('\n')
    expect(err({ to: 'later' })).toMatch(/to 只能是 forced、delay、cancel、now/)
    expect(err({ to: 'delay', hours: 24 * 30 + 1 })).toMatch(/hours 要是大於 0、最多 720 的小時數/)
    expect(err({ to: 'delay', hours: 0 })).toMatch(/hours 要是大於 0/)
    expect(err({ to: 'now', order: 3 })).toMatch(/order 要是指令的 id/)
    expect(err({ to: 'now', order_kind: 'kill' })).toMatch(/order_kind 只能是/)
    expect(err({ to: 'cancel', npc: 3 })).toMatch(/npc 要是角色的 id/)
    expect(err({ to: 'now', extra: 1 })).toMatch(/extra：沒有這個欄位/)
  })
})

describe('W5b-7 contract_relation 做不成時落空（M7-engine-H BN15；LEWD_SYSTEM 7.5 節）', () => {
  it('沒有契約、不是持有的人、已經是那一種關係：各一句', () => {
    const g = game()
    expect(fx(g, [{ kind: 'contract_relation', to: 'up' }]).notes).toEqual(['你身上沒有管理級的契約。'])
    expect(fx(g, [{ kind: 'contract_relation', to: 'up', npc: HOLDER_NPC }]).notes).toEqual(['對方不是你持有契約的人。'])
    sign(g, { relation: 'play' })
    expect(fx(g, [{ kind: 'contract_relation', to: 'play' }]).notes).toEqual(['你們已經是「情趣」了。'])
    fx(g, [{ kind: 'contract_relation', to: 'up' }])
    expect(mine(g).relation).toBe('lover') // 情趣往上一階是戀人
  })

  it('格式：npc 不是字串、多一欄', () => {
    const g = game()
    expect(fx(g, [{ kind: 'contract_relation', to: 'up', npc: 3 }]).errors.join()).toMatch(/npc 要是角色的 id/)
    expect(fx(g, [{ kind: 'contract_relation', to: 'up', why: 'x' }]).errors.join()).toMatch(/why：沒有這個欄位/)
  })
})

describe('W5b-8 條件 contract 的持約人那一面、order_pending（M4-contract「條件」；M4-contract-holder）', () => {
  const test = (g: Game, c: Rec) => g.k.conditions.test(c as never, { k: g.k, state: g.state } as never)

  it('side holder：沒有持有不成立；npc、type、holder_kind 都對得上才成立', () => {
    const g = game()
    expect(test(g, { kind: 'contract', side: 'holder' })).toBe(false)
    hold(g)
    expect(test(g, { kind: 'contract', side: 'holder' })).toBe(true)
    expect(test(g, { kind: 'contract', side: 'holder', npc: HOLDER_NPC, type: 'private', holder_kind: 'person' })).toBe(true)
    expect(test(g, { kind: 'contract', side: 'holder', npc: 'npc_other' })).toBe(false)
    expect(test(g, { kind: 'contract', side: 'holder', type: 'debt' })).toBe(false)
    expect(test(g, { kind: 'contract', side: 'holder', holder_kind: 'eden' })).toBe(false)
  })

  it('side bound：勢力持約人寫了 npc 就不成立；order_pending 照種類', () => {
    const g = game()
    sign(g, { orders: ['errand', 'work'] })
    expect(test(g, { kind: 'contract', side: 'bound', holder_kind: 'eden' })).toBe(true)
    expect(test(g, { kind: 'contract', side: 'bound', npc: HOLDER_NPC })).toBe(false)
    expect(test(g, { kind: 'order_pending' })).toBe(false)
    expect(fx(g, [{ kind: 'order', order_kind: 'work' }]).errors).toEqual([])
    expect(test(g, { kind: 'order_pending', order_kind: 'work' })).toBe(true)
    expect(test(g, { kind: 'order_pending', order_kind: 'errand' })).toBe(false)
  })

  it('格式：side、type、holder_kind、npc、order_kind 寫錯都擋', () => {
    const g = game()
    const p = (c: Rec) => g.k.conditions.validate(c)
    expect(p({ kind: 'contract', side: 'both' }).join()).toMatch(/side 只能是/)
    expect(p({ kind: 'contract', side: 'bound', type: 'love' }).join()).toMatch(/type 只能是/)
    expect(p({ kind: 'contract', side: 'bound', holder_kind: 'boss' }).join()).toMatch(/holder_kind 只能是/)
    expect(p({ kind: 'contract', side: 'bound', npc: 3 }).join()).toMatch(/npc 要是角色的 id/)
    expect(p({ kind: 'order_pending', order_kind: 'kill' }).join()).toMatch(/order_kind 只能是/)
  })
})

describe('W5b-26 讀存檔：state.ext.contract 寫好的整份讀得回來、壞掉的欄位用預設（LEWD_SYSTEM 第 7 節；DATA 第 5 節）', () => {
  const HOLDER = { kind: 'person', name: '阿音', npc: 'npc_a', faction: 'f_a', place: { district: 'd', block: 'b', facility: 'F1' }, freq: 0.5 }
  const ORDER = { id: 'o1', kind: 'errand', from: '阿音', issued: 10, deadline: 20, state: 'overdue', place: { block: 'b' }, asked: true, arrived: true, closed: 15, lapsed: true, outcome: { result: 'overdue', text: '逾期。' } }
  const CONTRACT = {
    id: 'c1', holder: HOLDER, type: 'debt', orders: ['errand', 'work'], debt: 500, until: 99, relation: 'play', rules: [{ kind: 'curfew', value: '23:30' }, { kind: 'dress', value: '制服', dress: { items: ['x'] }, wearing: [{ slot: 'top' }] }],
    queue: [ORDER], mark: { covered: true }, was_class: 'citizen', complied: 3, report_weekday: 2, interest_at: 50, signed: 1, oath: { a: [1] }, talked: 7,
  }

  it('寫好的每一欄都讀得回來（不丟資料）', () => {
    const full = {
      mine: CONTRACT,
      held: { npc_b: { ...CONTRACT, id: 'h1', home: 'mine', split: 0.3, triggered: { visit: 3 }, origin: '舊債', job: '洗碗', lent: { to: '別人', until: 77 } } },
      rights: [{ holder: HOLDER, level: 'read', source: 'loan' }], seq: 4,
      notes: [{ kind: 'release', text: '解約。', order: 'o1', result: 'released', npc: 'npc_b', stay: false, relation: 'lover' }],
    }
    const got = readExt(structuredClone(full))
    expect(got.mine).toEqual(CONTRACT)
    expect(got.rights).toEqual(full.rights)
    expect(got.seq).toBe(4)
    expect(got.notes).toEqual(full.notes)
    expect(got.held.npc_b).toMatchObject({ id: 'h1', split: 0.3, origin: '舊債', job: '洗碗', lent: { to: '別人', until: 77 }, queue: [ORDER] })
  })

  it('壞掉的：不是物件是空的；契約本身讀不出來是 null；壞的指令、規矩、橋權、通知丟掉；數字超出範圍用預設', () => {
    expect(readExt('x')).toEqual({ mine: null, held: {}, rights: [], seq: 0, notes: [] })
    expect(readExt({ mine: { ...CONTRACT, holder: { kind: 'boss', name: 'x' } } }).mine).toBeNull()
    expect(readExt({ mine: { ...CONTRACT, signed: 1.5 } }).mine).toBeNull()
    const r = readExt({
      mine: { ...CONTRACT, orders: 'x', relation: 'boss', rules: [{ kind: 'diet', value: 1 }, { kind: 'zone', value: {} }], queue: [{ ...ORDER, state: 'later' }, 'x'], complied: -1, debt: -5, report_weekday: 7, was_class: '' },
      held: { a: { ...CONTRACT, home: 'castle', split: 2, triggered: { visit: -1, nope: 1 }, origin: 3, lent: { to: '' } }, b: 'x' },
      rights: [{ holder: HOLDER, level: 'admin', source: 'x' }], seq: -2, notes: [{ kind: 'gossip', text: 'x' }, { kind: 'sign' }],
    })
    expect(r.mine).toMatchObject({ orders: ['errand', 'modify', 'serve', 'work', 'report', 'lend'], relation: 'formal', rules: [], queue: [], complied: 0 })
    expect(r.mine!.debt).toBeUndefined()
    expect(r.mine!.report_weekday).toBeUndefined()
    expect(Object.keys(r.held)).toEqual(['a'])
    expect(r.held.a).toMatchObject({ home: 'own', triggered: {}, origin: '' })
    expect(r.held.a!.split).toBeGreaterThanOrEqual(0)
    expect(r.held.a!.split).toBeLessThanOrEqual(1)
    expect(r.held.a!.lent).toBeUndefined()
    expect(r.rights).toEqual([])
    expect(r.seq).toBe(0)
    expect(r.notes).toEqual([])
  })

  it('宵禁的時間：0～23 的整點、HH:MM；其他照預設 22:00', () => {
    expect(curfewMinute({ value: 0 })).toBe(0)
    expect(curfewMinute({ value: 23 })).toBe(23 * 60)
    expect(curfewMinute({ value: ' 02:05 ' })).toBe(125)
    for (const v of [24, -1, 1.5, '24:00', '12:60', 'midnight']) expect(curfewMinute({ value: v as never }), String(v)).toBe(22 * 60)
  })
})
