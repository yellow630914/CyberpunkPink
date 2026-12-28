// L7 外殼：網內的地點與存在（0cv；dev/adr/0098；AI_TASKS 2.8 節；PROMPTS 3.5、5.2 節）。
//
// 待修 0cv（測試 session S10）：寫內海（渡口、深海）的正文時，請求裡沒有任何一處說「這是網內」——報告的節拍有 layer: net 卻只送字，
// 場景層的地點是身體躺著的現實街區，搭話的流竄 AI 只在 <bystanders> 裡寫「小尾巴（rogue）」——AI 把渡口寫成有篝火與棚屋的真碼頭。
//
// 這裡問掛點 ai.net（核心定義；每個回答都收）：
//   地點  每個功能回答自己管的、主角現在所在的網內地點（潛入、網內的區、深海的海域、群落……），照 rank 外到內排；
//         寫正文的報告多 net.where（一行「名字：是什麼」），場景層的地點只用回答帶的 ref（sceneHere），注入資料的 here 寫網內的地點。
//   存在  回答 who 裡網內的存在（流竄 AI）：名字與幾行設定，進寫正文的 net.beings；這一份的對象（relate.cast 回的）也列進 people。
// 內海的戰鬥正在打、沒有人回答地點時（任務直接開的內海戰，不經潛入），補一個地點「內海」（NET_BATTLE_PLACE），衣服、武器、物價才不會照現實給。
// 沒有功能回答（最小資料、不在網內）時什麼都不加，請求和以前逐位元組相同。字原樣照抄（內容與玩家寫的字不篩選、不改寫；只截長度）。

import type { GameState, ReportDraft, ReportNet } from '../../core/types'
import type { Kernel } from '../../core/kernel'
import type { DescRef } from '../../core/action/describe'
import { gridPeople } from '../../core/grid/people'
import type { NetAnswer } from '../../core/state/hooks'
import { clone, readGuard } from '../../core/util/clone'
import { isRecord } from '../../core/util/sanitize'

/** 寫正文的 net.beings 最多幾位（暫定：和 <bystanders> 的 4 位、場景層的人 6 位同一個量級）。 */
export const NET_BEINGS_MAX = 6
/** 一位網內的存在最多幾行設定（暫定）。 */
export const NET_ABOUT_MAX = 8
/** 一行（地點的 what、存在的一行設定）最多幾個字（暫定；超過截斷，不是篩選）。 */
export const NET_LINE_MAX = 160
/** 名字最多幾個字（和 people.ts 的 PERSON_NAME_MAX 同一個數）。 */
export const NET_NAME_MAX = 20

export interface NetPlace {
  rank: number
  name: string
  what?: string
  ref?: DescRef
}

export interface NetBeing {
  id: string
  name: string
  about: string[]
}

/**
 * 這一份跨過網內與現實的邊界（0e3；dev/adr/0102；只有 draftNetOf 會標）：enter 從現實接進網內（開始時不在網內、結束時在）、
 * leave 從網內回到現實（開始時在、結束時不在）。沒有就是整份都在網內（或都不在）。
 */
export type NetEdge = 'enter' | 'leave'

/** 掛點 ai.net 的結果：地點照 rank（同 rank 照功能安裝的順序）、場景層要用的地點（去重）、網內的存在（照 who 的順序、去重）、跨界（有才有）。 */
export interface NetFrame {
  places: NetPlace[]
  refs: DescRef[]
  beings: NetBeing[]
  edge?: NetEdge
  /** 只知道在網內、不知道是哪裡（舊存檔的報告）：身體躺著的區與街區也不能當成這一段發生的地方 */
  bare?: true
}

/** 內海的戰鬥正在打，沒有功能回答人在哪時的地點（任務的內海戰鬥直接開打，沒有潛入、也沒有一趟行程）。 */
export const NET_BATTLE_PLACE: Readonly<NetPlace> = { rank: 10, name: '內海', what: '網路空間：這一場在網內打，意識在網內，身體留在現實' }
const inNetBattle = (state: GameState): boolean => state.battle?.mode === 'net'
/** 沒有人會回答 ai.net、也不在內海的戰鬥裡：不用問。 */
const noNet = (k: Kernel, state: GameState): boolean => k.hooks.owners('ai.net').length === 0 && !inNetBattle(state)

/** 重寫一份過去的報告時的地點（shell/past.ts）：釘在組提示詞用的那一份狀態上，不問現在人在哪。places 空的就是在現實。 */
export interface PinnedNet {
  places: readonly NetPlace[]
  bare?: true
}
const pinned = new WeakMap<GameState, PinnedNet>()
/** 把網內的地點釘在一份狀態上：之後問這一份狀態的 netFrameOf，地點一律回釘住的，網內的存在照舊問掛點。 */
export function pinNet(state: GameState, net: PinnedNet): GameState {
  pinned.set(state, net)
  return state
}

/** 沒有人回答時的結果（每次一份新的）。 */
const emptyNet = (): NetFrame => ({ places: [], refs: [], beings: [] })

const clip = (s: string, max: number): string => (Array.from(s).length > max ? Array.from(s).slice(0, max).join('') : s)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''

function placeOf(owner: string, v: unknown): NetPlace {
  const bad = (): Error => new Error(`ai.net（${owner}）回的 place 格式不對：要是 { rank: 數字, name: 文字, what?: 文字, ref?: { kind, id } }`)
  if (!isRecord(v) || typeof v.rank !== 'number' || !Number.isFinite(v.rank) || !isText(v.name)) throw bad()
  if (v.what !== undefined && typeof v.what !== 'string') throw bad()
  if (v.ref !== undefined && !(isRecord(v.ref) && isText(v.ref.kind) && isText(v.ref.id))) throw bad()
  const ref = isRecord(v.ref) ? { kind: v.ref.kind as string, id: v.ref.id as string } : undefined
  return { rank: v.rank, name: clip(v.name.trim(), NET_NAME_MAX), ...(isText(v.what) ? { what: clip(v.what.trim(), NET_LINE_MAX) } : {}), ...(ref ? { ref } : {}) }
}

function beingsOf(owner: string, v: unknown): NetBeing[] {
  const bad = (): Error => new Error(`ai.net（${owner}）回的 beings 格式不對：要是 [{ id: 文字, name: 文字, about: 文字的陣列 }]`)
  if (!Array.isArray(v)) throw bad()
  return v.map((b) => {
    if (!isRecord(b) || !isText(b.id) || !isText(b.name) || !Array.isArray(b.about) || !b.about.every((x) => typeof x === 'string')) throw bad()
    const about = (b.about as string[]).filter(isText).map((x) => clip(x.trim(), NET_LINE_MAX)).slice(0, NET_ABOUT_MAX)
    return { id: b.id, name: clip(b.name.trim(), NET_NAME_MAX), about }
  })
}

/**
 * 問掛點 ai.net（嚴格模式替它把關：改了狀態丟錯）。回答的格式不對丟錯、點名是誰（和 relate.cast 同一個規矩）。
 * 地點照 rank 排（穩定排序：同 rank 照功能安裝的順序）；ref 去重；存在照 who 的順序排、同一個 id 只留第一個、最多 NET_BEINGS_MAX 位。
 */
export function netFrameOf(k: Kernel, state: GameState, q: { draft?: ReportDraft; who?: readonly string[] } = {}): NetFrame {
  const pin = pinned.get(state)
  if (!pin && noNet(k, state)) return emptyNet()
  const who = [...new Set((q.who ?? []).filter(isText))]
  const changed = k.strict ? readGuard(state) : null
  const answers = k.hooks.run('ai.net', { state, ...(q.draft ? { draft: q.draft } : {}), who })
  const paths = changed?.() ?? []
  if (paths.length) throw new Error(`ai.net 的掛鉤直接改了狀態：${paths.join('、')}`)
  const places: NetPlace[] = pin ? pin.places.map((p) => clone(p)) : []
  const found = new Map<string, NetBeing>()
  for (const { owner, result } of answers) {
    if (result === undefined || result === null) continue
    if (!isRecord(result)) throw new Error(`ai.net（${owner}）回的格式不對：要是 { place?, beings? }`)
    const r = result as NetAnswer
    if (!pin && r.place !== undefined) places.push(placeOf(owner, r.place))
    if (r.beings !== undefined) for (const b of beingsOf(owner, r.beings)) if (!found.has(b.id)) found.set(b.id, b)
  }
  if (!pin && places.length === 0 && inNetBattle(state)) places.push({ ...NET_BATTLE_PLACE })
  const sorted = places.map((p, i) => ({ p, i })).sort((a, b) => a.p.rank - b.p.rank || a.i - b.i).map((x) => x.p)
  const refs: DescRef[] = []
  for (const p of sorted) if (p.ref && !refs.some((r) => r.kind === p.ref!.kind && r.id === p.ref!.id)) refs.push({ ...p.ref })
  const beings = who.flatMap((id) => (found.has(id) ? [found.get(id)!] : [])).slice(0, NET_BEINGS_MAX)
  return { places: sorted, refs, beings, ...(pin?.bare ? { bare: true as const } : {}) }
}

/** 記在報告上的網內地點與跨界（ReportNarration.net）；沒有網內的地點是 undefined。 */
export function netRecordOf(f: NetFrame): ReportNet | undefined {
  if (f.places.length === 0) return undefined
  return {
    where: f.places.map((p) => ({ name: p.name, ...(p.what ? { what: p.what } : {}), ...(p.ref ? { ref: { ...p.ref } } : {}) })),
    ...(f.edge ? { edge: f.edge } : {}),
  }
}

/** 一個地點給 AI 看的一行：「名字：是什麼」（沒有 what 只寫名字）。 */
export const netPlaceLine = (p: NetPlace): string => (p.what ? `${p.name}：${p.what}` : p.name)

/** 寫正文的報告的 net（netReportPart）。 */
export interface NetReport {
  where?: string[]
  edge?: NetEdge
  beings?: Array<{ name: string; about: string[] }>
}

/**
 * 寫正文的報告多的 net（有網內的地點或存在才有這個鍵；沒有時報告和以前逐位元組相同）：
 *   where   網內的地點，外到內，一行「名字：是什麼」（有才有）
 *   edge    跨過網內與現實的那一份：enter／leave（0e3；有 where 才帶；沒有就是整段在網內）
 *   beings  網內的存在：名字與設定（有才有；id 不送，對象的 id 在 people）
 */
export function netReportPart(f: NetFrame): { net?: NetReport } {
  if (f.places.length === 0 && f.beings.length === 0) return {}
  return {
    net: {
      ...(f.places.length > 0 ? { where: f.places.map(netPlaceLine) } : {}),
      ...(f.places.length > 0 && f.edge ? { edge: f.edge } : {}),
      ...(f.beings.length > 0 ? { beings: f.beings.map((b) => ({ name: b.name, about: [...b.about] })) } : {}),
    },
  }
}

/** 寫正文的輸出要怎麼補 <net>：whole 整段在網內、part 只有一部分（regex.ts 的 wrapNet）。 */
export type NetWrap = 'whole' | 'part'

/**
 * 寫正文的輸出要怎麼補 <net>（0e3；dev/adr/0102；regex.ts 的 wrapNet）：報告的 net 有 where、沒有 edge 是 whole（整段在網內），
 * 有 edge 是 part（只有一部分在網內）；沒有 where 是 undefined（不補）。
 */
export function netWrapOf(report: unknown): NetWrap | undefined {
  const net = isRecord(report) ? report.net : undefined
  if (!isRecord(net) || !Array.isArray(net.where) || net.where.length === 0) return undefined
  return net.edge === 'enter' || net.edge === 'leave' ? 'part' : 'whole'
}

/** 寫正文問 ai.net 的 who：這一份涉及的人（照順序）接著身邊看得到的人（照距離）；去重。 */
export function netWhoOf(k: Kernel, state: GameState, ids: readonly string[]): string[] {
  const out: string[] = []
  const add = (id: unknown): void => { if (isText(id) && !out.includes(id)) out.push(id) }
  for (const id of ids) add(id)
  const around = gridPeople(k, state).filter((p) => p.seen).sort((a, b) => a.dist - b.dist || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  for (const p of around) add(p.id)
  return out
}

/** 寫正文用的 netFrameOf：who 是 ids 接著身邊看得到的人（netWhoOf）；ids 是 null 時只問地點。沒有人回答 ai.net 時不算 who（不排全圖的人）。 */
export function narrateNetOf(k: Kernel, state: GameState, o: { draft?: ReportDraft; ids: readonly string[] | null }): NetFrame {
  if (!pinned.has(state) && noNet(k, state)) return emptyNet()
  return netFrameOf(k, state, { ...(o.draft ? { draft: o.draft } : {}), who: o.ids ? netWhoOf(k, state, o.ids) : [] })
}

/** 套過草稿變更的一份狀態（同一份草稿與狀態只算一次）；套不起來退回原本的狀態。 */
const afterStates = new WeakMap<ReportDraft, { state: GameState; at: GameState }>()
export function afterStateOf(k: Kernel, state: GameState, draft: ReportDraft): GameState {
  if (draft.changes.length === 0) return state
  const hit = afterStates.get(draft)
  if (hit && hit.state === state) return hit.at
  let at = state
  try {
    at = clone(state)
    k.changes.applyAll(at, clone(draft.changes))
  } catch {
    at = state
  }
  afterStates.set(draft, { state, at })
  return at
}

/**
 * 一份草稿的寫正文用的 netFrameOf（narrated 這一條路）：先照套過草稿的狀態問（這一份結束時在網內：例 走進渡口、落進一片海域），
 * 那時沒有網內的地點就照開始時的狀態問（離開網內的那一份：例 從渡口的入口潛進深海、拔線）。who 照問的那一份狀態排。
 * 跨界（0e3）：開始時不在網內、結束時在是 enter（例 接上線潛入）；開始時在、結束時不在是 leave（例 從潛入登出），
 * 但草稿帶 launch 時不標 leave（接著開的活動要提交之後才開，套過變更的狀態看不到它；例 從渡口潛進深海）。
 * 沒有人回答 ai.net 時不複製狀態、不排人。草稿沒有變更時只問一次。
 */
export function draftNetOf(k: Kernel, state: GameState, draft: ReportDraft, ids: readonly string[] | null): NetFrame {
  if (noNet(k, state)) return emptyNet()
  const after = afterStateOf(k, state, draft)
  const end = narrateNetOf(k, after, { draft: clone(draft), ids })
  if (after === state) return end
  const start = narrateNetOf(k, state, { draft: clone(draft), ids })
  const inStart = start.places.length > 0
  if (end.places.length > 0) return inStart ? end : { ...end, edge: 'enter' }
  if (!inStart) return end
  return (draft.launch?.length ?? 0) > 0 ? start : { ...start, edge: 'leave' }
}
