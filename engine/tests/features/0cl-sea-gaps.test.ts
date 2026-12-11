// 0cl（dev/work/0cl-sea-gaps.md）：內海缺口裡「設計書寫了、資料沒轉」的部分。不變式 2882。
// 1. 牆外事件的旗標：過牆立的是 story:wall_crossed（DATA 14.7 的世界旗標；wreck、deep 的 FLAG_WALL），條件逐字比對，
//    LURE_EVENTS 寫成 wall_crossed 的 29 件（wa_col_*、wa_ako_firstsight）永遠不會出現。改成 story:wall_crossed。
// 2. QUESTS「開頭的說明」寫了由哪一件群落事件、哪一個選項開線，LURE 那一件卻沒有 start_quest 的九條：補上。
// 3. DEFEAT_EVENTS 三件 polluted（沉船帶、深海、黑蕾絲）與兩件釘線（夜鶯、伊甸園）的 default 登場只寫在句子裡，轉換器讀不到，成人場景找不到 $a／$b；
//    tags 那一行把「不用 pc_unwilling」也當成標籤。改寫成轉換器讀得懂的寫法。
// 4. 群落事件的 $a.quest（wa_col_welcome 敲門）：npcs 的 director.role 把流竄 AI 的殼 npc_<x> 答成牠的線（S6 的前半）。
// 讀正式包；總指揮重建資料包之前，用環境變數 CPP_0CL_PACK 指到暫存包驗（同一份測試）。

import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { Game } from '../../src'
import type { Change, ReportDraft } from '../../src'
import { RULES_PACK } from '../../data'
import { allFeatures } from '../../src/features'
import { buildCreationReport, creationLimits } from '../../src/features/creation'
import type { CreationDraft } from '../../src/features/creation'
import { chooseOption, eligibleEvents, eventView, roleAttrs, scopeOf } from '../../src/features/director'
import { FLAG_WALL } from '../../src/features/wreck'
import { FLAG_WALL as DEEP_FLAG_WALL } from '../../src/features/deep/model'

type Rec = Record<string, any>
vi.setConfig({ testTimeout: 180_000, hookTimeout: 180_000 })

const PACK_PATH = process.env.CPP_0CL_PACK ?? fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url))
const PACK = JSON.parse(readFileSync(PACK_PATH, 'utf8')) as { content: Record<string, Rec[]> }
const C = PACK.content
const byId = (kind: string): Map<string, Rec> => new Map((C[kind] ?? []).map((e) => [e.id as string, e]))
const EVENTS = byId('event')
const QUESTS = byId('quest')
const optionsOf = (e: Rec): Rec[] => (e.options ?? e.versions?.default?.options ?? []) as Rec[]

/** 一份結構裡的每一個物件（深度優先）。 */
function* nodes(v: unknown): Generator<Rec> {
  if (Array.isArray(v)) for (const x of v) yield* nodes(x)
  else if (v && typeof v === 'object') {
    yield v as Rec
    for (const x of Object.values(v)) yield* nodes(x)
  }
}
const startQuests = (v: unknown): string[] => [...nodes(v)].filter((n) => n.kind === 'start_quest').map((n) => n.quest as string)

// ---------------------------------------------------------------------------------------------------------------
// 1. 旗標的鍵
// ---------------------------------------------------------------------------------------------------------------

/** 渡口與群落的事件：設計書寫「過過牆」的 29 件。 */
const WALL_EVENTS = [
  'wa_ako_firstsight', 'wa_col_welcome', 'wa_col_mommy_thorn', 'wa_col_sis_tail', 'wa_col_excuse_yours', 'wa_col_treat_ledger', 'wa_col_everyone_choir', 'wa_col_silk_web',
  'wa_col_lock_door', 'wa_col_signet_brush', 'wa_col_onair_show', 'wa_col_hush_quiet', 'wa_col_haze_fog', 'wa_col_roam_newissue', 'wa_col_onemore_feast', 'wa_col_hands_bath',
  'wa_col_curio_unfinished', 'wa_col_awoo_chase', 'wa_col_either_mirrors', 'wa_col_july_shoot', 'wa_col_unit07_hiss', 'wa_col_maid_atelier_tea', 'wa_col_encore_show',
  'wa_col_lounge_outlaw', 'wa_col_paladin_purify', 'wa_col_justice_rescue', 'wa_col_absolve_confess', 'wa_col_xian_firstsight', 'wa_col_stay',
] as const

describe('0cl 過牆的旗標', () => {
  it('引擎立的是 story:wall_crossed（沉船帶與深海同一個鍵）', () => {
    expect(FLAG_WALL).toBe('story:wall_crossed')
    expect(DEEP_FLAG_WALL).toBe(FLAG_WALL)
  })

  it('整份資料包沒有任何條件寫沒有前綴的 wall_crossed（條件逐字比對，少了 story: 永遠不成立）', () => {
    const bad: string[] = []
    for (const [kind, list] of Object.entries(C)) {
      if (!Array.isArray(list)) continue
      for (const e of list) for (const n of nodes(e)) if (n.kind === 'flag' && n.key === 'wall_crossed') bad.push(`${kind}/${e.id}`)
    }
    expect(bad).toEqual([])
  })

  it('29 件牆外的事件都要 story:wall_crossed', () => {
    for (const id of WALL_EVENTS) {
      const e = EVENTS.get(id)
      expect(e, id).toBeDefined()
      const keys = [...nodes(e!.requires)].filter((n) => n.kind === 'flag').map((n) => n.key)
      expect(keys, id).toContain(FLAG_WALL)
    }
  })
})

// ---------------------------------------------------------------------------------------------------------------
// 2. 群落事件開哪一條線（QUESTS 各條的「開頭的說明」）
// ---------------------------------------------------------------------------------------------------------------

interface Link { event: string; option: string; quest: string; in?: string[]; notIn?: string[] }
/** 原本就接上的 11 條（照舊）。 */
const LINKED: Link[] = [
  { event: 'wa_col_treat_ledger', option: 'o2', quest: 'rg_treat' },
  { event: 'wa_col_lock_door', option: 'o3', quest: 'rg_lock' },
  { event: 'wa_col_signet_brush', option: 'o2', quest: 'rg_signet', in: ['success'], notIn: ['fail'] },
  { event: 'wa_col_roam_newissue', option: 'o3', quest: 'rg_roam' },
  { event: 'wa_col_hands_bath', option: 'o3', quest: 'rg_hands' },
  { event: 'wa_col_either_mirrors', option: 'o3', quest: 'rg_either' },
  { event: 'wa_col_maid_atelier_tea', option: 'o4', quest: 'rg_atelier' },
  { event: 'wa_col_encore_show', option: 'o3', quest: 'rg_encore' },
  { event: 'wa_col_paladin_purify', option: 'o4', quest: 'rg_paladin' },
  { event: 'wa_col_absolve_confess', option: 'o3', quest: 'rg_absolve' },
  { event: 'wa_col_xian_firstsight', option: 'o3', quest: 'rg_firstsight' },
]
/** 0cl 補轉的 9 條（QUESTS 寫了那一件、那一個選項；LURE 沒寫 start_quest）。 */
const ADDED: Link[] = [
  { event: 'wa_col_everyone_choir', option: 'o1', quest: 'rg_everyone', in: ['critical', 'success', 'fail', 'fumble'] }, // 站進去過（不論結果）
  { event: 'wa_col_silk_web', option: 'o4', quest: 'rg_silk', in: ['any'] }, // 走進線裡
  { event: 'wa_col_excuse_yours', option: 'o2', quest: 'rg_yours', in: ['any'] }, // 告訴過牠
  { event: 'wa_col_onair_show', option: 'o1', quest: 'rg_onair', in: ['critical', 'success', 'fail', 'fumble'] }, // 上過節目（不論結果）
  { event: 'wa_col_hush_quiet', option: 'o1', quest: 'rg_hush', in: ['success'], notIn: ['fail'] }, // 聽完過（笑出聲就沒聽完）
  { event: 'wa_col_haze_fog', option: 'o3', quest: 'rg_haze', in: ['any'] }, // 跟著霧走過
  { event: 'wa_col_roam_newissue', option: 'o1', quest: 'rg_newissue', in: ['any'] }, // 當過模特兒
  { event: 'wa_col_onemore_feast', option: 'o2', quest: 'rg_onemore', in: ['any'] }, // 讓她用嘴服侍你
  { event: 'wa_col_onemore_feast', option: 'o3', quest: 'rg_onemore', in: ['any'] }, // 換你用嘴服侍她的那一個選項
  { event: 'wa_col_awoo_chase', option: 'o1', quest: 'rg_awoo', in: ['critical', 'success'], notIn: ['fail', 'fumble'] }, // 跑贏的那一次
]

describe('0cl 群落事件接上任務線', () => {
  for (const l of [...LINKED, ...ADDED]) {
    it(`${l.event} 的 ${l.option} 開 ${l.quest}`, () => {
      const e = EVENTS.get(l.event)
      expect(e, l.event).toBeDefined()
      const o = optionsOf(e!).find((x) => x.id === l.option)
      expect(o, `${l.event}.${l.option}`).toBeDefined()
      expect(startQuests(o!.outcomes)).toContain(l.quest)
      for (const b of l.in ?? []) expect(startQuests(o!.outcomes[b]), `${l.event}.${l.option}.${b}`).toContain(l.quest)
      for (const b of l.notIn ?? []) expect(startQuests(o!.outcomes[b]), `${l.event}.${l.option}.${b}`).not.toContain(l.quest)
    })
  }

  it('事件的 start_quest 指到的線都在、都是流竄 AI 的線（rogue 開頭）', () => {
    for (const id of WALL_EVENTS) {
      for (const q of startQuests(EVENTS.get(id))) {
        if (q.startsWith('$')) continue
        expect(QUESTS.has(q), `${id} → ${q}`).toBe(true)
        expect(QUESTS.get(q)!.start?.kind, `${id} → ${q}`).toBe('rogue')
      }
    }
  })

  it('有事件直接開線的流竄 AI 線至少 20 條（原本 11 條）', () => {
    const lines = new Set<string>()
    for (const e of C.event ?? []) for (const q of startQuests(e)) if (q.startsWith('rg_')) lines.add(q)
    expect(lines.size).toBeGreaterThanOrEqual(20)
  })
})

// ---------------------------------------------------------------------------------------------------------------
// 3. polluted 戰敗事件的登場與標籤
// ---------------------------------------------------------------------------------------------------------------

describe('0cl polluted 戰敗事件', () => {
  const DEFEATS = byId('defeat_event')
  for (const id of ['df_polluted_deep', 'df_polluted_imprint', 'df_polluted_blacklace']) {
    it(`${id}：default 有 $a（第二段的成人場景與 affinity 用到他）`, () => {
      const e = DEFEATS.get(id)!
      expect(e, id).toBeDefined()
      const roles = (e.cast ?? []).map((c: Rec) => c.role)
      expect(roles).toContain('a')
      const used = JSON.stringify(e.versions.default)
      expect(used).toContain('$a')
    })
    it(`${id}：tags 只有真的標籤（沒有「不用」的 pc_unwilling、代號與場景的簡寫）`, () => {
      const tags = (DEFEATS.get(id)!.tags ?? []) as string[]
      expect(tags).not.toContain('pc_unwilling')
      for (const t of tags) expect(t, id).not.toMatch(/[\s$<]|^gate:|^nature:/)
    })
  }
  // 同一種寫法的兩件網內戰敗事件（釘線）：default 的 $b 只寫在句子裡
  for (const id of ['df_pinned_nightingale', 'df_pinned_eden']) {
    it(`${id}：default 有 $b（成人場景的圈子用到他），tags 沒有代號`, () => {
      const e = DEFEATS.get(id)!
      expect(e, id).toBeDefined()
      expect((e.cast ?? []).map((c: Rec) => c.role)).toEqual(expect.arrayContaining(['a', 'b']))
      expect(JSON.stringify(e.versions.default)).toContain('$b')
      for (const t of (e.tags ?? []) as string[]) expect(t, id).not.toMatch(/\$/)
    })
  }
})

// ---------------------------------------------------------------------------------------------------------------
// 4. 引擎裡：過牆之後群落事件抽得到；$a.quest 答得出流竄 AI 的線
// ---------------------------------------------------------------------------------------------------------------

const ATTRS = ['body', 'reflex', 'intellect', 'charm', 'resolve', 'tech'] as const
function draftFor(g: Game): CreationDraft {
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
  const o = g.k.content.get('origin', 'hive') as { favor?: { choose_one?: string[] } } | undefined
  const favor = o?.favor?.choose_one?.[0]
  return { name: '露', gender: 'female', age: 24, origin: 'hive', ...(favor ? { originChoice: { favor } } : {}), attrPick, attrBonus, skills: {}, perks: [] } as CreationDraft
}

function packGame(seed: number): Game {
  const g = new Game({ features: allFeatures(), content: [{ id: 'rules', content: RULES_PACK.content }, { id: 'base', content: C }] as never, strict: true, ai: { ai: 0 } } as never)
  g.newGame({ seed, setup: (state, k) => buildCreationReport(k, state, draftFor(g)) })
  for (let i = 0; i < 20 && eventView(g.k, g.state); i++) {
    const o = eventView(g.k, g.state)!.options.find((x) => !x.locked)
    if (!o) break
    g.commit(chooseOption(g.k, g.state, o.id))
  }
  return g
}

const setFlag = (g: Game, key: string): void => {
  g.commit({ kind: 'system', action: 'test.setup', location: {}, party: [], timeline: [], changes: [{ op: 'flag', key, value: true } as Change], outcome: { result: 'ok', summary: '測試用的提交。' } } satisfies ReportDraft)
}

/** 渡口的觸發點 colony 帶的 where（features/colony 的 ferry.ts）。 */
const FERRY_WHERE = { site: 'ns_wall_ferry', wall: true, ais: [] as string[] }

describe('0cl 引擎裡', () => {
  let g: Game
  beforeAll(() => { g = packGame(1) })

  it('還沒過牆：走進渡口抽不到牆外的事件；過了牆（story:wall_crossed）抽得到；寫了 where 的分地點（0ct，SPEC-0cl 決定 7）', () => {
    const scope = scopeOf(g.k, 'rogue_ai')!
    expect(scope).toBeDefined()
    const ids = (where: Record<string, unknown> = FERRY_WHERE): string[] => eligibleEvents(g.k, g.state, scope, 'colony', { where }).map((e) => e.id)
    expect(ids()).not.toContain('wa_col_stay')
    expect(ids()).not.toContain('wa_col_welcome')
    setFlag(g, FLAG_WALL)
    expect(g.state.flags[FLAG_WALL]).toBe(true)
    expect(ids()).toContain('wa_col_stay')   // 沒寫 where：每個群落都抽得到
    // 寫了 where 的只在那裡：wa_col_welcome 在門町（關係軸），wa_ako_firstsight 只在無燈海
    expect(ids()).not.toContain('wa_col_welcome')
    expect(ids()).not.toContain('wa_ako_firstsight')
    expect(ids({ axis: 'relation', site: 'ns_colony_relation' })).toContain('wa_col_welcome')
    expect(ids({ axis: 'relation', site: 'ns_colony_relation' })).not.toContain('wa_ako_firstsight')
    expect(ids({ site: 'ns_colony_abyss', deep: true })).toContain('wa_ako_firstsight')
    expect(ids({ site: 'ns_colony_abyss', deep: true })).not.toContain('wa_col_welcome')
  })

  it('$a.quest：每一位流竄 AI 的殼 npc_<x> 都答得出牠的線（npcs 回答 director.role）', () => {
    const rogues = (C.rogue_ai ?? []) as Rec[]
    expect(rogues.length).toBe(42)
    for (const r of rogues) {
      const line = [...QUESTS.values()].find((q) => q.start?.kind === 'rogue' && q.start?.rogue === r.id)
      expect(line, String(r.id)).toBeDefined()
      const npc = `npc_${String(r.id).replace(/^ai_/, '')}`
      const answers = g.k.hooks.run('director.role', { state: g.state, actor: npc }).map((x) => (x.result as Rec | undefined)?.quest)
      expect(answers, npc).toContain(line!.id)
    }
  })

  it('wa_col_welcome 開起來：沒有關係軸標籤時門裡是媽咪，$a.quest 換成 rg_mommy（S6：代號換得到；開不開得了看那條線開頭的條件）', () => {
    g.launch('event', { event: 'wa_col_welcome' })
    expect(eventView(g.k, g.state)).toBeTruthy()
    expect(Object.hasOwn(g.state.actors, 'npc_hearthside')).toBe(true)
    expect(roleAttrs(g.k, g.state, { a: 'npc_hearthside' })['a.quest']).toBe('rg_mommy')
  })
})
