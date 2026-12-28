// L6 功能 media 的資料與純函式：狀態的形狀（state.ext.media）、規則（內建的預設加資料蓋掉）、讀取與寫入的變更、算式。
// 規格：MEDIA 1.1 節、第 2 節、2.1 節；EVENTS 2.4 節的 footage；DATA 第 11 節；dev/adr/0020 第一節、第十三節、V1～V6、V54、V57；dev/work/M5-media-chain.md。
//
// 內容種類：
//   media_rule  { id: 'default', source_type, quality, draw, trust, risk, fame_step, old_days, fresh_days, uses }：蓋掉下面 DEFAULT_MEDIA_RULES 的數字（規則表，overridable）
//
// 狀態 state.ext.media（形狀見 MediaState）。**只經由下面這幾種變更改**（ops.ts 註冊；一份報告可以疊好幾筆，不會互相蓋掉）：
//   media.rec { on }              開關錄影
//   media.add { record }          記一則（id 套用時發）
//   media.stage { add?, clear? }  委託階段的暫存：累加、或清掉
//   media.make { footage, record? } 多一段素材（record 有寫就把那一則標成轉過了）
//   media.use { ref, take }       用掉一件的次數（take 是 1，或 'all' 扣光；ref 是素材 ft… 或片 cl…，片的次數和素材各算各的）
//   media.clip { clip }           剪出一支片（id 套用時發 cl<seq>；M5-media-cut）
//   media.recut { ref, … }        重剪：換角度、三個數字、card（每支片一次）
//   media.retitle { ref, … }      改片的標題與簡介
//   media.charge { refs, who }    這件料（與剪成它的來源）已經因為 who 扣過「擅自發布」（M7-post-media；consent.ts）
// 回到快照（rewind.keep）直接用 ext 變更整份換。

import type { AttrId, Change, ContentEntry, GameState, Kernel } from '../../core'
import { clamp, frozenCopy, isRecord, isSafeInt, meterOf, peekSealed, toMinutes } from '../../core'
import type { Pov } from './pov'
import { legacyPov, povParts, povText, readPov } from './pov'

export const OWNER = 'media'
export const EXT = 'media'
export const RULE_KIND = 'media_rule'

export const REC_STAT = 'rec_grade'
/** 隊上帶著的錄影無人機（感測器帶內建錄影）的等級 0～5：只定義、預設 0，由裝備或組裝成品的效果 { stat: 'drone_rec' } 給（M5-media-pov） */
export const DRONE_REC_STAT = 'drone_rec'
/** 戴在身上的攝影臂的等級（飾品通用格；0～3，只定義、預設 0）：攝影臂（飾品）的被動效果寫 { stat: 'arm_rec', amount: 等級 }，戴著的人就有一個隨身鏡頭（M5-media-cam） */
export const ARM_REC_STAT = 'arm_rec'
export const QUALITY_STAT = 'footage_quality'
/** 一則紀錄自己帶的品質加成上限（hint.quality；live_record_quality 的數值夾 0～2，和 live 一樣；0km-W19） */
export const RECORD_BONUS_MAX = 2
export const CAP_STAT = 'footage_cap'

export const ANGLE_KIND = 'footage_angle'
export const CUT_PICK_STAT = 'cut_pick'
export const FORGE_BONUS_STAT = 'forge_bonus'
export const FORGE_QUALITY_STAT = 'forge_quality'
export const FORGE_RISK_STAT = 'forge_risk'

export const REC_ACTION = 'media.rec'
export const CAM_ACTION = 'media.cam'
export const CONVERT_ACTION = 'media.convert'
export const CUT_ACTION = 'media.cut'
export const RECUT_ACTION = 'media.recut'
export const RETITLE_ACTION = 'media.retitle'
export const FORGE_ACTION = 'media.forge'
export const UPLOAD_ACTION = 'media.upload'
export const SELL_ACTION = 'media.sell'
export const DEAL_ACTION = 'media.deal'

/** 片的標題與簡介的字數上限（照「字」算，Array.from；使用者 2026-11-25）。 */
export const CLIP_TITLE_MAX = 30
export const CLIP_INTRO_MAX = 100

/** 類型的 id（MEDIA 第 2 節）與給玩家看的名字。 */
export const TYPES = ['battle', 'scandal', 'crime', 'intimate', 'celebrity', 'daily'] as const
export type MediaType = (typeof TYPES)[number]
export const TYPE_NAME: Record<MediaType, string> = { battle: '戰鬥', scandal: '醜聞', crime: '罪證', intimate: '親密', celebrity: '名人', daily: '日常' }
/** 記號的字彙（RecordEntry.marks）：crit 要害、boss 首領倒下、celebrity 名人、hq 高品質、live 直播、lost 戰敗的畫面、adult 成人場景、self 畫面裡有你（由視角決定，MEDIA 2.2）、cut_short 無人機被擊落、斷錄。 */
export const MARKS = ['crit', 'boss', 'celebrity', 'hq', 'live', 'lost', 'adult', 'self', 'cut_short'] as const
export type Mark = (typeof MARKS)[number]
/** 素材的來歷。 */
export const ORIGINS = ['own', 'bought', 'stolen', 'given', 'staff', 'event'] as const
export type Origin = (typeof ORIGINS)[number]
export const AUTHENTIC = ['real', 'edited', 'forged'] as const
export type Authentic = (typeof AUTHENTIC)[number]
export const FRESH = ['new', 'ok', 'old'] as const
export type Fresh = (typeof FRESH)[number]
/** 為什麼沒錄到：off 錄影關著、none 隊伍裡沒有人錄得到、banned 那個地方不准錄。 */
export const MISSES = ['off', 'none', 'banned'] as const
export type Miss = (typeof MISSES)[number]

export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0

/**
 * 這個 id 不是勢力（fix-v014 L3）：none 是「沒有勢力」；館方的標籤（迷宮館的 maze：查不到這個勢力，敵人的 culture 寫它）只拿來挑敵人。
 * 其餘照寫的（世界包自己加的勢力、別人寫的名字都認）。
 */
export const notFaction = (k: Pick<Kernel, 'content'>, id: string): boolean => id === 'none'
  || (k.content.hasKind('faction') && k.content.get('faction', id) === undefined && k.content.hasKind('enemy') && k.content.list<{ id: string; culture?: unknown }>('enemy').some((e) => e.culture === id))
/** 涉及的勢力裡真的是勢力的（舊存檔的素材可能記過 none、maze）。 */
export const realFactions = (k: Pick<Kernel, 'content'>, ids: readonly string[]): string[] => ids.filter((id) => !notFaction(k, id))
const isMark = (v: unknown): v is Mark => (MARKS as readonly unknown[]).includes(v)
export const isType = (v: unknown): v is MediaType => (TYPES as readonly unknown[]).includes(v)
export const isOrigin = (v: unknown): v is Origin => (ORIGINS as readonly unknown[]).includes(v)
const texts = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.filter(isText))] : [])

// ---- 規則 ----

export interface MediaRules {
  /** 來源對類型的預設（V4）：鍵是來源的種類（battle、scene、event、live、stage），stage 另有 stage:<面>（stage:net 是罪證）；沒寫的來源是 daily */
  source_type: Record<string, MediaType>
  quality: {
    /** 起點 */
    base: number
    /** 錄影義體的等級夠高的加成：[等級, 加多少]，取符合的最大那一筆（I～II +0、III～IV +1、V +2） */
    rec_steps: Array<[number, number]>
    /** 那一則有 crit、boss、celebrity 任一個 */
    highlight: number
    /** 基本功（隊伍裡 skills 裡最高的一項）的加成：[等級, 加多少] */
    skill_steps: Array<[number, number]>
    skills: string[]
    /** 高品質記號 hq */
    hq: number
    /** 紀錄超過 old_days 天才轉 */
    old: number
    /** 戰敗的畫面（記號 lost） */
    lost: number
    /** 撤退收回的那一則（使用者 2026-11-24 第 2、3 題：失敗收回的不扣） */
    retreat: number
    /** 上限 = cap_base + footage_cap，最高 cap_max */
    cap_base: number
    cap_max: number
  }
  /** 看點：涉及名人 +celebrity；親密類加主角各區豔名最高那一區的級數 */
  draw: { celebrity: number }
  /** 可信 = 品質 × mult，偽造 −forged，夾 0～max */
  trust: { mult: number; forged: number; max: number }
  /** 風險 = base ＋ 偽造 forged */
  risk: { base: number; forged: number }
  /** 豔名每幾點算一級（MEDIA 第 2 節；LEWD 的 fame_step 也是 30） */
  fame_step: number
  /** 紀錄超過幾天才轉算舊 */
  old_days: number
  /** 新鮮度：幾天內「新」、幾天內「尚可」，之後「舊貨」 */
  fresh_days: { new: number; ok: number }
  /** 一段素材的使用次數 */
  uses: number
  /** 剪片、偽造、發布、賣斷、談判、保命符的數字（M5-media-cut；MEDIA 第 3、5 節，dev/adr/0020 V7～V11 的暫定值） */
  cut: { minutes: number }
  forge: { minutes: number; dc: number; q_ok: number; q_crit: number; q_fail: number }
  upload: {
    /** 訂閱 +看點 × subs_pct %（最少看點 × subs_min 人） */
    subs_pct: number
    subs_min: number
    /** 公信力 +（可信 − cred_base）÷ cred_div 往 0 捨去，夾在正負 cred_limit */
    cred_base: number
    cred_div: number
    cred_limit: number
    /** 風險擲中：涉及的每個勢力敵對值加多少；假料被拆穿公信力扣多少 */
    hostility: number
    exposed: number
    /**
     * 館方授權的料（tags 有 house: 開頭的，M5-live-houses；V53）上架要選地方：只上內場（via: house）不給訂閱與公信力，只給打賞（看點 × house_tip，沒有風險）；
     * 過限幅上萬華鏡（via: public）照一般的上架算，訂閱與打賞 ×public_mult（館拿其餘的）。
     */
    house_tip: number
    public_mult: number
    /** 匿名：訂閱與公信力的增減乘多少（往 0 捨去）、風險少多少 */
    anon_mult: number
    anon_risk: number
  }
  sell: { price: number; exclusive: number }
  deal: { dc: number; per_grade: number; cash_mult: number; fail_hostility: number; floor: number }
  keep: { type: MediaType; quality_min: number; floor: number }
  /** 勢力的資料沒寫等級時當幾級（V8） */
  grade_default: number
  /** 視角（MEDIA 2.2、第 3 節；M5-media-pov、M5-media-cam）：看點與可信的加減（主角的 POV 的親密與戰鬥 +1、空拍的戰鬥 +1、監視器看點 −1 與可信 +2、別人的 POV 的罪證類可信 +2、多機位 +1）、監視器與別人的 POV 的等級（品質的上限） */
  pov: { pov_draw: number; drone_draw: number; cctv_draw: number; cctv_trust: number; other_trust: number; multi_draw: number; cctv_grade: number; other_grade: number }
  /** 攝影臂與針孔（ITEMS 第 6 節、MEDIA 2.2 節）：夾在定點的攝影臂換地方花的分鐘、藏針孔花的分鐘、戰鬥中收合或拆裝攝影臂花的行動點 */
  cam: { clamp_minutes: number; pinhole_minutes: number; arm_ap: number }
  /**
   * 擅自發布（dev/adr/0026 第六節；暫定）：被拍的人沒有同意、又不熟，發出去就扣。min 親密度到這個數字以上原諒；affinity、loyalty 是扣的數字（名冊上的人才扣忠誠）；
   * types 是哪幾種類型才算；hows 是哪幾種用法算「發布」（media.spend 的 how）。
   */
  consent: { min: number; affinity: number; loyalty: number; types: MediaType[]; hows: string[] }
}

export const DEFAULT_MEDIA_RULES: MediaRules = {
  source_type: { battle: 'battle', scene: 'intimate', event: 'daily', stage: 'battle', 'stage:net': 'crime', live: 'daily', quest: 'daily' },
  quality: {
    base: 1, rec_steps: [[3, 1], [5, 2]], highlight: 1, skill_steps: [[3, 1], [5, 2]], skills: ['perform', 'investigate'], hq: 1, old: -1, lost: -1, retreat: -1, cap_base: 3, cap_max: 5,
  },
  draw: { celebrity: 1 },
  trust: { mult: 2, forged: 3, max: 10 },
  risk: { base: 2, forged: 5 },
  fame_step: 30,
  old_days: 7,
  fresh_days: { new: 3, ok: 7 },
  uses: 3,
  cut: { minutes: 240 },
  forge: { minutes: 240, dc: 15, q_ok: 2, q_crit: 3, q_fail: 1 },
  upload: { subs_pct: 0.5, subs_min: 2, cred_base: 5, cred_div: 2, cred_limit: 2, hostility: 5, exposed: 8, house_tip: 15, public_mult: 0.6, anon_mult: 0.7, anon_risk: 5 },
  sell: { price: 80, exclusive: 1.5 },
  deal: { dc: 13, per_grade: 2, cash_mult: 2, fail_hostility: 5, floor: 5 },
  keep: { type: 'crime', quality_min: 4, floor: 5 },
  grade_default: 2,
  pov: { pov_draw: 1, drone_draw: 1, cctv_draw: -1, cctv_trust: 2, other_trust: 2, multi_draw: 1, cctv_grade: 1, other_grade: 3 },
  cam: { clamp_minutes: 240, pinhole_minutes: 10, arm_ap: 1 },
  consent: { min: 60, affinity: -6, loyalty: -10, types: ['intimate', 'scandal'], hows: ['post', 'upload', 'episode'] },
}

/** 新加的幾組數字：每一格的合法範圍（有小數的）。 */
const NEW_RULE_FIELDS: Record<string, Record<string, [number, number]>> = {
  cut: { minutes: [1, 1440] },
  forge: { minutes: [1, 1440], dc: [1, 40], q_ok: [1, 5], q_crit: [1, 5], q_fail: [1, 5] },
  upload: { subs_pct: [0, 100], subs_min: [0, 1000], cred_base: [0, 10], cred_div: [1, 10], cred_limit: [0, 20], hostility: [0, 100], exposed: [0, 100], house_tip: [0, 100000], public_mult: [0, 1], anon_mult: [0, 1], anon_risk: [0, 20] },
  sell: { price: [0, 100000], exclusive: [1, 10] },
  deal: { dc: [1, 40], per_grade: [0, 10], cash_mult: [0, 20], fail_hostility: [0, 100], floor: [0, 100] },
  keep: { quality_min: [1, 5], floor: [0, 100] },
  pov: { pov_draw: [0, 5], drone_draw: [0, 5], cctv_draw: [-5, 0], cctv_trust: [0, 10], other_trust: [0, 10], multi_draw: [0, 5], cctv_grade: [1, 5], other_grade: [1, 5] },
  cam: { clamp_minutes: [0, 1440], pinhole_minutes: [0, 1440], arm_ap: [0, 3] },
}
const finiteIn = (v: unknown, lo: number, hi: number, int = false): v is number => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi && (!int || Number.isInteger(v))
/** 這幾組的數字都是整數（看點、分鐘、行動點） */
const INT_GROUPS: readonly string[] = ['pov', 'cam']

const isStep = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && isSafeInt(v[0]) && v[0] >= 1 && isSafeInt(v[1]) && v[1] >= -5 && v[1] <= 5
const steps = (v: unknown): Array<[number, number]> => (Array.isArray(v) ? v.filter(isStep).map((s) => [s[0], s[1]] as [number, number]) : [])
const smallInt = (v: unknown, min: number, max: number): v is number => isSafeInt(v) && v >= min && v <= max

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.source_type !== undefined) {
    if (!isRecord(e.source_type)) p.push('source_type 要是 { 來源: 類型 }')
    else for (const [k, v] of Object.entries(e.source_type)) if (!isType(v)) p.push(`source_type.${k} 要是 ${TYPES.join('、')} 其中一個`)
  }
  if (e.quality !== undefined) {
    const q = e.quality
    if (!isRecord(q)) p.push('quality 要是物件')
    else {
      for (const key of ['base', 'highlight', 'hq', 'old', 'lost', 'retreat'] as const) if (q[key] !== undefined && !smallInt(q[key], -5, 5)) p.push(`quality.${key} 要是 −5～5 的整數`)
      for (const key of ['cap_base', 'cap_max'] as const) if (q[key] !== undefined && !smallInt(q[key], 1, 5)) p.push(`quality.${key} 要是 1～5 的整數`)
      for (const key of ['rec_steps', 'skill_steps'] as const) if (q[key] !== undefined && !(Array.isArray(q[key]) && (q[key] as unknown[]).every(isStep))) p.push(`quality.${key} 要是 [等級, 加成] 的陣列`)
      if (q.skills !== undefined && !(Array.isArray(q.skills) && q.skills.every(isText))) p.push('quality.skills 要是基本功 id 的陣列')
    }
  }
  for (const [key, fields] of [['draw', ['celebrity']], ['trust', ['mult', 'forged', 'max']], ['risk', ['base', 'forged']], ['fresh_days', ['new', 'ok']]] as const) {
    const v = e[key]
    if (v === undefined) continue
    if (!isRecord(v)) p.push(`${key} 要是物件`)
    else for (const f of fields) if (v[f] !== undefined && !smallInt(v[f], 0, 1000)) p.push(`${key}.${f} 要是 0～1000 的整數`)
  }
  for (const [key, lo, hi] of [['fame_step', 1, 1000], ['old_days', 1, 3650], ['uses', 1, 20]] as const) if (e[key] !== undefined && !smallInt(e[key], lo, hi)) p.push(`${key} 要是 ${lo}～${hi} 的整數`)
  if (isRecord(e.fresh_days) && smallInt(e.fresh_days.new, 0, 1000) && smallInt(e.fresh_days.ok, 0, 1000) && e.fresh_days.new > e.fresh_days.ok) p.push('fresh_days.new 不能大於 fresh_days.ok')
  for (const [key, fields] of Object.entries(NEW_RULE_FIELDS)) {
    const v = e[key]
    if (v === undefined) continue
    if (!isRecord(v)) { p.push(`${key} 要是物件`); continue }
    for (const [f, [lo, hi]] of Object.entries(fields)) if (v[f] !== undefined && !finiteIn(v[f], lo, hi, INT_GROUPS.includes(key))) p.push(`${key}.${f} 要是 ${lo}～${hi} 的${INT_GROUPS.includes(key) ? '整數' : '數字'}`)
  }
  if (isRecord(e.keep) && e.keep.type !== undefined && !isType(e.keep.type)) p.push(`keep.type 要是 ${TYPES.join('、')} 其中一個`)
  if (e.grade_default !== undefined && !smallInt(e.grade_default, 1, 5)) p.push('grade_default 要是 1～5 的整數')
  if (e.consent !== undefined) {
    const c = e.consent
    if (!isRecord(c)) p.push('consent 要是物件')
    else {
      if (c.min !== undefined && !smallInt(c.min, 0, 100)) p.push('consent.min 要是 0～100 的整數')
      for (const f of ['affinity', 'loyalty'] as const) if (c[f] !== undefined && !(isSafeInt(c[f]) && (c[f] as number) <= 0)) p.push(`consent.${f} 要是 0 以下的整數`)
      if (c.types !== undefined && !(Array.isArray(c.types) && c.types.every(isType))) p.push(`consent.types 要是 ${TYPES.join('、')} 的陣列`)
      if (c.hows !== undefined && !(Array.isArray(c.hows) && c.hows.length > 0 && c.hows.every(isText))) p.push('consent.hows 要是非空文字的陣列（至少一個）')
    }
  }
  return p
}

/** 照內容那一筆（media_rule/default）的物件身分快取（0dj，照 0bh）；沒有那一筆時共用一份預設。 */
const RULES_BY_ENTRY = new WeakMap<object, MediaRules>()
let RULES_DEFAULT: MediaRules | undefined

/**
 * 現在生效的規則：資料 media_rule/default 蓋掉內建的預設（格式不對的欄位忽略）。
 * 同一份內容問到的是同一個物件，而且是唯讀的（凍結；0dj）：要改請自己複製。內容換了（讀檔、換包）就是另一筆、另算一份。
 */
export function mediaRules(k: Pick<Kernel, 'content'>): MediaRules {
  const e = k.content.hasKind(RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default') : undefined
  if (!e) return (RULES_DEFAULT ??= frozenCopy(buildMediaRules(undefined)))
  let r = RULES_BY_ENTRY.get(e)
  if (!r) RULES_BY_ENTRY.set(e, (r = frozenCopy(buildMediaRules(e))))
  return r
}

function buildMediaRules(e: (ContentEntry & Record<string, unknown>) | undefined): MediaRules {
  const d = DEFAULT_MEDIA_RULES
  const out: MediaRules = {
    source_type: { ...d.source_type }, quality: { ...d.quality, rec_steps: d.quality.rec_steps.map((s) => [...s] as [number, number]), skill_steps: d.quality.skill_steps.map((s) => [...s] as [number, number]), skills: [...d.quality.skills] },
    draw: { ...d.draw }, trust: { ...d.trust }, risk: { ...d.risk }, fame_step: d.fame_step, old_days: d.old_days, fresh_days: { ...d.fresh_days }, uses: d.uses,
    cut: { ...d.cut }, forge: { ...d.forge }, upload: { ...d.upload }, sell: { ...d.sell }, deal: { ...d.deal }, keep: { ...d.keep }, grade_default: d.grade_default, pov: { ...d.pov }, cam: { ...d.cam },
    consent: { ...d.consent, types: [...d.consent.types], hows: [...d.consent.hows] },
  }
  if (!e) return out
  if (isRecord(e.source_type)) for (const [key, v] of Object.entries(e.source_type)) if (isType(v)) out.source_type[key] = v
  if (isRecord(e.quality)) {
    const q = e.quality
    for (const key of ['base', 'highlight', 'hq', 'old', 'lost', 'retreat'] as const) if (smallInt(q[key], -5, 5)) out.quality[key] = q[key]
    for (const key of ['cap_base', 'cap_max'] as const) if (smallInt(q[key], 1, 5)) out.quality[key] = q[key]
    for (const key of ['rec_steps', 'skill_steps'] as const) if (Array.isArray(q[key]) && (q[key] as unknown[]).every(isStep)) out.quality[key] = steps(q[key])
    if (Array.isArray(q.skills) && q.skills.every(isText)) out.quality.skills = [...q.skills]
  }
  for (const [key, fields] of [['draw', ['celebrity']], ['trust', ['mult', 'forged', 'max']], ['risk', ['base', 'forged']], ['fresh_days', ['new', 'ok']]] as const) {
    const v = e[key]
    if (!isRecord(v)) continue
    const dst = out[key] as Record<string, number>
    for (const f of fields) if (smallInt(v[f], 0, 1000)) dst[f] = v[f]
  }
  if (out.fresh_days.new > out.fresh_days.ok) out.fresh_days = { ...d.fresh_days }
  for (const [key, fields] of Object.entries(NEW_RULE_FIELDS)) {
    const v = e[key]
    if (!isRecord(v)) continue
    const dst = out[key as 'cut'] as unknown as Record<string, number>
    for (const [f, [lo, hi]] of Object.entries(fields)) if (finiteIn(v[f], lo, hi, INT_GROUPS.includes(key))) dst[f] = v[f]
  }
  if (isRecord(e.keep) && isType(e.keep.type)) out.keep.type = e.keep.type
  if (smallInt(e.grade_default, 1, 5)) out.grade_default = e.grade_default
  if (isRecord(e.consent)) {
    const c = e.consent
    if (smallInt(c.min, 0, 100)) out.consent.min = c.min
    for (const f of ['affinity', 'loyalty'] as const) if (isSafeInt(c[f]) && (c[f] as number) <= 0) out.consent[f] = c[f] as number
    if (Array.isArray(c.types) && c.types.every(isType)) out.consent.types = [...new Set(c.types)]
    if (Array.isArray(c.hows) && c.hows.length > 0 && c.hows.every(isText)) out.consent.hows = [...new Set(c.hows)]
  }
  for (const [key, lo, hi] of [['fame_step', 1, 1000], ['old_days', 1, 3650], ['uses', 1, 20]] as const) if (smallInt(e[key], lo, hi)) out[key] = e[key]
  if (out.quality.cap_base > out.quality.cap_max) out.quality.cap_max = out.quality.cap_base
  return out
}

// ---- 狀態 ----

export interface Involves {
  factions: string[]
  people: string[]
}

export interface RecordSource {
  /** battle、stage、event、scene、live，或別的功能自己的種類 */
  kind: string
  ref?: string
  report?: string
}

export interface RecordEntry {
  id: string
  /** 記下來的時間（總分鐘） */
  at: number
  source: RecordSource
  label: string
  /** 拍的人（那一刻隊伍裡 rec_grade 最高的）；沒錄到是 null */
  by: string | null
  /** 那一刻的錄影等級（0～5；沒錄到是 0） */
  grade: number
  type: MediaType
  involves: Involves
  marks: Mark[]
  exclusive: boolean
  /** 沒錄到的原因（by 是 null 才有） */
  miss?: Miss
  /** 回到快照時被收回（使用者 2026-11-24：不限制轉成素材） */
  retracted?: true
  /** 被收回的方式是撤退（轉成素材時品質另外 −1） */
  retreat?: true
  /** 這一則自己帶的品質加成（0～RECORD_BONUS_MAX；直播收播時 hint.quality 帶進來的 live_record_quality，髮飾麥克風；0km-W19）：轉成素材時加在品質上，照樣被鏡頭等級的上限夾住 */
  bonus?: number
  /** 內容標籤（成人場景碰過的題材）：轉成素材時帶過去，內容篩選認它 */
  tags?: string[]
  /** 轉成了哪一段素材 */
  made?: string
  /** 視角（這一則是從哪個鏡頭看出去的；MEDIA 2.2）。舊存檔沒有的當「主角的 POV」（不帶人） */
  pov: Pov
  /** 沒有寫視角的舊寫法（舊存檔、media.add 不帶 pov）：鏡頭等級不當品質的上限，照舊 */
  legacy?: true
  /** 同一件事的鍵：同一件事有幾個鏡頭就各記一則，共用同一個鍵（多機位看它）。舊存檔沒有的由來源推 */
  event: string
  /** 取得的那一刻沒有同意的人（involves.people 的子集、不含主角，照 involves.people 的順序；M7-post-media，ADR 0026 6.2）。紀錄每一則都寫（可以是空的，驗收測試要求）；讀檔時沒有的當空的 */
  unconsented?: string[]
}

export interface Footage {
  id: string
  from_record?: string
  title: string
  text: string
  type: MediaType
  quality: number
  authentic: Authentic
  exclusive: boolean
  involves: Involves
  uses: number
  made_at: number
  origin: Origin
  celebrity: boolean
  self: boolean
  adult: boolean
  tags?: string[]
  /** 視角（從紀錄帶過來，之後不變）與同一件事的鍵；沒有的當「主角的 POV」、沒有鍵 */
  pov: Pov
  event?: string
  /** 取得的那一刻沒有同意的人（從紀錄抄來；沒有等於空的）與已經因為這件料扣過「擅自發布」的人 */
  unconsented?: string[]
  charged?: string[]
}

/** 片進輿論戰牌庫時的樣子（DATA 第 11 節）：line 說法（數字是可信）、fuel 料（數字是看點）、decoy 轉移焦點的燃料（沒有數字，value 是 0）。 */
export interface CardInfo {
  kind: 'fuel' | 'line' | 'decoy'
  value: number
}

/** 一支片（MEDIA 第 3 節；DATA 第 11 節）。三個數字與 card 在剪的時候算好存在這裡；片的次數自己算，用片不動來源。 */
export interface Clip {
  id: string
  /** 來源素材的 id（一到三段） */
  from: string[]
  angle: string
  title: string
  intro: string
  /** 標題或簡介是玩家寫的（給之後的 AI 看：玩家寫過的不被蓋掉） */
  titled?: true
  /** 各自是不是玩家寫的（retitle 單改一項時用來重算 titled） */
  own_title?: true
  own_intro?: true
  quality: number
  types: MediaType[]
  involves: Involves
  celebrity: boolean
  self: boolean
  adult: boolean
  /** 假料：有一段來源是偽造的，或角度是抹黑 */
  forged: boolean
  exclusive: boolean
  draw: number
  trust: number
  risk: number
  uses: number
  recut?: true
  card: CardInfo | null
  made_at: number
  /** 剪的時候 cut_pick 讓哪一項 +1 */
  pick?: 'draw' | 'trust'
  /** 抹黑把責任導向的勢力 */
  blame?: string
  tags?: string[]
  /** 來源素材的視角（不重複）與視角給看點、可信的修正（剪的時候算好，重剪沿用）；舊存檔沒有的當沒有修正 */
  povs?: Pov[]
  pov_parts?: { draw: Array<{ label: string; value: number }>; trust: Array<{ label: string; value: number }> }
  /** 來源素材 unconsented 的聯集（只留片涉及的人）與已經扣過「擅自發布」的人（M7-post-media） */
  unconsented?: string[]
  charged?: string[]
}

/** 委託階段的暫存：這個階段裡的戰鬥與事件各自不出紀錄，累加在這裡，里程碑一到才出一則。 */
export interface StagePending {
  commission: string
  marks: Mark[]
  people: string[]
  factions: string[]
  /** 這個階段裡被擊落的無人機（鏡頭的鍵 drone:<角色>）：里程碑出紀錄時那一則標 cut_short */
  cut?: string[]
}

/**
 * 留在現場的鏡頭（ITEMS 第 6 節、MEDIA 2.2 節；M5-media-cam、M6-fix-carry W91）：arm 拆下來夾在定點的攝影臂（固定機位）、pinhole 自己藏的針孔（監視器）。
 * 夾上或藏下的那一刻，那一件物品離開背包（攝影臂記在 item，收回時還給背包；針孔沒有 item，拆掉就沒了）；要回到同一個地點才收得回來。
 * 戴在身上的攝影臂不在這裡：它是飾品通用格裡的東西，由衍生數值 arm_rec 帶出來（lens.ts）。
 */
export const CAM_KINDS = ['clamp', 'pinhole'] as const
export type CamKind = (typeof CAM_KINDS)[number]
export const CAM_NAME: Record<CamKind, string> = { clamp: '攝影臂（夾在定點）', pinhole: '針孔攝影機' }
export const isCamKind = (v: unknown): v is CamKind => (CAM_KINDS as readonly unknown[]).includes(v)
/** 留在現場的東西的種類（存檔裡寫 arm、pinhole；鏡頭來源與畫面的清單仍叫 clamp、pinhole） */
export const PLACED_KINDS = ['arm', 'pinhole'] as const
export type PlacedKind = (typeof PLACED_KINDS)[number]
export const isPlacedKind = (v: unknown): v is PlacedKind => (PLACED_KINDS as readonly unknown[]).includes(v)
export const camKindOf = (kind: PlacedKind): CamKind => (kind === 'arm' ? 'clamp' : 'pinhole')
/** 架在哪裡（和 state.location 比：每一欄都一樣才算在這個地點） */
export interface CamPlace { district?: string; block?: string; facility?: string }
export interface Placed {
  id: string
  kind: PlacedKind
  /** 攝影臂的物品 id（收回時還給背包）；針孔沒有 */
  item?: string
  /** 等級：攝影臂是那一件的等級（錄的品質上限）；針孔記 1（品質上限看 media_rule.pov.cctv_grade） */
  grade: number
  /** 夾在、藏在哪裡 */
  at: CamPlace
  /** 什麼時候放的（遊戲分鐘） */
  since: number
}
/** 舊名：Cam 是 M6 之前夾在定點的那一筆（現在叫 Placed）。 */
export type Cam = Placed

export interface MediaState {
  rec: boolean
  seq: number
  records: Record<string, RecordEntry>
  footage: Record<string, Footage>
  /** 片（M5-media-cut） */
  clips: Record<string, Clip>
  stage: StagePending | null
  /** 留在現場的攝影臂與針孔（M5-media-pov、M5-media-cam；M6-fix-carry W91：夾上的那一件離開背包） */
  placed: Placed[]
}

export const blankMedia = (): MediaState => ({ rec: true, seq: 0, records: {}, footage: {}, clips: {}, stage: null, placed: [] })

const own = (o: Record<string, unknown>, k: string): boolean => Object.prototype.hasOwnProperty.call(o, k)

function involvesOf(v: unknown): Involves {
  const r = isRecord(v) ? v : {}
  return { factions: texts(r.factions), people: texts(r.people) }
}

/** 一件事的預設鍵：來源的種類加上它的 ref（同一件事的每一則紀錄共用）。 */
export const eventOfSource = (s: RecordSource): string => `${s.kind}:${s.ref ?? ''}`

function readRecord(id: string, v: unknown): RecordEntry | null {
  if (!isRecord(v) || !isSafeInt(v.at) || !isText(v.label) || !isRecord(v.source) || !isText(v.source.kind)) return null
  const grade = isSafeInt(v.grade) ? clamp(v.grade, 0, 5) : 0
  const by = isText(v.by) ? v.by : null
  const tags = texts(v.tags)
  return {
    id, at: v.at, label: v.label,
    source: { kind: v.source.kind, ...(isText(v.source.ref) ? { ref: v.source.ref } : {}), ...(isText(v.source.report) ? { report: v.source.report } : {}) },
    by, grade: by === null ? 0 : grade, type: isType(v.type) ? v.type : 'daily', involves: involvesOf(v.involves),
    marks: [...new Set((Array.isArray(v.marks) ? v.marks : []).filter(isMark))], exclusive: v.exclusive !== false,
    ...((MISSES as readonly unknown[]).includes(v.miss) ? { miss: v.miss as Miss } : {}),
    ...(v.retracted === true ? { retracted: true as const } : {}), ...(v.retreat === true ? { retreat: true as const } : {}),
    ...(isSafeInt(v.bonus) && v.bonus > 0 ? { bonus: clamp(v.bonus, 0, RECORD_BONUS_MAX) } : {}),
    ...(tags.length > 0 ? { tags } : {}), ...(isText(v.made) ? { made: v.made } : {}),
    pov: readPov(v.pov) ?? legacyPov(), ...(v.legacy === true || v.pov === undefined ? { legacy: true as const } : {}),
    event: isText(v.event) ? v.event : eventOfSource({ kind: v.source.kind, ...(isText(v.source.ref) ? { ref: v.source.ref } : {}) }),
    unconsented: texts(v.unconsented),
  }
}

/** 空的名單不寫這一欄（舊存檔沒有等於空的）。 */
function listField<K extends string>(key: K, v: unknown): { [P in K]?: string[] } {
  const l = texts(v)
  return (l.length > 0 ? { [key]: l } : {}) as { [P in K]?: string[] }
}

function readFootage(id: string, v: unknown): Footage | null {
  if (!isRecord(v) || !isText(v.title) || !isSafeInt(v.made_at)) return null
  const tags = texts(v.tags)
  return {
    id, ...(isText(v.from_record) ? { from_record: v.from_record } : {}), title: v.title, text: typeof v.text === 'string' ? v.text : '',
    type: isType(v.type) ? v.type : 'daily', quality: isSafeInt(v.quality) ? clamp(v.quality, 1, 5) : 1,
    authentic: (AUTHENTIC as readonly unknown[]).includes(v.authentic) ? (v.authentic as Authentic) : 'real', exclusive: v.exclusive !== false, involves: involvesOf(v.involves),
    uses: isSafeInt(v.uses) ? clamp(v.uses, 0, 20) : 0, made_at: v.made_at, origin: isOrigin(v.origin) ? v.origin : 'own',
    celebrity: v.celebrity === true, self: v.self === true, adult: v.adult === true, ...(tags.length > 0 ? { tags } : {}),
    pov: readPov(v.pov) ?? legacyPov(), ...(isText(v.event) ? { event: v.event } : {}),
    ...listField('unconsented', v.unconsented), ...listField('charged', v.charged),
  }
}

const isCard = (v: unknown): v is CardInfo => isRecord(v) && (v.kind === 'fuel' || v.kind === 'line' || v.kind === 'decoy') && isSafeInt(v.value)

function readClip(id: string, v: unknown): Clip | null {
  if (!isRecord(v) || !Array.isArray(v.from) || !isText(v.angle) || !isSafeInt(v.made_at)) return null
  const tags = texts(v.tags)
  const types = [...new Set((Array.isArray(v.types) ? v.types : []).filter(isType))]
  return {
    id, from: v.from.filter(isText), angle: v.angle, title: typeof v.title === 'string' ? v.title : '', intro: typeof v.intro === 'string' ? v.intro : '',
    ...(v.titled === true ? { titled: true as const } : {}), ...(v.own_title === true ? { own_title: true as const } : {}), ...(v.own_intro === true ? { own_intro: true as const } : {}),
    quality: isSafeInt(v.quality) ? clamp(v.quality, 1, 5) : 1, types: types.length > 0 ? types : ['daily'], involves: involvesOf(v.involves),
    celebrity: v.celebrity === true, self: v.self === true, adult: v.adult === true, forged: v.forged === true, exclusive: v.exclusive !== false,
    draw: isSafeInt(v.draw) ? Math.max(0, v.draw) : 0, trust: isSafeInt(v.trust) ? clamp(v.trust, 0, 10) : 0, risk: isSafeInt(v.risk) ? Math.max(0, v.risk) : 0,
    uses: isSafeInt(v.uses) ? clamp(v.uses, 0, 20) : 0, ...(v.recut === true ? { recut: true as const } : {}), card: isCard(v.card) ? { kind: v.card.kind, value: v.card.value } : null,
    made_at: v.made_at, ...(v.pick === 'draw' || v.pick === 'trust' ? { pick: v.pick } : {}), ...(isText(v.blame) ? { blame: v.blame } : {}), ...(tags.length > 0 ? { tags } : {}),
    ...(Array.isArray(v.povs) ? { povs: v.povs.flatMap((p): Pov[] => { const x = readPov(p); return x ? [x] : [] }) } : {}), ...(isRecord(v.pov_parts) ? { pov_parts: { draw: partList(v.pov_parts.draw), trust: partList(v.pov_parts.trust) } } : {}),
    ...listField('unconsented', v.unconsented), ...listField('charged', v.charged),
  }
}

const partList = (v: unknown): Array<{ label: string; value: number }> => (Array.isArray(v) ? v.flatMap((p) => (isRecord(p) && typeof p.label === 'string' && isSafeInt(p.value) ? [{ label: p.label, value: p.value }] : [])) : [])

function readStage(v: unknown): StagePending | null {
  if (!isRecord(v) || !isText(v.commission)) return null
  const cut = texts(v.cut)
  return { commission: v.commission, marks: [...new Set((Array.isArray(v.marks) ? v.marks : []).filter(isMark))], people: texts(v.people), factions: texts(v.factions), ...(cut.length > 0 ? { cut } : {}) }
}

const placeOf = (v: unknown): CamPlace => (isRecord(v) ? { ...(isText(v.district) ? { district: v.district } : {}), ...(isText(v.block) ? { block: v.block } : {}), ...(isText(v.facility) ? { facility: v.facility } : {}) } : {})

function readPlaced(v: unknown, legacy: unknown): Placed[] {
  const out: Placed[] = []
  const add = (p: Placed): void => { if (!out.some((x) => x.id === p.id)) out.push(p) }
  if (Array.isArray(v)) {
    for (const c of v) {
      if (!isRecord(c) || !isText(c.id) || !isPlacedKind(c.kind)) continue
      add({
        id: c.id, kind: c.kind, ...(c.kind === 'arm' && isText(c.item) ? { item: c.item } : {}), grade: isSafeInt(c.grade) ? clamp(c.grade, 1, 5) : 1,
        at: placeOf(c.at), since: isSafeInt(c.since) && c.since >= 0 ? c.since : 0,
      })
    }
    return out
  }
  // 舊存檔（M6 之前）：夾著的資料在 cams 裡（uid、item、kind clamp｜pinhole、place）。腳架讀成夾在定點的攝影臂；手持、運動沒有對應的東西，丟掉。
  // 這裡只改形狀；物品離開背包由 save.loaded 的掛鉤補（migrateCams）。
  if (Array.isArray(legacy)) {
    for (const c of legacy) {
      if (!isRecord(c)) continue
      const kind = c.kind === 'tripod' || c.kind === 'clamp' ? 'arm' : c.kind
      if (!isText(c.uid) || !isPlacedKind(kind) || !isText(c.item)) continue
      add({ id: c.uid, kind, ...(kind === 'arm' ? { item: c.item } : {}), grade: 1, at: placeOf(c.place), since: 0 })
    }
  }
  return out
}

/** 讀 state.ext.media：沒有、或形狀不對的部分當成空的（回傳的是新物件，改它不會動到狀態）。 */
export function readMedia(state: Pick<GameState, 'ext'>): MediaState {
  const raw = state.ext?.[EXT]
  const r = isRecord(raw) ? raw : {}
  const records: Record<string, RecordEntry> = {}
  if (isRecord(r.records)) for (const [id, v] of Object.entries(r.records)) if (own(r.records, id) && id !== '__proto__') { const e = readRecord(id, v); if (e) records[id] = e }
  const footage: Record<string, Footage> = {}
  if (isRecord(r.footage)) for (const [id, v] of Object.entries(r.footage)) if (own(r.footage, id) && id !== '__proto__') { const e = readFootage(id, v); if (e) footage[id] = e }
  const clips: Record<string, Clip> = {}
  if (isRecord(r.clips)) for (const [id, v] of Object.entries(r.clips)) if (own(r.clips, id) && id !== '__proto__') { const e = readClip(id, v); if (e) clips[id] = e }
  return {
    rec: r.rec !== false, seq: isSafeInt(r.seq) && r.seq > 0 ? r.seq : 0, records, footage, clips, stage: readStage(r.stage), placed: readPlaced(r.placed, r.cams),
  }
}

/** 唯讀的讀法（畫面、鏡頭、格子每走一步都問的用）：內容和 readMedia 一樣，同一塊只讀一次（dev/adr/0146）；要改用 readMedia 拿新的一份。 */
export const peekMedia = peekSealed(EXT, readMedia)

/** 寫回的值（ext 變更用）。 */
export const mediaValue = (m: MediaState): MediaState => JSON.parse(JSON.stringify(m)) as MediaState

// ---- 算式 ----

export const minutesNow = (state: Pick<GameState, 'time'>): number => toMinutes(state.time)
export const DAY = 1440

/** 隊伍裡每個人的衍生數值；有人沒有這個數值（被拿掉的功能）當 0。 */
function statOf(k: Kernel, state: GameState, actor: string, id: string): number {
  return k.stats.hasStat(id) && state.actors[actor] ? k.stats.stat(state, actor, id) : 0
}

/** 隊伍（含主角，沒有隊伍就是主角）。 */
export function partyOf(state: GameState): string[] {
  const ids = state.party.length > 0 ? state.party : state.pc ? [state.pc] : []
  return ids.filter((id) => !!state.actors[id])
}

/** 隊伍裡 rec_grade 最高的人（同分取隊伍排得前面的）；大於 0 才算。 */
export function recorderOf(k: Kernel, state: GameState): { id: string; grade: number } | null {
  let best: { id: string; grade: number } | null = null
  for (const id of partyOf(state)) {
    const g = statOf(k, state, id, REC_STAT)
    if (g > 0 && (!best || g > best.grade)) best = { id, grade: g }
  }
  return best
}

/** 隊伍裡某個衍生數值最高的那個值。 */
export function partyMax(k: Kernel, state: GameState, stat: string): number {
  return partyOf(state).reduce((m, id) => Math.max(m, statOf(k, state, id, stat)), 0)
}

/** 隊伍裡某個衍生數值最低的那個值（forge_risk 這種往負的方向才有用的）；沒有人比 0 低就是 0。 */
export function partyMin(k: Kernel, state: GameState, stat: string): number {
  return partyOf(state).reduce((m, id) => Math.min(m, statOf(k, state, id, stat)), 0)
}

/** 勢力的等級（資料的 grade：1～5 或 I～V；沒寫當 rules.grade_default，V8）。 */
export function factionGrade(k: Pick<Kernel, 'content'>, id: string, rules: MediaRules): number {
  const g = k.content.hasKind('faction') ? k.content.get<ContentEntry & Record<string, unknown>>('faction', id)?.grade : undefined
  if (isSafeInt(g) && g >= 1 && g <= 5) return g
  if (typeof g === 'string') { const i = ['I', 'II', 'III', 'IV', 'V'].indexOf(g); if (i >= 0) return i + 1 }
  return rules.grade_default
}

/** 主角各區豔名最高的那一區的級數（每 fame_step 點一級；沒有豔名量表是 0）。 */
export function fameLevel(k: Kernel, state: GameState, rules: MediaRules): number {
  if (!k.meters.has('fame')) return 0
  let top = 0
  if (k.content.hasKind('district')) for (const d of k.content.list('district')) top = Math.max(top, meterOf(k, state, 'fame', d.id))
  else top = meterOf(k, state, 'fame')
  return Math.floor(top / rules.fame_step)
}

/** 一張 [門檻, 加成] 的表：取門檻不超過 n 的最高那一格的加成。 */
function stepBonus(table: Array<[number, number]>, n: number): number {
  let out = 0
  let at = -Infinity
  for (const [t, v] of table) if (n >= t && t > at) { at = t; out = v }
  return out
}

const LENS_NAME: Record<Pov['kind'], string> = { self_pov: '錄影義體', follow: '錄影義體', worn: '攝影臂', fixed: '攝影臂', drone: '無人機感測器', cctv: '監視器', other_pov: '別人的義眼' }
const sum = (ps: Array<{ value: number }>): number => ps.reduce((n, p) => n + p.value, 0)

/** 素材品質的檢定標籤（CHARACTER 4.5 好眼光）。 */
export const FOOTAGE_TAG = 'footage'

/** 這個人用這一項挑素材與剪片時的檢定修正合計（標籤 footage；屬性照基本功的內容，沒有內容當智識）。 */
function footageBonus(k: Kernel, state: GameState, actor: string, skill: string): number {
  const attr = (k.content.get<ContentEntry & { attr?: AttrId }>('skill', skill)?.attr ?? 'intellect') as AttrId
  return k.stats.checkModifiers(state, actor, { attr, skill, tags: [FOOTAGE_TAG] }).reduce((n, p) => n + p.value, 0)
}

/** 品質裡和是哪一則紀錄無關、只看隊伍的那幾項：基本功的最高值、剪輯的功夫、上限的加成。 */
export interface TeamQuality { skill: number; edit: number; cap: number }

/** 隊伍的那幾項（同一份狀態每一則都一樣：一次問很多則的先算一份，傳給 qualityParts；P6）。 */
export function teamQuality(k: Kernel, state: GameState, rules: MediaRules = mediaRules(k)): TeamQuality {
  // 基本功：隊上每個人每一項的「等級 ＋ 檢定修正（標籤 footage）」取最高（好眼光這類「挑素材與剪片時」的特質吃得到；M7-perk-stats，AUDIT-skills S1）
  const skill = partyOf(state).reduce((m, id) => (state.actors[id] ? Math.max(m, ...rules.quality.skills.map((s) => (state.actors[id]!.skills[s] ?? 0) + footageBonus(k, state, id, s))) : m), 0)
  return { skill, edit: partyMax(k, state, QUALITY_STAT), cap: partyMax(k, state, CAP_STAT) }
}

/** 一則紀錄現在轉成素材的品質與每一項（V5；上限看那個鏡頭的等級，MEDIA 2.2 節）。team 是同一份狀態算好的隊伍那幾項，沒給就現算。 */
export function qualityParts(k: Kernel, state: GameState, rec: RecordEntry, rules: MediaRules = mediaRules(k), team: TeamQuality = teamQuality(k, state, rules)): { value: number; cap: number; parts: Array<{ label: string; value: number }> } {
  const q = rules.quality
  const parts: Array<{ label: string; value: number }> = [{ label: '基本', value: q.base }]
  const add = (label: string, value: number): void => { if (value !== 0) parts.push({ label, value }) }
  add(LENS_NAME[rec.pov.kind], stepBonus(q.rec_steps, rec.grade))
  if (rec.marks.some((m) => m === 'crit' || m === 'boss' || m === 'celebrity')) add('有亮點', q.highlight)
  add('基本功', stepBonus(q.skill_steps, team.skill))
  if (rec.marks.includes('hq')) add('高品質', q.hq)
  add('剪輯的功夫', team.edit)
  if (minutesNow(state) - rec.at > rules.old_days * DAY) add('紀錄放太久', q.old)
  if (rec.marks.includes('lost')) add('輸了或撤退的畫面', q.lost)
  if (rec.retreat) add('撤退收回的', q.retreat)
  if (rec.bonus) add('收音的功夫', clamp(rec.bonus, 0, RECORD_BONUS_MAX))
  // 品質最高等於鏡頭的等級（I 級最高 1、V 級最高 5）；聚光燈（footage_cap）讓沒有主播的隊伍最高 3 的那個上限再往上
  const base = clamp(q.cap_base + team.cap, 1, q.cap_max)
  const cap = rec.legacy === true ? base : Math.min(base, clamp(rec.grade, 1, 5))
  return { value: clamp(sum(parts), 1, cap), cap, parts }
}

/** 新鮮度：從轉成素材那天算起（3 天內新、7 天內尚可，之後舊貨）。 */
export function freshOf(made: number, now: number, rules: MediaRules): Fresh {
  const age = now - made
  return age <= rules.fresh_days.new * DAY ? 'new' : age <= rules.fresh_days.ok * DAY ? 'ok' : 'old'
}

// ---- 給別的功能的格式（掛點 media.materials、media.spend、media.record；格式照 dev/adr/0020 第十三節，多一欄 tags） ----

export interface Material {
  /** 'ft…' 素材、'cl…' 片 */
  ref: string
  kind: 'footage' | 'clip'
  title: string
  types: string[]
  quality: number
  /** 看點、可信、風險（親密類的看點已經加上豔名的級數） */
  draw: number
  trust: number
  risk: number
  angle?: string
  uses: number
  fresh: Fresh
  exclusive: boolean
  forged: boolean
  celebrity: boolean
  self: boolean
  adult: boolean
  involves: Involves
  /** 進輿論戰牌庫時的樣子（DATA 第 11 節） */
  card: { kind: 'fuel' | 'line' | 'decoy'; value: number } | null
  /** 內容標籤（片取來源的聯集）：內容篩選與館的授權讀它 */
  tags: string[]
  /** 片的簡介（M5-media-cut） */
  intro?: string
  /** 視角（素材是它自己的；片是來源的視角，不重複）與給玩家看、也給 AI 寫素材描述用的一句話 */
  povs: Pov[]
  pov_text: string
  /** 取得時沒有同意的人（一定有，可能是空的；M7-post-media）與片抹黑的對象（素材沒有） */
  unconsented: string[]
  blame?: string
}

/** 一段素材算成「沒有角度的單段片」（MEDIA 第 2 節）。 */
export function materialOfFootage(k: Kernel, state: GameState, f: Footage, rules: MediaRules = mediaRules(k)): Material {
  const forged = f.authentic === 'forged'
  const pp = povParts(rules, [{ type: f.type, pov: f.pov, ...(f.event ? { event: f.event } : {}) }])
  const draw = Math.max(0, f.quality + (f.celebrity ? rules.draw.celebrity : 0) + (f.type === 'intimate' ? fameLevel(k, state, rules) : 0) + sum(pp.draw))
  return {
    ref: f.id, kind: 'footage', title: f.title, types: [f.type], quality: f.quality, draw,
    trust: clamp(f.quality * rules.trust.mult - (forged ? rules.trust.forged : 0) + sum(pp.trust), 0, rules.trust.max), risk: rules.risk.base + (forged ? rules.risk.forged : 0),
    uses: f.uses, fresh: freshOf(f.made_at, minutesNow(state), rules), exclusive: f.exclusive, forged, celebrity: f.celebrity, self: f.self, adult: f.adult,
    involves: { factions: realFactions(k, f.involves.factions), people: [...f.involves.people] }, card: { kind: 'fuel', value: draw }, tags: [...(f.tags ?? [])],
    povs: [{ ...f.pov }], pov_text: povText(state, f.pov), unconsented: [...(f.unconsented ?? [])],
  }
}

/** 一支片現在的樣子（數字用剪的時候存下的；新鮮度從剪的那天算起）。 */
export function materialOfClip(k: Kernel, state: GameState, c: Clip, rules: MediaRules = mediaRules(k)): Material {
  return {
    ref: c.id, kind: 'clip', title: c.title, types: [...c.types], quality: c.quality, draw: c.draw, trust: c.trust, risk: c.risk, angle: c.angle,
    uses: c.uses, fresh: freshOf(c.made_at, minutesNow(state), rules), exclusive: c.exclusive, forged: c.forged, celebrity: c.celebrity, self: c.self, adult: c.adult,
    involves: { factions: realFactions(k, c.involves.factions), people: [...c.involves.people] }, card: c.card ? { ...c.card } : null, tags: [...(c.tags ?? [])], intro: c.intro,
    povs: (c.povs ?? []).map((p) => ({ ...p })), pov_text: [...new Set((c.povs ?? []).map((p) => povText(state, p)))].join('、'),
    unconsented: [...(c.unconsented ?? [])], ...(c.blame ? { blame: c.blame } : {}),
  }
}

export interface RecordHint {
  type?: string
  involves?: { factions?: string[]; people?: string[] }
  celebrity?: boolean
  hq?: boolean
  live?: boolean
  lost?: boolean
  adult?: boolean
  self?: boolean
  exclusive?: boolean
  /** 這個地方不准錄 */
  no_rec?: boolean
  /** 這一則的品質加成（整數，夾 0～RECORD_BONUS_MAX）：直播收播把隊上最高的 live_record_quality 放進來（髮飾麥克風）；轉成素材時加在品質上，仍被鏡頭等級的上限夾住（0km-W19） */
  quality?: number
  tags?: string[]
  /**
   * 事件或副本給的視角（監視器、別人的 POV 的入口；MEDIA 2.2）：經 recordInit 的事件資料（record.pov）時，多出一個鏡頭（等級 grade、沒寫照規則表），不看錄影的開關與「不准錄」；
   * 直接請 media 記（掛點 media.record，直播用）時，這一則就是這個視角：by、grade 是那個鏡頭的人與等級
   */
  pov?: { kind: string; who?: string }
  by?: string
  grade?: number
  /** 大家知道在錄（aware）或偷拍、被派去拍（covert）；沒寫就照鏡頭（ADR 0026 6.3 節） */
  consent?: 'aware' | 'covert'
}

/** 一個鏡頭（掛點 media.cameras；格式給直播用）：id 是鏡頭的鍵、pov 是它的視角、by 是持有的人、grade 是等級；first_person 是主角自己的錄影義體（第一人稱直播）。 */
export interface LensInfo {
  id: string
  label: string
  pov: Pov
  pov_text: string
  by: string
  grade: number
  first_person: boolean
  /** 能不能開直播（監視器含針孔不能） */
  live: boolean
}

/** 擅自發布的判定（consent.ts；三份清單都照 unconsented 的順序；名字是 npc 內容的 name 或存檔角色的 name，都沒有照 id） */
export interface ConsentAnswer {
  /** 這一次扣擅自發布的人（roster：名冊上的，忠誠也扣） */
  charged: Array<{ who: string; name: string; roster: boolean }>
  forgiven: Array<{ who: string; name: string; why: 'affinity' | 'willing' }>
  /** 這件料已經對他扣過 */
  done: Array<{ who: string; name: string }>
}

export type SpendAnswer = { changes: Change[]; material: Material; consent?: ConsentAnswer } | { block: string }

declare module '../../core' {
  interface HookMap {
    /** 問素材庫裡有哪些料（media 回答）：只列使用次數大於 0 的；kinds 沒給是素材與片都要。 */
    'media.materials': [{ state: GameState; kinds?: Array<'footage' | 'clip'> }, Material[] | void]
    /** 用掉一件（media 回答）：how 是 post、episode、deck、sing……；all 是扣光。回傳的變更由問的人併進自己的報告；不能用回 { block }（一句完整的原因）。 */
    'media.spend': [{ state: GameState; ref: string; how: string; all?: boolean; blur?: boolean }, SpendAnswer | void]
    /** 這裡有一件事留下紀錄（media 回答；直播的收播之類）：回傳要併進報告的變更。 */
    'media.record': [{ state: GameState; source: RecordSource; label: string; hint?: RecordHint }, Change[] | void]
    /** 現在有哪些鏡頭可以用（media 回答；直播開播時選用哪一個）：義體、無人機、攝影機，各一筆；沒有人回答就是沒有裝 media */
    'media.cameras': [{ state: GameState }, LensInfo[] | void]
  }
}
