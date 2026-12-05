// 驗收測試：dev/work/M7-context-core.md（cpp-architect 角色；dev/adr/0036；dev/work/M7-context-design.md，使用者 W1～W8 都是 (a)）。
//   描述欄位的登錄表 k.prompts.desc、npc／faction 的描述欄位與檢查、揭露（gateHolds）、meta-schema 的 desc／suggest、
//   場景層（三種內建的挑法、欄位與截字、一筆一塊、黏著與場景備忘、提交）、世界書的開關與位置、system 不隨請求變（stable、volatile、shared、說明句）、
//   user 分段與斷點、配方的新欄位、描述與數字分開、meta.layers、重現。
// 不變式 2200～2217。只用測試自帶的最小假資料：假的描述（zone、spot、folk、guild）、假的任務（ctx_probe 黏著、ctx_loose 不黏著）、假的世界書；
// 不依賴 engine/data 的內容。不做詞表檢查：描述裡的字原樣送（最高準則）。

import { describe, expect, it } from 'vitest'
import type { AiRequest, ContentPack, DescField, DescribeDef, Feature, GameState, LoreHit, LoreQuery, Presence, SheetDef, SpecialMapEntry, TaskDef } from '../../src'
import {
  FACTION_DESC_FIELDS, FakeProvider, LORE_BUDGET, Limiter, MAX_CACHE_BREAKPOINTS, MAX_SYSTEM_BREAKPOINTS, NPC_DESC_FIELDS, SCENE_KINDS, SCENE_KIND_NAMES, SCENE_LORE_CHARS,
  SCENE_MAX_BLOCKS, SCENE_NOTE, SceneMemoStore, USER_PART_SEPARATOR, charsOf, clone, descFieldProblems, eachOf, effectCtx, fieldTableProblems, fieldsOf, gateHolds,
  joinSystem, knowsProblems, markersInLayout, planScene, ruleSections, runTask, sanitizeRecipe, sanitizeRecipeTune, secretProblems,
} from '../../src'
import { inputOf, sectionOf } from '../../src/shell/ai/fakeProvider'
import { makeActor, makeGame } from '../../src/testkit'

type Rec = Record<string, any>

// ---- 假的描述 ---------------------------------------------------------------------------------------------------------------

/** 假的世界：每一種描述讀自己的表；表裡沒有的 id 照樣板回（人：p_ 開頭的才回）。links 照表的 guild。 */
interface World {
  zone: Record<string, Rec>
  spot: Record<string, Rec>
  folk: Record<string, Rec>
  guild: Record<string, Rec>
  /** here 被問了幾次 */
  hereCalls: number
  /** zone、spot 連到勢力（g_zone、g_spot） */
  placeGuilds: boolean
}
const world = (o: Partial<World> = {}): World => ({ zone: {}, spot: {}, folk: {}, guild: {}, hereCalls: 0, placeGuilds: true, ...o })

const F = (id: string, name: string, more: Partial<DescField> = {}): DescField => ({ id, name, suggest: 50, max: 400, ...more })
const ZONE_FIELDS = [F('look', '樣子'), F('rule', '誰管')]
const SPOT_FIELDS = [F('look', '樣子')]
const FOLK_FIELDS = [F('mood', '心情'), F('want', '想要'), F('lust', '成人向', { adult: true })]
const GUILD_FIELDS = [F('creed', '信念')]

const textRow = (e: Rec, fields: readonly DescField[]): Array<[string, string]> => fields.filter((f) => typeof e[f.id] === 'string' && e[f.id] !== '').map((f) => [f.id, e[f.id] as string])

function descFeature(w: World): Feature {
  return {
    id: 'test_desc',
    install(k) {
      const zone = (id: string): Rec => w.zone[id] ?? { name: `區${id}`, look: `區${id}的樣子。` }
      const spot = (id: string): Rec => w.spot[id] ?? { name: `街${id}`, look: `街${id}的樣子。` }
      const folk = (id: string): Rec | undefined => w.folk[id] ?? (id.startsWith('p_') ? { name: `人${id}`, mood: `人${id}的心情。` } : undefined)
      const guild = (id: string): Rec | undefined => w.guild[id] ?? (id.startsWith('g_') ? { name: `會${id}`, creed: `會${id}的信念。` } : undefined)
      k.prompts.desc.define({
        kind: 'zone', owner: 'test_desc', role: 'place', rank: 10, fields: ZONE_FIELDS,
        read: (_s, id) => ({ name: zone(id).name, fields: textRow(zone(id), ZONE_FIELDS) }),
        here: (s) => { w.hereCalls++; return [s.location.district ?? 'none'] },
        links: (_s, id) => (w.placeGuilds ? [{ kind: 'guild', id: zone(id).guild ?? 'g_zone' }] : []),
      })
      k.prompts.desc.define({
        kind: 'spot', owner: 'test_desc', role: 'place', rank: 20, fields: SPOT_FIELDS,
        read: (_s, id) => ({ name: spot(id).name, fields: textRow(spot(id), SPOT_FIELDS) }),
        here: (s) => { w.hereCalls++; return [s.location.block ?? 'none'] },
        links: (_s, id) => (w.placeGuilds ? [{ kind: 'guild', id: spot(id).guild ?? 'g_spot' }] : []),
      })
      k.prompts.desc.define({
        kind: 'folk', owner: 'test_desc', role: 'person', rank: 20, fields: FOLK_FIELDS,
        read: (_s, id) => { const e = folk(id); return e ? { name: e.name, fields: textRow(e, FOLK_FIELDS) } : null },
        links: (_s, id) => { const g = folk(id)?.guild; return g ? [{ kind: 'guild', id: g }] : [] },
      })
      k.prompts.desc.define({
        kind: 'guild', owner: 'test_desc', role: 'faction', rank: 20, fields: GUILD_FIELDS,
        read: (_s, id) => { const e = guild(id); return e ? { name: e.name, fields: textRow(e, GUILD_FIELDS) } : null },
      })
    },
  }
}

// ---- 假的任務 ---------------------------------------------------------------------------------------------------------------

interface ProbeIn { who?: string[]; where?: Array<{ kind: string; id: string }>; factions?: string[]; note?: string }
const probeTask = (id: string): TaskDef<ProbeIn, string> => ({
  id, owner: 'test', size: 'S', output: 'text', onExhausted: 'fallback',
  prompt: { sections: ruleSections({ role: `測試任務 ${id}。` }), hard: [], output: '交一段字。' },
  build: (i) => ({
    sections: [['ask', i.note ?? '問一下'], ['input', JSON.stringify(i)]],
    ...(i.who ? { who: [...i.who] } : {}), ...(i.where ? { where: i.where.map((r) => ({ ...r })) } : {}), ...(i.factions ? { factions: [...i.factions] } : {}),
  }),
  check: (raw) => (raw === 'bad' ? { ok: false, errors: ['壞的'] } : { ok: true, value: String(raw) }),
  fallback: () => '',
})

const SCENE_RECIPE = (o: { place?: Rec; faction?: Rec; person?: Rec } = {}) => [
  { kind: 'place_desc', count: [4, 0, 4], chars: 2000, each: 400, ...o.place },
  { kind: 'faction_desc', count: [4, 0, 6], chars: 2000, each: 400, ...o.faction },
  { kind: 'person_desc', count: [8, 0, 20], chars: 4000, each: 400, ...o.person },
]
const DEFAULT_TASKS = (): Rec[] => [
  { task: 'ctx_probe', recipe: SCENE_RECIPE(), scene: { cache: true } },
  { task: 'ctx_loose', recipe: SCENE_RECIPE() },
]

interface Setup { w?: World; tasks?: Rec[]; shared?: Rec; fake?: FakeProvider; features?: Feature[]; promptset?: unknown; actors?: ReturnType<typeof makeActor>[]; content?: ContentPack[]; map?: string; seed?: number }
function setup(o: Setup = {}) {
  const w = o.w ?? world()
  const fake = o.fake ?? new FakeProvider()
  const t = makeGame({
    fake, features: [descFeature(w), ...(o.features ?? [])], promptDefaults: { version: '0.1.0', shared: o.shared ?? {}, tasks: o.tasks ?? DEFAULT_TASKS() },
    ...(o.promptset !== undefined ? { promptset: o.promptset } : {}), ...(o.actors ? { actors: o.actors } : {}), ...(o.content ? { content: o.content } : {}), seed: o.seed ?? 7,
  })
  for (const id of ['ctx_probe', 'ctx_loose']) t.game.tasks.register(probeTask(id))
  if (o.map) t.game.enterMap(o.map)
  return { game: t.game, fake, w }
}
type G = ReturnType<typeof setup>

const envOf = (g: G) => ({ hub: g.game.hub, limiter: new Limiter(), probe: g.game.probe, now: () => 0, idleTimeoutMs: 60_000, prompts: g.game.prompts })
const run = (g: G, task: string, input: ProbeIn, adult = false) => runTask(envOf(g), g.game.tasks.get(task)! as TaskDef<ProbeIn, string>, input, { settings: g.game.settings, ...(adult ? { adult: true } : {}) })
const preview = (g: G, task: string, input: unknown, o: Rec = {}) => g.game.prompts.preview(task, input, o)
const refs = (p: ReturnType<typeof preview>, kind?: string): string[] => (p.composed.scene?.blocks ?? []).filter((b) => !kind || b.kind === kind).map((b) => b.ref)
const lastReq = (g: G, task: string): AiRequest => g.fake.requestsFor(task).at(-1)!
const lastUser = (r: AiRequest) => [...r.messages].reverse().find((m) => m.role === 'user')!
const sceneTexts = (r: AiRequest): string[] => (lastUser(r).parts ?? []).slice(0, -1).map((p) => p.text)
const blockRefs = (r: AiRequest): string[] => sceneTexts(r).map((t) => /^<(\w+) (?:id="([^"]*)"(?: kind="([^"]*)")?)?(?:name="([^"]*)")?/.exec(t)!).map((m) => (m[3] ? `${m[3]}:${m[2]}` : m[2] ?? m[4]!))
const len = (s: string): number => Array.from(s).length

// ---- 格子地圖（看得到的人；照 M6-people-core 的寫法） -------------------------------------------------------------------------
function sheetOf(id: string, layout: string[]): SheetDef {
  const def = { id, name: `圖 ${id}`, size: [layout[0]!.length, layout.length], layout } as SheetDef
  const marks = markersInLayout(def)
  return { ...def, cells: marks.filter((m) => m.mark !== '!').map((m) => ({ id: m.id, at: m.at, mark: m.mark, name: `標記 ${m.id}` })) }
}
// 院子：主角在入口 (0,1)；(2,4) 在上鎖的門後面（看不到）
const YARD = { id: 'map_yard', kind: 'block', size: [10, 6], sheets: [sheetOf('yard', ['##########', 'E........#', '#........#', '####%#####', '#........#', '##########'])] } as unknown as SpecialMapEntry
const MAPS: ContentPack = { id: 'ctx_maps', content: { special_map: [YARD] } as unknown as ContentPack['content'] }
const P = (id: string, x: number, y: number): Presence => ({ id, name: `名字${id}`, at: [x, y] })
const crowd = (people: Presence[]): Feature => ({ id: 'test_crowd', install: (k) => k.grid.peopleOn('test_crowd', () => people) })
const gridSetup = (o: Setup = {}) => setup({ ...o, content: [MAPS], features: [crowd([P('p_d', 2, 1), P('p_near', 1, 1), P('p_c', 2, 2), P('p_hid', 2, 4)]), ...(o.features ?? [])], map: 'map_yard' })

// =================================================================================================================================
describe('2200：描述欄位的登錄表 k.prompts.desc', () => {
  const def = (kind: string, role: DescribeDef['role'], rank: number, more: Partial<DescribeDef> = {}): DescribeDef => ({
    kind, owner: 'test', role, rank, fields: [F('look', '樣子', { suggest: 10, max: 20 })], read: () => null, ...more,
  })

  it('同一個 kind 登記兩次丟錯（點名 kind 與 owner）；suggest > max、role 不對、欄位 id 重複、kind 不合格、read 不是函式都丟錯；byRole 照 rank 再照 kind', () => {
    const { game } = setup()
    const d = game.k.prompts.desc
    d.define(def('zz_b', 'place', 20))
    d.define(def('zz_a', 'place', 20))
    d.define(def('zz_c', 'place', 5))
    expect(() => d.define(def('zz_a', 'place', 1))).toThrow(/zz_a.*test|test.*zz_a/)
    expect(() => d.define(def('zz_d', 'place', 1, { fields: [F('look', '樣子', { suggest: 30, max: 20 })] }))).toThrow(/zz_d/)
    expect(() => d.define(def('zz_e', 'thing' as never, 1))).toThrow(/zz_e/)
    expect(() => d.define(def('zz_f', 'place', 1, { fields: [F('look', 'a'), F('look', 'b')] }))).toThrow(/zz_f/)
    expect(() => d.define(def('Bad Kind', 'place', 1))).toThrow()
    expect(() => d.define(def('zz_g', 'place', 1, { read: 'x' as never }))).toThrow(/zz_g/)
    expect(d.byRole('place').map((x) => x.kind).filter((k) => k.startsWith('zz_'))).toEqual(['zz_c', 'zz_a', 'zz_b'])
    expect(d.get('zz_c')!.owner).toBe('test')
    expect(d.list().some((x) => x.kind === 'zone')).toBe(true)
  })

  it('外殼內建的 pc（person、rank 10）與 faction（faction、rank 10，欄位是 FACTION_DESC_FIELDS）；功能登記過同一個 kind 就不登記', () => {
    const { game } = setup()
    expect(game.k.prompts.desc.get('pc')).toMatchObject({ role: 'person', rank: 10, owner: 'shell' })
    expect(game.k.prompts.desc.get('faction')).toMatchObject({ role: 'faction', rank: 10, owner: 'shell' })
    expect(game.k.prompts.desc.get('faction')!.fields.map((f) => f.id)).toEqual(FACTION_DESC_FIELDS.map((f) => f.id))
    const own: Feature = { id: 'own_pc', install: (k) => k.prompts.desc.define({ kind: 'pc', owner: 'own_pc', role: 'person', rank: 5, fields: [F('look', '外觀')], read: () => null }) }
    expect(makeGame({ features: [own] }).game.k.prompts.desc.get('pc')!.owner).toBe('own_pc')
  })

  it('給介面的讀法：describers() 照 role 再照 rank；SCENE_KINDS 與 SCENE_KIND_NAMES；注入配方的資料種類不能用這三個 id', () => {
    const { game } = setup()
    const list = game.prompts.describers()
    expect(list.map((x) => x.role)).toEqual([...list.map((x) => x.role)].sort((a, b) => ['place', 'person', 'faction'].indexOf(a) - ['place', 'person', 'faction'].indexOf(b)))
    expect(list.filter((x) => x.role === 'place').map((x) => x.kind)).toEqual(['zone', 'spot'])
    expect(list.find((x) => x.kind === 'folk')!.fields.map((f) => f.id)).toEqual(['mood', 'want', 'lust'])
    expect([...SCENE_KINDS]).toEqual(['place_desc', 'person_desc', 'faction_desc'])
    expect(SCENE_KIND_NAMES).toEqual({ place_desc: '地點', person_desc: '人', faction_desc: '勢力' })
    for (const id of SCENE_KINDS) expect(() => game.k.prompts.data.define({ id, owner: 'test', name: 'x', rows: () => [] })).toThrow(new RegExp(id))
  })
})

// =================================================================================================================================
describe('2201：npc 與 faction 的描述欄位與檢查（只看格式與字數，不看內容）', () => {
  const npc = (o: Rec = {}): Rec => ({ id: 'npc_t', name: '測試', ...o })

  it('NPC_DESC_FIELDS 照 DATA 1.4 節的順序與上限；faction 的十欄', () => {
    expect(NPC_DESC_FIELDS.map((f) => f.id)).toEqual(['appearance', 'outfit', 'personality', 'background', 'work', 'wants', 'fears', 'leanings', 'hook', 'lines', 'pitch', 'adult_notes', 'secret', 'knows'])
    expect(NPC_DESC_FIELDS.find((f) => f.id === 'appearance')).toMatchObject({ suggest: 150, max: 400 })
    expect(NPC_DESC_FIELDS.find((f) => f.id === 'lines')).toMatchObject({ suggest: 40, max: 80, list: { suggest: 4, max: 6 } })
    expect(NPC_DESC_FIELDS.find((f) => f.id === 'adult_notes')!.adult).toBe(true)
    expect(NPC_DESC_FIELDS.find((f) => f.id === 'secret')).toMatchObject({ special: 'secret', name: '秘密', suggest: 120, max: 300 })
    expect(NPC_DESC_FIELDS.find((f) => f.id === 'knows')).toMatchObject({ special: 'knows', name: '認識', max: 40, list: { max: 8 } })
    expect(FACTION_DESC_FIELDS.map((f) => f.id)).toEqual(['business', 'look', 'history', 'creed', 'leader', 'inside', 'hold', 'rivals', 'culture', 'voice'])
    for (const f of [...NPC_DESC_FIELDS, ...FACTION_DESC_FIELDS]) expect(f.suggest, f.id).toBeLessThanOrEqual(f.max)
  })

  it('appearance 401 字回錯、400 字沒有；lines 7 句回錯、每句 81 字回錯；secret.gate.minSink 101 回錯；knows 的 npc 不是 npc_ 開頭回錯、9 筆回錯', () => {
    const p = (e: Rec) => descFieldProblems(e, NPC_DESC_FIELDS)
    expect(p(npc({ appearance: '字'.repeat(401) }))).not.toEqual([])
    expect(p(npc({ appearance: '字'.repeat(400) }))).toEqual([])
    expect(p(npc({ appearance: 3 }))).not.toEqual([])
    expect(p(npc({ lines: Array(7).fill('一句。') }))).not.toEqual([])
    expect(p(npc({ lines: Array(6).fill('一句。') }))).toEqual([])
    expect(p(npc({ lines: ['字'.repeat(81)] }))).not.toEqual([])
    expect(p(npc({ lines: '一句。' }))).not.toEqual([])
    expect(secretProblems({ text: '秘密。', gate: { minSink: 101 } })).not.toEqual([])
    expect(secretProblems({ text: '秘密。', gate: { minSink: 100, flags: ['f_a'] } })).toEqual([])
    expect(secretProblems({ text: '字'.repeat(301), gate: {} })).not.toEqual([])
    expect(secretProblems('秘密')).not.toEqual([])
    expect(knowsProblems([{ npc: 'gen_x', rel: '朋友' }])).not.toEqual([])
    expect(knowsProblems([{ npc: 'npc_x', rel: '朋友' }])).toEqual([])
    expect(knowsProblems(Array(9).fill({ npc: 'npc_x', rel: '朋友' }))).not.toEqual([])
    expect(knowsProblems([{ npc: 'npc_x', rel: '字'.repeat(41) }])).not.toEqual([])
    expect(knowsProblems([{ npc: 'npc_x', rel: '' }])).not.toEqual([])
    // descFieldProblems 把 special 的兩欄交給 secretProblems、knowsProblems
    expect(p(npc({ secret: { text: '秘密。', gate: { minSink: 101 } } }))).not.toEqual([])
    expect(p(npc({ knows: [{ npc: 'gen_x', rel: '朋友' }] }))).not.toEqual([])
  })

  it('內容種類 npc 與 faction 的 validate 接上這些檢查；含任何字詞的描述都不回錯（不篩選）', () => {
    const { game } = setup()
    expect(game.k.content.validate('npc', [npc({ appearance: '字'.repeat(401) })])).not.toEqual([])
    expect(game.k.content.validate('npc', [npc({ secret: { text: '秘密。', gate: { minSink: 101 } } })])).not.toEqual([])
    const anything = '血、性、毒品、髒話、<script>alert(1)</script>、未審的字。'
    expect(game.k.content.validate('npc', [npc({ appearance: anything, personality: anything, adult_notes: anything, lines: [anything.slice(0, 40)], secret: { text: anything, gate: { flags: ['x'] } }, knows: [{ npc: 'npc_y', rel: '前任' }] })])).toEqual([])
    const fac = { id: 'f_t', name: '測試會', short: '測', class: 'street' }
    expect(game.k.content.validate('faction', [{ ...fac, look: '字'.repeat(301) }])).not.toEqual([])
    expect(game.k.content.validate('faction', [{ ...fac, look: anything, voice: anything }])).toEqual([])
  })
})

// =================================================================================================================================
describe('2202：揭露的條件 gateHolds', () => {
  it('旗標全部成立而且主角的沉溺到下限；filter:no_x 在篩選關掉 x 時成立；undefined、false、0、空字串是不成立', () => {
    const { game } = setup()
    const s = clone(game.state)
    s.flags = { f_a: true, f_b: 0, f_c: '', f_d: 'yes' }
    s.actors[s.pc!]!.sink = 30
    expect(gateHolds(s, {})).toBe(true)
    expect(gateHolds(s, { flags: ['f_a', 'f_d'] })).toBe(true)
    expect(gateHolds(s, { flags: ['f_a', 'f_b'] })).toBe(false)
    expect(gateHolds(s, { flags: ['f_c'] })).toBe(false)
    expect(gateHolds(s, { flags: ['f_missing'] })).toBe(false)
    expect(gateHolds(s, { minSink: 30 })).toBe(true)
    expect(gateHolds(s, { minSink: 31 })).toBe(false)
    expect(gateHolds(s, { flags: ['filter:no_tg_x'] })).toBe(false)
    s.rules.contentOff = ['tg_x']
    expect(gateHolds(s, { flags: ['filter:no_tg_x'] })).toBe(true)
    expect(gateHolds(s, { flags: ['filter:tg_x'] })).toBe(false)
  })
})

// =================================================================================================================================
describe('2203：欄位表的 meta-schema 收 x-cpp.desc 與 x-cpp.suggest', () => {
  const table = (meta: Rec) => ({
    kind: 'faction', 'x-cpp': { category: 'world', group: '勢力', label: '勢力', edit: 'form', order: 1 },
    type: 'object', required: ['id', 'name'],
    properties: {
      id: { type: 'string', 'x-cpp': { label: 'id' } },
      name: { $ref: 'cpp:text', 'x-cpp': { label: '名字' } },
      look: { type: 'string', maxLength: 300, 'x-cpp': { label: '樣子', help: '這個勢力看起來的樣子，建議 100 字以內。', widget: 'longtext', ...meta } },
      lines: { type: 'array', maxItems: 6, items: { type: 'string', maxLength: 80 }, 'x-cpp': { label: '台詞', widget: 'list', desc: true, suggest: 40 } },
    },
    examples: [{ id: 'f_a', name: 'A' }, { id: 'f_b', name: 'B', look: '樣子。', lines: ['一句。'] }],
  })

  it('desc: true、suggest: 正整數 合格；desc 寫成字串、suggest 是 0 或小數被擋', () => {
    expect(fieldTableProblems(table({ desc: true, suggest: 100 }))).toEqual([])
    expect(fieldTableProblems(table({ desc: 'yes', suggest: 100 }))).not.toEqual([])
    expect(fieldTableProblems(table({ desc: true, suggest: 0 }))).not.toEqual([])
    expect(fieldTableProblems(table({ desc: true, suggest: 1.5 }))).not.toEqual([])
  })
})

// =================================================================================================================================
describe('2204：挑法（地點、人、勢力；同一筆只算一次，再取配方的筆數）', () => {
  it('人：who 照給的順序 → 看得到的人照距離（同距離照 id；看不到的不算）；勢力：給的 → 人的 links → 地點由內到外的 links，同一個只出一次', () => {
    const w = world({ folk: { p_b: { name: '乙', mood: '乙的心情。', guild: 'g_b' }, p_a: { name: '甲', mood: '甲的心情。', guild: 'g_a' }, p_near: { name: '近', mood: '近的心情。', guild: 'g_b' } } })
    const g = gridSetup({ w })
    const p = preview(g, 'ctx_loose', { who: ['p_b', 'p_a'] })
    expect(refs(p, 'person')).toEqual(['p_b', 'p_a', 'p_near', 'p_c', 'p_d'])
    expect(refs(p, 'faction')).toEqual(['guild:g_b', 'guild:g_a', 'guild:g_spot', 'guild:g_zone'])
    const loc = g.game.state.location
    expect(refs(p, 'place')).toEqual([`zone:${loc.district ?? 'none'}`, `spot:${loc.block ?? 'none'}`])
    // 固定的順序：地點 → 勢力 → 人
    expect(p.composed.scene!.blocks.map((b) => b.kind)).toEqual(['place', 'place', 'faction', 'faction', 'faction', 'faction', 'person', 'person', 'person', 'person', 'person'])
    // 給的勢力在最前面
    expect(refs(preview(g, 'ctx_loose', { who: ['p_b'], factions: ['g_given', 'g_b'] }), 'faction')).toEqual(['guild:g_given', 'guild:g_b', 'guild:g_spot', 'guild:g_zone'])
  })

  it('where 有給時照它、不問 here（不黏著的任務）；筆數照配方截', () => {
    const w = world()
    const g = setup({ w })
    const before = w.hereCalls
    const p = preview(g, 'ctx_loose', { where: [{ kind: 'spot', id: 's_far' }, { kind: 'zone', id: 'z_far' }] })
    expect(refs(p, 'place')).toEqual(['spot:s_far', 'zone:z_far'])
    expect(w.hereCalls).toBe(before)
    const few = setup({ tasks: [{ task: 'ctx_loose', recipe: SCENE_RECIPE({ person: { count: [2, 0, 4] } }) }] })
    expect(refs(preview(few, 'ctx_loose', { who: ['p_a', 'p_b', 'p_c'] }), 'person')).toEqual(['p_a', 'p_b'])
  })

  it('同一個人問每一個 person 的描述，有回答的欄位接在一起（照 rank）；不是誰的描述都不回答就不列', () => {
    const g = setup({ actors: [makeActor({ id: 'cp_x', name: '夥伴', role: 'companion', ext: { profile: { look: { hair: '黑色短髮' } } } })] })
    const extra: DescribeDef = { kind: 'folk2', owner: 'test', role: 'person', rank: 30, fields: [F('job', '本業')], read: (_s, id) => (id === 'p_a' ? { name: '甲', fields: [['job', '修車。']] } : null) }
    g.game.k.prompts.desc.define(extra)
    const p = preview(g, 'ctx_loose', { who: ['p_a', 'nobody'] })
    expect(refs(p, 'person')).toEqual(['p_a'])
    const a = p.composed.scene!.blocks.find((b) => b.ref === 'p_a')!.text
    expect(a.indexOf('心情：')).toBeLessThan(a.indexOf('本業：'))
  })
})

// =================================================================================================================================
describe('2205：欄位與截字', () => {
  it('fields 沒列的描述 kind 不送；adult 欄位一般路由不送、成人路由送；欄位照登記的順序（不照 fields 寫的順序）', () => {
    const w = world({ folk: { p_a: { name: '甲', mood: '心。', want: '要。', lust: '慾。' } } })
    const g = setup({ w, tasks: [{ task: 'ctx_loose', recipe: SCENE_RECIPE({ place: { fields: { spot: ['look'] } }, person: { fields: { folk: ['lust', 'want', 'mood'] } } }) }] })
    const gen = preview(g, 'ctx_loose', { who: ['p_a'] })
    expect(refs(gen, 'place').every((r) => r.startsWith('spot:'))).toBe(true)
    const a = gen.composed.scene!.blocks.find((b) => b.ref === 'p_a')!.text
    expect(a).toContain('心情：心。\n想要：要。')
    expect(a).not.toContain('慾。')
    const adult = preview(g, 'ctx_loose', { who: ['p_a'] }, { adult: true })
    expect(adult.composed.scene!.blocks.find((b) => b.ref === 'p_a')!.text).toContain('成人向：慾。')
  })

  it('一筆超過 each：從最後一欄整欄拿掉；只剩第一欄還超過：截到 each 以內最後一個「。」，沒有句號就硬截；整類超過 chars：照順序拿掉後面整筆', () => {
    // 一筆的字數是「欄位名：內容」一行一欄接起來（不含標籤那兩行）
    const w = world({
      folk: {
        p_a: { name: '甲', mood: '甲'.repeat(10) + '。', want: '乙'.repeat(20) },
        p_b: { name: '乙', mood: '一二三。四五六。七八九十' },
        p_c: { name: '丙', mood: '一二三四五六七八九十一二' },
      },
    })
    const tune = (person: Rec) => ({ format: 'cpp-promptset', name: 'x', tasks: { ctx_loose: { recipe: { person_desc: person } } } })
    const g = setup({ w })
    const body = (p: ReturnType<typeof preview>, ref: string): string => p.composed.scene!.blocks.find((b) => b.ref === ref)!.text.split('\n').slice(1, -1).join('\n')
    const dropped = preview(g, 'ctx_loose', { who: ['p_a'] }, { promptset: tune({ each: 30 }) })
    expect(body(dropped, 'p_a')).toBe(`心情：${'甲'.repeat(10)}。`)
    const cut = preview(g, 'ctx_loose', { who: ['p_b', 'p_c'] }, { promptset: tune({ each: 10 }) })
    expect(body(cut, 'p_b')).toBe('心情：一二三。')
    expect(len(body(cut, 'p_c'))).toBe(10)
    // 整類：三個人每人 14 字；chars 30 只放得下兩個
    const w2 = world({ folk: Object.fromEntries(['p_a', 'p_b', 'p_c'].map((id) => [id, { name: id, mood: '心'.repeat(10) + '。' }])) })
    const g2 = setup({ w: w2 })
    expect(refs(preview(g2, 'ctx_loose', { who: ['p_a', 'p_b', 'p_c'] }, { promptset: tune({ chars: 30 }) }), 'person')).toEqual(['p_a', 'p_b'])
  })
})

// =================================================================================================================================
describe('2206：一筆一塊', () => {
  it('每一筆一個標籤、沒有外層的標籤；屬性值的 " < > 換成全形；描述裡的字原樣（含任何詞）；list 用「／」接', () => {
    const raw = '<b>粗口</b> 與 "引號" 照原樣'
    const w = world({ folk: { p_a: { name: '甲"<乙>', mood: raw } }, zone: {}, spot: {} })
    const g = setup({ w })
    g.game.k.prompts.desc.define({ kind: 'talker', owner: 'test', role: 'person', rank: 40, fields: [F('lines', '台詞', { list: { suggest: 4, max: 6 } })], read: (_s, id) => (id === 'p_a' ? { name: '甲', fields: [['lines', ['第一句。', '第二句。']]] } : null) })
    const p = preview(g, 'ctx_loose', { who: ['p_a'] })
    const a = p.composed.scene!.blocks.find((b) => b.ref === 'p_a')!.text
    expect(a.startsWith('<person id="p_a" name="甲＂＜乙＞">\n')).toBe(true)
    expect(a.endsWith('\n</person>')).toBe(true)
    expect(a).toContain(`心情：${raw}`)
    expect(a).toContain('台詞：第一句。／第二句。')
    const z = p.composed.scene!.blocks.find((b) => b.kind === 'place')!.text
    expect(z).toMatch(/^<place id="[^"]+" kind="zone" name="[^"]+">\n樣子：/)
    const fac = p.composed.scene!.blocks.find((b) => b.ref === 'guild:g_zone')!.text
    expect(fac).toMatch(/^<faction id="g_zone" name="會g_zone">\n信念：會g_zone的信念。\n<\/faction>$/)
    // user 訊息裡沒有包場景層的外層標籤
    for (const t of ['<scene>', '<worldbook>', '<descriptions>']) expect(p.request.messages.map((m) => m.content).join('\n')).not.toContain(t)
  })
})

// =================================================================================================================================
describe('2207：黏著（scene.cache 開的任務）', () => {
  it('同一個場景連續三次：第二次多一個人、第三次少一個人；第三次的塊以第二次的序列開頭（只往後加、走了的人還在）', async () => {
    const g = setup({ w: world({ placeGuilds: false }) })
    await run(g, 'ctx_probe', { who: ['p_a'] })
    const one = blockRefs(lastReq(g, 'ctx_probe'))
    await run(g, 'ctx_probe', { who: ['p_b', 'p_a'] })
    const two = blockRefs(lastReq(g, 'ctx_probe'))
    await run(g, 'ctx_probe', { who: ['p_b'] })
    const three = blockRefs(lastReq(g, 'ctx_probe'))
    expect(two.slice(0, one.length)).toEqual(one)
    expect(two.at(-1)).toBe('p_b')
    expect(three.slice(0, two.length)).toEqual(two)
    expect(three).toContain('p_a')
    // 預覽看得到：留著的、這一次新加的
    const p = preview(g, 'ctx_probe', { who: ['p_b', 'p_c'] })
    expect(p.composed.scene!.rebuilt).toBe(false)
    expect(p.composed.scene!.blocks.map((b) => [b.ref, b.status]).slice(-2)).toEqual([['p_b', 'kept'], ['p_c', 'new']])
  })

  it('換了街區（場景鍵變了）之後重排；超過 SCENE_MAX_BLOCKS 塊重排；一筆的字變了照新的字送、位置不動', async () => {
    const w = world({ placeGuilds: false })
    const g = setup({ w })
    await run(g, 'ctx_probe', { who: ['p_a', 'p_b'] })
    const before = blockRefs(lastReq(g, 'ctx_probe'))
    w.folk.p_a = { name: '甲', mood: '換了心情。' }
    await run(g, 'ctx_probe', { who: ['p_b', 'p_a'] })
    const after = lastReq(g, 'ctx_probe')
    expect(blockRefs(after)).toEqual(before)
    expect(sceneTexts(after)[before.indexOf('p_a')]).toContain('換了心情。')
    g.game.commit({ kind: 'system', action: 'test.go', location: {}, party: [], timeline: [], changes: [{ op: 'location', to: { ...g.game.state.location, block: 'other_block' } }], outcome: { result: 'ok', summary: '測試。' } } as never)
    const moved = preview(g, 'ctx_probe', { who: ['p_b'] })
    expect(moved.composed.scene!.rebuilt).toBe(true)
    expect(moved.composed.scene!.blocks.every((b) => b.status === 'new')).toBe(true)
    expect(refs(moved, 'person')).toEqual(['p_b'])
    // 兩個地點 + 10 個人 = 12 塊；再多一個人就是 13 塊：重排
    expect(SCENE_MAX_BLOCKS).toBe(12)
    // 人的 count 放到 12，才挑得到 11 個人
    const big = setup({ w: world({ placeGuilds: false }), tasks: [{ task: 'ctx_probe', recipe: SCENE_RECIPE({ person: { count: [12, 0, 20] } }), scene: { cache: true } }] })
    const ten = Array.from({ length: 10 }, (_, i) => `p_${String.fromCharCode(97 + i)}`)
    await run(big, 'ctx_probe', { who: ten })
    expect(preview(big, 'ctx_probe', { who: ten }).composed.scene!.rebuilt).toBe(false)
    expect(preview(big, 'ctx_probe', { who: ten }).composed.scene!.blocks).toHaveLength(12)
    const more = preview(big, 'ctx_probe', { who: [...ten, 'p_z'] })
    expect(more.composed.scene!.rebuilt).toBe(true)
  })

  it('planScene 是純函式：沒有備忘重排；鍵相同只往後加；讀不到了整個重排；超過 chars 重排', () => {
    const items = (refs: string[]) => refs.map((ref) => ({ kind: 'person' as const, ref, text: `<person id="${ref}" name="${ref}">\n心情：x。\n</person>` }))
    const o = { sticky: true, chars: 1000, blocks: SCENE_MAX_BLOCKS, read: (it: { ref: string }) => (it.ref === 'gone' ? null : `<person id="${it.ref}" name="${it.ref}">\n心情：x。\n</person>`) }
    const first = planScene(undefined, { key: 'k', items: items(['a', 'b']) }, o)
    expect(first.rebuilt).toBe(true)
    expect(first.next).toEqual({ key: 'k', items: [{ kind: 'person', ref: 'a' }, { kind: 'person', ref: 'b' }] })
    const second = planScene(first.next, { key: 'k', items: items(['c', 'a']) }, o)
    expect(second.rebuilt).toBe(false)
    expect(second.blocks.map((b) => [b.ref, b.status])).toEqual([['a', 'kept'], ['b', 'kept'], ['c', 'new']])
    expect(planScene({ key: 'k', items: [{ kind: 'person', ref: 'gone' }] }, { key: 'k', items: items(['a']) }, o).rebuilt).toBe(true)
    expect(planScene(second.next, { key: 'k2', items: items(['a']) }, o).blocks.map((b) => b.ref)).toEqual(['a'])
    expect(planScene(second.next, { key: 'k', items: items(['d']) }, { ...o, chars: 10 }).rebuilt).toBe(true)
    const loose = planScene(second.next, { key: 'k', items: items(['d']) }, { ...o, sticky: false })
    expect(loose.blocks.map((b) => [b.ref, b.status])).toEqual([['d', 'new']])
  })
})

// =================================================================================================================================
describe('2208：不黏著', () => {
  it('scene.cache 沒開的任務每次照固定的順序，不讀也不寫備忘', async () => {
    const g = setup({ w: world({ placeGuilds: false }) })
    await run(g, 'ctx_loose', { who: ['p_a'] })
    await run(g, 'ctx_loose', { who: ['p_b'] })
    expect(blockRefs(lastReq(g, 'ctx_loose')).filter((r) => r.startsWith('p_'))).toEqual(['p_b'])
    expect(g.game.prompts.scene.get('ctx_loose|general')).toBeUndefined()
    expect(lastUser(lastReq(g, 'ctx_loose')).parts!.some((p) => p.cache)).toBe(false)
  })
})

// =================================================================================================================================
describe('2209：提交場景備忘', () => {
  it('預覽與試跑不改備忘；runTask 第一次嘗試送出時寫，自動重試不再寫；讀檔、開新局之後備忘是空的', async () => {
    // 試跑也照劇本走（壞的一次、自動重試好的一次），runTask 再一輪
    const fake = new FakeProvider({ byTask: { ctx_probe: [{ text: 'bad' }, { text: 'ok' }, { text: 'bad' }, { text: 'ok' }] } })
    const g = setup({ fake })
    preview(g, 'ctx_probe', { who: ['p_a'] })
    await g.game.prompts.trial('ctx_probe', { who: ['p_a'] })
    expect(g.game.prompts.scene.get('ctx_probe|general')).toBeUndefined()
    const store = g.game.prompts.scene
    const sets: string[] = []
    const orig = store.set.bind(store)
    store.set = (slot, memo) => { sets.push(slot); orig(slot, memo) }
    const out = await run(g, 'ctx_probe', { who: ['p_a'] })
    expect(out.attempts).toHaveLength(2)
    expect(sets).toEqual(['ctx_probe|general'])
    expect(store.get('ctx_probe|general')!.items.some((i) => i.ref === 'p_a')).toBe(true)
    await run(g, 'ctx_probe', { who: ['p_a'] }, true)
    expect(sets).toEqual(['ctx_probe|general', 'ctx_probe|adult'])
    expect(g.game.load(g.game.save())).toBeNull()
    expect(store.get('ctx_probe|general')).toBeUndefined()
    await run(g, 'ctx_probe', { who: ['p_a'] })
    g.game.newGame({ seed: 3 })
    expect(store.get('ctx_probe|general')).toBeUndefined()
    // 存檔裡沒有場景備忘
    expect(g.game.save()).not.toContain('ctx_probe|general')
  })

  it('SceneMemoStore：get、set、clear', () => {
    const s = new SceneMemoStore()
    s.set('a|general', { key: 'k', items: [{ kind: 'place', ref: 'zone:x' }] })
    expect(s.get('a|general')!.key).toBe('k')
    s.clear()
    expect(s.get('a|general')).toBeUndefined()
  })
})

// =================================================================================================================================
describe('2210：世界書的開關與放的位置', () => {
  const asked: LoreQuery[] = []
  const LORE: Feature = {
    id: 'test_lore',
    install(k) {
      k.hooks.on('ai.lore', 'test_lore', (q: LoreQuery): LoreHit[] => {
        asked.push({ ...q, state: undefined as never })
        const hits: LoreHit[] = [
          { id: 'l_const', name: '常駐', text: 'L_CONST', status: 'constant' },
          { id: 'l_hit', name: '觸發', text: 'L_HIT', status: 'triggered' },
          { id: 'l_adult', name: '成人常駐', text: 'L_ADULT', status: 'constant', adult: true },
        ]
        if (q.keep?.includes('l_old')) hits.push({ id: 'l_old', name: '之前的', text: 'L_OLD', status: 'triggered' })
        return hits
      })
    },
  }
  const of = (task: string) => asked.filter((q) => q.task === task)

  it('預設資料沒寫 lore 的任務不問 ai.lore（AI 送出時）；預覽時問而且帶 off: true，回答一律當 idle、什麼都不送；LORE_BUDGET 是 6,000', async () => {
    asked.length = 0
    expect(LORE_BUDGET).toBe(6_000)
    const g = setup({ features: [LORE] })
    await run(g, 'ctx_probe', { who: ['p_a'] })
    expect(of('ctx_probe')).toEqual([])
    const p = preview(g, 'ctx_probe', { who: ['p_a'] })
    expect(of('ctx_probe').at(-1)).toMatchObject({ off: true, explain: true, budget: 6_000 })
    expect(p.composed.lore.every((h) => h.status === 'idle')).toBe(true)
    expect(p.request.system).not.toContain('L_CONST')
    expect(JSON.stringify(p.request.messages)).not.toContain('L_HIT')
  })

  it('開著時 form 照「提示詞組 → 預設資料 → prose 是 full、其他 brief」；觸發的條目在場景層（<lore name>），常駐在 system，<worldbook> 不存在', async () => {
    asked.length = 0
    const tasks = [{ task: 'ctx_probe', recipe: SCENE_RECIPE(), scene: { cache: true }, lore: { on: true } }, { task: 'ctx_loose', lore: { on: true, form: 'full' } }, { task: 'narrate', lore: { on: true } }]
    const g = setup({ features: [LORE], tasks })
    await run(g, 'ctx_probe', { who: ['p_a'] })
    expect(of('ctx_probe').at(-1)).toMatchObject({ form: 'brief', explain: false })
    expect(of('ctx_probe').at(-1)!.off).toBeUndefined()
    const req = lastReq(g, 'ctx_probe')
    expect(req.system).toContain('L_CONST')
    expect(req.system).not.toContain('L_HIT')
    expect(sceneTexts(req).at(-1)).toBe('<lore name="觸發">\nL_HIT\n</lore>')
    expect(JSON.stringify(req)).not.toContain('worldbook')
    await run(g, 'ctx_loose', {})
    expect(of('ctx_loose').at(-1)!.form).toBe('full')
    const set = { format: 'cpp-promptset', name: 'x', tasks: { ctx_loose: { lore: { form: 'brief' } } } }
    preview(g, 'ctx_loose', {}, { promptset: set })
    expect(of('ctx_loose').at(-1)!.form).toBe('brief')
    await g.game.act({ kind: 'free', text: '看看四周' })
    expect(of('narrate').at(-1)!.form).toBe('full')
    // 提示詞組也可以把開關關掉
    asked.length = 0
    preview(g, 'ctx_loose', {}, { promptset: { format: 'cpp-promptset', name: 'x', tasks: { ctx_loose: { lore: { on: false } } } } })
    expect(of('ctx_loose').at(-1)!.off).toBe(true)
  })

  it('黏著的任務第二次請求帶 keep（這個場景已經送過的條目 id）；成人常駐跟著開關', async () => {
    asked.length = 0
    const g = setup({ features: [LORE], tasks: [{ task: 'ctx_probe', recipe: SCENE_RECIPE(), scene: { cache: true }, lore: { on: true } }, { task: 'ctx_loose', recipe: SCENE_RECIPE() }] })
    await run(g, 'ctx_probe', { who: ['p_a'] })
    expect(of('ctx_probe').at(-1)!.keep ?? []).toEqual([])
    await run(g, 'ctx_probe', { who: ['p_a'] })
    expect(of('ctx_probe').at(-1)!.keep).toEqual(['l_hit'])
    expect(preview(g, 'ctx_probe', { who: ['p_a'] }, { adult: true }).request.system).toContain('L_ADULT')
    expect(preview(g, 'ctx_loose', { who: ['p_a'] }, { adult: true }).request.system).not.toContain('L_ADULT')
  })
})

// =================================================================================================================================
describe('2211：system 不隨請求變', () => {
  const NARRATE_DEFAULTS = (o: Rec = {}) => [{ task: 'narrate', sections: { execution: '照報告寫。' }, recipe: SCENE_RECIPE(), volatile: ['buzz'], ...o }]

  it('寫正文的同一個任務：有沒有導演意圖、身邊有沒有人、閒話不同、場景層不同，systemParts 逐字相同；<buzz> 在每次的那一層，值空時不送', async () => {
    const g = setup({ tasks: NARRATE_DEFAULTS(), actors: [makeActor({ id: 'p_a', name: '甲', role: 'npc' })] })
    expect((await g.game.act({ kind: 'free', text: '看看四周' })).status).toBe('applied')
    const input = g.game.prompts.recent('narrate')[0]!.input as Rec
    const base = preview(g, 'narrate', input)
    expect(sectionOf(base.request, 'buzz')).toBeNull()
    const variants = [
      { ...input, direction: '慢慢寫' },
      { ...input, bystanders: [{ name: '路人', role: '店員' }] },
      { ...input, report: { ...input.report, people: [{ id: 'p_a', name: '甲' }] } },
    ]
    for (const v of variants) expect(preview(g, 'narrate', v).request.systemParts).toEqual(base.request.systemParts)
    expect(refs(preview(g, 'narrate', variants[2]), 'person')).toContain('p_a')
    // 閒話：傳到這一區的一則（核心的效果 buzz）
    const r = g.game.k.effects.resolve([{ kind: 'buzz', text: '聽說碼頭出事了。', pc: true }], effectCtx(g.game.k, g.game.state, { source: 'builtin' }))
    expect(r.errors).toEqual([])
    g.game.commit({ kind: 'system', action: 'test.buzz', location: {}, party: [], timeline: [], changes: r.changes, outcome: { result: 'ok', summary: '閒話。' } } as never)
    const buzzed = preview(g, 'narrate', input)
    expect(buzzed.request.systemParts).toEqual(base.request.systemParts)
    expect(sectionOf(buzzed.request, 'buzz')).toContain('聽說碼頭出事了。')
    // <buzz> 在 <data> 之後、任務其餘的段落（<mode>）之前
    const user = lastUser(buzzed.request).content
    expect(user.indexOf('<buzz>')).toBeLessThan(user.indexOf('<mode>'))
    // 不是 volatile 的 id 略過
    const g2 = setup({ tasks: NARRATE_DEFAULTS({ volatile: ['city', 'buzz'] }) })
    await g2.game.act({ kind: 'free', text: '看看四周' })
    expect(sectionOf(lastReq(g2, 'narrate'), 'city')).toBeNull()
  })

  it('寫正文的 direction、bystanders 兩段一直都在 system（不看這一次）；嚴格模式下 system 段落帶 when 卻沒有 stable 丟錯，點名任務與段落', async () => {
    const g = setup()
    await g.game.act({ kind: 'free', text: '看看四周' })
    const input = g.game.prompts.recent('narrate')[0]!.input as Rec
    const ids = preview(g, 'narrate', input).composed.blocks.map((b) => b.id)
    expect(ids).toEqual(expect.arrayContaining(['rules.direction', 'rules.bystanders']))
    const bad: TaskDef<ProbeIn, string> = { ...probeTask('ctx_bad'), prompt: { sections: ruleSections({ role: 'x', extra: [{ id: 'maybe', text: '有時候。', when: 'sometimes' }] }), hard: [], output: '交。' } }
    g.game.tasks.register(bad)
    expect(() => preview(g, 'ctx_bad', {})).toThrow(/ctx_bad.*maybe|maybe.*ctx_bad/)
    const ok: TaskDef<ProbeIn, string> = { ...probeTask('ctx_ok'), prompt: { sections: ruleSections({ role: 'x', extra: [{ id: 'chain', text: '鏈固定。', when: 'sometimes', stable: true }] }), hard: [], output: '交。' } }
    g.game.tasks.register(ok)
    expect(() => preview(g, 'ctx_ok', {})).not.toThrow()
  })

  it('每一個註冊的任務：system 段落的條件都宣告了 stable（預覽不丟錯）', async () => {
    const g = setup()
    for (const id of g.game.tasks.ids()) {
      const def = g.game.tasks.get(id)!
      for (const s of def.prompt?.sections ?? []) {
        if (typeof s === 'string') continue
        if (s.when || s.unless) expect(s.stable, `${id}.${s.id}`).toBe(true)
      }
    }
  })
})

// =================================================================================================================================
describe('2212：共用區塊與說明句', () => {
  it('shared: [style] 的任務在城市常駐之後有 <style>；配方有場景層的種類時有說明句，即使這一次場景層是空的', () => {
    const tasks = [
      { task: 'ctx_loose', recipe: [{ kind: 'person_desc', count: [4, 0, 4], chars: 1000 }], shared: ['style', 'city', 'nope'] },
      { task: 'ctx_probe' },
    ]
    const g = setup({ tasks, shared: { city: 'D_CITY', style: 'D_STYLE_BLOCK', scene_note: '' } })
    const p = preview(g, 'ctx_loose', {})
    const sys = p.request.system
    expect(sys).toContain('<style>\nD_STYLE_BLOCK\n</style>')
    expect(sys.indexOf('<city>')).toBeLessThan(sys.indexOf('<style>\nD_STYLE_BLOCK'))
    expect(sys.match(/<city>/g)).toHaveLength(1)
    expect(p.composed.scene?.blocks ?? []).toEqual([])
    expect(sys).toContain(SCENE_NOTE)
    expect(sys.indexOf('D_STYLE_BLOCK')).toBeLessThan(sys.indexOf(SCENE_NOTE))
    expect(preview(g, 'ctx_probe', {}).request.system).not.toContain(SCENE_NOTE)
    // 預設資料的 shared.scene_note 蓋過程式的句子（空字串照程式的）
    const g2 = setup({ tasks, shared: { scene_note: 'D_SCENE_NOTE' } })
    expect(preview(g2, 'ctx_loose', {}).request.system).toContain('D_SCENE_NOTE')
    // 配方的場景層全部被玩家關掉、世界書也關著：沒有說明句
    const off = { format: 'cpp-promptset', name: 'x', tasks: { ctx_loose: { recipe: { person_desc: { off: true } } } } }
    expect(preview(g, 'ctx_loose', {}, { promptset: off }).request.system).not.toContain(SCENE_NOTE)
  })
})

// =================================================================================================================================
describe('2213：user 分段與斷點', () => {
  it('有場景層時 parts 接起來等於 content；黏著的任務只有最後一塊場景標 cache；沒有場景層時不給 parts', async () => {
    const g = setup({ w: world({ placeGuilds: false }) })
    await run(g, 'ctx_probe', { who: ['p_a', 'p_b'] })
    const u = lastUser(lastReq(g, 'ctx_probe'))
    expect(u.parts!.map((p) => p.text).join(USER_PART_SEPARATOR)).toBe(u.content)
    expect(USER_PART_SEPARATOR).toBe('\n\n')
    const marks = u.parts!.map((p) => p.cache === true)
    expect(marks.filter(Boolean)).toHaveLength(1)
    expect(marks.at(-2)).toBe(true)
    expect(u.parts!.at(-1)!.text).toContain('<ask>')
    await run(g, 'ctx_loose', { who: ['p_a'] })
    expect(lastUser(lastReq(g, 'ctx_loose')).parts!.some((p) => p.cache)).toBe(false)
    const bare = setup({ tasks: [] })
    await run(bare, 'ctx_probe', { who: ['p_a'] })
    expect(lastUser(lastReq(bare, 'ctx_probe')).parts).toBeUndefined()
  })

  it('匯入的酒館預設生效時沒有 parts，場景層接在最後一則 user 的最前面、不標斷點', async () => {
    const imported = { name: '測試預設', on: true, entries: [{ id: 'A', name: 'A', role: 'system', text: 'A_TEXT', on: true, place: 'front' }, { id: 'U', name: 'U', role: 'user', text: 'U_TEXT', on: true, place: 'front' }], sampling: {} }
    const promptset = { format: 'cpp-promptset', name: 'st', imported }
    const g = setup({ promptset, tasks: [{ task: 'narrate', recipe: [{ kind: 'place_desc', count: [2, 0, 2], chars: 1000 }], scene: { cache: true } }] })
    expect((await g.game.act({ kind: 'free', text: '看看四周' })).status).toBe('applied')
    const req = lastReq(g, 'narrate')
    for (const m of req.messages) expect(m.parts).toBeUndefined()
    expect(lastUser(req).content.startsWith('<place ')).toBe(true)
  })

  it('joinSystem 最多 2 個斷點；整份最多 4 個', () => {
    expect(MAX_SYSTEM_BREAKPOINTS).toBe(2)
    expect(MAX_CACHE_BREAKPOINTS).toBe(4)
    const out = joinSystem([{ text: 'A', cache: true }, { text: 'B', cache: true }, { text: 'C', cache: true }, { text: 'D' }])
    expect(out.systemParts).toEqual([{ text: 'A', cache: true }, { text: 'B', cache: true }, { text: 'C' }, { text: 'D' }])
  })
})

// =================================================================================================================================
describe('2214：配方的新欄位 each、fields 與玩家的調整', () => {
  it('sanitizeRecipe 收 each、fields，壞的那一欄丟掉（整筆照收）', () => {
    const ok = sanitizeRecipe([{ kind: 'person_desc', count: [2, 0, 4], chars: 1000, each: 300, fields: { npc: ['personality', 'wants'], pc: ['look'] } }])!
    expect(ok[0]).toEqual({ kind: 'person_desc', count: [2, 0, 4], chars: 1000, each: 300, fields: { npc: ['personality', 'wants'], pc: ['look'] } })
    const bad = sanitizeRecipe([
      { kind: 'person_desc', count: [2, 0, 4], chars: 1000, each: 0, fields: { npc: 'personality' } },
      { kind: 'place_desc', count: [2, 0, 4], chars: 1000, each: 99_999, fields: { 'Bad Kind': ['look'] } },
      { kind: 'faction_desc', count: [2, 0, 4], chars: 1000, each: 1.5, fields: { faction: Array.from({ length: 25 }, (_, i) => `f${i}x`) } },
    ])!
    expect(bad).toEqual([
      { kind: 'person_desc', count: [2, 0, 4], chars: 1000 },
      { kind: 'place_desc', count: [2, 0, 4], chars: 1000 },
      { kind: 'faction_desc', count: [2, 0, 4], chars: 1000 },
    ])
  })

  it('RecipeTune 的 chars、each 夾在 1～RECIPE_MAX_CHARS；fields 照收；charsOf、eachOf、fieldsOf', () => {
    const t = sanitizeRecipeTune({ person_desc: { chars: 99_999, each: 0, fields: { folk: ['mood'] } }, place_desc: { chars: 'x', each: 2.5 } })
    expect(t.person_desc).toEqual({ chars: 8_000, each: 1, fields: { folk: ['mood'] } })
    expect(t.place_desc).toBeUndefined()
    const item = { kind: 'person_desc', count: [2, 0, 4] as [number, number, number], chars: 1000, each: 300, fields: { folk: ['mood', 'want'], zone: ['look'] } }
    expect(charsOf(item, undefined)).toBe(1000)
    expect(charsOf(item, { chars: 50 })).toBe(50)
    expect(eachOf(item, undefined)).toBe(300)
    expect(eachOf({ ...item, each: undefined }, undefined)).toBe(1000)
    expect(eachOf(item, { each: 20 })).toBe(20)
    expect(fieldsOf(item, undefined)).toEqual({ folk: ['mood', 'want'], zone: ['look'] })
    expect(fieldsOf(item, { fields: { folk: ['want'] } })).toEqual({ folk: ['want'], zone: ['look'] })
    expect(fieldsOf({ ...item, fields: undefined }, undefined)).toBeUndefined()
  })

  it('玩家勾了沒登記的欄位在組裝時略過', () => {
    const w = world({ folk: { p_a: { name: '甲', mood: '心。', want: '要。' } } })
    const g = setup({ w })
    const set = { format: 'cpp-promptset', name: 'x', tasks: { ctx_loose: { recipe: { person_desc: { fields: { folk: ['want', 'nope'] } } } } } }
    const a = preview(g, 'ctx_loose', { who: ['p_a'] }, { promptset: set }).composed.scene!.blocks.find((b) => b.ref === 'p_a')!.text
    expect(a).toBe('<person id="p_a" name="甲">\n想要：要。\n</person>')
  })
})

// =================================================================================================================================
describe('2215：描述與數字分開', () => {
  it('內建 cast 一行是「id：名字（關係）」或「id：名字」，沒有性格與外觀；actor 沒有外觀那一行；寫正文 <report> 的 people 只有 id、名字、關係', async () => {
    const LOOK = { hair: '黑色短髮', body: { bust_size: '中' } }
    const g = setup({ actors: [makeActor({ id: 'p_a', name: '甲', role: 'npc' })], tasks: [] })
    const pc = g.game.state.actors[g.game.state.pc!]!
    pc.ext.profile = { look: LOOK }
    const q = { task: 'narrate', target: 'narrate', who: ['p_a'], adult: false, scan: '' }
    expect(g.game.k.prompts.data.get('cast')!.rows(g.game.state, q)).toEqual(['p_a：甲'])
    expect(g.game.k.prompts.data.get('actor')!.rows(g.game.state, q).some((r) => r.startsWith('外觀'))).toBe(false)
    expect((await g.game.act({ kind: 'free', text: '跟他聊聊', target: 'p_a' })).status).toBe('applied')
    const people = inputOf<{ report: { people?: Rec[] } }>(lastReq(g, 'narrate')).report.people ?? []
    expect(people.map((p) => p.id)).toEqual(expect.arrayContaining(['p_a']))
    for (const p of people) for (const key of Object.keys(p)) expect(['id', 'name', 'rel']).toContain(key)
  })

  it('主角的外觀在場景層的 <person>（pc 描述）；私處只在成人路由；場景層不出現數字（假的描述不給數字時）', () => {
    const LOOK = { hair: '黑色短髮', body: { bust_size: '中' }, private: { text: '私處的補充 PRIV' } }
    const tasks = [{ task: 'ctx_loose', recipe: [{ kind: 'person_desc', count: [4, 0, 4], chars: 2000, fields: { pc: ['look'], folk: ['mood'] } }] }]
    const g = setup({ tasks, w: world({ folk: { p_a: { name: '甲', mood: '安靜。' } } }) })
    g.game.state.actors[g.game.state.pc!]!.ext.profile = { look: LOOK }
    g.game.state.actors[g.game.state.pc!]!.gender = 'female'
    const gen = preview(g, 'ctx_loose', { who: ['p_a'] })
    const blocks = gen.composed.scene!.blocks
    expect(blocks[0]!.ref).toBe(g.game.state.pc)
    expect(blocks[0]!.text).toContain('外觀：')
    expect(blocks[0]!.text).not.toContain('PRIV')
    expect(preview(g, 'ctx_loose', { who: ['p_a'] }, { adult: true }).composed.scene!.blocks[0]!.text).toContain('PRIV')
    for (const b of blocks.slice(1)) expect(b.text, b.ref).not.toMatch(/\d/)
    // fields 沒有 pc 的任務不放主角
    const g2 = setup({ w: world({ folk: { p_a: { name: '甲', mood: '安靜。' } } }), tasks: [{ task: 'ctx_loose', recipe: [{ kind: 'person_desc', count: [4, 0, 4], chars: 2000, fields: { folk: ['mood'] } }] }] })
    expect(refs(preview(g2, 'ctx_loose', { who: [g2.game.state.pc!, 'p_a'] }), 'person')).toEqual(['p_a'])
  })
})

// =================================================================================================================================
describe('2216：每一層的字數 meta.layers', () => {
  it('五層照請求的順序；system 那幾層的字數加上分隔等於 system，場景與其餘加上分隔等於 messages；AttemptLog.layers 每一次嘗試都有', async () => {
    const fake = new FakeProvider({ byTask: { ctx_probe: [{ text: 'bad' }, { text: 'ok' }] } })
    const g = setup({ fake, w: world({ placeGuilds: false }) })
    const out = await run(g, 'ctx_probe', { who: ['p_a'] }, true)
    expect(out.attempts).toHaveLength(2)
    for (const a of out.attempts) expect(a.layers?.length, `第 ${a.n} 次`).toBeGreaterThan(0)
    for (const req of g.fake.requestsFor('ctx_probe')) {
      const layers = req.meta.layers!
      expect(layers.map((l) => l.layer)).toEqual(['system', 'adult', 'tail', 'scene', 'request'].filter((l) => layers.some((x) => x.layer === l)))
      const sys = layers.filter((l) => ['system', 'adult', 'tail'].includes(l.layer))
      expect(sys.reduce((n, l) => n + l.chars, 0) + 2 * (sys.length - 1)).toBe(len(req.system))
      const msg = layers.filter((l) => ['scene', 'request'].includes(l.layer))
      expect(msg.reduce((n, l) => n + l.chars, 0) + 2 * (msg.length - 1)).toBe(req.messages.reduce((n, m) => n + len(m.content), 0))
      expect(layers.find((l) => l.layer === 'scene')!.cache).toBe(true)
      expect(layers.find((l) => l.layer === 'tail')!.cache).toBe(false)
      expect(layers.every((l) => l.chars > 0)).toBe(true)
    }
    const pv = preview(g, 'ctx_loose', {})
    // 不黏著的任務：地點照預設挑到了，有場景層，但不放斷點
    expect(pv.composed.layers.map((l) => l.layer)).toEqual(['system', 'tail', 'scene', 'request'])
    expect(pv.composed.layers.find((l) => l.layer === 'scene')!.cache).toBe(false)
  })
})

// =================================================================================================================================
describe('2217：重現', () => {
  it('同一個存檔、同樣的請求順序：兩個 Game 組出的請求逐字相同', async () => {
    const a = setup({ w: world() })
    const saved = a.game.save()
    const b = setup({ w: world() })
    expect(b.game.load(saved)).toBeNull()
    const seq: ProbeIn[] = [{ who: ['p_a'] }, { who: ['p_b', 'p_a'] }, { who: ['p_c'], factions: ['g_x'] }, { who: ['p_b'] }]
    for (const x of seq) {
      await run(a, 'ctx_probe', x)
      await run(b, 'ctx_probe', x)
    }
    expect(JSON.stringify(b.fake.requestsFor('ctx_probe'))).toBe(JSON.stringify(a.fake.requestsFor('ctx_probe')))
  })
})

// 讓 TypeScript 用到這兩個型別（測試裡只用來標註）
export type { GameState }
void SCENE_LORE_CHARS
