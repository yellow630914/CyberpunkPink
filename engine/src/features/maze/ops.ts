// L6 功能 maze 的入口：報名（enter、brackets）、機關（solve）、寶箱（open）、這一趟的用途清單（useMaze）、結算與各個掛點用的函式。
// 改狀態的入口都是「匯出一個純函式，回傳報告草稿」，不成立丟 ActionBlocked（原因一句一條）：介面交給 Game.commit。
// 規格：CYBERSPACE 8.2 節（報名、三層、機關、寶箱、獎品、時間與評價、打輸）、3.3 節、8.1 節；ENEMIES 第 9 節最後一列；dev/work/M3-maze.md。
//
// 報告（kind netrun）：maze.enter（報名）、maze.use（解機關、開寶箱、寶箱怪）、maze.rest（層與層之間的休息）、maze.result（結算）。

import type { ActorId, AttrId, Change, CheckRoll, Effect, GameState, GridCtx, GridEffect, GridUse, Kernel, Launch, MarkerDef, Origin, ReportDraft, TimelineBeat, UnitRef } from '../../core'
import { ActionBlocked, DEGREE_NAME, attrMod, checkParts, clone, deriveRng, effectCtx, formatAmount, gridHere, isRecord, modeAttr, pointKey, rollCheck, toMinutes, entryWho } from '../../core'
import type { BracketDef, BracketGrade, MazeResult, MazeRules, MazeState, MazeTable, SolveOption, TableRow } from './model'
import {
  ACT_DIVE, ACT_NETRUN, BOOST_PCT, FLAG_DOUBLE, FLAG_HALF, ORIGIN_BY, REGION_ID, boostKey, boostMult, boostPctKey, boostOf, chipKey, downKey, isText, liftRating, mazeChange, mazeRegion, mazeRules, rate, readMaze, resetTally, roundKey, tableOf, tallyOf, BRACKET_ORDER,
} from './model'

const BUSY = '正在戰鬥，先把這一場打完。'
/** 迷宮館的直播（SITES 13.4 節：館方抽打賞的兩成）：觀看數與打賞照算、進頻道、館方抽兩成。照 live 的資料慣例放在進場那一拍。 */
const HOUSE = { id: 'maze', viewers_mult: 1, tips_mult: 1, to_channel: true, cut: 0.2 } as const
const NOT_OPEN = '迷宮館現在沒有開放。'
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V']
const roman = (g: number): string => ROMAN[g] ?? String(g)
/** 構裝在給玩家看的句子裡的名字：資料裡的名字已經帶「構裝「…」」這種框的照原樣，沒有框的才包「構裝「…」」（0ho；和 netcombat 的 constructLabel 同一個規則，功能之間不能互相 import 所以各寫一份）。 */
const constructLabel = (name: string): string => (/^[^「」]{1,6}「.*」$/.test(name) ? name : `構裝「${name}」`)

/** 進館的人：隊上還在名冊裡、有橋的（ext.bridge 明寫 null 才是沒有橋，和核心的 battleEntryBlock 同一條）；沒有橋的隊友留在艙外，不租甲板、不解機關、不上場、不算人數。 */
export const partyOf = (state: GameState): ActorId[] => state.party.filter((id) => !!state.actors[id] && state.actors[id]!.ext.bridge !== null)

/** 現在進行中的那一趟網內的行程的 id（活動 netrun 回答的；沒有是 null）。 */
export function activeRunId(k: Kernel, state: GameState): string | null {
  const a = k.activity.active(state).find((x) => x.kind === ACT_NETRUN)
  return a ? a.id : null
}

function draftOf(
  state: GameState, action: string, result: string, summary: string, changes: Change[],
  o: { lines?: string[]; beats?: TimelineBeat[]; launch?: Launch[] } = {},
): ReportDraft {
  const lines = o.lines ?? []
  return {
    kind: 'netrun', action, location: clone(state.location), ...(state.pc ? { actor: state.pc } : {}), party: [],
    timeline: o.beats?.length ? o.beats : [{ layer: 'net', ...(state.pc ? { actor: state.pc } : {}), text: lines[0] ?? summary, tag: action }],
    changes, outcome: { result, summary }, ...(lines.length ? { narration: { results: lines } } : {}), ...(o.launch?.length ? { launch: o.launch } : {}),
  }
}

// ---- 報名 ----

export interface BracketRow {
  /** 組別的 id（rookie、open、unlimited）；同一組有好幾個等級（無差別組 III 與 IV）時每個等級一列、id 一樣 */
  id: string
  name: string
  grade: number
  deposit: number
  prize: number
  /** 能不能用自己的構裝 */
  own: boolean
  /** 自己的構裝最高幾級 */
  maxGrade: number
  /** 館方發的比賽甲板（有的話這一組一律租它） */
  deck?: string
  /** 要自己帶甲板的組別（館方不發）：跟得進網（有橋）但現在沒有甲板可用的人的名字：甲板拆掉了、休養中、壞了，或只替他裝了橋；沒有橋的人進不了網，不會列。沒有這種人就沒有這一欄（報得了名，只是提醒） */
  noDeck?: string[]
  /** 現在報不了的原因（一條一個條件；能報是空的） */
  blocks: string[]
  block: string | null
}

const bracketIds = (rules: MazeRules): string[] => [...BRACKET_ORDER.filter((id) => rules.brackets[id]), ...Object.keys(rules.brackets).filter((id) => !BRACKET_ORDER.includes(id)).sort()]

/** 隊上的人裝著的構裝（actor.ext.deck.slots 的格式；內容查得到 construct 的才算，快駭程式不算）。 */
function constructsOf(k: Kernel, state: GameState, actor: ActorId): Array<{ id: string; name: string; grade: number; weapon: boolean }> {
  const deck = state.actors[actor]?.ext.deck
  const slots = isRecord(deck) && Array.isArray(deck.slots) ? deck.slots.filter(isText) : []
  if (!k.content.hasKind('construct')) return []
  const out: Array<{ id: string; name: string; grade: number; weapon: boolean }> = []
  for (const id of slots) {
    const e = k.content.get('construct', id)
    if (e) out.push({ id, name: isText(e.name) ? e.name : id, grade: typeof e.grade === 'number' ? e.grade : 1, weapon: e.class === 'weapon' })
  }
  return out
}

/** 報名前這個人身上租的甲板（潛艙店附的；actor.ext.deck.rental.deck 的共用格式）；沒有租是 undefined。 */
function rentalOf(state: GameState, actor: ActorId): string | undefined {
  const deck = state.actors[actor]?.ext.deck
  const r = isRecord(deck) ? deck.rental : undefined
  return isRecord(r) && isText(r.deck) ? r.deck : undefined
}

/**
 * 這個人在這一組有沒有甲板可用：館方發甲板的組別人人都有；自己帶的組別看衍生數值 deck_grade（拆掉了、休養中、壞了是 0，構裝槽也是 0：
 * 槽裡的東西——自己的、借的——都不算，deck/state.ts 的 deckOf）。沒有人定義 deck_grade 就不查。
 */
const deckReady = (k: Kernel, state: GameState, b: Pick<BracketDef, 'deck'>, id: ActorId): boolean => !!b.deck || !k.stats.hasStat('deck_grade') || k.stats.stat(state, id, 'deck_grade') > 0

/** 館方借得出的比賽版（這一組 lend、kit 每一件內容都查得到、效果 deck_kit 有人登記）；借不出是空的。 */
function lendKit(k: Kernel, b: BracketDef): string[] {
  if (!b.lend || !b.kit.length || !k.effects.has('deck_kit') || !k.content.hasKind('construct')) return []
  return b.kit.every((id) => k.content.has('construct', id)) ? [...b.kit] : []
}

/**
 * 報名時要借比賽版的人（0ct 併入的 0i1 ①）：own 是 false 的組別是每一個人；其餘的組別是自己裝的構裝有不合這一組的（等級太高），或沒有一件能用的武器構裝的人。
 * 借不出（lendKit 是空的）時誰都不借；沒有甲板可用的人不借（沒有槽，借了也用不了）。
 */
export function lendTo(k: Kernel, state: GameState, b: BracketDef, party: readonly ActorId[]): ActorId[] {
  if (!lendKit(k, b).length) return []
  if (!b.own) return party.filter((id) => deckReady(k, state, b, id))
  const kit = new Set(b.kit)
  return party.filter((id) => {
    if (!deckReady(k, state, b, id)) return false
    const mine = constructsOf(k, state, id)
    const bad = mine.some((c) => !kit.has(c.id) && c.grade > b.max_grade)
    const weapon = mine.some((c) => c.weapon && (kit.has(c.id) || c.grade <= b.max_grade))
    return bad || !weapon
  })
}

/** 報這一組、這一級現在報不了的原因（一條一個條件）。 */
export function enterBlocks(k: Kernel, state: GameState, bracketId: string, grade?: number): string[] {
  if (!k.activity.get(ACT_NETRUN)) return [NOT_OPEN]
  const rules = mazeRules(k)
  const b = rules.brackets[bracketId]
  if (!b) return [`沒有「${bracketId}」這一組。`]
  const g = grade === undefined ? b.grades[0] : b.grades.find((x) => x.grade === grade)
  if (!g) return [`${b.name}沒有 ${roman(grade ?? 0)} 級。`]
  const p: string[] = []
  if (readMaze(state)) p.push('你已經報了名，先把這一趟做完。')
  else if (activeRunId(k, state)) p.push('已經有一趟網內的行程在進行，先把它做完。')
  const other = k.activity.blockOf(state, 'commit:maze.enter')
  if (other) p.push(other)
  const party = partyOf(state)
  if (!state.party.some((id) => !!state.actors[id])) p.push('隊上沒有人，沒有人可以報名。')
  // 館方借比賽版的人（0ct）：他們用借的那一套，自己裝的不查
  const lent = new Set(lendTo(k, state, b, party))
  // 沒有甲板可用的人：身上記著的構裝都沒有槽可以裝，不算能用、也不算帶進去
  const decked = party.filter((id) => deckReady(k, state, b, id))
  const kitWeapon = lent.size > 0 && b.kit.some((id) => k.content.get('construct', id)?.class === 'weapon')
  // 迷宮館在網內（CYBERSPACE 8.2、2.3）：要先潛入，而且主角要有橋（沒有橋的隊友留在艙外）。沒有登記 dive 的世界（單獨測迷宮館）照舊不查
  if (k.activity.get(ACT_DIVE)) {
    if (!k.activity.active(state).some((a) => a.kind === ACT_DIVE)) p.push('迷宮館在網內：要先從接入點潛入，才報得了名。')
    if (state.pc && !isRecord(state.actors[state.pc]?.ext.bridge)) p.push(`${entryWho(state, state.pc)}沒有橋：沒有橋的人進不了內海。`)
    // 潛入中不能換構裝：這一組能用的武器構裝一件都沒有，報得進去也一場打不贏（M3 審查應修 4 的一併查）
    if (decked.length && k.activity.active(state).some((a) => a.kind === ACT_DIVE) && k.content.hasKind('construct')) {
      const usable = (c: { id: string; grade: number; weapon: boolean }): boolean => c.weapon && (b.kit.includes(c.id) || (b.own && c.grade <= b.max_grade))
      if (!decked.some((id) => (lent.has(id) ? kitWeapon : constructsOf(k, state, id).some(usable)))) {
        p.push(`${b.name}要有能用的武器構裝（${b.own ? `比賽版，或 ${roman(b.max_grade)} 級以下` : '比賽版'}）：隊上沒有人裝著。構裝是裝在甲板槽裡的武器、防護與工具，潛入中不能換，要先登出、把它裝好再來。`)
      }
    }
  }
  if (party.length > rules.max_party) p.push(`一隊最多 ${rules.max_party} 個人（現在隊上有 ${party.length} 個）。`)
  if (state.money.cash < g.deposit) p.push(`押金不夠：${b.name}要 C$${formatAmount(g.deposit)}，你只有 C$${formatAmount(state.money.cash)}。`)
  const now = toMinutes(state.time)
  const burned = party.filter((id) => state.actors[id]!.conditions.some((c) => c.id === 'net_burn' && (c.until === undefined || c.until > now)))
  if (burned.length) p.push(`${burned.map((id) => entryWho(state, id)).join('、')}剛在網內倒下，還在燒傷中，一個小時內不能再潛入。`)
  // 構裝：新手組只能用館方發的比賽版；公開組比賽版或自己的 I～II 級；無差別組不限
  const kit = new Set(b.kit)
  for (const id of decked) {
    if (lent.has(id)) continue
    const bad = constructsOf(k, state, id).filter((c) => !kit.has(c.id) && (!b.own || c.grade > b.max_grade))
    if (!bad.length) continue
    p.push(b.own
      ? `${b.name}只能帶比賽版或 ${roman(b.max_grade)} 級以下的構裝：${entryWho(state, id)}裝著${bad.map((c) => `${constructLabel(c.name)}（${roman(c.grade)} 級）`).join('、')}，不行。`
      : `${b.name}只能用比賽版構裝：${entryWho(state, id)}裝著${bad.map((c) => constructLabel(c.name)).join('、')}，不行。`)
  }
  // 甲板：沒有館方發的甲板（這一組一律租）就要自己有
  if (party.length && !decked.length) p.push('隊上沒有人有甲板：這一組要用自己的甲板。')
  if (b.deck && !k.effects.has('deck_rental')) p.push('館方的比賽甲板還沒準備好（租甲板的功能沒有裝）。')
  return p
}

/** 每一組（每一個等級一列）能不能報、為什麼不行。 */
export function brackets(k: Kernel, state: GameState): BracketRow[] {
  const rules = mazeRules(k)
  const rows: BracketRow[] = []
  for (const id of bracketIds(rules)) {
    const b = rules.brackets[id]!
    const noDeck = partyOf(state).filter((a) => !deckReady(k, state, b, a)).map((a) => state.actors[a]!.name)
    for (const g of b.grades) {
      const blocks = enterBlocks(k, state, id, g.grade)
      rows.push({ id, name: b.name, grade: g.grade, deposit: g.deposit, prize: g.prize, own: b.own, maxGrade: b.max_grade, ...(b.deck ? { deck: b.deck } : {}), ...(noDeck.length ? { noDeck } : {}), blocks, block: blocks.length ? blocks.join('') : null })
    }
  }
  return rows
}

export interface EnterOpts {
  /** 無差別組選 III 還是 IV 級（沒寫是這一組的第一個等級） */
  grade?: number
  /** 固定這一趟的種子（沒寫由狀態的亂數導出） */
  seed?: number
}

/**
 * 報名（報告 maze.enter）：付押金（現金）；一律租比賽甲板的組別替每個人租（效果 deck_rental）；開一趟 netrun（region 整筆放這一區的規則、三層、等級照組別、origin.by 是 maze）。
 * 開不起來（敵人查不到、生成不合格）整步不成立，押金不會收。不成立丟 ActionBlocked。
 */
export function enter(k: Kernel, state: GameState, bracketId: string, o: EnterOpts = {}): ReportDraft {
  const blocks = enterBlocks(k, state, bracketId, o.grade)
  if (blocks.length) throw new ActionBlocked(blocks.join(''))
  const rules = mazeRules(k)
  const b = rules.brackets[bracketId]!
  const g: BracketGrade = o.grade === undefined ? b.grades[0]! : b.grades.find((x) => x.grade === o.grade)!
  const party = partyOf(state)
  const id = `z${state.seq.uid + 1}`
  const changes: Change[] = [{ op: 'uid', advance: 1 }]
  if (g.deposit > 0) changes.push({ op: 'cash', delta: -g.deposit })
  const rented: ActorId[] = []
  const prior: Record<ActorId, string> = {}
  for (const who of party) {
    const r = rentalOf(state, who)
    if (b.deck && r) prior[who] = r
  }
  // 館方借比賽版（0ct 併入的 0i1 ①）：自己裝的不合這一組、或沒有能用的武器的人，槽裡改算借的那一套；結算時收回（closeRun）
  const lent = lendTo(k, state, b, party)
  // 租甲板與借構裝都寫 actor.ext.deck：同一次 resolve 一筆一筆套在同一份複製的狀態上，後一筆才看得到前一筆（分兩次算，後寫的會蓋掉先寫的）
  const effects: Effect[] = [
    ...(b.deck ? party.map((who): Effect => ({ kind: 'deck_rental', deck: b.deck!, who })) : []),
    ...lent.map((who) => ({ kind: 'deck_kit', ids: [...b.kit], who }) as Effect),
  ]
  if (effects.length) {
    const res = k.effects.resolve(effects, effectCtx(k, state, { source: 'builtin' }))
    if (res.errors.length) throw new ActionBlocked(`${b.deck ? `館方的比賽甲板${lent.length ? '或比賽版構裝' : ''}租不出來` : '館方的比賽版構裝借不出來'}：${res.errors.join('；')}`)
    changes.push(...res.changes)
    if (b.deck) rented.push(...party)
  }
  const origin: Origin = { by: ORIGIN_BY, ref: bracketId, ext: { maze: { id, bracket: bracketId, grade: g.grade } } }
  const maze: MazeState = { id, bracket: bracketId, grade: g.grade, deposit: g.deposit, rented, ...(lent.length ? { lent } : {}), ...(Object.keys(prior).length ? { prior } : {}), origin }
  changes.push(mazeChange(maze))
  const setup: Record<string, unknown> = {
    region: mazeRegion(rules), grade: g.grade, faction: rules.faction, layers: rules.layers.map((l) => l.name),
    ...(b.guard ? { encounter: [...b.guard] } : {}), ...(rules.defeat_event ? { defeat_event: rules.defeat_event } : {}), ...(o.seed !== undefined ? { seed: o.seed } : {}),
  }
  // 這一組不發甲板：用的是各人手上的那一副。潛入時租的甲板（租的蓋過自己的）要照實寫，不寫成自己的（0lc-C）
  const onRental = party.filter((who) => rentalOf(state, who) !== undefined)
  const deckLine = b.deck ? '館方發了比賽甲板，用完要還。'
    : onRental.length === 0 ? '用自己的甲板。'
    : onRental.length === party.length ? '用潛入時租的甲板。'
    : `${onRental.map((who) => entryWho(state, who)).join('、')}用潛入時租的甲板，其他人用自己的甲板。`
  const kitNames = b.kit.map((cid) => constructLabel(String(k.content.get('construct', cid)?.name ?? cid))).join('、')
  const kitLine = lent.length ? `館方借了比賽版構裝給${lent.map((who) => entryWho(state, who)).join('、')}（${kitNames}），只在館裡能用，打完收回。` : ''
  const lines = [`你在迷宮館報名了${b.name}，走進了前庭。`, deckLine, ...(kitLine ? [kitLine] : [])]
  const money = g.deposit > 0 ? `付了押金 ${formatAmount(g.deposit)} 現金；破關的獎金 ${formatAmount(g.prize)}（乘評價），沒闖過押金沒收。` : ''
  // 館方提供直播的機位（CYBERSPACE 8.2）：館的參數放在進場那一拍（tag live.house；直播開播時讀，不 import live）
  const beats: TimelineBeat[] = [
    { layer: 'net', ...(state.pc ? { actor: state.pc } : {}), text: lines[0]!, tag: 'maze.enter' },
    { layer: 'net', ...(state.pc ? { actor: state.pc } : {}), text: '館方提供直播的機位：觀看數算進評價，館方抽打賞的兩成。', tag: 'live.house', data: { house: { ...HOUSE } } },
  ]
  return draftOf(state, 'maze.enter', 'entered', `${lines.join('')}${money}`, changes, { lines, beats, launch: [{ kind: ACT_NETRUN, setup, origin }] })
}

// ---- 看這一趟 ----

interface Here {
  g: NonNullable<ReturnType<typeof gridHere>>
  maze: MazeState
  rules: MazeRules
  sheetId: string
  /** 地圖實例的 ext.net（netrun 寫、只讀格式） */
  net: Record<string, unknown>
}

/** 迷宮館的地圖實例（ext.net.region 是 maze）。 */
export function isMazeInstance(state: GameState, map: string): boolean {
  const net = state.maps.instances[map]?.ext?.net
  return isRecord(net) && net.region === REGION_ID
}

/** 現在站的位置（這一趟進行中、人站在迷宮館的地圖上）；不是是 null。 */
function hereOf(k: Kernel, state: GameState): Here | null {
  const maze = readMaze(state)
  if (!maze || maze.over) return null
  const g = gridHere(k, state)
  if (!g || !isMazeInstance(state, g.at.map)) return null
  const net = state.maps.instances[g.at.map]!.ext!.net as Record<string, unknown>
  return { g, maze, rules: mazeRules(k), sheetId: g.at.sheet, net }
}

/** 第幾層（從 0 起算）：照這一趟的圖的順序（ext.net.graph 的鍵）；找不到是 0。 */
export function layerIndexOf(state: GameState, map: string, sheet: string): number {
  const graph = state.maps.instances[map]?.ext?.net
  const keys = isRecord(graph) && isRecord(graph.graph) ? Object.keys(graph.graph) : []
  return Math.max(0, keys.indexOf(sheet))
}

const dcOf = (here: Here): number => (typeof here.net.dc === 'number' ? here.net.dc : 10)

/** 這一格有沒有處理過（寶箱打開過、機關解開過）。 */
const usedAt = (here: Here, x: number, y: number): boolean => here.g.sheetState.cells[pointKey(x, y)]?.used === true

/** 解機關的辦法實際擲哪個屬性：迷宮館在網內，體格由意志代替（CYBERSPACE 4.1 節；M3 審查應修 3）。 */
const attrOf = (k: Kernel, opt: SolveOption): AttrId => modeAttr(k.content, 'net', opt.attr as AttrId)

/** 隊上能解的辦法裡加值最高的那一組（辦法指定了就只看那一個）。 */
function bestSolver(k: Kernel, state: GameState, options: SolveOption[]): { id: ActorId; opt: SolveOption; mod: number } | null {
  let best: { id: ActorId; opt: SolveOption; mod: number } | null = null
  for (const id of partyOf(state)) {
    for (const opt of options) {
      const mod = checkParts(k.stats, state, id, { attr: attrOf(k, opt), ...(opt.skill ? { skill: opt.skill } : {}), tags: [] }).reduce((s, p) => s + p.value, 0)
      if (!best || mod > best.mod) best = { id, opt, mod }
    }
  }
  return best
}

const isRoll = (r: Pick<CheckRoll, 'degree'>): boolean => r.degree === 'critical' || r.degree === 'success'

/** 感載上限（核心的算法：衍生數值 load_cap，沒有就 20 ＋ 耐受的一半 ＋ 意志調整值 × 3）；探索中最多加到上限少一（過載是戰鬥裡的事）。 */
function loadRoom(k: Kernel, state: GameState, id: ActorId): number {
  const a = state.actors[id]!
  const bridge = a.ext.bridge as { tolerance?: unknown } | undefined
  const tolerance = typeof bridge?.tolerance === 'number' ? bridge.tolerance : 0
  const cap = k.stats.hasStat('load_cap') ? k.stats.stat(state, id, 'load_cap') : 20 + Math.floor(tolerance / 2) + attrMod(k.stats.effectiveAttr(state, id, 'resolve')) * 3
  return Math.max(0, Math.max(1, cap) - 1 - a.load)
}

// ---- 機關 ----

/** 站在旁邊的機關（還沒解開的）。 */
function puzzleNeighbours(here: Here): MarkerDef[] {
  const out: MarkerDef[] = []
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
    const m = here.g.sheet.markerAt(here.g.at.x + dx, here.g.at.y + dy)
    if (m && m.mark === 'm' && here.g.sheet.kindAt(m.at[0], m.at[1]) === 'net_puzzle') out.push(m)
  }
  return out
}

/** 這個機關現在解不解得了（markerId 沒寫是站在旁邊的第一個）；能是 null。 */
export function solveBlock(k: Kernel, state: GameState, markerId?: string, option?: string): string | null {
  const here = hereOf(k, state)
  if (!here) return '現在不在迷宮館裡。'
  if (state.battle) return BUSY
  const marker = markerId === undefined ? puzzleNeighbours(here)[0] : here.g.sheet.marker(markerId)
  if (!marker || marker.mark !== 'm') return markerId === undefined ? '旁邊沒有機關。' : `這一層沒有「${markerId}」這個機關。`
  if (here.g.sheet.kindAt(marker.at[0], marker.at[1]) !== 'net_puzzle') return `「${marker.name}」已經解開了。`
  if (Math.abs(marker.at[0] - here.g.at.x) + Math.abs(marker.at[1] - here.g.at.y) !== 1) return `「${marker.name}」離這裡太遠了，要走到它旁邊。`
  if (option !== undefined && !here.rules.solve.some((o) => o.id === option)) return `沒有「${option}」這個辦法（${here.rules.solve.map((o) => o.id).join('、')}）。`
  if (!partyOf(state).length) return '隊上沒有人。'
  return null
}

/**
 * 解機關（報告 maze.use）：介面、街頭直覺或體格三選一（option 沒寫是隊上加值最高的那一個辦法）對這張地圖的 DC（照等級）；
 * 成功那一格變成地板；失敗解的人感載加 puzzle_load（照等級乘），可以再試。
 */
export function solve(k: Kernel, state: GameState, markerId?: string, option?: string): ReportDraft {
  const block = solveBlock(k, state, markerId, option)
  if (block) throw new ActionBlocked(block)
  const here = hereOf(k, state)!
  const marker = markerId === undefined ? puzzleNeighbours(here)[0]! : here.g.sheet.marker(markerId)!
  const options = option === undefined ? here.rules.solve : here.rules.solve.filter((o) => o.id === option)
  const pick = bestSolver(k, state, options)!
  const dc = dcOf(here)
  const roll = rollCheck(k.stats, state, {
    actor: pick.id, attr: attrOf(k, pick.opt), ...(pick.opt.skill ? { skill: pick.opt.skill } : {}), dc,
    purpose: `maze/${here.maze.id}/solve/${here.sheetId}/${marker.id}`, tags: ['maze', 'puzzle'],
  })
  const ok = isRoll(roll)
  const who = entryWho(state, pick.id)
  const skill = pick.opt.skill ? `（${k.stats.skillName(pick.opt.skill)}）` : `（${pick.opt.name}）`
  const beat: TimelineBeat = {
    layer: 'net', actor: pick.id, tag: 'maze.roll', roll, data: { dc, option: pick.opt.id },
    text: `${who}解「${marker.name}」${skill}：${DEGREE_NAME[roll.degree]}（骰 ${roll.natural}，合計 ${roll.total}，對 DC ${roll.dc}）`,
  }
  const changes: Change[] = [{ op: 'rng', advance: 1 }]
  if (ok) {
    changes.push({ op: 'map.sheet', map: here.g.at.map, sheet: here.sheetId, cells: { [pointKey(marker.at[0], marker.at[1])]: { kind: 'floor', used: true } } })
    const lines = [`${who}解開了「${marker.name}」，路通了。`]
    return draftOf(state, 'maze.use', 'solved', lines.join(''), changes, { lines, beats: [beat] })
  }
  const add = Math.round(here.rules.puzzle_load * (here.rules.load_mult[here.maze.grade - 1] ?? 1))
  const room = Math.min(add, loadRoom(k, state, pick.id))
  if (room > 0) changes.push({ op: 'actor.track', id: pick.id, track: 'load', delta: room })
  const lines = [`${who}沒能解開「${marker.name}」，被機關反灌了一下。可以再試。`]
  return draftOf(state, 'maze.use', 'solve_fail', `${lines.join('')}感載 +${room}。`, changes, { lines, beats: [beat] })
}

// ---- 寶箱 ----

/** 這個寶箱現在開不開得了（站在上面）；能是 null。 */
export function openBlock(k: Kernel, state: GameState, markerId?: string): string | null {
  const here = hereOf(k, state)
  if (!here) return '現在不在迷宮館裡。'
  if (state.battle) return BUSY
  const standing = here.g.sheet.markerAt(here.g.at.x, here.g.at.y)
  const marker = markerId === undefined ? standing : here.g.sheet.marker(markerId)
  if (!marker || marker.mark !== 'a') return markerId === undefined ? '這裡沒有寶箱。' : `這一層沒有「${markerId}」這個寶箱。`
  if (marker.id !== standing?.id) return `「${marker.name}」要站在上面才打得開。`
  if (usedAt(here, marker.at[0], marker.at[1])) return `「${marker.name}」已經打開過了，裡面空了。`
  if (!tableOf(k, 'chest', here.rules)) return '館方還沒有準備寶箱的獎品。'
  return null
}

/** 擲一張表的一列：效果經 k.effects.resolve（內建的來源），籌碼另外算。壞掉的列不給東西（回傳 problem）。 */
interface Rolled {
  changes: Change[]
  lines: string[]
  chips: number
  /** 這一列要再擲獎品表 */
  prize: boolean
  name: string
}

/** 五個數字（照等級）的欄位換成這一級的那一個。 */
function scaleByGrade(v: unknown, grade: number): unknown {
  if (Array.isArray(v) && v.length === 5 && v.every((n) => typeof n === 'number')) return v[grade - 1]
  if (Array.isArray(v)) return v.map((x) => scaleByGrade(x, grade))
  if (isRecord(v)) return Object.fromEntries(Object.entries(v).map(([key, x]) => [key, scaleByGrade(x, grade)]))
  return v
}

function rollTable(k: Kernel, state: GameState, table: MazeTable, grade: number, purpose: string): Rolled | { problem: string } {
  const rng = deriveRng(state.rng, purpose)
  const row: TableRow = rng.weighted(table.rows, (r) => r.weight)
  const name = row.name ?? '東西'
  let chips = 0
  if (row.chips !== undefined) chips = typeof row.chips === 'number' ? row.chips : rng.int(row.chips[0], row.chips[1])
  const changes: Change[] = []
  const lines: string[] = []
  if (row.give?.length) {
    const res = k.effects.resolve(scaleByGrade(row.give, grade) as Effect[], effectCtx(k, state, { source: 'builtin', grade: grade as never }))
    if (res.errors.length) return { problem: res.errors[0]! }
    changes.push(...res.changes)
    lines.push(...res.lines)
  }
  return { changes, lines, chips, prize: row.prize === true, name }
}

/** 一次獎勵：擲寶箱表（或獎品表），列上寫再擲獎品表的接著擲一次獎品表（不再往下）。回傳要加的變更、句子與籌碼數。 */
function reward(k: Kernel, state: GameState, here: Pick<Here, 'rules' | 'maze'>, kind: 'chest' | 'prize', purpose: string): { changes: Change[]; lines: string[]; chips: number; names: string[] } {
  const out = { changes: [] as Change[], lines: [] as string[], chips: 0, names: [] as string[] }
  const table = tableOf(k, kind, here.rules)
  if (!table) return out
  let current: Rolled | { problem: string } = rollTable(k, state, table, here.maze.grade, purpose)
  for (let depth = 0; depth < 2; depth++) {
    if ('problem' in current) {
      out.lines.push('裡面的東西壞掉了，什麼都沒拿到。')
      return out
    }
    out.changes.push(...current.changes)
    out.chips += current.chips
    out.names.push(current.name)
    out.lines.push(`${current.name}${current.lines.length ? `：${current.lines.join('；')}` : ''}。`)
    if (!current.prize) return out
    const prizes = tableOf(k, 'prize', here.rules)
    if (!prizes) return out
    current = rollTable(k, state, prizes, here.maze.grade, `${purpose}/prize`)
  }
  return out
}

const chipChange = (maze: Pick<MazeState, 'id'>, n: number): Change[] => (n > 0 ? [{ op: 'counter', key: chipKey(maze.id), delta: n }] : [])

/** 倍率的說法：2 是「加倍」，其餘寫「×1.5」。 */
const multWord = (mult: number): string => (mult === 2 ? '加倍' : `×${mult}`)

/** 這一層開出來的籌碼照館方的「加碼」乘（只管接到的那一層與下一層；0lf-B）；回傳實際的枚數與要寫給玩家的那一句尾巴。 */
function boostedChips(state: GameState, m: Pick<MazeState, 'id'>, layer: number, chips: number): { chips: number; note: string } {
  const mult = boostMult(state, m, layer)
  if (chips <= 0 || mult === 1) return { chips, note: '' }
  return { chips: Math.round(chips * mult), note: `（館方的加碼：原本 ${chips} 枚，${multWord(mult)}）` }
}

/** 開寶箱開出一場戰鬥（寶箱怪、警報節點叫出來的小兵）：Launch；origin.ext 帶 netrun 認得的 net（run、map、sheet、node、region、dc），讓全員拔線、戰敗都由 netrun 收尾。 */
function fightLaunch(k: Kernel, state: GameState, here: Pick<Here, 'rules' | 'maze' | 'net'>, at: { map: string; sheet: string }, node: string, extra: Record<string, unknown>): Launch {
  const runId = activeRunId(k, state)
  if (!runId) throw new ActionBlocked('現在沒有在網內的行程裡。')
  const rules = here.rules
  const region = mazeRegion(rules)
  const foes: UnitRef[] = rules.mimic_foes.map((rank, n) => ({ from: 'enemy_pick', faction: rules.faction, grade: here.maze.grade, rank, seed: `${here.maze.id}/${node}/${n}` }))
  const ext: Record<string, unknown> = {
    net: { run: runId, map: at.map, sheet: at.sheet, node, region: REGION_ID, dc: typeof here.net.dc === 'number' ? here.net.dc : 10, reinforce: {}, locate_rounds: 3 },
    maze: { id: here.maze.id, ...extra },
    ...(rules.defeat_event ? { defeat_event: rules.defeat_event } : {}),
  }
  const field: Record<string, boolean | number> = {}
  if (region.safe === true) field.safe = true
  return {
    kind: 'battle',
    setup: {
      mode: 'net', grade: here.maze.grade as never, cover: clone(region.cover) as never, field,
      allies: partyOf(state).map((id) => ({ from: 'actor', id })), foes,
      origin: { escapable: true, place: `迷宮館・${node.startsWith('alarm') ? '警報節點' : '寶箱怪'}`, faction: rules.faction },
    },
    origin: { by: ORIGIN_BY, ref: here.maze.id, ext },
  }
}

/**
 * 開寶箱（報告 maze.use）：一成是寶箱怪（開一場遭遇：兩個小兵；打贏才給箱子裡的東西），其餘擲寶箱表一次（照權重）。
 * 籌碼記在計數器，結算時換現金；打開之後那一格記成處理過。
 */
export function open(k: Kernel, state: GameState, markerId?: string): ReportDraft {
  const block = openBlock(k, state, markerId)
  if (block) throw new ActionBlocked(block)
  const here = hereOf(k, state)!
  const marker = here.g.sheet.markerAt(here.g.at.x, here.g.at.y)!
  const purpose = `maze/${here.maze.id}/chest/${here.sheetId}/${marker.id}`
  const changes: Change[] = [{ op: 'rng', advance: 1 }]
  if (deriveRng(state.rng, `${purpose}/mimic`).next() < here.rules.mimic) {
    const launch = fightLaunch(k, state, here, here.g.at, marker.id, { chest: marker.id })
    const lines = [`「${marker.name}」突然張開了嘴：是寶箱怪！`]
    return draftOf(state, 'maze.use', 'mimic', lines.join(''), changes, { lines, launch: [launch] })
  }
  const got = reward(k, state, here, 'chest', purpose)
  const chips = boostedChips(state, here.maze, layerIndexOf(state, here.g.at.map, here.sheetId), got.chips)
  changes.push(...got.changes, ...chipChange(here.maze, chips.chips), { op: 'map.sheet', map: here.g.at.map, sheet: here.sheetId, cells: { [pointKey(marker.at[0], marker.at[1])]: { used: true } } })
  const lines = [`打開了「${marker.name}」。`, ...got.lines, ...(chips.note ? [chips.note] : [])]
  return draftOf(state, 'maze.use', 'chest', `${lines.join('')}${chips.chips > 0 ? `比賽籌碼 ${chips.chips} 枚。` : ''}`, changes, { lines })
}

// ---- 這一格與旁邊能做的事 ----

/** 一個標記現在能做的事（寶箱站在上面、機關站在旁邊）。 */
export function usesOfMarker(k: Kernel, state: GameState, marker: MarkerDef): GridUse[] {
  const here = hereOf(k, state)
  if (!here) return []
  if (marker.mark === 'a') return [{ id: 'open', name: '開寶箱', block: openBlock(k, state, marker.id) }]
  if (marker.mark === 'm') return here.rules.solve.map((o) => ({ id: `solve:${o.id}`, name: `解機關（${o.name}）`, block: solveBlock(k, state, marker.id, o.id) }))
  return []
}

/**
 * 做一件事：id 是 open（開寶箱）或 solve:<辦法>（解機關）；at 是標記的 id（沒寫是站著的那一格，機關沒寫是旁邊的第一個）。回傳報告草稿；不成立丟 ActionBlocked。
 */
export function useMaze(k: Kernel, state: GameState, id: string, at?: string): ReportDraft {
  if (id === 'open') return open(k, state, at)
  if (id === 'solve') return solve(k, state, at)
  if (id.startsWith('solve:')) return solve(k, state, at, id.slice('solve:'.length))
  throw new ActionBlocked(`這裡沒有「${id}」可以做。`)
}

/** 站在旁邊的機關與腳下的寶箱（給 mazeView）。 */
export function nearUses(k: Kernel, state: GameState): Array<{ marker: MarkerDef; kind: 'puzzle' | 'chest'; uses: GridUse[] }> {
  const here = hereOf(k, state)
  if (!here) return []
  const out: Array<{ marker: MarkerDef; kind: 'puzzle' | 'chest'; uses: GridUse[] }> = []
  for (const m of puzzleNeighbours(here)) out.push({ marker: m, kind: 'puzzle', uses: usesOfMarker(k, state, m) })
  const standing = here.g.sheet.markerAt(here.g.at.x, here.g.at.y)
  if (standing?.mark === 'a') out.push({ marker: standing, kind: 'chest', uses: usesOfMarker(k, state, standing) })
  return out
}

// ---- 掛點：探索回合、戰鬥結束、警報節點 ----

export interface RunLike {
  id: string
  layer: number
  origin: Origin
}

/** 掛點 netrun.round：過了一個探索回合，這一層加一（計數器是加法：一段路好幾格時每一格各問一次）。 */
export function onRound(state: GameState, run: RunLike): Change[] | undefined {
  const m = readMaze(state)
  if (!m || m.over || run.origin.by !== ORIGIN_BY) return undefined
  return [{ op: 'counter', key: roundKey(m.id, run.layer), delta: 1 }]
}

/** 戰鬥的結束：把這一場的回合數加進那一層、倒下的人次加進去；寶箱怪打贏了才給箱子裡的東西。 */
export function onBattleEnd(k: Kernel, state: GameState, battle: { round: number; origin: { ext?: Record<string, unknown> }; units: Record<string, { side: string; out?: string }> }, outcome: string): { changes: Change[]; lines: string[] } | undefined {
  const m = readMaze(state)
  const link = battle.origin.ext?.net
  if (!m || m.over || !isRecord(link) || link.run !== activeRunId(k, state) || typeof link.map !== 'string' || !isMazeInstance(state, link.map)) return undefined
  const layer = layerIndexOf(state, link.map, typeof link.sheet === 'string' ? link.sheet : '')
  const changes: Change[] = [{ op: 'counter', key: roundKey(m.id, layer), delta: Math.max(1, battle.round) }]
  const downs = Object.values(battle.units).filter((u) => u.side === 'ally' && (u.out === 'down' || u.out === 'burnout' || u.out === 'pinned')).length
  if (downs > 0) changes.push({ op: 'counter', key: downKey(m.id), delta: downs })
  const lines: string[] = []
  const mine = battle.origin.ext?.maze
  // 寶箱怪打贏了：箱子裡的東西給你（那一格 netrun 已經記成處理過）
  if (outcome === 'win' && isRecord(mine) && typeof mine.chest === 'string') {
    const rules = mazeRules(k)
    const got = reward(k, state, { rules, maze: m }, 'chest', `maze/${m.id}/mimic/${link.sheet as string}/${mine.chest}`)
    const chips = boostedChips(state, m, layer, got.chips)
    changes.push({ op: 'rng', advance: 1 }, ...got.changes, ...chipChange(m, chips.chips))
    lines.push('寶箱怪倒下了，箱子裡的東西是你的：', ...got.lines, ...(chips.note ? [chips.note] : []))
  }
  return { changes, lines }
}

/** 掛點 grid.onEnter：踩到警報節點，叫出兩個小兵打一場（館裡的警報節點不加追蹤度）。 */
export function onEnterAlarm(ctx: GridCtx): GridEffect | void {
  const k = ctx.k as Kernel
  const state = ctx.state
  const here = hereOf(k, state)
  if (!here || here.g.at.map !== ctx.at.map) return undefined
  const traps = isRecord(here.net.traps) ? here.net.traps[ctx.at.sheet] : undefined
  const hit = Array.isArray(traps) && traps.some((t) => isRecord(t) && t.kind === 'net_alarm' && t.used !== true && Array.isArray(t.at) && t.at[0] === ctx.at.x && t.at[1] === ctx.at.y)
  if (!hit) return undefined
  const runId = activeRunId(k, state)
  if (!runId) return undefined
  const launch = fightLaunch(k, state, here, ctx.at, `alarm:${ctx.at.x},${ctx.at.y}`, {})
  return { launch: [launch], stop: true, line: '踩到了警報節點：館方叫出了兩個關卡小兵。' }
}

// ---- 層與層之間的休息 ----

/** 往下一層之後（掛點 report.after，netrun.descend）：感載減 rest_load（RAM 在戰鬥外本來就是滿的）。 */
export function restDraft(k: Kernel, state: GameState): ReportDraft {
  const rules = mazeRules(k)
  const changes: Change[] = []
  for (const id of partyOf(state)) {
    const cut = Math.min(rules.rest_load, state.actors[id]!.load)
    if (cut > 0) changes.push({ op: 'actor.track', id, track: 'load', delta: -cut })
  }
  const lines = ['層與層之間有一個館方的休息點：你們歇了一口氣，感載消退了一些，RAM 回滿。']
  return draftOf(state, 'maze.rest', 'rest', lines.join(''), changes, { lines })
}

/** 這一趟是不是迷宮館開的（用 report.after 判斷剛過的是不是往下一層）。 */
export function descendedInMaze(k: Kernel, state: GameState, action: string): boolean {
  return action === 'netrun.descend' && !!hereOf(k, state)
}

// ---- 館方的「加碼」（事件 nt_isle_bonus；0lf-B） ----

/**
 * 事件 nt_isle_bonus 留下的旗標（接受：isle:double_reward；討價還價成功：isle:half_bonus）在這一趟迷宮館裡被讀到時（掛點 report.after，事件那一份報告之後）：
 * 記下是在哪一層接的與倍率（計數器 maze:<id>:boost、boostpct）、把旗標清掉，發一份 maze.bonus 把「加碼管哪幾層、多少倍」寫給玩家。
 * 加碼管接到的那一層與下一層：這兩層開寶箱拿到的籌碼乘倍率；最後一層（館主廳）在範圍內時，破關獎金與獎品室的籌碼也乘（結算 closeRun 讀）。
 * 同一趟已經記過了不再記（旗標照樣清掉）；沒有在迷宮館的地圖上（讀不到現在在哪一層）先不動，等下一份報告。
 */
export function boostDraft(k: Kernel, state: GameState): ReportDraft | undefined {
  const double = state.flags[FLAG_DOUBLE] === true
  const half = state.flags[FLAG_HALF] === true
  if (!double && !half) return undefined
  const here = hereOf(k, state)
  if (!here) return undefined
  const m = here.maze
  const clear: Change[] = [...(double ? [{ op: 'flag', key: FLAG_DOUBLE, value: null } as Change] : []), ...(half ? [{ op: 'flag', key: FLAG_HALF, value: null } as Change] : [])]
  if (boostOf(state, m)) return draftOf(state, 'maze.bonus', 'ignored', '館方的加碼已經算過了。', clear, { lines: ['這一趟的加碼已經算過了，館方沒有再加。'] })
  const at = layerIndexOf(state, here.g.at.map, here.sheetId)
  const pct = double ? BOOST_PCT.double : BOOST_PCT.half
  const mult = pct / 100
  const names = here.rules.layers
  const last = names.length - 1
  const covered = [at, at + 1].filter((i) => i <= last)
  const where = covered.map((i) => `「${names[i]?.name ?? `第 ${i + 1} 層`}」`).join('與')
  const lines = [
    `${double ? '館方記下了你的加碼' : '討價還價成功，館方讓了一步'}：${where}的寶箱籌碼${multWord(mult)}${covered.includes(last) ? `，破關獎金與獎品室的籌碼也${multWord(mult)}` : ''}。`,
  ]
  const changes: Change[] = [{ op: 'counter', key: boostKey(m.id), delta: at + 1 }, { op: 'counter', key: boostPctKey(m.id), delta: pct }, ...clear]
  return draftOf(state, 'maze.bonus', double ? 'double' : 'half', lines.join(''), changes, { lines })
}

// ---- 結算（掛點 netrun.close） ----

/** 直播的觀看數把評價往上修幾級：條件 live_on 有人註冊才問（沒裝 live 就是 0）；爆與熱各自的級數放在規則 live（暫定）。 */
export function liveLevels(k: Kernel, state: GameState, rules: MazeRules): { up: number; tier?: string } {
  if (!k.conditions.kinds().includes('live_on')) return { up: 0 }
  const ctx = { state, stats: k.stats, timeRules: k.timeRules }
  if (k.conditions.test({ kind: 'live_on', tier_min: 'boom' }, ctx)) return { up: rules.live.blast, tier: 'blast' }
  if (k.conditions.test({ kind: 'live_on', tier_min: 'hot' }, ctx)) return { up: rules.live.hot, tier: 'hot' }
  return { up: 0 }
}

/**
 * 這一趟結束了（outcome：done、left、retreat、located、defeat）：破關（done）照總回合數對標準的比例與倒下的人數評價，
 * 獎金乘評價、退押金、獎品表擲一次、籌碼換現金；其餘（打輸、全員拔線、中途登出）押金沒收、籌碼照算到那一刻。收回比賽甲板、計數器歸零。
 * 回傳併進結束那份報告的變更與句子；state.ext.maze 記下結果（over），由 report.after 發 maze.result 再清掉。
 */
export function closeRun(k: Kernel, state: GameState, run: RunLike, outcome: string): { changes: Change[]; lines: string[]; head?: string } | undefined {
  const m = readMaze(state)
  if (!m || m.over || run.origin.by !== ORIGIN_BY) return undefined
  const rules = mazeRules(k)
  const tally = tallyOf(state, m, rules.layers.length)
  const rounds = tally.rounds.reduce((s, n) => s + n, 0)
  const standard = rules.layers.reduce((s, l) => s + l.standard, 0)
  const bracket: BracketDef | undefined = rules.brackets[m.bracket]
  const g = bracket?.grades.find((x) => x.grade === m.grade)
  const done = outcome === 'done'
  const changes: Change[] = []
  const lines: string[] = []
  let chips = tally.chips
  let prize = 0
  let refund = 0
  let rating: string | undefined
  let mult: number | undefined
  let boost = 1
  let liveUp: number | undefined
  let liveTier: string | undefined
  if (done) {
    const base = rate(rules, rounds, standard, tally.downs)
    // 直播的觀看數是評價的第三項（有人註冊條件 live_on 才問；這一刻直播還開著：activity.end 在 netrun.close 後面才發）
    const live = liveLevels(k, state, rules)
    const row = liftRating(rules, base, live.up)
    rating = row.rating
    mult = row.mult
    // 館方的「加碼」管到最後一層時，破關獎金與獎品室的籌碼乘它（0lf-B）；沒管到就照舊
    boost = boostMult(state, m, rules.layers.length - 1)
    prize = Math.round((g?.prize ?? 0) * row.mult * boost)
    refund = m.deposit
    lines.push(`破關了，評價 ${row.rating}。`)
    if (boost !== 1) lines.push(`館方的加碼算在最後一層：破關獎金${multWord(boost)}。`)
    if (row.rating !== base.rating) lines.push(`直播的觀看數很高，評價從 ${base.rating} 往上修了一級。`)
    liveUp = rules.rating.indexOf(base) - rules.rating.indexOf(row)
    liveTier = live.tier
    // 館主的獎品表擲一次
    const got = reward(k, state, { rules, maze: m }, 'prize', `maze/${m.id}/prize`)
    changes.push({ op: 'rng', advance: 1 }, ...got.changes)
    const prizeChips = boost !== 1 ? Math.round(got.chips * boost) : got.chips
    chips += prizeChips
    if (got.lines.length) lines.push('獎品室：', ...got.lines)
    if (boost !== 1 && got.chips > 0) lines.push(`（獎品室的籌碼也${multWord(boost)}：${got.chips} → ${prizeChips} 枚。）`)
  } else {
    lines.push('你被送回了館方的回復室。押金沒收了，籌碼照算到這一刻。')
  }
  const chipCash = chips * rules.chip
  const cash = refund + prize + chipCash
  if (cash > 0) changes.push({ op: 'cash', delta: cash })
  // 收回比賽甲板
  // 收回館方的比賽甲板；報名前身上租的是潛艙店那一副的，換回那一副（不是收成沒有：人還在潛入中，M3 審查應修 4）。
  // 收回館方借的比賽版構裝（0ct）：自己裝的那幾件照舊算回來。兩種都寫 actor.ext.deck，同一次 resolve（後一筆看得到前一筆）
  const back: Effect[] = [
    ...(m.rented.length && k.effects.has('deck_rental') ? m.rented.filter((id) => !!state.actors[id]).map((who) => ({ kind: 'deck_rental', deck: m.prior?.[who] ?? null, who }) as Effect) : []),
    ...(m.lent?.length && k.effects.has('deck_kit') ? m.lent.filter((id) => !!state.actors[id]).map((who) => ({ kind: 'deck_kit', ids: null, who }) as Effect) : []),
  ]
  if (back.length) {
    const res = k.effects.resolve(back, effectCtx(k, state, { source: 'builtin' }))
    if (!res.errors.length) changes.push(...res.changes)
  }
  changes.push(...resetTally(state, m, rules.layers.length))
  const result: MazeResult = {
    outcome, ...(rating ? { rating, mult } : {}), ...(boost !== 1 ? { boost } : {}), ...(liveTier ? { live_tier: liveTier, live_up: liveUp ?? 0 } : {}), rounds, standard, downs: tally.downs, chips, prize, refund, forfeited: done ? 0 : m.deposit, chipCash,
    lines: lines.filter((l) => l.length > 0),
  } as MazeResult
  changes.push(mazeChange({ ...m, over: result }))
  return { changes, lines, ...(headOf(outcome, tally.downs) ? { head: headOf(outcome, tally.downs)! } : {}) }
}

/**
 * 收尾那一句的開頭照實際結果寫（0ll-D；netrun 的 SUMMARY 是各區共用的字）：拔線不是「東西都帶走了」（押金沒收、被送回回復室）；
 * 打輸或投降時沒有人倒下（倒下 0 人次）就不寫「倒下的人身體還是要歇」（沒有人倒就沒有燒傷，實際馬上能再報名）。其餘照 netrun 的。
 */
function headOf(outcome: string, downs: number): string | undefined {
  if (outcome === 'left' || outcome === 'retreat') return '你拔線退出了比賽。'
  if (outcome === 'defeat' && downs <= 0) return '館方的熔斷保護：沒有加沉溺、沒有人被扣線，這一場也沒有人倒下。'
  return undefined
}

/** 結算之後（報告套用完、ext.maze 有 over）：發 maze.result 並把狀態清乾淨。 */
export function resultDraft(state: GameState, m: MazeState): ReportDraft {
  const r = m.over!
  const done = r.outcome === 'done'
  const nums = `回合 ${r.rounds}／標準 ${r.standard}，倒下 ${r.downs} 人次，籌碼 ${r.chips} 枚（換 ${formatAmount(r.chipCash)}）`
  const summary = done
    ? `迷宮館結算：評價 ${r.rating}（×${r.mult}${r.boost ? `，加碼 ×${r.boost}` : ''}）。${nums}。獎金 ${formatAmount(r.prize)}、押金 ${formatAmount(r.refund)} 退回。`
    : `迷宮館結算：這一趟沒闖過。${nums}。押金 ${formatAmount(r.forfeited)} 沒收。`
  const lines = done ? [`你闖過了迷宮館，評價 ${r.rating}。`] : ['你沒能闖過迷宮館，在回復室醒了過來。']
  const beat: TimelineBeat = { layer: 'net', ...(state.pc ? { actor: state.pc } : {}), text: lines[0]!, tag: 'maze.result', data: clone(r) as unknown as Record<string, unknown> }
  return draftOf(state, 'maze.result', done ? (r.rating ?? 'done') : 'forfeit', summary, [mazeChange(null)], { lines, beats: [beat] })
}

/** 一份有 over 的狀態（等著發結果）。 */
export const pendingResult = (state: GameState): MazeState | null => {
  const m = readMaze(state)
  return m?.over ? m : null
}

