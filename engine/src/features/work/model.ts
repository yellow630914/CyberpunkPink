// L6 功能 work 的資料與純函式：內容的型別與格式檢查、規則（內建的預設加資料蓋掉）、狀態的形狀（state.ext.work）、階段與查詢。
// 規格：DOWNTIME 第 4 節（4.1 的表只看欄位、4.1a 階段、4.2 結算）；EVENTS 3.1 節（work）、3.3 節打工那一列；AI_TASKS 3.13 節（只看程式的步驟）；
// LEWD_SYSTEM 第 9 節；UI 3.12 節；dev/adr/0016 第六節與 G15；dev/work/M2-work.md。
//
// 不碰登錄表（登記在 index.ts）。
//
// 內容種類：
//   job       { id, name, facility, district?, employer?: npc, employer_role?: { title, gen? }, check?: { attr, skill?, dc }, wage, pay: 'cred' | 'cash',
//               days?: { weekday?: [0～6], time?: [時段] }, perks?: 效果[], stages: [{ name, mult, perks?, need?, adult?, tags? }],
//               modes?, cut?, wage_formula? }（M4-venues）
//             modes  { [模式 id]: { name, wage, check?: 同 job.check | false, tags?, perks?, amnesia?, every?: [{ hours, effects }] } }：
//                    有 modes 的工作上班前要選一種（人偶館的戴晶片與清醒）；時薪、檢定、附帶的效果照那個模式的；tags 被篩選關掉的模式不列；
//                    amnesia 的那一班結算報告的 outcome 多 amnesia: true、結果只有兩句；every 是「這個模式每累計做滿幾小時」給一次的效果（P63；使用者 2026-11-25：升階與這類都看累計時數，不看班數）
//             cut    { house: 0～1, rent?: 每班的租金 }：店家抽幾成、晶片的租金；wage 寫的是客人付給店家的每小時；沒寫 cut 的工作 wage 是自己拿到的
//             wage_formula  { base, add: [{ stat?, meter?, div }] }：公式型的時薪（第七棚）；每一項查得到才加，查不到當 0；無條件捨去
//             facility 寫設施的種類（facility_type 的 id），或寫某一間：「街區 id/標記 id」（例：b_hive/F2；所以種類的 id 不能有斜線）；
//             check 沒寫就是不擲（當成功）；dc 是整數或階梯的名字（easy、normal……）；
//             stages 兩個或三個，第一個沒有 need，其餘都要有 need: { hours, affinity, extra?: 條件 }（hours 是這份工作累計做滿幾小時：第二階 30、第三階 72，DOWNTIME 4.1a；不看班數，免得用很短的班刷次數）；
//             adult 與 tags：這個階段用到的題材；tags 裡有被玩家關掉的，這一階不問、停在前一階
//             employer_role（M7-small-6；dev/adr/0062）：沒有固定雇主的工作寫「生成的雇主」——title 是稱呼（店長、領班），gen 是生成的條件（寫法同事件 cast 的 gen，不分版本；
//                    沒寫 kind 是 staff、沒寫 occupation 是 title、沒寫 district 是工作的 district）。和 employer 只能寫一個。第一次需要雇主時（上班、事件 { trigger: employer }）
//                    經掛點 npc.spawn 生一位，id 記在 state.ext.work.jobs[工作].employer，之後同一份工作都是他（employer.ts）
//   work_rule { id: 'default', hours, degree_mult, fumble_affinity, partner_affinity, affinity_scale, affinity_per_hour }：蓋掉下面 DEFAULT_WORK_RULES 的數字
//             affinity_per_hour { critical, success, fail }：每做 1 小時依這一班的成功程度加雇主的親密度，單位是 1/affinity_scale 點（預設 scale 3：大成功 3 = +1、成功 2 = +2/3、失敗 0）；
//             不滿一點的零頭記在工作狀態的 aff（DOWNTIME 4.2a；親密度量表是整數，沒有小數）
//
// 狀態 state.ext.work：{ jobs: { [工作 id]: { shifts, minutes, stage, asked, last, modes, employer } }, announce }（形狀見 WorkState；shifts 是班數，minutes 是累計分鐘，升階看它；modes 是每個模式累計的分鐘；
//   employer 是生成的雇主的 id，只有寫 employer_role 的工作、生過之後才有；aff 是還沒湊滿一點的親密度零頭，單位 1/affinity_scale 點，沒有零頭就沒有這一格）。

import type { Condition, ContentEntry, Degree, GameState, Kernel, SegmentId, Weekday } from '../../core'
import { ATTR_IDS, DC_TIERS, SEGMENT_IDS, isRecord, isSafeInt, segmentOf, segmentWeekdayOf, spawnGenProblems, tagsAllowed } from '../../core'

export const OWNER = 'work'
/** state.ext 的鍵 */
export const EXT = 'work'
export const JOB_KIND = 'job'
export const RULE_KIND = 'work_rule'
export const BLOCK_KIND = 'block'
export const FACILITY_TYPE_KIND = 'facility_type'
/** 打工的行動前綴（報告的 action 是 work.shift 與 work.promote） */
export const SHIFT_ACTION = 'work.shift'
export const PROMOTE_ACTION = 'work.promote'
/** 觸發點（EVENTS 3.1 節） */
export const WORK_POINT = 'work'
/** 成功程度，由好到壞 */
export const DEGREES: readonly Degree[] = ['critical', 'success', 'fail', 'fumble']
export const MAX_STAGES = 3
export const POOL_NAME = { cred: '帳戶', cash: '現金' } as const
export type Pool = keyof typeof POOL_NAME

export const SEGMENT_TEXT: Record<SegmentId, string> = { dawn: '清晨', morning: '上午', noon: '中午', afternoon: '下午', prime: '黃金時段', late: '深夜' }
export const WEEKDAY_TEXT = ['週一', '週二', '週三', '週四', '週五', '週六', '週日'] as const

export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

// ---- 內容的型別 ----

export interface StageNeed {
  /** 這份工作累計做滿幾小時（升階看累計時數，不看班數；DOWNTIME 4.1a：30、72） */
  hours: number
  /** 雇主的親密度到幾 */
  affinity: number
  /** 另外的條件（那一區的豔名、某個標籤、或一件事件做過） */
  extra?: Condition | Condition[]
}

export interface StageDef {
  name: string
  /** 時薪的倍率 */
  mult: number
  /** 這一階每班多的附帶效果 */
  perks?: Array<Record<string, unknown>>
  need?: StageNeed
  adult?: boolean
  tags?: string[]
}

export interface JobCheck {
  attr: (typeof ATTR_IDS)[number]
  skill?: string
  dc: number | keyof typeof DC_TIERS
}

/** 這個模式每累計做滿幾小時給一次的效果（人偶館戴晶片：每 18 小時馴化 +1、每 30 小時沉溺 +1，是資料）；一班跨過好幾個倍數就給好幾次。 */
export interface ModeEvery {
  hours: number
  effects: Array<Record<string, unknown>>
}

/** 一種做法（模式）：時薪、檢定與附帶的效果照它的。 */
export interface ModeDef {
  name: string
  wage: number
  /** 沒寫用工作的 check；false 是這一種不擲 */
  check?: JobCheck | false
  tags?: string[]
  perks?: Array<Record<string, unknown>>
  /** 這一班自己不記得過程（報告只給結果與一段模糊的殘留） */
  amnesia?: boolean
  every?: ModeEvery[]
}

/** 店家的分帳：house 是店家抽的成數（0～1）；rent 是每班的租金。 */
export interface JobCut {
  house: number
  rent?: number
}

/** 公式型的時薪：base 加上每一項的（衍生數值或量表）÷ div，無條件捨去。 */
export interface WageFormula {
  base: number
  add: Array<{ stat?: string; meter?: string; div: number }>
}

/**
 * 生成的雇主（M7-small-6；dev/adr/0062）：沒有固定雇主的工作寫這個。title 是稱呼（店長、領班、賣乾貨的攤主），
 * gen 是生成的條件（寫法同事件 cast 的 gen，不分版本；核心 spawnGenProblems 驗）。
 */
export interface EmployerRole {
  title: string
  gen?: Record<string, unknown>
}

/** employer_role 的稱呼最多幾個字。 */
export const EMPLOYER_TITLE_MAX = 30

export interface JobEntry extends ContentEntry {
  /** 制服（M6-dress；格式與規則見 uniform.ts） */
  uniform?: { mode: 'own' | 'issue'; require?: unknown; items?: Array<{ item: string; slot?: string }>; text?: string }
  name: string
  facility: string
  district?: string
  employer?: string
  /** 生成的雇主（和 employer 只能寫一個） */
  employer_role?: EmployerRole
  check?: JobCheck
  /** 時薪（有 modes 或 wage_formula 時可以不寫，當 0） */
  wage: number
  pay: Pool
  days?: { weekday?: Weekday[]; time?: SegmentId[] }
  perks?: Array<Record<string, unknown>>
  stages: StageDef[]
  modes?: Record<string, ModeDef>
  cut?: JobCut
  wage_formula?: WageFormula
  /** 這份工作算哪幾種場合（M7-perk-stats）：收入加成 income_pct.<種類> 讀它（歡場的工作寫 pleasure） */
  kinds?: string[]
}

// ---- 規則 ----

export interface WorkRules {
  /** 一班可以選幾小時（DOWNTIME 4.2：2、4、6、8；使用者 2026-11-25） */
  hours: number[]
  /** 成功程度的倍率（DOWNTIME 4.2） */
  degree_mult: Record<Degree, number>
  /** 大失敗時雇主親密度減多少（DOWNTIME 4.2：3） */
  fumble_affinity: number
  /** 帶夥伴一起打工：他對主角的親密度要到幾才算同意（DOWNTIME 4.1d：40；M6-partner-work） */
  partner_affinity: number
  /** 打工漲雇主親密度的分母：affinity_per_hour 的單位是 1/affinity_scale 點（DOWNTIME 4.2a；預設 3，讓「成功每小時 +2/3」整除） */
  affinity_scale: number
  /** 每做 1 小時，依這一班的成功程度加雇主多少親密度（單位 1/affinity_scale 點；大失敗另看 fumble_affinity） */
  affinity_per_hour: Record<AffinityDegree, number>
  /** 做到成人階段的一班，那一區的豔名加幾點（效果 fame_weekly，算進每區每週的上限；LEWD_SYSTEM 第 5 節） */
  fame_adult: number
}

/** 打工會漲親密度的成功程度（大失敗是扣，看 fumble_affinity）。 */
export const AFFINITY_DEGREES = ['critical', 'success', 'fail'] as const
export type AffinityDegree = (typeof AFFINITY_DEGREES)[number]

export const DEFAULT_WORK_RULES: WorkRules = {
  hours: [2, 4, 6, 8],
  degree_mult: { critical: 1.5, success: 1, fail: 0.5, fumble: 0 },
  fumble_affinity: 3,
  partner_affinity: 40,
  affinity_scale: 3,
  affinity_per_hour: { critical: 3, success: 2, fail: 0 },
  fame_adult: 1,
}

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (e.hours !== undefined) {
    const h = e.hours
    if (!(Array.isArray(h) && h.length > 0 && h.every((x) => isSafeInt(x) && x >= 1 && x <= 24) && new Set(h).size === h.length)) p.push('hours 要是 1～24 的整數陣列（不重複，至少一個）')
  }
  if (e.degree_mult !== undefined) {
    if (!isRecord(e.degree_mult)) p.push('degree_mult 要是 { critical, success, fail, fumble }')
    else {
      for (const [key, v] of Object.entries(e.degree_mult)) {
        if (!(DEGREES as readonly string[]).includes(key)) p.push(`degree_mult.${key}：成功程度只有 ${DEGREES.join('、')}`)
        else if (!(isNum(v) && v >= 0 && v <= 10)) p.push(`degree_mult.${key} 要是 0～10 的數字`)
      }
    }
  }
  if (e.fumble_affinity !== undefined && !(isSafeInt(e.fumble_affinity) && e.fumble_affinity >= 0 && e.fumble_affinity <= 100)) p.push('fumble_affinity 要是 0～100 的整數')
  if (e.partner_affinity !== undefined && !(isSafeInt(e.partner_affinity) && e.partner_affinity >= -100 && e.partner_affinity <= 100)) p.push('partner_affinity 要是 −100～100 的整數（帶夥伴打工要的親密度）')
  if (e.affinity_scale !== undefined && !(isSafeInt(e.affinity_scale) && e.affinity_scale >= 1 && e.affinity_scale <= 60)) p.push('affinity_scale 要是 1～60 的整數（親密度零頭的分母）')
  if (e.fame_adult !== undefined && !(isSafeInt(e.fame_adult) && e.fame_adult >= 0 && e.fame_adult <= 100)) p.push('fame_adult 要是 0～100 的整數')
  if (e.affinity_per_hour !== undefined) {
    if (!isRecord(e.affinity_per_hour)) p.push('affinity_per_hour 要是 { critical, success, fail }')
    else {
      for (const [key, v] of Object.entries(e.affinity_per_hour)) {
        if (!(AFFINITY_DEGREES as readonly string[]).includes(key)) p.push(`affinity_per_hour.${key}：只有 ${AFFINITY_DEGREES.join('、')}（大失敗看 fumble_affinity）`)
        else if (!(isSafeInt(v) && v >= 0 && v <= 600)) p.push(`affinity_per_hour.${key} 要是 0～600 的整數（單位 1/affinity_scale 點）`)
      }
    }
  }
  return p
}

/** 現在生效的規則：資料 work_rule/default 蓋掉內建的預設（格式不對的欄位忽略）。 */
export function workRules(k: Pick<Kernel, 'content'>): WorkRules {
  const e = k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default')
  const out: WorkRules = { hours: [...DEFAULT_WORK_RULES.hours], degree_mult: { ...DEFAULT_WORK_RULES.degree_mult }, fumble_affinity: DEFAULT_WORK_RULES.fumble_affinity, partner_affinity: DEFAULT_WORK_RULES.partner_affinity, affinity_scale: DEFAULT_WORK_RULES.affinity_scale, affinity_per_hour: { ...DEFAULT_WORK_RULES.affinity_per_hour }, fame_adult: DEFAULT_WORK_RULES.fame_adult }
  if (!e) return out
  const bad = new Set(ruleProblems(e).map((m) => m.split(/[ .：]/)[0]))
  if (e.hours !== undefined && !bad.has('hours')) out.hours = [...(e.hours as number[])].sort((a, b) => a - b)
  if (e.fumble_affinity !== undefined && !bad.has('fumble_affinity')) out.fumble_affinity = e.fumble_affinity as number
  if (e.partner_affinity !== undefined && !bad.has('partner_affinity')) out.partner_affinity = e.partner_affinity as number
  if (e.affinity_scale !== undefined && !bad.has('affinity_scale')) out.affinity_scale = e.affinity_scale as number
  if (e.fame_adult !== undefined && !bad.has('fame_adult')) out.fame_adult = e.fame_adult as number
  if (isRecord(e.affinity_per_hour)) {
    for (const d of AFFINITY_DEGREES) {
      const v = (e.affinity_per_hour as Record<string, unknown>)[d]
      if (isSafeInt(v) && v >= 0 && v <= 600) out.affinity_per_hour[d] = v
    }
  }
  if (isRecord(e.degree_mult)) {
    for (const d of DEGREES) {
      const v = (e.degree_mult as Record<string, unknown>)[d]
      if (isNum(v) && v >= 0 && v <= 10) out.degree_mult[d] = v
    }
  }
  return out
}

// ---- 內容的格式檢查（單筆；效果與條件的種類要有人註冊，等 ready 才查） ----

const isEffectList = (v: unknown): v is Array<Record<string, unknown>> => Array.isArray(v) && v.every((x) => isRecord(x) && isText(x.kind))

function checkProblems(c: unknown): string[] {
  const p: string[] = []
  if (!isRecord(c)) return ['check 要是 { attr, skill?, dc }（不擲就不要寫）']
  if (!(ATTR_IDS as readonly unknown[]).includes(c.attr)) p.push(`check.attr 要是 ${ATTR_IDS.join('、')} 其中一個`)
  if (c.skill !== undefined && !isText(c.skill)) p.push('check.skill 要是基本功的 id')
  const dcOk = (isSafeInt(c.dc) && c.dc >= 1 && c.dc <= 40) || (typeof c.dc === 'string' && Object.prototype.hasOwnProperty.call(DC_TIERS, c.dc))
  if (!dcOk) p.push(`check.dc 要是 1～40 的整數或階梯的名字（${Object.keys(DC_TIERS).join('、')}）`)
  return p
}

/** 格式檢查（job 內容載入時）。內容的 id 查不查得到由 ready 看。 */
export function uniformProblems(raw: unknown): string[] {
  if (raw === undefined) return []
  if (!isRecord(raw)) return ['uniform 要是 { mode, require?, items?, text? }']
  const p: string[] = []
  for (const key of Object.keys(raw)) if (!['mode', 'require', 'items', 'text'].includes(key)) p.push(`uniform 沒有 ${key} 這個欄位（可以寫：mode、require、items、text）`)
  if (raw.mode !== 'own' && raw.mode !== 'issue') p.push("uniform.mode 要是 'own'（自己準備）或 'issue'（店裡發）")
  if (raw.text !== undefined && !isText(raw.text)) p.push('uniform.text 要是一句話')
  if (raw.mode === 'own') {
    if (raw.require === undefined) p.push('uniform.mode 是 own 時要寫 require（一個 wearing 條件）')
    if (raw.items !== undefined) p.push('uniform.items 只有 issue 才寫（own 是自己準備）')
  }
  if (raw.mode === 'issue') {
    if (!Array.isArray(raw.items) || raw.items.length === 0 || !raw.items.every((x) => isRecord(x) && isText(x.item) && (x.slot === undefined || isText(x.slot)))) p.push('uniform.mode 是 issue 時要寫 items（{ item, slot? } 的陣列，至少一件）')
  }
  if (raw.require !== undefined && !(isRecord(raw.require) || (Array.isArray(raw.require) && raw.require.length > 0 && raw.require.every(isRecord)))) p.push('uniform.require 要是 wearing 的子句（或子句的陣列）')
  return p
}

/** employer_role 的格式（沒寫是空的）：{ title, gen? }，不收別的鍵。 */
export function employerRoleProblems(raw: unknown): string[] {
  if (raw === undefined) return []
  if (!isRecord(raw)) return ['employer_role 要是 { title, gen? }（生成的雇主：title 是稱呼，例：店長）']
  const p: string[] = []
  for (const key of Object.keys(raw)) if (key !== 'title' && key !== 'gen') p.push(`employer_role 沒有 ${key} 這個欄位（可以寫：title、gen）`)
  if (!isText(raw.title)) p.push('employer_role.title 要是稱呼（例：店長、領班）')
  else if ([...raw.title].length > EMPLOYER_TITLE_MAX) p.push(`employer_role.title 最多 ${EMPLOYER_TITLE_MAX} 個字`)
  if (raw.gen !== undefined) p.push(...spawnGenProblems(raw.gen, 'employer_role.gen'))
  return p
}

export function jobProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (!isText(e.facility)) p.push('要有 facility（設施的種類，或「街區 id/標記 id」）')
  if (e.district !== undefined && !isText(e.district)) p.push('district 要是區的 id')
  if (e.employer !== undefined && !isText(e.employer)) p.push('employer 要是 NPC 的 id')
  p.push(...employerRoleProblems(e.employer_role))
  if (e.employer !== undefined && e.employer_role !== undefined) p.push('employer 與 employer_role 只能寫一個（固定的雇主寫 employer；沒有固定雇主、由引擎生一位的寫 employer_role）')
  if (e.kinds !== undefined && !(Array.isArray(e.kinds) && e.kinds.every(isText))) p.push('kinds 要是場合的陣列（例：["pleasure"]；收入加成 income_pct.<種類> 讀它）')
  if (e.check !== undefined) p.push(...checkProblems(e.check))
  p.push(...uniformProblems(e.uniform))
  if (e.wage === undefined && (isRecord(e.modes) || isRecord(e.wage_formula))) {
    // 有 modes 或 wage_formula 的工作時薪不在這裡
  } else if (!(isSafeInt(e.wage) && e.wage >= 0)) p.push('wage（時薪）要是 0 以上的整數')
  if (e.cut !== undefined) {
    const c = e.cut
    if (!isRecord(c)) p.push('cut 要是 { house, rent? }')
    else {
      if (!(isNum(c.house) && c.house >= 0 && c.house <= 1)) p.push('cut.house 要是 0～1 的數字（店家抽幾成）')
      if (c.rent !== undefined && !(isSafeInt(c.rent) && c.rent >= 0)) p.push('cut.rent 要是 0 以上的整數（每班的租金）')
    }
  }
  if (e.wage_formula !== undefined) {
    const f = e.wage_formula
    if (!isRecord(f)) p.push('wage_formula 要是 { base, add }')
    else {
      if (!isNum(f.base)) p.push('wage_formula.base 要是數字')
      if (!Array.isArray(f.add)) p.push('wage_formula.add 要是陣列')
      else {
        f.add.forEach((a, i) => {
          const at = `wage_formula.add[${i}]`
          if (!isRecord(a)) return void p.push(`${at}：要是 { stat? 或 meter?, div }`)
          if ((a.stat === undefined) === (a.meter === undefined)) p.push(`${at}：stat（衍生數值）與 meter（量表）要寫其中一個`)
          if (a.stat !== undefined && !isText(a.stat)) p.push(`${at}.stat 要是衍生數值的 id`)
          if (a.meter !== undefined && !isText(a.meter)) p.push(`${at}.meter 要是量表的種類`)
          if (!(isNum(a.div) && a.div > 0)) p.push(`${at}.div 要是大於 0 的數字`)
        })
      }
    }
  }
  if (e.modes !== undefined) {
    const m = e.modes
    if (!isRecord(m) || Object.keys(m).length === 0) p.push('modes 要是 { 模式 id: { name, wage, ... } }（至少一種）')
    else {
      for (const [id, d] of Object.entries(m)) {
        const at = `modes.${id}`
        if (!isRecord(d)) { p.push(`${at}：要是一個物件`); continue }
        if (!isText(d.name)) p.push(`${at}：要有 name`)
        if (!(isSafeInt(d.wage) && d.wage >= 0)) p.push(`${at}.wage 要是 0 以上的整數`)
        if (d.check !== undefined && d.check !== false) p.push(...checkProblems(d.check).map((x) => `${at}.${x}`))
        if (d.tags !== undefined && !(Array.isArray(d.tags) && d.tags.every(isText))) p.push(`${at}.tags 要是標籤的陣列`)
        if (d.perks !== undefined && !isEffectList(d.perks)) p.push(`${at}.perks 要是效果（物件，要有 kind）的陣列`)
        if (d.amnesia !== undefined && typeof d.amnesia !== 'boolean') p.push(`${at}.amnesia 要是 true 或 false`)
        if (d.every !== undefined) {
          if (!Array.isArray(d.every)) p.push(`${at}.every 要是 [{ hours, effects }]`)
          else {
            d.every.forEach((x, i) => {
              if (!isRecord(x)) return void p.push(`${at}.every[${i}]：要是 { hours, effects }`)
              if (x.shifts !== undefined) p.push(`${at}.every[${i}].shifts：改成 hours（累計小時；不看班數）`)
              else if (!(isSafeInt(x.hours) && x.hours >= 1)) p.push(`${at}.every[${i}].hours 要是 1 以上的整數（累計小時）`)
              if (!isEffectList(x.effects)) p.push(`${at}.every[${i}].effects 要是效果（物件，要有 kind）的陣列`)
            })
          }
        }
      }
    }
  }
  if (e.pay !== 'cred' && e.pay !== 'cash') p.push("pay 要是 'cred' 或 'cash'")
  if (e.days !== undefined) {
    const d = e.days
    if (!isRecord(d)) p.push('days 要是 { weekday?, time? }')
    else {
      if (d.weekday !== undefined && !(Array.isArray(d.weekday) && d.weekday.length > 0 && d.weekday.every((x) => isSafeInt(x) && x >= 0 && x <= 6))) p.push('days.weekday 要是 0～6 的陣列（0 是週一）')
      if (d.time !== undefined && !(Array.isArray(d.time) && d.time.length > 0 && d.time.every((x) => (SEGMENT_IDS as readonly unknown[]).includes(x)))) p.push(`days.time 要是時段 id 的陣列（${SEGMENT_IDS.join('、')}）`)
    }
  }
  if (e.perks !== undefined && !isEffectList(e.perks)) p.push('perks 要是效果（物件，要有 kind）的陣列')
  if (!Array.isArray(e.stages) || e.stages.length < 2 || e.stages.length > MAX_STAGES) {
    p.push(`stages 要有 2 或 ${MAX_STAGES} 個階段`)
    return p
  }
  e.stages.forEach((s, i) => {
    const at = `stages[${i}]`
    if (!isRecord(s)) return void p.push(`${at}：要是一個物件`)
    if (!isText(s.name)) p.push(`${at}：要有 name`)
    if (!(isNum(s.mult) && s.mult > 0 && s.mult <= 20)) p.push(`${at}.mult 要是大於 0 的數字（時薪的倍率）`)
    if (s.perks !== undefined && !isEffectList(s.perks)) p.push(`${at}.perks 要是效果（物件，要有 kind）的陣列`)
    if (s.adult !== undefined && typeof s.adult !== 'boolean') p.push(`${at}.adult 要是 true 或 false`)
    if (s.tags !== undefined && !(Array.isArray(s.tags) && s.tags.every(isText))) p.push(`${at}.tags 要是標籤的陣列`)
    if (i === 0) {
      if (s.need !== undefined) p.push(`${at}：第一個階段一開始就是，不能有 need`)
    } else if (!isRecord(s.need)) p.push(`${at}：要有 need: { hours, affinity }（怎麼升上來）`)
    else {
      if (s.need.shifts !== undefined) p.push(`${at}.need.shifts：改成 hours（累計小時，升階不看班數）`)
      else if (!(isSafeInt(s.need.hours) && s.need.hours >= 1)) p.push(`${at}.need.hours 要是 1 以上的整數（累計做滿幾小時）`)
      if (!(isSafeInt(s.need.affinity) && s.need.affinity >= -100 && s.need.affinity <= 100)) p.push(`${at}.need.affinity 要是 −100～100 的整數`)
      if (s.need.extra !== undefined && !(isRecord(s.need.extra) || (Array.isArray(s.need.extra) && s.need.extra.every(isRecord)))) p.push(`${at}.need.extra 要是條件（或條件的陣列）`)
    }
  })
  return p
}

// ---- 狀態 ----

export interface LastShift {
  hours: number
  /** 沒有檢定的工作是 null（當成功） */
  degree: Degree | null
  /** 實際領到的錢 */
  amount: number
  pay: Pool
  /** 做的時候是第幾階段（從 1 起算） */
  stage: number
  /** 做完的時間（總分鐘） */
  at: number
  /** 選的做法（有 modes 的工作） */
  mode?: string
}

export interface JobState {
  /** 這份工作做滿了幾班 */
  shifts: number
  /** 這份工作累計做了多少分鐘（升階看它） */
  minutes: number
  /** 升到第幾階段（從 0 起算） */
  stage: number
  /** 這一階升階的事件問過了沒有（升了之後重新算） */
  asked: boolean
  last: LastShift | null
  /** 每個模式累計做了多少分鐘（有 modes 的工作才有這一格；沒做過就沒有） */
  modes?: Record<string, number>
  /** 生成的雇主的 id（寫 employer_role 的工作、生過之後才有；M7-small-6） */
  employer?: string
  /** 還沒湊滿一點的雇主親密度零頭，單位 1/affinity_scale 點（打工每小時加的不是整數；DOWNTIME 4.2a）；沒有零頭就沒有這一格 */
  aff?: number
}

export interface WorkState {
  jobs: Record<string, JobState>
  /** 剛升階、還沒寫 work.promote 的那一份報告（報告掛鉤寫完就清掉） */
  announce: { job: string; from: number; to: number } | null
}

export const blankJob = (): JobState => ({ shifts: 0, minutes: 0, stage: 0, asked: false, last: null })
export const blankWork = (): WorkState => ({ jobs: {}, announce: null })

function readLast(raw: unknown): LastShift | null {
  if (!isRecord(raw)) return null
  const degree = raw.degree === null ? null : (DEGREES as readonly unknown[]).includes(raw.degree) ? (raw.degree as Degree) : undefined
  if (degree === undefined || !isSafeInt(raw.hours) || !isSafeInt(raw.amount) || !isSafeInt(raw.stage) || !isSafeInt(raw.at)) return null
  if (raw.pay !== 'cred' && raw.pay !== 'cash') return null
  return { hours: raw.hours, degree, amount: raw.amount, pay: raw.pay, stage: raw.stage, at: raw.at, ...(isText(raw.mode) ? { mode: raw.mode } : {}) }
}

/** 讀 state.ext.work：沒有、或形狀不對的部分當成空的（回傳的是複製品，改它不會動到狀態）。 */
export function readWork(state: Pick<GameState, 'ext'>): WorkState {
  const raw = state.ext[EXT]
  const r = isRecord(raw) ? raw : {}
  const jobs: Record<string, JobState> = {}
  if (isRecord(r.jobs)) {
    for (const [id, j] of Object.entries(r.jobs)) {
      if (!isRecord(j)) continue
      jobs[id] = {
        shifts: isSafeInt(j.shifts) && j.shifts > 0 ? j.shifts : 0,
        minutes: isSafeInt(j.minutes) && j.minutes > 0 ? j.minutes : 0,
        stage: isSafeInt(j.stage) && j.stage > 0 ? j.stage : 0,
        asked: j.asked === true,
        last: readLast(j.last),
      }
      const modes = isRecord(j.modes) ? (Object.fromEntries(Object.entries(j.modes).filter(([, n]) => isSafeInt(n) && n > 0)) as Record<string, number>) : {}
      if (Object.keys(modes).length > 0) jobs[id]!.modes = modes
      // 生成的雇主（M7-small-6）：舊存檔沒有這一格，下次需要時再生
      if (isText(j.employer)) jobs[id]!.employer = j.employer
      if (isSafeInt(j.aff) && j.aff > 0) jobs[id]!.aff = j.aff
    }
  }
  const a = r.announce
  const announce = isRecord(a) && isText(a.job) && isSafeInt(a.from) && isSafeInt(a.to) ? { job: a.job, from: a.from, to: a.to } : null
  return { jobs, announce }
}

export const jobStateOf = (state: Pick<GameState, 'ext'>, id: string): JobState => readWork(state).jobs[id] ?? blankJob()

// ---- 查詢 ----

type Cx = Pick<Kernel, 'content'>

export const jobEntry = (k: Cx, id: string | undefined): JobEntry | undefined => (id ? k.content.get<JobEntry>(JOB_KIND, id) : undefined)

/**
 * 現在實際在第幾階段（從 0 起算）：記下來的階段，往上數到第一個用到被玩家關掉的題材（tags）的階段為止（那一階和後面的都不算）。
 * 第一個階段永遠算。
 */
export function effectiveStage(rules: Pick<GameState['rules'], 'contentOff'>, job: JobEntry, stored: number): number {
  let at = 0
  while (at < stored && at + 1 < job.stages.length && tagsAllowed(rules, job.stages[at + 1]!.tags)) at += 1
  return at
}

/** 那一階（從 0 起算）有沒有因為內容篩選被關掉（它或前面的階段用到被關掉的題材）。 */
export function stageHidden(rules: Pick<GameState['rules'], 'contentOff'>, job: JobEntry, index: number): boolean {
  for (let i = 1; i <= index; i++) if (!tagsAllowed(rules, job.stages[i]?.tags)) return true
  return false
}

const facilityTypeName = (k: Cx, type: string): string => k.content.get<ContentEntry & { name?: string }>(FACILITY_TYPE_KIND, type)?.name ?? type

/** 工作的 facility 寫成給玩家看的名字（種類的名字，或那一間設施的名字）。 */
export function facilityLabel(k: Cx, facility: string): string {
  const slash = facility.indexOf('/')
  if (slash < 0) return facilityTypeName(k, facility)
  const b = k.content.get<ContentEntry & { facilities?: Record<string, { name?: unknown }> }>(BLOCK_KIND, facility.slice(0, slash))
  const f = b && isRecord(b.facilities) ? b.facilities[facility.slice(slash + 1)] : undefined
  return f && isText(f.name) ? f.name : facility
}

/** 現在站的設施：街區、標記、種類（讀 world 的 block 內容；沒有世界或不在設施上是 null）。 */
export function facilityHere(k: Cx, state: Pick<GameState, 'location'>): { block: string; marker: string; type: string; name: string } | null {
  const { block, facility } = state.location
  if (!block || !facility) return null
  const b = k.content.get<ContentEntry & { facilities?: Record<string, { type?: unknown; name?: unknown }> }>(BLOCK_KIND, block)
  const f = b && isRecord(b.facilities) ? b.facilities[facility] : undefined
  if (!f || !isText(f.type)) return null
  return { block, marker: facility, type: f.type, name: isText(f.name) ? f.name : f.type }
}

/** 現在站的就是這份工作的設施嗎（種類對上，或「街區/標記」對上那一間）。 */
export function jobAtFacility(k: Cx, state: Pick<GameState, 'location'>, job: Pick<JobEntry, 'facility'>): boolean {
  const here = facilityHere(k, state)
  if (!here) return false
  return jobIsFacility(job, here.block, here.marker, here.type)
}

/** 在班上時，這一班之後還可能接著出現的報告（升階的事件、換回制服的標記）；事件（kind 'event'）的每一步也是。 */
const SHIFT_FOLLOW = ['work.shift_end', 'work.uniform_off', 'work.promote']

/**
 * 主角現在「在班上」的是哪份工作（條件 works_here 用；0r-3）：從最後一份報告往前找，中間只隔著這一班接著出現的東西（事件的每一步、升階、換回制服）才算；
 * 一碰到別的報告（走路、買東西、等待……）就是下班了。找到的是上班那一份（work.shift）時回它的工作 id（報告的觸發點 work 的 where.job）。
 * 所以上班當下、加班（接著再做一班）、被這一班開出來的事件留下的時候都算在班上；受雇但這一班已經過了、做了別的事就不算。
 */
export function onShiftJob(state: Pick<GameState, 'reports'>): string | null {
  for (let i = state.reports.length - 1; i >= 0; i--) {
    const r = state.reports[i]!
    if (r.retracted) continue
    if (r.action === SHIFT_ACTION) {
      const job = r.triggers?.find((t) => t.point === WORK_POINT)?.where?.job
      return typeof job === 'string' ? job : null
    }
    if (r.kind === 'event' || (r.action !== undefined && SHIFT_FOLLOW.includes(r.action))) continue
    return null
  }
  return null
}

/** 這份工作的設施就是這一間嗎（種類對上，或「街區/標記」對上）。 */
export function jobIsFacility(job: Pick<JobEntry, 'facility'>, block: string, marker: string, type: string): boolean {
  return job.facility.includes('/') ? job.facility === `${block}/${marker}` : job.facility === type
}

/** 這個位置能做的工作：設施對上，而且（工作寫了區的話）在那一區。 */
export function jobsAt(k: Cx, state: Pick<GameState, 'location'>): JobEntry[] {
  return k.content.list<JobEntry>(JOB_KIND).filter((j) => jobAtFacility(k, state, j) && (j.district === undefined || j.district === state.location.district))
}

/** 日子與時段對不對：回傳不對的原因（給玩家看的完整句子），對是 null。 */
export function daysBlock(k: Pick<Kernel, 'timeRules'>, state: Pick<GameState, 'time'>, job: JobEntry): string | null {
  const d = job.days
  if (!d) return null
  const weekdayOk = !d.weekday || d.weekday.includes(segmentWeekdayOf(state.time, k.timeRules))
  const timeOk = !d.time || d.time.includes(segmentOf(state.time, k.timeRules))
  if (weekdayOk && timeOk) return null
  const when = `${d.weekday ? d.weekday.map((w) => WEEKDAY_TEXT[w]).join('、') : ''}${d.time ? d.time.map((s) => SEGMENT_TEXT[s]).join('、') : ''}`
  return `${job.name}只在${when}才開，現在沒開。`
}

// ---- 模式（M4-venues） ----

/** 這份工作現在可以選的模式（tags 被玩家關掉的不列），照資料的順序；沒有 modes 的工作是空的。 */
export function openModes(rules: Pick<GameState['rules'], 'contentOff'>, job: Pick<JobEntry, 'modes'>): Array<[string, ModeDef]> {
  return Object.entries(isRecord(job.modes) ? job.modes : {}).filter(([, m]) => tagsAllowed(rules, m.tags))
}

/** 這份工作有沒有分模式（資料上有 modes，不管現在開著幾種）。 */
export const hasModes = (job: Pick<JobEntry, 'modes'>): boolean => isRecord(job.modes) && Object.keys(job.modes).length > 0
