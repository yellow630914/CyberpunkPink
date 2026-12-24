// 委託副本的輿論面：副本給的 setup 怎麼變成一場輿論戰的開場（OPINION 4.5、第 6 節；DATA 9.1；dev/adr/0020 第六節）。
// 開場 ＝ opinion_setup.base ＋ 每一個「setup.links 裡有」的 from_links（加一張牌、聲量、風向、多佔的格子、對手第一回合的公關點）＋ 委託詞條的 mods（M7-engine-C）＋ 這條分支的 open，
// 最後才是 opinion.open 掛點的回答（start.ts 把這裡算好的排在掛點前面）。from_links 與 mods 的一列是核心的「輿論開場的一列」（opinionOpenProblems），
// 另有對手強度、每回合的公關點、對手的聲量、對手佔著的格子、對手行動的花費（M7-engine-C）。前面的階段在開戰前就結算完了，所以開場表只讀 setup，不讀狀態。
// 回合數沒寫：決定性的一步是 6、其餘是 4（短戰；DATA 9.1）。這個檔不改任何東西：faceStartPreview 與實際開場共用同一個函式，所以兩邊一樣。

import type { GameState, Kernel, OpinionOpenRow, Origin } from '../../core'
import { ActionBlocked, clone, isRecord, isSafeInt, opinionOpenProblems } from '../../core'
import type { OpOpen } from './hooks'
import { CELL_NAME, OPPONENT_KIND, TOPIC_KIND, cardCatalog, isCell, cellKey, linkName, opinionRules, prActions } from './model'
import type { Cell } from './model'
import type { OpinionSetup } from './start'
import { skeleton } from './start'

export interface FaceOpenSpec {
  voice?: number
  wind?: number
  cells?: string[]
}

/** from_links 的一列：拿到 link 才算（一列的格式見核心 OpinionOpenRow：聲量、風向、格子、牌、對手第一回合與每回合的公關點、強度、對手的聲量、格子、行動的花費） */
export interface FaceLinkSpec extends OpinionOpenRow {
  link: string
}

/** 委託詞條的一列（commission 的 mod_fx[].opinion；這一段生效的才給） */
export interface FaceModSpec extends OpinionOpenRow {
  mod: string
}

/** setup.opinion：副本的 opinion_setup 蓋上這一面的資料（rounds、opponent、open 副本已經蓋好）。 */
export interface FaceOpinion {
  topic: string | Record<string, unknown>
  opponent: string | (Record<string, unknown> & { id?: string; strength?: number; named?: string })
  base?: FaceOpenSpec
  from_links?: FaceLinkSpec[]
  /** 委託詞條的開場加減（M7-engine-C；commission 照這一段生效的 mod_fx 給） */
  mods?: FaceModSpec[]
  rounds?: number
}

/** 副本開輿論面時給的 setup（0020 第六節）。沒寫的欄位多半有預設。 */
export interface FaceSetup {
  commission: string
  stage: number
  face?: string
  branch?: string
  branch_kind?: string
  grade?: number
  faction?: string
  links?: string[]
  route?: unknown[]
  decisive?: boolean
  where?: Record<string, unknown>
  opinion: FaceOpinion
  /** 這條分支的開場加減 */
  open?: FaceOpenSpec
  /** 坐編輯台的人與帶進牌庫的料（介面在選分支之前先問好；沒給就是主角一個人、不帶料） */
  desk?: Array<string | { actor: string; ep?: number }>
  bring?: string[]
  /** 委託人（收買被接受時好感掉；faction 的 id） */
  employer?: string
  /** 收買被接受時委託人好感掉多少（commission 的規則 op_bribe_favor 放進來；沒給用 opinion 自己的 bribe.favor） */
  bribe_favor?: number
  /** 外包：指定名冊上一個不在隊伍裡的人，不開棋盤直接出結果（outsource.ts） */
  outsource?: string
  [more: string]: unknown
}

const fail = (msg: string): never => {
  throw new ActionBlocked(msg)
}

const sign = (n: number): string => `${n >= 0 ? '+' : '−'}${Math.abs(n)}`

export interface FaceOpenItem {
  source: 'base' | 'link' | 'mod' | 'branch'
  /** 連動的 id（source 是 link） */
  link?: string
  /** 詞條的 id（source 是 mod；M7-engine-C） */
  mod?: string
  /** 拿到了沒有（底子、詞條與分支的永遠是 true；沒拿到的連動沒有效果） */
  got: boolean
  voice: number
  wind: number
  cells: string[]
  card?: string
  /** 對手第一回合少幾點（負的是多） */
  foe_pr_first: number
  // ---- M7-engine-C（輿論開場一列的新鍵；沒寫是 0 或空的） ----
  /** 對手強度加減 */
  strength: number
  /** 對手每回合少幾點（負的是多；和 foe_pr_first 同一個方向） */
  foe_pr_round: number
  /** 對手的開場聲量加減 */
  foe_voice: number
  /** 對手開場就佔著的格子 */
  foe_cells: string[]
  /** 對手行動的花費（{ 行動 id: 點數 }） */
  foe_cost: Record<string, number>
  line: string
}

/** 底子與分支的 open：只有 voice、wind、cells */
function specProblems(spec: unknown, where: string): void {
  if (!isRecord(spec)) return fail(`輿論戰的開場表（${where}）要是 { voice, wind, cells } 的樣子。`)
  for (const f of ['voice', 'wind'] as const) if (spec[f] !== undefined && !isSafeInt(spec[f])) fail(`輿論戰的開場表（${where}）的 ${f} 要是整數。`)
  if (spec.cells !== undefined && !(Array.isArray(spec.cells) && spec.cells.every((c) => typeof c === 'string' && isCell(cellKey(c))))) fail(`輿論戰的開場表（${where}）的 cells 要是格子 id 的陣列。`)
}

/** from_links 與 mods 的一列：照核心的格式（opinionOpenProblems），另收 link 或 mod */
function rowProblems(spec: unknown, where: string, extra: string): void {
  const p = opinionOpenProblems(spec, where, [extra])
  if (p.length > 0) fail(`輿論戰的開場表有問題：${p.slice(0, 3).join('；')}。`)
}

type Amounts = Omit<FaceOpenItem, 'source' | 'link' | 'mod' | 'got' | 'line'>
const NONE: Amounts = { voice: 0, wind: 0, cells: [], foe_pr_first: 0, strength: 0, foe_pr_round: 0, foe_voice: 0, foe_cells: [], foe_cost: {} }
const cellNames = (cells: string[]): string => cells.map((c) => `「${CELL_NAME[cellKey(c) as Cell]}」`).join('、')

/** 一筆加減寫成一句話（沒有句號）。 */
function describe(k: Pick<Kernel, 'content'>, o: Amounts): string {
  const parts: string[] = []
  if (o.voice !== 0) parts.push(`聲量 ${sign(o.voice)}`)
  if (o.wind !== 0) parts.push(`風向 ${sign(o.wind)}`)
  if (o.cells.length > 0) parts.push(`開場就佔著${cellNames(o.cells)}`)
  if (o.card !== undefined) parts.push(`牌庫多一張「${cardCatalog(k).find((c) => c.id === o.card)?.name ?? o.card}」`)
  if (o.foe_pr_first !== 0) parts.push(`對手第一回合${o.foe_pr_first > 0 ? '少' : '多'} ${Math.abs(o.foe_pr_first)} 點公關點`)
  if (o.strength !== 0) parts.push(`對手強度 ${sign(o.strength)}`)
  if (o.foe_pr_round !== 0) parts.push(`對手每回合${o.foe_pr_round > 0 ? '少' : '多'} ${Math.abs(o.foe_pr_round)} 點公關點`)
  if (o.foe_voice !== 0) parts.push(`對手的聲量 ${sign(o.foe_voice)}`)
  if (o.foe_cells.length > 0) parts.push(`對手開場就佔著${cellNames(o.foe_cells)}`)
  const costs = Object.entries(o.foe_cost)
  if (costs.length > 0) {
    const names = new Map(prActions(k).map((a) => [a.id, a.name ?? a.id]))
    parts.push(costs.map(([id, n]) => `對手的「${names.get(id as never) ?? id}」花 ${n} 點`).join('、'))
  }
  return parts.length > 0 ? parts.join('，') : '沒有加減'
}

function amountsOf(s: OpinionOpenRow): Amounts {
  return {
    voice: s.voice ?? 0, wind: s.wind ?? 0, cells: (s.cells ?? []).map(cellKey), foe_pr_first: -(s.opponent_pr_first_round ?? 0), ...(s.add_card !== undefined ? { card: s.add_card } : {}),
    strength: s.strength ?? 0, foe_pr_round: -(s.opponent_pr_per_round ?? 0), foe_voice: s.opponent_voice ?? 0, foe_cells: (s.opponent_cells ?? []).map(cellKey), foe_cost: clone(s.opponent_cost ?? {}),
  }
}

function mk(k: Pick<Kernel, 'content'>, source: FaceOpenItem['source'], got: boolean, spec: OpinionOpenRow, ref?: string): FaceOpenItem {
  const base = got ? amountsOf(spec) : { ...NONE, cells: [], foe_cells: [], foe_cost: {} }
  const head = source === 'base' ? '開場的底子' : source === 'branch' ? '這條路的開場' : source === 'mod' ? '委託的狀況' : got ? `前面拿到的「${linkName(k, ref!)}」` : `前面沒有拿到「${linkName(k, ref!)}」`
  const id = source === 'link' ? { link: ref! } : source === 'mod' ? { mod: ref! } : {}
  return { source, ...id, got, ...base, line: got ? `${head}：${describe(k, base)}` : `${head}，這一項沒有加成` }
}

/** 開場表的每一項（照 OPINION 4.5 的順序：底子、每一個 from_links、分支的 open）；沒拿到的連動也列出來（got 是 false）。格式不對丟 ActionBlocked。 */
export function faceOpens(k: Pick<Kernel, 'content'>, setup: FaceSetup): FaceOpenItem[] {
  const op = setup.opinion
  if (!isRecord(op)) return fail('這一段缺少輿論戰的設定（opinion）。')
  const links = setup.links ?? []
  const out: FaceOpenItem[] = []
  if (op.base !== undefined) {
    specProblems(op.base, 'base')
    out.push(mk(k, 'base', true, op.base))
  }
  if (op.from_links !== undefined) {
    if (!Array.isArray(op.from_links)) fail('輿論戰的開場表（from_links）要是陣列。')
    for (const l of op.from_links as FaceLinkSpec[]) {
      if (!isRecord(l) || typeof l.link !== 'string' || l.link === '') fail('輿論戰的開場表（from_links）每一筆要寫 link（連動的 id）。')
      rowProblems(l, `from_links/${l.link}`, 'link')
      out.push(mk(k, 'link', links.includes(l.link), l, l.link))
    }
  }
  // 委託詞條的（M7-engine-C）：commission 只給這一段生效的
  if (op.mods !== undefined) {
    if (!Array.isArray(op.mods)) fail('輿論戰的開場表（mods）要是陣列。')
    for (const m of op.mods as FaceModSpec[]) {
      if (!isRecord(m) || typeof m.mod !== 'string' || m.mod === '') fail('輿論戰的開場表（mods）每一筆要寫 mod（詞條的 id）。')
      rowProblems(m, `mods/${m.mod}`, 'mod')
      out.push(mk(k, 'mod', true, m, m.mod))
    }
  }
  if (setup.open !== undefined) {
    specProblems(setup.open, 'open')
    out.push(mk(k, 'branch', true, setup.open))
  }
  return out
}

/** 回合數：這一面寫的、議題自己寫的、最後才是預設（決定性的一步 6、其餘 4）。 */
export function faceRounds(k: Pick<Kernel, 'content'>, setup: FaceSetup): number {
  const op = setup.opinion
  const rules = opinionRules(k)
  if (isSafeInt(op.rounds)) return op.rounds
  const t = op.topic
  const own = typeof t === 'string' ? (k.content.hasKind(TOPIC_KIND) ? k.content.get<{ id: string; rounds?: unknown }>(TOPIC_KIND, t)?.rounds : undefined) : (isRecord(t) ? t.rounds : undefined)
  if (isSafeInt(own)) return own
  return setup.decisive === true ? rules.rounds : rules.short_rounds
}

/** 通用公關（fixer 對不上勢力時寫的 { id: 'pr_generic', strength }）：內容裡沒有這個 id，就當沒給對手，交給 foeFor（強度由 setup.strength 帶）。 */
const GENERIC_FOE = 'pr_generic'
function isGenericFoe(k: Pick<Kernel, 'content'>, opponent: unknown): boolean {
  const id = typeof opponent === 'string' ? opponent : isRecord(opponent) && !Array.isArray(opponent.actions) ? opponent.id : undefined
  if (id !== GENERIC_FOE) return false
  return !(k.content.hasKind(OPPONENT_KIND) && k.content.get(OPPONENT_KIND, GENERIC_FOE))
}

/** 副本給的 setup 變成 startDraft 吃的設定。 */
export function faceOpenSetup(k: Kernel, setup: FaceSetup): OpinionSetup {
  if (!isRecord(setup)) return fail('輿論面的 setup 要是一個物件。')
  const op = setup.opinion
  if (!isRecord(op) || op.topic === undefined || op.opponent === undefined) return fail('這一段缺少輿論戰的設定（opinion 要有 topic 與 opponent）。')
  if (typeof setup.commission !== 'string' || setup.commission === '') return fail('輿論面的 setup 要寫是哪一件委託（commission）。')
  if (setup.stage !== undefined && !isSafeInt(setup.stage)) fail('輿論面的 setup.stage 要是整數。')
  const opponent = op.opponent
  const generic = isGenericFoe(k, opponent)
  const foe = generic ? undefined : typeof opponent === 'string' ? opponent : isRecord(opponent) && Array.isArray(opponent.actions) ? (opponent as Record<string, unknown>) : (opponent.id as string | undefined)
  if (foe === undefined && !generic) return fail('這一段的對手要寫 id（opinion.opponent.id）。')
  const strength = isRecord(opponent) && opponent.strength !== undefined ? opponent.strength : undefined
  const items = faceOpens(k, setup)
  const opens: OpOpen[] = items
    .filter((i) => i.got)
    .map((i) => ({
      owner: i.source === 'link' ? `link:${i.link}` : i.source === 'mod' ? `mod:${i.mod}` : i.source, ...(i.voice !== 0 ? { voice: i.voice } : {}), ...(i.wind !== 0 ? { wind: i.wind } : {}), ...(i.cells.length > 0 ? { cells: i.cells } : {}),
      ...(i.card !== undefined ? { cards: [i.card] } : {}), ...(i.foe_pr_first !== 0 ? { foe_pr_first: i.foe_pr_first } : {}),
      ...(i.foe_pr_round !== 0 ? { foe_pr_round: i.foe_pr_round } : {}), ...(i.foe_voice !== 0 ? { foe_voice: i.foe_voice } : {}), ...(i.foe_cells.length > 0 ? { foe_cells: i.foe_cells } : {}),
      ...(Object.keys(i.foe_cost).length > 0 ? { foe_cost: clone(i.foe_cost) } : {}), line: i.line,
    }))
  const strengthMod = items.reduce((n, i) => n + (i.got ? i.strength : 0), 0)
  return {
    topic: op.topic, ...(foe !== undefined ? { foe } : {}), ...(strength !== undefined ? { strength: strength as number } : {}), ...(strengthMod !== 0 ? { strength_mod: strengthMod } : {}),
    ...(setup.grade !== undefined ? { grade: setup.grade } : {}),
    ...(setup.desk !== undefined ? { desk: setup.desk } : {}), ...(setup.bring !== undefined ? { bring: setup.bring } : {}),
    rounds: faceRounds(k, setup), mode: 'face', links: [...(setup.links ?? [])], commission: setup.commission, stage: setup.stage ?? 0, decisive: setup.decisive === true,
    ...(setup.employer !== undefined ? { employer: setup.employer } : {}), ...(typeof setup.bribe_favor === 'number' ? { bribe_favor: setup.bribe_favor } : {}), opens,
  }
}

export interface FaceStartPreview {
  /** 開得成嗎：不成的原因（一句完整的話）；開得成是 null */
  block: string | null
  rounds: number
  decisive: boolean
  /** 議題與對手（解得出來才有） */
  topic: { id: string; name: string; kind: string } | null
  foe: { id: string; name: string; strength: number } | null
  /** 每一項（沒拿到的連動也在，got 是 false） */
  items: FaceOpenItem[]
  /** 拿到的合計：聲量、風向、多佔的格子、牌庫多的牌、對手第一回合少幾點；M7-engine-C：對手強度、每回合少幾點、對手的聲量、對手佔的格子、行動的花費（後面的蓋前面的） */
  total: { voice: number; wind: number; cells: string[]; cards: string[]; foe_pr_first: number; strength: number; foe_pr_round: number; foe_voice: number; foe_cells: string[]; foe_cost: Record<string, number> }
}

/** 開場會是什麼（純函式、不改狀態）：每一個拿到的連動換成什麼。介面在選分支之前、選面之後給玩家看。 */
export function faceStartPreview(k: Kernel, state: GameState, setup: FaceSetup, origin: Origin = { by: 'commission', ref: setup?.commission }): FaceStartPreview {
  let items: FaceOpenItem[] = []
  const total: FaceStartPreview['total'] = { voice: 0, wind: 0, cells: [], cards: [], foe_pr_first: 0, strength: 0, foe_pr_round: 0, foe_voice: 0, foe_cells: [], foe_cost: {} }
  let block: string | null = null
  let rounds = 0
  let topic: FaceStartPreview['topic'] = null
  let foe: FaceStartPreview['foe'] = null
  try {
    items = faceOpens(k, setup)
    rounds = faceRounds(k, setup)
    for (const i of items) {
      if (!i.got) continue
      total.voice += i.voice
      total.wind += i.wind
      for (const c of i.cells) if (!total.cells.includes(c) && !total.foe_cells.includes(c)) total.cells.push(c)
      if (i.card !== undefined) total.cards.push(i.card)
      total.foe_pr_first += i.foe_pr_first
      total.strength += i.strength
      total.foe_pr_round += i.foe_pr_round
      total.foe_voice += i.foe_voice
      for (const c of i.foe_cells) if (!total.foe_cells.includes(c) && !total.cells.includes(c)) total.foe_cells.push(c)
      Object.assign(total.foe_cost, i.foe_cost)
    }
    // 議題與對手：照開場真正會用的那一套解（skeleton 是純函式；這時已經有一場戰役在打會丟「已經有一場輿論戰在進行了」）
    const sk = skeleton(k, state, { ...faceOpenSetup(k, setup), bring: undefined, desk: undefined }, origin)
    rounds = sk.war.rounds
    topic = { id: sk.war.topic.id, name: sk.war.topic.name, kind: sk.war.topic.kind }
    foe = { id: sk.war.foe.id, name: sk.war.foe.name, strength: sk.war.foe.strength }
  } catch (e) {
    if (!(e instanceof ActionBlocked)) throw e
    block = e.message
  }
  return { block, rounds, decisive: setup?.decisive === true, topic, foe, items, total }
}

export { OPINION_SNAPSHOT, snapshotChange } from './model'
