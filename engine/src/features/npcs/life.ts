// L6 功能 npcs：NPC 自己的日子與每區名單的變動（NPC_SYSTEM 第 9 節、3.2 節；dev/adr/0016 第六節；dev/work/M2-npc-life.md）。
//
// time.passed（順序 16）：每 3 天一次，跨過幾次補幾次，最多 10 次；用「id 加日子」的固定亂數（種子、人的 id、那個三天的日子），回退、重讀、中途存檔都一樣。
//   對象：名冊上的人（有人登記 in_roster 這種條件時用它問，沒有就略過這一類）、被關注的人、親密度 min_affinity 以上的人。
//   擲什麼（第 9 節那張表裡 M2 做得到的）：自己接了案（行者；錢與升一階）、受傷（3～7 天，狀況 injured，到期自己消掉）、被捕（狀況 arrested；
//   機率照他勢力的對頭的敵對值）、欠債（窮人；狀況 debt）、沉溺上升（到 80 以上狀況 near_sink）、換了義體（一項屬性 +1）。
//   不在這裡（等 M4 與事件的資料）：被挖走（名冊的忠誠）、有了一段關係、溺感邊緣之後的事件。
//   有變化的記一則近況（每人最多 6 則，丟最舊的）；有變化時交一份報告 npc.life（downtime），出事的帶 npc_life 的觸發點：{ npc, what, chaser? }，what 是 injured、arrested、debt、near_sink
//   （名單的變動另有 left、moved、died）；chaser 是追他的勢力（M7-engine-I GG-6；規則表 life.chasers，事件寫 $chaser）。
// 同一個時間點每份已經建好的名單擲一次名單的變動（churn.ts）。
//
// 狀況 id 是核心共用的字彙，掛在那個人的 actor.conditions 上（還不是角色的先變成角色）。
//
// M6-npc-life：「擲什麼」改成資料（內容種類 npc_life；格式與內建的列在 lifeRows.ts；NPC_SYSTEM 9.1、9.2 節）。
//   每個人每個三天：照列的順序，每一列各擲一次（亂數是「種子、人的 id、日子」，每一列的抽數由列的形狀決定，條件成不成立都先抽好，所以加一列不會讓別列的結果換掉）；
//   不擲的：who 對不上、帶被關掉的標籤、intimate 而親密度到了專情的門檻（或這個人這一次已經有一列 intimate 生效）、cooldown_days 之內、requires 不成立。
//   結果：news → 近況；feed → 效果 feed；state → 效果 npc_state；effects → k.effects（內建的來源）；spawn → 效果 event_seed；flag → flag 變更（nl:）；
//   feed、event_seed 有人註冊才給。內建的封閉鍵 job、promote、condition、sink、near_sink、implant、leave 照 M2 的寫法。
//   人在主角身邊（隊伍、同行）、在忙（派工、當店長、躲風頭、休養）、被關著的時候，離得開才做得到的列不擲（heldBack；fix-long T5）；抽數照樣抽，之後的結果不變。
//   存檔規則三項（lifeSettings、setLifeSettings）：npcLifeEvery（0 是關：整個停住、不補擲）、npcLifeCatchup、npcLifeIntimate（null 是關）。
//   效果 npc_news { npc, text }、npc_state { npc, name, hours }（ai: false；W41）；狀態 state.ext.npcs.cooldown、states；日子的三個數字在存檔規則 state.rules（npcLifeEvery、npcLifeCatchup、npcLifeIntimate）。

import type { Actor, AttrId, Change, Condition, Effect, FlagValue, GameState, GameTime, Kernel, ReportDraft } from '../../core'
import { ATTR_IDS, ActionBlocked, DAILY_AT_MINUTE, MINUTES_PER_DAY, Rng, clone, countCrossings, crossings, effectCtx, fromMinutes, hash32, isRecord, isSafeInt, isValidTime, joinSentences, meterOf, tagsAllowed, toMinutes } from '../../core'
import type { LifeOut } from './churn'
import { churnTick, newChurn } from './churn'
import type { LifeRow, LifeResult, PFormula } from './lifeRows'
import { DEFAULT_INTIMATE_AT, LIFE_CATCHUP_RANGE, LIFE_EVERY_RANGE, LIFE_INTIMATE_RANGE, LIFE_ROW_KIND, conditionsOf, lifeRowCrossProblems, lifeRowProblems, lifeRowsOf, usesSelf, whoHits, withSelf } from './lifeRows'
import { LIFE_RULE_KIND, lifeRuleProblems, lifeRules } from './lifeRules'
import { registerMemory } from './memory'
import type { LifeSettingsPatch, NewsItem, Npc, PathRow } from './model'
import { AFFINITY, OWNER, ensureNpcs, knows, npcOf, readNpcs } from './model'
import { SCENE_AFFINITY_RANGE, sceneAffinityOf } from './seduce'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const own = (o: object, key: string): boolean => Object.hasOwn(o, key)

/** 每個人最多留幾則近況（第 9 節）。 */
export const NEWS_MAX = 6
/** 這幾種事會帶 npc_life 的觸發點（狀況的 id）。 */
export const TRIGGER_WHATS = ['injured', 'arrested', 'debt', 'near_sink'] as const

export interface LifeDeps {
  /** 把這個人變成角色要的變更（已經是角色的是空的；查不到丟錯） */
  actorOf(state: GameState, id: string): Change[]
  /** 把一筆資料變成角色（這次推演裡才新生成、還不在狀態裡的人用） */
  buildActor(npc: Npc): Actor
}

/** 這個人的近況（最舊的在前；複製）。 */
export const newsOf = (state: Pick<GameState, 'ext'>, id: string): NewsItem[] => clone(readNpcs(state).news?.[id] ?? [])

/** 填表 npc_news 與效果 npc_news 的 tell 寫的那一格（actor.ext.npc_news）：{ text, upto }。 */
export const NEWS_EXT = 'npc_news'

/** 主角還沒聽過的近況：晚於 actor.ext.npc_news.upto 的那幾則（沒有 npc_news 是全部；最舊的在前）。填表 npc_news 與效果 npc_news 的 tell 共用。 */
export function untoldNewsOf(state: Pick<GameState, 'ext' | 'actors'>, id: string): NewsItem[] {
  const all = newsOf(state, id)
  const got = state.actors[id]?.ext[NEWS_EXT]
  const upto = isRecord(got) && isRecord(got.upto) ? (got.upto as unknown as GameTime) : null
  if (!upto) return all
  const at = toMinutes(upto)
  return all.filter((x) => toMinutes(x.at) > at)
}

// ---- 對象 ----

const memberTest = (k: Kernel, state: GameState): ((id: string) => boolean) =>
  k.conditions.kinds().includes('in_roster')
    ? (id) => k.conditions.test({ kind: 'in_roster', who: id }, { state, stats: k.stats, timeRules: k.timeRules })
    : () => false

/** 跟在主角身邊的人：隊伍裡的，與這一趟召集時排的同行（條件 in_tagalong，有人登記才問）。 */
function withPcTest(k: Kernel, state: GameState): (id: string) => boolean {
  const party = new Set(state.party)
  const ask = k.conditions.kinds().includes('in_tagalong')
  return (id) => party.has(id) || (ask && k.conditions.test({ kind: 'in_tagalong', who: id }, { state, stats: k.stats, timeRules: k.timeRules }))
}

/** 身上有這幾個狀況的人這時候走不開（派工、店長、頻道、輔助面都是 busy；躲風頭；手術後休養）。受傷與被抓另外看。 */
const TIED_UP = ['busy', 'lying_low', 'recovering'] as const

/** 這一次擲的時候他的處境：跟著主角、走不開、被關著、受傷養著。 */
interface Where {
  along: boolean
  tied: boolean
  held: boolean
  hurt: boolean
}

/**
 * 這一列現在不合他的處境（不擲）：
 *  - 被關著：什麼都不擲（近況、貼文寫的都是人在外面做的事）；
 *  - 跟著主角或走不開：接案、受傷、被抓、欠債（找上門借錢）、換義體、外出、被挖走不擲——都要自己一個人在外面；派工另有自己的出事；
 *  - 跟著主角：和別人發展關係（intimate）不擲；
 *  - 受傷養著：不接案。
 */
function heldBack(row: LifeRow, w: Where): boolean {
  if (w.held) return true
  const r = row.result
  if ((w.along || w.tied) && (r.job || r.condition || r.implant || r.leave || r.state)) return true
  if (w.along && row.intimate) return true
  return w.hurt && r.job !== undefined
}

/**
 * 會過自己日子的人（照 id 排）：名冊上的人、被關注的人、親密度 min_affinity 以上的人、主角持約的契約人。主角不算；查不到資料也不是角色的人略過。
 * 「名冊上的人」靠核心的條件 in_roster 問、契約人靠條件 contract（side: holder）問（那個功能沒裝就是空的）。
 */
export function lifeSubjects(k: Kernel, state: GameState): string[] {
  const rules = lifeRules(k).life
  const ids = new Set<string>()
  const isMember = memberTest(k, state)
  for (const id of Object.keys(state.actors)) if (id !== state.pc && isMember(id)) ids.add(id)
  // 主角持約的契約人（有人登記 contract 這種條件時用它問，沒有就略過這一類）
  if (k.conditions.kinds().includes('contract')) {
    const ctx = { state, stats: k.stats, timeRules: k.timeRules }
    for (const id of Object.keys(state.actors)) if (id !== state.pc && k.conditions.test({ kind: 'contract', side: 'holder', npc: id }, ctx)) ids.add(id)
  }
  const s = readNpcs(state)
  for (const [id, r] of Object.entries(s.rel)) if (r.watch) ids.add(id)
  for (const id of new Set([...Object.keys(s.rel), ...Object.keys(state.meters?.[AFFINITY] ?? {})])) if (meterOf(k, state, AFFINITY, id) >= rules.min_affinity) ids.add(id)
  if (state.pc) ids.delete(state.pc)
  return [...ids].filter((id) => own(state.actors, id) || npcOf(k, state, id) !== undefined).sort()
}

// ---- 設定（存檔規則三項） ----

export interface LifeSettings {
  /** 幾天擲一次（1～14）；0 是關：整個 NPC 的日子停住、不補擲 */
  npcLifeEvery: number
  /** 一次最多補擲幾次（0～30） */
  npcLifeCatchup: number
  /** 專情的門檻：對主角的親密度到這個數字，標了 intimate 的列不擲（0～100）；null 是關 */
  npcLifeIntimate: number | null
  /**
   * 誘惑開成人場景前要的親密度（0gl；設定頁的成人相關設定。範圍 SCENE_AFFINITY_RANGE：0～100）。
   * 不在存檔規則 state.rules 裡（那是核心的封閉清單），存在這一局的 ext.npcs.seduceAt；只有調過（或讀到存檔裡有）才有這個欄位，沒有就是預設 SCENE_AFFINITY（10）。
   */
  seduceAffinity?: number
}

const clampInt = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, Math.round(v)))
const everyOk = (v: unknown): v is number => isSafeInt(v) && (v === 0 || (v >= LIFE_EVERY_RANGE[0] && v <= LIFE_EVERY_RANGE[1]))
const catchupOk = (v: unknown): v is number => isSafeInt(v) && v >= LIFE_CATCHUP_RANGE[0] && v <= LIFE_CATCHUP_RANGE[1]
const intimateOk = (v: unknown): v is number | null => v === null || (isSafeInt(v) && v >= LIFE_INTIMATE_RANGE[0] && v <= LIFE_INTIMATE_RANGE[1])

/**
 * 日子規則的現值：讀存檔規則 state.rules 的 npcLifeEvery、npcLifeCatchup、npcLifeIntimate（M6 收尾移進存檔規則；NPC_SYSTEM 9.1：預設 3 天、補 10 次、專情 60）。
 * 壞掉的值（手改的、舊狀態沒有那一鍵）退回預設。規則表 npc_life_rule 原本的 every_days、max_catchup 已經拿掉（k 參數留著，呼叫端不必改）。
 */
export function lifeSettings(state: Pick<GameState, 'rules'> & Partial<Pick<GameState, 'ext'>>, _k?: Pick<Kernel, 'content'>): LifeSettings {
  const rules = (isRecord(state.rules) ? state.rules : {}) as Record<string, unknown>
  const pick = <T>(key: keyof LifeSettingsPatch, ok: (v: unknown) => v is T, dflt: T): T => (Object.hasOwn(rules, key) && ok(rules[key]) ? (rules[key] as T) : dflt)
  // 誘惑的親密度門檻（0gl）存在 ext.npcs；存檔裡沒有（沒調過、舊存檔）就不帶這個欄位，讀的人用預設
  const seduce = state.ext !== undefined && readNpcs({ ext: state.ext }).seduceAt !== undefined ? { seduceAffinity: sceneAffinityOf({ ext: state.ext }) } : {}
  return {
    npcLifeEvery: pick('npcLifeEvery', everyOk, 3),
    npcLifeCatchup: pick('npcLifeCatchup', catchupOk, 10),
    npcLifeIntimate: pick('npcLifeIntimate', intimateOk, DEFAULT_INTIMATE_AT),
    ...seduce,
  }
}

/**
 * 改日子的規則（設定頁；夾在範圍內：幾天 0 或 1～14、補擲 0～30、專情 0～100 或 null）。報告 npc.life_rules（system）。
 * 不是數字、不認得的鍵丟 ActionBlocked；沒有任何變動也回報告（照實寫沒有改）。
 */
export function setLifeSettings(k: Pick<Kernel, 'content'>, state: GameState, patch: Partial<LifeSettings>): ReportDraft {
  const next: LifeSettingsPatch = {}
  let seduceAt: number | undefined
  for (const [key, v] of Object.entries(patch)) {
    if (v === undefined) continue
    if (key === 'npcLifeEvery' || key === 'npcLifeCatchup') {
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new ActionBlocked(`${key === 'npcLifeEvery' ? '幾天擲一次' : '最多補擲幾次'}要是數字。`)
      next[key] = key === 'npcLifeEvery' ? (Math.round(v) <= 0 ? 0 : clampInt(v, LIFE_EVERY_RANGE[0], LIFE_EVERY_RANGE[1])) : clampInt(v, LIFE_CATCHUP_RANGE[0], LIFE_CATCHUP_RANGE[1])
    } else if (key === 'npcLifeIntimate') {
      if (v !== null && (typeof v !== 'number' || !Number.isFinite(v))) throw new ActionBlocked('專情的門檻要是數字，或關掉（null）。')
      next.npcLifeIntimate = v === null ? null : clampInt(v as number, LIFE_INTIMATE_RANGE[0], LIFE_INTIMATE_RANGE[1])
    } else if (key === 'seduceAffinity') {
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new ActionBlocked('誘惑開成人場景要的親密度要是數字。')
      seduceAt = clampInt(v as number, SCENE_AFFINITY_RANGE[0], SCENE_AFFINITY_RANGE[1])
    } else throw new ActionBlocked(`沒有「${key}」這項日子的規則（可以調：npcLifeEvery、npcLifeCatchup、npcLifeIntimate、seduceAffinity）。`)
  }
  const before = lifeSettings(state, k)
  const after = { ...before, ...next }
  const parts: string[] = []
  const every = (n: number): string => (n === 0 ? '關掉（NPC 的日子停住）' : `每 ${n} 天擲一次`)
  if (next.npcLifeEvery !== undefined && next.npcLifeEvery !== before.npcLifeEvery) parts.push(every(after.npcLifeEvery))
  if (next.npcLifeCatchup !== undefined && next.npcLifeCatchup !== before.npcLifeCatchup) parts.push(`一次最多補擲 ${after.npcLifeCatchup} 次`)
  if (next.npcLifeIntimate !== undefined && next.npcLifeIntimate !== before.npcLifeIntimate) parts.push(after.npcLifeIntimate === null ? '專情的門檻關掉' : `專情的門檻是親密度 ${after.npcLifeIntimate}`)
  // 誘惑的門檻不是 NPC 的日子的規則：另外一句，不掛在「NPC 的日子」後面（0i7）
  const seduceText = seduceAt !== undefined && seduceAt !== sceneAffinityOf(state) ? `誘惑開成人場景要的親密度是 ${seduceAt}。` : ''
  const lifeText = parts.length > 0 ? `NPC 的日子：${parts.join('，')}。` : ''
  const text = lifeText + seduceText || 'NPC 日子的規則沒有改變。'
  const changes: Change[] = []
  if (Object.keys(next).length > 0) changes.push({ op: 'rules', patch: next } as Change)
  if (seduceAt !== undefined) changes.push({ op: 'npcs.seduce_affinity', value: seduceAt } as Change)
  return {
    kind: 'system', action: 'npc.life_rules', location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: [{ layer: 'meat', text, tag: 'npc.life_rules' }], changes, outcome: { result: 'life_rules', summary: text },
  }
}

// ---- 一個人在這次推演裡的樣子（每個三天接著上一個） ----

interface Sim {
  id: string
  name: string
  npc: Npc | undefined
  runner: boolean
  wealth: number
  faction: string | undefined
  sink: number
  paths: PathRow[]
  attrs: Record<AttrId, number> | undefined
  /** 傷到什麼時候（總分鐘數）；0 是沒有受傷、Infinity 是沒有期限 */
  injured: number
  arrested: boolean
  debt: boolean
  nearSink: boolean
}

function simOf(k: Kernel, state: GameState, id: string): Sim | null {
  const a: Actor | undefined = own(state.actors, id) ? state.actors[id] : undefined
  const n = npcOf(k, state, id)
  if (!a && !n) return null
  const paths: PathRow[] = clone(n ? n.paths : Array.isArray(a?.ext.paths) ? (a!.ext.paths as PathRow[]) : [])
  const has = (c: string): boolean => !!a && a.conditions.some((x) => x.id === c)
  const inj = a?.conditions.find((x) => x.id === 'injured')
  return {
    id, name: a?.name ?? n!.name, npc: n, runner: n ? n.kind === 'runner' : paths.length > 0, wealth: n?.wealth ?? 3, faction: n?.faction,
    sink: a ? a.sink : n!.sink, paths, attrs: clone(a?.attrs ?? n?.attrs), injured: inj ? (inj.until ?? Infinity) : 0,
    arrested: has('arrested'), debt: has('debt'), nearSink: has('near_sink'),
  }
}

/**
 * 出事時追他的勢力（M7-engine-I GG-6）：規則表 life.chasers 那一種事寫的。'rival' 是他勢力的對頭裡敵對值最高的那個（同分取 rivals 先寫的；
 * 沒有勢力、沒有對頭回 undefined），'none' 不帶，其餘是勢力的 id（內容裡要查得到）。
 */
export function chaserOf(k: Kernel, state: GameState, what: string, faction: string | undefined): string | undefined {
  const want = (lifeRules(k).life.chasers as Record<string, string | undefined>)[what]
  if (want === undefined || want === 'none') return undefined
  if (want !== 'rival') return k.content.has('faction', want) ? want : undefined
  if (faction === undefined) return undefined
  const rivals = k.content.get('faction', faction)?.rivals
  if (!Array.isArray(rivals)) return undefined
  let best: string | undefined
  let hi = -Infinity
  for (const r of rivals.filter(isText)) {
    const v = meterOf(k, state, 'hostility', r)
    if (v > hi) { hi = v; best = r }
  }
  return best
}

/** 他勢力的對頭裡敵對值最高的那個（勢力的資料 rivals：勢力 id 的陣列；沒寫就是 0）。 */
function rivalHostility(k: Kernel, state: GameState, faction: string | undefined): number {
  if (faction === undefined) return 0
  const rivals = k.content.get('faction', faction)?.rivals
  if (!Array.isArray(rivals)) return 0
  return rivals.filter(isText).reduce((hi, r) => Math.max(hi, meterOf(k, state, 'hostility', r)), 0)
}

const mainTier = (paths: PathRow[]): number => paths.find((p) => p.slot === 'main')?.tier ?? 0

/** 這一列對這個人的機率（式子：base ＋ of 的值每 step 點加 per）。 */
function chanceOf(k: Kernel, state: GameState, row: LifeRow, s: Sim, affinity: number): number {
  if (typeof row.p === 'number') return row.p
  const f: PFormula = row.p
  const v = f.of === 'rival_hostility' ? rivalHostility(k, state, s.faction) : f.of === 'sink' ? s.sink : affinity
  return f.base + f.per * Math.floor(v / f.step)
}

/** 這一列的 who 對不對得上這個人（沒寫是所有人；寫了 id 或身分類，陣列是任一個；比對照 whoHits，世界編輯器的 lifeRowReach 用同一條）。 */
function whoMatches(who: LifeRow['who'], s: Sim): boolean {
  if (who === undefined) return true
  return whoHits(who, { id: s.id, ...(s.npc ? { kind: s.npc.kind } : {}), runner: s.runner }).length > 0
}

/** 每一列要抽的數（順序固定：機率、錢、升階、受傷天數、沉溺量、義體的屬性）：條件成不成立都先抽好，不影響下一列。 */
interface Draws {
  roll: number
  cash?: number
  promote?: number
  days?: number
  gain?: number
  attr?: number
}
function drawsOf(rng: Rng, r: LifeResult): Draws {
  const d: Draws = { roll: rng.next() }
  if (r.job) d.cash = rng.int(r.job.cash[0], r.job.cash[1])
  if (r.promote) d.promote = rng.next()
  if (r.condition?.days) d.days = rng.int(r.condition.days[0], r.condition.days[1])
  if (r.sink) d.gain = rng.int(r.sink.gain[0], r.sink.gain[1])
  if (r.implant) d.attr = rng.int(0, ATTR_IDS.length - 1)
  return d
}

const CLOSED_KEYS = ['job', 'condition', 'sink', 'implant', 'leave'] as const
const cdKey = (id: string, row: string): string => `${id}\u0000${row}`

/** 放人：拿掉被捕、留一則近況。 */
const releaseChanges = (id: string, at: GameTime): Change[] => [
  { op: 'actor.condition', id, condition: 'arrested', remove: true },
  { op: 'npcs.life.news', npc: id, at: clone(at), what: 'released', text: '放出來了。' } as Change,
]

/** 這段時間裡 time.passed 要交的報告 npc.life（沒有變化是 null）。純函式，不改狀態。 */
export function lifeDraft(k: Kernel, state: GameState, from: GameTime, to: GameTime, deps: LifeDeps): ReportDraft | null {
  const rules = lifeRules(k)
  const cfg = lifeSettings(state, k)
  const toM = toMinutes(to)
  const out: LifeOut = { changes: [], beats: [], triggers: [], lines: [] }
  const queued = new Set<string>()
  const ensureActor = (id: string, record?: Npc): void => {
    if (own(state.actors, id) || queued.has(id)) return
    out.changes.push(...(record ? [{ op: 'actor.add', actor: deps.buildActor(record) } as Change] : deps.actorOf(state, id)))
    queued.add(id)
  }

  // 受傷到期自己消掉（每一次時間往前走都看）
  const healed: string[] = []
  for (const a of Object.values(state.actors)) {
    if (a.id === state.pc) continue
    if (a.conditions.some((c) => c.id === 'injured' && c.until !== undefined && c.until <= toM)) {
      out.changes.push({ op: 'actor.condition', id: a.id, condition: 'injured', remove: true })
      healed.push(a.name)
    }
  }

  // 被捕的人關滿 life.arrest.days 天自己放出來（每一次時間往前走都看）。沒記期限的（舊存檔、閒暇派出去被抓的）從現在起算
  const held = rules.life.arrest.days * MINUTES_PER_DAY
  const released = new Set<string>()
  // 每個人被關到什麼時候（擲的那個時間點還在裡面就不擲；照時間點看，一步走完與分幾步走完才會一樣）
  const heldUntil = new Map<string, number>()
  for (const a of Object.values(state.actors)) {
    const c = a.id === state.pc ? undefined : a.conditions.find((x) => x.id === 'arrested')
    if (!c) continue
    heldUntil.set(a.id, c.until ?? Infinity)
    if (c.until === undefined) {
      out.changes.push({ op: 'actor.condition', id: a.id, condition: 'arrested', until: toM + held, ...(c.by === undefined ? {} : { by: c.by }), ...(c.note === undefined ? {} : { note: c.note }) })
      out.lines.push(`${a.name}還被關著，大約 ${rules.life.arrest.days} 天後會放出來。`)
    } else if (c.until <= toM) {
      out.changes.push(...releaseChanges(a.id, to))
      released.add(a.id)
      out.lines.push(`${a.name}放出來了。`)
    }
  }
  /** 抓人：掛有期限的 arrested；這一段時間走完之前就關滿了的不掛（回 false） */
  const arrest = (id: string, at: GameTime): boolean => {
    const until = toMinutes(at) + held
    heldUntil.set(id, until)
    if (until <= toM) return false
    out.changes.push({ op: 'actor.condition', id, condition: 'arrested', until })
    return true
  }

  // 幾天擲一次是 0（關）：整個停住、不補擲；補擲上限 0 也沒有點可擲
  const every = cfg.npcLifeEvery * MINUTES_PER_DAY
  const rule = { every, offset: DAILY_AT_MINUTE }
  // 一次最多補 npcLifeCatchup 次：只算最近的那幾個點（（to − 補的上限 × 週期, to］剛好有那麼多個）
  const start = Math.max(toMinutes(from), toM - cfg.npcLifeCatchup * every)
  const ticks = every > 0 && cfg.npcLifeCatchup > 0 && countCrossings(from, to, rule) > 0 ? crossings(fromMinutes(start), to, rule) : []

  if (ticks.length > 0) {
    const rows = lifeRowsOf(k)
    const sims = lifeSubjects(k, state).map((id) => simOf(k, state, id)).filter((s): s is Sim => s !== null)
    // 這次補推裡已經推過 roster.leave 的人不再算成員：同一份報告對同一個人只離開一次（第二筆驗證會失敗）
    const leftRoster = new Set<string>()
    const wasMember = memberTest(k, state)
    const isMember = (id: string): boolean => !leftRoster.has(id) && wasMember(id)
    // 剛放出來的那幾個不算被關著（可能再被抓）
    for (const s of sims) if (released.has(s.id)) s.arrested = false
    const arrested = new Set(Object.values(state.actors).filter((a) => !released.has(a.id) && a.conditions.some((c) => c.id === 'arrested')).map((a) => a.id))
    for (const s of sims) if (s.arrested) arrested.add(s.id)
    const cs = newChurn(k, state)
    const seed = state.rng.seed
    const saved = readNpcs(state).cooldown ?? {}
    const cooldown = new Map<string, number>()
    const coolUntil = (id: string, row: string): number => cooldown.get(cdKey(id, row)) ?? saved[id]?.[row] ?? 0
    // 這次推演裡新立的旗標：後面的列的 requires 要看得到（日子的列自己記「發生過」的 nl: 旗標）
    const newFlags: Record<string, FlagValue> = {}
    const flagsView = (): GameState => (Object.keys(newFlags).length === 0 ? state : { ...state, flags: { ...state.flags, ...newFlags } })
    const closedOnly = new Set(rows.filter((r) => CLOSED_KEYS.some((c) => r.result[c] !== undefined)).map((r) => r.id))
    const intimateAt = cfg.npcLifeIntimate
    const canLeave = k.changes.ops().includes('roster.leave')
    const along = withPcTest(k, state)
    const tiedUp = (id: string, tm: number): boolean => own(state.actors, id)
      && state.actors[id]!.conditions.some((c) => (TIED_UP as readonly string[]).includes(c.id) && (c.until === undefined || c.until > tm))

    for (const t of ticks) {
      const tm = toMinutes(t)
      const day = Math.floor(tm / MINUTES_PER_DAY) + 1
      const at = { ...state, time: t } as GameState
      for (const s of sims) {
        const rng = new Rng(hash32(seed, 'npcs/life', s.id, day))
        const affinity = meterOf(k, state, AFFINITY, s.id)
        let intimateDone = false
        const near = along(s.id)
        const tied = tiedUp(s.id, tm)
        const note = (what: string, text: string, line: string): void => {
          out.changes.push({ op: 'npcs.life.news', npc: s.id, at: t, what, text })
          out.beats.push({ layer: 'meat', actor: s.id, text: line, tag: 'npc.life', data: { npc: s.id, what } })
          out.lines.push(line)
          if ((TRIGGER_WHATS as readonly string[]).includes(what)) {
            const chaser = chaserOf(k, state, what, s.faction)
            out.triggers.push({ point: 'npc_life', where: { npc: s.id, what, ...(chaser !== undefined ? { chaser } : {}) } })
          }
        }

        for (const row of rows) {
          const d = drawsOf(rng, row.result)
          if (!whoMatches(row.who, s)) continue
          if (heldBack(row, { along: near, tied, held: tm < (heldUntil.get(s.id) ?? 0), hurt: s.injured > tm })) continue
          if (!tagsAllowed(state.rules, row.tags)) continue
          if (row.intimate && (intimateDone || (intimateAt !== null && affinity >= intimateAt))) continue
          if (row.cooldown_days !== undefined && tm < coolUntil(s.id, row.id)) continue
          if (!(d.roll < chanceOf(k, state, row, s, affinity))) continue
          const conds = conditionsOf(row.requires)
          if (conds.length > 0) {
            const view = flagsView()
            const ctx = { state: view, actor: s.id, stats: k.stats, timeRules: k.timeRules }
            if (!conds.every((c) => k.conditions.test((usesSelf(c) ? withSelf(c, s.id) : c) as Condition, ctx))) continue
          }

          // 內建的封閉鍵（照 M2 的寫法）：每一個先看這個人現在適不適用；有寫封閉鍵的列，一個都沒生效就是沒中
          const r = row.result
          let hit: { what: string; text: string } | null = null
          const take = (what: string, text: string): void => {
            hit ??= { what, text }
          }
          // 自己接了案：錢是階數越高越多；升一階（主職最高到 max_tier）
          if (r.job) {
            const cash = d.cash! * Math.max(1, mainTier(s.paths))
            const main = s.paths.find((p) => p.slot === 'main')
            if (r.promote && main && main.tier < r.promote.max_tier && d.promote! < r.promote.p) {
              main.tier += 1
              ensureActor(s.id)
              const paths = clone(s.paths)
              out.changes.push({ op: 'actor.ext', id: s.id, key: 'paths', value: paths })
              if (s.npc) out.changes.push({ op: 'npcs.patch', npc: s.id, patch: { paths } })
              take('job', `接了一件案，賺了 ${cash}，主職升到 ${main.tier} 階。`)
            } else take('job', `接了一件案，賺了 ${cash}。`)
          }
          if (r.condition) {
            const c = r.condition
            if (c.id === 'injured' && s.injured <= tm) {
              // 受傷：這段時間走完之前就好了的傷只留近況，不掛狀況（掛上去只會留著一個過期的）
              const until = tm + d.days! * MINUTES_PER_DAY
              if (until > toM) {
                ensureActor(s.id)
                out.changes.push({ op: 'actor.condition', id: s.id, condition: 'injured', until })
              }
              s.injured = until
              take('injured', `受傷了，要養 ${d.days} 天。`)
            } else if (c.id === 'arrested' && !s.arrested && !arrested.has(s.id)) {
              ensureActor(s.id)
              if (arrest(s.id, t)) {
                s.arrested = true
                arrested.add(s.id)
                take('arrested', '被抓走了。')
              } else take('released', '被抓走過一陣子，已經放出來了。')
            } else if (c.id === 'debt' && !s.debt && s.wealth <= (c.wealth_max ?? 1)) {
              ensureActor(s.id)
              out.changes.push({ op: 'actor.condition', id: s.id, condition: 'debt' })
              s.debt = true
              take('debt', '手頭很緊，欠了一筆債，可能會來找你借錢。')
            }
          }
          // 沉溺上升：沉溺 min 以上；到 near_sink.at 以上「溺感邊緣」
          if (r.sink && s.sink >= r.sink.min) {
            const gain = Math.min(d.gain!, r.sink.max - s.sink)
            if (gain > 0) {
              ensureActor(s.id)
              out.changes.push({ op: 'actor.track', id: s.id, track: 'sink', delta: gain })
              s.sink += gain
              // 溺感邊緣會長出「他一個人待在接入席上」的事：跟著主角或走不開的時候先不掛，之後再深的那一次才掛
              if (r.near_sink && s.sink >= r.near_sink.at && !s.nearSink && !near && !tied) {
                out.changes.push({ op: 'actor.condition', id: s.id, condition: 'near_sink' })
                s.nearSink = true
                take('near_sink', '沉得很深，到了溺感的邊緣。')
              } else take('sink', '沉溺又深了一點。')
            }
          }
          // 換了義體：一項屬性 +1，外貌也跟著變一點
          if (r.implant && s.attrs) {
            const attr = ATTR_IDS[d.attr!]!
            if (s.attrs[attr] < r.implant.attr_max) {
              ensureActor(s.id)
              s.attrs[attr] += 1
              out.changes.push({ op: 'npcs.life.attr', npc: s.id, attr, delta: 1 })
              if (s.npc) {
                const implants = (typeof s.npc.look.implants === 'number' ? s.npc.look.implants : 0) + 1
                s.npc = { ...s.npc, attrs: { ...s.attrs }, look: { ...s.npc.look, implants } }
                out.changes.push({ op: 'npcs.patch', npc: s.id, patch: { attrs: { ...s.attrs }, look: { ...s.npc.look } } })
              }
              take('implant', '換了義體，整個人看起來有點不一樣。')
            }
          }
          // 離開名冊（被挖走）：要有名冊的條件與變更；不在名冊上的人沒有可離開的
          if (r.leave && canLeave && isMember(s.id)) {
            out.changes.push({ op: 'roster.leave', who: s.id } as Change)
            leftRoster.add(s.id)
            take('left', '被對家挖走了，離開了你的名冊。')
          }
          if (closedOnly.has(row.id) && hit === null) continue

          // 生效：近況、再接結果的效果、旗標；冷卻與專情的記錄
          const h = hit as { what: string; text: string } | null
          // 近況的句子可以寫 $self（這個人的名字）：句子沒有主詞時用（r52 長局 L7-㉖）
          const news = r.news?.split('$self').join(s.name) ?? h?.text
          if (news !== undefined) note(h?.what ?? row.id, news, r.news !== undefined ? news : `${s.name}${h!.text}`)
          const fx: Effect[] = []
          if (k.effects.has('feed')) for (const f of r.feed ?? []) fx.push({ kind: 'feed', ...(withSelf(f, s.id) as Record<string, unknown>) })
          if (r.state) fx.push({ kind: 'npc_state', npc: s.id, name: r.state.name, hours: r.state.hours })
          for (const e of r.effects ?? []) fx.push(withSelf(e, s.id) as Effect)
          if (r.spawn && k.effects.has('event_seed')) fx.push({ kind: 'event_seed', id: r.spawn.event, ...(r.spawn.p !== undefined ? { p: r.spawn.p } : {}) })
          if (fx.length > 0) {
            // 結果的效果照內建的來源結算（封閉清單的格式照樣驗）；時間用這一次擲的那個時間點，貼文的 delay_hours 從那時算
            const res = k.effects.resolve(fx, effectCtx(k, at, { source: 'builtin', actor: s.id }))
            if (res.errors.length === 0) out.changes.push(...res.changes)
          }
          if (r.flag !== undefined) {
            // 結尾的 _$self 換成這個人的 id（nl:met_$self → 每個人一份；M7-engine-A）
            const flag = withSelf(r.flag, s.id)
            out.changes.push({ op: 'flag', key: flag, value: true })
            newFlags[flag] = true
          }
          if (row.cooldown_days !== undefined) {
            const until = tm + row.cooldown_days * MINUTES_PER_DAY
            out.changes.push({ op: 'npcs.life.cooldown', npc: s.id, row: row.id, until })
            cooldown.set(cdKey(s.id, row.id), until)
          }
          if (row.intimate) intimateDone = true
        }
      }
      churnTick({ k, state, rules, out, isMember, left: leftRoster, ensureActor, arrested, arrest }, cs, day, t)
    }
    if (out.lines.length === 0 && cs.quiet > 0) out.lines.push(`這幾天名單有 ${cs.quiet} 處變動。`)
  }

  if (healed.length > 0) out.lines.push(...healed.map((n) => `${n}的傷養好了。`))
  if (out.changes.length === 0) return null
  const summary = out.lines.length > 0 ? joinSentences(out.lines) : '城裡的人又過了幾天。'
  return {
    kind: 'downtime', action: 'npc.life', location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: out.beats.length > 0 ? out.beats : [{ layer: 'meat', text: summary, tag: 'npc.life' }],
    changes: out.changes, outcome: { result: 'life', summary },
    ...(out.triggers.length > 0 ? { triggers: out.triggers } : {}),
  }
}

// ---- 變更 ----

function registerLifeChanges(k: Kernel): void {
  const text = (v: unknown, what: string): string[] => (isText(v) ? [] : [`${what} 要是 id`])

  // 搬來一個人：新生成的人放進這一區的名單
  k.changes.register<Change & { district: string; npc: Npc; seq: number }>({
    op: 'npcs.life.join', owner: OWNER,
    validate: (state, c) => [
      ...text(c.district, 'district'),
      ...(isRecord(c.npc) && isText(c.npc.id) && !own(readNpcs(state).gen, c.npc.id) ? [] : ['npc 要是新的生成的人']),
      ...(isRecord(c.npc) && isSafeInt(c.npc.age) && c.npc.age >= 18 ? [] : ['所有 NPC 都是成年人：age 要 18 以上']),
      ...(isSafeInt(c.seq) && c.seq >= 0 ? [] : ['seq 要是 0 以上的整數']),
    ],
    apply(state, c) {
      const s = ensureNpcs(state)
      s.gen[c.npc.id] = clone(c.npc)
      const r = (s.rosters[c.district] ??= { built: false, ids: [] })
      if (!r.ids.includes(c.npc.id)) r.ids.push(c.npc.id)
      s.seq[c.district] = Math.max(s.seq[c.district] ?? 0, c.seq)
    },
  })

  // 搬走或死了：離開這一區的名單；沒有關係、不是角色的生成的人整筆丟掉；死了的在資料上記 dead
  k.changes.register<Change & { npc: string; district: string; why: 'left' | 'died'; drop: boolean }>({
    op: 'npcs.life.leave', owner: OWNER,
    validate: (state, c) => [
      ...text(c.npc, 'npc'), ...text(c.district, 'district'),
      ...(c.why === 'left' || c.why === 'died' ? [] : ['why 要是 left 或 died']),
      ...(typeof c.drop === 'boolean' ? [] : ['drop 要是 true 或 false']),
      ...(isText(c.npc) && !npcOf(k, state, c.npc) ? [`查不到 ${c.npc} 這個人`] : []),
      ...(c.drop === true && isText(c.npc) && (!own(readNpcs(state).gen, c.npc) || knows(state, c.npc) || own(state.actors, c.npc)) ? [`${String(c.npc)} 有關係條目或已經是角色，不能整筆丟掉`] : []),
    ],
    apply(state, c) {
      const s = ensureNpcs(state)
      const cur = npcOf(k, state, c.npc)
      if (s.rosters[c.district]) s.rosters[c.district]!.ids = s.rosters[c.district]!.ids.filter((x) => x !== c.npc)
      if (c.drop) {
        delete s.gen[c.npc]
        for (const r of Object.values(s.rosters)) r.ids = r.ids.filter((x) => x !== c.npc)
      } else if (c.why === 'died' && cur) {
        const flags = [...cur.flags.filter((f) => f !== 'dead'), 'dead']
        if (own(s.gen, c.npc)) s.gen[c.npc] = { ...s.gen[c.npc]!, flags }
        else s.over[c.npc] = { ...(s.over[c.npc] ?? {}), flags }
      }
    },
  })

  // 搬去另一區：換名單、住處改成那一區
  k.changes.register<Change & { npc: string; from: string; to: string }>({
    op: 'npcs.life.move', owner: OWNER,
    validate: (state, c) => [
      ...text(c.npc, 'npc'), ...text(c.from, 'from'), ...text(c.to, 'to'),
      ...(c.from === c.to ? ['from 與 to 不能是同一區'] : []),
      ...(isText(c.npc) && !npcOf(k, state, c.npc) ? [`查不到 ${c.npc} 這個人`] : []),
    ],
    apply(state, c) {
      const s = ensureNpcs(state)
      const cur = npcOf(k, state, c.npc)!
      if (s.rosters[c.from]) s.rosters[c.from]!.ids = s.rosters[c.from]!.ids.filter((x) => x !== c.npc)
      const r = (s.rosters[c.to] ??= { built: false, ids: [] })
      if (!r.ids.includes(c.npc)) r.ids.push(c.npc)
      const block = cur.haunts.find((h) => h.district === c.to && h.block !== undefined)?.block
      const home = { district: c.to, ...(block !== undefined ? { block } : {}) }
      if (own(s.gen, c.npc)) s.gen[c.npc] = { ...s.gen[c.npc]!, home }
      else s.over[c.npc] = { ...(s.over[c.npc] ?? {}), home }
    },
  })

  // 一則近況：每個人最多 NEWS_MAX 則，超過的丟最舊的
  k.changes.register<Change & { npc: string; at: GameTime; what: string; text: string }>({
    op: 'npcs.life.news', owner: OWNER,
    validate: (_s, c) => [...text(c.npc, 'npc'), ...(isValidTime(c.at) ? [] : ['at 要是時間']), ...text(c.what, 'what'), ...(isText(c.text) && c.text.length <= 200 ? [] : ['text 要是 200 字以內的字串'])],
    apply(state, c) {
      const s = ensureNpcs(state)
      const all = (s.news ??= {})
      const list = (all[c.npc] ??= [])
      list.push({ at: clone(c.at), what: c.what, text: c.text })
      while (list.length > NEWS_MAX) list.shift()
    },
  })

  // 誘惑開成人場景前要的親密度（0gl）：整局一個數字，存在 ext.npcs.seduceAt（不在存檔規則，那是核心的封閉清單）
  k.changes.register<Change & { value: number }>({
    op: 'npcs.seduce_affinity', owner: OWNER,
    validate: (_s, c) => (isSafeInt(c.value) && c.value >= SCENE_AFFINITY_RANGE[0] && c.value <= SCENE_AFFINITY_RANGE[1] ? [] : [`value 要是 ${SCENE_AFFINITY_RANGE[0]}～${SCENE_AFFINITY_RANGE[1]} 的整數`]),
    apply(state, c) { ensureNpcs(state).seduceAt = c.value },
  })

  // 日子的列的冷卻（M6-npc-life）：這個人這一列到哪一刻之前不擲（總分鐘）
  k.changes.register<Change & { npc: string; row: string; until: number }>({
    op: 'npcs.life.cooldown', owner: OWNER,
    validate: (_s, c) => [...text(c.npc, 'npc'), ...text(c.row, 'row'), ...(isSafeInt(c.until) ? [] : ['until 要是整數（總分鐘）'])],
    apply(state, c) {
      const s = ensureNpcs(state)
      const all = (s.cooldown ??= {})
      ;(all[c.npc] ??= {})[c.row] = c.until
    },
  })

  // 帶期限的標記（效果 npc_state）：同名的換成新的期限；這個人已經到期的順手清掉
  k.changes.register<Change & { npc: string; name: string; until: number }>({
    op: 'npcs.life.state', owner: OWNER,
    validate: (_s, c) => [...text(c.npc, 'npc'), ...text(c.name, 'name'), ...(isSafeInt(c.until) ? [] : ['until 要是整數（總分鐘）'])],
    apply(state, c) {
      const s = ensureNpcs(state)
      const mine = ((s.states ??= {})[c.npc] ??= {})
      const now = toMinutes(state.time)
      for (const [name, until] of Object.entries(mine)) if (until <= now) delete mine[name]
      mine[c.name] = c.until
    },
  })

  // 換了義體：角色身上的一項屬性（資料上的屬性由 npcs.patch 另外改）
  k.changes.register<Change & { npc: string; attr: AttrId; delta: number }>({
    op: 'npcs.life.attr', owner: OWNER,
    validate: (state, c) => [
      ...(isText(c.npc) && own(state.actors, c.npc) ? [] : [`${String(c.npc)} 還不是角色`]),
      ...((ATTR_IDS as readonly unknown[]).includes(c.attr) ? [] : [`attr 要是 ${ATTR_IDS.join('、')}`]),
      ...(isSafeInt(c.delta) ? [] : ['delta 要是整數']),
    ],
    apply(state, c) {
      const a = state.actors[c.npc]!
      a.attrs[c.attr] = Math.max(1, a.attrs[c.attr] + c.delta)
    },
  })
}

// ---- 安裝 ----

/** 載入完之後的檢查：npc_life 的條件與效果的引用（封閉清單、feed 的格式、事件查得到）。給 npcs 的 ready 用。 */
export const lifeProblems = (k: Kernel): string[] => lifeRowCrossProblems(k, lifeRowsOf(k))

const nameOf = (k: Kernel, state: GameState, id: string): string => state.actors[id]?.name ?? npcOf(k, state, id)?.name ?? id
const known = (k: Kernel, state: GameState, id: string): boolean => own(state.actors, id) || npcOf(k, state, id) !== undefined

// 效果 npc_news、npc_state（ai: false：AI 與玩家要的結果不能用；W41）
// npc_news 兩種寫法：{ npc, text } 替他記一則新的近況；{ npc, tell: true }（M7-DD7，GNS-1：說悄悄話）主角聽到他一則還沒聽過的近況——
// 最舊的那一則（untoldNewsOf）：寫 actor.ext.npc_news = { text: 那一則, upto: 那一則的時間 }（重逢時的填表 npc_news 從它之後接著寫），報告多一行「近況：……」。
// 他要是角色；一則都沒有就整筆拿掉，提醒「他最近沒什麼新鮮事」。
function registerLifeEffects(k: Kernel): void {
  interface NewsEffect extends Effect { npc: string; text?: string; tell?: true }
  const told = (state: GameState, e: NewsEffect): NewsItem | undefined => (state.actors[e.npc] ? untoldNewsOf(state, e.npc)[0] : undefined)
  k.effects.register<NewsEffect>({
    kind: 'npc_news', owner: OWNER, ai: false,
    validate: (raw) => [
      ...(isText(raw.npc) ? [] : ['npc 要是人的 id']),
      ...(raw.tell !== undefined
        ? [...(raw.tell === true ? [] : ['tell 只能寫 true（主角聽到他一則還沒聽過的近況）']), ...(raw.text === undefined ? [] : ['寫了 tell 就不寫 text（聽到的是他已經有的近況）'])]
        : isText(raw.text) && raw.text.length <= 200 ? [] : ['text 要是 200 字以內的字串（或寫 tell: true）']),
      ...Object.keys(raw).filter((f) => !['kind', 'asked', 'npc', 'text', 'tell'].includes(f)).map((f) => `${f}：沒有這個欄位（npc、text、tell）`),
    ],
    clamp: (e, ctx) => {
      if (!known(k, ctx.state, e.npc)) return { effect: null, note: { from: e.npc, to: null, limit: 'npc_news', notice: '查不到這個人，這則近況沒有記下來。' } }
      if (e.tell && !told(ctx.state, e)) return { effect: null, note: { from: e.npc, to: null, limit: 'npc_news', notice: `${nameOf(k, ctx.state, e.npc)}最近沒什麼新鮮事。` } }
      return { effect: e }
    },
    toChanges: (e, ctx): Change[] => {
      if (!e.tell) return [{ op: 'npcs.life.news', npc: e.npc, at: clone(ctx.state.time), what: 'news', text: e.text! }]
      const item = told(ctx.state, e)
      return item ? [{ op: 'actor.ext', id: e.npc, key: NEWS_EXT, value: { text: item.text, upto: clone(item.at) } }] : []
    },
    describe: (e, ctx) => (e.tell ? `近況：${told(ctx.state, e)?.text ?? ''}` : `近況：${nameOf(k, ctx.state, e.npc)}${e.text}`),
  })
  interface ReleaseEffect extends Effect { npc: string }
  const isHeld = (state: GameState, id: string): boolean => state.actors[id]?.conditions.some((c) => c.id === 'arrested') === true
  k.effects.register<ReleaseEffect>({
    kind: 'npc_release', owner: OWNER, ai: false,
    validate: (raw) => [
      ...(isText(raw.npc) ? [] : ['npc 要是人的 id']),
      ...Object.keys(raw).filter((f) => !['kind', 'asked', 'npc'].includes(f)).map((f) => `${f}：沒有這個欄位（npc）`),
    ],
    clamp: (e, ctx) => (isHeld(ctx.state, e.npc) ? { effect: e } : { effect: null, note: { from: e.npc, to: null, limit: 'npc_release', notice: `${known(k, ctx.state, e.npc) ? nameOf(k, ctx.state, e.npc) : '這個人'}沒有被關著。` } }),
    toChanges: (e, ctx): Change[] => releaseChanges(e.npc, ctx.state.time),
    describe: (e, ctx) => `${nameOf(k, ctx.state, e.npc)}放出來了`,
  })
  interface StateEffect extends Effect { npc: string; name: string; hours: number }
  k.effects.register<StateEffect>({
    kind: 'npc_state', owner: OWNER, ai: false,
    validate: (raw) => [
      ...(isText(raw.npc) ? [] : ['npc 要是人的 id']),
      ...(isText(raw.name) && Array.from(raw.name).length <= 20 ? [] : ['name 要是 20 字以內的字串']),
      ...(typeof raw.hours === 'number' && Number.isFinite(raw.hours) && raw.hours > 0 && raw.hours <= 24 * 365 ? [] : ['hours 要是大於 0、不超過一年的小時數']),
    ],
    clamp: (e, ctx) => (known(k, ctx.state, e.npc) ? { effect: e } : { effect: null, note: { from: e.npc, to: null, limit: 'npc_state', notice: '查不到這個人，這個狀況沒有記下來。' } }),
    toChanges: (e, ctx): Change[] => [{ op: 'npcs.life.state', npc: e.npc, name: e.name, until: toMinutes(ctx.state.time) + Math.round(e.hours * 60) }],
    describe: (e, ctx) => `${nameOf(k, ctx.state, e.npc)}：${e.name}（${e.hours} 小時）`,
  })
}

export function installLife(k: Kernel, deps: LifeDeps): void {
  k.content.defineKind({ kind: LIFE_RULE_KIND, owner: OWNER, overridable: true, validate: lifeRuleProblems })
  // 日子的列（M6-npc-life）：一列一筆；同 id 的後載入的包蓋掉前面的，沒給時用內建的（lifeRows.ts）
  k.content.defineKind({ kind: LIFE_ROW_KIND, owner: OWNER, overridable: true, validate: lifeRowProblems })
  registerLifeChanges(k)
  registerLifeEffects(k)
  registerMemory(k)
  k.hooks.on('time.passed', OWNER, ({ state, from, to }) => {
    const draft = lifeDraft(k, state, from, to, deps)
    return draft ? [draft] : undefined
  }, 16)
}
