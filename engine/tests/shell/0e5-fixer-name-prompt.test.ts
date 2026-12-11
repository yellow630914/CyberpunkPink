// 0e5（dev/work/0e5-fixer-name-prompt.md；dev/adr/0105；待修 0e5，0e2 的 C 案；測試 session N5：AI 替只寫「中間人」的他編了「任大勇」「加藤雅人」）。
// 寫正文與判定的主角摘要（注入配方的 actor，<data> 的 <actor>）多一行「出身的中間人：名字」：
//   - 他是誰：掛點 director.role 替主角答的 fixer_npc（creation：出身的 fixer → 中間人資料的 npc 欄），和任務的字裡的 $pc.fixer_npc 同一條路；
//   - 名字：場上角色的名字 → NPC 資料的名字（和任務的字 fillPcNames 同一個順序，兩邊讀到同一個名字）；
//   - 沒有出身的中間人、查不到名字：沒有這一行（不寫 id）；排在「名字」後面，配方照字數截時先截屬性與基本功。
// 寫正文的 system 多一段 fixer（FIXER_RULE，一直都在：system 不隨請求變）；提示詞 0.3.18。
// 不變式：2953、2954。
// 組 1：測試自帶的最小替身（director.role 的替身替主角答 fixer_npc）。組 2：正式包的七個出身（engine/packs/base/pack.json；真的 creation 答掛點）。
// 最高準則：名字原樣放進去，不篩選、不改寫；玩家匯入的世界走同一條路。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ContentEntry, ContentPack, Feature } from '../../src'
import { Game } from '../../src'
import { PROMPT_DEFAULTS, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { fillPcNames } from '../../src/features/quest/roles'
import { FakeProvider, sectionOf } from '../../src/shell/ai/fakeProvider'
import { FIXER_RULE, NARRATE_PROMPT } from '../../src/shell/ai/freeAction'
import { originFixerName } from '../../src/shell/ai/people'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>

const NARRATE_JSON = JSON.parse(readFileSync(fileURLToPath(new URL('../../data/prompts/tasks/narrate.json', import.meta.url)), 'utf8')) as { sections: Record<string, unknown> }

/** <data> 裡 <actor> 的每一行（沒有 <actor> 是 null）。 */
const actorRows = (data: string | null | undefined): string[] | null => {
  const m = data ? /<actor>\n([\s\S]*?)\n<\/actor>/.exec(data) : null
  return m ? m[1]!.split('\n') : null
}
const NARRATE_INPUT = { mode: 'new', report: { action: 'test.walk', summary: '你去見了中間人。' }, results: ['你見到了中間人。'] }

// ---- 組 1：最小替身 ----

const NPCS: ContentPack = { id: 'e5_support', content: { npc: [{ id: 'npc_monroe', name: '夢露' }] } as unknown as ContentPack['content'] }

/** director.role 的替身：替主角答 fixer_npc（沒給就沒有人答：出身沒有中間人）。 */
function stubs(fixerNpc?: string): Feature {
  return {
    id: 'e5_stubs',
    install(k) {
      if (fixerNpc === undefined) return
      const on = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (p: { actor: string; state: { pc?: string | null } }) => unknown) => void
      // 先有一個不答 fixer_npc 的（像 npcs 答 faction），第一個有 fixer_npc 的才算
      on('director.role', 'e5_other', ({ actor, state }) => (actor === state.pc ? { faction: 'fac_x' } : undefined))
      on('director.role', 'e5_stubs', ({ actor, state }) => (actor === state.pc ? { fixer_npc: fixerNpc } : undefined))
    },
  }
}

interface Rig { fixerNpc?: string; actors?: Parameters<typeof makeActor>[0][]; promptset?: unknown; fake?: boolean }
function rig(o: Rig = {}) {
  return makeGame({
    features: [stubs(o.fixerNpc)], content: [NPCS], actors: (o.actors ?? []).map((a) => makeActor(a)), promptDefaults: PROMPT_DEFAULTS,
    ...(o.promptset !== undefined ? { promptset: o.promptset } : {}), ...(o.fake ? { fake: new FakeProvider() } : {}),
  } as never)
}
type G = ReturnType<typeof rig>['game']
const previewNarrate = (g: G, o: { promptset?: unknown } = {}) => g.prompts.preview('narrate', NARRATE_INPUT as never, o as never)
const narrateData = (g: G, o: { promptset?: unknown } = {}): string | null => previewNarrate(g, o).composed.sections.find(([t]) => t === 'data')?.[1] ?? null

describe('不變式 2953：主角摘要（<data> 的 <actor>）多一行「出身的中間人：名字」', () => {
  it('有出身的中間人：第二行是「出身的中間人：夢露」（NPC 資料的名字；他還不是場上的角色也查得到），排在名字之後、屬性之前', () => {
    const { game } = rig({ fixerNpc: 'npc_monroe' })
    const rows = actorRows(narrateData(game))!
    expect(rows[0]).toMatch(/^名字：/)
    expect(rows[1]).toBe('出身的中間人：夢露')
    expect(rows.slice(2).every((r) => !r.startsWith('出身的中間人'))).toBe(true)
    expect(rows.length).toBeLessThanOrEqual(4)
    expect(originFixerName(game.k, game.state)).toBe('夢露')
  })

  it('他已經是場上的角色：用角色的名字（和任務的字 fillPcNames 換出來的一樣）', () => {
    const { game } = rig({ fixerNpc: 'npc_monroe', actors: [{ id: 'npc_monroe', name: '夢露（改名）', role: 'companion' }] })
    expect(actorRows(narrateData(game))![1]).toBe('出身的中間人：夢露（改名）')
  })

  it('沒有出身的中間人（掛點沒人答）：沒有這一行，其餘照舊（名字、屬性……）', () => {
    const plain = rig()
    const rows = actorRows(narrateData(plain.game))!
    expect(rows[0]).toMatch(/^名字：/)
    expect(rows.some((r) => r.includes('中間人'))).toBe(false)
    expect(originFixerName(plain.game.k, plain.game.state)).toBeUndefined()
    // 和有中間人的那一局相比，只差那一行
    const withFixer = actorRows(narrateData(rig({ fixerNpc: 'npc_monroe' }).game))!
    expect(withFixer.filter((r) => r !== '出身的中間人：夢露')).toEqual(rows)
  })

  it('查不到這個人（NPC 資料沒有、也不是場上的角色）：沒有這一行，也不寫 id', () => {
    const { game } = rig({ fixerNpc: 'npc_nobody' })
    const data = narrateData(game)!
    expect(data).not.toContain('出身的中間人')
    expect(data).not.toContain('npc_nobody')
  })

  it('配方照字數截時先截後面的：actor 調到只放得下兩行時，名字與出身的中間人留著、屬性與基本功截掉', () => {
    const base = actorRows(narrateData(rig({ fixerNpc: 'npc_monroe' }).game))!
    const chars = Array.from(`${base[0]}\n${base[1]}`).length
    const promptset = { format: 'cpp-promptset', name: 'mine', tasks: { narrate: { recipe: { actor: { chars } } } } }
    const rows = actorRows(narrateData(rig({ fixerNpc: 'npc_monroe', promptset }).game, { promptset }))!
    expect(rows).toEqual([base[0], '出身的中間人：夢露'])
  })

  it('真的請求：自由行動的判定（judge）與寫正文（narrate）的 <data> 都有這一行；沒有 actor 的任務（算回報、潤色）沒有', async () => {
    const { game, fake } = rig({ fixerNpc: 'npc_monroe', fake: true })
    await game.act({ kind: 'free', text: '打給中間人問問最近有沒有活' })
    await game.textIdle()
    const judge = fake!.requestsFor('judge')[0]
    expect(judge, '判定要問 AI').toBeDefined()
    expect(actorRows(sectionOf(judge!, 'data'))).toContain('出身的中間人：夢露')
    const narrate = fake!.requestsFor('narrate')[0]
    expect(narrate, '寫正文要問 AI').toBeDefined()
    expect(actorRows(sectionOf(narrate!, 'data'))).toContain('出身的中間人：夢露')
    for (const task of ['reward', 'polish']) for (const req of fake!.requestsFor(task)) expect(sectionOf(req, 'data') ?? '').not.toContain('出身的中間人')
  })
})

describe('不變式 2954：寫正文的 system 一直有 fixer 那一段（提示詞 0.3.18）', () => {
  it('預設資料的版本是 0.3.18 以上；narrate.json 的 fixer 段和程式的 FIXER_RULE 一字不差；程式宣告了這一段', () => {
    const [a, b, c] = PROMPT_DEFAULTS.version.split('.').map(Number) as [number, number, number]
    expect(a * 1_000_000 + b * 1_000 + c).toBeGreaterThanOrEqual(3_018)
    expect(NARRATE_JSON.sections.fixer).toBe(FIXER_RULE)
    expect(NARRATE_PROMPT.sections.some((s) => (s as { id?: string }).id === 'fixer')).toBe(true)
    expect(FIXER_RULE).toContain('出身的中間人')
  })

  it('有沒有那一行，寫正文的 system 都一樣（system 不隨請求變）；預設資料與程式的退路都帶這一句', () => {
    const withFixer = previewNarrate(rig({ fixerNpc: 'npc_monroe' }).game).request.system
    const without = previewNarrate(rig().game).request.system
    expect(withFixer).toBe(without)
    expect(withFixer).toContain(FIXER_RULE)
    const { game } = makeGame({ features: [stubs('npc_monroe')], content: [NPCS] })
    expect(game.prompts.preview('narrate', NARRATE_INPUT as never, {} as never).request.system).toContain(FIXER_RULE)
  })
})

// ---- 組 2：正式包的七個出身 ----

const FORMAL = JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }
const ORIGINS = (FORMAL.content.origin ?? []) as Array<{ id: string; fixer?: string }>

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game, origin: string): CreationDraft {
  const lim = creationLimits(g.k, g.state)
  const arr = [...lim.attrArray].sort((x, y) => y - x)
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
  const o = g.k.content.get<ContentEntry & { favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}
function formalGame(origin: string, fake?: FakeProvider): Game {
  let tick = 0
  const g = new Game({
    features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: FORMAL.content }] as never, strict: true,
    ai: { ai: fake ? 1 : 0 }, ...(fake ? { fakeProvider: fake } : {}), promptDefaults: PROMPT_DEFAULTS, now: () => (tick += 10), idleTimeoutMs: 200,
  } as never)
  g.newGame({ seed: 7, setup: (state, k) => buildCreationReport(k, state, draftFor(g, origin)) })
  return g
}
/** 出身資料 → 中間人資料的 npc 欄 → NPC 資料的名字（測試自己照資料查一次，不用引擎的函式）。 */
function fixerNpcId(g: Game, origin: string): string {
  const o = ORIGINS.find((x) => x.id === origin)!
  return g.k.content.get<ContentEntry & { npc?: string }>('fixer', o.fixer!)!.npc!
}
function fixerNpcName(g: Game, origin: string): string {
  return g.k.content.get<ContentEntry & { name: string }>('npc', fixerNpcId(g, origin))!.name
}

describe.skipIf(ORIGINS.length === 0)('正式包：七個出身的主角摘要都寫出那位中間人，名字和任務的字（$pc.fixer_npc）一樣', () => {
  it('七個出身都有出身的中間人（資料前提）', () => {
    expect(ORIGINS.map((o) => o.id).sort()).toEqual(['corp', 'hive', 'nomad', 'oldport', 'pleasure', 'sakura', 'under'])
  })

  for (const origin of ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under']) {
    it(`${origin}：寫正文的 <actor> 第二行是「出身的中間人：<那位的名字>」，和 fillPcNames('$pc.fixer_npc') 一樣`, () => {
      const g = formalGame(origin)
      const name = fixerNpcName(g, origin)
      expect(name.length).toBeGreaterThan(0)
      const data = g.prompts.preview('narrate', NARRATE_INPUT as never, {} as never).composed.sections.find(([t]) => t === 'data')?.[1]
      const rows = actorRows(data)!
      expect(rows[0]).toBe('名字：露')
      // 0gg：資料有 occupation 時，名字後面接身分（「陸伯（舊港的中間人）」），寫正文第一次提到他時玩家才知道是誰
      const occupation = (g.k.content.get('npc', fixerNpcId(g, origin)) as { occupation?: string }).occupation
      expect(rows[1]).toBe(occupation ? `出身的中間人：${name}（${occupation}）` : `出身的中間人：${name}`)
      expect(fillPcNames(g.k, g.state, '$pc.fixer_npc')).toBe(name)
    })
  }

  it('真的請求（假的服務商、AI 開著）：開場白那一份寫正文的 <data> 有這一行，system 有 fixer 那一句', async () => {
    const fake = new FakeProvider()
    const g = formalGame('oldport', fake)
    await g.textIdle()
    clearEvents(g)
    const name = fixerNpcName(g, 'oldport')
    const reqs = fake.requestsFor('narrate')
    expect(reqs.length, '開局要寫開場白').toBeGreaterThan(0)
    for (const req of reqs) {
      expect(actorRows(sectionOf(req, 'data'))!.some((r) => r === `出身的中間人：${name}` || r.startsWith(`出身的中間人：${name}（`))).toBe(true)
      expect(req.system).toContain(FIXER_RULE)
    }
  })
})
