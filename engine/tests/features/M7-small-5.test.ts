// dev/work/M7-small-5.md 的驗收（不變式 2627 起；dev/adr/0060）。
// 規格：dev/work/DOC-EV8.md Q5、Q18 與總指揮審定；dev/work/M7-tuning-engine.md TE-5 與總指揮審定；dev/work/IMP-26B.md 問題 2（start_commission 的 on_done）；
//       dev/work/UI-TUNING-1.md Q1、Q2；EVENTS 第 5 節；DATA 第 4、5 節。
// 跑法：npx vitest run tests/features/M7-small-5.test.ts

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Game, GameState, Kernel, Launch, Origin, Report, ReportDraft } from '../../src'
import { SINK_FLOOR_STAT, SINK_WEEKLY_STAT, attachActivityEnd, effectCtx, endActivity, isRecord, openExt, thenOf, toMinutes } from '../../src'
import { applyGate } from '../../src/shell/ai/eventGate'
import { characterFeature } from '../../src/features/character'
import { deckFeature } from '../../src/features/deck'
import { CLIENT_UPSET_PART, accept, fixerFeature, go, jobOf, readFixer } from '../../src/features/fixer'
import type { Offer } from '../../src/features/fixer'
import { lewdFeature } from '../../src/features/lewd'
import { TUNING_NO_TARGET_TEXT, installBlock, installDraft, removeDraft, tuningFeature, tuningList, tuningWeeklyGain } from '../../src/features/tuning'
import { arrive, worldFeature } from '../../src/features/world'
import { chooseOption, eventBodyProblems, openEventOf } from '../../src/features/director'
import type { EventBodyFields } from '../../src/features/director'
import { acceptDefeat, defeatOf, defeatView } from '../../src/features/defeat'
import { sceneRawOf, sceneSkip } from '../../src/features/scene'
import { BATTLE_SETUPS, CITY_PC, TEST_COMBAT, makeGame, makeWorldGame, observed, playOut, sceneCast } from '../../src/testkit'

type Rec = Record<string, any>

const opt = (id: string, text: string, any: Rec[] = [], more: Rec = {}): Rec => ({ id, text, outcomes: { any }, ...more })
const ev = (id: string, body: Rec): Rec => ({ id, name: id, scope: 'street', triggers: ['walk'], ...body })
const SCENE = { when: 'always', gate: 'fixed', nature: 'mutual', role: 'none', circles: [['$pc', '$a']] }
const chain = (event: string): Rec => ({ kind: 'chain', event })
const flag = (key: string, value: unknown = true): Rec => ({ kind: 'flag', key, value })
const beats = (rs: Report[], tag: string) => rs.flatMap((r) => r.timeline).filter((b) => b.tag === tag) as Array<{ text: string; data: Rec }>

// =================================================================================================================================
// Q5：場景做完再接續（一般的事件）
// =================================================================================================================================

const EVENTS: Rec[] = [
  ev('ev_s5_one', {
    requires: { kind: 'flag', key: 's5_never' },
    cast: [{ role: 'a', npc: 'npc_tw_ann' }],
    text: '第一件，$a 在。',
    options: [
      opt('both', '先做，再走。', [flag('s5_went'), chain('ev_s5_next')], { adult_scene: SCENE }),
      opt('gated', '先做，再看。', [chain('ev_s5_gated')], { adult_scene: SCENE }),
      opt('maybe', '看擲骰。', [], { check: ['composure', 40], outcomes: { success: [chain('ev_s5_next')], fail: [chain('ev_s5_next')] }, adult_scene: { ...SCENE, when: 'success' } }),
      opt('plain', '只接續。', [chain('ev_s5_next')]),
    ],
  }),
  ev('ev_s5_next', { chain_only: true, text: '第二件，$a 還在。', options: [opt('o1', '好。', [flag('s5_next_done')])] }),
  ev('ev_s5_gated', { chain_only: true, requires: { kind: 'flag', key: 's5_gate', text: '要先有那件事' }, text: '有旗標才有的第二件。', options: [opt('o1', '好。')] }),
]

const PACK = (events: Rec[] = EVENTS): ContentPack => ({
  id: 'small5',
  content: {
    npc: [{ id: 'npc_tw_ann', name: 'ann', kind: 'citizen', gender: 'female', age: 26 }],
    event: events,
  } as unknown as ContentPack['content'],
})

const full = (events?: Rec[], seed = 11) => makeWorldGame({ content: [PACK(events)], seed, actors: sceneCast('ann'), pc: CITY_PC }).game
type G = ReturnType<typeof full>
const launch = (g: G, event: string) => g.launch('event', { event }, { by: 'test', ref: 'x' })
const pick = (g: G, id: string): Report[] => g.commit(chooseOption(g.k, g.state, id))
const skipScene = (g: G): Report[] => g.commit(sceneSkip(g.k, g.state))

describe('不變式 2627：核心的 origin.then：活動結束時接著開（有 rewind 時不接）', () => {
  it('endActivity 把 origin.then 接在處理函式回傳的 launch 後面；thenOf 只收格式對的', () => {
    const g = full()
    const then = [{ kind: 'event', setup: { event: 'ev_s5_next' } }, { kind: '' }, 'x'] as unknown as Origin['then']
    const merged = endActivity(g.k, { state: g.state, kind: 'scene', id: 's1', origin: { by: 'test', then }, outcome: 'done', result: {} })
    expect(merged.launch).toEqual([{ kind: 'event', setup: { event: 'ev_s5_next' } }])
    expect(thenOf({ by: 'x' })).toEqual([])
    expect(thenOf({ by: 'x', then: 'bad' } as never)).toEqual([])
  })

  it('有處理函式回傳 rewind 時不接（launch 與 rewind 不能同時帶）', () => {
    const rewinder: Feature = { id: 'rewinder', install: (k) => void k.hooks.on('activity.end', 'rewinder', () => ({ rewind: { kind: 'battle', summary: '回去。' } })) }
    const { game } = makeGame({ features: [rewinder] })
    const merged = endActivity(game.k, { state: game.state, kind: 'scene', id: 's1', origin: { by: 'test', then: [{ kind: 'event', setup: {} }] }, outcome: 'done', result: {} })
    expect(merged.rewind).toBeTruthy()
    expect(merged.launch).toEqual([])
  })

  it('戰鬥不收 origin.then（開戰的 origin 併進 setup，結束時帶不回來）', () => {
    const { game } = makeGame({ features: [TEST_COMBAT] })
    expect(() => game.launch('battle', BATTLE_SETUPS.encounter(), { by: 'test', then: [{ kind: 'event', setup: {} }] })).toThrow(/戰鬥不收 origin\.then/)
  })
})

describe('不變式 2628：同一個選項可以有 chain 與 adult_scene：先演場景，場景結束才開下一件', () => {
  it('格式：chain ＋ adult_scene 收；fight、start ＋ adult_scene 照舊擋（訊息說 chain 可以）', () => {
    const g = full()
    const body = (any: Rec[]) => ({ ...ev('x', {}), text: '甲。', options: [opt('o1', '好。', any, { adult_scene: SCENE })] }) as unknown as EventBodyFields
    expect(eventBodyProblems(g.k, body([chain('ev_s5_next')]), 'ready')).toEqual([])
    const fight = eventBodyProblems(g.k, body([{ kind: 'fight', foes: [{ from: 'unit', unit: {} }] }]), 'load')
    expect(fight.join()).toMatch(/與 adult_scene 不能放在同一個選項.*chain 可以/)
  })

  it('選了：事件收尾、只開場景；chain 放在場景的 origin.then（場景還在，下一件還沒開）', () => {
    const g = full()
    launch(g, 'ev_s5_one')
    const a = openEventOf(g.state)!.cast.a!
    const rs = pick(g, 'both')
    expect(rs.map((r) => r.action)).toEqual(['event.close', 'scene.start'])
    expect(g.state.flags.s5_went).toBe(true)
    expect(openEventOf(g.state)).toBeNull()
    const origin = sceneRawOf(g.state)!.origin
    expect(origin).toMatchObject({ by: 'director', ext: { event: 'ev_s5_one' } })
    expect(thenOf(origin)).toEqual([expect.objectContaining({ kind: 'event', setup: expect.objectContaining({ event: 'ev_s5_next', chained: true, cast: { a } }) })])
  })

  it('場景結束（scene.end）之後同一步開下一件；同名的登場角色沿用', () => {
    const g = full()
    launch(g, 'ev_s5_one')
    const a = openEventOf(g.state)!.cast.a!
    pick(g, 'both')
    const rs = skipScene(g)
    expect(rs.map((r) => r.action)).toEqual(['scene.end', 'event.open'])
    expect(sceneRawOf(g.state)).toBeNull()
    expect(openEventOf(g.state)).toMatchObject({ event: 'ev_s5_next', chained: true, cast: { a } })
    expect(openEventOf(g.state)!.origin).toMatchObject({ by: 'director', ext: { event: 'ev_s5_one', chain: true } })
    pick(g, 'o1')
    expect(g.state.flags.s5_next_done).toBe(true)
  })

  it('場景沒開（when 對不上）：chain 照常馬上開', () => {
    const g = full()
    launch(g, 'ev_s5_one')
    const rs = pick(g, 'maybe')
    expect(rs.map((r) => r.action)).toEqual(['event.close', 'event.open'])
    expect(openEventOf(g.state)!.event).toBe('ev_s5_next')
  })

  it('AI 判斷不進場景（adult_scene.gate: ai）：origin.then 的那一件改成馬上開；進的話跟著場景（origin 原樣）', () => {
    const g = full()
    const then = [{ kind: 'event', setup: { event: 'ev_s5_next', chained: true } }]
    const scene = { kind: 'scene', setup: { gate: 'ai', with: ['npc_tw_ann'], nature: 'mutual' }, origin: { by: 'director', then } } as unknown as Launch
    const draft = { kind: 'event', action: 'event.close', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'success', summary: '一句。' }, launch: [scene] } as ReportDraft
    expect(applyGate(g.k, g.state, draft, { enter: false, reason: '不適合。' }).launch).toEqual(then)
    const kept = applyGate(g.k, g.state, draft, { enter: true, nature: 'mutual', reason: '好。' }).launch!
    expect(kept).toHaveLength(1)
    expect(thenOf(kept[0]!.origin)).toEqual(then)
  })

  it('沒有 adult_scene 的 chain 照舊馬上開（不變）', () => {
    const g = full()
    launch(g, 'ev_s5_one')
    expect(pick(g, 'plain').map((r) => r.action)).toEqual(['event.close', 'event.open'])
  })
})

describe('不變式 2629：場景做完才接續的那一件，條件在場景結束的那一刻驗（BP13）', () => {
  it('那一刻 requires 不成立：不開，一份 event.chain_skip（data 帶前一件、chain、原因）；結束場景那一步照樣成立', () => {
    const g = full()
    launch(g, 'ev_s5_one')
    pick(g, 'gated')
    const rs = skipScene(g)
    expect(rs.map((r) => r.action)).toEqual(['scene.end', 'event.chain_skip'])
    const skip = beats(rs, 'event.chain_skip')
    expect(skip).toHaveLength(1)
    expect(skip[0]!.data).toEqual({ event: 'ev_s5_one', chain: 'ev_s5_gated', reason: '要先有那件事' })
    expect(skip[0]!.text).toBe('（ev_s5_gated沒有發生：要先有那件事）')
    expect(openEventOf(g.state)).toBeNull()
    expect(sceneRawOf(g.state)).toBeNull()
  })

  it('選的時候不成立、場景進行中才成立：照場景結束那一刻的狀態，開得了', () => {
    const g = full()
    launch(g, 'ev_s5_one')
    pick(g, 'gated')
    ;(g.state.flags as Rec).s5_gate = true // 場景進行中別的提交都擋；測試直接改狀態，當作場景裡發生的事
    const rs = skipScene(g)
    expect(rs.map((r) => r.action)).toEqual(['scene.end', 'event.open'])
    expect(openEventOf(g.state)!.event).toBe('ev_s5_gated')
  })

  it('下一件被內容篩選關掉：不開、寫原因', () => {
    const events = EVENTS.map((e) => (e.id === 'ev_s5_next' ? { ...e, tags: ['ntr'] } : e))
    const g = full(events)
    g.state.rules.contentOff = [...g.state.rules.contentOff, 'ntr']
    launch(g, 'ev_s5_one')
    pick(g, 'both')
    const rs = skipScene(g)
    expect(rs.map((r) => r.action)).toEqual(['scene.end', 'event.chain_skip'])
    expect(beats(rs, 'event.chain_skip')[0]!.data).toMatchObject({ chain: 'ev_s5_next' })
  })
})

describe('不變式 2630：場景進行中存檔、讀檔，chain 照樣接得上；臨時的登場角色留到下一件', () => {
  it('讀檔之後場景的 origin.then 還在，結束場景照樣開下一件', () => {
    const g = full()
    launch(g, 'ev_s5_one')
    pick(g, 'both')
    const saved = g.save('manual', '1')
    const g2 = full()
    expect(g2.load(saved)).toBeNull()
    expect(thenOf(sceneRawOf(g2.state)!.origin)).toHaveLength(1)
    const rs = skipScene(g2)
    expect(rs.map((r) => r.action)).toEqual(['scene.end', 'event.open'])
    expect(openEventOf(g2.state)!.event).toBe('ev_s5_next')
  })

  it('臨時的登場角色（gen）：場景結束不清（還有下一件），下一件沿用同一個人；下一件做完才清', () => {
    const events = EVENTS.map((e) => (e.id === 'ev_s5_one' ? { ...e, cast: [{ role: 'a', gen: { gender: 'female' } }] } : e))
    const g = full(events)
    launch(g, 'ev_s5_one')
    const a = openEventOf(g.state)!.cast.a!
    expect(g.state.actors[a]!.ext.event_temp).toBe(true)
    pick(g, 'both')
    skipScene(g)
    expect(g.state.actors[a]).toBeDefined()
    expect(openEventOf(g.state)!.cast.a).toBe(a)
    pick(g, 'o1')
    expect(g.state.actors[a]).toBeUndefined()
  })
})

// =================================================================================================================================
// Q5：戰敗事件也一樣；戰敗事件 chain 到另一件戰敗事件
// =================================================================================================================================

const df = (id: string, o: Rec = {}): Rec => ({ id, name: id, kind: 'generic', factions: [], fails_commission: true, versions: { default: { text: `${id}：開頭。`, stages: [{ options: [opt('o1', '繼續。')] }] } }, ...o })
const one = (...options: Rec[]): Rec => ({ default: { text: '你醒來的時候人在別的地方。', stages: [{ options }] } })

const DEFEAT_PACK = (events: Rec[], more: Rec[] = []): ContentPack => ({
  id: 'small5_defeat',
  content: {
    npc: [{ id: 'npc_tw_ann', name: 'ann', kind: 'citizen', gender: 'female', age: 26 }],
    event: [ev('ev_s5_after', { chain_only: true, text: '後續。', options: [opt('f1', '好。', [flag('s5_after')], { flags: ['no_fail'] })] }), ...more],
    defeat_event: events,
  } as unknown as ContentPack['content'],
})

async function lost(events: Rec[]) {
  const { game } = makeWorldGame({
    content: [DEFEAT_PACK(events)], seed: 2, actors: sceneCast('ann'), pc: { ...CITY_PC, gender: 'female' },
    patch: { money: { cred: 0, cash: 2000 }, time: { day: 3, hour: 10, minute: 0 } },
  })
  game.startBattle({ ...BATTLE_SETUPS.hopeless(), origin: { escapable: false, faction: 'f_corp' } })
  playOut(game)
  const { violations } = await observed(game, () => game.finishBattle())
  expect(violations).toEqual([])
  return game
}

const HANDED = (chainTo: string) => df('df_s5_handed', {
  factions: ['f_corp'], cast: [{ role: 'a', npc: 'npc_tw_ann' }],
  versions: one(
    opt('check', '讓她們檢查，之後交貨。', [flag('s5_checked'), chain(chainTo)], { adult_scene: SCENE }),
    opt('ask', '問雇主是誰。', [chain(chainTo)]),
  ),
})
const PRIVATE = df('df_s5_private', { factions: [], cast: [{ role: 'a', npc: 'npc_tw_ann' }], versions: one(opt('p1', '照辦。', [flag('s5_private')], { flags: ['no_fail'] })) })

describe('不變式 2631：戰敗事件 chain 到另一件戰敗事件（director.chain_target）；做完場景再交人也一樣', () => {
  it('chain 指到戰敗事件：同一次戰敗裡接著演那一件（以前開第一件就失敗、整件只列結果）', async () => {
    const g = await lost([HANDED('df_s5_private'), PRIVATE])
    expect(openEventOf(g.state)!.event).toBe('df_s5_handed')
    const rs = pick(g, 'ask')
    expect(rs.map((r) => r.action)).toEqual(['event.close', 'event.open'])
    expect(openEventOf(g.state)).toMatchObject({ event: 'df_s5_private', chained: true, origin: { by: 'director', ext: { caller: 'defeat', chain: true } } })
    expect(openEventOf(g.state)!.inline).toBeDefined()
    pick(g, 'p1')
    expect(g.state.flags.s5_private).toBe(true)
    expect(defeatOf(g.state)).toMatchObject({ stage: 'played', fails_commission: false, played: { option: 'ask', chained: 'p1' } })
    g.commit(acceptDefeat(g.k, g.state))
    expect(defeatOf(g.state)).toBeNull()
  })

  it('做完場景再交人：場景結束才開那一件；中間不能接受；做完之後照常三選一', async () => {
    const g = await lost([HANDED('df_s5_private'), PRIVATE])
    const rs = pick(g, 'check')
    expect(rs.map((r) => r.action)).toEqual(['event.close', 'scene.start'])
    expect(defeatView(g.k, g.state)).toMatchObject({ inner: { kind: 'scene' } })
    expect(() => acceptDefeat(g.k, g.state)).toThrow()
    const end = skipScene(g)
    expect(end.map((r) => r.action)).toEqual(['scene.end', 'event.open'])
    expect(openEventOf(g.state)!.event).toBe('df_s5_private')
    pick(g, 'p1')
    expect(defeatOf(g.state)).toMatchObject({ stage: 'played', played: { option: 'check', chained: 'p1' } })
    g.commit(acceptDefeat(g.k, g.state))
    expect(defeatOf(g.state)).toBeNull()
  })

  it('戰敗事件 chain 到一般事件照舊（ev_s5_after），也能做完場景再接續', async () => {
    const g = await lost([HANDED('ev_s5_after')])
    pick(g, 'check')
    skipScene(g)
    expect(openEventOf(g.state)!.event).toBe('ev_s5_after')
    pick(g, 'f1')
    expect(defeatOf(g.state)).toMatchObject({ played: { chained: 'f1' }, fails_commission: false })
  })

  it('載入檢查：戰敗事件的 chain 指到查不到的、或指到自己也有 chain 的戰敗事件，擋下', () => {
    const load = (events: Rec[]) => () => makeWorldGame({ content: [DEFEAT_PACK(events)], actors: sceneCast('ann') })
    expect(load([HANDED('df_nowhere')])).toThrow(/chain 指到的 df_nowhere 查不到/)
    const twice = df('df_s5_twice', { versions: one(opt('t1', '再連。', [chain('df_s5_private')])) })
    expect(load([HANDED('df_s5_twice'), twice, PRIVATE])).toThrow(/自己也有 chain：只能連一層/)
    expect(load([HANDED('df_s5_private'), PRIVATE])).not.toThrow()
  })

  it('沒有等待中的戰敗：chain 到戰敗事件查不到（一般事件不能把人帶進戰敗事件）', () => {
    const toDf = ev('ev_s5_to_df', { requires: { kind: 'flag', key: 's5_never' }, text: '甲。', options: [opt('o1', '好。', [chain('df_s5_private')])] })
    expect(() => makeWorldGame({ content: [DEFEAT_PACK([PRIVATE], [toDf])], actors: sceneCast('ann') })).toThrow(/ev_s5_to_df：chain 指到的事件 df_s5_private 查不到/)
  })
})

export type { GameState }

// =================================================================================================================================
// Q18：flag { key, value: false } 是「寫成 false」，不是清掉；清掉寫 value: null
// =================================================================================================================================

describe('不變式 2632：旗標寫 false 是存一個 false（條件不寫 eq 時當沒有）；寫 null 才是清掉', () => {
  const sys = (changes: Rec[]): Rec => ({ kind: 'system', action: 'test.flag', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })
  const fx = (g: G, effects: Rec[]) => {
    const res = g.k.effects.resolve(effects, effectCtx(g.k, g.state, { source: 'builtin' }))
    expect(res.errors).toEqual([])
    g.commit(sys(res.changes) as never)
  }
  const test = (g: G, c: Rec) => g.k.conditions.test(c as never, { state: g.state, stats: g.k.stats, timeRules: g.k.timeRules })

  it('value: false：鍵還在、值是 false；flag（沒寫 eq）不成立、not flag 成立、flag eq: false 成立', () => {
    const g = full()
    fx(g, [flag('s5_q18', true)])
    fx(g, [flag('s5_q18', false)])
    expect(Object.hasOwn(g.state.flags, 's5_q18')).toBe(true)
    expect(g.state.flags.s5_q18).toBe(false)
    expect(test(g, { kind: 'flag', key: 's5_q18' })).toBe(false)
    expect(test(g, { kind: 'not', of: { kind: 'flag', key: 's5_q18' } })).toBe(true)
    expect(test(g, { kind: 'flag', key: 's5_q18', eq: false })).toBe(true)
  })

  it('value: null：鍵拿掉；flag eq: false 從此不成立（「沒設過」和「設成 false」只有 eq: false 分得出來）', () => {
    const g = full()
    fx(g, [flag('s5_q18', false)])
    fx(g, [flag('s5_q18', null)])
    expect(Object.hasOwn(g.state.flags, 's5_q18')).toBe(false)
    expect(test(g, { kind: 'flag', key: 's5_q18' })).toBe(false)
    expect(test(g, { kind: 'not', of: { kind: 'flag', key: 's5_q18' } })).toBe(true)
    expect(test(g, { kind: 'flag', key: 's5_q18', eq: false })).toBe(false)
  })
})

// =================================================================================================================================
// TE-5 前兩項：原型的「裝著時沉溺的下限 +2」、渴求・Endless 的「沉溺每週 +2」
// =================================================================================================================================

const TMAP = {
  id: 'm_s5street', kind: 'street', size: [6, 3],
  sheets: [{
    id: 'street', name: '街', size: [6, 3], layout: ['#F.F.#', 'E.12.E', '######'],
    cells: [{ id: 'F1', at: [1, 0], mark: 'F', name: '一號' }, { id: 'F2', at: [3, 0], mark: 'F', name: '二號' }, { id: 'E1', at: [0, 1], mark: 'E', name: '西口' }, { id: 'E2', at: [5, 1], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 1], cover: 'sparse' }, { id: '!2', at: [3, 1], cover: 'dense' }],
  }],
}
const TUNINGS: Rec[] = [
  { id: 'tn_s5_proto', name: '靜水（原型）', desc: '原型。', effects: [{ stat: 'net_load_decay', amount: 4 }], cons: [{ stat: 'sink_floor', amount: 2 }] },
  { id: 'tn_s5_endless', name: '渴求・Endless', desc: '拔不掉。', effects: [], cons: [{ stat: 'sink_weekly_gain', amount: 2 }, { stat: 'sink_floor', amount: 2 }], flags: ['no_load_decay'] },
  { id: 'tn_s5_hook', name: '癮', desc: '每週一點。', effects: [], flags: ['sink_weekly'] },
  { id: 'tn_s5_dog', name: '忠犬', desc: '只看一個人。', target: 'person', effects: [{ check: { vs: '$target' }, amount: 2 }] },
]
const TPACK: ContentPack = {
  id: 'small5_tuning',
  content: {
    special_map: [TMAP],
    facility_type: [{ id: 'fac_s5_tune', name: '調校診所', tuning: { install: true } }],
    district: [{ id: 'd_s5', name: '測蜂巢', grade: 1, blocks: ['b_s5street'] }],
    block: [{ id: 'b_s5street', district: 'd_s5', name: '診所街', kind: 'block', map: 'm_s5street', exits: {}, facilities: { F1: { type: 'fac_s5_tune', name: '調校診所' } } }],
    tuning: TUNINGS,
  } as unknown as ContentPack['content'],
}
const tg = (o: { actors?: ReturnType<typeof sceneCast> } = {}) => {
  const g = makeGame({
    features: [characterFeature, worldFeature, lewdFeature, deckFeature, tuningFeature], content: [TPACK], seed: 7, actors: o.actors ?? [],
    pc: { hp: 40, ext: { bridge: { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 } } },
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 20000, cash: 1000 } },
  }).game
  return g
}
type TG = ReturnType<typeof tg>
const atClinic = (g: TG) => { g.commit(arrive(g.k, g.state, 'b_s5street', 'F1')) }
const tick = (g: TG, changes: Rec[], action = 'test.step') => g.commit({ kind: 'action', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' } } as never)
const sinkOf = (g: TG) => g.state.actors.pc!.sink
const resolveFx = (g: TG | Game, effects: Rec[], source: 'builtin' | 'ai' = 'builtin') => {
  const ctx = effectCtx(g.k, g.state, { source, ...(g.state.pc ? { actor: g.state.pc } : {}) })
  const errors = g.k.effects.validate(effects as never, ctx)
  if (errors.length > 0) return { errors, changes: [] as Rec[], lines: [] as string[] }
  return g.k.effects.resolve(effects as never, ctx) as unknown as { errors: string[]; changes: Rec[]; lines: string[] }
}

describe('不變式 2633：TE-5 前兩項：調校的反面可以墊高沉溺的下限（裝上去時沉溺抬上去）、可以給每週的沉溺上升量', () => {
  it('cons { stat: sink_floor, amount: 2 }：裝上去的那一份報告把沉溺抬到 2（不算「上升」）；下限擋得住往回走；拆掉之後下限回來、沉溺不動', () => {
    const g = tg()
    atClinic(g)
    expect(sinkOf(g)).toBe(0)
    const rs = g.commit(installDraft(g.k, g.state, { id: 'tn_s5_proto' }))
    const install = rs.find((r) => r.action === 'tuning.install')!
    expect(install.changes).toContainEqual({ op: 'actor.track', id: 'pc', track: 'sink', delta: 2 })
    expect(install.narration!.results!.join('')).toMatch(/新的底線/)
    expect(sinkOf(g)).toBe(2)
    expect(g.k.stats.stat(g.state, 'pc', SINK_FLOOR_STAT)).toBe(2)
    const down = resolveFx(g, [{ kind: 'sink', amount: -5 }])
    tick(g, down.changes)
    expect(sinkOf(g)).toBe(2)
    g.commit(removeDraft(g.k, g.state, { id: 'tn_s5_proto' }))
    expect(g.k.stats.stat(g.state, 'pc', SINK_FLOOR_STAT)).toBe(0)
    expect(sinkOf(g)).toBe(2)
  })

  it('沉溺原本就比新的下限高：不動、不多那一句；事件硬裝（效果 tuning）也一樣抬', () => {
    const g = tg()
    atClinic(g)
    tick(g, [{ op: 'actor.track', id: 'pc', track: 'sink', delta: 5 }])
    const install = g.commit(installDraft(g.k, g.state, { id: 'tn_s5_proto' })).find((r) => r.action === 'tuning.install')!
    expect(install.changes.filter((c) => c.op === 'actor.track')).toEqual([])
    expect(install.narration!.results!.join('')).not.toMatch(/新的底線/)
    const h = tg()
    const forced = resolveFx(h, [{ kind: 'tuning', id: 'tn_s5_endless' }])
    expect(forced.errors).toEqual([])
    expect(forced.changes).toContainEqual({ op: 'actor.track', id: 'pc', track: 'sink', delta: 2 })
  })

  it('cons { stat: sink_weekly_gain, amount: 2 }：每跨過一個週一沉溺 +2（一份 tuning.week）；開關 sink_weekly 是 +1；兩個都裝 +3', () => {
    const weekAt = (ids: string[]) => {
      const g = tg()
      atClinic(g)
      for (const id of ids) g.commit(installDraft(g.k, g.state, { id }))
      const before = sinkOf(g)
      expect(tuningWeeklyGain(g.k, g.state, 'pc')).toBe(g.k.stats.stat(g.state, 'pc', SINK_WEEKLY_STAT))
      tick(g, [{ op: 'time', minutes: toMinutes({ day: 7, hour: 7, minute: 0 }) - toMinutes(g.state.time) }], 'test.wait')
      expect(g.state.reports.filter((r) => r.action === 'tuning.week')).toHaveLength(1)
      return sinkOf(g) - before
    }
    expect(weekAt(['tn_s5_endless'])).toBe(2)
    expect(weekAt(['tn_s5_hook'])).toBe(1)
    expect(weekAt(['tn_s5_endless', 'tn_s5_hook'])).toBe(3)
  })

  it('沒裝的人：sink_weekly_gain 是 0，週一不加、沒有報告', () => {
    const g = tg()
    expect(g.k.stats.stat(g.state, 'pc', SINK_WEEKLY_STAT)).toBe(0)
    tick(g, [{ op: 'time', minutes: 5 * 24 * 60 }], 'test.wait')
    expect(g.state.reports.filter((r) => r.action === 'tuning.week')).toEqual([])
  })
})

// =================================================================================================================================
// UI-TUNING-1 Q1：tuningList 每一列的 block 與 targets
// =================================================================================================================================

describe('不變式 2634：tuningList 每一列帶 block（不看指定的是誰）與 targets（可以指定的人數）', () => {
  it('要指定人、一個人都沒有：block 是引擎給的「沒有可以指定的人。」、targets 0；有人：block null、targets 1', () => {
    const g = tg()
    atClinic(g)
    const row = (h: TG, id: string) => tuningList(h.k, h.state, 'pc').find((r) => r.id === id)!
    expect(row(g, 'tn_s5_dog')).toMatchObject({ target: 'person', targets: 0, block: TUNING_NO_TARGET_TEXT })
    expect(TUNING_NO_TARGET_TEXT).toBe('沒有可以指定的人。')
    const h = tg({ actors: sceneCast('ann') })
    atClinic(h)
    expect(row(h, 'tn_s5_dog')).toMatchObject({ target: 'person', targets: 1, block: null })
    // 選了人之後照舊問 installBlock 帶 target；不帶 target 的問法不變
    expect(installBlock(h.k, h.state, { id: 'tn_s5_dog' })).toBe('「忠犬」要指定一個人。')
    expect(installBlock(h.k, h.state, { id: 'tn_s5_dog', target: 'npc_tw_ann' })).toBeNull()
  })

  it('不用指定人的列：沒有 targets 欄位；不在診所時 block 是原因；裝著的是「已經裝著了」', () => {
    const g = tg()
    const away = tuningList(g.k, g.state, 'pc').find((r) => r.id === 'tn_s5_hook')!
    expect(away).not.toHaveProperty('targets')
    expect(away.block).toMatch(/不是調校診所/)
    atClinic(g)
    expect(tuningList(g.k, g.state, 'pc').find((r) => r.id === 'tn_s5_hook')!.block).toBeNull()
    g.commit(installDraft(g.k, g.state, { id: 'tn_s5_hook' }))
    expect(tuningList(g.k, g.state, 'pc').find((r) => r.id === 'tn_s5_hook')!.block).toMatch(/已經裝著了/)
  })
})

// =================================================================================================================================
// start_commission 的 on_done（IMP-26B 問題 2、BQ19）與 UI-TUNING-1 Q2（client_upset 一定有 rating_parts.client）
// =================================================================================================================================

const FIXER_PACK: ContentPack = {
  id: 'small5_fixer',
  content: {
    skill: [{ id: 'stealth', name: 'stealth', attr: 'reflex', desc: 'stealth。' }],
    faction: [{ id: 'hizakura', name: '緋櫻重工', short: '緋櫻', class: 'corp' }],
    npc: [{ id: 'npc_mama', name: '媽媽桑' }],
    fixer: [{ id: 'fx_a', name: '半夢的媽媽桑', npc: 'npc_mama', district: 'glass_shore', kinds: ['steal_item'], cut: 0.1 }],
  } as unknown as ContentPack['content'],
}
const offerOf = (id: string): Offer => ({
  id, title: `${id} 的委託`, brief: '簡報。', reward: 1000, unknowns: [],
  commission: { id: `cm_${id}`, name: '委託', kind: 'steal_item', main: 'meat', scale: 'small', grade: 1, target_faction: 'hizakura', district: 'glass_shore', stages: [{ name: '一', faces: { meat: {} } }] },
}) as unknown as Offer
const STUB: Feature = {
  id: 'cm_stub_s5',
  install(k: Kernel) {
    k.hooks.on('fixer.offers', 'cm_stub_s5', ({ fixer }) => (fixer.id === 'fx_a' ? [offerOf('o_plain')] : undefined))
    k.activity.define({
      kind: 'commission', owner: 'cm_stub_s5', order: 90,
      active: (s) => (isRecord(s.ext.cm_stub_s5) ? { id: 'cm', label: '副本' } : null),
      allow: ['stub.', 'commit:stub.', 'rewind:entry'], reason: () => '副本進行中。',
      start: (_k, state, setup, origin) => [{
        kind: 'gig', action: 'stub.enter', location: { ...state.location }, party: [], timeline: [],
        changes: [{ op: 'snapshot.take', kind: 'entry', label: '進入副本前' }, { op: 'ext', key: 'cm_stub_s5', value: { setup, origin } }],
        outcome: { result: 'entered', summary: '進了副本。' },
      }],
    })
  },
}
const fixerGame = (): Game => makeGame({ features: [fixerFeature, STUB], content: [FIXER_PACK], pc: { attrs: { reflex: 14 }, skills: { stealth: 3 } } as never, patch: { money: { cred: 0, cash: 1000 } } }).game
const ON_DONE = [flag('s5_paid'), { kind: 'cash', amount: 77 }]
const pushOffer = (g: Game, id: string, onDone: Rec[] | null = ON_DONE) => g.commit({
  kind: 'system', action: 'test.push', location: {}, party: [], timeline: [], outcome: { result: 'ok', summary: '測試。' },
  changes: [{ op: 'fixer.push', entry: { fixer: 'fx_a', offer: offerOf(id), until: toMinutes(g.state.time) + 7 * 24 * 60, ...(onDone ? { on_done: onDone } : {}) } }],
} as never)
function finish(g: Game, id: string, outcome: string, result: Rec = { rating: 'B' }): Report[] {
  g.commit(accept(g.k, g.state, { id, fixer: 'fx_a' }, { pay: 'cash' }))
  g.commit(go(g.k, g.state, id))
  const st = g.state.ext.cm_stub_s5 as { origin: Origin }
  const end = endActivity(g.k, { state: g.state, kind: 'commission', id: 'cm', origin: st.origin, outcome, result })
  return g.commit(attachActivityEnd({ kind: 'gig', action: 'stub.end', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: 'cm_stub_s5', value: null }, ...end.changes], outcome: { result: outcome, summary: '副本結束。' } }, end))
}

describe('不變式 2635：start_commission 的 on_done：跟著委託存，成功了結（入帳 done）才跑；失敗不跑', () => {
  it('格式：效果陣列（至少一筆）照效果驗；chain 這類指示不行；AI 不能用 start_commission', () => {
    const g = full()
    const ok = { kind: 'start_commission', on_done: [flag('x'), { kind: 'cash', amount: 10 }] }
    expect(g.k.effects.validate([ok] as never, effectCtx(g.k, g.state, { source: 'builtin' }))).toEqual([])
    const errs = (on_done: unknown) => g.k.effects.validate([{ kind: 'start_commission', on_done }] as never, effectCtx(g.k, g.state, { source: 'builtin' })).join()
    expect(errs([])).toMatch(/on_done 要是效果的陣列/)
    expect(errs([chain('ev_s5_next')])).toMatch(/chain 不是效果/)
    expect(errs([{ kind: 'flag' }])).toMatch(/on_done\[0\]/)
    expect(g.k.effects.validate([ok] as never, effectCtx(g.k, g.state, { source: 'ai' })).join()).toMatch(/不是 AI 與玩家要的結果可以用的效果/)
  })

  it('事件開出的指名委託帶著 on_done（fixer.push 的 entry 存它）', () => {
    const { game: g } = makeWorldGame({ seed: 6, patch: { time: { day: 3, hour: 10, minute: 0 } } })
    g.commit(arrive(g.k, g.state, 'tw_market', 'E1'))
    const res = resolveFx(g, [{ kind: 'start_commission', on_done: ON_DONE }])
    expect(res.errors).toEqual([])
    tick(g as never, res.changes)
    expect(readFixer(g.state).pushed![0]!.on_done).toEqual(ON_DONE)
  })

  it('接案時抄進手上的委託；存檔讀檔還在；做完入帳時照寫的跑（同一份 fixer.payout）', () => {
    const g = fixerGame()
    pushOffer(g, 'o_push')
    g.commit(accept(g.k, g.state, { id: 'o_push', fixer: 'fx_a' }, { pay: 'cash' }))
    expect(jobOf(g.state, 'o_push')!.on_done).toEqual(ON_DONE)
    const g2 = fixerGame()
    expect(g2.load(g.save('manual', '1'))).toBeNull()
    expect(jobOf(g2.state, 'o_push')!.on_done).toEqual(ON_DONE)
    g2.commit(go(g2.k, g2.state, 'o_push'))
    const st = g2.state.ext.cm_stub_s5 as { origin: Origin }
    const end = endActivity(g2.k, { state: g2.state, kind: 'commission', id: 'cm', origin: st.origin, outcome: 'done', result: { rating: 'B' } })
    const cash0 = g2.state.money.cash
    const rs = g2.commit(attachActivityEnd({ kind: 'gig', action: 'stub.end', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: 'cm_stub_s5', value: null }, ...end.changes], outcome: { result: 'done', summary: '副本結束。' } }, end))
    const payout = rs.find((r) => r.action === 'fixer.payout')!
    expect(payout.changes).toContainEqual({ op: 'flag', key: 's5_paid', value: true })
    expect(payout.changes).toContainEqual(expect.objectContaining({ op: 'cash', delta: 77 }))
    expect(g2.state.flags.s5_paid).toBe(true)
    expect(g2.state.money.cash - cash0).toBe(77 + jobOf(g2.state, 'o_push')!.payout!.pc_net)
  })

  it('失敗：不跑；沒帶 on_done 的委託照舊', () => {
    const g = fixerGame()
    pushOffer(g, 'o_push')
    finish(g, 'o_push', 'failed')
    expect(g.state.flags.s5_paid).toBeUndefined()
    const h = fixerGame()
    pushOffer(h, 'o_push', null)
    finish(h, 'o_push', 'done')
    expect(jobOf(h.state, 'o_push')).not.toHaveProperty('on_done')
    expect(h.state.flags.s5_paid).toBeUndefined()
  })

  it('on_done 跑不成（讀檔後內容換了、驗不過）：整批不給、多一句，入帳照樣成立', () => {
    const g = fixerGame()
    pushOffer(g, 'o_push')
    g.commit(accept(g.k, g.state, { id: 'o_push', fixer: 'fx_a' }, { pay: 'cash' }))
    openExt(g.state, 'fixer')
    const f = g.state.ext.fixer as { jobs: Array<{ on_done?: Rec[] }> }
    f.jobs[0]!.on_done = [{ kind: 'flag' }] // 壞掉的（例如舊存檔）
    g.commit(go(g.k, g.state, 'o_push'))
    const st = g.state.ext.cm_stub_s5 as { origin: Origin }
    const end = endActivity(g.k, { state: g.state, kind: 'commission', id: 'cm', origin: st.origin, outcome: 'done', result: { rating: 'B' } })
    const rs = g.commit(attachActivityEnd({ kind: 'gig', action: 'stub.end', location: {}, party: [], timeline: [], changes: [{ op: 'ext', key: 'cm_stub_s5', value: null }, ...end.changes], outcome: { result: 'done', summary: '副本結束。' } }, end))
    const payout = rs.find((r) => r.action === 'fixer.payout')!
    expect(payout.outcome.result).toBe('paid')
    expect(payout.narration!.results!.join('')).toContain('委託說好的後續這一次沒有接上。')
  })
})

describe('不變式 2636：雇主不滿（client_upset）時入帳紀錄的 rating_parts 一定有 client（−1）', () => {
  it('明細沒有 client 項、或根本沒有明細：補 client −1；有的照原樣；不滿是假的不補', () => {
    const rec = (result: Rec, outcome = 'done') => {
      const g = fixerGame()
      finish(g, 'o_plain', outcome, result)
      return jobOf(g.state, 'o_plain')!.payout!
    }
    expect(CLIENT_UPSET_PART).toBe(-1)
    expect(rec({ rating: 'B', rating_parts: { stealth: 1, score: 1 }, client_upset: true }).rating_parts).toEqual({ stealth: 1, score: 1, client: -1 })
    expect(rec({ rating: 'B', client_upset: true }).rating_parts).toEqual({ client: -1 })
    expect(rec({ rating: 'B', rating_parts: { client: -1, score: 0 }, client_upset: true }).rating_parts).toEqual({ client: -1, score: 0 })
    expect(rec({ client_upset: true }, 'failed').rating_parts).toEqual({ client: -1 })
    expect(rec({ rating: 'B', rating_parts: { stealth: 1 } }).rating_parts).toEqual({ stealth: 1 })
    expect(rec({ rating: 'B' })).not.toHaveProperty('rating_parts')
  })
})
