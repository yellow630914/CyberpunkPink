// v0.1.6 的 S1（dev/work/fix-v016.md；l9-l12-verify-A.md）：功能這一側給 AI 的字。
//   任務：找人談帶視窗的字（0004）、再試寫第幾次；事件：在場的對手（⑤g）；中間人：開場帶他本人、骨架寫名字（0009）、簡報不帶別件委託（②）；記憶：對象之外的人最多兩筆（⑤i）。
import { describe, expect, it } from 'vitest'
import type { AiRequest, ContentPack, Feature, Report, ReportDraft } from '../../src'
import { goodReply, modeLine, sectionOf } from '../../src'
import { PROMPT_DEFAULTS } from '../../data'
import { directorFeature, eventRunFeature } from '../../src/features/director'
import { accept, board } from '../../src/features/fixer'
import { npcsFeature, recallForAi } from '../../src/features/npcs'
import { actNode, questFeature, storyFlag, talkQuest } from '../../src/features/quest'
import { arrive } from '../../src/features/world'
import { characterFeature } from '../../src/features/character'
import { deckFeature, equipDraft, installDraft, removeDraft } from '../../src/features/deck'
import { FIXER, STRONG_PC, TEST_COMBAT, makeActor, makeGame, makeWorldGame } from '../../src/testkit'

type Rec = Record<string, any>
const byMode = (reqs: AiRequest[], mode: string) => reqs.filter((r) => sectionOf(r, 'mode') === modeLine(mode))
const prose = { byTask: { narrate: Array.from({ length: 10 }, () => (req: AiRequest) => goodReply(req)) } }

describe('任務', () => {
  const HOME = { where: 'block', block: 'blk_home' }
  const INERT = { validate: () => [] as string[] }
  const STUBS: Feature = {
    id: 's1_stubs',
    install(k) {
      for (const kind of ['block', 'district', 'enemy', 'commission']) k.content.defineKind({ kind, owner: 's1_stubs', ...INERT })
      k.conditions.register({ kind: 'npc_here', owner: 's1_stubs', ...INERT, test: (c, { state }) => state.ext.t_here === c.npc })
    },
  }
  const QUEST = {
    id: 'fx_t', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'block', block: 'blk_home' },
    nodes: [
      { id: 'hold', title: '撐住連線', kind: 'check', at: HOME, check: { skill: 'persuade', attr: 'charm', dc: 100 }, success: { set_flags: ['fx_held'] } },
      { id: 'talk', title: '回報', kind: 'story', at: { where: 'npc', npc: 'npc_lian' }, requires: { flags: ['fx_talk'] }, text: '連把杯子推過來，等你開口。', success: { complete: true } },
    ],
    endings: [{ id: 'done', title: '完成' }],
  }
  const rig = () => {
    const g = makeGame({
      features: [STUBS, questFeature, TEST_COMBAT], seed: 3,
      content: [{ id: 's1_quest', content: { npc: [{ id: 'npc_lian', name: '連' }], block: [{ id: 'blk_home', name: '老街' }], district: [{ id: 'd_old', name: '舊城' }], skill: [{ id: 'persuade', name: '說服', attr: 'charm', desc: '說服。' }], quest: [QUEST] } } as unknown as ContentPack],
    }).game
    g.state.location = { district: 'd_old', block: 'blk_home' } as never
    const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_t' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
    expect(r.errors).toEqual([])
    g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } })
    return g
  }
  it('同一步再試一次：第二次起寫第幾次（L11：撐住連線擲了五次，每一次的紀錄與請求都一樣）', () => {
    const g = rig()
    g.launch('quest', { quest: 'fx_t', node: 'hold' })
    const says = Array.from({ length: 3 }, () => { const [r] = g.commit(actNode(g.k, g.state, undefined)); expect(r!.outcome.result).toBe('retry'); return r!.outcome.summary })
    expect(says[0]).toContain('這一次沒成功')
    expect(says[1]).toContain('第 2 次沒成功')
    expect(says[2]).toContain('第 3 次沒成功')
  })
  it('找人談任務：同時打開的那個視窗的字放進 narration.story，寫正文看得到（L12 0004）', () => {
    const g = rig()
    g.state.flags[storyFlag('fx_talk')] = true
    g.state.ext.t_here = 'npc_lian'
    const d = talkQuest(g.k, g.state, 'fx_t')
    expect(d.launch).toEqual([expect.objectContaining({ kind: 'quest', setup: { quest: 'fx_t', node: 'talk' } })])
    expect((d.narration as Rec | undefined)?.story).toEqual([expect.stringContaining('連把杯子推過來，等你開口。')])
  })
})

describe('事件的開頭：在場的對手（⑤g）', () => {
  const opt = (id: string, any: Rec[] = []): Rec => ({ id, text: `選項${id}。`, outcomes: { any } })
  const fight = (faction: string, n = 1): Rec => ({ kind: 'fight', faction, ranks: Array.from({ length: n }, () => 'minion') })
  const event = (id: string, options: Rec[]): Rec => ({ id, scope: 'street', triggers: ['enter_block'], text: '幾個人擋住了去路。', options })
  const PACK = {
    id: 's1_events', content: {
      faction: [{ id: 'chrome', name: '無宿眾', short: '無宿眾', class: 'street' }, { id: 'nora', name: '野良', short: '野良', class: 'street' }],
      event_scope: [{ id: 'street', triggers: { enter_block: 1 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }],
      event: [event('ev_toll', [opt('o1'), opt('o2', [fight('chrome', 2)])]), event('ev_two', [opt('o1', [fight('chrome')]), opt('o2', [fight('nora')])]), event('ev_none', [opt('o1')])],
    },
  } as unknown as ContentPack
  const reportFor = async (id: string): Promise<Rec> => {
    const { game, fake } = makeGame({ features: [directorFeature, eventRunFeature, TEST_COMBAT], content: [PACK], seed: 7, fake: prose as never })
    game.launch('event', { event: id }, { by: 'caller', ref: 'x1' })
    await game.textsIdle()
    return JSON.parse(sectionOf(byMode(fake!.requestsFor('narrate'), 'event_open')[0]!, 'report')!)
  }
  it('選了就開打的選項寫了勢力：帶一句「某勢力 N 人」；兩個選項打的不是同一邊、沒有開打的選項：不帶', async () => {
    expect(await reportFor('ev_toll')).toEqual({ 開頭: '幾個人擋住了去路。', 在場的對手: '無宿眾 2 人' })
    expect(await reportFor('ev_two')).toEqual({ 開頭: '幾個人擋住了去路。' })
    expect(await reportFor('ev_none')).toEqual({ 開頭: '幾個人擋住了去路。' })
  })
})

describe('中間人', () => {
  const rig = () => {
    const t = makeWorldGame({ seed: 6, pc: STRONG_PC, patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 500, cash: 1000 } }, fake: prose as never })
    t.game.commit(arrive(t.game.k, t.game.state, 'tw_market', 'E1'))
    return { ...t, row: board(t.game.k, t.game.state, FIXER).offers[0]! }
  }
  it('開場的 <report> 帶中間人本人，場景層才有他的外觀', async () => {
    const { game, fake, row } = rig()
    const [r] = game.commit(accept(game.k, game.state, { id: row.id, fixer: FIXER }, { pay: 'cash' })) as Report[]
    await game.textsIdle()
    expect(r!.action).toBe('fixer.accept')
    expect(JSON.parse(sectionOf(byMode(fake!.requestsFor('narrate'), 'pitch')[0]!, 'report')!).people).toEqual([{ id: 'npc_tw_fixer', name: '中間人老周' }])
  })
  it('委託內容的骨架：勢力與區寫名字，不寫代號（0009）', async () => {
    const { game, fake, row } = rig()
    await game.readForm('commission_gen', { fixer: FIXER, offer: row.id })
    const sk = JSON.parse(sectionOf(fake!.requestsFor('commission_gen')[0]!, 'skeleton')!) as Rec
    const c = row.offer.commission as Rec
    const f = game.k.content.get('faction', c.target_faction) as Rec
    expect(sk['勢力']).toBe(f.short ?? f.name)
    expect(sk['區']).toBe((game.k.content.get('district', c.district) as Rec).name)
    expect([sk['勢力'], sk['區']]).not.toContain(c.target_faction)
  })
  it('簡報的配方與規則不再帶手上別件委託（②）', () => {
    const t = (PROMPT_DEFAULTS.tasks as Rec[]).find((x) => x.task === 'commission_gen')!
    expect((t.recipe as Rec[]).map((r) => r.kind)).not.toContain('commission')
    expect(JSON.stringify(t.sections)).not.toContain('同一件事')
  })
})

describe('給 AI 的記憶（⑤i）', () => {
  it('有正在談的人時，和他無關的最多兩筆；沒有對象時照舊', () => {
    const NPCS = [{ id: 'npc_pal', name: '燈', kind: 'citizen' }, { id: 'npc_bar', name: '卡門', kind: 'citizen' }]
    const g = makeGame({ features: [npcsFeature], content: [{ id: 's1_mem', content: { npc: NPCS } } as never], actors: NPCS.map((n) => makeActor({ id: n.id, name: n.name, role: 'npc' })), patch: { time: { day: 14, hour: 12, minute: 0 } } }).game
    const draft = (changes: Rec[]): ReportDraft => ({ kind: 'system', action: 'x', location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '一件事。' } }) as unknown as ReportDraft
    g.commit(draft(NPCS.map((n) => ({ op: 'npcs.meet', npc: n.id, time: { day: 1, hour: 8, minute: 0 } }))))
    g.state.party = [g.state.pc!, 'npc_pal']
    g.commit(draft([['npc_bar', '卡門的事'] as const, ...Array.from({ length: 6 }, (_, i) => ['npc_pal', `燈${i}`] as const)].map(([who, text], i) => ({ op: 'npcs.memory.add', at: { day: 10, hour: 8, minute: i }, who: [who], text, weight: 2 }))))
    const got = recallForAi(g.k, g.state, { who: ['npc_bar', g.state.pc!, 'npc_pal'] })
    expect(got.filter((m) => m.who.includes('npc_bar'))).toHaveLength(1)
    expect(got.filter((m) => !m.who.includes('npc_bar'))).toHaveLength(2)
    expect(recallForAi(g.k, g.state, { who: [g.state.pc!, 'npc_pal'] }).length).toBeGreaterThan(2)
  })
})

describe('甲板的裝卸（L12 0585）', () => {
  it('結果寫明是裝在甲板上、從甲板卸下', () => {
    const PACK = { id: 's1_deck', content: { deck: [{ id: 'dk_a', name: '甲', desc: '甲。', grade: 2, slots: 4, firewall: 12, legal: 'free' }], construct: [{ id: 'cs_spoof', class: 'defense', name: '假訊號塗裝', grade: 1, legal: 'free', guard: 1 }] } } as unknown as ContentPack
    const g = makeGame({ features: [characterFeature, deckFeature, TEST_COMBAT], content: [PACK], seed: 1, patch: { inventory: [{ id: 'dk_a', qty: 1, data: { uid: 'D1' } }, { id: 'cs_spoof', qty: 1 }] as never } }).game
    g.commit(equipDraft(g.k, g.state, 'pc', 'D1'))
    expect(g.commit(installDraft(g.k, g.state, 'pc', 'cs_spoof'))[0]!.outcome.summary).toBe('在甲板裝上假訊號塗裝。')
    expect(g.commit(removeDraft(g.k, g.state, 'pc', 'cs_spoof'))[0]!.outcome.summary).toBe('從甲板卸下假訊號塗裝。')
  })
})
