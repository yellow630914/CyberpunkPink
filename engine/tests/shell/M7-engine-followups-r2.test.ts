// M7-engine-followups 第二輪（dev/work/M7-engine-followups.md 上半；dev/adr/0030）：外殼這一半。第一輪的在 tests/shell/M7-engine-followups.test.ts。
// 指南的紀錄（Game.guides、Game.markGuide；1820、1821）、待處理清單（Game.pendingList；1822）、一則紀錄的插圖（Game.images.scenesOf；1836）、
// 試跑用那一步開始時的狀態（Game.prompts.recent 的 state、preview／trial 的 opts.state；1839）。
// 不做詞表檢查：只驗結構與數字。

import { describe, expect, it } from 'vitest'
import type { Feature, GameState, Kernel, ReportDraft } from '../../src'
import { FakeProvider, clone, guideLog, runTrial, stepStateOf, trialSources } from '../../src'
import { makeGame } from '../../src/testkit'
import { PROMPT_DEFAULTS } from '../../data/prompts'

const note = (action: string): ReportDraft => ({
  kind: 'action', action, location: {}, party: [], timeline: [], changes: [{ op: 'time', minutes: 10 }], outcome: { result: 'ok', summary: '做了一件事。' },
})

// =================================================================================================================================
describe('不變式 1820：指南的紀錄（state.guides、變更 guide、guideLog）', () => {
  it('新局沒有紀錄；收過、看過照記的順序；看過的一定也收過；壞掉的紀錄讀出來是乾淨的', () => {
    const { game } = makeGame()
    expect(game.guides()).toEqual({ got: [], seen: [], unseen: [] })
    expect(game.markGuide('g_check')).toBe(true)
    expect(game.markGuide('g_money')).toBe(true)
    expect(game.markGuide('g_money', 'seen')).toBe(true)
    expect(game.markGuide('g_run', 'seen')).toBe(true) // 沒收過就直接看：也算收過
    expect(game.guides()).toEqual({ got: ['g_check', 'g_money', 'g_run'], seen: ['g_money', 'g_run'], unseen: ['g_check'] })
    expect(game.state.guides).toEqual({ got: ['g_check', 'g_money', 'g_run'], seen: ['g_money', 'g_run'] })
    // 讀的人一律經 guideLog：壞的 id、重複的、不是陣列的略過；看過而沒收過的補進收過
    expect(guideLog({ guides: { got: ['g_a', 'g_a', 'BAD', 3 as never], seen: ['g_b', ''] } })).toEqual({ got: ['g_a', 'g_b'], seen: ['g_b'] })
    expect(guideLog({ guides: 'x' as never })).toEqual({ got: [], seen: [] })
    expect(guideLog({})).toEqual({ got: [], seen: [] })
  })

  it('變更 guide 的格式：id 要合格、mark 只有 got 與 seen；套用是冪等的', () => {
    const { game } = makeGame()
    const k = game.k
    expect(() => k.changes.applyAll(clone(game.state), [{ op: 'guide', id: 'Bad Id', mark: 'got' }])).toThrow()
    expect(() => k.changes.applyAll(clone(game.state), [{ op: 'guide', id: 'g_x', mark: 'read' }])).toThrow()
    const s = clone(game.state)
    k.changes.applyAll(s, [{ op: 'guide', id: 'g_x', mark: 'got' }, { op: 'guide', id: 'g_x', mark: 'got' }, { op: 'guide', id: 'g_x', mark: 'seen' }])
    expect(s.guides).toEqual({ got: ['g_x'], seen: ['g_x'] })
  })

  it('存檔帶著指南的紀錄；舊存檔沒有這個欄位照讀（等於空的）', () => {
    const { game } = makeGame()
    game.markGuide('g_save')
    const raw = game.save()
    const other = makeGame().game
    expect(other.load(raw)).toBeNull()
    expect(other.guides().got).toEqual(['g_save'])
    const old = JSON.parse(raw)
    delete old.state.guides
    expect(other.load(JSON.stringify(old))).toBeNull()
    expect(other.guides()).toEqual({ got: [], seen: [], unseen: [] })
  })
})

// =================================================================================================================================
describe('不變式 1821：Game.markGuide（一份 system 報告 guide.mark；不算回合、不進回退；鏈在跑時先留著；回退與撤退都保留）', () => {
  it('第一次回 true、記過回 false、id 不合格回 false；mark 不對丟錯', () => {
    const { game } = makeGame()
    expect(game.markGuide('g_combat')).toBe(true)
    expect(game.markGuide('g_combat')).toBe(false)
    expect(game.markGuide('g_combat', 'seen')).toBe(true)
    expect(game.markGuide('g_combat', 'seen')).toBe(false)
    expect(game.markGuide('NotAnId')).toBe(false)
    expect(game.markGuide('')).toBe(false)
    expect(() => game.markGuide('g_x', 'opened' as never)).toThrow()
  })

  it('寫法是一份 system 報告 guide.mark：不推進亂數、不花時間、不進回退步數', () => {
    const { game } = makeGame()
    const before = clone(game.state)
    const undo = game.undo.size
    game.markGuide('g_gear')
    const last = game.state.reports[game.state.reports.length - 1]!
    expect(last).toMatchObject({ kind: 'system', action: 'guide.mark' })
    expect(last.changes).toEqual([{ op: 'guide', id: 'g_gear', mark: 'got' }])
    expect(game.state.rng).toEqual(before.rng)
    expect(game.state.time).toEqual(before.time)
    expect(game.undo.size).toBe(undo)
  })

  it('回退一步、撤退到快照（rewind）都保留指南的紀錄', () => {
    const { game } = makeGame()
    const snap = game.save('snapshot')
    game.commit(note('test.one'))
    game.markGuide('g_tree')
    game.markGuide('g_tree', 'seen')
    expect(game.undoSteps(1)).toBe(true)
    expect(game.guides()).toMatchObject({ got: ['g_tree'], seen: ['g_tree'] })
    game.markGuide('g_bridge')
    expect(game.rewind(snap, { summary: '你回到剛才。' })).toBeNull()
    expect(game.guides()).toMatchObject({ got: ['g_tree', 'g_bridge'], seen: ['g_tree'] })
  })

  it('最新一條鏈在跑時先留著（guides 已經看得到），鏈結束才寫；讀檔、開新局把留著的丟掉', async () => {
    const fake = new FakeProvider()
    const { game } = makeGame({ fake, promptDefaults: PROMPT_DEFAULTS })
    let marked: boolean | null = null
    const probe = fake as unknown as { request: (...a: unknown[]) => unknown }
    const orig = probe.request.bind(fake)
    probe.request = (...a: unknown[]) => {
      if (marked === null) marked = game.markGuide('g_ai')
      return orig(...a)
    }
    const reportsBefore = game.state.reports.length
    expect((await game.act({ kind: 'free', text: '看看四周' })).status).toBe('applied')
    expect(marked).toBe(true)
    expect(game.guides().got).toEqual(['g_ai'])
    const marks = game.state.reports.slice(reportsBefore).filter((r) => r.action === 'guide.mark')
    expect(marks).toHaveLength(1)
    // 那一條鏈還能重試（只接了這一份 system 報告，同文字槽的寫回）
    expect(game.state.guides?.got).toEqual(['g_ai'])
  })
})

// =================================================================================================================================
describe('不變式 1822：待處理清單（掛點 pending.list、pendingList、Game.pendingList）', () => {
  const answering = (id: string, rows: unknown): Feature => ({
    id, install(k: Kernel) { k.hooks.on('pending.list', id, () => rows as never) },
  })

  it('收每個功能的回答：擋路的在前、期限早的在前、沒有期限的最後；同時的照功能、再照 id；補上 owner', () => {
    const { game } = makeGame({
      features: [
        answering('bills', [{ id: 'bills:rent', kind: 'bill', title: '房租付不出來', blocking: true, due: 9000 }, { id: 'bills:phone', kind: 'bill', title: '電話費', due: 5000 }]),
        answering('favors', [{ id: 'favors:1', kind: 'favor', title: '阿蓮要你還人情', body: '她在店裡等你。', due: 5000, ref: 'fv1' }, { id: 'favors:2', kind: 'favor', title: '沒有期限的人情' }]),
        answering('defeat', [{ id: 'defeat:b3', kind: 'defeat', title: '戰敗之後', blocking: true }]),
      ],
    })
    const list = game.pendingList()
    expect(list.map((x) => x.id)).toEqual(['bills:rent', 'defeat:b3', 'bills:phone', 'favors:1', 'favors:2'])
    expect(list[0]).toEqual({ id: 'bills:rent', kind: 'bill', title: '房租付不出來', blocking: true, due: 9000, owner: 'bills' })
    expect(list[3]).toEqual({ id: 'favors:1', kind: 'favor', title: '阿蓮要你還人情', body: '她在店裡等你。', blocking: false, due: 5000, ref: 'fv1', owner: 'favors' })
    expect(list[4]!.due).toBeNull()
  })

  it('格式不對的列丟掉（探針記 pending.bad）、同一個 id 只留第一個、不是陣列的回答整個略過；沒有人回答是空的；唯讀', () => {
    const { game } = makeGame({
      features: [
        answering('a', [{ id: 'x:1', kind: 'event', title: '好的' }, { id: 'x:1', kind: 'event', title: '重複的' }, { id: '', kind: 'event', title: '沒有 id' }, { id: 'x:2', kind: 'Bad', title: '種類不對' },
          { id: 'x:3', kind: 'event', title: '  ' }, { id: 'x:4', kind: 'event', title: '期限壞了', due: 1.5 }, { id: 'x:5', kind: 'event', title: '擋路不是布林', blocking: 'yes' }, 'nope']),
        answering('b', { not: 'an array' }),
      ],
    })
    const before = JSON.stringify(game.state)
    game.probe.start()
    expect(game.pendingList().map((x) => [x.id, x.title])).toEqual([['x:1', '好的']])
    const bad = game.probe.stop().filter((e) => e.type === 'pending.bad')
    expect(JSON.stringify(game.state)).toBe(before)
    expect(bad.map((e) => (e.data as { owner: string }).owner)).toEqual(['a', 'a', 'a', 'a', 'a', 'a', 'b'])
    expect(makeGame().game.pendingList()).toEqual([])
  })
})

// =================================================================================================================================
describe('不變式 1836：Game.images.scenesOf（一則紀錄的插圖，照第幾段排）', () => {
  it('列出這一則的每一張：鍵、n、目前那一版、版數；別的紀錄的不算；報告不在是空的', async () => {
    const { game } = makeGame()
    const [r1] = game.commit(note('test.a'))
    const [r2] = game.commit(note('test.b'))
    const k3 = game.images.sceneKey(r1!.id, 3)!
    const k0 = game.images.sceneKey(r1!.id, 0)!
    const other = game.images.sceneKey(r2!.id, 0)!
    const info = { w: 1, h: 1, mime: 'image/png', bytes: 1 }
    await game.images.upload(k3, {}, info)
    const v0a = await game.images.upload(k0, {}, info)
    await game.images.upload(k0, {}, { ...info, current: false })
    await game.images.upload(other, {}, info)
    const scenes = await game.images.scenesOf(r1!.id)
    expect(scenes.map((s) => [s.key, s.n, s.versions])).toEqual([[k0, 0, 2], [k3, 3, 1]])
    expect(scenes[0]!.current?.version).toBe(v0a)
    expect((await game.images.scenesOf(r2!.id)).map((s) => s.key)).toEqual([other])
    expect(await game.images.scenesOf('nope')).toEqual([])
  })
})

// =================================================================================================================================
describe('不變式 1839：試跑用那一步開始時的狀態（StepInput.state、RecentInput.state、opts.state）', () => {
  it('最近的輸入帶著那一步開始時的狀態：還沒有這一次的報告；同一條鏈的步驟共用同一份', async () => {
    const { game } = makeGame({ fake: new FakeProvider(), promptDefaults: PROMPT_DEFAULTS })
    const reports = game.state.reports.length
    expect((await game.act({ kind: 'free', text: '我抬頭看那塊霓虹招牌' })).status).toBe('applied')
    await game.textIdle()
    const recent = game.prompts.recent()
    expect(recent.length).toBeGreaterThan(1)
    for (const r of recent) {
      expect(r.state).toBeDefined()
      expect(r.state!.reports.length).toBe(reports)
    }
    expect(new Set(recent.filter((r) => r.chain === recent[0]!.chain).map((r) => r.state)).size).toBe(1)
    expect(game.state.reports.length).toBeGreaterThan(reports)
  })

  it('preview 給了 state 就讀它（continuity 用那時的報告）；runTrial 對最近的輸入自動用 stepStateOf，和原本那次一樣', async () => {
    const { game } = makeGame({ fake: new FakeProvider(), promptDefaults: PROMPT_DEFAULTS })
    // 只做一次：那一步開始時還沒有任何正文，現在多了這一次寫進去的（假的服務商每次回一樣的字，做兩次的話兩邊的「上一段」會一樣）
    expect((await game.act({ kind: 'free', text: '我抬頭看那塊霓虹招牌' })).status).toBe('applied')
    const [src] = trialSources(game, 'narrate')
    const at = stepStateOf(game, src!)
    expect(at).toBeDefined()
    const nowText = JSON.stringify(game.prompts.preview('narrate', clone(src!.input)).request)
    const thenText = JSON.stringify(game.prompts.preview('narrate', clone(src!.input), { state: at as GameState }).request)
    // 現在的狀態多了這一次寫進去的正文；那一步開始時的沒有
    expect(nowText).not.toBe(thenText)
    const res = await runTrial(game, src!)
    expect(res.diff!.promptChanged).toBe(false)
    // 樣本沒有那一步，退回現在的狀態
    expect(stepStateOf(game, { kind: 'sample', task: 'narrate' })).toBeUndefined()
  })
})
