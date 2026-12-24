// L6 功能 npcs：生成一個人、建一區的名單（NPC_SYSTEM 3.1～3.3、4.1～4.7、13.1～13.11）。純函式，不改狀態。
//
// 全部用固定的亂數：存檔種子＋區＋名單序號（臨時生成的人是種子＋區＋事件與代號），重新整理不會變，加人不會改到前面的人。
// 步驟照 4.1 節的順序：身分類、勢力與職業、性別、年齡、警覺與財富、屬性與性格、傾向、橋參數與沉溺、基本功、路數（行者）、出沒表，名字最後。
// 名字與素材都是內容（npc_gen、name_pool、npc_rule）；AI 寫的部分（4.8）不在這裡。
//
// NPC-GEN-1（dev/adr/0053）：
//   - 名字照性別抽（genName.ts），勢力有自己的池時先用勢力的池；這一區的 npc_gen.gender 蓋掉 npc_rule.gender 的那幾格（篩選關掉的照樣是 0，其餘照比例重新分配）。
//     舊的池（只有 given、沒有 factions）抽數和以前一樣。
//   - 名單是 13.8 寫法（職業列是物件，見 isStructured）時：先照身分類抽職業列，再照那一列的勢力欄（沒寫照這一區街坊或行者的那一行）抽勢力；
//     橋與沉溺照那一列的義體列（4.6）；另外抽身分、義體（自己的一條亂數 npcs/gen/cyber）、綽號與叫法（名字之後）、
//     外貌的句子與風格（自己的一條亂數 npcs/gen/look；規則表有 looks.parts 時才寫）。舊的寫法（[名字, 權重]）一樣都不抽，生成的人和以前一模一樣。

import type { AttrId, Change, GameState, GameTime, Kernel } from '../../core'
import { ATTR_IDS, BODY_FIELDS, BODY_GRADED, Rng, bodyIndex, contentAllowed, hash32, isBodyField, weekNumberOf } from '../../core'
import type { Axis, BridgeParam, GenEntry, Haunt, Look, Npc, NpcKind, NpcRules, OccupationRow, PathRow, TagState } from './model'
import { AXES, BRIDGE_PARAMS, GENDERS, GENDER_TAG, GEN_KIND, NPC_KIND, TAG_STATES, normalizeHaunt, npcRules, occupationRowOf, readNpcs } from './model'
import type { CyberRow } from './genRules'
import { drawCall, drawName } from './genName'
import type { CyberPiece } from './genLook'
import { bridgeMarkLine, drawBridgeLevel, drawCyberware, drawLookText, outfitLine } from './genLook'

type Cx = Pick<Kernel, 'content'>

/** 這一區的名單規則（npc_gen 每區一筆）。 */
export const genEntryOf = (k: Cx, district: string): GenEntry | undefined => k.content.list<GenEntry>(GEN_KIND).find((g) => g.district === district)

/** 13.8 的寫法：職業列至少有一列是物件（{ name, weight, kind, factions, cyber, status }）。這種名單才抽身分、義體、綽號與外貌的句子。 */
export const isStructured = (entry: GenEntry | undefined): boolean => entry !== undefined && entry.occupations.some((r) => !Array.isArray(r))

const pad = (n: number): string => String(n).padStart(4, '0')
/** 生成的人的 id：gen_<區>_<序號>。 */
export const genId = (district: string, index: number): string => `gen_${district}_${pad(index)}`

const between = (rng: Rng, r: [number, number]): number => rng.int(r[0], r[1])

/** 一組「不重複」的抽選：照權重抽 count 個互不相同的。 */
function pickDistinct<T>(rng: Rng, items: readonly T[], count: number, weight: (t: T) => number): T[] {
  const pool = [...items]
  const out: T[] = []
  while (out.length < count && pool.some((x) => weight(x) > 0)) {
    const one = rng.weighted(pool, weight)
    out.push(one)
    pool.splice(pool.indexOf(one), 1)
  }
  return out
}

// ---- 身材帶與身體細節（M6-body；NPC_SYSTEM 4.3、13.9、13.10 節；CHARACTER 1.2 節）----
// 生成時抽一個身材帶（纖細 30%、勻稱 45%、豐腴 25%，13.9 節），再照它抽 look.body：纖細偏小、勻稱偏中、豐腴偏大；臉的陽剛↔女性化照性別偏向（身體是 andro 偏中性）；
// 形狀類各格平均抽。用自己的一條固定亂數（存檔種子＋區＋名單序號），不碰生成其他部分的抽數：同一個種子同一個人抽到一樣的，加這一段也不改變以前生成的其他欄位。
// 欄位表在核心（core/types/body.ts；M7-ts-body）：NPC_BODY_FIELDS、NPC_BODY_GRADED 就是核心的 BODY_FIELDS、BODY_GRADED（同一個物件；順序就是級數）。
// 性別照「胸 × 性器官 × 臉」查表（CHARACTER 1.3；M7-ts-body B3）：抽出來的胸與臉要落在這個性別允許的格子裡（男：平胸、臉陽剛兩級；男娘：胸平或小；TS：胸中以上），
// 所以同一個種子生出來的人，身體和以前不同（生成過的人存在狀態裡，讀檔不重抽，舊存檔不受影響）。

/** 身體細節的欄位與可選值（順序就是級數）；就是核心的 BODY_FIELDS。 */
export const NPC_BODY_FIELDS: Readonly<Record<string, readonly string[]>> = BODY_FIELDS

/** 有級數的欄位：條件 look 的 min／max 只收這些；就是核心的 BODY_GRADED。 */
export const NPC_BODY_GRADED: readonly string[] = BODY_GRADED

/** 值在那一欄的第幾級（不在清單裡是 -1）。 */
export const npcBodyIndex = (field: string, value: unknown): number => (isBodyField(field) ? bodyIndex(field, value) : -1)

/** 身材帶與基本的機率（NPC_SYSTEM 13.9 節）。實際抽的權重讀 npc_rule.figure（勢力與職業的加權，figureWeights；M6-data-seams）。 */
export const FIGURES = [['纖細', 30], ['勻稱', 45], ['豐腴', 25]] as const
export type Figure = (typeof FIGURES)[number][0]

/**
 * 這個人的身材帶權重（照 FIGURES 的順序；權重 0 的帶拿掉）：基本權重 npc_rule.figure.weights，對上的加權（勢力是其中之一、或職業含其中一段字）照順序疊乘、排除的歸零。
 * 全部被排除時退回基本權重（不讓人生不出來）。沒有任何一條對上時和基本權重一模一樣，抽數也一樣（舊的存檔重生同一個人不變）。
 */
export function figureWeights(rules: Pick<NpcRules, 'figure'>, faction: string | undefined, occupation: string | undefined): Array<[Figure, number]> {
  const base = FIGURES.map(([band]): [Figure, number] => [band, rules.figure.weights[band] ?? 0])
  const out = base.map(([band, w]): [Figure, number] => [band, w])
  for (const m of rules.figure.mods) {
    const hit = (faction !== undefined && (m.factions ?? []).includes(faction)) || (occupation !== undefined && (m.occupations ?? []).some((o) => occupation.includes(o)))
    if (!hit) continue
    for (const row of out) {
      row[1] *= m.mult?.[row[0]] ?? 1
      if (m.exclude?.includes(row[0])) row[1] = 0
    }
  }
  const left = out.filter(([, w]) => w > 0)
  return left.length > 0 ? left : base.filter(([, w]) => w > 0)
}

/** 照身材帶，大小類欄位的中心在級數範圍（0～1）的哪裡。 */
const FIGURE_CENTER: Record<Figure, number> = { 纖細: 0.15, 勻稱: 0.5, 豐腴: 0.85 }
/** 跟著身材帶走的有級數欄位；其餘有級數的（足弓、手指、臉的氣質）不看身材帶。 */
const FIGURE_FIELDS = ['bust_size', 'waist_size', 'hip_size', 'thigh_size', 'thigh_tone', 'foot_size', 'hand_size'] as const
/** 臉的陽剛↔女性化的中心：照性別；身體是 andro 一律偏中性。 */
const FACE_CENTER: Record<string, number> = { male: 0.1, female: 0.9, femboy: 0.75, trans_f: 0.8, futa: 0.8 }
/** 男娘的胸有這個機率照身材抽（做過胸部的人，13.9 節寫 30%）；其餘是「平」。 */
const FEMBOY_BUST_CHANCE = 0.3
const SPREAD = 0.22

/** 在 n 個級數裡抽一格：以 center（0～1）為中心的鐘形權重，所以大多落在中心附近、偶爾偏遠。 */
function drawGrade(rng: Rng, n: number, center: number): number {
  const idx = Array.from({ length: n }, (_, i) => i)
  return rng.weighted(idx, (i) => Math.exp(-(((n === 1 ? 0 : i / (n - 1)) - center) ** 2) / (2 * SPREAD ** 2)) + 0.002)
}

/** 在清單裡從 start 起的 len 個級數裡抽一格（鐘形權重，中心 center 是 0～1 在這一段裡的位置）。 */
const drawIn = (rng: Rng, start: number, len: number, center: number): number => start + drawGrade(rng, len, center)

/** 把原本的中心（0～1，對整張清單 n 級）換算到從 start 起 len 級的那一段裡，夾在 0～1。 */
const segmentCenter = (center: number, n: number, start: number, len: number): number => Math.min(1, Math.max(0, len === 1 ? 0 : (center * (n - 1) - start) / (len - 1)))

/**
 * 抽一組 look.body（十四個欄位，照 NPC_BODY_FIELDS 的順序，所以抽數固定）。
 * 胸與臉落在性別查表允許的格子裡（M7-ts-body B3；GENDER_BUST_TS_FROM、GENDER_FACE_MALE_UPTO）：
 *   胸：男「平」（不抽）；男娘 30%「小」、其餘「平」；TS 只在「中」以上抽（照身材帶）；女、扶他不限。
 *   臉：男只在「陽剛」「偏陽剛」；男娘平胸時只在「中性」以上；其餘不限（andro 偏中性）。
 */
export function drawLookBody(rng: Rng, gender: string, body: string, figure: Figure): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [field, list] of Object.entries(NPC_BODY_FIELDS)) {
    const n = list.length
    let at: number
    if (field === 'bust_size') {
      if (gender === 'male') at = 0
      else if (gender === 'femboy') at = rng.chance(FEMBOY_BUST_CHANCE) ? 1 : 0
      else if (gender === 'trans_f') at = drawIn(rng, 2, n - 2, FIGURE_CENTER[figure])
      else at = drawGrade(rng, n, FIGURE_CENTER[figure])
    } else if ((FIGURE_FIELDS as readonly string[]).includes(field)) at = drawGrade(rng, n, FIGURE_CENTER[figure])
    else if (field === 'face_gender') {
      const center = body === 'andro' ? 0.5 : (FACE_CENTER[gender] ?? 0.5)
      if (gender === 'male') at = drawIn(rng, 0, 2, segmentCenter(center, n, 0, 2))
      else if (gender === 'femboy' && out.bust_size === '平') at = drawIn(rng, 2, n - 2, segmentCenter(center, n, 2, n - 2))
      else at = drawGrade(rng, n, center)
    } else if (field === 'foot_arch' || field === 'finger_length') at = drawGrade(rng, n, 0.5)
    else at = rng.int(0, n - 1)
    out[field] = list[at]!
  }
  return out
}

export interface GenOpts {
  /** 指定 id（臨時生成的人是 tmp_<n>_<角色>）；沒給是 gen_<區>_<序號> */
  id?: string
  kind?: NpcKind
  faction?: string
  /** 指定名字（不從池裡抽） */
  name?: string
  /** 已經用掉的名字（同一批裡不重複） */
  taken?: Set<string>
  /**
   * 以下四個是事件的登場角色指定的（cast 的 gen；M7-engine-A 第 3 節）。都沒給時抽法與以前一模一樣。
   * 只從這幾種性別抽（被內容篩選關掉的照舊不生；這幾種在 npc_rule 的權重是 0 的當 1）；全被關掉時當沒給。
   */
  genders?: readonly string[]
  /** 職業（不從這一區的職業表抽；那一次抽照樣消耗，其餘欄位和沒指定時一樣） */
  occupation?: string
  /** 財富至少這一級（0～5） */
  wealthMin?: number
  /** 年齡：固定或 [最少, 最多]；夾在 npc_rule.age 的範圍裡 */
  age?: number | readonly [number, number]
}

/**
 * 性別的權重：這一區的 npc_gen.gender 蓋掉 npc_rule.gender 的那幾格；被篩選關掉的是 0（加權抽自然照比例分給其餘的）；
 * 指定了幾種性別時只留那幾種（權重 0 的當 1），全被關掉時照沒指定。
 */
export function genderWeights(rules: Pick<NpcRules, 'gender'>, state: Pick<GameState, 'rules'>, only: readonly string[] | undefined, entry?: Pick<GenEntry, 'gender'>): number[] {
  const base = GENDERS.map((g) => (contentAllowed(state.rules, GENDER_TAG[g]) ? (entry?.gender?.[g] ?? rules.gender[g]) : 0))
  if (!only || only.length === 0) return base
  const picked = GENDERS.map((g, i) => (only.includes(g) && contentAllowed(state.rules, GENDER_TAG[g]) ? Math.max(base[i]!, 0) || 1 : 0))
  return picked.some((w) => w > 0) ? picked : base
}

/** 財富至少 min 級：低於它的權重是 0；全是 0 時就是那一級（夾在表的長度裡）。 */
function wealthAtLeast(rng: Rng, rules: NpcRules, min: number): number {
  const rows = rules.wealth.map((w, i) => [i, i >= min ? w : 0] as const)
  return rows.some((r) => r[1] > 0) ? rng.weighted(rows, (x) => x[1])[0] : Math.min(Math.max(0, min), rules.wealth.length - 1)
}

/** 指定的年齡：夾在 npc_rule.age 的範圍裡；給範圍時，照常抽到的落在範圍裡就用它，不然在範圍裡平均抽。 */
function ageWithin(rng: Rng, rules: NpcRules, drawn: number, want: number | readonly [number, number]): number {
  const clamp = (n: number): number => Math.min(Math.max(Math.round(n), rules.age.min), rules.age.max)
  if (typeof want === 'number') return clamp(want)
  const lo = clamp(Math.min(want[0], want[1]))
  const hi = clamp(Math.max(want[0], want[1]))
  return drawn >= lo && drawn <= hi ? drawn : rng.int(lo, hi)
}

/** 這一區的等級落在難度的哪一段（NPC_SYSTEM 4.7 節：低、中、高）。沒有等級的區當低。 */
function band(k: Cx, rules: NpcRules, district: string): 'low' | 'mid' | 'high' {
  const g = k.content.get('district', district)?.grade
  const grade = typeof g === 'number' ? g : 1
  return grade >= rules.paths.high_from ? 'high' : grade >= rules.paths.mid_from ? 'mid' : 'low'
}

/** 13.8 的職業列：這一類（街坊或行者）的列；事件指定了勢力時，先留勢力欄寫了它或沒寫勢力欄的列。都沒有就用全部。 */
function rowsFor(entry: GenEntry, kind: NpcKind, faction: string | undefined): OccupationRow[] {
  const all = entry.occupations.map(occupationRowOf)
  const mine = all.filter((r) => r.kind === undefined || r.kind === kind)
  const list = mine.length > 0 ? mine : all
  if (faction === undefined) return list
  const fit = list.filter((r) => !r.factions || r.factions.some(([f]) => f === faction))
  return fit.length > 0 ? fit : list
}

/**
 * 生成一個人（key 是名單序號或臨時的代號，決定亂數）。沒有這一區的 npc_gen 也生得出來（沒有勢力、職業與名字的素材）；
 * 內容篩選把五種性別全關掉時生不出來，回傳 null。
 */
export function generateNpc(k: Cx, state: Pick<GameState, 'rng' | 'rules' | 'ext'>, district: string, key: number | string, opts: GenOpts = {}): Npc | null {
  const rules = npcRules(k)
  const entry = genEntryOf(k, district)
  const rng = new Rng(hash32(state.rng.seed, 'npcs/gen', district, key))
  const id = opts.id ?? genId(district, typeof key === 'number' ? key : 0)

  // 1 身分類（臨時生成時指定；名單裡的由 buildRoster 照人數指定）
  const kind: NpcKind = opts.kind ?? 'citizen'
  // 2 勢力與職業
  const sEntry = isStructured(entry) ? entry : undefined
  const structured = sEntry !== undefined
  let faction = opts.faction
  let occupation: string | undefined
  /** 13.8 寫法：這個人的職業列（指定的職業在表上時是那一列） */
  let row: OccupationRow | undefined
  if (sEntry) {
    // 先抽職業列，再照那一列的勢力欄（沒寫的照這一區街坊或行者的那一行）抽勢力
    const rows = rowsFor(sEntry, kind, opts.faction)
    const drawn = rows.length > 0 ? rng.weighted(rows, (r) => r.weight) : undefined
    if (faction === undefined) {
      const table = drawn?.factions ?? (kind === 'runner' ? (sEntry.runner_factions ?? sEntry.factions) : sEntry.factions)
      if (table.length > 0) {
        const f = rng.weighted(table, (x) => x[1])[0]
        faction = f === 'none' ? undefined : f
      }
    }
    occupation = opts.occupation ?? drawn?.name
    row = opts.occupation !== undefined ? sEntry.occupations.map(occupationRowOf).find((r) => r.name === opts.occupation) : drawn
  } else {
    if (faction === undefined && entry && entry.factions.length > 0) {
      const f = rng.weighted(entry.factions, (x) => x[1])[0]
      faction = f === 'none' ? undefined : f
    }
    const drawnJob = entry && entry.occupations.length > 0 ? occupationRowOf(rng.weighted(entry.occupations, (x) => occupationRowOf(x).weight)).name : undefined
    occupation = opts.occupation ?? drawnJob
  }
  // 指定了 none（沒有勢力的俘虜、目標不是勢力的委託）：就是沒有勢力，不抽、也不把 none 記成他的勢力（fix-v014 L3）
  if (faction === 'none') faction = undefined
  // 3 性別（這一區的比例；內容篩選關掉的對象性別不生成；事件指定的幾種只從裡面抽）、體型、年齡
  const weights = genderWeights(rules, state, opts.genders, entry)
  if (weights.every((w) => w <= 0)) return null
  const gender = rng.weighted(GENDERS.map((g, i) => [g, weights[i]!] as const), (x) => x[1])[0]
  const body = rng.chance(rules.andro_chance) ? 'andro' : gender === 'male' ? 'masc' : 'fem'
  const band7 = kind === 'runner' ? rules.age.runner : rules.age.main
  const drawnAge = rng.chance(rules.age.main_chance) ? between(rng, band7) : rng.int(rules.age.min, rules.age.max)
  const age = opts.age !== undefined ? ageWithin(rng, rules, drawnAge, opts.age) : drawnAge
  // 10 警覺與財富（事件指定的財富下限：低於它的權重是 0；全是 0 時就是那一級）
  const guard = between(rng, rules.guard)
  const wealth = opts.wealthMin === undefined ? rng.weighted(rules.wealth.map((w, i) => [i, w] as const), (x) => x[1])[0] : wealthAtLeast(rng, rules, opts.wealthMin)
  // 5 屬性與性格
  const attrPool = rules.persona.attrs
  const personaAttrs = attrPool.length > 0 ? pickDistinct(rng, attrPool, Math.min(between(rng, rules.persona.attr_count), attrPool.length), () => 1) : []
  const quadrants = rules.persona.quadrants.filter((q) => q.length > 0).map((q) => rng.pick(q))
  // 6 傾向：每條軸 0～1 個標籤；所屬勢力的文化分支加權；內容篩選關掉的標籤不抽
  const tags = k.content.list('tendency_tag').filter((t) => typeof t.axis === 'string' && contentAllowed(state.rules, t.id))
  const axes = { relation: 0, sense: 0, body: 0, costume: 0 } as Record<Axis, number>
  const tendTags: Record<string, TagState> = {}
  const culture = faction !== undefined ? rules.tendency.culture[faction] : undefined
  for (const axis of AXES) {
    const pool = tags.filter((t) => t.axis === axis)
    if (pool.length > 0 && rng.chance(rules.tendency.tag_chance)) {
      const tag = rng.weighted(pool, (t) => (t.id === culture ? rules.tendency.culture_mult : 1))
      const st = rng.weighted(TAG_STATES.map((s) => [s, rules.tendency.states[s]] as const), (x) => x[1])[0]
      tendTags[tag.id] = st
      axes[axis] = rng.int(st === 'deep' ? 2 : 1, rules.tendency.axis_max)
    } else if (rng.chance(0.25)) axes[axis] = 1
  }
  // 7 橋參數與沉溺（13.8 寫法：照職業列的義體列；「無橋」的列與 bridge.bridgeless 的勢力沒有橋，不另外擲 none_chance）
  const cyberRow: CyberRow | undefined = structured ? (rules.cyber.rows[row?.cyber ?? rules.cyber.default_row] ?? rules.cyber.rows[rules.cyber.default_row]) : undefined
  const factionBridgeless = faction !== undefined && rules.bridge.bridgeless.includes(faction)
  const bridgeless = structured ? cyberRow?.bridgeless === true || factionBridgeless : factionBridgeless || rng.chance(rules.bridge.none_chance)
  const bridge = bridgeless ? null : (Object.fromEntries(BRIDGE_PARAMS.map((b) => [b, between(rng, rules.bridge.range)])) as Record<BridgeParam, number>)
  const sink = bridge ? between(rng, cyberRow?.sink ?? rules.bridge.sink) : 0
  // 路數與階數（只有行者）：一條 60%、兩條 30%、三條 10%；階數照這一區的難度
  const paths: PathRow[] = []
  if (kind === 'runner') {
    const all = k.content.list('path').map((p) => p.id)
    const byFaction = faction !== undefined ? rules.paths.by_faction[faction] : undefined
    const table: Array<[string, number]> = byFaction ?? entry?.paths ?? all.map((p): [string, number] => [p, 1])
    const known = table.filter(([p]) => all.length === 0 || all.includes(p))
    const count = rng.weighted([1, 2, 3].map((n, i) => [n, rules.paths.counts[i]!] as const), (x) => x[1])[0]
    const picked = pickDistinct(rng, known, count, (x) => x[1])
    const tiers = rules.paths.tiers[band(k, rules, district)]
    picked.forEach(([path], i) => {
      const slot = (['main', 'sub', 'third'] as const)[i]!
      paths.push({ path, slot, tier: between(rng, tiers[slot]) })
    })
  }
  // 基本功（規格沒寫算法，暫定：從內容的基本功裡抽幾項，行者的等級最高到主職的階數）
  const attrs = Object.fromEntries(ATTR_IDS.map((a) => [a, between(rng, rules.stats.attr) + (kind === 'runner' ? rules.stats.runner_bonus : 0)])) as Record<AttrId, number>
  const skillIds = k.content.list('skill').map((s) => s.id)
  const skills: Record<string, number> = {}
  const top = Math.max(1, paths.find((p) => p.slot === 'main')?.tier ?? (kind === 'staff' ? 2 : 1))
  for (const s of pickDistinct(rng, skillIds, Math.min(between(rng, rules.stats.skills[kind]), skillIds.length), () => 1)) skills[s] = rng.int(1, top)
  // 出沒表：這一區模板裡挑幾筆（沒有模板就是這一區到處都有）
  const templates = (entry?.haunts ?? []).filter((h) => !h.kind || h.kind.includes(kind))
  const picks = templates.length > 0 ? pickDistinct(rng, templates, Math.min(rules.haunt_count, templates.length), (h) => h.weight ?? 1) : []
  const haunts: Haunt[] = picks.length > 0 ? picks.map(({ kind: _kind, ...h }) => normalizeHaunt(h as Record<string, unknown>, district)) : [{ district }]
  // 11 名字最後
  // 身材帶與身體細節：自己的一條亂數（不影響上面各項的抽數）
  const lookRng = new Rng(hash32(state.rng.seed, 'npcs/gen/body', district, key))
  // 身材帶：勢力與職業的加權讀 npc_rule.figure（M6-data-seams；NPC_SYSTEM 13.9 節）
  const figure = lookRng.weighted(figureWeights(rules, faction, occupation), (f) => f[1])[0]
  const lookBody = drawLookBody(lookRng, gender, body, figure)
  const taken = opts.taken ?? new Set<string>()
  const drawn = opts.name !== undefined ? null : drawName(k, { ...rules.names, tries: rules.name_tries }, rng, entry, gender, faction, taken)
  const name = opts.name ?? drawn?.name ?? `${kind === 'runner' ? '行者' : kind === 'staff' ? '職員' : '街坊'}${typeof key === 'number' ? key : ''}`
  taken.add(name)

  // 13.8 寫法才有的：綽號與叫法（名字之後，主亂數）、身分與義體（npcs/gen/cyber）、外貌的句子與風格（npcs/gen/look）
  let nick: string | undefined
  let status: string | undefined
  let cyberware: CyberPiece[] | undefined
  const look: Look = { figure, body: lookBody }
  if (structured) {
    nick = drawCall(k, rules.names, rng, { kind, faction, occupation, entry, drawn })
    const cy = new Rng(hash32(state.rng.seed, 'npcs/gen/cyber', district, key))
    status = row?.status && row.status.length > 0 ? cy.pick(row.status) : undefined
    cyberware = bridge && cyberRow ? drawCyberware(cy, rules.cyber, cyberRow, faction) : []
    const lr = new Rng(hash32(state.rng.seed, 'npcs/gen/look', district, key))
    let hairEnd: number | undefined
    if (Object.keys(rules.looks.parts).length > 0) {
      const t = drawLookText(lr, rules.looks, { gender, age, figure, body: lookBody, district, faction, occupation, entry, cyberware })
      look.parts = t.parts
      look.beast = t.beast
      if (t.style !== undefined) look.style = t.style
      hairEnd = t.hairEnd
    }
    // 後頸的光紋（M7-engine-I Q9／DN7；13.11）：有橋的人照身分欄抽身上最高的橋權級別，存在 look.bridge_level（給 AI 與事件看）；
    // 外貌那一條亂數、在句子都抽完之後才抽（前面的句子不變）；限制級、管理級寫一句，插在髮那一句後面。照他自己抽到的身分（沒有才看那一列的身分欄）
    const mark = bridge ? drawBridgeLevel(lr, rules.looks.contract, status !== undefined ? [status] : (row?.status ?? [])) : null
    if (mark) {
      look.bridge_level = mark.level
      if (mark.covered) look.mark_covered = true
      const line = look.parts ? bridgeMarkLine(rules.looks.contract, mark.level, mark.covered, { 他: rules.looks.pronoun[gender] ?? '他' }) : undefined
      if (line && look.parts) look.parts.splice(hairEnd ?? look.parts.length, 0, line)
    }
  }

  const home = { district, ...(haunts[0]?.block !== undefined ? { block: haunts[0].block } : {}) }
  return {
    id, name, ...(nick !== undefined ? { nick } : {}), kind, source: 'gen', age, gender, body,
    ...(faction !== undefined ? { faction } : {}), ...(occupation !== undefined ? { occupation } : {}), ...(status !== undefined ? { status } : {}),
    guard, wealth, home, haunts,
    persona: { attrs: personaAttrs, quadrants },
    tendencies: { axes, tags: tendTags },
    bridge, sink, paths, flags: [], attrs, skills, look,
    ...(cyberware !== undefined ? { cyberware } : {}),
  }
}

/**
 * 這一週的穿著（13.11：每週換一套）：照 look.style 從 npc_rule.looks.styles 抽，亂數是（存檔種子、人、第幾週），同一週看到的都一樣。
 * 沒有風格的人（固定 NPC、舊存檔、舊寫法的名單）回空字串。
 */
export function npcOutfit(k: Cx, state: Pick<GameState, 'rng' | 'time'>, npc: Pick<Npc, 'id' | 'gender' | 'occupation' | 'status' | 'look'>, at: GameTime = state.time): string {
  const style = typeof npc.look.style === 'string' ? npc.look.style : undefined
  if (style === undefined) return ''
  const rng = new Rng(hash32(state.rng.seed, 'npcs/outfit', npc.id, weekNumberOf(at)))
  return outfitLine(rng, npcRules(k).looks, { gender: npc.gender ?? '', style, ...(npc.occupation !== undefined ? { occupation: npc.occupation } : {}), ...(npc.status !== undefined ? { status: npc.status } : {}) })
}

/** 外貌的文字（13.9）：部位的句子連成一段、這一週的穿著另一段。沒有句子的人兩段都是空字串（畫面照舊用身體細節）。 */
export function npcLookText(k: Cx, state: Pick<GameState, 'rng' | 'time'>, npc: Pick<Npc, 'id' | 'gender' | 'occupation' | 'status' | 'look'>): { body: string; outfit: string } {
  const parts = Array.isArray(npc.look.parts) ? npc.look.parts.filter((x): x is string => typeof x === 'string') : []
  return { body: parts.join(''), outfit: parts.length > 0 ? npcOutfit(k, state, npc) : '' }
}

/** 一區的名單要有的人與他們的名字（已經用掉的）。 */
function usedNames(k: Cx, state: Pick<GameState, 'ext'>): Set<string> {
  const names = new Set<string>(k.content.list(NPC_KIND).map((e) => e.name as string))
  for (const n of Object.values(readNpcs(state).gen)) names.add(n.name)
  return names
}

/** 名字已經用掉的集合（生成臨時的人時用）。 */
export const takenNames = usedNames

/**
 * 建一區的名單（第一次走進這一區時）：固定 NPC 不佔名額（使用者 2026-12-09；ADR 0078 第三節）：名額全給生成的人，只扣掉名單建好之前就在名單上的生成的人。
 * 這一區沒有 npc_gen、也沒有固定 NPC 住在這裡，就不建（回傳 null）；已經建過的也是 null。
 */
export function planRoster(k: Cx, state: Pick<GameState, 'rng' | 'rules' | 'ext' | 'actors'>, district: string, fixed: Npc[]): Change | null {
  const s = readNpcs(state)
  const cur = s.rosters[district]
  if (cur?.built) return null
  const entry = genEntryOf(k, district)
  const extras = cur?.ids ?? []
  const keep = [...fixed.map((n) => n.id), ...extras.filter((id) => !fixed.some((n) => n.id === id))]
  if (!entry && keep.length === 0) return null

  // 已經在名單裡的生成的人佔掉的名額（先升格的臨時 NPC、搬進來的）；固定 NPC 不算
  const kindOf = (id: string): NpcKind | undefined => s.gen[id]?.kind
  const have = { citizen: 0, runner: 0, staff: 0 }
  for (const id of keep) {
    const kd = kindOf(id)
    if (kd) have[kd]++
  }
  const need = { citizen: Math.max(0, (entry?.citizens ?? 0) - have.citizen), runner: Math.max(0, (entry?.runners ?? 0) - have.runner) }

  const taken = usedNames(k, state)
  const gen: Npc[] = []
  let seq = s.seq[district] ?? 0
  for (const kind of ['citizen', 'runner'] as const) {
    for (let i = 0; i < need[kind]; i++) {
      seq++
      const n = generateNpc(k, state, district, seq, { kind, taken })
      if (!n) return buildChange(district, keep, gen, seq - 1)
      gen.push(n)
    }
  }
  return buildChange(district, keep, gen, seq)
}

const buildChange = (district: string, keep: string[], gen: Npc[], seq: number): Change => ({ op: 'npcs.roster', district, ids: [...keep, ...gen.map((n) => n.id)], gen, seq })
