// L6 功能 tuning 的資料與純函式：規則（內建的預設加資料蓋掉）、調校的內容格式、角色身上的記錄怎麼讀、這一個功能共用的名字。
// 規格：LEWD_SYSTEM 第 1 節「怎麼變」、第 4 節、第 6 節表裡「調校診所」那一列；CYBERWARE 第 1 節；dev/adr/0019 第七節與 P48、P49、P65；dev/work/M4-tuning.md。
//
// 不碰登錄表（登記在 index.ts）。

import type { ActorId, Condition, ContentEntry, GameState, Kernel, PassiveEffect } from '../../core'
import { clone, isRecord, isSafeInt, toMinutes, weeklyRule } from '../../core'

export const OWNER = 'tuning'
export const KIND = 'tuning'
export const RULE_KIND = 'tuning_rule'
export const FACILITY_TYPE_KIND = 'facility_type'
/** actor.ext 的鍵。 */
export const EXT = 'tuning'
/** 報告的 action。 */
export const INSTALL_ACTION = 'tuning.install'
export const REMOVE_ACTION = 'tuning.remove'
export const QUIET_ACTION = 'tuning.quiet'
export const WEEK_ACTION = 'tuning.week'
/** 條件與效果的名字。 */
export const TUNING_CONDITION = 'tuning'
export const TUNING_EFFECT = 'tuning'
export const TUNING_REMOVE_EFFECT = 'tuning_remove'
export const TUNING_FUSE_EFFECT = 'tuning_fuse'
export const SWAP_ACTION = 'tuning.swap'
/** 調校裡指「這一槽指定的人」的代號（M7-tuning-engine E5）：被動效果的字串裡寫它，生效時換成那一槽的對象。 */
export const TARGET_TOKEN = '$target'
/** 指定的人的兩種（LEWD_SYSTEM 第 4 節第 5、9 條）：person 有名有姓的人（認識的人、夥伴、名冊上的人），ally 隊友（夥伴或名冊上的人）。 */
export const TARGET_KINDS = ['person', 'ally'] as const
export type TargetKind = (typeof TARGET_KINDS)[number]
/** 焊死的調校換成一般版的檢定（QUESTS rg_queen_end_open：改造師、義體學 DC 22）：主角擲，DC 沒寫是 22。 */
export const SWAP_SKILL = 'cyberware'
export const SWAP_ATTR = 'tech'
export const SWAP_DC = 22
/** 別的功能的名字（只認名字與格式，不 import）。 */
export const BRIDGE_EFFECT = 'bridge'
export const SINK_EFFECT = 'sink'
export const HAS_BRIDGE = 'has_bridge'
export const AT_FACILITY = 'at_facility'
export const NO_BRIDGE_TEXT = '沒有橋就沒有調校槽。'
/** 一次斷線的鎖可以持續的天數換成分鐘。 */
export const MINUTES_PER_DAY = 1440
export const MAX_LOCK_DAYS = 3650
/** 一次跨好幾週最多補幾次。 */
export const MAX_CATCH_UP = 3

/** 橋的四項參數（features/lewd 的名字；這裡只認名字）。 */
export const BRIDGE_PARAMS = ['sensitivity', 'tolerance', 'craving', 'docility'] as const
export type BridgeParam = (typeof BRIDGE_PARAMS)[number]
export const PARAM_NAME: Record<BridgeParam, string> = { sensitivity: '敏感度', tolerance: '耐受', craving: '慾求', docility: '馴化' }
export const isParam = (v: unknown): v is BridgeParam => (BRIDGE_PARAMS as readonly unknown[]).includes(v)
export const paramStatId = (p: BridgeParam): string => `bridge_${p}`

/** 傾向的四條軸（features/lewd 的名字）。 */
export const AXES = ['relation', 'sense', 'body', 'costume'] as const
export type Axis = (typeof AXES)[number]
export const AXIS_NAME: Record<Axis, string> = { relation: '關係', sense: '感官', body: '身體', costume: '扮相' }

/**
 * 寫不成被動效果的幾個開關（封閉清單）。M7-tuning-engine 加五個（dev/adr/0059 第二節；LEWD_SYSTEM 第 4 節第 4、5、7、8、10 條）：
 *   fame_double        豔名的上升 ×2（一筆 { stat: 'fame_gain_pct', amount: 100 }，features/lewd 的豔名讀；有每週上限的來源照舊夾）
 *   guard_target       每一輪開始時指定的人身上有一層你給的護衛（bodyguard）（戰鬥掛點 round.start；要寫 target）
 *   no_intimacy_anchor 成人場景結算的沉溺變化是負的就改成 0（單位標籤，features/scene 讀）
 *   afterglow_none     餘韻的正面效果一律不算（單位標籤；核心的 afterglowPer 讀，優先於 afterglow_double；ADR 0061）
 *   partner_overload   搭檔過載時，自己的感載加上自己感載上限的一半（無條件捨去），不連鎖（戰鬥掛點 overload；要寫 target）
 * 0km-W11 加兩個（dev/work/0km-plan.md 3.7、3.25 與附錄 C）：
 *   partner_down       指定的人倒下（out 的 down、burnout）時，自己下一回合少 1 點行動點（給自己戰鬥狀態 ap_minus_1；忠犬原型的反面）
 *   partner_lost       指定的人離開名冊、原因是忠誠太低（「背叛」的近似）時，沉溺一次大漲 PARTNER_LOST_SINK 點（忠犬的反面；沒有「死亡」這種事，只有這一條路）
 * M7-small-5（dev/adr/0060 第四節）：sink_weekly 改成一筆 { stat: 'sink_weekly_gain', amount: 1 }（每週一沉溺加這個衍生數值的量）；
 *   「沉溺每週 +2」寫 cons { stat: 'sink_weekly_gain', amount: 2 }，「裝著時沉溺的下限 +2」寫 cons { stat: 'sink_floor', amount: 2 }（裝上去時沉溺抬到新的下限）。
 */
export const FLAGS = ['no_load_decay', 'sink_weekly', 'sink_resist', 'no_full_sync', 'afterglow_double', 'hp_to_load', 'fame_double', 'guard_target', 'no_intimacy_anchor', 'afterglow_none', 'partner_overload', 'partner_down', 'partner_lost'] as const
export type TuningFlag = (typeof FLAGS)[number]
export const isFlag = (v: unknown): v is TuningFlag => (FLAGS as readonly unknown[]).includes(v)
/** 反面的開關：requires 不成立（裝不穩）也照算。其餘是正面的開關，裝不穩就不算。 */
export const NEGATIVE_FLAGS: readonly TuningFlag[] = ['no_load_decay', 'sink_weekly', 'no_full_sync', 'fame_double', 'no_intimacy_anchor', 'afterglow_none', 'partner_overload', 'partner_down', 'partner_lost']
/** 要寫 target 才有意義的開關（對那一槽指定的人）。 */
export const TARGET_FLAGS: readonly TuningFlag[] = ['guard_target', 'partner_overload', 'partner_down', 'partner_lost']
export const FLAG_NAME: Record<TuningFlag, string> = {
  no_load_decay: '感載不自然消退', sink_weekly: '沉溺每週 +1', sink_resist: '沉溺每次上升 −1', no_full_sync: '開不了全檔', afterglow_double: '餘韻的正面效果加倍', hp_to_load: '受到的生命傷害有兩成改成感載',
  fame_double: '豔名的上升加倍', guard_target: '每一輪替指定的人擋傷害', no_intimacy_anchor: '親密關係不降低沉溺', afterglow_none: '餘韻沒有正面效果', partner_overload: '搭檔過載時自己也受一半',
  partner_down: '搭檔倒下時自己下一回合少 1 點行動點', partner_lost: '搭檔背叛離開時沉溺大漲',
}
/** 搭檔倒下時給自己的戰鬥狀態（data/rules/battle_statuses.json：下一回合少 1 點行動點）。 */
export const PARTNER_DOWN_STATUS = 'ap_minus_1'
/** 算「倒下」的退出方式（核心 out 掛點的 how）：生命歸零（down）與昏過去（burnout）；制伏、投降、逃走、被帶走都不算。 */
export const PARTNER_DOWN_HOWS: readonly string[] = ['down', 'burnout']
/** partner_lost：沉溺大漲幾點（暫定，平衡時再看）。 */
export const PARTNER_LOST_SINK = 20
/** partner_lost 看的離開名冊報告（features/roster 的 roster.leave，outcome.result 是原因）與算「背叛」的原因。 */
export const ROSTER_LEAVE_ACTION = 'roster.leave'
export const PARTNER_LOST_REASON = 'loyalty'
/** partner_lost 的報告 action。 */
export const LOST_ACTION = 'tuning.lost'
/** 衍生數值：豔名每一次上升多幾成（百分點；features/lewd 定義與讀）。 */
export const FAME_GAIN_STAT = 'fame_gain_pct'

export interface TuningEntry extends ContentEntry {
  name: string
  desc: string
  effects: PassiveEffect[]
  requires?: { axis?: Partial<Record<Axis, number>>; tag?: string }
  tags?: string[]
  price?: number
  flags?: TuningFlag[]
  scene?: { sensitivity?: Record<string, number> }
  /** 裝的時候要指定一個人（M7-tuning-engine E5）：person 有名有姓的人、ally 隊友；effects 與 cons 裡的 $target 換成他 */
  target?: TargetKind
  /** 反面的被動效果（M7-tuning-engine E6）：數字正負照寫、裝不穩也算（例：「對那個人的馴化視為 +30」寫 { stat: 'docility_vs.$target', amount: 30 }） */
  cons?: PassiveEffect[]
}

export interface TuningRules {
  /** 橋上的調校槽數 */
  slots: number
  install: { price: number; minutes: number }
  remove: { price: number; minutes: number }
  /** 焊死的調校換成一般版（M7-tuning-engine；暫定：拆加裝的價錢與時間） */
  swap: { price: number; minutes: number }
  /** 靜室：一次調幾點、價錢、每週幾次、往上調沉溺加幾、花的時間 */
  quiet: { step: number; price: number; per_week: number; sink_up: number; minutes: number }
  /** 開關 hp_to_load（痛覺轉譯）：生命傷害的百分之幾換成感載（兩成） */
  hp_to_load_pct: number
}

/** LEWD_SYSTEM 第 4 節與 dev/adr/0019 P48。 */
export const DEFAULT_TUNING_RULES: TuningRules = {
  slots: 2,
  install: { price: 300, minutes: 60 },
  remove: { price: 150, minutes: 60 },
  swap: { price: 450, minutes: 120 },
  quiet: { step: 5, price: 500, per_week: 1, sink_up: 1, minutes: 120 },
  hp_to_load_pct: 20,
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isCount = (v: unknown, max = 1_000_000): v is number => isSafeInt(v) && v >= 0 && v <= max
const isPositive = (v: unknown, max = 1_000_000): v is number => isSafeInt(v) && v >= 1 && v <= max

/** tuning_rule 的格式檢查。 */
export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.slots !== undefined && !isPositive(e.slots, 8)) p.push('slots 要是 1～8 的整數')
  for (const key of ['install', 'remove', 'swap'] as const) {
    const v = e[key]
    if (v === undefined) continue
    if (!isRecord(v)) { p.push(`${key} 要是 { price, minutes }`); continue }
    if (v.price !== undefined && !isCount(v.price)) p.push(`${key}.price 要是 0～1000000 的整數`)
    if (v.minutes !== undefined && !isCount(v.minutes, 525_600)) p.push(`${key}.minutes 要是 0～525600 的整數（分鐘）`)
  }
  if (e.hp_to_load_pct !== undefined && !isPositive(e.hp_to_load_pct, 100)) p.push('hp_to_load_pct 要是 1～100 的整數（生命傷害的百分之幾換成感載）')
  if (e.quiet !== undefined) {
    const q = e.quiet
    if (!isRecord(q)) p.push('quiet 要是 { step, price, per_week, sink_up, minutes }')
    else {
      if (q.step !== undefined && !isPositive(q.step, 100)) p.push('quiet.step 要是 1～100 的整數')
      if (q.price !== undefined && !isCount(q.price)) p.push('quiet.price 要是 0～1000000 的整數')
      if (q.per_week !== undefined && !isPositive(q.per_week, 100)) p.push('quiet.per_week 要是 1～100 的整數')
      if (q.sink_up !== undefined && !isCount(q.sink_up, 1000)) p.push('quiet.sink_up 要是 0～1000 的整數')
      if (q.minutes !== undefined && !isCount(q.minutes, 525_600)) p.push('quiet.minutes 要是 0～525600 的整數（分鐘）')
    }
  }
  return p
}


const deepFreeze = <T,>(v: T): T => {
  if (v !== null && typeof v === 'object' && !Object.isFrozen(v)) {
    Object.freeze(v)
    for (const x of Object.values(v)) deepFreeze(x)
  }
  return v
}
/** 合好的規則表照內容那一筆的物件身分快取（0bh）。沒有那一筆時共用一份預設。 */
const RULES_BY_ENTRY = new WeakMap<object, TuningRules>()
let RULES_DEFAULT: TuningRules | undefined

/** 現在生效的規則：資料 tuning_rule/default 蓋掉內建的預設（格式不對的欄位忽略）。同一份內容問到的是同一個物件，而且是唯讀的（凍結）：要改請自己複製。 */
export function tuningRules(k: Pick<Kernel, 'content'>): TuningRules {
  const e = k.content.hasKind(RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default') : undefined
  if (!e) return (RULES_DEFAULT ??= deepFreeze(clone(DEFAULT_TUNING_RULES)))
  let r = RULES_BY_ENTRY.get(e)
  if (!r) RULES_BY_ENTRY.set(e, (r = deepFreeze(buildTuningRules(e))))
  return r
}

function buildTuningRules(e: ContentEntry & Record<string, unknown>): TuningRules {
  const out = clone(DEFAULT_TUNING_RULES)
  const bad = new Set(ruleProblems(e).map((m) => m.split(/[ .：[]/)[0]))
  const ok = (key: string): boolean => e[key] !== undefined && !bad.has(key)
  if (ok('slots')) out.slots = e.slots as number
  if (ok('install')) Object.assign(out.install, clone(e.install as Record<string, number>))
  if (ok('remove')) Object.assign(out.remove, clone(e.remove as Record<string, number>))
  if (ok('swap')) Object.assign(out.swap, clone(e.swap as Record<string, number>))
  if (ok('quiet')) Object.assign(out.quiet, clone(e.quiet as Record<string, number>))
  if (ok('hp_to_load_pct')) out.hp_to_load_pct = e.hp_to_load_pct as number
  return out
}

/** 調校的內容格式檢查（被動效果的部分要等條件種類都裝好才查得出，放在 index.ts 的 ready）。 */
export function entryProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('name 要是一句話')
  if (!isText(e.desc)) p.push('desc 要是一句話')
  if (!Array.isArray(e.effects)) p.push('effects 要是被動效果的陣列（可以是空的）')
  if (e.requires !== undefined) {
    const r = e.requires
    if (!isRecord(r)) p.push('requires 要是 { axis?, tag? }')
    else {
      for (const f of Object.keys(r)) if (f !== 'axis' && f !== 'tag') p.push(`requires 沒有 ${f} 這個欄位（只有 axis、tag）`)
      if (r.tag !== undefined && !isText(r.tag)) p.push('requires.tag 要是傾向標籤的 id')
      if (r.axis !== undefined) {
        if (!isRecord(r.axis)) p.push('requires.axis 要是 { 軸: 最低等級 }')
        else {
          for (const [ax, lv] of Object.entries(r.axis)) {
            if (!(AXES as readonly string[]).includes(ax)) p.push(`requires.axis 的軸 ${ax} 要是 ${AXES.join('、')} 其中一個`)
            else if (!isSafeInt(lv) || lv < 0 || lv > 100) p.push(`requires.axis.${ax} 要是 0～100 的整數`)
          }
        }
      }
    }
  }
  if (e.tags !== undefined && !(Array.isArray(e.tags) && e.tags.every(isText))) p.push('tags 要是字串的陣列')
  if (e.price !== undefined && !isCount(e.price)) p.push('price 要是 0～1000000 的整數')
  if (e.flags !== undefined) {
    if (!Array.isArray(e.flags)) p.push('flags 要是開關的陣列')
    else for (const f of e.flags) if (!isFlag(f)) p.push(`flags：「${String(f)}」不在清單裡（可以寫：${FLAGS.join('、')}）`)
  }
  if (e.scene !== undefined) {
    const s = e.scene
    if (!isRecord(s)) p.push('scene 要是 { sensitivity? }')
    else {
      for (const f of Object.keys(s)) if (f !== 'sensitivity') p.push(`scene 沒有 ${f} 這個欄位（只有 sensitivity）`)
      if (s.sensitivity !== undefined) {
        if (!isRecord(s.sensitivity)) p.push('scene.sensitivity 要是 { 部位: 數字 }')
        else for (const [part, n] of Object.entries(s.sensitivity)) if (typeof n !== 'number' || !Number.isFinite(n)) p.push(`scene.sensitivity.${part} 要是數字`)
      }
    }
  }
  if (e.target !== undefined && !(TARGET_KINDS as readonly unknown[]).includes(e.target)) p.push(`target 要是 ${TARGET_KINDS.join(' 或 ')}（person：有名有姓的人；ally：隊友）`)
  if (e.cons !== undefined && !Array.isArray(e.cons)) p.push('cons 要是被動效果的陣列（反面：裝不穩也算）')
  if (e.target === undefined) {
    if (usesTarget(e.effects) || usesTarget(e.cons)) p.push(`effects 或 cons 用到了 ${TARGET_TOKEN}，要寫 target（裝的時候指定的人）`)
    if (Array.isArray(e.flags)) for (const f of e.flags) if ((TARGET_FLAGS as readonly unknown[]).includes(f)) p.push(`flags：「${String(f)}」是對指定的人的開關，要寫 target`)
  }
  for (const f of Object.keys(e)) if (!['id', 'name', 'desc', 'effects', 'requires', 'tags', 'price', 'flags', 'scene', 'target', 'cons'].includes(f)) p.push(`沒有 ${f} 這個欄位`)
  return p
}

/** 這個值（被動效果、陣列、物件）裡有沒有寫 $target。 */
export function usesTarget(v: unknown): boolean {
  if (typeof v === 'string') return v.includes(TARGET_TOKEN)
  if (Array.isArray(v)) return v.some(usesTarget)
  if (isRecord(v)) return Object.values(v).some(usesTarget)
  return false
}

/** 把值裡每一個字串的 $target 換成 who（深複製；沒寫的原樣）。 */
export function withTarget<T>(v: T, who: string): T {
  if (typeof v === 'string') return v.split(TARGET_TOKEN).join(who) as T
  if (Array.isArray(v)) return v.map((x) => withTarget(x, who)) as T
  if (isRecord(v)) return Object.fromEntries(Object.entries(v).map(([key, x]) => [key, withTarget(x, who)])) as T
  return v
}

// ---- 角色身上的記錄 ----

export interface TuningLock {
  /** 鑰匙在誰手上（角色或勢力的 id，或一句名字） */
  by: string
  /** 到這一分鐘為止（不含）有效；沒寫是永久的 */
  until?: number
}

/** 焊死（M7-tuning-engine，DOC-NL-2 DOC2-2；dev/adr/0059 第四節）：這一個裝著的調校拆不下來、擠不掉、換橋也不掉；寫了 to 的可以在調校診所換成 to（擲 dc）。 */
export interface TuningFuse {
  /** 可以換成的一般版（調校 id）；沒寫就是換不了 */
  to?: string
  /** 換的檢定 DC（主角擲義體學）；沒寫是 SWAP_DC（22） */
  dc?: number
}

export interface TuningExt {
  /** 每個槽裡裝的調校 id；沒裝是 null */
  slots: Array<string | null>
  locked: Record<string, TuningLock>
  /** 每一個裝著的調校指定的人（調校 id → 角色 id；M7-tuning-engine E5）。沒有指定的不列 */
  targets: Record<string, string>
  /** 焊死的調校（調校 id → 換成一般版的路）。沒有的不列 */
  fused: Record<string, TuningFuse>
  /** 最近一次在靜室調過是第幾週、那一週調了幾次 */
  quiet_week?: number
  quiet_n?: number
}

export const nowOf = (state: Pick<GameState, 'time'>): number => toMinutes(state.time)

/** 這一刻是第幾週（第一個週一 06:00 是第 1 週；功能之間不互相 import，各寫一份）。 */
export function weekOf(k: Pick<Kernel, 'timeRules'>, at: number): number {
  const rule = weeklyRule(k.timeRules)
  return Math.floor((at - rule.offset) / rule.every) + 1
}

/** 讀 actor.ext.tuning（壞的欄位略過；槽數補到規則的數字，不夠的補 null；過了期限的鎖不列）。 */
export function readExt(state: Pick<GameState, 'actors' | 'time'>, actor: ActorId, slots: number): TuningExt {
  const raw = state.actors[actor]?.ext[EXT]
  const out: TuningExt = { slots: Array.from({ length: slots }, () => null), locked: {}, targets: {}, fused: {} }
  if (!isRecord(raw)) return out
  const now = nowOf(state)
  if (Array.isArray(raw.slots)) {
    raw.slots.slice(0, Math.max(slots, 0)).forEach((v, i) => { if (isText(v)) out.slots[i] = v })
  }
  if (isRecord(raw.locked)) {
    for (const [id, lock] of Object.entries(raw.locked)) {
      if (!isRecord(lock) || !isText(lock.by)) continue
      const until = isSafeInt(lock.until) ? lock.until : undefined
      if (until !== undefined && until <= now) continue
      out.locked[id] = { by: lock.by, ...(until !== undefined ? { until } : {}) }
    }
  }
  if (isRecord(raw.targets)) for (const [id, who] of Object.entries(raw.targets)) if (isText(who)) out.targets[id] = who
  if (isRecord(raw.fused)) {
    for (const [id, f] of Object.entries(raw.fused)) {
      if (!isRecord(f)) continue
      out.fused[id] = { ...(isText(f.to) ? { to: f.to } : {}), ...(isSafeInt(f.dc) && f.dc >= 1 && f.dc <= 40 ? { dc: f.dc } : {}) }
    }
  }
  if (isSafeInt(raw.quiet_week)) out.quiet_week = raw.quiet_week
  if (isSafeInt(raw.quiet_n)) out.quiet_n = raw.quiet_n
  return out
}

/** 要寫回去的值：只留還裝著的鎖、對象與焊死（targets、fused 是空的不寫）。 */
export function writeExt(ext: TuningExt): Record<string, unknown> {
  const locked: Record<string, TuningLock> = {}
  for (const [id, lock] of Object.entries(ext.locked)) if (ext.slots.includes(id)) locked[id] = lock
  const targets: Record<string, string> = {}
  for (const [id, who] of Object.entries(ext.targets)) if (ext.slots.includes(id)) targets[id] = who
  const fused: Record<string, TuningFuse> = {}
  for (const [id, f] of Object.entries(ext.fused)) if (ext.slots.includes(id)) fused[id] = { ...f }
  return {
    slots: [...ext.slots], locked,
    ...(Object.keys(targets).length > 0 ? { targets } : {}), ...(Object.keys(fused).length > 0 ? { fused } : {}),
    ...(ext.quiet_week !== undefined ? { quiet_week: ext.quiet_week } : {}), ...(ext.quiet_n !== undefined ? { quiet_n: ext.quiet_n } : {}),
  }
}

export const cloneExt = (ext: TuningExt): TuningExt => clone(ext)

/** 這一槽擠得掉、拆得掉嗎（換橋清得掉嗎）：沒上鎖也沒焊死。 */
export const looseSlot = (ext: TuningExt, id: string): boolean => !ext.locked[id] && !ext.fused[id]

/** 這個人裝著的調校 id（槽的順序，不含空的）。 */
export const installedIds = (ext: TuningExt): string[] => ext.slots.filter((s): s is string => s !== null)

export const entryOf = (k: Pick<Kernel, 'content'>, id: string): TuningEntry | undefined => (k.content.hasKind(KIND) ? k.content.get<TuningEntry>(KIND, id) : undefined)

export const nameOfActor = (state: Pick<GameState, 'actors'>, id: ActorId): string => state.actors[id]?.name ?? id

/** 鑰匙在誰手上：拿鑰匙的可以是角色、還沒進隊的人物、勢力（id 換成名字），或本來就是一句名字（照舊）。 */
export function keeperName(k: Pick<Kernel, 'content'>, state: Pick<GameState, 'actors'>, by: string): string {
  const named = (kind: string): string | undefined => (k.content.hasKind(kind) ? k.content.get<{ id: string; name?: string }>(kind, by)?.name : undefined)
  return state.actors[by]?.name ?? named('npc') ?? named('faction') ?? by
}

/** 這個人有橋嗎（用條件 has_bridge 問；沒有人註冊就當沒有）。 */
export function hasBridge(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState, actor: ActorId): boolean {
  if (!state.actors[actor] || !k.conditions.kinds().includes(HAS_BRIDGE)) return false
  return k.conditions.test({ kind: HAS_BRIDGE }, { state, actor, stats: k.stats, timeRules: k.timeRules })
}

/** requires 成立嗎（用條件 tendency_axis、tendency_tag 問；沒有人註冊那兩個條件就不成立）。 */
export function stableOf(k: Pick<Kernel, 'conditions' | 'stats' | 'timeRules'>, state: GameState, actor: ActorId, entry: TuningEntry): boolean {
  const r = entry.requires
  if (!r) return true
  const ctx = { state, actor, stats: k.stats, timeRules: k.timeRules }
  const known = k.conditions.kinds()
  const checks: Condition[] = []
  if (r.axis) for (const [axis, min] of Object.entries(r.axis)) if (typeof min === 'number' && min > 0) checks.push({ kind: 'tendency_axis', axis, min } as Condition)
  if (r.tag) checks.push({ kind: 'tendency_tag', tag: r.tag } as Condition)
  return checks.every((c) => known.includes(c.kind) && k.conditions.test(c, ctx))
}

/** requires 寫了什麼的一句話（給「裝不穩」的原因用）。 */
export function requiresText(k: Pick<Kernel, 'content'>, entry: TuningEntry): string {
  const r = entry.requires
  if (!r) return ''
  const parts: string[] = []
  if (r.axis) for (const [axis, min] of Object.entries(r.axis)) if (typeof min === 'number' && min > 0) parts.push(`${AXIS_NAME[axis as Axis] ?? axis}${min} 級以上`)
  if (r.tag) {
    const t = k.content.hasKind('tendency_tag') ? (k.content.get<ContentEntry & { name?: unknown }>('tendency_tag', r.tag)?.name as string | undefined) : undefined
    parts.push(`有「${t ?? r.tag}」這個傾向`)
  }
  return parts.join('、')
}

/** 正的那一筆嗎（裝不穩時不算的是這些）：amount 為正的，或加標籤的 unit_tag。 */
export const isPositiveEffect = (e: PassiveEffect): boolean => ('unit_tag' in e || 'battle_status' in e ? true : (e as { amount: number }).amount > 0)
