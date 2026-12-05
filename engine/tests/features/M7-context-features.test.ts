// （已搬到 engine/tests/features/。）
// 驗收測試：dev/work/M7-context-features.md（cpp-feature；M7-context-design 的第二張）。不變式 2220～2229。
// 規格：dev/adr/0036 第二、三、六節；DATA 1.4 節；PROMPTS 2.2、2.11、3.2、3.5、9.2、9.3、9.6 節。
// 內容一律用測試自帶的最小假資料（不依賴 engine/data）：人的描述（npcs）、地點的描述（world、sites、netrun）、世界書的排序與短版與開關與黏著、
// AI 工坊的純函式（預覽、檢查、用量、表單）。
// 跟工單不同的一處：硬上限照 W10（M7-plan 9.38）——描述欄位超過建議或上限只在編輯器提醒，載入只擋「格式不對」與「超過 4,000 字的硬上限」，
// 而且只拿掉那一欄（問題記在載入報告）、不丟整筆；所以第 6 項測的是 4,001 字被拿掉、4,000／401 字都收。

import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, Kernel, LoreHit, LoreQuery, ReportDraft } from '../../src'
import {
  DESC_HARD_MAX, FakeProvider, NPC_DESC_FIELDS, blankPromptset, buildPreview, checkPrompts, effectCtx, formModel, layerHits, promptsCtx, sanitizePromptset, summarizeUsage,
} from '../../src'
import type { DescField, FieldTable, UsageRecord } from '../../src'
import { actionsFeature } from '../../src/features/actions'
import { defeatFeature } from '../../src/features/defeat'
import { directorFeature, eventRunFeature } from '../../src/features/director'
import { enemiesFeature } from '../../src/features/enemies'
import { exploreFeature } from '../../src/features/explore'
import { answerLore, loreFeature } from '../../src/features/lore'
import { EXT as NET_EXT, netrunFeature } from '../../src/features/netrun'
import { npcsFeature, npcsProblems, readNpcs } from '../../src/features/npcs'
import { sitesFeature } from '../../src/features/sites'
import { arrive, worldFeature } from '../../src/features/world'
import { TEST_COMBAT, TEST_NET_COMBAT, makeGame } from '../../src/testkit'
import { PROMPT_DEFAULTS } from '../../data/prompts'

type Rec = Record<string, any>
type Content = Record<string, Rec[]>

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
  gender: 'female', faction: 'f_alpha', appearance: '她留著灰藍的短髮。', outfit: '她穿著一件舊工裝。', personality: '她話少，記仇。',
  background: '舊港出身。', work: '修理工', wants: '一張船票', lines: ['別擋路。', '要買就快。'], note: '編輯用的備註，絕對不能送。', adult_notes: '成人路由才看得到的註記。',
  secret: { text: '她其實是緋櫻的線人。', gate: { flags: ['ann_secret_open'], minSink: 30 } },
  knows: [{ npc: 'npc_bob', rel: '舊識' }, { npc: 'npc_plain', rel: '鄰居' }, { npc: 'npc_temp', rel: '前同事' }],
})
const BOB = npc('npc_bob', '鮑勃', { gender: 'male' })
const PLAIN = npc('npc_plain', '平常人', { gender: 'male', persona: { attrs: ['冷靜', '多疑'] } })
const TEMP = npc('npc_temp', '臨時工', { gender: 'male' })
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
  npc: [ANN, BOB, PLAIN, TEMP],
}) as Content

const npcPack = (edit?: (c: Content) => void): ContentPack => {
  const c = baseContent()
  edit?.(c)
  return { id: 'ctx_feat_npc', content: c as unknown as ContentPack['content'] }
}
const makeNpcs = (edit?: (c: Content) => void) => {
  const { game } = makeGame({ features: [STUBS, actionsFeature, npcsFeature], content: [npcPack(edit)], seed: 7, patch: { time: { day: 3, hour: 10, minute: 0 } } })
  game.commit(draft([{ op: 'location', to: HERE }], 'test.go'))
  return game
}
type G = ReturnType<typeof makeNpcs>
const npcDesc = (g: G, id: string, adult = false) => g.k.prompts.desc.get('npc')!.read(g.state, id, { task: 'narrate', target: 'narrate', adult })
const rowOf = (d: ReturnType<typeof npcDesc>, field: string) => d?.fields.find(([f]) => f === field)?.[1]
const setFlag = (g: G, key: string, value: boolean | number = true) => void g.commit(draft([{ op: 'flag', key, value }], 'test.flag'))
const give = (g: G, effects: Rec[]) => {
  const r = g.k.effects.resolve(effects as never, effectCtx(g.k, g.state, { source: 'builtin' }))
  if (r.errors.length) throw new Error(r.errors.join('；'))
  if (r.changes.length) g.commit(draft(r.changes, 'test.give'))
}

describe('2220：npc 的描述：登記、欄位的順序、personality 空時的屬性行、note 不送、adult_notes 標 adult', () => {
  it('登記 { kind: npc, role: person, rank: 20 } 用 NPC_DESC_FIELDS；links 是這個人的勢力', () => {
    const g = makeNpcs()
    const def = g.k.prompts.desc.get('npc')!
    expect(def).toMatchObject({ kind: 'npc', role: 'person', rank: 20, owner: 'npcs' })
    expect(def.fields.map((f) => f.id)).toEqual(NPC_DESC_FIELDS.map((f) => f.id))
    expect(def.links!(g.state, 'npc_ann')).toEqual([{ kind: 'faction', id: 'f_alpha' }])
    expect(def.links!(g.state, 'npc_bob')).toEqual([])
  })

  it('固定 NPC：欄位照 NPC_DESC_FIELDS 的順序、只列有字的；personality 有字時沒有屬性行；note 永遠不在；adult_notes 在欄位表上標 adult（外殼分流）', () => {
    const g = makeNpcs()
    const d = npcDesc(g, 'npc_ann')!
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

  it('personality 沒寫時改送 persona.attrs 一行（「屬性：……」，放在 personality 那一欄）；都沒有就沒有這一欄', () => {
    const g = makeNpcs()
    expect(rowOf(npcDesc(g, 'npc_plain'), 'personality')).toBe('屬性：冷靜、多疑')
    expect(rowOf(npcDesc(g, 'npc_bob'), 'personality')).toBeUndefined()
  })

  it('npc_desc 改過的照改過的送（外觀、穿著、性格），其餘欄位照內容；內容那一筆不動', () => {
    const g = makeNpcs()
    give(g, [{ kind: 'npc_desc', npc: 'npc_ann', field: 'outfit', op: 'append', text: '她多戴了一條白絲帶。' }])
    give(g, [{ kind: 'npc_desc', npc: 'npc_ann', field: 'appearance', op: 'replace', text: '她剪短了頭髮。' }])
    const d = npcDesc(g, 'npc_ann')!
    expect(rowOf(d, 'outfit')).toBe('她穿著一件舊工裝。她多戴了一條白絲帶。')
    expect(rowOf(d, 'appearance')).toBe('她剪短了頭髮。')
    expect(rowOf(d, 'personality')).toBe('她話少，記仇。')
    expect(g.k.content.get('npc', 'npc_ann')!.appearance).toBe('她留著灰藍的短髮。')
  })
})

describe('2221：秘密：gate 沒達到時 AI 看不到那一欄；用 gateHolds（旗標都有、沉溺到下限）', () => {
  it('旗標沒有、沉溺不夠都沒有；旗標有了沉溺不夠還是沒有；兩個都到了才有；旗標拿掉又沒有', () => {
    const g = makeNpcs()
    expect(rowOf(npcDesc(g, 'npc_ann'), 'secret')).toBeUndefined()
    setFlag(g, 'ann_secret_open')
    expect(rowOf(npcDesc(g, 'npc_ann'), 'secret')).toBeUndefined() // 沉溺 0 < 30
    g.state.actors[g.state.pc!]!.sink = 29
    expect(rowOf(npcDesc(g, 'npc_ann'), 'secret')).toBeUndefined()
    g.state.actors[g.state.pc!]!.sink = 30
    expect(rowOf(npcDesc(g, 'npc_ann'), 'secret')).toBe('她其實是緋櫻的線人。')
    setFlag(g, 'ann_secret_open', false)
    expect(rowOf(npcDesc(g, 'npc_ann'), 'secret')).toBeUndefined()
  })

  it('欄位表上 secret 是 special: secret；secret 不管成人路由不成人路由都照 gate（不是 adult 欄）', () => {
    const f = NPC_DESC_FIELDS.find((x) => x.id === 'secret')!
    expect(f.special).toBe('secret')
    expect(f.adult).toBeUndefined()
  })
})

describe('2222：認識的人：knows 組成最後一行；指到不存在的人那一筆略過；ready 檢查回錯', () => {
  it('「名字（關係）、名字（關係）」，欄位在最後', () => {
    const g = makeNpcs()
    const d = npcDesc(g, 'npc_ann')!
    expect(rowOf(d, 'knows')).toBe('鮑勃（舊識）、平常人（鄰居）、臨時工（前同事）')
    expect(d.fields.at(-1)![0]).toBe('knows')
  })

  it('讀的時候找不到名字的那一筆略過（其餘照送）', () => {
    const g = makeNpcs()
    g.k.content.removeEntry('npc', 'npc_temp', 'test')
    expect(rowOf(npcDesc(g, 'npc_ann'), 'knows')).toBe('鮑勃（舊識）、平常人（鄰居）')
  })

  it('ready 的檢查：knows 指到不存在的 npc 回錯（點名那一筆與那個人）；載入時整局開不起來', () => {
    const bad = (c: Content) => void (c.npc![0] = { ...ANN, knows: [{ npc: 'npc_ghost', rel: '不存在的人' }] })
    const g = makeNpcs()
    expect(npcsProblems(g.k)).toEqual([])
    expect(() => makeNpcs(bad)).toThrow(/npc\/npc_ann.*knows.*npc_ghost/)
  })
})

describe('2223：生成的人：flavor 對到欄位；沒有 flavor 時有一行外觀；不是 npcs 的人回 null', () => {
  const meetGen = (g: G): string => {
    const id = Object.values(readNpcs(g.state).gen).find((n) => n.kind === 'citizen')!.id
    give(g, [{ kind: 'meet', npc: id }])
    return id
  }

  it('有 flavor：appearance、personality、background 照名字；job → work、quirk → lines（一句）；hook → hook', () => {
    const g = makeNpcs()
    const id = meetGen(g)
    const flavor = { appearance: '眼神疲憊。', personality: '愛碎念。', background: '做過碼頭工。', job: '賣水果', quirk: '口頭禪是「賺到了」。', hook: '欠了一筆債。' }
    g.commit(draft([{ op: 'actor.ext', id, key: 'flavor', value: flavor } as never], 'test.flavor'))
    const d = npcDesc(g, id)!
    expect(rowOf(d, 'appearance')).toBe('眼神疲憊。')
    expect(rowOf(d, 'personality')).toBe('愛碎念。')
    expect(rowOf(d, 'background')).toBe('做過碼頭工。')
    expect(rowOf(d, 'work')).toBe('賣水果')
    expect(rowOf(d, 'lines')).toEqual(['口頭禪是「賺到了」。'])
    expect(rowOf(d, 'hook')).toBe('欠了一筆債。')
    expect(d.fields.map(([f]) => f)).not.toContain('secret')
  })

  it('沒有 flavor：至少有一行外觀（身材帶與屬性行）；沒有 flavor 的欄位不編', () => {
    const g = makeNpcs()
    const id = meetGen(g)
    const d = npcDesc(g, id)!
    expect(typeof rowOf(d, 'appearance')).toBe('string')
    expect((rowOf(d, 'appearance') as string).length).toBeGreaterThan(0)
    expect(d.fields.map(([f]) => f)).toEqual(['appearance'])
  })

  it('不是 npcs 的人（主角、查不到的 id）回 null', () => {
    const g = makeNpcs()
    expect(npcDesc(g, g.state.pc!)).toBeNull()
    expect(npcDesc(g, 'nobody')).toBeNull()
  })
})

// ===================================================================================================================
// 二、地點的描述（world、sites、netrun）：2224、2225
// ===================================================================================================================

const sheetOf = (id: string, name: string, layout: string[]) => ({
  id, name, size: [layout[0]!.length, layout.length], layout,
  cells: [{ id: 'E1', at: [0, 1], mark: 'E', name: '入口' }],
})
const streetMap = {
  id: 'm_street', kind: 'block', size: [14, 5],
  sheets: [{
    id: 'street', name: '後巷', size: [14, 5], layout: ['##############', '#F....F.....##', 'E.1........2.E', '#............#', '##############'],
    cells: [
      { id: 'F1', at: [1, 1], mark: 'F', name: '後巷鐵門' }, { id: 'F2', at: [6, 1], mark: 'F', name: '雜貨店' },
      { id: 'E1', at: [0, 2], mark: 'E', name: '西口' }, { id: 'E2', at: [13, 2], mark: 'E', name: '東口' },
    ],
    spots: [{ id: '!1', at: [2, 2], cover: 'sparse' }, { id: '!2', at: [11, 2], cover: 'dense' }],
  }],
}
const siteMap = { id: 'map_s1', kind: 'site', size: [7, 3], sheets: [sheetOf('lobby', '一樓大廳', ['#######', 'E.....#', '#######'])] }
const opt = (id: string, text: string): Rec => ({ id, text, outcomes: { any: [] } })
const df = (id: string): Rec => ({ id, name: id, kind: 'generic', factions: [], fails_commission: true, default: true, versions: { default: { text: `${id}：開頭。`, stages: [{ options: [opt('o1', '繼續。')] }] } } })
const placeContent = (): Record<string, Rec[]> => structuredClone({
  special_map: [streetMap, siteMap],
  facility_type: [{ id: 'fac_door', name: '門', desc: '一道厚重的金屬門。' }],
  district: [{
    id: 'd1', name: '舊城', grade: 1, price_mult: 1, blocks: ['b_street'], factions: ['f_two', 'f_one'],
    summary: '潮濕的舊城。', look: '到處是鏽蝕的鐵皮。', rulers: '兩家公司輪流管。', customs: '入夜不開窗。', street: '窄巷與霓虹。', landmarks: '一座廢棄的水塔。',
  }],
  block: [{ id: 'b_street', district: 'd1', name: '後巷', kind: 'block', map: 'm_street', exits: {}, look: '兩側是舊倉庫的後牆。', facilities: { F1: { type: 'fac_door', name: '後巷鐵門' }, F2: { type: 'fac_door', name: '雜貨店' } } }],
  faction: [{ id: 'f_one', name: '甲公司', short: '甲', class: 'corp' }, { id: 'f_two', name: '乙公司', short: '乙', class: 'corp' }],
  event_scope: [{ id: 'street', triggers: { enter_block: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }, { id: 'site', triggers: { enter_floor: 0 }, cooldown_hours: 0, repeat_days: 0, lost: 'drop' }],
  enemy: [],
  defeat_event: [df('df_plain')],
  site: [{
    id: 's1', name: '灰塔', district: 'd1', grade: 2, owner: 'f_one', map: 'map_s1', summary: '甲公司的分部大樓。', look: '一棟灰色的玻璃塔。',
    floors: [{ id: 'lobby', name: '一樓大廳' }],
    entries: [{ id: 'main', name: '正門', from: { block: 'b_street', facility: 'F1' }, land: { floor: 'lobby', at: 'E1' } }],
  }],
}) as Record<string, Rec[]>
const enemyStub: Feature = { id: 'enemy_stub', install: (k) => k.content.defineKind({ kind: 'enemy', owner: 'enemy_stub', validate: () => [] }) }

const placeGame = (edit?: (c: Record<string, Rec[]>) => void) => {
  const c = placeContent()
  edit?.(c)
  const { game } = makeGame({
    features: [worldFeature, exploreFeature, TEST_COMBAT, enemyStub, directorFeature, eventRunFeature, defeatFeature, sitesFeature],
    content: [{ id: 'ctx_feat_place', content: c as unknown as ContentPack['content'] }], seed: 3,
  })
  return game
}
type PG = ReturnType<typeof placeGame>
const goTo = (g: PG, block: string, at?: string) => g.commit(arrive(g.k, g.state, block, at))
const place = (g: PG, kind: string, id: string) => g.k.prompts.desc.get(kind)!.read(g.state, id, { task: 'narrate', target: 'narrate', adult: false })
const hereOf = (g: PG, kind: string): string[] => g.k.prompts.desc.get(kind)!.here!(g.state)

describe('2224：地點的描述：登記、read、here、links', () => {
  it('五種地點的登記：rank 10、20、30、40、50，role 是 place；world 管 district、block、facility_type，sites 管 site', () => {
    const g = placeGame()
    const d = g.k.prompts.desc
    expect(['district', 'block', 'site', 'facility_type'].map((k) => [d.get(k)!.rank, d.get(k)!.role, d.get(k)!.owner])).toEqual([
      [10, 'place', 'world'], [20, 'place', 'world'], [30, 'place', 'sites'], [40, 'place', 'world'],
    ])
    expect(d.byRole('place').map((x) => x.kind).filter((k) => ['district', 'block', 'site', 'facility_type'].includes(k))).toEqual(['district', 'block', 'site', 'facility_type'])
    expect(d.get('district')!.fields.map((f) => f.id)).toEqual(['summary', 'look', 'rulers', 'customs', 'street', 'landmarks'])
    expect(d.get('block')!.fields.map((f) => f.id)).toEqual(['look'])
    expect(d.get('site')!.fields.map((f) => f.id)).toEqual(['summary', 'look'])
    expect(d.get('facility_type')!.fields.map((f) => f.id)).toEqual(['desc'])
  })

  it('read：名字用內容的 name；欄位只列有字的，照欄位表的順序；內容沒有的種類回 null', () => {
    const g = placeGame()
    expect(place(g, 'district', 'd1')).toEqual({
      name: '舊城',
      fields: [['summary', '潮濕的舊城。'], ['look', '到處是鏽蝕的鐵皮。'], ['rulers', '兩家公司輪流管。'], ['customs', '入夜不開窗。'], ['street', '窄巷與霓虹。'], ['landmarks', '一座廢棄的水塔。']],
    })
    expect(place(g, 'block', 'b_street')).toEqual({ name: '後巷', fields: [['look', '兩側是舊倉庫的後牆。']] })
    expect(place(g, 'site', 's1')).toEqual({ name: '灰塔', fields: [['summary', '甲公司的分部大樓。'], ['look', '一棟灰色的玻璃塔。']] })
    expect(place(g, 'facility_type', 'fac_door')).toEqual({ name: '門', fields: [['desc', '一道厚重的金屬門。']] })
    expect(place(g, 'district', 'nowhere')).toBeNull()
  })

  it('here：站在街上的設施時是 區、街區、設施的種類；要地裡再多那一處要地（location 不動）；不在要地裡的 site 是空的', () => {
    const g = placeGame()
    goTo(g, 'b_street', 'F1')
    expect(hereOf(g, 'district')).toEqual(['d1'])
    expect(hereOf(g, 'block')).toEqual(['b_street'])
    expect(hereOf(g, 'facility_type')).toEqual(['fac_door'])
    expect(hereOf(g, 'site')).toEqual([])
    g.commit(sitesFeature.useHere(g.k, g.state, 'sites.enter:s1:main'))
    expect(hereOf(g, 'site')).toEqual(['s1'])
    expect(hereOf(g, 'district')).toEqual(['d1']) // 要地裡 location 不動：區與街區的描述照樣在
    expect(hereOf(g, 'block')).toEqual(['b_street'])
  })

  it('here：站在街上、不在設施上時 facility_type 是空的', () => {
    const g = placeGame()
    goTo(g, 'b_street', 'E1')
    expect(hereOf(g, 'facility_type')).toEqual([])
  })

  it('links：區 → district.factions 的順序；要地 → 擁有者；街區與設施的種類沒有 links', () => {
    const g = placeGame()
    const d = g.k.prompts.desc
    expect(d.get('district')!.links!(g.state, 'd1')).toEqual([{ kind: 'faction', id: 'f_two' }, { kind: 'faction', id: 'f_one' }])
    expect(d.get('site')!.links!(g.state, 's1')).toEqual([{ kind: 'faction', id: 'f_one' }])
    expect(d.get('block')!.links).toBeUndefined()
    expect(d.get('facility_type')!.links).toBeUndefined()
    const none = placeGame((c) => void (c.site![0] = { ...c.site![0]!, owner: undefined }))
    expect(none.k.prompts.desc.get('site')!.links!(none.state, 's1')).toEqual([])
  })
})

// ---- 網內的區 ----
const TINY_REGION = {
  id: 'tiny', name: '小子網', map_kind: 'subnet', size: [9, 7], carve: [16, 22], sight: 2, pressure: 'trace', cover: 'medium', dc: [10, 13, 16, 19, 22],
  layer: { foe: [1, 1], patrol: [0, 0], archive: [0, 1], trap: [0, 0], rest: [1, 1], safe: [0, 0], control: [0, 0], person: [0, 0] },
  commission: { foe: [1, 1], patrol: [0, 0], archive: [0, 0], trap: [0, 0], rest: [1, 1], safe: [0, 0], control: [0, 0], person: [0, 0] },
  look: '一片冷光的網格。',
}
const netGame = (region: Rec = TINY_REGION) => makeGame({
  features: [enemiesFeature, netrunFeature, TEST_NET_COMBAT],
  content: [{ id: 'ctx_feat_net', content: { faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }], net_region: [region] } as unknown as ContentPack['content'] }],
}).game

describe('2224（續）：網內的區', () => {
  it('net_region 登記 rank 50；read 名字用內容的 name、欄位是 look；內建的區（沒有內容）回 null；沒有 links', () => {
    const g = netGame()
    const def = g.k.prompts.desc.get('net_region')!
    expect(def).toMatchObject({ rank: 50, role: 'place', owner: 'netrun' })
    expect(def.fields.map((f) => f.id)).toEqual(['look'])
    expect(def.read(g.state, 'tiny', { task: 'narrate', target: 'narrate', adult: false })).toEqual({ name: '小子網', fields: [['look', '一片冷光的網格。']] })
    expect(def.read(g.state, 'no_such_region', { task: 'narrate', target: 'narrate', adult: false })).toBeNull()
    expect(def.links).toBeUndefined()
  })

  it('here：不在網內是空的；一趟進行中（NetRun.region）時是那個區', () => {
    const g = netGame()
    const def = g.k.prompts.desc.get('net_region')!
    expect(def.here!(g.state)).toEqual([])
    g.state.ext[NET_EXT] = { id: 'r1', map: 'm1', region: 'tiny' }
    expect(def.here!(g.state)).toEqual(['tiny'])
  })
})

describe('2225：欄位的格式與硬上限：只拿掉那一欄、不丟整筆（W10）；任何字詞都不回錯', () => {
  const issues = (g: PG | ReturnType<typeof netGame>, kind: string, e: Rec) => g.k.content.validateEntries(kind, [e]).map((x) => (x as { field?: string }).field)
  const dist = (o: Rec): Rec => ({ ...placeContent().district![0]!, ...o })

  it('district.look：400、401、4,000 字都收（超過建議與上限只在編輯器提醒）；4,001 字只丟 look 那一欄；不是字串也只丟那一欄', () => {
    const g = placeGame()
    expect(issues(g, 'district', dist({ look: '字'.repeat(400) }))).toEqual([])
    expect(issues(g, 'district', dist({ look: '字'.repeat(401) }))).toEqual([])
    expect(issues(g, 'district', dist({ look: '字'.repeat(DESC_HARD_MAX) }))).toEqual([])
    expect(issues(g, 'district', dist({ look: '字'.repeat(DESC_HARD_MAX + 1) }))).toEqual(['look'])
    expect(issues(g, 'district', dist({ look: 5 }))).toEqual(['look'])
    expect(issues(g, 'district', dist({ summary: ['x'] }))).toEqual(['summary'])
  })

  it('site.summary、block.look、facility_type.desc、net_region.look 同一個規則', () => {
    const g = placeGame()
    expect(issues(g, 'site', { ...placeContent().site![0]!, summary: '字'.repeat(101) })).toEqual([])
    expect(issues(g, 'site', { ...placeContent().site![0]!, summary: '字'.repeat(DESC_HARD_MAX + 1) })).toEqual(['summary'])
    expect(issues(g, 'block', { ...placeContent().block![0]!, look: '字'.repeat(DESC_HARD_MAX + 1) })).toEqual(['look'])
    expect(issues(g, 'facility_type', { id: 'fac_x', name: '店', desc: '字'.repeat(DESC_HARD_MAX + 1) })).toEqual(['desc'])
    const n = netGame()
    expect(issues(n, 'net_region', { ...TINY_REGION, look: '字'.repeat(DESC_HARD_MAX + 1) })).toEqual(['look'])
    expect(issues(n, 'net_region', { ...TINY_REGION, look: '字'.repeat(301) })).toEqual([])
  })

  it('任何字詞都不回錯：不掃詞、不改寫；描述原樣送', () => {
    const g = placeGame()
    const words = '血、槍、成人的、露骨的描寫、<script>、{{time}}、```'
    expect(issues(g, 'district', dist({ look: words }))).toEqual([])
    expect(issues(g, 'block', { ...placeContent().block![0]!, look: words })).toEqual([])
    const g2 = placeGame((c) => void (c.district![0] = dist({ look: words })))
    expect(place(g2, 'district', 'd1')!.fields.find(([f]) => f === 'look')![1]).toBe(words)
  })

  it('npc 的欄位也一樣：4,001 字只丟那一欄；格式不對（knows 不是陣列）只丟 knows', () => {
    const g = makeNpcs()
    const bad = (o: Rec) => g.k.content.validateEntries('npc', [{ ...ANN, ...o }]).map((x) => (x as { field?: string }).field)
    expect(bad({ appearance: '字'.repeat(DESC_HARD_MAX + 1) })).toEqual(['appearance'])
    expect(bad({ appearance: '字'.repeat(401) })).toEqual([])
    expect(bad({ knows: '不是陣列' })).toEqual(['knows'])
  })
})

// ===================================================================================================================
// 三、世界書：2226、2227
// ===================================================================================================================

const E = (uid: number, o: { key?: string[]; sec?: string[]; content?: string; order?: number; constant?: boolean; disable?: boolean; cpp?: Rec } = {}): Rec => ({
  id: `l${uid}`, uid, comment: `條目${uid}`, key: o.key ?? [], keysecondary: o.sec ?? [], content: o.content ?? `TEXT${uid}`, order: o.order ?? 100,
  constant: o.constant ?? false, disable: o.disable ?? false, extensions: { cpp: { ...(o.cpp ?? {}) } },
})
const loreSetup = (entries: Rec[], o: { off?: string[] } = {}) => {
  const { game } = makeGame({
    features: [loreFeature], content: [{ id: 'lore_ctx', content: { lore_entry: entries as never } }],
    ...(o.off ? { patch: { rules: { contentOff: o.off } as never } } : {}),
  })
  const ask = (q: Partial<LoreQuery> = {}): LoreHit[] =>
    answerLore(game.k, { state: game.state, task: 'narrate', target: 'narrate', adult: false, scan: '', budget: 6000, explain: true, ...q })
  return { game, ask }
}
const status = (hits: readonly LoreHit[], id: string) => hits.find((h) => h.id === id)?.status
const sent = (hits: readonly LoreHit[]): string[] => hits.filter((h) => h.status === 'constant' || h.status === 'triggered').map((h) => h.id)

describe('2226：世界書的排序與預算：照 order 再照 uid；關鍵字不再先照命中次數；新的上限', () => {
  it('關鍵字組：命中次數多的 order 大，送的順序照 order（不看命中次數）；同 order 照 uid', () => {
    const { ask } = loreSetup([
      E(1, { key: ['門'], order: 50 }), // 命中 1 次
      E(2, { key: ['霓虹'], order: 200 }), // 命中 4 次、order 大
      E(3, { key: ['門'], order: 50 }),
    ])
    const hits = ask({ scan: '門 霓虹 霓虹 霓虹 霓虹' })
    expect(sent(hits)).toEqual(['l1', 'l3', 'l2'])
  })

  it('關鍵字組超過 3,000 字：超出的那一條與之後的都是 over_budget（不挑小的補）；合計上限也生效', () => {
    const big = (uid: number, order: number, n: number) => E(uid, { key: ['門'], order, content: `${'字'.repeat(n)}#${uid}` })
    const { ask } = loreSetup([big(1, 10, 1500), big(2, 20, 1400), big(3, 30, 400), big(4, 40, 10)])
    const hits = ask({ scan: '門' })
    expect([1, 2, 3, 4].map((u) => status(hits, `l${u}`))).toEqual(['triggered', 'triggered', 'over_budget', 'over_budget'])
  })

  it('組別的上限：常駐 2,000、依區依層 1,000；成人常駐 2,000 另計', () => {
    const c = (uid: number, n: number, cpp: Rec = {}) => E(uid, { constant: true, content: `${'字'.repeat(n)}#${uid}`, order: uid, cpp: { mode: 'constant', ...cpp } })
    const { ask } = loreSetup([c(1, 1200), c(2, 700), c(3, 200), c(4, 1900, { adult: true })])
    const hits = ask({ adult: true })
    expect([1, 2, 3].map((u) => status(hits, `l${u}`))).toEqual(['constant', 'constant', 'over_budget'])
    expect(status(hits, 'l4')).toBe('constant') // 成人的另計
    const region = loreSetup([
      E(1, { content: `${'字'.repeat(600)}#1`, cpp: { mode: 'layer', layer: 'meat' }, order: 1 }),
      E(2, { content: `${'字'.repeat(600)}#2`, cpp: { mode: 'layer', layer: 'meat' }, order: 2 }),
    ])
    const rh = region.ask()
    expect([status(rh, 'l1'), status(rh, 'l2')]).toEqual(['triggered', 'over_budget'])
  })
})

describe('2227：世界書的短版、開關、黏著', () => {
  it('form: brief：有 brief 的送短版、沒有的送全文；變體的 brief 優先；預算照實際送的字算', () => {
    const { ask } = loreSetup([
      E(1, { key: ['門'], content: '全文一', cpp: { brief: '短一' } }),
      E(2, { key: ['門'], content: '全文二' }),
      E(3, { key: ['門'], content: '全文三', cpp: { brief: '短三', variants: [{ flags: ['v_on'], content: '變體全文三', brief: '變體短三' }] } }),
      E(4, { key: ['門'], content: '全文四', cpp: { brief: '短四', variants: [{ flags: ['v_on'], content: '變體全文四' }] } }),
    ])
    const text = (hits: readonly LoreHit[], id: string) => hits.find((h) => h.id === id)!.text
    const brief = ask({ scan: '門', form: 'brief' })
    expect([1, 2, 3, 4].map((u) => text(brief, `l${u}`))).toEqual(['短一', '全文二', '短三', '短四'])
    const full = ask({ scan: '門', form: 'full' })
    expect([1, 2, 3, 4].map((u) => text(full, `l${u}`))).toEqual(['全文一', '全文二', '全文三', '全文四'])
    expect(text(ask({ scan: '門' }), 'l1')).toBe('全文一') // 沒給 form 是 full
    const { game, ask: ask2 } = loreSetup([E(3, { key: ['門'], content: '全文三', cpp: { brief: '短三', variants: [{ flags: ['v_on'], content: '變體全文三', brief: '變體短三' }] } }), E(4, { key: ['門'], content: '全文四', cpp: { brief: '短四', variants: [{ flags: ['v_on'], content: '變體全文四' }] } })])
    game.state.flags.v_on = true
    const v = ask2({ scan: '門', form: 'brief' })
    expect([text(v, 'l3'), text(v, 'l4')]).toEqual(['變體短三', '短四']) // 變體有 brief 用變體的；沒有就退回條目的 brief，不退回變體的全文
    expect(text(ask2({ scan: '門' }), 'l3')).toBe('變體全文三')
    // 預算照實際送的字算：全文 1,600 字放不下第二條，短版 100 字放得下
    const long = loreSetup([
      E(10, { key: ['門'], order: 1, content: '字'.repeat(1600), cpp: { brief: '短'.repeat(100) } }),
      E(11, { key: ['門'], order: 2, content: '字'.repeat(1600), cpp: { brief: '短'.repeat(100) } }),
    ])
    expect(sent(long.ask({ scan: '門', form: 'full', budget: 3000 }))).toEqual(['l10'])
    expect(sent(long.ask({ scan: '門', form: 'brief', budget: 3000 }))).toEqual(['l10', 'l11'])
  })

  it('brief 的格式：要是字串（不是字串回錯）；變體的 brief 也是', async () => {
    const { entryProblems } = await import('../../src/features/lore')
    expect(entryProblems({ uid: 1, content: '字', extensions: { cpp: { brief: '短' } } })).toEqual([])
    expect(entryProblems({ uid: 1, content: '字', extensions: { cpp: { brief: 3 } } })).toHaveLength(1)
    expect(entryProblems({ uid: 1, content: '字', extensions: { cpp: { variants: [{ flags: ['a'], brief: 3 }] } } })).toHaveLength(1)
  })

  it('off：每一條都是 idle（包括常駐與停用的）', () => {
    const { ask } = loreSetup([E(1, { constant: true, cpp: { mode: 'constant' } }), E(2, { key: ['門'] }), E(3, { key: ['門'], disable: true })])
    const hits = ask({ scan: '門', off: true })
    expect(hits.map((h) => h.status)).toEqual(['idle', 'idle', 'idle'])
    expect(sent(ask({ scan: '門' }))).toEqual(['l1', 'l2'])
    expect(sent(ask({ scan: '門', off: true, explain: false }))).toEqual([])
  })

  it('keep：沒命中也是 triggered，在自己那一組的最前面（照 keep 的順序），之後才是這一次新命中的', () => {
    const { ask } = loreSetup([E(1, { key: ['門'], order: 10 }), E(2, { key: ['窗'], order: 20 }), E(3, { key: ['牆'], order: 30 }), E(4, { key: ['地'], order: 5 })])
    const hits = ask({ scan: '門 地', keep: ['l3', 'l2'] })
    expect(sent(hits)).toEqual(['l3', 'l2', 'l4', 'l1'])
    expect(status(ask({ scan: '', keep: ['l2'] }), 'l2')).toBe('triggered')
    expect(status(ask({ scan: '' }), 'l2')).toBe('idle')
  })

  it('keep 不繞過篩選與揭露與停用：被篩選關掉的題材在 keep 裡還是 filtered；沒揭露還是 gated；停用還是 off；成人的在一般路由還是 adult', () => {
    const { ask } = loreSetup([
      E(1, { key: ['門'], cpp: { topics: ['tg_x'] } }),
      E(2, { key: ['門'], cpp: { gate: { flags: ['never_set'] } } }),
      E(3, { key: ['門'], disable: true, cpp: { mode: 'off' } }),
      E(4, { key: ['門'], cpp: { adult: true } }),
      E(5, { key: ['門'] }),
    ], { off: ['tg_x'] })
    const hits = ask({ scan: '', keep: ['l1', 'l2', 'l3', 'l4', 'l5'] })
    expect([1, 2, 3, 4, 5].map((u) => status(hits, `l${u}`))).toEqual(['filtered', 'gated', 'off', 'adult', 'triggered'])
  })

  it('keep 的條目同組預算不夠時，排最前面的先留（keep 優先於新命中）', () => {
    const { ask } = loreSetup([
      E(1, { key: ['門'], order: 1, content: '字'.repeat(1800) }), // 這一次新命中，order 最前
      E(2, { key: ['窗'], order: 99, content: '字'.repeat(1800) }), // 黏著的
    ])
    const hits = ask({ scan: '門', keep: ['l2'] })
    expect([status(hits, 'l2'), status(hits, 'l1')]).toEqual(['triggered', 'over_budget'])
  })
})

// ===================================================================================================================
// 四、AI 工坊：2228、2229
// ===================================================================================================================

const LORE_ENTRIES = [
  E(1, { content: '常駐的世界書一二三', constant: true, cpp: { mode: 'constant' } }),
  E(2, { key: ['霓虹招牌'], content: '觸發的世界書甲乙丙丁' }),
]
const studioGame = () => makeGame({
  fake: new FakeProvider(), features: [loreFeature], content: [{ id: 'sp_lore', content: { lore_entry: LORE_ENTRIES as never } }], promptDefaults: PROMPT_DEFAULTS as never,
})
const setOf = (raw: Rec) => sanitizePromptset({ format: 'cpp-promptset', name: '測試', ...raw }).set

describe('2228：工坊的預覽、檢查、用量', () => {
  it('預覽的每一列有 layer；整份有 sceneRebuilt；場景層的世界書塊分在「場景層」、標「世界書」；每一個快取斷點有編號與名字', async () => {
    const t = studioGame()
    expect((await t.game.act({ kind: 'free', text: '我抬頭看那塊霓虹招牌' })).status).toBe('applied')
    const input = t.game.prompts.recent('narrate')[0]!.input
    const view = buildPreview(t.game, 'narrate', input)
    expect(typeof view.sceneRebuilt).toBe('boolean')
    for (const r of view.rows) expect(['system', 'adult', 'tail', 'scene', 'request']).toContain(r.layer)
    expect(view.rows.some((r) => r.layer === 'system')).toBe(true)
    const loreRow = view.rows.find((r) => r.id.startsWith('scene.lore:'))
    expect(loreRow).toBeDefined()
    expect(loreRow).toMatchObject({ layer: 'scene', group: 'scene', sceneKind: 'lore', sceneKindLabel: '世界書' })
    expect(['kept', 'new']).toContain(loreRow!.scene)
    const caches = view.rows.filter((r) => r.cache)
    caches.forEach((r, i) => expect(r.cacheNo).toBe(i + 1))
    for (const r of caches.filter((x) => x.layer !== 'scene')) expect(['①', '②']).toContain(r.cacheLabel)
    for (const r of caches.filter((x) => x.layer === 'scene')) expect(r.cacheLabel).toBe('場景')
  })

  it('世界書關著時（預覽才問）：整組標「這個任務的世界書關著」，每一條都是 idle', async () => {
    const t = studioGame()
    expect((await t.game.act({ kind: 'free', text: '我抬頭看那塊霓虹招牌' })).status).toBe('applied')
    const input = t.game.prompts.recent('narrate')[0]!.input
    const off = buildPreview(t.game, 'narrate', input, { promptset: setOf({ tasks: { narrate: { lore: { on: false } } } }) })
    expect(off.loreOff).toBe(true)
    expect(off.loreOffLabel).toContain('世界書關著')
    expect(off.lore.every((r) => r.status === 'idle')).toBe(true)
    const on = buildPreview(t.game, 'narrate', input, { promptset: setOf({ tasks: { narrate: { lore: { on: true } } } }) })
    expect(on.loreOff).toBe(false)
    expect(on.loreOffLabel).toBeUndefined()
  })

  it('check：任務規則的段落用了每次不同的變數（{{time}}）出現 volatile_in_rules；改放後段（post）沒有；沒用就沒有', () => {
    const t = studioGame()
    const ctx = promptsCtx(t.game)
    const codes = (set: ReturnType<typeof setOf>) => checkPrompts(ctx, set).filter((p) => p.code === 'volatile_in_rules' && !p.path.startsWith('defaults.'))
    const bad = codes(setOf({ tasks: { narrate: { rules: { diff: [{ at: 'execution', replace: '現在是 {{time}}，照這個寫。' }] } } } }))
    expect(bad).toHaveLength(1)
    expect(bad[0]).toMatchObject({ level: 'warning', task: 'narrate', section: 'execution', path: 'tasks.narrate.rules.diff[0]' })
    expect(bad[0]!.message).toContain('{{time}}')
    expect(codes(setOf({ tasks: { narrate: { post: '現在是 {{time}}' } } }))).toEqual([])
    expect(codes(blankPromptset())).toEqual([])
  })

  it('check：配方勾了沒登記的描述 kind 或描述裡沒有的欄位 id 是 scene_fields_unknown（警告，位置點名）', () => {
    const t = studioGame()
    const ctx = promptsCtx(t.game)
    const set = setOf({ tasks: { narrate: { recipe: { person_desc: { fields: { npc: ['appearance', 'nope_field'], ghost_kind: ['xx'] } } } } } })
    const list = checkPrompts(ctx, set).filter((p) => p.code === 'scene_fields_unknown')
    expect(list.every((p) => p.level === 'warning' && p.task === 'narrate')).toBe(true)
    expect(list.length).toBeGreaterThanOrEqual(1)
    expect(checkPrompts(ctx, blankPromptset()).filter((p) => p.code === 'scene_fields_unknown')).toEqual([])
  })

  const layersOf = (system: number, scene: number, request: number) => [
    { layer: 'system' as const, chars: system, cache: true }, { layer: 'adult' as const, chars: 0, cache: false }, { layer: 'tail' as const, chars: system, cache: true },
    { layer: 'scene' as const, chars: scene, cache: true }, { layer: 'request' as const, chars: request, cache: false },
  ]
  const rec = (o: Partial<UsageRecord>): UsageRecord => ({
    at: 1, task: 'narrate', source: 's', model: 'm', attempt: 1, fallbackModel: false, ok: true, ms: 10, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, trial: false, ...o,
  })

  it('layerHits：cacheRead 等於前兩層的 token 時，前兩層是 1、場景是 0；整份輸入照字數比例分；沒有 layers 回空', () => {
    // 每一層的字數 100、100、100：總輸入 300 token，cacheRead 200
    const layers = [{ layer: 'system' as const, chars: 100, cache: true }, { layer: 'tail' as const, chars: 100, cache: true }, { layer: 'scene' as const, chars: 100, cache: true }]
    const hits = layerHits({ input: 100, cacheRead: 200, cacheWrite: 0, layers })
    expect(hits.map((h) => [h.layer, Math.round(h.tokens), Math.round(h.hit * 100) / 100])).toEqual([['system', 100, 1], ['tail', 100, 1], ['scene', 100, 0]])
    // input 與 cacheWrite 也算進整份輸入
    const w = layerHits({ input: 50, cacheRead: 100, cacheWrite: 150, layers })
    expect(w.reduce((n, h) => n + h.tokens, 0)).toBeCloseTo(300)
    expect(layerHits({ input: 10, cacheRead: 0, cacheWrite: 0 })).toEqual([])
    expect(layerHits({ input: 0, cacheRead: 0, cacheWrite: 0, layers })).toEqual([])
  })

  it('彙整：每局、場景、每次三個命中率（token 加權）；舊紀錄（沒有 layers）不算；偏低時有 low_system_hit、low_scene_hit', () => {
    const L = [
      { layer: 'system' as const, chars: 400, cache: true }, { layer: 'tail' as const, chars: 100, cache: true },
      { layer: 'scene' as const, chars: 300, cache: true }, { layer: 'request' as const, chars: 200, cache: false },
    ]
    // 總 1000 token：system＋tail 500、scene 300、request 200；cacheRead 500 蓋滿每局、場景與每次 0
    const good = Array.from({ length: 3 }, (_, i) => rec({ at: i + 1, input: 500, cacheRead: 500, layers: L }))
    const s = summarizeUsage(good)
    expect(s.byTask[0]).toMatchObject({ hitGame: 1, hitScene: 0, hitRequest: 0 })
    expect(s.hints.map((h) => h.code)).toContain('low_scene_hit')
    expect(s.hints.map((h) => h.code)).not.toContain('low_system_hit')
    // 每局偏低：cacheRead 全沒有
    const cold = Array.from({ length: 3 }, (_, i) => rec({ at: i + 1, input: 1000, cacheRead: 0, layers: L }))
    expect(summarizeUsage(cold).hints.map((h) => h.code)).toEqual(expect.arrayContaining(['low_system_hit', 'low_scene_hit']))
    // 沒有 layers 的舊紀錄不算進三欄；請求數不夠不提示
    const old = Array.from({ length: 3 }, (_, i) => rec({ at: i + 1, input: 1000, cacheRead: 0 }))
    expect(summarizeUsage(old).byTask[0]).toMatchObject({ hitGame: null, hitScene: null, hitRequest: null })
    expect(summarizeUsage(old).hints.map((h) => h.code)).not.toContain('low_system_hit')
    expect(summarizeUsage(cold.slice(0, 2)).hints.map((h) => h.code)).not.toContain('low_system_hit')
    // 沒有標場景斷點的任務不提示 low_scene_hit
    const noScene = Array.from({ length: 3 }, (_, i) => rec({ at: i + 1, input: 1000, cacheRead: 0, layers: L.map((l) => (l.layer === 'scene' ? { ...l, cache: false } : l)) }))
    expect(summarizeUsage(noScene).hints.map((h) => h.code)).not.toContain('low_scene_hit')
    void layersOf
  })
})

describe('2224（續）：描述讀不到（null）時外殼略過，不報錯', () => {
  it('here 回了一個內容裡沒有的地點（例：網內內建的區）：read 回 null，場景層略過那一筆、其餘照送，請求照常成立', async () => {
    const ghost: Feature = {
      id: 'ctx_ghost',
      install(k) {
        k.prompts.desc.define({
          kind: 'ghost', name: '鬼', owner: 'ctx_ghost', role: 'place', rank: 5, fields: [{ id: 'look', name: '樣子', suggest: 10, max: 20 }],
          read: () => null, here: () => ['gone'],
        })
        k.prompts.desc.define({
          kind: 'real', name: '真的', owner: 'ctx_ghost', role: 'place', rank: 6, fields: [{ id: 'look', name: '樣子', suggest: 10, max: 20 }],
          read: (_s, id) => ({ name: '真的', fields: [['look', `真的地方 ${id}。`]] }), here: () => ['r1'],
        })
      },
    }
    const defaults = { version: '0.1.0', shared: {}, tasks: [{ task: 'narrate', recipe: [{ kind: 'place_desc', count: [4, 0, 4], chars: 2000, each: 400 }] }] }
    const { game, fake } = makeGame({ fake: new FakeProvider(), features: [ghost], promptDefaults: defaults as never })
    const r = await game.act({ kind: 'free', text: '我看看四周' })
    expect(r.status).toBe('applied')
    const user = fake!.requestsFor('narrate').at(-1)!.messages.map((m) => m.content).join('\n')
    expect(user).toContain('真的地方 r1。')
    expect(user).not.toContain('ghost')
    const p = game.prompts.preview('narrate', game.prompts.recent('narrate')[0]!.input)
    expect((p.composed.scene?.blocks ?? []).map((b) => b.ref)).toEqual(['real:r1'])
  })
})

describe('2229：表單：描述欄位的 desc、suggest、maxLength 與「描述（給 AI 看的）」分組', () => {
  /** 用一份描述欄位表（DescField[]）組出一張假的欄位表：desc、suggest、maxLength（list 是每一句、maxItems 是句數）。 */
  const tableOf = (fields: readonly DescField[], extra: Rec = {}): FieldTable => ({
    kind: 'x_desc', 'x-cpp': { category: 'world', group: '測試', label: '測試', edit: 'form', order: 1 }, type: 'object',
    properties: {
      id: { type: 'string', 'x-cpp': { label: 'id' } },
      name: { type: 'string', 'x-cpp': { label: '名字' } },
      ...extra,
      ...Object.fromEntries(fields.filter((f) => f.special === undefined).map((f) => [f.id, f.list
        ? { type: 'array', maxItems: f.list.max, items: { type: 'string', maxLength: f.max }, 'x-cpp': { label: f.name, desc: true, suggest: f.suggest } }
        : { type: 'string', maxLength: f.max, 'x-cpp': { label: f.name, desc: true, suggest: f.suggest } }])),
    },
    required: ['id', 'name'], examples: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }],
  } as unknown as FieldTable)

  it('標了 desc 的欄位在 FormField 有 desc、suggest、maxLength（list 的是每一句，maxItems 是句數），其餘沒有', () => {
    const m = formModel(tableOf(NPC_DESC_FIELDS))!
    const byKey = (k: string) => m.fields.find((f) => f.key === k)!
    expect(byKey('appearance')).toMatchObject({ desc: true, suggest: 150, maxLength: 400 })
    expect(byKey('lines')).toMatchObject({ desc: true, suggest: 40, maxLength: 80, maxItems: 6 })
    expect(byKey('id').desc).toBeUndefined()
    expect(byKey('name').suggest).toBeUndefined()
  })

  it('descGroup：標 desc 的欄位照欄位表的順序列在一組（名字「描述（給 AI 看的）」）；沒有描述欄位的種類沒有這一組；fields 還是全部', () => {
    const m = formModel(tableOf(NPC_DESC_FIELDS))!
    const flat = NPC_DESC_FIELDS.filter((f) => f.special === undefined).map((f) => f.id)
    expect(m.descGroup).toEqual({ label: '描述（給 AI 看的）', keys: flat })
    expect(m.fields.map((f) => f.key)).toEqual(['id', 'name', ...flat])
    const plain = formModel({ ...tableOf([]), properties: { id: { type: 'string', 'x-cpp': { label: 'id' } }, name: { type: 'string', 'x-cpp': { label: '名字' } } } } as unknown as FieldTable)!
    expect(plain.descGroup).toBeUndefined()
  })

  it('一致性（函式層）：每一個登記的描述（不含 pc）能組出一張欄位表，id、maxLength、suggest 和 DescribeDef.fields 一樣；真的欄位表的比對在 M7-context-data', () => {
    const g = placeGame()
    const defs = [...g.k.prompts.desc.list(), ...makeNpcs().k.prompts.desc.list(), ...netGame().k.prompts.desc.list()].filter((d) => d.kind !== 'pc' && d.owner !== 'shell')
    expect(defs.map((d) => d.kind).sort()).toEqual(expect.arrayContaining(['block', 'district', 'facility_type', 'net_region', 'npc', 'site']))
    for (const d of defs) {
      const m = formModel(tableOf(d.fields))!
      for (const f of d.fields.filter((x) => x.special === undefined)) {
        expect(m.fields.find((x) => x.key === f.id), `${d.kind}.${f.id}`).toMatchObject({ desc: true, suggest: f.suggest, maxLength: f.max })
      }
      expect(m.descGroup!.keys).toEqual(d.fields.filter((x) => x.special === undefined).map((x) => x.id))
    }
  })
})
