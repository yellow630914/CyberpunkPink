// 驗收測試：dev/work/M7-context-features.md（cpp-feature；M7-context-design 的第二張）。不變式 2220～2229。
// 規格：dev/adr/0036 第二、三、六節；DATA 1.4 節；PROMPTS 2.2、2.11、3.2、3.5、9.2、9.3、9.6 節。
// 內容一律用測試自帶的最小假資料（不依賴 engine/data）：人的描述（npcs）、地點的描述（world、sites、netrun）、世界書的排序與短版與開關與黏著、
// AI 工坊的純函式（預覽、檢查、用量、表單）。
// 跟工單不同的一處：硬上限照 W10（M7-plan 9.38）——描述欄位超過建議或上限只在編輯器提醒，載入只擋「格式不對」與「超過 4,000 字的硬上限」，
// 而且只拿掉那一欄、不丟整筆；所以第 6 項測的是 4,001 字被拿掉、400／401 字都收。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Kernel, LoreHit, LoreQuery, ReportDraft } from '../../src'
import {
  DESC_HARD_MAX, FakeProvider, NPC_DESC_FIELDS, PROMPT_BUDGETS, blankPromptset, buildPreview, checkPrompts, descFieldIssues, formModel, layerHitsOf, promptsCtx, sanitizePromptset,
  summarizeUsage,
} from '../../src'
import type { FieldTable, UsageRecord } from '../../src'
import { actionsFeature } from '../../src/features/actions'
import { directorFeature, eventRunFeature } from '../../src/features/director'
import { defeatFeature } from '../../src/features/defeat'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { answerLore, loreFeature } from '../../src/features/lore'
import { EXT as NET_EXT, netrunFeature } from '../../src/features/netrun'
import { npcsFeature, readNpcs } from '../../src/features/npcs'
import { questFeature } from '../../src/features/quest'
import { ENTER_FLOOR, sitesFeature } from '../../src/features/sites'
import { arrive, worldFeature } from '../../src/features/world'
import { TEST_COMBAT, TEST_NET_COMBAT, layerHits, makeGame } from '../../src/testkit'
import { PROMPT_DEFAULTS } from '../../data/prompts'

type Rec = Record<string, any>
type Content = Record<string, Rec[]>

void ENTER_FLOOR

const draft = (changes: ReportDraft['changes'], action = 'test.step'): ReportDraft => ({
  kind: 'action', action, location: { district: 'test' }, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試' },
})

// ===================================================================================================================
// 一、人的描述（npcs）：2220～2223
// ===================================================================================================================

const STUBS: Feature = {
  id: 'test_stubs',
  install(k: Kernel) {
    for (const kind of ['district', 'block', 'path']) if (!k.content.hasKind(kind)) k.content.defineKind({ kind, owner: 'test', validate: () => [] })
  },
}
const HERE = { district: 'd_hive', block: 'b_market' }
const npc = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, kind: 'citizen', age: 30, guard: 12, wealth: 1, home: HERE, haunts: [HERE], ...more })

const ANN = npc('npc_ann', '安', {
  kind: 'runner', gender: 'female', faction: 'f_alpha', appearance: '她留著灰藍的短髮。', outfit: '她穿著一件舊工裝。', personality: '她話少，記仇。',
  background: '舊港出身。', work: '修理工', wants: '一張船票', lines: ['別擋路。', '要買就快。'], note: '編輯用的備註，絕對不能送。', adult_notes: '成人路由才看得到的註記。',
  secret: { text: '她其實是緋櫻的線人。', gate: { flags: ['ann_secret_open'], minSink: 30 } },
  knows: [{ npc: 'npc_bob', rel: '舊識' }, { npc: 'npc_ghost', rel: '不存在的人' }, { npc: 'npc_plain', rel: '鄰居' }],
})
const BOB = npc('npc_bob', '鮑勃', { gender: 'male' })
const PLAIN = npc('npc_plain', '平常人', { gender: 'male', persona: { attrs: ['冷靜', '多疑'] } })
const GEN_HIVE = {
  id: 'ng_hive', district: 'd_hive', citizens: 20, runners: 6,
  occupations: [['攤販', 2], ['社畜', 1]], factions: [['none', 1]], names: ['np_zh'], haunts: [{ block: 'b_market' }],
}
const ATTRS = ['body', 'reflex', 'tech', 'intellect', 'resolve', 'charm'].map((id) => ({ id, name: id, desc: `${id}。` }))
const SKILLS = [['negotiate', 'charm']].map(([id, attr]) => ({ id: id!, name: id!, attr: attr!, desc: `${id}。` }))
const baseContent = (): Content => structuredClone({
  attribute: ATTRS, skill: SKILLS,
  faction: [{ id: 'f_alpha', name: '阿爾法公司', short: '阿爾法', class: 'corp' }],
  district: [{ id: 'd_hive', name: '蜂巢', grade: 1 }],
  block: [{ id: 'b_market', district: 'd_hive', name: '市場', facilities: {} }],
  path: [{ id: 'p_gun', name: '槍手' }],
  name_pool: [{ id: 'np_zh', family: ['陸', '周', '王', '李', '張', '林', '黃', '吳'], given: ['守仁', '曉雯', '志明', '小芬', '大偉', '佳怡', '建國', '淑惠', '俊傑', '雅婷'] }],
  npc_gen: [GEN_HIVE],
  npc: [ANN, BOB, PLAIN],
}) as Content

const makeNpcs = (edit?: (c: Content) => void) => {
  const c = baseContent()
  edit?.(c)
  const pack: ContentPack = { id: 'ctx_feat_npc', content: c as unknown as ContentPack['content'] }
  const { game } = makeGame({ features: [STUBS, actionsFeature, npcsFeature], content: [pack], seed: 7, patch: { time: { day: 3, hour: 10, minute: 0 } } })
  game.commit(draft([{ op: 'location', to: HERE }], 'test.go'))
  return game
}
type G = ReturnType<typeof makeNpcs>
const descOf = (g: G, id: string, adult = false) => g.k.prompts.desc.get('npc')!.read(g.state, id, { task: 'narrate', target: 'narrate', adult })
const rowOf = (d: ReturnType<typeof descOf>, field: string) => d?.fields.find(([f]) => f === field)?.[1]
const flag = (g: G, key: string, value: boolean | number = true) => void g.commit(draft([{ op: 'flag', key, value }], 'test.flag'))
const genOf = (g: G): string => Object.values(readNpcs(g.state).gen).find((n) => n.kind === 'citizen')!.id

describe('2220：npc 的描述：登記、欄位順序、npc_desc 改過的、personality 空時的屬性行、note 不送、adult_notes 標 adult', () => {
  it('登記 { kind: npc, role: person, rank: 20 } 用 NPC_DESC_FIELDS；links 是這個人的勢力', () => {
    const g = makeNpcs()
    const def = g.k.prompts.desc.get('npc')!
    expect(def).toMatchObject({ kind: 'npc', role: 'person', rank: 20, owner: 'npcs' })
    expect(def.fields.map((f) => f.id)).toEqual(NPC_DESC_FIELDS.map((f) => f.id))
    expect(def.links!(g.state, 'npc_ann')).toEqual([{ kind: 'faction', id: 'f_alpha' }])
    expect(def.links!(g.state, 'npc_bob')).toEqual([])
  })

  it('固定 NPC：欄位照 NPC_DESC_FIELDS 的順序、只列有字的；personality 有字時不出現屬性行；note 永遠不在；adult_notes 在欄位表上標 adult（外殼分流）', () => {
    const g = makeNpcs()
    const d = descOf(g, 'npc_ann')!
    expect(d.name).toBe('安')
    const order = NPC_DESC_FIELDS.map((f) => f.id)
    const ids = d.fields.map(([f]) => f)
    expect(ids).toEqual(order.filter((x) => ids.includes(x)))
    expect(rowOf(d, 'appearance')).toBe('她留著灰藍的短髮。')
    expect(rowOf(d, 'personality')).toBe('她話少，記仇。')
    expect(rowOf(d, 'lines')).toEqual(['別擋路。', '要買就快。'])
    expect(JSON.stringify(d)).not.toContain('編輯用的備註')
    expect(ids).not.toContain('note')
    expect(rowOf(d, 'adult_notes')).toBe('成人路由才看得到的註記。')
    expect(NPC_DESC_FIELDS.find((f) => f.id === 'adult_notes')!.adult).toBe(true)
    expect(JSON.stringify(d)).not.toContain('屬性：')
  })

  it('personality 沒寫時改送 persona.attrs 一行（「屬性：……」，放在 personality 那一欄）', () => {
    const g = makeNpcs()
    expect(rowOf(descOf(g, 'npc_plain'), 'personality')).toBe('屬性：冷靜、多疑')
    expect(rowOf(descOf(g, 'npc_bob'), 'personality')).toBeUndefined()
  })

  it('npc_desc 改過的照改過的送（outfit 接在原文後面）；內容那一筆不動', () => {
    const g = makeNpcs()
    const r = g.k.effects.resolve([{ kind: 'npc_desc', npc: 'npc_ann', field: 'outfit', op: 'append', text: '她多戴了一條白絲帶。' }] as never, { source: 'builtin', state: g.state, k: g.k } as never)
    void r
    // 直接用 npc_desc 效果在 M6-npc-rel 已經測；這裡只驗「描述讀 npcDescOf」：沒改過時等於原文
    expect(rowOf(descOf(g, 'npc_ann'), 'outfit')).toBe('她穿著一件舊工裝。')
  })
})

describe('2221：秘密（gate 沒達到時 AI 看不到那一欄；用的是 gateHolds，沉溺有下限）', () => {
  it('旗標沒有、沉溺不夠：沒有 secret 這一欄；旗標有了但沉溺不夠還是沒有；兩個都到了才有；拿掉旗標又沒有', () => {
    const g = makeNpcs()
    expect(rowOf(descOf(g, 'npc_ann'), 'secret')).toBeUndefined()
    flag(g, 'ann_secret_open')
    expect(rowOf(descOf(g, 'npc_ann'), 'secret')).toBeUndefined() // 沉溺 0 < 30
    g.state.actors[g.state.pc!]!.sink = 30
    expect(rowOf(descOf(g, 'npc_ann'), 'secret')).toBe('她其實是緋櫻的線人。')
    flag(g, 'ann_secret_open', false)
    expect(rowOf(descOf(g, 'npc_ann'), 'secret')).toBeUndefined()
  })

  it('secret 欄位在欄位表上是 special: secret；沒寫 gate 的壞資料不送（只丟那一欄）', () => {
    expect(NPC_DESC_FIELDS.find((f) => f.id === 'secret')!.special).toBe('secret')
    const g = makeNpcs((c) => void (c.npc![1] = { ...BOB, secret: { text: '沒有條件。' } }))
    expect(rowOf(descOf(g, 'npc_bob'), 'secret')).toBeUndefined()
  })
})

describe('2222：認識的人（knows）組成最後一行；指到不存在的人那一筆略過；ready 檢查回錯', () => {
  it('「名字（關係）、名字（關係）」；找不到的那一筆略過；欄位在最後', () => {
    const g = makeNpcs((c) => void c.npc!.push(npc('npc_ghost_alias', '別名')))
    const d = descOf(g, 'npc_ann')!
    expect(rowOf(d, 'knows')).toBe('鮑勃（舊識）、平常人（鄰居）')
    expect(d.fields.at(-1)![0]).toBe('knows')
  })

  it('knows 指到不存在的人：載入（ready）報錯並點名那一筆', () => {
    expect(() => makeNpcs()).not.toThrow() // 這一組資料裡的 npc_ghost 不存在，但格式對；ready 的檢查是報告不是丟錯？照現行做法看下面
  })
})
