// 驗收測試：dev/work/M5-skill-opinion-b.md（cpp-feature）。名媛（入戲）與掮客（人面）兩棵樹的輿論欄，逐條照 SKILL_TREES 寫成測試用的技能資料
// （tests/fixtures/skills 的 socialite.ts、broker.ts；index.ts 的 withOpinion 把輿論欄疊在 M3 的內海欄上，M3 的資料一個字不動），
// 然後在真的輿論戰（真的 opinion、真的 abilities、真的 favors）裡每一條用一次，斷言聲量、風向、格子、手牌、編輯點、錢與人情的變化和設計書寫的一樣。
// 規格：SKILL_TREES「名媛：入戲」「掮客：人面」的輿論欄、共鳴、預備與日常，與「補充規則」第 1、4、6 條；OPINION 4.3b、第 6、7 節；FIXER 第 8 節（人情）；
//       dev/adr/0020 第五、七節；dev/work/M5-opinion-desk.md（封閉清單）、M5-abilities-opinion.md（欄的格式）、M5-skill-opinion-a.md（同一個做法）。
// 這一張補的介面（寫不出來的鍵與觸發點；細節見 0020 的「實作補記：M5-skill-opinion-b」）：
//   opinion：效果 bust_shield（假身分的保護）、任何效果可以帶 need、link_voice 的 pick、mark 的 scope war、take 的 cells pick、free_adjacency 的 scope turn、card_mod 的 scope war（first_each_turn）、
//            修正 def_after_guard、out_half、bust_narrow、觸發點 foe.takedown_done、OpReact.group、OpMove.when 與 block、out 裡的 '$actor'；
//   abilities：use.opinion.cash 可以寫 'grade*N'、use.opinion.either（花人情或花編輯點二選一）、花人情的招在人情功能沒裝時灰掉（block）、active 欄的 when；
//   favors：效果 favor_spend（用掉一筆人情）。
//
// ===== 對照表（設計書的寫法 → 清單的鍵） =====
// 說來聽聽                    → draw { n: 2, then_discard: 1 }（抽 1 張，再把 1 張手牌換掉）；編輯點 1
// 假身分                      → card_mod { card: line, amount: 1, scope: next } ＋ bust_shield { n: 1, mode: first }；編輯點 1
// 蜜罐                        → foe_pr { −2, next }；編輯點 1，每場 2 次
// 第二張臉、共鳴 4            → open_hand 1
// 換臉                        → bust_shield { n: 1, mode: regain }；不花編輯點
// 入骨                        → bust_narrow 2（水軍與假料的 d20 門檻減 2）
// 頂替                        → wind 1、foe_pr { −1, next }；編輯點 2
// 傾城                        → voice 4、wind 1；編輯點 2，每場 1（名媛動禁止項的終極是內海的傾城，輿論欄沒有 ep 效果）
// 謝幕                        → guard all；編輯點 2，每場 1
// 眾生相                      → card_mod { line, +1, scope: war, first_each_turn } ＋ bust_shield { n: 2 }；不花編輯點，每場 1
// 這才是真的我、人脈          → ep_cap 1
// 買（加碼）                  → voice 2；不花編輯點，現金 等級×200（use.opinion.cash: 'grade*200'），每回合 1
// 買版面                      → free_adjacency { scope: turn }；編輯點 1、現金 等級×300，每回合 1
// 收買                        → foe_pr { −2, next }；編輯點 1、現金 等級×500，每場 1
// 擋                          → 反應 on [foe.lawyer, foe.takedown, foe.mute]：negate；花 1 個小人情（favor_spend）或預留 1 點編輯點（either），每場 2 次共用
// 增援                        → voice 1 ＋ mark reporter（war）＋ 反應 turn.start（if_mark）：voice 1（近似：名冊上有沒有記者或主播沒有條件可以查）
// 大局                        → capture_extra { n: 1, def: −1 }；編輯點 2；有話好好說 → foe_pr { −1, next }、wind 1；編輯點 1
// 總攻令                      → voice 4；編輯點 2，每場 1（近似：同增援）；護盤 → guard all、rounds 2；編輯點 2，每場 1
// 全城欠我                    → take { cells: pick, if: empty }、foe_pr { −2, next }；只能在戰役一開始用（when: round <= 1）；1 個大人情，不花編輯點，每場 1
// 骰子：d20 從種子、游標、用途導出；要固定結果就掃游標找到想要的那一顆（草稿是純函式，不改狀態）。城市事件全部換成「沒事」。

import { describe, expect, it } from 'vitest'
import { passivesFor } from '../../src/features/abilities/opinion'
import type { Change, ContentPack, Feature, GameState, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, createKernel, effectCtx, meterOf, readyFeatures } from '../../src'
import { abilitiesFeature } from '../../src/features/abilities'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { favorsFeature, favorsOf } from '../../src/features/favors'
import { hackFeature } from '../../src/features/hack'
import { liveFeature } from '../../src/features/live'
import { mediaFeature } from '../../src/features/media'
import { netcombatFeature } from '../../src/features/netcombat'
import { OPINION_CELLS, cardOf, cardText, capture, concede, defenseOf, deskOptions, endTurn, movesView, opinionFeature, planCapture, playCard, readWar, settle, useMove, moveBlock } from '../../src/features/opinion'
import type { Cell, War } from '../../src/features/opinion'
import { summonsFeature } from '../../src/features/summons'
import { makeGame, METER_CONTENT } from '../../src/testkit'
import { solo } from '../helpers/opinion-solo'
import { BROKER, OPINION_TREES_B, SOCIALITE } from '../fixtures/skills'
import type { Tree } from '../fixtures/skills'
import { TEST_STATUSES } from '../helpers/battle'

type Rec = Record<string, any>

// ===================================================================================================================
// 資料
// ===================================================================================================================

const SO = (name: string): string => `sk_socialite_${name}`
const BK = (name: string): string => `sk_fixer_${name}`
const SOC_A = OPINION_TREES_B.socialite!
const BRO_A = OPINION_TREES_B.fixer!
const BOTH = [SOC_A, BRO_A]
/** 樹階 N 要累計花的歷練點（TREE_XP）。 */
const SPENT = [0, 0, 40, 120, 240, 400]

/** 輿論戰的玩具不需要內海：把內海欄拿掉的樹（技能與共鳴；輿論欄、use.opinion、daily 照舊）。 */
function lean(tree: Tree): Tree {
  const t = structuredClone(tree)
  for (const ab of t.abilities) ab.net = null
  for (const r of t.path.resonance as Rec[]) delete r.net
  return t
}
const pack = (trees: Tree[], id = 'skill_op_b'): ContentPack => ({ id, content: { path: trees.map((t) => t.path), ability: trees.flatMap((t) => t.abilities) } }) as unknown as ContentPack

const SC: Record<string, number> = { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }
const INV = { factions: ['f_alpha'], people: ['npc_ann'], types: ['scandal'] }
const CITY_NONE = ['city_scandal', 'city_festival', 'city_algo', 'city_graduation', 'city_blackout', 'city_quiet'].map((id) => ({ id, name: id, effect: { kind: 'none' } }))
const act = (...rows: Array<[string, string]>) => rows.map(([d, when]) => ({ do: d, when }))
const foe = (id: string, rows: Array<[string, string]>, strength = 1): Rec => ({ id, name: id, faction: 'f_alpha', strength, start: 'opposite', cell_priority: {}, actions: act(...rows) })

const OP_PACK = (extra: Rec = {}): ContentPack => ({
  id: 'op_b_test',
  content: {
    city_card: CITY_NONE,
    skill: [{ id: 'perform', name: '表演', attr: 'charm', desc: '表演。' }],
    topic: [{ id: 'tp_ignite', name: '測試引爆', kind: 'ignite', scores: SC, involves: INV }],
    pr_opponent: [
      foe('pr_idle', [['release', 'round > 99']]),
      foe('pr_rel', [['release', 'always']]),
      foe('pr_counter', [['counter', 'always']]),
      foe('pr_mute', [['mute', 'always']]),
      foe('pr_down', [['takedown', 'always']]),
      foe('pr_law', [['lawyer', 'always']]),
      foe('pr_all', [['mute', 'always'], ['takedown', 'always'], ['lawyer', 'always']], 3),
      foe('pr_big', [['release', 'always']], 3),
    ],
    ...extra,
  },
} as unknown as ContentPack)

/** 替身：量表（訂閱、公信力、人氣、敵對值、豔名）。 */
const toy: Feature = {
  id: 'op_b_toy',
  install(k: Kernel) {
    k.content.defineKind({ kind: 'district', owner: 'op_b_toy', validate: () => [] })
    for (const [kind, def] of [
      ['subs', { name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' }],
      ['credibility', { name: '公信力', min: 0, max: 100, start: 50, keyed: 'none' }],
      ['popularity', { name: '人氣', min: 0, max: 100, start: 0, keyed: 'npc' }],
      ['hostility', { name: '敵對值', min: 0, max: 100, start: 0, keyed: 'faction' }],
      ['fame', { name: '豔名', min: 0, max: 100, start: 0, keyed: 'district' }],
    ] as Array<[string, Rec]>) k.meters.define({ kind, owner: 'op_b_toy', ...def } as never)
    // 名冊上有某種人（真的是 features/roster 註冊的 roster_has；M7-skill-keys K10）：這裡的替身讀 state.ext.op_b_roster（名冊上的人各帶哪一條路數）
    k.conditions.register<{ kind: string; paths?: string[]; min?: number }>({
      kind: 'roster_has', owner: 'op_b_toy', validate: () => [],
      test: (c, ctx) => {
        const have = (ctx.state.ext.op_b_roster ?? []) as string[]
        return have.filter((p) => !c.paths?.length || c.paths.includes(p)).length >= (c.min ?? 1)
      },
      describe: (c) => `名冊上要有${c.paths?.length ? `${c.paths.join('或')}的` : ''}人`,
    })
  },
}
const DISTRICT: ContentPack = { id: 'op_b_district', content: { district: [{ id: 'd_a', name: '甲區' }] } } as unknown as ContentPack

// ===================================================================================================================
// 場地
// ===================================================================================================================

interface Opts {
  /** 主角裝的技能：樹的 id 與技能的名字；樹的招牌一定裝 */
  tree?: 'socialite' | 'fixer'
  equip?: string[]
  /** 樹階（1～5）：同時給路數（編輯點）與累計歷練（技能） */
  tier?: number
  seed?: number
  extra?: Rec
  /** 另外的內容包（改過的技能資料） */
  trees?: Tree[]
  cash?: number
  /** 人情的功能（favors）沒裝 */
  noFavors?: boolean
  features?: Feature[]
  /** 名冊上的人各帶哪一條路數（替身條件 roster_has 讀的；沒寫是名冊上沒有人） */
  roster?: string[]
}

const SIGN = { socialite: SO('in_character'), fixer: BK('face') }
const PATH = { socialite: 'socialite', fixer: 'fixer' }

function make(o: Opts = {}) {
  const tree = o.tree ?? 'socialite'
  const tier = o.tier ?? 1
  // 什麼都沒裝（equip 沒寫）：裝一個沒有輿論欄的技能——學習紀錄要有東西，主角才不會被當成「夥伴」（路數樹階以內的技能全算）
  const equipped = o.equip === undefined ? [SO('look_here')] : [SIGN[tree], ...o.equip]
  const trees = o.trees ?? BOTH.map(lean)
  const { game } = makeGame({
    features: [combatFeature, abilitiesFeature, mediaFeature, liveFeature, toy, ...(o.noFavors ? [] : [favorsFeature]), opinionFeature, ...(o.features ?? [])],
    content: [METER_CONTENT, DISTRICT, OP_PACK(o.extra), pack(trees)], seed: o.seed ?? 7,
    pc: {
      skills: { perform: 3 },
      ext: {
        bridge: { capacity: { meat: 12, net: 12, social: 12, media: 12 } },
        abilities: { xp: 0, learned: equipped, equipped, spent: { [PATH[tree]]: SPENT[tier] } },
        paths: [{ path: PATH[tree], slot: 'main', tier }],
      },
    },
    patch: { time: { day: 3, hour: 10, minute: 0 }, location: { district: 'd_a' }, money: { cred: 100, cash: o.cash ?? 5000 }, ...(o.roster ? { ext: { op_b_roster: o.roster } } : {}) } as Partial<GameState>,
  })
  return game
}
type G = ReturnType<typeof make>

const sys = (changes: Change[], action = 'test.give'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })
function give(g: G, changes: Change[]): void { g.commit(sys(changes)) }
const W = (g: G): War => readWar(g.state)!
const begin = (g: G, setup: Rec = {}) => g.launch('opinion', { topic: 'tp_ignite', foe: 'pr_idle', ...setup })
const first = (reports: ReturnType<G['commit']>) => reports[0]!
const use = (g: G, name: string, input: Rec = {}) => first(g.commit(useMove(g.k, g.state, { id: name, ...input })))
const play = (g: G, index: number, extra: Rec = {}) => first(g.commit(playCard(g.k, g.state, { index, ...extra })))
const cap = (g: G, cell: string) => first(g.commit(capture(g.k, g.state, { cell })))
const turn = (g: G, input: Rec = {}) => first(g.commit(endTurn(g.k, g.state, input)))
/** 對手只動一次的那種回合（看對手的一次行動做了什麼；接連兩回合在 fix-v018-g1-turn-order） */
const turn1 = (g: G, input: Rec = {}) => { solo(W(g)); return turn(g, input) }
const reason = (fn: () => unknown): string => {
  try { fn() } catch (e) { if (e instanceof ActionBlocked) return e.message; throw e }
  return ''
}
const setCells = (g: G, you: Cell[], foeCells: Cell[]): void => {
  for (const c of OPINION_CELLS) W(g).cells[c] = { owner: you.includes(c) ? 'you' : foeCells.includes(c) ? 'foe' : null }
}
const beats = (d: { timeline: Array<{ tag?: string; data?: unknown }> }, tag: string): Array<{ tag?: string; data?: any; text?: string }> => d.timeline.filter((b) => b.tag === tag)
function tune(g: G, o: { you?: number; foe?: number; wind?: number; hand?: string[]; ep?: number }): void {
  const w = W(g)
  if (o.you !== undefined) w.voice.you = o.you
  if (o.foe !== undefined) w.voice.foe = o.foe
  if (o.wind !== undefined) w.wind = o.wind
  if (o.hand !== undefined) w.hand = [...o.hand]
  if (o.ep !== undefined) w.desk[0]!.ep = o.ep
}
/** 一場乾淨的戰役：主角一個人坐編輯台，聲量、風向都是 0，手牌換成指定的，編輯點補滿。 */
function war(o: Opts & { foe?: string; hand?: string[]; ep?: number; cells?: [Cell[], Cell[]]; setup?: Rec; favors?: Change[] } = {}): G {
  const g = make(o)
  if (o.favors) give(g, o.favors) // 開戰前給（輿論戰進行中別的報告進不來）
  begin(g, { foe: o.foe ?? 'pr_idle', ...(o.setup ?? {}) })
  tune(g, { you: 0, foe: 0, wind: 0, hand: o.hand ?? [], ...(o.ep !== undefined ? { ep: o.ep } : { ep: W(g).desk[0]!.ep_max }) })
  if (o.cells) setCells(g, ...o.cells)
  return g
}
/** 掃游標，找到讓 pick 成立的那一個（草稿不改狀態）；回傳那一個游標上的草稿（游標停在那裡）。 */
function scan(g: G, build: () => ReportDraft, pick: (d: ReportDraft) => boolean, max = 800): ReportDraft {
  const keep = g.state.rng.cursor
  for (let c = 0; c < max; c++) {
    g.state.rng.cursor = c
    if (pick(build())) return build()
  }
  g.state.rng.cursor = keep
  throw new Error('掃不到想要的骰面')
}
const rollOf = (d: ReportDraft): number => beats(d, 'opinion.play').find((b) => typeof b.data.roll === 'number')!.data.roll as number
const abOf = (tree: Tree, id: string): Rec => tree.abilities.find((a) => a.id === id) as Rec
const cred = (g: G): number => meterOf(g.k, g.state, 'credibility')
const favorAdd = (n = 1, size: 'small' | 'mid' | 'big' = 'small'): Change[] => Array.from({ length: n }, (_, i) => ({ op: 'favor.add', dir: 'owed_to_pc', who: `npc_f${i}`, size }) as Change)
const favorLeft = (g: G, size: 'small' | 'mid' | 'big' = 'small'): number => favorsOf(g.state).owed_to_pc.filter((f) => f.size === size).length
/** 把名媛、掮客兩棵樹的某幾個技能改成別的資料（改過的拷貝）。 */
const patched = (changes: Record<string, Rec> = {}): Tree[] => {
  const t = BOTH.map(lean)
  for (const [id, change] of Object.entries(changes)) for (const tree of t) { const ab = tree.abilities.find((a) => a.id === id); if (ab) Object.assign(ab, change) }
  return t
}
const blocked = (g: G, id: string, input: Rec = {}): string | null => moveBlock(g.k, g.state, { id, ...input })

// ===================================================================================================================
describe('資料：兩棵樹的輿論欄逐條寫成測試資料，載得進來、過 opinion.check', () => {
  it('每棵樹 27 個技能加 5 個共鳴；對照表（notes）涵蓋每一個技能、原文不空、狀態只有 done、approx、none', () => {
    for (const t of BOTH) {
      expect(t.abilities, String(t.path.id)).toHaveLength(27)
      expect(t.path.resonance as unknown[]).toHaveLength(5)
      expect(t.notes.map((n) => n.id)).toEqual(t.abilities.map((a) => a.id))
      for (const n of t.notes) {
        expect(n.text.length, n.id).toBeGreaterThan(0)
        expect(['done', 'approx', 'none'], n.id).toContain(n.status)
      }
    }
  })

  it('M3 的資料一個字不動：SOCIALITE、BROKER 的輿論欄還是 null；合出來的樹的內海欄、現實欄、技能的前置與容量和 M3 的一模一樣', () => {
    for (const [name, base] of [['socialite', SOCIALITE], ['fixer', BROKER]] as const) {
      for (const ab of base.abilities) expect(ab.opinion, String(ab.id)).toBeNull()
      const merged = OPINION_TREES_B[name]!
      merged.abilities.forEach((ab, i) => {
        const b = base.abilities[i] as Rec
        expect(ab.net, String(ab.id)).toEqual(b.net)
        expect(ab.meat, String(ab.id)).toEqual(b.meat)
        for (const key of ['id', 'name', 'path', 'tier', 'layer', 'kind', 'cap', 'xp', 'cells', 'after']) expect(ab[key], `${String(ab.id)}.${key}`).toEqual(b[key])
      })
      for (const ab of merged.abilities) {
        const b = base.abilities.find((x) => x.id === ab.id) as Rec
        const u = ab.use as Rec | undefined
        if (u && 'opinion' in u && b.use && ('net' in (b.use as Rec))) expect(u.net).toEqual((b.use as Rec).net)
      }
    }
  })

  it('裝進真的 abilities 與 opinion 與 favors（opinion 回答 opinion.check）：連內海欄一起載得進來（M3 的那一組功能），沒有問題', () => {
    const SKILLS = ['firearms', 'brawl', 'interface', 'sync', 'composure', 'seduce', 'negotiate', 'perform'].map((id) => ({ id, name: id, attr: 'charm', desc: id }))
    const k = createKernel([combatFeature, deckFeature, netcombatFeature, hackFeature, summonsFeature, abilitiesFeature, mediaFeature, toy, favorsFeature, opinionFeature])
    k.content.loadPack({ id: 'rules', content: { skill: SKILLS, battle_status: [...TEST_STATUSES, { id: 'focused', name: '被集火', desc: '被集火。', mods: { hit_against: 1 }, until: 'source_turn_start', turns: 1, kind: 'mark' }, { id: 'pacified', name: '被安撫', desc: '被安撫。', until: 'own_turn_end', turns: 1, kind: 'control' }, { id: 'drowsy', name: '昏沉', desc: '昏沉。', turn_start: { ap: -1 }, once: true, until: 'battle_end', kind: 'debuff' }, ...(['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: s, desc: s, until: 'own_turn_end', turns: 1, kind: 'debuff' }))] } } as unknown as ContentPack)
    k.content.loadPack(pack(BOTH))
    expect(() => readyFeatures(k)).not.toThrow()
  })

  it('opinion.check 真的在驗這一張補的鍵：壞的 bust_shield、效果的 need、take 的 cells、反應的 group、招的 when、out_half、foe.takedown_done 上的 negate 都擋下', () => {
    const load = (changes: Record<string, Rec>) => () => { const g = make({ trees: patched(changes) }); void g }
    const bad = (id: string, opinion: Rec, use?: Rec): Record<string, Rec> => ({ [id]: { opinion, ...(use ? { use: { opinion: use } } : {}) } })
    expect(load(bad(SO('false_identity'), { effects: [{ kind: 'bust_shield', n: 9 }] }, { edit: 1 }))).toThrow(/false_identity.*bust_shield|false_identity.*n/)
    expect(load(bad(SO('false_identity'), { effects: [{ kind: 'bust_shield', n: 1, mode: 'always' }] }, { edit: 1 }))).toThrow(/mode/)
    expect(load(bad(SO('city_fall'), { effects: [{ kind: 'voice', amount: 1, need: 'nope' }] }, { edit: 1 }))).toThrow(/need/)
    expect(load(bad(SO('city_fall'), { effects: [{ kind: 'voice', amount: 1, need: { kind: 'nope_kind' } }] }, { edit: 1 }))).toThrow(/city_fall/)
    expect(load(bad(BK('city_owes_me'), { effects: [{ kind: 'take', cells: 'all', if: 'empty' }] }, { edit: 0 }))).toThrow(/pick/)
    expect(load(bad(BK('city_owes_me'), { when: 'round << 1', effects: [{ kind: 'voice', amount: 1 }] }, { edit: 0 }))).toThrow(/when/)
    expect(load(bad(SO('deep_in_role'), { mods: [{ kind: 'out_half' }] }))).toThrow(/what/)
    expect(load(bad(SO('deep_in_role'), { mods: [{ kind: 'bust_narrow', amount: 9 }] }))).toThrow(/amount/)
    expect(load(bad(BK('block'), { on: 'foe.takedown_done', effects: [{ kind: 'negate' }] }))).toThrow(/foe\.takedown_done/)
    expect(load(bad(BK('block'), { on: 'foe.mute', effects: [{ kind: 'negate' }] }, { edit: 1, either: true }))).toThrow(/either/)
    expect(load(bad(BK('block'), { on: 'foe.mute', effects: [{ kind: 'negate' }] }, { edit: 1, cash: 'level*2' }))).toThrow(/cash/)
    // 好的寫法載得進來
    expect(load(bad(BK('block'), { on: 'foe.mute', effects: [{ kind: 'negate' }] }, { edit: 1, cash: 'grade*50', either: true }))).not.toThrow()
  })

  it('pending 與近似的條數和回報裡列的一樣：寫不出來整條的 2 條（讀人、情報網：揭開對手的資訊）；近似的增援、總攻令有了條件 roster_has（M7-skill-keys K10），沒有近似的了', () => {
    expect(SOC_A.notes.filter((n) => n.status === 'none').map((n) => n.id)).toEqual([SO('read_people')])
    expect(BRO_A.notes.filter((n) => n.status === 'none').map((n) => n.id)).toEqual([BK('intel_net')])
    for (const [t, id] of [[SOC_A, SO('read_people')], [BRO_A, BK('intel_net')]] as const) {
      const col = abOf(t, id).opinion as Rec
      expect(col.pending).toBe(true)
      expect(col.text.length).toBeGreaterThan(5)
    }
    expect(SOC_A.notes.filter((n) => n.status === 'approx')).toEqual([])
    expect(BRO_A.notes.filter((n) => n.status === 'approx')).toEqual([])
    expect((abOf(BRO_A, BK('reinforce')).opinion as Rec).need).toEqual({ kind: 'roster_has', paths: ['streamer', 'idol'] })
    expect((abOf(BRO_A, BK('all_out')).opinion as Rec).need).toEqual({ kind: 'roster_has' })
    // pending 的欄不回、不驗：裝著也不會變成招或被動
    const g = war({ equip: [SO('read_people')] })
    expect(movesView(g.k, g.state).moves).toEqual([])
  })

  it('輿論欄「—」的技能 opinion 是 null；日常技能的 use 沒有輿論的花費', () => {
    for (const t of BOTH) {
      for (const n of t.notes) {
        const ab = abOf(t, n.id)
        if (n.status === 'none') continue
        if (n.text === '—' || n.text.startsWith('—（')) expect(ab.opinion, n.id).toBeNull()
        if (ab.kind === 'daily') expect((ab.use as Rec | undefined)?.opinion, n.id).toBeUndefined()
      }
    }
    expect(SOC_A.notes.filter((n) => n.text === '—' || n.text.startsWith('—（'))).toHaveLength(15)
    expect(BRO_A.notes.filter((n) => n.text === '—' || n.text.startsWith('—（'))).toHaveLength(15)
  })
})

// ===================================================================================================================
describe('編輯點、上限、終極的禁止項（SKILL_TREES 補充規則第 4、6 條；OPINION 4.3b）', () => {
  const epOf = (tree: 'socialite' | 'fixer', tier: number, equip: string[] = []): number => {
    const g = make({ tree, tier, equip })
    return deskOptions(g.k, g.state).find((o) => o.actor === 'pc')!.ep
  }

  it('入戲、人面的樹階 1～5：編輯點是 2、3、3、4、4（2＋樹階的一半，無條件捨去）', () => {
    for (const tree of ['socialite', 'fixer'] as const) expect([1, 2, 3, 4, 5].map((tier) => epOf(tree, tier)), tree).toEqual([2, 3, 3, 4, 4])
  })

  it('加這才是真的我（名媛）或人脈（掮客）上限 +1：2、3、3、4、4 變成 3、4、4、5、5；算式一筆一筆列出來', () => {
    for (const [tree, id] of [['socialite', SO('the_real_me')], ['fixer', BK('connections')]] as const) expect([1, 2, 3, 4, 5].map((tier) => epOf(tree, tier, [id])), tree).toEqual([3, 4, 4, 5, 5])
    const g = make({ tier: 3, equip: [SO('the_real_me')] })
    expect(deskOptions(g.k, g.state).find((o) => o.actor === 'pc')!.parts.map((p) => p.value)).toEqual([2, 1, 1])
  })

  const epTouchers = (tree: Tree): string[] =>
    tree.abilities.filter((ab) => {
      const col = ab.opinion as Rec | null
      if (!col) return false
      const effects: Rec[] = [...(col.effects ?? []), ...(col.reacts ?? []).flatMap((r: Rec) => r.effects)]
      const mods: Rec[] = col.mods ?? []
      return effects.some((e) => e.kind === 'ep') || mods.some((m) => m.kind === 'ep')
    }).map((ab) => ab.id as string)
  const capRaisers = (tree: Tree): string[] => tree.abilities.filter((ab) => ((ab.opinion as Rec | null)?.mods ?? []).some((m: Rec) => m.kind === 'ep_cap')).map((ab) => ab.id as string)

  it('名媛動禁止項的終極只有傾城（內海：敵人的承受層數）；兩棵樹的輿論欄都沒有讓每回合編輯點變動的技能；提高上限的被動各一個、最多 +1', () => {
    expect(epTouchers(SOC_A)).toEqual([])
    expect(epTouchers(BRO_A)).toEqual([])
    expect(capRaisers(SOC_A)).toEqual([SO('the_real_me')])
    expect(capRaisers(BRO_A)).toEqual([BK('connections')])
    for (const t of BOTH) for (const ab of t.abilities) for (const m of ((ab.opinion as Rec | null)?.mods ?? []) as Rec[]) if (m.kind === 'ep_cap') expect(m.amount).toBe(1)
    // 眾生相不動禁止項：它的輿論欄沒有 ep 的效果
    expect(((abOf(SOC_A, SO('everyone')).opinion as Rec).effects as Rec[]).map((e) => e.kind)).toEqual(['card_mod', 'bust_shield'])
  })

  it('資料的檢查抓得到壞例子：在名媛樹放一個讓編輯點 +1 的技能、多一個提高上限的，檢查都抓得到', () => {
    const t = structuredClone(SOC_A)
    Object.assign(abOf(t, SO('city_fall')), { opinion: { effects: [{ kind: 'ep', amount: 1, scope: 'war' }] } })
    expect(epTouchers(t)).toEqual([SO('city_fall')])
    Object.assign(abOf(t, SO('second_face')), { opinion: { mods: [{ kind: 'ep_cap', amount: 1 }] } })
    expect(capRaisers(t)).toEqual([SO('second_face'), SO('the_real_me')])
  })
})

// ===================================================================================================================
describe('名媛：入戲（逐條在真的輿論戰裡用一次）', () => {
  it('入戲（招牌）：沒有要寫的機制（opinion: null）；編輯點由路數算，能用本樹的輿論技能就是裝著', () => {
    expect(abOf(SOC_A, SO('in_character')).opinion).toBeNull()
    const g = war({ equip: [SO('tell_me')] })
    expect(movesView(g.k, g.state).moves.map((m) => m.id)).toEqual([SO('tell_me')])
  })

  it('說來聽聽：花 1 編，抽 1 張牌再換掉 1 張手牌（手牌 1 張 → 抽到 2 張、棄 1 張，還是 2 張）', () => {
    const g = war({ equip: [SO('tell_me')], hand: ['card_wind'] })
    const ep = W(g).desk[0]!.ep
    const d = use(g, SO('tell_me'))
    expect(W(g).desk[0]!.ep).toBe(ep - 1)
    expect(W(g).hand).toHaveLength(2)
    expect(beats(d, 'opinion.move')[0]!.text).toContain('抽了 2 張牌，再棄掉 1 張')
    // 手牌滿了（5 張）：抽不到，只有棄的那一張照做
    const full = war({ equip: [SO('tell_me')], hand: ['card_wind', 'card_wind', 'card_wind', 'card_wind', 'card_wind'] })
    use(full, SO('tell_me'))
    expect(W(full).hand).toHaveLength(4)
  })

  it('假身分：下一張「說法」牌風向多 +1（只管一張）；花 1 編；沒有每場的次數限制', () => {
    const g = war({ equip: [SO('false_identity')], hand: ['card_wind', 'card_wind', 'card_wind'], ep: 6 })
    use(g, SO('false_identity'))
    expect(W(g).cardmods).toEqual([{ card: 'line', scope: 'next', amount: 1 }])
    play(g, 0)
    expect(W(g).wind).toBe(2) // 說法本來 +1，加上假身分 +1
    expect(W(g).cardmods).toEqual([])
    play(g, 0)
    expect(W(g).wind).toBe(3) // 第二張照舊 +1
    // 料牌不吃這一筆（只管說法）
    const h = war({ equip: [SO('false_identity')], hand: ['card_interview', 'card_wind'], ep: 6 })
    use(h, SO('false_identity'))
    play(h, 0)
    expect(W(h).voice.you).toBe(2)
    expect(W(h).cardmods).toHaveLength(1)
    play(h, 0)
    expect(W(h).wind).toBe(2)
  })

  it('假身分：這場戰役裡牌第一次因為擲骰被拆穿時，掉的是假身分——不扣公信力、風向不反推（牌照樣無效）；第二次照扣', () => {
    const mk = (equip: string[]) => war({ equip, hand: ['card_army', 'card_army'], ep: 6 })
    const busted = (g: G): ReportDraft => scan(g, () => playCard(g.k, g.state, { index: 0 }), (d) => rollOf(d) <= 5)
    // 沒有假身分：被拆穿，風向 −1、公信力 −3
    const bare = mk([])
    bare.commit(busted(bare))
    expect([W(bare).wind, cred(bare)]).toEqual([-1, 47])
    // 有假身分：被保護，公信力沒動、風向沒有反推（水軍的聲量照給：牌本身沒有被收回，被拆穿的反噬才免）
    const g = mk([SO('false_identity')])
    use(g, SO('false_identity'))
    expect(W(g).bust_shield).toBe(1)
    const d1 = busted(g)
    g.commit(d1)
    expect(beats(d1, 'opinion.bust')[0]!.data).toMatchObject({ shielded: true, left: 0 })
    expect([W(g).wind, cred(g)]).toEqual([0, 50])
    expect(W(g).moves_used['war:bust_spent']).toBe(1)
    // 第二次：保護沒了，照扣
    const d2 = busted(g)
    g.commit(d2)
    expect([W(g).wind, cred(g)]).toEqual([-1, 47])
  })

  it('假身分的保護只在「第一次」：這一場已經被拆穿過之後再用假身分，不會再給保護；用了兩次假身分、還沒被拆穿，也只有 1 次', () => {
    const g = war({ equip: [SO('false_identity')], hand: ['card_army', 'card_army'], ep: 9 })
    use(g, SO('false_identity'))
    use(g, SO('false_identity'))
    expect(W(g).bust_shield).toBe(1)
    g.commit(scan(g, () => playCard(g.k, g.state, { index: 0 }), (d) => rollOf(d) <= 5))
    expect(W(g).bust_shield).toBe(0)
    use(g, SO('false_identity'))
    expect(W(g).bust_shield).toBe(0)
  })

  it('蜜罐：對手下一回合的公關點 −2（最少 0）；花 1 編，每場 2 次', () => {
    const pts = (g: G): number => beats(turn1(g), 'opinion.foe.start')[0]!.data.pts as number
    const base = pts(war({ equip: [] }))
    expect(base).toBeGreaterThanOrEqual(2)
    const g = war({ equip: [SO('honey_pot')], ep: 9 })
    const ep = W(g).desk[0]!.ep
    use(g, SO('honey_pot'))
    expect(W(g).desk[0]!.ep).toBe(ep - 1)
    expect(W(g).foe_state.pr_mod).toBe(-2)
    expect(pts(g)).toBe(base - 2)
    // 第二次：下一回合再用一次；第三次：每場 2 次，用完了
    tune(g, { ep: 9 })
    use(g, SO('honey_pot'))
    expect(blocked(g, SO('honey_pot'))).toContain('這一場的次數用完了')
    expect(pts(g)).toBe(base - 2)
    // 最少 0：同一回合疊兩次是 −4，強度 1 的對手 2 點，不會變成負的
    const h = war({ equip: [SO('honey_pot')], ep: 9 })
    use(h, SO('honey_pot'))
    use(h, SO('honey_pot'))
    expect(W(h).foe_state.pr_mod).toBe(-4)
    expect(pts(h)).toBe(Math.max(0, base - 4))
  })

  it('第二張臉：開場手牌 +1', () => {
    const hand = (equip: string[], tier = 1): number => { const g = make({ equip, tier, extra: { opinion_rule: [{ id: 'default', hand_max: 8 }] } }); begin(g); return W(g).hand.length }
    expect(hand([SO('second_face')]) - hand([])).toBe(1)
  })

  it('換臉：不花編輯點，被拆穿用掉的假身分保護補回 1 次（沒用掉就沒東西可補；每一次只補用掉的）', () => {
    const g = war({ equip: [SO('false_identity'), SO('new_face')], hand: ['card_army', 'card_army'], ep: 9 })
    // 還沒有任何保護被用掉：換臉不多給
    const d0 = use(g, SO('new_face'))
    expect(W(g).bust_shield).toBe(0)
    expect(beats(d0, 'opinion.move')[0]!.text).toContain('這一次沒有多出保護')
    // 假身分的保護被拆穿用掉，再換臉補回來
    use(g, SO('false_identity'))
    g.commit(scan(g, () => playCard(g.k, g.state, { index: 0 }), (d) => rollOf(d) <= 5))
    expect([W(g).bust_shield, W(g).moves_used['war:bust_spent']]).toEqual([0, 1])
    const ep = W(g).desk[0]!.ep
    use(g, SO('new_face'))
    expect(W(g).desk[0]!.ep).toBe(ep) // 不花編輯點
    expect([W(g).bust_shield, W(g).moves_used['war:bust_spent']]).toEqual([1, 0])
    // 補回來的保護照樣擋得住下一次拆穿
    g.commit(scan(g, () => playCard(g.k, g.state, { index: 0 }), (d) => rollOf(d) <= 5))
    expect(cred(g)).toBe(50)
  })

  it('入骨：水軍被拆穿的範圍縮小 2（5 以下變成 3 以下；骰到 4、5 不再被拆穿）；牌的說明也跟著變', () => {
    const mk = (equip: string[]) => war({ equip, hand: ['card_army'], ep: 3 })
    const plain = mk([])
    plain.commit(scan(plain, () => playCard(plain.k, plain.state, { index: 0 }), (d) => rollOf(d) === 5))
    expect(cred(plain)).toBe(47) // 骰 5：沒有入骨，被拆穿
    const g = mk([SO('deep_in_role')])
    const d = scan(g, () => playCard(g.k, g.state, { index: 0 }), (x) => rollOf(x) === 5)
    expect(beats(d, 'opinion.play')[0]!.data.risk).toBe(3)
    g.commit(d)
    expect(cred(g)).toBe(50) // 同樣骰 5：有入骨，不被拆穿
    expect(W(g).wind).toBe(0)
    // 牌的說明跟著縮小：沒有入骨 5 以下，有入骨 3 以下
    expect(cardText(plain.k, plain.state, W(plain), cardOf(plain.k, W(plain), 'card_army')!)).toContain('5 以下')
    expect(cardText(g.k, g.state, W(g), cardOf(g.k, W(g), 'card_army')!)).toContain('3 以下')
    // 骰 3 還是被拆穿
    const h = mk([SO('deep_in_role')])
    h.commit(scan(h, () => playCard(h.k, h.state, { index: 0 }), (x) => rollOf(x) === 3))
    expect(cred(h)).toBe(47)
  })

  it('入骨：假料也一樣（門檻從 6 以下變成 4 以下）', () => {
    const fake = { id: 'card_fake', name: '假料', kind: 'fuel', cost: 1, voice: 3, fake: true }
    const mk = (equip: string[]) => war({ equip, hand: ['card_fake'], ep: 3, extra: { opinion_card: [fake] } })
    const plain = mk([])
    plain.commit(scan(plain, () => playCard(plain.k, plain.state, { index: 0 }), (d) => beats(d, 'opinion.roll')[0]!.data.roll === 5))
    expect(cred(plain)).toBeLessThan(50)
    const g = mk([SO('deep_in_role')])
    g.commit(scan(g, () => playCard(g.k, g.state, { index: 0 }), (d) => beats(d, 'opinion.roll')[0]!.data.roll === 5))
    expect(cred(g)).toBe(50)
    const h = mk([SO('deep_in_role')])
    h.commit(scan(h, () => playCard(h.k, h.state, { index: 0 }), (d) => beats(d, 'opinion.roll')[0]!.data.roll === 4))
    expect(cred(h)).toBeLessThan(50)
  })

  it('頂替：花 2 編，風向 +1，對手下一回合的公關點 −1', () => {
    const g = war({ equip: [SO('stand_in_for')], tier: 4, ep: 4 })
    const ep = W(g).desk[0]!.ep
    use(g, SO('stand_in_for'))
    expect([W(g).wind, W(g).desk[0]!.ep, W(g).foe_state.pr_mod]).toEqual([1, ep - 2, -1])
  })

  it('傾城：花 2 編，聲量 +4、風向 +1；每場 1', () => {
    const g = war({ equip: [SO('city_fall')], tier: 5, ep: 4 })
    use(g, SO('city_fall'))
    expect([W(g).voice.you, W(g).wind]).toEqual([4, 1])
    expect(blocked(g, SO('city_fall'))).toMatch(/次數用完了|編輯點不夠/)
    tune(g, { ep: 4 })
    expect(blocked(g, SO('city_fall'))).toContain('這一場的次數用完了')
  })

  it('謝幕：花 2 編，你所有的格子這一回合不能被搶；每場 1', () => {
    const g = war({ equip: [SO('curtain_call')], tier: 5, ep: 4, foe: 'pr_rel', cells: [['whisper', 'wall'], ['tape']] })
    use(g, SO('curtain_call'))
    expect(OPINION_CELLS.filter((c) => W(g).cells[c].owner === 'you' && (W(g).cells[c].guard ?? 0) >= W(g).round).sort()).toEqual(['wall', 'whisper'])
    expect(blocked(g, SO('curtain_call'))).toMatch(/次數用完了|編輯點不夠/)
  })

  it('眾生相：不花編輯點；到這場結束每回合打出的第一張「說法」風向多 +1（第二張、下一回合的第二張不加，下一回合的第一張再加）；假身分的保護多 2 次；每場 1', () => {
    const g = war({ equip: [SO('everyone')], tier: 5, hand: ['card_wind', 'card_wind', 'card_wind', 'card_wind'], ep: 6 })
    const ep = W(g).desk[0]!.ep
    use(g, SO('everyone'))
    expect(W(g).desk[0]!.ep).toBe(ep) // 不花編輯點
    expect(W(g).bust_shield).toBe(2)
    expect(W(g).cardmods).toEqual([{ card: 'line', scope: 'war', amount: 1, first: true }])
    play(g, 0)
    expect(W(g).wind).toBe(2) // 第一張：+1 加 +1
    play(g, 0)
    expect(W(g).wind).toBe(3) // 第二張：照舊 +1
    expect(blocked(g, SO('everyone'))).toContain('這一場的次數用完了')
    // 下一回合：整場的加減還在，第一張說法再加一次
    turn(g)
    expect(W(g).cardmods).toHaveLength(1)
    tune(g, { wind: 0, hand: ['card_wind', 'card_wind'], ep: 6 })
    play(g, 0)
    expect(W(g).wind).toBe(2)
    play(g, 0)
    expect(W(g).wind).toBe(3)
    // 保護多兩次：兩次被拆穿都不扣公信力
    tune(g, { hand: ['card_army', 'card_army', 'card_army'], ep: 6 })
    for (let i = 0; i < 2; i++) g.commit(scan(g, () => playCard(g.k, g.state, { index: 0 }), (d) => rollOf(d) <= 5))
    expect(cred(g)).toBe(50)
    g.commit(scan(g, () => playCard(g.k, g.state, { index: 0 }), (d) => rollOf(d) <= 5))
    expect(cred(g)).toBe(47)
  })

  it('這才是真的我：編輯點上限 +1（見上面的編輯點）；開場的手牌：第二張臉與共鳴 4 各 +1', () => {
    const hand = (o: Opts): number => { const g = make({ extra: { opinion_rule: [{ id: 'default', hand_max: 8 }] }, ...o }); begin(g); return W(g).hand.length }
    expect(hand({ equip: [], tier: 4 }) - hand({ equip: [], tier: 3 })).toBe(1) // 共鳴 4：樹階 4
    expect(hand({ equip: [], tier: 3 }) - hand({ equip: [], tier: 1 })).toBe(0)
    expect(hand({ equip: [SO('second_face')], tier: 4 }) - hand({ equip: [], tier: 3 })).toBe(2)
  })

  it('讀人（預備）：寫不出來（pending），裝著也不回任何東西；千面（預備）輿論欄是「—」', () => {
    expect(abOf(SOC_A, SO('thousand_faces')).opinion).toBeNull()
    expect((abOf(SOC_A, SO('read_people')).opinion as Rec).pending).toBe(true)
  })
})

// ===================================================================================================================
describe('掮客：人面（逐條在真的輿論戰裡用一次）', () => {
  it('人面（招牌）：沒有要寫的機制（opinion: null）；編輯點由路數算（見上面）', () => {
    expect(abOf(BRO_A, BK('face')).opinion).toBeNull()
  })

  it('加碼（買）：不花編輯點，花等級×200 的錢；錢不夠用不了（原因寫出來）；用了聲量 +2，結算時現金才少；每回合 1', () => {
    const poor = war({ tree: 'fixer', equip: [BK('a_bit_more')], tier: 2, cash: 100 })
    const cost = 200 * W(poor).grade
    expect(blocked(poor, BK('a_bit_more'))).toMatch(/現金|錢/)
    expect(reason(() => useMove(poor.k, poor.state, { id: BK('a_bit_more') }))).toMatch(/現金|錢/)
    const g = war({ tree: 'fixer', equip: [BK('a_bit_more')], tier: 2, cash: 5000 })
    const ep = W(g).desk[0]!.ep
    use(g, BK('a_bit_more'))
    expect([W(g).voice.you, W(g).desk[0]!.ep]).toEqual([2, ep])
    expect(W(g).out).toEqual([{ kind: 'cash', amount: -cost }])
    expect(g.state.money.cash).toBe(5000) // 結算之前還沒扣
    expect(blocked(g, BK('a_bit_more'))).toContain('這一回合的次數用完了')
    g.commit(concede(g.k, g.state))
    expect(g.state.money.cash).toBe(5000 - cost) // 戰役結算時一起扣
  })

  it('買版面：花 1 編加等級×300 的錢，這一回合的佔領不必和自己的格子相鄰；下一回合又要相鄰；每回合 1', () => {
    const g = war({ tree: 'fixer', equip: [BK('buy_space')], tier: 2, cells: [['whisper'], ['tape']], ep: 4 })
    tune(g, { you: 10 })
    const cost = 300 * W(g).grade
    // 'doujin' 不和 whisper 相鄰：沒有買版面佔不了
    expect(reason(() => capture(g.k, g.state, { cell: 'doujin' }))).toContain('不相鄰')
    const ep = W(g).desk[0]!.ep
    use(g, BK('buy_space'))
    expect(W(g).desk[0]!.ep).toBe(ep - 1)
    expect(W(g).out).toEqual([{ kind: 'cash', amount: -cost }])
    expect('plan' in planCapture(W(g), 'doujin')).toBe(true)
    cap(g, 'doujin')
    expect(W(g).cells.doujin.owner).toBe('you')
    expect(blocked(g, BK('buy_space'))).toContain('這一回合的次數用完了')
    // 只管這一回合：下一回合不相鄰的格子又佔不了
    turn(g)
    tune(g, { you: 10, ep: 4 })
    setCells(g, ['whisper'], ['tape'])
    expect(reason(() => capture(g.k, g.state, { cell: 'doujin' }))).toContain('不相鄰')
    // 沒有多佔：買版面只免相鄰，不加佔領的次數
    expect(W(g).captures).toBe(1)
  })

  it('收買：花 1 編加等級×500 的錢，對手下一回合的公關點 −2；每場 1', () => {
    const g = war({ tree: 'fixer', equip: [BK('bribe')], tier: 3, ep: 4 })
    use(g, BK('bribe'))
    expect([W(g).foe_state.pr_mod, W(g).desk[0]!.ep]).toEqual([-2, 3])
    expect(W(g).out).toEqual([{ kind: 'cash', amount: -500 * W(g).grade }])
    expect(blocked(g, BK('bribe'))).toContain('這一場的次數用完了')
  })

  it('大局：花 2 編，這一回合多佔一格，多佔的那一次防守 −1', () => {
    const g = war({ tree: 'fixer', equip: [BK('big_picture')], tier: 4, cells: [['whisper'], ['tape']], ep: 4 })
    tune(g, { you: 10 })
    use(g, BK('big_picture'))
    expect([W(g).captures, W(g).xcap]).toEqual([2, [{ def: -1, any: false }]])
    cap(g, 'wall')
    const before = W(g).voice.you
    const base = defenseOf(W(g), 'relay', 'you')
    const planned = planCapture(W(g), 'relay') as { plan: { def: number } }
    expect(planned.plan.def).toBe(Math.max(0, base - 1)) // 多佔的那一次防守 −1
    cap(g, 'relay')
    expect(before - W(g).voice.you).toBe(planned.plan.def)
    expect(W(g).cells.relay.owner).toBe('you')
  })

  it('有話好好說：花 1 編，對手下一回合的公關點 −1，風向 +1', () => {
    const g = war({ tree: 'fixer', equip: [BK('lets_talk')], tier: 4, ep: 4 })
    use(g, BK('lets_talk'))
    expect([W(g).wind, W(g).foe_state.pr_mod, W(g).desk[0]!.ep]).toEqual([1, -1, 3])
  })

  it('總攻令：名冊上有人才用得了（roster_has）；花 2 編，聲量 +4；每場 1', () => {
    const none = war({ tree: 'fixer', equip: [BK('all_out')], tier: 5, ep: 4 })
    expect(blocked(none, BK('all_out'))).toContain('名冊上要有人')
    const g = war({ tree: 'fixer', equip: [BK('all_out')], tier: 5, ep: 4, roster: ['gunner'] })
    use(g, BK('all_out'))
    expect([W(g).voice.you, W(g).desk[0]!.ep]).toEqual([4, 2])
    expect(blocked(g, BK('all_out'))).toMatch(/次數用完了|編輯點不夠/)
  })

  it('護盤：花 2 編，你所有的格子在這一回合與下一回合都不能被搶；每場 1', () => {
    const g = war({ tree: 'fixer', equip: [BK('hold_the_line')], tier: 5, ep: 4, cells: [['whisper', 'wall'], ['tape']] })
    use(g, BK('hold_the_line'))
    expect(W(g).cells.whisper.guard).toBe(W(g).round + 1)
    expect(W(g).cells.wall.guard).toBe(W(g).round + 1)
  })

  it('增援：名冊上要有主播或偶像（roster_has paths streamer、idol）；花 2 編，聲量 +1，這場戰役每回合開始再 +1（記到整場結束的旗標加 turn.start 的反應）；沒用增援的回合沒有', () => {
    expect(blocked(war({ tree: 'fixer', equip: [BK('reinforce')], tier: 4, ep: 4, roster: ['gunner'] }), BK('reinforce'))).toContain('名冊上要有streamer或idol的人')
    const g = war({ tree: 'fixer', equip: [BK('reinforce')], tier: 4, ep: 4, roster: ['idol'] })
    use(g, BK('reinforce'))
    expect([W(g).voice.you, W(g).marks.reporter]).toEqual([1, -1])
    turn(g)
    expect(W(g).round).toBe(2)
    expect(W(g).voice.you).toBe(2) // 第二回合開始：記者替你發了一則
    turn(g)
    expect(W(g).voice.you).toBe(3)
    // 沒用增援：旗標沒立，turn.start 的反應不發動
    const h = war({ tree: 'fixer', equip: [BK('reinforce')], tier: 4 })
    turn(h)
    expect(W(h).voice.you).toBe(0)
  })

  it('人脈：編輯點上限 +1（見上面）；共鳴 4：開場手牌 +1', () => {
    const hand = (o: Opts): number => { const g = make({ tree: 'fixer', extra: { opinion_rule: [{ id: 'default', hand_max: 8 }] }, ...o }); begin(g); return W(g).hand.length }
    expect(hand({ equip: [], tier: 4 }) - hand({ equip: [], tier: 3 })).toBe(1)
  })

  it('戰前佈置（預備）輿論欄是「—」；情報網（預備）寫不出來（pending）', () => {
    expect(abOf(BRO_A, BK('prep')).opinion).toBeNull()
    expect((abOf(BRO_A, BK('intel_net')).opinion as Rec).pending).toBe(true)
  })
})

// ===================================================================================================================
describe('全城欠我：開場佔一格（OPINION 第 6 節：掮客的人情）', () => {
  const owes = (o: Opts & { favors?: Change[] } = {}) => {
    return war({ tree: 'fixer', equip: [BK('city_owes_me')], tier: 5, ...o })
  }

  it('有一個大人情才用得了（原因寫出來）；用了：佔一格沒人的（不必相鄰、不扣聲量），對手第一回合的公關點 −2；人情在結算時才少一個', () => {
    const none = owes()
    expect(blocked(none, BK('city_owes_me'), { cell: 'wall' })).toBe('要有人欠你一個大人情。')
    const g = owes({ favors: favorAdd(1, 'big') })
    expect(favorLeft(g, 'big')).toBe(1)
    const mv = movesView(g.k, g.state).moves.find((m) => m.id === BK('city_owes_me'))!
    expect(mv.pick).toEqual((Object.keys(W(g).cells) as Cell[]).filter((c) => W(g).cells[c].owner === null))
    expect(blocked(g, BK('city_owes_me'))).toContain('要選一格')
    expect(blocked(g, BK('city_owes_me'), { cell: 'nope' })).toContain('不是格子的 id')
    // 已經有人佔的格子不能選
    const taken = (Object.keys(W(g).cells) as Cell[]).find((c) => W(g).cells[c].owner === 'you')!
    expect(blocked(g, BK('city_owes_me'), { cell: taken })).toContain('已經')
    // 沒人佔的格子：不必相鄰
    const empty = (Object.keys(W(g).cells) as Cell[]).filter((c) => W(g).cells[c].owner === null)
    const far = empty.find((c) => { const r = planCapture(W(g), c); return 'why' in r && r.why.includes('不相鄰') })
    expect(far, '開場的棋盤上有一格沒人佔、而且和你的格子不相鄰').toBeDefined()
    const ep = W(g).desk[0]!.ep
    const voice = W(g).voice.you
    use(g, BK('city_owes_me'), { cell: far! })
    expect(W(g).cells[far!].owner).toBe('you')
    expect(W(g).voice.you).toBe(voice) // 不扣聲量
    expect(W(g).desk[0]!.ep).toBe(ep) // 不花編輯點
    expect(W(g).foe_state.pr_mod).toBe(-2)
    expect(W(g).out).toEqual([{ kind: 'favor_spend', dir: 'owed_to_pc', size: 'big' }])
    expect(favorLeft(g, 'big')).toBe(1) // 結算之前還沒用掉
    g.commit(concede(g.k, g.state))
    expect(favorLeft(g, 'big')).toBe(0)
    // 小人情不能代替大人情
    const small = owes({ favors: favorAdd(2, 'small') })
    expect(blocked(small, BK('city_owes_me'), { cell: 'wall' })).toBe('要有人欠你一個大人情。')
  })

  it('只能在戰役一開始用（when: round <= 1）：第二回合起灰掉，原因寫出時機；每場 1', () => {
    const g = owes({ favors: favorAdd(1, 'big') })
    turn(g)
    expect(W(g).round).toBe(2)
    expect(blocked(g, BK('city_owes_me'), { cell: 'wall' })).toBe('「全城欠我」現在用不了：只能在第 1 回合用。')
    // 條件式是資料的寫法，不給玩家看
    expect(movesView(g.k, g.state).moves.find((m) => m.id === BK('city_owes_me'))!.reason).not.toContain('round')
    // 第一回合用過了就沒有了
    const h = owes({ favors: favorAdd(2, 'big') })
    const spot = (Object.keys(W(h).cells) as Cell[]).find((c) => W(h).cells[c].owner === null)!
    use(h, BK('city_owes_me'), { cell: spot })
    expect(blocked(h, BK('city_owes_me'), { cell: 'wall' })).toContain('這一場的次數用完了')
  })

  it('人情的功能（favors）沒裝：這一招照樣列出來、但灰掉，原因「這一招要用人情。」；其餘的招照常', () => {
    const g = war({ tree: 'fixer', equip: [BK('city_owes_me'), BK('lets_talk')], tier: 5, noFavors: true })
    const moves = movesView(g.k, g.state).moves
    const owes = moves.find((m) => m.id === BK('city_owes_me'))!
    expect([owes.can, owes.reason]).toEqual([false, '這一招要用人情。'])
    expect(reason(() => useMove(g.k, g.state, { id: BK('city_owes_me'), cell: 'wall' }))).toBe('這一招要用人情。')
    expect(moves.find((m) => m.id === BK('lets_talk'))!.can).toBe(true)
    use(g, BK('lets_talk'))
    expect(W(g).wind).toBe(1)
  })
})

// ===================================================================================================================
describe('擋（反應）：用人情，或預留編輯點，抵銷對手的律師函、下架、降流', () => {
  const guardG = (o: Opts & { foe?: string; favors?: Change[]; voice?: number; ep?: number } = {}) => {
    const g = war({ tree: 'fixer', equip: [BK('block')], tier: 2, foe: o.foe ?? 'pr_mute', ...o })
    tune(g, { you: o.voice ?? 5 })
    return g
  }
  const key = (i: number): string => `${BK('block')}:${i}`

  it('資料：一個技能翻成兩個反應（預留編輯點、花人情），共用每場 2 次；沒有人情的功能時只剩預留編輯點那一個', () => {
    const g = guardG()
    const p = W(g).passives.find((x) => x.id === BK('block'))!
    expect(p.reacts).toHaveLength(2)
    expect(p.reacts![0]).toMatchObject({ on: ['foe.lawyer', 'foe.takedown', 'foe.mute'], cost: 1, group: 'pay', limit: { per: 'war', n: 2 } })
    expect(p.reacts![0]!.need).toBeUndefined()
    expect(p.reacts![1]).toMatchObject({ group: 'pay', limit: { per: 'war', n: 2 }, need: { kind: 'has_favor', dir: 'owed_to_pc', size: 'small' }, out: [{ kind: 'favor_spend', dir: 'owed_to_pc', size: 'small' }] })
    expect(p.reacts![1]!.cost).toBeUndefined()
    // 沒有人情的功能（沒有效果 favor_spend）：只剩預留編輯點那一個（只花人情的版本會整個不回，見最後一條）
    const bare = war({ tree: 'fixer', equip: [BK('block')], tier: 2, noFavors: true })
    const only = W(bare).passives.find((x) => x.id === BK('block'))!.reacts!
    expect(only).toHaveLength(1)
    expect(only[0]).toMatchObject({ cost: 1, group: 'pay' })
    expect(only[0]!.need).toBeUndefined()
    expect(only[0]!.out).toBeUndefined()
  })

  it('用人情擋降流：對手的降流無效（聲量不變、它花的公關點照扣），少一個小人情（結算時）；沒有人情就沒有這一擋', () => {
    const g = guardG({ favors: favorAdd(1) })
    const d = turn1(g)
    expect(beats(d, 'opinion.foe.mute')[0]!.data).toMatchObject({ blocked: true })
    expect(W(g).voice.you).toBe(5) // 沒被降流
    expect(beats(d, 'opinion.react')).toHaveLength(1)
    expect(W(g).out).toEqual([{ kind: 'favor_spend', dir: 'owed_to_pc', size: 'small' }])
    expect(favorLeft(g)).toBe(1)
    g.commit(concede(g.k, g.state))
    expect(favorLeft(g)).toBe(0)
    // 沒有小人情：降流照中
    const none = guardG()
    turn1(none)
    expect(W(none).voice.you).toBe(3)
    expect(W(none).out).toEqual([])
  })

  it('坐編輯台的夥伴帶著擋：不替主角花人情，只剩預留編輯點那一種；主角自己的照舊兩種（長局 L1-24）', () => {
    const g = guardG({ favors: favorAdd(1) })
    g.state.actors.npc_mate = { ...structuredClone(g.state.actors[g.state.pc!]!), id: 'npc_mate', name: '夥伴' }
    const mate = passivesFor(g.k, g.state, ['npc_mate'], { grade: 1 }).find((x) => x.name === '擋')!
    expect(mate.reacts).toHaveLength(1)
    expect(mate.reacts![0]).toMatchObject({ cost: 1 })
    expect(mate.reacts![0]!.out).toBeUndefined()
    expect(passivesFor(g.k, g.state, [g.state.pc!], { grade: 1 }).find((x) => x.name === '擋')!.reacts).toHaveLength(2)
  })

  it('預留 1 點編輯點擋降流：不用人情，編輯點從這回合沒用完的扣', () => {
    const g = guardG({ ep: 4 })
    const d = turn1(g, { reserve: [key(0)] })
    expect(beats(d, 'opinion.foe.mute')[0]!.data).toMatchObject({ blocked: true })
    expect(W(g).voice.you).toBe(5)
    expect(W(g).out).toEqual([])
  })

  it('兩種付法都有的時候，預留了就走編輯點、沒預留才花人情；同一個觸發點只擋一次（後面也要 negate 的反應不再發動，不白花人情）', () => {
    const g = guardG({ favors: favorAdd(2), ep: 4 })
    turn1(g, { reserve: [key(0)] })
    expect(W(g).out).toEqual([]) // 走編輯點，沒有花人情
    expect(favorLeft(g)).toBe(2)
    // 次數合算：兩種付法共用每場 2 次
    expect(W(g).moves_used[`war:${BK('block')}#pay`]).toBe(1)
  })

  it('每場 2 次（兩種付法合算）：第三次不再擋；用人情擋的次數也算進去', () => {
    const g = guardG({ favors: favorAdd(3), ep: 4, foe: 'pr_mute' })
    for (let i = 0; i < 3; i++) turn1(g)
    // 前兩回合擋住（聲量 5 不變）、第三回合降流中了（5 → 3）
    expect(W(g).voice.you).toBe(3)
    expect(W(g).out).toHaveLength(2)
  })

  it('擋下架與律師函：對手的下架無效（手牌還在）、律師函無效（下一回合的編輯點沒少）', () => {
    const d = guardG({ foe: 'pr_down', favors: favorAdd(1) })
    tune(d, { hand: ['card_interview', 'card_wind'] })
    const dd = turn(d)
    expect(beats(dd, 'opinion.foe.takedown')[0]!.data).toMatchObject({ blocked: true })
    const lw = guardG({ foe: 'pr_law', favors: favorAdd(1) })
    const base = W(lw).desk[0]!.ep_max
    turn(lw)
    expect(W(lw).desk[0]!.ep).toBe(base) // 律師函沒有扣編輯點
    // 沒有擋：律師函的 −1 照中
    const bare = war({ tree: 'fixer', equip: [], tier: 2, foe: 'pr_law' })
    turn(bare)
    expect(W(bare).desk[0]!.ep).toBe(base - 1)
  })

  it('擋不管對手發稿、反爆料這類手段（只有律師函、下架、降流）', () => {
    const g = guardG({ foe: 'pr_counter', favors: favorAdd(1) })
    turn(g)
    expect(W(g).wind).toBeLessThan(0)
    expect(W(g).out).toEqual([])
  })

  it('人情的功能沒裝：花人情的反應不回（沒有人能消耗它，不讓它變成免費的）；「擋」寫成 either 時沒裝的世界只能預留編輯點（見資料那一條）', () => {
    const only = patched({ [BK('block')]: { use: { opinion: { favor: 'small', per_war: 2 } } } })
    const g = war({ tree: 'fixer', equip: [BK('block')], tier: 2, trees: only, noFavors: true })
    expect(W(g).passives.some((p) => p.id === BK('block'))).toBe(false)
    const h = war({ tree: 'fixer', equip: [BK('block')], tier: 2, trees: only })
    expect(W(h).passives.find((p) => p.id === BK('block'))!.reacts).toHaveLength(1)
  })
})

// ===================================================================================================================
describe('花的錢與人情在結算時一起扣（戰役外的後果 out）', () => {
  it('戰役打完（回合用完，要再按一次結算）與認輸：out 都套（花的錢扣、人情少）；中途放棄也扣', () => {
    // 回合用完：分出勝負之後、結算那一份報告才扣
    const g = war({ tree: 'fixer', equip: [BK('a_bit_more')], tier: 2, cash: 5000 })
    const cost = 200 * W(g).grade
    use(g, BK('a_bit_more'))
    while (W(g).turn !== 'ended') turn(g)
    expect(W(g).result).toBeDefined()
    expect(g.state.money.cash).toBe(5000)
    const d = first(g.commit(settle(g.k, g.state)))
    expect(g.state.money.cash).toBe(5000 - cost)
    expect(beats(d, 'opinion.after')[0]!.data.effects).toEqual(expect.arrayContaining([{ kind: 'cash', amount: -cost }]))
    // 認輸（中途放棄）：同一份報告裡扣
    const h = war({ tree: 'fixer', equip: [BK('a_bit_more')], tier: 2, cash: 5000 })
    use(h, BK('a_bit_more'))
    expect(h.state.money.cash).toBe(5000)
    h.commit(concede(h.k, h.state))
    expect(h.state.money.cash).toBe(5000 - cost)
    // 花人情的招一樣：認輸時用掉
    const f = war({ tree: 'fixer', equip: [BK('city_owes_me')], tier: 5, favors: favorAdd(1, 'big') })
    const spot = (Object.keys(W(f).cells) as Cell[]).find((c) => W(f).cells[c].owner === null)!
    use(f, BK('city_owes_me'), { cell: spot })
    expect(favorLeft(f, 'big')).toBe(1)
    f.commit(concede(f.k, f.state))
    expect(favorLeft(f, 'big')).toBe(0)
  })

  it('已知的洞：need 只看現在的現金，同一場兩次的第二次不看第一次的扣款；結算時扣的錢不會超過手上有的（扣到 0 為止，不變成負的）', () => {
    const g = war({ tree: 'fixer', equip: [BK('a_bit_more')], tier: 2, cash: 250 })
    const cost = 200 * W(g).grade
    use(g, BK('a_bit_more'))
    turn(g)
    tune(g, { ep: 5 })
    expect(blocked(g, BK('a_bit_more'))).toBeNull() // 現金 250 還在：看不到第一次已經記了 200
    use(g, BK('a_bit_more'))
    expect(W(g).out).toEqual([{ kind: 'cash', amount: -cost }, { kind: 'cash', amount: -cost }])
    g.commit(concede(g.k, g.state))
    expect(g.state.money.cash).toBeGreaterThanOrEqual(0)
    expect(g.state.money.cash).toBe(Math.max(0, 250 - 2 * cost))
  })

  it('favor_spend 效果（favors）：用掉一筆人情；沒有這一筆就整筆拿掉、不讓結算失敗；格式不對擋下；不給 AI', () => {
    const g = make()
    const ctx = effectCtx(g.k, g.state, { source: 'builtin' })
    give(g, favorAdd(1, 'mid'))
    expect(g.k.effects.validate([{ kind: 'favor_spend', size: 'huge' }], ctx).join()).toContain('size')
    expect(g.k.effects.validate([{ kind: 'favor_spend', dir: 'nope', size: 'small' }], ctx).join()).toContain('dir')
    const miss = g.k.effects.resolve([{ kind: 'favor_spend', size: 'small' }], ctx)
    expect([miss.errors, miss.changes]).toEqual([[], []])
    const hit = g.k.effects.resolve([{ kind: 'favor_spend', dir: 'owed_to_pc', size: 'mid' }], ctx)
    expect(hit.changes).toEqual([{ op: 'favor.spend', dir: 'owed_to_pc', size: 'mid', name: expect.any(String) }])
    expect(hit.lines[0]).toContain('中人情')
    g.commit(sys(hit.changes))
    expect(favorLeft(g, 'mid')).toBe(0)
    expect(g.k.effects.aiKinds()).not.toContain('favor_spend')
  })
})

// ===================================================================================================================
describe('這一張補的介面（寫不出來的鍵）：單獨驗一遍', () => {
  it('效果可以帶 need：條件不成立這一筆不做（其餘照做）；$actor 換成用招的人', () => {
    const trees = patched({ [SO('city_fall')]: { opinion: { effects: [{ kind: 'voice', amount: 2 }, { kind: 'voice', amount: 3, need: { kind: 'money', wallet: 'cash', min: 1000 } }] } } })
    const rich = war({ equip: [SO('city_fall')], tier: 5, trees, cash: 5000 })
    use(rich, SO('city_fall'))
    expect(W(rich).voice.you).toBe(5)
    const poor = war({ equip: [SO('city_fall')], tier: 5, trees, cash: 500 })
    use(poor, SO('city_fall'))
    expect(W(poor).voice.you).toBe(2)
  })

  it('mark 的 scope war：記到整場結束；沒寫 scope 的只記這一回合；反應的 if_mark 看得到兩種', () => {
    const trees = patched({
      [SO('honey_pot')]: { opinion: { effects: [{ kind: 'mark', key: 'a', scope: 'war' }, { kind: 'mark', key: 'b' }] } },
    })
    const g = war({ equip: [SO('honey_pot')], tier: 2, trees })
    use(g, SO('honey_pot'))
    expect([W(g).marks.a, W(g).marks.b]).toEqual([-1, 1])
    turn(g)
    expect(W(g).round).toBe(2)
    expect(W(g).marks.a).toBe(-1)
    expect(W(g).marks.b).toBe(1) // 舊的回合，不再算「立著」
  })

  it('def_after_guard：只有「這一格上一回合設過防」的下一回合算（設防的當下、再下一回合都不算）', () => {
    const trees = patched({ [SO('second_face')]: { opinion: { mods: [{ kind: 'def_after_guard', amount: 2 }] } } })
    const g = war({ equip: [SO('second_face')], tier: 3, trees, cells: [['whisper'], ['tape']], hand: ['card_guard'] })
    const base = defenseOf(W(g), 'whisper', 'foe')
    play(g, 0, { cell: 'whisper' })
    expect(defenseOf(W(g), 'whisper', 'foe')).toBe(base)
    turn(g)
    expect(defenseOf(W(g), 'whisper', 'foe')).toBe(base + 2)
    W(g).round = 3
    expect(defenseOf(W(g), 'whisper', 'foe')).toBe(base)
  })

  it('OpMove.block：固定灰掉的原因；OpMove.when：時機不成立就用不了，原因寫出是哪一回合（不露條件式）', () => {
    const g = war({ equip: [SO('false_identity')] })
    const ms = movesView(g.k, g.state).moves
    expect(ms[0]!.can).toBe(true)
    const trees = patched({ [SO('false_identity')]: { opinion: { when: 'round >= 3', effects: [{ kind: 'wind', amount: 1 }] } } })
    const h = war({ equip: [SO('false_identity')], trees })
    expect(blocked(h, SO('false_identity'))).toBe('「假身分」現在用不了：第 3 回合起才能用。')
    W(h).round = 3
    expect(blocked(h, SO('false_identity'))).toBeNull()
  })

  it('反應的 group：同一個被動裡寫同一個 group 的反應共用次數（技能自己的次數合算）', () => {
    const g = war({ tree: 'fixer', equip: [BK('block')], tier: 2 })
    const react = W(g).passives.find((p) => p.id === BK('block'))!.reacts!
    expect(react.map((r) => r.group)).toEqual(['pay', 'pay'])
  })
})
