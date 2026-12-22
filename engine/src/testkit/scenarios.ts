// 測試基礎建設：具名的情境與小工具（dev/test-harness.md 第 1 節；dev/work/M2-smoke.md 第 2 點）。
//
//   makeWorldGame()       帶著 TEST_WORLD 與全部功能（可以用 without 拿掉幾個）的一局，什麼情境的步驟都沒有做
//   makeCityGame()        建好角色、站在起點的街區（塔下）、租了住處
//   makeCommissionGame()  已經接案、隊伍兩個人、站在委託地點（市場）；還沒出發
//   walkTo、passTime、untilIdle   小工具：走到版面上的一個標記、讓時間過去、把引擎開起來的事件與場景用第一個選項走完
//   engageContact、fightOut       探索的遭遇卡選「開戰」；把一場戰鬥打完（有卡先選開戰）
//
// 全部走真正的功能與真正的提交（和介面用的是同一條路）；只有主角的武器用 TEST_GEAR 補（假兵種一碰就倒，冒煙不測裝備的組裝）。
// AI 一律關著；要接假的服務商就給 fake。

import { CORE_PACK } from '../../data'
import type { ContentPack } from '../core/content/registry'
import type { Feature } from '../core/kernel'
import { createKernel } from '../core/kernel'
import { DISTRICT_STATE_KIND } from '../core/rules/district'
import type { GameState, Report, ReportDraft } from '../core/types'
import { allFeatures } from '../features'
import { contactAct as exploreContactAct, contactView as exploreContactView } from '../features/explore'
import { accept, board } from '../features/fixer'
import { chooseOption, eventView } from '../features/director'
import { join, muster } from '../features/roster'
import { rentDraft } from '../features/home'
import { sceneAct, sceneRawOf } from '../features/scene'
import { arrive } from '../features/world'
import type { Game } from '../shell/game'
import { playOut } from './battle'
import { playNetOut } from './netPlay'
import type { ActorOverrides, GameSetup, TestGame } from './factory'
import { makeActor, makeGame } from './factory'
import { TEST_GEAR, testWorld, worldFor } from './world'
import { TEST_NET_OFFER } from './worldNet'

// ---- 帶著假世界的一局 ----

export interface WorldGameSetup extends GameSetup {
  /** 拿掉這幾個功能（id）：它們的內容種類與引用它們的內容跟著濾掉（worldFor） */
  without?: string[]
  /** 不要主角的武器（TEST_GEAR）；預設有 */
  noGear?: boolean
  /** 不載資料的規則表（engine/data 的 *_rule、戰鬥的狀態與傷害類型、行動種類、設施種類）與技能表；預設載（假世界只有內容，規則表在資料裡，和真的一局一樣） */
  noRules?: boolean
  /**
   * 先載入的包（例：資料的規則表加技能表）。假世界載在後面：規則表（可被取代的種類）由假世界蓋掉，
   * 其餘種類（技能……）假世界裡 id 一樣的筆濾掉，用先載入的那一份。
   */
  base?: ContentPack[]
  /** 用這一包當假世界（預設 TEST_WORLD；M4 的是 worldBody.ts 的 bodyWorld()）。每次要給新的複本 */
  world?: ContentPack
  /**
   * 載入資料的區域狀態（engine/data 的 district_state，每週隨機；dev/adr/0025）。預設不載：每週隨機的狀態會改物價、店開不開、檢定，
   * 不是在測區域狀態的測試不要被它影響。要測的給 true（或自己 content 帶幾種）。
   */
  districtStates?: boolean
}

export interface WorldGame extends TestGame {
  /** 因為拿掉功能而被濾掉的內容種類 */
  dropped: string[]
  /** 因為引用的東西跟著不見而被濾掉的幾筆（種類/id） */
  droppedEntries: string[]
}

/** 全部功能（FEATURES 的總表）加上主角的武器；without 的拿掉。 */
export function worldFeatures(without: string[] = [], gear = true): Feature[] {
  const all = allFeatures().filter((f) => !without.includes(f.id))
  return gear ? [...all, TEST_GEAR, TEST_NET_OFFER] : all
}

/**
 * 資料的規則表加技能表（engine/data 的 CORE_PACK 裡可被取代的種類，加 skill：規則表引用它）：假世界載在它後面，同 id 的規則（例：事件範圍 street）由假世界蓋掉。
 * 沒有人定義的種類（拿掉功能之後）與引用跟著斷掉的筆濾掉。
 *
 * 0kt：結果只看「哪幾個功能（物件身分，照順序）」與 districtStates（CORE_PACK 是不變的常數），所以照這兩樣快取：第一次算（建四、五個 kernel 濾內容，
 * 約 150 毫秒；makeWorldGame 一局約四成的時間在這裡），之後直接拿。每次回傳新的包、新的 content、新的陣列（呼叫的人換掉或濾掉某一種的陣列不影響快取）；
 * 筆本身和以前一樣是 CORE_PACK 的那幾個物件（主套件的 setupFiles 凍結了），這裡自己做出來的筆（行動種類拿掉沒人註冊的退路獎勵）凍結，不讓一局改到下一局。
 */
export function dataRules(features: Feature[], opts: { districtStates?: boolean } = {}): ContentPack {
  const key = `${featureKey(features)}|${opts.districtStates === true}`
  let pack = DATA_RULES.get(key)
  if (!pack) {
    pack = buildDataRules(features, opts)
    const shared = coreNodes()
    for (const list of Object.values(pack.content)) for (const e of list) freezeOwn(e, shared)
    DATA_RULES.set(key, pack)
  }
  return { ...pack, content: Object.fromEntries(Object.entries(pack.content).map(([kind, list]) => [kind, [...list]])) }
}

/** dataRules 的快取：鍵是 featureKey 加 districtStates。 */
const DATA_RULES = new Map<string, ContentPack>()
/** CORE_PACK 裡的每一個物件與陣列（第一次用到才收）：dataRules 只凍結自己做出來的，不動 CORE_PACK 本身。 */
let CORE_NODES: WeakSet<object> | null = null
function coreNodes(): WeakSet<object> {
  if (CORE_NODES) return CORE_NODES
  const seen = new WeakSet<object>()
  const walk = (v: unknown): void => {
    if (v === null || typeof v !== 'object' || seen.has(v)) return
    seen.add(v)
    for (const x of Object.values(v)) walk(x)
  }
  walk(CORE_PACK.content)
  return (CORE_NODES = seen)
}
/** 凍結 dataRules 自己做出來的部分（由下往上）；碰到 CORE_PACK 的物件就停。 */
function freezeOwn(v: unknown, shared: WeakSet<object>): void {
  if (v === null || typeof v !== 'object' || shared.has(v) || Object.isFrozen(v)) return
  for (const x of Object.values(v)) freezeOwn(x, shared)
  Object.freeze(v)
}

const FEATURE_NO = new WeakMap<Feature, number>()
let featureCount = 0
/** 一組功能的鍵：每個功能物件給一個流水號（同一個 id、不同的物件算不同的功能），照順序接起來。 */
function featureKey(features: Feature[]): string {
  return features.map((f) => {
    let n = FEATURE_NO.get(f)
    if (n === undefined) FEATURE_NO.set(f, (n = featureCount++))
    return n
  }).join(',')
}

function buildDataRules(features: Feature[], opts: { districtStates?: boolean }): ContentPack {
  const kernel = createKernel(features)
  const content: ContentPack['content'] = {}
  for (const [kind, entries] of Object.entries(CORE_PACK.content)) {
    // 區域狀態預設不載（見 WorldGameSetup.districtStates）
    if (kind === DISTRICT_STATE_KIND && !opts.districtStates) continue
    if (kind === 'skill' || kernel.content.isOverridable(kind)) content[kind] = entries
  }
  // 行動的退路獎勵（hint）寫了沒人註冊的效果種類（例：打聽的 clue 要線索功能；拿掉那個功能時）：那一筆效果拿掉，其餘照載
  if (content.action_kind) {
    content.action_kind = content.action_kind.map((a) => {
      const hint = (a as { hint?: Record<string, Array<{ kind?: unknown }>> }).hint
      if (!hint) return a
      const next = Object.fromEntries(Object.entries(hint).map(([grade, list]) => [grade, list.filter((e) => typeof e.kind === 'string' && kernel.effects.has(e.kind))]).filter(([, list]) => (list as unknown[]).length > 0))
      return { ...a, hint: next } as typeof a
    })
  }
  return worldFor(features, { id: 'data_rules', content }).pack
}

/**
 * 資料的規則表裡引用勢力的欄位（設施種類的好感門檻 therapy.favor、detox.favor，訂做桌的勢力 unreg_desk.faction；M4 收尾修正批補進 engine/data）：
 * 測試世界只有假勢力，引用不到的那幾個欄位拿掉（其餘照載；整筆濾掉會連數字一起丟）。回傳全新的包，不改傳進來的。known 是這一局所有的勢力 id。
 */
export function pruneUnknownFactions(pack: ContentPack, known: ReadonlySet<string>): ContentPack {
  const types = pack.content.facility_type
  // 身體療程的規則表點名開療程的勢力（蜜糖會 nectar）；假世界沒有就整筆拿掉，功能用自己的預設（M7-ts-core）
  const body = pack.content.bodywork_rule
  if (body) pack = { ...pack, content: { ...pack.content, bodywork_rule: body.filter((r) => typeof (r as { faction?: unknown }).faction !== 'string' || known.has((r as unknown as { faction: string }).faction)) } }
  if (!types) return pack
  const content = { ...pack.content, facility_type: types.map((t) => {
    const e = structuredClone(t) as unknown as Record<string, Record<string, unknown> | undefined> & { id: string }
    for (const key of ['therapy', 'detox'] as const) {
      const favor = e[key]?.favor as { faction?: unknown } | undefined
      if (e[key] && favor && typeof favor.faction === 'string' && !known.has(favor.faction)) delete e[key]!.favor
    }
    const desk = e.unreg_desk
    if (desk && typeof desk.faction === 'string' && !known.has(desk.faction)) delete desk.faction
    return e as never
  }) }
  return { ...pack, content }
}

/** 帶著 TEST_WORLD 與全部功能的一局：只有工廠的狀態（空房間、一位主角），沒有任何情境的步驟。 */
export function makeWorldGame(o: WorldGameSetup = {}): WorldGame {
  const features = worldFeatures(o.without, o.noGear !== true)
  const { pack, dropped, droppedEntries } = worldFor(features, o.world ?? testWorld())
  const base = [...(o.noRules ? [] : [dataRules(features, { districtStates: o.districtStates === true })]), ...(o.base ?? [])]
  if (base.length > 0) {
    const kernel = createKernel(features)
    const have = new Set(base.flatMap((p) => Object.entries(p.content).flatMap(([kind, es]) => (kernel.content.isOverridable(kind) ? [] : es.map((e) => `${kind}/${e.id}`)))))
    for (const [kind, es] of Object.entries(pack.content)) pack.content[kind] = es.filter((e) => !have.has(`${kind}/${e.id}`))
  }
  const { without: _without, noGear: _noGear, noRules: _noRules, base: _base, world: _world, districtStates: _districtStates, ...rest } = o
  // 資料的規則表引用的勢力（好感門檻、訂做桌）在假世界裡不一定有：引用不到的欄位拿掉
  const factions = new Set([pack, ...base, ...(o.content ?? [])].flatMap((p) => (p.content.faction ?? []).map((f) => f.id)))
  const t = makeGame({ ...rest, features: [...features, ...(o.features ?? [])], content: [...base.map((p) => pruneUnknownFactions(p, factions)), pack, ...(o.content ?? [])] })
  return { ...t, dropped, droppedEntries }
}

// ---- 具名的情境 ----

/** 橋參數（lewd 的預設值）：工廠做的主角沒有走建角，沒有它的話第一次讀檔會被補上一份（save.repair），讀檔前後的狀態就不一樣。 */
const BRIDGE = { sensitivity: 30, tolerance: 30, craving: 30, docility: 30 }

/** 一般的市民：不特別強。 */
export const CITY_PC: ActorOverrides = { attrs: { body: 12, charm: 12 }, skills: { negotiate: 2, stealth: 2 }, ext: { bridge: BRIDGE } }
/** 強到只有自然 1 會失敗的主角（委託副本的檢定與打贏假兵種用）。 */
export const STRONG_PC: ActorOverrides = {
  attrs: { tech: 20, intellect: 20, body: 20, reflex: 20, charm: 20 },
  skills: { mechanics: 5, interface: 5, athletics: 5, stealth: 3, negotiate: 3, investigate: 3, streetwise: 3 },
  ext: { bridge: BRIDGE },
}

export const CITY_START = { block: 'tw_tower', at: 'E1' } as const
export const CITY_HOME = 'r_tw_unit'
export const FIXER = 'fx_tw_broker'
export const RUNNER = 'a_tw_runner'
/** 城市情境的起點時間：第 6 天（星期日）上午 10:00，離週一 06:00 還有二十個小時。 */
export const SUNDAY_MORNING = { day: 6, hour: 10, minute: 0 }

export interface CityOptions extends WorldGameSetup {
  /** 主角（預設 CITY_PC） */
  pc?: ActorOverrides
  /** 不租住處 */
  noHome?: boolean
}

/** 建好角色、站在起點的街區（塔下的西口）、租了住處（四號塔的單位，週租 100，押金從帳戶付）；星期日上午 10:00，帳戶 500、現金 300。 */
export function makeCityGame(o: CityOptions = {}): WorldGame {
  const { pc, noHome, patch, ...rest } = o
  const t = makeWorldGame({
    ...rest, pc: pc ?? CITY_PC,
    patch: { time: { ...SUNDAY_MORNING }, money: { cred: 500, cash: 300 }, ...patch },
  })
  const { game } = t
  game.commit(arrive(game.k, game.state, CITY_START.block, CITY_START.at))
  if (!noHome) game.commit(rentDraft(game.k, game.state, CITY_HOME))
  return t
}

export interface CommissionGame extends WorldGame {
  /** 手上那一件委託的 id（中間人桌上第一件，付現金） */
  job: string
  fixer: string
  /** 名冊上、同隊的行者 */
  runner: string
}

export interface CommissionOptions extends WorldGameSetup {
  pc?: ActorOverrides
  /** 付法（預設現金） */
  pay?: 'cash' | 'cred' | 'favor'
}

/** 副本的一個行者夥伴：身上帶路數（槍手二階），名冊與召集認得。 */
export function makeRunner(id = RUNNER) {
  return makeActor({ id, name: '行者安', role: 'npc', ext: { paths: [{ path: 'p_gun', slot: 'main', tier: 2 }] } })
}

/**
 * 已經接案（中間人桌上的第一件、付現金）、隊伍兩個人（主角加名冊上的行者，行者拿分紅）、站在委託地點（市場的西口）；還沒出發。
 * 強主角、第 3 天上午 10:00、帳戶 500、現金 1,000。
 */
export function makeCommissionGame(o: CommissionOptions = {}): CommissionGame {
  const { pc, pay, patch, actors, ...rest } = o
  const t = makeWorldGame({
    seed: 6, ...rest, pc: pc ?? STRONG_PC, actors: [makeRunner(), ...(actors ?? [])],
    patch: { time: { day: 3, hour: 10, minute: 0 }, money: { cred: 500, cash: 1000 }, ...patch },
  })
  const { game } = t
  game.commit(arrive(game.k, game.state, 'tw_market', 'E1'))
  const row = board(game.k, game.state, FIXER).offers[0]
  if (!row) throw new Error('makeCommissionGame：中間人桌上沒有委託')
  game.commit(accept(game.k, game.state, { id: row.id, fixer: FIXER }, { pay: pay ?? 'cash' }))
  game.commit(join(game.k, game.state, RUNNER, { pay: 'share' }))
  game.commit(muster(game.k, game.state, { party: [RUNNER], tagalong: [] }))
  return { ...t, job: row.id, fixer: FIXER, runner: RUNNER }
}

// ---- 小工具 ----

type Cell = [number, number]

/** 現在站的這張版面上，標記（F1、E2、T3……）在哪一格。找不到丟錯。 */
export function markerAt(game: Game, marker: string): Cell {
  const at = game.state.maps.at
  if (!at) throw new Error('markerAt：現在不在任何一張地圖上')
  const def = game.k.content.get<{ id: string; sheets?: Array<{ id: string; cells?: Array<{ id: string; at: Cell }> }> }>('special_map', game.state.maps.instances[at.map]!.def)
  const cell = def?.sheets?.find((s) => s.id === at.sheet)?.cells?.find((c) => c.id === marker)
  if (!cell) throw new Error(`markerAt：這張版面上沒有標記 ${marker}`)
  return [...cell.at] as Cell
}

/**
 * 走到版面上的一個標記（或一格座標）。走不過去丟錯（寫出原因）；回傳這一步的報告（路上開的事件與戰鬥也在裡面）。
 * 路上被不放行的門擋下、停在門前一格（gridMove 的 blocked；dev/adr/0111 第一節）也算走不過去：照舊丟錯，寫出那扇門與原因。
 */
export function walkTo(game: Game, to: string | Cell): Report[] {
  const target = typeof to === 'string' ? markerAt(game, to) : to
  const r = game.gridMove(target)
  if (r.status !== 'applied') throw new Error(`walkTo：走不過去（${r.reason ?? '沒有原因'}）`)
  if (r.blocked) throw new Error(`walkTo：走到 ${r.blocked.at.join(',')} 前面被擋下（${r.blocked.reason}）`)
  return r.reports
}

/** 穿過這條街：走到離現在最遠的那個出口（E1 或 E2），到隔壁那一塊；這一段路不發 walk（4408），要 walk 用 stroll。 */
export function walkAcross(game: Game): Report[] {
  const here = game.gridView()
  if (!here) throw new Error('walkAcross：現在不在街上')
  const dist = (m: string): number => {
    const [x, y] = markerAt(game, m)
    return Math.abs(x - here.at[0]) + Math.abs(y - here.at[1])
  }
  return walkTo(game, dist('E1') >= dist('E2') ? 'E1' : 'E2')
}

/** 在這條街裡來回走（不走上出口），走到有一段路帶「每走十格」的觸發點為止；走出口的那一段路不發它（4408）。回傳走過的每一份報告。 */
export function stroll(game: Game): Report[] {
  const out: Report[] = []
  for (let leg = 0; leg < 3; leg++) {
    const here = game.gridView()
    if (!here) throw new Error('stroll：現在不在街上')
    const reports = walkTo(game, here.at[0] > 6 ? [1, 3] : [12, 3])
    out.push(...reports)
    if (reports.some((r) => r.triggers?.some((t) => t.point === 'walk'))) return out
  }
  throw new Error('stroll：來回走了三趟都沒有「每走十格」的觸發點')
}

/** 讓時間過去（分鐘）：一份只有 time 變更的報告，走一般的提交（時間點的掛鉤照跑：帳單、導演的 daily 與 weekly……）。 */
export function passTime(game: Game, minutes: number, summary = '時間過去了。'): Report[] {
  const d: ReportDraft = { kind: 'action', action: 'test.wait', location: { ...game.state.location }, party: [], timeline: [], changes: [{ op: 'time', minutes }], outcome: { result: 'ok', summary } }
  return game.commit(d)
}

const minutesOf = (t: GameState['time']): number => t.day * 1440 + t.hour * 60 + t.minute

/** 讓時間過到指定的時刻（同一天的幾點幾分）；已經過了丟錯。 */
export function passUntil(game: Game, time: { day: number; hour: number; minute?: number }): Report[] {
  const left = minutesOf({ minute: 0, ...time }) - minutesOf(game.state.time)
  if (left < 0) throw new Error('passUntil：那個時刻已經過了')
  return passTime(game, left)
}

/**
 * 有待選的遭遇卡、而且卡上的「開戰」（ask、direct 的卡叫「先動手」）選得了，就選它開戰（0ew-2、0ew-3：被看到、走到守衛旁邊、
 * 代勞進圖都只跳卡，選了開戰才開打）。已經在戰鬥、沒有卡、或卡上沒有開戰可選就什麼都不做。回傳提交的報告（開戰的那一份）。
 */
export function engageContact(game: Game): Report[] {
  if (game.battle) return []
  const card = exploreContactView(game.k, game.state)
  if (!card || !card.choices.some((c) => c.id === 'engage' && !c.block)) return []
  return game.commit(exploreContactAct(game.k, game.state, 'engage'))
}

/**
 * 把一場戰鬥打完（雙方程式選動作；內海的戰鬥我方照 playNetOut）並結算；沒有戰鬥就什麼都不做。回傳結果與結算的報告。
 * 還沒開戰、但有待選的遭遇卡時，先選開戰再打（engageContact；開戰那一份報告排在最前面）。
 */
export async function fightOut(game: Game): Promise<{ outcome: string; reports: Report[] } | null> {
  const opened = engageContact(game)
  if (!game.battle) return null
  const { outcome } = game.battle.mode === 'net' ? playNetOut(game) : playOut(game)
  const done = await game.finishBattle()
  return { outcome, reports: [...opened, ...done.reports] }
}

export interface IdleLog {
  /** 做了幾件事 */
  steps: number
  /** 每一步做了什麼（給失敗時看） */
  log: string[]
}

/**
 * 把引擎開起來的事件與場景用第一個選項走完：事件視窗選第一個選得了的選項、成人場景選「停下」、探索的遭遇卡選「開戰」（第一個選項；engageContact）、
 * 戰鬥打到分出結果並結算；一直做到沒有活動為止（最多 maxSteps 步，超過丟錯：多半是兩個活動在互相開）。等著選的戰敗不處理（要玩家自己接受、重來或回到階段）。
 */
export async function untilIdle(game: Game, maxSteps = 30): Promise<IdleLog> {
  const log: string[] = []
  for (let steps = 0; steps < maxSteps; steps++) {
    const ev = eventView(game.k, game.state)
    if (ev) {
      const o = ev.options.find((x) => !x.locked)
      if (!o) throw new Error(`untilIdle：事件 ${ev.event} 沒有選得了的選項`)
      game.commit(chooseOption(game.k, game.state, o.id))
      log.push(`event ${ev.event}/${o.id}`)
      continue
    }
    if (sceneRawOf(game.state)) {
      game.commit(sceneAct(game.k, game.state, { kind: 'stop' }))
      log.push('scene stop')
      continue
    }
    if (!game.battle && engageContact(game).length > 0) {
      log.push('contact engage')
      continue
    }
    if (game.battle) {
      const r = await fightOut(game)
      log.push(`battle ${r!.outcome}`)
      if (r!.outcome !== 'win') return { steps: log.length, log }
      continue
    }
    return { steps: log.length, log }
  }
  throw new Error(`untilIdle：做了 ${maxSteps} 步還沒停（${log.slice(-4).join('、')}）`)
}
