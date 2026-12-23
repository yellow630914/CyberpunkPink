// 白箱 S1（dev/work/long-run-2026-12-23.md 第二節）：Game 的任務鏈與門面——判定到一半開新局、讀檔、換包、關 AI；停在半路就做別的事；
// 判讀與填表的退路；戰鬥與成人場景的入口；日誌封存的退路；指南（AI_TASKS 第 1、2 節；GAME_DESIGN 第 9 節；COMBAT_SYSTEM 第 8 節）。
// 不變式 4432。找到的錯寫在 dev/reports/whitebox/S1.md；it.fails 的名字帶報告裡的編號。全部用假的服務商。

import { describe, expect, it, vi } from 'vitest'
import type { AiRequest, Change, ContentPack, Feature, ReportDraft } from '../../src'
import { ActionBlocked } from '../../src'
import type { FakeReply, FakeScriptEntry } from '../../src/shell/ai/fakeProvider'
import { FakeProvider, goodReply } from '../../src/shell/ai/fakeProvider'
import { characterFeature } from '../../src/features/character'
import { lewdFeature } from '../../src/features/lewd'
import type { SceneSetup } from '../../src/features/scene'
import { sceneFeature, sceneRawOf } from '../../src/features/scene'
import { METER_CONTENT, TEST_ACTIVITY, TEST_COMBAT, makeActor, makeBattleGame, makeCityGame, makeGame, meterFeature, playOut, stateHash, testMeter } from '../../src/testkit'

function gate() {
  let release!: () => void
  const promise = new Promise<void>((r) => { release = r })
  return { promise, release }
}
const note = (o: Partial<ReportDraft> = {}): ReportDraft => ({ kind: 'action', action: 's1.note', location: {}, party: [], timeline: [{ layer: 'meat', text: '你站著。' }], changes: [], outcome: { result: 'ok', summary: '做了一件事。' }, ...o })
const free = { kind: 'free', text: '看看' } as const
const slow = (hold: Promise<void>) => (req: AiRequest): FakeReply => ({ ...goodReply(req), hold })
const refuse = (n = 6): FakeScriptEntry[] => Array.from({ length: n }, () => ({ refusal: true }))
const make = (byTask: Record<string, FakeScriptEntry[]> = {}, features: Feature[] = []) => {
  const t = makeGame({ features, idleTimeoutMs: 5000, fake: { byTask } })
  return { game: t.game, fake: t.fake! }
}

describe('S1 判定到一半做了別的（不變式 4432；dev/invariants.md 第 3 條；AI_TASKS 2.1 節）', () => {
  it('開新局、讀檔、換包、關 AI：那一次回 cancelled，之後回來的結果不進現在這一局', async () => {
    for (const how of ['new', 'load', 'packs', 'off'] as const) {
      const judge = gate()
      const { game } = make({ judge: [slow(judge.promise)] })
      game.commit(note())
      const raw = game.save(), n = game.state.reports.length
      const act = game.act(free)
      await vi.waitFor(() => expect(game.judging()).not.toBeNull())
      if (how === 'new') game.newGame({ seed: 5 })
      else if (how === 'load') expect(game.load(raw)).toBeNull()
      else if (how === 'packs') expect(game.setPacks([])).toBeNull()
      else game.setAiSettings({ ai: 0 })
      judge.release()
      const r = await act
      expect(r.status, how).toBe('cancelled')
      await game.textsIdle()
      expect(game.state.reports, how).toHaveLength(how === 'new' ? 1 : n)
      expect(game.judgeBlock(), how).toBeNull()
      // 回退的步數：沒成立的那一步不留；讀檔與開新局清空
      expect(game.undo.size, how).toBe(how === 'off' ? 1 : 0)
      // 還玩得下去
      expect(() => game.commit(note())).not.toThrow()
    }
  })

  it('判定中不能做別的：開活動、提交、再一個行動、寫正文的提交、回退都不成，狀態與回退步數不動', async () => {
    const judge = gate()
    const { game } = make({ judge: [slow(judge.promise)] }, [TEST_ACTIVITY, TEST_COMBAT])
    const act = game.act(free)
    const hash = stateHash(game.state), steps = game.undo.size
    expect(() => game.launch('toy', {})).toThrow('還在跑')
    expect(() => game.commit(note())).toThrow()
    await expect(game.act(free)).rejects.toThrow('還在跑')
    await expect(game.commitNarrated(note(), { mode: 'new' })).rejects.toThrow('還在跑')
    expect(game.undoSteps()).toBe(false)
    expect([stateHash(game.state), game.undo.size]).toEqual([hash, steps])
    judge.release()
    expect((await act).status).toBe('applied')
    await game.textsIdle()
  })

  it('判定中在格子地圖上走：不成立，人沒有動；判定完就走得動', async () => {
    const judge = gate()
    const { game } = makeCityGame({ idleTimeoutMs: 5000, fake: { byTask: { judge: [slow(judge.promise)] } } } as never)
    const act = game.act(free)
    await vi.waitFor(() => expect(game.lastRun?.status).toBe('running'))
    const hash = stateHash(game.state)
    const dirs = ['north', 'east', 'south', 'west'] as const
    for (const d of dirs) {
      let status = 'threw'
      try { status = game.gridMove(d).status } catch { /* 上一條任務鏈還在跑 */ }
      expect(status).not.toBe('applied')
    }
    expect(stateHash(game.state)).toBe(hash)
    judge.release()
    await act
    await game.textsIdle()
    expect(dirs.some((d) => game.gridMove(d).status === 'applied')).toBe(true)
  })

  it('換生圖的來源：不動這一局', () => {
    const { game } = make()
    const hash = stateHash(game.state)
    expect(() => game.setImageSources({})).not.toThrow()
    expect(stateHash(game.state)).toBe(hash)
  })

  it('停在半路（AI 拒答）就去做別的事：那一次作廢、它那一步回退拿掉；接著開活動、讀檔都一樣', async () => {
    const { game } = make({ judge: refuse() }, [TEST_ACTIVITY])
    expect((await game.act(free)).status).toBe('paused')
    expect(game.undo.size).toBe(1)
    game.launch('toy', {})
    expect(game.lastRun).toBeNull()
    expect(game.undo.size).toBe(1)
    expect(game.undoSteps()).toBe(true)
    expect(game.state.reports).toHaveLength(1)
  })

  it('併進最新一樓的提交（attach）：不多留一步回退', async () => {
    const { game } = make()
    game.commit(note())
    const route = game.commitNarrated(note(), { mode: 'new', attach: true })
    expect((await route).status).toBe('applied')
    await game.textsIdle()
    expect(game.undo.size).toBe(1)
    game.commit(note())
    expect(game.undo.size).toBe(2)
  })

  it('AI 拒答之後選「用規則代替」：照規則套用、只有一份報告、回退一步；沒有這一步就不成立', async () => {
    const { game } = make({ judge: refuse() })
    const r = await game.act(free)
    expect(r.status).toBe('paused')
    const failed = r.run.steps.find((s) => s.status === 'failed')!
    expect(game.stepActions(failed.id).useRules).toBeNull()
    expect(game.stepActions('nope').useRules).toBeTruthy()
    const done = await game.useRules(failed.id)
    expect(done.status).toBe('applied')
    await game.textsIdle()
    expect(game.state.reports.filter((x) => x.action !== 'game.new')).toHaveLength(1)
    expect(game.undo.size).toBe(1)
  })

  it('launch 被擋、沒有這種活動：丟 ActionBlocked，狀態與回退不變', () => {
    const { game } = make({}, [TEST_ACTIVITY])
    const hash = stateHash(game.state)
    expect(() => game.launch('toy', { refuse: ['開不成。'] })).toThrow(ActionBlocked)
    expect(() => game.launch('no_such', {})).toThrow(ActionBlocked)
    expect([stateHash(game.state), game.undo.size]).toEqual([hash, 0])
  })

  it('沒有未登錄零件的鏈：unregPaused 是空的（停住的是別條鏈也一樣）', async () => {
    const { game } = make({ judge: refuse() })
    expect(game.unregPaused()).toEqual([])
    expect((await game.act(free)).status).toBe('paused')
    expect(game.unregPaused()).toEqual([])
  })
})

describe('S1 判讀與填表的退路（不變式 4432；AI_TASKS 2.4、2.5 節）', () => {
  const asks: Feature = {
    id: 's1_asks',
    install(k) {
      k.intents.define({ id: 's1_mood', owner: 's1_asks', describe: '看語氣', fields: () => ({ mood: { name: '語氣', from: [{ id: 'calm', name: '平靜' }, { id: 'hot', name: '激動' }], min: 1, max: 1 } }), fallback: () => ({ mood: ['calm'] }) })
    },
  }

  it('判讀：斷線、壞格式、清單外的值都回退路並附原因；不改狀態；沒有這個判讀丟錯', async () => {
    const bad: FakeScriptEntry[][] = [
      Array.from({ length: 6 }, () => ({ networkError: '斷線' })), Array.from({ length: 6 }, () => ({ text: '不是 JSON' })),
      Array.from({ length: 6 }, () => ({ json: { picks: { mood: ['nope'] } } })), Array.from({ length: 6 }, () => ({ error: { kind: 'rate_limit', message: '額度用完了' } })),
    ]
    for (const script of bad) {
      const { game } = make({ intent: script }, [asks])
      const hash = stateHash(game.state)
      const r = await game.readIntent('s1_mood', '別急')
      expect(r).toMatchObject({ picks: { mood: ['calm'] }, source: 'fallback' })
      expect(r.problems?.length).toBeGreaterThan(0)
      expect(stateHash(game.state)).toBe(hash)
    }
    const { game } = make({}, [asks])
    await expect(game.readIntent('nope', 'x')).rejects.toThrow('沒有 nope')
    await expect(game.readForm('nope')).rejects.toThrow('沒有 nope')
  })
})

describe('S1 戰鬥的門面（不變式 4432；COMBAT_SYSTEM 第 8 節）', () => {
  it('不在戰鬥：唯讀視圖都是 null，走一步是 refused 或丟錯，狀態不變', () => {
    const { game } = make({}, [TEST_COMBAT])
    const hash = stateHash(game.state)
    expect([game.battle, game.battleOptions(), game.battleView(), game.battleShown()]).toEqual([null, null, null, null])
    let r: unknown
    try { r = game.battleNext().status } catch { r = 'refused' }
    expect(r).toBe('refused')
    expect(stateHash(game.state)).toBe(hash)
  })

  it('戰鬥中：battleView、battleShown 是複本，拿去改也不動遊戲的狀態', () => {
    const { game } = makeBattleGame()
    const hash = stateHash(game.state)
    const view = game.battleView()!, shown = game.battleShown('foe')!
    expect(view).not.toBeNull()
    for (const u of Object.values(shown.units as Record<string, { name?: string }>)) u.name = '改掉'
    expect(stateHash(game.state)).toBe(hash)
  })

  it('打完之後的寫法指令：原樣送進寫正文；AI 關著時照常結束並提醒用不到', async () => {
    const on = makeBattleGame({ fake: true } as never)
    playOut(on.game)
    const a = await on.game.finishBattle({ direction: '寫短一點' })
    expect(a.status).toBe('applied')
    await on.game.textsIdle()
    expect(JSON.stringify(on.fake!.requestsFor('narrate')[0]!.messages)).toContain('寫短一點')
    const off = makeBattleGame()
    playOut(off.game)
    const b = await off.game.finishBattle({ direction: '寫短一點' })
    expect(b.status).toBe('applied')
    expect(b.notices?.length).toBeGreaterThan(0)
    expect(off.game.battle).toBeNull()
  })

  it('開打前的快照壞了又要重來：回原因、狀態不變（打到一半、等三選一都是）', async () => {
    const mid = makeBattleGame().game
    mid.battleNext({ anyone: true })
    mid.state.snapshots.find((s) => s.kind === 'battle')!.raw = '{'
    const h1 = stateHash(mid.state)
    expect(mid.retryBattle()).toBeTruthy()
    expect(stateHash(mid.state)).toBe(h1)

    const lost = makeBattleGame({ battle: 'hopeless', seed: 2 }).game
    playOut(lost)
    await lost.finishBattle()
    expect(lost.pendingDefeat).not.toBeNull()
    lost.state.snapshots.find((s) => s.kind === 'battle')!.raw = '{'
    const h2 = stateHash(lost.state)
    expect(lost.retryBattle()).toBeTruthy()
    expect(stateHash(lost.state)).toBe(h2)
    expect(lost.pendingDefeat).not.toBeNull()
  })

  it('打到一半存檔讀回來：接著打得完；讀檔前後狀態一樣', async () => {
    const { game } = makeBattleGame({ seed: 5 })
    for (let i = 0; i < 4; i++) game.battleNext({ anyone: true })
    const other = makeGame({ features: [TEST_COMBAT] }).game
    expect(other.load(game.save())).toBeNull()
    expect(stateHash(other.state)).toBe(stateHash(game.state))
    playOut(other)
    expect((await other.finishBattle()).status).toBe('applied')
    expect(other.battle).toBeNull()
  })
})

// ---- 成人場景的入口：最小的假內容（一個兩人體位、兩招、一個同意的成年對象） ----
const SCENE_PACK: ContentPack = {
  id: 's1_scene',
  content: {
    night_skill: [{ id: 'nt_a', name: '搭手', scene: { ap: 1, my_part: ['hand_l', 'hand_r'], their_part: ['chest', 'back'], on_use: { fit: 1 }, link: {} } }],
    position: [{
      id: 'pos_face', name: '面對面', people: 2, roles: [{ id: 'a', upper: true }, { id: 'b', upper: false }], mult: { a: 1, b: 1.5 }, initiative_drift: 3, tags: [], unlocked_by: null,
      links: [{ from: ['a', 'mouth'], to: ['b', 'mouth'] }, { from: ['a', 'hand_l'], to: ['b', 'chest'] }, { from: ['a', 'hand_r'], to: ['b', 'chest'] }],
    }],
    item: [], tendency_tag: [{ id: 'tg_a', name: '支配', axis: 'relation' }],
  },
}
const bridge = { sensitivity: 50, tolerance: 30, craving: 30, docility: 10 }
/** 可能進成人場景的行動（誘惑）的替身 */
const FLIRT: Feature = {
  id: 's1_flirt',
  install: (k) => k.actions.register({ id: 'flirt', owner: 's1_flirt', name: '誘惑', attr: 'charm', dc: 'easy', minutes: 30, maxMinutes: 60, reportKind: 'social' }),
}
const scenes = (o: { script?: Record<string, FakeScriptEntry[]>; provider?: FakeProvider } = {}) => makeGame({
  features: [characterFeature, lewdFeature, meterFeature(testMeter({ kind: 'affinity', owner: 'test', name: '親密度', min: -100, max: 100, keyed: 'npc' })), sceneFeature, FLIRT, TEST_ACTIVITY],
  content: [SCENE_PACK, METER_CONTENT],
  pc: { ext: { bridge, scene: { skills: ['nt_a'], positions: [] } } },
  actors: [makeActor({ id: 'npc_ann', name: '安', role: 'npc', gender: 'female', ext: { bridge, scene: { skills: [], positions: [] } } })],
  ...(o.script || o.provider ? { fake: o.provider ?? { byTask: o.script! }, ai: { ai: 1 }, idleTimeoutMs: 5000 } : { ai: { ai: 0 } }),
}).game
const SETUP = { with: ['npc_ann'], nature: 'mutual', mode: 'simple', tags: ['tg_a'] } as SceneSetup

describe('S1 成人場景的入口（不變式 4432；AI_TASKS 3.6 節）', () => {
  it('活動擋著時開不成：refused 並說原因，狀態不變', async () => {
    const g = scenes()
    g.launch('toy', {})
    const hash = stateHash(g.state)
    const r = await g.sceneBegin(SETUP)
    expect(r).toMatchObject({ status: 'refused', started: false, reason: expect.any(String) })
    expect(stateHash(g.state)).toBe(hash)
  })

  it('可能進場景的行動：等的時候 waitingAction 是那個行動；活動擋著時 refused 並說原因、不送請求', async () => {
    const hold = gate()
    const fake = new FakeProvider({ byTask: { judge: [slow(hold.promise)] } })
    const g = scenes({ provider: fake })
    const action = { kind: 'flirt', target: 'npc_ann' }
    const run = g.sceneBegin({ action })
    expect(g.waitingAction()).toBe('flirt')
    hold.release()
    expect((await run).status).toBe('applied')
    await g.textsIdle()

    const b = scenes({ provider: new FakeProvider({}) })
    b.launch('toy', {})
    const hash = stateHash(b.state)
    expect(await b.sceneBegin({ action })).toMatchObject({ status: 'refused', started: false, reason: expect.any(String) })
    expect(stateHash(b.state)).toBe(hash)
  })

  it('按停下（sceneStep 的 stop）、被打斷（interrupt）：都結束這一場；再叫一次是 refused', async () => {
    for (const how of ['stop', 'interrupt'] as const) {
      const g = scenes()
      expect(await g.sceneBegin(SETUP, { label: '開始' })).toMatchObject({ status: 'applied', started: true })
      const r = how === 'stop' ? await g.sceneStep({ kind: 'stop' }) : await g.sceneFinish({ how })
      expect(r, how).toMatchObject({ status: 'applied', ended: true })
      expect(sceneRawOf(g.state)).toBeNull()
      expect(await g.sceneFinish({ how })).toMatchObject({ status: 'refused' })
      expect(await g.sceneStep()).toMatchObject({ status: 'refused' })
    }
  })

  it('rulesOnly：有服務商也照規則走，一次請求都不送；指令用不到會提醒', async () => {
    const fake = new FakeProvider({})
    const g = scenes({ provider: fake })
    await g.sceneBegin(SETUP)
    const sent = fake.requests.length
    const r = await g.sceneFinish({ direction: '慢慢來' }, { rulesOnly: true })
    expect(r).toMatchObject({ status: 'applied', ended: true })
    expect(r.notices.length).toBeGreaterThan(0)
    await g.textsIdle()
    expect(fake.requests).toHaveLength(sent)
    expect(g.liveTexts()).toEqual([])
  })

  it('AI 全部斷線、逾時：結束這一場不會卡死——停在半路可以用規則代替，或照退路套用', async () => {
    const off = Array.from({ length: 12 }, () => ({ networkError: '斷線' }))
    const g = scenes({ script: { reward: off, sex_record: off, sink: off, tendency: off, relate: off, narrate: off } })
    await g.sceneBegin(SETUP)
    let r = await g.sceneFinish()
    for (let i = 0; i < 6 && r.status === 'paused'; i++) {
      const failed = r.run!.steps.find((s) => s.status === 'failed')!
      expect(g.stepActions(failed.id).useRules).toBeNull()
      r = { ...r, status: (await g.useRules(failed.id)).status }
    }
    expect(r.status).toBe('applied')
    expect(sceneRawOf(g.state)).toBeNull()
    await g.textsIdle()
    expect(g.liveTexts().every((x) => x.status !== 'writing')).toBe(true)
  })

  it('收尾判定到一半讀檔：這一次 cancelled；讀進來的那一局場景還在、可以再結束一次', async () => {
    const hold = gate()
    const g = scenes({ script: { reward: [slow(hold.promise)], sex_record: [slow(hold.promise)], sink: [slow(hold.promise)], tendency: [slow(hold.promise)], relate: [slow(hold.promise)] } })
    await g.sceneBegin(SETUP)
    const raw = g.save()
    const end = g.sceneFinish()
    await vi.waitFor(() => expect(g.lastRun?.status).toBe('running'))
    expect(g.load(raw)).toBeNull()
    hold.release()
    expect(await end).toMatchObject({ status: 'cancelled', ended: false })
    expect(sceneRawOf(g.state)).not.toBeNull()
    expect(await g.sceneFinish({}, { rulesOnly: true })).toMatchObject({ status: 'applied', ended: true })
  })
})

describe('S1 日誌的封存與指南（不變式 4432；GAME_DESIGN 第 9 節；dev/adr/0034 第三節）', () => {
  const fill = (g: ReturnType<typeof make>['game'], n: number) => { for (let i = 0; i < n; i++) g.commit(note(), { turn: false }) }

  it('不到一批不整理；停在半路、活動中不整理；存檔照樣存得下來、現在的狀態不動', async () => {
    const { game } = make({ judge: refuse() }, [TEST_ACTIVITY])
    game.setLogKeep(50)
    fill(game, 20)
    expect(game.archiveLog()).toBe(0)
    fill(game, 100)
    expect((await game.act(free)).status).toBe('paused')
    expect(game.archiveLog()).toBe(0)
    expect(game.cancelJudging()).toBe(true)
    game.launch('toy', {})
    expect(game.archiveLog()).toBe(0)
    expect(game.undoSteps()).toBe(true)
    const n = game.state.reports.length
    const saved = JSON.parse(game.save()) as { state: { reports: unknown[]; logArchive: { entries: unknown[] } } }
    expect(saved.state.reports.length).toBeLessThan(n)
    expect(saved.state.reports.length + saved.state.logArchive.entries.length).toBe(n)
    expect(game.state.reports).toHaveLength(n)
    expect(game.archiveLog()).toBeGreaterThan(0)
  })

  it('功能的掛點丟錯：不整理、留整則，記一筆探針；存檔照樣成功', () => {
    const broken: Feature = { id: 's1_keep', install: (k) => k.hooks.on('log.keep', 's1_keep', () => { throw new Error('壞了') }) }
    const { game } = make({}, [broken])
    game.setLogKeep(50)
    fill(game, 120)
    const n = game.state.reports.length
    game.probe.start()
    expect(game.archiveLog()).toBe(0)
    expect((JSON.parse(game.save()) as { state: { reports: unknown[] } }).state.reports).toHaveLength(n)
    expect(game.probe.stop().filter((e) => e.type === 'log.archive_skip').length).toBeGreaterThan(0)
  })

  it('指南：空的鍵、沒有指南資料的內容回 false；判定中記的先留著，判定完才寫，重複的只寫一次', async () => {
    const judge = gate()
    const { game } = make({ judge: [slow(judge.promise)] })
    expect(game.markGuideUi('')).toBe(false)
    expect(game.markGuideUi(5 as never)).toBe(false)
    const act = game.act(free)
    expect(game.markGuide('g_one')).toBe(true)
    expect(game.markGuide('g_one')).toBe(false)
    expect(game.state.reports.some((r) => r.action === 'guide.mark')).toBe(false)
    judge.release()
    await act
    await game.textsIdle()
    const marks = game.state.reports.filter((r) => r.action === 'guide.mark')
    expect(marks).toHaveLength(1)
    expect(marks[0]!.changes.filter((c: Change) => c.op === 'guide')).toHaveLength(1)
    // 最新一樓只接了這一份：照樣能重擲
    expect(game.stepActions('roll').reroll).toBeNull()
  })

  it('特效：沒有報告是空的；收回的報告沒有；唯讀', () => {
    const { game } = make()
    const [r] = game.commit(note())
    const hash = stateHash(game.state)
    expect(game.fx([])).toEqual([])
    expect(game.fx([{ ...r!, retracted: true } as never])).toEqual([])
    expect(stateHash(game.state)).toBe(hash)
  })
})
