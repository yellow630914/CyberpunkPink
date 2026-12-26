// L6 功能 scene 的一步一步：場景裡的行動、連接、感載與高潮、NPC 的一步、每回合的結算。全部是純的：
// 拿現在的狀態做一份工作副本（Play），照規則改它，改完由 end.ts 與 index.ts 把差異寫成報告的變更。
// 規格：LEWD_SYSTEM 3.5 節（一～六點、第八點）；CORE_RULES 4.2 節；dev/work/M2-scene.md；M4-scene-seats（座位：Play 裡的人一律是角色的 id）。

import type { ActorId, Condition, GameState, Kernel, RollPart, SyncGear, SyncRule, TimelineBeat } from '../../core'
import { SYNC_GEARS, attrMod, checkParts, clone, deriveRng, isRecord, isSyncGear, makeCheck, syncBlocks, syncRuleOf } from '../../core'
import type { ActionId, BodyRec, CircleRec, Die, DieSpec, Dice, EndReason, LinkRec, PairNature, PairRec, PositionEntry, SceneDef, SceneRaw, SceneRules, Seat, SeatState, SoloPose } from './model'
import {
  ACTION_NAME, BASE_PARTS, NO_DIE, bumpDie, STATES_MAX, POSITION_KIND, TALK_PARTS, beat, bodyOf, dieGroups, dieHasDice, dieRange, gearCapOf, gearIndexOf, hasTendencyTag, isBasicContact, isNoDie, knowOf, defaultPosition, filteredOut, knownPositions, knownSkills, switchablePositions, normalizeSeats,
  openingFit, openingInit, parseDice, parseDie, partName, poseHasPart, poseReaches, resolvePick, rollDie, saidText, sceneDefOf, sceneRules, sensitivityOf, sexRecordOf, soloPoses, startGear, statOr, tendencyTagIds, MAX_LINES,
} from './model'
import type { OnceEntry, OnceKind, PerRoundEntry, Resonance } from './night'
import { BIND_TAG, ONCE_SCOPE, condEnv, resonanceOf, styleMatches, withRules } from './night'
import type { NightUseDef, PartBonus, ReactionAt, SceneCondEnv, SceneFx, TimedKind, Trigger } from './skills'
import { CYBER_TAG, mostSensitive, sceneCondHolds, withVs } from './skills'
import type { SeatFx } from './model'
import { watchedNow, recordingNow } from './watch'
import { carriedMounts, holdsKey, lockOf, mountOf } from './mount'

// ---- 輸入 ----

export interface PartPick { my_part?: string; their_part?: string }

/**
 * 玩家（與 NPC 的一步）的輸入。end_turn 不是第十種行動：把回合交出去，沒用完的行動點留到下回合。
 * target 是對誰（角色的 id；一對一時沒給就是對方）。
 */
export type SceneInput =
  | { kind: 'dominate' | 'yield' | 'tease' | 'restrain' | 'stop' | 'end_turn' | 'faster' | 'slower'; target?: ActorId }
  /** 夜課技能（M7-night-skills）：tag 是要選對方「有」的一個標籤的技能（照那本來演、換成你喜歡的）選的那一個；姿態是開或關 */
  | { kind: 'skill'; id: string; pick?: PartPick; target?: ActorId; tag?: string }
  | { kind: 'item'; id: string; pick?: PartPick; target?: ActorId }
  | { kind: 'talk'; text?: string; pick?: PartPick; target?: ActorId }
  | { kind: 'switch'; position: string; target?: ActorId }
  | { kind: 'gear'; gear: SyncGear; target?: ActorId }
  /** 換圈（2 行動點）：離開這一圈，加入別的圈；circle 是別的圈的 id */
  | { kind: 'move_circle'; circle: string }
  /** 把別圈的一個人叫過來（1 行動點）；who 是他的 id */
  | { kind: 'call'; who: ActorId }
  /** 共鳴給的特殊動作（M4-night-resonance；每場一次）：set_init 把你和他的主動權直接設成 value（70 或 30）、fit_floor 把你和他的契合拉到共鳴寫的那個數 */
  | { kind: 'once'; id: 'set_init' | 'fit_floor'; value?: number; target?: ActorId }
  /** 脫下或換上一件衣服（共鳴 free_dress 給的行動；第一次不花行動點，之後照 cost.dress；只花行動點、記一行，真正的穿脫由 gear 在場景外做） */
  | { kind: 'dress' }
  /** 反應技能的開關（NS-FOLLOW-1、GNS-3；不花行動點、不算行動）：id 是反應技能；開著的關掉、關著的打開。只有主角有 */
  | { kind: 'react_switch'; id: string }
  /**
   * 拿掉一個狀態（0kn-S2；ITEMS 7.3 節規則 1）：state 是狀態的 id，target 是他身上的（沒給是自己）；自己拿或幫別人拿都是 1 行動點（狀態可以改），鎖要過機械的檢定。
   * 掛載的「解開」（0kn-S4）沿用這個行動，不寫 state、改寫 link（掛載連接的 id；戴的人就是那條連接的 to）：1 行動點，鎖著的要有鑰匙或過機械檢定
   */
  | { kind: 'unstate'; state?: string; link?: number; target?: ActorId }

const KINDS: readonly string[] = ['dominate', 'yield', 'tease', 'restrain', 'stop', 'end_turn', 'skill', 'item', 'talk', 'switch', 'gear', 'move_circle', 'call', 'faster', 'slower', 'once', 'dress', 'react_switch', 'unstate']

/** 輸入的格式問題（一句）；沒有問題是 null。 */
export function inputProblem(input: unknown): string | null {
  if (typeof input !== 'object' || input === null || typeof (input as { kind?: unknown }).kind !== 'string') return '要給一個行動：{ kind: ... }。'
  const i = input as Record<string, unknown>
  if (!KINDS.includes(i.kind as string)) return `沒有「${String(i.kind)}」這種行動。`
  if (i.kind === 'react_switch' && (typeof i.id !== 'string' || !i.id)) return '反應的開關要指明是哪一個技能（id）。'
  if (i.kind === 'unstate' && ((typeof i.state === 'string' && i.state !== '') === (i.link !== undefined))) return '拿掉狀態要指明是哪一個狀態（state），或解開哪一個掛著的東西（link）：兩個寫一個。'
  if (i.kind === 'unstate' && i.link !== undefined && !(typeof i.link === 'number' && Number.isSafeInteger(i.link))) return 'link 要是連接的 id（整數）。'
  if ((i.kind === 'skill' || i.kind === 'item') && (typeof i.id !== 'string' || !i.id)) return `${ACTION_NAME[i.kind]}要指明是哪一個（id）。`
  if (i.kind === 'switch' && (typeof i.position !== 'string' || !i.position)) return '切換體位（單人是切換姿勢）要指明換成哪一個（position）。'
  if (i.kind === 'gear' && !isSyncGear(i.gear)) return `換檔要指明換到哪一檔（gear：${SYNC_GEARS.join('、')}）。`
  if (i.kind === 'move_circle' && (typeof i.circle !== 'string' || !i.circle)) return '換圈要指明換到哪一圈（circle）。'
  if (i.kind === 'call' && (typeof i.who !== 'string' || !i.who)) return '叫人過來要指明叫誰（who）。'
  if (i.kind === 'once' && (i.id !== 'set_init' && i.id !== 'fit_floor')) return '夜課的功夫要指明是哪一個（id：set_init、fit_floor）。'
  if (i.kind === 'once' && i.value !== undefined && typeof i.value !== 'number') return 'value 要是數字。'
  if (i.target !== undefined && (typeof i.target !== 'string' || !i.target)) return 'target 要是角色的 id。'
  if (i.kind === 'skill' && i.tag !== undefined && (typeof i.tag !== 'string' || !i.tag)) return 'tag 要是標籤的 id。'
  if (i.pick !== undefined) {
    const p = i.pick as Record<string, unknown>
    if (typeof p !== 'object' || p === null || (p.my_part !== undefined && typeof p.my_part !== 'string') || (p.their_part !== undefined && typeof p.their_part !== 'string')) return 'pick 要是 { my_part?, their_part? }。'
  }
  return null
}

/** 行動花幾點（技能與道具照自己的 scene.ap；w 是做的人，共鳴的行動點花費與「第一次切換體位不花」看他；沒給就是原本的規則數字）。 */
export function costOf(p: Play, input: SceneInput, w?: ActorId): number {
  switch (input.kind) {
    case 'switch': return w !== undefined && p.freeSwitch(w) ? 0 : (w !== undefined ? p.rulesFor(w) : p.rules).cost.switch
    case 'tease': return w !== undefined && p.freeTease(w) ? 0 : (w !== undefined ? p.rulesFor(w) : p.rules).cost.tease
    // 被動 free_talk（整夜開麥）：每回合第一次說話不花行動點
    case 'talk': return w !== undefined && !p.solo && p.onceReady(w, 'free_talk') ? 0 : (w !== undefined ? p.rulesFor(w) : p.rules).cost.talk
    case 'dress': return w !== undefined && p.freeDress(w) ? 0 : (w !== undefined ? p.rulesFor(w) : p.rules).cost.dress
    case 'once': return (w !== undefined ? p.onceOf(w, input.id) : null)?.ap ?? 0
    case 'unstate': return p.unstateCost(w ?? p.pc, input)
    case 'dominate': case 'yield': case 'restrain': case 'move_circle': case 'call': case 'faster': case 'slower':
      return (w !== undefined ? p.rulesFor(w) : p.rules).cost[input.kind]
    case 'skill': {
      // 姿態開著時再用一次是收起：不花行動點
      const def = sceneDefOf(p.k, 'skill', input.id)?.def
      if (def?.ud?.use === 'stance' && w !== undefined && p.stanceOn(w, input.id, input.target ?? w)) return 0
      return def?.ap ?? 0
    }
    case 'item': return sceneDefOf(p.k, 'item', input.id)?.def.ap ?? 0
    default: return 0
  }
}

/** 單人時一件技能或道具能不能用（資料的 solo 欄位；沒寫：道具 ok、技能 no）。 */
export function soloGate(def: Pick<SceneDef, 'solo'>, kind: 'skill' | 'item'): 'ok' | 'audience' | 'no' {
  return def.solo ?? (kind === 'item' ? 'ok' : 'no')
}

// ---- 配對：用哪個部位接對方的哪個部位 ----

interface PairCand { mine: string[]; theirs: string[]; tag: string | null; asPart?: string; double?: boolean; /** 掛載（0kn-S4）：自己的部位不被這條連接佔住 */ mount?: boolean; /** 道具用了就多出來的部位（adds_parts；0ic）：自己的部位本來沒有也接得上 */ adds?: string[] }
type Pair = { mine: string; theirs: string }
export type PairResult = Pair | { reasons: string[] }

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n))
const sameEnd = (a: readonly string[], role: string, part: string): boolean => a[0] === role && a[1] === part

/** AI 給的一串行動最多收幾個（再多的當作不合規丟掉）。 */
export const MAX_MOVES = 12

/** scene_talk 給的契合的範圍（AI_TASKS 4.2 節）：−5～+10；目的的進度 0～+20。 */
const TALK_ENV_FIT = [-5, 10] as const

/** 這一步的外面來的東西（SceneEnv 的一部分）：說話的結果。 */
export interface TalkEnv { fit: number; goal?: number; agree?: boolean }
/** 每個人各一份說話的結果：鍵是說話的人（角色的 id）。 */
export type TalkEnvs = Record<ActorId, TalkEnv>

/** 效果裡作用在對象身上的那一份（主動與道具的每個對象各做一次）；其餘是自己的那一份（只做一次）。 */
const TARGET_FX = ['their_load', 'fit', 'init', 'afterglow', 'reveal', 'climax_init'] as const
function splitFx(fx: SceneFx): { target: SceneFx; self: SceneFx } {
  const target: Record<string, unknown> = {}
  const self: Record<string, unknown> = {}
  for (const [key, v] of Object.entries(fx)) {
    if (key === 'fx') continue
    if ((TARGET_FX as readonly string[]).includes(key)) target[key] = v
    else self[key] = v
  }
  if (fx.climax_init) self.climax_init = fx.climax_init
  const on = (fx.fx ?? []).filter((f) => f.on === 'target')
  const mine = (fx.fx ?? []).filter((f) => f.on !== 'target')
  return { target: { ...(target as SceneFx), ...(on.length > 0 ? { fx: on } : {}) }, self: { ...(self as SceneFx), ...(mine.length > 0 ? { fx: mine } : {}) } }
}
/** 用出去的那一下（on_use）併進效果：對象的感載、契合、主動權加在一起；自己的感載。 */
function withOnUse(fx: SceneFx, on: NightUseDef['on_use']): SceneFx {
  const out: SceneFx = { ...fx }
  if (on.their_load.length > 0) out.their_load = [...on.their_load, ...(fx.their_load ?? [])]
  if (on.my_load.length > 0) out.my_load = [...on.my_load, ...(fx.my_load ?? [])]
  if (on.fit) out.fit = (fx.fit ?? 0) + on.fit
  if (on.init) out.init = (fx.init ?? 0) + on.init
  return out
}

export class Play {
  readonly s: SceneRaw
  readonly rules: SceneRules
  /** 場景裡每一個人的 id（這一圈的座位加別的圈的人），感載、餘韻、敏感度等都為他們各記一份 */
  readonly everyone: ActorId[]
  readonly load: Record<ActorId, number>
  readonly glow: Record<ActorId, number>
  readonly loadMax: Record<ActorId, number>
  readonly glowMax: Record<ActorId, number>
  readonly apMax: Record<ActorId, number>
  /** 人的敏感度有效值；一個部位受到的再加上 body 的修正（partMod） */
  readonly sens: Record<ActorId, number>
  /** 掛點 scene.body 問來的：多出來的部位、敏感度的修正、部位的標籤 */
  readonly body: Record<ActorId, BodyRec>
  /** 同步原則的表（核心）與每個人現在開得到的最高一檔 */
  readonly sync: SyncRule
  readonly gearCap: Record<ActorId, SyncGear>
  /** 這一步開始時的感載與餘韻（寫變更時算差） */
  readonly was: { load: Record<ActorId, number>; glow: Record<ActorId, number> }
  ended: EndReason | null = null
  /** 這一步的每一拍（給報告的 timeline） */
  beats: TimelineBeat[] = []
  /** 說話的原文（報告的 input） */
  said: string | undefined
  /** 用掉的消耗品 */
  consumed: string | null = null
  /** 這一步的保養費（0kn-S4：掛載的 upkeep_per_use 每次用出累加；寫變更時扣錢） */
  upkeep = 0
  /** 外面（AI 的 scene_talk）給的說話結果：有的話這一步的說話用它，不擲檢定 */
  /** 外面來的說話結果，每個人一份（鍵是說話的人；SceneEnv.talk） */
  talkEnv: TalkEnvs | undefined
  /** 單人的姿勢（內建的五個加資料的）；不是單人時是空的 */
  readonly poses: SoloPose[]
  /** 每個人這一場生效的共鳴（M4-nightclass；沒有夜課、沒有共鳴的資料時每個人都是空的） */
  readonly res: Record<ActorId, Resonance>
  private readonly ruleCache = new Map<ActorId, SceneRules>()

  constructor(readonly k: Kernel, readonly state: GameState, scene: SceneRaw, readonly dice: Dice) {
    this.s = clone(scene)
    this.rules = sceneRules(k)
    this.poses = this.s.kind === 'solo' ? soloPoses(k) : []
    this.everyone = [...new Set([...this.s.seats.map((x) => x.id), ...this.s.circles.flatMap((c) => [...c.people, ...(c.out ?? [])])])].filter((id) => !!state.actors[id])
    const per = <T>(f: (id: ActorId) => T): Record<ActorId, T> => Object.fromEntries(this.everyone.map((id) => [id, f(id)])) as Record<ActorId, T>
    const mod = (id: ActorId, attr: 'resolve' | 'reflex' | 'charm'): number => attrMod(k.stats.effectiveAttr(state, id, attr))
    this.res = per((id) => resonanceOf(k, state, id, this.s.kind === 'solo'))
    // 共鳴 load_cap：成人場景裡感載上限的加減（只在場景裡有效，所以不走衍生數值；NIGHT_LESSONS 身體 2 階）
    // 進行中的場景裡，衍生數值 load_cap 已經帶著共鳴那一筆（被動效果的來源 night）：先扣掉再加，才不會算兩次（場景還沒開、在別的狀態上試算時沒有那一筆，扣的是 0）
    const nightCap = (id: ActorId): number => k.passives.parts(state, id, 'stat', 'load_cap').filter((x) => x.source === 'night').reduce((n, x) => n + x.value, 0)
    this.loadMax = per((id) => Math.max(1, statOr(k, state, id, 'load_cap', 20 + mod(id, 'resolve') * 3) - nightCap(id) + (this.res[id]?.load_cap ?? 0)))
    this.glowMax = per((id) => statOr(k, state, id, 'afterglow_cap', 3))
    this.apMax = per((id) => Math.max(1, statOr(k, state, id, 'ap_max', 4 + Math.floor((mod(id, 'reflex') + mod(id, 'charm')) / 2))))
    this.sens = per((id) => sensitivityOf(k, state, id))
    this.body = per((id) => bodyOf(k, state, id, this.s.layer))
    this.sync = syncRuleOf(k.content)
    this.gearCap = per((id) => gearCapOf(k, state, id))
    normalizeSeats(this.s, this.gearCap)
    this.load = per((id) => clamp(state.actors[id]!.load, 0, this.loadMax[id]! - 1))
    this.glow = per((id) => state.actors[id]!.afterglow)
    this.was = { load: { ...this.load }, glow: { ...this.glow } }
  }

  // ---- 基本的讀 ----

  get pc(): ActorId { return this.s.pc }
  /** 單人的一場（沒有對象、沒有主動權；契合換成節奏）。 */
  get solo(): boolean { return this.s.kind === 'solo' }
  /** 單人現在的姿勢（不是單人時是 null；姿勢的 id 查不到時退到第一個）。 */
  get pose(): SoloPose | null { return this.solo ? this.poses.find((x) => x.id === this.s.position) ?? this.poses[0] ?? null : null }
  /** 現在的體位（單人是姿勢）的名字。 */
  positionName(): string { return this.solo ? this.pose?.name ?? '' : this.pos.name }
  /** 一個體位或姿勢 id 的名字（查不到就是 id）。 */
  posNameOf(id: string): string { return (this.k.content.get(POSITION_KIND, id)?.name as string | undefined) ?? this.poses.find((x) => x.id === id)?.name ?? id }
  /** 這一圈每個人的 id（座位的順序，第一個是主角；含失神退出的）。 */
  get ids(): ActorId[] { return this.s.seats.map((x) => x.id) }
  /** 這一圈現在還在的人（沒退出）。 */
  activeIds(): ActorId[] { return this.s.seats.filter((x) => !x.out).map((x) => x.id) }
  /** 這一圈現在還在的、不是這個人的人。 */
  activeOthers(id: ActorId): ActorId[] { return this.activeIds().filter((x) => x !== id) }
  /** 一對一的對方（第一個還在的非主角座位；都退出了是第二個座位；沒有別人是主角自己）。 */
  get partnerId(): ActorId { return this.activeOthers(this.s.pc)[0] ?? this.s.seats.find((x) => x.id !== this.s.pc)?.id ?? this.s.pc }
  /** 主角對這個對象的那一份契合與主動權（沒有時給一份用不到的預設，不寫回去）。 */
  get pair(): PairRec { return this.s.pairs[this.partnerId] ?? { fit: 0, init: 50, first: false } }
  seat(id: ActorId): Seat { return this.s.seats.find((x) => x.id === id)! }
  isPc(id: ActorId): boolean { return id === this.s.pc }
  /** 一對一時的對方；沒有別人（單人）是它自己。 */
  opp(id: ActorId): ActorId { return this.activeIds().find((x) => x !== id) ?? this.ids.find((x) => x !== id) ?? id }
  /** 這個人在這一圈裡嗎（沒退出）。 */
  inCircle(id: ActorId): boolean { return this.s.seats.some((x) => x.id === id && !x.out) }
  /** 這個人現在和哪些人有接觸（SC-contact；dev/adr/0080 第一節）：不是說話的連接（技能、道具、基本接觸建立的）；照連接建立的順序、只算還在這一圈的、不重複。 */
  contactWith(id: ActorId): ActorId[] {
    const out: ActorId[] = []
    for (const l of this.s.links) {
      // 說話的連接不算；掛載（道具接在對方身上）不算碰到彼此（放的那一下用 PairRec.hand 記）
      if (l.kind === 'talk' || l.mount) continue
      const o = l.by === id ? l.to : l.to === id ? l.by : null
      if (o !== null && this.inCircle(o) && !out.includes(o)) out.push(o)
    }
    // 道具直接碰過對方（沒有接部位、沒建連接的那種；0in）
    for (const [x, rec] of Object.entries(this.s.pairs)) {
      if (rec.hand !== true || !this.inCircle(x) || !this.inCircle(this.s.pc)) continue
      const o = id === this.s.pc ? x : id === x ? this.s.pc : null
      if (o !== null && !out.includes(o)) out.push(o)
    }
    return out
  }
  /** a、b 之間有沒有接觸的連接（誰建立的都算；兩個人都要還在這一圈）。 */
  hasContact(a: ActorId, b: ActorId): boolean {
    return this.inCircle(a) && this.inCircle(b) && (this.s.links.some((l) => l.kind !== 'talk' && !l.mount && ((l.by === a && l.to === b) || (l.by === b && l.to === a))) || this.handBetween(a, b))
  }
  /** a、b 之間有沒有「道具直接碰過」的記號（PairRec.hand；只有主角與別人這一對才記）。 */
  private handBetween(a: ActorId, b: ActorId): boolean {
    const x = this.isPc(a) ? b : this.isPc(b) ? a : null
    return x !== null && this.s.pairs[x]?.hand === true
  }
  /** 這一步在算的「主角的那一對」：另一端是誰（P33：只有主角對每個人記契合與主動權；NPC 對 NPC 沒有）。 */
  ctx: ActorId | null = null
  ctxOf(a: ActorId, b: ActorId): ActorId | null {
    const x = this.isPc(a) ? b : this.isPc(b) ? a : null
    return x !== null && this.s.pairs[x] !== undefined ? x : null
  }
  /** w 與 t 這一對的契合與主動權記在哪個人名下（主角對他）：主角與別人才有（P33）；沒有是 null。 */
  pairIdOf(w: ActorId, t: ActorId): ActorId | null {
    const x = this.isPc(w) ? t : this.isPc(t) ? w : null
    return x !== null && this.s.pairs[x] !== undefined ? x : null
  }
  private pairAt(x?: ActorId): { id: ActorId; rec: PairRec } | null {
    const id = x ?? this.ctx ?? (this.activeOthers(this.s.pc).length === 1 ? this.activeOthers(this.s.pc)[0]! : null)
    const rec = id !== null ? this.s.pairs[id] : undefined
    return id !== null && rec ? { id, rec } : null
  }
  actor(id: ActorId) { return this.state.actors[id]! }
  /** 文字裡的稱呼：主角是「你」，別人是他的名字。 */
  name(id: ActorId): string { return this.isPc(id) ? '你' : this.actor(id).name }
  /** 一對一的舊名字（'pc' 或 'partner'）：報告的舊鍵與畫面資料用。 */
  who(id: ActorId): 'pc' | 'partner' { return this.isPc(id) ? 'pc' : 'partner' }
  /** 現在的體位；這份內容裡沒有了（拿掉了世界包、這個人數也沒有別的可換；讀檔時先由 lost.ts 換）退到一份空的，場景照樣做得完。 */
  get pos(): PositionEntry {
    return this.k.content.get<PositionEntry>(POSITION_KIND, this.s.position) ?? { id: this.s.position, name: this.s.position, people: this.s.seats.length, roles: [], links: [], mult: {} }
  }
  /**
   * 體位由誰決定（P34）：主角對這一圈每個人的主動權都在 50 以上時是主角；否則是主角對他主動權最低的那一個（一對一就是主動權在誰手上）。
   */
  decider(): ActorId {
    let low: ActorId | null = null
    for (const x of this.activeOthers(this.s.pc)) if (low === null || (this.s.pairs[x]?.init ?? 50) < (this.s.pairs[low]?.init ?? 50)) low = x
    return low === null || (this.s.pairs[low]?.init ?? 50) >= 50 ? this.s.pc : low
  }
  /** 一對一時的舊名字：主動權在誰手上（同 decider）。 */
  holder(): ActorId { return this.decider() }
  resolveMod(id: ActorId): number { return attrMod(this.k.stats.effectiveAttr(this.state, id, 'resolve')) }
  mult(id: ActorId): number { return this.solo ? this.pose?.mult ?? 1 : this.pos.mult[this.s.roles[id] ?? ''] ?? 1 }
  isUpper(id: ActorId): boolean { return !this.solo && this.pos.roles.find((r) => r.id === this.s.roles[id])?.upper === true }
  tagName(tag: string): string { return (this.k.content.get('tendency_tag', tag)?.name as string | undefined) ?? tag }
  /** 這個人現在那一檔的規則（檢定加減、感載倍率、全檔的行動點與沉溺）。 */
  gearRule(id: ActorId): SyncRule['gears'][SyncGear] { return this.sync.gears[this.seat(id).gear] }
  /** 受到的感載乘這一檔的倍率（淺 ×0.5、標準 ×1、深 ×1.5、全 ×2.5）。 */
  gearMult(id: ActorId): number { return this.gearRule(id).loadPct / 100 }
  /** 自己擲的檢定加這一檔的加減（來源 sync）。 */
  gearParts(id: ActorId): RollPart[] {
    const r = this.gearRule(id)
    return r.check ? [{ label: `${r.name}檔`, value: r.check, source: 'sync' }] : []
  }
  /** 這個人開不了這一檔的原因，每個沒夠的條件一句（核心 syncBlocks；開得了是空的）。 */
  gearReasons(id: ActorId, gear: SyncGear): string[] { return syncBlocks(this.k, this.state, id, gear) }
  /** 自己造成的感載與契合：每一層餘韻 +10%。 */
  boost(src: ActorId): number { return 1 + this.rulesFor(src).glow_bonus * this.glow[src]! }

  /** 這個人用的規則數字：規則加上他生效的共鳴（rules；沒有共鳴就是原本那一份）。 */
  rulesFor(id: ActorId): SceneRules {
    let r = this.ruleCache.get(id)
    if (!r) {
      r = withRules(this.rules, this.res[id]?.rules ?? {})
      this.ruleCache.set(id, r)
    }
    return r
  }

  /** 這個人每回合的感載自然消退：現實 2 + mod(意志)（最少 0）；內海是 net_load_decay（沒有人定義這個數值是 0）。 */
  decayOf(id: ActorId): number {
    const base = this.s.layer === 'net'
      ? (this.k.stats.hasStat('net_load_decay') ? Math.max(0, Math.floor(this.k.stats.stat(this.state, id, 'net_load_decay'))) : 0)
      : Math.max(0, 2 + this.resolveMod(id))
    // 感載消退的百分比（衍生數值 decay_pct，藥功能定義；0km-W13）：−50 減半、−100 不消退；負的向下取整、正的向上取整
    const pct = this.k.stats.hasStat('decay_pct') ? this.k.stats.stat(this.state, id, 'decay_pct') : 0
    return pct === 0 ? base : Math.max(0, pct < 0 ? Math.floor((base * (100 + pct)) / 100) : Math.ceil((base * (100 + pct)) / 100))
  }

  /** 這個人現在切換體位不花行動點嗎（共鳴 free_switch：這一場前幾次；單人沒有）。 */
  freeSwitch(id: ActorId): boolean {
    // 反應「換我在上面」給的那一次（free_grant）
    if ((this.s.seats.find((x) => x.id === id)?.free_grant ?? 0) > 0 && !this.solo) return true
    const n = this.res[id]?.free_switch ?? 0
    return n > 0 && !this.solo && (this.s.seats.find((x) => x.id === id)?.free_used ?? 0) < n
  }

  /** 這個人有的某一種共鳴特殊動作（沒有是 null）。 */
  onceOf(id: ActorId, kind: OnceKind): OnceEntry | null { return this.res[id]?.once.find((x) => x.kind === kind) ?? null }
  /** 這個人這一場（或這一回合）已經用過這一種了嗎。 */
  usedOnce(id: ActorId, kind: OnceKind): boolean {
    const n = this.s.seats.find((x) => x.id === id)?.once?.[kind]
    return n !== undefined && (ONCE_SCOPE[kind] === 'scene' || n === this.s.round)
  }
  /** 有這一種而且還沒用掉。 */
  onceReady(id: ActorId, kind: OnceKind): boolean { return this.onceOf(id, kind) !== null && !this.usedOnce(id, kind) }
  private markOnce(id: ActorId, kind: OnceKind): void {
    const seat = this.seat(id)
    seat.once = { ...(seat.once ?? {}), [kind]: ONCE_SCOPE[kind] === 'scene' ? 1 : this.s.round }
  }
  /** 這個人現在挑逗不花行動點嗎（共鳴 free_tease：每回合第一次）。 */
  freeTease(id: ActorId): boolean { return !this.solo && this.onceReady(id, 'free_tease') }
  /** 這個人現在脫換衣服不花行動點嗎（共鳴 free_dress：每場第一次）。 */
  freeDress(id: ActorId): boolean { return this.onceReady(id, 'free_dress') }

  /** 這個人有哪些部位：基本的七個＋actor.ext.scene.parts＋掛點 scene.body 回答的。 */
  partsOf(id: ActorId): string[] { return [...new Set([...BASE_PARTS, ...knowOf(this.actor(id)).parts, ...(this.body[id]?.parts ?? []), ...(this.s.seats.find((x) => x.id === id)?.parts_extra ?? [])])] }
  /** 這個人的某個部位對敏感度的修正（掛點 scene.body；沒有回答是 0）。 */
  partMod(id: ActorId, part: string | undefined): number { return part === undefined ? 0 : (this.body[id]?.sensitivity[part] ?? 0) + (this.s.seats.find((x) => x.id === id)?.part_sense?.[part] ?? 0) }
  /** 受到感載時用的敏感度：人的有效值加被接的那個部位的修正（P64）。 */
  sensAt(id: ActorId, part?: string): number { return this.sens[id]! + this.partMod(id, part) }

  /** 記一句進整場紀錄與這一步的拍子。said 是主角說話的原文（saidText 收下的；FIX-scene-said）：有才寫進那一句與那一拍的 data.said。 */
  /** 這個 Play 寫過的每一句（拍子的位置、有沒有進整場的每回合一句、tag）：perform 做完把行動的主句排在後果前面用（mainFirst） */
  private trace: Array<{ beat: number; inLines: boolean; tag?: string }> = []

  line(w: ActorId, text: string, tag?: string, data?: Record<string, unknown>, said?: string): void {
    // 「等著」沒有內容：這一步的紀錄（beats）照寫，整場的每回合一句（s.lines）不列（0id）
    // 0i8：這個人這一回合什麼都沒做就交出去的，列一句「這一回合沒有動作」，不然列表上他的那一回合不見了、回合數像是跳號
    const idle = tag === 'end_turn' && !this.s.lines.some((l) => l.round === this.s.round && l.who === w)
    if (tag !== 'end_turn' || idle) {
      this.s.lines.push({ round: this.s.round, who: w, text: idle ? `${this.isPc(w) ? '你' : this.name(w)}這一回合沒有動作。` : text, ...(said !== undefined ? { said } : {}) })
      if (this.s.lines.length > MAX_LINES) this.s.lines.splice(0, this.s.lines.length - MAX_LINES)
    }
    // 主動權剛換手（fx-1）：記在這一句的拍子上（造成它的那個行動的那一句）
    const swaps = this.takeSwaps()
    const withSwap = swaps.length > 0 ? { ...(data ?? {}), init_swap: swaps } : data
    this.beats.push(beat(w, text, tag, said !== undefined ? { ...(withSwap ?? {}), said } : withSwap))
    this.trace.push({ beat: this.beats.length - 1, inLines: tag !== 'end_turn' || idle, ...(tag !== undefined ? { tag } : {}) })
  }

  /**
   * 主動權換手（fx-1；dev/adr/0124）：addInit 讓一對的主動權跨過 50（誰手上換了）時記一筆，下一句 line 的拍子帶走（data.init_swap）；
   * 沒有下一句的（回合結束的推移、共鳴）由 sceneDraft 掛在這一步最後一拍。with 是這一對的對方，to 是現在拿著主動權的人。只是紀錄，規則不看
   */
  private swaps: Array<{ with: ActorId; to: ActorId }> = []
  takeSwaps(): Array<{ with: ActorId; to: ActorId }> {
    const out = this.swaps
    this.swaps = []
    return out
  }

  // ---- 夜課的六種用法（M7-night-skills；skills.ts；dev/adr/0050） ----

  /** 場景的條件的環境：看這一份工作副本；「算是穿著那個風格」（wear_style）蓋上條件 style、skin_style 與風格一致。 */
  cenv(): SceneCondEnv {
    const env = condEnv(this.k, this.state, this.s, (id, tag) => this.wears(id, tag))
    return {
      ...env,
      granted: (id, tag) => this.granted(id, tag),
      other: (c, actor) => {
        if ((c.kind === 'style' || c.kind === 'skin_style') && typeof c.tag === 'string' && this.wears(actor, c.tag)) return true
        // 算帶著的標籤（0km-AP；grantsOf）：獸化改造、傾向標籤（人偶）。沒給的條件照 k.conditions 判斷
        if (c.kind === 'beast' && this.granted(typeof c.who === 'string' ? c.who : actor, 'beast')) return true
        if (c.kind === 'tendency_tag' && typeof c.tag === 'string' && c.state !== 'deep' && this.granted(actor, `tag:${c.tag}`)) return true
        if (!this.k.conditions.kinds().includes(c.kind)) return false
        try { return this.k.conditions.test(c, { state: this.state, actor, stats: this.k.stats, timeRules: this.k.timeRules }) } catch { return false }
      },
    }
  }
  /** 一條條件對 me 成不成立（vs 是「對方」，填進沒寫 vs 的 scene_*）。 */
  testCond(c: Condition, me: ActorId, vs?: ActorId): boolean { return sceneCondHolds(this.cenv(), withVs(c, vs), me) }
  /** 一串條件都成立（空的就是成立）。 */
  holds(list: readonly Condition[] | undefined, me: ActorId, vs?: ActorId): boolean { return !list || list.every((c) => this.testCond(c, me, vs)) }

  /** 這個人身上還有效的某一種有回合數的效果（回合還沒過、次數還沒用完）。 */
  fxOf(id: ActorId, kind: TimedKind): SeatFx[] {
    return (this.s.seats.find((x) => x.id === id)?.fx ?? []).filter((f) => f.kind === kind && (f.until === undefined || f.until >= this.s.round) && (f.uses === undefined || f.uses > 0))
  }
  /** 用掉一次（有 uses 的第一筆）。 */
  private spendFx(id: ActorId, kind: TimedKind): void {
    const f = this.fxOf(id, kind).find((x) => x.uses !== undefined)
    if (f) f.uses = f.uses! - 1
  }
  /** 這個人現在算是穿著這個風格嗎（換成你喜歡的、變身；0km-AP：狀態、飾品給的 style:<風格> 也算）。 */
  wears(id: ActorId, tag: string): boolean { return this.fxOf(id, 'wear_style').some((f) => f.tag === tag) || this.granted(id, `style:${tag}`) }
  /**
   * 這個人現在算帶著哪些標籤（0km-AP；0kn M 類「算數」）：座位上的狀態（grants；grants_to: by 算在放狀態的人身上）、有回合數的 grant、
   * 掛著的東西（掛載的 grants）、穿著的飾品與共鳴（scene_passive.grants）。條件判斷處（cenv）統一讀這裡：本來就有的條件照舊，這裡是多給的一個來源。
   */
  grantsOf(id: ActorId): string[] {
    const out: string[] = []
    for (const seat of this.s.seats) for (const st of seat.states ?? []) if (st.grants && (st.grants_to === 'by' ? st.by : seat.id) === id) out.push(...st.grants)
    for (const f of this.fxOf(id, 'grant')) if (f.tag) out.push(f.tag)
    for (const l of this.s.links) if (l.mount && l.to === id) out.push(...(mountOf(this.k, l.source)?.grants ?? []))
    out.push(...(this.res[id]?.grants ?? []))
    return out
  }
  granted(id: ActorId, tag: string): boolean { return this.grantsOf(id).includes(tag) }
  /** 這個人借到這個標籤嗎（照那本來演：對方用掛這個標籤的技能時，算你也有）。 */
  borrows(id: ActorId, tag: string): boolean { return this.fxOf(id, 'borrow_tag').some((f) => f.tag === tag) }

  /** 一個人最敏感的部位（部位的敏感度修正最高的）。 */
  sensitivePart(t: ActorId): string | null { return mostSensitive(this.partsOf(t), (part) => this.partMod(t, part)) }
  /** 開場指定的部位（只看這裡）：w 對 t 的。 */
  focusOf(w: ActorId, t: ActorId): string | undefined { return this.s.focus?.[w]?.[t] }
  /** 開場：每個有 focus 的人對每個別人指定一個部位（主角照 given，不是那個人的部位或沒給時用最敏感的部位）。 */
  pickFocus(given: Record<ActorId, string>): void {
    for (const w of this.activeIds()) {
      if (!this.res[w]?.focus) continue
      const out: Record<ActorId, string> = {}
      for (const t of this.activeOthers(w)) {
        const want = this.isPc(w) ? given[t] : undefined
        const part = want !== undefined && this.partsOf(t).includes(want) ? want : this.sensitivePart(t)
        if (part) out[t] = part
      }
      if (Object.keys(out).length > 0) this.s.focus = { ...(this.s.focus ?? {}), [w]: out }
    }
  }
  /** 揭開對方的部位（聽診、目光不放）。 */
  private reveal(w: ActorId, t: ActorId, parts: string[]): void {
    const seat = this.seat(w)
    const have = seat.revealed?.[t] ?? []
    seat.revealed = { ...(seat.revealed ?? {}), [t]: [...new Set([...have, ...parts])] }
  }
  /** 部位的加成對這一條連接成立嗎（at：focus、revealed、cyber、部位 id；side：自己的或對方的部位）。 */
  private bonusHits(b: PartBonus, w: ActorId, t: ActorId, mine: string, theirs: string): boolean {
    const who = b.side === 'mine' ? w : t
    const part = b.side === 'mine' ? mine : theirs
    if (b.at === 'focus') return b.side !== 'mine' && this.focusOf(w, t) === part
    if (b.at === 'revealed') return b.side !== 'mine' && !!this.seat(w).revealed?.[t]?.includes(part)
    if (b.at === CYBER_TAG) return this.tagged(who, part, CYBER_TAG)
    return b.at === part
  }
  /** 這個人對這一條連接所有成立的部位加成（被動的與用過的連接技能留下的）。 */
  partBonuses(w: ActorId, t: ActorId, mine: string, theirs: string): PartBonus[] {
    return [...(this.res[w]?.part_bonus ?? []), ...(this.s.seats.find((x) => x.id === w)?.bonus ?? [])].filter((b) => this.bonusHits(b, w, t, mine, theirs))
  }

  /** 夜課技能用過幾次：這一場、這一回合。 */
  usedCount(w: ActorId, id: string): { scene: number; round: number; to: ActorId[] } {
    const u = this.s.seats.find((x) => x.id === w)?.used?.[id]
    return { scene: u?.n ?? 0, round: u && u.round === this.s.round ? u.rn : 0, to: u?.to ?? [] }
  }
  private markUsed(w: ActorId, id: string, t?: ActorId): void {
    const seat = this.seat(w)
    const u = seat.used?.[id] ?? { n: 0, round: this.s.round, rn: 0 }
    const rn = u.round === this.s.round ? u.rn + 1 : 1
    const to = t !== undefined && t !== w ? [...new Set([...(u.to ?? []), t])] : u.to
    seat.used = { ...(seat.used ?? {}), [id]: { n: u.n + 1, round: this.s.round, rn, ...(to && to.length > 0 ? { to } : {}) } }
  }
  /** 每場、每回合的次數用完了的原因。 */
  private limitBlocks(w: ActorId, id: string, limit: { scene?: number; round?: number } | undefined): string[] {
    if (!limit) return []
    const n = this.usedCount(w, id)
    if (limit.scene !== undefined && n.scene >= limit.scene) return [`這一場已經用過 ${n.scene} 次了（每場 ${limit.scene} 次）。`]
    if (limit.round !== undefined && n.round >= limit.round) return [`這一回合已經用過了（每回合 ${limit.round} 次）。`]
    return []
  }

  /** 擲一串骰（負的是減輕）。 */
  private rollAll(list: readonly string[] | undefined): number {
    return (list ?? []).reduce((sum, d) => sum + rollDie(this.dice, parseDie(d) ?? NO_DIE), 0)
  }
  /** 感載落在 x 身上（負的減輕）。 */
  private loadOn(x: ActorId, list: readonly string[] | undefined, src: ActorId): number {
    if (!list || list.length === 0 || !this.inCircle(x)) return 0
    return this.applyLoad(x, this.rollAll(list), src)
  }

  /**
   * 一份效果（觸發、主動、反應、說話、道具共用）：t 是對象（觸發的那個人）；recipients 是主動的作用對象（連著的每個人、這一圈、自己）。
   * 順序：對象的感載與契合、主動權 → 連著的、這一圈的 → 自己的感載 → 目的 → 有回合數的效果 → 部位與揭露。回傳這一下的數字（記在那一拍）。
   */
  applyFx(w: ActorId, fx: SceneFx, t: ActorId | null, o: { pick?: string } = {}): Record<string, number> {
    const out: Record<string, number> = {}
    const add = (key: string, n: number): void => { if (n) out[key] = (out[key] ?? 0) + n }
    const climaxed = (x: ActorId, before: number): void => {
      if (fx.climax_init && this.seat(x).climax > before) this.addInit(fx.climax_init, w, this.pairIdOf(w, x) ?? undefined)
    }
    if (t !== null && t !== w && !this.ended) {
      const before = this.seat(t).climax
      add('target_load', this.loadOn(t, fx.their_load, w))
      climaxed(t, before)
      if (fx.fit) add('fit', this.addFit(fx.fit, w, this.pairIdOf(w, t) ?? undefined))
      if (fx.init) this.addInit(fx.init, w, this.pairIdOf(w, t) ?? undefined)
      if (fx.afterglow) {
        const g = this.glow[t]!
        this.glow[t] = Math.max(0, Math.min(this.glowMax[t]!, g + fx.afterglow))
        add('afterglow', this.glow[t]! - g)
      }
      if (fx.reveal === 'sensitive') { const part = this.sensitivePart(t); if (part) this.reveal(w, t, [part]) }
      if (fx.reveal === 'parts') this.reveal(w, t, this.partsOf(t))
    }
    for (const x of fx.linked_load || fx.linked_fit ? this.contactWith(w) : []) {
      if (this.ended) break
      const before = this.seat(x).climax
      add('linked_load', this.loadOn(x, fx.linked_load, w))
      climaxed(x, before)
      if (fx.linked_fit) add('linked_fit', this.addFit(fx.linked_fit, w, this.pairIdOf(w, x) ?? undefined))
    }
    if (fx.circle_fit) for (const x of this.activeOthers(w)) add('circle_fit', this.addFit(fx.circle_fit, w, this.pairIdOf(w, x) ?? undefined))
    // 沒有對象時的主動權（變身）：對連著的每個人
    if (t === null && fx.init) for (const x of this.contactWith(w)) this.addInit(fx.init, w, this.pairIdOf(w, x) ?? undefined)
    if (fx.my_load) add('my_load', this.loadOn(w, fx.my_load, w))
    if (fx.goal && this.s.goal_progress !== null) {
      const before = this.s.goal_progress
      this.s.goal_progress = Math.max(0, Math.min(100, before + fx.goal))
      add('goal', this.s.goal_progress - before)
    }
    const seat = this.seat(w)
    if (fx.next_dominate_dice) seat.dom_dice = (seat.dom_dice ?? 0) + fx.next_dominate_dice
    if (fx.restrain_full) seat.restrain_full = this.s.round
    if (fx.extra_part && !this.partsOf(w).includes(fx.extra_part)) seat.parts_extra = [...(seat.parts_extra ?? []), fx.extra_part]
    if (fx.any_part) seat.any_part = true
    for (const f of fx.fx ?? []) {
      const on = f.on === 'target' && t !== null ? t : w
      const tag = f.tag === '@pick' ? o.pick : f.tag
      if ((f.kind === 'borrow_tag' || f.kind === 'wear_style' || f.kind === 'grant') && !tag) continue
      const target = this.seat(on)
      target.fx = [...(target.fx ?? []).filter((x) => x.until === undefined || x.until >= this.s.round), {
        kind: f.kind, by: w, ...(f.value !== undefined ? { value: f.value } : {}), ...(tag ? { tag } : {}), ...(f.rounds !== undefined ? { until: this.s.round + f.rounds - 1 } : {}), ...(f.uses !== undefined ? { uses: f.uses } : {}),
      }]
    }
    return out
  }

  /** 被動的觸發（克制時、高潮時、說話時、每回合第一次主導或挑逗、每次主導）：w 的每一條成立的各做一次；t 是對方（觸發的那個人或行動的對象）。 */
  fire(w: ActorId, at: Trigger, t: ActorId | null): void {
    for (const e of this.res[w]?.on ?? []) {
      if (this.ended) return
      if (e.at !== at || !this.holds(e.when, w, t ?? undefined)) continue
      const r = this.applyFx(w, e.effect, t)
      this.beats.push(beat(w, this.isPc(w) ? '（夜課的功夫起了作用。）' : `（${this.name(w)}的夜課功夫起了作用。）`, 'night.passive', { skill: e.src, at, ...r }))
    }
  }

  /** 反應（對方切換體位、感載要到上限、對方克制）：reactors 裡第一個有、條件成立、行動點夠、次數還有的反應技能做一次；回傳做了的那一份效果（沒有是 null）。 */
  react(at: ReactionAt, reactors: readonly ActorId[], by: ActorId): { who: ActorId; fx: SceneFx } | null {
    for (const r of reactors) {
      if (r === by || !this.inCircle(r)) continue
      for (const id of knownSkills(this.k, this.state, r)) {
        const info = sceneDefOf(this.k, 'skill', id, this.actor(r))
        const ud = info?.def.ud
        if (!info || !ud || ud.use !== 'reaction' || ud.at !== at) continue
        if (this.reactOff(r, id)) continue
        if (this.seat(r).ap < ud.ap || this.limitBlocks(r, id, ud.limit).length > 0) continue
        if (info.tag && !hasTendencyTag(this.actor(r), info.tag)) continue
        if (!this.holds(ud.needs, r, by)) continue
        this.spend(r, ud.ap)
        this.markUsed(r, id, by)
        const data = ud.effect.halve || ud.effect.cancel || ud.effect.take_switch ? {} : this.applyFx(r, ud.effect, by)
        this.line(r, this.isPc(r) ? `你用上「${info.name}」。` : `${this.name(r)}用上「${info.name}」。`, 'night.reaction', { skill: id, at, ...data })
        return { who: r, fx: ud.effect }
      }
    }
    return null
  }

  /** 這個人把這個反應技能關掉了嗎（GNS-3：預設開）。 */
  reactOff(w: ActorId, id: string): boolean { return this.s.seats.find((x) => x.id === w)?.react_off?.includes(id) === true }
  /** 反應的開關：開著的關掉、關著的打開（不花行動點）；全開時座位不留 react_off。 */
  private reactSwitch(w: ActorId, id: string, name: string): void {
    const seat = this.seat(w)
    const off = this.reactOff(w, id)
    if (off) {
      seat.react_off = seat.react_off!.filter((x) => x !== id)
      if (seat.react_off.length === 0) delete seat.react_off
    } else seat.react_off = [...(seat.react_off ?? []), id]
    const me = this.isPc(w) ? '你' : this.name(w)
    this.beats.push(beat(w, off ? `（${me}讓「${name}」時機到了自動用上。）` : `（${me}不讓「${name}」自動用上。）`, 'night.react_switch', { id, on: off }))
  }

  /** 這個人開著的姿態（自己開的與別人放在他身上的）。 */
  stancesOf(id: ActorId): Array<{ id: string; by: ActorId; def: NonNullable<NightUseDef['stance']>; name: string }> {
    const out: Array<{ id: string; by: ActorId; def: NonNullable<NightUseDef['stance']>; name: string }> = []
    for (const st of this.s.seats.find((x) => x.id === id)?.stances ?? []) {
      const info = sceneDefOf(this.k, 'skill', st.id, this.actor(st.by))
      if (info?.def.ud?.stance) out.push({ id: st.id, by: st.by, def: info.def.ud.stance, name: info.name })
    }
    return out
  }
  /** 受到的感載倍率：有回合數的 load_mult 與姿態的 load_mult 相乘。 */
  loadMultOf(id: ActorId): number {
    let m = 1
    for (const f of this.fxOf(id, 'load_mult')) m *= f.value ?? 1
    for (const st of this.stancesOf(id)) m *= st.def.load_mult
    // 道具的狀態（ITEMS 7.3 節規則 1）：每個狀態受到的感載 +load_mult（加起來再乘，最多三個）
    const sm = (this.s.seats.find((x) => x.id === id)?.states ?? []).reduce((n, st) => n + st.load_mult, 0)
    if (sm > 0) m *= 1 + sm
    return m
  }

  /** 狀態擋住的自己的部位（不能用來建立連接；道具的 state.blocks）。 */
  blockedParts(id: ActorId): ReadonlySet<string> {
    return new Set((this.s.seats.find((x) => x.id === id)?.states ?? []).flatMap((st) => st.blocks))
  }
  /** 擋住這個部位的狀態是哪一件道具的（給原因句用）。 */
  blockerName(id: ActorId, part: string): string {
    const st = (this.s.seats.find((x) => x.id === id)?.states ?? []).find((x) => x.blocks.includes(part))
    return st ? (sceneDefOf(this.k, 'item', st.source)?.name ?? st.id) : part
  }

  // ---- 狀態的新鍵（0kn-S2）：no_receive、no_talk、hold_below、per_round、拿掉狀態 ----

  /** 這個人身上的所有狀態。 */
  statesOf(id: ActorId): readonly SeatState[] { return this.s.seats.find((x) => x.id === id)?.states ?? [] }
  /** 這個人身上第一個帶著這個鍵的狀態（沒有是 undefined）。 */
  stateWith(id: ActorId, key: 'no_talk' | 'hold_below' | 'per_round'): SeatState | undefined { return this.statesOf(id).find((st) => st[key] !== undefined) }
  /** 狀態是哪件道具放的（道具的名字；查不到是狀態的 id）。 */
  stateName(st: Pick<SeatState, 'id' | 'source'>): string { return sceneDefOf(this.k, 'item', st.source)?.name ?? st.id }
  /** 狀態讓別人也接不上來的部位（no_receive）。 */
  unreceivable(id: ActorId): ReadonlySet<string> { return new Set(this.statesOf(id).flatMap((st) => st.no_receive ?? [])) }
  /** 感載最多能到幾（hold_below：上限前 N 點停住；沒有這種狀態是無限大）。 */
  holdCap(id: ActorId): number {
    const caps = this.statesOf(id).filter((st) => st.hold_below !== undefined).map((st) => Math.max(0, this.loadMax[id]! - st.hold_below!))
    return caps.length > 0 ? Math.min(...caps) : Infinity
  }

  /** 拿掉一個狀態要花幾點行動點：自己拿照狀態的 self_remove（沒寫是 1），幫別人拿是 1。 */
  unstateCost(w: ActorId, input: Extract<SceneInput, { kind: 'unstate' }>): number {
    if (input.link !== undefined) return 1
    const b = input.target ?? w
    const st = this.statesOf(b).find((x) => x.id === input.state)
    return b === w && st && typeof st.self_remove === 'number' ? st.self_remove : 1
  }

  /** 拿掉狀態現在做不到的原因。 */
  private unstateBlocks(w: ActorId, input: Extract<SceneInput, { kind: 'unstate' }>): string[] {
    if (input.link !== undefined) return this.unmountBlocks(w, input.link)
    const b = input.target ?? w
    if (b !== w && (this.solo || !this.inCircle(b))) return ['這一圈裡沒有這個人。']
    const st = this.statesOf(b).find((x) => x.id === input.state)
    const me = this.isPc(w) ? '你' : '對方'
    if (!st) return [`${b === w ? me : this.isPc(b) ? '你' : this.name(b)}身上沒有這個狀態。`]
    const out: string[] = []
    // 放狀態的人手上有鑰匙：自己放在自己身上的不受 self_remove: false 的限制
    if (b === w && st.self_remove === false && st.by !== w) out.push(`「${this.stateName(st)}」自己解不開：要別人幫忙拿掉。`)
    const cost = this.unstateCost(w, input)
    if (this.seat(w).ap < cost) out.push(`行動點不夠：這個行動要 ${cost} 點，${me}只剩 ${this.seat(w).ap} 點。`)
    return out
  }

  /** 解開一件掛著的東西（0kn-S4）現在做不到的原因：沒有這條、戴的人不在這一圈、行動點不夠、鎖著而且沒有鑰匙也沒有檢定可以試。 */
  private unmountBlocks(w: ActorId, link: number): string[] {
    const me = this.isPc(w) ? '你' : '對方'
    const l = this.s.links.find((x) => x.id === link && x.mount)
    if (!l) return ['沒有這個掛著的東西。']
    if (!this.inCircle(l.to)) return ['戴著它的人不在這一圈裡。']
    const out: string[] = []
    if (this.seat(w).ap < 1) out.push(`行動點不夠：這個行動要 1 點，${me}只剩 ${this.seat(w).ap} 點。`)
    const lock = lockOf(sceneDefOf(this.k, 'item', l.source)?.def.mount)
    if (lock.locked && lock.dc === undefined && l.by !== w && !holdsKey(this.state, w, lock.key)) {
      out.push(`「${l.name}」鎖著：要有鑰匙「${(lock.key ? this.k.content.get('item', lock.key)?.name as string | undefined : undefined) ?? lock.key ?? ''}」才解得開。`)
    }
    return out
  }

  /**
   * 解開一件掛著的東西：花 1 行動點；放它的人與拿著鑰匙的人（主角背包裡有 key）免檢定，其他鎖著的（lock_dc）要先過一次機械的檢定（沒過行動點照花、東西還掛著）。
   * 這一件掛的是戴的人（連接的 to）身上，自己或別人都能解。
   */
  private unmount(w: ActorId, link: number): void {
    const l = this.s.links.find((x) => x.id === link && x.mount)!
    const lock = lockOf(sceneDefOf(this.k, 'item', l.source)?.def.mount)
    this.spend(w, 1)
    const me = this.isPc(w) ? '你' : this.name(w)
    const who = l.to === w ? '自己' : this.isPc(l.to) ? '你' : this.name(l.to)
    const free = l.by === w || holdsKey(this.state, w, lock.key)
    let check: ReturnType<typeof makeCheck> | null = null
    if (lock.locked && !free && lock.dc !== undefined) {
      check = makeCheck({ natural: this.dice.int(1, 20), parts: checkParts(this.k.stats, this.state, w, { attr: 'tech', skill: 'mechanics', tags: ['scene', 'mech_lock'] }, this.gearParts(w)), dc: lock.dc, attr: 'tech', skill: 'mechanics' })
      if (check.degree !== 'success' && check.degree !== 'critical') {
        this.line(w, l.to === w ? `${me}試著打開「${l.name}」，沒打開。` : `${me}試著幫${who}打開「${l.name}」，沒打開。`, 'mount.fail', { item: l.source, target: l.to, dc: lock.dc, degree: check.degree })
        this.beats[this.beats.length - 1]!.roll = check
        return
      }
    }
    this.s.links = this.s.links.filter((x) => x.id !== l.id)
    this.noteBreaks([l])
    this.line(w, l.to === w ? `${me}把「${l.name}」解開了。` : `${me}幫${who}把「${l.name}」解開了。`, 'mount.remove', { item: l.source, target: l.to, ...(check ? { degree: check.degree } : {}), ...(lock.locked && free && l.by !== w ? { key: lock.key } : {}) })
    if (check) this.beats[this.beats.length - 1]!.roll = check
  }

  /**
   * 拿掉一個狀態：花行動點；有 lock_dc 而且拿的人不是放狀態的人，要先過一次機械的檢定（沒過行動點照花、狀態還在）。
   * 拿掉的是 hold_below 的狀態（放行）：他立刻高潮。
   */
  private unstate(w: ActorId, input: Extract<SceneInput, { kind: 'unstate' }>): void {
    if (input.link !== undefined) return this.unmount(w, input.link)
    const b = input.target ?? w
    const seat = this.seat(b)
    const st = (seat.states ?? []).find((x) => x.id === input.state)!
    const name = this.stateName(st)
    this.spend(w, this.unstateCost(w, input))
    const me = this.isPc(w) ? '你' : this.name(w)
    const who = b === w ? '自己' : this.isPc(b) ? '你' : this.name(b)
    let check: ReturnType<typeof makeCheck> | null = null
    if (st.lock_dc !== undefined && st.by !== w) {
      check = makeCheck({ natural: this.dice.int(1, 20), parts: checkParts(this.k.stats, this.state, w, { attr: 'tech', skill: 'mechanics', tags: ['scene', 'mech_lock'] }, this.gearParts(w)), dc: st.lock_dc, attr: 'tech', skill: 'mechanics' })
      if (check.degree !== 'success' && check.degree !== 'critical') {
        this.line(w, b === w ? `${me}試著打開「${name}」，沒打開。` : `${me}試著幫${who}打開「${name}」，沒打開。`, 'state.fail', { state: st.id, target: b, dc: st.lock_dc, degree: check.degree })
        this.beats[this.beats.length - 1]!.roll = check
        return
      }
    }
    seat.states = (seat.states ?? []).filter((x) => x.id !== st.id)
    if (seat.states.length === 0) delete seat.states
    this.line(w, b === w ? `${me}把「${name}」拿掉了。` : `${me}幫${who}拿掉了「${name}」。`, 'state.remove', { state: st.id, target: b, ...(check ? { degree: check.degree } : {}) })
    if (check) this.beats[this.beats.length - 1]!.roll = check
    // 放行：感載停在上限前，現在放開了，立刻高潮（照規則：疊餘韻、疊滿失神）
    if (st.hold_below !== undefined && !this.ended && this.inCircle(b)) this.climax(b, w)
  }

  /**
   * 成人道具用出去之後留下的東西（0ic；ITEMS 7.3 節資料範例的 adds_parts、part_sense、state）：
   * 用的人多出 adds_parts 的部位；part_sense 加在用出的對象身上（沒有用出的對象的道具加在自己身上）；state 留在對象身上（同一個 id 不重複，最多三個）。
   */
  private toyExtras(w: ActorId, t: ActorId, def: SceneDef, itemId: string): void {
    if (def.adds_parts) {
      // 掛載的道具（活尾、肌電尾巴）多出來的部位是戴的人（掛著的那一個）的；自己的部位（觸手、附加）才是用的人的（0ku-1）
      const owner = def.mount && t !== w && this.inCircle(t) && !def.adds_parts.some((part) => def.my_part.includes(part)) ? t : w
      const seat = this.seat(owner)
      for (const part of def.adds_parts) if (!this.partsOf(owner).includes(part)) seat.parts_extra = [...(seat.parts_extra ?? []), part]
    }
    if (def.part_sense) {
      const who = def.their_part.length > 0 || !isNoDie(def.on_use.their_load) ? t : w
      const seat = this.seat(who)
      const now = { ...(seat.part_sense ?? {}) }
      // { pick: n }（部位由對方選，0kn-S3）近似成這個人現在最敏感的部位
      const sense = resolvePick(def.part_sense, this.partsOf(who), (part) => this.partMod(who, part))
      for (const [part, n] of Object.entries(sense)) now[part] = (now[part] ?? 0) + n
      seat.part_sense = now
    }
    if (def.state && this.inCircle(t)) {
      const seat = this.seat(t)
      const states = [...(seat.states ?? [])]
      for (const st of def.state) {
        if (states.length >= STATES_MAX || states.some((x) => x.id === st.id)) continue
        states.push({ ...clone(st), ...(st.grants ? { grants: this.pickedGrants(st.grants, w, itemId) } : {}), by: w, source: itemId })
      }
      if (states.length > 0) seat.states = states
    }
  }

  /** 狀態的 grants 裡的 style:@pick 換成放的人那件道具的實例資料裡選的風格（style_pick：data.style 或 data.styles；沒有選的就拿掉）。 */
  private pickedGrants(grants: readonly string[], by: ActorId, itemId: string): string[] {
    if (!grants.includes('style:@pick')) return [...grants]
    const data = (by === this.state.pc ? this.state.inventory : []).find((x) => x.id === itemId && isRecord(x.data) && (typeof x.data.style === 'string' || Array.isArray(x.data.styles)))?.data
    const picked = isRecord(data) ? (Array.isArray(data.styles) ? data.styles : [data.style]).filter((x): x is string => typeof x === 'string' && x !== '') : []
    return [...new Set(grants.flatMap((g) => (g === 'style:@pick' ? picked.map((x) => `style:${x}`) : [g])))]
  }

  // ---- 道具連接的特殊規則（0kn-S5 J）：斷開那一下、有人在看時骰子升級、短路 ----

  /** 斷開的連接裡寫了 break_load 的道具連接：先記著，這一步做完（flushBreaks）再算戴的人多受的感載（結構先改完，再擲骰、可能高潮）。 */
  private breaks: LinkRec[] = []
  private noteBreaks(list: readonly LinkRec[]): void {
    for (const l of list) if (l.kind === 'item' && sceneDefOf(this.k, 'item', l.source)?.def.break_load) this.breaks.push(l)
  }
  /** 把記著的斷開算掉：連接斷開的那一下，戴的人（連接的 to，還在這一圈才算）多受 break_load 的感載。 */
  flushBreaks(): void {
    let guard = 0
    while (this.breaks.length > 0 && guard++ < 50) {
      const l = this.breaks.shift()!
      const die = sceneDefOf(this.k, 'item', l.source)?.def.break_load
      if (this.ended || !die || !this.inCircle(l.to)) continue
      const src = this.inCircle(l.by) ? l.by : l.to
      const n = this.applyLoad(l.to, rollDie(this.dice, die), src, l.theirs)
      this.line(src, `「${l.name}」斷開的那一下，${this.isPc(l.to) ? '你' : this.name(l.to)}又受了一下。`, 'link.break', { item: l.source, to: l.to, target_load: n })
    }
    this.breaks = []
  }

  /** 有人在看（或錄影開著）嗎：連接的骰升級（watched_up）與畫面都問這一個。 */
  private watchedOrRecorded(): boolean { return watchedNow(this.k, this.state, this.s) || recordingNow(this.s) || (!this.solo && this.activeIds().length >= 3) }
  /**
   * 一條連接現在每回合的骰（my、their）：道具寫了 watched_up、而且現在有人在看（或錄影開著）時各升幾級，否則照連接上存的。畫面與每回合結算都問這一個。
   * 單人的 audience 與三人以上的圈不算「有人在看」的升級條件以外的情形：這裡只看 watchedNow 與錄影。
   */
  linkDice(l: LinkRec): { my: Die; their: Die } {
    const my = parseDice(l.link.my_load) ?? NO_DIE
    const their = parseDice(l.link.their_load) ?? NO_DIE
    const up = l.kind === 'item' ? sceneDefOf(this.k, 'item', l.source)?.def.watched_up : undefined
    return up !== undefined && this.watchedOrRecorded() ? { my: bumpDie(my, up), their: bumpDie(their, up) } : { my, their }
  }

  /**
   * 短路（misfire）：用出時擲一顆 sides 面的骰，自然 1 就短路。first_only 的道具這一場只擲第一次。
   * 短路時：這一下的基本效果與連接都不算（行動點照花）、雙方各受 load、這道具掛著的連接拿掉、這一場不能再用；repair 是送修的錢（記進保養費）。
   * 回傳 true 表示短路了（呼叫的人不再做這一下）。
   */
  private misfires(w: ActorId, t: ActorId, id: string, name: string, def: SceneDef): boolean {
    const m = def.misfire
    if (!m) return false
    if (m.first_only && (this.s.tried ?? []).includes(id)) return false
    if (m.first_only) this.s.tried = [...(this.s.tried ?? []), id]
    const natural = this.dice.int(1, m.sides)
    if (natural !== 1) return false
    this.s.shorted = [...(this.s.shorted ?? []), id]
    const gone = this.s.links.filter((l) => l.kind === 'item' && l.source === id)
    this.s.links = this.s.links.filter((l) => !gone.includes(l))
    const a = m.load && t !== w ? this.applyLoad(t, rollDie(this.dice, m.load), w) : 0
    const b = m.load ? this.applyLoad(w, rollDie(this.dice, m.load), w) : 0
    if (m.repair !== undefined) this.upkeep += m.repair
    this.line(w, `「${name}」短路了，冒出一陣火花。這一場不能再用了。`, 'item.short', { id, to: t, target_load: a, my_load: b, natural, ...(m.repair !== undefined ? { repair: m.repair } : {}) })
    return true
  }

  // ---- 感載、契合、主動權 ----

  /**
   * 受到的感載 = 原始值 ×（0.75 ＋ 敏感度 ÷ 200）× 體位的倍率 ×（1 ＋ 0.1 × 造成的人的餘韻）× 同步檔位的倍率。滿了就是高潮。回傳實際加了多少。
   * 敏感度是人的有效值加被接的部位的修正（part；沒有人回答 scene.body 時修正是 0）。
   */
  /** 每回合的結算進行中（反應「感載要到上限」只看對方的行動，不看連接的自動效果） */
  private settling = false

  hurt(target: ActorId, raw: number, src: ActorId, part?: string): number {
    if (this.ended || raw <= 0) return 0
    // 受到的感載倍率（M7-night-skills：媚香的 +25%、姿態的 ×0.75）
    let n = Math.round(raw * (this.rules.load_base + this.sensAt(target, part) / this.rules.load_div) * this.mult(target) * this.boost(src) * this.gearMult(target) * this.loadMultOf(target))
    // 狀態 hold_below（0kn-S2）：感載最多到上限前 N 點，再多的擠不上去，也不會高潮（放行才會）
    const cap = this.holdCap(target)
    if (cap !== Infinity) n = Math.max(0, Math.min(n, cap - this.load[target]!))
    // 反應「讓我喘一下」：對方的一個行動會把自己的感載推到上限時，這一下減半（連接不斷）
    if (src !== target && !this.settling && this.load[target]! + n >= this.loadMax[target]!) {
      const r = this.react('load_cap', [target], src)
      if (r?.fx.halve) n = Math.round(n / 2)
    }
    this.load[target] = this.load[target]! + n
    this.seat(target).received += n
    while (!this.ended && this.load[target]! >= this.loadMax[target]!) this.climax(target, src)
    return n
  }

  /** 正的是受到，負的是減輕（藥、貼片）。 */
  applyLoad(target: ActorId, amount: number, src: ActorId, part?: string): number {
    if (amount >= 0) return this.hurt(target, amount, src, part)
    this.load[target] = Math.max(0, this.load[target]! + amount)
    return amount
  }

  /**
   * 契合 +n（主角對 x 那一份；x 沒給就是這一步在算的那一對）。沒有那一對（NPC 對 NPC）不算，回傳 0。
   * 單人：任何寫「契合」的地方都讀成節奏（LEWD_SYSTEM 3.5 節第九點）。
   */
  addFit(n: number, src: ActorId, x?: ActorId): number {
    if (this.ended) return 0
    if (this.solo) return this.addPace(n)
    const pr = this.pairAt(x)
    if (!pr) return 0
    const v = n > 0 ? Math.round(n * this.boost(src)) : n
    pr.rec.fit = clamp(pr.rec.fit + v, 0, 100)
    return v
  }

  /** 節奏 +n（單人；正的照餘韻加成，0～100）；拿素材的目的看節奏到過哪裡（goal_progress 記最高的那一次）。回傳實際的變化。 */
  addPace(n: number): number {
    const v = n > 0 ? Math.round(n * this.boost(this.s.pc)) : n
    this.setPace((this.s.pace ?? 0) + v)
    return v
  }

  private setPace(to: number): void {
    this.s.pace = clamp(to, 0, 100)
    if (this.s.goal_progress !== null) this.s.goal_progress = Math.max(this.s.goal_progress, this.s.pace)
  }

  /** 節奏掉了（單人；側躺掉一半）。回傳掉了多少。 */
  dropPace(n: number): number {
    const lose = this.pose?.drop_half ? Math.round(n / 2) : n
    const before = this.s.pace ?? 0
    this.setPace(before - lose)
    return before - (this.s.pace ?? 0)
  }

  /** n 是 w 這一邊的變化：主導 +10 就是 w 更有主動權（主角的主動權往上、對方的往下）。w 要是這一對裡的人（主角或 x）。 */
  addInit(n: number, w: ActorId, x?: ActorId): void {
    if (this.ended) return
    const pr = this.pairAt(x)
    if (!pr || (!this.isPc(w) && w !== pr.id)) return
    const before = pr.rec.init
    pr.rec.init = clamp(pr.rec.init + (this.isPc(w) ? n : -n), 0, 100)
    if ((before >= 50) !== (pr.rec.init >= 50)) this.swaps.push({ with: pr.id, to: pr.rec.init >= 50 ? this.s.pc : pr.id })
  }

  /** 過載就是高潮：感載歸零，疊一層餘韻，不失去回合；自己高潮主動權 −15，讓對方高潮的人 +10。餘韻疊滿之後又高潮就失神。 */
  climax(target: ActorId, src: ActorId): void {
    const seat = this.seat(target)
    this.load[target] = 0
    // 全檔過載時沉溺加（資料的 sink_on_overload；結算時一次加，每場最多 sink_cap）
    const sink = this.gearRule(target).sinkOnOverload
    if (sink) seat.sink_gain += sink
    // 共鳴 no_glow：每場一次，這一次高潮不疊餘韻（也不會因為疊滿而失神）
    const spared = this.onceReady(target, 'no_glow')
    if (spared) this.markOnce(target, 'no_glow')
    if (!spared && this.glow[target]! >= this.glowMax[target]!) {
      this.line(target, this.isPc(target) ? '你失神了。' : `${this.name(target)}失神了。`, 'out')
      if (this.isPc(target)) this.ended = 'pc_out'
      else this.exit(target)
      return
    }
    if (!spared) this.glow[target] = this.glow[target]! + 1
    seat.climax += 1
    // 單人：自己高潮，節奏斷拍
    if (this.solo && this.isPc(target)) this.dropPace(this.rules.solo.climax_drop)
    this.addInit(this.rulesFor(target).climax_init_self, target)
    if (src !== target) this.addInit(this.rulesFor(src).climax_init_cause, src)
    if (!this.isPc(target) && this.s.goal === 'please' && this.s.goal_progress !== null) this.s.goal_progress = Math.min(100, this.s.goal_progress + this.rules.goal_please_per_climax)
    // 拿素材：雙人場景只算對方高潮（使用者 2026-12-17），和取悅一樣
    if (!this.solo && !this.isPc(target) && this.s.goal === 'footage' && this.s.goal_progress !== null) this.s.goal_progress = Math.min(100, this.s.goal_progress + this.rules.goal_footage_per_climax)
    this.line(target, `${this.name(target)}達到了頂點（餘韻 ${this.glow[target]}／${this.glowMax[target]}${spared ? '；這一次沒有疊' : ''}）。`, 'climax', { glow: this.glow[target], ...(spared ? { spared: true } : {}), ...(src !== target ? { by: src } : {}) })
    // 掛載（0kn-S4）：預設高潮不拿掉，寫了 drop_on_climax 的掉下來
    for (const l of this.s.links.filter((x) => x.mount && x.to === target && sceneDefOf(this.k, 'item', x.source)?.def.mount?.drop_on_climax === true)) {
      this.s.links = this.s.links.filter((x) => x.id !== l.id)
      this.noteBreaks([l])
      this.line(target, `「${l.name}」在高潮的時候掉了下來。`, 'mount.drop', { item: l.source, target })
    }
    // 被動的觸發「高潮時」（要看好喔、我不會認輸的）
    this.fire(target, 'climax', src !== target ? src : null)
  }

  // ---- 部位與連接 ----

  occupiers(who: ActorId, part: string): LinkRec[] {
    // 掛載不佔放的人的部位（0kn-S4）：它只佔戴的人（to）的那一個部位
    return this.s.links.filter((l) => (l.by === who && l.mine === part && !l.mount) || (l.to === who && l.theirs === part))
  }

  /**
   * 建立這一條連接會中斷哪幾條：兩端被佔著的那幾條（一個部位同時只能有一條）。
   * double（觸手）：自己的那個部位有別的連接也不中斷，同一個部位最多兩條——已經兩條時換掉最早的一條；對方的那個部位照舊。
   */
  breakingLinks(w: ActorId, t: ActorId, pair: Pair, double: boolean, mount = false): LinkRec[] {
    const mineOcc = mount ? [] : this.occupiers(w, pair.mine)
    const mineBreak = double ? (mineOcc.length >= 2 ? [...mineOcc].sort((a, b) => a.id - b.id).slice(0, mineOcc.length - 1) : []) : mineOcc
    const out = new Map<number, LinkRec>()
    for (const l of [...mineBreak, ...this.occupiers(t, pair.theirs)]) out.set(l.id, l)
    return [...out.values()]
  }

  /** 體位碰不碰得到（兩個方向都算）。道具自己算一個部位：它碰得到的是「這個位置碰得到的任何部位」。 */
  reaches(w: ActorId, mine: string, theirs: string, asPart?: string, t: ActorId = this.opp(w)): boolean {
    if (this.solo) return !!this.pose && poseReaches(this.pose, mine, theirs, asPart)
    const a = this.s.roles[w]
    const b = this.s.roles[t]
    if (a === undefined || b === undefined) return false
    const links = this.pos.links
    // 「都可以」（any_part）：自己的任何部位都可以當成連接表需要的部位，和道具自己算一個部位一樣只看自己的位置
    const any = this.s.seats.find((x) => x.id === w)?.any_part === true
    if ((asPart !== undefined && mine === asPart) || any) return links.some((l) => (l.from[0] === a && sameEnd(l.to, b, theirs)) || (l.to[0] === a && sameEnd(l.from, b, theirs)))
    return links.some((l) => (sameEnd(l.from, a, mine) && sameEnd(l.to, b, theirs)) || (sameEnd(l.to, a, mine) && sameEnd(l.from, b, theirs)))
  }

  /** 這個位置上有沒有可以接的部位：畫面把部位分成「碰得到」與「碰不到」用。 */
  partReachable(w: ActorId, part: string): boolean {
    if (this.solo) return !!this.pose && poseHasPart(this.pose, part)
    const a = this.s.roles[w]
    return this.pos.links.some((l) => sameEnd(l.from, a ?? '', part) || sameEnd(l.to, a ?? '', part))
  }

  private tagged(w: ActorId, part: string, tag: string | null): boolean {
    return !!tag && (!!knowOf(this.actor(w)).part_tags[part]?.includes(tag) || !!this.body[w]?.tags[part]?.includes(tag))
  }

  /**
   * 用哪個部位接對方的哪個部位（LEWD_SYSTEM 3.5 節第四點、第八點）。玩家給了就照給的（要合規）；沒給：完整版擋下要玩家選，精簡版由程式挑——
   * 技能寫的部位裡空著的優先；有對應標籤的部位優先；都佔著就換掉最早建立的那一條。NPC 的一步永遠由程式挑。t 是對誰（沒給是一對一的對方）。
   */
  pairFor(w: ActorId, c: PairCand, given: PartPick | undefined, forceAuto = false, t: ActorId = this.opp(w)): PairResult {
    const myPick = given ? given.my_part : undefined
    const theirPick = given ? given.their_part : undefined
    const need = this.s.mode === 'full' && this.isPc(w) && !forceAuto
    const reasons: string[] = []
    // 單人：兩端都是自己的部位
    const them = this.solo ? '自己' : '對方'
    if (need && (myPick === undefined || theirPick === undefined)) {
      if (myPick === undefined) reasons.push('要選用你的哪個部位。')
      if (theirPick === undefined) reasons.push(`要選接${them}的哪個部位。`)
      return { reasons }
    }
    // 狀態擋住的部位（眼罩外的貞操具、拘束衣……；0ic）自己不能用來建立連接；別人照樣可以接上來
    const blocked = this.blockedParts(w)
    const mineOk = c.mine.filter((x) => !blocked.has(x) && ((c.asPart !== undefined && x === c.asPart) || (c.adds?.includes(x) ?? false) || this.partsOf(w).includes(x)))
    // 狀態 no_receive（0kn-S2）：對方那個部位被鎖著，別人也接不上來
    const sealed = this.unreceivable(t)
    const theirsOk = c.theirs.filter((x) => this.partsOf(t).includes(x) && !sealed.has(x))
    if (myPick !== undefined && !c.mine.includes(myPick)) reasons.push(`這一個用不了你的「${partName(myPick)}」：只能用${c.mine.map(partName).join('、')}。`)
    if (theirPick !== undefined && !c.theirs.includes(theirPick)) reasons.push(`這一個接不到${them}的「${partName(theirPick)}」：只能接${c.theirs.map(partName).join('、')}。`)
    if (reasons.length > 0) return { reasons }
    if (myPick !== undefined && blocked.has(myPick)) return { reasons: [`你的「${partName(myPick)}」被「${this.blockerName(w, myPick)}」擋住，不能建立連接。`] }
    if (myPick !== undefined && !mineOk.includes(myPick)) return { reasons: [`你沒有「${partName(myPick)}」這個部位。`] }
    if (theirPick !== undefined && sealed.has(theirPick)) return { reasons: [`${this.solo ? '你' : this.isPc(t) ? '你' : this.name(t)}的「${partName(theirPick)}」被鎖住了，接不上去。`] }
    if (theirPick !== undefined && !theirsOk.includes(theirPick)) return { reasons: [this.solo ? `你沒有「${partName(theirPick)}」這個部位。` : `${this.name(t)}沒有「${partName(theirPick)}」這個部位。`] }
    if (theirPick === undefined && theirsOk.length === 0) {
      const locked = c.theirs.filter((x) => sealed.has(x) && this.partsOf(t).includes(x))
      if (locked.length > 0) return { reasons: [`${this.solo ? '你' : this.isPc(t) ? '你' : this.name(t)}的${locked.map(partName).join('、')}被鎖住了，接不上去。`] }
    }
    const mines = myPick !== undefined ? [myPick] : mineOk
    const theirs = theirPick !== undefined ? [theirPick] : theirsOk
    const cands: Pair[] = []
    for (const m of mines) for (const th of theirs) if (this.reaches(w, m, th, c.asPart, t)) cands.push({ mine: m, theirs: th })
    if (cands.length === 0) {
      if (mines.length === 0 || theirs.length === 0) return { reasons: [this.solo ? '你沒有這一項要用的部位。' : '你或對方沒有這一項要用的部位。'] }
      const m = mines[0]!
      const th = theirs[0]!
      return { reasons: [this.solo ? (myPick !== undefined && theirPick !== undefined ? `${this.positionName()}碰不到：你的${partName(m)}接不到自己的${partName(th)}，換一個姿勢。` : `${this.positionName()}碰不到這一項要用的部位：換一個姿勢。`) : myPick !== undefined && theirPick !== undefined ? `${this.pos.name}碰不到：你的${partName(m)}接不到對方的${partName(th)}，換一個體位。` : `${this.pos.name}碰不到這一項要用的部位：換一個體位。`] }
    }
    if (myPick !== undefined && theirPick !== undefined) return cands[0]!
    return this.autoPick(w, t, cands, c.tag, c.double === true, c.mount === true)
  }

  private autoPick(w: ActorId, t: ActorId, cands: Pair[], tag: string | null, double: boolean, mount = false): Pair {
    const occ = (c: Pair): LinkRec[] => this.breakingLinks(w, t, c, double, mount)
    const score = (c: Pair): number => (this.tagged(w, c.mine, tag) ? 1 : 0) + (this.tagged(t, c.theirs, tag) ? 1 : 0)
    const free = cands.filter((c) => occ(c).length === 0)
    if (free.length > 0) return free.reduce((best, c) => (score(c) > score(best) ? c : best))
    const earliest = (c: Pair): number => Math.min(...occ(c).map((l) => l.id))
    return cands.reduce((best, c) => (earliest(c) < earliest(best) || (earliest(c) === earliest(best) && occ(c).length < occ(best).length) ? c : best))
  }

  /**
   * 用出去之後建立連接；掛載的道具（scene.mount）照掛載建：同一件道具已經掛在這個人身上就換成這一條，這個人記成「這一場接過掛載的人」（結束時寫回他身上）。
   * 掛載不佔放的人的部位、也不算碰到彼此，放的那一下算碰到（PairRec.hand）。
   */
  private install(w: ActorId, t: ActorId, kind: 'skill' | 'item', id: string, name: string, pair: Pair, spec: LinkRec['link'], def: SceneDef, pre = false): LinkRec {
    if (!def.mount) return this.addLink(w, t, kind, id, name, pair, spec, def.double)
    this.noteBreaks(this.s.links.filter((l) => l.mount && l.source === id && l.to === t))
    this.s.links = this.s.links.filter((l) => !(l.mount && l.source === id && l.to === t))
    this.markMounted(t)
    if (t !== w && !pre) { const x = this.pairIdOf(w, t); if (x !== null) this.s.pairs[x] = { ...this.s.pairs[x]!, hand: true } }
    return this.addLink(w, t, kind, id, name, pair, spec, false, false, true)
  }

  /** 記下這個人這一場接過掛載（SceneRaw.mounted）：之後他身上掛著的東西看場景裡的連接，結束時寫回。 */
  markMounted(id: ActorId): void {
    if (!(this.s.mounted ?? []).includes(id)) this.s.mounted = [...(this.s.mounted ?? []), id]
  }

  /**
   * 預裝（0kn-S4）：開場（或換圈、被叫過來）坐進這一圈的人，身上帶出場的掛載自動接回——算用出一次、0 行動點（道具的基本效果照算、不記次數、不耗用、不收保養）。
   * 放的人還在這一圈就算他放的，不在（或就是戴的人自己）就算戴的人。道具資料沒了、不是掛載了、戴的人少了那個部位的，原樣留著（結束時寫回，不弄丟）。
   */
  attachCarried(ids: readonly ActorId[]): void {
    for (const id of ids) {
      if ((this.s.mounted ?? []).includes(id) || !this.state.actors[id]) continue
      const recs = carriedMounts(this.state.actors[id])
      if (recs.length === 0) continue // 身上沒帶東西的人：場景狀態一個字不多
      this.markMounted(id)
      for (const rec of recs) {
        const info = sceneDefOf(this.k, 'item', rec.item)
        if (!info || !info.def.mount || !this.partsOf(id).includes(rec.theirs) || this.ended) {
          this.s.mount_keep = [...(this.s.mount_keep ?? []), { who: id, ...rec }]
          continue
        }
        const by = rec.by !== id && this.inCircle(rec.by) ? rec.by : id
        this.use(by, id, 'item', rec.item, undefined, { mine: rec.mine, theirs: rec.theirs })
      }
    }
  }

  /** 建立一條連接：兩端被佔著的那幾條中斷（一個部位同時只能有一條；double 的例外見 breakingLinks）。 */
  addLink(w: ActorId, t: ActorId, kind: LinkRec['kind'], source: string, name: string, pair: Pair, link: LinkRec['link'], double = false, rebuilt = false, mount = false): LinkRec {
    const cut = this.breakingLinks(w, t, pair, double, mount)
    const broken = new Set(cut.map((l) => l.id))
    this.s.links = this.s.links.filter((l) => !broken.has(l.id))
    this.noteBreaks(cut)
    this.s.link_seq += 1
    const rec: LinkRec = { id: this.s.link_seq, by: w, to: t, kind, source, name, mine: pair.mine, theirs: pair.theirs, link: clone(link), round: this.s.round, ...(double ? { double: true as const } : {}), ...(mount ? { mount: true as const } : {}) }
    // 共鳴 first_link_fit：這個人這一場建立的第一條有持續效果的連接（技能或道具；說話的連接沒有持續值），持續的契合多 n（精簡版切換體位重接時不再加）
    const bonus = kind === 'talk' || this.solo ? 0 : this.res[w]?.first_link_fit ?? 0
    const seat = this.s.seats.find((x) => x.id === w)
    if (bonus > 0 && seat && !seat.first_link) {
      seat.first_link = true
      rec.link.fit += bonus
    }
    // 共鳴 link_bonus：依連接用的部位加持續的契合（口、多出來的部位）；說話的連接沒有持續值；精簡版切換體位重接時 link 已經帶著加過的（rebuilt）不再加
    if (kind !== 'talk' && !rebuilt) {
      for (const b of this.res[w]?.link_bonus ?? []) if ((b.extra ? !(BASE_PARTS as readonly string[]).includes(rec.mine) : rec.mine === b.part) && this.holds(b.when, w, t)) rec.link.fit += b.fit
      // 部位的加成（M7-night-skills：只看這裡、開震動、聽診）：每回合對方多的骰與契合
      for (const b of this.partBonuses(w, t, rec.mine, rec.theirs)) {
        rec.link.fit += b.fit
        if (b.their_load.length > 0) rec.bonus = [...(rec.bonus ?? []), ...b.their_load]
      }
    }
    // 說話的連接（整夜開麥 talk_link）：每回合給對方的骰與契合
    if (kind === 'talk' && !rebuilt && this.res[w]?.talk_link) {
      const tl = this.res[w]!.talk_link!
      rec.link.fit += tl.fit
      if (tl.their_load.length > 0) rec.bonus = [...(rec.bonus ?? []), ...tl.their_load]
    }
    this.s.links.push(rec)
    return rec
  }

  /** 精簡版：切換體位之後，照新的體位把剛才那幾條能接的接回去（不花行動點、沒有用出去的那一下）。 */
  relink(old: LinkRec[]): void {
    for (const l of old) {
      const w = l.by
      const t = l.to
      let cand: PairCand | null = null
      if (l.kind === 'talk') cand = { mine: [...TALK_PARTS], theirs: this.partsOf(t), tag: null }
      else {
        const info = sceneDefOf(this.k, l.kind === 'skill' ? 'skill' : 'item', l.source)
        // 一次兩條連接的第二條（M7-small-1 IN3、M7-small-2 SM2）：第一條已經先接回去，照它現在的部位用 secondPair 挑（兩端都和第一條不同，不會擠掉第一條；
        // same_part 用同一個自己的部位）；挑不到就不接。第一條沒接回去：第二條照第二條的部位自己挑（same_part 用原本的部位）
        const sec = l.second ? info?.def.second : undefined
        if (info && sec) {
          const first = this.s.links.filter((x) => x.by === w && x.to === t && x.kind === l.kind && x.source === l.source && !x.second).at(-1)
          if (first) {
            const r = this.secondPair(w, t, info.def, info.tag, first)
            if (r) {
              const rec = this.addLink(w, t, l.kind, l.source, l.name, r, l.link, sec.same_part === true, true)
              if (l.bonus) rec.bonus = [...l.bonus]
              rec.second = true
            }
            continue
          }
          cand = { mine: sec.same_part ? [l.mine] : [...sec.my_part], theirs: sec.their_part.length > 0 ? [...sec.their_part] : this.partsOf(t), tag: info.tag, ...(sec.same_part ? { double: true } : {}) }
        } else if (info) cand = this.candFor(info.def, info.tag, t)
      }
      if (!cand) continue
      const r = this.pairFor(w, cand, undefined, true, t)
      if (!('reasons' in r)) {
        const rec = this.addLink(w, t, l.kind, l.source, l.name, r, l.link, cand.double === true, true)
        if (l.bonus) rec.bonus = [...l.bonus]
        if (l.second) rec.second = true
      }
    }
  }

  // ---- 行動前的檢查：現在能不能做與原因（一條一個條件） ----

  /** 一條條件現在判斷得了嗎：種類有人註冊（all／any／not 看裡面）。 */
  private judgeable(c: Condition, kinds: Set<string>): boolean {
    if (c.kind === 'all' || c.kind === 'any') return Array.isArray(c.of) && (c.of as Condition[]).every((x) => x && typeof x.kind === 'string' && this.judgeable(x, kinds))
    if (c.kind === 'not') return !!c.of && typeof (c.of as Condition).kind === 'string' && this.judgeable(c.of as Condition, kinds)
    return kinds.has(c.kind)
  }

  /** 條件不成立時給玩家看的一句：條件自己寫的 text、有物品就寫物品名、否則寫種類。 */
  private needText(c: Condition): string {
    if (typeof c.text === 'string' && c.text.trim()) return c.text
    if (c.kind === 'has_item' && typeof c.id === 'string') return `要帶著「${(this.k.content.get('item', c.id)?.name as string | undefined) ?? c.id}」才用得出來。`
    return `還沒有滿足需要的條件（${c.kind}）。`
  }

  /**
   * 技能或道具的 needs（看的人是用的那個人）：不成立的每條一句；沒有人註冊的種類當作不成立（P31）。
   * 條件 { kind: 'target', of: 條件 }（M4-night-resonance）：「對方……」的需要，內層的條件看這個行動的對象 t 而不是用的人（對方有義體、有獸化……）；單人沒有對象，一律不成立。
   * 內層是 partnered（有固定的伴）時，「最喜歡的人不是你」的那個「你」是用的人。
   */
  needBlocks(w: ActorId, def: SceneDef, t?: ActorId): string[] {
    if (def.needs.length === 0) return []
    const kinds = new Set(this.k.conditions.kinds())
    const out: string[] = []
    for (const c of def.needs) {
      const who = c.kind === 'target' ? t : w
      const cond = c.kind === 'target' && isRecord(c.of) && typeof (c.of as Condition).kind === 'string' ? (c.of as Condition) : c
      if (c.kind === 'target' && (this.solo || who === undefined || who === w || cond === c)) {
        out.push(this.solo ? '這個要有對象。' : '這個條件現在還判斷不了。')
        continue
      }
      if (!this.judgeable(cond, kinds)) {
        out.push('這個條件現在還判斷不了。')
        continue
      }
      let ok = false
      try {
        const asked = c.kind === 'target' && cond.kind === 'partnered' && cond.not === undefined ? { ...cond, not: w } : cond
        // 場景的條件 scene_*（M7-night-skills）看這一份工作副本，「對方」是這一次的對象；「算是穿著那個風格」蓋上 style、skin_style
        ok = this.testCond(asked, who!, who === w ? t : w)
      } catch {
        out.push('這個條件現在還判斷不了。')
        continue
      }
      if (!ok) out.push(c.kind === 'target' && !(typeof c.text === 'string' && c.text.trim()) && !(typeof cond.text === 'string' && cond.text.trim()) ? `對方還沒有滿足需要的條件（${cond.kind}）。` : this.needText(c.kind === 'target' ? { ...cond, ...(typeof c.text === 'string' ? { text: c.text } : {}) } : c))
    }
    return out
  }

  /** 對象要選誰的時候的預設：技能與道具先挑部位接得上的人，再挑契合最低的那一個（沒有契合可比的人當 50）；沒有別人是自己。 */
  autoTarget(w: ActorId, input: SceneInput): ActorId {
    const others = this.activeOthers(w)
    if (others.length <= 1) return others[0] ?? this.opp(w)
    let pool = others
    if (input.kind === 'skill' || input.kind === 'item') {
      const info = sceneDefOf(this.k, input.kind, input.id)
      const cand = info ? candOf(info.def, info.tag) : null
      if (cand) {
        const ok = others.filter((x) => !('reasons' in this.pairFor(w, cand, input.pick, true, x)))
        if (ok.length > 0) pool = ok
      }
    }
    const fitOf = (x: ActorId): number => (this.isPc(w) ? this.s.pairs[x]?.fit : this.isPc(x) ? this.s.pairs[w]?.fit : undefined) ?? 50
    return pool.reduce((best, x) => (fitOf(x) < fitOf(best) ? x : best))
  }

  /** 這個行動作用在誰身上：給了 target 就是他；沒給，這一圈只有一個別人就是他；好幾個人時完整版的玩家要自己選（probe 只問能不能時用預設）。 */
  private targetOf(w: ActorId, input: SceneInput, probe: boolean): { id: ActorId } | { reasons: string[] } {
    const given = 'target' in input ? input.target : undefined
    if (given !== undefined) return { id: given }
    const others = this.activeOthers(w)
    if (others.length > 1 && this.s.mode === 'full' && this.isPc(w) && !probe) return { reasons: ['要選對象：這一圈有好幾個人。'] }
    return { id: this.autoTarget(w, input) }
  }

  /** 要作用的對象（blocks 看過之後）。 */
  private target(w: ActorId, input: SceneInput): ActorId {
    const given = 'target' in input ? input.target : undefined
    return given ?? this.autoTarget(w, input)
  }

  /**
   * 換進去這個人數的圈（換圈、叫人、人數變了）時挑的體位：全圈都會的優先，其次主角會的，再其次這個人數的任何一個（defaultPosition）；
   * 沒有人主動選，所以不看誰會不會；這個人數一個體位都沒有（資料沒寫、被內容篩選關掉）才是 null。
   */
  positionFor(ids: readonly ActorId[]): PositionEntry | null {
    return defaultPosition(this.k, this.state, ids, this.s.pc)
  }

  /** 還能去的別的圈：有人、加上主角不超過四個人。 */
  joinable(): CircleRec[] {
    return this.s.mode === 'full' ? this.s.circles.filter((c) => c.people.length >= 1 && c.people.length <= 3) : []
  }

  /** 換圈的原因：一條一句；空的就是換得了。 */
  circleBlocks(circle: string): string[] {
    if (this.s.mode !== 'full') return ['精簡版不分圈：要換圈請在設定裡切到完整版。']
    const c = this.s.circles.find((x) => x.id === circle)
    if (!c) return ['沒有這一圈。']
    if (c.people.length === 0) return ['那一圈沒有人了。']
    if (c.people.length + 1 > 4) return [`那一圈已經有 ${c.people.length} 個人，加上你超過四個人。`]
    if (!this.positionFor([this.s.pc, ...c.people])) return [`資料裡沒有 ${c.people.length + 1} 人體位（或都被你的內容篩選關掉了）：換不了圈。`]
    return []
  }

  /** 叫人過來的原因：一條一句；空的就是叫得了（成不成功另外擲）。 */
  /** 主角背包裡讓叫人免檢定的道具（scene.call_free）：它的 needs 對被叫的人成立的第一件；沒有是 undefined。 */
  freeCallItem(who: ActorId): { id: string; name: string } | undefined {
    for (const e of this.state.inventory) {
      if (e.qty <= 0) continue
      const info = sceneDefOf(this.k, 'item', e.id)
      if (info?.def.call_free && this.needBlocks(this.s.pc, info.def, who).length === 0) return { id: e.id, name: info.name }
    }
    return undefined
  }

  callBlocks(who: ActorId): string[] {
    if (this.s.mode !== 'full') return ['精簡版不分圈：叫不了別圈的人，請在設定裡切到完整版。']
    const c = this.s.circles.find((x) => x.people.includes(who))
    if (!c) return ['別的圈裡沒有這個人。']
    const active = this.activeIds()
    if (active.length + 1 > 4) return ['這一圈已經滿了（一圈最多四個人）。']
    if (!this.positionFor([...active, who])) return [`資料裡沒有 ${active.length + 1} 人體位（或都被你的內容篩選關掉了）：叫不過來。`]
    return []
  }

  /** probe 是只問「能不能」：完整版沒給部位不算缺（畫面另外用 picks 讓玩家選）。 */
  blocks(w: ActorId, input: SceneInput, probe = false): string[] {
    const s = this.s
    const out: string[] = []
    const me = this.isPc(w) ? '你' : '對方'
    if (s.turn !== w) return [`還沒輪到${me}。`]
    if (input.kind === 'stop' || input.kind === 'end_turn') return this.isPc(w) ? [] : ['對方沒有這個行動。']
    // 反應的開關（GNS-3）：不花行動點、不用對象；只有主角有，要是學會了的反應技能
    if (input.kind === 'react_switch') {
      const info = sceneDefOf(this.k, 'skill', input.id, this.actor(w))
      if (!this.isPc(w) || this.solo) return ['現在沒有反應的開關可以用。']
      if (!info || info.def.use !== 'reaction') return ['這不是反應的技能。']
      return knownSkills(this.k, this.state, w).includes(input.id) ? [] : [`你還沒有學會「${info.name}」。`]
    }
    // 拿掉狀態（0kn-S2）：自己的或別人身上的，不用對象的部位
    if (input.kind === 'unstate') return this.unstateBlocks(w, input)
    // 單人沒有對象：沒有主導、迎合、挑逗，也沒有圈；加快與放慢只有單人才有
    if (this.solo) {
      if (input.kind === 'dominate' || input.kind === 'yield') return ['單人沒有主導與迎合：用加快與放慢。']
      if (input.kind === 'tease') return ['單人沒有對象可以挑逗。']
      if (input.kind === 'move_circle' || input.kind === 'call') return ['單人沒有別的圈。']
    } else if (input.kind === 'faster' || input.kind === 'slower') return ['只有單人的場景才有加快與放慢。']
    if (input.kind === 'move_circle' || input.kind === 'call') {
      if (!this.isPc(w)) return ['只有你能換圈與叫人。']
      const cost = costOf(this, input, w)
      if (this.seat(w).ap < cost) out.push(`行動點不夠：這個行動要 ${cost} 點，${me}只剩 ${this.seat(w).ap} 點。`)
      out.push(...(input.kind === 'move_circle' ? this.circleBlocks(input.circle) : this.callBlocks(input.who)))
      return out
    }
    // 立正（only_yield）：對方的命令還在，這一個行動只能迎合；姿態開著不能做的行動（聽你擺佈：不主導、不挑逗）
    if (this.fxOf(w, 'only_yield').length > 0 && input.kind !== 'yield' && input.kind !== 'gear') return [this.isPc(w) ? '命令還在：你這一個行動只能迎合。' : '命令還在：對方這一個行動只能迎合。']
    for (const st of this.stancesOf(w)) if (st.def.no.includes(input.kind)) out.push(`開著「${st.name}」：不能${ACTION_NAME[input.kind as ActionId] ?? input.kind}。`)
    // 遙控（0kn-S4）：寫了 remote 的道具可以用在別的圈的人身上，不必同圈
    if (input.kind === 'item' && input.target !== undefined && this.remoteOk(input.id, input.target)) return this.remoteBlocks(w, input.id, input.target)
    // 夜課技能的用法（M7-night-skills）：非連接的照用法決定要不要對象
    const nightInfo = input.kind === 'skill' || input.kind === 'item' ? sceneDefOf(this.k, input.kind, input.id, this.actor(w)) : null
    const ud = nightInfo?.def.ud
    const given = this.solo ? undefined : 'target' in input ? input.target : undefined
    const selfOk = given === w && (ud?.self_ok === true || ud?.use === 'stance')
    if (given !== undefined && !selfOk && (given === w || !this.inCircle(given))) return ['這一圈裡沒有這個人。']
    const cost = costOf(this, input, w)
    if (this.seat(w).ap < cost) out.push(`行動點不夠：這個行動要 ${cost} 點，${me}只剩 ${this.seat(w).ap} 點。`)
    // 狀態「不能說話」（no_talk；0kn-S2）：說話與說話的技能都不行
    if (input.kind === 'talk' || ud?.use === 'talk') {
      const gag = this.stateWith(w, 'no_talk')
      if (gag) out.push(`${this.isPc(w) ? '你' : this.name(w)}被「${this.stateName(gag)}」封住了，說不出話。`)
    }
    // 作用在單一對象的行動（技能、道具、說話）：沒給對象時一對一是對方，好幾個人時照 targetOf；不用對象的主動與姿態、自己用的道具不問
    const noTarget = !!ud && ((ud.use === 'active' && ud.to !== 'target') || (ud.use === 'stance' && given === undefined) || selfOk)
    const single = ((input.kind === 'skill' || input.kind === 'item') && !noTarget) || input.kind === 'talk' || (input.kind === 'once' && !this.solo)
    let t = w
    if (single && !this.solo) {
      const r = this.targetOf(w, input, probe)
      if ('reasons' in r) return [...out, ...r.reasons]
      t = r.id
      if (t === w) return ['這一圈裡沒有這個人。']
    }
    switch (input.kind) {
      case 'dress': {
        if (this.onceOf(w, 'free_dress') === null) out.push('這一場沒有脫換衣服的功夫。')
        break
      }
      case 'once': {
        const e = this.onceOf(w, input.id)
        if (this.solo || !this.isPc(w)) out.push('只有你和對象之間才用得出這個功夫。')
        else if (e === null) out.push('你還沒有這個夜課的功夫。')
        else if (this.usedOnce(w, input.id)) out.push('這一場已經用過了。')
        else {
          const x = this.pairIdOf(w, t)
          if (x === null) out.push('這一圈裡你和他沒有契合可以動。')
          else if (input.id === 'set_init') {
            if (input.value === undefined || !e.values.includes(input.value)) out.push(`要把主動權設成 ${e.values.join(' 或 ')}（value）。`)
          } else if (this.s.pairs[x]!.fit >= e.value) out.push(`你們的契合已經到 ${e.value} 了，不用拉。`)
        }
        break
      }
      case 'dominate': case 'yield': {
        // 要先接觸（SC-contact）：說話的連接不算
        const touching = this.contactWith(w)
        if (touching.length === 0) out.push('還沒有碰到彼此：先用撫摸、親吻這類動作或連接的技能、道具碰到對方。說話不算。')
        else if (given !== undefined && !touching.includes(given)) out.push(`和${this.name(given)}還沒有碰到彼此。`)
        break
      }
      case 'tease':
        // 不看接觸：沒有接觸的對象是隔空撩撥（打折，basic() 裡算）。這一圈沒有別人時擋（以前是「沒有連接」順便擋下的）
        if (this.activeOthers(w).length === 0) out.push('這一圈裡沒有別人。')
        break
      case 'restrain': case 'faster': case 'slower':
        break
      case 'gear': {
        const g = input.gear
        const name = `${this.sync.gears[g].name}檔`
        if (this.seat(w).shifted) out.push('這個回合已經換過檔了。')
        if (g === this.seat(w).gear) out.push(`已經是${name}了。`)
        else out.push(...this.gearReasons(w, g))
        break
      }
      case 'talk': {
        // 單人：只有直播開著（有觀眾）才能說話，對觀眾說，不建立連接
        if (this.solo) {
          if (!watchedNow(this.k, this.state, this.s)) out.push('沒有人在聽。')
          break
        }
        // 說話不需要選部位（A2：完整版以前在這裡要玩家選部位，但行動列的說話只有一個文字框）：給了照給的驗，沒給就由程式挑
        const r = this.pairFor(w, { mine: [...TALK_PARTS], theirs: this.partsOf(t), tag: null }, input.pick, true, t)
        if ('reasons' in r) out.push(...r.reasons)
        break
      }
      case 'switch': {
        // 單人：切換姿勢（1 點、不用主動權）
        if (this.solo) {
          const pose = this.poses.find((x) => x.id === input.position)
          if (!pose) out.push('沒有這個姿勢。')
          else if (pose.id === s.position) out.push('已經是這個姿勢了。')
          break
        }
        const n = this.activeIds().length
        const target = this.k.content.get<PositionEntry>(POSITION_KIND, input.position)
        // 會不會只管「玩家主動換」（使用者 2026-12-10）：NPC 主動換（含 AI 給的）不看他會不會；玩家被擺成什麼體位也不擋（那不走這裡）
        const known = this.isPc(w) ? knownPositions(this.k, this.state, w, n) : null
        if (!target) out.push('沒有這個體位。')
        else if (target.people !== n) out.push(`「${target.name}」要 ${target.people} 個人，這一圈現在是 ${n} 個人。`)
        else if (target.id === s.position) out.push('已經是這個體位了。')
        else if (known && !known.some((p) => p.id === target.id)) out.push(`${me}還不會「${target.name}」：要先學會開放它的夜課技能。`)
        else if (filteredOut(this.state, [target.tag, ...(target.tags ?? [])])) out.push(`「${target.name}」被你的內容篩選關掉了。`)
        // 體位的 requires（M7-night-skills，AUD-S9：靠牆只在場所外或公共場所）：看要換的人
        else if (target.requires && !this.holds(target.requires, w)) out.push(target.requires.map((c) => (typeof c.text === 'string' && c.text.trim() ? c.text : '')).filter(Boolean).join('') || `「${target.name}」在這裡換不過去：場所或條件不合。`)
        const decider = this.decider()
        if (decider !== w) out.push(`主動權不在${me}手上：換不換體位由${this.isPc(w) ? (n > 2 ? this.name(decider) : '對方') : decider === s.pc ? '你' : n > 2 ? this.name(decider) : '你'}決定。`)
        break
      }
      case 'skill': case 'item': {
        const info = sceneDefOf(this.k, input.kind, input.id)
        if (!info) {
          out.push(input.kind === 'skill' ? '沒有這個技能。' : '這件東西在場景裡用不出來。')
          break
        }
        if (info.def.use === 'passive') return [...out.filter((x) => !x.startsWith('行動點不夠')), `「${info.name}」是被動的技能：學會就生效，不用施展。`]
        // 反應的技能是開關（GNS-3）：時機到了自己會用上，這裡只能開或關（不花行動點）；學會了才有開關
        if (info.def.use === 'reaction') return [...out.filter((x) => !x.startsWith('行動點不夠')), `「${info.name}」是反應的技能：時機到了自己會用上。`]
        if (input.kind === 'skill' && !knownSkills(this.k, this.state, w).includes(input.id)) out.push(`${me}還沒有學會「${info.name}」。`)
        if (input.kind === 'item' && !(this.isPc(w) && this.state.inventory.some((x) => x.id === input.id && x.qty > 0))) out.push(`你身上沒有「${info.name}」。`)
        // 短路了（0kn-S5 misfire）：這一場不能再用
        if (input.kind === 'item' && (this.s.shorted ?? []).includes(input.id)) out.push(`「${info.name}」短路了，這一場不能再用。`)
        // 單人：資料的 solo 欄位（沒寫：道具 ok、技能 no）；audience 要這一場有人在看
        if (this.solo) {
          const gate = soloGate(info.def, input.kind)
          if (gate === 'no') return [...out, '這個要有對象。']
          if (gate === 'audience' && !watchedNow(this.k, this.state, this.s)) return [...out, '這個要有人在看。']
        }
        if (info.def.positions && !info.def.positions.includes(s.position)) out.push(`「${info.name}」要在${info.def.positions.map((id) => this.posNameOf(id)).join('、')}才用得出來，現在是${this.positionName()}。`)
        if (info.tag && !hasTendencyTag(this.actor(w), info.tag)) out.push(`要有「${this.tagName(info.tag)}」的標籤（或對應的調校、道具、服裝）才用得出來。`)
        out.push(...this.needBlocks(w, info.def, t !== w ? t : undefined))
        // 狀態：同一個人身上最多三個（ITEMS 7.3 節規則 1）；已經有同一種的不算新的
        if (input.kind === 'item' && info.def.state) {
          const have = this.s.seats.find((x) => x.id === t)?.states ?? []
          const fresh = info.def.state.filter((st) => !have.some((x) => x.id === st.id)).length
          if (fresh > 0 && have.length + fresh > STATES_MAX) out.push(`${this.isPc(t) ? '你' : this.name(t)}身上已經有 ${have.length} 個狀態了，最多 ${STATES_MAX} 個。`)
        }
        out.push(...this.limitBlocks(w, input.id, info.def.limit))
        // 掛載的道具已經掛在他身上了：再用一次只是把同一條換掉，白花行動點（0ku-1）
        if (input.kind === 'item' && info.def.mount && this.s.links.some((l) => l.mount && l.source === input.id && l.to === t)) out.push(`「${info.name}」已經掛在${this.isPc(t) ? '你' : this.name(t)}身上了。`)
        if (info.def.ud) {
          out.push(...this.useBlocks(w, t, input, info.name, info.def.ud))
          break
        }
        // 連接技能另外的規則（M7-night-skills，AUD-S7）
        if (info.def.once_per_target && this.usedCount(w, input.id).to.includes(t)) out.push(`這一場已經對${this.isPc(t) ? '你' : this.name(t)}用過「${info.name}」了（每個對象一次）。`)
        if (info.def.by_target && input.pick?.their_part !== undefined) out.push('接對方哪個部位由對方選：不用選對方的部位。')
        const cand = this.candFor(info.def, info.tag, t)
        // 沒有部位的道具（藥）不建立連接
        if (cand) {
          const first = info.def.targets === 2 ? { ...cand, mine: [cand.mine[0]!] } : cand
          const r = this.pairFor(w, first, info.def.by_target ? this.byTargetPick(w, t, first, input.pick) : input.pick, probe || info.def.by_target === true, t)
          if ('reasons' in r) out.push(...r.reasons)
          else if (info.def.targets === 2 && this.secondTarget(w, t, cand) === null) out.push('要有另一個對象接得上第二個部位（一次接兩個不同的人）。')
          // 一次兩條連接（double 寫成物件；M7-small-1 IN3）：第二條也要接得上
          else if (info.def.second && this.secondPair(w, t, info.def, info.tag, r) === null) {
            // same_part（M7-small-2 SM2）：同一個部位再接對方另一個部位
            const how = info.def.second.same_part ? (this.solo ? `你的${partName(r.mine)}再接自己另一個部位` : `你的${partName(r.mine)}再接對方另一個部位`) : this.solo ? '你另一個部位接自己另一個部位' : '你另一個部位接對方另一個部位'
            out.push(`要有第二組接得上的部位（一次接兩條：${how}）。`)
          }
        }
        break
      }
    }
    return out
  }

  /** 技能的部位候選：接對方哪個部位由對方選（by_target）時，對方的部位是他的任何部位。 */
  candFor(def: SceneDef, tag: string | null, t: ActorId): PairCand | null {
    const c = candOf(def, tag)
    return c && def.by_target ? { ...c, theirs: this.partsOf(t) } : c
  }
  /** 由對方選部位（你說哪裡就哪裡）：對方挑自己最敏感、這個體位接得到的那一個（NPC 與主角都由程式挑；AI 之後可以換）。 */
  byTargetPick(w: ActorId, t: ActorId, c: PairCand, given: PartPick | undefined): PartPick {
    const order = [...c.theirs].sort((a, b) => this.partMod(t, b) - this.partMod(t, a))
    const mines = given?.my_part !== undefined ? [given.my_part] : c.mine
    const theirs = order.find((th) => mines.some((m) => this.reaches(w, m, th, c.asPart, t)))
    return { ...(given?.my_part !== undefined ? { my_part: given.my_part } : {}), ...(theirs !== undefined ? { their_part: theirs } : {}) }
  }
  /** 一手一個（targets: 2）的第二個人：t 以外第一個用第二個部位接得上的人；沒有是 null。 */
  secondTarget(w: ActorId, t: ActorId, c: PairCand): { id: ActorId; pair: Pair } | null {
    const second = { ...c, mine: [c.mine[1] ?? c.mine[0]!] }
    for (const u of this.activeOthers(w)) {
      if (u === t) continue
      const r = this.pairFor(w, second, undefined, true, u)
      if (!('reasons' in r)) return { id: u, pair: r }
    }
    return null
  }

  /**
   * 一次兩條連接（double 寫成物件；M7-small-1 IN3「兩邊都要」；dev/adr/0057 第二節）的第二條：w 另一個部位接 t 另一個部位，由程式挑（同 pairFor 的精簡版）。
   * 自己的部位從 def.second.my_part、對方的部位從 def.second.their_part（空的是 t 的任何部位）挑，兩端都不能是第一條用到的部位（單人兩端都是自己的部位，一起排除）。挑不到是 null。
   * same_part（M7-small-2 SM2，纏身）：自己那一端就是第一條的部位（容量的例外：挑的時候與建立時都不算佔著第一條），只有對方那一端要和第一條不同。
   */
  secondPair(w: ActorId, t: ActorId, def: SceneDef, tag: string | null, first: Pair): Pair | null {
    const sec = def.second
    if (!sec) return null
    const used = w === t ? [first.mine, first.theirs] : []
    const mine = sec.same_part ? [first.mine] : sec.my_part.filter((x) => x !== first.mine && !used.includes(x))
    const theirs = (sec.their_part.length > 0 ? sec.their_part : this.partsOf(t)).filter((x) => x !== first.theirs && !used.includes(x))
    if (mine.length === 0 || theirs.length === 0) return null
    const r = this.pairFor(w, { mine, theirs, tag, ...(sec.same_part ? { double: true } : {}) }, undefined, true, t)
    return 'reasons' in r ? null : r
  }

  /** 要選對方「有」的一個標籤的技能（照那本來演）：t 有的標籤。 */
  pickTags(t: ActorId): string[] { return tendencyTagIds(this.actor(t)).filter((x) => hasTendencyTag(this.actor(t), x)) }
  /** w 放在 t 身上（t 是 w 就是自己開的）的這個姿態開著嗎。 */
  stanceOn(w: ActorId, id: string, t: ActorId = w): boolean { return this.s.seats.find((x) => x.id === t)?.stances?.some((x) => x.id === id && x.by === w) === true }

  /** 非連接、非被動的用法現在能不能用（反應不會走到這裡）。 */
  private useBlocks(w: ActorId, t: ActorId, input: Extract<SceneInput, { kind: 'skill' | 'item' }>, name: string, ud: NightUseDef): string[] {
    const out: string[] = []
    switch (ud.use) {
      case 'active':
        if (ud.to === 'links' && this.contactWith(w).length === 0) out.push(`「${name}」要透過碰到對方的連接作用：先碰到對方（說話不算）。`)
        if (ud.to === 'circle' && this.activeOthers(w).length === 0) out.push('這一圈裡沒有別人。')
        break
      case 'talk': {
        if (this.solo) {
          if (!watchedNow(this.k, this.state, this.s)) out.push('沒有人在聽。')
          break
        }
        // 說話的技能也一樣：部位不用選（給了照給的驗，沒給由程式挑）
        const r = this.pairFor(w, { mine: [...TALK_PARTS], theirs: this.partsOf(t), tag: null }, input.pick, true, t)
        if ('reasons' in r) out.push(...r.reasons)
        break
      }
      case 'stance': {
        const on = this.stanceOn(w, input.id, t)
        if (!on && t !== w && !ud.on_target) out.push('這個姿態只能開在自己身上。')
        else if (!on && t !== w && !this.holds(ud.on_target, t, w)) out.push(`${this.isPc(t) ? '你' : this.name(t)}不符合：這個姿態放不到他身上。`)
        break
      }
      default: break
    }
    if (ud.pick === 'their_tag' && !this.solo) {
      const tags = this.pickTags(t)
      if (tags.length === 0) out.push(`${this.isPc(t) ? '你' : this.name(t)}沒有可以選的標籤。`)
      else if (input.kind === 'skill' && input.tag !== undefined && !tags.includes(input.tag)) out.push(`${this.isPc(t) ? '你' : this.name(t)}沒有「${this.tagName(input.tag)}」這個標籤。`)
    }
    return out
  }

  // ---- 行動的結算 ----

  private spend(w: ActorId, n: number): void { this.seat(w).ap -= n }

  /** 這個行動的骰子：挑逗留下的那一顆多的，只加在第一組有骰子的上面，用掉就沒了。 */
  private roller(w: ActorId): (d: Die) => number {
    const seat = this.seat(w)
    let extra = seat.teased ? 1 : 0
    return (d) => {
      const e = extra > 0 && dieHasDice(d) ? 1 : 0
      if (e) {
        extra = 0
        seat.teased = false
      }
      return rollDie(this.dice, d, e)
    }
  }

  /** 主導、迎合、挑逗：作用在連著的每個人（或指定的那一個）；連著不只一個人時每個人的骰數少 multi_dice_minus 顆（最少 1 顆）。 */
  private basic(w: ActorId, targets: ActorId[], kind: 'dominate' | 'yield' | 'tease'): void {
    const mine = this.rulesFor(w)
    const r = mine[kind]
    // 共鳴 free_tease：每回合第一次挑逗不花行動點
    if (kind === 'tease' && this.freeTease(w)) this.markOnce(w, 'free_tease')
    else this.spend(w, mine.cost[kind])
    const roll = this.roller(w)
    const minus = targets.length > 1 ? mine.multi_dice_minus : 0
    // 共鳴 tease_flat、tease_exposure：挑逗時對方的感載多幾點（原始值）
    const flat = kind === 'tease' ? this.teaseExtra(w) : 0
    const dice = (n: number, plus = 0): Die => ({ sign: 1, n: Math.max(1, n - minus), sides: 6, flat: plus })
    // 隔空撩撥（SC-contact；ADR 0080 第三節）：挑逗的對象只有一個、而且和他沒有接觸。數字在規則表 tease_far；不扣 multi_dice_minus（只有一個對象）
    const far = kind === 'tease' && targets.length === 1 && !this.hasContact(w, targets[0]!)
    const tf = mine.tease_far
    const farDie = (spec: string, plus = 0): Die => {
      const d = parseDie(spec) ?? NO_DIE
      return plus !== 0 ? { ...d, flat: d.flat + plus } : d
    }
    // 咬牙忍住：下一次主導多幾顆骰（用掉就歸零）
    const seat = this.seat(w)
    const more = kind === 'dominate' ? seat.dom_dice ?? 0 : 0
    if (more > 0) delete seat.dom_dice
    // 每回合第一次主導或挑逗（有人在看）：這一次每個對象各觸發一次
    const first = (kind === 'dominate' || kind === 'tease') && seat.first_basic !== this.s.round
    const hit: ActorId[] = []
    if (first && (this.res[w]?.on ?? []).some((e) => e.at === 'first_basic')) seat.first_basic = this.s.round
    // 立正：只能迎合的那一個行動做完了
    if (kind === 'yield') this.spendFx(w, 'only_yield')
    let a = 0
    let b = 0
    let f = 0
    const per: Record<string, { target_load: number; my_load: number; fit: number }> = {}
    for (const t of targets) {
      if (this.ended) break
      if (!this.inCircle(t) || !this.inCircle(w)) continue
      this.ctx = this.ctxOf(w, t)
      const their = roll(far ? farDie(tf.their, flat) : dice(r.their + more, flat))
      const myDie = roll(far ? farDie(tf.mine) : dice(r.mine))
      const x = this.hurt(t, their, w)
      const y = this.hurt(w, myDie, w)
      const z = this.addFit(far ? tf.fit : r.fit, w, this.ctx ?? undefined)
      this.addInit(far ? tf.init : r.init, w, this.ctx ?? undefined)
      per[t] = { target_load: x, my_load: y, fit: z }
      a += x
      b += y
      f += z
      hit.push(t)
    }
    if (kind === 'tease') this.seat(w).teased = true
    const names = targets.map((t) => this.name(t)).join('、')
    const text = {
      dominate: this.isPc(w) ? `你掌握了節奏。` : `${this.name(w)}掌握了節奏。`,
      yield: this.isPc(w) ? `你順著${names}的節奏迎上去。` : `${this.name(w)}順著${targets.length === 1 && this.isPc(targets[0]!) ? '你' : names}的節奏迎上來。`,
      tease: far
        ? this.isPc(w) ? `你隔著一點距離撩撥${names}。` : `${this.name(w)}隔著一點距離撩撥${this.isPc(targets[0]!) ? '你' : names}。`
        : this.isPc(w) ? `你放慢下來，吊著${names}。` : `${this.name(w)}放慢下來，吊著${targets.length === 1 && this.isPc(targets[0]!) ? '你' : names}。`,
    }[kind]
    this.line(w, text, kind, { target_load: a, my_load: b, fit: f, init: far ? tf.init : r.init, ...(far ? { far: true } : {}), ...(targets.length > 1 ? { targets: per } : hit.length === 1 ? { to: hit[0] } : {}), ...(more > 0 ? { more_dice: more } : {}) })
    // 被動的觸發（記在那一行之後）：每回合第一次主導或挑逗（有人在看）、每次主導（對著鏡頭笑）；每個對象各一次
    for (const t of hit) {
      if (first) this.fire(w, 'first_basic', t)
      if (kind === 'dominate') this.fire(w, 'dominate', t)
    }
  }

  private restrain(w: ActorId): void {
    this.spend(w, this.rulesFor(w).cost.restrain)
    // 反應「不准停」（連著他的人）：這個克制無效，效果照反應寫的（對方感載 +1d6）
    if (!this.solo) {
      const r = this.react('their_restrain', this.contactWith(w), w)
      if (r?.fx.cancel) {
        const rest: SceneFx = { ...r.fx }
        delete rest.cancel
        const data = this.applyFx(r.who, rest, w)
        this.line(w, this.isPc(w) ? '你想停下來喘口氣，被按了回去。' : `${this.name(w)}想停下來，被按了回去。`, 'restrain', { my_load: 0, cancelled: r.who, ...data })
        return
      }
    }
    // 共鳴 restrain_dice：克制時自己的感載另外少這些骰
    const extra = (this.res[w]?.restrain_dice ?? []).reduce((sum, d) => sum + rollDie(this.dice, parseDie(d) ?? NO_DIE), 0)
    let n = Math.max(0, this.rulesFor(w).restrain_base + this.resolveMod(w)) + extra
    // 對方留下的「下一次克制乘幾」（牽著走 0.5）：用掉一次
    const mult = this.fxOf(w, 'restrain_mult')
    if (mult.length > 0) {
      n = Math.round(n * mult.reduce((m, f) => m * (f.value ?? 1), 1))
      this.spendFx(w, 'restrain_mult')
    }
    const before = this.load[w]!
    this.load[w] = Math.max(0, before - n)
    this.seat(w).restrained = true
    this.line(w, this.isPc(w) ? '你深吸一口氣，把自己壓住。' : `${this.name(w)}閉上眼，慢了下來。`, 'restrain', { my_load: before - this.load[w]!, ...(mult.length > 0 ? { halved: true } : {}) })
    // 被動「克制時」（再忍一下、咬牙忍住、不可以喔、我不會認輸的）：對方是連著的第一個人（沒有就是這一圈第一個別人）
    if (!this.ended) this.fire(w, 'restrain', this.solo ? null : this.contactWith(w)[0] ?? this.activeOthers(w)[0] ?? null)
  }

  /** 挑逗時對方的感載多幾點：共鳴 tease_flat 加上曝露度加成（tease_exposure：每高 1 多 per、最多 max；內海看化身的曝露度）。 */
  teaseExtra(w: ActorId): number {
    const r = this.res[w]
    if (!r) return 0
    let n = r.tease_flat
    if (r.tease_exposure) {
      const stat = this.s.layer === 'net' ? 'skin_exposure' : 'exposure'
      const level = this.k.stats.hasStat(stat) ? Math.max(0, Math.floor(this.k.stats.stat(this.state, w, stat))) : 0
      n += Math.min(r.tease_exposure.max, level * r.tease_exposure.per)
    }
    return n
  }

  /** 脫下或換上一件衣服（共鳴 free_dress 給的行動）：第一次不花行動點，之後照 cost.dress；只記一行，真正的穿脫在場景外。 */
  private dress(w: ActorId): void {
    if (this.freeDress(w)) this.markOnce(w, 'free_dress')
    else this.spend(w, this.rulesFor(w).cost.dress)
    this.line(w, this.isPc(w) ? '你脫下了一件衣服，換了一身樣子。' : `${this.name(w)}換了一身樣子。`, 'dress')
  }

  /** 共鳴的特殊動作（每場一次）：主動權直接設成 value，或把契合拉到共鳴寫的那個數。 */
  private once(w: ActorId, t: ActorId, input: Extract<SceneInput, { kind: 'once' }>): void {
    const e = this.onceOf(w, input.id)!
    this.spend(w, e.ap)
    this.markOnce(w, input.id)
    const x = this.pairIdOf(w, t)!
    const pair = this.s.pairs[x]!
    if (input.id === 'set_init') {
      const before = pair.init
      pair.init = clamp(input.value ?? before, 0, 100)
      this.line(w, `你把和${this.name(t)}之間的節奏直接定了下來。`, 'once', { id: input.id, init: pair.init - before })
    } else {
      const before = pair.fit
      pair.fit = Math.max(before, e.value)
      this.line(w, `你換了一個樣子，和${this.name(t)}又對上了拍。`, 'once', { id: input.id, fit: pair.fit - before })
    }
  }

  /** 非連接的夜課技能（說話、主動、道具、姿態；被動與反應 blocks 已經擋掉）。 */
  private night(w: ActorId, input: Extract<SceneInput, { kind: 'skill' | 'item' }>, ud: NightUseDef): void {
    const info = sceneDefOf(this.k, input.kind, input.id, this.actor(w))!
    // 要選對方一個標籤的技能沒給 tag（AI 的合法行動、NPC）：用對象的第一個標籤（blocks 已確定至少有一個）
    if (input.kind === 'skill' && ud.pick === 'their_tag' && !this.solo && input.tag === undefined) {
      const first = this.pickTags(this.target(w, input))[0]
      if (first !== undefined) input = { ...input, tag: first }
    }
    const tagIn = input.kind === 'skill' ? input.tag : undefined
    if (input.kind === 'skill' && ud.use === 'talk') return this.talk(w, this.solo ? w : this.target(w, input), { kind: 'talk', ...(input.pick ? { pick: input.pick } : {}) }, { id: input.id, name: info.name, ud, ...(tagIn !== undefined ? { tag: tagIn } : {}) })
    if (input.kind === 'skill' && ud.use === 'stance') return this.stance(w, input, ud, info.name)
    const given = this.solo ? undefined : input.target
    // 用在自己身上：主動寫 to: self、自己用的道具（self_ok）、單人
    const self = this.solo || ud.to === 'self' || (ud.use === 'item' && ud.self_ok && given === w)
    const to = self ? [] : ud.to === 'links' ? this.contactWith(w) : ud.to === 'circle' ? this.activeOthers(w) : [this.target(w, input)]
    this.spend(w, ud.ap)
    this.markUsed(w, input.id, to.length === 1 ? to[0] : undefined)
    if (info.tag && !this.s.touched.includes(info.tag)) this.s.touched.push(info.tag)
    if (input.kind === 'item' && info.consumable) this.consumed = input.id
    const all = withOnUse(ud.effect, ud.on_use)
    const pick = tagIn !== undefined ? { pick: tagIn } : {}
    const out: Record<string, number> = {}
    const sum = (r: Record<string, number>): void => { for (const [key, n] of Object.entries(r)) out[key] = (out[key] ?? 0) + n }
    if (self) {
      // 自己用：原本給對方的感載算在自己身上
      const mine: SceneFx = { ...all, ...(all.their_load ? { my_load: [...(all.my_load ?? []), ...all.their_load] } : {}) }
      delete mine.their_load
      sum(this.applyFx(w, mine, null, pick))
    } else {
      const { target, self: rest } = splitFx(all)
      for (const x of to) {
        if (this.ended) break
        if (!this.inCircle(x)) continue
        this.ctx = this.ctxOf(w, x)
        sum(this.applyFx(w, target, x, pick))
      }
      if (!this.ended) sum(this.applyFx(w, rest, null, pick))
    }
    const names = to.map((x) => (this.isPc(x) ? '你' : this.name(x))).join('、')
    // 敘述句（0fr C15）：「你對安做了「說悄悄話」。」「你對安用上了「繩」。」；沒有對象就只寫做了什麼
    const verb = ud.use === 'item' ? '用上了' : '做了'
    this.line(w, `${this.isPc(w) ? '你' : this.name(w)}${to.length > 0 ? `對${names}` : ''}${verb}「${info.name}」。`, `night.${ud.use}`, { id: input.id, ...out, ...(tagIn !== undefined ? { tag: tagIn } : {}) })
  }

  /** 姿態：開或關（開著的再用一次就是關；關不花行動點）；放在對象身上時 by 是自己。 */
  private stance(w: ActorId, input: Extract<SceneInput, { kind: 'skill' }>, ud: NightUseDef, name: string): void {
    const t = !this.solo && input.target !== undefined ? input.target : w
    const seat = this.seat(t)
    const on = seat.stances?.some((x) => x.id === input.id && x.by === w) === true
    if (on) {
      seat.stances = seat.stances!.filter((x) => !(x.id === input.id && x.by === w))
      if (seat.stances.length === 0) delete seat.stances
      this.line(w, t === w ? `${this.isPc(w) ? '你' : this.name(w)}收起了「${name}」。` : `${this.isPc(w) ? '你' : this.name(w)}對${this.isPc(t) ? '你' : this.name(t)}收起了「${name}」。`, 'night.stance', { id: input.id, on: false, ...(t !== w ? { target: t } : {}) })
      return
    }
    this.spend(w, ud.ap)
    this.markUsed(w, input.id, t)
    seat.stances = [...(seat.stances ?? []), { id: input.id, by: w }]
    this.line(w, t === w ? `${this.isPc(w) ? '你' : this.name(w)}開了「${name}」。` : `${this.isPc(w) ? '你' : this.name(w)}對${this.isPc(t) ? '你' : this.name(t)}用了「${name}」。`, 'night.stance', { id: input.id, on: true, ...(t !== w ? { target: t } : {}) })
  }

  /** 技能與道具：花行動點，用出去的那一下，再建立連接（有部位的話）。 */
  private use(w: ActorId, t: ActorId, kind: 'skill' | 'item', id: string, pick: PartPick | undefined, pre?: Pair): void {
    if (this.solo) return this.useSolo(w, kind, id, pick, pre)
    const info = sceneDefOf(this.k, kind, id, this.actor(w))!
    const def = info.def
    this.ctx = this.ctxOf(w, t)
    // 預裝（0kn-S4）：帶出場的掛載開場自動接回，算用出一次、0 行動點、不記次數、不耗用、不收保養
    if (!pre) this.spend(w, def.ap)
    // 次數只在有用到的資料上記（每場、每回合的上限、每個對象一次、落款、借過一下）：其他的連接技能座位照舊
    if (!pre && (def.limit || def.once_per_target || def.mark !== undefined || def.favorite)) this.markUsed(w, id, t)
    // 短路（0kn-S5）：預裝接回不擲
    if (!pre && kind === 'item' && this.misfires(w, t, id, info.name, def)) return
    const roll = this.roller(w)
    const their = roll(def.on_use.their_load)
    const mine = roll(def.on_use.my_load)
    // 先挑部位（不擲骰、不改狀態）：用出去的這一下，受到的感載看接的是哪個部位（P64）
    // M7-night-skills：接對方哪個部位由對方選（by_target）；一手一個（targets: 2）的第一個部位接 t
    const full = this.candFor(def, info.tag, t)
    const cand = full && def.targets === 2 ? { ...full, mine: [full.mine[0]!] } : full
    const r = pre ? pre : cand ? this.pairFor(w, cand, def.by_target ? this.byTargetPick(w, t, cand, pick) : pick, def.by_target === true, t) : null
    const linked = r && !('reasons' in r) ? r : null
    const second = full && def.targets === 2 ? this.secondTarget(w, t, full) : null
    // 一次兩條連接（double 寫成物件；M7-small-1 IN3）：第二條的部位先挑好（和第一條兩端都不同，所以先後挑結果一樣）
    const pair2 = linked && def.second ? this.secondPair(w, t, def, info.tag, linked) : null
    // 揭開對方最敏感的部位（聽診）：先揭，這一下接的就是那個部位時，部位的加成這一條也算
    if (def.on_use.reveal === 'sensitive') { const part = this.sensitivePart(t); if (part) this.reveal(w, t, [part]) }
    if (def.part_bonus && !(this.seat(w).bonus ?? []).some((b) => b.src === id)) this.seat(w).bonus = [...(this.seat(w).bonus ?? []), ...def.part_bonus.map((b) => ({ ...b, src: id }))]
    const a = this.applyLoad(t, their, w, linked?.theirs)
    const b = this.applyLoad(w, mine, w, linked?.mine)
    // 契合：條件成立時換成 fit_if 的那一個（留個手印：對方沒有「痛」時 −6）
    let fit = def.on_use.fit_if?.find((x) => this.holds(x.when, w, t))?.fit ?? def.on_use.fit
    // 對方有這個標籤，或借到了（照那本來演）
    const match = !!info.tag && (hasTendencyTag(this.actor(t), info.tag) || this.borrows(t, info.tag))
    if (match) fit += def.match_bonus ?? this.rulesFor(w).match_bonus
    // 用技能時的契合（照那本來演）、部位的加成用出時的契合（只看這裡、開震動）
    if (kind === 'skill') for (const f of this.fxOf(w, 'skill_fit')) fit += f.value ?? 0
    if (linked) for (const pb of this.partBonuses(w, t, linked.mine, linked.theirs)) fit += pb.use_fit
    const f = this.addFit(fit, w, this.ctx ?? undefined)
    this.addInit(def.on_use.init, w, this.ctx ?? undefined)
    const more: Record<string, unknown> = {}
    // 對方的餘韻（抱進懷裡）
    if (def.on_use.afterglow && this.inCircle(t)) {
      const g = this.glow[t]!
      this.glow[t] = clamp(g + def.on_use.afterglow, 0, this.glowMax[t]!)
      more.afterglow = this.glow[t]! - g
    }
    // 這一下算幾次服務（再一口、歡迎回來主人）：結束時記進性經歷
    if (def.on_use.service) {
      this.seat(w).service = (this.seat(w).service ?? 0) + def.on_use.service
      more.service = def.on_use.service
    }
    // 對方下一次克制乘這個數（牽著走）
    if (def.their_next_restrain !== undefined && this.inCircle(t)) {
      const seat = this.seat(t)
      seat.fx = [...(seat.fx ?? []).filter((x) => !(x.kind === 'restrain_mult' && x.by === w)), { kind: 'restrain_mult', by: w, value: def.their_next_restrain, uses: 1 }]
    }
    if (info.tag && !this.s.touched.includes(info.tag)) this.s.touched.push(info.tag)
    // 道具直接用在對方身上（不接部位、不建連接）也是碰到了（0in）
    if (kind === 'item' && t !== w && linked === null) { const x = this.pairIdOf(w, t); if (x !== null) this.s.pairs[x] = { ...this.s.pairs[x]!, hand: true } }
    if (kind === 'item' && info.consumable && !pre) this.consumed = id
    if (kind === 'item') this.toyExtras(w, t, def, id)
    // 掛載（0kn-S4）：保養費（每次用出一次；預裝不收）
    if (!pre && def.mount?.upkeep_per_use !== undefined) this.upkeep += def.mount.upkeep_per_use
    // 用出去的這一下讓對方（或自己）失神退出了：接不上，連接不建立
    const keep = linked !== null && !this.ended && this.inCircle(t) && this.inCircle(w)
    const spec = def.link ? { my_load: dieSpec(def.link.my_load), their_load: dieSpec(def.link.their_load), fit: def.link.fit } : { my_load: 0, their_load: 0, fit: 0 }
    if (linked && keep) this.install(w, t, kind, id, info.name, linked, spec, def, pre !== undefined)
    // 一次兩條連接：用出去的那一下只算一次（上面），第二條照同一份持續值另接一條（same_part：同一個部位，容量的例外，不中斷第一條）
    if (pair2 && keep) {
      this.addLink(w, t, kind, id, info.name, pair2, spec, def.second?.same_part === true).second = true
      more.second_pair = { my_part: pair2.mine, their_part: pair2.theirs }
    }
    // 一手一個：第二個人另外受到用出去的那一下，契合各算一次，另接一條
    if (second && !this.ended && this.inCircle(second.id) && this.inCircle(w)) {
      const c = this.ctxOf(w, second.id) ?? undefined
      more.second = { id: second.id, target_load: this.applyLoad(second.id, roll(def.on_use.their_load), w, second.pair.theirs), fit: this.addFit(def.on_use.fit, w, c), my_part: second.pair.mine, their_part: second.pair.theirs }
      this.addInit(def.on_use.init, w, c)
      if (!this.ended && this.inCircle(second.id)) this.addLink(w, second.id, kind, id, info.name, second.pair, spec, def.double)
    }
    // 敘述句（0fr C15）：用哪個部位、對誰的哪個部位、做了什麼；不用「施展…接上…」的系統句型
    const deed = kind === 'skill' ? `做了「${info.name}」` : `用上了「${info.name}」`
    const text = pre
      ? `${this.name(t)}身上原本就掛著「${info.name}」（${partName(linked?.theirs ?? '')}）。`
      : linked && keep
      ? `${this.name(w)}用${partName(linked.mine)}對${this.name(t)}的${partName(linked.theirs)}${deed}${second ? `，另一手也對${this.name(second.id)}的${partName(second.pair.theirs)}動作` : ''}${pair2 ? `，同時用${partName(pair2.mine)}對${partName(pair2.theirs)}也做了一次` : ''}。`
      : `${this.name(w)}${deed}。`
    this.line(w, text, pre ? 'mount.pre' : kind, { id, to: t, target_load: a, my_load: b, fit: f, init: def.on_use.init, ...(pre ? { pre: true } : {}), ...(def.mount?.upkeep_per_use !== undefined && !pre ? { upkeep: def.mount.upkeep_per_use } : {}), ...(linked && keep ? { my_part: linked.mine, their_part: linked.theirs } : {}), ...(match ? { match: info.tag } : {}), ...more })
  }

  /** 這件道具能不能遙控（0kn-S4）用在這個人身上：寫了 remote、不是夜課那種不接部位的用法，而且這個人在別的（不展開的）圈裡。 */
  remoteOk(item: string, target: ActorId): boolean {
    if (this.solo || this.inCircle(target)) return false
    const def = sceneDefOf(this.k, 'item', item)?.def
    return !!def && def.remote === true && !def.ud && this.s.circles.some((c) => c.people.includes(target))
  }

  /** 遙控現在做不到的原因：只有你、行動點、背包、需要的條件、次數的上限（不看體位與部位：不必同圈、不接部位）。 */
  private remoteBlocks(w: ActorId, item: string, t: ActorId): string[] {
    const info = sceneDefOf(this.k, 'item', item)!
    const out: string[] = []
    if (!this.isPc(w)) return ['只有你能遙控。']
    const cost = info.def.ap
    if (this.seat(w).ap < cost) out.push(`行動點不夠：這個行動要 ${cost} 點，你只剩 ${this.seat(w).ap} 點。`)
    if (!this.state.inventory.some((x) => x.id === item && x.qty > 0)) out.push(`你身上沒有「${info.name}」。`)
    out.push(...this.needBlocks(w, info.def, t))
    out.push(...this.limitBlocks(w, item, info.def.limit))
    return out
  }

  /**
   * 遙控（0kn-S4；ITEMS 7.3 節規則 3，近似成「不必同圈」）：道具用在別的圈的人身上，不接部位、不建立連接、不掛上去。
   * 用出去的那一下照那個圈每回合的算法落在他身上（感載照他的敏感度、高潮與餘韻照圈的規則），這一圈的契合加道具的 fit；自己受到的那一份（my_load）照常。
   */
  private remote(w: ActorId, t: ActorId, item: string): void {
    const info = sceneDefOf(this.k, 'item', item)!
    const def = info.def
    const circle = this.s.circles.find((c) => c.people.includes(t))!
    this.spend(w, def.ap)
    if (def.limit || def.once_per_target || def.mark !== undefined || def.favorite) this.markUsed(w, item, t)
    const roll = this.roller(w)
    const their = roll(def.on_use.their_load)
    const mine = roll(def.on_use.my_load)
    const before = this.load[t]!
    this.circleHit(circle, t, their)
    const b = this.applyLoad(w, mine, w)
    if (def.on_use.fit !== 0) circle.fit = clamp(circle.fit + def.on_use.fit, 0, 100)
    if (info.consumable) this.consumed = item
    this.line(w, `${this.name(w)}隔著距離對${this.name(t)}用了「${info.name}」。`, 'item.remote', { id: item, to: t, target_load: Math.max(0, this.load[t]! - before), my_load: b, circle: circle.id })
  }

  /**
   * 單人的技能與道具（LEWD_SYSTEM 3.5 節第九點）：連接是「自己的部位接自己的部位」。原本給對方的感載（their_load）算在自己身上，原本給自己的那一份（my_load）不算，
   * 契合算成節奏，主動權不算，對方也有標籤的契合加成沒有（沒有對方）。沒有部位的道具（藥）沒有「對方」，兩份感載都算在自己身上（先 their 再 my）。
   */
  private useSolo(w: ActorId, kind: 'skill' | 'item', id: string, pick: PartPick | undefined, pre?: Pair): void {
    const info = sceneDefOf(this.k, kind, id, this.actor(w))!
    const def = info.def
    const cand = candOf(def, info.tag)
    if (!pre) this.spend(w, def.ap)
    if (!pre && kind === 'item' && this.misfires(w, w, id, info.name, def)) return
    const roll = this.roller(w)
    const their = roll(def.on_use.their_load)
    const mine = cand ? 0 : roll(def.on_use.my_load)
    // 先挑部位（不擲骰、不改狀態）：受到的感載看接的是哪個部位（P64）
    const r = pre ? pre : cand ? this.pairFor(w, cand, pick, false, w) : null
    const linked = r && !('reasons' in r) ? r : null
    // 一次兩條連接（M7-small-1 IN3）：單人兩端都是自己的部位
    const pair2 = linked && def.second ? this.secondPair(w, w, def, info.tag, linked) : null
    const a = this.applyLoad(w, their, w, linked?.theirs)
    const b = cand ? 0 : this.applyLoad(w, mine, w)
    const pace = this.addFit(def.on_use.fit, w)
    if (info.tag && !this.s.touched.includes(info.tag)) this.s.touched.push(info.tag)
    if (kind === 'item' && info.consumable && !pre) this.consumed = id
    if (kind === 'item') this.toyExtras(w, w, def, id)
    if (!pre && def.mount?.upkeep_per_use !== undefined) this.upkeep += def.mount.upkeep_per_use
    const keep = linked !== null && !this.ended
    const spec = def.link ? { my_load: 0, their_load: dieSpec(def.link.their_load), fit: def.link.fit } : { my_load: 0, their_load: 0, fit: 0 }
    if (linked && keep) this.install(w, w, kind, id, info.name, linked, spec, def, pre !== undefined)
    if (pair2 && keep) this.addLink(w, w, kind, id, info.name, pair2, spec, def.second?.same_part === true).second = true
    const deed = kind === 'skill' ? `做了「${info.name}」` : `用上了「${info.name}」`
    const text = pre ? `你身上原本就掛著「${info.name}」（${partName(linked?.theirs ?? '')}）。` : linked && keep ? `你用${partName(linked.mine)}對自己的${partName(linked.theirs)}${deed}${pair2 ? `，同時用${partName(pair2.mine)}對${partName(pair2.theirs)}也做了一次` : ''}。` : `你${deed}。`
    this.line(w, text, pre ? 'mount.pre' : kind, { id, my_load: a + b, pace, ...(pre ? { pre: true } : {}), ...(def.mount?.upkeep_per_use !== undefined && !pre ? { upkeep: def.mount.upkeep_per_use } : {}), ...(linked && keep ? { my_part: linked.mine, their_part: linked.theirs } : {}), ...(pair2 && keep ? { second_pair: { my_part: pair2.mine, their_part: pair2.theirs } } : {}) })
  }

  /** 加快、放慢（單人；LEWD_SYSTEM 3.5 節第九點）：自己的感載與節奏。側躺：加快的感載減 1d6 的一半、放慢的節奏多 +1。 */
  private tempo(w: ActorId, kind: 'faster' | 'slower'): void {
    const r = this.rules.solo[kind]
    const pose = this.pose
    this.spend(w, this.rulesFor(w).cost[kind])
    const amount = rollDie(this.dice, parseDie(r.load) ?? NO_DIE)
    const cut = kind === 'faster' && pose?.faster_cut ? Math.floor(rollDie(this.dice, parseDie(pose.faster_cut) ?? NO_DIE) / 2) : 0
    const load = this.applyLoad(w, kind === 'faster' ? Math.max(0, amount - cut) : amount, w)
    const pace = this.addFit(r.pace + (kind === 'slower' ? pose?.slower_pace ?? 0 : 0), w)
    this.line(w, kind === 'faster' ? '你加快了節奏。' : '你放慢下來，細細地磨。', kind, { my_load: load, pace })
  }

  /** 說話的檢定（魅力加交涉或誘惑對說話的難度）：說話與叫人過來共用。 */
  private talkCheck(w: ActorId): ReturnType<typeof makeCheck> {
    const a = this.actor(w)
    const skill = (a.skills.seduce ?? 0) >= (a.skills.negotiate ?? 0) ? 'seduce' : 'negotiate'
    // M2 用骰子代替判定：魅力加交涉或誘惑對 13
    return makeCheck({
      natural: this.dice.int(1, 20), parts: checkParts(this.k.stats, this.state, w, { attr: 'charm', skill, tags: ['social', 'scene'] }, this.gearParts(w)), dc: this.rules.talk_dc, attr: 'charm', skill,
    })
  }

  /**
   * 說話（skill 是說話的夜課技能：說悄悄話、照那本來演、立正、換成你喜歡的）：檢定的契合照技能的 talk_fit（沒寫照規則）、目的的進度另外加 goal_add，
   * 之後是技能的效果；說話都建立說話的連接（沒有持續值）。說話的被動（用這個聲音叫你）在最後觸發。
   */
  private talk(w: ActorId, t: ActorId, input: Extract<SceneInput, { kind: 'talk' }>, skill?: { id: string; name: string; ud: NightUseDef; tag?: string }): void {
    const mine = this.rulesFor(w)
    const ud = skill?.ud
    if (ud) {
      this.spend(w, ud.ap)
      this.markUsed(w, skill!.id, t !== w ? t : undefined)
    } else if (!this.solo && this.onceReady(w, 'free_talk')) this.markOnce(w, 'free_talk')
    else this.spend(w, mine.cost.talk)
    this.ctx = this.ctxOf(w, t)
    const x = this.ctx ?? undefined
    const env = this.talkEnv?.[w]
    const table = ud?.talk_fit ?? mine.talk_fit
    const lo = Math.min(...Object.values(table))
    const hi = Math.max(...Object.values(table))
    // 用技能時的契合（照那本來演）也算在說話的技能上
    const plus = ud ? this.fxOf(w, 'skill_fit').reduce((n, f) => n + (f.value ?? 0), 0) : 0
    const goalPlus = ud && this.s.goal !== null ? ud.goal_add[this.s.goal] ?? 0 : 0
    let fit: number
    let goal = 0
    let extra: Record<string, unknown>
    let check: ReturnType<typeof makeCheck> | null = null
    if (env) {
      // 外面（scene_talk）給的結果：契合夾在 −5～+10（說話的技能夾在它的表的範圍）、目的的進度夾在 0～+20，不擲檢定
      const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.trunc(v) : 0)
      fit = this.addFit(clamp(n(env.fit), ud?.talk_fit ? lo : TALK_ENV_FIT[0], ud?.talk_fit ? hi : TALK_ENV_FIT[1]) + plus, w, x)
      if (!this.solo && this.isPc(w) && this.s.goal !== null && this.s.goal_progress !== null) {
        goal = clamp(n(env.goal), 0, 20) + goalPlus
        this.s.goal_progress = Math.min(100, this.s.goal_progress + goal)
      }
      extra = { source: 'env', ...(typeof env.agree === 'boolean' ? { agree: env.agree } : {}) }
    } else {
      check = this.talkCheck(w)
      fit = this.addFit(table[check.degree] + plus, w, x)
      if (!this.solo && this.isPc(w) && this.s.goal !== null && this.s.goal_progress !== null) {
        goal = Math.min(20, mine.talk_goal[check.degree]) + goalPlus
        this.s.goal_progress = Math.min(100, this.s.goal_progress + goal)
      }
      extra = { degree: check.degree }
    }
    if (!this.solo) {
      const r = this.pairFor(w, { mine: [...TALK_PARTS], theirs: this.partsOf(t), tag: null }, input.pick, true, t)
      if (!('reasons' in r) && !this.ended && this.inCircle(t) && this.inCircle(w)) this.addLink(w, t, 'talk', 'talk', '說話', r, { my_load: 0, their_load: 0, fit: 0 })
    }
    // 主角說話的原文（FIX-scene-said）：收進那一句與那一拍（said），也是這一步報告的 input；對方說話不收
    const said = this.isPc(w) ? saidText(input.text) : undefined
    if (said !== undefined) this.said = said
    const fx = ud && !this.ended ? this.applyFx(w, ud.effect, this.solo ? null : t, skill!.tag !== undefined ? { pick: skill!.tag } : {}) : {}
    // 單人：對看著的人說，契合的變化就是節奏的變化（報告的 data 用 pace）
    const what = skill ? `「${skill.name}」` : '幾句話'
    this.line(w, this.solo ? `你對看著的人說了${what}。` : this.isPc(w) ? `你對${this.name(t)}說了${what}。` : `${this.name(w)}開口說了${what}。`, 'talk', {
      ...(this.solo ? { pace: fit } : { to: t, fit, goal }), ...extra, ...(skill ? { id: skill.id, ...fx, ...(skill.tag !== undefined ? { tag: skill.tag } : {}) } : {}),
    }, said)
    if (check) this.beats[this.beats.length - 1]!.roll = check
    // 被動「說話時」（用這個聲音叫你：戴著 SKIN 時對方感載 +1d6）
    if (!this.solo) {
      this.fire(w, 'talk', t)
      // 被動「別人說話時」（0kn-S5 heard；監聽頸圈）：這一圈別的每個人，各以說話的人為對象
      for (const x of this.activeOthers(w)) this.fire(x, 'heard', w)
    }
  }

  /**
   * 身為起手的人拿到上位（體位沒有上位時，第一個位置）；其餘的位置照座位的順序分給其他還在的人。
   * 兩個人時就是起手的人上位、另一個人下位；三、四人時位置照 roles 的順序分。
   */
  assignRoles(pos: PositionEntry, w: ActorId): Record<ActorId, string> {
    const upper = pos.roles.find((r) => r.upper) ?? pos.roles[0]!
    const rest = pos.roles.filter((r) => r.id !== upper.id)
    const out: Record<ActorId, string> = { [w]: upper.id }
    this.activeIds().filter((id) => id !== w).forEach((id, i) => {
      out[id] = rest[i]?.id ?? rest[rest.length - 1]?.id ?? upper.id
    })
    return out
  }

  /** 換進一個體位（開場也走這裡，不花行動點）：位置、標籤的契合、用過的體位。連接由呼叫的人處理。 */
  enter(position: PositionEntry, w: ActorId): void {
    this.s.position = position.id
    this.s.roles = this.assignRoles(position, w)
    if (!this.s.used_positions.includes(position.id)) this.s.used_positions.push(position.id)
    if (position.tag) {
      let any = false
      for (const who of this.activeIds()) {
        if (hasTendencyTag(this.actor(who), position.tag)) {
          any = true
          // 有標籤的主角讓他和每個人的契合都加；有標籤的別人讓他和主角的那一份加
          if (this.isPc(who)) for (const x of this.activeOthers(who)) this.addFit(this.rulesFor(who).position_tag_fit, who, x)
          else this.addFit(this.rulesFor(who).position_tag_fit, who, who)
        }
      }
      if (any && !this.s.touched.includes(position.tag)) this.s.touched.push(position.tag)
    }
  }

  /** 單人換進一個姿勢（開場也走這裡，不花行動點）：姿勢、用過的姿勢。連接由呼叫的人處理。 */
  enterPose(pose: SoloPose): void {
    this.s.position = pose.id
    this.s.roles = {}
    if (!this.s.used_positions.includes(pose.id)) this.s.used_positions.push(pose.id)
  }

  private switchTo(w: ActorId, id: string): void {
    // 共鳴：這一場前幾次切換體位不花行動點（M4-nightclass）；反應「換我在上面」給的那一次先用
    const grant = this.seat(w).free_grant ?? 0
    if (grant > 0 && !this.solo) {
      const seat = this.seat(w)
      if (grant > 1) seat.free_grant = grant - 1
      else delete seat.free_grant
    } else if (this.freeSwitch(w)) {
      const seat = this.seat(w)
      seat.free_used = (seat.free_used ?? 0) + 1
    } else this.spend(w, this.rulesFor(w).cost.switch)
    // 共鳴 keep_extra_links：切換時，有這個共鳴的人用多出來的部位（尾、觸手、加裝）建立的連接不重置
    // 掛載（0kn-S4）換體位不斷
    const kept = this.s.links.filter((l) => l.mount === true || (this.res[l.by]?.keep_extra_links === true && !(BASE_PARTS as readonly string[]).includes(l.mine)))
    if (this.solo) {
      const pose = this.poses.find((x) => x.id === id)!
      const old = this.s.links.filter((l) => !kept.includes(l))
      this.s.links = [...kept]
      this.noteBreaks(old)
      this.enterPose(pose)
      this.line(w, `${this.isPc(w) ? '你' : this.name(w)}換成${pose.name}，重新找位置${kept.length > 0 ? '；多出來的部位還連著' : ''}。`, 'switch', { position: id, ...(kept.length > 0 ? { kept: kept.length } : {}) })
      if (this.s.mode === 'simple') this.relink(old)
      return
    }
    const next = this.k.content.require<PositionEntry>(POSITION_KIND, id)
    const old = this.s.links.filter((l) => !kept.includes(l))
    this.s.links = [...kept]
    this.noteBreaks(old)
    this.enter(next, w)
    this.line(w, `${this.isPc(w) ? '你' : this.name(w)}換成${next.name}，重新找位置${kept.length > 0 ? '；多出來的部位還連著' : ''}。`, 'switch', { position: id, ...(kept.length > 0 ? { kept: kept.length } : {}) })
    if (this.s.mode === 'simple') this.relink(old)
  }

  // ---- 多人：失神退出、人數變了自動換體位、換圈、叫人 ----

  /**
   * 人數變了、現在的體位對不上時自動換到一個對得上的（不花行動點、連接重置）：照 defaultPosition（全圈都會的優先，其次主角會的，再其次任何一個這個人數的；不看誰會不會）。
   * 這一圈只剩一個人（主角）時什麼都不做。
   */
  reposition(): void {
    const ids = this.activeIds()
    if (ids.length < 2) return
    const w = this.decider()
    const next = this.positionFor(ids)
    this.noteBreaks(this.s.links.filter((l) => !l.mount))
    this.s.links = this.s.links.filter((l) => l.mount)
    if (next) this.enter(next, w)
    else this.s.roles = {}
  }

  /** 一個人失神退出這一圈：他的連接斷掉、位置空出來；剩下的人繼續。一個別人都不剩而且沒地方去時，場景結束。 */
  exit(id: ActorId): void {
    const seat = this.seat(id)
    seat.out = true
    // 掛載不斷（0kn-S4）：戴的人退出了，東西還掛在他身上
    this.noteBreaks(this.s.links.filter((l) => !l.mount && l.by === id && l.to !== id))
    this.s.links = this.s.links.filter((l) => l.mount || (l.by !== id && l.to !== id))
    delete this.s.roles[id]
    if (this.activeOthers(this.s.pc).length === 0) {
      if (this.joinable().length === 0) this.ended = 'partner_out'
      return
    }
    this.reposition()
  }

  /** 新的一圈（不展開）的 id。 */
  private newCircleId(): string {
    let n = this.s.circles.length + 1
    while (this.s.circles.some((c) => c.id === `c${n}`)) n += 1
    return `c${n}`
  }

  /** 一個新的座位（行動點滿、檔位照他的上限）。 */
  private newSeat(id: ActorId, climax: number): Seat {
    const gear = startGear(this.gearCap[id]!)
    return { id, ap: this.apMax[id]!, gear, max_gear: gear, shifted: false, sink_gain: 0, climax, received: 0, teased: false, restrained: false }
  }

  /** 主角對一個人從頭開始：契合 fit_start、主動權照開場的公式；「第一次」的記號照舊的（沒有舊的看性經歷）。 */
  private freshPair(x: ActorId): PairRec {
    const old = this.s.pairs[x]
    return {
      fit: openingFit(this.k, this.state, { pc: this.s.pc, partner: x, nature: this.s.nature, role: this.s.role, layer: this.s.layer }),
      init: openingInit(this.k, this.state, { pc: this.s.pc, partner: x, nature: this.s.nature, role: this.s.role, layer: this.s.layer }),
      first: old ? old.first : sexRecordOf(this.actor(this.s.pc)).people[x] === undefined,
    }
  }

  /** 換圈（P36）：原本這一圈收成不展開的圈（契合取他們對主角契合的平均），目標的圈展開，連接全部重置。 */
  private moveCircle(circle: string): void {
    const s = this.s
    this.spend(s.pc, this.rulesFor(s.pc).cost.move_circle)
    const target = s.circles.find((c) => c.id === circle)!
    const members = [...target.people]
    const left = this.activeOthers(s.pc)
    const outs = s.seats.filter((x) => x.out).map((x) => x.id)
    const leftNames = left.map((id) => this.name(id))
    if (left.length + outs.length > 0) {
      const fits = left.map((id) => s.pairs[id]?.fit ?? this.rules.other_circle.fit_start)
      s.circles.push({
        id: this.newCircleId(), people: left,
        fit: fits.length > 0 ? Math.round(fits.reduce((a, b) => a + b, 0) / fits.length) : this.rules.other_circle.fit_start,
        climax: Object.fromEntries(left.map((id) => [id, this.seat(id).climax])), line: '', ...(outs.length > 0 ? { out: outs } : {}),
      })
    }
    s.circles = s.circles.filter((c) => c.id !== circle)
    const pcSeat = this.seat(s.pc)
    s.seats = [pcSeat, ...members.map((id) => this.newSeat(id, target.climax[id] ?? 0))]
    for (const id of members) s.pairs[id] = this.freshPair(id)
    s.links = s.links.filter((l) => l.mount)
    this.line(s.pc, `你離開${leftNames.length > 0 ? leftNames.join('、') : '這一圈'}，走向${members.map((id) => this.name(id)).join('、')}，重新找位置。`, 'move_circle', { circle, people: members })
    this.reposition()
    this.attachCarried(members)
  }

  /** 叫人過來：主角對這一圈每個人的主動權都在 50 以上直接成功，否則擲一次說話的檢定（有 scene_talk 的結果就看它的 agree）。成功的話他離開他的圈、加入這一圈。 */
  private call(who: ActorId): void {
    const s = this.s
    this.spend(s.pc, this.rulesFor(s.pc).cost.call)
    const circle = s.circles.find((c) => c.people.includes(who))!
    const sure = this.activeOthers(s.pc).every((x) => (s.pairs[x]?.init ?? 50) >= 50)
    let ok: boolean
    let degree: string | undefined
    let check: ReturnType<typeof makeCheck> | null = null
    // 搖鈴（0kn-S5 call_free）：背包裡有這種道具、它的 needs 對被叫的人成立：不用說話檢定
    const bell = sure ? undefined : this.freeCallItem(who)
    if (sure) ok = true
    else if (bell) ok = true
    else if (typeof this.talkEnv?.[s.pc]?.agree === 'boolean') ok = this.talkEnv[s.pc]!.agree!
    else {
      check = this.talkCheck(s.pc)
      degree = check.degree
      ok = check.degree === 'success' || check.degree === 'critical'
    }
    if (!ok) {
      this.line(s.pc, `你想把${this.name(who)}叫過來，他沒有理你。`, 'call', { who, ok: false, ...(degree ? { degree } : {}) })
      if (check) this.beats[this.beats.length - 1]!.roll = check
      return
    }
    circle.people = circle.people.filter((x) => x !== who)
    const climax = circle.climax[who] ?? 0
    delete circle.climax[who]
    s.seats.push(this.newSeat(who, climax))
    s.pairs[who] = this.freshPair(who)
    this.noteBreaks(s.links.filter((l) => !l.mount))
    s.links = s.links.filter((l) => l.mount)
    this.line(s.pc, bell ? `你搖了「${bell.name}」，${this.name(who)}就過來了，重新找位置。` : `你把${this.name(who)}叫了過來，重新找位置。`, 'call', { who, ok: true, ...(degree ? { degree } : {}), ...(bell ? { bell: bell.id } : {}) })
    if (check) this.beats[this.beats.length - 1]!.roll = check
    this.reposition()
    this.attachCarried([who])
  }

  /** 換檔：0 點、每回合一次、只能在自己的回合（blocks 管）。 */
  private shiftTo(w: ActorId, gear: SyncGear): void {
    const seat = this.seat(w)
    const from = seat.gear
    seat.gear = gear
    seat.shifted = true
    if (gearIndexOf(gear) > gearIndexOf(seat.max_gear)) seat.max_gear = gear
    const name = `${this.sync.gears[gear].name}檔`
    this.line(w, this.isPc(w) ? `你換到${name}。` : `${this.name(w)}換到${name}。`, 'gear', { from, to: gear })
  }

  /** 這個人的回合交出去：主角交給第一個還在的別人；別人交回主角。沒有別人可以交（這一圈只剩主角）就直接做這一回合的結算。 */
  passTurn(w: ActorId): void {
    if (!this.isPc(w)) {
      this.s.turn = this.s.pc
      return
    }
    const first = this.activeOthers(this.s.pc)[0]
    if (first !== undefined) this.s.turn = first
    else this.settleRound()
  }

  /** 做一個行動（blocks 已經看過）。stop 與 end_turn 只改狀態。 */
  perform(w: ActorId, input: SceneInput): void {
    const t0 = this.trace.length
    this.performInner(w, input)
    this.flushBreaks()
    this.mainFirst(t0)
  }

  /**
   * 這個行動自己的那一句排在它引出的後果前面（0i8）：用出去的那一下先結算感載，「達到了頂點」「失神了」是在算的時候寫下的，
   * 行動本身的句子（「你用…做了…」）最後才寫，從上往下讀就像頂點發生在動作之前。把主句挪到第一個後果的位置；兩邊（整場每回合一句、這一步的拍子）都挪。
   */
  private mainFirst(from: number): void {
    const effect = (tag: string | undefined): boolean => tag === 'climax' || tag === 'out'
    const t = this.trace.slice(from)
    const first = t.findIndex((x) => effect(x.tag))
    if (first < 0) return
    let main = -1
    for (let i = t.length - 1; i > first; i--) {
      const x = t[i]!
      if (x.inLines && !effect(x.tag) && x.tag !== 'night.reaction' && x.tag !== 'night.take_switch') { main = i; break }
    }
    if (main < 0) return
    // 拍子：主句挪到第一個後果那一拍的位置
    const bFirst = t[first]!.beat
    const bMain = t[main]!.beat
    const [mb] = this.beats.splice(bMain, 1)
    this.beats.splice(bFirst, 0, mb!)
    // 整場的每一句：尾端一一對應（後來才寫的句子在後面），數「在它後面還有幾句」找位置
    const after = (i: number): number => t.slice(i + 1).filter((x) => x.inLines).length
    const lines = this.s.lines
    const lMain = lines.length - 1 - after(main)
    let lFirst = first
    while (lFirst < main && !t[lFirst]!.inLines) lFirst++
    const lf = lines.length - 1 - after(lFirst)
    if (lf >= 0 && lMain > lf) {
      const [ml] = lines.splice(lMain, 1)
      lines.splice(lf, 0, ml!)
    }
    // 這一步整理過了：後果的記號拿掉，外層的 perform（巢狀呼叫）不再挪第二次
    for (const x of this.trace.slice(from)) if (effect(x.tag)) delete x.tag
  }

  private performInner(w: ActorId, input: SceneInput): void {
    switch (input.kind) {
      case 'dominate': case 'yield': case 'tease': {
        // 結算要看主導與迎合各用了幾次（橋參數落在哪一項）
        if (input.kind !== 'tease') {
          const seat = this.s.seats.find((x) => x.id === w)
          if (seat) seat[input.kind === 'dominate' ? 'dom_used' : 'yield_used'] = (seat[input.kind === 'dominate' ? 'dom_used' : 'yield_used'] ?? 0) + 1
        }
        const to = input.target !== undefined ? [input.target] : this.contactWith(w)
        // 挑逗和誰都沒有接觸：隔空撩撥引擎挑的那一個（SC-contact）
        return this.basic(w, to.length > 0 || input.kind !== 'tease' ? to : [this.autoTarget(w, input)], input.kind)
      }
      case 'restrain': return this.restrain(w)
      case 'dress': return this.dress(w)
      case 'once': return this.once(w, this.target(w, input), input)
      case 'faster': case 'slower': return this.tempo(w, input.kind)
      case 'react_switch': return this.reactSwitch(w, input.id, sceneDefOf(this.k, 'skill', input.id, this.actor(w))?.name ?? input.id)
      case 'skill': {
        // 夜課技能的用法（M7-night-skills）：說話、主動、道具、姿態各走自己的；連接照舊
        const ud = sceneDefOf(this.k, 'skill', input.id, this.actor(w))?.def.ud
        if (ud) return this.night(w, input, ud)
        return this.use(w, this.solo ? w : this.target(w, input), input.kind, input.id, input.pick)
      }
      case 'item': {
        if (input.target !== undefined && this.remoteOk(input.id, input.target)) return this.remote(w, input.target, input.id)
        // 不建立連接的用法（use: item、active；0kn-S2）照夜課的 night
        const ud = sceneDefOf(this.k, 'item', input.id)?.def.ud
        if (ud) return this.night(w, input, ud)
        return this.use(w, this.solo ? w : this.target(w, input), input.kind, input.id, input.pick)
      }
      case 'unstate': return this.unstate(w, input)
      case 'talk': return this.talk(w, this.solo ? w : this.target(w, input), input)
      case 'switch': {
        // 反應「換我在上面」（對方要切換體位時）：反應的人主動權加，加完到 50 以上這一次改由他選（這一次不換、他拿到一次不花行動點的切換）
        if (!this.solo) {
          const r = this.react('their_switch', this.activeOthers(w), w)
          if (r) {
            this.applyFx(r.who, r.fx, w)
            const x = this.pairIdOf(r.who, w)
            const mine = x === null ? 0 : this.isPc(r.who) ? this.s.pairs[x]!.init : 100 - this.s.pairs[x]!.init
            if (r.fx.take_switch && mine >= 50 && !this.ended) {
              this.spend(w, costOf(this, input, w))
              const seat = this.seat(r.who)
              seat.free_grant = (seat.free_grant ?? 0) + 1
              this.line(r.who, this.isPc(r.who) ? `你把${this.name(w)}壓了回去：這一次的體位由你選。` : `${this.name(r.who)}把你壓了回去：這一次的體位由他選。`, 'night.take_switch', { from: w })
              return
            }
          }
        }
        return this.switchTo(w, input.position)
      }
      case 'gear': return this.shiftTo(w, input.gear)
      case 'move_circle': return this.moveCircle(input.circle)
      case 'call': return this.call(input.who)
      case 'stop':
        this.line(w, '你停了下來。', 'stop')
        this.ended = 'stop'
        return
      case 'end_turn':
        this.line(w, this.isPc(w) ? '你等著對方。' : `${this.name(w)}等著。`, 'end_turn')
        this.passTurn(w)
        return
    }
  }

  // ---- NPC 的一步（LEWD_SYSTEM 3.5 節；工單第 6 點） ----

  /** 這個位置對他有利的程度：自己受到的倍率越低越好、在上位、有他喜歡的標籤。 */
  private posScore(w: ActorId, pos: PositionEntry, role: string): number {
    const r = pos.roles.find((x) => x.id === role)
    return -(pos.mult[role] ?? 1) + (r?.upper ? 0.5 : 0) + (pos.tag && hasTendencyTag(this.actor(w), pos.tag) ? 0.5 : 0)
  }

  private weighted<T>(items: T[], weight: (x: T) => number): T {
    const ws = items.map((x) => Math.max(0, weight(x)))
    const total = ws.reduce((a, b) => a + b, 0)
    if (total <= 0) return items[0]!
    let r = this.dice.int(1, total)
    for (let i = 0; i < items.length; i++) {
      r -= ws[i]!
      if (r <= 0) return items[i]!
    }
    return items[items.length - 1]!
  }

  /**
   * NPC 的回合開頭（每回合第一次）：換不換檔走規則、不呼叫 AI——感載到上限的七成以上退一檔，否則維持。
   * want 是外面（scene_turn 的 AI）建議的檔位：照樣要過 blocks（上限、每回合一次），不合規就當沒給。
   */
  npcTurnStart(w: ActorId, want?: SyncGear): void {
    const s = this.s
    if (s.turn_began) return
    s.turn_began = true
    const seat = this.seat(w)
    let to: SyncGear = seat.gear
    if (want !== undefined && isSyncGear(want)) to = want
    else if (this.load[w]! >= this.rules.partner_gear_down_at * this.loadMax[w]!) to = SYNC_GEARS[Math.max(0, gearIndexOf(seat.gear) - 1)]!
    if (to !== seat.gear && this.blocks(w, { kind: 'gear', gear: to }).length === 0) this.perform(w, { kind: 'gear', gear: to })
  }

  /**
   * 這個人這一步做什麼（照規則挑）：主動權在他手上而且有更有利的體位就換；自己的感載高就克制（每回合一次）；
   * 還沒有連接就用自己的技能或說話建立一條；否則照性質在主導、迎合、挑逗裡加權抽。沒有可做的（行動點用完）是 null：他的回合結束。
   */
  choiceFor(w: ActorId): SceneInput | null {
    const s = this.s
    const ok = (i: SceneInput): boolean => this.blocks(w, i).length === 0
    if (this.decider() === w && this.seat(w).ap >= costOf(this, { kind: 'switch', position: s.position }, w)) {
      const now = this.posScore(w, this.pos, s.roles[w] ?? '')
      let best: { id: string; score: number } | null = null
      for (const p of switchablePositions(this.k, this.state, w, this.activeIds().length, this.isPc(w))) {
        if (p.id === s.position) continue
        const sc = this.posScore(w, p, this.assignRoles(p, w)[w] ?? '')
        if (sc > now + 1e-9 && (!best || sc > best.score + 1e-9) && ok({ kind: 'switch', position: p.id })) best = { id: p.id, score: sc }
      }
      if (best) return { kind: 'switch', position: best.id }
    }
    if (this.load[w]! >= this.rules.partner_restrain_at * this.loadMax[w]! && !this.seat(w).restrained && ok({ kind: 'restrain' })) return { kind: 'restrain' }
    // 3～5（SC-contact；LEWD_SYSTEM 3.5 節第五點「對方的一步」；dev/adr/0080 第四節）。非連接的用法（姿態、主動、說話以外的）交給外面（AI 的 scene_turn）
    const pc = s.pc
    const conn = this.rules.partner_connect
    const weights = this.rules.partner_weights[s.nature as PairNature] ?? this.rules.partner_weights.mutual
    if (!this.isPc(w) && this.inCircle(pc) && !this.hasContact(w, pc)) {
      // 3：輪到他接——主動權在他手上（這一對的 init < 50；看做決定那一刻的）時第 lead_round 回合起，不在時第 follow_round 回合起
      const lead = (s.pairs[w]?.init ?? 50) < 50
      if (s.round >= (lead ? conn.lead_round : conn.follow_round)) {
        const list = this.connectOptions(w, pc)
        if (list.length > 0) return { kind: 'skill', id: this.weighted(list, (x) => x.weight).id, target: pc }
      }
      // 4：等，每回合只等一次（座位的 waited 記回合）：隔空撩撥，做不到就說話；都做不到或這一回合等過了，交出回合
      const seat = this.seat(w)
      if (seat.waited === s.round) return null
      seat.waited = s.round
      if (ok({ kind: 'tease', target: pc })) return { kind: 'tease', target: pc }
      if (ok({ kind: 'talk', target: pc })) return { kind: 'talk', target: pc }
      return null
    }
    // 5：已接觸——主導、迎合、挑逗照舊只放做得到的；再接一條（connect）放在最後，舊的三個的骰面範圍不變
    const cands: Array<'dominate' | 'yield' | 'tease' | 'connect'> = (['dominate', 'yield', 'tease'] as const).filter((kind) => ok({ kind }))
    const own = s.links.filter((l) => l.by === w && l.kind !== 'talk' && !l.mount).length
    const more = !this.isPc(w) && this.inCircle(pc) && own < conn.max_own ? this.connectOptions(w, pc).filter((x) => own + x.count <= conn.max_own) : []
    if (more.length > 0 && weights.connect > 0) cands.push('connect')
    if (cands.length === 0) return null
    const kind = this.weighted(cands, (x) => weights[x])
    return kind === 'connect' ? { kind: 'skill', id: this.weighted(more, (x) => x.weight).id, target: pc } : { kind }
  }

  /**
   * w 現在能用來碰 to 的接法（SC-contact；dev/adr/0080 第四節「能用的接法」），照 knownSkills 的順序，不擲骰：
   * 會的、連接用法（def.use 沒寫）的技能；權重（基本接觸 partner_connect.basic、學來的 learned）大於 0；blocks 是空的；
   * 自動挑出來的那一組部位不會中斷任何接觸的連接（中斷說話的連接可以）。count：一次建立幾條（second、targets 2 算 2）。
   */
  private connectOptions(w: ActorId, to: ActorId): Array<{ id: string; weight: number; count: number }> {
    const conn = this.rules.partner_connect
    const out: Array<{ id: string; weight: number; count: number }> = []
    for (const id of knownSkills(this.k, this.state, w)) {
      const info = sceneDefOf(this.k, 'skill', id, this.actor(w))
      if (!info || info.def.use !== undefined) continue
      const weight = isBasicContact(id) ? conn.basic : conn.learned
      if (weight <= 0) continue
      if (this.blocks(w, { kind: 'skill', id, target: to }).length > 0) continue
      const cand = candOf(info.def, info.tag)
      if (!cand) continue
      const pair = this.pairFor(w, cand, undefined, true, to)
      if ('reasons' in pair) continue
      if (this.breakingLinks(w, to, pair, cand.double === true).some((l) => l.kind !== 'talk')) continue
      out.push({ id, weight, count: info.def.second || info.def.targets === 2 ? 2 : 1 })
    }
    return out
  }

  /**
   * 外面（scene_turn 的 AI）給這個人的一串行動：照順序一個一個驗（行動點夠、有主動權才能切換體位、部位空著或照連接的規則中斷、標籤技能要有標籤、玩家的體位要會（NPC 不看，0cp）、needs），
   * 合規的就做；第一個不合規的連同後面的全部丟掉（不能是 stop）。回傳做了幾個、丟了幾個與第一個不合規的原因。
   */
  performMoves(w: ActorId, moves: readonly unknown[]): { done: number; dropped: number; reason: string | null } {
    let done = 0
    let dropped = 0
    let reason: string | null = null
    const list = moves.slice(0, MAX_MOVES)
    for (let i = 0; i < list.length; i++) {
      if (this.ended) break
      const m = list[i]
      let bad: string[] = []
      const fmt = inputProblem(m)
      if (fmt) bad = [fmt]
      else if ((m as SceneInput).kind === 'stop') bad = ['不能選「停下」：場景由玩家結束。']
      else bad = this.blocks(w, m as SceneInput)
      if (bad.length > 0) {
        dropped = moves.length - i
        reason = bad.join('')
        break
      }
      this.perform(w, m as SceneInput)
      done += 1
    }
    if (reason === null && !this.ended && moves.length > MAX_MOVES) {
      dropped = moves.length - MAX_MOVES
      reason = `一步最多收 ${MAX_MOVES} 個行動。`
    }
    return { done, dropped, reason }
  }

  // ---- 每回合的結算 ----

  /**
   * NPC 的回合做完：每條連接自動生效一次（克制的那一方減半）→ 上位的人推主動權 → 感載自然消退 → 目的（拖住）→ 強制結束的檢查 →
   * 新的一回合：每個人回行動點、克制解除、輪到主角。
   */
  settleRound(): void {
    this.settling = true
    try {
      this.settleRoundInner()
    } finally {
      this.settling = false
    }
    this.flushBreaks()
  }

  private settleRoundInner(): void {
    const s = this.s
    // 克制：這回合連接的自動效果對自己減半；咬牙忍住（restrain_full）那一回合完全不生效
    const half = (w: ActorId, n: number): number => (n > 0 && this.seat(w).restrained ? (this.seat(w).restrain_full === s.round ? 0 : Math.round(n * 0.5)) : n)
    // 單人：這一回合有沒有任何連接（姿勢自己帶的那一條也算）；沒有，節奏就掉
    const hadLink = s.links.length > 0 || this.pose?.upkeep?.link === true
    for (const l of [...s.links]) {
      if (this.ended) return
      // 這一條在這一輪裡已經因為有人失神退出而斷掉了
      if (!s.links.some((x) => x.id === l.id)) continue
      // 掛載（0kn-S4）：戴的人不在這一圈就先睡著；放的人不在這一圈，掛著的東西自己的那一份算在戴的人身上
      if (l.mount && !this.inCircle(l.to)) continue
      const by = l.mount && !this.inCircle(l.by) ? l.to : l.by
      this.ctx = this.ctxOf(by, l.to)
      // 部位的加成與說話的連接多的骰（bonus；M7-night-skills）
      const dd = this.linkDice(l)
      const their = rollDie(this.dice, dd.their) + (l.bonus ? this.rollAll(l.bonus) : 0)
      const mine = rollDie(this.dice, dd.my)
      this.applyLoad(l.to, half(l.to, their), by, l.theirs)
      this.applyLoad(by, half(by, mine), by, by === l.to ? undefined : l.mine)
      if (l.link.fit) this.addFit(l.link.fit, by, this.ctx ?? undefined)
    }
    this.ctx = null
    if (this.ended) return
    this.perRound()
    if (this.ended) return
    this.stateRound()
    if (this.ended) return
    this.stanceRound()
    if (this.ended) return
    this.positionRound()
    if (this.ended) return
    if (this.solo) {
      this.soloRound(hadLink)
      if (this.ended) return
    }
    // 體位本身推主動權：有上位（或體位寫了 drift）的位置每回合推一次，主角的推他對每個人那一份、別人的推他對主角那一份
    for (const id of this.activeIds()) {
      const role = s.roles[id]
      const d = role === undefined ? 0 : this.pos.drift?.[role] ?? (this.isUpper(id) ? this.pos.initiative_drift ?? this.rulesFor(id).upper_drift : 0)
      if (d === 0) continue
      if (this.isPc(id)) for (const x of this.activeOthers(id)) this.addInit(d, id, x)
      else this.addInit(d, id, id)
    }
    // 感載自然消退：現實是 2 + mod(意志)；內海的基礎是 0、沒有意志的加成，只有衍生數值 net_load_decay（甲板的散熱、技能、藥、調校）才消（CORE_RULES 4.2 節、CYBERSPACE 6.2 節）
    for (const id of this.activeIds()) this.load[id] = Math.max(0, this.load[id]! - this.decayOf(id))
    if (s.goal === 'stall' && s.goal_progress !== null) s.goal_progress = Math.min(100, s.goal_progress + this.rules.goal_stall_per_round)
    this.otherCircles()
    this.beats.push(beat(undefined, `第 ${s.round} 回合結束。`, 'round', { round: s.round }))
    // 單人：節奏掉到 quit_pace 以下而且過了 quit_rounds 回合，自己沒了興致
    if (this.solo && s.round >= this.rules.solo.quit_rounds && (s.pace ?? 0) <= this.rules.solo.quit_pace) {
      this.line(s.pc, '你沒了興致，停了下來。', 'quit')
      this.ended = 'bored'
      return
    }
    const others = this.activeOthers(s.pc)
    if (s.round >= this.rules.quit_rounds && others.length > 0 && others.every((x) => (s.pairs[x]?.fit ?? 100) <= this.rules.quit_fit)) {
      this.line(others[0]!, `${this.name(others[0]!)}說今天就到這裡。`, 'quit')
      this.ended = 'partner_quit'
      return
    }
    // 限回合的場景（setup.max_rounds）：回合數到了就走打斷的流程
    if (s.max_rounds !== undefined && s.round >= s.max_rounds) {
      this.line(s.pc, '被外面的事打斷了。', 'interrupt')
      this.ended = 'interrupted'
      return
    }
    s.round += 1
    for (const seat of s.seats) seat.ap = Math.min(this.apMax[seat.id]!, seat.ap + this.rulesFor(seat.id).ap_regen + (this.gearRule(seat.id).apRegen ?? 0))
    for (const seat of s.seats) {
      seat.restrained = false
      seat.shifted = false
      // 有回合數的效果過期了、次數用完了的拿掉（M7-night-skills）
      if (seat.fx) {
        seat.fx = seat.fx.filter((f) => (f.until === undefined || f.until >= s.round) && (f.uses === undefined || f.uses > 0))
        if (seat.fx.length === 0) delete seat.fx
      }
    }
    s.turn_began = false
    s.turn = s.pc
  }

  // ---- 共鳴每回合的條件式效果（per_round） ----

  /** 一條 if 現在對 w 與 x 這一對成立嗎（x 是對象；單人沒有對象：只有 watched 問得出來）。 */
  private perRoundHolds(w: ActorId, x: ActorId | null, cond: PerRoundEntry['if'][number], tag?: string): boolean {
    const s = this.s
    switch (cond) {
      case 'watched': return watchedNow(this.k, this.state, s) || (!this.solo && this.activeIds().length >= 3)
      case 'bind_link': {
        const want = tag ?? BIND_TAG
        return x !== null && s.links.some((l) => ((l.by === w && l.to === x) || (l.by === x && l.to === w)) && l.kind !== 'talk' && sceneDefOf(this.k, l.kind === 'skill' ? 'skill' : 'item', l.source)?.tag === want)
      }
      case 'init_extreme': {
        const id = x !== null ? this.pairIdOf(w, x) : null
        const v = id !== null ? s.pairs[id]?.init : undefined
        return v !== undefined && (v >= 80 || v <= 20)
      }
      case 'contract_partner': {
        // 契約：主角是持約人時看條件 contract（side: holder、npc 是對象）；主角是契約人時條件沒有寫對象，問不出是誰，所以只認前者
        if (x === null || !this.k.conditions.kinds().includes('contract')) return false
        const holder = this.isPc(w) ? x : this.isPc(x) ? w : null
        return holder !== null && this.k.conditions.test({ kind: 'contract', side: 'holder', npc: holder }, { state: this.state, actor: this.s.pc, stats: this.k.stats, timeRules: this.k.timeRules })
      }
      case 'style_match': return x !== null && styleMatches(this.k, this.state, w, x, s.layer)
    }
  }

  /**
   * 每回合結算：每個人的共鳴 per_round——條件對每一個對象各算一次，成立的對象各吃一次效果：fit 與 init 落在主角那一對上（主動權往這個人那一邊推），
   * load 的 other 落在那個對象、self 每一條只算一次。單人沒有對象：watched 的條件成立時，other 也落在自己身上，契合是節奏。
   */
  private perRound(): void {
    for (const w of this.activeIds()) {
      const res = this.res[w]
      if (!res || res.per_round.length === 0) continue
      for (const e of res.per_round) {
        if (this.ended) return
        const targets: Array<ActorId | null> = this.solo ? [null] : this.activeOthers(w)
        // 場景的條件（when；M7-night-skills）對每一個對象各判斷一次
        const hit = targets.filter((x) => e.if.every((c) => this.perRoundHolds(w, x, c, e.tag)) && this.holds(e.when, w, x ?? undefined))
        if (hit.length === 0) continue
        // 全場都看過來：「有人在看」的效果加倍（watched_x2 還在的回合）
        const x2 = e.if.includes('watched') && this.fxOf(w, 'watched_x2').length > 0 ? 2 : 1
        const f = x2 === 1 ? e.effect : { fit: e.effect.fit * 2, init: e.effect.init * 2, load_self: e.effect.load_self * 2, load_other: e.effect.load_other * 2, ...(e.effect.goal !== undefined ? { goal: e.effect.goal * 2 } : {}) }
        for (const x of hit) {
          if (this.ended) return
          const pairId = x === null ? null : this.pairIdOf(w, x)
          if (f.fit !== 0 && (this.solo || pairId !== null)) this.addFit(f.fit, w, pairId ?? undefined)
          if (f.init !== 0 && pairId !== null) this.addInit(f.init, w, pairId)
          if (f.load_other !== 0) this.hurt(x ?? w, f.load_other, w)
        }
        if (f.load_self !== 0) this.hurt(w, f.load_self, w)
        // 目的的進度（今晚的客人）：只算一次
        let goal = 0
        if (f.goal && this.s.goal_progress !== null && !this.ended) {
          const before = this.s.goal_progress
          this.s.goal_progress = clamp(before + f.goal, 0, 100)
          goal = this.s.goal_progress - before
        }
        this.beats.push(beat(w, this.isPc(w) ? '（夜課的功夫起了作用。）' : `（${this.name(w)}的夜課功夫起了作用。）`, 'resonance', { per_round: e.if, fit: f.fit, init: f.init, load_self: f.load_self, load_other: f.load_other, ...(goal ? { goal } : {}), ...(x2 > 1 ? { doubled: true } : {}) }))
      }
    }
  }

  /**
   * 狀態每回合（0kn-S2；state.per_round）：戴著狀態的人每個狀態各結算一次。fit 落在他和放狀態的人那一對上（放的人不在這一圈或就是他自己：他和這一圈每個別人）；
   * goal 是目的的進度（只算一次）；load 是他自己的感載（正的受到、負的減輕）。if: watched 只在有人在看時算（和共鳴的 per_round 同一個判斷）。
   */
  private stateRound(): void {
    for (const id of this.activeIds()) {
      for (const st of [...this.statesOf(id)]) {
        const r = st.per_round
        if (!r || this.ended) continue
        if (r.if === 'watched' && !this.perRoundHolds(id, null, 'watched')) continue
        const src = this.inCircle(st.by) ? st.by : id
        let fit = 0
        if (r.fit) {
          if (this.solo) fit = this.addFit(r.fit, src)
          else for (const x of src !== id ? [src] : this.activeOthers(id)) {
            const pairId = this.pairIdOf(id, x)
            if (pairId !== null) fit += this.addFit(r.fit, src, pairId)
          }
        }
        const load = r.load ? this.applyLoad(id, r.load, src) : 0
        let goal = 0
        if (r.goal && this.s.goal_progress !== null && !this.ended) {
          const before = this.s.goal_progress
          this.s.goal_progress = clamp(before + r.goal, 0, 100)
          goal = this.s.goal_progress - before
        }
        this.beats.push(beat(id, `（「${this.stateName(st)}」：${this.isPc(id) ? '你' : this.name(id)}身上的狀態每回合起了作用。）`, 'state.per_round', { state: st.id, ...(fit ? { fit } : {}), ...(load ? { load } : {}), ...(goal ? { goal } : {}) }))
      }
    }
  }

  /** 姿態每回合（聽你擺佈）：開著的人主動權漂移（對每個別人）、連著他的每個人契合。 */
  private stanceRound(): void {
    for (const id of this.activeIds()) {
      for (const st of this.stancesOf(id)) {
        if (this.ended) return
        const d = st.def.init_drift
        if (d && !this.solo) {
          if (this.isPc(id)) for (const x of this.activeOthers(id)) this.addInit(d, id, x)
          else this.addInit(d, id, id)
        }
        if (st.def.linked_fit) for (const x of this.contactWith(id)) this.addFit(st.def.linked_fit, id, this.pairIdOf(id, x) ?? undefined)
      }
    }
  }

  /** 體位的每回合（M7-night-skills，AUD-S9：膝上的上位契合 +1、抱起來的 A 自己感載 +1）：照這個人的位置。 */
  private positionRound(): void {
    const pr = this.solo ? undefined : this.pos.per_round
    if (!pr) return
    for (const id of this.activeIds()) {
      const role = this.s.roles[id]
      const e = role === undefined ? undefined : pr[role]
      if (!e || this.ended) continue
      if (e.fit) {
        if (this.isPc(id)) for (const x of this.activeOthers(id)) this.addFit(e.fit, id, x)
        else this.addFit(e.fit, id, id)
      }
      if (e.load) this.applyLoad(id, e.load, id)
      this.beats.push(beat(id, `（${this.pos.name}：${this.isPc(id) ? '你' : this.name(id)}的位置每回合${e.fit ? `契合 ${e.fit > 0 ? '+' : ''}${e.fit}` : ''}${e.fit && e.load ? '、' : ''}${e.load ? `感載 ${e.load > 0 ? '+' : ''}${e.load}` : ''}。）`, 'position.per_round', { role: role!, ...(e.fit ? { fit: e.fit } : {}), ...(e.load ? { load: e.load } : {}) }))
    }
  }

  /**
   * 單人每回合的節奏（姿勢的每回合固定值、連著的部位的節奏加成、沒有連接就掉）。連接自己的自動效果已經先算過。
   * 姿勢的 upkeep.load 是自己的感載（可能就高潮了）。
   */
  private soloRound(hadLink: boolean): void {
    const pose = this.pose
    const pc = this.s.pc
    if (pose?.upkeep?.load !== undefined) this.hurt(pc, rollDie(this.dice, parseDie(pose.upkeep.load) ?? NO_DIE), pc)
    if (this.ended) return
    // 跪姿：前後兩條連接都在（姿勢的 both_links.parts 每一個部位都有連接）時，自己的感載另外加一顆骰（LEWD 3.5 節第九點）
    const both = pose?.both_links
    if (both && both.parts.every((part) => this.s.links.some((l) => (!l.mount && l.mine === part) || l.theirs === part))) {
      const n = rollDie(this.dice, parseDie(both.load) ?? NO_DIE)
      this.hurt(pc, n, pc)
      this.beats.push(beat(pc, `私處與後庭都被連著，這一回合自己的感載多了 ${n} 點。`, 'solo.both_links', { load: n, pose: pose!.id }))
      if (this.ended) return
    }
    if (pose?.upkeep?.pace) this.addFit(pose.upkeep.pace, pc)
    for (const [part, n] of Object.entries(pose?.link_pace ?? {})) {
      if (this.s.links.some((l) => (!l.mount && l.mine === part) || l.theirs === part)) this.addFit(n, pc)
    }
    if (!hadLink) {
      const lost = this.dropPace(this.rules.solo.idle_drop)
      this.beats.push(beat(pc, '這一回合沒有任何連接，節奏掉了。', 'pace', { pace: this.s.pace, lost }))
    }
  }

  /** 別的圈（P35）：每圈每回合契合 + fit_die（圈裡的人有共同的標籤再 + tag_bonus）、每個人感載 + load_die（照他的敏感度與餘韻）、高潮照算（失神的退出）；每圈一行字。 */
  /** 不展開的圈裡一個人受到一筆感載（骰出來的原始值，照他的敏感度與餘韻換算）：滿了就高潮、疊餘韻，餘韻也滿了就失神退出這一圈。 */
  private circleHit(c: CircleRec, id: ActorId, raw: number): void {
    this.load[id] = this.load[id]! + Math.round(raw * (this.rules.load_base + this.sens[id]! / this.rules.load_div) * (1 + this.rulesFor(id).glow_bonus * this.glow[id]!))
    while (this.load[id]! >= this.loadMax[id]! && c.people.includes(id)) {
      this.load[id] = 0
      if (this.glow[id]! >= this.glowMax[id]!) {
        c.people = c.people.filter((x) => x !== id)
        c.out = [...(c.out ?? []), id]
      } else {
        this.glow[id] = this.glow[id]! + 1
        c.climax[id] = (c.climax[id] ?? 0) + 1
      }
    }
  }

  private otherCircles(): void {
    const oc = this.rules.other_circle
    const fitDie = parseDie(oc.fit_die) ?? NO_DIE
    const loadDie = parseDie(oc.load_die) ?? NO_DIE
    for (const c of this.s.circles) {
      if (c.people.length < 2) {
        c.line = ''
        continue
      }
      const tags = tendencyTagIds(this.actor(c.people[0]!)).filter((t) => c.people.every((id) => hasTendencyTag(this.actor(id), t)))
      c.fit = clamp(c.fit + rollDie(this.dice, fitDie) + (tags.length > 0 ? oc.tag_bonus : 0), 0, 100)
      for (const id of [...c.people]) this.circleHit(c, id, rollDie(this.dice, loadDie))
      const names = c.people.map((id) => this.name(id))
      const who = names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join('、')}和${names[names.length - 1]}`
      c.line = names.length < 2 ? '' : c.fit < 30 ? `${who}那一邊還在慢慢熟悉。` : c.fit < 60 ? `${who}那一邊越來越熱絡。` : `${who}那一邊已經難分難捨。`
      if (c.line) this.beats.push(beat(undefined, c.line, 'circle', { circle: c.id, fit: c.fit, people: [...c.people] }))
    }
  }

  // ---- 預覽 ----

  /**
   * 單人的預覽：沒有對方，target_load 一律是 null；my_load 是自己受到的（技能與道具：原本給對方的那一份），fit 是節奏的變化，init 是 0。
   */
  private previewSolo(w: ActorId, input: SceneInput): Preview {
    const seat = this.seat(w)
    const load = (d: Die, part?: string): PreviewLoad | null => {
      if (isNoDie(d)) return null
      const extra = seat.teased && dieHasDice(d) ? 1 : 0
      const r = dieRange(d, extra)
      const m = r.avg > 0 ? (this.rules.load_base + this.sensAt(w, part) / this.rules.load_div) * this.mult(w) * this.boost(w) * this.gearMult(w) : 1
      return { dice: dieTextOf(d, extra), mult: round2(m), min: Math.round(r.min * m), max: Math.round(r.max * m), avg: round1(r.avg * m) }
    }
    const none: Preview = { ap: 0, target_load: null, my_load: null, fit: 0, init: 0, link: false }
    const pace = (n: number): number => (n > 0 ? Math.round(n * this.boost(w)) : n)
    switch (input.kind) {
      case 'faster': case 'slower': {
        const r = this.rules.solo[input.kind]
        const bonus = input.kind === 'slower' ? this.pose?.slower_pace ?? 0 : 0
        return { ...none, ap: this.rulesFor(w).cost[input.kind], my_load: load(parseDie(r.load) ?? NO_DIE), fit: pace(r.pace + bonus) }
      }
      case 'restrain': {
        const n = Math.max(0, this.rulesFor(w).restrain_base + this.resolveMod(w))
        return { ...none, ap: this.rulesFor(w).cost.restrain, my_load: this.restrainLoad(w, n) }
      }
      case 'dress': case 'unstate': return { ...none, ap: costOf(this, input, w) }
      case 'talk': return { ...none, ap: this.rulesFor(w).cost.talk, fit: this.rulesFor(w).talk_fit.fumble, fit_max: this.rulesFor(w).talk_fit.critical }
      case 'switch': return { ...none, ap: costOf(this, input, w) }
      case 'gear': {
        const g = this.sync.gears[input.gear]
        return { ...none, gear: { id: input.gear, name: `${g.name}檔`, check: g.check, load_pct: g.loadPct, ap_regen: g.apRegen ?? 0, sink_on_overload: g.sinkOnOverload ?? 0 } }
      }
      case 'skill': case 'item': {
        const info = sceneDefOf(this.k, input.kind, input.id, this.actor(w))
        if (!info) return none
        const d = info.def
        const cand = candOf(d, info.tag)
        const pick = input.pick
        const theirPart = pick ? pick.their_part : undefined
        const first = [d.on_use.their_load, ...(cand ? [] : [d.on_use.my_load])].find((x) => !isNoDie(x)) ?? NO_DIE
        return {
          ap: d.ap, target_load: null, my_load: load(first, cand ? theirPart : undefined), fit: pace(d.on_use.fit), init: 0, link: cand !== null,
          ...(d.link ? { per_round: { target_load: null, my_load: load(d.link.their_load, theirPart), fit: d.link.fit } } : {}),
        }
      }
      default: return none
    }
  }

  /** 克制的預覽：基本的 n 點加共鳴 restrain_dice 的範圍。 */
  private restrainLoad(w: ActorId, n: number): PreviewLoad {
    const dice = (this.res[w]?.restrain_dice ?? []).map((d) => parseDie(d) ?? NO_DIE)
    const lo = dice.reduce((a, d) => a + dieRange(d, 0).min, n)
    const hi = dice.reduce((a, d) => a + dieRange(d, 0).max, n)
    const avg = dice.reduce((a, d) => a + dieRange(d, 0).avg, n)
    return { dice: `−${n}${dice.map((d) => `−${dieTextOf(d, 0)}`).join('')}`, mult: 1, min: -hi, max: -lo, avg: -round1(avg) }
  }

  /** 一個行動的預覽（畫面要的）：雙方的感載（骰、倍率、範圍）、契合、主動權、花的行動點。數字都是引擎算的。 */
  preview(w: ActorId, input: SceneInput): Preview {
    if (this.solo) return this.previewSolo(w, input)
    const single = input.kind === 'skill' || input.kind === 'item' || input.kind === 'talk'
    const given = 'target' in input ? input.target : undefined
    const o = given ?? (single ? this.autoTarget(w, input) : this.contactWith(w)[0] ?? this.autoTarget(w, input))
    const seat = this.seat(w)
    const dice = (d: Die, target: ActorId, part?: string): PreviewLoad | null => {
      if (isNoDie(d)) return null
      const extra = seat.teased && dieHasDice(d) ? 1 : 0
      const r = dieRange(d, extra)
      const m = r.avg > 0 ? (this.rules.load_base + this.sensAt(target, part) / this.rules.load_div) * this.mult(target) * this.boost(w) * this.gearMult(target) : 1
      return { dice: dieTextOf(d, extra), mult: round2(m), min: Math.round(r.min * m), max: Math.round(r.max * m), avg: round1(r.avg * m) }
    }
    const basic = (kind: 'dominate' | 'yield' | 'tease'): Preview => {
      const rr = this.rulesFor(w)
      const r = rr[kind]
      // 隔空撩撥（SC-contact）：指定的對象沒有接觸，或沒指定而且和誰都沒有接觸
      if (kind === 'tease' && (given !== undefined ? !this.hasContact(w, given) : this.contactWith(w).length === 0)) {
        const their = parseDie(rr.tease_far.their) ?? NO_DIE
        const fit = rr.tease_far.fit
        return {
          ap: costOf(this, { kind }, w), target_load: dice({ ...their, flat: their.flat + this.teaseExtra(w) }, o), my_load: dice(parseDie(rr.tease_far.mine) ?? NO_DIE, w),
          fit: fit > 0 ? Math.round(fit * this.boost(w)) : fit, init: rr.tease_far.init, link: false,
        }
      }
      // 接觸著不只一個人時每個人的骰數少 multi_dice_minus 顆（最少 1 顆）
      const minus = given === undefined && this.contactWith(w).length > 1 ? rr.multi_dice_minus : 0
      return {
        ap: costOf(this, { kind }, w), target_load: dice({ sign: 1, n: Math.max(1, r.their - minus), sides: 6, flat: kind === 'tease' ? this.teaseExtra(w) : 0 }, o), my_load: dice({ sign: 1, n: Math.max(1, r.mine - minus), sides: 6, flat: 0 }, w),
        fit: r.fit > 0 ? Math.round(r.fit * this.boost(w)) : r.fit, init: r.init, link: false,
      }
    }
    switch (input.kind) {
      case 'dominate': case 'yield': case 'tease': return basic(input.kind)
      case 'restrain': {
        const n = Math.max(0, this.rulesFor(w).restrain_base + this.resolveMod(w))
        return { ap: this.rulesFor(w).cost.restrain, target_load: null, my_load: this.restrainLoad(w, n), fit: 0, init: 0, link: false }
      }
      case 'dress': case 'once': case 'unstate': return { ap: costOf(this, input, w), target_load: null, my_load: null, fit: 0, init: 0, link: false }
      case 'talk': return { ap: this.rulesFor(w).cost.talk, target_load: null, my_load: null, fit: this.rulesFor(w).talk_fit.fumble, fit_max: this.rulesFor(w).talk_fit.critical, init: 0, link: true }
      case 'switch': return { ap: costOf(this, input, w), target_load: null, my_load: null, fit: 0, init: 0, link: false }
      case 'move_circle': case 'call': return { ap: this.rulesFor(w).cost[input.kind], target_load: null, my_load: null, fit: 0, init: 0, link: false }
      case 'gear': {
        const g = this.sync.gears[input.gear]
        return { ap: 0, target_load: null, my_load: null, fit: 0, init: 0, link: false, gear: { id: input.gear, name: `${g.name}檔`, check: g.check, load_pct: g.loadPct, ap_regen: g.apRegen ?? 0, sink_on_overload: g.sinkOnOverload ?? 0 } }
      }
      case 'skill': case 'item': {
        const info = sceneDefOf(this.k, input.kind, input.id, this.actor(w))
        if (!info) return { ap: 0, target_load: null, my_load: null, fit: 0, init: 0, link: false }
        const d = info.def
        // 非連接的夜課技能（M7-night-skills）：說話的是契合的範圍；主動與道具是用出去的那一下（只有一組骰時才列）
        if (d.ud) {
          const ud = d.ud
          if (ud.use === 'talk') {
            const table = ud.talk_fit ?? this.rulesFor(w).talk_fit
            return { ap: costOf(this, input, w), target_load: null, my_load: null, fit: Math.min(...Object.values(table)), fit_max: Math.max(...Object.values(table)), init: ud.effect.init ?? 0, link: true }
          }
          const all = withOnUse(ud.effect, ud.on_use)
          const one = (list: string[] | undefined, x: ActorId): PreviewLoad | null => (list && list.length === 1 ? dice(parseDie(list[0]) ?? NO_DIE, x) : null)
          const self = ud.to === 'self'
          return { ap: costOf(this, input, w), target_load: self ? null : one(all.their_load, o), my_load: one(all.my_load, w), fit: all.fit ?? 0, init: all.init ?? 0, link: false }
        }
        const match = !!info.tag && (hasTendencyTag(this.actor(o), info.tag) || this.borrows(o, info.tag))
        const fit = (d.on_use.fit_if?.find((x) => this.holds(x.when, w, o))?.fit ?? d.on_use.fit) + (match ? d.match_bonus ?? this.rulesFor(w).match_bonus : 0)
        // 玩家選好了部位，倍率就算那個部位的修正（沒選或沒有人回答 scene.body 時是 0）
        const given = input.pick
        const myPart = given ? given.my_part : undefined
        const theirPart = given ? given.their_part : undefined
        return {
          ap: d.ap, target_load: dice(d.on_use.their_load, o, theirPart), my_load: dice(d.on_use.my_load, w, myPart), fit: fit > 0 ? Math.round(fit * this.boost(w)) : fit, init: d.on_use.init, link: candOf(d, info.tag) !== null,
          ...(d.link ? { per_round: { target_load: dice(d.link.their_load, o, theirPart), my_load: dice(d.link.my_load, w, myPart), fit: d.link.fit } } : {}),
        }
      }
      default: return { ap: 0, target_load: null, my_load: null, fit: 0, init: 0, link: false }
    }
  }
}

export interface PreviewLoad { dice: string; mult: number; min: number; max: number; avg: number }
export interface Preview {
  ap: number
  target_load: PreviewLoad | null
  my_load: PreviewLoad | null
  fit: number
  /** 說話的契合是一段範圍（−5～+10）：fit 是最低、fit_max 是最高 */
  fit_max?: number
  init: number
  /** 會不會建立連接 */
  link: boolean
  /** 換檔：那一檔的樣子（自己的檢定加減、受到的感載是原本的幾 %、每回合多回的行動點、過載時加的沉溺） */
  gear?: { id: SyncGear; name: string; check: number; load_pct: number; ap_regen: number; sink_on_overload: number }
  /** 之後每回合自動生效的數值（技能與道具） */
  per_round?: { target_load: PreviewLoad | null; my_load: PreviewLoad | null; fit: number }
}

const round1 = (n: number): number => Math.round(n * 10) / 10
const round2 = (n: number): number => Math.round(n * 100) / 100
/** 預覽的骰的文字：extra（挑逗多的那一顆）加在第一組有骰子的上面；好幾組照序接起來（1d6+1d3；M7-small-1 IN2）。 */
const dieTextOf = (d: Die, extra: number): string => {
  let left = extra
  return dieGroups(d).map((g, i) => {
    const e = left > 0 && g.n > 0 ? left : 0
    if (e) left = 0
    const body = g.n > 0 ? `${g.n + e}d${g.sides}${g.flat ? `+${g.flat}` : ''}` : String(g.flat)
    if (i === 0) return g.n > 0 ? `${g.sign < 0 ? '−' : ''}${body}` : String(g.sign * g.flat)
    return `${g.sign < 0 ? '−' : '+'}${body}`
  }).join('')
}

/** 連接持續的數值寫回骰的原樣（字串或 0），存進狀態；好幾組的寫成骰的陣列（M7-small-1 IN2）。 */
export function dieSpec(d: Die): DieSpec {
  const one = (g: Die): string | number => (isNoDie(g) ? 0 : g.n === 0 ? g.sign * g.flat : `${g.sign < 0 ? '-' : ''}${g.n}d${g.sides}`)
  return d.plus ? dieGroups(d).map(one) : one(d)
}

/** 一件技能或道具要用的部位；沒有部位（藥）是 null。 */
export function candOf(def: SceneDef, tag: string | null): PairCand | null {
  const mine = def.as_part !== undefined ? [def.as_part] : def.my_part
  if (mine.length === 0) return null
  return { mine, theirs: def.their_part, tag, ...(def.as_part !== undefined ? { asPart: def.as_part } : {}), ...(def.double ? { double: true } : {}), ...(def.mount ? { mount: true } : {}), ...(def.adds_parts ? { adds: def.adds_parts } : {}) }
}

/** 一步用的骰子：用途是 scene/<場景 id>/<第幾步>，同一個種子與同樣的行動序列一定一樣。 */
export function diceOf(state: GameState, scene: Pick<SceneRaw, 'id' | 'step'>): Dice {
  return deriveRng(state.rng, `scene/${scene.id}/${scene.step}`)
}

export type { ActionId }
