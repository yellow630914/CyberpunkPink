// L6 功能 npcs：生成素材的規則（npc_rule 的 names、looks、cyber 三段；NPC_SYSTEM 4.2、4.3、4.6、13.1～13.11；dev/work/NPC-GEN-1.md；dev/adr/0053）。
//
// - names：取名的權重（勢力先於區的機率、各性別從女名／男名／中性名抽的比例）、保留名、綽號的詞與規則。
// - cyber：4.6 節義體的列（件數、牌子、沉溺；「無橋」的列沒有橋）、自己做義體的勢力、部位的槽數。只有用 13.8 節寫法（職業列是物件）的名單才抽。
// - looks：13.10 的部位句子、13.11 的外露義體、獸化、年紀、鬍子，與風格的單品（LIFE 5.4）。
// 內建預設（DEFAULT_*）只有數字與結構，**文字表是空的**：沒載資料的測試與世界生成出來的人和以前一樣（沒有句子、沒有綽號）；
// 規則包 engine/data/rules/npc_rules.json 帶完整的詞庫（tools/import/npc_gen.py 由設計書產生）。
// 這裡不 import model.ts（model 匯入這裡的型別與預設），自己帶小工具。

import { isRecord, isSafeInt } from '../../core'

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isChance = (v: unknown): v is number => isNum(v) && v >= 0 && v <= 1
const isTexts = (v: unknown): v is string[] => Array.isArray(v) && v.every(isText)
const isRange = (v: unknown, lo = 0): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every((n) => isSafeInt(n) && n >= lo) && (v[0] as number) <= (v[1] as number)

/** 部位的順序（NPCS 1.2 節：身高與身材、體態、臉、髮、手、胸、腰、臀、腿、足）。 */
export const LOOK_PARTS = ['stature', 'posture', 'face', 'hair', 'hands', 'chest', 'waist', 'hips', 'legs', 'feet'] as const
export type LookPart = (typeof LOOK_PARTS)[number]
const FIGURE_KEYS = ['纖細', '勻稱', '豐腴'] as const
/** 取名的三份：女名 f（given_f）、男名 m（given_m）、中性名 n（given）。 */
export const NAME_BUCKETS = ['f', 'm', 'n'] as const
export type NameBucket = (typeof NAME_BUCKETS)[number]
const GENDER_IDS = ['female', 'male', 'femboy', 'trans_f', 'futa'] as const
/** 獸化的態度（DISTRICTS 第 2 節）。 */
export const BEAST_ATTITUDES = ['welcome', 'normal', 'hostile'] as const
export type BeastAttitude = (typeof BEAST_ATTITUDES)[number]
export const BEAST_SCHOOLS = ['mech', 'bio'] as const
export type BeastSchool = (typeof BEAST_SCHOOLS)[number]

// ---- names ----

export interface NickRules {
  /** 符合的人有綽號的機率（13.7：50%） */
  chance: number
  /** 這幾種身分類一律算（行者） */
  kinds: string[]
  /** 勢力的類（faction.class）是這幾種的人算「幫派的人」 */
  classes: string[]
  /** 那幾類裡不算幫派的勢力（GANGS 第 4 節：同人眾、女僕公會） */
  except: string[]
  /** 街頭用語、職業詞（各 40） */
  street: string[]
  job: string[]
  /** 職業詞 → 職業含這幾段字就算「對得上」（13.7：權重 ×match_mult）；規格沒給整張表，暫定 */
  match: Record<string, string[]>
  match_mult: number
}

export interface NameRules {
  /** 勢力有自己的池時，用勢力的池的機率（13.1：80%） */
  faction_chance: number
  /** 每種性別從女名、男名、中性名抽的比例（13.1） */
  gender: Record<string, Partial<Record<NameBucket, number>>>
  /** 保留名：全名或名（不含姓）是這幾個的不抽（固定 NPC 的單名；全名本來就在已用掉的名字裡） */
  reserved: string[]
  nick: NickRules
}

export const DEFAULT_NAME_RULES: NameRules = {
  faction_chance: 0.8,
  gender: {
    female: { f: 80, n: 20 },
    male: { m: 80, n: 20 },
    femboy: { f: 40, n: 40, m: 20 },
    trans_f: { f: 80, n: 20 },
    futa: { f: 80, n: 20 },
  },
  reserved: [],
  nick: { chance: 0.5, kinds: ['runner'], classes: ['street'], except: ['doujin', 'maids'], street: [], job: [], match: {}, match_mult: 3 },
}

// ---- cyber（4.6 節） ----

export interface CyberRow {
  /** 件數 */
  count: [number, number]
  /** 牌子的 id（和設計圖的 brand 同一套，就是做那一家義體的勢力 id；$faction：這個人的勢力在 makers 裡就用它，不然用 fallback_brand） */
  brands: string[]
  /** 沉溺的範圍；沒寫照 npc_rule.bridge.sink */
  sink?: [number, number]
  /** 沒有橋（野薔薇、素體教、黑泉的私兵）：沒有橋參數、沒有義體、沉溺 0 */
  bridgeless?: boolean
}

export interface CyberRules {
  rows: Record<string, CyberRow>
  /** 職業列沒寫義體列、或指定的職業不在表上時用的列 */
  default_row: string
  /** 自己做義體的勢力（社畜那一列的 $faction 用它自己的牌子） */
  makers: string[]
  fallback_brand: string
  /** 部位（核心 CYBER_SLOTS 去掉 bridge）的槽數：抽的權重，抽滿就不再抽 */
  slots: Record<string, number>
  /** 等級（規格的例子是 1～2；暫定） */
  grade: [number, number]
}

export const DEFAULT_CYBER_RULES: CyberRules = {
  rows: {
    一般街坊: { count: [0, 2], brands: ['orihime'], sink: [5, 20] },
    社畜: { count: [1, 3], brands: ['$faction'], sink: [10, 30] },
    '人偶、舞者': { count: [1, 3], brands: ['eden'], sink: [20, 40] },
    孤星連: { count: [2, 4], brands: ['starbelle'], sink: [20, 40] },
    無宿眾: { count: [4, 8], brands: ['chrome'], sink: [50, 95] },
    牆語者: { count: [1, 3], brands: ['whisper'], sink: [60, 130] },
    無橋: { count: [0, 0], brands: [], bridgeless: true },
  },
  default_row: '一般街坊',
  makers: ['hizakura', 'starbelle', 'kunlun', 'nectar', 'nightingale', 'kaleido', 'eden', 'blackspring', 'angel', 'orihime', 'netvigil', 'sweetheart'],
  fallback_brand: 'orihime',
  slots: { brain: 3, eye: 2, ear_throat: 2, torso: 3, skin: 2, arm: 4, leg: 4, intimate: 2 },
  grade: [1, 2],
}

// ---- looks（13.9～13.11） ----

export interface CyberView {
  /** 核心的部位（eye、ear_throat、arm、leg、torso…） */
  slot: string
  /** 句子裡的部位（左眼、喉嚨、右臂…） */
  part: string
  /** 句子裡的義體（義眼、義體喉、義肢…） */
  noun: string
  /** 放在哪一個部位的句子：預設換掉那一句；after 是接在那一句後面（耳與喉接在髮後面） */
  at: LookPart
  after?: boolean
}

export interface LookCyber {
  /** 「{他}的{部位}是{牌子}的{義體}，{外觀}。」 */
  template: string
  /** 最多寫幾句（4.3 節：挑看得見的寫成一句） */
  show: number
  /** 二手的外觀（任何牌子） */
  used: string
  used_chance: number
  /** 牌子 id → 句子裡的牌子（織女、緋櫻…） */
  names: Record<string, string>
  /** 牌子 id → 外觀（13.11 的表）；沒有外觀的牌子（崑崙、聖堂…）不寫成句子 */
  brands: Record<string, string>
  views: CyberView[]
}

export interface LookBeast {
  /** 區的態度 → 機率（歡迎 30%、普通 12%、找麻煩 4%） */
  chance: Record<BeastAttitude, number>
  /** 這些勢力一律獸化（野良） */
  always: string[]
  /** 機械派與生體派的權重 */
  schools: Record<BeastSchool, number>
  /** 系 → 情緒與動作（貓：不高興／往後貼平……） */
  lines: Record<string, { mood: string; move: string }>
  /** 模板：耳、裝了抑制器的耳（{註} 換成 locked_note 或空的）、櫻町的那一句、尾；派別的樣子（耳與尾各一份） */
  ear: string
  ear_locked: string
  locked_note: string
  locked_districts: string[]
  /** 機械耳裝了抑制器的機率（規格沒寫，暫定） */
  locked_chance: number
  tail: string
  mech: string
  mech_tail: string
  bio: string
  bio_tail: string
  colors: string[]
  /** 系 → 毛色 */
  furs: Record<string, string[]>
}

export interface StyleSet {
  wear: string[]
  shoes: string[]
  extras: string[]
}

export interface LookOutfit {
  /** 「{他}今天穿著{衣服}，腳上是{鞋}，{飾品}。」（風格的 wear、shoes、extras 都是寫好的片語） */
  template: string
  /** 隨身的東西（「{他}身上帶著{東西}。」） */
  carry: string
  /** [職業或身分含這幾段字, 東西]，由上而下第一個對上的 */
  carry_by_occupation: Array<[string[], string]>
  /** 勢力、職業、區都對不到風格時用的 */
  fallback_style: string
}

/** 身上最高的橋權級別（LEWD_SYSTEM 7.1：沒有、讀取、限制、管理；NPC_SYSTEM 13.11）。 */
export const BRIDGE_LEVELS = ['none', 'read', 'limit', 'manage'] as const
export type BridgeLevel = (typeof BRIDGE_LEVELS)[number]

/** 後頸的光紋（M7-engine-I Q9／DN7；NPC_SYSTEM 13.11「光紋的級別怎麼抽」，總指揮暫定）。 */
export interface LookContract {
  /** 身分欄裡有這幾個之一：一律管理級 */
  manage_status: string[]
  /** 身分（身分欄的第一個）→ [沒有, 讀取, 限制, 管理] 的權重；表上沒有的身分不抽 */
  by_status: Record<string, [number, number, number, number]>
  /** 管理級遮住的機率（寫貼布那一句） */
  cover_chance: number
  /** 句子：limit 限制級、manage 管理級、covered 遮住的管理級（{他}）；讀取級不寫 */
  lines: { limit: string; manage: string; covered: string }
}

export interface LookRules {
  /** 部位 → 身材帶 → 句子（胸那一項開頭是〔乳〕或〔平〕） */
  parts: Partial<Record<LookPart, Partial<Record<string, string[]>>>>
  /** 性別 → {他} 換成的字 */
  pronoun: Record<string, string>
  /** 性別 → 身高的範圍（公分；規格只寫「照身材與性別」，暫定） */
  height: Record<string, [number, number]>
  /** 抽〔平〕的性別（男、男娘）；其餘抽〔乳〕 */
  flat: string[]
  /** 男娘有胸（look.body.bust_size 不是平）時，從這幾個身材帶的〔乳〕裡找含 mark 的那一句（做過胸部的人） */
  implant: { mark: string; figures: string[] }
  /** 互斥的記號：一句寫了其中一種，之後的部位不再抽寫了同一種的句子 */
  marks: string[]
  age: { male_from: number; other_from: number; lines: string[] }
  beard: { chance: number; genders: string[]; lines: string[] }
  cyber: LookCyber
  beast: LookBeast
  styles: Record<string, StyleSet>
  style_by_faction: Record<string, string>
  /** [職業含這幾段字, 風格]，由上而下第一個對上的，先於勢力 */
  style_by_occupation: Array<[string[], string]>
  outfit: LookOutfit
  contract: LookContract
}

/** 內建預設：數字與結構，文字表空的（不生成句子）。 */
export const DEFAULT_LOOK_RULES: LookRules = {
  parts: {},
  pronoun: { female: '她', male: '他', femboy: '他', trans_f: '她', futa: '她' },
  height: { female: [150, 175], male: [165, 190], femboy: [158, 180], trans_f: [155, 180], futa: [155, 182] },
  flat: ['male', 'femboy'],
  implant: { mark: '做過', figures: ['勻稱', '纖細'] },
  marks: ['疤', '刺青', '痣'],
  age: { male_from: 35, other_from: 50, lines: [] },
  beard: { chance: 0.4, genders: ['male'], lines: [] },
  cyber: { template: '', show: 1, used: '', used_chance: 0.15, names: {}, brands: {}, views: [] },
  beast: {
    chance: { welcome: 0.3, normal: 0.12, hostile: 0.04 }, always: ['nora'], schools: { mech: 1, bio: 1 },
    lines: {}, ear: '', ear_locked: '', locked_note: '', locked_districts: [], locked_chance: 0.2, tail: '', mech: '', mech_tail: '', bio: '', bio_tail: '', colors: [], furs: {},
  },
  styles: {},
  style_by_faction: {},
  style_by_occupation: [],
  outfit: { template: '', carry: '', carry_by_occupation: [], fallback_style: '' },
  contract: {
    manage_status: ['契約人'],
    by_status: {
      契約人: [0, 0, 0, 100], 社員: [0, 80, 20, 0], 社員的眷屬: [0, 80, 20, 0], 派遣: [10, 60, 30, 0], 市民: [20, 60, 20, 0], 市民的服務業: [20, 60, 20, 0],
      自己做的: [40, 45, 15, 0], 無籍: [60, 25, 15, 0], 無籍的零工: [60, 25, 15, 0],
    },
    cover_chance: 0.25,
    lines: { limit: '', manage: '', covered: '' },
  },
}

/**
 * 規則表裡的文字表（路徑）：內建預設是空的，規則包 engine/data/rules/npc_rules.json 帶完整的詞庫。
 * M2-data-rules 逐格比對「資料＝預設」時跳過這幾格；它們的出處由 NPC-GEN-1 的資料測試驗（轉換器產生的與手寫的對照）。
 */
export const NPC_TEXT_TABLES: readonly string[] = [
  'names.reserved', 'names.nick.street', 'names.nick.job', 'names.nick.match',
  'looks.parts', 'looks.age.lines', 'looks.beard.lines',
  'looks.cyber.template', 'looks.cyber.used', 'looks.cyber.names', 'looks.cyber.brands', 'looks.cyber.views',
  'looks.beast.lines', 'looks.beast.ear', 'looks.beast.ear_locked', 'looks.beast.locked_note', 'looks.beast.locked_districts', 'looks.beast.tail',
  'looks.beast.mech', 'looks.beast.mech_tail', 'looks.beast.bio', 'looks.beast.bio_tail', 'looks.beast.colors', 'looks.beast.furs',
  'looks.styles', 'looks.style_by_faction', 'looks.style_by_occupation', 'looks.outfit', 'looks.contract.lines',
]

// ---- 格式 ----

const keysOnly = (o: Record<string, unknown>, at: string, keys: readonly string[]): string[] => Object.keys(o).filter((k) => !keys.includes(k)).map((k) => `${at}.${k}：沒有這個欄位（可以寫：${keys.join('、')}）`)

export function nameRuleProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['names 要是物件']
  const p = keysOnly(v, 'names', ['faction_chance', 'gender', 'reserved', 'nick'])
  if (v.faction_chance !== undefined && !isChance(v.faction_chance)) p.push('names.faction_chance 要是 0～1 的數字')
  if (v.gender !== undefined) {
    if (!isRecord(v.gender)) p.push('names.gender 要是 { 性別: { f?, m?, n? } }')
    else for (const [g, b] of Object.entries(v.gender)) {
      if (!(GENDER_IDS as readonly string[]).includes(g)) p.push(`names.gender.${g}：性別只有 ${GENDER_IDS.join('、')}`)
      else if (!(isRecord(b) && Object.entries(b).every(([k, w]) => (NAME_BUCKETS as readonly string[]).includes(k) && isNum(w) && w >= 0))) p.push(`names.gender.${g} 要是 { f?, m?, n? }（女名、男名、中性名的權重，0 以上）`)
    }
  }
  if (v.reserved !== undefined && !isTexts(v.reserved)) p.push('names.reserved 要是名字的陣列')
  if (v.nick !== undefined) {
    const n = v.nick
    if (!isRecord(n)) p.push('names.nick 要是物件')
    else {
      p.push(...keysOnly(n, 'names.nick', ['chance', 'kinds', 'classes', 'except', 'street', 'job', 'match', 'match_mult']))
      if (n.chance !== undefined && !isChance(n.chance)) p.push('names.nick.chance 要是 0～1 的數字')
      for (const f of ['kinds', 'classes', 'except', 'street', 'job']) if (n[f] !== undefined && !isTexts(n[f])) p.push(`names.nick.${f} 要是字串的陣列`)
      if (n.match !== undefined && !(isRecord(n.match) && Object.values(n.match).every(isTexts))) p.push('names.nick.match 要是 { 職業詞: [職業裡的字] }')
      if (n.match_mult !== undefined && !(isNum(n.match_mult) && n.match_mult >= 1)) p.push('names.nick.match_mult 要是 1 以上的數字')
    }
  }
  return p
}

export function cyberRuleProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['cyber 要是物件']
  const p = keysOnly(v, 'cyber', ['rows', 'default_row', 'makers', 'fallback_brand', 'slots', 'grade'])
  if (v.rows !== undefined) {
    if (!isRecord(v.rows)) p.push('cyber.rows 要是 { 列名: { count, brands, sink?, bridgeless? } }')
    else for (const [name, r] of Object.entries(v.rows)) {
      const at = `cyber.rows.${name}`
      if (!isRecord(r)) { p.push(`${at} 要是物件`); continue }
      p.push(...keysOnly(r, at, ['count', 'brands', 'sink', 'bridgeless']))
      if (!isRange(r.count)) p.push(`${at}.count 要是 [最少, 最多] 件`)
      if (!(Array.isArray(r.brands) && r.brands.every(isText))) p.push(`${at}.brands 要是牌子的陣列（可以空的）`)
      if (r.sink !== undefined && !isRange(r.sink)) p.push(`${at}.sink 要是 [最少, 最多]`)
      if (r.bridgeless !== undefined && typeof r.bridgeless !== 'boolean') p.push(`${at}.bridgeless 要是 true 或 false`)
    }
  }
  if (v.default_row !== undefined && !isText(v.default_row)) p.push('cyber.default_row 要是義體列的名字')
  else if (v.default_row !== undefined && isRecord(v.rows) && !(v.default_row in v.rows)) p.push(`cyber.default_row：${v.default_row} 不在 cyber.rows 裡`)
  if (v.makers !== undefined && !isTexts(v.makers)) p.push('cyber.makers 要是勢力 id 的陣列')
  if (v.fallback_brand !== undefined && !isText(v.fallback_brand)) p.push('cyber.fallback_brand 要是牌子的 id')
  if (v.slots !== undefined && !(isRecord(v.slots) && Object.values(v.slots).every((n) => isSafeInt(n) && n >= 0))) p.push('cyber.slots 要是 { 部位: 槽數（0 以上的整數） }')
  if (v.grade !== undefined && !isRange(v.grade, 1)) p.push('cyber.grade 要是 [最低, 最高]（1 以上）')
  return p
}

const isPairList = (v: unknown): v is Array<[string[], string]> => Array.isArray(v) && v.every((x) => Array.isArray(x) && x.length === 2 && isTexts(x[0]) && (x[0] as string[]).length > 0 && isText(x[1]))
const isTextMap = (v: unknown): boolean => isRecord(v) && Object.values(v).every((x) => typeof x === 'string')

export function lookRuleProblems(v: unknown): string[] {
  if (!isRecord(v)) return ['looks 要是物件']
  const p = keysOnly(v, 'looks', ['parts', 'pronoun', 'height', 'flat', 'implant', 'marks', 'age', 'beard', 'cyber', 'beast', 'styles', 'style_by_faction', 'style_by_occupation', 'outfit', 'contract'])
  if (v.parts !== undefined) {
    if (!isRecord(v.parts)) p.push('looks.parts 要是 { 部位: { 身材帶: [句子] } }')
    else for (const [part, byFig] of Object.entries(v.parts)) {
      if (!(LOOK_PARTS as readonly string[]).includes(part)) { p.push(`looks.parts.${part}：部位只有 ${LOOK_PARTS.join('、')}`); continue }
      if (!isRecord(byFig)) { p.push(`looks.parts.${part} 要是 { 身材帶: [句子] }`); continue }
      for (const [fig, list] of Object.entries(byFig)) {
        if (!(FIGURE_KEYS as readonly string[]).includes(fig)) p.push(`looks.parts.${part}.${fig}：身材帶只有 ${FIGURE_KEYS.join('、')}`)
        else if (!isTexts(list)) p.push(`looks.parts.${part}.${fig} 要是句子的陣列`)
      }
    }
  }
  if (v.pronoun !== undefined && !(isRecord(v.pronoun) && Object.values(v.pronoun).every(isText))) p.push('looks.pronoun 要是 { 性別: 字 }')
  if (v.height !== undefined && !(isRecord(v.height) && Object.values(v.height).every((r) => isRange(r, 100)))) p.push('looks.height 要是 { 性別: [最矮, 最高]（公分） }')
  for (const f of ['flat', 'marks']) if (v[f] !== undefined && !isTexts(v[f])) p.push(`looks.${f} 要是字串的陣列`)
  if (v.implant !== undefined && !(isRecord(v.implant) && (v.implant.mark === undefined || isText(v.implant.mark)) && (v.implant.figures === undefined || isTexts(v.implant.figures)))) p.push('looks.implant 要是 { mark, figures }')
  if (v.age !== undefined) {
    const a = v.age
    if (!(isRecord(a) && (a.male_from === undefined || (isSafeInt(a.male_from) && a.male_from >= 18)) && (a.other_from === undefined || (isSafeInt(a.other_from) && a.other_from >= 18)) && (a.lines === undefined || isTexts(a.lines)))) p.push('looks.age 要是 { male_from, other_from（18 以上的整數）, lines }')
  }
  if (v.beard !== undefined) {
    const b = v.beard
    if (!(isRecord(b) && (b.chance === undefined || isChance(b.chance)) && (b.genders === undefined || isTexts(b.genders)) && (b.lines === undefined || isTexts(b.lines)))) p.push('looks.beard 要是 { chance（0～1）, genders, lines }')
  }
  if (v.cyber !== undefined) {
    const c = v.cyber
    if (!isRecord(c)) p.push('looks.cyber 要是物件')
    else {
      p.push(...keysOnly(c, 'looks.cyber', ['template', 'show', 'used', 'used_chance', 'names', 'brands', 'views']))
      for (const f of ['template', 'used']) if (c[f] !== undefined && typeof c[f] !== 'string') p.push(`looks.cyber.${f} 要是字串`)
      if (c.show !== undefined && !(isSafeInt(c.show) && c.show >= 0)) p.push('looks.cyber.show 要是 0 以上的整數')
      if (c.used_chance !== undefined && !isChance(c.used_chance)) p.push('looks.cyber.used_chance 要是 0～1 的數字')
      if (c.names !== undefined && !isTextMap(c.names)) p.push('looks.cyber.names 要是 { 牌子 id: 句子裡的牌子 }')
      if (c.brands !== undefined && !isTextMap(c.brands)) p.push('looks.cyber.brands 要是 { 牌子 id: 外觀 }')
      if (c.views !== undefined && !(Array.isArray(c.views) && c.views.every((x) => isRecord(x) && isText(x.slot) && isText(x.part) && isText(x.noun) && (LOOK_PARTS as readonly unknown[]).includes(x.at) && (x.after === undefined || typeof x.after === 'boolean')))) p.push(`looks.cyber.views 要是 [{ slot, part, noun, at（${LOOK_PARTS.join('、')}）, after? }]`)
    }
  }
  if (v.beast !== undefined) {
    const b = v.beast
    if (!isRecord(b)) p.push('looks.beast 要是物件')
    else {
      p.push(...keysOnly(b, 'looks.beast', ['chance', 'always', 'schools', 'lines', 'ear', 'ear_locked', 'locked_note', 'locked_districts', 'locked_chance', 'tail', 'mech', 'mech_tail', 'bio', 'bio_tail', 'colors', 'furs']))
      if (b.chance !== undefined && !(isRecord(b.chance) && Object.entries(b.chance).every(([a, x]) => (BEAST_ATTITUDES as readonly string[]).includes(a) && isChance(x)))) p.push(`looks.beast.chance 要是 { ${BEAST_ATTITUDES.join('、')}: 0～1 }`)
      if (b.schools !== undefined && !(isRecord(b.schools) && Object.entries(b.schools).every(([s, x]) => (BEAST_SCHOOLS as readonly string[]).includes(s) && isNum(x) && x >= 0))) p.push('looks.beast.schools 要是 { mech, bio } 的權重')
      for (const f of ['always', 'locked_districts', 'colors']) if (b[f] !== undefined && !(Array.isArray(b[f]) && (b[f] as unknown[]).every(isText))) p.push(`looks.beast.${f} 要是字串的陣列`)
      for (const f of ['ear', 'ear_locked', 'locked_note', 'tail', 'mech', 'mech_tail', 'bio', 'bio_tail']) if (b[f] !== undefined && typeof b[f] !== 'string') p.push(`looks.beast.${f} 要是字串`)
      if (b.locked_chance !== undefined && !isChance(b.locked_chance)) p.push('looks.beast.locked_chance 要是 0～1 的數字')
      if (b.lines !== undefined && !(isRecord(b.lines) && Object.values(b.lines).every((x) => isRecord(x) && isText(x.mood) && isText(x.move)))) p.push('looks.beast.lines 要是 { 系: { mood, move } }')
      if (b.furs !== undefined && !(isRecord(b.furs) && Object.values(b.furs).every(isTexts))) p.push('looks.beast.furs 要是 { 系: [毛色] }')
    }
  }
  if (v.styles !== undefined) {
    if (!isRecord(v.styles)) p.push('looks.styles 要是 { 風格: { wear, shoes, extras } }')
    else for (const [s, set] of Object.entries(v.styles)) if (!(isRecord(set) && (['wear', 'shoes', 'extras'] as const).every((f) => isTexts(set[f]) && (set[f] as string[]).length > 0) && Object.keys(set).every((f) => ['wear', 'shoes', 'extras'].includes(f)))) p.push(`looks.styles.${s} 要是 { wear, shoes, extras }（各至少一個片語）`)
  }
  if (v.style_by_faction !== undefined && !(isRecord(v.style_by_faction) && Object.values(v.style_by_faction).every(isText))) p.push('looks.style_by_faction 要是 { 勢力 id: 風格 }')
  if (v.style_by_occupation !== undefined && !isPairList(v.style_by_occupation)) p.push('looks.style_by_occupation 要是 [[職業裡的字], 風格] 的陣列')
  if (v.outfit !== undefined) {
    const o = v.outfit
    if (!isRecord(o)) p.push('looks.outfit 要是物件')
    else {
      p.push(...keysOnly(o, 'looks.outfit', ['template', 'carry', 'carry_by_occupation', 'fallback_style']))
      for (const f of ['template', 'carry', 'fallback_style']) if (o[f] !== undefined && typeof o[f] !== 'string') p.push(`looks.outfit.${f} 要是字串`)
      if (o.carry_by_occupation !== undefined && !isPairList(o.carry_by_occupation)) p.push('looks.outfit.carry_by_occupation 要是 [[職業裡的字], 東西] 的陣列')
    }
  }
  if (v.contract !== undefined) {
    const c = v.contract
    if (!isRecord(c)) p.push('looks.contract 要是物件')
    else {
      p.push(...keysOnly(c, 'looks.contract', ['manage_status', 'by_status', 'cover_chance', 'lines']))
      if (c.manage_status !== undefined && !isTexts(c.manage_status)) p.push('looks.contract.manage_status 要是身分的陣列')
      if (c.by_status !== undefined && !(isRecord(c.by_status) && Object.values(c.by_status).every((w) => Array.isArray(w) && w.length === BRIDGE_LEVELS.length && w.every((x) => isNum(x) && x >= 0))))
        p.push(`looks.contract.by_status 要是 { 身分: [${BRIDGE_LEVELS.join('、')}] 的權重 }`)
      if (c.cover_chance !== undefined && !isChance(c.cover_chance)) p.push('looks.contract.cover_chance 要是 0～1 的數字')
      if (c.lines !== undefined) {
        if (!isRecord(c.lines)) p.push('looks.contract.lines 要是 { limit, manage, covered }')
        else {
          p.push(...keysOnly(c.lines, 'looks.contract.lines', ['limit', 'manage', 'covered']))
          for (const f of ['limit', 'manage', 'covered']) if (c.lines[f] !== undefined && typeof c.lines[f] !== 'string') p.push(`looks.contract.lines.${f} 要是字串`)
        }
      }
    }
  }
  return p
}
