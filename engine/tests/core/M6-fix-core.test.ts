// 驗收測試：dev/work/M6-fix-core.md 甲一（cpp-architect 角色）的核心與外殼：
//   第 1 項（同輪接續草稿的重算：ChangeDef.claims、HookBus.runOne、commit.rerun）、第 2 項（量表的 refuse、ceilAtFloor、ceilNotice）、
//   第 3 項（存檔規則收 NPC 的日子三鍵與穿著鎖；存檔第 5 版）、第 4 項（掛點 item.block）、第 5 項（條件的說明不露內部的鍵）、
//   第 6 項（句子的接法）、第 7 項（回灌的整數四捨五入）、第 8 項（hull.hit 帶 aimed）、第 9 項（BATTLE_EVENTS 的 deep 三個標籤）、
//   第 10 項（MarkerDef.rogue_door）、第 11 項（Game.battleView）、第 12 項（給 AI 的人物描述）；另加 testkit 的 worldFor 認「種類：」開頭的問題句。
//   甲二：嚴格模式的只讀守門 readGuard（比 JSON，存檔裡本來就有的 NaN 不誤判）。
// 規格：dev/adr/0022（F1、F3、F4、F10、F13 與文末的「實作補記：M6 收尾修正批・甲一」）；CORE_RULES 第 5 節；AI_TASKS 第 2 節；NPC_SYSTEM 9.1。
// 內容一律用測試自帶的玩具功能（第 11、12 項用 testkit 的情境與 npcs 的最小假資料）；AI 用假的服務商。

import { describe, expect, it } from 'vitest'
import fc from 'fast-check'
import { readFileSync } from 'node:fs'
import type { Change, ContentPack, Effect, Feature, GameState, Kernel, MeterDef, ReportDraft } from '../../src'
import {
  BATTLE_EVENTS, CONDITION_TEXT_MAX, ChangeError, ContentError, DEFAULT_RULES, ITEM_USES, MIGRATIONS, NPC_LIFE_CATCHUP_RANGE, NPC_LIFE_EVERY_RANGE, NPC_LIFE_INTIMATE_RANGE,
  SAVE_VERSION, STATE_VERSION, clone, openExt, createKernel, effectCtx, endSentence, hullBacklashOf, requestReport, itemBlock, joinSentences, packSave, readGuard, sanitizeRules, saveMeta, sheetProblems, unpackSave,
} from '../../src'
import { adultLookText, bodyText } from '../../src/features/creation'
import { highlightHeat, highlightsOf } from '../../src/features/curtain/heat'
import { DEFAULT_RULES as DEFAULT_CURTAIN_RULES } from '../../src/features/curtain/model'
import { eventsOf } from '../../src/features/live/events'
import { mechView } from '../../src/features/mech'
import { meetNpc, npcsFeature } from '../../src/features/npcs'
import { PERSON_DESC_MAX, PERSON_LOOK_MAX, peopleFor, profileFor } from '../../src/shell/ai/people'
import { M6_SETUPS, makeActor, makeBattleGame, makeGame, makeKernel, makeState, worldFor } from '../../src/testkit'
import { arena, duel, foe, one } from '../helpers/battle'

type Rec = Record<string, any>

const draft = (changes: Change[], action = 'toy.go', extra: Partial<ReportDraft> = {}): ReportDraft => ({
  kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: `${action}。` }, ...extra,
})

// ===================================================================================================================
// 第 1 項：同輪接續草稿的重算
// ===================================================================================================================

/** 整份換掉 ext[key] 的一份草稿：照「呼叫當下」的狀態加上 tag。 */
const extDraft = (state: GameState, key: string, tag: string, action = 'toy.add'): ReportDraft =>
  draft([{ op: 'ext', key, value: { ...((state.ext[key] as Rec | undefined) ?? {}), [tag]: true } }], action)

/** 一個玩具功能：report.after 看到 when 這個動作就回一份整份換掉 ext[key] 的草稿（加 tag）。calls 記被叫了幾次。 */
function afterToy(id: string, tag: string, o: { when?: string; key?: string; calls?: Record<string, number> } = {}): Feature {
  return {
    id,
    install(k) {
      k.hooks.on('report.after', id, ({ state, report }) => {
        if (report.action !== (o.when ?? 'toy.go')) return undefined
        if (o.calls) o.calls[id] = (o.calls[id] ?? 0) + 1
        return [extDraft(state, o.key ?? 'toy', tag)]
      })
    },
  }
}

const rerunsOf = (k: Kernel, run: () => void): Rec[] => {
  k.probe.start()
  run()
  return k.probe.stop().filter((e) => e.type === 'commit.rerun').map((e) => e.data as Rec)
}

describe('第 1 項：同輪的接續草稿整份換掉同一格時，後提交的那一批用現在的狀態重算（dev/adr/0022 F1）', () => {
  it('核心的變更宣告換掉的位置：ext → ext:<key>、actor.ext → actor:<id>:<key>、map.ext → map:<id>:ext；沒宣告的是空的', () => {
    const k = makeKernel()
    const s = makeState()
    expect(k.changes.claimsOf({ op: 'ext', key: 'toy', value: {} }, s)).toEqual(['ext:toy'])
    expect(k.changes.claimsOf({ op: 'actor.ext', id: 'pc', key: 'gear', value: {} } as Change, s)).toEqual(['actor:pc:gear'])
    expect(k.changes.claimsOf({ op: 'map.ext', map: 'm1', value: {} } as Change, s)).toEqual(['map:m1:ext'])
    expect(k.changes.claimsOf({ op: 'flag', key: 'x', value: true }, s)).toEqual([])
    expect(k.changes.claimsOf({ op: 'nobody.knows' } as Change, s)).toEqual([])
  })

  it('HookBus.run 帶 index；runOne 只跑那一個（同一份 payload），序號不存在或回 void 是 null', () => {
    const k = makeKernel()
    const seen: string[] = []
    k.hooks.on('report.after', 'h0', () => { seen.push('h0') })
    k.hooks.on('report.after', 'h1', ({ report }) => { seen.push('h1'); return [draft([], `${report.action}.x`)] })
    const payload = { state: makeState(), report: { ...draft([]), id: 'r1', time: { start: { day: 1, hour: 8, minute: 0 }, end: { day: 1, hour: 8, minute: 0 } } } }
    const all = k.hooks.run('report.after', payload)
    expect(all.map((a) => [a.owner, a.index])).toEqual([['h1', 1]])
    seen.length = 0
    expect(k.hooks.runOne('report.after', 1, payload)).toMatchObject({ owner: 'h1', index: 1, result: [{ action: 'toy.go.x' }] })
    expect(seen).toEqual(['h1'])
    expect(k.hooks.runOne('report.after', 0, payload)).toBeNull()
    expect(k.hooks.runOne('report.after', 7, payload)).toBeNull()
  })

  it('report.after：兩個功能各回一份整份換掉 ext.toy 的草稿 → 兩筆都在、探針一筆 commit.rerun；不重算（舊的行為）時後面的蓋掉前面的', () => {
    const { game: g } = makeGame({ features: [afterToy('toy_a', 'a'), afterToy('toy_b', 'b')] })
    let reports: unknown[] = []
    const reruns = rerunsOf(g.k, () => { reports = g.commit(draft([])) })
    expect(g.state.ext.toy).toEqual({ a: true, b: true })
    expect(reports).toHaveLength(3)
    expect(reruns).toEqual([{ hook: 'report.after', owner: 'toy_b', keys: ['ext:toy'], report: expect.any(String), drafts: 1 }])
    // 對照：把宣告拿掉（等於改之前），toy_b 的那一份照它被叫的當下算，蓋掉 toy_a 的
    const { game: old } = makeGame({ features: [afterToy('toy_a', 'a'), afterToy('toy_b', 'b')] })
    old.k.changes.claimsOf = () => []
    old.commit(draft([]))
    expect(old.state.ext.toy).toEqual({ b: true })
  })

  it('同一個 owner 的兩批之間不比（不重跑）：要自己顧好同一格', () => {
    const twice: Feature = {
      id: 'toy_a',
      install(k) {
        k.hooks.on('report.after', 'toy_a', ({ state, report }) => (report.action === 'toy.go' ? [extDraft(state, 'toy', 'a1')] : undefined))
        k.hooks.on('report.after', 'toy_a', ({ state, report }) => (report.action === 'toy.go' ? [extDraft(state, 'toy', 'a2')] : undefined))
      },
    }
    const { game: g } = makeGame({ features: [twice] })
    const reruns = rerunsOf(g.k, () => g.commit(draft([])))
    expect(reruns).toEqual([])
    expect(g.state.ext.toy).toEqual({ a2: true })
  })

  it('time.passed（B114 的形狀）：第三方在掛鉤當下用效果算草稿，與另一個功能同輪都換 ext.toy → 重算之後兩筆都在；重跑收到的 from、to 和第一次一樣', () => {
    const quest: Feature = { id: 'toy_q', install: (k) => k.hooks.on('time.passed', 'toy_q', ({ state }) => [extDraft(state, 'toy', 'q')]) }
    const seen: string[] = []
    const third: Feature = {
      id: 'toy_t',
      install(k) {
        k.effects.register<Effect & { tag: string }>({
          kind: 'toy_bump', owner: 'toy_t',
          validate: (raw) => (typeof raw.tag === 'string' ? [] : ['tag 要是字串']),
          toChanges: (e, ctx) => [{ op: 'ext', key: 'toy', value: { ...((ctx.state.ext.toy as Rec | undefined) ?? {}), [e.tag]: true } }],
          describe: (e) => `玩具 ${e.tag}`,
        })
        k.hooks.on('time.passed', 'toy_t', ({ state, from, to }) => {
          seen.push(`${JSON.stringify(from)}→${JSON.stringify(to)}`)
          const r = k.effects.resolve([{ kind: 'toy_bump', tag: 't' }], effectCtx(k, state, { source: 'builtin' }))
          return [draft(r.changes, 'toy.third')]
        })
      },
    }
    const { game: g } = makeGame({ features: [quest, third] })
    const reruns = rerunsOf(g.k, () => g.commit(draft([{ op: 'time', minutes: 60 }], 'toy.wait')))
    expect(g.state.ext.toy).toEqual({ q: true, t: true })
    expect(reruns).toEqual([expect.objectContaining({ hook: 'time.passed', owner: 'toy_t', keys: ['ext:toy'] })])
    expect(seen).toHaveLength(2)
    expect(seen[1]).toBe(seen[0])
  })

  it('「別的 owner」看經手的每一個：先提交的那一批接著的報告由別的功能換了 ext.toy，下一批照樣重算', () => {
    // toy_x 回一份不換 ext 的 toy.mid；toy_y 看到 toy.mid 才換 ext.toy；toy_z 看到 toy.go 換 ext.toy
    const x: Feature = { id: 'toy_x', install: (k) => k.hooks.on('report.after', 'toy_x', ({ report }) => (report.action === 'toy.go' ? [draft([{ op: 'flag', key: 'mid', value: true }], 'toy.mid')] : undefined)) }
    const { game: g } = makeGame({ features: [x, afterToy('toy_y', 'y', { when: 'toy.mid' }), afterToy('toy_z', 'z')] })
    const reruns = rerunsOf(g.k, () => g.commit(draft([])))
    expect(g.state.ext.toy).toEqual({ y: true, z: true })
    expect(reruns).toEqual([expect.objectContaining({ hook: 'report.after', owner: 'toy_z', keys: ['ext:toy'] })])
  })

  it('一批最多重跑一次；重跑回 void 的那一批整批不提交（探針記 drafts: 0）', () => {
    const calls: Record<string, number> = {}
    const { game: g } = makeGame({ features: [afterToy('toy_a', 'a', { calls }), afterToy('toy_b', 'b', { calls }), afterToy('toy_c', 'c', { calls })] })
    const reruns = rerunsOf(g.k, () => g.commit(draft([])))
    expect(g.state.ext.toy).toEqual({ a: true, b: true, c: true })
    expect(calls).toEqual({ toy_a: 1, toy_b: 2, toy_c: 2 })
    expect(reruns.map((r) => r.owner)).toEqual(['toy_b', 'toy_c'])

    // 只在 ext.toy 還沒有 a 的時候回：重跑時 a 已經在，回 void → 這一批不提交
    const shy: Feature = { id: 'toy_shy', install: (k) => k.hooks.on('report.after', 'toy_shy', ({ state, report }) => (report.action === 'toy.go' && !(state.ext.toy as Rec | undefined)?.a ? [extDraft(state, 'toy', 's')] : undefined)) }
    const { game: g2 } = makeGame({ features: [afterToy('toy_a', 'a'), shy] })
    let n = 0
    const r2 = rerunsOf(g2.k, () => { n = g2.commit(draft([])).length })
    expect(g2.state.ext.toy).toEqual({ a: true })
    expect(n).toBe(2)
    expect(r2).toEqual([expect.objectContaining({ owner: 'toy_shy', drafts: 0 })])
  })

  it('沒有撞到同一格：不重跑，報告與狀態和拿掉宣告的（改之前）逐位元組相同', () => {
    const passed: Feature = { id: 'toy_q', install: (k) => k.hooks.on('time.passed', 'toy_q', ({ state }) => [extDraft(state, 'toy_q', 'q')]) }
    const play = (off: boolean) => {
      const { game: g } = makeGame({ features: [afterToy('toy_a', 'a', { key: 'toy_a' }), afterToy('toy_b', 'b', { key: 'toy_b' }), passed] })
      if (off) g.k.changes.claimsOf = () => []
      const reruns = rerunsOf(g.k, () => {
        g.commit(draft([]))
        g.commit(draft([{ op: 'time', minutes: 90 }], 'toy.go'))
        g.commit(draft([{ op: 'time', minutes: 30 }], 'toy.wait'))
      })
      return { reruns, text: JSON.stringify(g.state) }
    }
    const now = play(false)
    const before = play(true)
    expect(now.reruns).toEqual([])
    expect(now.text).toBe(before.text)
  })
})

// ===================================================================================================================
// 第 2 項：量表的 refuse、ceilAtFloor、ceilNotice
// ===================================================================================================================

describe('第 2 項：量表的 refuse（不分來源都不收）與 ceilAtFloor（玩家明說要的也照 ceilOf 夾，並提醒）', () => {
  const mood = (over: Partial<MeterDef> = {}): MeterDef => ({ kind: 'mood', owner: 'test', name: '心情', min: 0, max: 100, start: 0, keyed: 'none', cap: { down: 50, up: 50 }, ...over })
  const setup = (def: MeterDef) => {
    const k = makeKernel()
    k.strict = true
    k.meters.define(def)
    return { k, state: makeState() }
  }
  const resolve = (k: Kernel, state: GameState, amount: number, source: 'builtin' | 'ai' | 'player') =>
    k.effects.resolve([{ kind: 'mood', amount, ...(source === 'player' ? { asked: '40 分' } : {}) }], effectCtx(k, state, { source, clampAsked: false, playerInput: '給我 40 分' }))

  it('refuse：內建的也整筆拿掉、提醒「「心情」這一筆沒有算：<原因>」；AI 與玩家要的一樣；不拒收時照常', () => {
    const { k, state } = setup(mood({ refuse: (s) => (s.flags.closed ? '這裡不記心情' : null) }))
    const closed = clone(state)
    closed.flags.closed = true
    for (const source of ['builtin', 'ai', 'player'] as const) {
      const r = resolve(k, closed, 10, source)
      expect(r.changes, source).toEqual([])
      expect(r.clamps.map((c) => c.notice), source).toEqual(['「心情」這一筆沒有算：這裡不記心情'])
    }
    expect(resolve(k, state, 10, 'builtin').changes).toEqual([{ op: 'meter', kind: 'mood', key: '_', delta: 10 }])
    expect(resolve(k, state, 10, 'builtin').clamps).toEqual([])
  })

  it('AI 來源被 refuse：整筆拿掉，提醒只有拒收的那一則（不再另外出合計被扣的提醒）', () => {
    const { k, state } = setup(mood({ cap: { down: 10, up: 10 }, refuse: (s) => (s.flags.closed ? '關著' : null) }))
    const closed = clone(state)
    closed.flags.closed = true
    const r = k.effects.resolve([{ kind: 'mood', amount: 10 }], effectCtx(k, closed, { source: 'ai' }))
    expect(r.changes).toEqual([])
    expect(r.clamps).toHaveLength(1)
  })

  it('ceilAtFloor：玩家明說要的（floor）照 ceilOf 夾住並提醒；ceilNotice 寫了用它的句子，沒寫用預設句', () => {
    const own = setup(mood({ ceilOf: () => 20, ceilAtFloor: true, ceilNotice: (_s, _k, at) => `心情停在 ${at}：還要先做一件事。` }))
    const a = resolve(own.k, own.state, 40, 'player')
    expect(a.changes).toEqual([{ op: 'meter', kind: 'mood', key: '_', delta: 20 }])
    expect(a.clamps.map((c) => c.notice)).toEqual(['心情停在 20：還要先做一件事。'])
    const plain = setup(mood({ ceilOf: () => 20, ceilAtFloor: true }))
    expect(resolve(plain.k, plain.state, 40, 'player').clamps.map((c) => c.notice)).toEqual(['「心情」停在 20，多的沒有算。'])
    // 沒被夾到（要的量在上限之內）：不提醒
    expect(resolve(plain.k, plain.state, 15, 'player').clamps).toEqual([])
  })

  it('沒寫 ceilAtFloor：floor 照舊不夾；其他來源被 ceilOf 夾住照舊不提醒', () => {
    const { k, state } = setup(mood({ ceilOf: () => 20 }))
    const floor = resolve(k, state, 40, 'player')
    expect(floor.changes).toEqual([{ op: 'meter', kind: 'mood', key: '_', delta: 40 }])
    expect(floor.clamps).toEqual([])
    const builtin = resolve(k, state, 40, 'builtin')
    expect(builtin.changes).toEqual([{ op: 'meter', kind: 'mood', key: '_', delta: 20 }])
    expect(builtin.clamps).toEqual([])
  })

  it('定義檢查：refuse、ceilNotice 要是函式，ceilAtFloor 要是布林值', () => {
    const k = makeKernel()
    expect(() => k.meters.define(mood({ refuse: 'x' as never }))).toThrow(/refuse 要是函式/)
    expect(() => k.meters.define(mood({ kind: 'm2', ceilAtFloor: 1 as never }))).toThrow(/ceilAtFloor 要是布林值/)
    expect(() => k.meters.define(mood({ kind: 'm3', ceilNotice: 'x' as never }))).toThrow(/ceilNotice 要是函式/)
  })
})

// ===================================================================================================================
// 第 3 項：存檔規則收 NPC 的日子三鍵與穿著鎖（存檔第 5 版）
// ===================================================================================================================

describe('第 3 項：存檔規則的 npcLifeEvery、npcLifeCatchup、npcLifeIntimate、dressLock', () => {
  /** 一份手寫的第 4 版存檔：存檔規則還沒有這四個鍵；ext 照給的。 */
  const v4 = (ext: Record<string, unknown>): string => {
    const s = makeState()
    const file = JSON.parse(packSave(s, saveMeta(s, 'manual', '2026-12-04T00:00:00Z'))) as Rec
    file.version = 4
    file.state.version = 4
    for (const key of ['npcLifeEvery', 'npcLifeCatchup', 'npcLifeIntimate', 'dressLock']) delete file.state.rules[key]
    file.state.ext = ext
    return JSON.stringify(file)
  }

  it('預設：3 天、補 10 次、專情 60、穿著鎖開；範圍 0～14、0～30、null 或 0～100', () => {
    expect(DEFAULT_RULES).toMatchObject({ npcLifeEvery: 3, npcLifeCatchup: 10, npcLifeIntimate: 60, dressLock: true })
    expect(makeState().rules).toMatchObject({ npcLifeEvery: 3, npcLifeCatchup: 10, npcLifeIntimate: 60, dressLock: true })
    expect([NPC_LIFE_EVERY_RANGE, NPC_LIFE_CATCHUP_RANGE, NPC_LIFE_INTIMATE_RANGE]).toEqual([[0, 14], [0, 30], [0, 100]])
    // 第 5 版搬了存檔規則；第 6 版（M7-log-memory）多了日誌的封存
    expect(STATE_VERSION).toBeGreaterThanOrEqual(5)
    expect(SAVE_VERSION).toBe(STATE_VERSION)
  })

  it('sanitizeRules：壞值回預設（超出範圍、小數、字串、不是布林）；邊界與 null（專情關掉）收', () => {
    const r = (patch: Record<string, unknown>) => sanitizeRules({ ...DEFAULT_RULES, ...patch })
    expect(r({ npcLifeEvery: 0, npcLifeCatchup: 0, npcLifeIntimate: null, dressLock: false })).toMatchObject({ npcLifeEvery: 0, npcLifeCatchup: 0, npcLifeIntimate: null, dressLock: false })
    expect(r({ npcLifeEvery: 14, npcLifeCatchup: 30, npcLifeIntimate: 100 })).toMatchObject({ npcLifeEvery: 14, npcLifeCatchup: 30, npcLifeIntimate: 100 })
    for (const bad of [-1, 15, 2.5, '3', null, NaN]) expect(r({ npcLifeEvery: bad }).npcLifeEvery, String(bad)).toBe(3)
    for (const bad of [-1, 31, 1.5, 'x']) expect(r({ npcLifeCatchup: bad }).npcLifeCatchup, String(bad)).toBe(10)
    for (const bad of [-1, 101, 0.5, '60', undefined]) expect(r({ npcLifeIntimate: bad }).npcLifeIntimate, String(bad)).toBe(60)
    for (const bad of ['false', null, 2]) expect(r({ dressLock: bad }).dressLock, String(bad)).toBe(true)
    // 和其他布林的存檔規則同一個寫法（util/sanitize 的 bool）：1、0 當成開、關
    expect(r({ dressLock: 0 }).dressLock).toBe(false)
    expect(sanitizeRules(undefined)).toMatchObject({ npcLifeEvery: 3, npcLifeCatchup: 10, npcLifeIntimate: 60, dressLock: true })
  })

  it('rules 變更收得到這四個鍵；超出範圍的不收（狀態不變）', () => {
    const { game: g } = makeGame()
    g.commit(draft([{ op: 'rules', patch: { npcLifeEvery: 7, npcLifeCatchup: 2, npcLifeIntimate: null, dressLock: false } } as Change], 'test.rules'))
    expect(g.state.rules).toMatchObject({ npcLifeEvery: 7, npcLifeCatchup: 2, npcLifeIntimate: null, dressLock: false })
    const before = JSON.stringify(g.state)
    expect(() => g.commit(draft([{ op: 'rules', patch: { npcLifeEvery: 99 } } as Change], 'test.rules'))).toThrow(ChangeError)
    expect(JSON.stringify(g.state)).toBe(before)
  })

  it('第 4 版的存檔：ext.npcs.life 搬進存檔規則、刪掉 life，ext.npcs 的其餘不動；壞的值回預設', () => {
    const r = unpackSave(v4({ npcs: { life: { npcLifeEvery: 5, npcLifeCatchup: 2, npcLifeIntimate: null }, cooldown: { npc_ann: 3 } }, other: { x: 1 } }))
    expect(r).toMatchObject({ ok: true, fromVersion: 4, file: { version: SAVE_VERSION } })
    if (!r.ok) return
    expect(r.file.state.rules).toMatchObject({ npcLifeEvery: 5, npcLifeCatchup: 2, npcLifeIntimate: null, dressLock: true })
    expect(r.file.state.ext).toEqual({ npcs: { cooldown: { npc_ann: 3 } }, other: { x: 1 } })
    // 只調過一鍵：其餘是預設；壞的值回預設
    const one = unpackSave(v4({ npcs: { life: { npcLifeCatchup: 99, npcLifeIntimate: 40 } } }))
    expect(one.ok && one.file.state.rules).toMatchObject({ npcLifeEvery: 3, npcLifeCatchup: 10, npcLifeIntimate: 40 })
    expect(one.ok && one.file.state.ext).toEqual({ npcs: {} })
  })

  it('第 4 版的存檔：ext.gear.dress_lock 搬成 rules.dressLock（false 是關，其餘是開）、刪掉那個鍵，ext.gear 的其餘不動', () => {
    const off = unpackSave(v4({ gear: { dress_lock: false, worn: { pc: ['a'] } } }))
    expect(off.ok && off.file.state.rules.dressLock).toBe(false)
    expect(off.ok && off.file.state.ext).toEqual({ gear: { worn: { pc: ['a'] } } })
    const on = unpackSave(v4({ gear: { dress_lock: true } }))
    expect(on.ok && on.file.state.rules.dressLock).toBe(true)
    expect(on.ok && on.file.state.ext).toEqual({ gear: {} })
    // 兩個功能都沒存過：存檔規則是預設、ext 原樣
    const none = unpackSave(v4({ npcs: { cooldown: {} } }))
    expect(none.ok && none.file.state.rules).toMatchObject({ npcLifeEvery: 3, npcLifeCatchup: 10, npcLifeIntimate: 60, dressLock: true })
    expect(none.ok && none.file.state.ext).toEqual({ npcs: { cooldown: {} } })
    expect(MIGRATIONS.find((m) => m.from === 4)!.note).toMatch(/一次性|M6 收尾/)
  })

  it('存讀之後還在（Game.save、Game.load）', () => {
    const { game: g } = makeGame()
    g.commit(draft([{ op: 'rules', patch: { npcLifeEvery: 0, npcLifeIntimate: 75, dressLock: false } } as Change], 'test.rules'))
    const text = g.save('manual', 'now')
    g.commit(draft([{ op: 'rules', patch: { npcLifeEvery: 4, dressLock: true } } as Change], 'test.rules'))
    expect(g.load(text)).toBeNull()
    expect(g.state.rules).toMatchObject({ npcLifeEvery: 0, npcLifeCatchup: 10, npcLifeIntimate: 75, dressLock: false })
  })
})

// ===================================================================================================================
// 第 4 項：掛點 item.block
// ===================================================================================================================

describe('第 4 項：itemBlock（掛點 item.block：這件東西能不能拿去做這件事）', () => {
  const answerer: Feature = {
    id: 'toy_lock',
    install(k) {
      k.hooks.on('item.block', 'toy_lock', ({ item, use, uid }) => (item === 'it_locked' && use !== 'store' ? `這件鎖在身上，不能${use === 'sell' ? '賣' : '動'}。` : uid === 'blank' ? '   ' : undefined))
      k.hooks.on('item.block', 'toy_second', ({ item }) => (item === 'it_locked' ? '第二個回答' : undefined))
    },
  }

  it('有人擋：回第一個非空的原因；沒人擋（或只回空白）：null', () => {
    const { game: g } = makeGame({ features: [answerer] })
    expect(itemBlock(g.k, g.state, { actor: 'pc', item: 'it_locked', use: 'sell' })).toBe('這件鎖在身上，不能賣。')
    expect(itemBlock(g.k, g.state, { actor: null, item: 'it_locked', use: 'give' })).toBe('這件鎖在身上，不能動。')
    expect(itemBlock(g.k, g.state, { actor: 'pc', item: 'it_locked', use: 'store' })).toBe('第二個回答')
    expect(itemBlock(g.k, g.state, { actor: 'pc', item: 'it_free', use: 'sell' })).toBeNull()
    expect(itemBlock(g.k, g.state, { actor: 'pc', item: 'it_free', uid: 'blank', use: 'craft' })).toBeNull()
    expect(ITEM_USES).toEqual(['sell', 'craft', 'dye', 'give', 'drop', 'store'])
  })

  it('沒有人聽：null；嚴格模式下處理函式改了狀態就丟錯', () => {
    const { game: g } = makeGame()
    expect(itemBlock(g.k, g.state, { actor: 'pc', item: 'it_x', use: 'drop' })).toBeNull()
    const sneaky: Feature = { id: 'toy_sneak', install: (k) => k.hooks.on('item.block', 'toy_sneak', ({ state }) => { state.flags.touched = true }) }
    const { game: s } = makeGame({ features: [sneaky] })
    s.k.strict = true
    expect(() => itemBlock(s.k, s.state, { actor: 'pc', item: 'it_x', use: 'dye' })).toThrow(/item\.block/)
  })
})

// ===================================================================================================================
// 第 5 項：條件的說明不露內部的鍵
// ===================================================================================================================

describe('第 5 項：flag、counter 的 text；沒寫時的說明句不出現 key', () => {
  const k = createKernel()
  const ctx = (flags: Record<string, unknown> = {}, counters: Record<string, number> = {}) => ({ state: makeState({ patch: { flags, counters } as never }), stats: k.stats, timeRules: k.timeRules })
  const explain = (cond: Rec, flags: Record<string, unknown> = {}, counters: Record<string, number> = {}) => k.conditions.explain(cond as never, ctx(flags, counters))

  it('寫了 text 就回它；沒寫時 flag 三種句子、counter 一種，都不含 key', () => {
    expect(explain({ kind: 'flag', key: 'story:fx_ok', text: '先把何伯的事辦完' })).toBe('先把何伯的事辦完')
    expect(explain({ kind: 'counter', key: 'story:truth', min: 3, text: '還要再查出一些真相' })).toBe('還要再查出一些真相')
    const lines = [
      explain({ kind: 'flag', key: 'story:fx_ok' }),
      explain({ kind: 'flag', key: 'story:fx_ok', eq: true }),
      explain({ kind: 'flag', key: 'story:fx_ok', eq: false }, { 'story:fx_ok': true }),
      explain({ kind: 'flag', key: 'story:stage', eq: 2 }, { 'story:stage': 1 }),
      explain({ kind: 'counter', key: 'story:truth', min: 4 }),
    ]
    expect(lines).toEqual(['還沒有發生過需要的那件事', '還沒有發生過需要的那件事', '已經發生的事讓這裡走不通', '還沒到需要的那一步', '需要的進度要在 4 以上'])
    for (const l of lines) expect(l).not.toMatch(/story|fx_ok|truth|stage/)
  })

  it('text 壞了照 validate 擋：空字串、只有空白、不是字串、超過 80 字；80 字剛好收', () => {
    const v = (cond: Rec) => k.conditions.validate(cond)
    expect(CONDITION_TEXT_MAX).toBe(80)
    for (const text of ['', '   ', 5, 'x'.repeat(81)]) {
      expect(v({ kind: 'flag', key: 'a', text }).join(''), String(text)).toMatch(/text 要是非空字串/)
      expect(v({ kind: 'counter', key: 'a', min: 1, text }).join(''), String(text)).toMatch(/text 要是非空字串/)
    }
    expect(v({ kind: 'flag', key: 'a', text: '字'.repeat(80) })).toEqual([])
    expect(v({ kind: 'counter', key: 'a', min: 1, text: '字'.repeat(80) })).toEqual([])
  })
})

// ===================================================================================================================
// 第 6 項：句子的接法
// ===================================================================================================================

describe('第 6 項：endSentence、joinSentences（B083：戰鬥結算不重複句號）', () => {
  it('已經收尾的原樣（。！？!?…」』）；沒有的補「。」；頭尾空白去掉；空字串原樣', () => {
    for (const s of ['野馬剩 18 點，重損。', '贏了！', '誰？', 'ok!', 'why?', '還有……', '她說「走吧。」', '『完！』']) expect(endSentence(s)).toBe(s)
    // 引號裡面沒有句末標點的補在引號外面（v0.1.7 重驗）
    for (const s of ['她說「走吧」', '『完』']) expect(endSentence(s)).toBe(`${s}。`)
    expect(endSentence('打完了')).toBe('打完了。')
    expect(endSentence('  打完了  ')).toBe('打完了。')
    expect(endSentence('')).toBe('')
    expect(endSentence('   ')).toBe('')
  })

  it('joinSentences：每一行收尾後直接相接；空的行略過；不會出現「。。」', () => {
    expect(joinSentences(['你們贏了', '野馬剩 18 點，重損。', '', '要害兩次！'])).toBe('你們贏了。野馬剩 18 點，重損。要害兩次！')
    expect(joinSentences([])).toBe('')
    // 每一行是有字的一句（不含句號），行尾帶或不帶「。」
    const line = fc.string({ minLength: 1, maxLength: 8 }).filter((s) => s.trim().length > 0 && !s.includes('。')).chain((s) => fc.constantFrom(s, `${s}。`))
    fc.assert(fc.property(fc.array(line, { maxLength: 6 }), (lines) => !joinSentences(lines).includes('。。')))
  })
})

// ===================================================================================================================
// 第 7 項：回灌的整數四捨五入
// ===================================================================================================================

describe('第 7 項：回灌＝吃下的量 × 整數百分比，.5 進位（B094；CORE_RULES 第 5 節）', () => {
  it('hullBacklashOf 對所有整數 % 10～75 × 吃下 1～120 都等於 floor((吃下 × % + 50) / 100)；剛好 .5 的往上', () => {
    let halves = 0
    for (let pct = 10; pct <= 75; pct++) {
      for (let soaked = 1; soaked <= 120; soaked++) {
        const want = Math.floor((soaked * pct + 50) / 100)
        expect(hullBacklashOf(soaked, pct / 100), `${pct}% × ${soaked}`).toBe(want)
        if ((soaked * pct) % 100 === 50) {
          halves++
          expect(want * 100 - soaked * pct).toBe(50)
        }
      }
    }
    expect(halves).toBeGreaterThan(0)
    expect(hullBacklashOf(0, 0.58)).toBe(0)
  })

  it('B094 的固定檔的每一組（58% × 25 → 15 之類）：整場打下去機師的感載照它加', () => {
    const fx = JSON.parse(readFileSync(new URL('../boundary/fixtures/B094-backlash-half-rounding.json', import.meta.url), 'utf8')) as { cases: Array<{ pct: number; soaked: number; want: number }> }
    for (const c of fx.cases) {
      expect(hullBacklashOf(c.soaked, c.pct / 100)).toBe(c.want)
      const a = arena(duel([one()], [foe('elite', { armor: 0, dmgMult: { hp: 1, load: 1 } })]))
      const t = a.foe(1)
      t.hull = { id: 'h', name: '機甲', hp: { now: 200, max: 200 }, armor: 0, backlash: c.pct / 100 } as never
      if (t.load) { t.load.max = 10_000; t.load.now = 0 }
      a.run().damage(t, c.soaked, 'physical')
      expect(t.load!.now, `${c.pct}% × ${c.soaked}`).toBe(c.want)
    }
  })
})

// ===================================================================================================================
// 第 8 項：hull.hit 帶 aimed
// ===================================================================================================================

describe('第 8 項：hull.hit 的 aimed（AttackOpts.aimed、武器的 aimed 特性、tags 含 aimed 三者任一）', () => {
  const setup = () => {
    const hits: Array<{ aimed?: boolean; keys: string[] }> = []
    const a = arena(duel([one()], [foe('elite', { armor: 0, evade: 0, dmgMult: { hp: 1, load: 1 } })]), [], (k) => {
      k.battle.on('hull.hit', 'test', (p) => { hits.push({ ...(p.aimed !== undefined ? { aimed: p.aimed } : {}), keys: Object.keys(p) }) })
    })
    const t = a.foe(1)
    t.hull = { id: 'h', name: '機甲', hp: { now: 5000, max: 5000 }, armor: 0, backlash: 0.1 } as never
    if (t.load) t.load.max = 10_000
    return { a, t, hits }
  }

  it('三種來源各帶 aimed: true；都沒有時 payload 裡沒有 aimed 這個鍵', () => {
    const { a, t, hits } = setup()
    const run = a.run()
    const me = a.ally(1)
    run.attack(me, t, { natural: 15, spend: 0, critMargin: 99 })
    run.attack(me, t, { natural: 15, spend: 0, critMargin: 99, aimed: true })
    run.attack(me, t, { natural: 15, spend: 0, critMargin: 99, tags: ['aimed'] })
    me.weapons[me.wield]!.traits.push('aimed')
    run.attack(me, t, { natural: 15, spend: 0, critMargin: 99 })
    expect(hits.map((h) => h.aimed)).toEqual([undefined, true, true, true])
    expect(hits[0]!.keys).not.toContain('aimed')
  })

  it('直接的 damage（沒有攻擊）：帶 aimed 的才有', () => {
    const { a, t, hits } = setup()
    a.run().damage(t, 5, 'physical')
    a.run().damage(t, 5, 'physical', a.ally(1), { aimed: true })
    expect(hits.map((h) => h.aimed)).toEqual([undefined, true])
  })
})

// ===================================================================================================================
// 第 9 項：BATTLE_EVENTS 的 deep 三個標籤
// ===================================================================================================================

describe('第 9 項：BATTLE_EVENTS 有 deep.call、deep.pollen、deep.tether；直播與場熱不因它們多算', () => {
  const beats = {
    call: { layer: 'meat', text: '聲音叫了她的名字。', tag: 'deep.call', data: { unit: 'a1' } },
    pollen: { layer: 'meat', text: '花粉落下。', tag: 'deep.pollen', data: { unit: 'a1', layers: 1 } },
    tether: { layer: 'meat', text: '繫線一拉。', tag: 'deep.tether', data: { unit: 'a1', to: 2 } },
  } as const
  const crit = { layer: 'meat', text: '要害！', tag: 'crit', data: { attacker: 'a1', target: 'f1' } } as const

  it('清單裡有三個，沒有重複', () => {
    for (const tag of ['deep.call', 'deep.pollen', 'deep.tether']) expect(BATTLE_EVENTS).toContain(tag)
    expect(new Set(BATTLE_EVENTS).size).toBe(BATTLE_EVENTS.length)
  })

  it('直播（features/live/events）：一拍 deep.* 不產生亮點；夾在別的事件之間也不改結果', () => {
    const { game } = makeBattleGame()
    const plain = eventsOf(game.state, { action: 'battle.step', timeline: [crit] })
    for (const b of Object.values(beats)) {
      expect(eventsOf(game.state, { action: 'battle.step', timeline: [b] }), b.tag).toEqual([])
      expect(eventsOf(game.state, { action: 'battle.step', timeline: [b, crit, b] }), b.tag).toEqual(plain)
    }
  })

  it('簾後館的場熱（features/curtain/heat）：一拍 deep.* 不算亮點、不改場熱', () => {
    const { game } = makeBattleGame()
    const battle = game.state.battle!
    battle.steps = ['r1']
    const ally = { ...battle, units: { ...battle.units, a1: { ...battle.units.a1!, side: 'ally' as const } } }
    const step = (timeline: ReportDraft['timeline']) => [{ id: 'r1', timeline }]
    const withCrit = highlightsOf(step([crit]), ally)
    for (const b of Object.values(beats)) {
      expect(highlightsOf(step([b]), battle), b.tag).toEqual({ crits: 0, overloads: 0, doubles: 0, total: 0 })
      expect(highlightHeat(DEFAULT_CURTAIN_RULES, highlightsOf(step([b]), battle)), b.tag).toBe(0)
      expect(highlightsOf(step([b, crit, b]), ally), b.tag).toEqual(withCrit)
    }
  })
})

// ===================================================================================================================
// 第 10 項：MarkerDef.rogue_door
// ===================================================================================================================

describe('第 10 項：格子標記的 rogue_door（群落居民的門：流竄 AI 的 id）', () => {
  const sheet = (door?: unknown) => ({
    id: 's1', name: '群落', size: [5, 3] as [number, number], layout: ['#####', 'E.D..', '#####'],
    cells: [{ id: 'E1', at: [0, 1] as [number, number], mark: 'E', name: '入口' }, { id: 'D1', at: [2, 1] as [number, number], mark: 'D', name: '居民的門', ...(door !== undefined ? { rogue_door: door } : {}) }],
  })
  it('寫了要是非空字串；沒寫照舊', () => {
    expect(sheetProblems(sheet() as never, [], { minSpots: 0 })).toEqual([])
    expect(sheetProblems(sheet('ra_mirror') as never, [], { minSpots: 0 })).toEqual([])
    for (const bad of ['', '  ', 5, null]) expect(sheetProblems(sheet(bad) as never, [], { minSpots: 0 }).join('\n'), String(bad)).toMatch(/D1）的 rogue_door 要是流竄 AI 的 id/)
  })
})

// ===================================================================================================================
// 第 11 項：Game.battleView
// ===================================================================================================================

describe('第 11 項：Game.battleView（唯讀的戰鬥視圖；mechView 收的就是它）', () => {
  it('沒有在打是 null；打的時候 mechView 叫得動，呼叫前後狀態逐位元組相同；每次是新的一份', () => {
    const { game: g, setup } = M6_SETUPS.mech_duel({ seed: 1 })
    expect(g.battleView()).toBeNull()
    g.startBattle(setup)
    const before = JSON.stringify(g.state)
    const view = g.battleView()!
    expect(view).not.toBeNull()
    const units = Object.keys(g.state.battle!.units)
    const views = units.map((id) => mechView(view, id))
    expect(views.some((v) => v !== null)).toBe(true)
    expect(mechView(view, 'nobody')).toBeNull()
    expect(JSON.stringify(g.state)).toBe(before)
    expect(g.battleView()).not.toBe(view)
    expect(view.battle).not.toBe(g.state.battle)
  })
})

// ===================================================================================================================
// 第 12 項：給 AI 的人物描述（report.people）
// ===================================================================================================================

describe('第 12 項：寫正文的請求帶人物（report.people 只有 id、名字、關係；主角與夥伴的外觀在 pc 描述；篩選關掉或不是成人路由時沒有私處）', () => {
  const STUBS: Feature = { id: 'test_stubs', install: (k) => { for (const kind of ['district', 'block', 'path']) if (!k.content.hasKind(kind)) k.content.defineKind({ kind, owner: 'test', validate: () => [] }) } }
  const HERE = { district: 'd_hive', block: 'b_market' }
  const content = {
    attribute: ['body', 'reflex', 'tech', 'intellect', 'resolve', 'charm'].map((id) => ({ id, name: id, desc: `${id}。` })),
    skill: [{ id: 'negotiate', name: 'negotiate', attr: 'charm', desc: 'negotiate。' }],
    district: [{ id: 'd_hive', name: '蜂巢', grade: 1 }],
    block: [{ id: 'b_market', district: 'd_hive', name: '市場', facilities: {} }],
    npc: [{
      id: 'npc_ann', name: '安', kind: 'citizen', age: 30, guard: 12, wealth: 1, gender: 'female', home: HERE, haunts: [HERE],
      appearance: '她留著灰藍的短髮。', outfit: '她穿著一件舊工裝。', personality: '她話少，記仇。',
    }],
  }
  const LOOK = { hair: '黑色短髮', body: { bust_size: '中' }, private: { text: '私處的補充 PRIV' } }
  const make = (contentOff: string[] = []) => {
    const { game, fake } = makeGame({
      features: [STUBS, npcsFeature], content: [{ id: 'people_test', content: content as unknown as ContentPack['content'] }], seed: 7, fake: true,
      actors: [makeActor({ id: 'cp_mio', name: '澪', role: 'companion', gender: 'female', ext: { profile: { look: LOOK } } })],
      pc: { ext: { profile: { look: LOOK } } } as never,
      patch: { time: { day: 3, hour: 10, minute: 0 }, rules: { ...DEFAULT_RULES, contentOff } },
    })
    game.commit(draft([{ op: 'location', to: HERE }], 'test.go'))
    game.commit(meetNpc(game.k, game.state, 'npc_ann'))
    game.commit(draft([{ op: 'npcs.rel', npc: 'npc_ann', tag: 'friend' } as never], 'test.rel'))
    return { game, fake: fake! }
  }
  const scene = (adult: boolean): ReportDraft => ({
    kind: 'action', action: 'test.scene', actor: 'npc_ann', location: HERE, party: [{ id: 'cp_mio', name: '澪' }, { id: 'npc_ann', name: '安' }] as never, timeline: [{ layer: 'meat', text: '她們聊了一陣。' }],
    changes: [], outcome: { result: 'ok', summary: '聊天。' }, ...(adult ? { adult: true } : {}),
  } as ReportDraft)
  const peopleIn = (fake: { requestsFor(t: string): unknown[] }): Rec[] => {
    const req = fake.requestsFor('narrate').at(-1)!
    return (requestReport<{ people?: Rec[] }>(req as never).people ?? [])
  }

  // M7-context-core 第 8 項：描述與數字分開。report.people 只留 id、名字、關係；主角與夥伴的外觀改由外殼內建的 pc 描述（場景層）送，
  // NPC 的三段描述由 npcs 的描述（M7-context-features）送。外觀的規則（私處只在成人路由而且篩選開著）照舊，改在 pc 描述上驗。
  const lookOf = (game: ReturnType<typeof make>['game'], id: string, adult: boolean): string | undefined => {
    const t = game.k.prompts.desc.get('pc')!.read(game.state, id, { task: 'narrate', target: adult ? 'adult' : 'general', adult })
    return t?.fields.find(([f]) => f === 'look')?.[1] as string | undefined
  }

  it('成人路由、篩選開著：pc 描述的主角與夥伴外觀含私處；report.people 每人一筆，只有 id、名字、關係', async () => {
    const { game, fake } = make()
    expect(game.state.actors.npc_ann).toBeDefined()
    expect((await game.commitNarrated(scene(true), { mode: 'new' })).status).toBe('applied')
    const people = peopleIn(fake)
    expect(people.map((p) => p.id)).toEqual(['pc', 'npc_ann', 'cp_mio'])
    for (const p of people) for (const key of Object.keys(p)) expect(['id', 'name', 'rel']).toContain(key)
    expect(people.find((p) => p.id === 'npc_ann')).toEqual({ id: 'npc_ann', name: '安', rel: '朋友' })
    expect(lookOf(game, 'pc', true)).toBe(adultLookText(LOOK, 'female'))
    expect(lookOf(game, 'pc', true)).toContain('PRIV')
    expect(lookOf(game, 'cp_mio', true)).toContain('PRIV')
    // NPC 不歸 pc 描述管
    expect(game.k.prompts.desc.get('pc')!.read(game.state, 'npc_ann', { task: 'narrate', target: 'adult', adult: true })).toBeNull()
  })

  it('不是成人路由，或篩選關掉「身體的私密描寫」：pc 描述的外觀用不含私處的 bodyText；report.people 沒有外觀', async () => {
    const plain = make()
    await plain.game.commitNarrated(scene(false), { mode: 'new' })
    const off = make(['intimate_body'])
    await off.game.commitNarrated(scene(true), { mode: 'new' })
    expect(lookOf(plain.game, 'pc', false)).toBe(bodyText(LOOK))
    expect(lookOf(off.game, 'pc', true)).toBe(bodyText(LOOK))
    for (const people of [peopleIn(plain.fake), peopleIn(off.fake)]) for (const p of people) expect(JSON.stringify(p)).not.toContain('PRIV')
  })

  it('peopleFor：重複的 id 只列一次、不在狀態裡的略過、沒有描述的人也列（只要名字）；profileFor 的長度照上限截；純讀', () => {
    const { game } = make()
    const before = JSON.stringify(game.state)
    expect(peopleFor(game.k, game.state, ['npc_ann', 'npc_ann', 'ghost']).map((p) => p.id)).toEqual(['npc_ann'])
    const bare = makeGame({ actors: [makeActor({ id: 'cp_bare', name: '空', role: 'companion' })] }).game
    expect(peopleFor(bare.k, bare.state, ['pc', 'cp_bare']).map((p) => p.id)).toEqual(['pc', 'cp_bare'])
    expect(JSON.stringify(game.state)).toBe(before)
    // 長度照上限截（在一份複製的狀態上把描述寫長）
    const long = clone(game.state)
    openExt(long, 'npcs')
    ;(long.ext.npcs as Rec).desc = { npc_ann: { appearance: { base: '長'.repeat(PERSON_DESC_MAX + 50) } } }
    expect(Array.from(profileFor(game.k, long, 'npc_ann').desc!.appearance!).length).toBe(PERSON_DESC_MAX)
    expect(PERSON_LOOK_MAX).toBe(600)
  })
})

// ===================================================================================================================
// testkit：worldFor 認「種類：」開頭的問題句（只有一筆的規則表）
// ===================================================================================================================

describe('testkit：worldFor 的過濾認「種類/id：」與只有一筆的規則表寫的「種類：」', () => {
  /** 一個玩具功能：規則表 toy_rule（可以被取代），ready 時 item 是 missing 就丟「toy_rule：…」（evergleam_rule 的寫法）。 */
  const owner = (line: (id: string) => string): Feature => ({
    id: 'toy_rules',
    install: (k) => k.content.defineKind({ kind: 'toy_rule', owner: 'toy_rules', overridable: true, validate: () => [] }),
    ready: (k) => {
      const bad = k.content.list<{ id: string; item?: string }>('toy_rule').filter((e) => e.item === 'missing')
      if (bad.length) throw new ContentError(bad.map((e) => line(e.id)))
    },
  })

  it('只有一筆的規則表：「toy_rule：…」與「toy_rule/default：…」都濾掉那一筆', () => {
    for (const line of [() => 'toy_rule：sediment[0] 的物品 missing 不在內容裡', (id: string) => `toy_rule/${id}：sediment[0] 的物品 missing 不在內容裡`]) {
      const r = worldFor([owner(line)], { id: 'p', content: { toy_rule: [{ id: 'default', item: 'missing' }] } as never })
      expect(r.droppedEntries).toEqual(['toy_rule/default'])
      expect(r.pack.content.toy_rule).toEqual([])
    }
  })

  it('兩筆的規則表寫「toy_rule：」指不到是哪一筆：照丟（是真的錯）', () => {
    expect(() => worldFor([owner(() => 'toy_rule：壞了')], { id: 'p', content: { toy_rule: [{ id: 'default', item: 'missing' }, { id: 'b', item: 'ok' }] } as never })).toThrow(ContentError)
  })
})

// ===================================================================================================================
// 甲二：嚴格模式的只讀守門比 JSON（M2-ext-corrupt 白箱：存檔裡本來就有 NaN 時不誤判）
// ===================================================================================================================

describe('甲二：readGuard（嚴格模式的只讀守門比存檔的 JSON；本來就壞的 NaN 不算被改）', () => {
  it('沒改是空的；本來就是 NaN、Infinity 的值原封不動不算改；鍵的順序不算；真的改了列出路徑（NaN 改成數字也算）', () => {
    const v: Rec = { a: { n: NaN, m: Infinity }, b: [1, 2], c: { x: 1, y: 2 } }
    expect(readGuard(v)()).toEqual([])
    const reorder = readGuard(v)
    v.c = { y: 2, x: 1 }
    expect(reorder()).toEqual([])
    const changed = readGuard(v)
    v.a.n = 5
    v.b.push(3)
    expect(changed().sort()).toEqual(['a.n', 'b.2'])
    // 對照：clone 之後 deepEqual 會把本來的 NaN 看成 null（這就是改之前的誤判）
    const bad = { n: NaN }
    expect(clone(bad)).toEqual({ n: null })
  })

  it('item.block 只讀的回答者遇到狀態裡本來就有的 NaN 不丟錯；改了狀態照舊丟錯並帶路徑', () => {
    const reader: Feature = { id: 'toy_read', install: (k) => k.hooks.on('item.block', 'toy_read', ({ state }) => (Number.isNaN((state.ext.toy as Rec | undefined)?.n) ? '壞了' : undefined)) }
    const { game: g } = makeGame({ features: [reader] })
    g.k.strict = true
    g.state.ext.toy = { n: NaN }
    expect(itemBlock(g.k, g.state, { actor: 'pc', item: 'it_x', use: 'sell' })).toBe('壞了')
    const writer: Feature = { id: 'toy_write', install: (k) => k.hooks.on('item.block', 'toy_write', ({ state }) => { (state.ext.toy as Rec).n = 1 }) }
    const { game: s } = makeGame({ features: [writer] })
    s.k.strict = true
    s.state.ext.toy = { n: NaN }
    expect(() => itemBlock(s.k, s.state, { actor: 'pc', item: 'it_x', use: 'sell' })).toThrow(/item\.block.*ext\.toy\.n/)
  })
})
