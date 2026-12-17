// QD-2（dev/work/QD-2.md；dev/adr/0125）的驗收測試：任務設計師的 studio 那一半（切目錄、組任務線、整條檢查與回送、三個階段的編排）。
// 寫好時照預期失敗（designerCatalog、assembleQuest……還沒有）；QD-2 做完要全過，搬到 engine/tests/studio/QD-2-designer.test.ts。
// 第 1～3 組只用型別（可以和 QD-1 同時做）；「三個階段的編排」那幾組要 QD-1 做完（任務登記、previousError、假的服務商的稿）。
//
// 規格（ADR 決定第 2～6、8 節）：
//   目錄照玩家選的區切；AI 不寫旗標、complete、id，程式照大綱的 after、ends 接（葉子沒寫結局的自己接）；效果轉成物件寫法；不夾值。
//   組好之後跑 checkEntryInPack，錯誤照路徑歸回階段、寫成一條一句的白話；自動回送最多 1 輪（大綱不自動回送），之後交給玩家（runFix）。
//   函式都回新的一份，不改傳進來的；永遠不丟錯。
// 世界用正式世界（engine/packs/base/pack.json）＋規則包，玩家的包是空的；AI 用假的服務商。

import { describe, expect, it, vi } from 'vitest'
import * as studio from '../../src/studio'
import type { DesignerProblem, QuestDesign } from '../../src/studio'
import type {
  DesignerNode, DesignerOutline, DesignerScene, DesignerSettings, DesignerSlotReward,
} from '../../src/shell/ai/questDesigner'
import { FakeProvider, buildView, goodReply, inputOf, sectionOf } from '../../src'
import type { AiRequest, WorldContext, WorldProblem, WorldView } from '../../src'
import { makeGame, makePack } from '../../src/testkit'
import { RULES_PACK } from '../../data'
import { PROMPT_DEFAULTS } from '../../data/prompts'
import { FIELD_TABLES } from '../../data/schemas'
import REAL from '../../packs/base/pack.json'
import { allFeatures } from '../../src/features'

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })

type Rec = Record<string, any>

/** QD-2 要匯出的函式（做完之前是 undefined：測試照預期失敗）。 */
const need = <F,>(name: string): F => {
  const f = (studio as Rec)[name]
  if (typeof f !== 'function') throw new Error(`還沒做的函式：${name}（QD-2）`)
  return f as F
}
const designerCatalog = (view: WorldView, s: DesignerSettings) => need<(v: WorldView, s: DesignerSettings) => Rec>('designerCatalog')(view, s)
const settingsProblems = (view: WorldView, s: unknown) => need<(v: WorldView, s: unknown) => string[]>('designerSettingsProblems')(view, s)
const rewardSlots = (o: DesignerOutline, n: DesignerNode[]) => need<(o: unknown, n: unknown) => Array<{ slot: string; label: string }>>('rewardSlots')(o, n)
const assembleQuest = (parts: Rec, taken: ReadonlySet<string>) => need<(p: Rec, t: ReadonlySet<string>) => Rec>('assembleQuest')(parts, taken)
const stageOfPath = (p: string) => need<(p: string) => string | null>('stageOfPath')(p)
const designerProblems = (c: WorldContext, pack: string, q: Rec, d: Rec) => need<(c: WorldContext, p: string, q: Rec, d: Rec) => DesignerProblem[]>('designerProblems')(c, pack, q, d)
const errorLines = (ps: WorldProblem[], d: Rec, id: string) => need<(p: WorldProblem[], d: Rec, id: string) => DesignerProblem[]>('designerErrorLines')(ps, d, id)
const startDesign = (view: WorldView, s: DesignerSettings) => need<(v: WorldView, s: DesignerSettings) => QuestDesign>('startDesign')(view, s)
const editOutline = (d: QuestDesign, o: DesignerOutline) => need<(d: QuestDesign, o: DesignerOutline) => QuestDesign>('editOutline')(d, o)
type Run = (...a: unknown[]) => Promise<QuestDesign>
const runOutline = (g: unknown, d: QuestDesign, o?: Rec) => need<Run>('runOutline')(g, d, o)
const runRest = (g: unknown, c: WorldContext, pack: string, d: QuestDesign, o?: Rec) => need<Run>('runRest')(g, c, pack, d, o)
const runFix = (g: unknown, c: WorldContext, pack: string, d: QuestDesign, o?: Rec) => need<Run>('runFix')(g, c, pack, d, o)

const TASK = 'quest_designer'
const PACK = 'mine'
const json = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const deepFreeze = <T,>(v: T): T => {
  if (v && typeof v === 'object') for (const x of Object.values(v as Rec)) deepFreeze(x)
  return v && typeof v === 'object' ? Object.freeze(v) : v
}
/** 傳進去之前凍起來（函式不能改傳進來的那一份）。 */
const frozen = (d: QuestDesign): QuestDesign => deepFreeze(json(d))

const CTX = { tables: FIELD_TABLES, features: allFeatures(), builtin: [RULES_PACK, REAL], packs: [makePack('player', {}, { id: PACK })] } as unknown as WorldContext
const VIEW = buildView(CTX)
const winner = (kind: string, id: string): Rec | undefined => (VIEW.kinds[kind] ?? []).find((e) => e.id === id)?.layers.at(-1)?.entry as Rec | undefined
const all = (kind: string): Rec[] => (VIEW.kinds[kind] ?? []).map((e) => e.layers.at(-1)!.entry as Rec)

const SETTINGS: DesignerSettings = { request: '幫阿蓮找回被偷的一箱貨。', prefix: 'oth', districts: ['hive'], people: ['npc_lian'], tags: [] }
const ADULT: DesignerSettings = { ...SETTINGS, tags: ['female_partner'] }

// 和 QD-1 的測試同一份稿（id 都是正式世界蜂巢裡真的有的）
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
const REWARDS: DesignerSlotReward[] = [
  { slot: 'end:done', xp: 20, effects: [{ kind: 'cash', who: '', amount: 120, item: '', qty: 0 }, { kind: 'affinity', who: 'npc_lian', amount: 3, item: '', qty: 0 }] },
  { slot: 'beat:deal:2', xp: 5, effects: [{ kind: 'item', who: '', amount: 0, item: 'it_medgel_1', qty: 1 }, { kind: 'favor', who: 'nora', amount: -1, item: '', qty: 0 }] },
  { slot: 'beat:ask', xp: 0, effects: [{ kind: 'time', who: '', amount: 1, item: '', qty: 0 }] },
]
/** 照 ADR 決定第 3 節組出來的樣子（已用 checkEntryInPack 對過：正式世界裡 0 個問題）。 */
const EXPECTED = {
  id: 'oth_stolen_crate', title: '被偷的貨', summary: '阿蓮的一箱貨不見了。', line: 'other',
  start: { kind: 'npc', npc: 'npc_lian' },
  nodes: [
    {
      id: '1', title: '問問看', kind: 'check', design_note: '在雜貨店問出是誰拿的', at: { where: 'block', block: 'b_hive_atrium', facility: 'F1' },
      text: '你在雜貨店門口問了一圈。', check: { attr: 'intellect', skill: 'investigate', dc: 13 },
      success: { text: '有人看到扒手往九號塔去了。', set_flags: ['oth_stolen_crate_1'], effects: [{ kind: 'time', hours: 1 }] },
    },
    {
      id: '2', title: '談條件', kind: 'choice', design_note: '找到扒手，談或打', at: { where: 'site', site: 'st_tower9', floor: 2 }, requires: { flags: ['oth_stolen_crate_1'] },
      text: '扒手縮在樓梯間。',
      options: [
        { label: '好好談', check: { attr: 'charm', skill: 'negotiate', dc: 13 }, success: { text: '他把箱子推給你。', set_flags: ['oth_stolen_crate_2'] }, fail: { text: '他跑了。', complete: 'lost' } },
        { label: '動手', combat: { foes: [{ en: 'en_nora_pickpocket', n: 2 }] }, success: { text: '箱子到手。', set_flags: ['oth_stolen_crate_2'], xp: 5, effects: [{ kind: 'item', id: 'it_medgel_1', qty: 1 }, { kind: 'favor', key: 'nora', amount: -1 }] } },
      ],
    },
    {
      id: '3', title: '交貨', kind: 'story', design_note: '把貨交回去', at: { where: 'npc', npc: 'npc_lian' }, requires: { flags: ['oth_stolen_crate_2'] },
      text: '阿蓮打開箱子點了點。', success: { text: '她點頭。', complete: 'done' },
    },
  ],
  endings: [
    { id: 'done', title: '貨回來了', reward: { xp: 20, effects: [{ kind: 'cash', amount: 120 }, { kind: 'affinity', key: 'npc_lian', amount: 3 }] } },
    { id: 'lost', title: '貨沒了', failed: true },
  ],
}
const parts = (o: Partial<{ settings: DesignerSettings; outline: DesignerOutline; nodes: DesignerNode[]; rewards: DesignerSlotReward[] }> = {}) =>
  ({ settings: SETTINGS, outline: OUTLINE, nodes: NODES, rewards: REWARDS, ...o })
const errorsOf = (ps: DesignerProblem[]) => ps.filter((p) => p.problem.level === 'error')

describe('不變式（待編號）：任務設計師的目錄照玩家選的區切（designerCatalog）', () => {
  const cat = () => designerCatalog(VIEW, SETTINGS)
  const hive = winner('district', 'hive')!

  it('街區、要地只收選的區；設施的 id 是街區 facilities 的鍵', () => {
    const c = cat()
    expect(c.blocks.length).toBeGreaterThan(0)
    for (const b of c.blocks) expect(b.district).toBe('hive')
    const atrium = c.blocks.find((b: Rec) => b.id === 'b_hive_atrium')
    expect(atrium.facilities).toContainEqual({ id: 'F1', name: '阿蓮雜貨', note: expect.any(String) })
    expect(c.sites.find((s: Rec) => s.id === 'st_tower9')).toMatchObject({ district: 'hive', floors: 6 })
    for (const s of c.sites) expect(s.district).toBe('hive')
  })

  it('人：住在或出沒在選的區的，加上點名的人（不論住哪）；點名的人另附描述', () => {
    const far = all('npc').find((n) => n.home?.district !== 'hive' && !(n.haunts ?? []).some((h: Rec) => h.district === 'hive'))!
    const c = designerCatalog(VIEW, { ...SETTINGS, people: ['npc_lian', far.id] })
    const ids = c.npcs.map((n: Rec) => n.id)
    expect(ids).toContain('npc_lian')
    expect(ids).toContain(far.id)
    for (const id of ids) {
      if (id === far.id) continue
      const n = winner('npc', id)!
      expect(n.home?.district === 'hive' || (n.haunts ?? []).some((h: Rec) => h.district === 'hive'), id).toBe(true)
    }
    expect(c.people.map((p: Rec) => p.id)).toEqual(['npc_lian', far.id])
    for (const p of c.people) expect(p.text.trim()).not.toBe('')
  })

  it('敵人：沒有 npc 欄、等級和選的區有交集、勢力是選的區的或沒有；最多 30 筆、照 id 排序', () => {
    const c = cat()
    expect(c.enemies.length).toBeGreaterThan(0)
    expect(c.enemies.length).toBeLessThanOrEqual(30)
    const ids = c.enemies.map((e: Rec) => e.id)
    expect(ids).toEqual([...ids].sort())
    for (const id of ids) {
      const e = winner('enemy', id)!
      expect(e.npc, id).toBeUndefined()
      expect((e.grades as number[]).includes(hive.grade), id).toBe(true)
      expect(e.faction === undefined || (hive.factions as string[]).includes(e.faction), id).toBe(true)
    }
  })

  it('候選物品：消耗品、雜物、配件，等級不超過選的區；最多 30 筆', () => {
    const c = cat()
    expect(c.items.length).toBeGreaterThan(0)
    expect(c.items.length).toBeLessThanOrEqual(30)
    for (const r of c.items) {
      const it = winner('item', r.id)!
      expect(['consumable', 'misc', 'accessory']).toContain(it.category)
      expect(it.grade ?? 1).toBeLessThanOrEqual(hive.grade)
    }
  })

  it('全部的區、勢力、屬性、基本功；牆報板字數照故事規則（40）', () => {
    const c = cat()
    expect(c.districts.map((d: Rec) => d.id).sort()).toEqual(all('district').map((d) => d.id).sort())
    expect(c.factions.length).toBe(all('faction').length)
    expect(c.attrs.map((a: Rec) => a.id).sort()).toEqual(['body', 'charm', 'intellect', 'reflex', 'resolve', 'tech'])
    expect(c.skills.map((s: Rec) => s.id)).toContain('investigate')
    expect(c.boardTextMax).toBe(40)
  })

  it('戰敗事件只在選了題材標籤時給（全部）；沒選是空的', () => {
    expect(cat().defeats).toEqual([])
    expect(designerCatalog(VIEW, ADULT).defeats.length).toBe(all('defeat_event').length)
  })
})

describe('不變式（待編號）：設定只擋格式（designerSettingsProblems），不看需求寫了什麼', () => {
  it('合格的設定沒有問題；需求寫什麼都照收', () => {
    expect(settingsProblems(VIEW, SETTINGS)).toEqual([])
    expect(settingsProblems(VIEW, { ...SETTINGS, request: '任何字、符號 <>{}「」、很長的一段'.repeat(50) })).toEqual([])
  })
  it('需求空白、區 0 個或超過 2 個或查不到、人超過 4 位或查不到、前綴不對：各一條一句', () => {
    const cases: Rec[] = [
      { request: '   ' }, { districts: [] }, { districts: ['hive', 'oldport', 'under'] }, { districts: ['nowhere'] },
      { people: ['npc_lian', 'npc_hebo', 'npc_haruka', 'npc_lulu', 'npc_min'] }, { people: ['npc_nobody'] }, { prefix: 'zz' },
    ]
    for (const c of cases) {
      const p = settingsProblems(VIEW, { ...SETTINGS, ...c })
      expect(p.length, JSON.stringify(c)).toBeGreaterThan(0)
      for (const line of p) expect(line).not.toContain('\n')
    }
  })
})

describe('不變式（待編號）：AI 不寫旗標、complete、id——程式照大綱的 after、ends 接（assembleQuest）', () => {
  it('組出來的就是 ADR 第 3 節的樣子', () => {
    expect(assembleQuest(parts(), new Set())).toEqual(EXPECTED)
  })

  it('組出來的在正式世界裡試載入 0 個錯誤', () => {
    expect(errorsOf(designerProblems(CTX, PACK, assembleQuest(parts(), new Set()), { outline: OUTLINE, catalog: designerCatalog(VIEW, SETTINGS) }))).toEqual([])
  })

  it('id 撞到時加 _2，旗標跟著新的 id；同一份輸入組出來的一樣', () => {
    const q = assembleQuest(parts(), new Set(['oth_stolen_crate']))
    expect(q.id).toBe('oth_stolen_crate_2')
    expect(q.nodes[0].success.set_flags).toEqual(['oth_stolen_crate_2_1'])
    expect(q.nodes[1].requires.flags).toEqual(['oth_stolen_crate_2_1'])
    expect(assembleQuest(parts(), new Set(['oth_stolen_crate']))).toEqual(q)
  })

  it('線的種類照前綴（oth、fx、cp、fc）', () => {
    const lines = { oth: 'other', fx: 'fixer', cp: 'partner', fc: 'faction' } as const
    for (const [prefix, line] of Object.entries(lines)) {
      const q = assembleQuest(parts({ settings: { ...SETTINGS, prefix: prefix as never } }), new Set())
      expect(q.id).toBe(`${prefix}_stolen_crate`)
      expect(q.line).toBe(line)
    }
  })

  it('葉子沒寫結局的自己接：成功接第一個不是失敗的結局、失敗接第一個失敗的結局', () => {
    const nodes = json(NODES)
    nodes[2] = { ...nodes[2]!, check: { attr: 'charm', skill: 'negotiate', dc: 12 }, ends: '', fail: '她不收。' }
    const outline = json(OUTLINE)
    outline.beats[2]!.kind = 'check'
    const q = assembleQuest(parts({ outline, nodes }), new Set())
    expect(q.nodes[2].success.complete).toBe('done')
    expect(q.nodes[2].fail).toEqual({ text: '她不收。', complete: 'lost' })
  })

  it('有失敗分支而且沒有 fail_ends：失敗那一邊也立旗標（後面的點照樣開）', () => {
    const nodes = json(NODES)
    nodes[0]!.fail = '沒人肯說，但你看到了腳印。'
    const q = assembleQuest(parts({ nodes }), new Set())
    expect(q.nodes[0].fail).toEqual({ text: '沒人肯說，但你看到了腳印。', set_flags: ['oth_stolen_crate_1'] })
  })

  it('開頭照種類轉，空的欄位不寫', () => {
    const start = (s: Partial<DesignerOutline['start']>) => assembleQuest(parts({ outline: { ...json(OUTLINE), start: { kind: 'npc', npc: '', block: '', facility: '', district: '', text: '', ...s } } }), new Set()).start
    expect(start({ kind: 'block', block: 'b_hive_atrium', facility: 'F7', text: '牆上貼著一張字條。' })).toEqual({ kind: 'block', block: 'b_hive_atrium', facility: 'F7', text: '牆上貼著一張字條。' })
    expect(start({ kind: 'board', district: 'hive', text: '找一箱貨' })).toEqual({ kind: 'board', text: '找一箱貨', district: 'hive' })
    expect(start({ kind: 'door', npc: 'npc_hebo', text: '有人敲門。' })).toEqual({ kind: 'door', text: '有人敲門。', npc: 'npc_hebo' })
    expect(start({ kind: 'auto', text: '你收到一則訊息。' })).toEqual({ kind: 'auto', notice: '你收到一則訊息。' })
    expect(start({ kind: 'npc', npc: 'npc_lian', text: '阿蓮叫住你。' })).toEqual({ kind: 'npc', npc: 'npc_lian', notice: '阿蓮叫住你。' })
  })

  it('不夾值：很大的報酬原樣組進去', () => {
    const rewards = json(REWARDS)
    rewards[0]!.xp = 5000
    rewards[0]!.effects[0]!.amount = 999_999
    const q = assembleQuest(parts({ rewards }), new Set())
    expect(q.endings[0].reward).toEqual({ xp: 5000, effects: [{ kind: 'cash', amount: 999_999 }, { kind: 'affinity', key: 'npc_lian', amount: 3 }] })
  })

  it('成人路由：題材標籤寫進 tags；場景寫成 adult_scene（gate ai、goal none），臨時對象寫成 cast 的 $a', () => {
    const scene = (s: Partial<DesignerScene>): DesignerScene => ({ when: '', nature: 'mutual', role: 'none', partner: '', partner_gender: '', ...s })
    const nodes = json(NODES).map((n) => ({ ...n, scene: scene({}), options: n.options.map((o) => ({ ...o, scene: scene({}) })) }))
    nodes[1]!.options[0]!.scene = scene({ when: 'success', partner_gender: 'female' })
    nodes[1]!.options[1]!.scene = scene({ when: 'success', partner: 'npc_haruka' })
    const q = assembleQuest(parts({ settings: ADULT, nodes }), new Set())
    expect(q.tags).toEqual(['female_partner'])
    const [talk, fight] = q.nodes[1].options
    expect(talk.adult_scene).toEqual({ when: 'success', gate: 'ai', nature: 'mutual', role: 'none', goal: 'none', circles: [['$pc', '$a']] })
    expect(talk.cast).toEqual([{ role: 'a', gen: { gender: 'female' } }])
    expect(fight.adult_scene).toEqual({ when: 'success', gate: 'ai', nature: 'mutual', role: 'none', goal: 'none', circles: [['$pc', 'npc_haruka']] })
    expect(fight.cast).toBeUndefined()
    for (const n of q.nodes) expect(n.adult_scene, n.id).toBeUndefined() // when 是空字串的不寫
    expect(errorsOf(designerProblems(CTX, PACK, q, { outline: OUTLINE, catalog: designerCatalog(VIEW, ADULT) }))).toEqual([])
    expect(assembleQuest(parts(), new Set()).tags).toBeUndefined()
  })

  it('結果格（rewardSlots）：結局在前，再照大綱的順序；choice 是每個選項一格；label 一句', () => {
    const slots = rewardSlots(OUTLINE, NODES)
    expect(slots.map((s) => s.slot)).toEqual(['end:done', 'end:lost', 'beat:ask', 'beat:deal:1', 'beat:deal:2', 'beat:back'])
    for (const s of slots) { expect(s.label.trim()).not.toBe(''); expect(s.label).not.toContain('\n') }
  })
})

describe('不變式（待編號）：整條檢查的錯誤照路徑歸回階段，寫成一條一句的白話', () => {
  it('stageOfPath：報酬、任務點、大綱、程式寫的（null）', () => {
    const table: Array<[string, string | null]> = [
      ['nodes[1].success.effects[0].amount', 'rewards'], ['endings[0].reward.xp', 'rewards'], ['nodes[1].options[1].success.xp', 'rewards'],
      ['nodes[1].check.dc', 'nodes'], ['nodes[1].options[0].combat.foes[0].en', 'nodes'], ['nodes[2].text', 'nodes'], ['nodes[0].adult_scene', 'nodes'], ['nodes[0].cast[0].gen', 'nodes'],
      ['nodes[0].options[0].fail.text', 'nodes'],
      ['nodes[0].at', 'outline'], ['nodes[0].at.facility', 'outline'], ['start.npc', 'outline'], ['endings[1].title', 'outline'], ['title', 'outline'], ['summary', 'outline'],
      ['nodes[1].requires.flags[0]', null], ['nodes[0].success.set_flags[0]', null], ['nodes[2].success.complete', null], ['tags[0]', null], ['line', null],
    ]
    for (const [path, stage] of table) expect(stageOfPath(path), path).toBe(stage)
  })

  it('試載入的錯誤（path 空的）從字頭取路徑；任務點寫成大綱的 key、選項寫成第幾個；查不到的附目錄裡最像的', () => {
    const catalog = designerCatalog(VIEW, SETTINGS)
    const base = { level: 'error', source: 'load', path: '', kind: 'quest', id: 'oth_x', pack: PACK } as const
    const [skill, facility, other] = errorLines([
      { ...base, msg: 'quest/oth_x：nodes[1].options[0].check.skill：查不到基本功 persuade' },
      { ...base, msg: 'quest/oth_x：nodes[0].at：街區 b_hive_atrium 沒有設施 F99' },
      { ...base, msg: 'quest/oth_x：nodes[2].text：查不到委託 cm_nope' },
    ] as WorldProblem[], { outline: OUTLINE, catalog }, 'oth_x')
    expect(skill!.stage).toBe('nodes')
    expect(skill!.line).toContain('任務點「deal」')
    expect(skill!.line).toContain('第 1 個選項')
    expect(skill!.line).toMatch(/persuade.*可以用：/)
    expect(skill!.line).not.toContain('quest/oth_x')
    expect(facility!.stage).toBe('outline')
    expect(facility!.line).toContain('任務點「ask」')
    expect(other!.line).not.toContain('可以用')
    for (const p of [skill, facility, other]) expect(p!.line).not.toContain('\n')
  })

  it('designerProblems：欄位表的錯（path 有字）也照樣歸；警告照列但不算錯', () => {
    const q = json(assembleQuest(parts(), new Set()))
    q.nodes[0].check.dc = 13.5
    const ps = designerProblems(CTX, PACK, q, { outline: OUTLINE, catalog: designerCatalog(VIEW, SETTINGS) })
    const dc = ps.find((p) => p.problem.path === 'nodes[0].check.dc')!
    expect(dc.stage).toBe('nodes')
    expect(dc.line).toContain('任務點「ask」')
  })
})

// ---- 三個階段的編排（要 QD-1 做完）----

const newGame = (fake: FakeProvider | null = new FakeProvider()) => makeGame({ ...(fake ? { fake } : {}), promptDefaults: PROMPT_DEFAULTS })
const stageOf = (req: AiRequest): string => String(inputOf<Rec>(req).stage)
const reqsOf = (fake: FakeProvider, stage: string) => fake.requestsFor(TASK).filter((r) => stageOf(r) === stage)
/** 任務點那一階段交這一份（其他階段照假的服務商的合格稿）。 */
const nodesScript = (nodes: () => DesignerNode[]) => Array.from({ length: 12 }, () => (req: AiRequest) => (stageOf(req) === 'nodes' ? { json: { nodes: nodes() } } : goodReply(req)))
/** 目錄裡多一個世界沒有的敵人：任務點的驗證收（在目錄裡），整條的試載入不收（查不到）——用來觸發整條的回送。 */
const withFakeEnemy = (d: QuestDesign): QuestDesign => ({ ...d, catalog: { ...d.catalog, enemies: [...d.catalog.enemies, { id: 'en_fake_one', name: '假的', note: '' }] } })
const fakeEnemyNodes = (): DesignerNode[] => {
  const n = json(NODES)
  n[1]!.options[1]!.fight.foes = [{ en: 'en_fake_one', n: 1 }]
  return n
}

describe('不變式（待編號）：三個階段照順序跑；函式回新的一份、不改傳進來的；請求紀錄累積', () => {
  it('startDesign → runOutline → runRest：三個階段都 done、組好一條、整條沒有錯、紀錄一次請求一筆', async () => {
    const fake = new FakeProvider()
    const { game } = newGame(fake)
    const d0 = startDesign(VIEW, SETTINGS)
    expect(d0.status).toEqual({ outline: 'todo', nodes: 'todo', rewards: 'todo' })
    expect(d0.outcome).toBe('none')
    expect(d0.catalog.blocks.length).toBeGreaterThan(0)
    const d1 = await runOutline(game, frozen(d0))
    expect(d1.status.outline).toBe('done')
    expect(d1.outline).not.toBeNull()
    expect(d1.outcome).toBe('done')
    const d2 = await runRest(game, CTX, PACK, frozen(d1))
    expect(d2.status).toEqual({ outline: 'done', nodes: 'done', rewards: 'done' })
    expect(d2.quest?.id).toMatch(/^oth_/)
    expect(errorsOf(d2.problems)).toEqual([])
    expect(d2.feedback).toBe(0)
    expect(d2.records).toHaveLength(fake.requestsFor(TASK).length)
    for (const r of fake.requestsFor(TASK)) expect(r.meta.chain).toBe('designer')
  })

  it('沒選題材標籤：三個階段都不走成人路由；選了：三個階段都走', async () => {
    for (const [settings, adult] of [[SETTINGS, false], [ADULT, true]] as const) {
      const fake = new FakeProvider()
      const { game } = newGame(fake)
      const d = await runRest(game, CTX, PACK, await runOutline(game, startDesign(VIEW, settings)))
      expect(d.status.rewards).toBe('done')
      for (const r of fake.requestsFor(TASK)) expect(r.adult === true, `${adult} ${stageOf(r)}`).toBe(adult)
    }
  })

  it('改大綱：任務點與報酬標成要重跑、組好的清掉；大綱算 done', async () => {
    const { game } = newGame()
    const d = await runRest(game, CTX, PACK, await runOutline(game, startDesign(VIEW, SETTINGS)))
    const e = editOutline(frozen(d), json(OUTLINE))
    expect(e.outline).toEqual(OUTLINE)
    expect(e.status).toEqual({ outline: 'done', nodes: 'stale', rewards: 'stale' })
    expect(e.quest).toBeNull()
    const f = editOutline(startDesign(VIEW, SETTINGS), json(OUTLINE))
    expect(f.status).toEqual({ outline: 'done', nodes: 'todo', rewards: 'todo' })
  })

  it('任務點超過 6 個時分批（每批 4 個，照順序），每一批的請求只寫那一批', async () => {
    const fake = new FakeProvider()
    const { game } = newGame(fake)
    const outline = json(OUTLINE)
    outline.beats = Array.from({ length: 7 }, (_, i) => ({ ...json(OUTLINE.beats[2]!), key: `b${i}`, after: i === 0 ? [] : [`b${i - 1}`] }))
    const progress: Rec[] = []
    const d = await runRest(game, CTX, PACK, editOutline(startDesign(VIEW, SETTINGS), outline), { onProgress: (p: Rec) => progress.push(p) })
    expect(reqsOf(fake, 'nodes').map((r) => inputOf<Rec>(r).keys)).toEqual([['b0', 'b1', 'b2', 'b3'], ['b4', 'b5', 'b6']])
    expect(d.nodes!.map((n) => n.key)).toEqual(outline.beats.map((b) => b.key))
    expect(progress.filter((p) => p.stage === 'nodes').map((p) => [p.batch, p.batches])).toEqual([[1, 2], [2, 2]])
  })
})

describe('不變式（待編號）：每階段自動重試 2 次之後交給玩家；AI 關著照實說；取消留著之前的稿', () => {
  it('大綱三次都驗不過：大綱 failed、錯誤一條一句、outcome failed；紀錄有三筆', async () => {
    const bad = { ...json(OUTLINE), beats: json(OUTLINE.beats).slice(0, 1) }
    const fake = new FakeProvider({ byTask: { [TASK]: [{ json: bad }, { json: bad }, { json: bad }] } })
    const { game } = newGame(fake)
    const d = await runOutline(game, startDesign(VIEW, SETTINGS))
    expect(d.status.outline).toBe('failed')
    expect(d.outline).toBeNull()
    expect(d.errors.outline.length).toBeGreaterThan(0)
    expect(d.outcome).toBe('failed')
    expect(d.records).toHaveLength(3)
  })

  it('AI 關著：unavailable，沒有稿、階段不變、不丟錯', async () => {
    const { game } = newGame(null)
    const d = await runOutline(game, startDesign(VIEW, SETTINGS))
    expect(d.outcome).toBe('unavailable')
    expect(d.outline).toBeNull()
    expect(d.status.outline).toBe('todo')
  })

  it('取消：cancelled，大綱留著、任務點照舊', async () => {
    const { game } = newGame()
    const d1 = editOutline(startDesign(VIEW, SETTINGS), json(OUTLINE))
    const ac = new AbortController()
    ac.abort()
    const d2 = await runRest(game, CTX, PACK, frozen(d1), { signal: ac.signal })
    expect(d2.outcome).toBe('cancelled')
    expect(d2.outline).toEqual(OUTLINE)
    expect(d2.nodes).toBeNull()
    expect(d2.quest).toBeNull()
  })
})

describe('不變式（待編號）：整條檢查之後自動回送最多 1 輪（帶 <draft> 與那幾條錯），大綱不自動回送；之後玩家按才再修', () => {
  it('任務點一直交世界裡沒有的敵人：自動回送 1 輪就停，錯誤留給玩家；報酬沒錯、結果格沒變就不重跑', async () => {
    const fake = new FakeProvider({ byTask: { [TASK]: nodesScript(fakeEnemyNodes) } })
    const { game } = newGame(fake)
    const d = await runRest(game, CTX, PACK, withFakeEnemy(editOutline(startDesign(VIEW, SETTINGS), json(OUTLINE))))
    const nodeReqs = reqsOf(fake, 'nodes')
    expect(nodeReqs).toHaveLength(2)
    expect(sectionOf(nodeReqs[1]!, 'previous_error')).toContain('en_fake_one')
    expect(sectionOf(nodeReqs[1]!, 'draft')).toContain('en_fake_one')
    expect(reqsOf(fake, 'rewards')).toHaveLength(1)
    expect(d.feedback).toBe(1)
    expect(d.outcome).toBe('done')
    expect(d.quest).not.toBeNull()
    const err = errorsOf(d.problems)
    expect(err.length).toBeGreaterThan(0)
    expect(err.every((p) => p.stage === 'nodes')).toBe(true)
    expect(err[0]!.line).toContain('en_fake_one')
  })

  it('回送之後改好了：整條沒有錯', async () => {
    let n = 0
    const fake = new FakeProvider({ byTask: { [TASK]: nodesScript(() => (n++ === 0 ? fakeEnemyNodes() : json(NODES))) } })
    const { game } = newGame(fake)
    const d = await runRest(game, CTX, PACK, withFakeEnemy(editOutline(startDesign(VIEW, SETTINGS), json(OUTLINE))))
    expect(d.feedback).toBe(1)
    expect(errorsOf(d.problems)).toEqual([])
    expect(d.quest).toEqual(expect.objectContaining({ id: 'oth_stolen_crate' }))
  })

  it('玩家按「請 AI 再修一次」：再回送一輪（不受自動的上限管）', async () => {
    const fake = new FakeProvider({ byTask: { [TASK]: nodesScript(fakeEnemyNodes) } })
    const { game } = newGame(fake)
    const d1 = await runRest(game, CTX, PACK, withFakeEnemy(editOutline(startDesign(VIEW, SETTINGS), json(OUTLINE))))
    const d2 = await runFix(game, CTX, PACK, frozen(d1))
    expect(reqsOf(fake, 'nodes')).toHaveLength(3)
    expect(d2.feedback).toBe(2)
    expect(d2.records.length).toBeGreaterThan(d1.records.length)
  })

  it('錯誤歸到大綱時不自動回送；玩家按了才重跑大綱（帶目前的大綱當 <draft>），任務點與報酬標成要重跑', async () => {
    const fake = new FakeProvider()
    const { game } = newGame(fake)
    const outline = json(OUTLINE)
    outline.start = { kind: 'npc', npc: 'npc_fake_one', block: '', facility: '', district: '', text: '' }
    const base = editOutline(startDesign(VIEW, SETTINGS), outline)
    const d1 = await runRest(game, CTX, PACK, { ...base, catalog: { ...base.catalog, npcs: [...base.catalog.npcs, { id: 'npc_fake_one', name: '假的', note: '' }] } })
    expect(reqsOf(fake, 'outline')).toHaveLength(0)
    expect(d1.feedback).toBe(0)
    expect(errorsOf(d1.problems).some((p) => p.stage === 'outline')).toBe(true)
    const d2 = await runFix(game, CTX, PACK, frozen(d1))
    const outlineReqs = reqsOf(fake, 'outline')
    expect(outlineReqs).toHaveLength(1)
    expect(sectionOf(outlineReqs[0]!, 'draft')).toContain('npc_fake_one')
    expect(sectionOf(outlineReqs[0]!, 'previous_error')).toContain('npc_fake_one')
    expect(d2.status.nodes).toBe('stale')
    expect(d2.status.rewards).toBe('stale')
    expect(d2.quest).toBeNull()
  })
})
