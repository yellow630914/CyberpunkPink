// L6 功能 scene 的夜課六種用法（M7-night-skills；AUDIT-skills AUD-S3、S7、S8、S9；dev/adr/0050）：
//   night_skill.scene.use：link（連接，原本的寫法）、passive（被動）、reaction（反應）、talk（說話）、active（主動，不建立連接）、stance（姿態）、item（道具）。
//   被動沿用共鳴（night_resonance.scene）的鍵與同一套結算（night.ts 的 resonanceOf 把學會的被動併進去），另外多觸發 on、部位的加成 part_bonus、說話的連接 talk_link、
//   開場指定部位 focus、更多揭露 reveal；opening、per_round、link_bonus 的每一筆可以帶 when（場景的條件）。
//   場景的條件（NK4）註冊成條件種類 scene_*（needs 與被動共用）；vs 是「對方」，技能的 needs 由場景自動填成這一次的對象。
// 這一檔只有格式、讀法與條件；結算在 play.ts。不 import 別的功能（L6 之間只經核心）。

import type { Actor, ActorId, Condition, GameState, Kernel } from '../../core'
import { isRecord } from '../../core'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v)
const textList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)
const DIE_RE = /^-?(\d*d\d+|\d+)$/

// ---- 用法 ----

export const NIGHT_USES = ['link', 'passive', 'reaction', 'talk', 'active', 'stance', 'item'] as const
export type NightUse = (typeof NIGHT_USES)[number]
export const USE_NAME: Record<NightUse, string> = { link: '連接', passive: '被動', reaction: '反應', talk: '說話', active: '主動', stance: '姿態', item: '道具' }
export const isUse = (v: unknown): v is NightUse => (NIGHT_USES as readonly unknown[]).includes(v)
/** scene.use（沒寫是 link）。 */
export const useOfScene = (scene: unknown): NightUse => (isRecord(scene) && isUse(scene.use) ? scene.use : 'link')

// ---- 骰：一個骰或骰的陣列（1d6＋1d3 寫成 ['1d6', '1d3']），帶負號是減輕 ----

/** 一個骰或一串骰的格式對嗎（'2d6'、'-3d6'、2、['1d6', '1d3']）。 */
export function diceOk(v: unknown): boolean {
  const one = (x: unknown): boolean => (typeof x === 'number' && Number.isSafeInteger(x)) || (typeof x === 'string' && DIE_RE.test(x.replace(/\s+/g, '')))
  return Array.isArray(v) ? v.length > 0 && v.every(one) : one(v)
}
/** 統一成字串的陣列（play.ts 用 parseDie 一個一個擲）。 */
export const diceList = (v: unknown): string[] => (v === undefined ? [] : (Array.isArray(v) ? v : [v]).map((x) => String(x)))

// ---- 效果（觸發、主動、反應、說話、道具共用；NK3、NK6、NK8） ----

/** 有回合數的效果（NK6）：落在自己（self）或對象（target）身上；rounds 是到第幾回合（含這一回合往後幾回合），uses 是用幾次就沒。 */
export const TIMED_KINDS = ['load_mult', 'borrow_tag', 'watched_x2', 'only_yield', 'restrain_mult', 'skill_fit', 'wear_style', 'grant'] as const
export type TimedKind = (typeof TIMED_KINDS)[number]
export const TIMED_NAME: Record<TimedKind, string> = {
  load_mult: '受到的感載倍率', borrow_tag: '借一個標籤', watched_x2: '「有人在看」加倍', only_yield: '下一個行動只能迎合', restrain_mult: '下一次克制的效果', skill_fit: '用技能時契合', wear_style: '算是穿著那個風格', grant: '算帶著一個標籤',
}
export interface TimedFxDef { kind: TimedKind; on: 'self' | 'target'; value?: number; tag?: string; rounds?: number; uses?: number }

export interface SceneFx {
  /** 自己、對象（或觸發的那個人）、連著自己的每個人的感載（骰；負的是減輕） */
  my_load?: string[]
  their_load?: string[]
  linked_load?: string[]
  /** 和對象的契合、和連著的每個人的契合、和這一圈每個人的契合、自己的主動權（對對象）、目的的進度 */
  fit?: number
  linked_fit?: number
  circle_fit?: number
  init?: number
  goal?: number
  /** 這一下讓誰高潮，自己對那個人的主動權多這麼多（一起去） */
  climax_init?: number
  /** 下一次主導多幾顆骰（咬牙忍住：每克制一次 +1，疊加） */
  next_dominate_dice?: number
  /** 克制的那一回合連接對自己完全不生效（咬牙忍住） */
  restrain_full?: true
  /** 反應：觸發的那個行動無效（不准停）、這一下受到的減半（讓我喘一下）、對方切換體位改由自己選（換我在上面） */
  cancel?: true
  halve?: true
  take_switch?: true
  /** 這一場多一個部位（多長一個）、任何部位都可以當成需要的部位（都可以） */
  extra_part?: string
  any_part?: true
  /** 揭開對方最敏感的部位（聽診）或所有部位 */
  reveal?: 'sensitive' | 'parts'
  /** 對方的餘韻加減幾層（抱進懷裡 −1） */
  afterglow?: number
  /** 有回合數的效果 */
  fx?: TimedFxDef[]
}

const FX_DICE = ['my_load', 'their_load', 'linked_load'] as const
const FX_INTS = ['fit', 'linked_fit', 'circle_fit', 'init', 'goal', 'climax_init', 'next_dominate_dice', 'afterglow'] as const
const FX_TRUE = ['restrain_full', 'cancel', 'halve', 'take_switch', 'any_part'] as const
export const FX_KEYS: readonly string[] = [...FX_DICE, ...FX_INTS, ...FX_TRUE, 'extra_part', 'reveal', 'fx']

export function fxProblems(v: unknown, at: string): string[] {
  if (!isRecord(v)) return [`${at} 要是物件（效果）`]
  const p: string[] = []
  for (const key of Object.keys(v)) if (!FX_KEYS.includes(key)) p.push(`${at}.${key}：只能寫 ${FX_KEYS.join('、')}`)
  for (const key of FX_DICE) if (v[key] !== undefined && !diceOk(v[key])) p.push(`${at}.${key} 要是骰（2d6、-3d6、2）或骰的陣列`)
  for (const key of FX_INTS) if (v[key] !== undefined && !isInt(v[key])) p.push(`${at}.${key} 要是整數`)
  for (const key of FX_TRUE) if (v[key] !== undefined && v[key] !== true) p.push(`${at}.${key} 要是 true`)
  if (v.extra_part !== undefined && !isText(v.extra_part)) p.push(`${at}.extra_part 要是部位的 id`)
  if (v.reveal !== undefined && v.reveal !== 'sensitive' && v.reveal !== 'parts') p.push(`${at}.reveal 要是 sensitive 或 parts`)
  if (v.fx !== undefined) {
    if (!Array.isArray(v.fx) || v.fx.length === 0) p.push(`${at}.fx 要是有回合數的效果的陣列`)
    else v.fx.forEach((f, i) => p.push(...timedProblems(f, `${at}.fx[${i}]`)))
  }
  if (Object.keys(v).length === 0) p.push(`${at} 是空的`)
  return p
}

function timedProblems(f: unknown, at: string): string[] {
  if (!isRecord(f)) return [`${at} 要是 { kind, on?, value?, tag?, rounds?, uses? }`]
  const p: string[] = []
  for (const key of Object.keys(f)) if (!['kind', 'on', 'value', 'tag', 'rounds', 'uses'].includes(key)) p.push(`${at}.${key}：只能寫 kind、on、value、tag、rounds、uses`)
  if (!(TIMED_KINDS as readonly unknown[]).includes(f.kind)) return [...p, `${at}.kind 要是 ${TIMED_KINDS.join('、')} 其中一個`]
  if (f.on !== undefined && f.on !== 'self' && f.on !== 'target') p.push(`${at}.on 要是 self 或 target`)
  const needValue = f.kind === 'load_mult' || f.kind === 'restrain_mult' || f.kind === 'skill_fit'
  if (needValue && !(typeof f.value === 'number' && Number.isFinite(f.value) && (f.kind === 'skill_fit' ? isInt(f.value) : f.value >= 0))) p.push(`${at}.value 要寫（${f.kind === 'skill_fit' ? '整數' : '0 以上的倍率'}）`)
  if (!needValue && f.value !== undefined) p.push(`${at}.value：${f.kind} 不用寫 value`)
  const needTag = f.kind === 'borrow_tag' || f.kind === 'wear_style' || f.kind === 'grant'
  if (needTag && !isText(f.tag)) p.push(`${at}.tag 要寫（標籤的 id，或 @pick：用的時候選的那一個；grant 寫 skin、beast、tag:<傾向標籤>、style:<風格>）`)
  if (!needTag && f.tag !== undefined) p.push(`${at}.tag：${f.kind} 不用寫 tag`)
  for (const key of ['rounds', 'uses'] as const) if (f[key] !== undefined && !(isInt(f[key]) && f[key] >= 1)) p.push(`${at}.${key} 要是 1 以上的整數`)
  return p
}

export function readFx(v: unknown): SceneFx {
  if (!isRecord(v)) return {}
  const out: SceneFx = {}
  for (const key of FX_DICE) if (v[key] !== undefined) out[key] = diceList(v[key])
  for (const key of FX_INTS) if (isInt(v[key])) out[key] = v[key] as number
  for (const key of FX_TRUE) if (v[key] === true) (out as Record<string, unknown>)[key] = true
  if (isText(v.extra_part)) out.extra_part = v.extra_part
  if (v.reveal === 'sensitive' || v.reveal === 'parts') out.reveal = v.reveal
  if (Array.isArray(v.fx)) {
    out.fx = v.fx.filter(isRecord).filter((f) => (TIMED_KINDS as readonly unknown[]).includes(f.kind)).map((f) => ({
      kind: f.kind as TimedKind, on: f.on === 'target' ? 'target' : 'self', ...(typeof f.value === 'number' ? { value: f.value } : {}), ...(isText(f.tag) ? { tag: f.tag } : {}),
      ...(isInt(f.rounds) ? { rounds: f.rounds } : {}), ...(isInt(f.uses) ? { uses: f.uses } : {}),
    }))
  }
  return out
}

// ---- 觸發（被動的 on；NK3） ----

/** 被動的觸發：自己克制、自己高潮、自己說話、每回合第一次主導或挑逗、每次主導；heard（0kn-S5）：這一圈別人說話的時候（對象是說話的人）。 */
export const TRIGGERS = ['restrain', 'climax', 'talk', 'first_basic', 'dominate', 'heard'] as const
export type Trigger = (typeof TRIGGERS)[number]
/** 反應的觸發：對方要切換體位、對方的一個行動會把自己的感載推到上限、對方克制。 */
export const REACTION_AT = ['their_switch', 'load_cap', 'their_restrain'] as const
export type ReactionAt = (typeof REACTION_AT)[number]
/** 反應的時機的名字（選單的開關寫「什麼時候自動用上」） */
export const REACTION_AT_NAME: Record<ReactionAt, string> = { their_switch: '對方要換體位時', load_cap: '感載要到上限時', their_restrain: '連著你的人克制時' }
export interface TriggerEntry { at: Trigger; when: Condition[]; effect: SceneFx }

const condList = (v: unknown): v is Condition[] => Array.isArray(v) && v.every((c) => isRecord(c) && isText(c.kind))

function triggerProblems(v: unknown, at: string): string[] {
  if (!Array.isArray(v) || v.length === 0) return [`${at} 要是 [{ at, when?, effect }] 的陣列`]
  const p: string[] = []
  v.forEach((e, i) => {
    const w = `${at}[${i}]`
    if (!isRecord(e)) return void p.push(`${w} 要是 { at, when?, effect }`)
    for (const key of Object.keys(e)) if (!['at', 'when', 'effect'].includes(key)) p.push(`${w}.${key}：只能寫 at、when、effect`)
    if (!(TRIGGERS as readonly unknown[]).includes(e.at)) p.push(`${w}.at 要是 ${TRIGGERS.join('、')} 其中一個`)
    if (e.when !== undefined && !condList(e.when)) p.push(`${w}.when 要是條件的陣列：{ kind, ... }`)
    p.push(...fxProblems(e.effect, `${w}.effect`))
  })
  return p
}

export function readTriggers(v: unknown): TriggerEntry[] {
  if (!Array.isArray(v)) return []
  return v.filter(isRecord).filter((e) => (TRIGGERS as readonly unknown[]).includes(e.at)).map((e) => ({ at: e.at as Trigger, when: condList(e.when) ? e.when : [], effect: readFx(e.effect) }))
}

// ---- 部位的加成（NK5）：開場指定的、揭開的、義體部位、寫明的部位 ----

/** focus：開場指定的那一個（只看這裡）；revealed：揭開的最敏感的部位（聽診）；cyber：帶 cyber 標籤的部位；其餘是部位的 id。side：自己的部位（mine）或對方的（theirs，預設）。 */
export interface PartBonus { at: string; side: 'mine' | 'theirs'; their_load: string[]; fit: number; use_fit: number }
export const CYBER_TAG = 'cyber'

function partBonusProblems(v: unknown, at: string): string[] {
  if (!Array.isArray(v) || v.length === 0) return [`${at} 要是 [{ at, side?, their_load?, fit?, use_fit? }] 的陣列`]
  const p: string[] = []
  v.forEach((b, i) => {
    const w = `${at}[${i}]`
    if (!isRecord(b)) return void p.push(`${w} 要是 { at, side?, their_load?, fit?, use_fit? }`)
    for (const key of Object.keys(b)) if (!['at', 'side', 'their_load', 'fit', 'use_fit'].includes(key)) p.push(`${w}.${key}：只能寫 at、side、their_load、fit、use_fit`)
    if (!isText(b.at)) p.push(`${w}.at 要是 focus、revealed、cyber 或部位的 id`)
    if (b.side !== undefined && b.side !== 'mine' && b.side !== 'theirs') p.push(`${w}.side 要是 mine 或 theirs`)
    if (b.their_load !== undefined && !diceOk(b.their_load)) p.push(`${w}.their_load 要是骰或骰的陣列`)
    for (const key of ['fit', 'use_fit'] as const) if (b[key] !== undefined && !isInt(b[key])) p.push(`${w}.${key} 要是整數`)
    if (b.their_load === undefined && b.fit === undefined && b.use_fit === undefined) p.push(`${w} 要寫 their_load、fit 或 use_fit`)
  })
  return p
}

export function readPartBonus(v: unknown): PartBonus[] {
  if (!Array.isArray(v)) return []
  return v.filter(isRecord).filter((b) => isText(b.at)).map((b) => ({ at: b.at as string, side: b.side === 'mine' ? 'mine' : 'theirs', their_load: diceList(b.their_load), fit: isInt(b.fit) ? b.fit : 0, use_fit: isInt(b.use_fit) ? b.use_fit : 0 }))
}

// ---- 被動多的鍵（共鳴的鍵以外；night.ts 的 resonanceProblems 呼叫） ----

/** 揭露（NK9）：axis、tag（共鳴原本的）、sensitive（最敏感的部位）、parts（所有部位）、tag_or_sensitive（有標籤揭標籤，沒有揭最敏感的部位）、load_band（每回合看得到對方的感載在哪一段）。 */
export const REVEALS = ['axis', 'tag', 'sensitive', 'parts', 'tag_or_sensitive', 'load_band'] as const
export type RevealKind = (typeof REVEALS)[number]
export const PASSIVE_KEYS = ['on', 'part_bonus', 'talk_link', 'focus'] as const

export function passiveExtraProblems(s: Record<string, unknown>): string[] {
  const p: string[] = []
  if (s.on !== undefined) p.push(...triggerProblems(s.on, 'scene.on'))
  if (s.part_bonus !== undefined) p.push(...partBonusProblems(s.part_bonus, 'scene.part_bonus'))
  if (s.talk_link !== undefined) {
    const t = s.talk_link
    if (!isRecord(t) || Object.keys(t).some((key) => key !== 'their_load' && key !== 'fit') || (t.their_load !== undefined && !diceOk(t.their_load)) || (t.fit !== undefined && !isInt(t.fit)) || Object.keys(t).length === 0) {
      p.push('scene.talk_link 要是 { their_load?, fit? }（說話建立的連接每回合的值）')
    }
  }
  if (s.focus !== undefined && s.focus !== true) p.push('scene.focus 要是 true（開場指定對方的一個部位）')
  return p
}

/** opening、per_round、link_bonus 每一筆多的 when（場景的條件）。 */
export function whenProblems(v: unknown, at: string): string[] {
  return v === undefined || condList(v) ? [] : [`${at}.when 要是條件的陣列：{ kind, ... }`]
}
export const whenOf = (v: unknown): Condition[] => (condList(v) ? v : [])

// ---- 非連接、非被動的用法（反應、說話、主動、姿態、道具） ----

export type Degree = 'critical' | 'success' | 'fail' | 'fumble'
const DEGREES: readonly Degree[] = ['critical', 'success', 'fail', 'fumble']
export interface StanceDef { no: string[]; init_drift: number; load_mult: number; linked_fit: number }
export interface NightUseDef {
  use: Exclude<NightUse, 'link' | 'passive'>
  ap: number
  needs: Condition[]
  limit: { scene?: number; round?: number }
  /** 反應的觸發 */
  at?: ReactionAt
  /** 主動與道具：作用在誰（連著的每個人、這一圈每個人、自己、一個對象） */
  to: 'links' | 'circle' | 'self' | 'target'
  effect: SceneFx
  /** 道具：可以用在自己身上 */
  self_ok: boolean
  /** 道具與主動的用出去的那一下（對象的、自己的感載、契合、主動權） */
  on_use: { their_load: string[]; my_load: string[]; fit: number; init: number }
  /** 說話：契合表換掉、目的的進度另外加 */
  talk_fit?: Record<Degree, number>
  goal_add: Record<string, number>
  /** 說話與主動：要選對方「有」的一個標籤（照那本來演、換成你喜歡的） */
  pick?: 'their_tag'
  /** 姿態 */
  stance?: StanceDef
  /** 姿態：也可以放在對象身上（他要符合這些條件） */
  on_target?: Condition[]
  solo: 'ok' | 'audience' | 'no' | null
}

const USE_KEYS: Record<NightUseDef['use'], readonly string[]> = {
  reaction: ['use', 'ap', 'needs', 'limit', 'at', 'effect', 'solo'],
  talk: ['use', 'ap', 'needs', 'limit', 'talk_fit', 'goal_add', 'effect', 'pick', 'solo'],
  active: ['use', 'ap', 'needs', 'limit', 'to', 'on_use', 'effect', 'pick', 'solo'],
  stance: ['use', 'ap', 'needs', 'while', 'on_target', 'solo'],
  item: ['use', 'ap', 'needs', 'limit', 'on_use', 'effect', 'self_ok', 'solo'],
}
const GOALS_HERE = ['info', 'please', 'obey', 'stall', 'footage']

export function readUseDef(raw: unknown): { def: NightUseDef } | { problems: string[] } {
  if (!isRecord(raw)) return { problems: ['scene 要是物件'] }
  const use = raw.use
  if (!isUse(use) || use === 'link' || use === 'passive') return { problems: [`scene.use 要是 ${NIGHT_USES.join('、')} 其中一個`] }
  const p: string[] = []
  for (const key of Object.keys(raw)) if (!USE_KEYS[use].includes(key)) p.push(`scene.${key}：${USE_NAME[use]}的技能只能寫 ${USE_KEYS[use].join('、')}`)
  const ap = raw.ap === undefined ? (use === 'reaction' ? 0 : 1) : raw.ap
  if (!isInt(ap) || ap < 0 || ap > 5) p.push('scene.ap 要是 0～5 的整數')
  if (raw.needs !== undefined && !condList(raw.needs)) p.push('scene.needs 要是條件的陣列：{ kind, ... }')
  const limit: NightUseDef['limit'] = {}
  if (raw.limit !== undefined) {
    if (!isRecord(raw.limit) || Object.keys(raw.limit).length === 0) p.push('scene.limit 要是 { scene?, round? }（每場、每回合最多幾次）')
    else for (const [key, n] of Object.entries(raw.limit)) {
      if (key !== 'scene' && key !== 'round') p.push(`scene.limit.${key}：只能寫 scene、round`)
      else if (!(isInt(n) && n >= 1)) p.push(`scene.limit.${key} 要是 1 以上的整數`)
      else limit[key] = n
    }
  }
  if (use === 'reaction' && !(REACTION_AT as readonly unknown[]).includes(raw.at)) p.push(`scene.at 要是 ${REACTION_AT.join('、')} 其中一個（反應什麼時候觸發）`)
  const to = raw.to === undefined ? (use === 'item' ? 'target' : 'links') : raw.to
  if (use === 'active' && !['links', 'circle', 'self', 'target'].includes(to as string)) p.push('scene.to 要是 links、circle、self、target 其中一個')
  if (raw.effect !== undefined) p.push(...fxProblems(raw.effect, 'scene.effect'))
  else if (use === 'reaction' || use === 'active') p.push('scene.effect 要寫（這一下做什麼）')
  const onUse: NightUseDef['on_use'] = { their_load: [], my_load: [], fit: 0, init: 0 }
  if (raw.on_use !== undefined) {
    const u = raw.on_use
    if (!isRecord(u)) p.push('scene.on_use 要是 { their_load?, my_load?, fit?, initiative? }')
    else {
      for (const key of Object.keys(u)) if (!['their_load', 'my_load', 'fit', 'initiative'].includes(key)) p.push(`scene.on_use.${key}：只能寫 their_load、my_load、fit、initiative`)
      for (const key of ['their_load', 'my_load'] as const) if (u[key] !== undefined) { if (!diceOk(u[key])) p.push(`scene.on_use.${key} 要是骰或骰的陣列`); else onUse[key] = diceList(u[key]) }
      if (u.fit !== undefined) { if (!isInt(u.fit)) p.push('scene.on_use.fit 要是整數'); else onUse.fit = u.fit }
      if (u.initiative !== undefined) { if (!isInt(u.initiative)) p.push('scene.on_use.initiative 要是整數'); else onUse.init = u.initiative }
    }
  }
  let talkFit: Record<Degree, number> | undefined
  if (raw.talk_fit !== undefined) {
    const t = raw.talk_fit
    if (!isRecord(t) || !DEGREES.every((d) => isInt(t[d])) || Object.keys(t).some((key) => !(DEGREES as readonly string[]).includes(key))) p.push('scene.talk_fit 要是 { critical, success, fail, fumble }（四個整數：說話的契合表換成這一份）')
    else talkFit = { critical: t.critical as number, success: t.success as number, fail: t.fail as number, fumble: t.fumble as number }
  }
  const goalAdd: Record<string, number> = {}
  if (raw.goal_add !== undefined) {
    if (!isRecord(raw.goal_add)) p.push('scene.goal_add 要是 { <目的>: 進度 }')
    else for (const [g, n] of Object.entries(raw.goal_add)) {
      if (!GOALS_HERE.includes(g) || !isInt(n)) p.push(`scene.goal_add.${g}：目的要是 ${GOALS_HERE.join('、')}，值是整數`)
      else goalAdd[g] = n
    }
  }
  if (raw.pick !== undefined && raw.pick !== 'their_tag') p.push('scene.pick 只能是 their_tag（用的時候選對方「有」的一個標籤）')
  if (raw.self_ok !== undefined && raw.self_ok !== true) p.push('scene.self_ok 要是 true')
  let stance: StanceDef | undefined
  if (use === 'stance') {
    const w = raw.while
    if (!isRecord(w)) p.push('scene.while 要是 { no?, init_drift?, load_mult?, linked_fit? }（開著時的效果）')
    else {
      for (const key of Object.keys(w)) if (!['no', 'init_drift', 'load_mult', 'linked_fit'].includes(key)) p.push(`scene.while.${key}：只能寫 no、init_drift、load_mult、linked_fit`)
      if (w.no !== undefined && !(textList(w.no) && w.no.every((x) => ['dominate', 'yield', 'tease', 'restrain', 'talk', 'skill', 'item', 'switch'].includes(x)))) p.push('scene.while.no 要是行動的陣列（dominate、yield、tease、restrain、talk、skill、item、switch）')
      for (const key of ['init_drift', 'linked_fit'] as const) if (w[key] !== undefined && !isInt(w[key])) p.push(`scene.while.${key} 要是整數`)
      if (w.load_mult !== undefined && !(typeof w.load_mult === 'number' && w.load_mult >= 0 && Number.isFinite(w.load_mult))) p.push('scene.while.load_mult 要是 0 以上的倍率')
      if (Object.keys(w).length === 0) p.push('scene.while 是空的')
      stance = { no: textList(w.no) ? w.no : [], init_drift: isInt(w.init_drift) ? w.init_drift : 0, load_mult: typeof w.load_mult === 'number' ? w.load_mult : 1, linked_fit: isInt(w.linked_fit) ? w.linked_fit : 0 }
    }
  }
  if (raw.on_target !== undefined && !condList(raw.on_target)) p.push('scene.on_target 要是條件的陣列（對象要符合才可以放在他身上）')
  if (raw.solo !== undefined && !['ok', 'audience', 'no'].includes(raw.solo as string)) p.push('scene.solo 要是 ok、audience、no 其中一個')
  if (p.length > 0) return { problems: p }
  return {
    def: {
      use, ap: ap as number, needs: condList(raw.needs) ? raw.needs : [], limit, ...(use === 'reaction' ? { at: raw.at as ReactionAt } : {}),
      to: use === 'item' ? 'target' : use === 'active' ? (to as NightUseDef['to']) : 'self', effect: readFx(raw.effect), self_ok: raw.self_ok === true, on_use: onUse,
      ...(talkFit ? { talk_fit: talkFit } : {}), goal_add: goalAdd, ...(raw.pick === 'their_tag' ? { pick: 'their_tag' as const } : {}),
      ...(stance ? { stance } : {}), ...(condList(raw.on_target) ? { on_target: raw.on_target } : {}), solo: (raw.solo as NightUseDef['solo'] | undefined) ?? null,
    },
  }
}

// ---- 場景的條件（NK4）：註冊成條件種類，needs、被動的 when、體位的 requires 共用 ----

export const SCENE_CONDS = [
  'scene_init', 'scene_nature', 'scene_role', 'scene_goal', 'scene_occasion', 'scene_place', 'scene_watched', 'scene_vs_exp', 'scene_vs_tag', 'scene_style_match', 'scene_body', 'scene_skin',
  // 看對象（M7-skill-mech-a，DOC-NL-1 NL1-3）：對方最喜歡的人是不是你、對方是不是契約人、對方的外觀（體型……）、對方有沒有獸化改造
  'scene_vs_favorite', 'scene_vs_contracted', 'scene_vs_look', 'scene_vs_beast',
] as const
export type SceneCondKind = (typeof SCENE_CONDS)[number]
export const isSceneCond = (k: unknown): k is SceneCondKind => (SCENE_CONDS as readonly unknown[]).includes(k)
/** 這幾種看「對方」（vs）：技能的 needs 由場景自動填這一次的對象；沒填時一對一是對方，主角在多人裡是「任何一個人」。 */
export const VS_CONDS: readonly SceneCondKind[] = ['scene_init', 'scene_vs_exp', 'scene_vs_tag', 'scene_style_match', 'scene_body', 'scene_vs_favorite', 'scene_vs_contracted', 'scene_vs_look', 'scene_vs_beast']

/**
 * 看對象的兩種借別的功能登記的條件判斷（M7-skill-mech-a NL1-3）：scene_vs_look 是 look { field, value?, min?, max?, who: 對方 }（features/npcs）、
 * scene_vs_beast 是 beast { who: 對方 }（features/cyberware）。沒有人登記那個種類就不成立。其餘回 null
 */
export function sceneVsDelegate(c: Condition, vs: ActorId): Condition | null {
  if (c.kind === 'scene_vs_beast') return { kind: 'beast', who: vs }
  if (c.kind !== 'scene_vs_look') return null
  return { kind: 'look', field: c.field, ...(c.value !== undefined ? { value: c.value } : {}), ...(c.min !== undefined ? { min: c.min } : {}), ...(c.max !== undefined ? { max: c.max } : {}), who: vs }
}
/** scene_vs_favorite 的 is：me 是對方最喜歡的人就是你；not_me 是不是你（沒有最喜歡的人也算） */
export const FAVORITE_IS = ['me', 'not_me'] as const
export const PLACE_KINDS = ['private', 'public', 'outside'] as const

/**
 * 開場沒給 place_kind 時從地點推（NS-FOLLOW-1、GNS-9 第二步；規則寫在 dev/work/NS-FOLLOW-1.md）：
 * 現實的場景，站在自己的住處（條件 at_home 成立）是私人；站在街區或設施（state.location 有 block 或 facility）是公共場所；
 * 其餘（內海、沒有地點、問不出來）一律當私人。只回 'public'：私人是預設，不寫（場景存檔的形狀不變）。
 */
export function inferPlaceKind(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState, layer: 'meat' | 'net'): 'public' | undefined {
  if (layer !== 'meat') return undefined
  const { block, facility } = state.location
  if (!block && !facility) return undefined
  const home = k.conditions.kinds().includes('at_home') && k.conditions.test({ kind: 'at_home' }, { state, stats: k.stats, timeRules: k.timeRules })
  return home ? undefined : 'public'
}
const ROLE_FLIP: Record<string, string> = { guest: 'worker', worker: 'guest', holder: 'bound', bound: 'holder', none: 'none' }
/** 外表的性別對應的身體（身體與外表不同：男娘、偽娘、TS、扶他；和 nightclass 的學習條件 look_mismatch 同一張表）。 */
const LOOK_BODY: Record<string, string> = { male: 'masc', female: 'fem' }

const SCENE_COND_KEYS: Record<SceneCondKind, readonly string[]> = {
  scene_init: ['min', 'max'], scene_nature: ['is'], scene_role: ['is'], scene_goal: ['is'], scene_occasion: ['is'], scene_place: ['is'], scene_watched: [],
  scene_vs_exp: ['than', 'key'], scene_vs_tag: ['tag', 'deep'], scene_style_match: [], scene_body: ['is'], scene_skin: [],
  scene_vs_favorite: ['is'], scene_vs_contracted: [], scene_vs_look: ['field', 'value', 'min', 'max'], scene_vs_beast: [],
}

export function sceneCondProblems(kind: SceneCondKind, raw: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const key of Object.keys(raw)) if (!['kind', 'text', 'vs', ...SCENE_COND_KEYS[kind]].includes(key)) p.push(`${key}：沒有這個欄位（可以寫：${[...SCENE_COND_KEYS[kind], 'vs', 'text'].join('、')}）`)
  if (raw.vs !== undefined && !isText(raw.vs)) p.push('vs 要是角色的 id')
  const ints = (key: string): void => { if (raw[key] !== undefined && !(isInt(raw[key]) && (raw[key] as number) >= 0 && (raw[key] as number) <= 100)) p.push(`${key} 要是 0～100 的整數`) }
  switch (kind) {
    case 'scene_init':
      ints('min'); ints('max')
      if (raw.min === undefined && raw.max === undefined) p.push('要寫 min 或 max（自己的主動權）')
      break
    case 'scene_nature': case 'scene_role': case 'scene_goal': case 'scene_occasion': case 'scene_place': {
      const allowed: Record<string, readonly string[] | null> = {
        scene_nature: ['mutual', 'trade', 'work', 'contract', 'forced', 'captive', 'solo'], scene_role: Object.keys(ROLE_FLIP), scene_goal: GOALS_HERE, scene_occasion: null, scene_place: PLACE_KINDS,
      }
      const list = allowed[kind]
      if (!textList(raw.is) || raw.is.length === 0 || (list && !raw.is.every((x) => list.includes(x)))) p.push(`is 要是${list ? ` ${list.join('、')} 的` : '字串的'}非空陣列`)
      break
    }
    case 'scene_vs_exp':
      if (raw.than !== 'less' && raw.than !== 'more') p.push('than 要是 less 或 more（對方的經歷比自己少或多）')
      if (raw.key !== undefined && raw.key !== 'times' && raw.key !== 'partners') p.push('key 要是 times 或 partners（沒寫是 times）')
      break
    case 'scene_vs_tag':
      if (!isText(raw.tag)) p.push('要有 tag（傾向標籤的 id）')
      if (raw.deep !== undefined && raw.deep !== true) p.push('deep 要是 true（那個標籤要是「深」）')
      break
    case 'scene_body':
      if (raw.is !== 'mismatch' && raw.is !== 'same') p.push('is 要是 mismatch（對方身體與外表的性別不同）或 same（和自己同一種身體）')
      break
    case 'scene_vs_favorite':
      if (!(FAVORITE_IS as readonly unknown[]).includes(raw.is)) p.push('is 要是 me（對方最喜歡的人是你）或 not_me（不是你；他沒有最喜歡的人也算）')
      break
    case 'scene_vs_look':
      // 欄位與詞條的細節照條件 look 檢查（features/npcs；場景的登記把這一條轉給它）
      if (!isText(raw.field)) p.push('要有 field（外觀的欄位名，例：build、body.bust_size）')
      break
    default:
      break
  }
  return p
}

export const SCENE_COND_TEXT: Record<SceneCondKind, string> = {
  scene_init: '主動權要在範圍裡', scene_nature: '這一場的性質不對', scene_role: '這一場的身分不對', scene_goal: '這一場的目的不對', scene_occasion: '這一場的情境不對',
  scene_place: '這個地方不對', scene_watched: '要有人在看', scene_vs_exp: '對方的經歷不對', scene_vs_tag: '對方沒有那個標籤', scene_style_match: '對方的標籤要和你身上的風格一致',
  scene_body: '對方的身體不對', scene_skin: '要戴著 SKIN',
  scene_vs_favorite: '對方最喜歡的人不對', scene_vs_contracted: '對方要是契約人', scene_vs_look: '對方的外觀不對', scene_vs_beast: '對方要有獸化改造',
}

/** 條件看的場景（進行中的場景，或開場前用設定拼出來的一份）。 */
export interface SceneLike {
  pc: ActorId
  kind: string
  layer: 'meat' | 'net'
  nature: string
  role: string
  goal: string | null
  occasion?: string[]
  place_kind?: string
  audience?: boolean
  seats: Array<{ id: ActorId; out?: boolean; states?: ReadonlyArray<{ camera?: true }> }>
  pairs: Record<ActorId, { init: number }>
}

export interface SceneCondEnv {
  k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules' | 'content'>
  state: GameState
  s: SceneLike
  /** 有沒有人在看（watched）：play.ts 與 index.ts 給 */
  watched: (s: SceneLike) => boolean
  /** 對方的標籤和自己身上的風格一致（night.ts 的 styleMatches；穿著的風格可以被效果蓋上） */
  styleMatch: (me: ActorId, vs: ActorId) => boolean
  /** 這個人的標籤狀態（night.ts 的 tagStateOf） */
  tagState: (a: Actor | undefined, tag: string) => 'latent' | 'has' | 'deep' | null
  /** 這個人現在算不算帶著這個標籤（0km-AP：狀態、有回合數的效果、掛載、飾品的 grants；skin 給 scene_skin 讀）：沒給就是都沒有 */
  granted?: (id: ActorId, tag: string) => boolean
  /** 別的條件（不是 scene_* 的）怎麼判斷：預設走 k.conditions */
  other?: (c: Condition, actor: ActorId) => boolean
}

const recNum = (a: Actor | undefined, key: 'times' | 'partners'): number => {
  const r = a?.ext.sex_record
  if (!isRecord(r)) return 0
  if (key === 'partners') return Math.max(typeof r.partners === 'number' ? r.partners : 0, isRecord(r.people) ? Object.keys(r.people).length : 0)
  return typeof r.times === 'number' ? r.times : 0
}

/** 這一場裡 me 能比的「對方」：給了 vs 就是他；一對一是另一個人；主角在多人裡是每一個還在的人；NPC 是主角。 */
function vsOf(s: SceneLike, me: ActorId, vs: unknown): ActorId[] {
  if (typeof vs === 'string' && vs) return [vs]
  if (me !== s.pc) return [s.pc]
  return s.seats.filter((x) => x.id !== me && !x.out).map((x) => x.id)
}

/** 一條條件（含 all、any、not）在這一場對 me 成不成立；scene_* 自己判斷，其餘照 env.other（預設 k.conditions）。 */
export function sceneCondHolds(env: SceneCondEnv, c: Condition, me: ActorId): boolean {
  if (c.kind === 'all') return Array.isArray(c.of) && (c.of as Condition[]).every((x) => sceneCondHolds(env, x, me))
  if (c.kind === 'any') return Array.isArray(c.of) && (c.of as Condition[]).some((x) => sceneCondHolds(env, x, me))
  if (c.kind === 'not') return isRecord(c.of) && !sceneCondHolds(env, c.of as Condition, me)
  if (!isSceneCond(c.kind)) {
    if (env.other) return env.other(c, me)
    if (!env.k.conditions.kinds().includes(c.kind)) return false
    try { return env.k.conditions.test(c, { state: env.state, actor: me, stats: env.k.stats, timeRules: env.k.timeRules }) } catch { return false }
  }
  const s = env.s
  const st = env.state
  const list = (v: unknown): string[] => (textList(v) ? v : [])
  switch (c.kind) {
    case 'scene_nature': return list(c.is).includes(s.nature)
    case 'scene_role': return list(c.is).includes(me === s.pc ? s.role : ROLE_FLIP[s.role] ?? s.role)
    case 'scene_goal': return s.goal !== null && list(c.is).includes(s.goal)
    case 'scene_occasion': return (s.occasion ?? []).some((x) => list(c.is).includes(x))
    case 'scene_place': return list(c.is).includes(s.place_kind ?? 'private')
    case 'scene_watched': return env.watched(s)
    case 'scene_skin': {
      const a = st.actors[me]
      const deck = a && isRecord(a.ext.deck) ? a.ext.deck : null
      return (s.layer === 'net' && !!deck && isRecord(deck.avatar)) || env.granted?.(me, 'skin') === true
    }
    default: break
  }
  return vsOf(s, me, c.vs).some((vs) => {
    if (vs === me || !st.actors[vs]) return false
    switch (c.kind) {
      case 'scene_init': {
        const pair = me === s.pc ? s.pairs[vs] : vs === s.pc ? s.pairs[me] : undefined
        if (!pair) return false
        const mine = me === s.pc ? pair.init : 100 - pair.init
        return (typeof c.min !== 'number' || mine >= c.min) && (typeof c.max !== 'number' || mine <= c.max)
      }
      case 'scene_vs_exp': {
        const key = c.key === 'partners' ? 'partners' : 'times'
        const a = recNum(st.actors[vs], key)
        const b = recNum(st.actors[me], key)
        return c.than === 'less' ? a < b : a > b
      }
      case 'scene_vs_tag': {
        const t = env.tagState(st.actors[vs], String(c.tag))
        return c.deep === true ? t === 'deep' : t === 'has' || t === 'deep'
      }
      case 'scene_style_match': return env.styleMatch(me, vs)
      // 看對象（M7-skill-mech-a NL1-3）
      case 'scene_vs_favorite': {
        const r = st.actors[vs]!.ext.sex_record
        const fav = isRecord(r) && typeof r.favorite === 'string' && r.favorite !== '' ? r.favorite : undefined
        return c.is === 'me' ? fav === me : fav !== me
      }
      case 'scene_vs_contracted': {
        const identity = st.actors[vs]!.ext.identity
        return isRecord(identity) && identity.class === 'bound'
      }
      case 'scene_vs_look': case 'scene_vs_beast': {
        const d = sceneVsDelegate(c, vs)
        return !!d && sceneCondHolds(env, d, me)
      }
      case 'scene_body': {
        const a = st.actors[vs]!
        const body = typeof a.ext.body === 'string' ? a.ext.body : undefined
        if (c.is === 'same') {
          const mine = st.actors[me]?.ext.body
          return body !== undefined && body === mine
        }
        return body !== undefined && typeof a.gender === 'string' && LOOK_BODY[a.gender] !== undefined && LOOK_BODY[a.gender] !== body
      }
      default: return false
    }
  })
}

/** 把條件樹裡看「對方」的 scene_* 沒寫 vs 的填上 vs（技能的 needs：對方就是這一次的對象）。 */
export function withVs(c: Condition, vs: ActorId | undefined): Condition {
  if (vs === undefined) return c
  if ((c.kind === 'all' || c.kind === 'any') && Array.isArray(c.of)) return { ...c, of: (c.of as Condition[]).map((x) => withVs(x, vs)) }
  if (c.kind === 'not' && isRecord(c.of)) return { ...c, of: withVs(c.of as Condition, vs) }
  return (VS_CONDS as readonly string[]).includes(c.kind) && c.vs === undefined ? { ...c, vs } : c
}

/** 條件樹裡有沒有 scene_* 的條件（有的話要用場景的工作副本判斷）。 */
export function hasSceneCond(c: Condition): boolean {
  if ((c.kind === 'all' || c.kind === 'any') && Array.isArray(c.of)) return (c.of as Condition[]).some(hasSceneCond)
  if (c.kind === 'not' && isRecord(c.of)) return hasSceneCond(c.of as Condition)
  return isSceneCond(c.kind)
}

// ---- 揭露的畫面（NK9） ----

/** 感載的三段：遠（未滿一半）、近（未滿八成）、快到。 */
export const LOAD_BANDS = ['far', 'near', 'close'] as const
export type LoadBand = (typeof LOAD_BANDS)[number]
export const LOAD_BAND_NAME: Record<LoadBand, string> = { far: '還遠', near: '近了', close: '快到了' }
export function loadBand(now: number, max: number): LoadBand {
  if (max <= 0 || now * 2 < max) return 'far'
  return now * 10 < max * 8 ? 'near' : 'close'
}

/** 最敏感的部位：部位的敏感度修正最高的那一個（一樣高取部位清單裡前面的）；沒有部位是 null。 */
export function mostSensitive(parts: readonly string[], mod: (part: string) => number): string | null {
  let best: string | null = null
  for (const part of parts) if (best === null || mod(part) > mod(best)) best = part
  return best
}

// ---- 落款（S7 137）：結束時寫在對方身上，開場讀它 ----

export const MARK_EXT = 'night_mark'
export interface NightMark { by: ActorId; fit: number; skill: string }
export function markOf(a: Actor | undefined): NightMark | null {
  const m = a?.ext[MARK_EXT]
  return isRecord(m) && isText(m.by) && isInt(m.fit) ? { by: m.by, fit: m.fit, skill: isText(m.skill) ? m.skill : '' } : null
}
