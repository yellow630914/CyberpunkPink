// L4 規則核心：閒話（MEDIA 13.3 節；dev/adr/0026 第七節；dev/work/M7-post-core.md；不變式 1532～1537）。
//
// 閒話是城裡在傳的一句話，只有字，沒有持續的數值效果（使用者 2026-12-04 題 4）。照區域狀態（core/rules/district.ts）的先例放在核心：
//   1. 存放：state.buzz = { seq, list }（選填、不升存檔版本；buzzLogOf 把沒有、壞掉的當空的，壞的單筆略過）
//   2. 寫入：只經變更 buzz.add 與 buzz.end；內容與 AI 經效果 buzz（發文用 from: 'post'、ref: 'sp<n>'），提早平息經效果 buzz_end（只有內建的；
//      M7-engine-followups-3 第 5 項、M7-plan DR：輿論戰的滅火、洗白贏了，內容在議題的 on_end 寫它）
//   3. 讀：唯一的查詢入口 buzzList（純函式、不帶 kernel、不看內容篩選；條件 buzz 用它）；
//      畫面與 AI 的讀法 buzzView、buzzText（{{buzz}}）在它上面略過玩家關掉的內容標籤（玩家自己的設定，不是審核）
// 傳到哪裡、還在不在傳都照時間現算：熱度 1 只在產生的那一區，熱度 2 滿 24 小時之後全城，熱度 3 與沒有區的一律全城；
// 熱度 1、2 存 7 天、熱度 3 存 14 天；同時最多 30 則。提早壓下去只有 buzz_end（從最熱的開始；dev/adr/0033 第五節，補 ADR 0026 7.3 節）。
// 全部暫定（使用者 2026-12-04；dev/adr/0026）。

import type { BuzzAbout, BuzzEntry, BuzzHeat, BuzzLog, BuzzQuery, Change, ClampNote, GameState } from '../types'
import type { ContentRegistry } from '../content/registry'
import type { ChangeRegistry } from '../state/changes'
import { isId, isRecord, isSafeInt } from '../util/sanitize'
import { MINUTES_PER_DAY, toMinutes } from '../util/time'
import type { Condition, ConditionRegistry } from './conditions'
import { districtLeftText } from './district'
import type { Effect, EffectBudget, EffectDef, EffectRegistry, EffectStepCtx } from './effects'
import { tagsAllowed } from './versions'

/** 同時最多幾則（buzz.add 套用時超過就丟最舊的）。 */
export const BUZZ_MAX = 30
/** 一則最多幾個字。 */
export const BUZZ_TEXT_MAX = 80
/** 熱度 2 產生多久之後傳到全城（分鐘）：擬稿寫「隔天」，做成滿 24 小時（暫定，待裁決 F）。 */
export const BUZZ_SPREAD_MINUTES = 24 * 60
/** 一則最多幾個內容標籤。 */
export const BUZZ_TAGS_MAX = 8

/** 一則存幾天：熱度 1、2 是 7 天，熱度 3 是 14 天。 */
export function buzzKeepDays(heat: number): number {
  return heat >= 3 ? 14 : 7
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const textLen = (v: string): number => Array.from(v).length
const isHeat = (v: unknown): v is BuzzHeat => v === 1 || v === 2 || v === 3
const idList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isId)
const isTags = (v: unknown): v is string[] => Array.isArray(v) && v.length <= BUZZ_TAGS_MAX && v.every(isText)
const KEY = /^b(\d+)$/
const keyNum = (key: string): number => Number(KEY.exec(key)?.[1] ?? 0)

function closedKeys(at: string, raw: Record<string, unknown>, keys: readonly string[]): string[] {
  return Object.keys(raw).filter((k) => !keys.includes(k)).map((k) => `${at}${k}：沒有這個欄位（可以寫的：${keys.join('、')}）`)
}

const ENTRY_KEYS = ['at', 'district', 'heat', 'about', 'text', 'fact', 'source', 'ref', 'adult', 'tags'] as const
const ABOUT_KEYS = ['pc', 'people', 'factions'] as const

/** 一則閒話每一欄的型別（key 以外；buzz.add 與讀存檔共用）。closed：多的鍵也算錯（buzz.add 用）。 */
function entryProblems(e: unknown, closed: boolean): string[] {
  if (!isRecord(e)) return ['entry 要是一個物件']
  const p: string[] = closed ? closedKeys('entry.', e, ENTRY_KEYS) : []
  if (!isSafeInt(e.at)) p.push('entry.at 要是整數的分鐘數')
  if (e.district !== undefined && !isId(e.district)) p.push('entry.district 要是區的 id')
  if (!isHeat(e.heat)) p.push('entry.heat 要是 1～3')
  const a = e.about
  if (!isRecord(a)) p.push('entry.about 要是 { pc?: true, people: id[], factions: id[] }')
  else {
    if (closed) p.push(...closedKeys('entry.about.', a, ABOUT_KEYS))
    if (a.pc !== undefined && a.pc !== true) p.push('entry.about.pc 只能寫 true')
    if (!idList(a.people)) p.push('entry.about.people 要是人的 id 的陣列')
    if (!idList(a.factions)) p.push('entry.about.factions 要是勢力的 id 的陣列')
    if (a.pc !== true && idList(a.people) && idList(a.factions) && a.people.length === 0 && a.factions.length === 0) p.push('entry.about 至少要關於一個對象（主角、人或勢力）')
  }
  if (!(isText(e.text) && textLen(e.text) <= BUZZ_TEXT_MAX)) p.push(`entry.text 要是 1～${BUZZ_TEXT_MAX} 字的一句話`)
  if (typeof e.fact !== 'boolean') p.push('entry.fact 要是布林')
  if (!isText(e.source)) p.push('entry.source 要是非空的文字')
  if (e.ref !== undefined && !isText(e.ref)) p.push('entry.ref 要是非空的文字')
  if (e.adult !== undefined && e.adult !== true) p.push('entry.adult 只能寫 true')
  if (e.tags !== undefined && !isTags(e.tags)) p.push(`entry.tags 要是最多 ${BUZZ_TAGS_MAX} 個非空的文字`)
  return p
}

/** 一則閒話的乾淨複製（只留認得的欄位；沒寫的不留 undefined）。呼叫前要先驗過。 */
function normalEntry(key: string, e: Record<string, unknown>): BuzzEntry {
  const a = e.about as Record<string, unknown>
  const about: BuzzAbout = { ...(a.pc === true ? { pc: true as const } : {}), people: [...(a.people as string[])], factions: [...(a.factions as string[])] }
  return {
    key, at: e.at as number, ...(e.district !== undefined ? { district: e.district as string } : {}), heat: e.heat as BuzzHeat, about,
    text: e.text as string, fact: e.fact as boolean, source: e.source as string,
    ...(e.ref !== undefined ? { ref: e.ref as string } : {}), ...(e.adult === true ? { adult: true as const } : {}),
    ...(e.tags !== undefined ? { tags: [...(e.tags as string[])] } : {}),
  }
}

/**
 * state.buzz 的唯讀版（回傳新物件；改它不會改到狀態）：沒有、不是物件的當 { seq: 0, list: [] }；seq 不是 0 以上的整數當 0；
 * 壞掉的單筆（key 不是 b<數字>、欄位的型別不對、key 和前面的重複）略過。seq 至少是清單裡最大的 key 的數字（下一則不會撞號）。
 */
export function buzzLogOf(state: Pick<GameState, 'buzz'>): BuzzLog {
  const raw = state.buzz as unknown
  if (!isRecord(raw)) return { seq: 0, list: [] }
  const list: BuzzEntry[] = []
  const seen = new Set<string>()
  if (Array.isArray(raw.list)) for (const e of raw.list) {
    if (!isRecord(e) || typeof e.key !== 'string' || !KEY.test(e.key) || seen.has(e.key) || entryProblems(e, false).length) continue
    seen.add(e.key)
    list.push(normalEntry(e.key, e))
  }
  const seq = isSafeInt(raw.seq) && raw.seq >= 0 ? raw.seq : 0
  return { seq: list.reduce((m, b) => Math.max(m, keyNum(b.key)), seq), list }
}

/** 這一則傳到什麼時候為止（不含）：產生的時刻加上存的天數。 */
export function buzzUntil(b: Pick<BuzzEntry, 'at' | 'heat'>): number {
  return b.at + buzzKeepDays(b.heat) * MINUTES_PER_DAY
}

/**
 * 這一則在 now 這一刻傳不傳得到 district（null 是「只看全城的」）。沒有區、熱度 3、熱度 2 而且產生滿 BUZZ_SPREAD_MINUTES 的是全城，
 * 任何 district（含 null）都對上；其他只有產生的那一區對上。不看還在不在傳（buzzList 看）。
 */
export function buzzReaches(b: Pick<BuzzEntry, 'at' | 'heat' | 'district'>, district: string | null, now: number): boolean {
  if (b.district === undefined || b.heat === 3 || (b.heat === 2 && now - b.at >= BUZZ_SPREAD_MINUTES)) return true
  return district !== null && district === b.district
}

/** 排序：熱度高的在前；同熱度新的（at 大的）在前；再照 key 的數字由大到小。 */
const byHeat = (a: BuzzEntry, b: BuzzEntry): number => b.heat - a.heat || b.at - a.at || keyNum(b.key) - keyNum(a.key)

const limitOf = (n: unknown): number | undefined => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.floor(n)) : undefined)

/**
 * 唯一的查詢入口（純函式、不帶 kernel、不寫存檔）：q.at（沒寫是現在）這一刻還在傳、而且每一個寫了的條件都對上的閒話，
 * 照熱度、新舊、key 排好；q.limit 取前幾則。不看內容篩選（條件 buzz 用它；畫面與 AI 用 buzzView）。
 */
export function buzzList(state: Pick<GameState, 'buzz' | 'time' | 'location'>, q: BuzzQuery = {}): BuzzEntry[] {
  const now = typeof q.at === 'number' && Number.isFinite(q.at) ? q.at : toMinutes(state.time)
  const here = state.location?.district ?? null
  const out = buzzLogOf(state).list.filter((b) => {
    if (!(now < buzzUntil(b))) return false
    if (q.here && !buzzReaches(b, here, now)) return false
    if (q.district !== undefined && !buzzReaches(b, q.district, now)) return false
    if (q.npc !== undefined && !b.about.people.includes(q.npc)) return false
    if (q.faction !== undefined && !b.about.factions.includes(q.faction)) return false
    if (q.pc && b.about.pc !== true) return false
    if (q.min_heat !== undefined && b.heat < q.min_heat) return false
    if (q.fact !== undefined && b.fact !== q.fact) return false
    return true
  }).sort(byHeat)
  const limit = limitOf(q.limit)
  return limit === undefined ? out : out.slice(0, limit)
}

// ---- 畫面與 AI 的讀法 ----

type BK = { content: Pick<ContentRegistry, 'get' | 'has' | 'hasKind'> }

const nameField = (k: BK, kind: string, id: string, field: string): string | undefined => {
  if (!k.content.hasKind(kind)) return undefined
  const v = (k.content.get(kind, id) as Record<string, unknown> | undefined)?.[field]
  return typeof v === 'string' && v ? v : undefined
}
/** 區的名字（沒有內容照 id）。 */
const districtNameOf = (k: BK, id: string): string => nameField(k, 'district', id, 'name') ?? id
/** 人的名字：npc 內容的 name，或存檔裡角色的 name，都沒有照 id。 */
function personNameOf(k: BK, state: Pick<GameState, 'actors'>, id: string): string {
  const n = nameField(k, 'npc', id, 'name')
  if (n) return n
  const a = state.actors && Object.hasOwn(state.actors, id) ? state.actors[id] : undefined
  return typeof a?.name === 'string' && a.name ? a.name : id
}
/** 勢力的名字：faction 內容的 short，沒有照 name，再沒有照 id。 */
const factionNameOf = (k: BK, id: string): string => nameField(k, 'faction', id, 'short') ?? nameField(k, 'faction', id, 'name') ?? id

/** buzzView 的一列。 */
export interface BuzzRow {
  key: string
  /** 產生的時刻（總分鐘；動態牆照它排、照它算往回看的天數） */
  at: number
  text: string
  heat: BuzzHeat
  /** 產生的區；沒有是 null */
  district: string | null
  /** 區的名字（沒有內容照 id）；沒有區是 null */
  districtName: string | null
  /** 現在已經傳到全城 */
  citywide: boolean
  /** 傳到什麼時候為止（總分鐘，不含） */
  until: number
  /** 還剩幾分鐘 */
  left: number
  /** 「剩 N 天」這一類（districtLeftText） */
  leftText: string
  source: string
  adult: boolean
  about: { pc: boolean; people: Array<{ id: string; name: string }>; factions: Array<{ id: string; name: string }> }
}

type ViewState = Pick<GameState, 'buzz' | 'time' | 'location' | 'rules' | 'actors'>

/**
 * 給畫面（動態牆的城市傳聞、人物卡的「最近在傳」、社群畫面）：buzzList 的結果略過內容篩選關掉的標籤（tagsAllowed），
 * 加上名字、區名、剩多久。q.limit 在略過之後才算（先拿全部再取前幾則）。唯讀。
 */
export function buzzView(k: BK, state: ViewState, q: BuzzQuery = {}): BuzzRow[] {
  const now = typeof q.at === 'number' && Number.isFinite(q.at) ? q.at : toMinutes(state.time)
  const { limit: rawLimit, ...rest } = q
  const shown = buzzList(state, rest).filter((b) => tagsAllowed(state.rules, b.tags))
  const limit = limitOf(rawLimit)
  return (limit === undefined ? shown : shown.slice(0, limit)).map((b) => {
    const until = buzzUntil(b)
    return {
      key: b.key, at: b.at, text: b.text, heat: b.heat, district: b.district ?? null, districtName: b.district !== undefined ? districtNameOf(k, b.district) : null,
      citywide: buzzReaches(b, null, now), until, left: until - now, leftText: districtLeftText(until - now), source: b.source, adult: b.adult === true,
      about: {
        pc: b.about.pc === true,
        people: b.about.people.map((id) => ({ id, name: personNameOf(k, state, id) })),
        factions: b.about.factions.map((id) => ({ id, name: factionNameOf(k, id) })),
      },
    }
  })
}

/** 提示詞變數 {{buzz}}：傳到主角所在那一區的閒話，略過內容篩選之後的前 3 則的字，一行一則；沒有是空字串。 */
export function buzzText(k: BK, state: ViewState): string {
  return buzzView(k, state, { here: true, limit: 3 }).map((r) => r.text).join('\n')
}

// ---- 變更 ----

export interface BuzzAddChange extends Change {
  op: 'buzz.add'
  entry: Omit<BuzzEntry, 'key'>
}

/** 變更 buzz.add（createRulesKernel 呼叫）：套用時先清掉到期的、發號 b<seq>，超過 BUZZ_MAX 丟最舊的（照 at，同時的照 key 的數字小的先丟）。 */
export function registerBuzzChanges(changes: ChangeRegistry): void {
  changes.register<BuzzAddChange>({
    op: 'buzz.add', owner: 'core',
    validate: (_s, c) => entryProblems(c.entry, true),
    apply: (state, c) => {
      const log = buzzLogOf(state)
      const now = toMinutes(state.time)
      log.list = log.list.filter((b) => now < buzzUntil(b))
      log.seq += 1
      log.list.push(normalEntry(`b${log.seq}`, c.entry as unknown as Record<string, unknown>))
      const over = log.list.length - BUZZ_MAX
      if (over > 0) {
        const drop = new Set([...log.list].sort((a, b) => a.at - b.at || keyNum(a.key) - keyNum(b.key)).slice(0, over).map((b) => b.key))
        log.list = log.list.filter((b) => !drop.has(b.key))
      }
      state.buzz = log
    },
    describe: () => null,
  })
  changes.register<BuzzEndChange>({
    op: 'buzz.end', owner: 'core',
    validate: (_s, c) => (Array.isArray(c.keys) && c.keys.length > 0 && c.keys.every((x) => typeof x === 'string' && KEY.test(x)) ? [] : ['keys 要是閒話的 key（b<數字>）的陣列，至少一個']),
    // 拿掉那幾則（不存在、已經到期被清掉的略過）；不動 seq
    apply: (state, c) => {
      const log = buzzLogOf(state)
      const drop = new Set(c.keys)
      log.list = log.list.filter((b) => !drop.has(b.key))
      state.buzz = log
    },
    describe: () => null,
  })
}

export interface BuzzEndChange extends Change {
  op: 'buzz.end'
  /** 要平息的那幾則的 key */
  keys: string[]
}

// ---- 效果 buzz ----

export interface BuzzEffect extends Effect {
  kind: 'buzz'
  text: string
  npc?: string
  faction?: string
  pc?: true
  heat?: number
  district?: string
  fake?: boolean
  adult?: boolean
  tags?: string[]
  /** 來源（發文是 sp<n>）：只有內建的寫得進去（AI 的拿掉） */
  ref?: string
  /** 從哪裡來（發文是 post）：只有內建的寫得進去；沒寫是 event */
  from?: string
}

const EFFECT_KEYS = ['kind', 'asked', 'text', 'npc', 'faction', 'pc', 'heat', 'district', 'fake', 'adult', 'tags', 'ref', 'from']
const END_KEYS = ['kind', 'asked', 'npc', 'faction', 'pc', 'district', 'count']

// ---- 效果 buzz_end ----

/**
 * 效果 buzz_end（M7-engine-followups-3 第 5 項；dev/work/M7-media-followups.md 第三節）：平息還在傳的閒話。只有內建的能寫（ai: false：事件資料、議題的 on_end）。
 * 對象 npc、faction、pc 至少寫一個（同 buzz，封閉清單）；district 是「傳到這一區的」（沒寫不看地方）；count 是最多幾則（1～BUZZ_MAX，沒寫全部）。
 * 照 buzzList 的順序（熱度高的先、同熱度新的先）取 count 則，發 buzz.end。一則都沒有時整筆拿掉、記一則提醒（「沒有可以平息的閒話」）。
 */
export interface BuzzEndEffect extends Effect {
  kind: 'buzz_end'
  npc?: string
  faction?: string
  pc?: true
  district?: string
  count?: number
}

function endProblems(raw: Record<string, unknown>, content: Pick<ContentRegistry, 'has' | 'hasKind'>, state: Pick<GameState, 'actors'>, formatOnly = false): string[] {
  const p = closedKeys('', raw, END_KEYS)
  if (raw.npc === undefined && raw.faction === undefined && raw.pc === undefined) p.push('npc、faction、pc 至少寫一個（平息關於誰的閒話）')
  if (raw.npc !== undefined) {
    const ok = isId(raw.npc) && (formatOnly || (content.hasKind('npc') && content.has('npc', raw.npc)) || (!!state.actors && Object.hasOwn(state.actors, raw.npc)))
    if (!ok) p.push(`npc：${JSON.stringify(raw.npc)} 查不到這個人`)
  }
  if (raw.faction !== undefined && !(isId(raw.faction) && (!content.hasKind('faction') || content.has('faction', raw.faction)))) p.push(`faction：${JSON.stringify(raw.faction)} 查不到這個勢力`)
  if (raw.pc !== undefined && raw.pc !== true) p.push('pc 只能寫 true')
  if (raw.district !== undefined && !(isId(raw.district) && (!content.hasKind('district') || content.has('district', raw.district)))) p.push(`district：${JSON.stringify(raw.district)} 查不到這一區`)
  if (raw.count !== undefined && !(Number.isInteger(raw.count) && (raw.count as number) >= 1 && (raw.count as number) <= BUZZ_MAX)) p.push(`count 要是 1～${BUZZ_MAX} 的整數`)
  return p
}

/** buzz_end 這一筆會平息哪幾則（buzzList 的順序，取 count 則）。 */
export function buzzEndTargets(state: Pick<GameState, 'buzz' | 'time' | 'location'>, e: Pick<BuzzEndEffect, 'npc' | 'faction' | 'pc' | 'district' | 'count'>): BuzzEntry[] {
  return buzzList(state, {
    ...(e.npc !== undefined ? { npc: e.npc } : {}), ...(e.faction !== undefined ? { faction: e.faction } : {}), ...(e.pc ? { pc: true } : {}),
    ...(e.district !== undefined ? { district: e.district } : {}), ...(e.count !== undefined ? { limit: e.count } : {}),
  })
}
const CONDITION_KEYS = ['kind', 'npc', 'faction', 'pc', 'here', 'min_heat', 'fact']

/** 這一則的對象查不查得到：人是 npc 內容（有 npc 種類時）或存檔裡的角色；勢力、區有那一種內容時要查得到。 */
function effectProblems(raw: Record<string, unknown>, content: Pick<ContentRegistry, 'has' | 'hasKind'>, state: Pick<GameState, 'actors'>, formatOnly = false): string[] {
  const p = closedKeys('', raw, EFFECT_KEYS)
  if (!(isText(raw.text) && textLen(raw.text) <= BUZZ_TEXT_MAX)) p.push(`text 要是 1～${BUZZ_TEXT_MAX} 字的一句話`)
  if (raw.npc === undefined && raw.faction === undefined && raw.pc === undefined) p.push('npc、faction、pc 至少寫一個（這則閒話關於誰）')
  if (raw.npc !== undefined) {
    // 只驗格式（formatOnly，M7-engine-H BO10）時存檔裡的角色查不到：人只要是 id
    const ok = isId(raw.npc) && (formatOnly || (content.hasKind('npc') && content.has('npc', raw.npc)) || (!!state.actors && Object.hasOwn(state.actors, raw.npc)))
    if (!ok) p.push(`npc：${JSON.stringify(raw.npc)} 查不到這個人`)
  }
  if (raw.faction !== undefined && !(isId(raw.faction) && (!content.hasKind('faction') || content.has('faction', raw.faction)))) p.push(`faction：${JSON.stringify(raw.faction)} 查不到這個勢力`)
  if (raw.pc !== undefined && raw.pc !== true) p.push('pc 只能寫 true')
  if (raw.heat !== undefined && !isHeat(raw.heat)) p.push('heat 要是 1～3')
  if (raw.district !== undefined && !(isId(raw.district) && (!content.hasKind('district') || content.has('district', raw.district)))) p.push(`district：${JSON.stringify(raw.district)} 查不到這一區`)
  if (raw.fake !== undefined && typeof raw.fake !== 'boolean') p.push('fake 要是布林')
  if (raw.adult !== undefined && typeof raw.adult !== 'boolean') p.push('adult 要是布林')
  if (raw.tags !== undefined && !isTags(raw.tags)) p.push(`tags 要是最多 ${BUZZ_TAGS_MAX} 個非空的文字`)
  if (raw.ref !== undefined && !isText(raw.ref)) p.push('ref 要是非空的文字')
  if (raw.from !== undefined && !isText(raw.from)) p.push('from 要是非空的文字')
  return p
}

/** 效果的區：沒寫是主角所在的區；主角不在任何一區時沒有（全城）。 */
const effectDistrict = (e: BuzzEffect, state: Pick<GameState, 'location'>): string | undefined => e.district ?? state.location?.district

/** 效果與條件 buzz（createRulesKernel 呼叫）。 */
export function registerBuzzRules(k: BK, effects: EffectRegistry, conditions: ConditionRegistry): void {
  const dropped = (e: BuzzEffect): { effect: null; note: Omit<ClampNote, 'path'> } => ({ effect: null, note: { from: e.district ?? null, to: null, notice: '閒話只能從你現在所在的這一區傳出去，這一筆沒有算。' } })
  const effect: EffectDef<BuzzEffect> = {
    kind: 'buzz', owner: 'core',
    guide: { name: '閒話', fields: { text: '1～80 字的一句話', npc: '人的 id（npc、faction、pc 至少寫一個：這則閒話關於誰）', faction: '勢力的 id', pc: 'true：關於主角', fake: '選填，true 是假消息' } },
    validate: (raw, ctx) => effectProblems(raw, ctx.content, ctx.state, ctx.formatOnly === true),
    // AI 的（cap）一件事最多一則；其他照寫
    budget: (e, ctx): EffectBudget<BuzzEffect> | null => (ctx.level === 'cap'
      ? { group: 'buzz', amount: 1, min: 0, max: 1, resize: () => e, notice: () => '一件事最多放出一則閒話，多的沒有算。' }
      : null),
    // AI 的（cap）：ref、from 拿掉（不提醒）；不在主角所在的這一區（或主角不在任何一區）整筆拿掉；熱度夾成 1。一筆最多一則提醒，整筆拿掉的優先
    clamp: (e, ctx: EffectStepCtx) => {
      if (ctx.level !== 'cap') return { effect: e }
      const { ref: _ref, from: _from, ...rest } = e
      const here = ctx.state.location?.district
      if (!here || (e.district !== undefined && e.district !== here)) return dropped(e)
      const heat = e.heat ?? 1
      if (heat > 1) return { effect: { ...rest, heat: 1 }, note: { from: heat, to: 1, limit: 1, notice: 'AI 放出的閒話熱度最多 1，這一筆照 1 算。' } }
      return { effect: rest }
    },
    toChanges: (e, ctx) => {
      const builtin = ctx.source === 'builtin'
      const district = effectDistrict(e, ctx.state)
      const entry: Omit<BuzzEntry, 'key'> = {
        at: toMinutes(ctx.state.time), ...(district ? { district } : {}), heat: (e.heat ?? 1) as BuzzHeat,
        about: { ...(e.pc ? { pc: true as const } : {}), people: e.npc ? [e.npc] : [], factions: e.faction ? [e.faction] : [] },
        text: e.text, fact: e.fake !== true,
        // 來源不是內建的（AI 寫的、玩家要的）一律記 ai，ref 不寫（ref、from 是內建的記號）
        source: builtin ? (e.from ?? 'event') : 'ai',
        ...(builtin && e.ref !== undefined ? { ref: e.ref } : {}), ...(e.adult === true ? { adult: true as const } : {}),
        ...(e.tags?.length ? { tags: [...e.tags] } : {}),
      }
      return [{ op: 'buzz.add', entry } as BuzzAddChange]
    },
    describe: (e, ctx) => {
      if ((e.heat ?? 1) === 3) return `全城都在傳：${e.text}`
      const d = effectDistrict(e, ctx.state)
      return d ? `${districtNameOf(k, d)}開始有人在傳：${e.text}` : `城裡開始有人在傳：${e.text}`
    },
  }
  effects.register(effect)

  const whoOf = (e: BuzzEndEffect, state: Pick<GameState, 'actors'>): string => (e.npc !== undefined ? personNameOf(k, state, e.npc) : e.faction !== undefined ? factionNameOf(k, e.faction) : '你')
  const end: EffectDef<BuzzEndEffect> = {
    kind: 'buzz_end', owner: 'core', ai: false,
    validate: (raw, ctx) => endProblems(raw, ctx.content, ctx.state, ctx.formatOnly === true),
    // 一則都沒有：整筆拿掉，留一則提醒（不算錯，結算照走）
    clamp: (e, ctx: EffectStepCtx) => (buzzEndTargets(ctx.state, e).length > 0 ? { effect: e } : { effect: null, note: { from: 'buzz_end', to: null, notice: `沒有可以平息的閒話（關於${whoOf(e, ctx.state)}）。` } }),
    toChanges: (e, ctx) => {
      const keys = buzzEndTargets(ctx.state, e).map((b) => b.key)
      return keys.length > 0 ? [{ op: 'buzz.end', keys } as BuzzEndChange] : []
    },
    describe: (e, ctx) => `關於${whoOf(e, ctx.state)}的閒話平息了 ${buzzEndTargets(ctx.state, e).length} 則`,
  }
  effects.register(end)

  type BuzzCondition = Condition & { npc?: string; faction?: string; pc?: true; here?: true; min_heat?: number; fact?: boolean }
  conditions.register<BuzzCondition>({
    kind: 'buzz', owner: 'core',
    validate: (raw) => [
      ...closedKeys('', raw, CONDITION_KEYS),
      ...(raw.npc === undefined || isId(raw.npc) ? [] : ['npc 要是人的 id']),
      ...(raw.faction === undefined || isId(raw.faction) ? [] : ['faction 要是勢力的 id']),
      ...(raw.pc === undefined || raw.pc === true ? [] : ['pc 只能寫 true']),
      ...(raw.here === undefined || raw.here === true ? [] : ['here 只能寫 true']),
      ...(raw.min_heat === undefined || isHeat(raw.min_heat) ? [] : ['min_heat 要是 1～3']),
      ...(raw.fact === undefined || typeof raw.fact === 'boolean' ? [] : ['fact 要是布林']),
    ],
    // 有沒有一則還在傳、每一個寫了的條件都對上的閒話；不看內容篩選
    test: (c, { state }) => buzzList(state, {
      ...(c.npc !== undefined ? { npc: c.npc } : {}), ...(c.faction !== undefined ? { faction: c.faction } : {}),
      ...(c.pc ? { pc: true } : {}), ...(c.here ? { here: true } : {}),
      ...(c.min_heat !== undefined ? { min_heat: c.min_heat } : {}), ...(c.fact !== undefined ? { fact: c.fact } : {}),
    }).length > 0,
    describe: (c, { state }) => {
      const who = c.npc !== undefined ? personNameOf(k, state, c.npc) : c.faction !== undefined ? factionNameOf(k, c.faction) : c.pc ? '你' : ''
      return `要有${who ? `關於${who}的` : ''}閒話${c.here ? '傳到這一區' : '在傳'}`
    },
  })
}
