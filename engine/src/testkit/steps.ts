// 測試基礎建設：M2 的步驟（dev/work/M2-smoke.md 第 3、4 點）。冒煙測試與種子重播共用同一組：
// 一個步驟是「玩家做的一件事」，走和介面一樣的路（匯出的純函式拿報告草稿、交給 Game.commit），不碰狀態。
// 種子重播用 { type: 'm2', do: <名字>, ...參數 } 呼叫（見 repro.ts）；冒煙測試直接 import 這裡的函式。

import type { Report, ReportDraft } from '../core/types'
import { goalAt, readRun, chooseBranch, chooseFace, retreat } from '../features/commission'
import { acceptDefeat } from '../features/defeat'
import { askGuard, contactView as exploreContactView, exploreFeature, guardView, unlock, unlockBlock } from '../features/explore'
import { gridHere } from '../core'
import { accept, board, go, latestJob, scout } from '../features/fixer'
import { join, muster } from '../features/roster'
import { rentDraft } from '../features/home'
import { sleepDraft } from '../features/rest'
import { checkout } from '../features/trade'
import { advance, alight, board as boardRide, wait } from '../features/transit'
import { shift } from '../features/work'
import { exit as diveExit, go as diveGo } from '../features/dive'
import { logout as netLogout } from '../features/netrun'
import { buildCreationReport } from '../features/creation'
import type { CreationDraft } from '../features/creation'
import { installDraft as cyberInstallDraft } from '../features/cyberware'
import { chooseDraft as contractChooseDraft, contractOf } from '../features/contract'
import { orderDraft as unregOrderDraft, pendingParts } from '../features/unreg'
import { tutorDraft } from '../features/abilities'
import { detoxDraft, useDraft as drugUseDraft } from '../features/drugs'
import { learnDraft as nightLearnDraft } from '../features/nightclass'
import { sceneAct } from '../features/scene'
import type { SceneInput } from '../features/scene'
import type { Game } from '../shell/game'
import { FIXER, RUNNER, engageContact, fightOut, markerAt, passTime, passUntil, untilIdle, stroll, walkAcross, walkTo } from './scenarios'
import { diveIn, mazeSignUp, netUse, netWalkTo, playMaze, playNetStage, refitForRookie } from './scenariosNet'
import { meet } from './people'
import { applyEffects, giveItem, giveMoney, giveProduct, standAt } from './scenariosBody'
import { giveInsight, openScene, sceneEndTurn, stopScene } from './scenePlay'

type Cell = [number, number]

/** 一張版面上第一個標了這個記號（X 撤離點、T 目標……）的格子的 id。找不到是 null。 */
export function markerByMark(game: Game, mark: string): string | null {
  const at = game.state.maps.at
  if (!at) return null
  const def = game.k.content.get<{ id: string; sheets?: Array<{ id: string; cells?: Array<{ id: string; mark: string; at: Cell }> }> }>('special_map', game.state.maps.instances[at.map]!.def)
  return def?.sheets?.find((s) => s.id === at.sheet)?.cells?.find((c) => c.mark === mark)?.id ?? null
}

/** 這一段的 ★ 在現在站的這張圖頁上的哪一格（goalAt）；階段已經過了、地圖沒開、或 ★ 在別的圖頁是 null。 */
export function starCell(game: Game): Cell | null {
  const run = readRun(game.state)
  const at = game.state.maps.at
  if (!run || run.step !== 'play' || !at) return null
  const star = goalAt(game.k, game.state, run)
  return star && star.sheet === at.sheet ? [star.at[0], star.at[1]] : null
}

/**
 * 副本地圖上的一段路（walkThrough、clearStage）：between 是每走一趟、每打完一場之後先做的事（例：把眼前的事件走完；預設不做）。
 * doors：路被上鎖的門擋住時對那扇門動手（強攻破門、潛行與交涉撬鎖；一扇門最多六次），開了再接著走；預設不動手（照舊丟錯）。
 * clearStage 會開：同一張圖的下一段接著上一段結束的位置走（0la-A），目標可能在一扇上鎖的門後面。
 */
export interface StageWalkOptions {
  between?: () => void
  doors?: boolean
}

/** 站的格子上下左右、這張圖頁實例上還是上鎖的門（kind 是 door_locked）；hint 給了就只看那一格。沒有是 null。 */
function lockedDoorNextTo(game: Game, hint?: readonly [number, number]): Cell | null {
  const here = gridHere(game.k, game.state)
  if (!here) return null
  const near: Cell[] = hint ? [[hint[0], hint[1]]] : [[here.at.x, here.at.y - 1], [here.at.x + 1, here.at.y], [here.at.x, here.at.y + 1], [here.at.x - 1, here.at.y]]
  return near.find(([x, y]) => Math.abs(x - here.at.x) + Math.abs(y - here.at.y) === 1 && here.sheet.inBounds(x, y) && here.sheet.kindAt(x, y) === 'door_locked') ?? null
}

/** 對身邊一扇上鎖的門動手一次（unlock；強攻破門，潛行與交涉的路上撬鎖）。動不了手（有憑證、遭遇卡待選……）回傳 null。 */
function openDoor(game: Game, at: Cell): Report[] | null {
  const how = unlockBlock(game.k, game.state, at, 'break') === null ? 'break' : unlockBlock(game.k, game.state, at, 'pick') === null ? 'pick' : null
  if (!how) return null
  return game.commit(unlock(game.k, game.state, at, how))
}
/** reports 是每一份報告；lost 是打輸的那一場的結果（戰敗等著，由呼叫的人處理），沒有輸是 null。 */
export interface StageWalkResult {
  reports: Report[]
  lost: string | null
}

/** 眼前的遭遇卡都選開戰（engageContact）、每一場都打完（最多六場）；打輸就停。 */
async function fightAll(game: Game, o: StageWalkOptions): Promise<StageWalkResult> {
  const reports: Report[] = []
  for (let i = 0; i < 6; i++) {
    reports.push(...engageContact(game))
    if (!game.battle) break
    const r = (await fightOut(game))!
    reports.push(...r.reports)
    o.between?.()
    if (r.outcome !== 'win') return { reports, lost: r.outcome }
  }
  return { reports, lost: null }
}

/**
 * 在副本的地圖上走到一個地方（標記 id 或座標）。0ew-2 之後守衛從遠處就看得到人、走到守衛旁邊也跳遭遇卡，路會走到一半被截住：
 * 卡一律選開戰、打完再接著走，直到走到、或沒有新的卡與戰鬥為止（最多八趟）。
 * 路線上有守衛站的格子時，核心照出發那一刻的位置擋下（停在他前面一格）；巡邏的人路上走開了，所以沒有跳卡也再走一次。
 * 同一個地方被同一個原因擋兩次（鎖著的門、不走開的守衛）丟錯，寫法和 walkTo 一樣。
 * 第一趟走不過去丟錯；mayStay 時第一趟走不過去（多半是已經站在那裡）就算了；之後的趟數走不過去（已經到了）就停。打輸就停（不丟錯）。
 */
export async function walkThrough(game: Game, to: string | Cell, o: StageWalkOptions & { mayStay?: boolean } = {}): Promise<StageWalkResult> {
  const reports: Report[] = []
  const map = game.state.maps.at?.map
  let lastBlock: string | null = null
  let tries = 0
  // 被上鎖的門擋住（o.doors）：動手一次；開了或還沒開都再走一次（同一扇門最多六次，不算進八趟）
  const door = (at: Cell | null): boolean => {
    if (!o.doors || !at || tries >= 6) return false
    const r = openDoor(game, at)
    if (!r) return false
    tries++
    reports.push(...r)
    o.between?.()
    return true
  }
  for (let i = 0; i < 8; i++) {
    // 打完那一場這一段就做完了（地圖收起來或換了一張）：不用再走
    if (i > 0 && game.state.maps.at?.map !== map) break
    const target = typeof to === 'string' ? markerAt(game, to) : to
    const r = game.gridMove(target)
    if (r.status !== 'applied') {
      if (door(lockedDoorNextTo(game))) { i--; continue }
      if (i === 0 && !o.mayStay) throw new Error(`walkTo：走不過去（${r.reason ?? '沒有原因'}）`)
      break
    }
    reports.push(...r.reports)
    o.between?.()
    const stopped = !!game.battle || !!exploreContactView(game.k, game.state)
    if (r.blocked && !stopped && door(lockedDoorNextTo(game, r.blocked.at))) continue
    if (r.blocked && !stopped) {
      const key = `${r.blocked.at.join(',')}：${r.blocked.reason}`
      if (key === lastBlock) throw new Error(`walkTo：走到 ${r.blocked.at.join(',')} 前面被擋下（${r.blocked.reason}）`)
      lastBlock = key
      continue
    }
    const f = await fightAll(game, o)
    reports.push(...f.reports)
    if (f.lost) return { reports, lost: f.lost }
    if (!stopped && !r.blocked) break
  }
  return { reports, lost: null }
}

/**
 * 這張圖頁上還沒打倒的守衛，走過去找他打（強攻：被看到就開打；沒有跳卡、人已經在他旁邊就點他「先動手」，askGuard）。
 * 打了一場以上回傳 true；找不到人、或走過去都沒碰上回傳 false。打輸就停（lost）。
 */
async function hunt(game: Game, o: StageWalkOptions): Promise<StageWalkResult & { fought: boolean }> {
  const reports: Report[] = []
  for (let round = 0; round < 4; round++) {
    const here = game.state.maps.at
    if (!here || readRun(game.state)?.step !== 'play') break
    const me: Cell = [here.x, here.y]
    const dist = (a: Cell): number => Math.abs(a[0] - me[0]) + Math.abs(a[1] - me[1])
    const left = guardView(game.k, game.state).flatMap((g) => g.members).filter((m) => !m.gone && m.sheet === here.sheet)
    const m = left.sort((a, b) => dist(a.at) - dist(b.at))[0]
    if (!m) break
    if (dist(m.at) > 1) {
      let w: StageWalkResult
      try { w = await walkThrough(game, m.at, { ...o, mayStay: true }) } catch { break }
      reports.push(...w.reports)
      if (w.lost) return { reports, lost: w.lost, fought: true }
      if (w.reports.some((x) => x.action === 'grid.contact')) return { reports, lost: null, fought: true }
    }
    const again = guardView(game.k, game.state).flatMap((g) => g.members).find((x) => x.post === m.post && !x.gone)
    const now = game.state.maps.at
    if (again && now && Math.abs(again.at[0] - now.x) + Math.abs(again.at[1] - now.y) === 1 && !exploreContactView(game.k, game.state)) {
      reports.push(...game.commit(askGuard(game.k, game.state, again.post)))
      const f = await fightAll(game, o)
      reports.push(...f.reports)
      return { ...f, reports, fought: true }
    }
  }
  return { reports, lost: null, fought: false }
}

/**
 * 現實面這一段選好分支之後，強攻一路打到底：入口就被看到時先打、走到保全崗（路上的遭遇卡選開戰、打完）；
 * 目標是打倒守衛的段，打完再走到 ★（0ew-3：打贏而且站在 ★ 上或旁邊才算完成），還沒完成而且這張圖頁上還有守衛（巡邏的人沒碰上）就去找他打，再回 ★；
 * 有「拿東西」之類的目標就走到目標（★；scene 沒寫 at 是第一個 T）、拿了、再走到撤離點。
 * 路被上鎖的門擋住就對門動手（o.doors，預設開；0la-A 之後同一張圖的下一段從上一段結束的位置走，不一定從離目標近的入口進來）。
 * 打輸就停（lost）；走不過去丟錯（walkThrough）。
 */
export async function clearStage(game: Game, given: StageWalkOptions = {}): Promise<StageWalkResult> {
  // 同一張圖的下一段接著上一段結束的位置走（0la-A），目標可能在一扇上鎖的門後面：預設對擋路的門動手
  const o: StageWalkOptions = { doors: true, ...given }
  const reports: Report[] = []
  const playing = (): boolean => readRun(game.state)?.step === 'play'
  const first = await fightAll(game, o)
  reports.push(...first.reports)
  if (first.lost) return { reports, lost: first.lost }
  const run = readRun(game.state)
  if (!run || run.step !== 'play') return { reports, lost: null }
  const face = run.def.stages[run.stage - 1]!.faces.meat as unknown as { post?: string; goal?: { kind: string; at?: string } }
  let lost: string | null = null
  const step = async (p: Promise<StageWalkResult>): Promise<boolean> => {
    const r = await p
    reports.push(...r.reports)
    lost = r.lost
    return r.lost === null
  }
  if (face.post && !(await step(walkThrough(game, face.post, o)))) return { reports, lost }
  if (playing() && !face.goal) {
    for (let i = 0; i < 4 && playing(); i++) {
      const star = starCell(game)
      if (star && !(await step(walkThrough(game, star, { ...o, mayStay: true })))) return { reports, lost }
      if (!playing()) break
      const h = await hunt(game, o)
      reports.push(...h.reports)
      if (h.lost) return { reports, lost: h.lost }
      if (!h.fought) break
    }
  }
  if (playing() && face.goal) {
    const target = starCell(game) ?? face.goal.at
    if (target && !(await step(walkThrough(game, target, o)))) return { reports, lost }
    if (face.goal.kind === 'take') {
      reports.push(...game.commit(exploreFeature.useHere(game.k, game.state, 'take')))
      o.between?.()
    }
    const exit = markerByMark(game, 'X')
    if (exit && !(await step(walkThrough(game, exit, o)))) return { reports, lost }
  }
  return { reports, lost: null }
}

/**
 * 玩一個副本的階段（強攻一路打到底）：選現實面、選分支，接著照 clearStage 打到底（遭遇卡一律選開戰、打完走到 ★、
 * 拿東西的目標走到目標、拿了、再走到撤離點）。每一場戰鬥都要打贏，打輸丟錯。回傳這一階段的每一份報告。
 */
export async function playStage(game: Game, branchId = 'assault'): Promise<Report[]> {
  const out: Report[] = []
  out.push(...game.commit(chooseFace(game.k, game.state, 'meat')))
  out.push(...game.commit(chooseBranch(game.k, game.state, branchId)))
  const r = await clearStage(game)
  out.push(...r.reports)
  if (r.lost) throw new Error(`playStage：戰鬥沒有打贏（${r.lost}）`)
  return out
}

/**
 * 打完守衛之後，「打倒守衛、走到 ★」的階段走到 ★（0ew-2：遠處就被攔下開打，打完人不一定在 ★ 旁邊）；路上又跳遭遇卡就選開戰、打完再走。
 * 階段已經過了、目標不是打倒守衛（有 goal）、或已經站在那裡，就什麼都不做。回傳走路與戰鬥的報告。
 */
export async function reachStar(game: Game): Promise<Report[]> {
  const run = readRun(game.state)
  if (!run || run.step !== 'play') return []
  const face = run.def.stages[run.stage - 1]!.faces.meat as unknown as { goal?: unknown }
  if (face.goal) return []
  const star = starCell(game)
  if (!star) return []
  return (await walkThrough(game, star, { mayStay: true })).reports
}

/**
 * 這個階段的保全還沒打：入口就被看到（遭遇卡已經在了）就選開戰；否則走到保全崗，路上跳的遭遇卡選開戰（0ew-2：選了開戰才開打）。
 * 已經在戰鬥就什麼都不做。回傳走路與開戰的報告。
 */
export function engage(game: Game): Report[] {
  if (game.battle) return []
  const early = engageContact(game)
  if (early.length > 0) return early
  const run = readRun(game.state)
  if (!run || run.step !== 'play') throw new Error('engage：現在沒有在副本的某個階段裡')
  const face = run.def.stages[run.stage - 1]!.faces.meat as unknown as { post?: string }
  if (!face.post) throw new Error('engage：這個階段沒有保全崗')
  const out = walkTo(game, face.post)
  out.push(...engageContact(game))
  return out
}

/** 搭一趟車：在車站上車、等車、一站一站坐到目的地、下車。回傳每一份報告。 */
export function rideTo(game: Game, line: string, dest: string, pay: 'cred' | 'cash' = 'cred'): Report[] {
  const out: Report[] = []
  out.push(...game.commit(boardRide(game.k, game.state, { line, pay, dest })))
  out.push(...game.commit(wait(game.k, game.state)))
  for (let i = 0; i < 20; i++) {
    const r = game.commit(advance(game.k, game.state))
    out.push(...r)
    if (r.some((x) => x.outcome.summary.includes('這是你要去的那一站'))) break
  }
  out.push(...game.commit(alight(game.k, game.state)))
  return out
}

/** 在戰鬥裡投降（輪到主角時按「投降」；還沒輪到就讓 AI 先走）並結算；回傳結算的報告（等著選的戰敗從這裡開始）。 */
export async function surrender(game: Game): Promise<Report[]> {
  if (!game.battle) throw new Error('surrender：現在沒有在戰鬥')
  for (let i = 0; i < 40 && game.battleOptions()?.waiting === 'ai'; i++) {
    const r = game.battleNext()
    if (r.status !== 'applied' || r.over) break
  }
  const r = game.battleAct({ action: 'surrender' })
  if (r.status !== 'applied') throw new Error(`surrender：投降沒有成立（${(r.reasons ?? []).join('')}）`)
  return (await game.finishBattle()).reports
}

// ---- 種子重播用的步驟表 ----

type Args = Record<string, unknown>
const str = (a: Args, key: string): string => {
  const v = a[key]
  if (typeof v !== 'string') throw new Error(`步驟缺少字串參數 ${key}`)
  return v
}
const num = (a: Args, key: string, fallback?: number): number => {
  const v = a[key]
  if (typeof v === 'number') return v
  if (fallback !== undefined) return fallback
  throw new Error(`步驟缺少數字參數 ${key}`)
}
const commit = (game: Game, d: ReportDraft): void => void game.commit(d)

/**
 * 步驟名 → 做法。參數寫在步驟上（{ type: 'm2', do: 'walk', to: 'E2' }）。
 *   walk { to: 標記 id、[x, y]、'across'（穿過這條街）或 'stroll'（在這條街裡來回走到有「每走十格」的觸發點） }、pass { minutes }、pass_until { day, hour, minute? }、flag { key, value }
 *   rent { id }、ride { line, dest, pay? }、buy { shop, item, qty?, pay? }、work { job, hours }、sleep
 *   until_idle、offer { index? }（接中間人桌上的第 index 件，預設 0，付現金）、scout { method? }、muster（名冊的行者進隊）、go、stage { branch? }、retreat
 *   surrender、accept_defeat、rewind_stage
 *   meet { npc }（走到他旁邊：testkit 的 meet；在格子圖上互動要相鄰，dev/adr/0023。M6 收尾格甲二給重播固定檔用）
 */
export const M2_STEPS: Record<string, (game: Game, a: Args) => void | Promise<void>> = {
  walk: (g, a) => void (a.to === 'across' ? walkAcross(g) : a.to === 'stroll' ? stroll(g) : walkTo(g, Array.isArray(a.to) ? (a.to as Cell) : str(a, 'to'))),
  pass: (g, a) => void passTime(g, num(a, 'minutes')),
  pass_until: (g, a) => void passUntil(g, { day: num(a, 'day'), hour: num(a, 'hour'), minute: num(a, 'minute', 0) }),
  flag: (g, a) => commit(g, { kind: 'system', action: 'test.flag', location: {}, party: [], timeline: [], changes: [{ op: 'flag', key: str(a, 'key'), value: a.value as never }], outcome: { result: 'ok', summary: '測試用的旗標。' } }),
  rent: (g, a) => commit(g, rentDraft(g.k, g.state, str(a, 'id'))),
  ride: (g, a) => void rideTo(g, str(a, 'line'), str(a, 'dest'), a.pay === 'cash' ? 'cash' : 'cred'),
  buy: (g, a) => commit(g, checkout(g.k, g.state, str(a, 'shop'), { buy: [{ item: str(a, 'item'), qty: num(a, 'qty', 1) }], pay: a.pay === 'cred' ? 'cred' : 'cash' })),
  work: (g, a) => commit(g, shift(g.k, g.state, str(a, 'job'), num(a, 'hours'))),
  sleep: (g) => commit(g, sleepDraft(g.k, g.state)),
  until_idle: async (g) => void (await untilIdle(g)),
  offer: (g, a) => {
    const row = board(g.k, g.state, FIXER).offers[num(a, 'index', 0)]
    if (!row) throw new Error('offer：中間人桌上沒有這一件')
    commit(g, accept(g.k, g.state, { id: row.id, fixer: FIXER }, { pay: 'cash' }))
  },
  scout: (g, a) => {
    const job = latestJob(g.state)
    if (!job) throw new Error('scout：手上沒有委託')
    commit(g, scout(g.k, g.state, job.id, typeof a.method === 'string' ? a.method : 'survey'))
  },
  muster: (g) => {
    commit(g, join(g.k, g.state, RUNNER, { pay: 'share' }))
    commit(g, muster(g.k, g.state, { party: [RUNNER], tagalong: [] }))
  },
  go: (g) => {
    const job = latestJob(g.state)
    if (!job) throw new Error('go：手上沒有委託')
    commit(g, go(g.k, g.state, job.id))
  },
  stage: async (g, a) => void (await playStage(g, typeof a.branch === 'string' ? a.branch : 'assault')),
  retreat: (g) => commit(g, retreat(g.k, g.state)),
  surrender: async (g) => void (await surrender(g)),
  accept_defeat: (g) => commit(g, acceptDefeat(g.k, g.state)),
  rewind_stage: (g) => {
    const why = g.rewindToStage()
    if (why) throw new Error(`rewind_stage：${why}`)
  },
  meet: (g, a) => void meet(g, str(a, 'npc')),
}

/** 做一個步驟。 */
export async function doStep(game: Game, name: string, args: Args = {}): Promise<void> {
  const fn = M2_STEPS[name]
  if (!fn) throw new Error(`沒有「${name}」這個步驟（可以用的：${Object.keys(M2_STEPS).join('、')}）`)
  await fn(game, args)
}


// ---- M3 的步驟（內海與竄網；dev/work/M3-smoke.md 第 4 點） ----

/**
 * M3 的步驟：M2 的全部加上
 *   net_stage { branch?, no_face?, layers?, stop_at?: 'foe' | 'gate', save_at?: 'download' }（玩一個內海階段到底，或只走 layers 層、走到遭遇旁邊或閘門就停；save_at 是下載做到一半時存檔讀檔）、net_walk { to: 節點的 id、'entry' 或 [x, y] }、net_use { what, at? }（在節點上做一件事：fight、sneak、descend、pass、download、rest……）、net_logout（網內的行程登出）、
 *   dive { op: 'enter' | 'go' | 'exit', site? }（潛艙店潛入、選去處、登出；站在潛艙店上）、maze { op: 'refit' | 'enter' | 'play', bracket?, seed? }（迷宮館：換成比賽版構裝、報名、走完三層；換構裝要在潛入之前）
 */
export const M3_STEPS: Record<string, (game: Game, a: Args) => void | Promise<void>> = {
  ...M2_STEPS,
  net_stage: async (g, a) => {
    const save = a.save_at === 'download'
    await playNetStage(g, {
      ...(typeof a.branch === 'string' ? { branch: a.branch } : {}), ...(a.no_face === true ? { noFace: true } : {}), ...(typeof a.layers === 'number' ? { layers: a.layers } : {}),
      ...(a.stop_at === 'foe' || a.stop_at === 'gate' ? { stopAt: a.stop_at } : {}),
      ...(save ? { checkpoint: () => void g.load(g.save('manual', '2026-11-24T00:00:00Z', 'repro')) } : {}),
    })
  },
  net_walk: (g, a) => void netWalkTo(g, Array.isArray(a.to) ? (a.to as Cell) : str(a, 'to')),
  net_use: (g, a) => void netUse(g, str(a, 'what'), typeof a.at === 'string' ? a.at : undefined),
  net_logout: (g) => commit(g, netLogout(g.k, g.state)),
  dive: (g, a) => {
    const op = str(a, 'op')
    if (op === 'enter') void diveIn(g)
    else if (op === 'go') commit(g, diveGo(g.k, g.state, str(a, 'site')))
    else if (op === 'exit') commit(g, diveExit(g.k, g.state))
    else throw new Error(`dive 的 op 只有 enter、go、exit（拿到 ${op}）`)
  },
  maze: async (g, a) => {
    const op = str(a, 'op')
    if (op === 'refit') refitForRookie(g)
    else if (op === 'enter') void mazeSignUp(g, typeof a.bracket === 'string' ? a.bracket : 'rookie', typeof a.seed === 'number' ? a.seed : undefined)
    else if (op === 'play') await playMaze(g)
    else throw new Error(`maze 的 op 只有 refit、enter、play（拿到 ${op}）`)
  },
}

/** 做一個 M3 的步驟（含 M2 的）。 */
export async function doStep3(game: Game, name: string, args: Args = {}): Promise<void> {
  const fn = M3_STEPS[name]
  if (!fn) throw new Error(`沒有「${name}」這個步驟（可以用的：${Object.keys(M3_STEPS).join('、')}）`)
  await fn(game, args)
}


// ---- M4 的步驟（身體、成人場景、契約、市集；dev/work/M4-smoke.md 第 4 點） ----

/**
 * M4 的步驟：M3 的全部加上
 *   create { draft }（建角：buildCreationReport）、give_product { bp, uid }、give_item { id, qty? }、give_money { cred, cash? }、stand { block, marker }、install { uid, via, side? }（裝義體）、
 *   effect { effects, actor? }（內建的來源的一串效果：簽契約、染惡意韌體……）、drug_use { item }、detox { drug }、insight { n }、night_learn { id }、
 *   scene_open { setup }、scene_do { input }、scene_end_turn、scene_stop、tutor { npc, skill }、order { part_type, grade, want?, quirk? }（訂做）、deliver { id? }（Game.unregDeliver；沒寫 id 是第一筆）、
 *   contract_choose { how }（第一條 sent 的指令照做或抗拒）
 */
export const M4_STEPS: Record<string, (game: Game, a: Args) => void | Promise<void>> = {
  ...M3_STEPS,
  create: (g, a) => commit(g, buildCreationReport(g.k, g.state, a.draft as CreationDraft)),
  give_product: (g, a) => void giveProduct(g, str(a, 'bp'), str(a, 'uid')),
  give_item: (g, a) => void giveItem(g, str(a, 'id'), num(a, 'qty', 1)),
  give_money: (g, a) => void giveMoney(g, num(a, 'cred'), num(a, 'cash', 0)),
  stand: (g, a) => void standAt(g, str(a, 'block'), str(a, 'marker')),
  install: (g, a) => commit(g, cyberInstallDraft(g.k, g.state, { actor: 'pc', uid: str(a, 'uid'), via: str(a, 'via') as 'clinic', ...(a.side === 'l' || a.side === 'r' ? { side: a.side } : {}) })),
  effect: (g, a) => {
    const r = applyEffects(g, a.effects as Array<Record<string, unknown>>, typeof a.actor === 'string' ? a.actor : 'pc')
    if (r.errors.length > 0) throw new Error(`effect：${r.errors.join('；')}`)
  },
  drug_use: (g, a) => commit(g, drugUseDraft(g.k, g.state, { actor: 'pc', item: str(a, 'item') })),
  detox: (g, a) => commit(g, detoxDraft(g.k, g.state, { actor: 'pc', drug: str(a, 'drug') })),
  insight: (g, a) => void giveInsight(g, num(a, 'n')),
  night_learn: (g, a) => commit(g, nightLearnDraft(g.k, g.state, 'pc', str(a, 'id'))),
  scene_open: (g, a) => void openScene(g, a.setup as Record<string, unknown>),
  scene_do: (g, a) => commit(g, sceneAct(g.k, g.state, a.input as SceneInput)),
  scene_end_turn: (g) => void sceneEndTurn(g),
  scene_stop: (g) => void stopScene(g),
  tutor: (g, a) => commit(g, tutorDraft(g.k, g.state, { npc: str(a, 'npc'), skill: str(a, 'skill') })),
  // 訂做：步驟的 type 已經是步驟種類（m4），零件的類型寫 part_type
  order: (g, a) => commit(g, unregOrderDraft(g.k, g.state, { type: str(a, 'part_type'), grade: num(a, 'grade'), ...(Array.isArray(a.want) ? { want: a.want as string[] } : {}), ...(typeof a.quirk === 'string' ? { quirk: a.quirk } : {}) })),
  deliver: async (g, a) => {
    const id = typeof a.id === 'string' ? a.id : pendingParts(g.state)[0]?.id
    if (!id) throw new Error('deliver：沒有等著交貨的零件')
    await g.unregDeliver(id)
  },
  contract_choose: (g, a) => {
    const o = contractOf(g.state)?.queue.find((x) => x.state === 'sent')
    if (!o) throw new Error('contract_choose：沒有送達的指令')
    commit(g, contractChooseDraft(g.k, g.state, { order: o.id, how: a.how === 'resist' ? 'resist' : 'comply' }))
  },
}

/** 做一個 M4 的步驟（含 M3 與 M2 的）。 */
export async function doStep4(game: Game, name: string, args: Args = {}): Promise<void> {
  const fn = M4_STEPS[name]
  if (!fn) throw new Error(`沒有「${name}」這個步驟（可以用的：${Object.keys(M4_STEPS).join('、')}）`)
  await fn(game, args)
}
