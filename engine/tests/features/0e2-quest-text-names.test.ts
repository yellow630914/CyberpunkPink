// 0e2（A 案）：任務的字（任務點的 text／title、選項的 text、結果的 text／text_if）也把主角代號換成名字——$pc、$pc.fixer_npc、$pc.corp、$pc.fixer；
// 查不到中間人時退成「中間人」，不露出代號。dev/work/0e2-week1-fixer-name.md「A 案實作」；docs/systems/DATA.md 14.4 節「任務的字裡的主角代號」。
// 不變式：(待編號)。
// 內容都用測試自帶的最小替身（director.role 的替身替主角答出身的中間人）；正式包那一段讀 engine/packs/base/pack.json
// （環境變數 CPP_0E2_PACK 可以換成別的包，例如建到 scratchpad 的）：包裡第一週還沒寫 $pc.fixer_npc 時照 skipIf 跳過（重建之後就跑）。
// 最高準則：只換代號，不做任何內容檢查；玩家匯入的任務走同一條路（最小資料的測試就是用「匯入」那種自己寫的任務）。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Change, ContentEntry, ContentPack, Feature } from '../../src'
import { Game, toMinutes } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eventView } from '../../src/features/director'
import { QUEST_ACTIVITY, actNode, questFeature, windowView } from '../../src/features/quest'
import { nodeStoryOf } from '../../src/features/quest/run'
import { causeOfOption, fillPcNames, pcNames } from '../../src/features/quest/roles'
import { readStore, storeChange } from '../../src/features/quest/model'
import { arrive } from '../../src/features/world'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, unknown>

// ---- 最小世界：director.role 的替身替主角答 corp、fixer、fixer_npc ----

const INERT = { validate: () => [] as string[] }
interface Attrs { corp?: string; fixer?: string; fixer_npc?: string }
function stubs(attrs: Attrs): Feature {
  return {
    id: 'ne_stubs',
    install(k) {
      for (const kind of ['block', 'district', 'fixer']) k.content.defineKind({ kind, owner: 'ne_stubs', ...INERT })
      k.meters.define({ kind: 'rep', owner: 'ne_stubs', name: '信譽', min: 0, max: 100, start: 0, keyed: 'none' })
      k.meters.define({ kind: 'affinity', owner: 'ne_stubs', name: '親密度', min: -100, max: 100, start: 0, keyed: 'npc' })
      k.meters.define({ kind: 'favor', owner: 'ne_stubs', name: '人情', min: -100, max: 100, start: 0, keyed: 'faction' })
      k.meters.define({ kind: 'hostility', owner: 'ne_stubs', name: '敵意', min: 0, max: 100, start: 0, keyed: 'faction' })
      if (Object.keys(attrs).length > 0) {
        const on = k.hooks.on.bind(k.hooks) as unknown as (name: string, owner: string, fn: (p: { actor: string; state: { pc?: string | null } }) => unknown) => void
        on('director.role', 'ne_stubs', ({ actor, state }) => (actor === state.pc ? { ...attrs } : undefined))
      }
    },
  }
}
const SUPPORT: ContentPack = {
  id: 'ne_support',
  content: {
    npc: [{ id: 'npc_monroe', name: '夢露' }],
    faction: [{ id: 'fac_zaibatsu', name: '財閥商事', short: '財閥', class: 'corp' }],
    fixer: [{ id: 'fx_monroe', name: '夢露事務所', npc: 'npc_monroe' }],
    block: [{ id: 'blk_home', name: '老街' }, { id: 'blk_none', name: '到不了的地方' }], district: [{ id: 'd_old', name: '舊城' }],
  } as unknown as ContentPack['content'],
}
const ZZ: Rec = { id: 'zz', title: '終點', kind: 'story', at: { where: 'block', block: 'blk_none' }, requires: { flags: ['fx_zz_never'] }, success: { complete: true } }
const line = (nodes: Rec[]): Rec => ({
  id: 'fx_t', title: '測試線', summary: '一條測試用的線。', line: 'fixer', start: { kind: 'block', block: 'blk_home' }, nodes: [...nodes, ZZ],
  endings: [{ id: 'done', title: '完成' }],
})

interface Rig { nodes: Rec[]; attrs?: Attrs; actors?: Parameters<typeof makeActor>[0][]; pcName?: string }
function rig(o: Rig) {
  const features = [stubs(o.attrs ?? { fixer_npc: 'npc_monroe' }), questFeature]
  const content = [SUPPORT, { id: 'ne_quests', content: { quest: [line(o.nodes)] } } as unknown as ContentPack]
  const actors = (o.actors ?? []).map((a) => makeActor(a))
  const g = makeGame({ features, content, actors, ...(o.pcName ? { pc: { name: o.pcName } as never } : {}) }).game
  g.state.location = { district: 'd_old', block: 'blk_home' } as never
  const r = g.k.effects.resolve([{ kind: 'start_quest', quest: 'fx_t' }], { state: g.state, stats: g.k.stats, rules: g.state.rules, source: 'builtin' } as never)
  expect(r.errors).toEqual([])
  g.commit({ kind: 'event', action: 'event.test', location: {}, party: [], timeline: [], changes: r.changes as Change[], outcome: { result: 'ok', summary: '測試' } })
  return g
}
type G = ReturnType<typeof rig>
const open = (g: G, node: string) => g.launch(QUEST_ACTIVITY, { quest: 'fx_t', node })
const act = (g: G, option?: string) => g.commit(actNode(g.k, g.state, option))
const storyOf = (rs: Array<{ narration?: { story?: string[] } }>): string => rs.flatMap((r) => r.narration?.story ?? []).join('\n')
const allText = (rs: Array<{ outcome: { summary: string }; timeline: Array<{ text: string }>; narration?: { story?: string[]; results?: string[]; next?: string[] } }>): string =>
  rs.flatMap((r) => [r.outcome.summary, ...r.timeline.map((b) => b.text), ...(r.narration?.story ?? []), ...(r.narration?.results ?? []), ...(r.narration?.next ?? [])]).join('\n')

// =================================================================================================================================
describe('fillPcNames／pcNames：代號換名字的規則', () => {
  const g0 = (attrs: Attrs, o: Partial<Rig> = {}) => rig({ nodes: [], attrs, ...o })

  it('$pc → 主角的名字；$pc.fixer_npc → 中間人的名字（NPC 內容的名字，他還不是場上的角色也查得到）', () => {
    const g = g0({ fixer_npc: 'npc_monroe' }, { pcName: '露' })
    expect(fillPcNames(g.k, g.state, '$pc.fixer_npc說：$pc，你好。')).toBe('夢露說：露，你好。')
  })

  it('中間人已經是場上的角色：用角色的名字（優先於 NPC 內容）', () => {
    const g = g0({ fixer_npc: 'npc_monroe' }, { actors: [{ id: 'npc_monroe', name: '夢露（改名）', role: 'companion' }] })
    expect(fillPcNames(g.k, g.state, '$pc.fixer_npc說話。')).toBe('夢露（改名）說話。')
  })

  it('$pc.corp → 勢力的名字；$pc.fixer → 中間人（fixer 內容）的名字', () => {
    const g = g0({ corp: 'fac_zaibatsu', fixer: 'fx_monroe', fixer_npc: 'npc_monroe' })
    expect(fillPcNames(g.k, g.state, '你離開了$pc.corp，找上$pc.fixer。')).toBe('你離開了財閥商事，找上夢露事務所。')
  })

  it('退路：沒有出身的中間人（查不到屬性）→「中間人」，不露出代號', () => {
    const g = g0({})
    expect(fillPcNames(g.k, g.state, '$pc.fixer_npc說有人替你寄放了東西。')).toBe('中間人說有人替你寄放了東西。')
    expect(fillPcNames(g.k, g.state, '$pc.fixer說。')).toBe('中間人說。')
  })

  it('退路：查不到這個人（NPC 內容沒有、也不是場上的角色）→「中間人」（不寫 id）', () => {
    const g = g0({ fixer_npc: 'npc_nobody' })
    expect(fillPcNames(g.k, g.state, '$pc.fixer_npc來了。')).toBe('中間人來了。')
  })

  it('不認得的照舊：別的角色代號、對不上的屬性、$pcx、金額的 $、沒有 $ 的字', () => {
    const g = g0({ fixer_npc: 'npc_monroe' })
    expect(fillPcNames(g.k, g.state, '$a 與 $faction 還有 $pc.whatever 和 $pcx')).toBe('$a 與 $faction 還有 $pc.whatever 和 $pcx')
    expect(fillPcNames(g.k, g.state, '付他 C$2000，再 $5')).toBe('付他 C$2000，再 $5')
    expect(fillPcNames(g.k, g.state, '一句平常的話。')).toBe('一句平常的話。')
  })

  it('句尾的標點、緊貼的中文都不影響換字', () => {
    const g = g0({ fixer_npc: 'npc_monroe' })
    expect(fillPcNames(g.k, g.state, '找$pc.fixer_npc。$pc.fixer_npc，好。（$pc.fixer_npc）')).toBe('找夢露。夢露，好。（夢露）')
  })

  it('pcNames：沒有的屬性不在表裡；中間人類查不到也不放（由退路處理）', () => {
    const g = g0({ fixer_npc: 'npc_nobody', corp: 'fac_zaibatsu' })
    expect(Object.keys(pcNames(g.k, g.state)).sort()).toEqual(['pc', 'pc.corp'])
  })

  it('causeOfOption 給 k：選項名字裡的 $pc.<屬性> 也換；沒給 k 只換 $pc（舊的呼叫）', () => {
    const g = g0({ fixer_npc: 'npc_monroe' }, { pcName: '露' })
    expect(causeOfOption(g.state, '跟$pc.fixer_npc走', g.k)).toBe('跟夢露走')
    expect(causeOfOption(g.state, '$pc 來了')).toBe('露 來了')
    expect(causeOfOption(g.state, '付他 C$2000', g.k)).toBe('付他 C$2000')
  })
})

// =================================================================================================================================
describe('任務的字走這一道：視窗、寫正文的 <story>、結果、下一步、報告都是換好的字', () => {
  const NODES: Rec[] = [
    {
      id: 'a', title: '見$pc.fixer_npc', kind: 'choice', at: { where: 'block', block: 'blk_home' },
      text: '$pc.fixer_npc說有一件事要你做。', text_if: [{ requires: { flags: ['fx_t_hint'] }, text: '$pc.fixer_npc還補了一句。' }],
      options: [
        { label: '聽他說', text: '你聽$pc.fixer_npc把話說完。', success: { set_flags: ['fx_t_pick'], text: '$pc.fixer_npc點點頭，$pc也點頭。' } },
        { label: '先不理', success: { set_flags: ['fx_t_skip'] } },
      ],
    },
    { id: 'b', title: '$pc.fixer_npc的下一步', kind: 'story', at: { where: 'block', block: 'blk_home' }, requires: { flags: ['fx_t_pick'] }, text: '接著$pc.fixer_npc帶你去下一站。', success: { set_flags: ['fx_t_b'] } },
  ]

  it('視窗：任務點的 text 與 title、選項的 text 都換成名字（選項的 label 是身分，不換）', () => {
    const g = rig({ nodes: NODES, pcName: '露' })
    open(g, 'a')
    const w = windowView(g.k, g.state)!
    expect(w.text).toBe('夢露說有一件事要你做。')
    expect(w.title).toBe('見夢露')
    expect(w.options.map((o) => [o.label, o.text])).toEqual([['聽他說', '你聽夢露把話說完。'], ['先不理', undefined]])
    expect(JSON.stringify(w)).not.toContain('$pc')
  })

  it('text_if 接上的段落也換', () => {
    const g = rig({ nodes: NODES })
    const st = readStore(g.state)
    expect(st.active.fx_t).toBeTruthy()
    g.commit({ kind: 'system', action: 'test.flag', location: {}, party: [], timeline: [], changes: [{ op: 'flag', key: 'story:fx_t_hint', value: true } as unknown as Change], outcome: { result: 'ok', summary: '測試' } })
    open(g, 'a')
    expect(windowView(g.k, g.state)!.text).toBe('夢露說有一件事要你做。夢露還補了一句。')
  })

  it('選一個選項：<story>（任務點的字、你選了、選項的字）、結果的那一句、next 都換；報告裡沒有代號', () => {
    const g = rig({ nodes: NODES, pcName: '露' })
    const opened = open(g, 'a')
    expect(storyOf(opened)).toContain('夢露說有一件事要你做。')
    const rs = act(g, '聽他說')
    const story = storyOf(rs)
    expect(story).toContain('任務「測試線」的任務點「見夢露」：夢露說有一件事要你做。')
    expect(story).toContain('你選了「聽他說」：你聽夢露把話說完。')
    expect(story).toContain('結果：夢露點點頭，露也點頭。')
    const next = rs.flatMap((r) => r.narration?.next ?? []).join('\n')
    expect(next).toContain('下一個任務點「夢露的下一步」：接著夢露帶你去下一站。')
    const all = allText(rs)
    expect(all).toContain('夢露點點頭，露也點頭。')
    expect(all).not.toMatch(/\$pc/)
  })

  it('沒有中間人的主角：整條都退成「中間人」，沒有代號露出來', () => {
    const g = rig({ nodes: NODES, attrs: {}, pcName: '露' })
    open(g, 'a')
    const w = windowView(g.k, g.state)!
    expect(w.text).toBe('中間人說有一件事要你做。')
    expect(w.title).toBe('見中間人')
    const rs = act(g, '聽他說')
    expect(allText(rs)).not.toMatch(/\$pc/)
    expect(storyOf(rs)).toContain('結果：中間人點點頭，露也點頭。')
  })

  it('nodeStoryOf（開頭接著開視窗時用）也換', () => {
    const g = rig({ nodes: NODES })
    expect(nodeStoryOf(g.k, g.state, 'fx_t', 'a').join('')).toContain('夢露說有一件事要你做。')
  })

  it('玩家自己寫、匯入的任務走同一條路：什麼字都照寫的換，不挑內容（只看代號；別的 $ 原樣）', () => {
    const g = rig({ nodes: [{ id: 'a', title: '一個點', kind: 'story', at: { where: 'block', block: 'blk_home' }, text: '$pc.fixer_npc 做了任何事；C$500 與 $a 原樣。', success: { set_flags: ['fx_t_a'] } }] })
    expect(storyOf(open(g, 'a'))).toContain('夢露 做了任何事；C$500 與 $a 原樣。')
  })
})

// =================================================================================================================================
// 正式包（重建之後）：第一週 ④ 的字，七個出身各讀一次
const PACK_PATH = process.env.CPP_0E2_PACK || new URL('../../packs/base/pack.json', import.meta.url)
const pack = JSON.parse(readFileSync(PACK_PATH, 'utf-8')) as { content: Record<string, Rec[]> & { quest: Rec[] } }
const week1 = pack.content.quest.find((q) => q.id === 'org_week1') as { nodes: Rec[] } | undefined
const node4 = week1?.nodes.find((n) => n.id === '4')
const rebuilt = String(node4?.text ?? '').includes('$pc.fixer_npc')

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game, origin: string, bridge: 'keep' | 'none'): CreationDraft {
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
  const o = g.k.content.get<ContentEntry & { favor?: { choose_one?: string[] } }>('origin', origin)
  const favor = o?.favor?.choose_one?.[0]
  const cyber = bridge === 'none' ? { bridge: null, cyber: [] } : {}
  return { name: '露', gender: 'female', age: 24, origin, ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [], ...cyber } as CreationDraft
}
function clearEvents(g: Game): void {
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
}
function formalGame(origin: string, bridge: 'keep' | 'none' = 'keep'): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: pack.content }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed: 7, setup: (state, k) => buildCreationReport(k, state, draftFor(g, origin, bridge)) })
  clearEvents(g)
  return g
}
/** 第一週寫成進行中、前三點做完（繞過開頭與前三天），在家門外的街區開第 ④ 點；回報開那一拍的報告。 */
function openWeek4(g: Game) {
  g.commit(arrive(g.k, g.state, g.state.location.block!))
  clearEvents(g)
  const store = readStore(g.state)
  delete store.window
  delete store.intro
  store.active.org_week1 = { since: toMinutes(g.state.time), via: 'test', nodes: { 1: 'done', 2: 'done', 3: 'done' }, picks: {}, clocks: {}, picked: {} } as never
  g.commit({ kind: 'system', action: 'test.quest', location: { ...g.state.location }, party: [], timeline: [], changes: [storeChange(store) as never], outcome: { result: 'ok', summary: '（繞過）第一週寫成進行中。' } })
  return g.launch(QUEST_ACTIVITY, { quest: 'org_week1', node: '4' })
}

describe.skipIf(!rebuilt)('正式包：第一週 ④ 的字有中間人的名字（七個出身；重建之後才跑）', () => {
  const origins = pack.content.origin as Array<{ id: string; fixer?: string }>
  const fixerNpcName = (g: Game, origin: string): string => {
    const o = origins.find((x) => x.id === origin)!
    const fx = g.k.content.get<ContentEntry & { npc?: string }>('fixer', o.fixer!)!
    return g.k.content.get<ContentEntry & { name: string }>('npc', fx.npc!)!.name
  }

  it('七個出身都有出身的中間人（資料前提）', () => {
    expect(origins.map((o) => o.id).sort()).toEqual(['corp', 'hive', 'nomad', 'oldport', 'pleasure', 'sakura', 'under'])
    for (const o of origins) expect(typeof o.fixer).toBe('string')
  })

  for (const origin of ['hive', 'corp', 'nomad', 'pleasure', 'oldport', 'sakura', 'under']) {
    it(`${origin}：④ 的視窗字、選項、<story> 都寫出那位中間人的名字，沒有代號、沒有另編的名字空間`, () => {
      const g = formalGame(origin)
      const name = fixerNpcName(g, origin)
      expect(name.length).toBeGreaterThan(0)
      const opened = openWeek4(g)
      const w = windowView(g.k, g.state)!
      expect(w.text).toContain(`${name}說白蕾絲會拉警報`)
      expect(w.text).not.toContain('$')
      expect(w.text).not.toContain('中間人說')
      expect(JSON.stringify(w)).not.toContain('$pc')
      expect(storyOf(opened)).toContain(`${name}說白蕾絲會拉警報`)
    })
  }

  it('沒有橋（建議配置）：「在旁邊看中間人打」的敘述寫那位中間人的名字（結果那一句與 <story>）', () => {
    const g = formalGame('pleasure', 'none')
    const name = fixerNpcName(g, 'pleasure')
    openWeek4(g)
    const rs = act(g as never, '在旁邊看中間人打')
    expect(allText(rs as never)).toContain(`${name}把自己接上那座子網`)
    expect(allText(rs as never)).not.toContain('$pc')
  })

  it('有橋：選「下去打」之後 ④a 的字也換（跟著{名字}的聲音下到、{名字}帶你潛）', () => {
    const g = formalGame('pleasure')
    const name = fixerNpcName(g, 'pleasure')
    openWeek4(g)
    g.commit(actNode(g.k, g.state, '下去打'))
    g.launch(QUEST_ACTIVITY, { quest: 'org_week1', node: '4a' })
    const w = windowView(g.k, g.state)!
    expect(w.text).toContain(`跟著${name}的聲音下到`)
    expect(w.text).toContain(`${name}帶你潛`)
    expect(w.text).not.toContain('$')
  })

  it('①②③⑤⑥ 的字：每一點都寫了 $pc.fixer_npc，換完是那位中間人的名字，沒有代號', () => {
    const g = formalGame('oldport')
    const name = fixerNpcName(g, 'oldport')
    for (const n of (week1!.nodes as Rec[]).filter((x) => ['1', '2', '3', '5', '6'].includes(String(x.id)))) {
      expect(String(n.text)).toContain('$pc.fixer_npc')
      const filled = fillPcNames(g.k, g.state, String(n.text))
      expect(filled).toContain(name)
      expect(filled).not.toContain('$')
    }
  })
})
