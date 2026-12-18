// 驗收測試：dev/work/M7-engine-B.md（暫時狀態：狀態表、condition 效果、到期、下一次檢定、habit:<傾向>）。不變式 2260～2274。
// 規格：EVENTS 2.4 節（condition、habit:<傾向> 兩行）、2.4.1 節（狀態一覽）；dev/adr/0038。
// 用假世界（makeWorldGame：全部功能、資料的規則表含 condition_def）；時間從第 3 天 10:00 開始。

import { readFileSync } from 'node:fs'
import { dirname, resolve as resolvePath } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { BattleSetup, ContentPack, Game, ReportDraft, TimelineBeat } from '../../src'
import {
  HABIT_WEIGHT_MULT, PASSIVE_SOURCES, TEMPO_SOURCES, checkParts, clone, effectCtx, hasLiveCondition, readyFeatures, regenTotal, restDone, rollCheck, toMinutes, createKernel, ContentError,
} from '../../src'
import { endActivity } from '../../src/core/action/activity'
import { allFeatures } from '../../src/features'
import { characterFeature } from '../../src/features/character'
import { CONDITION_KIND, conditionDefs, conditionFeature, conditionView } from '../../src/features/condition'
import { rowProblems } from '../../src/features/condition/model'
import { eventWeight } from '../../src/features/director/model'
import type { EventEntry } from '../../src/features/director/model'
import { candidates } from '../../src/features/lure/view'
import { modeOf, ownsTag } from '../../src/features/lure/model'
import type { RogueAiEntry } from '../../src/features/lure/model'
import { openingFit } from '../../src/features/scene/model'
import { CORE_PACK } from '../../data'
import { FIELD_TABLES } from '../../data/schemas'
import { PARAM_TABLES } from '../../data/schemas/params'
import { enemyUnit, makeActor, makeWorldGame } from '../../src/testkit'

type Rec = Record<string, any>

const HERE = dirname(fileURLToPath(import.meta.url))
const TAG = 'tg_tw_dom'
const AI_ENTRY = { id: 'ai_t_dom', name: '測試的牠', tag: TAG, filter: 'ai:測試', lore: { origin: '一', want: '二', ties: '三', home: '四' } }
const EXTRA: ContentPack = { id: 'cond_test', content: { rogue_ai: [AI_ENTRY] } as unknown as ContentPack['content'] }

const make = (o: { time?: { day: number; hour: number; minute?: number }; pc?: Rec } = {}): Game => {
  const { game } = makeWorldGame({
    seed: 5, content: [EXTRA],
    ...(o.pc ? { pc: o.pc } : {}),
    actors: [makeActor({ id: 'mate', role: 'companion', name: '夥伴', hp: 30, ext: { bridge: { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 } } })],
    patch: { time: { minute: 0, ...(o.time ?? { day: 3, hour: 10 }) }, party: ['mate'] },
  })
  return game
}

const draft = (changes: ReportDraft['changes'], action = 'test.step', timeline: TimelineBeat[] = []): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline, changes, outcome: { result: 'ok', summary: '測試' },
})
const now = (g: Game) => toMinutes(g.state.time)
const advance = (g: Game, minutes: number) => g.commit(draft([{ op: 'time', minutes }], 'test.wait'))
const resolve = (g: Game, effects: Rec[], source: 'builtin' | 'ai' = 'builtin', actor = 'pc') =>
  g.k.effects.resolve(clone(effects) as never, effectCtx(g.k, g.state, { source, actor }))
/** 效果直接套上去（一份報告），回傳 resolve 的結果。 */
const fx = (g: Game, effects: Rec[], source: 'builtin' | 'ai' = 'builtin', actor = 'pc') => {
  const res = resolve(g, effects, source, actor)
  expect(res.errors).toEqual([])
  g.commit({ ...draft(res.changes, 'test.effect'), narration: { results: res.lines } })
  return res
}
const cond = (g: Game, id: string, actor = 'pc') => g.state.actors[actor]!.conditions.filter((c) => c.id === id)
const live = (g: Game, id: string, actor = 'pc') => hasLiveCondition(g.state, actor, id, g.state.time)
/** 這一項基本功的檢定裡，來源 condition 的每一筆 [名字, 值]。 */
const parts = (g: Game, skill: string, attr = 'resolve', tags: string[] = [], actor = 'pc') =>
  checkParts(g.k.stats, g.state, actor, { attr: attr as never, skill: skill as never, tags }).filter((p) => p.source === 'condition').map((p) => [p.label, p.value] as const)
const reports = (g: Game, action: string) => g.state.reports.filter((r) => r.action === action)
const lastReport = (g: Game) => g.state.reports[g.state.reports.length - 1]!

describe('M7-engine-B：狀態表（2260）', () => {
  it('2260 73 列（2.4.1 的 72 個名字加 habit；枕邊話是 M7-DD7 GNS-1、被回報與口香糖的累是 0kn-D2 加的）、名字不重複、每個名字都有一列；habit 帶參數', () => {
    const rows = CORE_PACK.content[CONDITION_KIND] as unknown as Rec[]
    expect(rows).toHaveLength(73)
    const names = rows.map((r) => r.name)
    expect(new Set(names).size).toBe(73)
    const doc = readFileSync(resolvePath(HERE, '../../../docs/systems/EVENTS.md'), 'utf-8')
    const sec = doc.slice(doc.indexOf('#### 2.4.1'), doc.indexOf('#### 2.4.2'))
    const docNames = sec.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| 狀態')).map((l) => l.split('|')[1]!.trim())
    expect(docNames).toHaveLength(73)
    for (const n of docNames) {
      if (n.startsWith('`habit')) continue
      expect(names, n).toContain(n)
    }
    const habit = rows.find((r) => r.id === 'habit')!
    expect(habit.param).toBe('tendency_tag')
    expect(habit.duration).toEqual({ days: 7 })
    // 每一列都有 text 與 duration；寫不出來的一半寫在 approx
    for (const r of rows) {
      expect(rowProblems(r), r.id).toEqual([])
      expect(r.text, r.id).toMatch(/\S/)
    }
    expect(rows.find((r) => r.name === '拔橋')!.ai).toBe(false)
  })

  it('2260 格式：duration 至少一個、once 不能空、沒有的欄位、id 有冒號、ai 只能 false、帶參數只有 habit', () => {
    const base = { id: 'cd_x', name: '測試', text: '說明', duration: { hours: 1 } }
    expect(rowProblems(base)).toEqual([])
    expect(rowProblems({ ...base, duration: {} }).join()).toMatch(/至少一個/)
    expect(rowProblems({ ...base, duration: { hours: 0 } }).join()).toMatch(/hours/)
    expect(rowProblems({ ...base, duration: { until: 'forever' } }).join()).toMatch(/until/)
    expect(rowProblems({ ...base, once: [] }).join()).toMatch(/once 不能是空的/)
    expect(rowProblems({ ...base, nope: 1 }).join()).toMatch(/nope/)
    expect(rowProblems({ ...base, id: 'cd:x' }).join()).toMatch(/冒號/)
    expect(rowProblems({ ...base, ai: true }).join()).toMatch(/ai/)
    expect(rowProblems({ ...base, param: 'tendency_tag' }).join()).toMatch(/habit/)
    expect(rowProblems({ ...base, on_gain: [['load', 1]] }).join()).toMatch(/on_gain/)
  })

  it('2260 載入之後的檢查：被動效果、效果、戰鬥狀態、again、名字重複都擋', () => {
    const bad: Rec[] = [
      { id: 'cd_a', name: '甲', text: '說明', effects: [{ check: { skills: ['negotiate'] } }], duration: { hours: 1 } },
      { id: 'cd_b', name: '乙', text: '說明', battle_status: 'nope', duration: { hours: 1 } },
      { id: 'cd_c', name: '丙', text: '說明', again: 'cd_zzz', duration: { hours: 1 } },
      { id: 'cd_d', name: '甲', text: '說明', duration: { hours: 1 } },
    ]
    const k = createKernel([characterFeature, conditionFeature])
    k.content.load('condition_def', bad)
    let err: unknown
    try {
      readyFeatures(k)
    } catch (e) {
      err = e
    }
    expect(err).toBeInstanceOf(ContentError)
    const msg = (err as ContentError).problems.join('\n')
    expect(msg).toMatch(/condition_def\/cd_a/)
    expect(msg).toMatch(/cd_b：battle_status/)
    expect(msg).toMatch(/cd_c：again/)
    expect(msg).toMatch(/cd_d：name「甲」/)
  })
})

describe('M7-engine-B：效果 condition（2261～2263）', () => {
  it('2261 格式：查不到的、habit 沒寫傾向、時間範圍、沒有主要效果的 skills、end 混別的欄位、沒有的欄位', () => {
    const g = make()
    const errs = (e: Rec) => g.k.effects.validate([{ kind: 'condition', ...e }], effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(errs({ id: '受驚' })).toEqual([])
    expect(errs({ id: 'cd_shaken' })).toEqual([])
    expect(errs({ id: `habit:${TAG}` })).toEqual([])
    expect(errs({ id: '不存在' }).join()).toMatch(/狀態表/)
    expect(errs({ id: 'habit' }).join()).toMatch(/habit:<傾向標籤>/)
    expect(errs({ id: 'habit:tg_nope' }).join()).toMatch(/tg_nope/)
    expect(errs({ id: '受驚', hours: 0 }).join()).toMatch(/hours/)
    expect(errs({ id: '受驚', days: 61 }).join()).toMatch(/days/)
    expect(errs({ id: '受驚', until: 'later' }).join()).toMatch(/until/)
    expect(errs({ id: '被壓住', skills: ['perform'] }).join()).toMatch(/沒有可以改/)
    expect(errs({ id: '心神不寧', amount: 0 }).join()).toMatch(/amount/)
    expect(errs({ id: '燙傷', end: true, hours: 2 }).join()).toMatch(/只能有 id/)
    expect(errs({ id: '受驚', who: 'mate' }).join()).toMatch(/who/)
    expect(errs({ id: '受驚', effects: [{ check: { skills: ['negotiate'] } }] }).length).toBeGreaterThan(0)
  })

  it('2262 得到：actor.condition 的 until 照時間，帶 by 與名字；附註在 ext；白話不露 id', () => {
    const g = make()
    const t0 = now(g)
    const res = fx(g, [{ kind: 'condition', id: '受驚' }])
    expect(cond(g, 'cd_shaken')).toEqual([{ id: 'cd_shaken', until: t0 + 240, by: 'condition', note: '受驚' }])
    expect(g.state.actors.pc!.ext.condition).toEqual({ cd_shaken: { since: t0, dur: { hours: 4 } } })
    expect(res.lines).toEqual(['狀態：受驚（4 小時）'])
    expect(lastReport(g).narration?.results?.join('')).not.toMatch(/cd_/)
    // 給夥伴：白話帶名字
    const r2 = fx(g, [{ kind: 'condition', id: '腿軟' }], 'builtin', 'mate')
    expect(r2.lines).toEqual(['夥伴的狀態：腿軟（到下次休息）'])
    expect(cond(g, 'cd_weak_legs', 'mate')[0]!.until).toBeUndefined()
  })

  it('2262 時刻型：今天結束是下一個清晨 3 點、明天上午是下一個遊戲日 11:00；深夜過了午夜算前一天；時間與事件都寫時取先到的', () => {
    const g = make({ time: { day: 3, hour: 10 } })
    fx(g, [{ kind: 'condition', id: '被記下' }])
    expect(cond(g, 'cd_noted')[0]!.until).toBe(toMinutes({ day: 4, hour: 3, minute: 0 }))
    const late = make({ time: { day: 4, hour: 1 } })
    fx(late, [{ kind: 'condition', id: '被記下' }, { kind: 'condition', id: '宿醉' }])
    expect(cond(late, 'cd_noted')[0]!.until).toBe(toMinutes({ day: 4, hour: 3, minute: 0 }))
    expect(cond(late, 'cd_hungover')[0]!.until).toBe(toMinutes({ day: 4, hour: 11, minute: 0 }))
    const night = make({ time: { day: 3, hour: 23 } })
    fx(night, [{ kind: 'condition', id: '宿醉' }, { kind: 'condition', id: '守住' }])
    expect(cond(night, 'cd_hungover')[0]!.until).toBe(toMinutes({ day: 4, hour: 11, minute: 0 }))
    // 守住：下一場戰鬥結束或一天
    expect(cond(night, 'cd_guarded')[0]!.until).toBe(now(night) + 1440)
    expect((night.state.actors.pc!.ext.condition as Rec).cd_guarded.dur).toEqual({ until: 'battle', days: 1 })
  })

  it('2263 再得一次只重算時間、不疊；覆寫照這一次的，沒寫的照表', () => {
    const g = make()
    fx(g, [{ kind: 'condition', id: '受驚' }])
    advance(g, 120)
    const res = fx(g, [{ kind: 'condition', id: 'cd_shaken' }])
    expect(res.lines).toEqual(['受驚：重新算時間（4 小時）'])
    expect(cond(g, 'cd_shaken')).toHaveLength(1)
    expect(cond(g, 'cd_shaken')[0]!.until).toBe(now(g) + 240)
    expect(parts(g, 'composure')).toEqual([['受驚', -1]])
    // 覆寫：心神不寧改成調查、八小時
    fx(g, [{ kind: 'condition', id: '心神不寧', skills: ['investigate'], hours: 8 }])
    expect(parts(g, 'investigate', 'intellect')).toEqual([['心神不寧', -1]])
    expect(parts(g, 'composure')).toEqual([['受驚', -1]])
    expect(cond(g, 'cd_restless')[0]!.until).toBe(now(g) + 480)
    // 再得一次沒寫覆寫：照表（定力、四小時）
    fx(g, [{ kind: 'condition', id: '心神不寧' }])
    expect(parts(g, 'composure')).toEqual([['受驚', -1], ['心神不寧', -1]])
    expect(parts(g, 'investigate', 'intellect')).toEqual([])
    // amount：心定 +2
    fx(g, [{ kind: 'condition', id: '心定', amount: 2 }])
    expect(parts(g, 'composure')).toContainEqual(['心定', 2])
  })

  it('2263 酒意：還沒退又喝一次，退的時候換成宿醉（從退的那一刻算到隔天上午）', () => {
    const g = make({ time: { day: 3, hour: 20 } })
    fx(g, [{ kind: 'condition', id: '酒意' }])
    expect(parts(g, 'negotiate', 'charm')).toEqual([['酒意', 1]])
    const again = fx(g, [{ kind: 'condition', id: '酒意' }])
    expect(again.lines[0]).toMatch(/酒意又加深了.*宿醉/)
    advance(g, 600)
    expect(live(g, 'cd_tipsy')).toBe(false)
    expect(cond(g, 'cd_tipsy')).toEqual([])
    expect(cond(g, 'cd_hungover')[0]!.until).toBe(toMinutes({ day: 4, hour: 11, minute: 0 }))
    const end = reports(g, 'condition.end').at(-1)!
    expect(end.outcome.result).toBe('again')
    expect(end.outcome.summary).toMatch(/酒意退了，接著是宿醉/)
    // 宿醉：所有檢定 −1
    expect(parts(g, 'stealth', 'reflex')).toEqual([['宿醉', -1]])
    // 只喝一次的不會宿醉
    const once = make({ time: { day: 3, hour: 20 } })
    fx(once, [{ kind: 'condition', id: '酒意' }])
    advance(once, 300)
    expect(live(once, 'cd_hungover')).toBe(false)
  })

  it('2262 end: true 拿掉（不跑到期效果）；身上沒有的跳過並提醒', () => {
    const g = make()
    fx(g, [{ kind: 'condition', id: '燙傷' }])
    const max = g.k.stats.stat(g.state, 'pc', 'max_hp')
    const res = fx(g, [{ kind: 'condition', id: '燙傷', end: true }])
    expect(res.lines).toEqual(['「燙傷」解除了'])
    expect(live(g, 'cd_burn')).toBe(false)
    expect(g.k.stats.stat(g.state, 'pc', 'max_hp')).toBe(max + 5)
    const none = resolve(g, [{ kind: 'condition', id: '燙傷', end: true }])
    expect(none.effects).toEqual([])
    expect(none.clamps[0]!.notice).toMatch(/本來就沒有/)
    // 鎖著用 end 拿掉：不跑到期的 sink +2
    fx(g, [{ kind: 'condition', id: '鎖著' }])
    const sink = g.state.actors.pc!.sink
    fx(g, [{ kind: 'condition', id: '鎖著', end: true }])
    expect(g.state.actors.pc!.sink).toBe(sink)
  })
})

describe('M7-engine-B：被動效果與到期（2264～2269）', () => {
  it('2264 來源 condition、label 是名字：檢定、衍生數值、戰鬥修正都吃；過期的不算；別的功能直接寫的 habit 照表', () => {
    const g = make()
    fx(g, [{ kind: 'condition', id: '受驚' }, { kind: 'condition', id: '燙傷' }])
    const hp = g.k.stats.statParts(g.state, 'pc', 'max_hp').filter((p) => p.source === 'condition')
    expect(hp).toEqual([{ label: '燙傷', value: -5, source: 'condition' }])
    const mods = g.k.passives.of(g.state, 'pc').filter((e) => e.source === 'condition')
    expect(mods.map((e) => [e.label, 'mod' in e ? e.mod : 'check' in e ? 'check' : 'stat'])).toEqual([['受驚', 'check'], ['受驚', 'initiative'], ['燙傷', 'stat']])
    // 過期但還沒被清掉的：不算
    g.commit(draft([{ op: 'actor.condition', id: 'pc', condition: 'cd_dizzy', until: now(g) - 1 }]))
    expect(parts(g, 'sync', 'tech')).toEqual([])
    // 深潛、永晝園直接寫的 habit（沒有附註）：照表
    g.commit(draft([{ op: 'actor.condition', id: 'pc', condition: `habit:${TAG}`, until: now(g) + 7 * 1440 }]))
    expect(parts(g, 'composure')).toEqual([['受驚', -1], ['習慣（支配）', -1]])
    // 吻痕只在冠冕區：假世界不在冠冕區；站到冠冕區（只改位置的區）才算
    fx(g, [{ kind: 'condition', id: '吻痕' }])
    expect(parts(g, 'seduce', 'charm', ['social'])).toEqual([])
    const there = clone(g.state)
    there.location = { ...there.location, district: 'crown' }
    expect(checkParts(g.k.stats, there, 'pc', { attr: 'charm', skill: 'seduce', tags: ['social'] }).filter((p) => p.source === 'condition').map((p) => [p.label, p.value])).toEqual([['吻痕', -1]])
  })

  it('2265 時間到：time.passed 拿掉、跑到期的效果、每人一份 condition.end', () => {
    const g = make()
    fx(g, [{ kind: 'condition', id: '受驚' }, { kind: 'condition', id: '鎖著' }])
    fx(g, [{ kind: 'condition', id: '回味' }], 'builtin', 'mate')
    advance(g, 300)
    expect(cond(g, 'cd_shaken')).toEqual([])
    expect(cond(g, 'cd_lingering', 'mate')).toEqual([])
    const ends = reports(g, 'condition.end')
    expect(ends.map((r) => r.actor).sort()).toEqual(['mate', 'pc'])
    const mine = ends.find((r) => r.actor === 'pc')!
    expect(mine.kind).toBe('downtime')
    expect(mine.timeline[0]).toMatchObject({ tag: 'condition.end', data: { condition: 'cd_shaken', why: 'time' } })
    expect(mine.outcome.summary).toBe('受驚退了。')
    const sink = g.state.actors.pc!.sink
    advance(g, 7 * 1440)
    expect(live(g, 'cd_locked')).toBe(false)
    expect(g.state.actors.pc!.sink).toBe(sink + 2)
  })

  it('2266 休息：短休拿掉「到下次休息」的、長休再拿掉「到下次長休」的；那一份報告多一行', () => {
    const g = make()
    fx(g, [{ kind: 'condition', id: '腿軟' }, { kind: 'condition', id: '笑容' }, { kind: 'condition', id: '缺氧' }])
    fx(g, [{ kind: 'condition', id: '腿軟' }], 'builtin', 'mate')
    g.commit(draft([{ op: 'time', minutes: 60 }, ...restDone(g.k, g.state, 'breath')], 'test.rest'))
    expect(live(g, 'cd_weak_legs')).toBe(false)
    expect(live(g, 'cd_weak_legs', 'mate')).toBe(false)
    expect(live(g, 'cd_hypoxia')).toBe(false)
    expect(live(g, 'cd_smile')).toBe(true)
    const r = reports(g, 'test.rest').at(-1)!
    expect(r.narration?.results).toEqual(expect.arrayContaining(['腿軟退了。', '夥伴：腿軟退了。', '缺氧退了。']))
    g.commit(draft([{ op: 'time', minutes: 480 }, ...restDone(g.k, g.state, 'sleep')], 'test.sleep'))
    expect(live(g, 'cd_smile')).toBe(false)
  })

  it('2267 下一次檢定：用了那一份的報告才算用掉；全部只有「下一次」的整個拿掉，有別的效果的留著', () => {
    const g = make()
    fx(g, [{ kind: 'condition', id: '精神好' }, { kind: 'condition', id: '上好發條' }])
    expect(parts(g, 'investigate', 'intellect')).toEqual([['精神好（下一次）', 2]])
    expect(parts(g, 'composure')).toEqual([['精神好（下一次）', 2], ['上好發條（下一次）', -2]])
    // 沒有檢定的報告：不算
    advance(g, 10)
    expect(live(g, 'cd_fresh')).toBe(true)
    // 一次調查的檢定：精神好用掉、上好發條的那一下沒用到
    const roll = rollCheck(g.k.stats, g.state, { actor: 'pc', attr: 'intellect', skill: 'investigate', dc: 12, purpose: 'cond_test' })
    g.commit(draft([], 'test.check', [{ layer: 'meat', actor: 'pc', text: '查', roll }]))
    expect(live(g, 'cd_fresh')).toBe(false)
    expect(lastReport(g).narration?.results).toContain('「精神好」的那一下用掉了。')
    expect(parts(g, 'composure')).toEqual([['上好發條（下一次）', -2]])
    // 定力的檢定：上好發條的那一下用掉，同步 +1 留著
    const r2 = rollCheck(g.k.stats, g.state, { actor: 'pc', attr: 'resolve', skill: 'composure', dc: 12, purpose: 'cond_test2' })
    g.commit(draft([], 'test.check', [{ layer: 'meat', actor: 'pc', text: '撐', roll: r2 }]))
    expect(live(g, 'cd_wound_up')).toBe(true)
    expect(parts(g, 'composure')).toEqual([])
    expect(parts(g, 'sync', 'tech')).toEqual([['上好發條', 1]])
    expect((g.state.actors.pc!.ext.condition as Rec).cd_wound_up.used).toBe(true)
    // 再得一次：只重算時間，那一下不回來
    fx(g, [{ kind: 'condition', id: '上好發條' }])
    expect(parts(g, 'composure')).toEqual([])
  })

  it('2268 戰鬥：開打時掛上戰鬥狀態；打完拿掉「這一場戰鬥」的', async () => {
    const g = make()
    fx(g, [{ kind: 'condition', id: '被壓住' }, { kind: 'condition', id: '知道弱點' }, { kind: 'condition', id: '被纏著' }, { kind: 'condition', id: '受驚' }])
    const foe = { from: 'unit', unit: enemyUnit('minion', 1, { weapon: 'pistol', ap: { now: 0, max: 0, regen: 0 } }) }
    const setup: BattleSetup = { mode: 'meat', grade: 1, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] }, allies: [{ from: 'actor', id: 'pc' }], foes: [foe] as never, origin: { escapable: true, place: '測試的巷子' } }
    g.startBattle(setup)
    const pc = Object.values(g.state.battle!.units).find((u) => u.actor === 'pc')!
    expect(pc.statuses.map((s) => s.id).sort()).toEqual(['pinned_down', 'weak_spot'])
    g.state.battle!.result = { outcome: 'win', text: '贏了。' }
    await g.finishBattle()
    expect(live(g, 'cd_pinned')).toBe(false)
    expect(live(g, 'cd_weak_spot')).toBe(false)
    expect(live(g, 'cd_entwined')).toBe(false)
    expect(live(g, 'cd_shaken')).toBe(true)
    const summary = g.state.reports.map((r) => r.outcome.summary).join('')
    expect(summary).toMatch(/被壓住退了/)
  })

  it('2269 成人場景：忍著加開場契合 +10；場景結束拿掉主角與對象「到那一場」的', () => {
    const g = make()
    const fit0 = openingFit(g.k, g.state, { pc: 'pc', partner: 'mate', nature: 'mutual', role: 'none' })
    fx(g, [{ kind: 'condition', id: '忍著' }])
    fx(g, [{ kind: 'condition', id: '忍著' }], 'builtin', 'mate')
    expect(g.k.stats.stat(g.state, 'pc', 'scene_fit_start')).toBe(10)
    expect(openingFit(g.k, g.state, { pc: 'pc', partner: 'mate', nature: 'mutual', role: 'none' })).toBe(Math.min(100, fit0 + 10))
    expect(parts(g, 'seduce', 'charm')).toEqual([['忍著', -1]])
    const end = endActivity(g.k, { state: g.state, kind: 'scene', id: 'sc1', origin: { by: 'test' }, outcome: 'done', result: { with: 'mate' } })
    g.commit({ ...draft(end.changes, 'test.scene_end'), narration: { results: end.lines } })
    expect(live(g, 'cd_holding')).toBe(false)
    expect(live(g, 'cd_holding', 'mate')).toBe(false)
    expect(end.lines).toEqual(['忍著退了。', '夥伴：忍著退了。'])
    // 別種活動不動
    fx(g, [{ kind: 'condition', id: '忍著' }])
    const other = endActivity(g.k, { state: g.state, kind: 'work', id: 'w1', origin: { by: 'test' }, outcome: 'done', result: {} })
    expect(other.changes.filter((c) => c.op === 'actor.condition')).toEqual([])
  })
})

describe('M7-engine-B：habit:<傾向>（2270）', () => {
  it('2270 定力 −1；傾向標籤視為「有」（深照深）；lure 可以來、權重 ×2（first 照真的標籤）；導演事件權重 ×2', () => {
    const g = make()
    const test = (c: Rec) => g.k.conditions.test(c as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })
    const entry = g.k.content.get<RogueAiEntry>('rogue_ai', AI_ENTRY.id)!
    const ev = { id: 'ev_t', scope: 'street', weight: 1, tags: [TAG], triggers: [] } as unknown as EventEntry
    const plain = { ...ev, id: 'ev_u', tags: ['other'] } as unknown as EventEntry
    const w0 = eventWeight(g.k, g.state, ev)
    const p0 = eventWeight(g.k, g.state, plain)
    expect(test({ kind: 'tendency_tag', tag: TAG })).toBe(false)
    expect(ownsTag(g.state, 'pc', entry)).toBe(false)
    const res = fx(g, [{ kind: 'condition', id: `habit:${TAG}` }])
    expect(res.lines).toEqual(['狀態：習慣（支配）（7 天）'])
    expect(parts(g, 'composure')).toEqual([['習慣（支配）', -1]])
    expect(test({ kind: 'tendency_tag', tag: TAG })).toBe(true)
    expect(test({ kind: 'tendency_tag', tag: TAG, state: 'has' })).toBe(true)
    expect(test({ kind: 'tendency_tag', tag: TAG, state: 'none' })).toBe(false)
    expect(ownsTag(g.state, 'pc', entry)).toBe(true)
    expect(modeOf(g.state, 'pc', entry, { service_sink: 99 } as never)).toBe('first')
    const cand = candidates(g.k, g.state).find((c) => c.id === AI_ENTRY.id)!
    expect(cand).toBeDefined()
    expect(eventWeight(g.k, g.state, ev)).toBeCloseTo(w0 * HABIT_WEIGHT_MULT)
    expect(eventWeight(g.k, g.state, plain)).toBeCloseTo(p0)
    // 深的照深
    g.commit(draft([{ op: 'actor.ext', id: 'pc', key: 'tendency', value: { tags: { [TAG]: 'deep' }, axes: {} } }]))
    expect(test({ kind: 'tendency_tag', tag: TAG, state: 'deep' })).toBe(true)
    // 一週後消退
    advance(g, 7 * 1440)
    expect(live(g, `habit:${TAG}`)).toBe(false)
    expect(parts(g, 'composure')).toEqual([])
  })

  it('2270 lure 的權重：有習慣時 ×2（沉溺夠高、本來就能來的牠）；沒有習慣、沉溺不夠的牠不在名單上，有習慣就在', () => {
    const low = make()
    expect(candidates(low.k, low.state).find((c) => c.id === AI_ENTRY.id)).toBeUndefined()
    fx(low, [{ kind: 'condition', id: `habit:${TAG}` }])
    expect(candidates(low.k, low.state).find((c) => c.id === AI_ENTRY.id)).toBeDefined()
    const g = make({ pc: { sink: 99 } })
    const before = candidates(g.k, g.state).find((c) => c.id === AI_ENTRY.id)!
    fx(g, [{ kind: 'condition', id: `habit:${TAG}` }])
    const after = candidates(g.k, g.state).find((c) => c.id === AI_ENTRY.id)!
    expect(after.weight).toBeCloseTo(before.weight * HABIT_WEIGHT_MULT)
  })

  it('2270 傾向在內容篩選關掉：任何來源都整筆拿掉並提醒', () => {
    const { game: g } = makeWorldGame({ seed: 5, content: [EXTRA], patch: { rules: { contentOff: [TAG] } as never } })
    const res = resolve(g, [{ kind: 'condition', id: `habit:${TAG}` }])
    expect(res.effects).toEqual([])
    expect(res.clamps[0]!.notice).toMatch(/內容篩選/)
  })
})

describe('M7-engine-B：夾值、條件、介面、登記（2271～2274）', () => {
  it('2271 AI：一件事一個；ai:false 的列拿掉；覆寫的被動效果與 end 拿掉；amount ±2；自己寫的時間最多 24 小時', () => {
    const g = make()
    const two = resolve(g, [{ kind: 'condition', id: '受驚' }, { kind: 'condition', id: '回味' }], 'ai')
    expect(two.effects.map((e) => e.id)).toEqual(['受驚'])
    expect(two.clamps.map((c) => c.notice).join()).toMatch(/一個暫時的狀態/)
    const pull = resolve(g, [{ kind: 'condition', id: '拔橋' }], 'ai')
    expect(pull.effects).toEqual([])
    expect(pull.clamps[0]!.notice).toMatch(/內建的事件/)
    const big = resolve(g, [{ kind: 'condition', id: '得意', amount: 5, days: 3, effects: [{ check: { skills: ['negotiate'] }, amount: 9 }] }], 'ai')
    expect(big.effects).toEqual([{ kind: 'condition', id: '得意', amount: 2, hours: 24 }])
    const end = resolve(g, [{ kind: 'condition', id: '受驚', end: true }], 'ai')
    expect(end.effects).toEqual([])
    // 表上的時間照表（7 天）
    const full = resolve(g, [{ kind: 'condition', id: '吃飽了' }], 'ai')
    expect(full.errors).toEqual([])
    g.commit(draft(full.changes))
    expect(cond(g, 'cd_full')[0]!.until).toBe(now(g) + 7 * 1440)
    // 內建的不夾
    const builtin = resolve(g, [{ kind: 'condition', id: '拔橋' }, { kind: 'condition', id: '得意', amount: 5 }])
    expect(builtin.effects).toHaveLength(2)
  })

  it('2272 條件 has_condition：名字、id、habit、別的功能放的狀況 id；who', () => {
    const g = make()
    const test = (c: Rec, actor?: string) => g.k.conditions.test({ kind: 'has_condition', ...c } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules, ...(actor ? { actor } : {}) })
    expect(g.k.conditions.validate({ kind: 'has_condition' }, 'x').length).toBeGreaterThan(0)
    expect(test({ id: '內疚' })).toBe(false)
    fx(g, [{ kind: 'condition', id: '內疚' }])
    expect(test({ id: '內疚' })).toBe(true)
    expect(test({ id: 'cd_guilt' })).toBe(true)
    expect(test({ id: 'cd_guilt', who: 'mate' })).toBe(false)
    expect(test({ id: 'cd_guilt' }, 'mate')).toBe(false)
    g.commit(draft([{ op: 'actor.condition', id: 'mate', condition: 'busy', until: now(g) + 60 }]))
    expect(test({ id: 'busy', who: 'mate' })).toBe(true)
    fx(g, [{ kind: 'condition', id: `habit:${TAG}` }])
    expect(test({ id: `habit:${TAG}` })).toBe(true)
    expect(g.k.conditions.explain({ kind: 'has_condition', id: '受驚' } as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })).toBe('身上要有「受驚」')
  })

  it('2273 介面：conditionView 與注入配方 conditions（名字與剩多久，不寫數字）', () => {
    const g = make()
    fx(g, [{ kind: 'condition', id: '受驚' }, { kind: 'condition', id: '笑容' }, { kind: 'condition', id: '精神好' }])
    const v = conditionView(g.k, g.state, 'pc')
    expect(v.map((r) => r.name)).toEqual(['受驚', '笑容', '精神好'])
    expect(v[0]).toMatchObject({ id: 'cd_shaken', row: 'cd_shaken', text: '定力 −1、先攻 −2', left: 240, ends: '4 小時', used: false })
    expect(v[1]).toMatchObject({ ends: '到下次長休' })
    expect(v[1]!.left).toBeUndefined()
    expect(v[2]!.once).toHaveLength(1)
    const def = g.k.prompts.data.get('conditions')!
    expect(def.name).toBe('身上的狀態')
    const rows = def.rows(g.state, { task: 'narrate', target: '', who: ['mate'], adult: false, scan: '' })
    expect(rows).toEqual(['你：受驚（還有 4 小時）、笑容（到下次長休）、精神好（還有 4 小時）'])
    fx(g, [{ kind: 'condition', id: '瘀傷' }], 'builtin', 'mate')
    expect(def.rows(g.state, { task: 'narrate', target: '', who: ['mate'], adult: false, scan: '' })[1]).toBe('夥伴：瘀傷（還有 24 小時）')
    expect(conditionDefs(g.k)).toHaveLength(73)
  })

  it('2274 欄位表、參數表；被動來源與節奏來源有 condition（被包過的 RAM +1 和義體一起最多 +1）', () => {
    expect(FIELD_TABLES.condition_def).toBeDefined()
    const keys = PARAM_TABLES.map((t) => `${t.of}/${t.kind}`)
    expect(keys).toContain('effect/condition')
    expect(keys).toContain('condition/has_condition')
    expect(PASSIVE_SOURCES).toContain('condition')
    expect(TEMPO_SOURCES).toContain('condition')
    expect(regenTotal([{ value: 1, source: 'condition' }, { value: 1, source: 'cyber' }])).toBe(1)
    expect(allFeatures().map((f) => f.id)).toContain('condition')
  })
})
