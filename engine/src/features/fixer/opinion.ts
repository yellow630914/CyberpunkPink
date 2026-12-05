// L6 功能 fixer 的輿論面（M5-fixer-opinion）：模板的 opinion 欄、對手的強度、議題的分數、opinion_setup 的骨架、規則表、踩點的句子。
// 規格：COMMISSIONS 第 7 節（★ ◐ ○）、7.1 節、第 9 節（輿論面：議題模板 × 對手的公關強度）、第 11 節（stream_goals）；
//   COMMISSION_TEMPLATES「opinion_setup 的骨架」（對手的強度、開場、短戰的 rounds、op_major／op_minor／op_lost）；OPINION 3.2、5.1；DATA 6.3、9.1；dev/adr/0020 第六節。
//
// 這個檔只組骨架（議題的類型、分數、涉及的勢力、對手的 id 與強度、開場表），不生成具名的議題與對手；不 import 別的功能（opinion、commission），
// 也不 import 同一個功能裡的 model／gen（它們 import 這個檔）。副本那一邊的格式（opinion_setup、links 的 op_*、faces.opinion）照 features/commission 的資料檢查。

import type { ContentEntry, Kernel } from '../../core'
import { clone, isRecord, isSafeInt } from '../../core'

const RULE_KIND = 'fixer_rule'
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0
const intIn = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi

/** 議題的五種類型（opinion 的 topic_kind）；爆料與造勢是 ignite、滅火是 douse、洗白是 whitewash、抹黑是 smear、嫁禍是 frame。 */
export const OPINION_KINDS = ['ignite', 'smear', 'douse', 'whitewash', 'frame'] as const
export type OpinionKind = (typeof OPINION_KINDS)[number]
export const OPINION_KIND_NAME: Record<OpinionKind, string> = { ignite: '引爆', smear: '抹黑', douse: '滅火', whitewash: '洗白', frame: '嫁禍' }
/** 守方的議題（你是公關）：議題涉及的是委託人的勢力，對手是手上有料的那一方 */
export const DEFENDING_KINDS: readonly OpinionKind[] = ['douse', 'whitewash']

/** 九個格子（opinion 照這個 id；murmur 是 whisper 的別名，載入時當 whisper 收）與給玩家看的名字 */
export const OPINION_CELLS = ['doujin', 'tape', 'fanclub', 'sakura', 'kaleido', 'nightingale', 'wall', 'whisper', 'relay'] as const
export const OPINION_CELL_NAME: Record<string, string> = {
  doujin: '同人圈', tape: '帶子街', fanclub: '應援圈', sakura: '緋櫻映畫', kaleido: '萬華鏡', nightingale: '夜鶯直播', wall: '牆報', whisper: '街上的耳語', murmur: '街上的耳語', relay: '地下轉播站',
}
const isCell = (v: unknown): v is string => typeof v === 'string' && (v === 'murmur' || (OPINION_CELLS as readonly string[]).includes(v))
const cellKey = (v: string): string => (v === 'murmur' ? 'whisper' : v)

// ===================================================================================================================
// 模板的 opinion 欄
// ===================================================================================================================

/** 連動的一筆（結果連動 op_major、op_minor、op_lost 照這個寫進副本的 links；格式同 commission 的 LinkDef） */
export interface ResultLink {
  /** trouble 是麻煩（例 op_lost；M7-engine-followups-4） */
  type: 'skip' | 'ease' | 'open' | 'trouble'
  name: string
  effect?: Record<string, unknown>
  /** 大勝才給（commission 的 LinkDef.major_only） */
  major_only?: true
}

export interface FromLinkTemplate {
  link: string
  add_card?: string
  voice?: number
  wind?: number
  cells?: string[]
  opponent_pr_first_round?: number
}

/** 模板的輿論欄（選填；階段的面列了 opinion 才生成輿論面，而且類型要有這一欄） */
export interface OpinionTemplate {
  /** 議題的類型：爆料與造勢 ignite、抹黑 smear、滅火 douse、洗白 whitewash、嫁禍 frame */
  topic_kind: OpinionKind
  /** 分數列的 id（topic_kind 內容的 preset_*，或規則表的預設列）；沒寫照類型的預設（規則表 kind_scores） */
  scores?: string
  /** 嫁禍要指定的一格 */
  target_cell?: string
  /** 議題涉及的素材類型（沒寫照類型的預設，規則表 kind_types） */
  types?: string[]
  from_links?: FromLinkTemplate[]
  base?: { voice?: number; wind?: number; cells?: string[] }
  /** 結果連動：這一型的輿論戰打完給什麼（寫進副本 links 的 op_major、op_minor、op_lost） */
  results?: { major?: ResultLink; minor?: ResultLink; lost?: ResultLink }
}

const OPINION_KEYS = ['topic_kind', 'scores', 'target_cell', 'types', 'from_links', 'base', 'results'] as const
const FROM_LINK_KEYS = ['link', 'add_card', 'voice', 'wind', 'cells', 'opponent_pr_first_round'] as const
const RESULT_KEYS = ['major', 'minor', 'lost'] as const
const RESULT_LINK_TYPES = ['skip', 'ease', 'open', 'trouble'] as const
const RESULT_EFFECT_KEYS = ['stage', 'encounter_half', 'foes_minus', 'skip_explore', 'alert_frozen', 'alert_start'] as const

function openProblems(o: unknown, at: string): string[] {
  if (!isRecord(o)) return [`${at} 要是 { voice?, wind?, cells? }`]
  const p: string[] = []
  for (const key of Object.keys(o)) if (!['voice', 'wind', 'cells'].includes(key)) p.push(`${at}.${key} 不是可以用的鍵（voice、wind、cells）`)
  for (const key of ['voice', 'wind'] as const) if (o[key] !== undefined && !isSafeInt(o[key])) p.push(`${at}.${key} 要是整數`)
  if (o.cells !== undefined && !(Array.isArray(o.cells) && o.cells.every(isCell))) p.push(`${at}.cells 要是格子 id 的陣列（${OPINION_CELLS.join('、')}）`)
  return p
}

function resultLinkProblems(l: unknown, at: string): string[] {
  if (!isRecord(l)) return [`${at} 要是 { type, name, effect? }（連動的格式）`]
  const p: string[] = []
  if (!(RESULT_LINK_TYPES as readonly unknown[]).includes(l.type)) p.push(`${at}.type 只能是 ${RESULT_LINK_TYPES.join('、')}`)
  if (!isText(l.name)) p.push(`${at}.name 要是給玩家看的名字`)
  if (l.major_only !== undefined && l.major_only !== true) p.push(`${at}.major_only 只能寫 true（大勝才給）`)
  if (l.effect !== undefined) {
    if (!isRecord(l.effect)) p.push(`${at}.effect 要是物件`)
    else for (const key of Object.keys(l.effect)) if (!(RESULT_EFFECT_KEYS as readonly string[]).includes(key)) p.push(`${at}.effect.${key} 不是可以用的鍵（${RESULT_EFFECT_KEYS.join('、')}）`)
  }
  return p
}

/** 模板的 opinion 欄的問題（一條一句）；main 是類型的主面（主面是輿論的類型一定要寫這一欄，檢查在 gen.ts 的 typeProblems）。 */
export function opinionTemplateProblems(o: unknown): string[] {
  if (!isRecord(o)) return ['opinion 要是 { topic_kind, scores?, from_links?, base?, results? }']
  const p: string[] = []
  for (const key of Object.keys(o)) if (!(OPINION_KEYS as readonly string[]).includes(key)) p.push(`opinion.${key} 不是可以用的鍵（${OPINION_KEYS.join('、')}）`)
  if (!(OPINION_KINDS as readonly unknown[]).includes(o.topic_kind)) p.push(`opinion.topic_kind 只能是 ${OPINION_KINDS.join('、')}`)
  if (o.scores !== undefined && !isText(o.scores)) p.push('opinion.scores 要是分數列的 id')
  if (o.target_cell !== undefined && !isCell(o.target_cell)) p.push(`opinion.target_cell 要是格子的 id（${OPINION_CELLS.join('、')}）`)
  if (o.topic_kind === 'frame' && o.target_cell === undefined) p.push('opinion.target_cell：嫁禍（frame）要指定一格')
  if (o.types !== undefined && !(Array.isArray(o.types) && o.types.length > 0 && o.types.every(isText))) p.push('opinion.types 要是至少一個素材類型的陣列')
  if (o.from_links !== undefined) {
    if (!Array.isArray(o.from_links)) p.push('opinion.from_links 要是陣列')
    else o.from_links.forEach((l: unknown, i: number) => {
      const at = `opinion.from_links[${i}]`
      if (!isRecord(l)) return void p.push(`${at} 要是 { link, voice?, wind?, cells?, add_card?, opponent_pr_first_round? }`)
      for (const key of Object.keys(l)) if (!(FROM_LINK_KEYS as readonly string[]).includes(key)) p.push(`${at}.${key} 不是可以用的鍵（${FROM_LINK_KEYS.join('、')}）`)
      if (!isText(l.link)) p.push(`${at}.link 要是連動的 id`)
      p.push(...openProblems({ voice: l.voice, wind: l.wind, cells: l.cells }, at))
      if (l.add_card !== undefined && !isText(l.add_card)) p.push(`${at}.add_card 要是牌的 id`)
      if (l.opponent_pr_first_round !== undefined && !isSafeInt(l.opponent_pr_first_round)) p.push(`${at}.opponent_pr_first_round 要是整數`)
    })
  }
  if (o.base !== undefined) p.push(...openProblems(o.base, 'opinion.base'))
  if (o.results !== undefined) {
    if (!isRecord(o.results)) p.push('opinion.results 要是 { major?, minor?, lost? }（連動的格式）')
    else {
      for (const key of Object.keys(o.results)) if (!(RESULT_KEYS as readonly string[]).includes(key)) p.push(`opinion.results.${key} 不是可以用的鍵（${RESULT_KEYS.join('、')}）`)
      for (const key of RESULT_KEYS) if (o.results[key] !== undefined) p.push(...resultLinkProblems(o.results[key], `opinion.results.${key}`))
    }
  }
  return p
}

/** 直播目標候選（模板的 stream_goals）：至少一個 stream_goal 的 id */
export const streamGoalsProblem = (v: unknown): string | null => (Array.isArray(v) && v.length > 0 && v.every(isText) ? null : 'stream_goals 要是至少一個直播目標（stream_goal）id 的陣列')

// ===================================================================================================================
// 規則（fixer_rule/default 的 opinion 欄；另放一組，資料檔由 M5-data-rules 補）
// ===================================================================================================================

export interface FixerOpinionRules {
  /** 對手強度：等級 I～V 各是多少（COMMISSION_TEMPLATES：I～II 是 1、III～IV 是 2、V 是 3） */
  strength: number[]
  /** 大型委託加幾、非決定性的短戰減幾 */
  large_plus: number
  short_minus: number
  /** 強度的上下限 */
  strength_min: number
  strength_max: number
  /** 最後一個階段與其他階段的回合數（COMMISSIONS 7.1：短戰四回合、決定性六回合） */
  rounds: number
  short_rounds: number
  /** 沒有 topic_kind 這種內容時用的分數列（OPINION 3.2 的四列；id 同 opinion 的 preset_*） */
  presets: Record<string, Record<string, number>>
  /** 每一型議題沒指定分數列時從哪幾列挑一列（爆料與抹黑是大眾議題） */
  kind_scores: Record<string, string[]>
  /** 每一型議題涉及哪幾種素材（爆料：罪證、醜聞；抹黑：醜聞、親密；滅火與洗白：醜聞） */
  kind_types: Record<string, string[]>
  /** 踩點開出來的路在輿論面的開場加減（暫定：聲量 +2） */
  scout_open: { voice?: number; wind?: number }
  /** 直播目標一次挑幾個（COMMISSIONS 第 11 節：一到三個） */
  stream_goals: { min: number; max: number }
}

const row = (kaleido: number, sakura: number, nightingale: number, tape: number, doujin: number, fanclub: number, whisper: number, wall: number, relay: number): Record<string, number> =>
  ({ kaleido, sakura, nightingale, tape, doujin, fanclub, whisper, wall, relay })

export const DEFAULT_FIXER_OPINION_RULES: FixerOpinionRules = {
  strength: [1, 1, 2, 2, 3], large_plus: 1, short_minus: 1, strength_min: 1, strength_max: 3, rounds: 6, short_rounds: 4,
  presets: {
    preset_mass: row(3, 2, 1, 1, 1, 1, 1, 1, 0),
    preset_niche: row(0, 0, 2, 1, 3, 2, 1, 1, 1),
    preset_street: row(0, 1, 0, 2, 0, 0, 3, 2, 2),
    preset_idol: row(2, 1, 2, 1, 2, 3, 0, 1, 0),
  },
  kind_scores: { ignite: ['preset_mass'], smear: ['preset_mass'], douse: ['preset_idol', 'preset_mass'], whitewash: ['preset_idol', 'preset_niche'], frame: ['preset_mass'] },
  kind_types: { ignite: ['crime', 'scandal'], smear: ['scandal', 'intimate'], douse: ['scandal'], whitewash: ['scandal'], frame: ['scandal', 'intimate'] },
  scout_open: { voice: 2 },
  stream_goals: { min: 1, max: 3 },
}

const scoresRowProblem = (v: unknown, at: string): string | null => {
  if (!isRecord(v)) return `${at} 要是「格子 → 分數」`
  for (const [key, n] of Object.entries(v)) {
    if (!isCell(key)) return `${at}.${key} 不是格子的 id（${OPINION_CELLS.join('、')}）`
    if (!intIn(n, 0, 3)) return `${at}.${key} 要是 0～3 的整數`
  }
  return null
}
const kindMapProblem = (v: unknown, at: string, item: (x: unknown) => boolean, what: string): string | null => {
  if (!isRecord(v)) return `${at} 要是「議題類型 → ${what}的陣列」`
  for (const [key, list] of Object.entries(v)) {
    if (!(OPINION_KINDS as readonly string[]).includes(key)) return `${at}.${key} 不是議題類型（${OPINION_KINDS.join('、')}）`
    if (!(Array.isArray(list) && list.length > 0 && list.every(item))) return `${at}.${key} 要是至少一個${what}的陣列`
  }
  return null
}

/** fixer_rule 的 opinion 欄的問題（一條一句）。 */
export function opinionRuleProblems(e: Record<string, unknown>): string[] {
  if (e.opinion === undefined) return []
  const o = e.opinion
  if (!isRecord(o)) return ['opinion 要是 { strength?, large_plus?, short_minus?, strength_min?, strength_max?, rounds?, short_rounds?, presets?, kind_scores?, kind_types?, scout_open?, stream_goals? }']
  const p: string[] = []
  const keys = ['strength', 'large_plus', 'short_minus', 'strength_min', 'strength_max', 'rounds', 'short_rounds', 'presets', 'kind_scores', 'kind_types', 'scout_open', 'stream_goals']
  for (const key of Object.keys(o)) if (!keys.includes(key)) p.push(`opinion.${key} 不是可以用的鍵（${keys.join('、')}）`)
  if (o.strength !== undefined && !(Array.isArray(o.strength) && o.strength.length === 5 && o.strength.every((n) => intIn(n, 1, 9)))) p.push('opinion.strength 要是五個 1～9 的整數（等級 I～V 各一個）')
  for (const [key, lo, hi] of [['large_plus', 0, 3], ['short_minus', 0, 3], ['strength_min', 1, 9], ['strength_max', 1, 9], ['rounds', 1, 20], ['short_rounds', 1, 20]] as const) {
    if (o[key] !== undefined && !intIn(o[key], lo, hi)) p.push(`opinion.${key} 要是 ${lo}～${hi} 的整數`)
  }
  if (intIn(o.strength_min, 1, 9) && intIn(o.strength_max, 1, 9) && o.strength_min > o.strength_max) p.push('opinion.strength_min 不能大於 strength_max')
  if (o.presets !== undefined) {
    if (!isRecord(o.presets) || Object.keys(o.presets).length === 0) p.push('opinion.presets 要是「分數列的 id → 格子 → 分數」')
    else for (const [id, r] of Object.entries(o.presets)) { const m = scoresRowProblem(r, `opinion.presets.${id}`); if (m) p.push(m) }
  }
  if (o.kind_scores !== undefined) { const m = kindMapProblem(o.kind_scores, 'opinion.kind_scores', isText, '分數列的 id'); if (m) p.push(m) }
  if (o.kind_types !== undefined) { const m = kindMapProblem(o.kind_types, 'opinion.kind_types', isText, '素材類型'); if (m) p.push(m) }
  if (o.scout_open !== undefined) {
    if (!isRecord(o.scout_open)) p.push('opinion.scout_open 要是 { voice?, wind? }')
    else {
      for (const key of Object.keys(o.scout_open)) if (key !== 'voice' && key !== 'wind') p.push(`opinion.scout_open.${key} 不是可以用的鍵（voice、wind）`)
      for (const key of ['voice', 'wind'] as const) if (o.scout_open[key] !== undefined && !intIn(o.scout_open[key], -10, 10)) p.push(`opinion.scout_open.${key} 要是 −10～10 的整數`)
    }
  }
  if (o.stream_goals !== undefined) {
    const s = o.stream_goals
    if (!isRecord(s) || !intIn(s.min, 0, 10) || !intIn(s.max, 0, 10) || s.min > s.max) p.push('opinion.stream_goals 要是 { min, max }（0～10 的整數，min 不大於 max）')
  }
  return p
}

/** 現在生效的輿論規則：資料 fixer_rule/default 的 opinion 欄寫了的、格式對的項目蓋掉內建的預設（presets、kind_scores、kind_types 是一列一列蓋）。 */
export function fixerOpinionRules(k: Pick<Kernel, 'content'>): FixerOpinionRules {
  const out: FixerOpinionRules = clone(DEFAULT_FIXER_OPINION_RULES)
  const e = k.content.get<ContentEntry & Record<string, unknown>>(RULE_KIND, 'default')
  const o = e && isRecord(e.opinion) ? e.opinion : null
  if (!o) return out
  if (Array.isArray(o.strength) && o.strength.length === 5 && o.strength.every((n) => intIn(n, 1, 9))) out.strength = [...(o.strength as number[])]
  for (const [key, lo, hi] of [['large_plus', 0, 3], ['short_minus', 0, 3], ['strength_min', 1, 9], ['strength_max', 1, 9], ['rounds', 1, 20], ['short_rounds', 1, 20]] as const) {
    if (intIn(o[key], lo, hi)) out[key] = o[key]
  }
  if (out.strength_min > out.strength_max) { out.strength_min = DEFAULT_FIXER_OPINION_RULES.strength_min; out.strength_max = DEFAULT_FIXER_OPINION_RULES.strength_max }
  if (isRecord(o.presets)) for (const [id, r] of Object.entries(o.presets)) if (scoresRowProblem(r, id) === null) out.presets[id] = { ...(r as Record<string, number>) }
  for (const key of ['kind_scores', 'kind_types'] as const) {
    const m = o[key]
    if (!isRecord(m)) continue
    for (const [kind, list] of Object.entries(m)) if ((OPINION_KINDS as readonly string[]).includes(kind) && Array.isArray(list) && list.length > 0 && list.every(isText)) out[key][kind] = [...(list as string[])]
  }
  if (isRecord(o.scout_open) && opinionRuleProblems({ opinion: { scout_open: o.scout_open } }).length === 0) out.scout_open = { ...(o.scout_open as { voice?: number; wind?: number }) }
  if (isRecord(o.stream_goals) && intIn(o.stream_goals.min, 0, 10) && intIn(o.stream_goals.max, 0, 10) && o.stream_goals.min <= o.stream_goals.max) out.stream_goals = { min: o.stream_goals.min, max: o.stream_goals.max }
  return out
}

// ===================================================================================================================
// 對手、議題、開場
// ===================================================================================================================

/**
 * 對手的強度（COMMISSION_TEMPLATES「對手的強度」）：等級的表（I～II 是 1、III～IV 是 2、V 是 3）、大型 +1（上限）、非決定性階段的短戰 −1（下限）。
 * 先加大型再夾上限，再減短戰再夾下限。
 */
export function opponentStrength(rules: Pick<FixerOpinionRules, 'strength' | 'large_plus' | 'short_minus' | 'strength_min' | 'strength_max'>, grade: number, o: { large: boolean; short: boolean }): number {
  const base = rules.strength[Math.min(5, Math.max(1, grade)) - 1] ?? 1
  const up = Math.min(rules.strength_max, Math.max(rules.strength_min, base + (o.large ? rules.large_plus : 0)))
  return Math.min(rules.strength_max, Math.max(rules.strength_min, up - (o.short ? rules.short_minus : 0)))
}

/** 對手的 id：有 pr_opponent 這種內容而且找得到 faction 是目標勢力的那一筆就用它，沒有就是通用公關 pr_generic（opinion 那一邊有通用的公關）。 */
export function opponentIdFor(k: Pick<Kernel, 'content'>, faction: string): string {
  if (k.content.hasKind('pr_opponent')) {
    const found = k.content.list<ContentEntry & { faction?: unknown }>('pr_opponent').find((e) => e.faction === faction)
    if (found) return found.id
  }
  return 'pr_generic'
}

/** 這一列分數：先看資料（topic_kind 內容裡有 scores 的那一筆），沒有就用規則表的預設列。查不到是 null。 */
export function scoresRowOf(k: Pick<Kernel, 'content'>, rules: FixerOpinionRules, id: string): Record<string, number> | null {
  const e = k.content.hasKind('topic_kind') ? k.content.get<ContentEntry & { scores?: unknown }>('topic_kind', id) : undefined
  const raw = e && isRecord(e.scores) && scoresRowProblem(e.scores, id) === null ? (e.scores as Record<string, number>) : rules.presets[id]
  if (!raw) return null
  const out: Record<string, number> = Object.fromEntries(OPINION_CELLS.map((c) => [c, 0]))
  for (const [c, n] of Object.entries(raw)) out[cellKey(c)] = n
  return out
}

/** 這一列裡值錢的格子（分數 2 以上，高的在前；同分照九格的順序），最多 limit 個；給踩點的句子用。 */
export function valuableCells(scores: Record<string, number>, limit = 4): Array<{ cell: string; name: string; score: number }> {
  return OPINION_CELLS.map((cell, i) => ({ cell, score: scores[cell] ?? 0, i }))
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map((x) => ({ cell: x.cell, name: OPINION_CELL_NAME[x.cell]!, score: x.score }))
}

/** 副本的 opinion_setup（DATA 9.1）：topic、opponent、base、from_links；from_links 只留這件委託真的拿得到的連動（links 裡有的，或是寫進 links 的 op_* 結果連動）。 */
export interface OpinionSetupDraft {
  topic: Record<string, unknown>
  opponent: { id: string; strength: number }
  base?: { voice?: number; wind?: number; cells?: string[] }
  from_links?: FromLinkTemplate[]
}

export interface OpinionBuild {
  setup: OpinionSetupDraft
  /** 寫進副本 links 的結果連動（模板有寫才有） */
  links: Record<string, ResultLink>
}

/**
 * 組一件委託的 opinion_setup 骨架。scores 是已經挑好的分數列；strength 是這件委託的 opinion_setup.opponent 的強度。
 * defaults 是共用的結果連動（內容裡 id 是 op_major、op_minor、op_lost 的 commission_link；M7-engine-followups-4）：模板的 results 沒寫的那一種用它。
 */
export function buildOpinionSetup(o: {
  tpl: OpinionTemplate; commission: string; kindName: string; factionName: string; target: string; employer: string | undefined; opponent: string; strength: number
  rounds: number; scores: Record<string, number>; types: string[]; links: Record<string, unknown>; defaults?: Record<string, ResultLink>
}): OpinionBuild {
  const defending = (DEFENDING_KINDS as readonly string[]).includes(o.tpl.topic_kind)
  // 守方（滅火、洗白）的議題是委託人的勢力；沒有委託人時退回目標勢力（M4 之後生成的委託寫 commission.employer，只有那一區沒有別的勢力可以當委託人才沒有）
  const faction = defending && o.employer !== undefined ? o.employer : o.target
  const results: Record<string, ResultLink> = {}
  for (const [key, id] of [['major', 'op_major'], ['minor', 'op_minor'], ['lost', 'op_lost']] as const) {
    const l = o.tpl.results?.[key] ?? o.defaults?.[id]
    if (l) results[id] = clone(l)
  }
  const links = { ...o.links, ...results }
  const fromLinks = (o.tpl.from_links ?? []).filter((l) => Object.hasOwn(links, l.link)).map((l) => clone(l))
  const topic: Record<string, unknown> = {
    id: `tp_${o.commission}`, name: `${o.kindName}：${o.factionName}`, kind: o.tpl.topic_kind, rounds: o.rounds, scores: { ...o.scores },
    involves: { factions: [faction], people: [], types: [...o.types] },
    ...(o.tpl.target_cell !== undefined ? { target_cell: cellKey(o.tpl.target_cell) } : {}),
  }
  return {
    setup: {
      topic, opponent: { id: o.opponent, strength: o.strength },
      ...(o.tpl.base ? { base: clone(o.tpl.base) } : {}),
      ...(fromLinks.length > 0 ? { from_links: fromLinks } : {}),
    },
    links: results,
  }
}
