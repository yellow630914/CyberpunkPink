// L6 功能 arena 的資料與純函式：規則（內建的預設加資料蓋掉）、設施的欄位、狀態的形狀（state.ext.arena）、這裡能不能打。
// 規格：LEWD_SYSTEM 第 6 節（感官擂台：用戰鬥規則，只有神經傷害，比誰先過載，可以下注）；EVENTS 4.7 節（擂台的邀約）；CORE_RULES 4.2 節（過載）；
// dev/adr/0019 P62、第十四節；dev/work/M4-venues.md。
//
// 內容種類：
//   arena_rule  { id: 'default', weapon: { class, dice, type: 'neural' }, odds: { base, per_cap_diff, min, max }, fee, daily }：蓋掉下面 DEFAULT_ARENA_RULES 的數字
//   arena_foe   { id, foe, name?, text?, grades?, venues?, weight?, tags? }：擂台的常客；每天從裡面抽 daily 個當今天的對手（arenaToday；M7-engine-followups-2 第 2 項）
//   arena_field 競技場的場地（field.ts；0cs-5）：{ id, name, text, mode, cover?, field?, nodes?, soft?, facilities?, grades?, weight?, tags? }
//   facility_type 的欄位 arena: { grades: number[], stake_max?: number, tags?: string[], rule?, mode?, fee?, fields?, ladder? }（world 的設施種類；這個功能只讀這一欄；tags 是內容篩選的題材標籤；
//     rule overload（預設，比誰先過載）或 ko（一方全員退出就輸）；mode meat（預設）或 net（網內）；fee 報名費（蓋過 arena_rule.fee）；fields 限定場地；ladder 排名賽 { ranks, prize }）
//
// 狀態 state.ext.arena：{ wins, losses, announce, ladder? }（形狀見 ArenaState；只經由報告裡的 ext 變更寫；沒有排名賽就沒有 ladder 這個鍵）。

import type { ContentEntry, GameState, Kernel } from '../../core'
import { clone, deriveRng, isRecord, isSafeInt, tagsAllowed } from '../../core'

export const OWNER = 'arena'
export const EXT = 'arena'
export const RULE_KIND = 'arena_rule'
export const FACILITY_TYPE_KIND = 'facility_type'
export const FOE_KIND = 'arena_foe'
export const ENTER_ACTION = 'arena.enter'
export const RESULT_ACTION = 'arena.result'
/** 觸發點（EVENTS 4.7 節的擂台事件、輸的一方的後續）：where 帶 won */
export const RESULT_POINT = 'arena_result'
/** battle.field.arena 的值：這一場的輸贏（站在主角那一邊說） */
export const FIELD_KEY = 'arena'
export const WON = 'won'
export const LOST = 'lost'

export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

// ---- 規則 ----

export interface ArenaWeapon {
  /** 武器的類型（weapon_class 的 id） */
  class: string
  /** 傷害骰的顆數（蓋掉類型的） */
  dice: number
  type: 'neural'
}

export interface ArenaOdds {
  /** 雙方感載上限一樣高時的賠率（1 ＝ 一賠一） */
  base: number
  /** 對手的感載上限每比你高 1 點，賠率加多少（比你低就減） */
  per_cap_diff: number
  min: number
  max: number
}

export interface ArenaRules {
  weapon: ArenaWeapon
  odds: ArenaOdds
  /** 報名費 */
  fee: number
  /** 每天從 arena_foe 抽幾個當今天的對手（1～20） */
  daily: number
}

export const DEFAULT_ARENA_RULES: ArenaRules = {
  weapon: { class: 'neural_melee', dice: 3, type: 'neural' },
  odds: { base: 1, per_cap_diff: 0.02, min: 0.5, max: 3 },
  fee: 0,
  daily: 5,
}

const isDaily = (v: unknown): v is number => isSafeInt(v) && v >= 1 && v <= 20

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.weapon !== undefined) {
    const w = e.weapon
    if (!isRecord(w)) p.push('weapon 要是 { class, dice, type: neural }')
    else {
      if (w.class !== undefined && !isText(w.class)) p.push('weapon.class 要是武器類型的 id')
      if (w.dice !== undefined && !(isSafeInt(w.dice) && w.dice >= 1 && w.dice <= 20)) p.push('weapon.dice 要是 1～20 的整數')
      if (w.type !== undefined && w.type !== 'neural') p.push("weapon.type 只能是 'neural'（擂台只有神經傷害）")
    }
  }
  if (e.odds !== undefined) {
    const o = e.odds
    if (!isRecord(o)) p.push('odds 要是 { base, per_cap_diff, min, max }')
    else {
      for (const key of ['base', 'per_cap_diff', 'min', 'max'] as const) if (o[key] !== undefined && !(isNum(o[key]) && o[key] >= 0 && o[key] <= 100)) p.push(`odds.${key} 要是 0～100 的數字`)
      const min = isNum(o.min) ? o.min : DEFAULT_ARENA_RULES.odds.min
      const max = isNum(o.max) ? o.max : DEFAULT_ARENA_RULES.odds.max
      if (min > max) p.push('odds.min 不能大於 odds.max')
    }
  }
  if (e.fee !== undefined && !(isSafeInt(e.fee) && e.fee >= 0)) p.push('fee 要是 0 以上的整數')
  if (e.daily !== undefined && !isDaily(e.daily)) p.push('daily 要是 1～20 的整數（每天幾個對手）')
  return p
}

/** 現在生效的規則：資料 arena_rule/default 蓋掉內建的預設（格式不對的欄位忽略）。 */
export function arenaRules(k: Pick<Kernel, 'content'>): ArenaRules {
  const d = DEFAULT_ARENA_RULES
  const out: ArenaRules = { weapon: { ...d.weapon }, odds: { ...d.odds }, fee: d.fee, daily: d.daily }
  const e = k.content.hasKind(RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default') : undefined
  if (!e) return out
  if (isRecord(e.weapon)) {
    if (isText(e.weapon.class)) out.weapon.class = e.weapon.class
    if (isSafeInt(e.weapon.dice) && e.weapon.dice >= 1 && e.weapon.dice <= 20) out.weapon.dice = e.weapon.dice
  }
  if (isRecord(e.odds)) {
    for (const key of ['base', 'per_cap_diff', 'min', 'max'] as const) {
      const v = e.odds[key]
      if (isNum(v) && v >= 0 && v <= 100) out.odds[key] = v
    }
    if (out.odds.min > out.odds.max) out.odds = { ...d.odds }
  }
  if (isSafeInt(e.fee) && e.fee >= 0) out.fee = e.fee
  if (isDaily(e.daily)) out.daily = e.daily
  return out
}

// ---- 設施 ----

/** 設施種類的 arena 欄位。 */
export interface ArenaFacility {
  grades: number[]
  stake_max?: number
  /**
   * 這個擂台屬的題材標籤（內容篩選；LEWD_SYSTEM 第 9 節）：玩家在內容篩選關掉其中一個，這個擂台不開給他報名（arenaBlock 回原因、格子上的報名項目帶 block）。
   * 沒寫就不受篩選（擂台本身是戰鬥規則，LEWD_SYSTEM 第 9 節「機制本身不受影響」）。
   */
  tags?: string[]
  /** overload（預設）：比誰先過載、發一把神經武器；ko：用自己的裝備，一方全員退出就輸（過載不分勝負） */
  rule?: ArenaRuleKind
  /** meat（預設）：現實的戰場；net：網內戰 */
  mode?: ArenaModeKind
  /** 報名費（蓋過規則表 arena_rule 的 fee） */
  fee?: number
  /** 限定的場地 id（arena_field）；沒寫照 arena_field.facilities 找 */
  fields?: string[]
  /** 排名賽：ranks 由高到低（第一列是第 1 名）、prize[名次 − 1] 是那一名每週一的獎金 */
  ladder?: ArenaLadder
}

export type ArenaRuleKind = 'overload' | 'ko'
export type ArenaModeKind = 'meat' | 'net'
export const ARENA_RULE_KINDS: readonly string[] = ['overload', 'ko']
export const ARENA_MODE_KINDS: readonly string[] = ['meat', 'net']

export interface LadderRank {
  name: string
  /** 這個擂台的勝場到這個數就是這個名次 */
  wins: number
}

export interface ArenaLadder {
  ranks: LadderRank[]
  prize: number[]
}

/** 一座有排名賽的擂台上，主角的紀錄（state.ext.arena.ladder 的值；鍵是設施種類）。 */
export interface LadderRec {
  /** 在這座擂台贏的場數（輸了不扣） */
  wins: number
  /** 現在的名次（1 起算；勝場不夠任何一列時是 ranks 的列數 + 1） */
  rank: number
  /** 最近一次領獎金的那一週（weekNumberOf）；沒領過是 0 */
  paid_week: number
}

/** 排名賽的格式：ranks 至少一列、wins 由高到低（不增）；prize 是非負整數的陣列。 */
export function ladderProblems(raw: unknown): string[] {
  if (!isRecord(raw)) return ['arena.ladder 要是 { ranks: [{ name, wins }], prize: [第 1 名…] }']
  const p: string[] = []
  const ranks = raw.ranks
  if (!(Array.isArray(ranks) && ranks.length > 0)) p.push('arena.ladder.ranks 要是 [{ name, wins }]（至少一列，由高到低）')
  else {
    let last = Infinity
    ranks.forEach((r, i) => {
      if (!(isRecord(r) && isText(r.name) && isSafeInt(r.wins) && r.wins >= 0)) p.push(`arena.ladder.ranks 的第 ${i + 1} 列要是 { name, wins }（wins 是 0 以上的整數）`)
      else {
        if (r.wins > last) p.push(`arena.ladder.ranks 要由高到低寫：第 ${i + 1} 列的 wins 比上一列大`)
        last = r.wins
      }
    })
  }
  if (raw.prize !== undefined && !(Array.isArray(raw.prize) && raw.prize.every((x) => isSafeInt(x) && x >= 0))) p.push('arena.ladder.prize 要是 0 以上的整數陣列')
  return p
}

/** 名次：1 ＋ 第一個「wins ≤ 這座擂台的勝場」那一列的索引；沒有一列夠格是列數 + 1。ladder 要是 ladderProblems 查過的。 */
export function rankOf(ladder: ArenaLadder, wins: number): number {
  const at = ladder.ranks.findIndex((r) => r.wins <= wins)
  return at < 0 ? ladder.ranks.length + 1 : at + 1
}

/** 這個名次每週一的獎金（沒寫的是 0）。 */
export const prizeOf = (ladder: ArenaLadder, rank: number): number => ladder.prize?.[rank - 1] ?? 0

const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)
const isGrade = (g: unknown): g is number => isSafeInt(g) && g >= 1 && g <= 5

/** 設施種類的 arena 欄位格式（世界的 facility_type 不檢查它，這個功能 ready 時查）。 */
export function facilityFieldProblems(raw: unknown): string[] {
  if (!isRecord(raw)) return ['arena 要是 { grades, stake_max?, tags?, rule?, mode?, fee?, fields?, ladder? }']
  const p: string[] = []
  if (!(Array.isArray(raw.grades) && raw.grades.length > 0 && raw.grades.every(isGrade))) p.push('arena.grades 要是 1～5 的整數陣列（至少一個）')
  if (raw.stake_max !== undefined && !(isSafeInt(raw.stake_max) && raw.stake_max >= 0)) p.push('arena.stake_max 要是 0 以上的整數')
  if (raw.tags !== undefined && !isTextList(raw.tags)) p.push('arena.tags 要是題材標籤 id 的陣列')
  if (raw.rule !== undefined && !(typeof raw.rule === 'string' && ARENA_RULE_KINDS.includes(raw.rule))) p.push('arena.rule 要是 overload 或 ko')
  if (raw.mode !== undefined && !(typeof raw.mode === 'string' && ARENA_MODE_KINDS.includes(raw.mode))) p.push('arena.mode 要是 meat 或 net')
  if (raw.fee !== undefined && !(isSafeInt(raw.fee) && raw.fee >= 0)) p.push('arena.fee 要是 0 以上的整數')
  if (raw.fields !== undefined && !isTextList(raw.fields)) p.push('arena.fields 要是場地 id（arena_field）的陣列')
  if (raw.ladder !== undefined) p.push(...ladderProblems(raw.ladder))
  return p
}

type FacilityTypeEntry = ContentEntry & { name?: unknown; arena?: unknown }

/** 現在站的設施是不是擂台（用條件 at_facility 問；沒有人註冊就沒有擂台）。 */
export function arenaHere(k: Kernel, state: GameState): { type: string; name: string; facility: ArenaFacility } | null {
  if (!k.conditions.kinds().includes('at_facility') || !k.content.hasKind(FACILITY_TYPE_KIND)) return null
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  for (const t of k.content.list<FacilityTypeEntry>(FACILITY_TYPE_KIND)) {
    if (t.arena === undefined || facilityFieldProblems(t.arena).length > 0) continue
    if (!k.conditions.test({ kind: 'at_facility', types: [t.id] }, ctx)) continue
    const a = t.arena as ArenaFacility
    return {
      type: t.id, name: isText(t.name) ? t.name : t.id,
      facility: {
        grades: [...a.grades], ...(a.stake_max !== undefined ? { stake_max: a.stake_max } : {}), ...(a.tags !== undefined ? { tags: [...a.tags] } : {}),
        ...(a.rule !== undefined ? { rule: a.rule } : {}), ...(a.mode !== undefined ? { mode: a.mode } : {}), ...(a.fee !== undefined ? { fee: a.fee } : {}),
        ...(a.fields !== undefined ? { fields: [...a.fields] } : {}), ...(a.ladder !== undefined ? { ladder: clone(a.ladder) } : {}),
      },
    }
  }
  return null
}

/** 這個擂台的題材有沒有被玩家在內容篩選關掉：關掉的話回原因（一句），沒有是 null。 */
export function arenaFilterBlock(state: Pick<GameState, 'rules'>, here: { name: string; facility: ArenaFacility }): string | null {
  return tagsAllowed(state.rules, here.facility.tags) ? null : `${here.name}的題材被你在內容篩選關掉了，不開給你報名。`
}

// ---- 今天的對手（arena_foe） ----

/** 擂台的常客（內容種類 arena_foe）。 */
export interface ArenaFoeEntry extends ContentEntry {
  /** 對手：敵人的 id（enemy），或角色的 id（常駐擂台的 NPC；開打時要在 state.actors 裡） */
  foe: string
  /** 顯示的名字；沒寫用敵人或角色的名字 */
  name?: string
  /** 一句介紹（畫面列在名字下面） */
  text?: string
  /** 會出現在哪幾級的場次；沒寫是那個擂台的每一級。和擂台的 grades 交集是空的就不會被抽到 */
  grades?: number[]
  /** 只出現在哪幾種擂台（facility_type 的 id）；沒寫是每一個擂台 */
  venues?: string[]
  /** 被抽到的權重（大於 0，預設 1） */
  weight?: number
  /** 題材標籤（內容篩選）：玩家關掉其中一個，這個對手不會被抽到 */
  tags?: string[]
}

/** arena_foe 的格式（validate；引用的敵人與設施種類在 ready 時查）。 */
export function foeProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.foe)) p.push('foe 要是敵人或角色的 id')
  if (!isText(e.name)) p.push('name 要是一段文字（場上叫這位常客的名字）')
  if (e.text !== undefined && !isText(e.text)) p.push('text 要是一段文字')
  if (e.grades !== undefined && !(Array.isArray(e.grades) && e.grades.length > 0 && e.grades.every(isGrade))) p.push('grades 要是 1～5 的整數陣列（至少一個）')
  if (e.venues !== undefined && !(isTextList(e.venues) && e.venues.length > 0)) p.push('venues 要是設施種類 id 的陣列（至少一個）')
  if (e.weight !== undefined && !(isNum(e.weight) && e.weight > 0)) p.push('weight 要是大於 0 的數字')
  if (e.tags !== undefined && !isTextList(e.tags)) p.push('tags 要是題材標籤 id 的陣列')
  return p
}

/** 今天的一個對手（arenaToday 的一列）。 */
export interface ArenaToday {
  /** arena_foe 的 id */
  id: string
  /** 報名用的對手 id（enterDraft 的 foe） */
  foe: string
  name: string
  text: string | null
  /** 今天這個對手打第幾級的場次（enterDraft 的 grade） */
  grade: number
}

/**
 * 現在站的擂台今天的對手（照級別、再照名字排）：從 arena_foe 裡（venues 對得上這種擂台、grades 和擂台有交集、題材沒被關掉）照權重抽 daily 個（規則表，預設 5），
 * 每一個再從能打的級別裡抽一級。只看種子、第幾天、站在哪一格擂台（游標固定成 0，讀檔重來相同；同一天不會變）。不在擂台、或沒有 arena_foe 是空陣列。純函式。
 */
export function arenaToday(k: Kernel, state: GameState): ArenaToday[] {
  const here = arenaHere(k, state)
  if (!here || !k.content.hasKind(FOE_KIND)) return []
  const grades = here.facility.grades
  const pool = k.content.list<ArenaFoeEntry>(FOE_KIND)
    .filter((e) => foeProblems(e as unknown as Record<string, unknown>).length === 0)
    .filter((e) => e.venues === undefined || e.venues.includes(here.type))
    .filter((e) => tagsAllowed(state.rules, e.tags))
    .map((e) => ({ e, grades: (e.grades ?? grades).filter((g) => grades.includes(g)) }))
    .filter((x) => x.grades.length > 0)
    .sort((a, b) => (a.e.id < b.e.id ? -1 : a.e.id > b.e.id ? 1 : 0))
  const where = `${state.location.block ?? ''}/${state.location.facility ?? ''}`
  const rng = deriveRng({ seed: state.rng.seed, cursor: 0 }, `arena/today/${here.type}/${where}`, state.time.day)
  const want = Math.min(pool.length, arenaRules(k).daily)
  const out: ArenaToday[] = []
  const left = [...pool]
  while (out.length < want && left.length > 0) {
    const total = left.reduce((sum, x) => sum + (x.e.weight ?? 1), 0)
    let roll = rng.next() * total
    let at = left.length - 1
    for (let i = 0; i < left.length; i++) {
      roll -= left[i]!.e.weight ?? 1
      if (roll < 0) { at = i; break }
    }
    const { e, grades: can } = left.splice(at, 1)[0]!
    const name = e.name ?? state.actors[e.foe]?.name ?? (k.content.hasKind('enemy') ? (k.content.get<ContentEntry & { name?: unknown }>('enemy', e.foe)?.name as string | undefined) : undefined) ?? e.foe
    out.push({ id: e.id, foe: e.foe, name: isText(name) ? name : e.foe, text: e.text ?? null, grade: can[rng.int(0, can.length - 1)]! })
  }
  return out.sort((a, b) => a.grade - b.grade || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
}

// ---- 狀態 ----

/** 剛打完、還沒寫 arena.result 的那一場（報告掛鉤寫完就清掉）。 */
export interface Announce {
  /** 主角贏了嗎（沒打完的是 false） */
  won: boolean
  /** 沒有打完（脫離之類）：押的錢沒動，也沒有觸發點 */
  void: boolean
  stake: number
  odds: number
  /** 錢實際動了多少（贏是正的、輸是負的） */
  delta: number
  foe: string
  grade: number
  /** 擂台寫了 rule 才有（where.rule） */
  rule?: string
  /** 這一場抽到的場地 id（where.field） */
  field?: string
  /** 有排名賽的擂台：打完這一場之後的名次（where.rank，字串） */
  rank?: number
  /** 對手的 id（敵人或場上的人）與性別（知道才有）：觸發點把他帶給事件（0lz） */
  who?: string
  gender?: string
}

/** 最近一次打贏的對手（之後在擂台遇到的「上次輸給你的那個人」就是他；0lz）。actor 是本來就在場上的人 */
export interface Beaten { name: string; gender?: string; actor?: string }

/** 擂台常客的標籤帶的對象性別（內容篩選的題材標籤）。 */
const TAG_GENDER: Record<string, string> = { male_partner: 'male', female_partner: 'female', femboy_partner: 'femboy', trans_partner: 'trans_f', futa_partner: 'futa' }

/** 這個對手是哪個性別：常客（arena_foe）的對象標籤指得出唯一一個才有。 */
export function foeGender(k: Pick<Kernel, 'content'>, foe: string): string | undefined {
  if (!k.content.hasKind('arena_foe')) return undefined
  const found = new Set(k.content.list<ContentEntry & { foe?: unknown; tags?: string[] }>('arena_foe').filter((e) => e.foe === foe).flatMap((e) => (e.tags ?? []).map((t) => TAG_GENDER[t]).filter((g): g is string => !!g)))
  return found.size === 1 ? [...found][0] : undefined
}

export interface ArenaState {
  wins: number
  losses: number
  beaten?: Beaten
  announce: Announce | null
  /** 有排名賽的擂台的紀錄（鍵是設施種類）；沒有就沒有這個鍵 */
  ladder?: Record<string, LadderRec>
}

export const blankArena = (): ArenaState => ({ wins: 0, losses: 0, announce: null })

/** 寫回 state.ext.arena 的值：沒有排名賽的紀錄就不帶 ladder（沒寫新鍵的擂台，存下來的和改之前逐位元組相同）。 */
export function arenaValue(a: ArenaState): Record<string, unknown> {
  return {
    wins: a.wins, losses: a.losses, announce: a.announce,
    ...(a.beaten ? { beaten: a.beaten } : {}),
    ...(a.ladder && Object.keys(a.ladder).length > 0 ? { ladder: a.ladder } : {}),
  }
}

/** 讀 state.ext.arena：沒有、或形狀不對的部分當成空的（回傳的是複製品）。 */
export function readArena(state: Pick<GameState, 'ext'>): ArenaState {
  const raw = state.ext[EXT]
  const r = isRecord(raw) ? raw : {}
  const a = r.announce
  const announce: Announce | null = isRecord(a) && isSafeInt(a.stake) && isSafeInt(a.delta) && isNum(a.odds) && isText(a.foe) && isSafeInt(a.grade)
    ? {
      won: a.won === true, void: a.void === true, stake: a.stake, odds: a.odds, delta: a.delta, foe: a.foe, grade: a.grade,
      ...(isText(a.rule) ? { rule: a.rule } : {}), ...(isText(a.field) ? { field: a.field } : {}), ...(isSafeInt(a.rank) && a.rank >= 1 ? { rank: a.rank } : {}),
      ...(isText(a.who) ? { who: a.who } : {}), ...(isText(a.gender) ? { gender: a.gender } : {}),
    }
    : null
  const ladder: Record<string, LadderRec> = {}
  if (isRecord(r.ladder)) {
    for (const [type, v] of Object.entries(r.ladder)) {
      if (!isRecord(v) || !isSafeInt(v.wins) || v.wins < 0 || !isSafeInt(v.rank) || v.rank < 1) continue
      ladder[type] = { wins: v.wins, rank: v.rank, paid_week: isSafeInt(v.paid_week) && v.paid_week > 0 ? v.paid_week : 0 }
    }
  }
  return {
    wins: isSafeInt(r.wins) && r.wins > 0 ? r.wins : 0, losses: isSafeInt(r.losses) && r.losses > 0 ? r.losses : 0, announce,
    ...(Object.keys(ladder).length > 0 ? { ladder } : {}),
    ...(isRecord(r.beaten) && isText(r.beaten.name) ? { beaten: { name: r.beaten.name, ...(isText(r.beaten.gender) ? { gender: r.beaten.gender } : {}), ...(isText(r.beaten.actor) ? { actor: r.beaten.actor } : {}) } } : {}),
  }
}
