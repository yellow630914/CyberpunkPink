// 0av（cpp-architect；dev/work/0av-engine-followups.md；dev/adr/0088）：0s 真 AI 白箱與回歸重跑的引擎後續。
//   U29 走出口到隔壁那一塊：接著的到達照「走過去之後」的狀態算（GridFollowUp 的函式形式）；路上開了事件，地點、格子、世界畫面照樣對得上。
//   U26 摘要接句子照不變式 1252；轉折和某一行結果是同一句只寫一次。
//   #24 延續：寫正文沒寫成、被停掉、被換掉、文字槽沒寫回去的那幾次用掉的 token 記進報告（logUsage 的合計和實際送出的請求一樣）。
//   回歸三項：judge 的 skill 寫 "none" 當成不用基本功；旗標不寫成給玩家看的一行；同一個人的親密度算回報與算關係只算一次。
// 不變式 2832～2837。全部用假的服務商，不打真的 API。

import { describe, expect, it, vi } from 'vitest'
import type { AiRequest, ContentPack, Feature, GridEffect, Report, ReportDraft, ResolvedEffects, SpecialMapEntry, TokenTally } from '../../src'
import {
  REPORT_SELF, buildActionReport, createKernel, effectCtx, fallbackJudgment, foldChange, gridView, logUsage, prepareAction, reportProse, rewardAfterRelate,
  sameSentence, sanitizeJudgment, sentenceInLine,
} from '../../src'
import type { FakeReply } from '../../src/shell/ai/fakeProvider'
import { inputOf } from '../../src/shell/ai/fakeProvider'
import { chooseOption, directorFeature, eventRunFeature, eventView } from '../../src/features/director'
import { arrive, worldFeature, worldView } from '../../src/features/world'
import { worldBlockAt } from '../../src/features/world/model'
import { TEST_COMBAT, makeActor, makeGame, makeState, testMeter } from '../../src/testkit'

type G = ReturnType<typeof makeGame>['game']

/** 一個由測試放行的閘門（FakeReply.hold）。 */
function gate() {
  let release!: () => void
  const promise = new Promise<void>((r) => { release = r })
  return { promise, release }
}
const PROSE = '雨下得很大，霓虹在積水裡碎成一片一片的粉色，你縮著肩膀走過天橋。'
const PROSE_B = '巷口的自動販賣機吐出一罐熱咖啡，罐身印著已經倒閉的公司標誌。'
/** 寫正文的回應：正文 + 每一行都寫到的 <covered>。 */
const narrateWith = (text: string, extra: Partial<FakeReply> = {}) => (req: AiRequest): FakeReply => {
  const results = inputOf<{ results?: string[] }>(req).results ?? []
  return { text: `${text}\n<covered>${results.map((_, i) => i + 1).join(',')}</covered>`, ...extra }
}
/** 假的服務商算一次請求的輸入 token（和 FakeProvider 的 done 事件同一個算法）。 */
const inOf = (req: AiRequest): number => req.system.length + req.messages.reduce((n, m) => n + m.content.length, 0)
const reportOf = (g: G, id: string): Report => g.state.reports.find((r) => r.id === id)!
const usageOf = (g: G, id: string): TokenTally => reportOf(g, id).narration?.usage ?? { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }
const free = (text = '我抬頭看那塊霓虹招牌') => ({ kind: 'free', text })

// =================================================================================================================================
// U29：走出口換街區

const street = (id: string, name: string): SpecialMapEntry => ({
  id: `m_${id}`, kind: 'street', size: [14, 5],
  sheets: [{
    id: 'street', name, size: [14, 5],
    layout: ['##############', '#F...........#', 'E............E', '#.1........2.#', '##############'],
    cells: [{ id: 'F1', at: [1, 1], mark: 'F', name: '家' }, { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' }],
    spots: [{ id: '!1', at: [2, 3], cover: 'sparse' }, { id: '!2', at: [11, 3], cover: 'dense' }],
  }],
} as SpecialMapEntry)
const opt = (id: string, text: string) => ({ id, text, outcomes: { any: [] } })
const worldPack = (triggers: string[]): ContentPack => ({
  id: 'u29',
  content: {
    special_map: [street('a', 'A'), street('b', 'B')],
    facility_type: [{ id: 'fac_home', name: '住處' }],
    district: [{ id: 'd', name: '區', grade: 1, blocks: ['b_a', 'b_b'] }],
    block: [
      { id: 'b_a', district: 'd', name: '四號塔', kind: 'block', map: 'm_a', exits: { E2: { to: 'b_b', arrive: 'E1' } }, facilities: { F1: { type: 'fac_home', name: '主角的單位' } } },
      { id: 'b_b', district: 'd', name: '天井市場', kind: 'block', map: 'm_b', exits: { E1: { to: 'b_a', arrive: 'E2' } }, facilities: {} },
    ],
    event_scope: [{ id: 'street', triggers: { walk: 1, enter_block: 1, enter_bridge: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }],
    event: [{ id: 'ev_x', scope: 'street', triggers, text: '路上有人叫住你。', options: [opt('ok', '好。')] }],
  } as unknown as ContentPack['content'],
})
/** 站在四號塔的「主角的單位」（F1）上；起點不發觸發點（不在開局就開事件）。 */
function worldGame(triggers: string[]): G {
  const { game } = makeGame({ features: [worldFeature, directorFeature, eventRunFeature], content: [worldPack(triggers)], seed: 3, patch: { time: { day: 1, hour: 8, minute: 0 } } })
  const d = arrive(game.k, game.state, 'b_a', 'F1')
  delete d.triggers
  game.commit(d)
  return game
}
/** 地點、格子、世界畫面三邊對得上：location 的街區就是站的那一張圖的街區，世界畫面的街區與出口跟著它。 */
function consistent(g: G, block: string, name: string, exitTo: string): void {
  const at = g.state.maps.at!
  expect(g.state.location.block).toBe(block)
  expect(worldBlockAt(g.k, g.state, at.map)?.id).toBe(block)
  const w = worldView(g.k, g.state)
  expect(w.block?.id).toBe(block)
  expect(w.block?.name).toBe(name)
  expect(w.exits.map((x) => x.to)).toEqual([exitTo])
  // 畫面的格子圖畫的就是站的那一格
  expect(gridView(g.k, g.state)?.at).toEqual([at.x, at.y])
}

describe('不變式 2832：走出口換街區，接著的到達照走過去之後的狀態算（U29；dev/adr/0088 第一節）', () => {
  it('world.arrive 的 location 是出口那一格（不帶動身前站的設施）；套完之後地點、格子、世界畫面都在隔壁那一塊', () => {
    const g = worldGame(['enter_bridge'])
    expect(g.state.location).toMatchObject({ block: 'b_a', facility: 'F1' })
    const r = g.gridMove([13, 2])
    expect(r.status).toBe('applied')
    expect(r.reports.map((x) => x.action)).toEqual(['grid.move', 'world.arrive'])
    // 走路的那一份是動身前（站在設施上）；到達的那一份是出口那一格（不是 F1）
    expect(r.reports[0]!.location).toMatchObject({ block: 'b_a', facility: 'F1' })
    expect(r.reports[1]!.location).toEqual({ district: 'd', block: 'b_a' })
    consistent(g, 'b_b', '天井市場', 'b_a')
    expect(g.state.maps.at).toMatchObject({ x: 0, y: 2 })
  })

  it('路上（walk）開了事件：事件開著，人照樣到了隔壁；地點、格子、世界畫面三邊對得上', () => {
    const g = worldGame(['walk'])
    const r = g.gridMove([13, 2])
    expect(r.status).toBe('applied')
    // 0ll-F（dev/adr/0137）：走到別的地方的一步，走路與到達都提交了才結算走路那一回合，事件在到了之後開（以前是 走路 → 開事件 → 到達）
    expect(r.reports.map((x) => x.action)).toEqual(['grid.move', 'world.arrive', 'event.open'])
    expect(r.reports[1]!.location).toEqual({ district: 'd', block: 'b_a' })
    expect(r.reports[2]!.location).toEqual({ district: 'd', block: 'b_b' })
    expect(eventView(g.k, g.state)?.event).toBe('ev_x')
    consistent(g, 'b_b', '天井市場', 'b_a')
    g.commit(chooseOption(g.k, g.state, 'ok'))
    consistent(g, 'b_b', '天井市場', 'b_a')
  })

  it('一到就（enter_block）開了事件：事件在到達之後開，三邊對得上', () => {
    const g = worldGame(['enter_block'])
    const r = g.gridMove([13, 2])
    expect(r.status).toBe('applied')
    expect(r.reports.map((x) => x.action)).toEqual(['grid.move', 'world.arrive', 'event.open'])
    expect(eventView(g.k, g.state)?.event).toBe('ev_x')
    consistent(g, 'b_b', '天井市場', 'b_a')
  })

  // 一般的格子地圖：函式形式的接續收到的是套完走路之後的狀態
  const SHEET_MAP: SpecialMapEntry = {
    id: 'map_t', kind: 'test', size: [7, 3],
    sheets: [{ id: 's1', name: '測試的一層', size: [7, 3], layout: ['#######', 'E.1..2#', '#######'], cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }], spots: [{ id: '!1', at: [2, 1], cover: 'medium' }, { id: '!2', at: [5, 1], cover: 'dense' }] }],
  } as SpecialMapEntry
  const note = (summary: string): ReportDraft => ({ kind: 'system', action: 'test.note', location: {}, party: [], timeline: [], changes: [], outcome: { result: 'ok', summary } })
  const gridGame = (onEnter: (x: number) => GridEffect | void) => {
    const f: Feature = { id: 'lazy', install: (k) => k.grid.onEnter('lazy', (ctx) => onEnter(ctx.at.x)) }
    const { game } = makeGame({ content: [{ id: 'maps', content: { special_map: [SHEET_MAP] } }], features: [TEST_COMBAT, f] })
    game.enterMap('map_t')
    return game
  }

  it('GridFollowUp 的函式形式：拿到的狀態已經站在那一格；草稿形式照舊', () => {
    const g = gridGame((x) => (x === 1 ? { followUps: [(s) => note(`站在 ${s.maps.at!.x}`), note('照舊')] } : undefined))
    expect(g.state.maps.at).toMatchObject({ x: 0, y: 1 })
    const r = g.gridMove([3, 1])
    expect(r.reports.map((x) => x.outcome.summary)).toEqual([expect.stringMatching(/^走了 1 格/), '站在 1', '照舊'])
    expect(g.state.maps.at).toMatchObject({ x: 1, y: 1 })
  })

  it('函式形式只讀：直接改狀態的丟錯，整步不成立', () => {
    const g = gridGame((x) => (x === 1 ? { followUps: [(s) => { s.flags.touched = true; return note('改了') }] } : undefined))
    expect(() => g.gridMove([3, 1])).toThrow(/走地圖的接續直接改了狀態：flags/)
    expect(g.state.maps.at).toMatchObject({ x: 0, y: 1 })
    expect(g.state.flags.touched).toBeUndefined()
  })
})

// =================================================================================================================================
// U26：摘要接句子

describe('不變式 2833：行動的摘要照不變式 1252 接句子；轉折和某一行結果是同一句只寫一次（U26；dev/adr/0088 第二節）', () => {
  const BEG = { id: 'beg', owner: 'test', name: '攀談', attr: 'charm', skill: 'perform', dc: 'normal', minutes: 60, maxMinutes: 120, reportKind: 'action' } as const
  const k = createKernel([{ id: 'test_actions', install: (kk) => kk.actions.register({ ...BEG }) }])
  const state = makeState()
  const pending = prepareAction(k, state, { kind: 'beg', text: '跟她聊聊' })
  const reward = (lines: string[]): ResolvedEffects => ({ effects: [], changes: [], lines, clamps: [], errors: [] })
  const summary = (twist: string, lines: string[]) => buildActionReport(k, state, { pending, judgment: { ...fallbackJudgment(pending), twist }, reward: reward(lines) }).outcome.summary

  it('轉折和傳聞是同一句：只寫傳聞那一行，沒有「。。」', () => {
    const s = summary('巷口的販賣機會吐出舊硬幣。', ['聽到一則傳聞：巷口的販賣機會吐出舊硬幣。'])
    expect(s.split('巷口的販賣機會吐出舊硬幣')).toHaveLength(2)
    expect(s).toContain('聽到一則傳聞：巷口的販賣機會吐出舊硬幣。')
    expect(s).not.toContain('。。')
  })

  it('不同的句子都留著；沒有句號的補一個、已經有句號或刪節號的不再補', () => {
    const s = summary('她把號碼寫在杯墊上', ['拿到：現金 12', '記下了一件事：她說那個樂團早就散了…', '聽到一則傳聞：天橋下有人在賣舊晶片。'])
    expect(s.endsWith('她把號碼寫在杯墊上。拿到：現金 12。記下了一件事：她說那個樂團早就散了…聽到一則傳聞：天橋下有人在賣舊晶片。')).toBe(true)
    expect(s).not.toContain('。。')
    expect(s).not.toContain('…。')
  })

  it('沒有轉折、沒有結果：只有開頭那一句（和以前一樣）', () => {
    expect(summary('', [])).toMatch(/^.+：攀談，.+（骰 \d+，合計 -?\d+，對 DC \d+）。$/)
  })

  it('sameSentence、sentenceInLine：只比整句（去掉頭尾空白與句末標點）；「標籤：內容」比內容；片段不算', () => {
    expect(sameSentence('X。', ' X ')).toBe(true)
    expect(sameSentence('X！？', 'X')).toBe(true)
    expect(sameSentence('', '')).toBe(false)
    expect(sentenceInLine('X。', '聽到一則傳聞：X')).toBe(true)
    expect(sentenceInLine('X', 'X')).toBe(true)
    expect(sentenceInLine('販賣機', '聽到一則傳聞：巷口的販賣機會吐出舊硬幣')).toBe(false)
  })
})

// =================================================================================================================================
// #24 延續：沒寫進正文的那幾次用掉的 token

describe('不變式 2834：寫正文沒寫成、被停掉、被換掉、文字槽沒寫回去，用掉的 token 照樣記進報告（#24；dev/adr/0088 第三節）', () => {
  it('寫正文驗證不過（有用量）而失敗：報告沒有正文，narration.usage 加上那一次；logUsage 的合計跟著加', async () => {
    const { game, fake } = makeGame({ ai: { ai: 1, retry: { narrate: 0 } }, fake: { byTask: { narrate: [{ text: '' }] } } })
    const r = await game.act(free())
    expect(r.run.textDeferred).toBe(true)
    const id = r.reports[0]!.id
    const before = usageOf(game, id)
    const total = logUsage(game.state).total
    await game.textIdle()
    expect(r.run.textStatus).toBe('failed')
    expect(game.liveText(id)?.status).toBe('failed')
    expect(reportOf(game, id).narration?.text).toBeUndefined()
    const spent = inOf(fake!.requestsFor('narrate')[0]!)
    expect(spent).toBeGreaterThan(0)
    expect(usageOf(game, id)).toEqual({ ...before, input: before.input + spent })
    expect(logUsage(game.state).total.input).toBe(total.input + spent)
  })

  it('寫到一半被停掉（第一次驗證不過、第二次停在半路）：第一次的用量記進報告', async () => {
    const hold = gate()
    const { game, fake } = makeGame({ ai: { ai: 1, retry: { narrate: 1 } }, fake: { byTask: { narrate: [{ text: '' }, narrateWith(PROSE, { hold: hold.promise })] } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    const before = usageOf(game, id)
    await vi.waitFor(() => expect(fake!.requestsFor('narrate')).toHaveLength(2))
    expect(game.stopText(id)).toBe(true)
    await game.textIdle()
    expect(r.run.textStatus).toBe('cancelled')
    expect(usageOf(game, id).input).toBe(before.input + inOf(fake!.requestsFor('narrate')[0]!))
  })

  it('寫作中按重寫（被換掉的那一輪沒有 textEnd）：舊的那一輪用掉的與新的那一輪都記進報告', async () => {
    const hold = gate()
    const { game, fake } = makeGame({
      ai: { ai: 1, retry: { narrate: 1 } },
      fake: { byTask: { narrate: [{ text: '' }, narrateWith(PROSE, { hold: hold.promise }), narrateWith(PROSE_B)] } },
    })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    const before = usageOf(game, id)
    await vi.waitFor(() => expect(fake!.requestsFor('narrate')).toHaveLength(2))
    expect(game.rewriteText(id)).toBeNull()
    await game.textIdle()
    await vi.waitFor(() => expect(reportOf(game, id).narration?.text).toBe(PROSE_B))
    const reqs = fake!.requestsFor('narrate')
    expect(reqs).toHaveLength(3)
    // 第二次被停在半路（沒有用量）；第一次（驗證不過）與第三次（寫好）都算
    const after = usageOf(game, id)
    expect(after.input).toBe(before.input + inOf(reqs[0]!) + inOf(reqs[2]!))
    expect(after.output).toBeGreaterThanOrEqual(before.output + PROSE_B.length)
  })

  it('寫作中關掉 AI：正文不寫，已經用掉的照樣記', async () => {
    const hold = gate()
    const { game, fake } = makeGame({ ai: { ai: 1, retry: { narrate: 1 } }, fake: { byTask: { narrate: [{ text: '' }, narrateWith(PROSE, { hold: hold.promise })] } } })
    const r = await game.act(free())
    const id = r.reports[0]!.id
    const before = usageOf(game, id)
    await vi.waitFor(() => expect(fake!.requestsFor('narrate')).toHaveLength(2))
    game.setAiSettings({ ai: 0 })
    // 停掉之後即時正文已經清空（textIdle 不等它）：等那一輪收尾
    await vi.waitFor(() => expect(usageOf(game, id).input).toBe(before.input + inOf(fake!.requestsFor('narrate')[0]!)))
    expect(reportOf(game, id).narration?.text).toBeUndefined()
  })

  it('寫作中開新局：舊的那一局回來的用量不記到新的那一局', async () => {
    const hold = gate()
    const { game, fake } = makeGame({ ai: { ai: 1, retry: { narrate: 1 } }, fake: { byTask: { narrate: [{ text: '' }, narrateWith(PROSE, { hold: hold.promise })] } } })
    await game.act(free())
    await vi.waitFor(() => expect(fake!.requestsFor('narrate')).toHaveLength(2))
    game.newGame({ seed: 7 })
    await game.textIdle()
    expect(logUsage(game.state).total).toEqual({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0 })
  })

  const OWNER = 'av_toy'
  const TOY: Feature = {
    id: OWNER,
    install(k) {
      k.texts.define(reportProse({ id: 'av_open', owner: OWNER, describe: '一回合的一小段。', mode: 'combat_round', max: 200, context: (_s, r) => (r.action === 'av.round' ? { 回合: r.outcome.summary } : null) }))
    },
  }
  const round = (o: Partial<ReportDraft> = {}): ReportDraft => ({
    kind: 'action', action: 'av.round', location: {}, party: [], timeline: [{ layer: 'meat', text: '一拍。' }], changes: [], outcome: { result: 'ok', summary: '第一回合。' },
    texts: [{ slot: 'av_open', ref: REPORT_SELF }], ...o,
  })
  const end = (): ReportDraft => ({ kind: 'system', action: 'av.end', location: {}, party: [], timeline: [{ layer: 'meat', text: '結束。' }], changes: [foldChange('av:fight')], outcome: { result: 'ok', summary: '打完了。' } })

  it('文字槽沒寫成（驗證不過）：那一格用掉的記到那一份報告', async () => {
    const { game, fake } = makeGame({ features: [TOY], ai: { ai: 1, retry: { narrate: 0 } }, fake: { byTask: { narrate: [{ text: '' }] } } })
    const [r] = game.commit(round())
    await game.textsIdle()
    expect(reportOf(game, r!.id).narration?.text).toBeUndefined()
    expect(usageOf(game, r!.id).input).toBe(inOf(fake!.requestsFor('narrate')[0]!))
  })

  it('文字槽還在寫、那一份就被一段活動的結束收掉（戰鬥每一回合的小段）：寫好的用量記到收它的那一份（0s 長局 23,630 的缺口）', async () => {
    const hold = gate()
    const { game, fake } = makeGame({ features: [TOY], fake: { byTask: { narrate: [narrateWith(PROSE, { hold: hold.promise })] } } })
    const [r] = game.commit(round({ fold: 'av:fight' }))
    await vi.waitFor(() => expect(fake!.requestsFor('narrate')).toHaveLength(1))
    const [e] = game.commit(end())
    expect(e!.folded!.map((f) => f.id)).toEqual([r!.id])
    const total = logUsage(game.state).total
    hold.release()
    await game.textsIdle()
    const folder = reportOf(game, e!.id)
    expect(folder.narration?.text).toBeUndefined()
    const req = fake!.requestsFor('narrate')[0]!
    expect(folder.narration?.usage?.input).toBe(inOf(req))
    expect(folder.narration?.usage?.output).toBeGreaterThanOrEqual(PROSE.length)
    expect(logUsage(game.state).total.input).toBe(total.input + inOf(req))
  })
})

// =================================================================================================================================
// 回歸三項

describe('不變式 2835：judge 的 skill 寫 "none"、空字串當成不用基本功（只有一種讀法才換；dev/adr/0087 第三節的原則）', () => {
  const BEG = { id: 'beg', owner: 'test', name: '綁鞋帶', attr: 'reflex', skill: 'perform', dc: 'normal', minutes: 5, maxMinutes: 10, reportKind: 'action' } as const
  const k = createKernel([{ id: 'test_actions', install: (kk) => kk.actions.register({ ...BEG }) }])
  k.content.load('skill', [{ id: 'perform', name: '表演', attr: 'charm', desc: '演戲、偽裝、唱歌、直播。' }])
  const state = makeState()
  const pending = prepareAction(k, state, { kind: 'beg', text: '蹲下來綁好鞋帶' })
  const judge = (skill: unknown) => sanitizeJudgment(k, state, pending, { degree: pending.roll.degree, skill, dc: pending.refDc, reason: '不難。', twist: '', minutes: 5 }, { clampAsked: true })

  it('"none"（大小寫、頭尾空白不論）、空字串、只有空白、null：判定過，沒有基本功', () => {
    for (const raw of ['none', 'None', ' NONE ', '', '   ', null]) {
      const r = judge(raw)
      expect(r.errors, String(raw)).toEqual([])
      expect(r.judgment!.skill, String(raw)).toBeUndefined()
    }
  })

  it('沒寫 skill 照行動種類的；真的基本功照收；不存在的照舊是錯', () => {
    expect(judge(undefined).judgment!.skill).toBe('perform')
    expect(judge('perform').judgment!.skill).toBe('perform')
    expect(judge('nothing_here').errors[0]).toMatch(/沒有 "nothing_here" 這項基本功/)
    expect(judge(3).errors[0]).toMatch(/這項基本功/)
  })

  it('這一局真的有一項 id 叫 none 的基本功：照那一項算，不換', () => {
    const k2 = createKernel([{ id: 'test_actions', install: (kk) => kk.actions.register({ ...BEG }) }])
    k2.content.load('skill', [{ id: 'perform', name: '表演', attr: 'charm', desc: '表演。' }, { id: 'none', name: '空手', attr: 'reflex', desc: '什麼都不用。' }])
    const p2 = prepareAction(k2, state, { kind: 'beg', text: '蹲下來綁好鞋帶' })
    const r = sanitizeJudgment(k2, state, p2, { degree: p2.roll.degree, skill: 'none', dc: p2.refDc, reason: '', twist: '', minutes: 5 }, { clampAsked: true })
    expect(r.errors).toEqual([])
    expect(r.judgment!.skill).toBe('none')
  })
})

describe('不變式 2836：旗標不寫成給玩家看的一行（摘要、<results>、報告卡都不出現；變更照套；dev/adr/0088 第四節）', () => {
  it('AI 的旗標（ai:…）與內建的旗標：resolve 的 lines 沒有它們，changes 照樣有', () => {
    const k = createKernel()
    const state = makeState()
    const ctx = effectCtx(k, state, { source: 'ai' })
    const r = k.effects.resolve([{ kind: 'flag', key: 'ai:stranger_saw_notes', value: true }, { kind: 'cash', amount: 5 }], ctx)
    expect(r.errors).toEqual([])
    expect(r.changes).toContainEqual({ op: 'flag', key: 'ai:stranger_saw_notes', value: true })
    expect(r.lines.join('')).not.toMatch(/記下：|ai:/)
    expect(r.lines).toHaveLength(1)
    const b = k.effects.resolve([{ kind: 'flag', key: 'coldstore_serial', value: 1 }], effectCtx(k, state, { source: 'builtin' }))
    expect(b.changes).toEqual([{ op: 'flag', key: 'coldstore_serial', value: 1 }])
    expect(b.lines).toEqual([])
  })

  it('自由行動：算回報交了 ai: 旗標，報告的摘要與結果都沒有旗標的 id，狀態照樣記下', async () => {
    const reward = { json: { items: [{ kind: 'flag', key: 'ai:mizuki_warned_public_corridor', value: true, from: { source: 'degree' } }] } }
    const { game } = makeGame({ fake: { byTask: { reward: [reward] } } })
    const r = await game.act(free('跟美月借個東西'))
    expect(r.status).toBe('applied')
    const rep = r.reports[0]!
    expect(game.state.flags['ai:mizuki_warned_public_corridor']).toBe(true)
    expect(rep.outcome.summary).not.toMatch(/記下：|ai:/)
    expect((rep.narration?.results ?? []).join('')).not.toMatch(/記下：|ai:/)
  })
})

describe('不變式 2837：同一件事、同一個人的親密度只算一次——算關係交了，算回報給同一個人的不算（dev/adr/0088 第五節）', () => {
  const NPC = makeActor({ id: 'n1', name: '田中美月', role: 'npc', age: 26 })
  const NPCS: Feature = {
    id: 'npcs',
    install(k) {
      k.meters.define(testMeter({ kind: 'affinity', owner: 'npcs', name: '親密度', min: -100, max: 100, keyed: 'npc', cap: { down: 8, up: 8 } }))
      k.effects.register({
        kind: 'memory', owner: 'npcs',
        validate: (raw) => (typeof raw.text === 'string' && Array.isArray(raw.who) ? [] : ['text、who']),
        toChanges: (e) => [{ op: 'ext', key: 'mem', value: { text: e.text, who: e.who } }],
        describe: (e) => `記下了一件事：${String(e.text)}`,
      })
    },
  }
  const game = (reward: FakeReply, relate: FakeReply) => {
    const t = makeGame({ features: [NPCS], fake: { byTask: { reward: [reward], relate: [relate] } } })
    t.game.state.actors.n1 = structuredClone(NPC)
    return t
  }
  const REWARD = { json: { items: [{ kind: 'affinity', key: 'n1', amount: 2, from: { source: 'degree' } }, { kind: 'cash', amount: 5, from: { source: 'degree' } }] } }
  const affinityChanges = (r: Report) => r.changes.filter((c) => (c as { op: string; kind?: string }).op === 'meter' && (c as { kind?: string }).kind === 'affinity')
  const count = (s: string, part: string) => s.split(part).length - 1

  it('兩邊都給了美月 +2：只算算關係的那一筆；摘要、結果只有一行；現金照算回報的', async () => {
    const { game: g } = game(REWARD, { json: { items: [{ id: 'n1', amount: 2, memory: '露請美月幫一個小忙。' }] } })
    const r = await g.act({ kind: 'free', text: '請美月幫個小忙', target: 'n1' })
    expect(r.status).toBe('applied')
    const rep = r.reports[0]!
    expect(affinityChanges(rep)).toHaveLength(1)
    expect(g.state.meters.affinity?.n1).toBe(2)
    expect(count(rep.outcome.summary, '親密度（田中美月）：+2')).toBe(1)
    expect((rep.narration!.results ?? []).filter((l) => l.startsWith('親密度（田中美月）'))).toHaveLength(1)
    expect(rep.outcome.summary).toContain('記下了一件事：露請美月幫一個小忙。')
    expect(rep.changes).toContainEqual({ op: 'cash', delta: 5 })
  })

  it('算關係沒給美月親密度（只有記憶、或什麼都沒給）：算回報的那一筆照算', async () => {
    const { game: g } = game(REWARD, { json: { items: [{ id: 'n1', memory: '露請美月幫一個小忙。' }] } })
    const r = await g.act({ kind: 'free', text: '請美月幫個小忙', target: 'n1' })
    expect(affinityChanges(r.reports[0]!)).toHaveLength(1)
    expect(g.state.meters.affinity?.n1).toBe(2)
    expect(count(r.reports[0]!.outcome.summary, '親密度（田中美月）：+2')).toBe(1)
  })

  it('rewardAfterRelate 是純函式：算關係沒動到親密度原樣回傳同一份；拿掉時變更與那一行一起拿掉、別的不動', () => {
    const { game: g } = game(REWARD, { json: { items: [] } })
    const k = g.k
    const ctx = effectCtx(k, g.state, { source: 'builtin' })
    const reward = k.effects.resolve([{ kind: 'affinity', key: 'n1', amount: 3 }, { kind: 'cash', amount: 5 }], ctx)
    expect(rewardAfterRelate(k, g.state, reward, { changes: [], lines: [] })).toBe(reward)
    expect(rewardAfterRelate(k, g.state, reward, undefined)).toBe(reward)
    const rel = k.effects.resolve([{ kind: 'affinity', key: 'n1', amount: 1 }], ctx)
    const out = rewardAfterRelate(k, g.state, reward, { changes: rel.changes, lines: rel.lines })
    expect(out.effects.map((e) => e.kind)).toEqual(['cash'])
    expect(out.changes).toEqual(reward.changes.filter((c) => (c as { op: string }).op !== 'meter'))
    expect(out.lines).toEqual(reward.lines.filter((l) => !l.startsWith('親密度')))
    expect(reward.effects).toHaveLength(2)
  })
})
