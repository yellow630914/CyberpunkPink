// 白箱第 5c 批（W5c-12～W5c-17）：features/tuning 沒走到的分支（裝、拆、換成一般版、靜室的每一條擋法；調校的格式；讀存檔的容錯；換橋、搭檔離開、每週的退路）。
// 不變式：見 dev/work/whitebox-5c.md「新不變式（4185～4232）」。範圍：dev/work/whitebox-plan.md 第 5 批「其餘」；起點 dev/reports/whitebox/coverage-0.md。
// 規格：LEWD_SYSTEM 第 4 節（第 5、9 條指定的人）、第 6 節「調校診所」；dev/adr/0019 P48；dev/adr/0059 第四節；dev/work/M4-tuning.md 第 1、2、7 點；
//       M7-tuning-engine（DOC2-2 換成一般版、E5 指定的人）；0km-W11（搭檔離開）。
// 假資料與輔助函式照 tests/features/M4-tuning.test.ts 的最小一組（驗收測試的檔不匯出）。

import { describe, expect, it } from 'vitest'
import type { ContentPack, ReportDraft } from '../../src'
import { ActionBlocked } from '../../src'
import type { SpecialMapEntry } from '../../src'
import { characterFeature } from '../../src/features/character'
import { deckFeature } from '../../src/features/deck'
import { lewdFeature } from '../../src/features/lewd'
import {
  installBlock, installBlockAnyTarget, installDraft, installProblems, quietBlock, removeBlock, removeDraft, removeProblems, swapBlock, swapDraft, swapProblems, swapQuote, tuningFeature, tuningOf, tuningRules,
} from '../../src/features/tuning'
import { payPool } from '../../src/features/tuning/install'
import { lostDrafts } from '../../src/features/tuning/lost'
import { entryProblems, readExt, requiresText, ruleProblems, writeExt } from '../../src/features/tuning/model'
import { bridgeChanged } from '../../src/features/tuning/weekly'
import { arrive, worldFeature } from '../../src/features/world'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const MAP: SpecialMapEntry = {
  id: 'm_street', kind: 'street', size: [10, 5],
  sheets: [{
    id: 'street', name: '街', size: [10, 5],
    layout: ['##########', '#F.F.F.F.#', 'E.1....2.E', '#........#', '##########'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '一號' }, { id: 'F2', at: [3, 1], mark: 'F', name: '二號' }, { id: 'F3', at: [5, 1], mark: 'F', name: '三號' }, { id: 'F4', at: [7, 1], mark: 'F', name: '四號' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [9, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [7, 2], cover: 'dense' }],
  }],
} as never

const TUNINGS: Rec[] = [
  { id: 'tn_calm', name: '穩壓', desc: '把橋的雜訊壓下去。', effects: [{ attr: 'resolve', amount: 4 }] },
  { id: 'tn_whisper', name: '耳語', desc: '皮膚比平常更清楚。', effects: [], tags: ['tg_whisper'] },
  { id: 'tn_crave', name: '渴求', desc: '感載不會自己退。', effects: [], flags: ['no_load_decay'] },
  { id: 'tn_endless', name: '渴求・Endless', desc: '焊死的版本。', effects: [], flags: ['no_load_decay'] },
  { id: 'tn_free', name: '免費的', desc: '不用錢。', effects: [], price: 0 },
  { id: 'tn_dear', name: '很貴的', desc: '很貴。', effects: [], price: 999999 },
  { id: 'tn_dog', name: '忠犬', desc: '眼裡只有一個人。', target: 'person', effects: [{ check: { vs: '$target' }, amount: 4 }] },
  { id: 'tn_echo', name: '共鳴', desc: '和隊友連在一起。', target: 'ally', effects: [] },
  { id: 'tn_tag', name: '專情', desc: '只對一種口味穩。', requires: { tag: 'tg_x', axis: { sense: 2, body: 0 } }, effects: [] },
]

const pack = (): ContentPack => ({
  id: 'tuning_wb5c',
  content: {
    special_map: [structuredClone(MAP)],
    facility_type: [
      { id: 'fac_tune', name: '調校診所', tuning: { install: true } },
      { id: 'fac_quiet', name: '靜室', tuning: { quiet_room: true } },
      { id: 'fac_hotel', name: '旅館', sleep: { rate: 0.6, cost: 0 } },
    ],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1, blocks: ['b_street'] }],
    block: [{ id: 'b_street', district: 'd_hive', name: '診所街', kind: 'block', map: 'm_street', exits: {}, facilities: { F1: { type: 'fac_tune', name: '調校診所' }, F2: { type: 'fac_quiet', name: '靜室' }, F3: { type: 'fac_hotel', name: '旅館' } } }],
    tendency_tag: [{ id: 'tg_x', name: '某種口味', axis: 'sense' }, { id: 'tg_whisper', name: '耳語', axis: 'sense' }],
    tuning: structuredClone(TUNINGS),
  } as unknown as ContentPack['content'],
})

const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 }
const make = (o: { money?: { cred: number; cash: number }; rules?: Rec; noBridge?: boolean } = {}) => makeGame({
  features: [characterFeature, worldFeature, lewdFeature, deckFeature, tuningFeature], content: [pack()], seed: 7,
  pc: { hp: 40, skills: { hack: 2 }, ext: o.noBridge ? {} : { bridge: { ...BRIDGE } } },
  actors: [makeActor({ id: 'npc_far', name: '遠方的人', role: 'npc' }), makeActor({ id: 'npc_buddy', name: '同伴', role: 'companion', ext: { bridge: { ...BRIDGE } } })],
  patch: { time: { day: 3, hour: 10, minute: 0 }, money: o.money ?? { cred: 20000, cash: 1000 }, ...(o.rules ? { rules: o.rules as never } : {}) },
}).game
type G = ReturnType<typeof make>

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const stand = (g: G, at: string) => { g.commit(arrive(g.k, g.state, 'b_street', at)) }
const setExt = (g: G, value: Rec, id = 'pc') => g.commit(draft([{ op: 'actor.ext', id, key: 'tuning', value } as never]))
const reasonOf = (fn: () => unknown): string => {
  try {
    fn()
  } catch (e) {
    expect(e).toBeInstanceOf(ActionBlocked)
    return (e as ActionBlocked).reason
  }
  throw new Error('應該被擋下，卻成立了')
}

// ===================================================================================================================

describe('W5c-12 裝調校的每一條擋法（M4-tuning 第 1 點；LEWD_SYSTEM 第 4 節第 5、9 條；M7-tuning-engine E5）', () => {
  it('人不存在：只回「找不到這個角色。」；不在隊上、沒有橋、不在診所各一句', () => {
    const g = make()
    expect(installProblems(g.k, g.state, { id: 'tn_calm', actor: 'nobody' })).toEqual(['找不到這個角色。'])
    const p = installProblems(g.k, g.state, { id: 'tn_calm', actor: 'npc_far' })
    expect(p).toContain('要調校的人不在隊上。')
    expect(p).toContain('這裡不是調校診所，裝不了調校。')
    expect(installProblems(make({ noBridge: true }).k, make({ noBridge: true }).state, { id: 'tn_calm' }).join()).toMatch(/橋/)
  })

  it('查不到的調校；被內容篩選關掉；已經裝著；槽都滿了', () => {
    const g = make({ rules: { contentOff: ['tg_whisper'] } })
    stand(g, 'F1')
    expect(installProblems(g.k, g.state, { id: 'tn_nosuch' })).toEqual(['找不到這個調校：tn_nosuch。'])
    expect(installBlock(g.k, g.state, { id: 'tn_whisper' })).toBe('「耳語」這個題材被你的內容篩選關掉了。')
    g.commit(installDraft(g.k, g.state, { id: 'tn_calm' }))
    expect(installBlock(g.k, g.state, { id: 'tn_calm' })).toBe('穩壓已經裝著了。')
    const n = tuningRules(g.k).slots
    setExt(g, { slots: Array.from({ length: n }, (_, i) => `tn_x${i}`) })
    expect(installBlock(g.k, g.state, { id: 'tn_crave' })).toBe(`測試主角的 ${n} 個調校槽都滿了，先拆一個。`)
  })

  it('錢：指定的那一種不夠時寫那一種；都不夠寫「帳戶與現金」；價錢 0 不問錢、報價的 pay 是 null', () => {
    const g = make({ money: { cred: 100, cash: 5000 } })
    stand(g, 'F1')
    expect(installBlock(g.k, g.state, { id: 'tn_calm', pay: 'cred' })).toMatch(/錢不夠：裝穩壓要 .+，帳戶付不起。/)
    expect(installBlock(g.k, g.state, { id: 'tn_calm' })).toBeNull()
    expect(installBlock(g.k, g.state, { id: 'tn_dear' })).toMatch(/錢不夠：裝很貴的要 .+，帳戶與現金付不起。/)
    const r = g.commit(installDraft(g.k, g.state, { id: 'tn_free', pay: 'cash' }))
    expect(r[0]!.changes.some((c) => c.op === 'cash' || c.op === 'cred')).toBe(false)
    expect(payPool({ cred: 0, cash: 0 } as never, 0)).toBe('cred')
    expect(payPool({ cred: 0, cash: 0 } as never, 0, 'cash')).toBe('cash')
  })

  it('指定的人：要指定沒給、不用指定卻給了、不認識的人、自己、隊友調校指定不在隊上的人；不看是誰時只問有沒有人可指定', () => {
    const g = make()
    stand(g, 'F1')
    expect(installBlock(g.k, g.state, { id: 'tn_dog' })).toBe('「忠犬」要指定一個人。')
    expect(installBlock(g.k, g.state, { id: 'tn_calm', target: 'npc_far' })).toBe('「穩壓」不用指定人。')
    expect(installBlock(g.k, g.state, { id: 'tn_dog', target: 'npc_ghost' })).toBe('指定的人要是你認識的人。')
    expect(installBlock(g.k, g.state, { id: 'tn_dog', target: 'pc' })).toBe('指定的人不能是自己。')
    expect(installBlock(g.k, g.state, { id: 'tn_echo', target: 'npc_far' })).toBe('遠方的人不是你的隊友（要在隊上或名冊上）。')
    expect(installBlock(g.k, g.state, { id: 'tn_echo', target: 'npc_buddy' })).toBeNull()
    expect(installBlockAnyTarget(g.k, g.state, { id: 'tn_echo' })).toBeNull()
  })

  it('裝不穩：requires 不成立時照樣裝得上，報告寫原因（軸只寫大於 0 的那幾個；標籤寫名字）', () => {
    const g = make()
    stand(g, 'F1')
    const r = g.commit(installDraft(g.k, g.state, { id: 'tn_tag' }))
    expect(r[0]!.outcome.result).toBe('unstable')
    expect(r[0]!.outcome.summary).toContain('要感官2 級以上、有「某種口味」這個傾向')
    expect(requiresText(g.k, { requires: { tag: 'tg_gone' } } as never)).toBe('有「tg_gone」這個傾向')
    expect(requiresText(g.k, {} as never)).toBe('')
  })
})

describe('W5c-13 拆與換成一般版的擋法（M4-tuning 第 2 點；dev/adr/0059 第四節；DOC2-2）', () => {
  it('拆：不在診所、沒裝、上鎖寫鑰匙在誰手上、焊死寫能換成什麼（查不到名字寫 id）或拆不下來、錢不夠', () => {
    const g = make({ money: { cred: 0, cash: 0 } })
    expect(removeProblems(g.k, g.state, { id: 'tn_calm' })).toContain('這裡不是調校診所，拆不了調校。')
    stand(g, 'F1')
    expect(removeProblems(g.k, g.state, { id: 'tn_gone' })[0]).toBe('tn_gone沒有裝在身上。')
    setExt(g, { slots: ['tn_calm', 'tn_endless'], locked: { tn_calm: { by: 'npc_far' } }, fused: { tn_endless: { to: 'tn_crave' } } })
    expect(removeBlock(g.k, g.state, { id: 'tn_calm' })).toBe('這個調校的鑰匙在遠方的人手上。')
    expect(removeBlock(g.k, g.state, { id: 'tn_endless' })).toBe('「渴求・Endless」焊死在橋上，拆不下來；只能在調校診所換成「渴求」。')
    setExt(g, { slots: ['tn_crave', null], fused: { tn_crave: { to: 'tn_lost' } } })
    expect(removeBlock(g.k, g.state, { id: 'tn_crave' })).toBe('「渴求」焊死在橋上，拆不下來；只能在調校診所換成「tn_lost」。')
    setExt(g, { slots: ['tn_calm', null] })
    expect(removeBlock(g.k, g.state, { id: 'tn_calm' })).toMatch(/錢不夠：拆穩壓要 .+，帳戶與現金付不起。/)
    expect(reasonOf(() => removeDraft(g.k, g.state, { id: 'tn_calm' }))).toMatch(/錢不夠/)
  })

  it('鎖過了 until 自己失效：讀的時候不列，拆得掉', () => {
    const g = make()
    stand(g, 'F1')
    setExt(g, { slots: ['tn_calm', null, null], locked: { tn_calm: { by: 'npc_far', until: 1 } } })
    expect(tuningOf(g.k, g.state, 'pc').locked).toEqual({})
    expect(removeBlock(g.k, g.state, { id: 'tn_calm' })).toBeNull()
  })

  it('換成一般版：不在診所、沒裝、沒焊死、焊死沒寫 to、to 查不到、to 已經裝著、to 被篩選關掉、錢不夠', () => {
    const g = make({ rules: { contentOff: ['tg_whisper'] } })
    expect(swapProblems(g.k, g.state, { id: 'tn_calm' })).toContain('這裡不是調校診所，換不了調校。')
    stand(g, 'F1')
    expect(swapProblems(g.k, g.state, { id: 'tn_gone' })).toContain('tn_gone沒有裝在身上。')
    setExt(g, { slots: ['tn_calm', 'tn_crave'], fused: { tn_crave: {} } })
    expect(swapBlock(g.k, g.state, { id: 'tn_calm' })).toBe('「穩壓」沒有焊死，照一般的拆裝就好。')
    expect(swapBlock(g.k, g.state, { id: 'tn_crave' })).toBe('「渴求」焊死在橋上，拆不下來。')
    setExt(g, { slots: ['tn_endless', 'tn_crave'], fused: { tn_endless: { to: 'tn_crave' } } })
    expect(swapBlock(g.k, g.state, { id: 'tn_endless' })).toBe('渴求已經裝著了。')
    setExt(g, { slots: ['tn_endless', 'tn_calm'], fused: { tn_endless: { to: 'tn_gone' }, tn_calm: { to: 'tn_whisper' } } })
    expect(swapBlock(g.k, g.state, { id: 'tn_endless' })).toBe('找不到可以換成的調校：tn_gone。')
    expect(swapQuote(g.k, g.state, { id: 'tn_endless' })!.to_name).toBe('tn_gone')
    expect(swapBlock(g.k, g.state, { id: 'tn_calm' })).toBe('「耳語」這個題材被你的內容篩選關掉了。')
    const poor = make({ money: { cred: 0, cash: 0 } })
    stand(poor, 'F1')
    setExt(poor, { slots: ['tn_endless', null, null], fused: { tn_endless: { to: 'tn_crave' } } })
    expect(swapBlock(poor.k, poor.state, { id: 'tn_endless' })).toMatch(/錢不夠：換渴求・Endless要 .+，帳戶與現金付不起。/)
    expect(reasonOf(() => swapDraft(poor.k, poor.state, { id: 'tn_endless' }))).toMatch(/錢不夠/)
  })

  it('換成一般版成功：指定的人跟著到也要指定人的 to；DC 照焊死寫的（沒寫是 22）、預覽帶過關機率', () => {
    const g = make()
    stand(g, 'F1')
    setExt(g, { slots: ['tn_dog', null, null], targets: { tn_dog: 'npc_far' }, fused: { tn_dog: { to: 'tn_echo', dc: 1 } } })
    const q = swapQuote(g.k, g.state, { id: 'tn_dog' })!
    expect(q).toMatchObject({ to: 'tn_echo', to_name: '共鳴', dc: 1, chance: 1, target: 'npc_far', roller: 'pc' })
    const r = g.commit(swapDraft(g.k, g.state, { id: 'tn_dog' }))
    expect(r[0]!.outcome.result).toBe('swapped')
    const ext = tuningOf(g.k, g.state, 'pc')
    expect(ext.slots[0]).toBe('tn_echo')
    expect(ext.targets).toEqual({ tn_echo: 'npc_far' })
    expect(ext.fused).toEqual({})
  })
})

describe('W5c-14 靜室的擋法（M4-tuning 第 7 點；LEWD_SYSTEM 第 6 節「靜室」）', () => {
  it('人不存在、不在隊上、橋參數不認得、方向不是 ±1、不在靜室', () => {
    const g = make()
    expect(quietBlock(g.k, g.state, { actor: 'nobody', param: 'sensitivity', dir: 1 } as never)).toBe('找不到這個角色。')
    expect(quietBlock(g.k, g.state, { actor: 'npc_far', param: 'sensitivity', dir: 1 } as never)).toBe('要調整的人不在隊上。')
    expect(quietBlock(g.k, g.state, { param: 'mood', dir: 1 } as never)).toBe('沒有這一項橋參數。')
    expect(quietBlock(g.k, g.state, { param: 'sensitivity', dir: 0 } as never)).toBe('要往上或往下調，沒有第三種。')
    expect(quietBlock(g.k, g.state, { param: 'sensitivity', dir: 1 } as never)).toBe('這裡沒有靜室，調不了橋參數。')
  })
})

describe('W5c-15 調校與規則表的格式（DATA 的 tuning、tuning_rule；M7-tuning-engine E5）', () => {
  const OK = { name: '一個', desc: '一句。', effects: [] }
  it('name、desc、effects；requires 的欄位、tag、axis 的軸與等級；tags、price、flags；scene；target、cons；多的欄位', () => {
    expect(entryProblems(OK)).toEqual([])
    expect(entryProblems({ name: '', desc: 3 })).toEqual(['name 要是一句話', 'desc 要是一句話', 'effects 要是被動效果的陣列（可以是空的）'])
    expect(entryProblems({ ...OK, requires: 'x' })).toEqual(['requires 要是 { axis?, tag? }'])
    expect(entryProblems({ ...OK, requires: { odd: 1, tag: '', axis: 'x' } })).toEqual(['requires 沒有 odd 這個欄位（只有 axis、tag）', 'requires.tag 要是傾向標籤的 id', 'requires.axis 要是 { 軸: 最低等級 }'])
    expect(entryProblems({ ...OK, requires: { axis: { mind: 1, body: 101 } } })[0]).toMatch(/requires\.axis 的軸 mind 要是/)
    expect(entryProblems({ ...OK, requires: { axis: { body: 101 } } })).toEqual(['requires.axis.body 要是 0～100 的整數'])
    expect(entryProblems({ ...OK, tags: [1], price: -1, flags: 'x' })).toEqual(['tags 要是字串的陣列', 'price 要是 0～1000000 的整數', 'flags 要是開關的陣列'])
    expect(entryProblems({ ...OK, flags: ['nope'] })[0]).toMatch(/flags：「nope」不在清單裡/)
    expect(entryProblems({ ...OK, scene: 3 })).toEqual(['scene 要是 { sensitivity? }'])
    expect(entryProblems({ ...OK, scene: { odd: 1, sensitivity: 'x' } })).toEqual(['scene 沒有 odd 這個欄位（只有 sensitivity）', 'scene.sensitivity 要是 { 部位: 數字 }'])
    expect(entryProblems({ ...OK, scene: { sensitivity: { mouth: 'x' } } })).toEqual(['scene.sensitivity.mouth 要是數字'])
    expect(entryProblems({ ...OK, target: 'enemy', cons: 'x' })).toEqual(['target 要是 person 或 ally（person：有名有姓的人；ally：隊友）', 'cons 要是被動效果的陣列（反面：裝不穩也算）'])
    expect(entryProblems({ ...OK, cons: [{ check: { vs: '$target' }, amount: 1 }] })[0]).toMatch(/要寫 target/)
    expect(entryProblems({ ...OK, odd: 1 })).toEqual(['沒有 odd 這個欄位'])
  })

  it('規則表：slots、install、remove、swap、hp_to_load_pct、quiet 的每一種壞寫法', () => {
    expect(ruleProblems({ slots: 9, install: 3, remove: { price: -1, minutes: 525601 }, hp_to_load_pct: 0, quiet: 'x' })).toEqual([
      'slots 要是 1～8 的整數', 'install 要是 { price, minutes }', 'remove.price 要是 0～1000000 的整數', 'remove.minutes 要是 0～525600 的整數（分鐘）',
      'hp_to_load_pct 要是 1～100 的整數（生命傷害的百分之幾換成感載）', 'quiet 要是 { step, price, per_week, sink_up, minutes }',
    ])
    expect(ruleProblems({ quiet: { step: 0, price: 1.5, per_week: 101, sink_up: 1001, minutes: -1 } })).toEqual([
      'quiet.step 要是 1～100 的整數', 'quiet.price 要是 0～1000000 的整數', 'quiet.per_week 要是 1～100 的整數', 'quiet.sink_up 要是 0～1000 的整數', 'quiet.minutes 要是 0～525600 的整數（分鐘）',
    ])
  })
})

describe('W5c-16 讀存檔時 actor.ext.tuning 壞掉的部分丟掉、不丟錯（M4-tuning；dev/adr/0059 第四節）', () => {
  const st = (raw: unknown) => ({ actors: { pc: { ext: { tuning: raw } } }, time: { day: 3, hour: 10, minute: 0 } }) as never
  it('不是物件是空的槽；槽超出數字的截掉、不是文字的空著；鎖沒寫 by 的丟掉；對象不是文字的丟掉；焊死不是物件的丟掉、to 與 dc 壞的各自丟掉；quiet 的數字', () => {
    expect(readExt(st('x'), 'pc', 3)).toEqual({ slots: [null, null, null], locked: {}, targets: {}, fused: {} })
    expect(readExt(st({}), 'nobody', 2).slots).toEqual([null, null])
    const r = readExt(st({
      slots: ['a', 3, 'c', 'd'], locked: { a: { by: '' }, c: 'x', d: { by: 'npc', until: 'x' } }, targets: { a: 'npc', c: 5 },
      fused: { a: 'x', c: { to: '', dc: 41 }, d: { to: 'e', dc: 5 } }, quiet_week: 2, quiet_n: 'x',
    }), 'pc', 3)
    expect(r).toEqual({ slots: ['a', null, 'c'], locked: { d: { by: 'npc' } }, targets: { a: 'npc' }, fused: { c: {}, d: { to: 'e', dc: 5 } }, quiet_week: 2 })
  })

  it('寫回去：只留還裝著的鎖、對象與焊死；空的 targets、fused 不寫', () => {
    expect(writeExt({ slots: ['a', null], locked: { a: { by: 'x' }, b: { by: 'y' } }, targets: { b: 'z' }, fused: { b: {} } })).toEqual({ slots: ['a', null], locked: { a: { by: 'x' } } })
  })
})

describe('W5c-17 換橋、搭檔離開的退路（M4-tuning 第 2 點；0km-W11）', () => {
  it('換橋：不是換橋的報告不理；沒裝東西的人不出報告；上鎖或焊死的留在槽裡並多寫一句', () => {
    const g = make()
    setExt(g, { slots: ['tn_calm', 'tn_crave', null], locked: { tn_crave: { by: 'npc_far' } } })
    const rep = (action: string, changes: unknown[] = [], actor?: string) => ({ id: 'r', action, changes, outcome: { result: 'ok' }, ...(actor ? { actor } : {}) }) as never
    expect(bridgeChanged(g.k, g.state, rep('test.other', [], 'pc'))).toEqual([])
    expect(bridgeChanged(g.k, g.state, rep('cyber.bridge', [{ op: 'actor.ext', id: 'npc_buddy', key: 'cyber' }, { op: 'actor.ext', id: 'ghost', key: 'cyber' }]))).toEqual([])
    const out = bridgeChanged(g.k, g.state, rep('cyber.bridge', [], 'pc'))
    expect(out).toHaveLength(1)
    expect(out[0]!.outcome.summary).toContain('上了鎖或焊死的還留在槽裡。')
  })

  it('搭檔離開：別的報告、別的原因、沒有 roster.leave 變更的都不出報告', () => {
    const g = make()
    const rep = (action: string, result: string, changes: unknown[] = []) => ({ id: 'r', action, changes, outcome: { result } }) as never
    expect(lostDrafts(g.k, g.state, rep('test.other', 'loyalty'))).toEqual([])
    expect(lostDrafts(g.k, g.state, rep('roster.leave', 'removed', [{ op: 'roster.leave', who: 'npc_buddy' }]))).toEqual([])
    expect(lostDrafts(g.k, g.state, rep('roster.leave', 'loyalty', [{ op: 'roster.leave' }]))).toEqual([])
  })
})
