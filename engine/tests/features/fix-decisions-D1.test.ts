// 驗收測試：dev/work/fix-decisions.md D1（使用者 2026-12-24 的長局決定 3、5）：契約指令花時間、主動要一條一天一次、答應還人情要花時間。
// 內容一律用測試自帶的最小假資料；時間從第 3 天 10:00 開始。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, ReportDraft } from '../../src'
import { ActionBlocked, ContentError, effectCtx, toMinutes } from '../../src'
import { CORE_PACK } from '../../data'
import {
  DEFAULT_CONTRACT_RULES, arriveDraft, askOrderBlock, askOrderDraft, boundView, chooseDraft, completeDraft, contractExt, contractFeature, contractOf, contractRules,
} from '../../src/features/contract'
import { characterFeature } from '../../src/features/character'
import { directorFeature, eventRunFeature, chooseOption } from '../../src/features/director'
import { DEFAULT_FAVOR_RULES, call, callBlock, callMinutes, favorRules, favorsFeature, favorsOf, spend } from '../../src/features/favors'
import { lewdFeature } from '../../src/features/lewd'
import { makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const HIVE = { district: 'd_hive', block: 'b_street' }
const WHITE: Rec = { kind: 'person', name: '白衣', npc: 'npc_white' }

/** 替身：條件 at_home（旗標 home）、活動 commission（旗標 in_comm 開著就在副本裡）。 */
const FAKES: Feature = {
  id: 't_fakes',
  install(k) {
    k.conditions.register({ kind: 'at_home', owner: 't_fakes', validate: () => [], test: (_c, { state }) => state.flags.home === true })
    k.activity.define({
      kind: 'commission', owner: 't_fakes', order: 90, active: (s) => (s.flags.in_comm === true ? { id: 'cm1', label: '委託副本' } : null),
      allow: ['commit:test.'], reason: () => '委託副本進行中，先把它做完。',
    })
  },
}
/** 一件指令事件：不花時間的選項 o1、花 20 分的 o2、花 90 分的 o3（事件的結果帶效果 time）。 */
const EVENT_PACK: ContentPack = {
  id: 'd1_event',
  content: {
    event_scope: [{ id: 'contract', triggers: { order: 1 }, priority: 2, lost: 'defer' }],
    event: [{
      id: 'ct_test', name: '跑一趟', scope: 'contract', triggers: ['order'], where: { order: 'errand' }, category: 'trouble', text: '有人把一個盒子交給你。',
      options: [
        { id: 'o1', text: '照送', outcomes: { any: [] } }, { id: 'o2', text: '繞路', outcomes: { any: [{ kind: 'time', hours: 1 / 3 }] } }, { id: 'o3', text: '走遠路', outcomes: { any: [{ kind: 'time', hours: 1.5 }] } },
      ],
    }],
  } as unknown as ContentPack['content'],
}

const make = (o: { event?: boolean; content?: ContentPack[] } = {}) => makeGame({
  features: [characterFeature, lewdFeature, ...(o.event ? [directorFeature, eventRunFeature] : []), contractFeature, favorsFeature, FAKES],
  content: [{ id: 'd1', content: { npc: [{ id: 'npc_a', name: '阿甲' }] } as unknown as ContentPack['content'] }, ...(o.event ? [EVENT_PACK] : []), ...(o.content ?? [])], seed: 7,
  pc: { hp: 40, skills: {}, ext: { bridge: { sensitivity: 30, tolerance: 30, craving: 30, docility: 40 } } },
  patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 20000, cash: 1000 }, location: { ...HIVE } },
}).game
type G = ReturnType<typeof make>

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})
const now = (g: G): number => toMinutes(g.state.time)
const advance = (g: G, minutes: number) => g.commit(draft([{ op: 'time', minutes }]))
const toTime = (g: G, day: number, hour: number, minute = 0) => advance(g, (day - 1) * 1440 + hour * 60 + minute - now(g))
const fx = (g: G, effects: Rec[]): void => {
  const ctx = effectCtx(g.k, g.state, { source: 'builtin', actor: 'pc' })
  expect(g.k.effects.validate(effects as never, ctx)).toEqual([])
  const res = g.k.effects.resolve(effects as never, ctx)
  expect(res.errors).toEqual([])
  g.commit(draft(res.changes, 'test.effect'))
}
/** 簽約；每天不擲新指令（freq 0），佇列才只有測試放的那幾條。 */
const sign = (g: G, e: Rec = {}) => fx(g, [{ kind: 'contract_sign', holder: { ...WHITE, freq: 0 }, type: 'private', orders: ['errand', 'work', 'modify', 'serve'], ...e }])
/** 塞一條指令並照做，回它的 id。 */
const doing = (g: G, kind: string, e: Rec = {}): string => {
  fx(g, [{ kind: 'order', order_kind: kind, ...e }])
  const id = contractOf(g.state)!.queue.at(-1)!.id
  g.commit(chooseDraft(g.k, g.state, { order: id, how: 'comply' }))
  return id
}
const orderOf = (g: G, id: string) => contractOf(g.state)!.queue.find((o) => o.id === id)!
const viewOf = (g: G, id: string) => boundView(g.k, g.state)!.queue.find((o) => o.id === id)!
const actions = (g: G, action: string) => g.state.reports.filter((r) => r.action === action)
const reasonOf = (fn: () => unknown): string => {
  try { fn() } catch (e) { expect(e).toBeInstanceOf(ActionBlocked); return (e as ActionBlocked).reason }
  throw new Error('應該被擋下，卻成立了')
}

describe('契約指令花時間（做完了）', () => {
  it('按「做完了」時間過 60 分鐘，畫面拿得到同一個數字；結果寫出花多久', () => {
    const g = make()
    sign(g)
    const id = doing(g, 'errand')
    expect(viewOf(g, id).minutes).toBe(60)
    const at = now(g)
    const [r] = g.commit(completeDraft(g.k, g.state, { order: id }))
    expect(now(g) - at).toBe(60)
    expect(orderOf(g, id).state).toBe('done')
    expect(r!.outcome.summary).toContain('1 小時')
    // 了結的、還沒回應的不寫
    expect(viewOf(g, id).minutes).toBeUndefined()
    fx(g, [{ kind: 'order', order_kind: 'errand' }])
    expect(boundView(g.k, g.state)!.queue.at(-1)!.minutes).toBeUndefined()
  })

  it('做的時候期間照現成的時間流程走：別條指令到期、宵禁、契約期滿；做的這一條期限剩不到一小時也算做完', () => {
    const g = make()
    sign(g, { rules: [{ kind: 'curfew', value: '22:00' }] })
    const a = doing(g, 'errand', { hours: 19 })
    const b = doing(g, 'errand', { hours: 19 })
    toTime(g, 4, 4, 30)
    g.commit(completeDraft(g.k, g.state, { order: a }))
    expect(orderOf(g, a).state).toBe('done')
    expect(orderOf(g, b)).toMatchObject({ state: 'overdue', lapsed: true })
    expect(actions(g, 'contract.rule')).toHaveLength(1)
    const g2 = make()
    sign(g2, { days: 1 })
    const c = doing(g2, 'errand', { hours: 72 })
    toTime(g2, 4, 9, 30)
    g2.commit(completeDraft(g2.k, g2.state, { order: c }))
    expect(actions(g2, 'contract.done')).toHaveLength(1)
    expect(contractOf(g2.state)).toBeNull()
  })

  it('效果 order_done（事件自己收尾）與打工那一班自動照做的不加時間', () => {
    const g = make()
    sign(g)
    doing(g, 'errand')
    let at = now(g)
    fx(g, [{ kind: 'order_done', order_kind: 'errand' }])
    expect(now(g)).toBe(at)
    const w = doing(g, 'work', { hours: 24 })
    at = now(g)
    g.commit(draft([{ op: 'time', minutes: 240 }, { op: 'cash', delta: 200 }], 'work.shift'))
    expect(orderOf(g, w).state).toBe('done')
    expect(now(g) - at).toBe(240)
  })

  for (const [option, spent, left] of [['o1', 0, 60], ['o2', 20, 40], ['o3', 90, 0]] as const) {
    it(`走到了、由事件演過：事件花了 ${spent} 分，按「做完了」只補 ${left} 分`, () => {
      const g = make({ event: true })
      sign(g)
      const id = doing(g, 'errand', { place: { ...HIVE } })
      const at = now(g)
      g.commit(arriveDraft(g.k, g.state, { order: id }))
      g.commit(chooseOption(g.k, g.state, option))
      expect(now(g) - at).toBe(spent)
      // 之後在別處花掉的時間不算在這一條上
      advance(g, 30)
      expect(viewOf(g, id).minutes).toBe(left)
      const before = now(g)
      g.commit(completeDraft(g.k, g.state, { order: id }))
      expect(now(g) - before).toBe(left)
    })
  }

  it('走到之後先離開、時間在活動外過掉了：再進別的活動花的時間也不算', () => {
    const g = make()
    sign(g)
    const id = doing(g, 'errand', { place: { ...HIVE }, hours: 72 })
    g.commit(arriveDraft(g.k, g.state, { order: id }))
    advance(g, 120)
    g.commit(draft([{ op: 'flag', key: 'in_comm', value: true }]))
    advance(g, 200)
    g.commit(draft([{ op: 'flag', key: 'in_comm', value: false }]))
    expect(viewOf(g, id).minutes).toBe(60)
  })

  it('舊存檔：已經到過、沒有新欄位的指令照常讀，做完花 60 分', () => {
    const g = make()
    sign(g)
    const id = doing(g, 'errand', { place: { ...HIVE } })
    g.commit(arriveDraft(g.k, g.state, { order: id }))
    const ext = contractExt(g.state)
    for (const o of ext.mine!.queue) { delete o.arrived_at; delete o.spent }
    delete ext.mine!.asked_day
    g.commit(draft([{ op: 'ext', key: 'contract', value: ext }]))
    expect(viewOf(g, id)).toMatchObject({ arrived: true, minutes: 60 })
    expect(askOrderBlock(g.k, g.state, { kind: 'errand' })).toBeNull()
    g.commit(completeDraft(g.k, g.state, { order: id }))
    expect(orderOf(g, id).state).toBe('done')
  })

  it('規則表：預設與正式資料都是 60；內容可以蓋掉，格式不對報錯', () => {
    expect(DEFAULT_CONTRACT_RULES.order_minutes).toBe(60)
    expect((CORE_PACK.content as Rec).contract_rule.find((r: Rec) => r.id === 'default').order_minutes).toBe(60)
    const g = make({ content: [{ id: 'x', content: { contract_rule: [{ id: 'default', order_minutes: 0 }] } as never }] })
    expect(contractRules(g.k).order_minutes).toBe(0)
    sign(g)
    const id = doing(g, 'errand')
    const d = completeDraft(g.k, g.state, { order: id })
    expect(d.changes.some((c) => c.op === 'time')).toBe(false)
    expect(() => make({ content: [{ id: 'x', content: { contract_rule: [{ id: 'default', order_minutes: -5 }] } as never }] })).toThrow(ContentError)
  })
})

describe('主動要一條：同一份契約一天一次', () => {
  it('同一天第二次擋下並寫完整的一句，隔天可以再要；別人給的指令不算次數', () => {
    const g = make()
    sign(g)
    fx(g, [{ kind: 'order', order_kind: 'errand' }])
    expect(askOrderBlock(g.k, g.state, { kind: 'errand' })).toBeNull()
    g.commit(askOrderDraft(g.k, g.state, { kind: 'errand' }))
    const id = contractOf(g.state)!.queue.at(-1)!.id
    const why = '今天已經向白衣要過一條指令了，明天再要。'
    expect(askOrderBlock(g.k, g.state, { kind: 'errand' })).toBe(why)
    // 換一種也一樣、做完也一樣
    expect(reasonOf(() => askOrderDraft(g.k, g.state, { kind: 'work' }))).toBe(why)
    g.commit(completeDraft(g.k, g.state, { order: id }))
    expect(askOrderBlock(g.k, g.state, { kind: 'errand' })).toBe(why)
    toTime(g, 3, 23, 59)
    expect(askOrderBlock(g.k, g.state, { kind: 'errand' })).toBe(why)
    advance(g, 1)
    expect(askOrderBlock(g.k, g.state, { kind: 'errand' })).toBeNull()
  })

  it('換了一份契約重新算', () => {
    const g = make()
    sign(g)
    g.commit(askOrderDraft(g.k, g.state, { kind: 'errand' }))
    fx(g, [{ kind: 'contract_end', how: 'released' }])
    sign(g)
    expect(askOrderBlock(g.k, g.state, { kind: 'errand' })).toBeNull()
  })
})

describe('答應還人情花時間', () => {
  const owe = (g: G, size: string): string => {
    fx(g, [{ kind: 'owed', who: 'npc_a', size }])
    return favorsOf(g.state).owed_by_pc.at(-1)!.id
  }

  for (const [size, minutes, word] of [['small', 60, '1 小時'], ['mid', 180, '3 小時'], ['big', 480, '8 小時']] as const) {
    it(`${size}：答應花 ${minutes} 分鐘、那一筆清掉`, () => {
      const g = make()
      const id = owe(g, size)
      expect(callMinutes(g.k, size)).toBe(minutes)
      expect(callBlock(g.k, g.state, id)).toBeNull()
      const at = now(g)
      const [r] = g.commit(call(g.k, g.state, id, 'do'))
      expect(now(g) - at).toBe(minutes)
      expect(favorsOf(g.state).owed_by_pc).toEqual([])
      expect(r!.outcome.summary).toContain(word)
    })
  }

  it('回絕、用掉別人欠的、效果 favor_spend 清掉的都不花時間', () => {
    const g = make()
    const id = owe(g, 'small')
    fx(g, [{ kind: 'owed_to_pc', who: 'npc_a', size: 'small' }])
    const at = now(g)
    g.commit(call(g.k, g.state, id, 'refuse'))
    g.commit(spend(g.k, g.state, { who: 'npc_a', size: 'small' }))
    fx(g, [{ kind: 'favor_spend', dir: 'owed_by_pc', size: 'small', who: 'npc_a' }])
    expect(favorsOf(g.state).owed_by_pc).toEqual([])
    expect(now(g)).toBe(at)
  })

  it('進行中的活動裡不能答應，原因是那段活動的', () => {
    const g = make()
    const id = owe(g, 'small')
    g.commit(draft([{ op: 'flag', key: 'in_comm', value: true }]))
    expect(callBlock(g.k, g.state, id)).toBe('委託副本進行中，先把它做完。')
    expect(reasonOf(() => call(g.k, g.state, id, 'do'))).toBe('委託副本進行中，先把它做完。')
  })

  it('規則表：預設與正式資料一樣；內容可以只蓋一種，格式不對報錯', () => {
    expect(DEFAULT_FAVOR_RULES.minutes).toEqual({ small: 60, mid: 180, big: 480 })
    expect((CORE_PACK.content as Rec).favor_rule.find((r: Rec) => r.id === 'default').minutes).toEqual({ small: 60, mid: 180, big: 480 })
    const g = make({ content: [{ id: 'x', content: { favor_rule: [{ id: 'default', minutes: { big: 600 } }] } as never }] })
    expect(favorRules(g.k).minutes).toEqual({ small: 60, mid: 180, big: 600 })
    for (const bad of [{ small: -1 }, { huge: 60 }, 60]) {
      expect(() => make({ content: [{ id: 'x', content: { favor_rule: [{ id: 'default', minutes: bad }] } as never }] })).toThrow(ContentError)
    }
  })
})
