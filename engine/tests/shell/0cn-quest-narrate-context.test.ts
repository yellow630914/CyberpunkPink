// 0cn（dev/work/0cn-quest-narrate-context.md；dev/adr/0091；待修 Q10）：任務的寫正文請求帶玩家讀到的字與任務的對象。不變式 2886。
// 1. 玩家在任務視窗讀到的字（任務點的 text 加上成立的 text_if、選了的選項、結果那一句）放在報告的 narration.story，外殼原樣放進寫正文的 <story>；
//    system 一直講 <story> 是什麼（STORY_RULE：照這段敘事寫，不要和它矛盾）。沒有 story 時請求沒有這一段、input 沒有這個鍵。
// 2. 任務的對象（任務點掛的人、場景設定列的人、找人談的開頭那個人）經掛點 relate.cast 進 report.people，並從 <bystanders> 排除。
// 3. 摘要的每一句照 endSentence 收尾再接：資料的結果句沒有句號時不和「親密度（小麥）：+4」黏在一起。
// 組 1：正式包的小麥線 bq_mugi_1（text_if 成立一句、不成立一句）。組 2：測試自帶的最小資料。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, ReportDraft } from '../../src'
import { Game, toMinutes } from '../../src'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { QUEST_ACTIVITY, acceptIntro, actNode, introView, placeOfState, questCast, questFeature, questMarkers, questOf, skipIntro, talkQuest, windowView } from '../../src/features/quest'
import { enterDraft, exitDraft } from '../../src/features/home'
import { arrive } from '../../src/features/world'
import { readStore, storeChange } from '../../src/features/quest/model'
import type { AiRequest } from '../../src/shell/ai/provider'
import { FakeProvider, inputOf, sectionOf } from '../../src/shell/ai/fakeProvider'
import { STORY_RULE } from '../../src/shell/ai/freeAction'
import { narrateInputOf } from '../../src/shell/narrated'
import { makeBodyGame, makeGame, sceneCast, BODY_BLOCKS } from '../../src/testkit'
import { leaveHome } from '../helpers/leaveHome'

type Rec = Record<string, any>
type Person = { id: string; name: string }
type ReqReport = { people?: Person[]; summary?: string }

// ---- 組 1：正式包 ----

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((a, b) => b - a)
  const attrPick: CreationDraft['attrPick'] = {}
  ATTRS.forEach((a, i) => { attrPick[a] = arr[i] ?? 0 })
  const attrBonus: CreationDraft['attrBonus'] = {}
  let free = lim.attrFree
  for (let i = 0; free > 0 && i < 60; i++) {
    const a = ATTRS[i % ATTRS.length]!
    if ((attrPick[a] ?? 0) + (attrBonus[a] ?? 0) + 1 > lim.attrMax) continue
    attrBonus[a] = (attrBonus[a] ?? 0) + 1
    free--
  }
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}

/** 正式包的一局，接假的服務商（自動回答）與預設的提示詞組；AI 開著（開局的步驟都是 commit，不寫正文）。 */
function formalGame(seed: number, o: { content?: Record<string, Rec[]>; home?: boolean } = {}): { g: Game; fake: FakeProvider } {
  const fake = new FakeProvider()
  let tick = 0
  const g = new Game({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: o.content ?? FORMAL.content }] as never, strict: true,
    ai: { ai: 1 }, fakeProvider: fake, promptDefaults: PROMPT_DEFAULTS, now: () => (tick += 10), idleTimeoutMs: 200,
  } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  if (o.home) return { g, fake }
  leaveHome(g)
  clearEvents(g)
  return { g, fake }
}

/** 照玩家的路走到任務點（同 0by 的 openFormal）：線寫成進行中、前往街區、走到標記、開任務點的視窗。 */
function openFormal(g: Game, quest: string, node: string, block: string): void {
  const store = readStore(g.state)
  store.active[quest] = { since: toMinutes(g.state.time), via: 'test', nodes: {}, picks: {}, clocks: {}, picked: {} } as never
  g.commit({ kind: 'system', action: 'test.quest', location: { ...g.state.location }, party: [], timeline: [], changes: [storeChange(store) as never], outcome: { result: 'ok', summary: '（繞過）任務線寫成進行中。' } })
  if (g.state.location.block !== block) { g.commit(arrive(g.k, g.state, block)); clearEvents(g) }
  const mk = questMarkers(g.k, g.state, placeOfState(g.state) as never).find((m) => m.quest === quest && (m.node === undefined || m.node === node))
  if (mk?.at) { const r = g.gridMove([mk.at.x, mk.at.y]); expect(r.status, r.reason).toBe('applied'); clearEvents(g) }
  g.launch(QUEST_ACTIVITY, { quest, node })
  expect(windowView(g.k, g.state), '任務點的視窗開得起來').not.toBeNull()
}

const setFlags = (g: Game, flags: string[]): void => { for (const f of flags) { g.state.flags[`story:${f}`] = true; g.state.flags[f] = true } }

const MUGI_TEXT = '小麥從郵差包的夾層拿出一封信，收件人欄寫著主角的名字。她說她送過上萬封信，第一次不知道手該往哪裡放。'
const SWAP_LINE = '她說自己的那封還在包裡，先給主角。'
const KEEP_LINE = '這是第二封'

/** 小麥線第一點：結局旗標 swap 成立（keep 不成立），主角魅力與誘惑拉高，選「請她念給你聽」、寫正文。 */
async function mugiRead(seed: number) {
  const { g, fake } = formalGame(seed)
  g.state.time.hour = 21
  setFlags(g, ['cp_mugi_end_swap'])
  const pc = g.state.actors[g.state.pc!]! as unknown as { attrs: Record<string, number>; skills: Record<string, number> }
  pc.attrs.charm = 20
  pc.skills.seduce = 5
  openFormal(g, 'bq_mugi', 'bq_mugi_1', 'b_hive_rooftop')
  const before = windowView(g.k, g.state)!
  const d = actNode(g.k, g.state, '請她念給你聽')
  fake.requests.length = 0
  const r = await g.commitNarrated(d, { mode: 'new' })
  expect(r.status, r.reason).toBe('applied')
  await g.textIdle()
  const req = fake.requestsFor('narrate')
  expect(req).toHaveLength(1)
  return { g, d, before, req: req[0]! }
}

describe('0cn 正式包：小麥線 bq_mugi_1 的寫正文請求', () => {
  it('<story> 帶任務點的本文與成立的 text_if、不帶不成立的那句；選了的選項與結果那一句也在；草稿與報告上都留著', async () => {
    const { g, d, before, req } = await mugiRead(5)
    expect(d.outcome.result, `這個種子的判定要是成功（${d.outcome.summary}）`).toBe('success')
    // 視窗給玩家讀的字（0by）就是 <story> 裡的那一段
    expect(before.text).toBe(`${MUGI_TEXT}${SWAP_LINE}`)
    const story = sectionOf(req, 'story')
    expect(story).not.toBeNull()
    expect(story).toContain(`任務「小麥「收件人」」的任務點「收件人」：${MUGI_TEXT}${SWAP_LINE}`)
    expect(story).not.toContain(KEEP_LINE)
    expect(story!.split('\n')).toContain('你選了「請她念給你聽」')
    expect(story).toContain('結果：她念到第三行就停下來，貼到主角的身邊。')
    // 機器讀的 <input> 也有同一份（一行一段）
    expect(inputOf<{ story?: string[] }>(req).story).toEqual(story!.split('\n'))
    // 報告上留著（從報告重寫要用）
    const rep = g.state.reports.find((x) => x.action === d.action && x.outcome.summary === d.outcome.summary)!
    expect(rep.narration?.story).toEqual(story!.split('\n'))
    // system 講 <story> 的那一句（預設的提示詞組與程式退路同一句）
    expect(req.system).toContain(STORY_RULE)
  })

  it('report.people 有任務的對象（小麥；還不是角色也照 npcs 查名字）；<bystanders> 沒有她', async () => {
    const { req } = await mugiRead(5)
    const report = inputOf<{ report: ReqReport }>(req).report
    const ids = (report.people ?? []).map((p) => p.id)
    expect(ids).toContain('npc_xiaomai')
    expect(report.people!.find((p) => p.id === 'npc_xiaomai')!.name).toContain('小麥')
    expect(sectionOf(req, 'bystanders') ?? '').not.toContain('小麥')
  })

  it('摘要的句子不黏在一起：結果句沒有句號時補上再接「親密度（小麥）：+4」', async () => {
    const { d, req } = await mugiRead(5)
    expect(d.outcome.summary).toContain('貼到主角的身邊。')
    expect(d.outcome.summary).not.toMatch(/身邊親密度/)
    expect(d.outcome.summary).not.toMatch(/[^。！？」』）\s]親密度/)
    expect(inputOf<{ report: ReqReport }>(req).report.summary).toBe(d.outcome.summary)
  })

  it('結局旗標換成 keep：讀到另一句，swap 的那句不在', async () => {
    const { g, fake } = formalGame(5)
    g.state.time.hour = 21
    setFlags(g, ['cp_mugi_end_keep'])
    openFormal(g, 'bq_mugi', 'bq_mugi_1', 'b_hive_rooftop')
    fake.requests.length = 0
    expect((await g.commitNarrated(actNode(g.k, g.state, '收下，說回去再看'), { mode: 'new' })).status).toBe('applied')
    await g.textIdle()
    const story = sectionOf(fake.requestsFor('narrate')[0]!, 'story')!
    expect(story).toContain(KEEP_LINE)
    expect(story).not.toContain(SWAP_LINE)
    // 選項沒有寫結果的字：只有任務點與選了的選項兩段，不放程式組的「做完了」
    expect(story.split('\n')).toEqual([`任務「小麥「收件人」」的任務點「收件人」：${MUGI_TEXT}她說那封寫給自己的信已經投進四號塔頂樓的信箱，這是第二封。`, '你選了「收下，說回去再看」'])
  })
})

// ---- 組 2：最小資料 ----

const INERT = { validate: () => [] as string[] }
const STUBS: Feature = {
  id: 'cn_stubs',
  install(k) {
    for (const kind of ['block', 'district']) k.content.defineKind({ kind, owner: 'cn_stubs', ...INERT })
    // 人在不在（任務點掛在人身上要問）：測試把在場的人寫在 ext.cn_here
    k.conditions.register({ kind: 'npc_here', owner: 'cn_stubs', ...INERT, test: (c, { state }) => state.ext.cn_here === c.npc })
  },
}
const SUPPORT = {
  id: 'cn_support',
  content: { block: [{ id: 'blk_home', name: '老街' }], district: [{ id: 'd_old', name: '舊城' }], npc: [{ id: 'npc_at', name: '阿在' }, { id: 'npc_start', name: '阿始' }], skill: [{ id: 'persuade', name: '說服', attr: 'charm', desc: '說服。' }] },
} as unknown as ContentPack

const HOME = { where: 'block', block: 'blk_home' }
const QUEST: Rec = {
  id: 'fx_cn', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'block', block: 'blk_home' },
  nodes: [
    {
      id: 'c', title: '選一邊', kind: 'choice', at: HOME, text: '門口有人在等。',
      options: [
        { label: '陪$pc坐一下', text: '坐在旁邊。', success: { set_flags: ['fx_cn_stay'], text: '你們坐到天亮' } },
        { label: '離開', success: { set_flags: ['fx_cn_go'], complete: 'good' } },
      ],
    },
  ],
  endings: [{ id: 'good', title: '好結局' }],
}

function rig(q: Rec = QUEST) {
  const content = [SUPPORT, { id: 'cn_quests', content: { quest: [q] } } as unknown as ContentPack]
  const t = makeGame({ features: [STUBS, questFeature], content, fake: true })
  const g = t.game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest: q.id }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '測試' } })
  return { g, fake: t.fake! }
}

describe('0cn 最小資料：narration.story 與 <story>', () => {
  it('選項的 label 的 $pc 換成主角的名字；結果句補句號；摘要逐句收尾', async () => {
    const { g, fake } = rig()
    g.launch(QUEST_ACTIVITY, { quest: 'fx_cn', node: 'c' })
    const d = actNode(g.k, g.state, '陪$pc坐一下')
    const name = g.state.actors[g.state.pc!]!.name
    expect(d.narration?.story).toEqual(['任務「測試線」的任務點「選一邊」：門口有人在等。', `你選了「陪${name}坐一下」：坐在旁邊。`, '結果：你們坐到天亮。'])
    expect(d.outcome.summary).toBe(`陪${name}坐一下。你們坐到天亮。`)
    fake.requests.length = 0
    await g.commitNarrated(d, { mode: 'new' })
    await g.textIdle()
    expect(sectionOf(fake.requestsFor('narrate')[0]!, 'story')).toBe(d.narration!.story!.join('\n'))
  })

  it('沒有 story 的草稿：請求沒有 <story> 段、input 沒有 story 鍵；system 照樣講 <story>（system 不隨請求變）', async () => {
    const { game, fake } = makeGame({ fake: true })
    const plain: ReportDraft = { kind: 'social', action: 'toy.x', location: {}, party: [], timeline: [{ layer: 'meat', text: '一件事。' }], changes: [], outcome: { result: 'ok', summary: '一件事。' }, narration: { results: [] } }
    await game.commitNarrated(plain, { mode: 'new' })
    await game.textIdle()
    const req = fake!.requestsFor('narrate')[0]!
    expect(sectionOf(req, 'story')).toBeNull()
    expect('story' in inputOf(req)).toBe(false)
    expect(req.system).toContain(STORY_RULE)
    // 空字串的段落當作沒有
    const blank = narrateInputOf(game.k, game.state, { ...plain, narration: { results: [], story: ['', '  '] } }, 'new')
    expect('story' in blank).toBe(false)
  })

  it('questCast：任務的草稿回答這一點的對象（任務點掛的人、找人談的開頭那個人）；不是任務的草稿回空的', () => {
    const q: Rec = {
      ...QUEST, start: { kind: 'npc', npc: 'npc_start' },
      nodes: [{ ...QUEST.nodes[0], at: { where: 'npc', npc: 'npc_at' } }],
    }
    const fake = (action: string, data: Rec): ReportDraft => ({ kind: 'event', action, location: {}, party: [], timeline: [{ layer: 'meat', text: '一拍。', data }], changes: [], outcome: { result: 'ok', summary: '一拍。' } })
    const h = rig(q).g
    expect(questCast(h.k, h.state, fake('quest.node', { quest: 'fx_cn', node: 'c', option: '離開' }))).toEqual(['npc_at', 'npc_start'])
    expect(questCast(h.k, h.state, fake('quest.start', { quest: 'fx_cn' }))).toEqual(['npc_start'])
    expect(questCast(h.k, h.state, fake('event.x', { quest: 'fx_cn', node: 'c' }))).toEqual([])
    expect(questCast(h.k, h.state, undefined)).toEqual([])
    // 任務點掛在街區上、開頭是街區：沒有對象
    const plain = rig().g
    expect(questCast(plain.k, plain.state, fake('quest.node', { quest: 'fx_cn', node: 'c' }))).toEqual([])
  })
})

describe('0cn 最小資料：開頭的 story', () => {
  /** 一局裝了線、還沒開頭（rig 會開頭，這裡不要）。 */
  function bare(q: Rec) {
    const content = [SUPPORT, { id: 'cn_quests', content: { quest: [q] } } as unknown as ContentPack]
    const g = makeGame({ features: [STUBS, questFeature], content }).game
    g.state.location = { district: 'd_old', block: 'blk_home' } as never
    return g
  }

  it('談那件事（talkQuest）：線的開頭加上接著開的第一個任務點；草稿也回答對象', () => {
    const q: Rec = {
      id: 'fx_cn_talk', title: '找人談', summary: '阿在有一件事想請你幫忙。', line: 'fixer', start: { kind: 'npc', npc: 'npc_at' },
      nodes: [{ id: 'a', title: '第一件', kind: 'choice', at: { where: 'npc', npc: 'npc_at' }, text: '阿在把紙條遞給你。', options: [{ label: '收下', success: { complete: 'good' } }, { label: '不收', success: { complete: 'good' } }] }],
      endings: [{ id: 'good', title: '好結局' }],
    }
    const g = bare(q)
    g.state.ext.cn_here = 'npc_at'
    const d = talkQuest(g.k, g.state, 'fx_cn_talk')
    expect(d.launch?.some((l) => l.kind === QUEST_ACTIVITY)).toBe(true)
    expect(d.narration?.story).toEqual(['任務「找人談」：阿在有一件事想請你幫忙。', '任務「找人談」的任務點「第一件」：阿在把紙條遞給你。'])
    expect(questCast(g.k, g.state, d)).toEqual(['npc_at'])
  })

  it('開頭那一幕答「接下來」（acceptIntro）：story 是開頭那一幕的字（start.text，沒寫是線的 summary）', () => {
    const g = bare({ ...QUEST, start: { kind: 'block', block: 'blk_home', text: '老街的牆上貼著一張紙。' } })
    const store = readStore(g.state)
    store.intro = { quest: 'fx_cn', at: 0, queue: [] } as never
    g.commit({ kind: 'system', action: 'test.intro', location: {}, party: [], timeline: [], changes: [storeChange(store) as never], outcome: { result: 'ok', summary: '（測試）開頭那一幕。' } })
    const d = acceptIntro(g.k, g.state)
    expect(d.narration?.story).toEqual(['任務「測試線」：老街的牆上貼著一張紙。'])
  })
})

// ---- 出身線門口相遇（0cg 的 door 開頭；使用者 2026-12-10 裁決併進 0cn） ----

describe('0cn 門口相遇：接下來寫一小段正文（帶 start.text 與找你的人）；現在不管與平常出門不寫', () => {
  /** 正式包的蜂巢出身線 org_hive；找你的人（start.npc，選填）在測試的這一份補上阿蓮，驗它進 people。 */
  const hive = (FORMAL.content.quest!.find((q) => q.id === 'org_hive')!.start as Rec)
  const withNpc = (): Record<string, Rec[]> => {
    const c = JSON.parse(JSON.stringify(FORMAL.content)) as Record<string, Rec[]>
    c.quest!.find((q) => q.id === 'org_hive')!.start.npc = 'npc_lian'
    return c
  }
  /** 找你的人拿掉的一份（正式包重建後 org_hive 已寫了阿蓮，0cw；驗「沒寫」那條路）。 */
  const withoutNpc = (): Record<string, Rec[]> => {
    const c = JSON.parse(JSON.stringify(FORMAL.content)) as Record<string, Rec[]>
    delete c.quest!.find((q) => q.id === 'org_hive')!.start.npc
    return c
  }
  /** 這幾份報告的寫正文請求（散文槽等別的請求不算）。 */
  const narrateFor = (fake: FakeProvider, actions: string[]): AiRequest[] =>
    fake.requestsFor('narrate').filter((q) => actions.includes(String(inputOf<{ report?: { action?: string } }>(q).report?.action ?? '')))
  /** 在家裡出門（走玩家的路：commitNarrated，home.exit 路由到 daily）；出門彈出 org_hive 的開頭那一幕。 */
  async function exitHome(g: Game): Promise<void> {
    const r = await g.commitNarrated(exitDraft(g.k, g.state), { mode: 'new' })
    expect(r.status, r.reason).toBe('applied')
    await g.textIdle()
    expect(introView(g.k, g.state)?.quest).toBe('org_hive')
  }

  it('資料：org_hive 是 door 開頭、有開頭的相遇', () => {
    expect(hive.kind).toBe('door')
    expect(typeof hive.text).toBe('string')
  })

  it('接下來：quest.start 有一份寫正文的請求，<story> 帶 start.text；找你的人在 people、不在 <bystanders>；出門與開頭那一幕都沒有', async () => {
    const { g, fake } = formalGame(3, { content: withNpc(), home: true })
    fake.requests.length = 0
    await exitHome(g)
    expect(narrateFor(fake, ['home.exit', 'quest.intro'])).toEqual([])
    const r = await g.commitNarrated(acceptIntro(g.k, g.state), { mode: 'new' })
    expect(r.status, r.reason).toBe('applied')
    await g.textIdle()
    expect(questOf(g.state, 'org_hive')?.status).toBe('active')
    const req = narrateFor(fake, ['quest.start'])
    expect(req).toHaveLength(1)
    const story = sectionOf(req[0]!, 'story')!
    expect(story).toContain(hive.text as string)
    expect(story.startsWith('任務「蜂巢的開場」：')).toBe(true)
    const people = inputOf<{ report: ReqReport }>(req[0]!).report.people ?? []
    expect(people.map((p) => p.id)).toContain('npc_lian')
    expect(sectionOf(req[0]!, 'bystanders') ?? '').not.toContain('阿蓮')
    // 正文寫回 quest.start 那一份（假的服務商自動回答）
    expect(g.state.reports.find((x) => x.action === 'quest.start' && x.outcome.summary.includes('蜂巢的開場'))?.narration?.text).toBeTruthy()
    // 之後平常的進出門：不再問、也不寫正文
    fake.requests.length = 0
    expect((await g.commitNarrated(enterDraft(g.k, g.state), { mode: 'new' })).status).toBe('applied')
    expect((await g.commitNarrated(exitDraft(g.k, g.state), { mode: 'new' })).status).toBe('applied')
    await g.textIdle()
    expect(introView(g.k, g.state)).toBeNull()
    expect(narrateFor(fake, ['home.enter', 'home.exit', 'quest.intro', 'quest.start'])).toEqual([])
  })

  it('現在不管：沒有寫正文的請求，線沒有開頭', async () => {
    const { g, fake } = formalGame(3, { home: true })
    fake.requests.length = 0
    await exitHome(g)
    const r = await g.commitNarrated(skipIntro(g.k, g.state), { mode: 'new' })
    expect(r.status, r.reason).toBe('applied')
    await g.textIdle()
    expect(questOf(g.state, 'org_hive')).toBeNull()
    expect(narrateFor(fake, ['home.exit', 'quest.intro', 'quest.skip', 'quest.start'])).toEqual([])
  })

  it('沒寫找你的人：請求照樣帶 start.text，people 只有主角那一邊（不猜人）', async () => {
    const { g, fake } = formalGame(3, { content: withoutNpc(), home: true })
    await exitHome(g)
    fake.requests.length = 0
    await g.commitNarrated(acceptIntro(g.k, g.state), { mode: 'new' })
    await g.textIdle()
    const req = narrateFor(fake, ['quest.start'])[0]!
    expect(sectionOf(req, 'story')).toContain(hive.text as string)
    expect(questCast(g.k, g.state, g.state.reports.find((x) => x.action === 'quest.start' && x.outcome.summary.includes('蜂巢的開場'))! as never)).toEqual([])
  })
})

describe('0cn 外殼：relate.cast 回答的人進 report.people、從 <bystanders> 排除', () => {
  it('看得到的固定 NPC 被回答成對象：不在 bystanders，在 people', () => {
    const ASK: Feature = {
      id: 'cn_ask',
      install(k) { k.hooks.on('relate.cast', 'cn_ask', (q) => (q.action === 'toy.ask' ? ['gen_tw_ward_0002'] : undefined)) },
    }
    const base = makeBodyGame({ actors: sceneCast('ann'), at: { block: BODY_BLOCKS.shops as string, marker: 'E1' } })
    const plain = (action: string): ReportDraft => ({ kind: 'social', action, location: {}, party: [], timeline: [{ layer: 'meat', text: '一件事。' }], changes: [], outcome: { result: 'ok', summary: '一件事。' }, narration: { results: [] } })
    // 沒有人回答：她是看得到的路人
    const before = narrateInputOf(base.game.k, base.game.state, plain('toy.ask'), 'new')
    expect((before.bystanders ?? []).map((b) => b.name)).toContain('李曉雯')
    const g = makeBodyGame({ actors: sceneCast('ann'), at: { block: BODY_BLOCKS.shops as string, marker: 'E1' }, features: [ASK] }).game
    const after = narrateInputOf(g.k, g.state, plain('toy.ask'), 'new')
    expect((after.bystanders ?? []).map((b) => b.name)).not.toContain('李曉雯')
    expect((after.report.people as Person[]).map((p) => p.id)).toContain('gen_tw_ward_0002')
    // 別的行動沒有人回答：照舊
    expect((narrateInputOf(g.k, g.state, plain('toy.other'), 'new').bystanders ?? []).map((b) => b.name)).toContain('李曉雯')
  })
})
