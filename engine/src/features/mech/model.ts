// L6 功能 mech：共用的小東西——內容種類 mech_frame、mech_weapon、mech_rule 的型別與格式檢查、單位身上的資料慣例怎麼讀、數字怎麼算。
// 規格：COMBAT_SYSTEM 9.3、9.4 節；ENEMIES 11.1、11.2 節；ITEMS 14.1、14.2、14.4 節；DATA 7.6 節；CORE_RULES 第 5 節；dev/adr/0021 第二節、W1～W6、W13、W83。
// 不 import 別的功能：unit.ext.mech_ready 只認格式（誰寫是 M6-mech-enemy、M6-mech-own）；unit.ext.mech 是這個功能自己的。

import type { BattleKernel, BattleUnit, BattleView, BattleWeapon, ContentEntry, DamageType, SyncGear } from '../../core'
import { DAMAGE_TYPES, HULL_FIST_ID, SYNC_GEARS, attrMod, frozenCopy, isRecord, isSyncGear, syncBlocks, syncCapOf, syncGearIndex, syncRuleOf } from '../../core'
import type { GarageRules } from './garage_rules'
import { DEFAULT_GARAGE_RULES, GARAGE_FIELDS, garageRuleProblems, readGarageRules } from './garage_rules'

export const OWNER = 'mech'
export const FRAME_KIND = 'mech_frame'
export const WEAPON_KIND = 'mech_weapon'
export const RULE_KIND = 'mech_rule'
/** 反制放在機師身上的狀態（hack 的快駭放、這個功能讀；M6-mech-counter，資料 battle_status）：鏈路干擾（到下一輪結束不能換檔）、鎖槍（data.weapon 是那一件在 unit.weapons 的位置）、推檔（data.steps）。 */
export const JAM_STATUS = 'mech_link_jam'
export const LOCK_STATUS = 'mech_gun_lock'
export const PUSH_STATUS = 'mech_gear_push'
export const JAM_REASON = '同步鏈路被干擾，這一輪不能換檔。'
/** 同步鏈路被干擾中（身上帶著 mech_link_jam）。 */
export const isJammed = (u: Pick<BattleUnit, 'statuses'>): boolean => u.statuses.some((s) => s.id === JAM_STATUS)

/** 這個功能只在現實戰場（內海的構裝體在 features/netcombat）。 */
export const MODES = ['meat']
/** 主砲齊射的攻擊帶這個標籤：沒帶的話，拿著主砲（charge 特性）的一般射擊會被擋下。 */
export const MAIN_GUN_TAG = 'mech_main_gun'

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
export const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const sum = (parts: ReadonlyArray<{ value: number }>): number => parts.reduce((s, p) => s + p.value, 0)

// ---- 規則表 mech_rule（id: default；可以被後載入的包取代，dev/adr/0017） ----

export interface MechPartRule {
  /** 腿：他的下一個回合沒有行動點加值，持續幾個自己的回合（武裝臂被打掉的那一件整場不能用，W2，沒有持續的數字） */
  leg: number
  /** 感測頭：命中減幾（負的）持續幾個回合（0 是到這一次啟動結束） */
  sensor: number
  sensor_hit: number
}

export interface MechRules extends GarageRules {
  /** 各行動的行動點（啟動 3、解除 1、開艙 2、主砲充能 1） */
  activate_ap: number
  release_ap: number
  hatch_ap: number
  charge_ap: number
  /** 機師護甲加機甲的加值，最高算幾（COMBAT_SYSTEM 9.4：8） */
  armor_cap: number
  /** 機體損毀時機師的感載（15） */
  break_load: number
  /** 同時啟動的己方機甲最多幾具（2） */
  ally_max: number
  /** 沒有掛武器時的拳頭（近戰；ITEMS 14.4：2d6 物理） */
  fist: { dice: number; type: DamageType }
  /** 電磁命中讓回灌升幾檔（1） */
  em_step: number
  /** 電磁升檔的回灌上限（0～100，預設 50）：只管電磁那一檔，不低於本來的；之後仍照 mech_backlash_pct 加減、再夾 backlash_min～max（ADR 0022 補記） */
  em_cap: number
  /** 回灌的百分比夾在這個範圍（CORE_RULES 第 5 節：10～75） */
  backlash_min: number
  backlash_max: number
  /** 全檔同步每回合多回的行動點（1），疊著機甲的行動點加值時回灌改成 full_backlash（75） */
  full_ap: number
  full_backlash: number
  /** 部位的持續（W2） */
  part: MechPartRule
  /** 重損（耐久不到上限一半）的持續加減（−1） */
  heavy_turns: number
  /** 開艙的標準 DC：I～V 級（W3：10、13、16、19、22） */
  hatch_dc: [number, number, number, number, number]
  /** 淺檔不能用的機甲行動（「機甲的進階動作」：資料標在這裡） */
  advanced: string[]
  /** 敵方機師逃生艙：第二次起每次過載之後彈出的機率（%；W7，ENEMIES 11.3；M6-mech-enemy） */
  eject_chance: number
  /** 敵方機師本人的生命與傷害倍率（ENEMIES 11.1：×0.7、×0.8；在敵人的單位來源乘；M6-mech-enemy） */
  pilot: { hp: number; dmg: number }
  /** 己方（M6-mech-own，COMBAT_SYSTEM 9.4、W15）：機師路數的 id（夥伴與名冊成員的同步照這條路數的階，主或副取高；有這條路數就算會「編隊」）；主角要學會的技能 id 與給玩家看的名字 */
  pilot_path: string
  formation: string
  formation_name: string
  /** 副駕（M6-mech-skills，COMBAT_SYSTEM 9.4 節）：機師要有的技能 id、接上的行動點（1）、副駕用副武器射擊一次的行動點（2）、骨架有 twin_seat 招牌時射擊的行動點（1，ITEMS 14.2 雛的雙座） */
  copilot_skill: string
  copilot_ap: number
  copilot_fire_ap: number
  twin_seat_ap: number
}

export const DEFAULT_MECH_RULES: MechRules = {
  activate_ap: 3, release_ap: 1, hatch_ap: 2, charge_ap: 1,
  armor_cap: 8, break_load: 15, ally_max: 2,
  fist: { dice: 2, type: 'physical' },
  em_step: 1, em_cap: 50, backlash_min: 10, backlash_max: 75, full_ap: 1, full_backlash: 75,
  part: { leg: 1, sensor: 0, sensor_hit: -3 },
  heavy_turns: -1,
  hatch_dc: [10, 13, 16, 19, 22],
  advanced: ['mech.charge', 'mech.fire'],
  eject_chance: 50,
  pilot: { hp: 0.7, dmg: 0.8 },
  pilot_path: 'pilot', formation: 'sk_pilot_formation', formation_name: '編隊',
  copilot_skill: 'sk_pilot_resonant_pilot', copilot_ap: 1, copilot_fire_ap: 2, twin_seat_ap: 1,
  ...DEFAULT_GARAGE_RULES,
}

const RULE_FIELDS = ['id', 'activate_ap', 'release_ap', 'hatch_ap', 'charge_ap', 'armor_cap', 'break_load', 'ally_max', 'fist', 'em_step', 'em_cap', 'backlash_min', 'backlash_max', 'full_ap', 'full_backlash', 'part', 'heavy_turns', 'hatch_dc', 'advanced', 'eject_chance', 'pilot', 'pilot_path', 'formation', 'formation_name', 'copilot_skill', 'copilot_ap', 'copilot_fire_ap', 'twin_seat_ap', ...GARAGE_FIELDS]
const PART_KEYS = ['leg', 'sensor', 'sensor_hit']

export function ruleProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const key of Object.keys(e)) if (!RULE_FIELDS.includes(key)) p.push(`${key}：沒有這個欄位（可以寫的：${RULE_FIELDS.filter((x) => x !== 'id').join('、')}）`)
  for (const f of ['activate_ap', 'release_ap', 'hatch_ap', 'charge_ap'] as const) if (e[f] !== undefined && !(isInt(e[f]) && (e[f] as number) >= 0 && (e[f] as number) <= 6)) p.push(`${f} 要是 0～6 的整數（行動點）`)
  if (e.armor_cap !== undefined && !(isInt(e.armor_cap) && e.armor_cap >= 0 && e.armor_cap <= 30)) p.push('armor_cap 要是 0～30 的整數')
  if (e.break_load !== undefined && !(isInt(e.break_load) && e.break_load >= 0 && e.break_load <= 200)) p.push('break_load 要是 0～200 的整數（損毀時機師的感載）')
  if (e.ally_max !== undefined && !(isInt(e.ally_max) && e.ally_max >= 0 && e.ally_max <= 4)) p.push('ally_max 要是 0～4 的整數')
  if (e.fist !== undefined) {
    if (!isRecord(e.fist)) p.push('fist 要是 { dice, type }')
    else {
      for (const key of Object.keys(e.fist)) if (key !== 'dice' && key !== 'type') p.push(`fist.${key}：沒有這個欄位（可以寫的：dice、type）`)
      if (e.fist.dice !== undefined && !(isInt(e.fist.dice) && e.fist.dice >= 1 && e.fist.dice <= 10)) p.push('fist.dice 要是 1～10 的整數')
      if (e.fist.type !== undefined && !(DAMAGE_TYPES as readonly unknown[]).includes(e.fist.type)) p.push(`fist.type 只能是 ${DAMAGE_TYPES.join('、')}`)
    }
  }
  if (e.em_step !== undefined && !(isInt(e.em_step) && e.em_step >= 0 && e.em_step <= 3)) p.push('em_step 要是 0～3 的整數（電磁讓回灌升幾檔）')
  for (const f of ['backlash_min', 'backlash_max', 'full_backlash', 'em_cap'] as const) if (e[f] !== undefined && !(isInt(e[f]) && (e[f] as number) >= 0 && (e[f] as number) <= 100)) p.push(`${f} 要是 0～100 的整數（回灌的百分比）`)
  if (isInt(e.backlash_min) && isInt(e.backlash_max) && e.backlash_min > e.backlash_max) p.push('backlash_min 不能大於 backlash_max')
  if (e.full_ap !== undefined && !(isInt(e.full_ap) && e.full_ap >= 0 && e.full_ap <= 3)) p.push('full_ap 要是 0～3 的整數（全檔每回合多回的行動點）')
  if (e.heavy_turns !== undefined && !(isInt(e.heavy_turns) && e.heavy_turns >= -9 && e.heavy_turns <= 0)) p.push('heavy_turns 要是 −9～0 的整數（重損時持續回合的加減）')
  if (e.part !== undefined) {
    if (!isRecord(e.part)) p.push(`part 要是 { ${PART_KEYS.join('、')} }`)
    else {
      for (const [key, v] of Object.entries(e.part)) {
        if (!PART_KEYS.includes(key)) p.push(`part.${key}：沒有這個欄位（可以寫的：${PART_KEYS.join('、')}）`)
        else if (key === 'sensor_hit') {
          if (!(isInt(v) && v >= -10 && v <= 0)) p.push('part.sensor_hit 要是 −10～0 的整數（命中的加減）')
        } else if (!(isInt(v) && v >= 0 && v <= 9)) p.push(`part.${key} 要是 0～9 的整數（持續幾個自己的回合；0 是到這一次啟動結束）`)
      }
    }
  }
  if (e.hatch_dc !== undefined && !(Array.isArray(e.hatch_dc) && e.hatch_dc.length === 5 && e.hatch_dc.every((x) => isInt(x) && x >= 1 && x <= 40))) p.push('hatch_dc 要是 5 個 1～40 的整數（I～V 級的標準 DC）')
  if (e.advanced !== undefined && !(Array.isArray(e.advanced) && e.advanced.every(isText))) p.push('advanced 要是行動 id 的陣列')
  if (e.eject_chance !== undefined && !(isInt(e.eject_chance) && e.eject_chance >= 0 && e.eject_chance <= 100)) p.push('eject_chance 要是 0～100 的整數（敵方機師逃生艙彈出的機率 %）')
  if (e.pilot !== undefined) {
    if (!isRecord(e.pilot)) p.push('pilot 要是 { hp, dmg }')
    else {
      for (const [key, v] of Object.entries(e.pilot)) {
        if (key !== 'hp' && key !== 'dmg') p.push(`pilot.${key}：沒有這個欄位（可以寫的：hp、dmg）`)
        else if (!(isNum(v) && v >= 0.1 && v <= 2)) p.push(`pilot.${key} 要是 0.1～2 的數字（敵方機師本人的${key === 'hp' ? '生命' : '傷害'}倍率）`)
      }
    }
  }
  for (const f of ['pilot_path', 'formation', 'formation_name', 'copilot_skill'] as const) if (e[f] !== undefined && !isText(e[f])) p.push(`${f} 要是文字（不是空字串）`)
  for (const f of ['copilot_ap', 'copilot_fire_ap', 'twin_seat_ap'] as const) if (e[f] !== undefined && !(isInt(e[f]) && (e[f] as number) >= 0 && (e[f] as number) <= 6)) p.push(`${f} 要是 0～6 的整數（行動點）`)
  p.push(...garageRuleProblems(e))
  return p
}

/** 照內容那一筆（mech_rule/default）的物件身分快取（0dj，照 0bh）；沒有那一筆時共用一份預設。 */
const RULES_BY_ENTRY = new WeakMap<object, MechRules>()
let RULES_DEFAULT: MechRules | undefined

/**
 * 現在生效的規則：資料（mech_rule/default）有寫、而且格式沒壞的欄位蓋掉內建的預設（整備與備援路線的那一半見 garage_rules.ts）。
 * 同一份內容問到的是同一個物件，而且是唯讀的（凍結；0dj）：要改請自己複製。內容換了（讀檔、換包）就是另一筆、另算一份。
 */
export function mechRules(k: Pick<BattleKernel, 'content'>): MechRules {
  const e = k.content.hasKind(RULE_KIND) ? k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default') : undefined
  if (!e) return (RULES_DEFAULT ??= frozenCopy(buildMechRules(undefined)))
  let r = RULES_BY_ENTRY.get(e)
  if (!r) RULES_BY_ENTRY.set(e, (r = frozenCopy(buildMechRules(e))))
  return r
}

function buildMechRules(e: (ContentEntry & Record<string, unknown>) | undefined): MechRules {
  const out: MechRules = { ...DEFAULT_MECH_RULES, ...readGarageRules(undefined), fist: { ...DEFAULT_MECH_RULES.fist }, part: { ...DEFAULT_MECH_RULES.part }, hatch_dc: [...DEFAULT_MECH_RULES.hatch_dc], advanced: [...DEFAULT_MECH_RULES.advanced], pilot: { ...DEFAULT_MECH_RULES.pilot } }
  if (!e) return out
  Object.assign(out, readGarageRules(e))
  const bad = new Set(ruleProblems(e).map((m) => m.split(/[ .：]/)[0]))
  for (const f of ['activate_ap', 'release_ap', 'hatch_ap', 'charge_ap', 'armor_cap', 'break_load', 'ally_max', 'em_step', 'em_cap', 'backlash_min', 'backlash_max', 'full_ap', 'full_backlash', 'heavy_turns'] as const) {
    if (e[f] !== undefined && !bad.has(f)) out[f] = e[f] as number
  }
  if (isRecord(e.fist) && !bad.has('fist')) {
    if (isInt(e.fist.dice)) out.fist.dice = e.fist.dice
    if (typeof e.fist.type === 'string') out.fist.type = e.fist.type as DamageType
  }
  if (isRecord(e.part) && !bad.has('part')) for (const key of PART_KEYS) if (isInt(e.part[key])) out.part[key as keyof MechPartRule] = e.part[key] as number
  if (Array.isArray(e.hatch_dc) && !bad.has('hatch_dc')) out.hatch_dc = [...e.hatch_dc] as MechRules['hatch_dc']
  if (Array.isArray(e.advanced) && !bad.has('advanced')) out.advanced = e.advanced.filter(isText)
  if (e.eject_chance !== undefined && !bad.has('eject_chance')) out.eject_chance = e.eject_chance as number
  if (isRecord(e.pilot) && !bad.has('pilot')) {
    if (isNum(e.pilot.hp)) out.pilot.hp = e.pilot.hp
    if (isNum(e.pilot.dmg)) out.pilot.dmg = e.pilot.dmg
  }
  for (const f of ['pilot_path', 'formation', 'formation_name', 'copilot_skill'] as const) if (isText(e[f]) && !bad.has(f)) out[f] = e[f] as string
  for (const f of ['copilot_ap', 'copilot_fire_ap', 'twin_seat_ap'] as const) if (e[f] !== undefined && !bad.has(f)) out[f] = e[f] as number
  return out
}

// ---- 內容種類 mech_frame（骨架；DATA 7.6 節：一級一筆） ----

export interface MechFrame extends ContentEntry {
  name: string
  brand?: string
  grade: number
  /** 機體耐久（骨架本身；照級，再乘型號的修正算好的數字） */
  durability: number
  armor_bonus: number
  ap_bonus: number
  /** 持續：'2+sync'、'2+sync+1' 或整數 */
  duration: string | number
  /** [武器, 板, 輔助] 三種槽的數目 */
  hardpoints: [number, number, number]
  /** 四個檔位（淺、標準、深、全）的回灌百分比；null 是那一檔開不了 */
  backlash: [number | null, number | null, number | null, number | null]
  /** 最高開到哪一檔：'pilot'（機師能開的）、'pilot-1'（比機師低一檔）或一個檔位 */
  sync_cap?: string
  repair_coef?: number
  /** 同一個系列的 id（升級找下一級用）；沒寫就是 id 去掉尾巴的 _級數（M6-mech-garage，暫定） */
  series?: string
  /** 骨架價（玩家實際付的價：升級、換骨架、備援路線的算法都用它；沒寫但有目錄價 price 時 ＝ 目錄價 × 0.002） */
  frame_price?: number
  price?: number
  /** 出廠的武器 id（mech_weapon） */
  stock?: string[]
  /** 招牌：只收格式，解讀在 M6-mech-enemy */
  traits?: unknown[]
  /** 佔幾台連結量（1～4 的整數，沒寫是 2；鵲橋的「輕連結」寫 1；ADR 0022 F12） */
  links?: number
}

const FRAME_FIELDS = ['id', 'kind', 'name', 'brand', 'grade', 'legal', 'price', 'frame_price', 'durability', 'armor_bonus', 'ap_bonus', 'duration', 'hardpoints', 'backlash', 'sync_cap', 'repair_coef', 'series', 'stock', 'traits', 'links', 'desc']
const DURATION = /^\d+(\+sync)?(\+\d+)?$/

export function frameProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const key of Object.keys(e)) if (!FRAME_FIELDS.includes(key)) p.push(`${key}：沒有這個欄位（可以寫的：${FRAME_FIELDS.filter((x) => x !== 'id').join('、')}）`)
  if (!isText(e.name)) p.push('要有 name')
  if (!(isInt(e.grade) && e.grade >= 1 && e.grade <= 5)) p.push('grade 要是 1～5 的整數（級）')
  if (!(isInt(e.durability) && e.durability >= 1)) p.push('durability 要是 1 以上的整數（機體耐久）')
  if (!(isInt(e.armor_bonus) && e.armor_bonus >= 0 && e.armor_bonus <= 20)) p.push('armor_bonus 要是 0～20 的整數（護甲加值）')
  if (!(isInt(e.ap_bonus) && e.ap_bonus >= 0 && e.ap_bonus <= 6)) p.push('ap_bonus 要是 0～6 的整數（每回合多回的行動點）')
  if (!((isInt(e.duration) && e.duration >= 1) || (typeof e.duration === 'string' && DURATION.test(e.duration)))) p.push("duration 要是整數、'2+sync' 或 '2+sync+1' 這種寫法")
  if (!(Array.isArray(e.hardpoints) && e.hardpoints.length === 3 && e.hardpoints.every((x) => isInt(x) && x >= 0 && x <= 9))) p.push('hardpoints 要是 [武器, 板, 輔助] 三個 0～9 的整數')
  if (!(Array.isArray(e.backlash) && e.backlash.length === 4 && e.backlash.every((x) => x === null || (isInt(x) && x >= 0 && x <= 100)))) p.push('backlash 要是四個檔位（淺、標準、深、全）的回灌百分比（0～100 的整數；null 是那一檔開不了）')
  else if (e.backlash.every((x) => x === null)) p.push('backlash 不能每一檔都是 null')
  if (e.sync_cap !== undefined && !(e.sync_cap === 'pilot' || e.sync_cap === 'pilot-1' || isSyncGear(e.sync_cap))) p.push(`sync_cap 要是 'pilot'、'pilot-1' 或檔位（${SYNC_GEARS.join('、')}）`)
  if (e.repair_coef !== undefined && !(isNum(e.repair_coef) && e.repair_coef >= 0)) p.push('repair_coef 要是 0 以上的數字')
  if (e.series !== undefined && !isText(e.series)) p.push('series 要是系列的 id（文字）')
  if (e.stock !== undefined && !(Array.isArray(e.stock) && e.stock.every(isText))) p.push('stock 要是機甲武器 id 的陣列')
  if (e.traits !== undefined && !(Array.isArray(e.traits) && e.traits.every((x) => isText(x) || isRecord(x)))) p.push('traits 要是招牌的陣列（字串或物件）')
  if (e.links !== undefined && !(isInt(e.links) && e.links >= 1 && e.links <= 4)) p.push('links 要是 1～4 的整數')
  return p
}

// ---- 內容種類 mech_weapon（機甲武器；ITEMS 14.4 節） ----

/** 機甲武器的特性（封閉）：melee、blast（打相鄰兩格）、push（推一格）、push2（推兩格）、pierce（穿甲）、charge（主砲，要先充能）、sweep（掃射）、burn（燃燒）、lockable（可以被鎖槍）。 */
export const MECH_WEAPON_TRAITS = ['melee', 'blast', 'push', 'push2', 'pierce', 'charge', 'sweep', 'burn', 'lockable'] as const

export interface MechWeaponDef extends ContentEntry {
  name: string
  brand?: string
  /** 武器的類型（原型）：lmg、heavy、melee、rifle、shotgun…… */
  class: string
  grade: number
  /** 傷害骰的顆數（d6；已含等級骰） */
  dice: number
  far?: { beyond: number; dice: number }
  type: DamageType
  range: [number, number]
  /** 彈匣（格）；沒寫就是不用彈匣（近戰） */
  mag?: number
  cover_mult: number
  traits?: string[]
  /** 穿甲的值（trait pierce 沒寫值時是 2） */
  pierce?: number
  /** 開一槍花的行動點（沒寫照行動表） */
  ap?: number
  price?: number
  legal?: string
}

const WEAPON_FIELDS = ['id', 'kind', 'name', 'brand', 'class', 'grade', 'dice', 'far', 'type', 'range', 'mag', 'cover_mult', 'traits', 'pierce', 'ap', 'price', 'legal', 'desc']

export function weaponProblems(e: Record<string, unknown>): string[] {
  const p: string[] = []
  for (const key of Object.keys(e)) if (!WEAPON_FIELDS.includes(key)) p.push(`${key}：沒有這個欄位（可以寫的：${WEAPON_FIELDS.filter((x) => x !== 'id').join('、')}）`)
  if (!isText(e.name)) p.push('要有 name')
  if (!isText(e.class)) p.push('class 要是武器的類型（lmg、heavy、melee……）')
  if (!(isInt(e.grade) && e.grade >= 1 && e.grade <= 5)) p.push('grade 要是 1～5 的整數（級）')
  if (!(isInt(e.dice) && e.dice >= 1 && e.dice <= 30)) p.push('dice 要是 1～30 的整數（傷害骰的顆數）')
  if (e.far !== undefined && !(isRecord(e.far) && isInt(e.far.beyond) && e.far.beyond >= 1 && isInt(e.far.dice) && e.far.dice >= 1 && e.far.dice <= 30)) p.push('far 要是 { beyond, dice }（距離超過 beyond 時改用的骰數）')
  if (!(DAMAGE_TYPES as readonly unknown[]).includes(e.type)) p.push(`type 只能是 ${DAMAGE_TYPES.join('、')}`)
  if (!(Array.isArray(e.range) && e.range.length === 2 && e.range.every((x) => isInt(x) && x >= 1 && x <= 9) && (e.range[0] as number) <= (e.range[1] as number))) p.push('range 要是 [近, 遠]（1～9 的整數，近不大於遠）')
  if (e.mag !== undefined && !(isInt(e.mag) && e.mag >= 1 && e.mag <= 20)) p.push('mag 要是 1～20 的整數（彈匣的格數；近戰不寫）')
  if (!(isNum(e.cover_mult) && e.cover_mult >= 0)) p.push('cover_mult 要是 0 以上的數字（打在遮蔽上的倍率）')
  if (e.traits !== undefined) {
    if (!Array.isArray(e.traits)) p.push('traits 要是特性的陣列')
    else for (const t of e.traits) if (!(MECH_WEAPON_TRAITS as readonly unknown[]).includes(t)) p.push(`traits：沒有「${String(t)}」這個特性（可以寫的：${MECH_WEAPON_TRAITS.join('、')}）`)
  }
  if (e.pierce !== undefined && !(isInt(e.pierce) && e.pierce >= 0 && e.pierce <= 9)) p.push('pierce 要是 0～9 的整數')
  if (e.ap !== undefined && !(isInt(e.ap) && e.ap >= 1 && e.ap <= 6)) p.push('ap 要是 1～6 的整數')
  if (e.price !== undefined && !(isNum(e.price) && e.price >= 0)) p.push('price 要是 0 以上的數字')
  if (e.legal !== undefined && !isText(e.legal)) p.push('legal 要是字串')
  return p
}

/** 一件機甲武器變成戰鬥裡的武器（W13：命中 ＝ mod(反應) ＋ 操縱 ＋ 武器修正；屬性 reflex、基本功 piloting；傷害骰照資料，不加體格）。id 重複的加 @序號。 */
export function toBattleWeapon(def: MechWeaponDef, u: Pick<BattleUnit, 'attrs' | 'skills'>, id: string): BattleWeapon {
  const traits = [...(def.traits ?? [])]
  if (traits.includes('push2') && !traits.includes('push')) traits.push('push')
  return {
    id, name: def.name, class: def.class, dice: def.dice, ...(def.far ? { far: { ...def.far } } : {}), flat: 0, type: def.type,
    range: [def.range[0], def.range[1]], pierce: def.pierce ?? (traits.includes('pierce') ? 2 : 0),
    hit: attrMod(u.attrs.reflex ?? 10) + (u.skills.piloting ?? 0), attr: 'reflex', skill: 'piloting',
    ...(def.mag ? { mag: { now: def.mag, max: def.mag } } : {}), coverMult: def.cover_mult, traits,
    ...(def.ap ? { ap: def.ap } : {}),
    ext: { mech_weapon: def.id },
  }
}

/** 沒有掛武器時的拳頭：照規則表的 fist（預設 2d6 物理，近戰、命中 mod(反應) ＋ 操縱）。 */
export function fistWeapon(rules: MechRules, u: Pick<BattleUnit, 'attrs' | 'skills'>): BattleWeapon {
  return {
    id: HULL_FIST_ID, name: '拳頭', class: 'melee', dice: rules.fist.dice, flat: 0, type: rules.fist.type, range: [1, 1], pierce: 0,
    hit: attrMod(u.attrs.reflex ?? 10) + (u.skills.piloting ?? 0), attr: 'reflex', skill: 'piloting', coverMult: 0, traits: ['melee'],
  }
}

// ---- 單位身上的資料慣例 ----

/** 單位身上 unit.ext.mech_ready（0021 第二節）：這一張只讀；誰寫是 M6-mech-enemy（敵方）與 M6-mech-own（己方）。 */
export interface MechReady {
  frame: string
  grade: number
  sync: number
  weapons?: string[]
  traits?: string[]
  durability_now?: number
  /** 負的上限修正 */
  max_cut?: number
  /** 輔助槽裡的零件類型（sensor 命中 +1、actuator 迴避 +1；power、neuron 走衍生數值 mech_turns_bonus、mech_backlash_pct；spirit_chip 器靈晶片每回合第一次換彈不花行動點、可以被駭；M6-mech-garage） */
  aux?: string[]
  /** 這一次啟動不算的招牌 id（己方：器靈訂閱沒付，spirit 不生效；M6 器靈訂閱，暫定） */
  mute?: string[]
  source: 'enemy' | 'own'
  ref?: string
}

/** 讀 unit.ext.mech_ready；格式不對（或沒有）回傳 null。 */
export function readyOf(u: Pick<BattleUnit, 'ext'>): MechReady | null {
  const r = u.ext.mech_ready
  if (!isRecord(r) || !isText(r.frame) || !isInt(r.grade) || r.grade < 1 || r.grade > 5 || !isInt(r.sync) || r.sync < 0) return null
  if (r.weapons !== undefined && !(Array.isArray(r.weapons) && r.weapons.every(isText))) return null
  if (r.durability_now !== undefined && !(isInt(r.durability_now) && r.durability_now >= 0)) return null
  if (r.max_cut !== undefined && !(isInt(r.max_cut) && r.max_cut <= 0)) return null
  return {
    frame: r.frame, grade: r.grade, sync: r.sync,
    ...(r.weapons ? { weapons: [...(r.weapons as string[])] } : {}),
    ...(Array.isArray(r.traits) ? { traits: r.traits.filter(isText) } : {}),
    ...(r.durability_now !== undefined ? { durability_now: r.durability_now } : {}),
    ...(r.max_cut !== undefined ? { max_cut: r.max_cut } : {}),
    ...(Array.isArray(r.aux) ? { aux: r.aux.filter(isText) } : {}),
    ...(Array.isArray(r.mute) ? { mute: r.mute.filter(isText) } : {}),
    source: r.source === 'own' ? 'own' : 'enemy',
    ...(isText(r.ref) ? { ref: r.ref } : {}),
  }
}

/** unit.ext.mech（這個功能自己的）：這一場的啟動、檔位、充能、停機、損毀與部位的狀態。 */
export interface MechExt {
  /** 這一場啟動過了（手動解除、時間到、損毀之後都不能再啟動） */
  used: boolean
  gear: SyncGear
  /** 最近一次換檔是第幾輪（每輪一次） */
  shifted_round?: number
  /** 主砲的充能：標出對面的哪相鄰兩格、第幾輪充的、拿的是哪一把 */
  charge?: { side: 'ally' | 'foe'; cells: [number, number]; round: number; weapon: string }
  /** 下來的時候剩的機體耐久（損毀是 0）；時間到、手動解除、損毀、退出都記 */
  left?: number
  /** 己方啟動時機體的基礎耐久上限（不含這一場才有的加值 mech_hull_battle；寫回算狀態用；ADR 0022 F2）。敵方不記 */
  base?: number
  /** 損毀時壞掉的那一件掛點武器 */
  broke?: string
  /** 部位：leg 是被打到的腿（要還原的行動點加值與還剩幾個自己的回合）；sensor 是感測頭（命中減到啟動結束或剩幾個回合）；link 是同步鏈路被打中的那一輪 */
  parts: { leg?: { ap: number; left: number }; sensor?: { left: number }; link?: number }
  /** 電磁（或同步鏈路被打中）讓回灌升一檔的那一輪；下一輪開始還原 */
  em?: number
  /** 停機時他已經開始過幾個自己的回合（u.uses.turns）：之後第一個自己的回合開始才恢復（發作當下那一回合不算） */
  stall?: number
  /** 器靈：這個回合已經用過「第一次換彈不花行動點」（turn.start 歸零；spirit.ts） */
  reloaded?: boolean
}

export function mechExt(u: Pick<BattleUnit, 'ext'>): MechExt | undefined {
  const m = u.ext.mech
  return isRecord(m) && typeof m.used === 'boolean' ? (m as unknown as MechExt) : undefined
}

/** 取（沒有就建）這個單位的 ext.mech。 */
export function ensureExt(u: Pick<BattleUnit, 'ext'>): MechExt {
  const cur = mechExt(u)
  if (cur) return cur
  const fresh: MechExt = { used: false, gear: 'standard', parts: {} }
  u.ext.mech = fresh as unknown as Record<string, unknown>
  return fresh
}

/** 這個單位現在穿著這個功能掛的機甲嗎。 */
export const isMech = (u: Pick<BattleUnit, 'hull'>): boolean => u.hull?.owner === OWNER

/** 現在的檔位（機體的 ext.gear；不認得的當標準）。 */
export function gearOf(u: Pick<BattleUnit, 'hull'>): SyncGear {
  const g = u.hull?.ext?.gear
  return isSyncGear(g) ? g : 'standard'
}

/** 機體的級（掛上時記在 hull.ext.grade）。 */
export const hullGrade = (u: Pick<BattleUnit, 'hull'>): number => {
  const g = u.hull?.ext?.grade
  return isInt(g) && g >= 1 && g <= 5 ? g : 1
}

export function frameOf(k: Pick<BattleKernel, 'content'>, id: string): MechFrame | undefined {
  return k.content.hasKind(FRAME_KIND) ? k.content.get<MechFrame>(FRAME_KIND, id) : undefined
}
/** 名字尾巴的等級記號（「回收者 I」）和這一台的等級相同時拿掉：句子自己會寫「（1 級）」，不重複，也不會和後面的中文黏在一起。 */
export function plainFrameName(frame: { name: string; grade: number }): string {
  const mark = ` ${['', 'I', 'II', 'III', 'IV', 'V'][frame.grade] ?? ''}`
  return mark.length > 1 && frame.name.endsWith(mark) ? frame.name.slice(0, -mark.length).trimEnd() : frame.name
}
/** 接在句子裡的機體名字（「回收者修滿了」）；清單上單獨列出來的用 frameName，留著等級記號分得出哪一台。 */
export function frameWord(k: Pick<BattleKernel, 'content'>, m: { frame: string }): string {
  const f = frameOf(k, m.frame)
  return f ? plainFrameName(f) : m.frame
}

export function weaponDefOf(k: Pick<BattleKernel, 'content'>, id: string): MechWeaponDef | undefined {
  return k.content.hasKind(WEAPON_KIND) ? k.content.get<MechWeaponDef>(WEAPON_KIND, id) : undefined
}

// ---- 數字 ----

/** 持續（回合）：'2+sync' 是 2 ＋ 同步，'2+sync+1' 是 3 ＋ 同步，整數就是整數。 */
export function durationOf(duration: string | number, sync: number): number {
  if (typeof duration === 'number') return duration
  return duration.split('+').reduce((s, t) => s + (t === 'sync' ? sync : Number(t)), 0)
}

/** 一個衍生數值對這個單位的加值（單位有角色、而且有人定義那個數值才算；敵人與沒有角色的單位是 0）。 */
export function statOf(view: Pick<BattleView, 'k' | 'state'>, u: Pick<BattleUnit, 'actor'>, id: string): number {
  if (!u.actor || !view.state.actors[u.actor] || !view.k.stats.hasStat(id)) return 0
  return view.k.stats.stat(view.state, u.actor, id)
}

/** 這個單位現在最高到幾檔（順位）：機師能開的（角色看同步與敏感度，沒有角色的看 mech_ready.sync），加修正 sync_cap。不含骨架的上限。 */
export function pilotCapIndex(view: BattleView, u: BattleUnit, ready: MechReady | null): number {
  const rule = syncRuleOf(view.k.content)
  let at = 0
  if (u.actor && view.state.actors[u.actor]) at = syncGearIndex(syncCapOf(view.k, view.state, u.actor))
  else SYNC_GEARS.forEach((g, i) => { if ((ready?.sync ?? 0) >= rule.gears[g].needSkill) at = i })
  return Math.max(0, Math.min(SYNC_GEARS.length - 1, at + sum(view.mods('sync_cap', u))))
}

/** 骨架的檔位上限（順位）：pilot-1 是比機師低一檔，寫了檔位就是那一檔，沒寫就是機師的。 */
export function frameCapIndex(frame: MechFrame, pilotCap: number): number {
  const cap = frame.sync_cap
  if (cap === 'pilot-1') return Math.max(0, pilotCap - 1)
  if (isSyncGear(cap)) return Math.min(pilotCap, syncGearIndex(cap))
  return pilotCap
}

/** 換到這一檔不行的原因，一條一個條件；空的就是換得到（機甲啟動中才有意義）。 */
export function gearBlocks(view: BattleView, u: BattleUnit, gear: SyncGear): string[] {
  if (!isSyncGear(gear)) return [`沒有「${String(gear)}」這一檔。`]
  const rule = syncRuleOf(view.k.content)
  const name = `${rule.gears[gear].name}檔`
  const ready = readyOf(u)
  const fid = typeof u.hull?.ext?.frame === 'string' ? u.hull.ext.frame : ready?.frame
  const frame = fid ? frameOf(view.k, fid) : undefined
  if (!u.hull) return ['機甲還沒有啟動。']
  if (isJammed(u)) return [JAM_REASON]
  if (gear === gearOf(u)) return [`已經是${name}了。`]
  const idx = syncGearIndex(gear)
  if (frame && frame.backlash[idx] === null) return [`這具機甲開不了${name}。`]
  const pilot = pilotCapIndex(view, u, ready)
  if (idx > pilot) {
    if (u.actor && view.state.actors[u.actor]) {
      const why = syncBlocks(view.k, view.state, u.actor, gear)
      if (why.length) return why
    } else {
      const need = rule.gears[gear].needSkill
      if ((ready?.sync ?? 0) < need) return [`${view.k.stats.skillName(rule.skill)}要 ${need} 級才能開${name}（現在 ${ready?.sync ?? 0} 級）。`]
    }
    return [`${name}現在開不了（目前最高到${rule.gears[SYNC_GEARS[pilot]!].name}檔）。`]
  }
  if (frame && idx > frameCapIndex(frame, pilot)) return [`${name}現在開不了（這具機甲的檔位上限比機師低一檔，最高到${rule.gears[SYNC_GEARS[frameCapIndex(frame, pilot)]!].name}檔）。`]
  return []
}

/** 淺檔時機甲的進階動作灰掉的原因（CORE_RULES 第 5 節：淺檔能做的事受限）；不是進階動作、或不在淺檔回傳 null。 */
export function advancedBlock(view: Pick<BattleView, 'k'>, u: BattleUnit, actionId: string): string | null {
  if (!isMech(u) || gearOf(u) !== 'shallow') return null
  return mechRules(view.k).advanced.includes(actionId) ? '淺檔：機甲的進階動作不能用。' : null
}

/**
 * 回灌的比例（0～1）：型號那一檔的 % ＋ 衍生數值 mech_backlash_pct ＋ 這一輪的電磁升檔，夾在 backlash_min～backlash_max，再除 100（W5）。
 * 全檔而且有全檔同步的 +1 行動點疊在機甲的行動點加值上時（full_ap 大於 0、型號有 ap_bonus）用 full_backlash。
 * 電磁升一檔：用高一檔的百分比（那一檔開不了的往下找最高的一檔），最多到 em_cap（預設 50%），但不低於本來的（本來就超過 50% 的不受影響）。
 */
export function backlashOf(view: Pick<BattleView, 'k' | 'state'>, u: BattleUnit, frame: MechFrame, gear: SyncGear, em: boolean): number {
  const rules = mechRules(view.k)
  const idx = syncGearIndex(gear)
  const at = (i: number): number | null => frame.backlash[i] ?? null
  // 這一檔開不了的型號（外接鏈路）沒有這個百分比：往下找最近的
  const down = (i: number): number => { for (let j = i; j >= 0; j--) { const v = at(j); if (v !== null) return v } return 0 }
  const stacked = gear === 'full' && rules.full_ap > 0 && frame.ap_bonus > 0
  let pct = stacked ? rules.full_backlash : down(idx)
  if (!stacked && em && rules.em_step > 0) {
    const stepped = down(Math.min(SYNC_GEARS.length - 1, idx + rules.em_step))
    pct = Math.max(pct, Math.min(stepped, rules.em_cap))
  }
  if (!stacked) pct += statOf(view, u, 'mech_backlash_pct')
  pct = Math.max(rules.backlash_min, Math.min(rules.backlash_max, pct))
  return Math.round(pct) / 100
}
