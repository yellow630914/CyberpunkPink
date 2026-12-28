// 驗收測試：dev/work/M5-skill-opinion-a.md（cpp-feature）。主播（聚光燈）與偶像（應援）兩棵樹的輿論欄與日常，逐條照 SKILL_TREES 寫成測試用的技能資料
// （tests/fixtures/skills 的 streamer.ts、idol.ts；index.ts 的 withOpinion 把輿論欄疊在 M3 的內海欄上，M3 的資料一個字不動），
// 然後在真的輿論戰（真的 opinion、真的 abilities、真的 media）裡每一條用一次，斷言聲量、風向、格子、手牌、編輯點的變化和設計書寫的一樣。
// 規格：SKILL_TREES「主播：聚光燈」「偶像：應援」的輿論欄、共鳴、預備與日常，與「補充規則」第 1、4、6 條；OPINION 4.3b、第 7 節；MEDIA 9.2、9.3、9.5 節；
//       dev/adr/0020 第五、七、八節、V42；dev/work/M5-opinion-desk.md（封閉清單）、M5-abilities-opinion.md（欄的格式）。
// 這一張補的 opinion 與 abilities 介面（abilities-opinion 留下的）：效果 stance 與 War.stances（換姿態的招；姿態類被動照它篩）、OpReact 的 need／out（反應花錢或人情）、
// OpMove.limit 放寬成可以同時有每回合與每一場（陣列）；abilities 的欄多一個鍵 reacts（主動、被動技能帶反應）、need 裡 '$actor' 換成用招的人。
//
// ===== 對照表（設計書的寫法 → 清單的鍵） =====
// 聲量 +N／對手的聲量 −N      → voice N／foe_voice −N                風向 +N → wind N              抽 N 張牌 → draw N
// 曝光（聲量 +3）             → voice 3；編輯點在 use.opinion.edit      我查查看 → wind 1、draw 1
// 現場連線                    → link_voice 5（pick：選一個連動；else：表演對 13，成功 5、失敗 2），每場 1
// 剪接手（舊名剪剪貼貼）      → 被動 fuel_first 1（每回合第一張料 +1）；流量密碼 → fuel_first2 1（前兩張）、open_voice 1
// 留一手                      → 反應 on [foe.mute, foe.takedown]：negate、wind 1，每場 1
// 主持、帶節奏                → 姿態：line_first 1（第一張說法風向多 +1）；帶節奏另有 foe_release 1（對手的發稿只讓它 +1）
// 獨家                        → card_mod { card: fuel, mult: 2, cap: 4, scope: next }
// 追擊                        → capture_extra { n: 1, def: −2 }，每回合 1；頭條 → voice 5、capture_extra 1
// 圍觀                        → voice 3、wind 1、def_mod { −1, scope: war, first_each_turn }
// 號外                        → voice 7、capture_extra 2、def_mod { −1, scope: turn }；插播 → foe_pr { −3, next }、voice 2、draw 2
// 定調                        → wind 3、guard all、mark tone ＋ 反應 on [foe.deny, foe.counter]（if_mark tone）：negate
// 全網聯播                    → ep { 1, scope: war }、free_adjacency（這棵樹唯一的 ep）
// 倒打一耙                    → 反應 on [foe.deny, foe.counter]：reverse，從沒用完的編輯點扣 1，每回合 1
// 還不能下播                  → 反應 on foe.capture_last：negate、wind 2，每場 1
// 爆料王、傳說                → ep_cap 1（補充規則第 4 條）；老粉都在 → open_voice 1 ＋ 反應 cell.lost（每回合 1）：voice 1
// 今天也第一名、傳說          → open_voice／open_hand；聚光燈 → forged_ok（假料進牌庫）
// 共鳴（主播）1、3、4、5      → open_hand 1、def_first_empty 1、draw_extra 1、cred_line_at 50；（偶像）2、4 → def_cell（應援圈、一次）−1、open_hand 1
// 表態                        → wind 2、mark（scope: war）＋ 反應 on foe.counter（if_mark）：out 人氣 −1（$actor）；聲援 → voice 2、voice 1 帶 need（人氣 40 以上）
// 動員                        → guard 兩格、roll d20 dc 3（擲出 1～2 沒過）→ out 敵對值 +1；聽我唱 → voice 2、wind 1
// 召集／巨蛋                  → need 人氣（$actor）40／60；召集 voice 4、wind 1、guard 1 格；巨蛋 take 三格 if empty、foe_def_zero
// 公演                        → guard [應援圈、帶子街、夜鶯直播]、voice 1；我來擋！ → 反應 on foe.capture：negate、wind 1
// 一句話                      → wind_first 1 ＋ out_half（人氣）；大家都在喔 → open_hand 1 ＋ def_after_guard 1；C 位是我的 → def_own 1 ＋ 反應 foe.takedown_done（每場 1）：draw 1
// （M5-skill-opinion-b 把原來的 6 條近似補成精確：link_voice 的 pick、mark 的 scope war、out 的 $actor、效果的 need、def_after_guard、out_half、foe.takedown_done）
// 畢業公演／為你而唱          → voice 6、wind 2、capture_extra 2／guard all（兩個回合）、wind 2；大家不要走 → 反應 cell.lost：retake，每場 1
// 日常：開台囉～ → daily.stat live_goal_extra 1、live_record_quality 1；假料工坊 → forge_bonus 2、forge_quality 1、forge_risk −3；握握手、唱出來 → daily { kind: handshake／sing }
// 骰子：d20 從種子、游標、用途導出；要固定結果就掃游標找到想要的那一顆（草稿是純函式，不改狀態）。城市事件全部換成「沒事」。

import { describe, expect, it } from 'vitest'
import type { Change, ContentPack, Feature, GameState, Kernel, ReportDraft } from '../../src'
import { ActionBlocked, createKernel, meterOf, readyFeatures } from '../../src'
import { abilitiesFeature, stance } from '../../src/features/abilities'
import { combatFeature } from '../../src/features/combat'
import { deckFeature } from '../../src/features/deck'
import { hackFeature } from '../../src/features/hack'
import { liveFeature } from '../../src/features/live'
import { mediaFeature, readMedia } from '../../src/features/media'
import type { FootageInit } from '../../src/features/media/ops'
import { netcombatFeature } from '../../src/features/netcombat'
import { OPINION_CELLS, bringOptions, capture, concede, defenseOf, deskOptions, endTurn, movesView, opinionFeature, playCard, readWar, useMove, moveBlock } from '../../src/features/opinion'
import type { Cell, War } from '../../src/features/opinion'
import { summonsFeature } from '../../src/features/summons'
import { makeActor, makeGame, METER_CONTENT } from '../../src/testkit'
import { solo } from '../helpers/opinion-solo'
import { IDOL, OPINION_TREES_A, STREAMER } from '../fixtures/skills'
import type { Tree } from '../fixtures/skills'
import { TEST_STATUSES } from '../helpers/battle'

type Rec = Record<string, any>

// ===================================================================================================================
// 資料
// ===================================================================================================================

const ST = (name: string): string => `sk_streamer_${name}`
const ID = (name: string): string => `sk_idol_${name}`
const STREAMER_A = OPINION_TREES_A.streamer!
const IDOL_A = OPINION_TREES_A.idol!
const BOTH = [STREAMER_A, IDOL_A]
/** 樹階 N 要累計花的歷練點（TREE_XP）。 */
const SPENT = [0, 0, 40, 120, 240, 400]

/** 輿論戰的玩具不需要內海：把內海欄拿掉的樹（技能與共鳴；輿論欄、use.opinion、daily 照舊）。 */
function lean(tree: Tree): Tree {
  const t = structuredClone(tree)
  for (const ab of t.abilities) ab.net = null
  for (const r of t.path.resonance as Rec[]) delete r.net
  return t
}
const pack = (trees: Tree[], id = 'skill_op_a'): ContentPack => ({ id, content: { path: trees.map((t) => t.path), ability: trees.flatMap((t) => t.abilities) } }) as unknown as ContentPack

const SC: Record<string, number> = { kaleido: 3, sakura: 2, nightingale: 1, tape: 1, doujin: 1, fanclub: 1, whisper: 1, wall: 1, relay: 0 }
const INV = { factions: ['f_alpha'], people: ['npc_ann'], types: ['scandal'] }
const CITY_NONE = ['city_scandal', 'city_festival', 'city_algo', 'city_graduation', 'city_blackout', 'city_quiet'].map((id) => ({ id, name: id, effect: { kind: 'none' } }))
const act = (...rows: Array<[string, string]>) => rows.map(([d, when]) => ({ do: d, when }))
const foe = (id: string, rows: Array<[string, string]>, strength = 1): Rec => ({ id, name: id, faction: 'f_alpha', strength, start: 'opposite', cell_priority: {}, actions: act(...rows) })

const OP_PACK = (extra: Rec = {}): ContentPack => ({
  id: 'op_a_test',
  content: {
    city_card: CITY_NONE,
    skill: [{ id: 'perform', name: '表演', attr: 'charm', desc: '表演。' }],
    topic: [{ id: 'tp_ignite', name: '測試引爆', kind: 'ignite', scores: SC, involves: INV }],
    pr_opponent: [
      foe('pr_idle', [['release', 'round > 99']]),
      foe('pr_rel', [['release', 'always']]),
      foe('pr_deny', [['deny', 'always']]),
      foe('pr_counter', [['counter', 'always']]),
      foe('pr_mute', [['mute', 'always']]),
      foe('pr_down', [['takedown', 'always']]),
      foe('pr_chase', [['chase', 'always']], 3),
    ],
    ...extra,
  },
} as unknown as ContentPack)

/** 替身：量表（訂閱、公信力、人氣、敵對值、豔名；人氣照人，M5-idol 才定義真的）。 */
const toy: Feature = {
  id: 'op_a_toy',
  install(k: Kernel) {
    k.content.defineKind({ kind: 'district', owner: 'op_a_toy', validate: () => [] })
    for (const [kind, def] of [
      ['subs', { name: '訂閱', min: 0, max: Infinity, start: 0, keyed: 'none' }],
      ['credibility', { name: '公信力', min: 0, max: 100, start: 50, keyed: 'none' }],
      ['popularity', { name: '人氣', min: 0, max: 100, start: 0, keyed: 'npc' }],
      ['hostility', { name: '敵對值', min: 0, max: 100, start: 0, keyed: 'faction' }],
      ['fame', { name: '豔名', min: 0, max: 100, start: 0, keyed: 'district' }],
    ] as Array<[string, Rec]>) k.meters.define({ kind, owner: 'op_a_toy', ...def } as never)
  },
}
const DISTRICT: ContentPack = { id: 'op_a_district', content: { district: [{ id: 'd_a', name: '甲區' }] } } as unknown as ContentPack

// ===================================================================================================================
// 場地
// ===================================================================================================================

interface Opts {
  /** 主角裝的技能：樹的 id 與技能的名字（ST('expose')…）；樹的招牌一定裝 */
  tree?: 'streamer' | 'idol'
  equip?: string[]
  /** 樹階（1～5）：同時給路數（編輯點）與累計歷練（技能） */
  tier?: number
  /** 開在戰鬥外的姿態 */
  stance?: string
  seed?: number
  extra?: Rec
  /** 另外的內容包（改過的技能資料） */
  trees?: Tree[]
  pop?: number
  cred?: number
  cash?: number
  /** 隊伍裡的夥伴（路數在 ext.paths；沒有自己的學習紀錄，路數樹階以內的技能算裝著） */
  actors?: ReturnType<typeof makeActor>[]
  features?: Feature[]
}

const SIGN = { streamer: ST('spotlight'), idol: ID('cheer_on') }
const PATH = { streamer: 'streamer', idol: 'idol' }

function make(o: Opts = {}) {
  const tree = o.tree ?? 'streamer'
  const tier = o.tier ?? 1
  // 什麼都沒裝（equip 沒寫）：裝一個沒有輿論欄的曲目（進行曲）——學習紀錄要有東西，主角才不會被當成「夥伴」（路數樹階以內的技能全算）
  const equipped = o.equip === undefined ? [ID('march')] : [SIGN[tree], ...o.equip]
  const trees = o.trees ?? BOTH.map(lean)
  const { game } = makeGame({
    features: [combatFeature, abilitiesFeature, mediaFeature, liveFeature, toy, opinionFeature, ...(o.features ?? [])],
    content: [METER_CONTENT, DISTRICT, OP_PACK(o.extra), pack(trees)], seed: o.seed ?? 7, ...(o.actors ? { actors: o.actors } : {}),
    pc: {
      skills: { perform: 3 },
      ext: {
        bridge: { capacity: { meat: 12, net: 12, social: 12, media: 12 } },
        abilities: { xp: 0, learned: equipped, equipped, spent: { [PATH[tree]]: SPENT[tier] }, ...(o.stance ? { stance: o.stance } : {}) },
        paths: [{ path: PATH[tree], slot: 'main', tier }],
      },
    },
    patch: { time: { day: 3, hour: 10, minute: 0 }, location: { district: 'd_a' }, money: { cred: 100, cash: o.cash ?? 500 } } as Partial<GameState>,
  })
  if (o.pop !== undefined) give(game, [{ op: 'meter', kind: 'popularity', key: 'pc', set: o.pop } as Change])
  if (o.cred !== undefined) give(game, [{ op: 'meter', kind: 'credibility', key: '_', set: o.cred } as Change])
  return game
}
type G = ReturnType<typeof make>

const sys = (changes: Change[], action = 'test.give'): ReportDraft => ({ kind: 'system', action, location: {}, party: [], timeline: [], changes, outcome: { result: 'ok', summary: '測試。' } })
function give(g: G, changes: Change[]): void { g.commit(sys(changes)) }
const W = (g: G): War => readWar(g.state)!
const begin = (g: G, setup: Rec = {}) => g.launch('opinion', { topic: 'tp_ignite', foe: 'pr_idle', ...setup })
/** 提交一份報告，回傳第一份（報告的時間線就是這一步發生的事）。 */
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
/** 戰役調成想要的樣子：聲量、風向、手牌（牌的 id）、編輯點。 */
function tune(g: G, o: { you?: number; foe?: number; wind?: number; hand?: string[]; ep?: number }): void {
  const w = W(g)
  if (o.you !== undefined) w.voice.you = o.you
  if (o.foe !== undefined) w.voice.foe = o.foe
  if (o.wind !== undefined) w.wind = o.wind
  if (o.hand !== undefined) w.hand = [...o.hand]
  if (o.ep !== undefined) w.desk[0]!.ep = o.ep
}
/** 一場乾淨的戰役：主角一個人坐編輯台，聲量、風向都是 0，手牌換成指定的，編輯點補滿。 */
function war(o: Opts & { foe?: string; hand?: string[]; ep?: number; cells?: [Cell[], Cell[]]; setup?: Rec } = {}): G {
  const g = make(o)
  begin(g, { foe: o.foe ?? 'pr_idle', ...(o.setup ?? {}) })
  tune(g, { you: 0, foe: 0, wind: 0, hand: o.hand ?? [], ...(o.ep !== undefined ? { ep: o.ep } : { ep: W(g).desk[0]!.ep_max }) })
  if (o.cells) setCells(g, ...o.cells)
  return g
}

/** 掃游標，找到讓 pick 成立的那一個（草稿不改狀態）；回傳那一個游標上的草稿。 */
function scan(g: G, build: () => ReportDraft, pick: (d: ReportDraft) => boolean, max = 800): ReportDraft {
  const keep = g.state.rng.cursor
  for (let c = 0; c < max; c++) {
    g.state.rng.cursor = c
    if (pick(build())) return build()
  }
  g.state.rng.cursor = keep
  throw new Error('掃不到想要的骰面')
}
const rollIs = (want: (r: number) => boolean) => (d: ReportDraft) => beats(d, 'opinion.roll').some((b) => want(b.data.roll as number))

const ft = (o: Partial<FootageInit> = {}): FootageInit => ({
  title: '素材', text: '一段素材。', type: 'scandal', quality: 3, authentic: 'real', exclusive: true, involves: { factions: ['f_alpha'], people: [] }, uses: 3, made_at: 1, origin: 'own',
  celebrity: false, self: false, adult: false, ...o,
})
const stat = (g: G, id: string, who = 'pc'): number => g.k.stats.stat(g.state, who, id)
/** 一個技能 id 在這棵樹的資料裡。 */
const abOf = (tree: Tree, id: string): Rec => tree.abilities.find((a) => a.id === id) as Rec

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

  it('M3 的資料一個字不動：STREAMER、IDOL 的輿論欄還是 null；合出來的樹的內海欄、現實欄、技能的前置與容量和 M3 的一模一樣', () => {
    for (const [name, base] of [['streamer', STREAMER], ['idol', IDOL]] as const) {
      for (const ab of base.abilities) expect(ab.opinion, String(ab.id)).toBeNull()
      const merged = OPINION_TREES_A[name]!
      merged.abilities.forEach((ab, i) => {
        const b = base.abilities[i] as Rec
        expect(ab.net, String(ab.id)).toEqual(b.net)
        expect(ab.meat, String(ab.id)).toEqual(b.meat)
        for (const key of ['id', 'name', 'path', 'tier', 'layer', 'kind', 'cap', 'xp', 'cells', 'after']) expect(ab[key], `${String(ab.id)}.${key}`).toEqual(b[key])
      })
      // M3 資料裡的 use：只加一組 opinion（原來的 net 那一組照舊）
      for (const ab of merged.abilities) {
        const b = base.abilities.find((x) => x.id === ab.id) as Rec
        const u = ab.use as Rec | undefined
        if (u && 'opinion' in u && b.use && ('net' in (b.use as Rec))) expect(u.net).toEqual((b.use as Rec).net)
      }
    }
  })

  it('裝進真的 abilities 與 opinion（opinion 回答 opinion.check）：連內海欄一起載得進來（M3 的那一組功能），沒有問題', () => {
    const SKILLS = ['firearms', 'brawl', 'interface', 'sync', 'composure', 'seduce', 'negotiate', 'perform'].map((id) => ({ id, name: id, attr: 'charm', desc: id }))
    const k = createKernel([combatFeature, deckFeature, netcombatFeature, hackFeature, summonsFeature, abilitiesFeature, mediaFeature, toy, opinionFeature])
    k.content.loadPack({ id: 'rules', content: { skill: SKILLS, battle_status: [...TEST_STATUSES, { id: 'focused', name: '被集火', desc: '被集火。', mods: { hit_against: 1 }, until: 'source_turn_start', turns: 1, kind: 'mark' }, { id: 'pacified', name: '被安撫', desc: '被安撫。', until: 'own_turn_end', turns: 1, kind: 'control' }, { id: 'drowsy', name: '昏沉', desc: '昏沉。', turn_start: { ap: -1 }, once: true, until: 'battle_end', kind: 'debuff' }, ...(['weapon', 'defense', 'tool'] as const).map((s) => ({ id: `jam_${s}`, name: s, desc: s, until: 'own_turn_end', turns: 1, kind: 'debuff' }))] } } as unknown as ContentPack)
    k.content.loadPack(pack(BOTH))
    expect(() => readyFeatures(k)).not.toThrow()
  })

  it('opinion.check 真的在驗：壞效果、壞修正、壞反應（反應寫了 negate 又用在 cell.lost）、壞的 need 與 out 都擋下', () => {
    const load = (trees: Tree[]) => () => { const g = make({ trees }); void g }
    const bad = (id: string, tree: Tree, change: Rec): Tree[] => {
      const t = lean(tree)
      const ab = abOf(t, id)
      Object.assign(ab, change)
      return [t, lean(tree === STREAMER_A ? IDOL_A : STREAMER_A)]
    }
    expect(load(bad(ST('expose'), STREAMER_A, { opinion: { effects: [{ kind: 'nope' }] } }))).toThrow(/expose.*封閉清單/)
    expect(load(bad(ST('edit_paste'), STREAMER_A, { opinion: { mods: [{ kind: 'nope' }] } }))).toThrow(/edit_paste.*封閉清單/)
    expect(load(bad(ST('old_fans'), STREAMER_A, { opinion: { reacts: [{ on: 'cell.lost', effects: [{ kind: 'negate' }] }] } }))).toThrow(/old_fans.*negate 不能用在 cell\.lost/)
    // 反應可以花錢（use.opinion.cash 翻成 need 與 out）：格式對就載得進來
    expect(load(bad(ST('hold_back'), STREAMER_A, { use: { opinion: { per_war: 1, cash: 100 } } }))).not.toThrow()
    expect(load(bad(ST('old_fans'), STREAMER_A, { opinion: { reacts: [{ on: 'cell.lost', out: [{ amount: 1 }], effects: [{ kind: 'voice', amount: 1 }] }] } }))).toThrow(/old_fans.*out 要是/)
    expect(load(bad(ST('old_fans'), STREAMER_A, { opinion: { reacts: [{ on: 'cell.lost', need: { kind: 'nope_kind' }, effects: [{ kind: 'voice', amount: 1 }] }] } }))).toThrow(/old_fans/)
  })

  it('pending 的條數和回報裡列的一樣：寫不出來整條的沒有（0 條），近似的各自有說明', () => {
    const none = BOTH.flatMap((t) => t.notes.filter((n) => n.status === 'none').map((n) => n.id))
    expect(none).toEqual([])
    for (const t of BOTH) for (const ab of t.abilities) expect((ab.opinion as Rec | null)?.pending, String(ab.id)).toBeUndefined()
    // M5-skill-opinion-b 補了鍵之後，原來 6 條近似（現場連線、表態、聲援、大家都在喔、一句話、C 位是我的）都是精確的：近似 0 條
    const approx = BOTH.flatMap((t) => t.notes.filter((n) => n.status === 'approx').map((n) => n.id)).sort()
    expect(approx).toEqual([])
    // 近似的每一條都在說明裡寫明差什麼
    for (const t of BOTH) for (const n of t.notes.filter((x) => x.status === 'approx')) expect(n.note.length, n.id).toBeGreaterThan(20)
  })

  it('輿論欄「—」的技能 opinion 是 null；日常技能的 use 沒有輿論的花費', () => {
    for (const t of BOTH) {
      for (const n of t.notes) {
        const ab = abOf(t, n.id)
        if (n.text === '—' || n.text.startsWith('—（')) expect(ab.opinion, n.id).toBeNull()
        if (ab.kind === 'daily') expect((ab.use as Rec | undefined)?.opinion, n.id).toBeUndefined()
      }
    }
    // 偶像有 9 個「—」（只在內海生效的曲目與網內技能）
    expect(IDOL_A.notes.filter((n) => n.text === '—')).toHaveLength(9)
  })
})


// ===================================================================================================================
// 場地的小工具（輿論戰裡用）
// ===================================================================================================================

const BIG = { opinion_rule: [{ id: 'default', hand_max: 8, voice_max: 30 }] }
/** 開場之後的樣子（不調整）：開場的聲量、風向、手牌張數看被動與預備。 */
const opened = (o: Opts = {}): War => {
  const g = make({ extra: BIG, ...o })
  begin(g)
  return W(g)
}
const SPOTS: [Cell[], Cell[]] = [['whisper'], ['tape']]

// ===================================================================================================================
describe('編輯點、上限、終極的禁止項（SKILL_TREES 補充規則第 4、6 條；OPINION 4.3b）', () => {
  it('聚光燈、應援的樹階 1～5：編輯點是 3、3、4、4、5（2＋樹階的一半，無條件進位）', () => {
    for (const tree of ['streamer', 'idol'] as const) {
      const eps = [1, 2, 3, 4, 5].map((tier) => deskOptions(make({ tree, tier, equip: [] }).k, make({ tree, tier, equip: [] }).state).find((o) => o.actor === 'pc')!.ep)
      expect(eps, tree).toEqual([3, 3, 4, 4, 5])
    }
  })

  it('加爆料王（主播）或傳說（偶像）上限 +1：3、3、4、4、5 變成 4、4、5、5、6；算式一筆一筆列出來', () => {
    for (const [tree, id] of [['streamer', ST('scoop_king')], ['idol', ID('legend')]] as const) {
      const eps = [1, 2, 3, 4, 5].map((tier) => {
        const g = make({ tree, tier, equip: [id] })
        return deskOptions(g.k, g.state).find((o) => o.actor === 'pc')!.ep
      })
      expect(eps, tree).toEqual([4, 4, 5, 5, 6])
    }
    const g = make({ tier: 3, equip: [ST('scoop_king')] })
    expect(deskOptions(g.k, g.state).find((o) => o.actor === 'pc')!.parts.map((p) => p.value)).toEqual([2, 2, 1])
  })

  it('橋「聚光」的編輯點 +1 是義體的 ep_bonus，不是技能：爆料王的 ep_cap 和它是兩回事（兩個都有：樹階 3 是 4＋1＋1）', () => {
    const g = make({ tier: 3, equip: [ST('scoop_king')] })
    give(g, [{ op: 'actor.ext', id: 'pc', key: 'cy', value: 1 } as Change])
    g.k.passives.register('op_a_test', 'cyber', (s, a) => (typeof s.actors[a]?.ext.cy === 'number' ? [{ stat: 'ep_bonus', amount: s.actors[a]!.ext.cy as number }] : []))
    expect(deskOptions(g.k, g.state).find((o) => o.actor === 'pc')!.ep).toBe(6)
  })

  /** 一棵樹的輿論欄裡會動「每回合的編輯點」的技能（效果 ep、修正 ep；ep_cap 是補充規則第 4 條的例外，另外算）。 */
  const epTouchers = (tree: Tree): string[] =>
    tree.abilities.filter((ab) => {
      const col = ab.opinion as Rec | null
      if (!col) return false
      const effects: Rec[] = [...(col.effects ?? []), ...(col.reacts ?? []).flatMap((r: Rec) => r.effects)]
      const mods: Rec[] = col.mods ?? []
      return effects.some((e) => e.kind === 'ep') || mods.some((m) => m.kind === 'ep')
    }).map((ab) => ab.id as string)
  const capRaisers = (tree: Tree): string[] => tree.abilities.filter((ab) => ((ab.opinion as Rec | null)?.mods ?? []).some((m: Rec) => m.kind === 'ep_cap')).map((ab) => ab.id as string)

  it('每棵樹只有一個終極動禁止項：全網聯播是主播這棵樹唯一讓每回合編輯點 +1 的；偶像的輿論欄沒有（動行動點的全員同步只在內海）', () => {
    expect(epTouchers(STREAMER_A)).toEqual([ST('network_broadcast')])
    expect(epTouchers(IDOL_A)).toEqual([])
    // 提高上限的被動：每棵樹最多一個、最多 +1（爆料王、傳說）
    expect(capRaisers(STREAMER_A)).toEqual([ST('scoop_king')])
    expect(capRaisers(IDOL_A)).toEqual([ID('legend')])
    for (const t of BOTH) for (const ab of t.abilities) for (const m of ((ab.opinion as Rec | null)?.mods ?? []) as Rec[]) if (m.kind === 'ep_cap') expect(m.amount).toBe(1)
  })

  it('資料的檢查抓得到第二個（壞例子）：在主播樹再放一個讓編輯點 +1 的技能（效果、被動、反應裡的效果都算），檢查就回兩個；多一個提高上限的也抓得到', () => {
    const second = (change: Rec): string[] => {
      const t = structuredClone(STREAMER_A)
      Object.assign(abOf(t, ST('flood')), change)
      return epTouchers(t)
    }
    expect(second({ opinion: { effects: [{ kind: 'ep', amount: 1, scope: 'now' }] } })).toEqual([ST('flood'), ST('network_broadcast')])
    expect(second({ kind: 'passive', opinion: { mods: [{ kind: 'ep', amount: 1 }] } })).toEqual([ST('flood'), ST('network_broadcast')])
    expect(second({ kind: 'passive', opinion: { reacts: [{ on: 'cell.lost', effects: [{ kind: 'ep', amount: 1, scope: 'war' }] }] } })).toEqual([ST('flood'), ST('network_broadcast')])
    const t = structuredClone(STREAMER_A)
    Object.assign(abOf(t, ST('edit_paste')), { opinion: { mods: [{ kind: 'ep_cap', amount: 1 }] } })
    expect(capRaisers(t)).toEqual([ST('edit_paste'), ST('scoop_king')])
  })
})

// ===================================================================================================================
describe('主播：聚光燈（逐條在真的輿論戰裡用一次）', () => {
  it('聚光燈：forged_ok——沒裝進不了牌庫的假料，裝了可以（牌面 +1）；日常：素材品質 +1、樹階 3 以上剪片時 cut_pick +1', () => {
    const g = make()
    give(g, [{ op: 'media.make', footage: ft({ authentic: 'forged' }) } as Change])
    const forged = Object.keys(readMedia(g.state).footage).at(-1)!
    expect(reason(() => begin(g, { bring: [forged] }))).toContain('假料')
    const h = make({ equip: [ST('spotlight')] })
    give(h, [{ op: 'media.make', footage: ft({ authentic: 'forged' }) } as Change])
    const f2 = Object.keys(readMedia(h.state).footage).at(-1)!
    expect(bringOptions(h.k, h.state, { involves: INV }).find((o) => o.ref === f2)).toBeDefined()
    begin(h, { bring: [f2] })
    expect(W(h).brought).toHaveLength(1)
    // 日常：樹階 1、2 沒有 cut_pick，樹階 3 以上是 1
    expect([1, 2, 3, 4, 5].map((tier) => stat(make({ tier, equip: [] }), 'cut_pick'))).toEqual([0, 0, 1, 1, 1])
    expect([1, 3].map((tier) => stat(make({ tier, equip: [] }), 'footage_quality'))).toEqual([1, 1])
    expect(stat(make(), 'footage_quality')).toBe(0)
  })

  it('曝光：花 1 點編輯點，聲量 +3', () => {
    const g = war({ equip: [ST('expose')] })
    const ep = W(g).desk[0]!.ep
    use(g, ST('expose'))
    expect(W(g).voice.you).toBe(3)
    expect(W(g).desk[0]!.ep).toBe(ep - 1)
  })

  it('我查查看：風向 +1，並抽 1 張牌', () => {
    const g = war({ equip: [ST('check_it')] })
    use(g, ST('check_it'))
    expect(W(g).wind).toBe(1)
    expect(W(g).hand).toHaveLength(1)
  })

  it('現場連線：不在副本裡擲表演對 13，成功聲量 +5、失敗 +2；有連動要選一個、聲量 +5（不擲骰）、選到的這一場不能再選；連動都選過了照擲骰；每場 1', () => {
    const mk = () => war({ equip: [ST('live_link')] })
    const win = mk()
    win.commit(scan(win, () => useMove(win.k, win.state, { id: ST('live_link') }), (d) => beats(d, 'opinion.roll').some((b) => b.data.pass === true)))
    expect(W(win).voice.you).toBe(5)
    const lose = mk()
    lose.commit(scan(lose, () => useMove(lose.k, lose.state, { id: ST('live_link') }), (d) => beats(d, 'opinion.roll').some((b) => b.data.pass === false)))
    expect(W(lose).voice.you).toBe(2)
    // 副本前面階段拿到了連動：要選一個（沒選、選錯都擋），不擲骰，聲量 +5，選到的記下來
    const linked = mk()
    W(linked).links = ['bought_slot', 'leaked_doc']
    expect(movesView(linked.k, linked.state).moves[0]!.links).toEqual(['bought_slot', 'leaked_doc'])
    expect(moveBlock(linked.k, linked.state, { id: ST('live_link') })).toContain('要選一個前面階段拿到的連動')
    expect(moveBlock(linked.k, linked.state, { id: ST('live_link'), link: 'nope' })).toContain('不是你前面拿到')
    const d = use(linked, ST('live_link'), { link: 'leaked_doc' })
    expect(beats(d, 'opinion.roll')).toHaveLength(0)
    expect(W(linked).voice.you).toBe(5)
    expect(W(linked).moves_used['war:link:leaked_doc']).toBe(1)
    expect(movesView(linked.k, linked.state).moves[0]!.links).toEqual(['bought_slot'])
    // 每場 1 次
    expect(moveBlock(linked.k, linked.state, { id: ST('live_link'), link: 'bought_slot' })).toContain('這一場的次數用完了')
    // 連動都選過了：不用選，照擲骰
    const spent = mk()
    W(spent).links = ['bought_slot']
    W(spent).moves_used['war:link:bought_slot'] = 1
    expect(movesView(spent.k, spent.state).moves[0]!.links).toBeNull()
    expect(beats(use(spent, ST('live_link')), 'opinion.roll')).toHaveLength(1)
  })

  it('剪接手：每回合打出的第一張料，數字 +1（第二張照舊）', () => {
    const g = war({ equip: [ST('edit_paste')], hand: ['card_interview', 'card_interview'] })
    play(g, 0)
    expect(W(g).voice.you).toBe(3)
    play(g, 0)
    expect(W(g).voice.you).toBe(5)
  })

  it('留一手：對手第一次降流或下架時，那個手段無效，而且風向 +1；每場 1，第二次照常', () => {
    const g = war({ equip: [ST('hold_back')], foe: 'pr_mute' })
    tune(g, { you: 5 })
    const d1 = turn1(g)
    expect(beats(d1, 'opinion.foe.mute')[0]!.data.blocked).toBe(true)
    expect(W(g).voice.you).toBe(5)
    expect(W(g).wind).toBe(1)
    tune(g, { wind: 0 })
    const d2 = turn1(g)
    expect(beats(d2, 'opinion.foe.mute')[0]!.data.voice).toBe(-2)
    expect(W(g).voice.you).toBe(3)
    // 下架也算同一個「第一次」
    const h = war({ equip: [ST('hold_back')], foe: 'pr_down', hand: ['card_interview', 'card_wind'] })
    const d3 = turn1(h)
    expect(beats(d3, 'opinion.foe.takedown')[0]!.data.blocked).toBe(true)
    expect(W(h).wind).toBe(1)
    expect(W(h).discard).not.toContain('card_interview')
  })

  it('開台囉～：daily.stat——直播目標多抽 1 個（live_goal_extra）、那則紀錄品質再 +1（live_record_quality）；沒裝是 0', () => {
    const on = make({ equip: [ST('go_live')] })
    expect([stat(on, 'live_goal_extra'), stat(on, 'live_record_quality')]).toEqual([1, 1])
    const off = make({ equip: [] })
    expect([stat(off, 'live_goal_extra'), stat(off, 'live_record_quality')]).toEqual([0, 0])
  })

  it('灌流：聲量 +3，對手的聲量 −1', () => {
    const g = war({ equip: [ST('flood')] })
    tune(g, { foe: 3 })
    use(g, ST('flood'))
    expect([W(g).voice.you, W(g).voice.foe]).toEqual([3, 2])
  })

  it('主持：姿態——開在戰鬥外就是開著的，第一張說法風向多 +1（第二張照舊）；沒開不算', () => {
    const open = war({ equip: [ST('host')], stance: ST('host'), hand: ['card_wind', 'card_wind'] })
    expect(W(open).stances).toEqual({ pc: ST('host') })
    play(open, 0)
    expect(W(open).wind).toBe(2)
    play(open, 0)
    expect(W(open).wind).toBe(3)
    const closed = war({ equip: [ST('host')], hand: ['card_wind'] })
    expect(W(closed).stances).toEqual({})
    play(closed, 0)
    expect(W(closed).wind).toBe(1)
    // 開戰前用 ability.stance 開（和戰鬥外的姿態同一格）：開戰時就是開著的
    const pre = make({ equip: [ST('host')] })
    pre.commit(stance(pre.k, pre.state, 'pc', ST('host')))
    begin(pre)
    expect(W(pre).stances).toEqual({ pc: ST('host') })
  })

  it('主持：編輯台上用「換姿態」開（不花編輯點）；開了之後第一張說法 +1；同一個人每回合只能換一次；已經開著的不用換', () => {
    const g = war({ equip: [ST('host'), ST('lead_rhythm')], hand: ['card_wind', 'card_wind'] })
    const ep = W(g).desk[0]!.ep
    use(g, `stance:${ST('host')}`)
    expect(W(g).stances).toEqual({ pc: ST('host') })
    expect(W(g).desk[0]!.ep).toBe(ep)
    expect(moveBlock(g.k, g.state, { id: `stance:${ST('lead_rhythm')}` })).toContain('已經換過姿態')
    expect(moveBlock(g.k, g.state, { id: `stance:${ST('host')}` })).toContain('已經開著')
    play(g, 0)
    expect(W(g).wind).toBe(2)
    // 下一回合可以換成帶節奏，主持的修正不再算
    turn(g)
    tune(g, { hand: ['card_wind'], wind: 0 })
    use(g, `stance:${ST('lead_rhythm')}`)
    expect(W(g).stances).toEqual({ pc: ST('lead_rhythm') })
    play(g, 0)
    expect(W(g).wind).toBe(2)
  })

  it('洗版：對手的聲量 −2，你的聲量 +1，並抽 1 張牌', () => {
    const g = war({ equip: [ST('spam')] })
    tune(g, { foe: 4 })
    use(g, ST('spam'))
    expect([W(g).voice.you, W(g).voice.foe, W(g).hand.length]).toEqual([1, 2, 1])
  })

  it('獨家：這回合打出的下一張料數字加倍，最多多 +4（只管下一張）', () => {
    const g = war({ equip: [ST('exclusive')], hand: ['card_boost', 'card_inside_scoop', 'card_interview'], ep: 9, extra: BIG })
    use(g, ST('exclusive'))
    play(g, 0) // 加碼 3 → 6
    expect(W(g).voice.you).toBe(6)
    play(g, 0) // 內幕 4：只有下一張加倍，這一張照舊
    expect(W(g).voice.you).toBe(10)
    // 數字大的料：加倍只多 +4（6 → 10，不是 12）
    const h = war({ equip: [ST('exclusive')], hand: ['big'], ep: 9, extra: BIG })
    W(h).custom = { big: { id: 'big', name: '大料', kind: 'fuel', cost: 1, voice: 6 } }
    use(h, ST('exclusive'))
    play(h, 0)
    expect(W(h).voice.you).toBe(10)
  })

  it('老粉都在：開場聲量 +1；每回合第一次有格子被對手搶走時聲量 +1（同一回合的第二個格子不再給）', () => {
    expect(opened({ equip: [ST('old_fans')] }).voice.you - opened({ equip: [] }).voice.you).toBe(1)
    const g = war({ equip: [ST('old_fans')], foe: 'pr_chase', cells: [['whisper', 'wall', 'relay'], ['doujin', 'tape', 'fanclub', 'sakura', 'kaleido', 'nightingale']] })
    tune(g, { foe: 10 })
    const d = turn1(g)
    expect(beats(d, 'opinion.foe.capture').filter((b) => b.data.from === 'you')).toHaveLength(2)
    expect(beats(d, 'opinion.react')).toHaveLength(1)
    expect(W(g).voice.you).toBe(1)
  })

  it('爆料王：編輯點的上限 +1', () => {
    const base = make({ tier: 3, equip: [] })
    const g = make({ tier: 3, equip: [ST('scoop_king')] })
    const ep = (x: G) => deskOptions(x.k, x.state).find((o) => o.actor === 'pc')!.ep
    expect(ep(g) - ep(base)).toBe(1)
    begin(g)
    expect(W(g).desk[0]).toMatchObject({ ep: 5, ep_max: 5 })
  })

  it('帶節奏：姿態——第一張說法風向多 +1；對手的發稿每次只讓它的聲量 +1', () => {
    const rel = (stanceId?: string) => {
      const g = war({ equip: [ST('lead_rhythm')], foe: 'pr_rel', ...(stanceId ? { stance: stanceId } : {}), hand: ['card_wind'] })
      const d = turn1(g)
      return beats(d, 'opinion.foe.release').map((b) => b.data.voice as number)
    }
    expect(rel()).toEqual([2, 2])
    expect(rel(ST('lead_rhythm'))).toEqual([1, 1])
    const g = war({ equip: [ST('lead_rhythm')], stance: ST('lead_rhythm'), hand: ['card_wind'] })
    play(g, 0)
    expect(W(g).wind).toBe(2)
  })

  it('圍觀：聲量 +3、風向 +1；到這場結束為止每回合第一次佔領防守 −1；每場 1', () => {
    const g = war({ equip: [ST('bystanders')], cells: SPOTS })
    expect(defenseOf(W(g), 'wall', 'you')).toBe(2)
    use(g, ST('bystanders'))
    expect([W(g).voice.you, W(g).wind]).toEqual([3, 1])
    expect(W(g).desk[0]!.ep).toBe(1)
    expect(defenseOf(W(g), 'wall', 'you')).toBe(1)
    cap(g, 'wall')
    expect(W(g).voice.you).toBe(2)
    // 這回合已經佔過，防守回到原來的；下一回合的第一次又少 1
    expect(defenseOf(W(g), 'relay', 'you')).toBe(2)
    turn(g)
    expect(defenseOf(W(g), 'relay', 'you')).toBe(1)
    expect(moveBlock(g.k, g.state, { id: ST('bystanders') })).toContain('這一場的次數用完了')
  })

  it('追擊：這回合多佔一格，那一次的防守 −2（最少 0）；每回合 1', () => {
    const g = war({ equip: [ST('chase')], cells: SPOTS })
    tune(g, { you: 10 })
    use(g, ST('chase'))
    cap(g, 'wall') // 原本那一次：防守 2
    expect(W(g).voice.you).toBe(8)
    cap(g, 'relay') // 多佔的：2 − 2 = 0
    expect(W(g).voice.you).toBe(8)
    expect(W(g).cells.relay.owner).toBe('you')
    expect(moveBlock(g.k, g.state, { id: ST('chase') })).toContain('這一回合的次數用完了')
    turn(g)
    expect(moveBlock(g.k, g.state, { id: ST('chase') })).toBeNull()
  })

  it('假料工坊：偽造擲介面 +2、偽造素材的品質 +1、風險 −3（日常，沒裝是 0）', () => {
    const g = make({ equip: [ST('fake_workshop')] })
    expect([stat(g, 'forge_bonus'), stat(g, 'forge_quality'), stat(g, 'forge_risk')]).toEqual([2, 1, -3])
    const off = make({ equip: [] })
    expect([stat(off, 'forge_bonus'), stat(off, 'forge_quality'), stat(off, 'forge_risk')]).toEqual([0, 0, 0])
  })

  it('頭條：聲量 +5，這回合多佔一格（兩次都照付聲量）；每回合 1', () => {
    const g = war({ equip: [ST('headline')], cells: SPOTS })
    use(g, ST('headline'))
    expect(W(g).voice.you).toBe(5)
    expect(W(g).desk[0]!.ep).toBe(1)
    cap(g, 'wall')
    cap(g, 'relay')
    expect(W(g).voice.you).toBe(1)
    expect(W(g).captures).toBe(2)
  })

  it('倒打一耙：對手否認或反爆料時，那一次的風向反過來；結束回合時預留 1 點，每回合 1 次（沒預留就不發動）', () => {
    const key = `${ST('rebound')}:0`
    const g = war({ equip: [ST('rebound')], foe: 'pr_deny', setup: { strength: 2 } })
    expect(movesView(g.k, g.state).moves).toEqual([])
    const d = turn1(g, { reserve: [key] })
    // 對手一回合兩次否認（強度 2 是 4 點公關點、否認花 2）：第一次被反過來（+1），第二次這回合的次數用完，照常（−1）
    expect(beats(d, 'opinion.foe.deny').map((b) => b.data.wind)).toEqual([1, -1])
    expect(W(g).wind).toBe(0)
    const plain = war({ equip: [ST('rebound')], foe: 'pr_deny', setup: { strength: 2 } })
    turn1(plain)
    expect(W(plain).wind).toBe(-2)
    const c = war({ equip: [ST('rebound')], foe: 'pr_counter' })
    turn1(c, { reserve: [key] })
    expect(W(c).wind).toBe(2)
    // 預留的編輯點是從沒用完的編輯點扣的：編輯點用光就預留不了
    const empty = war({ equip: [ST('rebound')], foe: 'pr_deny', ep: 0 })
    expect(reason(() => turn1(empty, { reserve: [key] }))).toContain('編輯點不夠')
  })

  it('插播：對手下一回合的公關點 −3，你的聲量 +2，並抽 2 張牌；每場 1', () => {
    const g = war({ equip: [ST('cut_in')], foe: 'pr_rel' })
    use(g, ST('cut_in'))
    expect([W(g).voice.you, W(g).hand.length, W(g).foe_state.pr_mod]).toEqual([2, 2, -3])
    const d = turn1(g)
    expect(beats(d, 'opinion.foe.start')[0]!.data.pts).toBe(0)
    expect(beats(d, 'opinion.foe.release')).toHaveLength(0)
    // 只管下一回合
    const d2 = turn1(g)
    expect(beats(d2, 'opinion.foe.start')[0]!.data.pts).toBe(2)
    expect(moveBlock(g.k, g.state, { id: ST('cut_in') })).toContain('這一場的次數用完了')
  })

  it('流量密碼：每回合打出的前兩張料各 +1（第三張照舊）；開場聲量 +1', () => {
    const g = war({ equip: [ST('traffic_code')], hand: ['card_interview', 'card_interview', 'card_interview'], ep: 9, extra: BIG })
    play(g, 0)
    play(g, 0)
    expect(W(g).voice.you).toBe(6)
    play(g, 0)
    expect(W(g).voice.you).toBe(8)
    expect(opened({ equip: [ST('traffic_code')] }).voice.you - opened({ equip: [] }).voice.you).toBe(1)
  })

  it('直擊：聲量 +2，對手的聲量 −2；這回合搶對手的一格，防守再 −2（最少 0）', () => {
    const g = war({ equip: [ST('strike')], cells: SPOTS })
    tune(g, { foe: 5 })
    expect(defenseOf(W(g), 'tape', 'you')).toBe(3)
    use(g, ST('strike'))
    expect([W(g).voice.you, W(g).voice.foe]).toEqual([2, 3])
    expect(defenseOf(W(g), 'tape', 'you')).toBe(1)
    // 只管搶對手的格子：沒人的格子照舊
    expect(defenseOf(W(g), 'wall', 'you')).toBe(2)
    tune(g, { wind: 2 })
    expect(defenseOf(W(g), 'tape', 'you')).toBe(0)
  })

  it('號外：聲量 +7，這回合多佔兩格，這回合每一次佔領防守 −1；每場 1', () => {
    const g = war({ equip: [ST('extra')], cells: SPOTS, tier: 2 })
    use(g, ST('extra'))
    expect(W(g).voice.you).toBe(7)
    expect(W(g).captures).toBe(3)
    expect(defenseOf(W(g), 'wall', 'you')).toBe(1)
    cap(g, 'wall')
    cap(g, 'relay')
    cap(g, 'kaleido')
    expect(W(g).voice.you).toBe(7 - 1 - 1 - 1)
    expect(moveBlock(g.k, g.state, { id: ST('extra') })).toMatch(/次數用完了|編輯點不夠/)
  })

  it('定調：風向 +3、你所有的格子這回合設防、對手這回合的否認與反爆料無效（下一回合照常）', () => {
    const mk = (foeId: string) => { const x = war({ equip: [ST('fix_tone')], foe: foeId, tier: 5, cells: [['whisper', 'wall'], ['tape']] }); solo(W(x)); return x }
    const g = mk('pr_deny')
    use(g, ST('fix_tone'))
    expect(W(g).wind).toBe(3)
    expect(OPINION_CELLS.filter((c) => (W(g).cells[c].guard ?? 0) >= W(g).round && W(g).cells[c].owner === 'you')).toEqual(['wall', 'whisper'])
    const d = turn(g)
    expect(beats(d, 'opinion.foe.deny').every((b) => b.data.blocked === true)).toBe(true)
    expect(W(g).wind).toBe(3)
    const c = mk('pr_counter')
    use(c, ST('fix_tone'))
    const d2 = turn(c)
    expect(beats(d2, 'opinion.foe.counter')[0]!.data.blocked).toBe(true)
    expect(W(c).wind).toBe(3)
    // 下一回合：沒有標記，對手照常否認
    const d3 = turn(g)
    expect(beats(d3, 'opinion.foe.deny').every((b) => b.data.wind === -1)).toBe(true)
  })

  it('全網聯播：到這場結束為止每回合的編輯點 +1，佔領不必和自己的格子相鄰；每場 1', () => {
    const g = war({ equip: [ST('network_broadcast')], cells: [['relay'], ['tape']] })
    expect(reason(() => cap(g, 'sakura'))).toContain('不相鄰')
    tune(g, { you: 10 })
    use(g, ST('network_broadcast'))
    expect(W(g).desk[0]).toMatchObject({ ep: 2, ep_max: 4 })
    expect(W(g).free_adj).toBe(true)
    cap(g, 'sakura')
    expect(W(g).cells.sakura.owner).toBe('you')
    turn(g)
    expect(W(g).desk[0]!.ep).toBe(4)
    expect(moveBlock(g.k, g.state, { id: ST('network_broadcast') })).toContain('這一場的次數用完了')
  })

  it('今天也第一名：開場聲量 +2、開場手牌 +1', () => {
    const a = opened({ equip: [ST('number_one')] })
    const b = opened({ equip: [] })
    expect(a.voice.you - b.voice.you).toBe(2)
    expect(a.hand.length - b.hand.length).toBe(1)
  })

  it('還不能下播：對手要搶你最後一個格子時，那一次佔領無效（對手不扣聲量），風向 +2；每場 1', () => {
    const g = war({ equip: [ST('cant_stop')], foe: 'pr_idle', cells: [['whisper'], ['tape', 'doujin', 'fanclub', 'sakura', 'kaleido', 'nightingale', 'wall', 'relay']] })
    // 讓對手搶得了：換成會佔領的對手（發稿不會，但每回合固定佔領）
    tune(g, { foe: 10 })
    const d = turn1(g)
    expect(beats(d, 'opinion.foe.capture')[0]!.data.blocked).toBe(true)
    expect(W(g).cells.whisper.owner).toBe('you')
    expect(W(g).voice.foe).toBe(10)
    expect(W(g).wind).toBe(2)
    // 第二次：這一場的次數用完了，格子被搶走，戰役結束（你被清空）
    const d2 = turn1(g)
    expect(beats(d2, 'opinion.foe.capture')[0]!.data.from).toBe('you')
    expect(W(g).turn).toBe('ended')
  })
})

// ===================================================================================================================
describe('主播：共鳴（路數 resonance[i].opinion；樹開到那一階、裝著招牌才算）', () => {
  it('1 階：輿論戰的開場手牌 +1；沒裝招牌就不算', () => {
    expect(opened({ equip: [], tier: 1 }).hand.length - opened({ tier: 1 }).hand.length).toBe(1)
  })

  it('3 階：每場輿論戰第一次佔沒人的格子時，那一格的防守當作 1（只算一次）；2 階沒有', () => {
    const at = (tier: number) => {
      const g = war({ equip: [], tier, cells: SPOTS })
      tune(g, { you: 10 })
      const before = defenseOf(W(g), 'wall', 'you')
      cap(g, 'wall')
      turn(g)
      return [before, defenseOf(W(g), 'relay', 'you'), W(g).voice.you] as const
    }
    expect(at(3)).toEqual([1, 2, 9])
    expect(at(2)).toEqual([2, 2, 8])
  })

  it('4 階：每回合抽牌時多抽 1 張，再從手上棄掉 1 張；3 階沒有', () => {
    const drawBeat = (tier: number) => {
      const g = war({ equip: [], tier })
      return beats(turn(g), 'opinion.draw').filter((b) => b.data.discarded !== undefined)
    }
    expect(drawBeat(4)).toHaveLength(1)
    expect(drawBeat(4)[0]!.data.cards).toHaveLength(1)
    expect(drawBeat(4)[0]!.data.discarded).toHaveLength(1)
    expect(drawBeat(3)).toHaveLength(0)
  })

  it('5 階：公信力 50 以上，說法牌的效果就 +1（原本要 60）；49 不行；4 階沒有', () => {
    const wind = (tier: number, cred: number) => {
      const g = war({ equip: [], tier, cred, hand: ['card_wind'] })
      play(g, 0)
      return W(g).wind
    }
    expect([wind(5, 50), wind(5, 49), wind(4, 50), wind(4, 60)]).toEqual([2, 1, 1, 2])
  })
})

// ===================================================================================================================
describe('偶像：應援（逐條在真的輿論戰裡用一次）', () => {
  const I = (o: Opts & { foe?: string; hand?: string[]; ep?: number; cells?: [Cell[], Cell[]] } = {}) => war({ tree: 'idol', ...o })
  const mine = (g: G, cells: Cell[]): boolean => cells.every((c) => W(g).cells[c].owner === 'you')

  it('應援（招牌）：沒有要寫的機制（opinion: null）；編輯點由路數算，能用本樹的輿論技能就是裝著', () => {
    expect(abOf(IDOL_A, ID('cheer_on')).opinion).toBeNull()
    const g = I({ equip: [ID('sing_to_me')] })
    expect(movesView(g.k, g.state).moves.map((m) => m.id)).toEqual([ID('sing_to_me')])
  })

  it('表態：風向 +2；這一場之後對手每用一次反爆料，人氣 −1（out，$actor，結算時扣）；沒用表態不扣', () => {
    const g = I({ equip: [ID('stance')], foe: 'pr_counter', pop: 10 })
    use(g, ID('stance'))
    expect(W(g).wind).toBe(2)
    expect(W(g).marks.speak_out).toBe(-1)
    const d = turn1(g)
    expect(beats(d, 'opinion.foe.counter')[0]!.data.wind).toBe(-2)
    expect(beats(d, 'opinion.react')).toHaveLength(1)
    expect(W(g).out).toEqual([{ kind: 'popularity', key: 'pc', amount: -1 }])
    // 下一回合沒有再用表態：旗標記到整場結束，對手的反爆料照樣再扣一次
    turn1(g)
    expect(W(g).out).toEqual([{ kind: 'popularity', key: 'pc', amount: -1 }, { kind: 'popularity', key: 'pc', amount: -1 }])
    // 結算時扣：認輸結算之後人氣 10 → 8
    g.commit(concede(g.k, g.state))
    expect(meterOf(g.k, g.state, 'popularity', 'pc')).toBe(8)
    // 沒用表態：對手反爆料不扣
    const h = I({ equip: [ID('stance')], foe: 'pr_counter' })
    turn1(h)
    expect(W(h).out).toEqual([])
  })

  it('聲援：聲量 +2；人氣 40 以上改成 +3（效果帶 need：39 是 +2、40 是 +3）', () => {
    for (const [pop, want] of [[0, 2], [39, 2], [40, 3], [100, 3]] as const) {
      const g = I({ equip: [ID('support')], pop })
      use(g, ID('support'))
      expect(W(g).voice.you, `人氣 ${pop}`).toBe(want)
    }
  })

  it('動員：替分數最高的兩格設防，這回合對手不能搶；擲 d20 擲出 1～2 敵對值 +1（對手的勢力），3 以上沒事', () => {
    const mk = () => I({ equip: [ID('rally')], cells: [['whisper', 'wall', 'relay'], ['tape']] })
    const bad = mk()
    bad.commit(scan(bad, () => useMove(bad.k, bad.state, { id: ID('rally') }), rollIs((r) => r <= 2)))
    expect(OPINION_CELLS.filter((c) => (W(bad).cells[c].guard ?? 0) >= 1 && W(bad).cells[c].owner === 'you').sort()).toEqual(['wall', 'whisper'])
    expect(W(bad).out).toEqual([{ kind: 'hostility', key: '$foe_faction', amount: 1 }])
    const ok = mk()
    ok.commit(scan(ok, () => useMove(ok.k, ok.state, { id: ID('rally') }), rollIs((r) => r >= 3)))
    expect(W(ok).out).toEqual([])
    expect(OPINION_CELLS.filter((c) => (W(ok).cells[c].guard ?? 0) >= 1 && W(ok).cells[c].owner === 'you')).toHaveLength(2)
    // 結算：敵對值加在對手的勢力（認輸結算之後 +1，再加輸的那一列 +5）
    bad.commit(concede(bad.k, bad.state))
    expect(meterOf(bad.k, bad.state, 'hostility', 'f_alpha')).toBe(1 + 5)
  })

  it('聽我唱：聲量 +2，風向 +1', () => {
    const g = I({ equip: [ID('sing_to_me')] })
    use(g, ID('sing_to_me'))
    expect([W(g).voice.you, W(g).wind]).toEqual([2, 1])
  })

  it('大家都在喔：開場手牌 +1；你設防的格子在設防結束後的下一回合，對手搶它的防守再 +1（只有那一回合）', () => {
    expect(opened({ tree: 'idol', equip: [ID('everyone_here')] }).hand.length - opened({ tree: 'idol', equip: [] }).hand.length).toBe(1)
    const g = I({ equip: [ID('everyone_here')], hand: ['card_guard'], cells: [['whisper', 'wall'], ['tape']] })
    expect(defenseOf(W(g), 'whisper', 'foe')).toBe(3)
    play(g, 0, { cell: 'whisper' })
    expect(defenseOf(W(g), 'whisper', 'foe')).toBe(3) // 設防的這一回合對手搶不了，沒有加成
    turn(g)
    expect(W(g).round).toBe(2)
    expect(defenseOf(W(g), 'whisper', 'foe')).toBe(4) // 設防結束後的下一回合：+1
    expect(defenseOf(W(g), 'wall', 'foe')).toBe(3) // 沒設過防的格子不加
    W(g).round = 3
    expect(defenseOf(W(g), 'whisper', 'foe')).toBe(3) // 再下一回合沒有了
    // 沒裝這個技能：不加
    const h = I({ equip: [], hand: ['card_guard'], cells: SPOTS })
    play(h, 0, { cell: 'whisper' })
    turn(h)
    expect(defenseOf(W(h), 'whisper', 'foe')).toBe(3)
  })

  it('一句話：每回合第一次讓風向往你這邊推時多推 1；表態害你掉的人氣減半（無條件捨去：1 → 0 沒有損失，3 → 1）', () => {
    const g = I({ equip: [ID('one_line')], hand: ['card_wind', 'card_wind'] })
    play(g, 0)
    expect(W(g).wind).toBe(2)
    play(g, 0)
    expect(W(g).wind).toBe(3)
    // 表態的人氣損失 1，減半 0.5 → 無條件捨去是 0：沒有記，紀錄寫明
    const h = I({ equip: [ID('one_line'), ID('stance')], foe: 'pr_counter', pop: 10 })
    use(h, ID('stance'))
    const d = turn1(h)
    expect(W(h).out).toEqual([])
    expect(beats(d, 'opinion.out')[0]!.data).toMatchObject({ kind: 'popularity', halved: true, amount: 0 })
    // 損失 3 的版本（改過的資料）：減半是 1
    const heavy = BOTH.map(lean)
    const st = abOf(heavy[1]!, ID('stance')) as Rec
    st.opinion.reacts[0].effects[0].effect.amount = -3
    const k = I({ equip: [ID('one_line'), ID('stance')], foe: 'pr_counter', pop: 10, trees: heavy })
    use(k, ID('stance'))
    turn1(k)
    expect(W(k).out).toEqual([{ kind: 'popularity', key: 'pc', amount: -1 }])
    // 沒有一句話：照扣 −3
    const m = I({ equip: [ID('stance')], foe: 'pr_counter', pop: 10, trees: heavy })
    use(m, ID('stance'))
    turn1(m)
    expect(W(m).out).toEqual([{ kind: 'popularity', key: 'pc', amount: -3 }])
  })

  it('召集：人氣 40 以上才用得了（39 不行、原因的句子對）；聲量 +4、風向 +1、替一格設防；每場 1', () => {
    const low = I({ equip: [ID('summon')], pop: 39, cells: SPOTS })
    const why = moveBlock(low.k, low.state, { id: ID('summon') })
    expect(why).toContain('人氣')
    expect(why).toContain('40')
    const mv = movesView(low.k, low.state).moves[0]!
    expect([mv.can, mv.reason]).toEqual([false, why])
    const g = I({ equip: [ID('summon')], pop: 40, cells: SPOTS })
    expect(moveBlock(g.k, g.state, { id: ID('summon') })).toBeNull()
    use(g, ID('summon'))
    expect([W(g).voice.you, W(g).wind]).toEqual([4, 1])
    expect((W(g).cells.whisper.guard ?? 0) >= W(g).round).toBe(true)
    expect(moveBlock(g.k, g.state, { id: ID('summon') })).toContain('這一場的次數用完了')
  })

  it('公演：應援圈與相鄰的帶子街、夜鶯直播，凡是你的都設防；聲量 +1；每回合 1', () => {
    const g = I({ equip: [ID('concert')], tier: 2, cells: [['fanclub', 'tape', 'whisper'], ['nightingale']] })
    use(g, ID('concert'))
    const guarded = OPINION_CELLS.filter((c) => (W(g).cells[c].guard ?? 0) >= W(g).round)
    expect(guarded.sort()).toEqual(['fanclub', 'tape'])
    expect(W(g).voice.you).toBe(1)
    expect(moveBlock(g.k, g.state, { id: ID('concert') })).toContain('這一回合的次數用完了')
  })

  it('我來擋！：對手要搶你的格子時，那一次佔領無效（對手不扣聲量），風向 +1；結束回合時預留 1 點，每回合 1', () => {
    const key = `${ID('ill_take_it')}:0`
    const mk = () => I({ equip: [ID('ill_take_it')], tier: 4, cells: [['whisper'], ['doujin', 'tape', 'fanclub', 'sakura', 'kaleido', 'nightingale', 'wall', 'relay']] })
    const g = mk()
    tune(g, { foe: 10 })
    const d = turn1(g, { reserve: [key] })
    expect(beats(d, 'opinion.foe.capture')[0]!.data.blocked).toBe(true)
    expect([W(g).voice.foe, W(g).wind, W(g).cells.whisper.owner]).toEqual([10, 1, 'you'])
    const h = mk()
    tune(h, { foe: 10 })
    turn1(h)
    expect(W(h).cells.whisper.owner).toBe('foe')
  })

  it('巨蛋：人氣 60 以上才用得了（59 不行）；三格裡沒人的直接佔下（不花聲量），對手的那格這回合防守當作 0；每場 1', () => {
    const low = I({ equip: [ID('dome')], tier: 4, pop: 59, cells: [['whisper'], ['tape']] })
    expect(moveBlock(low.k, low.state, { id: ID('dome') })).toContain('60')
    const g = I({ equip: [ID('dome')], tier: 4, pop: 60, cells: [['whisper'], ['tape']] })
    tune(g, { you: 3 })
    use(g, ID('dome'))
    expect(mine(g, ['fanclub', 'nightingale'])).toBe(true)
    expect(W(g).cells.tape.owner).toBe('foe')
    expect(W(g).voice.you).toBe(3)
    expect(W(g).zero_def).toEqual(['tape'])
    expect(defenseOf(W(g), 'tape', 'you')).toBe(0)
  })

  it('C 位是我的：對手搶你的格子時防守 +1；每場第一次被下架丟掉手牌「之後」抽 1 張（手牌滿了也抽得到）', () => {
    const g = I({ equip: [ID('center')], tier: 4, cells: SPOTS })
    expect(defenseOf(W(g), 'whisper', 'foe')).toBe(4)
    const h = I({ equip: [ID('center')], tier: 4, foe: 'pr_down', hand: ['card_interview', 'card_wind'] })
    const d = turn(h)
    expect(beats(d, 'opinion.react')).toHaveLength(1)
    expect(beats(d, 'opinion.react')[0]!.text).toContain('抽了')
    expect(beats(d, 'opinion.foe.takedown')[0]!.data.blocked).toBeUndefined()
    // 第二次下架沒有（每場 1）
    expect(beats(turn(h), 'opinion.react')).toHaveLength(0)
    // 先丟再抽：手牌正好滿（上限 5）時，下架丟掉一張，反應抽到 1 張（抽在丟掉之前會抽不到）
    const full = I({ equip: [ID('center')], tier: 4, foe: 'pr_down', hand: ['card_interview', 'card_interview', 'card_interview', 'card_interview', 'card_interview'] })
    const e = turn(full)
    const idx = (tag: string) => e.timeline.findIndex((b) => b.tag === tag)
    expect(idx('opinion.foe.takedown')).toBeLessThan(idx('opinion.react'))
    expect(beats(e, 'opinion.react')[0]!.text).toContain('抽了 1 張')
  })

  it('畢業公演：聲量 +6，風向 +2，這回合多佔兩格；每場 1', () => {
    const g = I({ equip: [ID('graduation')], tier: 2, cells: SPOTS })
    use(g, ID('graduation'))
    expect([W(g).voice.you, W(g).wind, W(g).captures]).toEqual([6, 2, 3])
    expect(moveBlock(g.k, g.state, { id: ID('graduation') })).toMatch(/次數用完了|編輯點不夠/)
  })

  it('為你而唱：你所有的格子這回合與下一回合都設防；風向 +2；每場 1', () => {
    const g = I({ equip: [ID('for_you')], cells: [['whisper', 'wall'], ['doujin', 'tape', 'fanclub', 'sakura', 'kaleido', 'nightingale', 'relay']] })
    solo(W(g))
    tune(g, { foe: 10 })
    use(g, ID('for_you'))
    expect(W(g).wind).toBe(2)
    const caps = (d: ReturnType<typeof turn>): Array<string | null> => beats(d, 'opinion.foe.capture').map((b) => b.data.cell)
    expect(caps(turn(g))).toEqual([null]) // 這回合（第 2 回合）：搶不到
    const two = caps(turn(g)) // 對手接連兩回合：第 3 回合還是搶不到，第 4 回合設防結束
    expect(two[0]).toBeNull()
    expect(two[1]).not.toBeNull()
  })

  it('傳說：編輯點的上限 +1、開場手牌 +1', () => {
    const base = make({ tree: 'idol', tier: 5, equip: [] })
    const g = make({ tree: 'idol', tier: 5, equip: [ID('legend')] })
    const ep = (x: G) => deskOptions(x.k, x.state).find((o) => o.actor === 'pc')!.ep
    expect(ep(g) - ep(base)).toBe(1)
    expect(opened({ tree: 'idol', equip: [ID('legend')] }).hand.length - opened({ tree: 'idol', equip: [] }).hand.length).toBe(1)
  })

  it('大家不要走：你的格子被搶走的那一刻親衛隊立刻搶回來；每場 1（第二次照常被搶）', () => {
    const g = I({ equip: [ID('dont_go')], cells: [['whisper', 'wall', 'relay'], ['doujin', 'tape', 'fanclub', 'sakura', 'kaleido', 'nightingale']] })
    tune(g, { foe: 10 })
    const d = turn1(g)
    expect(beats(d, 'opinion.foe.capture')[0]!.data.from).toBe('you')
    expect(beats(d, 'opinion.react')).toHaveLength(1)
    expect(OPINION_CELLS.filter((c) => W(g).cells[c].owner === 'you').sort()).toEqual(['relay', 'wall', 'whisper'])
    tune(g, { foe: 10 })
    turn1(g)
    expect(OPINION_CELLS.filter((c) => W(g).cells[c].owner === 'you')).toHaveLength(2)
  })

  it('握握手、唱出來：日常，資料寫 daily { kind: handshake／sing }；條件 ability { daily } 對裝著的人成立、沒裝的不成立', () => {
    const test = (g: G, daily: string): boolean => g.k.conditions.test({ kind: 'ability', daily } as never, { state: g.state, actor: 'pc', stats: g.k.stats, timeRules: g.k.timeRules } as never)
    const on = make({ tree: 'idol', equip: [ID('handshake'), ID('sing_out')] })
    expect([test(on, 'handshake'), test(on, 'sing')]).toEqual([true, true])
    const one = make({ tree: 'idol', equip: [ID('handshake')] })
    expect([test(one, 'handshake'), test(one, 'sing')]).toEqual([true, false])
    const off = make({ tree: 'idol', equip: [] })
    expect([test(off, 'handshake'), test(off, 'sing')]).toEqual([false, false])
    expect((abOf(IDOL_A, ID('handshake')).daily as Rec)).toEqual({ kind: 'handshake' })
    expect((abOf(IDOL_A, ID('sing_out')).daily as Rec)).toEqual({ kind: 'sing' })
  })
})

// ===================================================================================================================
describe('偶像：共鳴（路數 resonance[i].opinion）', () => {
  it('2 階：每場輿論戰第一次佔應援圈時防守 −1（只算一次）；1 階沒有', () => {
    const def = (tier: number) => {
      const g = war({ tree: 'idol', equip: [], tier, cells: [['tape'], ['whisper']] })
      const first = defenseOf(W(g), 'fanclub', 'you')
      tune(g, { you: 10 })
      cap(g, 'fanclub')
      // 丟給對手再搶一次：這一場的「第一次」已經用掉了
      W(g).cells.fanclub = { owner: 'foe' }
      return [first, defenseOf(W(g), 'fanclub', 'you')]
    }
    expect(def(2)).toEqual([1, 3])
    expect(def(1)).toEqual([2, 3])
  })

  it('4 階：輿論戰的開場手牌 +1', () => {
    expect(opened({ tree: 'idol', equip: [], tier: 4 }).hand.length - opened({ tree: 'idol', tier: 4 }).hand.length).toBe(1)
  })
})

// ===================================================================================================================
describe('人氣門檻（MEDIA 9.2、9.3；人氣是照人的量表，用 $actor 看用招的人）', () => {
  it('召集要 40、巨蛋要 60：差 1 點不行（原因的句子寫出門檻），到了、超過都行', () => {
    for (const [id, need, tier] of [[ID('summon'), 40, 3], [ID('dome'), 60, 4]] as const) {
      const at = (pop: number) => {
        const g = war({ tree: 'idol', equip: [id], tier, pop, cells: SPOTS })
        return moveBlock(g.k, g.state, { id })
      }
      expect(at(need - 1), id).toContain(String(need))
      expect(at(need), id).toBeNull()
      expect(at(100), id).toBeNull()
    }
  })

  it('夥伴偶像用招：門檻看的是他自己的人氣（need 裡的 $actor 換成用招的人）', () => {
    const mate = makeActor({ id: 'i3', name: '偶像三階', role: 'companion', ext: { paths: [{ path: 'idol', slot: 'main', tier: 3 }] } })
    const g = make({ tree: 'idol', equip: [ID('sing_to_me')], tier: 1, actors: [mate] })
    give(g, [{ op: 'meter', kind: 'popularity', key: 'i3', set: 45 } as Change, { op: 'meter', kind: 'popularity', key: 'pc', set: 5 } as Change])
    begin(g, { desk: ['i3'] })
    expect(W(g).desk[0]!.actor).toBe('i3')
    const mv = movesView(g.k, g.state).moves.find((m) => m.id === ID('summon'))!
    expect(mv.actor).toBe('i3')
    expect(mv.can).toBe(true)
    // 主角自己的人氣只有 5：主角坐的話用不了
    const h = make({ tree: 'idol', equip: [ID('summon')], tier: 3, actors: [mate] })
    give(h, [{ op: 'meter', kind: 'popularity', key: 'i3', set: 45 } as Change, { op: 'meter', kind: 'popularity', key: 'pc', set: 5 } as Change])
    begin(h)
    expect(movesView(h.k, h.state).moves.find((m) => m.id === ID('summon'))!.can).toBe(false)
  })
})

// ===================================================================================================================
describe('這一張補的介面：效果 stance 與 War.stances、反應的 need／out、招的 limit 可以同時有每回合與每一場', () => {
  const patched = (streamer: Rec = {}): Tree[] => {
    const t = lean(STREAMER_A)
    for (const [id, change] of Object.entries(streamer)) Object.assign(abOf(t, id), change)
    return [t, lean(IDOL_A)]
  }
  const blocked = (g: G, id: string): string | null => moveBlock(g.k, g.state, { id })

  it('效果 stance：開戰時開著的姿態記在 war.stances；被動只有開著的算；換姿態不花編輯點，每個人每回合一次，下一回合又可以', () => {
    const g = war({ equip: [ST('host'), ST('lead_rhythm')], stance: ST('host') })
    expect(W(g).stances).toEqual({ pc: ST('host') })
    // 兩個姿態都回了被動，各標自己是哪個姿態；開著的標 open
    expect(W(g).passives.filter((p) => p.stance !== undefined).map((p) => [p.stance, p.open === true])).toEqual([[ST('host'), true], [ST('lead_rhythm'), false]])
    // 帶節奏沒開：它的 foe_release 不算
    const rel = (stanceId: string) => beats(turn1(war({ equip: [ST('host'), ST('lead_rhythm')], stance: stanceId, foe: 'pr_rel' })), 'opinion.foe.release').map((b) => b.data.voice)
    expect(rel(ST('host'))).toEqual([2, 2])
    expect(rel(ST('lead_rhythm'))).toEqual([1, 1])
    use(g, `stance:${ST('lead_rhythm')}`)
    expect(W(g).stances).toEqual({ pc: ST('lead_rhythm') })
    expect(blocked(g, `stance:${ST('host')}`)).toContain('已經換過姿態')
    turn1(g)
    expect(blocked(g, `stance:${ST('host')}`)).toBeNull()
    // 檢視：換姿態的招列在招裡，不花編輯點
    expect(movesView(g.k, g.state).moves.map((m) => [m.id, m.cost])).toEqual([[`stance:${ST('host')}`, 0], [`stance:${ST('lead_rhythm')}`, 0]])
  })

  it('舊的戰役（沒有 stances 這個欄位）讀進來補成空的；效果 stance 指到沒有的姿態不做事', () => {
    const g = war({ equip: [ST('host')] })
    delete (g.state.ext.opinion as Rec).war.stances
    expect(W(g).stances).toEqual({})
    const h = war({ equip: [ST('expose')], trees: patched({ [ST('expose')]: { opinion: { effects: [{ kind: 'stance', id: 'sk_nope' }] } } }) })
    const d = use(h, ST('expose'))
    expect(W(h).stances).toEqual({})
    expect(beats(d, 'opinion.move')[0]!.text).toContain('沒有這個姿態可以換')
  })

  it('OpReact 的 need／out：反應花錢——現金不夠就不發動，夠了發動並記一筆戰役外的 cash 後果；花人情沒有 favor_spend 就不回這個反應', () => {
    const trees = patched({ [ST('hold_back')]: { use: { opinion: { per_war: 1, cash: 200 } } } })
    const poor = war({ equip: [ST('hold_back')], trees, foe: 'pr_mute', cash: 100 })
    tune(poor, { you: 5 })
    turn1(poor)
    expect([W(poor).voice.you, W(poor).out]).toEqual([3, []])
    const rich = war({ equip: [ST('hold_back')], trees, foe: 'pr_mute', cash: 500 })
    tune(rich, { you: 5 })
    turn1(rich)
    expect([W(rich).voice.you, W(rich).wind, W(rich).out]).toEqual([5, 1, [{ kind: 'cash', amount: -200 }]])
    expect(W(rich).passives.find((p) => p.id === ST('hold_back'))!.reacts![0]).toMatchObject({ need: { kind: 'money', wallet: 'cash', min: 200 }, out: [{ kind: 'cash', amount: -200 }], limit: { per: 'war', n: 1 } })
    // favors 還沒有：條件 has_favor 有人答（替身），但效果 favor_spend 沒有人註冊
    const HAS_FAVOR: Feature = { id: 'favor_cond_stub', install: (k) => k.conditions.register({ kind: 'has_favor', owner: 'favor_cond_stub', validate: () => [], test: () => true, describe: () => '要有人情' } as never) }
    const favor = war({ equip: [ST('hold_back')], features: [HAS_FAVOR], trees: patched({ [ST('hold_back')]: { use: { opinion: { per_war: 1, favor: 'small' } } } }) })
    expect(favor.k.effects.has('favor_spend')).toBe(false)
    expect(W(favor).passives.some((p) => p.id === ST('hold_back'))).toBe(false)
  })

  it('OpMove.limit：每回合與每一場可以同時有（陣列）；用完哪一個就擋哪一個，原因的句子對', () => {
    const trees = patched({ [ST('chase')]: { use: { opinion: { edit: 1, per_turn: 1, per_war: 2 } } } })
    const g = war({ equip: [ST('chase')], trees, ep: 9 })
    expect(W(g).passives).toBeDefined()
    const askLimit = (): unknown => movesView(g.k, g.state).moves.find((m) => m.id === ST('chase'))!.limit
    expect(askLimit()).toEqual({ per: 'turn', n: 1, left: 1 })
    use(g, ST('chase'))
    expect(blocked(g, ST('chase'))).toContain('這一回合的次數用完了')
    turn(g)
    tune(g, { ep: 9 })
    use(g, ST('chase'))
    turn(g)
    tune(g, { ep: 9 })
    // 第三回合：每回合的次數有，但整場 2 次已經用完
    expect(blocked(g, ST('chase'))).toContain('這一場的次數用完了')
    expect(askLimit()).toMatchObject({ per: 'war', left: 0 })
  })
})
