// 白箱第 1 批（dev/work/whitebox-plan.md；dev/reports/whitebox/coverage-0.md）：core/rules 沒走到的、玩家碰得到的分支。
// 玩家碰得到的：AI 交的效果（閒話、區域狀態）寫壞或越界時被擋下或夾住、灰掉的條件給玩家看的那一句、區域狀態加不上去時的提醒。
// 每個測試名稱寫明在測哪一條規格（文件與節）或不變式（dev/invariants.md）。新的不變式寫在 dev/invariants.md（3985～3990）。

import { describe, expect, it } from 'vitest'
import type { DistrictStateInst, GameState, Kernel } from '../../src'
import { districtStateProblems, effectCtx, toMinutes } from '../../src'
import { makeBattleGame, makeKernel, makeState } from '../../src/testkit'

const STATES = [
  { id: 'gang_war', name: '火拼', text: '兩個幫派在街上開火。', days: [2, 5], weight: 0, tags: ['street'] },
  { id: 'martial_law', name: '戒嚴', text: '軍警接管。', days: [3, 7], ai: false },
  { id: 'harbor_fog', name: '濃霧', text: '港口起霧。', days: [1, 2], districts: ['harbor'] },
]
function kernel(): Kernel {
  const k = makeKernel()
  k.content.load('district_state', STATES)
  return k
}
const at = (day: number, hour = 12): GameState['time'] => ({ day, hour, minute: 0 })
const stateIn = (district: string | undefined, day = 3): GameState => makeState({ seed: 7, patch: { time: at(day), location: district ? { district } : {} } })
const builtin = (k: Kernel, s: GameState) => effectCtx(k, s, { source: 'builtin' })
const ai = (k: Kernel, s: GameState) => effectCtx(k, s, { source: 'ai' })
const add = (k: Kernel, s: GameState, inst: Omit<DistrictStateInst, 'key'>): void => k.changes.applyAll(s, [{ op: 'district.add', inst }])

describe('白箱 效果 district_state 加不上去的提醒（DOWNTIME 第 6 節；dev/adr/0025；EVENTS 2.4；不變式 3990）', () => {
  it('主角不在任何一區、效果也沒寫哪一區：不算錯，整筆拿掉，留一句提醒', () => {
    const k = kernel()
    const s = stateIn(undefined)
    const r = k.effects.resolve([{ kind: 'district_state', state: 'gang_war', hours: 5 }], builtin(k, s))
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([])
    expect(r.clamps.map((c) => c.notice)).toEqual(['不在任何一區，區域狀態沒有變'])
  })

  it('提早結束一種現在沒有的狀態：整筆拿掉，提醒寫出哪一區、哪一種', () => {
    const k = kernel()
    const s = stateIn('test')
    const r = k.effects.resolve([{ kind: 'district_state', state: 'gang_war', end: true }], builtin(k, s))
    expect(r.changes).toEqual([])
    expect(r.clamps[0]?.notice).toMatch(/現在沒有「火拼」/)
  })

  it('AI 加一種不會出現在這一區的狀態（districts 沒有這一區）：整筆拿掉；AI 不能加 ai: false 的', () => {
    const k = kernel()
    const s = stateIn('test')
    const fog = k.effects.resolve([{ kind: 'district_state', state: 'harbor_fog', hours: 3 }], ai(k, s))
    expect(fog.changes).toEqual([])
    expect(fog.clamps[0]?.notice).toMatch(/「濃霧」不會出現在/)
    const law = k.effects.resolve([{ kind: 'district_state', state: 'martial_law', hours: 3 }], ai(k, s))
    expect(law.changes).toEqual([])
    expect(law.clamps[0]?.notice).toBe('「戒嚴」只能由事件與劇情加上')
  })

  const BAD: Array<[string, Record<string, unknown>, RegExp]> = [
    ['提早結束寫了 end: false', { state: 'gang_war', end: false }, /end 只能寫 true/],
    ['提早結束又寫天數', { state: 'gang_war', end: true, days: 2 }, /days：提早結束（end）時不寫/],
    ['hours 與 days 都寫', { state: 'gang_war', hours: 2, days: 2 }, /hours 與 days 只寫一個/],
    ['hours 是 0', { state: 'gang_war', hours: 0 }, /hours 要是 1～/],
    ['days 是小數', { state: 'gang_war', days: 1.5 }, /days 要是 1～/],
    ['blocks 不是陣列', { state: 'gang_war', blocks: 'b1' }, /blocks 要是查得到的街區的 id 的陣列/],
    ['vars 不是物件', { state: 'gang_war', vars: 'x' }, /vars 要是 \{ 變數: 值 \}/],
    ['vars 寫了這一種沒有的變數', { state: 'gang_war', vars: { x: 'a' } }, /vars\.x：gang_war 沒有這個變數/],
    ['why 是空字串', { state: 'gang_war', why: '' }, /why 要是最多/],
    ['source 不是 id', { state: 'gang_war', source: 'Big City!' }, /source 要是 id/],
    ['district 不是 id', { state: 'gang_war', district: 'A B' }, /district："A B" 查不到這一區/],
    ['多一個欄位', { state: 'gang_war', extra: 1 }, /extra：沒有這個欄位/],
  ]
  it.each(BAD)('%s：效果驗不過（錯誤訊息點名欄位；AI 的整批重試）', (_n, e, want) => {
    const k = kernel()
    const s = stateIn('test')
    const r = k.effects.resolve([{ kind: 'district_state', ...e }], builtin(k, s))
    expect(r.errors.join('\n')).toMatch(want)
  })

  it('寫明 why、blocks 的加上去：記進那一筆；說明寫天數或小時', () => {
    const k = kernel()
    const s = stateIn('test')
    const r = k.effects.resolve([{ kind: 'district_state', state: 'gang_war', days: 2, why: '你開了第一槍', blocks: ['b1'] }], builtin(k, s))
    expect(r.errors).toEqual([])
    expect(r.changes[0]).toMatchObject({ op: 'district.add', inst: { why: '你開了第一槍', blocks: ['b1'], until: expect.any(Number) } })
    expect(r.lines.join('')).toMatch(/持續 2 天（你開了第一槍）/)
  })
})

describe('白箱 條件 district_state 灰掉時的那一句（DOWNTIME 第 6 節；dev/adr/0022 F10；不變式 3990）', () => {
  const k = kernel()
  const ctx = (s: GameState) => ({ state: s, stats: k.stats, timeRules: k.timeRules })

  it('寫了 text 照寫的；寫 tag 的說「有「標籤」的狀況」；都沒寫說「有區域狀態」；主角不在任何一區說「這一區」', () => {
    const s = stateIn('test')
    expect(k.conditions.explain({ kind: 'district_state', state: 'gang_war', text: '要等街上打起來。' }, ctx(s))).toBe('要等街上打起來。')
    expect(k.conditions.explain({ kind: 'district_state', tag: 'riot' }, ctx(s))).toMatch(/要正在有「riot」的狀況$/)
    expect(k.conditions.explain({ kind: 'district_state', state: ['gang_war', 'nope'] }, ctx(s))).toMatch(/要正在「火拼」或「nope」$/)
    expect(k.conditions.explain({ kind: 'district_state' }, ctx(stateIn(undefined)))).toBe('這一區要正在有區域狀態')
  })

  it('有對上 tag 的狀態時成立；tag 對不上不成立', () => {
    const s = stateIn('test')
    const now = toMinutes(s.time)
    add(k, s, { state: 'gang_war', district: 'test', from: now - 60, until: now + 600, source: 'event' })
    expect(k.conditions.test({ kind: 'district_state', tag: 'street' }, ctx(s))).toBe(true)
    expect(k.conditions.test({ kind: 'district_state', tag: 'riot' }, ctx(s))).toBe(false)
  })

  it('條件的格式：text 太長、state 不是 id、tag 是空字串、district 不是 id 各一句', () => {
    const p = k.conditions.validate({ kind: 'district_state', text: '字'.repeat(200), state: 3, tag: '', district: 'A B' })
    expect(p).toEqual([
      expect.stringMatching(/text 要是最多/), 'requires：state 要是狀態的 id 或 id 的陣列', 'requires：tag 要是狀態的標籤', 'requires：district 要是區的 id',
    ])
  })
})

describe('白箱 AI 放出的閒話（效果 buzz、buzz_end；MEDIA 13.3 節；dev/adr/0026 7.3 節；不變式 3990）', () => {
  const BAD: Array<[string, Record<string, unknown>, RegExp]> = [
    ['沒有寫關於誰', { text: '有人說話。' }, /npc、faction、pc 至少寫一個/],
    ['pc 寫 false', { text: '有人說話。', pc: false }, /pc 只能寫 true/],
    ['faction 不是 id', { text: '有人說話。', faction: 'A B' }, /faction："A B" 查不到這個勢力/],
    ['district 不是 id', { text: '有人說話。', pc: true, district: 'A B' }, /district："A B" 查不到這一區/],
    ['adult 不是布林', { text: '有人說話。', pc: true, adult: 'yes' }, /adult 要是布林/],
    ['tags 有空字串', { text: '有人說話。', pc: true, tags: [''] }, /tags 要是最多/],
    ['ref 是空字串', { text: '有人說話。', pc: true, ref: '' }, /ref 要是非空的文字/],
    ['from 是數字', { text: '有人說話。', pc: true, from: 3 }, /from 要是非空的文字/],
    ['heat 是 4', { text: '有人說話。', pc: true, heat: 4 }, /heat 要是 1～3/],
    ['fake 不是布林', { text: '有人說話。', pc: true, fake: 1 }, /fake 要是布林/],
  ]
  it.each(BAD)('%s：驗不過，訊息點名欄位', (_n, e, want) => {
    const k = kernel()
    const s = stateIn('test')
    expect(k.effects.resolve([{ kind: 'buzz', ...e }], ai(k, s)).errors.join('\n')).toMatch(want)
  })

  it('AI 寫的熱度 3：夾成 1、ref 與 from 拿掉；主角不在任何一區：整筆拿掉', () => {
    const k = kernel()
    const s = stateIn('test')
    const r = k.effects.resolve([{ kind: 'buzz', text: '碼頭有人被拍到。', pc: true, heat: 3, ref: 'x', from: 'y' }], ai(k, s))
    expect(r.errors).toEqual([])
    expect(r.changes[0]).toMatchObject({ op: 'buzz.add', entry: { heat: 1, source: 'ai' } })
    expect(r.changes[0]).not.toHaveProperty('entry.ref')
    const none = k.effects.resolve([{ kind: 'buzz', text: '碼頭有人被拍到。', pc: true }], ai(k, stateIn(undefined)))
    expect(none.changes).toEqual([])
    expect(none.clamps[0]?.notice).toMatch(/閒話只能從你現在所在的這一區傳出去/)
  })

  it('buzz_end：寫壞的各一句；沒有可以平息的整筆拿掉，提醒寫出是關於誰', () => {
    const k = kernel()
    const s = stateIn('test')
    const bad = (e: Record<string, unknown>) => k.effects.resolve([{ kind: 'buzz_end', ...e }], builtin(k, s)).errors.join('\n')
    expect(bad({})).toMatch(/npc、faction、pc 至少寫一個/)
    expect(bad({ pc: false })).toMatch(/pc 只能寫 true/)
    expect(bad({ faction: 'A B' })).toMatch(/faction："A B" 查不到這個勢力/)
    expect(bad({ pc: true, district: 'A B' })).toMatch(/district："A B" 查不到這一區/)
    expect(bad({ pc: true, count: 0 })).toMatch(/count 要是 1～/)
    s.actors.npc_a = { ...s.actors.pc!, id: 'npc_a', role: 'npc', name: '阿凜' }
    const r = k.effects.resolve([{ kind: 'buzz_end', npc: 'npc_a' }], builtin(k, s))
    expect(r.errors).toEqual([])
    expect(r.changes).toEqual([])
    expect(r.clamps[0]?.notice).toBe('沒有可以平息的閒話（關於阿凜）。')
    const me = k.effects.resolve([{ kind: 'buzz_end', pc: true }], builtin(k, s))
    expect(me.clamps[0]?.notice).toBe('沒有可以平息的閒話（關於你）。')
  })

  it('AI 不能用 buzz_end（ai: false 的效果；不變式第 128 條）', () => {
    const k = kernel()
    const s = stateIn('test')
    expect(k.effects.resolve([{ kind: 'buzz_end', pc: true }], ai(k, s)).errors.length).toBeGreaterThan(0)
  })

  it('條件 buzz 的格式：pc、here 只能寫 true，min_heat 1～3，fact 是布林，npc、faction 是 id', () => {
    const k = kernel()
    expect(k.conditions.validate({ kind: 'buzz', npc: 'A B', faction: 3, pc: false, here: 1, min_heat: 0, fact: 'y' })).toEqual([
      'requires：npc 要是人的 id', 'requires：faction 要是勢力的 id', 'requires：pc 只能寫 true', 'requires：here 只能寫 true', 'requires：min_heat 要是 1～3', 'requires：fact 要是布林',
    ])
  })
})

describe('白箱 區域狀態的資料格式（districtStateProblems；DOWNTIME 6.2 節；不變式 3990）', () => {
  const ok = { id: 'x', name: '狀況', text: '一句話。', days: [1, 3] }
  const BAD: Array<[string, Record<string, unknown>, RegExp]> = [
    ['vars 是空物件', { vars: {} }, /vars 要是 \{ 變數: \[可選的值\] \}/],
    ['vars 的名字是大寫', { vars: { Cat: [{ id: 'a' }] } }, /vars\.Cat：變數的名字要是小寫英文開頭/],
    ['vars 的值重複', { vars: { cat: [{ id: 'a' }, { id: 'a' }] } }, /vars\.cat：可選的值重複/],
    ['vars 的 name 是空字串', { vars: { cat: [{ id: 'a', name: '' }] } }, /vars\.cat\[0\]\.name 要是非空的文字/],
    ['trade 用了沒有宣告的 $變數', { trade: { $cat: 1.5 } }, /trade\.\$cat：\$cat 不是這個狀態的變數/],
    ['trade 的鍵不是 id', { trade: { 'A B': 1.5 } }, /trade\.A B：.*要是 id 或 \$變數/],
    ['trade 是空物件', { trade: {} }, /trade 要是/],
    ['shops.faction 不是字串', { shops: [{ close: 0.5, faction: 3 }] }, /shops\[0\]\.faction 要是勢力的 id 或 \$變數/],
    ['shops.close 是 0', { shops: [{ close: 0 }] }, /shops\[0\]\.close 要是大於 0、最多 1 的機率/],
    ['goods 的 legal 寫錯', { goods: [{ mult: 1.2, legal: ['nope'] }] }, /goods\[0\]\.legal 只能寫/],
    ['goods 的 used 不是布林', { goods: [{ mult: 1.2, used: 1 }] }, /goods\[0\]\.used 要是 true 或 false/],
    ['goods 的 item_categories 寫錯', { goods: [{ mult: 1.2, item_categories: ['nope'] }] }, /goods\[0\]\.item_categories 只能寫/],
    ['events 的 when 寫錯', { events: [{ mult: 1, when: 'noon' }] }, /events\[0\]\.when 只能是 day 或 night/],
    ['events 的 mult 是 11', { events: [{ mult: 11 }] }, /events\[0\]\.mult 要是 0～10 的倍率/],
    ['checks 的 amount 是 0', { checks: [{ amount: 0 }] }, /checks\[0\]\.amount 要是 −5～\+5 的整數/],
    ['checks 的 attrs 寫錯', { checks: [{ amount: 1, attrs: ['luck'] }] }, /checks\[0\]\.attrs 只能寫/],
    ['checks 的一列不是物件', { checks: ['x'] }, /checks\[0\] 要是一個物件/],
    ['bridges 不是物件', { bridges: 3 }, /bridges 要是 \{ close, open\?, dc\?, fee\? \}/],
    ['bridges 的 open 寫在 close 不是 all 時', { bridges: { close: 1, open: ['b1'] } }, /bridges\.open 要是街區的 id 的陣列，只在 close 是 all 時寫/],
    ['bridges 的 dc 是 40', { bridges: { close: 'all', dc: 40 } }, /bridges\.dc 要是 5～30 的整數/],
    ['bridges 的 fee 最少比最多大', { bridges: { close: 'all', fee: [5, 1] } }, /bridges\.fee 要是/],
    ['bridges 多一個鍵', { bridges: { close: 'all', x: 1 } }, /bridges\.x：沒有這個欄位/],
    ['power_out 寫 false', { power_out: false }, /power_out 只能寫 true/],
    ['sink_check 是 101', { sink_check: 101 }, /sink_check 要是 0～100 的整數/],
    ['scan 是 0', { scan: 0 }, /scan 要是 −3～\+3 的整數（不是 0）/],
    ['weights 的值是負的', { weights: { y: -1 } }, /weights 要是/],
    ['ai 不是布林', { ai: 'no' }, /ai 要是 true 或 false/],
    ['exclusive 不是 id', { exclusive: 'A B' }, /exclusive 要是互斥組的 id/],
    ['會被每週抽到的狀態太長', { weight: 1, days: [1, 30] }, /會被每週隨機抽到的狀態（weight 大於 0）最多/],
    ['weight 是負的', { weight: -1 }, /weight 要是 0 以上的數字/],
  ]
  it.each(BAD)('%s：一句話，不丟例外', (_n, patch, want) => {
    let p: string[] = []
    expect(() => { p = districtStateProblems({ ...ok, ...patch }) }).not.toThrow()
    expect(p.join('\n')).toMatch(want)
  })

  it('合格的一筆沒有問題（測試的前提）', () => {
    expect(districtStateProblems(ok)).toEqual([])
  })
})

describe('白箱 條件 ally_near 的邊角（M7-tuning-engine E10；dev/adr/0059 第五節；不變式第 2618 條）', () => {
  it('who 就是自己：不成立（不能和自己相鄰）；灰掉的那一句寫預設的格子差 1', () => {
    const g = makeBattleGame().game
    const ctx = { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules }
    expect(g.k.conditions.test({ kind: 'ally_near', who: 'pc' } as never, ctx)).toBe(false)
    expect(g.k.conditions.explain({ kind: 'ally_near', who: 'pc' } as never, ctx)).toBe('要和搭檔在同一場戰鬥裡、站得夠近（格子差 1 以內）')
    expect(g.k.conditions.validate({ kind: 'ally_near', who: 'x', near: 1 } as never)).toEqual(['requires：不認得的欄位 near（只有 who、within）'])
  })
})
