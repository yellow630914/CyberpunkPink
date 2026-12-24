// dev/work/fix-v015.md Q7（長局 L10）：請求沒有主角的性別，奈奈的人物卡寫她會叫「哥哥」「姐姐」，AI 沒有資料可選，11 份都把女主角叫成「哥哥」。
// 注入資料多一類 gender（性別）：主角、這一次涉及的人、隊伍、請求的字裡提到的人一人一行「名字：性別（代稱）」。
// 長局 L9：雷的性別也沒有，0068 寫「她」、0107 寫「他」。界線照生圖的人物資料（features/creation/subject.ts）：
// 一般路由只有外觀性別，成人路由而且「身體的私密描寫」開著才寫五種性別的細節。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { PROMPT_DEFAULTS, PROMPT_SAMPLES, RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { genderTextFor } from '../../src/shell/ai/people'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const CONTENT = [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never
/** 會寫到主角的任務（交出的字裡會提到主角） */
const TASKS = ['narrate', 'polish', 'judge', 'reward', 'relate', 'scene_gate', 'scene_turn', 'scene_talk', 'sex_record', 'sink', 'npc_act', 'npc_news', 'commission_gen', 'flavor_shop', 'text']

function world(o: { gender?: string; pronoun?: string; face?: string; actors?: Rec[] } = {}) {
  const look = { body: { ...(o.face ? { face_gender: o.face } : {}) } }
  const t = makeGame({
    seed: 5, features: allFeatures(), content: CONTENT, promptDefaults: PROMPT_DEFAULTS, fake: {} as never, ai: { ai: 1, polish: { free: 1 } } as never,
    pc: { gender: o.gender, ext: { profile: { look, ...(o.pronoun ? { pronoun: o.pronoun } : {}) } } } as never,
    actors: [makeActor({ id: 'nana', name: '奈奈', role: 'companion', gender: 'female' }), ...(o.actors ?? []).map((a) => makeActor(a as never))],
  })
  t.game.state.party = [t.game.state.pc!, 'nana']
  return { g: t.game, fake: t.fake! }
}
const userOf = (r: Rec): string => (r.messages as Rec[]).map((m) => m.content).join('\n')
const row = (text: string, who: string): string | undefined => /<gender>\n([\s\S]*?)\n<\/gender>/.exec(text)?.[1]?.split('\n').find((l) => l.startsWith(`${who}：`))

describe('五種性別', () => {
  it.each([
    ['female', '外觀性別女性（她）', '女性（她）'],
    ['male', '外觀性別男性（他）', '男性（他）'],
    ['femboy', '外觀性別女性（他）', '男娘，外觀性別女性（他）'],
    ['trans_f', '外觀性別女性（她）', 'TS，外觀性別女性（她）'],
    ['futa', '外觀性別女性（她）', '扶他，外觀性別女性（她）'],
  ])('%s：一般路由只有外觀性別；成人路由有細節，關掉「身體的私密描寫」就和一般路由一樣', (gender, general, adult) => {
    const { g } = world({ gender })
    expect(genderTextFor(g.k, g.state, g.state.pc!)).toBe(general)
    expect(genderTextFor(g.k, g.state, g.state.pc!, { adult: true })).toBe(adult)
    const off = { ...g.state, rules: { ...g.state.rules, contentOff: [...g.state.rules.contentOff, 'intimate_body'] } }
    expect(genderTextFor(g.k, off, g.state.pc!, { adult: true })).toBe(general)
  })

  it('代稱照玩家建角選的；選「自訂」不寫代稱；臉是中性的寫中性；沒有性別就沒有這一行', () => {
    const text = (o: Parameters<typeof world>[0]): string => { const { g } = world(o); return genderTextFor(g.k, g.state, g.state.pc!) }
    expect(text({ gender: 'trans_f', pronoun: '他' })).toBe('外觀性別女性（他）')
    expect(text({ gender: 'female', pronoun: '祂' })).toBe('外觀性別女性（祂）')
    expect(text({ gender: 'female', pronoun: '自訂' })).toBe('外觀性別女性')
    expect(text({ gender: 'female', face: '中性' })).toBe('外觀性別中性（她）')
    const { g } = world({ gender: 'female' })
    delete g.state.actors[g.state.pc!]!.gender
    expect(genderTextFor(g.k, g.state, g.state.pc!)).toBe('')
    expect(g.k.prompts.data.get('gender')!.rows(g.state, { task: 't', target: 't', who: ['nana'], adult: false, scan: '' })).toEqual(['奈奈：外觀性別女性（她）'])
  })
})

describe('內海', () => {
  it('在網內照化身的性別；化身沒寫性別照本人；代稱照玩家選的', () => {
    const { g } = world({ gender: 'male', pronoun: '他' })
    const set = (id: string, gender?: string): void => { const ext = g.state.actors[id]!.ext as Rec; ext.deck = { ...ext.deck, avatar: { ...ext.deck?.avatar, text: '', ...(gender ? { gender } : {}) } } }
    set(g.state.pc!, 'female')
    expect(genderTextFor(g.k, g.state, g.state.pc!)).toBe('外觀性別男性（他）')
    g.k.hooks.on('ai.net', 'q7_net', () => ({ place: { rank: 10, name: '內海', what: '網路空間' } }) as never)
    expect(genderTextFor(g.k, g.state, g.state.pc!)).toBe('外觀性別女性（他）')
    set('nana')
    expect(genderTextFor(g.k, g.state, 'nana')).toBe('外觀性別女性（她）')
  })
})

describe('每一個會寫到主角的任務都帶', () => {
  it.each(TASKS)('%s', (task) => {
    const { g } = world({ gender: 'female', pronoun: '她' })
    const samples = (PROMPT_SAMPLES as Record<string, Array<{ input: unknown; adult?: boolean }>>)[task]!
    for (const s of samples) {
      const p = g.prompts.preview(task, s.input, { adult: s.adult === true })
      expect(row(userOf(p.request as never), '主角'), JSON.stringify(s).slice(0, 80)).toBe(p.adult ? '主角：女性（她）' : '主角：外觀性別女性（她）')
    }
  })
})

describe('真的走一次', () => {
  it('自由行動的判定、算回報、算關係、寫正文、潤色：主角、對象、隊友都有一行', async () => {
    const { g, fake } = world({ gender: 'male', pronoun: '他', actors: [{ id: 'npc_x', name: '小麥', role: 'npc', gender: 'female' }] })
    expect((await g.act({ kind: 'free', text: '和小麥打招呼', target: 'npc_x' })).status).toBe('applied')
    await g.textIdle()
    for (const task of ['judge', 'reward', 'relate', 'narrate', 'polish']) {
      const u = userOf(fake.requestsFor(task).at(-1)! as never)
      expect(row(u, '主角'), task).toBe('主角：外觀性別男性（他）')
      expect(row(u, '奈奈'), task).toBe('奈奈：外觀性別女性（她）')
      expect(row(u, '小麥'), task).toBe('小麥：外觀性別女性（她）')
    }
  })

  it('性別不佔人物那一塊的字數：外觀塞滿時，現在穿著與隨身武器還在', async () => {
    const { g, fake } = world({ gender: 'female' })
    const look = (g.state.actors[g.state.pc!]!.ext as Rec).profile.look
    Object.assign(look.body, { bust_size: '中', bust_size_text: '長'.repeat(800) })
    await g.act({ kind: 'free', text: '看看四周' })
    await g.textIdle()
    const block = /<person id="pc"[^>]*>\n([\s\S]*?)\n<\/person>/.exec(userOf(fake.requestsFor('narrate').at(-1)! as never))![1]!
    expect(block).toContain('長'.repeat(100))
    expect(block).toContain('現在穿著：')
    expect(block).toContain('隨身武器：')
    expect(block).not.toContain('性別')
  })

  it('這一步才生出來的人（草稿的 actor.add）：算關係與寫正文都看得出性別', async () => {
    const { g, fake } = world({ gender: 'female' })
    const boss = makeActor({ id: 'gen_boss', name: '新雇主', role: 'npc', gender: 'futa' })
    const r = await g.commitNarrated({
      kind: 'event', action: 'event.choose', location: structuredClone(g.state.location), actor: 'gen_boss', party: [], timeline: [{ layer: 'meat', text: '新雇主打量了你一眼。', tag: 'x' }],
      changes: [{ op: 'actor.add', actor: boss }], outcome: { result: 'done', summary: '見過雇主。' },
    } as never, { mode: 'event' } as never)
    expect(r.status).toBe('applied')
    await g.textIdle()
    for (const task of ['relate', 'narrate']) expect(row(userOf(fake.requestsFor(task).at(-1)! as never), '新雇主'), task).toBe('新雇主：外觀性別女性（她）')
  })
})

describe('同場的人', () => {
  const rows = (g: ReturnType<typeof world>['g'], who: string[]): string[] => g.k.prompts.data.get('gender')!.rows(g.state, { task: 't', target: 't', who, adult: false, scan: '' })
  it('固定的人（還沒變成角色也算）、只有角色資料的臨時的人都有；沒有性別的不列；主角不重複', () => {
    const fixed = C.npc!.find((n) => n.gender === 'female')!
    const { g } = world({ gender: 'female', actors: [{ id: 'tmp_1', name: '保全', role: 'npc', gender: 'male' }, { id: 'tmp_2', name: '無人機', role: 'npc' }] })
    expect(g.state.actors[fixed.id]).toBeUndefined()
    delete g.state.actors.tmp_2!.gender
    expect(rows(g, [g.state.pc!, fixed.id, 'tmp_1', 'tmp_2', 'tmp_1', 'nobody'])).toEqual(['主角：外觀性別女性（她）', `${fixed.name}：外觀性別女性（她）`, '保全：外觀性別男性（他）', '奈奈：外觀性別女性（她）'])
  })

  it('只有名字的（事件、戰敗、談案的開頭沒有 id）：照全名認；同名分不出是誰就不列，已經列了的不重複', () => {
    const { g } = world({ gender: 'female', actors: [{ id: 'tmp_1', name: '街坊', role: 'npc', gender: 'male' }, { id: 'tmp_2', name: '保全', role: 'npc', gender: 'male' }, { id: 'tmp_3', name: '保全', role: 'npc', gender: 'female' }] })
    const q = (scan: string, who: string[] = []): string[] => g.k.prompts.data.get('gender')!.rows(g.state, { task: 't', target: 't', who, adult: false, scan }).slice(1)
    expect(q('街坊和保全站在門口')).toEqual(['奈奈：外觀性別女性（她）', '街坊：外觀性別男性（他）'])
    expect(q('保全站在門口', ['tmp_3'])).toEqual(['保全：外觀性別女性（她）', '奈奈：外觀性別女性（她）'])
  })

  it.each(['隊友', '只被提到'])('雷是%s：寫正文與自由行動的判定都看得出是男性（長局 L9 的 0047、0058、0068、0107）', async (how) => {
    const { g, fake } = world({ gender: 'female', actors: how === '隊友' ? [{ id: 'npc_ray', name: '雷', role: 'companion', gender: 'male' }] : [] })
    if (how === '隊友') g.state.party.push('npc_ray')
    else g.k.changes.applyAll(g.state, [{ op: 'npcs.meet', npc: 'npc_ray', time: g.state.time, at: '' } as never])
    await g.act({ kind: 'free', text: how === '隊友' ? '看看四周' : '想起雷說過的話' })
    await g.textIdle()
    for (const task of ['judge', 'reward', 'narrate', 'polish']) expect(row(userOf(fake.requestsFor(task).at(-1)! as never), '雷'), task).toBe('雷：外觀性別男性（他）')
  })
})
