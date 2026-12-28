// L6 功能 roster 的資料與純函式：狀態的形狀、規則、容量、有沒有空、招募的 DC、出場費。不碰登錄表（登記在 index.ts）。
// 規格：FIXER 第 6 節；NPC_SYSTEM 第 10 節（10.0 隊伍、10.1 兩種、10.2 招募、10.4 忠誠、10.5 薪水與分紅、10.7 候選人）；
// COMMISSIONS 6.1 節；dev/adr/0016 第三、五節與 G4；dev/work/M2-roster.md。
//
// 成員一律是 state.actors 裡的角色（要進名冊的人由呼叫的人先變成角色）；這個功能不 import 別的功能：
// 親密度、信譽、忠誠只經由 meterOf；人身上的狀況只看核心共用的 actor.conditions；路數與階數只讀 actor.ext.paths（DATA 第 8 節）。

import type { ContentEntry, GameState, GameTime, Kernel } from '../../core'
import { attrMod, clone, hash32, isRecord, isSafeInt, meterOf, pathTierOf, repTierOf, toMinutes } from '../../core'

export const OWNER = 'roster'
/** state.ext 的鍵 */
export const EXT = 'roster'
export const RULE_KIND = 'roster_rule'
export const RECRUIT_KIND = 'npc_recruit'

/** 核心共用的字彙（dev/adr/0016 第三節）：身上有這幾個狀態的人現在沒空。 */
export const BUSY_CONDITIONS = ['busy', 'injured', 'lying_low', 'arrested'] as const
export const BUSY_TEXT: Record<(typeof BUSY_CONDITIONS)[number], (name: string) => string> = {
  busy: (n) => `${n}正在忙別的事，現在沒空。`,
  injured: (n) => `${n}受傷了，現在沒空。`,
  lying_low: (n) => `${n}正在躲風頭，現在沒空。`,
  arrested: (n) => `${n}被抓了，現在沒空。`,
}

// ---- 狀態 ----

export type PayKind = 'fee' | 'share'
export const PAY_KINDS: readonly PayKind[] = ['fee', 'share']
/** 候選人的來源：救過的（忠誠起始 50）、介紹的（40）；沒寫就是一般的（30） */
export const SOURCES = ['rescued', 'introduced'] as const
export type CandidateSource = (typeof SOURCES)[number]

export interface Member {
  since: GameTime
  /** 可靠度 0～100：這個人的脾氣，生成時決定，幾乎不變（NPC_SYSTEM 10.4） */
  reliability: number
  /** 出場費（每件委託一筆）或分紅 */
  pay: PayKind
  /** 固定夥伴（拿分紅；連兩週沒召集不扣忠誠） */
  fixed?: true
  /** 最近一次被召集的時間（進名冊時是進來那一刻） */
  last_called: GameTime
  /** 每週薪水（現金；沒設就沒有）：給每週帳單接的（weeklyPay） */
  weekly?: number
}

export interface Candidate {
  who: string
  at: GameTime
  source?: CandidateSource
}

export interface RosterState {
  members: Record<string, Member>
  tagalong: string[]
  candidates: Candidate[]
  /** 招募時「再想想」的人：睡一覺之後才能再問 */
  thinking: string[]
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isTime = (v: unknown): v is GameTime => isRecord(v) && isSafeInt(v.day) && isSafeInt(v.hour) && isSafeInt(v.minute)
const own = (o: object, key: string): boolean => Object.hasOwn(o, key)

/** 讀 state.ext.roster：沒有、或形狀不對的部分當成空的（回傳的是複製品，改它不會動到狀態）。 */
export function readRoster(state: Pick<GameState, 'ext'>): RosterState {
  const raw = state.ext[EXT]
  const r = isRecord(raw) ? raw : {}
  const members: Record<string, Member> = {}
  if (isRecord(r.members)) {
    for (const [id, m] of Object.entries(r.members)) {
      if (!isRecord(m) || !isTime(m.since) || !isTime(m.last_called) || !(PAY_KINDS as readonly unknown[]).includes(m.pay)) continue
      members[id] = {
        since: clone(m.since), last_called: clone(m.last_called), pay: m.pay as PayKind,
        reliability: typeof m.reliability === 'number' && Number.isFinite(m.reliability) ? m.reliability : 50,
        ...(m.fixed === true ? { fixed: true as const } : {}),
        ...(isSafeInt(m.weekly) && m.weekly > 0 ? { weekly: m.weekly } : {}),
      }
    }
  }
  const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter(isText) : [])
  const candidates = Array.isArray(r.candidates)
    ? r.candidates.filter((c): c is Record<string, unknown> => isRecord(c) && isText(c.who) && isTime(c.at)).map((c) => ({
      who: c.who as string, at: clone(c.at as GameTime), ...((SOURCES as readonly unknown[]).includes(c.source) ? { source: c.source as CandidateSource } : {}),
    }))
    : []
  return { members, tagalong: ids(r.tagalong), candidates, thinking: ids(r.thinking) }
}

/** 變更用：把整理好的狀態放回 state.ext。 */
export function writeRoster(state: Pick<GameState, 'ext'>, r: RosterState): void {
  state.ext[EXT] = clone(r)
}

export const isMember = (state: Pick<GameState, 'ext'>, id: string): boolean => own(readRoster(state).members, id)
/** 名冊上而且是固定夥伴（出身帶來的夥伴都是；F14）。 */
export const isFixedMember = (state: Pick<GameState, 'ext'>, id: string): boolean => readRoster(state).members[id]?.fixed === true
export const nameOf = (state: Pick<GameState, 'actors'>, id: string): string => (own(state.actors, id) ? state.actors[id]!.name : id)

// ---- 規則（數字照設計書；內容種類 roster_rule，id: default 蓋掉）----

export interface RosterRules {
  /** 名冊容量 = cap_base ＋ mod(魅力) ＋ 人面階數 × cap_per_face（FIXER 第 6 節：3、2） */
  cap_base: number
  cap_per_face: number
  /** 人面那一棵樹：路數的 id，或路數內容的 tree 欄位（DATA 第 2 節：fixer／人面） */
  face_path: string
  face_tree: string
  /** 隊伍含主角最多幾人、同行最多幾位（NPC_SYSTEM 10.0：4、2） */
  party_max: number
  tagalong_max: number
  /** 招募的 DC = recruit_base − ⌊親密度 ÷ recruit_affinity_step⌋ ＋ recruit_per_tier × max(0, 他的主職階數 − 你的信譽階序)（10.2：16、10、2） */
  recruit_base: number
  recruit_affinity_step: number
  recruit_per_tier: number
  /** 差一點：失敗而差距小於這個數就是「再想想」（設計書寫「部分成功」，工單寫「差一點的」；暫定 3，和「是，但是」的邊界同一個數） */
  recruit_think_margin: number
  /** 進名冊時的忠誠：一般、救過的、介紹的（10.7：30、50、40） */
  loyalty_start: number
  loyalty_rescued: number
  loyalty_introduced: number
  /** 連續 idle_weeks 週沒召集，忠誠加 idle_delta（10.4：2 週、−2）；戰鬥裡倒下 down_delta（−3）；週薪沒付成 unpaid_delta（−8，DOWNTIME 5.1 節第 8 項） */
  idle_weeks: number
  idle_delta: number
  down_delta: number
  unpaid_delta: number
  /** 每週結帳時，忠誠低於 leave_at 的人有 leave_chance 的機會離開（10.4：20、30%；剛好 20 是 20～39 那一段，不離開） */
  leave_at: number
  leave_chance: number
  /** 出場費 = 主職階數² × fee_base ×（1 ± fee_spread，照人固定）（10.5：200、25%）；信譽階序比他低 +fee_low_rep；忠誠在 low_loyalty_min～max +fee_low_loyalty（10.4：20～39、25%） */
  fee_base: number
  fee_spread: number
  fee_low_rep: number
  fee_low_loyalty: number
  low_loyalty_min: number
  low_loyalty_max: number
  /** 可靠度生成的範圍（10.4 只說「生成時決定、幾乎不變」，範圍設計書沒寫） */
  reliability_min: number
  reliability_max: number
  /** 他的沉溺到這裡就離開名冊（NPC_SYSTEM 10.6 節：100；原因 sunk，旗標 sunk_away:<npc>） */
  sink_away_at: number
  /** 主角的沉溺（別人看到的）到這裡，名冊的反應發生一次（10.6 節：100）；忠誠在 pc_sunk_leave 以下的人離開（70）；
   *  親密度 follow_affinity 以上而且他自己沉溺 follow_sink 以上的人跟著走（80、40，旗標 follows_down:<npc>） */
  pc_sunk_at: number
  pc_sunk_leave: number
  follow_affinity: number
  follow_sink: number
  /** 看穿藏著的沉溺（10.6 節）：他的 see_skills 裡最高的一項，加親密度每 see_per_affinity 點 +1，對 see_base ＋ mod(意志) ＋ 定力 ＋ 隱藏手段 × see_per_hide（10、2） */
  see_skills: string[]
  see_base: number
  see_per_affinity: number
  see_per_hide: number
  /**
   * 夥伴的信任旗標（NPC_SYSTEM 10.3 第 2 段「信任：親密度 20＋一起完成過一件委託」；dev/work/0iq-b.md、0iw-a.md）：委託做完時，隊上與這一趟同行的人
   * （主角以外）flags 寫了他、親密度 ≥ affinity、旗標還沒立的人，立 `story:<旗標>`。沒寫就不做事（內建的預設沒有：世界包可以不用這條規則）。
   */
  trust?: RosterTrust
}

/** roster_rule.trust：親密度門檻與「npc id → 旗標名（不寫 story:，引擎加）」。 */
export interface RosterTrust {
  affinity: number
  flags: Record<string, string>
}

/** 信任旗標存的前綴（DATA 14.7：任務線的旗標存 story:<名>）。 */
export const TRUST_FLAG_PREFIX = 'story:'
/** 旗標名的規則（同任務線的旗標名：小寫英文、數字、底線；DATA 14.7）。roster 不 import quest，照同樣的規則自己寫。 */
export const isTrustFlagName = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9_]+$/.test(v)
const TRUST_KEYS = ['affinity', 'flags']

export const DEFAULT_ROSTER_RULES: RosterRules = {
  cap_base: 3, cap_per_face: 2, face_path: 'fixer', face_tree: '人面',
  party_max: 4, tagalong_max: 2,
  recruit_base: 16, recruit_affinity_step: 10, recruit_per_tier: 2, recruit_think_margin: 3,
  loyalty_start: 30, loyalty_rescued: 50, loyalty_introduced: 40,
  idle_weeks: 2, idle_delta: -2, down_delta: -3, unpaid_delta: -8,
  leave_at: 20, leave_chance: 0.3,
  fee_base: 200, fee_spread: 0.25, fee_low_rep: 0.2, fee_low_loyalty: 0.25, low_loyalty_min: 20, low_loyalty_max: 39,
  reliability_min: 30, reliability_max: 80,
  sink_away_at: 100, pc_sunk_at: 100, pc_sunk_leave: 70, follow_affinity: 80, follow_sink: 40,
  see_skills: ['investigate', 'streetwise'], see_base: 10, see_per_affinity: 20, see_per_hide: 2,
}

const NUM_FIELDS: Array<[keyof RosterRules, number, number]> = [
  ['cap_base', 0, 100], ['cap_per_face', 0, 20], ['party_max', 1, 4], ['tagalong_max', 0, 10],
  ['recruit_base', 1, 60], ['recruit_affinity_step', 1, 100], ['recruit_per_tier', 0, 20], ['recruit_think_margin', 0, 20],
  ['loyalty_start', 0, 100], ['loyalty_rescued', 0, 100], ['loyalty_introduced', 0, 100],
  ['idle_weeks', 1, 52], ['leave_at', 0, 100], ['low_loyalty_min', 0, 100], ['low_loyalty_max', 0, 100],
  ['fee_base', 0, 100000], ['reliability_min', 0, 100], ['reliability_max', 0, 100],
  ['sink_away_at', 1, 1000], ['pc_sunk_at', 1, 1000], ['pc_sunk_leave', 0, 100], ['follow_affinity', 0, 100], ['follow_sink', 0, 1000],
  ['see_base', 0, 60], ['see_per_affinity', 1, 100], ['see_per_hide', 0, 20],
]
const RATIO_FIELDS: Array<[keyof RosterRules, number, number]> = [['leave_chance', 0, 1], ['fee_spread', 0, 1], ['fee_low_rep', 0, 5], ['fee_low_loyalty', 0, 5]]
const NEG_FIELDS: Array<keyof RosterRules> = ['idle_delta', 'down_delta', 'unpaid_delta']
const TEXT_FIELDS: Array<keyof RosterRules> = ['face_path', 'face_tree']

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const [key, lo, hi] of NUM_FIELDS) if (e[key] !== undefined && !(isSafeInt(e[key]) && e[key] >= lo && e[key] <= hi)) p.push(`${key} 要是 ${lo}～${hi} 的整數`)
  for (const [key, lo, hi] of RATIO_FIELDS) if (e[key] !== undefined && !(typeof e[key] === 'number' && Number.isFinite(e[key]) && e[key] >= lo && e[key] <= hi)) p.push(`${key} 要是 ${lo}～${hi} 的數字`)
  for (const key of NEG_FIELDS) if (e[key] !== undefined && !(isSafeInt(e[key]) && e[key] <= 0)) p.push(`${key} 要是 0 或負整數（忠誠的減少）`)
  for (const key of TEXT_FIELDS) if (e[key] !== undefined && !isText(e[key])) p.push(`${key} 要是文字`)
  if (e.see_skills !== undefined && !(Array.isArray(e.see_skills) && e.see_skills.length > 0 && e.see_skills.every(isText))) p.push('see_skills 要是基本功 id 的陣列（至少一個）')
  if (e.reliability_min !== undefined && e.reliability_max !== undefined && isSafeInt(e.reliability_min) && isSafeInt(e.reliability_max) && e.reliability_min > e.reliability_max) p.push('reliability_min 不能比 reliability_max 大')
  if (e.low_loyalty_min !== undefined && e.low_loyalty_max !== undefined && isSafeInt(e.low_loyalty_min) && isSafeInt(e.low_loyalty_max) && e.low_loyalty_min > e.low_loyalty_max) p.push('low_loyalty_min 不能比 low_loyalty_max 大')
  if (e.trust !== undefined) p.push(...trustProblems(e.trust))
  return p
}

/** trust 的寫法（載入時；npc 查不查得到在 ready 查，trustRefProblems）。每一條以「trust」開頭（rosterRules 照它略過整個 trust）。 */
function trustProblems(t: unknown): string[] {
  if (!isRecord(t)) return ['trust 要是物件：{ affinity, flags }']
  const p: string[] = []
  const extra = Object.keys(t).filter((key) => !TRUST_KEYS.includes(key))
  if (extra.length > 0) p.push(`trust 只能寫 ${TRUST_KEYS.join('、')}（多了 ${extra.join('、')}）`)
  if (!(isSafeInt(t.affinity) && t.affinity >= 0 && t.affinity <= 100)) p.push('trust.affinity 要是 0～100 的整數（親密度的門檻）')
  if (!isRecord(t.flags)) p.push('trust.flags 要是物件：npc 的 id → 旗標名')
  else {
    for (const [npc, flag] of Object.entries(t.flags)) {
      if (!isText(npc)) p.push('trust.flags：npc 的 id 不能是空的')
      else if (typeof flag === 'string' && flag.startsWith(TRUST_FLAG_PREFIX)) p.push(`trust.flags.${npc}：旗標名不寫 ${TRUST_FLAG_PREFIX}（引擎會加），拿到 ${JSON.stringify(flag)}`)
      else if (!isTrustFlagName(flag)) p.push(`trust.flags.${npc}：旗標名要是小寫英文、數字、底線，拿到 ${JSON.stringify(flag)}`)
    }
  }
  return p
}

/**
 * trust.flags 的 npc 查不查得到（ready 時）。每一筆 roster_rule 都查；訊息開頭是「roster_rule/<id>.trust.flags.<npc>：」
 * （世界包的逐筆剔除與測試世界的濾掉照它指到那一筆）。
 * 世界裡一筆 npc 內容都沒有時略過（工單寫「npc 內容種類沒有時」；核心一定登記 npc 這個種類，所以照「沒有任何 npc 內容」讀）：
 * 規則包單獨載入或檢查時（還沒疊基本世界）不多出 13 條（engine/tests/data/M7-data-packs.test.ts 2046、engine/tests/studio/IMP-1-cli.test.ts 2034）。
 */
export function trustRefProblems(k: Pick<Kernel, 'content'>): string[] {
  if (!k.content.hasKind('npc') || k.content.list('npc').length === 0) return []
  const p: string[] = []
  for (const e of k.content.list<ContentEntry & { trust?: unknown }>(RULE_KIND)) {
    if (!isRecord(e.trust) || !isRecord(e.trust.flags)) continue
    for (const npc of Object.keys(e.trust.flags)) if (!k.content.has('npc', npc)) p.push(`${RULE_KIND}/${e.id}.trust.flags.${npc}：npc 內容裡沒有 ${npc} 這個人`)
  }
  return p
}

/** 現在生效的規則：資料 roster_rule/default 蓋掉內建的預設（格式不對的欄位忽略）。 */
export function rosterRules(k: Pick<Kernel, 'content'>): RosterRules {
  const e = k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default')
  const out: RosterRules = { ...DEFAULT_ROSTER_RULES }
  if (!e) return out
  const bad = new Set(ruleProblems(e).map((m) => m.split(/[ .：]/)[0]))
  for (const key of Object.keys(out) as Array<keyof RosterRules>) {
    if (e[key] === undefined || bad.has(key)) continue
    ;(out[key] as unknown) = e[key]
  }
  // 信任旗標：資料有寫、寫法對才有（內建的預設沒有）
  if (isRecord(e.trust) && !bad.has('trust')) out.trust = { affinity: e.trust.affinity as number, flags: { ...(e.trust.flags as Record<string, string>) } }
  return out
}

/**
 * 委託做完的那一刻要立的信任旗標（NPC_SYSTEM 10.3；dev/work/0iq-b.md 2.2、dev/work/0iw-a.md 第 1 節）：先照 state.party 的順序、
 * 再照這一趟的同行（名冊的 tagalong，召集時排的；角色要還在）的順序，略過主角、同一人只看一次；trust.flags 寫了他、
 * `story:<旗標>` 還不是 true、親密度 ≥ trust.affinity 的人。同行的人只有 trust.flags 有列才算（沒列的本來就不看）；
 * 不在隊上、也不是同行的人不算；沒有 trust 是空的。
 * 只看這一刻的親密度（不回溯：先做完委託、之後親密度才到的，下一次一起做完委託才立；使用者 2026-12-16）。
 * 同行也算是使用者 2026-12-16 的決定（久我玲不是行者、只能同行，原本立不起 cp_rei_trust；0iw-A）。
 */
export function trustDue(k: Pick<Kernel, 'content' | 'meters'>, state: GameState): Array<{ who: string; key: string }> {
  const trust = rosterRules(k).trust
  if (!trust) return []
  const out: Array<{ who: string; key: string }> = []
  const along = tagalongOf(state).filter((id) => own(state.actors, id))
  for (const id of new Set([...state.party, ...along])) {
    if (id === state.pc || !own(trust.flags, id)) continue
    const key = `${TRUST_FLAG_PREFIX}${trust.flags[id]}`
    if (state.flags[key] === true || out.some((x) => x.key === key)) continue
    if (meterOf(k, state, 'affinity', id) < trust.affinity) continue
    out.push({ who: id, key })
  }
  return out
}

// ---- 路數與階數（actor.ext.paths；DATA 第 8 節）----

export interface PathRow {
  path: string
  slot: string
  tier: number
}

export function pathsOf(state: Pick<GameState, 'actors'>, id: string): PathRow[] {
  const raw = own(state.actors, id) ? state.actors[id]!.ext.paths : undefined
  return Array.isArray(raw) ? raw.filter((r): r is PathRow => isRecord(r) && isText(r.path) && isSafeInt(r.tier)).map((r) => ({ path: r.path, slot: String(r.slot ?? ''), tier: r.tier })) : []
}

/** 是不是行者：有路數（成員的角色帶 ext.paths）。街坊與職員沒有。 */
export const isRunner = (state: Pick<GameState, 'actors'>, id: string): boolean => pathsOf(state, id).length > 0

/** 主職階數：slot 是 main 的那一列；沒有 main 取最高的一列；沒有路數是 0。 */
export function mainTier(state: Pick<GameState, 'actors'>, id: string): number {
  const rows = pathsOf(state, id)
  const main = rows.find((r) => r.slot === 'main')
  return main ? main.tier : Math.max(0, ...rows.map((r) => r.tier))
}

/** 人面階數：這個人的路數裡屬於人面那棵樹的最高階；技能的衍生數值 face_tier 有人註冊就也算（取大的）；讀不到是 0。 */
export function faceTier(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, id: string): number {
  const rules = rosterRules(k)
  let tier = pathTierOf(k, state, id, rules.face_path) // 主角學的也算
  for (const r of pathsOf(state, id)) {
    if (r.path === rules.face_path || k.content.get<ContentEntry & { tree?: unknown }>('path', r.path)?.tree === rules.face_tree) tier = Math.max(tier, r.tier)
  }
  if (own(state.actors, id) && k.stats.hasStat('face_tier')) tier = Math.max(tier, k.stats.stat(state, id, 'face_tier'))
  return Math.max(0, tier)
}

// ---- 容量 ----

/** 名冊容量：3 ＋ mod(魅力) ＋ 人面階數 × 2。沒有這個角色是 0。 */
export function rosterCap(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, id: string | null = state.pc): number {
  if (id === null || !own(state.actors, id)) return 0
  const rules = rosterRules(k)
  return Math.max(0, rules.cap_base + attrMod(k.stats.effectiveAttr(state, id, 'charm')) + faceTier(k, state, id) * rules.cap_per_face)
}

/** 這個人替名冊多出來的位子：人面階數 × cap_per_face，加上衍生數值 roster_cap 的加值（人脈、共鳴、裝備）。 */
function seatsOf(k: Pick<Kernel, 'content' | 'stats'>, state: GameState, id: string): number {
  const parts = k.stats.hasStat('roster_cap') ? k.stats.statParts(state, id, 'roster_cap').filter((p) => p.source !== 'base') : []
  return faceTier(k, state, id) * rosterRules(k).cap_per_face + parts.reduce((s, p) => s + p.value, 0)
}

/**
 * 現在的名冊容量（招募、進名冊、名冊畫面都問這個）：主角的衍生數值 roster_cap（roster 自己定義，基礎是 rosterCap；
 * 共鳴、裝備的加值算在 stat 的 providers 裡，例：掮客共鳴 1 的 +1，M7-skill-keys K4）。數值還沒定義（只裝了 model 的測試）就照 rosterCap。
 * 多出來的位子（seatsOf）看隊上最高的一個，不加總（使用者 2026-12-28；G13）；底數與魅力一律是主角的。容量變小時名冊上的人不動，只是進不了新的人。
 */
export function capOf(k: Pick<Kernel, 'content' | 'stats'>, state: GameState): number {
  const pc = state.pc
  if (pc === null || !own(state.actors, pc)) return 0
  const cap = k.stats.hasStat('roster_cap') ? k.stats.stat(state, pc, 'roster_cap') : rosterCap(k, state)
  const mates = state.party.filter((id) => id !== pc && own(state.actors, id))
  if (mates.length === 0) return cap
  return cap + Math.max(0, Math.floor(Math.max(...mates.map((id) => seatsOf(k, state, id))) - seatsOf(k, state, pc)))
}

/** 名冊現在有幾個人。 */
export const rosterSize = (state: Pick<GameState, 'ext'>): number => Object.keys(readRoster(state).members).length

// ---- 有空沒有 ----

/** 這個人身上有沒有這個狀態（到期的不算；沒寫到期的一直算）。 */
export function hasCondition(state: Pick<GameState, 'actors' | 'time'>, id: string, condition: string): boolean {
  const a = own(state.actors, id) ? state.actors[id] : undefined
  if (!a) return false
  const now = toMinutes(state.time)
  return a.conditions.some((c) => c.id === condition && (c.until === undefined || c.until > now))
}

/** 現在沒空的原因，一條一個狀態（給玩家看的完整句子）；有空是空的。 */
export function busyReasons(state: Pick<GameState, 'actors' | 'time'>, id: string): string[] {
  const name = nameOf(state, id)
  return BUSY_CONDITIONS.filter((c) => hasCondition(state, id, c)).map((c) => BUSY_TEXT[c](name))
}

/** 人不在的狀況（派工等在忙、躲風頭、被抓）：不能同行；受傷的人還是可以同行（只是不能上場）。 */
const ABSENT_CONDITIONS = ['busy', 'lying_low', 'arrested'] as const

/** 這個人不能同行的原因（完整句子）；可以是空的。 */
export function absentReasons(state: Pick<GameState, 'actors' | 'time'>, id: string): string[] {
  const name = nameOf(state, id)
  return ABSENT_CONDITIONS.filter((c) => hasCondition(state, id, c)).map((c) => BUSY_TEXT[c](name))
}

/** 這一趟的同行：召集時排的，扣掉後來被派出去、躲起來、被抓走的（那些人不在主角身邊）。 */
export function tagalongOf(state: Pick<GameState, 'actors' | 'time' | 'ext'>): string[] {
  return readRoster(state).tagalong.filter((id) => absentReasons(state, id).length === 0)
}

// ---- 招募 ----

export interface DcMod {
  label: string
  value: number
}

/** 招募的 DC 與每一條來源（合計就是 dc，還沒加存檔的難度偏移）。親密度與信譽沒有人定義時當 0。 */
export function recruitDc(k: Pick<Kernel, 'content' | 'meters'>, state: GameState, id: string): { dc: number; mods: DcMod[] } {
  const rules = rosterRules(k)
  const mods: DcMod[] = [{ label: '招募的底', value: rules.recruit_base }]
  const affinity = meterOf(k, state, 'affinity', id)
  const step = Math.floor(affinity / rules.recruit_affinity_step)
  if (step !== 0) mods.push({ label: `親密度 ${affinity}`, value: -step })
  const tier = mainTier(state, id)
  const rep = repTierOf(meterOf(k, state, 'rep'))
  const gap = Math.max(0, tier - rep)
  if (gap > 0) mods.push({ label: `他的主職 ${tier} 階，你的信譽階序是 ${rep}`, value: rules.recruit_per_tier * gap })
  return { dc: mods.reduce((s, m) => s + m.value, 0), mods }
}

/** 還不是角色的人給玩家看的名字：內容裡 npc 的名字，查不到是「這個人」；不露內部的 id（v0.1.7）。 */
export function strangerName(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'actors'>, id: string): string {
  if (own(state.actors, id)) return nameOf(state, id)
  const name = k.content.hasKind('npc') ? (k.content.get('npc', id) as { name?: unknown } | undefined)?.name : undefined
  return typeof name === 'string' && name.trim() !== '' ? name.trim() : '這個人'
}

/** 現在能不能招募他：回傳擋住的原因（給玩家看的完整句子），可以就是 null。 */
export function recruitBlock(k: Pick<Kernel, 'content' | 'stats' | 'meters'>, state: GameState, id: string | undefined): string | null {
  if (id === undefined || id === '') return '要先指定對象。'
  if (id === state.pc) return '你不用招募自己。'
  if (!own(state.actors, id)) return `還不認識${strangerName(k, state, id)}：要先認識對方。`
  const name = state.actors[id]!.name
  const r = readRoster(state)
  if (own(r.members, id)) return `${name}已經在你的名冊上了。`
  // 列成候選的街坊（任務、事件裡救的人；NPC_SYSTEM 10.7）招得進名冊，只是進不了隊伍（v0.1.7：以前列成候選卻永遠招不了）
  if (!isRunner(state, id) && !r.candidates.some((c) => c.who === id)) return `${name}不是行者，沒辦法招募（街坊與職員只能同行）。`
  if (r.thinking.includes(id)) return `${name}說要再想想：睡一覺之後才能再問。`
  const cap = capOf(k, state)
  const size = Object.keys(r.members).length
  if (size >= cap) return `名冊滿了（${size}／${cap}）：要先騰出位子才能再招募。`
  return null
}

// ---- 出場費與薪水 ----

/** 他拿的是出場費還是分紅；不在名冊上是 null。 */
export function payOf(state: Pick<GameState, 'ext'>, id: string): PayKind | null {
  return readRoster(state).members[id]?.pay ?? null
}

/** 照人固定的浮動（−fee_spread～+fee_spread）：同一個人、同一局永遠一樣。 */
function spreadOf(state: Pick<GameState, 'rng'>, rules: RosterRules, id: string): number {
  return rules.fee_spread * ((((hash32('roster_fee', state.rng.seed, id) >>> 0) % 2001) / 1000) - 1)
}

/**
 * 他一件委託的出場費：主職階數² × 200 ×（1 ± 25%，照人固定）；信譽階序比他低再 +20%；忠誠 20～39 再 +25%。
 * 拿分紅的、不在名冊上的人是 0。同一個人每次問數字都一樣（浮動只看種子與他的 id）。
 */
export function feeOf(k: Pick<Kernel, 'content' | 'meters'>, state: GameState, id: string): number {
  if (payOf(state, id) !== 'fee' || !own(state.actors, id)) return 0
  const rules = rosterRules(k)
  const tier = Math.max(1, mainTier(state, id))
  let fee = tier * tier * rules.fee_base * (1 + spreadOf(state, rules, id))
  if (repTierOf(meterOf(k, state, 'rep')) < tier) fee *= 1 + rules.fee_low_rep
  const loyalty = meterOf(k, state, 'loyalty', id)
  if (loyalty >= rules.low_loyalty_min && loyalty <= rules.low_loyalty_max) fee *= 1 + rules.fee_low_loyalty
  return Math.round(fee)
}

/** 這一週要付的薪水：只有設了週薪的成員（拿分紅的不在這裡）；照角色 id 排。給每週帳單接（order 8、付現金）。 */
export function weeklyPay(state: Pick<GameState, 'ext' | 'actors'>): Array<{ who: string; name: string; amount: number }> {
  const r = readRoster(state)
  return Object.keys(r.members).sort()
    .filter((id) => r.members[id]!.pay === 'fee' && r.members[id]!.weekly !== undefined)
    .map((id) => ({ who: id, name: nameOf(state, id), amount: r.members[id]!.weekly! }))
}

// ---- 進名冊要用的幾個數字 ----

/** 這個來源的忠誠起始值。 */
export function startLoyalty(rules: RosterRules, source: CandidateSource | undefined): number {
  return source === 'rescued' ? rules.loyalty_rescued : source === 'introduced' ? rules.loyalty_introduced : rules.loyalty_start
}

/** 可靠度：生成時決定、照人固定（同一局同一個人永遠一樣），落在規則的範圍裡。 */
export function reliabilityOf(state: Pick<GameState, 'rng'>, rules: RosterRules, id: string): number {
  const span = rules.reliability_max - rules.reliability_min
  return rules.reliability_min + ((hash32('roster_reliability', state.rng.seed, id) >>> 0) % (span + 1))
}
