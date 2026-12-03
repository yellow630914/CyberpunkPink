// 驗收條件：dev/work/M6-evergleam-foes.md（cpp-feature）。永晝園與深海的敵人「碎片」：DATA 6.2 節的格式（fragment、form_a／form_b、constructs[].marks、adult）
// 在 enemies 收與正規化；六個效果記號〔縛〕〔灌〕〔挑〕〔疊〕〔範〕〔染〕在 netcombat 實作。
// 規格：DATA 6.2 節；CYBERSPACE 8.7 節（記號表、雙形象、篩選關掉時）、8.9 節；ENEMIES 第 9 節；dev/adr/0021 第十一節、W78、W79。
// 內容一律是測試自帶的最小假資料（DATA 6.2 的五筆加歡迎回來廳與湯屋各再三筆，共 11 筆）；不讀 engine/data。

import { describe, expect, it } from 'vitest'
import type { BattleSetup, BattleUnit, ContentPack, Feature, GameState, Kernel } from '../../src'
import { BattleBlocked, BattleRun, ContentError, aiStep, battleAct, battleOptions, clone, createKernel, deriveRng, MOVE, readyFeatures, setupBattle } from '../../src'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import {
  DEFAULT_FORM_B_CHANCE, DEFAULT_POINTS_AT, enemiesFeature, formFor, formKeyFor, fragmentOf, fragmentsFor, fragmentSourceAllowed, hasForms, neutralConstructName, pickCandidates, pickForm,
} from '../../src/features/enemies'
import type { EnemyEntry } from '../../src/features/enemies'
import { resolveEnemy } from '../../src/features/enemies/kinds'
import { DEFAULT_MARK_RULES, MARK_BIND, MARK_TEASE, NET_UNBIND, isMarkBound, markRules, netcombatFeature } from '../../src/features/netcombat'
import { fixDice, makeActor, makeState, netAvatar } from '../../src/testkit'
import { raw } from '../helpers/battle'

type Rec = Record<string, unknown>

// ===================================================================================================================
// 假資料
// ===================================================================================================================

const SKILLS = ['firearms', 'composure'].map((id) => ({ id, name: id, attr: id === 'composure' ? 'resolve' : 'reflex', desc: `${id}。` }))
const WEAPON_CLASSES = [
  { id: 'smg', name: '衝鋒槍', dice: 3, type: 'physical', range: [2, 5], mag: 3, cover_mult: 0.5, pierce: 0, traits: [], attr: 'reflex', skill: 'firearms' },
  { id: 'rifle', name: '步槍', dice: 4, type: 'physical', range: [3, 7], mag: 3, cover_mult: 0.5, pierce: 2, traits: ['long'], attr: 'reflex', skill: 'firearms' },
]
/** 〔縛〕與〔挑〕的戰鬥狀態（正式的由 M6-data-rules 放）。 */
const STATUSES: Rec[] = [
  { id: MARK_BIND, name: '被縛', desc: '被綁住：每回合回復的行動點 −1、不能換位，到綁他的敵人退出或隊友替他解開。', mods: { ap_regen: -1 }, no_move: true, until: 'battle_end', kind: 'debuff' },
  { id: MARK_TEASE, name: '分心', desc: '分心：到他下一次攻擊，命中 −1。', mods: { hit: -1 }, until: 'next_attack', kind: 'debuff' },
]
const item = (id: string, name: string) => ({ id, name, desc: `${name}。`, category: 'misc', grade: 1, size: 1, legal: 'free' })

const pair = (id: string, atk: [string, string]): Rec => ({ id, class: 'smg', type: 'pleasure', ram: 1, ...{ n: atk } })
void pair

interface FragOpts {
  zone: 'welcome' | 'bath' | 'origin'
  source: string | null
  axis: string | null
  tag: string | null
  cls?: 1 | 2
  lord?: boolean
  rank?: 'minion' | 'elite' | 'boss'
  /** 構裝：id、記號、傷害類型、等級（smg／rifle）、RAM */
  cs: Array<{ id: string; marks: string[]; type?: string; cls?: string; ram?: number }>
  a: [string, string, string[]]
  b: [string, string, string[]]
  mods?: Rec
  sync?: string
  extra?: Rec
}
/** 一筆碎片（DATA 6.2 節的寫法）。 */
function frag(id: string, name: string, o: FragOpts): Rec {
  const rank = o.rank ?? 'minion'
  return {
    id, name, desc: `${name}的樣子。`,
    faction: 'none', grades: [4, 5], rank, kind: 'program', adult: true,
    fragment: { source: o.source, axis: o.axis, zone: o.zone, tag: o.tag, class: o.cls ?? 1, lord: o.lord ?? false },
    form_a: { name: o.a[0], desc: o.a[1], attacks: o.a[2] },
    form_b: { name: o.b[0], desc: o.b[1], attacks: o.b[2] },
    mods: o.mods ?? {}, sync: o.sync ?? 'standard',
    constructs: o.cs.map((c) => ({ id: c.id, class: c.cls ?? 'smg', type: c.type ?? 'pleasure', ram: c.ram ?? 1, marks: c.marks })),
    position: { prefer: [1, 2], size: 1, cover_use: 0.4 }, signature: [],
    ai: { focus: 1, prefer: 'overloaded', mode: 'neural', flee_below: 0 },
    defeat: 'polluted',
    loot: [{ sediment: o.zone, chance: 0.25 }],
    ...(o.extra ?? {}),
  }
}

const FRAGMENTS: Rec[] = [
  // ---- DATA 6.2 的五筆 ----
  frag('en_ev_blanket', '暖毯', {
    zone: 'welcome', source: 'npc_hearthside', axis: 'relation', tag: '溺愛',
    cs: [{ id: 'wrap', marks: ['bind'] }, { id: 'pat', marks: ['tease'], type: 'neural' }],
    a: ['抱毯子的女人', '豐腴，毯子裹住人。', ['裹住', '拍背']], b: ['裹毯子的魁梧大叔', '像一座暖爐，胸膛很寬。', ['摟住', '哄']],
  }),
  frag('en_ev_steward', '帳房', {
    zone: 'welcome', source: 'npc_oath', axis: 'relation', tag: '恩與債', cls: 2, lord: true, rank: 'elite', mods: { load: 1.2, guard: 1 },
    cs: [{ id: 'interest', marks: ['stack', 'taint'] }, { id: 'collect', marks: ['pour', 'taint'], cls: 'rifle', ram: 2 }],
    a: ['帳房小姐', '算盤，細長的眼睛。', ['利息', '討債']], b: ['瘦老帳房', '算盤很長，算珠一顆顆撥在你身上。', ['滾利', '撥珠']],
  }),
  frag('en_ev_spot', '聚光燈', {
    zone: 'bath', source: 'npc_spotlight', axis: 'sense', tag: '暴露', cls: 2,
    cs: [{ id: 'lit', marks: ['tease'], type: 'neural' }],
    a: ['聚光燈・女主持款', '一束燈，燈裡站著女主持。', ['照亮']], b: ['舞台升降台', '站上去就被升到半空，燈全打在身上。', ['升起']],
  }),
  frag('en_ev_mic', '麥克風', {
    zone: 'bath', source: 'npc_spotlight', axis: 'sense', tag: '暴露', rank: 'elite', mods: { load: 1.1, guard: 1 },
    cs: [{ id: 'broadcast', marks: ['area'], ram: 2 }, { id: 'guest', marks: ['pour'], cls: 'rifle', ram: 2 }],
    a: ['亮片的女主持', '麥克風，笑得很大。', ['廣播', '特別來賓']], b: ['油腔滑調的深夜電台主持', '金嗓子，一直叫你的名字。', ['現場連線', '點播']],
  }),
  frag('en_ev_concierge', '永遠的接待員', {
    zone: 'origin', source: null, axis: null, tag: null, lord: true, rank: 'boss', mods: { load: 1.3, guard: 2 }, sync: 'deep',
    cs: [{ id: 'welcome', marks: ['area', 'taint'], ram: 2 }, { id: 'usher', marks: ['bind', 'taint'], cls: 'rifle', ram: 2 }],
    a: ['穿制服的女接待員', '笑容固定在同一個角度，每一句都從「歡迎回來」開始。', ['歡迎回來', '請往這邊']], b: ['迎賓櫃台', '一座會說「歡迎回來」的自動櫃台，一條手臂把人帶進去。', ['歡迎回來', '帶你進去']],
    extra: { ai: { focus: 1, prefer: 'overloaded', mode: 'neural', flee_below: 0, never_flee: true } },
  }),
  // ---- 歡迎回來廳再三筆 ----
  frag('en_ev_shawl', '毛線披肩的人影', {
    zone: 'welcome', source: 'npc_hearthside', axis: 'relation', tag: '溺愛', lord: true, rank: 'elite',
    cs: [{ id: 'lull', marks: ['stack', 'taint'] }, { id: 'embrace', marks: ['pour', 'taint'], cls: 'rifle' }],
    a: ['披肩的女人影', '懷裡抱著燈。', ['哄睡', '溫暖的懷抱']], b: ['披肩的年長男聲', '只有輪廓，搖籃曲低低的。', ['搖', '低聲哼唱']],
  }),
  frag('en_ev_choir', '合唱團員', {
    zone: 'welcome', source: 'npc_unison', axis: 'relation', tag: '同化',
    cs: [{ id: 'sing', marks: ['area'] }],
    a: ['白袍的女團員', '同一張臉。', ['齊唱']], b: ['白袍的男團員', '同一張臉。', ['合唱']],
  }),
  frag('en_ev_mentor', '陪練', {
    zone: 'welcome', source: 'npc_mentor', axis: 'relation', tag: '被教導', rank: 'elite',
    cs: [{ id: 'guide', marks: ['tease'], type: 'neural' }, { id: 'again', marks: ['bind'] }],
    a: ['大衣的女教官', '細框眼鏡，從容。', ['指導', '「過來」']], b: ['大衣的年長導師', '灰鬢角，一隻手插在口袋裡。', ['糾正', '「再來一次」']],
  }),
  // ---- 湯屋再三筆 ----
  frag('en_ev_cloak', '斗篷的影', {
    zone: 'bath', source: 'npc_spotlight', axis: 'sense', tag: '暴露', lord: true, rank: 'elite',
    cs: [{ id: 'veil', marks: ['bind', 'taint'] }, { id: 'steam', marks: ['pour', 'taint'], cls: 'rifle' }],
    a: ['斗篷的女人影', '帽子底下是蒸氣。', ['罩住', '蒸']], b: ['斗篷的男人影', '帽子底下是蒸氣。', ['蓋住', '燻']],
  }),
  frag('en_ev_cook', '廚娘的影', {
    zone: 'bath', source: 'npc_treat', axis: 'sense', tag: '餵食', cls: 2, lord: true, rank: 'elite',
    cs: [{ id: 'feed', marks: ['stack', 'taint'] }, { id: 'ladle', marks: ['tease', 'taint'], type: 'neural' }],
    a: ['廚娘的影', '圍裙，勺子很大。', ['餵', '舀']], b: ['廚子的影', '圍裙，勺子很大。', ['灌', '盛']],
  }),
  frag('en_ev_tub', '浴桶', {
    zone: 'bath', source: 'npc_treat', axis: 'sense', tag: '餵食', cls: 2,
    cs: [{ id: 'soak', marks: ['pour'] }],
    a: ['粉紅的浴桶', '水面冒著泡。', ['泡']], b: ['木頭的浴桶', '水面冒著泡。', ['浸']],
    extra: { form_a: { name: '粉紅的浴桶', desc: '水面冒著泡。', attacks: ['泡'], neutral: true } },
  }),
]
/** 一般的內海程式（不是碎片）：驗 enemy_pick 不會挑到碎片。 */
const PLAIN_PROGRAM: Rec = {
  id: 'en_plain_prog', name: '守衛程式', desc: '一個守衛程式。', faction: 'none', grades: [4, 5], rank: 'minion', kind: 'program',
  position: { prefer: [2] }, constructs: [{ id: 'zap', class: 'smg', type: 'neural', ram: 1 }], ai: { focus: 1, flee_below: 0 },
}

const pack = (more: Rec = {}, enemies: Rec[] = [...FRAGMENTS, PLAIN_PROGRAM]): ContentPack => ({
  id: 'm6_foes',
  content: {
    skill: SKILLS, weapon_class: WEAPON_CLASSES, faction: [{ id: 'f_a', name: '甲公司', short: '甲', class: 'corp' }], item: [item('it_part', '零件')],
    battle_status: STATUSES, enemy: enemies, ...more,
  },
} as unknown as ContentPack)

/** 流竄 AI 的內容種類（正式的由 features/lure 定義；這裡只要有這個種類讓 enemies 查）。 */
const ROGUE_KIND: Feature = {
  id: 'test_rogue_kind',
  install(k) { k.content.defineKind({ kind: 'rogue_ai', owner: 'test_rogue_kind', validate: () => [] }) },
}
const FEATURES: Feature[] = [combatFeature, enemiesFeature, deckFeature, netcombatFeature]

const kernelOf = (p: ContentPack = pack(), features: Feature[] = FEATURES): Kernel => {
  const k = createKernel(features)
  k.content.loadPack(p)
  readyFeatures(k)
  return k
}
/** 載入一批敵人，回傳錯誤訊息（載入成功回傳空陣列）。 */
function loadProblems(enemies: Rec[]): string[] {
  const k = createKernel(FEATURES)
  try {
    k.content.loadPack(pack({}, enemies))
    return []
  } catch (e) {
    if (e instanceof ContentError) return e.problems
    throw e
  }
}
/** 改一筆碎片的欄位（淺的合併；值給 undefined 是拿掉）。 */
const tweak = (id: string, patch: Rec): Rec => {
  const base = FRAGMENTS.find((f) => f.id === id)!
  const out: Rec = { ...base }
  for (const [key, v] of Object.entries(patch)) {
    if (v === undefined) delete out[key]
    else out[key] = v
  }
  return out
}

// ===================================================================================================================
// 戰場
// ===================================================================================================================

interface World {
  k: Kernel
  state: GameState
  run: BattleRun
  foe(i: number): BattleUnit
  ally(i: number): BattleUnit
}
interface WorldOpts {
  pack?: ContentPack
  features?: Feature[]
  /** 主角的性別 */
  pc?: string
  /** 內容篩選關掉的標籤 */
  off?: string[]
  seed?: number
  allies?: number
  /** 開戰的人給的 origin.ext（例：net: { map: 'm1' }） */
  origin?: Rec
  /** 地圖實例（state.maps.instances） */
  maps?: Record<string, Rec>
  kernel?: Kernel
}
/** 一場不經過提交的內海戰鬥：我方 a1、a2、a3（第 1、2、4 格；a1 與 a2 相鄰、a3 不相鄰）；敵方是給的碎片（來源 enemy）。 */
function world(foes: string[], o: WorldOpts = {}): World {
  const k = o.kernel ?? kernelOf(o.pack ?? pack(), o.features)
  const state = makeState({ pc: false, actors: [makeActor({ id: 'pc', name: '主角', gender: o.pc ?? 'female' })], ...(o.seed !== undefined ? { seed: o.seed } : {}) })
  state.pc = 'pc'
  state.party = ['pc']
  state.rules.contentOff = [...(o.off ?? [])]
  for (const [id, inst] of Object.entries(o.maps ?? {})) state.maps.instances[id] = { id, def: 'test', sheets: {}, ...inst } as never
  const slots = [1, 2, 4]
  const setup: BattleSetup = {
    mode: 'net', grade: 4, cover: { ally: [0, 0, 0, 0], foe: [0, 0, 0, 0] },
    allies: Array.from({ length: o.allies ?? 3 }, (_, i) => raw(netAvatar(i, 4, { evade: 5 }), slots[i])),
    foes: foes.map((id) => ({ from: 'enemy', id })) as never,
    ...(o.origin ? { origin: { ext: o.origin } } : {}),
  } as BattleSetup
  const run = setupBattle(k, state, setup)
  state.battle = clone(run.battle)
  const r = new BattleRun(k, state, state.battle)
  return { k, state, run: r, foe: (i) => state.battle!.units[`f${i}`]!, ally: (i) => state.battle!.units[`a${i}`]! }
}
const dice = (n = 60) => Array(n).fill(3) as number[]
/** 第一個敵人（f1）用手上的構裝打 a1 一次（骰面都是 3；命中的 d20 釘死 15，不會自然 20 或 1）。marks 給了就先把那一件構裝的記號換成它。 */
function strike(w: World, o: { marks?: string[]; wield?: number; target?: string; dice?: number[]; natural?: number } = {}): ReturnType<BattleRun['attack']> {
  const f = w.foe(1)
  if (o.wield !== undefined) f.wield = o.wield
  if (o.marks) f.weapons[f.wield]!.ext = { ...(f.weapons[f.wield]!.ext ?? {}), marks: o.marks }
  const r = fixDice(new BattleRun(w.k, w.state, w.state.battle!), o.dice ?? dice())
  return r.attack(f, w.state.battle!.units[o.target ?? 'a1']!, { natural: o.natural ?? 15, spend: 0 })
}
const sinkOf = (u: BattleUnit): number => u.sink
const formOf = (u: BattleUnit): unknown => (u.ext.enemies as Rec | undefined)?.form
const textOf = (r: BattleRun): string => r.beats.map((b) => b.text).join('\n')
/** 敵人（f1）做一步（AI 挑行動；骰面固定）。 */
function foeStep(w: World): BattleRun {
  const r = fixDice(new BattleRun(w.k, w.state, w.state.battle!), [0, 0, ...dice()])
  const f = w.foe(1)
  f.uses['turn:ai_moved'] = 1
  expect(aiStep(r, f)).toBe(true)
  return r
}

// ===================================================================================================================
// 一、格式與正規化（W78）
// ===================================================================================================================

describe('碎片的格式與正規化（DATA 6.2 節、W78）', () => {
  it('十一筆都載得進來；resolveEnemy 把 form_a／form_b 轉成 forms: { a, b }，原本的資料不動', () => {
    const k = kernelOf()
    const list = FRAGMENTS.map((f) => resolveEnemy(k.content, f.id as string))
    expect(list).toHaveLength(11)
    for (const e of list) {
      expect(hasForms(e), e.id).toBe(true)
      expect(fragmentOf(e), e.id).toBeDefined()
      expect(e.adult, e.id).toBe(true)
    }
    // 原本的內容登錄表裡的那一筆沒有被改（還是 form_a／form_b，沒有 forms）
    const rawEntry = k.content.get<EnemyEntry>('enemy', 'en_ev_blanket')!
    expect(rawEntry.forms).toBeUndefined()
    expect(rawEntry.form_a?.name).toBe('抱毯子的女人')
  })

  it('DATA 6.2 的五筆：forms 逐項對（name、look＝desc、moves 的鍵是構裝的 id、順序照 constructs）', () => {
    const k = kernelOf()
    const forms = (id: string) => resolveEnemy(k.content, id).forms!
    expect(forms('en_ev_blanket')).toEqual({
      a: { name: '抱毯子的女人', look: '豐腴，毯子裹住人。', moves: { wrap: { name: '裹住' }, pat: { name: '拍背' } }, points_at: ['female'] },
      b: { name: '裹毯子的魁梧大叔', look: '像一座暖爐，胸膛很寬。', moves: { wrap: { name: '摟住' }, pat: { name: '哄' } }, points_at: ['male'] },
    })
    expect(forms('en_ev_steward').a.moves).toEqual({ interest: { name: '利息' }, collect: { name: '討債' } })
    expect(forms('en_ev_steward').b.moves).toEqual({ interest: { name: '滾利' }, collect: { name: '撥珠' } })
    expect(forms('en_ev_spot')).toMatchObject({ a: { name: '聚光燈・女主持款', moves: { lit: { name: '照亮' } } }, b: { name: '舞台升降台', look: '站上去就被升到半空，燈全打在身上。', moves: { lit: { name: '升起' } } } })
    expect(forms('en_ev_mic').a.moves).toEqual({ broadcast: { name: '廣播' }, guest: { name: '特別來賓' } })
    expect(forms('en_ev_mic').b.moves).toEqual({ broadcast: { name: '現場連線' }, guest: { name: '點播' } })
    expect(forms('en_ev_concierge')).toMatchObject({
      a: { name: '穿制服的女接待員', moves: { welcome: { name: '歡迎回來' }, usher: { name: '請往這邊' } } },
      b: { name: '迎賓櫃台', moves: { welcome: { name: '歡迎回來' }, usher: { name: '帶你進去' } } },
    })
    // 沒寫 points_at 照 class 推：A 指向女性對象、B 指向男性對象；寫了 neutral: true 的形象不指向誰
    expect(DEFAULT_POINTS_AT).toEqual({ a: ['female'], b: ['male'] })
    expect(forms('en_ev_tub').a).toEqual({ name: '粉紅的浴桶', look: '水面冒著泡。', moves: { soak: { name: '泡' } }, neutral: true })
  })

  it('數值與記號只寫一份：兩個形象共用 constructs；戰鬥單位的武器帶著記號（ext.marks）、標籤有 fragment 與標「主」的 fragment:lord', () => {
    const w = world(['en_ev_steward'])
    const f = w.foe(1)
    expect(f.tags).toContain('fragment')
    expect(f.tags).toContain('fragment:lord')
    expect(f.weapons.map((x) => x.id)).toEqual(['interest', 'collect'])
    expect(f.weapons.map((x) => x.ext?.marks)).toEqual([['stack', 'taint'], ['pour', 'taint']])
    expect(w.foe(1).rank).toBe('elite')
    const blanket = world(['en_ev_blanket']).foe(1)
    expect(blanket.tags).toContain('fragment')
    expect(blanket.tags).not.toContain('fragment:lord')
    expect(blanket.weapons.map((x) => x.ext?.marks)).toEqual([['bind'], ['tease']])
  })

  it('兩種寫法都寫是錯誤（form_a／form_b 與 forms）', () => {
    const p = loadProblems([tweak('en_ev_spot', { forms: { a: { name: 'x', look: 'x' }, b: { name: 'y', look: 'y' } } })])
    expect(p.join('\n')).toMatch(/只能用一種寫法/)
  })

  it('只寫一邊、attacks 數量對不上 constructs、缺名稱，都擋下並指出欄位', () => {
    expect(loadProblems([tweak('en_ev_spot', { form_b: undefined })]).join('\n')).toMatch(/form_a 與 form_b 要兩個都寫/)
    expect(loadProblems([tweak('en_ev_spot', { form_a: { name: '甲', desc: '乙', attacks: ['照亮', '多的'] } })]).join('\n')).toMatch(/form_a\.attacks 有 2 個名字，constructs 有 1 件/)
    expect(loadProblems([tweak('en_ev_spot', { form_a: { desc: '乙', attacks: ['照亮'] } })]).join('\n')).toMatch(/form_a\.name/)
    expect(loadProblems([tweak('en_ev_spot', { form_a: { name: '甲', desc: '乙', attacks: ['照亮'], extra: 1 } })]).join('\n')).toMatch(/form_a\.extra 不是可以用的鍵/)
    // 沒有雙形象的碎片
    expect(loadProblems([tweak('en_ev_spot', { form_a: undefined, form_b: undefined })]).join('\n')).toMatch(/碎片要有雙形象/)
  })

  it('rank 只能是 minion 或 elite；boss 只有原點的首領（fragment.zone: origin）過得去', () => {
    expect(loadProblems([tweak('en_ev_spot', { rank: 'boss' })]).join('\n')).toMatch(/rank 只能是 minion 或 elite（boss 只有原點的首領/)
    expect(loadProblems([tweak('en_ev_mic', { rank: 'elite' }), tweak('en_ev_steward', { rank: 'minion' })])).toEqual([])
    // 原點的首領（DATA 6.2 的接待員）本來就是 boss
    expect(loadProblems([FRAGMENTS.find((f) => f.id === 'en_ev_concierge')!])).toEqual([])
    // 原點的 boss 改成別的園區就不行
    expect(loadProblems([tweak('en_ev_concierge', { fragment: { source: 'npc_x', axis: 'sense', zone: 'bath', tag: '暴露', class: 1, lord: true } })]).join('\n')).toMatch(/boss 只有原點的首領/)
  })

  it('fragment 的欄位：zone、axis、class、lord 的值；只有原點的 source、axis、tag 可以是 null', () => {
    const frag0 = (patch: Rec) => ({ ...(FRAGMENTS[0]!.fragment as Rec), ...patch })
    expect(loadProblems([tweak('en_ev_blanket', { fragment: frag0({ zone: 'nowhere' }) })]).join('\n')).toMatch(/fragment\.zone 只能是/)
    expect(loadProblems([tweak('en_ev_blanket', { fragment: frag0({ axis: 'taste' }) })]).join('\n')).toMatch(/fragment\.axis/)
    expect(loadProblems([tweak('en_ev_blanket', { fragment: frag0({ class: 3 }) })]).join('\n')).toMatch(/fragment\.class/)
    expect(loadProblems([tweak('en_ev_blanket', { fragment: frag0({ lord: 'yes' }) })]).join('\n')).toMatch(/fragment\.lord/)
    expect(loadProblems([tweak('en_ev_blanket', { fragment: frag0({ source: null }) })]).join('\n')).toMatch(/fragment\.source/)
    expect(loadProblems([tweak('en_ev_blanket', { fragment: frag0({ tag: null }) })]).join('\n')).toMatch(/fragment\.tag/)
    expect(loadProblems([tweak('en_ev_blanket', { fragment: frag0({ extra: 1 }) })]).join('\n')).toMatch(/fragment\.extra 不是可以用的鍵/)
  })

  it('adult 一律 true；kind 要是 program；傷害類型只有 pleasure、neural；不寫 pinned；form_a／form_b 只有碎片可以寫', () => {
    expect(loadProblems([tweak('en_ev_spot', { adult: undefined })]).join('\n')).toMatch(/adult 要寫 true/)
    expect(loadProblems([tweak('en_ev_spot', { adult: ['x'] })]).join('\n')).toMatch(/adult 要寫 true/)
    expect(loadProblems([tweak('en_ev_spot', { kind: 'lace', color: 'pink' })]).join('\n')).toMatch(/kind 要是 'program'/)
    expect(loadProblems([tweak('en_ev_spot', { constructs: [{ id: 'lit', class: 'smg', type: 'physical', ram: 1, marks: ['tease'] }] })]).join('\n')).toMatch(/碎片的攻擊只打感載/)
    expect(loadProblems([tweak('en_ev_spot', { defeat: 'pinned' })]).join('\n')).toMatch(/不寫 pinned/)
    // 沒有 fragment 的敵人不能寫 form_a、adult: true
    expect(loadProblems([{ ...PLAIN_PROGRAM, form_a: { name: 'a', desc: 'b', attacks: ['c'] } }]).join('\n')).toMatch(/form_a／form_b 只有碎片/)
    expect(loadProblems([{ ...PLAIN_PROGRAM, adult: true }]).join('\n')).toMatch(/adult: true 只有碎片可以寫/)
    // 現實的敵人照舊寫成人場景標籤或 null
    expect(loadProblems([{ ...PLAIN_PROGRAM, adult: null }])).toEqual([])
  })

  it('constructs[].marks：只能是六種、不重複、要是陣列；掉落的沉積 { sediment, chance } 收得下（不擲、不發）', () => {
    const cs = (marks: unknown) => [{ id: 'lit', class: 'smg', type: 'neural', ram: 1, marks }]
    expect(loadProblems([tweak('en_ev_spot', { constructs: cs(['tease', 'nope']) })]).join('\n')).toMatch(/constructs\[0\]\.marks\[1\] 只能是 bind、pour、tease、stack、area、taint/)
    expect(loadProblems([tweak('en_ev_spot', { constructs: cs(['tease', 'tease']) })]).join('\n')).toMatch(/重複/)
    expect(loadProblems([tweak('en_ev_spot', { constructs: cs('tease') })]).join('\n')).toMatch(/marks 要是效果記號的陣列/)
    expect(loadProblems([tweak('en_ev_spot', { constructs: cs([]) })])).toEqual([])
    expect(loadProblems([tweak('en_ev_spot', { loot: [{ sediment: 'bath', chance: 2 }] })]).join('\n')).toMatch(/chance 要是 0～1/)
    expect(loadProblems([tweak('en_ev_spot', { loot: [{ sediment: 'bath', chance: 0.5, qty: 2 }] })]).join('\n')).toMatch(/沉積只有 sediment 與 chance/)
  })

  it('標「主」的碎片有構裝沒帶 taint：資料檢查的警告（不擋載入）', () => {
    const k = kernelOf()
    expect(enemiesFeature.warnings!(k)).toEqual([])
    const bad = tweak('en_ev_steward', { constructs: [{ id: 'interest', class: 'smg', type: 'pleasure', ram: 1, marks: ['stack'] }, { id: 'collect', class: 'rifle', type: 'pleasure', ram: 2, marks: ['pour', 'taint'] }], form_a: { name: 'a', desc: 'b', attacks: ['x', 'y'] } })
    const k2 = kernelOf(pack({}, [bad]))
    expect(enemiesFeature.warnings!(k2)).toEqual(['敵人 en_ev_steward（帳房）是標「主」的碎片，但構裝 interest 沒有帶 taint 記號：標「主」的每一個攻擊都要帶〔染〕。'])
  })

  it('單位的數值不隨形象變：兩個形象的 load 上限、防護、RAM、構裝的骰數與命中完全相同（每個碎片都查）', () => {
    for (const f of FRAGMENTS) {
      const id = f.id as string
      const sample = (chance: number) => {
        const w = world([id], { pack: pack({ net_enemy_rule: [{ id: 'default', form_b_chance: chance }] }) })
        const u = w.foe(1)
        return { form: formOf(u), load: u.load!.max, armor: u.armor, ram: u.pools.ram!.max, ap: u.ap.max, layers: u.layersMax, weapons: u.weapons.map((x) => [x.id, x.dice, x.hit, x.type, x.ext?.marks]) }
      }
      const a = sample(0)
      const b = sample(1)
      expect([a.form, b.form], id).toEqual(['a', 'b'])
      const { form: _fa, ...restA } = a
      const { form: _fb, ...restB } = b
      expect(restB, id).toEqual(restA)
    }
  })
})

// ===================================================================================================================
// 二、雙形象（CYBERSPACE 8.7 節）
// ===================================================================================================================

describe('碎片的雙形象：對 male 一律 A，其他 B 60%／A 40%，篩選關掉某一類時排除', () => {
  it('對 male 一律 A（不管這一場擲到什麼）；名牌與外觀是 A 的', () => {
    const k = kernelOf()
    for (let seed = 1; seed <= 40; seed++) {
      const w = world(['en_ev_blanket'], { kernel: k, seed, pc: 'male' })
      const f = w.foe(1)
      expect(formKeyFor(k, w.state, f, w.ally(1)), `seed ${seed}`).toBe('a')
      expect(formFor(k, w.state, f, w.ally(1))!.name).toBe('抱毯子的女人')
    }
  })

  it('其他性別（女性、偽娘、TS、扶他）：固定亂數 400 場，B 大約六成、A 大約四成；一場內固定', () => {
    const k = kernelOf()
    let b = 0
    const n = 400
    for (let seed = 1; seed <= n; seed++) {
      const w = world(['en_ev_blanket'], { kernel: k, seed, pc: 'futa', allies: 1 })
      const rolled = formOf(w.foe(1))
      const expected = pickForm(deriveRng(w.state.rng, 'enemy_form/b1/f1').next(), DEFAULT_FORM_B_CHANCE)
      expect(rolled, `seed ${seed}`).toBe(expected)
      if (rolled === 'b') b += 1
      // 整場固定：對 pc 一直是同一個
      expect(formKeyFor(k, w.state, w.foe(1), w.ally(1))).toBe(rolled)
    }
    expect(b).toBeGreaterThan(n * 0.5)
    expect(b).toBeLessThan(n * 0.7)
    for (const gender of ['female', 'femboy', 'trans_f']) {
      const w = world(['en_ev_blanket'], { kernel: k, seed: 7, pc: gender, allies: 1 })
      expect(formKeyFor(k, w.state, w.foe(1), w.ally(1)), gender).toBe(formOf(w.foe(1)))
    }
  })

  it('篩選：男性對象關掉 → 指向男性的 B 排除，女性側一律 A；女性對象關掉 → A 排除，male 目標沒有 A 可用走中性', () => {
    const k = kernelOf()
    for (let seed = 1; seed <= 30; seed++) {
      const w = world(['en_ev_blanket'], { kernel: k, seed, pc: 'female', off: ['male_partner'], allies: 1 })
      expect(formOf(w.foe(1)), `seed ${seed}`).toBe('a')
    }
    for (let seed = 1; seed <= 30; seed++) {
      const w = world(['en_ev_blanket'], { kernel: k, seed, pc: 'female', off: ['female_partner'], allies: 1 })
      expect(formOf(w.foe(1)), `seed ${seed}`).toBe('b')
      const m = world(['en_ev_blanket'], { kernel: k, seed, pc: 'male', off: ['female_partner'], allies: 1 })
      expect(formKeyFor(k, m.state, m.foe(1), m.ally(1))).toBe('neutral')
    }
  })

  it('兩個形象都被篩掉：中性外觀（資料的 name 與 desc）；攻擊的名字換成綁縛、挑逗、灌注；數值不變', () => {
    const k = kernelOf()
    const w = world(['en_ev_blanket'], { kernel: k, pc: 'female', off: ['male_partner', 'female_partner'], allies: 1 })
    expect(formOf(w.foe(1))).toBe('neutral')
    expect(w.foe(1).name).toBe('暖毯')
    expect(formFor(k, w.state, w.foe(1), w.ally(1))).toMatchObject({ form: 'neutral', name: '暖毯', look: '暖毯的樣子。' })
    // 數值與沒有篩選的同一場一樣
    const plain = world(['en_ev_blanket'], { kernel: k, pc: 'female', allies: 1 })
    expect(w.foe(1).load!.max).toBe(plain.foe(1).load!.max)
    expect(w.foe(1).weapons.map((x) => [x.dice, x.hit])).toEqual(plain.foe(1).weapons.map((x) => [x.dice, x.hit]))
    expect(neutralConstructName(['bind'])).toBe('綁縛')
    expect(neutralConstructName(['tease'])).toBe('挑逗')
    expect(neutralConstructName(['bind', 'tease', 'taint'])).toBe('綁縛')
    for (const marks of [[], ['pour'], ['stack'], ['area'], ['taint']]) expect(neutralConstructName(marks)).toBe('灌注')
  })

  it('紀錄逐拍換字：敵人出手的那一步，構裝攻擊的名字是目標對到的形象的攻擊名（中性時是綁縛、挑逗、灌注）', () => {
    // 第一件構裝 wrap（縛）：A 叫「裹住」、B 叫「摟住」、中性「綁縛」
    const names: Array<[string, string, string[]]> = [['a', '裹住', []], ['b', '摟住', []], ['neutral', '綁縛', ['male_partner', 'female_partner']]]
    for (const [form, name, off] of names) {
      const w = world(['en_ev_blanket'], { pack: pack({ net_enemy_rule: [{ id: 'default', form_b_chance: form === 'b' ? 1 : 0 }] }), pc: 'female', off, allies: 1 })
      const text = textOf(foeStep(w))
      expect(text, form).toContain(`用${name}`)
      expect(text, form).not.toContain('用衝鋒槍')
    }
  })
})

// ===================================================================================================================
// 三、內容篩選與清單
// ===================================================================================================================

describe('碎片的來源篩選與清單（fragmentsFor）', () => {
  const ids = (list: EnemyEntry[]) => list.map((e) => e.id)

  it('沒有篩選：全部十一筆，照 id 排好；axis、zone、lord 各自篩', () => {
    const k = kernelOf()
    const state = makeState()
    expect(ids(fragmentsFor(k, state))).toEqual(FRAGMENTS.map((f) => f.id as string).sort())
    expect(ids(fragmentsFor(k, state, { zone: 'welcome' }))).toEqual(['en_ev_blanket', 'en_ev_choir', 'en_ev_mentor', 'en_ev_shawl', 'en_ev_steward'])
    expect(ids(fragmentsFor(k, state, { zone: 'bath' }))).toEqual(['en_ev_cloak', 'en_ev_cook', 'en_ev_mic', 'en_ev_spot', 'en_ev_tub'])
    expect(ids(fragmentsFor(k, state, { zone: 'origin' }))).toEqual(['en_ev_concierge'])
    expect(ids(fragmentsFor(k, state, { zone: 'welcome', lord: true }))).toEqual(['en_ev_shawl', 'en_ev_steward'])
    expect(ids(fragmentsFor(k, state, { zone: 'bath', lord: false }))).toEqual(['en_ev_mic', 'en_ev_spot', 'en_ev_tub'])
    expect(ids(fragmentsFor(k, state, { axis: 'sense' }))).toEqual(['en_ev_cloak', 'en_ev_cook', 'en_ev_mic', 'en_ev_spot', 'en_ev_tub'])
    expect(ids(fragmentsFor(k, state, { axis: 'relation', lord: true }))).toEqual(['en_ev_shawl', 'en_ev_steward'])
    // 回傳的是 resolveEnemy 之後的（有 forms）；一般的內海程式不在裡面
    expect(fragmentsFor(k, state).every((e) => hasForms(e))).toBe(true)
    expect(ids(fragmentsFor(k, state))).not.toContain('en_plain_prog')
  })

  it('關掉 npc_spotlight（沒有 rogue_ai 內容時，source 的 id 本身就是篩選的標籤）：聚光燈與麥克風都不出現，抽法與清單都略過它們', () => {
    const k = kernelOf()
    const state = makeState()
    state.rules.contentOff = ['npc_spotlight']
    const list = ids(fragmentsFor(k, state))
    expect(list).not.toContain('en_ev_spot')
    expect(list).not.toContain('en_ev_mic')
    expect(list).not.toContain('en_ev_cloak')
    expect(list).toContain('en_ev_blanket')
    expect(ids(fragmentsFor(k, state, { zone: 'bath' }))).toEqual(['en_ev_cook', 'en_ev_tub'])
    // 原點的首領（source: null）一律出現
    expect(ids(fragmentsFor(k, state, { zone: 'origin' }))).toEqual(['en_ev_concierge'])
    expect(fragmentSourceAllowed(k, state, 'npc_spotlight')).toBe(false)
    expect(fragmentSourceAllowed(k, state, null)).toBe(true)
  })

  it('有 rogue_ai 內容時照牠的 filter 與 tag（和 lure 的 allowed 同一個算法）；牠的 id 本身不再是篩選的標籤', () => {
    const rogue = [
      { id: 'npc_spotlight', name: '本台', filter: 'ai:本台', tag: '暴露', lore: {} },
      { id: 'npc_hearthside', name: '媽咪', filter: 'ai:媽咪', lore: {} },
    ]
    const k = kernelOf(pack({ rogue_ai: rogue }), [ROGUE_KIND, ...FEATURES])
    const off = (...tags: string[]) => { const s = makeState(); s.rules.contentOff = tags; return s }
    const has = (state: GameState, id: string) => ids(fragmentsFor(k, state)).includes(id)
    expect(has(off(), 'en_ev_spot')).toBe(true)
    expect(has(off('ai:本台'), 'en_ev_spot')).toBe(false)
    expect(has(off('ai:本台'), 'en_ev_mic')).toBe(false)
    expect(has(off('暴露'), 'en_ev_spot')).toBe(false)
    // 寫流竄 AI 的 id 本身沒有用（有 rogue_ai 內容時看 filter 與 tag）
    expect(has(off('npc_spotlight'), 'en_ev_spot')).toBe(true)
    // 查不到 rogue_ai 的 source 退回看 id（例：npc_oath 沒有那一筆）
    expect(has(off('npc_oath'), 'en_ev_steward')).toBe(false)
    expect(has(off('ai:媽咪'), 'en_ev_blanket')).toBe(false)
    expect(has(off('ai:媽咪'), 'en_ev_steward')).toBe(true)
  })

  it('enemy_pick 不挑碎片（一般的內海程式照挑）：碎片是園區與海域自己指名的', () => {
    const k = kernelOf()
    expect(pickCandidates(k, { faction: 'none', grade: 4, rank: 'minion', field: 'net' })).toEqual(['en_plain_prog'])
    expect(pickCandidates(k, { faction: 'none', grade: 4, rank: 'elite', field: 'net' })).toEqual([])
    // 現實本來就不挑程式
    expect(pickCandidates(k, { faction: 'none', grade: 4, rank: 'minion' })).toEqual([])
  })

  it('沒有 enemy 這個內容種類是空清單', () => {
    const k = createKernel([])
    expect(fragmentsFor(k, makeState())).toEqual([])
  })
})

// ===================================================================================================================
// 四、記號（W79）
// ===================================================================================================================

describe('規則表 mark_rule', () => {
  it('預設：縛解開 1 點、灌 ×1.5、挑 −2 最少 1、疊 1 層、範 +3、染 +1；資料可以蓋掉，壞的整筆忽略，格式不對載不進來', () => {
    const k = kernelOf()
    expect(markRules(k)).toEqual(DEFAULT_MARK_RULES)
    expect(DEFAULT_MARK_RULES).toEqual({ bind: { unbind_ap: 1 }, pour: { mult: 1.5 }, tease: { load: 2, min: 1 }, stack: { layers: 1 }, area: { load: 3 }, taint: { sink: 1 } })
    const k2 = kernelOf(pack({ mark_rule: [{ id: 'default', area: { load: 5 }, pour: { mult: 2 } }] }))
    expect(markRules(k2).area.load).toBe(5)
    expect(markRules(k2).pour.mult).toBe(2)
    expect(markRules(k2).tease).toEqual({ load: 2, min: 1 })
    expect(() => kernelOf(pack({ mark_rule: [{ id: 'default', area: { load: 'x' } }] }))).toThrow(/area\.load 要是 0～30 的整數/)
    expect(() => kernelOf(pack({ mark_rule: [{ id: 'default', burn: {} }] }))).toThrow(/burn：沒有這個記號/)
    expect(() => kernelOf(pack({ mark_rule: [{ id: 'default', tease: { mystery: 1 } }] }))).toThrow(/tease\.mystery：沒有這個欄位/)
  })
})

describe('〔縛〕bind', () => {
  it('命中的人得到狀態 mark_bind（行動點回復 −1、不能換位、標了是誰綁的）；沒命中不會', () => {
    const w = world(['en_ev_blanket'])
    expect(strike(w, { natural: 1 }).hit).toBe(false)
    expect(isMarkBound(w.ally(1))).toBe(false)
    const before = new BattleRun(w.k, w.state, w.state.battle!).mods('ap_regen', w.ally(1)).reduce((s, p) => s + p.value, 0)
    expect(strike(w).hit).toBe(true)
    const a1 = w.ally(1)
    expect(isMarkBound(a1)).toBe(true)
    expect(a1.statuses.find((s) => s.id === MARK_BIND)!.by).toBe('f1')
    // 行動點回復 −1（資料的 mods）、不能換位（核心的 no_move）
    const run = new BattleRun(w.k, w.state, w.state.battle!)
    expect(run.mods('ap_regen', a1).reduce((s, p) => s + p.value, 0)).toBe(before - 1)
    expect(isMarkBound(w.ally(2))).toBe(false)
  })

  it('被縛的人不能換位（MOVE 擋下，原因是狀態）', () => {
    const w = world(['en_ev_blanket'])
    strike(w)
    const a1 = w.ally(1)
    w.state.battle!.turn = w.state.battle!.order.indexOf('a1')
    a1.ap.now = a1.ap.max
    a1.control = 'player'
    const run = new BattleRun(w.k, w.state, w.state.battle!)
    expect(run.cannotMove(a1)).toBe(true)
    expect(run.cannotMove(w.ally(2))).toBe(false)
    const move = battleOptions(w.k, w.state)!.actions.find((x) => x.id === MOVE)
    expect(move).toBeDefined()
    expect((move!.targets ?? []).length).toBeGreaterThan(0)
    expect((move!.targets ?? []).every((t) => t.blocks.join('').includes('不能換位'))).toBe(true)
  })

  it('解開方式一：打倒（退出）綁他的那個敵人，束縛一起鬆開；別的敵人綁的不受影響', () => {
    const w = world(['en_ev_blanket', 'en_ev_blanket'])
    strike(w)
    // f2 也綁了 a2
    const r2 = fixDice(new BattleRun(w.k, w.state, w.state.battle!), dice())
    r2.attack(w.foe(2), w.ally(2), { natural: 15, spend: 0 })
    expect(isMarkBound(w.ally(1)) && isMarkBound(w.ally(2))).toBe(true)
    new BattleRun(w.k, w.state, w.state.battle!).setOut(w.foe(1), 'down')
    expect(isMarkBound(w.ally(1))).toBe(false)
    expect(isMarkBound(w.ally(2))).toBe(true)
  })

  it('解開方式二：隊友花 1 行動點在相鄰時用 net.unbind（icon unbind）；不相鄰、沒被綁住、解自己都不行，原因寫出來', () => {
    const w = world(['en_ev_blanket'])
    const b = w.state.battle!
    // 沒有人被綁：圓環上不列
    b.turn = b.order.indexOf('a2')
    w.ally(2).ap.now = w.ally(2).ap.max
    w.ally(2).control = 'player'
    expect(battleOptions(w.k, w.state)!.actions.map((x) => x.id)).not.toContain(NET_UNBIND)
    expect(w.k.battle.actionsFor('net').find((d) => d.id === NET_UNBIND)).toMatchObject({ icon: 'unbind', modes: ['net'], group: 'tactic', target: 'ally' })
    expect(w.k.battle.actionsFor('meat').map((d) => d.id)).not.toContain(NET_UNBIND)

    strike(w)
    expect(isMarkBound(w.ally(1))).toBe(true)
    // a2（第 2 格，和 a1 相鄰）可以解；a3（第 4 格）不相鄰
    const opt = battleOptions(w.k, w.state)!.actions.find((x) => x.id === NET_UNBIND)!
    expect(opt).toBeDefined()
    const targets = Object.fromEntries((opt.targets ?? []).map((t) => [(t.target as { unit: string }).unit, t.blocks]))
    expect(targets.a1).toEqual([])
    expect(targets.a3!.length).toBeGreaterThan(0)

    const apBefore = w.ally(2).ap.now
    const draft = battleAct(w.k, w.state, { action: NET_UNBIND, target: { unit: 'a1' } })
    const state = (draft.changes.find((c) => c.op === 'battle') as unknown as { state: GameState['battle'] }).state!
    expect(state.units.a1!.statuses.some((s) => s.id === MARK_BIND)).toBe(false)
    expect(state.units.a2!.ap.now).toBe(apBefore - markRules(w.k).bind.unbind_ap)
    expect(draft.outcome.summary).toContain('解開了束縛')
  })

  it('不相鄰的隊友解不開（BattleBlocked）、自己不能解自己、沒被綁住的不能解', () => {
    const w = world(['en_ev_blanket'])
    strike(w, { target: 'a3' })
    expect(isMarkBound(w.ally(3))).toBe(true)
    const b = w.state.battle!
    // a2 在第 2 格、a3 在第 4 格：不相鄰
    b.turn = b.order.indexOf('a2')
    w.ally(2).ap.now = w.ally(2).ap.max
    w.ally(2).control = 'player'
    expect(() => battleAct(w.k, w.state, { action: NET_UNBIND, target: { unit: 'a3' } })).toThrow(BattleBlocked)
    expect(() => battleAct(w.k, w.state, { action: NET_UNBIND, target: { unit: 'a2' } })).toThrow(BattleBlocked)
    expect(() => battleAct(w.k, w.state, { action: NET_UNBIND, target: { unit: 'a1' } })).toThrow(/沒有被綁住/)
    // 被綁的人自己
    b.turn = b.order.indexOf('a3')
    w.ally(3).ap.now = w.ally(3).ap.max
    w.ally(3).control = 'player'
    expect(() => battleAct(w.k, w.state, { action: NET_UNBIND, target: { unit: 'a3' } })).toThrow(BattleBlocked)
  })

  it('沒有 mark_bind 狀態的資料：縛不做事、不丟錯（功能的警告會列出來）', () => {
    const noStatus = pack({ battle_status: [] })
    const w = world(['en_ev_blanket'], { pack: noStatus })
    expect(strike(w).hit).toBe(true)
    expect(isMarkBound(w.ally(1))).toBe(false)
    const k = kernelOf(noStatus)
    const text = netcombatFeature.warnings!(k).join('\n')
    expect(text).toContain('en_ev_blanket 的構裝 wrap 帶了 bind 記號，但 battle_status 裡沒有 mark_bind')
    expect(text).toContain('mark_tease')
    expect(netcombatFeature.warnings!(kernelOf())).toEqual([])
  })
})

describe('〔灌〕pour', () => {
  it('這一擊的感載 ×1.5（兩次同樣的骰面比：沒有記號與有〔灌〕）', () => {
    const none = world(['en_ev_blanket'])
    strike(none, { marks: [] })
    const pour = world(['en_ev_blanket'])
    strike(pour, { marks: ['pour'] })
    const base = none.ally(1).load!.now
    const got = pour.ally(1).load!.now
    expect(base).toBeGreaterThan(4)
    expect(got).toBeGreaterThan(base)
    expect(Math.abs(got - base * 1.5)).toBeLessThanOrEqual(1)
  })

  it('只管這一擊：下一擊沒有記號就恢復；規則表的倍率可以蓋掉', () => {
    const w = world(['en_ev_blanket'])
    strike(w, { marks: ['pour'] })
    const first = w.ally(1).load!.now
    w.ally(1).load!.now = 0
    strike(w, { marks: [] })
    const second = w.ally(1).load!.now
    expect(second).toBeLessThan(first)
    const x2 = world(['en_ev_blanket'], { pack: pack({ mark_rule: [{ id: 'default', pour: { mult: 2 } }] }) })
    strike(x2, { marks: ['pour'] })
    expect(Math.abs(x2.ally(1).load!.now - second * 2)).toBeLessThanOrEqual(1)
  })
})

describe('〔挑〕tease', () => {
  it('這一擊的感載少 2（和沒有記號的比）；目標得到狀態 mark_tease：到他下一次攻擊，命中 −1', () => {
    const none = world(['en_ev_blanket'])
    strike(none, { marks: [] })
    const tease = world(['en_ev_blanket'])
    strike(tease, { marks: ['tease'] })
    const diff = none.ally(1).load!.now - tease.ally(1).load!.now
    expect(diff).toBeGreaterThanOrEqual(1)
    expect(diff).toBeLessThanOrEqual(3)
    const a1 = tease.ally(1)
    expect(a1.statuses.find((s) => s.id === MARK_TEASE)!.by).toBe('f1')
    const hit = (u: BattleUnit) => new BattleRun(tease.k, tease.state, tease.state.battle!).mods('hit', u).reduce((s, p) => s + p.value, 0)
    expect(hit(a1)).toBe(hit(tease.ally(2)) - 1)
    // 他下一次攻擊（命中與否都算）之後恢復
    const r = fixDice(new BattleRun(tease.k, tease.state, tease.state.battle!), dice())
    r.attack(a1, tease.foe(1), { natural: 15, spend: 0 })
    expect(a1.statuses.some((s) => s.id === MARK_TEASE)).toBe(false)
    expect(hit(a1)).toBe(hit(tease.ally(2)))
  })

  it('最少 1：傷害骰打出來扣完是 0，感載照樣加 1', () => {
    const w = world(['en_ev_spot'])
    const f = w.foe(1)
    // 一顆骰、骰面 1、沒有加值：raw = 1 − 2 → 0
    f.weapons[0]!.dice = 1
    f.weapons[0]!.flat = 0
    const r = strike(w, { dice: [1, ...dice()] })
    expect(r.hit).toBe(true)
    expect(w.ally(1).load!.now).toBe(markRules(w.k).tease.min)
    // 規則表把 min 調成 3
    const w3 = world(['en_ev_spot'], { pack: pack({ mark_rule: [{ id: 'default', tease: { load: 2, min: 3 } }] }) })
    w3.foe(1).weapons[0]!.dice = 1
    w3.foe(1).weapons[0]!.flat = 0
    strike(w3, { dice: [1, ...dice()] })
    expect(w3.ally(1).load!.now).toBe(3)
  })

  it('沒命中沒有任何效果', () => {
    const w = world(['en_ev_spot'])
    expect(strike(w, { natural: 1 }).hit).toBe(false)
    expect(w.ally(1).load!.now).toBe(0)
    expect(w.ally(1).statuses.some((s) => s.id === MARK_TEASE)).toBe(false)
  })
})

describe('〔疊〕stack', () => {
  it('這一擊把目標灌到過載時多疊一層餘韻（過載本身疊的一層加上多疊的一層）', () => {
    const base = world(['en_ev_blanket'])
    base.ally(1).load!.now = base.ally(1).load!.max - 1
    strike(base, { marks: [] })
    expect(base.ally(1).layers).toBe(1)
    const w = world(['en_ev_blanket'])
    w.ally(1).load!.now = w.ally(1).load!.max - 1
    strike(w, { marks: ['stack'] })
    expect(w.ally(1).layers).toBe(2)
    // 規則表的層數
    const three = world(['en_ev_blanket'], { pack: pack({ mark_rule: [{ id: 'default', stack: { layers: 2 } }] }) })
    three.ally(1).load!.now = three.ally(1).load!.max - 1
    three.ally(1).layersMax = 5
    strike(three, { marks: ['stack'] })
    expect(three.ally(1).layers).toBe(3)
  })

  it('沒有過載就不疊；不超過承受層數；不是這一擊造成的過載（下一擊）也不算', () => {
    const calm = world(['en_ev_blanket'])
    strike(calm, { marks: ['stack'] })
    expect(calm.ally(1).layers).toBe(0)
    const capped = world(['en_ev_blanket'])
    capped.ally(1).layersMax = 1
    capped.ally(1).load!.now = capped.ally(1).load!.max - 1
    strike(capped, { marks: ['stack'] })
    expect(capped.ally(1).layers).toBe(1)
    // 沒有記號的下一擊造成的過載不多疊
    const w = world(['en_ev_blanket'])
    strike(w, { marks: ['stack'] })
    w.ally(1).load!.now = w.ally(1).load!.max - 1
    strike(w, { marks: [] })
    expect(w.ally(1).layers).toBe(1)
  })
})

describe('〔範〕area', () => {
  it('對方每個還站著的人各 +3 感載，各自結算（敏感度照各人的）；打倒的人不算', () => {
    const w = world(['en_ev_choir'])
    w.ally(2).sensitivity = 100
    w.ally(3).sensitivity = 0
    strike(w)
    const solo = world(['en_ev_choir'])
    strike(solo, { marks: [] })
    const hitOnly = solo.ally(1).load!.now
    // 被打中的 a1：這一擊（和沒有記號的一樣）再加範圍的 3
    expect(w.ally(1).load!.now).toBe(hitOnly + 3)
    // a2：3 × (0.75 + 100/200) = 3.75 → 4；a3：3 × 0.75 = 2.25 → 2
    expect(w.ally(2).load!.now).toBe(4)
    expect(w.ally(3).load!.now).toBe(2)
    // 退出的人不加
    const out = world(['en_ev_choir'])
    new BattleRun(out.k, out.state, out.state.battle!).setOut(out.ally(3), 'down')
    strike(out)
    expect(out.ally(2).load!.now).toBe(3)
    expect(out.ally(3).load!.now).toBe(0)
    // 沒命中就沒有
    const miss = world(['en_ev_choir'])
    strike(miss, { natural: 1 })
    expect([1, 2, 3].map((i) => miss.ally(i).load!.now)).toEqual([0, 0, 0])
  })

  it('範圍的感載一個人一次、規則表可以改數字；過載算在那個人身上', () => {
    const w = world(['en_ev_choir'], { pack: pack({ mark_rule: [{ id: 'default', area: { load: 6 } }] }) })
    w.ally(2).load!.now = w.ally(2).load!.max - 1
    strike(w)
    expect(w.ally(2).layers).toBe(1)
    expect(w.ally(2).load!.now).toBe(0)
    expect(w.ally(3).load!.now).toBe(6)
  })
})

describe('〔染〕taint', () => {
  const MAPS = { m1: { ext: { taint: true } }, m2: { ext: {} } }
  /** 同一個擊，沒有〔染〕時沉溺是多少（快感傷害自己的 +1）。 */
  const baseSink = (o: WorldOpts = {}): number => {
    const w = world(['en_ev_blanket'], o)
    strike(w, { marks: [] })
    return sinkOf(w.ally(1))
  }

  it('地圖實例有 ext.taint 時命中的人沉溺 +1（在快感傷害自己的 +1 之上）', () => {
    const base = baseSink()
    const w = world(['en_ev_blanket'], { origin: { net: { map: 'm1' } }, maps: MAPS })
    strike(w, { marks: ['taint'] })
    expect(sinkOf(w.ally(1))).toBe(base + 1)
  })

  it('沒有 ext.taint 的地圖（或沒有地圖、沒有連結）不生效', () => {
    const base = baseSink()
    for (const o of [{ origin: { net: { map: 'm2' } }, maps: MAPS }, { origin: { net: { map: 'nowhere' } }, maps: MAPS }, { maps: MAPS }, { origin: { net: {} }, maps: MAPS }] as WorldOpts[]) {
      const w = world(['en_ev_blanket'], o)
      strike(w, { marks: ['taint'] })
      expect(sinkOf(w.ally(1)), JSON.stringify(o)).toBe(base)
    }
    // ext.taint 不是 true（寫成 'yes'）也不算
    const w = world(['en_ev_blanket'], { origin: { net: { map: 'm3' } }, maps: { m3: { ext: { taint: 'yes' } } } })
    strike(w, { marks: ['taint'] })
    expect(sinkOf(w.ally(1))).toBe(base)
  })

  it('走 run.gainSink：sink.before 的倍率與夾值照算（倍率先乘後夾），block 擋得下', () => {
    const base = baseSink()
    const handler = (fn: (out: { mul(m: number): void; capAt(c: number): void; block?: boolean }, amount: number) => void): Feature => ({
      id: 'test_sink_before',
      install(k) { k.battle.on('sink.before', 'test_sink_before', ({ out, amount, by }) => { if (by) fn(out as never, amount) }) },
    })
    const sinkWith = (fn: Parameters<typeof handler>[0], marks: string[]): number => {
      const w = world(['en_ev_blanket'], { features: [...FEATURES, handler(fn)], origin: { net: { map: 'm1' } }, maps: MAPS })
      strike(w, { marks })
      return sinkOf(w.ally(1))
    }
    // 倍率 ×3：快感傷害自己的 +1 變 3，染的 +1 也變 3
    expect(sinkWith((out) => out.mul(3), [])).toBe(3)
    expect(sinkWith((out) => out.mul(3), ['taint'])).toBe(6)
    // 一次最多 2：每一筆各自夾在 2
    expect(sinkWith((out) => { out.mul(3); out.capAt(2) }, ['taint'])).toBe(4)
    // 擋下（定力）：染的那 +1 沒有加，快感傷害自己的 +1 也被擋
    expect(sinkWith((out) => { out.block = true }, ['taint'])).toBe(0)
    expect(base).toBeGreaterThanOrEqual(0)
  })

  it('規則表的數字、對沒命中沒有作用', () => {
    const w = world(['en_ev_blanket'], { pack: pack({ mark_rule: [{ id: 'default', taint: { sink: 3 } }] }), origin: { net: { map: 'm1' } }, maps: MAPS })
    strike(w, { marks: ['taint'] })
    const base = baseSink()
    expect(sinkOf(w.ally(1))).toBe(base + 3)
    const miss = world(['en_ev_blanket'], { origin: { net: { map: 'm1' } }, maps: MAPS })
    strike(miss, { marks: ['taint'], natural: 1 })
    expect(sinkOf(miss.ally(1))).toBe(0)
  })
})

describe('記號的總合', () => {
  it('一件構裝帶好幾個記號：都各自套（縛、挑、範、染一起）', () => {
    const w = world(['en_ev_blanket'], { origin: { net: { map: 'm1' } }, maps: { m1: { ext: { taint: true } } } })
    strike(w, { marks: ['bind', 'tease', 'area', 'taint'] })
    expect(isMarkBound(w.ally(1))).toBe(true)
    expect(w.ally(1).statuses.some((s) => s.id === MARK_TEASE)).toBe(true)
    expect(w.ally(2).load!.now).toBe(3)
    expect(w.ally(3).load!.now).toBe(3)
    expect(sinkOf(w.ally(1))).toBeGreaterThanOrEqual(2)
  })

  it('標「主」的碎片：每一件構裝都帶 taint（DATA 的示意與測試資料）；用資料裡的構裝打，染生效', () => {
    for (const id of ['en_ev_steward', 'en_ev_shawl', 'en_ev_cloak', 'en_ev_cook', 'en_ev_concierge']) {
      const e = resolveEnemy(kernelOf().content, id)
      expect(fragmentOf(e)!.lord, id).toBe(true)
      expect(e.constructs!.every((c) => c.marks?.includes('taint')), id).toBe(true)
    }
    const w = world(['en_ev_steward'], { origin: { net: { map: 'm1' } }, maps: { m1: { ext: { taint: true } } } })
    const base = world(['en_ev_steward'])
    strike(w, { wield: 1 })
    strike(base, { wield: 1, marks: ['pour'] })
    expect(sinkOf(w.ally(1))).toBe(sinkOf(base.ally(1)) + 1)
  })

  it('沒有記號的構裝（一般的蕾絲、一般的程式）完全照舊；現實的戰鬥不理記號', () => {
    const w = world(['en_plain_prog'])
    const f = w.foe(1)
    expect(f.weapons.every((x) => x.ext?.marks === undefined)).toBe(true)
    expect(strike(w).hit).toBe(true)
    expect(isMarkBound(w.ally(1))).toBe(false)
    expect(w.ally(2).load!.now).toBe(0)
  })

  it('玩家的構裝攻擊對敵人不套記號（記號只在敵人的構裝上）', () => {
    const w = world(['en_plain_prog'])
    const a1 = w.ally(1)
    a1.weapons[0]!.ext = { marks: ['area', 'bind'] }
    const r = fixDice(new BattleRun(w.k, w.state, w.state.battle!), dice())
    // 我方打敵方：範會對「對方每個人」加感載——這裡驗證的是記號寫在我方武器上也只對對方做事、不會傷到自己人
    r.attack(a1, w.foe(1), { natural: 15, spend: 0 })
    expect(w.ally(2).load!.now).toBe(0)
    expect(w.ally(3).load!.now).toBe(0)
  })
})
