// L6 功能 away 的資料與純函式：內容的型別與格式檢查（away_job、away_rule）、規則（內建的預設加資料蓋掉）、狀態的形狀（state.ext.away）、兩個掛點的型別。
// 規格：FIXER 第 5、6、7 節；DOWNTIME 4.3、5.1；COMMISSIONS 6.4；dev/adr/0020 第九節、V44、V45、V62、V65；dev/work/M5-away.md。
//
// 內容種類：
//   away_job   { id, name, skills: 基本功[], graded: boolean, pay: 'gig' | 'work' | 'none' | 'collect', face?, brings?: 效果[], needs?: 條件, contract?: true }（overridable）
//              內建五筆（DEFAULT_AWAY_JOBS）；資料裡同一個 id 的蓋掉內建的、新的 id 加進清單。
//              pay：gig 照規則表 gig（等級由玩家選）、work 是一份打工（job）的時薪、none 沒有錢、collect 是等級 × collect_per_grade。
//              在場所工作（venue）設計書沒給錢的表（V44 寫「等 M4」）：暫定照小委託的錢表算、等級由玩家選。
//              face：他的路數在哪個戰場算分量修正（meat、net、opinion；沒寫是 meat）。contract: true：只有主角持約的人能派（條件 contract { side: 'holder' }）。
//   away_rule  { id: 'default', ... }（overridable；DEFAULT_AWAY_RULES）
//
// 狀態 state.ext.away：{ out, last, recalled }（形狀見 AwayState）。只經由 away.* 變更寫。

import type { Condition, ContentEntry, Effect, GameState, Kernel } from '../../core'
import { frozenCopy, isRecord, isSafeInt, toMinutes } from '../../core'

export const OWNER = 'away'
export const EXT = 'away'
export const RULE_KIND = 'away_rule'
export const JOB_KIND = 'away_job'

export const ASSIGN_ACTION = 'away.assign'
export const RECALL_ACTION = 'away.recall'
export const TROUBLE_ACTION = 'away.trouble'
/** 派工出事時帶的觸發點（EVENTS 3.1 要補的；沒有對應的範圍） */
export const TROUBLE_TRIGGER = 'away_trouble'
/** 帳單項目的 id 前綴（away:<誰>） */
export const LINE_PREFIX = 'away:'
/** 親衛隊的出征（idol 回答 away.jobs 時用的 id） */
export const MARCH_ID = 'guard_march'

export const FACES = ['meat', 'net', 'opinion'] as const
export type Face = (typeof FACES)[number]
export const OUTCOMES = ['great', 'success', 'fail', 'mishap'] as const
export type Outcome = (typeof OUTCOMES)[number]
export const OUTCOME_NAME: Record<Outcome, string> = { great: '大成功', success: '成功', fail: '失敗', mishap: '出事' }
export const PAY_KINDS = ['gig', 'work', 'none', 'collect'] as const
export type PayKind = (typeof PAY_KINDS)[number]
export const TROUBLES = ['injured', 'arrested', 'hostility'] as const
export type Trouble = (typeof TROUBLES)[number]
export const TROUBLE_NAME: Record<Trouble, string> = { injured: '受傷', arrested: '被捕', hostility: '惹了對方的人' }

export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const own = (o: object | undefined, key: string): boolean => !!o && Object.hasOwn(o, key)

// ---- 兩個掛點（這個功能宣告、問；別的功能直接 hooks.on，不 import 這裡） ----

/** away.jobs 的一個回答：這個人可以派去做的一件事（店長、親衛隊的出征、之後契約人的工作）。 */
export interface AwayJobAnswer {
  id: string
  owner: string
  name: string
  skills: string[]
  /** 這件事的等級（沒寫當 1） */
  grade?: number
  /** 錢（整件事全額，還沒扣出場費、還沒乘結果） */
  pay: number
  /** 不拿出場費 */
  free?: boolean
  /** 成功超過 5 以上時帶回來的東西（效果的範本；字串 '$who' 換成那個人的 id） */
  brings?: Effect[]
  /** 現在不能派的原因（給玩家看的完整句子）；有這個欄位就列出來但灰掉 */
  block?: string
  /** 回答的人自己要記的一個字串（出征記親衛隊的是哪一位）；原樣記在派出去的紀錄上，派工的報告那一拍帶出來 */
  ref?: string
  /** 他的路數在哪個戰場算分量修正（沒寫是 meat） */
  face?: Face
  /** 出事的第三種（惹了誰）：那一件事的對象勢力（沒寫就用派的時候那一區的第一個勢力） */
  faction?: string
  /** 錢「照 away_job 的某一筆算」（gig、collect 的錢表；idol 的出征用它：錢照小委託同級），寫了就蓋掉 pay */
  like?: string
}

/** away.terms 的回答：這個人照什麼條件派（契約人：照契約的分帳；沒有人回答就是自由的人，照出場費）。 */
export interface AwayTermsAnswer {
  owner: string
  label: string
  /** 0～1：他從這一件的收入裡拿幾成，取代出場費 */
  fee_share?: number
  /** 現在不能派他的原因 */
  block?: string
}

declare module '../../core' {
  interface HookMap {
    /** 問：這個人現在可以派去做哪些事（除了內建的 away_job）。回傳回答的陣列；沒有就不回傳。 */
    'away.jobs': [{ state: GameState; who: string }, AwayJobAnswer[] | void]
    /** 問：這個人照什麼條件派。第一個格式合格的回答算數；沒有人回答就是自由的人（照出場費）。 */
    'away.terms': [{ state: GameState; who: string }, AwayTermsAnswer | void]
  }
}

// ---- 內容 ----

export interface AwayJobEntry extends ContentEntry {
  name: string
  skills: string[]
  graded: boolean
  pay: PayKind
  face?: Face
  brings?: Effect[]
  needs?: Condition
  contract?: true
}

/** 內建的五筆（FIXER 第 7 節的短清單）。brings 的範本裡沒有人註冊的效果，結算時自動略過。 */
export const DEFAULT_AWAY_JOBS: AwayJobEntry[] = [
  {
    id: 'small_gig', name: '小委託', skills: ['streetwise', 'negotiate'], graded: true, pay: 'gig',
    brings: [{ kind: 'owed_to_pc', who: '$who', size: 'small' }, { kind: 'clue', from: 'away' }],
  },
  { id: 'work', name: '打工', skills: ['negotiate', 'perform'], graded: false, pay: 'work', brings: [{ kind: 'owed_to_pc', who: '$who', size: 'small' }] },
  { id: 'stakeout', name: '盯梢', skills: ['stealth', 'investigate'], graded: false, pay: 'none', brings: [{ kind: 'scout_reveal', count: 1 }, { kind: 'clue', from: 'away' }] },
  { id: 'collect', name: '收帳', skills: ['intimidate', 'negotiate'], graded: true, pay: 'collect', brings: [{ kind: 'owed_to_pc', who: '$who', size: 'small' }] },
  {
    id: 'venue', name: '在場所工作', skills: ['perform', 'seduce'], graded: true, pay: 'gig', contract: true,
    brings: [{ kind: 'owed_to_pc', who: '$who', size: 'small' }],
  },
]

export const VENUE_BLOCK = '這種工作要有契約，或對方答應。'

const effectList = (v: unknown): v is Effect[] => Array.isArray(v) && v.length <= 10 && v.every((e) => isRecord(e) && isText(e.kind))
const textList = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 20 && v.every((x) => isText(x))

export function jobProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (!(textList(e.skills))) p.push('skills 要是基本功 id 的陣列')
  if (typeof e.graded !== 'boolean') p.push('graded 要是 true 或 false（這件事有沒有等級，由玩家選）')
  if (!(PAY_KINDS as readonly unknown[]).includes(e.pay)) p.push(`pay 只能是 ${PAY_KINDS.join('、')}`)
  if (e.face !== undefined && !(FACES as readonly unknown[]).includes(e.face)) p.push(`face 只能是 ${FACES.join('、')}`)
  if (e.brings !== undefined && !effectList(e.brings)) p.push('brings 要是效果的陣列（每一個要有 kind）')
  if (e.needs !== undefined && !(isRecord(e.needs) && isText(e.needs.kind))) p.push('needs 要是一個條件')
  if (e.contract !== undefined && e.contract !== true) p.push('contract 只能寫 true')
  return p
}

/** 現在生效的工作清單：只讀 k.content（內建的五筆在 install 時登記進去；資料裡同 id 整筆取代、新的 id 加在後面）。 */
export function awayJobs(k: Pick<Kernel, 'content'>): AwayJobEntry[] {
  return k.content.hasKind(JOB_KIND) ? k.content.list<AwayJobEntry>(JOB_KIND) : []
}

// ---- 規則 ----

export interface AwayRules {
  /** DC = dc_base + 等級 × dc_per_grade（FIXER 第 7 節：10 ＋ 等級 × 2） */
  dc_base: number
  dc_per_grade: number
  /** 分量修正：他的路數在那件事的戰場是強、中、弱（和 commission_rule 的 aux_bonus 同一組，這裡自己存一份） */
  aux_bonus: { strong: number; mid: number; weak: number; none: number }
  /** 四級結果的錢（乘在整件事的錢上，捨去） */
  money: Record<Outcome, number>
  /** 小委託的錢，每一級一個數字（V44；EVENTS 2.4 內建事件的區等級上限的四分之一取整） */
  gig: number[]
  /** 打工的錢 = 時薪 × hours × shifts × share（V44：8 小時 × 5 班的一半） */
  work: { hours: number; shifts: number; share: number }
  /** 收帳的錢 = 等級 × collect_per_grade（V44） */
  collect_per_grade: number
  /** 可靠度低於這個數，自然 1～2 都算出事（FIXER 第 7 節；V45：40） */
  reliability_low: number
  /** 沒有人回報可靠度時當多少 */
  reliability_default: number
  /** 出事的三種（V45）：受傷幾天、對象勢力的敵對值加多少 */
  trouble: { injured_days: number; hostility: number }
  /** 人面階數：哪一條路數、哪一棵樹算（和名冊的 face_path、face_tree 同一組） */
  face: { path: string; tree: string }
  /** 收入進哪一種錢 */
  pool: 'cred' | 'cash'
  /** 收入在帳單上的順序（收入不看它，1～10） */
  order: number
}

export const DEFAULT_AWAY_RULES: AwayRules = {
  dc_base: 10, dc_per_grade: 2,
  aux_bonus: { strong: 4, mid: 2, weak: 0, none: 0 },
  money: { great: 1, success: 1, fail: 0.5, mishap: 0 },
  gig: [30, 90, 300, 975, 3000],
  work: { hours: 8, shifts: 5, share: 0.5 },
  collect_per_grade: 150,
  reliability_low: 40, reliability_default: 50,
  trouble: { injured_days: 3, hostility: 3 },
  face: { path: 'fixer', tree: '人面' },
  pool: 'cred', order: 1,
}

type NumSpec = [path: string, lo: number, hi: number, int?: true]
const NUM_SPECS: NumSpec[] = [
  ['dc_base', 0, 40, true], ['dc_per_grade', 0, 10, true],
  ['aux_bonus.strong', 0, 20, true], ['aux_bonus.mid', 0, 20, true], ['aux_bonus.weak', 0, 20, true], ['aux_bonus.none', 0, 20, true],
  ['money.great', 0, 10], ['money.success', 0, 10], ['money.fail', 0, 10], ['money.mishap', 0, 10],
  ['work.hours', 1, 24, true], ['work.shifts', 1, 30, true], ['work.share', 0, 1],
  ['collect_per_grade', 0, 1000000, true], ['reliability_low', 0, 100, true], ['reliability_default', 0, 100, true],
  ['trouble.injured_days', 1, 30, true], ['trouble.hostility', 0, 50, true], ['order', 1, 10, true],
]
const getPath = (o: unknown, path: string): unknown => path.split('.').reduce<unknown>((cur, key) => (isRecord(cur) && own(cur, key) ? cur[key] : undefined), o)
function setPath(o: Record<string, unknown>, path: string, v: unknown): void {
  const keys = path.split('.')
  let cur = o
  for (const key of keys.slice(0, -1)) cur = cur[key] as Record<string, unknown>
  cur[keys[keys.length - 1]!] = v
}
const specOk = (v: unknown, [, lo, hi, int]: NumSpec): v is number => isNum(v) && v >= lo && v <= hi && (!int || Number.isInteger(v))
const gigOk = (v: unknown): v is number[] => Array.isArray(v) && v.length === 5 && v.every((n) => isSafeInt(n) && n >= 0)
const GROUPS = ['aux_bonus', 'money', 'work', 'trouble', 'face'] as const

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const g of GROUPS) if (e[g] !== undefined && !isRecord(e[g])) p.push(`${g} 要是一組設定（物件）`)
  for (const spec of NUM_SPECS) {
    const v = getPath(e, spec[0])
    if (v !== undefined && !specOk(v, spec)) p.push(`${spec[0]} 要是 ${spec[1]}～${spec[2]} 的${spec[3] ? '整數' : '數字'}`)
  }
  if (e.gig !== undefined && !gigOk(e.gig)) p.push('gig 要是五個 0 以上的整數（I～V 級各一個）')
  for (const f of ['face.path', 'face.tree']) if (getPath(e, f) !== undefined && !isText(getPath(e, f))) p.push(`${f} 要是字串`)
  if (e.pool !== undefined && e.pool !== 'cred' && e.pool !== 'cash') p.push('pool 只能是 cred 或 cash')
  return p
}

/** 照內容那一筆（away_rule/default）的物件身分快取（0dj，照 0bh）；沒有那一筆時共用一份預設。 */
const RULES_BY_ENTRY = new WeakMap<object, AwayRules>()
let RULES_DEFAULT: AwayRules | undefined

/**
 * 現在生效的規則：資料 away_rule/default 蓋掉內建的預設（格式不對的欄位忽略）。
 * 同一份內容問到的是同一個物件，而且是唯讀的（凍結；0dj）：要改請自己複製。內容換了（讀檔、換包）就是另一筆、另算一份。
 */
export function awayRules(k: Pick<Kernel, 'content'>): AwayRules {
  const e = k.content.hasKind(RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default') : undefined
  if (!e) return (RULES_DEFAULT ??= frozenCopy(buildAwayRules(undefined)))
  let r = RULES_BY_ENTRY.get(e)
  if (!r) RULES_BY_ENTRY.set(e, (r = frozenCopy(buildAwayRules(e))))
  return r
}

function buildAwayRules(e: (ContentEntry & Record<string, unknown>) | undefined): AwayRules {
  const d = DEFAULT_AWAY_RULES
  const out: AwayRules = {
    ...d, aux_bonus: { ...d.aux_bonus }, money: { ...d.money }, gig: [...d.gig], work: { ...d.work }, trouble: { ...d.trouble }, face: { ...d.face },
  }
  if (!e) return out
  for (const spec of NUM_SPECS) {
    const v = getPath(e, spec[0])
    if (specOk(v, spec)) setPath(out as unknown as Record<string, unknown>, spec[0], v)
  }
  for (const f of ['face.path', 'face.tree']) {
    const v = getPath(e, f)
    if (isText(v)) setPath(out as unknown as Record<string, unknown>, f, v)
  }
  if (gigOk(e.gig)) out.gig = [...e.gig]
  if (e.pool === 'cred' || e.pool === 'cash') out.pool = e.pool
  return out
}

// ---- 狀態 ----

/** 派出去的一個人（形狀是工單的 { job, owner, grade, pay, since, ref? } 加上結算時要用的幾欄：派的時候就記下來，之後那件事的定義不在了也算得出來）。 */
export interface OutEntry {
  job: string
  name: string
  owner: string
  grade: number
  /** 整件事的錢（全額，還沒扣出場費、還沒乘結果） */
  pay: number
  /** 派出去的時間（總分鐘） */
  since: number
  skills: string[]
  face: Face
  free?: true
  brings?: Effect[]
  ref?: string
  /** 出事的第三種要加敵對值的勢力 */
  faction?: string
  /** 事件的效果 away_trouble 標下來的：這一週結算一定出事 */
  trouble?: true
}

export interface LastRow {
  who: string
  /** 他的名字、那件事的名字（給畫面列） */
  name: string
  job: string
  job_name: string
  week: number
  /** 骰面（自然的 d20） */
  roll: number
  total: number
  dc: number
  outcome: Outcome
  /** 歸你的錢（扣完出場費或分帳之後） */
  money: number
  /** 他拿走的（出場費或契約的分成） */
  fee: number
  brought?: string
  trouble?: Trouble
}

export interface AwayState {
  out: Record<string, OutEntry>
  last: LastRow[]
  /** 這一週叫回來過的人：誰 → 叫回來的那一週（週的編號同帳單）；不能再派 */
  recalled: Record<string, number>
}

export const blankAway = (): AwayState => ({ out: {}, last: [], recalled: {} })

const nat = (v: unknown, fallback = 0): number => (isSafeInt(v) && v >= 0 ? v : fallback)

function readOut(v: unknown): OutEntry | null {
  if (!isRecord(v) || !isText(v.job) || !isText(v.owner) || !isSafeInt(v.grade) || !isNum(v.pay) || !isSafeInt(v.since)) return null
  return {
    job: v.job, name: isText(v.name) ? v.name : v.job, owner: v.owner, grade: Math.max(1, v.grade), pay: Math.max(0, Math.floor(v.pay)), since: v.since,
    skills: Array.isArray(v.skills) ? v.skills.filter(isText) : [], face: (FACES as readonly unknown[]).includes(v.face) ? (v.face as Face) : 'meat',
    ...(v.free === true ? { free: true as const } : {}), ...(effectList(v.brings) ? { brings: v.brings.map((e) => ({ ...e })) } : {}),
    ...(isText(v.ref) ? { ref: v.ref } : {}), ...(isText(v.faction) ? { faction: v.faction } : {}), ...(v.trouble === true ? { trouble: true as const } : {}),
  }
}

function readLast(v: unknown): LastRow | null {
  if (!isRecord(v) || !isText(v.who) || !isText(v.job) || !(OUTCOMES as readonly unknown[]).includes(v.outcome)) return null
  return {
    who: v.who, name: isText(v.name) ? v.name : v.who, job: v.job, job_name: isText(v.job_name) ? v.job_name : v.job, week: nat(v.week), roll: nat(v.roll), total: isSafeInt(v.total) ? v.total : 0,
    dc: nat(v.dc), outcome: v.outcome as Outcome, money: nat(v.money), fee: nat(v.fee),
    ...(isText(v.brought) ? { brought: v.brought } : {}), ...((TROUBLES as readonly unknown[]).includes(v.trouble) ? { trouble: v.trouble as Trouble } : {}),
  }
}

/** 讀 state.ext.away：沒有、或形狀不對的部分當成空的（回傳的是新物件，改它不會動到狀態）。 */
export function readAway(state: Pick<GameState, 'ext'>): AwayState {
  const raw = state.ext?.[EXT]
  const r = isRecord(raw) ? raw : {}
  const out = blankAway()
  if (isRecord(r.out)) for (const [id, v] of Object.entries(r.out)) if (own(r.out, id) && id !== '__proto__') { const e = readOut(v); if (e) out.out[id] = e }
  if (Array.isArray(r.last)) for (const v of r.last) { const e = readLast(v); if (e) out.last.push(e) }
  if (isRecord(r.recalled)) for (const [id, v] of Object.entries(r.recalled)) if (own(r.recalled, id) && id !== '__proto__' && isSafeInt(v)) out.recalled[id] = v
  return out
}

export const awayValue = (s: AwayState): AwayState => JSON.parse(JSON.stringify(s)) as AwayState

export const isOut = (state: Pick<GameState, 'ext'>, who: string): boolean => own(readAway(state).out, who)

// ---- 讀人 ----

export const actorName = (state: Pick<GameState, 'actors'>, id: string): string => (own(state.actors, id) ? state.actors[id]!.name : id)

/** 這個人身上有沒有這個狀態（到期的不算；沒寫到期的一直算）。 */
export function hasCondition(state: Pick<GameState, 'actors' | 'time'>, id: string, condition: string): boolean {
  const a = own(state.actors, id) ? state.actors[id] : undefined
  if (!a) return false
  const now = toMinutes(state.time)
  return a.conditions.some((c) => c.id === condition && (c.until === undefined || c.until > now))
}

/** 條件的 ctx。 */
export const condCtx = (k: Pick<Kernel, 'stats' | 'timeRules'>, state: GameState, actor?: string) => ({ state, stats: k.stats, timeRules: k.timeRules, ...(actor ? { actor } : {}) })

/** 問一個條件；沒有人註冊（任何一層）當「不成立」，不丟錯。 */
export function conditionHolds(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState, cond: Condition, actor?: string): boolean {
  try {
    return k.conditions.test(cond, condCtx(k, state, actor))
  } catch {
    return false
  }
}

/** 這個條件現在擋住的原因（沒有說明句、或沒有人註冊回 null）。 */
export function conditionWhy(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState, cond: Condition, actor?: string): string | null {
  try {
    return k.conditions.explain(cond, condCtx(k, state, actor))
  } catch {
    return null
  }
}
