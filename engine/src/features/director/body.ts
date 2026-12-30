// L6 功能 director 的事件內文（M2-event-run）：格式、版本與分段的解開、結果的查找、登場角色代號的替換。純函式，不碰登錄表的登記。
// 規格：EVENTS 2.1、2.3、2.4、第 5 節；DATA 第 4、5 節（adult_scene 的物件、versions、stages、inherit、fallback）；dev/adr/0016 第四節。
//
// 事件內文的樣子（表頭的鍵由導演管：scope、triggers、where、when、requires、weight、weight_mods、category、blocking、repeat_days、tags、adult）：
//   一段的事件      { text, options }
//   多段的事件      { text?, stages: [{ text?, options } | { inherit, swap?, text?, options?, adult_scene? }] }
//                   swap（M7-engine-G BL10；dev/adr/0052 第四節）：{ 被換的角色: 換成的角色 }，例 { a: 'b' } 是「$a 換成 $b」；只換繼承來的正文與選項（同時換：{ a: 'b', b: 'a' } 是對調），
//                   這一段自己寫的 text、options、adult_scene 不換；鍵與值都要是 cast 的 role 或 pc
//   分版本的事件    { versions: { default, masc?, yuri? } }，每個版本自己是 { text, stages } 或 { text, options }
//                   版本物件另外可以寫 cast、requires（M7-engine-I IM5；dev/adr/0056 第一節）：cast 同一個 role 整筆換掉、新的接在後面；requires 是這一版另外要成立的條件
//                   （和事件的 requires 一起看，代號照事件的）。default 以外的版本可以不寫 text（用 default 的開頭）、不寫 stages／options（整份段落用 default 的，
//                   例：只換 cast 的男性主角版）；寫了 stages 的，一段可以 inherit default 的那一段再換選項或角色（stages.N 的 inherit、swap）
//   fallback        用到的標籤被關掉時改走哪一件（事件的 id）
//   cast            [{ role, npc? | known? | gen? | trigger? }]，最多 4 位（M7-engine-A）；role 是 $a～$d 的 a～d；trigger: 'with' 是觸發點帶的人（打工帶的夥伴）、'employer' 是那份工作的雇主（work 答；BO1）；gen 的格式與依版本的性別在 cast.ts
//   選項            { id?, text, need?, show_locked?, check?: [基本功, 屬性?, 難度], outcomes: { critical?, success?, fail?, fumble?, any? }, adult_scene?, flags?, ends?, ends_on? }
//                   adult_scene 不和 chain 以外的指示同寫；和 chain 同寫是「場景做完再接續」（M7-small-5；dev/adr/0060 第二節）
//   難度            階梯的名字（easy、normal、hard、extreme、legendary、mythic）或一個整數的 DC（問話 10 ＋ 等級 × 2 這類）
//   結果的每一筆    效果 { kind, ... }（由 k.effects 管），或指示 { kind: 'fight', foes, cover?, faction? }（簡寫 { kind: 'fight', faction?, grade?, ranks?, cover? }：
//                   沒寫 foes，敵人照預設組；M7-engine-G BL7，dev/adr/0052 第五節、run.ts 的 defaultFoes）、{ kind: 'chain', event }、{ kind: 'start', activity, setup? }、
//                   { kind: 'move', site | area | net, floor?, at? }（M6-sites；沒有 block 的 move 是指示，問掛點 director.move 變成開活動；寫 block 的 move 照舊是 world 的效果）
//                   start 開一種登記過、而且列在 event_rule 的 startable 的活動（預設只有輿論戰 opinion；M5-opinion-desk）
//                   fight 的兩種寫法都可以多寫 ambush: 'ally'｜'foe'（誰先手；直接交給核心開戰的 ambush。v0.1.9 H8）
//                   fight 的兩種寫法都可以多寫 on_win: [效果]（打贏了才給；M7-engine-H BO8、dev/adr/0054 第六節）：只收效果，代號在選的那一刻換好，
//                   帶在戰鬥的 origin.ext.on_win，戰鬥以 win 結束時導演（k.battle.onEnd）結算；輸、逃、投降都不給

import type { Condition, ContentEntry, Degree, GameState, Kernel } from '../../core'
import { ATTR_IDS, DC_TIERS, blankState, effectCtx, fillPlaceholders, formatCtx, isRecord, isSafeInt, placeholderIn, placeholderKey } from '../../core'
import { hasToken, isSeam, seamProblems } from './seams'
import { startableActivities } from './model'
import { VERSION_IDS, castForVersion, castProblems, versionCastProblems } from './cast'
import { chainTargetOf } from './chainTarget'

export { CAST_TRIGGERS, MAX_CAST, VERSION_IDS } from './cast'
export const OUTCOME_KEYS = ['critical', 'success', 'fail', 'fumble', 'any'] as const
export type OutcomeKey = (typeof OUTCOME_KEYS)[number]
export const SCENE_WHEN = ['always', 'success', 'fail'] as const
/** 事件的選項最多幾個（EVENTS 2.1）。「我要做別的」不算在內，它永遠多一個。 */
export const MAX_OPTIONS = 4
/** 數字 DC 的範圍。 */
export const DC_MIN = 1
export const DC_MAX = 40
/** 指示：不是效果，由執行器變成 launch。另外：沒有 block、寫了 site／area／net 的 move 也是指示（MOVE_TARGETS；isMoveDirective）。 */
export const DIRECTIVES = ['fight', 'chain', 'start'] as const
/** move 的三種去處（M6-sites；W101）：要地、任務區域、固定子網。寫了其中一個而沒有 block 的 move 是指示；回答的人是掛點 director.move。 */
export const MOVE_TARGETS = ['site', 'area', 'net'] as const
const MOVE_WHAT: Record<(typeof MOVE_TARGETS)[number], string> = { site: '要地', area: '任務區域', net: '固定子網' }
/** inherit 一路追下去最多幾層（防止互相指）。 */
const MAX_INHERIT = 8

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isTextList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)
/** 選項的 id：字母、數字、底線、冒號、點、減號（俘虜的「挑一個」用 pick:f1）。 */
const isOptionId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_:.-]{1,64}$/.test(v)

export interface SceneSpec {
  when: (typeof SCENE_WHEN)[number]
  /** 分圈的參與者；單人（solo: true）不寫 */
  circles?: string[][]
  /** 單人：一個人的場景（features/scene 的 setup.solo）；不帶 circles（M4-core-gaps 第 17 項） */
  solo?: boolean
  [field: string]: unknown
}

export interface OptionDef {
  id?: string
  text: string
  need?: Condition | Condition[]
  show_locked?: boolean | string
  check?: unknown[]
  outcomes?: Partial<Record<OutcomeKey, Array<Record<string, unknown>>>>
  adult_scene?: SceneSpec
  flags?: string[]
  ends?: boolean
  /** 只有擲到這幾種成功程度時才在這一段結束（沒列到的照常進下一段；0ma，C4-038） */
  ends_on?: Degree[]
  /** 選了這個選項就排的動態牆貼文與延遲的世界結果（M6-director-seams；結算時換成效果 feed／later，有人註冊才排） */
  feed?: Array<Record<string, unknown>>
  later?: Array<Record<string, unknown>>
}

export interface StageDef {
  text?: string
  options?: OptionDef[]
  inherit?: string
  /** 繼承來的正文與選項裡的角色代號換掉：{ a: 'b' } 是 $a 換成 $b（M7-engine-G BL10） */
  swap?: Record<string, string>
  adult_scene?: Record<string, unknown>
  /** 繼承來的選項一個一個改（M7-engine-I；dev/adr/0056 第一節）：選項的 id（沒寫 id 的是 o1、o2…）→ 要改的地方 */
  patch?: Record<string, OptionPatch>
  /** 繼承來的選項後面多接幾個（合起來最多 MAX_OPTIONS 個） */
  more?: OptionDef[]
}

/**
 * 一個繼承來的選項怎麼改（M7-engine-I；dev/adr/0056 第一節「選項同 default 第一段；……改成……」）：
 *   選項的欄位（text、need、show_locked、check、flags、ends、ends_on、feed、later）寫了就整格換掉；
 *   outcomes 照成功程度一格一格換（寫了 success 只換 success）；add 照成功程度接在那一格後面（「另加」）；
 *   adult_scene 只換寫出來的鍵（和 stage.adult_scene 一樣）；remove: true 拿掉這個選項。
 */
export interface OptionPatch {
  text?: string
  need?: Condition | Condition[]
  show_locked?: boolean | string
  check?: unknown[]
  outcomes?: OptionDef['outcomes']
  add?: OptionDef['outcomes']
  adult_scene?: Record<string, unknown>
  flags?: string[]
  ends?: boolean
  ends_on?: Degree[]
  feed?: Array<Record<string, unknown>>
  later?: Array<Record<string, unknown>>
  remove?: true
}
/** OptionPatch 收的鍵 */
const ENDS_ON: readonly string[] = ['critical', 'success', 'fail', 'fumble']
export const PATCH_KEYS = ['text', 'need', 'show_locked', 'check', 'outcomes', 'add', 'adult_scene', 'flags', 'ends', 'ends_on', 'feed', 'later', 'remove'] as const

export interface VersionDef {
  text?: string
  options?: OptionDef[]
  stages?: StageDef[]
  /** 這一版的登場角色（M7-engine-I IM5）：同一個 role 整筆換掉事件本身的那一筆，新的 role 接在後面 */
  cast?: CastSpec[]
  /** 這一版另外要成立的條件（和事件的 requires 一起看；不成立的版本不抽） */
  requires?: Condition | Condition[]
}

export interface CastSpec {
  role: string
  npc?: unknown
  known?: unknown
  gen?: unknown
  /** 觸發點帶的人：目前只有 'with'（打工帶的夥伴，觸發點 work 的 where.with） */
  trigger?: unknown
  /** 挑人的規則（M7-engine-I；cast.ts 檔頭） */
  pick?: unknown
  /** false：chain 帶出來時不沿用前一件同名的人（M7-engine-I BP3） */
  carry?: false
}

/** 事件內文用到的欄位（表頭的欄位在 model.ts 的 EventEntry）。 */
export interface EventBodyFields extends ContentEntry {
  text?: string
  options?: OptionDef[]
  stages?: StageDef[]
  versions?: Partial<Record<(typeof VERSION_IDS)[number], VersionDef>>
  fallback?: string
  cast?: CastSpec[]
  blocking?: boolean
  tags?: string[]
  scope?: string
  /** 事件收尾時排的動態牆貼文與延遲的世界結果（M6-director-seams） */
  feed?: Array<Record<string, unknown>>
  later?: Array<Record<string, unknown>>
}

/** 解開版本與 inherit 之後的內文：一段一段、每一段是正文與選項。 */
export interface ResolvedStage {
  text?: string
  options: Array<OptionDef & { id: string }>
}
export interface ResolvedBody {
  version: string
  /** 開頭的正文（只在第一段顯示） */
  text: string
  stages: ResolvedStage[]
}

/** 一個選項的檢定，整理成固定的樣子。 */
export interface CheckSpec {
  skill: string
  attr?: string
  dc: number | keyof typeof DC_TIERS
}

// ---- 檢定與難度 ----

export const isTier = (v: unknown): v is keyof typeof DC_TIERS => typeof v === 'string' && Object.prototype.hasOwnProperty.call(DC_TIERS, v)
export const isNumericDc = (v: unknown): v is number => isSafeInt(v) && v >= DC_MIN && v <= DC_MAX

/** [基本功, 屬性?, 難度] 整理成物件；格式不對回傳 null。 */
export function normalCheck(raw: unknown): CheckSpec | null {
  if (!Array.isArray(raw) || (raw.length !== 2 && raw.length !== 3)) return null
  const dc = raw[raw.length - 1]
  if (!isTier(dc) && !isNumericDc(dc)) return null
  if (!isText(raw[0])) return null
  if (raw.length === 3) return isText(raw[1]) ? { skill: raw[0], attr: raw[1], dc } : null
  return { skill: raw[0], dc }
}

// ---- 版本與分段的解開 ----

/** 這件事件有哪幾個版本（沒有分版本的只有 default）。 */
export function versionsOf(e: Pick<EventBodyFields, 'versions'>): string[] {
  return e.versions ? Object.keys(e.versions) : ['default']
}

const ownStages = (v: VersionDef): StageDef[] | null => (Array.isArray(v.stages) ? v.stages : Array.isArray(v.options) ? [{ options: v.options } as StageDef] : null)

/**
 * 一個版本的原始分段（還沒解 inherit）；沒有分版本的就是事件自己。
 * default 以外的版本沒寫 text 用 default 的開頭；沒寫 stages、options 整份段落用 default 的（M7-engine-I IM5；只換 cast 的版本）。
 */
function rawVersion(e: EventBodyFields, version: string): { text: string; stages: StageDef[] } | null {
  const v: VersionDef | undefined = e.versions ? e.versions[version as keyof NonNullable<EventBodyFields['versions']>] : e
  if (!v) return null
  const base: VersionDef | undefined = e.versions && version !== 'default' ? e.versions.default : undefined
  const stages = ownStages(v) ?? (base ? ownStages(base) : null) ?? []
  const text = typeof v.text === 'string' ? v.text : base && typeof base.text === 'string' ? base.text : ''
  return { text, stages }
}

const INHERIT_RE = /^(?:([a-z]+)\.)?stages\.(\d+)$/

/** 解一段的 inherit：回傳解開之後的一段，指不到回傳錯誤訊息（字串）。 */
function resolveStage(e: EventBodyFields, version: string, index: number, depth: number, seen: string[]): ResolvedStage | string {
  const here = rawVersion(e, version)
  const stage = here?.stages[index]
  if (!stage) return `沒有 ${version}.stages.${index} 這一段`
  const key = `${version}.${index}`
  if (!stage.inherit) return { ...(stage.text !== undefined ? { text: stage.text } : {}), options: normalOptions(stage.options ?? []) }
  if (depth >= MAX_INHERIT || seen.includes(key)) return `inherit 繞回了自己（${[...seen, key].join(' → ')}）`
  const m = INHERIT_RE.exec(stage.inherit)
  if (!m) return `inherit「${stage.inherit}」要寫成「版本.stages.第幾段」`
  const from = m[1] ?? version
  if (e.versions ? !e.versions[from as keyof NonNullable<EventBodyFields['versions']>] : from !== 'default' && from !== version) return `inherit「${stage.inherit}」指的版本 ${from} 不存在`
  const base = resolveStage(e, e.versions ? from : version, Number(m[2]), depth + 1, [...seen, key])
  if (typeof base === 'string') return base
  // swap 只換繼承來的（這一段自己寫的 text、options、patch、more 不換）；先換、再照 patch 改、接 more，最後蓋這一段的 adult_scene
  const swap = isRecord(stage.swap) ? (stage.swap as Record<string, string>) : undefined
  let options = stage.options ? normalOptions(stage.options) : base.options.map((o) => (swap ? swapRoles({ ...o }, swap) : { ...o }))
  if (!stage.options && (stage.patch !== undefined || stage.more !== undefined)) {
    const patched = patchOptions(options, stage.patch ?? {}, stage.more ?? [])
    if (typeof patched === 'string') return `${key}：${patched}`
    options = patched
  }
  const text = stage.text ?? (swap && base.text !== undefined ? swapRoles(base.text, swap) : base.text)
  // 這一段寫的 adult_scene 蓋在每個有 adult_scene 的選項上（只換掉寫出來的鍵）
  const scene = stage.adult_scene
  return {
    ...(text !== undefined ? { text } : {}),
    options: scene ? options.map((o) => (o.adult_scene ? { ...o, adult_scene: { ...o.adult_scene, ...scene } as SceneSpec } : o)) : options,
  }
}

/** 照 patch 改繼承來的選項、接上 more（M7-engine-I）；patch 指到沒有的選項、more 的 id 撞到、合起來超過上限回傳原因。 */
function patchOptions(base: Array<OptionDef & { id: string }>, patch: Record<string, OptionPatch>, more: OptionDef[]): Array<OptionDef & { id: string }> | string {
  for (const id of Object.keys(patch)) if (!base.some((o) => o.id === id)) return `patch 的 ${id} 不是繼承來的選項（有：${base.map((o) => o.id).join('、')}）`
  const out: Array<OptionDef & { id: string }> = []
  for (const o of base) {
    const pt = patch[o.id]
    if (!pt) { out.push(o); continue }
    if (pt.remove === true) continue
    const { add, outcomes, adult_scene: scene, remove: _r, ...fields } = pt
    const next: OptionDef & { id: string } = { ...o, ...(fields as Partial<OptionDef>) }
    if (outcomes || add) {
      const table: NonNullable<OptionDef['outcomes']> = { ...(o.outcomes ?? {}), ...(outcomes ?? {}) }
      for (const [k2, list] of Object.entries(add ?? {})) table[k2 as OutcomeKey] = [...(table[k2 as OutcomeKey] ?? []), ...(list ?? [])]
      next.outcomes = table
    }
    if (scene) next.adult_scene = { ...(o.adult_scene ?? {}), ...scene } as SceneSpec
    out.push(next)
  }
  const extra = more.map((o, i) => ({ ...o, id: o.id ?? `m${i + 1}` }))
  for (const o of extra) if (out.some((x) => x.id === o.id)) return `more 的選項 id ${o.id} 和繼承來的撞到了`
  const all = [...out, ...extra]
  if (all.length === 0) return '改完之後一個選項都不剩'
  if (all.length > MAX_OPTIONS) return `改完之後有 ${all.length} 個選項，最多 ${MAX_OPTIONS} 個`
  return all
}

const ROLE_TOKEN = /\$([a-z][a-z0-9_]*)/g

/**
 * 角色代號對調（stage.swap）：整個字串或結尾的 _$鍵 照 fillPlaceholders 換成 $新的鍵；句子裡夾著的 $鍵（給畫面換名字的）也換；物件的鍵照 placeholderKey。
 * 一次換完（{ a: 'b', b: 'a' } 是對調，不會換兩次）；選項的 id 不換。
 */
export function swapRoles<T>(value: T, swap: Readonly<Record<string, string>>): T {
  const ids: Record<string, string> = {}
  for (const [from, to] of Object.entries(swap)) ids[from] = `$${to}`
  const walk = (v: unknown, key?: string): unknown => {
    if (typeof v === 'string') {
      if (key === 'id') return v
      const whole = placeholderIn(v, ids)
      return whole ?? v.replace(ROLE_TOKEN, (m, r: string) => (Object.hasOwn(ids, r) ? ids[r]! : m))
    }
    if (Array.isArray(v)) return v.map((x) => walk(x))
    if (isRecord(v)) {
      const out: Record<string, unknown> = {}
      for (const [k2, x] of Object.entries(v)) out[placeholderKey(k2, ids)] = walk(x, k2)
      return out
    }
    return v
  }
  return walk(value) as T
}

function normalOptions(list: OptionDef[]): Array<OptionDef & { id: string }> {
  return list.map((o, i) => ({ ...o, id: o.id ?? `o${i + 1}` }))
}

/** 解開一個版本：沒有這個版本就走 default；解不開回傳錯誤訊息。 */
export function resolveBody(e: EventBodyFields, version = 'default'): ResolvedBody | string {
  const v = rawVersion(e, version) ? version : 'default'
  const raw = rawVersion(e, v)
  if (!raw) return `沒有 ${version} 這個版本，也沒有 default`
  const stages: ResolvedStage[] = []
  for (let i = 0; i < raw.stages.length; i++) {
    const s = resolveStage(e, v, i, 0, [])
    if (typeof s === 'string') return s
    stages.push(s)
  }
  if (stages.length === 0) return `${v} 沒有任何一段（要有 options 或 stages）`
  return { version: v, text: raw.text, stages }
}

// ---- 結果 ----

/** 這一個成功程度走哪一組效果：缺的往旁邊找（大成功用成功的、大失敗用失敗的），最後是 any。沒有檢定的 degree 給 null，只看 any。 */
export function outcomeList(o: Pick<OptionDef, 'outcomes'>, degree: Degree | null): Array<Record<string, unknown>> {
  const table = o.outcomes ?? {}
  const order: OutcomeKey[] = degree === null ? ['any'] : degree === 'critical' ? ['critical', 'success', 'any'] : degree === 'fumble' ? ['fumble', 'fail', 'any'] : [degree, 'any']
  for (const key of order) if (table[key] !== undefined) return table[key]!
  return []
}

declare module '../../core' {
  interface HookMap {
    /**
     * 事件的 move 指示（寫 site、area 或 net 而沒有 block；M6-sites、dev/adr/0021 W101）：誰的地方誰回答（sites 答 site、M6-areas 答 area、M6-net-maps 答 net）。
     * move 是那一筆原樣（物件）。phase 'check' 是載入之後的內容檢查（state 是一份空白的狀態，只該讀內容），'run' 是事件結算那一刻。
     * 回答 { kind, setup }：要開的活動與它的 setup；認得但寫錯回一句原因（完整的句子，不帶路徑）；不是它的不回答。沒有人答的指示：載入時擋下、執行時略過。
     */
    'director.move': [{ state: GameState; move: Record<string, unknown>; phase: 'check' | 'run' }, { kind: string; setup: Record<string, unknown> } | string | void]
  }
}

/** 沒有 block、寫了 site／area／net 其中一個的 move：指示（不是 world 的效果）。 */
export const isMoveDirective = (e: unknown): boolean => isRecord(e) && e.kind === 'move' && e.block === undefined && MOVE_TARGETS.some((t) => e[t] !== undefined)

export const isDirective = (e: unknown): e is { kind: (typeof DIRECTIVES)[number] | 'move'; [k: string]: unknown } =>
  isRecord(e) && ((DIRECTIVES as readonly unknown[]).includes(e.kind) || isMoveDirective(e))

/** 問掛點 director.move：{ kind, setup }（有人接得了）、字串（認得但寫錯）、null（沒有人回答）。 */
export function askMove(k: Pick<Kernel, 'hooks'>, state: GameState, move: Record<string, unknown>, phase: 'check' | 'run'): { kind: string; setup: Record<string, unknown> } | string | null {
  let problem: string | null = null
  for (const { result } of k.hooks.run('director.move', { state, move, phase })) {
    if (isRecord(result) && typeof result.kind === 'string' && isRecord(result.setup)) return { kind: result.kind, setup: result.setup }
    if (typeof result === 'string' && result.length > 0) problem ??= result
  }
  return problem
}

/** 成人場景的 when 對上這一次的成功程度（沒有檢定的選項：always 與 success 都算，fail 不算）。 */
export function sceneWhenMatches(when: unknown, degree: Degree | null): boolean {
  if (when === 'always') return true
  if (when === 'success') return degree === null || degree === 'success' || degree === 'critical'
  if (when === 'fail') return degree === 'fail' || degree === 'fumble'
  return false
}

// ---- 登場角色的代號 ----

/**
 * 把代號換成 id（整份結構往下找）：字串剛好是 $a、$pc、$faction 的換成那個 id；結尾是 _$a 的（旗標名、計數器名「每個人一份」，`ntr_kuga_accept_$a`）結尾換成 _<id>，
 * 物件的鍵也照結尾的規則換（M7-engine-A；核心 fillPlaceholders，日子的列共用）。對不上的 $ 字串原樣留著。回傳新的，不改傳進來的。
 */
export function substitute<T>(value: T, ids: Record<string, string>): T {
  return fillPlaceholders(value, ids)
}

// ---- 格式檢查 ----

export type BodyPhase = 'load' | 'ready' | 'inline'

type Cx = Pick<Kernel, 'conditions' | 'effects' | 'content' | 'activity' | 'hooks'>

function conditionProblems(k: Pick<Kernel, 'conditions'>, raw: unknown, path: string): string[] {
  if (Array.isArray(raw)) return raw.flatMap((c, i) => k.conditions.validate(c, `${path}[${i}]`))
  return k.conditions.validate(raw, path)
}

function sceneProblems(raw: unknown, path: string): string[] {
  if (!isRecord(raw)) return [`${path}：要是 { when, gate, nature, role, goal, circles }`]
  const p: string[] = []
  if (!(SCENE_WHEN as readonly unknown[]).includes(raw.when)) p.push(`${path}.when 只能是 ${SCENE_WHEN.join('、')}`)
  // 單人（solo: true）一個人的場景：不寫 circles；其餘一定要有 circles
  if (raw.solo !== undefined && typeof raw.solo !== 'boolean') p.push(`${path}.solo 要是 true 或 false`)
  if (raw.solo === true) {
    if (raw.circles !== undefined) p.push(`${path}：單人的場景（solo）沒有對象，不能寫 circles`)
  } else if (!(Array.isArray(raw.circles) && raw.circles.length > 0 && raw.circles.every((c) => isTextList(c) && c.length > 0))) p.push(`${path}.circles 要是 [[參與的人]]（$pc 是主角，$a～$d 是登場角色）；一個人的場景寫 solo: true`)
  for (const key of ['gate', 'nature', 'role', 'goal', 'start_position']) if (raw[key] !== undefined && !isText(raw[key])) p.push(`${path}.${key} 要是字串`)
  return p
}

function directiveProblems(k: Cx, e: Record<string, unknown>, path: string, phase: BodyPhase, state?: GameState): string[] {
  if (e.kind === 'move') {
    const keys = MOVE_TARGETS.filter((t) => e[t] !== undefined)
    if (keys.length !== 1) return [`${path}：move 要去要地、任務區域或固定子網時，site、area、net 只能寫一個（拿到 ${keys.join('、')}）`]
    const key = keys[0]!
    if (!isText(e[key])) return [`${path}.${key} 要是${MOVE_WHAT[key]}的 id`]
    // 有沒有人接得了、寫得對不對：內容全部載入之後才問（要地、任務區域、固定子網的功能各自回答）
    if (phase === 'load') return []
    const ans = askMove(k, state ?? blankState(0), e, 'check')
    if (ans === null) return [`${path}：move 到${MOVE_WHAT[key]} ${e[key] as string}：沒有功能接得了（要地、任務區域或固定子網的功能沒有裝）。`]
    return typeof ans === 'string' ? [`${path}：${ans}`] : []
  }
  if (e.kind === 'start') {
    const p: string[] = []
    if (!isText(e.activity)) return [`${path}.activity 要是活動的種類（例：opinion）`]
    if (e.setup !== undefined && !isRecord(e.setup)) p.push(`${path}.setup 要是這種活動的設定（物件）`)
    // 登記過、而且列在 event_rule 的 startable 裡才能開（內容全部載入之後才查得到有哪些活動）
    if (phase !== 'load') {
      if (!k.activity.get(e.activity)) p.push(`${path}.activity：沒有「${e.activity}」這種活動（start 只能開登記過的活動）`)
      else if (!startableActivities(k).includes(e.activity)) p.push(`${path}.activity：「${e.activity}」不在 event_rule 的 startable 裡（現在可以開的：${startableActivities(k).join('、') || '（沒有）'}）`)
    }
    return p
  }
  if (e.kind === 'fight') {
    const p: string[] = []
    if (e.foes === undefined) p.push(...shortFightProblems(e, path))
    else {
      if (!(Array.isArray(e.foes) && e.foes.length > 0 && e.foes.every((f) => isRecord(f) && isText(f.from)))) p.push(`${path}.foes 要是敵人的陣列（每一筆 { from, ... }）`)
      for (const key of ['grade', 'ranks'] as const) if (e[key] !== undefined) p.push(`${path}.${key} 只有簡寫（沒寫 foes）能寫：寫了 foes 就照 foes`)
    }
    if (e.cover !== undefined && !isText(e.cover) && !isRecord(e.cover)) p.push(`${path}.cover 要是遮蔽配置的名字或逐格的寫法`)
    if (e.faction !== undefined && !isText(e.faction)) p.push(`${path}.faction 要是勢力的 id`)
    if (e.ambush !== undefined && e.ambush !== 'ally' && e.ambush !== 'foe') p.push(`${path}.ambush 要是 ally（我方先手）或 foe（對方先手）`)
    if (e.on_win !== undefined) p.push(...onWinProblems(k, e.on_win, `${path}.on_win`, phase, state))
    return p
  }
  return isText(e.event) ? [] : [`${path}.event 要是事件的 id`]
}

/**
 * 戰鬥指示的 on_win（打贏了才給的效果；M7-engine-H BO8、dev/adr/0054 第六節）：效果的陣列，只收效果、不收指示（打完要接事件用 event_seed）。
 * 每一筆照結果裡的效果驗（effectItemProblems）。
 */
function onWinProblems(k: Cx, raw: unknown, path: string, phase: BodyPhase, state: GameState | undefined): string[] {
  if (!Array.isArray(raw) || raw.length === 0 || !raw.every(isRecord)) return [`${path}：要是效果（物件）的陣列（打贏了才給的效果，至少一筆）`]
  const ctx = state ? effectCtx(k as Kernel, state, { source: 'builtin' }) : fakeCtx(k)
  return raw.flatMap((item, i) => {
    const here = `${path}[${i}]`
    if (isDirective(item) || (item.kind === 'move' && MOVE_TARGETS.some((t) => item[t] !== undefined))) {
      return [`${here}：on_win 只能寫效果，不能寫指示（fight、chain、start、move 到要地等；打贏之後要接一件事件，用效果 event_seed）`]
    }
    return effectItemProblems(k, item, here, phase, ctx)
  })
}

/** 一筆效果（不是指示）的檢查：結果裡的與戰鬥指示 on_win 裡的共用。 */
function effectItemProblems(k: Cx, item: Record<string, unknown>, here: string, phase: BodyPhase, ctx: Parameters<Kernel['effects']['validate']>[1]): string[] {
  if (typeof item.kind !== 'string') return [`${here}.kind：要寫效果的種類`]
  if (phase === 'load') return []
  // feed、later 沒有人註冊時當沒有（結算時也略過）；有人註冊就照那個效果的格式驗
  if (isSeam(item) && !k.effects.has(item.kind)) return []
  if (hasToken(item)) {
    // 含 $a、$b 的效果要等登場角色定了才驗得完整；先確認種類有人註冊
    return k.effects.has(item.kind) ? [] : [`${here}.kind：${JSON.stringify(item.kind)} 不在封閉清單裡（可以用的：${k.effects.kinds().join('、')}）`]
  }
  return k.effects.validate([item], ctx, here).map((m) => m.replace(`${here}[0]`, here))
}

/** 位階（敵人的 rank）；簡寫的戰鬥指示與 event_scope／event_rule 的 fight 用。 */
export const FIGHT_RANKS = ['minion', 'elite', 'boss'] as const
/** 簡寫的戰鬥最多幾個敵人（一方四格、後方排隊的不限，事件的一場不寫太多） */
export const FIGHT_MAX_FOES = 6

/** 一組位階（ranks）的格式：1～FIGHT_MAX_FOES 個 minion、elite、boss。 */
export function ranksProblems(v: unknown, path: string): string[] {
  if (!Array.isArray(v) || v.length === 0 || v.length > FIGHT_MAX_FOES || !v.every((r) => (FIGHT_RANKS as readonly unknown[]).includes(r))) {
    return [`${path} 要是 1～${FIGHT_MAX_FOES} 個位階的陣列（${FIGHT_RANKS.join('、')}）`]
  }
  return []
}

/** 簡寫的戰鬥指示（沒寫 foes；M7-engine-G BL7）：grade 1～5、ranks 是位階的陣列，都可以不寫（照預設）。 */
function shortFightProblems(e: Record<string, unknown>, path: string): string[] {
  const p: string[] = []
  if (e.grade !== undefined && !(isSafeInt(e.grade) && e.grade >= 1 && e.grade <= 5)) p.push(`${path}.grade 要是 1～5 的整數（沒寫照所在的地方：區的等級，委託副本裡照委託的等級）`)
  if (e.ranks !== undefined) p.push(...ranksProblems(e.ranks, `${path}.ranks`))
  return p
}

/** 效果驗格式的情境（載入時沒有真的狀態）：空白狀態加 formatOnly（M7-engine-H BN10；以前是只有 time 的半份狀態，看狀態的檢查會丟錯）。 */
function fakeCtx(k: Pick<Kernel, 'content'>): Parameters<Kernel['effects']['validate']>[1] {
  return formatCtx(k)
}

/** feed／later 驗格式的情境：載入那一刻不驗內容（null）；其餘有真的狀態用真的。 */
function seamCtx(k: Cx, phase: BodyPhase, state: GameState | undefined): Parameters<Kernel['effects']['validate']>[1] | null {
  if (phase === 'load') return null
  return state ? effectCtx(k as Kernel, state, { source: 'builtin' }) : fakeCtx(k)
}

/**
 * inherited：這一個是 patch 的探測（0ik③）。patch 是改繼承來的選項，check 在原本那一個選項上：
 * 這裡只看到要改的欄位，沒有 check 不代表原本沒有（add 補一組 success 是合法的），所以不查「沒有 check 只寫 any」；
 * 解開之後的完整選項（everyOption、resolveBody 之後）照舊查。
 */
function outcomesProblems(k: Cx, o: OptionDef, path: string, phase: BodyPhase, state: GameState | undefined, inherited = false): string[] {
  const p: string[] = []
  const table = o.outcomes
  if (table === undefined) return p
  if (!isRecord(table)) return [`${path}.outcomes：要是 { critical?, success?, fail?, fumble?, any? }`]
  for (const key of Object.keys(table)) if (!(OUTCOME_KEYS as readonly string[]).includes(key)) p.push(`${path}.outcomes.${key}：只有 ${OUTCOME_KEYS.join('、')}`)
  if (!inherited && o.check === undefined && Object.keys(table).some((key) => key !== 'any')) p.push(`${path}：沒有 check 的選項只寫 any（結果只有一組）`)
  const ctx = state ? effectCtx(k as Kernel, state, { source: 'builtin' }) : fakeCtx(k)
  // chain 以外的指示（fight、start、move 到要地）：和 adult_scene 不能同時寫。chain 可以：場景做完再接續（M7-small-5；dev/adr/0060 第二節）
  let directives = 0
  for (const key of OUTCOME_KEYS) {
    const list = table[key]
    if (list === undefined) continue
    const at = `${path}.outcomes.${key}`
    if (!Array.isArray(list) || !list.every(isRecord)) {
      p.push(`${at}：要是效果（物件）的陣列`)
      continue
    }
    const ds = list.filter(isDirective)
    if (ds.length > 1) p.push(`${at}：指示（fight、chain、start、move 到要地等）一組最多一個（同一時間只開一段活動）`)
    directives += ds.filter((d) => d.kind !== 'chain').length
    list.forEach((item, i) => {
      const here = `${at}[${i}]`
      // move 同時寫 block 和 site／area／net：分不出是效果還是指示（W101）
      if (item.kind === 'move' && item.block !== undefined && MOVE_TARGETS.some((t) => item[t] !== undefined)) {
        return void p.push(`${here}：move 不能同時寫 block 和 ${MOVE_TARGETS.filter((t) => item[t] !== undefined).join('、')}（去街區寫 block；去${MOVE_TARGETS.map((t) => MOVE_WHAT[t]).join('、')}寫 site、area 或 net）`)
      }
      if (isDirective(item)) return void p.push(...directiveProblems(k, item, here, phase, state))
      p.push(...effectItemProblems(k, item, here, phase, ctx))
    })
  }
  if (directives > 0 && o.adult_scene !== undefined) p.push(`${path}：指示（fight、start、move 到要地等）與 adult_scene 不能放在同一個選項（同一時間只開一段活動；chain 可以，場景做完才接續）`)
  return p
}

function optionProblems(k: Cx, o: unknown, path: string, phase: BodyPhase, state: GameState | undefined, inherited = false): string[] {
  if (!isRecord(o)) return [`${path}：要是選項（物件）`]
  const p: string[] = []
  if (!isText(o.text)) p.push(`${path}.text 要是選項的一句話`)
  if (o.id !== undefined && !isOptionId(o.id)) p.push(`${path}.id 要是字母、數字、底線、冒號組成的字串`)
  if (o.need !== undefined) p.push(...conditionProblems(k, o.need, `${path}.need`))
  if (o.show_locked !== undefined && typeof o.show_locked !== 'boolean' && !isText(o.show_locked)) p.push(`${path}.show_locked 要是 true 或不能選的原因（一句話）`)
  if (o.check !== undefined) {
    const c = normalCheck(o.check)
    if (!c) p.push(`${path}.check 要寫成 [基本功, 屬性, 難度]（難度是 ${Object.keys(DC_TIERS).join('、')} 或 ${DC_MIN}～${DC_MAX} 的整數）`)
    else {
      if (c.attr !== undefined && !(ATTR_IDS as readonly string[]).includes(c.attr)) p.push(`${path}.check：屬性 ${c.attr} 不存在（${ATTR_IDS.join('、')}）`)
      if (phase !== 'load' && k.content.list('skill').length > 0 && !k.content.has('skill', c.skill)) p.push(`${path}.check：沒有 ${c.skill} 這項基本功`)
      if (phase !== 'load' && c.attr === undefined && k.content.list('skill').length > 0 && !isText(k.content.get('skill', c.skill)?.attr)) p.push(`${path}.check：${c.skill} 沒有預設的屬性，要寫 [基本功, 屬性, 難度]`)
    }
  }
  p.push(...outcomesProblems(k, o as unknown as OptionDef, path, phase, state, inherited))
  p.push(...seamProblems(k, o, path, seamCtx(k, phase, state)))
  if (o.adult_scene !== undefined) p.push(...sceneProblems(o.adult_scene, `${path}.adult_scene`))
  if (o.flags !== undefined && !isTextList(o.flags)) p.push(`${path}.flags 要是字串的陣列`)
  if (o.ends !== undefined && typeof o.ends !== 'boolean') p.push(`${path}.ends 要是 true 或 false`)
  if (o.ends_on !== undefined && !(Array.isArray(o.ends_on) && o.ends_on.length > 0 && o.ends_on.every((d) => ENDS_ON.includes(d as string)))) p.push(`${path}.ends_on 要是 ${ENDS_ON.join('、')} 的陣列（至少一個）`)
  return p
}

function optionListProblems(k: Cx, list: unknown, path: string, phase: BodyPhase, state: GameState | undefined): string[] {
  if (!Array.isArray(list) || list.length === 0) return [`${path} 要是選項的陣列（至少一個）`]
  const p: string[] = []
  if (list.length > MAX_OPTIONS) p.push(`${path}：最多 ${MAX_OPTIONS} 個選項（「我要做別的」另外多一個，不用寫）`)
  const ids = new Set<string>()
  list.forEach((o, i) => {
    p.push(...optionProblems(k, o, `${path}[${i}]`, phase, state))
    const id = isRecord(o) ? (typeof o.id === 'string' ? o.id : `o${i + 1}`) : ''
    if (ids.has(id)) p.push(`${path}[${i}]：選項的 id ${id} 重複`)
    ids.add(id)
  })
  return p
}

function stageProblems(k: Cx, s: unknown, path: string, phase: BodyPhase, state: GameState | undefined, roles: readonly string[]): string[] {
  if (!isRecord(s)) return [`${path}：要是一段（物件）`]
  const p: string[] = []
  for (const key of Object.keys(s)) if (!['text', 'options', 'inherit', 'swap', 'adult_scene', 'patch', 'more'].includes(key)) p.push(`${path}.${key}：一段只有 text、options、inherit、swap、adult_scene、patch、more`)
  if ((s.patch !== undefined || s.more !== undefined) && (s.inherit === undefined || s.options !== undefined)) p.push(`${path}：patch、more 只能和 inherit 一起寫，而且不寫 options（options 是整組換掉）`)
  if (s.patch !== undefined) p.push(...patchProblems(k, s.patch, `${path}.patch`, phase, state))
  if (s.more !== undefined) p.push(...optionListProblems(k, s.more, `${path}.more`, phase, state))
  if (s.text !== undefined && !isText(s.text)) p.push(`${path}.text 要是一句話`)
  if (s.swap !== undefined) p.push(...swapProblems(s.swap, s.inherit !== undefined, path, roles))
  if (s.inherit !== undefined) {
    if (!isText(s.inherit)) p.push(`${path}.inherit 要是「版本.stages.第幾段」`)
    if (s.options !== undefined) p.push(...optionListProblems(k, s.options, `${path}.options`, phase, state))
    if (s.adult_scene !== undefined && !isRecord(s.adult_scene)) p.push(`${path}.adult_scene 要是物件（蓋在被繼承的選項的 adult_scene 上）`)
  } else {
    if (s.text === undefined && s.options === undefined) p.push(`${path}：要有 text 或 options`)
    p.push(...optionListProblems(k, s.options, `${path}.options`, phase, state))
    if (s.adult_scene !== undefined) p.push(`${path}.adult_scene 只能和 inherit 一起寫（一般的選項把 adult_scene 寫在選項上）`)
  }
  return p
}

/** stage.patch 的格式（M7-engine-I）：{ 選項的 id: { 要改的欄位 } }；改的欄位照選項的格式驗（outcomes、add 照結果驗；adult_scene 只看是不是物件）。 */
function patchProblems(k: Cx, raw: unknown, path: string, phase: BodyPhase, state: GameState | undefined): string[] {
  if (!isRecord(raw) || Object.keys(raw).length === 0) return [`${path} 要是 { 選項的 id（沒寫 id 的是 o1、o2…）: { 要改的地方 } }`]
  const p: string[] = []
  for (const [id, pt] of Object.entries(raw)) {
    const at = `${path}.${id}`
    if (!isOptionId(id)) p.push(`${at}：選項的 id 要是字母、數字、底線、冒號組成的字串`)
    if (!isRecord(pt)) { p.push(`${at} 要是 { text?, check?, outcomes?, add?, adult_scene?, remove?, … }`); continue }
    for (const key of Object.keys(pt)) if (!(PATCH_KEYS as readonly string[]).includes(key)) p.push(`${at}.${key}：沒有這個欄位（可以寫：${PATCH_KEYS.join('、')}）`)
    if (pt.remove !== undefined) {
      if (pt.remove !== true) p.push(`${at}.remove 只能寫 true（拿掉這個選項）`)
      else if (Object.keys(pt).length > 1) p.push(`${at}：寫了 remove 就不寫別的`)
      continue
    }
    if (Object.keys(pt).length === 0) p.push(`${at}：至少要改一個地方`)
    if (pt.adult_scene !== undefined && !isRecord(pt.adult_scene)) p.push(`${at}.adult_scene 要是物件（只換寫出來的鍵）`)
    // 其餘的欄位借選項的檢查：text 沒寫時借一句；outcomes 與 add 合在一起驗
    const { add, adult_scene: _scene, remove: _r, ...fields } = pt as Record<string, unknown>
    const outcomes = { ...(isRecord(fields.outcomes) ? fields.outcomes : {}), ...(isRecord(add) ? add : {}) }
    if (add !== undefined && !isRecord(add)) p.push(`${at}.add 要是 { 成功程度: [效果] }（接在那一格後面）`)
    const probe = { ...fields, text: fields.text ?? '（繼承的選項）', ...(Object.keys(outcomes).length > 0 ? { outcomes } : {}) }
    p.push(...optionProblems(k, probe, at, phase, state, true))
  }
  return p
}

/** stage.swap 的格式（M7-engine-G BL10）：只能和 inherit 一起寫；鍵與值都是 cast 的 role 或 pc、不能換成自己。 */
function swapProblems(swap: unknown, inherits: boolean, path: string, roles: readonly string[]): string[] {
  const p: string[] = []
  if (!inherits) p.push(`${path}.swap 只能和 inherit 一起寫（換的是繼承來的角色）`)
  if (!isRecord(swap) || Object.keys(swap).length === 0) return [...p, `${path}.swap 要是 { 被換的角色: 換成的角色 }（例 { a: 'b' } 是 $a 換成 $b）`]
  const ok = ['pc', ...roles]
  const list = `cast 的 role：${roles.join('、') || '沒有'}；或 pc`
  for (const [from, to] of Object.entries(swap)) {
    if (!ok.includes(from)) p.push(`${path}.swap 的 ${from} 不是登場角色（${list}）`)
    if (typeof to !== 'string' || !ok.includes(to)) p.push(`${path}.swap.${from} 要換成登場角色（${list}）`)
    else if (to === from) p.push(`${path}.swap.${from} 換成自己沒有意義`)
  }
  return p
}

/** 這件事件裡每個選項的每一組結果（解開版本與 inherit 之後的）。 */
function everyOption(e: EventBodyFields): OptionDef[] {
  const out: OptionDef[] = []
  for (const v of versionsOf(e)) {
    const r = resolveBody(e, v)
    if (typeof r !== 'string') for (const s of r.stages) out.push(...s.options)
  }
  return out
}

const chainsOf = (o: OptionDef): string[] => Object.values(o.outcomes ?? {}).flatMap((list) => (list ?? []).filter((x) => isDirective(x) && x.kind === 'chain').map((x) => String(x.event)))

/** 這件事件有沒有 chain 指示。 */
export const hasChain = (e: EventBodyFields): boolean => everyOption(e).some((o) => chainsOf(o).length > 0)

/**
 * 事件內文的格式檢查（addEventBodyCheck 與內嵌事件共用）。回傳錯誤訊息（空的就是沒問題）。
 * load：只看這一筆的格式（欄位、選項數、檢定、條件、inherit、版本）；ready：所有內容載入之後，再查效果的種類與引用、chain 的對象；
 * inline：內嵌的事件，兩樣都查（state 給了就用真的狀態驗效果）。通知（blocking: false）的內文由導演檢查，這裡不看。
 */
export function eventBodyProblems(k: Cx, e: EventBodyFields, phase: BodyPhase, state?: GameState): string[] {
  if (e.blocking === false) return []
  const p: string[] = []
  p.push(...castProblems(e.cast))
  // 版本的 cast 合進來之後的每一個 role 都可以拿來 swap（M7-engine-I IM5）
  const roleList = (list: readonly unknown[]): string[] => list.flatMap((c) => (isRecord(c) && isText(c.role) ? [c.role] : []))
  const roles = [...new Set([...roleList(Array.isArray(e.cast) ? e.cast : []), ...(isRecord(e.versions) ? Object.keys(e.versions).flatMap((vid) => roleList(castForVersion(e as never, vid))) : [])])]
  p.push(...seamProblems(k, e as unknown as Record<string, unknown>, '', seamCtx(k, phase, state)))
  if (e.fallback !== undefined && !isText(e.fallback)) p.push('fallback 要是事件的 id')
  const shapes = [e.options !== undefined, e.stages !== undefined, e.versions !== undefined].filter(Boolean).length
  if (shapes !== 1) return [...p, '內文要剛好寫 options、stages、versions 其中一種']
  if (e.versions !== undefined) {
    if (!isRecord(e.versions)) return [...p, 'versions 要是 { default, masc?, yuri? }']
    if (!isRecord(e.versions.default)) p.push('versions 至少要有 default')
    for (const [vid, v] of Object.entries(e.versions)) {
      if (!(VERSION_IDS as readonly string[]).includes(vid)) p.push(`versions.${vid}：版本只有 ${VERSION_IDS.join('、')}`)
      if (!isRecord(v)) {
        p.push(`versions.${vid}：要是 { text, stages }`)
        continue
      }
      // default 以外：text、段落都可以不寫（照 default 的）；寫了就要合格（M7-engine-I IM5）
      const isBase = vid === 'default'
      if (isBase ? !isText(v.text) : v.text !== undefined && !isText(v.text)) p.push(`versions.${vid}.text 要是這個版本開頭的一句話${isBase ? '' : '（不寫是用 default 的）'}`)
      if (v.cast !== undefined) p.push(...versionCastProblems(e.cast, vid, v.cast))
      if (v.requires !== undefined) p.push(...conditionProblems(k, v.requires, `versions.${vid}.requires`))
      if (v.stages !== undefined && v.options !== undefined) p.push(`versions.${vid}：stages 與 options 只能寫一種`)
      else if (v.stages === undefined && v.options === undefined) {
        if (isBase) p.push(`versions.${vid}：要剛好寫 stages 或 options 其中一種`)
      } else if (v.stages !== undefined) {
        if (!Array.isArray(v.stages) || v.stages.length === 0) p.push(`versions.${vid}.stages 要是一段一段的陣列`)
        else v.stages.forEach((s, i) => p.push(...stageProblems(k, s, `versions.${vid}.stages[${i}]`, phase, state, roles)))
      } else p.push(...optionListProblems(k, v.options, `versions.${vid}.options`, phase, state))
    }
  } else {
    if (!isText(e.text)) p.push('text 要是事件開頭的一句話')
    if (e.stages !== undefined) {
      if (!Array.isArray(e.stages) || e.stages.length === 0) p.push('stages 要是一段一段的陣列')
      else e.stages.forEach((s, i) => p.push(...stageProblems(k, s, `stages[${i}]`, phase, state, roles)))
    } else p.push(...optionListProblems(k, e.options, 'options', phase, state))
  }
  if (p.length > 0) return p
  // inherit 要指得到：每個版本都解一遍
  for (const v of versionsOf(e)) {
    const r = resolveBody(e, v)
    if (typeof r === 'string') p.push(`${v}：${r}`)
  }
  if (p.length > 0 || phase === 'load') return p
  // chain：對象要存在，而且被帶出來的那一件不能再帶（只連一層；EVENTS 第 5 節）。
  // 資料裡查不到時，有狀態（內嵌的事件開的那一刻）再問掛點 director.chain_target（戰敗事件 chain 到另一件戰敗事件；M7-small-5）
  for (const target of new Set(everyOption(e).flatMap(chainsOf))) {
    const t = chainTargetOf(k, state, target)?.entry
    if (!t) p.push(`chain 指到的事件 ${target} 查不到`)
    else if (t.blocking !== false && hasChain(t)) p.push(`chain 指到的事件 ${target} 自己也有 chain：事件只能連一層（被帶出來的那件不能再帶；更長的鏈用特殊任務寫）`)
  }
  return p
}
