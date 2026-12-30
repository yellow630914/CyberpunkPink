// L7 外殼：注入配方的內建資料種類（PROMPTS 3.2 節的表；dev/adr/0027 第六節）。只靠核心狀態（與外殼讀人物的 people.ts）就算得出來的幾類；
// 其餘（relations、memories、faction、inventory、commission、board、stream……）由擁有那份資料的功能用 k.prompts.data.define 登記。
// 玩家自己寫的字（稱呼、描述）原樣放進去，不篩選、不改寫。
//
// 描述與數字分開（M7-context-core；dev/adr/0036；PROMPTS 3.1 節「三層與場景層」）：注入的資料只放數字與身分；外觀、性格這類描述在場景層（scene.ts）。
// 外殼內建的兩個描述（registerBuiltinDescribers）：pc（主角與夥伴的外觀與現在的穿著）與 faction（內容 faction 的描述欄位）。

import type { ActorId, GameState, Report, ReportLocation } from '../../core/types'
import type { Kernel } from '../../core/kernel'
import type { DescribeDef } from '../../core/action/describe'
import type { FactionEntry } from '../../core/content/kinds'
import { FACTION_DESC_FIELDS } from '../../core/content/desc'
import { isRecord } from '../../core/util/sanitize'
import { segmentOf, toMinutes } from '../../core/util/time'
import { LOG_CONTEXT_KEEP } from '../../core/state/archive'
import { battlePlaceOf, runEscortOf, runPlaceOf, runProgressOf } from '../../features/commission'
import { cyberLive, viewPiece } from '../../features/cyberware'
import type { Base } from '../../features/home'
import { basesHere, furnDef, insideOf, readHome } from '../../features/home'
import { CLASS_NAME as VEHICLE_CLASS_NAME, activeOf, modSlotsOf, readVehicles, vehicleEntry } from '../../features/vehicles'
import { destination } from '../arrival'
import { pastInfoOf } from '../past'
import { awayNote } from '../whereabouts'
import { castOfReport, lastStepOf, lineOfReport } from './flow'
import { netFrameOf } from './net'
import { SLOT_NAME } from './vars'
import { formatAmount } from '../../core/util/money'
import type { ShellDataDef, ShellDataQuery } from './recipe'
import { rewardStaples } from './rewardFormat'
import { withoutCutNote } from './ruleNotes'
import { questLog } from '../../features/quest'
import { CALLED_NOTE, MSG_NOTE, calledOnly, arrangedHere, PC_HOLD_FIELD, PC_LOOK_FIELD, PC_WEAR_FIELD, PERSON_HOLD_MAX, PERSON_LOOK_MAX, PERSON_WEAR_MAX, genderRows, genderWho, hasGearRecord, leftOutside, nearbyRows, originFixerName, originFixerRole, outsideWhy, peopleFor, profileFor, statusOf } from './people'

const loc = (s: GameState): Record<string, unknown> => (isRecord(s.location) ? s.location : {})

/** `here` 的時間那一行（0ge）：「時間：第 1 天 08:30，上午」。沒有時間（預覽的範例狀態）時沒有。 */
/** 現在在哪的名字（0lt；r51：在白手套裡接案，請求只有代號 F4，正文寫成站在大街上）：「劇場通・白手套」，不在店裡只有街區名；查不到名字是空字串 */
function placeNames(k: Kernel, l: Record<string, unknown>): string {
  if (typeof l.block !== 'string' || !k.content.hasKind('block')) return ''
  const block = k.content.get<{ id: string; name?: string; facilities?: Record<string, { name?: string }> }>('block', l.block)
  const fac = typeof l.facility === 'string' ? block?.facilities?.[l.facility]?.name : undefined
  return [block?.name, fac].filter((x) => x !== undefined && x !== '').join('・')
}

/** 上一段在哪（4411）：和現在不同街區時是那個街區的名字，同一個街區、那一段在別的店裡時是那間店的名字；同一個地方、查不到名字是 undefined */
function leftPlace(k: Kernel, was: Partial<ReportLocation> | undefined, now: Partial<ReportLocation>): string | undefined {
  if (!was?.block || !now.block || !k.content.hasKind('block')) return undefined
  const block = k.content.get<{ id: string; name?: string; facilities?: Record<string, { name?: string }> }>('block', was.block)
  if (was.block !== now.block) return block?.name
  return was.facility && was.facility !== now.facility ? block?.facilities?.[was.facility]?.name : undefined
}

const PREV_HEAD = '上一段'
const TAIL_HEAD = `${PREV_HEAD}的結尾`

/** 不帶上一段的字時的那一行：上一段在哪、和誰（v0.1.7 B9）；兩樣都查不到沒有這一行。 */
function apartRow(k: Kernel, prev: Report, names: readonly string[]): string | undefined {
  const at = destination(prev) ?? prev.location
  const place = at.label?.join('・') || placeNames(k, at as unknown as Record<string, unknown>)
  const parts = [...(place ? [`在${place}`] : []), ...(names.length > 0 ? [`和${names.join('、')}`] : [])]
  return parts.length > 0 ? `${PREV_HEAD}${prev.time?.end ? `（第 ${prev.time.end.day} 天）` : ''}：${parts.join('，')}` : undefined
}

/** 每週的結算（敵對值衰減、帳單、社群、頻道、偶像）：和這一刻的事無關的數字，不進「之後：」（L9 ⑤f）。 */
export const SETTLEMENT_ACTIONS: readonly string[] = ['security.decay', 'bill.settle', 'bill.due', 'bill.notice', 'social.weekly', 'channel.weekly', 'idol.weekly']

/** 連著相同的幾行併成一行「（×N）」（L9 ⑤e：五行一樣的「警戒 +2／走了 1 格」）。 */
function foldSame(rows: readonly string[]): string[] {
  const out: Array<{ text: string; n: number }> = []
  for (const text of rows) {
    const last = out.at(-1)
    if (last?.text === text) last.n++
    else out.push({ text, n: 1 })
  }
  return out.map((x) => (x.n > 1 ? `${x.text}（×${x.n}）` : x.text))
}

const SENTENCE_END = new Set('。！？!?\n')
const QUOTE_OPEN = '「『“', QUOTE_CLOSE = '」』”', CLOSERS = '」』”’）)'
/** 一段正文的最後 max 個字，從切點後第一個完整的句子開始（L9 ⑤b；對白中間不算句子的開頭）；切點後找不到句子的開頭就照字數切。 */
export function proseTail(text: string, max: number): string {
  const chars = Array.from(text)
  const cut = chars.length - max
  if (cut <= 0) return text
  let open = 0, ended = false
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i]!
    if (ended && open === 0 && i >= cut && c.trim() !== '' && !CLOSERS.includes(c)) return chars.slice(i).join('')
    if (c === '\n') open = 0
    else if (QUOTE_OPEN.includes(c)) open++
    else if (QUOTE_CLOSE.includes(c)) open = Math.max(0, open - 1)
    // 句尾之後的引號、括號與空白還算同一句的尾巴
    if (SENTENCE_END.has(c)) ended = true
    else if (c.trim() !== '' && !CLOSERS.includes(c)) ended = false
  }
  return chars.slice(cut).join('')
}

/** 這一份約在這裡的人：開著的任務點的，與這一份任務報告自己的對象（打開任務點的那一份，視窗還沒開）；用傳訊談的不算。 */
const arrangedFor = (k: Kernel, s: GameState, q: ShellDataQuery): ActorId[] => [...arrangedHere(k, s), ...(q.line ? q.who : [])].filter((id) => id !== q.line?.msg)
const MSG_HEAD = '傳訊：'
/** 正在用傳訊談的人（v0.1.7）：「傳訊：玲（用傳訊談，人不在身邊；現在在……）」。 */
function msgRow(k: Kernel, s: GameState, id: ActorId | undefined): string | undefined {
  const name = id === undefined ? undefined : s.actors[id]?.name ?? peopleFor(k, s, [id])[0]?.name
  if (id === undefined || !name) return undefined
  const where = awayNote(k, s, id)
  return `${MSG_HEAD}${name}（${[MSG_NOTE, ...(where ? [where] : [])].join('；')}）`
}

const STEP_HEAD = '上一步'
/** 上一步沒寫結果時，帶那一步的字的開頭幾個字（暫定）。 */
const STEP_BODY_MAX = 150
const endDot = (t: string): string => (/[。！？]$/.test(t) ? t : `${t}。`)
/** 一段字開頭的幾個完整句子（STEP_BODY_MAX 字以內；第一句就超過時截斷）。 */
function bodyHead(text: string): string {
  let out = ''
  for (const s of text.match(/[^。！？]+[。！？]*[」』]*/g) ?? []) { if (Array.from(out + s).length > STEP_BODY_MAX) break; out += s }
  return out.trim() || Array.from(text).slice(0, STEP_BODY_MAX).join('')
}
/** 這條任務線的上一步（v0.1.7）：哪一天、哪一個任務點、選了什麼、結果的一句。那一份報告封存了就照任務日誌（只剩選了什麼）。shown 是已經在請求裡的那幾份，是其中一份就不重複。 */
function stepRow(k: Kernel, s: GameState, reports: readonly Report[], q: ShellDataQuery, shown: (index: number) => boolean): string | undefined {
  if (!q.line || q.line.start || !k.features.includes('quest')) return undefined
  const quest = q.line.quest
  const row = (day: number, title: string, text: string): string => `${STEP_HEAD}（第 ${day} 天）「${title}」：${text}`
  const step = lastStepOf(reports, quest)
  const nodes = (k.content.get('quest', quest) as { nodes?: Array<{ id?: unknown; title?: unknown }> } | undefined)?.nodes
  if (step) {
    // 走到結局的那一份一律帶：上一段的結尾只有最後幾句，認不出交出去的東西是誰的
    if (!q.line.end && shown(step.index)) return undefined
    const title = nodes?.find((n) => n.id === step.node)?.title
    // 沒寫結果的，那一拍是程式組的「任務點：選了「…」。」，任務點與選項不再寫一次
    const own = typeof title === 'string' && step.text.startsWith(`${title}：`)
    return row(reports[step.index]!.time.end.day, typeof title === 'string' && !title.includes('$') ? title : step.node, own ? (step.body ? `${bodyHead(step.body)}${step.choice ? endDot(step.choice) : ''}` : step.text.slice((title as string).length + 1)) : `${step.choice ? endDot(step.choice) : ''}${step.text}`)
  }
  // 重寫一份過去的報告時不看日誌：日誌是現在的
  if (q.when) return undefined
  const done = questLog(k, s).flatMap((g) => g.quests).find((e) => e.id === quest)?.done.at(-1)
  return done ? row(done.day, done.title, done.branch ? `你選了「${done.branch}」。` : '做完了。') : undefined
}

const NEAR_HEAD = '身邊：'
const CYBER_HEAD = '身上的義體：'
/** 主角摘要的義體最多列幾件。 */
const CYBER_MAX = 10
/** 主角身上裝了什麼義體：請求的字談到義體時才有這一行（v0.1.7 B15）。 */
function cyberRow(k: Kernel, s: GameState, scan: string | undefined): string[] {
  if (!scan?.includes('義體') || !k.features.includes('cyberware')) return []
  const names = [...new Set(cyberLive(s, s.pc!).flatMap((p) => viewPiece(k, s, s.pc!, p.uid)?.name ?? []))]
  return [`${CYBER_HEAD}${names.length > 0 ? names.slice(0, CYBER_MAX).join('、') : '沒有'}`]
}

export function hereTimeRow(s: GameState): string | undefined {
  if (!s.time) return undefined
  const t = s.time
  const slot = SLOT_NAME[segmentOf(t)] ?? ''
  return `時間：第 ${t.day} 天 ${String(t.hour).padStart(2, '0')}:${String(t.minute).padStart(2, '0')}${slot ? `，${slot}` : ''}`
}

/**
 * 主角現在人在自己家裡（進了家的門、在家的地圖上）時的那一行；功能沒裝或不在家裡沒有（0ge）。
 * 0gp（0ge 重驗：全裸打「整理一下儀容，準備出門」，正文 1/10 讓主角開門走去樓梯間排隊，人其實還在家）：多一句出門的事實與正面的寫法——
 * 出門是玩家自己在家的畫面上走出大門的事（home.exit），這一步結束時人還在屋裡，玩家說要出門就寫到準備好、站在門前為止。不列禁止清單（0bq）。
 */
export const HERE_HOME_ROW = '在家裡：人在自己住處的室內，不在街上；下面的區與街區是這間屋子所在的外頭。走出大門是玩家自己在家的畫面上做的事，這一步結束時人還在屋裡：玩家說要出門，寫到準備好、站在門前為止'
/** 屋裡擺出來的家具最多列幾種。 */
const HOME_FURNITURE_MAX = 8
/** 住處裡擺出來的家具（L12 0053、0085、0153：在家睡覺的正文自己編家具）：同名的算一種；成人的家具只在成人路由列。 */
function homeFurnitureRow(k: Kernel, b: Base | undefined, adult: boolean): string | undefined {
  if (!b) return undefined
  if (b.furniture.length === 0) return '屋裡沒有擺家具'
  const names = [...new Set(b.furniture.flatMap((f) => { const d = furnDef(k, f.item); return d && (adult || !d.adult) ? [d.name] : [] }))]
  return names.length > 0 ? `屋裡有：${names.slice(0, HOME_FURNITURE_MAX).join('、')}${names.length > HOME_FURNITURE_MAX ? `等 ${names.length} 種` : ''}` : undefined
}

/**
 * 主角人在自己的住處時的那幾行。進了家的門、在家的地圖上：HERE_HOME_ROW 與屋裡的家具（要真的站在家的地圖上：人已經被帶到別的地方、家還沒關的時候不算，
 * 例 事件把人帶走的那一份、抵達的那一份）。人在住處的位置上、沒有格子（睡在自己的住處；arrival.ts 的 proseState）：寫住處的名字與家具。
 * 站在住處那一格、還沒進門：寫一行還沒進門（L9 ③）。都不是是空的。
 */
export function hereHomeRows(k: Kernel, s: GameState, adult = false): string[] {
  if (!k.features.includes('home') || !s.location) return []
  const furniture = (b: Base | undefined): string[] => { const row = homeFurnitureRow(k, b, adult); return row ? [row] : [] }
  const inside = insideOf(s)
  if (inside) return !s.maps.at || s.maps.at.map === inside.map ? [HERE_HOME_ROW, ...furniture(readHome(s).bases[inside.base])] : []
  const b = basesHere(s)[0]
  if (!b) return []
  const name = k.content.get<{ id: string; name?: unknown }>('residence', b.residence)?.name
  const called = `自己的住處${typeof name === 'string' && name.trim() !== '' ? `「${name}」` : ''}`
  if (s.maps.at || b.locked) return [`${called}就在這裡，人還沒進門`]
  return [`在家裡：人在${called}的室內，不在街上`, ...furniture(b)]
}

/** 坐不下的隊友：照隊伍的順序坐，位子坐滿之後的那幾位（v0.1.7 決定 20：不限制，寫進請求）。留在外面的不算。 */
function noSeatNote(s: GameState, seats: number | undefined, outside: readonly ActorId[] = []): string {
  if (seats === undefined) return ''
  const mates = (Array.isArray(s.party) ? s.party : []).filter((id) => id !== s.pc && !outside.includes(id) && s.actors[id])
  const left = mates.slice(Math.max(0, seats - 1)).map((id) => s.actors[id]!.name)
  return `；座位 ${seats}${left.length > 0 ? `，${left.join('、')}坐不下` : ''}`
}

/** 主角現在開的車與它的種類（L11：請求只有車名，八段正文把機車寫成汽車）、座位數與坐不下的隊友；沒有車是 undefined。 */
export function hereVehicleRow(k: Kernel, s: GameState, outside?: readonly ActorId[]): string | undefined {
  if (!k.features.includes('vehicles')) return undefined
  const o = activeOf(k, readVehicles(s, modSlotsOf(k)))
  const v = o ? vehicleEntry(k, o.id) : undefined
  return o && v ? `你的車：${v.name}（${VEHICLE_CLASS_NAME[v.class]}${o.wrecked ? '；打爛了，開不了' : noSeatNote(s, v.seats, outside)}）` : undefined
}

/**
 * `here` 的物價那一行（0hn）：「物價：咖啡 6、汽水 5、麵 5」——這裡現在買日常食物最便宜的幾樣的價錢（店裡是店價、街上是這一區行情的街邊價，和自由行動的 <goods> 同一份）。
 * 待修 0hn（0hk）：開場與事件的正文自編價錢（「冰罐咖啡，C$ 3」），和貨架、扣款對不上；請求裡有這一行，AI 提到價錢時有真的數字可照。沒有位置、沒有物品目錄時沒有。
 */
export function herePriceRow(k: Kernel, s: GameState): string | undefined {
  try {
    if (!s.location) return undefined
    const staples = rewardStaples(k, s)
    return staples.length > 0 ? `物價：${staples.map((g) => `${g.name} ${formatAmount(g.price as number)}`).join('、')}` : undefined
  } catch {
    return undefined
  }
}

/**
 * `here` 的隊伍那一行（待修 0hm；0fw K4：隊伍是小麥、雷，正文卻把附近野良的人寫成跟著走的隊友）：現在跟主角一起行動的人。
 * 附近看得到的人（下面的「身邊」）不含隊伍，請求原本沒有任何一處明說誰是隊友，也沒說「只有你一個人」。沒有隊友也寫（事實：沒有人跟著）。
 * 沒有主角（預覽的範例狀態）時沒有這一行。
 */
export const HERE_TEAM_NONE = '隊伍：沒有隊友，只有你一個人'
export function hereTeamRow(s: GameState, k?: Kernel, left?: readonly ActorId[], listed?: readonly ActorId[]): string | undefined {
  if (!s.pc || !Array.isArray(s.party)) return undefined
  // 主角在內海時，沒有橋的隊友不算跟著（fix-long 2）；潛入、離開那一步由任務給 left（r53 甲 6：狀態還沒潛入，寫成「跟著你一起行動」）
  const outside = left ?? (k ? leftOutside(k, s) : [])
  const nameOf = (id: ActorId): string[] => { const n = s.actors[id]?.name; return typeof n === 'string' && n.trim() !== '' ? [n] : [] }
  // 隊友不列在「身邊」（v0.1.7 B4），現在的狀況寫在這裡；已經在 cast 那一段寫過的人（listed）不重複
  const withStatus = (id: ActorId): string[] => { const st = k && listed && !listed.includes(id) ? statusOf(k, s, id, outside) : []; return nameOf(id).map((n) => (st.length > 0 ? `${n}（${st.join('；')}）` : n)) }
  const names = s.party.filter((id) => id !== s.pc && !outside.includes(id)).flatMap(withStatus)
  const out = ['沒有橋', '沒有甲板'].flatMap((why) => {
    const who = outside.filter((id) => outsideWhy(s, id) === why).flatMap(nameOf)
    return who.length > 0 ? [`；${who.join('、')}${why}，留在內海外面`] : []
  })
  return `${names.length > 0 ? `隊伍：${names.join('、')}（跟著你一起行動）` : HERE_TEAM_NONE}${out.join('')}`
}

/**
 * `here` 的委託現場那一行（待修 0hm；0hf、0gc：副本在二樓的辦公室，正文卻寫成天井市場；月台市的事件寫在阿蓮雜貨門口）：
 * 現實面副本裡，主角的位置（state.location）還停在進副本前的街區與店，真正在的是副本那一張圖。沒在現實面副本裡沒有這一行。
 * 有這一行時「在：」與物價不寫（L10 ⑦a：那是副本外的店）；上一段剛做完、下一段還沒開始時寫人還在那一段的圖裡（L10 ⑦c）。
 */
export function hereRunRow(k: Kernel, s: GameState): string | undefined {
  try {
    const now = runPlaceOf(k, s)
    const at = now ?? battlePlaceOf(k, s)
    return at ? `委託現場：「${at.commission}」第 ${at.stage} 階段「${at.stageName}」${now ? '' : '剛做完'}，人${now ? '' : '還'}在${at.place}裡` : undefined
  } catch {
    return undefined
  }
}

/**
 * `here` 的委託進度那一行（0la-B；使用者 2026-12-19：分段委託的第二段正文像收尾了，可是後面還有一段）：
 * 共幾段、現在第幾段、這一段的目標與做到哪、做完哪幾段、後面還剩哪幾段（段名）。只寫事實；不分現實、內海、輿論面，也含剛做完一段、下一段還沒開始的時候。沒有進行中的委託沒有這一行。
 */
export function hereRunProgressRow(k: Kernel, s: GameState): string | undefined {
  try {
    const p = runProgressOf(k, s)
    if (!p) return undefined
    const names = (xs: string[]): string => xs.map((x) => `「${x}」`).join('、')
    const head = `委託進度：「${p.commission}」共 ${p.total} 段（${names(p.names)}）${p.who ? `，${p.who}` : ''}`
    if (p.step === 'done') return `${head}，${p.total} 段都做完了`
    const parts = [head]
    if (p.step === 'face') parts.push(`第 ${p.stage} 段「${p.stageName}」還沒開始`)
    else parts.push(`現在第 ${p.stage} 段「${p.stageName}」${p.goal ? `，這一段的目標：${p.goal.text.replace(/[。.]$/, '')}（${p.goal.done ? '已達成' : p.goal.here ? '人已經在那裡，還沒做成' : '還沒達成'}）` : ''}`)
    if (p.finished.length > 0) parts.push(`已做完：${names(p.finished)}`)
    parts.push(p.ahead.length > 0 ? `後面還剩：${names(p.ahead)}` : p.step === 'face' ? '這是最後一段' : '後面沒有了，這是最後一段')
    return parts.join('；')
  } catch {
    return undefined
  }
}

/**
 * `here` 的同行那一行（v0.1.9 H12）：護送委託裡，要護送的人（貨）跟著隊伍一起走的時候寫「同行：…」，守在原地的最後一段寫「在場：…」。
 * 他不是隊友也不是格子上的人，「隊伍」「身邊」都列不到。那個人本來就在隊上時不重複；沒有護送、還沒出發、已經交出去沒有這一行。
 */
export function hereEscortRow(s: GameState): string | undefined {
  try {
    const e = runEscortOf(s)
    if (!e || s.party.some((id) => s.actors[id]?.name === e.who)) return undefined
    return e.how === 'with' ? `同行：${e.who}（要護送的，跟著你一起走）` : `在場：${e.who}（要護送的）`
  } catch {
    return undefined
  }
}

/** 一個人的一行：id：名字（關係；現在的狀況）。描述（性格、外觀）在場景層，不在這裡（M7-context-core）。 */
function personLine(k: Kernel, state: GameState, id: ActorId, outside?: readonly ActorId[], how?: string): string | null {
  const a = state.actors[id]
  if (!a) return null
  const rel = peopleFor(k, state, [id])[0]?.rel
  const notes = [...(rel ? [rel] : []), ...statusOf(k, state, id, outside), ...(how ? [how] : [])]
  return `${id}：${a.name}${notes.length > 0 ? `（${notes.join('；')}）` : ''}`
}

/**
 * 外殼內建的資料種類（Game.prepareKernel 呼叫；PROMPTS 3.2 節的表）：
 *   actor       主角摘要：名字、出身的中間人（有才有；0e5，people.ts 的 originFixerName）、六屬性、基本功（外觀在場景層的 pc 描述）
 *   cast        這一次涉及的人（任務給的 who，不含主角）：一人一行「id：名字（關係）」或「id：名字」
 *   gender      主角、這一次涉及的人、隊伍、請求的字裡提到的人的性別與代稱，一人一行（Q7；people.ts 的 genderTextFor）：一般路由只有外觀性別，成人路由才有細節
 *   here        所在地：區、街區、設施一行（在網內時先一行「在網內：」網內的地點，外到內；有帶 ref 的網內地點時不寫區與街區；0cv），接著視野內的人（一人一行）；
 *               最前面多兩種事實（0ge）：「時間：第 N 天 HH:MM，時段」（請求原本沒有時刻，08:15 被寫成傍晚的風）、人在自己家裡時「在家裡：…」（區與街區是屋子所在的外頭，正文卻把人寫在街上）
 *               人在現實面的副本裡時「在：」與物價換成「委託現場：」一行（人在哪一張圖）
 *               在自己的住處時多屋裡的家具、站在住處那一格還沒進門時多一行；有車時多「你的車：」一行（種類）；都不在網內與副本裡才有（車只看網內）
 *               護送委託出發之後，要護送的人一行「同行：」（守在原地的最後一段是「在場：」；H12）
 *               副本進行中時另有「委託進度：」一行（0la-B）：共幾段與段名、現在第幾段與目標、做完與後面還剩的段名
 *   continuity  上一段正文的結尾（最多 300 字，從完整的句子開始）、之後沒寫成正文的紀錄（一份一行，連著相同的併成「（×N）」，不帶每週結算）；
 *               截筆數與字數時留最近的，寫出來照發生的順序（arrange）。寫一份已經提交的報告時只到它之前（TaskPrompt.at）
 * 已經有人登記同一個種類（功能自己的版本）就不登記內建的。
 */
export function registerBuiltinData(k: Kernel): void {
  const d = k.prompts.data
  const define = (def: ShellDataDef): void => { if (!d.has(def.id)) d.define(def) }
  define({
    id: 'actor', owner: 'shell', name: '主角摘要',
    rows: (s, q) => {
      const id = s.pc
      const a = id ? s.actors[id] : undefined
      if (!id || !a) return []
      const attrs = Object.entries(a.attrs ?? {}).map(([key, v]) => `${key} ${v}`).join('、')
      const skills = Object.entries(a.skills ?? {}).filter(([, v]) => typeof v === 'number' && v > 0).map(([key, v]) => `${key} ${v}`).join('、')
      // 出身的中間人（0e5；dev/adr/0105）：有才有，排在名字後面（配方照字數截時先截後面的屬性與基本功，不先截它）
      const fixer = originFixerName(k, s)
      const fixerRole = fixer ? originFixerRole(k, s) : undefined
      const status = statusOf(k, s, id)
      return [`名字：${a.name}${status.length > 0 ? `（現在：${status.join('、')}）` : ''}`, ...(fixer ? [`出身的中間人：${fixer}${fixerRole && fixerRole !== fixer ? `（${fixerRole}）` : ''}`] : []), ...(attrs ? [`屬性：${attrs}`] : []), ...(skills ? [`基本功：${skills}`] : []), ...cyberRow(k, s, q.scan)]
    },
    // 義體那一行不佔上面那幾行的名額
    free: (row) => row.startsWith(CYBER_HEAD),
  })
  define({
    id: 'cast', owner: 'shell', name: '出場的人',
    rows: (s, q: ShellDataQuery) => {
      const called = calledOnly(k, s, arrangedFor(k, s, q))
      return q.who.filter((id) => id !== s.pc).flatMap((id) => { const l = personLine(k, s, id, q.outside, id === q.line?.msg ? MSG_NOTE : called.includes(id) ? CALLED_NOTE : undefined); return l ? [l] : [] })
    },
  })
  define({
    id: 'gender', owner: 'shell', name: '性別與代稱',
    rows: (s, q) => genderRows(k, s, q),
  })
  define({
    id: 'here', owner: 'shell', name: '所在地與身邊的人',
    rows: (s, q) => {
      // 主角在網內（掛點 ai.net 回了地點；0cv）：先寫網內的地點（外到內）；有地點帶 ref（網內的區、深海、群落）時不寫區與街區（那是身體躺著、或潛入時走進來的地方，和場景層同一個規矩）
      const net = netFrameOf(k, s)
      const l = loc(s)
      // 重寫一份過去的報告時，換過地方、過了一陣子的照不準的幾行不寫（shell/past.ts）
      const past = pastInfoOf(s)
      const where = net.refs.length > 0 || net.bare ? '' : ['district', 'block', 'facility'].map((f) => (typeof l[f] === 'string' ? l[f] as string : '')).filter((x) => x !== '').join(' / ')
      const names = where !== '' ? placeNames(k, l) : ''
      // 時間與人在不在家（0ge）：事實放最前面；主角在網內時身體在現實的接入點，不算在家裡（網內的那一行已經說了）
      const time = hereTimeRow(s)
      // 隊伍與委託現場（0hm）：誰是隊友、副本裡人在哪一張圖；委託現場只有現實的位置才有（在網內時不列）
      const team = hereTeamRow(s, k, q.outside, q.who)
      const run = net.places.length > 0 ? undefined : hereRunRow(k, s)
      const home = net.places.length > 0 || run || past?.home === false ? [] : hereHomeRows(k, s, q.adult)
      const car = net.places.length > 0 ? undefined : hereVehicleRow(k, s, q.outside)
      // 物價（0hn）：現實世界的位置才有（在網內時不列）；人在副本裡時不列副本外的店價
      const price = net.places.length > 0 || run ? undefined : herePriceRow(k, s)
      // 委託進度（0la-B）：哪個面都有（在網內也列）
      const progress = hereRunProgressRow(k, s)
      // 要護送的人（H12）：主角在網內時不列（他的身體在現實）
      const escort = net.places.length > 0 ? undefined : hereEscortRow(s)
      const msg = msgRow(k, s, q.line?.msg)
      return [...(time ? [time] : []), ...home, ...(net.places.length > 0 ? [`在網內：${net.places.map((p) => p.name).join(' / ')}`] : []), ...(where && !run ? [`在：${where}${names ? `（${names}）` : ''}`] : []), ...(run ? [run] : []), ...(progress ? [progress] : []), ...(price ? [price] : []), ...(team ? [team] : []), ...(escort ? [escort] : []), ...(car ? [car] : []), ...(msg ? [msg] : []), ...(past?.crowd === false ? [] : nearbyRows(k, s, { adult: q.adult, listed: genderWho(k, s, q), who: q.who, arranged: arrangedFor(k, s, q), ...(q.line?.msg ? { msg: q.line.msg } : {}) })).map((n) => `${NEAR_HEAD}${n}`)]
    },
    // 身邊的人不佔上面那幾行的名額（v0.1.7 B4：固定的行一多，身邊就被截掉）；自己最多 BYSTANDERS_MAX 位，這一次涉及的人在前
    free: (row) => row.startsWith(NEAR_HEAD) || row.startsWith(MSG_HEAD),
  })
  define({
    id: 'continuity', owner: 'shell', name: '上一段的結尾',
    rows: (s, q) => {
      const reports = s.reports.filter((r) => !r.retracted && r.kind !== 'system')
      let at = -1
      for (let i = reports.length - 1; i >= 0; i--) if (reports[i]!.narration?.text) { at = i; break }
      // 上一段帶不帶（v0.1.7 B9）：隔超過一天、這一份是任務的開頭、上一段是別條任務線的，不帶它的字，只寫一行在哪、和誰
      const prev = at >= 0 ? reports[at]! : undefined
      const now = q.when ?? s.time
      const prevLine = prev ? lineOfReport(prev) : undefined
      const apart = prev !== undefined && ((!!now && !!prev.time?.end && toMinutes(now) - toMinutes(prev.time.end) > 1440)
        || q.line?.start === true || (q.line !== undefined && prevLine !== undefined && prevLine.quest !== q.line.quest))
      const cast = prev ? castOfReport(k, s, prev).filter((id) => !s.party?.includes(id)) : []
      const nameOf = (id: ActorId): string | undefined => s.actors[id]?.name ?? peopleFor(k, s, [id])[0]?.name
      const names = cast.flatMap((id) => nameOf(id) ?? []).slice(0, 3)
      const tail = prev && !apart ? proseTail(prev.narration!.text!, 300) : ''
      const gist = prev && apart ? apartRow(k, prev, names) : undefined
      // 上一段是對另一個人做的（0hm；0he：先對 A 談欠錢，再對 B 聊天，正文把 A 的事接到 B 身上）：標出那一段的對象，這一次的人不是他時 AI 才分得出來
      const prevName = cast.some((id) => q.who.includes(id)) ? '' : names.join('、')
      // 上一段寫的是別的街區或別的店（4411；r49：到了四號塔，正文照著上一段寫成天井市場）：標出那一段在哪。走進新地方的那一份寫的是到了的地方（destination）
      const prevPlace = at >= 0 ? leftPlace(k, destination(reports[at]!) ?? reports[at]!.location, s.location) : undefined
      const notes = [...(prevName ? [`那一段寫的是${prevName}，不是這一次的人`] : []), ...(prevPlace ? [`那一段在${prevPlace}，現在已經離開那裡`] : [])]
      // 沒寫成正文的紀錄：最近的在前（筆數與字數照配方截，留下的是最近的那幾份；寫出來的順序照 arrange）。只看封存一定留著的那幾份（LOG_CONTEXT_KEEP）
      // 戰鬥還在打時，這一場的每一步不列：每一回合與結算的那一份自己就寫著經過（r55 A1；打完之後每一步收成一份）
      const steps = new Set(s.battle?.steps ?? [])
      const after = foldSame(reports.slice(at + 1).filter((r) => r.outcome.summary !== '' && !steps.has(r.id)).slice(-LOG_CONTEXT_KEEP).filter((r) => !SETTLEMENT_ACTIONS.includes(r.action ?? '')).map((r) => withoutCutNote(r.outcome.summary))).reverse()
      const last = stepRow(k, s, reports, q, (i) => i > at || (i === at && !apart))
      return [...(gist ? [gist] : tail ? [`${TAIL_HEAD}${notes.length > 0 ? `（${notes.join('；')}）` : ''}：${tail}`] : []), ...after.map((x) => `之後：${x}`), ...(last ? [last] : [])]
    },
    // 這條線的上一步不佔上面的筆數與字數（一行）
    free: (row) => row.startsWith(STEP_HEAD),
    // 「之後：」照發生的順序（r54 R1-2）；上一段的結尾照舊在最前面
    arrange: (rows) => (rows[0]?.startsWith(PREV_HEAD) ? [rows[0], ...rows.slice(1).reverse()] : [...rows].reverse()),
  })
}

/**
 * 外殼內建的描述（Game.prepareKernel 在功能都裝好之後呼叫；M7-context-core 第 8 項）。已經有人登記同一個 kind 就不登記：
 *   pc       role person、rank 10：主角與夥伴的外觀 look（照 profileFor 的規則：私處只在成人路由、而且內容篩選沒有關掉「身體的私密描寫」）
 *            與現在穿著 wear（0ei；dev/adr/0108：people.ts 的 wearFor，核心 seenWear 的看得到的穿著，被外套蓋住、穿在裡面看不到的不算；在網內、什麼都沒穿時沒有這一欄）。
 *            兩欄照登記的順序（外觀在前）；有穿著時外觀讓出位子，兩行合起來在 PERSON_LOOK_MAX 以內（寫正文一個人的上限放得下）
 *   faction  role faction、rank 10：內容 faction 的描述欄位（FACTION_DESC_FIELDS）；name 是勢力的全名
 * 描述的字原樣送（不篩選、不改寫）。
 */
export function registerBuiltinDescribers(k: Kernel): void {
  const d = k.prompts.desc
  const define = (def: DescribeDef): void => { if (!d.has(def.kind)) d.define(def) }
  define({
    kind: 'pc', name: '主角與夥伴', owner: 'shell', role: 'person', rank: 10,
    fields: [{ id: 'look', name: PC_LOOK_FIELD, suggest: 300, max: PERSON_LOOK_MAX }, { id: 'wear', name: PC_WEAR_FIELD, suggest: 120, max: PERSON_WEAR_MAX }, { id: 'hold', name: PC_HOLD_FIELD, suggest: 40, max: PERSON_HOLD_MAX }],
    read: (s, id, q) => {
      const a = s.actors[id]
      // 主角、夥伴，以及有自己的裝備紀錄的名冊成員（role 是 npc；進名冊給的衣物與玩家的穿脫寫在 ext.gear）：後者只有「現在穿著」，外觀與描述照舊由 npcs 的人物描述回答（0gz①）
      if (!a || (a.role !== 'pc' && a.role !== 'companion' && !hasGearRecord(a))) return null
      const p = profileFor(k, s, id, { adult: q.adult })
      const fields: Array<[string, string]> = [...(p.look ? [['look', p.look] as [string, string]] : []), ...(p.wear ? [['wear', p.wear] as [string, string]] : []), ...(p.hold ? [['hold', p.hold] as [string, string]] : [])]
      return fields.length > 0 ? { name: a.name, fields } : null
    },
  })
  define({
    kind: 'faction', name: '勢力', owner: 'shell', role: 'faction', rank: 10, fields: FACTION_DESC_FIELDS,
    read: (_s, id) => {
      const e = k.content.get<FactionEntry>('faction', id) as (FactionEntry & Record<string, unknown>) | undefined
      if (!e) return null
      const fields = FACTION_DESC_FIELDS.flatMap((f): Array<[string, string]> => (typeof e[f.id] === 'string' && (e[f.id] as string).trim() !== '' ? [[f.id, e[f.id] as string]] : []))
      return { name: e.name, fields }
    },
  })
}
