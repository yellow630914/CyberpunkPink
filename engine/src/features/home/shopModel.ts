// L6 功能 home：店面的資料（M5-shop；DOWNTIME 7.11、4.1b 節；dev/adr/0020 第十節、V51、V61）。
// 內容種類 shop_kind（五筆內建，overridable：資料裡同 id 的整筆取代、新的 id 加進去）、home_rule 的 shop 區（營運費、DC、四級倍率、每班加成……）。
// 純資料與格式檢查；店面的狀態（Base.store）形狀在 model.ts。

import type { AttrId, Condition, ContentEntry, Degree, Effect, Kernel } from '../../core'
import { ATTR_IDS, isRecord, isSafeInt } from '../../core'
import { isText } from './model'

type Cx = Pick<Kernel, 'content'>

export const SHOP_KIND = 'shop_kind'
export const OPEN_ACTION = 'shop.open'
export const MANAGER_ACTION = 'shop.manager'
export const SHIFT_ACTION = 'shop.shift'
export const CLOSE_ACTION = 'shop.close'
export const TROUBLE_ACTION = 'shop.trouble'
/** 帳單那一份裡的記號變更（沒有別的作用；report.after 看到它就接一份 shop.trouble） */
export const TROUBLE_OP = 'shop.mark'
/** 店面大失敗那一週帶的觸發點（EVENTS 3.1 要補的；沒有對應的範圍） */
export const TROUBLE_POINT = 'shop_trouble'
/** 打工的觸發點（features/work 的 WORK_POINT；這裡只認名字，不 import） */
export const WORK_POINT = 'work'
/** 旗標：接受伊甸園加盟（人偶館：敵對值不漲、抽三成） */
export const FLAG_FRANCHISE = 'eden_franchise'
/** 旗標：同人工坊在營業（每週六同人夜市有攤位；只給旗標） */
export const FLAG_STALL = 'doujin_stall'
/** 旗標：診所有執照（沒有就是黑診所） */
export const FLAG_LICENSE = 'clinic_license'
/** 帳單項目：營收（收入）與營運費（order 9）的 id 前綴 */
export const LINE_PREFIX = 'shop:'
export const UPKEEP_ORDER = 9

export const DEGREES: readonly Degree[] = ['critical', 'success', 'fail', 'fumble']
export const DEGREE_TEXT: Record<Degree, string> = { critical: '大成功', success: '成功', fail: '失敗', fumble: '大失敗' }

// ---- 規則（home_rule.shop） ----

export interface ShopRules {
  /** 營運費 = 基礎營收 × 這個數 */
  upkeep: number
  /** 經營的 DC */
  dc: number
  /** 四級經營結果的倍率 */
  mult: Record<Degree, number>
  /** 一班幾小時（營收「每滿一班 +10%」與「待滿一班由主角擲」都照累計每滿這麼多小時算） */
  shift_hours: number
  /** 主角每滿一班營收加幾成 */
  shift_bonus: number
  /** 營收最多加幾成 */
  shift_bonus_max: number
  /** 在自己的店工作一次可以選幾小時 */
  hours: number[]
  /** 店面讓住戶上限加幾 */
  resident_extra: number
  /** 各階段的倍率（乘在每班獎勵的機率上；暫定） */
  stage_mult: number[]
  /** 在自己的店工作的檢定結果乘在獎勵機率上的倍率（暫定；借 DOWNTIME 4.2 的成功程度） */
  degree_reward: Record<Degree, number>
  /** 雇來的店長（沒有人可以擲）的檢定加值 */
  hired_bonus: number
  /** 加盟抽幾成營收 */
  franchise_cut: number
  /** 黑診所：市警的敵對值在算上門機率時視同加幾 */
  black_clinic: number
  /** 帶夥伴一起顧店：他的親密度至少多少才肯（暫定 40，和打工的 partner_affinity 同一個數） */
  partner_affinity: number
}

export const DEFAULT_SHOP_RULES: ShopRules = {
  upkeep: 0.4, dc: 13, mult: { critical: 1.5, success: 1, fail: 0.6, fumble: 0.3 }, shift_hours: 8, shift_bonus: 0.1, shift_bonus_max: 0.5,
  hours: [2, 4, 6, 8], resident_extra: 2, stage_mult: [1, 1.5, 2.5], degree_reward: { critical: 1.5, success: 1, fail: 0.5, fumble: 0 },
  hired_bonus: 2, franchise_cut: 0.3, black_clinic: 20, partner_affinity: 40,
}

const ratio = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1
const nonNeg = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1000
const degreeMap = (v: unknown, ok: (n: unknown) => boolean): boolean => isRecord(v) && DEGREES.every((d) => v[d] === undefined || ok(v[d])) && Object.keys(v).every((d) => (DEGREES as readonly string[]).includes(d))
const numList = (v: unknown, lo: number, hi: number, len: [number, number]): v is number[] => Array.isArray(v) && v.length >= len[0] && v.length <= len[1] && v.every((n) => typeof n === 'number' && Number.isFinite(n) && n >= lo && n <= hi)

const SHOP_RULE_CHECK: Record<keyof ShopRules, (v: unknown) => string | null> = {
  upkeep: (v) => (nonNeg(v) ? null : '要是 0～1000 的數字'),
  dc: (v) => (isSafeInt(v) && v >= 1 && v <= 40 ? null : '要是 1～40 的整數'),
  mult: (v) => (degreeMap(v, nonNeg) ? null : '要是 { critical, success, fail, fumble } 各 0 以上的數字'),
  shift_hours: (v) => (isSafeInt(v) && v >= 1 && v <= 24 ? null : '要是 1～24 的整數'),
  shift_bonus: (v) => (nonNeg(v) ? null : '要是 0 以上的數字'),
  shift_bonus_max: (v) => (nonNeg(v) ? null : '要是 0 以上的數字'),
  hours: (v) => (numList(v, 1, 24, [1, 8]) && v.every(Number.isInteger) ? null : '要是 1～8 個 1～24 的整數（小時）'),
  resident_extra: (v) => (isSafeInt(v) && v >= 0 && v <= 20 ? null : '要是 0～20 的整數'),
  stage_mult: (v) => (numList(v, 0, 100, [1, 3]) ? null : '要是 1～3 個 0 以上的數字'),
  degree_reward: (v) => (degreeMap(v, nonNeg) ? null : '要是 { critical, success, fail, fumble } 各 0 以上的數字'),
  hired_bonus: (v) => (typeof v === 'number' && Number.isFinite(v) && v >= -20 && v <= 20 ? null : '要是 −20～20 的數字'),
  franchise_cut: (v) => (ratio(v) ? null : '要是 0～1 的數字'),
  black_clinic: (v) => (isSafeInt(v) && v >= 0 && v <= 100 ? null : '要是 0～100 的整數'),
  partner_affinity: (v) => (isSafeInt(v) && v >= 0 && v <= 100 ? null : '要是 0～100 的整數'),
}

/** home_rule.shop 的格式問題（空的是合格）。 */
export function shopRuleProblems(v: unknown): string[] {
  if (v === undefined) return []
  if (!isRecord(v)) return ['shop 要是一個物件（店面的數字）']
  const p: string[] = []
  for (const [key, val] of Object.entries(v)) {
    const check = (SHOP_RULE_CHECK as Record<string, (x: unknown) => string | null>)[key]
    if (!check) p.push(`shop.${key}：沒有這個欄位`)
    else {
      const why = check(val)
      if (why) p.push(`shop.${key} ${why}`)
    }
  }
  return p
}

/** 現在生效的店面規則：預設加 home_rule/default 的 shop 區（逐欄收，格式不對的欄位忽略）。 */
export function shopRules(k: Cx): ShopRules {
  const out: ShopRules = {
    ...DEFAULT_SHOP_RULES, mult: { ...DEFAULT_SHOP_RULES.mult }, hours: [...DEFAULT_SHOP_RULES.hours], stage_mult: [...DEFAULT_SHOP_RULES.stage_mult], degree_reward: { ...DEFAULT_SHOP_RULES.degree_reward },
  }
  const e = k.content.get<ContentEntry & { shop?: unknown }>('home_rule', 'default')
  if (!e || !isRecord(e.shop)) return out
  for (const [key, val] of Object.entries(e.shop)) {
    const check = (SHOP_RULE_CHECK as Record<string, (x: unknown) => string | null>)[key]
    if (!check || check(val) !== null) continue
    const cur = (out as unknown as Record<string, unknown>)[key]
    ;(out as unknown as Record<string, unknown>)[key] = isRecord(val) ? { ...(cur as object), ...val } : Array.isArray(val) ? [...val] : val
  }
  return out
}

// ---- 內容：shop_kind ----

/** 每班可能得到的東西（4.1b 的表）：一班只擲一次，照順序各佔一段機率；效果沒有人註冊就略過。 */
export interface ShopReward {
  id: string
  name: string
  /** 一班（8 小時、第一階段、成功）得到的機率 0～1；實際的機率乘階段、成功程度與時數比例 */
  chance: number
  /**
   * 效果的範本。字串欄位的 $guest（一位客人：同區的一個角色，查不到就略過這個效果）、$manager（名冊上的店長）、$pc（主角）會換成角色的 id；
   * 換不出來的效果略過。
   */
  effects: Effect[]
  tags?: string[]
}

/** 每週的附帶（bill.settled，店有營業的那一週）。 */
export interface ShopWeekly {
  id: string
  /** 給玩家看的一句話 */
  text?: string
  /** 機率（沒寫是一定） */
  chance?: number
  effects: Effect[]
  /** 這個條件成立就不做（人偶館：蜜糖會好感 40 以上，或接受加盟） */
  unless?: Condition
}

export interface ShopStage {
  name: string
  /** 怎麼升上來（第一階段沒有）：累計幾小時、加上額外的條件 */
  need?: { hours: number; extra?: Condition | Condition[] }
  /** 這一階用到的題材標籤；被內容篩選關掉時，這一階與後面的階段不開 */
  tags?: string[]
}

export interface ShopKindEntry extends ContentEntry {
  name: string
  /** 能開在哪些區（district 的 id）；沒寫是不限 */
  districts?: string[]
  /** 裝潢費 */
  fitting: number
  /** 每週基礎營收 */
  base: number
  /** 經營的檢定：屬性加基本功（基本功寫兩項取高） */
  check: { attr: AttrId; skill: string | string[] }
  /** 店長的條件：名冊上的人當店長時，這項基本功要幾級以上（診所：醫療 3） */
  manager?: { skill: string; min: number }
  weekly?: ShopWeekly[]
  rewards?: ShopReward[]
  /** 階段：第一筆是第一階段（2 或 3 筆） */
  stages: ShopStage[]
  /** 內容篩選的標籤：關掉時只能開清醒的店（人偶館的 puppet_amnesia） */
  tags?: string[]
  note?: string
}

const STAGES2: ShopStage[] = [{ name: '剛開張' }, { name: '熟客多了', need: { hours: 30 } }]

export const DEFAULT_SHOP_KINDS: readonly ShopKindEntry[] = [
  {
    id: 'bar', name: '酒吧', districts: ['hive', 'kabuki42', 'sakuramachi', 'oldport'], fitting: 8000, base: 600, check: { attr: 'charm', skill: 'negotiate' },
    weekly: [
      { id: 'rumor', text: '這週的客人帶來了一則傳聞。', effects: [{ kind: 'clue', from: 'shop' }] },
      { id: 'favor', text: '有個客人欠了你一個小人情。', chance: 0.3, effects: [{ kind: 'owed_to_pc', who: '$manager', size: 'small' }] },
    ],
    rewards: [
      { id: 'rumor', name: '一則傳聞', chance: 0.3, effects: [{ kind: 'clue', from: 'shop' }] },
      { id: 'favor', name: '一個小人情', chance: 0.2, effects: [{ kind: 'owed_to_pc', who: '$guest', size: 'small' }] },
      { id: 'regular', name: '一位客人的好感', chance: 0.3, effects: [{ kind: 'affinity', key: '$guest', amount: 1 }] },
    ],
    stages: STAGES2, note: '派工可以多派一個人（away 讀條件 has_shop { kind: bar }）',
  },
  {
    id: 'clinic', name: '診所', districts: ['hive', 'kabuki42', 'oldport'], fitting: 15000, base: 900, check: { attr: 'tech', skill: 'medicine' }, manager: { skill: 'medicine', min: 3 },
    rewards: [
      { id: 'part', name: '一件拆下來的零件', chance: 0.25, effects: [{ kind: 'item', id: 'spare_part', qty: 1 }] },
      { id: 'lesson', name: '一次請教的機會', chance: 0.25, effects: [{ kind: 'clue', from: 'shop_lesson' }] },
      { id: 'free_treat', name: '替名冊上的人免費治療', chance: 0.2, effects: [{ kind: 'free_treat' }] },
    ],
    stages: STAGES2, note: '自己與名冊的治療、手術 −30%（medical 讀條件 has_shop { shop: clinic }；名冊上的人免費治療是顧班的獎勵，效果 free_treat）；沒有執照（旗標 clinic_license）就是黑診所：市警的上門機率加成',
  },
  {
    id: 'doll', name: '小型人偶館', districts: ['kabuki42'], fitting: 20000, base: 1500, check: { attr: 'charm', skill: ['negotiate', 'seduce'] }, tags: ['puppet_amnesia'],
    weekly: [
      {
        id: 'eden', text: '伊甸園對你的店盯得更緊了。', effects: [{ kind: 'hostility', key: 'eden', amount: 2 }],
        unless: { kind: 'any', of: [{ kind: 'flag', key: FLAG_FRANCHISE }, { kind: 'favor', key: 'honey', min: 40 }] },
      },
    ],
    rewards: [
      { id: 'fame', name: '豔名', chance: 0.35, effects: [{ kind: 'fame', amount: 1 }] },
      { id: 'tip', name: '一則客人嘴裡的情報', chance: 0.2, effects: [{ kind: 'clue', from: 'shop_guest' }] },
      { id: 'insight', name: '一點體悟', chance: 0.15, effects: [{ kind: 'insight', amount: 1 }] },
    ],
    stages: [...STAGES2, { name: '常客與熟人', need: { hours: 72, extra: { kind: 'fame', min: 20 } }, tags: ['puppet_amnesia'] }],
    note: '伊甸園敵對值每週 +2，除非蜜糖會好感 40 以上，或接受加盟（旗標 eden_franchise：敵對值不漲，抽三成營收）',
  },
  {
    id: 'relay', name: '轉播站', fitting: 10000, base: 200, check: { attr: 'charm', skill: 'perform' },
    rewards: [
      { id: 'subs', name: '一批訂閱', chance: 0.4, effects: [{ kind: 'subs', amount: 5 }] },
      { id: 'footage', name: '一段素材', chance: 0.3, effects: [{ kind: 'footage', type: 'street', quality: 2, title: '轉播站裡拍到的畫面', origin: 'own' }] },
    ],
    stages: STAGES2, note: '棚內設備每類放兩件（衍生數值 studio_slots 是 2）；頻道的據點；剪片的地點（條件 at_own_shop { kind: relay }）',
  },
  {
    id: 'workshop', name: '同人工坊', districts: ['hive', 'sakuramachi'], fitting: 6000, base: 500, check: { attr: 'tech', skill: 'mechanics' },
    // 每週六的同人夜市有攤位：這一批只給旗標（craft 接訂做是之後的事）
    weekly: [{ id: 'stall', text: '週六的同人夜市有你的攤位。', effects: [{ kind: 'flag', key: FLAG_STALL, value: true }] }],
    rewards: [
      { id: 'part', name: '一件同人零件', chance: 0.3, effects: [{ kind: 'item', id: 'doujin_part', qty: 1 }] },
      { id: 'blueprint', name: '一張設計圖的線索', chance: 0.2, effects: [{ kind: 'clue', from: 'shop_blueprint' }] },
      { id: 'circle', name: '同人眾的好感', chance: 0.25, effects: [{ kind: 'favor', key: 'doujin', amount: 1 }] },
    ],
    stages: STAGES2, note: '每週六同人夜市有攤位；站在自己的工坊裡就是同人社團的委託台、每天都能訂做與取貨（unreg 讀條件 at_own_shop { shop: workshop }）',
  },
]

const isStageNeed = (v: unknown): boolean => isRecord(v) && isSafeInt(v.hours) && v.hours >= 0 && v.hours <= 10000 && (v.extra === undefined || isRecord(v.extra) || (Array.isArray(v.extra) && v.extra.every(isRecord)))
const textList = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)
const effectList = (v: unknown): boolean => Array.isArray(v) && v.length > 0 && v.every((e) => isRecord(e) && isText(e.kind))

export function shopKindProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  if (!isText(e.name)) p.push('要有 name')
  if (e.districts !== undefined && !textList(e.districts)) p.push('districts 要是區的 id 陣列')
  if (!(isSafeInt(e.fitting) && e.fitting >= 0)) p.push('fitting（裝潢費）要是 0 以上的整數')
  if (!(isSafeInt(e.base) && e.base >= 0)) p.push('base（每週基礎營收）要是 0 以上的整數')
  const c = e.check
  if (!isRecord(c) || !(ATTR_IDS as readonly unknown[]).includes(c.attr) || !(isText(c.skill) || (textList(c.skill) && c.skill.length >= 1 && c.skill.length <= 2))) {
    p.push(`check 要是 { attr: ${ATTR_IDS.join('、')}, skill: 基本功的 id 或兩項取高的陣列 }`)
  }
  if (e.manager !== undefined && !(isRecord(e.manager) && isText(e.manager.skill) && isSafeInt(e.manager.min) && e.manager.min >= 0)) p.push('manager 要是 { skill, min }')
  if (e.tags !== undefined && !textList(e.tags)) p.push('tags 要是標籤的陣列')
  if (e.weekly !== undefined) {
    if (!Array.isArray(e.weekly)) p.push('weekly 要是一串附帶')
    else {
      e.weekly.forEach((w, i) => {
        if (!isRecord(w) || !isText(w.id) || !effectList(w.effects)) p.push(`weekly.${i} 要是 { id, effects, chance?, unless?, text? }`)
        else if (w.chance !== undefined && !ratio(w.chance)) p.push(`weekly.${i}.chance 要是 0～1 的數字`)
      })
    }
  }
  if (e.rewards !== undefined) {
    if (!Array.isArray(e.rewards)) p.push('rewards 要是一串每班的獎勵')
    else {
      let sum = 0
      e.rewards.forEach((r, i) => {
        if (!isRecord(r) || !isText(r.id) || !isText(r.name) || !ratio(r.chance) || !effectList(r.effects)) p.push(`rewards.${i} 要是 { id, name, chance: 0～1, effects }`)
        else sum += r.chance
      })
      if (sum > 1.0001) p.push(`rewards 的機率加起來是 ${sum}，不能超過 1`)
    }
  }
  if (!Array.isArray(e.stages) || e.stages.length < 2 || e.stages.length > 3) p.push('stages 要有 2 或 3 個階段（第一筆是第一階段）')
  else {
    e.stages.forEach((s, i) => {
      if (!isRecord(s) || !isText(s.name)) p.push(`stages.${i} 要是 { name, need?, tags? }`)
      else if (i === 0 ? s.need !== undefined : !isStageNeed(s.need)) p.push(i === 0 ? 'stages.0（第一階段）不寫 need' : `stages.${i}.need 要是 { hours, extra? }`)
    })
  }
  return p
}

/** 現在的店面種類表：內建五種，資料裡同 id 的整筆取代、新的 id 加進去。 */
export function shopKindTable(k: Cx): ShopKindEntry[] {
  const out = new Map<string, ShopKindEntry>(DEFAULT_SHOP_KINDS.map((s) => [s.id, s]))
  if (k.content.hasKind(SHOP_KIND)) for (const s of k.content.list<ShopKindEntry>(SHOP_KIND)) out.set(s.id, s)
  return [...out.values()]
}

export const shopKindOf = (k: Cx, id: string | undefined): ShopKindEntry | undefined => (id ? shopKindTable(k).find((s) => s.id === id) : undefined)

/** 經營的檢定寫的基本功（一個或兩個）。 */
export const skillsOf = (s: ShopKindEntry): string[] => (Array.isArray(s.check.skill) ? s.check.skill : [s.check.skill])
