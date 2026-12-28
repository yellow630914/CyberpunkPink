// QD-1（dev/work/QD-1.md；dev/adr/0125）的驗收測試：外殼的工具任務 quest_designer（任務設計師，不用工具版）。
// QD-0 寫在 tests/pending/QD-1-task.test.ts（當時照預期失敗）；QD-1 做完搬來這裡。
//
// 規格（ADR 決定第 1、2、5、6、7 節）：
//   一個任務、一個提示詞鍵、三個階段（outline、nodes、rewards）；規則裡照階段送的段落用 when＋stable，成人那一段只在選了題材標籤時送。
//   schema 照輸入算：每一層全部必填、空值代表沒有（選填 0、聯集 0、沒有遞迴）；會隨世界變的 id 不寫成 enum，由 check 對輸入裡的目錄驗。
//   每階段自動重試 2 次（錯誤進 <previous_error>）；Game.prompts.run 把 previousError 傳下去；不夾值；玩家的需求原樣送。
// 全部用假的服務商與測試自帶的小目錄（id 取自正式世界的蜂巢）。

import { describe, expect, it } from 'vitest'
import * as qd from '../../src/shell/ai/questDesigner'
import type {
  DesignerCatalog, DesignerNode, DesignerNodesInput, DesignerOutline, DesignerOutlineInput, DesignerRewardsInput, DesignerRow, DesignerScene,
  DesignerSettings, DesignerSlot, DesignerSlotReward, QuestDesignerInput,
} from '../../src/shell/ai/questDesigner'
import { FakeProvider, outputSchemaProblems, sectionOf, inputOf, taskSchemaOf } from '../../src'
import type { TaskDef } from '../../src'
import { makeGame } from '../../src/testkit'
import { PROMPT_DEFAULTS } from '../../data/prompts'

type Rec = Record<string, any>
type Check = { ok: true; value: unknown; clamps?: unknown[] } | { ok: false; errors: string[] }

/** QD-1 要匯出的函式與常數（做完之前是 undefined：測試照預期失敗）。 */
const need = <T,>(name: string): T => {
  const v = (qd as Rec)[name]
  if (v === undefined) throw new Error(`還沒做：${name}（QD-1）`)
  return v as T
}
const schemaOf = (input: unknown) => need<(i: unknown) => { name: string; schema: Rec }>('questDesignerSchema')(input)
const checkOutline = (raw: unknown, input: DesignerOutlineInput) => need<(r: unknown, i: unknown) => Check>('checkOutline')(raw, input)
const checkNodes = (raw: unknown, input: DesignerNodesInput) => need<(r: unknown, i: unknown) => Check>('checkNodes')(raw, input)
const checkRewards = (raw: unknown, input: DesignerRewardsInput) => need<(r: unknown, i: unknown) => Check>('checkRewards')(raw, input)
const nearestIds = (word: string, rows: DesignerRow[], n?: number) => need<(w: string, r: DesignerRow[], n?: number) => DesignerRow[]>('nearestIds')(word, rows, n)
const catalogText = (c: DesignerCatalog, stage: string, adult: boolean) => need<(c: unknown, s: string, a: boolean) => string>('designerCatalogText')(c, stage, adult)
const RULES = () => need<Record<string, string | string[]>>('QUEST_DESIGNER_RULES')

const TASK = 'quest_designer'
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const errorsOf = (r: Check): string[] => (r.ok ? [] : r.errors)
const linesOf = (t: string | string[]): string[] => (Array.isArray(t) ? t : [t])

// ---- 測試自帶的小目錄（id 取自正式世界的蜂巢；名字是示意）----

const row = (id: string, name: string, note = ''): DesignerRow => ({ id, name, note })
const CATALOG: DesignerCatalog = {
  districts: [row('hive', '蜂巢', '等級 1')],
  blocks: [
    { ...row('b_hive_atrium', '天井市場'), district: 'hive', facilities: [row('F1', '阿蓮雜貨'), row('F7', '牆報板')] },
    { ...row('b_hive_tower4', '四號塔'), district: 'hive', facilities: [row('F2', '何伯的樓長室')] },
  ],
  sites: [{ ...row('st_tower9', '九號塔'), district: 'hive', floors: 6 }],
  npcs: [row('npc_lian', '阿蓮', '蜂巢的中間人'), row('npc_hebo', '何伯', '樓長'), row('npc_haruka', '佐伯遙')],
  people: [{ id: 'npc_lian', name: '阿蓮', text: '說明：蜂巢的中間人' }],
  factions: [row('nora', '野貓'), row('lonestar', '孤星')],
  attrs: [row('body', '體魄'), row('intellect', '智識'), row('charm', '魅力')],
  skills: [row('brawl', '格鬥'), row('investigate', '調查'), row('negotiate', '交涉'), row('seduce', '誘惑'), row('intimidate', '威嚇')],
  enemies: [row('en_nora_pickpocket', '扒手'), row('en_nora_hound', '獵犬')],
  defeats: [],
  items: [row('it_medgel_1', '醫療凝膠'), row('it_coolant_1', '冷卻劑')],
  boardTextMax: 40,
}
const ADULT_CATALOG: DesignerCatalog = { ...CATALOG, defeats: [row('df_arrest_hizakura', '被帶走')] }
const SETTINGS: DesignerSettings = { request: '幫阿蓮找回被偷的一箱貨。', prefix: 'oth', districts: ['hive'], people: ['npc_lian'], tags: [] }
const ADULT_SETTINGS: DesignerSettings = { ...SETTINGS, tags: ['female_partner'] }

const OUTLINE: DesignerOutline = {
  title: '被偷的貨', summary: '阿蓮的一箱貨不見了。', slug: 'stolen_crate',
  start: { kind: 'npc', npc: 'npc_lian', block: '', facility: '', district: '', text: '' },
  beats: [
    { key: 'ask', title: '問問看', kind: 'check', at: { where: 'block', id: 'b_hive_atrium', facility: 'F1', floor: 0 }, who: ['npc_lian'], after: [], gist: '在雜貨店問出是誰拿的' },
    { key: 'deal', title: '談條件', kind: 'choice', at: { where: 'site', id: 'st_tower9', facility: '', floor: 2 }, who: [], after: ['ask'], gist: '找到扒手，談或打' },
    { key: 'back', title: '交貨', kind: 'story', at: { where: 'npc', id: 'npc_lian', facility: '', floor: 0 }, who: ['npc_lian'], after: ['deal'], gist: '把貨交回去' },
  ],
  endings: [{ key: 'done', title: '貨回來了', summary: '', failed: false }, { key: 'lost', title: '貨沒了', summary: '', failed: true }],
}
const NO_CHECK = { attr: '', skill: '', dc: 0 }
const NO_FIGHT = { foes: [], defeat: '' }
const NODES: DesignerNode[] = [
  { key: 'ask', text: '你在雜貨店門口問了一圈。', check: { attr: 'intellect', skill: 'investigate', dc: 13 }, fight: NO_FIGHT, options: [], success: '有人看到扒手往九號塔去了。', fail: '', ends: '', fail_ends: '' },
  {
    key: 'deal', text: '扒手縮在樓梯間。', check: NO_CHECK, fight: NO_FIGHT, success: '', fail: '', ends: '', fail_ends: '',
    options: [
      { label: '好好談', text: '', check: { attr: 'charm', skill: 'negotiate', dc: 13 }, fight: NO_FIGHT, success: '他把箱子推給你。', fail: '他跑了。', ends: '', fail_ends: 'lost' },
      { label: '動手', text: '', check: NO_CHECK, fight: { foes: [{ en: 'en_nora_pickpocket', n: 2 }], defeat: '' }, success: '箱子到手。', fail: '', ends: '', fail_ends: '' },
    ],
  },
  { key: 'back', text: '阿蓮打開箱子點了點。', check: NO_CHECK, fight: NO_FIGHT, options: [], success: '她點頭。', fail: '', ends: 'done', fail_ends: '' },
]
const NO_SCENE: DesignerScene = { when: '', nature: 'mutual', role: 'none', partner: '', partner_gender: '' }
/** 成人路由的稿：每個任務點與選項都多一個 scene（沒有場景是 when 空字串）。 */
const withScenes = (nodes: DesignerNode[]): DesignerNode[] => nodes.map((n) => ({ ...json(n), scene: NO_SCENE, options: n.options.map((o) => ({ ...json(o), scene: NO_SCENE })) }))
const SLOTS: DesignerSlot[] = ['end:done', 'end:lost', 'beat:ask', 'beat:deal:1', 'beat:deal:2', 'beat:back'].map((slot) => ({ slot, label: slot }))
const REWARDS: DesignerSlotReward[] = [
  { slot: 'end:done', xp: 20, effects: [{ kind: 'cash', who: '', amount: 120, item: '', qty: 0 }, { kind: 'affinity', who: 'npc_lian', amount: 3, item: '', qty: 0 }] },
  { slot: 'beat:deal:2', xp: 5, effects: [{ kind: 'item', who: '', amount: 0, item: 'it_medgel_1', qty: 1 }, { kind: 'favor', who: 'nora', amount: -1, item: '', qty: 0 }] },
  { slot: 'beat:ask', xp: 0, effects: [{ kind: 'time', who: '', amount: 1, item: '', qty: 0 }] },
]

const outlineIn = (o: Partial<DesignerOutlineInput> = {}): DesignerOutlineInput => ({ stage: 'outline', settings: SETTINGS, catalog: CATALOG, ...o })
const nodesIn = (o: Partial<DesignerNodesInput> = {}): DesignerNodesInput => ({ stage: 'nodes', settings: SETTINGS, catalog: CATALOG, outline: OUTLINE, keys: ['ask', 'deal', 'back'], ...o })
const rewardsIn = (o: Partial<DesignerRewardsInput> = {}): DesignerRewardsInput => ({ stage: 'rewards', settings: SETTINGS, catalog: CATALOG, outline: OUTLINE, nodes: NODES, slots: SLOTS, ...o })
const adultNodesIn = (o: Partial<DesignerNodesInput> = {}): DesignerNodesInput => nodesIn({ settings: ADULT_SETTINGS, catalog: ADULT_CATALOG, ...o })
const ALL_INPUTS = (): Array<[string, QuestDesignerInput]> => [
  ['outline', outlineIn()], ['nodes', nodesIn()], ['rewards', rewardsIn()],
  ['outline／成人', outlineIn({ settings: ADULT_SETTINGS, catalog: ADULT_CATALOG })], ['nodes／成人', adultNodesIn()], ['rewards／成人', rewardsIn({ settings: ADULT_SETTINGS, catalog: ADULT_CATALOG, nodes: withScenes(NODES) })],
]

const newGame = (fake: FakeProvider | null = new FakeProvider()) => makeGame({ ...(fake ? { fake } : {}), promptDefaults: PROMPT_DEFAULTS })

/** schema 裡每一個 object（含 items 底下的）。 */
function objects(s: Rec, at = '$'): Array<[string, Rec]> {
  const out: Array<[string, Rec]> = []
  if (s && typeof s === 'object') {
    if (s.type === 'object') out.push([at, s])
    for (const [k, v] of Object.entries(s.properties ?? {})) out.push(...objects(v as Rec, `${at}.${k}`))
    if (s.items) out.push(...objects(s.items as Rec, `${at}[]`))
  }
  return out
}
/** schema 裡所有的 enum 值。 */
function enumValues(s: unknown): string[] {
  if (!s || typeof s !== 'object') return []
  const r = s as Rec
  return [...(Array.isArray(r.enum) ? r.enum.map(String) : []), ...Object.values(r).flatMap(enumValues)]
}

describe('不變式 3760：quest_designer 正式登記成工具任務；Game.prompts.run 用 designer 這條鏈、把 previousError 傳下去', () => {
  it('登記的樣子：工具類、L、json、驗不過等玩家、自動重試 2 次', () => {
    const { game } = newGame()
    expect(game.tasks.get(TASK)).toMatchObject({ id: TASK, owner: 'shell', name: '任務設計師', group: 'tools', size: 'L', output: 'json', onExhausted: 'wait', retries: 2 })
    expect(qd.QUEST_DESIGNER_RETRIES).toBe(2)
  })

  it('run 的請求：task 是 quest_designer、meta.chain 是 designer；<input> 帶這一次的階段', async () => {
    const { game, fake } = newGame()
    const out = await game.prompts.run(TASK, outlineIn(), { chain: qd.QUEST_DESIGNER_CHAIN })
    expect(out.status).toBe('done')
    const req = fake!.requestsFor(TASK)[0]!
    expect(req.meta.chain).toBe('designer')
    expect(inputOf<Rec>(req).stage).toBe('outline')
  })

  it('run 給了 previousError：第一次請求就帶 <previous_error>（外面那一層回送用；QD-1 補的那一行）', async () => {
    const { game, fake } = newGame()
    await game.prompts.run(TASK, nodesIn({ draft: NODES }), { chain: qd.QUEST_DESIGNER_CHAIN, previousError: ['任務點「ask」的 dc 要是整數。'] } as never)
    const req = fake!.requestsFor(TASK)[0]!
    expect(sectionOf(req, 'previous_error')).toContain('任務點「ask」的 dc 要是整數。')
    expect(sectionOf(req, 'draft')).toContain('"ask"')
  })

  it('AI 關著（沒有來源）：走退路、交 null，不丟錯', async () => {
    const { game } = newGame(null)
    const out = await game.prompts.run(TASK, outlineIn(), { chain: qd.QUEST_DESIGNER_CHAIN })
    expect(out.status).toBe('fallback')
    expect(out.value).toBeNull()
  })
})

describe('不變式 3761：三個階段的 schema 合結構化輸出的規定：選填 0、聯集 0、沒有遞迴，會隨世界變的 id 不寫成 enum', () => {
  it('六種輸入（三個階段 × 成人與否）的 schema 都合規定；每一個 object 都把全部欄位列成必填、additionalProperties: false', () => {
    for (const [name, input] of ALL_INPUTS()) {
      const s = schemaOf(input)
      expect(outputSchemaProblems(s.schema), name).toEqual([])
      const text = JSON.stringify(s.schema)
      expect(text, name).not.toMatch(/"anyOf"|"oneOf"|"allOf"|"\$ref"|"\$defs"/)
      for (const [at, o] of objects(s.schema)) {
        expect(o.additionalProperties, `${name} ${at}`).toBe(false)
        expect([...(o.required ?? [])].sort(), `${name} ${at}`).toEqual(Object.keys(o.properties ?? {}).sort())
        for (const [k, v] of Object.entries(o.properties ?? {})) expect(Array.isArray((v as Rec).type), `${name} ${at}.${k}`).toBe(false)
      }
    }
  })

  it('名字照階段；enum 只有固定的清單，目錄裡的 id 一個都不在 schema 裡', () => {
    expect(schemaOf(outlineIn()).name).toBe('submit_quest_outline')
    expect(schemaOf(nodesIn()).name).toBe('submit_quest_nodes')
    expect(schemaOf(rewardsIn()).name).toBe('submit_quest_rewards')
    const ids = [...CATALOG.npcs, ...CATALOG.blocks, ...CATALOG.sites, ...CATALOG.enemies, ...CATALOG.items, ...CATALOG.factions, ...CATALOG.skills, ...ADULT_CATALOG.defeats].map((r) => r.id)
    const fixed = new Set<string>([
      ...qd.DESIGNER_START_KINDS, ...qd.DESIGNER_BEAT_KINDS, ...qd.DESIGNER_WHERE, ...qd.DESIGNER_SCENE_WHEN, ...qd.DESIGNER_SCENE_NATURES, ...qd.DESIGNER_SCENE_ROLES,
      '', 'female', 'male', 'femboy', 'trans_f', 'futa', ...qd.DESIGNER_NEED, 'dawn', 'morning', 'noon', 'afternoon', 'prime', 'late',
    ])
    for (const [name, input] of ALL_INPUTS()) {
      const text = JSON.stringify(schemaOf(input).schema)
      for (const id of ids) expect(text, `${name} ${id}`).not.toContain(`"${id}"`)
      for (const v of enumValues(schemaOf(input).schema)) expect(fixed.has(v), `${name} enum ${v}`).toBe(true)
    }
  })

  it('任務點的 schema：成人路由的任務點與選項多一個必填的 scene；沒選題材標籤時沒有 scene', () => {
    const plain = schemaOf(nodesIn()).schema
    const adult = schemaOf(adultNodesIn()).schema
    const node = (s: Rec) => s.properties.nodes.items
    expect(Object.keys(node(plain).properties)).not.toContain('scene')
    expect(Object.keys(node(plain).properties.options.items.properties)).not.toContain('scene')
    expect(node(adult).required).toContain('scene')
    expect(node(adult).properties.options.items.required).toContain('scene')
    expect(JSON.stringify(plain)).not.toContain('"scene"')
  })

  it('輸入壞掉（{}、沒有 stage）也回一份合規定的 schema，不丟錯（同 0s-f1-schema 的函式 schema 檢查）', () => {
    const { game } = newGame()
    const def = game.tasks.get(TASK) as TaskDef<unknown, unknown>
    for (const bad of [{}, { stage: 'nope' }, { limits: null, fields: 'x' }]) {
      const s = taskSchemaOf(def, bad)
      expect(s).toBeDefined()
      expect(outputSchemaProblems(s!.schema)).toEqual([])
    }
  })
})

describe('不變式 3762：沒選題材標籤時請求裡沒有成人的字；選了才送 adult 那一段、帶戰敗事件', () => {
  it('沒選：system 沒有 adult 那一段、<settings> 沒有題材標籤、目錄沒有戰敗事件（就算目錄給了也不列）', () => {
    const { game } = newGame()
    const p = game.prompts.preview(TASK, nodesIn({ catalog: ADULT_CATALOG }))
    expect(p.composed.blocks.map((b) => b.id)).not.toContain('rules.adult')
    for (const line of linesOf(RULES().adult!)) if (line.trim()) expect(p.request.system).not.toContain(line.trim())
    const user = p.request.messages.map((m) => m.content).join('\n')
    expect(sectionOf(p.request, 'settings') ?? '').not.toContain('題材')
    expect(user).not.toContain('df_arrest_hizakura')
    expect(catalogText(ADULT_CATALOG, 'nodes', false)).not.toContain('df_arrest_hizakura')
  })

  it('選了：走成人路由時 system 帶 adult 那一段、目錄列戰敗事件、<settings> 寫題材標籤', async () => {
    const { game, fake } = newGame()
    const out = await game.prompts.run(TASK, adultNodesIn(), { chain: qd.QUEST_DESIGNER_CHAIN, adult: true })
    expect(out.status).toBe('done')
    const req = fake!.requestsFor(TASK)[0]!
    expect(req.adult).toBe(true)
    const first = linesOf(RULES().adult!).find((l) => l.trim() !== '')!
    expect(req.system).toContain(first.trim())
    expect(sectionOf(req, 'catalog')).toContain('df_arrest_hizakura')
    expect(sectionOf(req, 'settings')).toContain('female_partner')
    expect(qd.DESIGNER_STAGES).toEqual(['outline', 'nodes', 'rewards'])
  })
})

describe('不變式 3763：一個提示詞鍵三段規則，這一次的階段那一段才送；同一個階段的 system 逐字相同', () => {
  it('嚴格模式組得起來（條件段落都宣告 stable）；只送這一階段的段落', () => {
    const { game } = newGame()
    const cases: Array<[QuestDesignerInput, string]> = [[outlineIn(), 'outline'], [nodesIn(), 'nodes'], [rewardsIn(), 'rewards']]
    for (const [input, stage] of cases) {
      const p = game.prompts.preview(TASK, input)
      expect(p.composed.target).toBe(TASK)
      const ids = p.composed.blocks.map((b) => b.id)
      for (const s of ['outline', 'nodes', 'rewards']) expect(ids.includes(`rules.${s}`), `${stage} 的請求 rules.${s}`).toBe(s === stage)
      expect(p.composed.hard).toEqual(expect.arrayContaining(['H2', 'H4', 'H6', 'H7', 'H8', 'H9', 'H11', 'H13', 'H16', 'H17', 'H5']))
    }
  })

  it('同一個階段、不同的需求與目錄：system 逐字相同（快取讀得到）', () => {
    const { game } = newGame()
    const a = game.prompts.preview(TASK, outlineIn()).request.system
    const b = game.prompts.preview(TASK, outlineIn({ settings: { ...SETTINGS, request: '別的需求' }, catalog: { ...CATALOG, npcs: CATALOG.npcs.slice(0, 1) } })).request.system
    expect(a).toBe(b)
  })

  it('退路文字：每一段都有字，execution 的最後一條是語言規則', () => {
    const r = RULES()
    expect(Object.keys(r).sort()).toEqual(['adult', 'execution', 'framework', 'negative', 'nodes', 'outline', 'rewards', 'role', 'series', 'rewrite'].sort())
    for (const [k, v] of Object.entries(r)) expect(linesOf(v).join('').trim(), k).not.toBe('')
    expect(linesOf(r.execution!).at(-1)).toContain('{{language}}')
  })
})

describe('不變式 3764：玩家寫的需求原樣送（<request> 逐字），不掃詞、不改寫', () => {
  it('引號、角括號、空白、換行都原樣', () => {
    const { game } = newGame()
    const request = '想要一條在蜂巢收帳的線，最後要有人「付出代價」。\n第二行  <b>兩個空白</b> 與 {{city}}'
    const p = game.prompts.preview(TASK, outlineIn({ settings: { ...SETTINGS, request } }))
    expect(sectionOf(p.request, 'request')).toBe(request)
  })
})

describe('大綱的驗證（checkOutline，對輸入裡的目錄；ADR 決定第 5 節第 1 點）', () => {
  const bad = (patch: (o: DesignerOutline) => void): string[] => {
    const o = json(OUTLINE)
    patch(o)
    return errorsOf(checkOutline(o, outlineIn()))
  }

  it('合格的大綱照收、不改', () => {
    const r = checkOutline(json(OUTLINE), outlineIn())
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.value).toEqual(OUTLINE)
  })

  it('查不到的 id 是錯，後面附目錄裡最像的；設施要是那個街區的鍵', () => {
    const e1 = bad((o) => { o.start.npc = 'npc_lien' })
    expect(e1.join('\n')).toMatch(/npc_lien/)
    expect(e1.join('\n')).toMatch(/可以用：.*npc_lian/)
    expect(bad((o) => { o.beats[0]!.at.facility = 'convenience_store' }).length).toBeGreaterThan(0)
    expect(bad((o) => { o.beats[0]!.at.facility = 'F2' }).length).toBeGreaterThan(0) // F2 是四號塔的，不是天井市場的
    expect(bad((o) => { o.beats[1]!.at.id = 'st_nowhere' }).length).toBeGreaterThan(0)
    expect(bad((o) => { o.beats[0]!.who = ['npc_nobody'] }).length).toBeGreaterThan(0)
  })

  it('beats 2～8 個；key 與 slug 是英文小寫、數字、底線，key 不重複', () => {
    expect(bad((o) => { o.beats = o.beats.slice(0, 1) }).length).toBeGreaterThan(0)
    expect(bad((o) => { o.beats = Array.from({ length: 9 }, (_, i) => ({ ...json(OUTLINE.beats[2]!), key: `b${i}`, after: i ? [`b${i - 1}`] : [] })) }).length).toBeGreaterThan(0)
    expect(bad((o) => { o.beats[1]!.key = 'ask' }).length).toBeGreaterThan(0)
    expect(bad((o) => { o.beats[0]!.key = 'Ask Here' }).length).toBeGreaterThan(0)
    expect(bad((o) => { o.slug = 'Stolen Crate' }).length).toBeGreaterThan(0)
  })

  it('after 要指得到、不指自己、不繞圈、至少一點是空的', () => {
    expect(bad((o) => { o.beats[1]!.after = ['nope'] }).join('\n')).toContain('nope')
    expect(bad((o) => { o.beats[1]!.after = ['deal'] }).length).toBeGreaterThan(0)
    expect(bad((o) => { o.beats[0]!.after = ['back'] }).length).toBeGreaterThan(0) // ask → back → deal → ask 繞圈，也沒有起點
  })

  it('至少一個結局、結局的 key 不重複；開頭的種類要的欄位要有；牆報板的字不超過 boardTextMax', () => {
    expect(bad((o) => { o.endings = [] }).length).toBeGreaterThan(0)
    expect(bad((o) => { o.endings[1]!.key = 'done' }).length).toBeGreaterThan(0)
    expect(bad((o) => { o.start = { kind: 'npc', npc: '', block: '', facility: '', district: '', text: '' } }).length).toBeGreaterThan(0)
    expect(bad((o) => { o.start = { kind: 'block', npc: '', block: '', facility: '', district: '', text: '有人在找你' } }).length).toBeGreaterThan(0)
    expect(bad((o) => { o.start = { kind: 'board', npc: '', block: '', facility: '', district: 'hive', text: '' } }).length).toBeGreaterThan(0)
    expect(bad((o) => { o.start = { kind: 'board', npc: '', block: '', facility: '', district: 'hive', text: '字'.repeat(41) } }).length).toBeGreaterThan(0)
    expect(errorsOf(checkOutline({ ...json(OUTLINE), start: { kind: 'board', npc: '', block: '', facility: '', district: 'hive', text: '字'.repeat(40) } }, outlineIn()))).toEqual([])
    // board 開頭要寫貼在哪裡：district 或 block 至少一個（遊戲的任務線檢查本來就要求）
    const boardAt = (district: string, block: string) => checkOutline({ ...json(OUTLINE), start: { kind: 'board', npc: '', block, facility: '', district, text: '有人在找人' } }, outlineIn())
    expect(errorsOf(boardAt('', '')).join('\n')).toContain('district 或 block')
    expect(errorsOf(boardAt('hive', ''))).toEqual([])
    expect(errorsOf(boardAt('', 'b_hive_atrium'))).toEqual([])
  })

  it('多的欄位、不是物件都是錯；錯誤一條一句、不換行', () => {
    const all = [
      ...bad((o) => { (o as Rec).flags = ['x'] }),
      ...bad((o) => { (o.beats[0] as Rec).requires = {} }),
      ...errorsOf(checkOutline('不是物件', outlineIn())),
      ...bad((o) => { o.start.npc = 'npc_lien' }),
    ]
    expect(all.length).toBeGreaterThanOrEqual(4)
    for (const e of all) { expect(e).not.toContain('\n'); expect(e.trim()).not.toBe('') }
  })
})

describe('任務點的驗證（checkNodes）', () => {
  const bad = (patch: (n: DesignerNode[]) => void, input: DesignerNodesInput = nodesIn()): string[] => {
    const n = json(input.settings.tags.length ? withScenes(NODES) : NODES)
    patch(n)
    return errorsOf(checkNodes({ nodes: n }, input))
  }

  it('合格的稿照收；成人路由帶 scene 的也照收', () => {
    expect(checkNodes({ nodes: json(NODES) }, nodesIn()).ok).toBe(true)
    expect(checkNodes({ nodes: withScenes(NODES) }, adultNodesIn()).ok).toBe(true)
  })

  it('剛好是這一批的 key：少一個、多一個都是錯', () => {
    expect(bad((n) => { n.pop() }).join('\n')).toContain('back')
    expect(bad((n) => { n.push({ ...json(NODES[2]!), key: 'extra' }) }).length).toBeGreaterThan(0)
    expect(errorsOf(checkNodes({ nodes: json(NODES).slice(0, 2) }, nodesIn({ keys: ['ask', 'deal'] })))).toEqual([])
  })

  it('照種類：story 沒有動作；check 要目錄裡的屬性、基本功，dc 是 1 以上的整數', () => {
    expect(bad((n) => { n[2]!.check = { attr: 'intellect', skill: 'investigate', dc: 10 } }).length).toBeGreaterThan(0)
    expect(bad((n) => { n[0]!.check = NO_CHECK }).length).toBeGreaterThan(0)
    const persuade = bad((n) => { n[0]!.check.skill = 'persuade' })
    expect(persuade.join('\n')).toMatch(/persuade.*可以用：/)
    expect(bad((n) => { n[0]!.check.dc = 13.5 }).length).toBeGreaterThan(0)
    expect(bad((n) => { n[0]!.check.dc = 0 }).length).toBeGreaterThan(0)
    expect(bad((n) => { n[0]!.check.attr = 'luck' }).length).toBeGreaterThan(0)
  })

  it('choice：2～4 個選項、標籤不空不重複、每個選項最多一個動作', () => {
    expect(bad((n) => { n[1]!.options = n[1]!.options.slice(0, 1) }).length).toBeGreaterThan(0)
    expect(bad((n) => { n[1]!.options = Array.from({ length: 5 }, (_, i) => ({ ...json(NODES[1]!.options[0]!), label: `第 ${i} 種` })) }).length).toBeGreaterThan(0)
    expect(bad((n) => { n[1]!.options[1]!.label = '好好談' }).length).toBeGreaterThan(0)
    expect(bad((n) => { n[1]!.options[1]!.label = '  ' }).length).toBeGreaterThan(0)
    expect(bad((n) => { n[1]!.options[1]!.check = { attr: 'body', skill: 'brawl', dc: 12 } }).length).toBeGreaterThan(0) // 檢定與戰鬥只能一個
    expect(bad((n) => { n[0]!.options = json(NODES[1]!.options) }).length).toBeGreaterThan(0) // 不是 choice 不能有選項
  })

  it('combat 要目錄裡的敵人、數量 1 以上的整數；defeat 是目錄裡的戰敗事件或空字串（沒選題材標籤時目錄沒有戰敗事件）', () => {
    const fight = (n: DesignerNode[], f: Rec) => { n[2]!.fight = f as never }
    const combatOutline = json(OUTLINE)
    combatOutline.beats[2]!.kind = 'combat'
    const input = nodesIn({ outline: combatOutline })
    const run = (f: Rec) => bad((n) => { n[2]!.success = '打贏了。'; fight(n, f) }, input)
    expect(run({ foes: [{ en: 'en_nora_hound', n: 1 }], defeat: '' })).toEqual([])
    expect(run({ foes: [], defeat: '' }).length).toBeGreaterThan(0)
    expect(run({ foes: [{ en: 'en_nobody', n: 1 }], defeat: '' }).join('\n')).toMatch(/en_nobody.*可以用：/)
    expect(run({ foes: [{ en: 'en_nora_hound', n: 0 }], defeat: '' }).length).toBeGreaterThan(0)
    expect(run({ foes: [{ en: 'en_nora_hound', n: 1.5 }], defeat: '' }).length).toBeGreaterThan(0)
    expect(run({ foes: [{ en: 'en_nora_hound', n: 1 }], defeat: 'df_arrest_hizakura' }).length).toBeGreaterThan(0)
  })

  it('ends、fail_ends 是結局的 key 或空字串；沒有檢定或戰鬥的地方 fail、fail_ends 要空', () => {
    expect(bad((n) => { n[2]!.ends = 'nope' }).join('\n')).toContain('nope')
    expect(bad((n) => { n[1]!.options[0]!.fail_ends = 'nope' }).length).toBeGreaterThan(0)
    expect(bad((n) => { n[2]!.fail = '交不出去。' }).length).toBeGreaterThan(0)
    expect(bad((n) => { n[2]!.fail_ends = 'lost' }).length).toBeGreaterThan(0)
  })

  it('沒選題材標籤時交了 scene 是錯（多的欄位）；成人路由：場景只能在任務點或它的選項其中一邊、欄位在清單裡、對象在目錄裡', () => {
    expect(bad((n) => { (n[0] as Rec).scene = NO_SCENE }).length).toBeGreaterThan(0)
    const scene = (s: Partial<DesignerScene>): DesignerScene => ({ ...NO_SCENE, when: 'success', ...s })
    const a = adultNodesIn()
    expect(bad((n) => { n[1]!.options[0]!.scene = scene({ partner: 'npc_haruka' }) }, a)).toEqual([])
    expect(bad((n) => { n[1]!.scene = scene({}); n[1]!.options[0]!.scene = scene({}) }, a).length).toBeGreaterThan(0)
    expect(bad((n) => { n[0]!.scene = scene({ partner: 'npc_nobody' }) }, a).length).toBeGreaterThan(0)
    expect(bad((n) => { n[0]!.scene = scene({ partner_gender: 'robot' }) }, a).length).toBeGreaterThan(0)
    expect(bad((n) => { n[0]!.scene = scene({ nature: 'captive' }) }, a).length).toBeGreaterThan(0)
    expect(bad((n) => { n[0]!.scene = scene({ partner: '', partner_gender: 'female' }) }, a)).toEqual([])
  })
})

describe('不變式 3765：報酬只擋格式與引用、不夾值（checkRewards）', () => {
  const bad = (patch: (r: DesignerSlotReward[]) => void): string[] => {
    const r = json(REWARDS)
    patch(r)
    return errorsOf(checkRewards({ slots: r }, rewardsIn()))
  }

  it('合格的照收；很大的數字原樣留著（沒有 clamps）', () => {
    const big = json(REWARDS)
    big[0]!.xp = 5000
    big[0]!.effects[0]!.amount = 999_999
    big[0]!.effects[1]!.amount = -80
    const r = checkRewards({ slots: big }, rewardsIn())
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value).toEqual({ slots: big })
      expect(r.clamps ?? []).toEqual([])
    }
  })

  it('slot 要是列出的、每格最多一次；xp 是 0 以上的整數', () => {
    expect(bad((r) => { r[0]!.slot = 'end:nope' }).join('\n')).toContain('end:nope')
    expect(bad((r) => { r[1]!.slot = 'end:done' }).length).toBeGreaterThan(0)
    expect(bad((r) => { r[0]!.xp = -1 }).length).toBeGreaterThan(0)
    expect(bad((r) => { r[0]!.xp = 1.5 }).length).toBeGreaterThan(0)
  })

  it('效果的種類在速查裡；who 照種類（人、勢力、不填）；數字是不為 0 的整數（time 大於 0）；物品在候選裡、qty 不為 0', () => {
    expect(bad((r) => { r[0]!.effects[0]!.kind = 'perk' }).length).toBeGreaterThan(0)
    expect(bad((r) => { r[0]!.effects[1]!.who = '' }).length).toBeGreaterThan(0)
    expect(bad((r) => { r[0]!.effects[1]!.who = 'nora' }).length).toBeGreaterThan(0) // affinity 要人
    expect(bad((r) => { r[1]!.effects[1]!.who = 'npc_lian' }).length).toBeGreaterThan(0) // favor 要勢力
    expect(bad((r) => { r[0]!.effects[0]!.who = 'npc_lian' }).length).toBeGreaterThan(0) // cash 不填對象
    expect(bad((r) => { r[0]!.effects[0]!.amount = 0 }).length).toBeGreaterThan(0)
    expect(bad((r) => { r[0]!.effects[0]!.amount = 2.5 }).length).toBeGreaterThan(0)
    expect(bad((r) => { r[2]!.effects[0]!.amount = -1 }).length).toBeGreaterThan(0)
    expect(bad((r) => { r[1]!.effects[0]!.item = 'part_floor_twelve' }).join('\n')).toMatch(/part_floor_twelve.*可以用：/)
    expect(bad((r) => { r[1]!.effects[0]!.qty = 0 }).length).toBeGreaterThan(0)
    expect(Object.keys(qd.DESIGNER_EFFECTS).sort()).toEqual(['affinity', 'cash', 'favor', 'hostility', 'item', 'neighborhood', 'rep', 'sink', 'standing', 'time'])
  })
})

describe('nearestIds 與目錄的字', () => {
  it('拼錯一兩個字母的排第一；最多 n 個、只回目錄裡的、同一份輸入結果一樣', () => {
    expect(nearestIds('investgate', CATALOG.skills)[0]!.id).toBe('investigate')
    expect(nearestIds('NEGOTIATE', CATALOG.skills)[0]!.id).toBe('negotiate')
    const r = nearestIds('persuade', CATALOG.skills)
    expect(r.length).toBeLessThanOrEqual(3)
    for (const x of r) expect(CATALOG.skills).toContainEqual(x)
    expect(nearestIds('persuade', CATALOG.skills)).toEqual(r)
    expect(nearestIds('x', CATALOG.skills, 1)).toHaveLength(1)
  })

  it('照階段給：大綱有街區與設施（「F1 名字」）與要地，任務點有敵人與基本功，報酬有效果、人、勢力、候選物品', () => {
    const o = catalogText(CATALOG, 'outline', false)
    expect(o).toContain('b_hive_atrium')
    expect(o).toContain('F1 阿蓮雜貨')
    expect(o).toContain('st_tower9')
    expect(o).toContain('npc_lian')
    const n = catalogText(CATALOG, 'nodes', false)
    expect(n).toContain('en_nora_pickpocket')
    expect(n).toContain('investigate')
    expect(n).not.toContain('b_hive_atrium')
    const r = catalogText(CATALOG, 'rewards', false)
    for (const s of ['it_medgel_1', 'affinity', 'nora', 'npc_lian']) expect(r).toContain(s)
    expect(catalogText(ADULT_CATALOG, 'nodes', true)).toContain('df_arrest_hizakura')
  })
})

describe('不變式 3766：每個階段驗不過自動重試 2 次（錯誤進 <previous_error>），之後等玩家', () => {
  const BAD = { ...json(OUTLINE), beats: json(OUTLINE.beats).slice(0, 1) }

  it('先交壞的再交好的：第二次請求帶上一次的錯誤，結果是 done', async () => {
    const fake = new FakeProvider({ byTask: { [TASK]: [{ json: BAD }] } })
    const { game } = newGame(fake)
    const out = await game.prompts.run(TASK, outlineIn(), { chain: qd.QUEST_DESIGNER_CHAIN })
    expect(out.status).toBe('done')
    const reqs = fake.requestsFor(TASK)
    expect(reqs).toHaveLength(2)
    expect(sectionOf(reqs[0]!, 'previous_error')).toBeNull()
    expect(sectionOf(reqs[1]!, 'previous_error')).toBeTruthy()
  })

  it('三次都壞：failed（validation），一共送 3 次，錯誤留在 error.details', async () => {
    const fake = new FakeProvider({ byTask: { [TASK]: [{ json: BAD }, { json: BAD }, { json: BAD }] } })
    const { game } = newGame(fake)
    const out = await game.prompts.run(TASK, outlineIn(), { chain: qd.QUEST_DESIGNER_CHAIN })
    expect(out.status).toBe('failed')
    expect(out.error?.kind).toBe('validation')
    expect(out.error?.details.length).toBeGreaterThan(0)
    expect(fake.requestsFor(TASK)).toHaveLength(3)
  })
})

describe('假的服務商（goodReply 的 quest_designer）交的稿三個階段都驗得過', () => {
  it('大綱、任務點（含 combat）、報酬、成人路由的任務點：一次就 done', async () => {
    const combat = json(OUTLINE)
    combat.beats[2]!.kind = 'combat'
    const cases: Array<[QuestDesignerInput, boolean]> = [
      [outlineIn(), false], [nodesIn(), false], [nodesIn({ outline: combat }), false], [rewardsIn(), false], [adultNodesIn(), true],
    ]
    for (const [input, adult] of cases) {
      const fake = new FakeProvider()
      const { game } = newGame(fake)
      const out = await game.prompts.run(TASK, input, { chain: qd.QUEST_DESIGNER_CHAIN, ...(adult ? { adult: true } : {}) })
      expect(out.status, `${input.stage}${adult ? '／成人' : ''}`).toBe('done')
      expect(fake.requestsFor(TASK)).toHaveLength(1)
    }
  })
})
