// 驗收測試：dev/work/M7-ai-wiring-a.md（cpp-feature）。不變式 1623～1627。
// 規格：AI_TASKS 3.12（第 2 步）、3.14（前半第 2 步）、3.17（第 2、4 步）、4.3 節；PROMPTS 3.2、5.2、5.7 節；dev/adr/0027 第三、七節。
// 核心那一半已經做好（tests/shell/M7-ai-wiring.test.ts）：散文槽 reportProse、代辦的 REPORT_SELF、讀表 Game.readForm、注入配方的資料種類 k.prompts.data。
// 這一張只接功能：事件的開頭（director）、戰敗的前半段（defeat）、中間人的開場與委託的內容（fixer）、委託的資料種類（fixer）。
// AI 用假的服務商；只驗格式、範圍與接線，不驗字的內容、不比對詞表。
// 做完把這個檔搬到 engine/tests/features/M7-ai-wiring-a.test.ts（import 的相對路徑不變）。

import { describe, expect, it } from 'vitest'
import type { AiRequest, ContentPack, Feature, FormOut, Report } from '../../src'
import { goodReply, modeLine, sectionOf } from '../../src'
import { directorFeature, eventRunFeature } from '../../src/features/director'
import { defeatFeature } from '../../src/features/defeat'
import { accept, board, drop, jobsOf } from '../../src/features/fixer'
import type { Job } from '../../src/features/fixer'
import { arrive } from '../../src/features/world'
import { BATTLE_SETUPS, FIXER, STRONG_PC, TEST_COMBAT, makeActor, makeGame, makeWorldGame, observed, playOut } from '../../src/testkit'

type Rec = Record<string, any>

/** 假的服務商：寫正文照 <mode> 回指定的字（散文槽），其餘照自動的合格回應。 */
const prose = (texts: Record<string, string>, delayMs?: number) => ({
  byTask: {
    narrate: Array.from({ length: 40 }, () => (req: AiRequest) => {
      const m = Object.keys(texts).find((id) => sectionOf(req, 'mode') === modeLine(id))
      return m ? { text: `${texts[m]}\n<covered></covered>`, ...(delayMs ? { delayMs } : {}) } : goodReply(req)
    }),
  },
})
const byMode = (reqs: AiRequest[], mode: string) => reqs.filter((r) => sectionOf(r, 'mode') === modeLine(mode))
const reportOf = (state: { reports: Report[] }, id: string) => state.reports.find((r) => r.id === id)!
const ofType = (events: Array<{ type: string; data: unknown }>, type: string) => events.filter((e) => e.type === type).map((e) => e.data as Rec)

// =================================================================================================================================
// 事件：director
// =================================================================================================================================

/** 登場的人：event 的 cast 寫 { role, npc: 'npc_ann' } 時回答安。 */
const castStub: Feature = {
  id: 'cast_stub',
  install(k) {
    k.hooks.on('director.cast', 'cast_stub', ({ spec }) => (spec.npc === 'npc_ann' ? { actor: 'npc_ann', changes: [{ op: 'actor.add', actor: makeActor({ id: 'npc_ann', name: '安', role: 'npc' }) }] } : undefined))
  },
}
const opt = (id: string, text: string): Rec => ({ id, text, outcomes: { any: [] } })
const EVENTS: Rec[] = [
  { id: 'ev_door', scope: 'street', triggers: ['enter_block'], text: '一個人擋住了去路。', options: [opt('o1', '走開。'), opt('o2', '問他要幹嘛。')] },
  { id: 'ev_ann', scope: 'street', triggers: ['enter_block'], text: '安在巷口等你。', cast: [{ role: 'a', npc: 'npc_ann' }], options: [opt('o1', '過去。')] },
  { id: 'ev_room', scope: 'street', triggers: ['enter_block'], text: '包廂的門開著。', adult: true, options: [opt('o1', '進去。')] },
]
const EVENT_PACK: ContentPack = {
  id: 'ai_wiring_a_events',
  content: { event_scope: [{ id: 'street', triggers: { enter_block: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }], event: EVENTS } as unknown as ContentPack['content'],
}
const eventGame = (o: { fake?: unknown; ai?: Rec } = {}) => makeGame({
  features: [directorFeature, eventRunFeature, castStub], content: [EVENT_PACK], seed: 7,
  ...(o.fake ? { fake: o.fake as never } : {}), ...(o.ai ? { ai: o.ai as never } : {}),
})
const openEvent = (g: ReturnType<typeof eventGame>['game'], event: string, extra: Rec = {}): Report => {
  const out = g.launch('event', { event, ...extra }, { by: 'caller', ref: 'x1' })
  const r = (Array.isArray(out) ? out : (out as Rec).reports as Report[]).find((x) => x.action === 'event.open')
  if (!r) throw new Error('沒有 event.open')
  return r
}

describe('不變式 1623：事件的開頭由 AI 改寫（director 的散文槽 event_open）', () => {
  it('登記：event_open 是 director 的散文槽，走寫正文的 event_open 模式，最多 600 字', () => {
    const { game } = eventGame()
    const slot = game.k.texts.get('event_open')
    expect(slot).toBeDefined()
    expect(slot).toMatchObject({ owner: 'director', narrate: { mode: 'event_open' }, limits: { text: { max: 600 } } })
  })

  it('event.open 宣告 texts [{ slot: event_open, ref: 自己的 id }]；回來之後那一份的正文是 AI 寫的，摘要、時間軸、回退步數都不動', async () => {
    const { game, fake } = eventGame({ fake: prose({ event_open: '雨裡，有個人站在你和巷口之間。' }) })
    const r = openEvent(game, 'ev_door')
    expect(r.texts).toEqual([{ slot: 'event_open', ref: r.id }])
    const steps = game.undo.size
    const before = { summary: r.outcome.summary, timeline: structuredClone(r.timeline) }
    await game.textsIdle()
    const now = reportOf(game.state, r.id)
    expect(now.narration?.text).toBe('雨裡，有個人站在你和巷口之間。')
    expect(now.outcome.summary).toBe(before.summary)
    expect(now.timeline).toEqual(before.timeline)
    expect(game.undo.size).toBe(steps)
    const req = byMode(fake!.requestsFor('narrate'), 'event_open')
    expect(req).toHaveLength(1)
    // <report>：模板的開頭；沒有登場的人時不帶那個鍵
    expect(JSON.parse(sectionOf(req[0]!, 'report')!)).toEqual({ 開頭: '一個人擋住了去路。' })
    expect(req[0]!.adult).toBeFalsy()
  })

  it('有登場的人：<report> 多 people（id 與名字；場景層照它挑人；L9 ⑤a）', async () => {
    const { game, fake } = eventGame({ fake: prose({ event_open: '安靠在牆上。' }) })
    openEvent(game, 'ev_ann')
    await game.textsIdle()
    expect(JSON.parse(sectionOf(byMode(fake!.requestsFor('narrate'), 'event_open')[0]!, 'report')!)).toEqual({ 開頭: '安在巷口等你。', people: [{ id: 'npc_ann', name: '安' }] })
  })

  it('成人的事件（adult: true）走成人路由', async () => {
    const { game, fake } = eventGame({ fake: prose({ event_open: '門縫裡有光。' }) })
    openEvent(game, 'ev_room')
    await game.textsIdle()
    expect(byMode(fake!.requestsFor('narrate'), 'event_open')[0]!.adult).toBe(true)
  })

  it('setup 寫 ai_open: false 的不宣告 texts；AI 關著不發請求、那一份沒有正文（畫面照舊顯示摘要）', async () => {
    const off = eventGame({ fake: prose({ event_open: '不該出現。' }) })
    const r = openEvent(off.game, 'ev_door', { ai_open: false })
    expect(r.texts).toBeUndefined()
    await off.game.textsIdle()
    expect(byMode(off.fake!.requestsFor('narrate'), 'event_open')).toHaveLength(0)

    const noAi = eventGame()
    const r2 = openEvent(noAi.game, 'ev_door')
    expect(r2.texts).toEqual([{ slot: 'event_open', ref: r2.id }])
    await noAi.game.textsIdle()
    expect(reportOf(noAi.game.state, r2.id).narration?.text).toBeUndefined()
  })
})

// =================================================================================================================================
// 戰敗：defeat
// =================================================================================================================================

const enemyStub: Feature = { id: 'enemy_stub', install: (k) => k.content.defineKind({ kind: 'enemy', owner: 'enemy_stub', validate: () => [] }) }
const DEFEAT_PACK: ContentPack = {
  id: 'ai_wiring_a_defeat',
  content: {
    faction: [{ id: 'hizakura', name: '緋櫻重工', short: '緋櫻', class: 'corp' }],
    event_scope: [{ id: 'street', triggers: { enter_block: 1 } }],
    enemy: [{ id: 'en_plain', name: '保全', faction: 'hizakura', kind: 'human' }],
    defeat_event: [{
      id: 'df_generic', name: 'df_generic', kind: 'generic', factions: [], default: true, fails_commission: false,
      versions: { default: { text: '你醒來的時候人在別的地方。', stages: [{ options: [opt('o1', '繼續。')] }] } },
    }],
  } as unknown as ContentPack['content'],
}
async function loseGame(o: { fake?: unknown } = {}) {
  const { game, fake } = makeGame({
    features: [defeatFeature, TEST_COMBAT, directorFeature, eventRunFeature, enemyStub], content: [DEFEAT_PACK], seed: 2,
    pc: { gender: 'female', skills: { composure: 1 } }, patch: { money: { cred: 0, cash: 2000 }, time: { day: 3, hour: 10, minute: 0 } },
    ...(o.fake ? { fake: o.fake as never } : {}),
  })
  game.startBattle(BATTLE_SETUPS.hopeless())
  playOut(game)
  const { reports } = await game.finishBattle()
  return { game, fake, reports }
}

describe('不變式 1626：戰敗的前半段由 AI 寫（defeat 的散文槽 defeat_cliffhanger）；戰敗事件自己的開頭不再改寫', () => {
  it('登記：defeat_cliffhanger 是 defeat 的散文槽，走 defeat_cliffhanger 模式，最多 600 字', () => {
    const { game } = makeGame({ features: [defeatFeature, TEST_COMBAT, directorFeature, eventRunFeature, enemyStub], content: [DEFEAT_PACK] })
    expect(game.k.texts.get('defeat_cliffhanger')).toMatchObject({ owner: 'defeat', narrate: { mode: 'defeat_cliffhanger' }, limits: { text: { max: 600 } } })
  })

  it('defeat.pending 宣告 texts；回來之後它的正文是 AI 寫的，結果那幾行不動；戰敗事件的 event.open 不宣告（setup 帶 ai_open: false）', async () => {
    const { game, fake, reports } = await loseGame({ fake: prose({ defeat_cliffhanger: '燈一盞一盞熄掉，有人蹲下來看你。', event_open: '不該出現。' }) })
    const pending = reports.find((r) => r.action === 'defeat.pending')!
    const open = reports.find((r) => r.action === 'event.open')!
    expect(pending.texts).toEqual([{ slot: 'defeat_cliffhanger', ref: pending.id }])
    expect(open.texts).toBeUndefined()
    const results = structuredClone(pending.narration?.results ?? [])
    await game.textsIdle()
    const now = reportOf(game.state, pending.id)
    expect(now.narration?.text).toBe('燈一盞一盞熄掉，有人蹲下來看你。')
    expect(now.narration?.results ?? []).toEqual(results)
    expect(byMode(fake!.requestsFor('narrate'), 'event_open')).toHaveLength(0)
    const req = byMode(fake!.requestsFor('narrate'), 'defeat_cliffhanger')
    expect(req).toHaveLength(1)
    expect(JSON.parse(sectionOf(req[0]!, 'report')!)).toMatchObject({ 開頭: '你醒來的時候人在別的地方。' })
  })

  it('AI 關著：不發請求；defeat.pending 照舊（沒有正文，畫面顯示摘要）', async () => {
    const { game, reports } = await loseGame()
    const pending = reports.find((r) => r.action === 'defeat.pending')!
    expect(pending.texts).toEqual([{ slot: 'defeat_cliffhanger', ref: pending.id }])
    await game.textsIdle()
    expect(reportOf(game.state, pending.id).narration?.text).toBeUndefined()
  })
})

// =================================================================================================================================
// 委託：fixer
// =================================================================================================================================

function fixerGame(o: { fake?: unknown; ai?: Rec; seed?: number } = {}) {
  const t = makeWorldGame({
    seed: o.seed ?? 6, pc: STRONG_PC, patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 500, cash: 1000 } },
    ...(o.fake ? { fake: o.fake as never } : {}), ...(o.ai ? { ai: o.ai as never } : {}),
  })
  t.game.commit(arrive(t.game.k, t.game.state, 'tw_market', 'E1'))
  const row = board(t.game.k, t.game.state, FIXER).offers[0]
  if (!row) throw new Error('桌上沒有委託')
  return { ...t, row }
}
const CTX = (row: { id: string }) => ({ fixer: FIXER, offer: row.id })
const jobOf = (state: Parameters<typeof jobsOf>[0], id: string): Job => jobsOf(state).find((j) => j.id === id)!

describe('不變式 1624：中間人的開場 commission_pitch（fixer 的散文槽）', () => {
  it('登記：commission_pitch 是 fixer 的散文槽，走 pitch 模式，最多 400 字', () => {
    const { game } = fixerGame()
    expect(game.k.texts.get('commission_pitch')).toMatchObject({ owner: 'fixer', narrate: { mode: 'pitch' }, limits: { text: { max: 400 } } })
  })

  it('fixer.accept 宣告 texts；回來之後那一份有正文，結果那幾行不動；<report> 是中間人（與他本人）、委託的標題與簡報', async () => {
    const { game, fake, row } = fixerGame({ fake: prose({ pitch: '她把一張卡推過來，笑得很淡。' }) })
    const [r] = game.commit(accept(game.k, game.state, { id: row.id, fixer: FIXER }, { pay: 'cash' }))
    expect(r!.action).toBe('fixer.accept')
    expect(r!.texts).toEqual([{ slot: 'commission_pitch', ref: r!.id }])
    const results = structuredClone(r!.narration?.results ?? [])
    await game.textsIdle()
    const now = reportOf(game.state, r!.id)
    expect(now.narration?.text).toBe('她把一張卡推過來，笑得很淡。')
    expect(now.narration?.results).toEqual(results)
    const job = jobOf(game.state, row.id)
    const req = byMode(fake!.requestsFor('narrate'), 'pitch')
    expect(req).toHaveLength(1)
    expect(JSON.parse(sectionOf(req[0]!, 'report')!)).toEqual({ 中間人: board(game.k, game.state, FIXER).name, 委託: job.title, 簡報: job.brief, people: [{ id: job.npc, name: '中間人老周' }] })
  })

  it('等的時候委託被放棄了：不寫（text.skip gone）', async () => {
    const { game, row } = fixerGame({ fake: prose({ pitch: '慢的一段。' }, 40) })
    const { events } = await observed(game, async () => {
      const [r] = game.commit(accept(game.k, game.state, { id: row.id, fixer: FIXER }, { pay: 'cash' }))
      game.commit(drop(game.k, game.state, row.id))
      await game.textsIdle()
      return r
    })
    const skips = ofType(events, 'text.skip').filter((e) => e.slot === 'commission_pitch')
    const drops = ofType(events, 'text.drop').filter((e) => e.slot === 'commission_pitch')
    expect(skips.length + drops.length).toBeGreaterThan(0)
    expect(game.state.reports.find((x) => x.action === 'fixer.accept')!.narration?.text).toBeUndefined()
  })
})

describe('不變式 1625：委託的內容 commission_gen（fixer 的讀表；接案時帶 gen）', () => {
  it('登記：fixer 的表（分組 pr、大小 M、submit_commission），只能讀（沒有 apply）；註冊成自己的 AI 任務', () => {
    const { game } = fixerGame()
    const def = game.k.forms.get('commission_gen')
    expect(def).toMatchObject({ owner: 'fixer', group: 'pr', size: 'M', submit: 'submit_commission' })
    expect(def!.apply).toBeUndefined()
    expect(game.tasks.get('commission_gen')).toBeDefined()
  })

  it('欄位：title（≤24 字）、brief（≤300 字）、stages（列數＝這件委託的階段數；每列 name ≤16、line ≤60）', () => {
    const { game, row } = fixerGame()
    const f = game.k.forms.get('commission_gen')!.fields(game.state, CTX(row)) as Rec
    const n = row.offer.commission.stages.length
    expect(f.title).toMatchObject({ type: 'text', max: 24 })
    expect(f.brief).toMatchObject({ type: 'text', max: 300 })
    expect(f.stages).toMatchObject({ type: 'rows', min: n, max: n, of: { name: { type: 'text', max: 16 }, line: { type: 'text', max: 60 } } })
    expect(Object.keys(f).sort()).toEqual(['brief', 'stages', 'title'])
  })

  it('AI 關著：readForm 回 fallback（null）、不發請求；不在桌上的委託 input 是 null', async () => {
    const { game, row } = fixerGame({ fake: true, ai: { ai: 0 } })
    expect(await game.readForm('commission_gen', CTX(row))).toEqual({ value: null, source: 'fallback' })
    const def = game.k.forms.get('commission_gen')!
    expect(def.input(game.state, { fixer: FIXER, offer: 'no_such_offer' })).toBeNull()
  })

  it('AI 開著：請求帶 <skeleton>、<fixer>、<template>（模板的標題與簡報原樣）；交回來的過得了表', async () => {
    const { game, fake, row } = fixerGame({ fake: true })
    const out = await game.readForm('commission_gen', CTX(row))
    expect(out.source).toBe('ai')
    expect(game.k.forms.check(game.k.forms.get('commission_gen')!, game.state, CTX(row), out.value).problems).toEqual([])
    const req = fake!.requestsFor('commission_gen')[0]!
    expect(sectionOf(req, 'skeleton')).toBeTruthy()
    expect(sectionOf(req, 'fixer')).toBeTruthy()
    expect(sectionOf(req, 'template')).toContain(row.offer.title)
  })

  it('接案帶 gen：標題、簡報、各階段的名字（commission.stages[].name）與說明（job.stage_lines）換成 AI 寫的；其餘（報酬、付法、未知、詞條、委託的其他欄位）和不帶 gen 一樣', () => {
    const plainGame = fixerGame()
    plainGame.game.commit(accept(plainGame.game.k, plainGame.game.state, { id: plainGame.row.id, fixer: FIXER }, { pay: 'cash' }))
    const plain = jobOf(plainGame.game.state, plainGame.row.id)

    const { game, row } = fixerGame()
    const n = row.offer.commission.stages.length
    const gen: FormOut = { title: '霓虹下的交貨', brief: '玩家看得到的簡報：一批貨要從碼頭搬到塔下。', stages: Array.from({ length: n }, (_, i) => ({ name: `第${i + 1}段`, line: `第 ${i + 1} 段的說明。` })) }
    const [r] = game.commit(accept(game.k, game.state, { id: row.id, fixer: FIXER }, { pay: 'cash', gen } as never))
    const job = jobOf(game.state, row.id)
    expect(job.title).toBe('霓虹下的交貨')
    expect(job.brief).toBe(gen.brief)
    expect(job.commission.stages.map((s) => s.name)).toEqual((gen.stages as Rec[]).map((s) => s.name))
    expect((job as Rec).stage_lines).toEqual((gen.stages as Rec[]).map((s) => s.line))
    expect(r!.narration!.results![0]).toContain('「霓虹下的交貨」')
    const strip = (j: Job) => ({ ...j, title: '', brief: '', stage_lines: undefined, commission: { ...j.commission, name: '', stages: j.commission.stages.map(({ name: _n, line: _l, ...s }: { name?: string; line?: string; faces: Record<string, unknown> }) => s) } }) // 0ew-3：gen 也寫進委託名與各段 line
    expect(strip(job)).toEqual(strip(plain))
  })

  it('gen 過不了這張表（標題太長、列數不對、不是物件）：照模板接，不丟錯', () => {
    const plainGame = fixerGame()
    plainGame.game.commit(accept(plainGame.game.k, plainGame.game.state, { id: plainGame.row.id, fixer: FIXER }, { pay: 'cash' }))
    const plain = jobOf(plainGame.game.state, plainGame.row.id)
    expect(plainGame.game.k.forms.get('commission_gen')).toBeDefined()
    const n = plainGame.row.offer.commission.stages.length
    const rows = (m: number) => Array.from({ length: m }, () => ({ name: '一段', line: '說明。' }))
    for (const gen of [{ title: '長'.repeat(25), brief: '簡報。', stages: rows(n) }, { title: '標題', brief: '簡報。', stages: rows(n + 1) }, 'not a form', null]) {
      const { game, row } = fixerGame()
      expect(() => game.commit(accept(game.k, game.state, { id: row.id, fixer: FIXER }, { pay: 'cash', gen } as never))).not.toThrow()
      expect(jobOf(game.state, row.id)).toEqual(plain)
    }
  })
})

describe('不變式 1627：fixer 的注入配方資料種類 commission（手上的委託）', () => {
  it('登記：commission（fixer）；沒有手上的委託是空的；接了之後一件一行、帶標題', () => {
    const { game, row } = fixerGame()
    const def = game.k.prompts.data.get('commission')
    expect(def).toMatchObject({ owner: 'fixer' })
    const q = { task: 'narrate', target: 'narrate', who: [], adult: false, scan: '' }
    expect(def!.rows(game.state, q)).toEqual([])
    game.commit(accept(game.k, game.state, { id: row.id, fixer: FIXER }, { pay: 'cash' }))
    const rows = def!.rows(game.state, q)
    expect(rows).toHaveLength(1)
    expect(rows[0]).toContain(jobOf(game.state, row.id).title)
  })
})
