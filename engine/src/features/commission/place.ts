// L6 委託：副本裡主角實際在哪裡（待修 0hm；給 AI 的請求用）。
// 現實面的副本在一張地圖上走（二樓的辦公室、倉庫……），主角的位置（state.location）卻還停在進副本前的街區與店（例：蜂巢・天井市場・阿蓮雜貨）：
// 請求只有街區與店的那一行，正文就把辦公室寫成天井市場、把月台市的事寫在阿蓮雜貨門口（0hf、0gc、batch2-commission 問題 10）。
// 這裡回答「副本現在在哪一張圖的哪一張」，外殼把它放進注入資料的 here。純讀。
// 報告的地名（掛點 report.where；0im ②；dev/adr/0116）也照這裡：副本裡的每一份報告（戰鬥、事件、選路……）的日誌寫那一段的圖名，和戰鬥結算頁同一個（battlePlaceOf）。

import type { GameState, Kernel, ReportWhereAnswer } from '../../core'
import { isRecord, mapDef } from '../../core'
import { goalView } from './goal'
import { faceOf, readRun, stageName } from './model'
import { KIND_ASSASSINATE, KIND_ESCORT } from './guards'

export interface RunPlace {
  /** 委託的名字 */
  commission: string
  /** 第幾階段與階段名 */
  stage: number
  stageName: string
  /** 人站的那一張圖頁的名字（換了層就是換過去的那一頁；沒有圖頁名就用地圖的名字） */
  place: string
}

/** 一個面的地圖名（地圖的 sheet 名；沒有就用地圖的名字）；查不到是 undefined。sheetId 是人實際站的圖頁，沒給就是這一面開圖的那一頁。 */
function mapPlaceOf(k: Kernel, face: { map?: unknown; sheet?: unknown } | undefined, sheetId?: string): string | undefined {
  if (!face || typeof face.map !== 'string') return undefined
  try {
    const map = mapDef(k, face.map)
    const sheet = map.sheets.find((s) => s.id === (sheetId ?? face.sheet ?? map.sheets[0]?.id)) ?? map.sheets[0]
    const sheetName = isRecord(sheet) && typeof sheet.name === 'string' ? sheet.name.trim() : ''
    const place = sheetName !== '' ? sheetName : typeof map.name === 'string' ? map.name.trim() : ''
    return place === '' ? undefined : place
  } catch {
    return undefined
  }
}

/**
 * 主角正在一件委託的現實面副本裡（選好面、進了這一段的地圖之前與之後都算）：回答那張圖的名字；不在副本裡、這一段選的不是現實面、這一段沒有地圖、查不到地圖是 undefined。
 * 內海面與輿論面沒有「在哪一張圖」，不回答。
 */
export function runPlaceOf(k: Kernel, state: GameState): RunPlace | undefined {
  const run = readRun(state)
  if (!run || (run.step !== 'branch' && run.step !== 'play') || run.face !== 'meat') return undefined
  // 這一段的地圖開著、人站在上面：寫現在這一頁（r53 甲 5 的同類：從大廳搭電梯到辦公室樓層，請求還寫「人在大廳裡」）
  const at = state.maps.at
  const place = mapPlaceOf(k, faceOf(run), run.map && at?.map === run.map ? at.sheet : undefined)
  if (place === undefined) return undefined
  return { commission: run.def.name ?? run.def.id, stage: run.stage, stageName: stageName(run.def, run.stage), place }
}

/**
 * 戰鬥結算頁與戰敗頁寫的地點（0ik⑩）：打贏的那一場一結束，目標達成的報告就接著把這一段結算掉（階段加一、地圖關掉），
 * 結算頁出現時 runPlaceOf 已經不認得了（地點退回進副本前的店）。所以副本還沒結束、剛做完的那一段是現實面時，回答那一段的圖名。
 * 其餘和 runPlaceOf 一樣；沒有副本或剛做完的那一段不是現實面是 undefined。
 */
export function battlePlaceOf(k: Kernel, state: GameState): RunPlace | undefined {
  const now = runPlaceOf(k, state)
  if (now) return now
  const run = readRun(state)
  if (!run || (run.step !== 'face' && run.step !== 'done')) return undefined
  const last = run.stage_log?.at(-1)
  if (!last || last.face !== 'meat') return undefined
  const face = faceOf(run, last.stage, 'meat')
  const pos = run.last_pos
  const place = mapPlaceOf(k, face, pos && pos.stage === last.stage && pos.map === face?.map ? pos.sheet : undefined)
  if (place === undefined) return undefined
  return { commission: run.def.name ?? run.def.id, stage: last.stage, stageName: stageName(run.def, last.stage), place }
}

/** 掛點 report.where 的順序：委託的現實副本（現實；牆外的暗礁 20、沉船帶 25、深海 30、群落 40 都在它裡面）。 */
export const WHERE_RANK = 10

/**
 * 掛點 report.where 的回答（0im ②；dev/adr/0116）：副本裡的報告寫圖名（[圖名]），和戰鬥結算頁、戰敗頁寫的同一個（battlePlaceOf：剛結算掉的那一段也算）。
 * 不在現實面的副本裡（還沒選面的第一段、內海面、輿論面、沒有副本）不回答：日誌照舊寫所在地。
 */
export function reportWhere(k: Kernel, state: GameState): ReportWhereAnswer | undefined {
  const at = battlePlaceOf(k, state)
  return at ? { rank: WHERE_RANK, label: [at.place] } : undefined
}

/**
 * 一件進行中的委託做到哪（0la-B；使用者 2026-12-19：押金的第二段正文讓玩家和對象見面、像收尾了，可是後面還有一段）：
 * 給 AI 的請求補事實——共幾段、段名、這一段是第幾段、這一段的目標與做到哪、已經做完哪幾段、後面還剩哪幾段。純讀，不分現實、內海、輿論面。
 * step：play 是這一段正在做（goal 才有）；face 是上一段剛做完、這一段還沒開始（前一段的結算與事件、選面時寫正文）；done 是全部做完。沒有副本是 undefined。
 */
export interface RunProgress {
  commission: string
  /** 這件委託裡的那個人（def.who；v0.1.7 決定 14、15）：護送是「要護送的是葵」、暗殺是「目標是韓鐸」；沒寫 who 沒有這個鍵 */
  who?: string
  total: number
  step: 'face' | 'branch' | 'play' | 'done'
  /** 現在的階段（1 起算）；全部做完是 total + 1 */
  stage: number
  stageName: string
  /** 每一段的名字（依序） */
  names: string[]
  /** 做完的段名 */
  finished: string[]
  /** 後面還沒開始的段名（不含現在這一段） */
  ahead: string[]
  /** 這一段的目標一句話與做到了沒有（step 是 play 才有）；here 是人已經站在要動手的那一格、還沒做成（有才有） */
  goal?: { text: string; done: boolean; here?: true }
}

export function runProgressOf(k: Kernel, state: GameState): RunProgress | undefined {
  const run = readRun(state)
  if (!run) return undefined
  const total = run.def.stages.length
  const names = run.def.stages.map((_, i) => stageName(run.def, i + 1))
  const cur = Math.min(run.stage, total + 1)
  const finished = names.slice(0, Math.min(cur - 1, total))
  const ahead = run.step === 'done' ? [] : names.slice(cur)
  let goal: RunProgress['goal']
  if (run.step === 'play') {
    const g = goalView(k, state, run)
    goal = { text: g.text, done: g.done, ...(g.here ? { here: true as const } : {}) }
  }
  const who = typeof run.def.who === 'string' ? (run.def.kind === KIND_ESCORT ? `要護送的是${run.def.who}` : run.def.kind === KIND_ASSASSINATE ? `目標是${run.def.who}` : undefined) : undefined
  return { commission: run.def.name ?? run.def.id, ...(who !== undefined ? { who } : {}), total, step: run.step, stage: cur, stageName: names[cur - 1] ?? '', names, finished, ahead, ...(goal ? { goal } : {}) }
}

/**
 * 護送委託裡要護送的人（貨）這時候在哪（v0.1.9 H12：委託進度只寫要護送誰，正文十幾段都沒寫到他）：
 * with 是跟著隊伍一起走——終點是把他送到的那一種（最後一段的目標是 reach），第一段是出發前的安排，從第二段選了面開始算；
 * here 是人（貨）就在這裡——守在原地的那一種（最後一段不是送到哪），只算最後一段。
 * 還沒出發、全部做完（已經交出去）、不是護送、沒寫 who 是 undefined。純讀。
 */
export function runEscortOf(state: GameState): { who: string; how: 'with' | 'here' } | undefined {
  const run = readRun(state)
  if (!run || run.def.kind !== KIND_ESCORT || typeof run.def.who !== 'string') return undefined
  const total = run.def.stages.length
  if (run.step === 'done' || run.stage > total) return undefined
  if (faceOf(run, total, 'meat')?.goal?.kind !== 'reach') return run.stage === total && run.step !== 'face' ? { who: run.def.who, how: 'here' } : undefined
  // 第一段剛做完、還沒選第二段的面：人還在出發前的地方
  return run.stage > 2 || (run.stage === 2 && run.step !== 'face') ? { who: run.def.who, how: 'with' } : undefined
}
