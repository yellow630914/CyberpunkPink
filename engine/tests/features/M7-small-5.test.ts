// dev/work/M7-small-5.md 的驗收（不變式 2627 起；dev/adr/0060）。
// 規格：dev/work/DOC-EV8.md Q5、Q18 與總指揮審定；dev/work/M7-tuning-engine.md TE-5 與總指揮審定；dev/work/IMP-26B.md 問題 2（start_commission 的 on_done）；
//       dev/work/UI-TUNING-1.md Q1、Q2；EVENTS 第 5 節；DATA 第 4、5 節。
// 跑法：npx vitest run tests/features/M7-small-5.test.ts

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, Origin, Report, ReportDraft } from '../../src'
import { endActivity, thenOf } from '../../src'
import { allFeatures } from '../../src/features'
import { chooseOption, directorFeature, eventBodyProblems, eventRunFeature, openEventOf } from '../../src/features/director'
import type { EventBodyFields } from '../../src/features/director'
import { acceptDefeat, defeatFeature, defeatOf, defeatView } from '../../src/features/defeat'
import { sceneRawOf, sceneSkip } from '../../src/features/scene'
import { CORE_PACK } from '../../data'
import { BATTLE_SETUPS, TEST_COMBAT, makeGame, observed, playOut, sceneCast } from '../../src/testkit'

type Rec = Record<string, any>

const opt = (id: string, text: string, any: Rec[] = [], more: Rec = {}): Rec => ({ id, text, outcomes: { any }, ...more })
const ev = (id: string, body: Rec): Rec => ({ id, name: id, scope: 'home', triggers: ['home'], ...body })
const SCENE = { when: 'always', gate: 'fixed', nature: 'mutual', role: 'none', circles: [['$pc', '$a']] }
const chain = (event: string): Rec => ({ kind: 'chain', event })
const flag = (key: string, value: unknown = true): Rec => ({ kind: 'flag', key, value })
const beats = (rs: Report[], tag: string) => rs.flatMap((r) => r.timeline).filter((b) => b.tag === tag) as Array<{ text: string; data: Rec }>

// =================================================================================================================================
// Q5：場景做完再接續（一般的事件）
// =================================================================================================================================

const EVENTS: Rec[] = [
  ev('ev_s5_one', {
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

const full = (events?: Rec[], seed = 11) =>
  makeGame({ features: allFeatures(), content: [CORE_PACK, PACK(events)], seed, actors: sceneCast('ann'), pc: { ext: { bridge: { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 } } } } as never).game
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
    expect(() => game.launch('battle', BATTLE_SETUPS.duel(), { by: 'test', then: [{ kind: 'event', setup: {} }] })).toThrow(/戰鬥不收 origin\.then/)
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
    g.commit({ kind: 'system', action: 'test.flag', location: {}, party: [], timeline: [], changes: [{ op: 'flag', key: 's5_gate', value: true }], outcome: { result: 'ok', summary: '測試。' } } as ReportDraft)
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

const DEFEAT_PACK = (events: Rec[]): ContentPack => ({
  id: 'small5_defeat',
  content: {
    faction: [{ id: 'hizakura', name: '緋櫻重工', short: '緋櫻', class: 'corp' }],
    npc: [{ id: 'npc_tw_ann', name: 'ann', kind: 'citizen', gender: 'female', age: 26 }],
    event: [ev('ev_s5_after', { chain_only: true, text: '後續。', options: [opt('f1', '好。', [flag('s5_after')], { flags: ['no_fail'] })] })],
    defeat_event: events,
  } as unknown as ContentPack['content'],
})

async function lost(events: Rec[]) {
  const { game } = makeGame({
    features: allFeatures(), content: [CORE_PACK, DEFEAT_PACK(events)], seed: 2, actors: sceneCast('ann'),
    pc: { gender: 'female', skills: { composure: 1 }, ext: { bridge: { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 } } },
    patch: { money: { cred: 0, cash: 2000 }, time: { day: 3, hour: 10, minute: 0 } },
  } as never)
  game.startBattle({ ...BATTLE_SETUPS.hopeless(), origin: { escapable: false, faction: 'hizakura' } })
  playOut(game)
  const { violations } = await observed(game, () => game.finishBattle())
  expect(violations).toEqual([])
  return game
}

const HANDED = (chainTo: string) => df('df_s5_handed', {
  factions: ['hizakura'], cast: [{ role: 'a', npc: 'npc_tw_ann' }],
  versions: one(
    opt('check', '讓她們檢查，之後交貨。', [flag('s5_checked'), chain(chainTo)], { adult_scene: SCENE }),
    opt('ask', '問雇主是誰。', [chain(chainTo)]),
  ),
})
const PRIVATE = df('df_s5_private', { factions: [], cast: [{ role: 'a', npc: 'npc_tw_ann' }], versions: one(opt('p1', '照辦。', [flag('s5_private')], { flags: ['no_fail'] })) })

describe('不變式 2631：戰敗事件 chain 到另一件戰敗事件（director.chain_target）；做完場景再交人也一樣', () => {
  it('chain 指到戰敗事件：同一次戰敗裡接著演那一件（以前開第一件就失敗、整件只列結果）', async () => {
    const g = await lost([HANDED('df_s5_private'), PRIVATE, df('df_generic', { default: true })])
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
    const g = await lost([HANDED('df_s5_private'), PRIVATE, df('df_generic', { default: true })])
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
    const g = await lost([HANDED('ev_s5_after'), df('df_generic', { default: true })])
    pick(g, 'check')
    skipScene(g)
    expect(openEventOf(g.state)!.event).toBe('ev_s5_after')
    pick(g, 'f1')
    expect(defeatOf(g.state)).toMatchObject({ played: { chained: 'f1' }, fails_commission: false })
  })

  it('載入檢查：戰敗事件的 chain 指到查不到的、或指到自己也有 chain 的戰敗事件，擋下', () => {
    const load = (events: Rec[]) => () => makeGame({ features: [defeatFeature, directorFeature, eventRunFeature], content: [DEFEAT_PACK(events)] } as never)
    expect(load([HANDED('df_nowhere'), df('df_generic', { default: true })])).toThrow(/chain 指到的 df_nowhere 查不到/)
    const twice = df('df_s5_twice', { versions: one(opt('t1', '再連。', [chain('df_s5_private')])) })
    expect(load([HANDED('df_s5_twice'), twice, PRIVATE, df('df_generic', { default: true })])).toThrow(/自己也有 chain：只能連一層/)
    expect(load([HANDED('df_s5_private'), PRIVATE, df('df_generic', { default: true })])).not.toThrow()
  })

  it('沒有等待中的戰敗：chain 到戰敗事件查不到（一般事件不能把人帶進戰敗事件）', () => {
    const g = full([...EVENTS, ev('ev_s5_to_df', { text: '甲。', options: [opt('o1', '好。', [chain('df_s5_private')])] })])
    expect(eventBodyProblems(g.k, g.k.content.get('event', 'ev_s5_to_df') as never, 'ready', g.state).join()).toMatch(/chain 指到的事件 df_s5_private 查不到/)
  })
})

export type { GameState }
