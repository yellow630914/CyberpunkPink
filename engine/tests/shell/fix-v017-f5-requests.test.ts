// v0.1.7 F5（dev/work/fix-v017-waves.md；B1、B4、B5、B9、B15、決定 18、20）：送給 AI 的請求。不變式 4841～4847
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AiRequest, ReportDraft } from '../../src'
import { Game, toMinutes } from '../../src'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { meetNpc } from '../../src/features/npcs'
import { QUEST_ACTIVITY, questHere } from '../../src/features/quest'
import { readStore, storeChange } from '../../src/features/quest/model'
import { autoDraft, startStory } from '../../src/features/quest/triggers'
import { castOfReport, lineOfReport } from '../../src/shell/ai/flow'
import { FakeProvider } from '../../src/shell/ai/fakeProvider'
import { recipeData } from '../../src/shell/ai/recipe'
import { narrateInputOf } from '../../src/shell/narrated'
import { makeActor } from '../../src/testkit'

type Rec = Record<string, any>
const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const C = FORMAL.content
const loreOf = (name: string): Rec => C.lore_entry!.find((e) => /^lore_(npc|wild)/.test(e.id) && e.key[0] === name)!
const MATES = ['npc_xiaomai', 'npc_mashiro', 'npc_ray']

const STREET = { id: 'f5_street', kind: 'block', size: [9, 3], sheets: [{ id: 's', name: '街', size: [9, 3], layout: ['#########', 'E.......#', '#########'], cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }] }] }
const LINE = {
  id: 'fx_f5s', title: '測試線', summary: '一條測試用的線。', line: 'fixer', tags: ['female_partner'], start: { kind: 'auto' },
  nodes: [{ id: 'a', title: '見面', kind: 'choice', options: [
    { label: '甲', adult_scene: { when: 'always', gate: 'ai', nature: 'mutual', role: 'guest', goal: 'none', circles: [['$pc', 'npc_monroe']] }, success: { complete: true } },
    { label: '乙', adult_scene: { when: 'always', gate: 'ai', nature: 'mutual', role: 'guest', goal: 'none', circles: [['$pc', 'npc_monroe']] }, success: { complete: true } },
  ] }],
}
const setup = (party: string[] = []): Game => {
  const fake = new FakeProvider()
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }, { id: 'f5', content: { special_map: [STREET], quest: [LINE] } }] as never, strict: true, ai: { ai: 1 }, fakeProvider: fake, promptDefaults: PROMPT_DEFAULTS } as never)
  ;(g as unknown as Rec).__fake = fake
  g.newGame({ seed: 7 })
  g.state.actors.pc = makeActor({ id: 'pc', role: 'pc', name: '露' })
  g.state.pc = 'pc'
  for (const id of party) g.commit(meetNpc(g.k, g.state, id))
  g.state.party = ['pc', ...party]
  return g
}
const start = (q: Rec): ReportDraft => ({
  kind: 'event', action: 'quest.start', location: {}, actor: 'pc', party: [], timeline: [{ layer: 'meat', actor: 'pc', text: `「${q.title}」開始了。`, tag: 'quest.start', data: { quest: q.id, via: q.start?.kind } }],
  changes: [], outcome: { result: 'started', summary: `「${q.title}」開始了。` }, narration: { story: startStory(q as never) },
}) as ReportDraft
const rows = (g: Game, kind: string, q: Rec = {}): string[] => g.k.prompts.data.get(kind)!.rows(g.state, { task: 'narrate', target: 'narrate', who: [], adult: false, scan: '', ...q } as never)
const quest = (test: (q: Rec) => boolean): Rec => C.quest!.find(test)!
const NPC_LINE = quest((q) => q.start?.kind === 'npc' && !MATES.includes(q.start.npc) && !!loreOf(C.npc!.find((n) => n.id === q.start.npc)?.name) && loreOf(C.npc!.find((n) => n.id === q.start.npc)!.name).content.length > 700)
const npcName = C.npc!.find((n) => n.id === NPC_LINE.start.npc)!.name as string
const preview = (g: Game, d: ReportDraft): Rec => (g as unknown as Rec).prompts.preview('narrate', narrateInputOf(g.k, g.state, d, 'new'))
const loreSent = (p: Rec): Rec[] => p.composed.lore.filter((h: Rec) => h.status === 'triggered')

afterEach(() => vi.restoreAllMocks())

describe('不變式 4841：任務開頭的請求帶著對象的世界書全文，隊友是短版', () => {
  it('找人談開頭的線、三位隊友', () => {
    const g = setup(MATES)
    const got = loreSent(preview(g, start(NPC_LINE)))
    const e = loreOf(npcName)
    expect(got[0]).toMatchObject({ id: e.id, text: e.content.trim() })
    for (const id of MATES) {
      const m = loreOf(C.npc!.find((n) => n.id === id)!.name)
      const h = got.find((x) => x.id === m.id)!
      expect(h.text.length, id).toBeLessThan(m.content.length)
      expect(m.content.startsWith(h.text), id).toBe(true)
    }
  })
  it('流竄 AI 的線：條目的沉溺條件照舊，到了才有', () => {
    const g = setup()
    const q = quest((x) => x.start?.kind === 'rogue')
    const e = loreOf(C.rogue_ai!.find((r) => r.id === q.start.rogue)!.name)
    expect(loreSent(preview(g, start(q))).map((h) => h.id)).not.toContain(e.id)
    g.state.actors.pc!.sink = 80
    expect(loreSent(preview(g, start(q))).map((h) => h.id)).toContain(e.id)
  })
  it('同一個對象連著問：system 與場景層一字不差（提示詞快取）；system 換對象也不變', () => {
    const g = setup(MATES)
    const store = (g as unknown as Rec).prompts.scene
    const send = (d: ReportDraft): Rec => { const c = preview(g, d).composed; store.set(c.scene.slot, c.scene.next); return { system: c.system, scene: c.scene.blocks.map((b: Rec) => b.text).join('\n\n') } }
    const a = send(start(NPC_LINE)), b = send(start(NPC_LINE))
    expect(b).toEqual(a)
    expect(send(start(quest((q) => q.start?.kind === 'npc' && q.start.npc !== NPC_LINE.start.npc))).system).toBe(a.system)
  })
})

describe('不變式 4842：身邊的名單', () => {
  const crowd = (g: Game, ids: string[]): void => { vi.spyOn(g.k.grid, 'peopleProviders').mockReturnValue([{ owner: 't', fn: (ctx: Rec) => ids.map((id, i) => ({ id, name: `人${i}`, at: [ctx.at.x + i, ctx.at.y], npcRole: 1 })) }] as never) }
  const near = (list: string[]): string[] => list.filter((r) => r.startsWith('身邊：'))
  it('這一次的對象排最前面、不被四位的上限擠掉；隊友不佔名額，狀況寫在隊伍那一行', () => {
    const g = setup(['npc_ray'])
    vi.spyOn(g.k.grid, 'peopleProviders').mockReturnValue([] as never)
    // 約在這裡的人（任務報告的對象）：人不在格子上也列
    expect(near(rows(g, 'here', { who: [NPC_LINE.start.npc] }))).toEqual([])
    expect(near(rows(g, 'here', { who: [NPC_LINE.start.npc], line: { quest: NPC_LINE.id } }))[0]).toContain(npcName)
    g.state.actors.npc_ray!.conditions = [{ id: 'wound_limb' }] as never
    expect(rows(g, 'here').find((r) => r.startsWith('隊伍：'))).toContain('雷（肢體重創）')
    expect(rows(g, 'here', { who: ['npc_ray'] }).find((r) => r.startsWith('隊伍：'))).not.toContain('肢體重創')
  })
  it('任務點的視窗開著：約在這裡的人不在格子上也列進「身邊」，同一份請求裡沒有一處寫他不在場；關掉就不列', async () => {
    const g = setup()
    const id = 'npc_monroe', name = C.npc!.find((n) => n.id === id)!.name as string
    g.commit(meetNpc(g.k, g.state, id))
    const s = readStore(g.state)
    s.active.fx_f5s = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
    g.commit({ kind: 'system', action: 'test.set', location: {}, party: [], timeline: [], changes: [storeChange(s)], outcome: { result: 'ok', summary: '（測試）' } } as never)
    vi.spyOn(g.k.grid, 'peopleProviders').mockReturnValue([] as never)
    expect(near(rows(g, 'here'))).toEqual([])
    g.launch(QUEST_ACTIVITY, { quest: 'fx_f5s', node: 'a' })
    expect(questHere(g.k, g.state)).toEqual([id])
    expect(near(rows(g, 'here'))).toEqual([expect.stringContaining(name)])
    await g.act({ kind: 'free', text: `${name}，你吃過了嗎？` })
    await g.textIdle()
    const sent = (g as unknown as Rec).__fake.requests as AiRequest[]
    const seen = sent.filter((r) => ['judge', 'relate', 'narrate'].includes(r.task))
    expect(new Set(seen.map((r) => r.task))).toEqual(new Set(['judge', 'relate', 'narrate']))
    for (const r of seen) {
      const all = r.messages.map((m) => (typeof m.content === 'string' ? m.content : JSON.stringify(m.content))).join('\n')
      expect(all, r.task).not.toMatch(/不在場|不在附近/)
      if (r.task !== 'relate') expect(all, r.task).toContain(`身邊：${name}`)
    }
  })
  it('看得到六個人：最多四位；最遠的那位是對象時排第一', () => {
    const g = setup()
    g.enterMap('f5_street')
    crowd(g, ['p0', 'p1', 'p2', 'p3', 'p4', 'p5'])
    const plain = near(rows(g, 'here'))
    expect(plain).toHaveLength(4)
    const withCast = near(rows(g, 'here', { who: ['p5'] }))
    expect(withCast[0]).toContain('人5')
    expect(withCast).toHaveLength(4)
  })
  it('固定的行把 here 的筆數與字數用完，身邊的人仍然在', () => {
    const g = setup()
    const [[, body]] = recipeData(g.k, g.state, [{ kind: 'here', count: [1, 0, 8], chars: 40 }] as never, {}, { task: 'narrate', target: 'narrate', who: [NPC_LINE.start.npc], adult: false, scan: '', line: { quest: NPC_LINE.id } }) as [[string, string]]
    expect(body).toContain('身邊：')
    expect(body).toContain(npcName)
  })
})

describe('不變式 4843：上一段的正文', () => {
  const told = (g: Game, d: ReportDraft, text: string): void => { const [r] = g.commit(d); g.commit({ kind: 'system', action: 't', location: {}, party: [], timeline: [], changes: [{ op: 'narration', report: r!.id, text }], outcome: { result: 'ok', summary: 'x' } } as never) }
  const step = (q: Rec, action = 'quest.node'): ReportDraft => ({ ...start(q), action, timeline: [{ layer: 'meat', actor: 'pc', text: '做完了。', tag: action, data: { quest: q.id, node: q.nodes[0].id } }], narration: undefined }) as ReportDraft
  const OTHER = quest((q) => q.start?.kind === 'npc' && q.id !== NPC_LINE.id)
  const TEXT = '她把門關上。燈還亮著。'
  it('同一條線、一天之內：照舊帶上一段的結尾', () => {
    const g = setup()
    told(g, step(NPC_LINE), TEXT)
    expect(rows(g, 'continuity', { line: { quest: NPC_LINE.id }, who: [NPC_LINE.start.npc] })[0]).toMatch(/^上一段的結尾.*燈還亮著。$/)
    expect(rows(g, 'continuity')[0]).toContain('燈還亮著。')
  })
  it('換成別條線、這一份是開頭、隔超過一天：不帶它的字；「之後：」照舊、上一段那一行在最前面', () => {
    const g = setup()
    told(g, start(NPC_LINE), TEXT)
    g.commit({ ...step(NPC_LINE), action: 'x', outcome: { result: 'ok', summary: '買了水。' } } as ReportDraft)
    const later = { ...g.state.time, day: g.state.time.day + 3 }
    for (const q of [{ line: { quest: OTHER.id } }, { line: { quest: NPC_LINE.id, start: true } }, { when: later }]) {
      const got = rows(g, 'continuity', q)
      expect(got.join('\n'), JSON.stringify(q)).not.toContain('燈還亮著')
      expect(got, JSON.stringify(q)).toContain('之後：買了水。')
      expect(got[0], JSON.stringify(q)).toMatch(new RegExp(`^上一段（第 \\d+ 天）：.*和${npcName}`))
    }
  })
  it('重寫、續寫：一份過去的報告認得出線與對象', () => {
    const g = setup()
    const r = g.commit(start(NPC_LINE))[0]!
    expect(lineOfReport(r)).toEqual({ quest: NPC_LINE.id, start: true })
    expect(castOfReport(g.k, g.state, r)).toEqual([NPC_LINE.start.npc])
  })
})

describe('不變式 4844：車的座位、身上的義體、人不在場', () => {
  it('座位數一律寫；坐不下的隊友寫名字，留在外面的不算；不限制', () => {
    const g = setup(MATES)
    const bike = C.vehicle!.find((v) => v.seats === 2)!, car = C.vehicle!.find((v) => v.seats === 4)!
    const drive = (id: string): void => { g.state.ext.vehicles = { seq: 1, active: 'v1', owned: [{ uid: 'v1', id, since: 0, cargo: [], mods: [] }] } }
    const row = (q: Rec = {}): string => rows(g, 'here', q).find((r) => r.startsWith('你的車：'))!
    drive(bike.id)
    expect(row()).toMatch(/座位 2，真白、雷坐不下）$/)
    expect(row({ outside: ['npc_xiaomai', 'npc_mashiro'] })).toMatch(/座位 2）$/)
    drive(car.id)
    expect(row()).toMatch(/座位 4）$/)
  })
  it('這一次的字談到義體時才列', () => {
    const g = setup()
    expect(rows(g, 'actor').join()).not.toContain('身上的義體')
    expect(rows(g, 'actor', { scan: '讓她看看我的義體' }).at(-1)).toMatch(/^身上的義體：/)
  })
  it('委託結束、輿論戰的對象人不在這裡：寫他現在在哪；任務的對象不寫', () => {
    const g = setup()
    const cast = (id: string, action: string): Rec | undefined => {
      const orig = g.k.hooks.run.bind(g.k.hooks) as (name: string, q: unknown) => unknown
      vi.spyOn(g.k.hooks, 'run').mockImplementation(((name: string, q: unknown) => (name === 'relate.cast' ? [{ owner: 't', result: [id] }] : orig(name, q))) as never)
      const p = narrateInputOf(g.k, g.state, { ...start(NPC_LINE), action }, 'new').report as Rec
      vi.restoreAllMocks()
      return p.people.find((x: Rec) => x.id === id)
    }
    expect(cast(NPC_LINE.start.npc, 'commission.finish')?.where).toMatch(/^現在(在|不在附近)/)
    expect(cast(NPC_LINE.start.npc, 'quest.node')).not.toHaveProperty('where')
  })
})

describe('不變式 4845：對象不在身邊時，請求寫明是用傳訊還是約在這裡，<cast> 與 <here> 一致', () => {
  const dataOf = (p: Rec): string => p.request.messages.map((m: Rec) => (typeof m.content === 'string' ? m.content : (m.content as Rec[]).map((b) => b.text ?? '').join('\n'))).join('\n')
  const lineRows = (all: string, name: string): string[] => all.split('\n').filter((r) => r.includes(name) && /^(?:npc_\w+：|身邊：|傳訊：)/.test(r))
  it('人不在身邊就開頭（只有傳訊做得到）：兩段都寫傳訊，不列成身邊；站在旁邊談的不寫', () => {
    const g = setup()
    g.commit(meetNpc(g.k, g.state, NPC_LINE.start.npc))
    const near = vi.spyOn(g.k.conditions, 'test')
    near.mockImplementation(((c: Rec) => c.kind !== 'npc_near') as never)
    const far = lineRows(dataOf(preview(g, start(NPC_LINE))), npcName)
    expect(far.filter((r) => r.startsWith('npc_'))).toEqual([expect.stringContaining('用傳訊談')])
    expect(far.filter((r) => !r.startsWith('npc_'))).toEqual([expect.stringMatching(/^傳訊：/)])
    near.mockImplementation((() => true) as never)
    const by = lineRows(dataOf(preview(g, start(NPC_LINE))), npcName)
    expect(by.join('')).not.toContain('傳訊')
    expect(by.some((r) => r.startsWith('身邊：'))).toBe(true)
  })
  it('任務點約在這裡、人不在格子上：兩段都寫約在這裡', () => {
    const g = setup()
    g.commit(meetNpc(g.k, g.state, NPC_LINE.start.npc))
    vi.spyOn(g.k.grid, 'peopleProviders').mockReturnValue([] as never)
    const q = { who: [NPC_LINE.start.npc], line: { quest: NPC_LINE.id } }
    expect(rows(g, 'cast', q)).toEqual([expect.stringContaining('約在這裡')])
    expect(rows(g, 'here', q).filter((r) => r.startsWith('身邊：'))).toEqual([expect.stringMatching(new RegExp(`^身邊：${npcName}（.*約在這裡`))])
    expect(rows(g, 'cast', { who: [NPC_LINE.start.npc] }).join('')).not.toContain('約在這裡')
  })
})

describe('不變式 4846：任務第二步以後帶得到上一步的結果', () => {
  const step = (quest: string, node: string, text: string): ReportDraft => ({ kind: 'event', action: 'quest.node', location: {}, party: [], timeline: [{ layer: 'meat', text, tag: 'quest.node', data: { quest, node, branch: '甲', outcome: 'success' } }], changes: [], outcome: { result: 'success', summary: `成功。${text}` }, narration: { story: ['任務「測試線」的任務點「見面」：長長的一段。', '你選了「甲」。', `結果：${text}`] } }) as ReportDraft
  const prevStep = (g: Game, line: Rec | undefined): string[] => rows(g, 'continuity', { line }).filter((r) => r.startsWith('上一步'))
  const other = (g: Game): void => { const [r] = g.commit(step('fx_other', 'a', '別條線的事。')); g.commit({ kind: 'system', action: 't', location: {}, party: [], timeline: [], changes: [{ op: 'narration', report: r!.id, text: '別條線的正文。' }], outcome: { result: 'ok', summary: 'x' } } as never) }
  it('隔了別的事：一行寫那一步是什麼、選了什麼、結果；開頭與別條線的報告沒有', () => {
    const g = setup()
    g.commit(step('fx_f5s', 'a', '他把名單交給你。'))
    other(g)
    expect(prevStep(g, { quest: 'fx_f5s' })).toEqual([`上一步（第 ${g.state.time.day} 天）「見面」：你選了「甲」。他把名單交給你。`])
    expect(prevStep(g, { quest: 'fx_f5s', start: true })).toEqual([])
    expect(prevStep(g, { quest: 'fx_none' })).toEqual([])
    expect(prevStep(g, undefined)).toEqual([])
  })
  it('上一段的結尾就是那一步、或已經列在「之後」：不重複', () => {
    const g = setup()
    const [r] = g.commit(step('fx_f5s', 'a', '他把名單交給你。'))
    expect(prevStep(g, { quest: 'fx_f5s' })).toEqual([])
    g.commit({ kind: 'system', action: 't', location: {}, party: [], timeline: [], changes: [{ op: 'narration', report: r!.id, text: '他把名單交給你，轉身就走。' }], outcome: { result: 'ok', summary: 'x' } } as never)
    expect(prevStep(g, { quest: 'fx_f5s' })).toEqual([])
  })
  it('沒有選項、沒寫結果的故事點（只有「做完了」）：帶那一步的字的開頭', () => {
    const g = setup()
    const body = `她抱著文件夾站在門口。${'路上很安靜。'.repeat(40)}`
    g.commit({ ...step('fx_f5s', 'a', '見面：做完了。'), narration: { story: [`任務「阿葵「那一段」」的任務點「見面」：${body}`] } } as ReportDraft)
    other(g)
    const got = prevStep(g, { quest: 'fx_f5s' })[0]!
    expect(got).toMatch(/^上一步（第 \d+ 天）「見面」：她抱著文件夾站在門口。/)
    expect([...got].length).toBeLessThan(180)
    expect(got.endsWith('。')).toBe(true)
  })
  it('走到結局的那一份：上一段的結尾就是那一步也帶；沒寫結果的選項連那一步的字一起帶（知道東西是誰的）', () => {
    const g = setup()
    const [r] = g.commit({ ...step('fx_f5s', 'a', '見面：選了「甲」。'), narration: { story: ['任務「測試線」的任務點「見面」：架子上是十二個人的備份。', '你選了「甲」'] } } as ReportDraft)
    g.commit({ kind: 'system', action: 't', location: {}, party: [], timeline: [], changes: [{ op: 'narration', report: r!.id, text: '外面在下雨。' }], outcome: { result: 'ok', summary: 'x' } } as never)
    const end = { ...step('fx_f5s', 'b', '收尾：選了「還給他們」。'), timeline: [{ layer: 'meat', text: 'x', tag: 'quest.node', data: { quest: 'fx_f5s', node: 'b' } }, { layer: 'meat', text: 'y', tag: 'quest.end', data: { quest: 'fx_f5s', ending: 'e' } }] } as ReportDraft
    expect(lineOfReport(end)).toEqual({ quest: 'fx_f5s', end: true })
    expect(prevStep(g, lineOfReport(end)!)[0]).toMatch(/「見面」：架子上是十二個人的備份。你選了「甲」。$/)
    expect(prevStep(g, { quest: 'fx_f5s' })).toEqual([])
  })
  it('那一份報告已經封存：照任務日誌寫做完的那一點與選了什麼', () => {
    const g = setup()
    const s = readStore(g.state)
    s.active.fx_f5s = { since: 0, via: 'test', nodes: { a: 'done' }, picks: { a: '甲' }, clocks: {}, picked: {} } as never
    s.log.push({ seq: 1, day: 1, quest: 'fx_f5s', node: 'a', kind: 'node', branch: '甲', seen: true })
    g.commit({ kind: 'system', action: 'test.set', location: {}, party: [], timeline: [], changes: [storeChange(s)], outcome: { result: 'ok', summary: '（測試）' } } as never)
    expect(prevStep(g, { quest: 'fx_f5s' })).toEqual(['上一步（第 1 天）「見面」：你選了「甲」。'])
  })
})

describe('不變式 4847：規則時間自動開頭的線，日誌那一行帶第一步', () => {
  it('摘要寫第一步的標題與內容；還是 system 報告，不送寫正文', () => {
    const fx = (id: string, title: string, text: string): Rec => ({ id, title, summary: '一條。', line: 'fixer', start: { kind: 'auto' }, nodes: [{ id: '1', title: '床邊的讀數', kind: 'story', at: { where: 'block', block: 'b_rustbelt_mech_graveyard' }, text, success: { complete: true } }] })
    const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: { ...C, quest: [] } }, { id: 'f5', content: { quest: [fx('fx_f5w', '病房', '老人的手腕上黏著三片貼片。')] } }] as never, strict: true, ai: { ai: 0 }, promptDefaults: PROMPT_DEFAULTS } as never)
    g.newGame({ seed: 7 })
    const d = [...g.state.reports].find((r) => r.action === 'quest.start') ?? autoDraft(g.k, g.state)
    expect(d!.kind).toBe('system')
    expect(d!.outcome.summary).toBe('「病房」開始了。第一步「床邊的讀數」：老人的手腕上黏著三片貼片。')
  })
})
