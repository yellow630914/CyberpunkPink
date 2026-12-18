// 驗收測試：dev/work/0km-plan.md 3.25（飾品與工具的條件被動）、3.27（旗標型被動的接線）、5.1 W14 列；docs/log/DECISIONS.md 2026-12-18。工單 0km-W14。
// 不變式 3949–3956（dev/invariants.md）。
// 一、飾品的曝露度 acc_exposure：腿格的算在下身那一側（長外套扣上、腿看不到時不算），頸與通用格的看得到時加在全身；格式錯誤載入時擋下。
// 二、條件被動：風格條件 style（飾品 +1 風格值，要看得到那個風格）；目標標籤 target:outsider（NPC 旗標 outsider）；親和同一類只取最大的一件。
// 三、有期限的飾品 expires_days：第一次戴上起算（gear.since）、時間到而且戴著才褪掉（報告 gear.expire）、脫下再戴不重算。
// 四、旗標型被動：bench_anywhere（features/craft 換零件：工作台以外 −2、標籤 off_bench；攜帶式工作台不吃 −2）、cyber_strip_anywhere（義體不用工作台拆）。
// 五、撬機械鎖的檢定帶標籤 mech_lock（探索的撬鎖；破門不帶）。
// 六、醫療包的 uses 也管戰鬥外急救的次數（features/medical 的 kitUses）。
// 內容用測試自帶的最小假資料（物品、設計圖、零件、NPC），規則與世界用 CORE_PACK；正式包的資料在 tests/data/0km-W14-data.test.ts。

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { ContentPack, Feature, GameState, SheetDef, SpecialMapEntry } from '../../src'
import { ActionBlocked, ContentError } from '../../src'
import { CORE_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import * as explore from '../../src/features/explore'
import { salvageBlock, salvageDraft, salvagePreview, swapBlock, swapDraft, swapPreview } from '../../src/features/craft'
import { characterFeature } from '../../src/features/character'
import { equip, gearFeature, gearOf, styleOf, unequip } from '../../src/features/gear'
import { kitUses } from '../../src/features/medical'
import { TEST_COMBAT, makeGame } from '../../src/testkit'

type Rec = Record<string, any>

// ---- 假資料 ----

const item = (id: string, name: string, more: Rec = {}): Rec => ({ id, name, desc: `${name}。`, category: 'accessory', grade: 1, size: 0, legal: 'free', ...more })
const cloth = (id: string, covers: string[], more: Rec = {}): Rec => item(id, id, { category: 'clothing', covers, exposure: 0, ...more })
const ITEMS: Rec[] = [
  // 一、曝露度
  cloth('w_shirt', ['upper']), cloth('w_pants', ['lower']),
  cloth('w_longcoat', ['outer'], { long: true, conceal: 5 }),
  item('a_stockings', '吊帶襪', { tags: ['acc:leg'], acc_exposure: 1 }),
  item('a_chain', '身體鍊', { tags: ['acc:any'], acc_exposure: 1 }),
  item('a_choker', '頸鍊', { tags: ['acc:neck'], acc_exposure: 2 }),
  // 二、風格條件、親和
  cloth('w_maid_cap', ['head'], { style: { tag: 'maid', value: 1 } }),
  cloth('w_street_cap', ['head'], { style: { tag: 'street', value: 1 } }),
  item('a_badge', '女僕徽章', { tags: ['acc:any'], effects: [{ stat: 'style_value', amount: 1, if: [{ kind: 'style', tag: 'maid' }] }] }),
  item('a_pearl', '珍珠', { tags: ['acc:neck'], effects: [{ affinity: 'social', amount: 1 }] }),
  item('a_cufflinks', '袖扣', { tags: ['acc:any'], effects: [{ affinity: 'social', amount: 1 }] }),
  item('a_bowtie', '領結', { tags: ['acc:any'], effects: [{ affinity: 'media', amount: 1 }] }),
  // 三、期限
  item('a_tattoo', '全像貼', { tags: ['acc:leg'], expires_days: 7 }),
  // 四、旗標型被動
  item('t_toolkit', '機械工具組', { category: 'tool', effects: [{ stat: 'bench_anywhere', amount: 1, best: 'tool:bench' }, { check: { tags: ['off_bench'] }, amount: 1, best: 'tool:mech_toolkit' }] }),
  item('t_bench', '攜帶式工作台', { category: 'tool', effects: [{ stat: 'bench_anywhere', amount: 2, best: 'tool:bench' }] }),
  item('t_cyber', '義體工具組', { category: 'tool', effects: [{ stat: 'cyber_strip_anywhere', amount: 1, best: 'tool:cyber_strip' }] }),
  // 五、撬鎖
  item('t_lockpick', '開鎖工具', { category: 'tool', effects: [{ check: { tags: ['mech_lock'] }, amount: 2, best: 'tool:lockpick' }] }),
  // 六、醫療包
  item('t_kit3', '小醫療包', { category: 'tool', tags: ['medkit'], uses: 3, effects: [{ check: { tags: ['first_aid'] }, amount: 1, best: 'tool:medkit' }] }),
  item('t_kit', '舊醫療包', { category: 'tool', tags: ['medkit'], effects: [{ check: { tags: ['first_aid'] }, amount: 1, best: 'tool:medkit' }] }),
]
const NPCS: Rec[] = [
  { id: 'npc_w14_out', name: '外地客', kind: 'citizen', flags: ['outsider'] },
  { id: 'npc_w14_out_nora', name: '外地的野良', kind: 'citizen', faction: 'nora', flags: ['outsider'] },
  { id: 'npc_nora', name: '野良', kind: 'citizen', faction: 'nora' },
  { id: 'npc_w14_plain', name: '路人', kind: 'citizen' },
]
const bp = (id: string, kind: string, more: Rec): Rec => ({ id, kind, name: id, desc: `${id}。`, brand: 'starbelle', grade: 2, legal: 'register', price: 100, size: 1, weight: 1, require: [], optional: [], ...more })
const part = (id: string, type: string, more: Rec = {}): Rec => ({ id, name: id, type, material: 'mech', brand: 'hz', grade: 2, price: 100, legal: 'free', cells: 1, stats: {}, weight: 1, size: 1, state: 'new', ...more })
const BLUEPRINTS: Rec[] = [
  bp('bp_w14_pistol', 'weapon', { class: 'pistol', carry: 'side', require: [{ type: 'barrel' }, { type: 'action' }], stock: { barrel: 'pt_w14_barrel', action: 'pt_w14_action' } }),
  bp('bp_w14_core', 'cyberware', { slot: 'torso', invasiveness: 'light', sink_cost: 2, grade: 1, require: [{ type: 'chip' }], stock: { chip: 'pt_w14_chip' } }),
]
const PARTS: Rec[] = [
  part('pt_w14_barrel', 'barrel', { stats: { hit: 1 } }), part('pt_w14_barrel_b', 'barrel', { stats: { hit: 2 } }), part('pt_w14_action', 'action'), part('pt_w14_chip', 'chip', { stats: { armor: 1 } }),
]

// 探索：一張小辦公室（和 0ew-2 的同一份）給撬鎖的標籤用
const OFFICE: SheetDef = {
  id: 'office', name: '二樓的辦公室', size: [9, 9],
  layout: ['####=E###', '#TOT#.OS#', '#.2.%G1.#', '#DC.#o.o#', '######+##', '#T&$#.GS#', 'E...%.O.#', '#X..#C.K#', '######E##'],
  zones: ['####bb###', '#ccc#bbb#', '#ccccbbb#', '#ccc#bbb#', '######a##', '#ddd#aaa#', 'dddddaaa#', '#ddd#aaa#', '######a##'],
  zone_names: { a: '接待區', b: '開放座位', c: '主管室', d: '茶水間與後門' },
  cells: [
    { id: 'E1', at: [5, 0], mark: 'E', kind: 'window', name: '二樓的窗' }, { id: 'E2', at: [0, 6], mark: 'E', kind: 'back', name: '後門' }, { id: 'E3', at: [6, 8], mark: 'E', kind: 'front', name: '正門' },
    { id: 'T1', at: [1, 1], mark: 'T', name: '保險櫃' }, { id: 'T2', at: [3, 1], mark: 'T', name: '辦公桌' }, { id: 'T3', at: [1, 5], mark: 'T', name: '檔案間' },
    { id: 'D1', at: [1, 3], mark: 'D', name: '網路孔' }, { id: 'C1', at: [2, 3], mark: 'C', name: '控制面板' }, { id: '$1', at: [3, 5], mark: '$', name: '小保險箱' },
    { id: '&1', at: [2, 5], mark: '&', name: '人質' }, { id: 'C2', at: [5, 7], mark: 'C', name: '接待區的控制面板' }, { id: 'K1', at: [7, 7], mark: 'K', name: '掛架' },
    { id: 'G1', at: [5, 2], mark: 'G', name: '門口' }, { id: 'G2', at: [6, 5], mark: 'G', name: '櫃檯' }, { id: 'X1', at: [1, 7], mark: 'X', name: '後門' },
    { id: 'S1', at: [7, 1], mark: 'S', name: '監視器一' }, { id: 'S2', at: [7, 5], mark: 'S', name: '監視器二' },
  ],
  spots: [{ id: '!1', at: [6, 2], cover: 'dense' }, { id: '!2', at: [2, 2], cover: 'one_sided' }],
  controls: [
    { id: 'C1', at: [2, 3], zones: ['c', 'd'], node: 'cn_back_half', devices: ['light', 'safe_lock'] },
    { id: 'C2', at: [5, 7], zones: ['a', 'b'], node: 'cn_front_half', devices: ['door', 'camera'] },
  ],
  patrols: [{ guard: 'G2', route: ['a', 'b', 'a', 'd'] }],
}
const MAP = { id: 'map_w14', kind: 'test_w14', size: [9, 9], sheets: [OFFICE] } as unknown as SpecialMapEntry

const PACK = (extra: Rec[] = []): ContentPack => ({
  id: 'w14_test',
  content: {
    item: structuredClone([...ITEMS, ...extra]), npc: structuredClone(NPCS), blueprint: structuredClone(BLUEPRINTS), part: structuredClone(PARTS), special_map: [structuredClone(MAP)],
  } as unknown as ContentPack['content'],
})

interface Opts { inventory?: Array<string | Rec>; extra?: Rec[]; pc?: Rec }
function make(o: Opts = {}) {
  const inventory = (o.inventory ?? []).map((x) => (typeof x === 'string' ? { id: x, qty: 1 } : x))
  const { game } = makeGame({
    features: allFeatures(), content: [CORE_PACK, PACK(o.extra)], seed: 7,
    pc: { hp: 40, attrs: { tech: 14, body: 12, charm: 12 }, skills: { mechanics: 2, cyberware: 2, negotiate: 1 }, ...(o.pc ?? {}) },
    patch: { inventory, time: { day: 3, hour: 10, minute: 0 } } as never,
  })
  return game
}
type G = ReturnType<typeof make>

const wear = (g: G, id: string) => g.commit(equip(g.k, g.state, 'pc', id))
const off = (g: G, id: string) => g.commit(unequip(g.k, g.state, 'pc', id))
const stat = (g: G, id: string) => g.k.stats.stat(g.state, 'pc', id)
const look = (g: G) => styleOf(g.k, g.state, 'pc')
const wait = (g: G, minutes: number) => g.commit({ kind: 'action', action: 'test.wait', location: { district: 'test' }, party: [], timeline: [], changes: [{ op: 'time', minutes }], outcome: { result: 'ok', summary: '等' } })
const DAY = 1440
const sum = (parts: Array<{ value: number }>) => parts.reduce((n, p) => n + p.value, 0)

// ===================================================================================================================
// 一、飾品的曝露度
// ===================================================================================================================

describe('飾品的曝露度（item.acc_exposure）', () => {
  it('腿格的飾品加在下身那一側：穿好上下身曝露度 0，戴吊帶襪變 1；脫下回 0', () => {
    const g = make({ inventory: ['w_shirt', 'w_pants', 'a_stockings'] })
    wear(g, 'w_shirt'); wear(g, 'w_pants')
    expect(stat(g, 'exposure')).toBe(0)
    wear(g, 'a_stockings')
    expect(stat(g, 'exposure')).toBe(1)
    expect(look(g).exposure).toBe(1)
    off(g, 'a_stockings')
    expect(stat(g, 'exposure')).toBe(0)
  })

  it('長外套扣上、腿看不到時腿格的不算；敞開就算', () => {
    const g = make({ inventory: ['w_shirt', 'w_pants', 'w_longcoat', 'a_stockings'] })
    for (const id of ['w_shirt', 'w_pants', 'w_longcoat', 'a_stockings']) wear(g, id)
    expect(stat(g, 'exposure')).toBe(1)
    g.commit({ kind: 'system', action: 'test.coat', location: {}, party: [], timeline: [], changes: [{ op: 'gear.coat', id: 'pc', coat: 'closed' }], outcome: { result: 'ok', summary: '扣上' } })
    expect(stat(g, 'exposure')).toBe(0)
  })

  it('頸與通用格的飾品看得到時加在全身（頸鍊 2＋身體鍊 1），夾在 0～3', () => {
    const g = make({ inventory: ['w_shirt', 'w_pants', 'a_chain', 'a_choker', 'a_stockings'] })
    wear(g, 'w_shirt'); wear(g, 'w_pants')
    wear(g, 'a_chain')
    expect(stat(g, 'exposure')).toBe(1)
    wear(g, 'a_choker')
    expect(stat(g, 'exposure')).toBe(3)
    wear(g, 'a_stockings')
    expect(stat(g, 'exposure')).toBe(3)
  })

  it('格式錯誤載入時擋下：服裝不能寫、超過 3、不是整數', () => {
    const bad = (more: Rec, id = 'bad_acc') => () => make({ extra: [item(id, id, more)] })
    expect(bad({ acc_exposure: 1 })).not.toThrow()
    expect(bad({ acc_exposure: 4 })).toThrow(ContentError)
    expect(bad({ acc_exposure: 1.5 })).toThrow(/acc_exposure/)
    expect(bad({ category: 'consumable', acc_exposure: 1 }, 'bad_use')).toThrow(/acc_exposure/)
  })
})

// ===================================================================================================================
// 二、條件被動
// ===================================================================================================================

describe('條件被動：風格條件、外地人標籤、親和', () => {
  it('風格條件：女僕徽章 +1 風格值只在看得到女僕風格時算；沒穿女僕風格的不加', () => {
    const g = make({ inventory: ['w_street_cap', 'w_maid_cap', 'a_badge'] })
    wear(g, 'w_street_cap')
    const before = stat(g, 'style_value')
    wear(g, 'a_badge')
    expect(stat(g, 'style_value')).toBe(before)
    off(g, 'w_street_cap')
    wear(g, 'w_maid_cap')
    const maid = stat(g, 'style_value')
    off(g, 'a_badge')
    expect(maid - stat(g, 'style_value')).toBe(1)
  })

  it('target:outsider：NPC 旗標有 outsider 的人發（不看勢力）；其他人沒有；原本的勢力標籤照發', () => {
    const g = make()
    const tags = (target: string) => g.k.stats.checkTags(g.state, 'pc', { attr: 'charm', tags: [], target })
    expect(tags('npc_w14_out')).toContain('target:outsider')
    expect(tags('npc_w14_out').filter((t) => t.startsWith('target:'))).toEqual(['target:outsider'])
    expect(tags('npc_w14_out_nora')).toEqual(expect.arrayContaining(['target:outsider', 'target:street', 'target:nora']))
    expect(tags('npc_nora')).toEqual(expect.arrayContaining(['target:street', 'target:nora']))
    expect(tags('npc_nora')).not.toContain('target:outsider')
    expect(tags('npc_w14_plain').filter((t) => t.startsWith('target:'))).toEqual([])
  })

  it('翻譯耳夾這一型的寫法 { vs: [outsider] }：對外地人的交涉加 1，對別人不加', () => {
    const ear = item('a_w14_ear', '耳夾', { tags: ['acc:any'], effects: [{ check: { skills: ['negotiate'], vs: ['outsider'] }, amount: 1 }] })
    const g = make({ inventory: ['a_w14_ear'], extra: [ear] })
    wear(g, 'a_w14_ear')
    const at = (target: string) => sum(g.k.stats.checkModifiers(g.state, 'pc', { attr: 'charm', skill: 'negotiate', tags: [], target }))
    expect(at('npc_w14_out')).toBe(1)
    expect(at('npc_nora')).toBe(0)
    expect(at('npc_w14_out_nora')).toBe(1)
  })

  it('親和：同一類戴兩件只算一件的 +1（best 同一組）；另一類不互相影響', () => {
    const g = make({ inventory: ['a_pearl', 'a_cufflinks', 'a_bowtie'] })
    const at = (skill: string) => sum(g.k.stats.checkModifiers(g.state, 'pc', { attr: 'charm', skill, tags: [] }))
    wear(g, 'a_pearl')
    expect(at('negotiate')).toBe(1)
    wear(g, 'a_cufflinks')
    expect(at('negotiate')).toBe(1)
    expect(at('seduce')).toBe(1)
    expect(at('perform')).toBe(0)
    wear(g, 'a_bowtie')
    expect(at('perform')).toBe(1)
    expect(at('negotiate')).toBe(1)
  })
})

// ===================================================================================================================
// 三、有期限的飾品
// ===================================================================================================================

describe('有期限的飾品（item.expires_days）', () => {
  it('戴上起算：沒到不褪；到了褪掉，出報告 gear.expire、飾品格空了、背包少一件', () => {
    const g = make({ inventory: ['a_tattoo'] })
    wear(g, 'a_tattoo')
    expect(gearOf(g.state, 'pc').since?.a_tattoo).toBeTypeOf('number')
    wait(g, 6 * DAY)
    expect(gearOf(g.state, 'pc').acc.leg).toBe('a_tattoo')
    const rs = wait(g, DAY + 1)
    expect(rs.some((r) => r.action === 'gear.expire')).toBe(true)
    expect(gearOf(g.state, 'pc').acc.leg).toBeFalsy()
    expect(g.state.inventory.filter((s) => s.id === 'a_tattoo')).toEqual([])
    expect(gearOf(g.state, 'pc').since?.a_tattoo).toBeUndefined()
    // 之後不會再出報告
    expect(wait(g, DAY).some((r) => r.action === 'gear.expire')).toBe(false)
  })

  it('沒戴著的不褪；脫下再戴不重算（貼上去就開始）', () => {
    const g = make({ inventory: ['a_tattoo'] })
    wear(g, 'a_tattoo')
    off(g, 'a_tattoo')
    const since = gearOf(g.state, 'pc').since!.a_tattoo
    wait(g, 10 * DAY)
    expect(g.state.inventory.find((s) => s.id === 'a_tattoo')?.qty).toBe(1)
    wear(g, 'a_tattoo')
    expect(gearOf(g.state, 'pc').since!.a_tattoo).toBe(since)
    const rs = wait(g, 1)
    expect(rs.some((r) => r.action === 'gear.expire')).toBe(true)
    expect(g.state.inventory.find((s) => s.id === 'a_tattoo')).toBeUndefined()
  })

  it('沒寫 expires_days 的飾品不記起算時間；變更 gear.since 擋掉壞的格式', () => {
    const g = make({ inventory: ['a_chain'] })
    wear(g, 'a_chain')
    expect(gearOf(g.state, 'pc').since).toBeUndefined()
    const step = (changes: unknown[]) => g.commit({ kind: 'system', action: 'test.since', location: {}, party: [], timeline: [], changes: changes as never, outcome: { result: 'ok', summary: '測試' } })
    expect(() => step([{ op: 'gear.since', id: 'pc', item: 'a_chain', at: 'x' }])).toThrow()
    expect(() => step([{ op: 'gear.since', id: 'nobody', item: 'a_chain', at: 1 }])).toThrow()
    step([{ op: 'gear.since', id: 'pc', item: 'a_chain', at: 5 }])
    expect(gearOf(g.state, 'pc').since).toEqual({ a_chain: 5 })
    step([{ op: 'gear.since', id: 'pc', item: 'a_chain', at: null }])
    expect(gearOf(g.state, 'pc').since).toBeUndefined()
  })

  it('格式錯誤載入時擋下：不是飾品、超過 365、不是整數', () => {
    const bad = (more: Rec, id = 'bad_exp') => () => make({ extra: [item(id, id, more)] })
    expect(bad({ expires_days: 7 })).not.toThrow()
    expect(bad({ expires_days: 0 })).toThrow(ContentError)
    expect(bad({ expires_days: 366 })).toThrow(/expires_days/)
    expect(bad({ expires_days: 2.5 })).toThrow(/expires_days/)
    expect(bad({ category: 'tool', expires_days: 7 }, 'bad_tool')).toThrow(/expires_days/)
  })
})

// ===================================================================================================================
// 四、旗標型被動：工作台以外換零件、不用工作台拆義體
// ===================================================================================================================

describe('bench_anywhere、cyber_strip_anywhere（features/craft）', () => {
  const product = (id: string, parts: Rec): Rec => ({ id, qty: 1, data: { uid: 'pr1', parts, quality: 'standard', state: 'new' } })
  const PISTOL = product('bp_w14_pistol', { barrel: 'pt_w14_barrel', action: 'pt_w14_action' })
  const CORE = product('bp_w14_core', { chip: 'pt_w14_chip' })
  const swap = { uid: 'pr1', type: 'barrel', part: 'pt_w14_barrel_b' }

  it('沒有工具、不在工作台：換零件被擋（要有工作台）', () => {
    const g = make({ inventory: [PISTOL, 'pt_w14_barrel_b'] })
    expect(swapBlock(g.k, g.state, swap)).toContain('工作台')
    expect(swapPreview(g.k, g.state, swap).problems.join('')).toContain('工作台')
  })

  it('機械工具組（bench_anywhere 1）：能換，檢定 −2「不在工作台」、帶 off_bench 標籤所以工具自己的 +1 加得上', () => {
    const g = make({ inventory: [PISTOL, 'pt_w14_barrel_b', 't_toolkit'] })
    expect(stat(g, 'bench_anywhere')).toBe(1)
    expect(swapBlock(g.k, g.state, swap)).toBeNull()
    const pv = swapPreview(g.k, g.state, swap)
    expect(pv.problems).toEqual([])
    const labels = pv.check!.parts.map((p) => `${p.label}:${p.value}`)
    expect(labels).toContain('不在工作台:-2')
    // 技術 14（+2）＋機械 2 ＝ 4；−2＋1 ＝ 3
    expect(pv.check!.bonus).toBe(3)
  })

  it('攜帶式工作台（bench_anywhere 2）：能換、不吃 −2；和機械工具組同帶只取最大的', () => {
    const g = make({ inventory: [PISTOL, 'pt_w14_barrel_b', 't_toolkit', 't_bench'] })
    expect(stat(g, 'bench_anywhere')).toBe(2)
    const pv = swapPreview(g.k, g.state, swap)
    expect(pv.problems).toEqual([])
    expect(pv.check!.parts.map((p) => p.label)).not.toContain('不在工作台')
    // 帶 off_bench 標籤，所以工具組的 +1 還是加：4 ＋ 1
    expect(pv.check!.bonus).toBe(5)
  })

  it('真的換得下去：提交之後零件換了、舊的進背包', () => {
    const g = make({ inventory: [PISTOL, 'pt_w14_barrel_b', 't_bench'] })
    const rs = g.commit(swapDraft(g.k, g.state, swap))
    expect(rs.some((r) => r.action === 'craft.swap')).toBe(true)
    const prod = g.state.inventory.find((s) => s.data?.uid === 'pr1')!
    expect((prod.data as Rec).parts.barrel).toBe('pt_w14_barrel_b')
  })

  it('義體工具組（cyber_strip_anywhere）：義體類成品不用工作台就能拆；武器照舊要工作台', () => {
    const g = make({ inventory: [CORE, 't_cyber'] })
    expect(stat(g, 'cyber_strip_anywhere')).toBe(1)
    expect(salvageBlock(g.k, g.state, { uid: 'pr1' })).toBeNull()
    expect(salvagePreview(g.k, g.state, { uid: 'pr1' }).problems).toEqual([])
    const rs = g.commit(salvageDraft(g.k, g.state, { uid: 'pr1' }))
    expect(rs.some((r) => r.action === 'craft.salvage')).toBe(true)
    const w = make({ inventory: [PISTOL, 't_cyber'] })
    expect(salvageBlock(w.k, w.state, { uid: 'pr1' })).toContain('工作台')
    const none = make({ inventory: [CORE] })
    expect(salvageBlock(none.k, none.state, { uid: 'pr1' })).toContain('工作台')
  })
})

// ===================================================================================================================
// 五、撬機械鎖的標籤
// ===================================================================================================================

describe('撬鎖的檢定帶 mech_lock（features/explore）', () => {
  const STUB: Feature = { id: 'w14_stub', install() {} }
  function door(inventory: Rec[] = []) {
    const { game } = makeGame({
      features: [explore.exploreFeature, TEST_COMBAT, characterFeature, gearFeature, STUB], content: [{ id: 'w14_map', content: { special_map: [structuredClone(MAP)], item: structuredClone(ITEMS) } } as unknown as ContentPack], seed: 7,
      pc: { attrs: { tech: 14, body: 12 }, skills: { mechanics: 2, athletics: 2 } },
      patch: { inventory } as never,
    })
    game.enterMap('map_w14', { sheet: 'office', ext: { dc_base: 12, controlled: ['office:a', 'office:b'] } })
    game.gridMove([5, 6])
    return game
  }
  const way = (g: ReturnType<typeof door>, how: string) => explore.doorView(g.k, g.state as GameState, [4, 6])!.ways.find((w) => w.how === how)!

  it('帶開鎖工具：撬鎖的加值多 2；破門不帶這個標籤所以沒有', () => {
    const plain = door()
    const withPick = door([{ id: 't_lockpick', qty: 1 }])
    expect(way(withPick, 'pick').bonus! - way(plain, 'pick').bonus!).toBe(2)
    expect(way(withPick, 'break').bonus).toBe(way(plain, 'break').bonus)
  })

  it('真的擲的時候也帶：unlock 的 pick 檢定的標籤有 mech_lock、break 沒有', () => {
    const seen: string[][] = []
    const g = door()
    g.k.stats.addCheckTags('w14_spy', (_s: GameState, _a: string, ctx: { tags: string[] }) => { seen.push([...ctx.tags]); return [] })
    g.commit(explore.unlock(g.k, g.state, [4, 6], 'pick'))
    expect(seen.some((t) => t.includes('mech_lock'))).toBe(true)
    seen.length = 0
    const h = door()
    h.k.stats.addCheckTags('w14_spy', (_s: GameState, _a: string, ctx: { tags: string[] }) => { seen.push([...ctx.tags]); return [] })
    h.commit(explore.unlock(h.k, h.state, [4, 6], 'break'))
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.some((t) => t.includes('mech_lock'))).toBe(false)
  })

  it('場景裡的機械鎖（掛載的鎖、限制狀態的鎖）兩處的機械檢定都帶 mech_lock（讀程式碼確認：場景的鎖要排一整場才好測，行為在 scene 的既有測試）', () => {
    const src = readFileSync(new URL('../../src/features/scene/play.ts', import.meta.url), 'utf8')
    const checks = src.split('\n').filter((l) => l.includes("skill: 'mechanics'") && l.includes('checkParts'))
    expect(checks.length).toBe(2)
    for (const l of checks) expect(l).toContain("'mech_lock'")
  })

  it('撬不開不是因為被擋：沒有動手的人以外的條件（ActionBlocked 沒有）', () => {
    const g = door()
    expect(() => explore.unlock(g.k, g.state, [4, 6], 'pick')).not.toThrow(ActionBlocked)
  })
})

// ===================================================================================================================
// 六、醫療包的 uses
// ===================================================================================================================

describe('醫療包的 uses 也管戰鬥外急救的次數（features/medical）', () => {
  it('寫了 uses 的用它（3 次）；沒寫的照規則表 aid.kit_uses（預設 5）；用掉一次少一次', () => {
    const g = make({ inventory: ['t_kit3', 't_kit'] })
    expect(kitUses(g.k, g.state, 't_kit3')).toEqual({ total: 3, left: 3 })
    expect(kitUses(g.k, g.state, 't_kit')).toEqual({ total: 5, left: 5 })
    g.state.counters['kit_use:t_kit3'] = 2
    expect(kitUses(g.k, g.state, 't_kit3')).toEqual({ total: 3, left: 1 })
  })
})
